import { Dex, type Species } from '@pkmn/dex';
import { getMoveDescZh, getSpeciesLevelUpLearnset } from '@rogue/assets';
import type { RogueMonInstance, RogueMoveSlot } from '@rogue/shared';
import { calcMaxHp, expForLevel, isSimBattleSpecies, makeMoveSlot } from './monFactory.js';

export interface ExpGainResult {
  expGained: number;
  leveledUp: boolean;
  newLevel: number;
  capped: boolean;
  softCapped?: boolean;
  catchupApplied?: boolean;
  overLeveled?: boolean;
  canEvolveTo?: string;
  canEvolveToIds?: string[];
  autoLearnedMoves?: string[];
  queuedLearnMoves?: string[];
}

export interface ExpGainOptions {
  softLevelCap?: number;
  overLevel?: boolean;
}

export interface MoveLearnPreview extends RogueMoveSlot {
  shortDesc: string;
}

/**
 * Computes the effective Rogue evolution level threshold for any target evolution,
 * converting item / trade / friendship / special evolutions into reasonable level gates.
 */
export function getEffectiveEvoLevel(currentSpecies: Species, targetSpecies: Species): number {
  if (typeof targetSpecies.evoLevel === 'number' && targetSpecies.evoLevel > 0) {
    return targetSpecies.evoLevel;
  }

  // Baby -> Basic stage (e.g. Pichu -> Pikachu, Cleffa -> Clefairy, Azurill -> Marill)
  if (targetSpecies.evos && targetSpecies.evos.length > 0 && !currentSpecies.prevo) {
    return 15;
  }

  // 3-stage final evolution via trade / stone / item (e.g. Kadabra -> Alakazam, Haunter -> Gengar, Kirlia -> Gallade)
  if (currentSpecies.prevo) {
    return Math.max(30, (currentSpecies.evoLevel ?? 18) + 12);
  }

  // 2-stage evolution via stone / friendship / trade / item (e.g. Eevee -> Eeveelutions, Riolu -> Lucario, Scyther -> Scizor)
  return 22;
}

/**
 * Returns all valid battle-compatible evolution target species IDs that `speciesId` qualifies for at `level`.
 */
export function getEligibleEvolutionIds(speciesId: string, level: number): string[] {
  const current = Dex.species.get(speciesId);
  if (!current.exists || !current.evos || current.evos.length === 0) {
    return [];
  }

  const eligible: string[] = [];
  for (const evoName of current.evos) {
    const target = Dex.species.get(evoName);
    if (!target.exists || (target.isNonstandard && target.isNonstandard !== 'Past')) continue;
    if (!isSimBattleSpecies(target.id)) continue;
    const reqLevel = getEffectiveEvoLevel(current, target);
    if (level >= reqLevel) {
      eligible.push(target.id);
    }
  }
  return eligible;
}

export function refreshPendingEvolutions(mon: RogueMonInstance): string[] {
  const eligible = getEligibleEvolutionIds(mon.speciesId, mon.level);
  if (eligible.length > 0) {
    mon.pendingEvoSpeciesIds = eligible;
    mon.pendingEvoSpeciesId = eligible[0];
  } else {
    mon.pendingEvoSpeciesIds = undefined;
    mon.pendingEvoSpeciesId = undefined;
  }
  return eligible;
}

export function getMonPendingEvoIds(mon: RogueMonInstance): string[] {
  if (Array.isArray(mon.pendingEvoSpeciesIds) && mon.pendingEvoSpeciesIds.length > 0) {
    return mon.pendingEvoSpeciesIds.filter(isSimBattleSpecies);
  }
  if (mon.pendingEvoSpeciesId && isSimBattleSpecies(mon.pendingEvoSpeciesId)) {
    return [mon.pendingEvoSpeciesId];
  }
  return getEligibleEvolutionIds(mon.speciesId, mon.level);
}

export function getMoveLearnPreview(moveId: string): MoveLearnPreview | null {
  const slot = makeMoveSlot(moveId);
  if (!slot) return null;
  const dexMv = Dex.moves.get(slot.id);
  return {
    ...slot,
    shortDesc: getMoveDescZh(slot.id, dexMv.exists ? dexMv.shortDesc : ''),
  };
}

function enqueueOrAutoLearnMove(
  mon: RogueMonInstance,
  moveId: string,
  autoLearned: string[],
  queued: string[]
) {
  const slot = makeMoveSlot(moveId);
  if (!slot) return;
  if (mon.moves.some((m) => m.id === slot.id)) return;

  if (mon.moves.length < 4) {
    mon.moves.push(slot);
    autoLearned.push(slot.id);
    return;
  }

  const pending = Array.isArray(mon.pendingLearnMoves) ? [...mon.pendingLearnMoves] : [];
  if (!pending.includes(slot.id) && pending.length < 3) {
    pending.push(slot.id);
    mon.pendingLearnMoves = pending;
    queued.push(slot.id);
  }
}

export function learnOrReplaceMove(
  mon: RogueMonInstance,
  moveId: string,
  replaceSlotIndex: number | 'skip'
): boolean {
  const slot = makeMoveSlot(moveId);
  const cleanId = slot?.id ?? moveId.toLowerCase().replace(/[^a-z0-9]/g, '');
  const pending = Array.isArray(mon.pendingLearnMoves) ? [...mon.pendingLearnMoves] : [];
  const nextPending = pending.filter((id) => id !== cleanId);

  if (replaceSlotIndex === 'skip') {
    mon.pendingLearnMoves = nextPending.length > 0 ? nextPending : undefined;
    return true;
  }

  if (!slot) return false;
  if (mon.moves.some((m) => m.id === slot.id)) {
    mon.pendingLearnMoves = nextPending.length > 0 ? nextPending : undefined;
    return true;
  }

  if (mon.moves.length < 4) {
    mon.moves.push(slot);
  } else if (replaceSlotIndex >= 0 && replaceSlotIndex < mon.moves.length) {
    mon.moves[replaceSlotIndex] = slot;
  } else {
    return false;
  }

  mon.pendingLearnMoves = nextPending.length > 0 ? nextPending : undefined;
  return true;
}

export function calculateDefeatExp(defeatedLevel: number, defeatedBst: number, isTrainer: boolean): number {
  const baseYield = Math.max(50, Math.round(defeatedBst * 0.35));
  const trainerBonus = isTrainer ? 1.5 : 1.0;
  return Math.max(15, Math.floor((baseYield * defeatedLevel * trainerBonus) / 5));
}

export function applyExpGain(
  mon: RogueMonInstance,
  amount: number,
  levelCap: number,
  options?: ExpGainOptions
): ExpGainResult {
  const hardCap = Math.min(100, Math.max(5, Math.floor(levelCap)));
  const softCap = Math.min(hardCap, Math.max(5, Math.floor(options?.softLevelCap ?? hardCap)));
  const allowOverLevel = Boolean(options?.overLevel);

  if (mon.currentHp <= 0 || mon.level >= 100) {
    const existing = getMonPendingEvoIds(mon);
    return {
      expGained: 0,
      leveledUp: false,
      newLevel: mon.level,
      capped: mon.level >= hardCap,
      canEvolveTo: existing[0],
      canEvolveToIds: existing,
    };
  }

  let effectiveAmount = Math.max(0, Math.floor(amount));
  let maxTargetLevel = softCap;
  let catchupApplied = false;
  let overLeveled = false;

  if (mon.level < softCap) {
    // Authentic Emerald Rogue 2.0 catch-up EXP (rogue_controller.c:851-857):
    // Under the current soft level cap, immediately award enough EXP to reach softCap.
    const neededForSoftCap = Math.max(0, expForLevel(softCap) - mon.exp);
    if (neededForSoftCap > effectiveAmount) {
      effectiveAmount = neededForSoftCap;
      catchupApplied = true;
    }
    maxTargetLevel = softCap;
  } else if (mon.level < hardCap) {
    // Reached current soft cap (rogue_controller.c:849-858): pause EXP until post-battle soft cap rises.
    const existing = refreshPendingEvolutions(mon);
    return {
      expGained: 0,
      leveledUp: false,
      newLevel: mon.level,
      capped: true,
      softCapped: true,
      canEvolveTo: existing[0],
      canEvolveToIds: existing,
    };
  } else if (allowOverLevel) {
    // Authentic CONFIG_TOGGLE_OVER_LVL (rogue_controller.c:861-864): 34% of next level per KO.
    const currLvExp = expForLevel(mon.level);
    const nextLvExp = expForLevel(mon.level + 1);
    effectiveAmount = Math.max(1, Math.floor((nextLvExp - currLvExp) * 0.34));
    maxTargetLevel = 100;
    overLeveled = true;
  } else {
    const existing = refreshPendingEvolutions(mon);
    return {
      expGained: 0,
      leveledUp: false,
      newLevel: mon.level,
      capped: true,
      canEvolveTo: existing[0],
      canEvolveToIds: existing,
    };
  }

  const oldLevel = mon.level;
  const prevEligibleCount = getMonPendingEvoIds(mon).length;
  mon.exp += effectiveAmount;
  let leveledUp = false;

  while (mon.level < maxTargetLevel && mon.level < 100 && mon.exp >= mon.nextLevelExp) {
    mon.level += 1;
    mon.nextLevelExp = expForLevel(mon.level + 1);
    leveledUp = true;

    const species = Dex.species.get(mon.speciesId);
    const oldMaxHp = mon.maxHp;
    const newMaxHp = calcMaxHp(species.baseStats.hp, mon.ivs.hp, mon.evs.hp, mon.level);
    mon.maxHp = newMaxHp;
    mon.currentHp = Math.min(newMaxHp, mon.currentHp + Math.max(1, newMaxHp - oldMaxHp));
  }

  // Prevent overflow EXP past softCap/hardCap when not over-leveling
  if (!allowOverLevel && mon.level >= maxTargetLevel && mon.level < 100) {
    const capFloor = expForLevel(mon.level);
    if (mon.exp > capFloor) {
      mon.exp = capFloor;
    }
  }

  const autoLearnedMoves: string[] = [];
  const queuedLearnMoves: string[] = [];

  if (leveledUp) {
    const learnset = getSpeciesLevelUpLearnset(mon.speciesId);
    for (const [reqLvl, moveId] of learnset) {
      if (reqLvl > oldLevel && reqLvl <= mon.level) {
        enqueueOrAutoLearnMove(mon, moveId, autoLearnedMoves, queuedLearnMoves);
      }
    }
  }

  const eligible = refreshPendingEvolutions(mon);
  const newlyUnlockedEvo = eligible.length > 0 && prevEligibleCount === 0 ? eligible[0] : undefined;

  return {
    expGained: effectiveAmount,
    leveledUp,
    newLevel: mon.level,
    capped: !allowOverLevel && mon.level >= maxTargetLevel,
    softCapped: !allowOverLevel && mon.level >= softCap && mon.level < hardCap,
    catchupApplied,
    overLeveled,
    canEvolveTo: newlyUnlockedEvo,
    canEvolveToIds: eligible,
    autoLearnedMoves,
    queuedLearnMoves,
  };
}

/**
 * Returns ALL direct battle-compatible evolution targets for a species when using an
 * Evolution Stone / Link Cable catalyst (mirrors activeEvoItemFlags in include/rogue.h:259),
 * regardless of level threshold.
 */
export function getDirectEvolutionIds(speciesId: string): string[] {
  const current = Dex.species.get(speciesId);
  if (!current.exists || !current.evos || current.evos.length === 0) {
    return [];
  }
  const out: string[] = [];
  for (const evoName of current.evos) {
    const target = Dex.species.get(evoName);
    if (!target.exists || (target.isNonstandard && target.isNonstandard !== 'Past')) continue;
    if (!isSimBattleSpecies(target.id)) continue;
    out.push(target.id);
  }
  return out;
}

export function evolveRogueMon(
  mon: RogueMonInstance,
  targetSpeciesId?: string,
  useEvoStone = false
): boolean {
  const candidates = useEvoStone ? getDirectEvolutionIds(mon.speciesId) : getMonPendingEvoIds(mon);
  if (candidates.length === 0) return false;

  const chosenId = targetSpeciesId
    ? candidates.find((id) => id === targetSpeciesId.toLowerCase().replace(/[^a-z0-9]/g, '')) ??
      (candidates.includes(targetSpeciesId) ? targetSpeciesId : undefined)
    : candidates[0];

  if (!chosenId) return false;

  const prevSpeciesId = mon.speciesId;
  const prevMovesSet = new Set(getSpeciesLevelUpLearnset(prevSpeciesId).map(([, m]) => m));

  const target = Dex.species.get(chosenId);
  if (!target.exists || !isSimBattleSpecies(target.id)) return false;

  const prevSpecies = Dex.species.get(prevSpeciesId);
  const oldMaxHp = mon.maxHp;
  const newMaxHp = calcMaxHp(target.baseStats.hp, mon.ivs.hp, mon.evs.hp, mon.level);

  // Preserve original ability slot (0 / 1 / H) across evolution instead of wiping Hidden Ability
  let nextAbility = target.abilities[0] || mon.ability;
  if (prevSpecies.exists) {
    const prevSlot = (['0', '1', 'H', 'S'] as const).find(
      (k) => prevSpecies.abilities[k] && prevSpecies.abilities[k] === mon.ability
    );
    if (prevSlot && target.abilities[prevSlot]) {
      nextAbility = target.abilities[prevSlot]!;
    } else if (prevSlot === 'H' && target.abilities.H) {
      nextAbility = target.abilities.H;
    }
  }

  mon.speciesId = target.id;
  mon.dexNum = target.num;
  mon.name = target.name;
  mon.types = [...target.types];
  mon.ability = nextAbility;
  mon.maxHp = newMaxHp;
  mon.currentHp = Math.min(newMaxHp, mon.currentHp + Math.max(1, newMaxHp - oldMaxHp));

  // Check newly available signature / STAB moves upon evolution
  const newLearnset = getSpeciesLevelUpLearnset(target.id);
  const newSpeciesTypes = new Set<string>(target.types);
  const evoCandidateMoves = newLearnset
    .filter(([lvl, mvId]) => lvl <= mon.level && !prevMovesSet.has(mvId) && !mon.moves.some((m) => m.id === mvId))
    .map(([lvl, mvId]) => ({ lvl, slot: makeMoveSlot(mvId) }))
    .filter((x): x is { lvl: number; slot: RogueMoveSlot } => Boolean(x.slot))
    .sort((a, b) => {
      const aStab = newSpeciesTypes.has(a.slot.type) ? 1 : 0;
      const bStab = newSpeciesTypes.has(b.slot.type) ? 1 : 0;
      return bStab - aStab || b.slot.basePower - a.slot.basePower || b.lvl - a.lvl;
    });

  const autoDummy: string[] = [];
  const queueDummy: string[] = [];
  for (const cand of evoCandidateMoves.slice(0, 2)) {
    enqueueOrAutoLearnMove(mon, cand.slot.id, autoDummy, queueDummy);
  }

  refreshPendingEvolutions(mon);
  return true;
}
