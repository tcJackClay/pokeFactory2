import assert from 'node:assert/strict';
import test from 'node:test';
import { flaskAction, livingPartyRestored, nurseMessage, rivalWinMessage } from '../apps/web/src/utils/recoveryFeedback.js';

test('rival victories only promise recovery for conscious teammates', () => {
  assert.equal(rivalWinMessage('劲敌', {}), '击败 劲敌 · 出口解封 · 未倒下的队员已完全恢复');
  assert.equal(rivalWinMessage('劲敌', { healingFlaskEnabled: true, enabledGimmicks: [] }),
    '击败 劲敌 · 出口解封 · 未倒下的队员回复一半 HP');
  assert.match(flaskAction, /未倒下/);
  assert.match(livingPartyRestored, /未倒下/);
});

test('rival recharge and nurse refill notices follow their individual unlocks', () => {
  for (const healingFlaskEnabled of [false, true]) {
    const enabled = rivalWinMessage('劲敌', { healingFlaskEnabled, enabledGimmicks: ['mega', 'tera'] });
    assert.equal(enabled, rivalWinMessage('劲敌', { healingFlaskEnabled }) + ' · 获得星愿充能核 ×1');
    assert.equal(nurseMessage({ healingFlaskEnabled }), healingFlaskEnabled ? '全队已恢复，水壶已补满' : '全队已恢复');
  }
  assert.equal(nurseMessage({}), '全队已恢复');
});
