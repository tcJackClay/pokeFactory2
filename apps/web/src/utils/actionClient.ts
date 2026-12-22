import {
  ACTION_CHECK, ACTION_ID, ACTION_PROTOCOL, ACTION_REVISION, ACTION_ROUTES, EMPTY_RUN,
  record, type ActionOutcome, type ApiHealthResponse, type PlayerProfile, type RunState,
  type resolveAction,
} from '@rogue/shared';
import { actionUi, progressUi } from '../data/uiStrings';
import { validProfile } from './profileSession';
import { checkpointStamp, readRunCheckpoint, validRun } from './runRecovery';
import { jsonResponse } from './jsonResponse';

const REQUEST_TIMEOUT = 12_000;
const MARKER_PREFIX = 'rogue_pending_action:';
const outcomes = new Set<ActionOutcome>(['APPLIED', 'REJECTED', 'CANCELLED', 'STALE']);
type Transport = (url: string, init: RequestInit) => Promise<Response>;
export type CheckApplied = (data: Record<string, unknown>) => boolean;
type Address = NonNullable<ReturnType<typeof resolveAction>>;
type Marker = { actionId: string; action: string };
type State = 'idle' | 'saving' | 'checking' | 'review' | 'upgrade' | 'offline' | 'notice';
type Notice = { state: State; message: string };
type StoredMarker = { key: string; raw: string; value?: Marker };
type Ticket = Marker & { owner: string; page: number; generation: number; next?: string; runId?: string | null };
export type RecoveredCheckpoint = ReturnType<typeof readRunCheckpoint>;
type Binding = {
  id: string;
  valid: () => boolean;
  canRecover?: () => boolean;
  unauthorized: () => void;
  recover: (profile: PlayerProfile, checkpoint: RecoveredCheckpoint) => void;
};

const revisionOf = (res: Response) => res.headers.get('x-action-revision') ?? '';
const validRevision = (value?: string | null): value is string => !!value && ACTION_REVISION.test(value);

function randomId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, x => x.toString(16).padStart(2, '0')).join('');
}

function local(error: string, pending = false) {
  return jsonResponse({ error, code: pending ? 'ACTION_PENDING' : 'ACTION_LOCAL' }, { status: pending ? 503 : 409 });
}

async function requestJson(request: Transport, url: string, init: RequestInit, timeout: number) {
  const controller = new AbortController();
  const stop = () => controller.abort();
  const timer = setTimeout(stop, timeout);
  const interrupted = new Promise<never>((_, reject) => {
    controller.signal.addEventListener('abort', () => reject(new Error(progressUi.timeout)), { once: true });
  });
  const read = async () => {
    const res = await request(url, { ...init, cache: 'no-store', signal: controller.signal });
    const data: unknown = await res.json();
    if (!record(data)) throw new Error(progressUi.invalid);
    return { res, data };
  };
  try {
    init.signal?.throwIfAborted();
    init.signal?.addEventListener('abort', stop, { once: true });
    return await Promise.race([read(), interrupted]);
  } finally {
    clearTimeout(timer);
    init.signal?.removeEventListener('abort', stop);
  }
}

function sameIds(actual: unknown, expected: unknown) {
  return Array.isArray(actual) && Array.isArray(expected) && actual.length === expected.length &&
    [...actual].sort().every((value, index) => value === expected[index]);
}

// These run operations may evict a field member. A run-only result leaves
// the next tab targeting the previous roster, even when the save committed.
function hasFieldSnapshot(profile?: PlayerProfile) {
  const field = profile?.safariOverworld;
  const ids = (list: unknown) => Array.isArray(list) &&
    list.every(id => typeof id === 'string' && !!id.trim());
  return Array.isArray(profile?.safariWildPool) && profile.safariWildPool.every(entry =>
    typeof entry?.uid === 'string' && !!entry.uid && typeof entry.speciesId === 'string' &&
    !!entry.speciesId && record(entry.ivs)) &&
    (field?.area === 'grass' || field?.area === 'legends_cave') &&
    (field.roamingUids === undefined || ids(field.roamingUids)) &&
    (field.fledUids === undefined || ids(field.fledUids)) &&
    (field.berryCalmedUids === undefined || ids(field.berryCalmedUids));
}

// Server receipts are insufficient on their own. Verify the state the screen
// will consume; adventure screens additionally check their own room contract.
function validResult(ticket: Ticket, body: Record<string, unknown>, data: Record<string, unknown>, runId?: string | null) {
  const action = ticket.action;
  const profile = data.profile as PlayerProfile | undefined;
  if (data.ok === false || data.error != null) return false;
  if (profile !== undefined && (!validProfile(profile) || profile.id !== ticket.owner)) return false;
  if (!action.startsWith('runs/')) {
    if (!validProfile(profile) || data.ok !== true) return false;
    const selection = record(body.actionExpected) ? body.actionExpected : {};
    if (action === 'profile/safari/refresh-field') {
      return profile.safariOverworld?.area === (body.area ?? 'grass') &&
        Array.isArray(profile.safariOverworld?.roamingUids);
    }
    if (action === 'profile/safari/buy-item' || action === 'profile/safari/throw') {
      if (!record(profile.safariBag) || typeof body.item !== 'string' ||
          !Number.isSafeInteger(profile.safariBag[body.item as keyof typeof profile.safariBag])) return false;
      if (action === 'profile/safari/buy-item') return true;
      if (typeof data.logZh !== 'string') return false;
      const targeted = Object.hasOwn(body, 'targetUid');
      if (targeted && (typeof body.targetUid !== 'string' || !body.targetUid || !hasFieldSnapshot(profile))) return false;
      if (body.item === 'razz') return data.result === 'calmed' && (!targeted ||
        (Array.isArray(profile.safariOverworld?.berryCalmedUids) &&
          profile.safariOverworld.berryCalmedUids.some(uid => uid === body.targetUid) &&
          profile.safariWildPool?.some(entry => entry.uid === body.targetUid) === true));
      if (data.result === 'miss' && targeted && body.accuracy !== 'miss') return false;
      if (!['miss', 'caught', 'broke_free', 'fled'].includes(String(data.result)) || !Number.isSafeInteger(data.shakes)) return false;
      if (data.result !== 'caught') {
        if (!targeted) return data.result === 'miss';
        const fled = (profile.safariOverworld?.fledUids ?? []).some(uid => uid === body.targetUid);
        return fled === (data.result === 'fled') &&
          !!profile.safariWildPool?.some(entry => entry.uid === body.targetUid);
      }
      if (typeof data.upgradedPc !== 'boolean' || !record(data.caughtRecord) ||
          typeof data.caughtRecord.uid !== 'string' || !Number.isFinite(data.refundMoney) ||
          !Array.isArray(profile.safariWildPool) || profile.safariWildPool.some(m => m.uid === body.targetUid)) return false;
      const uid = data.caughtRecord.uid;
      return data.upgradedPc ? (data.refundMoney === 0 && !!profile.safariMons?.some(m => m.uid === uid))
        : Number(data.refundMoney) > 0;
    }
    if (action === 'profile/pc-release') return !!profile.safariMons?.length && !profile.safariMons.some(m => m.uid === body.uid);
    if (action === 'profile/pc-cleanup-duplicates') {
      return sameIds(data.removedUids, selection.removeUids) && data.refundMoney === selection.refundMoney &&
        Array.isArray(data.removedUids) && data.removedCount === data.removedUids.length &&
        data.removedUids.length > 0 && !!profile.safariMons?.length &&
        !profile.safariMons.some(m => (data.removedUids as string[]).includes(m.uid));
    }
    if (action === 'achievements/claim') return profile.claimedQuests.includes(String(body.questId)) &&
      Number.isFinite(data.rewardMoney) && Number.isFinite(data.rewardSupplies);
    if (action === 'achievements/claim-all') {
      return sameIds(data.claimedIds, selection.questIds) && Array.isArray(data.claimedIds) &&
        data.claimedIds.every(x => profile.claimedQuests.includes(x)) &&
        Number.isFinite(data.totalMoney) && Number.isFinite(data.totalSupplies) &&
        [data.unlockedTitles, data.unlockedFrames, data.unlockedBadges, data.unlockedCards].every(Array.isArray);
    }
    if (action === 'profile/hub-mart/buy') return !!profile.hubBag && Array.isArray(data.catalog) &&
      Number.isSafeInteger(data.boughtQty) && Number(data.boughtQty) > 0;
    if (action === 'profile/town/buy-berry') return Number.isFinite(profile.hubBerries);
    if (action === 'profile/town/exchange-supplies') return Number.isFinite(data.exchanged) && Number.isFinite(data.goldGain);
    if (action === 'profile/town/breeder-order') return !!profile.pendingBreederEgg?.speciesId;
    if (action === 'profile/town/unique-lab/refresh') return Array.isArray(data.offers) && Number.isFinite(data.paid);
    if (action === 'profile/town/unique-lab/lock') return Array.isArray(data.offers) &&
      (data.action === 'locked' || data.action === 'unlocked') &&
      data.offers.some(offer => offer?.id === body.offerId && offer.locked === (data.action === 'locked'));
    return record(data.updatedMon) && !!body.monUid && data.updatedMon.uid === body.monUid &&
      !!profile.safariMons?.some(m => m.uid === body.monUid) &&
      (action !== 'profile/town/dojo-learn' || Array.isArray(data.currentMoves));
  }
  if (action === 'runs/abandon') return data.ok === true && !!profile;
  if (action === 'runs/enter-node') return record(data.node);
  const run = data.run as RunState | undefined;
  if (!validRun(run, ticket.owner, action === 'runs/start' ? undefined : runId ?? undefined)) return false;
  if (action === 'runs/release-mon' || action === 'runs/daycare-phone') {
    return data.ok === true && hasFieldSnapshot(profile) &&
      (action !== 'runs/release-mon' || !run.party.some(m => m.uid === body.monUid));
  }
  if (action === 'runs/courier-order') return record(data.order) && Number.isFinite(data.cost);
  if (action === 'runs/tutor-move') return Number.isFinite(data.cost);
  if (action === 'runs/sync-level') return data.ok === true && Number.isFinite(data.targetLevel) && Number.isFinite(data.syncedCount);
  if (action === 'runs/route-reroll-wild') return record(data.newSpot);
  if (action === 'runs/start') return !!profile;
  return true;
}

export class ActionClient {
  private binding?: Binding;
  private revision?: string;
  private runId?: string | null;
  private generation = 0;
  private page = '';
  private pageGeneration = 0;
  private active?: Ticket;
  private evolutionSerial = 0;
  private evolving = false;
  private reviewMessage?: string;
  private status: Notice = { state: 'idle', message: '' };
  private readonly listeners = new Set<() => void>();
  private capability: 'new' | 'offline' | 'upgrade' | 'unknown' = 'unknown';
  private probeSerial = 0;
  private checking = false;
  private review = false;
  private localMode = false;
  private noticeTimer?: ReturnType<typeof setTimeout>;

  constructor(private readonly storage = () => window.localStorage, private readonly timeout = REQUEST_TIMEOUT) {}

  private clearAllMarkers(owner?: string) {
    try {
      const storage = this.storage();
      const prefix = owner ? this.prefix(owner) : MARKER_PREFIX;
      const keys: string[] = [];
      for (let i = 0; i < storage.length; i++) {
        const key = storage.key(i);
        if (key?.startsWith(prefix)) keys.push(key);
      }
      for (const key of keys) storage.removeItem(key);
    } catch {
      // ignore unavailable storage
    }
  }

  setLocalMode(enabled: boolean) {
    this.localMode = enabled;
    if (enabled) {
      this.capability = 'new';
      this.review = false;
      this.checking = false;
      this.reviewMessage = undefined;
      this.clearAllMarkers();
      this.update();
    }
  }

  subscribe = (notify: () => void) => {
    this.listeners.add(notify);
    return () => { this.listeners.delete(notify); };
  };
  snapshot = () => this.status;
  hasReview = () => !this.localMode && this.review;

  private show(state: State, message = '') {
    clearTimeout(this.noticeTimer);
    this.status = { state, message };
    for (const notify of this.listeners) notify();
    if (state === 'notice') this.noticeTimer = setTimeout(() => this.update(), 3200);
  }

  private update() {
    if (!this.binding) return this.show('idle');
    if (this.checking) return this.show('checking', actionUi.checking);
    if (this.active || this.evolving) return this.show('saving', actionUi.saving);
    if (this.capability === 'upgrade') return this.show('upgrade', actionUi.upgrade);
    if (this.capability === 'offline') return this.show('offline', actionUi.offline);
    if (this.review) return this.show('review', this.reviewMessage ?? actionUi.pending);
    this.show('idle');
  }

  private prefix(owner: string) { return MARKER_PREFIX + encodeURIComponent(owner) + ':'; }

  private markers(owner: string) {
    const storage = this.storage();
    const prefix = this.prefix(owner);
    const markers: StoredMarker[] = [];
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (!key?.startsWith(prefix)) continue;
      const raw = storage.getItem(key);
      if (raw === null) continue;
      const entry: StoredMarker = { key, raw };
      markers.push(entry);
      let parsed: unknown;
      try { parsed = JSON.parse(raw); } catch { continue; }
      if (!record(parsed)) continue;
      const suffix = key.slice(prefix.length);
      const actionId = ACTION_ID.test(suffix) ? suffix : parsed.actionId;
      if (typeof actionId === 'string' && ACTION_ID.test(actionId) &&
          (!('actionId' in parsed) || parsed.actionId === actionId) &&
          typeof parsed.action === 'string' && ACTION_ROUTES.some(route => route.name === parsed.action)) {
        entry.value = { actionId, action: parsed.action };
      }
    }
    return markers;
  }

  // Never remove a later write, even if a damaged entry reused the same key.
  private discard(entry: StoredMarker) {
    if (this.storage().getItem(entry.key) === entry.raw) this.storage().removeItem(entry.key);
  }

  private remove(owner: string, id: string) {
    this.storage().removeItem(this.prefix(owner) + id);
  }

  clear() {
    this.generation++;
    this.evolving = false;
    this.reviewMessage = undefined;
    this.binding = undefined;
    this.active = undefined;
    this.revision = undefined;
    this.runId = undefined;
    this.checking = false;
    this.review = false;
    this.update();
  }

  bind(binding: Binding, revision?: string, replaced = false) {
    this.clear();
    this.binding = binding;
    this.revision = validRevision(revision) ? revision : undefined;
    if (this.localMode) {
      this.capability = 'new';
      this.review = false;
      this.clearAllMarkers(binding.id);
      this.update();
      return;
    }
    try {
      const entries = this.markers(binding.id);
      if (replaced) {
        // A successful same-ID file import intentionally replaces this archive.
        for (const entry of entries) this.discard(entry);
      } else this.review = entries.length > 0;
    } catch { this.review = true; }
    if (this.capability === 'new' && !this.revision) this.review = true;
    this.update();
  }

  setPage(page: string) {
    if (this.page === page) return;
    this.pageGeneration++;
    this.page = page;
    for (const notify of this.listeners) notify();
  }

  // A pending destructive review must not follow a page, archive or revision change.
  reviewGuard() {
    const { binding, revision, generation, pageGeneration, evolutionSerial } = this;
    if (this.localMode) {
      return () => !!binding && binding === this.binding && binding.valid() &&
        generation === this.generation && pageGeneration === this.pageGeneration;
    }
    return () => !!binding && binding === this.binding && binding.valid() &&
      generation === this.generation && pageGeneration === this.pageGeneration &&
      revision === this.revision && validRevision(revision) &&
      this.capability === 'new' && !this.active && !this.review && !this.checking &&
      !this.evolving && evolutionSerial === this.evolutionSerial;
  }

  storageChanged(key: string | null) {
    if (this.localMode) return;
    if (!this.binding || !key?.startsWith(this.prefix(this.binding.id))) return;
    // Another tab may have checked an old write or replaced this archive.
    // Never cancel its request, and never accept its state without reading it.
    this.review = true;
    this.update();
  }

  async probe(request: Transport): Promise<ApiHealthResponse | null> {
    const serial = ++this.probeSerial;
    let health: ApiHealthResponse | null = null;
    try {
      const { res, data } = await requestJson(request, '/api/health', { method: 'GET' }, this.timeout);
      if (res.status === 200 && data.status === 'ok' && typeof data.version === 'string' && data.version.trim() &&
          typeof data.timestamp === 'string' && Number.isFinite(Date.parse(data.timestamp)) && record(data.stats) &&
          [data.stats.quests, data.stats.trainers, data.stats.pokedexVariants].every(Number.isSafeInteger) &&
          (!('actionProtocol' in data) || Number.isSafeInteger(data.actionProtocol))) {
        health = data as unknown as ApiHealthResponse;
      }
    } catch { /* A transient failure must not be cached as an old service. */ }
    if (serial === this.probeSerial) {
      if (this.localMode) {
        this.capability = 'new';
        this.review = false;
      } else {
        this.capability = !health ? 'offline' : health.actionProtocol === ACTION_PROTOCOL ? 'new' : 'upgrade';
        if (this.binding && this.capability === 'new' && !this.revision) this.review = true;
      }
      this.update();
    }
    return health;
  }

  // Evolution is still an ordinary POST. Never fabricate an action number
  // or retry it. On ambiguity, the existing recovery reads the current pair.
  private async evolve(request: Transport, url: string, init: RequestInit) {
    const { binding, generation, revision, runId } = this;
    if (!binding?.valid() || url !== '/api/runs/' + binding.id + '/evolve') return local(actionUi.changed);
    if (this.active || this.evolving || this.checking) return local(actionUi.blocked);
    if (this.review) return local(this.reviewMessage ?? actionUi.pending, true);
    const current = () => binding === this.binding && generation === this.generation && binding.valid();
    const pending = () => {
      if (!current()) return local(actionUi.changed);
      this.review = true;
      this.reviewMessage = actionUi.evolutionPending;
      this.update();
      return local(actionUi.evolutionPending, true);
    };
    if (!runId) return pending();
    this.evolving = true;
    this.evolutionSerial++;
    this.update();
    try {
      const { res, data } = await requestJson(request, url, init, this.timeout);
      if (!current()) return local(actionUi.changed);
      if (this.review || revision !== this.revision || runId !== this.runId) return pending();
      if (res.status === 401) {
        binding.unauthorized();
        return local(actionUi.changed);
      }
      if ([400, 404, 409].includes(res.status) && typeof data.error === 'string' && data.error.trim()) {
        return jsonResponse(data, { status: res.status });
      }
      const profile = data.profile as PlayerProfile | undefined;
      if (res.status !== 200 || data.ok !== true || data.error != null ||
          !validProfile(profile) || profile.id !== binding.id || !hasFieldSnapshot(profile) ||
          !validRun(data.run as RunState | undefined, binding.id, runId)) return pending();
      return jsonResponse(data);
    } catch {
      return pending();
    } finally {
      if (binding === this.binding && generation === this.generation) {
        this.evolving = false;
        this.update();
      }
    }
  }

  // Existing, unversioned screens can also return a profile or run. Hold
  // those JSON bytes until the body has finished, then check the owner and
  // operation sequence before the caller can consume a stale snapshot.
  async observe(request: Transport, url: string, init: RequestInit) {
    const write = init.method?.toUpperCase() === 'POST';
    if (write && /^\/api\/runs\/[^/]+\/evolve$/.test(url)) return this.evolve(request, url, init);
    const { binding, revision, generation, evolutionSerial } = this;
    if (!binding) return request(url, init);
    if (write && (this.active || this.checking || this.evolving)) return local(actionUi.blocked);
    const res = await request(url, init);
    if (res.status !== 200 || !res.headers.get('content-type')?.includes('application/json')) return res;
    const bytes = await res.arrayBuffer();
    if (binding !== this.binding || generation !== this.generation || !binding.valid()) return local(actionUi.changed);
    if (revision !== this.revision || this.active || this.checking ||
        this.evolving || evolutionSerial !== this.evolutionSerial) {
      if (write) {
        this.review = true;
        this.update();
      }
      return local(actionUi.changed, true);
    }
    return new Response(bytes, { status: res.status, headers: res.headers });
  }

  // A verified pair of B02 reads may advance the local view. A current-run
  // response on its own may never overwrite a more recent operation version.
  current(owner: string, run: RunState | null, response: unknown, profileReply?: unknown) {
    if (owner !== this.binding?.id || !this.binding.valid()) throw new Error(progressUi.invalid);
    const version = checkpointStamp(response)?.revision;
    if (this.localMode) {
      if (validRevision(version)) this.revision = version;
      this.runId = run?.id ?? null;
      return;
    }
    const base = profileReply ? checkpointStamp(profileReply)?.revision : this.revision;
    if ((base || version) && (!validRevision(version) || base !== version)) {
      this.review = true;
      this.update();
      throw new Error(progressUi.invalid);
    }
    if (validRevision(version)) this.revision = version;
    this.runId = run?.id ?? null;
  }

  private owned(ticket: Ticket) {
    return this.active === ticket && this.generation === ticket.generation &&
      this.binding?.id === ticket.owner && this.binding.valid();
  }

  private unknown(ticket: Ticket) {
    if (this.active === ticket) {
      this.active = undefined;
      this.review = true;
      this.update();
    }
    return local(actionUi.pending, true);
  }

  // After header validation B02 still validates room-specific details. Only
  // release the exact matching ticket when that synchronous validation passes.
  acceptCheckpoint(value: unknown) {
    if (this.localMode) return;
    const key = checkpointStamp(value)?.key;
    if (!key) return;
    const ticket = this.active;
    if (!ticket || key !== ticket.actionId || !this.finish(ticket)) throw new Error(progressUi.invalid);
  }

  requireReview() {
    if (this.localMode) return false;
    if (this.active?.next) this.unknown(this.active);
    return this.review;
  }

  private finish(ticket: Ticket) {
    if (!this.owned(ticket) || !ticket.next) return false;
    this.remove(ticket.owner, ticket.actionId);
    this.revision = ticket.next;
    if (ticket.runId !== undefined) this.runId = ticket.runId;
    this.active = undefined;
    this.update();
    return true;
  }

  // Associate a rapid repeat with the control that actually started a write.
  // Unrelated taps, keyboard activation and later purchases remain available.
  private gesture?: { target: Element; at: number; x: number; y: number; submitted: boolean };
  private pressedWhileSaving = false;
  press = (event: PointerEvent) => {
    const target = event.target instanceof Element ? event.target.closest('button,[role=button]') ?? event.target : null;
    this.pressedWhileSaving = !!this.active && !!this.gesture?.submitted && target === this.gesture.target;
  };
  keyDown = (event: KeyboardEvent) => {
    if ((event.key === 'Enter' || event.key === ' ') && event.repeat && this.gesture?.submitted &&
        this.gesture.target === event.target) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  };
  capture = (event: MouseEvent) => {
    if (!(event.target instanceof Element)) return;
    const target = event.target.closest('button,[role=button]') ?? event.target;
    const last = this.gesture;
    const held = this.pressedWhileSaving;
    this.pressedWhileSaving = false;
    if (event.detail && last?.submitted && (
      (target === last.target && (held || event.detail > 1 || event.timeStamp - last.at < 350)) ||
      (!last.target.isConnected && event.timeStamp - last.at < 350 &&
        Math.abs(event.clientX - last.x) < 10 && Math.abs(event.clientY - last.y) < 10)
    )) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    this.gesture = { target, at: event.timeStamp, x: event.clientX, y: event.clientY, submitted: false };
  };

  async submit(request: Transport, match: Address, init: RequestInit, defer: boolean, checkApplied?: CheckApplied) {
    const binding = this.binding;
    if (!binding?.valid()) return local(actionUi.changed);
    if (this.active || this.checking || this.evolving) return local(actionUi.blocked);
    if (this.capability !== 'new') {
      this.update();
      return local(this.capability === 'upgrade' ? actionUi.upgrade : actionUi.offline);
    }
    const action = match.route.name;
    const inRun = action.startsWith('runs/');
    if (this.review || !this.revision || (inRun && !this.runId && (this.runId !== null || action !== 'runs/start'))) {
      this.review = true;
      this.update();
      return local(actionUi.pending, true);
    }
    const owner = binding.id;
    const body: unknown = JSON.parse(typeof init.body === 'string' ? init.body : '{}');
    if (!record(body) || (match.profileId ?? body.profileId) !== owner ||
        ('profileId' in body && body.profileId !== owner)) return local(actionUi.changed);
    const actionId = this.revision + '.' + randomId();
    const ticket: Ticket = { owner, action, actionId, generation: this.generation, page: this.pageGeneration };
    const key = this.prefix(owner) + actionId;
    const marker = JSON.stringify({ actionId, action });
    try {
      if (this.markers(owner).length) {
        this.review = true;
        this.update();
        return local(actionUi.pending, true);
      }
      this.storage().setItem(key, marker);
      if (this.storage().getItem(key) !== marker) throw new Error(actionUi.storage);
    } catch {
      this.show('notice', actionUi.storage);
      return local(actionUi.storage);
    }

    this.active = ticket;
    if (this.gesture) this.gesture.submitted = true;
    this.update();
    try {
      const headers = new Headers(init.headers);
      headers.set('Content-Type', 'application/json');
      headers.set('X-Action-Id', actionId);
      if (inRun) headers.set('X-Run-Id', this.runId ?? EMPTY_RUN);
      const result = await requestJson(request, match.url, {
        ...init, method: 'POST', headers, body: JSON.stringify(body),
      }, this.timeout);
      const { res, data } = result;
      if (!this.owned(ticket) || this.review || this.storage().getItem(key) !== marker ||
          (!inRun && this.pageGeneration !== ticket.page)) return this.unknown(ticket);
      if (res.status === 401 && !res.headers.has('x-action-id') && !revisionOf(res) &&
          data.outcome === undefined && typeof data.error === 'string' && data.error.trim()) {
        this.remove(owner, actionId);
        binding.unauthorized();
        return local(actionUi.changed);
      }
      if (res.status === 404 && !res.headers.has('x-action-id')) void this.probe(request);
      const revision = revisionOf(res);
      if (res.headers.get('x-action-id') !== actionId || !validRevision(revision) ||
          actionId.startsWith(revision + '.')) return this.unknown(ticket);
      const rejected = res.status >= 400 && res.status < 500 && data.outcome === 'REJECTED' &&
        data.code === 'ACTION_REJECTED' && typeof data.error === 'string' && !!data.error.trim();
      if (!rejected && !(res.status === 200 && data.outcome === 'APPLIED' && data.code === undefined &&
          validResult(ticket, body, data, this.runId) && (!checkApplied || checkApplied(data)))) {
        return this.unknown(ticket);
      }
      ticket.next = revision;
      if (!rejected && action === 'runs/start') ticket.runId = (data.run as RunState).id;
      if (!rejected && action === 'runs/abandon') ticket.runId = null;
      const response = jsonResponse(data, { status: res.status, headers: {
        'x-action-id': actionId, 'x-action-revision': revision,
      } });
      if (rejected || !defer) {
        if (!this.finish(ticket)) return this.unknown(ticket);
        if (rejected && res.status === 409) {
          this.review = true;
          if (action === 'profile/safari/throw' && data.reason === 'SAFARI_TARGET_CHANGED') {
            this.reviewMessage = actionUi.targetChanged;
          }
          this.update();
        }
      } else {
        init.signal?.throwIfAborted();
        init.signal?.addEventListener('abort', () => this.unknown(ticket), { once: true });
      }
      return response;
    } catch {
      return this.unknown(ticket);
    }
  }

  async recover(request: Transport) {
    if (this.localMode) return;
    const binding = this.binding;
    if (!this.review || !binding?.valid() || this.active || this.checking || this.evolving || this.capability !== 'new') return;
    if (binding.canRecover?.() === false) return;
    this.checking = true;
    this.update();
    const owner = binding.id;
    const id = encodeURIComponent(owner);
    const generation = this.generation;
    const checkPath = ACTION_CHECK.replace(':id', () => id);
    const current = () => this.generation === generation && this.binding === binding &&
      binding.id === owner && binding.valid();
    const read = async (url: string, init: RequestInit) => {
      if (!current()) throw new Error(actionUi.changed);
      const result = await requestJson(request, url, init, this.timeout);
      if (!current()) throw new Error(actionUi.changed);
      if (result.res.status === 401) binding.unauthorized();
      if (result.res.status === 404) void this.probe(request);
      const { res, data } = result;
      // Only a lookup can prove that this key already belongs to a different
      // action. A business conflict or a failed GET remains unresolved.
      const conflict = url === checkPath && init.method === 'POST' && res.status === 409 &&
        data.code === 'ACTION_CONFLICT' && typeof data.error === 'string' && !!data.error.trim() &&
        Object.keys(data).length === 2;
      const version = revisionOf(res);
      if ((res.status !== 200 && !conflict) || !validRevision(version)) throw new Error(actionUi.unreadable);
      return { ...result, version, conflict };
    };
    try {
      const markers = this.markers(owner);
      const results = new Set<ActionOutcome>();
      let verified: string | undefined;
      for (const entry of markers) {
        if (!entry.value) {
          // No trustworthy action and key pair: read the authoritative save
          // below, but never fabricate an operation, cancellation or refund.
          results.add('STALE');
          continue;
        }
        const { actionId, action } = entry.value;
        const { data, res, version, conflict } = await read(checkPath, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ actionId, action }),
        });
        if (res.headers.get('x-action-id') !== actionId || actionId.startsWith(version + '.')) {
          throw new Error(actionUi.unreadable);
        }
        if (conflict) {
          // The saved outcome is unknown to this marker. Require both reads
          // below before clearing its original value or allowing another write.
          results.add('STALE');
          verified = version;
          continue;
        }
        if (!outcomes.has(data.outcome as ActionOutcome) ||
            Object.keys(data).some(k => k !== 'outcome' && k !== 'resultCode') ||
            ('resultCode' in data && (action !== 'profile/safari/throw' || data.outcome !== 'APPLIED' ||
              typeof data.resultCode !== 'string' || !['caught', 'miss', 'calmed', 'broke_free', 'fled'].includes(data.resultCode)))) {
          throw new Error(actionUi.unreadable);
        }
        results.add(data.outcome as ActionOutcome);
        verified = version;
      }
      const first = await read('/api/profile/' + id, { method: 'GET' });
      const profile = first.data.profile as PlayerProfile | undefined;
      if (!validProfile(profile) || profile.id !== owner || (verified && first.version !== verified)) {
        throw new Error(actionUi.unreadable);
      }
      const second = await read('/api/runs/current/' + id, { method: 'GET' });
      const checkpoint = readRunCheckpoint(second.data, owner);
      if (!current() || first.version !== second.version) throw new Error(actionUi.unreadable);
      for (const entry of markers) this.discard(entry);
      this.revision = second.version;
      this.runId = checkpoint.run?.id ?? null;
      this.review = this.markers(owner).length > 0;
      this.checking = false;
      this.reviewMessage = undefined;
      binding.recover(profile, checkpoint);
      if (this.review) return this.update();
      const message = results.has('STALE') ? actionUi.stale
        : results.has('APPLIED') ? (results.size > 1 ? actionUi.mixed : actionUi.saved)
        : results.size ? actionUi.cancelled : actionUi.received;
      this.show('notice', message);
    } catch {
      if (this.binding !== binding || this.generation !== generation) return;
      this.checking = false;
      this.update();
    }
  }
}

export const actions = new ActionClient();
