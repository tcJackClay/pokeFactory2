// B03 issue 37. Observe the actual service receipt, delivered result and
// screen progression independently. Persist summaries, never payloads.
import assert from 'node:assert/strict';
import { tag } from './harness.mjs';
import { watchNotes } from './action-field-away.mjs';
import { responseFor, writesSince } from './observation.mjs';
import { button, nav, nextFrame } from './run-recovery-state.mjs';
import { ledger } from './action-state.mjs';
import { assertVisitor, perform } from './action-control.mjs';
import { watchAction } from './action-network.mjs';
import { actualPoint, fieldTap, fieldButtons, lawn, waitCurrentTab } from './action-field-point.mjs';
import { expectedPcSpecies, refreshName, refreshSpec, throwName } from './action-field-fixture.mjs';
import { holdTouch, inspectFieldTimeline, refreshEligibility, startFieldTrace } from './action-field-watch.mjs';

async function shot(s, trace, name) {
  await trace.mark('before-' + name);
  await s.shot(name);
  await trace.mark('after-' + name);
}

async function readReply(s, reply, t, entry) {
  assert(reply && reply.status() === 200);
  assert.equal(await reply.finished(), null);
  const req = reply.request(), data = await reply.json();
  const params = req.postDataJSON();
  assert.equal(tag(req.headers()['x-action-id']), t.posts[0].key);
  const result = t.posts[0].business.result;
  assert.equal(result, data.result);
  assert.equal(t.posts[0].receipt.outcome, 'APPLIED');
  if (result === 'miss') assert(!params.targetUid && params.accuracy === 'miss');
  else assert(params.targetUid && ['excellent', 'great', 'nice'].includes(params.accuracy));
  Object.assign(entry, { result, item: params.item, accuracy: params.accuracy, target: tag(params.targetUid),
    added: t.delta?.pc?.added ?? t.posts[0].delta.pc.added, shakes: data.shakes, delivered: s.at() });
  if (params.targetUid) {
    assert(t.before.profile.overworld.roaming.includes(entry.target));
    if (result === 'caught') {
      const saved = t.committed.profile.pc.find(m => m.uid === entry.added[0]);
      const old = t.before.profile.wild.find(m => m.uid === entry.target);
      assert.deepEqual([saved.species, saved.iv, saved.shiny],
        [expectedPcSpecies(params.targetUid, old), old.iv, old.shiny]);
      assert.deepEqual(t.posts[0].delta.wild.removed, [entry.target]);
      assert.equal(t.posts[0].business.caught, saved.uid);
    }
  }
  return result;
}

export async function phaseThrow(s, spec, options = {}) {
  const { held = false, cancelled = false, waiting = false, index = 0,
    stationary = false, label = 'throw', landing = null } = options;
  if (landing) assert(!held && !cancelled && !waiting && index === 0);
  const delay = landing?.delay === true;
  assert.equal(spec.action, throwName);
  const { page } = s;
  const mark = s.result.apiRequests.length;
  const watch = await watchAction(s, spec, waiting || delay ? 'held' : 'single');
  const { t } = watch;
  const entry = { label, held, cancelled, waiting, index, at: s.at() };
  (s.result.throws ??= []).push(entry);
  let trace, press, frames;
  const notes = await watchNotes(s);
  try {
    await s.shot(label + '-ready');
    trace = await startFieldTrace(s);
    const point = entry.point = landing ? await landing.point(s)
      : await actualPoint(s, { index, stationary, overlap: held });
    const reply = page.waitForResponse(responseFor(s, throwName, 'once'), { timeout: 20000 }).catch(() => null);
    await fieldTap(s, point, label + '-confirmed', t);
    if (landing) await shot(s, trace, label + '-launch');
    await watch.started();
    if (waiting || delay) {
      const mark = await trace.wait('held-on-server', f => f.phase === 'flying');
      await watch.pending(true);
      await page.waitForTimeout(760);
      // A late repeat while the server has already applied the action.
      if (waiting) await fieldTap(s, point, label + '-while-saving', t);
      await nextFrame(s);
      await shot(s, trace, label + '-held');
      assert.equal(t.posts.length, 1);
      const last = await trace.mark('release-server-reply');
      assert.equal(last.state.phase, 'flying');
      assert(last.at - mark.at >= 600);
      assert.deepEqual(ledger(s), t.committed);
      if (delay) {
        entry.measuredDelay = last.at - mark.at;
        await landing.release();
      }
      watch.release();
    }
    const response = await reply;
    await trace.mark('response-received');
    const result = await readReply(s, response, t, entry);
    if (held || cancelled) {
      await trace.wait('hold-start-phase', f => f.phase === 'flying' || f.phase === 'shaking');
      const touch = { at: s.at(), action: cancelled ? 'cancelled-press' : 'hold-across-frame',
        x: point.x, y: point.y };
      t.taps.push(touch);
      s.result.steps.push(touch);
      press = await holdTouch(s, point);
    }
    await shot(s, trace, label + '-after-reply');
    if (cancelled) await press.end(true);
    if (result !== 'calmed') {
      const effect = result === 'miss' ? 'missed' : 'shaking';
      await trace.wait(effect, f => f.phase === effect);
      await shot(s, trace, label + '-' + effect);
    }
    if (result === 'caught') {
      await trace.wait('collected-effect', f => f.phase === 'caught');
      await shot(s, trace, label + '-last-effect');
    }
    await trace.wait('first-result', f => f.feedback === result && f.readable && !f.phase);
    await nextFrame(s);
    if (held) {
      await shot(s, trace, label + '-still-down');
      await press.end();
      await nextFrame(s);
    }
    await shot(s, trace, label + '-stable');
    await watch.pending(false);
    await assertVisitor(s);
    await waitCurrentTab(s, '原野');
  } finally {
    try {
      await press?.end(true);
      frames = await trace?.stop();
      entry.noteStarts = await notes();
    } finally { await watch.close(); }
  }
  writesSince(s.result, mark, { business: [throwName] });
  if (entry.result === 'caught') assert.equal(entry.noteStarts.length, 4);
  assert.equal(t.counts.businessPosts, 1);
  assert.equal(t.counts.applied, 1);
  assert.equal(t.counts.uiContacts, 1 + Number(held || cancelled || waiting));
  const a = t.after.profile, b = t.before.profile;
  entry.remaining = [b.overworld.roaming.length, a.overworld.roaming.length];
  entry.inventory = [b.safariBag[entry.item], a.safariBag[entry.item]];
  const touches = frames.events.filter(e => e.type === 'touchstart');
  assert.equal(touches.length, t.taps.length);
  assert.equal(touches[0].actors.length, entry.remaining[0]);
  assert(touches[0].actors[index].distance <= 46);
  assert.equal(touches[0].x, entry.point.x);
  assert.equal(touches[0].y, entry.point.y);
  if (waiting) {
    assert.equal(touches[1].target, 'field');
    assert.equal(touches[1].hit, 'field');
    assert(touches[1].at - touches[0].at >= 600);
    assert.equal(frames.states[touches[1].state].phase, 'flying');
  }
  entry.observation = inspectFieldTimeline(frames, {
    eligibility: refreshEligibility(a),
    result: entry.result, item: entry.item, shakes: entry.shakes, held, cancelled, waiting,
    beforeCount: entry.inventory[0], nextCount: entry.remaining[1], reserve: a.wild.length > 0,
  });
  assert.equal(frames.states[touches[0].state].roaming, entry.remaining[0]);
  s.save();
  return entry;
}

export async function intentionalEntry(s, destination) {
  const controls = fieldButtons(s);
  const control = controls[destination];
  const keyboard = destination === 'keyboard';
  const visible = keyboard ? controls.adventure : control;
  const before = ledger(s), offset = s.result.apiRequests.length;
  const trace = await startFieldTrace(s);
  const paid = destination === 'refresh' || destination === 'top';
  const unavailable = destination === 'insufficient';
  let data;
  try {
    if (unavailable) {
      assert.equal(before.profile.money, 299);
      for (const [name, button] of [['top', controls.top], ['refresh', controls.refresh]]) {
        await button.waitFor();
        assert(await button.isDisabled());
        const p = await button.evaluate(el => {
          const r = el.getBoundingClientRect();
          const x = Math.round(r.x + r.width / 2), y = Math.round(r.y + r.height / 2);
          return el.contains(document.elementFromPoint(x, y)) ? { x, y } : null;
        });
        assert(p);
        await fieldTap(s, p, 'insufficient-' + name);
        await nextFrame(s);
      }
      await waitCurrentTab(s, '原野');
      await s.shot('insufficient-funds');
      assert.deepEqual(ledger(s), before);
    } else if (paid) {
      assert(await visible.isEnabled());
      await perform(s, refreshSpec(s, 'grass', true, visible), 'single', 'deliberate-refresh');
      assert.equal(ledger(s).profile.money, before.profile.money - 300);
      assert(!await controls.refresh.isVisible());
      await waitCurrentTab(s, '原野');
    } else {
      assert(await visible.isEnabled());
      if (keyboard) {
        await visible.focus();
        assert(await visible.evaluate(el => document.activeElement === el));
        await s.page.keyboard.press('Enter');
      } else await s.tap(visible, 'first-explicit-' + destination);
      await waitCurrentTab(s, destination === 'pc' ? '电脑' : '冒险');
      await lawn(s).waitFor({ state: 'detached' });
      await s.shot('deliberate-' + destination);
      assert.deepEqual(ledger(s), before);
    }
  } finally { data = await trace.stop(); }
  const touches = data.events.filter(e => e.type === 'touchstart'), clicks = data.events.filter(e => e.type === 'click');
  assert(data.events.every(e => e.trusted));
  const key = keyboard ? 'adventure' : destination === 'top' ? 'top-refresh' : destination;
  const targeted = unavailable ? ['top-refresh', 'refresh'] : [key];
  assert.deepEqual(touches.map(t => t.target), keyboard ? [] : targeted);
  assert.deepEqual(clicks.map(t => t.target), unavailable ? [] : [key]);
  writesSince(s.result, offset, { business: paid ? [refreshName] : [] });
  s.result.choice = { destination, price: paid ? 300 : 0, touches: touches.length, clicks: clicks.length,
    money: [before.profile.money, ledger(s).profile.money], target: targeted };
  await assertVisitor(s);
  s.save();
}
