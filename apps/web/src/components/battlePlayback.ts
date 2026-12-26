import type { BattleActiveMonView, BattleSnapshot, BattleTurnCue, BattleTurnMoveHit } from '@rogue/shared';

type Side = BattleTurnCue['side'];
const active = (frame: BattleSnapshot, side: Side) => side === 'enemy' ? frame.enemyActives : frame.playerActives;

// Only mutate the disposable copy owned by the player. The session snapshot,
// party, and recorded cue remain authoritative and must not be edited by playback.
export function showEntry(frame: BattleSnapshot, cue: Extract<BattleTurnCue, { kind: 'entry' }>) {
  const mon = { ...cue.mon };
  active(frame, cue.side)[cue.slot] = mon;
  if (!cue.slot) {
    if (cue.side === 'enemy') frame.enemyActive = mon;
    else frame.playerActive = mon;
  }
}

export function showHp(mon: BattleActiveMonView | undefined, event: {
  uid?: string; hp: number; maxHp?: number;
}) {
  if (!mon || (event.uid && event.uid !== mon.uid)) return 0;
  // A size change alters capacity and HP together. Never count the new pool
  // or an incoming teammate's different maximum as a hit.
  if (event.maxHp && event.maxHp !== mon.maxHp) {
    mon.hp = Math.round(mon.hp * event.maxHp / mon.maxHp);
    mon.maxHp = event.maxHp;
  }
  const after = Math.max(0, Math.min(mon.maxHp, event.hp));
  const diff = after - mon.hp;
  mon.hp = after;
  mon.fainted = after === 0;
  return diff;
}

/** The fast path skips animation, but still compares the right combatant and slot. */
export function finalChanges(prev: BattleSnapshot, next: BattleSnapshot, side: Side) {
  const initial = [...active(prev, side)];
  const hits = new Map<number, BattleTurnMoveHit>();
  for (const cue of next.turnCues ?? []) {
    if (cue.kind === 'entry' && cue.side === side) initial[cue.slot] = cue.mon;
  }
  for (const move of next.lastTurnMoves ?? []) {
    for (const h of move.hits ?? []) {
      if (h.side !== side || h.hpAfter == null || (h.uid && h.uid !== initial[h.slot]?.uid)) continue;
      if (!hits.has(h.slot) || h.crit || h.superEffective) hits.set(h.slot, h);
    }
  }
  return active(next, side).flatMap((mon, idx) => {
    const start = initial[idx];
    if (!start || start.uid !== mon.uid || start.maxHp !== mon.maxHp || start.hp === mon.hp) return [];
    const hit = hits.get(idx);
    const callout = hit?.crit ? '击中要害!' : hit?.superEffective ? '效果绝佳!' : undefined;
    return [{ idx, uid: mon.uid, diff: mon.hp - start.hp, callout }];
  });
}
