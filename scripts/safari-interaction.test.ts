import assert from 'node:assert/strict';
import test from 'node:test';
import { SafariInteraction, safariFieldView, type SafariNotice } from '../apps/web/src/utils/safariInteraction.js';

const aimed: SafariNotice = { kind: 'aim', area: 'grass', uid: 'a', text: 'confirm' };
const collected: SafariNotice = { kind: 'collected', text: 'saved' };
const state: Parameters<typeof safariFieldView>[0] = {
  area: 'grass',
  poolSize: 2,
  roaming: new Set(['a', 'b']),
  item: 'master',
  notice: aimed,
  busy: false,
  animating: false,
  review: false,
};
const empty = { ...state, roaming: new Set<string>(), poolSize: 0, notice: collected };

test('Safari aim is local to the selected item, current area and visible target, never a PC shortcut', () => {
  assert.equal(safariFieldView(state).aimedUid, 'a');
  assert.equal(safariFieldView(state).showPc, false);
  assert.equal(safariFieldView({ ...state, notice: { ...aimed, uid: 'b' } }).aimedUid, 'b');
  for (const change of [
    { item: 'razz' as const }, { area: 'legends_cave' as const }, { roaming: new Set(['b']) },
  ]) {
    const view = safariFieldView({ ...state, ...change });
    assert.equal(view.invalidAim, true);
    assert.equal(view.aimedUid, null);
    assert.equal(view.notice, null);
  }
  assert.equal(safariFieldView({ ...state, notice: null }).aimedUid, null);
  assert.equal(safariFieldView({ ...state, notice: { kind: 'message', text: 'empty grass' } }).aimedUid, null);
});

test('Safari waits for the actual end of a throw even if the verified pool is already empty', () => {
  for (const phase of [{ busy: true }, { animating: true }, { busy: true, animating: true }, { review: true }]) {
    assert.equal(safariFieldView({ ...state, ...phase }).aimedUid, null);
    for (const poolSize of [0, 1]) {
      const view = safariFieldView({ ...empty, ...phase, poolSize });
      assert.equal(view.blocked, true);
      assert.equal(view.emptyAction, null);
      assert.equal(view.notice, null);
      assert.equal(view.showPc, false);
    }
  }
});

test('Safari keeps a second target playable, respects fled reserves and distinguishes intake from refund', () => {
  const next = safariFieldView({ ...state, roaming: new Set(['b']), poolSize: 1, notice: collected });
  assert.equal(next.blocked, false);
  assert.equal(next.emptyAction, null);
  assert.equal(next.showPc, true);
  assert.equal(safariFieldView(empty).emptyAction, 'adventure');
  assert.equal(safariFieldView({ ...empty, poolSize: 1 }).emptyAction, 'refresh');
  const fled = safariFieldView({ ...empty, poolSize: 1, notice: { kind: 'error', text: 'fled' } });
  assert.equal(fled.emptyAction, 'refresh');
  assert.equal(fled.showPc, false);
  assert.equal(safariFieldView({ ...empty, notice: { kind: 'refund', text: 'full' } }).showPc, false);
  for (const text of ['miss', 'broke_free', 'rejected', 'calmed']) {
    const view = safariFieldView({ ...state, notice: { kind: 'message', text } });
    assert.equal(view.emptyAction, null);
    assert.equal(view.showPc, false);
    assert.equal(view.aimedUid, null);
    assert.equal(view.blocked, false);
  }
});

test('Safari field presses spanning the result cannot activate a new button or throw again', () => {
  const input = new SafariInteraction();
  const field = new EventTarget();
  const button = new EventTarget();
  for (const destination of [field, button]) {
    const id = input.begin()!;
    assert.equal(input.begin(), null);
    assert.equal(input.acceptClick(destination, false), false);
    input.press(field, true);
    assert.equal(input.finish(id), true);
    assert.equal(input.acceptClick(destination, true), false);
    input.press(destination, true);
    assert.equal(input.acceptClick(destination, true), true);
    assert.equal(input.acceptClick(destination, true), false);
  }
});

test('Safari accepts independent presses and keyboard activation without borrowing a prior gesture', () => {
  const input = new SafariInteraction();
  const field = new EventTarget();
  const button = new EventTarget();
  input.press(field, true);
  assert.equal(input.acceptClick(button, true), false);
  input.press(button, false);
  assert.equal(input.acceptClick(button, true), false);
  input.press(button, true);
  input.cancelPress();
  assert.equal(input.acceptClick(button, true), false);
  input.press(button, true);
  input.press(field, true);
  assert.equal(input.acceptClick(field, true), true);
  assert.equal(input.acceptClick(button, false), true);
});

test('Safari invalidation rejects late responses and stale timers, including after same-ID re-entry', async () => {
  const input = new SafariInteraction();
  const old = input.begin()!;
  const delayed = Promise.resolve().then(() => input.owns(old));
  input.invalidate();
  const fresh = input.begin()!;
  assert.notEqual(old, fresh);
  assert.equal(await delayed, false);
  assert.equal(input.finish(old), false);
  assert.equal(input.owns(fresh), true);
  assert.equal(input.finish(fresh), true);
  assert.equal(input.finish(fresh), false);
  const field = new EventTarget();
  input.press(field, true);
  input.invalidate();
  assert.equal(input.acceptClick(field, true), false);
});
