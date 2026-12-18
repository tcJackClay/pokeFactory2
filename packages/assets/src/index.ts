import questsData from '../data/quests.json' with { type: 'json' };
import trainersData from '../data/trainers.json' with { type: 'json' };
import competitiveSetsData from '../data/competitive_sets.json' with { type: 'json' };
import type { QuestDefinition, TrainerDefinition } from '@rogue/shared';

export * from './client.js';
export * from './learnsets.js';
export * from './variants.js';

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
