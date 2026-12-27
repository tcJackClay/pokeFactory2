import assert from 'node:assert/strict';
import test from 'node:test';
import type { CatchingContestData, ContestScore } from '../packages/shared/src/index.js';
import { contestBreakdown } from '../apps/web/src/utils/contestBreakdown.js';

function fixture() {
  const mon = { speciesId: 'aron', ivs: { hp: 18 }, shiny: false };
  const data = { candidates: [{ mon }], scoringStat: 'hp', themeType: 'Steel', targetScore: 349 } as CatchingContestData;
  const result = { speciesId: mon.speciesId, outcome: 'CAUGHT', totalScore: 358, caughtMon: mon } as ContestScore;
  return { data, result };
}

test('the winning 358-point steel catch shows the 65-point bonus only after judging', () => {
  const { data, result } = fixture();
  assert.equal(contestBreakdown(data), null);
  const detail = contestBreakdown(data, result)!;
  assert.deepEqual(detail.rows.map(row => row.value), [125, 132, 36, 65]);
  assert.equal(detail.rows[3].label, '钢系符合主题');
  assert.equal(detail.withoutTheme, 293);
  assert.equal(detail.rounded, false);
});

test('a non-theme shiny shows its actual 90-point bonus without inventing a theme match', () => {
  const { data, result } = fixture();
  data.candidates[0].mon.shiny = true;
  data.themeType = 'Fire';
  result.totalScore = 383;
  const detail = contestBreakdown(data, result)!;
  assert.equal(detail.withoutTheme, null);
  assert.deepEqual(detail.rows.map(row => row.value), [125, 132, 36, 0, 90]);
});

test('unsettled catches, misses, mismatched results and missing candidates have no breakdown', () => {
  const { data, result } = fixture();
  assert.equal(contestBreakdown(data, { ...result, outcome: 'FLED' }), null);
  assert.equal(contestBreakdown(data, { ...result, caughtMon: null }), null);
  assert.equal(contestBreakdown(data, { ...result, totalScore: 400 }), null);
  assert.equal(contestBreakdown({ ...data, candidates: [] }, result), null);
});
