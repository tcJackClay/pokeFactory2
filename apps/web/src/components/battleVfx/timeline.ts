import type { MoveVfxKind } from '../moveVfxCatalog';

export const WIDTH = 480;
export const HEIGHT = 280;
export type Side = 'enemy' | 'player';
export type Result = 'hit' | 'miss' | 'immune' | 'blocked' | 'support' | 'failed';
export type Point = { x: number; y: number };
export type Target = { side: Side; slot: number; result?: Result };
type Anchors = ReadonlyMap<string, Point>;

export interface CanvasVfxEvent {
  id: number;
  kind: 'summon' | 'capture' | 'shiny' | 'status' | MoveVfxKind;
  moveId?: string;
  side: Side;
  slot?: number;
  attackerSide?: Side;
  attackerSlot?: number;
  targetSlots?: number[];
  targets?: Target[];
  doubles?: boolean;
  color: string;
  secondaryColor?: string;
  intensity?: 'normal' | 'heavy' | 'signature';
  /** performance.now() at wind-up. Durations are in nominal 1× milliseconds. */
  startedAt?: number;
  impactMs?: number;
  durationMs?: number;
}

export interface Track {
  from: Point;
  to: Point;
  angle: number;
  distance: number;
  result: Result;
}

export interface Scene {
  event: CanvasVfxEvent;
  tracks: Track[];
  instant: boolean;
  impactMs: number;
  durationMs: number;
  height: number;
  scale: number;
  lowPower: boolean;
  reducedMotion: boolean;
}

export interface Clock {
  id: number;
  at: number;
  elapsed: number;
  rate: 1 | 2;
}

/** Changing rate affects only the remaining phase. A skip cannot replay a cue. */
export function advanceClock(
  previous: Clock | null,
  event: CanvasVfxEvent,
  now: number,
  speed: 1 | 2 | 'skip'
): Clock {
  const rate = speed === 2 ? 2 : 1;
  const elapsed = previous?.id === event.id
    ? previous.elapsed + Math.max(0, now - previous.at) * previous.rate
    : Math.max(0, now - (event.startedAt ?? now)) * rate;
  return { id: event.id, at: now, rate, elapsed: speed === 'skip' ? Infinity : elapsed };
}

export interface Frame {
  /** 0 to 1 before contact, then stays at 1. */
  windup: number;
  /** 0 before contact, then 0 to 1. */
  tail: number;
  landed: boolean;
}

export const clamp = (n: number) => Math.max(0, Math.min(1, n));
export const ramp = (n: number, start: number, end: number) => clamp((n - start) / (end - start));
export const easeOut = (n: number) => 1 - (1 - n) ** 3;

function fallback(side: Side, slot: number, doubles: boolean, height: number): Point {
  const enemy = side === 'enemy';
  if (!doubles) return { x: WIDTH * (enemy ? 0.74 : 0.25), y: height * (enemy ? 0.36 : 0.67) };
  const [x, y] = enemy
    ? slot === 0 ? [0.56, 0.37] : [0.82, 0.45]
    : slot === 0 ? [0.16, 0.58] : [0.38, 0.72];
  return { x: WIDTH * x, y: height * y };
}

export function makeScene(
  event: CanvasVfxEvent,
  { anchors, height = HEIGHT, lowPower = false, reducedMotion = false }: {
    anchors?: Anchors;
    height?: number;
    lowPower?: boolean;
    reducedMotion?: boolean;
  } = {}
): Scene {
  const point = (side: Side, slot: number) =>
    anchors?.get(side + '-' + slot) ?? fallback(side, slot, !!event.doubles, height);
  const instant = event.kind === 'summon' || event.kind === 'capture' || event.kind === 'shiny';
  const isSupport = ['status', 'buff', 'debuff', 'heal', 'shield'].includes(event.kind);
  const attacker = event.attackerSide ?? (event.side === 'player' ? 'enemy' : 'player');
  const from = point(attacker, event.attackerSlot ?? 0);
  // An explicit empty target list is meaningful. Never invent an opponent at slot zero.
  const targets: Target[] = event.targets ?? (event.targetSlots ?? [event.slot ?? 0])
    .map(slot => ({ side: event.side, slot }));
  const tracks = targets.map(({ side, slot, result }) => {
    const to = point(side, slot);
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    return {
      from, to,
      result: result ?? (isSupport ? 'support' : 'hit'),
      distance: Math.hypot(dx, dy),
      angle: Math.atan2(dy, dx),
    };
  });
  const durationMs = Math.max(1, event.durationMs ?? (instant ? 330 : 375));
  return {
    event, tracks, instant, durationMs, height, lowPower, reducedMotion,
    impactMs: instant ? 0 : Math.max(0, Math.min(durationMs - 1, event.impactMs ?? 195)),
    scale: (event.doubles ? 0.77 : 1) * (event.intensity === 'signature' ? 1.12 : event.intensity === 'heavy' ? 1.06 : 1),
  };
}

export function frameAt(scene: Scene, ms: number): Frame {
  const { impactMs, durationMs } = scene;
  return {
    windup: impactMs === 0 ? 1 : clamp(ms / impactMs),
    tail: clamp((ms - impactMs) / (durationMs - impactMs)),
    landed: ms >= impactMs,
  };
}
