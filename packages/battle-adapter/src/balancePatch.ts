/**
 * Centralized gameplay balance patch table.
 *
 * Designed as the single extension point for species-level balance adjustments
 * (such as post-Gen 9 / Pokémon Champions learnset updates not yet merged into
 * `@pkmn/sim`, or future custom roguelike balance tuning).
 */
export interface SpeciesBalancePatch {
  /**
   * Extra legal non-level-up moves granted to this species (and automatically
   * inherited by its Mega/alt forms via baseSpecies lineage lookup).
   */
  readonly learnsetAdditions?: readonly string[];
}

export const BALANCE_PATCH_BY_SPECIES: Readonly<Record<string, SpeciesBalancePatch>> = {
  // Pokémon Champions: Swampert / Mega Swampert gains Wave Crash
  swampert: {
    learnsetAdditions: ['wavecrash'],
  },
};

export function getBalanceLearnsetAdditions(speciesId: string): readonly string[] {
  const key = speciesId.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!key) return [];
  return BALANCE_PATCH_BY_SPECIES[key]?.learnsetAdditions ?? [];
}
