// Pure measurement checks. Synthetic boxes are never browser results.
import assert from 'node:assert/strict';
import test from 'node:test';
import { inflateSync } from 'node:zlib';
import { layouts } from './action-field-geometry.mjs';
import { assets, measureLanding, verifyLanding } from './action-field-measure.mjs';
import { calibrationPNG, selectLanding } from './action-field-landing.mjs';

test('the original 32 plus 8 left/right geometry rows exercise each item as both real fallback and decoded test image', () => {
  assert.equal(selectLanding([]).length, 40);
  for (const [w, h] of [[360, 640], [390, 844]]) for (const media of ['img', 'diamond']) {
    const group = selectLanding(['--width=' + w, '--media=' + media]);
    assert.equal(group.length, 10);
    assert.equal(group.filter(r => !layouts[r.name].side).length, 8);
    assert.deepEqual(group.map(r => r.name), Object.keys(layouts));
    assert(group.every(r => r.media === media && r.viewport.height === h && r.viewport.width === w));
  }
  for (const invalid of [['--build=true'], ['--media=remote'], ['--only=berry,berry'],
    ['--width=375'], ['--only=constructor'], ['--only=edge', '--only=hop'], ['--host=http://other']])
    assert.throws(() => selectLanding(invalid));
  const png = calibrationPNG();
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [32, 32]);
  assert.equal(png.toString('ascii', 37, 41), 'IDAT');
  const data = inflateSync(png.subarray(41, 41 + png.readUInt32BE(33)));
  assert.equal(data.length, 32 * 97);
  assert.deepEqual([...data.subarray(1, 4)], [0, 255, 255]);
  assert.deepEqual([...data.subarray(46, 49)], [12, 12, 12]);
});

const rect = (x, y, size = 32) => ({
  left: x - size / 2, right: x + size / 2, top: y - size / 2, bottom: y + size / 2,
});
function sample(name = 'edge', media = 'img') {
  const layout = layouts[name], { item, accuracy, hop, offset } = layout;
  const result = layout.result ?? 'broke_free';
  const shakes = result === 'caught' ? 3 : result === 'broke_free' ? 1 : result === 'miss' ? 0 : undefined;
  const [asset, path] = assets[item];
  const score = { excellent: 'Excellent! 1.8×', great: 'Great! 1.35×', nice: 'Nice!', miss: '被跳开躲掉了!' };
  const aim = layout.side === 'right' ? 305 : layout.side === 'left' ? 55 : 64;
  const x = aim + (layout.side === 'right' ? -offset : offset), y = 184, target = hop || item === 'razz' ? x : aim;
  const click = { at: 0, frame: 3, x, y, prior: [{}, {}], trusted: true, target: true, hit: true,
    field: { outer: { left: 12, top: 95, right: 348, bottom: 404 },
      inner: { left: 14, top: 97, right: 346, bottom: 402 },
      client: { width: 332, height: 305 }, border: { left: 2, top: 2, right: 2, bottom: 2 } },
    actor: { sprite: rect(aim, y - (hop ? 14 : 0), 56), ring: item === 'razz' ? null : rect(aim, y, 34) } };
  const frames = [];
  const add = (phase, cx, cy, at) => {
    const actor = { ring: item === 'razz' ? null : rect(81, y, 23) };
    const badgeX = hop && at > 30 ? 14 + (x - 12) * 332 / 336 : cx;
    const caption = (phase === 'shaking' ? y : cy) - 38;
    const size = phase === 'flying' ? at < 30 ? 54 : 40 : phase === 'caught' ? 35.2 : 32;
    const shot = phase ? { phase, media, visible: true, nodes: 1, icon: rect(cx, cy, size),
      decoded: media === 'img', natural: [32, 32], asset, path, intercept: false,
      rating: item === 'razz' ? null : { visible: true, count: 1, separate: true, interactive: false,
        rect: rect(badgeX, caption, 12), text: rect(badgeX, caption, 9), label: score[accuracy] },
      star: phase === 'caught' ? { visible: true, rect: rect(cx, cy + 28, 16) } : null } : null;
    frames.push({ shot, frame: frames.length + 3, field: click.field, actor, at });
  };
  for (const at of [12, 28]) add('flying', 180, 377.6, at);
  for (const at of [370, 400, 440]) add('flying', target, y, at);
  for (let i = 0; i < (shakes ?? 0); i++) for (const [j, drop] of [8, 0, 7].entries())
    add('shaking', target, y - drop, 770 + i * 270 + j * 90);
  if (result === 'caught' || result === 'miss') {
    for (const at of [1580, 1680]) add(hop ? 'missed' : 'caught', target, y, at);
  }
  add(null, 0, 0, result === 'broke_free' ? 1040 : 1740);
  const trace = { clicks: [click], frames, release: layout.live ? undefined : { at: 655, frame: 8 } };
  const entry = { item, accuracy, result, shakes, target: !hop, point: { x, y }, measuredDelay: layout.live ? 0 : 650 };
  const measure = () => measureLanding(trace, layout, entry);
  const verify = () => verifyLanding(trace, name, media, entry, measure());
  return { trace, entry, verify, measure };
}

test('launch ring differs from tap, avatar, later target location and elevated bounce', () => {
  for (const { name, media } of selectLanding(['--width=360'])) {
    const { verify, measure } = sample(name, media);
    verify();
    const m = measure();
    assert.deepEqual(m.maxAbsoluteError, { x: 0, y: 0 });
    const edge = { 'edge-left': 41, 'edge-right': 291 }[name];
    assert.equal(m.contact.target.x, edge ?? (['hop', 'berry', 'live-berry'].includes(name) ? 50 + layouts[name].offset : 50));
    if (m.item !== 'razz') assert.equal(m.observedMotion, Math.abs(67 - m.contact.aim.x));
    if (m.returns.length) assert(m.returns.every(p => p.verticalRange === 8));
  }
});

test('the actual icon edges, not the label, enclosing layer or a favorable bounce frame, decide the result', () => {
  for (const [dx, dy, good] of [[2, -2, true], [2.01, 0, false], [0, -2.01, false],
    [-46, -18, false], [-18, -18, false], [-46, -36, false]]) {
    const { trace, verify, measure } = sample('edge');
    for (const f of trace.frames.filter(f => f.shot)) {
      const b = f.shot.icon;
      b.left += dx;
      b.right += dx;
      b.top += dy;
      b.bottom += dy;
    }
    const report = measure();
    assert(Math.abs(report.maxAbsoluteError.x - Math.abs(dx)) < 0.001);
    assert(Math.abs(report.maxAbsoluteError.y - Math.abs(dy)) < 0.001);
    if (good) verify();
    else assert.throws(verify);
  }
  const { trace, verify } = sample();
  for (const f of trace.frames.filter(f => f.shot?.phase === 'shaking')) {
    // One intermediate frame now happens to hit the target. The actual
    // return point is nevertheless 8px too low and must fail.
    f.shot.icon.top += 8;
    f.shot.icon.bottom += 8;
  }
  assert.throws(verify, /projectile center/);
});

test('invalid media, missing feedback, tracking a moving actor and an incorrect click cannot pass', () => {
  for (const damage of [
    t => { t.frames[3].shot.media = 'diamond'; },
    t => { t.frames[3].shot.decoded = false; },
    t => { t.frames[3].shot.path = assets.razz[1]; },
    t => { t.frames[3].shot.visible = false; },
    t => { t.frames[3].shot.intercept = true; },
    t => { t.frames[3].shot.rating = null; },
    t => { t.frames[3].shot.icon = rect(81, 184); },
    t => { t.frames.at(-2).shot.star = null; },
    t => { t.clicks[0].hit = false; },
    t => { t.clicks[0].actor.ring = null; },
    t => { t.clicks[0].actor.ring = rect(t.clicks[0].x, 184); },
  ]) {
    const { trace, verify } = sample();
    damage(trace);
    assert.throws(verify);
  }
  const hop = sample('hop');
  hop.trace.clicks[0].actor.sprite = rect(64, 184, 56);
  assert.throws(hop.verify, { name: 'NaturalRetry' });
});

test('design sizes, text clipping, and a stable 50% / 92% origin are independent of the terminal value', () => {
  for (const media of ['diamond', 'img']) {
    for (const [change, reason] of [
      [t => { for (const f of t.frames.filter(f => f.shot)) {
        const r = f.shot.icon;
        f.shot.icon = rect((r.left + r.right) / 2, (r.top + r.bottom) / 2, 0.02);
      } }, /Flight icon/],
      [t => { t.frames.at(-2).shot.icon = rect(64, 184, 32); }, /Unexpected icon size/],
      [t => { t.frames.at(-2).shot.rating.rect = rect(64, 153, 400); }, /Rating box/],
      [t => { t.frames.at(-2).shot.rating.text = rect(64, 153, 104); }, /Rating text/],
      [t => { for (const f of t.frames.slice(0, 2)) {
        f.shot.icon = rect(80, 377.6, 54);
      } }, /launched away/],
      [t => { t.frames[0].shot.icon = rect(80, 377.6, 54);
        t.frames[0].shot.rating.rect = rect(80, 339.6, 12); }, { name: 'NaturalRetry' }],
    ]) {
      const { trace, verify } = sample('edge', media);
      change(trace);
      assert.throws(verify, reason);
    }
    // The separate rating must fit the approved margin even if words fit.
    const { trace, verify, measure } = sample('edge', media);
    trace.frames.at(-2).shot.rating.rect = { left: 12, right: 116, top: 140, bottom: 152 };
    assert.equal(measure().label.badge, 2);
    assert.equal(measure().label.text, 0);
    assert.throws(verify);
  }
});

test('a generic edge does not cover either named side and a right-edge trace cannot be counted for the left', () => {
  for (const [name, required] of [['edge', 'edge-left'], ['edge-right', 'edge-left'], ['edge-left', 'edge-right']]) {
    const { trace, entry, measure } = sample(name);
    assert.throws(() => verifyLanding(trace, required, 'img', entry, measure()), { name: 'NaturalRetry' });
  }
});

test('the rating has its own bounds, only necessary edge shift, and stays readable vertically', () => {
  for (const media of ['diamond', 'img']) {
    for (const name of ['edge-left', 'edge-right']) {
      const { trace, verify } = sample(name, media);
      const c = trace.frames.at(-2).shot.rating;
      const x = name === 'edge-left' ? 67 : 293;
      c.rect = { left: x - 45, right: x + 45, top: 133, bottom: 152 };
      c.text = { left: x - 37, right: x + 37, top: 135, bottom: 149 };
      verify();
      c.rect.left += 2;
      c.rect.right += 2;
      assert.throws(verify, /shifted farther/);
    }
    for (const damage of [
      r => { r.count = 2; },
      r => { r.interactive = true; },
      r => { r.separate = false; },
      r => { r.text.top = 90; },
      r => { r.text.bottom = 405; },
      r => { r.rect.left += 3; r.rect.right += 3; },
      r => { r.rect.top -= 4; r.rect.bottom -= 4; },
    ]) {
      const { trace, verify } = sample('edge', media);
      damage(trace.frames.at(-2).shot.rating);
      assert.throws(verify);
    }
  }
});

test('near the top field status, the rating may move below the throw but cannot cover the star', () => {
  const { trace, verify } = sample('edge', 'img');
  const adjust = r => { r.top -= 24; r.bottom -= 24; };
  trace.clicks[0].actor = { ring: rect(64, 160, 34), sprite: rect(64, 160, 56) };
  for (const f of trace.frames.slice(2, -1)) {
    adjust(f.shot.icon);
    if (f.shot.star) adjust(f.shot.star.rect);
    f.shot.rating.rect = rect(64, 214, 12);
    f.shot.rating.text = rect(64, 214, 9);
  }
  verify();
  trace.frames.at(-2).shot.rating.rect = rect(64, 182, 12);
  assert.throws(verify, /protected vertical placement/);
});
