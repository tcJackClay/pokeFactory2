import assert from 'node:assert/strict';
import test from 'node:test';
import { createRogueMon, RogueBattleSession } from '../packages/battle-adapter/src/index.js';
import { getCharacterCardById } from '../packages/rogue-core/src/index.js';
import type { BattleConfig, BattleSnapshot } from '../packages/shared/src/index.js';

const mon = (speciesId: string, moves: string[], hp?: number, level = 39) => {
  const m = createRogueMon({
    uid: speciesId, speciesId, level, customMoves: moves, fixedIv: 31, nature: 'Hardy', rng: () => 0.5,
  });
  if (hp !== undefined) m.currentHp = hp;
  return m;
};
const lead = (hp?: number) => mon('mudkip', ['Water Gun', 'Splash'], hp);
const foes = () => ['sandshrew', 'diglett', 'vulpix'].map(id => mon(id, ['Splash'], undefined, 10));
const config: BattleConfig = {
  kind: 'TRAINER', enemyName: '劲敌', battleRole: 'RIVAL', battleSeed: 'first-ko-test', levelCap: 39,
  firstKoPartyHealRatio: getCharacterCardById('silver').rivalOrHideoutHealRatio,
};
const attack = { type: 'move', moveSlot: 1 } as const;
const bonusLogs = (s: BattleSnapshot) => s.logs.filter(l => l.text.includes('孤狼掠夺'));
const hp = (s: BattleSnapshot) => s.playerParty.map(m => m.hp);

test('Silver heals the party once, at the first opposing KO, independent of EXP sharing', () => {
  const bench = mon('treecko', ['Tackle'], 25);
  bench.status = 'par';
  bench.moves[0].pp = 2;
  const session = new RogueBattleSession(
    [lead(20), bench, mon('zigzagoon', ['Tackle'], 0)], foes(), { ...config, expAll: false },
  );
  const idle = session.submitAction({ type: 'move', moveSlot: 2 });
  assert.deepEqual(hp(idle), [20, 25, 0]);
  const first = session.submitAction(attack);
  assert.equal(first.enemyPartyRemaining, 2);
  assert.equal(first.outcome, 'ONGOING');
  assert.deepEqual(hp(first), [45, 48, 0]);
  assert.equal(bonusLogs(first).length, 1);
  assert.ok(first.turnCues?.some(c => c.kind === 'hp' && c.uid === 'mudkip' && c.hp === 45));
  const exported = session.exportSyncedParty();
  assert.equal(exported[1].currentHp, 48);
  assert.equal(exported[1].status, 'par');
  assert.equal(exported[1].moves[0].pp, 2);
  for (const remaining of [1, 0]) {
    const next = session.submitAction(attack);
    assert.equal(next.enemyPartyRemaining, remaining);
    assert.deepEqual(hp(next), [45, 48, 0]);
    assert.equal(bonusLogs(next).length, 1);
  }
});

test('the first KO can save a burned lead before residual damage, without curing burn', () => {
  const player = lead(1);
  player.status = 'brn';
  const s = new RogueBattleSession([player], foes(), config).submitAction(attack);
  assert.equal(s.outcome, 'ONGOING');
  assert.equal(s.playerActive?.status, 'brn');
  assert.equal(s.playerActive?.hp, 20);
  assert.deepEqual(s.turnCues?.flatMap(c => c.kind === 'hp' && c.uid === player.uid ? [c.hp] : []), [26, 20]);
});

test('a full party spends the trigger even if a later KO would restore HP', () => {
  const player = lead();
  player.status = 'brn';
  const session = new RogueBattleSession([player], foes(), config);
  assert.deepEqual(hp(session.submitAction(attack)), [94]);
  const second = session.submitAction(attack);
  assert.deepEqual(hp(second), [88]);
  assert.equal(bonusLogs(second).length, 0);
});

test('the bonus rounds up and caps HP, while battles without the passive give nothing', () => {
  const odd = mon('charmander', ['Splash'], 1);
  assert.notEqual(odd.maxHp % 4, 0);
  const members = [lead(98), odd];
  const raid = new RogueBattleSession(members, foes(), { ...config, kind: 'BOSS', battleRole: 'TEAM_BOSS' });
  assert.deepEqual(hp(raid.submitAction(attack)), [100, 1 + Math.ceil(odd.maxHp / 4)]);
  const plain = new RogueBattleSession(members, foes(), { ...config, firstKoPartyHealRatio: undefined });
  assert.deepEqual(hp(plain.submitAction(attack)), [98, 1]);
});

test('a doubles spread move that defeats both opponents only heals each ally once', () => {
  const team = [mon('gardevoir', ['Dazzling Gleam'], 5), mon('treecko', ['Splash'], 5)];
  const session = new RogueBattleSession(team, foes(), { ...config, doubles: true });
  session.submitAction(attack);
  const s = session.submitAction(attack);
  assert.equal(s.enemyPartyRemaining, 1);
  assert.equal(bonusLogs(s).length, 1);
  assert.deepEqual(hp(s), team.map(m => 5 + Math.ceil(m.maxHp / 4)));
});
