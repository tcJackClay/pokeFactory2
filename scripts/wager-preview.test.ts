import assert from 'node:assert/strict';
import test from 'node:test';
import { rentalWagerAmounts } from '../apps/web/src/utils/wagerPreview.js';

test('rental money wager quotes the actual stage payout and rounded loss', () => {
  const run = { stage: 1, money: 100, bag: { heals: {}, balls: {} } };
  assert.deepEqual(rentalWagerAmounts(run), {
    winText: '+₽2,300', loseText: '−₽40（40%）', itemLoseText: '−₽25（25%）',
  });
  assert.equal(rentalWagerAmounts({ ...run, money: 102 }).loseText, '−₽40（40%）');
  assert.equal(rentalWagerAmounts({ ...run, money: 0 }).loseText, '扣款 ₽0');
  assert.equal(rentalWagerAmounts(run, { moneyLosePct: 40, moneyWin: 2600, itemLoseCount: 2 }).winText, '+₽2,600');
});

test('item wager counts regular supplies only, adds cash when short and never consumes anything', () => {
  const run = { stage: 0, money: 103, bag: {
    heals: { 'rare-candy': 5, 'pp-up': 2, 'ability-patch': 1, 'ability-capsule': 2, potion: 1 },
    balls: { 'master-ball': 3, 'poke-ball': 0 },
  } };
  const original = structuredClone(run);
  assert.equal(rentalWagerAmounts(run).itemLoseText, '常规补给 −1 · −₽25（25%）');
  assert.deepEqual(run, original);
  run.bag.balls['poke-ball'] = 3;
  assert.equal(rentalWagerAmounts(run).itemLoseText, '常规补给 −2');
  assert.equal(rentalWagerAmounts({ ...run, bag: { heals: {}, balls: {} }, money: 3 }).itemLoseText,
    '无补给或现金损失');
});
