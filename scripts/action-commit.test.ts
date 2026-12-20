import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createHash, randomBytes } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { createGameServer } from '../apps/server/src/index.js';
import { ActionClient } from '../apps/web/src/utils/actionClient.js';
import { checkPartyRelease, checkPcRelease } from '../apps/web/src/utils/releaseResult.js';
import { readRunCheckpoint, requestCheckpoint } from '../apps/web/src/utils/runRecovery.js';
import { ProfileStore } from '../apps/server/src/store.js';
import { invalidateLegacyActions } from '../apps/server/src/actionMaintenance.js';
import { ACTION_ROUTES, ACTION_REVISION, resolveAction } from '../packages/shared/src/actions.js';
import { ACHIEVEMENTS_CATALOG, getPcBoxBucketCapacity, getSafariRoamingEntries, planPcDuplicateCleanup, reviewPcCleanup } from '../packages/rogue-core/src/index.js';
import type { SafariMonRecord, SafariWildPoolEntry } from '../packages/shared/src/types.js';

const secret = randomBytes(32).toString('hex');
const nonce = () => randomBytes(16).toString('hex');
const item = { item: 'safari' };
const purchase = 'profile/safari/buy-item';
const readRevision = (res: { headers: Record<string, unknown> }) => {
  const revision = String(res.headers['x-action-revision']);
  assert.match(revision, ACTION_REVISION);
  return revision;
};

function labFile(t: TestContext) {
  const root = path.resolve('.mobile-lab.local');
  fs.mkdirSync(root, { recursive: true });
  assert.equal(fs.realpathSync(root), root);
  const cwd = fs.mkdtempSync(path.join(root, 'run-'));
  t.after(() => {
    assert.equal(path.dirname(fs.realpathSync(cwd)), root);
    assert.match(path.basename(cwd), /^run-[a-zA-Z0-9]+$/);
    fs.rmSync(cwd, { force: true, recursive: true });
  });
  return path.join(cwd, 'data', 'rogue.sqlite');
}

async function fixture(t: TestContext, file = ':memory:') {
  const stores = new Set<ProfileStore>();
  async function open() {
    const store = new ProfileStore(file);
    const app = await createGameServer(store, secret, true);
    stores.add(store);
    const close = async () => {
      if (stores.delete(store)) { await app.close(); store.close(); }
    };
    return { store, app, close };
  }
  const instances = [await open()];
  // Node runs after hooks in registration order, so the caller owns disk cleanup.
  t.after(async () => { for (const instance of instances) await instance.close(); });
  const first = instances[0];
  const response = await first.app.inject({ method: 'POST', url: '/api/auth/guest', payload: {} });
  assert.equal(response.statusCode, 200);
  const { profile: { id }, authToken } = response.json();
  const token = { 'x-profile-token': authToken as string };
  const initial = readRevision(response);
  const head = () => first.store.actions.revision(id);
  const key = () => head() + '.' + nonce();
  const url = (action: string, legacy = false) => {
    const route = ACTION_ROUTES.find(r => r.name === action)!;
    return (legacy ? route.path : route.once).replace(/:profileId|:id/, id);
  };
  const body = (action: string) => action.startsWith('achievements/') || action === 'runs/start' ? { profileId: id } : {};
  const post = (action: string, key: string, data: object = item, runId?: string, instance = first) =>
    instance.app.inject({
      method: 'POST', url: url(action), payload: { ...body(action), ...data },
      headers: { ...token, 'x-action-id': key, ...(runId && { 'x-run-id': runId }) },
    });
  const check = (actionId: string, action = purchase, instance = first) => instance.app.inject({
    method: 'POST', url: '/api/profile/' + id + '/once/action-check', headers: token,
    payload: { actionId, action },
  });
  const state = () => {
    const profile = first.store.get(id)!;
    return [profile.money, profile.safariBag!.safari];
  };
  const another = async () => {
    const instance = await open();
    instances.push(instance);
    return instance;
  };
  return { ...first, id, token, head, initial, key, url, body, post, check, state, another };
}

test('B03 V0 37 action routes have exact new and legacy templates with the original auth guard', async t => {
  const { app, id, url, body, initial, head, key, token, store } = await fixture(t);
  assert.equal(ACTION_ROUTES.length, 37);
  assert.equal(new Set(ACTION_ROUTES.map(r => r.name)).size, 37);
  assert.equal((await app.inject('/api/health')).json().actionProtocol, 1);
  for (const route of ACTION_ROUTES) {
    assert.equal(resolveAction(url(route.name, true))?.url, url(route.name));
    for (const legacy of [true, false]) {
      const address = url(route.name, legacy);
      const result = await app.inject({ method: 'POST', url: address, payload: body(route.name),
        headers: { 'x-profile-token': 'wrong' } });
      assert.equal(result.statusCode, 401, route.name);
      assert.deepEqual(Object.keys(result.json()), ['error']);
      assert.equal(result.headers['x-action-revision'], undefined);
      assert.equal((await app.inject({ url: address, headers: token })).statusCode, 404);
    }
    if (route.legacy === 'update') {
      const r = await app.inject({ method: 'POST', headers: token, url: url(route.name, true), payload: body(route.name) });
      assert.equal(r.statusCode, 409);
      assert.equal(r.json().code, 'ACTION_UPDATE_REQUIRED');
    }
  }
  const other = store.createGuest();
  const lookup = '/api/profile/' + id + '/once/action-check';
  for (const headers of [{}, { 'x-profile-token': store.getOrCreateToken(other.id) }]) {
    const result = await app.inject({ method: 'POST', url: lookup, headers, payload: { action: purchase, actionId: key() } });
    assert.equal(result.statusCode, 401);
    assert.deepEqual(Object.keys(result.json()), ['error']);
  }
  for (const address of [url('achievements/claim', true), url(purchase), lookup]) {
    const idempotency = address === url(purchase) ? { 'x-action-id': key() } : {};
    const result = await app.inject({ method: 'POST', url: address,
      payload: address === lookup ? { actionId: key(), action: purchase }
        : address === url(purchase) ? item : { profileId: id, questId: 'unknown' },
      headers: { ...token, ...idempotency, 'x-action-revision': initial } });
    assert.equal(result.statusCode, 400);
    assert(!result.json().outcome && !result.headers['x-action-revision']);
    if (address !== lookup) assert.match(result.json().error, /响应版本头/);
  }
  for (const extra of [undefined, '', 'fake', key() + ', ' + key()]) {
    const result = await app.inject({ method: 'POST', url: url(purchase), payload: item,
      headers: { ...token, ...(extra !== undefined ? { 'x-action-id': extra } : {}) } });
    assert.equal(result.statusCode, 400);
  }
  const mismatch = await app.inject({ method: 'POST', url: url(purchase),
    payload: { ...item, profileId: other.id }, headers: { ...token, 'x-action-id': key() } });
  assert.equal(mismatch.statusCode, 400);
  assert.equal((await app.inject({ method: 'POST', url: lookup, headers: token,
    payload: { actionId: key(), action: 'profile/not-allowed' } })).statusCode, 400);
  assert.equal((await app.inject({ method: 'POST', url: url(purchase) + '/other', headers: token, payload: item })).statusCode, 404);
  assert.equal(head(), initial);
});

test('B03 V1 purchase, check, stale delivery and deliberate repurchase are distinct', async t => {
  const { post, check, initial, key, state, head, app, id, token } = await fixture(t);
  const original = key(), competing = key();
  const first = await post(purchase, original);
  assert.equal(first.statusCode, 200);
  assert.equal(first.json().outcome, 'APPLIED');
  assert.equal(first.headers['x-action-id'], original);
  assert.notEqual(readRevision(first), initial);
  assert.deepEqual(state(), [850, 4]);
  assert.equal((await check(original)).json().outcome, 'APPLIED');
  const duplicate = await post(purchase, original);
  assert.equal(duplicate.statusCode, 409);
  assert.equal(duplicate.json().outcome, 'APPLIED');
  assert.equal(duplicate.json().code, 'ACTION_REPLAY');
  assert.equal(duplicate.json().profile, undefined);
  for (const response of [
    await post(purchase, original, { item: 'great' }),
    await post('profile/town/buy-berry', original, { quantity: 1 }),
    await check(original, 'profile/town/buy-berry'),
  ]) assert.equal(response.json().code, 'ACTION_CONFLICT');
  assert.equal((await post(purchase, competing)).json().outcome, 'STALE');
  assert.equal((await check(competing)).json().outcome, 'STALE');
  assert.equal(head(), readRevision(first));
  assert.deepEqual(state(), [850, 4]);
  const again = await post(purchase, key());
  assert.equal(again.statusCode, 200);
  assert.deepEqual(state(), [700, 5]);
  assert.equal((await post(purchase, original)).json().outcome, 'APPLIED');
  for (const url of ['/api/profile/' + id, '/api/runs/current/' + id]) {
    assert.equal(readRevision(await app.inject({ url, headers: token })), readRevision(again));
  }
  assert.deepEqual(state(), [700, 5]);
});

test('B03 V1 cancellation fences an unforwarded request and refusal is terminal after restocking', async t => {
  const { post, check, key, state, head, store, id } = await fixture(t);
  const missing = key();
  const cancelled = await check(missing);
  assert.equal(cancelled.json().outcome, 'CANCELLED');
  assert.equal(readRevision(await check(missing)), readRevision(cancelled));
  const delivered = await post(purchase, missing);
  assert.equal(delivered.statusCode, 409);
  assert.equal(delivered.json().outcome, 'CANCELLED');
  assert.deepEqual(state(), [1000, 3]);
  store.addMoney(id, -1000);
  const denied = key(), before = head();
  const noMoney = await post(purchase, denied);
  assert.equal(noMoney.statusCode, 400);
  assert.equal(noMoney.json().outcome, 'REJECTED');
  assert.match(noMoney.json().error, /金币不足/);
  assert.notEqual(head(), before);
  store.addMoney(id, 1000);
  assert.equal((await check(denied)).json().outcome, 'REJECTED');
  assert.equal((await post(purchase, denied)).json().code, 'ACTION_REPLAY');
  assert.deepEqual(state(), [1000, 3]);
  assert.equal((await post(purchase, key())).statusCode, 200);
});

test('B03 V1 a failed receipt write or a nested async operation cannot leave a partial debit', async t => {
  const { post, key, state, head, store, id } = await fixture(t);
  const fault = key(), original = head(), record = store.actions.record;
  store.actions.record = function(...args) {
    record.apply(this, args);
    throw new Error('receipt-write-fault');
  };
  try { assert.equal((await post(purchase, fault)).statusCode, 500); }
  finally { store.actions.record = record; }
  assert.equal(store.actions.find(id, fault), undefined);
  assert.equal(head(), original);
  let ran = false;
  const asyncWork = async () => { ran = true; };
  assert.throws(() => store.runInTransaction(asyncWork as never), /synchronous/);
  assert.equal(ran, false);
  assert.throws(() => store.runInTransaction(() => {
    store.addMoney(id, -150);
    store.runInTransaction((() => ({ then() {} })) as never);
  }), /thenable/);
  assert.deepEqual(state(), [1000, 3]);
  assert.equal((await post(purchase, fault)).statusCode, 200);
  assert.deepEqual(state(), [850, 4]);
});

test('B03 V1 concurrent connections, retention, same database restart and an offline legacy handoff', async t => {
  const file = labFile(t);
  const f = await fixture(t, file);
  const peer = await f.another();
  const same = f.key();
  const concurrent = await Promise.all([f.post(purchase, same), f.post(purchase, same, item, undefined, peer)]);
  assert.deepEqual(concurrent.map(x => x.statusCode).sort(), [200, 409]);
  const race = await Promise.all([f.post(purchase, f.key()), f.post(purchase, f.key(), item, undefined, peer)]);
  assert.deepEqual(race.map(r => r.statusCode).sort(), [200, 409]);
  assert.deepEqual(f.state(), [700, 5]);
  const before = f.head();
  await peer.close();
  await f.close();
  const reopened = await f.another();
  assert.equal(reopened.store.actions.revision(f.id), before);
  assert.equal((await f.post(purchase, same, item, undefined, reopened)).json().code, 'ACTION_REPLAY');
  assert.equal((await f.check(same, purchase, reopened)).json().outcome, 'APPLIED');
  await reopened.close();
  assert.throws(() => invalidateLegacyActions(file, [f.id, 'missing-owner']));
  assert.throws(() => invalidateLegacyActions(path.resolve('not-allowed.sqlite'), [f.id]));
  assert.deepEqual(invalidateLegacyActions(file, [f.id]), { rotated: 1 });
  const switched = await f.another();
  const stale = before + '.' + nonce();
  assert.equal((await f.post(purchase, stale, item, undefined, switched)).json().outcome, 'STALE');
  assert.equal((await f.check(same, purchase, switched)).json().outcome, 'APPLIED');
  for (let i = 0; i < 129; i++) {
    const key = switched.store.actions.revision(f.id) + '.' + nonce();
    assert.equal((await f.check(key, purchase, switched)).json().outcome, 'CANCELLED');
  }
  assert.equal((await f.post(purchase, same, item, undefined, switched)).json().outcome, 'STALE');
  assert.equal(switched.store.get(f.id)!.money, 700);
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    assert.equal(db.prepare('SELECT count(*) AS n FROM action_receipts WHERE profile_id=?').get(f.id)!.n, 128);
    const sample = db.prepare('SELECT * FROM action_receipts LIMIT 1').get()!;
    assert.deepEqual(Object.keys(sample).sort(), ['action','action_id','outcome','profile_id','request_hash','result_code','seq']);
    assert.equal(sample.request_hash, null);
  } finally { db.close(); }
  await switched.close();
});

test('B03 V1 signed same-ID restore isolates the old key; an identical action in another profile is independent', async t => {
  const f = await fixture(t);
  const archive = await f.app.inject({ url: '/api/profile/' + f.id + '/export', headers: f.token });
  const old = f.key();
  assert.equal((await f.post(purchase, old)).statusCode, 200);
  const restore = await f.app.inject({ method: 'POST', url: '/api/profile/import', payload: archive.json(), headers: f.token });
  assert.equal(restore.json().profile.id, f.id);
  assert.equal(restore.json().verifiedSignature, true);
  assert.equal((await f.post(purchase, old)).json().outcome, 'STALE');
  assert.equal((await f.check(old)).json().outcome, 'STALE');
  assert.deepEqual(f.state(), [1000, 3]);
  const other = f.store.createGuest();
  const res = await f.app.inject({ method: 'POST', url: f.url(purchase).replace(f.id, other.id), payload: item,
    headers: { 'x-profile-token': f.store.getOrCreateToken(other.id), 'x-action-id': old } });
  assert.equal(res.json().outcome, 'STALE');
  assert.equal(f.store.get(other.id)!.money, 1000);
});

test('B03 V6 bulk claims never expand after confirmation, legacy single claims stay available', async t => {
  const f = await fixture(t);
  const [a, b] = ACHIEVEMENTS_CATALOG.slice(0, 2).map(x => x.id);
  const profile = f.store.get(f.id)!;
  profile.completedQuests = [a, b];
  f.store.saveProfile(profile);
  const prior = f.key();
  assert.equal((await f.post('achievements/claim-all', prior, { actionExpected: { questIds: [a] } })).json().outcome, 'REJECTED');
  assert.deepEqual(f.store.get(f.id)!.claimedQuests, []);
  const claim = () => f.app.inject({ method: 'POST', url: f.url('achievements/claim', true),
    payload: { profileId: f.id, questId: a }, headers: f.token });
  assert.equal((await claim()).statusCode, 200);
  const after = f.head();
  assert.equal((await claim()).statusCode, 400);
  assert.equal(f.head(), after);
  const one = f.key(), selection = { actionExpected: { questIds: [b] } };
  const result = await f.post('achievements/claim-all', one, selection);
  assert.deepEqual(result.json().claimedIds, [b]);
  const paid = f.store.get(f.id)!;
  assert.equal((await f.post('achievements/claim-all', one, selection)).json().code, 'ACTION_REPLAY');
  assert.deepEqual(f.store.get(f.id), paid);
});

async function embark(f: Awaited<ReturnType<typeof fixture>>) {
  const visitor = f.store.get(f.id)!;
  visitor.safariSpeciesIds = ['treecko'];
  f.store.saveProfile(visitor);
  const action = 'runs/start', payload = { starterSpeciesId: 'treecko', difficulty: 'AVERAGE', battleFormat: 'SINGLES' };
  const key = f.key();
  const started = await f.post(action, key, payload, 'none');
  assert.equal(started.statusCode, 200, started.json().error);
  const run = f.store.getActiveRun(f.id)!;
  assert.equal((await f.post(action, key, payload, 'none')).json().code, 'ACTION_REPLAY');
  assert.equal(f.store.getActiveRun(f.id)!.id, run.id);
  return run;
}

test('B03 V7 delayed abandonment cannot delete a different adventure', async t => {
  const f = await fixture(t);
  const run = await embark(f);
  const abandon = f.key();
  assert.equal((await f.post('runs/abandon', abandon, {}, run.id)).statusCode, 200);
  assert.equal(f.store.getActiveRun(f.id), null);
  const next = await embark(f);
  assert.notEqual(run.id, next.id);
  assert.equal((await f.post('runs/abandon', abandon, {}, run.id)).json().code, 'ACTION_REPLAY');
  assert.equal((await f.post('runs/abandon', f.key(), {}, run.id)).json().code, 'ACTION_STALE');
  assert.equal(f.store.getActiveRun(f.id)!.id, next.id);
});

test('B03 V7 route defeat rolls back the leaderboard and economy together when the final save fails', async t => {
  const f = await fixture(t);
  const run = await embark(f);
  const node = run.nodes[0];
  node.roomType = 'ROUTE';
  run.activeNodeId = node.id;
  f.store.saveRun(run);
  const start = f.store.get(f.id)!;
  const action = 'runs/sync-route-step', original = f.key();
  const payload = { nodeId: node.id, outcome: 'LOSE', party: run.party.map(m => ({ ...m, currentHp: 0 })),
    battleKind: 'WILD', bag: run.bag, moneyDelta: 0 };
  const save = f.store.saveRunAndProfile;
  let observed = false;
  f.store.saveRunAndProfile = function(next, profile) {
    save.call(this, next, profile);
    observed = this.getLeaderboard().some(e => e.profileId === f.id);
    throw new Error('after-ranked-defeat');
  };
  try { assert.equal((await f.post(action, original, payload, run.id)).statusCode, 500); }
  finally { f.store.saveRunAndProfile = save; }
  assert(observed, 'A real leaderboard insertion must precede the injected fault');
  assert.equal(f.store.getLeaderboard().length, 0);
  assert.equal(f.store.getActiveRun(f.id)!.status, 'ACTIVE');
  assert.deepEqual(f.store.get(f.id), start);
  assert.equal(f.store.actions.find(f.id, original), undefined);
  assert.equal((await f.post(action, original, payload, run.id)).statusCode, 200);
  assert.equal((await f.post(action, original, payload, run.id)).json().code, 'ACTION_REPLAY');
  assert.equal(f.store.getLeaderboard().length, 1);
  assert.equal(f.store.getActiveRun(f.id)!.status, 'DEFEAT');
});

function safariTarget(bucket: 'regular' | 'legend' | 'unique' | 'exotic'): SafariWildPoolEntry {
  const legend = bucket === 'legend';
  return {
    uid: 'field', speciesId: legend ? 'mewtwo' : 'treecko', dexNum: legend ? 150 : 252,
    name: legend ? 'Mewtwo' : 'Treecko', ability: legend ? 'Pressure' : 'Overgrow', nature: 'Hardy',
    ivs: { hp: 10, atk: 10, def: 10, spa: 10, spd: 10, spe: 10 }, shiny: false, isLegendary: legend,
    caughtAt: '2026-10-01T00:00:00Z', priority: 1,
    ...(bucket === 'unique' ? { isUniqueVariant: true } : {}),
    ...(bucket === 'exotic' ? { isUniqueVariant: true, uniqueMeta: {
      uniqueId: 'legacy', rarity: 'EXOTIC' as const, exoticMoveIds: [],
    } } : {}),
  };
}

function pcGroup(target: SafariWildPoolEntry, size: number): SafariMonRecord[] {
  return Array.from({ length: size }, (_, index) => ({
    ...target, uid: 'stored-' + index, pokeball: 'poke-ball' as const,
  }));
}

test('B03 V4 normal full boxes refuse before charging, a new throw is possible after releasing one', async t => {
  const labels = { regular: '常规仓', legend: '传说仓', unique: '独特仓', exotic: '异域仓' };
  for (const bucket of ['regular', 'legend', 'unique', 'exotic'] as const) {
    const f = await fixture(t);
    const target = safariTarget(bucket);
    const profile = f.store.get(f.id)!;
    const size = getPcBoxBucketCapacity(bucket);
    profile.safariWildPool = [target];
    if (bucket === 'legend') {
      // Check capacity while this target is visible, and check the old
      // cross-area input separately below.
      profile.hubUpgrades.push('hub_safari_legends');
      profile.safariOverworld = { area: 'legends_cave', roamingUids: [target.uid] };
    }
    profile.safariMons = pcGroup(target, size);
    profile.safariBag!.master = 1;
    f.store.saveProfile(profile);
    const before = f.store.get(f.id)!;
    const command = 'profile/safari/throw';
    const body = { item: 'master', targetUid: target.uid, accuracy: 'excellent' };
    const original = f.key();
    const res = await f.post(command, original, body);
    assert.equal(res.statusCode, 400, bucket);
    assert.equal(res.json().outcome, 'REJECTED');
    assert(res.json().error.includes(labels[bucket] + '已满'));
    assert.deepEqual(f.store.get(f.id), before);
    const removed = await f.post('profile/pc-release', f.key(), { uid: before.safariMons![0].uid });
    assert.equal(removed.statusCode, 200, bucket);
    assert.equal((await f.post(command, original, body)).json().outcome, 'REJECTED');
    const accepted = f.key();
    const result = await f.post(command, accepted, body);
    assert.equal(result.statusCode, 200, bucket);
    const data = result.json();
    assert.equal(data.result, 'caught');
    assert.equal(data.upgradedPc, true);
    assert.equal(data.refundMoney, 0);
    assert.equal(data.profile.safariMons.length, size);
    assert(data.profile.safariMons.some((m: SafariMonRecord) => m.uid === data.caughtRecord.uid));
    assert.equal(data.profile.safariWildPool.length, 0);
    assert.equal(data.profile.safariBag.master, 0);
    assert.deepEqual((await f.check(accepted, command)).json(), { outcome: 'APPLIED', resultCode: 'caught' });
    assert.equal((await f.post(command, accepted, body)).json().code, 'ACTION_REPLAY');
    assert.deepEqual(f.store.get(f.id), data.profile);
  }
});

test('B03 V4 only deliberately inconsistent legacy classification exercises the existing intake fallback', async t => {
  const f = await fixture(t);
  const profile = f.store.get(f.id)!;
  const actual = safariTarget('legend');
  // Pre-check reads the stored flag; intake recomputes the true species classification.
  profile.safariWildPool = [{ ...actual, isLegendary: false }];
  profile.safariMons = pcGroup(actual, getPcBoxBucketCapacity('legend'));
  profile.safariBag!.master = 1;
  f.store.saveProfile(profile);
  const before = f.store.get(f.id)!;
  const command = 'profile/safari/throw', key = f.key();
  const body = { item: 'master', targetUid: actual.uid, accuracy: 'excellent' };
  const result = await f.post(command, key, body);
  assert.equal(result.statusCode, 200);
  const data = result.json();
  assert.equal(data.upgradedPc, false);
  assert.equal(data.refundMoney, 300);
  assert.equal(data.profile.money, before.money + data.refundMoney);
  assert.equal(data.profile.safariBag.master, 0);
  assert.deepEqual(data.profile.safariWildPool, []);
  assert.deepEqual(data.profile.safariMons, before.safariMons);
  assert.equal((await f.post(command, key, body)).json().code, 'ACTION_REPLAY');
  assert.deepEqual(f.store.get(f.id), data.profile);
});

test('B03 V5 cleanup never expands a stale selection or issues the same refund twice', async t => {
  const f = await fixture(t);
  const profile = f.store.get(f.id)!;
  profile.safariMons = pcGroup(safariTarget('regular'), 3);
  const selected = planPcDuplicateCleanup(profile);
  assert(selected.removeCount > 0);
  const command = 'profile/pc-cleanup-duplicates';
  const body = { actionExpected: { removeUids: selected.removeUids, refundMoney: selected.refundMoney } };
  profile.safariMons.push({ ...profile.safariMons[0], uid: 'added' });
  f.store.saveProfile(profile);
  const before = f.store.get(f.id)!;
  const mismatch = await f.post(command, f.key(), body);
  assert.equal(mismatch.statusCode, 409);
  assert.equal(mismatch.json().outcome, 'REJECTED');
  assert.deepEqual(f.store.get(f.id), before);
  const confirmed = planPcDuplicateCleanup(before);
  const fresh = { actionExpected: { removeUids: confirmed.removeUids, refundMoney: confirmed.refundMoney } };
  const second = f.key();
  const ok = await f.post(command, second, fresh);
  assert.equal(ok.json().removedCount, confirmed.removeCount);
  assert.equal((await f.post(command, second, fresh)).json().code, 'ACTION_REPLAY');
  assert.equal(f.store.get(f.id)!.money, before.money + confirmed.refundMoney);
  assert.deepEqual(f.store.get(f.id)!.safariMons, before.safariMons!.filter(m => !confirmed.removeUids.includes(m.uid)));
});

test('B03 V1 damaged marker race permits only one same-revision purchase, then an explicit fresh purchase', async t => {
  const f = await fixture(t);
  const delayed = f.key(), manual = f.key();
  const replies = await Promise.all([f.post(purchase, delayed), f.post(purchase, manual)]);
  const outcomes = replies.map(r => r.json().outcome);
  assert.deepEqual([...outcomes].sort(), ['APPLIED', 'STALE']);
  assert.deepEqual(f.state(), [850, 4]);
  const stale = outcomes[0] === 'STALE' ? delayed : manual;
  const checked = await f.check(stale);
  assert.equal(checked.json().outcome, 'STALE');
  const profile = await f.app.inject({ url: '/api/profile/' + f.id, headers: f.token });
  const current = await f.app.inject({ url: '/api/runs/current/' + f.id, headers: f.token });
  assert.equal(readRevision(profile), readRevision(checked));
  assert.equal(readRevision(current), readRevision(checked));
  assert.equal((await f.post(purchase, f.key())).statusCode, 200);
  assert.deepEqual(f.state(), [700, 5]);
});

async function connectedClient(t: TestContext, f: Awaited<ReturnType<typeof fixture>>) {
  const entries = new Map<string, string>();
  const storage = {
    get length() { return entries.size; },
    setItem: (k: string, v: string) => { entries.set(k, v); },
    getItem: (k: string) => entries.get(k) ?? null,
    removeItem: (k: string) => { entries.delete(k); },
    key: (n: number) => [...entries.keys()][n] ?? null,
    clear: () => { entries.clear(); },
  };
  const client = new ActionClient(() => storage);
  t.after(() => client.clear());
  const signal = new AbortController().signal;
  const runs: string[] = [];
  const transport = async (url: string, init: RequestInit) => {
    const headers = new Headers(init.headers);
    if (headers.has('x-run-id')) runs.push(headers.get('x-run-id')!);
    const result = await f.app.inject({
      method: init.method === 'POST' ? 'POST' : 'GET', url,
      headers: { ...f.token, ...Object.fromEntries(headers) },
      ...(init.body && { payload: String(init.body) }),
    });
    const replyHeaders = new Headers();
    for (const field of ['x-action-revision', 'x-action-id']) {
      if (result.headers[field]) replyHeaders.set(field, String(result.headers[field]));
    }
    return new Response(result.body, { status: result.statusCode, headers: replyHeaders });
  };
  assert.equal((await client.probe(transport))?.actionProtocol, 1);
  return { client, transport, entries, runs, signal };
}

test('B03 client + Fastify confirms the run after B02 validation; interruption checks the actual saved state', async t => {
  const f = await fixture(t);
  const guest = f.store.get(f.id)!;
  guest.safariSpeciesIds = ['treecko'];
  f.store.saveProfile(guest);
  const { client, transport, entries, runs, signal } = await connectedClient(t, f);
  let recovered = false;
  client.bind({
    id: f.id, valid: () => true, unauthorized: () => assert.fail(),
    recover(profile, checkpoint) {
      assert.equal(profile.id, f.id);
      assert.equal(checkpoint.run, null);
      recovered = true;
    },
  }, f.initial);
  const current = await requestCheckpoint(transport, '/api/runs/current/' + f.id, signal);
  client.current(f.id, readRunCheckpoint(current, f.id).run, current);
  const send = (url: string, init: RequestInit) => client.submit(transport, resolveAction(url)!, init, true);
  const start = await requestCheckpoint(send, '/api/runs/start', signal, {
    profileId: f.id, starterSpeciesId: 'treecko', difficulty: 'AVERAGE', battleFormat: 'SINGLES',
  });
  const checkpoint = readRunCheckpoint(start, f.id);
  assert.equal(checkpoint.run?.status, 'ACTIVE');
  assert.equal(entries.size, 1);
  assert.equal(client.snapshot().state, 'saving');
  client.acceptCheckpoint(start);
  assert.equal(entries.size, 0);
  const abandon = await requestCheckpoint(send, f.url('runs/abandon', true), signal, {});
  assert.deepEqual(runs, ['none', checkpoint.run!.id]);
  assert.equal(entries.size, 1);
  assert(client.requireReview());
  assert.throws(() => client.acceptCheckpoint(abandon));
  assert.equal(f.store.getActiveRun(f.id), null);
  await client.recover(transport);
  assert(recovered);
  assert.equal(entries.size, 0);
  assert.match(client.snapshot().message, /已保存/);
  const shop = resolveAction(f.url(purchase, true))!;
  const buy = await client.submit(transport, shop, { body: JSON.stringify(item) }, false);
  assert.equal(buy.status, 200);
  assert.equal((await buy.json()).profile.money, f.store.get(f.id)!.money);
});

test('B03 issue 25: mislabelled action after a real debit recovers without replay, then accepts an intentional new purchase', async t => {
  const f = await fixture(t);
  const { client, transport, entries } = await connectedClient(t, f);
  const recovered: number[] = [];
  const binding = {
    id: f.id, valid: () => true, unauthorized: () => assert.fail(),
    recover: (profile: { money: number }) => { recovered.push(profile.money); },
  };
  client.bind(binding, f.initial);
  const shop = resolveAction(f.url(purchase, true))!;
  const init = { method: 'POST', body: JSON.stringify(item) };
  assert.deepEqual(f.state(), [1000, 3]);
  const lost = await client.submit(async (url, body) => {
    await transport(url, body);
    throw new Error('response dropped');
  }, shop, init, false);
  assert.equal(lost.status, 503);
  assert.deepEqual(f.state(), [850, 4]);
  assert.equal(entries.size, 1);
  const [[marker, raw]] = entries;
  const { actionId } = JSON.parse(raw);
  const before = f.head();
  const original = f.store.actions.find(f.id, actionId);
  assert.equal(original?.action, purchase);
  assert.equal(original?.outcome, 'APPLIED');
  const damaged = { actionId, action: 'profile/safari/throw' };
  entries.set(marker, JSON.stringify(damaged));
  // Startup has already read the newest profile version. Compare the check
  // with the version in the original operation key, not the new binding.
  client.bind(binding, before);
  const calls: string[] = [];
  const replies: number[] = [];
  await client.recover(async (url, req) => {
    calls.push(req.method + ' ' + url);
    if (req.method === 'POST') assert.deepEqual(JSON.parse(String(req.body)), damaged);
    const res = await transport(url, req);
    replies.push(res.status);
    return res;
  });
  assert.deepEqual(calls, [
    'POST /api/profile/' + f.id + '/once/action-check',
    'GET /api/profile/' + f.id,
    'GET /api/runs/current/' + f.id,
  ]);
  assert.deepEqual(replies, [409, 200, 200]);
  assert.deepEqual(recovered, [850]);
  assert.equal(entries.size, 0);
  assert.match(client.snapshot().message, /无法确认上次结果/);
  assert.doesNotMatch(client.snapshot().message, /已退款|未生效|操作已保存/);
  assert.equal(client.hasReview(), false);
  assert.deepEqual(f.state(), [850, 4]);
  assert.equal(f.head(), before);
  assert.deepEqual(f.store.actions.find(f.id, actionId), original);
  assert.equal((await client.submit(transport, shop, init, false)).status, 200);
  assert.deepEqual(f.state(), [700, 5]);
  assert.equal(entries.size, 0);
});

// #59: observe actual protected requests and the authenticated current response.
// Compare full objects in memory. Failures must not print a save, token or raw action ID.
const reroll = 'runs/route-reroll-wild';
type Lab = Awaited<ReturnType<typeof fixture>>;
const actionRef = (id: string, key: string) => createHash('sha256').update(JSON.stringify([id, key])).digest('hex');
const samePrivate = (a: unknown, b: unknown) => assert(isDeepStrictEqual(a, b), 'Protected values differ');

async function enterRerollRoute(f: Lab) {
  const profile = f.store.get(f.id)!;
  profile.safariMons = pcGroup(safariTarget('regular'), 1);
  profile.safariSpeciesIds = ['treecko'];
  profile.hubUpgrades = ['town_square_school'];
  f.store.saveProfile(profile);
  const seed = 'B03-SEVEN-SERVER-1';
  const started = await f.post('runs/start', f.key(), {
    seed, starterSpeciesId: 'treecko', starterUid: profile.safariMons[0].uid,
    difficulty: 'AVERAGE', battleFormat: 'SINGLES', campaignId: 'standard',
  }, 'none');
  assert.equal(started.statusCode, 200);
  const run = f.store.getActiveRun(f.id)!;
  assert.equal(run.seed, seed);
  const { selectableNodeIds } = started.json();
  const nodeId = run.nodes.find(n => n.roomType === 'ROUTE' && selectableNodeIds.includes(n.id))!.id;
  const enter = () => f.post('runs/enter-node', f.key(), { nodeId }, run.id);
  const entry = await enter();
  assert.equal(entry.statusCode, 200);
  const body = { nodeId, targetType: 'Water' };
  const current = (instance: Pick<Lab, 'app'> = f) => instance.app.inject({
    url: '/api/runs/current/' + f.id, headers: f.token,
  });
  const pay = (key: string, targetType = body.targetType, instance: Pick<Lab, 'app' | 'store' | 'close'> = f) =>
    f.post(reroll, key, { nodeId, targetType }, run.id, instance);
  return { nodeId, run, enter, entry: entry.json().routeExplore, body, current, pay };
}

test('B03 #59 dropped success recovers the exact charged spot without changing the route or replaying', async t => {
  const f = await fixture(t);
  const { run, body, current, entry, enter, pay } = await enterRerollRoute(f);
  const before = f.store.getActiveRun(f.id)!;
  const profile = f.store.get(f.id);
  const { client, transport, signal, entries } = await connectedClient(t, f);
  let recovered = false;
  client.bind({
    id: f.id, valid: () => true, unauthorized: () => assert.fail(),
    recover: (_, checkpoint) => { recovered = checkpoint.run?.money === before.money - 150; },
  }, f.head());
  const path = '/api/runs/current/' + f.id;
  const initial = await requestCheckpoint(transport, path, signal);
  assert(!Object.hasOwn(initial as object, 'routeRerollResults'));
  client.current(f.id, readRunCheckpoint(initial, f.id).run, initial);
  const sent: Response[] = [];
  const lost = await client.submit(async (url, init) => {
    sent.push(await transport(url, init));
    throw new Error('Drop the committed HTTP response');
  }, resolveAction(f.url(reroll, true))!, { body: JSON.stringify(body) }, false);
  assert.equal(lost.status, 503);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].status, 200);
  const key = sent[0].headers.get('x-action-id')!;
  const { newSpot, outcome } = await sent[0].json();
  assert.equal(outcome, 'APPLIED');
  assert(newSpot.isRare && newSpot.mon.uid && newSpot.mon.speciesId);
  const saved = f.store.getActiveRun(f.id)!;
  assert.equal(saved.money, before.money - 150);
  assert.equal(saved.routeRerollCount, 1);
  assert.equal(saved.stats.totalMoneySpent, (before.stats.totalMoneySpent ?? 0) + 150);
  samePrivate(saved.party, before.party);
  samePrivate(saved.routeProgressByNode, before.routeProgressByNode);
  samePrivate(f.store.get(f.id), profile);
  assert(!JSON.stringify(saved).includes(newSpot.id));
  const rev = f.head();
  const reads: Response[] = [];
  await client.recover(async (url, init) => {
    const res = await transport(url, init);
    reads.push(res.clone());
    return res;
  });
  assert(recovered && !entries.size);
  assert.equal(reads.length, 3);
  assert(reads.every(res => res.status === 200 && res.headers.get('x-action-revision') === rev));
  assert(reads[0].headers.get('x-action-id') === key);
  samePrivate(await reads[0].json(), { outcome: 'APPLIED' });
  assert((await reads[1].json()).profile.id === f.id);
  const expected = [{ actionRef: actionRef(f.id, key), runId: run.id, stage: run.stage,
    ...body, rollCount: 1, newSpot }];
  samePrivate((await reads[2].json()).routeRerollResults, expected);
  const replay = await pay(key);
  assert.equal(replay.statusCode, 409);
  assert.equal(replay.json().code, 'ACTION_REPLAY');
  assert.equal(replay.json().outcome, 'APPLIED');
  assert(!replay.body.includes(newSpot.id));
  assert.equal((await pay(key, 'Fire')).json().code, 'ACTION_CONFLICT');
  assert.equal((await f.post('runs/enter-node', key, { nodeId: body.nodeId }, run.id)).json().code, 'ACTION_CONFLICT');
  assert(f.head() === rev);
  samePrivate(f.store.getActiveRun(f.id), saved);
  const reentry = (await enter()).json().routeExplore;
  samePrivate(reentry.wildSpots, entry.wildSpots);
  samePrivate((await current()).json().routeRerollResults, expected);
});

test('B03 #59 reverse-order checks match each paid key, even for two choices of the same type', async t => {
  const f = await fixture(t);
  const { run, nodeId, pay, current } = await enterRerollRoute(f);
  const keys: string[] = [];
  const expected = [];
  const held = [];
  for (const targetType of ['Water', 'Fire', 'Fire']) {
    const key = f.key();
    keys.push(key);
    const response = await pay(key, targetType);
    assert.equal(response.statusCode, 200);
    const { newSpot } = response.json();
    expected.push({ actionRef: actionRef(f.id, key), runId: run.id, stage: run.stage,
      nodeId, targetType, rollCount: keys.length, newSpot });
    const read = await current();
    assert(!keys.some(k => read.body.includes(k)));
    samePrivate(read.json().routeRerollResults, expected);
    held.push({ read, check: await f.check(key, reroll) });
  }
  const rev = f.head();
  assert.equal(new Set(expected.map(x => x.newSpot.id)).size, 3);
  for (const i of [2, 1, 0]) {
    const check = await f.check(keys[i], reroll);
    assert(check.headers['x-action-id'] === keys[i] && readRevision(check) === rev);
    samePrivate(check.json(), { outcome: 'APPLIED' });
    const read = await current();
    assert(readRevision(read) === rev);
    // An earlier successful receipt may arrive after another debit. Its version
    // cannot authorize a fresh snapshot, even when its action still matches.
    assert(held[i].check.headers['x-action-id'] === keys[i]);
    assert(readRevision(held[i].check) === readRevision(held[i].read));
    assert.equal(readRevision(held[i].check) === rev, i === 2);
    samePrivate(held[i].read.json().routeRerollResults, expected.slice(0, i + 1));
    samePrivate(read.json().routeRerollResults, expected);
    assert.equal((await pay(keys[i], expected[i].targetType)).json().code, 'ACTION_REPLAY');
  }
  const saved = f.store.getActiveRun(f.id)!;
  assert.equal(saved.money, run.money - 450);
  assert.equal(saved.routeRerollCount, 3);
  assert.equal(saved.stats.totalMoneySpent, (run.stats.totalMoneySpent ?? 0) + 450);
  assert(f.head() === rev);
});

test('B03 #59 no paid result on cancellation, invalid selection, wrong run, old client or insufficient funds', async t => {
  const f = await fixture(t);
  const { run, body, pay, current } = await enterRerollRoute(f);
  const before = f.store.getActiveRun(f.id)!;
  const cancelled = f.key();
  const stale = f.key();
  assert.equal((await f.check(cancelled, reroll)).json().outcome, 'CANCELLED');
  assert.equal((await pay(cancelled)).json().outcome, 'CANCELLED');
  assert.equal((await pay(stale)).json().code, 'ACTION_STALE');
  assert.equal((await f.post(reroll, f.key(), body, 'another-run')).json().code, 'ACTION_STALE');
  assert.equal((await f.app.inject({ method: 'POST', url: f.url(reroll, true), headers: f.token,
    payload: body })).json().code, 'ACTION_UPDATE_REQUIRED');
  const denied = f.key();
  assert.equal((await pay(denied, 'unknown')).json().outcome, 'REJECTED');
  assert.equal((await f.check(denied, reroll)).json().outcome, 'REJECTED');
  assert.equal((await f.post(reroll, f.key(), { ...body, nodeId: 'another-node' }, run.id)).json().outcome, 'REJECTED');
  samePrivate(f.store.getActiveRun(f.id), before);
  f.store.saveRun({ ...before, money: 149 });
  assert.equal((await pay(f.key())).json().outcome, 'REJECTED');
  assert.equal(f.store.getActiveRun(f.id)!.money, 149);
  assert(!('routeRerollResults' in (await current()).json()));
});

test('B03 #59 only an active, unconsumed spot from the original run, stage and route can be read', async t => {
  const f = await fixture(t);
  const { run, nodeId, current, pay } = await enterRerollRoute(f);
  const firstKey = f.key();
  const first = (await pay(firstKey)).json().newSpot;
  const second = (await pay(f.key(), 'Fire')).json().newSpot;
  const saved = f.store.getActiveRun(f.id)!;
  // These stale snapshots intentionally keep the original node ID and counter.
  for (const state of [
    { status: 'DEFEAT' as const }, { stage: saved.stage + 1 }, { completedNodeIds: [nodeId] },
    { activeNodeId: null }, { activeNodeId: 'unselected' }, { routeRerollCount: 0 },
    { nodes: saved.nodes.map(n => ({ ...n, roomType: 'RESTSTOP' as const })) },
  ]) {
    f.store.saveRun({ ...saved, ...state });
    assert(!('routeRerollResults' in (await current()).json()));
  }
  f.store.saveRun(saved);
  const step = { nodeId, party: saved.party, bag: saved.bag, moneyDelta: 0 };
  const consumed = await f.post('runs/sync-route-step', f.key(), {
    ...step, outcome: 'LOOT', progress: { consumedSpotIds: [first.id] },
  }, run.id);
  assert.equal(consumed.statusCode, 200);
  const remaining = (await current()).json().routeRerollResults;
  assert.equal(remaining.length, 1);
  samePrivate(remaining[0].newSpot, second);
  const exit = await f.post('runs/complete-node', f.key(), { ...step, outcome: 'EVENT_DONE' }, run.id);
  assert.equal(exit.statusCode, 200);
  assert(!('routeRerollResults' in (await current()).json()));
  assert.equal((await f.post('runs/abandon', f.key(), {}, run.id)).statusCode, 200);
  assert(!('routeRerollResults' in (await current()).json()));
  const next = await enterRerollRoute(f);
  assert(next.nodeId === nodeId && next.run.id !== run.id);
  const nextKey = f.key();
  assert.equal((await next.pay(nextKey)).statusCode, 200);
  samePrivate((await f.check(firstKey, reroll)).json(), { outcome: 'APPLIED' });
  assert.equal((await pay(firstKey)).json().code, 'ACTION_REPLAY');
  const rows = (await next.current()).json().routeRerollResults;
  assert(rows.length === 1 && rows[0].actionRef === actionRef(f.id, nextKey) && rows[0].runId === next.run.id);
});

test('B03 #59 imported archives carry no paid results, while same-profile transfer retains them', async t => {
  const f = await fixture(t);
  const { pay, current, run } = await enterRerollRoute(f);
  const key = f.key();
  const { newSpot } = (await pay(key)).json();
  const archive = await f.app.inject({ url: '/api/profile/' + f.id + '/export', headers: f.token });
  assert.equal(archive.statusCode, 200);
  assert(!archive.body.includes(newSpot.id) && !archive.body.includes(key));
  const issue = await f.app.inject({ method: 'POST', url: '/api/profile/' + f.id + '/transfer-code',
    headers: f.token, payload: {} });
  const transfer = await f.app.inject({ method: 'POST', url: '/api/profile/transfer-redeem',
    payload: { code: issue.json().code } });
  assert.equal(transfer.statusCode, 200);
  const read = (id: string, token: string) => f.app.inject({
    url: '/api/runs/current/' + id, headers: { 'x-profile-token': token },
  });
  samePrivate((await read(f.id, transfer.json().authToken)).json().routeRerollResults[0].newSpot, newSpot);
  const restore = (headers: Record<string, string>) => f.app.inject({
    method: 'POST', url: '/api/profile/import', payload: archive.json(), headers,
  });
  const invalid = await f.app.inject({
    method: 'POST', url: '/api/profile/import', headers: f.token, payload: { ...archive.json(), signature: 'invalid' },
  });
  assert.equal(invalid.statusCode, 400);
  samePrivate((await current()).json().routeRerollResults[0].newSpot, newSpot);
  const copy = (await restore({})).json();
  assert(copy.verifiedSignature && copy.profile.id !== f.id);
  const copied = (await read(copy.profile.id, copy.authToken)).json();
  assert(copied.run.id === run.id && copied.run.routeRerollCount === 1 && !('routeRerollResults' in copied));
  const wrong = await read(f.id, copy.authToken);
  assert(wrong.statusCode === 401 && !wrong.body.includes(newSpot.id));
  samePrivate((await current()).json().routeRerollResults[0].newSpot, newSpot);
  assert((await restore(f.token)).json().profile.id === f.id);
  assert.equal((await f.check(key, reroll)).json().outcome, 'STALE');
  assert(!('routeRerollResults' in (await current()).json()));
  assert.equal((await pay(f.key(), 'Fire')).statusCode, 200);
  const rows = (await current()).json().routeRerollResults;
  assert(rows.length === 1 && rows[0].rollCount === 2 && rows[0].targetType === 'Fire');
});

test('B03 #59 concurrent delivery, same-database restart and legacy handoff preserve exact results', async t => {
  const file = labFile(t);
  const f = await fixture(t, file);
  const { current, pay } = await enterRerollRoute(f);
  const peer = await f.another();
  const key = f.key();
  const pair = await Promise.all([pay(key), pay(key, 'Water', peer)]);
  samePrivate(pair.map(x => x.statusCode).sort(), [200, 409]);
  const first = pair.find(x => x.statusCode === 200)!.json().newSpot;
  const race = await Promise.all([pay(f.key()), pay(f.key(), 'Fire', peer)]);
  samePrivate(race.map(x => x.statusCode).sort(), [200, 409]);
  assert.equal(race.find(x => x.statusCode === 409)!.json().code, 'ACTION_STALE');
  const expected = (await current()).json().routeRerollResults;
  assert.equal(expected.length, 2);
  samePrivate(expected[0].newSpot, first);
  const revision = f.head();
  await peer.close();
  await f.close();
  const reopened = await f.another();
  assert(reopened.store.actions.revision(f.id) === revision);
  assert.equal((await pay(key, 'Water', reopened)).json().code, 'ACTION_REPLAY');
  samePrivate((await current(reopened)).json().routeRerollResults, expected);
  await reopened.close();
  assert.equal(invalidateLegacyActions(file, [f.id]).rotated, 1);
  const resumed = await f.another();
  assert(resumed.store.actions.revision(f.id) !== revision);
  samePrivate((await f.check(key, reroll, resumed)).json(), { outcome: 'APPLIED' });
  samePrivate((await current(resumed)).json().routeRerollResults, expected);
  await resumed.close();
});

test('B03 #59 result write failure rolls back debit, revision and pruning, then the oldest result expires', async t => {
  const file = labFile(t);
  const f = await fixture(t, file);
  const { current, pay } = await enterRerollRoute(f);
  const oldest = f.key();
  const first = (await pay(oldest)).json().newSpot;
  const keep = f.key();
  const second = (await pay(keep, 'Fire')).json().newSpot;
  for (let i = 0; i < 126; i++) assert.equal((await f.check(f.key(), reroll)).json().outcome, 'CANCELLED');
  const db = new DatabaseSync(file);
  try {
    const raw = () => db.prepare('SELECT * FROM route_reroll_results ORDER BY roll_count').all();
    const rows = raw();
    assert.equal(rows.length, 2);
    samePrivate(JSON.parse(String(rows[0].spot_json)), first);
    samePrivate(JSON.parse(String(rows[1].spot_json)), second);
    const saved = f.store.getActiveRun(f.id);
    const key = f.key(), revision = f.head();
    db.exec(`CREATE TRIGGER fail_result AFTER INSERT ON route_reroll_results
      BEGIN SELECT RAISE(ABORT,'forced result failure'); END;`);
    assert.equal((await pay(key)).statusCode, 500);
    assert(f.head() === revision && !f.store.actions.find(f.id, key));
    samePrivate(f.store.getActiveRun(f.id), saved);
    samePrivate(raw(), rows);
    assert.equal((await f.check(oldest, reroll)).json().outcome, 'APPLIED');
    db.exec('DROP TRIGGER fail_result');
    const third = await pay(f.key());
    assert.equal(third.statusCode, 200);
    assert.equal((await f.check(oldest, reroll)).json().outcome, 'STALE');
    assert.equal((await pay(oldest)).json().code, 'ACTION_STALE');
    assert.equal(raw().length, 2);
    assert.equal(db.prepare(`SELECT COUNT(*) n FROM route_reroll_results s LEFT JOIN action_receipts r
      ON r.seq=s.receipt_seq WHERE r.seq IS NULL`).get()!.n, 0);
    const visible = (await current()).json().routeRerollResults;
    assert.equal(visible.length, 2);
    samePrivate(visible[0].newSpot, second);
    samePrivate(visible[1].newSpot, third.json().newSpot);
    db.exec("UPDATE route_reroll_results SET spot_json='broken' WHERE roll_count=2");
    const intact = await current();
    assert.equal(intact.statusCode, 200);
    samePrivate(intact.json().routeRerollResults, [visible[1]]);
    db.prepare('DELETE FROM profile_tokens WHERE profile_id=?').run(f.id);
    const unbound = await f.app.inject('/api/runs/current/' + f.id);
    assert(unbound.statusCode === 200 && !('routeRerollResults' in unbound.json()));
  } finally { db.close(); await f.close(); }
});

test('B03 #59 an old database with a paid count but no result table never synthesizes a spot', async t => {
  const file = labFile(t);
  const f = await fixture(t, file);
  const { current, pay } = await enterRerollRoute(f);
  const key = f.key();
  assert.equal((await pay(key)).statusCode, 200);
  const prior = f.store.getActiveRun(f.id);
  const revision = f.head();
  await f.close();
  // Simulate the previous schema on this disposable, synthetic guest only.
  const db = new DatabaseSync(file);
  try { db.exec('DROP TRIGGER delete_route_reroll_result; DROP TABLE route_reroll_results'); }
  finally { db.close(); }
  const old = await f.another();
  try {
    const read = await current(old);
    assert(read.statusCode === 200 && !('routeRerollResults' in read.json()));
    assert(readRevision(read) === revision);
    samePrivate(old.store.getActiveRun(f.id), prior);
    samePrivate((await f.check(key, reroll, old)).json(), { outcome: 'APPLIED' });
    assert.equal((await pay(key, 'Water', old)).json().code, 'ACTION_REPLAY');
    const next = await pay(revision + '.' + nonce(), 'Fire', old);
    assert.equal(next.statusCode, 200);
    const rows = (await current(old)).json().routeRerollResults;
    assert(rows.length === 1 && rows[0].rollCount === 2);
    samePrivate(rows[0].newSpot, next.json().newSpot);
  } finally { await old.close(); }
});

// C03 keeps the B03 receipt boundary. Only use fresh in-memory guests.
async function temporaryParty(f: Awaited<ReturnType<typeof fixture>>) {
  const profile = f.store.get(f.id)!;
  profile.safariMons = pcGroup(safariTarget('regular'), 2);
  profile.safariSpeciesIds = ['treecko'];
  profile.hubUpgrades = ['hub_daycare_phone', 'town_square_school'];
  profile.pendingStarterOffer = {
    pokedexVariant: 'POKEDEX_VARIANT_ROGUE_MODERN', triangleTypes: ['Grass', 'Water', 'Fire'],
    rolledAt: '2026-10-01T00:00:00Z',
    starters: ['treecko', 'mudkip', 'torchic'].map(speciesId => ({
      speciesId, shiny: false, dexNum: 0, name: speciesId, zhName: speciesId,
      types: [], bst: 0, ability: 'Overgrow', triangleType: 'Grass',
    })),
  };
  f.store.saveProfile(profile);
  const result = await f.post('runs/start', f.key(), {
    starterSpeciesId: 'treecko', isTemporaryRandomStarter: true,
    difficulty: 'AVERAGE', battleFormat: 'SINGLES', initialStarterUid: 'not-authoritative',
  }, 'none');
  assert.equal(result.statusCode, 200, result.json().error);
  const run = f.store.getActiveRun(f.id)!;
  const a = run.party[0];
  assert.equal(run.initialStarterUid, a.uid);
  assert.equal(result.json().run.initialStarterUid, a.uid);
  assert.notEqual(a.uid, 'not-authoritative');
  const b = { ...structuredClone(a), uid: 'second', ivs: { ...a.ivs, spe: a.ivs.spe === 31 ? 30 : 31 } };
  run.nodes[0].roomType = 'ROUTE';
  run.activeNodeId = run.nodes[0].id;
  f.store.saveRun(run);
  const caught = await f.post('runs/sync-route-step', f.key(), {
    nodeId: run.activeNodeId, party: [a, b], bag: run.bag, outcome: 'CAUGHT',
    battleKind: 'WILD', moneyDelta: 0, caughtMon: b, faintedInBattle: 0, faintedPlayerUids: [],
  }, run.id);
  assert.equal(caught.statusCode, 200, caught.json().error);
  const current = f.store.getActiveRun(f.id)!;
  assert.deepEqual(current.party.map(m => m.uid), [a.uid, b.uid]);
  current.party.reverse();
  f.store.saveRun(current);
  const pool = () => f.store.get(f.id)!.safariWildPool ?? [];
  assert.deepEqual(pool().map(m => m.ivs), [b.ivs]);
  const defeat = (key = f.key()) => {
    const last = f.store.getActiveRun(f.id)!;
    return f.post('runs/sync-route-step', key, {
      nodeId: last.activeNodeId, outcome: 'LOSE', battleKind: 'TRAINER', moneyDelta: 0,
      party: last.party.map(m => ({ ...m, currentHp: 0 })), bag: last.bag,
      faintedInBattle: last.party.length, faintedPlayerUids: last.party.map(m => m.uid),
    }, last.id);
  };
  return { a, b, pool, current, defeat };
}

for (const which of ['both', 'drop-starter', 'drop-other'] as const) {
  test('C03 once reordered same-species departure and defeat ' + which, async t => {
    const f = await fixture(t);
    const { a, b, current, pool, defeat } = await temporaryParty(f);
    if (which !== 'both') {
      const release = { monUid: which === 'drop-starter' ? a.uid : b.uid };
      const key = f.key();
      const submit = () => f.post('runs/release-mon', key, release, current.id);
      const response = await submit();
      assert.equal(response.statusCode, 200, response.json().error);
      assert.equal((await submit()).json().code, 'ACTION_REPLAY');
      assert.equal(Boolean(f.store.getActiveRun(f.id)!.randomStarterArchivedToSafari), which === 'drop-starter');
      assert.equal(pool().length, which === 'drop-starter' ? 2 : 1);
    }
    const key = f.key();
    const res = await defeat(key);
    assert.equal(res.statusCode, 200, res.json().error);
    assert.equal((await defeat(key)).json().code, 'ACTION_REPLAY');
    assert.equal(f.store.getActiveRun(f.id)!.randomStarterArchivedToSafari, true);
    assert.deepEqual(pool().map(m => m.ivs), [a.ivs, b.ivs]);
    assert.deepEqual(pool().map(m => m.priority), [which === 'drop-starter' ? 16 : 18, 12]);
  });
}

for (const target of ['a', 'b', 'both', 'revived', 'old-page', 'old-visible', 'ash'] as const) {
  test('C03 once selective faint, original count and Safari membership ' + target, async t => {
    const f = await fixture(t);
    const { a, b, current, pool } = await temporaryParty(f);
    const dead = target === 'both' || target === 'ash' ? [a.uid, b.uid] : [target === 'b' ? b.uid : a.uid];
    if (target === 'both') current.party.push({ ...structuredClone(a), uid: 'third' });
    if (target === 'ash') current.activeCharms = ['charm_extra_life'];
    f.store.saveRun(current);
    const payload = {
      nodeId: current.activeNodeId, outcome: target === 'ash' ? 'LOSE' : 'WIN',
      battleKind: 'TRAINER', moneyDelta: 0, bag: current.bag,
      party: current.party.map(m => (target !== 'revived' && target !== 'old-page' && dead.includes(m.uid))
        ? { ...m, currentHp: 0 } : m),
      faintedInBattle: dead.length,
      ...(target.startsWith('old') ? {} : { faintedPlayerUids: dead }),
    };
    const key = f.key();
    const res = await f.post('runs/sync-route-step', key, payload, current.id);
    assert.equal(res.statusCode, 200, res.json().error);
    assert.equal((await f.post('runs/sync-route-step', key, payload, current.id)).json().code, 'ACTION_REPLAY');
    const saved = f.store.getActiveRun(f.id)!;
    assert.equal(saved.stats.partnerFainted, !['b', 'old-page'].includes(target));
    assert.equal(saved.stats.faintedCount, dead.length);
    const sent = ['a', 'both', 'old-visible'].includes(target);
    assert.equal(Boolean(saved.randomStarterArchivedToSafari), sent);
    assert.deepEqual(pool().map(m => m.ivs), sent ? [a.ivs, b.ivs] : [b.ivs]);
    if (target === 'ash') assert(saved.party.every(m => m.currentHp > 0));
  });
}

for (const target of ['a', 'b', 'append'] as const) {
  test('C03 once daycare summons only archive a replaced starter ' + target, async t => {
    const f = await fixture(t);
    const { a, b, current: run, pool } = await temporaryParty(f);
    run.nodes[0].roomType = 'RESTSTOP';
    run.nodes[0].subType = 'DAYCARE';
    run.money = 3600;
    if (target !== 'append') for (let i = 2; i < 6; i++) {
      run.party.push({ ...structuredClone(a), uid: 'extra' + i });
    }
    f.store.saveRun(run);
    const payload = { monUid: 'stored-0', speciesId: 'treecko', nodeId: run.activeNodeId,
      replaceMonUid: target === 'b' ? b.uid : a.uid };
    const rejected = await f.post('runs/daycare-phone', f.key(), { ...payload, monUid: 'gone' }, run.id);
    assert.equal(rejected.statusCode, 409);
    assert.equal(f.store.getActiveRun(f.id)!.money, run.money);
    const key = f.key();
    const res = await f.post('runs/daycare-phone', key, payload, run.id);
    assert.equal(res.statusCode, 200, res.json().error);
    assert.equal((await f.post('runs/daycare-phone', key, payload, run.id)).json().code, 'ACTION_REPLAY');
    const saved = f.store.getActiveRun(f.id)!;
    assert.equal(saved.money, 2400);
    assert.equal(saved.party.some(m => m.uid === a.uid), target !== 'a');
    assert.deepEqual(pool().map(m => m.ivs), target === 'a' ? [a.ivs, b.ivs] : [b.ivs]);
    assert.equal(Boolean(saved.randomStarterArchivedToSafari), target === 'a');
  });
}

test('C03 once rejected mismatch or forged replacement leaves roster, inventory and progress untouched', async t => {
  const f = await fixture(t);
  const { a, b, current: run } = await temporaryParty(f);
  const party = [a, { ...b, currentHp: 0 }];
  const base = { nodeId: run.activeNodeId, party, bag: run.bag, outcome: 'WIN', moneyDelta: 0, battleKind: 'TRAINER',
    faintedInBattle: 1, faintedPlayerUids: [b.uid] };
  const before = f.store.get(f.id);
  for (const extra of [{ faintedPlayerUids: [a.uid] }, { faintedPlayerUids: [b.uid, b.uid] },
    { faintedPlayerUids: [] }, { faintedPlayerUids: null }, { party: undefined }, { caughtMon: a, outcome: 'CAUGHT' },
    { party: [a, a] }, { party: [{ ...b, uid: a.uid }, b], faintedPlayerUids: undefined }]) {
    const res = await f.post('runs/sync-route-step', f.key(), { ...base, ...extra }, run.id);
    assert.equal(res.statusCode, 409);
    assert.equal(res.json().outcome, 'REJECTED');
    assert.deepEqual(f.store.get(f.id), before);
    assert.deepEqual(f.store.getActiveRun(f.id), run);
  }
});

test('C03 PC full list, reversed highest ties, same-price stale membership and exact settlement', async t => {
  const f = await fixture(t);
  const profile = f.store.get(f.id)!;
  const pc = (uid: string, bucket: Parameters<typeof safariTarget>[0] = 'regular') => ({
    ...pcGroup(safariTarget(bucket), 1)[0], uid, ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 },
  });
  const list = [pc('a'), pc('b'), pc('c', 'legend'), pc('d', 'legend'), pc('e', 'unique'), pc('f', 'exotic'),
    { ...pc('g'), item: 'Leftovers' }, { ...pc('h'), movePpUps: { tackle: 1 } }, { ...pc('i'), shiny: true },
    { ...pc('j'), customMoveIds: ['tackle'] }, pc('k'), pc('l')];
  profile.safariMons = list;
  profile.preferredStarterUid = 'k';
  profile.preferredDaycarePartnerUid = 'l';
  const first = reviewPcCleanup(profile);
  assert.deepEqual(first.plan, { removeUids: ['b', 'd'], removeCount: 2, refundMoney: 450 });
  assert.deepEqual(first.rows.slice(0, 4).map(r => [r.position, r.tiedBest, r.refund]),
    [[1, true, 0], [2, true, 150], [1, true, 0], [2, true, 300]]);
  assert.deepEqual(first.rows.slice(4).map(r => r.reasons[0]), ['unique', 'exotic', 'item', 'pp', 'shiny', 'moves', 'starter', 'partner']);
  profile.safariMons = [list[1], list[0], list[3], list[2], ...list.slice(4)];
  const fresh = reviewPcCleanup(profile);
  assert.deepEqual(fresh.plan, { removeUids: ['a', 'c'], removeCount: 2, refundMoney: 450 });
  f.store.saveProfile(profile);
  const submit = (ids: string[], key = f.key()) => f.post('profile/pc-cleanup-duplicates', key, {
    actionExpected: { removeUids: ids, refundMoney: 450 },
  });
  assert.equal((await submit(first.plan.removeUids)).json().outcome, 'REJECTED');
  assert.equal(f.store.get(f.id)!.safariMons!.length, list.length);
  const key = f.key();
  const ok = await submit(fresh.plan.removeUids, key);
  assert.equal(ok.statusCode, 200);
  assert.deepEqual(ok.json().removedUids, fresh.plan.removeUids);
  assert.equal((await submit(fresh.plan.removeUids, key)).json().code, 'ACTION_REPLAY');
  assert.deepEqual(f.store.get(f.id)!.safariMons!.map(m => m.uid), ['b', 'd', ...list.slice(4).map(m => m.uid)]);
  assert.equal(f.store.get(f.id)!.money, profile.money + 450);
  profile.safariMons = [pc('a'), pc('a'), pc('c')];
  f.store.saveProfile(profile);
  assert.equal(reviewPcCleanup(profile).ambiguous, true);
  assert.equal((await f.post('profile/pc-release', f.key(), { uid: 'a' })).json().outcome, 'REJECTED');
  assert.equal(f.store.get(f.id)!.safariMons!.length, 3);
});

test('C03 starts inherit the exact two PC members and keep original species when an item changes form', async t => {
  const f = await fixture(t);
  const p = f.store.get(f.id)!;
  const [main, partner] = pcGroup(safariTarget('legend'), 2);
  Object.assign(main, { speciesId: 'arceus', item: 'Flame Plate', ability: 'Multitype', dexNum: 493 });
  Object.assign(partner, { speciesId: 'arceus', ability: 'Multitype', dexNum: 493 });
  partner.ivs = { ...partner.ivs, atk: 30 };
  p.safariMons = [main, partner];
  p.safariSpeciesIds = ['arceus'];
  p.preferredStarterUid = main.uid;
  p.preferredStarterSpeciesId = main.speciesId;
  p.hubUpgrades = ['town_square_school'];
  f.store.saveProfile(p);
  const payload = {
    starterSpeciesId: main.speciesId, starterUid: main.uid,
    daycarePartnerSpeciesId: partner.speciesId, daycarePartnerUid: partner.uid,
    difficulty: 'AVERAGE', battleFormat: 'DOUBLES',
  };
  for (const extra of [{ starterUid: 'missing' }, { daycarePartnerUid: 'missing' }, { daycarePartnerUid: main.uid }]) {
    const invalid = await f.post('runs/start', f.key(), { ...payload, ...extra }, 'none');
    assert.equal(invalid.json().outcome, 'REJECTED');
    assert.equal(f.store.getActiveRun(f.id), null);
  }
  const ok = await f.post('runs/start', f.key(), payload, 'none');
  assert.equal(ok.statusCode, 200, ok.json().error);
  const run = f.store.getActiveRun(f.id)!;
  assert.equal(run.initialStarterSpeciesId, 'arceus');
  assert.equal(run.party[0].speciesId, 'arceusfire');
  assert.equal(run.initialStarterUid, run.party[0].uid);
  assert.notEqual(run.initialStarterUid, main.uid);
  assert.deepEqual(run.party.map(m => m.ivs.atk), [10, 30]);
  assert.deepEqual(f.store.get(f.id)!.safariMons, [main, partner]);
  assert.equal(run.usedRandomStarter, false);
});

test('C03 server mystery swaps cannot acquire or restore an absent starter identity', async t => {
  const f = await fixture(t);
  const { current: run, a, b, pool, defeat } = await temporaryParty(f);
  run.nodes[0].roomType = 'RESTSTOP';
  run.nodes[0].subType = 'FULL';
  run.money = 2000;
  f.store.saveRun(run);
  const swap = await f.post('runs/reststop-randoman-trade', f.key(), {
    nodeId: run.activeNodeId, giveMonUid: a.uid,
  }, run.id);
  assert.equal(swap.statusCode, 200, swap.json().error);
  const saved = f.store.getActiveRun(f.id)!;
  assert(!saved.party.some(m => m.uid === a.uid));
  assert.equal(saved.initialStarterUid, a.uid);
  saved.nodes[0].roomType = 'ROUTE';
  f.store.saveRun(saved);
  const forged = await f.post('runs/sync-route-step', f.key(), {
    party: [b, a], nodeId: saved.activeNodeId, outcome: 'WIN', bag: saved.bag, moneyDelta: 0,
  }, saved.id);
  assert.equal(forged.json().outcome, 'REJECTED');
  const last = await defeat();
  assert.equal(last.statusCode, 200, last.json().error);
  assert.deepEqual(pool().map(m => m.ivs), [b.ivs]);
});

test('C03 rental battle never substitutes temporary skirmish members or counts their faints', async t => {
  const f = await fixture(t);
  const { current: run, a, b, pool } = await temporaryParty(f);
  run.nodes[0].roomType = 'BATTLE_SIM';
  f.store.saveRun(run);
  const data = { nodeId: run.activeNodeId, outcome: 'WIN', battleSimWager: 'money',
    party: [{ ...a, uid: 'rental', currentHp: 0 }], bag: run.bag, moneyDelta: 0, faintedInBattle: 1 };
  const rejected = await f.post('runs/complete-node', f.key(), { ...data, faintedPlayerUids: ['rental'] }, run.id);
  assert.equal(rejected.json().outcome, 'REJECTED');
  const res = await f.post('runs/complete-node', f.key(), data, run.id);
  assert.equal(res.statusCode, 200, res.json().error);
  const saved = f.store.getActiveRun(f.id)!;
  assert.equal(saved.stats.faintedCount, 0);
  assert(!saved.stats.partnerFainted);
  assert.deepEqual(saved.party.map(m => m.uid), [b.uid, a.uid]);
  assert.deepEqual(pool().map(m => m.ivs), [b.ivs]);
});

test('C03 signed restore retains only the recorded identity, preserves old absence and fences old writes', async t => {
  const f = await fixture(t);
  const { current: run, a, b } = await temporaryParty(f);
  for (const old of [false, true]) {
    const version = old ? { ...run, initialStarterUid: undefined, randomStarterArchivedToSafari: true } : run;
    f.store.saveRun(version);
    const archive = await f.app.inject({ url: '/api/profile/' + f.id + '/export', headers: f.token });
    const key = f.key();
    const release = () => f.post('runs/release-mon', key, { monUid: b.uid }, run.id);
    assert.equal((await release()).statusCode, 200);
    const restored = await f.app.inject({ method: 'POST', url: '/api/profile/import', payload: archive.json(), headers: f.token });
    assert.equal(restored.json().verifiedSignature, true);
    assert.equal((await release()).json().outcome, 'STALE');
    const saved = f.store.getActiveRun(f.id)!;
    assert.equal(saved.initialStarterUid, old ? undefined : a.uid);
    assert.equal(saved.randomStarterArchivedToSafari, version.randomStarterArchivedToSafari);
    assert.deepEqual(saved.party.map(m => m.uid), [b.uid, a.uid]);
  }
});

test('C03 a save interrupted after the archive write cannot leave an unpaid, duplicated or marked member', async t => {
  const f = await fixture(t);
  const { current, a, b, pool } = await temporaryParty(f);
  const key = f.key();
  const release = () => f.post('runs/release-mon', key, { monUid: a.uid }, current.id);
  const save = f.store.saveRun;
  let seen = false;
  f.store.saveRun = function(next) {
    seen = next.randomStarterArchivedToSafari === true && pool().length === 2;
    throw new Error('test-interrupted-archive');
  };
  try { assert.equal((await release()).statusCode, 500); }
  finally { f.store.saveRun = save; }
  assert(seen);
  assert.deepEqual(pool().map(m => m.ivs), [b.ivs]);
  assert.deepEqual(f.store.getActiveRun(f.id), current);
  assert.equal(f.store.actions.find(f.id, key), undefined);
  assert.equal((await release()).statusCode, 200);
  assert.deepEqual(pool().map(m => m.ivs), [a.ivs, b.ivs]);
});

test('C03 a real bakery IV gain alone does not protect a lower total from full-storage cleanup', async t => {
  const f = await fixture(t);
  const p = f.store.get(f.id)!;
  const [best, lower] = pcGroup(safariTarget('regular'), 2);
  best.ivs = { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 };
  p.safariMons = [best, lower];
  p.hubUpgrades = ['town_market_bakery'];
  p.hubBerries = 100;
  p.money = 10000;
  f.store.saveProfile(p);
  const res = await f.post('profile/bakery/bake', f.key(), { monUid: lower.uid, stat: 'atk', treatId: 'cupcake' });
  assert.equal(res.statusCode, 200, res.json().error);
  const after = f.store.get(f.id)!;
  assert(after.safariMons![1].ivs.atk > lower.ivs.atk);
  const { rows, plan } = reviewPcCleanup(after);
  assert.deepEqual(rows[1].reasons, []);
  assert.deepEqual(plan, { removeUids: [lower.uid], removeCount: 1, refundMoney: 150 });
  const ok = await f.post('profile/pc-cleanup-duplicates', f.key(), {
    actionExpected: { removeUids: plan.removeUids, refundMoney: plan.refundMoney },
  });
  assert.equal(ok.statusCode, 200, ok.json().error);
  assert.deepEqual(f.store.get(f.id)!.safariMons!.map(m => m.uid), [best.uid]);
  assert.equal(f.store.get(f.id)!.money, after.money + 150);
});

type FieldFixture = Awaited<ReturnType<typeof fixture>>;
const throwAction = 'profile/safari/throw';

function fillField(f: FieldFixture, size = 6) {
  const profile = f.store.get(f.id)!;
  profile.money = 1000;
  profile.hubUpgrades.push('hub_safari_legends');
  profile.safariBag = { safari: 2, master: 2, ultra: 0, great: 0, razz: 2 };
  profile.safariWildPool = [
    ...Array.from({ length: size }, (_, i) => ({ ...safariTarget('regular'), uid: 'm' + i, priority: i === 4 ? 0 : 12 })),
    { ...safariTarget('legend'), uid: 'legend1' },
  ];
  const grass = { roamingUids: ['m0', 'm1', 'm2', 'm3'], fledUids: ['m4'],
    alertByUid: { m1: 75 }, berryCalmedUids: ['m2'] };
  const legends_cave = { roamingUids: ['legend1'], fledUids: [], alertByUid: {}, berryCalmedUids: [] };
  profile.safariOverworld = { area: 'grass', ...structuredClone(grass), roamingByArea: { grass, legends_cave } };
  f.store.saveProfile(profile);
  return f.store.get(f.id)!;
}

async function rejectedTarget(f: FieldFixture, targetUid: unknown, item: 'master' | 'razz') {
  const before = f.store.get(f.id)!;
  const key = f.key(), body = { item, accuracy: 'excellent', targetUid };
  const res = await f.post(throwAction, key, body);
  assert.equal(res.statusCode, 409, String(targetUid));
  assert.equal(res.json().outcome, 'REJECTED');
  assert.equal(res.json().reason, 'SAFARI_TARGET_CHANGED');
  assert.equal((await f.check(key, throwAction)).json().outcome, 'REJECTED');
  assert.equal((await f.post(throwAction, key, body)).json().code, 'ACTION_REPLAY');
  assert.deepEqual(f.store.get(f.id), before);
}

for (const item of ['master', 'razz'] as const) {
  test('C03 V12 reject missing, cross-area, fled, hidden and malformed explicit targets before spending ' + item, async t => {
    const f = await fixture(t);
    const before = fillField(f);
    for (const target of ['missing', 'legend1', 'm4', 'm5', null, '', 0, {}, ['m0']]) {
      await rejectedTarget(f, target, item);
    }
    const p = f.store.get(f.id)!;
    p.safariWildPool!.push({ ...p.safariWildPool![0] });
    f.store.saveProfile(p);
    await rejectedTarget(f, 'm0', item);
    f.store.saveProfile(before);
    for (const targetUid of ['m0', undefined]) {
      const key = f.key();
      const op = await f.post(throwAction, key, { item, accuracy: targetUid ? 'excellent' : 'miss', targetUid });
      assert.equal(op.statusCode, 200, op.json().error);
      const saved = f.store.get(f.id)!;
      const result = item === 'razz' ? 'calmed' : targetUid ? 'caught' : 'miss';
      assert.equal(op.json().result, result);
      assert.deepEqual((await f.check(key, throwAction)).json(), { outcome: 'APPLIED', resultCode: result });
      assert.equal(saved.safariBag![item], 1);
      assert.equal(saved.safariMons!.length - before.safariMons!.length, item === 'master' && targetUid ? 1 : 0);
      assert.equal(saved.safariOverworld!.berryCalmedUids!.includes('m0'), item === 'razz' && !!targetUid);
      if (!targetUid) assert.deepEqual(saved.safariOverworld, before.safariOverworld);
      f.store.saveProfile(before);
    }
  });

  test('C03 V12 empty and invalid reserves accept the last visible slot only for ' + item, async t => {
    const f = await fixture(t);
    for (const expanded of [false, true]) {
      for (const roaming of [[], ['m4', 'gone', 'legend1']]) {
        const p = fillField(f, 11);
        p.hubUpgrades = expanded ? ['hub_safari_expand', 'hub_safari_legends'] : ['hub_safari_legends'];
        p.safariOverworld!.roamingUids = roaming;
        p.safariOverworld!.roamingByArea!.grass!.roamingUids = roaming;
        f.store.saveProfile(p);
        const last = expanded ? 'm8' : 'm5';
        await rejectedTarget(f, expanded ? 'm9' : 'm6', item);
        const ok = await f.post(throwAction, f.key(), { item, accuracy: 'excellent', targetUid: last });
        assert.equal(ok.statusCode, 200, ok.json().error);
        assert.equal(ok.json().profile.safariBag[item], 1);
        const field = f.store.get(f.id)!;
        assert.deepEqual(field.safariOverworld!.fledUids, ['m4']);
        if (item === 'master') assert(!field.safariWildPool!.some(m => m.uid === last));
        else assert(field.safariOverworld!.berryCalmedUids!.includes(last));
      }
    }
    const legacy = fillField(f);
    legacy.hubUpgrades = [];
    delete legacy.safariOverworld;
    f.store.saveProfile(legacy);
    assert.equal(getSafariRoamingEntries(f.store.get(f.id)).length, 5);
    await rejectedTarget(f, 'm5', item);
    assert.equal((await f.post(throwAction, f.key(), { item, targetUid: 'm4', accuracy: 'excellent' })).statusCode, 200);
  });
}

test('C03 V12 the original full legendary box with a grass session rejects the cross-area request', async t => {
  const f = await fixture(t);
  const p = f.store.get(f.id)!;
  const target = safariTarget('legend');
  p.safariWildPool = [target];
  p.safariMons = pcGroup(target, getPcBoxBucketCapacity('legend'));
  p.safariBag!.master = 1;
  assert.equal(p.safariOverworld?.area, 'grass');
  f.store.saveProfile(p);
  await rejectedTarget(f, target.uid, 'master');
});

test('C03 V12 free switching preserves state and a paid refresh charges only once', async t => {
  const f = await fixture(t);
  const p = fillField(f), name = 'profile/safari/refresh-field';
  const switchArea = (area: string, paid = false, key = f.key()) => f.post(name, key, { area, paid });
  const to = await switchArea('legends_cave');
  assert.equal(to.statusCode, 200);
  assert.equal(to.json().profile.money, 1000);
  await rejectedTarget(f, 'm0', 'master');
  assert.equal((await switchArea('legends_cave', true)).statusCode, 400);
  const back = await switchArea('grass');
  assert.equal(back.statusCode, 200);
  assert.deepEqual(back.json().profile.safariOverworld, p.safariOverworld);
  const key = f.key();
  const paid = await switchArea('grass', true, key);
  assert.equal(paid.statusCode, 200);
  assert.equal(paid.json().profile.safariOverworld.roamingUids.length, 5);
  assert.deepEqual(paid.json().profile.safariOverworld.fledUids, []);
  assert.equal((await switchArea('grass', true, key)).statusCode, 409);
  assert.equal(f.store.get(f.id)!.money, 700);
});

test('C03 V12 a legal escape or break spends one ball, a fled target cannot spend another', async t => {
  const f = await fixture(t);
  const before = fillField(f);
  const random = t.mock.method(Math, 'random', () => 0.999);
  for (const targetUid of ['m0', 'm1']) {
    const op = await f.post(throwAction, f.key(), { targetUid, item: 'safari', accuracy: 'excellent' });
    assert.equal(op.statusCode, 200);
    assert.equal(op.json().result, targetUid === 'm0' ? 'broke_free' : 'fled');
  }
  random.mock.restore();
  const saved = f.store.get(f.id)!;
  assert.equal(saved.safariBag!.safari, 0);
  assert.equal(saved.safariBalls, 0);
  assert.deepEqual(saved.safariWildPool, before.safariWildPool);
  assert(saved.safariOverworld?.fledUids?.includes('m1'));
  assert(!saved.safariOverworld?.fledUids?.includes('m0'));
  await rejectedTarget(f, 'm1', 'master');
});

type PoolWriter = 'release-mon' | 'daycare-phone' | 'evolve';

async function poolWriter(t: TestContext, mode: PoolWriter) {
  const f = await fixture(t);
  const { a, current: run } = await temporaryParty(f);
  run.activeNodeId = undefined;
  if (mode === 'evolve') {
    Object.assign(run.party[0], { speciesId: 'nincada', dexNum: 290, name: 'Nincada', level: 30 });
  } else if (mode === 'daycare-phone') {
    run.activeNodeId = run.nodes[0].id;
    run.nodes[0].roomType = 'RESTSTOP';
    run.nodes[0].subType = 'DAYCARE';
    run.money = 3600;
    for (let i = 2; i < 6; i++) run.party.push({ ...structuredClone(a), uid: 'extra' + i });
  }
  f.store.saveRun(run);
  const profile = fillField(f, 30);
  profile.safariWildPool = profile.safariWildPool!.filter(m => !m.isLegendary);
  profile.safariOverworld = {
    area: 'grass', roamingUids: ['m0', 'm1', 'm2', 'm3', 'm4'], fledUids: [],
    alertByUid: { m1: 35, m4: 46 }, berryCalmedUids: ['m2', 'm4'],
  };
  f.store.saveProfile(profile);
  const connected = await connectedClient(t, f);
  const { client, signal, transport } = connected;
  let recovered = 0;
  const bind = () => client.bind({
    id: f.id, valid: () => true, unauthorized: () => assert.fail(),
    recover(saved, checkpoint) {
      assert.deepEqual(saved, f.store.get(f.id));
      assert.equal(checkpoint.run?.id, run.id);
      assert.deepEqual(checkpoint.run?.party.map(m => m.uid), f.store.getActiveRun(f.id)?.party.map(m => m.uid));
      recovered++;
    },
  }, f.head());
  bind();
  const read = await requestCheckpoint(transport, '/api/runs/current/' + f.id, signal);
  client.current(f.id, run, read);
  const body = mode === 'evolve' ? { monUid: run.party[0].uid, targetSpeciesId: 'ninjask' }
    : mode === 'release-mon' ? { monUid: a.uid }
    : { monUid: 'stored-0', speciesId: 'treecko', nodeId: run.activeNodeId, replaceMonUid: a.uid };
  const url = '/api/runs/' + f.id + '/' + mode;
  const execute = (send = transport) => {
    const init = { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
    return mode === 'evolve' ? client.observe(send, url, init) :
      client.submit(send, resolveAction(url)!, init, false, mode === 'release-mon' ? checkPartyRelease(run, a) : undefined);
  };
  const aim = (item: 'master' | 'razz', targetUid: string, send = transport) =>
    client.submit(send, resolveAction('/api/profile/' + f.id + '/safari/throw')!, {
      method: 'POST', body: JSON.stringify({ item, targetUid, accuracy: item === 'master' ? 'excellent' : 'nice' }),
    }, false);
  return { ...connected, f, run, profile, bind, execute, aim, recovered: () => recovered };
}

for (const mode of ['release-mon', 'daycare-phone', 'evolve'] as const) {
  for (const item of ['master', 'razz'] as const) for (const fresh of [false, true]) {
    test('C03 V11 ' + mode + ' then ' + item + (fresh ? ' after reading the profile' : ' using the direct reply'), async t => {
      const { f, client, entries, execute, aim, transport, profile } = await poolWriter(t, mode);
      const res = await execute();
      const result = await res.json();
      assert.equal(res.status, 200, result.error);
      assert.equal(result.run.profileId, f.id);
      if (mode === 'evolve') assert.equal(result.clonedShedinja, true);
      else assert.equal(result.run.randomStarterArchivedToSafari, true);
      const saved = f.store.get(f.id)!;
      assert.deepEqual(result.profile, saved);
      assert.equal(saved.safariWildPool!.length, 30);
      const visible = fresh ? (await (await transport('/api/profile/' + f.id, { method: 'GET' })).json()).profile : result.profile;
      assert.deepEqual(visible.safariWildPool, saved.safariWildPool);
      assert.deepEqual(visible.safariOverworld, saved.safariOverworld);
      assert(!saved.safariWildPool!.some(entry => entry.uid === 'm4'));
      assert.deepEqual(saved.safariOverworld!.alertByUid, { m1: 35 });
      assert.deepEqual(saved.safariOverworld!.berryCalmedUids, ['m2']);
      const shown = getSafariRoamingEntries(visible);
      assert.equal(shown.length, 5);
      assert(!shown.some(m => m.uid === 'm4'));
      assert.deepEqual(shown.slice(1).map(m => m.uid), ['m0', 'm1', 'm2', 'm3']);
      assert(!profile.safariWildPool!.some(m => m.uid === shown[0].uid));
      if (mode === 'evolve') assert.equal(shown[0].speciesId, 'shedinja');
      const targetUid = shown[0].uid;
      const thrown = await aim(item, targetUid);
      assert.equal(thrown.status, 200);
      const response = await thrown.json();
      assert.equal(response.result, item === 'master' ? 'caught' : 'calmed');
      const after = f.store.get(f.id)!;
      assert.deepEqual(response.profile, after);
      assert.equal(after.safariBag![item], saved.safariBag![item] - 1);
      assert.equal(after.safariMons!.length - saved.safariMons!.length, item === 'master' ? 1 : 0);
      assert.equal(after.safariOverworld!.berryCalmedUids!.includes(targetUid), item === 'razz');
      assert.equal(client.hasReview(), false);
      assert.equal(entries.size, 0);
    });
  }

  test('C03 V12 ' + mode + ' a stale explicit target gets a clear refusal before any debit', async t => {
    const { f, client, execute, entries, aim, transport, recovered } = await poolWriter(t, mode);
    assert.equal((await execute()).status, 200);
    const saved = f.store.get(f.id)!;
    for (const item of ['master', 'razz'] as const) {
      const rejected = await aim(item, 'm4');
      assert.equal(rejected.status, 409);
      assert.equal((await rejected.json()).outcome, 'REJECTED');
      assert.match(client.snapshot().message, /目标状态有变，本次未消耗道具/);
      assert.equal(entries.size, 0);
      assert(client.hasReview());
      assert(!(await aim(item, 'm1')).ok);
      await client.recover(transport);
      assert(!client.hasReview());
      assert.deepEqual(f.store.get(f.id), saved);
    }
    assert.equal(recovered(), 2);
    assert.equal((await aim('master', 'm1')).status, 200);
    assert.equal(f.store.get(f.id)!.safariBag!.master, 1);
  });

  for (const lost of [false, true]) test('C03 V11 ' + mode + (lost ? ' lost reply' : ' missing paired profile') +
      ' requires a fresh read without resubmission', async t => {
    const { f, execute, client, entries, transport, aim, recovered, bind } = await poolWriter(t, mode);
    let writes = 0;
    const result = await execute(async (url, init) => {
      writes++;
      const res = await transport(url, init);
      assert.equal(res.status, 200);
      if (lost) throw new Error('lost after commit');
      const body = await res.json();
      delete body.profile;
      return Response.json(body, { headers: res.headers });
    });
    assert.equal(result.status, 503);
    assert(client.hasReview());
    const saved = f.store.get(f.id)!;
    assert(!saved.safariWildPool!.some(m => m.uid === 'm4'));
    assert.equal(entries.size, mode === 'evolve' ? 0 : 1);
    if (mode === 'evolve') {
      assert.match(client.snapshot().message, /进化状态待同步/);
      const retry = await execute(async () => { writes++; throw new Error('must not send'); });
      assert.equal(retry.status, 503);
    } else {
      bind(); // Re-open the same archive with the unresolved marker intact.
      assert(client.hasReview());
    }
    assert(!(await aim('master', 'm1')).ok);
    const calls: string[] = [];
    await client.recover(async (url, init) => { calls.push(url); return transport(url, init); });
    assert.equal(writes, 1);
    assert.equal(calls.filter(url => url.endsWith('/action-check')).length, mode === 'evolve' ? 0 : 1);
    assert.deepEqual(calls.slice(-2), ['/api/profile/' + f.id, '/api/runs/current/' + f.id]);
    assert.equal(entries.size, 0);
    assert.equal(recovered(), 1);
    assert(!client.hasReview());
    assert.deepEqual(f.store.get(f.id), saved);
  });
}

test('C03 V11 evolution cannot overwrite a re-bound owner or overlap a new throw', async t => {
  const { f, execute, aim, bind, client, transport } = await poolWriter(t, 'evolve');
  let entered!: () => void, finish!: () => void;
  const start = new Promise<void>(resolve => { entered = resolve; });
  const delay = new Promise<void>(resolve => { finish = resolve; });
  const late = execute(async (url, init) => {
    const res = await transport(url, init);
    entered();
    await delay;
    return res;
  });
  await start;
  const before = f.store.get(f.id);
  assert(!(await aim('master', 'm0')).ok);
  bind();
  finish();
  assert(!(await late).ok);
  assert.deepEqual(f.store.get(f.id), before);
  assert(!client.hasReview());
});

for (const party of [false, true]) {
  for (const scenario of ['ok', 'altered', 'extra-change', 'lost', 'cap'] as const) {
    test('C03 V13 ' + (party ? 'party' : 'PC') + ' release receipt ' + scenario, async t => {
      const f = await fixture(t);
      const { current: run } = await temporaryParty(f);
      const beforeCount = scenario === 'cap' ? 99 : scenario === 'extra-change' ? 3 : 0;
      const beforeItems = { leftovers: beforeCount, shellbell: 2 };
      run.activeNodeId = undefined;
      run.bag.heldItems = { ...beforeItems };
      run.party[0].item = 'Leftovers';
      f.store.saveRun(run);
      const profile = f.store.get(f.id)!;
      const mon = profile.safariMons![1];
      mon.item = 'Leftovers';
      profile.hubBag!.heldItems = { ...beforeItems };
      f.store.saveProfile(profile);
      const { client, entries, transport, signal } = await connectedClient(t, f);
      let restored = 0;
      client.bind({
        id: f.id, valid: () => true, unauthorized: () => assert.fail(),
        recover(p, checkpoint) {
          restored++;
          assert.deepEqual(p.hubBag, f.store.get(f.id)!.hubBag);
          assert.deepEqual(checkpoint.run?.bag, f.store.getActiveRun(f.id)!.bag);
        },
      }, f.head());
      const read = await requestCheckpoint(transport, '/api/runs/current/' + f.id, signal);
      client.current(f.id, run, read);
      const key = party ? 'runs/release-mon' : 'profile/pc-release';
      const payload = party ? { monUid: run.party[0].uid } : { uid: mon.uid };
      const guard = party ? checkPartyRelease(run, run.party[0]) : checkPcRelease(profile, [mon.uid], 0, mon);
      const expected = party ? beforeCount + 1 : Math.min(99, beforeCount + 1);
      let sent = '', writes = 0;
      const reply = await client.submit(async (url, init) => {
        sent = new Headers(init.headers).get('X-Action-Id')!;
        writes++;
        const response = await transport(url, init);
        const data = await response.json();
        assert.equal(response.status, 200, data.error);
        const inventory = party ? data.run.bag.heldItems : data.profile.hubBag.heldItems;
        assert.equal(inventory.leftovers, expected);
        if (scenario === 'lost') throw new Error('lost');
        if (scenario === 'extra-change') inventory.shellbell--;
        if (scenario === 'altered') {
          inventory.leftovers = beforeCount;
          if (party) {
            data.returnedItem = 'shellbell';
            inventory.shellbell++;
          }
        }
        return Response.json(data, { headers: response.headers });
      }, resolveAction(f.url(key, true))!, { method: 'POST', body: JSON.stringify(payload) }, false, guard);
      const valid = scenario === 'ok' || scenario === 'cap';
      assert.equal(reply.status, valid ? 200 : 503);
      assert.equal(entries.size, valid ? 0 : 1);
      assert.equal(client.hasReview(), !valid);
      const savedRun = f.store.getActiveRun(f.id)!;
      const savedProfile = f.store.get(f.id)!;
      const inventory = party ? savedRun.bag.heldItems! : savedProfile.hubBag!.heldItems;
      assert.equal(inventory.leftovers, expected);
      assert.equal(inventory.shellbell, 2);
      assert.equal(savedProfile.money, profile.money);
      if (!valid) {
        const pending = await reply.json();
        assert.equal(pending.code, 'ACTION_PENDING');
        assert(!pending.run && !pending.profile);
        await client.recover(transport);
        assert.equal(restored, 1);
        assert.equal(entries.size, 0);
        assert(!client.hasReview());
      }
      assert.equal((await f.post(key, sent, payload, party ? run.id : undefined)).json().code, 'ACTION_REPLAY');
      assert.equal(writes, 1);
      assert.deepEqual(f.store.get(f.id), savedProfile);
      assert.deepEqual(f.store.getActiveRun(f.id), savedRun);
    });
  }
}

for (const item of ['master', 'razz'] as const) {
  test('C03 V12 ' + item + ' an impossible direct result requires recovery, never a second throw', async t => {
    const { f, client, execute, aim, entries, transport, recovered } = await poolWriter(t, 'release-mon');
    assert((await execute()).ok);
    const reply = await aim(item, 'm0', async (url, init) => {
      const actual = await transport(url, init);
      const data = await actual.json();
      if (item === 'master') data.result = 'miss';
      else data.profile.safariOverworld.berryCalmedUids = ['m1'];
      return Response.json(data, { headers: actual.headers });
    });
    assert.equal(reply.status, 503);
    assert.equal(entries.size, 1);
    assert(client.hasReview());
    assert(!(await aim(item, 'm1')).ok);
    const saved = f.store.get(f.id)!;
    assert.equal(saved.safariBag![item], 1);
    if (item === 'razz') assert(saved.safariOverworld?.berryCalmedUids?.includes('m0'));
    else assert(!saved.safariWildPool!.some(m => m.uid === 'm0'));
    await client.recover(transport);
    assert.equal(entries.size, 0);
    assert.equal(recovered(), 1);
    assert.deepEqual(f.store.get(f.id), saved);
  });
}

test('C03 V12 a stale tab cannot use a previously eligible target evicted by ordinary evolution', async t => {
  const { f, execute } = await poolWriter(t, 'evolve');
  const { client, signal, transport } = await connectedClient(t, f);
  const old = f.store.get(f.id)!;
  let restored = false;
  client.bind({
    id: f.id, valid: () => true, unauthorized: () => assert.fail(),
    recover(saved) { restored = true; assert.deepEqual(saved, f.store.get(f.id)); },
  }, f.head());
  const read = await requestCheckpoint(transport, '/api/runs/current/' + f.id, signal);
  client.current(f.id, f.store.getActiveRun(f.id), read);
  assert(getSafariRoamingEntries(old).some(m => m.uid === 'm4'));
  assert((await execute()).ok);
  const after = f.store.get(f.id)!;
  const request = { item: 'master', accuracy: 'excellent', targetUid: 'm4' };
  const rejected = await client.submit(transport, resolveAction(f.url(throwAction, true))!, {
    method: 'POST', body: JSON.stringify(request),
  }, false);
  assert.equal(rejected.status, 409);
  assert.match(client.snapshot().message, /本次未消耗道具/);
  await client.recover(transport);
  assert(restored);
  const legacy = await f.app.inject({ method: 'POST', url: f.url(throwAction, true), headers: f.token, payload: request });
  assert.equal(legacy.statusCode, 409);
  assert.deepEqual(f.store.get(f.id), after);
});

test('C03 V11 unrelated release and non-full phone keep all existing field members and return the saved profile', async t => {
  for (const mode of ['release-mon', 'daycare-phone'] as const) {
    const { client, f, transport, run, execute } = await poolWriter(t, mode);
    const old = f.store.get(f.id)!;
    run.party = run.party.slice(0, 2);
    f.store.saveRun(run);
    const result = mode === 'daycare-phone' ? await execute() :
      await client.submit(transport, resolveAction(f.url('runs/release-mon', true))!, {
        method: 'POST', body: JSON.stringify({ monUid: run.party[0].uid }),
      }, false, checkPartyRelease(run, run.party[0]));
    assert.equal(result.status, 200);
    const data = await result.json();
    assert.deepEqual(data.profile, old);
    assert.deepEqual(f.store.get(f.id), old);
    assert.equal(data.run.party.length, mode === 'daycare-phone' ? 3 : 1);
    assert(!data.run.randomStarterArchivedToSafari);
  }
});

test('C03 V11 ordinary evolution, full-party evolution and explicit refusal preserve their rules', async t => {
  for (const mode of ['ordinary', 'full', 'refusal']) {
    const { f, client, run, transport } = await poolWriter(t, 'evolve');
    const mon = run.party[0];
    if (mode === 'ordinary') Object.assign(mon, { speciesId: 'treecko', dexNum: 252, name: 'Treecko' });
    if (mode === 'full') {
      for (let i = 2; i < 6; i++) run.party.push({ ...structuredClone(run.party[1]), uid: 'other-' + i });
    }
    if (mode === 'refusal') run.activeCurses = ['curse_everstone'];
    f.store.saveRun(run);
    const before = f.store.get(f.id)!;
    const targetSpeciesId = mode === 'ordinary' ? 'grovyle' : 'ninjask';
    const operation = await client.observe(transport, '/api/runs/' + f.id + '/evolve', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ monUid: mon.uid, targetSpeciesId }),
    });
    const result = await operation.json();
    assert(!client.hasReview());
    if (mode === 'refusal') {
      assert.equal(operation.status, 400);
      assert.match(result.error, /不变之石/);
      assert.deepEqual(f.store.get(f.id), before);
      continue;
    }
    assert.equal(operation.status, 200, result.error);
    assert.equal(result.run.party.length, run.party.length);
    assert.equal(result.run.party[0].speciesId, targetSpeciesId);
    assert(!result.clonedShedinja);
    assert.deepEqual(result.profile, f.store.get(f.id));
    assert.deepEqual(result.profile.safariWildPool, before.safariWildPool);
    assert.deepEqual(result.profile.safariOverworld, before.safariOverworld);
  }
});

test('C03 V12 old partial field data can receive a new member and accept another visible throw', async t => {
  const { f, execute, aim } = await poolWriter(t, 'release-mon');
  const p = f.store.get(f.id)!;
  delete (p.safariOverworld as { roamingUids?: string[] }).roamingUids;
  f.store.saveProfile(p);
  assert.deepEqual(getSafariRoamingEntries(f.store.get(f.id)).map(m => m.uid), ['m0', 'm1', 'm2', 'm3', 'm4']);
  const res = await execute();
  const body = await res.json();
  assert.equal(res.status, 200, body.error);
  assert.deepEqual(body.profile, f.store.get(f.id));
  const list = getSafariRoamingEntries(body.profile);
  assert(list.length && !list.some(m => m.uid === 'm4'));
  assert.deepEqual(list.slice(1).map(m => m.uid), ['m0', 'm1', 'm2', 'm3']);
  assert.equal((await aim('master', list[0].uid)).status, 200);
});

test('C03 V12 protected writes racing another tab retain their marker and require the latest pair', async t => {
  const { client, f, execute, entries, recovered, transport } = await poolWriter(t, 'daycare-phone');
  const result = await execute(async (url, init) => {
    const data = await transport(url, init);
    client.storageChanged('rogue_pending_action:' + encodeURIComponent(f.id) + ':another-key');
    return data;
  });
  assert.equal(result.status, 503);
  assert(client.hasReview());
  assert.equal(entries.size, 1);
  assert.doesNotMatch(client.snapshot().message, /未消耗/);
  const sent = f.store.get(f.id);
  await client.recover(transport);
  assert.equal(recovered(), 1);
  assert.equal(entries.size, 0);
  assert.deepEqual(f.store.get(f.id), sent);
});

test('C03 V12 returning to a legacy cached area with no roaming list uses only its visible reserve', async t => {
  const f = await fixture(t);
  const p = fillField(f);
  delete (p.safariOverworld!.roamingByArea!.legends_cave as { roamingUids?: string[] }).roamingUids;
  f.store.saveProfile(p);
  const change = await f.post('profile/safari/refresh-field', f.key(), { area: 'legends_cave', paid: false });
  assert.equal(change.statusCode, 200);
  const saved = f.store.get(f.id)!;
  assert.equal(saved.money, p.money);
  assert.deepEqual(getSafariRoamingEntries(saved).map(m => m.uid), ['legend1']);
  await rejectedTarget(f, 'm0', 'master');
  const thrown = await f.post(throwAction, f.key(), { item: 'master', accuracy: 'excellent', targetUid: 'legend1' });
  assert.equal(thrown.statusCode, 200);
  assert.equal(thrown.json().result, 'caught');
  assert.equal(f.store.get(f.id)!.safariBag!.master, 1);
});

for (const expanded of [false, true]) test('C03 V12 active full reserve survives a round trip without refresh, expanded=' + expanded, async t => {
  const { f, execute } = await poolWriter(t, 'release-mon');
  const size = expanded ? 50 : 30, slots = expanded ? 8 : 5;
  const p = fillField(f, size);
  if (expanded) p.hubUpgrades.push('hub_safari_expand');
  const field = p.safariOverworld!;
  field.roamingUids = [];
  field.fledUids = ['m11'];
  field.roamingByArea!.grass = {
    roamingUids: [], fledUids: ['m11'], alertByUid: { m1: 75 }, berryCalmedUids: ['m2'],
  };
  for (const member of p.safariWildPool!) member.priority = member.uid === 'm15' ? 0 : 12;
  f.store.saveProfile(p);
  const before = getSafariRoamingEntries(p).map(m => m.uid);
  assert.deepEqual(before, Array.from({ length: slots }, (_, i) => 'm' + i));
  const sent = await execute();
  assert.equal(sent.status, 200);
  const saved = f.store.get(f.id)!;
  assert.deepEqual((await sent.json()).profile, saved);
  assert.deepEqual(saved.safariOverworld!.roamingUids, before);
  assert.deepEqual(saved.safariOverworld!.roamingByArea!.grass!.roamingUids, before);
  assert.deepEqual(saved.safariOverworld!.roamingByArea!.legends_cave, field.roamingByArea!.legends_cave);
  assert(!saved.safariWildPool!.some(m => m.uid === 'm15'));
  const incoming = saved.safariWildPool![0].uid;
  assert(!before.includes(incoming));
  for (const area of ['legends_cave', 'grass']) {
    const reply = await f.post('profile/safari/refresh-field', f.key(), { area, paid: false });
    assert.equal(reply.statusCode, 200);
    assert.equal(reply.json().profile.money, p.money);
  }
  const again = f.store.get(f.id)!;
  assert.deepEqual(again.safariOverworld, saved.safariOverworld);
  assert.deepEqual(getSafariRoamingEntries(again).map(m => m.uid), before);
  await rejectedTarget(f, incoming, 'master');
  const aim = await f.post(throwAction, f.key(), { item: 'razz', targetUid: before.at(-1), accuracy: 'nice' });
  assert.equal(aim.statusCode, 200);
  assert.equal(aim.json().result, 'calmed');
  assert.equal(f.store.get(f.id)!.money, p.money);
});

test('C03 V12 only a missing legacy area defaults to grass on read, without a migration write', async t => {
  const file = labFile(t);
  const f = await fixture(t, file);
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    const profile = fillField(f);
    const field = profile.safariOverworld!;
    delete (field as { area?: string }).area;
    delete (field as { roamingUids?: string[] }).roamingUids;
    f.store.saveProfile(profile);
    const payload = () => db.prepare('SELECT payload FROM profiles WHERE id = ?').get(f.id)!.payload as string;
    const before = payload();
    assert(!Object.hasOwn(JSON.parse(before).safariOverworld, 'area'));
    const read = f.store.get(f.id)!;
    assert.deepEqual(read.safariOverworld, { ...field, area: 'grass' });
    assert(!Object.hasOwn(read.safariOverworld!, 'roamingUids'));
    assert.equal(payload(), before);
    for (const area of ['legends_cave', 'grass', '', null]) {
      Object.assign(field, { area });
      f.store.saveProfile(profile);
      assert.deepEqual(f.store.get(f.id)!.safariOverworld, field);
    }
  } finally {
    db.close();
    await f.close();
  }
});

test('C03 V12 a legacy field retains a paid berry, alert and fled members across free area changes', async t => {
  const { f, execute, aim, client, entries, transport } = await poolWriter(t, 'release-mon');
  const p = f.store.get(f.id)!;
  const field = p.safariOverworld!;
  delete (field as { area?: string }).area;
  field.fledUids = ['m8'];
  f.store.saveProfile(p);
  assert.equal((await execute()).status, 200);
  assert.equal((await aim('razz', 'm1')).status, 200);
  const after = f.store.get(f.id)!;
  assert.equal(after.safariBag!.razz, p.safariBag!.razz - 1);
  assert.deepEqual(after.safariOverworld!.alertByUid, { m1: 10 });
  assert.deepEqual(after.safariOverworld!.berryCalmedUids, ['m2', 'm1']);
  assert.deepEqual(after.safariOverworld!.fledUids, ['m8']);
  for (const area of ['legends_cave', 'grass']) {
    const changed = await client.submit(transport, resolveAction(f.url('profile/safari/refresh-field', true))!, {
      method: 'POST', body: JSON.stringify({ area, paid: false }),
    }, false);
    assert.equal(changed.status, 200);
    assert.equal((await changed.json()).profile.safariOverworld.area, area);
  }
  const saved = f.store.get(f.id)!;
  assert.deepEqual(saved.safariOverworld, { ...after.safariOverworld, roamingByArea: saved.safariOverworld!.roamingByArea });
  assert.equal(saved.money, p.money);
  assert.equal(entries.size, 0);
  assert(!client.hasReview());
});

test('C03 V11 a new reply missing its original cave area still requires verification', async t => {
  const { f, execute, client, transport, entries, recovered } = await poolWriter(t, 'release-mon');
  const p = f.store.get(f.id)!;
  p.safariOverworld = { area: 'legends_cave', roamingUids: [] };
  f.store.saveProfile(p);
  const res = await execute(async (url, init) => {
    const actual = await transport(url, init);
    const data = await actual.json();
    assert.equal(data.profile.safariOverworld.area, 'legends_cave');
    delete data.profile.safariOverworld.area;
    return Response.json(data, { headers: actual.headers, status: actual.status });
  });
  assert.equal(res.status, 503);
  assert.equal(entries.size, 1);
  assert(client.hasReview());
  await client.recover(transport);
  assert.equal(recovered(), 1);
  assert.equal(entries.size, 0);
  assert.equal(f.store.get(f.id)!.safariOverworld!.area, 'legends_cave');
});

test('C03 V13 a party release with a changed balance keeps its ticket until both reads', async t => {
  const { f, execute, run, client, transport, entries, recovered } = await poolWriter(t, 'release-mon');
  const res = await execute(async (url, init) => {
    const actual = await transport(url, init);
    const data = await actual.json();
    assert.equal(data.run.money, run.money);
    data.run.money += 733;
    return Response.json(data, { headers: actual.headers, status: actual.status });
  });
  assert.equal(res.status, 503);
  assert.equal((await res.json()).code, 'ACTION_PENDING');
  assert.equal(entries.size, 1);
  assert(client.hasReview());
  await client.recover(transport);
  assert.equal(entries.size, 0);
  assert.equal(recovered(), 1);
  assert.equal(f.store.getActiveRun(f.id)!.money, run.money);
});

test('Level cap & sync-level Action Protocol: BRUTAL locks overLevel=false, BOSS entry clears levelOffset, sync-level is idempotent & reports skipped fainted mons', async t => {
  const f = await fixture(t);
  const prof = f.store.get(f.id)!;
  prof.hasClaimedInitialStarter = true;
  prof.safariSpeciesIds = ['marill', 'zigzagoon'];
  prof.hubUpgrades = ['town_prof_lab_dex_rules', 'town_square_academy'];
  f.store.saveProfile(prof);

  // 1. Start BRUTAL run requesting overLevel=true -> server strictly locks configLab.overLevel=false
  const startRes = await f.post(
    'runs/start',
    f.key(),
    {
      profileId: f.id,
      starterSpeciesId: 'marill',
      difficulty: 'BRUTAL',
      battleFormat: 'SINGLES',
      configLab: { expAll: true, overLevel: true, evGain: true, releaseOnFaint: true, bagWipe: false },
    },
    'none'
  );
  assert.equal(startRes.statusCode, 200);
  const started = startRes.json();
  assert.equal(started.run.configLab.overLevel, false, 'BRUTAL must force configLab.overLevel=false');
  assert.equal(started.run.levelCap, 15);
  assert.equal(started.run.levelOffset, 3);
  assert.equal(started.run.softLevelCap, 12);

  // 2. Make BOSS node immediately selectable while levelOffset is still > 0, and add a fainted lagging teammate
  const run = f.store.getActiveRun(f.id)!;
  const bossNode = run.nodes.find(n => n.roomType === 'BOSS')!;
  assert.ok(bossNode, 'Stage 0 must have a BOSS node');
  const preBossIds = run.nodes.filter(n => n.nextIds.includes(bossNode.id)).map(n => n.id);
  run.completedNodeIds = [...new Set([...run.completedNodeIds, ...preBossIds])];
  run.currentNodeId = preBossIds[0] ?? null;
  const faintedTeammate = { ...run.party[0]!, uid: 'fainted_lag', speciesId: 'zigzagoon', name: 'Zigzagoon', level: 8, currentHp: 0 };
  run.party.push(faintedTeammate);
  f.store.saveRun(run);

  // 3. Enter BOSS node -> clears levelOffset=0, softLevelCap=levelCap, and returns updatedRun
  const enterRes = await f.post('runs/enter-node', f.key(), { nodeId: bossNode.id }, run.id);
  assert.equal(enterRes.statusCode, 200);
  const entered = enterRes.json();
  assert.equal(entered.updatedRun?.levelOffset, 0, 'Entering BOSS node must clear levelOffset to 0');
  assert.equal(entered.updatedRun?.softLevelCap, 15, 'Entering BOSS node must raise softLevelCap to levelCap');
  assert.ok(
    entered.encounter.enemyTeam.every((m: { level: number }) => m.level <= 15),
    'BRUTAL Gym 1 Boss team must strictly stay <= levelCap=15'
  );

  // 4. Legacy sync-level route is rejected with 409 ACTION_UPDATE_REQUIRED
  const legacyRes = await f.app.inject({
    method: 'POST',
    url: f.url('runs/sync-level', true),
    headers: f.token,
    payload: { mode: 'boss', nodeId: bossNode.id },
  });
  assert.equal(legacyRes.statusCode, 409);
  assert.equal(legacyRes.json().code, 'ACTION_UPDATE_REQUIRED');

  // 5. Protected sync-level applies once, reports skippedFaintedCount=1, and replays idempotently on duplicate key
  const syncKey = f.key();
  const syncRes1 = await f.post('runs/sync-level', syncKey, { mode: 'boss', nodeId: bossNode.id }, run.id);
  assert.equal(syncRes1.statusCode, 200);
  const s1 = syncRes1.json();
  assert.equal(s1.targetLevel, 15);
  assert.equal(s1.syncedCount, 1);
  assert.equal(s1.skippedFaintedCount, 1);
  assert.equal(s1.run.party[0].level, 15);
  assert.equal(s1.run.party[1].level, 8, 'Fainted teammate must remain unsynced');
  const revAfterSync = readRevision(syncRes1);

  const syncRes2 = await f.post('runs/sync-level', syncKey, { mode: 'boss', nodeId: bossNode.id }, run.id);
  assert.equal(syncRes2.statusCode, 409);
  assert.equal(syncRes2.json().code, 'ACTION_REPLAY');
  assert.equal(syncRes2.json().outcome, 'APPLIED');
  assert.equal(readRevision(syncRes2), revAfterSync, 'Duplicate sync-level key must preserve exact committed revision');
  const chk = await f.check(syncKey, 'runs/sync-level');
  assert.equal(chk.statusCode, 200);
  assert.equal(chk.json().outcome, 'APPLIED');
});
