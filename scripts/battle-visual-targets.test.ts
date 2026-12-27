import assert from 'node:assert/strict';
import test from 'node:test';
import { createRogueMon } from '../packages/battle-adapter/src/monFactory.js';
import { RogueBattleSession } from '../packages/battle-adapter/src/RogueBattleSession.js';
import { attackTargets, hitLabel, resultLabel } from '../apps/web/src/components/battleVfx/targets.js';

const member = (speciesId: string, move: string) => createRogueMon({
  uid: speciesId, speciesId, level: 50, nature: 'Hardy', fixedIv: 31, rng: () => 0.25, customMoves: [move],
});
const config = { battleSeed: 'visual-test', kind: 'WILD', enemyName: 'test', levelCap: 50, stage: 0, difficulty: 'EASY' } as const;
function use(move: string, foe = 'snorlax', response = 'Splash') {
  const session = new RogueBattleSession([member('pikachu', move)], [member(foe, response)], config);
  const next = session.submitAction({ type: 'move', moveSlot: 1 });
  const played = next.lastTurnMoves!.find(m => m.attackerSide === 'player')!;
  return { next, played, targets: attackTargets(played, next) };
}

test('blocked, failed, charging and immune turns have no successful impact', () => {
  const blocked = use('Tackle', 'snorlax', 'Protect');
  assert.deepEqual(blocked.targets, [{ side: 'enemy', slot: 0, result: 'blocked' }]);
  assert.equal(blocked.played.hits?.[0].hpAfter, undefined);
  assert.equal(use('Recover').targets[0].result, 'failed');
  assert.equal(use('Tackle', 'gastly').targets[0].result, 'immune');
  const charge = use('Solar Beam');
  assert.ok(charge.played.preparing);
  assert.deepEqual(charge.targets, [{ side: 'player', slot: 0, result: 'support' }]);
});

test('true multi-hit messages report the actual count, a one-hit combo does not', () => {
  const twice = use('Double Kick');
  assert.equal(twice.played.hits?.[0].hitCount, 2);
  assert.match(hitLabel(twice.played.hits![0])!, /^2 次/);
  const single = use('Close Combat');
  assert.equal(single.played.hits?.[0].hitCount, undefined);
  assert.doesNotMatch(hitLabel(single.played.hits![0]) ?? '', /次/);
});

test('the ally affected by Helping Hand is independent of the attacker', () => {
  const battle = new RogueBattleSession(
    [member('pikachu', 'Helping Hand'), member('squirtle', 'Tackle')],
    [member('snorlax', 'Splash'), member('eevee', 'Splash')], { ...config, doubles: true });
  battle.submitAction({ type: 'move', moveSlot: 1, targetSlot: -2 });
  const next = battle.submitAction({ type: 'move', moveSlot: 1, targetSlot: 1 });
  const help = next.lastTurnMoves!.find(m => m.moveId === 'helpinghand')!;
  assert.deepEqual(attackTargets(help, next), [{ side: 'player', slot: 1, result: 'support' }]);
});

test('a spread miss in one slot never suppresses another target or implies extra hits', () => {
  const { played, next } = use('Rock Slide');
  const mixed = attackTargets({ ...played, missed: true, targetResults: [
    { side: 'enemy', slot: 1, result: 'miss' },
    { side: 'player', slot: 1, result: 'blocked' },
  ], hits: [{ side: 'enemy', slot: 0, hpAfter: 8 }] }, next);
  assert.deepEqual(mixed.map(t => [t.side, t.slot, resultLabel(t.result!)]), [
    ['enemy', 1, '未命中'], ['player', 1, '挡住'], ['enemy', 0, undefined],
  ]);
});

test('a spread debuff marks both the guarded slot and the affected opponent', () => {
  const battle = new RogueBattleSession(
    [member('tyranitar', 'Growl'), member('squirtle', 'Splash')],
    [member('eevee', 'Protect'), member('snorlax', 'Splash')], { ...config, battleSeed: 'audit-1', doubles: true });
  battle.submitAction({ type: 'move', moveSlot: 1 });
  const next = battle.submitAction({ type: 'move', moveSlot: 1 });
  const growl = next.lastTurnMoves!.find(m => m.moveId === 'growl')!;
  const actual = attackTargets(growl, next).sort((a, b) => a.slot - b.slot);
  assert.deepEqual(actual, [
    { side: 'enemy', slot: 0, result: 'blocked' },
    { side: 'enemy', slot: 1, result: 'support' },
  ]);
});
