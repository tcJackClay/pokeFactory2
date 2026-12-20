// B02 regressions on B03. Key and revision values never enter result.json.
// Keep an explicit expectation per failed action, never infer it from a toast.
import assert from 'node:assert/strict';
import { tag } from './harness.mjs';
import { apiRoute, assertReviewSequence, confirmReads, matchesApi, pendingReference, receiptProof, responseFor, writesSince } from './observation.mjs';
import { assertReceipt, button, check, nextFrame, reloadBoth, stored } from './run-recovery-state.mjs';

const pending = new WeakMap();
const checkName = 'profile/action-check';
const notices = {
  ACTION_CONFLICT: '无法确认上次结果，请核对已保存进度。',
  APPLIED: '已保存，已恢复最新进度。', CANCELLED: '该操作未生效，可重新操作。',
  REJECTED: '该操作未生效，可重新操作。', STALE: '无法确认上次结果，请核对已保存进度。',
};
const pendingTitle = s => s.page.getByText('存档待同步', { exact: true }).first();
export const expectsCheck = s => pending.has(s.page);
export const recheckButton = s => button(s.page, '同步存档');

export function expectCheck(s, req, outcome, { storedAction, recordedOutcome } = {}) {
  assert(!pending.has(s.page), 'Existing unresolved operation');
  assert(Object.hasOwn(notices,outcome));
  const mismatch = outcome === 'ACTION_CONFLICT';
  assert(mismatch ? storedAction && ['APPLIED','CANCELLED','REJECTED'].includes(recordedOutcome)
    : storedAction === undefined && recordedOutcome === undefined);
  const reference = pendingReference(s,req,storedAction);
  pending.set(s.page,{ reference, outcome, recordedOutcome, offset:s.result.apiRequests.length, attempts:0 });
}

export async function expectStale(s, response) {
  const req = response.request();
  const proof = receiptProof(req, response, await response.json(), 'STALE');
  expectCheck(s, req, 'STALE');
  const action = pending.get(s.page).reference.action;
  const receipt = assertReceipt(s, proof.key, action, null, proof.current);
  check(s, 'stale-before-recovery', { action, code: 'ACTION_STALE', ...receipt });
}

export async function assertBlocked(control) {
  const accessible = await control.evaluateAll(rows => rows.some(el => {
    const r = el.getBoundingClientRect();
    return el.matches(':enabled') && r.width > 0 && r.height > 0 &&
      el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
  }));
  assert(!accessible, 'An action under the pending panel is still reachable');
}

export async function recoveryNotice(s) {
  const recheck = recheckButton(s);
  await recheck.waitFor({ timeout: 20_000 });
  assert(await recheck.isEnabled());
  const title = pendingTitle(s);
  await title.waitFor();
  await s.page.getByText(/未结束.*战斗.*重新开始|未结算.*战斗.*重打/).first().waitFor();
  await assertBlocked(button(s.page, /^(?:出发冒险|领取搭档|重试同步战果)/));
  return title;
}

// A completed write in another tab closes the local gate through a storage
// event. If the old input was already in flight, require the real stale response
// instead. An ordinary 409 from a legacy endpoint remains a separate case.
export async function competingWrite(s, action, control, label) {
  const offset = s.result.apiRequests.length;
  await nextFrame(s);
  const local = await pendingTitle(s).isVisible();
  if (local) await recoveryNotice(s);
  let attempted = false;
  const seen = [];
  const onRequest = req => { if (matchesApi(req,s,action)) seen.push(req); };
  s.page.on('request',onRequest);
  try {
    if (await control.isVisible() && await control.isEnabled()) {
      await s.tap(control,label);
      attempted = true;
    } else await assertBlocked(control);
    await nextFrame(s);
  } finally {
    s.page.off('request',onRequest);
  }
  assert.equal(seen.length,Number(!local),'Local gate and business request disagree');
  writesSince(s.result,offset,{business:local ? [] : [action]});
  if (local) {
    await recoveryNotice(s);
    check(s,label + '-blocked',{action,attempted,local:true,submitted:0,checks:0});
    return {status:null,reason:'LOCAL_REVIEW'};
  }
  const response = await seen[0].response();
  assert(response);
  await expectStale(s,response);
  await recoveryNotice(s);
  check(s,label + '-stale',{action,attempted,local:false,submitted:1,status:409,checks:0});
  return {status:409,reason:'ACTION_STALE'};
}

function reviewSequence(s, withCheck) {
  const events = [];
  const note = (kind,req) => {
    if (matchesApi(req,s,[checkName,'profile','runs/current'])) {
      events.push(kind + ' ' + apiRoute(req.url(),req.method()).action);
    }
  };
  const sent = req => note('request',req);
  const received = res => note('response',res.request());
  s.page.on('request',sent);
  s.page.on('response',received);
  return () => {
    s.page.off('request',sent);
    s.page.off('response',received);
    assertReviewSequence(events,withCheck);
  };
}

// On every manual attempt, correlate the actual lookup with the original
// operation, then require its own two ordered reads. Even a failed second read
// counts as a lookup, never a second business write.
export async function verifyProgress(s, label, invoke, { failCurrent = false } = {}) {
  const entry = pending.get(s.page);
  if (!entry) {
    assert(!failCurrent);
    if (!await pendingTitle(s).isVisible()) return reloadBoth(s, label, invoke);
    // A peer has already finished and removed its marker. This page still
    // requires the player's confirmation, but must not invent an action key.
    await recoveryNotice(s);
    const offset = s.result.apiRequests.length;
    const verifyOrder = reviewSequence(s,false);
    let current;
    try {
      [current] = await Promise.all([
        reloadBoth(s,label,invoke),
        s.page.getByText('已读取最新进度。',{exact:true}).waitFor(),
      ]);
      await recheckButton(s).waitFor({state:'hidden'});
    } finally { verifyOrder(); }
    writesSince(s.result,offset,{business:[]});
    check(s,label + '-peer-review',{checks:0,businessPosts:0,manual:true});
    return current;
  }
  const { reference, outcome, offset, attempts } = entry;
  const { action, key, storedAction } = reference;
  writesSince(s.result, offset, { business: [], checks: attempts });
  const before = stored(s);
  const seen = [];
  const observe = r => {
    if (matchesApi(r.request(), s, [checkName, 'profile', 'runs/current'])) seen.push(r);
  };
  const start = s.result.apiRequests.length;
  const attempted = ++entry.attempts;
  s.page.on('response', observe);
  const verifyOrder = reviewSequence(s,true);
  let current;
  try {
    if (failCurrent) {
      const [failed] = await Promise.all([
        s.page.waitForResponse(responseFor(s, 'runs/current'), { timeout: 40_000 }), invoke(),
      ]);
      assert.equal(failed.status(), 503);
      await recoveryNotice(s);
    } else {
      const notice = s.page.getByText(notices[outcome],{exact:true}).first();
      [current] = await Promise.all([
        reloadBoth(s, label, invoke, 1), notice.waitFor({ timeout: 40_000 }),
      ]);
      await recheckButton(s).waitFor({ state: 'hidden' });
    }
    await nextFrame(s);
  } finally {
    s.page.off('response', observe);
    verifyOrder();
  }
  const rows = s.result.apiRequests.slice(start);
  const relevant = rows.filter(r => [checkName, 'profile', 'runs/current'].includes(r.action));
  assert.deepEqual(relevant.map(r => r.action), [checkName, 'profile', 'runs/current']);
  assert.equal(new Set(relevant.map(r => r.tab)).size, 1);
  assert.deepEqual(seen.map(r => apiRoute(r.url(), r.request().method()).action), [checkName, 'profile', 'runs/current']);
  const [lookup, profile, run] = seen;
  const body = lookup.request().postDataJSON();
  assert.deepEqual(Object.keys(body).sort(), ['action', 'actionId']);
  assert(body.action === (storedAction ?? action) && body.actionId === key, 'Lookup differs from original request');
  const proof = receiptProof(lookup.request(), lookup, await lookup.json(), outcome, reference);
  assert(proof.key === key);
  assert.equal(profile.status(), 200);
  assert(profile.headers()['x-action-revision'] === proof.current, 'Profile revision mismatch');
  assert((await profile.json()).profile.id === s.visitor);
  if (!failCurrent) {
    await confirmReads(proof,profile,run);
    assert.equal(run.status(), 200);
    assert(run.headers()['x-action-revision'] === proof.current, 'Run revision mismatch');
    assert(current.run.profileId === s.visitor);
  }
  const recorded = outcome === 'STALE' ? null : (entry.recordedOutcome ?? outcome);
  const receipt = assertReceipt(s,key,action,recorded,proof.current);
  if (outcome === 'ACTION_CONFLICT') assert.equal(proof.history,'unknown');
  assert.deepEqual(stored(s), before, 'Progress lookup changed business state');
  writesSince(s.result, offset, { business: [], checks: attempted });
  check(s, label + '-lookup', { action, key: tag(key), outcome, receipt, attempts: attempted,
    ...(proof.history ? { history:proof.history, recovered:!failCurrent } : {}),
    delivered: !failCurrent, reads: [profile.status(), run.status()], businessPosts: 0 });
  if (!failCurrent) pending.delete(s.page);
  return current;
}
