import type { BattleFormat, DifficultyPreset, GameMode, QuestCategory, RoomType } from './constants.js';
import type { BagHealItemId, PokeballId, StatBlock } from './battle.js';

export type GenerationId =
  | 'modern'
  | 'gen1'
  | 'gen2'
  | 'gen3'
  | 'gen4'
  | 'gen5'
  | 'gen6'
  | 'gen7'
  | 'gen8'
  | 'gen9';

export interface GenerationDefinition {
  id: GenerationId;
  badgeZh: string;
  nameZh: string;
  regionZh: string;
  regionKey: string;
  pokedexVariantKey: string;
  speciesCount: number;
  representativeSprite: string;
  accentHex: string;
  descZh: string;
  clearAchievementId?: string;
  unlockCardId?: string;
}

export type AchievementRarity = 'common' | 'rare' | 'epic' | 'legendary';

export interface TitleDefinition {
  id: string;
  nameZh: string;
  rarity: AchievementRarity;
  sourceAchievementId: string;
  descZh: string;
}

export type AvatarFrameMotif =
  | 'minimal'
  | 'pokeball'
  | 'wave'
  | 'flame'
  | 'crystal'
  | 'jade'
  | 'prism'
  | 'wood'
  | 'radar'
  | 'laurel'
  | 'aurora'
  | 'obsidian'
  | 'crown'
  | 'ember'
  | 'rainbow'
  | 'villain'
  | 'badge'
  | 'scholar'
  | 'star'
  | 'shield'
  | 'duo'
  | 'spark'
  | 'ten_crowns'
  | 'mirror'
  | 'town'
  | 'element'
  | 'wreath';

export interface CardFrameDefinition {
  id: string;
  nameZh: string;
  descZh: string;
  rarity: AchievementRarity;
  unlockType: 'free' | 'gold' | 'achievement';
  priceMoney?: number;
  sourceAchievementId?: string;
  borderClass: string;
  accentHex: string;
  secondaryHex?: string;
  motif?: AvatarFrameMotif;
  surfaceTintClass: string;
}

export interface HonorBadgeDefinition {
  id: string;
  nameZh: string;
  icon: string;
  rarity: AchievementRarity;
  sourceAchievementId: string;
  descZh: string;
}

export interface QuestDefinition {
  id: string;
  name: string;
  nameZh: string;
  description: string;
  descriptionZh: string;
  displayGroup: string;
  category: QuestCategory;
  rarity?: AchievementRarity;
  rewardTitleId?: string;
  rewardFrameId?: string;
  rewardBadgeId?: string;
  rewardCardId?: string;
  masterySpeciesId?: string;
  masteryDexNum?: number;
  masteryFamilyIds?: string[];
  rewardShopItemIds?: string[];
  rewardGmaxSpeciesIds?: string[];
  progressTarget?: number;
  flags: string[];
  triggers: Array<{
    on: string[];
    condition: string;
    params?: string[];
    pass?: string;
    fail?: string;
  }>;
  rewards: Array<Record<string, unknown>>;
  sourceFile: string;
}

export interface TrainerDefinition {
  id: string;
  name: string;
  nameZh: string;
  region: string;
  trainerClass: string;
  trainerFlags: string[];
  classFlags: string[];
  typeAssignment: string;
  gfxSuffix: string;
  musicPlayer?: string;
  sourceFile: string;
}

export interface PokedexVariantDefinition {
  id: number;
  key: string;
  label: string;
  nameZh: string;
  regionKey: string;
  regionNameZh: string;
  genLimit: number;
  speciesIds: string[];
}

export interface AdventureNode {
  id: string;
  depth: number;
  lane: number;
  gridY?: number; // Authentic 3-track lane coordinate (0 | 1 | 2) for clean non-crossing paths
  roomType: RoomType;
  subType?: string;
  routeTypeHint?: string; // Authentic Emerald Rogue route ecological type icon hint
  rngSeed?: number; // Authentic GBA gRogueAdvPath.rooms[nodeId].rngSeed (rogue_adventurepaths.c:211)
  nextIds: string[];
  visited: boolean;
}

export interface RunConfig {
  difficulty: DifficultyPreset;
  gameMode: GameMode;
  battleFormat: BattleFormat;
  pokedexVariant: string;
  seed: string;
}

export type TownDistrictId =
  | 'town_square'
  | 'prof_lab'
  | 'safari_zone'
  | 'marts'
  | 'daycare'
  | 'berry_field'
  | 'challenge_frontier'
  | 'market';

export type TownStyleId = 'wooden' | 'red_brick' | 'flowers' | 'gym_fort' | 'champion_hall';

export type UiThemeId =
  | TownStyleId
  | 'rayquaza_jade'
  | 'kyogre_abyss'
  | 'rainbow_prism'
  | 'cynthia_gold'
  | 'red_silver'
  | 'n_cube'
  | 'marnie_punk'
  | 'christmas_eve';

export type UiThemeUnlockType = 'town' | 'achievement';
export type UiThemeGroup = 'legendary' | 'character';

export interface UiThemeDefinition {
  id: UiThemeId;
  nameZh: string;
  taglineZh: string;
  group: UiThemeGroup;
  iconKind: 'pokemon' | 'trainer';
  iconId: string;
  unlockType: UiThemeUnlockType;
  townStyleId?: TownStyleId;
  sourceAchievementId?: string;
  sourceAchievementIds?: string[];
  unlockConditionZh: string;
  priceMoney?: number;
  preview: {
    primary: string;
    secondary: string;
    surfaceLight: string;
    surfaceDark: string;
    patternKind:
      | 'pokenav'
      | 'omega'
      | 'gracidea'
      | 'metagross'
      | 'lunala'
      | 'rayquaza'
      | 'alpha'
      | 'tera'
      | 'cynthia'
      | 'redcap'
      | 'ncube'
      | 'marnie'
      | 'snowflake';
  };
}

export type TrainerLookUnlockSource = 'card' | 'defeat' | 'dex' | 'gold' | 'achievement';

export interface TrainerLookDefinition {
  id: string;
  nameZh: string;
  regionZh: string;
  trainerSprite: string;
  rarity: 'common' | 'rare' | 'epic' | 'legendary';
  source: TrainerLookUnlockSource;
  /** Optional linked Character Card ID (unlocked automatically with that card). */
  sourceCardId?: string;
  /** Canonical local trainer sprite keys that unlock this look when defeated in a run. */
  defeatSpriteKeys?: string[];
  /** Species IDs required in safariSpeciesIds (any lineage match) to unlock via Pokédex bond. */
  dexRequiredSpeciesIds?: string[];
  /** Human-readable Pokédex species hint. */
  dexHintZh?: string;
  /** Gold cost for 'gold' looks. */
  priceMoney?: number;
  /** Achievement ID(s) that unlock this look (any match satisfies). */
  sourceAchievementIds?: string[];
  /** Whether to obscure title/condition as ??? before unlock. */
  secret?: boolean;
  unlockConditionZh: string;
}

export type TownDistrictStatus = 'LOCKED' | 'BUILDABLE' | 'BUILT';

export type BattleGimmickId = 'mega' | 'zmove' | 'dynamax' | 'tera';

export type HubUpgradeId =
  | 'hub_marts_stock'
  | 'town_marts_pokeballs'
  | 'town_marts_pokeballs_plus'
  | 'town_marts_tms'
  | 'town_marts_tms_plus'
  | 'town_marts_enhancers'
  | 'town_marts_held'
  | 'hub_daycare_phone'
  | 'town_daycare_exp'
  | 'town_daycare_exp_plus'
  | 'town_daycare_exp_max'
  | 'hub_daycare_breeder'
  | 'hub_move_relearner'
  | 'town_square_school'
  | 'town_square_campaigns'
  | 'town_berry_flask'
  | 'town_berry_flask_plus'
  | 'town_berry_flask_max'
  | 'town_berry_harvest'
  | 'town_berry_harvest_plus'
  | 'hub_challenge_frontier'
  | 'hub_challenge_frontier_plus'
  | 'frontier_gimmick_mega'
  | 'frontier_gimmick_zmove'
  | 'frontier_gimmick_dynamax'
  | 'frontier_gimmick_tera'
  | 'hub_market_bank'
  | 'town_market_bakery'
  | 'town_market_treats'
  | 'hub_safari_expand'
  | 'hub_safari_radar'
  | 'hub_safari_legends'
  | 'town_lab_dex_rules'
  | 'town_lab_starter_iv'
  | 'town_lab_shiny_research'
  | 'town_lab_unique_mon'
  | 'town_lab_unique_epic'
  | 'town_lab_unique_exotic';

export type SafariZoneArea = 'grass' | 'legends_cave';

export type SafariBallKind = 'safari' | 'great' | 'ultra' | 'master';

export type SafariShopItemKind = SafariBallKind | 'razz';

export type TownPreRunSupplyId =
  | 'quick_balls'
  | 'super_potions'
  | 'coin_case'
  | 'random_held'
  | 'training_brace_kit'
  | 'lucky_charm_pack';

export type BakeryTreatId = 'cupcake' | 'pie' | 'weaken_tea';

export type PokeblockKind = 'high_iv' | 'shiny';

export interface BreederEggState {
  speciesId: string;
  nameZh: string;
  gymsRemaining: number;
  isRare: boolean;
  orderedAt: string;
}

export type UniqueMonRarity = 'COMMON' | 'RARE' | 'EPIC' | 'EXOTIC';

export interface UniqueMonMeta {
  uniqueId: string;
  rarity: UniqueMonRarity;
  exoticTemplateId?: string;
  titleZh?: string;
  exoticAbility?: string;
  exoticMoveIds: string[];
}

export interface DynamicUniqueOffer {
  id: string;
  speciesId: string;
  dexNum: number;
  name: string;
  rarity: UniqueMonRarity;
  exoticTemplateId?: string;
  titleZh?: string;
  exoticAbility?: string;
  exoticMoveIds: string[];
  nature: string;
  isShiny?: boolean;
  runsRemaining: number;
  lockCost: number;
  locked: boolean;
  paid?: boolean;
}

export interface UniqueLabSignalDefinition {
  id: string;
  speciesId: string;
  nameZh: string;
  /** Pure 2-4 char Exotic trait/theme tag without species name (stays valid after evolution). */
  traitZh: string;
  taglineZh: string;
  ability: string;
  abilityZh: string;
  signatureMoveId: string;
  signatureMoveZh: string;
  extraMoveIds?: string[];
  nature: string;
}

export interface SafariWildPoolEntry {
  uid: string;
  speciesId: string;
  dexNum: number;
  name: string;
  nature: string;
  ability: string;
  ivs: StatBlock;
  shiny: boolean;
  isLegendary: boolean;
  isUniqueVariant?: boolean;
  uniqueMeta?: UniqueMonMeta;
  customMoveIds?: string[];
  priority: number;
  caughtAt: string;
}

export interface SafariBagState {
  safari: number;
  great: number;
  ultra: number;
  master: number;
  razz: number;
}

export interface SafariOverworldAreaState {
  roamingUids: string[];
  alertByUid?: Record<string, number>;
  fledUids?: string[];
  berryCalmedUids?: string[];
}

export interface SafariOverworldSession {
  area: SafariZoneArea;
  roamingUids: string[];
  alertByUid?: Record<string, number>;
  fledUids?: string[];
  berryCalmedUids?: string[];
  roamingByArea?: Partial<Record<SafariZoneArea, SafariOverworldAreaState>>;
}

export interface TownDistrictDefinition {
  id: TownDistrictId;
  nameZh: string;
  descZh: string;
  defaultUnlocked?: boolean;
  requiresDistrictId?: TownDistrictId;
  requiresHallOfFame?: boolean;
  unlockConditionZh?: string;
  costSupplies: number;
  costMoney: number;
}

export interface HubUpgradeDefinition {
  id: HubUpgradeId;
  districtId: TownDistrictId;
  branchId: string;
  branchZh: string;
  tier?: number;
  areaZh: string;
  nameZh: string;
  descZh: string;
  costSupplies: number;
  costMoney: number;
  requiresUpgradeId?: HubUpgradeId;
}

export interface HubBagState {
  balls: Partial<Record<PokeballId, number>>;
  heals: Partial<Record<BagHealItemId, number>>;
  heldItems: Record<string, number>;
  tms: string[];
  evoItems: Record<string, number>;
  coinCases: { small: number; large: number };
}

export interface SafariMonRecord {
  uid: string;
  speciesId: string;
  dexNum: number;
  name: string;
  nature: string;
  ability: string;
  item?: string;
  ivs: StatBlock;
  shiny: boolean;
  pokeball: PokeballId;
  isLegendary: boolean;
  isUniqueVariant?: boolean;
  uniqueMeta?: UniqueMonMeta;
  customMoveIds?: string[];
  movePpUps?: Record<string, number>;
  /** Persistent out-of-run Hub level (default STARTER_MON_LEVEL=10, max 100); drives Hub evolution & free level-up move recall. */
  hubLevel?: number;
  teraType?: string;
  gigantamax?: boolean;
  caughtAt: string;
}

export interface PendingStarterOffer {
  pokedexVariant: string;
  triangleTypes: [string, string, string];
  starters: Array<{
    speciesId: string;
    dexNum: number;
    name: string;
    zhName: string;
    types: string[];
    bst: number;
    ability: string;
    shiny: boolean;
    triangleType: string;
  }>;
  rolledAt: string;
}

export interface PlayerProfile {
  id: string;
  nickname: string;
  /** @deprecated Legacy free-text title; new titles come exclusively from achievements (`equippedTitleId`). */
  customTitle?: string;
  equippedTitleId?: string | null;
  unlockedTitleIds?: string[];
  equippedFrameId?: string;
  unlockedFrameIds?: string[];
  equippedBadgeIds?: string[];
  unlockedBadgeIds?: string[];
  /** Decoupled trainer appearance override; null/undefined follows equippedCardId. */
  equippedLookId?: string | null;
  unlockedLookIds?: string[];
  /** Canonical trainerSprite keys defeated in runs (drives defeat-drop Trainer Look unlocks). */
  defeatedTrainerSprites?: string[];
  /** Optional Pokémon posed beside the trainer on the Double-Sided Trainer Card front. */
  cardPartnerUid?: string | null;
  cardPartnerSpeciesId?: string | null;
  cardPartnerShiny?: boolean;
  /** Active curated full UI theme (falls back to townStyle when absent). */
  equippedThemeId?: UiThemeId;
  unlockedThemeIds?: UiThemeId[];
  cardSuppliesRefunded?: boolean;
  totalBattlesWon?: number;
  maxBadgesReached?: number;
  totalShinyCaught?: number;
  defeatedSelfMirror?: boolean;
  clearedDifficulties?: Array<'EASY' | 'AVERAGE' | 'BRUTAL'>;
  clearedCampaignIds?: string[];
  clearedFormats?: Array<'SINGLES' | 'DOUBLES'>;
  clearedGenerations?: GenerationId[];
  victoryLapMilestoneClaimed?: Partial<Record<'EASY' | 'AVERAGE' | 'BRUTAL', number[]>>;
  victoryLapBestStreakByDifficulty?: Partial<Record<'EASY' | 'AVERAGE' | 'BRUTAL', number>>;
  isGuest: boolean;
  money: number;
  buildingSupplies: number;
  hubBerries?: number;
  pendingBerryHarvest?: number;
  pendingBerryRounds?: number;
  pokeblocks?: { highIv: number; shiny: number };
  safariBalls?: number;
  safariBag?: SafariBagState;
  safariWildPool?: SafariWildPoolEntry[];
  safariOverworld?: SafariOverworldSession;
  pendingPreRunSupplies?: TownPreRunSupplyId[];
  hubBag?: HubBagState;
  unlockedShopItems?: string[];
  unlockedKeyItems?: string[];
  unlockedFlags?: string[];
  unlockedGmaxSpeciesIds?: string[];
  ballGuyAvailable?: boolean;
  hubUpgrades?: HubUpgradeId[];
  townDistricts?: TownDistrictId[];
  townStyle?: TownStyleId;
  unlockedTownStyles?: TownStyleId[];
  preRunSupplySlotExpanded?: boolean;
  daycareGrowthCharges?: number;
  /** PC partner UIDs currently slotted in Daycare EXP Share (1..3 slots via town_daycare_exp tiers). */
  daycareSlotUids?: string[];
  pendingBreederEgg?: BreederEggState | null;
  activeUniqueSignalIds?: string[];
  uniqueLabOffers?: DynamicUniqueOffer[];
  uniqueLabRefreshCount?: number;
  collectedExoticIds?: string[];
  collectedShinyExoticIds?: string[];
  /** Seasonal Christmas event state (isolated from Prof Lab slots & permanent Pokédex denominators). */
  christmasEvent?: {
    offer?: DynamicUniqueOffer | null;
    tracking?: boolean;
    refreshCount?: number;
    themeClaimed?: boolean;
    milestoneEligible?: boolean;
    milestoneClaimed?: boolean;
    caughtTemplateIds?: string[];
    caughtShinyTemplateIds?: string[];
  };
  /** Cross-run player habit summary for high-tier BOSS/Rival/Champion/TeamBoss AI (C3). */
  aiPlayerModel?: import('./ai.js').AiPlayerModelSnapshot;
  pendingStarterOffer?: PendingStarterOffer | null;
  hasClaimedInitialStarter?: boolean;
  completedQuests: string[];
  claimedQuests: string[];
  safariSpeciesIds: string[];
  safariMons?: SafariMonRecord[];
  shinySafariSpeciesIds?: string[];
  masteredSpeciesIds?: string[];
  preferredStarterSpeciesId?: string;
  preferredStarterUid?: string;
  preferredDaycarePartnerId?: string;
  preferredDaycarePartnerUid?: string;
  hallOfFameCount: number;
  unlockedCardIds: string[];
  equippedCardId: string;
  /** Optional Emerald Rogue Revised / Patch Mode toggle (default false = authentic mainline rules). */
  patchMode?: boolean;
  bestPartySpeciesIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface ApiHealthResponse {
  status: 'ok';
  actionProtocol?: number;
  version: string;
  timestamp: string;
  stats: {
    quests: number;
    trainers: number;
    pokedexVariants: number;
  };
}
