import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  ACHIEVEMENTS_CATALOG,
  CARD_FRAMES_CATALOG,
  CHARACTER_CARDS,
  GENERATIONS_CATALOG,
  HONOR_BADGES_CATALOG,
  HUB_UPGRADES_CATALOG,
  TITLES_CATALOG,
  TOWN_DISTRICTS_CATALOG,
  TOWN_STYLES_CATALOG,
} from '@rogue/core';
import type {
  GenerationId,
  HubUpgradeId,
  PlayerProfile,
  RunState,
  TownDistrictId,
  TownStyleId,
} from '@rogue/shared';

export const SAVE_SCHEMA_VERSION = 2;
export const PROFILE_ID_REGEX = /^guest_[a-f0-9]{12}$/;
export const TRANSFER_CODE_TTL_MS = 10 * 60 * 1000;

// Unambiguous 32-char Crockford-style alphabet (excludes 0/O/1/I to avoid human typos)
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

/**
 * Normalizes user-entered transfer codes such as "ER-8K4P-9M2X", "er 8k4p 9m2x", or "8k4p9m2x"
 * into canonical "ER-XXXX-XXXX" form, or returns null if malformed.
 */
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

const VALID_ACH_IDS = new Set(ACHIEVEMENTS_CATALOG.map((q) => q.id));
const VALID_CARD_IDS = new Set(CHARACTER_CARDS.map((c) => c.id));
const VALID_TITLE_IDS = new Set(TITLES_CATALOG.map((t) => t.id));
const VALID_FRAME_IDS = new Set(CARD_FRAMES_CATALOG.map((f) => f.id));
const VALID_BADGE_IDS = new Set(HONOR_BADGES_CATALOG.map((b) => b.id));
const VALID_DISTRICT_IDS = new Set<string>(TOWN_DISTRICTS_CATALOG.map((d) => d.id));
const VALID_UPGRADE_IDS = new Set<string>(HUB_UPGRADES_CATALOG.map((u) => u.id));
const VALID_TOWN_STYLE_IDS = new Set<string>(TOWN_STYLES_CATALOG.map((s) => s.id));
const VALID_GENERATION_IDS = new Set<string>(GENERATIONS_CATALOG.map((g) => g.id));

function clampInt(val: unknown, min: number, max: number, fallback = 0): number {
  const n = typeof val === 'number' && Number.isFinite(val) ? Math.floor(val) : fallback;
  return Math.max(min, Math.min(max, n));
}

function sanitizeQtyRecord(
  val: unknown,
  maxQty: number,
  maxKeys = 80
): Record<string, number> {
  if (!val || typeof val !== 'object' || Array.isArray(val)) return {};
  const out: Record<string, number> = {};
  let count = 0;
  for (const [k, rawQty] of Object.entries(val as Record<string, unknown>)) {
    if (count >= maxKeys) break;
    const key = k.trim().slice(0, 48);
    if (!key || !/^[a-z0-9_-]+$/i.test(key)) continue;
    const qty = clampInt(rawQty, 0, maxQty, 0);
    if (qty > 0) {
      out[key] = qty;
      count++;
    }
  }
  return out;
}

function sanitizeHubBag(
  raw: unknown,
  signed: boolean
): PlayerProfile['hubBag'] {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const obj = raw as Record<string, unknown>;
  const cap = signed ? 99 : 20;
  const coinCap = signed ? 20 : 3;
  const rawCases = (obj.coinCases && typeof obj.coinCases === 'object' ? obj.coinCases : {}) as Record<
    string,
    unknown
  >;
  return {
    balls: sanitizeQtyRecord(obj.balls, cap, 30) as NonNullable<PlayerProfile['hubBag']>['balls'],
    heals: sanitizeQtyRecord(obj.heals, cap, 40) as NonNullable<PlayerProfile['hubBag']>['heals'],
    heldItems: sanitizeQtyRecord(obj.heldItems, cap, 100),
    tms: filterStringArray(obj.tms, undefined, 200),
    evoItems: sanitizeQtyRecord(obj.evoItems, cap, 60),
    coinCases: {
      small: clampInt(rawCases.small, 0, coinCap, 0),
      large: clampInt(rawCases.large, 0, coinCap, 0),
    },
  };
}
function filterStringArray(val: unknown, allowed?: Set<string>, maxLen = 2000): string[] {
  if (!Array.isArray(val)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of val) {
    if (out.length >= maxLen) break;
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    if (allowed && !allowed.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
  }
  return out;
}

export function loadOrCreateSaveSigningSecret(dataDir = path.resolve(process.cwd(), 'data')): string {
  const fromEnv = process.env.SAVE_SIGNING_SECRET?.trim();
  if (fromEnv && fromEnv.length >= 16) return fromEnv;

  const keyFile = path.join(dataDir, '.save_hmac_key');
  try {
    fs.mkdirSync(dataDir, { recursive: true, mode: 0o700 });
    if (fs.existsSync(keyFile)) {
      const existing = fs.readFileSync(keyFile, 'utf8').trim();
      if (existing.length >= 32) {
        try {
          fs.chmodSync(keyFile, 0o600);
        } catch {
          // ignore on Windows
        }
        return existing;
      }
    }
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(keyFile, generated, { encoding: 'utf8', mode: 0o600 });
    try {
      fs.chmodSync(keyFile, 0o600);
    } catch {
      // ignore on Windows
    }
    return generated;
  } catch {
    return crypto.randomBytes(32).toString('hex');
  }
}

export interface SignableSavePayload {
  schemaVersion: number;
  profile: PlayerProfile;
  activeRun: RunState | null;
}

export function signSaveExportPayload(payload: SignableSavePayload, secret: string): string {
  const canonical = JSON.stringify({
    schemaVersion: payload.schemaVersion,
    profile: payload.profile,
    activeRun: payload.activeRun ?? null,
  });
  return crypto.createHmac('sha256', secret).update(canonical, 'utf8').digest('hex');
}

export function verifySaveExportSignature(
  payload: SignableSavePayload,
  signature: string,
  secret: string
): boolean {
  if (typeof signature !== 'string' || !/^[a-f0-9]{64}$/i.test(signature)) {
    return false;
  }
  const expected = signSaveExportPayload(payload, secret);
  const a = Buffer.from(expected, 'hex');
  const b = Buffer.from(signature.toLowerCase(), 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * Strictly whitelists & sanitizes an imported PlayerProfile:
 * - Drops arbitrary unknown JSON fields (prevents SQLite payload bloat / prototype junk)
 * - Validates all catalog IDs (achievements, cards, titles, frames, badges, districts, upgrades, styles)
 * - Applies safe economic bounds on unsigned legacy v1 exports to block trivial JSON money/supply edits
 */
export function sanitizeImportedProfile(
  incoming: Partial<PlayerProfile>,
  opts: { signed: boolean; safeProfileId: string }
): PlayerProfile {
  const now = new Date().toISOString();
  const maxMoney = opts.signed ? 10_000_000 : 500_000;
  const maxSupplies = opts.signed ? 10_000 : 500;
  const maxHof = opts.signed ? 10_000 : 50;
  const maxBerries = opts.signed ? 5_000 : 500;

  const rawNickname = typeof incoming.nickname === 'string' ? incoming.nickname : '';
  const cleanedNick = rawNickname.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 16);
  const safeNickname = cleanedNick || `训练家-${opts.safeProfileId.slice(-4).toUpperCase()}`;

  const unlockedCardIds = filterStringArray(incoming.unlockedCardIds, VALID_CARD_IDS, 20);
  if (!unlockedCardIds.includes('brendan')) unlockedCardIds.unshift('brendan');
  if (!unlockedCardIds.includes('may')) unlockedCardIds.push('may');
  const equippedCardId =
    typeof incoming.equippedCardId === 'string' && unlockedCardIds.includes(incoming.equippedCardId)
      ? incoming.equippedCardId
      : 'brendan';

  const mappedIncomingTitles = Array.isArray(incoming.unlockedTitleIds)
    ? incoming.unlockedTitleIds.map((t) => (t === 'title_hard_conqueror' ? 'title_challenge_conqueror' : t))
    : [];
  const unlockedTitleIds = filterStringArray(mappedIncomingTitles, VALID_TITLE_IDS, 100);
  const incomingEquippedTitle =
    incoming.equippedTitleId === 'title_hard_conqueror'
      ? 'title_challenge_conqueror'
      : incoming.equippedTitleId;
  const equippedTitleId =
    typeof incomingEquippedTitle === 'string' && unlockedTitleIds.includes(incomingEquippedTitle)
      ? incomingEquippedTitle
      : null;

  const unlockedFrameIds = filterStringArray(incoming.unlockedFrameIds, VALID_FRAME_IDS, 30);
  if (!unlockedFrameIds.includes('classic_mint')) unlockedFrameIds.unshift('classic_mint');
  const equippedFrameId =
    typeof incoming.equippedFrameId === 'string' && unlockedFrameIds.includes(incoming.equippedFrameId)
      ? incoming.equippedFrameId
      : 'classic_mint';

  const unlockedBadgeIds = filterStringArray(incoming.unlockedBadgeIds, VALID_BADGE_IDS, 40);
  const equippedBadgeIds = filterStringArray(incoming.equippedBadgeIds, new Set(unlockedBadgeIds), 3);

  const unlockedTownStyles = filterStringArray(incoming.unlockedTownStyles, VALID_TOWN_STYLE_IDS, 10) as TownStyleId[];
  if (!unlockedTownStyles.includes('wooden')) unlockedTownStyles.unshift('wooden');
  const townStyle: TownStyleId =
    typeof incoming.townStyle === 'string' && unlockedTownStyles.includes(incoming.townStyle as TownStyleId)
      ? (incoming.townStyle as TownStyleId)
      : 'wooden';

  const completedQuests = filterStringArray(incoming.completedQuests, VALID_ACH_IDS, 200);
  const claimedQuests = filterStringArray(incoming.claimedQuests, new Set(completedQuests), 200);
  const townDistricts = filterStringArray(incoming.townDistricts, VALID_DISTRICT_IDS, 20) as TownDistrictId[];
  const hubUpgrades = filterStringArray(incoming.hubUpgrades, VALID_UPGRADE_IDS, 60) as HubUpgradeId[];

  const validDiffs = new Set(['EASY', 'AVERAGE', 'BRUTAL']);
  const mappedIncomingDiffs = Array.isArray(incoming.clearedDifficulties)
    ? incoming.clearedDifficulties.map((d) => ((d as string) === 'HARD' ? 'AVERAGE' : d))
    : [];
  const clearedDifficulties = filterStringArray(mappedIncomingDiffs, validDiffs, 3) as Array<
    'EASY' | 'AVERAGE' | 'BRUTAL'
  >;
  const clearedFormats = filterStringArray(incoming.clearedFormats, new Set(['SINGLES', 'DOUBLES']), 2) as Array<
    'SINGLES' | 'DOUBLES'
  >;
  const clearedGenerations = filterStringArray(incoming.clearedGenerations, VALID_GENERATION_IDS, 12) as GenerationId[];

  const safariMons = Array.isArray(incoming.safariMons) ? incoming.safariMons.slice(0, 1200) : [];
  const safariWildPool = Array.isArray(incoming.safariWildPool) ? incoming.safariWildPool.slice(0, 80) : [];

  return {
    id: opts.safeProfileId,
    nickname: safeNickname,
    customTitle: '',
    equippedTitleId,
    unlockedTitleIds,
    equippedFrameId,
    unlockedFrameIds,
    equippedBadgeIds,
    unlockedBadgeIds,
    cardSuppliesRefunded: Boolean(incoming.cardSuppliesRefunded),
    totalBattlesWon: clampInt(incoming.totalBattlesWon, 0, 100_000, 0),
    maxBadgesReached: clampInt(incoming.maxBadgesReached, 0, 14, 0),
    totalShinyCaught: clampInt(incoming.totalShinyCaught, 0, 10_000, 0),
    defeatedSelfMirror: Boolean(incoming.defeatedSelfMirror),
    clearedDifficulties,
    clearedCampaignIds: filterStringArray(incoming.clearedCampaignIds, undefined, 20),
    clearedFormats,
    clearedGenerations,
    victoryLapMilestoneClaimed:
      incoming.victoryLapMilestoneClaimed && typeof incoming.victoryLapMilestoneClaimed === 'object'
        ? incoming.victoryLapMilestoneClaimed
        : {},
    victoryLapBestStreakByDifficulty:
      incoming.victoryLapBestStreakByDifficulty && typeof incoming.victoryLapBestStreakByDifficulty === 'object'
        ? incoming.victoryLapBestStreakByDifficulty
        : {},
    isGuest: true,
    money: clampInt(incoming.money, 0, maxMoney, 1000),
    buildingSupplies: clampInt(incoming.buildingSupplies, 0, maxSupplies, 0),
    hubBerries: clampInt(incoming.hubBerries, 0, maxBerries, 0),
    pendingBerryHarvest: clampInt(incoming.pendingBerryHarvest, 0, 200, 0),
    pendingBerryRounds: clampInt(incoming.pendingBerryRounds, 0, 5, 0),
    pokeblocks: {
      highIv: clampInt(incoming.pokeblocks?.highIv, 0, 99, 0),
      shiny: clampInt(incoming.pokeblocks?.shiny, 0, 99, 0),
    },
    safariBalls: clampInt(incoming.safariBalls, 0, 99, 3),
    safariBag: {
      safari: clampInt(incoming.safariBag?.safari, 0, 99, 3),
      great: clampInt(incoming.safariBag?.great, 0, 99, 0),
      ultra: clampInt(incoming.safariBag?.ultra, 0, 99, 0),
      master: clampInt(incoming.safariBag?.master, 0, 99, 0),
      razz: clampInt(incoming.safariBag?.razz, 0, 99, 1),
    },
    safariWildPool,
    safariOverworld: opts.signed ? incoming.safariOverworld : undefined,
    pendingPreRunSupplies: filterStringArray(incoming.pendingPreRunSupplies, undefined, 6) as PlayerProfile['pendingPreRunSupplies'],
    hubBag: sanitizeHubBag(incoming.hubBag, opts.signed),
    unlockedShopItems: filterStringArray(incoming.unlockedShopItems, undefined, 300),
    unlockedKeyItems: filterStringArray(incoming.unlockedKeyItems, undefined, 50),
    unlockedFlags: filterStringArray(incoming.unlockedFlags, undefined, 100),
    unlockedGmaxSpeciesIds: filterStringArray(incoming.unlockedGmaxSpeciesIds, undefined, 100),
    ballGuyAvailable: Boolean(incoming.ballGuyAvailable),
    hubUpgrades,
    townDistricts,
    townStyle,
    unlockedTownStyles,
    preRunSupplySlotExpanded: Boolean(incoming.preRunSupplySlotExpanded),
    daycareGrowthCharges: clampInt(incoming.daycareGrowthCharges, 0, 5, 0),
    pendingBreederEgg: incoming.pendingBreederEgg ?? null,
    activeUniqueSignalIds: filterStringArray(incoming.activeUniqueSignalIds, undefined, 2),
    uniqueLabOffers: opts.signed && Array.isArray(incoming.uniqueLabOffers) ? incoming.uniqueLabOffers.slice(0, 6) : [],
    uniqueLabRefreshCount: clampInt(incoming.uniqueLabRefreshCount, 0, 100_000, 0),
    collectedExoticIds: filterStringArray(incoming.collectedExoticIds, undefined, 64),
    collectedShinyExoticIds: filterStringArray(incoming.collectedShinyExoticIds, undefined, 64),
    pendingStarterOffer: null,
    hasClaimedInitialStarter: Boolean(incoming.hasClaimedInitialStarter),
    completedQuests,
    claimedQuests,
    safariSpeciesIds: filterStringArray(incoming.safariSpeciesIds, undefined, 1500),
    safariMons,
    shinySafariSpeciesIds: filterStringArray(incoming.shinySafariSpeciesIds, undefined, 1500),
    masteredSpeciesIds: filterStringArray(incoming.masteredSpeciesIds, undefined, 1500),
    preferredStarterSpeciesId:
      typeof incoming.preferredStarterSpeciesId === 'string'
        ? incoming.preferredStarterSpeciesId.trim().slice(0, 40)
        : undefined,
    preferredStarterUid:
      typeof incoming.preferredStarterUid === 'string'
        ? incoming.preferredStarterUid.trim().slice(0, 64)
        : undefined,
    preferredDaycarePartnerId:
      typeof incoming.preferredDaycarePartnerId === 'string'
        ? incoming.preferredDaycarePartnerId.trim().slice(0, 40)
        : undefined,
    preferredDaycarePartnerUid:
      typeof incoming.preferredDaycarePartnerUid === 'string'
        ? incoming.preferredDaycarePartnerUid.trim().slice(0, 64)
        : undefined,
    hallOfFameCount: clampInt(incoming.hallOfFameCount, 0, maxHof, 0),
    unlockedCardIds,
    equippedCardId,
    bestPartySpeciesIds: filterStringArray(incoming.bestPartySpeciesIds, undefined, 6),
    createdAt: typeof incoming.createdAt === 'string' ? incoming.createdAt : now,
    updatedAt: now,
  };
}

/**
 * Computes a stage-aware legitimate ceiling for client-reported battle moneyDelta
 * (covers Amulet Coin 2x + Nemona 1.2x + loot/hideout bonuses while blocking 999,999 tampering).
 */
export function clampBattleMoneyDelta(
  run: Pick<RunState, 'stage' | 'money'>,
  rawMoneyDelta: unknown,
  kind: 'ROUTE' | 'NODE' = 'NODE'
): number {
  const num = Number(rawMoneyDelta);
  if (!Number.isFinite(num)) return 0;
  const stage = Math.max(0, Math.min(20, Math.floor(run.stage ?? 0)));
  const maxBounty =
    kind === 'ROUTE'
      ? Math.round((350 + stage * 55) * 2 * 1.25) + 1500
      : Math.round((1100 + stage * 160) * 2 * 1.25) + 3000;
  const minDelta = -Math.max(0, Math.floor(run.money ?? 0));
  return Math.max(minDelta, Math.min(maxBounty, Math.round(num)));
}
