import assert from 'node:assert/strict';
import test from 'node:test';
import {
  SimBattle as Battle,
  computeThreatMatrix,
  createRogueMon,
  evaluateSpeedKoRace,
  isSetupSafeAndProfitable,
  toShowdownSet,
} from '../packages/battle-adapter/src/index.js';

function makeBattle(p1Mons: ReturnType<typeof createRogueMon>[], p2Mons: ReturnType<typeof createRogueMon>[]) {
  const b = new Battle({
    formatid: 'gen9customgame' as never,
    seed: [1, 2, 3, 4] as never,
    p1: { name: 'P1', team: p1Mons.map(toShowdownSet) as never },
    p2: { name: 'P2', team: p2Mons.map(toShowdownSet) as never },
  });
  if ((b.p1.activeRequest as { teamPreview?: boolean } | undefined)?.teamPreview) {
    b.makeChoices('default', 'default');
  }
  return b;
}

test('P4 M1 ThreatMatrix detects non-STAB coverage threat (Blastoise Ice Beam vs Garchomp)', () => {
  const blastoise = createRogueMon({
    speciesId: 'blastoise',
    level: 60,
    customMoves: ['surf', 'icebeam', 'aurasphere', 'protect'],
    nature: 'Modest',
    fixedIv: 31,
  });
  const garchomp = createRogueMon({
    speciesId: 'garchomp',
    level: 60,
    customMoves: ['earthquake', 'dragonclaw', 'swordsdance', 'rockslide'],
    nature: 'Jolly',
    fixedIv: 31,
  });
  const b = makeBattle([blastoise], [garchomp]);
  const tm = computeThreatMatrix(b, 'p2');
  const foeThreat = tm.foeToMy[0][0];
  assert.equal(foeThreat.bestMoveId, 'icebeam');
  assert.ok(foeThreat.expectedHpFrac >= 0.85, `Expected Ice Beam near-OHKO on Garchomp, got ${foeThreat.expectedHpFrac}`);
});

test('P4 M2 SpeedRace rejects setup into OHKO threat and approves priority finish', () => {
  const weavile = createRogueMon({
    speciesId: 'weavile',
    level: 65,
    customMoves: ['iceshard', 'iciclecrash', 'knockoff', 'swordsdance'],
    nature: 'Jolly',
    fixedIv: 31,
  });
  const dragapult = createRogueMon({
    speciesId: 'dragapult',
    level: 65,
    customMoves: ['dracometeor', 'shadowball', 'flamethrower', 'uturn'],
    nature: 'Timid',
    fixedIv: 31,
  });
  const b = makeBattle([dragapult], [weavile]);
  // Drop Dragapult to 25% HP so Weavile's Ice Shard is a guaranteed priority OHKO even though Dragapult is faster
  b.p1.active[0].hp = Math.max(1, Math.round(b.p1.active[0].maxhp * 0.25));

  const tm = computeThreatMatrix(b, 'p2');
  const race = evaluateSpeedKoRace(b, b.p2.active[0], b.p1.active[0], tm.myToFoe[0][0], tm.foeToMy[0][0]);
  assert.equal(race.myPriorityOHKO, true);
  assert.equal(race.result, 'FAST_WIN');
  // Already OHKOing -> setup should NOT be chosen
  assert.equal(
    isSetupSafeAndProfitable(race, {
      boostsAtkOrSpa: 2,
      boostsSpeed: 0,
      myThreat: tm.myToFoe[0][0],
      foeThreat: tm.foeToMy[0][0],
    }),
    false
  );
});

test('P4 M2 SetupSafety allows Dragon Dance into passive wall when it flips KO race', () => {
  const blissey = createRogueMon({
    speciesId: 'blissey',
    level: 60,
    customMoves: ['seismictoss', 'softboiled', 'thunderwave', 'stealthrock'],
    nature: 'Bold',
    fixedIv: 31,
  });
  const dragonite = createRogueMon({
    speciesId: 'dragonite',
    level: 60,
    customMoves: ['dragonclaw', 'dragondance', 'earthquake', 'roost'],
    nature: 'Adamant',
    fixedIv: 31,
  });
  const b = makeBattle([blissey], [dragonite]);
  const tm = computeThreatMatrix(b, 'p2');
  const race = evaluateSpeedKoRace(b, b.p2.active[0], b.p1.active[0], tm.myToFoe[0][0], tm.foeToMy[0][0]);
  assert.ok(race.foeTurnsToKO >= 3, `Blissey should take 3+ turns to KO Dragonite, got ${race.foeTurnsToKO}`);
  const safe = isSetupSafeAndProfitable(race, {
    boostsAtkOrSpa: 1,
    boostsSpeed: 1,
    myThreat: tm.myToFoe[0][0],
    foeThreat: tm.foeToMy[0][0],
  });
  assert.equal(safe, true);
});
