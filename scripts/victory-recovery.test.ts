import assert from 'node:assert/strict';
import test from 'node:test';
import { createRogueMon } from '../packages/battle-adapter/src/index.js';
import { balanceRoom } from './balance-run-fixture.js';

const mon = (speciesId: string) => createRogueMon({
  uid: speciesId, speciesId, level: 39, fixedIv: 31, nature: 'Hardy', rng: () => 0.5, customMoves: ['Tackle'],
});
const seeds = { ROUTE: 'review-0', RESTSTOP: 'review-1', TEAM_HIDEOUT: 'review-2', BOSS: 'review-0' };

async function checkVictory(
  room: keyof typeof seeds, card: 'brendan' | 'silver', flask: 'none' | 'empty' | 'full', ordinary = false,
) {
  const { run, nodeId, enter, post, current } = await balanceRoom(seeds[room], 3, room, flask !== 'none');
  const rival = !ordinary && (room === 'ROUTE' || room === 'RESTSTOP');
  if (rival) run.rivalEncounterStages = [3];
  run.equippedCardId = card;
  if (flask === 'empty') run.flaskCharges = 0;
  run.party = ['mudkip', 'treecko', 'torchic', 'zigzagoon', 'pidgey'].map(mon);
  const entered = await enter();
  const hideout = room === 'TEAM_HIDEOUT';
  if (hideout) {
    assert.equal(entered.hideoutRaid?.healNoteZh, '通关后存活队员全恢复');
    if (!ordinary) {
      await post('sync-route-step', { nodeId, outcome: 'WIN', party: run.party, bag: run.bag,
        battleKind: 'TRAINER', clearedTrainerId: 'hideout_grunt', moneyDelta: 0 });
    }
  }
  const before = current();
  const money = before.money;
  const party = structuredClone(before.party);
  Object.assign(party[0], { currentHp: 20, status: 'brn' });
  party[0].moves[0].pp = 2;
  party[1].moves[0].pp = 0;
  party[2].status = 'par';
  for (const down of party.slice(3)) {
    down.currentHp = 0;
    down.moves[0].pp = 1;
  }
  const report = { nodeId, outcome: 'WIN', party, bag: before.bag, moneyDelta: 0 };
  if (rival || ordinary) {
    await post('sync-route-step', { ...report, battleKind: 'TRAINER', isRivalGatekeeper: rival,
      clearedTrainerId: rival ? 'rival_' + nodeId : hideout ? 'hideout_grunt' : 'trainer_0' });
  } else {
    await post('complete-node', report);
  }
  const after = current();
  const health = (m: typeof party[number]) => [m.currentHp, m.status || '', m.moves[0].pp];
  assert.equal(after.party.length, 5);
  for (const [i, m] of after.party.entries()) {
    assert.deepEqual(health(m), !ordinary && i < 3 ? [m.maxHp, '', m.moves[0].maxPp] : health(party[i]), m.uid);
  }
  assert.equal(after.money - money, !ordinary && card === 'silver' && room !== 'BOSS' ? 800 : 0);
  assert.equal(after.flaskCharges ?? 0, flask === 'full' ? 1 : 0);
  assert.equal(after.stage, room === 'BOSS' ? 4 : 3);
}

for (const room of Object.keys(seeds) as (keyof typeof seeds)[]) {
  test(`${room}: victory restores living members independent of flask and card`, async () => {
    for (const card of ['brendan', 'silver'] as const) {
      for (const flask of ['none', 'empty', 'full'] as const) await checkVictory(room, card, flask);
    }
  });
}

test('ordinary trainer and hideout guard do not grant victory recovery or Silver bounty', async () => {
  for (const room of ['ROUTE', 'TEAM_HIDEOUT'] as const) await checkVictory(room, 'silver', 'full', true);
});
