import assert from 'node:assert/strict';
import test from 'node:test';
import {
  evaluateSlingshot,
  isInLaunchZone,
  projectLanding,
  summarizeSwipe,
  type SwipeSample,
} from '../apps/web/src/utils/safariSwipe.ts';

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

test('slingshot pullback aims opposite the drag vector, reaches further with stronger pull, and stays stable when held steady', () => {
  const shortPull = stroke([[180, 180], [180, 215]], 200);
  const longPull = stroke([[180, 180], [180, 285]], 200);
  const sShort = evaluateSlingshot(shortPull, 360, 320);
  const sLong = evaluateSlingshot(longPull, 360, 320);
  assert.equal(sShort.active, true);
  assert.equal(sLong.active, true);
  assert.ok(sLong.landY < sShort.landY, 'longer downward pull must land higher on the field');
  assert.ok(Math.abs(sLong.landX - 180) < 2, 'straight downward pull fires straight up center');

  // Pulling down-left aims up-right; holding steady for 4 seconds before release must NOT cancel!
  const aimRightHeld: SwipeSample[] = [
    { x: 200, y: 160, t: 0 },
    { x: 160, y: 230, t: 250 },
    { x: 160, y: 230, t: 4200 },
  ];
  const held = evaluateSlingshot(aimRightHeld, 360, 320);
  assert.equal(held.active, true);
  assert.equal(held.cancelled, false);
  assert.ok(held.landX > 180, 'pulling down-left must fire up-right');
  assert.ok(held.swipe.speed >= 0.45, 'held slingshot retains launch velocity from pullback tension');
});

test('slingshot cancels on upward push or tiny drag, and charges curveball on arched pullback', () => {
  assert.equal(evaluateSlingshot(stroke([[180, 200], [180, 208]]), 360, 320).cancelled, true);
  assert.equal(evaluateSlingshot(stroke([[180, 240], [180, 140]]), 360, 320).cancelled, true);

  const curvedPull = stroke([
    [180, 160],
    [215, 200],
    [225, 230],
    [180, 260],
  ]);
  const res = evaluateSlingshot(curvedPull, 360, 320);
  assert.equal(res.active, true);
  assert.equal(res.curve, true);
  assert.ok(Math.abs(res.curvature) >= 20);
  assert.equal(res.swipe.curve, true);
});
