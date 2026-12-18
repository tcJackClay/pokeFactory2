import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  canSpeciesLearnMove,
  getDexMoveSummary,
  getDexSpeciesById,
  isLegendaryOrMythicalSpecies,
  isSimBattleSpecies,
  sanitizeUniqueMeta,
} from '@rogue/battle-adapter';
import {
  ACHIEVEMENTS_CATALOG,
  CARD_FRAMES_CATALOG,
  CHARACTER_CARDS,
  GENERATIONS_CATALOG,
  getHeldItemMeta,
  HONOR_BADGES_CATALOG,
  HUB_UPGRADES_CATALOG,
  isValidNatureName,
  TITLES_CATALOG,
  TM_CATALOG,
  TOWN_DISTRICTS_CATALOG,
  TOWN_STYLES_CATALOG,
} from '@rogue/core';
import type {
  BreederEggState,
  GenerationId,
  HubUpgradeId,
  PlayerProfile,
  PokeballId,
  RunState,
  SafariMonRecord,
  SafariWildPoolEntry,
  StatBlock,
  TownDistrictId,
  TownStyleId,
  UniqueMonMeta,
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
const VALID_TM_IDS = new Set<string>(TM_CATALOG.map((t) => t.moveId));
const VALID_POKEBALL_IDS = new Set<string>([
  'poke-ball', 'great-ball', 'ultra-ball', 'master-ball', 'net-ball', 'dive-ball',
  'nest-ball', 'repeat-ball', 'luxury-ball', 'heal-ball', 'quick-ball', 'dusk-ball',
  'timer-ball', 'beast-ball',
]);

function sanitizeIvs(raw: unknown): StatBlock {
  const o = (raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}) as Record<string, unknown>;
  return {
    hp: clampInt(o.hp, 0, 31, 15),
    atk: clampInt(o.atk, 0, 31, 15),
    def: clampInt(o.def, 0, 31, 15),
    spa: clampInt(o.spa, 0, 31, 15),
    spd: clampInt(o.spd, 0, 31, 15),
    spe: clampInt(o.spe, 0, 31, 15),
  };
}

function sanitizeCustomMoveIds(
  speciesId: string,
  raw: unknown,
  uniqueMeta?: UniqueMonMeta
): string[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined;
  const exoticSet = new Set(
    (uniqueMeta?.exoticMoveIds ?? []).map((id) => id.toLowerCase().replace(/[^a-z0-9]/g, ''))
  );
  const out: string[] = [];
  for (const item of raw) {
    if (out.length >= 4) break;
    if (typeof item !== 'string') continue;
    const mvId = item.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!mvId || out.includes(mvId)) continue;
    const dexMv = getDexMoveSummary(mvId);
    if (!dexMv) continue;
    if (exoticSet.has(mvId) || canSpeciesLearnMove(speciesId, mvId)) {
      out.push(dexMv.id);
    }
  }
  return out.length > 0 ? out : undefined;
}

function sanitizeAbilityForSpecies(
  sp: NonNullable<ReturnType<typeof getDexSpeciesById>>,
  rawAbility: unknown,
  uniqueMeta?: UniqueMonMeta
): string {
  if (uniqueMeta?.exoticAbility) return uniqueMeta.exoticAbility;
  const candidate = typeof rawAbility === 'string' ? rawAbility.trim() : '';
  const legal = Object.values(sp.abilities).filter((a): a is string => Boolean(a));
  if (sp.id === 'zygarde' || sp.id === 'zygarde10') {
    legal.push('Power Construct');
  }
  if (candidate && legal.includes(candidate)) return candidate;
  return sp.abilities['0'] || legal[0] || '';
}

function sanitizeSafariMonList(rawList: unknown, now: string): SafariMonRecord[] {
  if (!Array.isArray(rawList)) return [];
  const out: SafariMonRecord[] = [];
  const seenUids = new Set<string>();
  for (const entry of rawList) {
    if (out.length >= 1200) break;
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const o = entry as Record<string, unknown>;
    const rawSp = typeof o.speciesId === 'string' ? o.speciesId.trim() : '';
    const sp = getDexSpeciesById(rawSp);
    if (!sp || !isSimBattleSpecies(sp.id)) continue;
    const rawUid = typeof o.uid === 'string' ? o.uid.trim().slice(0, 64) : '';
    const uid = rawUid && !seenUids.has(rawUid) ? rawUid : `imp_${sp.id}_${out.length}`;
    seenUids.add(uid);
    const uniqueMeta = sanitizeUniqueMeta(o.uniqueMeta);
    const nature = typeof o.nature === 'string' && isValidNatureName(o.nature) ? o.nature : 'Hardy';
    const ability = sanitizeAbilityForSpecies(sp, o.ability, uniqueMeta);
    const rawItem = typeof o.item === 'string' ? o.item.trim() : '';
    const itemMeta = rawItem ? getHeldItemMeta(rawItem) : undefined;
    const item = itemMeta ? itemMeta.showdownName : undefined;
    const customMoveIds = sanitizeCustomMoveIds(sp.id, o.customMoveIds, uniqueMeta);
    const movePpUps =
      o.movePpUps && typeof o.movePpUps === 'object' && !Array.isArray(o.movePpUps)
        ? sanitizeQtyRecord(o.movePpUps, 3, 20)
        : undefined;
    const pokeball =
      typeof o.pokeball === 'string' && VALID_POKEBALL_IDS.has(o.pokeball)
        ? (o.pokeball as PokeballId)
        : 'poke-ball';
    out.push({
      uid,
      speciesId: sp.id,
      dexNum: sp.num,
      name: sp.name,
      nature,
      ability,
      ...(item ? { item } : {}),
      ivs: sanitizeIvs(o.ivs),
      shiny: Boolean(o.shiny),
      pokeball,
      isLegendary: isLegendaryOrMythicalSpecies(sp.id),
      ...(uniqueMeta ? { isUniqueVariant: true, uniqueMeta } : {}),
      ...(customMoveIds ? { customMoveIds } : {}),
      ...(movePpUps && Object.keys(movePpUps).length > 0 ? { movePpUps } : {}),
      caughtAt: typeof o.caughtAt === 'string' ? o.caughtAt.slice(0, 40) : now,
    });
  }
  return out;
}

function sanitizeSafariWildPoolList(rawList: unknown, now: string): SafariWildPoolEntry[] {
  if (!Array.isArray(rawList)) return [];
  const out: SafariWildPoolEntry[] = [];
  const seenUids = new Set<string>();
  for (const entry of rawList) {
    if (out.length >= 80) break;
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const o = entry as Record<string, unknown>;
    const rawSp = typeof o.speciesId === 'string' ? o.speciesId.trim() : '';
    const sp = getDexSpeciesById(rawSp);
    if (!sp || !isSimBattleSpecies(sp.id)) continue;
    const rawUid = typeof o.uid === 'string' ? o.uid.trim().slice(0, 64) : '';
    const uid = rawUid && !seenUids.has(rawUid) ? rawUid : `imp_wild_${sp.id}_${out.length}`;
    seenUids.add(uid);
    const uniqueMeta = sanitizeUniqueMeta(o.uniqueMeta);
    const nature = typeof o.nature === 'string' && isValidNatureName(o.nature) ? o.nature : 'Hardy';
    const ability = sanitizeAbilityForSpecies(sp, o.ability, uniqueMeta);
    const customMoveIds = sanitizeCustomMoveIds(sp.id, o.customMoveIds, uniqueMeta);
    out.push({
      uid,
      speciesId: sp.id,
      dexNum: sp.num,
      name: sp.name,
      nature,
      ability,
      ivs: sanitizeIvs(o.ivs),
      shiny: Boolean(o.shiny),
      isLegendary: isLegendaryOrMythicalSpecies(sp.id),
      ...(uniqueMeta ? { isUniqueVariant: true, uniqueMeta } : {}),
      ...(customMoveIds ? { customMoveIds } : {}),
      priority: clampInt(o.priority, 0, 1000, 1),
      caughtAt: typeof o.caughtAt === 'string' ? o.caughtAt.slice(0, 40) : now,
    });
  }
  return out;
}

function sanitizeBreederEgg(raw: unknown, now: string): BreederEggState | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const rawSp = typeof o.speciesId === 'string' ? o.speciesId.trim() : '';
  const sp = getDexSpeciesById(rawSp);
  if (!sp || !isSimBattleSpecies(sp.id) || isLegendaryOrMythicalSpecies(sp.id)) return null;
  return {
    speciesId: sp.id,
    nameZh: typeof o.nameZh === 'string' && o.nameZh.trim() ? o.nameZh.trim().slice(0, 24) : sp.name,
    gymsRemaining: clampInt(o.gymsRemaining, 0, 5, 2),
    isRare: Boolean(o.isRare),
    orderedAt: typeof o.orderedAt === 'string' ? o.orderedAt.slice(0, 40) : now,
  };
}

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
  const smallCoinCap = signed ? 20 : 3;
  const largeCoinCap = signed ? 10 : 3;
  const rawCases = (obj.coinCases && typeof obj.coinCases === 'object' ? obj.coinCases : {}) as Record<
    string,
    unknown
  >;
  return {
    balls: sanitizeQtyRecord(obj.balls, cap, 30) as NonNullable<PlayerProfile['hubBag']>['balls'],
    heals: sanitizeQtyRecord(obj.heals, cap, 40) as NonNullable<PlayerProfile['hubBag']>['heals'],
    heldItems: sanitizeQtyRecord(obj.heldItems, cap, 100),
    tms: filterStringArray(obj.tms, VALID_TM_IDS, 200),
    evoItems: sanitizeQtyRecord(obj.evoItems, cap, 60),
    coinCases: {
      small: clampInt(rawCases.small, 0, smallCoinCap, 0),
      large: clampInt(rawCases.large, 0, largeCoinCap, 0),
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

  const safariMons = sanitizeSafariMonList(incoming.safariMons, now);
  const safariWildPool = sanitizeSafariWildPoolList(incoming.safariWildPool, now);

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
    pendingBreederEgg: sanitizeBreederEgg(incoming.pendingBreederEgg, now),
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
