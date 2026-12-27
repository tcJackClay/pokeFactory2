import { at, bolt, burst, dot, light, polygon, ring, star, TAU, type Brush } from './primitives';
import { easeOut, ramp, type Frame, type Scene, type Track } from './timeline';

type Choreography = (ctx: Brush, scene: Scene, track: Track, frame: Frame) => void;

function speedLines(ctx: Brush, length: number, gap: number, color: string) {
  for (let i = -1; i < 2; i++) {
    const y = i * gap;
    polygon(ctx, i ? color : '#fff', [-length * (i ? 0.77 : 1), y * 1.7, 0, y - 2.6, 0, y + 2.6]);
  }
}

const tackle: Choreography = (ctx, scene, track, f) => {
  const t = ramp(f.windup, 0.29, 1);
  if (!t) return;
  at(ctx, track.from, track.angle);
  ctx.translate(track.distance * t ** 1.5, 0);
  ctx.scale(scene.scale, scene.scale);
  const reach = easeOut(f.tail);
  ctx.globalAlpha *= 1 - f.tail;
  if (f.tail < 0.4) {
    ctx.save();
    ctx.globalAlpha *= t * (1 - f.tail * 2.5);
    speedLines(ctx, Math.min(105, track.distance * t), 12, '#7dd3fc');
    for (let i = 0; i < 3; i++) {
      const x = -i * 9;
      ctx.beginPath();
      ctx.moveTo(x - 11, -21);
      ctx.lineTo(x, 0);
      ctx.lineTo(x - 11, 21);
      light(ctx, i ? '#63d9ef' : '#ffdb7d', 5 - i, '#fff', false);
    }
    ctx.restore();
  }
  if (!f.landed) return;
  ring(ctx, reach * 10, 0, 4 + 12 * reach, 18 + 42 * reach, '#bdf9ff', 4 - 3 * f.tail);
  burst(ctx, f.tail, '#ffdb7d', scene.lowPower ? 5 : 11, 43);
};

// Three interleaved forearm shadows but just one contact pulse, at the final fist.
const closeCombat: Choreography = (ctx, scene, track, f) => {
  at(ctx, track.to, track.angle, scene.scale);
  for (let i = 0; i < 3; i++) {
    const last = i === 2;
    const sign = i === 0 ? -1 : 1;
    const u = last ? ramp(f.windup, 0.6, 1) : ramp(f.windup, 0.13 + i * 0.22, 0.53 + i * 0.22);
    const alpha = last
      ? ramp(u, 0, 0.32) * (1 - ramp(f.tail, 0.16, 0.6))
      : ramp(u, 0, 0.4) * (1 - ramp(f.windup, 0.61 + i * 0.23, 1.03 + i * 0.1)) * (1 - ramp(f.tail, 0, 0.3));
    if (alpha < 0.01) continue;
    const pull = last ? easeOut(ramp(f.tail, 0.12, 0.62)) * 28 : 0;
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.translate(-Math.min(track.distance * 0.45, 105) * (1 - u ** 1.4) - 14 - pull, last ? 0 : sign * (29 - 11 * u));
    ctx.rotate(last ? -0.05 : sign * -0.33);
    if (!last) ctx.scale(0.76, 0.76);
    speedLines(ctx, 90, 8, '#ffb352');
    polygon(ctx, '#9c3425', [-30, -12, -17, -11, -7, 11, -28, 13]);
    polygon(ctx, '#ffe6a1', [-27, -12, -23, -12, -20, 13, -24, 13]);
    polygon(ctx, '#e75c2b', [-20, -9, -7, -17, 12, -15, 18, -10, 18, 10, 9, 15, -9, 14, -18, 8]);
    ctx.strokeStyle = '#ffefb6';
    ctx.lineWidth = 2;
    ctx.stroke();
    polygon(ctx, '#ffae45', [-17, -8, -6, -15, 12, -13, 16, -8, 16, 4, -5, 6]);
    for (let j = 0; j < 3; j++) {
      ctx.fillStyle = '#a6402b';
      ctx.fillRect(8, -9 + j * 5, 9, 1.8);
    }
    polygon(ctx, '#ffcd69', [-6, 1, 6, 2, 8, 8, -6, 9, -12, 5]);
    ctx.restore();
  }
  if (f.landed) burst(ctx, f.tail, '#ffb83e', scene.lowPower ? 6 : 13, 46);
};

const gigatonHammer: Choreography = (ctx, scene, track, f) => {
  const { windup, tail } = f;
  const lift = easeOut(ramp(windup, 0.02, 0.49));
  const drop = ramp(windup, 0.64, 1) ** 2;
  const swing = 1.06 * lift * (1 - drop);
  // Keep the raised head inside short, wide stages. Include its rotated corner.
  const scale = Math.max(0.25, Math.min(scene.scale, track.to.y / 60));
  at(ctx, track.to, 0, scale);
  if (track.from.x > track.to.x) ctx.scale(-1, 1);

  if (lift > 0 && tail < 0.65) {
    const arm = Math.max(14, Math.min(68, (track.to.y / scale - 46) / Math.sin(1.06)));
    const x = arm * (Math.cos(swing) - 1) - 60 * (1 - lift);
    const bounce = 7 * Math.sin(Math.PI * ramp(tail, 0, 0.48));
    ctx.save();
    ctx.globalAlpha *= lift * (1 - ramp(tail, 0.18, 0.65));
    ctx.translate(x, -arm * Math.sin(swing) - 8 - bounce);
    ctx.rotate(-swing * 0.45);
    if (!scene.lowPower && drop > 0 && !f.landed) {
      speedLines(ctx, 64, 8, '#ffbd6e');
      for (const side of [-1, 1]) {
        polygon(ctx, '#ffe58d', [side * 24, 0, side * 29, -56 * drop, side * 32, 1]);
      }
    }
    ctx.fillStyle = '#743d54';
    ctx.fillRect(-105, -5, 89, 11);
    ctx.fillStyle = '#ffd788';
    ctx.fillRect(-104, -4, 82, 4);
    for (let i = 0; i < 4; i++) ctx.fillRect(-101 + i * 8, -6, 3, 13);
    polygon(ctx, '#563954', [-34, -13, -29, -19, 27, -19, 35, -12, 35, 13, 27, 19, -29, 19, -34, 13]);
    ctx.strokeStyle = '#ffe2aa';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#9f6572';
    ctx.fillRect(-33, -10, 67, 18);
    ctx.fillStyle = '#eda690';
    ctx.fillRect(-31, -13, 62, 5);
    for (const x of [-26, 21]) {
      ctx.fillStyle = '#ffb84f';
      ctx.fillRect(x, -17, 5, 34);
      ctx.fillStyle = '#fff0b9';
      ctx.fillRect(x, -16, 2, 17);
    }
    polygon(ctx, '#ffb647', [-11, 0, 0, -11, 11, 0, 0, 11]);
    star(ctx, 0, 0, 8);
    ctx.restore();
  }
  if (!f.landed) return;
  const radius = 12 + 75 * easeOut(tail);
  ctx.translate(0, 21);
  ctx.globalAlpha *= 1 - tail ** 2;
  ring(ctx, 0, 0, radius, radius * 0.21, '#ffe4aa', 4 - tail * 3);
  for (const s of [-1, 1]) {
    const dx = s * radius;
    polygon(ctx, '#4a2a42', [0, 0, dx * 0.5, 5, dx * 0.58, -3, dx, 7, dx * 0.56, 2, dx * 0.49, 10, 0, 5]);
    const stones = scene.lowPower ? 2 : 5;
    for (let i = 0; i < stones; i++) {
      const x = s * (13 + (20 + i * 16) * tail);
      const y = 225 * tail * tail - (117 + i * 20) * tail;
      if (y > 8) continue;
      polygon(ctx, i % 2 ? '#ffd892' : '#be7565', [x - 5, y, x - 1, y - 7, x + 4, y - 2, x + 3, y + 4]);
    }
  }
  burst(ctx, tail, '#ffc85a', scene.lowPower ? 5 : 10, 32);
};

const hydroPump: Choreography = (ctx, scene, track, f) => {
  const { windup, tail } = f;
  const lead = ramp(windup, 0.24, 1);
  const back = ramp(tail, 0.18, 0.69);
  const phase = (windup + tail) * 8;
  const d = track.distance;
  const mouth = Math.min(25 * scene.scale, d * 0.21);
  const end = mouth + (d - mouth) * lead;
  const start = mouth + (d - mouth) * back;
  if (end > start) {
    ctx.save();
    at(ctx, track.from, track.angle);
    const radius = (6 + 10 * Math.min(1, lead * 2)) * scene.scale;
    ctx.globalAlpha *= 1 - ramp(back, 0.52, 1);
    ctx.beginPath();
    ctx.moveTo(start, 0);
    ctx.lineTo(end, 0);
    light(ctx, '#2072d9', radius * 1.9, '#aefcff', !scene.lowPower);
    for (const s of [-1, 1]) {
      ctx.beginPath();
      for (let i = 0; i <= 16; i++) {
        const x = start + (end - start) * i / 16;
        const y = s * radius * (0.66 + 0.18 * Math.sin(x * 0.071 - phase));
        ctx.lineTo(x, y);
      }
      ctx.strokeStyle = '#55e3ff';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    if (!scene.lowPower) {
      for (let x = start + phase * 5 % 42; x < end; x += 42) {
        ring(ctx, x, 0, 4, radius, '#d5ffff', 1.5);
      }
    }
    ring(ctx, end, 0, 7, radius * 1.1, '#fff', 3);
    ctx.restore();
  }
  if (!f.landed) return;
  at(ctx, track.to, 0, scene.scale);
  const count = scene.lowPower ? 6 : 13;
  ctx.globalAlpha *= 1 - tail ** 2;
  for (let i = 0; i < count; i++) {
    const a = track.angle + (i / (count - 1) - 0.5) * 3.85;
    const speed = 64 + i % 4 * 14;
    const vx = Math.cos(a) * speed, vy = Math.sin(a) * speed;
    const x = vx * tail, y = vy * tail + 79 * tail * tail;
    const r = (5.6 - i % 3) * (1 - tail * 0.6);
    ctx.beginPath();
    ctx.moveTo(x - vx * 0.1, y - (vy + 158 * tail) * 0.1);
    ctx.lineTo(x, y);
    light(ctx, '#54ccff', r * 1.8, '#fff', false);
    dot(ctx, x, y, r, '#89ecff');
    dot(ctx, x, y - 1, r * 0.54, '#fff');
  }
  ring(ctx, 0, 0, 6 + tail * 26, 6 + tail * 26, '#eaffff', 2);
};

const spacialRend: Choreography = (ctx, scene, track, f) => {
  const p = ramp(f.windup, 0.22, 1);
  if (!p) return;
  at(ctx, track.to, track.from.x < track.to.x ? -0.93 : 0.93, scene.scale);
  const open = Math.sin(Math.PI * ramp(f.tail, 0, 0.76));
  const space = Math.max(0, Math.min(track.to.y, scene.height - track.to.y) - 6);
  const edge = Math.min(78, space / (Math.sin(0.93) * scene.scale)) * (1 - ramp(f.tail, 0.65, 0.88));
  const tip = edge * (p * 2 - 1);
  if (edge > 0) {
    ctx.save();
    ctx.globalAlpha *= ramp(p, 0, 0.24);
    ctx.beginPath();
    ctx.moveTo(-edge, 0);
    ctx.lineTo(tip, 0);
    light(ctx, '#df66ff', 5 + open * 5);
    if (open > 0) {
      ctx.beginPath();
      ctx.moveTo(-edge, 0);
      ctx.quadraticCurveTo(-8, -50 * open, edge, 0);
      ctx.quadraticCurveTo(22, 46 * open, -edge, 0);
      ctx.fillStyle = '#130c38';
      ctx.fill();
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(-edge, 0);
        ctx.quadraticCurveTo(s < 0 ? -8 : 22, (s < 0 ? -50 : 46) * open, edge, 0);
        light(ctx, s < 0 ? '#b786ff' : '#53efff', 4);
      }
      star(ctx, 0, 0, 12 * open, '#ffcbfc');
    } else {
      star(ctx, tip, 0, 8);
    }
    ctx.restore();
  }
  if (!f.landed) return;
  const reach = easeOut(f.tail);
  ctx.globalAlpha *= 1 - f.tail ** 3;
  const count = scene.lowPower ? 4 : 10;
  for (let i = 0; i < count; i++) {
    const x = (i / count - 0.46) * 120;
    const y = (i % 2 ? -1 : 1) * (22 + i % 3 * 11) * reach;
    polygon(ctx, i & 1 ? '#c6baff' : '#b5fcff', [x - 9, y, x + 6, y - 1, x - 1, y + 3]);
  }
};

const dracoMeteor: Choreography = (ctx, scene, track, f) => {
  at(ctx, track.to, 0, scene.scale);
  const dir = track.to.x > track.from.x ? 1 : -1;
  const count = scene.lowPower ? 3 : 5;
  for (let i = count - 1; i >= 0; i--) {
    const start = 0.14 + i * 0.082;
    const end = 1 + i * 0.073;
    const p = ramp(f.windup + f.tail, start, end);
    if (p <= 0 || p >= 1) continue;
    const rise = (track.to.y / scene.scale + 18) * (1 - p ** 1.42);
    const offset = i === 0 ? 0 : (i % 2 ? 1 : -1) * (18 + i * 7);
    const x = offset - dir * rise * 0.52;
    ctx.save();
    ctx.translate(x, -rise);
    ctx.rotate(Math.atan2(1, dir * 0.52));
    const r = i ? 7 : 14;
    polygon(ctx, '#cb5eff', [-r * 6.5, 0, -r * 0.6, -r * 1.2, r, 0, -r * 0.6, r * 1.2]);
    polygon(ctx, '#ffd96b', [-r * 4.8, 0, 0, -r, r, 0, 0, r]);
    dot(ctx, 0, 0, r, '#fc8240');
    dot(ctx, 1, 0, r * 0.68, '#fffac3');
    ctx.restore();
  }
  if (f.landed) {
    const r = easeOut(f.tail);
    ctx.globalAlpha *= 1 - f.tail;
    ring(ctx, 0, r * 23, 10 + 70 * r, 5 + 10 * r, '#ffcf76', 4 - f.tail * 3);
    burst(ctx, f.tail, '#ffb042', scene.lowPower ? 6 : 14, 53);
  }
};

const hyperBeam: Choreography = (ctx, scene, track, f) => {
  at(ctx, track.from, track.angle);
  const start = Math.min(26, track.distance * 0.23);
  const x = (track.distance - start) * ramp(f.windup, 0.54, 1);
  ctx.translate(start, 0);
  const charge = ramp(f.windup, 0, 0.56);
  const close = ramp(f.tail, 0.08, 0.84);
  if (charge > 0 && close < 1) {
    ctx.save();
    ctx.globalAlpha *= charge * (1 - close);
    const r = (34 - 27 * charge) * scene.scale;
    ring(ctx, 0, 0, r * 0.55, r, '#ffe87c', 3);
    dot(ctx, 0, 0, 13 * charge, '#f66e30');
    star(ctx, 0, 0, 20 * charge);
    if (!scene.lowPower && charge < 1) {
      for (let i = 0; i < 7; i++) {
        const a = i * TAU / 7 + charge;
        dot(ctx, Math.cos(a) * r * 1.4, Math.sin(a) * r * 1.4, 2.5, '#fff');
      }
    }
    ctx.restore();
  }
  if (x > 0) {
    ctx.save();
    ctx.globalAlpha *= 1 - ramp(f.tail, 0.56, 1);
    const w = 2 + (1 - close) ** 2 * scene.scale * 22;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(x, 0);
    light(ctx, '#fa7b20', w, '#fff475', !scene.lowPower);
    ctx.strokeStyle = '#fffde7';
    ctx.lineWidth = Math.max(1, w * 0.22);
    ctx.stroke();
    if (!scene.lowPower && close < 1) {
      for (const s of [-1, 1]) {
        polygon(ctx, '#fff69d', [0, w * s * 0.8, x * 0.77, w * s * 0.59, x, w * s * 0.94]);
      }
      ring(ctx, x * 0.72, 0, w * 0.26, w * 0.91, '#fffacb', 2);
    }
    ctx.restore();
  }
  if (!f.landed) return;
  ctx.translate(x, 0);
  burst(ctx, f.tail, '#ffbd43', scene.lowPower ? 7 : 15, 49);
};

const thunderbolt: Choreography = (ctx, scene, track, f) => {
  const progress = ramp(f.windup, 0.17, 1);
  if (progress === 0) return;
  at(ctx, track.from, track.angle);
  const distance = track.distance;
  ctx.globalAlpha *= 1 - ramp(f.tail, 0.24, 0.91);
  // A branching horizontal arc shrinks back to the caster. It never signals a status.
  const length = distance * (1 - easeOut(ramp(f.tail, 0.26, 0.88)));
  bolt(ctx, length, progress, 7, '#ffd329', !scene.lowPower);
  if (!scene.lowPower) {
    ctx.save();
    ctx.scale(1, -0.8);
    bolt(ctx, length, ramp(progress, 0.24, 1), 2.7, '#ffe871', false);
    ctx.restore();
  }
  if (f.landed) {
    ctx.translate(distance, 0);
    burst(ctx, f.tail, '#fff475', scene.lowPower ? 5 : 9, 32);
  }
};

const thunder: Choreography = (ctx, scene, track, f) => {
  const gather = easeOut(ramp(f.windup, 0.06, 0.61));
  if (!gather) return;
  at(ctx, track.to, 0, scene.scale);
  const h = Math.max(32, track.to.y / scene.scale - 26);
  ctx.save();
  ctx.translate(0, -h);
  ctx.globalAlpha *= gather * (1 - ramp(f.tail, 0.03, 0.76));
  ctx.save();
  ctx.scale(gather, gather);
  for (let i = -2; i <= 2; i++) {
    const r = 21 - Math.abs(i) * 4;
    dot(ctx, i * 16, 0, r, '#202447');
    dot(ctx, i * 16, 4, r * 0.81, '#424788');
  }
  ctx.beginPath();
  ctx.moveTo(-36, 8);
  ctx.lineTo(-11, 5);
  ctx.lineTo(-15, 10);
  ctx.lineTo(8, 9);
  ctx.lineTo(19, 4);
  ctx.lineTo(36, 7);
  light(ctx, '#9896ff', 4);
  ctx.restore();
  const descend = ramp(f.windup, 0.54, 1);
  if (descend > 0) {
    ctx.rotate(Math.PI * 0.5);
    bolt(ctx, h, descend, 11, '#ffcb37', !scene.lowPower);
  }
  ctx.restore();
  if (!f.landed) return;
  ctx.globalAlpha *= 1 - f.tail;
  star(ctx, 0, 0, 32 * (1 - f.tail));
  for (const s of [-1, 1]) {
    ctx.save();
    ctx.translate(0, easeOut(f.tail) * 18);
    ctx.scale(s, 0.51);
    bolt(ctx, 55 * easeOut(f.tail), 1, 4, '#ffdf39', false);
    ctx.restore();
  }
};

// Keep the existing type palette and audio category. Only the geometry changes.
const motions: ReadonlyMap<string, Choreography> = new Map([
  ['tackle', tackle],
  ['closecombat', closeCombat],
  ['gigatonhammer', gigatonHammer],
  ['hydropump', hydroPump],
  ['spacialrend', spacialRend],
  ['dracometeor', dracoMeteor],
  ['hyperbeam', hyperBeam],
  ['thunderbolt', thunderbolt],
  ['thunder', thunder],
]);

export function signatureFor(moveId: string | undefined) {
  return moveId ? motions.get(moveId) : undefined;
}
