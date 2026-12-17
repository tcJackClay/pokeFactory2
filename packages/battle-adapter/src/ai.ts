import { Dex } from '@pkmn/dex';
import type { Battle, Pokemon as SimPokemon } from '@pkmn/sim';
import type { BattleGimmickId, BattleKind, DifficultyPreset } from '@rogue/shared';

export interface EnemyAiContext {
  difficulty?: DifficultyPreset;
  stage?: number;
  isKeyTrainer?: boolean;
  enabledGimmicks?: BattleGimmickId[];
  rng?: () => number;
}

/**
 * Authentic Emerald Rogue 2.0 Smart Switch activation curve
 * (mirrors Rogue_ShouldTrainerSmartSwitch in src/rogue_trainers.c:544-598).
 */
export function shouldTrainerSmartSwitch(ctx?: EnemyAiContext): boolean {
  const diff = ctx?.difficulty ?? 'AVERAGE';
  const stage = ctx?.stage ?? 0;
  const isKey = Boolean(ctx?.isKeyTrainer);

  if (diff === 'BRUTAL' || diff === 'CUSTOM') return true;
  if (diff === 'HARD') return isKey ? stage >= 2 : stage >= 4;
  if (diff === 'AVERAGE') return isKey ? stage >= 4 : stage >= 8;
  // EASY
  return isKey && stage >= 12;
}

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

const ATE_ABILITY_TYPE: Record<string, string> = {
  aerilate: 'Flying',
  pixilate: 'Fairy',
  refrigerate: 'Ice',
  galvanize: 'Electric',
};

/**
 * Computes effective type multiplier accounting for attacker/defender abilities, held items,
 * and special move overrides (Levitate, Water Absorb, Flash Fire, Wonder Guard, Air Balloon,
 * Freeze-Dry, Thousand Arrows, Scrappy, Mold Breaker, -ate abilities, Thick Fat, etc.).
 */
export function computeEffectiveTypeMultiplier(
  moveId: string,
  baseMoveType: string,
  attacker?: SimPokemon | null,
  defender?: SimPokemon | null,
  respectIllusion = false
): number {
  if (!defender) return 1;
  const illusionTarget = respectIllusion
    ? (defender as unknown as { illusion?: SimPokemon | null }).illusion
    : null;
  const defenderTypes = illusionTarget ? illusionTarget.getTypes() : defender.getTypes();
  const atkAbility = (attacker?.ability || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const defAbility = illusionTarget
    ? ''
    : (defender.ability || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const defItem = illusionTarget
    ? ''
    : (defender.item || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const cleanMoveId = moveId.toLowerCase().replace(/[^a-z0-9]/g, '');
  const dexMv = Dex.moves.get(cleanMoveId);

  // Attacker type-changing abilities
  let moveType = baseMoveType;
  if (atkAbility === 'normalize') {
    moveType = 'Normal';
  } else if (moveType === 'Normal' && ATE_ABILITY_TYPE[atkAbility]) {
    moveType = ATE_ABILITY_TYPE[atkAbility];
  } else if (atkAbility === 'liquidvoice') {
    if (dexMv.flags?.sound) moveType = 'Water';
  }

  const ignoresDefAbility =
    atkAbility === 'moldbreaker' ||
    atkAbility === 'teravolt' ||
    atkAbility === 'turboblaze' ||
    cleanMoveId === 'sunsteelstrike' ||
    cleanMoveId === 'moongeistbeam' ||
    cleanMoveId === 'photongeyser';

  const isGrounded =
    defenderTypes.includes('Ground') ||
    defItem === 'ironball' ||
    Boolean((defender.volatiles as Record<string, unknown>)?.smackdown) ||
    Boolean((defender.volatiles as Record<string, unknown>)?.ingrain);

  // Special move type-chart overrides
  if (cleanMoveId === 'thousandarrows' && moveType === 'Ground') {
    let mult = 1;
    for (const dt of defenderTypes) {
      if (dt === 'Flying') continue; // Hits Flying neutrally
      mult *= getTypeMultiplier('Ground', [dt]);
    }
    return mult;
  }

  let mult = 1;
  for (const dt of defenderTypes) {
    if (cleanMoveId === 'freezedry' && dt === 'Water') {
      mult *= 2;
      continue;
    }
    if ((atkAbility === 'scrappy' || atkAbility === 'mindseye') && dt === 'Ghost' && (moveType === 'Normal' || moveType === 'Fighting')) {
      continue;
    }
    mult *= getTypeMultiplier(moveType, [dt]);
  }

  if (mult === 0) return 0;

  // Defender held-item immunities
  if (moveType === 'Ground' && defItem === 'airballoon' && !isGrounded && cleanMoveId !== 'thousandarrows') {
    return 0;
  }

  // Defender ability immunities / modifiers (unless ignored by Mold Breaker)
  if (!ignoresDefAbility) {
    if (moveType === 'Ground' && (defAbility === 'levitate' || defAbility === 'eartheater') && !isGrounded && cleanMoveId !== 'thousandarrows') {
      return 0;
    }
    if (moveType === 'Water' && (defAbility === 'waterabsorb' || defAbility === 'stormdrain' || defAbility === 'dryskin')) {
      return 0;
    }
    if (moveType === 'Electric' && (defAbility === 'voltabsorb' || defAbility === 'lightningrod' || defAbility === 'motordrive')) {
      return 0;
    }
    if (moveType === 'Fire' && (defAbility === 'flashfire' || defAbility === 'wellbakedbody')) {
      return 0;
    }
    if (moveType === 'Grass' && defAbility === 'sapsipper') {
      return 0;
    }
    if (defAbility === 'wonderguard' && mult <= 1) {
      return 0;
    }
    if (defAbility === 'soundproof' && dexMv.flags?.sound) {
      return 0;
    }
    if (defAbility === 'bulletproof' && dexMv.flags?.bullet) {
      return 0;
    }
    if (defAbility === 'windrider' && dexMv.flags?.wind) {
      return 0;
    }
    if (defAbility === 'purifyingsalt' && moveType === 'Ghost') {
      mult *= 0.5;
    }
    if (defAbility === 'thickfat' && (moveType === 'Fire' || moveType === 'Ice')) {
      mult *= 0.5;
    }
    if (defAbility === 'heatproof' && moveType === 'Fire') {
      mult *= 0.5;
    }
    if (defAbility === 'dryskin' && moveType === 'Fire') {
      mult *= 1.25;
    }
    if (defAbility === 'fluffy' && moveType === 'Fire') {
      mult *= 2;
    }
    if (defAbility === 'waterbubble' && moveType === 'Fire') {
      mult *= 0.5;
    }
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
    moveTarget === 'adjacentAlly' ||
    moveTarget === 'adjacentAllyOrSelf'
  );
}

function scoreBenchMatchup(benchMon: Battle['p2']['pokemon'][number], foeTypes: readonly string[]): number {
  const myTypes = benchMon.getTypes();
  let offScore = 1;
  for (const mvSlot of benchMon.moveSlots) {
    const mv = Dex.moves.get(mvSlot.id);
    if (mv.category === 'Status') continue;
    const eff = getTypeMultiplier(mv.type, foeTypes);
    const stab = myTypes.includes(mv.type) ? 1.5 : 1;
    offScore = Math.max(offScore, eff * stab);
  }
  let defPenalty = 1;
  for (const ft of foeTypes) {
    defPenalty = Math.max(defPenalty, getTypeMultiplier(ft, myTypes));
  }
  const hpRatio = benchMon.hp / Math.max(1, benchMon.maxhp);
  return (offScore * 2 - defPenalty) * (0.5 + 0.5 * hpRatio);
}

/**
 * Authentic Emerald Rogue AI supporting Singles, Doubles, and GBA Smart Switching:
 * WILD (random), TRAINER / BOSS (type-effectiveness + power + GBA Rogue_ShouldTrainerSmartSwitch).
 */
export function chooseEnemyAction(battle: Battle, kind: BattleKind, aiCtx?: EnemyAiContext): string {
  const req = battle.p2.activeRequest as
    | {
        forceSwitch?: boolean[];
        active?: Array<{
          moves: SimActiveMoveReq[];
          trapped?: boolean;
          maybeTrapped?: boolean;
          canMegaEvo?: boolean;
          canZMove?: Array<{ move: string; target?: string } | null>;
          canDynamax?: boolean;
          maxMoves?: { maxMoves: Array<{ move: string; target?: string; disabled?: boolean }> };
        } | null>;
        side?: { pokemon: Array<{ active: boolean; condition: string }> };
      }
    | undefined;

  if (!req) return 'default';
  const rand = aiCtx?.rng ?? Math.random;

  const isDoubles = battle.p2.active.length > 1;
  const smartSwitch =
    kind !== 'WILD' &&
    shouldTrainerSmartSwitch({
      difficulty: aiCtx?.difficulty,
      stage: aiCtx?.stage,
      isKeyTrainer: aiCtx?.isKeyTrainer ?? kind === 'BOSS',
    });

  const livingPlayerSlots = battle.p1.active
    .map((p, idx) => ({ p, slot: idx + 1 }))
    .filter(({ p }) => p && !p.fainted);
  const primaryFoeTypes = livingPlayerSlots[0]?.p?.getTypes() ?? ['Normal'];

  // Handle forced switch(es) — when smartSwitch is enabled, send best type counter instead of slot 1
  if (req.forceSwitch && req.side?.pokemon) {
    const usedSlots = new Set<number>();
    const choices: string[] = [];

    for (let i = 0; i < req.forceSwitch.length; i++) {
      if (!req.forceSwitch[i]) {
        choices.push('pass');
        continue;
      }
      const candidates = req.side.pokemon
        .map((p, idx) => ({ p, slot: idx + 1, simMon: battle.p2.pokemon[idx] }))
        .filter(({ p, slot }) => !p.active && !p.condition.endsWith('fnt') && !usedSlots.has(slot));
      if (candidates.length > 0) {
        let chosen = candidates[0];
        if (smartSwitch && candidates.length > 1) {
          candidates.sort(
            (a, b) =>
              (b.simMon ? scoreBenchMatchup(b.simMon, primaryFoeTypes) : 0) -
              (a.simMon ? scoreBenchMatchup(a.simMon, primaryFoeTypes) : 0)
          );
          chosen = candidates[0];
        }
        usedSlots.add(chosen.slot);
        choices.push(`switch ${chosen.slot}`);
      } else {
        choices.push('pass');
      }
    }
    return choices.join(', ');
  }

  const activeReqs = req.active ?? [];
  if (activeReqs.length === 0) return 'default';

  const choices: string[] = [];
  let usedMegaThisTurn = false;
  let usedZThisTurn = false;
  let usedDmaxThisTurn = false;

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

    const targetEntry = livingPlayerSlots[Math.floor(rand() * Math.max(1, livingPlayerSlots.length))];
    const targetSlot = targetEntry?.slot ?? 1;
    const defenderTypes = targetEntry?.p ? targetEntry.p.getTypes() : ['Normal'];
    const attackerTypes = enemyActive.getTypes();

    // Voluntary Smart Switch in Singles when severely disadvantaged, not already boosted, and a stronger bench counter exists
    const positiveBoostTotal = Object.values(enemyActive.boosts ?? {}).reduce(
      (sum, val) => sum + (val > 0 ? val : 0),
      0
    );
    if (
      smartSwitch &&
      !isDoubles &&
      !slotReq.trapped &&
      !slotReq.maybeTrapped &&
      positiveBoostTotal < 2 &&
      battle.turn > 1 &&
      battle.turn % 2 === 0 &&
      req.side?.pokemon
    ) {
      const myThreatTaken = Math.max(...defenderTypes.map((ft) => getTypeMultiplier(ft, attackerTypes)));
      const myBestEff = Math.max(
        0,
        ...legal.map((c) => {
          const md = Dex.moves.get(c.m.id);
          return md.category === 'Status'
            ? 0.5
            : computeEffectiveTypeMultiplier(md.id, md.type, enemyActive, targetEntry?.p);
        })
      );
      if (myThreatTaken >= 2 && myBestEff <= 1) {
        const bench = req.side.pokemon
          .map((p, idx) => ({ p, slot: idx + 1, simMon: battle.p2.pokemon[idx] }))
          .filter(
            ({ p, simMon }) =>
              !p.active && !p.condition.endsWith('fnt') && simMon && simMon.hp > simMon.maxhp * 0.45
          );
        if (bench.length > 0) {
          bench.sort(
            (a, b) => scoreBenchMatchup(b.simMon, defenderTypes) - scoreBenchMatchup(a.simMon, defenderTypes)
          );
          const bestBench = bench[0];
          const currScore = scoreBenchMatchup(enemyActive, defenderTypes);
          if (scoreBenchMatchup(bestBench.simMon, defenderTypes) >= currScore + 1.5) {
            choices.push(`switch ${bestBench.slot}`);
            continue;
          }
        }
      }
    }

    let picked = legal[0];
    if (kind === 'WILD') {
      picked = legal[Math.floor(rand() * legal.length)];
    } else {
      let bestScore = -1;
      for (const candidate of legal) {
        const moveData = Dex.moves.get(candidate.m.id);
        const noise = kind === 'BOSS' ? rand() * 5 : rand() * 15;
        let score: number;
        if (moveData.category === 'Status') {
          // Status moves (Swords Dance, Calm Mind, Recover, Thunder Wave) should NOT be zeroed by defender type immunity
          const targetAlreadyStatused = Boolean(targetEntry?.p?.status);
          const isStatusInflicting = Boolean(moveData.status);
          const baseStatusScore = isStatusInflicting && targetAlreadyStatused ? 5 : 42;
          score = baseStatusScore + noise;
        } else {
          const eff = computeEffectiveTypeMultiplier(moveData.id, moveData.type, enemyActive, targetEntry?.p);
          const stab = attackerTypes.includes(moveData.type) ? 1.5 : 1.0;
          const power = moveData.basePower || 40;
          score = power * eff * stab + noise;
        }
        if (score > bestScore) {
          bestScore = score;
          picked = candidate;
        }
      }
    }

    let gimmickSuffix = '';
    const allowedGimmicks = aiCtx?.enabledGimmicks ?? [];
    if (kind !== 'WILD' && allowedGimmicks.length > 0) {
      if (allowedGimmicks.includes('mega') && slotReq.canMegaEvo && !usedMegaThisTurn) {
        gimmickSuffix = ' mega';
        usedMegaThisTurn = true;
      } else if (allowedGimmicks.includes('zmove') && slotReq.canZMove?.[picked.slot - 1] && !usedZThisTurn) {
        gimmickSuffix = ' zmove';
        usedZThisTurn = true;
      } else if (
        allowedGimmicks.includes('dynamax') &&
        slotReq.canDynamax &&
        !usedDmaxThisTurn &&
        (kind === 'BOSS' || aiCtx?.isKeyTrainer)
      ) {
        const livingEnemies = battle.p2.pokemon.filter((p) => !p.fainted).length;
        if (livingEnemies <= 2 || enemyActive.hp <= enemyActive.maxhp * 0.75) {
          gimmickSuffix = ' dynamax';
          usedDmaxThisTurn = true;
        }
      }
    }

    const isAlreadyDmax = Boolean((enemyActive.volatiles as Record<string, unknown>)?.dynamax);
    let effectiveTarget: string | undefined = picked.m.target;
    if ((gimmickSuffix === ' dynamax' || isAlreadyDmax) && slotReq.maxMoves?.maxMoves?.[picked.slot - 1]) {
      effectiveTarget = slotReq.maxMoves.maxMoves[picked.slot - 1]?.target;
    } else if (gimmickSuffix === ' zmove' && slotReq.canZMove?.[picked.slot - 1]) {
      effectiveTarget = slotReq.canZMove[picked.slot - 1]?.target;
    }

    if (isDoubles && effectiveTarget && needsExplicitTarget(effectiveTarget)) {
      if (effectiveTarget === 'adjacentAlly') {
        const allyIdx = activeIdx === 0 ? 1 : 0;
        const allyMon = battle.p2.active[allyIdx];
        if (allyMon && !allyMon.fainted) {
          choices.push(`move ${picked.slot} -${allyIdx + 1}${gimmickSuffix}`);
        } else {
          choices.push(`move ${picked.slot}${gimmickSuffix}`);
        }
      } else if (effectiveTarget === 'adjacentAllyOrSelf') {
        choices.push(`move ${picked.slot} -${activeIdx + 1}${gimmickSuffix}`);
      } else {
        choices.push(`move ${picked.slot} +${targetSlot}${gimmickSuffix}`);
      }
    } else {
      choices.push(`move ${picked.slot}${gimmickSuffix}`);
    }
  }

  return choices.join(', ');
}
