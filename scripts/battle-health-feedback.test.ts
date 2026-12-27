import assert from 'node:assert/strict';
import test from 'node:test';
import { createRogueMon } from '../packages/battle-adapter/src/monFactory.js';
import { RogueBattleSession } from '../packages/battle-adapter/src/RogueBattleSession.js';
import { hpFrame, HP_TRAVEL_MS } from '../apps/web/src/components/useBattleHp.js';

function battle(missing: number, enemyMove: string) {
  const member = (speciesId: string, move: string, level: number) => createRogueMon({
    uid: speciesId, speciesId, level, nature: 'Hardy', fixedIv: 31, rng: () => 0.25, customMoves: [move],
  });
  const lead = member('snorlax', 'Splash', 50);
  lead.currentHp = lead.maxHp - missing;
  return new RogueBattleSession([lead], [member('pikachu', enemyMove, 1)], {
    battleSeed: 'hp-meter', kind: 'WILD', enemyName: 'test', levelCap: 50, stage: 0, difficulty: 'EASY',
  });
}

test('a potion and a one-point counter hit have distinct endpoints even when net HP is unchanged', () => {
  for (const missing of [1, 2]) {
    const session = battle(missing, 'Seismic Toss');
    const start = session.getSnapshot().playerActives[0];
    const result = session.submitAction({ type: 'heal', itemId: 'potion' });
    const atFull = result.itemRecovery;
    assert.ok(atFull);
    assert.equal(atFull.uid, start.uid);
    assert.equal(atFull.slot, 0);
    assert.equal(atFull.hp - start.hp, missing);
    assert.equal(atFull.hp, start.maxHp);
    assert.equal(result.lastTurnMoves?.[0].hits?.[0].hpAfter, start.maxHp - 1);
    assert.equal(result.playerActives[0].hp, start.maxHp - 1);
    assert.equal(session.submitAction({ type: 'move', moveSlot: 1 }).itemRecovery, undefined);
  }
});

test('a rejected full-health potion does not repeat the old move or a previous recovery', () => {
  const session = battle(1, 'Splash');
  const result = session.submitAction({ type: 'heal', itemId: 'potion' });
  assert.ok(result.itemRecovery && result.lastTurnMoves?.length);
  const rejected = session.submitAction({ type: 'heal', itemId: 'potion' });
  assert.ok(rejected.lastHealRejected);
  assert.equal(rejected.itemRecovery, undefined);
  assert.equal(rejected.lastTurnMoves, undefined);
  assert.equal(rejected.turn, result.turn);
});

test('the main HP fill is monotone, damage leaves a trail and recovery highlights only the new part', () => {
  for (const [from, to] of [[30, 31], [31, 30], [90, 0], [122, 3], [12, 12]]) {
    let last = from;
    for (let t = 0; t <= HP_TRAVEL_MS; t++) {
      const frame = hpFrame(from, to, t);
      assert.ok(to > from ? frame.value >= last : frame.value <= last);
      assert.ok(frame.trail >= frame.value);
      assert.ok(frame.recoveredFrom <= frame.value);
      last = frame.value;
    }
    assert.equal(last, to);
    assert.deepEqual(hpFrame(from, to, 1000), { value: to, trail: to, recoveredFrom: to, change: 0 });
  }
  assert.ok(hpFrame(31, 30, HP_TRAVEL_MS).trail > 30);
  assert.equal(hpFrame(29, 31, HP_TRAVEL_MS).recoveredFrom, 29);
});
