import { Dex } from '@pkmn/dex';
import { Dex as SimDex } from '@pkmn/sim';

/**
 * Centralized Gameplay Balance Patch Table.
 *
 * Single source of truth for species learnset patches, move numerical/mechanical
 * adjustments, and ability reworks (currently aligned with official Pokémon Champions
 * v1.0 – v1.3.0 / Regulation M-A ~ M-D balance updates not yet present in @pkmn/sim,
 * and extensible for future custom roguelike balance tuning).
 */

export interface SpeciesBalancePatch {
  /**
   * Extra legal non-level-up moves granted to this species (and automatically
   * inherited by its Mega/alt forms via baseSpecies lineage lookup).
   */
  readonly learnsetAdditions?: readonly string[];
  /**
   * Optional moves explicitly removed from this species's learnset for future balance tuning.
   */
  readonly learnsetRemovals?: readonly string[];
}

export interface MoveBalancePatch {
  readonly basePower?: number;
  readonly accuracy?: number | true;
  readonly pp?: number;
  /** Override primary secondary-effect trigger chance (e.g. Rock Slide 30 -> 20). */
  readonly secondaryChance?: number;
  /** Add move flags (e.g. 'punch' for Double Shock -> Iron Fist / Punching Glove synergy). */
  readonly addFlags?: readonly string[];
  /** Override move targeting rule (e.g. Milk Drink 'self' -> 'adjacentAllyOrSelf'). */
  readonly target?: string;
}

export interface AbilityBalancePatch {
  /** Override physical move base-power multiplier while poisoned (Toxic Boost: 1.5 -> 2.0). */
  readonly physicalPoisonPowerMultiplier?: number;
  readonly nativePhysicalPoisonMultiplier?: number;
  /** Bypass targets' Substitute without bypassing Reflect/Light Screen/Aurora Veil (Stalwart v1.3.0). */
  readonly bypassSubstitute?: boolean;
  /** Preserve the 1.5x Fire Boost volatile even after Mega Evolution replaces Flash Fire (v1.3.0). */
  readonly persistFireBoostThroughMega?: boolean;
}

/**
 * 1. Species Learnset Balance Patches
 * Covers official Pokémon Champions (v1.0 – v1.3.0) & Legends Z-A learnset additions
 * missing from `@pkmn/sim@0.11.3`.
 */
export const BALANCE_PATCH_BY_SPECIES: Readonly<Record<string, SpeciesBalancePatch>> = {
  // Pokémon Champions launch / Reg M-A~M-C additions
  swampert: { learnsetAdditions: ['wavecrash'] },
  barbaracle: { learnsetAdditions: ['closecombat'] },

  // Pokémon Champions v1.3.0 (Dec 2026 / Reg M-D) official learnset additions
  emboar: { learnsetAdditions: ['slackoff'] },
  beedrill: { learnsetAdditions: ['roost'] },
  hydreigon: { learnsetAdditions: ['roost'] },
  emolga: { learnsetAdditions: ['tailwind'] },
  vaporeon: { learnsetAdditions: ['playrough'] },
  jolteon: { learnsetAdditions: ['playrough'] },
  flareon: { learnsetAdditions: ['playrough'] },
  espeon: { learnsetAdditions: ['playrough'] },
  umbreon: { learnsetAdditions: ['playrough', 'wonderroom'] },
  leafeon: { learnsetAdditions: ['playrough'] },
  glaceon: { learnsetAdditions: ['playrough'] },
  annihilape: { learnsetAdditions: ['psychup'] },
  rotomheat: { learnsetAdditions: ['psychup'] },
  rotomwash: { learnsetAdditions: ['psychup'] },
  rotomfrost: { learnsetAdditions: ['psychup'] },
  rotomfan: { learnsetAdditions: ['psychup'] },
  rotommow: { learnsetAdditions: ['psychup'] },
};

/**
 * 2. Move Balance Patches
 * Official Pokémon Champions v1.2.0 – v1.3.0 move adjustments.
 */
export const BALANCE_PATCH_MOVES: Readonly<Record<string, MoveBalancePatch>> = {
  // v1.3.0 accuracy & flinch adjustments
  screech: { accuracy: 100 }, // 85 -> 100
  metalsound: { accuracy: 100 }, // 85 -> 100
  steelwing: { accuracy: 100 }, // 90 -> 100
  frostbreath: { accuracy: 100 }, // 90 -> 100
  rockslide: { accuracy: 95, secondaryChance: 20 }, // 90 / 30% -> 95 / 20%

  // v1.2.0 / Reg M-C mechanics & PP adjustments
  doubleshock: { addFlags: ['punch'] }, // Reclassified as punching move (Iron Fist / Punching Glove)
  milkdrink: { target: 'adjacentAllyOrSelf' }, // Can heal an ally in Doubles
  wish: { pp: 8 }, // Stall PP adjustment (10 -> 8)
  strengthsap: { pp: 8 }, // Stall PP adjustment (10 -> 8)
};

/**
 * 3. Ability Balance Patches
 * Official Pokémon Champions ability reworks enforced in `battleHooks.ts` & `ai.ts`.
 */
export const BALANCE_PATCH_ABILITIES: Readonly<Record<string, AbilityBalancePatch>> = {
  // Pokémon Champions: Toxic Boost physical multiplier 1.5x -> 2.0x while poisoned
  toxicboost: {
    physicalPoisonPowerMultiplier: 2.0,
    nativePhysicalPoisonMultiplier: 1.5,
  },
  // Pokémon Champions v1.3.0: Stalwart ignores redirection AND targets' Substitute
  stalwart: {
    bypassSubstitute: true,
  },
  // Pokémon Champions v1.3.0: Flash Fire grants Fire Boost that persists through Mega Evolution
  flashfire: {
    persistFireBoostThroughMega: true,
  },
};

export function getBalanceLearnsetAdditions(speciesId: string): readonly string[] {
  const key = speciesId.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!key) return [];
  return BALANCE_PATCH_BY_SPECIES[key]?.learnsetAdditions ?? [];
}

export function getBalanceLearnsetRemovals(speciesId: string): readonly string[] {
  const key = speciesId.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!key) return [];
  return BALANCE_PATCH_BY_SPECIES[key]?.learnsetRemovals ?? [];
}

export function getMoveBalancePatch(moveId: string): MoveBalancePatch | undefined {
  const key = moveId.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!key) return undefined;
  return BALANCE_PATCH_MOVES[key];
}

export function getAbilityBalancePatch(abilityId: string): AbilityBalancePatch | undefined {
  const key = abilityId.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!key) return undefined;
  return BALANCE_PATCH_ABILITIES[key];
}

let simMovePatchesApplied = false;

function patchMoveRecord(raw: unknown, patch: MoveBalancePatch): void {
  if (!raw || typeof raw !== 'object' || Object.isFrozen(raw)) return;
  const mv = raw as {
    basePower?: number;
    accuracy?: number | true;
    pp?: number;
    target?: string;
    flags?: Record<string, number>;
    secondary?: { chance?: number } | null;
    secondaries?: Array<{ chance?: number }> | null;
  };
  if (patch.basePower !== undefined) mv.basePower = patch.basePower;
  if (patch.accuracy !== undefined) mv.accuracy = patch.accuracy;
  if (patch.pp !== undefined) mv.pp = patch.pp;
  if (patch.target !== undefined) mv.target = patch.target;
  if (patch.secondaryChance !== undefined) {
    if (mv.secondary && typeof mv.secondary === 'object') {
      mv.secondary = { ...mv.secondary, chance: patch.secondaryChance };
    }
    if (Array.isArray(mv.secondaries) && mv.secondaries.length > 0) {
      mv.secondaries = mv.secondaries.map((s, idx) =>
        idx === 0 && s && typeof s === 'object' ? { ...s, chance: patch.secondaryChance } : s
      );
    }
  }
  if (patch.addFlags && patch.addFlags.length > 0) {
    const nextFlags: Record<string, number> = { ...(mv.flags ?? {}) };
    for (const flag of patch.addFlags) {
      nextFlags[flag] = 1;
    }
    mv.flags = nextFlags;
  }
}

/**
 * Idempotently applies `BALANCE_PATCH_MOVES` to `@pkmn/sim` and `@pkmn/dex`
 * cached move descriptors so live battles, cloned AI search sandboxes, move
 * slot builders, and UI tooltips share the exact same patched values.
 */
export function ensureBalancePatchesApplied(): void {
  if (simMovePatchesApplied) return;
  simMovePatchesApplied = true;
  for (const [moveId, patch] of Object.entries(BALANCE_PATCH_MOVES)) {
    const simMove = SimDex.moves.get(moveId);
    if (simMove?.exists) patchMoveRecord(simMove, patch);
    const dexMove = Dex.moves.get(moveId);
    if (dexMove?.exists) patchMoveRecord(dexMove, patch);
  }
}
