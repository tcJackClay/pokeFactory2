// Pure reductions. For browser inputs use readControl() inside a real page.
// Unknown status moves and missing artwork are explicitly separate from 1x.
import assert from 'node:assert/strict';
const levels = new Map([['没有效果', 0], ['几乎无效', 0.25], ['效果不好', 0.5], ['效果绝佳', 2], ['效果极佳', 4]]);
const area = b => Math.max(0, b.right - b.left) * Math.max(0, b.bottom - b.top);
const box = b => b && [b.left, b.right, b.top, b.bottom].every(Number.isFinite)
  && b.right >= b.left && b.bottom >= b.top;
const overlap = (a, b) => ({ left: Math.max(a.left, b.left), top: Math.max(a.top, b.top),
  right: Math.min(a.right, b.right), bottom: Math.min(a.bottom, b.bottom) });

export function observedEffect(control, expectation) {
  assert(control?.role === 'move' && Array.isArray(control.icons));
  const relevant = control.icons.filter(i => levels.has(i.title) || levels.has(i.aria));
  assert(relevant.length <= 1, 'More than one effect signal in the same move card');
  const icon = relevant[0];
  if (icon) {
    assert(icon.shown && icon.full && icon.title === icon.aria && levels.has(icon.title),
      'An effect label is missing, clipped or contradictory');
    const value = levels.get(icon.title);
    if (expectation) {
      assert.equal(expectation.move, control.name, 'Card identity mismatch');
      assert.equal(expectation.target, control.target, 'Selected target mismatch');
      assert.equal(value, expectation.value);
    }
    return { source: 'visible-icon', value };
  }
  if (!expectation) return { source: 'missing-or-unknown' };
  assert.equal(control.name, expectation.move, 'Card identity mismatch');
  assert.equal(control.target, expectation.target, 'Selected target mismatch');
  if (expectation.category === 'Status') return { source: 'status-without-icon' };
  assert(['Physical', 'Special'].includes(expectation.category));
  assert.equal(expectation.value, 1, 'Missing non-neutral effect indicator');
  return { source: 'known-neutral-control', value: 1 };
}

// Return all losses, including undersized but visible controls. An enabled
// action must be reachable both at center and four different edge samples.
export function reach(c) {
  assert(box(c.rect) && box(c.viewport) && Array.isArray(c.clips) && Array.isArray(c.points));
  const failures = [];
  let crop = overlap(c.rect, c.viewport);
  for (const f of c.clips) {
    assert(box(f.rect) && (f.x || f.y));
    const clipped = overlap(crop, f.rect);
    if (f.x) { crop.left = clipped.left; crop.right = clipped.right; }
    if (f.y) { crop.top = clipped.top; crop.bottom = clipped.bottom; }
  }
  const total = area(c.rect);
  if (!c.shown || !total) failures.push('not-visible');
  if (!area(crop) || area(crop) < total - 0.01) failures.push('clipped');
  if (c.nav) {
    assert(box(c.nav));
    if (area(overlap(c.nav, c.rect)) > 0) failures.push('navigation-cover');
  }
  assert.deepEqual(c.points.map(p => p.side), ['center','left','right','top','bottom']);
  const { left, top, right, bottom } = c.rect;
  const w = right - left, h = bottom - top;
  for (const p of c.points) {
    const cx = (left + right) / 2, cy = (top + bottom) / 2;
    const x = p.side === 'left' ? left + Math.min(5, w / 4) :
      p.side === 'right' ? right - Math.min(5, w / 4) : cx;
    const y = p.side === 'top' ? top + Math.min(5, h / 4) :
      p.side === 'bottom' ? bottom - Math.min(5, h / 4) : cy;
    assert.deepEqual([p.x, p.y], [Math.round(x), Math.round(y)], 'Unrelated sample coordinates');
    if (!c.disabled && (!p.hit || p.x < crop.left || p.x >= crop.right || p.y < crop.top || p.y >= crop.bottom))
      failures.push('blocked-' + p.side);
  }
  return { failures, crop, area: total, visibleArea: area(crop), width: w, height: h,
    below44: w < 44 || h < 44, enabled: !c.disabled, usable: !failures.length && !c.disabled };
}
function checkCards(state) {
  assert(Number.isInteger(state.writes) && state.writes >= 0);
  assert(typeof state.actor === 'string' && state.actor.length);
  assert(state.cards.length && state.cards.every(c => typeof c.name === 'string' && c.name.length &&
    Number.isInteger(c.max) && Number.isInteger(c.pp) && c.pp >= 0 && c.pp <= c.max && c.max > 0));
}
export function confirmPreview(before, preview, choice) {
  checkCards(before);
  checkCards(preview);
  assert.equal(preview.actor,before.actor);
  assert.equal(before.cards.length, 4);
  assert.equal(preview.cards.length, 4);
  assert(Number.isInteger(choice) && choice >= 0 && choice < 4);
  assert.deepEqual(preview.cards.map(c => c.pressed), [0, 1, 2, 3].map(n => n === choice));
  assert.equal(preview.turn, before.turn);
  assert.deepEqual(preview.cards.map(c => [c.name, c.pp, c.max]), before.cards.map(c => [c.name, c.pp, c.max]));
  assert.equal(preview.writes, before.writes);
  assert(preview.confirm && reach(preview.confirm).usable);
  assert(preview.cards.every(c => !reach(c).failures.length));
  assert(!preview.cards[choice].disabled);
}
export function confirmExecuted(before, after, choice) {
  checkCards(before);
  checkCards(after);
  assert(Number.isInteger(choice) && choice >= 0 && choice < before.cards.length);
  assert.deepEqual(after.cards.map(c => [c.name, c.pp, c.max]),
    before.cards.map((c,i) => [c.name, c.pp - Number(i === choice), c.max]));
  assert(!after.confirm && after.cards.every(c => !c.pressed));
  assert.equal(after.writes, before.writes);
  // No turn counter is visible in some layouts. Never infer one from a tap.
  if (before.turn != null || after.turn != null) {
    assert(Number.isInteger(before.turn));
    assert.equal(after.turn, before.turn + 1);
  }
  assert.equal(after.actor, before.actor);
  assert.deepEqual(after.played, [before.cards[choice].name]);
}

// Serialized with locator.evaluate(). Read pixels from live client rectangles
// and test the actual hit stack. No clicks, scrolling, time or state changes.
export function readControl(el, role) {
  const rect = node => {
    const { left, right, top, bottom } = node.getBoundingClientRect();
    return { left, right, top, bottom };
  };
  const shown = node => node.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
  const viewport = { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
  const fit = (a,b) => a.left >= b.left && a.right <= b.right && a.top >= b.top && a.bottom <= b.bottom;
  function ancestors(node) {
    const out = [];
    for (let parent = node.parentElement; parent; parent = parent.parentElement) {
      const style = getComputedStyle(parent);
      const x = style.overflowX !== 'visible', y = style.overflowY !== 'visible';
      if (!(x || y)) continue;
      const p = rect(parent), left = p.left + parent.clientLeft, top = p.top + parent.clientTop;
      out.push({ x, y, rect: { left, top, right: left + parent.clientWidth, bottom: top + parent.clientHeight },
        scrollX: parent.scrollLeft, scrollY: parent.scrollTop, name: parent.tagName });
    }
    return out;
  }
  const r = rect(el), w = r.right - r.left, h = r.bottom - r.top;
  const cx = r.left + w / 2, cy = r.top + h / 2;
  const points = [['center',cx,cy],['left',r.left+Math.min(5,w/4),cy],['right',r.right-Math.min(5,w/4),cy],
    ['top',cx,r.top+Math.min(5,h/4)],['bottom',cx,r.bottom-Math.min(5,h/4)]].map(([side,a,b]) => {
    const x = Math.round(a), y = Math.round(b);
    return { side, x, y, hit: el.contains(document.elementFromPoint(x,y)) };
  });
  const nav = [...document.querySelectorAll('nav')].find(n => shown(n) && rect(n).bottom > innerHeight / 2);
  const out = { role, viewport, shown: shown(el), rect: r, clips: ancestors(el), points,
    disabled: el.matches(':disabled,[aria-disabled=true]'), pressed: el.getAttribute('aria-pressed') === 'true',
    nav: nav ? rect(nav) : null };
  if (role === 'move') {
    const pp = el.innerText.match(/(\d+)\s*\/\s*(\d+)/);
    out.name = el.innerText.trim().split('\n')[0].trim();
    out.pp = pp ? Number(pp[1]) : null;
    out.max = pp ? Number(pp[2]) : null;
    out.icons = [...el.querySelectorAll('span[title],span[aria-label]')].map(node => {
      const b = rect(node);
      const full = fit(b, viewport) && fit(b, r) && ancestors(node).every(c =>
        (!c.x || (b.left >= c.rect.left && b.right <= c.rect.right)) &&
        (!c.y || (b.top >= c.rect.top && b.bottom <= c.rect.bottom)));
      return { title: node.title, aria: node.getAttribute('aria-label'), full,
        shown: shown(node) && b.right > b.left && b.bottom > b.top, rect: b };
    });
  }
  return out;
}
