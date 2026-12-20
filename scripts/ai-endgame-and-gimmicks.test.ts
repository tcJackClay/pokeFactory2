import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_AI_REMOTE_CONFIG,
  RogueBattleSession,
  createRogueMon,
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
