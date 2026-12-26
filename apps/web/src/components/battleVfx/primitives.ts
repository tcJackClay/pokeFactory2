import { clamp, easeOut, type Point } from './timeline';

export type Brush = CanvasRenderingContext2D;
export const TAU = Math.PI * 2;

export function at(ctx: Brush, p: Point, angle = 0, scale = 1) {
  ctx.translate(p.x, p.y);
  if (angle) ctx.rotate(angle);
  if (scale !== 1) ctx.scale(scale, scale);
}

/** Reuse a single path for all passes. No shadowBlur or full-canvas filters. */
export function light(ctx: Brush, color: string, width: number, core = '#fff', halo = true) {
  const alpha = ctx.globalAlpha;
  ctx.strokeStyle = color;
  if (halo) {
    ctx.globalAlpha = alpha * 0.24;
    ctx.lineWidth = width * 1.8;
    ctx.stroke();
    ctx.globalAlpha = alpha;
  }
  ctx.lineWidth = width;
  ctx.stroke();
  ctx.strokeStyle = core;
  ctx.lineWidth = Math.max(0.9, width * 0.32);
  ctx.stroke();
}

export function ring(ctx: Brush, x: number, y: number, rx: number, ry: number, color: string, width = 2) {
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), 0, 0, TAU);
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.stroke();
}

export function dot(ctx: Brush, x: number, y: number, r: number, color: string) {
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0, r), 0, TAU);
  ctx.fillStyle = color;
  ctx.fill();
}

export function polygon(ctx: Brush, color: string, points: number[]) {
  ctx.beginPath();
  ctx.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

export function star(ctx: Brush, x: number, y: number, r: number, color = '#fff') {
  const h = r * 1.25;
  const k = r * 0.19;
  ctx.beginPath();
  ctx.moveTo(x - r, y);
  ctx.quadraticCurveTo(x - k, y - k, x, y - h);
  ctx.quadraticCurveTo(x + k, y - k, x + r, y);
  ctx.quadraticCurveTo(x + k, y + k, x, y + h);
  ctx.quadraticCurveTo(x - k, y + k, x - r, y);
  ctx.fillStyle = color;
  ctx.fill();
}

export function ward(ctx: Brush, color: string, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = i * TAU / 6;
    ctx.lineTo(Math.sin(a) * r * 0.76, Math.cos(a) * r);
  }
  ctx.closePath();
  const alpha = ctx.globalAlpha;
  ctx.globalAlpha *= 0.22;
  ctx.fillStyle = color;
  ctx.fill();
  ctx.globalAlpha = alpha;
  light(ctx, color, 4);
  ctx.beginPath();
  ctx.moveTo(-r * 0.38, -r * 0.18);
  ctx.lineTo(0, r * 0.16);
  ctx.lineTo(r * 0.38, -r * 0.18);
  light(ctx, color, 3, '#fff', false);
}

/** The bolt bends are stable while it grows, even on a slow device. */
export function bolt(ctx: Brush, length: number, t: number, width: number, color: string, fork = true) {
  const zig = [0, -0.54, 0.9, -0.8, 0.42, -1, 0.15, 0];
  const n = zig.length - 1;
  const d = Math.min(15, length * 0.12);
  const progress = clamp(t) * n;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  for (let i = 1; i <= n; i++) {
    const f = clamp(progress - i + 1);
    ctx.lineTo(length * (i - 1 + f) / n, d * (zig[i - 1] + (zig[i] - zig[i - 1]) * f));
    if (f < 1) break;
  }
  light(ctx, color, width);
  if (fork && progress > 4) {
    ctx.beginPath();
    for (const i of [2, 3]) {
      const x = i * length / n;
      const y = zig[i] * d;
      ctx.moveTo(x, y);
      ctx.lineTo(x - 2, y * 2.4);
      ctx.lineTo(x + length * 0.11, y * 2);
      ctx.lineTo(x + length * 0.15, y * 3.6);
    }
    light(ctx, color, 2.5);
  }
}

/** One local burst per actual hit. Shape variation uses no game or browser RNG. */
export function burst(ctx: Brush, t: number, color: string, count: number, size: number) {
  const reach = easeOut(t);
  const r = size * (0.18 + 0.82 * reach);
  ctx.save();
  ctx.globalAlpha *= 1 - t;
  ring(ctx, 0, 0, r * 0.83, r * 0.83, color, 4 - t * 3);
  for (let i = 0; i < count; i++) {
    const a = i * TAU / count + 0.15 * Math.sin(i * 7);
    const x = Math.cos(a), y = Math.sin(a);
    const tip = r * (1.08 + (i % 3) * 0.23);
    const base = tip * (0.24 + t * 0.72);
    const w = (2 + (i % 3)) * (1 - t);
    polygon(ctx, i & 1 ? '#fff' : color, [
      x * tip, y * tip, x * base + y * w, y * base - x * w, x * base - y * w, y * base + x * w,
    ]);
  }
  star(ctx, 0, 0, size * 0.56 * (1 - reach));
  ctx.restore();
}
