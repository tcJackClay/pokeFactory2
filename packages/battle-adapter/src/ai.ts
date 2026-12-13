import { Dex } from '@pkmn/dex';
import type { Battle } from '@pkmn/sim';
import type { BattleKind } from '@rogue/shared';

export function getTypeMultiplier(moveType: string, defenderTypes: readonly string[]): number {
  let mult = 1;
  for (const defType of defenderTypes) {
    const typeInfo = Dex.types.get(defType);
    if (!typeInfo.exists) continue;
    const dmgTaken = typeInfo.damageTaken[moveType];
    if (dmgTaken === 1) mult *= 2;
    else if (dmgTaken === 2) mult *= 0.5;
    else if (dmgTaken === 3) mult *= 0;
  }
  return mult;
}

interface SimActiveMoveReq {
  id: string;
  target?: string;
  disabled?: boolean;
}

function needsExplicitTarget(moveTarget?: string): boolean {
  return (
    moveTarget === 'normal' ||
    moveTarget === 'any' ||
    moveTarget === 'adjacentFoe' ||
    moveTarget === 'adjacentAllyOrSelf'
  );
}

/**
 * 3-tier AI supporting both Singles and Doubles:
 * WILD (random), TRAINER (type-effectiveness + power), BOSS (smart scoring).
 */
export function chooseEnemyAction(battle: Battle, kind: BattleKind): string {
  const req = battle.p2.activeRequest as
    | {
        forceSwitch?: boolean[];
        active?: Array<{ moves: SimActiveMoveReq[] } | null>;
        side?: { pokemon: Array<{ active: boolean; condition: string }> };
      }
    | undefined;

  if (!req) return 'default';

  const isDoubles = battle.p2.active.length > 1;

  // Handle forced switch(es)
  if (req.forceSwitch && req.side?.pokemon) {
    const usedSlots = new Set<number>();
    const choices: string[] = [];

    for (let i = 0; i < req.forceSwitch.length; i++) {
      if (!req.forceSwitch[i]) {
        choices.push('pass');
        continue;
      }
      const candidates = req.side.pokemon
        .map((p, idx) => ({ p, slot: idx + 1 }))
        .filter(({ p, slot }) => !p.active && !p.condition.endsWith('fnt') && !usedSlots.has(slot));
      if (candidates.length > 0) {
        usedSlots.add(candidates[0].slot);
        choices.push(`switch ${candidates[0].slot}`);
      } else {
        choices.push('pass');
      }
    }
    return choices.join(', ');
  }

  const activeReqs = req.active ?? [];
  if (activeReqs.length === 0) return 'default';

  const livingPlayerSlots = battle.p1.active
    .map((p, idx) => ({ p, slot: idx + 1 }))
    .filter(({ p }) => p && !p.fainted);

  const choices: string[] = [];

  for (let activeIdx = 0; activeIdx < activeReqs.length; activeIdx++) {
    const slotReq = activeReqs[activeIdx];
    const enemyActive = battle.p2.active[activeIdx];
    if (!slotReq || !enemyActive || enemyActive.fainted) {
      choices.push('pass');
      continue;
    }

    const legal = (slotReq.moves ?? [])
      .map((m, idx) => ({ m, slot: idx + 1 }))
      .filter(({ m }) => !m.disabled);

    if (legal.length === 0) {
      choices.push('move 1');
      continue;
    }

    const targetEntry = livingPlayerSlots[Math.floor(Math.random() * Math.max(1, livingPlayerSlots.length))];
    const targetSlot = targetEntry?.slot ?? 1;
    const defenderTypes = targetEntry?.p ? targetEntry.p.getTypes() : ['Normal'];
    const attackerTypes = enemyActive.getTypes();

    let picked = legal[0];
    if (kind === 'WILD') {
      picked = legal[Math.floor(Math.random() * legal.length)];
    } else {
      let bestScore = -1;
      for (const candidate of legal) {
        const moveData = Dex.moves.get(candidate.m.id);
        const eff = getTypeMultiplier(moveData.type, defenderTypes);
        const stab = attackerTypes.includes(moveData.type) ? 1.5 : 1.0;
        const power = moveData.category === 'Status' ? 35 : moveData.basePower || 40;
        const noise = kind === 'BOSS' ? Math.random() * 5 : Math.random() * 15;
        const score = power * eff * stab + noise;
        if (score > bestScore) {
          bestScore = score;
          picked = candidate;
        }
      }
    }

    const moveData = Dex.moves.get(picked.m.id);
    const targetSuffix = isDoubles && needsExplicitTarget(picked.m.target ?? moveData.target) ? ` +${targetSlot}` : '';
    choices.push(`move ${picked.slot}${targetSuffix}`);
  }

  return choices.join(', ');
}
