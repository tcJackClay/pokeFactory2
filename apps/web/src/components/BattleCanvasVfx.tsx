import { useEffect, useRef } from 'react';

export interface CanvasVfxEvent {
  id: number;
  kind: 'summon' | 'slash' | 'beam' | 'status' | 'capture' | 'shiny';
  side: 'enemy' | 'player';
  slot?: number;
  doubles?: boolean;
  color: string;
}

interface BattleCanvasVfxProps {
  event: CanvasVfxEvent | null;
}

interface PixelParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  shape?: 'rect' | 'star';
  life: number;
  maxLife: number;
  gravity: number;
}

interface PixelRing {
  cx: number;
  cy: number;
  rStart: number;
  rEnd: number;
  color: string;
  dashed: boolean;
  life: number;
  maxLife: number;
}

interface PixelBeam {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  color: string;
  life: number;
  maxLife: number;
}

const W = 240;
const H = 140;

function drawPixelCircle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color: string,
  dashed: boolean
) {
  ctx.fillStyle = color;
  const steps = Math.max(16, Math.round(r * 6));
  for (let i = 0; i < steps; i++) {
    if (dashed && i % 3 === 0) continue;
    const angle = (i / steps) * Math.PI * 2;
    const px = Math.round(cx + Math.cos(angle) * r);
    const py = Math.round(cy + Math.sin(angle) * r);
    ctx.fillRect(px, py, 2, 2);
  }
}

function drawPixelStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  arm: number,
  color: string
) {
  const rx = Math.round(cx);
  const ry = Math.round(cy);
  ctx.fillStyle = color;
  ctx.fillRect(rx - arm, ry, arm * 2 + 1, 1);
  ctx.fillRect(rx, ry - arm, 1, arm * 2 + 1);
  if (arm >= 2) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(rx, ry, 1, 1);
  }
}

/**
 * Lightweight 240x140 integer-pixel Canvas 2D VFX overlay (zero anti-aliasing).
 * Handles pixel-snapped summon rings, projectile beams, slash sparks, and capture bursts
 * that pure CSS cannot express cleanly.
 */
export function BattleCanvasVfx({ event }: BattleCanvasVfxProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<PixelParticle[]>([]);
  const ringsRef = useRef<PixelRing[]>([]);
  const beamsRef = useRef<PixelBeam[]>([]);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (!event) return;
    const slot = event.slot ?? 0;
    let tx = event.side === 'enemy' ? 176 : 74;
    let ty = event.side === 'enemy' ? 54 : 92;
    if (event.doubles) {
      if (event.side === 'enemy') {
        tx = slot === 0 ? 136 : 196;
        ty = slot === 0 ? 48 : 62;
      } else {
        tx = slot === 0 ? 52 : 108;
        ty = slot === 0 ? 92 : 84;
      }
    }
    const sx = event.side === 'enemy' ? 74 : 176;
    const sy = event.side === 'enemy' ? 92 : 54;

    if (event.kind === 'summon') {
      ringsRef.current.push(
        { cx: tx, cy: ty, rStart: 26, rEnd: 6, color: '#ef4444', dashed: true, life: 0, maxLife: 24 },
        { cx: tx, cy: ty, rStart: 18, rEnd: 3, color: '#ffffff', dashed: false, life: 0, maxLife: 20 }
      );
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        const spd = 0.9 + Math.random() * 1.4;
        particlesRef.current.push({
          x: tx,
          y: ty,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd - 0.3,
          size: i % 2 === 0 ? 2 : 3,
          color: i % 2 === 0 ? '#ffffff' : '#fb7185',
          life: 0,
          maxLife: 18 + Math.floor(Math.random() * 10),
          gravity: 0.04,
        });
      }
    } else if (event.kind === 'slash') {
      ringsRef.current.push({
        cx: tx,
        cy: ty,
        rStart: 4,
        rEnd: 22,
        color: '#ffffff',
        dashed: true,
        life: 0,
        maxLife: 14,
      });
      for (let i = 0; i < 16; i++) {
        const a = -0.8 + (Math.random() - 0.5) * 2.4;
        const spd = 1.4 + Math.random() * 2.2;
        particlesRef.current.push({
          x: tx + (Math.random() - 0.5) * 14,
          y: ty + (Math.random() - 0.5) * 14,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          size: i % 3 === 0 ? 3 : 2,
          color: i % 2 === 0 ? '#ffffff' : event.color,
          life: 0,
          maxLife: 14 + Math.floor(Math.random() * 8),
          gravity: 0.06,
        });
      }
    } else if (event.kind === 'beam') {
      beamsRef.current.push({
        x0: sx,
        y0: sy,
        x1: tx,
        y1: ty,
        color: event.color,
        life: 0,
        maxLife: 16,
      });
      ringsRef.current.push({
        cx: tx,
        cy: ty,
        rStart: 3,
        rEnd: 24,
        color: event.color,
        dashed: false,
        life: 0,
        maxLife: 16,
      });
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        const spd = 1.1 + Math.random() * 1.5;
        particlesRef.current.push({
          x: tx,
          y: ty,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          size: 2,
          color: i % 2 === 0 ? '#ffffff' : event.color,
          life: 0,
          maxLife: 16,
          gravity: 0.02,
        });
      }
    } else if (event.kind === 'shiny') {
      ringsRef.current.push(
        { cx: tx, cy: ty, rStart: 5, rEnd: 32, color: '#fde047', dashed: true, life: 0, maxLife: 28 },
        { cx: tx, cy: ty, rStart: 10, rEnd: 24, color: '#ffffff', dashed: false, life: 0, maxLife: 22 }
      );
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        const spd = 1.05 + (i % 3) * 0.55;
        particlesRef.current.push({
          x: tx + (Math.random() - 0.5) * 10,
          y: ty + (Math.random() - 0.5) * 10,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd - 0.25,
          size: i % 3 === 0 ? 4 : 3,
          color: i % 4 === 0 ? '#ffffff' : i % 2 === 0 ? '#fde047' : '#f59e0b',
          shape: 'star',
          life: 0,
          maxLife: 26 + Math.floor(Math.random() * 10),
          gravity: 0.015,
        });
      }
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + 0.2;
        const spd = 0.65 + Math.random() * 0.9;
        particlesRef.current.push({
          x: tx + (Math.random() - 0.5) * 12,
          y: ty + (Math.random() - 0.5) * 12,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd - 0.35,
          size: 2,
          color: i % 2 === 0 ? '#fef08a' : '#ffffff',
          shape: 'rect',
          life: 0,
          maxLife: 22 + Math.floor(Math.random() * 10),
          gravity: 0.02,
        });
      }
    } else if (event.kind === 'status' || event.kind === 'capture') {
      ringsRef.current.push({
        cx: tx,
        cy: ty,
        rStart: 6,
        rEnd: 26,
        color: event.kind === 'capture' ? '#fde047' : event.color,
        dashed: true,
        life: 0,
        maxLife: 22,
      });
      for (let i = 0; i < 12; i++) {
        particlesRef.current.push({
          x: tx + (Math.random() - 0.5) * 24,
          y: ty + 8,
          vx: (Math.random() - 0.5) * 0.6,
          vy: -(1.0 + Math.random() * 1.2),
          size: 2,
          color: i % 2 === 0 ? '#ffffff' : event.kind === 'capture' ? '#fde047' : event.color,
          life: 0,
          maxLife: 22,
          gravity: -0.02,
        });
      }
    }

    const startLoop = () => {
      if (rafRef.current !== null) return;
      const tick = () => {
        const canvas = canvasRef.current;
        if (!canvas) {
          rafRef.current = null;
          return;
        }
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.imageSmoothingEnabled = false;
        ctx.clearRect(0, 0, W, H);

        // Beams
        beamsRef.current = beamsRef.current.filter((b) => {
          b.life++;
          const t = b.life / b.maxLife;
          const steps = 18;
          for (let i = 0; i <= steps; i++) {
            const frac = i / steps;
            if (frac > Math.min(1, t * 2.2)) break;
            const px = Math.round(b.x0 + (b.x1 - b.x0) * frac);
            const py = Math.round(b.y0 + (b.y1 - b.y0) * frac);
            ctx.fillStyle = b.color;
            ctx.fillRect(px - 2, py - 2, 5, 5);
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(px - 1, py - 1, 2, 2);
          }
          return b.life < b.maxLife;
        });

        // Concentric pixel rings
        ringsRef.current = ringsRef.current.filter((r) => {
          r.life++;
          const t = r.life / r.maxLife;
          const radius = r.rStart + (r.rEnd - r.rStart) * t;
          drawPixelCircle(ctx, r.cx, r.cy, Math.max(2, radius), r.color, r.dashed);
          return r.life < r.maxLife;
        });

        // Pixel particles
        particlesRef.current = particlesRef.current.filter((p) => {
          p.life++;
          p.x += p.vx;
          p.y += p.vy;
          p.vy += p.gravity;
          if (p.shape === 'star') {
            drawPixelStar(ctx, p.x, p.y, Math.max(2, Math.round(p.size)), p.color);
          } else {
            ctx.fillStyle = p.color;
            ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
          }
          return p.life < p.maxLife;
        });

        if (
          particlesRef.current.length > 0 ||
          ringsRef.current.length > 0 ||
          beamsRef.current.length > 0
        ) {
          rafRef.current = requestAnimationFrame(tick);
        } else {
          ctx.clearRect(0, 0, W, H);
          rafRef.current = null;
        }
      };
      rafRef.current = requestAnimationFrame(tick);
    };

    startLoop();
  }, [event]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      width={W}
      height={H}
      className="pixelated pointer-events-none absolute inset-0 z-20 h-full w-full"
      aria-hidden="true"
    />
  );
}
