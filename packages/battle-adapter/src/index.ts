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

export function getDexMoveSummary(moveId: string): {
  id: string;
  name: string;
  type: string;
  category: 'Physical' | 'Special' | 'Status';
  basePower: number;
} | null {
  const m = Dex.moves.get(moveId);
  if (!m.exists) return null;
  return {
    id: m.id,
    name: m.name,
    type: m.type,
    category: (m.category as 'Physical' | 'Special' | 'Status') || 'Status',
    basePower: m.basePower || 0,
  };
}

export function getSpeciesLineageIds(speciesId: string): string[] {
  const result = new Set<string>();
  let cur = Dex.species.get(speciesId);
  while (cur.exists && !result.has(cur.id)) {
    result.add(cur.id);
    if (!cur.prevo) break;
    cur = Dex.species.get(cur.prevo);
  }
  const queue = Array.from(result);
  while (queue.length > 0) {
    const id = queue.shift()!;
    const sp = Dex.species.get(id);
    if (!sp.exists) continue;
    for (const evoName of sp.evos ?? []) {
      const evo = Dex.species.get(evoName);
      if (evo.exists && !result.has(evo.id)) {
        result.add(evo.id);
        queue.push(evo.id);
      }
    }
  }
  return Array.from(result);
}
