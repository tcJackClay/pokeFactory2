import { ACTION_PROTOCOL } from '@rogue/shared';
import { registerActions } from './actions.js';
import { randomBytesHex, randomInt } from './cryptoCompat.js';
import { LocalApp } from './router.js';
import { insertSafariEntry } from './safariPool.js';
import {
  checkAndMarkPartnerFainted, distinctMembers, isInitialStarter,
  matchesPcSelection, memberChanged, validPartnerTransition,
} from './partnerIdentity.js';
import { acceptsBattleFaints, countBattleFaints } from './battleFaints.js';
import {
  applyContestReservation, contestChanged, contestClaimError, contestConflict, legacyBasis,
  hasReservedBattle, reserveContestBattle,
} from './contestCheckpoint.js';
import {
  isEvolutionBlockedByUniqueMeta,
  matchesPartyOrder,
  validContest,
  type BattleFormat,
  type ContestBattle,
} from '@rogue/shared';
import {
  getAbilityZh,
  getMoveZh,
  getPokedexVariantByKey,
  getSpeciesLevelUpLearnset,
  getSpeciesZh,
  getTypeZh,
  POKEDEX_VARIANTS,
  resolveLocalTrainerSpriteKey,
  TRAINERS,
} from '@rogue/assets';
import {
  applyExpGain,
  applyRareCandyLevelUp,
  calcMaxHp,
  canReachKantoOriginSpecies,
  canSpeciesLearnMove,
  changeRogueMonForm,
  createEncounterRng,
  createRogueMon,
  createRunLegendaryPlan,
  createRunTrainerPlan,
  createShedinjaClone,
  evolveRogueMon,
  expForLevel,
  expandRouteEcologyTypes,
  generateGameshowQuizSuite,
  generateRentalParty,
  generateStarterTriangle,
  generateTrainerEncounter,
  generateWildEncounter,
  getBaseEggSpeciesId,
  getDexMoveSummary,
  getDexSpeciesById,
  getEffectiveLevelUpLearnset,
  getEffectiveSpeciesAbilities,
  getEffectiveSpeciesBaseStats,
  getEffectiveSpeciesBst,
  getEffectiveSpeciesTypes,
  getEligibleEvolutionIds,
  getHubEvolutionOptions,
  getItemEvolutionsForMon,
  getMonPendingEvoIds,
  getMonRelearnableMoves,
  getPatchModeMove,
  getSpeciesForwardLineageTypes,
  getSpeciesLineageIds,
  getSpeciesSelfAndPrevoIds,
  getSpeciesTutorMoves,
  isLegendaryOrMythicalSpecies,
  isReachableLevelEvolution,
  isSimBattleSpecies,
  learnOrReplaceMove,
  makeMoveSlot,
  pickEvilTeamForSeed,
  pickLabAdoptionPair,
  refreshPendingEvolutions,
  resolveHeldItemFormSpecies,
  rollSeasonalUniqueOffer,
  rollUniqueLabOffers,
  sanitizeUniqueMeta,
  syncHeldItemFormOnMon,
  syncKeldeoResoluteForm,
  tickUniqueLabOffersAfterRun,
} from '@rogue/battle-adapter';
import {
  ACHIEVEMENTS_CATALOG,
  ALL_ACHIEVEMENTS_CATALOG,
  MASTERY_ACHIEVEMENTS_CATALOG,
  advanceLevelOffsetAfterBattle,
  applyGameshowPrizeToRun,
  BAKERY_TREATS_CATALOG,
  BATTLE_ENHANCER_KEYS,
  BERRY_HELD_ITEMS,
  BERRY_MAX_PENDING_ROUNDS,
  BREEDER_EGG_GYMS_REQUIRED,
  BREEDER_EGG_NORMAL_PRICE,
  BREEDER_EGG_RARE_PRICE,
  buildHubMartCatalog,
  buildReststopShopItems,
  calculatePostRunHubLevelGain,
  calculatePostRunHubRewards,
  calculateRunScore,
  calculateRunScoreBreakdown,
  calculateTrainerRank,
  CAMPAIGNS_CATALOG,
  canUnlockCardByAchievement,
  CARD_FRAMES_CATALOG,
  CHARACTER_CARDS,
  CHARMS_CATALOG,
  CHRISTMAS_ACHIEVEMENT_ID,
  CHRISTMAS_BADGE_ID,
  CHRISTMAS_EVENT_END_MS,
  CHRISTMAS_EVENT_ID,
  CHRISTMAS_EVENT_MILESTONE_STAGES,
  CHRISTMAS_EVENT_REFRESH_COST,
  CHRISTMAS_EVENT_RUN_STAGES,
  CHRISTMAS_EVENT_STARTER_LEVEL,
  CHRISTMAS_EVENT_START_MS,
  CHRISTMAS_FRAME_ID,
  CHRISTMAS_THEME_ID,
  CHRISTMAS_TITLE_ID,
  CHRISTMAS_UNIQUE_CATALOG,
  CHRISTMAS_UNIQUE_TEMPLATE_ID_SET,
  getChristmasUniqueTemplate,
  isChristmasEventActive,
  isChristmasUniqueId,
  computeNextStageLevelOffset,
  computeQuestRewards,
  DUAL_EVO_TO_HELD_ITEM_ID,
  createEmptyHubBag,
  createInitialRunBag,
  createRunBagFromHubSnapshot,
  createRunSchedule,
  CURSES_CATALOG,
  DEFAULT_LEVEL_OFFSET_STEP,
  evaluateQuestUnlocks,
  EVO_ITEMS_CATALOG,
  FORM_CHANGE_ITEMS_CATALOG,
  GENERATIONS_CATALOG,
  generateStagePath,
  getAchievementById,
  getBerryYieldPerRound,
  getCampaignById,
  getCardFrameById,
  getCharacterCardById,
  getCharmCurseMeta,
  getDaycareExpShareRatio,
  getDaycareExpSlotCount,
  getEvoItemMeta,
  getGimmickRequirementForHeldItem,
  getHeldItemMeta,
  getHonorBadgeById,
  getHubShopDiscount,
  getHubStartMoneyBonus,
  getHubUpgradeById,
  getInitialLevelOffset,
  getLevelCapForStage,
  getGimmickConsumableMeta,
  getHeldItemZh,
  getMaxFlaskCharges,
  getMaxPartySize,
  getMegaStoneForSpecies,
  getMegaStonesForSpecies,
  getProgressSyncTargetLevel,
  getRareCandyAllowance,
  getRouteBerryTreeYield,
  getSafariMaxRoamers,
  getSafariRoamingEntries,
  getSelectableNodeIds,
  getShopPriceMultiplier,
  getSoftLevelCap,
  getTitleById,
  getTmOrTrMeta,
  getTownDistrictStatus,
  getTownDistrictById,
  getUniqueLabMaxLocked,
  getUniqueLabSlotCount,
  getUniqueLabUnlockedRarities,
  getUnlockedGimmicks,
  getWildCaptureBonusMult,
  getWildCountCharmDelta,
  getWildIvCharmDelta,
  getWildIvFloorBonus,
  getZCrystalForType,
  GMAX_CAPABLE_SPECIES,
  grantAchievementRewardsToProfile,
  hashSeed,
  hasHubUpgrade,
  hasOwnedPermanentRareHeldItem,
  hasSafariRadar,
  HELD_ITEMS_CATALOG,
  HONOR_BADGES_CATALOG,
  HUB_UPGRADES_CATALOG,
  isLeonDiscountEligibleItem,
  isPermanentRareHeldItem,
  NON_BERRY_HELD_ITEMS,
  pickStageHeldItem,
  RESTSTOP_SHOP_ITEMS,
  rollDarkDealOffering,
  rollGameshowPrizeTier,
  rollRandomInRunCurse,
  rollRunTrPool,
  isAllTownMaxed,
  isCampaignsUnlocked,
  isDoublesUnlocked,
  isGenerationsUnlocked,
  isHardDifficultyUnlocked,
  isHealingFlaskUnlocked,
  isLabDexRulesUnlocked,
  isRankedDifficulty,
  isTownDistrictUnlocked,
  isValidNatureName,
  MAX_LARGE_COIN_CASES,
  MAX_SMALL_COIN_CASES,
  RESTSTOP_DAYCARE_PHONE_PRICE,
  SAFARI_REFRESH_COST,
  SAFARI_SHOP_CATALOG,
  STEVEN_STARTER_HELD_POOL,
  SUPPLY_EXCHANGE_GOLD_RATE,
  TERA_SHARDS_CATALOG,
  TITLES_CATALOG,
  PERMANENT_TM_MOVE_IDS,
  buildTutorExcludeSet,
  TM_CATALOG,
  TOWN_ABILITY_CAPSULE_PRICE,
  TOWN_ABILITY_PATCH_PRICE,
  TOWN_DISTRICTS_CATALOG,
  TOWN_EMERGENCY_BERRY_PRICE,
  TOWN_MINT_PRICE,
  TOWN_STYLES_CATALOG,
  UNIQUE_LAB_REFRESH_COST,
  UNIQUE_LAB_SIGNALS_CATALOG,
  normalizeRankedDifficulty,
  normalizeVictoryLapDifficulty,
  classifyPcBoxBucket,
  getPcBoxBucketCapacity,
  getPcBoxBucketCounts,
  planPcDuplicateCleanup,
  resolveGenerationByVariantKey,
  resolveSafariThrowGrade,
  syncClaimedAchievementCosmetics,
  updateWildChainState,
  TRAINER_LOOKS_CATALOG,
  UI_THEMES_CATALOG,
  getTrainerLookById,
  getUiThemeById,
  isThemeUnlocked,
  isTownThemeId,
  normalizeUiThemeId,
  resolveEquippedTrainerSprite,
  syncProfileLooksAndThemes,
  type PcBoxBucket,
  type QuestEvalContext,
  type QuestTriggerEvent,
  type SafariSwipeSummary,
  type SafariThrowGrade,
  type SafariThrowGuardState,
} from '@rogue/core';

/** In-memory anti-abuse state for Safari throws (per profile). Not persisted on purpose. */
const safariThrowGuards = new Map<string, SafariThrowGuardState>();
import {
  contestBasis,
  MAX_BOSS_STAGES,
  PC_BOX_REGULAR_CAPACITY,
  STARTER_MON_LEVEL,
  type AchievementUnlockNotice,
  type GimmickChargeMap,
  type AdventureNode,
  type ApiHealthResponse,
  type BakeryTreatId,
  type ShopItemDefinition,
  type BattleGimmickId,
  type BattleReportRequest,
  type BattleSimWagerPreview,
  type DifficultyPreset,
  type DynamicUniqueOffer,
  type CampaignId,
  type CatchingContestData,
  type CatchingContestFieldState,
  type CompleteNodeRequest,
  type ContestChoice,
  type DarkDealOffer,
  type DaycarePhoneRequest,
  type EnterNodeResponse,
  type EquipItemRequest,
  type EvolveMonRequest,
  type FallenMonRecord,
  type GameshowRoundData,
  type GameshowSessionStatus,
  type GameshowSessionView,
  type GameshowTheme,
  type HideoutRaidData,
  type HoneyTreeData,
  type HubLevelGainEntry,
  type HubUpgradeId,
  type LearnMoveRequest,
  type PlayerProfile,
  type PokeballId,
  type PokeblockKind,
  type RelearnMoveRequest,
  type ReorderPartyRequest,
  type RogueMonInstance,
  type RouteBerryTree,
  type RouteExploreData,
  type RouteGroundItem,
  type RouteRandomanOffer,
  type RouteStepSyncRequest,
  type RouteTrainerSpot,
  type RouteWildSpot,
  type RunBag,
  type RunState,
  type SafariMonRecord,
  type SafariShopItemKind,
  type SafariWildPoolEntry,
  type SafariZoneArea,
  type ShopBuyRequest,
  type ShrineContractData,
  type SignScoutReport,
  type SyncPartyLevelRequest,
  type ToggleEvoPromptRequest,
  type StartRunRequest,
  type StatBlock,
  type UniqueMonMeta,
  type TownDistrictId,
  type TownPreRunSupplyId,
  type TownStyleId,
  type UiThemeId,
  type UseBagHealRequest,
  type UseTmRequest,
  type VictoryLapDifficulty,
} from '@rogue/shared';
import {
  getLocalAiRemoteConfig as getActiveAiRemoteConfig,
  getLocalAiTelemetrySummary as getAiTelemetrySummary,
  mergeAiHabitDelta,
  mergeRivalIntelDelta,
  recordLocalAiTelemetry,
} from './aiHelpers.js';
import { LocalProfileStore } from './storage.js';
import {
  applyVictoryLapPostWinHeal,
  buildHallOfFameChampionInput,
  getRunAppearanceSnapshot,
  pickNextVictoryLapOpponent,
  settleVictoryLapOutcome,
} from './victoryLap.js';
import {
  clampBattleMoneyDelta,
  createEphemeralSaveSigningSecret,
  PROFILE_ID_REGEX,
  sanitizeImportedProfile,
  sanitizeImportedRun,
  SAVE_SCHEMA_VERSION,
  signSaveExportPayload,
  verifySaveExportSignature,
} from './saveSecurity.js';

export interface LocalGameEngineOptions {
  signingSecret?: string;
  /** When true (browser local-first mode), accepts legacy server-exported JSON backups without requiring the old server's HMAC key. */
  localMode?: boolean;
}

const PROTECTED_FORM_OR_SIGNATURE_ITEMS = new Set([
  'redorb',
  'blueorb',
  'rustedsword',
  'rustedshield',
  'wellspringmask',
  'hearthflamemask',
  'cornerstonemask',
  'lightball',
  'thickclub',
  'adamantcrystal',
  'lustrousglobe',
  'griseouscore',
  'griseousorb',
  'souldew',
  'leek',
  'ultranecroziumz',
]);

export function equipEnemyGimmickGear(
  team: RogueMonInstance[],
  run: RunState,
  specialtyType?: string
): void {
  // Plan A: enemies only equip Mega Stones / Z-Crystals / G-Max / Tera when player enabled Enemy Gimmicks toggle
  if (!run.enemyGimmicksEnabled) return;
  const gm = run.enabledGimmicks ?? [];
  if (gm.length === 0 || team.length === 0) return;

  // Enforce 1-gimmick-per-Pokémon allocation so no enemy mon receives conflicting gimmick roles
  // (e.g., Ace holding Mega Stone AND assigned specialty Tera Type, or G-Max stacked on a Mega/Z carrier).
  const assignedIndices = new Set<number>();

  if (gm.includes('mega')) {
    let megaGiven = false;
    // Primal Orbs for Groudon / Kyogre (mirrors rogue_trainers.c:3297-3304)
    for (let i = 0; i < team.length; i++) {
      const m = team[i];
      if (m.speciesId === 'groudon') {
        m.item = 'Red Orb';
        assignedIndices.add(i);
        megaGiven = true;
      } else if (m.speciesId === 'kyogre') {
        m.item = 'Blue Orb';
        assignedIndices.add(i);
        megaGiven = true;
      }
    }
    if (!megaGiven) {
      for (let i = team.length - 1; i >= 0; i--) {
        const curItemKey = (team[i].item || '').toLowerCase().replace(/[^a-z0-9]/g, '');
        if (
          team[i].speciesId === 'rayquaza' &&
          (team[i].moves ?? []).some((mv) => mv.id === 'dragonascent') &&
          !getGimmickRequirementForHeldItem(curItemKey)
        ) {
          assignedIndices.add(i);
          megaGiven = true;
          break;
        }
        if (PROTECTED_FORM_OR_SIGNATURE_ITEMS.has(curItemKey)) continue;
        if (
          (team[i].speciesId === 'zygarde' || team[i].speciesId === 'zygarde10') &&
          team[i].ability !== 'Power Construct'
        ) {
          continue;
        }
        const stones = getMegaStonesForSpecies(team[i].speciesId);
        const stone =
          stones.length > 1
            ? stones[
                Math.abs(
                  `${run.seed ?? ''}:${run.stage}:${team[i].speciesId}:${i}`
                    .split('')
                    .reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) | 0, 7)
                ) % stones.length
              ]
            : stones[0] ?? getMegaStoneForSpecies(team[i].speciesId);
        if (stone) {
          team[i].item = stone.showdownName;
          assignedIndices.add(i);
          megaGiven = true;
          break;
        }
      }
    }
  }

  if (gm.includes('zmove')) {
    const ultraIdx = team.findIndex(
      (m, i) =>
        !assignedIndices.has(i) &&
        (m.speciesId === 'necrozmaduskmane' || m.speciesId === 'necrozmadawnwings')
    );
    if (ultraIdx >= 0) {
      team[ultraIdx].item = 'Ultranecrozium Z';
      assignedIndices.add(ultraIdx);
    } else {
      // Pick the last unassigned mon that does NOT hold a protected form/signature item or gimmick item
      let zIdx = -1;
      for (let i = team.length - 1; i >= 0; i--) {
        if (assignedIndices.has(i)) continue;
        const curItemKey = (team[i].item || '').toLowerCase().replace(/[^a-z0-9]/g, '');
        if (PROTECTED_FORM_OR_SIGNATURE_ITEMS.has(curItemKey)) continue;
        if (getGimmickRequirementForHeldItem(curItemKey)) continue;
        zIdx = i;
        break;
      }
      if (zIdx >= 0) {
        const zRecipient = team[zIdx];
        const damagingMoves = (zRecipient.moves ?? []).filter((m) => m.category !== 'Status' && m.basePower > 0);
        const sorted = [...damagingMoves].sort((a, b) => {
          const aScore = a.basePower * (zRecipient.types.includes(a.type) ? 1.5 : 1);
          const bScore = b.basePower * (zRecipient.types.includes(b.type) ? 1.5 : 1);
          return bScore - aScore;
        });
        const bestType = sorted[0]?.type || zRecipient.types[0] || 'Normal';
        const zc = getZCrystalForType(bestType);
        if (zc) {
          zRecipient.item = zc.showdownName;
          assignedIndices.add(zIdx);
        }
      }
    }
  }

  if (gm.includes('dynamax')) {
    // Assign Gigantamax factor to at most 1 dedicated unassigned G-Max-capable teammate (prefers Ace-side)
    for (let i = team.length - 1; i >= 0; i--) {
      if (assignedIndices.has(i)) continue;
      const m = team[i];
      if (m.speciesId === 'zacian' || m.speciesId === 'zamazenta' || m.speciesId === 'eternatus') {
        continue;
      }
      if (GMAX_CAPABLE_SPECIES.has(m.speciesId)) {
        m.gigantamax = true;
        assignedIndices.add(i);
        break;
      }
    }
  }

  if (gm.includes('tera')) {
    // Pick the last unassigned mon that is Gen-9 Tera legal (not holding a Mega Stone / Primal Orb / Z-Crystal)
    let teraIdx = -1;
    for (let i = team.length - 1; i >= 0; i--) {
      if (assignedIndices.has(i)) continue;
      if (getGimmickRequirementForHeldItem(team[i].item)) continue;
      teraIdx = i;
      break;
    }
    if (teraIdx >= 0) {
      const teraCarrier = team[teraIdx];
      if (!teraCarrier.teraType) {
        teraCarrier.teraType = specialtyType || teraCarrier.types[0] || 'Normal';
      }
      // Authentic GBA rogue_trainers.c:3348-3352: avoid Black Sludge on non-Poison Tera mon
      if (teraCarrier.item === 'Black Sludge' && teraCarrier.teraType !== 'Poison') {
        teraCarrier.item = 'Leftovers';
      }
      assignedIndices.add(teraIdx);
    }
  }
}

export async function createLocalGameEngine(
  store: LocalProfileStore,
  options: string | LocalGameEngineOptions = {},
  _quiet = false
): Promise<LocalApp> {
  const opts: LocalGameEngineOptions =
    typeof options === 'string' ? { signingSecret: options, localMode: false } : options;
  const SAVE_SIGNING_SECRET = opts.signingSecret || createEphemeralSaveSigningSecret();
  const LOCAL_MODE = Boolean(opts.localMode);
  const app = new LocalApp();
  const recordAiBattleTelemetry = (t: Parameters<typeof recordLocalAiTelemetry>[0]) => {
    recordLocalAiTelemetry(t);
    store.emitAiTelemetry(t);
  };

function sumIvs(ivs: RogueMonInstance['ivs']): number {
  return ivs.hp + ivs.atk + ivs.def + ivs.spa + ivs.spd + ivs.spe;
}

function resolveExoticTemplateId(uniqueMeta?: UniqueMonMeta): string | undefined {
  if (!uniqueMeta || uniqueMeta.rarity !== 'EXOTIC') return undefined;
  if (typeof uniqueMeta.exoticTemplateId === 'string' && uniqueMeta.exoticTemplateId) {
    if (isChristmasUniqueId(uniqueMeta.exoticTemplateId)) return undefined;
    return uniqueMeta.exoticTemplateId;
  }
  const uid = typeof uniqueMeta.uniqueId === 'string' ? uniqueMeta.uniqueId : '';
  if (!uid || isChristmasUniqueId(uid)) return undefined;
  const matched = UNIQUE_LAB_SIGNALS_CATALOG.find((s) => uid.startsWith(s.id));
  return matched?.id;
}

function syncExoticCollectionOnProfile(
  profile: PlayerProfile,
  rec: { uniqueMeta?: UniqueMonMeta; shiny?: boolean }
): void {
  const tplId = resolveExoticTemplateId(rec.uniqueMeta);
  if (!tplId) return;
  if (rec.shiny) {
    const set = new Set(profile.collectedShinyExoticIds ?? []);
    set.add(tplId);
    profile.collectedShinyExoticIds = Array.from(set);
  } else {
    const set = new Set(profile.collectedExoticIds ?? []);
    set.add(tplId);
    profile.collectedExoticIds = Array.from(set);
  }
}

function getEffectiveExoticCollection(profile: PlayerProfile): {
  collectedExoticIds: string[];
  collectedShinyExoticIds: string[];
} {
  const normSet = new Set(profile.collectedExoticIds ?? []);
  const shinySet = new Set(profile.collectedShinyExoticIds ?? []);
  for (const m of profile.safariMons ?? []) {
    const tplId = resolveExoticTemplateId(m.uniqueMeta);
    if (!tplId) continue;
    if (m.shiny) shinySet.add(tplId);
    else normSet.add(tplId);
  }
  for (const w of profile.safariWildPool ?? []) {
    const tplId = resolveExoticTemplateId(w.uniqueMeta);
    if (!tplId) continue;
    if (w.shiny) shinySet.add(tplId);
    else normSet.add(tplId);
  }
  const collectedExoticIds = Array.from(normSet);
  const collectedShinyExoticIds = Array.from(shinySet);
  profile.collectedExoticIds = collectedExoticIds;
  profile.collectedShinyExoticIds = collectedShinyExoticIds;
  return { collectedExoticIds, collectedShinyExoticIds };
}

/**
 * 4-Bucket Free Multi-Copy PC Box Storage Model:
 * - Regular (810 / 27 pages), Dynamic Unique (210 / 7 pages), Exotic (120 / 4 pages), Legendary (210 / 7 pages):
 *   every bucket stores captured/hatched individuals freely without silent IV/template overwrites.
 */

function resolvePcMonByUidOrSpecies(
  profile: PlayerProfile,
  opts: { uid?: string; speciesId?: string; excludeUid?: string }
): SafariMonRecord | undefined {
  const list = profile.safariMons ?? [];
  if (opts.uid) {
    const byUid = list.find((m) => m.uid === opts.uid && m.uid !== opts.excludeUid);
    if (byUid && (!opts.speciesId || byUid.speciesId === opts.speciesId)) {
      return byUid;
    }
  }
  if (!opts.speciesId) return undefined;
  const matches = list.filter((m) => m.speciesId === opts.speciesId && m.uid !== opts.excludeUid);
  if (matches.length <= 1) return matches[0];
  const rank = (m: SafariMonRecord) => {
    const r = m.uniqueMeta?.rarity;
    const rarityScore = r === 'EXOTIC' ? 4 : r === 'EPIC' ? 3 : r === 'RARE' ? 2 : r === 'COMMON' ? 1 : m.isUniqueVariant ? 2 : 0;
    return rarityScore * 10000 + (m.shiny ? 1000 : 0) + sumIvs(m.ivs);
  };
  return [...matches].sort((a, b) => rank(b) - rank(a))[0];
}

function recordSafariIndividual(
  profile: PlayerProfile,
  mon: RogueMonInstance,
  opts?: { isUniqueVariant?: boolean; uniqueMeta?: UniqueMonMeta; customMoveIds?: string[]; skipDevolve?: boolean }
): {
  replaced: boolean;
  isNewSlot: boolean;
  full: boolean;
  bucket: PcBoxBucket;
  capacity: number;
  savedRecord: SafariMonRecord;
  devolvedFrom?: string;
} {
  const rawUniqueMeta = opts?.uniqueMeta ?? mon.uniqueMeta;
  const resolvedTplId = resolveExoticTemplateId(rawUniqueMeta);
  const effectiveUniqueMeta = rawUniqueMeta
    ? { ...rawUniqueMeta, ...(resolvedTplId ? { exoticTemplateId: resolvedTplId } : {}) }
    : undefined;
  const effectiveIsUnique = Boolean(opts?.isUniqueVariant || effectiveUniqueMeta);
  // Always keep original caught species registered in Pokédex
  if (!profile.safariSpeciesIds.includes(mon.speciesId)) {
    profile.safariSpeciesIds.unshift(mon.speciesId);
  }

  // Authentic GBA Rogue_GetEggSpecies: non-legendary evolved Pokémon devolve to 1st-stage egg species on PC intake
  const isLegend = isLegendaryOrMythicalSpecies(mon.speciesId);
  let targetSpeciesId = mon.speciesId;
  let targetDexNum = mon.dexNum;
  let targetName = mon.name;
  let targetAbility = effectiveUniqueMeta?.exoticAbility || mon.ability;
  let devolvedFrom: string | undefined;

  if (!opts?.skipDevolve && !effectiveIsUnique && !isLegend) {
    const baseEggId = getBaseEggSpeciesId(mon.speciesId);
    if (baseEggId !== mon.speciesId) {
      const baseDex = getDexSpeciesById(baseEggId);
      const origDex = getDexSpeciesById(mon.speciesId);
      if (baseDex) {
        devolvedFrom = mon.speciesId;
        targetSpeciesId = baseDex.id;
        targetDexNum = baseDex.num;
        targetName = baseDex.name;
        // Preserve matching ability slot (0 / 1 / H) across devolution (respecting Patch Mode abilities)
        if (!effectiveIsUnique && origDex) {
          const isPatch = Boolean(profile.patchMode);
          const origAbilities = getEffectiveSpeciesAbilities(origDex.id, isPatch) as Record<string, string | undefined>;
          const baseAbilities = getEffectiveSpeciesAbilities(baseDex.id, isPatch) as Record<string, string | undefined>;
          const origSlot = (['0', '1', 'H', 'S'] as const).find(
            (k) => (origAbilities[k] ?? origDex.abilities[k]) === mon.ability
          );
          if (origSlot && (baseAbilities[origSlot] ?? baseDex.abilities[origSlot])) {
            targetAbility = (baseAbilities[origSlot] ?? baseDex.abilities[origSlot])!;
          } else if (baseAbilities['0'] ?? baseDex.abilities['0']) {
            targetAbility = (baseAbilities['0'] ?? baseDex.abilities['0'])!;
          }
        }
        if (!profile.safariSpeciesIds.includes(targetSpeciesId)) {
          profile.safariSpeciesIds.unshift(targetSpeciesId);
        }
      }
    }
  }

  if (mon.shiny) {
    const shinyList = profile.shinySafariSpeciesIds ?? [];
    if (!shinyList.includes(targetSpeciesId)) shinyList.push(targetSpeciesId);
    if (!shinyList.includes(mon.speciesId)) shinyList.push(mon.speciesId);
    profile.shinySafariSpeciesIds = shinyList;
  }

  const list: SafariMonRecord[] = Array.isArray(profile.safariMons) ? [...profile.safariMons] : [];
  const mergedCustomMoves =
    opts?.customMoveIds && opts.customMoveIds.length > 0
      ? [...opts.customMoveIds].slice(0, 4)
      : effectiveUniqueMeta && effectiveUniqueMeta.exoticMoveIds.length > 0
        ? Array.from(new Set([...effectiveUniqueMeta.exoticMoveIds, ...mon.moves.map((m) => m.id)])).slice(0, 4)
        : undefined;
  const nextRec: SafariMonRecord = {
    uid: mon.uid || `saf_${randomBytesHex(4)}`,
    speciesId: targetSpeciesId,
    dexNum: targetDexNum,
    name: targetName,
    nature: mon.nature,
    ability: targetAbility,
    ivs: { ...mon.ivs },
    shiny: Boolean(mon.shiny),
    pokeball: mon.pokeball || 'poke-ball',
    isLegendary: isLegend,
    ...(effectiveIsUnique ? { isUniqueVariant: true } : {}),
    ...(effectiveUniqueMeta ? { uniqueMeta: effectiveUniqueMeta } : {}),
    ...(mergedCustomMoves && mergedCustomMoves.length > 0
      ? { customMoveIds: mergedCustomMoves }
      : {}),
    caughtAt: new Date().toISOString(),
  };

  syncExoticCollectionOnProfile(profile, nextRec);

  const bucket = classifyPcBoxBucket(nextRec);
  const capacity = getPcBoxBucketCapacity(bucket);

  // Free independent multi-copy storage across all 4 buckets (810 / 210 / 120 / 210)
  const counts = getPcBoxBucketCounts(list);
  if (counts[bucket] >= capacity) {
    return { replaced: false, isNewSlot: false, full: true, bucket, capacity, savedRecord: nextRec, devolvedFrom };
  }

  while (list.some((r) => r.uid === nextRec.uid)) {
    nextRec.uid = `pc_${randomBytesHex(5)}`;
  }
  list.unshift(nextRec);
  profile.safariMons = list;
  return { replaced: true, isNewSlot: true, full: false, bucket, capacity, savedRecord: nextRec, devolvedFrom };
}

/**
 * Authentic GBA Emerald Rogue 2.0 Safari Pool recording (mirrors src/rogue_safari.c:30-69 & 278-320):
 * In-run caught Pokémon are released into the Safari Zone roaming pool with their EXACT 6 IVs,
 * nature, ability, and shiny status. Players catch them in the Safari Zone mini-game to bring them into PC Box!
 */
function pushToSafariWildPool(profile: PlayerProfile, mon: RogueMonInstance, basePriority = 12): void {
  if (!profile.safariSpeciesIds.includes(mon.speciesId)) {
    profile.safariSpeciesIds.unshift(mon.speciesId);
  }
  if (mon.shiny) {
    const shinyList = profile.shinySafariSpeciesIds ?? [];
    if (!shinyList.includes(mon.speciesId)) shinyList.push(mon.speciesId);
    profile.shinySafariSpeciesIds = shinyList;
  }

  const isLegend = isLegendaryOrMythicalSpecies(mon.speciesId);
  const priority =
    basePriority +
    (mon.shiny ? 24 : 0) +
    Math.floor(Math.max(0, (mon.level || 10) - 10) / 5) * 2;

  const legacyUniqueHit = !mon.uniqueMeta
    ? UNIQUE_LAB_SIGNALS_CATALOG.find(
        (s) => s.speciesId === mon.speciesId && s.ability === mon.ability && mon.moves.some((m) => m.id === s.signatureMoveId)
      )
    : undefined;
  const resolvedUniqueMeta =
    mon.uniqueMeta ??
    (legacyUniqueHit
      ? {
          uniqueId: legacyUniqueHit.id,
          rarity: 'EXOTIC' as const,
          exoticTemplateId: legacyUniqueHit.id,
          titleZh: legacyUniqueHit.traitZh,
          exoticAbility: legacyUniqueHit.ability,
          exoticMoveIds: [legacyUniqueHit.signatureMoveId, ...(legacyUniqueHit.extraMoveIds ?? [])],
        }
      : undefined);
  if (resolvedUniqueMeta) {
    const tplId = resolveExoticTemplateId(resolvedUniqueMeta);
    if (tplId) resolvedUniqueMeta.exoticTemplateId = tplId;
    syncExoticCollectionOnProfile(profile, { uniqueMeta: resolvedUniqueMeta, shiny: Boolean(mon.shiny) });
  }
  const isUniqueEntry = Boolean(resolvedUniqueMeta);
  const uniqueCustomMoves = resolvedUniqueMeta
    ? Array.from(new Set([...resolvedUniqueMeta.exoticMoveIds, ...mon.moves.map((m) => m.id)])).slice(0, 4)
    : undefined;
  const entry: SafariWildPoolEntry = {
    uid: `swp_${randomBytesHex(5)}`,
    speciesId: mon.speciesId,
    dexNum: mon.dexNum,
    name: mon.name,
    nature: mon.nature,
    ability: resolvedUniqueMeta?.exoticAbility || mon.ability,
    ivs: { ...mon.ivs },
    shiny: Boolean(mon.shiny),
    isLegendary: isLegend,
    ...(isUniqueEntry
      ? {
          isUniqueVariant: true,
          uniqueMeta: resolvedUniqueMeta,
          customMoveIds: uniqueCustomMoves,
        }
      : {}),
    priority: priority + (isUniqueEntry ? 28 : 0),
    caughtAt: new Date().toISOString(),
  };

  insertSafariEntry(profile, entry);
}

/**
 * Refreshes up to 5 (or 8 with Safari Expand) roaming Pokémon on the Top-Down Safari Overworld lawn from `safariWildPool`.
 * Prioritizes newly caught individuals so players immediately spot their latest run catches!
 */
function refreshSafariOverworldRoamers(
  profile: PlayerProfile,
  area: SafariZoneArea = 'grass',
  forceFullShuffle = false
): void {
  const maxRoamers = getSafariMaxRoamers(profile.hubUpgrades);
  const pool = (profile.safariWildPool ?? []).filter((e) =>
    area === 'legends_cave' ? e.isLegendary : !e.isLegendary
  );
  let chosen: SafariWildPoolEntry[] = [];
  if (pool.length <= maxRoamers) {
    chosen = [...pool];
  } else if (forceFullShuffle) {
    const copy = [...pool];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    chosen = copy.slice(0, maxRoamers);
  } else {
    // Keep 2 newest + remaining slots randomly sampled from the rest
    const newest = pool.slice(0, 2);
    const rest = pool.slice(2);
    for (let i = rest.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [rest[i], rest[j]] = [rest[j], rest[i]];
    }
    chosen = [...newest, ...rest.slice(0, Math.max(0, maxRoamers - 2))];
  }
  const nextAreaState = {
    roamingUids: chosen.map((e) => e.uid),
    alertByUid: {},
    fledUids: [],
    berryCalmedUids: [],
  };
  const prevByArea = profile.safariOverworld?.roamingByArea ?? {};
  profile.safariOverworld = {
    area,
    ...nextAreaState,
    roamingByArea: {
      ...prevByArea,
      [area]: nextAreaState,
    },
  };
}

function getPcOwnedSpeciesSet(profile: PlayerProfile): Set<string> {
  if (profile.safariMons && profile.safariMons.length > 0) {
    return new Set(profile.safariMons.map((m) => m.speciesId));
  }
  return new Set(profile.safariSpeciesIds ?? []);
}

// Global X-Profile-Token authentication guard for all profile-scoped mutations and sensitive reads
app.addHook('preHandler', async (req, reply) => {
  const urlPath = (req.url || '').split('?')[0];
  if (
    urlPath === '/api/health' ||
    urlPath === '/api/auth/guest' ||
    urlPath === '/api/profile/import' ||
    urlPath === '/api/profile/transfer-preview' ||
    urlPath === '/api/profile/transfer-redeem'
  ) {
    return;
  }

  const method = req.method.toUpperCase();
  const isSensitiveGet =
    method === 'GET' &&
    (urlPath.startsWith('/api/profile/') || urlPath.startsWith('/api/runs/current/'));
  const isMutation = method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE';

  if (!isMutation && !isSensitiveGet) return;

  const params = (req.params ?? {}) as Record<string, unknown>;
  const body = (req.body ?? {}) as Record<string, unknown>;
  const targetProfileId =
    (typeof params.profileId === 'string' && params.profileId) ||
    (typeof params.id === 'string' && urlPath.startsWith('/api/profile/') ? params.id : '') ||
    (typeof body.profileId === 'string' && body.profileId) ||
    '';

  if (!targetProfileId) return;
  // Allow 404 handlers to respond normally if profile does not exist
  if (!store.hasProfile(targetProfileId)) return;
  // Legacy pre-token profile bootstrapping is handled once inside GET /api/profile/:id
  if (!store.hasToken(targetProfileId)) return;

  const headerToken =
    typeof req.headers['x-profile-token'] === 'string' ? req.headers['x-profile-token'] : undefined;
  if (!store.verifyToken(targetProfileId, headerToken)) {
    return reply.code(401).send({ error: '身份凭证无效，请刷新页面或重新导入存档' });
  }
});

const protectedPost = registerActions(app, store, LOCAL_MODE);

app.get('/api/health', async (): Promise<ApiHealthResponse> => {
  return {
    status: 'ok',
    version: '2.0.0',
    actionProtocol: ACTION_PROTOCOL,
    timestamp: new Date().toISOString(),
    stats: {
      quests: ACHIEVEMENTS_CATALOG.length,
      trainers: TRAINERS.length,
      pokedexVariants: POKEDEX_VARIANTS.length,
    },
  };
});

app.get('/api/ai-config', async (req, reply) => {
  const { config, etag } = getActiveAiRemoteConfig();
  reply.header('ETag', etag);
  reply.header('Cache-Control', 'public, max-age=300, must-revalidate');
  if (req.headers['if-none-match'] === etag) {
    return reply.code(304).send();
  }
  return config;
});

app.get<{ Querystring: { version?: string } }>('/api/ai-telemetry', async (req) => {
  return { items: getAiTelemetrySummary(req.query.version) };
});

// ==================== Phase 4: Campaigns, Leaderboard & Save Backup ====================

app.get('/api/campaigns', async () => {
  return { items: CAMPAIGNS_CATALOG };
});

app.get<{ Querystring: { campaignId?: CampaignId; difficulty?: VictoryLapDifficulty; battleFormat?: BattleFormat } }>(
  '/api/leaderboard',
  async (req) => {
    const diff = req.query.difficulty
      ? normalizeRankedDifficulty(req.query.difficulty)
      : undefined;
    const fmt: BattleFormat | undefined =
      req.query.battleFormat === 'SINGLES' || req.query.battleFormat === 'DOUBLES'
        ? req.query.battleFormat
        : undefined;
    const headerToken =
      typeof req.headers['x-profile-token'] === 'string' ? req.headers['x-profile-token'] : undefined;
    const viewerId = store.getProfileIdByToken(headerToken);
    const items = store.getLeaderboard(req.query.campaignId, diff, fmt).map((item) => {
      const isSelf = Boolean(viewerId && item.profileId === viewerId);
      return {
        ...item,
        profileId: isSelf ? item.profileId : '',
        seed: isSelf ? item.seed : undefined,
      };
    });
    return { total: items.length, items };
  }
);

app.get<{
  Params: { id: string };
  Querystring: { campaignId?: CampaignId; difficulty?: VictoryLapDifficulty; battleFormat?: BattleFormat };
}>('/api/profile/:id/leaderboard', async (req, reply) => {
  const profile = store.get(req.params.id);
  if (!profile) return reply.code(404).send({ error: 'Profile not found' });
  const diff = req.query.difficulty
    ? normalizeRankedDifficulty(req.query.difficulty)
    : undefined;
  const fmt: BattleFormat | undefined =
    req.query.battleFormat === 'SINGLES' || req.query.battleFormat === 'DOUBLES'
      ? req.query.battleFormat
      : undefined;
  const items = store.getProfileLeaderboard(profile.id, diff, req.query.campaignId, 30, fmt);
  return { difficulty: diff ?? 'ALL', total: items.length, items };
});

app.get<{ Querystring: { difficulty?: VictoryLapDifficulty; battleFormat?: BattleFormat } }>(
  '/api/victory-lap/leaderboard',
  async (req) => {
    const difficulty = normalizeRankedDifficulty(req.query.difficulty ?? 'AVERAGE');
    const fmt: BattleFormat | undefined =
      req.query.battleFormat === 'SINGLES' || req.query.battleFormat === 'DOUBLES'
        ? req.query.battleFormat
        : undefined;
    const headerToken =
      typeof req.headers['x-profile-token'] === 'string' ? req.headers['x-profile-token'] : undefined;
    const viewerId = store.getProfileIdByToken(headerToken);
    const items = store.getVictoryLapLeaderboard(difficulty, 50, fmt).map((item) => {
      const isSelf = Boolean(viewerId && item.profileId === viewerId);
      return {
        ...item,
        profileId: isSelf ? item.profileId : '',
        seed: isSelf ? item.seed : undefined,
      };
    });
    return { difficulty, total: items.length, items };
  }
);

app.get<{ Querystring: { difficulty?: VictoryLapDifficulty; battleFormat?: BattleFormat } }>(
  '/api/hall-of-fame',
  async (req) => {
    const difficulty = normalizeRankedDifficulty(req.query.difficulty ?? 'AVERAGE');
    const fmt: BattleFormat | undefined =
      req.query.battleFormat === 'SINGLES' || req.query.battleFormat === 'DOUBLES'
        ? req.query.battleFormat
        : undefined;
    const headerToken =
      typeof req.headers['x-profile-token'] === 'string' ? req.headers['x-profile-token'] : undefined;
    const viewerId = store.getProfileIdByToken(headerToken);
    const items = store.getActiveHallOfFameSummaries(difficulty, 60, fmt).map((item) => {
      const isSelf = Boolean(viewerId && item.profileId === viewerId);
      return {
        ...item,
        profileId: isSelf ? item.profileId : '',
        seed: isSelf ? item.seed : undefined,
      };
    });
    return { difficulty, total: items.length, items };
  }
);

app.get<{ Params: { id: string } }>('/api/profile/:id/export', async (req, reply) => {
  const profile = store.get(req.params.id);
  if (!profile) return reply.code(404).send({ error: 'Profile not found' });
  const activeRun = store.getActiveRun(req.params.id);
  const signature = signSaveExportPayload(
    {
      schemaVersion: SAVE_SCHEMA_VERSION,
      profile,
      activeRun,
    },
    SAVE_SIGNING_SECRET
  );
  return {
    exportedAt: new Date().toISOString(),
    schemaVersion: SAVE_SCHEMA_VERSION,
    profile,
    activeRun,
    signature,
  };
});

app.post<{
  Body: {
    schemaVersion?: number;
    profile?: PlayerProfile;
    activeRun?: RunState | null;
    signature?: string;
  };
}>('/api/profile/import', async (req, reply) => {
  const incoming = req.body?.profile;
  if (!incoming || typeof incoming !== 'object' || !incoming.id || !incoming.nickname) {
    return reply.code(400).send({ error: '无效的存档文件格式' });
  }

  const rawSig = typeof req.body?.signature === 'string' ? req.body.signature.trim() : '';
  let signed = false;
  if (rawSig) {
    const schemaVersion = typeof req.body?.schemaVersion === 'number' ? req.body.schemaVersion : SAVE_SCHEMA_VERSION;
    const valid = verifySaveExportSignature(
      {
        schemaVersion,
        profile: incoming,
        activeRun: req.body?.activeRun ?? null,
      },
      rawSig,
      SAVE_SIGNING_SECRET
    );
    if (!valid && !LOCAL_MODE) {
      return reply.code(400).send({ error: '存档签名校验失败：文件可能已被篡改或损坏' });
    }
    signed = valid || LOCAL_MODE;
  } else if (LOCAL_MODE) {
    signed = true;
  }

  const imported = store.runInTransaction(() => {
    const rawId = typeof incoming.id === 'string' ? incoming.id.trim() : '';
    const idValid = PROFILE_ID_REGEX.test(rawId);
    const existing = idValid ? store.get(rawId) : null;
    const headerToken = typeof req.headers['x-profile-token'] === 'string' ? req.headers['x-profile-token'] : undefined;
    // Security: never allow arbitrary non-guest IDs or overwriting another user's existing profile without matching token
    const safeProfileId =
      !idValid || (existing && !store.verifyToken(existing.id, headerToken))
        ? `guest_${randomBytesHex(6)}`
        : rawId;

    const sanitized = sanitizeImportedProfile(incoming, { signed, safeProfileId });
    const saved = store.saveProfile(sanitized);
    const authToken = store.getOrCreateToken(saved.id);
    // Only restore activeRun for HMAC-signed server exports after structural validation
    const safeRun = signed ? sanitizeImportedRun(req.body.activeRun, saved.id) : null;
    if (safeRun) {
      store.saveRun(safeRun);
    } else if (req.body.activeRun === null && existing && existing.id === saved.id) {
      store.clearRun(saved.id);
    }
    const revision = store.actions.replaceArchive(saved.id);
    return { saved, authToken, revision };
  });
  reply.header('X-Action-Revision', imported.revision);
  return { ok: true, profile: imported.saved, authToken: imported.authToken, verifiedSignature: signed };
});

app.post<{ Params: { id: string } }>('/api/profile/:id/transfer-code', async (req, reply) => {
  const profile = store.get(req.params.id);
  if (!profile) return reply.code(404).send({ error: '存档不存在' });
  const issued = store.createTransferCode(profile.id);
  return { ok: true, ...issued };
});

app.post<{ Body: { code?: string } }>('/api/profile/transfer-preview', async (req, reply) => {
  const rawCode = typeof req.body?.code === 'string' ? req.body.code : '';
  const hit = store.peekTransferCode(rawCode);
  if (!hit) {
    return reply.code(404).send({ error: '引继码无效、已使用或已过期（有效期 10 分钟）' });
  }
  const profile = store.get(hit.profileId);
  if (!profile) {
    return reply.code(404).send({ error: '引继码对应的云端存档不存在' });
  }
  const activeRun = store.getActiveRun(profile.id);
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
  const rawCode = typeof req.body?.code === 'string' ? req.body.code : '';
  const consumed = store.consumeTransferCode(rawCode);
  if (!consumed) {
    return reply.code(404).send({ error: '引继码无效、已使用或已过期（请重新生成）' });
  }
  const profile = store.get(consumed.profileId);
  if (!profile) {
    return reply.code(404).send({ error: '引继码对应的云端存档不存在' });
  }
  const authToken = store.getOrCreateToken(profile.id);
  const activeRun = store.getActiveRun(profile.id);
  reply.header('X-Action-Revision', store.actions.revision(profile.id));
  return {
    ok: true,
    profile,
    authToken,
    hasActiveRun: Boolean(activeRun && activeRun.status === 'ACTIVE'),
  };
});

// ==================== Phase 3: Character Cards & Charms Catalog ====================

app.get('/api/cards', async () => {
  return { items: CHARACTER_CARDS };
});

app.get('/api/generations', async () => {
  return { items: GENERATIONS_CATALOG };
});

app.get('/api/charms', async () => {
  return { charms: CHARMS_CATALOG, curses: CURSES_CATALOG };
});

app.post<{ Body: { profileId: string; cardId: string } }>('/api/cards/unlock', async (req, reply) => {
  const { profileId, cardId } = req.body;
  const profile = store.get(profileId);
  if (!profile) return reply.code(404).send({ error: 'Profile not found' });

  const card = CHARACTER_CARDS.find((c) => c.id === cardId);
  if (!card) return reply.code(404).send({ error: 'Card not found' });

  if (profile.unlockedCardIds.includes(cardId)) {
    return { ok: true, profile };
  }

  // Option A Character Cards NEVER cost Building Supplies (◈):
  // - Achievement-unlocked cards unlock free once the achievement is completed
  // - Milestone-or-Gold cards unlock free if achievement is completed, otherwise via Hub Gold
  const unlockedByAchievement = canUnlockCardByAchievement(card, profile);
  if (!unlockedByAchievement) {
    if (card.unlockType === 'achievement') {
      return reply.code(400).send({ error: card.unlockConditionZh });
    }
    const costMoney = card.unlockCostMoney ?? 0;
    if (profile.money < costMoney) {
      return reply.code(400).send({ error: `金币不足（需要 ₽${costMoney.toLocaleString()} 或完成对应成就免费解锁）` });
    }
    profile.money -= costMoney;
  }

  profile.unlockedCardIds.push(cardId);
  store.saveProfile(profile);
  return { ok: true, profile };
});

// ==================== 4-Slot Player Cosmetics (Zero-Stat Wardrobe) ====================

app.get('/api/cosmetics', async () => {
  return {
    titles: TITLES_CATALOG,
    frames: CARD_FRAMES_CATALOG,
    badges: HONOR_BADGES_CATALOG,
    townStyles: TOWN_STYLES_CATALOG,
    trainerLooks: TRAINER_LOOKS_CATALOG,
    uiThemes: UI_THEMES_CATALOG,
  };
});

app.post<{ Body: { profileId: string; lookId: string | null; action?: 'equip' | 'buy' } }>(
  '/api/cosmetics/look',
  async (req, reply) => {
    const { profileId, lookId, action } = req.body;
    const profile = store.get(profileId);
    if (!profile) return reply.code(404).send({ error: 'Profile not found' });

    syncProfileLooksAndThemes(profile, { lineageResolver: getSpeciesLineageIds });

    if (lookId === null || lookId === '') {
      profile.equippedLookId = null;
      store.saveProfile(profile);
      return { ok: true, profile };
    }

    const look = getTrainerLookById(lookId);
    if (!look) return reply.code(404).send({ error: '训练家外观不存在' });

    const unlocked = new Set(profile.unlockedLookIds ?? []);
    if (!unlocked.has(look.id)) {
      if (look.source === 'gold' && action === 'buy') {
        const price = look.priceMoney ?? 0;
        if (profile.money < price) {
          return reply.code(400).send({ error: `金币不足（需要 ₽${price.toLocaleString()}）` });
        }
        profile.money -= price;
        unlocked.add(look.id);
        profile.unlockedLookIds = Array.from(unlocked);
      } else {
        return reply.code(400).send({ error: look.secret ? '尚未达成隐藏解锁条件' : look.unlockConditionZh });
      }
    }

    profile.equippedLookId = look.id;
    store.saveProfile(profile);
    return { ok: true, profile };
  }
);

app.post<{ Body: { profileId: string; themeId: UiThemeId } }>(
  '/api/cosmetics/theme',
  async (req, reply) => {
    const { profileId, themeId } = req.body;
    const profile = store.get(profileId);
    if (!profile) return reply.code(404).send({ error: 'Profile not found' });

    syncProfileLooksAndThemes(profile, { lineageResolver: getSpeciesLineageIds });
    const normalizedId = normalizeUiThemeId(themeId);
    if (!normalizedId) return reply.code(400).send({ error: '无效的主题皮肤' });
    const theme = getUiThemeById(normalizedId);

    if (!isThemeUnlocked(profile, theme.id)) {
      if (theme.unlockType === 'town' && theme.townStyleId) {
        return reply.code(400).send({
          error: theme.unlockConditionZh,
          requiresTownUnlock: true,
          townStyleId: theme.townStyleId,
        });
      }
      return reply.code(400).send({ error: theme.unlockConditionZh });
    }

    profile.equippedThemeId = theme.id;
    if (isTownThemeId(theme.id)) {
      profile.townStyle = theme.id;
    }
    store.saveProfile(profile);
    return { ok: true, profile };
  }
);

app.post<{ Body: { profileId: string; monUid: string | null } }>(
  '/api/cosmetics/card-partner',
  async (req, reply) => {
    const { profileId, monUid } = req.body;
    const profile = store.get(profileId);
    if (!profile) return reply.code(404).send({ error: 'Profile not found' });

    if (monUid === null || monUid === '') {
      profile.cardPartnerUid = null;
      profile.cardPartnerSpeciesId = null;
      profile.cardPartnerShiny = false;
      store.saveProfile(profile);
      return { ok: true, profile };
    }

    const mon = (profile.safariMons ?? []).find((m) => m.uid === monUid);
    if (!mon) {
      return reply.code(404).send({ error: '未在仓库中找到该宝可梦' });
    }

    profile.cardPartnerUid = mon.uid;
    profile.cardPartnerSpeciesId = mon.speciesId;
    profile.cardPartnerShiny = Boolean(mon.shiny);
    store.saveProfile(profile);
    return { ok: true, profile };
  }
);

app.post<{ Body: { profileId: string; frameId: string } }>(
  '/api/cosmetics/buy-frame',
  async (req, reply) => {
    const { profileId, frameId } = req.body;
    const profile = store.get(profileId);
    if (!profile) return reply.code(404).send({ error: 'Profile not found' });

    syncClaimedAchievementCosmetics(profile);
    const frame = CARD_FRAMES_CATALOG.find((f) => f.id === frameId);
    if (!frame) return reply.code(404).send({ error: '头像框不存在' });

    const unlocked = new Set(profile.unlockedFrameIds ?? ['classic_mint', 'pokeball_ring']);
    if (!unlocked.has(frame.id)) {
      if (frame.unlockType === 'achievement') {
        return reply.code(400).send({ error: frame.descZh });
      }
      const price = frame.priceMoney ?? 0;
      if (profile.money < price) {
        return reply.code(400).send({ error: `金币不足（需要 ₽${price.toLocaleString()}）` });
      }
      profile.money -= price;
      unlocked.add(frame.id);
    }

    profile.unlockedFrameIds = Array.from(unlocked);
    profile.equippedFrameId = frame.id;
    store.saveProfile(profile);
    return { ok: true, profile };
  }
);

app.post<{
  Body: {
    profileId: string;
    titleId?: string | null;
    frameId?: string;
    badgeIds?: string[];
  };
}>('/api/cosmetics/equip', async (req, reply) => {
  const { profileId, titleId, frameId, badgeIds } = req.body;
  const profile = store.get(profileId);
  if (!profile) return reply.code(404).send({ error: 'Profile not found' });

  syncClaimedAchievementCosmetics(profile);

  if (titleId !== undefined) {
    if (titleId === null || titleId === '') {
      profile.equippedTitleId = null;
    } else {
      const def = getTitleById(titleId);
      if (!def) return reply.code(400).send({ error: '无效的成就称号' });
      if (!(profile.unlockedTitleIds ?? []).includes(def.id)) {
        return reply.code(400).send({ error: '尚未解锁该成就称号' });
      }
      profile.equippedTitleId = def.id;
    }
  }

  if (frameId !== undefined) {
    const def = getCardFrameById(frameId);
    if (def.id !== frameId) return reply.code(400).send({ error: '无效的头像框' });
    const unlockedFrames = profile.unlockedFrameIds ?? ['classic_mint', 'pokeball_ring'];
    if (def.unlockType !== 'free' && !unlockedFrames.includes(def.id)) {
      return reply.code(400).send({ error: '尚未解锁该头像框' });
    }
    profile.equippedFrameId = def.id;
  }

  if (badgeIds !== undefined) {
    if (!Array.isArray(badgeIds)) {
      return reply.code(400).send({ error: '无效的挂件列表' });
    }
    const unlockedBadges = new Set(profile.unlockedBadgeIds ?? []);
    const uniqueValid: string[] = [];
    for (const bid of badgeIds) {
      if (uniqueValid.length >= 3) break;
      if (typeof bid !== 'string' || uniqueValid.includes(bid)) continue;
      if (!getHonorBadgeById(bid) || !unlockedBadges.has(bid)) {
        return reply.code(400).send({ error: '包含未解锁的荣耀挂件' });
      }
      uniqueValid.push(bid);
    }
    profile.equippedBadgeIds = uniqueValid;
  }

  store.saveProfile(profile);
  return { ok: true, profile };
});

app.post<{ Body: { profileId: string; cardId: string; nickname?: string } }>(
  '/api/cards/equip',
  async (req, reply) => {
    const { profileId, cardId, nickname } = req.body;
    const profile = store.get(profileId);
    if (!profile) return reply.code(404).send({ error: 'Profile not found' });
    if (!profile.unlockedCardIds.includes(cardId)) {
      return reply.code(400).send({ error: '请先解锁该角色卡' });
    }

    const card = getCharacterCardById(cardId);
    const prevNickname = profile.nickname;
    profile.equippedCardId = card.id;
    if (nickname?.trim()) profile.nickname = nickname.trim().slice(0, 16);
    profile.customTitle = '';
    store.saveProfile(profile);
    if (profile.nickname !== prevNickname) {
      store.syncProfileIdentityToHallOfFame(profile);
    }
    return { ok: true, profile };
  }
);

app.post<{ Params: { id: string }; Body: { nickname?: string } }>(
  '/api/profile/:id/nickname',
  async (req, reply) => {
    const profile = store.get(req.params.id);
    if (!profile) return reply.code(404).send({ error: 'Profile not found' });
    const cleaned = (req.body?.nickname ?? '').trim().slice(0, 16);
    if (!cleaned) {
      return reply.code(400).send({ error: '昵称不能为空' });
    }
    profile.nickname = cleaned;
    store.saveProfile(profile);
    store.syncProfileIdentityToHallOfFame(profile);
    return { ok: true, profile };
  }
);

app.post<{ Body?: { nickname?: string } }>('/api/auth/guest', async (req, reply) => {
  const profile = store.createGuest(req.body?.nickname);
  const authToken = store.getOrCreateToken(profile.id);
  reply.header('X-Action-Revision', store.actions.revision(profile.id));
  return { profile, authToken };
});

app.get<{ Params: { id: string } }>('/api/profile/:id', async (req, reply) => {
  const loaded = store.runInTransaction(() => {
    const profile = store.get(req.params.id);
    if (!profile) return null;
    const retroNotices = evaluateHubMiscQuests(profile);
    if (retroNotices.length > 0) store.saveProfile(profile);
    const revision = store.actions.revision(profile.id);
    // Only an unbound legacy profile can be issued a first token by this GET.
    const authToken = store.hasToken(profile.id) ? undefined : store.getOrCreateToken(profile.id);
    return { revision, profile, authToken };
  });
  if (!loaded) return reply.code(404).send({ error: 'Profile not found' });
  reply.header('X-Action-Revision', loaded.revision);
  return { profile: loaded.profile, authToken: loaded.authToken };
});

app.get('/api/hub/upgrades', async () => {
  return { items: HUB_UPGRADES_CATALOG };
});

function projectStarterAbility(
  speciesId: string,
  rawAbility: string | undefined,
  patchMode: boolean
): string | undefined {
  const eff = getEffectiveSpeciesAbilities(speciesId, patchMode);
  const validVals = Object.values(eff).filter((a): a is string => Boolean(a));
  if (rawAbility && validVals.includes(rawAbility)) return rawAbility;
  if (rawAbility) {
    const other = getEffectiveSpeciesAbilities(speciesId, !patchMode);
    for (const slot of ['0', '1', 'H'] as const) {
      if (other[slot] && other[slot] === rawAbility && eff[slot]) {
        return eff[slot];
      }
    }
  }
  return eff['0'] ?? validVals[0] ?? rawAbility;
}

app.get<{ Querystring: { pokedexVariant?: string; seed?: string; profileId?: string } }>(
  '/api/starters/roll',
  async (req) => {
    const rawProfileId = typeof req.query.profileId === 'string' ? req.query.profileId.trim() : '';
    const candidate = rawProfileId ? store.get(rawProfileId) : null;
    const headerToken =
      typeof req.headers['x-profile-token'] === 'string' ? req.headers['x-profile-token'] : undefined;
    // Security: only read/mutate profile.pendingStarterOffer when caller owns the profile token (or pre-token legacy)
    const profile =
      candidate && (!store.hasToken(candidate.id) || store.verifyToken(candidate.id, headerToken))
        ? candidate
        : undefined;
    const variantKey = getPokedexVariantByKey(req.query.pokedexVariant).key;
    const shinyResearch = hasHubUpgrade(profile?.hubUpgrades, 'town_lab_shiny_research');
    const isPatch = Boolean(profile?.patchMode);

    // Lock the 3-choice starter offer per profile until claimed or embarked (prevents close/reopen shiny reroll!)
    // Always project live Patch Mode types/BST/ability onto cached starters so toggling Patch Mode stays accurate.
    if (profile && !req.query.seed) {
      const existing = profile.pendingStarterOffer;
      if (existing && existing.pokedexVariant === variantKey && existing.starters.length === 3) {
        return {
          triangleTypes: existing.triangleTypes,
          starters: existing.starters.map((s) => {
            const ability = projectStarterAbility(s.speciesId, s.ability, isPatch) || s.ability;
            return {
              ...s,
              types: getEffectiveSpeciesTypes(s.speciesId, isPatch),
              bst: getEffectiveSpeciesBst(s.speciesId, undefined, ability, isPatch),
              ability,
            };
          }),
        };
      }
      const rolled = generateStarterTriangle(variantKey, undefined, shinyResearch, isPatch);
      profile.pendingStarterOffer = {
        pokedexVariant: variantKey,
        triangleTypes: rolled.triangleTypes,
        starters: rolled.starters,
        rolledAt: new Date().toISOString(),
      };
      store.saveProfile(profile);
      return rolled;
    }

    return generateStarterTriangle(variantKey, req.query.seed, shinyResearch, isPatch);
  }
);

app.post<{ Params: { id: string }; Body: { speciesId: string; shiny?: boolean } }>(
  '/api/profile/:id/claim-starter',
  async (req, reply) => {
    const profile = store.get(req.params.id);
    if (!profile) return reply.code(404).send({ error: 'Profile not found' });
    if (profile.hasClaimedInitialStarter || (profile.safariSpeciesIds?.length ?? 0) > 0) {
      return reply
        .code(400)
        .send({ error: '已领养过初始搭档；可在出发进入冒险时选择随机搭档' });
    }
    const sp = getDexSpeciesById(req.body.speciesId);
    if (!sp) return reply.code(400).send({ error: '无效的初始宝可梦物种' });
    if (isLegendaryOrMythicalSpecies(sp.id) || sp.prevo) {
      return reply.code(400).send({ error: '初始搭档仅限未进化的常规宝可梦' });
    }

    // Server-authoritative shiny & species validation against cached pendingStarterOffer (strictly blocks bypass)
    const pendingOffer = profile.pendingStarterOffer;
    if (!pendingOffer || pendingOffer.starters.length === 0) {
      return reply.code(400).send({ error: '请先打开三球盲盒抽取初始搭档后再领养' });
    }
    const matched = pendingOffer.starters.find((s) => s.speciesId === sp.id);
    if (!matched) {
      return reply.code(400).send({ error: '请从当前生成的 3 只初始搭档中选择' });
    }
    const verifiedShiny = Boolean(matched.shiny);
    const isPatch = Boolean(profile.patchMode);
    const verifiedAbility = projectStarterAbility(sp.id, matched.ability, isPatch);

    const starterMon = createRogueMon({
      speciesId: sp.id,
      level: STARTER_MON_LEVEL,
      shiny: verifiedShiny,
      ability: verifiedAbility,
      minIv: 12,
      perfectIvCount: 1,
      patchMode: isPatch,
    });
    applyLabIvGuarantee(starterMon, profile.hubUpgrades);
    const claimedRec = recordSafariIndividual(profile, starterMon).savedRecord;
    profile.pendingStarterOffer = null;
    profile.hasClaimedInitialStarter = true;
    profile.preferredStarterSpeciesId = sp.id;
    profile.preferredStarterUid = claimedRec.uid;
    store.saveProfile(profile);
    return { ok: true, profile, claimedSpeciesId: sp.id };
  }
);

app.post<{
  Params: { id: string };
  Body: { role: 'starter' | 'partner'; speciesId: string; uid?: string };
}>('/api/profile/:id/pc-select', async (req, reply) => {
  const profile = store.get(req.params.id);
  if (!profile) return reply.code(404).send({ error: 'Profile not found' });
  const { role, speciesId, uid } = req.body ?? {};
  const ownedSpeciesSet = getPcOwnedSpeciesSet(profile);
  const matchedRec = uid
    ? (profile.safariMons ?? []).find((m) => m.uid === uid)
    : speciesId
      ? resolvePcMonByUidOrSpecies(profile, { speciesId })
      : undefined;
  if (uid && !matchedRec) {
    return reply.code(400).send({ error: '未在电脑中找到该宝可梦个体' });
  }
  if (role === 'starter') {
    const targetSpecies = matchedRec?.speciesId ?? speciesId;
    if (!targetSpecies || !ownedSpeciesSet.has(targetSpecies)) {
      return reply.code(400).send({ error: '仅可选择电脑已收编的宝可梦作为首发搭档' });
    }
    profile.preferredStarterSpeciesId = targetSpecies;
    profile.preferredStarterUid = matchedRec?.uid;
    if (
      (matchedRec?.uid && profile.preferredDaycarePartnerUid === matchedRec.uid) ||
      (!profile.preferredDaycarePartnerUid && profile.preferredDaycarePartnerId === targetSpecies)
    ) {
      profile.preferredDaycarePartnerId = undefined;
      profile.preferredDaycarePartnerUid = undefined;
    }
  } else if (role === 'partner') {
    if (!speciesId && !uid) {
      profile.preferredDaycarePartnerId = undefined;
      profile.preferredDaycarePartnerUid = undefined;
    } else {
      if (!isDoublesUnlocked(profile.hubUpgrades)) {
        return reply.code(400).send({ error: '需先在「城镇广场」建造「对战学院」解锁双打模式' });
      }
      const targetSpecies = matchedRec?.speciesId ?? speciesId;
      if (!targetSpecies || !ownedSpeciesSet.has(targetSpecies)) {
        return reply.code(400).send({ error: '仅可选择电脑已收编的宝可梦作为双打副手' });
      }
      const collidesWithStarter =
        (matchedRec?.uid && profile.preferredStarterUid === matchedRec.uid) ||
        (!profile.preferredStarterUid && profile.preferredStarterSpeciesId === targetSpecies);
      if (collidesWithStarter) {
        return reply.code(400).send({ error: '双打副手不能与首发搭档为同一只个体' });
      }
      profile.preferredDaycarePartnerId = targetSpecies;
      profile.preferredDaycarePartnerUid = matchedRec?.uid;
    }
  } else {
    return reply.code(400).send({ error: '无效的角色类型' });
  }
  store.saveProfile(profile);
  return { ok: true, profile };
});

protectedPost<{ Params: { id: string }; Body: { uid: string } }>(
  '/api/profile/:id/pc-release',
  (req, reply) => {
    const profile = store.get(req.params.id);
    if (!profile) return reply.code(404).send({ error: 'Profile not found' });
    const mons = profile.safariMons ?? [];
    if (mons.length <= 1) {
      return reply.code(400).send({ error: '电脑中至少需保留 1 只宝可梦' });
    }
    if (!distinctMembers(mons)) return reply.code(409).send({ error: memberChanged });
    const target = mons.find((m) => m.uid === req.body?.uid);
    if (!target) return reply.code(404).send({ error: '未找到该个体' });

    // Return equipped held item back to Hub Bag before releasing so items are never destroyed
    const returnedItem = target.item ?? null;
    if (target.item) {
      const hubBag = profile.hubBag ?? createEmptyHubBag();
      profile.hubBag = hubBag;
      const meta = getHeldItemMeta(target.item);
      const key = meta?.id ?? target.item.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (key) {
        hubBag.heldItems[key] = isPermanentRareHeldItem(key)
          ? 1
          : Math.min(99, (hubBag.heldItems[key] ?? 0) + 1);
      }
    }

    // Releasing removes the individual from PC Box while permanently keeping Pokédex registration
    profile.safariMons = mons.filter((m) => m.uid !== target.uid);
    if (profile.daycareSlotUids?.length) {
      profile.daycareSlotUids = profile.daycareSlotUids.filter((u) => u !== target.uid);
    }
    if (
      profile.preferredStarterUid === target.uid ||
      (profile.preferredStarterSpeciesId === target.speciesId &&
        !profile.safariMons.some((m) => m.speciesId === target.speciesId))
    ) {
      const partnerUid = profile.preferredDaycarePartnerUid;
      const nextStarter =
        profile.safariMons.find((m) => m.speciesId === target.speciesId && m.uid !== partnerUid) ??
        profile.safariMons.find((m) => m.uid !== partnerUid) ??
        profile.safariMons.find((m) => m.speciesId === target.speciesId) ??
        profile.safariMons[0];
      profile.preferredStarterSpeciesId = nextStarter?.speciesId;
      profile.preferredStarterUid = nextStarter?.uid;
      if (nextStarter && partnerUid && nextStarter.uid === partnerUid) {
        profile.preferredDaycarePartnerId = undefined;
        profile.preferredDaycarePartnerUid = undefined;
      }
    }
    if (
      profile.preferredDaycarePartnerUid === target.uid ||
      (profile.preferredDaycarePartnerId === target.speciesId &&
        !profile.safariMons.some((m) => m.speciesId === target.speciesId))
    ) {
      profile.preferredDaycarePartnerId = undefined;
      profile.preferredDaycarePartnerUid = undefined;
    }
    store.saveProfile(profile);
    return { ok: true, profile, returnedItem };
  }
);

protectedPost<{ Params: { id: string } }>(
  '/api/profile/:id/pc-cleanup-duplicates',
  (req, reply) => {
    const profile = store.get(req.params.id);
    if (!profile) return reply.code(404).send({ error: 'Profile not found' });

    const plan = planPcDuplicateCleanup(profile);
    if (plan.removeCount === 0) {
      return reply.code(400).send({ error: '全仓暂无可清理的重复个体' });
    }
    const removeSet = new Set(plan.removeUids);
    profile.safariMons = (profile.safariMons ?? []).filter((m) => !removeSet.has(m.uid));
    if (profile.daycareSlotUids?.length) {
      profile.daycareSlotUids = profile.daycareSlotUids.filter((u) => !removeSet.has(u));
    }
    profile.money += plan.refundMoney;
    store.saveProfile(profile);
    return {
      ok: true,
      removedCount: plan.removeCount,
      removedUids: plan.removeUids,
      refundMoney: plan.refundMoney,
      profile,
    };
  }
);

app.post<{ Params: { id: string }; Body: { districtId: TownDistrictId } }>(
  '/api/profile/:id/town-unlock-district',
  async (req, reply) => {
    const profile = store.get(req.params.id);
    if (!profile) return reply.code(404).send({ error: 'Profile not found' });

    const def = getTownDistrictById(req.body?.districtId);
    if (!def) return reply.code(400).send({ error: '未知的城镇区域' });

    const status = getTownDistrictStatus(profile.townDistricts, profile.hubUpgrades, def.id, {
      hallOfFameCount: profile.hallOfFameCount,
    });
    if (status === 'BUILT') {
      return reply.code(400).send({ error: '该建筑已建成' });
    }
    if (status === 'LOCKED') {
      return reply.code(400).send({ error: def.unlockConditionZh ?? '该建筑尚未解锁' });
    }
    if (profile.buildingSupplies < def.costSupplies) {
      return reply.code(400).send({ error: `建材不足（需要 ${def.costSupplies} 建材）` });
    }
    if (profile.money < def.costMoney) {
      return reply.code(400).send({ error: `资金不足（需要 ₽${def.costMoney}）` });
    }

    profile.buildingSupplies -= def.costSupplies;
    profile.money -= def.costMoney;
    profile.townDistricts = Array.from(new Set([...(profile.townDistricts ?? []), def.id]));
    evaluateHubMiscQuests(profile, 'TOWN_BUILD');
    store.saveProfile(profile);
    return { ok: true, profile, unlockedDistrict: def };
  }
);

app.post<{ Params: { id: string }; Body: { styleId: TownStyleId } }>(
  '/api/profile/:id/town-style',
  async (req, reply) => {
    const profile = store.get(req.params.id);
    if (!profile) return reply.code(404).send({ error: 'Profile not found' });
    const styleDef = TOWN_STYLES_CATALOG.find((s) => s.id === req.body?.styleId);
    if (!styleDef) return reply.code(400).send({ error: '无效的城镇风格' });
    const unlocked = profile.unlockedTownStyles ?? ['wooden'];
    if (styleDef.price > 0 && !unlocked.includes(styleDef.id)) {
      return reply.code(400).send({ error: `需先花费 ₽${styleDef.price.toLocaleString()} 解锁「${styleDef.nameZh}」` });
    }
    profile.townStyle = styleDef.id;
    profile.equippedThemeId = styleDef.id;
    store.saveProfile(profile);
    return { ok: true, profile };
  }
);

app.post<{ Params: { id: string }; Body: { patchMode: boolean } }>(
  '/api/profile/:id/patch-mode',
  async (req, reply) => {
    const profile = store.get(req.params.id);
    if (!profile) return reply.code(404).send({ error: 'Profile not found' });
    const nextPatchMode = Boolean(req.body?.patchMode);
    profile.patchMode = nextPatchMode;
    store.saveProfile(profile);
    return { ok: true, patchMode: nextPatchMode, profile };
  }
);

app.post<{ Params: { id: string }; Body: { styleId: TownStyleId } }>(
  '/api/profile/:id/town/unlock-style',
  async (req, reply) => {
    const profile = store.get(req.params.id);
    if (!profile) return reply.code(404).send({ error: 'Profile not found' });
    const styleDef = TOWN_STYLES_CATALOG.find((s) => s.id === req.body?.styleId);
    if (!styleDef) return reply.code(400).send({ error: '无效的城镇风格' });
    const unlocked = new Set<TownStyleId>(profile.unlockedTownStyles ?? ['wooden']);
    if (!unlocked.has(styleDef.id)) {
      if (profile.money < styleDef.price) {
        return reply.code(400).send({ error: `金币不足（解锁「${styleDef.nameZh}」需 ₽${styleDef.price.toLocaleString()}）` });
      }
      profile.money -= styleDef.price;
      unlocked.add(styleDef.id);
    }
    profile.unlockedTownStyles = Array.from(unlocked);
    profile.townStyle = styleDef.id;
    profile.equippedThemeId = styleDef.id;
    syncProfileLooksAndThemes(profile, { lineageResolver: getSpeciesLineageIds });
    store.saveProfile(profile);
    return { ok: true, profile };
  }
);

app.post<{ Params: { id: string }; Body: { upgradeId: HubUpgradeId } }>(
  '/api/profile/:id/hub-upgrade',
  async (req, reply) => {
    const profile = store.get(req.params.id);
    if (!profile) return reply.code(404).send({ error: 'Profile not found' });

    const def = getHubUpgradeById(req.body?.upgradeId);
    if (!def) return reply.code(400).send({ error: '未知的城镇设施' });

    if (!isTownDistrictUnlocked(profile.townDistricts, profile.hubUpgrades, def.districtId)) {
      return reply.code(400).send({ error: `请先开辟「${def.areaZh}」区域` });
    }

    const currentUpgrades = profile.hubUpgrades ?? [];
    if (currentUpgrades.includes(def.id)) {
      return reply.code(400).send({ error: '该设施已建成' });
    }
    if (def.requiresUpgradeId && !currentUpgrades.includes(def.requiresUpgradeId)) {
      const reqDef = getHubUpgradeById(def.requiresUpgradeId);
      return reply.code(400).send({ error: `需先建造「${reqDef?.nameZh ?? def.requiresUpgradeId}」` });
    }
    if (profile.buildingSupplies < def.costSupplies) {
      return reply.code(400).send({ error: `建材不足（需要 ${def.costSupplies} 建材）` });
    }
    if (profile.money < def.costMoney) {
      return reply.code(400).send({ error: `资金不足（需要 ₽${def.costMoney}）` });
    }

    profile.buildingSupplies -= def.costSupplies;
    profile.money -= def.costMoney;
    profile.hubUpgrades = [...currentUpgrades, def.id];

    if (
      def.id === 'town_lab_unique_mon' ||
      def.id === 'town_lab_unique_epic' ||
      def.id === 'town_lab_unique_exotic'
    ) {
      ensureProfileUniqueLabOffers(profile);
    }

    evaluateHubMiscQuests(profile, 'TOWN_BUILD');
    store.saveProfile(profile);
    return { ok: true, profile, unlockedUpgrade: def };
  }
);

// ==================== Out-of-Run Town Ecosystem: Berry Field, Gold Cultivation, Pre-Run Supplies & Top-Down Safari Zone ====================

app.post<{ Params: { id: string } }>('/api/profile/:id/berry-harvest', async (req, reply) => {
  const profile = store.get(req.params.id);
  if (!profile) return reply.code(404).send({ error: 'Profile not found' });
  if (!isTownDistrictUnlocked(profile.townDistricts, profile.hubUpgrades, 'berry_field')) {
    return reply.code(400).send({ error: '请先建造「树果田」' });
  }
  const pending = Math.max(0, profile.pendingBerryHarvest ?? 0);
  if (pending <= 0) {
    return reply.code(400).send({ error: '待收篮暂无成熟树果（每打通 1 个道馆阶段自动成熟 1 轮）' });
  }
  profile.hubBerries = (profile.hubBerries ?? 0) + pending;
  profile.pendingBerryHarvest = 0;
  profile.pendingBerryRounds = 0;
  store.saveProfile(profile);
  return { ok: true, harvested: pending, profile };
});

protectedPost<{
  Params: { id: string };
  Body: { monUid: string; stat: keyof StatBlock; treatId: BakeryTreatId };
}>('/api/profile/:id/bakery/bake', (req, reply) => {
  const profile = store.get(req.params.id);
  if (!profile) return reply.code(404).send({ error: 'Profile not found' });
  if (!hasHubUpgrade(profile.hubUpgrades, 'town_market_bakery')) {
    return reply.code(400).send({ error: '请先在「城镇集市」建造「树果烘焙坊」' });
  }
  const { monUid, stat, treatId } = req.body ?? {};
  const VALID_STATS: Array<keyof StatBlock> = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
  if (!VALID_STATS.includes(stat)) {
    return reply.code(400).send({ error: '无效的能力项' });
  }
  const treat = BAKERY_TREATS_CATALOG.find((t) => t.id === treatId);
  if (!treat) return reply.code(400).send({ error: '未知的烘焙点心' });

  const mons = profile.safariMons ?? [];
  const target = mons.find((m) => m.uid === monUid);
  if (!target) return reply.code(404).send({ error: '未在电脑中找到该宝可梦' });

  const currentVal = target.ivs[stat];
  if (treat.deltaIv > 0 && currentVal >= 31) {
    return reply.code(400).send({ error: '该项个体值已满 31，无需继续提升' });
  }
  if (treat.deltaIv < 0 && currentVal <= 0) {
    return reply.code(400).send({ error: '该项个体值已为 0' });
  }
  if ((profile.hubBerries ?? 0) < treat.berryCost) {
    return reply.code(400).send({ error: `树果不足（需要 ${treat.berryCost} 颗树果）` });
  }
  if (profile.money < treat.moneyCost) {
    return reply.code(400).send({ error: `金币不足（需要 ₽${treat.moneyCost}）` });
  }

  profile.hubBerries = (profile.hubBerries ?? 0) - treat.berryCost;
  profile.money -= treat.moneyCost;
  target.ivs[stat] = Math.max(0, Math.min(31, currentVal + treat.deltaIv));
  store.saveProfile(profile);
  return { ok: true, profile, updatedMon: target };
});

function parseStrictPositiveInt(
  raw: unknown,
  min: number,
  max: number,
  defaultVal: number
): number | null {
  if (raw === undefined || raw === null) return defaultVal;
  if (typeof raw === 'boolean') return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || !Number.isInteger(n) || n < min) return null;
  return Math.min(max, n);
}

protectedPost<{ Params: { id: string }; Body: { quantity?: number } }>(
  '/api/profile/:id/town/buy-berry',
  (req, reply) => {
    const profile = store.get(req.params.id);
    if (!profile) return reply.code(404).send({ error: 'Profile not found' });
    if (!isTownDistrictUnlocked(profile.townDistricts, profile.hubUpgrades, 'market')) {
      return reply.code(400).send({ error: '请先建造「城镇集市」开放树果摊' });
    }
    const qty = parseStrictPositiveInt(req.body?.quantity, 1, 20, 3);
    if (qty === null) {
      return reply.code(400).send({ error: '无效的购买数量' });
    }
    const cost = qty * TOWN_EMERGENCY_BERRY_PRICE;
    if (profile.money < cost) {
      return reply.code(400).send({ error: `金币不足（需要 ₽${cost}）` });
    }
    profile.money -= cost;
    profile.hubBerries = (profile.hubBerries ?? 0) + qty;
    store.saveProfile(profile);
    return { ok: true, profile };
  }
);

protectedPost<{
  Params: { id: string };
  Body: { monUid: string; action: 'mint' | 'capsule' | 'patch'; nature?: string };
}>('/api/profile/:id/town/cultivate', (req, reply) => {
  const profile = store.get(req.params.id);
  if (!profile) return reply.code(404).send({ error: 'Profile not found' });
  if (!hasHubUpgrade(profile.hubUpgrades, 'town_market_treats')) {
    return reply.code(400).send({ error: '请先在「城镇集市」建造「薄荷特性铺」' });
  }
  const { monUid, action, nature } = req.body ?? {};
  const mons = profile.safariMons ?? [];
  const target = mons.find((m) => m.uid === monUid);
  if (!target) return reply.code(404).send({ error: '未在电脑中找到该宝可梦' });

  const dex = getDexSpeciesById(target.speciesId);
  if (!dex) return reply.code(400).send({ error: '物种数据异常' });

  if (action === 'mint') {
    if (!nature?.trim()) return reply.code(400).send({ error: '请选择目标性格' });
    if (!isValidNatureName(nature)) return reply.code(400).send({ error: '无效的性格名称' });
    if (target.nature === nature) return reply.code(400).send({ error: '该宝可梦已是此性格' });
    if (profile.money < TOWN_MINT_PRICE) {
      return reply.code(400).send({ error: `金币不足（性格薄荷需 ₽${TOWN_MINT_PRICE}）` });
    }
    profile.money -= TOWN_MINT_PRICE;
    target.nature = nature;
  } else if (action === 'capsule') {
    if (target.uniqueMeta?.exoticAbility) {
      return reply.code(400).send({
        error: `该独特宝可梦拥有跨物种特异特性「${getAbilityZh(target.uniqueMeta.exoticAbility)}」，已锁定保护以防误洗`,
      });
    }
    const effAbilities = getEffectiveSpeciesAbilities(target.speciesId, Boolean(profile.patchMode));
    const hidden = effAbilities['H'];
    if (hidden && target.ability === hidden) {
      return reply.code(400).send({ error: '隐藏特性无法用特性胶囊切换，请使用特性膏药切回普通特性' });
    }
    const a0 = effAbilities['0'];
    const a1 = effAbilities['1'];
    if (!a0 || !a1 || a0 === a1) {
      return reply.code(400).send({ error: '该宝可梦没有其他可切换的普通特性' });
    }
    const alt = target.ability === a0 ? a1 : a0;
    if (profile.money < TOWN_ABILITY_CAPSULE_PRICE) {
      return reply.code(400).send({ error: `金币不足（特性胶囊需 ₽${TOWN_ABILITY_CAPSULE_PRICE}）` });
    }
    profile.money -= TOWN_ABILITY_CAPSULE_PRICE;
    target.ability = alt;
  } else if (action === 'patch') {
    if (target.uniqueMeta?.exoticAbility) {
      return reply.code(400).send({
        error: `该独特宝可梦拥有跨物种特异特性「${getAbilityZh(target.uniqueMeta.exoticAbility)}」，已锁定保护以防误洗`,
      });
    }
    const effAbilities = getEffectiveSpeciesAbilities(target.speciesId, Boolean(profile.patchMode));
    const hidden = effAbilities['H'];
    const a0 = effAbilities['0'];
    if (!hidden) {
      return reply.code(400).send({ error: '该宝可梦没有隐藏特性（梦特）' });
    }
    const nextAbility = target.ability === hidden ? (a0 || hidden) : hidden;
    if (nextAbility === target.ability) {
      return reply.code(400).send({ error: '该宝可梦没有可切换的目标特性' });
    }
    if (profile.money < TOWN_ABILITY_PATCH_PRICE) {
      return reply.code(400).send({ error: `金币不足（特性膏药需 ₽${TOWN_ABILITY_PATCH_PRICE}）` });
    }
    profile.money -= TOWN_ABILITY_PATCH_PRICE;
    target.ability = nextAbility;
  } else {
    return reply.code(400).send({ error: '未知的培养项目' });
  }

  store.saveProfile(profile);
  return { ok: true, profile, updatedMon: target };
});

function buildLegalDojoMoves(
  speciesId: string,
  _hubUpgrades: HubUpgradeId[] | undefined,
  ownedTmIds: string[] = [],
  startLevel = STARTER_MON_LEVEL,
  uniqueExoticMoveIds: string[] = [],
  hubLevel = STARTER_MON_LEVEL,
  patchMode = false
): Array<{
  id: string;
  nameZh: string;
  type: string;
  category: 'Physical' | 'Special' | 'Status';
  power: number;
  price: number;
  source: 'unique' | 'owned_tm' | 'level' | 'tm' | 'egg' | 'tutor';
  requiresDojo: boolean;
}> {
  const seen = new Set<string>();
  const out: Array<{
    id: string;
    nameZh: string;
    type: string;
    category: 'Physical' | 'Special' | 'Status';
    power: number;
    price: number;
    source: 'unique' | 'owned_tm' | 'level' | 'tm' | 'egg' | 'tutor';
    requiresDojo: boolean;
  }> = [];

  const resolveDisplayMove = (id: string) => {
    const m = getDexMoveSummary(id);
    if (!m) return null;
    const pm = patchMode ? getPatchModeMove(m.id, true) : undefined;
    return {
      id: m.id,
      name: m.name,
      type: pm?.t ?? m.type,
      category: (pm?.cat ?? m.category) as 'Physical' | 'Special' | 'Status',
      basePower: pm?.bp ?? (m.id === 'return' ? 102 : m.basePower),
    };
  };

  // 0. Unique Lab Exotic Moves — ALWAYS free & permanently recallable!
  for (const rawId of uniqueExoticMoveIds) {
    const clean = rawId.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!clean || seen.has(clean)) continue;
    const m = resolveDisplayMove(clean);
    if (!m) continue;
    seen.add(m.id);
    out.push({
      id: m.id,
      nameZh: getMoveZh(m.id, m.name),
      type: m.type,
      category: m.category,
      power: m.basePower,
      price: 0,
      source: 'unique',
      requiresDojo: false,
    });
  }

  // 1. Owned Permanent Hub TMs — always FREE & usable without Dojo upgrade!
  const ownedSet = new Set(ownedTmIds ?? []);
  if (ownedSet.size > 0) {
    for (const tm of TM_CATALOG) {
      if (!ownedSet.has(tm.moveId) && !ownedSet.has(`tm_${tm.moveId}`)) continue;
      if (seen.has(tm.moveId)) continue;
      if (!canSpeciesLearnMove(speciesId, tm.moveId, patchMode)) continue;
      const m = resolveDisplayMove(tm.moveId);
      if (!m) continue;
      seen.add(m.id);
      out.push({
        id: m.id,
        nameZh: getMoveZh(m.id, m.name),
        type: m.type,
        category: m.category,
        power: m.basePower,
        price: 0,
        source: 'owned_tm',
        requiresDojo: false,
      });
    }
  }

  // 2. Authentic GBA level-up moves: ALL level-up moves up to max(20, startLevel, hubLevel)
  // from speciesId + pre-evolutions ONLY (never future evolutions) are FREE & do not require Dojo!
  const freeRelearnCap = Math.max(20, startLevel, hubLevel);
  const selfAndPrevo = getSpeciesSelfAndPrevoIds(speciesId);
  const learnsetSpeciesList = selfAndPrevo.length > 0 ? selfAndPrevo : [speciesId];
  for (const spId of learnsetSpeciesList) {
    for (const [reqLvl, rawMoveId] of getEffectiveLevelUpLearnset(spId, patchMode)) {
      if (reqLvl > freeRelearnCap) continue;
      const m = resolveDisplayMove(rawMoveId);
      if (!m || seen.has(m.id)) continue;
      seen.add(m.id);
      out.push({
        id: m.id,
        nameZh: getMoveZh(m.id, m.name),
        type: m.type,
        category: m.category,
        power: m.basePower,
        price: 0,
        source: 'level',
        requiresDojo: false,
      });
    }
  }

  // 3. Authentic GBA Move Tutor (src/party_menu.c:2024-2050, dynamic Rogue_CalculateMovePrice)
  // Permanent TM_CATALOG moves are excluded from Move Tutor and require owning the Permanent Hub TM (step 1).
  const sampleMon = createRogueMon({ speciesId, level: startLevel, patchMode });
  sampleMon.moves = [];
  for (const tm of getSpeciesTutorMoves(sampleMon, PERMANENT_TM_MOVE_IDS, patchMode)) {
    if (seen.has(tm.id)) continue;
    seen.add(tm.id);
    out.push({
      id: tm.id,
      nameZh: getMoveZh(tm.id, tm.name),
      type: tm.type,
      category: tm.category,
      power: tm.basePower,
      price: tm.price,
      source: tm.source,
      requiresDojo: true,
    });
  }

  // Fallback for gimmick/single-move species (Ditto, Unown, Smeargle) so legalMoves is never empty
  if (out.length === 0) {
    const fallbackBase = createRogueMon({ speciesId, level: startLevel, patchMode });
    for (const mv of fallbackBase.moves) {
      if (seen.has(mv.id)) continue;
      seen.add(mv.id);
      out.push({
        id: mv.id,
        nameZh: getMoveZh(mv.id, mv.name),
        type: mv.type,
        category: mv.category,
        power: mv.basePower,
        price: 0,
        source: 'level',
        requiresDojo: false,
      });
    }
  }

  const rankOf = (item: (typeof out)[number]) => {
    if (item.source === 'unique') return -1;
    if (item.source === 'owned_tm') return 0;
    if (item.source === 'level' && item.price === 0) return 1;
    if (item.source === 'egg') return 2;
    if (item.source === 'tutor') return 3;
    if (item.source === 'level') return 4;
    return 5;
  };
  return out.sort((a, b) => rankOf(a) - rankOf(b) || b.power - a.power || a.nameZh.localeCompare(b.nameZh, 'zh-CN'));
}

function calcBoostedMaxPp(baseMax: number, tiers: number): number {
  const t = Math.max(0, Math.min(3, Math.floor(tiers)));
  if (t <= 0 || baseMax <= 1) return baseMax;
  const cap = Math.floor(baseMax * 1.6);
  const boost = Math.max(1, Math.floor(baseMax * 0.2));
  return Math.min(cap, baseMax + boost * t);
}

function calcPpUpTiersFromMaxPp(baseMax: number, currentMax: number): number {
  if (baseMax <= 1 || currentMax <= baseMax) return 0;
  const step = Math.max(1, Math.floor(baseMax * 0.2));
  return Math.max(0, Math.min(3, Math.ceil((currentMax - baseMax) / step)));
}

function applySavedMovePpUps(
  moves: RogueMonInstance['moves'],
  movePpUps?: Record<string, number>,
  patchMode = false
): void {
  if (!movePpUps) return;
  for (const mv of moves) {
    const tiers = Math.max(0, Math.min(3, Math.floor(Number(movePpUps[mv.id] ?? 0))));
    if (tiers <= 0) continue;
    const baseMax = makeMoveSlot(mv.id, patchMode)?.maxPp ?? mv.maxPp;
    const boosted = calcBoostedMaxPp(baseMax, tiers);
    mv.maxPp = Math.max(mv.maxPp, boosted);
    mv.pp = Math.max(mv.pp, mv.maxPp);
  }
}

function resolvePartnerCurrentMoves(target: SafariMonRecord, startLevel: number, patchMode = false) {
  const baseMon = createRogueMon({ speciesId: target.speciesId, level: startLevel, patchMode });
  const ids =
    target.customMoveIds && target.customMoveIds.length > 0
      ? target.customMoveIds.slice(0, 4)
      : baseMon.moves.map((m) => m.id).slice(0, 4);
  return ids.map((id) => {
    const summary = getDexMoveSummary(id);
    const slot = makeMoveSlot(id, patchMode);
    const moveId = slot?.id ?? id;
    const basePp = slot?.maxPp ?? 15;
    const ppUps = Math.max(0, Math.min(3, Math.floor(Number(target.movePpUps?.[moveId] ?? 0))));
    const maxPp = calcBoostedMaxPp(basePp, ppUps);
    const ppCap = basePp <= 1 ? basePp : Math.floor(basePp * 1.6);
    return {
      id: moveId,
      nameZh: getMoveZh(moveId, summary?.name ?? id),
      type: slot?.type ?? summary?.type ?? 'Normal',
      category: (slot?.category ?? summary?.category ?? 'Physical') as 'Physical' | 'Special' | 'Status',
      power: slot?.basePower ?? summary?.basePower ?? 0,
      pp: maxPp,
      basePp,
      ppUps,
      ppCap,
    };
  });
}

app.get<{ Params: { id: string; monUid: string } }>(
  '/api/profile/:id/town/dojo-moves/:monUid',
  async (req, reply) => {
    const profile = store.get(req.params.id);
    if (!profile) return reply.code(404).send({ error: 'Profile not found' });
    const target = (profile.safariMons ?? []).find((m) => m.uid === req.params.monUid);
    if (!target) return reply.code(404).send({ error: '未在电脑中找到该宝可梦' });
    const startLevel = STARTER_MON_LEVEL + (hasHubUpgrade(profile.hubUpgrades, 'town_square_school') ? 1 : 0);
    const hubLevel = Math.max(STARTER_MON_LEVEL, Math.min(100, Math.floor(target.hubLevel ?? STARTER_MON_LEVEL)));
    const isPatch = Boolean(profile.patchMode);
    return {
      ok: true,
      hasDojo: hasHubUpgrade(profile.hubUpgrades, 'hub_move_relearner'),
      hubLevel,
      isCustomMoves: Boolean(target.customMoveIds && target.customMoveIds.length > 0),
      currentMoves: resolvePartnerCurrentMoves(target, startLevel, isPatch),
      moves: buildLegalDojoMoves(
        target.speciesId,
        profile.hubUpgrades,
        profile.hubBag?.tms,
        startLevel,
        target.uniqueMeta?.exoticMoveIds ?? [],
        hubLevel,
        isPatch
      ),
    };
  }
);

protectedPost<{
  Params: { id: string };
  Body: { monUid: string; moveId: string; slotIndex?: number };
}>('/api/profile/:id/town/dojo-learn', (req, reply) => {
  const profile = store.get(req.params.id);
  if (!profile) return reply.code(404).send({ error: 'Profile not found' });
  const { monUid, moveId, slotIndex } = req.body ?? {};
  const mons = profile.safariMons ?? [];
  const target = mons.find((m) => m.uid === monUid);
  if (!target) return reply.code(404).send({ error: '未在电脑中找到该宝可梦' });

  const isPatch = Boolean(profile.patchMode);
  const slot = makeMoveSlot(moveId, isPatch);
  if (!slot) return reply.code(400).send({ error: '无效的招式' });

  const startLevel = STARTER_MON_LEVEL + (hasHubUpgrade(profile.hubUpgrades, 'town_square_school') ? 1 : 0);
  const hubLevel = Math.max(STARTER_MON_LEVEL, Math.min(100, Math.floor(target.hubLevel ?? STARTER_MON_LEVEL)));
  const legalMoves = buildLegalDojoMoves(
    target.speciesId,
    profile.hubUpgrades,
    profile.hubBag?.tms,
    startLevel,
    target.uniqueMeta?.exoticMoveIds ?? [],
    hubLevel,
    isPatch
  );
  const matchedMove = legalMoves.find((m) => m.id === slot.id);
  if (!matchedMove) {
    if (PERMANENT_TM_MOVE_IDS.has(slot.id) && canSpeciesLearnMove(target.speciesId, slot.id, isPatch)) {
      return reply.code(400).send({ error: '该招式为永久 TM，请先在商店区「永久TM」购入后再学习' });
    }
    return reply.code(400).send({ error: '该宝可梦无法习得此招式' });
  }
  const requiresDojo = matchedMove.requiresDojo;
  if (requiresDojo && !hasHubUpgrade(profile.hubUpgrades, 'hub_move_relearner')) {
    return reply.code(400).send({ error: '请先在「城镇广场」建造「招式教学道场」' });
  }
  const moveCost = matchedMove.price;

  const baseMon = createRogueMon({ speciesId: target.speciesId, level: startLevel, patchMode: isPatch });
  const currentMoves =
    target.customMoveIds && target.customMoveIds.length > 0
      ? [...target.customMoveIds]
      : baseMon.moves.map((m) => m.id);

  if (currentMoves.includes(slot.id)) {
    return reply.code(400).send({ error: '该宝可梦起手配招已包含此招式' });
  }
  if (moveCost > 0 && profile.money < moveCost) {
    return reply.code(400).send({ error: `金币不足（需 ₽${moveCost}）` });
  }

  if (currentMoves.length < 4) {
    currentMoves.push(slot.id);
  } else {
    const rawSlot = slotIndex === undefined ? 0 : Number(slotIndex);
    if (!Number.isInteger(rawSlot) || rawSlot < 0 || rawSlot > 3) {
      return reply.code(400).send({ error: '无效的招式替换槽位' });
    }
    currentMoves[rawSlot] = slot.id;
  }

  if (moveCost > 0) profile.money -= moveCost;
  target.customMoveIds = currentMoves.slice(0, 4);
  store.saveProfile(profile);
  return {
    ok: true,
    profile,
    updatedMon: target,
    currentMoves: resolvePartnerCurrentMoves(target, startLevel, isPatch),
    isCustomMoves: true,
    paid: moveCost,
  };
});

app.post<{
  Params: { id: string };
  Body: { monUid: string; action: 'delete' | 'reorder' | 'reset'; slotIndex?: number; targetIndex?: number };
}>('/api/profile/:id/partner/manage-moves', async (req, reply) => {
  const profile = store.get(req.params.id);
  if (!profile) return reply.code(404).send({ error: 'Profile not found' });
  const { monUid, action, slotIndex, targetIndex } = req.body ?? {};
  const target = (profile.safariMons ?? []).find((m) => m.uid === monUid);
  if (!target) return reply.code(404).send({ error: '未在电脑中找到该宝可梦' });

  const isPatch = Boolean(profile.patchMode);
  const startLevel = STARTER_MON_LEVEL + (hasHubUpgrade(profile.hubUpgrades, 'town_square_school') ? 1 : 0);
  const baseMon = createRogueMon({ speciesId: target.speciesId, level: startLevel, patchMode: isPatch });
  const currentMoves =
    target.customMoveIds && target.customMoveIds.length > 0
      ? [...target.customMoveIds]
      : baseMon.moves.map((m) => m.id);

  if (action === 'reset') {
    if (target.uniqueMeta && target.uniqueMeta.exoticMoveIds.length > 0) {
      const filler = baseMon.moves
        .map((m) => m.id)
        .filter((id) => !target.uniqueMeta!.exoticMoveIds.includes(id));
      target.customMoveIds = [...target.uniqueMeta.exoticMoveIds, ...filler].slice(0, 4);
    } else {
      target.customMoveIds = undefined;
    }
  } else if (action === 'delete') {
    if (currentMoves.length <= 1) {
      return reply.code(400).send({ error: '至少需保留 1 个招式' });
    }
    const idx = Math.max(0, Math.min(currentMoves.length - 1, Math.floor(Number(slotIndex) || 0)));
    currentMoves.splice(idx, 1);
    target.customMoveIds = currentMoves;
  } else if (action === 'reorder') {
    const fromIdx = Math.max(0, Math.min(currentMoves.length - 1, Math.floor(Number(slotIndex) || 0)));
    const toIdx = Math.max(0, Math.min(currentMoves.length - 1, Math.floor(Number(targetIndex) || 0)));
    if (fromIdx !== toIdx) {
      const [moved] = currentMoves.splice(fromIdx, 1);
      currentMoves.splice(toIdx, 0, moved);
      target.customMoveIds = currentMoves;
    }
  } else {
    return reply.code(400).send({ error: '不支持的配招管理操作' });
  }

  store.saveProfile(profile);
  return {
    ok: true,
    profile,
    updatedMon: target,
    currentMoves: resolvePartnerCurrentMoves(target, startLevel, isPatch),
    isCustomMoves: Boolean(target.customMoveIds && target.customMoveIds.length > 0),
  };
});

app.post<{
  Params: { id: string };
  Body: { monUid: string; moveId: string };
}>('/api/profile/:id/partner/use-pp-up', async (req, reply) => {
  const profile = store.get(req.params.id);
  if (!profile) return reply.code(404).send({ error: 'Profile not found' });
  const { monUid, moveId } = req.body ?? {};
  const target = (profile.safariMons ?? []).find((m) => m.uid === monUid);
  if (!target) return reply.code(404).send({ error: '未在电脑中找到该宝可梦' });

  const hubBag = profile.hubBag ?? createEmptyHubBag();
  profile.hubBag = hubBag;
  const ppUpOwned = hubBag.heals['pp-up'] ?? 0;
  if (ppUpOwned <= 0) {
    return reply.code(400).send({ error: '背包中没有 PP 提升剂，请先在城镇药店购买' });
  }

  const isPatch = Boolean(profile.patchMode);
  const startLevel = STARTER_MON_LEVEL + (hasHubUpgrade(profile.hubUpgrades, 'town_square_school') ? 1 : 0);
  const currentMoves = resolvePartnerCurrentMoves(target, startLevel, isPatch);
  const matched = currentMoves.find((m) => m.id === moveId);
  if (!matched) {
    return reply.code(400).send({ error: '该宝可梦当前未携带此招式' });
  }

  const baseMax = matched.basePp;
  const cap = matched.ppCap;
  const curTiers = matched.ppUps;
  if (baseMax <= 1 || curTiers >= 3 || matched.pp >= cap) {
    return reply.code(400).send({ error: '该招式 PP 已达上限' });
  }

  const nextTiers = curTiers + 1;
  target.movePpUps = { ...(target.movePpUps ?? {}), [matched.id]: nextTiers };
  const remaining = ppUpOwned - 1;
  if (remaining > 0) hubBag.heals['pp-up'] = remaining;
  else delete hubBag.heals['pp-up'];

  store.saveProfile(profile);
  const updatedMoves = resolvePartnerCurrentMoves(target, startLevel, isPatch);
  return {
    ok: true,
    profile,
    updatedMon: target,
    currentMoves: updatedMoves,
    boostedMoveId: matched.id,
    newMaxPp: calcBoostedMaxPp(baseMax, nextTiers),
    ppUps: nextTiers,
  };
});

// ── Decision #2: Persistent Hub Marts + Hub Bag + Partner Held Item Equip + Town Square Ball Guy ──
app.get<{ Params: { id: string } }>('/api/profile/:id/hub-mart', async (req, reply) => {
  const profile = store.get(req.params.id);
  if (!profile) return reply.code(404).send({ error: 'Profile not found' });
  const catalog = buildHubMartCatalog(profile);
  return {
    ok: true,
    catalog,
    hubBag: profile.hubBag ?? createEmptyHubBag(),
    unlockedShopItems: profile.unlockedShopItems ?? [],
  };
});

protectedPost<{ Params: { id: string }; Body: { entryId: string; quantity?: number } }>(
  '/api/profile/:id/hub-mart/buy',
  (req, reply) => {
    const profile = store.get(req.params.id);
    if (!profile) return reply.code(404).send({ error: 'Profile not found' });
    const catalog = buildHubMartCatalog(profile);
    const entry = catalog.find((e) => e.id === req.body?.entryId);
    if (!entry) return reply.code(404).send({ error: '局外商店中未找到该商品（请确认已解锁对应专柜）' });

    const hubBag = profile.hubBag ?? createEmptyHubBag();
    profile.hubBag = hubBag;

    if (entry.category === 'tm' && hubBag.tms.includes(entry.itemKey)) {
      return reply.code(400).send({ error: '已拥有该永久招式机（每局自动带入且无限使用）' });
    }
    const isPermanentRare = entry.category === 'held_item' && isPermanentRareHeldItem(entry.itemKey);
    if (isPermanentRare && hasOwnedPermanentRareHeldItem(profile, entry.itemKey)) {
      return reply.code(400).send({ error: '已拥有该永久稀有道具（全搭档可自由装配，无需重复购买）' });
    }

    const cap =
      entry.category === 'tm' || isPermanentRare
        ? 1
        : entry.category === 'coin_case'
          ? entry.itemKey === 'large'
            ? MAX_LARGE_COIN_CASES
            : MAX_SMALL_COIN_CASES
          : 99;
    const currentOwned =
      entry.category === 'ball'
        ? (hubBag.balls[entry.itemKey as keyof typeof hubBag.balls] ?? 0)
        : entry.category === 'heal'
          ? (hubBag.heals[entry.itemKey as keyof typeof hubBag.heals] ?? 0)
          : entry.category === 'held_item'
            ? isPermanentRare
              ? hasOwnedPermanentRareHeldItem(profile, entry.itemKey)
                ? 1
                : 0
              : (hubBag.heldItems[entry.itemKey] ?? 0)
            : entry.category === 'tm'
              ? hubBag.tms.includes(entry.itemKey)
                ? 1
                : 0
              : entry.category === 'evo_item'
                ? (hubBag.evoItems[entry.itemKey] ?? 0)
                : entry.itemKey === 'large'
                  ? (hubBag.coinCases.large ?? 0)
                  : (hubBag.coinCases.small ?? 0);
    const remainingRoom = Math.max(0, cap - currentOwned);
    if (remainingRoom <= 0) {
      return reply.code(400).send({ error: `该物品已达持有上限（${cap}）` });
    }

    const requestedQty =
      entry.category === 'tm' || isPermanentRare ? 1 : parseStrictPositiveInt(req.body?.quantity, 1, 20, 1);
    if (requestedQty === null) {
      return reply.code(400).send({ error: '无效的购买数量' });
    }
    const qty = Math.min(requestedQty, remainingRoom);
    const totalCost = entry.price * qty;
    if (profile.money < totalCost) {
      return reply.code(400).send({ error: `金币不足（需 ₽${totalCost.toLocaleString()}）` });
    }

    profile.money -= totalCost;
    if (entry.category === 'ball') {
      const k = entry.itemKey as keyof typeof hubBag.balls;
      hubBag.balls[k] = Math.min(99, (hubBag.balls[k] ?? 0) + qty);
    } else if (entry.category === 'heal') {
      const k = entry.itemKey as keyof typeof hubBag.heals;
      hubBag.heals[k] = Math.min(99, (hubBag.heals[k] ?? 0) + qty);
    } else if (entry.category === 'held_item') {
      hubBag.heldItems[entry.itemKey] = isPermanentRare
        ? 1
        : Math.min(99, (hubBag.heldItems[entry.itemKey] ?? 0) + qty);
    } else if (entry.category === 'tm') {
      if (!hubBag.tms.includes(entry.itemKey)) hubBag.tms.push(entry.itemKey);
    } else if (entry.category === 'evo_item') {
      hubBag.evoItems[entry.itemKey] = Math.min(99, (hubBag.evoItems[entry.itemKey] ?? 0) + qty);
    } else if (entry.category === 'coin_case') {
      if (entry.itemKey === 'large') {
        hubBag.coinCases.large = Math.min(MAX_LARGE_COIN_CASES, (hubBag.coinCases.large ?? 0) + qty);
      } else {
        hubBag.coinCases.small = Math.min(MAX_SMALL_COIN_CASES, (hubBag.coinCases.small ?? 0) + qty);
      }
    }

    store.saveProfile(profile);
    return { ok: true, profile, boughtQty: qty, catalog: buildHubMartCatalog(profile) };
  }
);

app.post<{ Params: { id: string }; Body: { monUid: string; itemId: string | ''; fromMonUid?: string } }>(
  '/api/profile/:id/partner/equip-item',
  async (req, reply) => {
    const profile = store.get(req.params.id);
    if (!profile) return reply.code(404).send({ error: 'Profile not found' });
    const mons = profile.safariMons ?? [];
    const target = mons.find((m) => m.uid === req.body?.monUid);
    if (!target) return reply.code(404).send({ error: '未找到指定电脑搭档' });

    const hubBag = profile.hubBag ?? createEmptyHubBag();
    profile.hubBag = hubBag;

    const nextItemId = req.body?.itemId ?? '';
    const fromMonUid = req.body?.fromMonUid;

    if (fromMonUid && fromMonUid !== target.uid) {
      const sourceMon = mons.find((m) => m.uid === fromMonUid);
      if (!sourceMon || !sourceMon.item) {
        return reply.code(400).send({ error: '源搭档未携带该道具' });
      }
      const sourceMeta = getHeldItemMeta(sourceMon.item);
      if (nextItemId) {
        const reqMeta = getHeldItemMeta(nextItemId);
        if (!sourceMeta || !reqMeta || sourceMeta.id !== reqMeta.id) {
          return reply.code(400).send({ error: '源搭档携带的道具已变更' });
        }
      }
      // Return target's existing held item to Hub Bag before transfer
      if (target.item) {
        const prevMeta = getHeldItemMeta(target.item);
        const prevKey = prevMeta?.id ?? target.item.toLowerCase().replace(/[^a-z0-9]/g, '');
        if (prevKey) {
          hubBag.heldItems[prevKey] = isPermanentRareHeldItem(prevKey)
            ? 1
            : Math.min(99, (hubBag.heldItems[prevKey] ?? 0) + 1);
        }
      }
      const transferredName = sourceMeta?.showdownName ?? sourceMon.item;
      if (sourceMeta && isPermanentRareHeldItem(sourceMeta.id)) {
        // Permanent rare held items are reusable across all partners; keep on sourceMon and sync hubBag=1
        hubBag.heldItems[sourceMeta.id] = 1;
      } else {
        sourceMon.item = undefined;
      }
      target.item = transferredName;
      for (const m of [sourceMon, target]) {
        const prevSpeciesId = m.speciesId;
        const nextId = resolveHeldItemFormSpecies(m.speciesId, m.item);
        if (nextId !== m.speciesId) {
          const nextSp = getDexSpeciesById(nextId);
          if (nextSp) {
            m.speciesId = nextSp.id;
            m.dexNum = nextSp.num;
            m.name = nextSp.name;
            const nextAbs = getEffectiveSpeciesAbilities(nextSp.id, Boolean(profile.patchMode));
            m.ability = m.uniqueMeta?.exoticAbility || nextAbs['0'] || nextSp.abilities['0'] || m.ability;
            syncProfilePreferredPointerAfterFormChange(profile, m, prevSpeciesId);
          }
        }
      }
      store.saveProfile(profile);
      return { ok: true, profile, updatedMon: target };
    }

    // Validate nextItemId before mutating target.item
    const nextMeta = nextItemId ? getHeldItemMeta(nextItemId) : null;
    const nextIsPermanentRare = Boolean(nextMeta && isPermanentRareHeldItem(nextMeta.id));
    if (nextItemId) {
      const prevMeta = target.item ? getHeldItemMeta(target.item) : null;
      const alreadySame = prevMeta && nextMeta && prevMeta.id === nextMeta.id;
      const hasItem = nextMeta
        ? nextIsPermanentRare
          ? hasOwnedPermanentRareHeldItem(profile, nextMeta.id)
          : (hubBag.heldItems[nextMeta.id] ?? 0) > 0
        : false;
      if (!nextMeta || (!alreadySame && !hasItem)) {
        return reply.code(400).send({ error: '局外背包中没有该携带道具' });
      }
      if (alreadySame) {
        if (nextIsPermanentRare) hubBag.heldItems[nextMeta.id] = 1;
        return { ok: true, profile, updatedMon: target };
      }
    }

    // Return previous equipped item back to Hub Bag
    if (target.item) {
      const prevMeta = getHeldItemMeta(target.item);
      const prevKey = prevMeta?.id ?? target.item.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (prevKey) {
        hubBag.heldItems[prevKey] = isPermanentRareHeldItem(prevKey)
          ? 1
          : Math.min(99, (hubBag.heldItems[prevKey] ?? 0) + 1);
      }
      target.item = undefined;
    }

    if (nextMeta) {
      if (nextIsPermanentRare) {
        // Permanent rare held items are never decremented from Hub Bag on equip
        hubBag.heldItems[nextMeta.id] = 1;
      } else {
        hubBag.heldItems[nextMeta.id] -= 1;
        if (hubBag.heldItems[nextMeta.id] <= 0) delete hubBag.heldItems[nextMeta.id];
      }
      target.item = nextMeta.showdownName;
    }

    const prevSpeciesId = target.speciesId;
    const syncedSpeciesId = resolveHeldItemFormSpecies(target.speciesId, target.item);
    if (syncedSpeciesId !== target.speciesId) {
      const syncedSp = getDexSpeciesById(syncedSpeciesId);
      if (syncedSp) {
        target.speciesId = syncedSp.id;
        target.dexNum = syncedSp.num;
        target.name = syncedSp.name;
        const syncedAbs = getEffectiveSpeciesAbilities(syncedSp.id, Boolean(profile.patchMode));
        target.ability = target.uniqueMeta?.exoticAbility || syncedAbs['0'] || syncedSp.abilities['0'] || target.ability;
        syncProfilePreferredPointerAfterFormChange(profile, target, prevSpeciesId);
      }
    }

    store.saveProfile(profile);
    return { ok: true, profile, updatedMon: target };
  }
);

app.post<{ Params: { id: string }; Body: { monUid: string; itemKey: string } }>(
  '/api/profile/:id/partner/use-gimmick-item',
  async (req, reply) => {
    const profile = store.get(req.params.id);
    if (!profile) return reply.code(404).send({ error: 'Profile not found' });
    const mons = profile.safariMons ?? [];
    const target = mons.find((m) => m.uid === req.body?.monUid);
    if (!target) return reply.code(404).send({ error: '未找到指定电脑搭档' });

    const itemKey = typeof req.body?.itemKey === 'string' ? req.body.itemKey.trim() : '';
    const hubBag = profile.hubBag ?? createEmptyHubBag();
    profile.hubBag = hubBag;
    const owned = hubBag.evoItems?.[itemKey] ?? 0;
    if (!itemKey || owned <= 0) {
      return reply.code(400).send({ error: '局外背包中没有该机制道具' });
    }

    const monZh = getSpeciesZh(target.speciesId, target.name);
    const sp = getDexSpeciesById(target.speciesId);
    const teraShard = TERA_SHARDS_CATALOG.find((sh) => sh.id === itemKey);
    if (teraShard) {
      if (target.speciesId === 'terapagos' || target.speciesId.startsWith('ogerpon')) {
        return reply.code(400).send({ error: `${monZh} 的太晶属性由形态锁定，无法使用太晶碎块更改` });
      }
      const effectiveTera =
        target.teraType || getEffectiveSpeciesTypes(target.speciesId, Boolean(profile.patchMode))[0] || sp?.types?.[0] || 'Normal';
      if (effectiveTera === teraShard.type) {
        return reply.code(400).send({ error: `${monZh} 当前太晶属性已经是${getTypeZh(teraShard.type)}` });
      }
      target.teraType = teraShard.type;
    } else if (itemKey === 'max_mushrooms') {
      if (!GMAX_CAPABLE_SPECIES.has(target.speciesId)) {
        return reply.code(400).send({ error: `${monZh} 没有超极巨化形态，无法使用极巨菇` });
      }
      const alreadyGmax = Boolean(
        target.gigantamax || profile.unlockedGmaxSpeciesIds?.includes(target.speciesId)
      );
      if (alreadyGmax) {
        return reply.code(400).send({ error: `${monZh} 已拥有超极巨化因子` });
      }
      target.gigantamax = true;
    } else {
      return reply.code(400).send({ error: '不支持的机制道具' });
    }

    hubBag.evoItems[itemKey] = Math.max(0, owned - 1);
    if (hubBag.evoItems[itemKey] <= 0) delete hubBag.evoItems[itemKey];
    store.saveProfile(profile);
    return { ok: true, profile, updatedMon: target };
  }
);

function syncProfilePreferredPointerAfterFormChange(
  profile: PlayerProfile,
  mon: NonNullable<PlayerProfile['safariMons']>[number],
  prevSpeciesId: string
): void {
  if (mon.speciesId === prevSpeciesId) return;
  if (
    profile.preferredStarterUid === mon.uid ||
    (!profile.preferredStarterUid && profile.preferredStarterSpeciesId === prevSpeciesId)
  ) {
    profile.preferredStarterSpeciesId = mon.speciesId;
  }
  if (
    profile.preferredDaycarePartnerUid === mon.uid ||
    (!profile.preferredDaycarePartnerUid && profile.preferredDaycarePartnerId === prevSpeciesId)
  ) {
    profile.preferredDaycarePartnerId = mon.speciesId;
  }
  if (profile.cardPartnerUid === mon.uid) {
    profile.cardPartnerSpeciesId = mon.speciesId;
  }
  if (!profile.safariSpeciesIds.includes(mon.speciesId)) {
    profile.safariSpeciesIds.unshift(mon.speciesId);
  }
  if (mon.shiny) {
    const shinyList = profile.shinySafariSpeciesIds ?? [];
    if (!shinyList.includes(mon.speciesId)) {
      profile.shinySafariSpeciesIds = [mon.speciesId, ...shinyList];
    }
  }
}

// Out-of-run Hub Form Changer for PC Partners (Rotom, Deoxys, Shaymin, Genies, Hoopa, Oricorio, Kyurem, Necrozma, Zygarde, Calyrex)
protectedPost<{ Params: { id: string }; Body: { monUid: string; formItemId: string; targetFormSpeciesId?: string } }>(
  '/api/profile/:id/partner/change-form',
  (req, reply) => {
    const profile = store.get(req.params.id);
    if (!profile) return reply.code(404).send({ error: 'Profile not found' });
    const mons = profile.safariMons ?? [];
    const target = mons.find((m) => m.uid === req.body?.monUid);
    if (!target) return reply.code(404).send({ error: '未找到指定电脑搭档' });

    const formDef = FORM_CHANGE_ITEMS_CATALOG.find(
      (f) => f.id === req.body?.formItemId && f.baseSpeciesIds.includes(target.speciesId)
    );
    if (!formDef) {
      return reply.code(400).send({ error: '该搭档不支持此形态切换道具' });
    }

    const curFormToken =
      formDef.id === 'zygarde-cube'
        ? `${target.speciesId}${target.ability === 'Power Construct' ? ':pc' : ''}`
        : target.speciesId;

    let nextFormId = '';
    const requested = req.body?.targetFormSpeciesId;
    if (formDef.id === 'reveal-glass') {
      nextFormId = target.speciesId.endsWith('therian')
        ? target.speciesId.replace(/therian$/, '')
        : `${target.speciesId}therian`;
    } else if (requested && formDef.targetForms.some((f) => f.speciesId === requested)) {
      nextFormId = requested;
    } else {
      const curIdx = formDef.targetForms.findIndex((f) => f.speciesId === curFormToken);
      nextFormId = formDef.targetForms[(curIdx + 1) % formDef.targetForms.length]?.speciesId ?? '';
    }

    if (!nextFormId || nextFormId === curFormToken) {
      return reply.code(400).send({ error: `${getSpeciesZh(target.speciesId, target.name)} 当前已处于目标形态` });
    }

    const isPatch = Boolean(profile.patchMode);
    const startLevel = STARTER_MON_LEVEL + (hasHubUpgrade(profile.hubUpgrades, 'town_square_school') ? 1 : 0);
    const tempMon = createRogueMon({
      speciesId: target.speciesId,
      level: startLevel,
      nature: target.nature,
      customMoves: target.customMoveIds,
      patchMode: isPatch,
    });
    tempMon.ability = target.ability;
    if (target.uniqueMeta) {
      tempMon.uniqueMeta = sanitizeUniqueMeta(target.uniqueMeta);
    }
    if (!changeRogueMonForm(tempMon, nextFormId, isPatch)) {
      return reply.code(400).send({ error: '形态切换失败' });
    }

    const cost = 1500;
    if (profile.money < cost) {
      return reply.code(400).send({ error: `城镇金币不足（切换形态需 ₽${cost}）` });
    }
    const prevSpeciesId = target.speciesId;
    profile.money -= cost;
    target.speciesId = tempMon.speciesId;
    target.dexNum = tempMon.dexNum;
    target.name = tempMon.name;
    target.ability = tempMon.ability;
    if (tempMon.moves.length > 0 && (target.speciesId.startsWith('rotom') || target.speciesId.startsWith('kyurem') || target.speciesId.startsWith('necrozma') || target.speciesId.startsWith('calyrex'))) {
      target.customMoveIds = tempMon.moves.map((m) => m.id).slice(0, 4);
    }
    syncProfilePreferredPointerAfterFormChange(profile, target, prevSpeciesId);
    if (!profile.safariSpeciesIds.includes(target.speciesId)) {
      profile.safariSpeciesIds.unshift(target.speciesId);
    }

    store.saveProfile(profile);
    return { ok: true, profile, updatedMon: target };
  }
);

// Authentic GBA Town Square Ball Guy: 1 free random Poké Ball into Hub Bag after each completed run
app.post<{ Params: { id: string } }>('/api/profile/:id/town/ball-guy', async (req, reply) => {
  const profile = store.get(req.params.id);
  if (!profile) return reply.code(404).send({ error: 'Profile not found' });
  if (!profile.ballGuyAvailable) {
    return reply.code(400).send({ error: '请完成一局冒险后再来找球哥领取随机精灵球！' });
  }
  const ballPool: Array<{ key: PokeballId; nameZh: string }> = [
    { key: 'great-ball', nameZh: '超级球' },
    { key: 'ultra-ball', nameZh: '高级球' },
    { key: 'net-ball', nameZh: '捕网球' },
    { key: 'dive-ball', nameZh: '潜水球' },
    { key: 'nest-ball', nameZh: '巢穴球' },
    { key: 'repeat-ball', nameZh: '重复球' },
    { key: 'luxury-ball', nameZh: '豪华球' },
    { key: 'heal-ball', nameZh: '治愈球' },
    { key: 'quick-ball', nameZh: '先机球' },
    { key: 'dusk-ball', nameZh: '黑暗球' },
    { key: 'timer-ball', nameZh: '计时球' },
    { key: 'beast-ball', nameZh: '究极球' },
  ];
  const hubBag = profile.hubBag ?? createEmptyHubBag();
  profile.hubBag = hubBag;
  const nonFullPool = ballPool.filter((b) => (hubBag.balls[b.key] ?? 0) < 99);
  const effectivePool = nonFullPool.length > 0 ? nonFullPool : ballPool;
  const pick = effectivePool[randomInt(effectivePool.length)];
  hubBag.balls[pick.key] = Math.min(99, (hubBag.balls[pick.key] ?? 0) + 1);
  profile.ballGuyAvailable = false;
  store.saveProfile(profile);
  return { ok: true, profile, awardedBall: pick };
});

app.post<{ Params: { id: string }; Body: { supplyId: TownPreRunSupplyId } }>(
  '/api/profile/:id/town/buy-prerun-supply',
  async (_req, reply) => {
    return reply.code(410).send({ error: '已升级为「永久局外背包」模式，请直接在城镇商店区购买并无损带入每局冒险！' });
  }
);

app.post<{ Params: { id: string } }>(
  '/api/profile/:id/town/expand-supply-slots',
  async (_req, reply) => {
    return reply.code(410).send({ error: '携行补给箱已升级为「永久局外背包」，无需再付费扩容槽位！' });
  }
);

protectedPost<{ Params: { id: string }; Body: { amount?: number } }>(
  '/api/profile/:id/town/exchange-supplies',
  (req, reply) => {
    const profile = store.get(req.params.id);
    if (!profile) return reply.code(404).send({ error: 'Profile not found' });
    if (!hasHubUpgrade(profile.hubUpgrades, 'hub_market_bank')) {
      return reply.code(400).send({ error: '请先在「城镇集市」建造「冒险基金银行」' });
    }
    if (!isAllTownMaxed(profile.townDistricts, profile.hubUpgrades)) {
      return reply.code(400).send({ error: '城镇全部区域与升级满建后开放溢出建材兑金币' });
    }
    if (profile.buildingSupplies <= 0) {
      return reply.code(400).send({ error: '暂无可兑换的多余建材' });
    }
    const amt = parseStrictPositiveInt(req.body?.amount, 1, profile.buildingSupplies, 1);
    if (amt === null) {
      return reply.code(400).send({ error: '无效的兑换数量' });
    }
    const goldGain = amt * SUPPLY_EXCHANGE_GOLD_RATE;
    profile.buildingSupplies -= amt;
    profile.money += goldGain;
    store.saveProfile(profile);
    return { ok: true, exchanged: amt, goldGain, profile };
  }
);

app.post<{ Params: { id: string }; Body: { monUid: string; stat?: keyof StatBlock } }>(
  '/api/profile/:id/town/daycare-growth',
  async (req, reply) => {
    const profile = store.get(req.params.id);
    if (!profile) return reply.code(404).send({ error: 'Profile not found' });
    if (!hasHubUpgrade(profile.hubUpgrades, 'town_daycare_exp')) {
      return reply.code(400).send({ error: '请先在「培育屋」建造「培育屋成长同步」' });
    }
    const charges = profile.daycareGrowthCharges ?? 0;
    if (charges <= 0) {
      return reply.code(400).send({ error: '暂无免费特训次数（每局打通 ≥3 道馆自动获 1 次）' });
    }
    const target = (profile.safariMons ?? []).find((m) => m.uid === req.body?.monUid);
    if (!target) return reply.code(404).send({ error: '未在电脑中找到该宝可梦' });

    const VALID_STATS: Array<keyof StatBlock> = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
    if (req.body?.stat !== undefined && !VALID_STATS.includes(req.body.stat)) {
      return reply.code(400).send({ error: '无效的特训能力项' });
    }
    let chosenStat: keyof StatBlock | undefined = req.body?.stat;
    if (!chosenStat) {
      // Auto-pick lowest non-31 stat
      const nonMax = VALID_STATS.filter((k) => target.ivs[k] < 31).sort((a, b) => target.ivs[a] - target.ivs[b]);
      chosenStat = nonMax[0];
    }
    if (!chosenStat || target.ivs[chosenStat] >= 31) {
      return reply.code(400).send({ error: '该项个体值已满 31，无需再特训' });
    }
    target.ivs[chosenStat] = Math.min(31, target.ivs[chosenStat] + 2);
    profile.daycareGrowthCharges = charges - 1;
    store.saveProfile(profile);
    return { ok: true, boostedStat: chosenStat, profile, updatedMon: target };
  }
);

app.post<{ Params: { id: string }; Body: { monUids: string[] } }>(
  '/api/profile/:id/town/daycare-slots',
  async (req, reply) => {
    const profile = store.get(req.params.id);
    if (!profile) return reply.code(404).send({ error: 'Profile not found' });
    const slotCap = getDaycareExpSlotCount(profile.hubUpgrades);
    if (slotCap <= 0) {
      return reply.code(400).send({ error: '请先在「培育屋」建造「培育屋成长同步」' });
    }
    const rawUids = req.body?.monUids;
    if (!Array.isArray(rawUids)) {
      return reply.code(400).send({ error: '无效的寄放列表' });
    }
    const ownedUids = new Set((profile.safariMons ?? []).map((m) => m.uid));
    const cleaned: string[] = [];
    for (const uid of rawUids) {
      if (typeof uid !== 'string' || !uid.trim()) continue;
      if (!ownedUids.has(uid)) {
        return reply.code(404).send({ error: '未在电脑中找到指定寄放搭档' });
      }
      if (!cleaned.includes(uid)) cleaned.push(uid);
    }
    if (cleaned.length > slotCap) {
      return reply.code(400).send({ error: `当前培育屋最多可寄放 ${slotCap} 只搭档` });
    }
    profile.daycareSlotUids = cleaned;
    store.saveProfile(profile);
    return { ok: true, profile, daycareSlotUids: cleaned };
  }
);

app.post<{
  Params: { id: string };
  Body: { monUid: string; targetSpeciesId: string; evoItemKey?: string };
}>('/api/profile/:id/partner/evolve', async (req, reply) => {
  const profile = store.get(req.params.id);
  if (!profile) return reply.code(404).send({ error: 'Profile not found' });
  const { monUid, targetSpeciesId, evoItemKey } = req.body ?? {};
  const mons = profile.safariMons ?? [];
  const target = mons.find((m) => m.uid === monUid);
  if (!target) return reply.code(404).send({ error: '未在电脑中找到该搭档' });
  if (typeof targetSpeciesId !== 'string' || !targetSpeciesId.trim()) {
    return reply.code(400).send({ error: '请选择进化目标形态' });
  }
  if (isEvolutionBlockedByUniqueMeta(target.uniqueMeta)) {
    return reply.code(400).send({ error: '圣诞皮卡丘为节日限定形态，无法进化' });
  }

  const isPatch = Boolean(profile.patchMode);
  const startLevel = STARTER_MON_LEVEL + (hasHubUpgrade(profile.hubUpgrades, 'town_square_school') ? 1 : 0);
  const hubLevel = Math.max(STARTER_MON_LEVEL, Math.min(100, Math.floor(target.hubLevel ?? STARTER_MON_LEVEL)));
  const currentMoveIds =
    target.customMoveIds && target.customMoveIds.length > 0
      ? target.customMoveIds
      : createRogueMon({ speciesId: target.speciesId, level: startLevel, patchMode: isPatch }).moves.map((m) => m.id);

  const tempMon = createRogueMon({
    speciesId: target.speciesId,
    level: hubLevel,
    nature: target.nature,
    customMoves: currentMoveIds,
    patchMode: isPatch,
  });
  tempMon.ivs = { ...target.ivs };
  tempMon.ability = target.uniqueMeta?.exoticAbility || target.ability;
  tempMon.item = target.item ?? '';
  if (target.uniqueMeta) {
    tempMon.uniqueMeta = sanitizeUniqueMeta(target.uniqueMeta);
  }
  if (target.gigantamax) {
    tempMon.gigantamax = true;
  }

  const hubBag = profile.hubBag ?? createEmptyHubBag();
  profile.hubBag = hubBag;
  const options = getHubEvolutionOptions(target.speciesId, hubLevel, {
    mon: tempMon,
    evoItemBag: hubBag.evoItems,
    patchMode: isPatch,
  });
  const normTarget = targetSpeciesId.toLowerCase().replace(/[^a-z0-9]/g, '');
  const matched = evoItemKey
    ? options.find((o) => o.targetSpeciesId === normTarget && o.kind === 'item' && o.itemId === evoItemKey)
    : options.find((o) => o.targetSpeciesId === normTarget);

  if (!matched) {
    return reply.code(400).send({ error: '该搭档无法进化为指定形态' });
  }

  if (matched.kind === 'item') {
    const reqKey = matched.itemId!;
    const owned = hubBag.evoItems[reqKey] ?? 0;
    if (owned <= 0) {
      const meta = getEvoItemMeta(reqKey);
      return reply.code(400).send({ error: `局外背包缺少「${meta?.nameZh ?? reqKey}」` });
    }
    if (!evolveRogueMon(tempMon, matched.targetSpeciesId, true, reqKey, isPatch)) {
      return reply.code(400).send({ error: '进化道具条件不满足' });
    }
    hubBag.evoItems[reqKey] = Math.max(0, owned - 1);
    if (hubBag.evoItems[reqKey] <= 0) delete hubBag.evoItems[reqKey];
  } else {
    if (matched.blockedByEverstone) {
      return reply.code(400).send({ error: '该搭档携带不变之石，卸下后即可进化' });
    }
    if (!matched.eligible) {
      if (matched.requiresFairyMove) {
        return reply.code(400).send({ error: '进化仙子伊布需局外 Lv.15 且起手配招包含妖精系招式' });
      }
      return reply.code(400).send({ error: `需局外等级达到 Lv.${matched.reqLevel ?? 20} 后才可进化` });
    }
    if (!evolveRogueMon(tempMon, matched.targetSpeciesId, false, undefined, isPatch)) {
      return reply.code(400).send({ error: '当前未满足进化条件' });
    }
  }

  const prevSpeciesId = target.speciesId;
  target.speciesId = tempMon.speciesId;
  target.dexNum = tempMon.dexNum;
  target.name = tempMon.name;
  target.ability = tempMon.ability;
  if (target.gigantamax && !tempMon.gigantamax) {
    target.gigantamax = undefined;
  }
  syncProfilePreferredPointerAfterFormChange(profile, target, prevSpeciesId);
  store.saveProfile(profile);
  return { ok: true, profile, updatedMon: target, prevSpeciesId };
});

protectedPost<{ Params: { id: string }; Body: { speciesId: string } }>(
  '/api/profile/:id/town/breeder-order',
  (req, reply) => {
    const profile = store.get(req.params.id);
    if (!profile) return reply.code(404).send({ error: 'Profile not found' });
    if (!hasHubUpgrade(profile.hubUpgrades, 'hub_daycare_breeder')) {
      return reply.code(400).send({ error: '请先在「培育屋」建造「图鉴寻蛋师」' });
    }
    if (profile.pendingBreederEgg) {
      return reply.code(400).send({ error: '当前已有正在孵化的寻蛋委托，请先孵化领取' });
    }
    const rawSp = req.body?.speciesId?.trim();
    if (!rawSp) return reply.code(400).send({ error: '请选择目标图鉴物种' });
    const dex = getDexSpeciesById(rawSp);
    if (!dex || !isSimBattleSpecies(dex.id)) return reply.code(400).send({ error: '无效的物种' });
    if (isLegendaryOrMythicalSpecies(dex.id)) {
      return reply.code(400).send({ error: '传说/幻之宝可梦无法委托寻蛋' });
    }

    // Walk back to 1st-stage base species & normalize non-regional alternate forms (e.g. rotomwash -> rotom)
    const REGIONAL_EGG_FORMES = new Set(['Alola', 'Galar', 'Hisui', 'Paldea']);
    let baseDex = dex;
    let guard = 0;
    while (baseDex.prevo && guard++ < 4) {
      const pre = getDexSpeciesById(baseDex.prevo);
      if (!pre) break;
      baseDex = pre;
    }
    if (baseDex.forme && !REGIONAL_EGG_FORMES.has(baseDex.forme)) {
      const canonical = baseDex.baseSpecies ? getDexSpeciesById(baseDex.baseSpecies) : null;
      if (!canonical || !isSimBattleSpecies(canonical.id)) {
        return reply.code(400).send({ error: '该特殊形态无法直接委托寻蛋' });
      }
      baseDex = canonical;
    }
    if (isLegendaryOrMythicalSpecies(baseDex.id)) {
      return reply.code(400).send({ error: '传说/幻之宝可梦无法委托寻蛋' });
    }
    const lineage = getSpeciesLineageIds(baseDex.id);
    const registeredSet = new Set(profile.safariSpeciesIds ?? []);
    if (!lineage.some((id) => registeredSet.has(id)) && !registeredSet.has(dex.id)) {
      return reply.code(400).send({ error: '仅可委托图鉴中已收录过的宝可梦家族' });
    }

    // Pseudo-legendary / rare check: final evolution BST >= 560 -> rare price
    const maxLineageBst = Math.max(...lineage.map((id) => getDexSpeciesById(id)?.bst ?? 0));
    const isRare = maxLineageBst >= 560;
    const price = isRare ? BREEDER_EGG_RARE_PRICE : BREEDER_EGG_NORMAL_PRICE;
    if (profile.money < price) {
      return reply.code(400).send({ error: `金币不足（寻蛋委托需 ₽${price.toLocaleString()}）` });
    }

    profile.money -= price;
    profile.pendingBreederEgg = {
      speciesId: baseDex.id,
      nameZh: getSpeciesZh(baseDex.id, baseDex.name),
      gymsRemaining: BREEDER_EGG_GYMS_REQUIRED,
      isRare,
      orderedAt: new Date().toISOString(),
    };
    store.saveProfile(profile);
    return { ok: true, profile };
  }
);

app.post<{ Params: { id: string } }>(
  '/api/profile/:id/town/breeder-hatch',
  async (req, reply) => {
    const profile = store.get(req.params.id);
    if (!profile) return reply.code(404).send({ error: 'Profile not found' });
    if (!hasHubUpgrade(profile.hubUpgrades, 'hub_daycare_breeder')) {
      return reply.code(400).send({ error: '请先在「培育屋」建造「图鉴寻蛋师」' });
    }
    const egg = profile.pendingBreederEgg;
    if (!egg) return reply.code(400).send({ error: '当前没有可孵化的寻蛋委托' });
    if (egg.gymsRemaining > 0) {
      return reply.code(400).send({ error: `还需在冒险中击败 ${egg.gymsRemaining} 位道馆馆主方可孵化` });
    }
    const boxCounts = getPcBoxBucketCounts(profile.safariMons ?? []);
    if (boxCounts.regular >= PC_BOX_REGULAR_CAPACITY) {
      return reply.code(400).send({
        error: `电脑常规仓已满（${boxCounts.regular}/${PC_BOX_REGULAR_CAPACITY}），请先在电脑中放生或一键清理重复个体后再孵化`,
      });
    }

    const hatchedMon = createRogueMon({
      speciesId: egg.speciesId,
      level: STARTER_MON_LEVEL,
      minIv: 14,
      perfectIvCount: 3,
      shiny: Math.random() < (hasHubUpgrade(profile.hubUpgrades, 'town_lab_shiny_research') ? 0.03 : 0.015),
      patchMode: Boolean(profile.patchMode),
    });
    applyLabIvGuarantee(hatchedMon, profile.hubUpgrades);
    if (hatchedMon.shiny) {
      profile.totalShinyCaught = (profile.totalShinyCaught ?? 0) + 1;
    }
    const intake = recordSafariIndividual(profile, hatchedMon);
    profile.pendingBreederEgg = null;
    store.saveProfile(profile);
    return {
      ok: true,
      hatchedMon,
      intakeStatus: intake.isNewSlot ? 'new' : intake.replaced ? 'upgraded' : 'kept_existing',
      profile,
    };
  }
);

function ensureProfileUniqueLabOffers(profile: PlayerProfile): DynamicUniqueOffer[] {
  const slotCount = getUniqueLabSlotCount(profile.hubUpgrades);
  if (slotCount <= 0) return [];
  const unlockedRarities = getUniqueLabUnlockedRarities(profile.hubUpgrades);
  const { collectedExoticIds, collectedShinyExoticIds } = getEffectiveExoticCollection(profile);
  const nextOffers = rollUniqueLabOffers({
    existingOffers: profile.uniqueLabOffers,
    slotCount,
    unlockedRarities,
    exoticCatalog: UNIQUE_LAB_SIGNALS_CATALOG,
    hasShinyResearch: hasHubUpgrade(profile.hubUpgrades, 'town_lab_shiny_research'),
    collectedExoticIds,
    collectedShinyExoticIds,
  });
  profile.uniqueLabOffers = nextOffers;
  return nextOffers;
}

app.get<{ Params: { id: string } }>('/api/profile/:id/town/unique-lab', async (req, reply) => {
  const profile = store.get(req.params.id);
  if (!profile) return reply.code(404).send({ error: 'Profile not found' });
  const slotCount = getUniqueLabSlotCount(profile.hubUpgrades);
  if (slotCount <= 0) {
    return reply.code(400).send({ error: '请先在「博士实验室」建造「独特宝可梦实验室」' });
  }
  const prevOfferSig = (profile.uniqueLabOffers ?? []).map((o) => o.id).join(',');
  const prevExoticSig = `${(profile.collectedExoticIds ?? []).join(',')}|${(profile.collectedShinyExoticIds ?? []).join(',')}`;
  const offers = ensureProfileUniqueLabOffers(profile);
  const { collectedExoticIds, collectedShinyExoticIds } = getEffectiveExoticCollection(profile);
  const nextOfferSig = offers.map((o) => o.id).join(',');
  const nextExoticSig = `${collectedExoticIds.join(',')}|${collectedShinyExoticIds.join(',')}`;
  const mutated = prevOfferSig !== nextOfferSig || prevExoticSig !== nextExoticSig;
  if (mutated) {
    profile.collectedExoticIds = collectedExoticIds;
    profile.collectedShinyExoticIds = collectedShinyExoticIds;
    store.saveProfile(profile);
  }
  return {
    ok: true,
    mutated,
    profile,
    offers,
    slotCount,
    maxLocked: getUniqueLabMaxLocked(profile.hubUpgrades),
    unlockedRarities: getUniqueLabUnlockedRarities(profile.hubUpgrades),
    refreshCost: UNIQUE_LAB_REFRESH_COST,
    collectedExoticIds,
    collectedShinyExoticIds,
  };
});

protectedPost<{ Params: { id: string }; Body: { offerId?: string } }>(
  '/api/profile/:id/town/unique-lab/lock',
  (req, reply) => {
    const profile = store.get(req.params.id);
    if (!profile) return reply.code(404).send({ error: 'Profile not found' });
    const slotCount = getUniqueLabSlotCount(profile.hubUpgrades);
    if (slotCount <= 0) {
      return reply.code(400).send({ error: '请先在「博士实验室」建造「独特宝可梦实验室」' });
    }
    const offers = ensureProfileUniqueLabOffers(profile);
    const target = offers.find((o) => o.id === req.body?.offerId);
    if (!target) return reply.code(404).send({ error: '该独特信号已轮换或不存在' });

    if (target.locked) {
      target.locked = false;
      store.saveProfile(profile);
      return { ok: true, action: 'unlocked', profile, offers };
    }

    const maxLocked = getUniqueLabMaxLocked(profile.hubUpgrades);
    const lockedCount = offers.filter((o) => o.locked).length;
    if (lockedCount >= maxLocked) {
      return reply.code(400).send({ error: `最多同时锁定追踪 ${maxLocked} 只独特宝可梦` });
    }
    const charge = target.paid ? 0 : target.lockCost;
    if (charge > 0 && profile.money < charge) {
      return reply.code(400).send({ error: `金币不足（锁定追踪需 ₽${charge.toLocaleString()}）` });
    }
    if (charge > 0) profile.money -= charge;
    target.locked = true;
    target.paid = true;
    store.saveProfile(profile);
    return { ok: true, action: 'locked', paid: charge, profile, offers };
  }
);

protectedPost<{ Params: { id: string } }>('/api/profile/:id/town/unique-lab/refresh', (req, reply) => {
  const profile = store.get(req.params.id);
  if (!profile) return reply.code(404).send({ error: 'Profile not found' });
  const slotCount = getUniqueLabSlotCount(profile.hubUpgrades);
  if (slotCount <= 0) {
    return reply.code(400).send({ error: '请先在「博士实验室」建造「独特宝可梦实验室」' });
  }
  const existing = ensureProfileUniqueLabOffers(profile);
  const unlockedCount = existing.filter((o) => !o.locked).length;
  if (unlockedCount === 0) {
    return reply.code(400).send({ error: '当前所有展示槽均已锁定，请先解除或捕获后再刷新' });
  }
  if (profile.money < UNIQUE_LAB_REFRESH_COST) {
    return reply.code(400).send({ error: `金币不足（刷新实验室需 ₽${UNIQUE_LAB_REFRESH_COST}）` });
  }
  profile.money -= UNIQUE_LAB_REFRESH_COST;
  profile.uniqueLabRefreshCount = (profile.uniqueLabRefreshCount ?? 0) + 1;
  const { collectedExoticIds, collectedShinyExoticIds } = getEffectiveExoticCollection(profile);
  const offers = rollUniqueLabOffers({
    existingOffers: existing,
    slotCount,
    unlockedRarities: getUniqueLabUnlockedRarities(profile.hubUpgrades),
    exoticCatalog: UNIQUE_LAB_SIGNALS_CATALOG,
    hasShinyResearch: hasHubUpgrade(profile.hubUpgrades, 'town_lab_shiny_research'),
    collectedExoticIds,
    collectedShinyExoticIds,
    forceRefreshUnlocked: true,
  });
  profile.uniqueLabOffers = offers;
  store.saveProfile(profile);
  return {
    ok: true,
    paid: UNIQUE_LAB_REFRESH_COST,
    profile,
    offers,
    collectedExoticIds,
    collectedShinyExoticIds,
  };
});

function syncChristmasEventState(
  profile: PlayerProfile,
  opts?: { forceReroll?: boolean; now?: number }
): NonNullable<PlayerProfile['christmasEvent']> {
  const prev = profile.christmasEvent ?? {};
  const normSet = new Set<string>(prev.caughtTemplateIds ?? []);
  const shinySet = new Set<string>(prev.caughtShinyTemplateIds ?? []);

  const inspectRecord = (meta?: { uniqueId?: string } | null, shiny?: boolean) => {
    if (!meta?.uniqueId || !isChristmasUniqueId(meta.uniqueId)) return;
    const tpl = getChristmasUniqueTemplate(meta.uniqueId);
    if (!tpl) return;
    normSet.add(tpl.id);
    if (shiny) shinySet.add(tpl.id);
  };
  for (const m of profile.safariMons ?? []) inspectRecord(m.uniqueMeta, m.shiny);
  for (const w of profile.safariWildPool ?? []) inspectRecord(w.uniqueMeta, w.shiny);

  const caughtTemplateIds = Array.from(normSet);
  const caughtShinyTemplateIds = Array.from(shinySet);
  const active = isChristmasEventActive(opts?.now);
  const alreadyCompletedAch =
    profile.completedQuests.includes(CHRISTMAS_ACHIEVEMENT_ID) ||
    profile.claimedQuests.includes(CHRISTMAS_ACHIEVEMENT_ID);
  const themeClaimed = Boolean(
    prev.themeClaimed || (profile.unlockedThemeIds ?? []).includes(CHRISTMAS_THEME_ID)
  );
  const milestoneClaimed = Boolean(prev.milestoneClaimed || alreadyCompletedAch);
  const milestoneEligible = Boolean(
    prev.milestoneEligible || milestoneClaimed || caughtTemplateIds.length > 0
  );

  let offer = prev.offer ?? null;
  const offerStale = Boolean(
    offer && !CHRISTMAS_UNIQUE_TEMPLATE_ID_SET.has(offer.exoticTemplateId ?? '')
  );
  let tracking = Boolean(prev.tracking && offer && !offerStale && active);
  if (active && (!offer || offerStale || opts?.forceReroll)) {
    offer = rollSeasonalUniqueOffer({
      catalog: CHRISTMAS_UNIQUE_CATALOG,
      previousTemplateId: opts?.forceReroll ? (prev.offer?.exoticTemplateId ?? null) : null,
      hasShinyResearch: hasHubUpgrade(profile.hubUpgrades, 'town_lab_shiny_research'),
      collectedTemplateIds: caughtTemplateIds,
      collectedShinyTemplateIds: caughtShinyTemplateIds,
    });
    if (opts?.forceReroll) tracking = false;
  }

  const next: NonNullable<PlayerProfile['christmasEvent']> = {
    offer,
    tracking,
    refreshCount: prev.refreshCount ?? 0,
    themeClaimed,
    milestoneEligible,
    milestoneClaimed,
    caughtTemplateIds,
    caughtShinyTemplateIds,
  };
  profile.christmasEvent = next;
  return next;
}

app.get<{ Params: { id: string } }>('/api/profile/:id/events/christmas', async (req, reply) => {
  const profile = store.get(req.params.id);
  if (!profile) return reply.code(404).send({ error: 'Profile not found' });
  const prevSig = JSON.stringify(profile.christmasEvent ?? null);
  const state = syncChristmasEventState(profile);
  const mutated = JSON.stringify(state) !== prevSig;
  if (mutated) store.saveProfile(profile);
  return {
    ok: true,
    active: isChristmasEventActive(),
    eventId: CHRISTMAS_EVENT_ID,
    startMs: CHRISTMAS_EVENT_START_MS,
    endMs: CHRISTMAS_EVENT_END_MS,
    refreshCost: CHRISTMAS_EVENT_REFRESH_COST,
    milestoneStages: CHRISTMAS_EVENT_MILESTONE_STAGES,
    catalog: CHRISTMAS_UNIQUE_CATALOG,
    state,
    profile,
  };
});

app.post<{ Params: { id: string }; Body: { tracking?: boolean } }>(
  '/api/profile/:id/events/christmas/track',
  async (req, reply) => {
    const profile = store.get(req.params.id);
    if (!profile) return reply.code(404).send({ error: 'Profile not found' });
    if (!isChristmasEventActive()) {
      return reply.code(400).send({ error: '圣诞活动已结束' });
    }
    const state = syncChristmasEventState(profile);
    if (!state.offer) {
      return reply.code(400).send({ error: '当前暂无可追踪的活动宝可梦' });
    }
    const nextTracking = typeof req.body?.tracking === 'boolean' ? req.body.tracking : !state.tracking;
    state.tracking = nextTracking;
    profile.christmasEvent = state;
    store.saveProfile(profile);
    return {
      ok: true,
      tracking: nextTracking,
      state,
      profile,
    };
  }
);

app.post<{ Params: { id: string } }>('/api/profile/:id/events/christmas/refresh', async (req, reply) => {
  const profile = store.get(req.params.id);
  if (!profile) return reply.code(404).send({ error: 'Profile not found' });
  if (!isChristmasEventActive()) {
    return reply.code(400).send({ error: '圣诞活动已结束' });
  }
  if (profile.money < CHRISTMAS_EVENT_REFRESH_COST) {
    return reply.code(400).send({ error: `金币不足（刷新活动信号需 ₽${CHRISTMAS_EVENT_REFRESH_COST}）` });
  }
  profile.money -= CHRISTMAS_EVENT_REFRESH_COST;
  const state = syncChristmasEventState(profile, { forceReroll: true });
  state.refreshCount = (state.refreshCount ?? 0) + 1;
  profile.christmasEvent = state;
  store.saveProfile(profile);
  return {
    ok: true,
    paid: CHRISTMAS_EVENT_REFRESH_COST,
    state,
    profile,
  };
});

app.post<{ Params: { id: string }; Body: { equip?: boolean } }>(
  '/api/profile/:id/events/christmas/claim-theme',
  async (req, reply) => {
    const profile = store.get(req.params.id);
    if (!profile) return reply.code(404).send({ error: 'Profile not found' });
    if (!isChristmasEventActive()) {
      return reply.code(400).send({ error: '圣诞活动已结束' });
    }
    const state = syncChristmasEventState(profile);
    const unlockedThemes = new Set<UiThemeId>(profile.unlockedThemeIds ?? []);
    unlockedThemes.add(CHRISTMAS_THEME_ID);
    profile.unlockedThemeIds = Array.from(unlockedThemes);
    if (req.body?.equip !== false) {
      profile.equippedThemeId = CHRISTMAS_THEME_ID;
    }
    state.themeClaimed = true;
    profile.christmasEvent = state;
    store.saveProfile(profile);
    return { ok: true, state, profile };
  }
);

app.post<{ Params: { id: string } }>('/api/profile/:id/events/christmas/claim-milestone', async (req, reply) => {
  const profile = store.get(req.params.id);
  if (!profile) return reply.code(404).send({ error: 'Profile not found' });
  const state = syncChristmasEventState(profile);
  if (!state.milestoneEligible) {
    return reply.code(400).send({ error: '捕获任意 1 只圣诞独特或单局推进满 3 关后即可领取' });
  }
  if (!profile.completedQuests.includes(CHRISTMAS_ACHIEVEMENT_ID)) {
    profile.completedQuests = [...profile.completedQuests, CHRISTMAS_ACHIEVEMENT_ID];
  }
  if (!profile.claimedQuests.includes(CHRISTMAS_ACHIEVEMENT_ID)) {
    profile.claimedQuests = [...profile.claimedQuests, CHRISTMAS_ACHIEVEMENT_ID];
  }
  grantAchievementRewardsToProfile(profile, CHRISTMAS_ACHIEVEMENT_ID);
  const unlockedThemes = new Set<UiThemeId>(profile.unlockedThemeIds ?? []);
  unlockedThemes.add(CHRISTMAS_THEME_ID);
  profile.unlockedThemeIds = Array.from(unlockedThemes);
  const unlockedFrames = new Set<string>(profile.unlockedFrameIds ?? []);
  unlockedFrames.add(CHRISTMAS_FRAME_ID);
  profile.unlockedFrameIds = Array.from(unlockedFrames);
  const unlockedTitles = new Set<string>(profile.unlockedTitleIds ?? []);
  unlockedTitles.add(CHRISTMAS_TITLE_ID);
  profile.unlockedTitleIds = Array.from(unlockedTitles);
  const unlockedBadges = new Set<string>(profile.unlockedBadgeIds ?? []);
  unlockedBadges.add(CHRISTMAS_BADGE_ID);
  profile.unlockedBadgeIds = Array.from(unlockedBadges);
  state.themeClaimed = true;
  state.milestoneClaimed = true;
  profile.christmasEvent = state;
  store.saveProfile(profile);
  return { ok: true, state, profile };
});

app.post<{ Params: { id: string }; Body: { signalId?: string } }>(
  '/api/profile/:id/town/toggle-unique-signal',
  async (_req, reply) => {
    return reply.code(410).send({ error: '旧版异域信号接口已下线，请前往「博士实验室 · 独特实验室」使用动态追踪锁定！' });
  }
);

// ==================== Standalone Top-Down Overworld Safari Zone Mini-Game APIs ====================

protectedPost<{ Params: { id: string }; Body: { item: SafariShopItemKind; bundle?: boolean } }>(
  '/api/profile/:id/safari/buy-item',
  (req, reply) => {
    const profile = store.get(req.params.id);
    if (!profile) return reply.code(404).send({ error: 'Profile not found' });
    const def = SAFARI_SHOP_CATALOG.find((i) => i.id === req.body?.item);
    if (!def) return reply.code(400).send({ error: '未知的原野道具' });

    if (
      def.requiresDistrictId &&
      !isTownDistrictUnlocked(profile.townDistricts, profile.hubUpgrades, def.requiresDistrictId)
    ) {
      const dist = getTownDistrictById(def.requiresDistrictId);
      return reply.code(400).send({ error: `请先在城镇建造「${dist?.nameZh ?? def.requiresDistrictId}」` });
    }
    if (def.requiresUpgradeId && !hasHubUpgrade(profile.hubUpgrades, def.requiresUpgradeId)) {
      const up = getHubUpgradeById(def.requiresUpgradeId);
      return reply.code(400).send({ error: `请先在城镇升级「${up?.nameZh ?? def.requiresUpgradeId}」` });
    }

    const useBundle = Boolean(req.body?.bundle && def.bundleQty && def.bundlePrice);
    const qty = useBundle ? def.bundleQty! : 1;
    const cost = useBundle ? def.bundlePrice! : def.price;
    if (profile.money < cost) {
      return reply.code(400).send({ error: `金币不足（需要 ₽${cost}）` });
    }

    profile.safariBag = {
      safari: profile.safariBag?.safari ?? 0,
      great: profile.safariBag?.great ?? 0,
      ultra: profile.safariBag?.ultra ?? 0,
      master: profile.safariBag?.master ?? 0,
      razz: profile.safariBag?.razz ?? 0,
    };
    profile.money -= cost;
    profile.safariBag[def.id] += qty;
    profile.safariBalls = profile.safariBag.safari;
    store.saveProfile(profile);
    return { ok: true, profile };
  }
);

protectedPost<{ Params: { id: string }; Body: { area?: SafariZoneArea; paid?: boolean } }>(
  '/api/profile/:id/safari/refresh-field',
  (req, reply) => {
    const profile = store.get(req.params.id);
    if (!profile) return reply.code(404).send({ error: 'Profile not found' });
    const area: SafariZoneArea = req.body?.area === 'legends_cave' ? 'legends_cave' : 'grass';
    if (area === 'legends_cave' && !hasHubUpgrade(profile.hubUpgrades, 'hub_safari_legends')) {
      return reply.code(400).send({ error: '请先在城镇原野区升级「传说洞窟」' });
    }

    const areaPool = (profile.safariWildPool ?? []).filter((e) =>
      area === 'legends_cave' ? e.isLegendary : !e.isLegendary
    );
    const paid = Boolean(req.body?.paid);
    const maxRoamers = getSafariMaxRoamers(profile.hubUpgrades);

    if (paid) {
      const savedAreaState =
        profile.safariOverworld?.area === area
          ? profile.safariOverworld
          : profile.safariOverworld?.roamingByArea?.[area];
      const hasFled = (savedAreaState?.fledUids?.length ?? 0) > 0;
      if (areaPool.length === 0) {
        return reply.code(400).send({ error: '该区域原野池暂无宝可梦，请先去冒险中捕捉！' });
      }
      if (areaPool.length <= maxRoamers && !hasFled && savedAreaState) {
        return reply.code(400).send({ error: '当前区域所有宝可梦已全部在场，无需花费金币刷新' });
      }
      if (profile.money < SAFARI_REFRESH_COST) {
        return reply.code(400).send({ error: `金币不足（刷新原野需 ₽${SAFARI_REFRESH_COST}）` });
      }
      profile.money -= SAFARI_REFRESH_COST;
      refreshSafariOverworldRoamers(profile, area, true);
    } else {
      const prev = profile.safariOverworld;
      // Preserve current area state before switching so toggling Grass <-> Legends Cave never grants free refresh
      const nextByArea = { ...(prev?.roamingByArea ?? {}) };
      if (prev?.area) {
        nextByArea[prev.area] = {
          roamingUids: prev.roamingUids ?? [],
          alertByUid: prev.alertByUid ?? {},
          fledUids: prev.fledUids ?? [],
          berryCalmedUids: prev.berryCalmedUids ?? [],
        };
      }
      const targetSaved = nextByArea[area];
      if (targetSaved) {
        const validExisting = (targetSaved.roamingUids ?? []).filter(
          (uid) => areaPool.some((e) => e.uid === uid) && !(targetSaved.fledUids ?? []).includes(uid)
        );
        const restoredState = {
          roamingUids: validExisting,
          alertByUid: targetSaved.alertByUid ?? {},
          fledUids: targetSaved.fledUids ?? [],
          berryCalmedUids: targetSaved.berryCalmedUids ?? [],
        };
        nextByArea[area] = restoredState;
        profile.safariOverworld = {
          area,
          ...restoredState,
          roamingByArea: nextByArea,
        };
      } else if (areaPool.length > 0) {
        profile.safariOverworld = {
          ...(prev ?? { area, roamingUids: [] }),
          roamingByArea: nextByArea,
        };
        refreshSafariOverworldRoamers(profile, area, false);
      } else {
        const emptyState = { roamingUids: [], alertByUid: {}, fledUids: [], berryCalmedUids: [] };
        nextByArea[area] = emptyState;
        profile.safariOverworld = {
          area,
          ...emptyState,
          roamingByArea: nextByArea,
        };
      }
    }

    store.saveProfile(profile);
    return { ok: true, profile };
  }
);

protectedPost<{
  Params: { id: string };
  Body: {
    targetUid?: string;
    item: SafariShopItemKind;
    accuracy: 'miss' | 'nice' | 'great' | 'excellent';
    curve?: boolean;
    swipe?: SafariSwipeSummary;
  };
}>('/api/profile/:id/safari/throw', (req, reply) => {
  const profile = store.get(req.params.id);
  if (!profile) return reply.code(404).send({ error: 'Profile not found' });

  const { targetUid, item, accuracy: claimedAccuracy, curve, swipe } = req.body ?? {};
  const itemDef = SAFARI_SHOP_CATALOG.find((i) => i.id === item);
  if (!itemDef) return reply.code(400).send({ error: '未知的投掷道具' });

  const graded = resolveSafariThrowGrade({
    claimed: claimedAccuracy,
    item,
    swipe,
    curve,
    now: Date.now(),
    state: safariThrowGuards.get(profile.id),
  });
  const accuracy = graded.grade;
  const curveMult = graded.curveMult;

  profile.safariBag = {
    safari: profile.safariBag?.safari ?? 0,
    great: profile.safariBag?.great ?? 0,
    ultra: profile.safariBag?.ultra ?? 0,
    master: profile.safariBag?.master ?? 0,
    razz: profile.safariBag?.razz ?? 0,
  };
  if (profile.safariBag[item] <= 0) {
    return reply.code(400).send({ error: `${itemDef.nameZh}已用完，请先用金币购买` });
  }

  // An omitted UID is a real miss (for example a jump). An explicit,
  // stale target must never fall through to a paid miss or an empty berry.
  const targeted = Object.hasOwn(req.body ?? {}, 'targetUid');
  const target = typeof targetUid === 'string' && targetUid
    ? getSafariRoamingEntries(profile).find(entry => entry.uid === targetUid)
    : undefined;
  if (targeted && (!target || profile.safariWildPool?.filter(entry => entry.uid === targetUid).length !== 1)) {
    return reply.code(409).send({
      reason: 'SAFARI_TARGET_CHANGED',
      error: '目标状态有变，本次未消耗道具。',
    });
  }

  if (item !== 'razz' && target) {
    const targetBucket = classifyPcBoxBucket(target);
    const boxCounts = getPcBoxBucketCounts(profile.safariMons ?? []);
    const cap = getPcBoxBucketCapacity(targetBucket);
    if (boxCounts[targetBucket] >= cap) {
      const label =
        targetBucket === 'exotic'
          ? '异域仓'
          : targetBucket === 'unique'
            ? '独特仓'
            : targetBucket === 'legend'
              ? '传说仓'
              : '常规仓';
      return reply.code(400).send({
        error: `电脑${label}已满（${boxCounts[targetBucket]}/${cap}），请先在电脑页放生或一键清理后再捕捉`,
      });
    }
  }

  profile.safariBag[item] -= 1;
  profile.safariBalls = profile.safariBag.safari;
  safariThrowGuards.set(profile.id, graded.state);

  const overworld = profile.safariOverworld ?? {
    area: 'grass' as SafariZoneArea,
    roamingUids: [],
    alertByUid: {},
    fledUids: [],
    berryCalmedUids: [],
  };
  overworld.roamingUids = overworld.roamingUids ?? [];
  overworld.alertByUid = overworld.alertByUid ?? {};
  overworld.fledUids = overworld.fledUids ?? [];
  overworld.berryCalmedUids = overworld.berryCalmedUids ?? [];

  // Razz Berry: attracts & calms nearby mon (+20% catch rate, lowers alertness)
  if (item === 'razz') {
    if (target) {
      if (!overworld.berryCalmedUids.includes(target.uid)) {
        overworld.berryCalmedUids.push(target.uid);
      }
      overworld.alertByUid[target.uid] = Math.max(0, (overworld.alertByUid[target.uid] ?? 0) - 25);
    }
    profile.safariOverworld = overworld;
    store.saveProfile(profile);
    return {
      ok: true,
      result: 'calmed',
      logZh: target
        ? `${getSpeciesZh(target.speciesId, target.name)} 被蔓莓果吸引停下了脚步（捕获率 +12%）！`
        : '蔓莓果落在了草地上！',
      profile,
    };
  }

  // Ball missed target (or mon jumped to dodge)
  if (!target || accuracy === 'miss') {
    profile.safariOverworld = overworld;
    store.saveProfile(profile);
    return {
      ok: true,
      result: 'miss',
      shakes: 0,
      logZh: '偏了一点！精灵球滚进了草丛里。',
      profile,
    };
  }

  // Balanced Safari catch probability: species base × ball mult × throw accuracy × Safari Radar (+15%) + Razz Berry (+12%)
  const effBaseStats = getEffectiveSpeciesBaseStats(target.speciesId, Boolean(profile.patchMode));
  const effBst =
    effBaseStats.hp + effBaseStats.atk + effBaseStats.def + effBaseStats.spa + effBaseStats.spd + effBaseStats.spe;
  const baseRate = target.isLegendary ? 10 : effBst >= 520 ? 20 : 34;
  const accMult = (accuracy === 'excellent' ? 1.55 : accuracy === 'great' ? 1.25 : 1.0) * curveMult;
  const radarMult = hasSafariRadar(profile.hubUpgrades) ? 1.15 : 1.0;
  const calmed = overworld.berryCalmedUids.includes(target.uid);
  const catchChance =
    item === 'master'
      ? 100
      : Math.min(95, Math.round(baseRate * itemDef.catchMult * accMult * radarMult + (calmed ? 12 : 0)));

  const roll = Math.random() * 100;
  if (roll < catchChance) {
    // Caught! Move EXACT adventure individual (IVs/nature/ability/shiny/unique moves) from Safari Pool -> PC Box
    // Authentic GBA Rogue_GetEggSpecies: non-legendary evolved Pokémon devolve to 1st-stage egg species on PC intake!
    const exactMon: RogueMonInstance = {
      ...createRogueMon({ speciesId: target.speciesId, level: STARTER_MON_LEVEL, shiny: target.shiny, patchMode: Boolean(profile.patchMode) }),
      uid: `pc_${randomBytesHex(5)}`,
      ivs: { ...target.ivs },
      nature: target.nature,
      ability: target.ability,
      shiny: target.shiny,
      pokeball: item === 'master' ? 'master-ball' : item === 'ultra' ? 'ultra-ball' : item === 'great' ? 'great-ball' : 'poke-ball',
    };
    const newSum = sumIvs(target.ivs);

    const intakeRes = recordSafariIndividual(profile, exactMon, {
      isUniqueVariant: Boolean(target.isUniqueVariant || target.uniqueMeta),
      uniqueMeta: target.uniqueMeta,
      customMoveIds: target.customMoveIds,
    });
    const isUpgrade = intakeRes.replaced;
    const savedRec = intakeRes.savedRecord;

    profile.safariWildPool = (profile.safariWildPool ?? []).filter((e) => e.uid !== target.uid);
    overworld.roamingUids = overworld.roamingUids.filter((uid) => uid !== target.uid);
    overworld.berryCalmedUids = overworld.berryCalmedUids.filter((uid) => uid !== target.uid);
    delete overworld.alertByUid[target.uid];
    overworld.roamingByArea = {
      ...(overworld.roamingByArea ?? {}),
      [overworld.area]: {
        roamingUids: overworld.roamingUids,
        alertByUid: overworld.alertByUid,
        fledUids: overworld.fledUids,
        berryCalmedUids: overworld.berryCalmedUids,
      },
    };
    profile.safariOverworld = overworld;

    let refundMoney = 0;
    if (!isUpgrade) {
      refundMoney =
        target.uniqueMeta?.rarity === 'EXOTIC'
          ? 1500
          : target.isUniqueVariant || target.uniqueMeta || target.isLegendary
            ? 800
            : 300;
      profile.money += refundMoney;
    }

    const origZh = getSpeciesZh(target.speciesId, target.name);
    const savedZh = getSpeciesZh(savedRec.speciesId, savedRec.name);
    const devolveNote = intakeRes.devolvedFrom ? `（退化为初阶 ${savedZh}）` : '';
    const slotTag =
      target.uniqueMeta?.rarity === 'EXOTIC'
        ? target.shiny
          ? '闪光异域'
          : '异域'
        : target.uniqueMeta || target.isUniqueVariant
          ? target.shiny
            ? '闪光独特'
            : '独特个体'
          : target.shiny
            ? '闪光个体'
            : '';
    const logZh = intakeRes.full
      ? `收服 ${origZh}${devolveNote}，但电脑对应仓位已满，已折算为研究补贴 +₽${refundMoney}！`
      : `成功收服 ${target.shiny ? '★' : ''}${origZh}${devolveNote}${slotTag ? `（${slotTag}·` : '（'}总IV ${newSum}），已收录入电脑！`;

    if (target.shiny) {
      profile.totalShinyCaught = (profile.totalShinyCaught ?? 0) + 1;
    }
    evaluateHubMiscQuests(profile, 'SAFARI_CATCH', {
      caughtShiny: Boolean(target.shiny),
      caughtLegendary: Boolean(target.isLegendary),
    });
    store.saveProfile(profile);
    return {
      ok: true,
      result: 'caught',
      shakes: 3,
      catchChance,
      accuracy,
      ...(item !== 'master' && { throwMultiplier: accMult, curveMult }),
      caughtRecord: {
        ...savedRec,
        name: savedZh,
      },
      upgradedPc: isUpgrade,
      refundMoney,
      logZh,
      profile,
    };
  }

  // Broke free — increment alertness; if spooked (>=90), flees back into Safari Pool (never deleted!)
  const alertInc = accuracy === 'excellent' ? 22 : 34;
  const nextAlert = Math.min(100, (overworld.alertByUid[target.uid] ?? 0) + alertInc);
  overworld.alertByUid[target.uid] = nextAlert;
  overworld.berryCalmedUids = overworld.berryCalmedUids.filter((uid) => uid !== target.uid);
  const shakes = roll < catchChance + 25 ? 2 : 1;
  const zhName = getSpeciesZh(target.speciesId, target.name);

  if (nextAlert >= 90) {
    overworld.fledUids.push(target.uid);
    overworld.roamingUids = overworld.roamingUids.filter((uid) => uid !== target.uid);
    overworld.roamingByArea = {
      ...(overworld.roamingByArea ?? {}),
      [overworld.area]: {
        roamingUids: overworld.roamingUids,
        alertByUid: overworld.alertByUid,
        fledUids: overworld.fledUids,
        berryCalmedUids: overworld.berryCalmedUids,
      },
    };
    profile.safariOverworld = overworld;
    store.saveProfile(profile);
    return {
      ok: true,
      result: 'fled',
      shakes,
      catchChance,
      accuracy,
      throwMultiplier: accMult, curveMult,
      alert: nextAlert,
      logZh: `${zhName} 受惊钻进了草丛深处（仍保留在原野池中，刷新后可再遇）！`,
      profile,
    };
  }

  overworld.roamingByArea = {
    ...(overworld.roamingByArea ?? {}),
    [overworld.area]: {
      roamingUids: overworld.roamingUids,
      alertByUid: overworld.alertByUid,
      fledUids: overworld.fledUids,
      berryCalmedUids: overworld.berryCalmedUids,
    },
  };
  profile.safariOverworld = overworld;
  store.saveProfile(profile);
  return {
    ok: true,
    result: 'broke_free',
    shakes,
    catchChance,
    accuracy,
    throwMultiplier: accMult, curveMult,
    alert: nextAlert,
    logZh: `${zhName} 挣脱了${itemDef.nameZh}！再瞄准核心丢球或喂蔓莓果。`,
    profile,
  };
});

app.get<{ Querystring: { category?: string; q?: string } }>('/api/achievements', async (req) => {
  const { category, q } = req.query;
  let items =
    category === 'MASTERY'
      ? MASTERY_ACHIEVEMENTS_CATALOG
      : category && category !== 'ALL'
        ? ACHIEVEMENTS_CATALOG.filter((item) => item.category === category)
        : ACHIEVEMENTS_CATALOG;
  if (q?.trim()) {
    const kw = q.trim().toLowerCase();
    items = items.filter((item) => {
      const titleZh = item.rewardTitleId ? (getTitleById(item.rewardTitleId)?.nameZh ?? '') : '';
      const shopMatch = (item.rewardShopItemIds ?? []).some((itemId) => {
        const label = getGimmickConsumableMeta(itemId)?.nameZh ?? getHeldItemZh(itemId);
        return label.toLowerCase().includes(kw) || itemId.toLowerCase().includes(kw);
      });
      const gmaxMatch =
        (item.rewardGmaxSpeciesIds?.length ?? 0) > 0 &&
        ('超极巨'.includes(kw) || 'gmax'.includes(kw));
      return (
        item.name.toLowerCase().includes(kw) ||
        item.nameZh.toLowerCase().includes(kw) ||
        item.descriptionZh.toLowerCase().includes(kw) ||
        (item.masterySpeciesId?.toLowerCase().includes(kw) ?? false) ||
        titleZh.toLowerCase().includes(kw) ||
        shopMatch ||
        gmaxMatch
      );
    });
  }
  return { total: items.length, items };
});

protectedPost<{ Body: { profileId: string; questId: string } }>('/api/achievements/claim', (req, reply) => {
  const { profileId, questId } = req.body;
  const profile = store.get(profileId);
  if (!profile) return reply.code(404).send({ error: 'Profile not found' });

  if (!profile.completedQuests.includes(questId)) {
    return reply.code(400).send({ error: 'Quest not yet completed' });
  }
  if (profile.claimedQuests.includes(questId)) {
    return reply.code(400).send({ error: 'Quest reward already claimed' });
  }

  const quest = getAchievementById(questId);
  if (!quest) return reply.code(404).send({ error: 'Quest not found' });

  profile.claimedQuests.push(questId);
  const granted = grantAchievementRewardsToProfile(profile, questId);
  syncClaimedAchievementCosmetics(profile);
  syncProfileLooksAndThemes(profile, { lineageResolver: getSpeciesLineageIds });
  store.saveProfile(profile);

  return {
    ok: true,
    profile,
    rewardMoney: granted.money,
    rewardSupplies: granted.supplies,
    unlockedTitleId: granted.titleId ?? null,
    unlockedFrameId: granted.frameId ?? null,
    unlockedBadgeId: granted.badgeId ?? null,
    unlockedCardId: granted.cardId ?? null,
    unlockedSpecies: [],
    unlockedShopItems: granted.shopItemIds,
    unlockedGmaxSpeciesIds: granted.gmaxSpeciesIds,
    unlockedHubUpgrades: [],
    unlockedFlags: [],
  };
});

protectedPost<{ Body: { profileId: string; scope?: 'ALL' | 'STANDARD' | 'MASTERY' } }>('/api/achievements/claim-all', (req, reply) => {
  const { profileId, scope = 'ALL' } = req.body;
  const profile = store.get(profileId);
  if (!profile) return reply.code(404).send({ error: 'Profile not found' });

  const claimedSet = new Set(profile.claimedQuests);
  const claimableIds = profile.completedQuests.filter((id) => {
    if (claimedSet.has(id)) return false;
    const def = getAchievementById(id);
    if (!def) return false;
    if (scope === 'MASTERY') return def.category === 'MASTERY';
    if (scope === 'STANDARD') return def.category !== 'MASTERY';
    return true;
  });
  if (claimableIds.length === 0) {
    return {
      ok: true,
      profile,
      claimedIds: [],
      totalMoney: 0,
      totalSupplies: 0,
      unlockedTitles: [],
      unlockedFrames: [],
      unlockedBadges: [],
      unlockedCards: [],
      unlockedShopItems: [],
      unlockedGmaxSpeciesIds: [],
    };
  }

  let totalMoney = 0;
  let totalSupplies = 0;
  const unlockedTitles: string[] = [];
  const unlockedFrames: string[] = [];
  const unlockedBadges: string[] = [];
  const unlockedCards: string[] = [];
  const unlockedShopItems: string[] = [];
  const unlockedGmaxSpeciesIds: string[] = [];

  for (const id of claimableIds) {
    profile.claimedQuests.push(id);
    const granted = grantAchievementRewardsToProfile(profile, id);
    totalMoney += granted.money;
    totalSupplies += granted.supplies;
    if (granted.titleId) unlockedTitles.push(granted.titleId);
    if (granted.frameId) unlockedFrames.push(granted.frameId);
    if (granted.badgeId) unlockedBadges.push(granted.badgeId);
    if (granted.cardId) unlockedCards.push(granted.cardId);
    if (granted.shopItemIds.length > 0) unlockedShopItems.push(...granted.shopItemIds);
    if (granted.gmaxSpeciesIds.length > 0) unlockedGmaxSpeciesIds.push(...granted.gmaxSpeciesIds);
  }

  syncClaimedAchievementCosmetics(profile);
  syncProfileLooksAndThemes(profile, { lineageResolver: getSpeciesLineageIds });
  store.saveProfile(profile);
  return {
    ok: true,
    profile,
    claimedIds: claimableIds,
    totalMoney,
    totalSupplies,
    unlockedTitles,
    unlockedFrames,
    unlockedBadges,
    unlockedCards,
    unlockedShopItems: Array.from(new Set(unlockedShopItems)),
    unlockedGmaxSpeciesIds: Array.from(new Set(unlockedGmaxSpeciesIds)),
  };
});

app.get('/api/pokedex/variants', async () => {
  return { total: POKEDEX_VARIANTS.length, items: POKEDEX_VARIANTS };
});

app.get<{ Querystring: { region?: string } }>('/api/trainers', async (req) => {
  const { region } = req.query;
  const items = region ? TRAINERS.filter((t) => t.region === region.toUpperCase()) : TRAINERS;
  return { total: items.length, items };
});

app.get<{ Querystring: { seed?: string; stage?: string } }>('/api/runs/preview-path', async (req) => {
  const seed = req.query.seed || 'EMERALD-ROGUE-2026';
  const stage = Math.max(0, Math.min(13, Number(req.query.stage || 0) || 0));
  const nodes = generateStagePath(seed, stage, 5);
  return {
    seed,
    stage,
    levelCap: getLevelCapForStage(stage),
    nodes,
  };
});

// ==================== Phase 2: Full Adventure Run APIs ====================

function buildStageLabelZh(stage: number): string {
  if (stage < 8) return `第 ${stage + 1} 道馆`;
  if (stage < 12) return `四天王 ${stage - 7}`;
  if (stage >= 13) return '终极冠军战';
  return '联盟冠军战';
}

function buildMaskedStageBossName(stage: number): string {
  if (stage < 8) return `第${stage + 1}道馆馆主`;
  if (stage < 12) return `四天王 ${stage - 7}`;
  if (stage >= 13) return '终极冠军';
  return '联盟冠军';
}

const VALID_POKEBALL_IDS = new Set<PokeballId>([
  'poke-ball',
  'great-ball',
  'ultra-ball',
  'master-ball',
  'net-ball',
  'dive-ball',
  'nest-ball',
  'repeat-ball',
  'luxury-ball',
  'heal-ball',
  'quick-ball',
  'dusk-ball',
  'timer-ball',
  'beast-ball',
]);

function sanitizePokeballId(raw: unknown, fallback: PokeballId = 'poke-ball'): PokeballId {
  if (typeof raw === 'string' && VALID_POKEBALL_IDS.has(raw as PokeballId)) {
    return raw as PokeballId;
  }
  return fallback;
}

const VALID_POKE_TYPES = new Set<string>([
  'Normal', 'Fire', 'Water', 'Electric', 'Grass', 'Ice',
  'Fighting', 'Poison', 'Ground', 'Flying', 'Psychic', 'Bug',
  'Rock', 'Ghost', 'Dragon', 'Dark', 'Steel', 'Fairy',
]);

const VALID_BAG_HEAL_IDS = new Set<string>([
  'potion', 'super-potion', 'hyper-potion', 'max-potion', 'full-restore', 'full-heal',
  'revive', 'max-revive', 'ether', 'max-ether', 'max-elixir', 'pp-up', 'rare-candy',
  'ability-capsule', 'ability-patch', 'x-attack', 'x-defense', 'x-sp-atk', 'x-speed', 'dire-hit', 'gimmick-charge',
]);

function syncRunGimmickChargesAfterBattle(
  run: RunState,
  incomingCharges: GimmickChargeMap | undefined,
  _prevChargeQty: number,
  _nextChargeQty: number
) {
  const enabled = run.enabledGimmicks ?? [];
  if (enabled.length === 0) return;
  if (!incomingCharges || typeof incomingCharges !== 'object') return;
  const nextMap: GimmickChargeMap = {};
  for (const g of enabled) {
    const prevReady = run.gimmickCharges?.[g] !== false;
    const incomingReady = incomingCharges[g] !== false;
    // Star Wish Core is field-only; a depleted gimmick (false) stays depleted until stage advance or out-of-battle recharge
    nextMap[g] = prevReady ? incomingReady : false;
  }
  run.gimmickCharges = nextMap;
}

function isVictoryLapLocked(run: RunState): boolean {
  return Boolean(run.victoryLap?.active);
}

function returnItemNameToBag(bag: RunBag, itemName?: string): string | undefined {
  if (!itemName) return undefined;
  const meta = getHeldItemMeta(itemName);
  if (meta) {
    bag.heldItems = bag.heldItems ?? {};
    bag.heldItems[meta.id] = (bag.heldItems[meta.id] ?? 0) + 1;
    return meta.id;
  }
  const norm = itemName.toLowerCase().replace(/[^a-z0-9]/g, '');
  const dualEntry = Object.entries(DUAL_EVO_TO_HELD_ITEM_ID).find(([, heldId]) => heldId === norm);
  if (dualEntry) {
    bag.evoItems = bag.evoItems ?? {};
    bag.evoItems[dualEntry[0]] = (bag.evoItems[dualEntry[0]] ?? 0) + 1;
    return dualEntry[0];
  }
  if (norm) {
    bag.heldItems = bag.heldItems ?? {};
    bag.heldItems[norm] = (bag.heldItems[norm] ?? 0) + 1;
    return norm;
  }
  return undefined;
}

function reconcilePostBattlePartyEvos(
  run: RunState,
  nextParty: RogueMonInstance[],
  profile?: PlayerProfile | null
): void {
  const prevByUid = new Map(run.party.map((m) => [m.uid, m]));
  const everstoneActive = Boolean(run.activeCurses?.includes('curse_everstone'));
  for (let i = 0; i < nextParty.length; i++) {
    const sub = nextParty[i];
    const prev = prevByUid.get(sub.uid);
    if (prev && prev.speciesId !== sub.speciesId) {
      const isValidEvo =
        !everstoneActive &&
        isReachableLevelEvolution(
          prev.speciesId,
          sub.speciesId,
          sub.level,
          { ...prev, level: sub.level, moves: sub.moves },
          2,
          Boolean(run.patchMode)
        );
      if (!isValidEvo) {
        nextParty[i] = {
          ...sub,
          speciesId: prev.speciesId,
          dexNum: prev.dexNum,
          name: prev.name,
          types: [...prev.types],
          ability: prev.ability,
        };
      } else if (profile) {
        if (!profile.safariSpeciesIds.includes(sub.speciesId)) {
          profile.safariSpeciesIds.unshift(sub.speciesId);
        }
        if (
          profile.unlockedGmaxSpeciesIds?.includes(sub.speciesId) &&
          GMAX_CAPABLE_SPECIES.has(sub.speciesId)
        ) {
          sub.gigantamax = true;
        }
      }
    }
    syncKeldeoResoluteForm(nextParty[i]);
    refreshPendingEvolutions(nextParty[i], Boolean(run.patchMode));
  }
}

function buildDarkDealOffersForNode(run: RunState, nodeSeed: string): DarkDealOffer[] {
  const { charms, hiddenCurse: firstCurse } = rollDarkDealOffering(
    `${nodeSeed}-dark-deal`,
    run.activeCharms,
    run.activeCurses
  );
  const blockedPairs = new Set(charms.map((c) => c.pairedEffect).filter((p): p is string => Boolean(p)));
  const blockedPairList = Array.from(blockedPairs);
  const usedCurseIds = new Set<string>([firstCurse.id]);
  return charms.map((charm, idx) => {
    let pairedCurse = firstCurse;
    if (idx > 0) {
      const altPool = CURSES_CATALOG.filter(
        (c) =>
          !c.poolDisabled &&
          !usedCurseIds.has(c.id) &&
          (!c.pairedEffect || !blockedPairs.has(c.pairedEffect)) &&
          !(c.stackable === false && run.activeCurses.includes(c.id))
      );
      if (altPool.length > 0) {
        pairedCurse = altPool[hashSeed(`${nodeSeed}-dd-curse-${idx}`) % altPool.length];
        usedCurseIds.add(pairedCurse.id);
      } else {
        pairedCurse = rollRandomInRunCurse(
          `${nodeSeed}-dd-fallback-${idx}`,
          run.activeCurses,
          blockedPairList
        );
      }
    }
    return {
      id: `dark_offer_${charm.id}`,
      charmId: charm.id,
      charmNameZh: charm.nameZh,
      charmDescZh: charm.descZh,
      curseId: pairedCurse.id,
      curseNameZh: pairedCurse.nameZh,
      curseDescZh: pairedCurse.descZh,
    };
  });
}

/**
 * 4 distinct deterministic Shrine Altar variants (expanded for rich replayability):
 * 0: Sacred Ash Altar (GBA classic) — charm_extra_life <-> curse_party_limit (fallback random curse at 5 stacks)
 * 1: War Altar — charm_crit + all living teammates +4 IV <-> compatible random curse
 * 2: Vitality Spring — charm_endure + full living heal & Flask refill <-> compatible random curse
 * 3: Relic Altar — charm_shop_discount + Rare Candy x2 + Stage Held Item <-> compatible random curse
 */
function buildShrineContractForNode(run: RunState, nodeSeed: string): {
  contract: ShrineContractData;
  eventTitle: string;
  eventDesc: string;
  relicItemId?: string;
  relicItemNameZh?: string;
} {
  const variantRoll = hashSeed(`${nodeSeed}-shrine-variant`) % 4;

  if (variantRoll === 1) {
    const critCharm = CHARMS_CATALOG.find((c) => c.id === 'charm_crit')!;
    const costCurse = rollRandomInRunCurse(`${nodeSeed}-shrine-war`, run.activeCurses, ['crit']);
    return {
      contract: {
        variantId: 'war_altar',
        titleZh: '战意祭坛',
        bonusSummaryZh: '极光急所护符 + 存活全队 6 项个体值 +4',
        ivBonusAll: 4,
        grantCharmId: critCharm.id,
        grantCharmNameZh: critCharm.nameZh,
        grantCharmDescZh: `${critCharm.descZh}，并令当前存活全队 6 项个体值 +4`,
        costCurseId: costCurse.id,
        costCurseNameZh: costCurse.nameZh,
        costCurseDescZh: costCurse.descZh,
        alreadyOwned: false,
      },
      eventTitle: '古老神殿 · 战意祭坛',
      eventDesc: '以一项随机诅咒换取急所护符与全队全项个体值强化，或平静离开。',
    };
  }

  if (variantRoll === 2) {
    const endureCharm = CHARMS_CATALOG.find((c) => c.id === 'charm_endure')!;
    const costCurse = rollRandomInRunCurse(`${nodeSeed}-shrine-vitality`, run.activeCurses, ['endure']);
    const flaskNote = run.healingFlaskEnabled ? '并补满疗伤水壶' : '';
    return {
      contract: {
        variantId: 'vitality_spring',
        titleZh: '生命泉坛',
        bonusSummaryZh: `坚毅护符 + 存活全队满血满 PP${flaskNote ? ' + 补满水壶' : ''}`,
        healsParty: true,
        grantCharmId: endureCharm.id,
        grantCharmNameZh: endureCharm.nameZh,
        grantCharmDescZh: `${endureCharm.descZh}；立刻令存活全队满血满状态满 PP${flaskNote}`,
        costCurseId: costCurse.id,
        costCurseNameZh: costCurse.nameZh,
        costCurseDescZh: costCurse.descZh,
        alreadyOwned: false,
      },
      eventTitle: '古老神殿 · 生命泉坛',
      eventDesc: '以一项随机诅咒换取坚毅护符与全队满状态恢复，或平静离开。',
    };
  }

  if (variantRoll === 3) {
    const shopCharm = CHARMS_CATALOG.find((c) => c.id === 'charm_shop_discount')!;
    const costCurse = rollRandomInRunCurse(`${nodeSeed}-shrine-relic`, run.activeCurses, ['shop_price']);
    const relicItem = pickStageHeldItem(Math.min(13, run.stage + 2), `${nodeSeed}-shrine-relic-item`);
    const relicId = relicItem?.id ?? 'leftovers';
    const relicName = relicItem?.nameZh ?? '吃剩的东西';
    return {
      contract: {
        variantId: 'relic_altar',
        titleZh: '秘宝祭坛',
        bonusSummaryZh: `折扣护符 + 神奇糖果 ×2 + ${relicName} ×1`,
        bonusItemsZh: `神奇糖果 ×2 + ${relicName} ×1`,
        grantCharmId: shopCharm.id,
        grantCharmNameZh: shopCharm.nameZh,
        grantCharmDescZh: `${shopCharm.descZh}，并获赠神奇糖果 ×2 与 ${relicName} ×1`,
        costCurseId: costCurse.id,
        costCurseNameZh: costCurse.nameZh,
        costCurseDescZh: costCurse.descZh,
        alreadyOwned: false,
      },
      eventTitle: '古老神殿 · 秘宝祭坛',
      eventDesc: '以一项随机诅咒换取商道折扣护符与秘宝补给，或平静离开。',
      relicItemId: relicId,
      relicItemNameZh: relicName,
    };
  }

  // Variant 0: GBA classic Sacred Ash Altar
  const extraLifeCharm = CHARMS_CATALOG.find((c) => c.id === 'charm_extra_life')!;
  const partyLimitCurse = CURSES_CATALOG.find((c) => c.id === 'curse_party_limit')!;
  const curLimitStacks = (run.activeCurses ?? []).filter((c) => c === 'curse_party_limit').length;
  const canStackPartyCurse = curLimitStacks < 5;
  const costCurse = canStackPartyCurse
    ? partyLimitCurse
    : rollRandomInRunCurse(`${nodeSeed}-shrine-fallback`, run.activeCurses);
  return {
    contract: {
      variantId: 'sacred_ash',
      titleZh: '圣灰祭坛',
      bonusSummaryZh: '圣灰 · 复活护符 ×1（团灭满血复活，可叠层）',
      grantCharmId: extraLifeCharm.id,
      grantCharmNameZh: '圣灰 · 复活护符',
      grantCharmDescZh: '团灭时消耗 1 份，令全队满血满状态复活并返回地图（可叠层）',
      costCurseId: costCurse.id,
      costCurseNameZh: costCurse.nameZh,
      costCurseDescZh: canStackPartyCurse
        ? `队伍上限由 ${Math.max(1, 6 - curLimitStacks)} 降至 ${Math.max(1, 5 - curLimitStacks)} 只`
        : costCurse.descZh,
      alreadyOwned: false,
    },
    eventTitle: '古老神殿 · 圣灰祭坛',
    eventDesc: canStackPartyCurse
      ? '以队伍上限诅咒换取 1 份圣灰庇佑（可叠加），或平静离开。'
      : `队伍上限已触底，以「${costCurse.nameZh}」换取 1 份圣灰庇佑，或平静离开。`,
  };
}

function buildStageBossEncounter(run: RunState, diffBonus: number, isDoubles: boolean) {
  return generateTrainerEncounter({
    seed: `${run.seed}-s${run.stage}-boss-scout`,
    pokedexVariant: run.pokedexVariant,
    evilTeamId: run.evilTeamId,
    teamBossTrainerId: run.teamBossTrainerId,
    rivalTrainerId: run.rivalTrainerId,
    rivalBaseSpeciesIds: run.rivalBaseSpeciesIds,
    rivalHasShiny: run.rivalHasShiny,
    bossTrainerId: run.bossTrainerIds?.[run.stage],
    stage: run.stage,
    levelCap: run.levelCap,
    diffBonus,
    difficulty: run.difficulty,
    roomType: 'BOSS',
    doubles: isDoubles,
    patchMode: Boolean(run.patchMode),
  });
}

function isReststopRandomanPresent(_node: AdventureNode, nodeSeed: string): boolean {
  return hashSeed(`${nodeSeed}-reststop-randoman-roll`) % 3 === 0;
}

function shouldReststopSpawnRival(run: RunState, node: AdventureNode): boolean {
  if (node.roomType !== 'RESTSTOP') return false;
  const rivalStages = run.rivalEncounterStages ?? [];
  const encounteredStages = run.rivalEncounteredStages ?? [];
  const isScheduledRivalStage =
    rivalStages.includes(run.stage) && !encounteredStages.includes(run.stage);
  if (!isScheduledRivalStage) return false;
  // In Gauntlet (or any stage with 0 ROUTE nodes), guarantee 100% Rival spawn at RESTSTOP so Rival is never skipped
  const hasAnyRouteInStage = run.nodes.some((n) => n.roomType === 'ROUTE');
  if (run.campaignId === 'gauntlet' || !hasAnyRouteInStage) {
    return true;
  }
  const nodeSeed = getStaticNodeSeed(run, node);
  // Deterministic 50% roll per RESTSTOP node during a scheduled Rival stage (shares 3-4 run budget with ROUTE)
  return hashSeed(`${nodeSeed}-reststop-rival-roll`) % 2 === 0;
}

function buildGatekeeperRivalSpot(
  run: RunState,
  node: AdventureNode,
  nodeSeed: string,
  diffBonus: number,
  doubles: boolean,
  location: 'ROUTE' | 'RESTSTOP'
): RouteTrainerSpot {
  const encounteredStages = run.rivalEncounteredStages ?? [];
  const rivalEnc = generateTrainerEncounter({
    seed: `${nodeSeed}-rival-gatekeeper`,
    pokedexVariant: run.pokedexVariant,
    evilTeamId: run.evilTeamId,
    rivalTrainerId: run.rivalTrainerId,
    rivalBaseSpeciesIds: run.rivalBaseSpeciesIds,
    rivalHasShiny: run.rivalHasShiny,
    stage: run.stage,
    levelCap: run.levelCap,
    softLevelCap: run.softLevelCap ?? run.levelCap,
    diffBonus,
    difficulty: run.difficulty,
    roomType: 'RIVAL',
    doubles,
    patchMode: Boolean(run.patchMode),
  });
  equipEnemyGimmickGear(rivalEnc.enemyTeam, run, rivalEnc.specialtyType);
  const encIdx = encounteredStages.length + 1;
  const rivalQuotes =
    location === 'RESTSTOP'
      ? [
          '在这里遇上了？整备完先来比试一场！',
          '正好在这休整，离站前先过我这关！',
          '离联盟越来越近，出站前全力一战！',
          '决战前的最后考验，准备好了就来吧！',
        ]
      : [
          '初次交手，试试搭档的成色！',
          '我也变强了，再战一场！',
          '离联盟越来越近，全力以赴！',
          '决战前的最后考验，来吧！',
        ];
  let rivalDialogueZh = rivalQuotes[Math.min(rivalQuotes.length - 1, encIdx - 1)];
  const aiCfgNow = getActiveAiRemoteConfig().config;
  if (aiCfgNow.rivalCrossBattleMemory && run.rivalIntel) {
    const rememberedMon = run.party.find((m) => {
      const intel = run.rivalIntel?.[m.uid];
      return Boolean(intel && intel.moves.length > 0);
    });
    if (rememberedMon) {
      const monZh = getSpeciesZh(rememberedMon.speciesId, rememberedMon.name);
      rivalDialogueZh = `你那只「${monZh}」上次的招数我记下来了，这次不会再吃亏了！`;
    }
  }
  return {
    id: `rival_${node.id}`,
    enemyName: rivalEnc.enemyName,
    trainerSprite: rivalEnc.trainerSprite,
    specialtyType: rivalEnc.specialtyType,
    trainerPokeballSlug: rivalEnc.trainerPokeballSlug,
    doubles,
    enemyTeam: rivalEnc.enemyTeam,
    rewardMoney: 0, // Battle bounty is computed centrally in RogueBattleSession
    isGatekeeper: true,
    rivalEncounterIndex: encIdx,
    rivalDialogueZh,
  };
}

function shouldRouteSpawnGatekeeper(run: RunState, node: AdventureNode): boolean {
  if (node.roomType !== 'ROUTE') return false;
  const rivalStages = run.rivalEncounterStages ?? [];
  const encounteredStages = run.rivalEncounteredStages ?? [];
  const isScheduledRivalStage =
    rivalStages.includes(run.stage) && !encounteredStages.includes(run.stage);
  if (!isScheduledRivalStage) return false;
  if (node.depth >= 1) return true;

  // All-paths downstream check: defer from depth === 0 ONLY if EVERY path forward from this node guarantees a downstream ROUTE
  const nodeById = new Map(run.nodes.map((n) => [n.id, n]));
  const memo = new Map<string, boolean>();
  const allPathsContainRoute = (id: string, visiting: Set<string>): boolean => {
    if (memo.has(id)) return memo.get(id)!;
    if (visiting.has(id)) return false;
    const cur = nodeById.get(id);
    if (!cur) return false;
    if (cur.roomType === 'ROUTE') {
      memo.set(id, true);
      return true;
    }
    if (!cur.nextIds || cur.nextIds.length === 0) {
      memo.set(id, false);
      return false;
    }
    visiting.add(id);
    const res = cur.nextIds.every((cid) => allPathsContainRoute(cid, visiting));
    visiting.delete(id);
    memo.set(id, res);
    return res;
  };
  if (
    node.nextIds.length > 0 &&
    node.nextIds.every((cid) => allPathsContainRoute(cid, new Set([node.id])))
  ) {
    return false;
  }
  return true;
}

function buildReststopCatalogForNode(
  run: RunState,
  profile: PlayerProfile | null | undefined,
  node: AdventureNode
): ShopItemDefinition[] {
  const subType = node.subType ?? 'SHOP';
  const nodeSeed = getStaticNodeSeed(run, node);
  const hubDiscount = getHubShopDiscount(profile?.townDistricts, profile?.hubUpgrades);
  const priceMult = getShopPriceMultiplier(run.activeCharms, run.activeCurses) * hubDiscount;
  const partyNeededEvoItems = Array.from(
    new Set(run.party.flatMap((m) => getItemEvolutionsForMon(m.speciesId, Boolean(run.patchMode), m.uniqueMeta).map((e) => e.itemId)))
  );
  const ownedTmIds = Object.keys(run.bag.tms ?? {}).filter((k) => (run.bag.tms?.[k] ?? 0) > 0);
  const ownedHeldItemKeys = Array.from(
    new Set([
      ...Object.keys(run.bag.heldItems ?? {}).filter((k) => (run.bag.heldItems?.[k] ?? 0) > 0),
      ...run.party
        .map((m) => (m.item ? getHeldItemMeta(m.item)?.id ?? m.item.toLowerCase().replace(/[^a-z0-9]/g, '') : ''))
        .filter(Boolean),
    ])
  );
  const soldOutItemIds = run.shopBoughtRareByNode?.[node.id] ?? [];
  const releaseOnFaint = Boolean(
    run.configLab?.releaseOnFaint !== false || run.activeCurses?.includes('curse_release_fainted')
  );
  const equippedCard = getCharacterCardById(run.equippedCardId || profile?.equippedCardId || 'brendan');
  const leonDiscountActive = Boolean(!run.leonDiscountUsed && equippedCard.firstTmOrGimmickDiscountMult);
  return buildReststopShopItems(
    subType,
    nodeSeed,
    priceMult,
    run.stage,
    true,
    run.rareShopEnabled ?? false,
    {
      enabledGimmicks: run.enabledGimmicks,
      partySpeciesIds: run.party.map((m) => m.speciesId),
      partyMoveTypes: run.party.flatMap((m) => m.moves.map((mv) => mv.type)),
      partyNeededEvoItems,
      runTrPool: run.runTrPool,
      ownedTmIds,
      ownedHeldItemKeys,
      soldOutItemIds,
      releaseOnFaint,
      healDiscountMult: equippedCard.reststopHealDiscountMult,
      ballDiscountMult: equippedCard.reststopBallDiscountMult,
      rareDiscountMult: equippedCard.reststopRareDiscountMult,
      extraHeldSlots: equippedCard.reststopExtraHeldSlots,
      firstTmOrGimmickDiscountMult: leonDiscountActive
        ? equippedCard.firstTmOrGimmickDiscountMult
        : undefined,
    }
  );
}

/**
 * Authentic Emerald Rogue per-node static seed (mirrors gRogueAdvPath.rooms[nodeId].rngSeed
 * in rogue_adventurepaths.c:211 & 1014-1015): independent of traversal order or completed count.
 */
function getStaticNodeSeed(run: RunState, node: { id: string; rngSeed?: number }): string {
  return node.rngSeed !== undefined
    ? `${run.seed}-s${run.stage}-r${node.rngSeed}`
    : `${run.seed}-s${run.stage}-${node.id}`;
}

function applyLabIvGuarantee(mon: RogueMonInstance, hubUpgrades: HubUpgradeId[] | undefined): void {
  if (!hasHubUpgrade(hubUpgrades, 'town_lab_starter_iv')) {
    return;
  }
  const dex = getDexSpeciesById(mon.speciesId);
  // Smart stat-aware 2x31 IV guarantee: compares offensive vs defensive bias (works for 1st-stage starters like Ralts & Abra!)
  let priorityKeys: Array<keyof typeof mon.ivs> = ['spe', 'hp', 'spa', 'atk', 'def', 'spd'];
  if (dex) {
    const { atk, spa, def, spd, spe } = dex.baseStats;
    const maxOff = Math.max(atk, spa);
    const maxDef = Math.max(def, spd);
    const isBulkyWall = maxDef > maxOff * 1.25 && spe <= maxDef * 0.85;
    if (isBulkyWall) {
      priorityKeys = def >= spd ? ['hp', 'def', 'spd', 'spe', 'spa', 'atk'] : ['hp', 'spd', 'def', 'spe', 'spa', 'atk'];
    } else if (spa > atk) {
      priorityKeys = ['spa', 'spe', 'hp', 'spd', 'def', 'atk'];
    } else {
      priorityKeys = ['atk', 'spe', 'hp', 'def', 'spd', 'spa'];
    }
  }
  const targetPrimary = priorityKeys.slice(0, 2);
  for (const k of targetPrimary) {
    if (mon.ivs[k] < 31) mon.ivs[k] = 31;
  }
  if (dex) {
    mon.maxHp = calcMaxHp(dex.baseStats.hp, mon.ivs.hp, mon.evs.hp, mon.level);
    mon.currentHp = mon.maxHp;
  }
}

function getRunAvailableUniqueOffers(run: RunState, nodeId?: string): DynamicUniqueOffer[] {
  const tracked = run.trackedUniqueOffers ?? [];
  if (tracked.length === 0) return [];
  const resolved = new Set(run.resolvedUniqueOfferIds ?? []);
  const lockedId = nodeId ? run.assignedUniqueSignalByNode?.[nodeId] : undefined;
  if (lockedId) {
    if (resolved.has(lockedId)) return [];
    return tracked.filter((o) => o.id === lockedId);
  }
  return tracked.filter((o) => !resolved.has(o.id));
}

function getRunAvailableUniqueSignals(_run: RunState, _nodeId?: string) {
  // Legacy static signal bypass retired (F1): all Unique Lab encounters strictly use paid dynamic trackedUniqueOffers
  return [];
}

function markUniqueNodeAssigned(run: RunState, signalId?: string, nodeId?: string): void {
  if (!signalId || !nodeId) return;
  run.assignedUniqueSignalByNode = run.assignedUniqueSignalByNode ?? {};
  if (run.assignedUniqueSignalByNode[nodeId] !== signalId) {
    run.assignedUniqueSignalByNode[nodeId] = signalId;
    store.saveRun(run);
  }
}

function getRunAvailableSeasonalUniqueOffer(run: RunState): DynamicUniqueOffer | null {
  if (!run.seasonalUniqueOffer || run.seasonalUniqueResolved) return null;
  return run.seasonalUniqueOffer;
}

function markSeasonalUniqueNodeAssigned(run: RunState, nodeId?: string): void {
  if (!nodeId || run.assignedSeasonalUniqueNodeId === nodeId) return;
  run.assignedSeasonalUniqueNodeId = nodeId;
  store.saveRun(run);
}

function markUniqueOfferCaptured(
  run: RunState,
  profile: PlayerProfile,
  uniqueId?: string,
  caughtShiny?: boolean
): void {
  if (!uniqueId) return;
  // Seasonal Christmas Unique resolution (strictly isolated from Prof Lab slots!)
  if (isChristmasUniqueId(uniqueId) || run.seasonalUniqueOffer?.id === uniqueId) {
    run.seasonalUniqueResolved = true;
    const state = syncChristmasEventState(profile);
    const tpl = getChristmasUniqueTemplate(uniqueId);
    if (tpl) {
      const normSet = new Set(state.caughtTemplateIds ?? []);
      normSet.add(tpl.id);
      state.caughtTemplateIds = Array.from(normSet);
      if (caughtShiny || run.seasonalUniqueOffer?.isShiny) {
        const shinySet = new Set(state.caughtShinyTemplateIds ?? []);
        shinySet.add(tpl.id);
        state.caughtShinyTemplateIds = Array.from(shinySet);
      }
    }
    state.milestoneEligible = true;
    state.tracking = false;
    if (isChristmasEventActive()) {
      state.offer = rollSeasonalUniqueOffer({
        catalog: CHRISTMAS_UNIQUE_CATALOG,
        previousTemplateId: tpl?.id ?? state.offer?.exoticTemplateId ?? null,
        hasShinyResearch: hasHubUpgrade(profile.hubUpgrades, 'town_lab_shiny_research'),
        collectedTemplateIds: state.caughtTemplateIds,
        collectedShinyTemplateIds: state.caughtShinyTemplateIds,
      });
    }
    profile.christmasEvent = state;
    return;
  }

  const resolved = run.resolvedUniqueOfferIds ?? [];
  if (!resolved.includes(uniqueId)) {
    run.resolvedUniqueOfferIds = [...resolved, uniqueId];
  }
  const seenLegacy = run.seenUniqueSignalIds ?? [];
  if (!seenLegacy.includes(uniqueId)) {
    run.seenUniqueSignalIds = [...seenLegacy, uniqueId];
  }
  // Also free the captured locked slot in the player's Unique Lab and refill it immediately
  if (Array.isArray(profile.uniqueLabOffers) && profile.uniqueLabOffers.some((o) => o.id === uniqueId)) {
    const remaining = profile.uniqueLabOffers.filter((o) => o.id !== uniqueId);
    const slotCount = getUniqueLabSlotCount(profile.hubUpgrades);
    const { collectedExoticIds, collectedShinyExoticIds } = getEffectiveExoticCollection(profile);
    profile.uniqueLabOffers = rollUniqueLabOffers({
      existingOffers: remaining,
      slotCount,
      unlockedRarities: getUniqueLabUnlockedRarities(profile.hubUpgrades),
      exoticCatalog: UNIQUE_LAB_SIGNALS_CATALOG,
      hasShinyResearch: hasHubUpgrade(profile.hubUpgrades, 'town_lab_shiny_research'),
      collectedExoticIds,
      collectedShinyExoticIds,
    });
  }
}

function buildRunQuestEvalBase(
  profile: PlayerProfile | null | undefined,
  patchMode?: boolean
) {
  const isPatch = Boolean(patchMode);
  return {
    profile: profile ?? undefined,
    isLegendarySpecies: isLegendaryOrMythicalSpecies,
    getSpeciesBst: (id: string, item?: string, ability?: string) =>
      getDexSpeciesById(id) ? getEffectiveSpeciesBst(id, item, ability, isPatch) : 999,
    getSpeciesLineageIds,
    getSpeciesForwardLineageTypes: (id: string) => getSpeciesForwardLineageTypes(id, isPatch),
  };
}

function evaluateHubMiscQuests(
  profile: PlayerProfile,
  event: QuestTriggerEvent = 'MISC_UPDATE',
  extraCtx?: Partial<QuestEvalContext>
): AchievementUnlockNotice[] {
  const completedSet = new Set(profile.completedQuests);
  const dummyRun = {
    id: 'hub',
    profileId: profile.id,
    seed: 'hub',
    status: 'ACTIVE' as const,
    stage: 0,
    badges: 0,
    levelCap: 15,
    difficulty: 'AVERAGE' as const,
    battleFormat: 'SINGLES' as const,
    campaignId: 'standard' as const,
    activeCharms: [],
    activeCurses: [],
    money: 0, // Never leak Hub Gold into in-run money checks!
    party: [],
    bag: createInitialRunBag(),
    nodes: [],
    currentNodeId: null,
    completedNodeIds: [],
    stats: { battlesWon: 0, monsCaught: 0, shinyCaught: 0, legendsCaught: 0, faintedCount: 0 },
    startedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  const notices = evaluateQuestUnlocks(ALL_ACHIEVEMENTS_CATALOG, completedSet, event, dummyRun, {
    ...buildRunQuestEvalBase(profile, profile.patchMode),
    ...extraCtx,
  });
  let added = false;
  for (const n of notices) {
    if (!completedSet.has(n.questId)) {
      completedSet.add(n.questId);
      profile.completedQuests.push(n.questId);
      added = true;
    }
  }
  if (added) {
    syncClaimedAchievementCosmetics(profile);
  }
  return notices;
}

function archiveRandomStarter(
  run: RunState, profile: PlayerProfile, member: RogueMonInstance, priority: 16 | 18,
): boolean {
  if (!run.usedRandomStarter || run.randomStarterArchivedToSafari || !isInitialStarter(run, member)) return false;
  pushToSafariWildPool(profile, member, priority);
  // Only settlement marked species-based legacy runs. Do not infer that a
  // same-species departure in such a run was the actual initial partner.
  if (run.initialStarterUid !== undefined || priority === 18) run.randomStarterArchivedToSafari = true;
  return true;
}

function applyReleaseOnFaint(
  run: RunState,
  party: RunState['party'],
  bag: RunBag,
  skipRelease: boolean,
  profile?: PlayerProfile
): { survivingParty: RunState['party']; releasedMons: FallenMonRecord[] } {
  const isVictoryLap = (run.victoryLapCount ?? 0) > 0;
  const forcedByCurse = Boolean(run.activeCurses?.includes('curse_release_fainted'));
  const shouldRelease = ((run.configLab?.releaseOnFaint ?? true) || forcedByCurse) && !skipRelease && !isVictoryLap;
  if (!shouldRelease) {
    return { survivingParty: party, releasedMons: [] };
  }

  const survivingParty: RunState['party'] = [];
  const releasedMons: FallenMonRecord[] = [];
  for (const mon of party) {
    if (mon.currentHp <= 0) {
      let heldItemReturned: string | undefined;
      if (mon.item) {
        heldItemReturned = returnItemNameToBag(bag, mon.item);
      }
      // Authentic Emerald Rogue: a random partner chosen on embark is NOT safari-illegal,
      // so releasing it on faint releases it into the Hub Safari roaming pool with exact IVs.
      if (profile) archiveRandomStarter(run, profile, mon, 16);
      releasedMons.push({
        speciesId: mon.speciesId,
        name: mon.name,
        level: mon.level,
        stage: run.stage,
        heldItemReturned,
      });
    } else {
      survivingParty.push(mon);
    }
  }

  if (releasedMons.length > 0) {
    run.fallenMons = [...(run.fallenMons ?? []), ...releasedMons];
  }

  return { survivingParty, releasedMons };
}

/**
 * Idempotent run-end settlement for BOTH Victory and mid-run Defeat:
 * awards Hub Money & Building Supplies (mirrors Rogue_PostRunRewardMoney),
 * registers random embark partners to Hub Safari, records leaderboard & best party.
 */
/**
 * Initializes challenge tracking flags to intact (false) at run start without eagerly
 * latching violations — actual enforcement runs strictly on NPC Trainer/Boss battles
 * and Hall of Fame Victory settlement (Plan 2), so players can catch wild shinies/exotics
 * for their Pokédex & Safari Pool and release them before entering any NPC battle.
 */
function stampPartyBst(party?: RogueMonInstance[], patchMode = false): void {
  if (!party) return;
  for (const m of party) {
    m.bst = getEffectiveSpeciesBst(m.speciesId, m.item, m.ability, patchMode);
  }
}

function initRunContractStats(run: RunState): void {
  if (!run.stats) return;
  if (run.stats.rainbowContractBroken === undefined) run.stats.rainbowContractBroken = false;
  if (run.stats.dragonFlightContractBroken === undefined) run.stats.dragonFlightContractBroken = false;
  if (run.stats.mineralContractBroken === undefined) run.stats.mineralContractBroken = false;
  if (run.stats.kantoOriginContractBroken === undefined) run.stats.kantoOriginContractBroken = false;
  stampPartyBst(run.party, Boolean(run.patchMode));
}

/**
 * Server-authoritative NPC-battle & Victory tracker for all 6 Champion Leaderboard Trials:
 * latches maxPartySizeReached (Leon), usedLegendInRun (Red), maxMonBstUsed (Wally),
 * rainbowContractBroken (Cynthia), dragonFlight (Lance), and mineralGuard (Steven)
 * strictly whenever the player engages an NPC Trainer / Rival / Hideout / Boss battle
 * or enters Hall of Fame Victory — never penalizing wild captures released before NPC fights.
 */
function syncRunContractStats(run: RunState, partyOverride?: RogueMonInstance[]): void {
  if (!run.stats) return;
  const party = partyOverride ?? run.party ?? [];
  const isPatch = Boolean(run.patchMode);
  run.stats.maxPartySizeReached = Math.max(run.stats.maxPartySizeReached ?? 0, party.length);
  initRunContractStats(run);

  let maxBst = run.stats.maxMonBstUsed ?? 0;
  const seenTypes = new Set<string>();
  const dupTypes = new Set<string>();

  for (const m of party) {
    if (isLegendaryOrMythicalSpecies(m.speciesId)) {
      run.stats.usedLegendInRun = true;
      const uids = Array.isArray(run.stats.usedLegendUids) ? run.stats.usedLegendUids : [];
      if (m.uid && !uids.includes(m.uid)) {
        run.stats.usedLegendUids = [...uids, m.uid];
      }
    }
    const bst = getEffectiveSpeciesBst(m.speciesId, m.item, m.ability, isPatch);
    m.bst = bst;
    if (bst > maxBst) maxBst = bst;

    // Cynthia full-run zero-overlap check across BOTH primary & secondary types
    for (const t of m.types ?? []) {
      if (!t) continue;
      if (seenTypes.has(t)) dupTypes.add(t);
      else seenTypes.add(t);
    }

    // Forward evolution lineage types (allows Charmander -> Charizard, Piplup -> Empoleon, Trapinch -> Patch Flygon)
    const lineageTypes = new Set<string>([
      ...(m.types ?? []),
      ...getSpeciesForwardLineageTypes(m.speciesId, isPatch),
    ]);

    // Lance: full-run Dragon / Flying lineage
    if (!lineageTypes.has('Dragon') && !lineageTypes.has('Flying')) {
      run.stats.dragonFlightContractBroken = true;
    }

    // Steven: full-run Steel / Rock lineage (no Ground!)
    if (!lineageTypes.has('Steel') && !lineageTypes.has('Rock')) {
      run.stats.mineralContractBroken = true;
    }

    // Red: full-run Gen 1 Kanto non-legendary (#001-#151, allowing baby pre-evos like Pichu/Munchlax)
    if (!canReachKantoOriginSpecies(m.speciesId)) {
      run.stats.kantoOriginContractBroken = true;
    }
  }

  run.stats.maxMonBstUsed = maxBst;
  if (dupTypes.size > 0) {
    run.stats.rainbowContractBroken = true;
    const prevBroken = new Set(run.stats.rainbowBrokenTypes ?? []);
    for (const t of dupTypes) prevBroken.add(t);
    run.stats.rainbowBrokenTypes = Array.from(prevBroken);
  }
}

function awardPostRunHubLevels(
  run: RunState,
  profile: PlayerProfile,
  opts: { badges: number; victoryLapStreak: number; isVictory: boolean }
): HubLevelGainEntry[] {
  const pcMons = profile.safariMons ?? [];
  const monByUid = new Map(pcMons.map((m) => [m.uid, m]));
  const embarkCoreUids = Array.from(
    new Set([run.embarkStarterUid, run.embarkPartnerUid].filter((u): u is string => Boolean(u)))
  ).filter((u) => monByUid.has(u));

  // Fallback for legacy runs missing embarkStarterUid (never matches temporary random starters)
  if (embarkCoreUids.length === 0 && !run.usedRandomStarter && run.initialStarterSpeciesId) {
    const fallbackStarter = resolvePcMonByUidOrSpecies(profile, {
      uid:
        run.initialStarterSpeciesId === profile.preferredStarterSpeciesId
          ? profile.preferredStarterUid
          : undefined,
      speciesId: run.initialStarterSpeciesId,
    });
    if (fallbackStarter && monByUid.has(fallbackStarter.uid)) {
      embarkCoreUids.push(fallbackStarter.uid);
    }
  }

  const summonedUids = Array.from(
    new Set((run.summonedPcUids ?? []).filter((u): u is string => Boolean(u)))
  ).filter((u) => monByUid.has(u));

  const baseGain = calculatePostRunHubLevelGain({
    badges: opts.badges,
    victoryLapStreak: opts.victoryLapStreak,
    isVictory: opts.isVictory,
    difficulty: run.difficulty,
    embarkedPcMonCount: Math.max(1, embarkCoreUids.length),
  });
  if (baseGain <= 0) return [];

  const startLvlForCheck =
    STARTER_MON_LEVEL + (hasHubUpgrade(profile.hubUpgrades, 'town_square_school') ? 1 : 0);
  const gains: HubLevelGainEntry[] = [];
  const awardedUids = new Set<string>();
  const applyLevelGain = (monUid: string, delta: number, source: 'embark' | 'daycare') => {
    if (awardedUids.has(monUid) || delta <= 0) return;
    const mon = monByUid.get(monUid);
    if (!mon) return;
    awardedUids.add(monUid);
    const fromLevel = Math.max(STARTER_MON_LEVEL, Math.min(100, Math.floor(mon.hubLevel ?? STARTER_MON_LEVEL)));
    const toLevel = Math.min(100, fromLevel + delta);
    if (toLevel <= fromLevel) return;
    mon.hubLevel = toLevel;
    const isHubPatch = Boolean(profile.patchMode);
    const moveIds =
      mon.customMoveIds && mon.customMoveIds.length > 0
        ? mon.customMoveIds
        : createRogueMon({ speciesId: mon.speciesId, level: startLvlForCheck, patchMode: isHubPatch }).moves.map((m) => m.id);
    const checkMon = createRogueMon({
      speciesId: mon.speciesId,
      level: toLevel,
      nature: mon.nature,
      customMoves: moveIds,
      patchMode: isHubPatch,
    });
    checkMon.ivs = { ...mon.ivs };
    checkMon.item = mon.item ?? '';
    const canEvolveNow = getHubEvolutionOptions(mon.speciesId, toLevel, {
      mon: checkMon,
      uniqueMeta: mon.uniqueMeta,
      evoItemBag: profile.hubBag?.evoItems,
      patchMode: isHubPatch,
    }).some((o) => o.eligible);
    gains.push({
      monUid: mon.uid,
      speciesId: mon.speciesId,
      nameZh: getSpeciesZh(mon.speciesId, mon.name),
      fromLevel,
      toLevel,
      source,
      ...(canEvolveNow ? { canEvolveNow: true } : {}),
    });
  };

  for (const uid of embarkCoreUids) {
    applyLevelGain(uid, baseGain, 'embark');
  }
  for (const uid of summonedUids) {
    applyLevelGain(uid, baseGain, 'embark');
  }
  const daycareSlotCap = getDaycareExpSlotCount(profile.hubUpgrades);
  const shareRatio = getDaycareExpShareRatio(profile.hubUpgrades);
  if (daycareSlotCap > 0 && shareRatio > 0 && profile.daycareSlotUids?.length) {
    const daycareGain = Math.max(1, Math.round(baseGain * shareRatio));
    for (const uid of profile.daycareSlotUids.slice(0, daycareSlotCap)) {
      applyLevelGain(uid, daycareGain, 'daycare');
    }
  }
  return gains;
}

function settleRunOutcome(
  run: RunState,
  profile: PlayerProfile,
  isVictory: boolean
): { score: number; hubMoneyAwarded: number; buildingSuppliesAwarded: number } {
  const rawStats = (run.stats ?? {}) as Partial<RunState['stats']>;
  run.stats = {
    ...rawStats,
    battlesWon: rawStats.battlesWon ?? 0,
    monsCaught: rawStats.monsCaught ?? 0,
    faintedCount: rawStats.faintedCount ?? 0,
    shinyCaught: rawStats.shinyCaught ?? 0,
    legendsCaught: rawStats.legendsCaught ?? 0,
    roomsCleared: rawStats.roomsCleared ?? 0,
  };
  run.activeCharms = Array.isArray(run.activeCharms) ? run.activeCharms : [];
  run.activeCurses = Array.isArray(run.activeCurses) ? run.activeCurses : [];
  run.party = Array.isArray(run.party) ? run.party : [];
  run.completedNodeIds = Array.isArray(run.completedNodeIds) ? run.completedNodeIds : [];
  run.status = isVictory ? 'VICTORY' : 'DEFEAT';
  if (isVictory) {
    syncRunContractStats(run);
    if (run.stats) {
      run.stats.finalPartyLegendCount = (run.party ?? []).filter((m) =>
        isLegendaryOrMythicalSpecies(m.speciesId)
      ).length;
    }
  } else if (run.stats) {
    run.stats.finalPartyLegendCount = 0;
  }

  if (run.usedRandomStarter && !run.randomStarterArchivedToSafari) {
    const starter = run.party.find(m => isInitialStarter(run, m));
    if (starter) archiveRandomStarter(run, profile, starter, 18);
  }

  const scoreBreakdown = calculateRunScoreBreakdown(run);
  const score = scoreBreakdown.finalScore;

  if (!run.settlement) {
    const settlement = calculatePostRunHubRewards(run, isVictory, score, scoreBreakdown);

    // Out-of-run Berry Field maturation: 1 mature round per cleared gym/stage (anti-quit-farming), stacked up to 5 rounds
    const berryYieldPerRound = getBerryYieldPerRound(profile.townDistricts, profile.hubUpgrades);
    const earnedRounds = isVictory ? Math.max(run.badges, 5) : Math.max(0, run.badges);
    if (berryYieldPerRound > 0 && earnedRounds > 0) {
      const prevRounds = Math.max(0, Math.min(BERRY_MAX_PENDING_ROUNDS, profile.pendingBerryRounds ?? 0));
      const nextRounds = Math.min(BERRY_MAX_PENDING_ROUNDS, prevRounds + earnedRounds);
      const addedRounds = nextRounds - prevRounds;
      const maxPending = BERRY_MAX_PENDING_ROUNDS * berryYieldPerRound;
      const addedBerries = Math.min(
        maxPending - (profile.pendingBerryHarvest ?? 0),
        addedRounds * berryYieldPerRound
      );
      profile.pendingBerryRounds = nextRounds;
      profile.pendingBerryHarvest = Math.min(
        maxPending,
        (profile.pendingBerryHarvest ?? 0) + Math.max(0, addedBerries)
      );
      if (addedRounds > 0) {
        settlement.berryRoundsMatured = addedRounds;
        settlement.berriesMatured = Math.max(0, addedBerries);
      }
    }

    // Safari Expand (+2) + Lance card passive (+1) free Safari Balls per settled run with >= 1 badge or Victory
    const runCard = getCharacterCardById(run.equippedCardId || profile.equippedCardId || 'brendan');
    const bonusSafariBalls =
      (isVictory || run.badges >= 1
        ? (hasHubUpgrade(profile.hubUpgrades, 'hub_safari_expand') ? 2 : 0) +
          (runCard.postRunBonusSafariBalls ?? 0)
        : 0);
    if (bonusSafariBalls > 0) {
      profile.safariBag = {
        safari: (profile.safariBag?.safari ?? 0) + bonusSafariBalls,
        great: profile.safariBag?.great ?? 0,
        ultra: profile.safariBag?.ultra ?? 0,
        master: profile.safariBag?.master ?? 0,
        razz: profile.safariBag?.razz ?? 0,
      };
      profile.safariBalls = profile.safariBag.safari;
      settlement.safariBallsAwarded = bonusSafariBalls;
    }

    // Daycare Growth Sync bonus: +1 free IV training charge per run clearing >= 3 gyms or Victory
    if (hasHubUpgrade(profile.hubUpgrades, 'town_daycare_exp') && (isVictory || run.badges >= 3)) {
      profile.daycareGrowthCharges = Math.min(5, (profile.daycareGrowthCharges ?? 0) + 1);
      settlement.daycareGrowthAwarded = true;
    }

    // Authentic GBA Hub Partner Leveling + Daycare EXP Share (1..3 slots, 25%/50%/100%)
    if (isVictory || run.badges >= 1) {
      const gains = awardPostRunHubLevels(run, profile, {
        badges: run.badges,
        victoryLapStreak: run.victoryLap?.streak ?? 0,
        isVictory,
      });
      if (gains.length > 0) {
        settlement.hubLevelsGained = gains;
      }
    }

    // Refresh Top-Down Safari Overworld roamers with newly caught pool entries on run settlement
    refreshSafariOverworldRoamers(profile, profile.safariOverworld?.area ?? 'grass', false);

    const isSeasonalRun = Boolean(run.seasonalEventId);

    // Tick Dynamic Unique Lab rotation countdowns after legitimate main runs (>= 1 badge or Victory)
    const uniqueSlots = getUniqueLabSlotCount(profile.hubUpgrades);
    if (!isSeasonalRun && uniqueSlots > 0 && (isVictory || run.badges >= 1)) {
      const { collectedExoticIds, collectedShinyExoticIds } = getEffectiveExoticCollection(profile);
      profile.uniqueLabOffers = tickUniqueLabOffersAfterRun({
        existingOffers: profile.uniqueLabOffers,
        slotCount: uniqueSlots,
        unlockedRarities: getUniqueLabUnlockedRarities(profile.hubUpgrades),
        exoticCatalog: UNIQUE_LAB_SIGNALS_CATALOG,
        hasShinyResearch: hasHubUpgrade(profile.hubUpgrades, 'town_lab_shiny_research'),
        collectedExoticIds,
        collectedShinyExoticIds,
      });
    }

    // Seasonal Christmas Event: unlock milestone on >= 3 stages/badges (or Winter Expedition clear) & rotate offer
    if (isChristmasEventActive()) {
      const xmas = syncChristmasEventState(profile);
      if (isVictory || run.badges >= CHRISTMAS_EVENT_MILESTONE_STAGES || run.stage >= CHRISTMAS_EVENT_MILESTONE_STAGES) {
        xmas.milestoneEligible = true;
      }
      if ((isVictory || run.badges >= 1) && !xmas.tracking && !run.seasonalUniqueResolved) {
        xmas.offer = rollSeasonalUniqueOffer({
          catalog: CHRISTMAS_UNIQUE_CATALOG,
          previousTemplateId: xmas.offer?.exoticTemplateId ?? null,
          hasShinyResearch: hasHubUpgrade(profile.hubUpgrades, 'town_lab_shiny_research'),
          collectedTemplateIds: xmas.caughtTemplateIds,
          collectedShinyTemplateIds: xmas.caughtShinyTemplateIds,
        });
      }
      profile.christmasEvent = xmas;
    }

    run.settlement = settlement;
    profile.money += settlement.hubMoneyAwarded;
    profile.buildingSupplies += settlement.buildingSuppliesAwarded;

    // Authentic GBA Town Square Ball Guy refreshes after legitimate settled runs (>=1 badge or Victory, prevents 0-progress suicide-farming)
    if (isVictory || run.badges >= 1) {
      profile.ballGuyAvailable = true;
    }

    if (isVictory && !isSeasonalRun) {
      profile.hallOfFameCount += 1;
      profile.maxBadgesReached = Math.max(profile.maxBadgesReached ?? 0, run.badges, 14);
      const normDiff = normalizeVictoryLapDifficulty(run.difficulty);
      profile.clearedDifficulties = Array.from(new Set([...(profile.clearedDifficulties ?? []), normDiff]));
      if (run.campaignId) {
        profile.clearedCampaignIds = Array.from(new Set([...(profile.clearedCampaignIds ?? []), run.campaignId]));
      }
      if (run.battleFormat === 'SINGLES' || run.battleFormat === 'DOUBLES') {
        profile.clearedFormats = Array.from(new Set([...(profile.clearedFormats ?? []), run.battleFormat]));
      }
      const clearedGen = resolveGenerationByVariantKey(run.pokedexVariant);
      if (clearedGen.id !== 'modern') {
        profile.clearedGenerations = Array.from(
          new Set([...(profile.clearedGenerations ?? []), clearedGen.id])
        );
      }
      if (run.party.length > 0) {
        const mastered = new Set(profile.masteredSpeciesIds ?? []);
        // Authentic Emerald Rogue (rogue_quest.c:PartyContainsBaseSpecies + default_masteries.json):
        // Credit full evolutionary family for Pokedex mastery crowns;
        // Mastery shop items (Mega Stones / Z-Crystals / Legend Items / Gmax) unlock when claiming the Mastery achievement!
        for (const m of run.party) {
          mastered.add(m.speciesId);
          if (m.speciesId.toLowerCase().replace(/[^a-z0-9]/g, '') !== 'floetteeternal') {
            for (const lid of getSpeciesLineageIds(m.speciesId)) {
              mastered.add(lid);
            }
          }
          let cur = getDexSpeciesById(m.speciesId);
          let guard = 0;
          while (cur?.prevo && guard++ < 4) {
            const pre = getDexSpeciesById(cur.prevo);
            if (!pre) break;
            mastered.add(pre.id);
            cur = pre;
          }
        }
        profile.masteredSpeciesIds = Array.from(mastered);
      }
    }

    if (run.party.length > 0) {
      profile.bestPartySpeciesIds = run.party.map((m) => m.speciesId).slice(0, 6);
    }

    const isRanked = !isSeasonalRun && isRankedDifficulty(run.difficulty);

    if (isRanked && isVictory && (run.victoryLapCount ?? 0) === 0 && !run.hallOfFameChampionId && run.party.length > 0) {
      const hofChamp = store.recordHallOfFameChampion(
        buildHallOfFameChampionInput(run, profile, score, settlement.settledAt)
      );
      run.hallOfFameChampionId = hofChamp.id;
    }

    // Only submit ranked difficulties (AVERAGE / BRUTAL) once per run; EASY is casual-only (no global board)
    if (isRanked && (run.victoryLapCount ?? 0) === 0) {
      const appearance = getRunAppearanceSnapshot(run, profile);
      store.addLeaderboardEntry({
        profileId: profile.id,
        ...appearance,
        campaignId: run.campaignId || 'standard',
        difficulty: normalizeRankedDifficulty(run.difficulty),
        battleFormat: run.battleFormat,
        seed: run.seed,
        victory: isVictory,
        badges: run.badges,
        battlesWon: run.stats.battlesWon,
        monsCaught: run.stats.monsCaught,
        score,
        partySpeciesIds: run.party.map((m) => m.speciesId).slice(0, 6),
        partyShinyFlags: run.party.map((m) => Boolean(m.shiny)).slice(0, 6),
        finishedAt: settlement.settledAt,
      });
    }
  }

  return {
    score: run.settlement.score,
    hubMoneyAwarded: run.settlement.hubMoneyAwarded,
    buildingSuppliesAwarded: run.settlement.buildingSuppliesAwarded,
  };
}

protectedPost<{ Body: StartRunRequest }>('/api/runs/start', (req, reply) => {
  const {
    profileId,
    starterSpeciesId,
    starterUid,
    daycarePartnerSpeciesId,
    daycarePartnerUid,
    isTemporaryRandomStarter,
    randomStarterShiny,
    unchosenRandomStarterIds,
    difficulty,
    battleFormat,
    pokedexVariant,
    configLab,
    campaignId,
    activeCharms,
    activeCurses,
    enabledGimmicks,
    enemyGimmicksEnabled,
    patchMode,
    seed,
    seasonalEventId,
  } = req.body;
  const profile = store.get(profileId);
  if (!profile) return reply.code(404).send({ error: 'Profile not found' });
  const isChristmasRun = seasonalEventId === CHRISTMAS_EVENT_ID;
  if (isChristmasRun && !isChristmasEventActive()) {
    return reply.code(400).send({ error: '圣诞活动已结束' });
  }
  const resolvedPatchMode = isChristmasRun
    ? false
    : patchMode !== undefined
      ? Boolean(patchMode)
      : Boolean(profile.patchMode);

  const ownedSpeciesSet = getPcOwnedSpeciesSet(profile);
  if (!isTemporaryRandomStarter && ownedSpeciesSet.size === 0) {
    return reply.code(400).send({ error: '请先领养首位初始搭档后再出发冒险' });
  }

  const card = getCharacterCardById(profile.equippedCardId);
  const hardDiffUnlocked = isHardDifficultyUnlocked(profile.hubUpgrades);
  const doublesUnlocked = isDoublesUnlocked(profile.hubUpgrades);
  const campaignsUnlocked = isCampaignsUnlocked(profile.hubUpgrades);
  const labDexRulesUnlocked = isLabDexRulesUnlocked(profile.hubUpgrades);

  const requestedDifficulty = normalizeVictoryLapDifficulty(difficulty);
  const sanitizedDifficulty: DifficultyPreset = isChristmasRun
    ? 'EASY'
    : requestedDifficulty === 'BRUTAL' && !hardDiffUnlocked
      ? 'AVERAGE'
      : requestedDifficulty;
  const sanitizedBattleFormat = isChristmasRun
    ? 'SINGLES'
    : battleFormat === 'DOUBLES' && !doublesUnlocked
      ? 'SINGLES'
      : battleFormat || 'SINGLES';
  const campaign = isChristmasRun
    ? getCampaignById('standard')
    : getCampaignById(campaignsUnlocked ? campaignId : 'standard');
  // Decision #3: Pre-HoF always uses Option A default (modern 365-species pool); first HoF clear unlocks Gen 1~9!
  const generationsUnlocked = isGenerationsUnlocked(profile);
  const selectedGen =
    !isChristmasRun && generationsUnlocked
      ? resolveGenerationByVariantKey(pokedexVariant)
      : resolveGenerationByVariantKey('POKEDEX_VARIANT_ROGUE_MODERN');
  const variant = getPokedexVariantByKey(selectedGen.pokedexVariantKey);
  const customSeedText = !isChristmasRun && hardDiffUnlocked ? seed?.trim() ?? '' : '';
  const usedCustomSeed = Boolean(customSeedText);
  const runSeed = isChristmasRun
    ? `XMAS-${randomBytesHex(3).toUpperCase()}`
    : customSeedText || `ROGUE-${randomBytesHex(3).toUpperCase()}`;
  const evilTeam = pickEvilTeamForSeed(runSeed, selectedGen.regionKey);
  const townStartLevelBonus = hasHubUpgrade(profile.hubUpgrades, 'town_square_school') ? 1 : 0;
  const startLevel = isChristmasRun
    ? CHRISTMAS_EVENT_STARTER_LEVEL
    : (campaign.starterLevelOverride ?? STARTER_MON_LEVEL) + townStartLevelBonus;

  // Authentic GBA Challenge Frontier unlock gate + Plan A individual gimmick pedestals:
  // Each built pedestal unlocks that gimmick for the player only; enemies only use gimmicks when enemyGimmicksEnabled is toggled on.
  const frontierUnlocked = isTownDistrictUnlocked(
    profile.townDistricts,
    profile.hubUpgrades,
    'challenge_frontier'
  );
  const unlockedGimmicksSet = new Set<BattleGimmickId>(getUnlockedGimmicks(profile.hubUpgrades));
  const sanitizedGimmicks: BattleGimmickId[] =
    !isChristmasRun && frontierUnlocked
      ? Array.from(
          new Set(
            (Array.isArray(enabledGimmicks) ? enabledGimmicks : []).filter((g): g is BattleGimmickId =>
              unlockedGimmicksSet.has(g as BattleGimmickId)
            )
          )
        )
      : [];
  const sanitizedEnemyGimmicks = !isChristmasRun && sanitizedGimmicks.length > 0 && Boolean(enemyGimmicksEnabled);
  const resolvedHealingFlask = isHealingFlaskUnlocked(profile.hubUpgrades);
  // Decision #3: No out-of-run Hub Charms/Curses; runs always start clean (only campaign forcedCurses apply, preserving intentional stacks like 2x curse_party_limit)
  const mergedCurses = isChristmasRun ? [] : [...campaign.forcedCurses];
  const clampedCharms: string[] = [];
  const maxParty = getMaxPartySize(mergedCurses);
  const bagWipe = !isChristmasRun && labDexRulesUnlocked ? Boolean(configLab?.bagWipe) : false;

  let resolvedStarterId: string;
  let verifiedRandomStarterShiny = false;
  let verifiedRandomStarterAbility: string | undefined;
  if (isTemporaryRandomStarter) {
    const dexCheck = getDexSpeciesById(starterSpeciesId);
    if (!dexCheck) return reply.code(400).send({ error: '无效的随机搭档物种' });
    if (isLegendaryOrMythicalSpecies(dexCheck.id) || dexCheck.prevo) {
      return reply.code(400).send({ error: '随机搭档仅限未进化的常规宝可梦' });
    }
    const pendingOffer = profile.pendingStarterOffer;
    if (!pendingOffer || pendingOffer.starters.length === 0) {
      return reply.code(400).send({ error: '请先通过随机搭档三球抽取后再出发' });
    }
    const matched = pendingOffer.starters.find((s) => s.speciesId === dexCheck.id);
    if (!matched) {
      return reply.code(400).send({ error: '请从当前随机抽取的 3 只搭档中选择' });
    }
    verifiedRandomStarterShiny = Boolean(matched.shiny);
    verifiedRandomStarterAbility = matched.ability;
    profile.pendingStarterOffer = null;
    resolvedStarterId = dexCheck.id;
  } else {
    resolvedStarterId =
      starterSpeciesId && ownedSpeciesSet.has(starterSpeciesId)
        ? starterSpeciesId
        : profile.preferredStarterSpeciesId && ownedSpeciesSet.has(profile.preferredStarterSpeciesId)
          ? profile.preferredStarterSpeciesId
          : profile.safariSpeciesIds[0];
    if (!resolvedStarterId) {
      return reply.code(400).send({ error: '请先领养首位初始搭档后再出发冒险' });
    }
  }
  void randomStarterShiny;

  const savedSafariStarter = isTemporaryRandomStarter
    ? undefined
    : resolvePcMonByUidOrSpecies(profile, {
        uid: starterUid ?? (resolvedStarterId === profile.preferredStarterSpeciesId ? profile.preferredStarterUid : undefined),
        speciesId: resolvedStarterId,
      });
  if (!isTemporaryRandomStarter && !matchesPcSelection(profile, starterUid, savedSafariStarter, starterSpeciesId)) {
    return reply.code(409).send({ error: memberChanged });
  }
  const starterShiny = isTemporaryRandomStarter
    ? verifiedRandomStarterShiny
    : Boolean(savedSafariStarter?.shiny);
  const resolveEmbarkAbility = (
    speciesId: string,
    savedAbility: string | undefined,
    exoticAbility: string | undefined
  ): string | undefined => {
    if (exoticAbility) return exoticAbility;
    if (!savedAbility) return undefined;
    const eff = getEffectiveSpeciesAbilities(speciesId, resolvedPatchMode);
    const validVals = Object.values(eff).filter((a): a is string => Boolean(a));
    if (validVals.includes(savedAbility)) return savedAbility;
    // Map standard slot -> patch mode slot (or vice versa) so existing PC partners adapt cleanly when toggling Patch Mode
    const other = getEffectiveSpeciesAbilities(speciesId, !resolvedPatchMode);
    for (const slot of ['0', '1', 'H'] as const) {
      if (other[slot] && other[slot] === savedAbility && eff[slot]) {
        return eff[slot];
      }
    }
    return eff['0'] ?? validVals[0] ?? savedAbility;
  };

  const starter = createRogueMon({
    speciesId: resolvedStarterId,
    level: startLevel,
    shiny: starterShiny,
    ability: isTemporaryRandomStarter
      ? resolveEmbarkAbility(resolvedStarterId, verifiedRandomStarterAbility, undefined)
      : undefined,
    rng: createEncounterRng(`${runSeed}-starter-${resolvedStarterId}`),
    patchMode: resolvedPatchMode,
  });
  if (savedSafariStarter) {
    starter.ivs = { ...savedSafariStarter.ivs };
    starter.nature = savedSafariStarter.nature;
    starter.ability =
      resolveEmbarkAbility(
        starter.speciesId,
        savedSafariStarter.ability,
        savedSafariStarter.uniqueMeta?.exoticAbility
      ) || starter.ability;
    starter.pokeball = savedSafariStarter.pokeball;
    if (savedSafariStarter.uniqueMeta) {
      starter.uniqueMeta = sanitizeUniqueMeta(savedSafariStarter.uniqueMeta);
    }
    if (!bagWipe && savedSafariStarter.item) {
      starter.item = savedSafariStarter.item;
    }
    if (savedSafariStarter.customMoveIds && savedSafariStarter.customMoveIds.length > 0) {
      const customSlots = savedSafariStarter.customMoveIds
        .map((id) => makeMoveSlot(id, resolvedPatchMode))
        .filter((s): s is NonNullable<typeof s> => Boolean(s));
      if (customSlots.length > 0) starter.moves = customSlots.slice(0, 4);
    }
    if (savedSafariStarter.teraType && starter.speciesId !== 'terapagos' && !starter.speciesId.startsWith('ogerpon')) {
      starter.teraType = savedSafariStarter.teraType;
    }
    if (savedSafariStarter.gigantamax && GMAX_CAPABLE_SPECIES.has(starter.speciesId)) {
      starter.gigantamax = true;
    }
    applySavedMovePpUps(starter.moves, savedSafariStarter.movePpUps, resolvedPatchMode);
  }
  syncHeldItemFormOnMon(starter);
  if (
    profile.unlockedGmaxSpeciesIds?.includes(starter.speciesId) &&
    GMAX_CAPABLE_SPECIES.has(starter.speciesId)
  ) {
    starter.gigantamax = true;
  }
  if (!savedSafariStarter) {
    applyLabIvGuarantee(starter, profile.hubUpgrades);
  }
  const starterBaseStats = getEffectiveSpeciesBaseStats(starter.speciesId, resolvedPatchMode);
  if (starterBaseStats) {
    starter.maxHp = calcMaxHp(starterBaseStats.hp, starter.ivs.hp, starter.evs.hp, starter.level);
    starter.currentHp = starter.maxHp;
  }

  const [candA, candB] = pickLabAdoptionPair(runSeed, variant.key);
  const defaultFallbackId =
    candA.id !== resolvedStarterId ? candA.id : candB.id !== resolvedStarterId ? candB.id : 'torchic';
  const starterTypeSet = new Set<string>(starter.types ?? []);
  const matchesCardContract = (spId: string): boolean => {
    const contract = card.leaderboardContract;
    if (!contract || contract === 'small_squad') return true;
    const sp = getDexSpeciesById(spId);
    if (!sp || isLegendaryOrMythicalSpecies(sp.id)) return false;
    const effTypes = getEffectiveSpeciesTypes(sp.id, resolvedPatchMode);
    if (contract === 'low_bst') return getEffectiveSpeciesBst(sp.id, undefined, undefined, resolvedPatchMode) <= 450;
    if (contract === 'rainbow_pure') {
      return effTypes.every((t) => !starterTypeSet.has(t));
    }
    if (contract === 'dragon_flight') {
      const lt = new Set([...effTypes, ...getSpeciesForwardLineageTypes(sp.id, resolvedPatchMode)]);
      return lt.has('Dragon') || lt.has('Flying');
    }
    if (contract === 'mineral_guard') {
      const lt = new Set([...effTypes, ...getSpeciesForwardLineageTypes(sp.id, resolvedPatchMode)]);
      return lt.has('Steel') || lt.has('Rock');
    }
    if (contract === 'kanto_origin') {
      return canReachKantoOriginSpecies(sp.id);
    }
    return true;
  };
  let fallbackPartnerId = defaultFallbackId;
  if (sanitizedBattleFormat === 'DOUBLES' && card.leaderboardContract && !matchesCardContract(fallbackPartnerId)) {
    const contractFallbackPool = [
      candA.id,
      candB.id,
      'dratini',
      'pidgey',
      'charmander',
      'gible',
      'beldum',
      'aron',
      'geodude',
      'piplup',
      'bulbasaur',
      'squirtle',
      'pikachu',
      'eevee',
      'growlithe',
      'poliwag',
      'abra',
      'gastly',
      'horsea',
      'ralts',
      'torchic',
      'mudkip',
    ].filter((id) => id !== resolvedStarterId && matchesCardContract(id));
    if (contractFallbackPool.length > 0) {
      const rngPick = createEncounterRng(`${runSeed}-contract-partner`);
      fallbackPartnerId = contractFallbackPool[Math.floor(rngPick() * contractFallbackPool.length)];
    }
  }
  // Authentic GBA Emerald Rogue: Singles ALWAYS embarks with 1 starter; only Doubles (2v2) allows a 2nd embark partner
  const allowExplicitPartner = !isTemporaryRandomStarter && sanitizedBattleFormat === 'DOUBLES';
  const resolvedPartnerUid =
    daycarePartnerUid ??
    (daycarePartnerSpeciesId === profile.preferredDaycarePartnerId ? profile.preferredDaycarePartnerUid : undefined);
  const explicitPartnerRecord = allowExplicitPartner
    ? resolvePcMonByUidOrSpecies(profile, {
        uid: resolvedPartnerUid,
        speciesId: daycarePartnerSpeciesId,
        excludeUid: savedSafariStarter?.uid,
      })
    : undefined;
  const explicitPartnerId =
    allowExplicitPartner &&
    daycarePartnerSpeciesId &&
    ownedSpeciesSet.has(daycarePartnerSpeciesId) &&
    (explicitPartnerRecord
      ? explicitPartnerRecord.uid !== savedSafariStarter?.uid
      : daycarePartnerSpeciesId !== resolvedStarterId)
      ? explicitPartnerRecord?.speciesId ?? daycarePartnerSpeciesId
      : undefined;

  if (allowExplicitPartner && daycarePartnerSpeciesId &&
      !matchesPcSelection(profile, daycarePartnerUid, explicitPartnerRecord, daycarePartnerSpeciesId)) {
    return reply.code(409).send({ error: memberChanged });
  }
  const partyList = [starter];
  let savedPartnerRecord: NonNullable<PlayerProfile['safariMons']>[number] | undefined;
  if (explicitPartnerId) {
    const savedPartner =
      explicitPartnerRecord ??
      resolvePcMonByUidOrSpecies(profile, {
        speciesId: explicitPartnerId,
        excludeUid: savedSafariStarter?.uid,
      });
    savedPartnerRecord = savedPartner;
    const partnerMon = createRogueMon({
      speciesId: explicitPartnerId,
      level: startLevel,
      shiny: Boolean(savedPartner?.shiny),
      rng: createEncounterRng(`${runSeed}-partner-${explicitPartnerId}`),
      patchMode: resolvedPatchMode,
    });
    if (savedPartner) {
      partnerMon.ivs = { ...savedPartner.ivs };
      partnerMon.nature = savedPartner.nature;
      partnerMon.ability =
        resolveEmbarkAbility(
          partnerMon.speciesId,
          savedPartner.ability,
          savedPartner.uniqueMeta?.exoticAbility
        ) || partnerMon.ability;
      partnerMon.pokeball = savedPartner.pokeball;
      if (savedPartner.uniqueMeta) {
        partnerMon.uniqueMeta = sanitizeUniqueMeta(savedPartner.uniqueMeta);
      }
      if (!bagWipe && savedPartner.item) {
        partnerMon.item = savedPartner.item;
      }
      if (savedPartner.customMoveIds && savedPartner.customMoveIds.length > 0) {
        const customSlots = savedPartner.customMoveIds
          .map((id) => makeMoveSlot(id, resolvedPatchMode))
          .filter((s): s is NonNullable<typeof s> => Boolean(s));
        if (customSlots.length > 0) partnerMon.moves = customSlots.slice(0, 4);
      }
      if (savedPartner.teraType && partnerMon.speciesId !== 'terapagos' && !partnerMon.speciesId.startsWith('ogerpon')) {
        partnerMon.teraType = savedPartner.teraType;
      }
      if (savedPartner.gigantamax && GMAX_CAPABLE_SPECIES.has(partnerMon.speciesId)) {
        partnerMon.gigantamax = true;
      }
      applySavedMovePpUps(partnerMon.moves, savedPartner.movePpUps, resolvedPatchMode);
    }
    syncHeldItemFormOnMon(partnerMon);
    if (
      profile.unlockedGmaxSpeciesIds?.includes(partnerMon.speciesId) &&
      GMAX_CAPABLE_SPECIES.has(partnerMon.speciesId)
    ) {
      partnerMon.gigantamax = true;
    }
    if (!savedPartner) {
      applyLabIvGuarantee(partnerMon, profile.hubUpgrades);
    }
    const pBaseStats = getEffectiveSpeciesBaseStats(partnerMon.speciesId, resolvedPatchMode);
    if (pBaseStats) {
      partnerMon.maxHp = calcMaxHp(pBaseStats.hp, partnerMon.ivs.hp, partnerMon.evs.hp, partnerMon.level);
      partnerMon.currentHp = partnerMon.maxHp;
    }
    partyList.push(partnerMon);
  } else if (sanitizedBattleFormat === 'DOUBLES') {
    const fallbackMon = createRogueMon({
      speciesId: fallbackPartnerId,
      level: startLevel,
      shiny: false,
      rng: createEncounterRng(`${runSeed}-partner-fallback-${fallbackPartnerId}`),
      patchMode: resolvedPatchMode,
    });
    applyLabIvGuarantee(fallbackMon, profile.hubUpgrades);
    const fBaseStats = getEffectiveSpeciesBaseStats(fallbackMon.speciesId, resolvedPatchMode);
    if (fBaseStats) {
      fallbackMon.maxHp = calcMaxHp(fBaseStats.hp, fallbackMon.ivs.hp, fallbackMon.evs.hp, fallbackMon.level);
      fallbackMon.currentHp = fallbackMon.maxHp;
    }
    partyList.push(fallbackMon);
  }
  const party = partyList.slice(0, maxParty);
  if (!distinctMembers(party) || !party.includes(starter)) return reply.code(409).send({ error: memberChanged });

  // Decision #2: Authentic GBA Hub Bag Snapshot Carry-In (profile.hubBag is NEVER consumed or mutated!)
  const bag = createRunBagFromHubSnapshot(profile.hubBag, bagWipe);
  if (!bagWipe && card.startBonusGreatBalls) {
    bag.balls['great-ball'] = (bag.balls['great-ball'] ?? 0) + card.startBonusGreatBalls;
  }
  // Steven Option A passive: random practical held item in starting bag
  if (!bagWipe && card.startRandomHeldItem) {
    const pickedHeld = STEVEN_STARTER_HELD_POOL[hashSeed(`${runSeed}-steven-held`) % STEVEN_STARTER_HELD_POOL.length];
    bag.heldItems = bag.heldItems ?? {};
    bag.heldItems[pickedHeld] = (bag.heldItems[pickedHeld] ?? 0) + 1;
  }
  // Red Option A passive: start with X-Attack x1 + X-SpAtk x1
  if (!bagWipe && card.startBattleBoosters) {
    for (const [boosterKey, qty] of Object.entries(card.startBattleBoosters)) {
      if (!qty || qty <= 0) continue;
      const k = boosterKey as keyof typeof bag.heals;
      bag.heals[k] = (bag.heals[k] ?? 0) + qty;
    }
  }
  // Marnie Option A passive: start with Ultra Ball x2 + Full Restore x1
  if (!bagWipe && card.startBonusUltraBalls) {
    bag.balls['ultra-ball'] = (bag.balls['ultra-ball'] ?? 0) + card.startBonusUltraBalls;
  }
  if (!bagWipe && card.startBonusFullRestores) {
    bag.heals['full-restore'] = (bag.heals['full-restore'] ?? 0) + card.startBonusFullRestores;
  }
  // Dawn Option A passive: start with Sitrus Berry x1 + Lum Berry x1
  if (!bagWipe && card.startHeldItems) {
    bag.heldItems = bag.heldItems ?? {};
    for (const [heldKey, qty] of Object.entries(card.startHeldItems)) {
      if (!qty || qty <= 0) continue;
      bag.heldItems[heldKey] = (bag.heldItems[heldKey] ?? 0) + qty;
    }
  }
  if (campaign.maxPokeballsOverride !== undefined) {
    for (const key of Object.keys(bag.balls) as PokeballId[]) {
      bag.balls[key] = 0;
    }
    bag.balls['poke-ball'] = campaign.maxPokeballsOverride;
  }

  if (isChristmasRun) {
    bag.balls['poke-ball'] = Math.max(8, bag.balls['poke-ball'] ?? 0);
    bag.balls['great-ball'] = Math.max(4, bag.balls['great-ball'] ?? 0);
    bag.heals['super-potion'] = Math.max(3, bag.heals['super-potion'] ?? 0);
  }

  // Reusable Hub Bank Coin Cases convert into starting run cash every run (without consuming Hub Coin Cases!)
  const bankBonus =
    bagWipe || isChristmasRun
      ? 0
      : getHubStartMoneyBonus(profile.townDistricts, profile.hubUpgrades, profile.hubBag?.coinCases);
  const runTrPool = rollRunTrPool(runSeed);
  const maxFlask = getMaxFlaskCharges(profile.hubUpgrades);
  const initialHoneyBait: string | undefined = undefined;
  const schedule = createRunSchedule(runSeed);
  const rainbowMode = isChristmasRun ? false : Boolean(configLab?.rainbowMode);
  const christmasRunOffer = isChristmasRun
    ? (() => {
        const synced = syncChristmasEventState(profile);
        store.saveProfile(profile);
        return synced.offer ? { ...synced.offer } : null;
      })()
    : isChristmasEventActive() && profile.christmasEvent?.tracking && profile.christmasEvent.offer
      ? { ...profile.christmasEvent.offer }
      : null;
  const trainerPlan = createRunTrainerPlan({
    seed: runSeed,
    pokedexVariant: variant.key,
    starterSpeciesId: resolvedStarterId,
    evilTeamId: evilTeam.id,
    rainbowMode,
  });
  const legendPlan = createRunLegendaryPlan(runSeed, variant.key);

  const now = new Date().toISOString();
  const initialLevelCap = Math.max(getLevelCapForStage(0), startLevel + 5);
  const initialLevelOffset = getInitialLevelOffset(initialLevelCap, startLevel);
  const run: RunState = {
    id: `run_${randomBytesHex(6)}`,
    profileId,
    seed: runSeed,
    ...(usedCustomSeed ? { usedCustomSeed: true } : {}),
    status: 'ACTIVE',
    stage: 0,
    badges: 0,
    levelCap: initialLevelCap,
    levelOffset: initialLevelOffset,
    softLevelCap: getSoftLevelCap(initialLevelCap, initialLevelOffset),
    difficulty: sanitizedDifficulty,
    battleFormat: sanitizedBattleFormat,
    pokedexVariant: variant.key,
    evilTeamId: evilTeam.id,
    evilTeamNameZh: evilTeam.nameZh,
    teamBossTrainerId: trainerPlan.teamBossTrainerId,
    rivalTrainerId: trainerPlan.rivalTrainerId,
    rivalBaseSpeciesIds: trainerPlan.rivalBaseSpeciesIds,
    rivalEncounterStages: trainerPlan.rivalEncounterStages,
    rivalEncounteredStages: [],
    rivalHasShiny: trainerPlan.rivalHasShiny,
    bossTrainerIds: trainerPlan.bossTrainerIds,
    legendarySpeciesIds: legendPlan.legendarySpeciesIds,
    usedLegendarySpeciesIds: [],
    roamer: undefined,
    partySnapshots: [],
    rareShopEnabled: sanitizedGimmicks.length > 0,
    runTrPool,
    courierOrder: null,
    courierUsedNodes: [],
    victoryLapMilestones: [],
    initialStarterSpeciesId: resolvedStarterId,
    initialStarterUid: starter.uid,
    ...(savedSafariStarter ? { embarkStarterUid: savedSafariStarter.uid } : {}),
    ...(savedPartnerRecord ? { embarkPartnerUid: savedPartnerRecord.uid } : {}),
    usedRandomStarter: Boolean(isTemporaryRandomStarter),
    labInitialSpeciesIds: Array.isArray(unchosenRandomStarterIds)
      ? unchosenRandomStarterIds.filter(Boolean).slice(0, 2)
      : undefined,
    configLab: {
      expAll: isChristmasRun ? true : (configLab?.expAll ?? true),
      // Authentic GBA (rogue_settings.c:155): BRUTAL preset strictly disables Over Level
      overLevel:
        !isChristmasRun && labDexRulesUnlocked && sanitizedDifficulty !== 'BRUTAL'
          ? Boolean(configLab?.overLevel)
          : false,
      evGain: isChristmasRun ? true : labDexRulesUnlocked ? (configLab?.evGain ?? true) : true,
      releaseOnFaint: isChristmasRun
        ? false
        : Boolean((configLab?.releaseOnFaint ?? true) || mergedCurses.includes('curse_release_fainted')),
      bagWipe,
      rainbowMode,
    },
    schedule,
    campaignId: campaign.id,
    activeCharms: clampedCharms,
    activeCurses: mergedCurses,
    enabledGimmicks: sanitizedGimmicks,
    enemyGimmicksEnabled: sanitizedEnemyGimmicks,
    healingFlaskEnabled: resolvedHealingFlask,
    patchMode: resolvedPatchMode,
    wildCaptureBonusMult:
      Math.round(getWildCaptureBonusMult(profile.hubUpgrades) * (card.wildCatchRateMult ?? 1.0) * 1000) / 1000,
    equippedCardId: card.id,
    equippedLookId: profile.equippedLookId ?? null,
    trainerSprite: resolveEquippedTrainerSprite(profile, card.id, getSpeciesLineageIds),
    equippedTitleId: profile.equippedTitleId ?? null,
    equippedFrameId: profile.equippedFrameId ?? 'classic_mint',
    equippedBadgeIds: Array.isArray(profile.equippedBadgeIds) ? profile.equippedBadgeIds.slice(0, 3) : [],
    trainerRank: calculateTrainerRank(profile).rank,
    cardExpMult: card.expGainMult ?? 1.0,
    cardBountyMult: card.trainerBountyMult ?? 1.0,
    cardShinyMult: card.wildShinyRateMult ?? 1.0,
    leonDiscountUsed: false,
    bankInterestEarned: 0,
    activeUniqueSignalIds: [],
    seenUniqueSignalIds: [],
    trackedUniqueOffers:
      !isChristmasRun && hasHubUpgrade(profile.hubUpgrades, 'town_lab_unique_mon')
        ? (profile.uniqueLabOffers ?? [])
            .filter((o) => o.locked)
            .slice(0, getUniqueLabMaxLocked(profile.hubUpgrades))
            .map((o) => ({ ...o }))
        : [],
    resolvedUniqueOfferIds: [],
    ...(isChristmasRun
      ? { seasonalEventId: CHRISTMAS_EVENT_ID, maxStages: CHRISTMAS_EVENT_RUN_STAGES }
      : {}),
    seasonalUniqueOffer: christmasRunOffer,
    seasonalUniqueResolved: false,
    shinyResearch: hasHubUpgrade(profile.hubUpgrades, 'town_lab_shiny_research'),
    routeProgressByNode: {},
    assignedLegendaryByNode: {},
    assignedUniqueSignalByNode: {},
    honeyBaitAttractedNodes: [],
    shopBoughtRareByNode: {},
    money: isChristmasRun ? 1000 : 600 + (card.startBonusMoney ?? 0) + bankBonus,
    party,
    bag,
    nodes: generateStagePath(runSeed, 0, isChristmasRun ? 4 : 5, campaign.id, schedule),
    currentNodeId: null,
    completedNodeIds: [],
    daycarePhoneUsedNodes: [],
    randomanUsedNodes: [],
    flaskCharges: resolvedHealingFlask ? maxFlask : 0,
    flaskMaxCharges: resolvedHealingFlask ? maxFlask : 0,
    ...(sanitizedGimmicks.length > 0
      ? {
          gimmickCharges: Object.fromEntries(sanitizedGimmicks.map((g) => [g, true])) as GimmickChargeMap,
        }
      : {}),
    honeyTreeBaitType: initialHoneyBait,
    honeyTreeBaitTypes: initialHoneyBait ? [initialHoneyBait] : [],
    signIntelBought: {},
    fallenMons: [],
    stats: {
      battlesWon: 0,
      monsCaught: 0,
      shinyCaught: 0,
      legendsCaught: 0,
      faintedCount: 0,
      partnerFainted: false,
      roomsCleared: 0,
      reststopMoneySpent: 0,
    },
    startedAt: now,
    updatedAt: now,
  };

  // Evaluate RUN_START quest guards immediately (records failedQuestIds for challenge quests)
  evaluateQuestUnlocks(ACHIEVEMENTS_CATALOG, new Set(profile.completedQuests), 'RUN_START', run, {
    ...buildRunQuestEvalBase(profile, run.patchMode),
  });

  initRunContractStats(run);
  store.saveRun(run);
  return { run, profile, selectableNodeIds: getSelectableNodeIds(run) };
});

app.get<{ Params: { profileId: string } }>('/api/runs/current/:profileId', async (req, reply) => {
  const { profileId } = req.params;
  const { run, revision, routeRerollResults } = store.runInTransaction(() => {
    const run = store.getActiveRun(profileId);
    const revision = store.hasProfile(profileId) ? store.actions.revision(profileId) : null;
    const token = req.headers['x-profile-token'];
    // Legacy reads can precede token binding. Only disclose paid results to a verified owner.
    const routeRerollResults = revision && run?.routeRerollCount && run.profileId === profileId &&
      typeof token === 'string' && store.verifyToken(profileId, token)
      ? store.actions.routeRerolls(run, VALID_POKE_TYPES) : [];
    return { run, revision, routeRerollResults };
  });
  if (revision) reply.header('X-Action-Revision', revision);
  if (run) stampPartyBst(run.party);
  return {
    run,
    selectableNodeIds: run ? getSelectableNodeIds(run) : [],
    ...(routeRerollResults.length && { routeRerollResults }),
  };
});

protectedPost<{ Params: { profileId: string } }>('/api/runs/:profileId/abandon', (req) => {
  const profileId = req.params.profileId;
  let settledRun: RunState | undefined;
  const newlyUnlocked: AchievementUnlockNotice[] = [];

  store.runInTransaction(() => {
    const run = store.getActiveRun(profileId);
    const profile = store.get(profileId);

    if (run && profile && run.status === 'ACTIVE') {
      if (run.victoryLap?.active && !run.victoryLap.settlement) {
        const vlSettlement = settleVictoryLapOutcome(store, run, profile);
        if (vlSettlement.totalWins > 0) {
          const vlGains = awardPostRunHubLevels(run, profile, {
            badges: 0,
            victoryLapStreak: vlSettlement.totalWins,
            isVictory: true,
          });
          if (vlGains.length > 0) {
            vlSettlement.hubLevelsGained = vlGains;
          }
        }
        store.saveProfile(profile);
        settledRun = run;
      } else if (!run.settlement) {
        if (run.badges >= 1) {
          settleRunOutcome(run, profile, false);
          const completedSet = new Set(profile.completedQuests);
          const questCtx = buildRunQuestEvalBase(profile, run.patchMode);
          const unlocks = evaluateQuestUnlocks(ACHIEVEMENTS_CATALOG, completedSet, 'RUN_END', run, questCtx);
          if (unlocks.length > 0) {
            for (const u of unlocks) {
              if (!completedSet.has(u.questId)) {
                completedSet.add(u.questId);
                profile.completedQuests.push(u.questId);
                newlyUnlocked.push(u);
              }
            }
            syncClaimedAchievementCosmetics(profile);
          }
          store.saveProfile(profile);
          settledRun = run;
        }
      }
    }

    store.clearRun(profileId);
  });

  const latestProfile = store.get(profileId);
  return {
    ok: true,
    profile: latestProfile ?? undefined,
    ...(settledRun ? { settledRun } : {}),
    ...(newlyUnlocked.length > 0 ? { newlyUnlocked } : {}),
  };
});

protectedPost<{ Params: { profileId: string } }>('/api/runs/:profileId/victory-lap', (req, reply) => {
  const run = store.getActiveRun(req.params.profileId);
  const profile = store.get(req.params.profileId);
  if (!run || !profile || run.status !== 'VICTORY') {
    return reply.code(400).send({ error: '仅冠军通关存档可开启冠军连战' });
  }
  if (!isRankedDifficulty(run.difficulty)) {
    return reply.code(400).send({ error: '简单模式为休闲体验，不计入全服榜单与冠军连战；请以「普通」或「残酷」难度通关开启' });
  }
  if (run.victoryLap?.settlement) {
    return reply.code(400).send({ error: '本局冠军连战已结算完成' });
  }
  if (run.victoryLap?.active && run.victoryLap.currentOpponent) {
    return { ok: true, run, selectableNodeIds: [] };
  }

  const difficulty = normalizeVictoryLapDifficulty(run.difficulty);

  // Backfill Hall of Fame champion snapshot if this VICTORY save predated the real-player pool
  if (!run.hallOfFameChampionId && run.party.length > 0) {
    const hof = store.recordHallOfFameChampion(
      buildHallOfFameChampionInput(
        run,
        profile,
        run.settlement?.score ?? calculateRunScore(run),
        run.settlement?.settledAt ?? new Date().toISOString()
      )
    );
    run.hallOfFameChampionId = hof.id;
  }

  // Authentic GBA Rogue_Boss_VictoryLap_BattleLoop entry: heal living party once, lock team (zero between-battle editing)
  run.party = applyVictoryLapPostWinHeal(run.party, 0);
  if (run.party.every((m) => m.currentHp <= 0)) {
    // Safety net: if somehow all fainted on victory screen, revive lead to full HP
    run.party = run.party.map((m) => ({
      ...m,
      currentHp: m.maxHp,
      status: '',
      moves: m.moves.map((mv) => ({ ...mv, pp: mv.maxPp })),
    }));
  }

  const pickRes = pickNextVictoryLapOpponent(store, {
    seed: run.seed,
    difficulty,
    battleFormat: run.battleFormat,
    profileId: profile.id,
    currentRunChampionId: run.hallOfFameChampionId,
    matchNumber: 1,
    streak: 0,
    cycle: 1,
    defeatedChampionIds: [],
    selfMirrorUsed: false,
  });

  if (!pickRes.opponent) {
    return reply.code(400).send({ error: '名人堂暂无可用真实玩家阵容' });
  }

  run.status = 'ACTIVE';
  run.stage = 12;
  run.levelCap = 100;
  run.levelOffset = 0;
  run.softLevelCap = 100;
  run.victoryLapCount = 0;
  run.victoryLap = {
    active: true,
    difficulty,
    streak: 0,
    cycle: pickRes.nextCycle,
    selfMirrorUsed: pickRes.selfMirrorTriggered,
    defeatedChampionIds: pickRes.nextDefeatedChampionIds,
    defeatedHistory: [],
    currentOpponent: pickRes.opponent,
    cycleResetNotice: pickRes.cycleResetNotice,
  };

  store.saveRun(run);
  return { ok: true, run, selectableNodeIds: [] };
});

protectedPost<{
  Params: { profileId: string };
  Body: { outcome: 'WIN' | 'LOSE' | 'FLED'; party?: RogueMonInstance[]; bag?: RunBag };
}>('/api/runs/:profileId/victory-lap/report', (req, reply) => {
  const run = store.getActiveRun(req.params.profileId);
  const profile = store.get(req.params.profileId);
  if (!run || !profile || !run.victoryLap?.active || !run.victoryLap.currentOpponent) {
    return reply.code(400).send({ error: '当前未处于冠军连战对战中' });
  }

  const { outcome, party, bag } = req.body;
  // Sync post-battle party & bag WITHOUT releasing fainted Pokémon (authentic GBA Victory Lap rule)
  if (Array.isArray(party) && party.length > 0) {
    if (!validPartnerTransition(run, party)) return reply.code(409).send({ error: memberChanged });
    run.party = party;
  }
  if (bag) {
    run.bag = bag;
  }

  const vl = run.victoryLap;
  const opp = vl.currentOpponent;
  if (!opp) {
    return reply.code(400).send({ error: '当前未处于冠军连战对战中' });
  }

  if (outcome === 'WIN') {
    const nextStreak = vl.streak + 1;
    const nextDefeatedIds = vl.defeatedChampionIds.includes(opp.championId)
      ? vl.defeatedChampionIds
      : [...vl.defeatedChampionIds, opp.championId];
    const nextPick = pickNextVictoryLapOpponent(store, {
      seed: run.seed,
      difficulty: vl.difficulty,
      battleFormat: run.battleFormat,
      profileId: profile.id,
      currentRunChampionId: run.hallOfFameChampionId,
      matchNumber: nextStreak + 1,
      streak: nextStreak,
      cycle: vl.cycle,
      defeatedChampionIds: nextDefeatedIds,
      selfMirrorUsed: vl.selfMirrorUsed,
    });
    if (!nextPick.opponent) {
      return reply.code(400).send({ error: '未能获取下一场殿堂对手，请检查网络后重试同步战果' });
    }

    vl.streak = nextStreak;
    run.victoryLapCount = vl.streak;
    run.stats.battlesWon = (run.stats.battlesWon ?? 0) + 1;
    profile.totalBattlesWon = (profile.totalBattlesWon ?? 0) + 1;
    if (opp.isSelfMirror) {
      profile.defeatedSelfMirror = true;
    }

    vl.defeatedChampionIds = nextDefeatedIds;
    vl.defeatedHistory = [
      ...vl.defeatedHistory,
      {
        matchNumber: opp.matchNumber,
        championId: opp.championId,
        nickname: opp.nickname,
        equippedCardId: opp.equippedCardId,
        sourceDifficulty: opp.sourceDifficulty,
        isSelfMirror: opp.isSelfMirror,
        partySpeciesIds: [...opp.partySpeciesIds],
      },
    ];

    vl.milestoneNotice = undefined;
    vl.cycleResetNotice = undefined;

    // Evaluate real-player Victory Lap achievements (1 / 5 / 10 / 15 / Self-Mirror / Brutal 5)
    const vlCompletedSet = new Set(profile.completedQuests);
    const vlNotices = evaluateQuestUnlocks(ACHIEVEMENTS_CATALOG, vlCompletedSet, 'VICTORY_LAP_WIN', run, {
      ...buildRunQuestEvalBase(profile, run.patchMode),
      victoryLapStreak: vl.streak,
      victoryLapDifficulty: vl.difficulty,
      victoryLapIsSelfMirror: opp.isSelfMirror,
    });
    let vlAdded = false;
    for (const n of vlNotices) {
      if (!vlCompletedSet.has(n.questId)) {
        vlCompletedSet.add(n.questId);
        profile.completedQuests.push(n.questId);
        vlAdded = true;
      }
    }
    if (vlAdded) {
      syncClaimedAchievementCosmetics(profile);
    }

    // Authentic GBA Victory Lap Milestones (rogue_controller.c:6468-6483)
    if (vl.streak === 5) {
      if (!run.activeCurses.includes('curse_no_battle_heal')) {
        run.activeCurses = [...run.activeCurses, 'curse_no_battle_heal'];
      }
      run.victoryLapMilestones = Array.from(new Set([...(run.victoryLapMilestones ?? []), 5]));
      vl.milestoneNotice = '达成 5 连胜！已激活【大赛规则 · 战中禁药】，对手进入全机制阶段！';
    } else if (vl.streak === 15) {
      run.victoryLapMilestones = Array.from(new Set([...(run.victoryLapMilestones ?? []), 15]));
      vl.milestoneNotice = '达成 15 连胜！进入极限耐力模式：战后不再自动免费回血！';
    }

    // Authentic GBA AttemptPostGymHeal: heal living mons for Wins 1..14; stop free heal from Win 15+
    run.party = applyVictoryLapPostWinHeal(run.party, vl.streak);

    vl.cycle = nextPick.nextCycle;
    vl.defeatedChampionIds = nextPick.nextDefeatedChampionIds;
    if (nextPick.selfMirrorTriggered) vl.selfMirrorUsed = true;
    vl.cycleResetNotice = nextPick.cycleResetNotice;
    vl.currentOpponent = nextPick.opponent;

    store.saveRunAndProfile(run, profile);
    return { ok: true, ended: false, run, profile, newlyUnlocked: vlNotices };
  }

  // LOSE or FLED (in-battle surrender) -> finalize Victory Lap rewards & per-difficulty ranking
  const settlement = settleVictoryLapOutcome(store, run, profile);
  if (settlement.totalWins > 0) {
    const vlGains = awardPostRunHubLevels(run, profile, {
      badges: 0,
      victoryLapStreak: settlement.totalWins,
      isVictory: true,
    });
    if (vlGains.length > 0) {
      settlement.hubLevelsGained = vlGains;
    }
  }
  store.saveRunAndProfile(run, profile);
  return { ok: true, ended: true, run, profile, settlement };
});

protectedPost<{ Params: { profileId: string }; Body: { nodeId: string } }>(
  '/api/runs/:profileId/enter-node',
  (req, reply) => {
    const run = store.getActiveRun(req.params.profileId);
    if (!run || run.status !== 'ACTIVE') {
      return reply.code(404).send({ error: 'No active run found' });
    }
    if (isVictoryLapLocked(run)) {
      return reply.code(400).send({ error: '冠军连战期间锁定阵容，无法进入冒险节点' });
    }

    const selectable = getSelectableNodeIds(run);
    if (!selectable.includes(req.body.nodeId)) {
      return reply.code(400).send({
        error:
          run.activeNodeId && run.activeNodeId !== req.body.nodeId
            ? '请先完成当前已进入的节点后再前往其他分支'
            : 'Node is not reachable from current position',
      });
    }

    const node = run.nodes.find((n) => n.id === req.body.nodeId);
    if (!node) return reply.code(404).send({ error: 'Node not found' });

    // Authentic Emerald Rogue empty safe passage (ADVPATH_ROOM_NONE): instant zero-encounter advance
    if (node.roomType === 'PASS') {
      node.visited = true;
      run.activeNodeId = null;
      run.currentNodeId = node.id;
      if (!run.completedNodeIds.includes(node.id)) {
        run.completedNodeIds.push(node.id);
        run.stats.roomsCleared = (run.stats.roomsCleared ?? 0) + 1;
      }
      store.saveRun(run);
      const resp: EnterNodeResponse = {
        node,
        roomType: 'PASS',
        passCompleted: true,
        updatedRun: run,
        selectableNodeIds: getSelectableNodeIds(run),
      };
      return resp;
    }

    const isFirstEnterOfNode = run.activeNodeId !== node.id;
    run.activeNodeId = node.id;
    if (isFirstEnterOfNode) {
      store.saveRun(run);
    }

    const curseLvlBonus = run.activeCurses?.includes('curse_wild_tough') ? 2 : 0;
    const diffBonus =
      (run.difficulty === 'EASY' ? -2 : run.difficulty === 'BRUTAL' ? 2 : 0) +
      curseLvlBonus;
    const isDoubles = run.battleFormat === 'DOUBLES' && run.party.filter((m) => m.currentHp > 0).length >= 2;
    const profile = store.get(req.params.profileId);
    const hasShinyResearch = hasHubUpgrade(profile?.hubUpgrades, 'town_lab_shiny_research');
    const hubDiscount = getHubShopDiscount(profile?.townDistricts, profile?.hubUpgrades);
    const priceMult = getShopPriceMultiplier(run.activeCharms, run.activeCurses) * hubDiscount;
    const nodeSeed = getStaticNodeSeed(run, node);

    if (node.roomType === 'RESTSTOP') {
      const subType = node.subType ?? 'SHOP';
      const isNurseStop = subType === 'DAYCARE' || subType === 'FULL';
      if (isFirstEnterOfNode) {
        run.stats.reststopMoneySpent = 0;
      }
      const maxFlask = getMaxFlaskCharges(profile?.hubUpgrades);
      // Authentic GBA (Rogue_Manager.pory:710-714): Healing Flask ONLY refills at Nurse Reststops (DAYCARE / FULL)!
      let flaskRefilled = false;
      if (isNurseStop && run.healingFlaskEnabled) {
        flaskRefilled = (run.flaskCharges ?? maxFlask) < maxFlask;
        run.flaskCharges = maxFlask;
        run.flaskMaxCharges = maxFlask;
      }

      // Authentic GBA Item Courier delivery on arriving at a subsequent Reststop
      let reststopCourierDelivered: { itemKey: string; nameZh: string; quantity: number } | undefined;
      if (run.courierOrder && run.courierOrder.orderedAtNodeId !== node.id) {
        const ord = run.courierOrder;
        let fallbackNameZh = ord.itemKey;
        if (ord.category === 'ball') {
          const k = ord.itemKey as PokeballId;
          run.bag.balls[k] = (run.bag.balls[k] ?? 0) + ord.quantity;
          fallbackNameZh =
            RESTSTOP_SHOP_ITEMS.find((i) => i.category === 'ball' && i.itemKey === ord.itemKey)?.nameZh ??
            ord.itemKey;
        } else if (ord.category === 'heal') {
          const k = ord.itemKey as keyof typeof run.bag.heals;
          run.bag.heals[k] = (run.bag.heals[k] ?? 0) + ord.quantity;
          fallbackNameZh =
            RESTSTOP_SHOP_ITEMS.find((i) => i.category === 'heal' && i.itemKey === ord.itemKey)?.nameZh ??
            ord.itemKey;
        } else if (ord.category === 'held_item') {
          run.bag.heldItems = run.bag.heldItems ?? {};
          run.bag.heldItems[ord.itemKey] = (run.bag.heldItems[ord.itemKey] ?? 0) + ord.quantity;
          fallbackNameZh = NON_BERRY_HELD_ITEMS.find((h) => h.id === ord.itemKey)?.nameZh ?? ord.itemKey;
        } else if (ord.category === 'tm') {
          run.bag.tms = run.bag.tms ?? {};
          run.bag.tms[ord.itemKey] = 1;
          const tmMeta = TM_CATALOG.find((t) => t.moveId === ord.itemKey);
          fallbackNameZh = tmMeta ? `${tmMeta.nameZh} [TM]` : ord.itemKey;
        } else if (ord.category === 'evo_item') {
          run.bag.evoItems = run.bag.evoItems ?? {};
          run.bag.evoItems[ord.itemKey] = (run.bag.evoItems[ord.itemKey] ?? 0) + ord.quantity;
          fallbackNameZh = EVO_ITEMS_CATALOG.find((e) => e.id === ord.itemKey)?.nameZh ?? ord.itemKey;
        }
        reststopCourierDelivered = {
          itemKey: ord.itemKey,
          nameZh: typeof ord.nameZh === 'string' && ord.nameZh.trim() ? ord.nameZh : fallbackNameZh,
          quantity: Math.max(1, Number(ord.quantity) || 1),
        };
        run.courierOrder = null;
      }

      let autoHealed = false;
      if (isNurseStop) {
        const needsHeal = run.party.some(
          (m) =>
            m.currentHp < m.maxHp ||
            Boolean(m.status) ||
            m.moves.some((mv) => mv.pp < mv.maxPp)
        );
        if (needsHeal) {
          run.party = run.party.map((m) => ({
            ...m,
            currentHp: m.maxHp,
            status: '',
            moves: m.moves.map((mv) => ({ ...mv, pp: mv.maxPp })),
          }));
          autoHealed = true;
        }
      }

      // Authentic Emerald Rogue: Randoman spawns in Reststop (~33% chance), once per Reststop (true blind trade — never leak offerMon!)
      let reststopRandoman: RouteRandomanOffer | undefined;
      const alreadyTraded = Boolean(run.randomanUsedNodes?.includes(node.id));
      if (!alreadyTraded && isReststopRandomanPresent(node, nodeSeed)) {
        reststopRandoman = {
          id: `randoman_${node.id}`,
          greetingZh: '₽1,000 单只神秘交换，或免费全队随机重抽',
        };
      }

      const alreadyClearedRival = Boolean(
        run.routeProgressByNode?.[node.id]?.clearedTrainerIds?.includes(`rival_${node.id}`)
      );
      const reststopDoubles =
        run.battleFormat === 'DOUBLES' && run.party.filter((m) => m.currentHp > 0).length >= 2;
      const reststopRival =
        !alreadyClearedRival && shouldReststopSpawnRival(run, node)
          ? buildGatekeeperRivalSpot(run, node, nodeSeed, diffBonus, reststopDoubles, 'RESTSTOP')
          : undefined;

      store.saveRun(run);
      const resp: EnterNodeResponse = {
        node,
        roomType: node.roomType,
        reststopSubType: subType,
        reststopRandoman,
        reststopRival,
        reststopCourierDelivered,
        reststopAutoHealed: autoHealed,
        reststopFlaskRefilled: flaskRefilled,
        updatedRun: run,
        shopItems: buildReststopCatalogForNode(run, profile, node),
      };
      return resp;
    }

    if (node.roomType === 'GAMESHOW') {
      const existing = run.gameshowSessionByNode?.[node.id];
      const randomTheme = pickRandomGameshowTheme(nodeSeed);
      const saved =
        existing && existing.status !== 'choosing_mode'
          ? {
              ...existing,
              selectedTheme: existing.selectedTheme ?? randomTheme,
            }
          : {
              selectedTheme: existing?.selectedTheme ?? randomTheme,
              currentRound: 0,
              wins: 0,
              status: 'playing' as GameshowSessionStatus,
            };
      if (!existing || existing.status === 'choosing_mode' || !existing.selectedTheme) {
        run.gameshowSessionByNode = { ...(run.gameshowSessionByNode ?? {}), [node.id]: saved };
        store.saveRun(run);
      }
      const gameshowSession = buildGameshowSessionView(run, nodeSeed, saved);
      const gameshowRounds = gameshowSession.currentRoundData ? [gameshowSession.currentRoundData] : [];
      const resp: EnterNodeResponse = {
        node,
        roomType: node.roomType,
        gameshowRounds,
        gameshowSession,
        eventTitle: gameshowSession.currentRoundData?.title ?? '猜谜挑战',
        eventDesc: gameshowSession.currentRoundData?.desc ?? '',
      };
      return resp;
    }

    if (node.roomType === 'LAB') {
      let savedLab = run.labOffersByNode?.[node.id];
      if (!savedLab) {
        const offerLv = Math.max(8, run.levelCap - 3);
        const partySpIds = run.party.map((m) => m.speciesId);
        const partySet = new Set(partySpIds);
        const hasSpeciesClause = Boolean(run.activeCurses?.includes('curse_species_clause'));
        // Authentic Emerald Rogue Lab: prioritizes fallen/released Pokémon, then unchosen embark random starters
        const fallenUnique = Array.from(
          new Set(
            (run.fallenMons ?? [])
              .map((f) => f.speciesId)
              .filter((id) => Boolean(id) && (!hasSpeciesClause || !partySet.has(id)))
          )
        ).slice(0, 3);
        const unchosenStarters = (run.labInitialSpeciesIds ?? []).filter(
          (id) => Boolean(id) && !partySet.has(id)
        );
        const [spA, spB] = pickLabAdoptionPair(nodeSeed, run.pokedexVariant, partySpIds);
        const thirdWild = generateWildEncounter({
          seed: `${nodeSeed}-lab3`,
          pokedexVariant: run.pokedexVariant,
          stage: run.stage,
          levelCap: run.levelCap,
          diffBonus: 0,
          roomType: 'ROUTE',
          doubles: false,
          shinyCharm: false,
          shinyResearch: hasShinyResearch,
          cardShinyMult: run.cardShinyMult,
          patchMode: Boolean(run.patchMode),
        });
        const thirdSpId = thirdWild.enemyTeam[0]?.speciesId;
        const fallbackPool = [...unchosenStarters, spA.id, spB.id, thirdSpId || 'eevee'].filter(
          (id) => !partySet.has(id)
        );
        const offerIds = Array.from(
          new Set([...fallenUnique, ...fallbackPool, spA.id, spB.id, 'eevee'])
        ).slice(0, 3);
        const labShinyRate = hasShinyResearch ? 0.02 : 0.01;
        const labOffers = offerIds.map((spId, idx) => {
          const offerRng = createEncounterRng(`${nodeSeed}-lab-offer-${idx}-${spId}`);
          const mon = createRogueMon({
            speciesId: spId,
            level: offerLv,
            shiny: offerRng() < labShinyRate,
            rng: offerRng,
            patchMode: Boolean(run.patchMode),
          });
          applyLabIvGuarantee(mon, profile?.hubUpgrades);
          return mon;
        });
        savedLab = { offers: labOffers, hasFallen: fallenUnique.length > 0 };
        run.labOffersByNode = { ...(run.labOffersByNode ?? {}), [node.id]: savedLab };
        store.saveRun(run);
      }

      const resp: EnterNodeResponse = {
        node,
        roomType: node.roomType,
        labOffers: savedLab.offers,
        labHasFallen: savedLab.hasFallen,
        eventTitle: savedLab.hasFallen ? '博士实验室 · 阵亡伙伴重逢' : '博士实验室',
        eventDesc: savedLab.hasFallen
          ? '博士抢救回了本局离队伙伴的同类精灵，挑选 1 只重新入队或离开。'
          : '从 3 只培育搭档中挑选 1 只加入队伍，或领取补给离开。',
        eventOptions: [
          {
            id: 'lab_supply',
            label: '领取补给箱离开',
            desc: '超级球 ×3、好伤药 ×2',
            grantBall: { id: 'great-ball', count: 3 },
            grantHeal: { id: 'super-potion', count: 2 },
          },
        ],
      };
      return resp;
    }

    if (node.roomType === 'SIGN') {
      const bossPreview = buildStageBossEncounter(run, diffBonus, isDoubles);
      const lead = bossPreview.enemyTeam[0];
      const leadDex = lead ? getDexSpeciesById(lead.speciesId) : undefined;
      const ace = bossPreview.enemyTeam[bossPreview.enemyTeam.length - 1] ?? bossPreview.enemyTeam[0];
      const aceDex = getDexSpeciesById(ace.speciesId);
      const intelKey = `s${run.stage}`;
      const bought = run.signIntelBought?.[intelKey];
      const hasAnyIntel = Boolean(bought?.lead || bought?.ace);
      const signScout: SignScoutReport = {
        stageLabel: buildStageLabelZh(run.stage),
        bossName: hasAnyIntel ? bossPreview.enemyName : buildMaskedStageBossName(run.stage),
        trainerSprite: hasAnyIntel ? bossPreview.trainerSprite : undefined,
        specialtyType: bossPreview.specialtyType,
        weatherLabelZh: bossPreview.weatherLabelZh,
        leadMon:
          bought?.lead && lead
            ? {
                speciesId: lead.speciesId,
                dexNum: lead.dexNum,
                name: lead.name,
                level: lead.level,
                types: leadDex?.types ? [...leadDex.types] : [],
              }
            : undefined,
        aceMon: bought?.ace
          ? {
              speciesId: ace.speciesId,
              dexNum: ace.dexNum,
              name: ace.name,
              level: ace.level,
              types: aceDex?.types ? [...aceDex.types] : [],
            }
          : undefined,
        leadCost: 300,
        aceCost: 500,
        revealedLead: Boolean(bought?.lead),
        revealedAce: Boolean(bought?.ace),
        teamSize: bossPreview.enemyTeam.length,
      };
      const resp: EnterNodeResponse = {
        node,
        roomType: node.roomType,
        signScout,
        eventTitle: '神秘路标',
        eventDesc: '免费侦察专精属性与天气，低价解锁守关者身份、首发与王牌并同步至备战厅。',
        eventOptions: [
          {
            id: 'sign_leave',
            label: '记下情报离开',
            desc: '',
          },
        ],
      };
      return resp;
    }

    if (node.roomType === 'DARK_DEAL') {
      const darkDealOffers = buildDarkDealOffersForNode(run, nodeSeed);
      const resp: EnterNodeResponse = {
        node,
        roomType: node.roomType,
        darkDealOffers,
        eventTitle: '暗黑交易',
        eventDesc: '选择 1 组护符与诅咒的等价契约，或放弃离开。',
        eventOptions: [
          {
            id: 'dark_leave',
            label: '放弃离开',
            desc: '',
          },
        ],
      };
      return resp;
    }

    if (node.roomType === 'SHRINE') {
      const shrineBuilt = buildShrineContractForNode(run, nodeSeed);
      const resp: EnterNodeResponse = {
        node,
        roomType: node.roomType,
        shrineContract: shrineBuilt.contract,
        eventTitle: shrineBuilt.eventTitle,
        eventDesc: shrineBuilt.eventDesc,
        eventOptions: [
          {
            id: 'shrine_leave',
            label: '平静离开',
            desc: '',
          },
        ],
      };
      return resp;
    }

    if (node.roomType === 'ROUTE') {
      const sub = node.subType ?? 'AVERAGE';
      const diffLabel = sub === 'CALM' ? '轻松路线' : sub === 'TOUGH' ? '险峻路线' : '标准路线';
      const ecologyTypes = expandRouteEcologyTypes(node.routeTypeHint);
      const wildCountDelta = getWildCountCharmDelta(run.activeCharms, run.activeCurses);
      const wildIvCharmDelta = getWildIvCharmDelta(run.activeCharms, run.activeCurses);
      const baseWildTarget = sub === 'TOUGH' ? 6 : sub === 'AVERAGE' ? 5 : 4;
      const wildTargetCount = Math.max(2, Math.min(6, baseWildTarget + wildCountDelta));
      const wildSpots: RouteWildSpot[] = [];
      const seenWild = new Set<string>();
      const lockedUniqueId = run.assignedUniqueSignalByNode?.[node.id];
      const resolvedUniqueSet = new Set(run.resolvedUniqueOfferIds ?? []);
      const resolvedLockedOffer =
        lockedUniqueId && resolvedUniqueSet.has(lockedUniqueId)
          ? (run.trackedUniqueOffers ?? []).find((o) => o.id === lockedUniqueId) ?? null
          : null;
      const resolvedSeasonalOffer =
        run.assignedSeasonalUniqueNodeId === node.id && run.seasonalUniqueResolved && run.seasonalUniqueOffer
          ? run.seasonalUniqueOffer
          : null;
      const resolvedNodeUniqueOffer = resolvedLockedOffer ?? resolvedSeasonalOffer;
      let appliedResolvedUnique = false;
      for (let i = 0; i < wildTargetCount + 6 && wildSpots.length < wildTargetCount; i++) {
        const isRareSlot = wildSpots.length === wildTargetCount - 1;
        const useResolvedPlaceholder = Boolean(isRareSlot && resolvedNodeUniqueOffer && !appliedResolvedUnique);
        const wEnc = generateWildEncounter({
          seed: `${nodeSeed}-w${i}`,
          pokedexVariant: run.pokedexVariant,
          stage: run.stage,
          levelCap: run.levelCap,
          softLevelCap: run.softLevelCap ?? run.levelCap,
          diffBonus,
          roomType: 'ROUTE',
          subType: sub,
          routeTypeHint: node.routeTypeHint,
          routeTypeHints: ecologyTypes,
          doubles: false,
          shinyCharm: false,
          shinyResearch: hasShinyResearch,
          cardShinyMult: run.cardShinyMult,
          wildChain: run.wildChain,
          wildIvFloorBonus: getWildIvFloorBonus(profile?.hubUpgrades) + (getCharacterCardById(run.equippedCardId || profile?.equippedCardId || 'brendan').wildIvFloorBonus ?? 0),
          wildIvCharmDelta,
          forcedSpeciesId: useResolvedPlaceholder ? resolvedNodeUniqueOffer!.speciesId : undefined,
          uniqueOffers: isRareSlot && !useResolvedPlaceholder ? getRunAvailableUniqueOffers(run, node.id) : [],
          uniqueSignals: isRareSlot && !useResolvedPlaceholder ? getRunAvailableUniqueSignals(run, node.id) : [],
          uniqueRollChance: isRareSlot && lockedUniqueId ? 1 : 0.35,
          seasonalUniqueOffer: isRareSlot && !useResolvedPlaceholder ? getRunAvailableSeasonalUniqueOffer(run) : null,
          seasonalUniqueRollChance:
            isRareSlot &&
            !useResolvedPlaceholder &&
            (run.seasonalEventId === CHRISTMAS_EVENT_ID || run.assignedSeasonalUniqueNodeId === node.id)
              ? 1
              : 0.4,
          patchMode: Boolean(run.patchMode),
        });
        const mon = wEnc.enemyTeam[0];
        if (mon) {
          if (useResolvedPlaceholder) {
            // Preserve the exact slot ID & species after a Lab/Seasonal Unique was already caught on this node,
            // stripped to a plain non-unique non-shiny repeat encounter so F5/re-entry never turns slot 5 back into "?".
            appliedResolvedUnique = true;
            mon.shiny = false;
            mon.uniqueMeta = undefined;
            const existingIdx = wildSpots.findIndex((s) => s.mon.speciesId === mon.speciesId);
            const resolvedSpot: RouteWildSpot = {
              id: `wild_${i}_${mon.speciesId}`,
              mon,
              isRare: true,
            };
            if (existingIdx >= 0) {
              wildSpots[existingIdx] = resolvedSpot;
            } else {
              seenWild.add(mon.speciesId);
              wildSpots.push(resolvedSpot);
            }
          } else if (wEnc.triggeredUniqueSignalId || wEnc.triggeredSeasonalUniqueId) {
            const existingIdx = wildSpots.findIndex((s) => s.mon.speciesId === mon.speciesId);
            const uniqueSpot: RouteWildSpot = {
              id: `wild_${i}_${mon.speciesId}`,
              mon,
              isRare: true,
            };
            if (existingIdx >= 0) {
              // Replace duplicate normal spot so Unique Lab / Seasonal encounter is NEVER dropped!
              wildSpots[existingIdx] = uniqueSpot;
            } else {
              seenWild.add(mon.speciesId);
              wildSpots.push(uniqueSpot);
            }
            if (wEnc.triggeredUniqueSignalId) {
              markUniqueNodeAssigned(run, wEnc.triggeredUniqueSignalId, node.id);
            }
            if (wEnc.triggeredSeasonalUniqueId) {
              markSeasonalUniqueNodeAssigned(run, node.id);
            }
          } else if (!seenWild.has(mon.speciesId)) {
            seenWild.add(mon.speciesId);
            wildSpots.push({
              id: `wild_${i}_${mon.speciesId}`,
              mon,
              isRare: isRareSlot,
            });
          }
        }
      }

      // Decision Plan B: Legendaries appear STRICTLY in LEGENDARY rooms — no wild route Roamer injection!

      const trainerCount = sub === 'CALM' ? 1 : 2;
      const trainerSpots: RouteTrainerSpot[] = [];
      for (let i = 0; i < trainerCount; i++) {
        const tr = generateTrainerEncounter({
          seed: `${nodeSeed}-tr${i}`,
          pokedexVariant: run.pokedexVariant,
          evilTeamId: run.evilTeamId,
          stage: run.stage,
          levelCap: run.levelCap,
          softLevelCap: run.softLevelCap ?? run.levelCap,
          subType: sub,
          diffBonus,
          difficulty: run.difficulty,
          roomType: 'ROUTE_TRAINER',
          doubles: isDoubles,
          patchMode: Boolean(run.patchMode),
        });
        trainerSpots.push({
          id: `tr_${i}`,
          enemyName: tr.enemyName,
          trainerSprite: tr.trainerSprite,
          specialtyType: tr.specialtyType,
          enemyTeam: tr.enemyTeam,
          doubles: isDoubles,
          rewardMoney: 0, // Battle bounty is computed centrally in RogueBattleSession (no double stacking)
        });
      }

      // Authentic GBA Route Ground Items (rogue_controller.c:9481-9544 & 1205-1277):
      // Dynamic stage-scaled pool: Balls ×3, Medicine ×2, Evo Stone / TR / Held Item ×1
      const groundHash = hashSeed(`${nodeSeed}-ground-pool`);
      const ballTierPool: Array<{ key: PokeballId; nameZh: string }> =
        run.stage >= 6
          ? [
              { key: 'ultra-ball', nameZh: '高级球' },
              { key: 'quick-ball', nameZh: '先机球' },
              { key: 'dusk-ball', nameZh: '黑暗球' },
              { key: 'timer-ball', nameZh: '计时球' },
            ]
          : run.stage >= 2
            ? [
                { key: 'great-ball', nameZh: '超级球' },
                { key: 'net-ball', nameZh: '捕网球' },
                { key: 'nest-ball', nameZh: '巢穴球' },
                { key: 'repeat-ball', nameZh: '重复球' },
              ]
            : [
                { key: 'poke-ball', nameZh: '精灵球' },
                { key: 'great-ball', nameZh: '超级球' },
              ];
      const pickedBall = ballTierPool[groundHash % ballTierPool.length];
      const groundItems: RouteGroundItem[] = [
        {
          id: 'ground_supply_0',
          kind: 'ball',
          itemKey: pickedBall.key,
          count: 3,
          nameZh: `${pickedBall.nameZh} ×3`,
          descZh: '路边草丛中拾取的精灵球补给',
        },
      ];
      const slot2Roll = (groundHash >>> 4) % 4;
      if (sub === 'TOUGH' && run.stage >= 4 && slot2Roll <= 1) {
        const bonusHeld = pickStageHeldItem(run.stage, `${nodeSeed}-tough-held`);
        if (bonusHeld) {
          groundItems.push({
            id: 'ground_held_1',
            kind: 'held_item',
            itemKey: bonusHeld.id,
            count: 1,
            nameZh: bonusHeld.nameZh,
            descZh: `拾取携带道具：${bonusHeld.descZh}`,
          });
        }
      } else if (slot2Roll === 2 && run.stage >= 1) {
        const trPoolIds = run.runTrPool && run.runTrPool.length > 0 ? run.runTrPool : ['rocktomb', 'willowisp', 'scald'];
        const trId = trPoolIds[(groundHash >>> 8) % trPoolIds.length];
        const trMeta = getTmOrTrMeta(trId);
        if (trMeta) {
          groundItems.push({
            id: 'ground_tr_1',
            kind: 'tr',
            itemKey: trMeta.moveId,
            count: 1,
            nameZh: `${trMeta.nameZh} [TR]`,
            descZh: `拾取单次招式唱片：${trMeta.descZh}`,
          });
        }
      } else if (slot2Roll === 3 && run.stage >= 2) {
        const partyEvos = run.party.flatMap((m) => getItemEvolutionsForMon(m.speciesId, Boolean(run.patchMode), m.uniqueMeta).map((e) => e.itemId));
        const evoPickId = partyEvos[0] ?? EVO_ITEMS_CATALOG[(groundHash >>> 12) % EVO_ITEMS_CATALOG.length].id;
        const evoMeta = getEvoItemMeta(evoPickId);
        if (evoMeta) {
          groundItems.push({
            id: 'ground_evo_1',
            kind: 'evo_item',
            itemKey: evoMeta.id,
            count: 1,
            nameZh: evoMeta.nameZh,
            descZh: `拾取进化道具：${evoMeta.descZh}`,
          });
        }
      } else {
        const healKey =
          run.stage >= 6 ? 'full-restore' : run.stage >= 4 ? 'hyper-potion' : run.stage >= 1 ? 'super-potion' : 'potion';
        const healName =
          healKey === 'full-restore'
            ? '全复药'
            : healKey === 'hyper-potion'
              ? '厉害伤药'
              : healKey === 'super-potion'
                ? '好伤药'
                : '伤药';
        groundItems.push({
          id: 'ground_heal_1',
          kind: 'heal',
          itemKey: healKey,
          count: 2,
          nameZh: `${healName} ×2`,
          descZh: '树果旁发现的冒险恢复药',
        });
      }

      // Authentic GBA Route Berry Tree: full POCKET_BERRIES pool + Berry Yield upgrade scaling (1/3/5)
      const berryYield = getRouteBerryTreeYield(profile?.hubUpgrades);
      const pickedBerry = BERRY_HELD_ITEMS[hashSeed(`${nodeSeed}-berry`) % BERRY_HELD_ITEMS.length];
      const berryTree: RouteBerryTree = {
        id: `berry_${node.id}`,
        berryKey: pickedBerry.id,
        count: berryYield,
        nameZh: `${pickedBerry.nameZh} ×${berryYield}`,
        descZh: pickedBerry.descZh,
      };

      const evadeChance =
        node.subType === 'TOUGH' ? 50 : node.subType === 'CALM' ? 85 : 68;
      for (const tr of trainerSpots) {
        tr.evadeChance = evadeChance;
      }

      // Authentic GBA Rival Encounter Schedule (rogue_trainers.c:1155-1193, rogue_controller.c:6417-6431):
      // Strictly 3-4 encounters per run on pre-scheduled rivalEncounterStages (+ Stage 13 Final Boss).
      // Single source of truth shared with /complete-node & /sync-route-step (prevents depth-0 softlock!).
      const shouldSpawnGatekeeper = shouldRouteSpawnGatekeeper(run, node);
      const gatekeeperRival: RouteTrainerSpot | undefined = shouldSpawnGatekeeper
        ? buildGatekeeperRivalSpot(run, node, nodeSeed, diffBonus, isDoubles, 'ROUTE')
        : undefined;

      const weathers = ['晴朗微风', '烈日当空', '骤雨阵阵', '沙尘漫天', '飘雪微寒'];
      const weatherIdx = hashSeed(`${nodeSeed}-weather`) % weathers.length;
      const typePrefix = node.routeTypeHint ? `${getTypeZh(node.routeTypeHint)}系` : '';
      const routeExplore: RouteExploreData = {
        routeTitle: typePrefix ? `${typePrefix} · ${diffLabel}` : diffLabel,
        difficultyLabel: diffLabel,
        nodeDepth: node.depth,
        weatherHint: run.stage > 0 ? weathers[weatherIdx] : '晴朗微风',
        ecologyTypes,
        wildSpots,
        trainerSpots,
        gatekeeperRival,
        groundItems,
        berryTree,
      };

      const resp: EnterNodeResponse = {
        node,
        roomType: node.roomType,
        routeExplore,
      };
      return resp;
    }

    if (node.roomType === 'TEAM_HIDEOUT') {
      const linksToLegendary = node.nextIds.some(
        (nid) => run.nodes.find((n) => n.id === nid)?.roomType === 'LEGENDARY'
      );
      const isLeaderHideout = run.stage >= 5 || linksToLegendary;
      const gruntEnc = generateTrainerEncounter({
        seed: `${nodeSeed}-grunt`,
        pokedexVariant: run.pokedexVariant,
        evilTeamId: run.evilTeamId,
        stage: run.stage,
        levelCap: run.levelCap,
        softLevelCap: run.softLevelCap ?? run.levelCap,
        subType: 'TOUGH',
        diffBonus,
        difficulty: run.difficulty,
        roomType: 'TEAM_HIDEOUT',
        hideoutRole: 'GRUNT',
        teamSizeOverride: 2,
        doubles: isDoubles,
        patchMode: Boolean(run.patchMode),
      });
      const bossEnc = generateTrainerEncounter({
        seed: `${nodeSeed}-boss`,
        pokedexVariant: run.pokedexVariant,
        evilTeamId: run.evilTeamId,
        teamBossTrainerId: run.teamBossTrainerId,
        stage: run.stage,
        levelCap: run.levelCap,
        softLevelCap: run.softLevelCap ?? run.levelCap,
        diffBonus,
        difficulty: run.difficulty,
        roomType: 'TEAM_HIDEOUT',
        hideoutRole: isLeaderHideout ? 'LEADER' : 'ADMIN',
        doubles: isDoubles,
        patchMode: Boolean(run.patchMode),
      });
      equipEnemyGimmickGear(bossEnc.enemyTeam, run, bossEnc.specialtyType);
      const gruntRewardEst = 350 + run.stage * 55;
      const bossRewardEst = 1100 + run.stage * 160;
      const hideoutRaid: HideoutRaidData = {
        teamNameZh: run.evilTeamNameZh || '反派组织',
        isLeaderHideout,
        clearRewardZh: isLeaderHideout
          ? '保底大师球 ×1 + 精选携带物'
          : '保底神奇糖果 ×2 + 精选携带物',
        healNoteZh: run.healingFlaskEnabled
          ? '通关后存活队伍恢复 50% HP'
          : '通关后存活队伍恢复满状态',
        grunt: {
          enemyName: gruntEnc.enemyName,
          trainerSprite: gruntEnc.trainerSprite,
          introZh: gruntEnc.introZh,
          enemyTeam: gruntEnc.enemyTeam,
          doubles: isDoubles,
          rewardMoney: gruntRewardEst,
        },
        supplyBox: {
          nameZh: '反派军需补给箱',
          descZh: '击败前哨干员后撬开：高级球 ×2 · 厉害伤药 ×1',
          grantBall: { id: 'ultra-ball', count: 2 },
          grantHeal: { id: 'hyper-potion', count: 1 },
        },
        boss: {
          enemyName: bossEnc.enemyName,
          trainerSprite: bossEnc.trainerSprite,
          introZh: bossEnc.introZh,
          specialtyType: bossEnc.specialtyType,
          initialWeather: bossEnc.initialWeather,
          initialTerrain: bossEnc.initialTerrain,
          weatherLabelZh: bossEnc.weatherLabelZh,
          enemyTeam: bossEnc.enemyTeam,
          doubles: isDoubles,
          rewardMoney: bossRewardEst,
        },
      };
      const resp: EnterNodeResponse = {
        node,
        roomType: node.roomType,
        hideoutRaid,
      };
      return resp;
    }

    if (node.roomType === 'CATCHING_CONTEST') {
      let savedContest = run.catchingContestByNode?.[node.id];
      if (!savedContest) {
        const contestTypes = ['Water', 'Fire', 'Grass', 'Electric', 'Dragon', 'Steel', 'Psychic', 'Fairy'];
        const themeType = contestTypes[hashSeed(`${nodeSeed}-contest-theme`) % contestTypes.length];
        const contestStats: Array<{ key: 'hp' | 'atk' | 'def' | 'spa' | 'spd' | 'spe'; zh: string }> = [
          { key: 'hp', zh: 'HP' },
          { key: 'atk', zh: '物攻' },
          { key: 'def', zh: '防御' },
          { key: 'spa', zh: '特攻' },
          { key: 'spd', zh: '特防' },
          { key: 'spe', zh: '速度' },
        ];
        const chosenStat = contestStats[hashSeed(`${nodeSeed}-contest-stat`) % contestStats.length];
        const contestIvDelta = getWildIvCharmDelta(run.activeCharms, run.activeCurses);
        const rawCandidates: Array<{
          id: string;
          mon: RogueMonInstance;
          bst: number;
          types: string[];
          score: number;
        }> = [];
        const seen = new Set<string>();
        for (let i = 0; i < 8 && rawCandidates.length < 3; i++) {
          const w = generateWildEncounter({
            seed: `${nodeSeed}-cc${i}`,
            pokedexVariant: run.pokedexVariant,
            stage: run.stage,
            levelCap: run.levelCap,
            softLevelCap: run.softLevelCap ?? run.levelCap,
            diffBonus,
            roomType: 'CATCHING_CONTEST',
            routeTypeHint: i === 0 ? themeType : undefined,
            doubles: false,
            shinyCharm: false,
            shinyResearch: hasShinyResearch,
            cardShinyMult: run.cardShinyMult,
            wildChain: run.wildChain,
            wildIvFloorBonus: getWildIvFloorBonus(profile?.hubUpgrades) + (getCharacterCardById(run.equippedCardId || profile?.equippedCardId || 'brendan').wildIvFloorBonus ?? 0),
            wildIvCharmDelta: contestIvDelta,
            patchMode: Boolean(run.patchMode),
          });
          const mon = w.enemyTeam[0];
          if (mon && !seen.has(mon.speciesId)) {
            seen.add(mon.speciesId);
            const effStats = getEffectiveSpeciesBaseStats(mon.speciesId, Boolean(run.patchMode));
            const effTypes = getEffectiveSpeciesTypes(mon.speciesId, Boolean(run.patchMode));
            const effBst = effStats
              ? effStats.hp + effStats.atk + effStats.def + effStats.spa + effStats.spd + effStats.spe
              : 400;
            const statBase = effStats?.[chosenStat.key] ?? 70;
            const ivVal = mon.ivs[chosenStat.key] ?? 15;
            const themeBonus = effTypes.includes(themeType) ? 65 : 0;
            const shinyBonus = mon.shiny ? 90 : 0;
            const score = Math.round(statBase * 2.5 + effBst * 0.4 + ivVal * 2 + themeBonus + shinyBonus);
            rawCandidates.push({
              id: `cc_${i}_${mon.uid}`,
              mon,
              bst: effBst,
              types: [...effTypes],
              score,
            });
          }
        }
        // Calibrated target: ALWAYS strictly <= topScore so the #1 candidate is guaranteed winnable!
        const sortedScores = rawCandidates.map((c) => c.score).sort((a, b) => b - a);
        const topScore = sortedScores[0] ?? 420;
        const midScore = sortedScores[1] ?? Math.max(200, topScore - 40);
        const targetScore = Math.min(topScore, Math.max(midScore + 1, Math.round((topScore + midScore) / 2)));
        const candidates: CatchingContestData['candidates'] = rawCandidates.map((c) => ({
          id: c.id,
          mon: c.mon,
          bst: c.bst,
          types: c.types,
        }));
        const catchingContest: CatchingContestData = {
          themeType,
          scoringStat: chosenStat.key,
          scoringStatZh: chosenStat.zh,
          targetScore,
          contestBalls: 3,
          candidates,
        };
        const fieldState: CatchingContestFieldState = {
          ballsRemaining: catchingContest.contestBalls,
          berriesRemaining: 1,
          roamingCandidateIds: candidates.map((c) => c.id),
          fledCandidateIds: [],
          alertByCandidateId: {},
          berryCalmedIds: [],
        };
        savedContest = { data: catchingContest, fieldState };
        run.catchingContestByNode = { ...(run.catchingContestByNode ?? {}), [node.id]: savedContest };
        store.saveRun(run);
      } else if (!savedContest.fieldState) {
        savedContest.fieldState = {
          ballsRemaining: savedContest.data.contestBalls,
          berriesRemaining: 1,
          roamingCandidateIds: savedContest.data.candidates.map((c) => c.id),
          fledCandidateIds: [],
          alertByCandidateId: {},
          berryCalmedIds: [],
        };
        store.saveRun(run);
      }
      const resp: EnterNodeResponse = {
        node,
        roomType: node.roomType,
        updatedRun: run,
        catchingContest: savedContest.data,
        contestCheckpointVersion: 1,
        ...(savedContest.settledResult ? { catchingContestSettled: savedContest.settledResult } : {}),
      };
      return resp;
    }

    if (node.roomType === 'BOSS' || node.roomType === 'MINIBOSS' || node.roomType === 'BATTLE_SIM') {
      const effectiveSeed =
        node.roomType === 'BOSS' ? `${run.seed}-s${run.stage}-boss-scout` : nodeSeed;
      const effectiveDoubles =
        node.roomType === 'BATTLE_SIM' ? run.battleFormat === 'DOUBLES' : isDoubles;

      if (node.roomType === 'BATTLE_SIM') {
        let simState = run.battleSimStateByNode?.[node.id];
        if (!simState) {
          const trEnc = generateTrainerEncounter({
            seed: effectiveSeed,
            pokedexVariant: run.pokedexVariant,
            evilTeamId: run.evilTeamId,
            stage: run.stage,
            levelCap: run.levelCap,
            diffBonus,
            difficulty: run.difficulty,
            roomType: 'BATTLE_SIM',
            doubles: effectiveDoubles,
            patchMode: Boolean(run.patchMode),
          });
          const rentalParty = generateRentalParty(
            nodeSeed,
            run.pokedexVariant,
            run.levelCap,
            3,
            run.stage,
            effectiveDoubles,
            Boolean(run.patchMode)
          );
          const prizeItem = pickStageHeldItem(Math.min(13, run.stage + 2), `${nodeSeed}-sim-reward`);
          simState = {
            rentalParty,
            enemyTeam: trEnc.enemyTeam,
            enemyName: trEnc.enemyName,
            trainerSprite: trEnc.trainerSprite,
            itemPrizeId: prizeItem?.id ?? 'leftovers',
            itemPrizeNameZh: prizeItem?.nameZh ?? '吃剩的东西',
          };
          run.battleSimStateByNode = { ...(run.battleSimStateByNode ?? {}), [node.id]: simState };
          store.saveRun(run);
        }
        const wagerPreview: BattleSimWagerPreview = {
          moneyWin: 2000 + run.stage * 300,
          moneyLosePct: 40,
          ivWinDelta: 8,
          ivLoseDelta: 6,
          itemPrizeId: simState.itemPrizeId,
          itemPrizeNameZh: simState.itemPrizeNameZh,
          itemWinBonusMoney: 400,
          itemLoseCount: 2,
        };
        const resp: EnterNodeResponse = {
          node,
          roomType: node.roomType,
          updatedRun: run,
          encounter: {
            kind: 'TRAINER',
            enemyName: simState.enemyName,
            enemyTeam: simState.enemyTeam,
            doubles: effectiveDoubles,
            trainerSprite: simState.trainerSprite,
            rentalParty: simState.rentalParty,
            battleSimWagerPreview: wagerPreview,
          },
        };
        return resp;
      }

      // Authentic GBA (rogue_controller.c:5373): entering BOSS room immediately clears currentLevelOffset so soft cap == hard cap
      if (node.roomType === 'BOSS' && (run.levelOffset !== 0 || run.softLevelCap !== run.levelCap)) {
        run.levelOffset = 0;
        run.softLevelCap = run.levelCap;
        store.saveRun(run);
      }

      const trEnc =
        node.roomType === 'BOSS'
          ? buildStageBossEncounter(run, diffBonus, effectiveDoubles)
          : generateTrainerEncounter({
              seed: effectiveSeed,
              pokedexVariant: run.pokedexVariant,
              evilTeamId: run.evilTeamId,
              teamBossTrainerId: run.teamBossTrainerId,
              rivalTrainerId: run.rivalTrainerId,
              rivalBaseSpeciesIds: run.rivalBaseSpeciesIds,
              rivalHasShiny: run.rivalHasShiny,
              stage: run.stage,
              levelCap: run.levelCap,
              diffBonus,
              difficulty: run.difficulty,
              roomType: 'RIVAL',
              doubles: effectiveDoubles,
              patchMode: Boolean(run.patchMode),
            });

      if (node.roomType === 'BOSS' || node.roomType === 'MINIBOSS') {
        equipEnemyGimmickGear(trEnc.enemyTeam, run, trEnc.specialtyType);
      }

      const bossIntel = node.roomType === 'BOSS' ? run.signIntelBought?.[`s${run.stage}`] : undefined;
      const bossScouted = Boolean(bossIntel?.lead || bossIntel?.ace);
      const resp: EnterNodeResponse = {
        node,
        roomType: node.roomType,
        ...(node.roomType === 'BOSS' ? { updatedRun: run } : {}),
        encounter: {
          kind: node.roomType === 'MINIBOSS' ? 'BOSS' : trEnc.kind,
          enemyName:
            node.roomType === 'MINIBOSS'
              ? `劲敌强敌 · ${trEnc.enemyName.replace(/^劲敌 · /, '')}`
              : node.roomType === 'BOSS' && !bossScouted
                ? buildMaskedStageBossName(run.stage)
                : trEnc.enemyName,
          ...(node.roomType === 'BOSS' && !bossScouted ? { battleEnemyName: trEnc.enemyName } : {}),
          enemyTeam: trEnc.enemyTeam,
          doubles: effectiveDoubles,
          trainerSprite: trEnc.trainerSprite,
          specialtyType: trEnc.specialtyType,
          trainerPokeballSlug: trEnc.trainerPokeballSlug,
          initialWeather: trEnc.initialWeather,
          initialTerrain: trEnc.initialTerrain,
          weatherLabelZh: trEnc.weatherLabelZh,
        },
      };
      return resp;
    }

    if (node.roomType === 'HONEY_TREE') {
      // Single-tree persistent encounter lock (NO cross-tree carry-over, ZERO F5 shiny reroll, ZERO refresh shiny loss!)
      let locked = run.honeyTreeEncounterByNode?.[node.id];
      if (!locked) {
        const honeyLockedUniqueId = run.assignedUniqueSignalByNode?.[node.id];
        const honeyEnc = generateWildEncounter({
          seed: `${nodeSeed}-honey-natural`,
          pokedexVariant: run.pokedexVariant,
          stage: run.stage,
          levelCap: run.levelCap,
          softLevelCap: run.softLevelCap ?? run.levelCap,
          diffBonus,
          roomType: 'HONEY_TREE',
          doubles: false,
          shinyCharm: false,
          shinyResearch: hasShinyResearch,
          cardShinyMult: run.cardShinyMult,
          wildChain: run.wildChain,
          wildIvFloorBonus: getWildIvFloorBonus(profile?.hubUpgrades) + (getCharacterCardById(run.equippedCardId || profile?.equippedCardId || 'brendan').wildIvFloorBonus ?? 0),
          wildIvCharmDelta: getWildIvCharmDelta(run.activeCharms, run.activeCurses),
          uniqueOffers: getRunAvailableUniqueOffers(run, node.id),
          uniqueSignals: getRunAvailableUniqueSignals(run, node.id),
          uniqueRollChance: honeyLockedUniqueId ? 1 : 0.35,
          seasonalUniqueOffer: getRunAvailableSeasonalUniqueOffer(run),
          seasonalUniqueRollChance:
            run.seasonalEventId === CHRISTMAS_EVENT_ID || run.assignedSeasonalUniqueNodeId === node.id ? 1 : 0.4,
          patchMode: Boolean(run.patchMode),
        });
        if (honeyEnc.triggeredUniqueSignalId) {
          markUniqueNodeAssigned(run, honeyEnc.triggeredUniqueSignalId, node.id);
        }
        if (honeyEnc.triggeredSeasonalUniqueId) {
          markSeasonalUniqueNodeAssigned(run, node.id);
        }
        locked = {
          mon: honeyEnc.enemyTeam[0],
          baitTypes: [],
          usedPaidBait: false,
        };
        run.honeyTreeEncounterByNode = { ...(run.honeyTreeEncounterByNode ?? {}), [node.id]: locked };
        store.saveRun(run);
      }
      const honeyTree: HoneyTreeData = {
        attractedMon: locked.mon,
        activeBaitType: locked.baitTypes[locked.baitTypes.length - 1],
        activeBaitTypes: locked.baitTypes,
        usedPaidBait: locked.usedPaidBait,
        singleCost: 600,
        dualCost: 1200,
      };
      const resp: EnterNodeResponse = {
        node,
        roomType: node.roomType,
        honeyTree,
      };
      return resp;
    }

    // Wild combat rooms: WILD_DEN, LEGENDARY (with persistent per-node legendary lock to prevent F5 reroll/consumption!)
    const isLegendRoom = node.roomType === 'LEGENDARY';
    let forcedLegendSpeciesId: string | undefined;
    if (isLegendRoom && run.legendarySpeciesIds && run.legendarySpeciesIds.length > 0) {
      const assignedMap = run.assignedLegendaryByNode ?? {};
      if (assignedMap[node.id]) {
        forcedLegendSpeciesId = assignedMap[node.id];
      } else {
        const usedSet = new Set(run.usedLegendarySpeciesIds ?? []);
        // Map scheduled legendary stage index directly so skipping early legends still gives a Box Legendary at E4/late stage!
        const schedIdx = run.schedule?.legendaryStages?.indexOf(run.stage) ?? -1;
        const preferredIdx =
          schedIdx >= 0 && schedIdx < run.legendarySpeciesIds.length
            ? schedIdx
            : run.stage >= 7 && run.legendarySpeciesIds.length > 2
              ? 2
              : 0;
        const preferredId = run.legendarySpeciesIds[preferredIdx];
        forcedLegendSpeciesId =
          preferredId && !usedSet.has(preferredId)
            ? preferredId
            : run.stage >= 7
              ? run.legendarySpeciesIds.find((id, idx) => !usedSet.has(id) && (idx === 2 || idx >= 4)) ??
                run.legendarySpeciesIds.find((id) => !usedSet.has(id))
              : run.legendarySpeciesIds.find((id) => !usedSet.has(id));
        if (forcedLegendSpeciesId) {
          run.assignedLegendaryByNode = { ...assignedMap, [node.id]: forcedLegendSpeciesId };
          run.usedLegendarySpeciesIds = [...(run.usedLegendarySpeciesIds ?? []), forcedLegendSpeciesId];
          store.saveRun(run);
        }
      }
    }
    const wildLockedUniqueId = run.assignedUniqueSignalByNode?.[node.id];
    const wildEnc = generateWildEncounter({
      seed: nodeSeed,
      pokedexVariant: run.pokedexVariant,
      stage: run.stage,
      levelCap: run.levelCap,
      softLevelCap: isLegendRoom ? run.levelCap : (run.softLevelCap ?? run.levelCap),
      diffBonus,
      roomType: node.roomType,
      subType: node.subType,
      forcedSpeciesId: forcedLegendSpeciesId,
      doubles: isLegendRoom ? false : isDoubles,
      shinyCharm: false,
      shinyResearch: hasShinyResearch,
      cardShinyMult: run.cardShinyMult,
      wildChain: isLegendRoom ? null : run.wildChain,
      wildIvFloorBonus: getWildIvFloorBonus(profile?.hubUpgrades) + (getCharacterCardById(run.equippedCardId || profile?.equippedCardId || 'brendan').wildIvFloorBonus ?? 0),
      wildIvCharmDelta: isLegendRoom ? 0 : getWildIvCharmDelta(run.activeCharms, run.activeCurses),
      uniqueOffers: isLegendRoom ? [] : getRunAvailableUniqueOffers(run, node.id),
      uniqueSignals: isLegendRoom ? [] : getRunAvailableUniqueSignals(run, node.id),
      uniqueRollChance: wildLockedUniqueId ? 1 : 0.45,
      seasonalUniqueOffer: isLegendRoom ? null : getRunAvailableSeasonalUniqueOffer(run),
      seasonalUniqueRollChance:
        run.seasonalEventId === CHRISTMAS_EVENT_ID || run.assignedSeasonalUniqueNodeId === node.id ? 1 : 0.5,
      patchMode: Boolean(run.patchMode),
    });
    if (wildEnc.triggeredUniqueSignalId) {
      markUniqueNodeAssigned(run, wildEnc.triggeredUniqueSignalId, node.id);
    }
    if (wildEnc.triggeredSeasonalUniqueId) {
      markSeasonalUniqueNodeAssigned(run, node.id);
    }

    const resp: EnterNodeResponse = {
      node,
      roomType: node.roomType,
      encounter: {
        kind: 'WILD',
        enemyName: wildEnc.enemyName,
        enemyTeam: wildEnc.enemyTeam,
        doubles: isLegendRoom ? false : isDoubles,
      },
    };
    return resp;
  }
);

// Authentic Emerald Rogue: Healing Flask (Challenge Frontier toggle — 3 charges per Reststop, 4 with Berry Field upgrade)
app.post<{ Params: { profileId: string } }>(
  '/api/runs/:profileId/use-flask',
  async (req, reply) => {
    const run = store.getActiveRun(req.params.profileId);
    if (!run || run.status !== 'ACTIVE') {
      return reply.code(404).send({ error: 'No active run' });
    }
    if (hasReservedBattle(run)) return reply.code(409).send({ error: contestConflict });
    if (isVictoryLapLocked(run)) {
      return reply.code(400).send({ error: '冠军连战期间锁定阵容，无法使用疗伤水壶' });
    }
    if (!run.healingFlaskEnabled) {
      return reply.code(400).send({ error: '尚未解锁疗伤水壶（请先在城镇「树果田」升级解锁）' });
    }
    const profileForFlask = store.get(req.params.profileId);
    const defaultFlaskMax = getMaxFlaskCharges(profileForFlask?.hubUpgrades);
    const charges = run.flaskCharges ?? defaultFlaskMax;
    if (charges <= 0) {
      return reply.code(400).send({ error: '疗伤水壶已空，前往培育/综合休息站自动补充' });
    }
    // Option A: Healing Flask heals living Pokémon only (never replaces Revive on fainted Pokémon)
    const needsHeal = run.party.some(
      (m) => m.currentHp > 0 && (m.currentHp < m.maxHp || Boolean(m.status) || m.moves.some((mv) => mv.pp < mv.maxPp))
    );
    if (!needsHeal) {
      return reply.code(400).send({ error: '存活队友均已处于满状态' });
    }
    run.flaskCharges = charges - 1;
    run.flaskMaxCharges = run.flaskMaxCharges ?? defaultFlaskMax;
    run.party = run.party.map((m) =>
      m.currentHp > 0
        ? {
            ...m,
            currentHp: m.maxHp,
            status: '',
            moves: m.moves.map((mv) => ({ ...mv, pp: mv.maxPp })),
          }
        : m
    );
    store.saveRun(run);
    return { ok: true, run };
  }
);

// Authentic Emerald Rogue: Reststop Randoman mystery trade (¥1,000 single swap OR FREE full-party swap!)
protectedPost<{
  Params: { profileId: string };
  Body: { nodeId: string; giveMonUid?: string; fullPartySwap?: boolean; offerMon?: RogueMonInstance };
}>(
  '/api/runs/:profileId/reststop-randoman-trade',
  (req, reply) => {
    const run = store.getActiveRun(req.params.profileId);
    if (!run || run.status !== 'ACTIVE') {
      return reply.code(404).send({ error: 'No active run' });
    }
    if (isVictoryLapLocked(run)) {
      return reply.code(400).send({ error: '冠军连战期间锁定阵容，禁止执行神秘交换' });
    }
    const { nodeId, giveMonUid, fullPartySwap } = req.body ?? {};
    if (!nodeId || (!fullPartySwap && !giveMonUid)) {
      return reply.code(400).send({ error: '参数不完整' });
    }
    const node = run.nodes.find((n) => n.id === nodeId);
    if (
      !node ||
      node.roomType !== 'RESTSTOP' ||
      run.completedNodeIds.includes(node.id) ||
      run.activeNodeId !== node.id
    ) {
      return reply.code(400).send({ error: '当前不在有效的未完成休息站节点' });
    }
    if (run.randomanUsedNodes?.includes(nodeId)) {
      return reply.code(400).send({ error: '本休息站已完成过神秘人交换' });
    }

    const profile = store.get(req.params.profileId);
    const nodeSeed = getStaticNodeSeed(run, node);
    if (!isReststopRandomanPresent(node, nodeSeed)) {
      return reply.code(400).send({ error: '本休息站未出现神秘交易人' });
    }
    const isNurseStop = node.subType === 'DAYCARE' || node.subType === 'FULL';

    if (fullPartySwap) {
      // Authentic GBA (Rogue_Encounter_RestStop/scripts.pory:21-115): FREE full-party random swap preserving held items!
      const nextParty: RogueMonInstance[] = [];
      const seenSpecies = new Set<string>();
      const speciesClause = Boolean(run.activeCurses?.includes('curse_species_clause'));
      for (let i = 0; i < run.party.length; i++) {
        const oldMon = run.party[i];
        let offer: RogueMonInstance | undefined;
        for (let attempt = 0; attempt < 6; attempt++) {
          const randEnc = generateWildEncounter({
            seed: `${nodeSeed}-randoman-full-${i}${attempt > 0 ? `-r${attempt}` : ''}`,
            pokedexVariant: run.pokedexVariant,
            stage: run.stage,
            levelCap: run.levelCap,
            diffBonus: 0,
            roomType: 'ROUTE',
            doubles: false,
            shinyCharm: false,
            shinyResearch: hasHubUpgrade(profile?.hubUpgrades, 'town_lab_shiny_research'),
            cardShinyMult: run.cardShinyMult,
            wildIvFloorBonus: getWildIvFloorBonus(profile?.hubUpgrades) + (getCharacterCardById(run.equippedCardId || profile?.equippedCardId || 'brendan').wildIvFloorBonus ?? 0),
            patchMode: Boolean(run.patchMode),
          });
          const cand = randEnc.enemyTeam[0];
          if (cand && (!speciesClause || !seenSpecies.has(cand.speciesId))) {
            offer = cand;
            break;
          }
        }
        if (!offer) continue;
        seenSpecies.add(offer.speciesId);
        const fresh = createRogueMon({
          speciesId: offer.speciesId,
          level: Math.max(8, oldMon.level),
          shiny: Boolean(offer.shiny),
          minIv: 14,
          item: oldMon.item || undefined,
          rng: createEncounterRng(`${nodeSeed}-randoman-full-recv-${i}-${offer.speciesId}`),
          patchMode: Boolean(run.patchMode),
        });
        if (!isNurseStop && oldMon.currentHp <= 0) {
          fresh.currentHp = 0;
        }
        nextParty.push(fresh);
      }
      if (nextParty.length > 0) run.party = nextParty;
      run.randomanUsedNodes = [...(run.randomanUsedNodes ?? []), nodeId];
      store.saveRun(run);
      return { ok: true, run, fullPartySwapped: true };
    }

    const tradeFee = 1000;
    if (run.money < tradeFee) {
      return reply.code(400).send({ error: `资金不足（神秘人单只交换需 ₽${tradeFee}）` });
    }
    const idx = run.party.findIndex((m) => m.uid === giveMonUid);
    if (idx < 0) return reply.code(404).send({ error: '未找到指定宝可梦' });
    if (!isNurseStop && run.party[idx].currentHp <= 0) {
      return reply.code(400).send({ error: '无护士站点的休息站无法交换濒死宝可梦' });
    }

    const speciesClauseActive = Boolean(run.activeCurses?.includes('curse_species_clause'));
    const otherPartyLineages = new Set(
      run.party.filter((_, i) => i !== idx).map((m) => getBaseEggSpeciesId(m.speciesId))
    );
    const otherPartySpecies = new Set(
      run.party.filter((_, i) => i !== idx).map((m) => m.speciesId)
    );
    let verifiedOffer: RogueMonInstance | undefined;
    for (let attempt = 0; attempt < 6; attempt++) {
      const randEnc = generateWildEncounter({
        seed: attempt === 0 ? `${nodeSeed}-reststop-randoman` : `${nodeSeed}-reststop-randoman-r${attempt}`,
        pokedexVariant: run.pokedexVariant,
        stage: run.stage,
        levelCap: run.levelCap,
        diffBonus: 0,
        roomType: 'ROUTE',
        doubles: false,
        shinyCharm: false,
        shinyResearch: hasHubUpgrade(profile?.hubUpgrades, 'town_lab_shiny_research'),
        cardShinyMult: run.cardShinyMult,
        wildIvFloorBonus: getWildIvFloorBonus(profile?.hubUpgrades) + (getCharacterCardById(run.equippedCardId || profile?.equippedCardId || 'brendan').wildIvFloorBonus ?? 0),
        patchMode: Boolean(run.patchMode),
      });
      const candidate = randEnc.enemyTeam[0];
      if (!candidate) continue;
      if (
        speciesClauseActive &&
        (otherPartySpecies.has(candidate.speciesId) ||
          otherPartyLineages.has(getBaseEggSpeciesId(candidate.speciesId)))
      ) {
        continue;
      }
      verifiedOffer = candidate;
      break;
    }
    if (!verifiedOffer) {
      return reply.code(400).send({ error: '【同种限制】生效中，暂未匹配到非重复宝可梦' });
    }

    // Preserve exact previewed offer stats (IVs/nature/ability/shiny/moves) + held item
    const preservedItem = run.party[idx]?.item || undefined;
    const received: RogueMonInstance = {
      ...structuredClone(verifiedOffer),
      item: preservedItem ?? verifiedOffer.item,
    };
    run.party[idx] = received;
    run.money -= tradeFee;
    run.stats.totalMoneySpent = (run.stats.totalMoneySpent ?? 0) + tradeFee;
    run.stats.reststopMoneySpent = (run.stats.reststopMoneySpent ?? 0) + tradeFee;
    run.randomanUsedNodes = [...(run.randomanUsedNodes ?? []), nodeId];
    store.saveRun(run);
    return { ok: true, run, received };
  }
);

// Single-tree Paid Precision Honey Tree Bait (₽600 for 1 type, ₽1200 for 2-type intersection; locked per node!)
protectedPost<{ Params: { profileId: string }; Body: { nodeId: string; targetTypes?: string[]; targetType?: string } }>(
  '/api/runs/:profileId/honey-tree-bait',
  (req, reply) => {
    const run = store.getActiveRun(req.params.profileId);
    if (!run || run.status !== 'ACTIVE') {
      return reply.code(404).send({ error: 'No active run' });
    }
    if (isVictoryLapLocked(run)) {
      return reply.code(400).send({ error: '冠军连战期间禁止操作甜蜜树' });
    }
    const { nodeId, targetTypes, targetType } = req.body ?? {};
    const node = run.nodes.find((n) => n.id === nodeId && n.roomType === 'HONEY_TREE');
    if (
      !node ||
      run.completedNodeIds.includes(node.id) ||
      run.activeNodeId !== node.id
    ) {
      return reply.code(400).send({ error: '请先进入当前甜蜜树节点再进行涂抹' });
    }

    const existingEntry = run.honeyTreeEncounterByNode?.[nodeId];
    if (existingEntry?.usedPaidBait || run.honeyBaitAttractedNodes?.includes(nodeId)) {
      return reply.code(400).send({ error: '本棵甜蜜树已完成精准涂抹，无法重复刷取' });
    }

    const rawTypes = Array.isArray(targetTypes) && targetTypes.length > 0
      ? targetTypes
      : targetType
        ? [targetType]
        : [];
    const cleanTypes = Array.from(
      new Set(rawTypes.filter((t): t is string => typeof t === 'string' && VALID_POKE_TYPES.has(t)))
    ).slice(0, 2);
    if (cleanTypes.length === 0) {
      return reply.code(400).send({ error: '请选择有效的宝可梦属性方块' });
    }
    const cost = cleanTypes.length >= 2 ? 1200 : 600;
    if (run.money < cost) {
      return reply.code(400).send({ error: `资金不足（涂抹 ${cleanTypes.length} 种属性需要 ₽${cost}）` });
    }

    const profile = store.get(req.params.profileId);
    const curseLvlBonus = run.activeCurses?.includes('curse_wild_tough') ? 2 : 0;
    const diffBonus =
      (run.difficulty === 'EASY' ? -2 : run.difficulty === 'BRUTAL' ? 2 : 0) +
      curseLvlBonus;
    run.money -= cost;
    run.stats.totalMoneySpent = (run.stats.totalMoneySpent ?? 0) + cost;
    run.honeyBaitRollCount = (run.honeyBaitRollCount ?? 0) + 1;
    // Clear any previously locked natural Unique signal so paid bait rolls cleanly against the chosen types
    if (run.assignedUniqueSignalByNode?.[nodeId]) {
      delete run.assignedUniqueSignalByNode[nodeId];
    }
    const wEnc = generateWildEncounter({
      seed: `${run.seed}-${nodeId}-honey-paid-${cleanTypes.join('-')}-n${run.honeyBaitRollCount}`,
      pokedexVariant: run.pokedexVariant,
      stage: run.stage,
      levelCap: run.levelCap,
      softLevelCap: run.softLevelCap ?? run.levelCap,
      diffBonus,
      roomType: 'HONEY_TREE',
      routeTypeHint: cleanTypes[cleanTypes.length - 1],
      routeTypeHints: cleanTypes,
      honeyPaidBait: true,
      doubles: false,
      shinyCharm: false,
      shinyResearch: hasHubUpgrade(profile?.hubUpgrades, 'town_lab_shiny_research'),
      cardShinyMult: run.cardShinyMult,
      wildChain: run.wildChain,
      wildIvFloorBonus: getWildIvFloorBonus(profile?.hubUpgrades) + (getCharacterCardById(run.equippedCardId || profile?.equippedCardId || 'brendan').wildIvFloorBonus ?? 0),
      wildIvCharmDelta: getWildIvCharmDelta(run.activeCharms, run.activeCurses),
      uniqueOffers: getRunAvailableUniqueOffers(run, nodeId),
      uniqueSignals: getRunAvailableUniqueSignals(run, nodeId),
      uniqueRollChance: 0.4,
      seasonalUniqueOffer: getRunAvailableSeasonalUniqueOffer(run),
      seasonalUniqueRollChance:
        run.seasonalEventId === CHRISTMAS_EVENT_ID || run.assignedSeasonalUniqueNodeId === nodeId ? 1 : 0.45,
      patchMode: Boolean(run.patchMode),
    });
    if (wEnc.triggeredUniqueSignalId) {
      markUniqueNodeAssigned(run, wEnc.triggeredUniqueSignalId, nodeId);
    }
    if (wEnc.triggeredSeasonalUniqueId) {
      markSeasonalUniqueNodeAssigned(run, nodeId);
    }
    const attractedMon = wEnc.enemyTeam[0];
    run.honeyTreeEncounterByNode = {
      ...(run.honeyTreeEncounterByNode ?? {}),
      [nodeId]: {
        mon: attractedMon,
        baitTypes: cleanTypes,
        usedPaidBait: true,
      },
    };
    run.honeyBaitAttractedNodes = [...(run.honeyBaitAttractedNodes ?? []), nodeId];
    store.saveRun(run);
    return {
      ok: true,
      run,
      attractedMon,
      activeBaitTypes: cleanTypes,
      usedPaidBait: true,
      cost,
    };
  }
);

const GAMESHOW_THEMES_LIST: readonly GameshowTheme[] = ['silhouette', 'cry', 'stat', 'ability'];
const NON_AUDIO_GAMESHOW_THEMES: readonly GameshowTheme[] = ['silhouette', 'stat', 'ability'];
const STAT_GAMESHOW_MODES = new Set(['bst', 'spe', 'atk', 'spa', 'def', 'hp']);

function pickRandomGameshowTheme(nodeSeed: string): GameshowTheme {
  return GAMESHOW_THEMES_LIST[hashSeed(`${nodeSeed}-gs-theme`) % GAMESHOW_THEMES_LIST.length];
}

function buildGameshowSessionView(
  run: RunState,
  nodeSeed: string,
  saved: NonNullable<RunState['gameshowSessionByNode']>[string]
): GameshowSessionView {
  const theme = saved.selectedTheme ?? pickRandomGameshowTheme(nodeSeed);
  let currentRoundData: GameshowRoundData | undefined;
  if (saved.status === 'playing') {
    const suite = generateGameshowQuizSuite(nodeSeed, run.pokedexVariant, 3, theme, Boolean(run.patchMode));
    const idx = Math.max(0, Math.min(2, saved.currentRound));
    const q = suite[idx];
    if (q) {
      const isStat = STAT_GAMESHOW_MODES.has(q.mode);
      currentRoundData = {
        roundIndex: idx,
        mode: q.mode,
        promptSpeciesId: q.promptSpeciesId,
        promptDexNum: q.promptDexNum,
        promptAbilityNameZh: q.promptAbilityNameZh,
        // Keep prizes hidden before answering!
        rewardMoney: 0,
        prizeSummaryZh: '',
        bonusHeldItem: idx === 2,
        title: q.title,
        desc: q.desc,
        // Never send answer keys, and strip speciesId/dexNum/types from hidden-answer modes
        options: q.options.map((o) =>
          isStat
            ? { id: o.id, label: o.label, speciesId: o.speciesId, dexNum: o.dexNum }
            : { id: o.id, label: o.label }
        ),
      };
    }
  }

  // Reveal actual rolled prize ONLY after winning a round (never spoil un-won tiers!)
  let currentPrizeZh = '';
  let nextPrizeZh: string | undefined;
  if (saved.status === 'won_round' || saved.status === 'won_all') {
    const tier = Math.max(1, Math.min(3, saved.wins)) as 1 | 2 | 3;
    currentPrizeZh = rollGameshowPrizeTier(run, nodeSeed, tier).summaryZh;
    if (saved.status === 'won_round' && saved.wins < 3) {
      nextPrizeZh = saved.wins === 1 ? '2胜随机奖励' : '3胜大满贯奖励';
    }
  } else if (saved.status === 'lost') {
    currentPrizeZh = '₽150 安慰奖';
  }

  return {
    selectedTheme: theme,
    ...(saved.swappedAudioOnce ? { swappedAudioOnce: true } : {}),
    currentRound: saved.currentRound,
    wins: saved.wins,
    status: saved.status,
    currentPrizeZh,
    ...(nextPrizeZh ? { nextPrizeZh } : {}),
    ...(currentRoundData ? { currentRoundData } : {}),
    lastResult: saved.lastResult,
  };
}

// Server-authoritative Gameshow state machine: random theme -> answer -> advance (prevents peeking & F5 rollback)
protectedPost<{
  Params: { profileId: string };
  Body: {
    nodeId: string;
    action?: 'answer' | 'advance' | 'swap_audio_theme';
    optionId?: string;
  };
}>(
  '/api/runs/:profileId/gameshow-answer',
  (req, reply) => {
    const run = store.getActiveRun(req.params.profileId);
    if (!run || run.status !== 'ACTIVE') {
      return reply.code(404).send({ error: 'No active run' });
    }
    if (isVictoryLapLocked(run)) {
      return reply.code(400).send({ error: '冠军连战期间禁止操作问答' });
    }
    const { nodeId, action, optionId } = req.body ?? {};
    const node = run.nodes.find((n) => n.id === nodeId && n.roomType === 'GAMESHOW');
    if (
      !node ||
      run.completedNodeIds.includes(node.id) ||
      run.activeNodeId !== node.id
    ) {
      return reply.code(400).send({ error: '请先进入当前问答节点再操作' });
    }

    const nodeSeed = getStaticNodeSeed(run, node);
    const existing = run.gameshowSessionByNode?.[nodeId];
    const session = existing ?? {
      selectedTheme: pickRandomGameshowTheme(nodeSeed),
      currentRound: 0,
      wins: 0,
      status: 'playing' as GameshowSessionStatus,
    };
    const resolvedAction: 'answer' | 'advance' | 'swap_audio_theme' = action ?? 'answer';

    if (resolvedAction === 'swap_audio_theme') {
      if (session.swappedAudioOnce && session.status === 'playing' && session.currentRound === 0 && !session.lastResult) {
        return { ok: true, run, session: buildGameshowSessionView(run, nodeSeed, session) };
      }
      if (
        session.status !== 'playing' ||
        session.selectedTheme !== 'cry' ||
        session.currentRound !== 0 ||
        session.wins !== 0 ||
        session.lastResult ||
        session.swappedAudioOnce
      ) {
        return reply.code(400).send({ error: '当前状态无法更换题型' });
      }
      const nextTheme =
        NON_AUDIO_GAMESHOW_THEMES[hashSeed(`${nodeSeed}-gs-noaudio`) % NON_AUDIO_GAMESHOW_THEMES.length];
      const nextSession = {
        selectedTheme: nextTheme,
        swappedAudioOnce: true,
        currentRound: 0,
        wins: 0,
        status: 'playing' as const,
      };
      run.gameshowSessionByNode = { ...(run.gameshowSessionByNode ?? {}), [nodeId]: nextSession };
      store.saveRun(run);
      return { ok: true, run, session: buildGameshowSessionView(run, nodeSeed, nextSession) };
    }

    if (resolvedAction === 'advance') {
      if (
        session.status === 'playing' &&
        session.wins > 0 &&
        session.currentRound === Math.min(2, session.wins) &&
        !session.lastResult
      ) {
        return { ok: true, run, session: buildGameshowSessionView(run, nodeSeed, session) };
      }
      if (session.status !== 'won_round' || session.wins >= 3) {
        return reply.code(400).send({ error: '当前状态无法继续加码' });
      }
      const nextSession = {
        selectedTheme: session.selectedTheme ?? pickRandomGameshowTheme(nodeSeed),
        ...(session.swappedAudioOnce ? { swappedAudioOnce: true } : {}),
        currentRound: Math.min(2, session.wins),
        wins: session.wins,
        status: 'playing' as const,
      };
      run.gameshowSessionByNode = { ...(run.gameshowSessionByNode ?? {}), [nodeId]: nextSession };
      store.saveRun(run);
      return { ok: true, run, session: buildGameshowSessionView(run, nodeSeed, nextSession) };
    }

    if (session.status === 'lost' || session.status === 'won_all' || session.status === 'claimed') {
      return reply.code(400).send({ error: '本场问答已结束，请领奖离开' });
    }

    // Idempotent duplicate-click / retry protection: re-sending previous round's picked option returns cached result
    if (
      session.status === 'won_round' &&
      session.lastResult &&
      typeof optionId === 'string' &&
      optionId === session.lastResult.pickedId
    ) {
      const cachedView = buildGameshowSessionView(run, nodeSeed, session);
      return { ok: true, run, session: cachedView, feedback: session.lastResult };
    }
    if (session.status !== 'playing') {
      return reply.code(400).send({ error: '请先选择收奖或继续加码' });
    }

    const activeTheme = session.selectedTheme ?? pickRandomGameshowTheme(nodeSeed);
    const suite = generateGameshowQuizSuite(nodeSeed, run.pokedexVariant, 3, activeTheme, Boolean(run.patchMode));
    const activeRoundIdx = session.currentRound;
    const q = suite[activeRoundIdx];
    if (!q) return reply.code(400).send({ error: '无效的题目轮次' });
    if (typeof optionId !== 'string' || !q.options.some((o) => o.id === optionId)) {
      return reply.code(400).send({ error: '无效的选项 ID，请重新选择' });
    }

    const correct = optionId === q.correctOptionId;
    const feedback = {
      roundIndex: activeRoundIdx,
      correct,
      pickedId: optionId,
      correctId: q.correctOptionId,
      correctLabel: q.correctLabel,
      correctSpeciesId: q.correctSpeciesId,
      correctDexNum: q.correctDexNum,
      details: q.details,
    };

    const nextWins = correct ? session.wins + 1 : 0;
    const nextStatus: 'won_round' | 'won_all' | 'lost' = !correct
      ? 'lost'
      : nextWins >= 3
        ? 'won_all'
        : 'won_round';
    const nextSession = {
      selectedTheme: activeTheme,
      ...(session.swappedAudioOnce ? { swappedAudioOnce: true } : {}),
      currentRound: correct ? Math.min(2, activeRoundIdx + 1) : activeRoundIdx,
      wins: nextWins,
      status: nextStatus,
      lastResult: feedback,
    };
    run.gameshowSessionByNode = { ...(run.gameshowSessionByNode ?? {}), [nodeId]: nextSession };
    store.saveRun(run);

    const sessionView = buildGameshowSessionView(run, nodeSeed, nextSession);
    return { ok: true, run, session: sessionView, feedback };
  }
);

// Authentic Emerald Rogue: Sign progressive paid Boss intel (Lead ₽300 / Ace ₽500) + persistent Boss Foyer display
protectedPost<{ Params: { profileId: string }; Body: { target: 'lead' | 'ace' } }>(
  '/api/runs/:profileId/sign-buy-intel',
  (req, reply) => {
    const run = store.getActiveRun(req.params.profileId);
    if (!run || run.status !== 'ACTIVE') {
      return reply.code(404).send({ error: 'No active run' });
    }
    if (isVictoryLapLocked(run)) {
      return reply.code(400).send({ error: '冠军连战期间无法购买路标情报' });
    }
    const hasActiveSignNode = run.nodes.some(
      (n) =>
        n.roomType === 'SIGN' &&
        !run.completedNodeIds.includes(n.id) &&
        run.activeNodeId === n.id
    );
    if (!hasActiveSignNode) {
      return reply.code(400).send({ error: '请先进入当前路标节点再购买情报' });
    }
    const target = req.body?.target;
    if (target !== 'lead' && target !== 'ace') {
      return reply.code(400).send({ error: '无效的情报类型' });
    }
    const curseLvlBonus = run.activeCurses?.includes('curse_wild_tough') ? 2 : 0;
    const diffBonus =
      (run.difficulty === 'EASY' ? -2 : run.difficulty === 'BRUTAL' ? 2 : 0) +
      curseLvlBonus;
    const bossDoubles = run.battleFormat === 'DOUBLES' && run.party.filter((m) => m.currentHp > 0).length >= 2;
    const bossPreview = buildStageBossEncounter(run, diffBonus, bossDoubles);
    const intelKey = `s${run.stage}`;
    const existing = run.signIntelBought?.[intelKey] ?? {};
    if ((target === 'lead' && existing.lead) || (target === 'ace' && existing.ace)) {
      return { ok: true, run, intel: existing, trainerSprite: bossPreview.trainerSprite };
    }
    const cost = target === 'lead' ? 300 : 500;
    if (run.money < cost) {
      return reply.code(400).send({ error: `资金不足（需要 ₽${cost}）` });
    }
    const lead = bossPreview.enemyTeam[0];
    const leadDex = lead ? getDexSpeciesById(lead.speciesId) : undefined;
    const ace = bossPreview.enemyTeam[bossPreview.enemyTeam.length - 1] ?? bossPreview.enemyTeam[0];
    const aceDex = getDexSpeciesById(ace.speciesId);

    run.money -= cost;
    run.stats.totalMoneySpent = (run.stats.totalMoneySpent ?? 0) + cost;
    const updatedIntel = {
      ...existing,
      [target]: true,
      stageLabel: buildStageLabelZh(run.stage),
      bossName: bossPreview.enemyName,
      specialtyType: bossPreview.specialtyType,
      weatherLabelZh: bossPreview.weatherLabelZh,
      teamSize: bossPreview.enemyTeam.length,
      ...(target === 'lead' && lead
        ? {
            leadMon: {
              speciesId: lead.speciesId,
              dexNum: lead.dexNum,
              name: lead.name,
              level: lead.level,
              types: leadDex?.types ? [...leadDex.types] : [],
            },
          }
        : {}),
      ...(target === 'ace' && ace
        ? {
            aceMon: {
              speciesId: ace.speciesId,
              dexNum: ace.dexNum,
              name: ace.name,
              level: ace.level,
              types: aceDex?.types ? [...aceDex.types] : [],
            },
          }
        : {}),
    };
    run.signIntelBought = {
      ...(run.signIntelBought ?? {}),
      [intelKey]: updatedIntel,
    };
    store.saveRun(run);
    return {
      ok: true,
      run,
      intel: updatedIntel,
      trainerSprite: bossPreview.trainerSprite,
    };
  }
);

// Authentic Emerald Rogue: Boss Foyer optional paid living-party heal (₽500, Lillie 75% discount -> ₽375)
protectedPost<{ Params: { profileId: string } }>(
  '/api/runs/:profileId/boss-prep-heal',
  (req, reply) => {
    const run = store.getActiveRun(req.params.profileId);
    if (!run || run.status !== 'ACTIVE') {
      return reply.code(404).send({ error: 'No active run' });
    }
    if (isVictoryLapLocked(run)) {
      return reply.code(400).send({ error: '冠军连战期间禁止使用战前治疗服务' });
    }
    const selectableNow = getSelectableNodeIds(run);
    const hasActiveBoss = run.nodes.some(
      (n) =>
        n.roomType === 'BOSS' &&
        !run.completedNodeIds.includes(n.id) &&
        (run.activeNodeId === n.id || selectableNow.includes(n.id))
    );
    if (!hasActiveBoss) {
      return reply.code(400).send({ error: '战前付费恢复仅可在道馆/四天王/冠军备战厅使用' });
    }
    const needsHeal = run.party.some(
      (m) => m.currentHp > 0 && (m.currentHp < m.maxHp || Boolean(m.status) || m.moves.some((mv) => mv.pp < mv.maxPp))
    );
    if (!needsHeal) {
      return reply.code(400).send({ error: '存活队友均已处于满状态' });
    }
    const profile = store.get(req.params.profileId);
    const equippedCard = getCharacterCardById(run.equippedCardId || profile?.equippedCardId || 'brendan');
    const healMult = equippedCard.reststopHealDiscountMult ?? 1.0;
    const cost = Math.max(50, Math.round(500 * healMult));
    if (run.money < cost) {
      return reply.code(400).send({ error: `资金不足（需要 ₽${cost}）` });
    }
    run.money -= cost;
    run.stats.totalMoneySpent = (run.stats.totalMoneySpent ?? 0) + cost;
    run.party = run.party.map((m) =>
      m.currentHp > 0
        ? {
            ...m,
            currentHp: m.maxHp,
            status: '',
            moves: m.moves.map((mv) => ({ ...mv, pp: mv.maxPp })),
          }
        : m
    );
    store.saveRun(run);
    return { ok: true, run, cost };
  }
);

protectedPost<{ Params: { profileId: string }; Body: { nodeId: string; targetType: string } }>(
  '/api/runs/:profileId/route-reroll-wild',
  (req, reply) => {
    const run = store.getActiveRun(req.params.profileId);
    if (!run || run.status !== 'ACTIVE') {
      return reply.code(404).send({ error: 'No active run' });
    }
    if (isVictoryLapLocked(run)) {
      return reply.code(400).send({ error: '冠军连战期间禁止路线诱饵操作' });
    }
    const { nodeId, targetType } = req.body ?? {};
    const node = run.nodes.find((n) => n.id === nodeId && n.roomType === 'ROUTE');
    if (
      !node ||
      run.completedNodeIds.includes(node.id) ||
      run.activeNodeId !== node.id
    ) {
      return reply.code(400).send({ error: '请先进入当前路线节点再投放诱饵' });
    }
    if (!targetType || !VALID_POKE_TYPES.has(targetType)) {
      return reply.code(400).send({ error: '请选择有效的属性诱饵' });
    }
    const cost = 150;
    if (run.money < cost) {
      return reply.code(400).send({ error: `资金不足（投放属性诱饵需 ₽${cost}）` });
    }
    const nextRollCount = (run.routeRerollCount ?? 0) + 1;
    const rerollSeed = `${run.seed}-${nodeId}-reroll-${targetType}-n${nextRollCount}`;
    const profile = store.get(req.params.profileId);
    const wEnc = generateWildEncounter({
      seed: rerollSeed,
      pokedexVariant: run.pokedexVariant,
      stage: run.stage,
      levelCap: run.levelCap,
      softLevelCap: run.softLevelCap ?? run.levelCap,
      diffBonus: 0,
      roomType: 'ROUTE',
      routeTypeHint: targetType,
      doubles: false,
      shinyCharm: false,
      shinyResearch: hasHubUpgrade(profile?.hubUpgrades, 'town_lab_shiny_research'),
      cardShinyMult: run.cardShinyMult,
      wildChain: run.wildChain,
      wildIvFloorBonus: getWildIvFloorBonus(profile?.hubUpgrades) + (getCharacterCardById(run.equippedCardId || profile?.equippedCardId || 'brendan').wildIvFloorBonus ?? 0),
      wildIvCharmDelta: getWildIvCharmDelta(run.activeCharms, run.activeCurses),
      patchMode: Boolean(run.patchMode),
    });
    const mon = wEnc.enemyTeam[0];
    if (!mon) return reply.code(500).send({ error: '生成定向野生宝可梦失败' });

    run.routeRerollCount = nextRollCount;
    run.money -= cost;
    run.stats.totalMoneySpent = (run.stats.totalMoneySpent ?? 0) + cost;
    store.saveRun(run);
    const newSpot: RouteWildSpot = {
      id: `wild_reroll_${nextRollCount}_${mon.speciesId}`,
      mon,
      isRare: true,
    };
    return { ok: true, run, newSpot };
  }
);

// Server-authoritative Battle Sim wager lock (prevents mid-battle wager switching / loss evasion!)
app.post<{
  Params: { profileId: string };
  Body: { nodeId: string; wager: 'money' | 'held_item' | 'iv_boost'; targetMonUid?: string };
}>('/api/runs/:profileId/battle-sim-start', async (req, reply) => {
  const run = store.getActiveRun(req.params.profileId);
  if (!run || run.status !== 'ACTIVE') {
    return reply.code(404).send({ error: 'No active run' });
  }
  if (isVictoryLapLocked(run)) {
    return reply.code(400).send({ error: '冠军连战期间禁止操作模拟战斗' });
  }
  const { nodeId, wager, targetMonUid } = req.body ?? {};
  const node = run.nodes.find((n) => n.id === nodeId && n.roomType === 'BATTLE_SIM');
  if (!node || run.completedNodeIds.includes(node.id) || run.activeNodeId !== node.id) {
    return reply.code(400).send({ error: '请先进入模拟战斗节点再锁定赌注' });
  }
  if (wager !== 'money' && wager !== 'held_item' && wager !== 'iv_boost') {
    return reply.code(400).send({ error: '无效的模拟战赌注类型' });
  }
  const simState = run.battleSimStateByNode?.[nodeId];
  if (!simState) {
    return reply.code(400).send({ error: '模拟战租借阵容尚未初始化，请重新进入节点' });
  }
  if (simState.lockedWager) {
    return {
      ok: true,
      run,
      lockedWager: simState.lockedWager,
      lockedTargetMonUid: simState.lockedTargetMonUid,
    };
  }
  const ivKeys: Array<keyof RogueMonInstance['ivs']> = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
  let resolvedTargetUid: string | undefined;
  if (wager === 'iv_boost') {
    const picked = targetMonUid
      ? run.party.find((m) => m.uid === targetMonUid && m.currentHp > 0)
      : undefined;
    const fallback =
      run.party.find((m) => m.currentHp > 0 && ivKeys.some((k) => m.ivs[k] < 31)) ??
      run.party.find((m) => m.currentHp > 0) ??
      run.party[0];
    resolvedTargetUid = (picked ?? fallback)?.uid;
  }
  simState.lockedWager = wager;
  simState.lockedTargetMonUid = resolvedTargetUid;
  store.saveRun(run);
  return {
    ok: true,
    run,
    lockedWager: simState.lockedWager,
    lockedTargetMonUid: simState.lockedTargetMonUid,
  };
});

// Server-authoritative Catching Contest result lock (prevents F5 retry & client score/mon forgery!)
protectedPost<{
  Params: { profileId: string };
  Body: {
    nodeId: string;
    candidateId: string;
    battle?: ContestBattle;
    expected?: unknown;
    outcome: 'CAUGHT' | 'WIN' | 'FLED';
    caughtMon?: RogueMonInstance | null;
  };
}>('/api/runs/:profileId/catching-contest-submit', (req, reply) => {
  const run = store.getActiveRun(req.params.profileId);
  if (!run || run.status !== 'ACTIVE') {
    return reply.code(404).send({ error: 'No active run' });
  }
  if (isVictoryLapLocked(run)) {
    return reply.code(400).send({ error: '冠军连战期间禁止操作捕虫大赛' });
  }
  const { nodeId, candidateId, outcome, caughtMon } = req.body ?? {};
  const node = run.nodes.find((n) => n.id === nodeId && n.roomType === 'CATCHING_CONTEST');
  if (!node || run.completedNodeIds.includes(node.id) || run.activeNodeId !== node.id) {
    return reply.code(400).send({ error: '请先进入捕虫大赛节点再提交成绩' });
  }
  const saved = run.catchingContestByNode?.[nodeId];
  if (!saved) {
    return reply.code(400).send({ error: '大赛候选名单尚未初始化，请重新进入节点' });
  }
  if (saved.settledResult) {
    return reply.code(409).send({ error: '本届成绩已经保存，请重新读取进度。' });
  }
  const candidate = saved.data.candidates.find((c) => c.id === candidateId);
  if (!candidate) {
    return reply.code(400).send({ error: '无效的大赛目标宝可梦' });
  }
  if (outcome !== 'CAUGHT' && outcome !== 'WIN' && outcome !== 'FLED') {
    return reply.code(400).send({ error: '无效的大赛对战结局' });
  }
  const hasBattle = req.body.battle !== undefined || req.body.expected !== undefined;
  if (hasBattle && (outcome === 'CAUGHT'
      ? caughtMon?.uid !== candidate.mon.uid || caughtMon.speciesId !== candidate.mon.speciesId
      : caughtMon != null)) {
    return reply.code(400).send({ error: '捕获个体与本届候选不一致，请重新读取进度。' });
  }

  let totalScore = 0;
  let wonPrize = false;
  let rewardMoney = 0;
  let prizeItemNameZh: string | undefined;
  let authoritativeCaught: RogueMonInstance | undefined;
  const statKey = saved.data.scoringStat ?? 'spe';
  const nodeSeed = getStaticNodeSeed(run, node);

  if (outcome === 'CAUGHT') {
    const effStats = getEffectiveSpeciesBaseStats(candidate.mon.speciesId, Boolean(run.patchMode));
    const effTypes = getEffectiveSpeciesTypes(candidate.mon.speciesId, Boolean(run.patchMode));
    const effBst = effStats
      ? effStats.hp + effStats.atk + effStats.def + effStats.spa + effStats.spd + effStats.spe
      : 400;
    const statBase = effStats?.[statKey] ?? 70;
    const ivVal = candidate.mon.ivs[statKey] ?? 15;
    totalScore = Math.round(
      statBase * 2.5 +
        effBst * 0.4 +
        ivVal * 2 +
        (effTypes.includes(saved.data.themeType) ? 65 : 0) +
        (candidate.mon.shiny ? 90 : 0)
    );
    wonPrize = totalScore >= saved.data.targetScore;
    if (wonPrize) {
      rewardMoney = 1000 + run.stage * 100;
      const rewardItem = pickStageHeldItem(run.stage, `${nodeSeed}-bonus-reward`);
      prizeItemNameZh = rewardItem?.nameZh;
    } else {
      rewardMoney = 150 + run.stage * 25;
    }
    const safeHp =
      typeof caughtMon?.currentHp === 'number' && caughtMon.currentHp > 0
        ? Math.min(candidate.mon.maxHp, Math.max(1, Math.round(caughtMon.currentHp)))
        : candidate.mon.maxHp;
    const safeBall = sanitizePokeballId(caughtMon?.pokeball, candidate.mon.pokeball);
    authoritativeCaught = {
      ...structuredClone(candidate.mon),
      uid: !hasBattle && typeof caughtMon?.uid === 'string' && caughtMon.uid ? caughtMon.uid : candidate.mon.uid,
      currentHp: safeHp,
      status: typeof caughtMon?.status === 'string' ? caughtMon.status : '',
      pokeball: safeBall,
    };
  } else if (outcome === 'WIN') {
    rewardMoney = 100 + run.stage * 20;
  }

  if (!validPartnerTransition(run, req.body.battle?.party ?? run.party, authoritativeCaught)) {
    return reply.code(409).send({ error: contestChanged });
  }
  saved.settledResult = {
    outcome,
    monName: getSpeciesZh(candidate.mon.speciesId, candidate.mon.name),
    speciesId: candidate.mon.speciesId,
    totalScore,
    targetScore: saved.data.targetScore,
    wonPrize,
    rewardMoney,
    ...(prizeItemNameZh ? { prizeItemNameZh } : {}),
    ...(authoritativeCaught ? { caughtMon: authoritativeCaught } : {}),
  };
  if (hasBattle) {
    const pending = req.body.battle && reserveContestBattle(
      run, nodeId, candidateId, saved.settledResult, req.body.battle, req.body.expected,
    );
    if (!pending) return reply.code(409).send({ error: contestChanged });
    saved.settledResult.pendingBattle = pending;
  } else {
    // A legacy page can still send its own post-battle state with the claim.
    saved.legacyBasis = legacyBasis(run);
  }
  store.saveRun(run);
  return { ok: true, run, settledResult: saved.settledResult };
});

// Unified Safari-style Catching Contest throw endpoint (reuses Safari throw guard & mechanics)
protectedPost<{
  Params: { profileId: string };
  Body: {
    nodeId: string;
    candidateId?: string;
    item: 'ball' | 'razz';
    accuracy?: SafariThrowGrade;
    curve?: boolean;
    swipe?: SafariSwipeSummary;
  };
}>('/api/runs/:profileId/catching-contest-throw', (req, reply) => {
  const run = store.getActiveRun(req.params.profileId);
  if (!run || run.status !== 'ACTIVE') {
    return reply.code(404).send({ error: 'No active run' });
  }
  if (isVictoryLapLocked(run)) {
    return reply.code(400).send({ error: '冠军连战期间禁止操作捕捉大赛' });
  }
  const { nodeId, candidateId, item, accuracy: claimedAccuracy, curve, swipe } = req.body ?? {};
  if (item !== 'ball' && item !== 'razz') {
    return reply.code(400).send({ error: '未知的大赛投掷道具' });
  }
  const node = run.nodes.find((n) => n.id === nodeId && n.roomType === 'CATCHING_CONTEST');
  if (!node || run.completedNodeIds.includes(node.id) || run.activeNodeId !== node.id) {
    return reply.code(400).send({ error: '请先进入捕捉大赛节点再投掷' });
  }
  const saved = run.catchingContestByNode?.[nodeId];
  if (!saved) {
    return reply.code(400).send({ error: '大赛候选名单尚未初始化，请重新进入节点' });
  }
  if (saved.settledResult) {
    return reply.code(409).send({ error: '本届大赛已结束，请直接结算领奖。' });
  }
  const fieldState: CatchingContestFieldState = saved.fieldState ?? {
    ballsRemaining: saved.data.contestBalls,
    berriesRemaining: 1,
    roamingCandidateIds: saved.data.candidates.map((c) => c.id),
    fledCandidateIds: [],
    alertByCandidateId: {},
    berryCalmedIds: [],
  };
  saved.fieldState = fieldState;

  if (item === 'razz' && fieldState.berriesRemaining <= 0) {
    return reply.code(400).send({ error: '大赛蔓莓果已用完' });
  }
  if (item === 'ball' && fieldState.ballsRemaining <= 0) {
    return reply.code(400).send({ error: '大赛球已用完' });
  }

  const targeted = typeof candidateId === 'string' && candidateId.length > 0;
  const candidate = targeted
    ? saved.data.candidates.find((c) => c.id === candidateId)
    : undefined;
  if (targeted && (!candidate || !fieldState.roamingCandidateIds.includes(candidate.id))) {
    return reply.code(409).send({
      reason: 'SAFARI_TARGET_CHANGED',
      error: '目标状态有变，本次未消耗道具。',
    });
  }

  const graded = resolveSafariThrowGrade({
    claimed: claimedAccuracy,
    item: item === 'razz' ? 'razz' : 'ultra',
    swipe,
    curve,
    now: Date.now(),
    state: safariThrowGuards.get(run.profileId),
  });
  const accuracy = graded.grade;
  const curveMult = graded.curveMult;
  safariThrowGuards.set(run.profileId, graded.state);

  if (item === 'razz') {
    fieldState.berriesRemaining = Math.max(0, fieldState.berriesRemaining - 1);
    if (candidate) {
      if (!fieldState.berryCalmedIds.includes(candidate.id)) {
        fieldState.berryCalmedIds.push(candidate.id);
      }
      fieldState.alertByCandidateId[candidate.id] = Math.max(
        0,
        (fieldState.alertByCandidateId[candidate.id] ?? 0) - 25
      );
    }
    store.saveRun(run);
    return {
      ok: true,
      run,
      result: 'calmed' as const,
      fieldState,
      logZh: candidate
        ? `${getSpeciesZh(candidate.mon.speciesId, candidate.mon.name)} 被蔓莓果吸引停下了脚步（捕获率 +12%）！`
        : '蔓莓果落在了草地上！',
    };
  }

  fieldState.ballsRemaining = Math.max(0, fieldState.ballsRemaining - 1);
  const nodeSeed = getStaticNodeSeed(run, node);

  const settleContest = (
    outcome: 'CAUGHT' | 'FLED',
    targetCand: CatchingContestData['candidates'][number]
  ) => {
    const statKey = saved.data.scoringStat ?? 'spe';
    if (outcome === 'CAUGHT') {
      const effStats = getEffectiveSpeciesBaseStats(targetCand.mon.speciesId, Boolean(run.patchMode));
      const effTypes = getEffectiveSpeciesTypes(targetCand.mon.speciesId, Boolean(run.patchMode));
      const effBst = effStats
        ? effStats.hp + effStats.atk + effStats.def + effStats.spa + effStats.spd + effStats.spe
        : (targetCand.bst ?? 400);
      const statBase = effStats?.[statKey] ?? 70;
      const ivVal = targetCand.mon.ivs[statKey] ?? 15;
      const totalScore = Math.round(
        statBase * 2.5 +
          effBst * 0.4 +
          ivVal * 2 +
          (effTypes.includes(saved.data.themeType) ? 65 : 0) +
          (targetCand.mon.shiny ? 90 : 0)
      );
      const wonPrize = totalScore >= saved.data.targetScore;
      const rewardMoney = wonPrize ? 1000 + run.stage * 100 : 150 + run.stage * 25;
      const rewardItem = wonPrize ? pickStageHeldItem(run.stage, `${nodeSeed}-bonus-reward`) : undefined;
      const authoritativeCaught: RogueMonInstance = {
        ...structuredClone(targetCand.mon),
        currentHp: targetCand.mon.maxHp,
        status: '',
        pokeball: 'ultra-ball',
      };
      saved.settledResult = {
        outcome: 'CAUGHT',
        monName: getSpeciesZh(targetCand.mon.speciesId, targetCand.mon.name),
        speciesId: targetCand.mon.speciesId,
        totalScore,
        targetScore: saved.data.targetScore,
        wonPrize,
        rewardMoney,
        ...(rewardItem?.nameZh ? { prizeItemNameZh: rewardItem.nameZh } : {}),
        caughtMon: authoritativeCaught,
      };
      const release = run.configLab?.releaseOnFaint || run.activeCurses?.includes('curse_release_fainted');
      const living = run.party.filter((m) => m.currentHp > 0);
      const occupied = release ? living : run.party;
      const restricted = Boolean(
        run.activeCurses?.includes('curse_species_clause') &&
          living.some((m) => m.speciesId === authoritativeCaught.speciesId)
      );
      if (restricted || occupied.length < getMaxPartySize(run.activeCurses)) {
        const pending = reserveContestBattle(
          run,
          nodeId,
          targetCand.id,
          saved.settledResult,
          {
            party: structuredClone(run.party),
            choice: restricted ? { kind: 'restricted' } : { kind: 'join' },
            heals: structuredClone(run.bag.heals),
            heldItems: run.bag.heldItems ? structuredClone(run.bag.heldItems) : undefined,
            faintedInBattle: 0,
            gimmickCharges: run.gimmickCharges ? structuredClone(run.gimmickCharges) : undefined,
          },
          contestBasis(run)
        );
        if (pending) saved.settledResult.pendingBattle = pending;
      } else {
        // Party is full: let the player pick replace vs safari on the judge screen.
        saved.legacyBasis = legacyBasis(run);
      }
      return;
    }

    saved.settledResult = {
      outcome: 'FLED',
      monName: getSpeciesZh(targetCand.mon.speciesId, targetCand.mon.name),
      speciesId: targetCand.mon.speciesId,
      totalScore: 0,
      targetScore: saved.data.targetScore,
      wonPrize: false,
      rewardMoney: 0,
    };
    const pending = reserveContestBattle(
      run,
      nodeId,
      targetCand.id,
      saved.settledResult,
      {
        party: structuredClone(run.party),
        choice: { kind: 'none' },
        heals: structuredClone(run.bag.heals),
        heldItems: run.bag.heldItems ? structuredClone(run.bag.heldItems) : undefined,
        faintedInBattle: 0,
        gimmickCharges: run.gimmickCharges ? structuredClone(run.gimmickCharges) : undefined,
      },
      contestBasis(run)
    );
    if (pending) saved.settledResult.pendingBattle = pending;
  };

  if (!candidate || accuracy === 'miss') {
    if (fieldState.ballsRemaining <= 0) {
      settleContest('FLED', candidate ?? saved.data.candidates[0]);
    }
    store.saveRun(run);
    return {
      ok: true,
      run,
      result: 'miss' as const,
      shakes: 0,
      fieldState,
      ...(saved.settledResult ? { settledResult: saved.settledResult } : {}),
      logZh: '偏了一点！大赛球滚进了草丛里。',
    };
  }

  const effStats = getEffectiveSpeciesBaseStats(candidate.mon.speciesId, Boolean(run.patchMode));
  const effBst = effStats
    ? effStats.hp + effStats.atk + effStats.def + effStats.spa + effStats.spd + effStats.spe
    : (candidate.bst ?? 400);
  const baseRate = effBst >= 520 ? 22 : 34;
  const catchMult = 2.0;
  const accMult = (accuracy === 'excellent' ? 1.55 : accuracy === 'great' ? 1.25 : 1.0) * curveMult;
  const wildBonus = run.wildCaptureBonusMult ?? 1;
  const calmed = fieldState.berryCalmedIds.includes(candidate.id);
  const catchChance = Math.min(
    95,
    Math.round(baseRate * catchMult * accMult * wildBonus + (calmed ? 12 : 0))
  );

  const roll = Math.random() * 100;
  const zhName = getSpeciesZh(candidate.mon.speciesId, candidate.mon.name);
  if (roll < catchChance) {
    fieldState.roamingCandidateIds = fieldState.roamingCandidateIds.filter((id) => id !== candidate.id);
    fieldState.berryCalmedIds = fieldState.berryCalmedIds.filter((id) => id !== candidate.id);
    delete fieldState.alertByCandidateId[candidate.id];
    settleContest('CAUGHT', candidate);
    store.saveRun(run);
    return {
      ok: true,
      run,
      result: 'caught' as const,
      shakes: 3,
      catchChance,
      accuracy,
      throwMultiplier: accMult, curveMult,
      fieldState,
      settledResult: saved.settledResult,
      logZh: `成功收服 ${candidate.mon.shiny ? '★' : ''}${zhName}，交由评委评分！`,
    };
  }

  const alertInc = accuracy === 'excellent' ? 22 : 34;
  const nextAlert = Math.min(100, (fieldState.alertByCandidateId[candidate.id] ?? 0) + alertInc);
  fieldState.alertByCandidateId[candidate.id] = nextAlert;
  fieldState.berryCalmedIds = fieldState.berryCalmedIds.filter((id) => id !== candidate.id);
  const shakes = roll < catchChance + 25 ? 2 : 1;

  if (nextAlert >= 90) {
    fieldState.roamingCandidateIds = fieldState.roamingCandidateIds.filter((id) => id !== candidate.id);
    if (!fieldState.fledCandidateIds.includes(candidate.id)) {
      fieldState.fledCandidateIds.push(candidate.id);
    }
    if (fieldState.ballsRemaining <= 0 || fieldState.roamingCandidateIds.length === 0) {
      settleContest('FLED', candidate);
    }
    store.saveRun(run);
    return {
      ok: true,
      run,
      result: 'fled' as const,
      shakes,
      catchChance,
      accuracy,
      throwMultiplier: accMult, curveMult,
      alert: nextAlert,
      fieldState,
      ...(saved.settledResult ? { settledResult: saved.settledResult } : {}),
      logZh: `${zhName} 受惊钻进了草丛深处！`,
    };
  }

  if (fieldState.ballsRemaining <= 0) {
    settleContest('FLED', candidate);
  }
  store.saveRun(run);
  return {
    ok: true,
    run,
    result: 'broke_free' as const,
    shakes,
    catchChance,
    accuracy,
    throwMultiplier: accMult, curveMult,
    alert: nextAlert,
    fieldState,
    ...(saved.settledResult ? { settledResult: saved.settledResult } : {}),
    logZh: `${zhName} 挣脱了大赛球！再瞄准核心或投喂蔓莓果。`,
  };
});

protectedPost<{ Params: { profileId: string }; Body: RouteStepSyncRequest }>(
  '/api/runs/:profileId/sync-route-step',
  (req, reply) => {
    const profile = store.get(req.params.profileId);
    const run = store.getActiveRun(req.params.profileId);
    if (!profile || !run || run.status !== 'ACTIVE') {
      return reply.code(404).send({ error: 'Active run or profile not found' });
    }
    if (isVictoryLapLocked(run)) {
      return reply.code(400).send({ error: '冠军连战期间禁止路线步进同步' });
    }

    const {
      nodeId,
      outcome,
      party,
      bag,
      moneyDelta,
      caughtMon,
      battleKind,
      wildSpeciesId,
      roamerRemainingHp,
      roamerRemainingStatus,
      isRivalGatekeeper,
      faintedInBattle,
      faintedPlayerUids,
      gimmickCharges,
      claimedItemId,
      clearedTrainerId,
      claimedEventId,
      progress,
      aiBattleReport,
    } = req.body;

    if (outcome === 'LOOT' && faintedPlayerUids !== undefined) {
      return reply.code(400).send({ error: '非战斗步骤不能提交濒死记录。' });
    }
    const routeNode = run.nodes.find((n) => n.id === nodeId);
    if (
      !routeNode ||
      (routeNode.roomType !== 'ROUTE' && routeNode.roomType !== 'TEAM_HIDEOUT' && routeNode.roomType !== 'RESTSTOP') ||
      run.completedNodeIds.includes(routeNode.id) ||
      run.activeNodeId !== routeNode.id
    ) {
      return reply.code(400).send({ error: '无效或未激活的路线节点，无法同步步进' });
    }

    // Persist per-node route progress (F5 anti-exploit idempotency for ground items, berries, trainers & bush deck)
    run.routeProgressByNode = run.routeProgressByNode ?? {};
    const nodeProg = run.routeProgressByNode[nodeId] ?? {};

    // Strict allowlist for RESTSTOP Gatekeeper Rival battle sync (closes arbitrary party/bag injection!)
    if (routeNode.roomType === 'RESTSTOP') {
      const expectedRivalId = `rival_${routeNode.id}`;
      const isValidReststopRivalSync =
        Boolean(isRivalGatekeeper) &&
        battleKind === 'TRAINER' &&
        !claimedItemId &&
        !claimedEventId &&
        !caughtMon &&
        (outcome === 'WIN' || outcome === 'LOSE') &&
        (outcome === 'LOSE' || clearedTrainerId === expectedRivalId) &&
        shouldReststopSpawnRival(run, routeNode);
      if (!isValidReststopRivalSync) {
        return reply.code(400).send({ error: '当前站点仅允许同步守门劲敌战果' });
      }
    }

    // Strict allowlist for TEAM_HIDEOUT sub-steps (closes arbitrary party/bag injection via sync-route-step!)
    const isHideoutRoom = routeNode.roomType === 'TEAM_HIDEOUT';
    if (isHideoutRoom) {
      const isValidGruntSync =
        clearedTrainerId === 'hideout_grunt' &&
        !claimedItemId &&
        !claimedEventId &&
        !caughtMon &&
        (outcome === 'WIN' || outcome === 'LOSE');
      const isValidSupplySync =
        claimedItemId === 'hideout_supply' &&
        !clearedTrainerId &&
        !claimedEventId &&
        !caughtMon &&
        outcome === 'LOOT';
      if (!isValidGruntSync && !isValidSupplySync) {
        return reply.code(400).send({ error: '反派据点仅允许同步守卫手下对战或补给箱领取' });
      }
      if (isValidSupplySync) {
        if (!nodeProg.clearedTrainerIds?.includes('hideout_grunt')) {
          return reply.code(400).send({ error: '请先击败外围守卫手下再搜刮补给箱' });
        }
        if (nodeProg.claimedItemIds?.includes('hideout_supply')) {
          return { run, profile, newlyUnlocked: [], releasedMons: [] };
        }
        nodeProg.claimedItemIds = Array.from(new Set([...(nodeProg.claimedItemIds ?? []), 'hideout_supply']));
        run.routeProgressByNode[nodeId] = nodeProg;
        // Pure server-side supply grant (NEVER trust req.body.bag / req.body.party on Hideout LOOT!)
        run.bag.balls['ultra-ball'] = (run.bag.balls['ultra-ball'] ?? 0) + 2;
        run.bag.heals['hyper-potion'] = (run.bag.heals['hyper-potion'] ?? 0) + 1;
        store.saveRunAndProfile(run, profile);
        return { run, profile, newlyUnlocked: [], releasedMons: [] };
      }
    }
    if (claimedItemId && nodeProg.claimedItemIds?.includes(claimedItemId)) {
      return { run, profile, newlyUnlocked: [], releasedMons: [] };
    }
    if (claimedEventId && nodeProg.claimedEventIds?.includes(claimedEventId)) {
      return { run, profile, newlyUnlocked: [], releasedMons: [] };
    }
    // Persist Rival cross-battle memory, habit delta & telemetry on both WIN and LOSE (incl. extra-life)
    if (aiBattleReport && isRivalGatekeeper && (outcome === 'WIN' || outcome === 'LOSE')) {
      profile.aiPlayerModel = mergeAiHabitDelta(profile.aiPlayerModel, aiBattleReport.habitDelta);
      if (getActiveAiRemoteConfig().config.rivalCrossBattleMemory) {
        run.rivalIntel = mergeRivalIntelDelta(run.rivalIntel, aiBattleReport.rivalIntelDelta);
      }
      recordAiBattleTelemetry(aiBattleReport.telemetry);
    }
    if (clearedTrainerId && nodeProg.clearedTrainerIds?.includes(clearedTrainerId) && outcome === 'WIN') {
      return { run, profile, newlyUnlocked: [], releasedMons: [] };
    }
    if (claimedItemId) {
      nodeProg.claimedItemIds = Array.from(new Set([...(nodeProg.claimedItemIds ?? []), claimedItemId]));
    }
    if (claimedEventId) {
      nodeProg.claimedEventIds = Array.from(new Set([...(nodeProg.claimedEventIds ?? []), claimedEventId]));
    }
    if (clearedTrainerId && outcome === 'WIN') {
      nodeProg.clearedTrainerIds = Array.from(new Set([...(nodeProg.clearedTrainerIds ?? []), clearedTrainerId]));
    }
    if (progress) {
      if (Array.isArray(progress.discoveredWildIds)) {
        nodeProg.discoveredWildIds = Array.from(
          new Set([...(nodeProg.discoveredWildIds ?? []), ...progress.discoveredWildIds])
        );
      }
      if (Array.isArray(progress.consumedSpotIds)) {
        nodeProg.consumedSpotIds = Array.from(
          new Set([...(nodeProg.consumedSpotIds ?? []), ...progress.consumedSpotIds])
        );
      }
      if (progress.wildRepeatCounts) {
        nodeProg.wildRepeatCounts = { ...(nodeProg.wildRepeatCounts ?? {}), ...progress.wildRepeatCounts };
      }
      if (typeof progress.deckCursor === 'number') {
        nodeProg.deckCursor = Math.max(nodeProg.deckCursor ?? 0, progress.deckCursor);
      }
    }
    run.routeProgressByNode[nodeId] = nodeProg;

    const maxParty = getMaxPartySize(run.activeCurses);
    // Keep full array before applyReleaseOnFaint so full-party faint + catch returns fainted held items and keeps the newly caught mon!
    let nextParty = Array.isArray(party) ? [...party] : [...run.party];
    const joinedUid = outcome === 'CAUGHT' ? caughtMon?.uid : undefined;
    if ((faintedPlayerUids !== undefined && !Array.isArray(party)) ||
        !validPartnerTransition(run, nextParty, caughtMon) ||
        !acceptsBattleFaints(run.party, nextParty, faintedInBattle, faintedPlayerUids, joinedUid, maxParty)) {
      return reply.code(409).send({ error: memberChanged });
    }
    const routeFaints = outcome === 'LOOT' ? 0 : countBattleFaints(
      run.party, nextParty, faintedInBattle, joinedUid, maxParty,
    );
    const prevGimmickCharges = run.bag.heals['gimmick-charge'] ?? 0;
    const nextBag = bag ?? run.bag;
    const nextGimmickCharges = nextBag.heals?.['gimmick-charge'] ?? prevGimmickCharges;
    syncRunGimmickChargesAfterBattle(run, gimmickCharges, prevGimmickCharges, nextGimmickCharges);
    reconcilePostBattlePartyEvos(run, nextParty, profile);

    // Reject duplicate roamer catch if roamer was already caught/defeated earlier
    const isDuplicateRoamerCatch = Boolean(
      caughtMon && run.roamer && caughtMon.speciesId === run.roamer.speciesId && run.roamer.caughtOrDefeated
    );
    const effectiveCaughtMon = isDuplicateRoamerCatch ? null : caughtMon;
    if (isDuplicateRoamerCatch && caughtMon) {
      nextParty = nextParty.filter((m) => m.uid !== caughtMon.uid);
    }

    const unlockedNotices: AchievementUnlockNotice[] = [];
    const completedSet = new Set(profile.completedQuests);
    const pushUnlocks = (notices: AchievementUnlockNotice[]) => {
      let added = false;
      for (const n of notices) {
        if (!completedSet.has(n.questId)) {
          completedSet.add(n.questId);
          profile.completedQuests.push(n.questId);
          unlockedNotices.push(n);
          added = true;
        }
      }
      if (added) {
        syncClaimedAchievementCosmetics(profile);
      }
    };

    const questCtx = {
      roomType: (routeNode.roomType === 'RESTSTOP' ? 'RESTSTOP' : 'ROUTE') as 'RESTSTOP' | 'ROUTE',
      ...buildRunQuestEvalBase(profile, run.patchMode),
    };

    if (battleKind === 'TRAINER') {
      syncRunContractStats(run, nextParty);
      pushUnlocks(
        evaluateQuestUnlocks(ACHIEVEMENTS_CATALOG, completedSet, 'TRAINER_BATTLE_START', run, questCtx)
      );
    }

    let routeLegendCaughtRecorded = false;
    if (effectiveCaughtMon) {
      run.stats.monsCaught += 1;
      run.speciesCatchCounts = run.speciesCatchCounts ?? {};
      run.speciesCatchCounts[effectiveCaughtMon.speciesId] =
        (run.speciesCatchCounts[effectiveCaughtMon.speciesId] ?? 0) + 1;
      if (effectiveCaughtMon.shiny) {
        run.stats.shinyCaught += 1;
        profile.totalShinyCaught = (profile.totalShinyCaught ?? 0) + 1;
      }
      const isLegend = isLegendaryOrMythicalSpecies(effectiveCaughtMon.speciesId);
      if (isLegend) {
        run.stats.legendsCaught += 1;
        routeLegendCaughtRecorded = true;
      }
      pushToSafariWildPool(profile, effectiveCaughtMon, isLegend ? 30 : 12);
      if (effectiveCaughtMon.uniqueMeta?.uniqueId) {
        markUniqueOfferCaptured(run, profile, effectiveCaughtMon.uniqueMeta.uniqueId, effectiveCaughtMon.shiny);
      }
      // Fire MON_CAUGHT unconditionally AND SHINY_CAUGHT when shiny (fixes mutual-exclusion bug!)
      pushUnlocks(
        evaluateQuestUnlocks(ACHIEVEMENTS_CATALOG, completedSet, 'MON_CAUGHT', run, {
          ...questCtx,
          caughtShiny: Boolean(effectiveCaughtMon.shiny),
          caughtLegendary: isLegend,
        })
      );
      if (effectiveCaughtMon.shiny) {
        pushUnlocks(
          evaluateQuestUnlocks(ACHIEVEMENTS_CATALOG, completedSet, 'SHINY_CAUGHT', run, {
            ...questCtx,
            caughtShiny: true,
            caughtLegendary: isLegend,
          })
        );
      }
      pushUnlocks(evaluateQuestUnlocks(ACHIEVEMENTS_CATALOG, completedSet, 'POKEDEX_UPDATE', run, questCtx));
      if (isLegend) {
        pushUnlocks(
          evaluateQuestUnlocks(ACHIEVEMENTS_CATALOG, completedSet, 'LEGEND_CAUGHT', run, {
            ...questCtx,
            caughtLegendary: true,
          })
        );
      }
    }

    // Authentic Emerald Rogue 2.0 Wild Chain tracking (rogue_controller.c:6639-6645)
    if (battleKind === 'WILD' || outcome === 'CAUGHT') {
      run.wildChain = updateWildChainState(
        run.wildChain,
        outcome,
        wildSpeciesId ?? effectiveCaughtMon?.speciesId
      );
    }

    // Authentic GBA Roamer persistence across routes (include/rogue.h:214) using hpPercent across scaling levels
    const encounteredWildId = wildSpeciesId ?? effectiveCaughtMon?.speciesId;
    if (encounteredWildId && run.roamer && encounteredWildId === run.roamer.speciesId && !run.roamer.caughtOrDefeated) {
      if (outcome === 'CAUGHT' || outcome === 'WIN') {
        run.roamer.caughtOrDefeated = true;
        run.roamer.currentHp = 0;
        run.roamer.hpPercent = 0;
        if (outcome === 'CAUGHT' && !routeLegendCaughtRecorded) {
          run.stats.legendsCaught += 1;
          pushUnlocks(
            evaluateQuestUnlocks(ACHIEVEMENTS_CATALOG, completedSet, 'LEGEND_CAUGHT', run, {
              ...questCtx,
              caughtLegendary: true,
            })
          );
        }
      } else if (outcome === 'FLED' || outcome === 'LOSE') {
        if (typeof roamerRemainingHp === 'number' && roamerRemainingHp > 0) {
          const roamerLvl = Math.max(run.roamer.level, Math.min(100, run.levelCap - 2));
          const rDex = getDexSpeciesById(run.roamer.speciesId);
          const curStageMaxHp = rDex ? calcMaxHp(rDex.baseStats.hp, 25, 0, roamerLvl) : run.roamer.maxHp;
          run.roamer.level = roamerLvl;
          run.roamer.maxHp = Math.max(1, curStageMaxHp);
          run.roamer.currentHp = Math.min(run.roamer.maxHp, Math.max(1, Math.round(roamerRemainingHp)));
          run.roamer.hpPercent = Math.max(0.05, Math.min(1, run.roamer.currentHp / run.roamer.maxHp));
        }
        if (typeof roamerRemainingStatus === 'string') {
          run.roamer.status = roamerRemainingStatus;
        }
      }
    }

    // Authentic GBA Rival schedule encounter completion tracking (Option A heal: 50% HP when Flask ON, 100% full when Flask OFF)
    const isValidRouteRival = routeNode.roomType === 'ROUTE' && shouldRouteSpawnGatekeeper(run, routeNode);
    const isValidReststopRival = routeNode.roomType === 'RESTSTOP' && shouldReststopSpawnRival(run, routeNode);
    const validRivalGatekeeper =
      Boolean(isRivalGatekeeper) &&
      outcome === 'WIN' &&
      (isValidRouteRival || isValidReststopRival);
    if (validRivalGatekeeper) {
      const seenStages = new Set(run.rivalEncounteredStages ?? []);
      seenStages.add(run.stage);
      run.rivalEncounteredStages = Array.from(seenStages).sort((a, b) => a - b);
      nodeProg.clearedTrainerIds = Array.from(
        new Set([...(nodeProg.clearedTrainerIds ?? []), `rival_${routeNode.id}`])
      );
      const runCard = getCharacterCardById(run.equippedCardId || profile.equippedCardId || 'brendan');
      if (runCard.rivalOrHideoutBountyMoney) {
        run.money += runCard.rivalOrHideoutBountyMoney;
      }
      // Rival-only gimmick recharge drop: defeating the Rival guarantees 1x 星愿充能核 when any battle gimmick is enabled!
      if ((run.enabledGimmicks?.length ?? 0) > 0) {
        nextBag.heals = nextBag.heals ?? {};
        nextBag.heals['gimmick-charge'] = (nextBag.heals['gimmick-charge'] ?? 0) + 1;
      }
      if (run.healingFlaskEnabled) {
        nextParty = nextParty.map((m) =>
          m.currentHp > 0
            ? { ...m, currentHp: Math.min(m.maxHp, m.currentHp + Math.ceil(m.maxHp * 0.5)) }
            : m
        );
      } else {
        nextParty = nextParty.map((m) =>
          m.currentHp > 0
            ? {
                ...m,
                currentHp: m.maxHp,
                status: '',
                moves: m.moves.map((mv) => ({ ...mv, pp: mv.maxPp })),
              }
            : m
        );
      }
    }

    if (outcome === 'WIN' || outcome === 'CAUGHT') {
      run.stats.battlesWon += 1;
      if (outcome === 'WIN') {
        profile.totalBattlesWon = (profile.totalBattlesWon ?? 0) + 1;
        run.levelOffset = advanceLevelOffsetAfterBattle(
          run.levelOffset,
          DEFAULT_LEVEL_OFFSET_STEP +
            (getCharacterCardById(run.equippedCardId || profile.equippedCardId || 'brendan').softCapStepBonus ?? 0)
        );
        run.softLevelCap = getSoftLevelCap(run.levelCap, run.levelOffset);
      }
      pushUnlocks(evaluateQuestUnlocks(ACHIEVEMENTS_CATALOG, completedSet, 'ANY_BATTLE_END', run, questCtx));
      syncProfileLooksAndThemes(profile, { lineageResolver: getSpeciesLineageIds });
    }

    const effectiveMoneyDelta = outcome === 'LOOT' && !claimedItemId ? 0 : moneyDelta;
    const clampedRouteMoneyDelta = clampBattleMoneyDelta(run, effectiveMoneyDelta, 'ROUTE');
    run.money = Math.max(0, run.money + clampedRouteMoneyDelta);

    const recordRouteFaints = () => {
      if (routeFaints === 0) return;
      run.stats.faintedCount += routeFaints;
      pushUnlocks(evaluateQuestUnlocks(ACHIEVEMENTS_CATALOG, completedSet, 'MON_FAINTED', run, questCtx));
    };
    checkAndMarkPartnerFainted(run, nextParty, faintedPlayerUids);
    if (outcome === 'LOSE') {
      recordRouteFaints();
      if (run.activeCharms?.includes('charm_extra_life')) {
        const ashIdx = run.activeCharms.indexOf('charm_extra_life');
        if (ashIdx >= 0) run.activeCharms.splice(ashIdx, 1);
        run.party = nextParty.slice(0, maxParty).map((m) => ({
          ...m,
          currentHp: m.maxHp,
          status: '',
          moves: m.moves.map((mv) => ({ ...mv, pp: mv.maxPp })),
        }));
        run.bag = nextBag;
        store.saveRunAndProfile(run, profile);
        return { run, profile, newlyUnlocked: unlockedNotices, releasedMons: [], extraLifeTriggered: true };
      }

      run.party = nextParty.slice(0, maxParty);
      run.bag = nextBag;
      const { score } = settleRunOutcome(run, profile, false);
      pushUnlocks(evaluateQuestUnlocks(ACHIEVEMENTS_CATALOG, completedSet, 'RUN_END', run, questCtx));
      store.saveRunAndProfile(run, profile);
      return { run, profile, newlyUnlocked: unlockedNotices, releasedMons: [], finalScore: score };
    }

    const prevFallenLen = run.fallenMons?.length ?? 0;
    // Check mutual-KO + charm_extra_life BEFORE applyReleaseOnFaint so held items are NEVER duplicated!
    if (
      outcome !== 'LOOT' &&
      nextParty.length > 0 &&
      nextParty.every((m) => m.currentHp <= 0) &&
      run.activeCharms?.includes('charm_extra_life')
    ) {
      const ashIdx = run.activeCharms.indexOf('charm_extra_life');
      if (ashIdx >= 0) run.activeCharms.splice(ashIdx, 1);
      recordRouteFaints();
      run.party = nextParty.slice(0, maxParty).map((m) => ({
        ...m,
        currentHp: m.maxHp,
        status: '',
        moves: m.moves.map((mv) => ({ ...mv, pp: mv.maxPp })),
      }));
      run.bag = nextBag;
      store.saveRunAndProfile(run, profile);
      return { run, profile, newlyUnlocked: unlockedNotices, releasedMons: [], extraLifeTriggered: true };
    }

    const { survivingParty, releasedMons } = applyReleaseOnFaint(
      run,
      nextParty,
      nextBag,
      outcome === 'LOOT',
      profile
    );
    recordRouteFaints();

    // Apply curse_species_clause AFTER applyReleaseOnFaint so a fainted Pikachu doesn't block a newly caught Pikachu!
    let finalSurviving = survivingParty;
    const droppedForBag: RogueMonInstance[] = [];
    if (run.activeCurses?.includes('curse_species_clause')) {
      const seenSp = new Set<string>();
      finalSurviving = [];
      for (const m of survivingParty) {
        if (seenSp.has(m.speciesId)) {
          droppedForBag.push(m);
        } else {
          seenSp.add(m.speciesId);
          finalSurviving.push(m);
        }
      }
    }
    if (finalSurviving.length > maxParty) {
      droppedForBag.push(...finalSurviving.slice(maxParty));
      finalSurviving = finalSurviving.slice(0, maxParty);
    }
    for (const dm of droppedForBag) {
      if (dm.item) returnItemNameToBag(nextBag, dm.item);
    }

    run.party = finalSurviving;
    run.bag = nextBag;

    if (run.party.length === 0) {
      if (run.activeCharms?.includes('charm_extra_life')) {
        const ashIdx = run.activeCharms.indexOf('charm_extra_life');
        if (ashIdx >= 0) run.activeCharms.splice(ashIdx, 1);
        run.fallenMons = (run.fallenMons ?? []).slice(0, prevFallenLen);
        run.party = nextParty.slice(0, maxParty).map((m) => ({
          ...m,
          currentHp: m.maxHp,
          status: '',
          moves: m.moves.map((mv) => ({ ...mv, pp: mv.maxPp })),
        }));
        store.saveRunAndProfile(run, profile);
        return { run, profile, newlyUnlocked: unlockedNotices, releasedMons: [], extraLifeTriggered: true };
      }
      settleRunOutcome(run, profile, false);
      pushUnlocks(evaluateQuestUnlocks(ACHIEVEMENTS_CATALOG, completedSet, 'RUN_END', run, questCtx));
    }

    store.saveRunAndProfile(run, profile);
    return { run, profile, newlyUnlocked: unlockedNotices, releasedMons };
  }
);

protectedPost<{ Params: { profileId: string }; Body: CompleteNodeRequest }>(
  '/api/runs/:profileId/complete-node',
  (req, reply) => {
    const profile = store.get(req.params.profileId);
    const run = store.getActiveRun(req.params.profileId);
    if (!profile || !run || run.status !== 'ACTIVE') {
      return reply.code(404).send({ error: 'Active run or profile not found' });
    }
    if (isVictoryLapLocked(run)) {
      return reply.code(400).send({ error: '冠军连战期间禁止结算普通冒险节点' });
    }

    const {
      nodeId,
      outcome,
      party: submittedParty,
      bag: submittedBag,
      moneyDelta,
      caughtMon: rawCaughtMon,
      wildSpeciesId: submittedSpecies,
      faintedInBattle: submittedFaints,
      gimmickCharges: submittedCharges,
      grantCharmId,
      grantCurseId,
      battleSimWager,
      battleSimTargetMonUid,
      contestCapturedMon,
      shrineDropMonUid,
      labAdoptedMon,
      labOfferIndex,
      labTakeSupply,
      labReplaceMonUid,
      labFallenSpeciesId,
      aiBattleReport,
    } = req.body;
    const node = run.nodes.find((n) => n.id === nodeId);
    if (!node) return reply.code(404).send({ error: 'Node not found' });
    if (run.completedNodeIds.includes(node.id)) {
      return reply.code(400).send({ error: '该节点已结算完成，无法重复领取奖励' });
    }
    const selectableNow = getSelectableNodeIds(run);
    if (!selectableNow.includes(node.id)) {
      return reply.code(400).send({ error: '节点尚未解锁，无法跳过路径直接结算' });
    }

    // Strict per-roomType outcome & caughtMon validation (closes BOSS/HIDEOUT/BATTLE_SIM softlock & fake CAUGHT exploits)
    if (node.roomType === 'BOSS' && outcome !== 'WIN' && outcome !== 'LOSE') {
      return reply.code(400).send({ error: '道馆/四天王/冠军战仅允许胜负结算' });
    }
    if (node.roomType === 'TEAM_HIDEOUT' && outcome !== 'WIN' && outcome !== 'LOSE') {
      return reply.code(400).send({ error: '反派据点首领战仅允许胜负结算' });
    }
    // Persist AI habit delta, Rival cross-battle memory & telemetry across WIN/LOSE (incl. extra-life)
    if (
      aiBattleReport &&
      (outcome === 'WIN' || outcome === 'LOSE') &&
      (node.roomType === 'BOSS' || node.roomType === 'MINIBOSS' || node.roomType === 'TEAM_HIDEOUT')
    ) {
      profile.aiPlayerModel = mergeAiHabitDelta(profile.aiPlayerModel, aiBattleReport.habitDelta);
      const isRivalNode = node.roomType === 'MINIBOSS' || (node.roomType === 'BOSS' && run.stage === 13);
      if (isRivalNode && getActiveAiRemoteConfig().config.rivalCrossBattleMemory) {
        run.rivalIntel = mergeRivalIntelDelta(run.rivalIntel, aiBattleReport.rivalIntelDelta);
      }
      recordAiBattleTelemetry(aiBattleReport.telemetry);
    }
    if (node.roomType === 'TEAM_HIDEOUT' && outcome === 'WIN') {
      const gruntCleared = Boolean(
        run.routeProgressByNode?.[node.id]?.clearedTrainerIds?.includes('hideout_grunt')
      );
      if (!gruntCleared) {
        return reply.code(400).send({ error: '请先击败反派据点外围守卫手下，再挑战首领' });
      }
    }
    if (node.roomType === 'BATTLE_SIM') {
      const simLocked = Boolean(run.battleSimStateByNode?.[node.id]?.lockedWager);
      const allowedOutcomes = simLocked ? ['WIN', 'LOSE'] : ['WIN', 'LOSE', 'EVENT_DONE'];
      if (!allowedOutcomes.includes(outcome)) {
        return reply.code(400).send({
          error: simLocked ? '已锁定赌注开战，模拟战斗仅允许胜负结算' : '模拟战斗仅允许胜负结算或开战前放弃离开',
        });
      }
    }
    const EVENT_ONLY_ROOMS = new Set(['RESTSTOP', 'SIGN', 'LAB', 'DARK_DEAL', 'SHRINE', 'GAMESHOW']);
    const isEventOnly = EVENT_ONLY_ROOMS.has(node.roomType);
    if (isEventOnly && outcome !== 'EVENT_DONE') {
      return reply.code(400).send({ error: '该事件房间仅支持 EVENT_DONE 结算' });
    }
    const WILD_CATCH_ROOMS = new Set(['ROUTE', 'WILD_DEN', 'HONEY_TREE', 'CATCHING_CONTEST', 'LEGENDARY']);
    if (rawCaughtMon && !WILD_CATCH_ROOMS.has(node.roomType)) {
      return reply.code(400).send({ error: '当前房间不支持野生捕获结算' });
    }

    // Enforce Rival Gatekeeper completion before leaving a scheduled ROUTE or RESTSTOP node
    if (node.roomType === 'ROUTE' && outcome !== 'LOSE' && shouldRouteSpawnGatekeeper(run, node)) {
      const rivalClearedInNode = Boolean(
        run.routeProgressByNode?.[node.id]?.clearedTrainerIds?.includes(`rival_${node.id}`)
      );
      if (!rivalClearedInNode) {
        return reply.code(400).send({ error: '请先击败本路线守门劲敌再离开' });
      }
    }
    if (node.roomType === 'RESTSTOP' && outcome !== 'LOSE' && shouldReststopSpawnRival(run, node)) {
      const rivalClearedInNode = Boolean(
        run.routeProgressByNode?.[node.id]?.clearedTrainerIds?.includes(`rival_${node.id}`)
      );
      if (!rivalClearedInNode) {
        return reply.code(400).send({ error: '请先击败本站守门劲敌再离开' });
      }
    }

    const nodeSeed = getStaticNodeSeed(run, node);

    // Server-authoritative validation for grantCharmId / grantCurseId (ONLY DARK_DEAL & SHRINE!)
    let validatedCharmId: string | undefined;
    let validatedCurseId: string | undefined;
    const shrineBuilt =
      node.roomType === 'SHRINE' ? buildShrineContractForNode(run, nodeSeed) : undefined;
    if (grantCharmId || grantCurseId) {
      if (node.roomType === 'DARK_DEAL') {
        const offers = buildDarkDealOffersForNode(run, nodeSeed);
        const matched = offers.find((o) => o.charmId === grantCharmId && o.curseId === grantCurseId);
        if (!matched) {
          return reply.code(400).send({ error: '暗黑交易契约无效或与当期摊位不匹配' });
        }
        validatedCharmId = matched.charmId;
        validatedCurseId = matched.curseId;
      } else if (node.roomType === 'SHRINE' && shrineBuilt) {
        if (
          grantCharmId !== shrineBuilt.contract.grantCharmId ||
          grantCurseId !== shrineBuilt.contract.costCurseId
        ) {
          return reply.code(400).send({ error: '神殿契约无效，与当期祭坛护符或诅咒不匹配' });
        }
        validatedCharmId = shrineBuilt.contract.grantCharmId;
        validatedCurseId = shrineBuilt.contract.costCurseId;
      } else {
        return reply.code(400).send({ error: '当前房间不允许注入护符或诅咒' });
      }
    }

    // Pre-validate Shrine sacrifice target BEFORE mutating charms/curses (never allow sacrificing sole living mon!)
    if (node.roomType === 'SHRINE' && validatedCurseId === 'curse_party_limit' && shrineDropMonUid) {
      const projectedMaxParty = getMaxPartySize([...run.activeCurses, validatedCurseId]);
      if (run.party.length > projectedMaxParty) {
        const dropIdx = run.party.findIndex((m) => m.uid === shrineDropMonUid);
        if (dropIdx < 0) {
          return reply.code(400).send({ error: '未找到要献祭离队的队友' });
        }
        const hasOtherLiving = run.party.some((m, idx) => idx !== dropIdx && m.currentHp > 0);
        if (!hasOtherLiving) {
          return reply.code(400).send({ error: '不能放生队伍中唯一存活的宝可梦' });
        }
      }
    }

    // Pre-validate LAB adoption / supply choice BEFORE mutating state (C1, C6)
    let resolvedLabOffer: RogueMonInstance | null = null;
    if (node.roomType === 'LAB') {
      const wantsAdopt = labOfferIndex !== undefined || Boolean(labAdoptedMon);
      if (labTakeSupply && wantsAdopt) {
        return reply.code(400).send({ error: '不能同时领养宝可梦与领取补给箱' });
      }
      if (wantsAdopt) {
        const savedLab = run.labOffersByNode?.[node.id];
        if (!savedLab || savedLab.offers.length === 0) {
          return reply.code(400).send({ error: '请先进入博士实验室查看培育搭档' });
        }
        const matchedOffer =
          typeof labOfferIndex === 'number' && Number.isInteger(labOfferIndex)
            ? savedLab.offers[labOfferIndex]
            : savedLab.offers.find(
                (o) =>
                  (labAdoptedMon?.uid && o.uid === labAdoptedMon.uid) ||
                  (labAdoptedMon?.speciesId && o.speciesId === labAdoptedMon.speciesId)
              );
        if (!matchedOffer) {
          return reply.code(400).send({ error: '所选实验室搭档无效或与当前展台不匹配' });
        }
        const curMaxParty = getMaxPartySize(run.activeCurses);
        if (run.party.length >= curMaxParty && !labReplaceMonUid) {
          return reply.code(400).send({ error: '队伍已满，请选择需要替换的队友' });
        }
        if (labReplaceMonUid) {
          const replaceIdx = run.party.findIndex((m) => m.uid === labReplaceMonUid);
          if (replaceIdx < 0) {
            return reply.code(400).send({ error: '未找到要替换的队伍成员' });
          }
          if (
            run.activeCurses?.includes('curse_species_clause') &&
            run.party.some((m, idx) => idx !== replaceIdx && m.speciesId === matchedOffer.speciesId)
          ) {
            return reply.code(400).send({ error: '受同种禁令诅咒限制，队伍中已有其他同种宝可梦' });
          }
        } else if (
          run.activeCurses?.includes('curse_species_clause') &&
          run.party.some((m) => m.speciesId === matchedOffer.speciesId)
        ) {
          return reply.code(400).send({ error: '受同种禁令诅咒限制，无法领养队伍中已有的同种宝可梦' });
        }
        resolvedLabOffer = structuredClone(matchedOffer);
      }
    }

    // Capture HONEY_TREE & CATCHING_CONTEST authoritative encounters BEFORE any mutation/cleanup (C2, C3, C10)
    const honeyLocked =
      node.roomType === 'HONEY_TREE' ? run.honeyTreeEncounterByNode?.[node.id] : undefined;
    let authoritativeHoneyMon: RogueMonInstance | null = null;
    if (node.roomType === 'HONEY_TREE' && outcome === 'CAUGHT') {
      if (!honeyLocked) {
        return reply.code(400).send({ error: '请先进入甜蜜树节点遭遇宝可梦' });
      }
      if (!rawCaughtMon) {
        return reply.code(400).send({ error: '缺少甜蜜树捕获目标数据' });
      }
      const safeHp =
        typeof rawCaughtMon.currentHp === 'number' && rawCaughtMon.currentHp > 0
          ? Math.min(honeyLocked.mon.maxHp, Math.max(1, Math.round(rawCaughtMon.currentHp)))
          : honeyLocked.mon.maxHp;
      const safeBall = sanitizePokeballId(rawCaughtMon.pokeball, honeyLocked.mon.pokeball);
      authoritativeHoneyMon = {
        ...structuredClone(honeyLocked.mon),
        uid: typeof rawCaughtMon.uid === 'string' && rawCaughtMon.uid ? rawCaughtMon.uid : honeyLocked.mon.uid,
        currentHp: safeHp,
        status: typeof rawCaughtMon.status === 'string' ? rawCaughtMon.status : '',
        pokeball: safeBall,
      };
    }

    const savedContest =
      node.roomType === 'CATCHING_CONTEST' ? run.catchingContestByNode?.[node.id] : undefined;
    const contestScore = savedContest?.settledResult;
    if (node.roomType === 'CATCHING_CONTEST') {
      const error = contestClaimError(run, req.body, contestScore);
      if (error) return reply.code(409).send({ error });
      if (contestScore && (!savedContest || !validContest(savedContest.data, contestScore, run, node.id))) {
        return reply.code(409).send({ error: contestChanged });
      }
      if (!req.body.contestAction && savedContest?.legacyBasis && savedContest.legacyBasis !== legacyBasis(run)) {
        return reply.code(409).send({ error: contestChanged });
      }
    } else if (req.body.contestAction || req.body.contestRunId) {
      return reply.code(409).send({ error: contestChanged });
    }
    const advanceOnly = contestScore?.awardApplied === true;
    const reserved = contestScore?.pendingBattle;
    const legacyRead = !!contestScore && !reserved && req.body.contestAction === 'legacy';
    const party = legacyRead ? run.party : submittedParty;
    const bag = legacyRead ? run.bag : submittedBag;
    const wildSpeciesId = contestScore?.speciesId ?? submittedSpecies;
    const faintedInBattle = reserved ? reserved.faintedInBattle : legacyRead ? 0 : submittedFaints;
    const gimmickCharges = reserved ? reserved.gimmickCharges : legacyRead ? undefined : submittedCharges;

    let authoritativeContestMon: RogueMonInstance | null = null;
    let contestCandidateSpeciesId: string | undefined;
    let contestPreComputedWin = false;
    const effectiveOutcome =
      node.roomType === 'CATCHING_CONTEST' && savedContest?.settledResult
        ? savedContest.settledResult.outcome
        : outcome;
    if (node.roomType === 'CATCHING_CONTEST') {
      if (savedContest?.settledResult) {
        contestCandidateSpeciesId = savedContest.settledResult.speciesId;
        if (savedContest.settledResult.outcome === 'CAUGHT' && savedContest.settledResult.caughtMon) {
          authoritativeContestMon = structuredClone(savedContest.settledResult.caughtMon);
          contestPreComputedWin = savedContest.settledResult.wonPrize;
        }
      } else if (outcome === 'CAUGHT') {
        if (!savedContest) {
          return reply.code(400).send({ error: '请先进入捕虫大赛节点选择参赛目标' });
        }
        const submittedMon = contestCapturedMon ?? rawCaughtMon;
        if (!submittedMon) {
          return reply.code(400).send({ error: '缺少捕虫大赛捕获目标数据' });
        }
        const matchedCand = savedContest.data.candidates.find(
          (c) => c.mon.speciesId === submittedMon.speciesId
        );
        if (!matchedCand) {
          return reply.code(400).send({ error: '提交的宝可梦不在本届捕虫大赛候选名单内' });
        }
        contestCandidateSpeciesId = matchedCand.mon.speciesId;
        const dex = getDexSpeciesById(matchedCand.mon.speciesId);
        const statKey = savedContest.data.scoringStat ?? 'spe';
        const statBase = dex?.baseStats?.[statKey] ?? 70;
        const ivVal = matchedCand.mon.ivs[statKey] ?? 15;
        const score = Math.round(
          statBase * 2.5 +
            (dex?.bst ?? 400) * 0.4 +
            ivVal * 2 +
            (dex?.types?.includes(savedContest.data.themeType) ? 65 : 0) +
            (matchedCand.mon.shiny ? 90 : 0)
        );
        contestPreComputedWin = score >= savedContest.data.targetScore;
        const safeHp =
          typeof submittedMon.currentHp === 'number' && submittedMon.currentHp > 0
            ? Math.min(matchedCand.mon.maxHp, Math.max(1, Math.round(submittedMon.currentHp)))
            : matchedCand.mon.maxHp;
        const safeBall = sanitizePokeballId(submittedMon.pokeball, matchedCand.mon.pokeball);
        authoritativeContestMon = {
          ...structuredClone(matchedCand.mon),
          uid: typeof submittedMon.uid === 'string' && submittedMon.uid ? submittedMon.uid : matchedCand.mon.uid,
          currentHp: safeHp,
          status: typeof submittedMon.status === 'string' ? submittedMon.status : '',
          pokeball: safeBall,
        };
      }
    }

    const caughtMon =
      node.roomType === 'HONEY_TREE'
        ? authoritativeHoneyMon
        : node.roomType === 'CATCHING_CONTEST'
          ? authoritativeContestMon
          : WILD_CATCH_ROOMS.has(node.roomType)
            ? rawCaughtMon
            : null;

    const clampedMoneyDelta =
      isEventOnly || node.roomType === 'CATCHING_CONTEST'
        ? 0
        : clampBattleMoneyDelta(run, moneyDelta, 'NODE');

    if (validatedCharmId) {
      const cMeta = getCharmCurseMeta(validatedCharmId);
      const canStack = cMeta?.stackable !== false;
      if (cMeta && (canStack || !run.activeCharms.includes(validatedCharmId))) {
        run.activeCharms = [...run.activeCharms, validatedCharmId];
      }
    }
    if (validatedCurseId) {
      const cuMeta = getCharmCurseMeta(validatedCurseId);
      const canStack = cuMeta?.stackable !== false;
      if (cuMeta && (canStack || !run.activeCurses.includes(validatedCurseId))) {
        run.activeCurses = [...run.activeCurses, validatedCurseId];
      }
    }

    const maxParty = getMaxPartySize(run.activeCurses);
    const isBattleSim = node.roomType === 'BATTLE_SIM';
    const isGameshow = node.roomType === 'GAMESHOW';
    const runMaxStages = run.maxStages ?? MAX_BOSS_STAGES;
    const isFinalChampionWin = node.roomType === 'BOSS' && run.stage + 1 >= runMaxStages && effectiveOutcome === 'WIN';
    // A contest reservation still contains every original teammate, before a
    // chosen replacement is applied. Never count its stale claim body instead.
    const reportedParty = reserved?.party ?? (Array.isArray(party) ? party : run.party);
    const joinedUid = !reserved && effectiveOutcome === 'CAUGHT' ? caughtMon?.uid : undefined;
    const hasBattle = !advanceOnly && !legacyRead && !isBattleSim && effectiveOutcome !== 'EVENT_DONE';
    const faintedPlayerUids = reserved ? reserved.faintedPlayerUids
      : legacyRead || advanceOnly ? undefined : req.body.faintedPlayerUids;
    if ((!isEventOnly && !isBattleSim && !advanceOnly && !validPartnerTransition(run, reportedParty, caughtMon)) ||
        (faintedPlayerUids !== undefined && (!hasBattle || (!reserved && !Array.isArray(party)))) ||
        (hasBattle && !acceptsBattleFaints(run.party, reportedParty, faintedInBattle, faintedPlayerUids, joinedUid, maxParty))) {
      return reply.code(409).send({ error: memberChanged });
    }
    const actualNodeFainted = hasBattle
      ? countBattleFaints(run.party, reportedParty, faintedInBattle, joinedUid, maxParty)
      : 0;
    let releasedMons: FallenMonRecord[] = [];
    let preReleasePartyForExtraLife: RogueMonInstance[] = run.party;
    const prevFallenLen = run.fallenMons?.length ?? 0;
    let caughtDroppedBySpeciesClause = false;

    const trimPartyToMaxServerSide = (targetParty: RogueMonInstance[], targetBag: RunBag, explicitDropUid?: string) => {
      if (explicitDropUid && targetParty.length > maxParty) {
        const dropIdx = targetParty.findIndex((m) => m.uid === explicitDropUid);
        if (dropIdx >= 0) {
          const [dropped] = targetParty.splice(dropIdx, 1);
          if (dropped?.item) returnItemNameToBag(targetBag, dropped.item);
        }
      }
      while (targetParty.length > maxParty) {
        // Prefer dropping already-fainted teammates first so living mons are protected
        const faintedIdx = targetParty.findIndex((m) => m.currentHp <= 0);
        const dropIdx = faintedIdx >= 0 ? faintedIdx : targetParty.length - 1;
        const [dropped] = targetParty.splice(dropIdx, 1);
        if (dropped?.item) returnItemNameToBag(targetBag, dropped.item);
      }
    };

    // EVENT_ONLY_ROOMS NEVER trust client party/bag payloads (closes C1 arbitrary party/bag forgery!)
    if (isEventOnly) {
      if (node.roomType === 'LAB') {
        if (labTakeSupply) {
          run.bag.balls['great-ball'] = (run.bag.balls['great-ball'] ?? 0) + 3;
          run.bag.heals['super-potion'] = (run.bag.heals['super-potion'] ?? 0) + 2;
        } else if (resolvedLabOffer) {
          if (labReplaceMonUid) {
            const replaceIdx = run.party.findIndex((m) => m.uid === labReplaceMonUid);
            if (replaceIdx >= 0) {
              const prevReplaced = run.party[replaceIdx];
              if (prevReplaced?.item) returnItemNameToBag(run.bag, prevReplaced.item);
              run.party = [
                ...run.party.slice(0, replaceIdx),
                resolvedLabOffer,
                ...run.party.slice(replaceIdx + 1),
              ];
            }
          } else {
            run.party = [...run.party, resolvedLabOffer];
          }
          const removeSp = labFallenSpeciesId || resolvedLabOffer.speciesId;
          if (run.fallenMons && run.fallenMons.length > 0) {
            const fIdx = run.fallenMons.findIndex((f) => f.speciesId === removeSp);
            if (fIdx >= 0) {
              run.fallenMons = [...run.fallenMons.slice(0, fIdx), ...run.fallenMons.slice(fIdx + 1)];
            }
          }
        }
      } else if (node.roomType === 'SHRINE' && validatedCharmId && shrineBuilt) {
        const ivKeys: Array<keyof RogueMonInstance['ivs']> = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
        if (shrineBuilt.contract.variantId === 'war_altar') {
          const ivBonus = shrineBuilt.contract.ivBonusAll ?? 4;
          run.party = run.party.map((m) => {
            if (m.currentHp <= 0) return m;
            const nextIvs = { ...m.ivs };
            for (const k of ivKeys) nextIvs[k] = Math.min(31, nextIvs[k] + ivBonus);
            const sp = getDexSpeciesById(m.speciesId);
            const newMax = sp ? calcMaxHp(sp.baseStats.hp, nextIvs.hp, m.evs.hp, m.level) : m.maxHp;
            const nextHp = Math.min(newMax, m.currentHp + Math.max(0, newMax - m.maxHp));
            return { ...m, ivs: nextIvs, maxHp: newMax, currentHp: nextHp };
          });
        } else if (shrineBuilt.contract.variantId === 'vitality_spring') {
          run.party = run.party.map((m) =>
            m.currentHp > 0
              ? {
                  ...m,
                  currentHp: m.maxHp,
                  status: '',
                  moves: m.moves.map((mv) => ({ ...mv, pp: mv.maxPp })),
                }
              : m
          );
          if (run.healingFlaskEnabled) {
            const maxFlask = getMaxFlaskCharges(profile.hubUpgrades);
            run.flaskCharges = maxFlask;
            run.flaskMaxCharges = maxFlask;
          }
        } else if (shrineBuilt.contract.variantId === 'relic_altar') {
          run.bag.heals['rare-candy'] = (run.bag.heals['rare-candy'] ?? 0) + 2;
          const relicId = shrineBuilt.relicItemId ?? 'leftovers';
          run.bag.heldItems = run.bag.heldItems ?? {};
          run.bag.heldItems[relicId] = (run.bag.heldItems[relicId] ?? 0) + 1;
        }
        const nextParty = [...run.party];
        trimPartyToMaxServerSide(nextParty, run.bag, shrineDropMonUid);
        run.party = nextParty;
      } else if (node.roomType === 'DARK_DEAL') {
        // Never retroactively strip existing party duplicates on curse_species_clause (C11); only enforce maxParty if reduced
        const nextParty = [...run.party];
        trimPartyToMaxServerSide(nextParty, run.bag);
        run.party = nextParty;
      }
      preReleasePartyForExtraLife = run.party;
    } else if (!isBattleSim && !advanceOnly) {
      // The persisted judge result, never a stale claim body, owns this battle.
      const staged = reserved && applyContestReservation(run, reserved, authoritativeContestMon, returnItemNameToBag);
      let nextParty = staged?.party ?? (Array.isArray(party) ? [...party] : [...run.party]);
      const nextBag: RunBag = staged?.bag ?? bag ?? run.bag;

      // Catching Contest uses 3 free Park Balls: never let client overwrite real Pokéball inventory!
      if (node.roomType === 'CATCHING_CONTEST') {
        nextBag.balls = { ...run.bag.balls };
      }

      // Stamp authoritative Honey Tree / Catching Contest mon into nextParty so client cannot forge stats/species
      const authoritativeStampedMon = authoritativeHoneyMon ?? authoritativeContestMon;
      const legacyContestChoice: ContestChoice | undefined =
        node.roomType === 'CATCHING_CONTEST' && legacyRead ? req.body.contestChoice : undefined;
      if (authoritativeStampedMon) {
        const stampedIdx = nextParty.findIndex((m) => m.uid === authoritativeStampedMon.uid);
        if (stampedIdx >= 0) {
          nextParty[stampedIdx] = structuredClone(authoritativeStampedMon);
        } else if (legacyContestChoice?.kind === 'replace') {
          const replaceIdx = nextParty.findIndex((m) => m.uid === legacyContestChoice.uid);
          if (replaceIdx >= 0) {
            const replaced = nextParty[replaceIdx];
            if (replaced?.item) returnItemNameToBag(nextBag, replaced.item);
            nextParty[replaceIdx] = structuredClone(authoritativeStampedMon);
          } else if (nextParty.length < maxParty) {
            nextParty.push(structuredClone(authoritativeStampedMon));
          }
        } else if (
          nextParty.length < maxParty &&
          reserved?.choice.kind !== 'safari' &&
          legacyContestChoice?.kind !== 'safari'
        ) {
          nextParty.push(structuredClone(authoritativeStampedMon));
        }
      }

      const returnHeldItemToBag = (itemName?: string) => {
        returnItemNameToBag(nextBag, itemName);
      };

      reconcilePostBattlePartyEvos(run, nextParty, profile);

      preReleasePartyForExtraLife = staged ? staged.reorder(nextParty) : nextParty;
      const willTriggerExtraLifeMutualKo =
        effectiveOutcome !== 'LOSE' &&
        !isFinalChampionWin &&
        nextParty.length > 0 &&
        nextParty.every((m) => m.currentHp <= 0) &&
        Boolean(run.activeCharms?.includes('charm_extra_life'));
      const skipRelease = effectiveOutcome === 'LOSE' || isFinalChampionWin || willTriggerExtraLifeMutualKo;
      const releaseRes = applyReleaseOnFaint(run, nextParty, nextBag, skipRelease, profile);
      releasedMons = releaseRes.releasedMons;
      const survivingAfterRelease = willTriggerExtraLifeMutualKo ? [] : releaseRes.survivingParty;

      let finalSurviving = survivingAfterRelease;
      const droppedForBag: RogueMonInstance[] = [];
      if (run.activeCurses?.includes('curse_species_clause')) {
        const seenSp = new Set<string>();
        finalSurviving = [];
        for (const m of survivingAfterRelease) {
          if (seenSp.has(m.speciesId)) {
            droppedForBag.push(m);
            if (caughtMon && m.uid === caughtMon.uid) {
              caughtDroppedBySpeciesClause = true;
            }
          } else {
            seenSp.add(m.speciesId);
            finalSurviving.push(m);
          }
        }
      }
      if (finalSurviving.length > maxParty) {
        const overflow = finalSurviving.slice(maxParty);
        droppedForBag.push(...overflow);
        if (caughtMon && overflow.some((m) => m.uid === caughtMon.uid)) {
          caughtDroppedBySpeciesClause = true;
        }
        finalSurviving = finalSurviving.slice(0, maxParty);
      }
      for (const dm of droppedForBag) {
        if (dm.item) returnHeldItemToBag(dm.item);
      }

      const prevGimmickCharges = run.bag.heals['gimmick-charge'] ?? 0;
      const nextGimmickCharges = nextBag.heals?.['gimmick-charge'] ?? prevGimmickCharges;
      run.party = staged ? staged.reorder(finalSurviving) : finalSurviving;
      run.bag = nextBag;
      syncRunGimmickChargesAfterBattle(run, gimmickCharges, prevGimmickCharges, nextGimmickCharges);
    }

    // Never double-stack moneyDelta on BATTLE_SIM / EVENT_ONLY / CATCHING_CONTEST!
    if (!isBattleSim && !isEventOnly && node.roomType !== 'CATCHING_CONTEST') {
      run.money = Math.max(0, run.money + clampedMoneyDelta);
    }

    if (actualNodeFainted > 0) {
      run.stats.faintedCount += actualNodeFainted;
    }

    // Track authoritative room achievements & settlement summary text
    let battleSimSummaryZh: string | undefined;
    let gameshowSummaryZh: string | undefined;
    let gameshowWonAll = false;
    let contestActuallyWon = false;

    // 1. Server-authoritative GAMESHOW dynamic tiered prize payout
    if (isGameshow) {
      const gsNodeSeed = getStaticNodeSeed(run, node);
      const gsSession = run.gameshowSessionByNode?.[node.id];
      const gsWins = gsSession && gsSession.status !== 'lost' && gsSession.status !== 'claimed' ? gsSession.wins : 0;
      if (gsSession && gsSession.status !== 'claimed') {
        if (gsWins >= 1) {
          const tier = Math.min(3, gsWins) as 1 | 2 | 3;
          if (tier === 3) gameshowWonAll = true;
          const bundle = rollGameshowPrizeTier(run, gsNodeSeed, tier);
          applyGameshowPrizeToRun(run, bundle);
          gameshowSummaryZh = `${tier === 3 ? '大满贯领奖' : '问答领奖'}：${bundle.summaryZh}`;
        } else if (gsSession.lastResult) {
          // Only pay participation consolation if player actually answered at least 1 round
          run.money += 150;
          gameshowSummaryZh = '安慰奖：+₽150';
        }
        gsSession.status = 'claimed';
      }
    }

    // 2. Authentic GBA-inspired BATTLE_SIM true-risk / high-reward wager settlement (Option A, server-locked wager!)
    if (isBattleSim && (effectiveOutcome === 'WIN' || effectiveOutcome === 'LOSE')) {
      const simState = run.battleSimStateByNode?.[node.id];
      const wager = simState?.lockedWager ?? battleSimWager ?? 'held_item';
      const lockedTargetUid = simState?.lockedTargetMonUid ?? battleSimTargetMonUid;
      const ivKeys: Array<keyof RogueMonInstance['ivs']> = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
      const resolveIvTarget = () => {
        if (lockedTargetUid) {
          const picked = run.party.find((m) => m.uid === lockedTargetUid);
          if (picked) return picked;
        }
        return (
          run.party.find((m) => m.currentHp > 0 && ivKeys.some((k) => m.ivs[k] < 31)) ??
          run.party.find((m) => m.currentHp > 0) ??
          run.party[0]
        );
      };

      if (effectiveOutcome === 'WIN') {
        if (wager === 'money') {
          const winCash = 2000 + run.stage * 300;
          run.money += winCash;
          battleSimSummaryZh = `模拟战大胜！赢得赌注 +₽${winCash.toLocaleString()}`;
        } else if (wager === 'iv_boost') {
          const targetMon = resolveIvTarget();
          if (targetMon) {
            for (const k of ivKeys) targetMon.ivs[k] = Math.min(31, targetMon.ivs[k] + 8);
            const sp = getDexSpeciesById(targetMon.speciesId);
            if (sp) {
              const newMax = calcMaxHp(sp.baseStats.hp, targetMon.ivs.hp, targetMon.evs.hp, targetMon.level);
              if (targetMon.currentHp > 0) {
                targetMon.currentHp = Math.min(newMax, targetMon.currentHp + Math.max(0, newMax - targetMon.maxHp));
              }
              targetMon.maxHp = newMax;
            }
          }
          run.money += 400;
          battleSimSummaryZh = `模拟战大胜！${targetMon ? getSpeciesZh(targetMon.speciesId, targetMon.name) : '搭档'} 全 6 项个体 +8，另获 ₽400`;
        } else {
          const itemId =
            simState?.itemPrizeId ??
            pickStageHeldItem(Math.min(13, run.stage + 2), `${nodeSeed}-sim-reward`)?.id ??
            'leftovers';
          const itemNameZh = simState?.itemPrizeNameZh ?? getHeldItemMeta(itemId)?.nameZh ?? itemId;
          run.bag.heldItems = run.bag.heldItems ?? {};
          run.bag.heldItems[itemId] = (run.bag.heldItems[itemId] ?? 0) + 1;
          run.money += 400;
          battleSimSummaryZh = `模拟战大胜！赢得 ${itemNameZh} ×1 + ₽400`;
        }
      } else {
        // Option A authentic loss penalty!
        if (wager === 'money') {
          const lostCash = Math.floor(run.money * 0.4);
          run.money = Math.max(0, run.money - lostCash);
          battleSimSummaryZh = `模拟战落败，扣除 40% 赌注现金（-₽${lostCash.toLocaleString()}）`;
        } else if (wager === 'iv_boost') {
          const targetMon = resolveIvTarget();
          if (targetMon) {
            for (const k of ivKeys) targetMon.ivs[k] = Math.max(0, targetMon.ivs[k] - 6);
            const sp = getDexSpeciesById(targetMon.speciesId);
            if (sp) {
              const newMax = calcMaxHp(sp.baseStats.hp, targetMon.ivs.hp, targetMon.evs.hp, targetMon.level);
              targetMon.maxHp = newMax;
              if (targetMon.currentHp > 0) {
                targetMon.currentHp = Math.max(1, Math.min(newMax, targetMon.currentHp));
              }
            }
          }
          battleSimSummaryZh = `模拟战落败，${targetMon ? getSpeciesZh(targetMon.speciesId, targetMon.name) : '搭档'} 全 6 项个体 -6`;
        } else {
          // Forfeit up to 2 regular consumable supplies (excluding rare-candy, ability items, pp-up, master-ball)
          const PROTECTED_HEALS = new Set(['rare-candy', 'ability-patch', 'ability-capsule', 'pp-up']);
          let taken = 0;
          const healKeys = (Object.keys(run.bag.heals) as Array<keyof typeof run.bag.heals>).filter(
            (hk) => !PROTECTED_HEALS.has(String(hk))
          );
          for (const hk of healKeys) {
            while (taken < 2 && (run.bag.heals[hk] ?? 0) > 0) {
              run.bag.heals[hk] = Math.max(0, (run.bag.heals[hk] ?? 0) - 1);
              taken++;
            }
            if (taken >= 2) break;
          }
          const ballKeys = (Object.keys(run.bag.balls) as PokeballId[]).filter((b) => b !== 'master-ball');
          for (const bk of ballKeys) {
            while (taken < 2 && (run.bag.balls[bk] ?? 0) > 0) {
              run.bag.balls[bk] = Math.max(0, (run.bag.balls[bk] ?? 0) - 1);
              taken++;
            }
            if (taken >= 2) break;
          }
          if (taken < 2) {
            const penaltyCash = Math.floor(run.money * 0.25);
            run.money = Math.max(0, run.money - penaltyCash);
            battleSimSummaryZh = `模拟战落败，没收 ${taken} 件常规补给并扣除 25% 现金（-₽${penaltyCash.toLocaleString()}）`;
          } else {
            battleSimSummaryZh = `模拟战落败，没收背包常规补给 ×${taken}`;
          }
        }
      }
      if (run.battleSimStateByNode?.[node.id]) {
        delete run.battleSimStateByNode[node.id];
      }
    } else if (node.roomType === 'TEAM_HIDEOUT' && effectiveOutcome === 'WIN') {
      const linksToLegendary = node.nextIds.some(
        (nid) => run.nodes.find((n) => n.id === nid)?.roomType === 'LEGENDARY'
      );
      const isLeaderHideout = run.stage >= 5 || linksToLegendary;
      const rewardItem = pickStageHeldItem(run.stage, `${nodeSeed}-bonus-reward`);
      if (rewardItem) {
        run.bag.heldItems = run.bag.heldItems ?? {};
        run.bag.heldItems[rewardItem.id] = (run.bag.heldItems[rewardItem.id] ?? 0) + 1;
      }
      if (isLeaderHideout) {
        // Authentic GBA Pre-Legend Hideout Leader Reward: Guaranteed Master Ball x1!
        run.bag.balls['master-ball'] = (run.bag.balls['master-ball'] ?? 0) + 1;
        run.stats.defeatedEvilTeamBoss = true;
      } else {
        // Authentic GBA Early Hideout Admin Reward: Guaranteed Rare Candy x2!
        run.bag.heals['rare-candy'] = (run.bag.heals['rare-candy'] ?? 0) + 2;
      }
    } else if (node.roomType === 'MINIBOSS' && effectiveOutcome === 'WIN') {
      const rewardItem = pickStageHeldItem(run.stage, `${nodeSeed}-bonus-reward`);
      if (rewardItem) {
        run.bag.heldItems = run.bag.heldItems ?? {};
        run.bag.heldItems[rewardItem.id] = (run.bag.heldItems[rewardItem.id] ?? 0) + 1;
      }
    } else if (node.roomType === 'CATCHING_CONTEST' && !advanceOnly) {
      if (effectiveOutcome === 'CAUGHT' && authoritativeContestMon && !caughtDroppedBySpeciesClause) {
        contestActuallyWon = contestPreComputedWin;
        if (contestActuallyWon) {
          const rewardItem = pickStageHeldItem(run.stage, `${nodeSeed}-bonus-reward`);
          if (rewardItem) {
            run.bag.heldItems = run.bag.heldItems ?? {};
            run.bag.heldItems[rewardItem.id] = (run.bag.heldItems[rewardItem.id] ?? 0) + 1;
          }
          run.money += 1000 + run.stage * 100;
        } else {
          // Server-side non-champion catch consolation
          run.money += 150 + run.stage * 25;
        }
      } else if (effectiveOutcome === 'WIN') {
        // Server-side KO consolation
        run.money += 100 + run.stage * 20;
      }
    }

    const unlockedNotices: AchievementUnlockNotice[] = [];
    const completedSet = new Set(profile.completedQuests);

    const pushUnlocks = (notices: AchievementUnlockNotice[]) => {
      let added = false;
      for (const n of notices) {
        if (!completedSet.has(n.questId)) {
          completedSet.add(n.questId);
          profile.completedQuests.push(n.questId);
          unlockedNotices.push(n);
          added = true;
        }
      }
      if (added) {
        syncClaimedAchievementCosmetics(profile);
      }
    };

    const questCtx = {
      roomType: node.roomType,
      ...buildRunQuestEvalBase(profile, run.patchMode),
    };

    if (
      !isBattleSim &&
      (node.roomType === 'BOSS' || node.roomType === 'MINIBOSS' || node.roomType === 'TEAM_HIDEOUT')
    ) {
      syncRunContractStats(run, preReleasePartyForExtraLife);
      // Evaluate TRAINER_BATTLE_START guards against the pre-release party so fainted/extra-life
      // teammates cannot bypass Monotype or no_legend_clear guards.
      const trainerStartRun: RunState = {
        ...run,
        party: preReleasePartyForExtraLife,
      };
      pushUnlocks(
        evaluateQuestUnlocks(ACHIEVEMENTS_CATALOG, completedSet, 'TRAINER_BATTLE_START', trainerStartRun, questCtx)
      );
      if (trainerStartRun.failedQuestIds) {
        run.failedQuestIds = trainerStartRun.failedQuestIds;
      }
    }

    if (!isBattleSim && !advanceOnly) {
      // A reserved capture can remove a fainted teammate before the final roster is assembled.
      checkAndMarkPartnerFainted(run, run.initialStarterUid && reserved ? reserved.party : preReleasePartyForExtraLife,
        faintedPlayerUids);
    }

    const effectiveRecordedCaught = advanceOnly || caughtDroppedBySpeciesClause ? null : caughtMon;
    const newlyRecordedMon = effectiveRecordedCaught ?? (node.roomType === 'LAB' ? resolvedLabOffer : null);
    if (newlyRecordedMon) {
      if (effectiveRecordedCaught) {
        run.stats.monsCaught += 1;
        if (effectiveRecordedCaught.shiny) {
          run.stats.shinyCaught += 1;
          profile.totalShinyCaught = (profile.totalShinyCaught ?? 0) + 1;
        }
      }
      run.speciesCatchCounts = run.speciesCatchCounts ?? {};
      run.speciesCatchCounts[newlyRecordedMon.speciesId] =
        (run.speciesCatchCounts[newlyRecordedMon.speciesId] ?? 0) + 1;
      const isLegend = isLegendaryOrMythicalSpecies(newlyRecordedMon.speciesId);
      if (effectiveRecordedCaught && isLegend) run.stats.legendsCaught += 1;
      pushToSafariWildPool(profile, newlyRecordedMon, isLegend ? 30 : 14);
      if (effectiveRecordedCaught?.uniqueMeta?.uniqueId) {
        markUniqueOfferCaptured(run, profile, effectiveRecordedCaught.uniqueMeta.uniqueId, effectiveRecordedCaught.shiny);
      }
      if (effectiveRecordedCaught) {
        pushUnlocks(
          evaluateQuestUnlocks(ACHIEVEMENTS_CATALOG, completedSet, 'MON_CAUGHT', run, {
            ...questCtx,
            caughtShiny: Boolean(effectiveRecordedCaught.shiny),
            caughtLegendary: isLegend,
          })
        );
        if (effectiveRecordedCaught.shiny) {
          pushUnlocks(
            evaluateQuestUnlocks(ACHIEVEMENTS_CATALOG, completedSet, 'SHINY_CAUGHT', run, {
              ...questCtx,
              caughtShiny: true,
              caughtLegendary: isLegend,
            })
          );
        }
      }
      pushUnlocks(evaluateQuestUnlocks(ACHIEVEMENTS_CATALOG, completedSet, 'POKEDEX_UPDATE', run, questCtx));
      if (effectiveRecordedCaught && isLegend) {
        pushUnlocks(
          evaluateQuestUnlocks(ACHIEVEMENTS_CATALOG, completedSet, 'LEGEND_CAUGHT', run, {
            ...questCtx,
            caughtLegendary: true,
          })
        );
      }
      if (effectiveRecordedCaught) {
        run.wildChain = updateWildChainState(run.wildChain, 'CAUGHT', effectiveRecordedCaught.speciesId);
      }
    } else if (
      !advanceOnly && (node.roomType === 'WILD_DEN' || node.roomType === 'HONEY_TREE' || node.roomType === 'CATCHING_CONTEST') &&
      (effectiveOutcome === 'WIN' || effectiveOutcome === 'FLED')
    ) {
      const resolvedWildSpId =
        wildSpeciesId ||
        honeyLocked?.mon.speciesId ||
        contestCandidateSpeciesId;
      run.wildChain = updateWildChainState(run.wildChain, effectiveOutcome, resolvedWildSpId);
    }

    if (actualNodeFainted > 0) {
      pushUnlocks(evaluateQuestUnlocks(ACHIEVEMENTS_CATALOG, completedSet, 'MON_FAINTED', run, questCtx));
    }

    if ((effectiveOutcome === 'LOSE' || (!isBattleSim && run.party.length === 0)) && !isBattleSim) {
      // Extra Life Charm: consume charm and revive entire party at full HP (works on both LOSE and mutual-KO 0-party!)
      if (run.activeCharms?.includes('charm_extra_life')) {
        const ashIdx = run.activeCharms.indexOf('charm_extra_life');
        if (ashIdx >= 0) run.activeCharms.splice(ashIdx, 1);
        run.fallenMons = (run.fallenMons ?? []).slice(0, prevFallenLen);
        run.party = preReleasePartyForExtraLife.slice(0, maxParty).map((m) => ({
          ...m,
          currentHp: m.maxHp,
          status: '',
          moves: m.moves.map((mv) => ({ ...mv, pp: mv.maxPp })),
        }));
        if (savedContest && contestScore) {
          // The prize, inventory, faint and charm have all been applied.
          // The active node still has its original, uncompleted exit step.
          delete contestScore.pendingBattle;
          delete savedContest.legacyBasis;
          contestScore.awardApplied = true;
        }
        store.saveRunAndProfile(run, profile);
        return {
          run,
          profile,
          selectableNodeIds: getSelectableNodeIds(run),
          newlyUnlocked: unlockedNotices,
          extraLifeTriggered: true,
        };
      }

      const { score } = settleRunOutcome(run, profile, false);
      pushUnlocks(evaluateQuestUnlocks(ACHIEVEMENTS_CATALOG, completedSet, 'RUN_END', run, questCtx));
      store.saveRunAndProfile(run, profile);
      return { run, profile, selectableNodeIds: [], newlyUnlocked: unlockedNotices, finalScore: score };
    }

    // Per-node cleanup AFTER charm_extra_life early return so reviving does not wipe active room state!
    if (node.roomType === 'HONEY_TREE') {
      if (run.honeyTreeEncounterByNode?.[node.id]) {
        delete run.honeyTreeEncounterByNode[node.id];
      }
      run.honeyTreeBaitTypes = [];
      run.honeyTreeBaitType = undefined;
    }
    if (node.roomType === 'CATCHING_CONTEST' && run.catchingContestByNode?.[node.id]) {
      delete run.catchingContestByNode[node.id];
    }
    if (node.roomType === 'LAB' && run.labOffersByNode?.[node.id]) {
      delete run.labOffersByNode[node.id];
    }

    if (!isBattleSim && (effectiveOutcome === 'WIN' || effectiveOutcome === 'CAUGHT')) {
      run.stats.battlesWon += 1;
      if (effectiveOutcome === 'WIN') {
        profile.totalBattlesWon = (profile.totalBattlesWon ?? 0) + 1;
      }
      if (effectiveOutcome === 'WIN' && node.roomType !== 'BOSS') {
        run.levelOffset = advanceLevelOffsetAfterBattle(
          run.levelOffset,
          DEFAULT_LEVEL_OFFSET_STEP +
            (getCharacterCardById(run.equippedCardId || profile.equippedCardId || 'brendan').softCapStepBonus ?? 0)
        );
        run.softLevelCap = getSoftLevelCap(run.levelCap, run.levelOffset);
      }
      pushUnlocks(evaluateQuestUnlocks(ACHIEVEMENTS_CATALOG, completedSet, 'ANY_BATTLE_END', run, questCtx));
      if (effectiveOutcome === 'WIN') {
        let defeatedSpriteKey: string | null = null;
        if (node.roomType === 'BOSS') {
          const bossTid = run.bossTrainerIds?.[run.stage];
          if (bossTid) defeatedSpriteKey = resolveLocalTrainerSpriteKey(bossTid);
        } else if (node.roomType === 'TEAM_HIDEOUT' && run.teamBossTrainerId) {
          defeatedSpriteKey = resolveLocalTrainerSpriteKey(run.teamBossTrainerId);
        }
        syncProfileLooksAndThemes(profile, {
          newlyDefeatedSprite: defeatedSpriteKey,
          lineageResolver: getSpeciesLineageIds,
        });
      }
    }

    // Strict MAP_SPECIFIC_EVENT gating: only fire when the player ACTUALLY completed the special room's objective!
    const roomSpecificAchieved =
      (node.roomType === 'TEAM_HIDEOUT' && effectiveOutcome === 'WIN') ||
      (node.roomType === 'CATCHING_CONTEST' && contestActuallyWon) ||
      (node.roomType === 'HONEY_TREE' && effectiveOutcome === 'CAUGHT' && Boolean(effectiveRecordedCaught)) ||
      (node.roomType === 'BATTLE_SIM' && effectiveOutcome === 'WIN') ||
      (node.roomType === 'GAMESHOW' && gameshowWonAll) ||
      (node.roomType === 'SHRINE' && Boolean(validatedCharmId)) ||
      (node.roomType === 'DARK_DEAL' && Boolean(validatedCharmId)) ||
      (node.roomType === 'LAB' && Boolean(resolvedLabOffer)) ||
      (node.roomType === 'LEGENDARY' && (effectiveOutcome === 'CAUGHT' || effectiveOutcome === 'WIN')) ||
      node.roomType === 'SIGN';
    if (roomSpecificAchieved) {
      pushUnlocks(evaluateQuestUnlocks(ACHIEVEMENTS_CATALOG, completedSet, 'MAP_SPECIFIC_EVENT', run, questCtx));
      const runCard = getCharacterCardById(run.equippedCardId || profile.equippedCardId || 'brendan');
      // Silver Option A passive: +₽800 & +25% HP heal when defeating Evil Team Hideout Boss
      if (node.roomType === 'TEAM_HIDEOUT') {
        if (runCard.rivalOrHideoutBountyMoney) {
          run.money += runCard.rivalOrHideoutBountyMoney;
        }
        if (runCard.rivalOrHideoutHealRatio && run.healingFlaskEnabled) {
          run.party = run.party.map((m) =>
            m.currentHp > 0
              ? { ...m, currentHp: Math.min(m.maxHp, m.currentHp + Math.ceil(m.maxHp * runCard.rivalOrHideoutHealRatio!)) }
              : m
          );
        }
      }
      // Iono Option A passive: +₽600 livestream tip on completing special encounter rooms
      if (
        runCard.specialRoomBonusMoney &&
        (node.roomType === 'GAMESHOW' ||
          node.roomType === 'CATCHING_CONTEST' ||
          node.roomType === 'HONEY_TREE' ||
          node.roomType === 'BATTLE_SIM' ||
          node.roomType === 'SHRINE' ||
          node.roomType === 'DARK_DEAL' ||
          node.roomType === 'LAB')
      ) {
        run.money += runCard.specialRoomBonusMoney;
      }
    }

    node.visited = true;
    run.activeNodeId = null;
    run.currentNodeId = node.id;
    if (!run.completedNodeIds.includes(node.id)) {
      run.completedNodeIds.push(node.id);
      run.stats.roomsCleared = (run.stats.roomsCleared ?? 0) + 1;
    }

    // Authentic Emerald Rogue EXIT_ENCOUNTER trigger (e.g. mr_randoman, shopping_spree, big_saver)
    pushUnlocks(evaluateQuestUnlocks(ACHIEVEMENTS_CATALOG, completedSet, 'EXIT_ENCOUNTER', run, questCtx));

    // Unified post-battle recovery (respects healingFlaskEnabled on TEAM_HIDEOUT!)
    if (!isBattleSim && outcome === 'WIN') {
      if (node.roomType === 'BOSS' || node.roomType === 'MINIBOSS' || (node.roomType === 'TEAM_HIDEOUT' && !run.healingFlaskEnabled)) {
        run.party = run.party.map((m) =>
          m.currentHp > 0
            ? {
                ...m,
                currentHp: m.maxHp,
                status: '',
                moves: m.moves.map((mv) => ({ ...mv, pp: mv.maxPp })),
              }
            : m
        );
      } else if (node.roomType === 'TEAM_HIDEOUT' && run.healingFlaskEnabled) {
        run.party = run.party.map((m) =>
          m.currentHp > 0
            ? { ...m, currentHp: Math.min(m.maxHp, m.currentHp + Math.ceil(m.maxHp * 0.5)) }
            : m
        );
      }
    }

    // Advance stage ONLY when BOSS is actually defeated (outcome === 'WIN')
    if (node.roomType === 'BOSS' && outcome === 'WIN') {
      const gymCard = getCharacterCardById(run.equippedCardId || profile.equippedCardId || 'brendan');
      if (run.stage < 8 && gymCard.gymWinBonusRareCandy) {
        run.bag.heals['rare-candy'] = (run.bag.heals['rare-candy'] ?? 0) + gymCard.gymWinBonusRareCandy;
      }
      if (gymCard.bossWinBonusMoney) {
        run.money += gymCard.bossWinBonusMoney;
      }
      run.badges += 1;
      profile.maxBadgesReached = Math.max(profile.maxBadgesReached ?? 0, run.badges);
      // Authentic GBA Snowball Curse (rogue_controller.c:6576-6582): gain 1 random curse after each badge
      if (run.activeCurses?.includes('curse_snowball')) {
        const extraCurse = rollRandomInRunCurse(`${run.seed}-snowball-b${run.badges}`, run.activeCurses);
        if (extraCurse) run.activeCurses = [...run.activeCurses, extraCurse.id];
      }
      // P1 Adventure Bank Gym Interest Dividend: 10% of current run money (capped at 800/boss)
      if (hasHubUpgrade(profile.hubUpgrades, 'hub_market_bank') && run.money > 0) {
        const interest = Math.min(800, Math.floor(run.money * 0.1));
        if (interest > 0) {
          run.money += interest;
          run.bankInterestEarned = (run.bankInterestEarned ?? 0) + interest;
        }
      }
      // P2 Daycare Breeder Egg hatching countdown (3 gyms required)
      if (profile.pendingBreederEgg && profile.pendingBreederEgg.gymsRemaining > 0) {
        profile.pendingBreederEgg = {
          ...profile.pendingBreederEgg,
          gymsRemaining: Math.max(0, profile.pendingBreederEgg.gymsRemaining - 1),
        };
      }
      // Authentic GBA partySnapshots history (include/rogue.h:246)
      run.partySnapshots = [
        ...(run.partySnapshots ?? []),
        {
          stage: run.stage,
          labelZh:
            (run.victoryLapCount ?? 0) > 0
              ? `冠军连战 #${run.victoryLapCount}`
              : buildStageLabelZh(run.stage),
          speciesIds: run.party.map((m) => m.speciesId).slice(0, 6),
        },
      ];
      pushUnlocks(evaluateQuestUnlocks(ACHIEVEMENTS_CATALOG, completedSet, 'EARN_BADGE', run, questCtx));

      if (run.stage + 1 >= runMaxStages) {
        settleRunOutcome(run, profile, true);
        if (!run.seasonalEventId) {
          pushUnlocks(evaluateQuestUnlocks(ALL_ACHIEVEMENTS_CATALOG, completedSet, 'ENTER_HALL_OF_FAME', run, questCtx));
          pushUnlocks(evaluateQuestUnlocks(ACHIEVEMENTS_CATALOG, completedSet, 'RUN_END', run, questCtx));
          pushUnlocks(evaluateQuestUnlocks(ALL_ACHIEVEMENTS_CATALOG, completedSet, 'MISC_UPDATE', run, questCtx));
        }
      } else {
        const prevStage = run.stage;
        const prevCap = run.levelCap;
        run.stage += 1;
        // Decision 1.B: Automatically refill all enabled battle gimmick charges on stage advancement!
        if (run.enabledGimmicks && run.enabledGimmicks.length > 0) {
          const refilledCharges: GimmickChargeMap = {};
          for (const g of run.enabledGimmicks) {
            refilledCharges[g] = true;
          }
          run.gimmickCharges = refilledCharges;
        }
        // Decision 2c: Carry over any missed scheduled Rival encounter to the next stage (up to Stage 11)
        const scheduledRivalStages = run.rivalEncounterStages ?? [];
        const metRivalStages = run.rivalEncounteredStages ?? [];
        if (
          scheduledRivalStages.includes(prevStage) &&
          !metRivalStages.includes(prevStage) &&
          run.stage <= 11 &&
          !scheduledRivalStages.includes(run.stage)
        ) {
          run.rivalEncounterStages = [...scheduledRivalStages, run.stage].sort((a, b) => a - b);
        }
        // Preserve higher cap in high-start campaigns like Gauntlet (starter Lv.50 -> cap never drops 55 -> 25!)
        const stageCap = getLevelCapForStage(run.stage);
        run.levelCap = run.campaignId === 'gauntlet' ? Math.max(stageCap, prevCap + 4) : stageCap;
        run.levelCap = Math.min(100, run.levelCap);
        run.levelOffset = computeNextStageLevelOffset(prevCap, run.levelCap);
        run.softLevelCap = getSoftLevelCap(run.levelCap, run.levelOffset);
        const pathCampaign = (run.victoryLapCount ?? 0) > 0 ? 'gauntlet' : run.campaignId;
        const pathLen =
          (run.victoryLapCount ?? 0) > 0 ? 2 : run.seasonalEventId === CHRISTMAS_EVENT_ID ? 4 : 5;
        run.nodes = generateStagePath(run.seed, run.stage, pathLen, pathCampaign, run.schedule);
        run.activeNodeId = null;
        run.currentNodeId = null;
        run.completedNodeIds = [];
        // Prune previous-stage per-node caches to prevent monotonic save payload bloat across 14 stages
        run.routeProgressByNode = {};
        run.honeyTreeEncounterByNode = {};
        run.gameshowSessionByNode = {};
        run.battleSimStateByNode = {};
        run.catchingContestByNode = {};
        run.labOffersByNode = {};
        run.signIntelBought = {};
        run.shopBoughtRareByNode = {};
        run.assignedLegendaryByNode = {};
        run.assignedUniqueSignalByNode = {};
        run.assignedSeasonalUniqueNodeId = undefined;
        run.honeyBaitAttractedNodes = [];
        run.daycarePhoneUsedNodes = [];
        run.randomanUsedNodes = [];
        run.courierUsedNodes = [];
      }
    }

    pushUnlocks(evaluateQuestUnlocks(ACHIEVEMENTS_CATALOG, completedSet, 'MISC_UPDATE', run, questCtx));

    if (!isBattleSim && run.party.length === 0 && run.status === 'ACTIVE') {
      settleRunOutcome(run, profile, false);
      pushUnlocks(evaluateQuestUnlocks(ACHIEVEMENTS_CATALOG, completedSet, 'RUN_END', run, questCtx));
    }

    store.saveRunAndProfile(run, profile);

    return {
      run,
      profile,
      selectableNodeIds: getSelectableNodeIds(run),
      newlyUnlocked: unlockedNotices,
      releasedMons,
      ...(battleSimSummaryZh ? { battleSimSummaryZh } : {}),
      ...(gameshowSummaryZh ? { gameshowSummaryZh } : {}),
      ...(node.roomType === 'CATCHING_CONTEST' ? { contestWon: contestActuallyWon } : {}),
    };
  }
);

protectedPost<{ Params: { profileId: string }; Body: ShopBuyRequest }>(
  '/api/runs/:profileId/shop-buy',
  (req, reply) => {
    const run = store.getActiveRun(req.params.profileId);
    if (!run || run.status !== 'ACTIVE') {
      return reply.code(404).send({ error: 'No active run' });
    }
    if (isVictoryLapLocked(run)) {
      return reply.code(400).send({ error: '冠军连战期间锁定阵容，无法使用休息站商店' });
    }

    const profile = store.get(req.params.profileId);
    const activeRestNode = req.body.nodeId
      ? run.nodes.find((n) => n.id === req.body.nodeId)
      : run.activeNodeId
        ? run.nodes.find((n) => n.id === run.activeNodeId)
        : undefined;
    if (
      !activeRestNode ||
      activeRestNode.roomType !== 'RESTSTOP' ||
      run.completedNodeIds.includes(activeRestNode.id) ||
      run.activeNodeId !== activeRestNode.id
    ) {
      return reply.code(400).send({ error: '仅可在当前未完成的休息站内使用商店与治疗服务' });
    }
    const equippedCard = getCharacterCardById(run.equippedCardId || profile?.equippedCardId || 'brendan');
    const leonDiscountActive = Boolean(!run.leonDiscountUsed && equippedCard.firstTmOrGimmickDiscountMult);
    const catalog = buildReststopCatalogForNode(run, profile, activeRestNode);
    const item = catalog.find((i) => i.id === req.body.itemId);
    if (!item) return reply.code(404).send({ error: 'Shop item not found' });

    const recordReststopSpend = (cost: number) => {
      run.stats.totalMoneySpent = (run.stats.totalMoneySpent ?? 0) + cost;
      run.stats.reststopMoneySpent = (run.stats.reststopMoneySpent ?? 0) + cost;
      if (leonDiscountActive && isLeonDiscountEligibleItem(item)) {
        run.leonDiscountUsed = true;
      }
      if (profile) {
        const completedSet = new Set(profile.completedQuests);
        const shopNotices = evaluateQuestUnlocks(ACHIEVEMENTS_CATALOG, completedSet, 'SHOP_BUY', run, {
          roomType: 'RESTSTOP',
          ...buildRunQuestEvalBase(profile, run.patchMode),
        });
        if (shopNotices.length > 0) {
          let added = false;
          for (const n of shopNotices) {
            if (!completedSet.has(n.questId)) {
              completedSet.add(n.questId);
              profile.completedQuests.push(n.questId);
              added = true;
            }
          }
          if (added) {
            syncClaimedAchievementCosmetics(profile);
          }
          store.saveProfile(profile);
        }
      }
    };

    const isLimitedStock = Boolean(item.isRare || item.category === 'tm');
    const boughtRareList = run.shopBoughtRareByNode?.[activeRestNode.id] ?? [];
    if (item.soldOut || (isLimitedStock && boughtRareList.includes(item.id))) {
      return reply.code(400).send({
        error: item.category === 'tm' ? '本局已拥有该 TM，无需重复购买' : '该商品在本休息站仅限购 1 件',
      });
    }

    const isSingleUnitItem =
      isLimitedStock ||
      item.category === 'service' ||
      item.category === 'daycare' ||
      item.category === 'gimmick_item' ||
      item.category === 'form_item';
    let qty = 1;
    if (!isSingleUnitItem) {
      const rawQty = req.body.quantity === undefined ? 1 : Number(req.body.quantity);
      if (!Number.isFinite(rawQty) || rawQty < 1) {
        return reply.code(400).send({ error: '无效购买数量' });
      }
      qty = Math.max(1, Math.min(10, Math.floor(rawQty)));
    }
    // Leon's one-time 30% discount applies ONLY to the 1st unit (prevents 10x TR bulk 30%-off exploit!)
    const totalCost =
      leonDiscountActive && isLeonDiscountEligibleItem(item) && qty > 1 && item.basePrice
        ? item.price + item.basePrice * (qty - 1)
        : item.price * qty;
    if (run.money < totalCost) {
      return reply.code(400).send({ error: '金币不足' });
    }

    if (item.category === 'daycare') {
      if (!req.body.targetMonUid) {
        return reply.code(400).send({ error: '请先选择目标宝可梦' });
      }
      const targetMon = run.party.find((m) => m.uid === req.body.targetMonUid);
      if (!targetMon) return reply.code(404).send({ error: '未找到指定目标宝可梦' });

      if (item.meta?.daycareAction === 'mint' && item.meta.natureName) {
        const monZh = getSpeciesZh(targetMon.speciesId, targetMon.name);
        if (targetMon.nature === item.meta.natureName) {
          return reply.code(400).send({ error: `${monZh} 当前已经是该性格，无需重复使用薄荷` });
        }
        targetMon.nature = item.meta.natureName;
        refreshPendingEvolutions(targetMon, Boolean(run.patchMode));
      } else {
        return reply.code(400).send({ error: '不支持的培育服务' });
      }

      run.money -= totalCost;
      recordReststopSpend(totalCost);
      store.saveRun(run);
      return { run, shopItems: buildReststopCatalogForNode(run, profile, activeRestNode) };
    }

    if (item.category === 'gimmick_item') {
      if (!req.body.targetMonUid) {
        return reply.code(400).send({ error: '请先选择目标宝可梦' });
      }
      const targetMon = run.party.find((m) => m.uid === req.body.targetMonUid);
      if (!targetMon) return reply.code(404).send({ error: '未找到指定目标宝可梦' });
      const monZh = getSpeciesZh(targetMon.speciesId, targetMon.name);
      if (item.meta?.gimmickKind === 'tera_shard' && item.meta.teraType) {
        if (targetMon.speciesId === 'terapagos' || targetMon.speciesId.startsWith('ogerpon')) {
          return reply.code(400).send({ error: `${monZh} 的太晶属性由形态锁定，无法使用太晶碎块更改` });
        }
        const effectiveTera = targetMon.teraType || targetMon.types?.[0] || 'Normal';
        if (effectiveTera === item.meta.teraType) {
          return reply.code(400).send({ error: `${monZh} 的太晶属性已经是${getTypeZh(item.meta.teraType)}` });
        }
        targetMon.teraType = item.meta.teraType;
      } else if (item.meta?.gimmickKind === 'max_mushrooms' || item.meta?.gimmickKind === 'max_soup') {
        if (!GMAX_CAPABLE_SPECIES.has(targetMon.speciesId)) {
          return reply.code(400).send({ error: `${monZh} 没有超极巨化形态，无法使用极巨菇` });
        }
        if (targetMon.gigantamax) {
          return reply.code(400).send({ error: `${monZh} 已拥有超极巨化因子` });
        }
        targetMon.gigantamax = true;
      }
      run.money -= totalCost;
      recordReststopSpend(totalCost);
      if (isLimitedStock) {
        run.shopBoughtRareByNode = {
          ...(run.shopBoughtRareByNode ?? {}),
          [activeRestNode.id]: [...boughtRareList, item.id],
        };
      }
      store.saveRun(run);
      return { run, shopItems: buildReststopCatalogForNode(run, profile, activeRestNode) };
    }

    if (item.category === 'form_item') {
      const formDef = FORM_CHANGE_ITEMS_CATALOG.find((f) => f.id === item.itemKey);
      const requestedMon = req.body.targetMonUid
        ? run.party.find((m) => m.uid === req.body.targetMonUid)
        : undefined;
      const targetMon =
        requestedMon && formDef?.baseSpeciesIds.includes(requestedMon.speciesId)
          ? requestedMon
          : run.party.find((m) => formDef?.baseSpeciesIds.includes(m.speciesId));
      if (!formDef || !targetMon || !formDef.baseSpeciesIds.includes(targetMon.speciesId)) {
        return reply.code(400).send({ error: '请先选择可切换形态的目标宝可梦' });
      }
      const curFormToken =
        formDef.id === 'zygarde-cube'
          ? `${targetMon.speciesId}${targetMon.ability === 'Power Construct' ? ':pc' : ''}`
          : targetMon.speciesId;
      let nextSpeciesId = '';
      const requestedForm = req.body.targetFormSpeciesId;
      if (formDef.id === 'reveal-glass') {
        nextSpeciesId = targetMon.speciesId.endsWith('therian')
          ? targetMon.speciesId.replace(/therian$/, '')
          : `${targetMon.speciesId}therian`;
      } else if (
        requestedForm &&
        formDef.targetForms.some((f) => f.speciesId === requestedForm)
      ) {
        nextSpeciesId = requestedForm;
      } else {
        const curIdx = formDef.targetForms.findIndex((f) => f.speciesId === curFormToken);
        nextSpeciesId = formDef.targetForms[(curIdx + 1) % formDef.targetForms.length]?.speciesId ?? '';
      }
      if (nextSpeciesId === curFormToken) {
        return reply.code(400).send({ error: `${getSpeciesZh(targetMon.speciesId, targetMon.name)} 当前已处于目标形态` });
      }
      if (!nextSpeciesId || !changeRogueMonForm(targetMon, nextSpeciesId, Boolean(run.patchMode))) {
        return reply.code(400).send({ error: '形态切换失败' });
      }
      stampPartyBst(run.party, Boolean(run.patchMode));
      if (profile && !profile.safariSpeciesIds.includes(targetMon.speciesId)) {
        profile.safariSpeciesIds.unshift(targetMon.speciesId);
        store.saveProfile(profile);
      }
      run.money -= totalCost;
      recordReststopSpend(totalCost);
      store.saveRun(run);
      return { run, shopItems: buildReststopCatalogForNode(run, profile, activeRestNode) };
    }

    run.money -= totalCost;
    recordReststopSpend(totalCost);
    if (isLimitedStock) {
      run.shopBoughtRareByNode = {
        ...(run.shopBoughtRareByNode ?? {}),
        [activeRestNode.id]: [...boughtRareList, item.id],
      };
    }
    if (item.category === 'service' && item.itemKey === 'heal_all') {
      run.party = run.party.map((m) => ({
        ...m,
        currentHp: m.maxHp,
        status: '',
        moves: m.moves.map((mv) => ({ ...mv, pp: mv.maxPp })),
      }));
      if (run.healingFlaskEnabled) {
        const maxFlask = run.flaskMaxCharges ?? getMaxFlaskCharges(profile?.hubUpgrades);
        run.flaskCharges = maxFlask;
      }
    } else if (item.category === 'ball') {
      const k = item.itemKey as keyof typeof run.bag.balls;
      run.bag.balls[k] = (run.bag.balls[k] ?? 0) + qty;
    } else if (item.category === 'heal') {
      const k = item.itemKey as keyof typeof run.bag.heals;
      run.bag.heals[k] = (run.bag.heals[k] ?? 0) + qty;
    } else if (item.category === 'held_item') {
      run.bag.heldItems = run.bag.heldItems ?? {};
      run.bag.heldItems[item.itemKey] = (run.bag.heldItems[item.itemKey] ?? 0) + qty;
    } else if (item.category === 'tm') {
      // Authentic GBA: TMs are PERMANENT & REUSABLE (count = 1 forever!)
      run.bag.tms = run.bag.tms ?? {};
      run.bag.tms[item.itemKey] = 1;
    } else if (item.category === 'tr') {
      // Authentic GBA: TRs are SINGLE-USE consumables
      run.bag.trs = run.bag.trs ?? {};
      run.bag.trs[item.itemKey] = (run.bag.trs[item.itemKey] ?? 0) + qty;
    } else if (item.category === 'evo_item') {
      run.bag.evoItems = run.bag.evoItems ?? {};
      run.bag.evoItems[item.itemKey] = (run.bag.evoItems[item.itemKey] ?? 0) + qty;
    }

    store.saveRun(run);
    return { run, shopItems: buildReststopCatalogForNode(run, profile, activeRestNode) };
  }
);

// ==================== Phase 7: In-Run Party Prep APIs ====================

app.post<{ Params: { profileId: string }; Body: EquipItemRequest }>(
  '/api/runs/:profileId/equip-item',
  async (req, reply) => {
    const run = store.getActiveRun(req.params.profileId);
    if (!run || run.status !== 'ACTIVE') return reply.code(404).send({ error: 'No active run' });
    if (hasReservedBattle(run)) return reply.code(409).send({ error: contestConflict });
    if (isVictoryLapLocked(run)) return reply.code(400).send({ error: '冠军连战期间锁定阵容，禁止更换道具' });

    const { monUid, itemId, fromMonUid } = req.body ?? {};
    const targetMon = run.party.find((m) => m.uid === monUid);
    if (!targetMon) return reply.code(404).send({ error: 'Party member not found' });

    run.bag.heldItems = run.bag.heldItems ?? {};

    // 1-tap transfer or direct swap between two party teammates
    if (fromMonUid && fromMonUid !== targetMon.uid) {
      const sourceMon = run.party.find((m) => m.uid === fromMonUid);
      if (!sourceMon || !sourceMon.item) {
        return reply.code(400).send({ error: '源队友未携带该道具' });
      }
      const prevTargetItem = targetMon.item || '';
      targetMon.item = sourceMon.item;
      sourceMon.item = prevTargetItem;
      syncHeldItemFormOnMon(targetMon);
      syncHeldItemFormOnMon(sourceMon);
      stampPartyBst(run.party, Boolean(run.patchMode));
      store.saveRun(run);
      return { ok: true, run };
    }

    // Validate incoming itemId BEFORE stripping targetMon's current item
    const nextMeta = itemId ? getHeldItemMeta(itemId) : null;
    if (itemId) {
      const prevMeta = targetMon.item ? getHeldItemMeta(targetMon.item) : null;
      if (prevMeta && nextMeta && prevMeta.id === nextMeta.id) {
        return { ok: true, run };
      }
      if (!nextMeta || (run.bag.heldItems[nextMeta.id] ?? 0) <= 0) {
        return reply.code(400).send({ error: '背包中没有该携带道具' });
      }
    }

    // Return previous held item to bag (handles all heldItems, rare form items, and wild evo catalysts)
    if (targetMon.item) {
      returnItemNameToBag(run.bag, targetMon.item);
      targetMon.item = '';
    }

    if (nextMeta) {
      run.bag.heldItems[nextMeta.id] -= 1;
      if (run.bag.heldItems[nextMeta.id] <= 0) delete run.bag.heldItems[nextMeta.id];
      targetMon.item = nextMeta.showdownName;
    }

    syncHeldItemFormOnMon(targetMon);
    stampPartyBst(run.party);
    store.saveRun(run);
    return { ok: true, run };
  }
);

app.post<{ Params: { profileId: string }; Body: { monUid: string; itemKey: string } }>(
  '/api/runs/:profileId/use-gimmick-item',
  async (req, reply) => {
    const run = store.getActiveRun(req.params.profileId);
    if (!run || run.status !== 'ACTIVE') return reply.code(404).send({ error: 'No active run' });
    if (hasReservedBattle(run)) return reply.code(409).send({ error: contestConflict });
    if (isVictoryLapLocked(run)) return reply.code(400).send({ error: '冠军连战期间锁定阵容，禁止使用机制道具' });

    const { monUid, itemKey } = req.body ?? {};
    const targetMon = run.party.find((m) => m.uid === monUid);
    if (!targetMon) return reply.code(404).send({ error: 'Party member not found' });

    run.bag.evoItems = run.bag.evoItems ?? {};
    const owned = typeof itemKey === 'string' ? (run.bag.evoItems[itemKey] ?? 0) : 0;
    if (!itemKey || owned <= 0) {
      return reply.code(400).send({ error: '背包中没有该机制道具' });
    }

    const monZh = getSpeciesZh(targetMon.speciesId, targetMon.name);
    const teraShard = TERA_SHARDS_CATALOG.find((sh) => sh.id === itemKey);
    if (teraShard) {
      if (targetMon.speciesId === 'terapagos' || targetMon.speciesId.startsWith('ogerpon')) {
        return reply.code(400).send({ error: `${monZh} 的太晶属性由形态锁定，无法使用太晶碎块更改` });
      }
      const effectiveTera = targetMon.teraType || targetMon.types?.[0] || 'Normal';
      if (effectiveTera === teraShard.type) {
        return reply.code(400).send({ error: `${monZh} 的太晶属性已经是${getTypeZh(teraShard.type)}` });
      }
      targetMon.teraType = teraShard.type;
    } else if (itemKey === 'max_mushrooms') {
      if (!GMAX_CAPABLE_SPECIES.has(targetMon.speciesId)) {
        return reply.code(400).send({ error: `${monZh} 没有超极巨化形态，无法使用极巨菇` });
      }
      if (targetMon.gigantamax) {
        return reply.code(400).send({ error: `${monZh} 已拥有超极巨化因子` });
      }
      targetMon.gigantamax = true;
    } else {
      return reply.code(400).send({ error: '不支持的机制道具' });
    }

    run.bag.evoItems[itemKey] = Math.max(0, owned - 1);
    if (run.bag.evoItems[itemKey] <= 0) delete run.bag.evoItems[itemKey];
    store.saveRun(run);
    return { ok: true, run };
  }
);

app.post<{
  Params: { profileId: string };
  Body: { monUid: string; fromIndex: number; toIndex: number };
}>('/api/runs/:profileId/reorder-moves', async (req, reply) => {
  const run = store.getActiveRun(req.params.profileId);
  if (!run || run.status !== 'ACTIVE') return reply.code(404).send({ error: 'No active run' });
  if (hasReservedBattle(run)) return reply.code(409).send({ error: contestConflict });
  if (isVictoryLapLocked(run)) return reply.code(400).send({ error: '冠军连战期间锁定阵容，禁止调整招式顺序' });
  const { monUid, fromIndex, toIndex } = req.body ?? {};
  const targetMon = run.party.find((m) => m.uid === monUid);
  if (!targetMon) return reply.code(404).send({ error: 'Party member not found' });
  const from = Math.max(0, Math.min(targetMon.moves.length - 1, Math.floor(Number(fromIndex) || 0)));
  const to = Math.max(0, Math.min(targetMon.moves.length - 1, Math.floor(Number(toIndex) || 0)));
  if (from !== to && targetMon.moves[from] && targetMon.moves[to]) {
    const [moved] = targetMon.moves.splice(from, 1);
    targetMon.moves.splice(to, 0, moved);
    store.saveRun(run);
  }
  return { ok: true, run };
});

app.post<{ Params: { profileId: string }; Body: UseTmRequest }>(
  '/api/runs/:profileId/use-tm',
  async (req, reply) => {
    const run = store.getActiveRun(req.params.profileId);
    if (!run || run.status !== 'ACTIVE') return reply.code(404).send({ error: 'No active run' });
    if (hasReservedBattle(run)) return reply.code(409).send({ error: contestConflict });
    if (isVictoryLapLocked(run)) return reply.code(400).send({ error: '冠军连战期间锁定阵容，禁止学习招式机' });

    const { monUid, moveId, replaceSlotIndex, isTr } = req.body ?? {};
    const targetMon = run.party.find((m) => m.uid === monUid);
    if (!targetMon) return reply.code(404).send({ error: 'Party member not found' });

    run.bag.tms = run.bag.tms ?? {};
    run.bag.trs = run.bag.trs ?? {};
    const usingTr = Boolean(isTr) || ((run.bag.tms[moveId] ?? 0) <= 0 && (run.bag.trs[moveId] ?? 0) > 0);
    if (usingTr) {
      if ((run.bag.trs[moveId] ?? 0) <= 0) {
        return reply.code(400).send({ error: '背包中没有该招式唱片（TR）' });
      }
    } else if ((run.bag.tms[moveId] ?? 0) <= 0) {
      return reply.code(400).send({ error: '背包中没有该招式机（TM）' });
    }
    if (targetMon.moves.some((m) => m.id === moveId)) {
      return reply.code(400).send({ error: '该宝可梦已学会此招式' });
    }

    // Authentic @pkmn/sim learnset compatibility check (replaces crude STAB/type guessing!)
    const mvSummary = getDexMoveSummary(moveId);
    if (!mvSummary || !getTmOrTrMeta(moveId)) {
      return reply.code(400).send({ error: '无效的招式机 / 招式唱片' });
    }
    if (!canSpeciesLearnMove(targetMon.speciesId, mvSummary.id, Boolean(run.patchMode))) {
      return reply.code(400).send({ error: `${getSpeciesZh(targetMon.speciesId, targetMon.name)} 无法学习此招式` });
    }

    const ok = learnOrReplaceMove(targetMon, moveId, replaceSlotIndex ?? 0, Boolean(run.patchMode));
    if (!ok) return reply.code(400).send({ error: '无法学习该招式' });
    syncKeldeoResoluteForm(targetMon);
    refreshPendingEvolutions(targetMon, Boolean(run.patchMode));

    // Authentic GBA (party_menu.c:5297-5298): TMs are NEVER consumed; ONLY TRs are single-use!
    if (usingTr) {
      run.bag.trs[moveId] -= 1;
      if (run.bag.trs[moveId] <= 0) delete run.bag.trs[moveId];
    }
    store.saveRun(run);
    return { ok: true, run, reusable: !usingTr };
  }
);

app.post<{ Params: { profileId: string }; Body: UseBagHealRequest }>(
  '/api/runs/:profileId/use-heal',
  async (req, reply) => {
    const run = store.getActiveRun(req.params.profileId);
    if (!run || run.status !== 'ACTIVE') return reply.code(404).send({ error: 'No active run' });
    if (hasReservedBattle(run)) return reply.code(409).send({ error: contestConflict });
    if (isVictoryLapLocked(run)) return reply.code(400).send({ error: '冠军连战期间锁定阵容，禁止使用背包药品' });

    const { monUid, itemId, moveSlotIndex } = req.body ?? {};
    if (typeof itemId !== 'string' || !VALID_BAG_HEAL_IDS.has(itemId)) {
      return reply.code(400).send({ error: '无效的回复道具 ID' });
    }
    const rawCount = Object.prototype.hasOwnProperty.call(run.bag.heals, itemId)
      ? run.bag.heals[itemId]
      : 0;
    const count = typeof rawCount === 'number' && Number.isFinite(rawCount) ? rawCount : 0;
    if (count <= 0) return reply.code(400).send({ error: '背包中该道具数量不足' });

    if (itemId === 'gimmick-charge') {
      const enabled = run.enabledGimmicks ?? [];
      if (enabled.length === 0) {
        return reply.code(400).send({ error: '当前冒险未启用特殊战斗机制' });
      }
      const hasDepleted = enabled.some((g) => run.gimmickCharges?.[g] === false);
      if (!hasDepleted) {
        return reply.code(400).send({ error: '所有战斗机制均已充能就绪，无需充能' });
      }
      run.gimmickCharges = Object.fromEntries(enabled.map((g) => [g, true])) as GimmickChargeMap;
      run.bag.heals['gimmick-charge'] = Math.max(0, count - 1);
      run.updatedAt = new Date().toISOString();
      store.saveRun(run);
      return { ok: true, run };
    }

    const targetMon = run.party.find((m) => m.uid === monUid);
    if (!targetMon) return reply.code(404).send({ error: 'Party member not found' });

    if (itemId === 'x-attack' || itemId === 'x-defense' || itemId === 'x-sp-atk' || itemId === 'x-speed' || itemId === 'dire-hit') {
      return reply.code(400).send({ error: '战斗强化道具仅可在对战中使用' });
    }

    let syncedToHub = false;
    if (itemId === 'revive' || itemId === 'max-revive') {
      if (targetMon.currentHp > 0) return reply.code(400).send({ error: '该宝可梦未濒死' });
      targetMon.currentHp = itemId === 'max-revive' ? targetMon.maxHp : Math.max(1, Math.floor(targetMon.maxHp / 2));
      targetMon.status = '';
    } else if (itemId === 'full-heal') {
      if (targetMon.currentHp <= 0) return reply.code(400).send({ error: '濒死宝可梦请先使用活力碎片' });
      if (!targetMon.status) return reply.code(400).send({ error: '该宝可梦没有异常状态' });
      targetMon.status = '';
    } else if (itemId === 'ether' || itemId === 'max-ether') {
      const slotIdx =
        typeof moveSlotIndex === 'number' && targetMon.moves[moveSlotIndex]
          ? moveSlotIndex
          : targetMon.moves.findIndex((mv) => mv.pp < mv.maxPp);
      const slot = targetMon.moves[slotIdx >= 0 ? slotIdx : 0];
      if (!slot || slot.pp >= slot.maxPp) return reply.code(400).send({ error: '该宝可梦招式 PP 已满' });
      slot.pp = itemId === 'ether' ? Math.min(slot.maxPp, slot.pp + 10) : slot.maxPp;
    } else if (itemId === 'max-elixir') {
      if (targetMon.moves.every((mv) => mv.pp >= mv.maxPp)) return reply.code(400).send({ error: '全部招式 PP 已满' });
      targetMon.moves = targetMon.moves.map((mv) => ({ ...mv, pp: mv.maxPp }));
    } else if (itemId === 'pp-up') {
      if (targetMon.currentHp <= 0) return reply.code(400).send({ error: '濒死宝可梦请先使用活力碎片' });
      const slot = targetMon.moves[typeof moveSlotIndex === 'number' ? moveSlotIndex : 0];
      if (!slot) return reply.code(400).send({ error: '未找到目标招式' });
      const baseMax = makeMoveSlot(slot.id, Boolean(run.patchMode))?.maxPp ?? slot.maxPp;
      const cap = Math.floor(baseMax * 1.6);
      if (slot.maxPp >= cap) return reply.code(400).send({ error: '该招式 PP 已达上限' });
      const boost = Math.max(1, Math.floor(baseMax * 0.2));
      slot.maxPp = Math.min(cap, slot.maxPp + boost);
      slot.pp = Math.min(slot.maxPp, slot.pp + boost);

      const pcProfile = store.get(run.profileId);
      if (pcProfile?.safariMons && pcProfile.safariMons.length > 0) {
        const baseEggId = getBaseEggSpeciesId(targetMon.speciesId);
        const targetUniqueId = targetMon.uniqueMeta?.uniqueId ?? null;
        const matchesSpeciesOrEgg = (s: NonNullable<PlayerProfile['safariMons']>[number]) =>
          s.speciesId === targetMon.speciesId || s.speciesId === baseEggId;
        const matchesIdentity = (s: NonNullable<PlayerProfile['safariMons']>[number]) =>
          Boolean(s.shiny) === Boolean(targetMon.shiny) &&
          (s.uniqueMeta?.uniqueId ?? null) === targetUniqueId;
        const pcRec =
          pcProfile.safariMons.find((s) => s.speciesId === targetMon.speciesId && matchesIdentity(s)) ??
          pcProfile.safariMons.find((s) => matchesSpeciesOrEgg(s) && matchesIdentity(s)) ??
          pcProfile.safariMons.find((s) => s.speciesId === targetMon.speciesId) ??
          pcProfile.safariMons.find((s) => s.speciesId === baseEggId);
        if (pcRec) {
          const prevTier = pcRec.movePpUps?.[slot.id] ?? 0;
          const nextTier = calcPpUpTiersFromMaxPp(baseMax, slot.maxPp);
          if (nextTier > prevTier) {
            pcRec.movePpUps = { ...(pcRec.movePpUps ?? {}), [slot.id]: nextTier };
            store.saveProfile(pcProfile);
            syncedToHub = true;
          }
        }
      }
    } else if (itemId === 'rare-candy') {
      const allowance = getRareCandyAllowance(run, targetMon.uid);
      if (!allowance.allowed) {
        if (allowance.reason === 'fainted') {
          return reply.code(400).send({ error: '濒死宝可梦无法食用神奇糖果' });
        }
        return reply.code(400).send({ error: '已达满级 Lv.100' });
      }
      applyRareCandyLevelUp(targetMon, allowance.maxLevel, Boolean(run.patchMode));
      syncKeldeoResoluteForm(targetMon);
      refreshPendingEvolutions(targetMon, Boolean(run.patchMode));
    } else if (itemId === 'ability-capsule' || itemId === 'ability-patch') {
      if (targetMon.currentHp <= 0) return reply.code(400).send({ error: '濒死宝可梦请先使用活力碎片' });
      if (targetMon.uniqueMeta?.exoticAbility) {
        return reply.code(400).send({
          error: `该独特宝可梦拥有跨物种特异特性「${getAbilityZh(targetMon.uniqueMeta.exoticAbility)}」，已锁定保护以防误洗`,
        });
      }
      const sp = getDexSpeciesById(targetMon.speciesId);
      if (!sp) return reply.code(400).send({ error: '物种数据缺失' });
      const effAb = getEffectiveSpeciesAbilities(targetMon.speciesId, Boolean(run.patchMode));
      if (itemId === 'ability-capsule') {
        if (effAb['H'] && targetMon.ability === effAb['H']) {
          return reply.code(400).send({ error: '隐藏特性无法使用特性胶囊切换，请使用特性膏药切回普通特性' });
        }
        const a0 = effAb['0'];
        const a1 = effAb['1'];
        if (!a0 || !a1 || a0 === a1) return reply.code(400).send({ error: '该宝可梦没有第 2 普通特性可切换' });
        const nextSlot: '0' | '1' = targetMon.ability === a0 ? '1' : '0';
        targetMon.ability = nextSlot === '1' ? a1 : a0;
        targetMon.abilitySlot = nextSlot;
      } else {
        const aH = effAb['H'];
        const a0 = effAb['0'];
        if (!aH) return reply.code(400).send({ error: '该宝可梦没有隐藏特性（梦特）' });
        if (targetMon.ability === aH) {
          if (!a0 || a0 === aH) return reply.code(400).send({ error: '该宝可梦没有可切换的普通特性' });
          targetMon.ability = a0;
          targetMon.abilitySlot = '0';
        } else {
          targetMon.ability = aH;
          targetMon.abilitySlot = 'H';
        }
      }
    } else {
      if (targetMon.currentHp <= 0) return reply.code(400).send({ error: '濒死宝可梦请先使用活力碎片' });
      const needsHp = targetMon.currentHp < targetMon.maxHp;
      const curesStatus = itemId === 'full-restore' && Boolean(targetMon.status);
      if (!needsHp && !curesStatus) {
        return reply.code(400).send({ error: '该宝可梦已处于满状态，无需使用此药品' });
      }
      const amount =
        itemId === 'potion' ? 20 : itemId === 'super-potion' ? 50 : itemId === 'hyper-potion' ? 120 : targetMon.maxHp;
      targetMon.currentHp = Math.min(targetMon.maxHp, targetMon.currentHp + amount);
      if (itemId === 'full-restore') targetMon.status = '';
    }

    run.bag.heals[itemId] = count - 1;
    store.saveRun(run);
    return {
      ok: true,
      run,
      ...(syncedToHub ? { syncedToHub: true, profile: store.get(run.profileId) ?? undefined } : {}),
    };
  }
);

app.post<{ Params: { profileId: string }; Body: ReorderPartyRequest }>(
  '/api/runs/:profileId/reorder-party',
  async (req, reply) => {
    const run = store.getActiveRun(req.params.profileId);
    if (!run || run.status !== 'ACTIVE') return reply.code(404).send({ error: 'No active run' });
    if (isVictoryLapLocked(run)) return reply.code(400).send({ error: '冠军连战期间锁定阵容，禁止调整出场顺序' });

    const { fromIndex, toIndex, expected } = req.body ?? {};
    if (expected !== undefined && (run.profileId !== req.params.profileId || !matchesPartyOrder(run, expected))) {
      return reply.code(409).send({ error: '冒险进度或队伍已变化，请重新读取后再换首发。' });
    }
    if (
      !Number.isInteger(fromIndex) ||
      !Number.isInteger(toIndex) ||
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= run.party.length ||
      toIndex >= run.party.length
    ) {
      return reply.code(400).send({ error: 'Invalid party indices' });
    }

    const temp = run.party[fromIndex];
    run.party[fromIndex] = run.party[toIndex];
    run.party[toIndex] = temp;
    store.saveRun(run);
    return { ok: true, run };
  }
);

protectedPost<{ Params: { profileId: string }; Body: { monUid: string } }>(
  '/api/runs/:profileId/release-mon',
  (req, reply) => {
    const run = store.getActiveRun(req.params.profileId);
    if (!run || run.status !== 'ACTIVE') return reply.code(404).send({ error: 'No active run' });
    if (hasReservedBattle(run)) return reply.code(409).send({ error: contestConflict });
    if (isVictoryLapLocked(run)) return reply.code(400).send({ error: '冠军连战期间锁定阵容，禁止放生队友' });

    if (run.party.length <= 1) {
      return reply.code(400).send({ error: '队伍中至少需保留 1 只宝可梦' });
    }
    if (!distinctMembers(run.party) || !validPartnerTransition(run, run.party)) {
      return reply.code(409).send({ error: memberChanged });
    }
    const target = run.party.find((m) => m.uid === req.body?.monUid);
    if (!target) {
      return reply.code(404).send({ error: '未找到指定宝可梦' });
    }
    const remaining = run.party.filter((m) => m.uid !== target.uid);
    if (!remaining.some((m) => m.currentHp > 0)) {
      return reply.code(400).send({ error: '不能放生队伍中最后 1 只存活的宝可梦' });
    }

    // Return equipped held item back to run bag so items are never destroyed
    let returnedItem: string | null = null;
    if (target.item) {
      run.bag.heldItems = run.bag.heldItems ?? {};
      const prevMeta = getHeldItemMeta(target.item);
      if (prevMeta) {
        run.bag.heldItems[prevMeta.id] = (run.bag.heldItems[prevMeta.id] ?? 0) + 1;
        returnedItem = prevMeta.id;
      } else {
        const normPrev = target.item.toLowerCase().replace(/[^a-z0-9]/g, '');
        const dualEntry = Object.entries(DUAL_EVO_TO_HELD_ITEM_ID).find(
          ([, heldId]) => heldId === normPrev
        );
        if (dualEntry) {
          run.bag.evoItems = run.bag.evoItems ?? {};
          run.bag.evoItems[dualEntry[0]] = (run.bag.evoItems[dualEntry[0]] ?? 0) + 1;
          returnedItem = dualEntry[0];
        } else if (normPrev) {
          run.bag.heldItems[normPrev] = (run.bag.heldItems[normPrev] ?? 0) + 1;
          returnedItem = normPrev;
        }
      }
      target.item = '';
    }

    // Archive random embark starter to Hub Safari if released mid-run
    const profile = store.get(req.params.profileId);
    if (!profile) return reply.code(404).send({ error: 'Profile not found' });
    if (archiveRandomStarter(run, profile, target, 16)) store.saveProfile(profile);

    // Keep lead healthy if releasing shifted a fainted mon to index 0
    if (remaining[0] && remaining[0].currentHp <= 0) {
      const firstLivingIdx = remaining.findIndex((m) => m.currentHp > 0);
      if (firstLivingIdx > 0) {
        const [livingLead] = remaining.splice(firstLivingIdx, 1);
        remaining.unshift(livingLead);
      }
    }

    run.party = remaining;
    store.saveRun(run);
    return { ok: true, run, profile, returnedItem };
  }
);

app.post<{ Params: { profileId: string }; Body: EvolveMonRequest }>(
  '/api/runs/:profileId/evolve',
  async (req, reply) => {
    const run = store.getActiveRun(req.params.profileId);
    if (!run || run.status !== 'ACTIVE') {
      return reply.code(404).send({ error: 'No active run' });
    }
    if (hasReservedBattle(run)) return reply.code(409).send({ error: contestConflict });
    if (isVictoryLapLocked(run)) {
      return reply.code(400).send({ error: '冠军连战期间锁定阵容，禁止进化' });
    }
    if (run.activeCurses?.includes('curse_everstone')) {
      return reply.code(400).send({ error: '【不变之石诅咒】生效中，本局禁止进化！' });
    }
    const { monUid, targetSpeciesId, useEvoStone, evoItemId } = req.body ?? {};
    const targetMon = run.party.find((m) => m.uid === monUid);
    if (!targetMon) {
      return reply.code(404).send({ error: 'Party member not found' });
    }
    if (targetMon.currentHp <= 0) {
      return reply.code(400).send({ error: '濒死宝可梦无法进化' });
    }
    if (isEvolutionBlockedByUniqueMeta(targetMon.uniqueMeta)) {
      return reply.code(400).send({ error: '圣诞皮卡丘为节日限定形态，无法进化' });
    }

    let consumedEvoKey: string | undefined;
    let consumedHeldKey: string | undefined;
    let consumedEquipped = false;
    let effectiveEvoItemId: string | undefined;
    if (useEvoStone || evoItemId) {
      const pairs = getItemEvolutionsForMon(targetMon.speciesId, Boolean(run.patchMode), targetMon.uniqueMeta);
      const targetPair = targetSpeciesId
        ? pairs.find((p) => p.targetSpeciesId === targetSpeciesId)
        : evoItemId
          ? pairs.find((p) => p.itemId === evoItemId)
          : pairs[0];
      const requestedKey = evoItemId || targetPair?.itemId || 'evo-stone';
      const dualHeldKey = DUAL_EVO_TO_HELD_ITEM_ID[requestedKey];
      const equippedNorm = targetMon.item
        ? targetMon.item.toLowerCase().replace(/[^a-z0-9]/g, '')
        : '';

      if ((run.bag.evoItems?.[requestedKey] ?? 0) > 0) {
        consumedEvoKey = requestedKey;
        effectiveEvoItemId = requestedKey;
      } else if (dualHeldKey && (run.bag.heldItems?.[dualHeldKey] ?? 0) > 0) {
        consumedHeldKey = dualHeldKey;
        effectiveEvoItemId = requestedKey;
      } else if (dualHeldKey && equippedNorm === dualHeldKey) {
        consumedEquipped = true;
        effectiveEvoItemId = requestedKey;
      } else if ((run.bag.evoItems?.['evo-stone'] ?? 0) > 0) {
        consumedEvoKey = 'evo-stone';
        effectiveEvoItemId = 'evo-stone';
      } else {
        const meta = getEvoItemMeta(requestedKey);
        return reply.code(400).send({ error: `背包中缺少 ${meta?.nameZh ?? '对应进化道具'}` });
      }
    }

    const wasNincada = targetMon.speciesId === 'nincada';
    const speciesClauseActive = Boolean(run.activeCurses?.includes('curse_species_clause'));
    const preEvoSnapshot = wasNincada || speciesClauseActive ? structuredClone(targetMon) : null;
    const evolved = evolveRogueMon(
      targetMon,
      targetSpeciesId,
      Boolean(useEvoStone || evoItemId),
      effectiveEvoItemId,
      Boolean(run.patchMode)
    );
    if (!evolved) {
      return reply.code(400).send({
        error: useEvoStone || evoItemId
          ? '该宝可梦无法使用此进化道具进化'
          : '当前宝可梦尚未满足进化条件或目标形态无效',
      });
    }
    if (
      speciesClauseActive &&
      preEvoSnapshot &&
      run.party.some(
        (m) =>
          m.uid !== targetMon.uid &&
          (m.speciesId === targetMon.speciesId ||
            getBaseEggSpeciesId(m.speciesId) === getBaseEggSpeciesId(targetMon.speciesId))
      )
    ) {
      const dupZh = getSpeciesZh(targetMon.speciesId, targetMon.name);
      Object.assign(targetMon, preEvoSnapshot);
      return reply.code(400).send({ error: `【同种限制】队伍中已存在同系宝可梦 ${dupZh}，无法重复进化为同类` });
    }

    // Authentic GBA Nincada -> Ninjask auto-clones 1-HP Shedinja into an empty party slot
    let clonedShedinja: RogueMonInstance | null = null;
    if (wasNincada && targetMon.speciesId === 'ninjask' && preEvoSnapshot) {
      const maxParty = getMaxPartySize(run.activeCurses);
      const shedinjaBlockedByClause =
        speciesClauseActive && run.party.some((m) => m.speciesId === 'shedinja');
      if (run.party.length < maxParty && !shedinjaBlockedByClause) {
        const shedinja = createShedinjaClone(preEvoSnapshot);
        if (shedinja) {
          run.party.push(shedinja);
          clonedShedinja = shedinja;
        }
      }
    }

    if (consumedEvoKey && run.bag.evoItems) {
      run.bag.evoItems[consumedEvoKey] = Math.max(0, (run.bag.evoItems[consumedEvoKey] ?? 1) - 1);
      if (run.bag.evoItems[consumedEvoKey] <= 0) delete run.bag.evoItems[consumedEvoKey];
    } else if (consumedHeldKey && run.bag.heldItems) {
      run.bag.heldItems[consumedHeldKey] = Math.max(0, (run.bag.heldItems[consumedHeldKey] ?? 1) - 1);
      if (run.bag.heldItems[consumedHeldKey] <= 0) delete run.bag.heldItems[consumedHeldKey];
    } else if (consumedEquipped) {
      targetMon.item = '';
    }

    // Register evolved species & cloned Shedinja into Pokédex (and push Shedinja to Safari Wild Pool!)
    const profile = store.get(req.params.profileId);
    if (
      profile?.unlockedGmaxSpeciesIds?.includes(targetMon.speciesId) &&
      GMAX_CAPABLE_SPECIES.has(targetMon.speciesId)
    ) {
      targetMon.gigantamax = true;
    }
    stampPartyBst(run.party);
    if (profile) {
      if (!profile.safariSpeciesIds.includes(targetMon.speciesId)) {
        profile.safariSpeciesIds.unshift(targetMon.speciesId);
      }
      if (clonedShedinja) {
        if (!profile.safariSpeciesIds.includes('shedinja')) {
          profile.safariSpeciesIds.unshift('shedinja');
        }
        pushToSafariWildPool(profile, clonedShedinja);
      }
      store.saveRunAndProfile(run, profile);
    } else {
      store.saveRun(run);
    }
    return { ok: true, run, profile: profile ? store.get(profile.id) : undefined,
      ...(clonedShedinja ? { clonedShedinja: true } : {}) };
  }
);

app.post<{ Params: { profileId: string }; Body: LearnMoveRequest }>(
  '/api/runs/:profileId/learn-move',
  async (req, reply) => {
    const run = store.getActiveRun(req.params.profileId);
    if (!run || run.status !== 'ACTIVE') {
      return reply.code(404).send({ error: 'No active run' });
    }
    if (hasReservedBattle(run)) return reply.code(409).send({ error: contestConflict });
    if (isVictoryLapLocked(run)) {
      return reply.code(400).send({ error: '冠军连战期间锁定阵容，禁止学招' });
    }
    const { monUid, moveId, replaceSlotIndex } = req.body ?? {};
    const targetMon = run.party.find((m) => m.uid === monUid);
    if (!targetMon) {
      return reply.code(404).send({ error: 'Party member not found' });
    }

    if (replaceSlotIndex === 'skip_all') {
      targetMon.pendingLearnMoves = undefined;
      store.saveRun(run);
      return { ok: true, run };
    }

    const cleanMoveId = String(moveId ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const pendingList = Array.isArray(targetMon.pendingLearnMoves) ? targetMon.pendingLearnMoves : [];
    if (!cleanMoveId || !pendingList.includes(cleanMoveId)) {
      return reply.code(400).send({ error: '该招式不在当前待学列表中' });
    }

    const ok = learnOrReplaceMove(targetMon, cleanMoveId, replaceSlotIndex, Boolean(run.patchMode));
    if (!ok) {
      return reply.code(400).send({ error: '招式替换失败或招式无效' });
    }
    syncKeldeoResoluteForm(targetMon);
    refreshPendingEvolutions(targetMon, Boolean(run.patchMode));

    store.saveRun(run);
    return { ok: true, run };
  }
);

// Free Level Sync (Protected by Action Protocol):
// - mode='boss': free sync living party up to stage hard levelCap before Gym/Elite/Champion (mirrors GBA pre-boss Chansey trainer)
// - mode='progress': free catch-up living party up to min(softLevelCap, highestAlivePartyLevel) (zero 0-battle leveling; never copies Rare Candy over-cap)
// Strictly manual evolution only — refreshes pendingEvoSpeciesIds without ever auto-evolving!
protectedPost<{ Params: { profileId: string }; Body: SyncPartyLevelRequest }>(
  '/api/runs/:profileId/sync-level',
  (req, reply) => {
    const run = store.getActiveRun(req.params.profileId);
    if (!run || run.status !== 'ACTIVE') {
      return reply.code(404).send({ error: 'No active run' });
    }
    if (hasReservedBattle(run)) return reply.code(409).send({ error: contestConflict });
    if (isVictoryLapLocked(run)) {
      return reply.code(400).send({ error: '冠军连战期间锁定阵容，禁止等级同步' });
    }
    const mode = req.body?.mode === 'boss' ? 'boss' : 'progress';
    const { nodeId, monUid } = req.body ?? {};

    let targetLevel = getProgressSyncTargetLevel(run);
    if (mode === 'boss') {
      const selectableNow = getSelectableNodeIds(run);
      const bossNode = nodeId
        ? run.nodes.find((n) => n.id === nodeId)
        : run.nodes.find((n) => (n.id === run.activeNodeId || n.id === run.currentNodeId) && n.roomType === 'BOSS') ??
          run.nodes.find((n) => selectableNow.includes(n.id) && n.roomType === 'BOSS');
      if (
        !bossNode ||
        bossNode.roomType !== 'BOSS' ||
        run.completedNodeIds.includes(bossNode.id) ||
        (!selectableNow.includes(bossNode.id) &&
          run.currentNodeId !== bossNode.id &&
          run.activeNodeId !== bossNode.id)
      ) {
        return reply.code(400).send({ error: '满上限免费同步仅可在道馆/四天王/冠军战前使用' });
      }
      if (run.levelOffset !== 0 || run.softLevelCap !== run.levelCap) {
        run.levelOffset = 0;
        run.softLevelCap = run.levelCap;
      }
      targetLevel = Math.max(5, Math.min(100, run.levelCap));
    }

    const candidates = monUid
      ? run.party.filter((m) => m.uid === monUid)
      : run.party;
    if (monUid && candidates.length === 0) {
      return reply.code(404).send({ error: 'Party member not found' });
    }

    const everstoneBlocked = Boolean(run.activeCurses?.includes('curse_everstone'));
    let syncedCount = 0;
    let skippedFaintedCount = 0;
    let unlockedEvoCount = 0;
    let newPendingMoveCount = 0;

    for (const mon of candidates) {
      if (mon.level >= targetLevel) continue;
      if (mon.currentHp <= 0) {
        skippedFaintedCount += 1;
        continue;
      }
      const hadEvoBefore = !everstoneBlocked && getMonPendingEvoIds(mon, Boolean(run.patchMode)).length > 0;
      const prevPendingMoves = mon.pendingLearnMoves?.length ?? 0;
      const needed = Math.max(1, expForLevel(targetLevel) - mon.exp);
      applyExpGain(mon, needed, targetLevel, { softLevelCap: targetLevel, patchMode: Boolean(run.patchMode) });
      syncKeldeoResoluteForm(mon);
      const evosAfter = refreshPendingEvolutions(mon, Boolean(run.patchMode));
      syncedCount += 1;
      if (!everstoneBlocked && !hadEvoBefore && evosAfter.length > 0) {
        unlockedEvoCount += 1;
      }
      const nextPendingMoves = mon.pendingLearnMoves?.length ?? 0;
      if (nextPendingMoves > prevPendingMoves) {
        newPendingMoveCount += nextPendingMoves - prevPendingMoves;
      }
    }

    if (syncedCount === 0) {
      return reply.code(400).send({
        error: monUid
          ? skippedFaintedCount > 0
            ? '该宝可梦处于濒死状态，复活后可同步'
            : `该宝可梦已达到 Lv.${targetLevel}`
          : skippedFaintedCount > 0
            ? `存活队友均已达到 Lv.${targetLevel}（另有 ${skippedFaintedCount} 只濒死队友复活后可同步）`
            : `存活队友均已达到 Lv.${targetLevel}`,
      });
    }

    store.saveRun(run);
    return {
      ok: true,
      run,
      targetLevel,
      syncedCount,
      skippedFaintedCount,
      unlockedEvoCount,
      newPendingMoveCount,
    };
  }
);

app.post<{ Params: { profileId: string }; Body: ToggleEvoPromptRequest }>(
  '/api/runs/:profileId/toggle-evo-prompt',
  async (req, reply) => {
    const run = store.getActiveRun(req.params.profileId);
    if (!run || run.status !== 'ACTIVE') {
      return reply.code(404).send({ error: 'No active run' });
    }
    if (isVictoryLapLocked(run)) {
      return reply.code(400).send({ error: '冠军连战期间锁定阵容' });
    }
    const { monUid, suppressed } = req.body ?? {};
    const targetMon = run.party.find((m) => m.uid === monUid);
    if (!targetMon) {
      return reply.code(404).send({ error: 'Party member not found' });
    }
    targetMon.suppressEvoPrompt = suppressed ? true : undefined;
    store.saveRun(run);
    return { ok: true, run };
  }
);

protectedPost<{ Params: { profileId: string }; Body: DaycarePhoneRequest }>(
  '/api/runs/:profileId/daycare-phone',
  (req, reply) => {
    const profile = store.get(req.params.profileId);
    const run = store.getActiveRun(req.params.profileId);
    if (!profile || !run || run.status !== 'ACTIVE') {
      return reply.code(404).send({ error: 'No active run' });
    }
    if (isVictoryLapLocked(run)) {
      return reply.code(400).send({ error: '冠军连战期间锁定阵容，无法使用培育屋电话' });
    }
    const { nodeId, speciesId, monUid, replaceMonUid } = req.body ?? {};
    const restNode = run.nodes.find((n) => n.id === nodeId);
    if (
      !restNode ||
      restNode.roomType !== 'RESTSTOP' ||
      restNode.subType !== 'DAYCARE' ||
      run.completedNodeIds.includes(restNode.id) ||
      run.activeNodeId !== restNode.id
    ) {
      return reply.code(400).send({ error: '培育屋无线电话仅可在当前培育屋内使用' });
    }
    if (!speciesId || !getPcOwnedSpeciesSet(profile).has(speciesId)) {
      return reply.code(400).send({ error: '仅可召唤电脑已收编的永久搭档' });
    }
    if (isLegendaryOrMythicalSpecies(speciesId) && run.stage < 4) {
      return reply.code(400).send({ error: '传说宝可梦需在第 5 关（4 枚徽章）后才能通过电话召唤' });
    }
    if (
      run.activeCurses?.includes('curse_species_clause') &&
      run.party.some((m) => m.speciesId === speciesId && m.uid !== replaceMonUid)
    ) {
      return reply.code(400).send({ error: '【同种限制】生效中，队伍中已存在同类宝可梦' });
    }
    const usedNodes = run.daycarePhoneUsedNodes ?? [];
    if (usedNodes.includes(nodeId)) {
      return reply.code(400).send({ error: '本休息站已使用过培育屋电话' });
    }

    if (!hasHubUpgrade(profile.hubUpgrades, 'hub_daycare_phone')) {
      return reply.code(400).send({ error: '请先在城镇「培育屋」建造「培育屋无线电话」升级' });
    }
    const callCost = RESTSTOP_DAYCARE_PHONE_PRICE;
    if (run.money < callCost) {
      return reply.code(400).send({ error: `资金不足（培育屋无线电话需 ₽${callCost}）` });
    }

    const maxParty = getMaxPartySize(run.activeCurses);
    const savedSafari = resolvePcMonByUidOrSpecies(profile, { uid: monUid, speciesId });
    if (!matchesPcSelection(profile, monUid, savedSafari, speciesId) || !validPartnerTransition(run, run.party)) {
      return reply.code(409).send({ error: memberChanged });
    }
    const summoned = createRogueMon({
      speciesId,
      level: Math.max(5, run.levelCap - 5),
      shiny: Boolean(savedSafari?.shiny),
      rng: createEncounterRng(`${run.seed}-s${run.stage}-${nodeId}-phone-${speciesId}`),
      patchMode: Boolean(run.patchMode),
    });
    if (savedSafari) {
      summoned.ivs = { ...savedSafari.ivs };
      summoned.nature = savedSafari.nature;
      const runPatch = Boolean(run.patchMode);
      if (savedSafari.uniqueMeta?.exoticAbility) {
        summoned.ability = savedSafari.uniqueMeta.exoticAbility;
      } else {
        const eff = getEffectiveSpeciesAbilities(summoned.speciesId, runPatch);
        const validVals = Object.values(eff).filter((a): a is string => Boolean(a));
        if (validVals.includes(savedSafari.ability)) {
          summoned.ability = savedSafari.ability;
        } else {
          const other = getEffectiveSpeciesAbilities(summoned.speciesId, !runPatch);
          let mapped = eff['0'] ?? validVals[0] ?? savedSafari.ability;
          for (const slot of ['0', '1', 'H'] as const) {
            if (other[slot] && other[slot] === savedSafari.ability && eff[slot]) {
              mapped = eff[slot]!;
              break;
            }
          }
          summoned.ability = mapped;
        }
      }
      summoned.pokeball = savedSafari.pokeball;
      if (savedSafari.uniqueMeta) {
        summoned.uniqueMeta = sanitizeUniqueMeta(savedSafari.uniqueMeta);
      }
      if (savedSafari.customMoveIds && savedSafari.customMoveIds.length > 0) {
        const customSlots = savedSafari.customMoveIds
          .map((id) => makeMoveSlot(id, runPatch))
          .filter((s): s is NonNullable<typeof s> => Boolean(s));
        if (customSlots.length > 0) summoned.moves = customSlots.slice(0, 4);
      }
      if (savedSafari.teraType && summoned.speciesId !== 'terapagos' && !summoned.speciesId.startsWith('ogerpon')) {
        summoned.teraType = savedSafari.teraType;
      }
      if (savedSafari.gigantamax && GMAX_CAPABLE_SPECIES.has(summoned.speciesId)) {
        summoned.gigantamax = true;
      }
      applySavedMovePpUps(summoned.moves, savedSafari.movePpUps, runPatch);
    }
    syncHeldItemFormOnMon(summoned);
    if (profile.unlockedGmaxSpeciesIds?.includes(summoned.speciesId) && GMAX_CAPABLE_SPECIES.has(summoned.speciesId)) {
      summoned.gigantamax = true;
    }
    if (!savedSafari) {
      applyLabIvGuarantee(summoned, profile.hubUpgrades);
    }
    const spBaseStats = getEffectiveSpeciesBaseStats(summoned.speciesId, Boolean(run.patchMode));
    if (spBaseStats) {
      summoned.maxHp = calcMaxHp(spBaseStats.hp, summoned.ivs.hp, summoned.evs.hp, summoned.level);
      summoned.currentHp = summoned.maxHp;
    }
    refreshPendingEvolutions(summoned, Boolean(run.patchMode));

    if (!validPartnerTransition(run, run.party, summoned)) return reply.code(409).send({ error: memberChanged });
    if (run.party.length < maxParty) {
      run.party.push(summoned);
    } else if (replaceMonUid) {
      const idx = run.party.findIndex((m) => m.uid === replaceMonUid);
      if (idx < 0) return reply.code(400).send({ error: '未找到要替换的队友' });
      const replacedMon = run.party[idx];
      if (replacedMon?.item) {
        returnItemNameToBag(run.bag, replacedMon.item);
      }
      if (replacedMon && archiveRandomStarter(run, profile, replacedMon, 16)) store.saveProfile(profile);
      run.party[idx] = summoned;
    } else {
      return reply.code(400).send({ error: '队伍已满，请先选择要替换的队友' });
    }

    run.money -= callCost;
    run.stats.totalMoneySpent = (run.stats.totalMoneySpent ?? 0) + callCost;
    run.stats.reststopMoneySpent = (run.stats.reststopMoneySpent ?? 0) + callCost;
    run.daycarePhoneUsedNodes = [...usedNodes, nodeId];
    if (savedSafari?.uid) {
      run.summonedPcUids = Array.from(new Set([...(run.summonedPcUids ?? []), savedSafari.uid]));
    }
    store.saveRun(run);
    return { ok: true, run, profile };
  }
);

// Authentic GBA Level-Up Move Relearner (party_menu.c:3490, move_relearner.c:511):
// FREE and accessible ANYWHERE directly from Party Prep Drawer!
app.post<{ Params: { profileId: string }; Body: RelearnMoveRequest }>(
  '/api/runs/:profileId/relearn-move',
  async (req, reply) => {
    const run = store.getActiveRun(req.params.profileId);
    if (!run || run.status !== 'ACTIVE') {
      return reply.code(404).send({ error: 'No active run' });
    }
    if (hasReservedBattle(run)) return reply.code(409).send({ error: contestConflict });
    if (isVictoryLapLocked(run)) {
      return reply.code(400).send({ error: '冠军连战期间锁定阵容，禁止回忆招式' });
    }
    const { monUid, moveId, replaceSlotIndex } = req.body ?? {};
    const targetMon = run.party.find((m) => m.uid === monUid);
    if (!targetMon) return reply.code(404).send({ error: 'Party member not found' });

    const slot = makeMoveSlot(moveId, Boolean(run.patchMode));
    if (!slot) return reply.code(400).send({ error: '招式无效' });
    if (targetMon.moves.some((m) => m.id === slot.id)) {
      return reply.code(400).send({ error: '该宝可梦已掌握此招式' });
    }
    const legalRelearn = getMonRelearnableMoves(targetMon, Boolean(run.patchMode));
    if (!legalRelearn.some((m) => m.id === slot.id)) {
      return reply.code(400).send({ error: '该宝可梦当前等级无法回忆此招式' });
    }

    if (targetMon.moves.length < 4) {
      targetMon.moves.push(slot);
    } else {
      const rawIdx = Number(replaceSlotIndex);
      const idx = Number.isFinite(rawIdx) ? Math.max(0, Math.min(3, Math.floor(rawIdx))) : 0;
      targetMon.moves[idx] = slot;
    }
    if (Array.isArray(targetMon.pendingLearnMoves) && targetMon.pendingLearnMoves.includes(slot.id)) {
      const rest = targetMon.pendingLearnMoves.filter((id) => id !== slot.id);
      targetMon.pendingLearnMoves = rest.length > 0 ? rest : undefined;
    }
    syncKeldeoResoluteForm(targetMon);
    refreshPendingEvolutions(targetMon, Boolean(run.patchMode));

    store.saveRun(run);
    return { ok: true, run };
  }
);

// Authentic GBA Special + Egg Move Tutor (BATTLE / FULL Reststops, dynamic Rogue_CalculateMovePrice)
protectedPost<{ Params: { profileId: string }; Body: { nodeId?: string; monUid: string; moveId: string; replaceSlotIndex: number } }>(
  '/api/runs/:profileId/tutor-move',
  (req, reply) => {
    const run = store.getActiveRun(req.params.profileId);
    if (!run || run.status !== 'ACTIVE') return reply.code(404).send({ error: 'No active run' });
    if (isVictoryLapLocked(run)) return reply.code(400).send({ error: '冠军连战期间锁定阵容，禁止使用招式教学' });
    const { nodeId, monUid, moveId, replaceSlotIndex } = req.body ?? {};
    const restNode = nodeId
      ? run.nodes.find((n) => n.id === nodeId)
      : run.nodes.find((n) => n.id === run.activeNodeId && n.roomType === 'RESTSTOP');
    if (
      !restNode ||
      restNode.roomType !== 'RESTSTOP' ||
      run.completedNodeIds.includes(restNode.id) ||
      run.activeNodeId !== restNode.id ||
      (restNode.subType !== 'BATTLE' && restNode.subType !== 'FULL')
    ) {
      return reply.code(400).send({ error: '蛋招/特殊教学师仅出现在训练屋或综合休整站' });
    }
    const targetMon = run.party.find((m) => m.uid === monUid);
    if (!targetMon) return reply.code(404).send({ error: 'Party member not found' });

    const tutorMoves = getSpeciesTutorMoves(targetMon, buildTutorExcludeSet(run.runTrPool), Boolean(run.patchMode));
    const chosen = tutorMoves.find((m) => m.id === moveId);
    if (!chosen) return reply.code(400).send({ error: '该宝可梦无法从招式教学师处学习此招式' });
    const profile = store.get(req.params.profileId);
    const hubDiscount = getHubShopDiscount(profile?.townDistricts, profile?.hubUpgrades);
    const priceMult = getShopPriceMultiplier(run.activeCharms, run.activeCurses) * hubDiscount;
    const cost = Math.max(100, Math.round(chosen.price * priceMult));
    if (run.money < cost) return reply.code(400).send({ error: `资金不足（需 ₽${cost}）` });

    const slot = makeMoveSlot(chosen.id, Boolean(run.patchMode));
    if (!slot) return reply.code(400).send({ error: '招式无效' });
    if (targetMon.moves.length < 4) {
      targetMon.moves.push(slot);
    } else {
      const rawIdx = Number(replaceSlotIndex);
      const idx = Number.isFinite(rawIdx) ? Math.max(0, Math.min(3, Math.floor(rawIdx))) : 0;
      targetMon.moves[idx] = slot;
    }
    if (Array.isArray(targetMon.pendingLearnMoves) && targetMon.pendingLearnMoves.includes(slot.id)) {
      const rest = targetMon.pendingLearnMoves.filter((id) => id !== slot.id);
      targetMon.pendingLearnMoves = rest.length > 0 ? rest : undefined;
    }
    syncKeldeoResoluteForm(targetMon);
    refreshPendingEvolutions(targetMon, Boolean(run.patchMode));
    run.money -= cost;
    run.stats.totalMoneySpent = (run.stats.totalMoneySpent ?? 0) + cost;
    run.stats.reststopMoneySpent = (run.stats.reststopMoneySpent ?? 0) + cost;
    store.saveRun(run);
    return { ok: true, run, cost };
  }
);

// Authentic GBA Move Deleter (Rogue_Tutor_MoveDelete)
app.post<{ Params: { profileId: string }; Body: { monUid: string; slotIndex: number } }>(
  '/api/runs/:profileId/delete-move',
  async (req, reply) => {
    const run = store.getActiveRun(req.params.profileId);
    if (!run || run.status !== 'ACTIVE') return reply.code(404).send({ error: 'No active run' });
    if (hasReservedBattle(run)) return reply.code(409).send({ error: contestConflict });
    if (isVictoryLapLocked(run)) return reply.code(400).send({ error: '冠军连战期间锁定阵容，禁止遗忘招式' });
    const { monUid, slotIndex } = req.body ?? {};
    const targetMon = run.party.find((m) => m.uid === monUid);
    if (!targetMon) return reply.code(404).send({ error: 'Party member not found' });
    if (targetMon.moves.length <= 1) return reply.code(400).send({ error: '至少需保留 1 个招式' });
    const idx = Number(slotIndex);
    if (!Number.isInteger(idx) || idx < 0 || idx >= targetMon.moves.length) {
      return reply.code(400).send({ error: '无效招式槽位' });
    }
    targetMon.moves.splice(idx, 1);
    syncKeldeoResoluteForm(targetMon);
    refreshPendingEvolutions(targetMon, Boolean(run.patchMode));
    store.saveRun(run);
    return { ok: true, run };
  }
);

// Authentic GBA Item Courier (Rogue_Encounter_DayCare/scripts.pory:22-72):
// Order stage-legal standard items at DAYCARE/FULL Reststop; delivered automatically at next Reststop!
protectedPost<{
  Params: { profileId: string };
  Body: { nodeId: string; category: 'ball' | 'heal' | 'held_item' | 'tm' | 'evo_item'; itemKey: string };
}>('/api/runs/:profileId/courier-order', (req, reply) => {
  const run = store.getActiveRun(req.params.profileId);
  if (!run || run.status !== 'ACTIVE') return reply.code(404).send({ error: 'No active run' });
  if (isVictoryLapLocked(run)) return reply.code(400).send({ error: '冠军连战期间禁止使用道具快递' });
  const { nodeId, category, itemKey } = req.body ?? {};
  const node = run.nodes.find((n) => n.id === nodeId);
  if (
    !node ||
    node.roomType !== 'RESTSTOP' ||
    (node.subType !== 'DAYCARE' && node.subType !== 'FULL') ||
    run.completedNodeIds.includes(node.id) ||
    run.activeNodeId !== node.id
  ) {
    return reply.code(400).send({ error: '道具快递员仅可在当前未完成的培育/综合休息站使用' });
  }
  if (run.courierOrder) return reply.code(400).send({ error: '当前已有待派送的快递订单，下个休息站自动签收' });
  if (run.courierUsedNodes?.includes(nodeId)) return reply.code(400).send({ error: '本休息站已完成快递订购' });

  const releaseOnFaint = Boolean(
    run.configLab?.releaseOnFaint !== false || run.activeCurses?.includes('curse_release_fainted')
  );
  const maxStageTier: 1 | 2 | 3 = run.stage <= 2 ? 1 : run.stage <= 4 ? 2 : 3;
  const maxBallPrice = run.stage === 0 ? 200 : run.stage === 1 ? 600 : run.stage === 2 ? 1000 : run.stage <= 10 ? 2000 : 6000;

  let nameZh = itemKey;
  let basePrice = 2000;
  let quantity = 1;
  if (category === 'ball') {
    if (itemKey === 'master-ball') {
      return reply.code(400).send({ error: '大师球不可通过道具快递订购' });
    }
    const def = RESTSTOP_SHOP_ITEMS.find((i) => i.category === 'ball' && i.itemKey === itemKey);
    if (!def || def.price > maxBallPrice) return reply.code(400).send({ error: '当前阶段暂不支持订购该精灵球' });
    nameZh = def.nameZh;
    basePrice = def.price;
    quantity = 3;
  } else if (category === 'heal') {
    if (releaseOnFaint && (itemKey === 'revive' || itemKey === 'max-revive')) {
      return reply.code(400).send({ error: '濒死放生模式下禁止订购复活类道具' });
    }
    const def = RESTSTOP_SHOP_ITEMS.find((i) => i.category === 'heal' && i.itemKey === itemKey);
    if (!def) return reply.code(400).send({ error: '未知的药品' });
    if (BATTLE_ENHANCER_KEYS.has(itemKey)) {
      if (def.price > 2000 && run.stage < 3) {
        return reply.code(400).send({ error: '高阶特性/增强道具需在第 4 关后才可通过快递订购' });
      }
    } else {
      const maxHealPrice = 300 + run.stage * 400;
      const isForceRevive = itemKey === 'revive' && !releaseOnFaint;
      if (!isForceRevive && def.id !== 'heal_potion' && def.price > maxHealPrice) {
        return reply.code(400).send({ error: '当前阶段暂不支持订购该高阶药品' });
      }
    }
    nameZh = def.nameZh;
    basePrice = def.price;
    quantity = 2;
  } else if (category === 'held_item') {
    // Strictly restrict to standard NON_BERRY_HELD_ITEMS (blocks Mega Stones, Z-Crystals, Primal Orbs & Legend Plates)
    const meta = NON_BERRY_HELD_ITEMS.find((h) => h.id === itemKey);
    if (!meta) return reply.code(400).send({ error: '该携带道具不支持通过普通快递订购' });
    if (meta.tier > maxStageTier) {
      return reply.code(400).send({ error: `该高阶携带物需在第 ${meta.tier === 2 ? 4 : 6} 关后才可订购` });
    }
    nameZh = meta.nameZh;
    basePrice = meta.price;
  } else if (category === 'tm') {
    const meta = TM_CATALOG.find((t) => t.moveId === itemKey);
    if (!meta) return reply.code(400).send({ error: '未知的永久 TM' });
    if ((run.bag.tms?.[itemKey] ?? 0) > 0) {
      return reply.code(400).send({ error: '本局已拥有该 TM，无需重复订购' });
    }
    if (meta.tier > maxStageTier) {
      return reply.code(400).send({ error: `该高阶 TM 需在第 ${meta.tier === 2 ? 4 : 6} 关后才可订购` });
    }
    nameZh = `${meta.nameZh} [TM]`;
    basePrice = meta.price;
  } else if (category === 'evo_item') {
    const meta = EVO_ITEMS_CATALOG.find((e) => e.id === itemKey);
    if (!meta) return reply.code(400).send({ error: '该进化道具不支持通过快递订购' });
    nameZh = meta.nameZh;
    basePrice = meta.price;
  } else {
    return reply.code(400).send({ error: '无效快递品类' });
  }

  const profile = store.get(req.params.profileId);
  const hubDiscount = getHubShopDiscount(profile?.townDistricts, profile?.hubUpgrades);
  const priceMult = getShopPriceMultiplier(run.activeCharms, run.activeCurses) * hubDiscount;
  const totalCost = Math.max(100, Math.round(basePrice * quantity * priceMult));
  if (run.money < totalCost) return reply.code(400).send({ error: `资金不足（快递订购需 ₽${totalCost}）` });

  run.money -= totalCost;
  run.stats.totalMoneySpent = (run.stats.totalMoneySpent ?? 0) + totalCost;
  run.stats.reststopMoneySpent = (run.stats.reststopMoneySpent ?? 0) + totalCost;
  run.courierOrder = {
    category,
    itemId: `courier_${category}_${itemKey}`,
    itemKey,
    nameZh,
    quantity,
    orderedAtNodeId: nodeId,
  };
  run.courierUsedNodes = [...(run.courierUsedNodes ?? []), nodeId];
  store.saveRun(run);
  return { ok: true, run, order: run.courierOrder, cost: totalCost };
});

// Sandbox battle report is strictly local-only (never mutates real cloud profile or safari box)
app.post<{ Body: BattleReportRequest }>('/api/battles/report', async (req, reply) => {
  const { profileId } = req.body;
  const profile = store.get(profileId);
  if (!profile) {
    return reply.code(404).send({ error: 'Profile not found' });
  }
  return { ok: true, profile, awardedMoney: 0, sandboxOnly: true };
});

return app;
}
