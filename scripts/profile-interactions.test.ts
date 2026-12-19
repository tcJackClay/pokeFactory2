import assert from 'node:assert/strict';
import test, { describe } from 'node:test';
import { isActivation, isSeparate, openResetHistory, resetGesture, resetReviews } from '../apps/web/src/utils/profileReset.js';
import { ProfileCopy, remainingSeconds, type CopyFeedback } from '../apps/web/src/utils/profileCopy.js';

describe('D02 independent reset choice', () => {
  const origin = { left: 265.55, top: 510, right: 332, bottom: 542 };
  const button = { left: 175, top: 305, right: 305, bottom: 349 };
  const press = { isPrimary: true, button: 0, pointerId: 3, clientX: 240, clientY: 330, timeStamp: 0 };
  test('an intervening read invalidates both new and pending-write choices, even between renders', () => {
    let state = 'review', commits = 0;
    const listeners = new Set<() => void>();
    const reviews = resetReviews({
      snapshot: () => ({ state }),
      subscribe(fn) { listeners.add(fn); return () => { listeners.delete(fn); }; },
    });
    function update(next: string) {
      state = next;
      listeners.forEach(notify => notify());
    }
    const stop = reviews.watch();
    const prepare = () => reviews.prepare(() => true, () => { commits++; });
    for (const next of ['review', 'notice']) {
      const before = prepare();
      assert(before.isCurrent());
      update('checking');
      const during = prepare();
      update(next);
      before.submit();
      during.submit();
      assert(!before.isCurrent() && !during.isCurrent());
    }
    assert.equal(commits, 0);
    const fresh = prepare();
    fresh.submit();
    fresh.submit();
    assert.equal(commits, 1);
    stop();
    assert.equal(listeners.size, 0);
  });

  test('a busy or changed review never revives on submit', () => {
    let state = 'idle', matches = true;
    const reviews = resetReviews({ snapshot: () => ({ state }), subscribe: () => () => {} });
    const prepare = () => reviews.prepare(() => matches, () => assert.fail('stale choice'));
    const before = prepare();
    state = 'checking';
    before.submit();
    state = 'idle';
    before.submit();
    const switched = prepare();
    matches = false;
    assert(!switched.isCurrent());
    matches = true;
    switched.submit();
  });

  test('protects measured trigger, shifted press bounds and raw contact, including corrected taps', () => {
    for (const [opener, prior, x, y] of [
      [origin, { left: 254.58, top: 529.75, right: 319, bottom: 557.75 }, 299, 526],
      [origin, { left: 254.58, top: 529.75, right: 319, bottom: 557.75 }, 292, 536],
      [{ left: 295.55, top: 675, right: 362, bottom: 707 },
        { left: 284.58, top: 686.5, right: 349, bottom: 714.5 }, 329, 691],
    ] as const) {
      const gesture = resetGesture(opener, { rect: opener, clientX: x, clientY: y });
      assert(!isSeparate(gesture.origin, opener, prior));
      assert(isSeparate(gesture.origin, opener, button));
      gesture.down({ ...press, clientX: x, clientY: y }, prior);
      gesture.up({ ...press, clientX: x, clientY: y + 6 }, prior);
      assert(!gesture.consume(1, prior, true));
      assert(!gesture.consume(1, button, true));
    }
    const moved = resetGesture(origin, { rect: { ...origin, top: 470 }, clientX: 200, clientY: 450 });
    assert(!isSeparate(moved.origin, origin, { ...button, top: 425, bottom: 455 }));
    assert(!isSeparate(moved.origin, button, button));
    assert(!isSeparate(moved.origin, origin, { ...button, right: button.left }));
  });

  test('requires a new primary press on the actual target, with one consumption', () => {
    for (const invalid of [
      { ...press, clientY: button.top - 1 }, { ...press, clientX: button.right },
      { ...press, button: 2 }, { ...press, isPrimary: false }, { ...press, pointerId: 7 },
    ]) {
      const g = resetGesture(origin);
      g.down(invalid, button);
      g.up(press, button);
      assert(!g.consume(1, button, true));
    }
    for (const change of ['cancel', 'drag', 'long', 'leave', 'multi']) {
      const g = resetGesture(origin);
      g.down(press, button);
      if (change === 'cancel') g.cancel();
      if (change === 'drag') g.move({ ...press, clientX: 270 }, button);
      if (change === 'leave') g.move({ ...press, clientX: 306 }, button);
      if (change === 'multi') g.down({ ...press, pointerId: 2, isPrimary: false }, button);
      g.up({ ...press, timeStamp: change === 'long' ? 2200 : 100 }, button);
      assert(!g.consume(1, button, true));
      assert(!g.consume(0, button, true));
      g.down(press, button);
      g.up({ ...press, timeStamp: 30 }, button);
      assert(g.consume(1, button, true));
      assert(!g.consume(1, button, true));
    }
    assert(isActivation('Enter') && isActivation(' ') && !isActivation('Tab') && !isActivation('Escape'));
    const keyboard = resetGesture(origin);
    assert(keyboard.consume(0, button, false));
    assert(!keyboard.consume(0, button, false));
  });

  test('leaves existing history intact, returns once and never consumes someone else’s state', () => {
    const prior = { previous: true };
    const entries: unknown[] = [prior];
    const history = {
      get state() { return entries.at(-1); },
      pushState(next: unknown) { entries.push(next); },
      back() { entries.pop(); },
    };
    const events = new EventTarget();
    const first = openResetHistory(history, events)!;
    assert(first.current());
    const marker = history.state;
    first.close();
    first.close();
    assert.deepEqual(entries, [prior]);
    events.dispatchEvent(new Event('popstate'));
    history.pushState(marker);
    assert(!first.current());
    history.back();
    const second = openResetHistory(history, events)!;
    history.back();
    assert(!second.current());
    second.close(false);
    assert.deepEqual(entries, [prior]);
    const third = openResetHistory(history, events)!;
    const other = { ...(history.state as object), another: 1 };
    history.pushState(other);
    assert(!third.current());
    third.close();
    assert.equal(history.state, other);
    assert.equal(entries[0], prior);
  });

  test('an immediate reopen cannot push over pending Back or authorize a forward traversal', () => {
    const events = new EventTarget();
    let state: unknown = null;
    let back = 0;
    const history = {
      get state() { return state; },
      pushState(next: unknown) { state = next; },
      back() { back++; },
    };
    const nav = openResetHistory(history, events)!;
    nav.close();
    assert.equal(back, 1);
    assert.equal(openResetHistory(history, events), null);
    const marker = state;
    state = null;
    events.dispatchEvent(new Event('popstate'));
    state = marker;
    assert(!nav.current());
    const next = openResetHistory(history, events)!;
    assert(next.current());
    next.close();
    events.dispatchEvent(new Event('pagehide'));
    assert.equal(back, 2);
  });
});

function makeClock() {
  let now = 0;
  let id = 0;
  const queue = new Map<number, { at: number; fn: () => void }>();
  return {
    now: () => now,
    after(ms: number, fn: () => void) { queue.set(++id, { at: now + ms, fn }); return id; },
    cancel(handle: number) { queue.delete(handle); },
    tick(at: number) {
      now = at;
      for (const [key, entry] of queue) {
        if (entry.at <= now) { queue.delete(key); entry.fn(); }
      }
    },
  };
}

function sink() {
  const log: Array<CopyFeedback | undefined> = [];
  return {
    notify(item: CopyFeedback | undefined) { log.push(item); },
    last: () => log.at(-1),
    states: () => log.map(item => item?.state),
  };
}

function pending() {
  let resolve!: () => void;
  let reject!: () => void;
  const promise = new Promise<void>((ok, fail) => { resolve = ok; reject = fail; });
  return { promise, resolve, reject };
}

describe('D02 copy feedback with memory-only doubles', () => {
  for (const target of ['transfer', 'card', 'seed-mine-example', 'adv-top-example', 'report-adv-example']) {
    for (const mode of ['absent', 'no-method', 'throw', 'reject', 'resolve', 'late-reject', 'late-resolve']) {
      test(target + ' / ' + mode, async () => {
        const clock = makeClock();
        const request = pending();
        const seen = sink();
        let calls = 0;
        let matched = true;
        const device = mode === 'absent' ? undefined : mode === 'no-method' ? {} : {
          writeText(input: string) {
            calls++;
            matched = input === 'fictional sample';
            if (mode === 'throw') throw new Error();
            if (mode === 'reject') return Promise.reject();
            if (mode === 'resolve') return Promise.resolve();
            return request.promise;
          },
        };
        const copy = new ProfileCopy(text => device!.writeText!(text), clock);
        copy.start(seen.notify, target, 'fictional sample');
        assert(!seen.states().includes('copied'));
        assert(matched);
        assert.equal(calls, ['absent', 'no-method'].includes(mode) ? 0 : 1);
        if (mode.startsWith('late')) {
          await Promise.resolve();
          clock.tick(mode === 'late-resolve' ? 2200 : 900);
          assert.deepEqual(seen.last(), { target, state: 'pending' });
          if (mode === 'late-resolve') request.resolve();
          else request.reject();
        }
        await Promise.resolve();
        if (mode.endsWith('resolve')) {
          assert.deepEqual(seen.last(), { target, state: 'copied' });
          clock.tick(clock.now() + 1799);
          assert.equal(seen.last()?.state, 'copied');
          clock.tick(clock.now() + 1);
          assert.equal(seen.last(), undefined);
        } else {
          assert.deepEqual(seen.last(), { target, state: 'failed' });
          assert(!seen.states().includes('copied'));
        }
      });
    }
  }

  test('a missing promise or throwing clipboard getter is not success', () => {
    const device = { get clipboard(): never { throw new Error(); } };
    for (const write of [() => device.clipboard, () => undefined as unknown as Promise<void>]) {
      const seen = sink();
      new ProfileCopy(write, makeClock()).start(seen.notify, 'card', 'fictional sample');
      assert.equal(seen.last()?.state, 'failed');
    }
  });

  test('new code, new record and new page cannot inherit a prior write or timer', async () => {
    for (const target of ['transfer', 'report-b']) {
      const clock = makeClock();
      const old = pending();
      const current = pending();
      let calls = 0;
      const copy = new ProfileCopy(() => (++calls === 1 ? old : current).promise, clock);
      const first = sink(), second = sink();
      copy.start(first.notify, 'transfer', 'invalid placeholder');
      copy.clear(first.notify, 'transfer');
      copy.start(second.notify, target, 'new placeholder');
      assert.equal(second.last()?.state, 'busy');
      assert.equal(calls, 1);
      old.resolve();
      await Promise.resolve();
      assert.equal(first.last(), undefined);
      assert.equal(second.last()?.state, 'manual');
      copy.start(second.notify, target, 'new placeholder');
      current.resolve();
      await Promise.resolve();
      assert.deepEqual(second.last(), { target, state: 'copied' });
      copy.clear(first.notify);
      assert.equal(second.last()?.state, 'copied');
      clock.tick(900);
      copy.start(second.notify, 'card', 'fictional sample');
      await Promise.resolve();
      clock.tick(1800);
      assert.deepEqual(second.last(), { target: 'card', state: 'copied' });
      copy.clear(second.notify);
      assert.equal(second.last(), undefined);
    }
  });

  test('expiry is checked before calling the browser and when its promise settles', async () => {
    assert.equal(remainingSeconds(NaN, 0), 0);
    assert.equal(remainingSeconds(2000, 1999), 1);
    assert.equal(remainingSeconds(2000, 2000), 0);
    const clock = makeClock();
    const seen = sink(), request = pending();
    let calls = 0;
    const copy = new ProfileCopy(() => { calls++; return request.promise; }, clock);
    for (const deadline of [NaN, 0, -1]) {
      copy.start(seen.notify, 'transfer', 'invalid placeholder', deadline);
      assert.equal(seen.last()?.state, 'expired');
      assert.equal(calls, 0);
    }
    copy.start(seen.notify, 'transfer', 'invalid placeholder', 1);
    clock.tick(1);
    request.resolve();
    await Promise.resolve();
    assert.equal(calls, 1);
    assert.equal(seen.last()?.state, 'expired');
    assert(!seen.states().includes('copied'));
  });

  test('a permission timeout never unlocks a second write before settlement', async () => {
    for (const firstTarget of ['card', 'transfer']) {
      for (const beforeDeadline of [true, false]) {
        for (const resolves of [true, false]) {
          const clock = makeClock();
          const a = pending(), b = pending(), seen = sink();
          const writes: string[] = [];
          let physical = '';
          const copy = new ProfileCopy(text => {
            writes.push(text);
            return (writes.length === 1 ? a : b).promise.then(() => { physical = text; });
          }, clock);
          copy.start(seen.notify, firstTarget, 'old');
          if (beforeDeadline) {
            clock.tick(11999);
            copy.start(seen.notify, 'card', 'new');
            assert.deepEqual(seen.last(), { target: 'card', state: 'busy' });
          }
          clock.tick(12_000);
          assert.equal(seen.last()?.state, beforeDeadline ? 'busy' : 'uncertain');
          if (firstTarget === 'transfer') copy.clear(seen.notify);
          copy.start(seen.notify, 'card', 'new');
          assert.deepEqual(seen.last(), { target: 'card', state: 'busy' });
          clock.tick(99_999);
          assert.deepEqual(writes, ['old']);
          assert.equal(physical, '');
          if (resolves) a.resolve();
          else a.reject();
          await Promise.resolve();
          await Promise.resolve();
          assert.deepEqual(writes, ['old']);
          assert.equal(physical, resolves ? 'old' : '');
          assert.deepEqual(seen.last(), { target: 'card', state: 'manual' });
          assert(!seen.states().includes('copied'));
          copy.start(seen.notify, 'card', 'new');
          assert.deepEqual(writes, ['old', 'new']);
          b.resolve();
          await Promise.resolve();
          await Promise.resolve();
          assert.equal(physical, 'new');
          assert.deepEqual(seen.last(), { target: 'card', state: 'copied' });
        }
      }
    }
  });

  test('slow writes only unlock the control, and can never display success late', async () => {
    const clock = makeClock(), request = pending(), seen = sink();
    const copy = new ProfileCopy(() => request.promise, clock);
    copy.start(seen.notify, 'transfer', 'invalid placeholder');
    clock.tick(12_000);
    assert.equal(seen.last()?.state, 'uncertain');
    request.resolve();
    await Promise.resolve();
    assert.equal(seen.last()?.state, 'manual');
    assert(!seen.states().includes('copied'));
  });
});
