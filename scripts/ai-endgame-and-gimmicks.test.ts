import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_AI_REMOTE_CONFIG,
  RogueBattleSession,
  computeHabitProbabilities,
  createRogueMon,
  evaluateBattleState,
  predictOpponentActions,
  runAiDecisionRequest,
  type EnemyDecisionRequest,
} from '../packages/battle-adapter/src/index.js';

function getReq(sess: RogueBattleSession): EnemyDecisionRequest {
  const req = (sess as unknown as { buildEnemyDecisionRequest(): EnemyDecisionRequest | null }).buildEnemyDecisionRequest();
  assert.ok(req, 'expected active decision request');
  return req;
}

test('P7: T3 never attempts Dynamax on Zacian / Zamazenta / Eternatus', () => {
  const player = [
    createRogueMon({ speciesId: 'blastoise', level: 80, customMoves: ['surf', 'icebeam', 'aurasphere', 'protect'], fixedIv: 31 }),
  ];
  for (const forbidden of ['zacian', 'zamazenta', 'eternatus'] as const) {
    const enemy = [
      createRogueMon({ speciesId: forbidden, level: 80, customMoves: ['ironhead', 'crunch', 'playrough', 'protect'], fixedIv: 31 }),
    ];
    const sess = new RogueBattleSession(player, enemy, {
      kind: 'BOSS',
      enemyName: 'Champion',
      levelCap: 80,
      stage: 12,
      difficulty: 'BRUTAL',
      battleRole: 'CHAMPION',
      enabledGimmicks: ['dynamax'],
      enemyGimmicksEnabled: true,
      battleSeed: `no-dmax-${forbidden}`,
    });
    const res = runAiDecisionRequest(getReq(sess));
    assert.ok(!/\bdynamax\b/i.test(res.choice), `${forbidden} must never pick dynamax, got "${res.choice}"`);
  }
});

test('P7: T3 saves Tera when normal move already guarantees clean fast OHKO with 3+ mons alive', () => {
  const p1 = [
    createRogueMon({ speciesId: 'snom', level: 60, customMoves: ['strugglebug', 'icywind', 'protect', 'mirrorcoat'], fixedIv: 20 }),
    createRogueMon({ speciesId: 'blastoise', level: 60, customMoves: ['surf', 'icebeam', 'aurasphere', 'protect'], fixedIv: 20 }),
  ];
  const p2 = [
    createRogueMon({ speciesId: 'charizard', level: 60, customMoves: ['flamethrower', 'airslash', 'dragonpulse', 'roost'], teraType: 'Fire', fixedIv: 31 }),
    createRogueMon({ speciesId: 'garchomp', level: 60, customMoves: ['earthquake', 'dragonclaw', 'rockslide', 'swordsdance'], teraType: 'Ground', fixedIv: 31 }),
    createRogueMon({ speciesId: 'metagross', level: 60, customMoves: ['meteormash', 'earthquake', 'bulletpunch', 'zenheadbutt'], teraType: 'Steel', fixedIv: 31 }),
  ];
  const sess = new RogueBattleSession(p1, p2, {
    kind: 'BOSS',
    enemyName: 'Champion',
    levelCap: 60,
    stage: 12,
    difficulty: 'BRUTAL',
    battleRole: 'CHAMPION',
    enabledGimmicks: ['tera'],
    enemyGimmicksEnabled: true,
    battleSeed: 'save-tera-1',
  });
  const res = runAiDecisionRequest(getReq(sess));
  assert.ok(!/\bterastallize\b/i.test(res.choice), `Should save Tera on trivial Snom OHKO, got "${res.choice}"`);
});

test('P7: T3 finds guaranteed priority finisher in 1v1 endgame even when slower', () => {
  const p1 = [
    createRogueMon({ speciesId: 'dragapult', level: 70, customMoves: ['dracometeor', 'shadowball', 'flamethrower', 'uturn'], nature: 'Timid', fixedIv: 31 }),
  ];
  const p2 = [
    createRogueMon({ speciesId: 'weavile', level: 70, customMoves: ['iceshard', 'swordsdance', 'knockoff', 'iciclecrash'], nature: 'Adamant', fixedIv: 31 }),
  ];
  const sess = new RogueBattleSession(p1, p2, {
    kind: 'BOSS',
    enemyName: 'Elite',
    levelCap: 70,
    stage: 10,
    difficulty: 'BRUTAL',
    battleRole: 'ELITE',
    battleSeed: 'endgame-prio-1',
  });
  // Drop Dragapult to 20% HP and Weavile to 15% HP: Dragapult outspeeds and OHKOs Weavile unless Weavile clicks slot 1 Ice Shard!
  const b = (sess as unknown as { battle: any }).battle;
  b.p1.active[0].hp = Math.max(1, Math.round(b.p1.active[0].maxhp * 0.2));
  b.p2.active[0].hp = Math.max(1, Math.round(b.p2.active[0].maxhp * 0.15));

  const req = getReq(sess);
  const res = runAiDecisionRequest({ ...req, config: { ...DEFAULT_AI_REMOTE_CONFIG } });
  assert.equal(res.choice.trim(), 'move 1', `Expected priority Ice Shard (move 1) to win 1v1 endgame, got "${res.choice}"`);
});

test('P7: Upgraded Layer 0 failure signature invalidates immediately when player Terastallizes', () => {
  const p1 = [
    createRogueMon({ speciesId: 'gengar', level: 60, customMoves: ['shadowball', 'sludgebomb', 'focusblast', 'protect'], teraType: 'Fire', fixedIv: 31 }),
  ];
  const p2 = [
    createRogueMon({ speciesId: 'snorlax', level: 60, customMoves: ['bodyslam', 'crunch', 'earthquake', 'rest'], fixedIv: 31 }),
  ];
  const sess = new RogueBattleSession(p1, p2, {
    kind: 'BOSS',
    enemyName: 'Gym Leader',
    levelCap: 60,
    stage: 6,
    difficulty: 'BRUTAL',
    battleRole: 'GYM',
    enabledGimmicks: ['tera'],
    battleSeed: 'layer0-tera-sig',
  });
  const sigBefore = (sess as unknown as { getEnemyFailureTargetSig(): string }).getEnemyFailureTargetSig();
  // Player Terastallizes Gengar into Fire on Turn 1
  sess.submitAction({ type: 'move', moveSlot: 1, gimmick: 'tera' });
  const sigAfter = (sess as unknown as { getEnemyFailureTargetSig(): string }).getEnemyFailureTargetSig();
  assert.notEqual(sigBefore, sigAfter, 'Failure signature must change immediately upon Terastallization');
  assert.ok(sigAfter.includes('Fire'), `Expected Tera type Fire in signature, got "${sigAfter}"`);
});

test('P1: evaluateBattleState values +SpA boosts on mixed attackers whose base Atk >= SpA', () => {
  const p1 = [
    createRogueMon({ speciesId: 'snorlax', level: 70, customMoves: ['bodyslam', 'crunch', 'earthquake', 'protect'], fixedIv: 31 }),
  ];
  const p2 = [
    // Infernape has equal 104/104 base Atk/SpA (so Atk >= SpA triggers isPhys = true)
    createRogueMon({ speciesId: 'infernape', level: 70, customMoves: ['nastyplot', 'flamethrower', 'focusblast', 'grassknot'], nature: 'Timid', fixedIv: 31 }),
  ];
  const sess = new RogueBattleSession(p1, p2, {
    kind: 'BOSS',
    enemyName: 'Elite',
    levelCap: 70,
    stage: 10,
    difficulty: 'BRUTAL',
    battleRole: 'ELITE',
    battleSeed: 'p1-mixed-boost',
  });
  const b = (sess as unknown as { battle: any }).battle;
  const baseScore = evaluateBattleState(b, {
    aiSideId: 'p2',
    weights: DEFAULT_AI_REMOTE_CONFIG.evalWeights,
  });
  b.p2.active[0].boosts.spa = 2;
  const boostedScore = evaluateBattleState(b, {
    aiSideId: 'p2',
    weights: DEFAULT_AI_REMOTE_CONFIG.evalWeights,
  });
  assert.ok(
    boostedScore > baseScore + 0.35,
    `Expected +2 SpA on mixed attacker to raise eval meaningfully (base=${baseScore.toFixed(3)}, boosted=${boostedScore.toFixed(3)})`
  );
});

test('P1: Doubles T3 coordinates Protect + Earthquake instead of KOing its own 4x-weak Heatran ally', () => {
  const p1 = [
    createRogueMon({ speciesId: 'toxtricity', level: 75, customMoves: ['overdrive', 'sludgebomb', 'boomburst', 'protect'], fixedIv: 31 }),
    createRogueMon({ speciesId: 'magnezone', level: 75, customMoves: ['thunderbolt', 'flashcannon', 'voltswitch', 'protect'], fixedIv: 31 }),
  ];
  const p2 = [
    createRogueMon({ speciesId: 'garchomp', level: 75, customMoves: ['earthquake', 'dragonclaw', 'rockslide', 'protect'], nature: 'Jolly', fixedIv: 31 }),
    createRogueMon({ speciesId: 'heatran', level: 75, customMoves: ['flamethrower', 'flashcannon', 'earthpower', 'protect'], nature: 'Timid', fixedIv: 31 }),
  ];
  const sess = new RogueBattleSession(p1, p2, {
    kind: 'BOSS',
    enemyName: 'Champion',
    levelCap: 75,
    stage: 12,
    difficulty: 'BRUTAL',
    battleRole: 'CHAMPION',
    doubles: true,
    battleSeed: 'p1-doubles-eq-protect',
  });
  const res = runAiDecisionRequest(getReq(sess));
  const [slot0, slot1] = res.choice.split(',').map((s) => s.trim());
  const usedEq = slot0 === 'move 1';
  const heatranProtected = slot1 === 'move 4';
  assert.ok(
    !usedEq || heatranProtected,
    `Garchomp must not fire Earthquake into unprotected 4x-weak Heatran ally, got "${res.choice}"`
  );
});

test('P1: Doubles opponent model scores spread moves across ALL active AI mons, not only slot 0', () => {
  const p1 = [
    createRogueMon({ speciesId: 'charizard', level: 75, customMoves: ['heatwave', 'airslash', 'dragonpulse', 'protect'], fixedIv: 31 }),
    createRogueMon({ speciesId: 'blastoise', level: 75, customMoves: ['surf', 'icebeam', 'aurasphere', 'protect'], fixedIv: 31 }),
  ];
  const p2 = [
    // Slot 0 resists Fire (Kingdra 0.25x); Slot 1 is 4x weak to Fire (Ferrothorn 4x)
    createRogueMon({ speciesId: 'kingdra', level: 75, customMoves: ['surf', 'dracometeor', 'icebeam', 'protect'], fixedIv: 31 }),
    createRogueMon({ speciesId: 'ferrothorn', level: 75, customMoves: ['powerwhip', 'gyroball', 'leechseed', 'protect'], fixedIv: 31 }),
  ];
  const sess = new RogueBattleSession(p1, p2, {
    kind: 'BOSS',
    enemyName: 'Champion',
    levelCap: 75,
    stage: 12,
    difficulty: 'BRUTAL',
    battleRole: 'CHAMPION',
    doubles: true,
    battleSeed: 'p1-doubles-spread-opp',
  });
  const b = (sess as unknown as { battle: any }).battle;
  const habits = computeHabitProbabilities(DEFAULT_AI_REMOTE_CONFIG.playerModelPrior);
  const oppCands = predictOpponentActions({
    battle: b,
    aiSideId: 'p2',
    oppK: 3,
    habits,
  });
  const heatWaveProb = oppCands
    .filter((c) => c.choice.startsWith('move 1'))
    .reduce((sum, c) => sum + c.prob, 0);
  assert.ok(
    heatWaveProb >= 0.45,
    `Opponent Charizard Heat Wave (4x OHKO on slot-1 Ferrothorn) should dominate top predictions, got prob=${heatWaveProb.toFixed(3)} (${JSON.stringify(oppCands)})`
  );
});
