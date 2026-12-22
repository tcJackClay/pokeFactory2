import { useEffect, useRef } from 'react';
import { battleAudio, type BattleSpeedMode } from '../utils/battleAudio';
import type { MoveVfxKind } from './moveVfxCatalog';

export interface CanvasVfxEvent {
  id: number;
  kind: 'summon' | 'capture' | 'shiny' | 'status' | MoveVfxKind;
  side: 'enemy' | 'player';
  slot?: number;
  attackerSide?: 'enemy' | 'player';
  attackerSlot?: number;
  targetSlots?: number[];
  targets?: Array<{ side: 'enemy' | 'player'; slot: number }>;
  doubles?: boolean;
  color: string;
  secondaryColor?: string;
  intensity?: 'normal' | 'heavy' | 'signature';
}

interface BattleCanvasVfxProps {
  event: CanvasVfxEvent | null;
  speedMode?: BattleSpeedMode;
}

interface VfxParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  shape: 'orb' | 'star' | 'shard' | 'streak' | 'ember';
  life: number;
  maxLife: number;
  gravity: number;
  drag: number;
}

interface VfxRing {
  cx: number;
  cy: number;
  rStart: number;
  rEnd: number;
  color: string;
  lineWidth: number;
  dashed: boolean;
  delay: number;
  life: number;
  maxLife: number;
}

interface VfxBeam {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  color: string;
  coreColor: string;
  width: number;
  mode: 'beam' | 'orb' | 'wave' | 'meteor' | 'flame';
  delay: number;
  life: number;
  maxLife: number;
}

interface VfxBolt {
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

interface VfxSlash {
  cx: number;
  cy: number;
  radius: number;
  angle: number;
  curve: number;
  color: string;
  delay: number;
  life: number;
  maxLife: number;
}

interface VfxPillar {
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

interface VfxShield {
  cx: number;
  cy: number;
  radius: number;
  color: string;
  life: number;
  maxLife: number;
}

const W = 480;
const H = 280;

function getSlotCenter(side: 'enemy' | 'player', slot: number, doubles: boolean): { x: number; y: number } {
  if (!doubles) {
    return side === 'enemy' ? { x: W * 0.74, y: H * 0.36 } : { x: W * 0.25, y: H * 0.67 };
  }
  if (side === 'enemy') {
    return slot === 0 ? { x: W * 0.56, y: H * 0.37 } : { x: W * 0.82, y: H * 0.45 };
  }
  return slot === 0 ? { x: W * 0.16, y: H * 0.58 } : { x: W * 0.38, y: H * 0.72 };
}

function drawGlowStroke(
  ctx: CanvasRenderingContext2D,
  color: string,
  outerWidth: number,
  innerWidth: number,
  alpha: number,
  buildPath: () => void
) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Outer vibrant glow halo
  ctx.globalAlpha = alpha * 0.42;
  ctx.strokeStyle = color;
  ctx.lineWidth = outerWidth;
  ctx.beginPath();
  buildPath();
  ctx.stroke();

  // Mid saturated body
  ctx.globalAlpha = alpha * 0.88;
  ctx.lineWidth = outerWidth * 0.58;
  ctx.beginPath();
  buildPath();
  ctx.stroke();

  // Razor-bright white inner core
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = innerWidth;
  ctx.beginPath();
  buildPath();
  ctx.stroke();

  ctx.restore();
}

function drawStarFlare(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color: string,
  alpha: number
) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(cx, cy - r * 1.45);
  ctx.quadraticCurveTo(cx + r * 0.22, cy - r * 0.22, cx + r * 1.45, cy);
  ctx.quadraticCurveTo(cx + r * 0.22, cy + r * 0.22, cx, cy + r * 1.45);
  ctx.quadraticCurveTo(cx - r * 0.22, cy + r * 0.22, cx - r * 1.45, cy);
  ctx.quadraticCurveTo(cx - r * 0.22, cy - r * 0.22, cx, cy - r * 1.45);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(cx, cy, Math.max(1.5, r * 0.36), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawIceShard(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color: string,
  alpha: number
) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(cx, cy - r * 1.5);
  ctx.lineTo(cx + r * 0.8, cy);
  ctx.lineTo(cx, cy + r * 1.5);
  ctx.lineTo(cx - r * 0.8, cy);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(cx, cy - r * 0.75);
  ctx.lineTo(cx + r * 0.35, cy);
  ctx.lineTo(cx, cy + r * 0.75);
  ctx.lineTo(cx - r * 0.35, cy);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawLightningBolt(
  ctx: CanvasRenderingContext2D,
  b: VfxBolt,
  alpha: number
) {
  const segments = 7;
  const dx = b.x1 - b.x0;
  const dy = b.y1 - b.y0;
  const len = Math.max(1, Math.hypot(dx, dy));
  const nx = -dy / len;
  const ny = dx / len;

  const pts: Array<{ x: number; y: number }> = [{ x: b.x0, y: b.y0 }];
  for (let i = 1; i < segments; i++) {
    const t = i / segments;
    const jitter = Math.sin(b.seed * 6.7 + i * 2.9) * 20;
    pts.push({
      x: b.x0 + dx * t + nx * jitter,
      y: b.y0 + dy * t + ny * jitter,
    });
  }
  pts.push({ x: b.x1, y: b.y1 });

  drawGlowStroke(ctx, b.color, b.thick * 3.4, Math.max(1.8, b.thick * 0.9), alpha, () => {
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i].x, pts[i].y);
    }
  });

  // Secondary branch fork
  if (pts.length >= 5) {
    const branchBase = pts[2];
    const forkEnd = {
      x: branchBase.x + nx * 24 + dx * 0.12,
      y: branchBase.y + ny * 24 + dy * 0.16,
    };
    drawGlowStroke(ctx, b.color, b.thick * 1.9, 1.2, alpha * 0.85, () => {
      ctx.moveTo(branchBase.x, branchBase.y);
      ctx.lineTo(
        (branchBase.x + forkEnd.x) * 0.5 - nx * 8,
        (branchBase.y + forkEnd.y) * 0.5 + ny * 6
      );
      ctx.lineTo(forkEnd.x, forkEnd.y);
    });
  }
}

function drawHexShield(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color: string,
  alpha: number
) {
  ctx.save();
  const buildHex = (rad: number) => {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
      const x = cx + Math.cos(a) * rad;
      const y = cy + Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  };

  ctx.globalAlpha = alpha * 0.24;
  ctx.fillStyle = color;
  ctx.beginPath();
  buildHex(r);
  ctx.fill();

  drawGlowStroke(ctx, color, 6, 2, alpha, () => buildHex(r));
  ctx.restore();
}

/**
 * 480x280 HD Modern Vector & Additive-Glow Battle VFX Overlay.
 * Features white-core + colored glow strokes, tapered beams, crescent blades,
 * faceted ice/rock shards, branching lightning, and high-contrast bursts.
 */
export function BattleCanvasVfx({ event, speedMode }: BattleCanvasVfxProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<VfxParticle[]>([]);
  const ringsRef = useRef<VfxRing[]>([]);
  const beamsRef = useRef<VfxBeam[]>([]);
  const boltsRef = useRef<VfxBolt[]>([]);
  const slashesRef = useRef<VfxSlash[]>([]);
  const pillarsRef = useRef<VfxPillar[]>([]);
  const shieldsRef = useRef<VfxShield[]>([]);
  const rafRef = useRef<number | null>(null);
  const speedModeRef = useRef<BattleSpeedMode | undefined>(speedMode);
  speedModeRef.current = speedMode;
  const dpr = typeof window !== 'undefined' ? Math.min(2, window.devicePixelRatio || 1) : 1;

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
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
    }
  }, [speedMode, dpr]);

  useEffect(() => {
    if (!event) return;
    if ((speedModeRef.current ?? battleAudio.speedMode) === 'skip') return;

    const doubles = Boolean(event.doubles);
    const attackerSide = event.attackerSide ?? (event.side === 'enemy' ? 'player' : 'enemy');
    const origin = getSlotCenter(attackerSide, event.attackerSlot ?? 0, doubles);
    const targetCenters =
      event.targets && event.targets.length > 0
        ? event.targets.map((t) => getSlotCenter(t.side, t.slot, doubles))
        : (event.targetSlots && event.targetSlots.length > 0 ? event.targetSlots : [event.slot ?? 0]).map((s) =>
            getSlotCenter(event.side, s, doubles)
          );
    const accent = event.secondaryColor ?? '#ffffff';
    const mult = event.intensity === 'signature' ? 1.38 : event.intensity === 'heavy' ? 1.18 : 1;

    const spawnBurstParticles = (
      cx: number,
      cy: number,
      count: number,
      colors: string[],
      shape: VfxParticle['shape'] = 'orb',
      speedMin = 2.6,
      speedMax = 7.2,
      sizeBase = 4.2,
      gravity = 0.06,
      maxLife = 20
    ) => {
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
        const speed = speedMin + Math.random() * (speedMax - speedMin);
        particlesRef.current.push({
          x: cx + (Math.random() - 0.5) * 14,
          y: cy + (Math.random() - 0.5) * 14,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: sizeBase + Math.random() * 2.5,
          color: colors[i % colors.length],
          shape,
          life: 0,
          maxLife: Math.round(maxLife + Math.random() * 6),
          gravity,
          drag: 0.94,
        });
      }
    };

    switch (event.kind) {
      case 'summon':
      case 'capture': {
        for (const c of targetCenters) {
          ringsRef.current.push(
            {
              cx: c.x,
              cy: c.y,
              rStart: 8,
              rEnd: 58,
              color: event.color,
              lineWidth: 4,
              dashed: false,
              delay: 0,
              life: 0,
              maxLife: 18,
            },
            {
              cx: c.x,
              cy: c.y,
              rStart: 4,
              rEnd: 40,
              color: '#ffffff',
              lineWidth: 2.5,
              dashed: true,
              delay: 2,
              life: 0,
              maxLife: 16,
            }
          );
          spawnBurstParticles(c.x, c.y, 12, [event.color, '#ffffff', '#fde047'], 'star', 2.4, 5.8, 4.5, 0.04, 18);
        }
        break;
      }

      case 'shiny': {
        for (const c of targetCenters) {
          ringsRef.current.push({
            cx: c.x,
            cy: c.y,
            rStart: 10,
            rEnd: 64,
            color: '#fde047',
            lineWidth: 3.5,
            dashed: true,
            delay: 0,
            life: 0,
            maxLife: 22,
          });
          spawnBurstParticles(c.x, c.y - 6, 16, ['#fde047', '#fef08a', '#ffffff'], 'star', 1.8, 4.8, 5.5, 0.02, 24);
        }
        break;
      }

      case 'slash': {
        for (const c of targetCenters) {
          slashesRef.current.push(
            {
              cx: c.x,
              cy: c.y,
              radius: Math.round(44 * mult),
              angle: -0.78,
              curve: 18,
              color: event.color,
              delay: 0,
              life: 0,
              maxLife: 14,
            },
            {
              cx: c.x + 6,
              cy: c.y - 4,
              radius: Math.round(40 * mult),
              angle: 0.72,
              curve: -16,
              color: accent,
              delay: 4,
              life: 0,
              maxLife: 14,
            }
          );
          ringsRef.current.push({
            cx: c.x,
            cy: c.y,
            rStart: 6,
            rEnd: 46 * mult,
            color: event.color,
            lineWidth: 3.5,
            dashed: false,
            delay: 2,
            life: 0,
            maxLife: 14,
          });
          spawnBurstParticles(c.x, c.y, Math.round(14 * mult), [event.color, '#ffffff', accent], 'streak', 3.5, 8.2, 4, 0.06, 16);
        }
        break;
      }

      case 'sig_combo': {
        for (const c of targetCenters) {
          const angles = [-0.85, 0.8, -0.25, 1.35, -1.35];
          angles.forEach((angle, idx) => {
            slashesRef.current.push({
              cx: c.x + (idx % 2 === 0 ? -8 : 8),
              cy: c.y + (idx % 3 === 0 ? -6 : 6),
              radius: 50,
              angle,
              curve: idx % 2 === 0 ? 20 : -20,
              color: idx % 2 === 0 ? event.color : accent,
              delay: idx * 2,
              life: 0,
              maxLife: 14,
            });
          });
          ringsRef.current.push(
            { cx: c.x, cy: c.y, rStart: 8, rEnd: 68, color: event.color, lineWidth: 5, dashed: false, delay: 2, life: 0, maxLife: 18 },
            { cx: c.x, cy: c.y, rStart: 4, rEnd: 52, color: '#ffffff', lineWidth: 3, dashed: false, delay: 6, life: 0, maxLife: 16 }
          );
          spawnBurstParticles(c.x, c.y, 24, [event.color, '#ffffff', '#facc15'], 'streak', 4.2, 9.8, 5, 0.05, 18);
        }
        break;
      }

      case 'impact': {
        for (const c of targetCenters) {
          ringsRef.current.push(
            {
              cx: c.x,
              cy: c.y,
              rStart: 8,
              rEnd: 58 * mult,
              color: event.color,
              lineWidth: 5,
              dashed: false,
              delay: 0,
              life: 0,
              maxLife: 16,
            },
            {
              cx: c.x,
              cy: c.y,
              rStart: 4,
              rEnd: 38 * mult,
              color: '#ffffff',
              lineWidth: 3,
              dashed: true,
              delay: 2,
              life: 0,
              maxLife: 15,
            }
          );
          spawnBurstParticles(c.x, c.y, Math.round(14 * mult), [event.color, '#ffffff', accent], 'star', 3.2, 7.6, 5, 0.04, 16);
          spawnBurstParticles(c.x, c.y, 10, ['#ffffff', event.color], 'streak', 4.5, 9.2, 4, 0.05, 15);
        }
        break;
      }

      case 'bolt':
      case 'sig_thunder': {
        const boltCount = event.kind === 'sig_thunder' ? 4 : event.intensity === 'heavy' ? 3 : 2;
        for (const c of targetCenters) {
          for (let b = 0; b < boltCount; b++) {
            boltsRef.current.push({
              x0: c.x + (b - 1) * 28 + (Math.random() - 0.5) * 14,
              y0: 4,
              x1: c.x + (Math.random() - 0.5) * 14,
              y1: c.y + 8,
              color: event.color,
              thick: event.kind === 'sig_thunder' ? 5.2 : 3.8,
              seed: event.id + b * 3.1,
              delay: b * 3,
              life: 0,
              maxLife: 16,
            });
          }
          ringsRef.current.push({
            cx: c.x,
            cy: c.y,
            rStart: 8,
            rEnd: event.kind === 'sig_thunder' ? 70 : 52,
            color: '#fef08a',
            lineWidth: 4.5,
            dashed: true,
            delay: 2,
            life: 0,
            maxLife: 18,
          });
          spawnBurstParticles(c.x, c.y, Math.round(16 * mult), ['#facc15', '#ffffff', '#7dd3fc'], 'streak', 3.5, 8.8, 4.5, 0.04, 18);
        }
        break;
      }

      case 'flame':
      case 'sig_inferno': {
        for (const c of targetCenters) {
          beamsRef.current.push({
            x0: origin.x,
            y0: origin.y,
            x1: c.x,
            y1: c.y,
            color: event.color,
            coreColor: '#fef08a',
            width: event.kind === 'sig_inferno' ? 32 : 22,
            mode: 'flame',
            delay: 0,
            life: 0,
            maxLife: 20,
          });
          ringsRef.current.push({
            cx: c.x,
            cy: c.y,
            rStart: 10,
            rEnd: event.kind === 'sig_inferno' ? 70 : 52,
            color: '#fb923c',
            lineWidth: 5,
            dashed: false,
            delay: 4,
            life: 0,
            maxLife: 18,
          });
          spawnBurstParticles(c.x, c.y, Math.round(20 * mult), ['#f97316', '#fde047', '#ef4444', '#ffffff'], 'ember', 2.4, 6.8, 6, -0.14, 22);
        }
        break;
      }

      case 'wave':
      case 'sig_rift': {
        for (const c of targetCenters) {
          beamsRef.current.push({
            x0: origin.x,
            y0: origin.y,
            x1: c.x,
            y1: c.y,
            color: event.color,
            coreColor: event.kind === 'sig_rift' ? '#e9d5ff' : '#e0f2fe',
            width: event.kind === 'sig_rift' ? 28 : 20,
            mode: 'wave',
            delay: 0,
            life: 0,
            maxLife: 20,
          });
          ringsRef.current.push(
            {
              cx: c.x,
              cy: c.y,
              rStart: 10,
              rEnd: 62 * mult,
              color: event.color,
              lineWidth: 4.5,
              dashed: false,
              delay: 3,
              life: 0,
              maxLife: 18,
            }
          );
          spawnBurstParticles(c.x, c.y, Math.round(18 * mult), [event.color, '#ffffff', accent], 'orb', 2.8, 7.2, 5, 0.14, 20);
        }
        break;
      }

      case 'frost': {
        for (const c of targetCenters) {
          for (let i = 0; i < 6; i++) {
            const ang = (i / 6) * Math.PI * 2;
            particlesRef.current.push({
              x: c.x + Math.cos(ang) * 34,
              y: c.y + Math.sin(ang) * 28,
              vx: -Math.cos(ang) * 3.1,
              vy: -Math.sin(ang) * 2.5,
              size: 8.5,
              color: '#67e8f9',
              shape: 'shard',
              life: 0,
              maxLife: 18,
              gravity: 0,
              drag: 0.96,
            });
          }
          ringsRef.current.push({
            cx: c.x,
            cy: c.y,
            rStart: 8,
            rEnd: 56 * mult,
            color: '#a5f3fc',
            lineWidth: 3.5,
            dashed: true,
            delay: 3,
            life: 0,
            maxLife: 18,
          });
          spawnBurstParticles(c.x, c.y, 14, ['#67e8f9', '#ffffff', '#bae6fd'], 'shard', 2.5, 6.2, 5.5, 0.03, 20);
        }
        break;
      }

      case 'quake':
      case 'sig_blades': {
        const pillarCount = event.kind === 'sig_blades' ? 6 : 4;
        for (const c of targetCenters) {
          for (let i = 0; i < pillarCount; i++) {
            const offsetX = (i - (pillarCount - 1) / 2) * 22;
            pillarsRef.current.push({
              cx: c.x + offsetX,
              cy: c.y + 24,
              height: (event.kind === 'sig_blades' ? 76 : 56) + (i % 2) * 16,
              width: event.kind === 'sig_blades' ? 16 : 13,
              color: event.color,
              tipColor: accent,
              delay: i * 2,
              life: 0,
              maxLife: 19,
            });
          }
          ringsRef.current.push({
            cx: c.x,
            cy: c.y + 18,
            rStart: 12,
            rEnd: 74 * mult,
            color: event.color,
            lineWidth: 4,
            dashed: true,
            delay: 1,
            life: 0,
            maxLife: 18,
          });
          spawnBurstParticles(c.x, c.y + 8, Math.round(16 * mult), [event.color, '#fde68a', '#ffffff'], 'shard', 3.0, 7.0, 5, 0.24, 20);
        }
        break;
      }

      case 'beam':
      case 'sig_hyper': {
        for (const c of targetCenters) {
          beamsRef.current.push({
            x0: origin.x,
            y0: origin.y,
            x1: c.x,
            y1: c.y,
            color: event.color,
            coreColor: '#ffffff',
            width: event.kind === 'sig_hyper' ? 28 : 18,
            mode: 'beam',
            delay: 0,
            life: 0,
            maxLife: 20,
          });
          ringsRef.current.push(
            {
              cx: c.x,
              cy: c.y,
              rStart: 8,
              rEnd: event.kind === 'sig_hyper' ? 72 : 52,
              color: event.color,
              lineWidth: 4.5,
              dashed: false,
              delay: 4,
              life: 0,
              maxLife: 17,
            }
          );
          spawnBurstParticles(c.x, c.y, Math.round(18 * mult), [event.color, '#ffffff', accent], 'star', 3.2, 8.2, 5, 0.03, 18);
        }
        break;
      }

      case 'orb':
      case 'sig_astral': {
        for (const c of targetCenters) {
          beamsRef.current.push({
            x0: origin.x,
            y0: origin.y,
            x1: c.x,
            y1: c.y,
            color: event.color,
            coreColor: accent,
            width: event.kind === 'sig_astral' ? 22 : 16,
            mode: 'orb',
            delay: 0,
            life: 0,
            maxLife: 18,
          });
          if (event.kind === 'sig_astral') {
            ringsRef.current.push(
              { cx: c.x, cy: c.y, rStart: 70, rEnd: 14, color: '#e879f9', lineWidth: 3.5, dashed: true, delay: 0, life: 0, maxLife: 16 },
              { cx: c.x, cy: c.y, rStart: 10, rEnd: 74, color: event.color, lineWidth: 5, dashed: false, delay: 6, life: 0, maxLife: 18 }
            );
          } else {
            ringsRef.current.push({
              cx: c.x,
              cy: c.y,
              rStart: 8,
              rEnd: 52,
              color: event.color,
              lineWidth: 4,
              dashed: false,
              delay: 5,
              life: 0,
              maxLife: 16,
            });
          }
          spawnBurstParticles(c.x, c.y, Math.round(18 * mult), [event.color, '#ffffff', accent], 'star', 2.8, 7.2, 5, 0.03, 20);
        }
        break;
      }

      case 'sig_meteor': {
        targetCenters.forEach((c, tIdx) => {
          for (let m = 0; m < 3; m++) {
            beamsRef.current.push({
              x0: c.x - 130 + m * 42,
              y0: -18,
              x1: c.x + (m - 1) * 20,
              y1: c.y + 8,
              color: m % 2 === 0 ? event.color : '#fb923c',
              coreColor: '#ffffff',
              width: 22,
              mode: 'meteor',
              delay: tIdx * 3 + m * 4,
              life: 0,
              maxLife: 17,
            });
          }
          ringsRef.current.push(
            { cx: c.x, cy: c.y, rStart: 12, rEnd: 78, color: '#fb923c', lineWidth: 5, dashed: false, delay: 5, life: 0, maxLife: 18 }
          );
          spawnBurstParticles(c.x, c.y, 24, [event.color, '#fb923c', '#fde047', '#ffffff'], 'ember', 3.4, 8.8, 5.5, 0.08, 22);
        });
        break;
      }

      case 'shield': {
        for (const c of targetCenters) {
          shieldsRef.current.push({
            cx: c.x,
            cy: c.y,
            radius: 44,
            color: event.color,
            life: 0,
            maxLife: 22,
          });
          ringsRef.current.push({
            cx: c.x,
            cy: c.y,
            rStart: 16,
            rEnd: 56,
            color: '#ffffff',
            lineWidth: 3,
            dashed: true,
            delay: 0,
            life: 0,
            maxLife: 20,
          });
        }
        break;
      }

      case 'heal': {
        for (const c of targetCenters) {
          ringsRef.current.push({
            cx: c.x,
            cy: c.y,
            rStart: 10,
            rEnd: 52,
            color: '#34d399',
            lineWidth: 3.5,
            dashed: false,
            delay: 0,
            life: 0,
            maxLife: 20,
          });
          for (let i = 0; i < 14; i++) {
            particlesRef.current.push({
              x: c.x + (Math.random() - 0.5) * 44,
              y: c.y + 24 + (Math.random() - 0.5) * 16,
              vx: (Math.random() - 0.5) * 0.9,
              vy: -(2.2 + Math.random() * 2.4),
              size: 5,
              color: i % 2 === 0 ? '#34d399' : '#fef08a',
              shape: 'star',
              life: 0,
              maxLife: 22,
              gravity: -0.04,
              drag: 0.98,
            });
          }
        }
        break;
      }

      case 'debuff': {
        for (const c of targetCenters) {
          ringsRef.current.push(
            { cx: c.x, cy: c.y, rStart: 54, rEnd: 12, color: event.color, lineWidth: 4, dashed: true, delay: 0, life: 0, maxLife: 19 },
            { cx: c.x, cy: c.y, rStart: 38, rEnd: 8, color: '#ffffff', lineWidth: 2.5, dashed: false, delay: 4, life: 0, maxLife: 16 }
          );
          for (let i = 0; i < 12; i++) {
            particlesRef.current.push({
              x: c.x + (Math.random() - 0.5) * 44,
              y: c.y - 26 + (Math.random() - 0.5) * 14,
              vx: (Math.random() - 0.5) * 1.1,
              vy: 2.0 + Math.random() * 2.2,
              size: 4.5,
              color: i % 2 === 0 ? event.color : '#cbd5e1',
              shape: 'orb',
              life: 0,
              maxLife: 20,
              gravity: 0.08,
              drag: 0.97,
            });
          }
        }
        break;
      }

      case 'buff':
      case 'status':
      default: {
        for (const c of targetCenters) {
          ringsRef.current.push({
            cx: c.x,
            cy: c.y,
            rStart: 12,
            rEnd: 54,
            color: event.color,
            lineWidth: 4,
            dashed: true,
            delay: 0,
            life: 0,
            maxLife: 20,
          });
          for (let i = 0; i < 14; i++) {
            particlesRef.current.push({
              x: c.x + (Math.random() - 0.5) * 44,
              y: c.y + 22 + (Math.random() - 0.5) * 14,
              vx: (Math.random() - 0.5) * 1.1,
              vy: -(2.4 + Math.random() * 2.4),
              size: 5,
              color: i % 2 === 0 ? event.color : '#ffffff',
              shape: 'star',
              life: 0,
              maxLife: 21,
              gravity: -0.04,
              drag: 0.98,
            });
          }
        }
        break;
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
        if (!ctx) {
          rafRef.current = null;
          return;
        }
        const currentSpeed = speedModeRef.current ?? battleAudio.speedMode;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        if (currentSpeed === 'skip') {
          particlesRef.current = [];
          ringsRef.current = [];
          beamsRef.current = [];
          boltsRef.current = [];
          slashesRef.current = [];
          pillarsRef.current = [];
          shieldsRef.current = [];
          ctx.clearRect(0, 0, W, H);
          rafRef.current = null;
          return;
        }

        const step = currentSpeed === 2 ? 2 : 1;
        ctx.clearRect(0, 0, W, H);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';

        // Beams, Flaming Streams, Aqua Waves, Projectiles & Meteors
        beamsRef.current = beamsRef.current.filter((b) => {
          if (b.delay > 0) {
            b.delay = Math.max(0, b.delay - step);
            return true;
          }
          b.life += step;
          const t = Math.min(1, b.life / b.maxLife);
          const alpha = t < 0.7 ? 1 : Math.max(0, (1 - t) / 0.3);

          if (b.mode === 'orb') {
            const prog = Math.min(1, t * 1.45);
            const curX = b.x0 + (b.x1 - b.x0) * prog;
            const curY = b.y0 + (b.y1 - b.y0) * prog;
            const tailX = b.x0 + (b.x1 - b.x0) * Math.max(0, prog - 0.32);
            const tailY = b.y0 + (b.y1 - b.y0) * Math.max(0, prog - 0.32);

            drawGlowStroke(ctx, b.color, b.width * 1.15, b.width * 0.36, alpha * 0.85, () => {
              ctx.moveTo(tailX, tailY);
              ctx.lineTo(curX, curY);
            });

            ctx.save();
            ctx.globalAlpha = alpha * 0.45;
            ctx.fillStyle = b.color;
            ctx.beginPath();
            ctx.arc(curX, curY, b.width * 1.35, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = alpha;
            ctx.fillStyle = b.coreColor;
            ctx.beginPath();
            ctx.arc(curX, curY, b.width * 0.62, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          } else if (b.mode === 'meteor') {
            const prog = Math.min(1, t * 1.4);
            const curX = b.x0 + (b.x1 - b.x0) * prog;
            const curY = b.y0 + (b.y1 - b.y0) * prog;
            const tailX = curX - (b.x1 - b.x0) * 0.42;
            const tailY = curY - (b.y1 - b.y0) * 0.42;

            drawGlowStroke(ctx, b.color, b.width * 1.3, b.width * 0.42, alpha, () => {
              ctx.moveTo(tailX, tailY);
              ctx.lineTo(curX, curY);
            });

            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(curX, curY, b.width * 0.65, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          } else if (b.mode === 'wave') {
            const reach = Math.min(1, t * 1.55);
            const curX = b.x0 + (b.x1 - b.x0) * reach;
            const curY = b.y0 + (b.y1 - b.y0) * reach;
            const midX = (b.x0 + curX) * 0.5;
            const midY = (b.y0 + curY) * 0.5 - 32 * Math.sin(t * Math.PI);

            drawGlowStroke(ctx, b.color, b.width * 1.35, b.width * 0.45, alpha, () => {
              ctx.moveTo(b.x0, b.y0);
              ctx.quadraticCurveTo(midX, midY, curX, curY);
            });
            drawStarFlare(ctx, curX, curY, b.width * 0.7, b.coreColor, alpha);
          } else if (b.mode === 'flame') {
            const reach = Math.min(1, t * 1.7);
            const endX = b.x0 + (b.x1 - b.x0) * reach;
            const endY = b.y0 + (b.y1 - b.y0) * reach;
            drawGlowStroke(ctx, b.color, b.width * 1.3, b.width * 0.45, alpha, () => {
              ctx.moveTo(b.x0, b.y0);
              ctx.lineTo(endX, endY);
            });
            // Overlapping fireball nodes along the flame jet
            for (let k = 1; k <= 5; k++) {
              const frac = (k / 5) * reach;
              const fx = b.x0 + (b.x1 - b.x0) * frac + Math.sin(b.life * 0.9 + k * 1.7) * 7;
              const fy = b.y0 + (b.y1 - b.y0) * frac + Math.cos(b.life * 0.8 + k * 2.1) * 7;
              const rad = b.width * (0.45 + frac * 0.45);
              ctx.save();
              ctx.globalAlpha = alpha * 0.55;
              ctx.fillStyle = b.color;
              ctx.beginPath();
              ctx.arc(fx, fy, rad, 0, Math.PI * 2);
              ctx.fill();
              ctx.globalAlpha = alpha * 0.9;
              ctx.fillStyle = b.coreColor;
              ctx.beginPath();
              ctx.arc(fx, fy, rad * 0.45, 0, Math.PI * 2);
              ctx.fill();
              ctx.restore();
            }
          } else {
            // High-intensity pulsed energy beam
            const reach = Math.min(1, t * 2.0);
            const endX = b.x0 + (b.x1 - b.x0) * reach;
            const endY = b.y0 + (b.y1 - b.y0) * reach;
            const pulse = 1 + Math.sin(t * Math.PI * 3) * 0.18;

            drawGlowStroke(ctx, b.color, b.width * 1.45 * pulse, b.width * 0.48 * pulse, alpha, () => {
              ctx.moveTo(b.x0, b.y0);
              ctx.lineTo(endX, endY);
            });
            drawStarFlare(ctx, endX, endY, b.width * 0.85, '#ffffff', alpha);
          }
          return b.life < b.maxLife;
        });

        // Tectonic / Crystal Pillars
        pillarsRef.current = pillarsRef.current.filter((p) => {
          if (p.delay > 0) {
            p.delay = Math.max(0, p.delay - step);
            return true;
          }
          p.life += step;
          const t = Math.min(1, p.life / p.maxLife);
          const rise = t < 0.35 ? t / 0.35 : 1 - (t - 0.35) / 0.65;
          const alpha = t < 0.7 ? 0.95 : Math.max(0, (1 - t) / 0.3);
          const h = Math.max(6, p.height * rise);
          const halfW = p.width * 0.5;

          ctx.save();
          ctx.globalAlpha = alpha * 0.85;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.moveTo(p.cx - halfW, p.cy);
          ctx.lineTo(p.cx - halfW * 0.45, p.cy - h * 0.75);
          ctx.lineTo(p.cx, p.cy - h);
          ctx.lineTo(p.cx + halfW * 0.45, p.cy - h * 0.75);
          ctx.lineTo(p.cx + halfW, p.cy);
          ctx.closePath();
          ctx.fill();

          ctx.globalAlpha = alpha;
          ctx.strokeStyle = p.tipColor;
          ctx.lineWidth = 2;
          ctx.stroke();

          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.moveTo(p.cx, p.cy - h);
          ctx.lineTo(p.cx + halfW * 0.25, p.cy - h * 0.65);
          ctx.lineTo(p.cx, p.cy - h * 0.5);
          ctx.lineTo(p.cx - halfW * 0.25, p.cy - h * 0.65);
          ctx.closePath();
          ctx.fill();
          ctx.restore();

          return p.life < p.maxLife;
        });

        // Curved Tapered Crescent Slashes
        slashesRef.current = slashesRef.current.filter((s) => {
          if (s.delay > 0) {
            s.delay = Math.max(0, s.delay - step);
            return true;
          }
          s.life += step;
          const t = Math.min(1, s.life / s.maxLife);
          const prog = Math.min(1, t * 1.75);
          const alpha = t < 0.6 ? 1 : Math.max(0, (1 - t) / 0.4);

          const x0 = s.cx - Math.cos(s.angle) * s.radius;
          const y0 = s.cy - Math.sin(s.angle) * s.radius;
          const fullX1 = s.cx + Math.cos(s.angle) * s.radius;
          const fullY1 = s.cy + Math.sin(s.angle) * s.radius;
          const x1 = x0 + (fullX1 - x0) * prog;
          const y1 = y0 + (fullY1 - y0) * prog;
          const perpX = -Math.sin(s.angle) * s.curve;
          const perpY = Math.cos(s.angle) * s.curve;
          const ctrlX = (x0 + x1) * 0.5 + perpX;
          const ctrlY = (y0 + y1) * 0.5 + perpY;

          drawGlowStroke(ctx, s.color, 11, 3.2, alpha, () => {
            ctx.moveTo(x0, y0);
            ctx.quadraticCurveTo(ctrlX, ctrlY, x1, y1);
          });
          return s.life < s.maxLife;
        });

        // Branching Lightning Bolts
        boltsRef.current = boltsRef.current.filter((b) => {
          if (b.delay > 0) {
            b.delay = Math.max(0, b.delay - step);
            return true;
          }
          b.life += step;
          const t = Math.min(1, b.life / b.maxLife);
          const alpha = t < 0.65 ? 1 : Math.max(0, (1 - t) / 0.35);
          drawLightningBolt(ctx, b, alpha);
          return b.life < b.maxLife;
        });

        // Hexagonal Shields
        shieldsRef.current = shieldsRef.current.filter((sh) => {
          sh.life += step;
          const t = Math.min(1, sh.life / sh.maxLife);
          const alpha = t < 0.7 ? 0.95 : Math.max(0, (1 - t) / 0.3);
          const pulseR = sh.radius + Math.sin(t * Math.PI) * 7;
          drawHexShield(ctx, sh.cx, sh.cy, pulseR, sh.color, alpha);
          return sh.life < sh.maxLife;
        });

        // Shockwave Rings
        ringsRef.current = ringsRef.current.filter((r) => {
          if (r.delay > 0) {
            r.delay = Math.max(0, r.delay - step);
            return true;
          }
          r.life += step;
          const t = Math.min(1, r.life / r.maxLife);
          const alpha = Math.max(0, 1 - t);
          const radius = r.rStart + (r.rEnd - r.rStart) * (1 - (1 - t) * (1 - t));

          ctx.save();
          if (r.dashed) ctx.setLineDash([10, 7]);
          drawGlowStroke(ctx, r.color, r.lineWidth * 2.2, Math.max(1.4, r.lineWidth * 0.55), alpha, () => {
            ctx.arc(r.cx, r.cy, Math.max(2, radius), 0, Math.PI * 2);
          });
          ctx.restore();
          return r.life < r.maxLife;
        });

        // Vector & Glow Particles
        particlesRef.current = particlesRef.current.filter((p) => {
          for (let s = 0; s < step; s++) {
            p.life++;
            p.x += p.vx;
            p.y += p.vy;
            p.vy += p.gravity;
            p.vx *= p.drag;
            p.vy *= p.drag;
          }
          const t = Math.min(1, p.life / p.maxLife);
          const alpha = t < 0.65 ? 1 : Math.max(0, (1 - t) / 0.35);

          if (p.shape === 'star') {
            drawStarFlare(ctx, p.x, p.y, p.size, p.color, alpha);
          } else if (p.shape === 'shard') {
            drawIceShard(ctx, p.x, p.y, p.size, p.color, alpha);
          } else if (p.shape === 'streak') {
            drawGlowStroke(ctx, p.color, p.size * 1.4, 1.6, alpha, () => {
              ctx.moveTo(p.x - p.vx * 1.8, p.y - p.vy * 1.8);
              ctx.lineTo(p.x + p.vx * 0.5, p.y + p.vy * 0.5);
            });
          } else {
            ctx.save();
            ctx.globalAlpha = alpha * 0.45;
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size * 1.65, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = alpha;
            ctx.fillStyle = p.shape === 'ember' ? '#fef08a' : '#ffffff';
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size * 0.55, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
          return p.life < p.maxLife;
        });

        ctx.restore();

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
  }, [event, dpr]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      width={Math.round(W * dpr)}
      height={Math.round(H * dpr)}
      className="pointer-events-none absolute inset-0 z-[25] h-full w-full"
      aria-hidden="true"
    />
  );
}
