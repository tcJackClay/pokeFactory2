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
  const current = useRef({
    uid, maxHp, from: hp, to: hp, value: hp, ms: FEEDBACK_MS, at: 0, rate: 1,
  });
  const [frame, setFrame] = useState(() => hpFrame(hp, hp, 0));

  useLayoutEffect(() => {
    const prev = current.current;
    const start = performance.now();
    const sameMember = prev.uid === uid && prev.maxHp === maxHp;
    const continuing = sameMember && hp === prev.to;
    const from = continuing ? prev.from : sameMember ? prev.value : hp;
    const carried = continuing ? prev.ms + Math.max(0, start - prev.at) * prev.rate : 0;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const rate = speed === 2 ? 2 : 1;
    const paint = (ms: number, at: number) => {
      const next = hpFrame(from, hp, reduced ? Math.max(HP_TRAVEL_MS, ms) : ms);
      current.current = { uid, maxHp, from, to: hp, value: next.value, ms, at, rate };
      setFrame(next);
    };

    if (from === hp || speed === 'skip' || carried >= FEEDBACK_MS) {
      paint(FEEDBACK_MS, start);
      return;
    }
    if (reduced) {
      paint(carried, start);
      const timeout = window.setTimeout(() => paint(FEEDBACK_MS, performance.now()), (FEEDBACK_MS - carried) / rate);
      return () => window.clearTimeout(timeout);
    }
    let handle: number;
    const tick = (now: number) => {
      const elapsed = carried + Math.max(0, now - start) * rate;
      paint(elapsed, now);
      if (elapsed < FEEDBACK_MS) handle = requestAnimationFrame(tick);
    };
    tick(start);
    return () => cancelAnimationFrame(handle);
  }, [uid, hp, maxHp, speed]);

  return frame;
}
