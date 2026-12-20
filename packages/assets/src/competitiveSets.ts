import competitiveSetsData from '../data/competitive_sets.json' with { type: 'json' };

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
