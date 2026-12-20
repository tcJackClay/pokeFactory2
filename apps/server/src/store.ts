import crypto from 'node:crypto';
import { ActionLedger, runSync, type SyncWork } from './actionLedger.js';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { getSpeciesLineageIds } from '@rogue/battle-adapter';
import {
  computeLegacyCardSuppliesRefund,
  EXPAND_PRERUN_SLOTS_PRICE,
  LARGE_COIN_CASE_PRICE,
  MAX_LARGE_COIN_CASES,
  MAX_SMALL_COIN_CASES,
  SMALL_COIN_CASE_PRICE,
  syncClaimedAchievementCosmetics,
  syncProfileLooksAndThemes,
  VALID_TRAINER_LOOK_IDS,
  VALID_UI_THEME_IDS,
  normalizeUiThemeId,
} from '@rogue/core';
import {
  generateTransferCode,
  hashTransferCode,
  normalizeTransferCode,
  TRANSFER_CODE_TTL_MS,
} from './saveSecurity.js';
import type {
  CampaignId,
  HallOfFameChampion,
  HallOfFameChampionSummary,
  HubUpgradeId,
  LeaderboardEntry,
  PlayerProfile,
  RunState,
  TownDistrictId,
  TownStyleId,
  UiThemeId,
  VictoryLapDifficulty,
  VictoryLapRankEntry,
} from '@rogue/shared';

interface SqliteStatement {
  get(...params: unknown[]): Record<string, unknown> | undefined;
  all(...params: unknown[]): Array<Record<string, unknown>>;
  run(...params: unknown[]): unknown;
}

export interface SqliteDatabase {
  exec(sql: string): void;
  prepare(sql: string): SqliteStatement;
  close(): void;
}

const require = createRequire(import.meta.url);
const { DatabaseSync } = require('node:sqlite') as {
  DatabaseSync: new (location: string) => SqliteDatabase;
};

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DEFAULT_DB_FILE = path.join(DATA_DIR, 'rogue.sqlite');
const LEGACY_PROFILES_FILE = path.join(DATA_DIR, 'profiles.json');
const LEGACY_RUNS_FILE = path.join(DATA_DIR, 'runs.json');
const LEGACY_LEADERBOARD_FILE = path.join(DATA_DIR, 'leaderboard.json');

function normalizeProfile(p: PlayerProfile): PlayerProfile {
  const legacySafariBalls =
    typeof p.safariBalls === 'number' && Number.isFinite(p.safariBalls)
      ? Math.max(0, Math.min(20, p.safariBalls))
      : 3;
  // Graceful migration of legacy removed upgrades (refund supplies once so old saves never lose value)
  const rawUpgrades = Array.isArray(p.hubUpgrades) ? (p.hubUpgrades as string[]) : [];
  let refundedSupplies = 0;
  const migratedDistricts: TownDistrictId[] = Array.isArray(p.townDistricts) ? [...p.townDistricts] : [];
  const cleanedUpgrades: HubUpgradeId[] = [];
  for (const id of rawUpgrades) {
    if (id === 'town_market_blender') {
      refundedSupplies += 8;
      continue;
    }
    if (id === 'town_lab_starter_iv_plus') {
      refundedSupplies += 14;
      continue;
    }
    if (id === 'hub_daycare_partner') {
      if (!migratedDistricts.includes('daycare')) migratedDistricts.push('daycare');
      refundedSupplies += 10;
      continue;
    }
    if (id === 'hub_challenge_frontier') {
      refundedSupplies += 12;
      continue;
    }
    if (id === 'hub_challenge_frontier_plus') {
      refundedSupplies += 20;
      continue;
    }
    cleanedUpgrades.push(id as HubUpgradeId);
  }

  const equippedStyle: TownStyleId = p.townStyle || 'wooden';
  const rawUnlockedStyles: TownStyleId[] = Array.isArray(p.unlockedTownStyles)
    ? [...p.unlockedTownStyles]
    : ['wooden'];
  if (!rawUnlockedStyles.includes('wooden')) rawUnlockedStyles.unshift('wooden');
  if (!rawUnlockedStyles.includes(equippedStyle)) rawUnlockedStyles.push(equippedStyle);

  // One-time full refund of legacy Building Supplies spent on Character Cards (Option A redesign)
  const needsCardRefund = !p.cardSuppliesRefunded;
  const cardSuppliesRefund = needsCardRefund ? computeLegacyCardSuppliesRefund(p.unlockedCardIds) : 0;

  const equippedFrameId = p.equippedFrameId || 'classic_mint';
  const rawUnlockedFrames = Array.isArray(p.unlockedFrameIds) ? [...p.unlockedFrameIds] : ['classic_mint', 'pokeball_ring'];
  if (!rawUnlockedFrames.includes('classic_mint')) rawUnlockedFrames.unshift('classic_mint');
  if (!rawUnlockedFrames.includes('pokeball_ring')) rawUnlockedFrames.push('pokeball_ring');
  if (!rawUnlockedFrames.includes(equippedFrameId)) rawUnlockedFrames.push(equippedFrameId);

  const rawUnlockedTitles = Array.isArray(p.unlockedTitleIds)
    ? Array.from(
        new Set(
          p.unlockedTitleIds.map((tid) => (tid === 'title_hard_conqueror' ? 'title_challenge_conqueror' : tid))
        )
      )
    : [];
  const rawEquippedTitle =
    p.equippedTitleId === 'title_hard_conqueror' ? 'title_challenge_conqueror' : (p.equippedTitleId ?? null);

  const normalizedClearedDiffs = Array.isArray(p.clearedDifficulties)
    ? (Array.from(
        new Set(
          p.clearedDifficulties
            .map((d) => ((d as string) === 'HARD' ? 'AVERAGE' : d))
            .filter((d): d is 'EASY' | 'AVERAGE' | 'BRUTAL' => d === 'EASY' || d === 'AVERAGE' || d === 'BRUTAL')
        )
      ) as Array<'EASY' | 'AVERAGE' | 'BRUTAL'>)
    : [];

  const rawMilestoneMap =
    p.victoryLapMilestoneClaimed && typeof p.victoryLapMilestoneClaimed === 'object'
      ? (p.victoryLapMilestoneClaimed as Record<string, number[] | undefined>)
      : {};
  const normalizedMilestones: Partial<Record<'EASY' | 'AVERAGE' | 'BRUTAL', number[]>> = {};
  if (Array.isArray(rawMilestoneMap.EASY)) normalizedMilestones.EASY = [...new Set(rawMilestoneMap.EASY)].sort((a, b) => a - b);
  if (Array.isArray(rawMilestoneMap.BRUTAL)) normalizedMilestones.BRUTAL = [...new Set(rawMilestoneMap.BRUTAL)].sort((a, b) => a - b);
  if (Array.isArray(rawMilestoneMap.AVERAGE) || Array.isArray(rawMilestoneMap.HARD)) {
    normalizedMilestones.AVERAGE = [
      ...new Set([...(rawMilestoneMap.AVERAGE ?? []), ...(rawMilestoneMap.HARD ?? [])]),
    ].sort((a, b) => a - b);
  }

  const rawStreakMap =
    p.victoryLapBestStreakByDifficulty && typeof p.victoryLapBestStreakByDifficulty === 'object'
      ? (p.victoryLapBestStreakByDifficulty as Record<string, number | undefined>)
      : {};
  const normalizedStreaks: Partial<Record<'EASY' | 'AVERAGE' | 'BRUTAL', number>> = {};
  if (typeof rawStreakMap.EASY === 'number') normalizedStreaks.EASY = Math.max(0, rawStreakMap.EASY);
  if (typeof rawStreakMap.BRUTAL === 'number') normalizedStreaks.BRUTAL = Math.max(0, rawStreakMap.BRUTAL);
  if (typeof rawStreakMap.AVERAGE === 'number' || typeof rawStreakMap.HARD === 'number') {
    normalizedStreaks.AVERAGE = Math.max(0, rawStreakMap.AVERAGE ?? 0, rawStreakMap.HARD ?? 0);
  }

  const sanitizeIntRecord = (raw: unknown): Record<string, number> => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
        out[k] = Math.min(99, Math.floor(v));
      }
    }
    return out;
  };
  const rawSmallCases =
    typeof p.hubBag?.coinCases?.small === 'number' && Number.isFinite(p.hubBag.coinCases.small)
      ? Math.max(0, Math.floor(p.hubBag.coinCases.small))
      : 0;
  const rawLargeCases =
    typeof p.hubBag?.coinCases?.large === 'number' && Number.isFinite(p.hubBag.coinCases.large)
      ? Math.max(0, Math.floor(p.hubBag.coinCases.large))
      : 0;
  const excessSmall = Math.max(0, rawSmallCases - MAX_SMALL_COIN_CASES);
  const excessLarge = Math.max(0, rawLargeCases - MAX_LARGE_COIN_CASES);
  const coinCaseRefund = excessSmall * SMALL_COIN_CASE_PRICE + excessLarge * LARGE_COIN_CASE_PRICE;
  const legacyPreRunSlotRefund = p.preRunSupplySlotExpanded ? EXPAND_PRERUN_SLOTS_PRICE : 0;
  const safeBaseMoney =
    typeof p.money === 'number' && Number.isFinite(p.money) ? Math.max(0, Math.floor(p.money)) : 0;

  const normalized: PlayerProfile = {
    ...p,
    money: safeBaseMoney + coinCaseRefund + legacyPreRunSlotRefund,
    buildingSupplies:
      (typeof p.buildingSupplies === 'number' && Number.isFinite(p.buildingSupplies)
        ? Math.max(0, Math.floor(p.buildingSupplies))
        : 0) +
      refundedSupplies +
      cardSuppliesRefund,
    cardSuppliesRefunded: true,
    customTitle: '',
    equippedTitleId: rawEquippedTitle,
    unlockedTitleIds: rawUnlockedTitles,
    equippedFrameId,
    unlockedFrameIds: rawUnlockedFrames,
    equippedBadgeIds: Array.isArray(p.equippedBadgeIds) ? p.equippedBadgeIds.slice(0, 3) : [],
    unlockedBadgeIds: Array.isArray(p.unlockedBadgeIds) ? [...p.unlockedBadgeIds] : [],
    equippedLookId:
      typeof p.equippedLookId === 'string' && VALID_TRAINER_LOOK_IDS.has(p.equippedLookId)
        ? p.equippedLookId
        : null,
    unlockedLookIds: Array.isArray(p.unlockedLookIds)
      ? Array.from(new Set(p.unlockedLookIds.filter((id) => VALID_TRAINER_LOOK_IDS.has(id))))
      : [],
    defeatedTrainerSprites: Array.isArray(p.defeatedTrainerSprites)
      ? Array.from(new Set(p.defeatedTrainerSprites.filter((s) => typeof s === 'string' && s.trim().length > 0))).slice(0, 240)
      : [],
    cardPartnerUid: typeof p.cardPartnerUid === 'string' && p.cardPartnerUid.trim().length > 0 ? p.cardPartnerUid : null,
    cardPartnerSpeciesId:
      typeof p.cardPartnerSpeciesId === 'string' && p.cardPartnerSpeciesId.trim().length > 0
        ? p.cardPartnerSpeciesId
        : null,
    cardPartnerShiny: Boolean(p.cardPartnerShiny),
    equippedThemeId: normalizeUiThemeId(p.equippedThemeId) ?? equippedStyle,
    unlockedThemeIds: Array.isArray(p.unlockedThemeIds)
      ? Array.from(
          new Set(
            p.unlockedThemeIds
              .map((id) => normalizeUiThemeId(id))
              .filter((id): id is UiThemeId => Boolean(id))
          )
        )
      : [...rawUnlockedStyles],
    totalBattlesWon:
      typeof p.totalBattlesWon === 'number' && Number.isFinite(p.totalBattlesWon)
        ? Math.max(0, Math.floor(p.totalBattlesWon))
        : 0,
    maxBadgesReached:
      typeof p.maxBadgesReached === 'number' && Number.isFinite(p.maxBadgesReached)
        ? Math.max(0, Math.floor(p.maxBadgesReached))
        : (p.hallOfFameCount ?? 0) > 0
          ? 14
          : 0,
    totalShinyCaught:
      typeof p.totalShinyCaught === 'number' && Number.isFinite(p.totalShinyCaught)
        ? Math.max(0, Math.floor(p.totalShinyCaught))
        : Array.isArray(p.shinySafariSpeciesIds)
          ? p.shinySafariSpeciesIds.length
          : 0,
    defeatedSelfMirror: Boolean(p.defeatedSelfMirror),
    clearedDifficulties: normalizedClearedDiffs,
    clearedCampaignIds: Array.isArray(p.clearedCampaignIds) ? [...p.clearedCampaignIds] : [],
    clearedFormats: Array.isArray(p.clearedFormats) ? [...p.clearedFormats] : [],
    clearedGenerations: Array.isArray(p.clearedGenerations) ? [...p.clearedGenerations] : [],
    victoryLapMilestoneClaimed: normalizedMilestones,
    victoryLapBestStreakByDifficulty: normalizedStreaks,
    hubBerries:
      typeof p.hubBerries === 'number' && Number.isFinite(p.hubBerries) ? Math.max(0, Math.floor(p.hubBerries)) : 0,
    pendingBerryHarvest:
      typeof p.pendingBerryHarvest === 'number' && Number.isFinite(p.pendingBerryHarvest)
        ? Math.max(0, Math.floor(p.pendingBerryHarvest))
        : 0,
    pendingBerryRounds:
      typeof p.pendingBerryRounds === 'number' && Number.isFinite(p.pendingBerryRounds)
        ? Math.max(0, Math.min(5, Math.floor(p.pendingBerryRounds)))
        : 0,
    pokeblocks: {
      highIv: typeof p.pokeblocks?.highIv === 'number' ? Math.max(0, Math.floor(p.pokeblocks.highIv)) : 0,
      shiny: typeof p.pokeblocks?.shiny === 'number' ? Math.max(0, Math.floor(p.pokeblocks.shiny)) : 0,
    },
    safariBalls: legacySafariBalls,
    safariBag: {
      safari: typeof p.safariBag?.safari === 'number' ? Math.max(0, Math.floor(p.safariBag.safari)) : legacySafariBalls,
      great: typeof p.safariBag?.great === 'number' ? Math.max(0, Math.floor(p.safariBag.great)) : 0,
      ultra: typeof p.safariBag?.ultra === 'number' ? Math.max(0, Math.floor(p.safariBag.ultra)) : 0,
      master: typeof p.safariBag?.master === 'number' ? Math.max(0, Math.floor(p.safariBag.master)) : 0,
      razz: typeof p.safariBag?.razz === 'number' ? Math.max(0, Math.floor(p.safariBag.razz)) : 1,
    },
    safariWildPool: Array.isArray(p.safariWildPool) ? p.safariWildPool : [],
    safariOverworld: p.safariOverworld ?? {
      area: 'grass',
      roamingUids: [],
      alertByUid: {},
      fledUids: [],
      berryCalmedUids: [],
    },
    pendingPreRunSupplies: [],
    hubBag: {
      balls: sanitizeIntRecord(p.hubBag?.balls) as NonNullable<PlayerProfile['hubBag']>['balls'],
      heals: sanitizeIntRecord(p.hubBag?.heals) as NonNullable<PlayerProfile['hubBag']>['heals'],
      heldItems: sanitizeIntRecord(p.hubBag?.heldItems),
      tms: Array.isArray(p.hubBag?.tms) ? p.hubBag.tms : [],
      evoItems: sanitizeIntRecord(p.hubBag?.evoItems),
      coinCases: {
        small: Math.min(MAX_SMALL_COIN_CASES, rawSmallCases),
        large: Math.min(MAX_LARGE_COIN_CASES, rawLargeCases),
      },
    },
    unlockedShopItems: Array.isArray(p.unlockedShopItems) ? p.unlockedShopItems : [],
    unlockedKeyItems: Array.isArray(p.unlockedKeyItems) ? p.unlockedKeyItems : [],
    unlockedFlags: Array.isArray(p.unlockedFlags) ? p.unlockedFlags : [],
    unlockedGmaxSpeciesIds: Array.isArray(p.unlockedGmaxSpeciesIds) ? p.unlockedGmaxSpeciesIds : [],
    ballGuyAvailable: Boolean(p.ballGuyAvailable),
    townDistricts: migratedDistricts,
    hubUpgrades: cleanedUpgrades,
    townStyle: equippedStyle,
    unlockedTownStyles: rawUnlockedStyles,
    preRunSupplySlotExpanded: false,
    daycareGrowthCharges:
      typeof p.daycareGrowthCharges === 'number' && Number.isFinite(p.daycareGrowthCharges)
        ? Math.max(0, Math.min(5, Math.floor(p.daycareGrowthCharges)))
        : 0,
    daycareSlotUids: Array.isArray(p.daycareSlotUids)
      ? Array.from(new Set(p.daycareSlotUids.filter((u): u is string => typeof u === 'string' && u.length > 0)))
      : [],
    pendingBreederEgg: p.pendingBreederEgg ?? null,
    activeUniqueSignalIds: [],
    uniqueLabOffers: Array.isArray(p.uniqueLabOffers) ? p.uniqueLabOffers.slice(0, 6) : [],
    uniqueLabRefreshCount:
      typeof p.uniqueLabRefreshCount === 'number' && Number.isFinite(p.uniqueLabRefreshCount)
        ? Math.max(0, Math.floor(p.uniqueLabRefreshCount))
        : 0,
    collectedExoticIds: Array.isArray(p.collectedExoticIds) ? [...p.collectedExoticIds] : [],
    collectedShinyExoticIds: Array.isArray(p.collectedShinyExoticIds) ? [...p.collectedShinyExoticIds] : [],
    hasClaimedInitialStarter: Boolean(p.hasClaimedInitialStarter),
    completedQuests: Array.isArray(p.completedQuests) ? p.completedQuests : [],
    claimedQuests: Array.isArray(p.claimedQuests) ? p.claimedQuests : [],
    safariSpeciesIds: Array.isArray(p.safariSpeciesIds) ? p.safariSpeciesIds : [],
    safariMons: Array.isArray(p.safariMons) ? p.safariMons : [],
    shinySafariSpeciesIds: Array.isArray(p.shinySafariSpeciesIds) ? p.shinySafariSpeciesIds : [],
    masteredSpeciesIds: Array.isArray(p.masteredSpeciesIds) ? p.masteredSpeciesIds : [],
    hallOfFameCount: p.hallOfFameCount ?? 0,
    unlockedCardIds: p.unlockedCardIds?.length ? [...p.unlockedCardIds] : ['brendan', 'may'],
    equippedCardId: p.equippedCardId || 'brendan',
    bestPartySpeciesIds: Array.isArray(p.bestPartySpeciesIds) ? p.bestPartySpeciesIds : [],
  };
  syncClaimedAchievementCosmetics(normalized);
  syncProfileLooksAndThemes(normalized, { lineageResolver: getSpeciesLineageIds });
  return normalized;
}

export class ProfileStore {
  private db: SqliteDatabase;
  private inTx = false;
  readonly actions: ActionLedger;

  constructor(dbPath = DEFAULT_DB_FILE) {
    if (dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(dbPath), { recursive: true, mode: 0o700 });
    }
    this.db = new DatabaseSync(dbPath);
    this.initSchema();
    this.actions = new ActionLedger(this.db);
    if (dbPath !== ':memory:') {
      try {
        fs.chmodSync(path.dirname(dbPath), 0o700);
        if (fs.existsSync(dbPath)) fs.chmodSync(dbPath, 0o600);
      } catch {
        // ignore chmod errors on Windows
      }
    }
    if (dbPath === DEFAULT_DB_FILE) {
      this.migrateLegacyJsonIfEmpty();
    }
  }

  private initSchema() {
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA busy_timeout = 5000;
      PRAGMA synchronous = NORMAL;
      CREATE TABLE IF NOT EXISTS profiles (
        id TEXT PRIMARY KEY,
        payload TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS profile_tokens (
        profile_id TEXT PRIMARY KEY,
        token TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS runs (
        profile_id TEXT PRIMARY KEY,
        payload TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS leaderboard (
        id TEXT PRIMARY KEY,
        profile_id TEXT NOT NULL DEFAULT '',
        difficulty TEXT NOT NULL DEFAULT 'AVERAGE',
        campaign_id TEXT NOT NULL,
        score INTEGER NOT NULL,
        payload TEXT NOT NULL,
        finished_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_leaderboard_campaign_score
        ON leaderboard (campaign_id, score DESC);
      CREATE TABLE IF NOT EXISTS hall_of_fame_champions (
        id TEXT PRIMARY KEY,
        profile_id TEXT NOT NULL,
        difficulty TEXT NOT NULL,
        battle_format TEXT NOT NULL,
        score INTEGER NOT NULL,
        best_streak INTEGER NOT NULL DEFAULT 0,
        is_active_pool INTEGER NOT NULL DEFAULT 1,
        cleared_at TEXT NOT NULL,
        payload TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_hof_diff_active
        ON hall_of_fame_champions (difficulty, is_active_pool, best_streak DESC, cleared_at DESC);
      CREATE INDEX IF NOT EXISTS idx_hof_profile_diff
        ON hall_of_fame_champions (profile_id, difficulty, cleared_at DESC);
      CREATE TABLE IF NOT EXISTS victory_lap_rankings (
        id TEXT PRIMARY KEY,
        profile_id TEXT NOT NULL,
        difficulty TEXT NOT NULL,
        best_streak INTEGER NOT NULL,
        score INTEGER NOT NULL,
        achieved_at TEXT NOT NULL,
        payload TEXT NOT NULL,
        UNIQUE(profile_id, difficulty)
      );
      CREATE INDEX IF NOT EXISTS idx_vl_rank_diff_streak
        ON victory_lap_rankings (difficulty, best_streak DESC, score DESC, achieved_at ASC);
      CREATE TABLE IF NOT EXISTS transfer_codes (
        code_hash TEXT PRIMARY KEY,
        profile_id TEXT NOT NULL,
        expires_at INTEGER NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_transfer_codes_profile
        ON transfer_codes (profile_id);
    `);

    const lbCols = this.db.prepare('PRAGMA table_info(leaderboard)').all();
    const lbColNames = new Set(
      lbCols.map((c) => (typeof c.name === 'string' ? c.name : '')).filter(Boolean)
    );
    let addedMigrationCols = false;
    if (!lbColNames.has('profile_id')) {
      this.db.exec(`ALTER TABLE leaderboard ADD COLUMN profile_id TEXT NOT NULL DEFAULT ''`);
      addedMigrationCols = true;
    }
    if (!lbColNames.has('difficulty')) {
      this.db.exec(`ALTER TABLE leaderboard ADD COLUMN difficulty TEXT NOT NULL DEFAULT 'AVERAGE'`);
      addedMigrationCols = true;
    }

    if (addedMigrationCols) {
      this.runInTransaction(() => {
        const rows = this.db.prepare('SELECT id, payload FROM leaderboard').all();
        const upd = this.db.prepare(
          'UPDATE leaderboard SET profile_id = ?, difficulty = ? WHERE id = ?'
        );
        for (const r of rows) {
          if (typeof r.id !== 'string' || typeof r.payload !== 'string') continue;
          try {
            const parsed = JSON.parse(r.payload) as Partial<LeaderboardEntry>;
            const pid = typeof parsed.profileId === 'string' ? parsed.profileId : '';
            const diff = parsed.difficulty ?? 'AVERAGE';
            upd.run(pid, diff, r.id);
          } catch {
            // ignore corrupt row
          }
        }
      });
    }

    this.db.exec(`
      CREATE INDEX IF NOT EXISTS idx_leaderboard_diff_score
        ON leaderboard (difficulty, score DESC, finished_at ASC);
      CREATE INDEX IF NOT EXISTS idx_leaderboard_profile_diff
        ON leaderboard (profile_id, difficulty, score DESC, finished_at DESC);
    `);

    this.migrateLegacyHardDifficultyRows();
  }

  /**
   * Idempotently merges legacy 'HARD' difficulty records into 'AVERAGE' across
   * leaderboard, hall_of_fame_champions, and victory_lap_rankings (resolving UNIQUE conflicts).
   */
  private migrateLegacyHardDifficultyRows() {
    const hardLb = this.db.prepare(`SELECT id, payload FROM leaderboard WHERE difficulty = 'HARD'`).all();
    const hardHof = this.db.prepare(`SELECT id, payload FROM hall_of_fame_champions WHERE difficulty = 'HARD'`).all();
    const hardVl = this.db
      .prepare(
        `SELECT id, profile_id, best_streak, score, achieved_at, payload FROM victory_lap_rankings WHERE difficulty = 'HARD'`
      )
      .all();

    if (hardLb.length === 0 && hardHof.length === 0 && hardVl.length === 0) return;

    this.runInTransaction(() => {
      if (hardLb.length > 0) {
        const updLb = this.db.prepare(`UPDATE leaderboard SET difficulty = 'AVERAGE', payload = ? WHERE id = ?`);
        for (const r of hardLb) {
          if (typeof r.id !== 'string' || typeof r.payload !== 'string') continue;
          try {
            const parsed = JSON.parse(r.payload) as Record<string, unknown>;
            parsed.difficulty = 'AVERAGE';
            updLb.run(JSON.stringify(parsed), r.id);
          } catch {
            updLb.run(r.payload, r.id);
          }
        }
      }

      if (hardHof.length > 0) {
        const updHof = this.db.prepare(
          `UPDATE hall_of_fame_champions SET difficulty = 'AVERAGE', payload = ? WHERE id = ?`
        );
        for (const r of hardHof) {
          if (typeof r.id !== 'string' || typeof r.payload !== 'string') continue;
          try {
            const parsed = JSON.parse(r.payload) as Record<string, unknown>;
            parsed.difficulty = 'AVERAGE';
            updHof.run(JSON.stringify(parsed), r.id);
          } catch {
            updHof.run(r.payload, r.id);
          }
        }
      }

      if (hardVl.length > 0) {
        const findAvg = this.db.prepare(
          `SELECT id, best_streak, score FROM victory_lap_rankings WHERE profile_id = ? AND difficulty = 'AVERAGE'`
        );
        const updAvg = this.db.prepare(
          `UPDATE victory_lap_rankings SET best_streak = ?, score = ?, achieved_at = ?, payload = ? WHERE id = ?`
        );
        const moveHard = this.db.prepare(
          `UPDATE victory_lap_rankings SET difficulty = 'AVERAGE', payload = ? WHERE id = ?`
        );
        const delHard = this.db.prepare(`DELETE FROM victory_lap_rankings WHERE id = ?`);

        for (const r of hardVl) {
          if (typeof r.id !== 'string' || typeof r.profile_id !== 'string' || typeof r.payload !== 'string') continue;
          let nextPayload = r.payload;
          try {
            const parsed = JSON.parse(r.payload) as Record<string, unknown>;
            parsed.difficulty = 'AVERAGE';
            nextPayload = JSON.stringify(parsed);
          } catch {
            // keep raw
          }
          const existingAvg = findAvg.get(r.profile_id);
          if (!existingAvg) {
            moveHard.run(nextPayload, r.id);
          } else {
            const hardStreak = Number(r.best_streak ?? 0);
            const hardScore = Number(r.score ?? 0);
            const avgStreak = Number(existingAvg.best_streak ?? 0);
            const avgScore = Number(existingAvg.score ?? 0);
            if (hardStreak > avgStreak || (hardStreak === avgStreak && hardScore > avgScore)) {
              updAvg.run(hardStreak, hardScore, String(r.achieved_at ?? ''), nextPayload, String(existingAvg.id));
            }
            delHard.run(r.id);
          }
        }
      }
    });
  }

  private migrateLegacyJsonIfEmpty() {
    try {
      const countRow = this.db.prepare('SELECT COUNT(*) AS cnt FROM profiles').get();
      if (Number(countRow?.cnt ?? 0) > 0) return;

      if (fs.existsSync(LEGACY_PROFILES_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(LEGACY_PROFILES_FILE, 'utf8')) as PlayerProfile[];
        for (const p of parsed) {
          this.saveProfile(normalizeProfile(p));
        }
      }
      if (fs.existsSync(LEGACY_RUNS_FILE)) {
        const parsedRuns = JSON.parse(fs.readFileSync(LEGACY_RUNS_FILE, 'utf8')) as RunState[];
        for (const r of parsedRuns) {
          this.saveRun(r);
        }
      }
      if (fs.existsSync(LEGACY_LEADERBOARD_FILE)) {
        const parsedLb = JSON.parse(fs.readFileSync(LEGACY_LEADERBOARD_FILE, 'utf8')) as LeaderboardEntry[];
        const stmt = this.db.prepare(
          'INSERT OR REPLACE INTO leaderboard (id, profile_id, difficulty, campaign_id, score, payload, finished_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
        );
        for (const entry of parsedLb) {
          stmt.run(
            entry.id,
            entry.profileId ?? '',
            entry.difficulty ?? 'AVERAGE',
            entry.campaignId,
            entry.score,
            JSON.stringify(entry),
            entry.finishedAt
          );
        }
      }
    } catch {
      // Ignore corrupt/missing legacy files on fresh boot
    }
  }

  createGuest(nickname?: string): PlayerProfile {
    const id = `guest_${crypto.randomBytes(6).toString('hex')}`;
    const now = new Date().toISOString();
    const profile: PlayerProfile = {
      id,
      nickname: nickname?.trim() || `训练家-${id.slice(-4).toUpperCase()}`,
      customTitle: '',
      equippedTitleId: null,
      unlockedTitleIds: [],
      equippedFrameId: 'classic_mint',
      unlockedFrameIds: ['classic_mint', 'pokeball_ring'],
      equippedBadgeIds: [],
      unlockedBadgeIds: [],
      equippedLookId: null,
      unlockedLookIds: ['card_brendan', 'card_may'],
      defeatedTrainerSprites: [],
      cardPartnerUid: null,
      cardPartnerSpeciesId: null,
      cardPartnerShiny: false,
      equippedThemeId: 'wooden',
      unlockedThemeIds: ['wooden'],
      cardSuppliesRefunded: true,
      totalBattlesWon: 0,
      maxBadgesReached: 0,
      totalShinyCaught: 0,
      defeatedSelfMirror: false,
      clearedDifficulties: [],
      clearedCampaignIds: [],
      clearedFormats: [],
      clearedGenerations: [],
      victoryLapMilestoneClaimed: {},
      victoryLapBestStreakByDifficulty: {},
      isGuest: true,
      money: 1000,
      buildingSupplies: 0,
      hubBerries: 0,
      pendingBerryHarvest: 0,
      pendingBerryRounds: 0,
      pokeblocks: { highIv: 0, shiny: 0 },
      safariBalls: 3,
      safariBag: { safari: 3, great: 0, ultra: 0, master: 0, razz: 1 },
      safariWildPool: [],
      safariOverworld: { area: 'grass', roamingUids: [], alertByUid: {}, fledUids: [], berryCalmedUids: [] },
      pendingPreRunSupplies: [],
      townStyle: 'wooden',
      unlockedTownStyles: ['wooden'],
      preRunSupplySlotExpanded: false,
      daycareGrowthCharges: 0,
      daycareSlotUids: [],
      pendingBreederEgg: null,
      activeUniqueSignalIds: [],
      completedQuests: [],
      claimedQuests: [],
      safariSpeciesIds: [],
      shinySafariSpeciesIds: [],
      masteredSpeciesIds: [],
      hallOfFameCount: 0,
      unlockedCardIds: ['brendan', 'may'],
      equippedCardId: 'brendan',
      bestPartySpeciesIds: [],
      createdAt: now,
      updatedAt: now,
    };
    const saved = this.saveProfile(profile);
    this.getOrCreateToken(saved.id);
    return saved;
  }

  runInTransaction<T>(fn: SyncWork<T>): T {
    if (this.inTx) return runSync(fn);
    this.db.exec('BEGIN IMMEDIATE');
    this.inTx = true;
    try {
      const result = runSync(fn);
      this.db.exec('COMMIT');
      return result;
    } catch (err) {
      try {
        this.db.exec('ROLLBACK');
      } catch {
        // ignore rollback error
      }
      throw err;
    } finally {
      this.inTx = false;
    }
  }

  hasProfile(profileId: string): boolean {
    return Boolean(this.db.prepare('SELECT 1 FROM profiles WHERE id=?').get(profileId));
  }

  hasToken(profileId: string): boolean {
    const row = this.db.prepare('SELECT 1 AS ok FROM profile_tokens WHERE profile_id = ?').get(profileId);
    return Boolean(row);
  }

  getOrCreateToken(profileId: string): string {
    const row = this.db.prepare('SELECT token FROM profile_tokens WHERE profile_id = ?').get(profileId);
    if (row && typeof row.token === 'string') return row.token;
    const token = crypto.randomBytes(24).toString('hex');
    this.db.prepare('INSERT OR REPLACE INTO profile_tokens (profile_id, token) VALUES (?, ?)').run(profileId, token);
    return token;
  }

  verifyToken(profileId: string, provided?: string): boolean {
    if (!provided) return false;
    const row = this.db.prepare('SELECT token FROM profile_tokens WHERE profile_id = ?').get(profileId);
    if (!row || typeof row.token !== 'string') return false;
    const a = Buffer.from(row.token, 'utf8');
    const b = Buffer.from(provided, 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  getProfileIdByToken(provided?: string): string | null {
    if (!provided || provided.length < 16) return null;
    const row = this.db.prepare('SELECT profile_id FROM profile_tokens WHERE token = ?').get(provided);
    return row && typeof row.profile_id === 'string' ? row.profile_id : null;
  }

  checkpointWal(mode: 'PASSIVE' | 'TRUNCATE' = 'PASSIVE'): void {
    try {
      this.db.exec(`PRAGMA wal_checkpoint(${mode})`);
    } catch {
      // ignore on :memory: or read-only
    }
  }

  get(id: string): PlayerProfile | null {
    const row = this.db.prepare('SELECT payload FROM profiles WHERE id = ?').get(id);
    if (!row || typeof row.payload !== 'string') return null;
    const raw = JSON.parse(row.payload) as PlayerProfile;
    const normalized = normalizeProfile(raw);
    if (!raw.cardSuppliesRefunded) {
      this.db
        .prepare('UPDATE profiles SET payload = ?, updated_at = ? WHERE id = ?')
        .run(JSON.stringify(normalized), normalized.updatedAt, normalized.id);
    }
    // Existing saves can have a field but no area. Resolve that legacy
    // omission only on read, preserving its roster, caches and saved bytes.
    const field = normalized.safariOverworld;
    if (field && typeof field === 'object' && !Array.isArray(field) && !Object.hasOwn(field, 'area')) {
      field.area = 'grass';
    }
    return normalized;
  }

  saveProfile(profile: PlayerProfile): PlayerProfile {
    const normalized = normalizeProfile({
      ...profile,
      updatedAt: new Date().toISOString(),
    });
    this.db
      .prepare('INSERT OR REPLACE INTO profiles (id, payload, updated_at) VALUES (?, ?, ?)')
      .run(normalized.id, JSON.stringify(normalized), normalized.updatedAt);
    return normalized;
  }

  addMoney(id: string, delta: number): PlayerProfile | null {
    const profile = this.get(id);
    if (!profile) return null;
    profile.money = Math.max(0, profile.money + delta);
    return this.saveProfile(profile);
  }

  getActiveRun(profileId: string): RunState | null {
    const row = this.db.prepare('SELECT payload FROM runs WHERE profile_id = ?').get(profileId);
    if (!row || typeof row.payload !== 'string') return null;
    const run = JSON.parse(row.payload) as RunState;
    if ((run.difficulty as string) === 'HARD') {
      run.difficulty = 'AVERAGE';
    }
    if (run.victoryLap && (run.victoryLap.difficulty as string) === 'HARD') {
      run.victoryLap.difficulty = 'AVERAGE';
    }
    return run;
  }

  saveRun(run: RunState): RunState {
    run.updatedAt = new Date().toISOString();
    this.db
      .prepare('INSERT OR REPLACE INTO runs (profile_id, payload, updated_at) VALUES (?, ?, ?)')
      .run(run.profileId, JSON.stringify(run), run.updatedAt);
    return run;
  }

  clearRun(profileId: string) {
    this.db.prepare('DELETE FROM runs WHERE profile_id = ?').run(profileId);
  }

  addLeaderboardEntry(entry: Omit<LeaderboardEntry, 'id'>): LeaderboardEntry {
    const full: LeaderboardEntry = {
      ...entry,
      id: `lb_${crypto.randomBytes(5).toString('hex')}`,
    };
    this.db
      .prepare(
        'INSERT OR REPLACE INTO leaderboard (id, profile_id, difficulty, campaign_id, score, payload, finished_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
      )
      .run(
        full.id,
        full.profileId,
        full.difficulty ?? 'AVERAGE',
        full.campaignId,
        full.score,
        JSON.stringify(full),
        full.finishedAt
      );
    return full;
  }

  getLeaderboard(campaignId?: CampaignId, difficulty?: VictoryLapDifficulty): LeaderboardEntry[] {
    const where: string[] = [];
    const params: unknown[] = [];
    if (difficulty) {
      where.push('difficulty = ?');
      params.push(difficulty);
    } else {
      where.push(`difficulty IN ('AVERAGE', 'BRUTAL')`);
    }
    if (campaignId) {
      where.push('campaign_id = ?');
      params.push(campaignId);
    }
    const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
    const rows = this.db
      .prepare(`SELECT payload FROM leaderboard ${whereSql} ORDER BY score DESC, finished_at ASC LIMIT 30`)
      .all(...params);
    return rows
      .map((r) => (typeof r.payload === 'string' ? (JSON.parse(r.payload) as LeaderboardEntry) : null))
      .filter((x): x is LeaderboardEntry => Boolean(x));
  }

  getProfileLeaderboard(
    profileId: string,
    difficulty?: VictoryLapDifficulty,
    campaignId?: CampaignId,
    limit = 30
  ): LeaderboardEntry[] {
    const where: string[] = ['profile_id = ?'];
    const params: unknown[] = [profileId];
    if (difficulty) {
      where.push('difficulty = ?');
      params.push(difficulty);
    }
    if (campaignId) {
      where.push('campaign_id = ?');
      params.push(campaignId);
    }
    params.push(limit);
    const rows = this.db
      .prepare(
        `SELECT payload FROM leaderboard WHERE ${where.join(' AND ')} ORDER BY score DESC, finished_at DESC LIMIT ?`
      )
      .all(...params);
    return rows
      .map((r) => (typeof r.payload === 'string' ? (JSON.parse(r.payload) as LeaderboardEntry) : null))
      .filter((x): x is LeaderboardEntry => Boolean(x));
  }

  /**
   * Records a real player's Stage 12 Hall of Fame champion team snapshot.
   * Enforces:
   * - Single active slot per (profileId, difficulty): previous active snapshot moves to historical archive
   *   (available for "Former Self" mirror encounters).
   * - 60-slot dual-zone rolling active pool per difficulty:
   *   Top 20 Victory Lap Legends locked + up to 40 newest non-Top-20 clears (FIFO eviction of oldest).
   */
  recordHallOfFameChampion(
    input: Omit<HallOfFameChampion, 'id' | 'isActivePool'>,
    opts?: { activePoolCap?: number; legendLockCap?: number }
  ): HallOfFameChampion {
    return this.runInTransaction(() => {
      const id = `hof_${crypto.randomBytes(6).toString('hex')}`;
      const full: HallOfFameChampion = {
        ...input,
        id,
        isActivePool: true,
      };

      // Archive any previous active snapshot for the same (profileId, difficulty)
      const prevActiveRows = this.db
        .prepare('SELECT id, payload FROM hall_of_fame_champions WHERE profile_id = ? AND difficulty = ? AND is_active_pool = 1')
        .all(full.profileId, full.difficulty);
      const updateStmt = this.db.prepare(
        'UPDATE hall_of_fame_champions SET is_active_pool = 0, payload = ? WHERE id = ?'
      );
      for (const row of prevActiveRows) {
        if (typeof row.id !== 'string' || typeof row.payload !== 'string') continue;
        try {
          const parsed = JSON.parse(row.payload) as HallOfFameChampion;
          parsed.isActivePool = false;
          updateStmt.run(JSON.stringify(parsed), row.id);
        } catch {
          // ignore corrupt row
        }
      }

      // Insert new active champion snapshot
      this.db
        .prepare(
          `INSERT INTO hall_of_fame_champions
            (id, profile_id, difficulty, battle_format, score, best_streak, is_active_pool, cleared_at, payload)
           VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`
        )
        .run(
          full.id,
          full.profileId,
          full.difficulty,
          full.battleFormat,
          full.score,
          full.bestStreak,
          full.clearedAt,
          JSON.stringify(full)
        );

      // Keep archived history per (profileId, difficulty) bounded to 5 latest snapshots
      const archivedRows = this.db
        .prepare(
          `SELECT id FROM hall_of_fame_champions
           WHERE profile_id = ? AND difficulty = ? AND is_active_pool = 0
           ORDER BY cleared_at DESC`
        )
        .all(full.profileId, full.difficulty);
      if (archivedRows.length > 5) {
        const delStmt = this.db.prepare('DELETE FROM hall_of_fame_champions WHERE id = ?');
        for (const stale of archivedRows.slice(5)) {
          if (typeof stale.id === 'string') delStmt.run(stale.id);
        }
      }

      // Enforce 60-slot dual-zone rolling pool (Top 20 Legends locked + 40 newest FIFO)
      this.enforceActivePoolLimit(
        full.difficulty,
        opts?.activePoolCap ?? 60,
        opts?.legendLockCap ?? 20
      );

      return full;
    });
  }

  enforceActivePoolLimit(
    difficulty: VictoryLapDifficulty,
    activePoolCap = 60,
    legendLockCap = 20
  ): void {
    const topLegendRows = this.db
      .prepare(
        `SELECT profile_id FROM victory_lap_rankings
         WHERE difficulty = ?
         ORDER BY best_streak DESC, score DESC, achieved_at ASC
         LIMIT ?`
      )
      .all(difficulty, legendLockCap);
    const legendProfileIds = new Set(
      topLegendRows.map((r) => String(r.profile_id ?? '')).filter(Boolean)
    );

    const activeRows = this.db
      .prepare(
        `SELECT id, profile_id, payload FROM hall_of_fame_champions
         WHERE difficulty = ? AND is_active_pool = 1
         ORDER BY cleared_at DESC`
      )
      .all(difficulty);

    if (activeRows.length <= activePoolCap) return;

    const locked: Array<Record<string, unknown>> = [];
    const fresh: Array<Record<string, unknown>> = [];
    for (const row of activeRows) {
      const pid = String(row.profile_id ?? '');
      if (legendProfileIds.has(pid) && locked.length < legendLockCap) {
        locked.push(row);
      } else {
        fresh.push(row);
      }
    }

    const freshQuota = Math.max(0, activePoolCap - locked.length);
    const toEvict = fresh.slice(freshQuota);
    if (toEvict.length === 0) return;

    const evictStmt = this.db.prepare(
      'UPDATE hall_of_fame_champions SET is_active_pool = 0, payload = ? WHERE id = ?'
    );
    for (const row of toEvict) {
      if (typeof row.id !== 'string' || typeof row.payload !== 'string') continue;
      try {
        const parsed = JSON.parse(row.payload) as HallOfFameChampion;
        parsed.isActivePool = false;
        evictStmt.run(JSON.stringify(parsed), row.id);
      } catch {
        // ignore corrupt row
      }
    }
  }

  recordVictoryLapResult(
    entry: Omit<VictoryLapRankEntry, 'id'>,
    opts?: { activePoolCap?: number; legendLockCap?: number }
  ): { rankEntry: VictoryLapRankEntry; isNewBest: boolean; previousBest: number } {
    return this.runInTransaction(() => {
      // Update best_streak on the specific champion snapshot if improved
      const champRow = this.db
        .prepare('SELECT payload FROM hall_of_fame_champions WHERE id = ?')
        .get(entry.championId);
      if (champRow && typeof champRow.payload === 'string') {
        try {
          const champ = JSON.parse(champRow.payload) as HallOfFameChampion;
          if (entry.bestStreak > (champ.bestStreak ?? 0)) {
            champ.bestStreak = entry.bestStreak;
            this.db
              .prepare('UPDATE hall_of_fame_champions SET best_streak = ?, payload = ? WHERE id = ?')
              .run(champ.bestStreak, JSON.stringify(champ), champ.id);
          }
        } catch {
          // ignore corrupt row
        }
      }

      const existingRow = this.db
        .prepare('SELECT id, best_streak, score, payload FROM victory_lap_rankings WHERE profile_id = ? AND difficulty = ?')
        .get(entry.profileId, entry.difficulty);

      const previousBest = existingRow ? Number(existingRow.best_streak ?? 0) : 0;
      const prevScore = existingRow ? Number(existingRow.score ?? 0) : 0;
      const isNewBest =
        !existingRow ||
        entry.bestStreak > previousBest ||
        (entry.bestStreak === previousBest && entry.score > prevScore);

      if (isNewBest) {
        const id = (existingRow && typeof existingRow.id === 'string')
          ? existingRow.id
          : `vlr_${crypto.randomBytes(6).toString('hex')}`;
        const full: VictoryLapRankEntry = { ...entry, id };
        this.db
          .prepare(
            `INSERT INTO victory_lap_rankings
              (id, profile_id, difficulty, best_streak, score, achieved_at, payload)
             VALUES (?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(profile_id, difficulty) DO UPDATE SET
               best_streak = excluded.best_streak,
               score = excluded.score,
               achieved_at = excluded.achieved_at,
               payload = excluded.payload`
          )
          .run(
            full.id,
            full.profileId,
            full.difficulty,
            full.bestStreak,
            full.score,
            full.achievedAt,
            JSON.stringify(full)
          );
        this.enforceActivePoolLimit(
          entry.difficulty,
          opts?.activePoolCap ?? 60,
          opts?.legendLockCap ?? 20
        );
        return { rankEntry: full, isNewBest: entry.bestStreak > previousBest, previousBest };
      }

      const kept =
        existingRow && typeof existingRow.payload === 'string'
          ? (JSON.parse(existingRow.payload) as VictoryLapRankEntry)
          : { ...entry, id: `vlr_${crypto.randomBytes(6).toString('hex')}` };
      return { rankEntry: kept, isNewBest: false, previousBest };
    });
  }

  getActiveHallOfFameChampions(difficulty?: VictoryLapDifficulty): HallOfFameChampion[] {
    const rows = difficulty
      ? this.db
          .prepare(
            `SELECT payload FROM hall_of_fame_champions
             WHERE difficulty = ? AND is_active_pool = 1
             ORDER BY cleared_at DESC`
          )
          .all(difficulty)
      : this.db
          .prepare(
            `SELECT payload FROM hall_of_fame_champions
             WHERE is_active_pool = 1
             ORDER BY cleared_at DESC`
          )
          .all();
    return rows
      .map((r) => (typeof r.payload === 'string' ? (JSON.parse(r.payload) as HallOfFameChampion) : null))
      .filter((x): x is HallOfFameChampion => Boolean(x));
  }

  getActiveHallOfFameSummaries(difficulty?: VictoryLapDifficulty, limit = 60): HallOfFameChampionSummary[] {
    return this.getActiveHallOfFameChampions(difficulty)
      .slice(0, limit)
      .map((c) => ({
        id: c.id,
        profileId: c.profileId,
        nickname: c.nickname,
        equippedCardId: c.equippedCardId,
        equippedLookId: c.equippedLookId ?? null,
        trainerSprite: c.trainerSprite,
        equippedTitleId: c.equippedTitleId ?? null,
        equippedFrameId: c.equippedFrameId ?? 'classic_mint',
        equippedBadgeIds: Array.isArray(c.equippedBadgeIds) ? c.equippedBadgeIds.slice(0, 3) : [],
        trainerRank: c.trainerRank,
        difficulty: c.difficulty,
        battleFormat: c.battleFormat,
        campaignId: c.campaignId,
        seed: c.seed,
        score: c.score,
        bestStreak: c.bestStreak,
        partySpeciesIds: c.partySpeciesIds,
        partyShinyFlags: c.partyShinyFlags,
        isActivePool: c.isActivePool,
        clearedAt: c.clearedAt,
      }));
  }

  getPlayerHistoricalChampions(profileId: string, excludeChampionId?: string): HallOfFameChampion[] {
    const rows = this.db
      .prepare(
        `SELECT payload FROM hall_of_fame_champions
         WHERE profile_id = ?
         ORDER BY cleared_at DESC LIMIT 20`
      )
      .all(profileId);
    const parsed = rows
      .map((r) => (typeof r.payload === 'string' ? (JSON.parse(r.payload) as HallOfFameChampion) : null))
      .filter((x): x is HallOfFameChampion => Boolean(x));
    return excludeChampionId ? parsed.filter((c) => c.id !== excludeChampionId) : parsed;
  }

  getHallOfFameChampionById(id: string): HallOfFameChampion | null {
    const row = this.db
      .prepare('SELECT payload FROM hall_of_fame_champions WHERE id = ?')
      .get(id);
    if (!row || typeof row.payload !== 'string') return null;
    return JSON.parse(row.payload) as HallOfFameChampion;
  }

  getVictoryLapLeaderboard(difficulty: VictoryLapDifficulty, limit = 50): VictoryLapRankEntry[] {
    const rows = this.db
      .prepare(
        `SELECT payload FROM victory_lap_rankings
         WHERE difficulty = ?
         ORDER BY best_streak DESC, score DESC, achieved_at ASC
         LIMIT ?`
      )
      .all(difficulty, limit);
    return rows
      .map((r) => (typeof r.payload === 'string' ? (JSON.parse(r.payload) as VictoryLapRankEntry) : null))
      .filter((x): x is VictoryLapRankEntry => Boolean(x));
  }

  /**
   * Synchronizes updated player nickname across Hall of Fame champions, Victory Lap rankings,
   * and adventure leaderboard rows while keeping each record's clear-time appearance snapshot frozen.
   */
  syncProfileIdentityToHallOfFame(profile: PlayerProfile): void {
    this.runInTransaction(() => {
      const hofRows = this.db
        .prepare('SELECT id, payload FROM hall_of_fame_champions WHERE profile_id = ?')
        .all(profile.id);
      const updHof = this.db.prepare('UPDATE hall_of_fame_champions SET payload = ? WHERE id = ?');
      for (const row of hofRows) {
        if (typeof row.id !== 'string' || typeof row.payload !== 'string') continue;
        try {
          const parsed = JSON.parse(row.payload) as HallOfFameChampion;
          parsed.nickname = profile.nickname;
          updHof.run(JSON.stringify(parsed), row.id);
        } catch {
          // ignore corrupt row
        }
      }

      const vlrRows = this.db
        .prepare('SELECT id, payload FROM victory_lap_rankings WHERE profile_id = ?')
        .all(profile.id);
      const updVlr = this.db.prepare('UPDATE victory_lap_rankings SET payload = ? WHERE id = ?');
      for (const row of vlrRows) {
        if (typeof row.id !== 'string' || typeof row.payload !== 'string') continue;
        try {
          const parsed = JSON.parse(row.payload) as VictoryLapRankEntry;
          parsed.nickname = profile.nickname;
          updVlr.run(JSON.stringify(parsed), row.id);
        } catch {
          // ignore corrupt row
        }
      }

      const lbRows = this.db
        .prepare('SELECT id, payload FROM leaderboard WHERE profile_id = ?')
        .all(profile.id);
      const updLb = this.db.prepare('UPDATE leaderboard SET payload = ? WHERE id = ?');
      for (const row of lbRows) {
        if (typeof row.id !== 'string' || typeof row.payload !== 'string') continue;
        try {
          const parsed = JSON.parse(row.payload) as LeaderboardEntry;
          if (parsed.profileId !== profile.id) continue;
          parsed.nickname = profile.nickname;
          updLb.run(JSON.stringify(parsed), row.id);
        } catch {
          // ignore corrupt row
        }
      }
    });
  }

  createTransferCode(
    profileId: string,
    ttlMs = TRANSFER_CODE_TTL_MS
  ): { code: string; expiresAt: string; ttlSeconds: number } {
    const now = Date.now();
    const expiresAtMs = now + ttlMs;
    const code = generateTransferCode();
    const codeHash = hashTransferCode(code);
    this.runInTransaction(() => {
      this.db.prepare('DELETE FROM transfer_codes WHERE expires_at <= ? OR profile_id = ?').run(now, profileId);
      this.db
        .prepare(
          'INSERT INTO transfer_codes (code_hash, profile_id, expires_at, created_at) VALUES (?, ?, ?, ?)'
        )
        .run(codeHash, profileId, expiresAtMs, now);
    });
    return {
      code,
      expiresAt: new Date(expiresAtMs).toISOString(),
      ttlSeconds: Math.max(1, Math.floor(ttlMs / 1000)),
    };
  }

  peekTransferCode(rawCode: string): { profileId: string; expiresAt: string } | null {
    const normalized = normalizeTransferCode(rawCode);
    if (!normalized) return null;
    const codeHash = hashTransferCode(normalized);
    const now = Date.now();
    const row = this.db
      .prepare('SELECT profile_id, expires_at FROM transfer_codes WHERE code_hash = ?')
      .get(codeHash);
    if (!row || typeof row.profile_id !== 'string' || typeof row.expires_at !== 'number') {
      return null;
    }
    if (row.expires_at <= now) {
      this.db.prepare('DELETE FROM transfer_codes WHERE code_hash = ?').run(codeHash);
      return null;
    }
    return {
      profileId: row.profile_id,
      expiresAt: new Date(row.expires_at).toISOString(),
    };
  }

  consumeTransferCode(rawCode: string): { profileId: string } | null {
    const normalized = normalizeTransferCode(rawCode);
    if (!normalized) return null;
    const codeHash = hashTransferCode(normalized);
    const now = Date.now();
    return this.runInTransaction(() => {
      const row = this.db
        .prepare('SELECT profile_id, expires_at FROM transfer_codes WHERE code_hash = ?')
        .get(codeHash);
      if (!row || typeof row.profile_id !== 'string' || typeof row.expires_at !== 'number') {
        return null;
      }
      this.db.prepare('DELETE FROM transfer_codes WHERE code_hash = ?').run(codeHash);
      if (row.expires_at <= now) {
        return null;
      }
      return { profileId: row.profile_id };
    });
  }

  saveRunAndProfile(run: RunState, profile: PlayerProfile): void {
    this.runInTransaction(() => {
      this.saveRun(run);
      this.saveProfile(profile);
    });
  }

  close() {
    this.checkpointWal('TRUNCATE');
    this.db.close();
  }
}
