// Independent allowlist from docs/tasks/mobile-B03/protocol.md §1.
// Never derive an evidence label from arbitrary URL segments or response text.
import assert from 'node:assert/strict';

const guarded = {
  'profile/:id': [
    'safari/buy-item', 'safari/refresh-field', 'safari/throw', 'hub-mart/buy',
    'town/buy-berry', 'bakery/bake', 'town/exchange-supplies', 'town/unique-lab/refresh',
    'town/unique-lab/lock', 'town/cultivate', 'partner/change-form', 'town/dojo-learn',
    'town/breeder-order', 'pc-release', 'pc-cleanup-duplicates',
  ],
  achievements: ['claim', 'claim-all'],
  runs: ['start'],
  'runs/:id': [
    'abandon', 'enter-node', 'sync-route-step', 'complete-node', 'catching-contest-submit',
    'victory-lap', 'victory-lap/report', 'release-mon', 'shop-buy', 'reststop-randoman-trade',
    'honey-tree-bait', 'gameshow-answer', 'sign-buy-intel', 'boss-prep-heal', 'courier-order',
    'daycare-phone', 'tutor-move', 'route-reroll-wild',
  ],
};

const routes = new Map();
const actions = new Map();
const checkAction = 'profile/action-check';
function register(method, template, protocol = 'legacy') {
  const action = template.split('/').filter(k => k !== ':id' && k !== 'once').join('/').replace(':uid', ':id');
  assert(!routes.has(template));
  routes.set(template, { action, protocol, method });
  if (!actions.has(action) || protocol !== 'legacy') actions.set(action, { protocol, method });
}
for (const [root, names] of Object.entries(guarded)) {
  for (const name of names) {
    register('POST', root + '/' + name);
    register('POST', root + '/once/' + name, 'once');
  }
}
register('POST', 'profile/:id/once/action-check', 'check');

for (const route of [
  'health', 'campaigns', 'leaderboard', 'profile/:id/leaderboard', 'victory-lap/leaderboard',
  'hall-of-fame', 'profile/:id/export', 'cards', 'generations', 'charms', 'cosmetics',
  'profile/:id', 'hub/upgrades', 'starters/roll', 'profile/:id/town/dojo-moves/:uid',
  'profile/:id/hub-mart', 'profile/:id/town/unique-lab', 'achievements', 'pokedex/variants',
  'trainers', 'runs/preview-path', 'runs/current/:id',
]) register('GET', route);
for (const route of [
  'profile/import', 'profile/transfer-preview', 'profile/transfer-redeem',
  'auth/guest', 'cards/unlock', 'cards/equip', 'cosmetics/buy-frame', 'cosmetics/equip', 'battles/report',
]) register('POST', route);
for (const name of [
  'transfer-code', 'nickname', 'claim-starter', 'pc-select', 'town-unlock-district', 'town-style',
  'town/unlock-style', 'hub-upgrade', 'berry-harvest', 'partner/manage-moves', 'partner/use-pp-up',
  'partner/equip-item', 'town/ball-guy', 'town/buy-prerun-supply', 'town/expand-supply-slots',
  'town/daycare-growth', 'town/breeder-hatch', 'town/toggle-unique-signal',
]) register('POST', 'profile/:id/' + name);
for (const name of [
  'use-flask', 'battle-sim-start', 'equip-item', 'reorder-moves', 'use-tm', 'use-heal',
  'reorder-party', 'evolve', 'learn-move', 'sync-level', 'toggle-evo-prompt', 'relearn-move', 'delete-move',
]) register('POST', 'runs/:id/' + name);

const prefix = /^\/(?:rogue\/)?api\//;
const unknown = Object.freeze({ action: 'unknown', protocol: 'legacy', classified: false });
const identifier = v => !!v && !['once', 'current', '.', '..'].includes(v) && /^[A-Za-z0-9._~-]+$/.test(v);

// A dynamic subject and the legacy path are for in-memory comparisons only.
function parse(absoluteUrl) {
  if (typeof absoluteUrl !== 'string' || !URL.canParse(absoluteUrl)) return;
  const url = new URL(absoluteUrl);
  if (!/^https?:$/.test(url.protocol) || !prefix.test(url.pathname)) return;
  // URL normalizes dot segments and backslashes. An altered path is not evidence.
  const raw = absoluteUrl.split(/[?#]/, 1)[0];
  if (url.username || url.password || raw.includes('\\') ||
      raw.replace(/^https?:\/\/[^/]+/i, '') !== url.pathname) return;
  const path = url.pathname.replace(prefix, '');
  const parts = path.split('/');
  if (parts.some(p => !p || p.includes(':'))) return;
  let subject;
  if (!routes.has(path)) {
    if (parts[0] === 'profile' || parts[0] === 'runs') {
      const index = parts[0] === 'runs' && parts[1] === 'current' ? 2 : 1;
      subject = parts[index];
      if (!identifier(subject)) return;
      parts[index] = ':id';
      if (parts[0] === 'profile' && parts[2] === 'town' && parts[3] === 'dojo-moves') {
        if (!identifier(parts[4])) return;
        parts[4] = ':uid';
      }
    } else return;
  }
  const entry = routes.get(parts.join('/'));
  if (!entry) return;
  return { ...entry, subject, origin: url.origin, path: '/api/' + path.replace('/once/', '/') };
}

export function actionName(absoluteUrl) {
  return parse(absoluteUrl)?.action ?? 'unknown';
}

export function apiRoute(absoluteUrl, method) {
  const parsed = parse(absoluteUrl);
  if (!parsed || parsed.method !== method) return unknown;
  return { action: parsed.action, protocol: parsed.protocol, classified: true };
}

// Old evidence and mixed-version cases must explicitly select their client.
// No fallback based on what a page happened to send.
const modes = new WeakMap();
const origins = new WeakMap();
export function pageOrigin(page) {
  const origin = origins.get(page.context()) ?? new URL(page.url()).origin;
  assert(origin !== 'null', 'Unknown page origin');
  return origin;
}
export function setObservationProtocol(page, mode) {
  assert(['legacy', 'once'].includes(mode));
  modes.set(page, mode);
}
export function expectedProtocol(page, action) {
  const entry = actions.get(action);
  assert(entry, 'Observer action is not registered');
  return entry.protocol === 'once' ? modes.get(page) ?? 'once' : entry.protocol;
}

// Keep identities private and page-local. A new tab must earn its own binding
// from a confirmed current read. A known run cannot be inferred from its write.
const games = new WeakMap();
const scopes = new WeakMap();
const references = new WeakSet();
const lookups = new WeakMap();
const bodyOwner = new Set(['runs/start','achievements/claim','achievements/claim-all']);
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const validId = value => typeof value === 'string' && !!value.trim() && value !== 'none';

function remember(page, visitor, run) {
  assert(validId(visitor) && (run === null || (validId(run?.id) && run.profileId === visitor)),
    'Cannot confirm this guest or run');
  const runId = run?.id ?? 'none';
  const previous = games.get(page);
  // Launch and abandon change the run, not the identity generation. A signed
  // restore, a profile switch or a fresh authentication starts a new one.
  const binding = previous?.visitor === visitor ? previous.binding : {};
  games.set(page,{ visitor, runId, binding });
}

export function assertVisitor(page,visitor) {
  assert(validId(visitor) && games.get(page)?.visitor === visitor,'Wrong visitor on this page');
}

// A caller with a confirmed launch/read can supply the original run directly.
// Reject disagreement with the page binding instead of replacing it.
export function bindRun(s, run) {
  assert(run && (!s.visitor || run.profileId === s.visitor) && (!s.runId || run.id === s.runId),
    'Scenario and confirmed run disagree');
  const previous = games.get(s.page);
  assert(!previous || (previous.visitor === run.profileId && previous.runId === run.id),
    'Changed run without a confirmed transition');
  remember(s.page,run.profileId,run);
}

function target(scope, parsed) {
  const known = games.get(scope.page);
  // A caller must mark the reset to a freshly authenticated guest explicitly.
  // An ordinary read cannot choose a new owner from an unrelated URL.
  const writing = parsed.method === 'POST';
  const switching = scope.newVisitor === true && parsed.action === 'runs/current';
  const visitor = scope.visitor ?? (switching ? undefined : known?.visitor);
  const runId = scope.runId ?? known?.runId;
  if (writing && known && (visitor !== known.visitor ||
      (parsed.protocol !== 'check' && runId !== known.runId))) return;
  if (parsed.subject && visitor && parsed.subject !== visitor) return;
  if (parsed.protocol !== 'legacy' && !validId(visitor)) return;
  return { visitor, runId, binding:known?.binding };
}

function acceptsRequest(req, parsed, bound) {
  if (parsed.method !== 'POST') return true;
  const headers = req.headers();
  const action = parsed.action;
  const guarded = actions.get(action).protocol === 'once';
  if (parsed.protocol === 'legacy' && guarded &&
    ['x-run-id','x-action-id','x-action-revision'].some(k=>Object.hasOwn(headers,k))) return false;
  if (parsed.protocol === 'once') {
    if (action.startsWith('runs/')) {
      if (!validId(bound.runId) && !(action === 'runs/start' && bound.runId === 'none')) return false;
      if (headers['x-run-id'] !== bound.runId) return false;
    } else if (Object.hasOwn(headers,'x-run-id')) return false;
  }
  if (guarded) {
    let body;
    try { body = req.postDataJSON(); } catch { return false; }
    if (bodyOwner.has(action) && (!validId(bound.visitor) || body?.profileId !== bound.visitor)) return false;
    if (isObject(body) && Object.hasOwn(body,'profileId') && body.profileId !== bound.visitor) return false;
  }
  return true;
}

function address(url, scope, expected, protocol) {
  const parsed = parse(url);
  if (!parsed || parsed.origin !== scope.origin) return;
  const match = expected instanceof RegExp
    ? expected.test(parsed.path)
    : [expected].flat().includes(parsed.action);
  if (match && parsed.protocol === (protocol ?? expectedProtocol(scope.page, parsed.action))) return parsed;
}

export function matchesApi(req, scope, expected, protocol) {
  const parsed = address(req.url(),scope,expected,protocol);
  if (!parsed || parsed.method !== req.method()) return false;
  if (scope.page && req.frame) {
    try { if (req.frame().page() !== scope.page) return false; } catch { return false; }
  }
  const bound = target(scope,parsed);
  if (!bound || !acceptsRequest(req,parsed,bound)) return false;
  scopes.set(req,{ page:scope.page, origin:scope.origin, ...bound });
  return true;
}

// Playwright's URL matcher has no headers or body. Its handler must still
// validate the real request with matchesApi before forwarding or fulfilling.
export function urlFor(scope, expected, protocol) {
  return url => {
    const parsed = address(url.href,scope,expected,protocol);
    return !!parsed && (!parsed.subject || !scope.visitor || parsed.subject === scope.visitor);
  };
}

export function isObservedAction({ action, method, protocol }) {
  const entry = actions.get(action);
  return !!entry && entry.method === method && entry.protocol === protocol;
}

export function writesSince(result, offset, { business, checks = 0, legacy = [] } = {}) {
  const requests = result.apiRequests.slice(offset).filter(r => r.method !== 'GET');
  assert(requests.every(r => r.classified && r.method === 'POST'), 'Unexpected API write');
  const confirmations = requests.filter(r => r.protocol === 'check');
  const writes = requests.filter(r => r.protocol !== 'check');
  assert(confirmations.every(r => r.action === checkAction));
  assert(writes.every(r => isObservedAction(r) || (guardedAction(r.action) &&
    r.protocol === 'legacy' && legacy.includes(r.action))), 'Wrong business protocol');
  assert.deepEqual(writes.filter(r=>guardedAction(r.action) && r.protocol === 'legacy')
    .map(r=>r.action),legacy,'Missing or extra legacy business');
  assert.equal(confirmations.length, checks, 'Unexpected number of action checks');
  if (business) assert.deepEqual(writes.map(r => r.action), business);
  return writes;
}

const replyRows = new WeakMap();
const installed = new WeakSet();
const pageIds = new WeakMap();
function tabId(req, state) {
  let page;
  try { page = req.frame().page(); } catch { return null; }
  if (!pageIds.has(page)) pageIds.set(page, ++state.lastTab);
  return pageIds.get(page);
}
const methods = new Set(['POST', 'GET', 'HEAD', 'PUT', 'DELETE', 'PATCH', 'OPTIONS']);

// A response and a failed request are distinct observations even when the
// response headers arrived before an interrupted body. Keep one request row.
export function watchApi(context, { origin, result, at }) {
  assert(!installed.has(context), 'Duplicate API observer');
  installed.add(context);
  origins.set(context, origin);
  result.apiRequests ??= [];
  result.apiObservation ??= { lastTab: 0, unknown: 0 };
  const byRequest = new WeakMap();
  const record = req => {
    if (byRequest.has(req)) return byRequest.get(req);
    const url = new URL(req.url());
    const method = methods.has(req.method()) ? req.method() : 'OTHER';
    const inScope = url.origin === origin && prefix.test(url.pathname);
    if (!inScope && ['GET', 'HEAD', 'OPTIONS'].includes(method)) return;
    const route = inScope ? apiRoute(req.url(), method) : unknown;
    const row = { id: result.apiRequests.length + 1, at: at(), tab: tabId(req, result.apiObservation),
      method, ...route };
    if (!row.classified) result.apiObservation.unknown++;
    result.apiRequests.push(row);
    byRequest.set(req, row);
    return row;
  };
  context.on('request', record);
  context.on('response', res => {
    const row = record(res.request());
    if (row) {
      const { id, tab, method, action, protocol, classified } = row;
      const reply = { id, at: at(), tab, method, action, protocol, classified, status: res.status() };
      replyRows.set(res.request(), reply);
      result.api.push(reply);
    } else {
      const url = new URL(res.url());
      if (url.origin !== origin || res.status() < 400) return;
      const key = (url.pathname.startsWith('/cdn/') ? 'cdn-' : '') +
        res.request().resourceType() + '-' + res.status();
      result.resourceErrors[key] = (result.resourceErrors[key] ?? 0) + 1;
    }
  });
  context.on('requestfailed', req => {
    const row = record(req);
    if (row) row.failedAt = at();
    const key = req.resourceType() + '-failed';
    result.resourceErrors[key] = (result.resourceErrors[key] ?? 0) + 1;
  });
}

export function assertClassified(result) {
  assert.equal(result.apiObservation.unknown, 0, 'Unclassified API requests, see anonymous request ledger');
}

export function responseFor(s, expected, protocol) {
  return res => matchesApi(res.request(), s, expected, protocol);
}

// Each read must follow the previous response. Parallel dispatch with replies
// that happen to arrive in order does not count as a verified recovery.
export function assertReviewSequence(events, withCheck) {
  const actions = [...(withCheck ? [checkAction] : []), 'profile', 'runs/current'];
  assert.deepEqual(events,actions.flatMap(action => ['request ' + action,'response ' + action]));
}

const revision = /^[0-9a-f]{32}$/;
const operation = /^[0-9a-f]{32}\.[0-9a-f]{32}$/;

const tossResults = new Set(['caught','miss','calmed','broke_free','fled']);
const guardedAction = action => actions.get(action)?.protocol === 'once';
const exactKeys = (obj, keys) => isObject(obj) && Object.keys(obj).length === keys.length &&
  keys.every(key => Object.hasOwn(obj,key));

function checkPayload(data, action, bound) {
  if (data.profile != null) assert(data.profile.id === bound.visitor,'Wrong response owner');
  for (const run of [data.run,data.updatedRun]) {
    if (run == null) continue;
    assert(run.profileId === bound.visitor && validId(run.id),'Wrong response subject');
    if (action === 'runs/start') assert(run.id !== bound.runId,'Launch did not create a new run');
    else assert(run.id === bound.runId,'Wrong response run');
  }
  if (action === 'runs/start') assert(data.run && !data.updatedRun,'Missing launch response');
}

// Key and version never enter a report. Callers retain their separate UI,
// state-difference and SQLite checks even after the envelope is verified.
export function receiptProof(req, response, data, expected, reference) {
  const parsed = parse(req.url());
  assert(parsed && parsed.method === req.method() && parsed.protocol !== 'legacy');
  assert(isObject(data),'Malformed receipt');
  // Playwright APIResponse from a controlled route.fetch has no .request().
  if (typeof response.request === 'function') assert(response.request() === req,'Reply belongs to another request');
  const checking = parsed.protocol === 'check';
  const sent = req.headers();
  const received = response.headers();
  const body = checking ? req.postDataJSON() : undefined;
  const current = received['x-action-revision'];
  const scope = reference ?? scopes.get(req);
  if (scope) {
    assert(scope.origin === parsed.origin && validId(scope.visitor),'Missing receipt subject');
    if (scope.binding) assert(scope.binding === games.get(scope.page)?.binding,'Receipt crossed a page binding');
    assert(matchesApi(req,scope,parsed.action,parsed.protocol),'Receipt from a different subject or run');
  } else assert(checking,'Business receipt without a confirmed subject');
  if (checking) {
    assert(exactKeys(body,['action','actionId']) && guardedAction(body.action),'Invalid lookup request');
    assert(!['x-action-id','x-run-id','x-action-revision'].some(k=>Object.hasOwn(sent,k)));
  }
  const key = checking ? body.actionId : sent['x-action-id'];
  assert(typeof key === 'string' && operation.test(key),'Missing or malformed operation key');
  assert(received['x-action-id'] === key && (!reference?.key || key === reference.key),'Different operation key');
  assert(typeof current === 'string' && revision.test(current),'Invalid response revision');
  if (checking) {
    assert(!key.startsWith(current + '.'),'Lookup retained the original revision');
    if (expected === 'ACTION_CONFLICT') {
      // Only a deliberate wrong-name lookup of the original key is eligible.
      // No outcome can be inferred until the same binding passes both reads.
      assert(references.has(reference) && reference.key === key && reference.binding &&
        reference.binding === games.get(reference.page)?.binding);
      assert(guardedAction(reference.action) && reference.action !== body.action &&
        reference.storedAction === body.action,'No confirmed conflicting marker');
      assert(response.status() === 409 && exactKeys(data,['code','error']) &&
        data.code === 'ACTION_CONFLICT' && typeof data.error === 'string' && !!data.error.trim(),
        'Untrusted lookup conflict');
      const evidence = Object.freeze({ key, current, history:'unknown' });
      lookups.set(evidence,reference);
      return evidence;
    }
    if (reference) assert(!reference.storedAction && reference.action === body.action && reference.key === key,
      'Wrong original action');
    assert(response.status() === 200 && ['APPLIED','REJECTED','CANCELLED','STALE'].includes(expected));
    assert(exactKeys(data,['outcome']) || (exactKeys(data,['outcome','resultCode']) &&
      body.action === 'profile/safari/throw' && expected === 'APPLIED' && tossResults.has(data.resultCode)),
      'Unexpected lookup data');
  } else {
    if (reference?.action) assert(reference.action === parsed.action,'Wrong business action');
    assert(!Object.hasOwn(sent,'x-action-revision'));
    if (expected === 'APPLIED') {
      assert(response.status() === 200 && !Object.hasOwn(data,'code') && !Object.hasOwn(data,'error'));
      assert(!key.startsWith(current + '.'),'Business did not advance revision');
      checkPayload(data,parsed.action,scope);
    } else {
      const replay = expected === 'ACTION_REPLAY';
      assert(typeof data.error === 'string' && data.error.trim().length > 0);
      if (expected === 'REJECTED') {
        assert(response.status() >= 400 && response.status() < 500 && response.status() !== 401);
        assert(data.code === 'ACTION_REJECTED' && !key.startsWith(current + '.'));
      } else {
        assert(replay || expected === 'STALE');
        assert(response.status() === 409 && data.code === (replay ? 'ACTION_REPLAY' : 'ACTION_STALE'));
        if (replay) assert(!key.startsWith(current + '.'),'Replay without a prior revision');
      }
    }
  }
  assert(data.outcome === (expected === 'ACTION_REPLAY' ? 'APPLIED' : expected),'Wrong receipt outcome');
  const evidence = Object.freeze({ key,current });
  if (checking && references.has(reference)) lookups.set(evidence,reference);
  return evidence;
}

// Even an authentic conflict can only establish unknown history. Require two
// fresh same-subject replies on the original page before confirming recovery.
export async function confirmReads(proof, profile, current) {
  const ref = lookups.get(proof);
  assert(ref && ref.binding === games.get(ref.page)?.binding,'Lost lookup binding');
  lookups.delete(proof);
  for (const [response,action] of [[profile,'profile'],[current,'runs/current']]) {
    assert(matchesApi(response.request(),ref,action),'Recovery read changed subject or tab');
    assert(response.status() === 200 && response.headers()['x-action-revision'] === proof.current,
      'Recovery reply failed or its version changed');
    const data = await response.json();
    const saved = games.get(ref.page);
    assert(saved?.binding === ref.binding && saved.visitor === ref.visitor,'Identity changed during recovery');
    if (action === 'profile') assert(data.profile?.id === ref.visitor,'Recovered another profile');
    else assert(saved.runId === 'none' ? data.run === null :
      data.run?.id === saved.runId && data.run.profileId === ref.visitor,'Recovered another run');
  }
}

// Store the original context with a pending operation. Rebinding, even to the
// same guest after an import, invalidates the old reference.
export function pendingReference(s, req, storedAction) {
  const parsed = parse(req.url());
  assert(parsed?.protocol === 'once' && matchesApi(req,s,parsed.action));
  const scope = scopes.get(req);
  const key = req.headers()['x-action-id'];
  assert(scope.binding && typeof key === 'string' && operation.test(key));
  assert(storedAction === undefined || (guardedAction(storedAction) && storedAction !== parsed.action));
  const original = Object.freeze({ ...scope, key, action:parsed.action, storedAction });
  references.add(original);
  return original;
}

export async function appliedReply(res) {
  assert(res.ok(), 'UI action received HTTP ' + res.status());
  const request = res.request();
  const parsed = parse(request.url());
  assert(parsed && parsed.method === request.method() && parsed.protocol !== 'check','Expected an ordinary reply');
  const data = await res.json();
  const scope = scopes.get(request);
  assert(scope,'Reply was not matched against its context');
  if (parsed.protocol === 'once') {
    receiptProof(request,res,data,'APPLIED');
    const row = replyRows.get(request);
    if (row) row.receipt = 'APPLIED';
  }
  if (parsed.action === 'runs/current') {
    assert(!scope.visitor || parsed.subject === scope.visitor);
    remember(scope.page,parsed.subject,data.run);
  }
  else if (parsed.action === 'runs/start') {
    if (parsed.protocol === 'legacy') checkPayload(data,parsed.action,scope);
    remember(scope.page,scope.visitor,data.run);
  } else if (parsed.action === 'runs/abandon') {
    assert(data.ok && data.profile?.id === scope.visitor,'Abandon was not confirmed');
    remember(scope.page,scope.visitor,null);
  } else if (parsed.action === 'profile' || parsed.action === 'profile/claim-starter') {
    assert(data.profile?.id === parsed.subject,'Profile owner mismatch');
  } else if (['profile/import','profile/transfer-redeem','auth/guest'].includes(parsed.action)) {
    games.delete(scope.page);
  }
  return data;
}
