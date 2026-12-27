import { Dex, type Species } from '@pkmn/dex';
import { getSpeciesZh } from '@rogue/assets/client';
import { getPokedexVariantByKey } from '@rogue/assets/variants';
import {
  getEffectiveDexAbilities,
  getEffectiveDexTypes,
  getEffectiveSpeciesBst,
  isLegendaryOrMythicalSpecies,
} from './dexLookup.js';
export { isLegendaryOrMythicalSpecies };
import type { DynamicUniqueOffer, RogueMonInstance, UniqueLabSignalDefinition } from '@rogue/shared';
import { createRogueMon, isSimBattleSpecies, makeMoveSlot } from './monFactory.js';
import { buildUniqueMonFromOffer } from './uniqueGenerator.js';

export interface VariantSpeciesPools {
  variantKey: string;
  allRegular: Species[];
  allFinalRegular: Species[]; // Regular species with NO evolution inside this Pokédex variant
  earlyStage: Species[]; // Stage 0..1 (un-evolved / low BST)
  midStage: Species[]; // Stage 2..4 (mid-evos / moderate single-stage)
  lateStage: Species[]; // Stage 5..8 (fully evolved / strong)
  endgameStage: Species[]; // Stage 9..13 (high BST championship tier)
  wildDenPool: Species[]; // Rare / pseudo-legend / strong lines
  labAdoptionPool: Species[]; // Desirable base-stage starters / pseudo-legends / rares
  minorLegends: Species[]; // Sub-legendaries / Mythicals / Ultra Beasts (BST <= 600)
  majorLegends: Species[]; // Box / Restricted Legendaries (BST > 600)
}

const poolCache = new Map<string, VariantSpeciesPools>();
let allBattleSpeciesCache: Species[] | null = null;

export function hashEncounterSeed(seed: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function createEncounterRng(seed: string): () => number {
  let a = hashEncounterSeed(seed) || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Canonical species omitted from specific GBA regional lists that belong in their home generation
const SUPPLEMENTAL_VARIANT_SPECIES: Record<string, string[]> = {
  POKEDEX_VARIANT_SINNOH_PL: ['heatran', 'phione', 'arceus', 'wyrdeer', 'enamorus'],
  POKEDEX_VARIANT_KALOS: ['hoopa', 'volcanion'],
  POKEDEX_VARIANT_GALAR_FULLDLC: ['enamorus'],
  POKEDEX_VARIANT_PALDEA_FULLDLC: ['enamorus', 'ursalunabloodmoon'],
  POKEDEX_VARIANT_ROGUE_MODERN: ['heatran', 'arceus', 'hoopa', 'volcanion', 'enamorus'],
};

const BATTLE_DISTINCT_ALT_FORMES = new Set<string>([
  'rockruffdusk',
  'wormadamsandy',
  'wormadamtrash',
  'meowsticf',
  'indeedeef',
  'basculegionf',
  'oinkolognef',
  'basculinbluestriped',
  'basculinwhitestriped',
  'sinisteaantique',
  'poltchageistartisan',
  'ursalunabloodmoon',
]);

function hasLiveBattleEvos(sp: Species, allowedIds?: ReadonlySet<string>): boolean {
  return Boolean(
    sp.evos?.some((evoName) => {
      const evo = Dex.species.get(evoName);
      if (!evo.exists || !isSimBattleSpecies(evo.id)) return false;
      if (allowedIds && !allowedIds.has(evo.id)) return false;
      return true;
    })
  );
}

export function getAllBattleCompatibleSpecies(maxGen = 9): Species[] {
  if (!allBattleSpeciesCache) {
    allBattleSpeciesCache = Dex.species
      .all()
      .filter(
        (s) =>
          s.exists &&
          s.num > 0 &&
          (!s.isNonstandard || s.isNonstandard === 'Past') &&
          isSimBattleSpecies(s.id) &&
          !s.isCosmeticForme &&
          s.id !== 'shedinja'
      );
  }
  return maxGen >= 9 ? allBattleSpeciesCache : allBattleSpeciesCache.filter((s) => s.gen <= maxGen);
}

export function getVariantSpeciesPools(variantKey?: string): VariantSpeciesPools {
  const variant = getPokedexVariantByKey(variantKey);
  const cached = poolCache.get(variant.key);
  if (cached) return cached;

  const extraIds = SUPPLEMENTAL_VARIANT_SPECIES[variant.key] ?? [];
  const mergedIds = Array.from(new Set([...variant.speciesIds, ...extraIds]));
  const baseSpeciesList = mergedIds
    .map((id) => Dex.species.get(id))
    .filter((s) => s.exists && isSimBattleSpecies(s.id));

  // GBA RoguePokedex_IsSpeciesEnabled dynamic regional & battle-distinct alt-form expansion
  const effectiveGen = Math.min(9, Math.max(variant.genLimit || 9, variant.key === 'POKEDEX_VARIANT_SINNOH_PL' ? 8 : 0));
  const includedIds = new Set(baseSpeciesList.map((s) => s.id));
  const baseNames = new Set(baseSpeciesList.map((s) => s.baseSpecies.toLowerCase().replace(/[^a-z0-9]/g, '')));
  const expandedSpecies: Species[] = [...baseSpeciesList];

  for (const sp of getAllBattleCompatibleSpecies(9)) {
    if (includedIds.has(sp.id) || !sp.forme) continue;
    const baseKey = sp.baseSpecies.toLowerCase().replace(/[^a-z0-9]/g, '');
    const isAlola = sp.forme === 'Alola' && sp.baseSpecies !== 'Pikachu';
    const isGalar = sp.forme === 'Galar';
    const isHisui = sp.forme === 'Hisui';
    const isPaldea = sp.forme.startsWith('Paldea');

    const allowRegional =
      (isAlola && variant.genLimit >= 7 && (variant.regionKey === 'ALOLA' || variant.regionKey === 'ROGUE' || baseNames.has(baseKey))) ||
      (isGalar && variant.genLimit >= 8 && (variant.regionKey === 'GALAR' || variant.regionKey === 'ROGUE' || baseNames.has(baseKey))) ||
      (isHisui && effectiveGen >= 8 && (variant.regionKey === 'SINNOH' || variant.regionKey === 'PALDEA' || variant.regionKey === 'ROGUE' || baseNames.has(baseKey))) ||
      (isPaldea && variant.genLimit >= 9 && (variant.regionKey === 'PALDEA' || variant.regionKey === 'ROGUE' || baseNames.has(baseKey)));

    const allowAlt =
      BATTLE_DISTINCT_ALT_FORMES.has(sp.id) &&
      sp.gen <= variant.genLimit &&
      (baseNames.has(baseKey) || (sp.id === 'ursalunabloodmoon' && variant.regionKey === 'PALDEA'));

    if (allowRegional || allowAlt) {
      includedIds.add(sp.id);
      expandedSpecies.push(sp);
    }
  }

  const sourceList =
    expandedSpecies.length >= 20 ? expandedSpecies : getAllBattleCompatibleSpecies(Math.min(9, variant.genLimit));

  const allRegular: Species[] = [];
  const minorLegends: Species[] = [];
  const majorLegends: Species[] = [];

  for (const sp of sourceList) {
    if (isLegendaryOrMythicalSpecies(sp)) {
      // Keep pre-evo Cosmog/Cosmoem out of Stage 9-11 Box Legendary majorLegends!
      if (sp.id === 'cosmog' || sp.id === 'cosmoem') {
        minorLegends.push(sp);
      } else if (sp.bst > 600 || sp.tags?.includes('Restricted Legendary')) {
        majorLegends.push(sp);
      } else {
        minorLegends.push(sp);
      }
    } else {
      allRegular.push(sp);
    }
  }

  // Fallback legends from gen-appropriate National Dex ONLY for whichever pool is empty, with strict deduplication
  if (minorLegends.length === 0 || majorLegends.length === 0) {
    const needMinor = minorLegends.length === 0;
    const needMajor = majorLegends.length === 0;
    const seenLegendIds = new Set<string>([...minorLegends, ...majorLegends].map((s) => s.id));
    for (const sp of getAllBattleCompatibleSpecies(Math.min(9, variant.genLimit))) {
      if (!isLegendaryOrMythicalSpecies(sp) || sp.id === 'cosmog' || sp.id === 'cosmoem') continue;
      if (seenLegendIds.has(sp.id)) continue;
      if (sp.bst > 600 || sp.tags?.includes('Restricted Legendary')) {
        if (needMajor && majorLegends.length < 12) {
          seenLegendIds.add(sp.id);
          majorLegends.push(sp);
        }
      } else if (needMinor && minorLegends.length < 16) {
        seenLegendIds.add(sp.id);
        minorLegends.push(sp);
      }
    }
  }

  // Check evolution presence strictly within THIS Pokédex variant so Gen-locked final forms
  // (e.g. Gen 1 Rhydon, Onix, Scyther, Electabuzz, Magmar) are NEVER misclassified as unevolved!
  const regularIdSet = new Set(allRegular.map((s) => s.id));
  const hasVariantEvo = (s: Species) => hasLiveBattleEvos(s, regularIdSet);
  const allFinalRegular = allRegular.filter((s) => !hasVariantEvo(s));

  const earlyStage = allRegular.filter(
    (s) => (!s.prevo && hasVariantEvo(s) && s.bst <= 385) || (!s.prevo && !hasVariantEvo(s) && s.bst <= 415)
  );

  // Include high-BST base-stage evolvables (Scyther 500, Duraludon 535, Girafarig 455, Stantler 465)
  // so they NEVER fall through the cracks of all 4 stage pools!
  const midStage = allRegular.filter(
    (s) =>
      (Boolean(s.prevo) && hasVariantEvo(s)) ||
      (!hasVariantEvo(s) && s.bst >= 380 && s.bst <= 495) ||
      (!s.prevo && s.bst >= 330 && s.bst <= 540)
  );

  const lateStage = allRegular.filter(
    (s) =>
      (!hasVariantEvo(s) && s.bst >= 445) ||
      (Boolean(s.prevo) && s.bst >= 420) ||
      (!s.prevo && hasVariantEvo(s) && s.bst >= 450)
  );

  const endgameStage = allRegular.filter((s) => !hasVariantEvo(s) && s.bst >= 485);

  const wildDenPool = allRegular.filter((s) => s.bst >= 450 || (!s.prevo && hasVariantEvo(s) && s.bst >= 300));

  const labAdoptionPool = allRegular.filter(
    (s) =>
      !s.prevo &&
      hasVariantEvo(s) &&
      s.bst >= 280 &&
      s.bst <= 380 &&
      !s.types.every((t) => t === 'Normal' || t === 'Bug')
  );

  const built: VariantSpeciesPools = {
    variantKey: variant.key,
    allRegular,
    allFinalRegular,
    earlyStage: earlyStage.length > 0 ? earlyStage : allRegular,
    midStage: midStage.length > 0 ? midStage : allRegular,
    lateStage: lateStage.length > 0 ? lateStage : allRegular,
    endgameStage: endgameStage.length > 0 ? endgameStage : lateStage.length > 0 ? lateStage : allRegular,
    wildDenPool: wildDenPool.length > 0 ? wildDenPool : allRegular,
    labAdoptionPool: labAdoptionPool.length >= 2 ? labAdoptionPool : earlyStage.length >= 2 ? earlyStage : allRegular,
    minorLegends,
    majorLegends: majorLegends.length > 0 ? majorLegends : minorLegends,
  };

  poolCache.set(variant.key, built);
  return built;
}

export function getStageRegularPool(pools: VariantSpeciesPools, stage: number, subType?: string): Species[] {
  const effectiveStage = stage + (subType === 'TOUGH' ? 1 : subType === 'CALM' ? -1 : 0);
  if (effectiveStage <= 1) return pools.earlyStage;
  if (effectiveStage <= 4) return pools.midStage;
  if (effectiveStage <= 8) return pools.lateStage;
  return pools.endgameStage;
}

function pickFrom<T>(arr: T[], rng: () => number): T {
  return arr[Math.floor(rng() * arr.length)];
}

export interface WildEncounterParams {
  seed: string;
  pokedexVariant?: string;
  stage: number;
  levelCap: number;
  softLevelCap?: number;
  diffBonus: number;
  roomType: string;
  subType?: string;
  routeTypeHint?: string;
  routeTypeHints?: string[]; // Authentic GBA wildTypeTable[3] & multi-Pokéblock Honey Tree union
  forcedSpeciesId?: string; // Pre-assigned deduplicated Legendary or persistent Roamer
  doubles: boolean;
  shinyCharm: boolean;
  shinyResearch?: boolean;
  cardShinyMult?: number;
  wildChain?: { speciesId: string; count: number } | null;
  wildIvFloorBonus?: number;
  wildIvCharmDelta?: number; // GBA Strength Charm (+20/stack) vs Strength Curse (-20/stack)
  honeyPaidBait?: boolean; // Paid single-tree Honey Tree bait: 3x 31 IV + guaranteed held item
  uniqueSignals?: UniqueLabSignalDefinition[];
  uniqueOffers?: DynamicUniqueOffer[];
  uniqueRollChance?: number;
  /** Seasonal Event tracked Unique offer (uses completely isolated sub-seed so Lab & main seed RNG are never perturbed). */
  seasonalUniqueOffer?: DynamicUniqueOffer | null;
  seasonalUniqueRollChance?: number;
  patchMode?: boolean;
}

/**
 * Pre-generates a deduplicated list of Legendary species for a run plus 1 distinct Roamer
 * (mirrors legendarySpecies[] & wildEncounters.roamer in include/rogue.h:214, 250).
 */
export function createRunLegendaryPlan(seed: string, pokedexVariant?: string): {
  legendarySpeciesIds: string[];
  roamerSpeciesId: string;
} {
  const rng = createEncounterRng(`${seed}-legend-plan`);
  const pools = getVariantSpeciesPools(pokedexVariant);
  const minor = [...pools.minorLegends];
  const major = [...pools.majorLegends];
  const combined = [...minor, ...major];
  const picked: string[] = [];
  const used = new Set<string>();

  // Interleave minor & major legends so a 3-legendary schedule guarantees at least 1 Box Legendary on late stages
  for (const src of [minor, minor, major, minor, major, major]) {
    const avail = src.filter((s) => !used.has(s.id));
    if (avail.length > 0) {
      const sp = pickFrom(avail, rng);
      used.add(sp.id);
      picked.push(sp.id);
    }
  }
  while (picked.length < 6) {
    const avail = combined.filter((s) => !used.has(s.id));
    if (avail.length === 0) break;
    const sp = pickFrom(avail, rng);
    used.add(sp.id);
    picked.push(sp.id);
  }

  const roamerPool = minor.filter((s) => !used.has(s.id));
  const roamerSp = roamerPool.length > 0 ? pickFrom(roamerPool, rng) : (minor[0] ?? combined[0]);
  return {
    legendarySpeciesIds: picked,
    roamerSpeciesId: roamerSp?.id ?? 'latios',
  };
}

const COMPANION_ECOLOGY_TYPES: Record<string, string[]> = {
  Grass: ['Bug', 'Poison'],
  Water: ['Ice', 'Flying'],
  Fire: ['Rock', 'Ground'],
  Electric: ['Steel', 'Flying'],
  Rock: ['Ground', 'Steel'],
  Ground: ['Rock', 'Fire'],
  Ice: ['Water', 'Psychic'],
  Bug: ['Grass', 'Flying'],
  Ghost: ['Dark', 'Psychic'],
  Dark: ['Ghost', 'Poison'],
  Psychic: ['Fairy', 'Ghost'],
  Fairy: ['Grass', 'Psychic'],
  Dragon: ['Flying', 'Fire'],
  Fighting: ['Rock', 'Normal'],
  Poison: ['Dark', 'Bug'],
  Flying: ['Normal', 'Grass'],
  Steel: ['Rock', 'Electric'],
  Normal: ['Flying', 'Grass'],
};

/**
 * Expands a route's primary ecological type into a GBA-authentic 3-type wildTypeTable[3]
 * (mirrors struct RogueRouteEncounter::wildTypeTable[3] in include/rogue.h:332).
 */
export function expandRouteEcologyTypes(primaryType?: string): string[] {
  if (!primaryType) return [];
  const companions = COMPANION_ECOLOGY_TYPES[primaryType] ?? [];
  return [primaryType, ...companions].slice(0, 3);
}

const WILD_SPECIES_HELD_ITEMS: Record<string, string> = {
  pikachu: 'Light Ball',
  cubone: 'Thick Club',
  marowak: 'Thick Club',
  marowakalola: 'Thick Club',
  farfetchd: 'Leek',
  farfetchdgalar: 'Leek',
  sirfetchd: 'Leek',
  clamperl: 'Deep Sea Tooth',
  chansey: 'Eviolite',
  snorlax: 'Leftovers',
  munchlax: 'Leftovers',
  sneasel: 'Razor Claw',
  gligar: 'Razor Fang',
  magnemite: 'Metal Coat',
  magneton: 'Metal Coat',
  scyther: 'Metal Coat',
  onix: 'Metal Coat',
  horsea: 'Dragon Scale',
  seadra: 'Dragon Scale',
  slowpoke: "King's Rock",
  poliwhirl: "King's Rock",
  shellder: 'Quick Claw',
  meowth: 'Quick Claw',
  sandshrew: 'Quick Claw',
};

const WILD_TYPE_HELD_DROPS: Record<string, string> = {
  Fire: 'Charcoal',
  Water: 'Mystic Water',
  Grass: 'Miracle Seed',
  Electric: 'Magnet',
  Ice: 'Never-Melt Ice',
  Fighting: 'Black Belt',
  Poison: 'Black Sludge',
  Ground: 'Soft Sand',
  Flying: 'Sharp Beak',
  Psychic: 'Twisted Spoon',
  Bug: 'Silver Powder',
  Rock: 'Hard Stone',
  Ghost: 'Spell Tag',
  Dragon: 'Dragon Fang',
  Dark: 'Black Glasses',
  Steel: 'Metal Coat',
  Fairy: 'Fairy Feather',
  Normal: 'Sitrus Berry',
};

function rollWildHeldItem(sp: Species, rng: () => number, roomType: string): string | undefined {
  // Authentic GBA Rogue_ModifyWildMonHeldItem (rogue_controller.c:7523-7543):
  // Stripped in Legendary, Wild Den, Catching Contest
  if (roomType === 'LEGENDARY' || roomType === 'WILD_DEN' || roomType === 'CATCHING_CONTEST') {
    return undefined;
  }
  const speciesItem = WILD_SPECIES_HELD_ITEMS[sp.id];
  if (speciesItem && rng() < 0.2) return speciesItem;
  const r = rng();
  if (r < 0.06) return 'Sitrus Berry';
  if (r < 0.1) return 'Lum Berry';
  if (r < 0.15) return WILD_TYPE_HELD_DROPS[sp.types[0]] ?? 'Sitrus Berry';
  return undefined;
}

export function rollWildHeldItemForSpecies(
  speciesId: string,
  rng: () => number,
  roomType: string
): string | undefined {
  const sp = Dex.species.get(speciesId);
  if (!sp.exists) return undefined;
  return rollWildHeldItem(sp, rng, roomType);
}

export function applyWildIvCharmDelta(mon: RogueMonInstance, delta: number): void {
  if (!delta) return;
  const clamp = (v: number) => Math.max(0, Math.min(31, v + delta));
  mon.ivs = {
    hp: clamp(mon.ivs.hp),
    atk: clamp(mon.ivs.atk),
    def: clamp(mon.ivs.def),
    spa: clamp(mon.ivs.spa),
    spd: clamp(mon.ivs.spd),
    spe: clamp(mon.ivs.spe),
  };
}

export function generateWildEncounter(params: WildEncounterParams): {
  enemyName: string;
  enemyTeam: RogueMonInstance[];
  triggeredUniqueSignalId?: string;
  triggeredSeasonalUniqueId?: string;
} {
  const rng = createEncounterRng(params.seed);
  const pools = getVariantSpeciesPools(params.pokedexVariant);
  const researchMult = (params.shinyResearch ? 2 : 1) * (params.cardShinyMult ?? 1);

  if (params.roomType === 'LEGENDARY') {
    const forcedDex = params.forcedSpeciesId ? Dex.species.get(params.forcedSpeciesId) : null;
    const useMajor = params.stage >= 7 || (params.stage >= 4 && rng() < 0.35);
    const legendPool = useMajor && pools.majorLegends.length > 0 ? pools.majorLegends : pools.minorLegends;
    const chosen = forcedDex && forcedDex.exists ? forcedDex : pickFrom(legendPool, rng);
    // Balanced Web-Fast Shiny Tier: Static Legendary 1.5% base (3.0% with Lab Shiny Research)
    const shiny = rng() < Math.min(0.25, 0.015 * researchMult);
    const mon = createRogueMon({
      speciesId: chosen.id,
      level: Math.min(100, Math.max(12, params.levelCap + params.diffBonus)),
      shiny,
      minIv: 20,
      perfectIvCount: 3,
      patchMode: Boolean(params.patchMode),
      rng,
    });
    return {
      enemyName: `传说宝可梦 · ${getSpeciesZh(chosen.id, chosen.name)}`,
      enemyTeam: [mon],
    };
  }

  const isWildDen = params.roomType === 'WILD_DEN';
  const isHoneyTree = params.roomType === 'HONEY_TREE';
  const isContest = params.roomType === 'CATCHING_CONTEST';
  const effectiveCap = params.softLevelCap ?? params.levelCap;
  const subOffset = params.subType === 'TOUGH' ? -1 : params.subType === 'CALM' ? -4 : -2;
  const baseLevel = Math.min(
    params.levelCap,
    Math.max(5, effectiveCap + subOffset + params.diffBonus + (isWildDen ? 2 : 0))
  );
  // Balanced Web-Fast Shiny Tier (Unified across 1st discovery & repeat encounters):
  // - Wild Route: 1.0% base -> 2.0% w/ Research (chain cap 1/16)
  // - Catching Contest: 1.2% base -> 2.4% w/ Research
  // - Wild Den / Honey Tree: 1.5% base -> 3.0% w/ Research
  const baseShinyChance =
    isWildDen || isHoneyTree
      ? 0.015
      : isContest
        ? 0.012
        : 0.01;
  const shinyChance = Math.min(0.25, baseShinyChance * researchMult);

  let candidatePool =
    isWildDen
      ? getStageRegularPool(pools, Math.min(13, params.stage + 1), 'AVERAGE')
      : isHoneyTree || isContest
        ? getStageRegularPool(pools, Math.min(13, params.stage), 'TOUGH')
        : getStageRegularPool(pools, params.stage, params.subType);

  const activeTypeHints =
    params.routeTypeHints && params.routeTypeHints.length > 0
      ? params.routeTypeHints
      : params.routeTypeHint
        ? [params.routeTypeHint]
        : [];
  if (activeTypeHints.length > 0 && (isHoneyTree || isContest || rng() < 0.85)) {
    const hintSet = new Set(activeTypeHints);
    if (isHoneyTree && activeTypeHints.length >= 2) {
      // Multi-type Honey Tree bait: prioritize dual-type intersection first (AND), then union (OR)
      const dualPool = resolveHoneyTreeDualPool(pools, params.stage, activeTypeHints);
      if (dualPool.length > 0) {
        candidatePool = dualPool;
      } else {
        const unionStage = candidatePool.filter((s) => s.types.some((t) => hintSet.has(t)));
        if (unionStage.length > 0) {
          candidatePool = unionStage;
        } else {
          const unionAny = pools.allRegular.filter((s) => s.types.some((t) => hintSet.has(t)));
          if (unionAny.length > 0) candidatePool = unionAny;
        }
      }
    } else {
      const typedStagePool = candidatePool.filter((s) => s.types.some((t) => hintSet.has(t)));
      if (typedStagePool.length > 0) {
        candidatePool = typedStagePool;
      } else {
        const typedAnyPool = pools.allRegular.filter((s) => s.types.some((t) => hintSet.has(t)));
        if (typedAnyPool.length > 0) candidatePool = typedAnyPool;
      }
    }
  }

  const ivBonus = Math.max(0, Math.min(12, params.wildIvFloorBonus ?? 0));
  const paidHoney = Boolean(isHoneyTree && params.honeyPaidBait);
  const activeOffers = params.uniqueOffers ?? [];
  const activeSignals = params.uniqueSignals ?? [];
  // Isolated sub-seed RNG so toggling/locking Unique Lab offers NEVER perturbs the main encounter RNG stream!
  // On Honey Tree with dual-type paid bait, require dual-type AND intersection whenever dual matches exist!
  const requireDualExact =
    isHoneyTree &&
    activeTypeHints.length >= 2 &&
    countHoneyTreeMatchingSpecies(params.pokedexVariant, params.stage, activeTypeHints).exactDualCount > 0;
  const matchesHoneyTypes = (speciesTypes: readonly string[]): boolean =>
    requireDualExact
      ? activeTypeHints.every((t) => speciesTypes.includes(t))
      : speciesTypes.some((t) => activeTypeHints.includes(t));

  const eligibleOffers =
    isHoneyTree && activeTypeHints.length > 0
      ? activeOffers.filter((offer) => {
          const sp = Dex.species.get(offer.speciesId);
          return sp.exists && matchesHoneyTypes(sp.types);
        })
      : activeOffers;

  if (
    !params.forcedSpeciesId &&
    eligibleOffers.length > 0 &&
    (params.roomType === 'ROUTE' || isWildDen || isHoneyTree)
  ) {
    const uniqueRng = createEncounterRng(`${params.seed}-unique`);
    const rollChance = params.uniqueRollChance ?? (isWildDen ? 0.45 : 0.35);
    if (uniqueRng() < rollChance) {
      const offer = pickFrom(eligibleOffers, uniqueRng);
      const sp = Dex.species.get(offer.speciesId);
      if (sp.exists) {
        const baseUniqueMinIv = isWildDen ? 20 : paidHoney ? 18 : 16;
        const uniqueMinIv = offer.rarity === 'EXOTIC' ? Math.max(20, baseUniqueMinIv) : baseUniqueMinIv;
        const uniqueMon = buildUniqueMonFromOffer(offer, {
          level: Math.min(100, baseLevel),
          shiny: Boolean(offer.isShiny) || uniqueRng() < shinyChance,
          minIv: Math.min(31, uniqueMinIv + ivBonus),
          rng: uniqueRng,
          patchMode: Boolean(params.patchMode),
        });
        if (paidHoney && !uniqueMon.item) {
          uniqueMon.item =
            rollWildHeldItem(sp, uniqueRng, params.roomType) ??
            WILD_TYPE_HELD_DROPS[sp.types[0]] ??
            'Sitrus Berry';
        }
        if (params.wildIvCharmDelta) applyWildIvCharmDelta(uniqueMon, params.wildIvCharmDelta);
        const label = offer.titleZh || getSpeciesZh(sp.id, sp.name);
        return {
          enemyName: `独特奇遇 · ${label}`,
          enemyTeam: [uniqueMon],
          triggeredUniqueSignalId: offer.id,
        };
      }
    }
  }

  // Isolated seasonal event encounter check (`${seed}-seasonal-unique`):
  // Runs strictly AFTER regular Lab offers so it NEVER steals Lab slots or perturbs main seed RNG.
  const seasonalOffer = params.seasonalUniqueOffer ?? null;
  if (
    !params.forcedSpeciesId &&
    seasonalOffer &&
    (params.roomType === 'ROUTE' || isWildDen || isHoneyTree)
  ) {
    const seasonalDex = Dex.species.get(seasonalOffer.speciesId);
    const matchesHoney =
      !isHoneyTree ||
      activeTypeHints.length === 0 ||
      (seasonalDex.exists && matchesHoneyTypes(seasonalDex.types));
    if (seasonalDex.exists && matchesHoney) {
      const seasonalRng = createEncounterRng(`${params.seed}-seasonal-unique`);
      const seasonalRollChance = params.seasonalUniqueRollChance ?? (isWildDen ? 0.5 : 0.4);
      if (seasonalRng() < seasonalRollChance) {
        const baseUniqueMinIv = isWildDen ? 20 : paidHoney ? 18 : 16;
        const uniqueMinIv = Math.max(20, baseUniqueMinIv);
        const uniqueMon = buildUniqueMonFromOffer(seasonalOffer, {
          level: Math.min(100, baseLevel),
          shiny: Boolean(seasonalOffer.isShiny) || seasonalRng() < shinyChance,
          minIv: Math.min(31, uniqueMinIv + ivBonus),
          rng: seasonalRng,
          patchMode: Boolean(params.patchMode),
        });
        if (paidHoney && !uniqueMon.item) {
          uniqueMon.item =
            rollWildHeldItem(seasonalDex, seasonalRng, params.roomType) ??
            WILD_TYPE_HELD_DROPS[seasonalDex.types[0]] ??
            'Sitrus Berry';
        }
        if (params.wildIvCharmDelta) applyWildIvCharmDelta(uniqueMon, params.wildIvCharmDelta);
        const label = seasonalOffer.titleZh || getSpeciesZh(seasonalDex.id, seasonalDex.name);
        return {
          enemyName: `圣诞奇遇 · ${label}`,
          enemyTeam: [uniqueMon],
          triggeredSeasonalUniqueId: seasonalOffer.id,
        };
      }
    }
  }

  const eligibleSignals =
    isHoneyTree && activeTypeHints.length > 0
      ? activeSignals.filter((sig) => {
          const sp = Dex.species.get(sig.speciesId);
          return sp.exists && matchesHoneyTypes(sp.types);
        })
      : activeSignals;
  if (
    !params.forcedSpeciesId &&
    eligibleSignals.length > 0 &&
    (params.roomType === 'ROUTE' || isWildDen || isHoneyTree)
  ) {
    const uniqueRng = createEncounterRng(`${params.seed}-unique-legacy`);
    const rollChance = params.uniqueRollChance ?? (isWildDen ? 0.25 : 0.2);
    if (uniqueRng() < rollChance) {
      const sig = pickFrom(eligibleSignals, uniqueRng);
      const sp = Dex.species.get(sig.speciesId);
      if (sp.exists) {
        const allExoticMoves = [sig.signatureMoveId, ...(sig.extraMoveIds ?? [])];
        const uniqueMinIv = isWildDen ? 20 : paidHoney ? 18 : 14;
        const uniqueMon = buildUniqueMonFromOffer(
          {
            id: sig.id,
            speciesId: sp.id,
            dexNum: sp.num,
            name: sp.name,
            rarity: 'EXOTIC',
            exoticTemplateId: sig.id,
            titleZh: sig.traitZh,
            exoticAbility: sig.ability,
            exoticMoveIds: allExoticMoves,
            nature: sig.nature,
            runsRemaining: 1,
            lockCost: 0,
            locked: true,
          },
          {
            level: Math.min(100, baseLevel),
            shiny: uniqueRng() < shinyChance,
            minIv: Math.min(31, uniqueMinIv + ivBonus),
            rng: uniqueRng,
            patchMode: Boolean(params.patchMode),
          }
        );
        if (paidHoney && !uniqueMon.item) {
          uniqueMon.item =
            rollWildHeldItem(sp, uniqueRng, params.roomType) ??
            WILD_TYPE_HELD_DROPS[sp.types[0]] ??
            'Sitrus Berry';
        }
        if (params.wildIvCharmDelta) applyWildIvCharmDelta(uniqueMon, params.wildIvCharmDelta);
        return {
          enemyName: `异域奇遇 · ${sig.nameZh}`,
          enemyTeam: [uniqueMon],
          triggeredUniqueSignalId: sig.id,
        };
      }
    }
  }

  const forcedRegular = params.forcedSpeciesId ? Dex.species.get(params.forcedSpeciesId) : null;
  const primarySp = forcedRegular && forcedRegular.exists ? forcedRegular : pickFrom(candidatePool, rng);
  const baseMinIv = isWildDen || paidHoney ? 18 : isHoneyTree || isContest ? 15 : 8;
  const wildItemRng = createEncounterRng(`${params.seed}-wild-item`);
  const rolledItem = rollWildHeldItem(primarySp, wildItemRng, params.roomType);
  const guaranteedItem =
    rolledItem ?? (paidHoney ? WILD_TYPE_HELD_DROPS[primarySp.types[0]] ?? 'Sitrus Berry' : undefined);
  const computeSpeciesShinyChance = (speciesId: string): number => {
    if (params.wildChain && params.wildChain.speciesId === speciesId && params.wildChain.count > 0) {
      const hasBoost = Boolean(params.shinyResearch);
      const baseOdds = hasBoost ? 50 : 100;
      const targetOdds = 16;
      let chainOdds = baseOdds;
      if (params.wildChain.count > 4) {
        const range = (hasBoost ? 24 : 48) - 4;
        const t = Math.min(params.wildChain.count - 4, range);
        chainOdds = Math.max(targetOdds, Math.floor((targetOdds * t + baseOdds * (range - t)) / range));
      }
      return Math.min(0.25, Math.max(shinyChance, (1 / Math.max(1, chainOdds)) * (params.cardShinyMult ?? 1)));
    }
    return shinyChance;
  };
  const primaryMon = createRogueMon({
    speciesId: primarySp.id,
    level: Math.min(100, baseLevel),
    shiny: rng() < computeSpeciesShinyChance(primarySp.id),
    minIv: Math.min(31, baseMinIv + ivBonus),
    perfectIvCount: isWildDen || paidHoney ? 3 : isHoneyTree || isContest ? 2 : 0,
    item: guaranteedItem,
    patchMode: Boolean(params.patchMode),
    rng,
  });
  if (params.wildIvCharmDelta) applyWildIvCharmDelta(primaryMon, params.wildIvCharmDelta);
  const enemyTeam: RogueMonInstance[] = [primaryMon];

  if (params.doubles && !isContest) {
    const secondSp = pickFrom(candidatePool, rng);
    const secondMon = createRogueMon({
      speciesId: secondSp.id,
      level: Math.min(100, baseLevel),
      shiny: rng() < computeSpeciesShinyChance(secondSp.id),
      minIv: Math.min(31, baseMinIv + ivBonus),
      perfectIvCount: isWildDen || paidHoney ? 3 : isHoneyTree || isContest ? 2 : 0,
      item: rollWildHeldItem(secondSp, wildItemRng, params.roomType),
      patchMode: Boolean(params.patchMode),
      rng,
    });
    if (params.wildIvCharmDelta) applyWildIvCharmDelta(secondMon, params.wildIvCharmDelta);
    enemyTeam.push(secondMon);
  }

  const enemyName = isWildDen
    ? `稀有巢穴 · ${getSpeciesZh(primarySp.id, primarySp.name)}`
    : isHoneyTree
      ? `甜蜜树奇遇 · ${getSpeciesZh(primarySp.id, primarySp.name)}`
      : isContest
        ? `捕捉大赛 · ${getSpeciesZh(primarySp.id, primarySp.name)}`
        : params.doubles
          ? '双打野生群'
          : `野生 ${getSpeciesZh(primarySp.id, primarySp.name)}`;

  return { enemyName, enemyTeam };
}

function resolveHoneyTreeDualPool(
  pools: VariantSpeciesPools,
  stage: number,
  cleanTypes: string[]
): Species[] {
  const dualAll = pools.allRegular.filter((s) =>
    cleanTypes.every((t) => (s.types as readonly string[]).includes(t))
  );
  if (dualAll.length === 0) return [];
  const stagePool = getStageRegularPool(pools, Math.min(13, stage), 'TOUGH');
  const dualStage = stagePool.filter((s) =>
    cleanTypes.every((t) => (s.types as readonly string[]).includes(t))
  );
  // In mid/late/endgame stages, merge in all variant-final forms matching the dual type
  // (e.g. Gen 1 Onix 385 alongside Golem 495 & Rhydon 485) so low-BST final evolutions stay reachable!
  if (stage >= 4) {
    const seen = new Set(dualStage.map((s) => s.id));
    const merged = [...dualStage];
    for (const fin of pools.allFinalRegular) {
      if (!seen.has(fin.id) && cleanTypes.every((t) => (fin.types as readonly string[]).includes(t))) {
        seen.add(fin.id);
        merged.push(fin);
      }
    }
    if (merged.length >= 2) return merged;
    if (dualAll.length >= 2) return dualAll;
    return merged.length > 0 ? merged : dualAll;
  }
  if (dualStage.length >= 2) return dualStage;
  return dualAll.length >= 2 ? dualAll : dualStage.length > 0 ? dualStage : dualAll;
}

export function countHoneyTreeMatchingSpecies(
  pokedexVariant: string | undefined,
  stage: number,
  types: string[]
): { exactDualCount: number; unionCount: number } {
  const cleanTypes = Array.from(new Set(types.filter(Boolean))).slice(0, 2);
  if (cleanTypes.length === 0) return { exactDualCount: 0, unionCount: 0 };
  const pools = getVariantSpeciesPools(pokedexVariant);
  const stagePool = getStageRegularPool(pools, Math.min(13, stage), 'TOUGH');
  const hintSet = new Set(cleanTypes);
  const unionStage = stagePool.filter((s) => s.types.some((t) => hintSet.has(t)));
  const unionAll =
    unionStage.length > 0 ? unionStage : pools.allRegular.filter((s) => s.types.some((t) => hintSet.has(t)));
  if (cleanTypes.length === 1) {
    return { exactDualCount: unionAll.length, unionCount: unionAll.length };
  }
  const dualPool = resolveHoneyTreeDualPool(pools, stage, cleanTypes);
  return {
    exactDualCount: dualPool.length,
    unionCount: unionAll.length,
  };
}

export function pickLabAdoptionPair(
  seed: string,
  pokedexVariant?: string,
  excludeSpeciesIds: string[] = []
): [Species, Species] {
  const rng = createEncounterRng(`${seed}-lab`);
  const pools = getVariantSpeciesPools(pokedexVariant);
  const excludeSet = new Set(excludeSpeciesIds.map((id) => id.toLowerCase()));
  const excludeBases = new Set(
    excludeSpeciesIds
      .map((id) => Dex.species.get(id))
      .filter((s) => s.exists)
      .map((s) => s.baseSpecies)
  );
  const filteredPool = pools.labAdoptionPool.filter(
    (s) => !excludeSet.has(s.id) && !excludeBases.has(s.baseSpecies)
  );
  const primaryPool = filteredPool.length >= 2 ? filteredPool : pools.labAdoptionPool;
  const first = pickFrom(primaryPool, rng);
  const remainingDistinctBase = primaryPool.filter(
    (s) => s.id !== first.id && s.baseSpecies !== first.baseSpecies
  );
  const remaining =
    remainingDistinctBase.length > 0
      ? remainingDistinctBase
      : primaryPool.filter((s) => s.id !== first.id);
  const second = remaining.length > 0 ? pickFrom(remaining, rng) : first;
  return [first, second];
}

// Authentic 15 type triangles from pokeemerald-rogue src/rogue_controller.c:2920-2947
export const STARTER_TYPE_TRIANGLES: ReadonlyArray<[string, string, string]> = [
  ['Water', 'Grass', 'Fire'],
  ['Bug', 'Rock', 'Grass'],
  ['Fairy', 'Steel', 'Fighting'],
  ['Rock', 'Grass', 'Fire'],
  ['Dark', 'Fighting', 'Psychic'],
  ['Psychic', 'Bug', 'Poison'],
  ['Ice', 'Fighting', 'Flying'],
  ['Electric', 'Ground', 'Water'],
  ['Grass', 'Ice', 'Rock'],
  ['Poison', 'Ground', 'Grass'],
  ['Fire', 'Ground', 'Ice'],
  ['Rock', 'Fighting', 'Psychic'],
  ['Fighting', 'Flying', 'Rock'],
  ['Ground', 'Ice', 'Steel'],
  ['Flying', 'Rock', 'Grass'],
  ['Steel', 'Fire', 'Rock'],
];

export interface StarterBlindBoxOption {
  speciesId: string;
  dexNum: number;
  name: string;
  zhName: string;
  types: string[];
  bst: number;
  ability: string;
  shiny: boolean;
  triangleType: string;
}

export interface StarterTriangleResult {
  triangleTypes: [string, string, string];
  starters: StarterBlindBoxOption[];
}

export function generateStarterTriangle(
  pokedexVariant?: string,
  seed?: string,
  shinyResearch?: boolean,
  patchMode = false
): StarterTriangleResult {
  const rng = seed ? createEncounterRng(seed) : Math.random;
  const starterShinyRate = shinyResearch ? 0.03 : 0.015;
  const pools = getVariantSpeciesPools(pokedexVariant);
  // Base-stage, non-legendary, must have at least one battle-valid evolution (exclude Ditto/Unown)
  const baseEvolvable = pools.allRegular.filter(
    (s) => !s.prevo && hasLiveBattleEvos(s) && !isLegendaryOrMythicalSpecies(s) && s.id !== 'ditto' && s.id !== 'unown'
  );
  const fallbackPool = baseEvolvable.length >= 9 ? baseEvolvable : pools.allRegular;

  const startOffset = Math.floor(rng() * STARTER_TYPE_TRIANGLES.length);
  for (let step = 0; step < STARTER_TYPE_TRIANGLES.length; step++) {
    const tri = STARTER_TYPE_TRIANGLES[(startOffset + step) % STARTER_TYPE_TRIANGLES.length];
    const picked: StarterBlindBoxOption[] = [];
    const usedIds = new Set<string>();
    let valid = true;

    for (let i = 0; i < 3; i++) {
      const targetType = tri[i];
      const otherTypes = tri.filter((_, idx) => idx !== i);
      const matches = fallbackPool.filter((s) => {
        if (usedIds.has(s.id)) return false;
        const effTypes = getEffectiveDexTypes(s.id, patchMode);
        return effTypes.some((t) => t === targetType) && !effTypes.some((t) => otherTypes.includes(t));
      });
      if (matches.length === 0) {
        valid = false;
        break;
      }
      const sp = pickFrom(matches, rng);
      usedIds.add(sp.id);
      const effTypes = getEffectiveDexTypes(sp.id, patchMode);
      const effAb = getEffectiveDexAbilities(sp.id, patchMode);
      const abPool = [effAb['0'], effAb['1']].filter((a): a is string => Boolean(a));
      const rolledAbility = abPool.length > 0 ? pickFrom(abPool, rng) : (effAb['0'] || 'Overgrow');
      picked.push({
        speciesId: sp.id,
        dexNum: sp.num,
        name: sp.name,
        zhName: getSpeciesZh(sp.id, sp.name),
        types: effTypes,
        bst: getEffectiveSpeciesBst(sp.id, undefined, rolledAbility, patchMode),
        ability: rolledAbility,
        shiny: rng() < starterShinyRate, // Dynamic shiny roll (SHINY_ROLL_DYNAMIC) + Lab Shiny Research 2x
        triangleType: targetType,
      });
    }

    if (valid && picked.length === 3) {
      return { triangleTypes: tri, starters: picked };
    }
  }

  // Ultimate fallback: classic Water/Grass/Fire Hoenn starters
  const fallbackIds: Array<[string, string]> = [
    ['mudkip', 'Water'],
    ['treecko', 'Grass'],
    ['torchic', 'Fire'],
  ];
  return {
    triangleTypes: ['Water', 'Grass', 'Fire'],
    starters: fallbackIds.map(([id, t]) => {
      const sp = Dex.species.get(id);
      const effTypes = getEffectiveDexTypes(sp.id, patchMode);
      const effAb = getEffectiveDexAbilities(sp.id, patchMode);
      return {
        speciesId: sp.id,
        dexNum: sp.num,
        name: sp.name,
        zhName: getSpeciesZh(sp.id, sp.name),
        types: effTypes,
        bst: getEffectiveSpeciesBst(sp.id, undefined, undefined, patchMode),
        ability: effAb['0'] || 'Torrent',
        shiny: rng() < starterShinyRate,
        triangleType: t,
      };
    }),
  };
}
