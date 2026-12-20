import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test, { describe } from 'node:test';
import { createSlimCloudServer } from '../apps/server/src/index.js';
import { SlimCloudStore } from '../apps/server/src/slimStore.js';
import {
  createLocalGameEngine,
  LocalProfileStore,
  sanitizeImportedProfile,
} from '../packages/game-engine/src/index.js';
import { createRogueMon } from '../packages/battle-adapter/src/index.js';
import { DEFAULT_AI_REMOTE_CONFIG } from '../packages/shared/src/index.js';

describe('Ultra-Slim Cloud Server & Local-First Migration', () => {
  test('apps/server has zero @pkmn, @rogue/battle-adapter, or @rogue/assets dependencies', () => {
    const pkg = JSON.parse(fs.readFileSync(path.resolve('apps/server/package.json'), 'utf8'));
    const allDeps = { ...(pkg.dependencies ?? {}), ...(pkg.devDependencies ?? {}) };
    assert.equal('@rogue/battle-adapter' in allDeps, false);
    assert.equal('@rogue/assets' in allDeps, false);
    assert.equal('@pkmn/sim' in allDeps, false);
    assert.equal('@pkmn/dex' in allDeps, false);

    const srcDir = path.resolve('apps/server/src');
    for (const file of fs.readdirSync(srcDir)) {
      const content = fs.readFileSync(path.join(srcDir, file), 'utf8');
      assert.equal(/from\s+['"]@pkmn\//.test(content), false, `${file} must not import @pkmn/`);
      assert.equal(/from\s+['"]@rogue\/battle-adapter/.test(content), false, `${file} must not import @rogue/battle-adapter`);
      assert.equal(/from\s+['"]@rogue\/assets/.test(content), false, `${file} must not import @rogue/assets`);
    }
  });

  test('Slim server exposes health(mode=slim-cloud), legacy-cloud/pull, leaderboard, HoF, transfer relay, and bounded AI telemetry', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rogue-slim-cloud-'));
    const dbFile = path.join(tmpDir, 'rogue.sqlite');
    const store = new SlimCloudStore(dbFile);
    const app = await createSlimCloudServer(store, true);

    try {
      // 1. Health
      const health = await app.inject({ method: 'GET', url: '/api/health' });
      assert.equal(health.statusCode, 200);
      assert.equal(health.json().mode, 'slim-cloud');

      // 2. Seed a legacy cloud save + active run + token directly in SQLite (simulating existing 364 cloud saves)
      const seedLocal = new LocalProfileStore();
      const legacyProfile = seedLocal.createGuest('云端老玩家');
      legacyProfile.money = 8888;
      legacyProfile.buildingSupplies = 42;
      const legacyToken = 'a'.repeat(48);
      const legacyRun = {
        id: 'run_aabbccddeeff',
        profileId: legacyProfile.id,
        seed: 'ROGUE-LEGACY',
        stage: 3,
        badges: 3,
        status: 'ACTIVE',
        difficulty: 'AVERAGE',
        battleFormat: 'SINGLES',
        nodes: [],
        completedNodeIds: [],
        party: [createRogueMon({ speciesId: 'mudkip', level: 28 })],
      };

      const rawDb = new DatabaseSync(dbFile);
      rawDb
        .prepare('INSERT INTO profiles (id, payload, updated_at) VALUES (?, ?, ?)')
        .run(legacyProfile.id, JSON.stringify(legacyProfile), legacyProfile.updatedAt);
      rawDb
        .prepare('INSERT INTO profile_tokens (profile_id, token) VALUES (?, ?)')
        .run(legacyProfile.id, legacyToken);
      rawDb
        .prepare('INSERT INTO runs (profile_id, payload, updated_at) VALUES (?, ?, ?)')
        .run(legacyProfile.id, JSON.stringify(legacyRun), legacyProfile.updatedAt);
      rawDb.close();

      // Wrong token -> 401
      const badPull = await app.inject({
        method: 'GET',
        url: `/api/legacy-cloud/pull/${legacyProfile.id}`,
        headers: { 'x-profile-token': 'b'.repeat(48) },
      });
      assert.equal(badPull.statusCode, 401);

      // Missing profile -> 404
      const missingPull = await app.inject({
        method: 'GET',
        url: '/api/legacy-cloud/pull/guest_000000000000',
        headers: { 'x-profile-token': legacyToken },
      });
      assert.equal(missingPull.statusCode, 404);

      // Valid token -> pulls full profile + activeRun cleanly!
      const okPull = await app.inject({
        method: 'GET',
        url: `/api/legacy-cloud/pull/${legacyProfile.id}`,
        headers: { 'x-profile-token': legacyToken },
      });
      assert.equal(okPull.statusCode, 200);
      const pulled = okPull.json();
      assert.equal(pulled.ok, true);
      assert.equal(pulled.profile.nickname, '云端老玩家');
      assert.equal(pulled.profile.money, 8888);
      assert.equal(pulled.activeRun.id, 'run_aabbccddeeff');
      assert.equal(pulled.activeRun.stage, 3);

      // Import pulled cloud save into fresh local browser engine -> works 100% locally offline!
      const browserStore = new LocalProfileStore();
      const sanitized = sanitizeImportedProfile(pulled.profile, {
        signed: true,
        safeProfileId: pulled.profile.id,
      });
      browserStore.importCloudSave(sanitized, pulled.activeRun, legacyToken);
      const browserEngine = await createLocalGameEngine(browserStore, { localMode: true });
      const localProfileRes = await browserEngine.inject({
        method: 'GET',
        url: `/api/profile/${legacyProfile.id}`,
        headers: { 'x-profile-token': legacyToken },
      });
      assert.equal(localProfileRes.statusCode, 200);
      assert.equal(localProfileRes.json().profile.money, 8888);
      const localRunRes = await browserEngine.inject({
        method: 'GET',
        url: `/api/runs/current/${legacyProfile.id}`,
        headers: { 'x-profile-token': legacyToken },
      });
      assert.equal(localRunRes.statusCode, 200);
      assert.equal(localRunRes.json().run.id, 'run_aabbccddeeff');

      // 3. Leaderboard submit + query + nickname sync + EASY rejection
      const easyReject = await app.inject({
        method: 'POST',
        url: '/api/leaderboard/submit',
        payload: {
          entry: {
            profileId: legacyProfile.id,
            nickname: '云端老玩家',
            difficulty: 'EASY',
            campaignId: 'standard',
            score: 10000,
            partySpeciesIds: ['mudkip'],
          },
        },
      });
      assert.equal(easyReject.statusCode, 400);

      const lbSubmit = await app.inject({
        method: 'POST',
        url: '/api/leaderboard/submit',
        payload: {
          entry: {
            profileId: legacyProfile.id,
            nickname: '云端老玩家',
            difficulty: 'BRUTAL',
            campaignId: 'standard',
            battleFormat: 'SINGLES',
            victory: true,
            badges: 14,
            battlesWon: 35,
            monsCaught: 12,
            score: 48500,
            partySpeciesIds: ['swampert', 'garchomp'],
            partyShinyFlags: [true, false],
            finishedAt: new Date().toISOString(),
          },
        },
      });
      assert.equal(lbSubmit.statusCode, 200);

      const lbQuery = await app.inject({ method: 'GET', url: '/api/leaderboard?difficulty=BRUTAL' });
      assert.equal(lbQuery.statusCode, 200);
      assert.equal(lbQuery.json().items.length, 1);
      assert.equal(lbQuery.json().items[0].score, 48500);

      // Nickname sync updates leaderboard
      const nickSync = await app.inject({
        method: 'POST',
        url: '/api/leaderboard/sync-nickname',
        payload: { profileId: legacyProfile.id, nickname: '纯前端冠军' },
      });
      assert.equal(nickSync.statusCode, 200);
      const lbAfterRename = await app.inject({ method: 'GET', url: '/api/leaderboard?difficulty=BRUTAL' });
      assert.equal(lbAfterRename.json().items[0].nickname, '纯前端冠军');

      // 4. Hall of Fame submit + Victory Lap pool + Victory Lap rankings
      const hofSubmit = await app.inject({
        method: 'POST',
        url: '/api/hall-of-fame/submit',
        payload: {
          champion: {
            profileId: legacyProfile.id,
            nickname: '纯前端冠军',
            difficulty: 'BRUTAL',
            battleFormat: 'SINGLES',
            campaignId: 'standard',
            score: 48500,
            bestStreak: 0,
            party: [createRogueMon({ speciesId: 'swampert', level: 100 })],
            partySpeciesIds: ['swampert'],
            partyShinyFlags: [true],
            clearedAt: new Date().toISOString(),
          },
        },
      });
      assert.equal(hofSubmit.statusCode, 200);
      const champId = hofSubmit.json().champion.id;

      const poolRes = await app.inject({ method: 'GET', url: '/api/victory-lap/pool?difficulty=BRUTAL' });
      assert.equal(poolRes.statusCode, 200);
      assert.equal(poolRes.json().items.length, 1);
      assert.equal(poolRes.json().items[0].party[0].speciesId, 'swampert');

      const vlSubmit = await app.inject({
        method: 'POST',
        url: '/api/victory-lap/leaderboard/submit',
        payload: {
          entry: {
            profileId: legacyProfile.id,
            championId: champId,
            nickname: '纯前端冠军',
            difficulty: 'BRUTAL',
            battleFormat: 'SINGLES',
            campaignId: 'standard',
            bestStreak: 7,
            score: 48500,
            partySpeciesIds: ['swampert'],
            partyShinyFlags: [true],
            achievedAt: new Date().toISOString(),
          },
        },
      });
      assert.equal(vlSubmit.statusCode, 200);
      const vlBoard = await app.inject({ method: 'GET', url: '/api/victory-lap/leaderboard?difficulty=BRUTAL' });
      assert.equal(vlBoard.json().items[0].bestStreak, 7);

      // 5. Stateless 10-min cross-device transfer relay (create -> preview -> redeem -> consumed)
      const trCreate = await app.inject({
        method: 'POST',
        url: '/api/transfer/create',
        payload: { profile: legacyProfile, activeRun: legacyRun },
      });
      assert.equal(trCreate.statusCode, 200);
      const code = trCreate.json().code;
      assert.match(code, /^ER-[A-Z0-9]{4}-[A-Z0-9]{4}$/);

      const trPreview = await app.inject({
        method: 'POST',
        url: '/api/profile/transfer-preview',
        payload: { code },
      });
      assert.equal(trPreview.statusCode, 200);
      assert.equal(trPreview.json().preview.money, 8888);
      assert.equal(trPreview.json().preview.hasActiveRun, true);
      assert.equal(trPreview.json().preview.activeRunStage, 4);

      const trRedeem = await app.inject({
        method: 'POST',
        url: '/api/profile/transfer-redeem',
        payload: { code },
      });
      assert.equal(trRedeem.statusCode, 200);
      assert.equal(trRedeem.json().profile.id, legacyProfile.id);
      assert.equal(trRedeem.json().activeRun.id, legacyRun.id);

      // Second redeem must fail (single-use)
      const trReplay = await app.inject({
        method: 'POST',
        url: '/api/profile/transfer-redeem',
        payload: { code },
      });
      assert.equal(trReplay.statusCode, 404);

      // 6. AI Telemetry allowlist rejects unknown spoofed versions
      const spoofedTel = await app.inject({
        method: 'POST',
        url: '/api/ai-telemetry',
        payload: {
          telemetry: {
            aiConfigVersion: 'spoofed-evil-version-999',
            battleRole: 'CHAMPION',
            difficulty: 'BRUTAL',
            outcome: 'WIN',
            turns: 10,
            playerRemaining: 4,
            avgDecisionMs: 25,
            p95DecisionMs: 50,
            timeoutCount: 0,
            fallbackCount: 0,
          },
        },
      });
      assert.equal(spoofedTel.statusCode, 200);
      const telList1 = await app.inject({ method: 'GET', url: '/api/ai-telemetry?version=spoofed-evil-version-999' });
      assert.equal(telList1.json().items.length, 0, 'Spoofed unknown aiConfigVersion must be dropped');

      const validTel = await app.inject({
        method: 'POST',
        url: '/api/ai-telemetry',
        payload: {
          telemetry: {
            aiConfigVersion: DEFAULT_AI_REMOTE_CONFIG.version,
            battleRole: 'CHAMPION',
            difficulty: 'BRUTAL',
            outcome: 'WIN',
            turns: 12,
            playerRemaining: 3,
            avgDecisionMs: 30,
            p95DecisionMs: 65,
            timeoutCount: 0,
            fallbackCount: 0,
          },
        },
      });
      assert.equal(validTel.statusCode, 200);
      const telList2 = await app.inject({
        method: 'GET',
        url: `/api/ai-telemetry?version=${encodeURIComponent(DEFAULT_AI_REMOTE_CONFIG.version)}`,
      });
      assert.ok(telList2.json().items.some((x: { battleRole: string }) => x.battleRole === 'CHAMPION'));
    } finally {
      await app.close();
      store.close();
      try {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      } catch {
        // ignore windows lock
      }
    }
  });
});
