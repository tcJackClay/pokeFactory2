import assert from 'node:assert/strict';
import test from 'node:test';
import { getAdventureEntry, isPreparingFromReceipt } from '../apps/web/src/utils/adventureEntry.js';
import type { VictoryLapState } from '../packages/shared/src/run.js';

const settlement = {
  isVictory: false, roomsCleared: 5, badges: 1, battlesWon: 4, difficultyRate: 1,
  hubMoneyAwarded: 1550, buildingSuppliesAwarded: 1, score: 425, settledAt: '2026-01-01',
};
const paid = { id: 'run-1', status: 'DEFEAT', difficulty: 'AVERAGE', settlement } as const;
const champion = { ...paid, status: 'VICTORY', settlement: { ...settlement, isVictory: true } } as const;
const lap: VictoryLapState = {
  active: false, difficulty: 'AVERAGE', streak: 3, cycle: 1, selfMirrorUsed: false,
  defeatedChampionIds: [], defeatedHistory: [], currentOpponent: null,
  settlement: {
    difficulty: 'AVERAGE', totalWins: 3, isNewPersonalBest: true, previousBestStreak: 0,
    hubMoneyAwarded: 80, buildingSuppliesAwarded: 1, milestoneSuppliesAwarded: 1,
    newlyClaimedMilestones: [3], defeatedOpponents: [], settledAt: '2026-01-02',
  },
};

test('A paid result is skipped only by a preparation request for that exact run', () => {
  const before = structuredClone(paid);
  assert.deepEqual(getAdventureEntry(null), { label: '备战' });
  const entry = getAdventureEntry(paid);
  assert.deepEqual(entry, { label: '备战', settledRunId: paid.id });
  assert(isPreparingFromReceipt(entry.settledRunId, paid.id));
  assert(!isPreparingFromReceipt(entry.settledRunId));
  assert(!isPreparingFromReceipt('run-2', paid.id));
  assert(!isPreparingFromReceipt(undefined, undefined));
  assert.deepEqual(paid, before);
});

test('An ordinary or champion run in progress always resumes, even with an earlier settlement', () => {
  assert.deepEqual(getAdventureEntry({ ...paid, status: 'ACTIVE', settlement: undefined }), { label: '继续' });
  const activeLap = { ...lap, active: true, settlement: undefined };
  assert.deepEqual(getAdventureEntry({ ...champion, status: 'ACTIVE', victoryLap: activeLap }), { label: '继续' });
});

test('Unsettled results, still available laps and unfinished signatures keep their action screen', () => {
  assert.deepEqual(getAdventureEntry({ ...paid, settlement: undefined }), { label: '结算' });
  assert.deepEqual(getAdventureEntry(champion), { label: '结算' });
  assert.deepEqual(getAdventureEntry({ ...champion, difficulty: 'BRUTAL' }), { label: '结算' });
  assert.deepEqual(getAdventureEntry({ ...champion, victoryLap: lap }, true), { label: '结算' });
});

test('A completed lap, an easy win and a seasonal victory have no new lap offer', () => {
  const prepared = { label: '备战', settledRunId: paid.id };
  assert.deepEqual(getAdventureEntry({ ...champion, victoryLap: lap }), prepared);
  assert.deepEqual(getAdventureEntry({ ...champion, difficulty: 'EASY' }), prepared);
  assert.deepEqual(getAdventureEntry({ ...champion, seasonalEventId: 'christmas_2026' }), prepared);
});
