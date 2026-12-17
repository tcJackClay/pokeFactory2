import { Dex, type Species } from '@pkmn/dex';
import {
  getPokedexVariantByKey,
  getSpeciesZh,
  getTypeZh,
  resolveLocalTrainerSpriteKey,
  TRAINERS,
} from '@rogue/assets';
import type {
  DifficultyPreset,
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
import { createRogueMon, isSimBattleSpecies } from './monFactory.js';

const BOSS_TACTICAL_ITEMS = [
  'Leftovers',
  'Life Orb',
  'Focus Sash',
  'Sitrus Berry',
  'Lum Berry',
  'Expert Belt',
  'Rocky Helmet',
  'Choice Scarf',
];

const DOUBLES_SYNERGY_ITEMS = [
  'Sitrus Berry',
  'Focus Sash',
  'Leftovers',
  'Lum Berry',
  'Life Orb',
  'Rocky Helmet',
  'Safety Goggles',
  'Assault Vest',
];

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

  if (difficulty === 'HARD') {
    if (isKeyTrainer) {
      if (stage >= 12) return 31;
      if (stage >= 8) return 21;
      if (stage >= 6) return 19;
      if (stage >= 3) return 15;
      if (stage >= 1) return 11;
      return 5;
    }
    return stage > 8 ? 13 : 5;
  }

  // BRUTAL (or CUSTOM treated as HARD/BRUTAL)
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
    } else if (difficulty === 'HARD') {
      if (stage === 0) count = role === 'RIVAL' ? 3 : 4;
      else if (stage === 1) count = 5;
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
  if (difficulty === 'HARD') return stage >= 8;
  if (difficulty === 'AVERAGE') return stage >= 12;
  return false;
}

export interface EvilTeamMeta {
  id: string;
  nameZh: string;
  preferredTypes: string[];
  gruntSprite: string;
  leaderSprite: string;
}

export const EVIL_TEAMS: EvilTeamMeta[] = [
  {
    id: 'TEAM_ROCKET',
    nameZh: '火箭队',
    preferredTypes: ['Poison', 'Dark', 'Ground'],
    gruntSprite: 'teamrocket',
    leaderSprite: 'giovanni',
  },
  {
    id: 'TEAM_AQUA',
    nameZh: '海洋队',
    preferredTypes: ['Water', 'Dark', 'Poison'],
    gruntSprite: 'aquagrunt',
    leaderSprite: 'archie',
  },
  {
    id: 'TEAM_MAGMA',
    nameZh: '熔岩队',
    preferredTypes: ['Fire', 'Ground', 'Dark'],
    gruntSprite: 'magmagrunt',
    leaderSprite: 'maxie',
  },
  {
    id: 'TEAM_GALACTIC',
    nameZh: '银河队',
    preferredTypes: ['Poison', 'Dark', 'Psychic'],
    gruntSprite: 'galacticgrunt',
    leaderSprite: 'cyrus',
  },
  {
    id: 'TEAM_PLASMA',
    nameZh: '等离子队',
    preferredTypes: ['Dark', 'Normal', 'Fighting'],
    gruntSprite: 'plasmagrunt',
    leaderSprite: 'ghetsis',
  },
  {
    id: 'TEAM_NEOPLASMA',
    nameZh: '新等离子队',
    preferredTypes: ['Steel', 'Electric', 'Dark'],
    gruntSprite: 'plasmagrunt-gen5bw2',
    leaderSprite: 'colress',
  },
  {
    id: 'TEAM_FLARE',
    nameZh: '闪焰队',
    preferredTypes: ['Fire', 'Dark', 'Fighting'],
    gruntSprite: 'teamflare',
    leaderSprite: 'lysandre',
  },
];

const SHOWDOWN_TRAINER_SPRITE_OVERRIDES: Record<string, string> = {
  tate_and_liza: 'tateandliza',
  lt_surge: 'ltsurge',
  crasher_wake: 'crasherwake',
  professor_kukui: 'kukui',
  prof_oak: 'oak',
  blue_1: 'blue',
  red_1: 'red',
  leaf: 'leaf-gen3',
  green: 'leaf-gen3',
  dusty: 'hiker-gen3',
  iris_champ: 'iris-gen5bw2',
  wallace_champ: 'wallace-gen3',
  steven: 'steven',
  cynthia: 'cynthia',
  lance: 'lance',
  diantha: 'diantha',
  alder: 'alder',
  leon: 'leon',
  geeta: 'geeta',
  nemona: 'nemona',
  archie: 'archie',
  maxie: 'maxie',
  cyrus: 'cyrus',
  ghetsis: 'ghetsis',
  colress: 'colress',
  lysandre: 'lysandre',
  giovanni: 'giovanni',
};

export function pickEvilTeamForSeed(seed: string): EvilTeamMeta {
  const rng = createEncounterRng(`${seed}-evil-team`);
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
  johto_jasmine: 'onix',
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
  kalos_valerie: 'eevee',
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
  alola_nanu: 'meowth',
  alola_hapu: 'mudbray',
  alola_ilima: 'yungoos',
  alola_lana: 'wishiwashi',
  alola_kiawe: 'salandit',
  alola_mallow: 'bounsweet',
  alola_sophocles: 'togedemaru',
  alola_acerola: 'sandygast',
  alola_mina: 'cutiefly',
  alola_kahili: 'pikipek',
  alola_molayne: 'diglett',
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
  galar_piers: 'zigzagoon',
  galar_raihan: 'duraludon',
  galar_leon: 'charmander',
  // Paldea
  paldea_katy: 'teddiursa',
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
  if (difficulty === 'HARD' && stage < 2) return {};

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
export function evolveSpeciesForStage(baseSpeciesId: string, targetLevel: number, stage: number): Species | null {
  let cur = Dex.species.get(baseSpeciesId);
  if (!cur.exists) return null;
  const maxSteps = stage <= 1 ? 0 : stage <= 4 ? 1 : 2;
  let steps = 0;

  while (steps < maxSteps && cur.evos && cur.evos.length > 0) {
    const candidates = cur.evos
      .map((name) => Dex.species.get(name))
      .filter((s) => s.exists && isSimBattleSpecies(s.id) && !s.isNonstandard);
    if (candidates.length === 0) break;
    const next = candidates[0];
    const reqLevel = next.evoLevel ?? (steps === 0 ? 18 : 36);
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
  const regionalFlag = `REGION_${variant.regionKey}`;

  // 1. Choose 1 persistent Rival for the entire run + shiny chance + 4-stage encounter schedule
  const rivalPool = TRAINERS.filter((t) => t.trainerFlags.includes('CLASS_RIVAL'));
  const regionalRivals = rivalPool.filter((t) => t.trainerFlags.includes(regionalFlag));
  const pickedRival =
    regionalRivals.length > 0 && rng() < 0.7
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

  // 3. Pre-assign 14-stage Bosses [0..13] with strict Gym 1–8 deduplication & Stage 13 Rival Final Boss
  const bossTrainerIds: string[] = [];
  const usedGymIds = new Set<string>();
  const usedGymTypes = new Set<string>();
  const usedEliteIds = new Set<string>();
  const usedEliteTypes = new Set<string>();

  for (let stage = 0; stage < 14; stage++) {
    // Authentic GBA rogue_trainers.c:1076-1079 — Stage 13 (True Final Boss) is ALWAYS the persistent Rival
    if (stage === 13) {
      bossTrainerIds.push(rivalTrainerId);
      continue;
    }

    const targetClassFlag =
      stage < 8 ? `BOSS_GYM_${stage + 1}` : stage < 12 ? `BOSS_ELITE_${stage - 7}` : 'BOSS_CHAMP';

    let candidates = TRAINERS.filter((t) => {
      if (!t.trainerFlags.includes('CLASS_BOSS')) return false;
      if (stage >= 8 && stage < 12) {
        return t.classFlags.includes(targetClassFlag) || t.classFlags.includes('BOSS_ANY_ELITE');
      }
      return t.classFlags.includes(targetClassFlag);
    });
    if (candidates.length === 0) {
      candidates = TRAINERS.filter((t) => t.trainerFlags.includes('CLASS_BOSS'));
    }

    const idHistory = stage < 8 ? usedGymIds : usedEliteIds;
    const typeHistory = stage < 8 ? usedGymTypes : usedEliteTypes;

    // Filter out already-used trainers & duplicate specialty types in this tier
    let deduped = candidates.filter((t) => {
      if (idHistory.has(t.id)) return false;
      const ty = normalizeDexTypeName(t.typeAssignment);
      if (ty && typeHistory.has(ty)) return false;
      return true;
    });
    // Fallback: relax stage-slot flag to any Gym Leader of an unused type before allowing duplicate types
    if (deduped.length === 0 && stage < 8) {
      deduped = TRAINERS.filter((t) => {
        if (!t.trainerFlags.includes('CLASS_BOSS')) return false;
        if (!t.classFlags.some((f) => f.startsWith('BOSS_GYM_'))) return false;
        if (idHistory.has(t.id)) return false;
        const ty = normalizeDexTypeName(t.typeAssignment);
        return !ty || !typeHistory.has(ty);
      });
    }
    if (deduped.length === 0) {
      deduped = candidates.filter((t) => !idHistory.has(t.id));
    }
    if (deduped.length === 0) {
      deduped = candidates;
    }

    const regionalMatches = deduped.filter((t) => t.trainerFlags.includes(regionalFlag));
    const chosen =
      regionalMatches.length > 0 && rng() < 0.7 ? pickFrom(regionalMatches, rng) : pickFrom(deduped, rng);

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
    const natPool = getAllBattleCompatibleSpecies(Math.min(8, variant.genLimit)).filter(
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

  // Reserve 1 slot for coverage / wildcard on larger teams (>= 4), rest strictly typed
  const typedTargetCount = typeSet.size > 0 ? Math.max(1, teamSize >= 4 ? teamSize - 1 : teamSize) : 0;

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
 * Authentic Emerald Rogue 2.0 Route Trainer level curve
 * (mirrors Rogue_CalculateTrainerMonLvl in src/rogue_trainers.c:386-431):
 * - CALM: startLvl (previous gym cap, or 5 on stage 0)
 * - AVERAGE: floor((startLvl + playerLvl) / 2)
 * - TOUGH: max(startLvl, playerLvl - 5)
 */
export function calculateAuthenticRouteTrainerLevel(opts: {
  stage: number;
  levelCap: number;
  softLevelCap?: number;
  subType?: string;
  diffBonus?: number;
}): number {
  const { stage, levelCap, subType, diffBonus = 0 } = opts;
  const softCap = opts.softLevelCap ?? levelCap;
  let startLvl: number;
  let playerLvl: number;

  if (stage <= 0) {
    playerLvl = Math.max(5, Math.floor(softCap / 2));
    startLvl = playerLvl <= 7 ? 2 : 5;
  } else {
    // Previous stage level cap: Gyms 15..85 step 10, E4 88/91/94/97, Champ 100
    const prevStage = stage - 1;
    startLvl =
      prevStage < 8
        ? 15 + prevStage * 10
        : prevStage < 12
          ? 85 + (prevStage - 7) * 3
          : 100;
    playerLvl = softCap;
  }

  let base: number;
  if (subType === 'CALM') {
    base = startLvl;
  } else if (subType === 'TOUGH') {
    base = Math.max(startLvl, playerLvl > 5 ? playerLvl - 5 : 5);
  } else {
    base = Math.floor((startLvl + playerLvl) / 2);
  }

  return Math.max(5, Math.min(100, base + diffBonus));
}

export function calculateAuthenticRivalLevel(softLevelCap: number, diffBonus = 0): number {
  return Math.max(6, Math.min(100, softLevelCap + diffBonus));
}

export interface TrainerEncounterParams {
  seed: string;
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
  doubles: boolean;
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
} {
  const rng = createEncounterRng(params.seed);
  const variant = getPokedexVariantByKey(params.pokedexVariant);
  const difficulty: DifficultyPreset = params.difficulty ?? 'AVERAGE';
  const itemPool = params.doubles ? DOUBLES_SYNERGY_ITEMS : BOSS_TACTICAL_ITEMS;

  if (params.roomType === 'TEAM_HIDEOUT') {
    const teamMeta = getEvilTeamById(params.evilTeamId);
    const isLeaderFight = params.stage >= 5;
    const leaderPool = TRAINERS.filter(
      (t) => t.region === teamMeta.id && t.trainerFlags.includes('CLASS_TEAM_BOSS')
    );
    const gruntPool = TRAINERS.filter(
      (t) => t.region === teamMeta.id && t.trainerFlags.includes('CLASS_TEAM')
    );
    const pickedTrainer = isLeaderFight
      ? (params.teamBossTrainerId ? TRAINERS.find((t) => t.id === params.teamBossTrainerId) ?? null : null) ??
        (leaderPool.length > 0 ? pickFrom(leaderPool, rng) : null)
      : gruntPool.length > 0
        ? pickFrom(gruntPool, rng)
        : null;

    const teamSize = calculateAuthenticTrainerTeamSize({
      difficulty,
      stage: params.stage,
      role: isLeaderFight ? 'TEAM_BOSS' : 'ROUTE',
      doubles: params.doubles,
      rng,
    });
    const speciesList = selectTypedSpeciesTeam({
      pokedexVariant: params.pokedexVariant,
      stage: params.stage,
      teamSize,
      preferredTypes: teamMeta.preferredTypes,
      isBoss: isLeaderFight,
      rng,
    });

    const fixedIv = calculateAuthenticTrainerFixedIv({
      difficulty,
      stage: params.stage,
      isKeyTrainer: isLeaderFight,
    });
    const useValidNature = shouldUseValidNature(difficulty, params.stage, isLeaderFight);
    const baseLvl = Math.max(6, params.levelCap - (isLeaderFight ? 2 : 3) + params.diffBonus);
    const enemyTeam = speciesList.map((sp, idx) => {
      const isAce = idx === speciesList.length - 1;
      const shouldHold =
        (isLeaderFight && (difficulty === 'BRUTAL' || isAce || params.stage >= 8)) ||
        (!isLeaderFight && difficulty === 'BRUTAL' && isAce);
      const aceShiny = isLeaderFight && isAce && rng() < 0.2;
      return createRogueMon({
        speciesId: sp.id,
        level: Math.min(100, baseLvl + (isAce ? 2 : 0)),
        item: shouldHold ? pickFrom(itemPool, rng) : '',
        nature: useValidNature ? pickOptimalNatureForSpecies(sp, rng) : undefined,
        fixedIv,
        shiny: aceShiny,
        rng,
      });
    });

    return {
      kind: isLeaderFight ? 'BOSS' : 'TRAINER',
      enemyName: isLeaderFight
        ? `${teamMeta.nameZh}首领 · ${pickedTrainer?.nameZh ?? '首领'}`
        : `${teamMeta.nameZh} · ${pickedTrainer?.nameZh ?? '干员'}`,
      enemyTeam,
      trainerSprite: isLeaderFight
        ? resolveTrainerSpriteSlug(pickedTrainer, teamMeta.leaderSprite)
        : teamMeta.gruntSprite,
      specialtyType: teamMeta.preferredTypes[0],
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
    const enemyTeam = speciesList.map((sp, idx) => {
      const isAce = idx === speciesList.length - 1;
      const shouldHold = difficulty === 'BRUTAL' && isAce;
      return createRogueMon({
        speciesId: sp.id,
        level: Math.min(100, baseLvl + (isAce ? 1 : 0)),
        item: shouldHold ? pickFrom(itemPool, rng) : '',
        fixedIv,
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
    const baseLvl = isFinalBossRival
      ? Math.min(100, Math.max(96, params.levelCap - 1 + params.diffBonus))
      : calculateAuthenticRivalLevel(params.softLevelCap ?? params.levelCap, params.diffBonus);

    // Evolve persistent Rival roster for current stage & level
    let speciesList: Species[] = [];
    if (params.rivalBaseSpeciesIds && params.rivalBaseSpeciesIds.length > 0) {
      const evolved = params.rivalBaseSpeciesIds
        .slice(0, teamSize)
        .map((baseId) => evolveSpeciesForStage(baseId, baseLvl, params.stage))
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
    const useValidNature = shouldUseValidNature(difficulty, params.stage, true);
    const rivalSpecialty = speciesList[speciesList.length - 1]?.types[0];
    const rivalBallId = getAuthenticTrainerPokeballId(rivalSpecialty);
    const enemyTeam = speciesList.map((sp, idx) => {
      const isAce = idx === speciesList.length - 1;
      const shouldHold =
        isFinalBossRival || difficulty === 'BRUTAL' || (params.stage >= 3 && isAce) || params.stage >= 8;
      return createRogueMon({
        speciesId: sp.id,
        level: Math.min(100, baseLvl + (isAce ? 2 : 0)),
        item: shouldHold ? pickFrom(itemPool, rng) : '',
        nature: useValidNature ? pickOptimalNatureForSpecies(sp, rng) : undefined,
        fixedIv,
        shiny: Boolean(params.rivalHasShiny && isAce),
        pokeball: rivalBallId,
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
    const speciesList = selectTypedSpeciesTeam({
      pokedexVariant: params.pokedexVariant,
      stage: params.stage,
      teamSize,
      preferredTypes: [],
      isBoss: false,
      rng,
    });
    const baseLvl = Math.max(6, params.levelCap - 2 + params.diffBonus);
    const enemyTeam = speciesList.map((sp, idx) =>
      createRogueMon({
        speciesId: sp.id,
        level: Math.min(100, baseLvl + (idx === speciesList.length - 1 ? 1 : 0)),
        item: pickFrom(itemPool, rng),
        nature: pickOptimalNatureForSpecies(sp, rng),
        fixedIv: 31, // Authentic BATTLE_SIM fixedIV = 31 (rogue_trainers.c:1683-1686)
        rng,
      })
    );

    return {
      kind: 'TRAINER',
      enemyName: `精英模拟 · ${picked?.nameZh ?? '对战老手'}`,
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
      if (params.stage >= 8 && params.stage < 12) {
        return t.classFlags.includes(targetClassFlag) || t.classFlags.includes('BOSS_ANY_ELITE');
      }
      return t.classFlags.includes(targetClassFlag);
    });

    if (bossCandidates.length === 0) {
      bossCandidates = TRAINERS.filter((t) => t.trainerFlags.includes('CLASS_BOSS'));
    }

    const regionalFlag = `REGION_${variant.regionKey}`;
    const regionalMatches = bossCandidates.filter((t) => t.trainerFlags.includes(regionalFlag));
    pickedBoss =
      regionalMatches.length > 0 && rng() < 0.7 ? pickFrom(regionalMatches, rng) : pickFrom(bossCandidates, rng);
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

  // Bind iconic signature Ace species (evolved to current stage & level) into the final Ace slot
  const baseBossLevel = Math.max(10, params.levelCap - 1 + params.diffBonus);
  const sigBaseId = pickedBoss ? BOSS_SIGNATURE_ACE_MAP[pickedBoss.id] : undefined;
  if (sigBaseId) {
    const evolvedAce = evolveSpeciesForStage(sigBaseId, baseBossLevel + 2, params.stage);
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
  const useValidNature = shouldUseValidNature(difficulty, params.stage, true);
  const resolvedSpecialty = specialtyType ?? speciesList[speciesList.length - 1]?.types[0];
  const bossBallId = getAuthenticTrainerPokeballId(resolvedSpecialty);
  const bossBallSlug = getAuthenticTrainerPokeballSlug(resolvedSpecialty);
  const bossAceShiny = rng() < 0.2;
  const enemyTeam = speciesList.map((sp, idx) => {
    const isAce = idx === speciesList.length - 1;
    const shouldHoldItem =
      difficulty === 'BRUTAL' ||
      (difficulty === 'HARD' && (params.stage >= 5 || (params.stage >= 2 && isAce))) ||
      params.stage >= 8 ||
      (params.stage >= 3 && isAce);
    const heldItem = shouldHoldItem ? pickFrom(itemPool, rng) : '';
    return createRogueMon({
      speciesId: sp.id,
      level: Math.min(100, baseBossLevel + (isAce ? 2 : 0)),
      item: heldItem,
      nature: useValidNature ? pickOptimalNatureForSpecies(sp, rng) : undefined,
      fixedIv,
      shiny: Boolean(isAce && bossAceShiny),
      pokeball: bossBallId,
      rng,
    });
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
 * Generates a high-tier 3-mon rental team with tactical held items for BATTLE_SIM nodes.
 */
export function generateRentalParty(
  seed: string,
  pokedexVariant: string | undefined,
  level: number,
  count = 3
): RogueMonInstance[] {
  const rng = createEncounterRng(`${seed}-rental`);
  const speciesList = selectTypedSpeciesTeam({
    pokedexVariant,
    stage: 9,
    teamSize: count,
    preferredTypes: [],
    isBoss: true,
    rng,
  });
  return speciesList.map((sp) =>
    createRogueMon({
      speciesId: sp.id,
      level: Math.min(100, Math.max(25, level)),
      item: pickFrom(BOSS_TACTICAL_ITEMS, rng),
      minIv: 24,
      perfectIvCount: 3,
      rng,
    })
  );
}

/**
 * Generates a Pokédex trivia quiz for GAMESHOW nodes with real species stats/types.
 */
export function generateGameshowQuiz(
  seed: string,
  pokedexVariant?: string
): { title: string; desc: string; options: NodeEventOption[] } {
  const rng = createEncounterRng(`${seed}-gameshow`);
  const pools = getVariantSpeciesPools(pokedexVariant);
  const pool = pools.allRegular.length >= 10 ? pools.allRegular : getAllBattleCompatibleSpecies(8);

  const picked: Species[] = [];
  const used = new Set<string>();
  let guard = 0;
  while (picked.length < 3 && guard++ < 40) {
    const sp = pickFrom(pool, rng);
    if (!used.has(sp.id) && !picked.some((x) => x.bst === sp.bst)) {
      used.add(sp.id);
      picked.push(sp);
    }
  }

  const highest = [...picked].sort((a, b) => b.bst - a.bst)[0] ?? picked[0];
  const rewardItem = pickFrom(['leftovers', 'lifeorb', 'focussash', 'choicescarf', 'expertbelt'], rng);

  const options: NodeEventOption[] = picked.map((sp) => {
    const isCorrect = sp.id === highest.id;
    const zh = getSpeciesZh(sp.id, sp.name);
    return isCorrect
      ? {
          id: `quiz_${sp.id}`,
          label: `${zh}（${sp.types.map((t) => getTypeZh(t)).join('/')}）`,
          desc: '',
          moneyDelta: 1400,
          grantHeldItem: rewardItem,
          isQuizCorrect: true,
        }
      : {
          id: `quiz_${sp.id}`,
          label: `${zh}（${sp.types.map((t) => getTypeZh(t)).join('/')}）`,
          desc: '',
          moneyDelta: 250,
          isQuizCorrect: false,
        };
  });

  return {
    title: '趣味问答',
    desc: '选出种族值（BST）最高的宝可梦',
    options,
  };
}
