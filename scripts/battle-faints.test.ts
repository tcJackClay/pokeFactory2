import assert from 'node:assert/strict';
import test from 'node:test';
import { createRogueMon, createShedinjaClone, evolveRogueMon, RogueBattleSession } from '../packages/battle-adapter/src/index.js';
import { countBattleFaints } from '../packages/game-engine/src/battleFaints.js';

function member(uid: string, speciesId = 'gastly', customMoves = ['Memento']) {
  return createRogueMon({ uid, speciesId, customMoves, level: 40, fixedIv: 19, nature: 'Hardy', rng: () => 0.2 });
}
const lead = () => member('lead', 'pawmot', ['Revival Blessing', 'Spark']);
const foe = () => member('enemy', 'magikarp', ['Splash']);
const bench = () => ({ ...member('old'), currentHp: 0 });
const config = { kind: 'TRAINER', levelCap: 40, enemyName: 'Foe', battleSeed: 'C02-faint' } as const;
const swap = { type: 'switch', partySlot: 2 } as const;
const move = { type: 'move', moveSlot: 1 } as const;
const finish = { type: 'move', moveSlot: 2 } as const;

for (const method of ['revive', 'max-revive', 'revivalblessing'] as const) {
  test(`A previously fainted bench member revived by ${method} counts only after a new KO`, () => {
    const session = new RogueBattleSession([lead(), bench()], [foe()], config);
    assert.equal(session.getSnapshot().faintedInBattle, 0);
    if (method === 'revivalblessing') {
      const select = session.submitAction(move);
      assert.equal(select.reviving, true);
      assert.equal(select.faintedInBattle, 0);
      session.submitAction(swap);
    } else {
      session.submitAction({ type: 'heal', itemId: method, partySlot: 2 });
    }
    const healed = session.getSnapshot();
    const restored = healed.playerParty.find(m => m.uid === 'old')!;
    assert.equal(restored.fainted, false);
    assert.equal(restored.hp, method === 'max-revive' ? restored.maxHp : Math.floor(restored.maxHp / 2));
    assert.equal(healed.faintedInBattle, 0);
    assert.equal(session.submitAction(swap).playerActive?.uid, 'old');
    const fainted = session.submitAction(move);
    assert.equal(fainted.playerActive?.hp, 0);
    assert.equal(fainted.forceSwitch, true);
    assert.equal(fainted.faintedInBattle, 1);
    assert.equal(session.submitAction(swap).playerActive?.uid, 'lead');
    const again = session.submitAction({ type: 'heal', itemId: 'revive', partySlot: 2 });
    assert.equal(again.playerParty.find(m => m.uid === 'old')?.fainted, false);
    assert.equal(again.faintedInBattle, 1);
    assert.deepEqual(healed.faintedPlayerUids, []);
    assert.deepEqual(fainted.faintedPlayerUids, ['old']);
    assert.deepEqual(again.faintedPlayerUids, ['old']);
    session.submitAction(swap);
    assert.equal(session.submitAction(move).faintedInBattle, 1);
    session.submitAction(swap);
    const won = session.submitAction(finish);
    assert.equal(won.outcome, 'WIN');
    assert.equal(won.faintedInBattle, 1);
    assert.deepEqual(won.faintedPlayerUids, ['old']);
    assert.equal(session.exportSyncedParty().find(m => m.uid === 'old')?.currentHp, 0);
  });
}

test('A failed revive of a living member does not turn an existing KO into a new one', () => {
  const session = new RogueBattleSession([lead(), bench()], [foe()], config);
  session.submitAction({ type: 'heal', itemId: 'revive', partySlot: 1 });
  const won = session.submitAction(finish);
  assert.equal(won.outcome, 'WIN');
  assert.equal(won.faintedInBattle, 0);
  assert.equal(won.playerParty.find(m => m.uid === 'old')?.fainted, true);
});

test('A KO followed by revival and victory still counts once, and the next battle starts fresh', () => {
  const team = [member('first'), lead()];
  const first = new RogueBattleSession(structuredClone(team), [foe()], config);
  assert.equal(first.submitAction(move).faintedInBattle, 1);
  first.submitAction(swap);
  first.submitAction({ type: 'heal', itemId: 'max-revive', partySlot: 2 });
  const won = first.submitAction(finish);
  assert.equal(won.outcome, 'WIN');
  const restored = first.exportSyncedParty();
  assert.ok(restored.every(mon => mon.currentHp > 0));
  assert.equal(countBattleFaints(team, restored, won.faintedInBattle), 1);
  restored.sort((a, b) => a.uid.localeCompare(b.uid));
  const second = new RogueBattleSession(structuredClone(restored), [foe()], config);
  assert.equal(second.getSnapshot().faintedInBattle, 0);
  assert.equal(second.submitAction(move).faintedInBattle, 1);
  second.submitAction(swap);
  const again = second.submitAction(finish);
  assert.equal(again.outcome, 'WIN');
  const end = second.exportSyncedParty();
  assert.equal(countBattleFaints(restored, end, again.faintedInBattle), 1);
  assert.equal(countBattleFaints(restored, end, undefined), 1);
});

test('Old bench HP, matching species and reordered slots do not obscure either active KO in doubles', () => {
  const team = [member('left'), member('right'), bench()];
  const session = new RogueBattleSession(structuredClone(team), [foe(), { ...foe(), uid: 'other' }], {
    ...config, doubles: true,
  });
  session.submitAction({ ...move, targetSlot: 1 });
  const end = session.submitAction({ ...move, targetSlot: 2 });
  assert.equal(end.outcome, 'LOSE');
  assert.equal(end.faintedInBattle, 2);
  const after = session.exportSyncedParty().reverse();
  assert.equal(countBattleFaints(team, after, 0), 2);
  assert.equal(countBattleFaints(team, after, end.faintedInBattle), 2);
});

test('Visible new KOs form a floor and a valid report can cover healed or re-fainted members', () => {
  const team = [bench(), member('new')];
  const down = [{ ...team[1], currentHp: 0 }, team[0]];
  for (const report of [0, undefined, null, -1, 1.5, '2', true, Infinity, NaN, Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal(countBattleFaints(team, down, report), 1);
    assert.equal(countBattleFaints(team, team, report), 0);
  }
  assert.equal(countBattleFaints(team, down, 2), 2);
  assert.equal(countBattleFaints(team, team, 1), 1);
  assert.equal(countBattleFaints(team, team, 123456), 2);
  assert.equal(countBattleFaints(down, down, 2), 0);
  const seven = Array.from({ length: 7 }, (_, i) => member('extra' + i));
  assert.equal(countBattleFaints(seven, seven, 7), 6);
});

test('Absent, duplicate, conflicting or malformed identities never waive the conservative floor', () => {
  const old = bench(), live = lead();
  const team = [old, live];
  for (const after of [
    [old], [old, old], [old, { ...live, uid: '' }], [old, member('stranger')],
    [old, live, member('stranger')], [old, { ...live, currentHp: NaN }], [old, { ...live, currentHp: live.maxHp + 1 }],
    [{ ...live, uid: old.uid, currentHp: 0 }, live],
  ]) {
    assert.equal(countBattleFaints(team, after, 0), after.filter(mon => mon.currentHp <= 0).length);
  }
  assert.equal(countBattleFaints(team, team, 0, old.uid), 1);
  assert.equal(countBattleFaints(team, [old, member('caught')], 0, 'caught'), 1);
});

test('Capture, Safari, species restriction and a full team swap never imply a KO', () => {
  const before = [bench(), lead()], caught = member('caught');
  assert.equal(countBattleFaints(before, before, 0, caught.uid), 0);
  assert.equal(countBattleFaints(before, [...before, caught], 0, caught.uid), 0);
  const full = [...before, ...[1, 2, 3, 4].map(i => member('slot' + i))];
  const replaced = full.map(mon => mon.uid === 'lead' ? caught : mon);
  assert.equal(countBattleFaints(full, replaced, 0, caught.uid), 0);
  assert.equal(countBattleFaints(full, replaced, 1, caught.uid), 1);
  assert.equal(countBattleFaints(full, replaced, 0), 1);
  assert.equal(countBattleFaints(before, [before[0], caught], 0, caught.uid, 2), 0);
});

test('An evolved Nincada can add one Shedinja, even before replacing the parent on capture', () => {
  const original = member('source', 'nincada', ['Tackle']);
  const before = [bench(), original];
  const evolved = structuredClone(original);
  const shed = createShedinjaClone(original)!;
  assert.ok(evolveRogueMon(evolved, 'ninjask'));
  const after = [before[0], evolved, shed];
  assert.equal(countBattleFaints(before, after, 0), 0);
  const caught = member('caught');
  assert.equal(countBattleFaints(before, [before[0], caught, shed], 0, caught.uid, 3), 0);
  assert.equal(countBattleFaints(before, [...after, { ...shed, uid: shed.uid + '2' }], 0), 1);
  assert.equal(countBattleFaints(before, [before[0], evolved, { ...shed, uid: 'unrelated' }], 0), 1);
  assert.equal(countBattleFaints(before, [before[0], original, shed], 0), 1);
});
