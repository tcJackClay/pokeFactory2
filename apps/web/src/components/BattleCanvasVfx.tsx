import { useEffect, useRef } from 'react';
import { battleAudio, type BattleSpeedMode } from '../utils/battleAudio';
import type { MoveVfxKind } from './moveVfxCatalog';

export interface CanvasVfxEvent {
  id: number;
  kind: 'summon' | 'capture' | 'shiny' | 'status' | MoveVfxKind;
  side: 'enemy' | 'player';
  slot?: number;
  attackerSlot?: number;
  targetSlots?: number[];
  doubles?: boolean;
  color: string;
  secondaryColor?: string;
  intensity?: 'normal' | 'heavy' | 'signature';
}

interface BattleCanvasVfxProps {
  event: CanvasVfxEvent | null;
  speedMode?: BattleSpeedMode;
}

interface PixelParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  shape?: 'rect' | 'star' | 'diamond';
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
  coreColor: string;
  width: number;
  mode: 'beam' | 'orb' | 'wave' | 'meteor';
  life: number;
  maxLife: number;
}

interface PixelBolt {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  color: string;
  thick: number;
  seed: number;
  delay: number;
  life: number;
  maxLife: number;
}

interface PixelSlash {
  cx: number;
  cy: number;
  radius: number;
  angle: number;
  color: string;
  delay: number;
  life: number;
  maxLife: number;
}

interface PixelPillar {
  cx: number;
  cy: number;
  height: number;
  width: number;
  color: string;
  tipColor: string;
  delay: number;
  life: number;
  maxLife: number;
}

interface PixelShield {
  cx: number;
  cy: number;
  radius: number;
  color: string;
  life: number;
  maxLife: number;
}

const W = 240;
const H = 140;

function getSlotCenter(side: 'enemy' | 'player', slot: number, doubles: boolean): { x: number; y: number } {
  if (!doubles) {
    return side === 'enemy' ? { x: 176, y: 54 } : { x: 74, y: 92 };
  }
  if (side === 'enemy') {
    return slot === 0 ? { x: 136, y: 48 } : { x: 196, y: 62 };
  }
  return slot === 0 ? { x: 52, y: 92 } : { x: 108, y: 84 };
}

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

function drawPixelDiamond(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color: string
) {
  const rx = Math.round(cx);
  const ry = Math.round(cy);
  ctx.fillStyle = color;
  for (let dy = -r; dy <= r; dy++) {
    const span = r - Math.abs(dy);
    ctx.fillRect(rx - span, ry + dy, span * 2 + 1, 1);
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(rx, ry, 1, 1);
}

function drawPixelSegment(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  size: number,
  color: string
) {
  const dist = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
  ctx.fillStyle = color;
  const half = Math.floor(size / 2);
  for (let i = 0; i <= dist; i++) {
    const t = i / dist;
    const px = Math.round(x0 + (x1 - x0) * t) - half;
    const py = Math.round(y0 + (y1 - y0) * t) - half;
    ctx.fillRect(px, py, size, size);
  }
}

function drawPixelLightning(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  thick: number,
  seed: number,
  color: string
) {
  const segments = 5;
  let px = x0;
  let py = y0;
  for (let i = 1; i <= segments; i++) {
    const frac = i / segments;
    const jitter = i === segments ? 0 : Math.sin(seed * 7.3 + i * 2.9) * 11;
    const nx = x0 + (x1 - x0) * frac + jitter;
    const ny = y0 + (y1 - y0) * frac;
    drawPixelSegment(ctx, px, py, nx, ny, thick + 1, color);
    drawPixelSegment(ctx, px, py, nx, ny, Math.max(1, thick - 1), '#ffffff');
    px = nx;
    py = ny;
  }
}

function drawPixelShield(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color: string
) {
  const rx = Math.round(cx);
  const ry = Math.round(cy);
  const half = Math.round(r * 0.65);
  ctx.fillStyle = color;
  // Top & Bottom horizontal bars
  ctx.fillRect(rx - half, ry - r, half * 2, 2);
  ctx.fillRect(rx - half, ry + r - 1, half * 2, 2);
  // Left & Right vertical bars
  ctx.fillRect(rx - r, ry - half, 2, half * 2);
  ctx.fillRect(rx + r - 1, ry - half, 2, half * 2);
  // Chamfer corners
  drawPixelSegment(ctx, rx - r, ry - half, rx - half, ry - r, 2, '#ffffff');
  drawPixelSegment(ctx, rx + half, ry - r, rx + r, ry - half, 2, '#ffffff');
  drawPixelSegment(ctx, rx - r, ry + half, rx - half, ry + r, 2, '#ffffff');
  drawPixelSegment(ctx, rx + half, ry + r, rx + r, ry + half, 2, '#ffffff');
}

/**
 * Lightweight 240x140 integer-pixel Canvas 2D VFX overlay (zero anti-aliasing).
 * Supports 10 elemental/archetype patterns, 8 curated signature specials,
 * Singles/Doubles slot precision, and multi-target spread bursts.
 */
export function BattleCanvasVfx({ event, speedMode }: BattleCanvasVfxProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<PixelParticle[]>([]);
  const ringsRef = useRef<PixelRing[]>([]);
  const beamsRef = useRef<PixelBeam[]>([]);
  const boltsRef = useRef<PixelBolt[]>([]);
  const slashesRef = useRef<PixelSlash[]>([]);
  const pillarsRef = useRef<PixelPillar[]>([]);
  const shieldsRef = useRef<PixelShield[]>([]);
  const rafRef = useRef<number | null>(null);
  const speedModeRef = useRef<BattleSpeedMode>(speedMode ?? battleAudio.speedMode);
  speedModeRef.current = speedMode ?? battleAudio.speedMode;

  useEffect(() => {
    if (speedMode !== 'skip') return;
    particlesRef.current = [];
    ringsRef.current = [];
    beamsRef.current = [];
    boltsRef.current = [];
    slashesRef.current = [];
    pillarsRef.current = [];
    shieldsRef.current = [];
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    const ctx = canvasRef.current?.getContext('2d');
    if (ctx) ctx.clearRect(0, 0, W, H);
  }, [speedMode]);

  useEffect(() => {
    if (!event) return;
    if ((speedMode ?? battleAudio.speedMode) === 'skip') return;
    const doubles = Boolean(event.doubles);
    const attSlot = event.attackerSlot ?? 0;
    const targets = event.targetSlots && event.targetSlots.length > 0 ? event.targetSlots : [event.slot ?? 0];
    const attSide: 'enemy' | 'player' = event.side === 'enemy' ? 'player' : 'enemy';
    const src = getSlotCenter(attSide, attSlot, doubles);
    const primaryTarget = getSlotCenter(event.side, targets[0] ?? 0, doubles);
    const densityMult = event.intensity === 'signature' ? 1.6 : event.intensity === 'heavy' ? 1.35 : 1;
    const secColor = event.secondaryColor || '#ffffff';

    const spawnBurstParticles = (
      cx: number,
      cy: number,
      count: number,
      shape: 'rect' | 'star' | 'diamond',
      c1: string,
      c2: string,
      gravity = 0.04,
      speed = 1.6
    ) => {
      const total = Math.round(count * densityMult);
      for (let i = 0; i < total; i++) {
        const a = (i / total) * Math.PI * 2 + (Math.random() - 0.5) * 0.3;
        const spd = speed * (0.55 + Math.random() * 0.85);
        particlesRef.current.push({
          x: cx + (Math.random() - 0.5) * 10,
          y: cy + (Math.random() - 0.5) * 10,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          size: shape === 'diamond' ? (i % 3 === 0 ? 3 : 2) : i % 3 === 0 ? 3 : 2,
          color: i % 2 === 0 ? c1 : c2,
          shape,
          life: 0,
          maxLife: 16 + Math.floor(Math.random() * 10),
          gravity,
        });
      }
    };

    if (event.kind === 'summon') {
      const tx = primaryTarget.x;
      const ty = primaryTarget.y;
      ringsRef.current.push(
        { cx: tx, cy: ty, rStart: 26, rEnd: 6, color: '#ef4444', dashed: true, life: 0, maxLife: 24 },
        { cx: tx, cy: ty, rStart: 18, rEnd: 3, color: '#ffffff', dashed: false, life: 0, maxLife: 20 }
      );
      spawnBurstParticles(tx, ty, 12, 'rect', '#ffffff', '#fb7185', 0.04, 1.5);
    } else if (event.kind === 'shiny') {
      const tx = primaryTarget.x;
      const ty = primaryTarget.y;
      ringsRef.current.push(
        { cx: tx, cy: ty, rStart: 5, rEnd: 32, color: '#fde047', dashed: true, life: 0, maxLife: 28 },
        { cx: tx, cy: ty, rStart: 10, rEnd: 24, color: '#ffffff', dashed: false, life: 0, maxLife: 22 }
      );
      spawnBurstParticles(tx, ty, 14, 'star', '#fde047', '#ffffff', 0.015, 1.7);
      spawnBurstParticles(tx, ty, 8, 'rect', '#fef08a', '#f59e0b', 0.02, 1.2);
    } else if (event.kind === 'capture') {
      const tx = primaryTarget.x;
      const ty = primaryTarget.y;
      ringsRef.current.push({
        cx: tx,
        cy: ty,
        rStart: 6,
        rEnd: 26,
        color: '#fde047',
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
          color: i % 2 === 0 ? '#ffffff' : '#fde047',
          shape: 'star',
          life: 0,
          maxLife: 22,
          gravity: -0.02,
        });
      }
    } else if (event.kind === 'shield') {
      for (const tSlot of targets) {
        const tgt = getSlotCenter(event.side, tSlot, doubles);
        shieldsRef.current.push({ cx: tgt.x, cy: tgt.y, radius: 18, color: event.color, life: 0, maxLife: 22 });
        ringsRef.current.push({ cx: tgt.x, cy: tgt.y, rStart: 14, rEnd: 26, color: secColor, dashed: true, life: 0, maxLife: 20 });
      }
    } else if (event.kind === 'buff' || event.kind === 'heal') {
      const c1 = event.kind === 'heal' ? '#34d399' : event.color;
      const c2 = '#fef08a';
      for (const tSlot of targets) {
        const tgt = getSlotCenter(event.side, tSlot, doubles);
        ringsRef.current.push({ cx: tgt.x, cy: tgt.y + 4, rStart: 10, rEnd: 24, color: c1, dashed: true, life: 0, maxLife: 20 });
        for (let i = 0; i < 14; i++) {
          particlesRef.current.push({
            x: tgt.x + (Math.random() - 0.5) * 26,
            y: tgt.y + 12,
            vx: (Math.random() - 0.5) * 0.45,
            vy: -(1.1 + Math.random() * 1.3),
            size: i % 3 === 0 ? 3 : 2,
            color: i % 2 === 0 ? c1 : c2,
            shape: event.kind === 'heal' ? 'star' : 'rect',
            life: 0,
            maxLife: 20,
            gravity: -0.03,
          });
        }
      }
    } else if (event.kind === 'debuff' || event.kind === 'status') {
      for (const tSlot of targets) {
        const tgt = getSlotCenter(event.side, tSlot, doubles);
        ringsRef.current.push({ cx: tgt.x, cy: tgt.y, rStart: 24, rEnd: 6, color: event.color, dashed: true, life: 0, maxLife: 20 });
        spawnBurstParticles(tgt.x, tgt.y, 10, 'rect', event.color, '#ffffff', 0.03, 1.1);
      }
    } else if (event.kind === 'slash') {
      for (const tSlot of targets) {
        const tgt = getSlotCenter(event.side, tSlot, doubles);
        slashesRef.current.push(
          { cx: tgt.x, cy: tgt.y, radius: 18, angle: -0.7, color: event.color, delay: 0, life: 0, maxLife: 13 },
          { cx: tgt.x + 2, cy: tgt.y - 2, radius: 16, angle: 0.65, color: '#ffffff', delay: 3, life: 0, maxLife: 12 }
        );
        spawnBurstParticles(tgt.x, tgt.y, 12, 'rect', event.color, '#ffffff', 0.05, 1.8);
      }
    } else if (event.kind === 'impact') {
      for (const tSlot of targets) {
        const tgt = getSlotCenter(event.side, tSlot, doubles);
        ringsRef.current.push(
          { cx: tgt.x, cy: tgt.y, rStart: 4, rEnd: 24, color: '#ffffff', dashed: false, life: 0, maxLife: 14 },
          { cx: tgt.x, cy: tgt.y, rStart: 8, rEnd: 28, color: event.color, dashed: true, life: 0, maxLife: 16 }
        );
        spawnBurstParticles(tgt.x, tgt.y, 14, 'rect', event.color, '#ffffff', 0.06, 2.0);
      }
    } else if (event.kind === 'bolt' || event.kind === 'sig_thunder') {
      const isSig = event.kind === 'sig_thunder';
      for (const tSlot of targets) {
        const tgt = getSlotCenter(event.side, tSlot, doubles);
        const bolts = isSig ? 3 : 1;
        for (let b = 0; b < bolts; b++) {
          boltsRef.current.push({
            x0: tgt.x + (b - 1) * 14 + (Math.random() - 0.5) * 6,
            y0: 4,
            x1: tgt.x + (b - 1) * 5,
            y1: tgt.y + 4,
            color: b === 1 && isSig ? '#38bdf8' : event.color,
            thick: isSig ? 3 : event.intensity === 'heavy' ? 3 : 2,
            seed: event.id + b + tSlot * 3,
            delay: b * 3,
            life: 0,
            maxLife: 14,
          });
        }
        ringsRef.current.push({
          cx: tgt.x,
          cy: tgt.y + 2,
          rStart: 4,
          rEnd: isSig ? 30 : 22,
          color: '#fef08a',
          dashed: true,
          life: 0,
          maxLife: 18,
        });
        spawnBurstParticles(tgt.x, tgt.y, isSig ? 18 : 12, 'star', '#facc15', '#ffffff', 0.02, 2.0);
      }
    } else if (event.kind === 'flame' || event.kind === 'sig_inferno') {
      const isSig = event.kind === 'sig_inferno';
      for (const tSlot of targets) {
        const tgt = getSlotCenter(event.side, tSlot, doubles);
        beamsRef.current.push({
          x0: src.x,
          y0: src.y,
          x1: tgt.x,
          y1: tgt.y,
          color: event.color,
          coreColor: isSig ? '#fef08a' : '#ffffff',
          width: isSig ? 7 : 5,
          mode: 'orb',
          life: 0,
          maxLife: 16,
        });
        if (isSig) {
          pillarsRef.current.push(
            { cx: tgt.x - 10, cy: tgt.y + 12, height: 34, width: 7, color: event.color, tipColor: secColor, delay: 4, life: 0, maxLife: 18 },
            { cx: tgt.x, cy: tgt.y + 14, height: 42, width: 9, color: event.color, tipColor: '#ffffff', delay: 2, life: 0, maxLife: 20 },
            { cx: tgt.x + 10, cy: tgt.y + 12, height: 34, width: 7, color: event.color, tipColor: secColor, delay: 6, life: 0, maxLife: 18 }
          );
        }
        ringsRef.current.push({ cx: tgt.x, cy: tgt.y, rStart: 4, rEnd: isSig ? 30 : 22, color: event.color, dashed: true, life: 0, maxLife: 18 });
        spawnBurstParticles(tgt.x, tgt.y, isSig ? 18 : 12, 'rect', event.color, secColor, -0.04, 1.7);
      }
    } else if (event.kind === 'wave' || event.kind === 'sig_rift') {
      const isSig = event.kind === 'sig_rift';
      for (const tSlot of targets) {
        const tgt = getSlotCenter(event.side, tSlot, doubles);
        beamsRef.current.push({
          x0: src.x,
          y0: src.y,
          x1: tgt.x,
          y1: tgt.y,
          color: event.color,
          coreColor: secColor,
          width: isSig ? 8 : 6,
          mode: 'wave',
          life: 0,
          maxLife: 18,
        });
        if (isSig) {
          slashesRef.current.push(
            { cx: tgt.x, cy: tgt.y, radius: 26, angle: -0.5, color: secColor, delay: 3, life: 0, maxLife: 16 },
            { cx: tgt.x, cy: tgt.y, radius: 24, angle: 0.5, color: '#ffffff', delay: 5, life: 0, maxLife: 16 }
          );
        }
        ringsRef.current.push({ cx: tgt.x, cy: tgt.y, rStart: 5, rEnd: isSig ? 30 : 22, color: event.color, dashed: false, life: 0, maxLife: 18 });
        spawnBurstParticles(tgt.x, tgt.y, isSig ? 16 : 12, isSig ? 'diamond' : 'rect', event.color, '#ffffff', 0.03, 1.8);
      }
    } else if (event.kind === 'frost') {
      for (const tSlot of targets) {
        const tgt = getSlotCenter(event.side, tSlot, doubles);
        beamsRef.current.push({
          x0: src.x,
          y0: src.y,
          x1: tgt.x,
          y1: tgt.y,
          color: event.color,
          coreColor: '#ffffff',
          width: event.intensity === 'heavy' ? 5 : 4,
          mode: 'beam',
          life: 0,
          maxLife: 16,
        });
        ringsRef.current.push({ cx: tgt.x, cy: tgt.y, rStart: 6, rEnd: 24, color: '#e0f2fe', dashed: true, life: 0, maxLife: 18 });
        spawnBurstParticles(tgt.x, tgt.y, 14, 'diamond', '#67e8f9', '#ffffff', 0.01, 1.7);
      }
    } else if (event.kind === 'quake' || event.kind === 'sig_blades') {
      const isSig = event.kind === 'sig_blades';
      for (const tSlot of targets) {
        const tgt = getSlotCenter(event.side, tSlot, doubles);
        const cols = isSig ? 4 : 3;
        for (let k = 0; k < cols; k++) {
          pillarsRef.current.push({
            cx: tgt.x + (k - (cols - 1) / 2) * 11,
            cy: tgt.y + 14,
            height: (isSig ? 34 : 24) + (k % 2) * 8,
            width: isSig ? 6 : 5,
            color: event.color,
            tipColor: isSig ? '#fef08a' : '#ffffff',
            delay: k * 2,
            life: 0,
            maxLife: 18,
          });
        }
        ringsRef.current.push({ cx: tgt.x, cy: tgt.y + 6, rStart: 6, rEnd: isSig ? 30 : 22, color: event.color, dashed: true, life: 0, maxLife: 18 });
        spawnBurstParticles(tgt.x, tgt.y + 4, isSig ? 16 : 10, 'rect', event.color, secColor, 0.08, 1.9);
      }
    } else if (event.kind === 'orb' || event.kind === 'sig_astral') {
      const isSig = event.kind === 'sig_astral';
      for (const tSlot of targets) {
        const tgt = getSlotCenter(event.side, tSlot, doubles);
        const orbs = isSig ? 3 : 1;
        for (let k = 0; k < orbs; k++) {
          beamsRef.current.push({
            x0: src.x + (k - 1) * 10,
            y0: src.y - k * 8,
            x1: tgt.x,
            y1: tgt.y,
            color: k === 1 && isSig ? secColor : event.color,
            coreColor: '#ffffff',
            width: isSig ? 7 : 6,
            mode: 'orb',
            life: -k * 3,
            maxLife: 17,
          });
        }
        ringsRef.current.push({ cx: tgt.x, cy: tgt.y, rStart: 4, rEnd: isSig ? 28 : 22, color: event.color, dashed: false, life: 0, maxLife: 18 });
        spawnBurstParticles(tgt.x, tgt.y, isSig ? 18 : 12, isSig ? 'star' : 'rect', event.color, secColor, 0.01, 1.8);
      }
    } else if (event.kind === 'beam' || event.kind === 'sig_hyper') {
      const isSig = event.kind === 'sig_hyper';
      for (const tSlot of targets) {
        const tgt = getSlotCenter(event.side, tSlot, doubles);
        beamsRef.current.push({
          x0: src.x,
          y0: src.y,
          x1: tgt.x,
          y1: tgt.y,
          color: event.color,
          coreColor: isSig ? '#fef08a' : '#ffffff',
          width: isSig ? 9 : event.intensity === 'heavy' ? 7 : 5,
          mode: 'beam',
          life: 0,
          maxLife: isSig ? 22 : 17,
        });
        ringsRef.current.push(
          { cx: tgt.x, cy: tgt.y, rStart: 3, rEnd: isSig ? 34 : 24, color: event.color, dashed: false, life: 0, maxLife: 18 },
          ...(isSig
            ? [{ cx: tgt.x, cy: tgt.y, rStart: 8, rEnd: 26, color: '#ffffff', dashed: true, life: 0, maxLife: 22 }]
            : [])
        );
        spawnBurstParticles(tgt.x, tgt.y, isSig ? 20 : 12, isSig ? 'star' : 'rect', event.color, secColor, 0.015, 2.1);
      }
    } else if (event.kind === 'sig_meteor') {
      for (const tSlot of targets) {
        const tgt = getSlotCenter(event.side, tSlot, doubles);
        for (let m = 0; m < 3; m++) {
          beamsRef.current.push({
            x0: tgt.x - 44 + m * 16,
            y0: 4,
            x1: tgt.x + (m - 1) * 7,
            y1: tgt.y + (m % 2) * 4,
            color: m === 1 ? '#facc15' : event.color,
            coreColor: '#ffffff',
            width: 8,
            mode: 'meteor',
            life: -m * 3,
            maxLife: 16,
          });
        }
        ringsRef.current.push(
          { cx: tgt.x, cy: tgt.y, rStart: 5, rEnd: 32, color: '#fb923c', dashed: true, life: 0, maxLife: 22 },
          { cx: tgt.x, cy: tgt.y, rStart: 12, rEnd: 26, color: '#ffffff', dashed: false, life: 0, maxLife: 20 }
        );
        spawnBurstParticles(tgt.x, tgt.y, 18, 'star', '#fde047', event.color, 0.04, 2.2);
      }
    } else if (event.kind === 'sig_combo') {
      for (const tSlot of targets) {
        const tgt = getSlotCenter(event.side, tSlot, doubles);
        slashesRef.current.push(
          { cx: tgt.x - 4, cy: tgt.y - 3, radius: 19, angle: -0.75, color: event.color, delay: 0, life: 0, maxLife: 12 },
          { cx: tgt.x + 4, cy: tgt.y + 2, radius: 20, angle: 0.75, color: '#ffffff', delay: 3, life: 0, maxLife: 12 },
          { cx: tgt.x, cy: tgt.y, radius: 24, angle: -0.15, color: '#fde047', delay: 6, life: 0, maxLife: 14 }
        );
        ringsRef.current.push({ cx: tgt.x, cy: tgt.y, rStart: 6, rEnd: 28, color: event.color, dashed: true, life: 0, maxLife: 18 });
        spawnBurstParticles(tgt.x, tgt.y, 16, 'star', '#ffffff', event.color, 0.04, 2.1);
      }
    }

    const startLoop = () => {
      if (rafRef.current !== null) return;
      const tick = () => {
        if (speedModeRef.current === 'skip') {
          particlesRef.current = [];
          ringsRef.current = [];
          beamsRef.current = [];
          boltsRef.current = [];
          slashesRef.current = [];
          pillarsRef.current = [];
          shieldsRef.current = [];
          const clearCtx = canvasRef.current?.getContext('2d');
          if (clearCtx) clearCtx.clearRect(0, 0, W, H);
          rafRef.current = null;
          return;
        }
        const canvas = canvasRef.current;
        if (!canvas) {
          rafRef.current = null;
          return;
        }
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const step = speedModeRef.current === 2 ? 2 : 1;
        ctx.imageSmoothingEnabled = false;
        ctx.clearRect(0, 0, W, H);

        // Beams / Flying Orbs / Waves / Meteors
        beamsRef.current = beamsRef.current.filter((b) => {
          b.life += step;
          if (b.life < 0) return true;
          const t = Math.min(1, b.life / b.maxLife);
          if (b.mode === 'beam') {
            const steps = 20;
            for (let i = 0; i <= steps; i++) {
              const frac = i / steps;
              if (frac > Math.min(1, t * 2.2)) break;
              const px = Math.round(b.x0 + (b.x1 - b.x0) * frac);
              const py = Math.round(b.y0 + (b.y1 - b.y0) * frac);
              const half = Math.floor(b.width / 2);
              ctx.fillStyle = b.color;
              ctx.fillRect(px - half, py - half, b.width, b.width);
              const coreSize = Math.max(1, b.width - 3);
              ctx.fillStyle = b.coreColor;
              ctx.fillRect(px - Math.floor(coreSize / 2), py - Math.floor(coreSize / 2), coreSize, coreSize);
            }
          } else {
            const head = Math.min(1, t * 1.35);
            const px = Math.round(b.x0 + (b.x1 - b.x0) * head);
            const py = Math.round(b.y0 + (b.y1 - b.y0) * head);
            const r = Math.max(3, Math.round(b.width * 0.7));
            drawPixelDiamond(ctx, px, py, r, b.color);
            // Short glowing trail behind orb/wave/meteor
            const tail = Math.max(0, head - 0.18);
            const tx0 = Math.round(b.x0 + (b.x1 - b.x0) * tail);
            const ty0 = Math.round(b.y0 + (b.y1 - b.y0) * tail);
            drawPixelSegment(ctx, tx0, ty0, px, py, Math.max(2, Math.floor(b.width / 2)), b.coreColor);
          }
          return b.life < b.maxLife;
        });

        // Ground Pillars / Tectonic Blades / Inferno Plumes
        pillarsRef.current = pillarsRef.current.filter((p) => {
          if (p.delay > 0) {
            p.delay = Math.max(0, p.delay - step);
            return true;
          }
          p.life += step;
          const t = Math.min(1, p.life / p.maxLife);
          const rise = t < 0.4 ? t / 0.4 : 1 - (t - 0.4) / 0.6;
          const h = Math.max(2, Math.round(p.height * rise));
          const x = Math.round(p.cx - p.width / 2);
          const y = Math.round(p.cy - h);
          ctx.fillStyle = p.color;
          ctx.fillRect(x, y, p.width, h);
          ctx.fillStyle = p.tipColor;
          ctx.fillRect(x + 1, y, Math.max(1, p.width - 2), Math.min(4, h));
          return p.life < p.maxLife;
        });

        // Diagonal / Cross Slashes
        slashesRef.current = slashesRef.current.filter((s) => {
          if (s.delay > 0) {
            s.delay = Math.max(0, s.delay - step);
            return true;
          }
          s.life += step;
          const t = Math.min(1, s.life / s.maxLife);
          const prog = Math.min(1, t * 1.6);
          const x0 = s.cx - Math.cos(s.angle) * s.radius;
          const y0 = s.cy - Math.sin(s.angle) * s.radius;
          const x1 = x0 + Math.cos(s.angle) * s.radius * 2 * prog;
          const y1 = y0 + Math.sin(s.angle) * s.radius * 2 * prog;
          drawPixelSegment(ctx, x0, y0, x1, y1, 4, s.color);
          drawPixelSegment(ctx, x0, y0, x1, y1, 2, '#ffffff');
          return s.life < s.maxLife;
        });

        // Jagged Lightning Bolts
        boltsRef.current = boltsRef.current.filter((b) => {
          if (b.delay > 0) {
            b.delay = Math.max(0, b.delay - step);
            return true;
          }
          b.life += step;
          drawPixelLightning(ctx, b.x0, b.y0, b.x1, b.y1, b.thick, b.seed, b.color);
          return b.life < b.maxLife;
        });

        // Defensive Shields
        shieldsRef.current = shieldsRef.current.filter((sh) => {
          sh.life += step;
          const prog = Math.min(1, sh.life / sh.maxLife);
          const pulseR = sh.radius + Math.sin(prog * Math.PI) * 3;
          drawPixelShield(ctx, sh.cx, sh.cy, Math.round(pulseR), sh.color);
          return sh.life < sh.maxLife;
        });

        // Concentric pixel rings
        ringsRef.current = ringsRef.current.filter((r) => {
          r.life += step;
          const t = Math.min(1, r.life / r.maxLife);
          const radius = r.rStart + (r.rEnd - r.rStart) * t;
          drawPixelCircle(ctx, r.cx, r.cy, Math.max(2, radius), r.color, r.dashed);
          return r.life < r.maxLife;
        });

        // Pixel particles
        particlesRef.current = particlesRef.current.filter((p) => {
          for (let s = 0; s < step; s++) {
            p.life++;
            p.x += p.vx;
            p.y += p.vy;
            p.vy += p.gravity;
          }
          if (p.shape === 'star') {
            drawPixelStar(ctx, p.x, p.y, Math.max(2, Math.round(p.size)), p.color);
          } else if (p.shape === 'diamond') {
            drawPixelDiamond(ctx, p.x, p.y, Math.max(1, Math.round(p.size - 1)), p.color);
          } else {
            ctx.fillStyle = p.color;
            ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
          }
          return p.life < p.maxLife;
        });

        if (
          particlesRef.current.length > 0 ||
          ringsRef.current.length > 0 ||
          beamsRef.current.length > 0 ||
          boltsRef.current.length > 0 ||
          slashesRef.current.length > 0 ||
          pillarsRef.current.length > 0 ||
          shieldsRef.current.length > 0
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
