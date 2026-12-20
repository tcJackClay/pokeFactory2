import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import type {
  CampaignId,
  HallOfFameChampion,
  HallOfFameChampionSummary,
  LeaderboardEntry,
  PlayerProfile,
  RunState,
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

export const TRANSFER_CODE_TTL_MS = 10 * 60 * 1000;
export const MAX_TRANSFER_PAYLOAD_BYTES = 512 * 1024;
const TRANSFER_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const TRANSFER_CODE_BODY_RE = /^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{8}$/;

export function generateTransferCode(): string {
  const bytes = crypto.randomBytes(8);
  let raw = '';
  for (let i = 0; i < 8; i++) {
    raw += TRANSFER_ALPHABET[bytes[i] % TRANSFER_ALPHABET.length];
  }
  return `ER-${raw.slice(0, 4)}-${raw.slice(4, 8)}`;
}

export function normalizeTransferCode(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  let cleaned = input.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (cleaned.startsWith('ER') && cleaned.length === 10) {
    cleaned = cleaned.slice(2);
  }
  if (!TRANSFER_CODE_BODY_RE.test(cleaned)) return null;
  return `ER-${cleaned.slice(0, 4)}-${cleaned.slice(4, 8)}`;
}

export function hashTransferCode(normalizedCode: string): string {
  return crypto.createHash('sha256').update(normalizedCode, 'utf8').digest('hex');
}

export interface TransferRelayPayload {
  profile: PlayerProfile;
  activeRun: RunState | null;
}

export type LegacyCloudPullOutcome =
  | { status: 'missing' }
  | { status: 'unauthorized' }
  | { status: 'ok'; profile: PlayerProfile; activeRun: RunState | null; authToken?: string };

/**
 * Ultra-slim SQLite store for cross-user features (leaderboard, Hall of Fame pool,
 * Victory Lap rankings, 10-min cross-device transfer relay) plus read-only pull
 * of legacy cloud profiles/runs so existing 364 players auto-migrate to IndexedDB
 * with zero data loss and zero @pkmn/* dependencies in Node.
 */
export class SlimCloudStore {
  private db: SqliteDatabase;
  private inTx = false;

  constructor(dbPath = DEFAULT_DB_FILE) {
    if (dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(dbPath), { recursive: true, mode: 0o700 });
    }
    this.db = new DatabaseSync(dbPath);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA synchronous = NORMAL;');
    this.db.exec('PRAGMA busy_timeout = 5000;');
    this.initSchema();
    this.migrateLegacyHardDifficultyRows();
  }

  private migrateLegacyHardDifficultyRows(): void {
    this.runInTransaction(() => {
      const lbRows = this.db.prepare(`SELECT id, payload FROM leaderboard WHERE difficulty = 'HARD'`).all();
      const updLb = this.db.prepare(`UPDATE leaderboard SET difficulty = 'AVERAGE', payload = ? WHERE id = ?`);
      for (const r of lbRows) {
        if (typeof r.id !== 'string' || typeof r.payload !== 'string') continue;
        try {
          const parsed = JSON.parse(r.payload) as Record<string, unknown>;
          parsed.difficulty = 'AVERAGE';
          updLb.run(JSON.stringify(parsed), r.id);
        } catch {
          // ignore
        }
      }

      const hofRows = this.db.prepare(`SELECT id, payload FROM hall_of_fame_champions WHERE difficulty = 'HARD'`).all();
      const updHof = this.db.prepare(`UPDATE hall_of_fame_champions SET difficulty = 'AVERAGE', payload = ? WHERE id = ?`);
      for (const r of hofRows) {
        if (typeof r.id !== 'string' || typeof r.payload !== 'string') continue;
        try {
          const parsed = JSON.parse(r.payload) as Record<string, unknown>;
          parsed.difficulty = 'AVERAGE';
          updHof.run(JSON.stringify(parsed), r.id);
        } catch {
          // ignore
        }
      }

      const vlHardRows = this.db
        .prepare(`SELECT id, profile_id, best_streak, score, achieved_at, payload FROM victory_lap_rankings WHERE difficulty = 'HARD'`)
        .all();
      for (const hr of vlHardRows) {
        if (typeof hr.id !== 'string' || typeof hr.profile_id !== 'string' || typeof hr.payload !== 'string') continue;
        const avgRow = this.db
          .prepare(`SELECT id, best_streak, score FROM victory_lap_rankings WHERE profile_id = ? AND difficulty = 'AVERAGE'`)
          .get(hr.profile_id);
        const hStreak = Number(hr.best_streak ?? 0);
        const hScore = Number(hr.score ?? 0);
        let parsed: Record<string, unknown>;
        try {
          parsed = JSON.parse(hr.payload) as Record<string, unknown>;
          parsed.difficulty = 'AVERAGE';
        } catch {
          continue;
        }
        if (avgRow && typeof avgRow.id === 'string') {
          const aStreak = Number(avgRow.best_streak ?? 0);
          const aScore = Number(avgRow.score ?? 0);
          if (hStreak > aStreak || (hStreak === aStreak && hScore > aScore)) {
            parsed.id = avgRow.id;
            this.db
              .prepare(`UPDATE victory_lap_rankings SET best_streak = ?, score = ?, achieved_at = ?, payload = ? WHERE id = ?`)
              .run(hStreak, hScore, hr.achieved_at, JSON.stringify(parsed), avgRow.id);
          }
          this.db.prepare(`DELETE FROM victory_lap_rankings WHERE id = ?`).run(hr.id);
        } else {
          this.db
            .prepare(`UPDATE victory_lap_rankings SET difficulty = 'AVERAGE', payload = ? WHERE id = ?`)
            .run(JSON.stringify(parsed), hr.id);
        }
      }
    });
  }

  private initSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS profiles (
        id TEXT PRIMARY KEY,
        payload TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS runs (
        profile_id TEXT PRIMARY KEY,
        payload TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS profile_tokens (
        profile_id TEXT PRIMARY KEY,
        token TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS leaderboard (
        id TEXT PRIMARY KEY,
        profile_id TEXT NOT NULL,
        difficulty TEXT NOT NULL DEFAULT 'AVERAGE',
        campaign_id TEXT NOT NULL,
        score INTEGER NOT NULL,
        payload TEXT NOT NULL,
        finished_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_leaderboard_rank
        ON leaderboard (difficulty, campaign_id, score DESC, finished_at ASC);
      CREATE INDEX IF NOT EXISTS idx_leaderboard_profile
        ON leaderboard (profile_id, difficulty, score DESC);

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
      CREATE INDEX IF NOT EXISTS idx_hof_pool
        ON hall_of_fame_champions (difficulty, is_active_pool, cleared_at DESC);
      CREATE INDEX IF NOT EXISTS idx_hof_profile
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
      CREATE INDEX IF NOT EXISTS idx_vl_rank
        ON victory_lap_rankings (difficulty, best_streak DESC, score DESC, achieved_at ASC);

      CREATE TABLE IF NOT EXISTS transfer_codes (
        code_hash TEXT PRIMARY KEY,
        profile_id TEXT NOT NULL,
        expires_at INTEGER NOT NULL,
        created_at INTEGER NOT NULL,
        payload_json TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_transfer_expires ON transfer_codes (expires_at);
    `);

    // Safe additive migration for existing production rogue.sqlite databases
    const cols = this.db.prepare('PRAGMA table_info(transfer_codes)').all();
    const hasPayloadCol = cols.some((c) => c.name === 'payload_json');
    if (!hasPayloadCol) {
      this.db.exec('ALTER TABLE transfer_codes ADD COLUMN payload_json TEXT');
    }
  }

  runInTransaction<T>(fn: () => T): T {
    if (this.inTx) return fn();
    this.db.exec('BEGIN IMMEDIATE');
    this.inTx = true;
    try {
      const res = fn();
      this.db.exec('COMMIT');
      return res;
    } catch (err) {
      try {
        this.db.exec('ROLLBACK');
      } catch {
        // ignore rollback failure
      }
      throw err;
    } finally {
      this.inTx = false;
    }
  }

  checkpointWal(mode: 'PASSIVE' | 'TRUNCATE' = 'PASSIVE'): void {
    try {
      this.db.exec(`PRAGMA wal_checkpoint(${mode})`);
    } catch {
      // ignore on :memory:
    }
  }

  // ==================== Legacy Cloud Save Read-Only Migration Pull ====================

  pullLegacyCloudSave(profileId: string, providedToken?: string): LegacyCloudPullOutcome {
    const profileRow = this.db.prepare('SELECT payload FROM profiles WHERE id = ?').get(profileId);
    if (!profileRow || typeof profileRow.payload !== 'string') {
      return { status: 'missing' };
    }

    const tokenRow = this.db
      .prepare('SELECT token FROM profile_tokens WHERE profile_id = ?')
      .get(profileId);

    let bootstrappedToken: string | undefined;
    if (tokenRow && typeof tokenRow.token === 'string') {
      if (!providedToken) return { status: 'unauthorized' };
      const a = Buffer.from(tokenRow.token, 'utf8');
      const b = Buffer.from(providedToken, 'utf8');
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        return { status: 'unauthorized' };
      }
    } else {
      bootstrappedToken = crypto.randomBytes(24).toString('hex');
      this.db
        .prepare('INSERT OR REPLACE INTO profile_tokens (profile_id, token) VALUES (?, ?)')
        .run(profileId, bootstrappedToken);
    }

    let profile: PlayerProfile;
    try {
      profile = JSON.parse(profileRow.payload) as PlayerProfile;
    } catch {
      return { status: 'missing' };
    }

    const runRow = this.db.prepare('SELECT payload FROM runs WHERE profile_id = ?').get(profileId);
    let activeRun: RunState | null = null;
    if (runRow && typeof runRow.payload === 'string') {
      try {
        activeRun = JSON.parse(runRow.payload) as RunState;
      } catch {
        activeRun = null;
      }
    }

    return {
      status: 'ok',
      profile,
      activeRun,
      ...(bootstrappedToken ? { authToken: bootstrappedToken } : {}),
    };
  }

  // ==================== Cross-User Leaderboard ====================

  addLeaderboardEntry(entry: Omit<LeaderboardEntry, 'id'> & { id?: string }): LeaderboardEntry {
    const id =
      typeof entry.id === 'string' && /^lb_[a-f0-9]{10,20}$/.test(entry.id)
        ? entry.id
        : `lb_${crypto.randomBytes(5).toString('hex')}`;
    const full: LeaderboardEntry = { ...entry, id };
    this.db
      .prepare(
        `INSERT OR REPLACE INTO leaderboard
          (id, profile_id, difficulty, campaign_id, score, payload, finished_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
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
    params.push(Math.max(1, Math.min(50, limit)));
    const rows = this.db
      .prepare(
        `SELECT payload FROM leaderboard WHERE ${where.join(' AND ')} ORDER BY score DESC, finished_at DESC LIMIT ?`
      )
      .all(...params);
    return rows
      .map((r) => (typeof r.payload === 'string' ? (JSON.parse(r.payload) as LeaderboardEntry) : null))
      .filter((x): x is LeaderboardEntry => Boolean(x));
  }

  // ==================== Hall of Fame & Victory Lap Pool ====================

  recordHallOfFameChampion(
    input: Omit<HallOfFameChampion, 'id' | 'isActivePool'> & { id?: string },
    opts?: { activePoolCap?: number; legendLockCap?: number }
  ): HallOfFameChampion {
    return this.runInTransaction(() => {
      const id =
        typeof input.id === 'string' && /^hof_[a-f0-9]{12,24}$/.test(input.id)
          ? input.id
          : `hof_${crypto.randomBytes(6).toString('hex')}`;
      const full: HallOfFameChampion = {
        ...input,
        id,
        isActivePool: true,
      };

      const prevActiveRows = this.db
        .prepare(
          'SELECT id, payload FROM hall_of_fame_champions WHERE profile_id = ? AND difficulty = ? AND is_active_pool = 1 AND id != ?'
        )
        .all(full.profileId, full.difficulty, full.id);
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

      this.db
        .prepare(
          `INSERT OR REPLACE INTO hall_of_fame_champions
            (id, profile_id, difficulty, battle_format, score, best_streak, is_active_pool, cleared_at, payload)
           VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`
        )
        .run(
          full.id,
          full.profileId,
          full.difficulty,
          full.battleFormat,
          full.score,
          full.bestStreak ?? 0,
          full.clearedAt,
          JSON.stringify(full)
        );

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
    entry: Omit<VictoryLapRankEntry, 'id'> & { id?: string },
    opts?: { activePoolCap?: number; legendLockCap?: number }
  ): { rankEntry: VictoryLapRankEntry; isNewBest: boolean; previousBest: number } {
    return this.runInTransaction(() => {
      if (entry.championId) {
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
        const id =
          existingRow && typeof existingRow.id === 'string'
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

  getVictoryLapLeaderboard(difficulty: VictoryLapDifficulty, limit = 50): VictoryLapRankEntry[] {
    const rows = this.db
      .prepare(
        `SELECT payload FROM victory_lap_rankings
         WHERE difficulty = ?
         ORDER BY best_streak DESC, score DESC, achieved_at ASC
         LIMIT ?`
      )
      .all(difficulty, Math.max(1, Math.min(50, limit)));
    return rows
      .map((r) => (typeof r.payload === 'string' ? (JSON.parse(r.payload) as VictoryLapRankEntry) : null))
      .filter((x): x is VictoryLapRankEntry => Boolean(x));
  }

  syncProfileNickname(profileId: string, nickname: string): void {
    this.runInTransaction(() => {
      const hofRows = this.db
        .prepare('SELECT id, payload FROM hall_of_fame_champions WHERE profile_id = ?')
        .all(profileId);
      const updHof = this.db.prepare('UPDATE hall_of_fame_champions SET payload = ? WHERE id = ?');
      for (const row of hofRows) {
        if (typeof row.id !== 'string' || typeof row.payload !== 'string') continue;
        try {
          const parsed = JSON.parse(row.payload) as HallOfFameChampion;
          parsed.nickname = nickname;
          updHof.run(JSON.stringify(parsed), row.id);
        } catch {
          // ignore
        }
      }

      const vlrRows = this.db
        .prepare('SELECT id, payload FROM victory_lap_rankings WHERE profile_id = ?')
        .all(profileId);
      const updVlr = this.db.prepare('UPDATE victory_lap_rankings SET payload = ? WHERE id = ?');
      for (const row of vlrRows) {
        if (typeof row.id !== 'string' || typeof row.payload !== 'string') continue;
        try {
          const parsed = JSON.parse(row.payload) as VictoryLapRankEntry;
          parsed.nickname = nickname;
          updVlr.run(JSON.stringify(parsed), row.id);
        } catch {
          // ignore
        }
      }

      const lbRows = this.db
        .prepare('SELECT id, payload FROM leaderboard WHERE profile_id = ?')
        .all(profileId);
      const updLb = this.db.prepare('UPDATE leaderboard SET payload = ? WHERE id = ?');
      for (const row of lbRows) {
        if (typeof row.id !== 'string' || typeof row.payload !== 'string') continue;
        try {
          const parsed = JSON.parse(row.payload) as LeaderboardEntry;
          parsed.nickname = nickname;
          updLb.run(JSON.stringify(parsed), row.id);
        } catch {
          // ignore
        }
      }
    });
  }

  // ==================== 10-Minute Cross-Device Transfer Relay ====================

  pruneExpiredTransferCodes(): void {
    this.db.prepare('DELETE FROM transfer_codes WHERE expires_at <= ?').run(Date.now());
  }

  createTransferRelay(
    payload: TransferRelayPayload,
    ttlMs = TRANSFER_CODE_TTL_MS
  ): { code: string; expiresAt: string; ttlSeconds: number } {
    const serialized = JSON.stringify(payload);
    if (Buffer.byteLength(serialized, 'utf8') > MAX_TRANSFER_PAYLOAD_BYTES) {
      throw new Error('存档体积超过中转限制（最大 512 KB），请使用 JSON 导出备份');
    }
    const now = Date.now();
    const expiresAtMs = now + ttlMs;
    const code = generateTransferCode();
    const codeHash = hashTransferCode(code);
    const profileId = payload.profile.id;
    this.runInTransaction(() => {
      this.db.prepare('DELETE FROM transfer_codes WHERE expires_at <= ? OR profile_id = ?').run(now, profileId);
      this.db
        .prepare(
          'INSERT INTO transfer_codes (code_hash, profile_id, expires_at, created_at, payload_json) VALUES (?, ?, ?, ?, ?)'
        )
        .run(codeHash, profileId, expiresAtMs, now, serialized);
    });
    return {
      code,
      expiresAt: new Date(expiresAtMs).toISOString(),
      ttlSeconds: Math.max(1, Math.floor(ttlMs / 1000)),
    };
  }

  private resolveTransferPayload(row: Record<string, unknown>): TransferRelayPayload | null {
    if (typeof row.payload_json === 'string' && row.payload_json.length > 0) {
      try {
        const parsed = JSON.parse(row.payload_json) as TransferRelayPayload;
        if (parsed?.profile && typeof parsed.profile.id === 'string') {
          return { profile: parsed.profile, activeRun: parsed.activeRun ?? null };
        }
      } catch {
        return null;
      }
    }
    // Backward compatibility for legacy transfer_codes rows referencing profiles/runs directly
    if (typeof row.profile_id === 'string') {
      const pRow = this.db.prepare('SELECT payload FROM profiles WHERE id = ?').get(row.profile_id);
      if (!pRow || typeof pRow.payload !== 'string') return null;
      try {
        const profile = JSON.parse(pRow.payload) as PlayerProfile;
        const rRow = this.db.prepare('SELECT payload FROM runs WHERE profile_id = ?').get(row.profile_id);
        const activeRun =
          rRow && typeof rRow.payload === 'string' ? (JSON.parse(rRow.payload) as RunState) : null;
        return { profile, activeRun };
      } catch {
        return null;
      }
    }
    return null;
  }

  peekTransferCode(rawCode: string): { payload: TransferRelayPayload; expiresAt: string } | null {
    const normalized = normalizeTransferCode(rawCode);
    if (!normalized) return null;
    const codeHash = hashTransferCode(normalized);
    const now = Date.now();
    const row = this.db
      .prepare('SELECT profile_id, expires_at, payload_json FROM transfer_codes WHERE code_hash = ?')
      .get(codeHash);
    if (!row || typeof row.expires_at !== 'number') return null;
    if (row.expires_at <= now) {
      this.db.prepare('DELETE FROM transfer_codes WHERE code_hash = ?').run(codeHash);
      return null;
    }
    const payload = this.resolveTransferPayload(row);
    if (!payload) return null;
    return {
      payload,
      expiresAt: new Date(row.expires_at).toISOString(),
    };
  }

  consumeTransferCode(rawCode: string): TransferRelayPayload | null {
    const normalized = normalizeTransferCode(rawCode);
    if (!normalized) return null;
    const codeHash = hashTransferCode(normalized);
    const now = Date.now();
    return this.runInTransaction(() => {
      const row = this.db
        .prepare('SELECT profile_id, expires_at, payload_json FROM transfer_codes WHERE code_hash = ?')
        .get(codeHash);
      if (!row || typeof row.expires_at !== 'number') return null;
      this.db.prepare('DELETE FROM transfer_codes WHERE code_hash = ?').run(codeHash);
      if (row.expires_at <= now) return null;
      return this.resolveTransferPayload(row);
    });
  }

  close(): void {
    this.checkpointWal('TRUNCATE');
    this.db.close();
  }
}
