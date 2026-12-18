import learnsetsData from '../data/learnsets.json' with { type: 'json' };

export type LevelUpLearnsetEntry = [level: number, moveId: string];

export const LEARNSETS: Record<string, LevelUpLearnsetEntry[]> = learnsetsData as unknown as Record<
  string,
  LevelUpLearnsetEntry[]
>;

export function getSpeciesLevelUpLearnset(speciesId: string): LevelUpLearnsetEntry[] {
  const key = speciesId.toLowerCase().replace(/[^a-z0-9]/g, '');
  return LEARNSETS[key] ?? [];
}
