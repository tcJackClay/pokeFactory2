// B03 §6.3. Observe a real accessible impact point on naturally moving
// actors. The actor center is used as-is. No position or timer overrides.
import assert from 'node:assert/strict';
import { ledger } from './action-state.mjs';
import { button, nextFrame } from './run-recovery-state.mjs';

export const lawn = s => s.page.locator('main .cursor-crosshair');
export const actor = s => lawn(s).locator(':scope > div.will-change-transform');
export const fieldButtons = s => ({
  adventure: button(lawn(s), /^(?:备战|继续|结算|冒险|领养搭档|去冒险捕捉)$/),
  refresh: button(lawn(s), /花费 ₽300 刷新草坪/),
  pc: button(lawn(s), /电脑/),
  close: button(lawn(s), '关闭提示'),
  top: s.page.getByTitle(/花费 ₽300 从原野池/),
});

export async function actualPoint(s, { index = 0, empty = false, overlap = false, hop = false,
  stationary = false, timeout = 105000 } = {}) {
  const start = s.at();
  const target = await s.page.waitForFunction(options => {
    const field = document.querySelector('main .cursor-crosshair');
    if (!field) return false;
    const f = field.getBoundingClientRect();
    const actors = [...field.querySelectorAll(':scope > div.will-change-transform')].map(el => {
      const box = el.getBoundingClientRect();
      const jumping = [...el.querySelectorAll('[style]')].some(child =>
        child.style.transform.includes('-14px') && child.style.transform.includes('scaleX'));
      return { cx: box.x + box.width / 2, cy: box.y + box.height / 2, jumping,
        visible: Number(getComputedStyle(el).opacity) > 0 && box.width > 1 && box.height > 1 };
    });
    if (!actors[options.index]?.visible) return false;
    const { cx, cy, jumping } = actors[options.index];
    if (options.hop && !jumping || options.stationary && jumping) return false;
    const points = options.empty ? [[0.12, 0.31], [0.88, 0.31], [0.12, 0.71], [0.88, 0.71]]
      .map(([x, y]) => [f.x + f.width * x, f.y + f.height * y]) : [[cx, cy]];
    for (const point of points) {
      const [x, y] = point.map(Math.round);
      const distance = Math.round(Math.hypot(x - cx, y - cy));
      if (options.overlap && (Math.abs(x - (f.x + f.width / 2)) > 40 ||
          Math.abs(y - (f.y + f.height / 2 + 54)) > 14)) continue;
      if (document.elementFromPoint(x, y) !== field) continue;
      if (actors.some((a, i) => (options.empty || i !== options.index) &&
          Math.hypot(a.cx - x, a.cy - y) < (options.empty ? 105 : 52))) continue;
      return { x, y, cx: Math.round(cx), cy: Math.round(cy), distance, jumping,
        index: options.index, available: actors.length, empty: options.empty, overlap: options.overlap };
    }
    return false;
  }, { index, empty, overlap, hop, stationary }, { polling: 'raf', timeout });
  const point = await target.jsonValue();
  await target.dispose();
  assert(point.distance <= 1 || empty);
  return { ...point, waitedMs: s.at() - start };
}

export async function fieldTap(s, point, label, track) {
  const step = { at: s.at(), action: label, ...point };
  s.result.steps.push(step);
  track?.taps.push(step);
  await s.page.touchscreen.tap(point.x, point.y);
  step.duration = s.at() - step.at;
}

export async function freeContact(s, label, options, expected) {
  const initial = ledger(s), start = s.result.apiRequests.length;
  if (typeof options === 'function') await options();
  else await fieldTap(s, await actualPoint(s, options), label);
  await nextFrame(s);
  const aim = lawn(s).getByText(/再点一次「.+」确认投掷大师球/);
  if (expected instanceof RegExp) await lawn(s).getByText(expected).first().waitFor();
  else await aim.waitFor({ state: expected === 'aim' ? 'visible' : 'hidden' });
  assert(!await fieldButtons(s).pc.isVisible());
  await s.shot(label);
  assert.deepEqual(ledger(s), initial);
  assert.equal(s.result.apiRequests.slice(start).filter(x => x.method === 'POST').length, 0);
  (s.result.zeroWrites ??= []).push({ label, at: s.at(), writes: 0, unchanged: true });
}

export async function waitCurrentTab(s, name) {
  const { nav } = await import('./run-recovery-state.mjs');
  await nav(s, name).and(s.page.locator('[aria-current="page"]')).waitFor();
  await nextFrame(s);
  assert.equal(await s.page.locator('[aria-current="page"]').count(), 1);
}
