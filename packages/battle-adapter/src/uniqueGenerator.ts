import { Dex } from '@pkmn/dex';
import type {
  DynamicUniqueOffer,
  RogueMonInstance,
  UniqueLabSignalDefinition,
  UniqueMonMeta,
  UniqueMonRarity,
} from '@rogue/shared';
import { isLegendaryOrMythicalSpecies, isMegaSpecies } from './dexLookup.js';
import { canSpeciesLearnMove, createRogueMon, isSimBattleSpecies, makeMoveSlot } from './monFactory.js';

export const UNIQUE_LOCK_COSTS: Record<UniqueMonRarity, number> = {
  COMMON: 1200,
  RARE: 2500,
  EPIC: 4500,
  EXOTIC: 6500,
};

/**
 * Authentic GBA Emerald Rogue 2.0 dynamic cross-species ability pool (from src/rogue_gifts.c:48-100).
 * Curated for exciting roguelike builds while staying balanced for Victory Lap PvP.
 */
export const UNIQUE_DYNAMIC_ABILITIES: readonly string[] = [
  'Good as Gold',
  'Water Absorb',
  'Volt Absorb',
  'Flash Fire',
  'Speed Boost',
  'Adaptability',
  'Intimidate',
  'Drizzle',
  'Drought',
  'Snow Warning',
  'Sand Stream',
  'Electric Surge',
  'Psychic Surge',
  'Misty Surge',
  'Grassy Surge',
  'Protean',
  'Magic Bounce',
  'Moxie',
  'Regenerator',
  'Super Luck',
  'Contrary',
  'No Guard',
  'Skill Link',
  'Guts',
  'Thick Fat',
  'Serene Grace',
  'Tough Claws',
  'Technician',
  'Magic Guard',
  'Multiscale',
  'Sheer Force',
  'Prankster',
  'Tinted Lens',
  'Rock Head',
  'Simple',
  'Unaware',
];

/**
 * Authentic GBA Emerald Rogue 2.0 dynamic cross-species move pool (setup, priority, coverage & utility).
 */
export const UNIQUE_DYNAMIC_MOVES: readonly string[] = [
  'quiverdance',
  'shellsmash',
  'shiftgear',
  'dragondance',
  'swordsdance',
  'nastyplot',
  'victorydance',
  'bulkup',
  'calmmind',
  'coil',
  'extremespeed',
  'firstimpression',
  'aquajet',
  'machpunch',
  'bulletpunch',
  'iceshard',
  'shadowsneak',
  'suckerpunch',
  'vacuumwave',
  'freezedry',
  'scald',
  'voltswitch',
  'uturn',
  'flipturn',
  'knockoff',
  'closecombat',
  'aurasphere',
  'earthpower',
  'earthquake',
  'moonblast',
  'icebeam',
  'flamethrower',
  'thunderbolt',
  'energyball',
  'sludgebomb',
  'shadowball',
  'psychic',
  'flashcannon',
  'bravebird',
  'flareblitz',
  'wavecrash',
  'headsmash',
  'meteorbeam',
  'dracometeor',
  'boomburst',
  'hypervoice',
  'spikyshield',
  'recover',
  'roost',
  'strengthsap',
  'spore',
  'stickyweb',
  'rapidspin',
  'defog',
  'partingshot',
  'sacredsword',
];

const CURATED_EXOTIC_ABILITIES = [
  'Electric Surge',
  'Lightning Rod',
  'Adaptability',
  'Levitate',
  'Psychic Surge',
  'Magic Guard',
  'Drizzle',
  'Pixilate',
  'No Guard',
  'Speed Boost',
  'Intimidate',
  'Sharpness',
  'Dancer',
  'Serene Grace',
  'Flash Fire',
  'Fluffy',
  'Swift Swim',
  'Anger Shell',
  'Iron Fist',
  'Beads of Ruin',
  'Earth Eater',
  'Storm Drain',
  'Moxie',
  'Poison Puppeteer',
  'Slush Rush',
];

const CURATED_EXOTIC_MOVES = [
  'surf',
  'fly',
  'extremespeed',
  'sacredsword',
  'nastyplot',
  'icebeam',
  'aurasphere',
  'expandingforce',
  'freezedry',
  'hurricane',
  'waterspout',
  'hypervoice',
  'boomburst',
  'earthpower',
  'quiverdance',
  'highjumpkick',
  'inferno',
  'stoneedge',
  'victorydance',
  'bulkup',
  'dragondance',
  'headlongrush',
  'flareblitz',
  'bulletpunch',
  'moonblast',
  'recover',
  'ceaselessedge',
  'solarblade',
  'bitterblade',
  'firstimpression',
  'fellstinger',
  'gunkshot',
  'uturn',
  'bleakwindstorm',
  'wildboltstorm',
  'sandsearstorm',
  'shoreup',
  'fierydance',
  'petaldance',
  'featherdance',
  'malignantchain',
  'spore',
  'airslash',
  'tropkick',
  'plasmafists',
  'bodypress',
  'rapidspin',
  'fierywrath',
  'burningjealousy',
  'burningbulwark',
  'ficklebeam',
  'sludgebomb',
  'psychic',
  'jetpunch',
  'flipturn',
  'swordsdance',
  'flyingpress',
  'seedflare',
  'magmastorm',
  'torchsong',
  'surgingstrikes',
  'firepunch',
  'thunderpunch',
  'tailglow',
  'springtidestorm',
  'lunarblessing',
  'tidyup',
  'hyperdrill',
  'mortalspin',
  'thunderclap',
  'oblivionwing',
  'electroshot',
  'sacredfire',
  'honeclaws',
  'highhorsepower',
  'pounce',
  'suckerpunch',
  'milkdrink',
  'auroraveil',
  'iciclecrash',
  'psyshieldbash',
  'morningsun',
];

/**
 * Authoritative whitelists for Hall of Fame legality audit (blocks forged Wonder Guard / Roar of Time
 * while preserving 100% of legitimate Dynamic & Exotic Unique Lab abilities and moves).
 */
export const UNIQUE_ALLOWED_ABILITIES_SET = new Set<string>([
  ...UNIQUE_DYNAMIC_ABILITIES.map((a) => a.toLowerCase()),
  ...CURATED_EXOTIC_ABILITIES.map((a) => a.toLowerCase()),
]);

export const UNIQUE_ALLOWED_MOVES_SET = new Set<string>([
  ...UNIQUE_DYNAMIC_MOVES,
  ...CURATED_EXOTIC_MOVES,
]);

let cachedBaseEggPool: Array<{ id: string; num: number; name: string; atk: number; spa: number; abilities: string[] }> | null =
  null;

function getUniqueCandidateEggSpecies() {
  if (!cachedBaseEggPool) {
    const excluded = new Set(['ditto', 'unown', 'shedinja', 'smeargle', 'wobbuffet', 'wynaut', 'pyukumuku', 'cosmog']);
    cachedBaseEggPool = Dex.species
      .all()
      .filter(
        (s) =>
          s.exists &&
          s.num > 0 &&
          !s.prevo &&
          !s.forme &&
          !s.isCosmeticForme &&
          !isMegaSpecies(s) &&
          !s.isPrimal &&
          !s.battleOnly &&
          (!s.isNonstandard || s.isNonstandard === 'Past') &&
          !excluded.has(s.id) &&
          !isLegendaryOrMythicalSpecies(s) &&
          isSimBattleSpecies(s.id)
      )
      .map((s) => ({
        id: s.id,
        num: s.num,
        name: s.name,
        atk: s.baseStats.atk,
        spa: s.baseStats.spa,
        abilities: Object.values(s.abilities ?? {}).filter(Boolean) as string[],
      }));
  }
  return cachedBaseEggPool;
}

function pickWeightedRarity(unlocked: UniqueMonRarity[], rng: () => number): UniqueMonRarity {
  if (unlocked.length === 0) return 'COMMON';
  // Authentic GBA weights (rogue_gifts.c:815-851): Exotic 1/7, Epic 2/7, Rare 2/7, Common 2/7, clamped to unlocked ceiling
  const roll = Math.floor(rng() * 7);
  let target: UniqueMonRarity =
    roll === 0 ? 'EXOTIC' : roll <= 2 ? 'EPIC' : roll <= 4 ? 'RARE' : 'COMMON';
  if (target === 'EXOTIC' && !unlocked.includes('EXOTIC')) target = 'EPIC';
  if (target === 'EPIC' && !unlocked.includes('EPIC')) target = 'RARE';
  if (target === 'RARE' && !unlocked.includes('RARE')) target = 'COMMON';
  return target;
}

function pickNatureForSpecies(atk: number, spa: number, rng: () => number): string {
  if (atk >= spa + 10) return rng() < 0.5 ? 'Adamant' : 'Jolly';
  if (spa >= atk + 10) return rng() < 0.5 ? 'Modest' : 'Timid';
  const balanced = ['Jolly', 'Timid', 'Adamant', 'Modest', 'Hasty', 'Naive'];
  return balanced[Math.floor(rng() * balanced.length)] ?? 'Jolly';
}

function makeOfferId(rng: () => number): string {
  const hex = Math.floor(rng() * 0xffffffff)
    .toString(16)
    .padStart(8, '0');
  const hex2 = Math.floor(rng() * 0xffff)
    .toString(16)
    .padStart(4, '0');
  return `uq_${hex}${hex2}`;
}

function rollSingleOffer(
  rarity: UniqueMonRarity,
  slotIndex: number,
  exoticCatalog: UniqueLabSignalDefinition[],
  usedSpeciesIds: Set<string>,
  usedExoticIds: Set<string>,
  rng: () => number,
  exoticOpts?: {
    hasShinyResearch?: boolean;
    collectedExoticSet?: Set<string>;
    collectedShinyExoticSet?: Set<string>;
  }
): DynamicUniqueOffer {
  const runsRemaining = 3 + Math.min(3, slotIndex);

  if (rarity === 'EXOTIC' && exoticCatalog.length > 0) {
    const exoticPool = exoticCatalog.filter(
      (s) => !usedExoticIds.has(s.id) && !usedSpeciesIds.has(s.speciesId)
    );
    if (exoticPool.length > 0) {
      // Smart priority: prefer Exotics missing either Normal or Shiny color before repeating 100%-completed ones
      const collNorm = exoticOpts?.collectedExoticSet;
      const collShiny = exoticOpts?.collectedShinyExoticSet;
      const uncollectedNormal = collNorm ? exoticPool.filter((s) => !collNorm.has(s.id)) : [];
      const uncollectedAny =
        collNorm || collShiny
          ? exoticPool.filter((s) => !(collNorm?.has(s.id) && collShiny?.has(s.id)))
          : [];
      const selectionPool =
        uncollectedNormal.length > 0 && rng() < 0.72
          ? uncollectedNormal
          : uncollectedAny.length > 0 && rng() < 0.85
            ? uncollectedAny
            : exoticPool;

      const picked = selectionPool[Math.floor(rng() * selectionPool.length)]!;
      const dex = Dex.species.get(picked.speciesId);
      usedSpeciesIds.add(picked.speciesId);
      usedExoticIds.add(picked.id);

      // Balanced Exotic Shiny roll: Base 3% (6% with Shiny Research); gentle bump to 5% (8%) if Normal is owned & Shiny missing
      const alreadyHasNormal = Boolean(collNorm?.has(picked.id));
      const alreadyHasShiny = Boolean(collShiny?.has(picked.id));
      const shinyChance =
        alreadyHasNormal && !alreadyHasShiny
          ? exoticOpts?.hasShinyResearch
            ? 0.08
            : 0.05
          : exoticOpts?.hasShinyResearch
            ? 0.06
            : 0.03;
      const isShiny = rng() < shinyChance;

      return {
        id: `${picked.id}_${makeOfferId(rng).slice(-6)}`,
        speciesId: picked.speciesId,
        dexNum: dex.exists ? dex.num : 25,
        name: dex.exists ? dex.name : picked.speciesId,
        rarity: 'EXOTIC',
        exoticTemplateId: picked.id,
        titleZh: picked.traitZh,
        exoticAbility: picked.ability,
        exoticMoveIds: [picked.signatureMoveId, ...(picked.extraMoveIds ?? [])].slice(0, 4),
        nature: picked.nature,
        ...(isShiny ? { isShiny: true } : {}),
        runsRemaining,
        lockCost: UNIQUE_LOCK_COSTS.EXOTIC,
        locked: false,
      };
    }
    rarity = 'EPIC';
  }

  const candidates = getUniqueCandidateEggSpecies().filter((s) => !usedSpeciesIds.has(s.id));
  const pool = candidates.length > 0 ? candidates : getUniqueCandidateEggSpecies();
  const species = pool[Math.floor(rng() * pool.length)]!;
  usedSpeciesIds.add(species.id);

  // Pick cross-species exotic ability (strictly NOT in species' native ability table)
  let exoticAbility: string | undefined;
  if (rarity === 'RARE' || rarity === 'EPIC') {
    const nativeLower = new Set(species.abilities.map((a) => a.toLowerCase()));
    const abPool = UNIQUE_DYNAMIC_ABILITIES.filter((a) => !nativeLower.has(a.toLowerCase()));
    exoticAbility = abPool[Math.floor(rng() * abPool.length)] ?? UNIQUE_DYNAMIC_ABILITIES[0];
  }

  // Pick cross-species exotic moves (strictly NOT already in species' learnset)
  const desiredMoves = rarity === 'EPIC' ? 3 : rarity === 'COMMON' ? 2 : 1;
  const movePool = UNIQUE_DYNAMIC_MOVES.filter((mvId) => !canSpeciesLearnMove(species.id, mvId));
  const exoticMoveIds: string[] = [];
  const chosenSet = new Set<string>();
  const sourceMoves = movePool.length >= desiredMoves ? movePool : [...UNIQUE_DYNAMIC_MOVES];
  for (let tries = 0; tries < 40 && exoticMoveIds.length < desiredMoves; tries++) {
    const mv = sourceMoves[Math.floor(rng() * sourceMoves.length)];
    if (!mv || chosenSet.has(mv)) continue;
    chosenSet.add(mv);
    exoticMoveIds.push(mv);
  }

  return {
    id: makeOfferId(rng),
    speciesId: species.id,
    dexNum: species.num,
    name: species.name,
    rarity,
    exoticAbility,
    exoticMoveIds,
    nature: pickNatureForSpecies(species.atk, species.spa, rng),
    runsRemaining,
    lockCost: UNIQUE_LOCK_COSTS[rarity],
    locked: false,
  };
}

/**
 * Ensures the Unique Lab has `slotCount` active offers:
 * - Preserves all locked offers (never evicted or expired until caught/unlocked)
 * - Preserves non-expired unlocked offers unless `forceRefreshUnlocked` is true
 * - Fills empty slots with freshly rolled GBA-style dynamic Unique Pokémon!
 */
export function rollUniqueLabOffers(opts: {
  existingOffers?: DynamicUniqueOffer[];
  slotCount: number;
  unlockedRarities: UniqueMonRarity[];
  exoticCatalog?: UniqueLabSignalDefinition[];
  hasShinyResearch?: boolean;
  collectedExoticIds?: string[];
  collectedShinyExoticIds?: string[];
  rng?: () => number;
  forceRefreshUnlocked?: boolean;
}): DynamicUniqueOffer[] {
  const rng = opts.rng ?? Math.random;
  const { slotCount, unlockedRarities } = opts;
  const exoticCatalog = opts.exoticCatalog ?? [];
  if (slotCount <= 0) return [];

  const kept: DynamicUniqueOffer[] = [];
  const usedSpeciesIds = new Set<string>();
  const usedExoticIds = new Set<string>();
  const collectedExoticSet = opts.collectedExoticIds ? new Set(opts.collectedExoticIds) : undefined;
  const collectedShinyExoticSet = opts.collectedShinyExoticIds ? new Set(opts.collectedShinyExoticIds) : undefined;

  const validExisting = (opts.existingOffers ?? []).filter((o): o is DynamicUniqueOffer =>
    Boolean(o && o.speciesId)
  );
  // Preserve locked offers FIRST (so locked offers never overflow slotCount or get squeezed out),
  // then keep non-expired unlocked offers until slotCount is filled.
  const orderedExisting = [
    ...validExisting.filter((o) => o.locked),
    ...validExisting.filter((o) => !o.locked),
  ];
  for (const offer of orderedExisting) {
    if (kept.length >= slotCount) break;
    if (offer.locked || (!opts.forceRefreshUnlocked && offer.runsRemaining > 0)) {
      kept.push({ ...offer });
      usedSpeciesIds.add(offer.speciesId);
      if (offer.rarity === 'EXOTIC') {
        const baseExotic =
          (offer.exoticTemplateId ? exoticCatalog.find((s) => s.id === offer.exoticTemplateId) : undefined) ??
          exoticCatalog.find((s) => offer.id.startsWith(s.id));
        if (baseExotic) usedExoticIds.add(baseExotic.id);
      }
    }
  }

  while (kept.length < slotCount) {
    const idx = kept.length;
    const rarity = pickWeightedRarity(unlockedRarities, rng);
    kept.push(
      rollSingleOffer(rarity, idx, exoticCatalog, usedSpeciesIds, usedExoticIds, rng, {
        hasShinyResearch: opts.hasShinyResearch,
        collectedExoticSet,
        collectedShinyExoticSet,
      })
    );
  }

  return kept;
}

/**
 * Advances countdowns on unlocked offers after a settled run (>=1 badge or Victory) and refills expired slots.
 */
export function tickUniqueLabOffersAfterRun(opts: {
  existingOffers?: DynamicUniqueOffer[];
  slotCount: number;
  unlockedRarities: UniqueMonRarity[];
  exoticCatalog?: UniqueLabSignalDefinition[];
  hasShinyResearch?: boolean;
  collectedExoticIds?: string[];
  collectedShinyExoticIds?: string[];
  rng?: () => number;
}): DynamicUniqueOffer[] {
  if (opts.slotCount <= 0) return [];
  const ticked = (opts.existingOffers ?? []).map((o) =>
    o.locked ? o : { ...o, runsRemaining: Math.max(0, (o.runsRemaining ?? 1) - 1) }
  );
  return rollUniqueLabOffers({
    existingOffers: ticked,
    slotCount: opts.slotCount,
    unlockedRarities: opts.unlockedRarities,
    exoticCatalog: opts.exoticCatalog,
    hasShinyResearch: opts.hasShinyResearch,
    collectedExoticIds: opts.collectedExoticIds,
    collectedShinyExoticIds: opts.collectedShinyExoticIds,
    rng: opts.rng,
    forceRefreshUnlocked: false,
  });
}

/**
 * Rolls 1 random seasonal Unique offer from a curated seasonal catalog (e.g. 3 Christmas Exotics).
 * - Never exposes shiny probability to UI; stamps `isShiny` silently when rolled shiny.
 * - Prefers templates missing normal or shiny collection; avoids back-to-back identical template when refreshing.
 */
export function rollSeasonalUniqueOffer(opts: {
  catalog: readonly UniqueLabSignalDefinition[];
  previousTemplateId?: string | null;
  hasShinyResearch?: boolean;
  collectedTemplateIds?: string[];
  collectedShinyTemplateIds?: string[];
  rng?: () => number;
}): DynamicUniqueOffer | null {
  const catalog = opts.catalog;
  if (!catalog || catalog.length === 0) return null;
  const rng = opts.rng ?? Math.random;
  const collNorm = new Set(opts.collectedTemplateIds ?? []);
  const collShiny = new Set(opts.collectedShinyTemplateIds ?? []);

  const withoutPrev =
    opts.previousTemplateId && catalog.length > 1
      ? catalog.filter((s) => s.id !== opts.previousTemplateId)
      : [...catalog];
  const basePool = withoutPrev.length > 0 ? withoutPrev : [...catalog];

  const missingNormal = basePool.filter((s) => !collNorm.has(s.id));
  const missingShiny = basePool.filter((s) => !collShiny.has(s.id));
  const pool =
    missingNormal.length > 0 && rng() < 0.72
      ? missingNormal
      : missingShiny.length > 0 && rng() < 0.85
        ? missingShiny
        : basePool;

  const picked = pool[Math.floor(rng() * pool.length)] ?? basePool[0]!;
  const dex = Dex.species.get(picked.speciesId);

  const alreadyHasNormal = collNorm.has(picked.id);
  const alreadyHasShiny = collShiny.has(picked.id);
  const shinyChance =
    alreadyHasNormal && !alreadyHasShiny
      ? opts.hasShinyResearch
        ? 0.14
        : 0.1
      : opts.hasShinyResearch
        ? 0.1
        : 0.06;
  const isShiny = rng() < shinyChance;

  return {
    id: `${picked.id}_${makeOfferId(rng).slice(-6)}`,
    speciesId: picked.speciesId,
    dexNum: dex.exists ? dex.num : 225,
    name: dex.exists ? dex.name : picked.speciesId,
    rarity: 'EXOTIC',
    exoticTemplateId: picked.id,
    titleZh: picked.traitZh,
    exoticAbility: picked.ability,
    exoticMoveIds: [picked.signatureMoveId, ...(picked.extraMoveIds ?? [])].slice(0, 4),
    nature: picked.nature,
    ...(isShiny ? { isShiny: true } : {}),
    runsRemaining: 1,
    lockCost: 0,
    locked: false,
  };
}

/**
 * Instantiates a battle-ready RogueMonInstance from a DynamicUniqueOffer with guaranteed 3x31 IVs
 * (4x31 IVs for EXOTIC!), stamped `uniqueMeta`, exotic ability, guaranteed shiny if rolled shiny in lab,
 * and exotic cross-species moves prepended to its moveset.
 */
export function buildUniqueMonFromOffer(
  offer: DynamicUniqueOffer,
  opts: {
    level: number;
    shiny?: boolean;
    minIv?: number;
    rng?: () => number;
    patchMode?: boolean;
  }
): RogueMonInstance {
  const rng = opts.rng ?? Math.random;
  const patchMode = Boolean(opts.patchMode);
  const mon = createRogueMon({
    speciesId: offer.speciesId,
    level: Math.max(1, Math.min(100, opts.level)),
    nature: offer.nature,
    shiny: Boolean(offer.isShiny || opts.shiny),
    minIv: Math.min(31, opts.minIv ?? (offer.rarity === 'EXOTIC' ? 20 : 16)),
    perfectIvCount: offer.rarity === 'EXOTIC' ? 4 : 3,
    rng,
    patchMode,
  });

  if (offer.exoticAbility) {
    mon.ability = offer.exoticAbility;
  }

  const exoticSlots = offer.exoticMoveIds
    .map((id) => makeMoveSlot(id, patchMode))
    .filter((s): s is NonNullable<typeof s> => Boolean(s));
  if (exoticSlots.length > 0) {
    const exoticIds = new Set(exoticSlots.map((s) => s.id));
    const filler = mon.moves.filter((m) => !exoticIds.has(m.id));
    mon.moves = [...exoticSlots, ...filler].slice(0, 4);
  }

  const uniqueMeta: UniqueMonMeta = {
    uniqueId: offer.id,
    rarity: offer.rarity,
    ...(offer.exoticTemplateId ? { exoticTemplateId: offer.exoticTemplateId } : {}),
    ...(offer.titleZh ? { titleZh: offer.titleZh } : {}),
    ...(offer.exoticAbility ? { exoticAbility: offer.exoticAbility } : {}),
    exoticMoveIds: [...offer.exoticMoveIds].slice(0, 4),
  };
  mon.uniqueMeta = uniqueMeta;

  return mon;
}

/**
 * Validates whether a claimed `uniqueMeta` only contains legitimate catalog abilities and moves
 * (used by Hall of Fame legality audit & save import sanitizer).
 */
export function sanitizeUniqueMeta(raw: unknown): UniqueMonMeta | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const obj = raw as Record<string, unknown>;
  const rarity =
    obj.rarity === 'COMMON' || obj.rarity === 'RARE' || obj.rarity === 'EPIC' || obj.rarity === 'EXOTIC'
      ? obj.rarity
      : null;
  if (!rarity) return undefined;

  const uniqueId =
    typeof obj.uniqueId === 'string' && obj.uniqueId.trim() ? obj.uniqueId.trim().slice(0, 64) : 'uq_legacy';
  const exoticTemplateId =
    typeof obj.exoticTemplateId === 'string' && obj.exoticTemplateId.trim()
      ? obj.exoticTemplateId.trim().slice(0, 64)
      : undefined;
  const titleZh =
    typeof obj.titleZh === 'string' && obj.titleZh.trim() ? obj.titleZh.trim().slice(0, 24) : undefined;

  let exoticAbility: string | undefined;
  if (typeof obj.exoticAbility === 'string' && obj.exoticAbility.trim()) {
    const ab = obj.exoticAbility.trim();
    if (UNIQUE_ALLOWED_ABILITIES_SET.has(ab.toLowerCase())) {
      const dexAb = Dex.abilities.get(ab);
      exoticAbility = dexAb.exists ? dexAb.name : ab;
    }
  }

  const exoticMoveIds: string[] = [];
  const seen = new Set<string>();
  if (Array.isArray(obj.exoticMoveIds)) {
    for (const mv of obj.exoticMoveIds) {
      if (exoticMoveIds.length >= 4) break;
      if (typeof mv !== 'string') continue;
      const clean = mv.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (!clean || seen.has(clean)) continue;
      if (!UNIQUE_ALLOWED_MOVES_SET.has(clean)) continue;
      seen.add(clean);
      exoticMoveIds.push(clean);
    }
  }

  if (!exoticAbility && exoticMoveIds.length === 0) return undefined;
  return {
    uniqueId,
    rarity,
    ...(exoticTemplateId ? { exoticTemplateId } : {}),
    ...(titleZh ? { titleZh } : {}),
    ...(exoticAbility ? { exoticAbility } : {}),
    exoticMoveIds,
  };
}
