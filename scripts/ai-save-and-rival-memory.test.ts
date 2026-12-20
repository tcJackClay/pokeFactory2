import assert from 'node:assert/strict';
import test from 'node:test';
import {
  mergeAiHabitDelta,
  mergeRivalIntelDelta,
  recordAiBattleTelemetry,
  getAiTelemetrySummary,
} from '../apps/server/src/aiConfigStore.js';
import { sanitizeImportedProfile } from '../packages/game-engine/src/saveSecurity.js';
import { RogueBattleSession, createRogueMon } from '../packages/battle-adapter/src/index.js';

test('P8: mergeAiHabitDelta clamps single-battle deltas to 30, decays 0.9x, and caps at 200', () => {
  const m1 = mergeAiHabitDelta(undefined, {
    switchUnderThreat: [999, 5],
    protectRepeat: [2, 10],
    healLowHp: [0, 0],
  });
  assert.ok(m1);
  assert.equal(m1.v, 1);
  assert.equal(m1.battles, 1);
  assert.deepEqual(m1.switchUnderThreat, [30, 5]);
  assert.deepEqual(m1.protectRepeat, [2, 10]);

  const m2 = mergeAiHabitDelta(m1, {
    switchUnderThreat: [10, 0],
    protectRepeat: [0, 0],
    healLowHp: [3, 1],
  });
  assert.ok(m2);
  assert.equal(m2.battles, 2);
  // 30 * 0.9 + 10 = 37
  assert.equal(m2.switchUnderThreat[0], 37);
  assert.equal(m2.switchUnderThreat[1], 4.5);
  assert.deepEqual(m2.healLowHp, [3, 1]);

  // Cap at 200 even after repeated max merges
  let cur = m2;
  for (let i = 0; i < 30; i++) {
    cur = mergeAiHabitDelta(cur, {
      switchUnderThreat: [30, 30],
      protectRepeat: [0, 0],
      healLowHp: [0, 0],
    })!;
  }
  assert.ok(cur.switchUnderThreat[0] <= 200);
  assert.ok(cur.switchUnderThreat[1] <= 200);
});

test('P8: mergeRivalIntelDelta merges moves across evolution and caps at 8 moves / 12 mons', () => {
  const first = mergeRivalIntelDelta(undefined, {
    'mon-1': { speciesId: 'gabite', moves: ['dragonclaw', 'dig'], ability: 'Rough Skin', lastSeenStage: 3 },
  });
  assert.ok(first?.['mon-1']);
  assert.deepEqual(first['mon-1'].moves, ['dragonclaw', 'dig']);

  // Mon evolved to Garchomp in Stage 7 and revealed Earthquake + Swords Dance
  const second = mergeRivalIntelDelta(first, {
    'mon-1': { speciesId: 'garchomp', moves: ['earthquake', 'swordsdance'], lastSeenStage: 7 },
  });
  assert.ok(second?.['mon-1']);
  assert.equal(second['mon-1'].speciesId, 'garchomp');
  assert.equal(second['mon-1'].ability, 'Rough Skin');
  assert.deepEqual(second['mon-1'].moves, ['earthquake', 'swordsdance', 'dragonclaw', 'dig']);

  // Cap at 12 mons evicting oldest stages
  const many: Record<string, { speciesId: string; moves: string[]; lastSeenStage: number }> = {};
  for (let i = 0; i < 15; i++) {
    many[`m-${i}`] = { speciesId: 'pikachu', moves: ['thunderbolt'], lastSeenStage: i };
  }
  const capped = mergeRivalIntelDelta(undefined, many)!;
  assert.equal(Object.keys(capped).length, 12);
  assert.ok(!capped['m-0'], 'oldest stage mon should be evicted');
  assert.ok(capped['m-14'], 'newest stage mon should be retained');
});

test('P8: Legacy profile import without aiPlayerModel succeeds with 0 errors and valid aiPlayerModel is preserved', () => {
  const legacy = sanitizeImportedProfile({ nickname: 'OldPlayer', money: 1000 }, { signed: false, safeProfileId: 'p_old' });
  assert.equal(legacy.aiPlayerModel, undefined);

  const modern = sanitizeImportedProfile(
    {
      nickname: 'NewPlayer',
      money: 1000,
      aiPlayerModel: {
        v: 1,
        switchUnderThreat: [500, 10],
        protectRepeat: [1, 4],
        healLowHp: [2, 3],
        battles: 5,
        updatedAt: Date.now(),
      },
    },
    { signed: false, safeProfileId: 'p_new' }
  );
  assert.ok(modern.aiPlayerModel);
  assert.equal(modern.aiPlayerModel.switchUnderThreat[0], 200); // clamped
  assert.equal(modern.aiPlayerModel.battles, 5);
});

test('P8: Rival Battle 2 receives cross-battle rivalIntel from Battle 1 on Turn 1', () => {
  const hero = createRogueMon({
    uid: 'hero-char',
    speciesId: 'charizard',
    level: 60,
    customMoves: ['flamethrower', 'solarbeam', 'airslash', 'roost'],
    ability: 'Blaze',
  });
  const rivalMon = createRogueMon({
    uid: 'riv-1',
    speciesId: 'blastoise',
    level: 60,
    customMoves: ['surf', 'icebeam', 'protect', 'aurasphere'],
    ability: 'Torrent',
  });

  // Battle 1: hero uses slot 2 ('solarbeam')
  const b1 = new RogueBattleSession([hero], [rivalMon], {
    kind: 'BOSS',
    enemyName: 'Rival 1',
    levelCap: 60,
    stage: 4,
    difficulty: 'BRUTAL',
    battleRole: 'RIVAL',
    battleSeed: 'rival-mem-1',
  });
  b1.submitAction({ type: 'move', moveSlot: 2 });
  const r1 = b1.getAiBattleReport();
  assert.ok(r1?.rivalIntelDelta?.['hero-char']?.moves.includes('solarbeam'));

  // Battle 2: inject rivalIntel from Battle 1 -> Rival knows 'solarbeam' BEFORE Turn 1 starts!
  const merged = mergeRivalIntelDelta(undefined, r1.rivalIntelDelta);
  const b2 = new RogueBattleSession([hero], [rivalMon], {
    kind: 'BOSS',
    enemyName: 'Rival Final',
    levelCap: 60,
    stage: 13,
    difficulty: 'BRUTAL',
    battleRole: 'RIVAL',
    initialPlayerIntel: merged,
    battleSeed: 'rival-mem-2',
  });
  const reqTurn1 = (b2 as unknown as { buildEnemyDecisionRequest(): { battleSnapStr: string } | null }).buildEnemyDecisionRequest();
  assert.ok(reqTurn1?.battleSnapStr.includes('"id":"solarbeam"'), 'Rival battle 2 must know solarbeam on Turn 1!');
});

test('P9: Telemetry aggregation summarizes clear rate and decision timings by version/role/difficulty', () => {
  const ver = `test-tel-${Date.now()}`;
  recordAiBattleTelemetry({
    aiConfigVersion: ver,
    battleRole: 'TEAM_BOSS',
    difficulty: 'BRUTAL',
    tier: 'T3',
    outcome: 'WIN',
    turns: 10,
    playerRemaining: 2,
    avgDecisionMs: 120,
    p95DecisionMs: 310,
    timeoutCount: 0,
    fallbackCount: 0,
  });
  recordAiBattleTelemetry({
    aiConfigVersion: ver,
    battleRole: 'TEAM_BOSS',
    difficulty: 'BRUTAL',
    tier: 'T3',
    outcome: 'LOSE',
    turns: 14,
    playerRemaining: 0,
    avgDecisionMs: 140,
    p95DecisionMs: 380,
    timeoutCount: 1,
    fallbackCount: 1,
  });
  const rows = getAiTelemetrySummary(ver);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].samples, 2);
  assert.equal(rows[0].playerClearRate, 0.5);
  assert.equal(rows[0].p95DecisionMsMax, 380);
});
