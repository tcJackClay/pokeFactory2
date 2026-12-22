import { getSpeciesLineageIds } from '@rogue/battle-adapter';
import {
  computeLegacyCardSuppliesRefund,
  EXPAND_PRERUN_SLOTS_PRICE,
  LARGE_COIN_CASE_PRICE,
  MAX_LARGE_COIN_CASES,
  MAX_SMALL_COIN_CASES,
  normalizeUiThemeId,
  SMALL_COIN_CASE_PRICE,
  syncClaimedAchievementCosmetics,
  syncProfileLooksAndThemes,
  VALID_TRAINER_LOOK_IDS,
} from '@rogue/core';
import {
  ACTION_ID,
  count,
  record,
  textId,
  validMon,
  type ActionOutcome,
  type AiBattleTelemetry,
  type BattleFormat,
  type CampaignId,
  type HallOfFameChampion,
  type HallOfFameChampionSummary,
  type HubUpgradeId,
  type LeaderboardEntry,
  type PlayerProfile,
  type RouteWildSpot,
  type RunState,
  type TownDistrictId,
  type TownStyleId,
  type UiThemeId,
  type VictoryLapDifficulty,
  type VictoryLapRankEntry,
} from '@rogue/shared';

export interface CloudSyncBridge {
  onLeaderboardEntry?: (entry: LeaderboardEntry) => void;
  onHallOfFameChampion?: (champion: HallOfFameChampion) => void;
  onVictoryLapResult?: (entry: VictoryLapRankEntry) => void;
  onProfileRename?: (profileId: string, nickname: string) => void;
  onAiTelemetry?: (telemetry: AiBattleTelemetry) => void;
}
import { isAsyncFunction, randomBytesHex, sha256Hex, timingSafeEqualStr } from './cryptoCompat.js';
import {
  generateTransferCode,
  hashTransferCode,
  normalizeTransferCode,
  TRANSFER_CODE_TTL_MS,
} from './saveSecurity.js';

const RECEIPTS_PER_PROFILE = 128;
export const ROUTE_REROLL = 'runs/route-reroll-wild';

export type RouteRerollRecord = {
  receiptSeq: number;
  runId: string;
  stage: number;
  nodeId: string;
  rollCount: number;
  targetType: string;
  newSpot: RouteWildSpot;
};

export type FinalActionOutcome = Exclude<ActionOutcome, 'STALE'>;

export type ActionReceiptRow = {
  seq: number;
  profileId: string;
  actionId: string;
  action: string;
  requestHash: string | null;
  outcome: FinalActionOutcome;
  resultCode: string | null;
};

export type TransferCodeRow = {
  codeHash: string;
  profileId: string;
  expiresAt: number;
  createdAt: number;
};

export interface EngineSnapshot {
  version: 1;
  profiles: Record<string, PlayerProfile>;
  tokens: Record<string, string>;
  runs: Record<string, RunState>;
  leaderboard: LeaderboardEntry[];
  hofChampions: HallOfFameChampion[];
  victoryLapRankings: VictoryLapRankEntry[];
  transferCodes: TransferCodeRow[];
  actionRevisions: Record<string, string>;
  actionReceipts: ActionReceiptRow[];
  routeRerolls: RouteRerollRecord[];
  nextReceiptSeq: number;
}

export interface GameEnginePersistence {
  load(): EngineSnapshot | null;
  save(snapshot: EngineSnapshot): void;
}

export function validRerollSpot(spot: unknown, roll: number): spot is RouteWildSpot {
  if (!record(spot) || spot.isRare !== true) return false;
  const mon = spot.mon as RouteWildSpot['mon'];
  return validMon(mon) && spot.id === `wild_reroll_${roll}_${mon.speciesId}`;
}

export type SyncWork<T> = () => T & (T extends PromiseLike<unknown> ? never : unknown);

export function requireSync(work: Function) {
  if (isAsyncFunction(work)) throw new TypeError('Transactions require synchronous work');
}

export function runSync<T>(work: SyncWork<T>): T {
  requireSync(work);
  const value = work();
  if (value != null && typeof (value as { then?: unknown }).then === 'function') {
    throw new TypeError('Transaction returned a thenable');
  }
  return value;
}

export function normalizeProfile(p: PlayerProfile): PlayerProfile {
  const legacySafariBalls =
    typeof p.safariBalls === 'number' && Number.isFinite(p.safariBalls)
      ? Math.max(0, Math.min(20, p.safariBalls))
      : 3;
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

  const needsCardRefund = !p.cardSuppliesRefunded;
  const cardSuppliesRefund = needsCardRefund ? computeLegacyCardSuppliesRefund(p.unlockedCardIds) : 0;

  const equippedFrameId = p.equippedFrameId || 'classic_mint';
  const rawUnlockedFrames = Array.isArray(p.unlockedFrameIds)
    ? [...p.unlockedFrameIds]
    : ['classic_mint', 'pokeball_ring'];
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

function emptySnapshot(): EngineSnapshot {
  return {
    version: 1,
    profiles: {},
    tokens: {},
    runs: {},
    leaderboard: [],
    hofChampions: [],
    victoryLapRankings: [],
    transferCodes: [],
    actionRevisions: {},
    actionReceipts: [],
    routeRerolls: [],
    nextReceiptSeq: 1,
  };
}

export class LocalActionLedger {
  constructor(private readonly store: LocalProfileStore) {}

  revision(owner: string): string {
    const cur = this.store._state.actionRevisions[owner];
    if (cur) return cur;
    const created = randomBytesHex(16);
    this.store._state.actionRevisions[owner] = created;
    this.store._markDirty();
    return created;
  }

  advance(owner: string): string {
    const revision = randomBytesHex(16);
    this.store._state.actionRevisions[owner] = revision;
    this.store._markDirty();
    return revision;
  }

  replaceArchive(owner: string): string {
    const removedSeqs = new Set<number>();
    this.store._state.actionReceipts = this.store._state.actionReceipts.filter((r) => {
      if (r.profileId === owner) {
        removedSeqs.add(r.seq);
        return false;
      }
      return true;
    });
    if (removedSeqs.size > 0) {
      this.store._state.routeRerolls = this.store._state.routeRerolls.filter((rr) => !removedSeqs.has(rr.receiptSeq));
    }
    return this.advance(owner);
  }

  find(owner: string, key: string): {
    action: string;
    request_hash: string | null;
    outcome: FinalActionOutcome;
    result_code: string | null;
  } | undefined {
    const row = this.store._state.actionReceipts.find((r) => r.profileId === owner && r.actionId === key);
    if (!row) return undefined;
    return {
      action: row.action,
      request_hash: row.requestHash,
      outcome: row.outcome,
      result_code: row.resultCode,
    };
  }

  record(
    owner: string,
    key: string,
    action: string,
    hash: string | null,
    outcome: FinalActionOutcome,
    result?: string
  ): string {
    if (this.store._state.actionReceipts.some((r) => r.profileId === owner && r.actionId === key)) {
      throw new Error(`Duplicate action receipt (${owner}, ${key})`);
    }
    const seq = this.store._state.nextReceiptSeq++;
    this.store._state.actionReceipts.push({
      seq,
      profileId: owner,
      actionId: key,
      action,
      requestHash: hash,
      outcome,
      resultCode: result ?? null,
    });
    // Prune older receipts beyond RECEIPTS_PER_PROFILE per profile
    const ownerReceipts = this.store._state.actionReceipts
      .filter((r) => r.profileId === owner)
      .sort((a, b) => b.seq - a.seq);
    if (ownerReceipts.length > RECEIPTS_PER_PROFILE) {
      const evictSeqs = new Set(ownerReceipts.slice(RECEIPTS_PER_PROFILE).map((r) => r.seq));
      this.store._state.actionReceipts = this.store._state.actionReceipts.filter((r) => !evictSeqs.has(r.seq));
      this.store._state.routeRerolls = this.store._state.routeRerolls.filter((rr) => !evictSeqs.has(rr.receiptSeq));
    }
    return this.advance(owner);
  }

  saveRouteReroll(
    owner: string,
    key: string,
    result: Omit<RouteRerollRecord, 'receiptSeq'>
  ): void {
    const receipt = this.store._state.actionReceipts.find(
      (r) => r.profileId === owner && r.actionId === key && r.action === ROUTE_REROLL && r.outcome === 'APPLIED'
    );
    if (!receipt) throw new Error('Missing applied route reroll receipt');
    this.store._state.routeRerolls.push({
      receiptSeq: receipt.seq,
      ...structuredClone(result),
    });
    this.store._markDirty();
  }

  routeRerolls(
    run: RunState,
    validTypes: ReadonlySet<string>
  ): Array<Omit<RouteRerollRecord, 'receiptSeq'> & { actionRef: string }> {
    const { profileId, id: runId, stage, activeNodeId: nodeId, routeRerollCount: rolls } = run;
    if (
      !nodeId ||
      run.status !== 'ACTIVE' ||
      run.victoryLap?.active ||
      !count(rolls) ||
      !rolls ||
      run.completedNodeIds.includes(nodeId) ||
      !run.nodes.some((n) => n.id === nodeId && n.roomType === 'ROUTE')
    ) {
      return [];
    }
    const consumed = run.routeProgressByNode?.[nodeId]?.consumedSpotIds ?? [];
    if (!Array.isArray(consumed)) return [];

    const receiptBySeq = new Map<number, ActionReceiptRow>();
    for (const r of this.store._state.actionReceipts) {
      if (r.profileId === profileId && r.action === ROUTE_REROLL && r.outcome === 'APPLIED') {
        receiptBySeq.set(r.seq, r);
      }
    }

    const matching = this.store._state.routeRerolls
      .filter((s) => {
        if (!receiptBySeq.has(s.receiptSeq)) return false;
        return (
          s.runId === runId &&
          s.stage === stage &&
          s.nodeId === nodeId &&
          s.rollCount >= 1 &&
          s.rollCount <= rolls
        );
      })
      .sort((a, b) => a.rollCount - b.rollCount);

    const out: Array<Omit<RouteRerollRecord, 'receiptSeq'> & { actionRef: string }> = [];
    for (const row of matching) {
      const receipt = receiptBySeq.get(row.receiptSeq);
      if (!receipt) continue;
      const key = receipt.actionId;
      if (
        !textId(key) ||
        !ACTION_ID.test(key) ||
        !count(row.rollCount) ||
        !textId(row.targetType) ||
        !validTypes.has(row.targetType)
      ) {
        continue;
      }
      if (!validRerollSpot(row.newSpot, row.rollCount) || consumed.includes(row.newSpot.id)) continue;
      const actionRef = sha256Hex(JSON.stringify([profileId, key]));
      out.push({
        actionRef,
        runId: row.runId,
        stage: row.stage,
        nodeId: row.nodeId,
        rollCount: row.rollCount,
        targetType: row.targetType,
        newSpot: structuredClone(row.newSpot),
      });
    }
    return out;
  }

  /** Atomic savepoint rollback on business refusal without losing outer transaction. */
  business<T>(work: SyncWork<T>): T {
    const savepoint = structuredClone(this.store._state);
    try {
      return runSync(work);
    } catch (error) {
      this.store._state = savepoint;
      throw error;
    }
  }
}

export class LocalProfileStore {
  /** @internal */
  _state: EngineSnapshot;
  private inTx = false;
  private dirty = false;
  private persistence?: GameEnginePersistence;
  private cloudBridge?: CloudSyncBridge;
  private pendingBridgeCalls: Array<() => void> = [];
  private changeListeners = new Set<(snapshot: EngineSnapshot) => void>();
  readonly actions: LocalActionLedger;

  constructor(persistence?: GameEnginePersistence, cloudBridge?: CloudSyncBridge) {
    this.persistence = persistence;
    this.cloudBridge = cloudBridge;
    const loaded = persistence?.load();
    this._state = loaded ? this.hydrateSnapshot(loaded) : emptySnapshot();
    this.actions = new LocalActionLedger(this);
  }

  setCloudBridge(bridge?: CloudSyncBridge): void {
    this.cloudBridge = bridge;
  }

  /** @internal */
  _enqueueBridge(fn: () => void): void {
    if (this.inTx) {
      this.pendingBridgeCalls.push(fn);
    } else {
      try {
        fn();
      } catch {
        // isolate cloud bridge failures from local gameplay
      }
    }
  }

  emitAiTelemetry(telemetry: AiBattleTelemetry | undefined): void {
    if (!telemetry) return;
    const snap = structuredClone(telemetry);
    this._enqueueBridge(() => this.cloudBridge?.onAiTelemetry?.(snap));
  }

  private hydrateSnapshot(raw: EngineSnapshot): EngineSnapshot {
    const base = emptySnapshot();
    return {
      ...base,
      ...structuredClone(raw),
      profiles: raw.profiles ? structuredClone(raw.profiles) : {},
      tokens: raw.tokens ? { ...raw.tokens } : {},
      runs: raw.runs ? structuredClone(raw.runs) : {},
      leaderboard: Array.isArray(raw.leaderboard) ? structuredClone(raw.leaderboard) : [],
      hofChampions: Array.isArray(raw.hofChampions) ? structuredClone(raw.hofChampions) : [],
      victoryLapRankings: Array.isArray(raw.victoryLapRankings) ? structuredClone(raw.victoryLapRankings) : [],
      transferCodes: Array.isArray(raw.transferCodes) ? structuredClone(raw.transferCodes) : [],
      actionRevisions: raw.actionRevisions ? { ...raw.actionRevisions } : {},
      actionReceipts: Array.isArray(raw.actionReceipts) ? structuredClone(raw.actionReceipts) : [],
      routeRerolls: Array.isArray(raw.routeRerolls) ? structuredClone(raw.routeRerolls) : [],
      nextReceiptSeq: typeof raw.nextReceiptSeq === 'number' && raw.nextReceiptSeq >= 1 ? raw.nextReceiptSeq : 1,
    };
  }

  /** @internal */
  _markDirty() {
    this.dirty = true;
    if (!this.inTx) {
      this.flush();
    }
  }

  flush() {
    if (!this.dirty) return;
    this.dirty = false;
    const snap = structuredClone(this._state);
    this.persistence?.save(snap);
    for (const listener of this.changeListeners) {
      try {
        listener(snap);
      } catch {
        // isolate listener errors
      }
    }
  }

  onChange(listener: (snapshot: EngineSnapshot) => void): () => void {
    this.changeListeners.add(listener);
    return () => {
      this.changeListeners.delete(listener);
    };
  }

  exportSnapshot(): EngineSnapshot {
    return structuredClone(this._state);
  }

  replaceFromSnapshot(snapshot: EngineSnapshot): void {
    const hydrated = this.hydrateSnapshot(snapshot);
    // Preserve in-memory cloud Hall of Fame matchmaking pool (foreign champions)
    // across compact localStorage cross-tab syncs so Victory Lap opponents stay hydrated.
    const nextIds = new Set(hydrated.hofChampions.map((c) => c.id));
    for (const existing of this._state.hofChampions) {
      if (!hydrated.profiles[existing.profileId] && !nextIds.has(existing.id)) {
        hydrated.hofChampions.push(existing);
        nextIds.add(existing.id);
      }
    }
    this._state = hydrated;
    this.dirty = false;
  }

  /** Atomically imports a cloud-pulled or redeemed profile + active run + auth token. */
  importCloudSave(profile: PlayerProfile, activeRun: RunState | null, token?: string): {
    profile: PlayerProfile;
    token: string;
    revision: string;
  } {
    return this.runInTransaction(() => {
      const saved = this.saveProfile(profile);
      if (token && token.length >= 16) {
        this._state.tokens[saved.id] = token;
      }
      const effectiveToken = this.getOrCreateToken(saved.id);
      if (activeRun && typeof activeRun === 'object') {
        this.saveRun({ ...structuredClone(activeRun), profileId: saved.id });
      } else {
        this.clearRun(saved.id);
      }
      const revision = this.actions.replaceArchive(saved.id);
      return { profile: saved, token: effectiveToken, revision };
    });
  }

  /** Updates the in-memory cache of cloud Hall of Fame champions (used by Victory Lap matchmaking). */
  setCachedHallOfFamePool(champions: HallOfFameChampion[]): void {
    if (!Array.isArray(champions)) return;
    const byId = new Map<string, HallOfFameChampion>();
    for (const existing of this._state.hofChampions) {
      byId.set(existing.id, existing);
    }
    for (const incoming of champions) {
      if (incoming && typeof incoming.id === 'string') {
        const cloned = structuredClone(incoming);
        if (typeof cloned.isActivePool !== 'boolean') cloned.isActivePool = true;
        if (typeof cloned.clearedAt !== 'string' || !cloned.clearedAt) {
          cloned.clearedAt = new Date().toISOString();
        }
        byId.set(incoming.id, cloned);
      }
    }
    this._state.hofChampions = Array.from(byId.values());
    // Intentionally keep the cloud matchmaking pool in RAM only (do not dirty localStorage)
  }

  createGuest(nickname?: string): PlayerProfile {
    const id = `guest_${randomBytesHex(6)}`;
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
    return this.runInTransaction(() => {
      const saved = this.saveProfile(profile);
      this.getOrCreateToken(saved.id);
      return saved;
    });
  }

  runInTransaction<T>(fn: SyncWork<T>): T {
    if (this.inTx) return runSync(fn);
    const snapshotBefore = structuredClone(this._state);
    this.inTx = true;
    this.dirty = false;
    this.pendingBridgeCalls = [];
    try {
      const result = runSync(fn);
      const calls = this.pendingBridgeCalls;
      this.pendingBridgeCalls = [];
      this.inTx = false;
      this.flush();
      for (const call of calls) {
        try {
          call();
        } catch {
          // isolate cloud bridge errors
        }
      }
      return result;
    } catch (err) {
      this._state = snapshotBefore;
      this.pendingBridgeCalls = [];
      this.inTx = false;
      this.dirty = false;
      throw err;
    }
  }

  hasProfile(profileId: string): boolean {
    return Object.prototype.hasOwnProperty.call(this._state.profiles, profileId);
  }

  hasToken(profileId: string): boolean {
    return typeof this._state.tokens[profileId] === 'string' && this._state.tokens[profileId].length > 0;
  }

  getOrCreateToken(profileId: string): string {
    const existing = this._state.tokens[profileId];
    if (existing) return existing;
    const token = randomBytesHex(24);
    this._state.tokens[profileId] = token;
    this._markDirty();
    return token;
  }

  verifyToken(profileId: string, provided?: string): boolean {
    if (!provided) return false;
    const expected = this._state.tokens[profileId];
    if (!expected) return false;
    return timingSafeEqualStr(expected, provided);
  }

  getProfileIdByToken(provided?: string): string | null {
    if (!provided || provided.length < 16) return null;
    for (const [profileId, token] of Object.entries(this._state.tokens)) {
      if (timingSafeEqualStr(token, provided)) return profileId;
    }
    return null;
  }

  checkpointWal(_mode: 'PASSIVE' | 'TRUNCATE' = 'PASSIVE'): void {
    this.flush();
  }

  get(id: string): PlayerProfile | null {
    const raw = this._state.profiles[id];
    if (!raw) return null;
    const clonedRaw = structuredClone(raw);
    const normalized = normalizeProfile(clonedRaw);
    if (!clonedRaw.cardSuppliesRefunded) {
      this._state.profiles[normalized.id] = structuredClone(normalized);
      this._markDirty();
    }
    const field = normalized.safariOverworld;
    if (field && typeof field === 'object' && !Array.isArray(field) && !Object.hasOwn(field, 'area')) {
      field.area = 'grass';
    }
    return normalized;
  }

  saveProfile(profile: PlayerProfile): PlayerProfile {
    const normalized = normalizeProfile({
      ...JSON.parse(JSON.stringify(profile)),
      updatedAt: new Date().toISOString(),
    });
    const persisted = JSON.parse(JSON.stringify(normalized)) as PlayerProfile;
    this._state.profiles[persisted.id] = persisted;
    this._markDirty();
    return structuredClone(persisted);
  }

  addMoney(id: string, delta: number): PlayerProfile | null {
    const profile = this.get(id);
    if (!profile) return null;
    profile.money = Math.max(0, profile.money + delta);
    return this.saveProfile(profile);
  }

  getActiveRun(profileId: string): RunState | null {
    const raw = this._state.runs[profileId];
    if (!raw) return null;
    const run = structuredClone(raw);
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
    const persisted = JSON.parse(JSON.stringify(run)) as RunState;
    this._state.runs[persisted.profileId] = persisted;
    this._markDirty();
    return run;
  }

  clearRun(profileId: string): void {
    if (Object.prototype.hasOwnProperty.call(this._state.runs, profileId)) {
      delete this._state.runs[profileId];
      this._markDirty();
    }
  }

  addLeaderboardEntry(entry: Omit<LeaderboardEntry, 'id'>): LeaderboardEntry {
    const full: LeaderboardEntry = {
      ...structuredClone(entry),
      id: `lb_${randomBytesHex(5)}`,
    };
    this._state.leaderboard.push(full);
    this._markDirty();
    const copy = structuredClone(full);
    this._enqueueBridge(() => this.cloudBridge?.onLeaderboardEntry?.(copy));
    return copy;
  }

  getLeaderboard(
    campaignId?: CampaignId,
    difficulty?: VictoryLapDifficulty,
    battleFormat?: BattleFormat
  ): LeaderboardEntry[] {
    return this._state.leaderboard
      .filter((entry) => {
        const diff = entry.difficulty ?? 'AVERAGE';
        if (difficulty) {
          if (diff !== difficulty) return false;
        } else if (diff !== 'AVERAGE' && diff !== 'BRUTAL') {
          return false;
        }
        if (campaignId && entry.campaignId !== campaignId) return false;
        if (battleFormat && (entry.battleFormat ?? 'SINGLES') !== battleFormat) return false;
        return true;
      })
      .sort((a, b) => b.score - a.score || a.finishedAt.localeCompare(b.finishedAt))
      .slice(0, 30)
      .map((e) => structuredClone(e));
  }

  getProfileLeaderboard(
    profileId: string,
    difficulty?: VictoryLapDifficulty,
    campaignId?: CampaignId,
    limit = 30,
    battleFormat?: BattleFormat
  ): LeaderboardEntry[] {
    return this._state.leaderboard
      .filter((entry) => {
        if (entry.profileId !== profileId) return false;
        if (difficulty && (entry.difficulty ?? 'AVERAGE') !== difficulty) return false;
        if (campaignId && entry.campaignId !== campaignId) return false;
        if (battleFormat && (entry.battleFormat ?? 'SINGLES') !== battleFormat) return false;
        return true;
      })
      .sort((a, b) => b.score - a.score || b.finishedAt.localeCompare(a.finishedAt))
      .slice(0, limit)
      .map((e) => structuredClone(e));
  }

  recordHallOfFameChampion(
    input: Omit<HallOfFameChampion, 'id' | 'isActivePool'>,
    opts?: { activePoolCap?: number; legendLockCap?: number }
  ): HallOfFameChampion {
    return this.runInTransaction(() => {
      const id = `hof_${randomBytesHex(6)}`;
      const full: HallOfFameChampion = {
        ...structuredClone(input),
        id,
        isActivePool: true,
      };
      for (const champ of this._state.hofChampions) {
        if (champ.profileId === full.profileId && champ.difficulty === full.difficulty && champ.isActivePool) {
          champ.isActivePool = false;
        }
      }
      this._state.hofChampions.push(full);

      const archived = this._state.hofChampions
        .filter((c) => c.profileId === full.profileId && c.difficulty === full.difficulty && !c.isActivePool)
        .sort((a, b) => b.clearedAt.localeCompare(a.clearedAt));
      if (archived.length > 5) {
        const dropIds = new Set(archived.slice(5).map((c) => c.id));
        this._state.hofChampions = this._state.hofChampions.filter((c) => !dropIds.has(c.id));
      }

      this.enforceActivePoolLimit(
        full.difficulty,
        opts?.activePoolCap ?? 60,
        opts?.legendLockCap ?? 20
      );
      this._markDirty();
      const copy = structuredClone(full);
      this._enqueueBridge(() => this.cloudBridge?.onHallOfFameChampion?.(copy));
      return copy;
    });
  }

  enforceActivePoolLimit(
    difficulty: VictoryLapDifficulty,
    activePoolCap = 60,
    legendLockCap = 20
  ): void {
    const topLegendProfileIds = new Set(
      this._state.victoryLapRankings
        .filter((r) => r.difficulty === difficulty)
        .sort((a, b) => b.bestStreak - a.bestStreak || b.score - a.score || a.achievedAt.localeCompare(b.achievedAt))
        .slice(0, legendLockCap)
        .map((r) => r.profileId)
    );

    const active = this._state.hofChampions
      .filter((c) => c.difficulty === difficulty && c.isActivePool)
      .sort((a, b) => b.clearedAt.localeCompare(a.clearedAt));
    if (active.length <= activePoolCap) return;

    const locked: HallOfFameChampion[] = [];
    const fresh: HallOfFameChampion[] = [];
    for (const champ of active) {
      if (topLegendProfileIds.has(champ.profileId) && locked.length < legendLockCap) {
        locked.push(champ);
      } else {
        fresh.push(champ);
      }
    }
    const freshQuota = Math.max(0, activePoolCap - locked.length);
    for (const evict of fresh.slice(freshQuota)) {
      evict.isActivePool = false;
    }
    this._markDirty();
  }

  recordVictoryLapResult(
    entry: Omit<VictoryLapRankEntry, 'id'>,
    opts?: { activePoolCap?: number; legendLockCap?: number }
  ): { rankEntry: VictoryLapRankEntry; isNewBest: boolean; previousBest: number } {
    return this.runInTransaction(() => {
      const champ = this._state.hofChampions.find((c) => c.id === entry.championId);
      if (champ && entry.bestStreak > (champ.bestStreak ?? 0)) {
        champ.bestStreak = entry.bestStreak;
      }

      const entryFormat: BattleFormat = entry.battleFormat === 'DOUBLES' ? 'DOUBLES' : 'SINGLES';
      const existingIdx = this._state.victoryLapRankings.findIndex(
        (r) =>
          r.profileId === entry.profileId &&
          r.difficulty === entry.difficulty &&
          (r.battleFormat ?? 'SINGLES') === entryFormat
      );
      const existing = existingIdx >= 0 ? this._state.victoryLapRankings[existingIdx] : undefined;
      const previousBest = existing?.bestStreak ?? 0;
      const prevScore = existing?.score ?? 0;
      const isNewBest =
        !existing ||
        entry.bestStreak > previousBest ||
        (entry.bestStreak === previousBest && entry.score > prevScore);

      if (isNewBest) {
        const id = existing?.id ?? `vlr_${randomBytesHex(6)}`;
        const full: VictoryLapRankEntry = { ...structuredClone(entry), id };
        if (existingIdx >= 0) {
          this._state.victoryLapRankings[existingIdx] = full;
        } else {
          this._state.victoryLapRankings.push(full);
        }
        this.enforceActivePoolLimit(
          entry.difficulty,
          opts?.activePoolCap ?? 60,
          opts?.legendLockCap ?? 20
        );
        this._markDirty();
        const copy = structuredClone(full);
        this._enqueueBridge(() => this.cloudBridge?.onVictoryLapResult?.(copy));
        return { rankEntry: copy, isNewBest: entry.bestStreak > previousBest, previousBest };
      }

      this._markDirty();
      return {
        rankEntry: structuredClone(existing ?? { ...entry, id: `vlr_${randomBytesHex(6)}` }),
        isNewBest: false,
        previousBest,
      };
    });
  }

  getActiveHallOfFameChampions(
    difficulty?: VictoryLapDifficulty,
    battleFormat?: BattleFormat
  ): HallOfFameChampion[] {
    return this._state.hofChampions
      .filter(
        (c) =>
          c.isActivePool &&
          (!difficulty || c.difficulty === difficulty) &&
          (!battleFormat || (c.battleFormat ?? 'SINGLES') === battleFormat)
      )
      .sort((a, b) => b.clearedAt.localeCompare(a.clearedAt))
      .map((c) => structuredClone(c));
  }

  getActiveHallOfFameSummaries(
    difficulty?: VictoryLapDifficulty,
    limit = 60,
    battleFormat?: BattleFormat
  ): HallOfFameChampionSummary[] {
    return this.getActiveHallOfFameChampions(difficulty, battleFormat)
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
    return this._state.hofChampions
      .filter((c) => c.profileId === profileId && (!excludeChampionId || c.id !== excludeChampionId))
      .sort((a, b) => b.clearedAt.localeCompare(a.clearedAt))
      .slice(0, 20)
      .map((c) => structuredClone(c));
  }

  getHallOfFameChampionById(id: string): HallOfFameChampion | null {
    const found = this._state.hofChampions.find((c) => c.id === id);
    return found ? structuredClone(found) : null;
  }

  getVictoryLapLeaderboard(
    difficulty: VictoryLapDifficulty,
    limit = 50,
    battleFormat?: BattleFormat
  ): VictoryLapRankEntry[] {
    return this._state.victoryLapRankings
      .filter(
        (r) =>
          r.difficulty === difficulty &&
          (!battleFormat || (r.battleFormat ?? 'SINGLES') === battleFormat)
      )
      .sort((a, b) => b.bestStreak - a.bestStreak || b.score - a.score || a.achievedAt.localeCompare(b.achievedAt))
      .slice(0, limit)
      .map((r) => structuredClone(r));
  }

  syncProfileIdentityToHallOfFame(profile: PlayerProfile): void {
    this.runInTransaction(() => {
      for (const c of this._state.hofChampions) {
        if (c.profileId === profile.id) c.nickname = profile.nickname;
      }
      for (const r of this._state.victoryLapRankings) {
        if (r.profileId === profile.id) r.nickname = profile.nickname;
      }
      for (const l of this._state.leaderboard) {
        if (l.profileId === profile.id) l.nickname = profile.nickname;
      }
      this._markDirty();
      const pid = profile.id;
      const nick = profile.nickname;
      this._enqueueBridge(() => this.cloudBridge?.onProfileRename?.(pid, nick));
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
      this._state.transferCodes = this._state.transferCodes.filter(
        (row) => row.expiresAt > now && row.profileId !== profileId
      );
      this._state.transferCodes.push({
        codeHash,
        profileId,
        expiresAt: expiresAtMs,
        createdAt: now,
      });
      this._markDirty();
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
    const idx = this._state.transferCodes.findIndex((r) => r.codeHash === codeHash);
    if (idx < 0) return null;
    const row = this._state.transferCodes[idx];
    if (row.expiresAt <= now) {
      this._state.transferCodes.splice(idx, 1);
      this._markDirty();
      return null;
    }
    return {
      profileId: row.profileId,
      expiresAt: new Date(row.expiresAt).toISOString(),
    };
  }

  consumeTransferCode(rawCode: string): { profileId: string } | null {
    const normalized = normalizeTransferCode(rawCode);
    if (!normalized) return null;
    const codeHash = hashTransferCode(normalized);
    const now = Date.now();
    return this.runInTransaction(() => {
      const idx = this._state.transferCodes.findIndex((r) => r.codeHash === codeHash);
      if (idx < 0) return null;
      const row = this._state.transferCodes[idx];
      this._state.transferCodes.splice(idx, 1);
      this._markDirty();
      if (row.expiresAt <= now) return null;
      return { profileId: row.profileId };
    });
  }

  saveRunAndProfile(run: RunState, profile: PlayerProfile): void {
    this.runInTransaction(() => {
      this.saveRun(run);
      this.saveProfile(profile);
    });
  }

  close(): void {
    this.flush();
  }
}
