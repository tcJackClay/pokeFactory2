export const ROOM_TYPES = [
  'ROUTE',
  'PASS',
  'RESTSTOP',
  'LEGENDARY',
  'TEAM_HIDEOUT',
  'WILD_DEN',
  'HONEY_TREE',
  'GAMESHOW',
  'DARK_DEAL',
  'LAB',
  'SHRINE',
  'CATCHING_CONTEST',
  'SIGN',
  'BATTLE_SIM',
  'MINIBOSS',
  'BOSS',
] as const;

export type RoomType = (typeof ROOM_TYPES)[number];

export const DIFFICULTY_PRESETS = ['EASY', 'AVERAGE', 'HARD', 'BRUTAL', 'CUSTOM'] as const;
export type DifficultyPreset = (typeof DIFFICULTY_PRESETS)[number];

export const GAME_MODES = ['STANDARD', 'RAINBOW', 'OFFICIAL', 'GAUNTLET', 'FAST_PATH'] as const;
export type GameMode = (typeof GAME_MODES)[number];

export const BATTLE_FORMATS = ['SINGLES', 'DOUBLES', 'MIXED'] as const;
export type BattleFormat = (typeof BATTLE_FORMATS)[number];

export const QUEST_CATEGORIES = [
  'ADVENTURE',
  'CHALLENGE',
  'HALL_OF_FAME',
  'COLLECTION',
] as const;
export type QuestCategory = (typeof QUEST_CATEGORIES)[number];

export const MAX_BOSS_STAGES = 14; // 8 Gyms + 4 Elite Four + 2 Champion fights
export const STARTER_MON_LEVEL = 10;
export const GYM_FIRST_LEVEL_CAP = 15;
export const GYM_LEVEL_CAP_JUMP = 10;
