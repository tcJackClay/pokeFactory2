import questsData from '../data/quests.json' with { type: 'json' };
import trainersData from '../data/trainers.json' with { type: 'json' };
import type { QuestDefinition, TrainerDefinition } from '@rogue/shared';

export * from './client.js';
export * from './learnsets.js';
export * from './competitiveSets.js';
export * from './variants.js';
export * from './patchMode.js';

export const QUESTS: QuestDefinition[] = questsData as unknown as QuestDefinition[];
export const TRAINERS: TrainerDefinition[] = trainersData as unknown as TrainerDefinition[];
