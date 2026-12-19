// B02 test-only local network controls. Respond to precisely one UI action.
// Never store a URL, request body, cookie, profile, or original reply.
import assert from 'node:assert/strict';
import { expectedProtocol, isObservedAction, matchesApi, receiptProof, urlFor, writesSince } from './observation.mjs';
import { expectCheck, expectsCheck, recoveryNotice, verifyProgress } from './run-recovery-check.mjs';
import { assertReceipt, button, check, reload, nextFrame, snapshot, stored } from './run-recovery-state.mjs';

export const reread = s => button(s.page, '重新读取进度');
export const complete = 'complete-node';
export const submitScore = 'catching-contest-submit';
const settings = { maxRedirects: 0, maxRetries: 0 };

export async function sibling(s, label) {
  const page = await s.context.newPage();
  const other = { ...s, page, shot: text => s.shot(text, page) };
  const data = await reload(other, label, () => page.goto(s.origin, { waitUntil: 'domcontentloaded' }));
  assert.equal(data.run.profileId, s.visitor);
  return { other, data };
}

// Malformation applies to a copy delivered to the page only. Lost replies and
// duplicate requests use the actual upstream; synthetic refusals never reach it.
export async function intercept(s, endpoint, label, invoke, options) {
  const { refusal, corrupt, lose, replay } = options;
  assert.equal([refusal, corrupt, lose, replay].filter(Boolean).length, 1);
  assert.equal(new URL(s.origin).hostname, '127.0.0.1');
  const read = endpoint === 'current';
  const action = 'runs/' + endpoint;
  const protocol = expectedProtocol(s.page, action);
  const protectedWrite = protocol === 'once';
  const pattern = urlFor(s, action, protocol);
  const matches = req => matchesApi(req, s, action, protocol);
  const offset = s.result.apiRequests.length;
  let hits = 0;
  const audit = { endpoint, protocol, forwarded: 0, replays: 0, mode: refusal ? 'refusal' : corrupt ? 'corrupt' : lose ? 'lost' : 'replay' };
  let body, failure;
  const handler = async route => {
    try {
      assert(matches(route.request()), 'Unexpected origin, user, method or endpoint');
      assert.equal(++hits, 1, 'Unexpected automatic retry');
      audit.started = s.at();
      if (refusal) {
        // An unsigned 4xx is ambiguous for a protected write. Legacy and
        // read-only paths retain their original treatment.
        if (protectedWrite) expectCheck(s, route.request(), 'CANCELLED');
        audit.status = refusal.status;
        return await route.fulfill({ status: refusal.status, json: { error: refusal.error } });
      }
      audit.forwarded++;
      const initial = await route.fetch(settings);
      audit.status = initial.status();
      assert.equal(audit.status, 200, 'First upstream request failed');
      body = await initial.json();
      audit.received = s.at();
      if (protectedWrite) {
        receiptProof(route.request(), initial, body, 'APPLIED');
        audit.applied = 1;
        if (lose || (corrupt && options.recover !== false)) expectCheck(s, route.request(), 'APPLIED');
      }
      if (lose) return await route.abort('failed');
      if (corrupt) {
        const json = structuredClone(body);
        corrupt(json);
        assert(JSON.stringify(json) !== JSON.stringify(body), 'Response mutation had no effect');
        return await route.fulfill({ response: initial, json });
      }
      const once = replay.capture(s, label + '-first', body);
      audit.replays++;
      const second = await route.fetch(settings);
      audit.replayStatus = second.status();
      const twice = replay.capture(s, label + '-again', second.ok() ? await second.json() : undefined);
      audit.duplicateDelta = { money: twice.money - once.money, rooms: twice.rooms - once.rooms,
        won: twice.won - once.won, ashes: twice.ashes - once.ashes, fainted: twice.fainted - once.fainted,
        safari: twice.hub.safariCount - once.hub.safariCount, supplies: twice.hub.supplies - once.hub.supplies };
      check(s, label + '-replay', { ...audit });
      if (protectedWrite) {
        const proof = receiptProof(route.request(), second, await second.json(), 'ACTION_REPLAY');
        assert(proof.current === initial.headers()['x-action-revision'], 'Replay advanced revision');
        audit.receipt = assertReceipt(s, proof.key, action, 'APPLIED', proof.current);
        audit.legacyStatus = replay.status;
        audit.replayCode = 'ACTION_REPLAY';
        assert.equal(second.status(), 409);
      } else assert.equal(second.status(), replay.status);
      assert.deepEqual(twice, once, 'Duplicate changed saved game');
      await route.fulfill({ response: initial });
    } catch (err) {
      failure = err;
      await route.abort('failed').catch(() => {});
    }
  };
  const requests = [];
  const count = r => { if (matches(r)) requests.push(s.at()); };
  s.page.on('request', count);
  await s.page.route(pattern, handler);
  try {
    const [request] = await Promise.all([s.page.waitForRequest(matches), invoke()]);
    const response = await request.response();
    if (failure) throw failure;
    assert.equal(hits, 1);
    if (lose) assert(!response, 'Reply was delivered unexpectedly');
    else assert.equal(response?.status(), audit.status);
    if (options.after) await options.after();
    await nextFrame(s);
    assert.equal(requests.length, 1, 'UI automatically resubmitted');
    writesSince(s.result, offset, { business: read ? [] : [action],
      legacy: protocol === 'legacy' && isObservedAction({action,method:'POST',protocol:'once'}) ? [action] : [] });
    check(s, label + '-request', { ...audit, attempts: requests.length, delivered: !lose });
    return body;
  } finally {
    await s.page.unroute(pattern, handler);
    s.page.off('request', count);
  }
}

export async function errorScreen(s, label, message) {
  const recheck = reread(s);
  await recheck.waitFor();
  assert(await recheck.isEnabled());
  const protectedWrite = expectsCheck(s);
  const notice = protectedWrite ? await recoveryNotice(s) : message
    ? s.page.getByRole('alert').filter({ hasText: message }).first()
    : s.page.getByRole('heading', { name: '还不能确定进度是否已保存' });
  await notice.waitFor();
  const position = await notice.evaluate(el => {
    const r = el.getBoundingClientRect();
    return { top: Math.round(r.top), bottom: Math.round(r.bottom),
      visible: r.top >= -1 && r.bottom <= innerHeight + 1 && r.left >= -1 && r.right <= innerWidth + 1 };
  });
  await s.shot(label + '-message');
  check(s, label + '-message', { reason: protectedWrite || !message ? 'unknown' : 'business', position });
  assert(position.visible, 'Recovery message clipped or outside the viewport');
  if (!protectedWrite) assert.equal(await button(s.page, /^(?:出发冒险|领取搭档|重试同步战果)/).count(), 0);
  return recheck;
}

export async function recover(s, label) {
  return verifyProgress(s, label + '-read', () => s.tap(reread(s), label + '-recheck'));
}

export async function dropped(s, endpoint, label, control) {
  const old = stored(s);
  const reply = await intercept(s, endpoint, label, () => s.tap(control, label + '-send'),
    { lose: true, after: () => errorScreen(s, label) });
  const confirmed = snapshot(s, label + '-upstream', reply);
  const restored = await recover(s, label);
  assert.deepEqual(stored(s), confirmed);
  check(s, label + '-confirmed', { originalMoney: old.money, persistedMoney: confirmed.money, noReplay: true });
  return { reply, restored };
}
