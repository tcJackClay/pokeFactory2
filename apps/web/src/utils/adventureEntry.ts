import type { RunState } from '@rogue/shared';

export interface AdventureEntry {
  label: '备战' | '继续' | '结算' | '冒险';
  settledRunId?: string;
}

type EntryRun = Pick<RunState, 'id' | 'status' | 'difficulty' | 'seasonalEventId' | 'settlement' | 'victoryLap'>;

// Only an already paid result with no open choice can be skipped by the preparation shortcut.
export function getAdventureEntry(run: EntryRun | null, pending = false): AdventureEntry {
  if (!run) return { label: '备战' };
  if (run.status === 'ACTIVE') return { label: '继续' };
  const hasLapOffer = run.status === 'VICTORY' && run.difficulty !== 'EASY' &&
    !run.seasonalEventId && !run.victoryLap?.settlement;
  if (pending || hasLapOffer || (!run.settlement && !run.victoryLap?.settlement)) {
    return { label: '结算' };
  }
  return { label: '备战', settledRunId: run.id };
}

export function isPreparingFromReceipt(settledRunId?: string, requestedId?: string) {
  return !!settledRunId && requestedId === settledRunId;
}
