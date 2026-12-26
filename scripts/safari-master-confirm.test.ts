import assert from 'node:assert/strict';
import test from 'node:test';
import { masterBallDecision, safariFieldView } from '../apps/web/src/utils/safariInteraction.js';

test('master sling requires a second action tied to the same individual', () => {
  assert.equal(masterBallDecision('twins-a', null, true), 'aim');
  assert.equal(masterBallDecision('twins-a', 'twins-a', true), 'aim');
  assert.equal(masterBallDecision('twins-a', 'twins-a', true, 'twins-a'), 'throw');
  assert.equal(masterBallDecision('twins-b', 'twins-a', true, 'twins-a'), 'stale');
  assert.equal(masterBallDecision('twins-a', null, true, 'twins-a'), 'stale');
  assert.equal(masterBallDecision('twins-a', 'twins-a', false, 'twins-a'), 'stale');
});

test('tap retains two taps on the same target and invalidates stale aims', () => {
  assert.equal(masterBallDecision('a', null, false), 'aim');
  assert.equal(masterBallDecision('a', 'b', false), 'aim');
  assert.equal(masterBallDecision('a', 'a', false), 'throw');
  const state: Parameters<typeof safariFieldView>[0] = {
    area: 'grass', poolSize: 2, roaming: new Set(['a','b']), item: 'master',
    notice: { kind: 'aim', uid: 'a', area: 'grass', text: 'aim',
      sling: { x: 1, y: 2, swipe: { cancelled: false, speed: 1, angleDeg: 90, curvature: 0, durationMs: 500, curve: false } } },
    busy: false, animating: false, review: false,
  };
  assert.equal(safariFieldView(state).aimedUid, 'a');
  for (const patch of [{area:'legends_cave' as const}, {roaming:new Set(['b'])}, {item:'safari' as const}, {review:true}]) {
    assert.equal(safariFieldView({ ...state, ...patch }).notice, null);
  }
});
