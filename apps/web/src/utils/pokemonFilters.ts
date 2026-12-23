import { getAbilityZh, getTypeZh } from '@rogue/assets/client';

export const ALL_POKEMON_TYPES = [
  'Normal',
  'Fire',
  'Water',
  'Grass',
  'Electric',
  'Ice',
  'Fighting',
  'Poison',
  'Ground',
  'Flying',
  'Psychic',
  'Bug',
  'Rock',
  'Ghost',
  'Dragon',
  'Dark',
  'Steel',
  'Fairy',
] as const;

export const POKEMON_GENERATIONS: Array<{ id: number; label: string; shortLabel: string }> = [
  { id: 0, label: '全世代', shortLabel: '全世代' },
  { id: 1, label: 'G1 关都', shortLabel: 'G1 关都' },
  { id: 2, label: 'G2 城都', shortLabel: 'G2 城都' },
  { id: 3, label: 'G3 丰缘', shortLabel: 'G3 丰缘' },
  { id: 4, label: 'G4 神奥', shortLabel: 'G4 神奥' },
  { id: 5, label: 'G5 合众', shortLabel: 'G5 合众' },
  { id: 6, label: 'G6 卡洛斯', shortLabel: 'G6 卡洛斯' },
  { id: 7, label: 'G7 阿罗拉', shortLabel: 'G7 阿罗拉' },
  { id: 8, label: 'G8 伽勒尔', shortLabel: 'G8 伽勒尔' },
  { id: 9, label: 'G9 帕底亚', shortLabel: 'G9 帕底亚' },
];

export type MasteryFilter = 'all' | 'mastered' | 'unmastered';
export type SpecialPoolFilter = 'all' | 'legendary' | 'has_mastery_reward';

export interface CommonPokemonFilterState {
  query: string;
  selectedGen: number;
  selectedTypes: string[];
  onlyShiny: boolean;
  masteryFilter: MasteryFilter;
  specialFilter: SpecialPoolFilter;
}

export const DEFAULT_COMMON_POKEMON_FILTER: CommonPokemonFilterState = {
  query: '',
  selectedGen: 0,
  selectedTypes: [],
  onlyShiny: false,
  masteryFilter: 'all',
  specialFilter: 'all',
};

export interface PokemonFilterSubject {
  speciesId: string;
  name: string;
  zhName: string;
  num: number;
  gen: number;
  types: readonly string[];
  abilities: readonly string[];
  isShiny: boolean;
  isMastered: boolean;
  isLegendary: boolean;
  hasMasteryReward: boolean;
  extraSearchTokens?: string[];
}

export function toggleTypeSelection(current: string[], type: string, maxSelected = 2): string[] {
  if (current.includes(type)) {
    return current.filter((t) => t !== type);
  }
  if (current.length < maxSelected) {
    return [...current, type];
  }
  return [...current.slice(current.length - maxSelected + 1), type];
}

export function buildNormalizedSpeciesIdSet(
  rawIds: string[] | undefined,
  lookupSpecies: (id: string) => { id: string; baseSpecies?: string } | null
): Set<string> {
  const set = new Set<string>();
  for (const rawId of rawIds ?? []) {
    if (!rawId) continue;
    set.add(rawId);
    const dex = lookupSpecies(rawId);
    if (dex?.baseSpecies) {
      const base = lookupSpecies(dex.baseSpecies);
      if (base) set.add(base.id);
    }
  }
  return set;
}

export function isSpeciesInNormalizedSet(
  speciesId: string,
  normalizedSet: Set<string>,
  lookupSpecies: (id: string) => { id: string; baseSpecies?: string } | null
): boolean {
  if (normalizedSet.has(speciesId)) return true;
  const dex = lookupSpecies(speciesId);
  if (dex?.baseSpecies) {
    const base = lookupSpecies(dex.baseSpecies);
    if (base && normalizedSet.has(base.id)) return true;
  }
  return false;
}

export function countAdvancedPanelFilters(state: Pick<
  CommonPokemonFilterState,
  'selectedGen' | 'selectedTypes' | 'masteryFilter' | 'specialFilter'
>): number {
  return (
    (state.selectedGen > 0 ? 1 : 0) +
    state.selectedTypes.length +
    (state.masteryFilter !== 'all' ? 1 : 0) +
    (state.specialFilter !== 'all' ? 1 : 0)
  );
}

export function hasAnyCommonFilter(state: CommonPokemonFilterState): boolean {
  return (
    Boolean(state.query.trim()) ||
    state.selectedGen > 0 ||
    state.selectedTypes.length > 0 ||
    state.onlyShiny ||
    state.masteryFilter !== 'all' ||
    state.specialFilter !== 'all'
  );
}

export function matchesCommonPokemonFilters(
  subject: PokemonFilterSubject,
  state: CommonPokemonFilterState
): boolean {
  if (state.selectedGen > 0 && subject.gen !== state.selectedGen) return false;
  if (state.selectedTypes.length > 0) {
    const typeSet = new Set(subject.types.map((t) => t.toLowerCase()));
    for (const reqType of state.selectedTypes) {
      if (!typeSet.has(reqType.toLowerCase())) return false;
    }
  }
  if (state.onlyShiny && !subject.isShiny) return false;
  if (state.masteryFilter === 'mastered' && !subject.isMastered) return false;
  if (state.masteryFilter === 'unmastered' && subject.isMastered) return false;
  if (state.specialFilter === 'legendary' && !subject.isLegendary) return false;
  if (state.specialFilter === 'has_mastery_reward' && !subject.hasMasteryReward) return false;

  const kw = state.query.trim().toLowerCase();
  if (!kw) return true;

  const numericKw = kw.replace(/^#/, '');
  const normTypeKw = kw === '超能力' ? '超能' : kw;

  if (
    subject.zhName.toLowerCase().includes(kw) ||
    subject.name.toLowerCase().includes(kw) ||
    subject.speciesId.toLowerCase().includes(kw)
  ) {
    return true;
  }
  if (subject.num > 0 && numericKw.length > 0 && /^\d+$/.test(numericKw) && String(subject.num) === numericKw) {
    return true;
  }
  if (
    subject.types.some(
      (t) => t.toLowerCase().includes(kw) || getTypeZh(t).toLowerCase().includes(normTypeKw)
    )
  ) {
    return true;
  }
  if (
    subject.abilities.some(
      (ab) => Boolean(ab) && (ab.toLowerCase().includes(kw) || getAbilityZh(ab, ab).toLowerCase().includes(kw))
    )
  ) {
    return true;
  }
  if (subject.extraSearchTokens?.some((tok) => tok.toLowerCase().includes(kw))) {
    return true;
  }
  return false;
}
