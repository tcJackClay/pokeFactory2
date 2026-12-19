import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { ActionClient } from '../apps/web/src/utils/actionClient.js';
import { checkPcRelease } from '../apps/web/src/utils/releaseResult.js';
import { ReleaseGesture } from '../apps/web/src/utils/releaseGesture.js';
import { requestCheckpoint, CheckpointRejected } from '../apps/web/src/utils/runRecovery.js';
import { ACTION_ID, resolveAction } from '../packages/shared/src/actions.js';
import type { PlayerProfile } from '../packages/shared/src/types.js';

const owner = 'local';
const prefix = 'rogue_pending_action:local:';
const revision = 'a'.repeat(32);
const next = 'b'.repeat(32);
const later = 'c'.repeat(32);
const key = revision + '.' + later;
const action = 'profile/safari/buy-item';
const buy = resolveAction('/api/profile/local/safari/buy-item')!;
const order = { method: 'POST', body: JSON.stringify({ item: 'safari' }) };
const health = {
  status: 'ok', version: '1', timestamp: '2026-10-01T00:00:00Z',
  stats: { quests: 1, trainers: 1, pokedexVariants: 1 },
};
const healthy = async () => Response.json({ ...health, actionProtocol: 1 });
const profile = {
  id: owner, nickname: '临时', money: 2000, buildingSupplies: 0, completedQuests: [],
  claimedQuests: [], safariSpeciesIds: [], safariBag: { safari: 3 },
};
const current = { run: null, selectableNodeIds: [] };
const response = (data: unknown, version = next, id?: string, status = 200) => Response.json(data, {
  status, headers: { 'x-action-revision': version, ...(id && { 'x-action-id': id }) },
});
const identified = (init: RequestInit) => {
  const headers = new Headers(init.headers);
  assert.equal(headers.get('x-action-revision'), null);
  const id = headers.get('x-action-id')!;
  assert.match(id, ACTION_ID);
  return id;
};
function memory() {
  const store = new Map<string, string>();
  return {
    get length() { return store.size; },
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v); },
    removeItem: (k: string) => { store.delete(k); },
    key: (index: number) => [...store.keys()][index] ?? null,
    clear: () => { store.clear(); },
  };
}

async function fixture(t: TestContext, storage = memory(), timeout = 1000) {
  const client = new ActionClient(() => storage, timeout);
  const restored: PlayerProfile[] = [];
  let unauthorized = 0;
  const binding = {
    id: owner, valid: () => true,
    unauthorized: () => { unauthorized++; client.clear(); },
    recover: (p: PlayerProfile) => { restored.push(p); },
  };
  t.after(() => client.clear());
  await client.probe(healthy);
  client.bind(binding, revision);
  return { client, storage, restored, binding, denied: () => unauthorized };
}

function reads(outcome: string, calls: string[], version = next) {
  return async (url: string, init: RequestInit) => {
    calls.push(url);
    assert.equal(init.cache, 'no-store');
    if (url.endsWith('/action-check')) {
      assert.equal(init.method, 'POST');
      const body = JSON.parse(String(init.body));
      assert.deepEqual(Object.keys(body).sort(), ['action', 'actionId']);
      assert.equal(body.action, action);
      assert.equal(new Headers(init.headers).get('x-action-id'), null);
      return response({ outcome }, version, body.actionId);
    }
    assert.equal(init.method, 'GET');
    return response(url.includes('/current/') ? current : { profile }, version);
  };
}
const expected = ['/api/profile/local/once/action-check', '/api/profile/local', '/api/runs/current/local'];

test('B03 UI takes the lock before sending, reuses no key and never sends a version header', async t => {
  const { client, storage } = await fixture(t);
  const sent: string[] = [];
  const request = async (url: string, init: RequestInit) => {
    const id = identified(init);
    sent.push(id);
    assert.equal(url, '/api/profile/local/once/safari/buy-item');
    assert.equal(new Headers(init.headers).get('x-run-id'), null);
    assert.deepEqual(JSON.parse(storage.getItem(prefix + id)!), { actionId: id, action });
    return response({ ok: true, profile, outcome: 'APPLIED' }, sent.length === 1 ? next : later, id);
  };
  const first = client.submit(request, buy, order, false);
  assert.equal(client.snapshot().state, 'saving');
  const duplicate = client.submit(request, buy, order, false);
  assert.equal((await first).status, 200);
  assert.equal((await duplicate).status, 409);
  assert.equal(storage.length, 0);
  assert.equal((await client.submit(request, buy, order, false)).status, 200);
  assert.deepEqual(sent.map(x => x.slice(0, 32)), [revision, next]);
  assert.notEqual(sent[0].slice(33), sent[1].slice(33));
});

test('B03 UI a genuine rejection unlocks the next purchase, unmarked 409 and replay require manual review', async t => {
  const { client, storage } = await fixture(t);
  const refused = async (_: string, init: RequestInit) => response({
    code: 'ACTION_REJECTED', outcome: 'REJECTED', error: '余额不足',
  }, next, identified(init), 400);
  await assert.rejects(requestCheckpoint((_url, init) => client.submit(refused, buy, init, true),
    buy.url, new AbortController().signal, { item: 'safari' }), CheckpointRejected);
  assert.equal(storage.length, 0);
  const conflict = await client.submit(async (_, init) => {
    assert.equal(identified(init).slice(0, 32), next);
    return response({ code: 'ACTION_REPLAY', outcome: 'APPLIED', error: '已受理' }, later, identified(init), 409);
  }, buy, order, false);
  assert.equal(conflict.status, 503);
  assert.equal(storage.length, 1);
  assert.equal(client.snapshot().state, 'review');
  const calls: string[] = [];
  await client.recover(reads('APPLIED', calls, later));
  assert.deepEqual(calls, expected);
  assert.match(client.snapshot().message, /已保存/);
  assert.equal(storage.length, 0);
  const invalid = async () => Response.json({ error: '拒绝' }, { status: 409 });
  await assert.rejects(requestCheckpoint((_url, init) => client.submit(invalid, buy, init, true),
    buy.url, new AbortController().signal, { item: 'safari' }), err => !(err instanceof CheckpointRejected));
  assert.equal(storage.length, 1);
});

test('B03 UI late body and timeout retain one marker until the same version is read twice', async t => {
  const { client, storage, restored } = await fixture(t, memory(), 40);
  let release!: () => void;
  const pending = client.submit(async (_, init) => {
    const res = response({}, next, identified(init));
    res.json = () => new Promise(resolve => { release = () => resolve({ ok: true, outcome: 'APPLIED', profile }); });
    return res;
  }, buy, order, false);
  assert.equal((await pending).status, 503);
  assert.equal(storage.length, 1);
  const original = storage.key(0);
  const calls: string[] = [];
  const request = reads('APPLIED', calls);
  await client.recover(async (url, init) => {
    const res = await request(url, init);
    if (url.endsWith('/current/local')) res.headers.set('x-action-revision', later);
    return res;
  });
  assert.deepEqual(calls, expected);
  assert.equal(storage.key(0), original);
  assert.deepEqual(restored, []);
  await client.recover(async () => new Promise<Response>(() => {}));
  assert.equal(client.snapshot().state, 'review');
  const first = client.recover(request);
  assert.equal(client.snapshot().state, 'checking');
  await Promise.all([first, client.recover(request)]);
  release();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(calls, [...expected, ...expected]);
  assert.equal(storage.length, 0);
  assert.deepEqual(restored, [profile]);
  assert.match(client.snapshot().message, /已保存/);
});

test('B03 UI old and offline services are distinct, no business fallback, original 404 is checked on request', async t => {
  const { client, storage } = await fixture(t);
  const old = async () => Response.json({ ...health, version: 'old' });
  const sent: string[] = [];
  const request = async (url: string) => {
    sent.push(url);
    if (url.endsWith('/health')) return old();
    return Response.json({ error: 'route absent' }, { status: 404 });
  };
  await client.probe(async () => Response.json({ status: 'ok', version: 'unknown' }));
  assert.equal(client.snapshot().state, 'offline');
  await client.probe(async () => Response.json({}, { status: 503 }));
  assert.equal(client.snapshot().state, 'offline');
  await client.submit(request, buy, order, false);
  await client.probe(old);
  assert.equal(client.snapshot().state, 'upgrade');
  await client.submit(request, buy, order, false);
  assert.deepEqual(sent, []);
  assert.equal(storage.length, 0);
  await client.probe(healthy);
  await client.submit(request, buy, order, false);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(client.snapshot().state, 'upgrade');
  await client.probe(healthy);
  assert.deepEqual(sent, [buy.url, '/api/health']);
  assert.equal(client.snapshot().state, 'review');
  const calls: string[] = [];
  await client.recover(reads('CANCELLED', calls));
  assert.deepEqual(calls, expected);
  assert.match(client.snapshot().message, /未生效/);
});

test('B03 UI damaged entries do not hide valid checks, clear another owner or claim a refund', async t => {
  const storage = memory();
  const other = 'rogue_pending_action:other:' + key;
  const valid = JSON.stringify({ action, actionId: key });
  storage.setItem(other, valid);
  storage.setItem(prefix + key, valid);
  storage.setItem(prefix + next, '{');
  const distinct = next + '.' + later;
  storage.setItem(prefix + distinct, JSON.stringify({ action }));
  const { client, restored } = await fixture(t, storage);
  assert.equal(client.snapshot().state, 'review');
  const checked: string[] = [];
  const calls: string[] = [];
  const request = reads('APPLIED', calls, later);
  await client.recover(async (url, init) => {
    if (init.method === 'POST') checked.push(JSON.parse(String(init.body)).actionId);
    return request(url, init);
  });
  assert.deepEqual(checked, [key, distinct]);
  assert.deepEqual(calls, [expected[0], ...expected]);
  assert.deepEqual(restored, [profile]);
  assert.match(client.snapshot().message, /无法确认上次结果/);
  assert.doesNotMatch(client.snapshot().message, /退款|补发|操作未生效/);
  assert.equal(storage.length, 1);
  assert.equal(storage.getItem(other), valid);
  assert.equal((await client.submit(async (_, init) => response({
    ok: true, profile, outcome: 'APPLIED',
  }, next, identified(init)), buy, order, false)).status, 200);
  assert.equal(storage.getItem(other), valid);
});

test('B03 UI a sibling marker changed during reads is preserved, not silently checked or erased', async t => {
  const { storage, client } = await fixture(t);
  storage.setItem(prefix + key, '?');
  client.storageChanged(prefix + key);
  assert.equal(client.snapshot().state, 'review');
  const calls: string[] = [];
  const request = reads('APPLIED', calls);
  await client.recover(async (url, init) => {
    storage.setItem(prefix + key, JSON.stringify({ action, actionId: key }));
    return request(url, init);
  });
  assert.deepEqual(calls, expected.slice(1));
  assert.equal(storage.length, 1);
  assert.equal(client.snapshot().state, 'review');
  await client.recover(request);
  assert.equal(storage.length, 0);
  assert.match(client.snapshot().message, /已保存/);
});

test('B03 UI quota failure sends nothing, identity refusal and failed checks retain different markers', async t => {
  const { client, storage, binding, denied } = await fixture(t);
  const write = storage.setItem;
  storage.setItem = () => { throw new Error('quota'); };
  let sent = 0;
  const bad = async () => { sent++; return Response.json({ error: '身份失效' }, { status: 401 }); };
  await client.submit(bad, buy, order, false);
  assert.equal(sent, 0);
  assert.match(client.snapshot().message, /尚未提交/);
  storage.setItem = write;
  await client.submit(bad, buy, order, false);
  assert.equal(storage.length, 0);
  assert.equal(denied(), 1);
  storage.setItem(prefix + key, JSON.stringify({ action, actionId: key }));
  client.bind(binding, revision);
  await client.recover(bad);
  assert.equal(denied(), 2);
  assert.equal(storage.length, 1);
  client.bind(binding, revision);
  assert.equal(client.snapshot().state, 'review');
  await client.recover(reads('REJECTED', []));
  assert.match(client.snapshot().message, /未生效/);
  assert.equal(storage.length, 0);
});

test('B03 UI a stale page, same-ID restore and delayed ordinary read cannot replace newer state', async t => {
  const { client, storage, binding, restored } = await fixture(t);
  const request = async (_: string, init: RequestInit) => response({ ok: true, profile, outcome: 'APPLIED' }, next, identified(init));
  const original = client.submit(request, buy, order, false);
  client.setPage('town');
  client.setPage('');
  assert.equal((await original).status, 503);
  assert.equal(storage.length, 1);
  await client.recover(reads('APPLIED', []));
  const old = client.submit(request, buy, order, false);
  client.bind(binding, later, true);
  assert.equal((await old).status, 503);
  assert.equal(client.snapshot().state, 'idle');
  assert.equal(storage.length, 0);
  let release!: () => void;
  const read = client.observe(async () => {
    const res = Response.json({ profile });
    res.arrayBuffer = () => new Promise(resolve => { release = () => resolve(new ArrayBuffer(0)); });
    return res;
  }, '/api/profile/local', {});
  await Promise.resolve();
  assert.equal((await client.submit(request, buy, order, false)).status, 200);
  release();
  assert.equal((await read).status, 503);
  assert.deepEqual(restored, [profile]);
});

test('B03 UI unverifiable success, cross-owner snapshots and missing headers stay pending', async t => {
  for (const mode of ['malformed', 'same-version', 'missing-profile', 'wrong-user', 'wrong-id', 'no-bag', 'no-stamp']) {
    const { client, storage } = await fixture(t);
    const res = await client.submit(async (_, init) => {
      const id = identified(init);
      const data = { ok: true, outcome: 'APPLIED', profile: mode === 'missing-profile' ? undefined : {
        ...profile, id: mode === 'wrong-user' ? 'another' : owner,
        safariBag: mode === 'no-bag' ? undefined : profile.safariBag,
      } };
      if (mode === 'malformed') return new Response('{');
      if (mode === 'no-stamp') return Response.json(data);
      return response(data, mode === 'same-version' ? revision : next, mode === 'wrong-id' ? key : id);
    }, buy, order, false);
    assert.equal(res.status, 503, mode);
    assert.equal(storage.length, 1, mode);
    assert.equal(client.snapshot().state, 'review', mode);
  }
});

const conflict = { code: 'ACTION_CONFLICT', error: '操作状态已变化，请重新读取进度。' };
const damaged = JSON.stringify({ actionId: key, action: 'profile/safari/throw' });

test('B03 issue 25: invalid checks, failed reads, different owners and stale generations cannot clear the marker', async t => {
  const invalidChecks: Record<string, () => Response> = {
    'plain-409': () => response({ error: 'unknown' }, next, key, 409),
    'missing-error': () => response({ code: conflict.code }, next, key, 409),
    'wrong-code': () => response({ ...conflict, code: 'ACTION_REPLAY' }, next, key, 409),
    'wrong-status': () => response(conflict, next, key, 400),
    'wrong-key': () => response(conflict, next, next + '.' + later, 409),
    'missing-key': () => response(conflict, next, undefined, 409),
    'same-version': () => response(conflict, revision, key, 409),
    'invalid-version': () => response(conflict, 'incomplete', key, 409),
    'with-outcome': () => response({ ...conflict, outcome: 'APPLIED' }, next, key, 409),
    'with-result': () => response({ ...conflict, resultCode: 'caught' }, next, key, 409),
    'with-profile': () => response({ ...conflict, profile }, next, key, 409),
    'with-owner': () => response({ ...conflict, profileId: 'other' }, next, key, 409),
    'offline': () => { throw new Error('offline'); },
  };
  for (const mode of [...Object.keys(invalidChecks), 'check-error-on-get', 'other-owner', 'profile-mismatch',
    'run-mismatch', 'bad-run', 'lost-read', 'rebound']) {
    const storage = memory();
    storage.setItem(prefix + key, damaged);
    const { client, restored, binding } = await fixture(t, storage);
    const calls: string[] = [];
    await client.recover(async (url, init) => {
      calls.push(url);
      if (url === expected[0]) {
        if (invalidChecks[mode]) return invalidChecks[mode]();
        if (mode === 'rebound') client.bind(binding, next);
        return response(conflict, next, key, 409);
      }
      if (init.method !== 'GET') throw new Error('forbidden write');
      if (url === expected[1]) {
        if (mode === 'check-error-on-get') return response(conflict, next, key, 409);
        if (mode === 'other-owner') return response({ profile: { ...profile, id: 'other' } });
        return response({ profile }, mode === 'profile-mismatch' ? later : next);
      }
      if (mode === 'lost-read') throw new Error('offline');
      return response(mode === 'bad-run' ? {} : current, mode === 'run-mismatch' ? later : next);
    });
    const count = mode in invalidChecks || mode === 'rebound' ? 1 :
      ['check-error-on-get', 'other-owner', 'profile-mismatch'].includes(mode) ? 2 : 3;
    assert.deepEqual(calls, expected.slice(0, count), mode);
    assert.equal(storage.getItem(prefix + key), damaged, mode);
    assert.deepEqual(restored, [], mode);
    assert.equal(client.snapshot().state, 'review', mode);
    assert.equal((await client.submit(healthy, buy, order, false)).status, 503, mode);
  }
});

test('B03 issue 25: a business conflict remains pending; a later lookup never erases a newer or foreign marker', async t => {
  const { client, storage, restored } = await fixture(t);
  const original = await client.submit(async (_, init) =>
    response(conflict, next, identified(init), 409), buy, order, false);
  assert.equal(original.status, 503);
  assert.equal(client.snapshot().state, 'review');
  const old = storage.key(0)!;
  const marker = JSON.parse(storage.getItem(old)!);
  const foreign = 'rogue_pending_action:other:' + marker.actionId;
  storage.setItem(foreign, damaged);
  const replacement = JSON.stringify({ ...marker, action: 'profile/safari/throw' });
  const pending = prefix + next + '.' + later;
  const added = JSON.stringify({ action, actionId: next + '.' + later });
  const calls: string[] = [];
  await client.recover(async (url, init) => {
    calls.push(url);
    if (init.method === 'POST') return response(conflict, next, marker.actionId, 409);
    if (url === expected[1]) return response({ profile });
    storage.setItem(old, replacement);
    storage.setItem(pending, added);
    return response(current);
  });
  assert.deepEqual(calls, expected);
  assert.equal(storage.getItem(foreign), damaged);
  assert.equal(storage.getItem(old), replacement);
  assert.equal(storage.getItem(pending), added);
  assert.equal(client.snapshot().state, 'review');
  assert.equal(restored.length, 1);
  assert.equal((await client.submit(healthy, buy, order, false)).status, 503);
});

test('B03 issue 25: one failed lookup retains all markers until every check and the ordered pair succeed', async t => {
  const storage = memory();
  const otherKey = next + '.' + revision;
  const other = JSON.stringify({ actionId: otherKey, action });
  storage.setItem(prefix + key, damaged);
  storage.setItem(prefix + otherKey, other);
  const { client, restored } = await fixture(t, storage);
  const calls: string[] = [];
  let offline = true;
  const request = async (url: string, init: RequestInit) => {
    calls.push(url);
    if (init.method === 'POST') {
      const parsed = JSON.parse(String(init.body));
      if (parsed.actionId === key) return response(conflict, later, key, 409);
      if (offline) throw new Error('interrupted');
      return response({ outcome: 'APPLIED' }, later, otherKey);
    }
    return response(url === expected[1] ? { profile } : current, later);
  };
  await client.recover(request);
  assert.deepEqual(calls, [expected[0], expected[0]]);
  assert.equal(storage.getItem(prefix + key), damaged);
  assert.equal(storage.getItem(prefix + otherKey), other);
  assert.deepEqual(restored, []);
  offline = false;
  calls.length = 0;
  await client.recover(request);
  assert.deepEqual(calls, [expected[0], ...expected]);
  assert.deepEqual(restored, [profile]);
  assert.equal(storage.length, 0);
  assert.match(client.snapshot().message, /无法确认上次结果/);
});

test('C03 opening a review does not authorize a cross-page, new-version or same-id restored write', async t => {
  const { client, binding } = await fixture(t);
  const guard = client.reviewGuard();
  assert(guard());
  client.setPage('pc');
  assert(!guard());
  const onPc = client.reviewGuard();
  client.setPage('pc');
  assert(onPc());
  client.bind(binding, revision, true);
  assert(!onPc());
  const before = client.reviewGuard();
  const request = async (_url: string, init: RequestInit) =>
    response({ ok: true, profile, outcome: 'APPLIED' }, next, identified(init));
  assert.equal((await client.submit(request, buy, order, false)).status, 200);
  assert(!before());
  const live = client.reviewGuard();
  assert(live());
  client.storageChanged(prefix + key);
  assert(!live());
});

test('C03 callback verifies exact retained records and balance before clearing a release receipt', async t => {
  const target = resolveAction('/api/profile/local/pc-cleanup-duplicates')!;
  const mon = (uid: string) => ({ uid, speciesId: 'treecko', ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 } });
  const old = { ...profile, safariMons: ['a', 'b', 'c'].map(mon) } as unknown as PlayerProfile;
  const req = { method: 'POST', body: JSON.stringify({ actionExpected: { removeUids: ['b'], refundMoney: 150 } }) };
  for (const scenario of ['missing', 'wrong', 'duplicate', 'balance', 'ok']) {
    const { client, storage } = await fixture(t);
    const result = { ...profile, money: scenario === 'balance' ? 2000 : 2150, safariMons:
      (scenario === 'missing' ? ['a'] : scenario === 'duplicate' ? ['a', 'a'] :
        scenario === 'wrong' ? ['b', 'c'] : ['a', 'c']).map(mon) };
    const r = await client.submit(async (_url, init) => response({
      ok: true, outcome: 'APPLIED', removedUids: ['b'], removedCount: 1, refundMoney: 150, profile: result,
    }, next, identified(init)), target, req, false, checkPcRelease(old, ['b'], 150));
    assert.equal(r.ok, scenario === 'ok');
    assert.equal(storage.length, scenario === 'ok' ? 0 : 1);
    assert.equal(client.hasReview(), scenario !== 'ok');
  }
});

test('C03 release requires a distinct non-overlapping gesture, permits one accessible activation', () => {
  const origin = { top: 262, left: 70, bottom: 306, right: 212 };
  const overlap = { top: 284, left: 82, bottom: 328, right: 234 };
  const target = { top: 440, left: 100, bottom: 484, right: 305 };
  const press = { pointerId: 1, isPrimary: true, button: 0, clientX: 203, clientY: 455 };
  const corner = { ...press, clientX: 83, clientY: 285 };
  const g = new ReleaseGesture(origin);
  g.down(corner, overlap);
  g.up(corner, overlap);
  assert(!g.consume(1, overlap));
  assert(!g.consume(1, target), 'no fresh down');
  for (const end of [corner, { ...press, pointerId: 2 }, { ...press, clientY: 483 }]) {
    g.down(press, target);
    g.up(end, target);
    assert(!g.consume(1, target));
  }
  g.down(press, target);
  g.cancel();
  g.up(press, target);
  assert(!g.consume(1, target));
  g.down(press, target);
  g.down({ ...press, pointerId: 2, isPrimary: false }, target);
  g.up(press, target);
  assert(!g.consume(1, target));
  g.down(press, target);
  g.up(press, target);
  assert(g.consume(1, target));
  assert(!g.consume(1, target));
  assert(!g.consume(0, target));
  const keyboard = new ReleaseGesture(origin);
  assert(keyboard.consume(0, target));
  assert(!keyboard.consume(0, target));
});
