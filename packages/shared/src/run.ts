import type { BattleFormat, DifficultyPreset, RoomType } from './constants.js';
import type { BagHealItemId, PokeballId, RogueMonInstance } from './battle.js';
import type { CampaignId, VictoryLapDifficulty } from './phase4.js';
import type { AdventureNode, BattleGimmickId } from './types.js';

export type RunStatus = 'ACTIVE' | 'VICTORY' | 'DEFEAT';

export interface RunBag {
  balls: Partial<Record<PokeballId, number>>;
  heals: Partial<Record<BagHealItemId, number>>;
  heldItems?: Record<string, number>; // Showdown item id -> count in bag
  tms?: Record<string, number>; // Reusable TMs (count >= 1 = permanently usable all run)
  trs?: Record<string, number>; // Single-use dynamic TRs (moveId -> count)
  evoItems?: Record<string, number>; // Specific evolution stones / link cable / regional artefacts
}

export interface RunConfigLab {
  expAll: boolean;
  overLevel: boolean;
  evGain?: boolean; // Authentic Emerald Rogue CONFIG_TOGGLE_EV_GAIN (default true)
  releaseOnFaint?: boolean; // Authentic Emerald Rogue permadeath (default true)
  bagWipe?: boolean; // Authentic Emerald Rogue CONFIG_TOGGLE_BAG_WIPE (false = Hub Bag snapshot carry-in, true = basic bag)
  rainbowMode?: boolean; // Authentic Emerald Rogue TRAINER_ORDER_RAINBOW (Gym/E4/Champ shuffled + global unique types)
}

export interface CourierOrderState {
  category: 'ball' | 'heal' | 'held_item' | 'tm' | 'evo_item';
  itemId: string;
  itemKey: string;
  nameZh: string;
  quantity: number;
  orderedAtNodeId: string;
}

export interface FallenMonRecord {
  speciesId: string;
  name: string;
  level: number;
  stage: number;
  heldItemReturned?: string;
}

export interface RunStats {
  battlesWon: number;
  monsCaught: number;
  shinyCaught: number;
  legendsCaught: number;
  faintedCount: number;
  partnerFainted?: boolean;
  roomsCleared?: number;
  totalMoneySpent?: number;
  reststopMoneySpent?: number;
  defeatedEvilTeamBoss?: boolean;
  /** Server-tracked anti-cheese stats for Prestige Leaderboard Contracts (latched across the entire run) */
  maxPartySizeReached?: number;
  usedLegendInRun?: boolean;
  /** Distinct Legendary/Mythical mon UIDs deployed in NPC battles or Victory */
  usedLegendUids?: string[];
  /** Legendary/Mythical count in the final Victory Hall of Fame party (flat -1,000/mon score deduction) */
  finalPartyLegendCount?: number;
  maxMonBstUsed?: number;
  rainbowContractBroken?: boolean;
  rainbowBrokenTypes?: string[];
  dragonFlightContractBroken?: boolean;
  mineralContractBroken?: boolean;
  kantoOriginContractBroken?: boolean;
}

export interface RunScoreBaseItem {
  labelZh: string;
  points: number;
  detailZh?: string;
}

export interface RunScoreModifierItem {
  labelZh: string;
  deltaPct: number; // e.g. +0.25 = +25%, -0.15 = -15%
}

export interface CardContractStatus {
  hasContract: boolean;
  contractId?:
    | 'rainbow_pure'
    | 'dragon_flight'
    | 'mineral_guard'
    | 'kanto_origin'
    | 'small_squad'
    | 'low_bst';
  labelZh: string;
  intact: boolean;
  /** Active bonus percentage (e.g. 0.35 = +35%) when run finishes in VICTORY */
  bonusPct: number;
  statusZh: string;
}

export interface RunScoreBreakdown {
  baseItems: RunScoreBaseItem[];
  baseTotal: number;
  difficultyMult: number;
  difficultyLabelZh: string;
  additiveModifiers: RunScoreModifierItem[];
  additivePoolMult: number; // max(0.50, 1 + sum(deltaPct))
  totalMult: number;
  finalScore: number;
  contractStatus?: CardContractStatus;
}

export interface HubLevelGainEntry {
  monUid: string;
  speciesId: string;
  nameZh?: string;
  fromLevel: number;
  toLevel: number;
  source: 'embark' | 'daycare';
  canEvolveNow?: boolean;
}

export interface RunSettlementSummary {
  isVictory: boolean;
  roomsCleared: number;
  badges: number;
  battlesWon: number;
  difficultyRate: number;
  hubMoneyAwarded: number;
  buildingSuppliesAwarded: number;
  enemyGimmickBonus?: boolean;
  berryRoundsMatured?: number;
  berriesMatured?: number;
  safariBallsAwarded?: number;
  daycareGrowthAwarded?: boolean;
  hubLevelsGained?: HubLevelGainEntry[];
  score: number;
  scoreBreakdown?: RunScoreBreakdown;
  settledAt: string;
}

export interface RunSchedule {
  legendaryStages: number[];
  hideoutStages: number[];
  shrineStage: number;
}

export interface RoamerMonState {
  speciesId: string;
  level: number;
  currentHp: number;
  maxHp: number;
  hpPercent?: number;
  status?: string;
  shiny?: boolean;
  caughtOrDefeated?: boolean;
}

export interface RouteNodeProgress {
  clearedTrainerIds?: string[];
  claimedItemIds?: string[];
  claimedEventIds?: string[];
  discoveredWildIds?: string[];
  consumedSpotIds?: string[];
  wildRepeatCounts?: Record<string, number>;
  deckCursor?: number;
}

export interface PartySnapshotRecord {
  stage: number;
  labelZh: string;
  speciesIds: string[];
}

// Only the battle effects are reserved at judging. Real balls, winnings and
// capture records are owned by the server, and change only on completion.
export type ContestChoice =
  | { kind: 'replace'; uid: string }
  | { kind: 'join' | 'safari' | 'restricted' | 'none' };

export interface ContestBattle {
  party: RogueMonInstance[];
  heals: RunBag['heals'];
  heldItems?: RunBag['heldItems'];
  faintedInBattle: number;
  faintedPlayerUids?: string[];
  gimmickCharges?: import('./battle.js').GimmickChargeMap;
  choice: ContestChoice;
}

export interface ContestCheckpoint extends ContestBattle {
  version: 1;
  runId: string;
  nodeId: string;
  candidateId: string;
  basis: string;
}

export interface ContestScore {
  outcome: 'CAUGHT' | 'WIN' | 'FLED';
  monName: string;
  speciesId: string;
  totalScore: number;
  targetScore: number;
  wonPrize: boolean;
  rewardMoney: number;
  prizeItemNameZh?: string;
  caughtMon?: RogueMonInstance | null;
  pendingBattle?: ContestCheckpoint;
  // An extra life returned the player to the map AFTER applying the result.
  // Only the remaining step to leave the node is valid.
  awardApplied?: true;
}

export interface RunState {
  id: string;
  profileId: string;
  seed: string;
  /** True when the player explicitly entered a custom seed at embark (flat base-score adjustment) */
  usedCustomSeed?: boolean;
  status: RunStatus;
  stage: number; // 0..13
  badges: number;
  levelCap: number;
  levelOffset?: number;
  softLevelCap?: number;
  difficulty: DifficultyPreset;
  battleFormat: BattleFormat;
  pokedexVariant?: string;
  evilTeamId?: string;
  evilTeamNameZh?: string;
  teamBossTrainerId?: string;
  rivalTrainerId?: string;
  rivalBaseSpeciesIds?: string[];
  rivalEncounterStages?: number[];
  rivalEncounteredStages?: number[];
  /** Cross-battle Rival memory within a single run (C7, cleared automatically when run ends). */
  rivalIntel?: Record<string, import('./ai.js').RevealedMonIntelSnapshot>;
  rivalHasShiny?: boolean;
  bossTrainerIds?: string[];
  legendarySpeciesIds?: string[];
  usedLegendarySpeciesIds?: string[];
  roamer?: RoamerMonState;
  partySnapshots?: PartySnapshotRecord[];
  rareShopEnabled?: boolean;
  initialStarterSpeciesId?: string;
  /** Server-assigned run member, never a PC record. Absent on earlier adventures. */
  readonly initialStarterUid?: string;
  /** Persistent PC SafariMonRecord UID embarked as lead starter (absent for temporary random starters). */
  embarkStarterUid?: string;
  /** Persistent PC SafariMonRecord UID embarked as Doubles co-lead partner. */
  embarkPartnerUid?: string;
  /** Persistent PC SafariMonRecord UIDs summoned mid-run via Daycare Phone. */
  summonedPcUids?: string[];
  usedRandomStarter?: boolean;
  labInitialSpeciesIds?: string[];
  configLab?: RunConfigLab;
  schedule?: RunSchedule;
  campaignId: CampaignId;
  activeCharms: string[];
  activeCurses: string[];
  enabledGimmicks?: BattleGimmickId[]; // GBA Challenge Frontier pedestals: mega / zmove / dynamax / tera
  enemyGimmicksEnabled?: boolean; // Plan A optional high-bounty toggle: bosses also use unlocked gimmicks (+30% hub rewards)
  healingFlaskEnabled?: boolean; // GBA ITEM_HEALING_FLASK challenge toggle (off = key-battle auto-heal, on = progressive flask)
  /** Frozen Emerald Rogue Revised / Patch Mode snapshot at run start (isolated from Hub toggles). */
  patchMode?: boolean;
  wildCaptureBonusMult?: number; // Marts Catch Master + Character Card wild capture boost
  equippedCardId?: string; // Snapshot of equipped character card at run start
  equippedLookId?: string | null; // Snapshot of decoupled trainer look at run start
  trainerSprite?: string; // Snapshot of resolved trainer sprite at run start
  equippedTitleId?: string | null; // Snapshot of equipped title at run start
  equippedFrameId?: string; // Snapshot of equipped card frame at run start
  equippedBadgeIds?: string[]; // Snapshot of equipped honor badges at run start
  trainerRank?: number; // Frozen Trainer Rank at run start
  cardExpMult?: number; // Wally +15% EXP passive
  cardBountyMult?: number; // Nemona +20% Trainer/Boss bounty passive
  cardShinyMult?: number; // N +15% wild shiny passive
  leonDiscountUsed?: boolean; // Leon first TM/gimmick 30% off per run
  bankInterestEarned?: number; // Cumulative Gym Interest dividend earned in this run
  activeUniqueSignalIds?: string[]; // Legacy snapshot of Prof Lab Unique Signals locked at run start
  seenUniqueSignalIds?: string[]; // Legacy per-run dedup
  trackedUniqueOffers?: import('./types.js').DynamicUniqueOffer[]; // Snapshot of locked Dynamic Unique Lab offers tracked into this run
  resolvedUniqueOfferIds?: string[]; // Only marked once actually caught or defeated (never wasted on unvisited routes!)
  /** Snapshot of the seasonal Christmas Event tracked Unique offer (isolated from Lab offers & main seed RNG). */
  seasonalEventId?: string;
  maxStages?: number;
  seasonalUniqueOffer?: import('./types.js').DynamicUniqueOffer | null;
  seasonalUniqueResolved?: boolean;
  assignedSeasonalUniqueNodeId?: string;
  shinyResearch?: boolean; // Snapshot of town_lab_shiny_research for consistent shiny odds
  routeProgressByNode?: Record<string, RouteNodeProgress>; // Persistent route/hideout F5 progress
  assignedLegendaryByNode?: Record<string, string>; // Persistent node->legendary lock (prevents F5 reroll)
  assignedUniqueSignalByNode?: Record<string, string>; // Persistent node->unique signal lock
  honeyBaitAttractedNodes?: string[]; // Nodes where paid Honey Tree bait already attracted once
  honeyTreeEncounterByNode?: Record<
    string,
    {
      mon: RogueMonInstance;
      baitTypes: string[];
      usedPaidBait: boolean;
    }
  >; // Persistent single-tree encounter lock (prevents F5 shiny reroll & refresh shiny loss)
  gameshowSessionByNode?: Record<
    string,
    {
      selectedTheme?: GameshowTheme;
      swappedAudioOnce?: boolean;
      currentRound: number;
      wins: number;
      status: GameshowSessionStatus;
      lastResult?: GameshowAnswerFeedback;
    }
  >; // Server-authoritative Gameshow session state (prevents F5 cheat & client prize tampering)
  battleSimStateByNode?: Record<
    string,
    {
      rentalParty: RogueMonInstance[];
      enemyTeam: RogueMonInstance[];
      enemyName: string;
      trainerSprite?: string;
      itemPrizeId: string;
      itemPrizeNameZh: string;
      lockedWager?: 'money' | 'held_item' | 'iv_boost';
      lockedTargetMonUid?: string;
    }
  >; // Server-authoritative Battle Sim rental, wager & prize lock
  catchingContestByNode?: Record<
    string,
    {
      data: CatchingContestData;
      fieldState?: CatchingContestFieldState;
      settledResult?: ContestScore;
      legacyBasis?: string;
    }
  >; // Server-authoritative Catching Contest candidates, targetScore & F5 settlement lock
  labOffersByNode?: Record<
    string,
    {
      offers: RogueMonInstance[];
      hasFallen: boolean;
    }
  >; // Server-authoritative Lab adoption offers lock
  shopBoughtRareByNode?: Record<string, string[]>; // Single-purchase cap for rare shop items per reststop node
  runTrPool?: string[]; // Per-run deterministic 50-move TR catalog (GBA RandomiseTRMoves)
  courierOrder?: CourierOrderState | null; // Pending Item Courier delivery
  courierUsedNodes?: string[]; // Prevent re-ordering multiple times at same Daycare node
  victoryLapMilestones?: number[]; // Claimed Victory Lap milestone thresholds (5 / 15)
  randomStarterArchivedToSafari?: boolean; // Remains set after capture, eviction and Victory Lap.
  money: number;
  party: RogueMonInstance[];
  bag: RunBag;
  nodes: AdventureNode[];
  activeNodeId?: string | null;
  currentNodeId: string | null;
  completedNodeIds: string[];
  daycarePhoneUsedNodes?: string[];
  randomanUsedNodes?: string[];
  flaskCharges?: number;
  flaskMaxCharges?: number;
  gimmickCharges?: import('./battle.js').GimmickChargeMap; // Independent 1-charge per enabled gimmick (true = glowing/ready, false = grayed/spent; Rival drops 星愿充能核 to recharge all)
  honeyTreeBaitType?: string;
  honeyTreeBaitTypes?: string[]; // Authentic multi-Pokéblock type flags (rogue.h:266)
  honeyBaitRollCount?: number; // Deterministic counter replacing Date.now() for Honey Tree lures
  routeRerollCount?: number; // Deterministic counter replacing Date.now() for Route wild rerolls
  signIntelBought?: Record<
    string,
    {
      lead?: boolean;
      ace?: boolean;
      stageLabel?: string;
      bossName?: string;
      specialtyType?: string;
      weatherLabelZh?: string;
      teamSize?: number;
      leadMon?: SignScoutReport['leadMon'];
      aceMon?: SignScoutReport['aceMon'];
    }
  >;
  fallenMons?: FallenMonRecord[];
  failedQuestIds?: string[]; // Per-run failed challenge quests (prevents free unlock on Hall of Fame)
  speciesCatchCounts?: Record<string, number>;
  wildChain?: { speciesId: string; count: number };
  victoryLapCount?: number;
  hallOfFameChampionId?: string;
  victoryLap?: VictoryLapState;
  settlement?: RunSettlementSummary;
  stats: RunStats;
  startedAt: string;
  updatedAt: string;
}

export interface VictoryLapOpponentMatch {
  matchNumber: number;
  championId: string;
  profileId: string;
  nickname: string;
  equippedCardId: string;
  equippedTitleId?: string | null;
  equippedFrameId?: string;
  equippedBadgeIds?: string[];
  trainerRank?: number;
  trainerSprite: string;
  sourceDifficulty: VictoryLapDifficulty;
  battleFormat: BattleFormat;
  campaignId: CampaignId;
  bestStreak: number;
  score: number;
  isSelfMirror: boolean;
  isCrossDifficulty: boolean;
  isMilestoneBoss: boolean;
  partySpeciesIds: string[];
  partyShinyFlags: boolean[];
  enemyTeam: RogueMonInstance[];
  enabledGimmicks: BattleGimmickId[];
}

export interface VictoryLapDefeatedRecord {
  matchNumber: number;
  championId: string;
  nickname: string;
  equippedCardId: string;
  sourceDifficulty: VictoryLapDifficulty;
  isSelfMirror: boolean;
  partySpeciesIds: string[];
}

export interface VictoryLapSettlement {
  difficulty: VictoryLapDifficulty;
  totalWins: number;
  isNewPersonalBest: boolean;
  previousBestStreak: number;
  hubMoneyAwarded: number;
  buildingSuppliesAwarded: number;
  milestoneSuppliesAwarded: number;
  newlyClaimedMilestones: number[];
  defeatedOpponents: VictoryLapDefeatedRecord[];
  hubLevelsGained?: HubLevelGainEntry[];
  settledAt: string;
}

export interface VictoryLapState {
  active: boolean;
  difficulty: VictoryLapDifficulty;
  streak: number;
  cycle: number;
  selfMirrorUsed: boolean;
  defeatedChampionIds: string[];
  defeatedHistory: VictoryLapDefeatedRecord[];
  currentOpponent: VictoryLapOpponentMatch | null;
  cycleResetNotice?: string;
  milestoneNotice?: string;
  settlement?: VictoryLapSettlement;
}

export interface RunLaunchConfig {
  difficulty: DifficultyPreset;
  battleFormat: BattleFormat;
  campaignId: CampaignId;
  pokedexVariant: string;
  selectedCharms: string[];
  selectedCurses: string[];
  enabledGimmicks?: BattleGimmickId[];
  enemyGimmicksEnabled?: boolean;
  healingFlaskMode?: boolean;
  patchMode?: boolean;
  rainbowMode?: boolean;
  expAll: boolean;
  overLevel: boolean;
  evGain?: boolean;
  releaseOnFaint: boolean;
  bagWipe?: boolean;
  seed: string;
}

export interface StartRunRequest {
  profileId: string;
  starterSpeciesId: string;
  starterUid?: string;
  daycarePartnerSpeciesId?: string;
  daycarePartnerUid?: string;
  isTemporaryRandomStarter?: boolean;
  randomStarterShiny?: boolean;
  unchosenRandomStarterIds?: string[];
  difficulty: DifficultyPreset;
  battleFormat: BattleFormat;
  pokedexVariant?: string;
  configLab?: RunConfigLab;
  campaignId?: CampaignId;
  activeCharms?: string[];
  activeCurses?: string[];
  enabledGimmicks?: BattleGimmickId[];
  enemyGimmicksEnabled?: boolean;
  healingFlaskMode?: boolean;
  patchMode?: boolean;
  seed?: string;
  seasonalEventId?: string;
}

export interface CompleteNodeRequest {
  nodeId: string;
  outcome: 'WIN' | 'LOSE' | 'CAUGHT' | 'FLED' | 'EVENT_DONE';
  party: RogueMonInstance[];
  bag: RunBag;
  moneyDelta: number;
  caughtMon?: RogueMonInstance | null;
  wildSpeciesId?: string;
  faintedInBattle?: number;
  faintedPlayerUids?: string[];
  gimmickCharges?: import('./battle.js').GimmickChargeMap;
  grantCharmId?: string;
  grantCurseId?: string;
  battleSimWager?: 'money' | 'held_item' | 'iv_boost';
  battleSimTargetMonUid?: string;
  contestWonPrize?: boolean;
  contestAction?: 'claim' | 'continue' | 'legacy';
  contestRunId?: string;
  contestChoice?: ContestChoice;
  contestCapturedMon?: RogueMonInstance | null;
  shrineDropMonUid?: string;
  labOfferIndex?: number;
  labTakeSupply?: boolean;
  labAdoptedMon?: RogueMonInstance | null;
  labReplaceMonUid?: string;
  labFallenSpeciesId?: string;
  aiBattleReport?: import('./ai.js').AiBattleReport;
}

export interface ShopItemDefinition {
  id: string;
  category: 'ball' | 'heal' | 'service' | 'held_item' | 'tm' | 'tr' | 'daycare' | 'evo_item' | 'gimmick_item' | 'form_item';
  itemKey: string;
  nameZh: string;
  descZh: string;
  price: number;
  basePrice?: number;
  discountBadgeZh?: string;
  soldOut?: boolean;
  isRare?: boolean;
  meta?: {
    moveType?: string;
    movePower?: number;
    natureName?: string;
    daycareAction?: 'iv_boost' | 'level_cap' | 'mint';
    gimmickKind?: 'mega_stone' | 'z_crystal' | 'tera_shard' | 'max_mushrooms' | 'max_soup' | 'form_change';
    teraType?: string;
    usageMode?: 'consumable' | 'per_battle';
    reusable?: boolean;
    targetSpeciesId?: string;
  };
}

export interface ShopBuyRequest {
  itemId: string;
  quantity?: number;
  nodeId?: string;
  targetMonUid?: string;
  targetFormSpeciesId?: string;
}

export interface EquipItemRequest {
  monUid: string;
  itemId: string | ''; // empty string unequips back to bag
  fromMonUid?: string; // optional teammate UID for 1-tap transfer/swap
}

export interface UseBagHealRequest {
  monUid: string;
  itemId: BagHealItemId;
  moveSlotIndex?: number;
}

export interface UseTmRequest {
  monUid: string;
  moveId: string;
  replaceSlotIndex?: number;
  isTr?: boolean;
}

export interface ReorderPartyRequest {
  fromIndex: number;
  toIndex: number;
  // Optional for older callers. If present, the whole snapshot must match before swapping.
  expected?: {
    runId: string;
    stage: number;
    activeNodeId: string | null;
    partyUids: string[];
  };
}

export interface EvolveMonRequest {
  monUid: string;
  targetSpeciesId?: string;
  useEvoStone?: boolean;
  evoItemId?: string;
}

export interface LearnMoveRequest {
  monUid: string;
  moveId: string;
  replaceSlotIndex: number | 'skip' | 'skip_all';
}

export interface DaycarePhoneRequest {
  nodeId: string;
  speciesId: string;
  monUid?: string;
  replaceMonUid?: string;
}

export interface RelearnMoveRequest {
  monUid: string;
  moveId: string;
  replaceSlotIndex: number;
}

export interface SyncPartyLevelRequest {
  mode: 'boss' | 'progress';
  nodeId?: string;
  monUid?: string;
}

export interface ToggleEvoPromptRequest {
  monUid: string;
  suppressed: boolean;
}

export interface AchievementUnlockNotice {
  questId: string;
  nameZh: string;
  descriptionZh: string;
  rewardMoney: number;
  rewardSupplies: number;
}

export interface NodeEventOption {
  id: string;
  label: string;
  desc: string;
  moneyDelta?: number;
  hpPercentDelta?: number; // e.g. -30 or +100
  grantBall?: { id: PokeballId; count: number };
  grantHeal?: { id: BagHealItemId; count: number };
  grantHeldItem?: string;
  grantSpeciesId?: string;
  grantCharmId?: string;
  grantCurseId?: string;
  isQuizCorrect?: boolean;
}

export interface RouteWildSpot {
  id: string;
  mon: RogueMonInstance;
  isRare?: boolean;
  isRoamer?: boolean;
}

export interface RouteTrainerSpot {
  id: string;
  enemyName: string;
  trainerSprite?: string;
  specialtyType?: string;
  trainerPokeballSlug?: string;
  enemyTeam: RogueMonInstance[];
  doubles: boolean;
  rewardMoney: number;
  evadeChance?: number;
  isGatekeeper?: boolean;
  rivalEncounterIndex?: number;
  rivalDialogueZh?: string;
}

export interface RouteGroundItem {
  id: string;
  kind: 'ball' | 'heal' | 'held_item' | 'tm' | 'tr' | 'evo_item' | 'money';
  itemKey: string;
  count: number;
  nameZh: string;
  descZh: string;
}

export interface RouteBerryTree {
  id: string;
  berryKey: string;
  count?: number;
  nameZh: string;
  descZh: string;
}

export interface RouteRandomanOffer {
  id: string;
  greetingZh: string;
  offerMon?: RogueMonInstance;
}

export interface RouteExploreData {
  routeTitle: string;
  difficultyLabel: string;
  nodeDepth?: number;
  weatherHint?: string;
  ecologyTypes?: string[];
  wildSpots: RouteWildSpot[];
  trainerSpots: RouteTrainerSpot[];
  gatekeeperRival?: RouteTrainerSpot;
  groundItems: RouteGroundItem[];
  berryTree?: RouteBerryTree;
  randoman?: RouteRandomanOffer;
}

export interface SignScoutReport {
  stageLabel: string;
  bossName: string;
  trainerSprite?: string;
  specialtyType?: string;
  weatherLabelZh?: string;
  leadMon?: {
    speciesId: string;
    dexNum: number;
    name: string;
    level: number;
    types: string[];
  };
  aceMon?: {
    speciesId: string;
    dexNum: number;
    name: string;
    level: number;
    types: string[];
  };
  leadCost?: number;
  aceCost?: number;
  revealedLead?: boolean;
  revealedAce?: boolean;
  teamSize: number;
}

export interface HoneyTreeData {
  attractedMon: RogueMonInstance;
  activeBaitType?: string;
  activeBaitTypes?: string[];
  usedPaidBait?: boolean;
  singleCost?: number;
  dualCost?: number;
  matchingInfo?: {
    exactDualCount: number;
    unionCount: number;
  };
}

export interface DarkDealOffer {
  id: string;
  charmId: string;
  charmNameZh: string;
  charmDescZh: string;
  curseId: string;
  curseNameZh: string;
  curseDescZh: string;
  curseBonusPct?: number;
}

export interface ShrineContractData {
  variantId?: 'sacred_ash' | 'war_altar' | 'vitality_spring' | 'relic_altar';
  titleZh?: string;
  bonusSummaryZh?: string;
  healsParty?: boolean;
  ivBonusAll?: number;
  bonusItemsZh?: string;
  grantCharmId: string;
  grantCharmNameZh: string;
  grantCharmDescZh: string;
  costCurseId: string;
  costCurseNameZh: string;
  costCurseDescZh: string;
  alreadyOwned?: boolean;
}

export type GameshowTheme = 'silhouette' | 'cry' | 'stat' | 'ability';

export type GameshowQuestionMode =
  | 'bst'
  | 'spe'
  | 'atk'
  | 'spa'
  | 'def'
  | 'hp'
  | 'silhouette'
  | 'cry'
  | 'ability';

export type GameshowSessionStatus =
  | 'choosing_mode'
  | 'playing'
  | 'won_round'
  | 'won_all'
  | 'lost'
  | 'claimed';

export interface GameshowAnswerDetail {
  id: string;
  label: string;
  speciesId: string;
  dexNum: number;
  statText: string;
  isCorrect: boolean;
}

export interface GameshowAnswerFeedback {
  roundIndex: number;
  correct: boolean;
  pickedId: string;
  correctId: string;
  correctLabel: string;
  correctSpeciesId: string;
  correctDexNum: number;
  details: GameshowAnswerDetail[];
}

export interface GameshowRoundOption {
  id: string;
  label: string;
  speciesId?: string;
  dexNum?: number;
  types?: string[];
}

export interface GameshowRoundData {
  roundIndex: number;
  mode: GameshowQuestionMode;
  promptSpeciesId?: string;
  promptDexNum?: number;
  promptAbilityNameZh?: string;
  rewardMoney: number;
  prizeSummaryZh: string;
  nextPrizeSummaryZh?: string;
  bonusHeldItem?: boolean;
  title: string;
  desc: string;
  options: GameshowRoundOption[];
}

export interface GameshowSessionView {
  selectedTheme?: GameshowTheme;
  swappedAudioOnce?: boolean;
  currentRound: number;
  wins: number;
  status: GameshowSessionStatus;
  currentPrizeZh: string;
  nextPrizeZh?: string;
  tierPrizes?: string[];
  currentRoundData?: GameshowRoundData;
  lastResult?: GameshowAnswerFeedback;
}

export interface BattleSimWagerPreview {
  moneyWin: number;
  moneyLosePct: number;
  ivWinDelta: number;
  ivLoseDelta: number;
  itemPrizeId: string;
  itemPrizeNameZh: string;
  itemWinBonusMoney: number;
  itemLoseCount: number;
}

export interface RouteStepSyncRequest {
  nodeId: string;
  outcome: 'WIN' | 'LOSE' | 'CAUGHT' | 'FLED' | 'LOOT';
  party: RogueMonInstance[];
  bag: RunBag;
  moneyDelta: number;
  caughtMon?: RogueMonInstance | null;
  battleKind?: 'WILD' | 'TRAINER';
  wildSpeciesId?: string;
  roamerRemainingHp?: number;
  roamerRemainingStatus?: string;
  isRivalGatekeeper?: boolean;
  faintedInBattle?: number;
  faintedPlayerUids?: string[];
  gimmickCharges?: import('./battle.js').GimmickChargeMap;
  claimedItemId?: string;
  clearedTrainerId?: string;
  claimedEventId?: string;
  progress?: RouteNodeProgress;
  aiBattleReport?: import('./ai.js').AiBattleReport;
}

export interface HideoutRaidData {
  teamNameZh: string;
  isLeaderHideout?: boolean;
  clearRewardZh?: string;
  healNoteZh?: string;
  grunt: {
    enemyName: string;
    trainerSprite?: string;
    introZh?: string;
    enemyTeam: RogueMonInstance[];
    doubles: boolean;
    rewardMoney: number;
  };
  supplyBox: {
    nameZh: string;
    descZh: string;
    grantBall: { id: PokeballId; count: number };
    grantHeal: { id: BagHealItemId; count: number };
  };
  boss: {
    enemyName: string;
    trainerSprite?: string;
    introZh?: string;
    specialtyType?: string;
    initialWeather?: string;
    initialTerrain?: string;
    weatherLabelZh?: string;
    enemyTeam: RogueMonInstance[];
    doubles: boolean;
    rewardMoney: number;
  };
}

export interface CatchingContestFieldState {
  ballsRemaining: number;
  berriesRemaining: number;
  roamingCandidateIds: string[];
  fledCandidateIds: string[];
  alertByCandidateId: Record<string, number>;
  berryCalmedIds: string[];
}

export interface CatchingContestData {
  themeType: string;
  scoringStat?: 'hp' | 'atk' | 'def' | 'spa' | 'spd' | 'spe';
  scoringStatZh?: string;
  targetScore: number;
  contestBalls: number;
  candidates: Array<{
    id: string;
    mon: RogueMonInstance;
    bst: number;
    types: string[];
    hintTier?: 'S' | 'A' | 'B' | 'C';
  }>;
}

export interface EnterNodeResponse {
  node: AdventureNode;
  roomType: RoomType;
  passCompleted?: boolean;
  selectableNodeIds?: string[];
  reststopSubType?: string;
  encounter?: {
    kind: 'WILD' | 'TRAINER' | 'BOSS';
    enemyName: string;
    battleEnemyName?: string;
    enemyTeam: RogueMonInstance[];
    doubles: boolean;
    trainerSprite?: string;
    specialtyType?: string;
    trainerPokeballSlug?: string;
    initialWeather?: string;
    initialTerrain?: string;
    weatherLabelZh?: string;
    rentalParty?: RogueMonInstance[]; // For BATTLE_SIM rental battles
    catchingContest?: boolean; // For CATCHING_CONTEST special bonus
    battleSimWagerPreview?: BattleSimWagerPreview;
  };
  routeExplore?: RouteExploreData;
  hideoutRaid?: HideoutRaidData;
  catchingContest?: CatchingContestData;
  contestCheckpointVersion?: 1;
  catchingContestSettled?: NonNullable<RunState['catchingContestByNode']>[string]['settledResult'];
  honeyTree?: HoneyTreeData;
  darkDealOffers?: DarkDealOffer[];
  shrineContract?: ShrineContractData;
  gameshowRounds?: GameshowRoundData[];
  gameshowSession?: GameshowSessionView;
  reststopRandoman?: RouteRandomanOffer;
  reststopRival?: RouteTrainerSpot;
  reststopCourierDelivered?: { itemKey: string; nameZh: string; quantity: number };
  reststopAutoHealed?: boolean;
  reststopFlaskRefilled?: boolean;
  updatedRun?: RunState;
  labOffers?: RogueMonInstance[];
  labHasFallen?: boolean;
  signScout?: SignScoutReport;
  shopItems?: ShopItemDefinition[];
  eventTitle?: string;
  eventDesc?: string;
  eventOptions?: NodeEventOption[];
}
