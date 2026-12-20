// V0, V2 and the common V3–7 sequence. Every check is a real tap. Do not
// turn a failed re-read into a silent replay of the original operation.
import assert from 'node:assert/strict';
import { tag } from './harness.mjs';
import { adventureView, ledger } from './action-state.mjs';
import { blockedRead, expectedLedger, ordinary, readProjection, timeoutModes, unknown, watchAction } from './action-network.mjs';
import { requestLimit, revisionTag } from './action-protocol.mjs';
import { button, nextFrame } from './run-recovery-state.mjs';

const recheck = s => button(s.page, '同步存档');
const expired = s => s.page.getByText('身份凭证已失效', { exact: true });
const getAction = (s, name) => reply => reply.request().method() === 'GET' &&
  reply.url() === (s.base ?? s.origin) + '/api/' + name + '/' + encodeURIComponent(s.visitor);
const faults = new Set(['lost-check', 'lost-read', 'different-reads', 'different-check', 'auth-check', ...timeoutModes]);
const pairGate = ['lost-read', 'different-reads'];

export async function assertVisitor(s) {
  const actual = await s.page.evaluate(() => localStorage.getItem('rogue_profile_id'));
  assert(actual && tag(actual) === s.result.guest);
  assert.equal(s.result.api.filter(r => r.action === 'auth/guest').length, 1);
}

// Read the page's two own GETs. No helper API request can make a stale screen
// look up-to-date. This also verifies the no-run case after abandonment.
export async function readPair(s, label, action, target = ledger(s)) {
  const { page } = s;
  const start = s.result.api.length;
  const [profile, current] = await Promise.all([
    page.waitForResponse(getAction(s, 'profile')),
    page.waitForResponse(getAction(s, 'runs/current')),
    action(),
  ]);
  assert.equal(profile.status(), 200);
  assert.equal(current.status(), 200);
  const [p, r] = await Promise.all([profile.json(), current.json()]);
  const a = revisionTag(profile.headers()['x-action-revision']), b = revisionTag(current.headers()['x-action-revision']);
  assert(a && a === b, 'Profile and current returned inconsistent revisions');
  target = readProjection(s, target, p.profile, label);
  assert.deepEqual(adventureView(r.run, s.nodeId), target.run);
  await nextFrame(s);
  await assertVisitor(s);
  assert.deepEqual(ledger(s), target);
  const observed = s.result.api.slice(start);
  for (const name of ['profile', 'runs/current']) {
    assert.equal(observed.filter(row => row.method === 'GET' && row.action === name).length, 1);
  }
  assert(!observed.some(row => row.method === 'POST' && row.protocol !== 'check'));
  (s.result.pairs ??= []).push({ label, at: s.at(), revision: a, owner: target.profile.guest,
    run: target.run?.id ?? null, active: target.run?.active ?? null, status: target.run?.status,
    selectable: r.selectableNodeIds?.toSorted(), checks: observed.filter(row => row.protocol === 'check').length });
  await s.shot(label);
  return r;
}
export async function refresh(s, label) {
  const r = await readPair(s, label, () => s.page.reload({ waitUntil: 'domcontentloaded' }));
  assert.equal(s.result.pairs.at(-1).checks, 0);
  assert(!await recheck(s).isVisible());
  return r;
}

async function visiblePoint(s, spec) {
  if (spec.point) return spec.point();
  const control = spec.control;
  await control.waitFor();
  await control.scrollIntoViewIfNeeded();
  await nextFrame(s);
  const point = await control.evaluate(el => {
    const rect = el.getBoundingClientRect();
    const x = Math.round(rect.left + rect.width / 2), y = Math.round(rect.top + rect.height / 2);
    return !el.matches(':disabled') && el.contains(document.elementFromPoint(x, y)) ? { x, y } : null;
  });
  assert(point, 'Button disabled or covered at the first touch');
  return point;
}

async function contact(s, spec, t, point, repeat = false) {
  const hit = repeat && await spec.control.isVisible() ? await spec.control.evaluate((el, { x, y }) => ({
    sameTarget: el.contains(document.elementFromPoint(x, y)), disabled: el.matches(':disabled'),
  }), point) : null;
  const step = { at: s.at(), action: repeat ? 'same-point-again' : 'confirm', ...point, ...hit };
  t.taps.push(step);
  s.result.steps.push(step);
  await s.page.touchscreen.tap(point.x, point.y);
  step.duration = s.at() - step.at;
}

async function feedback(s, t, label) {
  await nextFrame(s);
  const visible = await s.page.locator('body').innerText();
  const notices = [...new Set(visible.match(/请稍候|处理中|保存中|正在保存|正在同步|存档待同步|尚未提交|重新开始|重打|尚未确认|未确认|无法确认|已生效|未生效|已保存|同步存档|已失效|已领取|已清理|已购入|购买成功|投掷失败|请重试|已满/g) ?? [])];
  (t.feedback ??= []).push({ at: s.at(), label, notices });
  await s.shot(label);
}

async function authFailure(s, t) {
  await expired(s).waitFor();
  await assertVisitor(s);
  await button(s.page, '引继与备份').waitFor();
  await feedback(s, t, 'identity-rejected');
  const retry = button(s.page, '重试');
  assert(await retry.isEnabled());
  await s.tap(retry, 'retry-valid-identity');
  await expired(s).waitFor({ state: 'hidden' });
  await assertVisitor(s);
}

export function measureTimeout(t, mode, step, observed) {
  const elapsed = observed - step.at;
  t.deadline = { mode, action: step.action, expected: requestLimit, elapsed };
  // The player sees the transition a little after the JS timer fires.
  // Never use Playwright's timeout itself as the observation.
  assert(elapsed >= requestLimit - 500 && elapsed < requestLimit + 7000, 'Did not see the product deadline');
}

async function waitingForDecision(s, watch) {
  await s.page.getByText(/存档待同步/).first().waitFor();
  await s.page.getByText(/重新开始|重打/).first().waitFor();
  await visiblePoint(s, { control: recheck(s) });
  await watch.pending(true);
}

async function stalledCheck(s, watch, mode, tap) {
  try {
    const [step] = await Promise.all([watch.waitStalled(), tap()]);
    const isRead = Object.hasOwn(blockedRead, mode);
    assert.equal(step.action, isRead ? ['profile', 'runs/current'][blockedRead[mode]] : 'profile/action-check');
    await s.page.getByText(/正在同步/).first().waitFor();
    await feedback(s, watch.t, 'check-in-progress');
    await recheck(s).and(s.page.locator(':enabled')).waitFor({ timeout: 20000 });
    measureTimeout(watch.t, mode, step, s.at());
    assert(!step.cleanedAt, 'Route released before the player could retry');
  } finally { watch.finishStall(); }
}

async function recover(s, watch, mode) {
  const { t } = watch;
  const expected = () => expectedLedger(t);
  await recheck(s).and(s.page.locator(':enabled')).waitFor({ timeout: 20000 });
  if (['late-request', 'late-reply', 'slow-body'].includes(mode)) {
    measureTimeout(t, mode, t.posts[0], s.at());
    if (mode === 'slow-body') {
      const marks = t.bodyDelay = await s.page.evaluate(() => window.inspectBodyDelay());
      assert(marks.headersMs <= marks.partialMs && marks.partialMs < marks.abortMs);
      assert(marks.abortMs >= requestLimit - 500 && marks.abortMs < requestLimit + 7000);
    }
  }
  await waitingForDecision(s, watch);
  await feedback(s, t, 'pending-decision');
  assert.equal(t.posts.length, 1, 'A write or a check arrived before the manual decision');
  assert.deepEqual(ledger(s), expected());
  if (mode === 'lost-reload' || mode === 'restart') {
    if (mode === 'restart') await s.reopen(watch.rebind);
    else await s.page.reload({ waitUntil: 'domcontentloaded' });
    await recheck(s).waitFor();
    await waitingForDecision(s, watch);
    await feedback(s, t, 'pending-after-reload');
    assert.equal(t.posts.length, 1);
    assert.deepEqual(ledger(s), expected());
  }
  if (mode === 'offline') {
    // Disconnect only while the page is awaiting an explicit check. Route.fetch
    // bypasses Chromium's offline switch, so no probe issues a write offline.
    await s.context.setOffline(true);
    try {
      await s.page.waitForFunction(() => !navigator.onLine);
      await feedback(s, t, 'offline');
      assert.equal(t.posts.length, 1);
    } finally { await s.context.setOffline(false); }
    await s.page.waitForFunction(() => navigator.onLine);
    await recheck(s).waitFor();
    assert.equal(t.posts.length, 1);
  }
  const tap = async () => {
    watch.countCheck();
    await s.tap(recheck(s), 'check-action');
  };
  if (faults.has(mode)) {
    if (timeoutModes.includes(mode)) await stalledCheck(s, watch, mode, tap);
    else {
      const path = pairGate.includes(mode) ? 'runs/current/' + encodeURIComponent(s.visitor)
        : 'profile/' + encodeURIComponent(s.visitor) + '/once/action-check';
      const [request] = await Promise.all([s.page.waitForRequest((s.base ?? s.origin) + '/api/' + path), tap()]);
      const reply = await request.response();
      if (mode === 'auth-check') {
        assert.equal(reply?.status(), 401);
        await authFailure(s, t);
      } else if (['different-reads', 'different-check'].includes(mode)) assert.equal(reply?.status(), 200);
      else assert(!reply, 'Fault injection did not interrupt the expected response');
    }
    await recheck(s).and(s.page.locator(':enabled')).waitFor();
    assert.deepEqual(ledger(s), expected());
    await waitingForDecision(s, watch);
    assert.equal(t.manualChecks, 1);
    await feedback(s, t, 'check-still-required');
  }
  const current = await readPair(s, 'reconciled', tap, expected());
  const pair = s.result.pairs.at(-1);
  const last = t.posts.at(-1);
  assert.equal(last.protocol, 'check');
  assert.equal(pair.checks, 1);
  assert.equal(last.receipt.revision, pair.revision);
  const reads = t.reads.filter(read => read.afterChecks === t.manualChecks);
  assert.deepEqual(reads.map(r => r.action), ['profile', 'runs/current']);
  assert(reads.every(read => read.at >= last.dispatchedAt && read.revision === pair.revision));
  assert(reads[1].at >= reads[0].receivedAt);
  await recheck(s).waitFor({ state: 'hidden' });
  const message = { APPLIED: /已保存/, CANCELLED: /未生效/, REJECTED: /未生效/,
    STALE: /无法确认上次结果，请核对已保存进度/ }[last.outcome];
  assert(message);
  await s.page.getByText(message).first().waitFor();
  await watch.pending(false);
  watch.release();
  await feedback(s, t, 'read-complete');
  return current;
}

export async function perform(s, spec, mode, label = 'first') {
  await spec.control.waitFor();
  const before = ledger(s);
  const uiBefore = spec.ui && await spec.ui(before);
  await s.shot(label + '-before');
  const watch = await watchAction(s, spec, mode);
  const { t } = watch;
  t.uiBefore = uiBefore;
  t.unitPrice = spec.price;
  let current;
  try {
    const point = await visiblePoint(s, spec);
    await contact(s, spec, t, point);
    if (mode === 'multi') await contact(s, spec, t, point, true);
    await watch.started();
    if (mode === 'held') {
      await s.page.getByText(/处理中|正在保存/).first().waitFor();
      await watch.pending(true);
      await feedback(s, t, 'before-delivery');
      await contact(s, spec, t, point, true);
      await nextFrame(s);
      assert.equal(t.posts.length, 1);
      assert.deepEqual(ledger(s), t.committed);
      watch.release();
    }
    if (mode === 'auth') await authFailure(s, t);
    else if (unknown.includes(mode)) current = await recover(s, watch, mode);
    else {
      assert(ordinary.includes(mode));
      const deadline = s.at() + 6000;
      while (!t.posts[0].dispatchedAt || !s.result.api.some(r => r.action === spec.action &&
        r.method === 'POST' && r.at >= t.posts[0].dispatchedAt && r.status === (spec.reject ?? 200))) {
        assert(s.at() < deadline, 'Expected business response never reached the browser');
        await nextFrame(s);
      }
      await nextFrame(s);
      if (spec.done) await spec.done();
      if (spec.ui) {
        if (!spec.action.startsWith('achievements/')) await spec.control.and(s.page.locator(':enabled')).waitFor();
        await nextFrame(s);
        t.uiAfter = await spec.ui(t.committed);
      }
    }
    await watch.pending(false);
    await feedback(s, t, label + '-after');
    await assertVisitor(s);
  } finally { await watch.close(); }
  assert.equal(t.taps.length, ['multi', 'held'].includes(mode) ? 2 : 1);
  if (mode === 'multi') {
    t.intervalMs = t.taps[1].at - t.taps[0].at;
    assert(t.intervalMs < 300, 'Second touch too slow to count as a rapid repeat');
  }
  if (mode === 'held') assert(t.posts[0].dispatchedAt >= t.taps[1].at);
  return current;
}

export async function series(s, spec, mode) {
  const first = await perform(s, spec, mode);
  // Give the player a new, deliberate input after the result is painted.
  // For a repeated purchase this is the same product and quantity.
  if (mode === 'auth') await refresh(s, 'auth-recovered');
  const recovered = first ?? (mode === 'auth' ? {} : undefined);
  const next = await spec.next(recovered);
  await next.control.waitFor();
  await s.page.waitForTimeout(650);
  await perform(s, next, 'single', 'intentional');
  const [a, b] = s.result.actions;
  assert.notEqual(a.posts[0].key, b.posts[0].key);
  assert.notEqual(a.posts[0].nonce, b.posts[0].nonce);
  if (a.action === b.action && !spec.distinct) assert.equal(a.unitPrice, b.unitPrice);
  if (spec.retryAfterRelease) {
    const retry = await next.next();
    await perform(s, retry, 'single', 'after-free-slot');
    assert.equal(ledger(s).profile.pc.length, a.before.profile.pc.length);
    assert.notEqual(s.result.actions.at(-1).posts[0].key, a.posts[0].key);
  }
  if (spec.newRun) {
    const third = await next.next();
    await perform(s, third, 'single', 'new-adventure');
    assert.notEqual(ledger(s).run.id, (a.before.run ?? a.after.run).id);
  }
  await refresh(s, 'final-refresh');
  assert.deepEqual(s.result.errors, []);
  await assertVisitor(s);
}
