import assert from 'node:assert/strict';
import test from 'node:test';
import {
  SimBattle as Battle,
  computeThreatMatrix,
  createRogueMon,
  evaluateSpeedKoRace,
  getEffectiveStat,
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

test('Audit #4: getEffectiveStat(spe) accounts for Tailwind, Unburden, and Iron Ball', () => {
  const snorlax = createRogueMon({
    speciesId: 'snorlax',
    level: 60,
    customMoves: ['bodyslam', 'earthquake', 'crunch', 'protect'],
    item: 'ironball',
    fixedIv: 31,
  });
  const hawlucha = createRogueMon({
    speciesId: 'hawlucha',
    level: 60,
    customMoves: ['closecombat', 'acrobatics', 'swordsdance', 'protect'],
    ability: 'Unburden',
    fixedIv: 31,
  });
  const b = makeBattle([snorlax], [hawlucha]);
  const p1 = b.p1.active[0];
  const p2 = b.p2.active[0];

  const baseP2Spe = getEffectiveStat(p2, 'spe', b, false);
  b.p2.addSideCondition('tailwind' as never, p2);
  const tailwindP2Spe = getEffectiveStat(p2, 'spe', b, false);
  assert.ok(Math.abs(tailwindP2Spe - baseP2Spe * 2) < 1e-6, `Tailwind must double speed (${baseP2Spe} -> ${tailwindP2Spe})`);

  p2.addVolatile('unburden' as never);
  const unburdenTailwindSpe = getEffectiveStat(p2, 'spe', b, false);
  assert.ok(
    Math.abs(unburdenTailwindSpe - baseP2Spe * 4) < 1e-6,
    `Active Unburden + Tailwind must multiply speed by 4x (${baseP2Spe} -> ${unburdenTailwindSpe})`
  );

  // Iron Ball halves p1 Snorlax speed compared to no item
  const ironBallSpe = getEffectiveStat(p1, 'spe', b, false);
  p1.item = '' as never;
  const bareSpe = getEffectiveStat(p1, 'spe', b, false);
  assert.ok(Math.abs(ironBallSpe - bareSpe * 0.5) < 1e-6, `Iron Ball must halve speed (${bareSpe} -> ${ironBallSpe})`);
});

test('Audit #5: isSetupSafeAndProfitable rejects speed-flip assumption under Trick Room and accounts for Frostbite', () => {
  const snorlax = createRogueMon({
    speciesId: 'snorlax',
    level: 60,
    customMoves: ['bodyslam', 'earthquake', 'crunch', 'protect'],
    nature: 'Brave',
    fixedIv: 31,
  });
  const dragonite = createRogueMon({
    speciesId: 'dragonite',
    level: 60,
    customMoves: ['dragonclaw', 'dragondance', 'earthquake', 'roost'],
    nature: 'Jolly',
    fixedIv: 31,
  });
  const b = makeBattle([snorlax], [dragonite]);
  b.field.addPseudoWeather('trickroom' as never, b.p1.active[0]);

  // Construct a race where Dragonite (faster raw speed) moves SECOND under Trick Room and both 2HKO each other:
  // Dragon Dance boosts speed, which does NOT flip turn order under Trick Room!
  const mockMyThreat = {
    bestMoveId: 'dragonclaw',
    bestMoveSlot: 1,
    minHpFrac: 0.45,
    maxHpFrac: 0.52,
    expectedHpFrac: 0.5,
    maxHpPct: 0.52,
    bestPriority: 0,
    priorityHpFrac: 0,
    priorityMoveId: '',
    priorityMoveSlot: 0,
    bestEff: 1,
    moves: [],
  };
  const mockFoeThreat = {
    ...mockMyThreat,
    bestMoveId: 'bodyslam',
    expectedHpFrac: 0.55,
  };
  const race = evaluateSpeedKoRace(b, b.p2.active[0], b.p1.active[0], mockMyThreat, mockFoeThreat);
  assert.equal(race.trickRoom, true);
  assert.equal(race.myMovesFirst, false, 'Faster Dragonite must act second under Trick Room');
  assert.equal(
    isSetupSafeAndProfitable(race, {
      boostsAtkOrSpa: 1,
      boostsSpeed: 1,
      myThreat: mockMyThreat,
      foeThreat: mockFoeThreat,
    }),
    false,
    'Speed boost must NOT be treated as outspeeding foe under Trick Room'
  );

  // Frostbite residual damage (1/16) accelerates foe KO when attacker deals just under 50%
  const bFrost = makeBattle([snorlax], [dragonite]);
  const borderlineThreat = { ...mockMyThreat, expectedHpFrac: 0.48 };
  const raceNoFrost = evaluateSpeedKoRace(bFrost, bFrost.p2.active[0], bFrost.p1.active[0], borderlineThreat, mockFoeThreat);
  assert.equal(raceNoFrost.myTurnsToKO, 3);
  (bFrost as unknown as { __patchFrostbittenMons: Set<unknown> }).__patchFrostbittenMons = new Set([bFrost.p1.active[0]]);
  const raceWithFrost = evaluateSpeedKoRace(bFrost, bFrost.p2.active[0], bFrost.p1.active[0], borderlineThreat, mockFoeThreat);
  assert.equal(raceWithFrost.myTurnsToKO, 2, 'Patch Mode Frostbite 1/16 residual should turn 48% chip into a 2HKO');
});
