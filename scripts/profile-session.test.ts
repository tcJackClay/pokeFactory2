import assert from 'node:assert/strict';
import test, { describe } from 'node:test';
import { ProfileSession, SessionError, type SessionIssue } from '../apps/web/src/utils/profileSession.js';

const ID = 'rogue_profile_id';
const TOKEN = 'rogue_profile_token';
const load = { kind: 'load' } as const;
const reset = { kind: 'reset' } as const;

function memory(id?: string, token?: string) {
  const data = new Map<string, string>();
  if (id !== undefined) data.set(ID, id);
  if (token !== undefined) data.set(TOKEN, token);
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value); },
    removeItem: (key: string) => { data.delete(key); },
    entries: () => Object.fromEntries(data),
  };
}

function response(id: string, authToken?: string) {
  return Response.json({
    profile: {
      id, nickname: '测试访客', money: 0, buildingSupplies: 0,
      completedQuests: [], claimedQuests: [], safariSpeciesIds: [],
    },
    authToken,
  });
}

const issue = (expected: SessionIssue) => (error: unknown) =>
  error instanceof SessionError && error.issue === expected;

function pendingResponse() {
  let release!: (reply: Response) => void;
  const promise = new Promise<Response>((resolve) => { release = resolve; });
  return { release, promise };
}

describe('B01 profile binding', () => {
  test('D02 a reset review is tied to the original binding, including the credential', async () => {
    const db = memory('a', 'one');
    const session = new ProfileSession(async () => response('a'), () => db);
    await session.run(load);
    const open = session.reviewReset(false);
    assert(open());
    assert(!session.reviewReset(true)());
    db.setItem(TOKEN, 'other');
    assert(!open());
    db.setItem(TOKEN, 'one');
    await session.run(load);
    assert(!open(), 'a reload with matching credentials supersedes an earlier review');
    assert(session.reviewReset(false)());
    const failedRead = new ProfileSession(async () => response('a'), () => { throw new Error(); });
    assert(!failedRead.reviewReset(false)());
  });

  test('D02 cancel keeps the validated new guest retryable without another POST', async () => {
    const db = memory('a', 'one');
    const save = db.setItem;
    let posts = 0;
    const session = new ProfileSession(async (_, init) => {
      if (init.method !== 'POST') return response('a');
      posts++;
      return response('b', 'two');
    }, () => db);
    await session.run(load);
    const create = session.reviewReset(false);
    assert(create());
    db.setItem = (key, value) => {
      if (key === ID) throw new Error('full');
      save(key, value);
    };
    await assert.rejects(session.run(reset), failure => failure instanceof SessionError && failure.retryWrite);
    assert(!create());
    assert(!session.reviewReset(false)());
    assert.deepEqual(db.entries(), { [ID]: 'a', [TOKEN]: 'one' });
    const retry = session.reviewReset(true);
    assert(retry());
    assert(session.reviewReset(true)(), 'leaving and reopening the review keeps the pending binding');
    assert.equal(posts, 1);
    db.setItem = save;
    await session.run(reset);
    assert.equal(posts, 1);
    assert(!retry());
    assert(!session.reviewReset(true)(), 'an old retry must not become a new creation');
    assert.deepEqual(db.entries(), { [ID]: 'b', [TOKEN]: 'two' });
  });

  test('concurrent first launches share one guest request and never publish partial credentials', async () => {
    const db = memory();
    const calls: string[] = [];
    const pending = pendingResponse();
    const session = new ProfileSession(async (url) => { calls.push(url); return pending.promise; }, () => db);
    const first = session.run(load);
    assert.equal(first, session.run(load));
    await assert.rejects(session.run(reset), issue('busy'));
    assert.deepEqual(db.entries(), {});
    pending.release(response('a', 't'));
    assert.equal((await first).operation, 'created');
    assert.deepEqual(calls, ['/api/auth/guest']);
    assert.deepEqual(db.entries(), { [ID]: 'a', [TOKEN]: 't' });
  });

  test('two tabs with a shared lock recheck storage before creating a guest', async () => {
    const db = memory();
    const calls: string[] = [];
    let queue = Promise.resolve();
    const locks = {
      request: (_name: string, _options: object, fn: () => Promise<unknown>) => {
        const pending = queue.then(fn);
        queue = pending.then(() => {});
        return pending;
      },
    } as unknown as LockManager;
    const tab = () => new ProfileSession(async (url) => {
      calls.push(url);
      return response('a', url === '/api/auth/guest' ? 't' : undefined);
    }, () => db, locks);
    const results = await Promise.all([tab().run(load), tab().run(load)]);
    assert.deepEqual(results.map(r => r.operation), ['created', 'loaded']);
    assert.deepEqual(calls, ['/api/auth/guest', '/api/profile/a']);
  });

  test('an existing ID can bootstrap an older profile once without losing the issued token', async () => {
    const db = memory('a');
    const calls: string[] = [];
    const session = new ProfileSession(async url => {
      calls.push(url);
      return response('a', calls.length === 1 ? 't' : undefined);
    }, () => db);
    await session.run(load);
    await session.run(load);
    assert.deepEqual(calls, ['/api/profile/a', '/api/profile/a']);
    assert.deepEqual(db.entries(), { [ID]: 'a', [TOKEN]: 't' });
  });

  test('read failures, malformed HTTP 200 and mismatched IDs never authorize replacement', async () => {
    const db = memory('a', 't');
    const cases: [() => Response, SessionIssue][] = [
      [() => Response.json({}, { status: 503 }), 'unavailable'],
      [() => Response.json({}, { status: 401 }), 'unauthorized'],
      [() => Response.json({}, { status: 404 }), 'missing'],
      [() => { throw new Error('offline'); }, 'unavailable'],
      [() => new Response('broken'), 'invalid'],
      [() => Response.json({ profile: { id: 'a' } }), 'invalid'],
      [() => response('b', 'other'), 'invalid'],
    ];
    let reply = () => response('a');
    const calls: string[] = [];
    const session = new ProfileSession(async url => { calls.push(url); return reply(); }, () => db);
    for (const [broken, expected] of cases) {
      reply = broken;
      await assert.rejects(session.run(load), issue(expected));
      assert.deepEqual(db.entries(), { [ID]: 'a', [TOKEN]: 't' });
    }
    reply = () => response('a');
    assert.equal((await session.run(load)).operation, 'loaded');
    assert.deepEqual(calls, Array(cases.length + 1).fill('/api/profile/a'));
  });

  test('blocked storage or a token without an ID cannot start a guest request', async () => {
    let requests = 0;
    const request = async () => { requests++; return response('a', 't'); };
    const blocked = () => { throw new Error('blocked'); };
    const db = memory();
    db.setItem = blocked;
    await assert.rejects(new ProfileSession(request, blocked).run(load), issue('storage'));
    await assert.rejects(new ProfileSession(request, () => db).run(load), issue('storage'));
    await assert.rejects(new ProfileSession(request, () => memory(undefined, 't')).run(load), issue('invalid'));
    assert.equal(requests, 0);
  });

  test('failed creation, missing token and second-key write failure preserve the original binding', async () => {
    const db = memory('a', 't');
    const write = db.setItem;
    db.setItem = (key, value) => {
      if (key === ID) throw new Error('storage full');
      write(key, value);
    };
    const failures: [Response, SessionIssue][] = [
      [Response.json({}, { status: 503 }), 'creation'],
      [response('b'), 'invalid'],
      [response('b', 'second'), 'storage'],
    ];
    for (const [result, expected] of failures) {
      const session = new ProfileSession(async () => result, () => db);
      await assert.rejects(session.run(reset), issue(expected));
      assert.deepEqual(db.entries(), { [ID]: 'a', [TOKEN]: 't' });
    }
  });

  test('a late guest response cannot replace the profile activated by another tab', async () => {
    const db = memory('a', 't');
    const pending = pendingResponse();
    const session = new ProfileSession(() => pending.promise, () => db);
    const result = session.run(reset);
    db.setItem(ID, 'peer');
    db.setItem(TOKEN, 'other');
    assert.equal(session.identityChanged(), true);
    pending.release(response('b', 'second'));
    await assert.rejects(result, issue('changed'));
    assert.deepEqual(db.entries(), { [ID]: 'peer', [TOKEN]: 'other' });
  });

  test('timeout releases a stalled request and its late answer cannot undo a successful retry', async () => {
    const db = memory('a', 't');
    const pending = pendingResponse();
    let calls = 0;
    const session = new ProfileSession(async () => ++calls === 1 ? pending.promise : response('a'), () => db, undefined, 20);
    await assert.rejects(session.run(load), issue('timeout'));
    assert.equal((await session.run(load)).operation, 'loaded');
    pending.release(response('a', 'late'));
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(db.entries(), { [ID]: 'a', [TOKEN]: 't' });
  });

  test('unmounted file recovery is cancelled, including a delayed server response', async () => {
    const db = memory('a', 't');
    const pending = pendingResponse();
    const owner = new AbortController();
    const session = new ProfileSession(() => pending.promise, () => db);
    const result = session.run({ kind: 'file', payload: {}, sourceId: 'b' }, owner.signal);
    owner.abort();
    await assert.rejects(result, issue('cancelled'));
    pending.release(response('b', 'second'));
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(db.entries(), { [ID]: 'a', [TOKEN]: 't' });
  });

  test('server decides the imported identity, transfer must match the preview', async () => {
    const db = memory('a', 't');
    const session = new ProfileSession(async () => response('b', 'second'), () => db);
    const transfer = { kind: 'transfer', code: 'dummy', sourceId: 'a' } as const;
    await assert.rejects(session.run(transfer), issue('invalid'));
    assert.deepEqual(db.entries(), { [ID]: 'a', [TOKEN]: 't' });
    const restore = { kind: 'file', payload: {}, sourceId: 'a' } as const;
    assert.equal((await session.run(restore)).operation, 'copied');
    assert.deepEqual(db.entries(), { [ID]: 'b', [TOKEN]: 'second' });
    assert.equal((await session.run({ ...restore, sourceId: 'b' })).operation, 'restored');
    assert.equal((await session.run({ ...transfer, sourceId: 'b' })).operation, 'transferred');
  });

  test('a small or read-only quota blocks any one-shot request but not an authenticated read', async () => {
    const actions = [load, reset, { kind: 'file', sourceId: 'b', payload: {} },
      { kind: 'transfer', sourceId: 'b', code: 'dummy' }] as const;
    const calls: string[] = [];
    const request = async (url: string) => { calls.push(url); return response('a', 't'); };
    for (const action of actions) {
      const db = action === load ? memory('a') : memory('a', 't');
      const before = db.entries();
      let checkedSize = 0;
      const write = db.setItem;
      db.setItem = (key, value) => {
        checkedSize = value.length;
        if (value.length >= 48) throw new DOMException('Full', 'QuotaExceededError');
        write(key, value);
      };
      await assert.rejects(new ProfileSession(request, () => db).run(action), issue('storage'));
      assert(checkedSize >= 48);
      assert.deepEqual(db.entries(), before);
    }
    assert.deepEqual(calls, []);
    const db = memory('a', 't');
    db.setItem = () => { throw new Error('read only'); };
    assert.equal((await new ProfileSession(request, () => db).run(load)).operation, 'loaded');
    assert.deepEqual(calls, ['/api/profile/a']);
  });

  test('a token issued before storage fails remains retryable without a second GET or guest creation', async () => {
    for (const legacy of [true, false]) {
      const db = legacy ? memory('a') : memory();
      const token = 'x'.repeat(48);
      const calls: string[] = [];
      const write = db.setItem;
      const session = new ProfileSession(async (url, init) => {
        calls.push((init.method || 'GET') + ' ' + url);
        if (calls.length > 1) return Response.json({}, { status: 401 });
        db.setItem = () => { throw new Error('temporarily unavailable'); };
        return response('a', token);
      }, () => db);
      for (let i = 0; i < 2; i++) {
        await assert.rejects(session.run(load), err => err instanceof SessionError && err.issue === 'storage' && err.retryWrite);
        assert.deepEqual(db.entries(), legacy ? { [ID]: 'a' } : {});
      }
      db.setItem = write;
      assert.equal((await session.run(load)).operation, legacy ? 'loaded' : 'created');
      assert.deepEqual(db.entries(), { [ID]: 'a', [TOKEN]: token });
      assert.deepEqual(calls, [legacy ? 'GET /api/profile/a' : 'POST /api/auth/guest']);
    }
  });

  test('explicit restore and reset can retry the local write without repeating a server mutation', async () => {
    for (const action of [reset, { kind: 'transfer', sourceId: 'b', code: 'dummy' },
      { kind: 'file', sourceId: 'b', payload: {} }] as const) {
      const db = memory('a', 't');
      const write = db.setItem;
      const calls: string[] = [];
      const owner = action.kind === 'reset' ? undefined : new AbortController().signal;
      const session = new ProfileSession(async (url) => {
        calls.push(url);
        db.setItem = (key, value) => {
          if (key === ID) throw new Error('quota changed');
          write(key, value);
        };
        return response('b', 'second');
      }, () => db);
      await assert.rejects(session.run(action, owner), issue('storage'));
      assert.deepEqual(db.entries(), { [ID]: 'a', [TOKEN]: 't' });
      db.setItem = write;
      assert.equal((await session.run(action, owner)).profile.id, 'b');
      assert.deepEqual(db.entries(), { [ID]: 'b', [TOKEN]: 'second' });
      assert.equal(calls.length, 1);
    }
  });

  test('a queued write cannot rebind a stale profile after a different tab or recovery dialog takes over', async () => {
    const db = memory('a');
    const write = db.setItem;
    let calls = 0;
    const session = new ProfileSession(async () => {
      calls++;
      db.setItem = () => { throw new Error('quota changed'); };
      return response('a', 't');
    }, () => db);
    await assert.rejects(session.run(load), issue('storage'));
    db.setItem = write;
    write(ID, 'peer');
    write(TOKEN, 'peer-session');
    await assert.rejects(session.run(load), issue('changed'));
    assert.deepEqual(db.entries(), { [ID]: 'peer', [TOKEN]: 'peer-session' });
    assert.equal(calls, 1);

    const transfer = { kind: 'transfer', sourceId: 'b', code: 'dummy' } as const;
    const owner = new AbortController();
    const secondSession = new ProfileSession(async () => {
      if (++calls === 3) return Response.json({}, { status: 404 });
      db.setItem = () => { throw new Error('quota changed'); };
      return response('b', 'second');
    }, () => db);
    await assert.rejects(secondSession.run(transfer, owner.signal), issue('storage'));
    owner.abort();
    db.setItem = write;
    await assert.rejects(secondSession.run(transfer, new AbortController().signal), issue('unavailable'));
    assert.deepEqual(db.entries(), { [ID]: 'peer', [TOKEN]: 'peer-session' });
    assert.equal(calls, 3);
  });

  test('starter rendering accepts legacy lists and complete PC records, rejecting malformed shape before binding', async () => {
    const db = memory('a', 't');
    const { profile } = await response('a').json();
    const mon = { speciesId: 'mudkip', ivs: { hp: 0, atk: 1, def: 2, spa: 3, spd: 4, spe: 5 } };
    const check = (extra: object) => new ProfileSession(async () => Response.json({
      profile: { ...profile, ...extra }, authToken: 'unexpected',
    }), () => db).run(load);
    for (const extra of [
      { safariMons: [null] }, { safariMons: [{ speciesId: 'mudkip' }] },
      { safariMons: [{ ...mon, ivs: { hp: 0 } }] }, { safariMons: [{ ...mon, speciesId: {} }] },
      { safariSpeciesIds: [null] }, { shinySafariSpeciesIds: {} }, { clearedGenerations: {} },
      { uniqueLabOffers: [null] }, { hubUpgrades: {} },
    ]) {
      await assert.rejects(check(extra), issue('invalid'));
      assert.deepEqual(db.entries(), { [ID]: 'a', [TOKEN]: 't' });
    }
    assert.equal((await check({ safariSpeciesIds: ['mudkip'] })).operation, 'loaded');
    assert.equal((await check({ safariMons: [mon], shinySafariSpeciesIds: [] })).profile.safariMons?.[0].ivs.hp, 0);
  });
});

describe('B01 issued profiles waiting for local storage', () => {
  const transfer = { kind: 'transfer', sourceId: 'other', code: 'dummy' } as const;
  const file = { kind: 'file', sourceId: 'other', payload: {} } as const;
  const origins = ['legacy', 'first', 'reset'] as const;
  type Origin = typeof origins[number];
  const writeFailure = (error: unknown) => error instanceof SessionError &&
    error.issue === 'storage' && error.retryWrite;

  async function pending(origin: Origin, locks?: LockManager) {
    const db = origin === 'legacy' ? memory('initial') : origin === 'first' ? memory() : memory('bound', 'known');
    const storage = { blocked: true, readonly: false, unreadable: false };
    const before = db.entries();
    const set = db.setItem;
    db.setItem = (key, value) => {
      if (storage.readonly || (storage.blocked && key === TOKEN)) throw new Error('temporary quota');
      set(key, value);
    };
    const calls: string[] = [];
    const first = origin === 'reset' ? reset : load;
    const server = { send: (): Response | Promise<Response> => response('initial', 'issued') };
    const session = new ProfileSession(async url => {
      calls.push(url);
      const reply = await server.send();
      reply.headers.set('x-action-revision', String(calls.length).repeat(32));
      return reply;
    }, () => {
      if (storage.unreadable) throw new Error('unreadable');
      return db;
    }, locks, 40);
    await assert.rejects(session.run(first), writeFailure);
    assert.deepEqual(db.entries(), before);
    assert.equal(session.loadAwaitingWrite, origin === 'legacy' ? 'loaded' : origin === 'first' ? 'created' : undefined);
    assert.equal(session.resetAwaitingWrite, origin === 'reset');
    return { db, storage, set, server, session, first, calls, before };
  }

  for (const origin of origins) {
    test(origin + ': a failed switch or cancelled recovery keeps the first result', async () => {
      for (const action of [reset, transfer, file]) {
        if (origin === 'reset' && action === reset) continue;
        for (const failure of ['unreadable', 'quota', 'offline', '503', 'invalid', 'after']) {
          if (failure === 'after' && action === reset) continue;
          const { session, server, storage, calls, db, before, first } = await pending(origin);
          const review = session.reviewReset(origin === 'reset');
          const owner = action === reset ? undefined : new AbortController();
          storage.unreadable = failure === 'unreadable';
          storage.readonly = failure === 'quota';
          server.send = () => {
            if (failure === 'offline') throw new Error('offline');
            if (failure === '503') return Response.json({}, { status: 503 });
            return response('other', failure === 'after' ? 'accepted' : undefined);
          };
          await assert.rejects(session.run(action, owner?.signal), (e: unknown) =>
            e instanceof SessionError && e.retryWrite === (failure === 'after'));
          owner?.abort();
          storage.unreadable = storage.readonly = storage.blocked = false;
          assert(!review(), 'a stale review cannot revive after an attempted switch');
          assert(session.reviewReset(origin === 'reset')());
          assert.deepEqual(db.entries(), before);
          const expected = ['unreadable', 'quota'].includes(failure) ? 1 : 2;
          assert.equal(calls.length, expected);
          const saved = await session.run(first);
          assert.equal(saved.actionRevision, '1'.repeat(32));
          assert.equal(calls.length, expected);
          assert.deepEqual(db.entries(), { [ID]: 'initial', [TOKEN]: 'issued' });
        }
      }
    });
  }

  for (const origin of ['legacy', 'first'] as const) {
    for (const choice of [load, reset]) {
      test(origin + ': two issued profiles, save only ' + choice.kind, async () => {
        const { session, storage, server, db, calls, before } = await pending(origin);
        server.send = () => response('manual', 'second');
        await assert.rejects(session.run(reset), writeFailure);
        const review = session.reviewReset(true);
        assert(review());
        const owner = new AbortController();
        server.send = () => response('other', 'third');
        await assert.rejects(session.run(transfer, owner.signal), writeFailure);
        assert(session.restoreAwaitingWrite);
        await assert.rejects(session.run(load), issue('busy'));
        assert(!session.reviewReset(true)());
        owner.abort();
        assert(!session.restoreAwaitingWrite);
        assert(!review());
        assert(!session.reviewReset(false)());
        assert(session.reviewReset(true)());
        assert.equal(session.loadAwaitingWrite, origin === 'legacy' ? 'loaded' : 'created');
        await assert.rejects(session.run(choice), writeFailure);
        assert.deepEqual(db.entries(), before);
        storage.blocked = false;
        const saved = await session.run(choice);
        const original = choice === load;
        assert.equal(saved.actionRevision, (original ? '1' : '2').repeat(32));
        assert.equal(saved.profile.id, original ? 'initial' : 'manual');
        assert.equal(db.getItem(ID), saved.profile.id);
        assert.equal(db.getItem(TOKEN), original ? 'issued' : 'second');
        assert.equal(session.loadAwaitingWrite, undefined);
        assert(!session.resetAwaitingWrite);
        assert(!session.reviewReset(true)());
        assert.equal(calls.length, 3);
      });
    }
  }

  test('only the current recovery dialog can retry, once, without redeeming again', async () => {
    for (const action of [file, transfer]) {
      const { session, server, storage, calls, db } = await pending('reset');
      const old = new AbortController();
      const current = new AbortController();
      server.send = () => response('other', 'previous');
      await assert.rejects(session.run(action, old.signal), writeFailure);
      server.send = () => response('other', 'current');
      await assert.rejects(session.run(action, current.signal), writeFailure);
      await assert.rejects(session.run(action, old.signal), issue('cancelled'));
      old.abort();
      await assert.rejects(session.run(action, old.signal), issue('cancelled'));
      assert(session.restoreAwaitingWrite);
      assert(session.resetAwaitingWrite);
      storage.blocked = false;
      const saved = await session.run(action, current.signal);
      assert.equal(saved.actionRevision, '3'.repeat(32));
      assert.equal(db.getItem(TOKEN), 'current');
      assert(!session.restoreAwaitingWrite);
      assert(!session.resetAwaitingWrite);
      await assert.rejects(session.run(action, current.signal), issue('cancelled'));
      assert.equal(calls.length, 3);
    }
  });

  test('another source or kind invalidates the old recovery without replaying the input', async () => {
    for (const other of [file, { ...transfer, sourceId: 'different' }]) {
      const { session, server, storage, db, calls } = await pending('legacy');
      const owner = new AbortController();
      server.send = () => response('other', 'accepted');
      await assert.rejects(session.run(transfer, owner.signal), writeFailure);
      storage.blocked = false;
      await assert.rejects(session.run(other, owner.signal), issue('cancelled'));
      await assert.rejects(session.run(transfer, owner.signal), issue('cancelled'));
      await session.run(load);
      assert.equal(db.getItem(TOKEN), 'issued');
      assert.equal(calls.length, 2);
    }
  });

  test('confirmed recovery with the same ID retires all earlier choices', async () => {
    for (const changed of [false, true]) {
      const { session, server, storage, calls, db } = await pending('legacy');
      server.send = () => response('manual', 'second');
      await assert.rejects(session.run(reset), writeFailure);
      const before = session.reviewReset(true);
      const owner = new AbortController();
      const auth = changed ? 'different' : 'issued';
      server.send = () => response('initial', auth);
      const recover = { ...transfer, sourceId: 'initial' };
      await assert.rejects(session.run(recover, owner.signal), writeFailure);
      assert.equal(session.loadAwaitingWrite, changed ? undefined : 'loaded');
      assert(session.resetAwaitingWrite);
      storage.blocked = false;
      const recovered = await session.run(recover, owner.signal);
      assert.equal(recovered.operation, 'transferred');
      assert.equal(recovered.actionRevision, '3'.repeat(32));
      assert(!before());
      assert.equal(session.loadAwaitingWrite, undefined);
      assert(!session.resetAwaitingWrite);
      assert.equal(db.getItem(TOKEN), auth);
      assert.equal(calls.length, 3);
    }
  });

  test('credential replacement and peer switches while waiting for the lock prevent a stale write', async () => {
    for (const origin of ['legacy', 'first'] as const) {
      let pause = false;
      const gate = pendingResponse();
      const locks = {
        request: async (_name: string, _options: object, work: () => Promise<unknown>) => {
          if (pause) await gate.promise;
          return work();
        },
      } as unknown as LockManager;
      const { session, set, calls, storage, db } = await pending(origin, locks);
      storage.blocked = false;
      pause = true;
      const result = session.run(load);
      set(ID, origin === 'first' ? 'peer' : 'initial');
      set(TOKEN, 'peer-binding');
      assert(session.identityChanged());
      const chosen = db.entries();
      gate.release(Response.json({}));
      await assert.rejects(result, issue('changed'));
      assert.deepEqual(db.entries(), chosen);
      assert.equal(session.loadAwaitingWrite, undefined);
      assert.equal(calls.length, 1);
    }
  });

  test('an intervening credential change must not roll back another tab\'s ID', async () => {
    const { db, session, set, storage } = await pending('reset');
    storage.blocked = false;
    db.setItem = (key, value) => {
      set(key, value);
      if (key === ID) set(TOKEN, 'other-owner');
    };
    await assert.rejects(session.run(reset), issue('changed'));
    assert.deepEqual(db.entries(), { [ID]: 'initial', [TOKEN]: 'other-owner' });
    assert(!session.resetAwaitingWrite);
  });

  test('a delayed or refused recovery cannot erase or overwrite the initial identity', async () => {
    for (const timeout of [false, true]) {
      const { session, server, storage, db, calls } = await pending('first');
      const late = pendingResponse();
      server.send = () => timeout ? late.promise : Response.json({}, { status: 401 });
      storage.blocked = false;
      await assert.rejects(session.run(transfer, new AbortController().signal), issue(timeout ? 'timeout' : 'unavailable'));
      await session.run(load);
      late.release(response('other', 'late'));
      await new Promise(resolve => setImmediate(resolve));
      assert.deepEqual(db.entries(), { [ID]: 'initial', [TOKEN]: 'issued' });
      assert.equal(calls.length, 2);
    }
  });
});
