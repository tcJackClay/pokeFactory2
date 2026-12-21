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
  healStuckVictoryLapOpponent,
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

  test('Slim server exposes health(mode=slim-cloud), disables legacy-cloud/pull, and serves leaderboard, HoF, transfer relay, and bounded AI telemetry', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rogue-slim-cloud-'));
    const dbFile = path.join(tmpDir, 'rogue.sqlite');
    const store = new SlimCloudStore(dbFile);
    const app = await createSlimCloudServer(store, true);

    try {
      // 0. Fresh slim SQLite schema only creates the 4 cross-user tables (no legacy cloud save tables)
      const inspectDb = new DatabaseSync(dbFile, { readOnly: true });
      const tableNames = inspectDb
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
        .all()
        .map((r) => String(r.name));
      inspectDb.close();
      assert.deepEqual(tableNames, [
        'hall_of_fame_champions',
        'leaderboard',
        'transfer_codes',
        'victory_lap_rankings',
      ]);

      // 1. Health
      const health = await app.inject({ method: 'GET', url: '/api/health' });
      assert.equal(health.statusCode, 200);
      assert.equal(health.json().mode, 'slim-cloud');

      // 2. Legacy cloud pull endpoint is permanently removed (404) so stale cloud snapshots can never roll back local saves
      const seedLocal = new LocalProfileStore();
      const legacyProfile = seedLocal.createGuest('纯本地老玩家');
      legacyProfile.money = 8888;
      legacyProfile.buildingSupplies = 42;
      const legacyToken = 'a'.repeat(48);
      const legacyRun = {
        id: 'run_aabbccddeeff',
        profileId: legacyProfile.id,
        seed: 'ROGUE-LEGACY',
        stage: 3,
        badges: 3,
        status: 'ACTIVE' as const,
        difficulty: 'AVERAGE' as const,
        battleFormat: 'SINGLES' as const,
        nodes: [],
        completedNodeIds: [],
        party: [createRogueMon({ speciesId: 'mudkip', level: 28 })],
      };

      const legacyPullRes = await app.inject({
        method: 'GET',
        url: `/api/legacy-cloud/pull/${legacyProfile.id}`,
        headers: { 'x-profile-token': legacyToken },
      });
      assert.equal(legacyPullRes.statusCode, 404, 'Legacy cloud pull route must be removed');

      // Local browser engine imports profile + run directly and serves plain local POSTs without ActionClient headers
      const browserStore = new LocalProfileStore();
      const sanitized = sanitizeImportedProfile(legacyProfile, {
        signed: true,
        safeProfileId: legacyProfile.id,
      });
      browserStore.importCloudSave(sanitized, legacyRun as never, legacyToken);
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

      // Pure-local mode accepts plain POST protected actions directly (no X-Action-Id / no ACTION_UPDATE_REQUIRED)
      const plainAbandon = await browserEngine.inject({
        method: 'POST',
        url: `/api/runs/${legacyProfile.id}/abandon`,
        headers: { 'x-profile-token': legacyToken },
        payload: {},
      });
      assert.equal(plainAbandon.statusCode, 200);
      assert.equal(plainAbandon.json().ok, true);
      assert.equal(browserStore.getActiveRun(legacyProfile.id), null);

      // 3. Leaderboard submit + query + nickname sync + EASY rejection
      const easyReject = await app.inject({
        method: 'POST',
        url: '/api/leaderboard/submit',
        payload: {
          entry: {
            profileId: legacyProfile.id,
            nickname: '纯本地老玩家',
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
            nickname: '纯本地老玩家',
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

      // Legitimate high-score (>120,000, e.g. BRUTAL one_hp) must NOT be truncated; extreme fake scores clamp to 250,000
      const lbHighSubmit = await app.inject({
        method: 'POST',
        url: '/api/leaderboard/submit',
        payload: {
          entry: {
            profileId: legacyProfile.id,
            nickname: '纯本地老玩家',
            difficulty: 'BRUTAL',
            campaignId: 'one_hp',
            battleFormat: 'SINGLES',
            victory: true,
            badges: 14,
            battlesWon: 45,
            monsCaught: 12,
            score: 168500,
            partySpeciesIds: ['swampert', 'garchomp'],
            partyShinyFlags: [true, false],
            finishedAt: new Date().toISOString(),
          },
        },
      });
      assert.equal(lbHighSubmit.statusCode, 200);
      assert.equal(lbHighSubmit.json().entry.score, 168500);

      const lbClampSubmit = await app.inject({
        method: 'POST',
        url: '/api/leaderboard/submit',
        payload: {
          entry: {
            profileId: legacyProfile.id,
            nickname: '纯本地老玩家',
            difficulty: 'BRUTAL',
            campaignId: 'one_hp',
            battleFormat: 'SINGLES',
            victory: true,
            badges: 14,
            battlesWon: 45,
            monsCaught: 12,
            score: 999999,
            partySpeciesIds: ['swampert', 'garchomp'],
            partyShinyFlags: [true, false],
            finishedAt: new Date().toISOString(),
          },
        },
      });
      assert.equal(lbClampSubmit.statusCode, 200);
      assert.equal(lbClampSubmit.json().entry.score, 250000);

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

  test('prevents null-opponent Victory Lap corruption, auto-heals stuck runs, preserves legacy uniques, and clears stale runs on town restore', async () => {
    const store = new LocalProfileStore();
    const app = await createLocalGameEngine(store, { localMode: true });
    try {
      const guestRes = await app.inject({ method: 'POST', url: '/api/auth/guest', payload: { nickname: 'VL测试员' } });
      const { profile, authToken } = guestRes.json();
      store.saveProfile({
        ...profile,
        hasClaimedInitialStarter: true,
        hallOfFameCount: 1,
        safariSpeciesIds: ['bulbasaur'],
        safariMons: [
          {
            uid: 'pc_test_bulba',
            speciesId: 'bulbasaur',
            dexNum: 1,
            name: 'Bulbasaur',
            nature: 'Modest',
            ability: 'Overgrow',
            ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 },
            shiny: false,
            pokeball: 'poke-ball',
            isLegendary: false,
            caughtAt: new Date().toISOString(),
          },
        ],
      });
      const startRev = store.actions.revision(profile.id);
      const baseRunRes = await app.inject({
        method: 'POST',
        url: '/api/runs/once/start',
        headers: {
          'x-profile-token': authToken,
          'x-run-id': 'none',
          'x-action-id': `${startRev}.${'a'.repeat(32)}`,
        },
        payload: { profileId: profile.id, difficulty: 'BRUTAL', battleFormat: 'SINGLES', starterUid: 'pc_test_bulba' },
      });
      assert.equal(baseRunRes.statusCode, 200);
      const baseRun = baseRunRes.json().run;
      const party = baseRun.party;

      // 1. Victory Lap WIN with empty Hall of Fame pool must reject with 503 WITHOUT corrupting currentOpponent to null
      const vlRun = {
        ...baseRun,
        status: 'ACTIVE' as const,
        stage: 12,
        victoryLap: {
          active: true,
          difficulty: 'BRUTAL' as const,
          streak: 7,
          cycle: 1,
          selfMirrorUsed: true,
          defeatedChampionIds: ['hof_a'],
          defeatedHistory: [],
          currentOpponent: {
            matchNumber: 8,
            championId: 'hof_self',
            profileId: profile.id,
            nickname: 'VL测试员',
            equippedCardId: 'brendan',
            equippedTitleId: null,
            equippedFrameId: 'classic_mint',
            equippedBadgeIds: [],
            trainerSprite: 'brendan',
            sourceDifficulty: 'BRUTAL' as const,
            battleFormat: 'SINGLES' as const,
            campaignId: 'standard' as const,
            bestStreak: 0,
            score: 100000,
            isSelfMirror: true,
            isCrossDifficulty: false,
            isMilestoneBoss: false,
            partySpeciesIds: party.map((m: { speciesId: string }) => m.speciesId),
            partyShinyFlags: party.map((m: { shiny?: boolean }) => Boolean(m.shiny)),
            enemyTeam: party,
            enabledGimmicks: ['mega'],
          },
        },
      };
      store.saveRun(vlRun);
      const rev0 = store.actions.revision(profile.id);
      const emptyPoolWin = await app.inject({
        method: 'POST',
        url: `/api/runs/${profile.id}/once/victory-lap/report`,
        headers: {
          'x-profile-token': authToken,
          'x-run-id': vlRun.id,
          'x-action-id': `${rev0}.${'1'.repeat(32)}`,
        },
        payload: { outcome: 'WIN', party, bag: vlRun.bag },
      });
      assert.equal(emptyPoolWin.statusCode, 400);
      assert.equal(emptyPoolWin.json().outcome, 'REJECTED');
      assert.ok(store.getActiveRun(profile.id)?.victoryLap?.currentOpponent, 'currentOpponent must never be wiped to null on empty pool');

      // 2. Simulate an already-stuck local save (streak: 8, currentOpponent: null) and verify self-heal after cloud pool sync
      store.saveRun({
        ...vlRun,
        victoryLap: {
          ...vlRun.victoryLap,
          streak: 8,
          currentOpponent: null,
        },
      });
      store.setCachedHallOfFamePool([
        {
          id: 'hof_cloud_1',
          profileId: 'guest_999999999999',
          nickname: '云端冠军',
          equippedCardId: 'cynthia',
          equippedLookId: null,
          trainerSprite: 'cynthia',
          equippedTitleId: null,
          equippedFrameId: 'classic_mint',
          equippedBadgeIds: [],
          trainerRank: 10,
          difficulty: 'BRUTAL',
          battleFormat: 'SINGLES',
          campaignId: 'standard',
          seed: 'SEED',
          score: 120000,
          bestStreak: 0,
          party,
          partySpeciesIds: party.map((m: { speciesId: string }) => m.speciesId),
          partyShinyFlags: party.map((m: { shiny?: boolean }) => Boolean(m.shiny)),
          enabledGimmicks: ['mega'],
          isActivePool: true,
          clearedAt: new Date().toISOString(),
        },
      ]);
      const revBeforeHeal = store.actions.revision(profile.id);
      const healed = healStuckVictoryLapOpponent(store, profile.id);
      assert.ok(healed, 'Stuck Victory Lap run must self-heal when cloud pool is hydrated');
      assert.equal(healed?.victoryLap?.streak, 8, 'Must preserve exact local 8-win streak');
      assert.equal(healed?.victoryLap?.currentOpponent?.matchNumber, 9, 'Must generate Match #9 opponent');
      assert.equal(store.actions.revision(profile.id), revBeforeHeal, 'Self-heal must not desync action revision');

      // 3. Legacy isUniqueVariant without uniqueMeta preserves custom ability through sanitizeImportedProfile
      const sanitizedLegacyUnique = sanitizeImportedProfile(
        {
          ...profile,
          safariMons: [
            {
              uid: 'pc_legacy_lapras',
              speciesId: 'lapras',
              dexNum: 131,
              name: 'Lapras',
              nature: 'Modest',
              ability: 'Drizzle',
              ivs: { hp: 31, atk: 25, def: 31, spa: 30, spd: 26, spe: 31 },
              shiny: false,
              pokeball: 'poke-ball',
              isLegendary: false,
              isUniqueVariant: true,
              caughtAt: new Date().toISOString(),
            },
          ],
        },
        { signed: true, safeProfileId: profile.id }
      );
      assert.equal(sanitizedLegacyUnique.safariMons?.[0]?.ability, 'Drizzle');
      assert.equal(sanitizedLegacyUnique.safariMons?.[0]?.isUniqueVariant, true);

      // 4. Restoring a Town JSON backup (activeRun: null) over the same profile clears stale local active run
      const townRestoreRes = await app.inject({
        method: 'POST',
        url: '/api/profile/import',
        headers: { 'x-profile-token': authToken },
        payload: { schemaVersion: 2, profile, activeRun: null },
      });
      assert.equal(townRestoreRes.statusCode, 200);
      assert.equal(store.getActiveRun(profile.id), null, 'Town backup with activeRun:null must clear stale active run');
    } finally {
      await app.close();
    }
  });
});
