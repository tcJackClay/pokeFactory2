import type { BattleGimmickId, BattleGimmickState, BattleMoveChoice } from '@rogue/shared';

export function previewBattleMove(baseMove: BattleMoveChoice, armed?: BattleGimmickId | null, gm?: BattleGimmickState) {
  const slot = baseMove.slotIndex - 1;
  const meta = armed === 'dynamax' ? gm?.maxMovesMeta?.[slot]
    : armed === 'zmove' ? gm?.zMovesMeta?.[slot] : undefined;
  if (!meta) return baseMove;
  return {
    ...baseMove,
    ...meta,
    priority: meta.priority ?? 0,
    target: meta.target ?? baseMove.target,
    shortDesc: meta.shortDesc ?? baseMove.shortDesc,
    disabled: armed === 'dynamax' ? baseMove.pp <= 0 : baseMove.disabled,
  };
}

export function targetEffectiveness(move: BattleMoveChoice, slot: number, doubles: boolean) {
  if (!doubles) return move.effectiveness;
  const scope = classifyMoveTarget(move.target);
  // A single multiplier is misleading for a random or spread attack.
  if (scope === 'random_foe' || scope === 'spread_foes' || scope === 'spread_all') {
    const values = Object.values(move.effectivenessByTarget ?? {});
    return values.length && values.every(n => n === values[0]) ? values[0] : undefined;
  }
  return move.effectivenessByTarget?.[slot] ?? move.effectiveness;
}

export type MoveTargetScope =
  | 'random_foe'
  | 'field'
  | 'foe_field'
  | 'foe_or_ally'
  | 'foe_only'
  | 'ally_only'
  | 'ally_or_self'
  | 'spread_foes'
  | 'spread_all'
  | 'self_or_auto';

export function classifyMoveTarget(target?: string): MoveTargetScope {
  switch (target) {
    case 'normal':
    case 'any':
      return 'foe_or_ally';
    case 'adjacentFoe':
    case 'scripted':
      return 'foe_only';
    case 'adjacentAlly':
      return 'ally_only';
    case 'adjacentAllyOrSelf':
      return 'ally_or_self';
    case 'allAdjacentFoes':
      return 'spread_foes';
    case 'randomNormal':
      return 'random_foe';
    case 'foeSide':
      return 'foe_field';
    case 'allAdjacent':
      return 'spread_all';
    case 'all':
      return 'field';
    default:
      return 'self_or_auto';
  }
}

export function getDoublesMoveScopeTag(scope: MoveTargetScope): { label: string; cls: string } | null {
  switch (scope) {
    case 'random_foe':
      return { label: '随机1只', cls: 'bg-[#0284c7]/15 text-[#0284c7]' };
    case 'spread_foes':
      return { label: '群攻', cls: 'bg-[#0284c7]/15 text-[#0284c7]' };
    case 'spread_all':
      return { label: '含队友', cls: 'bg-[#f59e0b]/15 text-[#d97706]' };
    case 'ally_only':
      return { label: '队友', cls: 'bg-[color:var(--skin-accent)]/15 text-[color:var(--skin-accent-strong)]' };
    case 'ally_or_self':
      return { label: '我方', cls: 'bg-[color:var(--skin-accent)]/15 text-[color:var(--skin-accent-strong)]' };
    default:
      return null;
  }
}
