import { Dex } from '@pkmn/dex';

export * from './monFactory.js';
export * from './capture.js';
export * from './experience.js';
export * from './ai.js';
export * from './RogueBattleSession.js';
export * from './encounters.js';
export * from './trainerBuilder.js';

export interface DexSpeciesSummary {
  id: string;
  num: number;
  name: string;
  types: readonly string[];
  baseStats: {
    hp: number;
    atk: number;
    def: number;
    spa: number;
    spd: number;
    spe: number;
  };
  bst: number;
  abilities: Record<string, string>;
  gen: number;
  prevo?: string;
}

export function getDexSpeciesList(limit?: number): DexSpeciesSummary[] {
  const all = Dex.species
    .all()
    .filter(
      (s) =>
        s.exists &&
        s.num > 0 &&
        (!s.isNonstandard || s.isNonstandard === 'Past') &&
        !s.forme &&
        !s.isCosmeticForme &&
        !s.isMega &&
        !s.isPrimal &&
        !s.battleOnly
    )
    .map((s) => ({
      id: s.id,
      num: s.num,
      name: s.name,
      types: s.types,
      baseStats: s.baseStats,
      bst: s.bst,
      abilities: s.abilities as unknown as Record<string, string>,
      gen: s.gen,
      prevo: s.prevo || undefined,
    }))
    .sort((a, b) => a.num - b.num || a.id.localeCompare(b.id));

  return typeof limit === 'number' ? all.slice(0, limit) : all;
}

export function getDexSpeciesById(id: string): DexSpeciesSummary | null {
  const s = Dex.species.get(id);
  if (!s.exists) return null;
  return {
    id: s.id,
    num: s.num,
    name: s.name,
    types: s.types,
    baseStats: s.baseStats,
    bst: s.bst,
    abilities: s.abilities as unknown as Record<string, string>,
    gen: s.gen,
    prevo: s.prevo || undefined,
  };
}
