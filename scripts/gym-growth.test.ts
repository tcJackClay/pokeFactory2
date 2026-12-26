import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyExpGain, createRogueMon, getMonPendingEvoIds, RogueBattleSession,
} from '../packages/battle-adapter/src/index.js';
import {
  getPlayerBattleExpCap, getProgressSyncTargetLevel, getRareCandyAllowance,
} from '../packages/rogue-core/src/index.js';
import type { RunState } from '../packages/shared/src/index.js';
import { balanceRoom } from './balance-run-fixture.js';

const mudbray = (level = 25) => createRogueMon({
  uid: 'mudbray', speciesId: 'mudbray', level, customMoves: ['Bulldoze'], fixedIv: 31, nature: 'Hardy', rng: () => 0.5,
});

async function opening(card = 'brendan') {
  const fixture = await balanceRoom('review-0', 2, 'ROUTE');
  const { run } = fixture;
  run.levelOffset = 6;
  run.softLevelCap = 29;
  run.equippedCardId = card;
  run.party = [mudbray()];
  run.rivalEncounterStages = [2];
  return fixture;
}

test('Gym 3 only raises the first player battle EXP cap in normal standard singles', async () => {
  const { run } = await opening();
  const original = structuredClone(run);
  assert.equal(getPlayerBattleExpCap(run), 30);
  assert.deepEqual(run, original);
  assert.equal(getPlayerBattleExpCap(run, true), 29);
  const controls: Partial<RunState>[] = [
    { stage: 1 }, { stage: 3 }, { levelCap: 36 }, { patchMode: true }, { seasonalEventId: 'season' },
    { campaignId: 'gauntlet' }, { difficulty: 'EASY' }, { difficulty: 'BRUTAL' },
    { battleFormat: 'DOUBLES' }, { battleFormat: 'MIXED' }, { victoryLapCount: 1 },
    { configLab: { expAll: true, overLevel: true } },
    { configLab: { expAll: true, overLevel: false, rainbowMode: true } },
  ];
  for (const other of controls) assert.equal(getPlayerBattleExpCap({ ...run, ...other }), 29, JSON.stringify(other));
  for (const softLevelCap of [undefined, 28, 30, 32, 33, 34, 35]) {
    assert.equal(getPlayerBattleExpCap({ ...run, softLevelCap }), softLevelCap ?? 35);
  }
  run.party = [mudbray(30)];
  assert.equal(getProgressSyncTargetLevel(run), 29);
  const candy = getRareCandyAllowance(run, 'mudbray');
  assert.ok(candy.allowed && candy.wouldExceedSoftCap);
  assert.equal(candy.softCap, 29);
  assert.equal(applyExpGain(run.party[0], 999, 35, { softLevelCap: getPlayerBattleExpCap(run) }).expGained, 0);
});

for (const [card, second] of [['brendan', 33], ['wally', 34]] as const) {
  test(`Gym 3: ${card} advances through 30, ${second}, 35 while rival generation uses 29`, async () => {
    const { run, enter, current, post, nodeId } = await opening(card);
    const room = await enter();
    const rival = room.routeExplore?.gatekeeperRival;
    assert.ok(rival);
    assert.deepEqual(rival.enemyTeam.map(m => m.level), [28, 28, 28, 29]);
    const caps = [30, second, 35];
    for (const [i, level] of caps.entries()) {
      const live = current();
      assert.equal(live.softLevelCap, i === 0 ? 29 : level);
      assert.equal(getPlayerBattleExpCap(live), level);
      const enemy = createRogueMon({
        uid: 'vulpix', speciesId: 'vulpix', level: 18, customMoves: ['Splash'], fixedIv: 31, rng: () => 0.5,
      });
      const battle = new RogueBattleSession(live.party, [enemy], {
        kind: 'TRAINER', enemyName: '成长测试', battleSeed: 'gym-3-' + i, levelCap: live.levelCap,
        softLevelCap: getPlayerBattleExpCap(live),
      });
      const result = battle.submitAction({ type: 'move', moveSlot: 1 });
      assert.equal(result.outcome, 'WIN');
      const party = battle.exportSyncedParty();
      assert.equal(party[0].level, level);
      if (i === 0) {
        assert.equal(result.expGainedTotal, 11375);
        assert.deepEqual(getMonPendingEvoIds(party[0]), ['mudsdale']);
      }
      await post('sync-route-step', {
        nodeId, outcome: 'WIN', battleKind: 'TRAINER', party, bag: live.bag, moneyDelta: 0,
        clearedTrainerId: i === 0 ? rival.id : 'trainer_' + i, isRivalGatekeeper: i === 0,
      });
      assert.equal(current().party[0].level, level);
      assert.equal(current().levelCap, 35);
    }
    assert.equal(current().levelOffset, 0);
  });
}

test('fleeing and catching do not advance the first EXP step or grant a free level', async () => {
  const { enter, current, post, nodeId } = await opening();
  await enter();
  for (const outcome of ['FLED', 'CAUGHT']) {
    const live = current();
    const caughtMon = outcome === 'CAUGHT' ? createRogueMon({
      uid: 'wild', speciesId: 'vulpix', level: 18, rng: () => 0.5,
    }) : undefined;
    await post('sync-route-step', {
      nodeId, outcome, battleKind: 'WILD', bag: live.bag, moneyDelta: 0, caughtMon,
      wildSpeciesId: 'vulpix', party: caughtMon ? [...live.party, caughtMon] : live.party,
    });
    assert.equal(current().party[0].level, 25);
    assert.equal(current().levelOffset, 6);
    assert.equal(current().softLevelCap, 29);
  }
});
