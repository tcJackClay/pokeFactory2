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
  sanitizeImportedRun,
} from '../packages/game-engine/src/index.js';
import { createRogueMon } from '../packages/battle-adapter/src/index.js';
import {
  HELD_ITEMS_CATALOG,
  MEGA_STONES_CATALOG,
  RARE_FORM_HELD_ITEMS_CATALOG,
  Z_CRYSTALS_CATALOG,
} from '../packages/rogue-core/src/index.js';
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
    const prevAiDir = process.env.ROGUE_AI_DATA_DIR;
    process.env.ROGUE_AI_DATA_DIR = tmpDir;
    const dbFile = path.join(tmpDir, 'rogue.sqlite');
    const store = new SlimCloudStore(dbFile);
    const app = await createSlimCloudServer(store, true);

    try {
      // 0. Fresh slim SQLite schema only creates the 5 cross-user/auth tables (no legacy cloud save tables)
      const inspectDb = new DatabaseSync(dbFile, { readOnly: true });
      const tableNames = inspectDb
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
        .all()
        .map((r) => String(r.name));
      inspectDb.close();
      assert.deepEqual(tableNames, [
        'hall_of_fame_champions',
        'leaderboard',
        'profile_write_tokens',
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
      const vlBoard = await app.inject({ method: 'GET', url: '/api/victory-lap/leaderboard?difficulty=BRUTAL&battleFormat=SINGLES' });
      assert.equal(vlBoard.json().items.length, 1);
      assert.equal(vlBoard.json().items[0].bestStreak, 7);

      // Submitting DOUBLES Victory Lap streak for the SAME profile & difficulty must NEVER overwrite SINGLES
      const vlDoublesSubmit = await app.inject({
        method: 'POST',
        url: '/api/victory-lap/leaderboard/submit',
        payload: {
          entry: {
            profileId: legacyProfile.id,
            championId: champId,
            nickname: '纯前端冠军',
            difficulty: 'BRUTAL',
            battleFormat: 'DOUBLES',
            campaignId: 'standard',
            bestStreak: 11,
            score: 52000,
            partySpeciesIds: ['swampert', 'garchomp'],
            partyShinyFlags: [true, false],
            achievedAt: new Date().toISOString(),
          },
        },
      });
      assert.equal(vlDoublesSubmit.statusCode, 200);
      const vlSinglesAfter = await app.inject({ method: 'GET', url: '/api/victory-lap/leaderboard?difficulty=BRUTAL&battleFormat=SINGLES' });
      const vlDoublesAfter = await app.inject({ method: 'GET', url: '/api/victory-lap/leaderboard?difficulty=BRUTAL&battleFormat=DOUBLES' });
      assert.equal(vlSinglesAfter.json().items.length, 1);
      assert.equal(vlSinglesAfter.json().items[0].bestStreak, 7);
      assert.equal(vlDoublesAfter.json().items.length, 1);
      assert.equal(vlDoublesAfter.json().items[0].bestStreak, 11);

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
      if (prevAiDir === undefined) delete process.env.ROGUE_AI_DATA_DIR;
      else process.env.ROGUE_AI_DATA_DIR = prevAiDir;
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

  test('enforces TOFU profile token auth, masks public profileIds, prevents cross-profile overwrites, validates HoF party, and sanitizes legacy/malformed imports', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rogue-slim-sec-'));
    const dbFile = path.join(tmpDir, 'rogue.sqlite');
    const store = new SlimCloudStore(dbFile);
    const app = await createSlimCloudServer(store, true);

    try {
      const victimId = 'guest_111111111111';
      const victimToken = 'v'.repeat(48);
      const attackerId = 'guest_222222222222';
      const attackerToken = 'a'.repeat(48);
      const validMon = createRogueMon({ speciesId: 'swampert', level: 80 });

      // 1. Victim binds token via first write
      const lbVictim = await app.inject({
        method: 'POST',
        url: '/api/leaderboard/submit',
        headers: { 'x-profile-token': victimToken },
        payload: {
          entry: {
            id: 'lb_1111111111',
            profileId: victimId,
            nickname: '正牌冠军',
            difficulty: 'AVERAGE',
            campaignId: 'standard',
            seed: 'SECRET-SEED-1',
            score: 52000,
            partySpeciesIds: ['swampert'],
          },
        },
      });
      assert.equal(lbVictim.statusCode, 200);

      // Missing or mismatched token on bound profile must be rejected with 401
      const noTokRename = await app.inject({
        method: 'POST',
        url: '/api/leaderboard/sync-nickname',
        payload: { profileId: victimId, nickname: '被篡改昵称' },
      });
      assert.equal(noTokRename.statusCode, 401);

      const wrongTokRename = await app.inject({
        method: 'POST',
        url: '/api/leaderboard/sync-nickname',
        headers: { 'x-profile-token': attackerToken },
        payload: { profileId: victimId, nickname: '被篡改昵称' },
      });
      assert.equal(wrongTokRename.statusCode, 401);

      // 2. Cross-profile ID collision must NOT overwrite victim's leaderboard row
      const lbCollision = await app.inject({
        method: 'POST',
        url: '/api/leaderboard/submit',
        headers: { 'x-profile-token': attackerToken },
        payload: {
          entry: {
            id: 'lb_1111111111',
            profileId: attackerId,
            nickname: '冒充者',
            difficulty: 'AVERAGE',
            campaignId: 'standard',
            score: 1000,
            partySpeciesIds: ['mudkip'],
          },
        },
      });
      assert.equal(lbCollision.statusCode, 200);
      assert.notEqual(lbCollision.json().entry.id, 'lb_1111111111', 'Must allocate a fresh ID instead of overwriting victim');

      // 3. Public GET masks non-self profileId & seed, while preserving self when viewer header matches
      const anonBoard = await app.inject({ method: 'GET', url: '/api/leaderboard?difficulty=AVERAGE' });
      assert.equal(anonBoard.statusCode, 200);
      const anonTop = anonBoard.json().items[0];
      assert.equal(anonTop.nickname, '正牌冠军');
      assert.match(anonTop.profileId, /^pub_[a-f0-9]{10}$/, 'Public leaderboard must pseudonymize non-self profileId');
      assert.equal(anonTop.seed, '', 'Public leaderboard must not leak non-self seed');

      const selfBoard = await app.inject({
        method: 'GET',
        url: '/api/leaderboard?difficulty=AVERAGE',
        headers: { 'x-profile-id': victimId },
      });
      assert.equal(selfBoard.statusCode, 200);
      assert.equal(selfBoard.json().items[0].profileId, victimId, 'Self viewer retains exact profileId for isSelf');
      assert.equal(selfBoard.json().items[0].seed, 'SECRET-SEED-1');
      assert.match(selfBoard.json().items[1].profileId, /^pub_[a-f0-9]{10}$/);

      // 4. Malformed Hall of Fame party must be rejected with 400; valid party whitelists enabledGimmicks
      const badHof = await app.inject({
        method: 'POST',
        url: '/api/hall-of-fame/submit',
        headers: { 'x-profile-token': victimToken },
        payload: {
          champion: {
            profileId: victimId,
            difficulty: 'AVERAGE',
            party: [{ ...validMon, level: 999 }],
          },
        },
      });
      assert.equal(badHof.statusCode, 400, 'Over-level/malformed HoF party must be rejected');

      const goodHof = await app.inject({
        method: 'POST',
        url: '/api/hall-of-fame/submit',
        headers: { 'x-profile-token': victimToken },
        payload: {
          champion: {
            profileId: victimId,
            nickname: '正牌冠军',
            difficulty: 'AVERAGE',
            battleFormat: 'SINGLES',
            campaignId: 'standard',
            score: 52000,
            party: [validMon],
            partySpeciesIds: ['swampert'],
            enabledGimmicks: ['mega', 'evil_hack' as never, 'tera'],
          },
        },
      });
      assert.equal(goodHof.statusCode, 200);
      assert.deepEqual(goodHof.json().champion.enabledGimmicks, ['mega', 'tera']);
      const victimChampId = goodHof.json().champion.id;

      // Attacker cannot inflate victim's champion bestStreak via victory-lap submit
      const hijackVl = await app.inject({
        method: 'POST',
        url: '/api/victory-lap/leaderboard/submit',
        headers: { 'x-profile-token': attackerToken },
        payload: {
          entry: {
            profileId: attackerId,
            championId: victimChampId,
            difficulty: 'AVERAGE',
            bestStreak: 99,
            score: 1000,
            partySpeciesIds: ['mudkip'],
          },
        },
      });
      assert.equal(hijackVl.statusCode, 200);
      const hofAfterHijack = store.getActiveHallOfFameChampions('AVERAGE').find((c) => c.id === victimChampId);
      assert.equal(hofAfterHijack?.bestStreak, 0, 'Other profiles must not mutate victim HoF bestStreak');

      // 5. saveSecurity: HARD->AVERAGE migration, legacy removed upgrade refund, unconditional offer/overworld/run sanitization
      const migrated = sanitizeImportedProfile(
        {
          id: victimId,
          nickname: '老玩家',
          buildingSupplies: 5,
          townDistricts: ['town_square', 'prof_lab', 'safari_zone', 'berry_field'],
          hubUpgrades: ['town_market_blender' as never, 'hub_daycare_partner' as never],
          victoryLapMilestoneClaimed: { HARD: [5, 10] } as never,
          victoryLapBestStreakByDifficulty: { HARD: 12, AVERAGE: 4 } as never,
          uniqueLabOffers: [{ id: 'bad', speciesId: 'nonexistent_mon' } as never],
          safariOverworld: { area: 'grass', roamingUids: ['ghost_uid'] } as never,
        },
        { signed: true, safeProfileId: victimId }
      );
      assert.deepEqual(migrated.victoryLapMilestoneClaimed?.AVERAGE, [5, 10]);
      assert.equal(migrated.victoryLapBestStreakByDifficulty?.AVERAGE, 12);
      assert.equal(migrated.buildingSupplies, 23, 'Must refund 8 + 10 supplies for removed legacy upgrades');
      assert.ok(migrated.townDistricts?.includes('daycare'), 'hub_daycare_partner must unlock daycare district');
      assert.deepEqual(migrated.uniqueLabOffers, [], 'Malformed uniqueLabOffers must be stripped even when signed');
      assert.deepEqual(migrated.safariOverworld?.roamingUids, [], 'Orphan roamingUids must be stripped even when signed');
      assert.equal(sanitizeImportedRun({ id: 'bad_run', status: 'ACTIVE', stage: 1, party: [] }, victimId), null);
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

  test('R2-Batch4 M10: >100 hubBag.heldItems survive import, patchMode=false preserves patch moves/abilities, ABANDONED run rejected & /api/profile/:id/leaderboard masks non-owner seed', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rogue-b4-m10-'));
    const store = new SlimCloudStore(path.join(tmpDir, 'slim.db'));
    const app = await createSlimCloudServer(store);
    try {
      // 1. 200+ hubBag.heldItems (standard + permanent Mega Stones + Z-Crystals + Rare Form items) must survive import with 0 loss
      const allHeldIds = [
        ...HELD_ITEMS_CATALOG.map((i) => i.id),
        ...MEGA_STONES_CATALOG.map((i) => i.id),
        ...Z_CRYSTALS_CATALOG.map((i) => i.id),
        ...RARE_FORM_HELD_ITEMS_CATALOG.map((i) => i.id),
      ];
      assert.ok(allHeldIds.length > 200, `Expected >200 catalog held items, got ${allHeldIds.length}`);
      const fullHeldBag: Record<string, number> = {};
      for (const id of allHeldIds) fullHeldBag[id] = 1;

      const imported = sanitizeImportedProfile(
        {
          id: 'tr_b4_veteran',
          nickname: '全收集老玩家',
          patchMode: false,
          hubBag: {
            balls: { 'poke-ball': 10 },
            heals: {},
            heldItems: fullHeldBag,
            tms: [],
            evoItems: {},
            coinCases: { small: 0, large: 0 },
          },
          safariMons: [
            {
              uid: 'pc_patch_flygon',
              speciesId: 'flygon',
              dexNum: 330,
              name: 'Flygon',
              nature: 'Timid',
              ability: 'Compound Eyes',
              customMoveIds: ['quiverdance', 'bugbuzz', 'earthpower', 'dragonpulse'],
              ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 },
              shiny: true,
              pokeball: 'ultra-ball',
              caughtAt: new Date().toISOString(),
            },
          ],
        },
        { signed: true, safeProfileId: 'tr_b4_veteran' }
      );
      const survivedCount = Object.keys(imported.hubBag?.heldItems ?? {}).length;
      assert.equal(
        survivedCount,
        new Set(allHeldIds).size,
        `All ${new Set(allHeldIds).size} held items must survive import without 100-key truncation (got ${survivedCount})`
      );

      // 2. Patch Mode moves & abilities survive import even when profile.patchMode is temporarily false
      const importedFlygon = imported.safariMons?.find((m) => m.uid === 'pc_patch_flygon');
      assert.ok(importedFlygon);
      assert.equal(importedFlygon.ability, 'Compound Eyes', 'Patch ability must survive export/import when patchMode=false');
      assert.ok(
        importedFlygon.customMoveIds?.includes('quiverdance'),
        'Patch move quiverdance must survive export/import when patchMode=false'
      );

      // 3. Deprecated ABANDONED run status is rejected by sanitizeImportedRun (aligned with runRecovery)
      const dummyMon = createRogueMon({ speciesId: 'pikachu', level: 10 });
      assert.equal(
        sanitizeImportedRun(
          { id: 'run_abandoned', status: 'ABANDONED', stage: 1, party: [dummyMon], nodes: [], completedNodeIds: [] },
          'tr_b4_veteran'
        ),
        null,
        'sanitizeImportedRun must reject deprecated ABANDONED status'
      );

      // 4. GET /api/profile/:id/leaderboard validates profileId & redacts seed for non-owners
      const badIdRes = await app.inject({ method: 'GET', url: '/api/profile/bad..id!/leaderboard' });
      assert.equal(badIdRes.statusCode, 400);

      const ownerId = 'guest_b40000000001';
      const ownerToken = 'tok_b4_owner_secret_0123456789';
      const subRes = await app.inject({
        method: 'POST',
        url: '/api/leaderboard/submit',
        headers: { 'x-profile-token': ownerToken },
        payload: {
          entry: {
            profileId: ownerId,
            nickname: '榜单主人',
            difficulty: 'AVERAGE',
            battleFormat: 'SINGLES',
            campaignId: 'standard',
            score: 12345,
            badges: 8,
            stage: 12,
            victory: true,
            seed: 'SECRET-SEED-999',
            partySpeciesIds: ['flygon'],
          },
        },
      });
      assert.equal(subRes.statusCode, 200, subRes.body);

      const anonRes = await app.inject({ method: 'GET', url: `/api/profile/${ownerId}/leaderboard` });
      assert.equal(anonRes.statusCode, 200);
      assert.equal(anonRes.json().items.length, 1);
      assert.equal(anonRes.json().items[0].seed, '', 'Non-owner must not receive private seed');
      assert.notEqual(anonRes.json().items[0].profileId, ownerId, 'Non-owner must receive masked profileId');

      const selfRes = await app.inject({
        method: 'GET',
        url: `/api/profile/${ownerId}/leaderboard`,
        headers: { 'x-profile-token': ownerToken },
      });
      assert.equal(selfRes.statusCode, 200);
      assert.equal(selfRes.json().items[0].seed, 'SECRET-SEED-999', 'Verified owner must receive own seed');
      assert.equal(selfRes.json().items[0].profileId, ownerId, 'Verified owner must receive unmasked profileId');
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
