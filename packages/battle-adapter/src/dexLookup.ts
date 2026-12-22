import { Dex, type Species } from '@pkmn/dex';
import { getMoveDescZh } from '@rogue/assets/client';
import { getRawPatchModeSpecies } from '@rogue/assets/patch-mode';

const LEGENDARY_PARADOX_IDS = new Set<string>([
  'walkingwake',
  'ironleaves',
  'gougingfire',
  'ragingbolt',
  'ironboulder',
  'ironcrown',
]);

export function isLegendaryOrMythicalSpecies(speciesIdOrObj: string | Species): boolean {
  const sp = typeof speciesIdOrObj === 'string' ? Dex.species.get(speciesIdOrObj) : speciesIdOrObj;
  if (!sp || !sp.exists) return false;
  if (LEGENDARY_PARADOX_IDS.has(sp.id)) return true;
  if (
    Array.isArray(sp.tags) &&
    sp.tags.some(
      (t) =>
        t === 'Restricted Legendary' ||
        t === 'Sub-Legendary' ||
        t === 'Mythical' ||
        t === 'Ultra Beast'
    )
  ) {
    return true;
  }
  if (sp.abilities?.['0'] === 'Beast Boost') return true;
  return false;
}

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
  forme?: string;
  baseSpecies?: string;
}

export interface DexMoveLearnPreview {
  id: string;
  name: string;
  type: string;
  category: 'Physical' | 'Special' | 'Status';
  basePower: number;
  pp: number;
  maxPp: number;
  shortDesc: string;
}

let cachedDexList: DexSpeciesSummary[] | null = null;
const cachedSpeciesById = new Map<string, DexSpeciesSummary | null>();

/**
 * Reliable Mega Evolution form detector covering both classic Megas and the 9 Pokémon Champions
 * Megas (Absol/Garchomp/Lucario-Mega-Z, Meowstic-M/F-Mega, Magearna-Original-Mega,
 * Tatsugiri-Curly/Droopy/Stretchy-Mega) whose `@pkmn/sim` `species.isMega` flag is `undefined`.
 */
export function isMegaSpecies(species?: { isMega?: boolean; forme?: string } | null): boolean {
  if (!species) return false;
  if (species.isMega) return true;
  const forme = species.forme ?? '';
  return /^(?:.*-)?mega(?:-[xyz])?$/i.test(forme);
}

/**
 * Reliable Primal Reversion form detector (Primal Groudon / Primal Kyogre).
 * Kept distinct from `isMegaSpecies` so Mega-only queries remain exact while gimmick
 * non-stacking guards block Dynamax / Terastallization on Primal forms.
 */
export function isPrimalSpecies(species?: { isPrimal?: boolean; forme?: string } | null): boolean {
  if (!species) return false;
  if (species.isPrimal) return true;
  return typeof species.forme === 'string' && /^primal$/i.test(species.forme);
}

export function getDexSpeciesList(limit?: number): DexSpeciesSummary[] {
  if (!cachedDexList) {
    cachedDexList = Dex.species
      .all()
      .filter(
        (s) =>
          s.exists &&
          s.num > 0 &&
          (!s.isNonstandard || s.isNonstandard === 'Past') &&
          !s.forme &&
          !s.isCosmeticForme &&
          !isMegaSpecies(s) &&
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
  }

  return typeof limit === 'number' ? cachedDexList.slice(0, limit) : cachedDexList;
}

export function getDexSpeciesById(id: string): DexSpeciesSummary | null {
  if (!id) return null;
  if (cachedSpeciesById.has(id)) {
    return cachedSpeciesById.get(id) ?? null;
  }
  const s = Dex.species.get(id);
  if (!s.exists) {
    cachedSpeciesById.set(id, null);
    return null;
  }
  const summary: DexSpeciesSummary = {
    id: s.id,
    num: s.num,
    name: s.name,
    types: s.types,
    baseStats: s.baseStats,
    bst: s.bst,
    abilities: s.abilities as unknown as Record<string, string>,
    gen: s.gen,
    prevo: s.prevo || undefined,
    forme: s.forme || undefined,
    baseSpecies: s.baseSpecies || undefined,
  };
  cachedSpeciesById.set(id, summary);
  return summary;
}

/**
 * Computes the effective combat BST of a Pokémon for strict challenge validation (e.g. Wally ≤450):
 * takes the maximum of its base species BST and any battle-only form reachable in combat
 * (Mega Evolution via held Mega Stone, ability-gated transformations like Wishiwashi Schooling,
 * or unconditional battle forms like Terapagos-Terastal).
 */
export function getEffectiveDexTypes(speciesId: string, patchMode?: boolean): string[] {
  const sp = Dex.species.get(speciesId);
  if (patchMode) {
    const patch = getRawPatchModeSpecies(sp.exists ? sp.id : speciesId);
    if (patch?.t && patch.t.length > 0) return [...patch.t];
  }
  return sp.exists ? [...sp.types] : ['Normal'];
}

export function getEffectiveDexAbilities(
  speciesId: string,
  patchMode?: boolean
): { 0: string; 1?: string; H?: string } {
  const sp = Dex.species.get(speciesId);
  const fallback = (sp.exists ? sp.abilities : { 0: 'Static' }) as { 0: string; 1?: string; H?: string };
  if (patchMode) {
    const patch = getRawPatchModeSpecies(sp.exists ? sp.id : speciesId);
    if (patch?.ab && patch.ab.length > 0) {
      const slot0 = patch.ab[0] || fallback[0] || 'Static';
      const slot1 = patch.ab[1] && patch.ab[1] !== slot0 ? patch.ab[1] : undefined;
      const hidden = patch.ab[2] || undefined;
      const out: { 0: string; 1?: string; H?: string } = { 0: slot0 };
      if (slot1) out[1] = slot1;
      if (hidden) out.H = hidden;
      return out;
    }
  }
  return fallback;
}

export function getEffectiveSpeciesBst(
  speciesId: string,
  heldItem?: string,
  ability?: string,
  patchMode?: boolean
): number {
  const sp = Dex.species.get(speciesId);
  if (!sp.exists) return 0;
  const bstFor = (s: Species): number => {
    if (patchMode) {
      const patch = getRawPatchModeSpecies(s.id);
      if (patch?.bs && patch.bs.length === 6) {
        return patch.bs[0] + patch.bs[1] + patch.bs[2] + patch.bs[3] + patch.bs[4] + patch.bs[5];
      }
    }
    return s.bst;
  };
  let maxBst = bstFor(sp);

  const itemObj = heldItem ? Dex.items.get(heldItem) : null;
  const normItem = itemObj?.exists ? itemObj.name : '';
  const normAbility = ability ? Dex.abilities.get(ability).name : '';
  const effectiveAbil = normAbility || sp.abilities[0] || '';

  // Collect battle-only candidate formes from both this species AND its baseSpecies
  // (`@pkmn/dex` stores `otherFormes` on base `Meowstic` / `Tatsugiri` / `Magearna` / `Floette`, not on alt base forms).
  const candidateFormeNames = new Set<string>();
  if (Array.isArray(sp.otherFormes)) {
    for (const name of sp.otherFormes) candidateFormeNames.add(name);
  }
  if (sp.baseSpecies && sp.baseSpecies !== sp.name) {
    const baseSp = Dex.species.get(sp.baseSpecies);
    if (baseSp.exists && Array.isArray(baseSp.otherFormes)) {
      for (const name of baseSp.otherFormes) candidateFormeNames.add(name);
    }
  }

  // Track reachable battle species names so 2-stage transitions work accurately
  // (e.g. Zygarde + Power Construct -> Zygarde-Complete -> + Zygardite -> Zygarde-Mega,
  // while Zygarde + Aura Break + Zygardite stays at 600).
  const reachable = new Set<string>([sp.name]);

  // Pass 1: Ability-gated and unconditional battle-only forms (Schooling, Power Construct, Tera Shift, etc.)
  for (const formeName of candidateFormeNames) {
    const f = Dex.species.get(formeName);
    if (!f.exists || !f.battleOnly || f.requiredItem) continue;
    const allowedOrigins = Array.isArray(f.battleOnly) ? f.battleOnly : [f.battleOnly];
    if (!allowedOrigins.includes(sp.name)) continue;

    if (f.requiredAbility) {
      if (effectiveAbil === f.requiredAbility) {
        reachable.add(f.name);
        maxBst = Math.max(maxBst, bstFor(f));
      }
    } else {
      reachable.add(f.name);
      maxBst = Math.max(maxBst, bstFor(f));
    }
  }

  // Pass 2: Item-gated battle-only forms (Mega Stones, Primal Orbs, Ultra Burst, etc.)
  if (normItem) {
    // Authoritative Mega Stone mapping (`item.megaStone: Record<originName, megaName>`)
    if (itemObj?.megaStone) {
      for (const [originName, megaName] of Object.entries(itemObj.megaStone)) {
        if (reachable.has(originName)) {
          const megaSp = Dex.species.get(megaName);
          if (megaSp.exists) {
            maxBst = Math.max(maxBst, bstFor(megaSp));
          }
        }
      }
    }

    for (const formeName of candidateFormeNames) {
      const f = Dex.species.get(formeName);
      if (!f.exists || !f.battleOnly || !f.requiredItem) continue;
      if (normItem !== f.requiredItem) continue;
      // If this item is a Mega Stone, defer strictly to its authoritative `megaStone` origin table above
      // so Zygarde (Aura Break) + Zygardite or regular Floette + Floettite cannot falsely count as Mega.
      if (itemObj?.megaStone) continue;
      const allowedOrigins = Array.isArray(f.battleOnly) ? f.battleOnly : [f.battleOnly];
      if (allowedOrigins.some((origin) => reachable.has(origin))) {
        maxBst = Math.max(maxBst, bstFor(f));
      }
    }
  }

  return maxBst;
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

export function getDexMoveLearnPreview(moveId: string): DexMoveLearnPreview | null {
  const m = Dex.moves.get(moveId);
  if (!m.exists || m.isZ || m.isMax) return null;
  const maxPp = Math.max(1, m.pp || 10);
  return {
    id: m.id,
    name: m.name,
    type: m.type,
    category: (m.category as 'Physical' | 'Special' | 'Status') || 'Status',
    basePower: m.basePower || 0,
    pp: maxPp,
    maxPp,
    shortDesc: getMoveDescZh(m.id, m.shortDesc || ''),
  };
}

/**
 * Returns `speciesId` followed by its pre-evolution (`prevo`) ancestors ONLY.
 * Never walks forward `evos` or sibling branches, so an unevolved Pokémon
 * cannot recall moves exclusive to its future evolution.
 */
export function getSpeciesSelfAndPrevoIds(speciesId: string): string[] {
  const result = new Set<string>();
  let cur = Dex.species.get(speciesId);
  while (cur.exists && !result.has(cur.id)) {
    result.add(cur.id);
    if (!cur.prevo) break;
    cur = Dex.species.get(cur.prevo);
  }
  return Array.from(result);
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

const forwardLineageTypesCache = new Map<string, string[]>();

/**
 * Returns all types possessed by a species or any of its FORWARD evolutions (never sibling branches).
 * Used by server-authoritative full-run Prestige Contracts (e.g. Charmander -> Charizard [Flying],
 * Piplup -> Empoleon [Steel], Trapinch -> Flygon [Dragon/Ground]) without falsely granting sibling types.
 */
export function getSpeciesForwardLineageTypes(speciesId: string, patchMode = false): string[] {
  const key = `${speciesId.toLowerCase()}:${patchMode ? 1 : 0}`;
  const cached = forwardLineageTypesCache.get(key);
  if (cached) return cached;

  const types = new Set<string>();
  const visited = new Set<string>();
  const queue: string[] = [speciesId];
  while (queue.length > 0) {
    const id = queue.shift()!;
    const sp = Dex.species.get(id);
    if (!sp.exists || visited.has(sp.id)) continue;
    visited.add(sp.id);
    for (const t of getEffectiveDexTypes(sp.id, patchMode)) {
      if (t) types.add(t);
    }
    for (const evoName of sp.evos ?? []) {
      const evo = Dex.species.get(evoName);
      if (evo.exists && !visited.has(evo.id)) {
        queue.push(evo.id);
      }
    }
  }
  const out = Array.from(types);
  forwardLineageTypesCache.set(key, out);
  return out;
}

const NON_KANTO_REGIONAL_RE = /(alola|galar|hisui|paldea)$/i;

/**
 * True iff species is an authentic Gen 1 Kanto non-legendary (#001-#151, excluding non-Kanto regional forms).
 */
export function isKantoOriginSpecies(speciesId: string): boolean {
  const sp = Dex.species.get(speciesId);
  if (!sp.exists) return false;
  if (sp.num < 1 || sp.num > 151) return false;
  if (NON_KANTO_REGIONAL_RE.test(sp.id)) return false;
  if (isLegendaryOrMythicalSpecies(sp)) return false;
  return true;
}

/**
 * True iff species currently is a Gen 1 Kanto non-legendary OR can evolve forward into one
 * (e.g., Pichu -> Pikachu, Munchlax -> Snorlax, Cleffa -> Clefairy).
 */
export type DexFormCategory = 'base' | 'regional' | 'mega' | 'primal' | 'ultra' | 'gmax' | 'tera' | 'other';

export interface DexFormEntry {
  species: DexSpeciesSummary;
  category: DexFormCategory;
  categoryLabelZh: string;
  requiredItem?: string;
  requiredAbility?: string;
  requiredMove?: string;
}

const speciesFormsCache = new Map<string, DexFormEntry[]>();

function classifyDexForm(sp: Species, isBase: boolean): { category: DexFormCategory; labelZh: string } {
  if (isBase) return { category: 'base', labelZh: '基础形态' };
  const forme = sp.forme ?? '';
  if (isPrimalSpecies(sp)) return { category: 'primal', labelZh: '原始回归' };
  if (isMegaSpecies(sp)) return { category: 'mega', labelZh: '超级进化' };
  if (/^ultra$/i.test(forme)) return { category: 'ultra', labelZh: '究极爆发' };
  if (/^gmax/i.test(forme)) return { category: 'gmax', labelZh: '超极巨化' };
  if (/tera|stellar/i.test(forme)) return { category: 'tera', labelZh: '太晶形态' };
  if (/^alola/i.test(forme)) return { category: 'regional', labelZh: '阿罗拉' };
  if (/^galar/i.test(forme)) return { category: 'regional', labelZh: '伽勒尔' };
  if (/^hisui/i.test(forme)) return { category: 'regional', labelZh: '洗翠' };
  if (/^paldea/i.test(forme)) return { category: 'regional', labelZh: '帕底亚' };
  return { category: 'other', labelZh: '特殊形态' };
}

/**
 * Returns all meaningful non-cosmetic forms of a species (Base, Regional, Mega, Primal,
 * Ultra Burst, Gigantamax, Tera, and alternate battle forms) for Pokédex Forms inspection.
 */
export function getDexSpeciesForms(speciesId: string): DexFormEntry[] {
  const inputSp = Dex.species.get(speciesId);
  if (!inputSp.exists) return [];
  const baseSp = inputSp.baseSpecies && inputSp.baseSpecies !== inputSp.name
    ? Dex.species.get(inputSp.baseSpecies)
    : inputSp;
  const root = baseSp.exists ? baseSp : inputSp;

  const cached = speciesFormsCache.get(root.id);
  if (cached) return cached;

  const seen = new Set<string>();
  const out: DexFormEntry[] = [];
  const pushForm = (sp: Species, isBase: boolean) => {
    if (!sp.exists || seen.has(sp.id)) return;
    if (!isBase) {
      if (sp.isCosmeticForme) return;
      if (sp.isNonstandard && sp.isNonstandard !== 'Past' && sp.isNonstandard !== 'Gmax') return;
    }
    const summary = getDexSpeciesById(sp.id);
    if (!summary) return;
    seen.add(sp.id);
    const { category, labelZh } = classifyDexForm(sp, isBase);
    out.push({
      species: summary,
      category,
      categoryLabelZh: labelZh,
      requiredItem: sp.requiredItem || sp.requiredItems?.[0] || undefined,
      requiredAbility: sp.requiredAbility || undefined,
      requiredMove: sp.requiredMove || undefined,
    });
  };

  pushForm(root, true);
  if (Array.isArray(root.otherFormes)) {
    for (const formeName of root.otherFormes) {
      pushForm(Dex.species.get(formeName), false);
    }
  }
  if (!seen.has(inputSp.id)) {
    pushForm(inputSp, false);
  }

  const order: Record<DexFormCategory, number> = {
    base: 0,
    regional: 1,
    other: 2,
    mega: 3,
    primal: 4,
    ultra: 5,
    gmax: 6,
    tera: 7,
  };
  out.sort((a, b) => order[a.category] - order[b.category]);
  speciesFormsCache.set(root.id, out);
  return out;
}

export function canReachKantoOriginSpecies(speciesId: string): boolean {
  const visited = new Set<string>();
  const queue: string[] = [speciesId];
  while (queue.length > 0) {
    const id = queue.shift()!;
    const sp = Dex.species.get(id);
    if (!sp.exists || visited.has(sp.id)) continue;
    visited.add(sp.id);
    if (isKantoOriginSpecies(sp.id)) return true;
    for (const evoName of sp.evos ?? []) {
      const evo = Dex.species.get(evoName);
      if (evo.exists && !visited.has(evo.id)) {
        queue.push(evo.id);
      }
    }
  }
  return false;
}
