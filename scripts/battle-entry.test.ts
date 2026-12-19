import assert from 'node:assert/strict';
import test from 'node:test';
import { createRogueMon, RogueBattleSession } from '../packages/battle-adapter/src/index.js';
import { allFainted, hasReachableNurse, hasRevive, rentalRoster } from '../apps/web/src/utils/battleEntry.js';

const config = {
  stage: 8, levelCap: 88, difficulty: 'EASY', enemyName: 'Trainer', battleSeed: 'C02-7',
} as const;

function member(uid: string, hp: number) {
  const mon = createRogueMon({
    uid, speciesId: 'azumarill', level: 88, customMoves: ['Aqua Jet', 'Hydro Pump'],
    fixedIv: 19, nature: 'Hardy', rng: () => 0.2,
  });
  return { ...mon, currentHp: hp };
}

function sim(session: RogueBattleSession) {
  return (session as unknown as { battle: { ended: boolean, winner?: string, p1: { pokemonLeft: number } } }).battle;
}

for (const kind of ['BOSS', 'TRAINER', 'WILD'] as const) {
  test(`${kind} mirrors an actual turn-zero loss without counting old KOs or accepting actions`, () => {
    for (const team of [[member('a', 0)], [member('a', 0), member('b', 0)]]) {
      const session = new RogueBattleSession(team, [member('foe', 80)], { ...config, kind });
      const before = session.getSnapshot();
      assert.equal(sim(session).ended, true);
      assert.equal(sim(session).winner, config.enemyName);
      assert.equal(sim(session).p1.pokemonLeft, 0);
      assert.equal(before.turn, 0);
      assert.equal(before.outcome, 'LOSE');
      assert.equal(before.forceSwitch, false);
      assert.equal(before.canCatch, false);
      assert.equal(before.canRun, false);
      assert.deepEqual(before.availableMoves, []);
      assert.equal(before.faintedInBattle, 0);
      assert.equal(before.moneyReward, 0);
      assert.equal(before.expGainedTotal, 0);
      assert.ok(!before.caughtMon);
      assert.equal(before.logs.filter(line => line.text.includes('都失去了战斗能力')).length, 1);
      const saved = session.exportSyncedParty();
      assert.deepEqual(saved.map(m => [m.uid, m.currentHp]), team.map(m => [m.uid, 0]));
      for (const action of [
        { type: 'move', moveSlot: 1 }, { type: 'switch', partySlot: 2 }, { type: 'run' },
        { type: 'ball', ballId: 'poke-ball' }, { type: 'heal', itemId: 'revive', partySlot: 1 },
      ] as const) {
        assert.deepEqual(session.submitAction(action), before);
      }
      assert.deepEqual(session.exportSyncedParty(), saved);
      assert.deepEqual(session.getSnapshot(), before);
    }
  });

  test(`${kind} accepts a lone 1 HP survivor even on the bench, including doubles fallback`, () => {
    for (const team of [[member('lead', 1)], [member('out', 0), member('lead', 1)]]) {
      const foes = [member('one', 80), member('two', 80)];
      const session = new RogueBattleSession(team, foes, { ...config, kind, doubles: true });
      const before = session.getSnapshot();
      assert.equal(sim(session).ended, false);
      assert.equal(before.turn, 1);
      assert.equal(before.outcome, 'ONGOING');
      assert.equal(before.doubles, false);
      assert.equal(before.playerActive?.uid, 'lead');
      assert.equal(before.playerActive?.hp, 1);
      assert.ok(before.availableMoves.length);
      assert.equal(before.faintedInBattle, 0);
      assert.deepEqual(session.exportSyncedParty().map(m => m.uid), team.map(m => m.uid));
    }
  });
}

test('Two living players still open a normal doubles turn', () => {
  const session = new RogueBattleSession([member('a', 1), member('b', 1)], [member('x', 80), member('y', 80)],
    { ...config, kind: 'TRAINER', doubles: true });
  assert.equal(session.getSnapshot().doubles, true);
  assert.equal(session.getSnapshot().outcome, 'ONGOING');
});

test('Entry warnings require a real non-empty team with zero HP throughout', () => {
  const dead = { currentHp: 0 };
  assert.equal(allFainted([dead, dead]), true);
  assert.equal(allFainted([dead, { currentHp: 1 }]), false);
  assert.equal(allFainted([]), false);
  assert.equal(allFainted(undefined), false);
  assert.equal(allFainted([dead, { currentHp: -1 }]), false);
  assert.equal(allFainted([{ currentHp: NaN }]), false);
});

test('Rental preview and launch use the current rental order, even when the real team has no survivors', () => {
  const original = [member('own', 0)];
  const offered = [member('rental-a', 0), member('rental-b', 1)];
  const ordered = [...offered].reverse();
  assert.equal(allFainted(original), true);
  assert.equal(rentalRoster([], offered), offered);
  assert.equal(rentalRoster(ordered, offered), ordered);
  assert.equal(allFainted(rentalRoster(ordered, offered)), false);
  assert.equal(allFainted(rentalRoster([], [member('rental', 0)])), true);
  assert.deepEqual(rentalRoster([]), []);
});

test('Only in-stock revives and an accessible nurse qualify as recovery options', () => {
  assert.equal(hasRevive({ revive: 0, 'max-revive': 0, potion: 3 }), false);
  assert.equal(hasRevive({ revive: 1 }), true);
  assert.equal(hasRevive({ 'max-revive': 1 }), true);
  const nodes = ['DAYCARE', 'FULL', 'SHOP', 'BATTLE'].map(subType => ({ id: subType, subType, roomType: 'RESTSTOP' as const }));
  const run = { completedNodeIds: [], nodes: [...nodes, { id: 'CALM', roomType: 'ROUTE' as const, subType: 'CALM' }] };
  assert.equal(hasReachableNurse(run, ['CALM', 'SHOP', 'BATTLE']), false);
  assert.equal(hasReachableNurse(run, ['DAYCARE']), true);
  assert.equal(hasReachableNurse(run, ['FULL']), true);
  assert.equal(hasReachableNurse({ ...run, activeNodeId: 'CALM' }, ['DAYCARE', 'CALM']), false);
  assert.equal(hasReachableNurse({ ...run, completedNodeIds: ['FULL'] }, ['FULL']), false);
});
