// Offline checks of the observation contract, never counted as browser results.
import assert from 'node:assert/strict';
import test from 'node:test';
import { selectField } from './action-field-matrix.mjs';
import { inspectFieldTimeline, refreshEligibility } from './action-field-watch.mjs';
import { select } from './action-commit.mjs';

test('the original 340 cases and 33 supplemental cases per viewport stay separate', () => {
  assert.equal(select([]).length, 340);
  const rows = selectField([]);
  assert.equal(rows.length, 66);
  for (const [width, height] of [[360, 640], [390, 844]]) {
    const selected = selectField(['--width=' + width]);
    assert.equal(new Set(selected.map(x => x.name)).size, 33);
    assert(selected.every(r => r.viewport.width === width && r.viewport.height === height));
    assert.deepEqual(selected.filter(r => r.sensitive).map(r => r.name), ['restore-same']);
  }
  for (const bad of [['--only=x'], ['--width=412'], ['--width=390', '--width=360'],
    ['--only=lost,lost'], ['--only='], ['--build=invalid'], ['--target=external']])
    assert.throws(() => selectField(bad));
});

function sample() {
  const field = { field: true, original: true, count: { master: 2 }, roaming: 1, capacity: 5, actors: 1 };
  const running = { ...field, top: { disabled: true } };
  const final = { ...field, overlay: true, count: { master: 1 }, roaming: 0, actors: 0, top: { disabled: true }, feedback: 'caught',
    readable: true, pc: {}, adventure: { x: 150, y: 300, width: 80, height: 40 } };
  const contact = { x: 160, y: 313, trusted: true, target: 'field', hit: 'field' };
  const trace = {
    states: [{ ...field, feedback: 'aim' }, { ...running, phase: 'flying' },
      { ...running, phase: 'shaking', shake: { count: 3, ms: 850 / 3 } },
      { ...running, phase: 'caught' }, final],
    events: [
      { ...contact, type: 'touchstart', at: 2, state: 0, actors: [{ distance: 1 }] },
      { ...contact, type: 'click', at: 3, state: 0 },
      { ...contact, type: 'touchstart', at: 88, state: 1 },
      { ...contact, type: 'touchend', at: 1800, state: 4 },
    ],
    frames: [[0, 0], [16, 1], [300, 2], [316, 2], [1150, 3], [1700, 4], [1720, 4]],
  };
  return { trace, opts: { held: true, beforeCount: 2, nextCount: 0, reserve: false,
    item: 'master', result: 'caught', shakes: 3, eligibility: eligibility() } };
}

test('the observer detects real overlap, shake count, a terminal frame and a cross-frame press', () => {
  const { trace, opts } = sample();
  const summary = inspectFieldTimeline(trace, opts);
  assert.equal(summary.stable, 5);
  assert.equal(summary.secondMs, 86);
  assert.deepEqual(summary.phases, ['flying', 'shaking', 'caught']);
});

test('a premature shortcut, hidden outcome or wrong shake count invalidates an otherwise correct ledger', () => {
  for (const damage of [
    t => { t.states[0].pc = {}; },
    t => { t.states[1].feedback = 'aim'; },
    t => { t.states[2].overlay = true; },
    t => { t.states[2].shake.count = 2; },
    t => { t.states[3].refresh = { disabled: true }; },
    t => { t.states[4].readable = false; },
    t => { t.states[4].count.master = 0; },
    t => { t.states[4].adventure.x = 250; },
    t => { t.events[2].trusted = false; },
    t => { t.events[3].at = 1300; },
  ]) {
    const { trace, opts } = sample();
    damage(trace);
    assert.throws(() => inspectFieldTimeline(trace, opts));
  }
});


function eligibility(pool = 0, fled = 0, money = 1000, expanded = false) {
  const wild = Array.from({ length: pool }, (_, uid) => ({ uid }));
  return refreshEligibility({ wild, money, upgrades: expanded ? ['hub_safari_expand'] : [],
    overworld: { area: 'grass', fled: wild.slice(0, fled).map(m => m.uid) } });
}

test('confirmation starts at the first RAF after click, not at touchstart or at the first convenient animation', () => {
  const { trace, opts } = sample();
  const click = trace.events[1];
  click.at = 12;
  click.frame = 3;
  trace.frames.splice(1, 0, [8, 0], [12, 0]); // old aim was legitimate up to the actual click
  trace.frames[3][0] = 12; // both sides of the event rounded to 12 ms
  const observed = inspectFieldTimeline(trace, opts);
  assert.equal(observed.firstPaint, 3);
  assert.equal(observed.flight, 3);
  assert.equal(observed.confirmedAt, 12);
  for (const state of [0, 4]) {
    const bad = structuredClone(trace);
    bad.frames.splice(3, 0, [12, state]);
    assert.throws(() => inspectFieldTimeline(bad, opts), /First painted frame/);
  }
});

test('the four retired audit-300f52e84387 false positives all fail on their own assertion', () => {
  for (const [name, mutate, expected] of [
    ['premature', t => t.frames.splice(1, 0, [10, 4]), /First painted frame/],
    ['staleAim', t => t.frames.splice(1, 0, [10, 0]), /First painted frame/],
    ['wrongRenderedCount', t => { t.states[4].actors = 1; }, /Rendered members/],
    ['noTopRelease', t => { t.states[4].top.disabled = false; }, /Top refresh/],
  ]) {
    const { trace, opts } = sample();
    inspectFieldTimeline(trace, opts);
    mutate(trace);
    assert.throws(() => inspectFieldTimeline(trace, opts), expected, name);
  }
});

test('a real click, complete terminal field, and continued correctness through the last sampled frame are mandatory', () => {
  for (const damage of [
    t => { t.events.splice(1, 1); },
    t => { t.events[1].at = 132; },
    t => { t.events[1].target = 'pc'; },
    t => { t.events[1].hit = 'overlay'; },
    t => { t.states[4].top = null; },
    t => { t.states[4].capacity = 8; },
    t => { t.states[4].review = true; },
    t => { t.frames.push([1730, t.states.push({ ...t.states[4], actors: 1 }) - 1]); },
    t => { t.frames.push([1730, t.states.push({ ...t.states[4], top: { disabled: false } }) - 1]); },
  ]) {
    const { trace, opts } = sample();
    damage(trace);
    assert.throws(() => inspectFieldTimeline(trace, opts));
  }
});

test('paid refresh uses current money, pool, fled members and the correct capacity for both buttons', () => {
  for (const [pool, fled, money, expanded, expected] of [
    [0, 0, 300, false, false], [1, 1, 299, false, false], [1, 1, 300, false, true],
    [5, 0, 300, false, false], [6, 0, 300, false, true],
    [8, 0, 300, true, false], [9, 0, 300, true, true],
  ]) assert.equal(eligibility(pool, fled, money, expanded).enabled, expected);
  for (const money of [299, 300]) {
    const { trace, opts } = sample();
    const final = trace.states[4];
    opts.reserve = true;
    opts.eligibility = eligibility(1, 1, money);
    final.top.disabled = money < 300;
    final.refresh = { ...final.adventure, disabled: money < 300 };
    final.adventure = null;
    assert.equal(inspectFieldTimeline(trace, opts).eligibility.enabled, money >= 300);
    for (const key of ['top', 'refresh']) {
      final[key].disabled = !final[key].disabled;
      assert.throws(() => inspectFieldTimeline(trace, opts), /refresh eligibility/);
      final[key].disabled = money < 300;
    }
  }
});
