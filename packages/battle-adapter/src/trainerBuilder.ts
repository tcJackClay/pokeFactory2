import type { Species } from '@pkmn/dex';
import { getPokedexVariantByKey, getSpeciesZh, getTypeZh, TRAINERS } from '@rogue/assets';
import type { DifficultyPreset, NodeEventOption, RogueMonInstance, TrainerDefinition } from '@rogue/shared';
import {
  createEncounterRng,
  getAllBattleCompatibleSpecies,
  getStageRegularPool,
  getVariantSpeciesPools,
} from './encounters.js';
import { createRogueMon } from './monFactory.js';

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
  if (!trainer) return fallback;
  const rawKey = trainer.name.toLowerCase().trim();
  const snakeKey = rawKey.replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  if (SHOWDOWN_TRAINER_SPRITE_OVERRIDES[snakeKey]) {
    return SHOWDOWN_TRAINER_SPRITE_OVERRIDES[snakeKey];
  }
  const clean = rawKey.replace(/[^a-z0-9]/g, '');
  return clean || fallback;
}

function pickFrom<T>(arr: T[], rng: () => number): T {
  return arr[Math.floor(rng() * arr.length)];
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
      ? leaderPool.length > 0
        ? pickFrom(leaderPool, rng)
        : null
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
      return createRogueMon({
        speciesId: sp.id,
        level: Math.min(100, baseLvl + (isAce ? 2 : 0)),
        item: shouldHold ? pickFrom(itemPool, rng) : '',
        nature: useValidNature ? pickOptimalNatureForSpecies(sp, rng) : undefined,
        fixedIv,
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
      preferredTypes: [],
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

    return {
      kind: 'TRAINER',
      enemyName: picked?.nameZh ?? '探索训练家',
      enemyTeam,
      trainerSprite: resolveTrainerSpriteSlug(picked, 'acetrainer'),
    };
  }

  if (params.roomType === 'RIVAL') {
    const rivalPool = TRAINERS.filter((t) => t.trainerFlags.includes('CLASS_RIVAL'));
    const picked = rivalPool.length > 0 ? pickFrom(rivalPool, rng) : null;
    const teamSize = calculateAuthenticTrainerTeamSize({
      difficulty,
      stage: params.stage,
      role: 'RIVAL',
      doubles: params.doubles,
      rng,
    });
    const speciesList = selectTypedSpeciesTeam({
      pokedexVariant: params.pokedexVariant,
      stage: params.stage,
      teamSize,
      preferredTypes: [],
      isBoss: true,
      rng,
    });
    const fixedIv = calculateAuthenticTrainerFixedIv({
      difficulty,
      stage: params.stage,
      isKeyTrainer: true,
    });
    const useValidNature = shouldUseValidNature(difficulty, params.stage, true);
    const baseLvl = calculateAuthenticRivalLevel(
      params.softLevelCap ?? params.levelCap,
      params.diffBonus
    );
    const enemyTeam = speciesList.map((sp, idx) => {
      const isAce = idx === speciesList.length - 1;
      const shouldHold =
        difficulty === 'BRUTAL' || (params.stage >= 3 && isAce) || params.stage >= 8;
      return createRogueMon({
        speciesId: sp.id,
        level: Math.min(100, baseLvl + (isAce ? 1 : 0)),
        item: shouldHold ? pickFrom(itemPool, rng) : '',
        nature: useValidNature ? pickOptimalNatureForSpecies(sp, rng) : undefined,
        fixedIv,
        rng,
      });
    });

    return {
      kind: 'TRAINER',
      enemyName: `劲敌 · ${picked?.nameZh ?? '劲敌'}`,
      enemyTeam,
      trainerSprite: resolveTrainerSpriteSlug(picked, 'rival'),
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

  // Prefer matching region trainers when player chose a specific regional Pokédex (70% regional bias)
  const regionalFlag = `REGION_${variant.regionKey}`;
  const regionalMatches = bossCandidates.filter((t) => t.trainerFlags.includes(regionalFlag));
  const pickedBoss =
    regionalMatches.length > 0 && rng() < 0.7 ? pickFrom(regionalMatches, rng) : pickFrom(bossCandidates, rng);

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

  const fixedIv = calculateAuthenticTrainerFixedIv({
    difficulty,
    stage: params.stage,
    isKeyTrainer: true,
  });
  const useValidNature = shouldUseValidNature(difficulty, params.stage, true);
  const baseBossLevel = Math.max(10, params.levelCap - 1 + params.diffBonus);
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
      rng,
    });
  });

  const resolvedSpecialty = specialtyType ?? speciesList[speciesList.length - 1]?.types[0];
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
          desc: '选择此宝可梦作为答案',
          moneyDelta: 1400,
          grantHeldItem: rewardItem,
          isQuizCorrect: true,
        }
      : {
          id: `quiz_${sp.id}`,
          label: `${zh}（${sp.types.map((t) => getTypeZh(t)).join('/')}）`,
          desc: '选择此宝可梦作为答案',
          moneyDelta: 250,
          isQuizCorrect: false,
        };
  });

  return {
    title: '宝可梦趣味问答台（Gameshow）',
    desc: '主持人提问：「以下三只宝可梦中，哪一只的【种族值总和（BST）】最高？」答对可赢取 ₽1400 与随机战术携带道具！',
    options,
  };
}
