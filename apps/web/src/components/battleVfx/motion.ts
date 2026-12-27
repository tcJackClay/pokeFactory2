import { at, bolt, burst, dot, light, polygon, ring, star, TAU, ward, type Brush } from './primitives';
import { signatureFor } from './signatures';
import { easeOut, frameAt, ramp, type Frame, type Scene, type Track } from './timeline';

function entrance(ctx: Brush, scene: Scene, t: number) {
  const shiny = scene.event.kind === 'shiny';
  const color = shiny ? '#fde047' : scene.event.color;
  const reach = easeOut(t);
  ctx.globalAlpha *= 1 - t * t;
  ring(ctx, 0, 0, 5 + reach * 54, 5 + reach * 54, color, 4 - t * 3);
  const count = scene.lowPower ? 5 : shiny ? 12 : 8;
  for (let i = 0; i < count; i++) {
    const a = i * TAU / count + reach * 0.4;
    const r = (i % 3 === 0 ? 65 : 42) * reach;
    star(ctx, Math.cos(a) * r, Math.sin(a) * r, (i % 2 ? 5 : 9) * (1 - t * 0.7), i % 2 ? color : '#fff');
  }
  if (!shiny) star(ctx, 0, 0, 34 * (1 - reach));
}

function charge(ctx: Brush, scene: Scene, frame: Frame) {
  const { event, tracks, lowPower } = scene;
  const track = tracks.find(t => t.result !== 'failed') ?? tracks[0];
  const f = frame.windup;
  const strength = ramp(f, 0, 0.2) * (1 - ramp(f, 0.44, 0.88));
  if (strength <= 0 || !track) return;
  ctx.save();
  at(ctx, track.from, track.angle, scene.scale);
  ctx.translate(Math.min(27, track.distance * 0.2), 0);
  ctx.globalAlpha *= strength;
  const r = (event.intensity === 'signature' ? 27 : 18) * (1.3 - f);
  ring(ctx, 0, 0, r * 0.68, r, event.color, 3);
  star(ctx, 0, 0, 6 + f * 11, event.secondaryColor);
  if (!lowPower) {
    for (let i = 0; i < 5; i++) {
      const a = i * TAU / 5 + f;
      dot(ctx, Math.cos(a) * r, Math.sin(a) * r, 2, '#fff');
    }
  }
  ctx.restore();
}

// Travelling streak in the attacker's local coordinate system.
function streak(ctx: Brush, x: number, y: number, length: number, width: number, color: string) {
  polygon(ctx, color, [x - length, y, x - width * 0.8, y - width, x, y, x - width * 0.8, y + width]);
  polygon(ctx, '#fff', [x - length * 0.7, y, x - width, y - width * 0.38, x, y, x - width, y + width * 0.38]);
}

function deflect(ctx: Brush, scene: Scene, track: Track, frame: Frame) {
  const { result, from, angle, distance } = track;
  const { windup, landed, tail } = frame;
  const color = scene.event.color;
  const t = ramp(windup, 0.23, 1);
  // A failed self-buff fizzles on the user, never over a nominal opponent.
  if (result === 'failed') {
    if (landed) {
      at(ctx, from);
      ctx.globalAlpha *= (1 - tail) * 0.7;
      for (const x of [-15, 0, 15]) dot(ctx, x, -26 + 18 * tail, 3, '#cbd5e1');
    }
    return;
  }
  at(ctx, from, angle);
  const edge = Math.max(0, distance - 34 * scene.scale);
  if (result === 'miss') {
    const x = (distance + 35 * tail) * t;
    const y = -46 * scene.scale * t;
    ctx.globalAlpha *= 0.68 * t * (1 - tail);
    streak(ctx, x, y, Math.min(62, x), 3.4, color);
    return;
  }
  if (!landed && t > 0) {
    ctx.globalAlpha *= 0.8;
    streak(ctx, edge * t, 0, Math.min(52, edge * t), 5, color);
  }
  if (result === 'blocked') {
    ctx.translate(edge, 0);
    ctx.globalAlpha *= ramp(t, 0.25, 1) * (1 - tail);
    ward(ctx, '#38bdf8', 26 * scene.scale);
  } else if (landed) {
    ctx.globalAlpha *= 1 - tail;
    for (const sign of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(edge - 8, 0);
      ctx.quadraticCurveTo(edge + 4, 0, edge - tail * 10, sign * (6 + tail * 25));
      light(ctx, '#94a3b8', 3);
    }
  }
}

function support(ctx: Brush, scene: Scene, track: Track, frame: Frame) {
  const { windup, landed, tail } = frame;
  const { kind, color } = scene.event;
  if (!landed) {
    if (track.distance < 1) return;
    const t = ramp(windup, 0.16, 1);
    at(ctx, track.from, track.angle);
    for (let i = 0; i < (scene.lowPower ? 1 : 3); i++) {
      const f = t - i * 0.09;
      if (f > 0) star(ctx, track.distance * f, -14 * Math.sin(f * Math.PI), 7 - i * 1.4, i === 1 ? '#fff' : color);
    }
    return;
  }
  at(ctx, track.to, 0, scene.scale);
  ctx.globalAlpha *= 1 - tail ** 2;
  if (kind === 'shield') {
    ward(ctx, color, 30 + 9 * easeOut(tail));
    return;
  }
  const down = kind === 'debuff';
  const s = down ? 1 : -1;
  ring(ctx, 0, 20, 22 + 21 * easeOut(tail), 8, color, 3);
  for (let i = -1; i <= 1; i++) {
    const x = i * 21;
    const y = s * (-14 + 44 * easeOut(tail) - Math.abs(i) * 11);
    if (kind === 'heal') {
      ctx.fillStyle = color;
      ctx.fillRect(x - 3, y - 9, 6, 18);
      ctx.fillRect(x - 9, y - 3, 18, 6);
      ctx.fillStyle = '#fff';
      ctx.fillRect(x - 1, y - 6, 2, 12);
      ctx.fillRect(x - 6, y - 1, 12, 2);
    } else {
      ctx.beginPath();
      ctx.moveTo(x - 7, y - 5 * s);
      ctx.lineTo(x, y + 2 * s);
      ctx.lineTo(x + 7, y - 5 * s);
      light(ctx, color, 5, '#fff', !scene.lowPower);
    }
  }
}

function blades(ctx: Brush, scene: Scene, track: Track, f: Frame) {
  const { color, secondaryColor, kind } = scene.event;
  const count = scene.lowPower ? 3 : kind === 'sig_blades' ? 5 : 4;
  at(ctx, track.to, 0, scene.scale);
  const reach = ramp(f.windup, 0.4, 1);
  ctx.globalAlpha *= reach * (1 - f.tail);
  const dir = track.to.x < track.from.x ? -1 : 1;
  for (let i = 0; i < count; i++) {
    const x = (i - (count - 1) / 2) * 17;
    const h = (1 - ramp(f.tail, 0.36, 1)) * (f.landed ? 48 + 18 * (i % 2) : 12 * reach);
    const y = (1 - reach) * 16 + 24;
    polygon(ctx, color, [x - 10, y, x + dir * 4 - 6, y - h * 0.74, x + dir * 8, y - h, x + 8, y]);
    polygon(ctx, secondaryColor ?? '#fff', [x - 10, y, x + dir * 8, y - h, x + 1, y - h * 0.33]);
  }
  if (f.landed) ring(ctx, 0, 22, 25 + 38 * easeOut(f.tail), 8 + 9 * f.tail, color, 4);
}

function projectile(ctx: Brush, scene: Scene, x: number, t: number) {
  const { kind, color } = scene.event;
  const size = scene.scale;
  const length = Math.min(x, 95 * size);
  ctx.translate(x, 0);
  if (kind === 'frost') {
    for (let i = 0; i < (scene.lowPower ? 2 : 5); i++) {
      const dx = -length * i * 0.18;
      const y = i === 0 ? 0 : (i % 2 ? -1 : 1) * (5 + i * 2.5);
      const r = (10 - i * 0.9) * size;
      polygon(ctx, color, [dx, y, dx - r * 2, y + r, dx - r * 4, y, dx - r * 2, y - r]);
      polygon(ctx, '#effcff', [dx, y, dx - r * 2, y - r, dx - r * 3, y]);
      if (!i) star(ctx, dx - r, y, r * 0.8);
    }
    return;
  }
  if (kind === 'wave') {
    ctx.beginPath();
    ctx.moveTo(-length, 0);
    ctx.bezierCurveTo(-length * 0.7, 23 * size, -length * 0.42, -26 * size, 0, 0);
    light(ctx, color, 14 * size, '#c4f9ff', !scene.lowPower);
    dot(ctx, -7, 0, 13 * size, color);
    ctx.beginPath();
    ctx.arc(-7, 0, 10 * size, -2.5, 0.6);
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#efffff';
    ctx.stroke();
    for (let i = 1; i <= (scene.lowPower ? 2 : 5); i++) {
      const wave = Math.sin(i * 5 + t * 7);
      ring(ctx, -length * (i / 5), wave * 13, 4, 3, i % 2 ? '#fff' : color, 1.5);
    }
    return;
  }

  // Flame tongues share one moving front. Their tips recoil while the core travels.
  const r = (kind === 'sig_inferno' ? 22 : 15) * size;
  for (const k of [1, 0.6]) {
    const h = r * k;
    const l = length * k;
    const sway = Math.sin(t * 11) * h * 0.56;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-h * 0.4, -2 * h, -l * 0.5, -0.6 * h, -l * 0.84, -1.5 * h + sway);
    ctx.quadraticCurveTo(-l * 0.59, -0.3 * h, -l * 0.37, -0.35 * h);
    ctx.lineTo(-l, sway);
    ctx.quadraticCurveTo(-l * 0.64, h * 0.7, -l * 0.42, h * 0.56);
    ctx.lineTo(-l * 0.65, 1.6 * h + sway);
    ctx.quadraticCurveTo(-h * 0.4, h * 1.18, 0, 0);
    ctx.fillStyle = k === 1 ? color : '#ffdd69';
    ctx.fill();
  }
  dot(ctx, -r * 0.55, 0, r * 0.34, '#fffbd5');
  if (!scene.lowPower) {
    for (let i = 0; i < 7; i++) {
      const s = (i / 7 + t) % 1;
      dot(ctx, -length * s, Math.sin(i * 6.9 + t) * r * (0.8 + s), 2.8 - s * 2, i % 2 ? '#ffd865' : color);
    }
  }
}

function strike(ctx: Brush, scene: Scene, track: Track, f: Frame) {
  const { kind, color, secondaryColor } = scene.event;
  if (kind === 'quake' || kind === 'sig_blades') return blades(ctx, scene, track, f);
  const t = ramp(f.windup, 0.23, 1);
  if (!t) return;
  const tail = f.tail;
  const d = track.distance;
  const x = d * t;
  ctx.save();
  at(ctx, track.from, track.angle);
  ctx.globalAlpha *= ramp(t, 0, 0.24) * (1 - ramp(tail, 0.1, 0.7));
  switch (kind) {
    case 'bolt':
    case 'sig_thunder':
      bolt(ctx, d, t, kind === 'sig_thunder' ? 9 : 5, color, !scene.lowPower);
      break;
    case 'orb':
    case 'sig_astral':
    case 'sig_meteor': {
      const r = (kind === 'orb' ? 12 : 18) * scene.scale;
      const y = -26 * Math.sin(t * Math.PI);
      streak(ctx, x, y, Math.min(x, 64), r, color);
      dot(ctx, x, y, r, color);
      dot(ctx, x - 1, y - 2, r * 0.63, secondaryColor ?? '#fff');
      ring(ctx, x, y, r + 3, r + 3, '#fff');
      break;
    }
    case 'flame':
    case 'sig_inferno':
    case 'wave':
    case 'frost':
      projectile(ctx, scene, x, t);
      break;
    case 'beam':
    case 'sig_hyper':
    case 'sig_rift':
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(x, 0);
      light(ctx, color, (kind === 'beam' ? 9 : 17) * scene.scale, '#fff', !scene.lowPower);
      break;
    case 'slash':
    case 'sig_combo': {
      const s = (kind === 'sig_combo' ? 1.24 : 1) * scene.scale;
      const u = ramp(t, 0.32, 1);
      ctx.translate(x, 0);
      ctx.scale(s, s);
      ctx.globalAlpha *= u;
      ctx.rotate(0.55 - u * 0.8);
      for (let i = 0; i < (kind === 'sig_combo' ? 2 : 1); i++) {
        if (i) ctx.rotate(1.45);
        ctx.beginPath();
        ctx.moveTo(-24, -49);
        ctx.quadraticCurveTo(17, -13, -6, 50);
        ctx.quadraticCurveTo(38, -14, -24, -49);
        ctx.fillStyle = color;
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(-15, -40);
        ctx.quadraticCurveTo(17, -5, -6, 50);
        ctx.lineWidth = 2.3;
        ctx.strokeStyle = '#fff';
        ctx.stroke();
      }
      break;
    }
    default:
      for (let i = -1; i <= 1; i++) {
        const tip = x - Math.abs(i) * 13;
        if (tip > 0) streak(ctx, tip, i * 9, Math.min(tip, i ? 38 : 66), i ? 2.5 : 6, color);
      }
  }
  ctx.restore();
  if (f.landed) {
    at(ctx, track.to, 0, scene.scale);
    burst(ctx, tail, color, scene.lowPower ? 5 : 10, 37);
  }
}

function quiet(ctx: Brush, scene: Scene, track: Track) {
  const { color } = scene.event;
  at(ctx, track.to);
  ctx.globalAlpha *= 0.72;
  if (track.result === 'blocked') ward(ctx, '#38bdf8', 22);
  else if (track.result === 'hit' || track.result === 'support') ring(ctx, 0, 0, 24, 24, color, 3);
}

/** Paint only the current instant. Never carry a projectile into the next move. */
export function paintScene(ctx: Brush, scene: Scene, ms: number) {
  if (ms < 0 || ms >= scene.durationMs) return;
  const frame = frameAt(scene, ms);
  const signature = signatureFor(scene.event.moveId);
  if (scene.reducedMotion && !frame.landed) return;
  if (!scene.reducedMotion && !scene.instant) charge(ctx, scene, frame);
  for (const track of scene.tracks) {
    ctx.save();
    if (scene.reducedMotion) {
      quiet(ctx, scene, track);
    } else if (scene.instant) {
      at(ctx, track.to, 0, scene.scale);
      entrance(ctx, scene, frame.tail);
    } else if (track.result === 'support') {
      support(ctx, scene, track, frame);
    } else if (track.result !== 'hit') {
      deflect(ctx, scene, track, frame);
    } else if (signature) {
      signature(ctx, scene, track, frame);
    } else {
      strike(ctx, scene, track, frame);
    }
    ctx.restore();
  }
}
