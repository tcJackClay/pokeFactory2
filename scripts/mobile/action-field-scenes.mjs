// Standalone B03 issue 37 browser scenes. Keep the 342-row matrix separate.
import assert from 'node:assert/strict';
import { button, nextFrame, nav } from './run-recovery-state.mjs';
import { writesSince } from './observation.mjs';
import { ledger } from './action-state.mjs';
import { perform, refresh } from './action-control.mjs';
import { safariAction } from './action-safari.mjs';
import { safariBuy, screen } from './action-economy.mjs';
import { openPool, masterSpec, prepareMaster, refreshSpec, second, throwName } from './action-field-fixture.mjs';
import { actualPoint, actor, fieldButtons, freeContact, lawn } from './action-field-point.mjs';
import { holdTouch, startFieldTrace } from './action-field-watch.mjs';
import { phaseThrow, intentionalEntry } from './action-field-phases.mjs';
import { fieldReview } from './action-field-review.mjs';
import { leaveField } from './action-field-away.mjs';

const choices = {
  adventure: 'adventure', pc: 'pc', keyboard: 'keyboard',
  paid: 'refresh', 'top-paid': 'top', insufficient: 'insufficient',
  'hold-empty': 'adventure', 'hold-reserve': 'refresh', 'cancel-press': 'pc', slow: 'pc',
};
const uncertain = ['lost', 'unforwarded', 'late-reply', 'wrong-id', 'lost-read', 'lost-reload', 'restart', 'conflict'];
const away = ['leave-pending', 'leave-animating', 'switch-guest', 'restore-same'];
const aims = ['change-target', 'cancel-aim', 'change-area', 'leave-aim', 'drag', 'roster-scroll'];
const other = ['normal', 'alert', 'berry', 'buy-twice', 'refused'];
export const scenes = [...Object.keys(choices), ...aims, ...other, ...uncertain, ...away];
assert.equal(new Set(scenes).size, scenes.length);

async function chooseAfter(s, mode) {
  const destination = choices[mode];
  const reserve = ['refresh', 'top', 'insufficient'].includes(destination);
  await prepareMaster(s, { reserve, insufficient: mode === 'insufficient' });
  await phaseThrow(s, masterSpec(s), { held: mode.startsWith('hold-'),
    cancelled: mode === 'cancel-press', waiting: mode === 'slow' });
  await intentionalEntry(s, destination);
}

async function slide(s, start, end) {
  const input = await holdTouch(s, start);
  try {
    for (let i = 1; i <= 8; i++) {
      await input.move({ x: start.x, y: start.y + (end - start.y) * i / 8 });
      await nextFrame(s);
    }
  } finally { await input.end(); }
  await nextFrame(s);
}
async function rosterScroll(s) {
  await openPool(s, { roster: true });
  const before = ledger(s);
  await s.tap(button(s.page, '名录'), 'roster');
  const modal = s.page.getByRole('dialog').last();
  const rows = modal.locator('div.divide-y.overflow-y-auto');
  await rows.waitFor();
  const point = await rows.evaluate(el => {
    const r = el.getBoundingClientRect();
    const x = Math.round(r.x + r.width / 2), y = Math.round(r.y + r.height * 0.76);
    return el.contains(document.elementFromPoint(x, y)) && el.scrollHeight > el.clientHeight ?
      { x, y, end: r.y + r.height * 0.24, rows: el.childElementCount, initial: el.scrollTop } : null;
  });
  assert(point && point.rows === 15);
  const trace = await startFieldTrace(s);
  let data;
  try { await slide(s, point, point.end); }
  finally { data = await trace.stop(); }
  const actual = await rows.evaluate(el => el.scrollTop);
  s.result.roster = { point, actual };
  assert(actual > point.initial);
  assert(data.events.every(e => e.trusted));
  assert(data.events.some(e => e.type === 'pointercancel'));
  assert(!data.events.some(e => e.type === 'click'));
  await s.shot('roster-scrolled');
  await s.tap(button(modal, '关闭'), 'close-roster');
  await modal.waitFor({ state: 'hidden' });
  assert.deepEqual(ledger(s), before);
  writesSince(s.result, s.fieldOffset, { business: [] });
  await freeContact(s, 'empty-after-scroll', { empty: true }, /点空地不消耗精灵球/);
}

async function drag(s) {
  const point = await actualPoint(s);
  const trace = await startFieldTrace(s);
  const before = ledger(s);
  let events;
  try {
    const end = await lawn(s).evaluate((el, y) => {
      const r = el.getBoundingClientRect();
      return y > r.y + r.height / 2 ? y - 85 : y + 85;
    }, point.y);
    await slide(s, point, end);
    s.result.drag = { point, end };
  } finally { events = (await trace.stop()).events; }
  assert(events.every(e => e.trusted));
  assert(events.some(e => e.type === 'touchstart' && e.target === 'field'));
  assert(events.some(e => e.type === 'pointermove'));
  assert(!events.some(e => e.type === 'click'));
  assert.deepEqual(ledger(s), before);
  writesSince(s.result, s.fieldOffset, { business: [] });
}

async function aim(s, mode) {
  if (mode === 'roster-scroll') return rosterScroll(s);
  const pair = mode === 'change-target';
  await prepareMaster(s, { two: pair });
  const controls = fieldButtons(s);
  const reaim = label => freeContact(s, label, {}, /再点一次「伊布」确认投掷大师球/);
  if (pair) {
    await freeContact(s, 'aim-second', { index: 1 }, /再点一次「皮卡丘」确认投掷大师球/);
    await reaim('aim-back-on-first');
  } else if (mode === 'cancel-aim') {
    await freeContact(s, 'close-aim', () => s.tap(controls.close, 'close-aim-message'));
    await reaim('aim-after-close');
    await freeContact(s, 'miss-the-field', { empty: true }, /点空地不消耗精灵球/);
    await reaim('aim-after-empty');
    await freeContact(s, 'switch-ball', () => s.tap(button(s.page, /原野球/), 'switch-ball'));
    await freeContact(s, 'choose-master-again', () => s.tap(button(s.page, /大师球/), 'select-master'));
    await reaim('aim-after-change');
  } else if (mode === 'change-area') {
    for (const [area, title] of [['legends_cave', /^传说\s*\(/], ['grass', /^草丛\s*\(/]]) {
      await perform(s, refreshSpec(s, area, false, button(s.page, title)), 'single', 'area-' + area);
      assert(!await lawn(s).getByText(/再点一次/).isVisible());
      assert(!await controls.pc.isVisible());
    }
    await reaim('aim-after-return');
  } else if (mode === 'leave-aim') {
    const before = ledger(s);
    await s.tap(nav(s, '城镇'), 'town-while-aiming');
    await lawn(s).waitFor({ state: 'detached' });
    await screen(s, '原野', 'return-after-aim');
    await actor(s).waitFor();
    assert(!await lawn(s).getByText(/再点一次/).isVisible());
    assert.deepEqual(ledger(s), before);
    await s.tap(button(s.page, /大师球/), 'master-after-return');
    await reaim('aim-after-remount');
  } else {
    assert.equal(mode, 'drag');
    await drag(s);
    await freeContact(s, 'clear-previous-aim', { empty: true }, /点空地不消耗精灵球/);
    await reaim('aim-after-drag');
  }
  const one = await phaseThrow(s, masterSpec(s), { label: 'first' });
  if (pair) {
    assert.deepEqual(one.remaining, [2, 1]);
    assert.deepEqual(one.inventory, [2, 1]);
    await freeContact(s, 'aim-remaining-target', {}, /再点一次「皮卡丘」确认投掷大师球/);
    const two = await phaseThrow(s, masterSpec(s, second), { label: 'last' });
    assert.deepEqual(two.remaining, [1, 0]);
    assert.deepEqual(two.inventory, [1, 0]);
    assert.notEqual(one.target, two.target);
    assert.notEqual(one.added[0], two.added[0]);
    const a = s.result.actions;
    assert.deepEqual(a[0].after, a[1].before);
    assert.equal(a[1].after.profile.pc.length, a[0].before.profile.pc.length + 2);
    await intentionalEntry(s, 'pc');
  }
}

async function otherCase(s, mode) {
  if (mode === 'buy-twice') {
    await openPool(s);
    for (const step of ['one', 'two']) {
      // A new, deliberate confirmation, not the follow-through touch.
      if (step === 'two') await s.page.waitForTimeout(650);
      await perform(s, await safariBuy(s), 'single', step);
    }
    const a = s.result.actions;
    assert.deepEqual(a[0].after, a[1].before);
    assert.deepEqual([a[0].before, a[0].after, a[1].after].map(t =>
      [t.profile.money, t.profile.safariBag.safari]), [[1000, 3], [850, 4], [700, 5]]);
    return;
  }
  const spec = await safariAction(s, ({ normal: 'roll', alert: 'roll-high', berry: 'feed', refused: 'full-regular' })[mode]);
  s.fieldOffset = s.result.apiRequests.length;
  if (mode === 'refused') {
    const trace = await startFieldTrace(s);
    let data;
    try { await perform(s, spec, 'single', 'full-refused'); }
    finally { data = await trace.stop(); }
    const f = data.states[data.marks.at(-1).state];
    assert(f.field && f.original && !f.phase && f.feedback === 'full' && f.readable && !f.pc && !f.overlay);
    const t = s.result.actions[0];
    assert.deepEqual(t.after, t.before);
    assert.equal(t.posts[0].http, 400);
    assert.equal(t.posts[0].receipt.outcome, 'REJECTED');
    await freeContact(s, 'aim-after-refusal', {}, 'aim');
    return;
  }
  const entry = await phaseThrow(s, spec, { stationary: mode !== 'berry' });
  const expected = { normal: 'broke_free', alert: 'fled', berry: 'calmed' }[mode];
  if (entry.result !== expected) {
    s.result.unreached = { expected, actual: entry.result };
    const error = new Error('Requested field branch did not occur');
    error.name = 'NaturalRetry';
    throw error;
  }
  const after = ledger(s).profile;
  const alert = after.overworld.alert.find(([uid]) => uid === entry.target)?.[1];
  if (mode === 'alert') {
    assert.deepEqual(after.overworld.fled, [entry.target]);
    assert.equal(alert, 100);
    await intentionalEntry(s, 'refresh');
    assert.deepEqual(ledger(s).profile.overworld.roaming, [entry.target]);
  } else {
    assert.equal(alert, mode === 'berry' ? 15 : entry.accuracy === 'excellent' ? 62 : 74);
    assert.deepEqual(after.overworld.roaming, [entry.target]);
  }
}

export async function fieldScene(s, mode) {
  assert(scenes.includes(mode));
  if (Object.hasOwn(choices, mode)) await chooseAfter(s, mode);
  else if (aims.includes(mode)) await aim(s, mode);
  else if (other.includes(mode)) await otherCase(s, mode);
  else if (uncertain.includes(mode)) await fieldReview(s, mode);
  else await leaveField(s, mode);
  const actions = s.result.actions;
  const keys = actions.map(t => t.posts[0].key);
  assert.equal(new Set(keys).size, keys.length);
  assert(actions.every(t => t.counts.businessPosts === 1 && t.counts.intentionallyReplayed === 0));
  const business = actions.map(t => t.action);
  const checks = actions.reduce((n, t) => n + t.counts.checks, 0) +
    Number(mode === 'conflict') + (s.result.departure?.lookupCount ?? 0);
  if (mode === 'switch-guest') business.push('auth/guest');
  if (mode === 'restore-same') business.push('profile/import');
  const calls = writesSince(s.result, s.fieldOffset, { business, checks });
  s.result.accounting = { business, checks, accepted: actions.reduce((n, t) => n + t.counts.applied, 0),
    throws: calls.filter(r => r.action === throwName).length, replays: 0 };
  if (!away.includes(mode)) await refresh(s, 'reopen-final');
  writesSince(s.result, s.fieldOffset, { business, checks });
  assert.deepEqual(s.result.errors, []);
  s.save();
}
