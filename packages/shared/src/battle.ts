import type { AiPlayerModelSnapshot, AiRemoteConfig, BattleRole, RevealedMonIntelSnapshot } from './ai.js';
import type { DifficultyPreset } from './constants.js';
import type { BattleGimmickId, UniqueMonMeta, UniqueMonRarity } from './types.js';

export type BattleKind = 'WILD' | 'TRAINER' | 'BOSS';

export type BattleOutcome = 'ONGOING' | 'WIN' | 'LOSE' | 'CAUGHT' | 'FLED';

export type PokeballId =
  | 'poke-ball'
  | 'great-ball'
  | 'ultra-ball'
  | 'master-ball'
  | 'net-ball'
  | 'dive-ball'
  | 'nest-ball'
  | 'repeat-ball'
  | 'luxury-ball'
  | 'heal-ball'
  | 'quick-ball'
  | 'dusk-ball'
  | 'timer-ball'
  | 'beast-ball';

export type BagHealItemId =
  | 'potion'
  | 'super-potion'
  | 'hyper-potion'
  | 'max-potion'
  | 'full-restore'
  | 'full-heal'
  | 'revive'
  | 'max-revive'
  | 'ether'
  | 'max-ether'
  | 'max-elixir'
  | 'pp-up'
  | 'rare-candy'
  | 'ability-capsule'
  | 'ability-patch'
  | 'x-attack'
  | 'x-defense'
  | 'x-sp-atk'
  | 'x-speed'
  | 'dire-hit'
  | 'gimmick-charge';

export interface RogueMoveSlot {
  id: string;
  name: string;
  type: string;
  category: 'Physical' | 'Special' | 'Status';
  target?: string;
  basePower: number;
  accuracy: number | true;
  pp: number;
  maxPp: number;
}

export interface StatBlock {
  hp: number;
  atk: number;
  def: number;
  spa: number;
  spd: number;
  spe: number;
}

export interface RogueMonInstance {
  uid: string;
  speciesId: string;
  dexNum: number;
  name: string;
  types: string[];
  level: number;
  exp: number;
  nextLevelExp: number;
  maxHp: number;
  currentHp: number;
  status: string; // '', 'par', 'brn', 'psn', 'tox', 'slp', 'frz'
  ability: string;
  abilitySlot?: '0' | '1' | 'H';
  bst?: number; // Effective combat BST (max of base form & reachable battle-only/Mega forms)
  nature: string;
  item: string;
  shiny: boolean;
  ivs: StatBlock;
  evs: StatBlock;
  moves: RogueMoveSlot[];
  pokeball: PokeballId;
  teraType?: string; // Authentic Gen 9 Tera type (defaults to primary species type)
  gigantamax?: boolean; // Enables Gigantamax form when Dynamaxing (granted via Max Soup or boss)
  pendingEvoSpeciesId?: string;
  pendingEvoSpeciesIds?: string[];
  pendingLearnMoves?: string[];
  /** When true, hides global ready-to-evolve red-dot badges (e.g. Eviolite builds) while keeping manual evolve available */
  suppressEvoPrompt?: boolean;
  /** Persistent exotic identity (preserved across evolution, Safari, PC Box, move recall, and Hall of Fame) */
  uniqueMeta?: UniqueMonMeta;
}

export interface BattleTransformedMoveMeta extends Pick<BattleMoveChoice,
  'priority' | 'isStab' | 'effectiveness' | 'effectivenessByTarget'> {
  id: string;
  name: string;
  type: string;
  category: 'Physical' | 'Special' | 'Status';
  target?: string;
  basePower: number;
  accuracy: number | true;
  shortDesc?: string;
}

export type GimmickChargeMap = Partial<Record<BattleGimmickId, boolean>>;

export interface BattleGimmickState {
  enabledInBattle: BattleGimmickId[];
  canMega: boolean;
  isUltraBurst?: boolean;
  canZMove: boolean;
  zMoveNames?: Array<string | null>;
  zMovesMeta?: Array<BattleTransformedMoveMeta | null>;
  canDynamax: boolean;
  isDynamaxed: boolean;
  dynamaxTurnsLeft?: number;
  maxMoveNames?: Array<string | null>;
  maxMovesMeta?: Array<BattleTransformedMoveMeta | null>;
  canTera: boolean;
  activeTeraType?: string;
  playerTeraMonUid?: string;
  dynamaxTeraNotice?: string;
  /** Per-gimmick independent charge (true = glowing/ready, false = grayed/depleted) */
  charges?: GimmickChargeMap;
}

export interface BattleConfig {
  kind: BattleKind;
  enemyName: string;
  levelCap: number;
  softLevelCap?: number;
  stage?: number;
  difficulty?: DifficultyPreset;
  speciesCatchCounts?: Record<string, number>;
  caughtSpeciesIds?: string[]; // Player Pokédex / Safari caught species for authentic Repeat Ball
  overLevel?: boolean;
  evGain?: boolean;
  doubles?: boolean;
  expAll?: boolean;
  releaseFainted?: boolean;
  maxPartySize?: number;
  trainerSprite?: string;
  specialtyType?: string;
  initialWeather?: string; // Showdown weather id: 'sunnyday' | 'raindance' | 'sandstorm' | 'hail'
  initialTerrain?: string; // Showdown terrain id: 'grassyterrain' | 'electricterrain' | 'psychicterrain' | 'mistyterrain'
  activeCharms?: string[];
  activeCurses?: string[];
  enabledGimmicks?: BattleGimmickId[];
  enemyEnabledGimmicks?: BattleGimmickId[]; // Independent enemy gimmick allowlist (e.g. Victory Lap 5+ milestone)
  enemyGimmicksEnabled?: boolean; // Plan A: only true when player opts into high-bounty enemy gimmicks toggle
  gimmickCharges?: GimmickChargeMap; // Adventure-scoped independent 1-charge per enabled gimmick (true = ready, false = spent)
  isKeyBattle?: boolean; // Rival / Boss / Hideout / Legend (GBA Dynamax activation scope)
  battleRole?: BattleRole;
  isTeamAdmin?: boolean;
  aiConfig?: AiRemoteConfig;
  aiProfileId?: string;
  initialPlayerIntel?: Record<string, RevealedMonIntelSnapshot>;
  playerHabitPrior?: AiPlayerModelSnapshot;
  wildCaptureBonusMult?: number; // Marts Catch Master + Character Card wild capture boost
  firstKoPartyHealRatio?: number; // Battle-local character bonus for gatekeeper and hideout finale fights
  cardExpMult?: number; // Character Card EXP multiplier (e.g. Wally 1.15x)
  trainerBountyMult?: number; // Character Card trainer/boss bounty multiplier (e.g. Nemona 1.20x)
  battleSeed?: string; // Deterministic seed for Dynamax vs Tera coin-flip when both held
  /** Emerald Rogue Revised / Patch Mode: per-battle isolated revised stats, types, abilities, and moves. */
  patchMode?: boolean;
  formatId?: string;
}

export interface PostBattleItemNotice {
  monUid: string;
  monName: string;
  itemId: string;
  itemNameZh: string;
  action: 'restored' | 'berry_requipped' | 'berry_depleted' | 'stolen_kept' | 'stolen_reverted';
  remainingInBag?: number;
}

export interface BattleTimedEffect {
  id: string;
  label: string;
  remainingTurns?: number;
  layers?: number;
}

export interface BattleActiveMonView {
  uid: string;
  speciesId: string;
  dexNum: number;
  name: string;
  types: string[];
  level: number;
  exp: number;
  nextLevelExp: number;
  prevLevelExp: number;
  hp: number;
  maxHp: number;
  status: string;
  item?: string;
  itemId?: string;
  ability?: string;
  shiny: boolean;
  fainted: boolean;
  boosts: Record<string, number>;
  volatiles?: BattleTimedEffect[];
  terastallizedType?: string;
  isDynamaxed?: boolean;
  isMega?: boolean;
  isPrimal?: boolean;
  isUltraBurst?: boolean;
  uniqueRarity?: UniqueMonRarity;
  isRevised?: boolean;
  hasMissingPp?: boolean;
}

export interface BattleMoveChoice {
  slotIndex: number; // 1-based for Showdown
  id: string;
  name: string;
  type: string;
  category: 'Physical' | 'Special' | 'Status';
  target?: string;
  basePower: number;
  accuracy: number | true;
  shortDesc: string;
  isRevised?: boolean;
  pp: number;
  maxPp: number;
  disabled: boolean;
  priority?: number;
  isStab?: boolean;
  effectiveness?: number; // 0, 0.25, 0.5, 1, 2, 4 against primary enemy
  effectivenessByTarget?: Record<number, number>; // 1-based foe slot -> effectiveness (for doubles targeting)
}

export interface BattlePartyMemberView {
  slotIndex: number; // 1-based for Showdown
  uid: string;
  speciesId: string;
  dexNum: number;
  name: string;
  level: number;
  hp: number;
  maxHp: number;
  status: string;
  fainted: boolean;
  active: boolean;
  shiny: boolean;
  item?: string;
  hasMissingPp?: boolean;
}

export interface BattleLogEntry {
  id: number;
  turn: number;
  text: string;
  kind: 'info' | 'attack' | 'damage' | 'status' | 'capture' | 'exp' | 'system';
}

export type BattleVisibleForm = Partial<Pick<BattleActiveMonView,
  'speciesId' | 'dexNum' | 'name' | 'types' | 'shiny' | 'terastallizedType' |
  'isDynamaxed' | 'isMega' | 'isPrimal' | 'isUltraBurst'>>;

/** Transient playback only. A slot can belong to several combatants during one turn. */
export type BattleTurnCue = {
  beforeMove: number;
  side: 'player' | 'enemy';
  slot: number;
} & (
  | { kind: 'entry'; mon: BattleActiveMonView }
  | { kind: 'form'; uid: string; appearance: BattleVisibleForm }
  | { kind: 'hp'; uid: string; hp: number; maxHp?: number }
);

export interface BattleTurnMoveHit {
  uid?: string;
  side: 'player' | 'enemy';
  slot: number;
  hpAfter?: number;
  maxHp?: number;
  crit?: boolean;
  superEffective?: boolean;
  resisted?: boolean;
  immune?: boolean;
  hitCount?: number;
  fainted?: boolean;
}

export interface BattleTurnMoveEvent {
  attackerSide: 'player' | 'enemy';
  attackerSlot: number;
  targetSide?: 'player' | 'enemy';
  targetSlot?: number;
  moveId: string;
  moveNameZh?: string;
  type: string;
  category: 'Physical' | 'Special' | 'Status';
  basePower: number;
  target?: string;
  isZOrMax?: boolean;
  hits?: BattleTurnMoveHit[];
  /** Non-damage recipients, including the missed slots of a mixed spread move. */
  targetResults?: Array<{ side: 'player' | 'enemy'; slot: number; result: 'miss' | 'blocked' | 'support' }>;
  missed?: boolean;
  failed?: boolean;
  preparing?: boolean;
}

export interface BattleSnapshot {
  turn: number;
  kind: BattleKind;
  doubles: boolean;
  enemyName: string;
  outcome: BattleOutcome;
  forceSwitch: boolean;
  reviving?: boolean;
  trapped?: boolean;
  speciesClauseBlocked?: boolean;
  lastBallRejected?: boolean;
  lastHealRejected?: boolean;
  pendingSwitchUids?: string[];
  pendingDoublesChoices?: Array<{ slot: number; label: string }>;
  lastTurnMoves?: BattleTurnMoveEvent[];
  turnCues?: BattleTurnCue[];
  /** Presentation only. The actual active HP after an item, before the free turn. */
  itemRecovery?: { uid: string; slot: number; hp: number; maxHp: number; status: string };
  canCatch: boolean;
  canRun: boolean;
  weather: string;
  weatherTurns?: number;
  terrain: string;
  terrainTurns?: number;
  pseudoWeathers?: BattleTimedEffect[];
  playerSideEffects?: BattleTimedEffect[];
  enemySideEffects?: BattleTimedEffect[];
  playerHazards?: string[];
  enemyHazards?: string[];
  activeControlSlot: number; // 0 for singles / first active in doubles, 1 for second active in doubles
  playerActive: BattleActiveMonView | null;
  enemyActive: BattleActiveMonView | null;
  playerActives: BattleActiveMonView[];
  enemyActives: BattleActiveMonView[];
  playerParty: BattlePartyMemberView[];
  enemyPartyRemaining: number;
  enemyPartyTotal: number;
  availableMoves: BattleMoveChoice[];
  gimmickState?: BattleGimmickState;
  gimmickCharges?: GimmickChargeMap;
  logs: BattleLogEntry[];
  caughtMon: RogueMonInstance | null;
  expGainedTotal: number;
  moneyReward: number;
  faintedInBattle?: number;
  faintedPlayerUids?: string[];
  itemNotices?: PostBattleItemNotice[];
}

export type BattlePlayerAction =
  | { type: 'move'; moveSlot: number; targetSlot?: number; gimmick?: BattleGimmickId }
  | { type: 'switch'; partySlot: number }
  | { type: 'ball'; ballId: PokeballId }
  | { type: 'heal'; itemId: BagHealItemId; partySlot?: number; moveSlot?: number }
  | { type: 'undo' }
  | { type: 'run' };

export interface BattleReportRequest {
  profileId: string;
  kind: BattleKind;
  enemyName: string;
  outcome: Exclude<BattleOutcome, 'ONGOING'>;
  moneyReward: number;
  caughtSpeciesId?: string;
}
