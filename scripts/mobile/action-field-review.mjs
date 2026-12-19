// Exercise B03 review with the original field browser, not a mocked ledger.
import assert from 'node:assert/strict';
import { tag } from './harness.mjs';
import { matchesApi, pendingReference, writesSince } from './observation.mjs';
import { button, nextFrame } from './run-recovery-state.mjs';
import { ledger, receipt } from './action-state.mjs';
import { assertVisitor, perform } from './action-control.mjs';
import { recover, sessionGuard } from './action-mislabeled.mjs';
import { watchAction } from './action-network.mjs';
import { screen } from './action-economy.mjs';
import { actualPoint, fieldButtons, fieldTap, freeContact, lawn } from './action-field-point.mjs';
import { confirmFieldReady, prepareMaster, masterSpec, throwName } from './action-field-fixture.mjs';
import { afterConfirmation, startFieldTrace } from './action-field-watch.mjs';

const wrongAction = 'profile/safari/buy-item';
async function captureReview(s, trace) {
  await trace.wait('manual-decision', f => f.review && !f.phase);
  await nextFrame(s);
  const evidence = await trace.stop();
  const frames = evidence.frames.map(([at, i]) => ({ ...evidence.states[i], at }));
  const pressed = evidence.events.filter(e => e.type === 'touchstart');
  assert.equal(pressed.length, 1);
  assert.equal(pressed[0].target, 'field');
  assert(pressed[0].trusted && pressed[0].actors[0].distance <= 46);
  const start = evidence.states[pressed[0].state];
  assert(start.feedback === 'aim' && !start.pc && start.readable);
  const { timeline, firstPaint } = afterConfirmation(evidence);
  for (const f of timeline) {
    assert(!f.feedback, 'Previous confirmation or premature result before review');
    if (f.field) assert(f.top?.disabled, 'Refresh remained available before manual review');
  }
  const pending = frames.filter(f => f.review);
  assert(pending.length >= 2);
  for (const f of frames.filter(f => f.at >= pressed[0].at)) {
    assert(!f.overlay && !f.adventure && !f.refresh && !f.pc);
    assert(!['caught', 'miss', 'fled', 'broke_free'].includes(f.feedback));
    if (f.review || f.phase) assert(!f.feedback);
    if (f.review) assert(!f.phase);
  }
  const writes = s.result.apiRequests.slice(s.fieldOffset).filter(r => r.method === 'POST');
  assert.deepEqual(writes.map(x => x.action), [throwName]);
  const info = s.result.manualReview = { firstPaint, frameCount: frames.length, reviewFrames: pending.length,
    beforeDecision: s.at(), noAutomaticCheck: true, noMisleadingFeedback: true };
  await button(s.page, '重新读取进度').and(s.page.locator(':enabled')).waitFor();
  await s.page.getByText(/结果待核对/).first().waitFor();
  info.decisionVisible = true;
  s.save();
}

// The single exception is a deliberate, local, wrong action name on an
// existing marker. Keep the original key and signed owner entirely in memory.
async function conflict(s, spec, trace) {
  const { page, result } = s;
  const guard = await sessionGuard(s, throwName, wrongAction);
  result.conflict = { original: throwName, mislabeled: wrongAction, guard: [] };
  try {
    await guard.verify('start', 'empty');
    const watch = await watchAction(s, spec, 'lost');
    let failed;
    try {
      const point = await actualPoint(s);
      [failed] = await Promise.all([
        page.waitForEvent('requestfailed', { predicate: req => matchesApi(req, s, throwName, 'once') }),
        fieldTap(s, point, 'confirm-loss-before-conflict', watch.t),
        watch.started(),
      ]);
      assert.equal(await failed.response(), null);
      await watch.pending(true);
      await captureReview(s, trace);
      await s.shot('pending-before-marker-change');
    } finally { await watch.close(); }
    const t = watch.t;
    assert.equal(t.counts.lostBusinessReplies, 1);
    assert.equal(t.posts[0].http, 200);
    assert.equal(t.posts[0].receipt.outcome, 'APPLIED');
    const key = failed.headers()['x-action-id'];
    assert.equal(tag(key), t.posts[0].key);
    const saved = t.posts[0].receipt;
    assert.deepEqual(receipt(s, key, throwName), saved);
    await guard.verify('change-only-the-name', 'mutate', key, failed);
    const ref = pendingReference(s, failed, wrongAction);
    await recover(s, guard, ref, t.committed, saved, throwName, wrongAction);
    assert.equal(result.conflict.lookup.http, 409);
    assert.equal(result.conflict.lookup.history, 'unknown');
    assert.deepEqual(ledger(s), t.committed);
    assert.deepEqual(receipt(s, key, throwName), saved);
  } finally { await guard.dispose(); }
}

export async function fieldReview(s, mode) {
  const wrong = mode === 'conflict';
  await prepareMaster(s, { completed: wrong });
  const spec = { ...masterSpec(s), point: () => actualPoint(s) };
  const trace = await startFieldTrace(s);
  const before = ledger(s), shot = s.shot;
  try {
    if (wrong) await conflict(s, spec, trace);
    else {
      // The original recovery helper does all network, identity and receipt
      // assertions. Take the field trace before a reload destroys this page.
      s.shot = async (label, ...rest) => {
        if (label === 'pending-decision') await captureReview(s, trace);
        return shot(label, ...rest);
      };
      await perform(s, spec, mode, 'throw');
    }
  } finally {
    s.shot = shot;
    await trace.stop();
  }
  const t = s.result.actions[0], after = ledger(s);
  const delivered = mode !== 'unforwarded';
  assert.equal(t.counts.applied, Number(delivered));
  assert.equal(t.counts.forwarded, Number(delivered));
  assert.equal(t.counts.businessPosts, 1);
  assert.equal(t.counts.intentionallyReplayed, 0);
  assert.equal(after.profile.money, before.profile.money);
  assert.equal(after.profile.safariBag.master, before.profile.safariBag.master - Number(delivered));
  assert.equal(after.profile.pc.length, before.profile.pc.length + Number(delivered));
  assert.equal(after.profile.wild.length, delivered ? 0 : 1);
  assert.deepEqual(after.run, before.run);
  const checks = mode === 'lost-read' ? 2 : 1;
  writesSince(s.result, s.fieldOffset, { business: [throwName], checks });
  assert.equal(s.result.pairs.at(-1).checks, 1);
  const posted = s.result.apiRequests.slice(s.fieldOffset).filter(r =>
    r.method === 'POST' || ['profile', 'runs/current'].includes(r.action));
  const names = posted.map(r => r.action);
  assert.equal(names[0], throwName);
  assert.deepEqual(names.slice(-3), ['profile/action-check', 'profile', 'runs/current']);
  if (!wrong) {
    assert.equal(t.manualChecks, checks);
    assert(t.posts.slice(1).every(x => x.protocol === 'check' && x.http === 200 &&
      x.outcome === (delivered ? 'APPLIED' : 'CANCELLED')));
  }
  await screen(s, '原野', 'inspect-recovered-field');
  await lawn(s).waitFor();
  const controls = fieldButtons(s);
  await nextFrame(s);
  await confirmFieldReady(s, after.profile, !delivered);
  assert.equal(await controls.adventure.isVisible(), delivered);
  assert(!await controls.pc.isVisible() && !await controls.refresh.isVisible());
  assert(!await lawn(s).getByText(/再点一次|已收录入电脑/).isVisible());
  await s.shot('recovered-on-field');
  if (!delivered) {
    assert.deepEqual(after, before);
    await s.tap(button(s.page, /大师球/), 'select-after-cancellation');
    await freeContact(s, 'new-aim-after-cancellation', {}, 'aim');
    await perform(s, { ...spec, done: () => lawn(s).getByText(/已收录入电脑/).waitFor() },
      'single', 'new-explicit-throw');
    assert.notEqual(s.result.actions[1].posts[0].key, t.posts[0].key);
    assert.equal(ledger(s).profile.safariBag.master, before.profile.safariBag.master - 1);
  }
  await assertVisitor(s);
  Object.assign(s.result.manualReview, { checks, order: names, delivered,
    verifiedRevision: s.result.pairs.at(-1).revision, independentLaterThrow: !delivered });
  s.save();
}
