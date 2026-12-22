import { pathToFileURL } from 'node:url';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import { ACHIEVEMENTS_CATALOG, CAMPAIGNS_CATALOG } from '@rogue/core';
import {
  ACTION_PROTOCOL,
  validParty,
  type AiBattleTelemetry,
  type ApiHealthResponse,
  type BattleFormat,
  type BattleGimmickId,
  type CampaignId,
  type HallOfFameChampion,
  type LeaderboardEntry,
  type PlayerProfile,
  type RogueMonInstance,
  type RunState,
  type VictoryLapDifficulty,
  type VictoryLapRankEntry,
} from '@rogue/shared';
import {
  flushAiTelemetryNow,
  getActiveAiRemoteConfig,
  getAiTelemetrySummary,
  recordAiBattleTelemetry,
} from './aiConfigStore.js';
import {
  MAX_TRANSFER_PAYLOAD_BYTES,
  SlimCloudStore,
  maskPublicProfileId,
} from './slimStore.js';

const PORT = Number(process.env.PORT || 3001);
const HOST = process.env.HOST || '0.0.0.0';

const VALID_CAMPAIGNS = new Set<string>(CAMPAIGNS_CATALOG.map((c) => c.id));
const VALID_VL_DIFFS = new Set<VictoryLapDifficulty>(['EASY', 'AVERAGE', 'BRUTAL']);
const RANKED_DIFFS = new Set<VictoryLapDifficulty>(['AVERAGE', 'BRUTAL']);
const VALID_GIMMICKS = new Set<BattleGimmickId>(['mega', 'zmove', 'dynamax', 'tera']);
const PROFILE_ID_RE = /^guest_[a-f0-9]{12}$/;
const MAX_SCORE_CAP = 250_000;
const MAX_HOF_PAYLOAD_BYTES = 48 * 1024;

const ALLOWED_CORS_ORIGINS = new Set([
  'https://pokefactory.online',
  'http://localhost:15173',
  'http://127.0.0.1:15173',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
]);

function cleanShortText(raw: unknown, maxLen: number, fallback = ''): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, maxLen);
  return cleaned || fallback;
}

function cleanSpeciesList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((s): s is string => typeof s === 'string' && /^[a-z0-9-]{1,40}$/i.test(s))
    .slice(0, 6);
}

function cleanBoolList(raw: unknown, len: number): boolean[] {
  if (!Array.isArray(raw)) return Array(len).fill(false);
  return Array.from({ length: len }, (_, i) => Boolean(raw[i]));
}

function clampInt(raw: unknown, min: number, max: number, fallback: number): number {
  const n = typeof raw === 'number' && Number.isFinite(raw) ? Math.floor(raw) : fallback;
  return Math.max(min, Math.min(max, n));
}

/** Simple in-memory fixed-window rate limiter to protect slim cloud write endpoints. */
class WindowRateLimiter {
  private buckets = new Map<string, { count: number; resetAt: number }>();

  allow(key: string, maxPerWindow: number, windowMs: number): boolean {
    const now = Date.now();
    if (this.buckets.size > 4000) {
      for (const [k, v] of this.buckets) {
        if (v.resetAt <= now) this.buckets.delete(k);
      }
    }
    const existing = this.buckets.get(key);
    if (!existing || existing.resetAt <= now) {
      this.buckets.set(key, { count: 1, resetAt: now + windowMs });
      return true;
    }
    if (existing.count >= maxPerWindow) return false;
    existing.count += 1;
    return true;
  }
}

export async function createSlimCloudServer(store: SlimCloudStore, quiet = false) {
  const app = Fastify({
    trustProxy: true,
    logger: quiet ? false : { level: process.env.NODE_ENV === 'production' ? 'warn' : 'info' },
    bodyLimit: 600 * 1024,
  });

  const limiter = new WindowRateLimiter();

  const readViewerProfileId = (req: { query?: unknown; headers: Record<string, unknown> }): string | undefined => {
    const q = req.query as Record<string, unknown> | undefined;
    const raw =
      typeof q?.viewerId === 'string'
        ? q.viewerId
        : typeof req.headers['x-profile-id'] === 'string'
          ? req.headers['x-profile-id']
          : '';
    const cleaned = cleanShortText(raw, 32);
    return PROFILE_ID_RE.test(cleaned) ? cleaned : undefined;
  };

  const readHeaderToken = (headers: Record<string, unknown>): string | undefined =>
    typeof headers['x-profile-token'] === 'string' ? headers['x-profile-token'] : undefined;

  const verifyWriteToken = (
    profileId: string,
    headers: Record<string, unknown>,
    reply: { code: (status: number) => { send: (body: unknown) => unknown } }
  ): boolean => {
    const check = store.verifyOrBindProfileToken(profileId, readHeaderToken(headers));
    if (!check.ok) {
      reply.code(401).send({ error: '身份凭证校验失败，请刷新页面或重新同步存档' });
      return false;
    }
    return true;
  };

  await app.register(cors, {
    exposedHeaders: ['X-Action-Id', 'X-Action-Revision', 'ETag'],
    origin: (origin, cb) => {
      if (!origin || process.env.NODE_ENV !== 'production' || ALLOWED_CORS_ORIGINS.has(origin)) {
        cb(null, true);
      } else {
        cb(null, false);
      }
    },
  });

  // 1. Health check (ops + systemd)
  app.get('/api/health', async (): Promise<ApiHealthResponse & { mode: 'slim-cloud' }> => ({
    status: 'ok',
    mode: 'slim-cloud',
    version: '2.0.0',
    actionProtocol: ACTION_PROTOCOL,
    timestamp: new Date().toISOString(),
    stats: {
      quests: ACHIEVEMENTS_CATALOG.length,
      trainers: 0,
      pokedexVariants: 0,
    },
  }));

  // 2. AI Hot Config & Bounded Telemetry
  app.get('/api/ai-config', async (req, reply) => {
    const { config, etag } = getActiveAiRemoteConfig();
    reply.header('ETag', etag);
    reply.header('Cache-Control', 'public, max-age=300, must-revalidate');
    if (req.headers['if-none-match'] === etag) {
      return reply.code(304).send();
    }
    return config;
  });

  app.get<{ Querystring: { version?: string } }>('/api/ai-telemetry', async (req) => ({
    items: getAiTelemetrySummary(req.query.version),
  }));

  app.post<{ Body: { telemetry?: AiBattleTelemetry } }>('/api/ai-telemetry', async (req, reply) => {
    if (!limiter.allow(`tel:${req.ip}`, 60, 60_000)) {
      return reply.code(429).send({ error: '遥测上报过于频繁' });
    }
    const telemetry = req.body?.telemetry;
    if (!telemetry || typeof telemetry !== 'object') {
      return reply.code(400).send({ error: '缺少遥测数据' });
    }
    recordAiBattleTelemetry(telemetry, { enforceActiveVersion: true });
    return { ok: true };
  });

  // 3. Global Leaderboard
  app.get<{ Querystring: { campaignId?: CampaignId; difficulty?: VictoryLapDifficulty; battleFormat?: BattleFormat; viewerId?: string } }>(
    '/api/leaderboard',
    async (req) => {
      const diff =
        req.query.difficulty && RANKED_DIFFS.has(req.query.difficulty)
          ? req.query.difficulty
          : undefined;
      const fmt: BattleFormat | undefined =
        req.query.battleFormat === 'SINGLES' || req.query.battleFormat === 'DOUBLES'
          ? req.query.battleFormat
          : undefined;
      const viewerId = readViewerProfileId(req);
      const items = store.getLeaderboard(req.query.campaignId, diff, fmt).map((entry) => {
        const isSelf = Boolean(viewerId && entry.profileId === viewerId);
        return {
          ...entry,
          profileId: maskPublicProfileId(entry.profileId, viewerId),
          seed: isSelf ? entry.seed : '',
        };
      });
      return { items };
    }
  );

  app.get<{
    Params: { id: string };
    Querystring: { campaignId?: CampaignId; difficulty?: VictoryLapDifficulty; battleFormat?: BattleFormat; limit?: string };
  }>('/api/profile/:id/leaderboard', async (req, reply) => {
    const profileId = cleanShortText(req.params.id, 32);
    if (!PROFILE_ID_RE.test(profileId)) {
      return reply.code(400).send({ error: '无效的训练家档案标识' });
    }
    const diff =
      req.query.difficulty && VALID_VL_DIFFS.has(req.query.difficulty)
        ? req.query.difficulty
        : undefined;
    const fmt: BattleFormat | undefined =
      req.query.battleFormat === 'SINGLES' || req.query.battleFormat === 'DOUBLES'
        ? req.query.battleFormat
        : undefined;
    const limit = clampInt(Number(req.query.limit || 30), 1, 50, 30);
    const isOwner = store.hasMatchingProfileToken(profileId, readHeaderToken(req.headers));
    const items = store.getProfileLeaderboard(profileId, diff, req.query.campaignId, limit, fmt).map((entry) => ({
      ...entry,
      profileId: maskPublicProfileId(entry.profileId, isOwner ? profileId : undefined),
      seed: isOwner ? entry.seed : '',
    }));
    return { items };
  });

  app.post<{ Body: { entry?: Partial<LeaderboardEntry> } }>('/api/leaderboard/submit', async (req, reply) => {
    const raw = req.body?.entry;
    if (!raw || typeof raw !== 'object') {
      return reply.code(400).send({ error: '无效的排行榜数据' });
    }
    const profileId = cleanShortText(raw.profileId, 32);
    if (!PROFILE_ID_RE.test(profileId)) {
      return reply.code(400).send({ error: '无效的训练家档案标识' });
    }
    if (!limiter.allow(`lb:${profileId}`, 15, 60_000) || !limiter.allow(`lb_ip:${req.ip}`, 45, 60_000)) {
      return reply.code(429).send({ error: '榜单提交过于频繁' });
    }
    if (!verifyWriteToken(profileId, req.headers, reply)) return;
    const difficulty = raw.difficulty;
    if (!difficulty || !RANKED_DIFFS.has(difficulty)) {
      return reply.code(400).send({ error: '仅排位难度支持提交全服榜' });
    }
    const campaignId = (VALID_CAMPAIGNS.has(String(raw.campaignId)) ? raw.campaignId : 'standard') as CampaignId;
    const partySpeciesIds = cleanSpeciesList(raw.partySpeciesIds);
    if (partySpeciesIds.length === 0) {
      return reply.code(400).send({ error: '队伍数据不能为空' });
    }
    const saved = store.addLeaderboardEntry({
      id: typeof raw.id === 'string' ? raw.id : undefined,
      profileId,
      nickname: cleanShortText(raw.nickname, 16, `训练家-${profileId.slice(-4).toUpperCase()}`),
      equippedCardId: cleanShortText(raw.equippedCardId, 32, 'brendan'),
      equippedLookId: typeof raw.equippedLookId === 'string' ? cleanShortText(raw.equippedLookId, 48) : null,
      trainerSprite: cleanShortText(raw.trainerSprite, 48, 'brendan'),
      equippedTitleId: typeof raw.equippedTitleId === 'string' ? cleanShortText(raw.equippedTitleId, 48) : null,
      equippedFrameId: cleanShortText(raw.equippedFrameId, 48, 'classic_mint'),
      equippedBadgeIds: Array.isArray(raw.equippedBadgeIds)
        ? raw.equippedBadgeIds.filter((b): b is string => typeof b === 'string' && b.length <= 48).slice(0, 3)
        : [],
      trainerRank: clampInt(raw.trainerRank, 1, 99, 1),
      campaignId,
      difficulty,
      battleFormat: raw.battleFormat === 'DOUBLES' ? 'DOUBLES' : 'SINGLES',
      seed: cleanShortText(raw.seed, 32, 'ROGUE'),
      victory: Boolean(raw.victory),
      badges: clampInt(raw.badges, 0, 14, 0),
      battlesWon: clampInt(raw.battlesWon, 0, 500, 0),
      monsCaught: clampInt(raw.monsCaught, 0, 500, 0),
      score: clampInt(raw.score, 0, MAX_SCORE_CAP, 0),
      partySpeciesIds,
      partyShinyFlags: cleanBoolList(raw.partyShinyFlags, partySpeciesIds.length),
      finishedAt:
        typeof raw.finishedAt === 'string' && Number.isFinite(Date.parse(raw.finishedAt))
          ? raw.finishedAt
          : new Date().toISOString(),
    });
    return { ok: true, entry: saved };
  });

  app.post<{ Body: { profileId?: string; nickname?: string } }>(
    '/api/leaderboard/sync-nickname',
    async (req, reply) => {
      const profileId = cleanShortText(req.body?.profileId, 32);
      const nickname = cleanShortText(req.body?.nickname, 16);
      if (!PROFILE_ID_RE.test(profileId) || !nickname) {
        return reply.code(400).send({ error: '无效的昵称同步参数' });
      }
      if (!limiter.allow(`nick:${profileId}`, 10, 60_000) || !limiter.allow(`nick_ip:${req.ip}`, 30, 60_000)) {
        return reply.code(429).send({ error: '操作过于频繁' });
      }
      if (!verifyWriteToken(profileId, req.headers, reply)) return;
      store.syncProfileNickname(profileId, nickname);
      return { ok: true };
    }
  );

  // 5. Hall of Fame & Victory Lap Pool / Leaderboard
  app.get<{ Querystring: { difficulty?: VictoryLapDifficulty; battleFormat?: BattleFormat; limit?: string; viewerId?: string } }>(
    '/api/hall-of-fame',
    async (req) => {
      const diff =
        req.query.difficulty && VALID_VL_DIFFS.has(req.query.difficulty)
          ? req.query.difficulty
          : undefined;
      const fmt: BattleFormat | undefined =
        req.query.battleFormat === 'SINGLES' || req.query.battleFormat === 'DOUBLES'
          ? req.query.battleFormat
          : undefined;
      const limit = clampInt(Number(req.query.limit || 60), 1, 60, 60);
      const viewerId = readViewerProfileId(req);
      const items = store.getActiveHallOfFameSummaries(diff, limit, fmt).map((champ) => {
        const isSelf = Boolean(viewerId && champ.profileId === viewerId);
        return {
          ...champ,
          profileId: maskPublicProfileId(champ.profileId, viewerId),
          seed: isSelf ? champ.seed : '',
        };
      });
      return { difficulty: diff ?? 'ALL', total: items.length, items };
    }
  );

  app.get<{ Querystring: { difficulty?: VictoryLapDifficulty; viewerId?: string } }>(
    '/api/victory-lap/pool',
    async (req) => {
      const diff =
        req.query.difficulty && VALID_VL_DIFFS.has(req.query.difficulty)
          ? req.query.difficulty
          : undefined;
      const viewerId = readViewerProfileId(req);
      const items = store.getActiveHallOfFameChampions(diff).map((champ) => {
        const isSelf = Boolean(viewerId && champ.profileId === viewerId);
        return {
          ...champ,
          profileId: maskPublicProfileId(champ.profileId, viewerId),
          seed: isSelf ? champ.seed : '',
        };
      });
      return { difficulty: diff ?? 'ALL', total: items.length, items };
    }
  );

  app.post<{ Body: { champion?: Partial<HallOfFameChampion> } }>(
    '/api/hall-of-fame/submit',
    async (req, reply) => {
      const raw = req.body?.champion;
      if (!raw || typeof raw !== 'object') {
        return reply.code(400).send({ error: '无效的名人堂冠军数据' });
      }
      const profileId = cleanShortText(raw.profileId, 32);
      if (!PROFILE_ID_RE.test(profileId)) {
        return reply.code(400).send({ error: '无效的训练家档案标识' });
      }
      if (!limiter.allow(`hof:${profileId}`, 10, 60_000) || !limiter.allow(`hof_ip:${req.ip}`, 30, 60_000)) {
        return reply.code(429).send({ error: '名人堂上报过于频繁' });
      }
      if (!verifyWriteToken(profileId, req.headers, reply)) return;
      const difficulty = raw.difficulty;
      if (!difficulty || !VALID_VL_DIFFS.has(difficulty)) {
        return reply.code(400).send({ error: '无效的难度标识' });
      }
      if (!Array.isArray(raw.party) || raw.party.length === 0 || raw.party.length > 6) {
        return reply.code(400).send({ error: '冠军阵容数量不合法' });
      }
      const typedParty = raw.party.slice(0, 6) as RogueMonInstance[];
      if (
        !validParty(typedParty) ||
        typedParty.some(
          (m) =>
            m.level > 100 ||
            m.maxHp > 9999 ||
            m.moves.length > 4 ||
            m.speciesId.length > 48 ||
            m.name.length > 48
        )
      ) {
        return reply.code(400).send({ error: '冠军阵容数据格式无效' });
      }
      const serializedSize = Buffer.byteLength(JSON.stringify(raw), 'utf8');
      if (serializedSize > MAX_HOF_PAYLOAD_BYTES) {
        return reply.code(413).send({ error: '名人堂冠军数据体积超限' });
      }
      const partySpeciesIds = cleanSpeciesList(raw.partySpeciesIds);
      const safeGimmicks = Array.isArray(raw.enabledGimmicks)
        ? Array.from(
            new Set(
              raw.enabledGimmicks.filter(
                (g): g is BattleGimmickId => typeof g === 'string' && VALID_GIMMICKS.has(g as BattleGimmickId)
              )
            )
          ).slice(0, 4)
        : [];
      const saved = store.recordHallOfFameChampion({
        id: typeof raw.id === 'string' ? raw.id : undefined,
        profileId,
        nickname: cleanShortText(raw.nickname, 16, `训练家-${profileId.slice(-4).toUpperCase()}`),
        equippedCardId: cleanShortText(raw.equippedCardId, 32, 'brendan'),
        equippedLookId: typeof raw.equippedLookId === 'string' ? cleanShortText(raw.equippedLookId, 48) : null,
        trainerSprite: cleanShortText(raw.trainerSprite, 48, 'brendan'),
        equippedTitleId: typeof raw.equippedTitleId === 'string' ? cleanShortText(raw.equippedTitleId, 48) : null,
        equippedFrameId: cleanShortText(raw.equippedFrameId, 48, 'classic_mint'),
        equippedBadgeIds: Array.isArray(raw.equippedBadgeIds)
          ? raw.equippedBadgeIds.filter((b): b is string => typeof b === 'string' && b.length <= 48).slice(0, 3)
          : [],
        trainerRank: clampInt(raw.trainerRank, 1, 99, 1),
        difficulty,
        battleFormat: raw.battleFormat === 'DOUBLES' ? 'DOUBLES' : 'SINGLES',
        campaignId: (VALID_CAMPAIGNS.has(String(raw.campaignId)) ? raw.campaignId : 'standard') as CampaignId,
        seed: cleanShortText(raw.seed, 32, 'ROGUE'),
        score: clampInt(raw.score, 0, MAX_SCORE_CAP, 0),
        bestStreak: clampInt(raw.bestStreak, 0, 500, 0),
        party: typedParty,
        partySpeciesIds:
          partySpeciesIds.length > 0
            ? partySpeciesIds
            : typedParty.map((m) => cleanShortText(m?.speciesId, 40, 'pikachu')),
        partyShinyFlags: cleanBoolList(raw.partyShinyFlags, typedParty.length),
        enabledGimmicks: safeGimmicks,
        clearedAt:
          typeof raw.clearedAt === 'string' && Number.isFinite(Date.parse(raw.clearedAt))
            ? raw.clearedAt
            : new Date().toISOString(),
      });
      return { ok: true, champion: saved };
    }
  );

  app.get<{ Querystring: { difficulty?: VictoryLapDifficulty; battleFormat?: BattleFormat; limit?: string; viewerId?: string } }>(
    '/api/victory-lap/leaderboard',
    async (req) => {
      const difficulty: VictoryLapDifficulty =
        req.query.difficulty && VALID_VL_DIFFS.has(req.query.difficulty)
          ? req.query.difficulty
          : 'AVERAGE';
      const fmt: BattleFormat | undefined =
        req.query.battleFormat === 'SINGLES' || req.query.battleFormat === 'DOUBLES'
          ? req.query.battleFormat
          : undefined;
      const limit = clampInt(Number(req.query.limit || 50), 1, 50, 50);
      const viewerId = readViewerProfileId(req);
      const items = store.getVictoryLapLeaderboard(difficulty, limit, fmt).map((entry) => {
        const isSelf = Boolean(viewerId && entry.profileId === viewerId);
        return {
          ...entry,
          profileId: maskPublicProfileId(entry.profileId, viewerId),
          seed: isSelf ? entry.seed : '',
        };
      });
      return { difficulty, total: items.length, items };
    }
  );

  app.post<{ Body: { entry?: Partial<VictoryLapRankEntry> } }>(
    '/api/victory-lap/leaderboard/submit',
    async (req, reply) => {
      const raw = req.body?.entry;
      if (!raw || typeof raw !== 'object') {
        return reply.code(400).send({ error: '无效的冠军连胜数据' });
      }
      const profileId = cleanShortText(raw.profileId, 32);
      if (!PROFILE_ID_RE.test(profileId)) {
        return reply.code(400).send({ error: '无效的训练家档案标识' });
      }
      if (!limiter.allow(`vlr:${profileId}`, 15, 60_000) || !limiter.allow(`vlr_ip:${req.ip}`, 45, 60_000)) {
        return reply.code(429).send({ error: '上报过于频繁' });
      }
      if (!verifyWriteToken(profileId, req.headers, reply)) return;
      const difficulty = raw.difficulty;
      if (!difficulty || !VALID_VL_DIFFS.has(difficulty)) {
        return reply.code(400).send({ error: '无效的难度标识' });
      }
      const partySpeciesIds = cleanSpeciesList(raw.partySpeciesIds);
      if (partySpeciesIds.length === 0) {
        return reply.code(400).send({ error: '队伍数据不能为空' });
      }
      const result = store.recordVictoryLapResult({
        profileId,
        championId: cleanShortText(raw.championId, 40),
        nickname: cleanShortText(raw.nickname, 16, `训练家-${profileId.slice(-4).toUpperCase()}`),
        equippedCardId: cleanShortText(raw.equippedCardId, 32, 'brendan'),
        equippedLookId: typeof raw.equippedLookId === 'string' ? cleanShortText(raw.equippedLookId, 48) : null,
        trainerSprite: cleanShortText(raw.trainerSprite, 48, 'brendan'),
        equippedTitleId: typeof raw.equippedTitleId === 'string' ? cleanShortText(raw.equippedTitleId, 48) : null,
        equippedFrameId: cleanShortText(raw.equippedFrameId, 48, 'classic_mint'),
        equippedBadgeIds: Array.isArray(raw.equippedBadgeIds)
          ? raw.equippedBadgeIds.filter((b): b is string => typeof b === 'string' && b.length <= 48).slice(0, 3)
          : [],
        trainerRank: clampInt(raw.trainerRank, 1, 99, 1),
        difficulty,
        battleFormat: raw.battleFormat === 'DOUBLES' ? 'DOUBLES' : 'SINGLES',
        campaignId: (VALID_CAMPAIGNS.has(String(raw.campaignId)) ? raw.campaignId : 'standard') as CampaignId,
        seed: cleanShortText(raw.seed, 32, 'ROGUE'),
        bestStreak: clampInt(raw.bestStreak, 1, 500, 1),
        score: clampInt(raw.score, 0, MAX_SCORE_CAP, 0),
        partySpeciesIds,
        partyShinyFlags: cleanBoolList(raw.partyShinyFlags, partySpeciesIds.length),
        achievedAt:
          typeof raw.achievedAt === 'string' && Number.isFinite(Date.parse(raw.achievedAt))
            ? raw.achievedAt
            : new Date().toISOString(),
      });
      return { ok: true, ...result };
    }
  );

  // 6. 10-Minute Cross-Device Transfer Relay (Stateless Blob)
  app.post<{ Body: { profile?: PlayerProfile; activeRun?: RunState | null; authToken?: string } }>(
    '/api/transfer/create',
    async (req, reply) => {
      if (!limiter.allow(`tr:${req.ip}`, 10, 60_000)) {
        return reply.code(429).send({ error: '引继码生成过于频繁，请稍后再试' });
      }
      const profile = req.body?.profile;
      if (!profile || typeof profile !== 'object' || !PROFILE_ID_RE.test(String(profile.id ?? ''))) {
        return reply.code(400).send({ error: '无效的存档数据' });
      }
      if (!verifyWriteToken(profile.id, req.headers, reply)) return;
      const activeRun =
        req.body?.activeRun && typeof req.body.activeRun === 'object' ? req.body.activeRun : null;
      const rawRelayToken =
        typeof req.body?.authToken === 'string' ? req.body.authToken.trim() : readHeaderToken(req.headers)?.trim();
      const authToken =
        rawRelayToken && rawRelayToken.length >= 16 && rawRelayToken.length <= 128 ? rawRelayToken : undefined;
      const relayBlob = { profile, activeRun, ...(authToken ? { authToken } : {}) };
      const bytes = Buffer.byteLength(JSON.stringify(relayBlob), 'utf8');
      if (bytes > MAX_TRANSFER_PAYLOAD_BYTES) {
        return reply.code(413).send({ error: '存档体积超过中转限制（最大 512 KB），请使用 JSON 导出备份' });
      }
      const issued = store.createTransferRelay(relayBlob);
      return { ok: true, ...issued };
    }
  );

  app.post<{ Body: { code?: string } }>('/api/profile/transfer-preview', async (req, reply) => {
    if (!limiter.allow(`tr_prev:${req.ip}`, 30, 60_000)) {
      return reply.code(429).send({ error: '查询过于频繁，请稍后再试' });
    }
    const rawCode = typeof req.body?.code === 'string' ? req.body.code : '';
    const hit = store.peekTransferCode(rawCode);
    if (!hit) {
      return reply.code(404).send({ error: '引继码无效、已使用或已过期（有效期 10 分钟）' });
    }
    const { profile, activeRun } = hit.payload;
    return {
      ok: true,
      preview: {
        profileId: profile.id,
        nickname: profile.nickname,
        hallOfFameCount: profile.hallOfFameCount ?? 0,
        money: profile.money ?? 0,
        buildingSupplies: profile.buildingSupplies ?? 0,
        speciesCount: (profile.safariSpeciesIds ?? []).length,
        hasActiveRun: Boolean(activeRun && activeRun.status === 'ACTIVE'),
        activeRunStage: activeRun && activeRun.status === 'ACTIVE' ? activeRun.stage + 1 : null,
        expiresAt: hit.expiresAt,
      },
    };
  });

  app.post<{ Body: { code?: string } }>('/api/profile/transfer-redeem', async (req, reply) => {
    if (!limiter.allow(`tr_redeem:${req.ip}`, 15, 60_000)) {
      return reply.code(429).send({ error: '引继尝试过于频繁，请稍后再试' });
    }
    const rawCode = typeof req.body?.code === 'string' ? req.body.code : '';
    const consumed = store.consumeTransferCode(rawCode);
    if (!consumed) {
      return reply.code(404).send({ error: '引继码无效、已使用或已过期（请重新生成）' });
    }
    const { profile, activeRun, authToken } = consumed;
    return {
      ok: true,
      profile,
      activeRun,
      ...(authToken ? { authToken } : {}),
      hasActiveRun: Boolean(activeRun && activeRun.status === 'ACTIVE'),
    };
  });

  return app;
}

async function start() {
  const store = new SlimCloudStore();
  store.pruneExpiredTransferCodes();
  const app = await createSlimCloudServer(store);
  const maintenanceTimer = setInterval(() => {
    store.pruneExpiredTransferCodes();
    store.checkpointWal('PASSIVE');
  }, 10 * 60 * 1000);
  maintenanceTimer.unref();

  const shutdown = async () => {
    clearInterval(maintenanceTimer);
    flushAiTelemetryNow();
    try {
      await app.close();
    } finally {
      store.close();
      process.exit(0);
    }
  };
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);

  try {
    await app.listen({ port: PORT, host: HOST });
  } catch (err) {
    app.log.error(err);
    store.close();
    process.exit(1);
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) await start();
