import assert from 'node:assert/strict';
import test from 'node:test';
import { createRogueMon, RogueBattleSession } from '../packages/battle-adapter/src/index.js';

const move = { type: 'move', moveSlot: 1 } as const;
const pump = { type: 'move', moveSlot: 2 } as const;
const swap = { type: 'switch', partySlot: 2 } as const;
const config = {
  kind: 'BOSS', enemyName: 'Boss', stage: 8, levelCap: 88, difficulty: 'EASY',
  overLevel: true, battleSeed: 'C02-7',
} as const;

function member(speciesId: string, level: number, ability: string, customMoves: string[], item = '', nature = 'Hardy') {
  return createRogueMon({
    uid: speciesId, speciesId, level, ability, customMoves, item, nature,
    fixedIv: speciesId === 'dugtrioalola' ? 31 : 19, rng: () => 0.2,
  });
}

const lead = (level: number, nature?: string) =>
  member('azumarill', level, 'Huge Power', ['Aqua Jet', 'Hydro Pump', 'Superpower'], '', nature);
const foe = (item = '') => member('dugtrioalola', 87, 'Tangling Hair', ['Iron Head'], item, 'Adamant');

// A pre-fainted bench member has never been queued for fainting. Start healthy and
// actually take a KO before using the item, then take another KO on the same member.
function reviveAndFaint(itemId: 'revive' | 'max-revive', orb = false, reserve = false) {
  const first = lead(orb ? 88 : 10);
  const team = [first, member('jynx', 88, 'Forewarn', ['Psychic'])];
  if (reserve) team.push(member('magikarp', 5, 'Swift Swim', ['Splash']));
  const session = new RogueBattleSession(team, [foe(orb ? 'Life Orb' : '')], config);

  if (orb) session.submitAction(move);
  const firstKO = session.submitAction(pump);
  assert.equal(firstKO.playerActive?.fainted, true);
  assert.equal(firstKO.forceSwitch, true);
  assert.equal(session.submitAction(swap).playerActive?.uid, 'jynx');

  const healed = session.submitAction({ type: 'heal', itemId, partySlot: 2 });
  const revived = healed.playerParty.find((p) => p.uid === first.uid);
  assert.equal(revived?.hp, itemId === 'max-revive' ? first.maxHp : Math.floor(first.maxHp / 2));
  assert.equal(revived?.fainted, false);
  assert.equal(revived?.status, '');
  assert.equal(healed.forceSwitch, true);
  assert.equal(session.submitAction(swap).playerActive?.uid, first.uid);

  const secondKO = session.submitAction(pump);
  assert.equal(secondKO.playerActive?.hp, 0);
  assert.equal(secondKO.playerActive?.fainted, true);
  assert.equal(secondKO.moneyReward, 0);
  assert.equal(secondKO.enemyPartyRemaining, orb ? 0 : 1);
  assert.equal(secondKO.forceSwitch, reserve);
  assert.equal(secondKO.outcome, reserve ? 'ONGOING' : 'LOSE');
  return session;
}

for (const item of ['revive', 'max-revive'] as const) {
  test(`A second KO after ${item} ends the battle with no reserves`, () => {
    const session = reviveAndFaint(item);
    assert.ok(session.exportSyncedParty().every((p) => p.currentHp === 0));
    assert.equal(session.submitAction(move).outcome, 'LOSE');
  });
}

test('A second KO after a revive requires switching when a reserve survives', () => {
  const session = reviveAndFaint('revive', false, true);
  const next = session.submitAction({ type: 'switch', partySlot: 3 });
  assert.equal(next.playerActive?.uid, 'magikarp');
  assert.equal(next.forceSwitch, false);
  assert.equal(next.outcome, 'ONGOING');
});

test('A revived last member fainting before enemy Life Orb recoil cannot earn a win', () => {
  const session = reviveAndFaint('revive', true);
  assert.ok(session.exportSyncedParty().every((p) => p.currentHp === 0));
});

test('Life Orb mutual KOs without revival retain the simulator winner in either direction', () => {
  const enemyLast = new RogueBattleSession([lead(88, 'Adamant')], [foe('Life Orb')], {
    ...config, battleSeed: 'C02-5',
  });
  enemyLast.submitAction(move);
  const loss = enemyLast.submitAction(pump);
  assert.equal(loss.playerActive?.fainted, true);
  assert.equal(loss.enemyPartyRemaining, 0);
  assert.equal(loss.outcome, 'LOSE');
  assert.equal(loss.moneyReward, 0);

  const playerLast = new RogueBattleSession(
    [{ ...foe('Life Orb'), currentHp: 1 }], [member('azumarill', 10, 'Huge Power', ['Hydro Pump'])], config,
  );
  const win = playerLast.submitAction(move);
  assert.equal(win.playerActive?.fainted, true);
  assert.equal(win.enemyPartyRemaining, 0);
  assert.equal(win.outcome, 'WIN');
  assert.ok(win.moneyReward > 0);
  assert.equal(playerLast.exportSyncedParty()[0].currentHp, 0);
});
