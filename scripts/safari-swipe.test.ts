import assert from 'node:assert/strict';
import test from 'node:test';
import { isInLaunchZone, projectLanding, summarizeSwipe, type SwipeSample } from '../apps/web/src/utils/safariSwipe.ts';

const stroke = (pts: Array<[number, number]>, stepMs = 16): SwipeSample[] =>
  pts.map(([x, y], i) => ({ x, y, t: i * stepMs }));

test('a fast straight upward swipe is a valid throw without curve', () => {
  const s = stroke([[180, 600], [180, 560], [181, 500], [180, 430], [180, 360]]);
  const r = summarizeSwipe(s);
  assert.equal(r.cancelled, false);
  assert.equal(r.curve, false);
  assert.ok(r.angleDeg > 85 && r.angleDeg < 95);
  const land = projectLanding(s, r, 360, 640);
  assert.ok(land.y < 360);
  assert.ok(Math.abs(land.x - 180) < 4);
});

test('slow, short, downward or sideways strokes cancel without throwing', () => {
  assert.equal(summarizeSwipe(stroke([[180, 600], [180, 590]], 200)).cancelled, true);
  assert.equal(summarizeSwipe(stroke([[180, 600], [181, 596], [182, 592]])).cancelled, true);
  assert.equal(summarizeSwipe(stroke([[180, 500], [180, 560], [180, 620]])).cancelled, true);
  assert.equal(summarizeSwipe(stroke([[40, 600], [140, 598], [260, 596]])).cancelled, true);
  assert.equal(summarizeSwipe([]).cancelled, true);
});

test('an arched stroke registers a curveball that drifts toward the bend', () => {
  const s = stroke([[180, 620], [205, 570], [218, 510], [212, 450], [185, 400]]);
  const r = summarizeSwipe(s);
  assert.equal(r.cancelled, false);
  assert.equal(r.curve, true);
  assert.ok(r.curvature > 0, 'bends to the right');
  const straight = projectLanding(s, { ...r, curve: false }, 360, 640);
  const curved = projectLanding(s, r, 360, 640);
  assert.ok(curved.x > straight.x);
});

test('landing stays inside the field and swipes start only in the launch strip', () => {
  const s = stroke([[350, 630], [358, 400], [360, 100]], 8);
  const r = summarizeSwipe(s);
  const land = projectLanding(s, r, 360, 640);
  assert.ok(land.x <= 360 * 0.98 && land.y >= 640 * 0.04);
  assert.equal(isInLaunchZone(600, 640), true);
  assert.equal(isInLaunchZone(300, 640), false);
});
