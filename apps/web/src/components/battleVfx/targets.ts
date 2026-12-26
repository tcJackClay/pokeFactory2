import type { BattleSnapshot, BattleTurnMoveEvent, BattleTurnMoveHit } from '@rogue/shared';
import type { Result, Target } from './timeline';

export function hitResult(hit: BattleTurnMoveHit): Result {
  // A Z/Max attack can break through a guard for partial damage.
  if (hit.hpAfter != null) return 'hit';
  if (hit.immune) return 'immune';
  return 'support';
}

export function attackTargets(move: BattleTurnMoveEvent, frame: BattleSnapshot): Target[] {
  const actor = { side: move.attackerSide, slot: move.attackerSlot };
  if (move.preparing || (move.moveId === 'transform' && !move.failed && !move.missed && !move.hits?.length)) return [{ ...actor, result: 'support' }];
  if (move.hits?.length || move.targetResults?.length) {
    const resolved = new Map<string, Target>();
    for (const t of move.targetResults ?? []) resolved.set(t.side + t.slot, t);
    for (const h of move.hits ?? []) {
      const result = hitResult(h);
      const key = h.side + h.slot;
      if (result !== 'support' || !resolved.has(key)) resolved.set(key, { side: h.side, slot: h.slot, result });
    }
    return [...resolved.values()];
  }
  if (move.failed) return [{ ...actor, result: 'failed' }];
  const opposing = actor.side === 'player' ? 'enemy' : 'player';
  if (move.missed) return [{ side: move.targetSide ?? opposing, slot: move.targetSlot ?? 0, result: 'miss' }];
  // Without confirmed damage, a move can affect a field, the user, an ally or
  // an opponent. Never simulate a successful strike on a guessed enemy.
  const spread = move.target === 'allAdjacentFoes' || move.target === 'foeSide'
    ? opposing
    : move.target === 'allies' || move.target === 'allySide' || move.target === 'allyTeam'
    ? actor.side : null;
  if (spread) {
    const side = spread === 'player' ? frame.playerActives : frame.enemyActives;
    return side.flatMap((m, slot) => m.fainted ? [] : [{ side: spread, slot, result: 'support' as const }]);
  }
  if (move.targetSide && move.targetSlot != null) {
    return [{ side: move.targetSide, slot: move.targetSlot, result: 'support' }];
  }
  return [{ ...actor, result: 'support' }];
}

export const resultLabel = (result: Result) => {
  switch (result) {
    case 'immune': return '无效';
    case 'blocked': return '挡住';
    case 'miss': return '未命中';
    case 'failed': return '未生效';
    default: return undefined;
  }
};

export function hitLabel(hit: BattleTurnMoveHit) {
  const count = hit.hitCount && hit.hitCount > 1 ? hit.hitCount + ' 次' : '';
  const accent = hit.crit ? '击中要害!' : hit.superEffective ? '效果绝佳!' : '';
  return [count, accent].filter(Boolean).join(' · ') || undefined;
}
