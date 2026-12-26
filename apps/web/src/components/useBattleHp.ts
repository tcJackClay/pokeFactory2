import { useLayoutEffect, useRef, useState } from 'react';
import type { BattleSpeedMode } from '../utils/battleAudio';

export const HP_TRAVEL_MS = 240;
const FEEDBACK_MS = 430;

export function hpFrame(from: number, to: number, elapsed: number) {
  const t = Math.min(1, Math.max(0, elapsed / HP_TRAVEL_MS));
  const value = from + (to - from) * (t * t * (3 - 2 * t));
  const change = elapsed >= FEEDBACK_MS ? 0 : Math.sign(to - from);
  const tailT = Math.min(1, Math.max(0, (elapsed - 145) / (FEEDBACK_MS - 145)));
  return {
    value,
    change,
    trail: change < 0 ? to + (from - to) * (1 - tailT) : value,
    recoveredFrom: change > 0 ? from : value,
  };
}

export function useBattleHp(uid: string, hp: number, maxHp: number, speed: BattleSpeedMode) {
  const current = useRef({ uid, maxHp, value: hp });
  const [frame, setFrame] = useState(() => hpFrame(hp, hp, 0));

  useLayoutEffect(() => {
    const prev = current.current;
    const from = prev.uid === uid && prev.maxHp === maxHp ? prev.value : hp;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const paint = (ms: number) => {
      const next = hpFrame(from, hp, ms);
      current.current = { uid, maxHp, value: next.value };
      setFrame(next);
    };

    if (from === hp || speed === 'skip') {
      paint(FEEDBACK_MS);
      return;
    }
    if (reduced) {
      // Keep the sign, but never slide or pulse in reduced motion.
      paint(HP_TRAVEL_MS);
      const timeout = window.setTimeout(() => paint(FEEDBACK_MS), FEEDBACK_MS / speed);
      return () => window.clearTimeout(timeout);
    }
    let handle: number;
    const start = performance.now();
    const tick = (now: number) => {
      const elapsed = (now - start) * speed;
      paint(elapsed);
      if (elapsed < FEEDBACK_MS) handle = requestAnimationFrame(tick);
    };
    tick(start);
    return () => cancelAnimationFrame(handle);
  }, [uid, hp, maxHp, speed]);

  return frame;
}
