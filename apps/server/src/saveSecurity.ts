import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  canSpeciesLearnMove,
  getBaseEggSpeciesId,
  getDexMoveSummary,
  getDexSpeciesById,
  isLegendaryOrMythicalSpecies,
  isSimBattleSpecies,
  sanitizeUniqueMeta,
} from '@rogue/battle-adapter';
import {
  ACHIEVEMENTS_CATALOG,
  BERRY_MAX_PENDING_ROUNDS,
  CARD_FRAMES_CATALOG,
  CHARACTER_CARDS,
  EVO_ITEMS_CATALOG,
  GENERATIONS_CATALOG,
  GMAX_CAPABLE_SPECIES,
  getBerryYieldPerRound,
  getDaycareExpSlotCount,
  getHeldItemMeta,
  HELD_ITEMS_CATALOG,
  HONOR_BADGES_CATALOG,
  HUB_UPGRADES_CATALOG,
  isValidNatureName,
  MAX_LARGE_COIN_CASES,
  MAX_SMALL_COIN_CASES,
  MEGA_STONES_CATALOG,
  RARE_FORM_HELD_ITEMS_CATALOG,
  RESTSTOP_SHOP_ITEMS,
  TERA_SHARDS_CATALOG,
  TITLES_CATALOG,
  TM_CATALOG,
  TOWN_DISTRICTS_CATALOG,
  TOWN_STYLES_CATALOG,
  UNIQUE_LAB_SIGNALS_CATALOG,
  VALID_TRAINER_LOOK_IDS,
  VALID_UI_THEME_IDS,
  normalizeUiThemeId,
  Z_CRYSTALS_CATALOG,
} from '@rogue/core';
import {
  STARTER_MON_LEVEL,
  type BreederEggState,
  type GenerationId,
  type HubUpgradeId,
  type PlayerProfile,
  type PokeballId,
  type RunState,
  type SafariMonRecord,
  type SafariWildPoolEntry,
  type StatBlock,
  type TownDistrictId,
  type TownStyleId,
  type UiThemeId,
  type UniqueMonMeta,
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
const VALID_HUB_HEAL_IDS = new Set<string>(
  RESTSTOP_SHOP_ITEMS.filter((i) => i.category === 'heal' && i.itemKey !== 'rare-candy').map((i) => i.itemKey)
);
const VALID_EVO_ITEM_IDS = new Set<string>(EVO_ITEMS_CATALOG.map((e) => e.id));
const VALID_RARE_EVO_IDS = new Set<string>([
  ...TERA_SHARDS_CATALOG.map((t) => t.id),
  'max_mushrooms',
]);
const VALID_TERA_TYPES = new Set<string>(TERA_SHARDS_CATALOG.map((t) => t.type));
const VALID_STANDARD_HELD_IDS = new Set<string>(HELD_ITEMS_CATALOG.map((h) => h.id));
const VALID_RARE_HELD_IDS = new Set<string>([
  ...MEGA_STONES_CATALOG.map((m) => m.id),
  ...Z_CRYSTALS_CATALOG.map((z) => z.id),
  ...RARE_FORM_HELD_ITEMS_CATALOG.map((r) => r.id),
]);
const VALID_EXOTIC_SIGNAL_IDS = new Set<string>(UNIQUE_LAB_SIGNALS_CATALOG.map((s) => s.id));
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
    if (out.length >= 1500) break;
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
    const rawTera = typeof o.teraType === 'string' ? o.teraType.trim() : '';
    const teraType =
      rawTera &&
      VALID_TERA_TYPES.has(rawTera) &&
      sp.id !== 'terapagos' &&
      !sp.id.startsWith('ogerpon')
        ? rawTera
        : undefined;
    const rawHubLevel =
      typeof o.hubLevel === 'number' && Number.isFinite(o.hubLevel)
        ? clampInt(o.hubLevel, STARTER_MON_LEVEL, 100, STARTER_MON_LEVEL)
        : STARTER_MON_LEVEL;
    const gigantamax = Boolean(o.gigantamax) && GMAX_CAPABLE_SPECIES.has(sp.id);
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
      ...(rawHubLevel > STARTER_MON_LEVEL ? { hubLevel: rawHubLevel } : {}),
      ...(teraType ? { teraType } : {}),
      ...(gigantamax ? { gigantamax: true } : {}),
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

function sanitizeBreederEgg(
  raw: unknown,
  now: string,
  hasBreederUpgrade: boolean
): BreederEggState | null {
  if (!hasBreederUpgrade || !raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const rawSp = typeof o.speciesId === 'string' ? o.speciesId.trim() : '';
  const sp = getDexSpeciesById(rawSp);
  if (!sp || !isSimBattleSpecies(sp.id) || isLegendaryOrMythicalSpecies(sp.id)) return null;
  const baseId = getBaseEggSpeciesId(sp.id);
  const baseSp = getDexSpeciesById(baseId);
  if (!baseSp || !isSimBattleSpecies(baseSp.id) || isLegendaryOrMythicalSpecies(baseSp.id)) return null;
  return {
    speciesId: baseSp.id,
    nameZh: typeof o.nameZh === 'string' && o.nameZh.trim() ? o.nameZh.trim().slice(0, 24) : baseSp.name,
    gymsRemaining: clampInt(o.gymsRemaining, 0, 5, 2),
    isRare: Boolean(o.isRare),
    orderedAt: typeof o.orderedAt === 'string' ? o.orderedAt.slice(0, 40) : now,
  };
}

function pruneTownProgression(
  rawDistricts: TownDistrictId[],
  rawUpgrades: HubUpgradeId[],
  hallOfFameCount: number
): { townDistricts: TownDistrictId[]; hubUpgrades: HubUpgradeId[] } {
  const districtSet = new Set<TownDistrictId>(
    TOWN_DISTRICTS_CATALOG.filter((d) => d.defaultUnlocked).map((d) => d.id)
  );
  const incomingDistricts = new Set<TownDistrictId>(rawDistricts);
  let changed = true;
  while (changed) {
    changed = false;
    for (const def of TOWN_DISTRICTS_CATALOG) {
      if (districtSet.has(def.id) || !incomingDistricts.has(def.id)) continue;
      if (def.requiresHallOfFame && hallOfFameCount < 1) continue;
      if (def.requiresDistrictId && !districtSet.has(def.requiresDistrictId)) continue;
      districtSet.add(def.id);
      changed = true;
    }
  }
  const townDistricts = Array.from(districtSet);

  const upgradeSet = new Set<HubUpgradeId>();
  const incomingUpgrades = new Set<HubUpgradeId>(rawUpgrades);
  changed = true;
  while (changed) {
    changed = false;
    for (const up of HUB_UPGRADES_CATALOG) {
      if (upgradeSet.has(up.id) || !incomingUpgrades.has(up.id)) continue;
      if (!districtSet.has(up.districtId)) continue;
      if (up.requiresUpgradeId && !upgradeSet.has(up.requiresUpgradeId)) continue;
      upgradeSet.add(up.id);
      changed = true;
    }
  }
  return { townDistricts, hubUpgrades: Array.from(upgradeSet) };
}

function sanitizeVictoryLapMilestones(
  raw: unknown
): Partial<Record<'EASY' | 'AVERAGE' | 'BRUTAL', number[]>> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const src = raw as Record<string, unknown>;
  const validThresholds = new Set([5, 10, 15]);
  const out: Partial<Record<'EASY' | 'AVERAGE' | 'BRUTAL', number[]>> = {};
  for (const diff of ['EASY', 'AVERAGE', 'BRUTAL'] as const) {
    if (!Array.isArray(src[diff])) continue;
    const cleaned = Array.from(
      new Set(
        (src[diff] as unknown[])
          .filter((v): v is number => typeof v === 'number' && validThresholds.has(v))
      )
    ).sort((a, b) => a - b);
    if (cleaned.length > 0) out[diff] = cleaned;
  }
  return out;
}

function sanitizeVictoryLapStreaks(
  raw: unknown
): Partial<Record<'EASY' | 'AVERAGE' | 'BRUTAL', number>> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const src = raw as Record<string, unknown>;
  const out: Partial<Record<'EASY' | 'AVERAGE' | 'BRUTAL', number>> = {};
  for (const diff of ['EASY', 'AVERAGE', 'BRUTAL'] as const) {
    if (typeof src[diff] === 'number' && Number.isFinite(src[diff])) {
      out[diff] = clampInt(src[diff], 0, 10_000, 0);
    }
  }
  return out;
}

function clampInt(val: unknown, min: number, max: number, fallback = 0): number {
  const n = typeof val === 'number' && Number.isFinite(val) ? Math.floor(val) : fallback;
  return Math.max(min, Math.min(max, n));
}

function sanitizeQtyRecord(
  val: unknown,
  maxQty: number,
  maxKeys = 80,
  allowedKeys?: Set<string>
): Record<string, number> {
  if (!val || typeof val !== 'object' || Array.isArray(val)) return {};
  const out: Record<string, number> = {};
  let count = 0;
  for (const [k, rawQty] of Object.entries(val as Record<string, unknown>)) {
    if (count >= maxKeys) break;
    const key = k.trim().slice(0, 48);
    if (!key || !/^[a-z0-9_-]+$/i.test(key)) continue;
    if (allowedKeys && !allowedKeys.has(key)) continue;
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
  signed: boolean,
  ctx: { hallOfFameCount: number; unlockedShopItems: string[] }
): PlayerProfile['hubBag'] {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const obj = raw as Record<string, unknown>;
  const cap = signed ? 99 : 20;
  const smallCoinCap = signed ? MAX_SMALL_COIN_CASES : 3;
  const largeCoinCap = signed ? MAX_LARGE_COIN_CASES : 1;
  const rawCases = (obj.coinCases && typeof obj.coinCases === 'object' ? obj.coinCases : {}) as Record<
    string,
    unknown
  >;
  const unlockedSet = new Set(ctx.unlockedShopItems);
  const allowedBalls = new Set(VALID_POKEBALL_IDS);
  if (!signed && ctx.hallOfFameCount < 1 && !unlockedSet.has('master-ball')) {
    allowedBalls.delete('master-ball');
  }
  const allowedHeld = new Set(VALID_STANDARD_HELD_IDS);
  for (const rareId of VALID_RARE_HELD_IDS) {
    if (signed || unlockedSet.has(rareId)) {
      allowedHeld.add(rareId);
    }
  }
  const allowedEvo = new Set(VALID_EVO_ITEM_IDS);
  for (const rareEvoId of VALID_RARE_EVO_IDS) {
    if (signed || unlockedSet.has(rareEvoId)) {
      allowedEvo.add(rareEvoId);
    }
  }
  return {
    balls: sanitizeQtyRecord(obj.balls, cap, 30, allowedBalls) as NonNullable<PlayerProfile['hubBag']>['balls'],
    heals: sanitizeQtyRecord(obj.heals, cap, 40, VALID_HUB_HEAL_IDS) as NonNullable<PlayerProfile['hubBag']>['heals'],
    heldItems: sanitizeQtyRecord(obj.heldItems, cap, 100, allowedHeld),
    tms: filterStringArray(obj.tms, VALID_TM_IDS, 200),
    evoItems: sanitizeQtyRecord(obj.evoItems, cap, 80, allowedEvo),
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

  const unlockedFrameIds = filterStringArray(incoming.unlockedFrameIds, VALID_FRAME_IDS, 60);
  if (!unlockedFrameIds.includes('classic_mint')) unlockedFrameIds.unshift('classic_mint');
  if (!unlockedFrameIds.includes('pokeball_ring')) unlockedFrameIds.push('pokeball_ring');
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

  const unlockedLookIds = filterStringArray(incoming.unlockedLookIds, new Set(VALID_TRAINER_LOOK_IDS), 240);
  const equippedLookId =
    typeof incoming.equippedLookId === 'string' &&
    VALID_TRAINER_LOOK_IDS.has(incoming.equippedLookId) &&
    unlockedLookIds.includes(incoming.equippedLookId)
      ? incoming.equippedLookId
      : null;
  const defeatedTrainerSprites = filterStringArray(incoming.defeatedTrainerSprites, undefined, 240);

  const rawIncomingThemes = Array.isArray(incoming.unlockedThemeIds)
    ? incoming.unlockedThemeIds
        .map((id) => (typeof id === 'string' ? normalizeUiThemeId(id) : null))
        .filter((id): id is UiThemeId => Boolean(id))
    : [];
  const unlockedThemeIds = filterStringArray(rawIncomingThemes, new Set(VALID_UI_THEME_IDS), 30) as UiThemeId[];
  for (const ts of unlockedTownStyles) {
    if (!unlockedThemeIds.includes(ts)) unlockedThemeIds.push(ts);
  }
  const normalizedEquippedTheme = normalizeUiThemeId(incoming.equippedThemeId);
  const equippedThemeId: UiThemeId =
    normalizedEquippedTheme && unlockedThemeIds.includes(normalizedEquippedTheme)
      ? normalizedEquippedTheme
      : townStyle;

  const completedQuests = filterStringArray(incoming.completedQuests, VALID_ACH_IDS, 200);
  const claimedQuests = filterStringArray(incoming.claimedQuests, new Set(completedQuests), 200);
  const hallOfFameCount = clampInt(incoming.hallOfFameCount, 0, maxHof, 0);
  const rawTownDistricts = filterStringArray(incoming.townDistricts, VALID_DISTRICT_IDS, 20) as TownDistrictId[];
  const rawHubUpgrades = filterStringArray(incoming.hubUpgrades, VALID_UPGRADE_IDS, 60) as HubUpgradeId[];
  const { townDistricts, hubUpgrades } = pruneTownProgression(rawTownDistricts, rawHubUpgrades, hallOfFameCount);
  const unlockedShopItems = filterStringArray(incoming.unlockedShopItems, undefined, 300);
  const berryYield = getBerryYieldPerRound(townDistricts, hubUpgrades);
  const maxPendingBerries = berryYield * BERRY_MAX_PENDING_ROUNDS;
  const safeSafariBag = {
    safari: clampInt(incoming.safariBag?.safari, 0, 99, clampInt(incoming.safariBalls, 0, 99, 3)),
    great: clampInt(incoming.safariBag?.great, 0, 99, 0),
    ultra: clampInt(incoming.safariBag?.ultra, 0, 99, 0),
    master: clampInt(incoming.safariBag?.master, 0, 99, 0),
    razz: clampInt(incoming.safariBag?.razz, 0, 99, 1),
  };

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
  const daycareSlotCap = getDaycareExpSlotCount(hubUpgrades);
  const validSafariUids = new Set(safariMons.map((m) => m.uid));
  const daycareSlotUids =
    daycareSlotCap > 0
      ? filterStringArray(incoming.daycareSlotUids, validSafariUids, daycareSlotCap)
      : [];
  const matchedCardPartner =
    typeof incoming.cardPartnerUid === 'string'
      ? safariMons.find((m) => m.uid === incoming.cardPartnerUid)
      : undefined;
  const cardPartnerUid = matchedCardPartner ? matchedCardPartner.uid : null;
  const cardPartnerSpeciesId = matchedCardPartner
    ? matchedCardPartner.speciesId
    : typeof incoming.cardPartnerSpeciesId === 'string' && incoming.cardPartnerSpeciesId.trim().length > 0
      ? incoming.cardPartnerSpeciesId.trim().slice(0, 48)
      : null;
  const cardPartnerShiny = matchedCardPartner ? Boolean(matchedCardPartner.shiny) : Boolean(incoming.cardPartnerShiny);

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
    equippedLookId,
    unlockedLookIds,
    defeatedTrainerSprites,
    cardPartnerUid,
    cardPartnerSpeciesId,
    cardPartnerShiny,
    equippedThemeId,
    unlockedThemeIds,
    cardSuppliesRefunded: opts.signed ? Boolean(incoming.cardSuppliesRefunded) : true,
    totalBattlesWon: clampInt(incoming.totalBattlesWon, 0, 100_000, 0),
    maxBadgesReached: clampInt(incoming.maxBadgesReached, 0, 14, 0),
    totalShinyCaught: clampInt(incoming.totalShinyCaught, 0, 10_000, 0),
    defeatedSelfMirror: Boolean(incoming.defeatedSelfMirror),
    clearedDifficulties,
    clearedCampaignIds: filterStringArray(incoming.clearedCampaignIds, undefined, 20),
    clearedFormats,
    clearedGenerations,
    victoryLapMilestoneClaimed: sanitizeVictoryLapMilestones(incoming.victoryLapMilestoneClaimed),
    victoryLapBestStreakByDifficulty: sanitizeVictoryLapStreaks(incoming.victoryLapBestStreakByDifficulty),
    isGuest: true,
    money: clampInt(incoming.money, 0, maxMoney, 1000),
    buildingSupplies: clampInt(incoming.buildingSupplies, 0, maxSupplies, 0),
    hubBerries: clampInt(incoming.hubBerries, 0, maxBerries, 0),
    pendingBerryHarvest: maxPendingBerries > 0 ? clampInt(incoming.pendingBerryHarvest, 0, maxPendingBerries, 0) : 0,
    pendingBerryRounds: maxPendingBerries > 0 ? clampInt(incoming.pendingBerryRounds, 0, BERRY_MAX_PENDING_ROUNDS, 0) : 0,
    pokeblocks: {
      highIv: clampInt(incoming.pokeblocks?.highIv, 0, 99, 0),
      shiny: clampInt(incoming.pokeblocks?.shiny, 0, 99, 0),
    },
    safariBalls: safeSafariBag.safari,
    safariBag: safeSafariBag,
    safariWildPool,
    safariOverworld: opts.signed ? incoming.safariOverworld : undefined,
    pendingPreRunSupplies: [],
    hubBag: sanitizeHubBag(incoming.hubBag, opts.signed, { hallOfFameCount, unlockedShopItems }),
    unlockedShopItems,
    unlockedKeyItems: filterStringArray(incoming.unlockedKeyItems, undefined, 50),
    unlockedFlags: filterStringArray(incoming.unlockedFlags, undefined, 100),
    unlockedGmaxSpeciesIds: filterStringArray(incoming.unlockedGmaxSpeciesIds, undefined, 100),
    ballGuyAvailable: Boolean(incoming.ballGuyAvailable),
    hubUpgrades,
    townDistricts,
    townStyle,
    unlockedTownStyles,
    preRunSupplySlotExpanded: false,
    daycareGrowthCharges: hubUpgrades.includes('town_daycare_exp')
      ? clampInt(incoming.daycareGrowthCharges, 0, 5, 0)
      : 0,
    daycareSlotUids,
    pendingBreederEgg: sanitizeBreederEgg(
      incoming.pendingBreederEgg,
      now,
      hubUpgrades.includes('hub_daycare_breeder')
    ),
    activeUniqueSignalIds: [],
    uniqueLabOffers: opts.signed && Array.isArray(incoming.uniqueLabOffers) ? incoming.uniqueLabOffers.slice(0, 6) : [],
    uniqueLabRefreshCount: clampInt(incoming.uniqueLabRefreshCount, 0, 100_000, 0),
    collectedExoticIds: filterStringArray(incoming.collectedExoticIds, VALID_EXOTIC_SIGNAL_IDS, 64),
    collectedShinyExoticIds: filterStringArray(incoming.collectedShinyExoticIds, VALID_EXOTIC_SIGNAL_IDS, 64),
    aiPlayerModel:
      incoming.aiPlayerModel &&
      typeof incoming.aiPlayerModel === 'object' &&
      incoming.aiPlayerModel.v === 1 &&
      Array.isArray(incoming.aiPlayerModel.switchUnderThreat) &&
      Array.isArray(incoming.aiPlayerModel.protectRepeat) &&
      Array.isArray(incoming.aiPlayerModel.healLowHp)
        ? {
            v: 1,
            switchUnderThreat: [
              clampInt(incoming.aiPlayerModel.switchUnderThreat[0], 0, 200, 0),
              clampInt(incoming.aiPlayerModel.switchUnderThreat[1], 0, 200, 0),
            ],
            protectRepeat: [
              clampInt(incoming.aiPlayerModel.protectRepeat[0], 0, 200, 0),
              clampInt(incoming.aiPlayerModel.protectRepeat[1], 0, 200, 0),
            ],
            healLowHp: [
              clampInt(incoming.aiPlayerModel.healLowHp[0], 0, 200, 0),
              clampInt(incoming.aiPlayerModel.healLowHp[1], 0, 200, 0),
            ],
            battles: clampInt(incoming.aiPlayerModel.battles, 0, 100_000, 0),
            updatedAt: clampInt(incoming.aiPlayerModel.updatedAt, 0, Date.now() + 86_400_000, Date.now()),
          }
        : undefined,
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
    hallOfFameCount,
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
