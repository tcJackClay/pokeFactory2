import type { Species } from '@pkmn/dex';
import { getPokedexVariantByKey, getSpeciesZh, getTypeZh, TRAINERS } from '@rogue/assets';
import type { NodeEventOption, RogueMonInstance, TrainerDefinition } from '@rogue/shared';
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

export interface TrainerEncounterParams {
  seed: string;
  pokedexVariant?: string;
  evilTeamId?: string;
  stage: number;
  levelCap: number;
  diffBonus: number;
  roomType: 'BOSS' | 'TEAM_HIDEOUT' | 'BATTLE_SIM';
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

    const teamSize = Math.max(params.doubles ? 2 : 2, isLeaderFight ? Math.min(5, 3 + Math.floor(params.stage / 4)) : 2 + Math.floor(params.stage / 4));
    const speciesList = selectTypedSpeciesTeam({
      pokedexVariant: params.pokedexVariant,
      stage: params.stage,
      teamSize,
      preferredTypes: teamMeta.preferredTypes,
      isBoss: isLeaderFight,
      rng,
    });

    const baseLvl = Math.max(6, params.levelCap - (isLeaderFight ? 2 : 3) + params.diffBonus);
    const enemyTeam = speciesList.map((sp, idx) => {
      const isAce = idx === speciesList.length - 1;
      return createRogueMon({
        speciesId: sp.id,
        level: Math.min(100, baseLvl + (isAce ? 2 : 0)),
        minIv: isLeaderFight ? 18 : 12,
        perfectIvCount: isLeaderFight && isAce ? 3 : 1,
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

  if (params.roomType === 'BATTLE_SIM') {
    const routeTrainers = TRAINERS.filter(
      (t) => t.trainerFlags.includes('CLASS_RIVAL') || t.trainerFlags.includes('CLASS_ROUTE')
    );
    const picked = routeTrainers.length > 0 ? pickFrom(routeTrainers, rng) : null;
    const teamSize = Math.min(4, Math.max(2, 2 + Math.floor(params.stage / 4)));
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
        minIv: 16,
        perfectIvCount: 2,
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
  const teamSize =
    params.stage < 2
      ? Math.max(params.doubles ? 2 : 2, 2 + params.stage)
      : params.stage < 5
        ? 3 + Math.floor((params.stage - 2) / 2)
        : params.stage < 8
          ? 4 + Math.floor((params.stage - 5) / 2)
          : params.stage < 12
            ? 5
            : 6;

  const speciesList = selectTypedSpeciesTeam({
    pokedexVariant: params.pokedexVariant,
    stage: params.stage,
    teamSize: Math.min(6, teamSize),
    preferredTypes: specialtyType ? [specialtyType] : [],
    isBoss: true,
    rng,
  });

  const baseBossLevel = Math.max(10, params.levelCap - 1 + params.diffBonus);
  const enemyTeam = speciesList.map((sp, idx) => {
    const isAce = idx === speciesList.length - 1;
    const shouldHoldItem = params.stage >= 8 || (params.stage >= 3 && isAce);
    const heldItem = shouldHoldItem ? pickFrom(BOSS_TACTICAL_ITEMS, rng) : '';
    return createRogueMon({
      speciesId: sp.id,
      level: Math.min(100, baseBossLevel + (isAce ? 2 : 0)),
      item: heldItem,
      minIv: params.stage >= 8 ? 24 : 18,
      perfectIvCount: isAce ? (params.stage >= 8 ? 5 : 3) : 2,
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
