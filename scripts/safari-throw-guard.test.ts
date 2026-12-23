import assert from 'node:assert/strict';
import test from 'node:test';
import {
  resolveSafariThrowGrade,
  SAFARI_CURVE_MULT,
  SAFARI_MAX_EXCELLENT_IN_WINDOW,
  SAFARI_MIN_THROW_INTERVAL_MS,
  type SafariThrowGuardState,
} from '../packages/rogue-core/src/safariThrowGuard.ts';

const swipe = { speed: 1.4, angleDeg: 92, curvature: 4, durationMs: 220 };
const curved = { ...swipe, curvature: 26 };

test('great/excellent without a plausible swipe settle as nice', () => {
  const r = resolveSafariThrowGrade({ claimed: 'excellent', item: 'safari', now: 10_000, state: undefined });
  assert.equal(r.grade, 'nice');
  const slow = resolveSafariThrowGrade({
    claimed: 'great',
    item: 'safari',
    swipe: { ...swipe, speed: 0.1 },
    now: 10_000,
    state: undefined,
  });
  assert.equal(slow.grade, 'nice');
  const sideways = resolveSafariThrowGrade({
    claimed: 'great',
    item: 'safari',
    swipe: { ...swipe, angleDeg: 5 },
    now: 10_000,
    state: undefined,
  });
  assert.equal(sideways.grade, 'nice');
});

test('a plausible swipe keeps the claimed grade', () => {
  const r = resolveSafariThrowGrade({ claimed: 'excellent', item: 'great', swipe, now: 10_000, state: undefined });
  assert.equal(r.grade, 'excellent');
  assert.equal(r.curveMult, 1);
  assert.equal(r.rapid, false);

  // Slingshot pullback held steady for 4.2s while timing the shrinking ring remains plausible
  const held = resolveSafariThrowGrade({
    claimed: 'excellent',
    item: 'safari',
    swipe: { ...curved, durationMs: 4200 },
    curve: true,
    now: 20_000,
    state: undefined,
  });
  assert.equal(held.grade, 'excellent');
  assert.equal(held.curveMult, SAFARI_CURVE_MULT);
});

test('rapid throws inside the minimum interval lose their bonus but still settle', () => {
  const first = resolveSafariThrowGrade({ claimed: 'excellent', item: 'safari', swipe, now: 10_000, state: undefined });
  const second = resolveSafariThrowGrade({
    claimed: 'excellent',
    item: 'safari',
    swipe,
    now: 10_000 + SAFARI_MIN_THROW_INTERVAL_MS - 1,
    state: first.state,
  });
  assert.equal(second.rapid, true);
  assert.equal(second.grade, 'nice');
  const third = resolveSafariThrowGrade({
    claimed: 'excellent',
    item: 'safari',
    swipe,
    now: second.state.lastThrowAt! + SAFARI_MIN_THROW_INTERVAL_MS,
    state: second.state,
  });
  assert.equal(third.grade, 'excellent');
});

test('excellent is capped inside the rolling window', () => {
  const state: SafariThrowGuardState = {
    lastThrowAt: 0,
    recentGrades: Array.from({ length: SAFARI_MAX_EXCELLENT_IN_WINDOW }, () => 'excellent' as const),
  };
  const r = resolveSafariThrowGrade({ claimed: 'excellent', item: 'safari', swipe, now: 60_000, state });
  assert.equal(r.grade, 'great');
  assert.equal(r.state.recentGrades.length, SAFARI_MAX_EXCELLENT_IN_WINDOW + 1);
});

test('curveball multiplier only stacks on great or excellent with a real curve', () => {
  const ok = resolveSafariThrowGrade({ claimed: 'great', item: 'safari', swipe: curved, curve: true, now: 1, state: undefined });
  assert.equal(ok.curveMult, SAFARI_CURVE_MULT);
  const nice = resolveSafariThrowGrade({ claimed: 'nice', item: 'safari', swipe: curved, curve: true, now: 1, state: undefined });
  assert.equal(nice.curveMult, 1);
  const straight = resolveSafariThrowGrade({ claimed: 'great', item: 'safari', swipe, curve: true, now: 1, state: undefined });
  assert.equal(straight.curveMult, 1);
});

test('master ball always settles as excellent and never fills the window', () => {
  const r = resolveSafariThrowGrade({ claimed: 'nice', item: 'master', now: 1, state: undefined });
  assert.equal(r.grade, 'excellent');
  assert.deepEqual(r.state.recentGrades, []);
});
