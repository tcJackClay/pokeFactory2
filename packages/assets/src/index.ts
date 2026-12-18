import questsData from '../data/quests.json' with { type: 'json' };
import trainersData from '../data/trainers.json' with { type: 'json' };
import pokedexVariantsData from '../data/pokedex_variants.json' with { type: 'json' };
import learnsetsData from '../data/learnsets.json' with { type: 'json' };
import competitiveSetsData from '../data/competitive_sets.json' with { type: 'json' };
import type { PokedexVariantDefinition, QuestDefinition, TrainerDefinition } from '@rogue/shared';

export * from './spriteResolver.js';
export * from './zhDictionary.js';

export type LevelUpLearnsetEntry = [level: number, moveId: string];

export interface CompactCompetitiveSet {
  /** 's' = singles, 'd' = doubles */
  f: 's' | 'd';
  /** Validated Showdown move IDs */
  m: string[];
  /** Validated Showdown held item name */
  i?: string;
  /** Validated legal ability name */
  a?: string;
  /** Validated nature name */
  n?: string;
  /** Validated Tera Type */
  t?: string;
}

export const QUESTS: QuestDefinition[] = questsData as unknown as QuestDefinition[];
export const TRAINERS: TrainerDefinition[] = trainersData as TrainerDefinition[];
export const POKEDEX_VARIANTS: PokedexVariantDefinition[] = pokedexVariantsData as PokedexVariantDefinition[];
export const LEARNSETS: Record<string, LevelUpLearnsetEntry[]> = learnsetsData as unknown as Record<
  string,
  LevelUpLearnsetEntry[]
>;
export const COMPETITIVE_SETS: Record<string, CompactCompetitiveSet[]> =
  competitiveSetsData as unknown as Record<string, CompactCompetitiveSet[]>;

export function getSpeciesCompetitiveSets(
  speciesId: string,
  preferFormat?: 's' | 'd'
): CompactCompetitiveSet[] {
  const key = speciesId.toLowerCase().replace(/[^a-z0-9]/g, '');
  const all = COMPETITIVE_SETS[key] ?? [];
  if (!preferFormat || all.length === 0) return all;
  const matched = all.filter((s) => s.f === preferFormat);
  return matched.length > 0 ? matched : all;
}

export function getSpeciesLevelUpLearnset(speciesId: string): LevelUpLearnsetEntry[] {
  const key = speciesId.toLowerCase().replace(/[^a-z0-9]/g, '');
  return LEARNSETS[key] ?? [];
}

export function getPokedexVariantByKey(key?: string): PokedexVariantDefinition {
  return (
    POKEDEX_VARIANTS.find((v) => v.key === key) ??
    POKEDEX_VARIANTS.find((v) => v.key === 'POKEDEX_VARIANT_ROGUE_MODERN') ??
    POKEDEX_VARIANTS[0]
  );
}
