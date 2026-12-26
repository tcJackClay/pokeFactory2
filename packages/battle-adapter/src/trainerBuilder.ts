import { Dex, type Species } from '@pkmn/dex';
import { Dex as SimDex } from '@pkmn/sim';
import {
  getAbilityZh,
  getPokedexVariantByKey,
  getRawPatchModeSpecies,
  getSpeciesCompetitiveSets,
  getSpeciesZh,
  getTypeZh,
  resolveLocalTrainerSpriteKey,
  TRAINERS,
  type CompactCompetitiveSet,
} from '@rogue/assets';
import type {
  DifficultyPreset,
  GameshowAnswerDetail,
  GameshowQuestionMode,
  GameshowTheme,
  NodeEventOption,
  PokeballId,
  RogueMonInstance,
  TrainerDefinition,
} from '@rogue/shared';
import {
  createEncounterRng,
  getAllBattleCompatibleSpecies,
  getStageRegularPool,
  getVariantSpeciesPools,
  isLegendaryOrMythicalSpecies,
} from './encounters.js';
import { getEffectiveSpeciesTypes } from './balancePatch.js';
import { createRogueMon, getMonRelearnableMoves, isSimBattleSpecies } from './monFactory.js';

const BOSS_TACTICAL_ITEMS = [
  'Leftovers',
  'Life Orb',
  'Focus Sash',
  'Sitrus Berry',
  'Lum Berry',
  'Expert Belt',
  'Rocky Helmet',
  'Heavy-Duty Boots',
  'Weakness Policy',
  'Air Balloon',
];

const DOUBLES_SYNERGY_ITEMS = [
  'Sitrus Berry',
  'Focus Sash',
  'Leftovers',
  'Lum Berry',
  'Life Orb',
  'Rocky Helmet',
  'Safety Goggles',
  'Clear Amulet',
  'Covert Cloak',
];

const CHOICE_ITEMS = new Set(['Choice Band', 'Choice Specs', 'Choice Scarf']);

/**
 * Species/form-bound signature held items that should take priority on enemy trainers
 * (mirrors authentic Showdown/Smogon & Emerald Rogue competitive presets).
 */
const SPECIES_SIGNATURE_HELD_ITEMS: Readonly<Record<string, string>> = {
  pikachu: 'Light Ball',
  cubone: 'Thick Club',
  marowak: 'Thick Club',
  marowakalola: 'Thick Club',
  farfetchd: 'Leek',
  farfetchdgalar: 'Leek',
  sirfetchd: 'Leek',
  latios: 'Soul Dew',
  latias: 'Soul Dew',
  zacian: 'Rusted Sword',
  zamazenta: 'Rusted Shield',
  giratinaorigin: 'Griseous Core',
  dialgaorigin: 'Adamant Crystal',
  palkiaorigin: 'Lustrous Globe',
  ogerponwellspring: 'Wellspring Mask',
  ogerponhearthflame: 'Hearthflame Mask',
  ogerponcornerstone: 'Cornerstone Mask',
};

interface TrainerHeldItemScratch {
  hasLeftovers: boolean;
  hasShellBell: boolean;
  hasBlackSludge: boolean;
  hasChoiceItem: boolean;
  hasFocusSash: boolean;
}

function createHeldItemScratch(): TrainerHeldItemScratch {
  return {
    hasLeftovers: false,
    hasShellBell: false,
    hasBlackSludge: false,
    hasChoiceItem: false,
    hasFocusSash: false,
  };
}

/**
 * Authentic GBA Emerald Rogue 2.0 `UseCompetitiveMoveset` difficulty & stage curve
 * (mirrors src/rogue_trainers.c:2980-3086).
 */
export function shouldUseCompetitiveSet(opts: {
  difficulty: DifficultyPreset;
  stage: number;
  isKeyTrainer: boolean;
  monIndex: number;
  totalMonCount: number;
  isToughRoute?: boolean;
  isBattleSim?: boolean;
}): boolean {
  if (opts.isBattleSim) return true;
  const { difficulty, stage, isKeyTrainer, monIndex, totalMonCount, isToughRoute } = opts;
  const isFirst = monIndex === 0;
  const isLast = monIndex === totalMonCount - 1;

  if (difficulty === 'BRUTAL') return true;

  // Authentic GBA: TOUGH route trainers get competitive sets on Lead & Ace (stage >= 1)
  if (isToughRoute && (isFirst || isLast) && stage >= 1) {
    return true;
  }

  if (difficulty === 'AVERAGE') {
    if (stage === 0) return false;
    if (!isKeyTrainer) return false;
    if (stage >= 4) return true;
    if (stage >= 3) return !isFirst;
    if (stage >= 2) return isFirst || isLast;
    return isLast;
  }

  // EASY
  if (stage === 0) return false;
  if (!isKeyTrainer) return false;
  if (stage >= 6) return true;
  if (stage >= 4) return !isFirst;
  if (stage >= 2) return isFirst || isLast;
  return isLast;
}

function shouldUseValidTeraType(difficulty: DifficultyPreset, stage: number, isKeyTrainer: boolean): boolean {
  if (difficulty === 'BRUTAL') return true;
  if (difficulty === 'AVERAGE') return isKeyTrainer && stage >= 4;
  return false;
}

const ACROBATICS_FRIENDLY_CONSUMABLES = new Set([
  'Sitrus Berry',
  'Lum Berry',
  'Booster Energy',
  'Electric Seed',
  'Grassy Seed',
  'Psychic Seed',
  'Misty Seed',
  'White Herb',
  'Focus Sash',
  'Weakness Policy',
  'Flying Gem',
  'Mirror Herb',
  'Mental Herb',
  'Salac Berry',
  'Liechi Berry',
  'Petaya Berry',
  'Custap Berry',
  'Red Card',
  'Eject Pack',
  'Eject Button',
]);

const DOUBLES_ONLY_MOVES = new Set([
  'helpinghand',
  'followme',
  'ragepowder',
  'allyswitch',
  'coaching',
  'instruct',
  'afteryou',
  'quash',
  'spotlight',
  'healpulse',
  'floralhealing',
  'decorate',
  'aromaticmist',
  'holdhands',
  'wideguard',
]);

// A regular singles set starts without a held item, a consumed berry or a partner.
const UNSUPPORTED_EMPTY_HANDED_MOVES = new Set([
  ...DOUBLES_ONLY_MOVES, 'fling', 'naturalgift', 'recycle', 'belch',
]);

const CHOICE_ALLOWED_STATUS = new Set(['trick', 'switcheroo', 'sleeptalk']);
const FLAME_ORB_SAFE_ABILITIES = new Set(['guts', 'flareboost', 'magicguard', 'quickfeet', 'marvelscale']);
const TOXIC_ORB_SAFE_ABILITIES = new Set(['poisonheal', 'toxicboost', 'magicguard', 'quickfeet', 'marvelscale', 'guts']);

/**
 * Authentic GBA per-team held-item deduplication & anti-self-sabotage sanitization
 * (mirrors src/rogue_trainers.c:3252-3363).
 */
function finalizeTrainerHeldItem(
  sp: Species,
  rawItem: string | undefined,
  moves: string[] | undefined,
  resolvedAbility: string | undefined,
  doubles: boolean,
  scratch: TrainerHeldItemScratch,
  rng: () => number
): string {
  const sigItem = SPECIES_SIGNATURE_HELD_ITEMS[sp.id];
  let item = sigItem || rawItem || '';

  const moveObjs = (moves ?? []).map((id) => SimDex.moves.get(id)).filter((m) => m.exists);
  const statusMoves = moveObjs.filter((m) => m.category === 'Status');
  const statusCount = statusMoves.length;
  const nonChoiceStatusCount = statusMoves.filter((m) => !CHOICE_ALLOWED_STATUS.has(m.id)).length;
  const hasTrickOrFling = moveObjs.some((m) => m.id === 'trick' || m.id === 'switcheroo' || m.id === 'fling');
  const hasAcrobatics = moveObjs.some((m) => m.id === 'acrobatics');
  const abKey = (resolvedAbility || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const fallbackBerry = () => (rng() < 0.5 ? 'Sitrus Berry' : 'Lum Berry');

  // Preserve intentional itemless builds or consumables for Acrobatics users (never slap Leftovers/Life Orb on them!)
  if (hasAcrobatics && !sigItem) {
    if (rawItem === '') {
      return '';
    }
    if (item && !ACROBATICS_FRIENDLY_CONSUMABLES.has(item)) {
      item = rng() < 0.5 ? '' : 'Sitrus Berry';
    }
  }

  // Guard against anti-synergy items (Assault Vest, Choice + Status, Flame/Toxic Orb self-sabotage!)
  if (item === 'Assault Vest' && statusCount > 0) {
    item = fallbackBerry();
  }
  if (CHOICE_ITEMS.has(item) && nonChoiceStatusCount > 0) {
    item = 'Life Orb';
  }
  if (item === 'Flame Orb' && !hasTrickOrFling && !FLAME_ORB_SAFE_ABILITIES.has(abKey)) {
    item = fallbackBerry();
  }
  if (item === 'Toxic Orb' && !hasTrickOrFling && !TOXIC_ORB_SAFE_ABILITIES.has(abKey)) {
    item = fallbackBerry();
  }
  if (item === 'Eviolite' && (!sp.evos || sp.evos.length === 0)) {
    item = 'Leftovers';
  }
  if (item === 'Black Sludge' && !sp.types.includes('Poison')) {
    item = 'Leftovers';
  }

  // Authentic GBA per-team deduplication (rogue_trainers.c:3253-3345)
  if (item === 'Leftovers' && scratch.hasLeftovers) {
    item = 'Shell Bell';
  }
  if (item === 'Black Sludge' && scratch.hasBlackSludge) {
    item = 'Shell Bell';
  }
  if (item === 'Shell Bell' && scratch.hasShellBell) {
    item = fallbackBerry();
  }
  if (CHOICE_ITEMS.has(item) && scratch.hasChoiceItem) {
    if (item === 'Choice Band') item = 'Muscle Band';
    else if (item === 'Choice Specs') item = 'Wise Glasses';
    else item = 'Expert Belt';
  }
  if (item === 'Focus Sash' && scratch.hasFocusSash) {
    item = fallbackBerry();
  }

  // Fallback when preset lacked a valid item (skip forcing a permanent item onto Acrobatics users!)
  if (!item || !SimDex.items.get(item).exists) {
    if (hasAcrobatics) {
      return rng() < 0.6 ? '' : 'Sitrus Berry';
    }
    const fallbackPool = doubles ? DOUBLES_SYNERGY_ITEMS : BOSS_TACTICAL_ITEMS;
    const isNfe = Boolean(sp.evos && sp.evos.length > 0);
    if (isNfe && rng() < 0.65) {
      item = 'Eviolite';
    } else {
      const candidate = pickFrom(fallbackPool, rng);
      if (
        (candidate === 'Leftovers' && scratch.hasLeftovers) ||
        (candidate === 'Focus Sash' && scratch.hasFocusSash)
      ) {
        item = fallbackBerry();
      } else {
        item = candidate;
      }
    }
  }

  if (item === 'Leftovers') scratch.hasLeftovers = true;
  else if (item === 'Shell Bell') scratch.hasShellBell = true;
  else if (item === 'Black Sludge') scratch.hasBlackSludge = true;
  else if (CHOICE_ITEMS.has(item)) scratch.hasChoiceItem = true;
  else if (item === 'Focus Sash') scratch.hasFocusSash = true;

  return item;
}

interface TrainerMonOptions {
  sp: Species;
  level: number;
  difficulty: DifficultyPreset;
  stage: number;
  isKeyTrainer: boolean;
  monIndex: number;
  totalMonCount: number;
  doubles: boolean;
  isToughRoute?: boolean;
  isBattleSim?: boolean;
  fixedIv: number;
  shiny?: boolean;
  pokeball?: PokeballId;
  scratch: TrainerHeldItemScratch;
  patchMode?: boolean;
  rng: () => number;
}

/**
 * Selects a Showdown/Smogon competitive build (moves, held item, ability, nature, teraType)
 * for an enemy or rental Pokémon, obeying GBA difficulty/stage rules & per-team item dedup.
 */
export function buildTrainerMonWithCompetitiveSet(opts: TrainerMonOptions): RogueMonInstance {
  return buildTrainerMon(opts, shouldUseCompetitiveSet(opts));
}

function buildTrainerMon(opts: TrainerMonOptions, useComp: boolean): RogueMonInstance {
  const { sp, level, difficulty, stage, isKeyTrainer, doubles, isBattleSim, fixedIv, shiny, pokeball, scratch, patchMode, rng } = opts;

  const useValidNature = isBattleSim || shouldUseValidNature(difficulty, stage, isKeyTrainer);
  const useValidTera = isBattleSim || shouldUseValidTeraType(difficulty, stage, isKeyTrainer);

  let chosenSet: CompactCompetitiveSet | undefined;
  if (useComp) {
    const sets = getSpeciesCompetitiveSets(sp.id, doubles ? 'd' : 's');
    if (sets.length > 0) {
      // Avoid picking dead Tera Blast sets when Tera is not valid for this trainer
      const filteredSets = !useValidTera
        ? sets.filter((s) => !s.m.some((mv) => mv.toLowerCase().replace(/[^a-z0-9]/g, '') === 'terablast'))
        : sets;
      const pool = filteredSets.length > 0 ? filteredSets : sets;
      chosenSet = pickFrom(pool, rng);
    }
  }

  // Filter Doubles-only support moves out of Singles sets
  let customMoves = useComp && chosenSet ? [...chosenSet.m] : undefined;
  if (customMoves && !doubles) {
    const cleaned = customMoves.filter((mv) => !DOUBLES_ONLY_MOVES.has(mv.toLowerCase().replace(/[^a-z0-9]/g, '')));
    if (cleaned.length > 0) customMoves = cleaned;
  }

  // On EASY (outside Battle Sim), pick a concrete random legal ability BEFORE finalizing held item so Flame/Toxic Orb never self-sabotages!
  let ability: string | undefined;
  if (useComp && (isBattleSim || difficulty !== 'EASY')) {
    ability = chosenSet?.a;
  } else {
    const legalAbilities = Object.values(sp.abilities).filter((a): a is string => Boolean(a));
    if (legalAbilities.length > 0) {
      ability = pickFrom(legalAbilities, rng);
    }
  }
  const nature = useValidNature
    ? chosenSet?.n ?? pickOptimalNatureForSpecies(sp, rng)
    : undefined;
  const teraType = useValidTera ? chosenSet?.t : undefined;

  const item = useComp
    ? finalizeTrainerHeldItem(sp, chosenSet?.i, customMoves, ability, doubles, scratch, rng)
    : '';

  return createRogueMon({
    speciesId: sp.id,
    level,
    item,
    ability,
    nature,
    customMoves,
    teraType,
    fixedIv,
    shiny,
    pokeball,
    patchMode: Boolean(patchMode),
    rng,
  });
}

/**
 * Authentic Emerald Rogue 2.0 Fixed IV curve by difficulty & stage
 * (mirrors CalculateMonFixedIV in src/rogue_trainers.c:1602-1689).
 */
export function calculateAuthenticTrainerFixedIv(opts: {
  difficulty: DifficultyPreset;
  stage: number;
  isKeyTrainer: boolean;
  isBattleSim?: boolean;
}): number {
  if (opts.isBattleSim) return 31;
  const { difficulty, stage, isKeyTrainer } = opts;

  if (difficulty === 'EASY' || difficulty === 'AVERAGE') {
    if (!isKeyTrainer) return 0;
    if (stage >= 12) return 20;
    if (stage >= 8) return 15;
    if (stage >= 4) return 10;
    if (stage >= 3) return 8;
    return 0;
  }

  // BRUTAL
  if (isKeyTrainer) {
    if (stage >= 5) return 31;
    if (stage >= 3) return 21;
    if (stage >= 1) return 19;
    return 15;
  }
  if (stage >= 12) return 31;
  if (stage >= 8) return 21;
  if (stage >= 6) return 19;
  if (stage >= 3) return 15;
  if (stage >= 1) return 11;
  return 5;
}

/**
 * Authentic Emerald Rogue 2.0 Trainer Party Size curve
 * (mirrors CalculatePartyMonCount in src/rogue_trainers.c:1753-1857).
 */
export function calculateAuthenticTrainerTeamSize(opts: {
  difficulty: DifficultyPreset;
  stage: number;
  role: 'BOSS' | 'TEAM_BOSS' | 'RIVAL' | 'ROUTE' | 'BATTLE_SIM';
  doubles: boolean;
  rng?: () => number;
}): number {
  const { difficulty, stage, role, doubles } = opts;
  const rand = opts.rng ?? Math.random;

  if (role === 'BATTLE_SIM') return 3; // Web rental sim is 3v3

  let count: number;
  if (role === 'BOSS' || role === 'TEAM_BOSS' || role === 'RIVAL') {
    if (difficulty === 'EASY' || difficulty === 'AVERAGE') {
      if (stage === 0) count = role === 'RIVAL' ? 2 : 3;
      else if (stage <= 1) count = 3;
      else if (stage <= 2) count = 4;
      else if (stage <= 4) count = 5;
      else count = 6;
    } else {
      // BRUTAL
      count = stage === 0 && role === 'RIVAL' ? 3 : 6;
    }
    // Clamp Evil Team Boss to 5 on EASY/AVERAGE (rogue_trainers.c:1807-1811)
    if (role === 'TEAM_BOSS' && (difficulty === 'EASY' || difficulty === 'AVERAGE')) {
      count = Math.min(5, count);
    }
  } else {
    // Regular route trainer / grunt (rogue_trainers.c:1815-1840)
    let minCount = 1;
    let maxCount = 2;
    if (stage <= 1) {
      minCount = 1;
      maxCount = 2;
    } else if (stage === 2) {
      minCount = 1;
      maxCount = 3;
    } else if (stage <= 11) {
      minCount = 2;
      maxCount = 4;
    } else {
      minCount = 3;
      maxCount = 4;
    }
    count = minCount + Math.floor(rand() * (maxCount - minCount + 1));
  }

  if (doubles) {
    count = Math.max(2, count);
  }
  return Math.max(1, Math.min(6, count));
}

/**
 * Picks a competitive nature aligned to a species' base stats
 * (mirrors ShouldTrainerUseValidNatures in src/rogue_trainers.c:1859-1890).
 */
export function pickOptimalNatureForSpecies(sp: Species, rng: () => number): string {
  const { atk, spa, spe, def, spd } = sp.baseStats;
  if (atk >= spa + 10) {
    return spe >= 80 && rng() < 0.55 ? 'Jolly' : 'Adamant';
  }
  if (spa >= atk + 10) {
    return spe >= 80 && rng() < 0.55 ? 'Timid' : 'Modest';
  }
  if (def >= spd && def >= 90) return 'Bold';
  if (spd >= 90) return 'Calm';
  return spe >= 85 ? 'Hasty' : 'Adamant';
}

function shouldUseValidNature(difficulty: DifficultyPreset, stage: number, isKeyTrainer: boolean): boolean {
  if (!isKeyTrainer) return false;
  if (difficulty === 'BRUTAL') return true;
  if (difficulty === 'AVERAGE') return stage >= 12;
  return false;
}

export interface EvilTeamMeta {
  id: string;
  nameZh: string;
  preferredTypes: string[];
  gruntSprite: string;
  adminNameZh: string;
  adminSprite: string;
  leaderNameZh: string;
  leaderSprite: string;
  leaderWeather?: string;
  leaderTerrain?: string;
  leaderWeatherLabelZh?: string;
  gruntIntroZh: string;
  leaderIntroZh: string;
}

export const EVIL_TEAMS: EvilTeamMeta[] = [
  {
    id: 'TEAM_ROCKET',
    nameZh: '火箭队',
    preferredTypes: ['Poison', 'Dark', 'Ground'],
    gruntSprite: 'teamrocket',
    adminNameZh: '阿波罗',
    adminSprite: 'rocket_grunt_f',
    leaderNameZh: '坂木',
    leaderSprite: 'giovanni',
    leaderWeather: 'sandstorm',
    leaderWeatherLabelZh: '沙暴',
    gruntIntroZh: '闯入火箭队据点？把宝可梦交出来！',
    leaderIntroZh: '让我看看你有没有资格阻挡火箭队的计划。',
  },
  {
    id: 'TEAM_AQUA',
    nameZh: '海洋队',
    preferredTypes: ['Water', 'Dark', 'Poison'],
    gruntSprite: 'aquagrunt',
    adminNameZh: '潮',
    adminSprite: 'aqua_admin_m',
    leaderNameZh: '水梧桐',
    leaderSprite: 'archie',
    leaderWeather: 'raindance',
    leaderWeatherLabelZh: '暴雨',
    gruntIntroZh: '海洋队的地盘可不是随便能逛的！',
    leaderIntroZh: '大海的咆哮将吞没一切阻挡者！',
  },
  {
    id: 'TEAM_MAGMA',
    nameZh: '熔岩队',
    preferredTypes: ['Fire', 'Ground', 'Dark'],
    gruntSprite: 'magmagrunt',
    adminNameZh: '火雁',
    adminSprite: 'magma_admin',
    leaderNameZh: '赤焰松',
    leaderSprite: 'maxie',
    leaderWeather: 'sunnyday',
    leaderWeatherLabelZh: '大晴天',
    gruntIntroZh: '别想破坏熔岩队的扩张计划！',
    leaderIntroZh: '为了大地的未来，你必须在此止步。',
  },
  {
    id: 'TEAM_GALACTIC',
    nameZh: '银河队',
    preferredTypes: ['Poison', 'Dark', 'Psychic'],
    gruntSprite: 'galacticgrunt',
    adminNameZh: '伙星',
    adminSprite: 'team_galactic_grunt_f',
    leaderNameZh: '赤日',
    leaderSprite: 'cyrus',
    leaderTerrain: 'psychicterrain',
    leaderWeatherLabelZh: '精神场地',
    gruntIntroZh: '银河队正在执行绝密任务，立刻退下！',
    leaderIntroZh: '不完美的世界，就由我亲手重塑。',
  },
  {
    id: 'TEAM_PLASMA',
    nameZh: '等离子队',
    preferredTypes: ['Dark', 'Normal', 'Fighting'],
    gruntSprite: 'plasmagrunt',
    adminNameZh: '七贤人护卫',
    adminSprite: 'plasmagrunt-gen5bw2',
    leaderNameZh: '魁奇思',
    leaderSprite: 'ghetsis',
    gruntIntroZh: '解放宝可梦！这也是为了正义！',
    leaderIntroZh: '只有我才有资格统治这片合众大地！',
  },
  {
    id: 'TEAM_NEOPLASMA',
    nameZh: '新等离子队',
    preferredTypes: ['Steel', 'Electric', 'Dark'],
    gruntSprite: 'plasmagrunt-gen5bw2',
    adminNameZh: '黑暗铁三角',
    adminSprite: 'plasmagrunt',
    leaderNameZh: '阿克罗玛',
    leaderSprite: 'colress',
    leaderTerrain: 'electricterrain',
    leaderWeatherLabelZh: '电气场地',
    gruntIntroZh: '新等离子队的舰队不容挑衅！',
    leaderIntroZh: '来吧，让我测试你与宝可梦的羁绊极限！',
  },
  {
    id: 'TEAM_FLARE',
    nameZh: '闪焰队',
    preferredTypes: ['Fire', 'Dark', 'Fighting'],
    gruntSprite: 'teamflare',
    adminNameZh: '闪焰队科学家',
    adminSprite: 'scientist',
    leaderNameZh: '弗拉达利',
    leaderSprite: 'lysandre',
    leaderWeather: 'sunnyday',
    leaderWeatherLabelZh: '大晴天',
    gruntIntroZh: '不够时髦的家伙可进不了闪焰队据点！',
    leaderIntroZh: '为了美丽的世界，只能请你退场了。',
  },
];

const REGION_EVIL_TEAM_IDS: Readonly<Record<string, string[]>> = {
  KANTO: ['TEAM_ROCKET'],
  JOHTO: ['TEAM_ROCKET'],
  HOENN: ['TEAM_AQUA', 'TEAM_MAGMA'],
  SINNOH: ['TEAM_GALACTIC'],
  UNOVA: ['TEAM_PLASMA', 'TEAM_NEOPLASMA'],
  KALOS: ['TEAM_FLARE'],
};

export function pickEvilTeamForSeed(seed: string, regionKey?: string): EvilTeamMeta {
  const rng = createEncounterRng(`${seed}-evil-team`);
  if (regionKey) {
    const regionalIds = REGION_EVIL_TEAM_IDS[regionKey.toUpperCase()];
    if (regionalIds && regionalIds.length > 0) {
      const pool = EVIL_TEAMS.filter((t) => regionalIds.includes(t.id));
      if (pool.length > 0) {
        return pool[Math.floor(rng() * pool.length)];
      }
    }
  }
  return EVIL_TEAMS[Math.floor(rng() * EVIL_TEAMS.length)];
}

export function getEvilTeamById(id?: string): EvilTeamMeta {
  return EVIL_TEAMS.find((t) => t.id === id) ?? EVIL_TEAMS[0];
}

function normalizeDexTypeName(rawType?: string): string | undefined {
  if (!rawType || rawType === 'NONE') return undefined;
  return rawType.charAt(0).toUpperCase() + rawType.slice(1).toLowerCase();
}

export function resolveTrainerSpriteSlug(trainer?: TrainerDefinition | null, fallback = 'acetrainer'): string {
  if (!trainer) return resolveLocalTrainerSpriteKey(fallback);
  return resolveLocalTrainerSpriteKey(trainer.id, fallback);
}

function pickFrom<T>(arr: T[], rng: () => number): T {
  return arr[Math.floor(rng() * arr.length)];
}

/**
 * Authentic signature Ace base-species lines for iconic Gym Leaders, Elite Four, and Champions
 * across Kanto through Paldea & Emerald Rogue protagonists.
 */
const BOSS_SIGNATURE_ACE_MAP: Record<string, string> = {
  // Kanto
  kanto_brock: 'onix',
  kanto_misty: 'staryu',
  kanto_lt_surge: 'pikachu',
  kanto_erika: 'oddish',
  kanto_koga: 'koffing',
  kanto_sabrina: 'abra',
  kanto_blaine: 'growlithe',
  kanto_giovanni: 'rhyhorn',
  kanto_lorelei: 'lapras',
  kanto_bruno: 'machop',
  kanto_agatha: 'gastly',
  kanto_lance: 'dratini',
  kanto_prof_oak: 'bulbasaur',
  // Johto
  johto_falkner: 'pidgey',
  johto_bugsy: 'scyther',
  johto_whitney: 'miltank',
  johto_morty: 'gastly',
  johto_chuck: 'poliwag',
  johto_jasmine: 'steelix',
  johto_pryce: 'swinub',
  johto_clair: 'horsea',
  johto_will: 'natu',
  johto_koga: 'zubat',
  johto_bruno: 'machop',
  johto_karen: 'houndour',
  johto_lance: 'dratini',
  // Hoenn
  hoenn_roxanne: 'nosepass',
  hoenn_brawly: 'makuhita',
  hoenn_wattson: 'magnemite',
  hoenn_flannery: 'torkoal',
  hoenn_norman: 'slakoth',
  hoenn_winona: 'swablu',
  hoenn_liza: 'solrock',
  hoenn_juan: 'horsea',
  hoenn_sidney: 'absol',
  hoenn_phoebe: 'duskull',
  hoenn_glacia: 'snorunt',
  hoenn_drake: 'bagon',
  hoenn_wallace: 'feebas',
  hoenn_steven: 'beldum',
  // Sinnoh
  sinnoh_roark: 'cranidos',
  sinnoh_gardenia: 'roselia',
  sinnoh_maylene: 'riolu',
  sinnoh_crasher_wake: 'buizel',
  sinnoh_fantina: 'misdreavus',
  sinnoh_byron: 'shieldon',
  sinnoh_candice: 'snover',
  sinnoh_volkner: 'shinx',
  sinnoh_aaron: 'skorupi',
  sinnoh_bertha: 'hippopotas',
  sinnoh_flint: 'chimchar',
  sinnoh_lucian: 'bronzor',
  sinnoh_cynthia: 'gible',
  // Unova
  unova_cress: 'panpour',
  unova_chili: 'pansear',
  unova_cilan: 'pansage',
  unova_lenora: 'lillipup',
  unova_burgh: 'sewaddle',
  unova_elesa: 'blitzle',
  unova_clay: 'drilbur',
  unova_skyla: 'ducklett',
  unova_brycen: 'cubchoo',
  unova_drayden: 'axew',
  unova_roxie: 'venipede',
  unova_marlon: 'frillish',
  unova_shauntal: 'litwick',
  unova_marshal: 'timburr',
  unova_grimsley: 'pawniard',
  unova_caitlin: 'solosis',
  unova_alder: 'larvesta',
  unova_iris: 'axew',
  // Kalos
  kalos_viola: 'surskit',
  kalos_grant: 'tyrunt',
  kalos_korrina: 'riolu',
  kalos_ramos: 'skiddo',
  kalos_clemont: 'helioptile',
  kalos_valerie: 'sylveon',
  kalos_olympia: 'espurr',
  kalos_wulfric: 'bergmite',
  kalos_malva: 'fletchling',
  kalos_siebold: 'binacle',
  kalos_wikstrom: 'honedge',
  kalos_drasna: 'noibat',
  kalos_diantha: 'ralts',
  // Alola
  alola_hala: 'crabrawler',
  alola_olivia: 'rockruff',
  alola_nanu: 'meowthalola',
  alola_hapu: 'mudbray',
  alola_ilima: 'yungoos',
  alola_lana: 'wishiwashi',
  alola_kiawe: 'salandit',
  alola_mallow: 'bounsweet',
  alola_sophocles: 'togedemaru',
  alola_acerola: 'sandygast',
  alola_mina: 'cutiefly',
  alola_kahili: 'pikipek',
  alola_molayne: 'diglettalola',
  alola_prof_kukui: 'rockruff',
  // Galar
  galar_milo: 'gossifleur',
  galar_nessa: 'chewtle',
  galar_kabu: 'sizzlipede',
  galar_bea: 'machop',
  galar_allister: 'gastly',
  galar_opal: 'milcery',
  galar_gordie: 'rolycoly',
  galar_melony: 'lapras',
  galar_piers: 'zigzagoongalar',
  galar_raihan: 'duraludon',
  galar_leon: 'charmander',
  // Paldea
  paldea_katy: 'nymble',
  paldea_brassius: 'smoliv',
  paldea_iono: 'tadbulb',
  paldea_kofu: 'veluza',
  paldea_larry: 'dunsparce',
  paldea_ryme: 'greavard',
  paldea_tulip: 'flittle',
  paldea_grusha: 'cetoddle',
  paldea_rika: 'wooper',
  paldea_poppy: 'tinkatink',
  paldea_larry_2: 'starly',
  paldea_hassel: 'frigibax',
  paldea_geeta: 'glimmet',
  // Rogue Protagonists
  rogue_red: 'pikachu',
  rogue_leaf: 'bulbasaur',
  rogue_ethan: 'cyndaquil',
  rogue_lyra: 'chikorita',
  rogue_brendan: 'treecko',
  rogue_may: 'torchic',
  rogue_lucas: 'turtwig',
  rogue_dawn: 'piplup',
  rogue_cynthia: 'gible',
};

/**
 * Fallback type affinities for CLASS_ROUTE trainers whose typeAssignment is NONE,
 * mirroring GBA Emerald Rogue trainer class theming.
 */
const ROUTE_CLASS_TYPE_FALLBACK: Record<string, string[]> = {
  TRAINER_CLASS_KINDLER: ['Fire'],
  TRAINER_CLASS_TUBER_M: ['Water'],
  TRAINER_CLASS_TUBER_F: ['Water'],
  TRAINER_CLASS_EXPERT: ['Fighting'],
  TRAINER_CLASS_TRIATHLETE: ['Electric', 'Water'],
  TRAINER_CLASS_BEAUTY: ['Fairy', 'Water'],
  TRAINER_CLASS_TEAM_ROCKET: ['Poison', 'Dark'],
  TRAINER_CLASS_BUG_CATCHER: ['Bug'],
  TRAINER_CLASS_FISHERMAN: ['Water'],
  TRAINER_CLASS_HIKER: ['Rock', 'Ground'],
  TRAINER_CLASS_BIRD_KEEPER: ['Flying'],
  TRAINER_CLASS_BLACK_BELT: ['Fighting'],
  TRAINER_CLASS_HEX_MANIAC: ['Ghost'],
  TRAINER_CLASS_PSYCHIC: ['Psychic'],
  TRAINER_CLASS_DRAGON_TAMER: ['Dragon'],
  TRAINER_CLASS_RUIN_MANIAC: ['Rock', 'Ground'],
  TRAINER_CLASS_BIKER: ['Poison'],
};

const ROUTE_CLASS_TITLE_ZH: Record<string, string> = {
  TRAINER_CLASS_BUG_CATCHER: '捕虫少年',
  TRAINER_CLASS_FISHERMAN: '垂钓者',
  TRAINER_CLASS_HIKER: '登山男',
  TRAINER_CLASS_BIRD_KEEPER: '养鸟人',
  TRAINER_CLASS_BLACK_BELT: '空手道王',
  TRAINER_CLASS_HEX_MANIAC: '灵异迷',
  TRAINER_CLASS_PSYCHIC: '超能力者',
  TRAINER_CLASS_DRAGON_TAMER: '驯龙师',
  TRAINER_CLASS_RUIN_MANIAC: '遗迹狂',
  TRAINER_CLASS_BIKER: '暴走族',
  TRAINER_CLASS_KINDLER: '玩火艺人',
  TRAINER_CLASS_BEAUTY: '大姐姐',
  TRAINER_CLASS_EXPERT: '达人',
  TRAINER_CLASS_COOLTRAINER: '精英训练家',
  TRAINER_CLASS_PKMN_BREEDER: '培育家',
};

export function resolveRouteTrainerPreferredTypes(trainer?: TrainerDefinition | null): string[] {
  if (!trainer) return [];
  const direct = normalizeDexTypeName(trainer.typeAssignment);
  if (direct) return [direct];
  return ROUTE_CLASS_TYPE_FALLBACK[trainer.trainerClass] ?? [];
}

/**
 * Authentic Emerald Rogue 2.0 Boss Opening Weather / Terrain
 * (mirrors Rogue_GetTrainerWeather in src/rogue_trainers.c:295-319 & gRogueTypeWeatherTable in src/data/rogue_trainers.h:11-35).
 */
export function resolveBossInitialEnvironment(
  specialtyType: string | undefined,
  difficulty: DifficultyPreset,
  stage: number
): { initialWeather?: string; initialTerrain?: string; weatherLabelZh?: string } {
  if (!specialtyType) return {};
  if (difficulty === 'EASY') return {};
  if (difficulty === 'AVERAGE' && stage < 4) return {};

  switch (specialtyType) {
    case 'Fire':
      return { initialWeather: 'sunnyday', weatherLabelZh: '大晴天' };
    case 'Water':
      return { initialWeather: 'raindance', weatherLabelZh: '下雨' };
    case 'Rock':
    case 'Ground':
    case 'Steel':
      return { initialWeather: 'sandstorm', weatherLabelZh: '沙暴' };
    case 'Ice':
      return { initialWeather: 'hail', weatherLabelZh: '冰雹' };
    case 'Grass':
      return { initialTerrain: 'grassyterrain', weatherLabelZh: '青草场地' };
    case 'Electric':
      return { initialTerrain: 'electricterrain', weatherLabelZh: '电气场地' };
    case 'Psychic':
      return { initialTerrain: 'psychicterrain', weatherLabelZh: '精神场地' };
    case 'Fairy':
      return { initialTerrain: 'mistyterrain', weatherLabelZh: '薄雾场地' };
    default:
      return {};
  }
}

/**
 * Evolves a base species along its real @pkmn/dex evolutionary chain to match
 * the target stage & level (used for persistent Rival growth & Boss signature Aces).
 */
export function evolveSpeciesForStage(
  baseSpeciesId: string,
  targetLevel: number,
  stage: number,
  genLimit?: number,
  opts?: { patchMode?: boolean; rng?: () => number }
): Species | null {
  let cur = Dex.species.get(baseSpeciesId);
  if (!cur.exists) return null;
  // Allow high-level starts (e.g. Gauntlet Stage 0 Lv.50) to evolve by level instead of forcing stage <= 1 => 0 steps
  const levelSteps = targetLevel >= 36 ? 2 : targetLevel >= 28 ? 1 : 0;
  const stageSteps = stage <= 1 ? 0 : stage <= 4 ? 1 : 2;
  const maxSteps = Math.max(stageSteps, levelSteps);
  let steps = 0;

  while (steps < maxSteps && cur.evos && cur.evos.length > 0) {
    const candidates = cur.evos
      .map((name) => Dex.species.get(name))
      .filter((s) => s.exists && isSimBattleSpecies(s.id) && !s.isNonstandard && (!genLimit || s.gen <= genLimit));
    if (candidates.length === 0) break;
    const next =
      candidates.length > 1 && opts?.rng
        ? candidates[Math.min(candidates.length - 1, Math.floor(opts.rng() * candidates.length))]
        : candidates[0];
    let patchEvoLevel: number | undefined;
    if (opts?.patchMode) {
      const patchSp = getRawPatchModeSpecies(cur.id);
      const matched = patchSp?.ev?.find((e) => e.to === next.id && typeof e.lvl === 'number');
      if (matched?.lvl) patchEvoLevel = matched.lvl;
    }
    const reqLevel = patchEvoLevel ?? next.evoLevel ?? (steps === 0 ? 18 : 36);
    if (targetLevel >= reqLevel || stage >= (steps === 0 ? 3 : 6)) {
      cur = next;
      steps += 1;
    } else {
      break;
    }
  }
  return cur;
}

const COUNTER_TYPE_MAP: Record<string, string[]> = {
  Fire: ['Water', 'Rock', 'Ground'],
  Water: ['Grass', 'Electric'],
  Grass: ['Fire', 'Flying', 'Ice'],
  Electric: ['Ground'],
  Normal: ['Fighting'],
  Rock: ['Water', 'Grass', 'Fighting'],
  Ground: ['Water', 'Grass', 'Ice'],
  Fighting: ['Flying', 'Psychic', 'Fairy'],
  Psychic: ['Dark', 'Ghost', 'Bug'],
  Ghost: ['Dark', 'Ghost'],
  Dark: ['Fighting', 'Fairy', 'Bug'],
  Dragon: ['Ice', 'Fairy', 'Dragon'],
  Steel: ['Fire', 'Fighting', 'Ground'],
  Ice: ['Fire', 'Fighting', 'Rock'],
  Bug: ['Fire', 'Flying', 'Rock'],
  Poison: ['Ground', 'Psychic'],
  Flying: ['Electric', 'Rock', 'Ice'],
  Fairy: ['Steel', 'Poison'],
};

/**
 * Authentic Emerald Rogue 2.0 Key Trainer Specialty Poké Ball mapping
 * (mirrors Rogue_GetTrainerPokeballId in src/rogue_trainers.c:454-511).
 */
export function getAuthenticTrainerPokeballSlug(specialtyType?: string): string {
  switch (specialtyType) {
    case 'Bug':
      return 'net-ball';
    case 'Dragon':
      return 'master-ball';
    case 'Fighting':
      return 'ultra-ball';
    case 'Fire':
      return 'repeat-ball';
    case 'Flying':
      return 'premier-ball';
    case 'Grass':
      return 'nest-ball';
    case 'Water':
      return 'dive-ball';
    case 'Ice':
      return 'great-ball';
    case 'Rock':
      return 'timer-ball';
    case 'Fairy':
      return 'love-ball';
    case 'Ghost':
    case 'Dark':
      return 'dusk-ball';
    case 'Steel':
      return 'heavy-ball';
    case 'Psychic':
      return 'dream-ball';
    case 'Electric':
      return 'quick-ball';
    case 'Ground':
      return 'friend-ball';
    case 'Poison':
      return 'moon-ball';
    default:
      return 'luxury-ball';
  }
}

export function getAuthenticTrainerPokeballId(specialtyType?: string): PokeballId {
  switch (specialtyType) {
    case 'Dragon':
      return 'master-ball';
    case 'Fighting':
      return 'ultra-ball';
    case 'Ice':
      return 'great-ball';
    case 'Rock':
      return 'timer-ball';
    case 'Ghost':
    case 'Dark':
      return 'dusk-ball';
    case 'Electric':
      return 'quick-ball';
    default:
      return 'poke-ball';
  }
}

/**
 * Pre-generates a full authentic Emerald Rogue 2.0 Run Trainer Plan at embark:
 * 1. Persistent Rival trainer ID + 4-stage encounter schedule + shiny flag (rogue_trainers.c:1150-1193)
 * 2. Persistent 6-mon Rival base-species roster (slot 0 counters player starter; evolves over stages)
 * 3. Persistent Evil Team Boss trainer ID for the active team (rogue_trainers.c:1207-1215)
 * 4. Pre-assigned 14-stage Boss lineup [0..13] with strict Gym 1–8 trainer & type deduplication
 *    (mirrors Rogue_ChooseBossTrainersForNewAdventure in src/rogue_trainers.c:1065-1149).
 */
export function createRunTrainerPlan(params: {
  seed: string;
  pokedexVariant?: string;
  starterSpeciesId?: string;
  evilTeamId?: string;
  rainbowMode?: boolean;
}): {
  rivalTrainerId: string;
  rivalBaseSpeciesIds: string[];
  rivalEncounterStages: number[];
  rivalHasShiny: boolean;
  teamBossTrainerId: string;
  bossTrainerIds: string[];
} {
  const rng = createEncounterRng(`${params.seed}-run-trainer-plan`);
  const variant = getPokedexVariantByKey(params.pokedexVariant);
  const pools = getVariantSpeciesPools(variant.key);
  const isModernAllGen = variant.regionKey === 'ROGUE';
  const isRainbowOrder = Boolean(params.rainbowMode);
  const regionalFlag = isModernAllGen ? '' : `REGION_${variant.regionKey}`;

  // 1. Choose 1 persistent Rival for the entire run + shiny chance + 4-stage encounter schedule
  // In Modern Rogue or Rainbow Mode, exclude MISC_RAINBOW_EXCLUDE (prevents lock onto rogue_pokabbie).
  const allRivals = TRAINERS.filter((t) => t.trainerFlags.includes('CLASS_RIVAL'));
  const rainbowRivals = allRivals.filter((t) => !t.trainerFlags.includes('MISC_RAINBOW_EXCLUDE'));
  const rivalPool = (isModernAllGen || isRainbowOrder) && rainbowRivals.length > 0 ? rainbowRivals : allRivals;
  const regionalRivals = regionalFlag ? rivalPool.filter((t) => t.trainerFlags.includes(regionalFlag)) : [];
  const pickedRival =
    regionalRivals.length > 0
      ? pickFrom(regionalRivals, rng)
      : rivalPool.length > 0
        ? pickFrom(rivalPool, rng)
        : null;
  const rivalTrainerId = pickedRival?.id ?? 'hoenn_wally';
  const rivalHasShiny = rng() < 0.2;

  // Authentic GBA rivalEncounterDifficulties[4] (rogue_trainers.c:1171-1193)
  // ROGUE_GYM_MID_DIFFICULTY = 4, ROGUE_ELITE_START_DIFFICULTY = 8
  const firstStage = rng() < 0.5 ? 0 : 1;
  const twoMidEncounters = rng() < 0.25;
  const mid1 = twoMidEncounters ? 3 + Math.floor(rng() * 2) : 3 + Math.floor(rng() * 3);
  const mid2 = twoMidEncounters ? 5 + Math.floor(rng() * 2) : mid1;
  const finalPreElite = rng() < 0.5 ? 7 : 8;
  const rivalEncounterStages = Array.from(new Set([firstStage, mid1, mid2, finalPreElite])).sort((a, b) => a - b);

  // 1b. Persistent Evil Team Boss (rogue_trainers.c:1207-1215)
  const teamMeta = getEvilTeamById(params.evilTeamId);
  const teamBossPool = TRAINERS.filter(
    (t) => t.region === teamMeta.id && t.trainerFlags.includes('CLASS_TEAM_BOSS')
  );
  const teamBossTrainerId =
    teamBossPool.length > 0 ? pickFrom(teamBossPool, rng).id : `${teamMeta.id.toLowerCase()}_boss`;

  // 2. Build persistent 6-mon base-species roster for the Rival
  const baseEvolvable = pools.allRegular.filter(
    (s) => !s.prevo && Boolean(s.evos?.length) && !isLegendaryOrMythicalSpecies(s)
  );
  const rosterPool = baseEvolvable.length >= 12 ? baseEvolvable : pools.allRegular;
  const starterDex = params.starterSpeciesId ? Dex.species.get(params.starterSpeciesId) : null;
  const counterTypes = starterDex?.exists ? (COUNTER_TYPE_MAP[starterDex.types[0]] ?? []) : [];

  const rivalBaseList: Species[] = [];
  const usedBaseIds = new Set<string>(params.starterSpeciesId ? [params.starterSpeciesId] : []);
  const usedPrimaryTypes = new Set<string>();

  if (counterTypes.length > 0) {
    const counterCandidates = rosterPool.filter(
      (s) => !usedBaseIds.has(s.id) && s.types.some((t) => counterTypes.includes(t))
    );
    if (counterCandidates.length > 0) {
      const counterSp = pickFrom(counterCandidates, rng);
      rivalBaseList.push(counterSp);
      usedBaseIds.add(counterSp.id);
      usedPrimaryTypes.add(counterSp.types[0]);
    }
  }

  let guard = 0;
  while (rivalBaseList.length < 6 && guard++ < 120) {
    const sp = pickFrom(rosterPool, rng);
    if (usedBaseIds.has(sp.id)) continue;
    if (usedPrimaryTypes.has(sp.types[0]) && guard < 70) continue;
    rivalBaseList.push(sp);
    usedBaseIds.add(sp.id);
    usedPrimaryTypes.add(sp.types[0]);
  }
  const rivalBaseSpeciesIds = rivalBaseList.map((s) => s.id);

  // 3. Pre-assign 14-stage Bosses [0..13]
  //    - Rainbow Mode (GBA TRAINER_ORDER_RAINBOW): Gym Leaders + Elite Four + Champions shuffled across [0..12]
  //      with global cross-stage ID & specialty-type deduplication (no history reset between tiers).
  //    - Standard Mode: Gym 1..8, pure Elite Four 1..4 (cross-deduped with Gyms), Champion 12, Rival 13.
  const bossTrainerIds: string[] = [];
  const usedGymIds = new Set<string>();
  const usedGymTypes = new Set<string>();
  const usedEliteIds = new Set<string>();
  const usedEliteTypes = new Set<string>();
  const isPureEliteTrainer = (t: TrainerDefinition) =>
    !t.classFlags.some((f) => f.startsWith('BOSS_GYM_'));

  if (isRainbowOrder) {
    const rainbowPool = TRAINERS.filter(
      (t) =>
        t.trainerFlags.includes('CLASS_BOSS') &&
        t.region !== 'ROGUE' &&
        !t.trainerFlags.includes('MISC_RAINBOW_EXCLUDE')
    );
    const usedRainbowIds = new Set<string>();
    const usedRainbowTypes = new Set<string>();
    const getRainbowTypeGroup = (t: TrainerDefinition): string =>
      normalizeDexTypeName(t.typeAssignment) ?? 'NONE';

    const pickRainbowFrom = (pool: TrainerDefinition[]): TrainerDefinition | null => {
      const strict = pool.filter(
        (t) => !usedRainbowIds.has(t.id) && !usedRainbowTypes.has(getRainbowTypeGroup(t))
      );
      if (strict.length > 0) return pickFrom(strict, rng);
      const uniqueId = pool.filter((t) => !usedRainbowIds.has(t.id));
      if (uniqueId.length > 0) return pickFrom(uniqueId, rng);
      return null;
    };

    const regionalRainbowPool = regionalFlag
      ? rainbowPool.filter((t) => t.trainerFlags.includes(regionalFlag))
      : [];
    const regionalRainbowWithChamps = regionalFlag
      ? TRAINERS.filter(
          (t) =>
            t.trainerFlags.includes('CLASS_BOSS') &&
            t.trainerFlags.includes(regionalFlag) &&
            t.region !== 'ROGUE'
        )
      : [];

    for (let stage = 0; stage < 14; stage++) {
      if (stage === 13) {
        bossTrainerIds.push(rivalTrainerId);
        continue;
      }
      const chosen =
        (regionalRainbowPool.length > 0 ? pickRainbowFrom(regionalRainbowPool) : null) ??
        (regionalRainbowWithChamps.length > 0 ? pickRainbowFrom(regionalRainbowWithChamps) : null) ??
        pickRainbowFrom(rainbowPool) ??
        pickFrom(rainbowPool, rng);

      bossTrainerIds.push(chosen.id);
      usedRainbowIds.add(chosen.id);
      usedRainbowTypes.add(getRainbowTypeGroup(chosen));
    }

    return {
      rivalTrainerId,
      rivalBaseSpeciesIds,
      rivalEncounterStages,
      rivalHasShiny,
      teamBossTrainerId,
      bossTrainerIds,
    };
  }

  for (let stage = 0; stage < 14; stage++) {
    // Authentic GBA rogue_trainers.c:1076-1079 — Stage 13 (True Final Boss) is ALWAYS the persistent Rival
    if (stage === 13) {
      bossTrainerIds.push(rivalTrainerId);
      continue;
    }

    const isGymStage = stage < 8;
    const isEliteStage = stage >= 8 && stage < 12;
    const targetClassFlag =
      isGymStage ? `BOSS_GYM_${stage + 1}` : isEliteStage ? `BOSS_ELITE_${stage - 7}` : 'BOSS_CHAMP';

    let candidates = TRAINERS.filter((t) => {
      if (!t.trainerFlags.includes('CLASS_BOSS')) return false;
      // Exclude untyped REGION_ROGUE protagonists from typed Gym 1-8 & Elite 4 slots
      // so Gym Leaders & Elite Four always showcase authentic monotype specialists.
      if (stage < 12 && t.region === 'ROGUE' && (!t.typeAssignment || t.typeAssignment === 'NONE')) {
        return false;
      }
      if (isEliteStage) {
        return t.classFlags.includes(targetClassFlag) || t.classFlags.includes('BOSS_ANY_ELITE');
      }
      return t.classFlags.includes(targetClassFlag);
    });
    if (candidates.length === 0) {
      candidates = TRAINERS.filter((t) => t.trainerFlags.includes('CLASS_BOSS'));
    }

    const idHistory = isGymStage ? usedGymIds : usedEliteIds;
    const typeHistory = isGymStage ? usedGymTypes : usedEliteTypes;

    const filterUnusedInTier = (list: TrainerDefinition[], strictCrossTierIds: boolean, strictTypes: boolean) =>
      list.filter((t) => {
        if (idHistory.has(t.id)) return false;
        if (strictCrossTierIds && isEliteStage && usedGymIds.has(t.id)) return false;
        if (strictTypes) {
          const ty = normalizeDexTypeName(t.typeAssignment);
          if (ty && typeHistory.has(ty)) return false;
        }
        return true;
      });

    const pickFromPool = (pool: TrainerDefinition[]): TrainerDefinition | null => {
      if (pool.length === 0) return null;
      if (isEliteStage) {
        // Prefer pure Elite Four members over dual-tagged Gym+Elite leaders (Galar/Alola)
        const pure = pool.filter(isPureEliteTrainer);
        if (pure.length > 0) return pickFrom(pure, rng);
      }
      return pickFrom(pool, rng);
    };

    let chosen: TrainerDefinition | null = null;

    // Orthodox Generation modes (Gen 1-9): strictly honor regional trainers (100% regional when available)
    if (regionalFlag) {
      const regionalAll = candidates.filter((t) => t.trainerFlags.includes(regionalFlag));
      chosen =
        pickFromPool(filterUnusedInTier(regionalAll, true, true)) ??
        pickFromPool(filterUnusedInTier(regionalAll, false, true)) ??
        pickFromPool(filterUnusedInTier(regionalAll, false, false));

      // Gym fallback within the same region (e.g. regions with fewer than 8 numbered slot matches)
      if (!chosen && isGymStage) {
        const anyRegionalGym = TRAINERS.filter(
          (t) =>
            t.trainerFlags.includes('CLASS_BOSS') &&
            t.trainerFlags.includes(regionalFlag) &&
            t.classFlags.some((f) => f.startsWith('BOSS_GYM_'))
        );
        chosen =
          pickFromPool(filterUnusedInTier(anyRegionalGym, false, true)) ??
          pickFromPool(filterUnusedInTier(anyRegionalGym, false, false));
      }
    }

    // Modern Rogue (all-gen) or regional pool exhaustion fallback
    if (!chosen) {
      chosen =
        pickFromPool(filterUnusedInTier(candidates, true, true)) ??
        (isGymStage
          ? pickFromPool(
              filterUnusedInTier(
                TRAINERS.filter(
                  (t) =>
                    t.trainerFlags.includes('CLASS_BOSS') &&
                    !(t.region === 'ROGUE' && (!t.typeAssignment || t.typeAssignment === 'NONE')) &&
                    t.classFlags.some((f) => f.startsWith('BOSS_GYM_'))
                ),
                false,
                true
              )
            )
          : null) ??
        pickFromPool(filterUnusedInTier(candidates, true, false)) ??
        pickFromPool(filterUnusedInTier(candidates, false, true)) ??
        pickFromPool(filterUnusedInTier(candidates, false, false)) ??
        pickFrom(candidates, rng);
    }

    bossTrainerIds.push(chosen.id);
    idHistory.add(chosen.id);
    const chosenType = normalizeDexTypeName(chosen.typeAssignment);
    if (chosenType) typeHistory.add(chosenType);
  }

  return {
    rivalTrainerId,
    rivalBaseSpeciesIds,
    rivalEncounterStages,
    rivalHasShiny,
    teamBossTrainerId,
    bossTrainerIds,
  };
}

function selectTypedSpeciesTeam(opts: {
  pokedexVariant?: string;
  stage: number;
  teamSize: number;
  preferredTypes: string[];
  isBoss: boolean;
  rng: () => number;
}): Species[] {
  const { pokedexVariant, stage, teamSize, preferredTypes, isBoss, rng } = opts;
  const variant = getPokedexVariantByKey(pokedexVariant);
  const pools = getVariantSpeciesPools(variant.key);

  const stagePool = getStageRegularPool(pools, isBoss ? Math.min(13, stage + 1) : stage, isBoss ? 'TOUGH' : 'AVERAGE');
  const typeSet = new Set(preferredTypes);

  let typedCandidates =
    typeSet.size > 0 ? stagePool.filter((s) => s.types.some((t) => typeSet.has(t))) : [...stagePool];

  // Expand to full variant regular pool if stage-filtered typed pool is small
  if (typeSet.size > 0 && typedCandidates.length < teamSize) {
    typedCandidates = pools.allRegular.filter((s) => s.types.some((t) => typeSet.has(t)));
  }

  // Expand to National Dex up to genLimit if regional dex lacks enough mons of that type (e.g. Kanto Dragon/Ice)
  if (typeSet.size > 0 && typedCandidates.length < teamSize) {
    const natPool = getAllBattleCompatibleSpecies(Math.min(9, variant.genLimit)).filter(
      (s) =>
        s.types.some((t) => typeSet.has(t)) &&
        (stage <= 2 ? s.bst <= 480 : stage <= 6 ? s.bst >= 380 : !s.evos?.length && s.bst >= 450)
    );
    const mergedIds = new Set(typedCandidates.map((s) => s.id));
    for (const sp of natPool) {
      if (!mergedIds.has(sp.id)) {
        mergedIds.add(sp.id);
        typedCandidates.push(sp);
      }
    }
  }

  const chosen: Species[] = [];
  const usedIds = new Set<string>();

  // Pure specialty monotype for typed Gym Leaders & Elite Four (no off-type random wildcard pollution)
  const typedTargetCount = typeSet.size > 0 ? teamSize : 0;

  // Sort typed candidates ascending by BST so the last picked slot can be the highest-BST Ace
  const workingTyped = [...typedCandidates];
  while (chosen.length < typedTargetCount && workingTyped.length > 0) {
    const sp = pickFrom(workingTyped, rng);
    if (!usedIds.has(sp.id)) {
      usedIds.add(sp.id);
      chosen.push(sp);
    }
    workingTyped.splice(workingTyped.indexOf(sp), 1);
  }

  const fallbackPool = stagePool.filter((s) => !usedIds.has(s.id));
  while (chosen.length < teamSize && fallbackPool.length > 0) {
    const sp = pickFrom(fallbackPool, rng);
    usedIds.add(sp.id);
    chosen.push(sp);
    fallbackPool.splice(fallbackPool.indexOf(sp), 1);
  }

  // Put highest-BST mon at the end as the trainer's Ace
  chosen.sort((a, b) => a.bst - b.bst);
  return chosen;
}

/**
 * Monotonic Route Trainer level curve (fixes CALM <= AVERAGE <= TOUGH inversion across all stages & Gauntlet Stage 0):
 * - Stage 0: scales cleanly with levelCap/softCap (standard cap 15 -> CALM 7 / AVG 9 / TOUGH 11; Gauntlet cap 55 -> CALM 47 / AVG 50 / TOUGH 52)
 * - Stage 1..13: prevCap..softCap monotonic progression so TOUGH is ALWAYS >= AVERAGE >= CALM
 */
export function calculateAuthenticRouteTrainerLevel(opts: {
  stage: number;
  levelCap: number;
  softLevelCap?: number;
  subType?: string;
  diffBonus?: number;
}): number {
  const { stage, levelCap, subType, diffBonus = 0 } = opts;
  const softCap = Math.min(levelCap, opts.softLevelCap ?? levelCap);
  let startLvl: number;
  let highLvl: number;

  if (stage <= 0) {
    startLvl = Math.max(5, Math.min(softCap - 3, levelCap - 8));
    highLvl = Math.max(startLvl + 2, Math.min(levelCap, softCap - 1));
  } else {
    const prevStage = stage - 1;
    const prevCap =
      prevStage < 8
        ? 15 + prevStage * 10
        : prevStage < 12
          ? 85 + (prevStage - 7) * 3
          : 100;
    startLvl = Math.min(prevCap, softCap);
    highLvl = Math.max(startLvl, softCap);
  }

  const span = Math.max(0, highLvl - startLvl);
  const calmLvl = startLvl;
  const avgLvl = span <= 1 ? highLvl : Math.round(startLvl + span * 0.5);
  const toughLvl = span === 0 ? Math.min(levelCap, highLvl) : Math.max(avgLvl + (span >= 2 ? 1 : 0), highLvl - (span >= 6 ? 1 : 0));

  let base: number;
  if (subType === 'CALM') {
    base = calmLvl;
  } else if (subType === 'TOUGH') {
    base = Math.min(levelCap, toughLvl);
  } else {
    base = Math.min(levelCap, avgLvl);
  }

  return Math.max(5, Math.min(100, base + diffBonus));
}

export function calculateAuthenticRivalLevel(softLevelCap: number, diffBonus = 0, hardCap = 100): number {
  const cap = Math.max(6, Math.min(100, Math.floor(hardCap)));
  return Math.max(6, Math.min(cap, softLevelCap + Math.min(0, diffBonus)));
}

export interface TrainerEncounterParams {
  seed: string;
  /** Independent seed for the standard campaign's Gym 4 second slot. */
  gymFourSecondSlotSeed?: string;
  pokedexVariant?: string;
  evilTeamId?: string;
  teamBossTrainerId?: string;
  rivalTrainerId?: string;
  rivalBaseSpeciesIds?: string[];
  rivalHasShiny?: boolean;
  bossTrainerId?: string;
  stage: number;
  levelCap: number;
  softLevelCap?: number;
  subType?: string;
  diffBonus: number;
  difficulty?: DifficultyPreset;
  roomType: 'BOSS' | 'TEAM_HIDEOUT' | 'BATTLE_SIM' | 'ROUTE_TRAINER' | 'RIVAL';
  hideoutRole?: 'GRUNT' | 'ADMIN' | 'LEADER';
  teamSizeOverride?: number;
  doubles: boolean;
  patchMode?: boolean;
}

export function generateTrainerEncounter(params: TrainerEncounterParams): {
  kind: 'TRAINER' | 'BOSS';
  enemyName: string;
  enemyTeam: RogueMonInstance[];
  trainerSprite: string;
  specialtyType?: string;
  trainerPokeballSlug?: string;
  initialWeather?: string;
  initialTerrain?: string;
  weatherLabelZh?: string;
  introZh?: string;
} {
  const rng = createEncounterRng(params.seed);
  const variant = getPokedexVariantByKey(params.pokedexVariant);
  const difficulty: DifficultyPreset = params.difficulty ?? 'AVERAGE';

  if (params.roomType === 'TEAM_HIDEOUT') {
    const teamMeta = getEvilTeamById(params.evilTeamId);
    const hideoutRole: 'GRUNT' | 'ADMIN' | 'LEADER' =
      params.hideoutRole ?? (params.stage >= 5 ? 'LEADER' : 'ADMIN');
    const isLeaderFight = hideoutRole === 'LEADER';
    const isAdminFight = hideoutRole === 'ADMIN';
    const isKeyFight = isLeaderFight || isAdminFight;

    const leaderPool = TRAINERS.filter(
      (t) => t.region === teamMeta.id && t.trainerFlags.includes('CLASS_TEAM_BOSS')
    );
    const pickedTrainer = isLeaderFight
      ? (params.teamBossTrainerId ? TRAINERS.find((t) => t.id === params.teamBossTrainerId) ?? null : null) ??
        (leaderPool.length > 0 ? pickFrom(leaderPool, rng) : null)
      : null;

    const teamSize =
      params.teamSizeOverride ??
      calculateAuthenticTrainerTeamSize({
        difficulty,
        stage: params.stage,
        role: isKeyFight ? 'TEAM_BOSS' : 'ROUTE',
        doubles: params.doubles,
        rng,
      });
    const speciesList = selectTypedSpeciesTeam({
      pokedexVariant: params.pokedexVariant,
      stage: params.stage,
      teamSize,
      preferredTypes: teamMeta.preferredTypes,
      isBoss: isKeyFight,
      rng,
    });

    const fixedIv = calculateAuthenticTrainerFixedIv({
      difficulty,
      stage: params.stage,
      isKeyTrainer: isKeyFight,
    });
    // Authentic GBA: Grunts use TOUGH route pacing (-3), Admins (-2), Leaders (-1) and clamp at 100 matching BOSS
    const baseLvl = Math.max(
      6,
      (params.softLevelCap ?? params.levelCap) +
        (isLeaderFight ? -1 : isAdminFight ? -2 : -3) +
        params.diffBonus
    );
    const hideoutScratch = createHeldItemScratch();
    const enemyTeam = speciesList.map((sp, idx) => {
      const isAce = idx === speciesList.length - 1;
      const aceShiny = isKeyFight && isAce && rng() < 0.2;
      return buildTrainerMonWithCompetitiveSet({
        sp,
        level: Math.min(100, baseLvl + (isAce ? (isLeaderFight ? 2 : 1) : 0)),
        difficulty,
        stage: params.stage,
        isKeyTrainer: isKeyFight,
        monIndex: idx,
        totalMonCount: speciesList.length,
        doubles: params.doubles,
        isToughRoute: !isKeyFight,
        fixedIv,
        shiny: aceShiny,
        scratch: hideoutScratch,
        patchMode: Boolean(params.patchMode),
        rng,
      });
    });

    const allowLeaderEnv =
      isLeaderFight &&
      difficulty !== 'EASY' &&
      (difficulty !== 'AVERAGE' || params.stage >= 4);

    return {
      kind: isKeyFight ? 'BOSS' : 'TRAINER',
      enemyName: isLeaderFight
        ? `${teamMeta.nameZh}首领 · ${pickedTrainer?.nameZh ?? teamMeta.leaderNameZh}`
        : isAdminFight
          ? `${teamMeta.nameZh}干部 · ${teamMeta.adminNameZh}`
          : `${teamMeta.nameZh}前哨干员`,
      enemyTeam,
      trainerSprite: isLeaderFight
        ? resolveTrainerSpriteSlug(pickedTrainer, teamMeta.leaderSprite)
        : isAdminFight
          ? teamMeta.adminSprite
          : teamMeta.gruntSprite,
      specialtyType: teamMeta.preferredTypes[0],
      ...(allowLeaderEnv && (teamMeta.leaderWeather || teamMeta.leaderTerrain)
        ? {
            ...(teamMeta.leaderWeather ? { initialWeather: teamMeta.leaderWeather } : {}),
            ...(teamMeta.leaderTerrain ? { initialTerrain: teamMeta.leaderTerrain } : {}),
            weatherLabelZh: teamMeta.leaderWeatherLabelZh,
          }
        : {}),
      introZh: isKeyFight ? teamMeta.leaderIntroZh : teamMeta.gruntIntroZh,
    };
  }

  if (params.roomType === 'ROUTE_TRAINER') {
    const routeTrainers = TRAINERS.filter((t) => t.trainerFlags.includes('CLASS_ROUTE'));
    const picked = routeTrainers.length > 0 ? pickFrom(routeTrainers, rng) : null;
    const preferredTypes = resolveRouteTrainerPreferredTypes(picked);
    const teamSize = calculateAuthenticTrainerTeamSize({
      difficulty,
      stage: params.stage,
      role: 'ROUTE',
      doubles: params.doubles,
      rng,
    });
    const speciesList = selectTypedSpeciesTeam({
      pokedexVariant: params.pokedexVariant,
      stage: params.stage,
      teamSize,
      preferredTypes,
      isBoss: false,
      rng,
    });
    const fixedIv = calculateAuthenticTrainerFixedIv({
      difficulty,
      stage: params.stage,
      isKeyTrainer: false,
    });
    const baseLvl = calculateAuthenticRouteTrainerLevel({
      stage: params.stage,
      levelCap: params.levelCap,
      softLevelCap: params.softLevelCap,
      subType: params.subType,
      diffBonus: params.diffBonus,
    });
    const routeScratch = createHeldItemScratch();
    const isToughRoute = params.subType === 'TOUGH';
    const enemyTeam = speciesList.map((sp, idx) => {
      const isAce = idx === speciesList.length - 1;
      return buildTrainerMonWithCompetitiveSet({
        sp,
        level: Math.min(100, baseLvl + (isAce ? 1 : 0)),
        difficulty,
        stage: params.stage,
        isKeyTrainer: false,
        monIndex: idx,
        totalMonCount: speciesList.length,
        doubles: params.doubles,
        isToughRoute,
        fixedIv,
        scratch: routeScratch,
        patchMode: Boolean(params.patchMode),
        rng,
      });
    });

    const classPrefix = picked ? ROUTE_CLASS_TITLE_ZH[picked.trainerClass] : undefined;
    const displayName = picked
      ? classPrefix
        ? `${classPrefix} · ${picked.nameZh}`
        : picked.nameZh
      : '探索训练家';

    return {
      kind: 'TRAINER',
      enemyName: displayName,
      enemyTeam,
      trainerSprite: resolveTrainerSpriteSlug(picked, 'acetrainer'),
      specialtyType: preferredTypes[0],
    };
  }

  if (params.roomType === 'RIVAL' || (params.roomType === 'BOSS' && params.stage >= 13 && params.rivalTrainerId)) {
    const isFinalBossRival = params.roomType === 'BOSS' && params.stage >= 13;
    const rivalPool = TRAINERS.filter((t) => t.trainerFlags.includes('CLASS_RIVAL'));
    const picked =
      (params.rivalTrainerId ? TRAINERS.find((t) => t.id === params.rivalTrainerId) : null) ??
      (rivalPool.length > 0 ? pickFrom(rivalPool, rng) : null);
    const teamSize = calculateAuthenticTrainerTeamSize({
      difficulty,
      stage: params.stage,
      role: isFinalBossRival ? 'BOSS' : 'RIVAL',
      doubles: params.doubles,
      rng,
    });
    const rivalAceLevel = isFinalBossRival
      ? Math.max(96, Math.min(params.levelCap, params.levelCap + Math.min(0, params.diffBonus)))
      : calculateAuthenticRivalLevel(params.softLevelCap ?? params.levelCap, params.diffBonus, params.levelCap);
    const baseLvl = Math.max(6, rivalAceLevel - 1);

    // Evolve persistent Rival roster for current stage & level
    let speciesList: Species[] = [];
    if (params.rivalBaseSpeciesIds && params.rivalBaseSpeciesIds.length > 0) {
      const evolved = params.rivalBaseSpeciesIds
        .slice(0, teamSize)
        .map((baseId) =>
          evolveSpeciesForStage(baseId, baseLvl, params.stage, variant.genLimit, {
            patchMode: Boolean(params.patchMode),
            rng,
          })
        )
        .filter((s): s is Species => Boolean(s));
      speciesList = evolved;
    }
    if (speciesList.length < teamSize) {
      const fill = selectTypedSpeciesTeam({
        pokedexVariant: params.pokedexVariant,
        stage: params.stage,
        teamSize: teamSize - speciesList.length,
        preferredTypes: [],
        isBoss: true,
        rng,
      });
      const seen = new Set(speciesList.map((s) => s.id));
      for (const sp of fill) {
        if (!seen.has(sp.id)) {
          speciesList.push(sp);
          seen.add(sp.id);
        }
      }
    }
    // Place strongest evolved mon (or rival starter at Stage 13) in Ace slot
    speciesList.sort((a, b) => a.bst - b.bst);

    const fixedIv = calculateAuthenticTrainerFixedIv({
      difficulty,
      stage: params.stage,
      isKeyTrainer: true,
    });
    const rivalSpecialty = speciesList[speciesList.length - 1]?.types[0];
    const rivalBallId = getAuthenticTrainerPokeballId(rivalSpecialty);
    const rivalScratch = createHeldItemScratch();
    const enemyTeam = speciesList.map((sp, idx) => {
      const isAce = idx === speciesList.length - 1;
      return buildTrainerMonWithCompetitiveSet({
        sp,
        level: Math.min(params.levelCap, isAce ? rivalAceLevel : baseLvl),
        difficulty,
        stage: isFinalBossRival ? 13 : params.stage,
        isKeyTrainer: true,
        monIndex: idx,
        totalMonCount: speciesList.length,
        doubles: params.doubles,
        fixedIv,
        shiny: Boolean(params.rivalHasShiny && isAce),
        pokeball: rivalBallId,
        scratch: rivalScratch,
        patchMode: Boolean(params.patchMode),
        rng,
      });
    });

    return {
      kind: isFinalBossRival ? 'BOSS' : 'TRAINER',
      enemyName: isFinalBossRival
        ? `最终劲敌战 · ${picked?.nameZh ?? '劲敌'}`
        : `劲敌 · ${picked?.nameZh ?? '劲敌'}`,
      enemyTeam,
      trainerSprite: resolveTrainerSpriteSlug(picked, 'rival'),
      specialtyType: rivalSpecialty,
      trainerPokeballSlug: getAuthenticTrainerPokeballSlug(rivalSpecialty),
    };
  }

  if (params.roomType === 'BATTLE_SIM') {
    const routeTrainers = TRAINERS.filter(
      (t) => t.trainerFlags.includes('CLASS_RIVAL') || t.trainerFlags.includes('CLASS_ROUTE')
    );
    const picked = routeTrainers.length > 0 ? pickFrom(routeTrainers, rng) : null;
    const teamSize = calculateAuthenticTrainerTeamSize({
      difficulty,
      stage: params.stage,
      role: 'BATTLE_SIM',
      doubles: params.doubles,
      rng,
    });
    // Authentic GBA Battle Sim parity: BOTH player rental & enemy use the EXACT SAME high-tier competitive pool & level!
    const simTierStage = Math.max(6, Math.min(10, params.stage + 3));
    const speciesList = selectTypedSpeciesTeam({
      pokedexVariant: params.pokedexVariant,
      stage: simTierStage,
      teamSize,
      preferredTypes: [],
      isBoss: true,
      rng,
    });
    const simLevel = Math.min(100, Math.max(25, params.levelCap));
    const simScratch = createHeldItemScratch();
    const enemyTeam = speciesList.map((sp, idx) =>
      buildTrainerMonWithCompetitiveSet({
        sp,
        level: simLevel,
        difficulty,
        stage: simTierStage,
        isKeyTrainer: true,
        monIndex: idx,
        totalMonCount: speciesList.length,
        doubles: params.doubles,
        isBattleSim: true,
        fixedIv: 31, // Authentic BATTLE_SIM fixedIV = 31 (rogue_trainers.c:1683-1686)
        scratch: simScratch,
        patchMode: Boolean(params.patchMode),
        rng,
      })
    );

    return {
      kind: 'TRAINER',
      enemyName: `模拟对战 · ${picked?.nameZh ?? '对战老手'}`,
      enemyTeam,
      trainerSprite: resolveTrainerSpriteSlug(picked, 'acetrainer'),
    };
  }

  // BOSS Room: Stage 0..7 = Gym 1..8, Stage 8..11 = Elite 1..4, Stage 12..13 = Champion
  const targetClassFlag =
    params.stage < 8
      ? `BOSS_GYM_${params.stage + 1}`
      : params.stage < 12
        ? `BOSS_ELITE_${params.stage - 7}`
        : 'BOSS_CHAMP';

  // Prefer pre-assigned deduplicated Boss trainer ID from run.bossTrainerIds when available
  let pickedBoss = params.bossTrainerId
    ? TRAINERS.find((t) => t.id === params.bossTrainerId) ?? null
    : null;

  if (!pickedBoss) {
    let bossCandidates = TRAINERS.filter((t) => {
      if (!t.trainerFlags.includes('CLASS_BOSS')) return false;
      if (params.stage < 12 && t.region === 'ROGUE' && (!t.typeAssignment || t.typeAssignment === 'NONE')) {
        return false;
      }
      if (params.stage >= 8 && params.stage < 12) {
        return t.classFlags.includes(targetClassFlag) || t.classFlags.includes('BOSS_ANY_ELITE');
      }
      return t.classFlags.includes(targetClassFlag);
    });

    if (bossCandidates.length === 0) {
      bossCandidates = TRAINERS.filter((t) => t.trainerFlags.includes('CLASS_BOSS'));
    }

    const regionalFlag = variant.regionKey === 'ROGUE' ? '' : `REGION_${variant.regionKey}`;
    const regionalMatches = regionalFlag
      ? bossCandidates.filter((t) => t.trainerFlags.includes(regionalFlag))
      : [];
    const activePool = regionalMatches.length > 0 ? regionalMatches : bossCandidates;
    const pureElitePool =
      params.stage >= 8 && params.stage < 12
        ? activePool.filter((t) => !t.classFlags.some((f) => f.startsWith('BOSS_GYM_')))
        : [];
    pickedBoss = pickFrom(pureElitePool.length > 0 ? pureElitePool : activePool, rng);
  }

  const specialtyType = normalizeDexTypeName(pickedBoss?.typeAssignment);
  const teamSize = calculateAuthenticTrainerTeamSize({
    difficulty,
    stage: params.stage,
    role: 'BOSS',
    doubles: params.doubles,
    rng,
  });

  const speciesList = selectTypedSpeciesTeam({
    pokedexVariant: params.pokedexVariant,
    stage: params.stage,
    teamSize,
    preferredTypes: specialtyType ? [specialtyType] : [],
    isBoss: true,
    rng,
  });

  // Authentic GBA Emerald Rogue 2.0 Boss level cap (rogue_trainers.c:122-125, 443-446):
  // Boss Ace is strictly capped at stage levelCap (EASY applies negative diffBonus; BRUTAL/curses never exceed levelCap).
  const bossAceLevel = Math.max(10, Math.min(params.levelCap, params.levelCap + Math.min(0, params.diffBonus)));
  const baseBossLevel = Math.max(5, bossAceLevel - 1);
  const sigBaseId = pickedBoss ? BOSS_SIGNATURE_ACE_MAP[pickedBoss.id] : undefined;
  if (sigBaseId) {
    const evolvedAce = evolveSpeciesForStage(sigBaseId, bossAceLevel, params.stage, variant.genLimit, {
      patchMode: Boolean(params.patchMode),
      rng,
    });
    if (evolvedAce && isSimBattleSpecies(evolvedAce.id)) {
      const existingIdx = speciesList.findIndex((s) => s.id === evolvedAce.id);
      if (existingIdx >= 0) {
        const [found] = speciesList.splice(existingIdx, 1);
        speciesList.push(found);
      } else if (speciesList.length > 0) {
        speciesList[speciesList.length - 1] = evolvedAce;
      } else {
        speciesList.push(evolvedAce);
      }
    }
  }

  const fixedIv = calculateAuthenticTrainerFixedIv({
    difficulty,
    stage: params.stage,
    isKeyTrainer: true,
  });
  const resolvedSpecialty = specialtyType ?? speciesList[speciesList.length - 1]?.types[0];
  const bossBallId = getAuthenticTrainerPokeballId(resolvedSpecialty);
  const bossBallSlug = getAuthenticTrainerPokeballSlug(resolvedSpecialty);
  const bossAceShiny = rng() < 0.2;
  const bossScratch = createHeldItemScratch();
  const enemyTeam = speciesList.map((sp, idx) => {
    const isAce = idx === speciesList.length - 1;
    const options: TrainerMonOptions = {
      sp,
      level: Math.min(params.levelCap, isAce ? bossAceLevel : baseBossLevel),
      difficulty,
      stage: params.stage,
      isKeyTrainer: true,
      monIndex: idx,
      totalMonCount: speciesList.length,
      doubles: params.doubles,
      fixedIv,
      shiny: Boolean(isAce && bossAceShiny),
      pokeball: bossBallId,
      scratch: bossScratch,
      patchMode: Boolean(params.patchMode),
      rng,
    };
    // Consume the original draws and item reservations so every other slot stays identical.
    const original = buildTrainerMonWithCompetitiveSet(options);
    if (
      idx === 1 && params.stage === 3 && speciesList.length === 5 && difficulty === 'AVERAGE' &&
      !params.doubles && !params.patchMode && params.gymFourSecondSlotSeed !== undefined
    ) {
      const regular = buildTrainerMon({
        ...options,
        scratch: createHeldItemScratch(),
        rng: createEncounterRng(params.gymFourSecondSlotSeed),
      }, false);
      if (regular.moves.some(m => UNSUPPORTED_EMPTY_HANDED_MOVES.has(m.id))) {
        const usable = [...regular.moves, ...getMonRelearnableMoves(regular)]
          .filter(m => !UNSUPPORTED_EMPTY_HANDED_MOVES.has(m.id));
        if (usable.length) regular.moves = usable.slice(0, 4);
      }
      regular.uid = original.uid;
      return regular;
    }
    return original;
  });

  const env = resolveBossInitialEnvironment(resolvedSpecialty, difficulty, params.stage);
  const typeLabel = resolvedSpecialty ? `（${getTypeZh(resolvedSpecialty)}系）` : '';
  const stageTitle =
    params.stage < 8
      ? `第${params.stage + 1}道馆 · ${pickedBoss?.nameZh ?? '馆主'}${typeLabel}`
      : params.stage < 12
        ? `四天王 · ${pickedBoss?.nameZh ?? '天王'}${typeLabel}`
        : `联盟冠军 · ${pickedBoss?.nameZh ?? '冠军'}${typeLabel}`;

  return {
    kind: 'BOSS',
    enemyName: stageTitle,
    enemyTeam,
    trainerSprite: resolveTrainerSpriteSlug(pickedBoss, 'acetrainer'),
    specialtyType: resolvedSpecialty,
    trainerPokeballSlug: bossBallSlug,
    ...env,
  };
}

/**
 * Generates a fair competitive 3-mon rental team matching BATTLE_SIM enemy tier & fixed 31 IVs.
 */
export function generateRentalParty(
  seed: string,
  pokedexVariant: string | undefined,
  level: number,
  count = 3,
  stage = 6,
  doubles = false,
  patchMode = false
): RogueMonInstance[] {
  const rng = createEncounterRng(`${seed}-rental`);
  const simTierStage = Math.max(6, Math.min(10, stage + 3));
  const speciesList = selectTypedSpeciesTeam({
    pokedexVariant,
    stage: simTierStage,
    teamSize: count,
    preferredTypes: [],
    isBoss: true,
    rng,
  });
  const simLevel = Math.min(100, Math.max(25, level));
  const rentalScratch = createHeldItemScratch();
  return speciesList.map((sp, idx) =>
    buildTrainerMonWithCompetitiveSet({
      sp,
      level: simLevel,
      difficulty: 'BRUTAL',
      stage: simTierStage,
      isKeyTrainer: true,
      monIndex: idx,
      totalMonCount: speciesList.length,
      doubles,
      isBattleSim: true,
      fixedIv: 31,
      scratch: rentalScratch,
      rng,
      patchMode,
    })
  );
}

export interface GameshowServerRound {
  roundIndex: number;
  mode: GameshowQuestionMode;
  promptSpeciesId?: string;
  promptDexNum?: number;
  promptAbilityNameZh?: string;
  title: string;
  desc: string;
  options: Array<{
    id: string;
    label: string;
    speciesId: string;
    dexNum: number;
    types: string[];
  }>;
  correctOptionId: string;
  correctLabel: string;
  correctSpeciesId: string;
  correctDexNum: number;
  details: GameshowAnswerDetail[];
}

function getSpeciesAbilityList(sp: Species): string[] {
  const raw = Object.values(sp.abilities ?? {}).filter(
    (ab): ab is string => typeof ab === 'string' && ab.trim().length > 0
  );
  return Array.from(new Set(raw));
}

function shuffleInPlace<T>(arr: T[], rng: () => number): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Generates a 3-round deduplicated Gameshow quiz suite.
 * - When `theme` is provided ('silhouette' | 'cry' | 'stat' | 'ability'), generates 3 escalating
 *   rounds of that chosen theme (3 options on round 1, 4 options on rounds 2-3) with anonymous
 *   option IDs (`opt_0`..`opt_3`) so option IDs never leak species identities.
 * - When `theme` is omitted (legacy callers/tests), preserves the 3-mode suite.
 */
export function generateGameshowQuizSuite(
  seed: string,
  pokedexVariant?: string,
  roundCount = 3,
  theme?: GameshowTheme,
  patchMode = false
): GameshowServerRound[] {
  const rng = createEncounterRng(theme ? `${seed}-gameshow-${theme}` : `${seed}-gameshow-suite`);
  const pools = getVariantSpeciesPools(pokedexVariant);
  const fullPool = pools.allRegular.length >= 15 ? pools.allRegular : getAllBattleCompatibleSpecies(8);
  const baseOnlyPool = fullPool.filter((sp) => !sp.forme);
  // Exclude species whose base stats or abilities differ in Patch Mode so stat/ability quizzes
  // never produce cross-mode disputes (91-704 unrevised species remain in every variant).
  const statSafePool = fullPool.filter((sp) => !getRawPatchModeSpecies(sp.id)?.bs);
  const abilitySafeBasePool = baseOnlyPool.filter((sp) => !getRawPatchModeSpecies(sp.id)?.ab);
  const abilitySafeFullPool = fullPool.filter((sp) => !getRawPatchModeSpecies(sp.id)?.ab);
  const usedAcrossRounds = new Set<string>();
  const usedAbilities = new Set<string>();

  const allStatModes: GameshowQuestionMode[] = ['bst', 'spe', 'atk', 'spa', 'def', 'hp'];
  let modeOrder: GameshowQuestionMode[];
  if (theme === 'silhouette') {
    modeOrder = Array.from({ length: roundCount }, () => 'silhouette');
  } else if (theme === 'cry') {
    modeOrder = Array.from({ length: roundCount }, () => 'cry');
  } else if (theme === 'ability') {
    modeOrder = Array.from({ length: roundCount }, () => 'ability');
  } else if (theme === 'stat') {
    const shuffledStats = shuffleInPlace([...allStatModes], rng);
    modeOrder = Array.from({ length: roundCount }, (_, idx) => shuffledStats[idx % shuffledStats.length]);
  } else {
    const legacyStatModes: GameshowQuestionMode[] = ['bst', 'spe', 'atk', 'spa'];
    const pickedStatMode = pickFrom(legacyStatModes, rng);
    modeOrder = shuffleInPlace(['silhouette', 'cry', pickedStatMode], rng);
  }

  const titleMap: Record<GameshowQuestionMode, string> = {
    silhouette: '猜剪影',
    cry: '听叫声',
    bst: '比数值',
    spe: '比数值',
    atk: '比数值',
    spa: '比数值',
    def: '比数值',
    hp: '比数值',
    ability: '猜特性',
  };
  const descMap: Record<GameshowQuestionMode, string> = {
    silhouette: '',
    cry: '',
    bst: '种族值最高',
    spe: '速度最快',
    atk: '物攻最高',
    spa: '特攻最高',
    def: '物防最高',
    hp: 'HP 最高',
    ability: '',
  };

  const rounds: GameshowServerRound[] = [];
  for (let r = 0; r < roundCount; r++) {
    const mode = modeOrder[r % modeOrder.length];
    const isMediaMode = mode === 'silhouette' || mode === 'cry';
    const isStatMode =
      mode === 'bst' || mode === 'spe' || mode === 'atk' || mode === 'spa' || mode === 'def' || mode === 'hp';
    const isAbilityMode = mode === 'ability';
    const pool = isAbilityMode
      ? abilitySafeBasePool.length >= 12
        ? abilitySafeBasePool
        : abilitySafeFullPool.length >= 12
          ? abilitySafeFullPool
          : baseOnlyPool.length >= 12
            ? baseOnlyPool
            : fullPool
      : isStatMode
        ? statSafePool.length >= 12
          ? statSafePool
          : fullPool
        : isMediaMode && baseOnlyPool.length >= 12
          ? baseOnlyPool
          : fullPool;
    const optionCount = theme ? (r === 0 ? 3 : 4) : isMediaMode ? Math.min(4, 3 + Math.floor(r / 2)) : 3;

    const getMetric = (sp: Species): number => {
      if (mode === 'spe') return sp.baseStats.spe;
      if (mode === 'atk') return sp.baseStats.atk;
      if (mode === 'spa') return sp.baseStats.spa;
      if (mode === 'def') return sp.baseStats.def;
      if (mode === 'hp') return sp.baseStats.hp;
      return sp.bst;
    };

    let picked: Species[] = [];
    let correctSp: Species;
    let promptAbilityNameZh: string | undefined;
    let targetAbilityRaw: string | undefined;

    if (isAbilityMode) {
      // Pick 1 target species + 1 non-spoiler ability, then pick distractors that NEVER possess that ability
      let chosenTarget: Species | undefined;
      let chosenAbility: string | undefined;
      let chosenAbilityZh: string | undefined;

      const candidateTargets = shuffleInPlace([...pool], rng);
      const tryPickTarget = (allowUsedBase: boolean) => {
        for (const sp of candidateTargets) {
          if (!allowUsedBase && usedAcrossRounds.has(sp.baseSpecies)) continue;
          const spZh = getSpeciesZh(sp.id, sp.name);
          const abs = shuffleInPlace(getSpeciesAbilityList(sp), rng);
          for (const ab of abs) {
            if (usedAbilities.has(ab)) continue;
            const abZh = getAbilityZh(ab, ab);
            if (!abZh || abZh.includes(spZh) || spZh.includes(abZh)) continue;
            chosenTarget = sp;
            chosenAbility = ab;
            chosenAbilityZh = abZh;
            return;
          }
        }
      };
      tryPickTarget(false);
      if (!chosenTarget) tryPickTarget(true);
      if (!chosenTarget) {
        chosenTarget = candidateTargets[0] ?? pool[0];
        const fallbackAb = getSpeciesAbilityList(chosenTarget)[0] ?? 'Intimidate';
        chosenAbility = fallbackAb;
        chosenAbilityZh = getAbilityZh(fallbackAb, fallbackAb);
      }

      targetAbilityRaw = chosenAbility!;
      promptAbilityNameZh = chosenAbilityZh!;
      usedAbilities.add(targetAbilityRaw);

      const localUsed = new Set<string>([chosenTarget.id]);
      const localBaseUsed = new Set<string>([chosenTarget.baseSpecies]);
      const localZhUsed = new Set<string>([getSpeciesZh(chosenTarget.id, chosenTarget.name)]);
      picked = [chosenTarget];

      const tryAddDistractor = (sp: Species, avoidAcross: boolean): boolean => {
        const zh = getSpeciesZh(sp.id, sp.name);
        if (localUsed.has(sp.id) || localBaseUsed.has(sp.baseSpecies) || localZhUsed.has(zh)) return false;
        if (avoidAcross && usedAcrossRounds.has(sp.baseSpecies)) return false;
        if (getSpeciesAbilityList(sp).includes(targetAbilityRaw!)) return false;
        localUsed.add(sp.id);
        localBaseUsed.add(sp.baseSpecies);
        localZhUsed.add(zh);
        picked.push(sp);
        return true;
      };

      let guard = 0;
      while (picked.length < optionCount && guard++ < 200) {
        tryAddDistractor(pickFrom(pool, rng), guard < 120);
      }
      for (const sp of pool) {
        if (picked.length >= optionCount) break;
        tryAddDistractor(sp, false);
      }

      shuffleInPlace(picked, rng);
      for (const sp of picked) usedAcrossRounds.add(sp.baseSpecies);
      correctSp = chosenTarget;
    } else {
      const localUsed = new Set<string>();
      const localBaseUsed = new Set<string>();
      const localZhUsed = new Set<string>();

      const tryAdd = (sp: Species, enforceDistinctMetric: boolean): boolean => {
        const zh = getSpeciesZh(sp.id, sp.name);
        if (localUsed.has(sp.id) || localBaseUsed.has(sp.baseSpecies) || localZhUsed.has(zh)) return false;
        if (enforceDistinctMetric && isStatMode && picked.some((x) => getMetric(x) === getMetric(sp))) {
          return false;
        }
        localUsed.add(sp.id);
        localBaseUsed.add(sp.baseSpecies);
        localZhUsed.add(zh);
        picked.push(sp);
        return true;
      };

      let guard = 0;
      while (picked.length < optionCount && guard++ < 150) {
        const sp = pickFrom(pool, rng);
        if (guard < 90 && usedAcrossRounds.has(sp.baseSpecies)) continue;
        tryAdd(sp, true);
      }
      for (const sp of pool) {
        if (picked.length >= optionCount) break;
        tryAdd(sp, true);
      }
      for (const sp of pool) {
        if (picked.length >= optionCount) break;
        tryAdd(sp, false);
      }
      for (const sp of picked) usedAcrossRounds.add(sp.baseSpecies);

      correctSp = isMediaMode
        ? pickFrom(picked, rng)
        : [...picked].sort((a, b) => getMetric(b) - getMetric(a))[0] ?? picked[0];
    }

    const metricLabel = (sp: Species): string => {
      if (mode === 'spe') return `速度 ${sp.baseStats.spe}`;
      if (mode === 'atk') return `物攻 ${sp.baseStats.atk}`;
      if (mode === 'spa') return `特攻 ${sp.baseStats.spa}`;
      if (mode === 'def') return `物防 ${sp.baseStats.def}`;
      if (mode === 'hp') return `HP ${sp.baseStats.hp}`;
      if (mode === 'bst') return `种族值 ${sp.bst}`;
      if (mode === 'ability') {
        const abs = getSpeciesAbilityList(sp);
        const ordered =
          targetAbilityRaw && abs.includes(targetAbilityRaw)
            ? [targetAbilityRaw, ...abs.filter((a) => a !== targetAbilityRaw)]
            : abs;
        return ordered
          .slice(0, 2)
          .map((a) => getAbilityZh(a, a))
          .join(' / ');
      }
      return getEffectiveSpeciesTypes(sp.id, patchMode).map((t) => getTypeZh(t)).join('/');
    };

    const options = picked.map((sp, idx) => {
      const zh = getSpeciesZh(sp.id, sp.name);
      return {
        id: `opt_${idx}`,
        label: zh,
        speciesId: sp.id,
        dexNum: sp.num,
        types: getEffectiveSpeciesTypes(sp.id, patchMode),
      };
    });

    const correctIdx = Math.max(0, picked.findIndex((sp) => sp.id === correctSp.id));
    const correctOptionId = `opt_${correctIdx}`;

    const details: GameshowAnswerDetail[] = picked.map((sp, idx) => {
      const zh = getSpeciesZh(sp.id, sp.name);
      return {
        id: `opt_${idx}`,
        label: zh,
        speciesId: sp.id,
        dexNum: sp.num,
        statText: metricLabel(sp),
        isCorrect: sp.id === correctSp.id,
      };
    });

    rounds.push({
      roundIndex: r,
      mode,
      ...(isMediaMode ? { promptSpeciesId: correctSp.id, promptDexNum: correctSp.num } : {}),
      ...(isAbilityMode && promptAbilityNameZh ? { promptAbilityNameZh } : {}),
      title: titleMap[mode],
      desc: isAbilityMode && promptAbilityNameZh ? `特性 · ${promptAbilityNameZh}` : descMap[mode],
      options,
      correctOptionId,
      correctLabel: getSpeciesZh(correctSp.id, correctSp.name),
      correctSpeciesId: correctSp.id,
      correctDexNum: correctSp.num,
      details,
    });
  }

  return rounds;
}

/**
 * Legacy single-round helper kept for backwards compatibility with existing unit tests.
 */
export function generateGameshowQuiz(
  seed: string,
  pokedexVariant?: string
): { title: string; desc: string; options: NodeEventOption[] } {
  const suite = generateGameshowQuizSuite(seed, pokedexVariant, 3);
  const statRound =
    suite.find((r) => r.mode === 'bst' || r.mode === 'spe' || r.mode === 'atk' || r.mode === 'spa') ?? suite[0];
  return {
    title: statRound.title,
    desc: statRound.desc,
    options: statRound.options.map((opt) => ({
      id: opt.id,
      label: `${opt.label}（${opt.types.map((t) => getTypeZh(t)).join('/')}）`,
      desc: '',
      isQuizCorrect: opt.id === statRound.correctOptionId,
    })),
  };
}
