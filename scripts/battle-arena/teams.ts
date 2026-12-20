import {
  generateTrainerEncounter,
  toShowdownSet,
} from '../../packages/battle-adapter/src/index.js';
import type { BattleGimmickId, BattleRole, DifficultyPreset, RogueMonInstance } from '../../packages/shared/src/index.js';

export interface ArenaMatchup {
  id: string;
  role: Exclude<BattleRole, 'OTHER'>;
  stage: number;
  doubles: boolean;
  difficulty: DifficultyPreset;
  p1Team: RogueMonInstance[];
  p2Team: RogueMonInstance[];
  enabledGimmicks: BattleGimmickId[];
  initialWeather?: string;
  initialTerrain?: string;
  seed: string;
}

const ROLE_STAGE_CONFIGS: Array<{
  role: Exclude<BattleRole, 'OTHER'>;
  stage: number;
  levelCap: number;
  roomType: 'BOSS' | 'RIVAL' | 'TEAM_HIDEOUT';
}> = [
  { role: 'GYM', stage: 3, levelCap: 45, roomType: 'BOSS' },
  { role: 'GYM', stage: 6, levelCap: 68, roomType: 'BOSS' },
  { role: 'ELITE', stage: 9, levelCap: 82, roomType: 'BOSS' },
  { role: 'ELITE', stage: 11, levelCap: 88, roomType: 'BOSS' },
  { role: 'CHAMPION', stage: 12, levelCap: 95, roomType: 'BOSS' },
  { role: 'RIVAL', stage: 7, levelCap: 72, roomType: 'RIVAL' },
  { role: 'RIVAL', stage: 13, levelCap: 100, roomType: 'RIVAL' },
  { role: 'TEAM_BOSS', stage: 8, levelCap: 78, roomType: 'TEAM_HIDEOUT' },
];

export function generateArenaMatchups(opts: {
  pairCount: number;
  format: 'singles' | 'doubles' | 'mixed';
  seed: string;
  difficulty?: DifficultyPreset;
  roles?: Array<Exclude<BattleRole, 'OTHER'>>;
}): ArenaMatchup[] {
  const difficulty = opts.difficulty ?? 'BRUTAL';
  const allowedConfigs = opts.roles && opts.roles.length > 0
    ? ROLE_STAGE_CONFIGS.filter((c) => opts.roles!.includes(c.role))
    : ROLE_STAGE_CONFIGS;

  const matchups: ArenaMatchup[] = [];
  for (let i = 0; i < opts.pairCount; i++) {
    const cfg = allowedConfigs[i % allowedConfigs.length];
    const doubles =
      opts.format === 'doubles'
        ? true
        : opts.format === 'singles'
          ? false
          : i % 10 >= 7; // 70% singles, 30% doubles in mixed mode

    const enc1 = generateTrainerEncounter({
      seed: `${opts.seed}-pair-${i}-a`,
      stage: cfg.stage,
      levelCap: cfg.levelCap,
      softLevelCap: cfg.levelCap,
      diffBonus: 0,
      difficulty,
      roomType: cfg.roomType,
      hideoutRole: cfg.roomType === 'TEAM_HIDEOUT' ? 'LEADER' : undefined,
      doubles,
    });

    const enc2 = generateTrainerEncounter({
      seed: `${opts.seed}-pair-${i}-b`,
      stage: cfg.stage,
      levelCap: cfg.levelCap,
      softLevelCap: cfg.levelCap,
      diffBonus: 0,
      difficulty,
      roomType: cfg.roomType,
      hideoutRole: cfg.roomType === 'TEAM_HIDEOUT' ? 'LEADER' : undefined,
      doubles,
    });

    const enabledGimmicks: BattleGimmickId[] =
      cfg.stage >= 8 ? ['mega', 'zmove', 'dynamax', 'tera'] : ['mega', 'tera'];

    matchups.push({
      id: `${cfg.role.toLowerCase()}-s${cfg.stage}-${doubles ? 'd' : 's'}-${i}`,
      role: cfg.role,
      stage: cfg.stage,
      doubles,
      difficulty,
      p1Team: enc1.enemyTeam,
      p2Team: enc2.enemyTeam,
      enabledGimmicks,
      initialWeather: enc2.initialWeather,
      initialTerrain: enc2.initialTerrain,
      seed: `${opts.seed}-match-${i}`,
    });
  }
  return matchups;
}

export function buildPackedTeam(team: RogueMonInstance[]): ReturnType<typeof toShowdownSet>[] {
  return team.map((m) => toShowdownSet(m));
}
