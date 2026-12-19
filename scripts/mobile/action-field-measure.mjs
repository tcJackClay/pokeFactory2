// Independent, replayable reduction of user-visible geometry. Units are CSS
// pixels. Calculate from the icon's four measured edges on every frame.
import assert from 'node:assert/strict';
import { layouts } from './action-field-geometry.mjs';

export const assets = {
  safari: ['pokeball', '/cdn/pokeapi/items/poke-ball.png'],
  master: ['masterball', '/cdn/pokeapi/items/master-ball.png'],
  razz: ['sitrusberry', '/cdn/pokeapi/items/sitrus-berry.png'],
};
const scores = { excellent: 'Excellent! 1.8×', great: 'Great! 1.35×', nice: 'Nice!', miss: '被跳开躲掉了!' };
const width = r => r.right - r.left;
const height = r => r.bottom - r.top;
function center(rect, origin) {
  assert(rect && width(rect) > 0 && height(rect) > 0, 'A visible measurement was unavailable');
  return { x: (rect.left + rect.right) / 2 - origin.left, y: (rect.top + rect.bottom) / 2 - origin.top };
}
function requireBranch(matched, reason) {
  if (matched) return;
  const error = new Error(reason);
  error.name = 'NaturalRetry';
  throw error;
}
const length = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
const group = (rows, phase) => rows.filter(f => f.phase === phase);
const shift = (row, point) => ({ dx: row.x - point.x, dy: row.y - point.y });
const fitsSize = (row, size) => Math.abs(row.width - size) <= 0.2 && Math.abs(row.height - size) <= 0.2;
function clipping(rect, inner) {
  return { left: Math.max(0, inner.left - rect.left), right: Math.max(0, rect.right - inner.right),
    top: Math.max(0, inner.top - rect.top), bottom: Math.max(0, rect.bottom - inner.bottom) };
}
function boundarySamples(active, start) {
  const launch = [];
  const label = { badge: 0, text: 0, count: 0, badgeFrame: null, textFrame: null,
    x: 0, y: 0, separate: 0, minInset: null, flightOverlapFrames: [] };
  for (const f of active) {
    const { inner } = f.field;
    const { rating, icon } = f.shot;
    const here = center(icon, inner);
    const placed = { x: width(inner) / 2, y: height(inner) * 0.92 };
    if (f.frame === start.frame + launch.length && fitsSize({ width: width(icon), height: height(icon) }, 54)) {
      launch.push({ frame: f.frame, at: f.at, expected: placed, measured: here, ...shift(here, placed) });
    }
    if (rating) {
      label.count++;
      if (rating.separate) label.separate++;
      const inset = Math.min(rating.rect.left - inner.left, inner.right - rating.rect.right,
        rating.rect.top - inner.top, inner.bottom - rating.rect.bottom);
      label.minInset = Math.min(label.minInset ?? Infinity, inset);
      if (rating.text && f.shot.phase === 'flying' && rating.text.top < icon.bottom &&
        rating.text.bottom > icon.top && rating.text.left < icon.right && rating.text.right > icon.left)
        label.flightOverlapFrames.push(f.frame);
      for (const [kind, rect] of [['badge', rating.rect], ['text', rating.text]]) {
        if (!rect) continue;
        const overflow = clipping(rect, inner);
        const loss = Math.max(...Object.values(overflow));
        if (kind === 'text') {
          label.x = Math.max(label.x, overflow.left, overflow.right);
          label.y = Math.max(label.y, overflow.top, overflow.bottom);
        }
        if (loss > label[kind]) {
          label[kind] = loss;
          label[kind + 'Frame'] = f.frame;
        }
      }
    }
  }
  const stable = launch.length >= 2 && length(launch[0].measured, launch[1].measured) <= 0.2;
  return { launch: { stable, first: launch.slice(0, 3), samples: launch.length }, label };
}

export function measureLanding(trace, layout, entry) {
  const click = trace.clicks[0];
  assert(click && click.trusted && click.hit && click.target);
  const { inner, outer } = click.field;
  const tap = { x: click.x - inner.left, y: click.y - inner.top };
  const aim = click.actor.ring && center(click.actor.ring, inner);
  const sprite = center(click.actor.sprite, inner);
  const byTap = entry.result === 'miss' || entry.item === 'razz';
  const target = byTap ? tap : aim;
  assert(target);
  const rows = trace.frames.filter(f => f.shot).map(f => {
    const { shot, field } = f;
    const p = center(shot.icon, field.inner);
    return { frame: f.frame, at: f.at, phase: shot.phase, ...p, ...shift(p, target),
      width: width(shot.icon), height: height(shot.icon) };
  });
  const flight = group(rows, 'flying'), shake = group(rows, 'shaking');
  const final = group(rows, entry.result === 'miss' ? 'missed' : 'caught');
  const peaks = [];
  if (shake.length) {
    // Maximum measured y in each shake cycle is the lowest actual return
    // point. Never pick the frame whose center best matches a desired value.
    const from = shake[0].at, until = trace.frames.find(f => f.frame > shake.at(-1).frame)?.at;
    assert(until > from && entry.shakes > 0);
    for (let i = 0; i < entry.shakes; i++) {
      const cycle = shake.filter(f => Math.floor((f.at - from) * entry.shakes / (until - from)) === i);
      if (!cycle.length) continue;
      const lowest = cycle.reduce((a, b) => a.y >= b.y ? a : b);
      peaks.push({ ...lowest, n: i + 1, samples: cycle.length,
        verticalRange: lowest.y - Math.min(...cycle.map(f => f.y)) });
    }
  }
  const flightEnd = flight.at(-1);
  const beforeRelease = trace.release && flight.filter(f => f.frame < trace.release.frame).slice(-3);
  const ringMovement = trace.frames.filter(f => f.actor?.ring && aim && f.shot?.phase === 'flying')
    .map(f => length(aim, center(f.actor.ring, f.field.inner)));
  const measure = {
    ...boundarySamples(trace.frames.filter(f => f.shot), rows[0]),
    basis: byTap ? 'click' : 'ring-at-click', unit: 'CSS px', tolerance: 2,
    contact: { at: click.at, field: click.field, tap, aim, sprite, target, offset: length(tap, aim ?? sprite),
      ringFraction: aim ? aim.x / width(inner) : null, tapFraction: tap.x / width(inner), jump: aim ? aim.y - sprite.y : null,
      borderProjection: { dx: ((click.x - outer.left) / width(outer)) * width(inner) - tap.x,
        dy: ((click.y - outer.top) / height(outer)) * height(inner) - tap.y } },
    observedMotion: Math.max(0, ...ringMovement),
    flightFrames: flight.length, flightStart: flight[0], flightEnd,
    layout: { item: layout.item, live: !!layout.live, edge: layout.edge ? layout.side ?? 'either' : null },
    preRelease: beforeRelease, returns: peaks,
    terminalStart: final[0], terminalEnd: final.at(-1), lastIcon: rows.at(-1),
    firstAbsent: trace.frames.find(f => f.frame > rows.at(-1)?.frame)?.frame,
    rated: trace.frames.find(f => f.shot?.rating)?.shot.rating,
    sparkles: trace.frames.filter(f => f.shot?.star?.visible).length,
    delivered: entry.result, accuracy: entry.accuracy, item: entry.item,
  };
  const candidates = [flightEnd, ...(beforeRelease ?? []), ...peaks, ...final].filter(Boolean);
  measure.maxAbsoluteError = { x: Math.max(...candidates.map(f => Math.abs(f.dx))),
    y: Math.max(...candidates.map(f => Math.abs(f.dy))) };
  return measure;
}

export function verifyLanding(trace, name, media, entry, measure) {
  const layout = layouts[name];
  assert(layout && ['img', 'diamond'].includes(media));
  assert.equal(trace.clicks.length, 1);
  const click = trace.clicks[0], c = measure.contact;
  assert.equal(layout.item, entry.item);
  assert.deepEqual([click.x, click.y], [entry.point.x, entry.point.y]);
  assert.equal(trace.frames[0].frame, click.frame);
  assert(click.prior.length >= 2);
  assert.equal(!!c.aim, layout.item !== 'razz');
  assert.equal(!!entry.target, entry.result !== 'miss');
  assert.equal(measure.basis, layout.hop || layout.item === 'razz' ? 'click' : 'ring-at-click');
  assert(Object.values(c.field.border).every(n => n >= 0 && n <= 3));
  assert(c.field.client, 'Missing fractional field measurements');
  assert(Math.abs(width(c.field.inner) - c.field.client.width) <= 0.5);
  assert(Math.abs(height(c.field.inner) - c.field.client.height) <= 0.5);
  requireBranch(c.offset >= 7 && c.offset <= 46, 'Tap and target did not remain distinct at throw time');
  if (layout.hop) requireBranch(c.jump >= 12 && c.jump <= 16, 'The visible member was no longer airborne');
  else if (c.aim) requireBranch(Math.abs(c.jump) <= 1, 'Unexpected airborne target');
  if (layout.edge) requireBranch(Math.min(c.ringFraction, 1 - c.ringFraction) <= 0.18,
    'The moving target did not remain near the edge at the click');
  if (layout.side === 'left') requireBranch(c.ringFraction <= 0.15 && c.tapFraction <= 0.25,
    'The left-edge circle and finger did not both remain in the requested region');
  if (layout.side === 'right') requireBranch(c.ringFraction >= 0.85 && c.tapFraction >= 0.75,
    'The right-edge circle and finger did not both remain in the requested region');
  if (layout.moving) requireBranch(measure.observedMotion >= 6, 'No measurable movement after the throw');
  requireBranch(entry.accuracy === layout.accuracy, 'The selected throw grade did not occur');
  const active = trace.frames.filter(f => f.shot);
  assert(active.length > 2 && active[0].frame === click.frame);
  assert(measure.firstAbsent > measure.lastIcon.frame, 'Missing transition to the terminal notice');
  const first = active[0], [alt, path] = assets[layout.item];
  let decoded = false;
  for (const [i, frame] of active.entries()) {
    const f = frame.shot;
    assert.equal(frame.frame, first.frame + i, 'Projectile disappeared or returned in mid-flight');
    assert.equal(f.nodes, 1);
    assert(f.visible && f.intercept === false);
    assert.equal(f.media, media, 'Wrong projectile rendering path');
    if (media === 'img') {
      assert.equal(f.path, path);
      assert.equal(f.asset, alt);
      if (f.decoded) {
        decoded = true;
        assert.deepEqual(f.natural, [32, 32]);
      } else assert(!decoded && frame.at - first.at < 150, 'Missing image after decode');
    }
    const icon = center(f.icon, frame.field.inner);
    const size = { width: width(f.icon), height: height(f.icon) };
    if (f.phase === 'flying') {
      assert(size.width >= 39.8 && size.width <= 54.2 && Math.abs(size.width - size.height) <= 0.2,
        'Flight icon was not a 32px item scaled from 1.6875 to 1.25');
    } else assert(fitsSize(size, f.phase === 'caught' ? 35.2 : 32), 'Unexpected icon size after landing');
    const grade = layout.item === 'razz' ? null : scores[entry.accuracy];
    assert.equal(f.rating?.label ?? null, grade);
    if (f.rating) {
      assert(f.rating.visible);
      assert.equal(f.rating.count, 1, 'Expected a single rating');
      assert(f.rating.separate && !f.rating.interactive, 'Rating must not affect the icon or intercept input');
      assert(width(f.rating.rect) <= width(frame.field.inner), 'Rating box exceeds the whole field');
      assert(f.rating.text && width(f.rating.text) > 0 && height(f.rating.text) > 0,
        'Missing actual rating text edges');
      const { inner } = frame.field;
      const label = center(f.rating.rect, inner);
      // During the real 300 ms crossover the independent notice can move
      // from above the icon to below it. Compare the exact insets at rest.
      const atRest = i < 2 && measure.launch.stable || frame.frame >= measure.flightEnd.frame ||
        measure.preRelease?.some(r => r.frame === frame.frame);
      if (atRest) {
        const half = width(f.rating.rect) / 2;
        const start = i < 2 && measure.launch.stable;
        const anchorX = start ? width(inner) / 2 : c.target.x +
          (measure.basis === 'click' ? c.borderProjection.dx : 0);
        const expectedX = Math.max(8 + half, Math.min(width(inner) - 8 - half, anchorX));
        assert(Math.abs(label.x - expectedX) <= 1, 'Rating shifted farther than necessary');
        const top = f.rating.rect.top - inner.top;
        const bottom = f.rating.rect.bottom - inner.top;
        const anchorY = start ? height(inner) * 0.92 : c.target.y +
          (measure.basis === 'click' ? c.borderProjection.dy : 0);
        const above = anchorY - 32 - height(f.rating.rect);
        // Less than one pixel can be ambiguous around the 36px boundary
        // because field.clientHeight and the rendering surface can differ.
        const canAbove = above >= 35 && Math.abs(bottom - (anchorY - 32)) <= 1;
        const canBelow = above < 37 && Math.abs(top - (anchorY + 48)) <= 1;
        assert(canAbove || canBelow, 'Rating lost its protected vertical placement');
      }
    }
    assert.equal(!!f.star, f.phase === 'caught');
    if (f.star) {
      const spark = center(f.star.rect, frame.field.inner);
      assert(Math.abs(spark.x - icon.x) <= 2 && spark.y > icon.y);
    }
  }
  if (media === 'img') assert(decoded);
  assert.equal(!!measure.sparkles, entry.result === 'caught');
  assert(measure.label.x <= 0.25, 'Rating text was horizontally clipped');
  assert(measure.label.y <= 0.25, 'Rating text was vertically clipped');
  if (measure.label.count) assert(measure.label.minInset >= 7, 'Rating badge entered the 8px safe margin');
  requireBranch(measure.launch.stable, 'No stable launch pair. Inspect the launch screenshot and consecutive frames');
  for (const p of measure.launch.first.slice(0, 2))
    assert(Math.abs(p.dx) <= 2 && Math.abs(p.dy) <= 2, 'Projectile launched away from the field origin');
  assert(fitsSize(measure.flightEnd, 40), 'Fully landed icon should be 40 CSS px');
  assert(measure.flightFrames >= 3 && measure.flightStart && measure.flightEnd);
  assert(length(measure.flightStart, measure.flightEnd) > 10, 'No actual flight measured');
  if (layout.live) assert(!trace.release && !entry.measuredDelay);
  else {
    assert(trace.release && trace.release.at - click.at >= 600 && entry.measuredDelay >= 600);
    assert.equal(measure.preRelease.length, 3);
    for (const p of measure.preRelease) {
      assert(p.at - click.at > 350 && length(p, measure.flightEnd) <= 0.2,
        'Late flight was still moving while awaiting the service result');
    }
  }
  assert.equal(measure.returns.length, entry.shakes ?? 0);
  for (const p of measure.returns) {
    requireBranch(p.samples >= 3 && p.verticalRange >= 1, 'Insufficient frames to identify a bounce return');
  }
  if (entry.result === 'caught' || entry.result === 'miss') {
    assert(measure.terminalEnd.frame > measure.terminalStart.frame);
  }
  assert(measure.maxAbsoluteError.x <= 2 && measure.maxAbsoluteError.y <= 2,
    'Measured projectile center differs from the throw position by more than 2 CSS px');
  if (layout.result) requireBranch(entry.result === layout.result, 'Requested landing result did not occur');
}
