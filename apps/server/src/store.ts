import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import type { CampaignId, HubUpgradeId, LeaderboardEntry, PlayerProfile, RunState, TownDistrictId, TownStyleId } from '@rogue/shared';

interface SqliteStatement {
  get(...params: unknown[]): Record<string, unknown> | undefined;
  all(...params: unknown[]): Array<Record<string, unknown>>;
  run(...params: unknown[]): unknown;
}

interface SqliteDatabase {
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

  return {
    ...p,
    buildingSupplies:
      (typeof p.buildingSupplies === 'number' && Number.isFinite(p.buildingSupplies)
        ? Math.max(0, p.buildingSupplies)
        : 0) + refundedSupplies,
    customTitle: p.customTitle ?? '丰缘新星',
    hubBerries: typeof p.hubBerries === 'number' && Number.isFinite(p.hubBerries) ? Math.max(0, p.hubBerries) : 0,
    pendingBerryHarvest:
      typeof p.pendingBerryHarvest === 'number' && Number.isFinite(p.pendingBerryHarvest)
        ? Math.max(0, p.pendingBerryHarvest)
        : 0,
    pendingBerryRounds:
      typeof p.pendingBerryRounds === 'number' && Number.isFinite(p.pendingBerryRounds)
        ? Math.max(0, Math.min(5, p.pendingBerryRounds))
        : 0,
    pokeblocks: {
      highIv: typeof p.pokeblocks?.highIv === 'number' ? Math.max(0, p.pokeblocks.highIv) : 0,
      shiny: typeof p.pokeblocks?.shiny === 'number' ? Math.max(0, p.pokeblocks.shiny) : 0,
    },
    safariBalls: legacySafariBalls,
    safariBag: {
      safari: typeof p.safariBag?.safari === 'number' ? Math.max(0, p.safariBag.safari) : legacySafariBalls,
      great: typeof p.safariBag?.great === 'number' ? Math.max(0, p.safariBag.great) : 0,
      ultra: typeof p.safariBag?.ultra === 'number' ? Math.max(0, p.safariBag.ultra) : 0,
      master: typeof p.safariBag?.master === 'number' ? Math.max(0, p.safariBag.master) : 0,
      razz: typeof p.safariBag?.razz === 'number' ? Math.max(0, p.safariBag.razz) : 1,
    },
    safariWildPool: Array.isArray(p.safariWildPool) ? p.safariWildPool : [],
    safariOverworld: p.safariOverworld ?? {
      area: 'grass',
      roamingUids: [],
      alertByUid: {},
      fledUids: [],
      berryCalmedUids: [],
    },
    pendingPreRunSupplies: Array.isArray(p.pendingPreRunSupplies) ? p.pendingPreRunSupplies : [],
    hubBag: p.hubBag ?? {
      balls: {},
      heals: {},
      heldItems: {},
      tms: [],
      evoItems: {},
      coinCases: { small: 0, large: 0 },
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
    preRunSupplySlotExpanded: Boolean(p.preRunSupplySlotExpanded),
    daycareGrowthCharges:
      typeof p.daycareGrowthCharges === 'number' && Number.isFinite(p.daycareGrowthCharges)
        ? Math.max(0, Math.min(5, p.daycareGrowthCharges))
        : 0,
    pendingBreederEgg: p.pendingBreederEgg ?? null,
    activeUniqueSignalIds: Array.isArray(p.activeUniqueSignalIds) ? p.activeUniqueSignalIds.slice(0, 2) : [],
    hasClaimedInitialStarter: Boolean(p.hasClaimedInitialStarter),
    completedQuests: Array.isArray(p.completedQuests) ? p.completedQuests : [],
    claimedQuests: Array.isArray(p.claimedQuests) ? p.claimedQuests : [],
    safariSpeciesIds: Array.isArray(p.safariSpeciesIds) ? p.safariSpeciesIds : [],
    safariMons: Array.isArray(p.safariMons) ? p.safariMons : [],
    shinySafariSpeciesIds: Array.isArray(p.shinySafariSpeciesIds) ? p.shinySafariSpeciesIds : [],
    masteredSpeciesIds: Array.isArray(p.masteredSpeciesIds) ? p.masteredSpeciesIds : [],
    hallOfFameCount: p.hallOfFameCount ?? 0,
    unlockedCardIds: p.unlockedCardIds?.length ? p.unlockedCardIds : ['brendan', 'may'],
    equippedCardId: p.equippedCardId || 'brendan',
    bestPartySpeciesIds: Array.isArray(p.bestPartySpeciesIds) ? p.bestPartySpeciesIds : [],
  };
}

export class ProfileStore {
  private db: SqliteDatabase;

  constructor(dbPath = DEFAULT_DB_FILE) {
    if (dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    }
    this.db = new DatabaseSync(dbPath);
    this.initSchema();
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
        campaign_id TEXT NOT NULL,
        score INTEGER NOT NULL,
        payload TEXT NOT NULL,
        finished_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_leaderboard_campaign_score
        ON leaderboard (campaign_id, score DESC);
    `);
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
          'INSERT OR REPLACE INTO leaderboard (id, campaign_id, score, payload, finished_at) VALUES (?, ?, ?, ?, ?)'
        );
        for (const entry of parsedLb) {
          stmt.run(entry.id, entry.campaignId, entry.score, JSON.stringify(entry), entry.finishedAt);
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
      customTitle: '丰缘新星',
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

  get(id: string): PlayerProfile | null {
    const row = this.db.prepare('SELECT payload FROM profiles WHERE id = ?').get(id);
    if (!row || typeof row.payload !== 'string') return null;
    return normalizeProfile(JSON.parse(row.payload) as PlayerProfile);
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
    return JSON.parse(row.payload) as RunState;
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
      .prepare('INSERT OR REPLACE INTO leaderboard (id, campaign_id, score, payload, finished_at) VALUES (?, ?, ?, ?, ?)')
      .run(full.id, full.campaignId, full.score, JSON.stringify(full), full.finishedAt);
    return full;
  }

  getLeaderboard(campaignId?: CampaignId): LeaderboardEntry[] {
    const rows = campaignId
      ? this.db
          .prepare('SELECT payload FROM leaderboard WHERE campaign_id = ? ORDER BY score DESC, finished_at ASC LIMIT 30')
          .all(campaignId)
      : this.db
          .prepare('SELECT payload FROM leaderboard ORDER BY score DESC, finished_at ASC LIMIT 30')
          .all();
    return rows
      .map((r) => (typeof r.payload === 'string' ? (JSON.parse(r.payload) as LeaderboardEntry) : null))
      .filter((x): x is LeaderboardEntry => Boolean(x));
  }

  saveRunAndProfile(run: RunState, profile: PlayerProfile): void {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      this.saveRun(run);
      this.saveProfile(profile);
      this.db.exec('COMMIT');
    } catch (err) {
      try {
        this.db.exec('ROLLBACK');
      } catch {
        // ignore rollback error
      }
      throw err;
    }
  }

  close() {
    try {
      this.db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
    } catch {
      // ignore checkpoint error on :memory:
    }
    this.db.close();
  }
}
