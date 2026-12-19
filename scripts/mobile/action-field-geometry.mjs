// B03 §6.4. Record actual rAFs and the click that supplied the throw.
// No transforms, outer throw-box measurements, injected game state, React
// references, clocks or coordinates from the server are read or changed.
import assert from 'node:assert/strict';
import { lawn } from './action-field-point.mjs';

export const layouts = {
  edge: { kind: 'throw', item: 'master', accuracy: 'excellent', result: 'caught', offset: 25, edge: true },
  'edge-left': { kind: 'throw', item: 'master', accuracy: 'excellent', result: 'caught',
    offset: 25, edge: true, side: 'left' },
  'edge-right': { kind: 'throw', item: 'master', accuracy: 'excellent', result: 'caught',
    offset: 25, edge: true, side: 'right' },
  moving: { kind: 'throw', item: 'master', accuracy: 'excellent', result: 'caught', offset: 16, moving: true },
  short: { kind: 'roll', item: 'safari', accuracy: 'nice', result: 'broke_free', offset: 40, still: true },
  medium: { kind: 'roll', item: 'safari', accuracy: 'great', offset: 28, still: true },
  hop: { kind: 'roll', item: 'safari', accuracy: 'miss', result: 'miss', offset: 23, hop: true },
  berry: { kind: 'feed', item: 'razz', accuracy: 'nice', result: 'calmed', offset: 32 },
  'live-ball': { kind: 'throw', item: 'master', accuracy: 'excellent', result: 'caught', offset: 23, live: true },
  'live-berry': { kind: 'feed', item: 'razz', accuracy: 'nice', result: 'calmed', offset: 31, live: true },
};

export async function trackLanding(s, name) {
  const layout = layouts[name];
  assert(layout);
  const handle = await lawn(s).evaluateHandle((field, scene) => {
    const start = performance.now();
    const now = () => Math.round((performance.now() - start) * 100) / 100;
    function bounds(el) {
      if (!el) return null;
      const { left, right, top, bottom } = el.getBoundingClientRect();
      return { left, right, top, bottom };
    }
    const cx = r => (r.left + r.right) / 2;
    const cy = r => (r.top + r.bottom) / 2;
    function fieldBounds() {
      const outer = bounds(field);
      // Measure the painted, inset field surface. clientHeight rounds to
      // whole pixels, losing fractional pixels on these mobile viewports.
      const inner = bounds(field.querySelector(':scope > img.inset-0'));
      const client = { width: field.clientWidth, height: field.clientHeight };
      return { outer, inner, client, border: { left: inner.left - outer.left, top: inner.top - outer.top,
        right: outer.right - inner.right, bottom: outer.bottom - inner.bottom } };
    }
    const visible = el => el && el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
    function actor() {
      const list = field.querySelectorAll(':scope > div.will-change-transform');
      if (list.length !== 1 || !visible(list[0])) return null;
      const marker = list[0].querySelector(':scope > .rounded-full > .rounded-full');
      const avatar = list[0].querySelector(':scope > .will-change-transform > :first-child');
      // Either a decoded member or the visible numbered placeholder. The
      // jumping offset is measured against the displayed shrinking ring.
      const sprite = visible(avatar) ? bounds(avatar) : null;
      const ring = visible(marker) ? bounds(marker) : null;
      return { ring, sprite };
    }
    function projectile() {
      const layer = [...field.querySelectorAll(':scope > .z-30')].find(el =>
        el.querySelector('.mx-auto.h-9.w-9'));
      if (!layer) return null;
      const nodes = [...layer.querySelectorAll('img,span')].filter(el =>
        el instanceof HTMLImageElement || el.textContent.trim() === '◆');
      const icon = nodes.length === 1 ? nodes[0] : null;
      const image = icon instanceof HTMLImageElement;
      const leaf = icon?.parentElement;
      const star = layer.querySelector('svg');
      // The badge may be a separate, horizontally constrained overlay.
      // Find the actual text wherever it is painted within the field.
      const ratings = [];
      const walker = document.createTreeWalker(field, NodeFilter.SHOW_TEXT);
      let part;
      while ((part = walker.nextNode())) {
        if (/^(Nice!|Great!|Excellent!|被跳开躲掉了)/.test(part.nodeValue.trim())) ratings.push(part);
      }
      const word = ratings[0];
      const rating = word?.parentElement?.closest('.wf-keep-white') ?? word?.parentElement;
      const words = document.createRange();
      if (word) words.selectNodeContents(word);
      const label = word?.nodeValue.trim();
      const opinion = !rating ? null : ['Nice!', 'Great! 1.35×', 'Excellent! 1.8×', '被跳开躲掉了!']
        .includes(label) ? label : 'other';
      const badge = bounds(rating);
      const b = bounds(icon);
      const phase = leaf?.classList.contains('animate-bounce') ? 'shaking'
        : leaf?.classList.contains('scale-110') ? 'caught'
        : leaf?.classList.contains('opacity-45') ? 'missed' : 'flying';
      return { phase, icon: b, visible: !!visible(icon), nodes: nodes.length,
        media: !icon ? 'missing' : image ? 'img' : 'diamond',
        ...(image ? { decoded: icon.complete && icon.naturalWidth > 0 && icon.naturalHeight > 0,
          natural: [icon.naturalWidth, icon.naturalHeight],
          asset: ['pokeball', 'masterball', 'sitrusberry'].includes(icon.alt) ? icon.alt : 'other',
          path: /^\/cdn\/pokeapi\/items\/(poke-ball|master-ball|sitrus-berry)\.png$/.test(new URL(icon.src).pathname)
            ? new URL(icon.src).pathname : 'other' } : {}),
        rating: rating ? { label: opinion, count: ratings.length, visible: !!visible(rating),
          interactive: rating.contains(document.elementFromPoint(cx(badge), cy(badge))),
          separate: !layer.contains(rating), rect: badge, text: bounds(words) } : null,
        star: star ? { visible: !!visible(star), rect: bounds(star) } : null,
        intercept: b ? layer.contains(document.elementFromPoint(cx(b), cy(b))) : null };
    }
    let click, release, frame, index = 0;
    const frames = [], history = [], clicks = [];
    const receive = event => {
      const el = document.elementFromPoint(event.clientX, event.clientY);
      const sample = { at: now(), frame: index, x: event.clientX, y: event.clientY, trusted: event.isTrusted,
        target: event.target === field, hit: el === field, field: fieldBounds(), actor: actor(),
        prior: history.slice(-4) };
      clicks.push(sample);
      click ??= sample;
    };
    document.addEventListener('click', receive, { capture: true, passive: true });
    function sample() {
      const at = now();
      if (click) frames.push({ at, frame: index, field: fieldBounds(), actor: actor(), shot: projectile() });
      else {
        history.push({ at, frame: index, actor: actor() });
        if (history.length > 6) history.shift();
      }
      index++;
      frame = requestAnimationFrame(sample);
    }
    frame = requestAnimationFrame(sample);

    function candidate() {
      const current = actor(), a = current?.ring ?? current?.sprite;
      if (!a || !current.sprite || (!current.ring && scene.item !== 'razz')) return null;
      const points = history.slice(-4).map(h => h.actor?.ring ?? h.actor?.sprite);
      if (points.length !== 4 || points.some(p => !p)) return null;
      const joins = points.map(p => Math.hypot(cx(a) - cx(p), cy(a) - cy(p)));
      const motion = Math.max(...joins);
      if (scene.still && motion > 0.2 || scene.moving && (motion < 2 || motion > 14)) return null;
      const jump = cy(a) - cy(current.sprite);
      if (scene.hop ? jump < 12 : Math.abs(jump) > 1) return null;
      if (scene.accuracy === 'great' && (a.right - a.left < 31 || a.right - a.left > 37)) return null;
      const f = fieldBounds().inner;
      const pos = (cx(a) - f.left) / (f.right - f.left);
      if (scene.edge && pos > 0.16 && pos < 0.84) return null;
      if (scene.side === 'left' && pos > 0.135 || scene.side === 'right' && pos < 0.865) return null;
      const x = Math.round(cx(a) + (pos > 0.5 ? -1 : 1) * scene.offset);
      const y = Math.round(cy(a));
      if (document.elementFromPoint(x, y) !== field || document.elementFromPoint(cx(a), cy(a)) !== field)
        return null;
      return { x, y, cx: cx(a), cy: cy(a), jump, motion, pos, distance: Math.hypot(x - cx(a), y - cy(a)) };
    }
    return {
      point: async () => {
        const deadline = now() + 105000;
        while (now() < deadline) {
          const p = candidate();
          if (p) return { ...p, waitedMs: now() };
          await new Promise(resolve => requestAnimationFrame(resolve));
        }
        return null;
      },
      release: () => { release = { at: now(), frame: index }; },
      stop: () => {
        cancelAnimationFrame(frame);
        document.removeEventListener('click', receive, true);
        return { clicks, release, frames };
      },
    };
  }, layout);
  return {
    delay: !layout.live,
    async point() {
      const p = await handle.evaluate(t => t.point());
      assert(p, 'No visibly distinct target at the requested position');
      return p;
    },
    release: () => handle.evaluate(t => t.release()),
    async stop() {
      try { return await handle.evaluate(t => t.stop()); }
      finally { await handle.dispose(); }
    },
  };
}
