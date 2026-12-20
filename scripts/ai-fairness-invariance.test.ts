import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_AI_REMOTE_CONFIG,
  RogueBattleSession,
  createRogueMon,
  inferMonHypotheses,
  pickDefaultMovesForSpecies,
  runAiDecisionRequest,
  type EnemyDecisionRequest,
} from '../packages/battle-adapter/src/index.js';

function buildSessionAndRequest(playerOverrides: {
  moves: string[];
  item: string;
  ability: string;
  nature: string;
  fixedIv: number;
  evAtk: number;
}) {
  const fixedRng = () => 0.25;
  const p1Mon = createRogueMon({
    uid: 'p1-garchomp',
    speciesId: 'garchomp',
    level: 60,
    customMoves: playerOverrides.moves,
    item: playerOverrides.item,
    ability: playerOverrides.ability,
    nature: playerOverrides.nature,
    fixedIv: playerOverrides.fixedIv,
    teraType: 'Steel',
    rng: fixedRng,
  });
  p1Mon.evs = { hp: 0, atk: playerOverrides.evAtk, def: 0, spa: 0, spd: 0, spe: 0 };

  const p2Mon = createRogueMon({
    uid: 'p2-blastoise',
    speciesId: 'blastoise',
    level: 60,
    customMoves: ['icebeam', 'surf', 'aurasphere', 'protect'],
    item: 'leftovers',
    ability: 'Torrent',
    nature: 'Modest',
    fixedIv: 31,
    rng: fixedRng,
  });

  const sess = new RogueBattleSession([p1Mon], [p2Mon], {
    kind: 'BOSS',
    enemyName: 'Test Champion',
    levelCap: 60,
    stage: 12,
    difficulty: 'BRUTAL',
    battleRole: 'CHAMPION',
    battleSeed: 'fairness-inv-1',
  });

  const req = (sess as unknown as { buildEnemyDecisionRequest(): EnemyDecisionRequest | null }).buildEnemyDecisionRequest();
  assert.ok(req);
  assert.ok(req.hypotheses && req.hypotheses.length > 0);
  return { sess, req };
}

test('P3 6-Dimension Anti-Peeking Invariance: mutating unrevealed moves/item/ability/IVs/EVs/nature produces 100% byte-identical scrubbed snapshots and AI decisions', () => {
  const a = buildSessionAndRequest({
    moves: ['earthquake', 'dragonclaw', 'swordsdance', 'rockslide'],
    item: 'choicescarf',
    ability: 'Rough Skin',
    nature: 'Jolly',
    fixedIv: 31,
    evAtk: 252,
  });

  const b = buildSessionAndRequest({
    moves: ['flamethrower', 'surf', 'dracometeor', 'protect'],
    item: 'focussash',
    ability: 'Sand Veil',
    nature: 'Modest',
    fixedIv: 0,
    evAtk: 0,
  });

  // 1. Scrubbed snapshots must be 100% byte-identical across all 6 hidden dimensions
  assert.equal(a.req.battleSnapStr, b.req.battleSnapStr);
  assert.equal(a.req.hypotheses?.length, b.req.hypotheses?.length);
  for (let i = 0; i < (a.req.hypotheses?.length ?? 0); i++) {
    assert.equal(a.req.hypotheses![i].weight, b.req.hypotheses![i].weight);
    assert.equal(a.req.hypotheses![i].battleSnapStr, b.req.hypotheses![i].battleSnapStr);
  }

  // 2. Scrubbed JSON must NEVER leak hidden moves, item, or raw inputLog
  assert.ok(!a.req.battleSnapStr.includes('choicescarf'));
  assert.ok(!a.req.battleSnapStr.includes('focussash'));

  // 3. AI decision output must be 100% identical
  const resA = runAiDecisionRequest(a.req);
  const resB = runAiDecisionRequest(b.req);
  assert.equal(resA.choice, resB.choice);
});

test('P3 Revealed Intel Tracker: records player moves once used and pins them into hypotheses + rivalIntelDelta', () => {
  const p1Mon = createRogueMon({
    uid: 'p1-hero',
    speciesId: 'pikachu',
    level: 50,
    customMoves: ['thunderbolt', 'surf', 'quickattack', 'protect'],
    item: 'lightball',
    ability: 'Static',
  });
  const p2Mon = createRogueMon({
    uid: 'p2-rival',
    speciesId: 'snorlax',
    level: 50,
    customMoves: ['bodyslam', 'rest', 'crunch', 'earthquake'],
    ability: 'Thick Fat',
  });

  const sess = new RogueBattleSession([p1Mon], [p2Mon], {
    kind: 'BOSS',
    enemyName: 'Rival',
    levelCap: 50,
    stage: 7,
    difficulty: 'BRUTAL',
    battleRole: 'RIVAL',
    battleSeed: 'intel-track-1',
  });

  // Turn 1: player uses slot 2 ('surf')
  sess.submitAction({ type: 'move', moveSlot: 2 });

  const report = sess.getAiBattleReport();
  assert.ok(report?.rivalIntelDelta?.['p1-hero']);
  assert.ok(report.rivalIntelDelta['p1-hero'].moves.includes('surf'));

  // Next turn's scrubbed hypotheses must pin 'surf' in every hypothesis
  const nextReq = (sess as unknown as { buildEnemyDecisionRequest(): EnemyDecisionRequest | null }).buildEnemyDecisionRequest();
  if (nextReq && nextReq.hypotheses) {
    for (const h of nextReq.hypotheses) {
      assert.ok(h.battleSnapStr.includes('"id":"surf"'), 'revealed move surf must be pinned in scrubbed snapshot');
    }
  }
});

test('P3 3-Source Set Inference: Top-3 hypotheses cover >= 70% of real level-up moves across 30 species', () => {
  const speciesPool = [
    'charizard', 'blastoise', 'venusaur', 'pikachu', 'gengar',
    'alakazam', 'machamp', 'gyarados', 'dragonite', 'snorlax',
    'tyranitar', 'scizor', 'swampert', 'blaziken', 'sceptile',
    'gardevoir', 'metagross', 'salamence', 'garchomp', 'lucario',
    'togekiss', 'weavile', 'volcarona', 'hydreigon', 'excadrill',
    'greninja', 'aegislash', 'mimikyu', 'corviknight', 'dragapult',
  ];

  let totalRealMoves = 0;
  let totalCoveredMoves = 0;

  for (const sp of speciesPool) {
    const realMoves = pickDefaultMovesForSpecies(sp, 60).map((m) => m.id);
    const hyps = inferMonHypotheses({
      speciesId: sp,
      level: 60,
      doubles: false,
      config: DEFAULT_AI_REMOTE_CONFIG.setInference,
      count: 3,
    });
    const union = new Set(hyps.flatMap((h) => h.moves));
    for (const m of realMoves) {
      totalRealMoves += 1;
      if (union.has(m)) totalCoveredMoves += 1;
    }
  }

  const coverage = totalCoveredMoves / Math.max(1, totalRealMoves);
  assert.ok(
    coverage >= 0.7,
    `Expected >= 70% Top-3 coverage on level-up moves, got ${(coverage * 100).toFixed(1)}% (${totalCoveredMoves}/${totalRealMoves})`
  );
});
