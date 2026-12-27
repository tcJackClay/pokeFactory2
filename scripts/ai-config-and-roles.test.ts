import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_AI_REMOTE_CONFIG,
  isProfileInRollout,
  resolveEffectiveAiTier,
  resolveMapNodeBattleRole,
  sanitizeAiRemoteConfig,
} from '../packages/battle-adapter/src/index.js';
import { createSlimCloudServer } from '../apps/server/src/index.js';
import { SlimCloudStore } from '../apps/server/src/slimStore.js';

test('P1: sanitizeAiRemoteConfig clamps out-of-range values and normalizes weights', () => {
  const cfg = sanitizeAiRemoteConfig({
    version: 'test-v1',
    killSwitch: false,
    hardTimeoutMs: 99999,
    rollout: { percent: 150, salt: 's' },
    tiers: {
      T0: { engine: 'search', nodeBudget: 999 },
      T3: { engine: 'search', nodeBudget: 999, temperature: 0.0001, aiK: 99, oppK: 0, seeds: 99 },
    },
    setInference: { competitiveWeight: 2, levelUpWeight: 2, tmWeight: 0, riskBlend: 5 },
  });

  assert.equal(cfg.hardTimeoutMs, 3000);
  assert.equal(cfg.rollout.percent, 100);
  assert.equal(cfg.tiers.T0.engine, 'legacy');
  assert.equal(cfg.tiers.T3.nodeBudget, 240);
  assert.equal(cfg.tiers.T3.temperature, 0.02);
  assert.equal(cfg.tiers.T3.aiK, 10);
  assert.equal(cfg.tiers.T3.oppK, 1);
  assert.equal(cfg.tiers.T3.seeds, 4);
  const weightSum = cfg.setInference.competitiveWeight + cfg.setInference.levelUpWeight + cfg.setInference.tmWeight;
  assert.ok(Math.abs(weightSum - 1) < 1e-6);
  assert.equal(cfg.setInference.riskBlend, 1);
});

test('P1: all 5 target roles route to T1/T2/T3 while OTHER/GRUNT/default-ADMIN stay T0', () => {
  const targets = ['GYM', 'ELITE', 'CHAMPION', 'RIVAL', 'TEAM_BOSS'] as const;
  for (const role of targets) {
    assert.equal(resolveEffectiveAiTier({ battleRole: role, difficulty: 'EASY' }).tierId, 'T1');
    assert.equal(resolveEffectiveAiTier({ battleRole: role, difficulty: 'AVERAGE' }).tierId, 'T2');
    assert.equal(resolveEffectiveAiTier({ battleRole: role, difficulty: 'BRUTAL' }).tierId, 'T3');
  }

  // Non-target roles stay T0
  assert.equal(resolveEffectiveAiTier({ battleRole: 'OTHER', difficulty: 'BRUTAL' }).tierId, 'T0');
  assert.equal(resolveEffectiveAiTier({ battleRole: undefined, difficulty: 'BRUTAL' }).tierId, 'T0');

  // Team Admin defaults to T0, promotes to TEAM_BOSS when includeTeamAdmin=true
  assert.equal(
    resolveEffectiveAiTier({ battleRole: 'OTHER', isTeamAdmin: true, difficulty: 'BRUTAL' }).tierId,
    'T0'
  );
  const withAdmin = sanitizeAiRemoteConfig({ ...DEFAULT_AI_REMOTE_CONFIG, includeTeamAdmin: true });
  const promoted = resolveEffectiveAiTier({
    battleRole: 'OTHER',
    isTeamAdmin: true,
    difficulty: 'BRUTAL',
    config: withAdmin,
  });
  assert.equal(promoted.role, 'TEAM_BOSS');
  assert.equal(promoted.tierId, 'T3');

  // killSwitch forces T0 across all target roles
  const killed = sanitizeAiRemoteConfig({ ...DEFAULT_AI_REMOTE_CONFIG, killSwitch: true });
  assert.equal(resolveEffectiveAiTier({ battleRole: 'CHAMPION', difficulty: 'BRUTAL', config: killed }).tierId, 'T0');
});

test('P1: resolveMapNodeBattleRole maps exact stages and MINIBOSS=RIVAL', () => {
  assert.equal(resolveMapNodeBattleRole('BOSS', 0), 'GYM');
  assert.equal(resolveMapNodeBattleRole('BOSS', 7), 'GYM');
  assert.equal(resolveMapNodeBattleRole('BOSS', 8), 'ELITE');
  assert.equal(resolveMapNodeBattleRole('BOSS', 11), 'ELITE');
  assert.equal(resolveMapNodeBattleRole('BOSS', 12), 'CHAMPION');
  assert.equal(resolveMapNodeBattleRole('BOSS', 13), 'RIVAL');
  assert.equal(resolveMapNodeBattleRole('MINIBOSS', 4), 'RIVAL');
  assert.equal(resolveMapNodeBattleRole('BATTLE_SIM', 5), 'OTHER');
  assert.equal(resolveMapNodeBattleRole('ROUTE', 3), 'OTHER');
});

test('P1: rollout bucketing is deterministic per profileId', () => {
  const rollout = { percent: 25, salt: 'ai-v2' };
  const first = isProfileInRollout('player_alpha', rollout);
  for (let i = 0; i < 10; i++) {
    assert.equal(isProfileInRollout('player_alpha', rollout), first);
  }
  assert.equal(isProfileInRollout('player_alpha', { percent: 0, salt: 's' }), false);
  assert.equal(isProfileInRollout('player_alpha', { percent: 100, salt: 's' }), true);
});

test('P1: GET /api/ai-config returns ETag and supports 304 Not Modified', async () => {
  const store = new SlimCloudStore(':memory:');
  const app = await createSlimCloudServer(store, true);
  try {
    const r1 = await app.inject({ method: 'GET', url: '/api/ai-config' });
    assert.equal(r1.statusCode, 200);
    const etag = r1.headers.etag;
    assert.ok(typeof etag === 'string' && etag.length > 0);
    const body = r1.json();
    assert.equal(body.roles.TEAM_BOSS.BRUTAL, 'T3');
    assert.equal(body.roles.GYM.BRUTAL, 'T3');

    const r2 = await app.inject({
      method: 'GET',
      url: '/api/ai-config',
      headers: { 'if-none-match': etag },
    });
    assert.equal(r2.statusCode, 304);
  } finally {
    await app.close();
  }
});

test('Audit #2: aiConfigClient invalidates stale localStorage cache from older compiled builds', async () => {
  const store = new Map<string, string>();
  const origLs = (globalThis as { localStorage?: unknown }).localStorage;
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
    removeItem: (k: string) => store.delete(k),
  };
  try {
    // Seed a legacy cached config from an older build (e.g. 2026.12.20-v2 with no compiledVersion)
    store.set(
      'rogue.aiConfig',
      JSON.stringify({
        config: { ...DEFAULT_AI_REMOTE_CONFIG, version: '2026.12.20-v2' },
        etag: 'W/"old-etag"',
        fetchedAt: Date.now(),
      })
    );
    const mod = await import(`../apps/web/src/utils/aiConfigClient.ts?t=${Date.now()}`);
    const cfg = mod.getCachedAiConfig();
    assert.equal(
      cfg.version,
      DEFAULT_AI_REMOTE_CONFIG.version,
      'Stale pre-deploy localStorage cache must be discarded in favor of compiled default version'
    );
    assert.equal(store.has('rogue.aiConfig'), false, 'Stale cache entry should be removed from localStorage');
  } finally {
    if (origLs === undefined) delete (globalThis as { localStorage?: unknown }).localStorage;
    else (globalThis as { localStorage?: unknown }).localStorage = origLs;
  }
});
