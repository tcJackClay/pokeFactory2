import type { PlayerProfile } from '@rogue/shared';

const ID_KEY = 'rogue_profile_id';
const TOKEN_KEY = 'rogue_profile_token';
const REQUEST_TIMEOUT = 12_000;

type Identity = { id: string | null; token: string | null };
type StorageAccess = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
type Request = (url: string, init: RequestInit) => Promise<Response>;
export type RestoreAction =
  | { kind: 'file'; payload: Record<string, unknown>; sourceId: string }
  | { kind: 'transfer'; code: string; sourceId: string };
export type SessionAction = RestoreAction | { kind: 'load' } | { kind: 'reset' };
export type SessionResult = {
  profile: PlayerProfile;
  actionRevision?: string;
  operation: 'loaded' | 'created' | 'restored' | 'copied' | 'transferred';
};
export type SessionIssue =
  | 'unavailable' | 'unauthorized' | 'missing' | 'invalid' | 'storage'
  | 'changed' | 'timeout' | 'creation' | 'busy' | 'cancelled';

export class SessionError extends Error {
  constructor(readonly issue: SessionIssue, readonly detail?: string, readonly retryWrite = false) {
    super(issue);
  }
}

export function isIdentityKey(key: string | null): boolean {
  return key === null || key === ID_KEY || key === TOKEN_KEY;
}

function availableLocks(): LockManager | undefined {
  try { return globalThis.navigator?.locks; }
  catch { return undefined; }
}

// Release the lock even if an interrupted body reader never settles.
async function untilAbort<T>(signal: AbortSignal, work: () => Promise<T>): Promise<T> {
  signal.throwIfAborted();
  let rejectOnAbort: () => void;
  const interrupted = new Promise<never>((_, reject) => {
    rejectOnAbort = () => reject(signal.reason);
    signal.addEventListener('abort', rejectOnAbort, { once: true });
  });
  try { return await Promise.race([work(), interrupted]); }
  finally { signal.removeEventListener('abort', rejectOnAbort!); }
}

function sameIdentity(a: Identity, b: Identity) {
  return a.id === b.id && a.token === b.token;
}

function read(storage: StorageAccess): Identity {
  return { id: storage.getItem(ID_KEY), token: storage.getItem(TOKEN_KEY) };
}

function checkWritable(storage: StorageAccess) {
  // Reserve a little more than the two key names, 18-character ID and 48-character token.
  const key = 'rogue_profile_probe_' + Math.random().toString(36).slice(2);
  const marker = '0'.repeat(112);
  if (storage.getItem(key) !== null) throw new SessionError('storage');
  storage.setItem(key, marker);
  try {
    if (storage.getItem(key) !== marker) throw new SessionError('storage');
  } finally {
    storage.removeItem(key);
  }
}

function partialWrite(current: Identity, before: Identity, next: Identity) {
  return (current.id === next.id || current.id === before.id) &&
    (current.token === next.token || current.token === before.token);
}

function persist(storage: StorageAccess, before: Identity, next: Identity) {
  if (!sameIdentity(read(storage), before)) throw new SessionError('changed');
  if (sameIdentity(before, next)) return;
  // The legacy client reads two separate keys. Never publish a new ID without its token.
  try {
    storage.setItem(TOKEN_KEY, next.token!);
    if (before.id !== next.id) storage.setItem(ID_KEY, next.id!);
    const after = read(storage);
    if (!sameIdentity(after, next)) {
      throw new SessionError(partialWrite(after, before, next) ? 'storage' : 'changed');
    }
  } catch (error) {
    // Do not undo another tab's successful change.
    for (const [key, field] of [[ID_KEY, 'id'], [TOKEN_KEY, 'token']] as const) {
      try {
        if (before[field] === next[field]) continue;
        const current = read(storage);
        if (!partialWrite(current, before, next)) break;
        if (current[field] !== next[field]) continue;
        const old = before[field];
        if (old === null) storage.removeItem(key);
        else storage.setItem(key, old);
      } catch { /* Report the original failure even if storage is no longer accessible. */ }
    }
    throw error;
  }
}

function ids(value: unknown) {
  return Array.isArray(value) && value.every(id => typeof id === 'string' && !!id.trim());
}

export function validProfile(p?: PlayerProfile): p is PlayerProfile {
  // Legacy profiles can have species lists only. A populated PC needs all six IVs.
  return !!p && typeof p.id === 'string' && !!p.id.trim() &&
    typeof p.nickname === 'string' && !!p.nickname.trim() &&
    Number.isFinite(p.money) && Number.isFinite(p.buildingSupplies) &&
    ids(p.completedQuests) && ids(p.claimedQuests) && ids(p.safariSpeciesIds) &&
    [p.townDistricts, p.hubUpgrades, p.shinySafariSpeciesIds, p.clearedGenerations,
      p.equippedBadgeIds, p.clearedCampaignIds, p.unlockedCardIds].every(list => list == null || ids(list)) &&
    (p.safariMons == null || (Array.isArray(p.safariMons) && p.safariMons.every(mon => {
      if (!mon || typeof mon.speciesId !== 'string' || !mon.speciesId.trim() || !mon.ivs) return false;
      const { hp, atk, def, spa, spd, spe } = mon.ivs;
      return [hp, atk, def, spa, spd, spe].every(Number.isFinite) &&
        [mon.uid, mon.name, mon.nature, mon.ability, mon.item, mon.pokeball]
          .every(value => value == null || typeof value === 'string') &&
        (mon.customMoveIds == null || ids(mon.customMoveIds));
    }))) &&
    (p.uniqueLabOffers == null || (Array.isArray(p.uniqueLabOffers) &&
      p.uniqueLabOffers.every(offer => typeof offer?.speciesId === 'string' && !!offer.speciesId.trim())));
}

type UnwrittenBinding = {
  kind: SessionAction['kind'];
  owner?: AbortSignal;
  sourceId?: string;
  before: Identity;
  next: Identity;
  result: SessionResult;
};

export class ProfileSession {
  private expected?: Identity;
  private seenIdentity = false;
  // The initial binding, explicit new guest and current recovery dialog are
  // separate choices. A failed attempt at one cannot discard the others.
  private unwritten: Partial<Record<'load' | 'reset' | 'restore', UnwrittenBinding>> = {};
  private readonly restoreOwners = new WeakSet<AbortSignal>();
  private attempt = 0;
  private active?: {
    kind: SessionAction['kind'];
    controller: AbortController;
    promise: Promise<SessionResult>;
  };

  constructor(
    private readonly request: Request,
    private readonly storage: () => StorageAccess = () => window.localStorage,
    private readonly locks: LockManager | undefined = availableLocks(),
    private readonly timeout = REQUEST_TIMEOUT
  ) {}

  get pending(): boolean { return !!this.active; }
  get resetAwaitingWrite(): boolean { return !!this.unwritten.reset; }
  get restoreAwaitingWrite(): boolean {
    const owner = this.unwritten.restore?.owner;
    return !!owner && !owner.aborted;
  }
  get loadAwaitingWrite(): 'loaded' | 'created' | undefined {
    const operation = this.unwritten.load?.result.operation;
    return operation === 'loaded' || operation === 'created' ? operation : undefined;
  }

  // A review must never switch from saving an issued guest to creating another
  // guest (or vice versa) while a dialog is open.
  reviewReset(saveIssued: boolean): () => boolean {
    if (this.pending || this.restoreAwaitingWrite || this.resetAwaitingWrite !== saveIssued) return () => false;
    const attempt = this.attempt;
    const expected = this.expected;
    let before: Identity;
    try { before = expected ?? read(this.storage()); }
    catch { return () => false; }
    return () => {
      if (this.pending || this.attempt !== attempt || this.expected !== expected ||
          this.resetAwaitingWrite !== saveIssued) return false;
      try { return sameIdentity(before, read(this.storage())); }
      catch { return false; }
    };
  }

  private forgetRestore = () => {
    this.unwritten.restore?.owner?.removeEventListener('abort', this.forgetRestore);
    this.unwritten.restore = undefined;
  };

  private forgetBindings() {
    this.forgetRestore();
    this.unwritten = {};
  }

  private retryFor(action: SessionAction, owner?: AbortSignal) {
    if (action.kind === 'load' || action.kind === 'reset') return this.unwritten[action.kind];
    const retry = this.unwritten.restore;
    return owner && !owner.aborted && retry?.owner === owner &&
      retry.kind === action.kind && retry.sourceId === action.sourceId ? retry : undefined;
  }

  private remember(binding: UnwrittenBinding) {
    this.seenIdentity = true;
    const { kind, owner, next } = binding;
    if (kind === 'load' || kind === 'reset') {
      this.unwritten[kind] = binding;
      return;
    }
    // A newer verified credential for this same profile supersedes the old
    // credential, even if saving the recovery result itself still needs a retry.
    for (const key of ['load', 'reset'] as const) {
      const prior = this.unwritten[key]?.next;
      if (prior && prior.id === next.id && prior.token !== next.token) this.unwritten[key] = undefined;
    }
    if (!owner) return;
    this.unwritten.restore = binding;
    owner.addEventListener('abort', this.forgetRestore, { once: true });
  }

  private commit(storage: StorageAccess, binding: UnwrittenBinding): SessionResult {
    const { before, next, result, owner } = binding;
    owner?.throwIfAborted();
    try {
      persist(storage, before, next);
    } catch (error) {
      if (error instanceof SessionError && error.issue !== 'storage') throw error;
      // Keep a validated response only in this page. Retrying a write must not replay
      // a guest creation, consume a second transfer code or lose a one-time token.
      this.remember(binding);
      throw new SessionError('storage', undefined, binding.kind === 'load' || binding.kind === 'reset' || !!owner);
    }
    this.forgetBindings();
    this.expected = next;
    this.seenIdentity = true;
    return result;
  }

  cancel() {
    this.attempt++;
    this.forgetBindings();
    this.active?.controller.abort(new SessionError('cancelled'));
    this.active = undefined;
  }

  identityChanged(): boolean {
    if (!this.expected) return false;
    // The first tab may have created the shared guest while we wait for its lock.
    if (!this.seenIdentity && !this.expected.id && !this.expected.token && this.active?.kind === 'load') return false;
    try { return !sameIdentity(read(this.storage()), this.expected); }
    catch { return true; }
  }

  run(action: SessionAction, owner?: AbortSignal): Promise<SessionResult> {
    if (this.active) {
      if (action.kind === 'load' && this.active.kind === 'load') return this.active.promise;
      return Promise.reject(new SessionError('busy'));
    }
    this.attempt++;
    const controller = new AbortController();
    const { signal } = controller;
    const stop = () => controller.abort(new SessionError('cancelled'));
    owner?.addEventListener('abort', stop, { once: true });
    if (owner?.aborted) stop();
    const timer = setTimeout(() => controller.abort(new SessionError('timeout')), this.timeout);
    const promise = this.execute(action, signal, owner)
      .catch((error: unknown) => {
        if (signal.aborted) {
          if (signal.reason?.issue === 'timeout' && this.retryFor(action, owner)) {
            throw new SessionError('timeout', undefined, true);
          }
          throw signal.reason;
        }
        if (error instanceof SessionError) {
          if (error.issue === 'changed' || error.issue === 'unauthorized') this.forgetBindings();
          throw error;
        }
        throw new SessionError('storage', undefined, !!this.retryFor(action, owner));
      })
      .finally(() => {
        clearTimeout(timer);
        owner?.removeEventListener('abort', stop);
        if (this.active?.controller === controller) this.active = undefined;
      });
    this.active = { kind: action.kind, controller, promise };
    return promise;
  }

  private async execute(action: SessionAction, signal: AbortSignal, owner?: AbortSignal): Promise<SessionResult> {
    signal.throwIfAborted();
    const restoring = action.kind === 'file' || action.kind === 'transfer';
    const retry = this.retryFor(action, owner);
    if (!restoring && this.restoreAwaitingWrite) throw new SessionError('busy');
    if (restoring && owner && !retry) {
      // A discarded, superseded or completed dialog cannot redeem again.
      if (this.restoreOwners.has(owner)) {
        if (this.unwritten.restore?.owner === owner) this.forgetRestore();
        throw new SessionError('cancelled');
      }
      this.restoreOwners.add(owner);
    }
    if (this.unwritten.restore && this.unwritten.restore !== retry) this.forgetRestore();
    if (action.kind === 'load' && this.unwritten.reset && !retry) throw new SessionError('busy');
    const storage = this.storage();
    const initial = read(storage);
    if ((retry || action.kind !== 'load') && this.expected && !sameIdentity(initial, this.expected)) {
      throw new SessionError('changed');
    }
    this.expected = initial;
    const work = async (): Promise<SessionResult> => {
      signal.throwIfAborted();
      const original = read(storage);
      const unbound = !this.seenIdentity && initial.id === null && initial.token === null;
      if (!sameIdentity(original, initial) && !(unbound && action.kind === 'load')) {
        throw new SessionError('changed');
      }
      if (retry) return this.commit(storage, retry);
      this.expected = original;
      this.seenIdentity ||= original.id !== null || original.token !== null;
      if (action.kind === 'load' && !original.id?.trim() && this.seenIdentity) {
        throw new SessionError('invalid');
      }
      const loading = action.kind === 'load' && original.id;
      const creating = action.kind === 'reset' || (action.kind === 'load' && !loading);
      if (!loading || !original.token?.trim()) checkWritable(storage);
      const url = loading ? '/api/profile/' + encodeURIComponent(loading)
        : action.kind === 'transfer' ? '/api/profile/transfer-redeem'
        : action.kind === 'file' ? '/api/profile/import' : '/api/auth/guest';
      const body = action.kind === 'file' ? action.payload
        : action.kind === 'transfer' ? { code: action.code } : {};

      let response: Response;
      let data: { profile?: PlayerProfile; authToken?: string; error?: string } | null;
      try {
        response = await this.request(url, loading
          ? { signal, cache: 'no-store' }
          : { signal, method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        data = await response.json().catch(() => null);
      } catch {
        throw new SessionError(creating ? 'creation' : 'unavailable');
      }
      signal.throwIfAborted();
      if (response.status !== 200) {
        if (loading && response.status === 401) throw new SessionError('unauthorized');
        if (loading && response.status === 404) throw new SessionError('missing');
        const detail = (action.kind === 'file' || action.kind === 'transfer') &&
          typeof data?.error === 'string' ? data.error : undefined;
        throw new SessionError(creating ? 'creation' : 'unavailable', detail);
      }
      const profile = data?.profile;
      const token = data?.authToken ?? (loading ? original.token : null);
      if (!validProfile(profile) || typeof token !== 'string' || !token.trim() ||
        (loading && profile.id !== loading) ||
        (action.kind === 'transfer' && profile.id !== action.sourceId)) {
        throw new SessionError('invalid');
      }
      const operation = loading ? 'loaded' : creating ? 'created'
        : action.kind === 'transfer' ? 'transferred'
        : action.kind === 'file' && profile.id !== action.sourceId ? 'copied' : 'restored';
      return this.commit(storage, {
        kind: action.kind, owner, sourceId: restoring ? action.sourceId : undefined,
        before: original, next: { id: profile.id, token },
        result: { profile, operation, ...(response.headers?.get?.('x-action-revision')
          ? { actionRevision: response.headers.get('x-action-revision')! } : {}) },
      });
    };
    // A read with both credentials must not block another tab's explicit change.
    if (this.locks && (retry || !(action.kind === 'load' && initial.id && initial.token))) {
      return this.locks.request('rogue-profile-binding', { signal }, () => untilAbort(signal, work));
    }
    return untilAbort(signal, work);
  }
}
