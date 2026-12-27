import { useLayoutEffect, useRef } from 'react';
import { battleAudio, type BattleSpeedMode } from '../utils/battleAudio';
import { uiPrefs } from '../utils/uiPrefs';
import { paintScene } from './battleVfx/motion';
import { advanceClock, HEIGHT, WIDTH, makeScene, type CanvasVfxEvent, type Clock, type Point } from './battleVfx/timeline';

export type { CanvasVfxEvent } from './battleVfx/timeline';

interface BattleCanvasVfxProps {
  event: CanvasVfxEvent | null;
  speedMode?: BattleSpeedMode;
  lowPower?: boolean;
  reducedMotion?: boolean;
}

/** Project stationary sprite mounts into a common logical space once per cue.
 * The backing store stays 480 × 280 (before DPR), but circles stay round even
 * on a short doubles stage. HUD holes never inherit a lunge or hit shake. */
function measure(canvas: HTMLCanvasElement) {
  const parent = canvas.parentElement;
  const box = canvas.getBoundingClientRect();
  const anchors = new Map<string, Point>();
  const masks: DOMRect[] = [];
  if (!parent || !box.width || !box.height) return { anchors, masks, height: HEIGHT };
  const factor = WIDTH / box.width;
  const height = box.height * factor;
  for (const node of parent.querySelectorAll<HTMLElement>('[data-vfx-anchor], [data-vfx-hud]')) {
    const rect = node.getBoundingClientRect();
    if (!rect.width || !rect.height) continue;
    const x = (rect.left - box.left) * factor;
    const y = (rect.top - box.top) * factor;
    const w = rect.width * factor;
    const h = rect.height * factor;
    const key = node.dataset.vfxAnchor;
    if (key) anchors.set(key, { x: x + w * 0.5, y: y + h * 0.5 });
    if (node.hasAttribute('data-vfx-hud')) masks.push(new DOMRect(x - 1, y - 1, w + 2, h + 2));
  }
  return { anchors, masks, height };
}

export function BattleCanvasVfx({ event, speedMode, lowPower, reducedMotion }: BattleCanvasVfxProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const clock = useRef<Clock | null>(null);

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !event) return;
    const speed = speedMode ?? battleAudio.speedMode;
    const now = performance.now();
    clock.current = advanceClock(clock.current, event, now, speed);
    const { elapsed, rate } = clock.current;
    if (speed === 'skip' || !Number.isFinite(elapsed)) return;

    const reduced = reducedMotion ?? Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    const eco = lowPower ?? (uiPrefs.visualPreset === 'eco');
    const { anchors, masks, height } = measure(canvas);
    const scene = makeScene(event, { anchors, height, lowPower: eco, reducedMotion: reduced });
    if (elapsed >= scene.durationMs) return;
    const dpr = eco || reduced ? 1 : Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(WIDTH * dpr);
    const h = Math.round(HEIGHT * dpr);
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    // Point the short lunge along the measured path, including diagonal
    // doubles targets. The sprite mount itself remains fixed for later cues.
    const path = scene.tracks[0];
    const actor = event.attackerSide && canvas.parentElement?.querySelector<HTMLElement>(
      `[data-vfx-anchor="${event.attackerSide}-${event.attackerSlot ?? 0}"]`
    );
    if (actor && path && path.distance && !reduced) {
      const reach = Math.min(82, path.distance * canvas.clientWidth / WIDTH * 0.52);
      actor.style.setProperty('--dash-x', Math.cos(path.angle) * reach + 'px');
      actor.style.setProperty('--dash-y', Math.sin(path.angle) * reach + 'px');
    }
    ctx.save();
    ctx.setTransform(w / WIDTH, 0, 0, h / height, 0, 0);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const mask of masks) {
      ctx.beginPath();
      ctx.rect(0, 0, WIDTH, height);
      ctx.rect(mask.x, mask.y, mask.width, mask.height);
      ctx.clip('evenodd');
    }

    let raf = 0;
    let timer = 0;
    const draw = () => {
      const ms = elapsed + Math.max(0, performance.now() - now) * rate;
      ctx.clearRect(0, 0, WIDTH, height);
      if (ms >= scene.durationMs) return;
      paintScene(ctx, scene, ms);
      if (reduced) {
        // A single static marker at contact, with no ongoing animation loop.
        const next = ms < scene.impactMs ? scene.impactMs : scene.durationMs;
        timer = window.setTimeout(draw, Math.ceil((next - ms) / rate));
      } else {
        raf = requestAnimationFrame(draw);
      }
    };
    draw();
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      actor?.style.removeProperty('--dash-x');
      actor?.style.removeProperty('--dash-y');
      ctx.restore();
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    };
  }, [event, speedMode, lowPower, reducedMotion]);

  return (
    <canvas
      ref={canvasRef}
      width={WIDTH}
      height={HEIGHT}
      className="pointer-events-none absolute inset-0 z-[25] h-full w-full"
      aria-hidden="true"
    />
  );
}
