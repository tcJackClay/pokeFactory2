// B02 only intercepts the temporary local origin. A dropped reply is taken from
// one real POST by the page. Neither a replay nor a separate request is issued.
import assert from 'node:assert/strict';
import { apiRoute, matchesApi, receiptProof, urlFor } from './observation.mjs';
import { assertBlocked, expectCheck, recoveryNotice, verifyProgress } from './run-recovery-check.mjs';
import { startBattle } from './baseline.mjs';
import { assertCaught, fixedRoute } from './run-recovery-battle.mjs';
import { button, grass, finish, resume, stored, snapshot, check, start, reload, reloadBoth,
  enter, prepareEntry, masterThrow, nextFrame, roundTrip } from './run-recovery-state.mjs';

const readRetry = s => button(s.page, /^(?:重新读取云端存档|同步存档)$/);
const recheck = s => button(s.page, '同步存档');
const startControl = s => button(s.page, /出发冒险|领取搭档/);

function watchWrites(s) {
  const writes = [];
  writes.checks = 0;
  s.page.on('request', req => {
    if (req.method() !== 'POST' || new URL(req.url()).origin !== s.origin) return;
    const route = apiRoute(req.url(), req.method());
    if (route.protocol === 'check') writes.checks++;
    else writes.push({ at: s.at(), action: route.action, protocol: route.protocol });
  });
  return writes;
}

async function currentFault(route, kind, release) {
  if (kind === 'offline') return route.abort('internetdisconnected');
  if (kind === '503') return route.fulfill({ status: 503, json: {} });
  if (kind === 'timeout') {
    await release;
    return route.abort('timedout').catch(() => {}); // Browser may have already cancelled.
  }
  const upstream = await route.fetch({ maxRedirects: 0, maxRetries: 0 });
  assert.equal(upstream.status(), 200);
  if (kind === 'bad-json') return route.fulfill({ response: upstream, contentType: 'application/json', body: '{"run":' });
  if (kind === 'missing-run') return route.fulfill({ response: upstream, json: { selectableNodeIds: [] } });
  const body = await upstream.json();
  if (kind === 'owner') body.run.profileId = 'guest_different_test_record';
  else if (kind === 'status') body.run.status = 'UNKNOWN';
  else if (kind === 'party') body.run.party = [null];
  else if (kind === 'nodes') body.run.nodes = [null];
  else if (kind === 'blocked') body.selectableNodeIds = [];
  else if (kind === 'selectable') body.selectableNodeIds = [null];
  else throw new Error('Unknown read fault');
  await route.fulfill({ response: upstream, json: body });
}

export async function readFailures(s) {
  const initial = await start(s, (run, _profile, node) => fixedRoute(run, node));
  await enter(s, initial, 'read-room');
  await grass(s).waitFor();
  const checkpoint = snapshot(s, 'read-checkpoint');
  const writes = watchWrites(s);
  let last;
  for (const kind of ['503', 'offline', 'missing-run', 'bad-json', 'owner', 'status',
    'party', 'nodes', 'blocked', 'selectable', 'timeout']) {
    const gate = Promise.withResolvers();
    const pattern = urlFor(s, 'runs/current');
    const encounters = [];
    const handler = async route => {
      assert(matchesApi(route.request(), s, 'runs/current'));
      encounters.push(s.at());
      return currentFault(route, kind, gate.promise);
    };
    await s.page.route(pattern, handler);
    try {
      await s.page.reload({ waitUntil: 'domcontentloaded' });
      await readRetry(s).waitFor({ timeout: kind === 'timeout' ? 22000 : 9000 });
      await nextFrame(s);
      assert.equal(encounters.length, 1, 'Unexpected automatic current retry');
      const duration = s.at() - encounters[0];
      if (kind === 'timeout') assert(duration >= 11500 && duration <= 19000);
      assert.equal(await startControl(s).count(), 0, 'Unreadable run exposed a new adventure');
      assert(!await resume(s).isVisible());
      assert.deepEqual(stored(s), checkpoint);
      assert.equal(writes.length, 0);
      const reason = await s.page.locator('main').innerText();
      if (kind === 'timeout') assert.match(reason, /超时/);
      else if (['offline', '503'].includes(kind)) assert.match(reason, /无法读取|检查网络/);
      else assert.match(reason, /无法确认冒险记录|无法读取/);
      await s.shot('error-' + kind);
      check(s, 'error-' + kind, { beganAt: encounters[0], duration, blockedAttempts: encounters.length,
        newRunBlocked: true, writes: 0, unchanged: true });
    } finally {
      gate.resolve();
      await s.page.unroute(pattern, handler);
    }
    last = await reloadBoth(s, 'retry-' + kind, () => s.tap(readRetry(s), 'read-again'));
    await resume(s).waitFor();
    assert.deepEqual(stored(s), checkpoint);
    assert.equal(writes.length, 0);
  }
  await enter(s, last, 'back-after-faults');
  await grass(s).waitFor();
  assert.deepEqual(stored(s), checkpoint);
  assert.deepEqual(writes.map(w => w.action), ['runs/enter-node']);
  assert.equal(writes[0].protocol, 'once');
  assert.equal(writes.checks, 0);
  await s.shot('read-room-back');
  check(s, 'fault-series', { writes, sameRoom: true });
}

async function target(s, data, endpoint) {
  if (endpoint === 'enter-node') return prepareEntry(s, data, 'fault-enter');
  await enter(s, data, 'fault-room');
  await grass(s).waitFor();
  if (endpoint === 'complete-node') return button(s.page, /^离开/);
  assert.equal(endpoint, 'sync-route-step');
  await startBattle(s);
  await masterThrow(s);
  return finish(s);
}

async function verifyBlocked(s, control) {
  await recheck(s).waitFor({ timeout: 20000 });
  await nextFrame(s);
  assert(await recheck(s).isEnabled());
  await recoveryNotice(s);
  await assertBlocked(control);
  await s.shot('unknown');
}

export async function writeFault(s, endpoint, mode) {
  const data = await start(s, (run, _profile, node) => {
    const notes = fixedRoute(run, node);
    if (endpoint === 'sync-route-step') {
      run.bag.balls['master-ball'] = 1;
      notes.push('one Master Ball');
    }
    return notes;
  });
  const control = await target(s, data, endpoint);
  await control.waitFor();
  const old = snapshot(s, 'before-fault');
  const writes = watchWrites(s);
  const action = 'runs/' + endpoint;
  const pattern = urlFor(s, action);
  const hold = Promise.withResolvers();
  const reached = Promise.withResolvers();
  const done = Promise.withResolvers();
  const forwarded = ['lost', 'corrupt'].includes(mode);
  let upstream;
  let hits = 0;
  let dispatchedAt;
  let replyAt;
  let handlerError;
  const handler = async route => {
    if (++hits > 1) return route.abort('failed');
    dispatchedAt = s.at();
    reached.resolve();
    try {
      const req = route.request();
      assert(matchesApi(req, s, action));
      expectCheck(s, req, forwarded ? 'APPLIED' : 'CANCELLED');
      await hold.promise;
      let response;
      if (forwarded) {
        response = await route.fetch({ maxRedirects: 0, maxRetries: 0 });
        assert.equal(response.status(), 200);
        upstream = await response.json();
        receiptProof(req, response, upstream, 'APPLIED');
        replyAt = s.at();
      }
      if (mode === 'corrupt') await route.fulfill({ response, json: { ...upstream, run: null } });
      else if (mode === '503') await route.fulfill({ status: 503, json: {} });
      else await route.abort('failed').catch(error => { if (mode !== 'timeout') throw error; });
    } catch (error) {
      handlerError = error;
      await route.abort('failed').catch(() => {});
    } finally {
      done.resolve();
    }
  };
  await s.page.route(pattern, handler);
  try {
    const requested = s.page.waitForRequest(r => matchesApi(r, s, action));
    await s.tap(control, 'submit-' + endpoint);
    await requested;
    await reached.promise;
    if (endpoint === 'sync-route-step' && mode === 'lost') {
      await roundTrip(s, 'pending', async () => {
        const pending = s.page.getByText(/保存中|正在保存|正在提交|提交中|正在确认|处理中/).first();
        await pending.waitFor();
        return { saving: true };
      });
      assert.equal(hits, 1);
    }
    if (mode === 'timeout') {
      await recheck(s).waitFor({ timeout: 20000 });
      assert(s.at() - dispatchedAt >= 11500);
    }
    hold.resolve();
    await done.promise;
    if (handlerError) throw handlerError;
    await verifyBlocked(s, control);
    assert.equal(hits, 1);
    assert.deepEqual(writes.map(w => w.action), [action]);
    assert.equal(writes.checks, 0);
    const current = snapshot(s, 'unknown', upstream?.run || upstream?.updatedRun ? upstream : undefined);
    if (!forwarded) assert.deepEqual(current, old);
    else if (endpoint === 'enter-node') {
      assert.equal(upstream.node.id, s.nodeId);
      assert.deepEqual(current, { ...old, active: s.nodeId });
    } else if (endpoint === 'sync-route-step') {
      assertCaught(old, current, s.nodeId);
    } else {
      assert.equal(current.active, null);
      assert.equal(current.current, s.nodeId);
      assert.deepEqual(current.completed, [...old.completed, s.nodeId]);
      assert.equal(current.rooms, (old.rooms ?? 0) + 1);
    }
    check(s, 'write-fault', { endpoint, mode, dispatchedAt, replyAt, intercepted: hits,
      confirmedUpstream: forwarded ? 200 : null, writes: [...writes], resultVerifiedInDb: true });
    if (endpoint === 'sync-route-step' && mode === 'offline') {
      const url = urlFor(s, 'runs/current');
      await s.page.route(url, route => route.fulfill({ status: 503, json: {} }), { times: 1 });
      await verifyProgress(s, 'failed-recheck', () => s.tap(recheck(s), 'failed-recheck'), { failCurrent: true });
      await readRetry(s).waitFor();
      await nextFrame(s);
      assert.deepEqual(stored(s), current);
      await s.shot('recheck-unavailable');
      check(s, 'recheck-unavailable', { status: 503, preserved: true });
    }
    const verified = await verifyProgress(s, 'verified', () => s.tap(recheck(s), 'verify-progress'));
    assert.deepEqual(stored(s), current);
    assert.equal(writes.length, 1);
    assert.equal(hits, 1);
    assert.equal(await resume(s).isVisible(), Boolean(current.active));
    if (current.active) s.pendingReentry = verified;
    else {
      assert(verified.selectableNodeIds.length > 0);
      assert.equal(verified.selectableNodeIds.includes(s.nodeId), !forwarded);
    }
  } finally {
    hold.resolve();
    await s.page.unroute(pattern, handler);
  }
  // Any later POST here is the player's deliberate re-entry *after* checking
  // both records, never part of handling the failed save.
  if (s.pendingReentry) {
    const beforeEntry = stored(s);
    await enter(s, s.pendingReentry, 'checked-continue');
    await grass(s).waitFor();
    assert.deepEqual(stored(s), beforeEntry);
    await s.shot('verified-room');
  }
  assert.deepEqual(writes.map(w => w.action), s.pendingReentry ? [action, 'runs/enter-node'] : [action]);
  assert(writes.every(w => w.protocol === 'once'));
  assert.equal(writes.checks, endpoint === 'sync-route-step' && mode === 'offline' ? 2 : 1);
  check(s, 'no-auto-replay', { originalAttempts: hits, deliberateReentry: Boolean(s.pendingReentry),
    checks: writes.checks, forwarded: Number(forwarded), stable: true });
}
