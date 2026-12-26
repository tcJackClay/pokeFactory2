import assert from 'node:assert/strict';
import test from 'node:test';
import { createRogueMon } from '../packages/battle-adapter/src/monFactory.js';
import { RogueBattleSession } from '../packages/battle-adapter/src/RogueBattleSession.js';
import { classifyMoveTarget, getDoublesMoveScopeTag, previewBattleMove, targetEffectiveness } from '../apps/web/src/components/battleMovePreview.js';

const mon = (speciesId: string, customMoves: string[], item = '') => createRogueMon({
  uid: speciesId, speciesId, level: 50, nature: 'Hardy', fixedIv: 31, rng: () => 0.27, customMoves, item,
});
const setup = (gimmick: 'dynamax' | 'zmove') => new RogueBattleSession(
  [mon('dragonite', ['Extreme Speed', 'Protect', 'Outrage', 'Earthquake'], gimmick === 'zmove' ? 'Normalium Z' : '')],
  [mon('snorlax', ['Splash'])], {
    kind: 'BOSS', enemyName: 'test', difficulty: 'EASY', stage: 5, levelCap: 50,
    enemyGimmicksEnabled: false, enabledGimmicks: [gimmick],
    gimmickCharges: { [gimmick]: true }, isKeyBattle: true, battleSeed: 'preview',
  });

test('random enemy, all opponents, all nearby combatants and field effects have distinct previews', () => {
  assert.equal(getDoublesMoveScopeTag(classifyMoveTarget('randomNormal'))?.label, '随机1只');
  assert.equal(classifyMoveTarget('allAdjacentFoes'), 'spread_foes');
  assert.equal(classifyMoveTarget('allAdjacent'), 'spread_all');
  assert.equal(classifyMoveTarget('all'), 'field');
  assert.equal(classifyMoveTarget('foeSide'), 'foe_field');
  const move = setup('dynamax').getSnapshot().availableMoves[2];
  assert.equal(move.target, 'randomNormal');
  const mixed = { ...move, effectivenessByTarget: { 1: 0, 2: 2 } };
  assert.equal(targetEffectiveness(mixed, 1, true), undefined);
  assert.equal(targetEffectiveness({ ...mixed, target: 'normal' }, 2, true), 2);
});

test('Extreme Speed loses its +2 on Max Strike, Max Guard retains priority and disarming restores base', () => {
  const battle = setup('dynamax');
  const before = battle.getSnapshot();
  const base = before.availableMoves[0];
  assert.equal(base.priority, 2);
  const preview = previewBattleMove(base, 'dynamax', before.gimmickState);
  assert.equal(preview.id, 'maxstrike');
  assert.equal(preview.priority, 0);
  const guard = previewBattleMove(before.availableMoves[1], 'dynamax', before.gimmickState);
  assert.equal(guard.id, 'maxguard');
  assert.equal(guard.priority, 4);
  assert.equal(previewBattleMove(base, null, before.gimmickState), base);
  assert.equal(base.priority, 2);
  const after = battle.submitAction({ type: 'move', moveSlot: 1, gimmick: 'dynamax' });
  assert.equal(after.availableMoves[0]?.priority, preview.priority);
  assert.equal(after.availableMoves[1]?.priority, guard.priority);
});

test('an offensive Z move no longer borrows the base priority, a status Z move keeps it', () => {
  const before = setup('zmove').getSnapshot();
  const strike = previewBattleMove(before.availableMoves[0], 'zmove', before.gimmickState);
  assert.notEqual(strike.id, before.availableMoves[0].id);
  assert.equal(strike.priority, 0);
  const guard = previewBattleMove(before.availableMoves[1], 'zmove', before.gimmickState);
  assert.equal(guard.priority, 4);
});
