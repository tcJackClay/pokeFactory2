// D02. Measure the actual two-layer geometry and native event sequence.
// All public labels are mapped to a fixed, non-identifying vocabulary.
import assert from 'node:assert/strict';

export function center(rect) {
  assert(rect && rect.right > rect.left && rect.bottom > rect.top);
  return { x: Math.round((rect.left + rect.right) / 2), y: Math.round((rect.top + rect.bottom) / 2) };
}
export function inside(r, point) {
  return !!r && point.x >= r.left && point.x < r.right && point.y >= r.top && point.y < r.bottom;
}
export function intersection(first, second) {
  const r = { left: Math.max(first.left, second.left), right: Math.min(first.right, second.right),
    top: Math.max(first.top, second.top), bottom: Math.min(first.bottom, second.bottom) };
  if (r.right <= r.left || r.bottom <= r.top) return null;
  const point = center(r);
  if (!inside(r, point)) return null;
  return { rect: r, point, width: r.right - r.left, height: r.bottom - r.top };
}

// Playwright page.evaluateHandle input. Read-only listeners attached just
// before the action. Never return page text, form data, session or storage.
export function listen(point) {
  const rect = node => {
    if (!node) return null;
    const { left, top, right, bottom } = node.getBoundingClientRect();
    return { left, top, right, bottom };
  };
  const kind = node => {
    const el = node instanceof Element ? node.closest('button') : null;
    if (!el) return node === document.body ? 'body' : 'other';
    const content = el.innerText.trim();
    if (content === '新建档案') return 'open';
    if (content === '确认新档') return 'confirm';
    if (content === '取消') return 'cancel';
    return 'other';
  };
  const hit = () => kind(document.elementFromPoint(point.x, point.y));
  const frame = () => {
    const buttons = [...document.querySelectorAll('main button,dialog button')];
    const find = role => buttons.find(b => kind(b) === role && b.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }));
    const open = find('open'), confirm = find('confirm'), cancel = find('cancel');
    return { at: performance.now(), hit: hit(), focus: kind(document.activeElement),
      open: rect(open), confirm: rect(confirm), cancel: rect(cancel),
      disabled: confirm?.matches(':disabled,[aria-disabled=true]') ?? null };
  };
  const initial = frame(), events = [], paints = [];
  const types = ['pointerdown','touchstart','pointerup','touchend','pointercancel','keydown','keyup','click'];
  function record(event) {
    if (events.length >= 40 || (event.type.startsWith('key') && event.key !== 'Enter')) return;
    const p = event.changedTouches?.[0] ?? event;
    const row = { type: event.type, trusted: event.isTrusted, ts: event.timeStamp, at: performance.now(),
      target: kind(event.target), hit: hit(), focus: kind(document.activeElement) };
    if (event.type.startsWith('key')) row.repeat = event.repeat;
    else Object.assign(row, { x: p.clientX, y: p.clientY, pointer: event.pointerType || null });
    if (['pointerdown', 'keydown', 'click'].includes(event.type)) row.surface = frame();
    events.push(row);
  }
  const opts = { passive: true, capture: true };
  types.forEach(name => document.addEventListener(name, record, opts));
  let token;
  const tick = () => {
    if (events.length && paints.length < 14) paints.push(frame());
    if (paints.length < 14) token = requestAnimationFrame(tick);
  };
  token = requestAnimationFrame(tick);
  return {
    stop() {
      cancelAnimationFrame(token);
      types.forEach(name => document.removeEventListener(name, record, opts));
      return { point, initial, events, paints, final: frame() };
    },
  };
}

export function reduceGesture(trace, mode) {
  const keys = mode === 'enter', paired = keys || mode === 'touch' || mode === 'overlap';
  const type = label => trace.events.filter(e => e.type === label);
  const down = type(keys ? 'keydown' : 'pointerdown');
  const up = type(keys ? 'keyup' : 'pointerup');
  const clicks = type('click'), coverage = down[1]?.surface ?? trace.paints.find(f => f.confirm) ?? trace.final;
  const open = trace.initial.open, confirm = coverage.confirm;
  const delta = (a, b) => a && b ? Number((b.ts - a.ts).toFixed(3)) : null;
  const first = trace.paints.find(f => f.confirm);
  const interval = delta(down[0], down[1]);
  return { mode, keys, paired, actualDownMs: interval, actualClicksMs: delta(clicks[0], clicks[1]),
    inRange: !paired || (interval !== null && interval >= 40 && interval <= 90),
    down: down.map(e => e.target), up: up.map(e => e.target), clicks: clicks.map(e => e.target),
    firstPaint: first ? { afterDownMs: first.at - down[0].at, hit: first.hit, confirm: first.confirm } : null,
    focusedAtSecond: down[1]?.focus, secondHit: down[1]?.hit,
    overConfirmation: !!confirm && inside(confirm, trace.point),
    intersection: open && confirm ? intersection(open, confirm) : null };
}

export function verifyInput(trace, summary) {
  const { mode, keys, paired } = summary;
  assert.deepEqual(summary, reduceGesture(trace, mode));
  const times = name => trace.events.filter(e => e.type === name);
  assert(trace.events.length && trace.events.every(e => e.trusted));
  assert(trace.initial.open && !trace.initial.confirm && inside(trace.initial.open, trace.point));
  assert.equal(trace.initial.hit, 'open');
  assert.equal(summary.clicks[0], 'open');
  assert.equal(summary.down[0], 'open');
  assert.equal(summary.down.length, paired ? 2 : 1);
  if (paired) {
    const primary = times(keys ? 'keydown' : 'pointerdown');
    assert(primary[0].ts <= times('click')[0].ts && times('click')[0].ts < primary[1].ts);
    assert(primary[1].surface.confirm, 'Second contact arrived before confirmation appeared');
  }
  assert.equal(summary.up.length, summary.down.length);
  assert(summary.inRange, 'Outside the planned input interval');
  if (keys) {
    assert.equal(trace.initial.focus, 'open');
    assert.equal(times('touchstart').length + times('pointerdown').length, 0);
    assert(times('keydown').every(e => !e.repeat));
  } else {
    assert.equal(times('keydown').length, 0);
    assert.equal(times('touchstart').length, summary.down.length);
    assert.equal(times('touchend').length, summary.down.length);
    assert.equal(times('pointercancel').length, 0);
    for (const e of [...times('pointerdown'),...times('pointerup'),...times('touchstart'),...times('touchend')]) {
      assert(Math.abs(e.x - trace.point.x) < 1 && Math.abs(e.y - trace.point.y) < 1);
      if (e.type.startsWith('pointer')) assert.equal(e.pointer, 'touch');
    }
    if (mode === 'overlap') assert(summary.overConfirmation && summary.intersection);
  }
}

export function verifyOutcome(mode, outcome) {
  const explicit = mode === 'confirm';
  assert.equal(outcome.priorRunRetained, true);
  assert.equal(outcome.originalBeforeRead, true);
  assert.equal(outcome.totalGuestPosts, 1 + outcome.guestPosts);
  assert.equal(outcome.priorOwnerRetained, true);
  assert.equal(outcome.otherPosts, 0);
  assert.equal(outcome.guestPosts, explicit ? 1 : 0, 'New guest without an independent confirmation');
  assert.equal(outcome.guestReplies, outcome.guestPosts);
  assert.equal(outcome.sameGuest, !explicit);
  assert.equal(outcome.sameCredential, !explicit);
  assert.equal(outcome.activeAtReload, !explicit);
  assert.equal(outcome.originalAtReload, !explicit);
  assert.equal(outcome.bindingStable, true);
  assert.equal(outcome.createdProfiles, explicit ? 1 : 0);
  assert.equal(outcome.newBindingMatchesIssued, explicit);
}
