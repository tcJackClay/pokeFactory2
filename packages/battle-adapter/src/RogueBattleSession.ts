import { Dex } from '@pkmn/dex';
import { Battle, type Pokemon as SimPokemon } from '@pkmn/sim';
import {
  BOOST_STAT_ZH,
  getAbilityZh,
  getItemZh,
  getMoveDescZh,
  getMoveZh,
  getSpeciesZh,
  getTerrainZh,
  getTypeZh,
  getWeatherZh,
} from '@rogue/assets/client';
import type {
  AiBattleReport,
  AiBattleTelemetry,
  BagHealItemId,
  BattleActiveMonView,
  BattleVisibleForm,
  BattleConfig,
  BattleGimmickId,
  BattleGimmickState,
  BattleLogEntry,
  BattleMoveChoice,
  BattleOutcome,
  BattlePartyMemberView,
  BattlePlayerAction,
  BattleSnapshot,
  BattleTimedEffect,
  BattleTransformedMoveMeta,
  BattleTurnMoveEvent,
  GimmickChargeMap,
  PokeballId,
  PostBattleItemNotice,
  RogueMonInstance,
  RunBag,
} from '@rogue/shared';
import {
  chooseEnemyAction,
  computeEffectiveTypeMultiplier,
  getEffectiveMovePriority,
  getMaxMoveBasePower,
  getZMoveBasePower,
  isMoveAbilityDelayed,
} from './ai.js';
import { getEffectiveSpeciesBaseStats, getPatchModeMove, hasSpeciesProfileRevision } from './balancePatch.js';
import { isMegaSpecies, isPrimalSpecies } from './dexLookup.js';
import { resolveEffectiveAiTier, type ResolvedAiTier } from './ai/config.js';
import {
  SyncSearchDecider,
  type EnemyDecider,
  type EnemyDecisionRequest,
} from './ai/decider.js';
import { BattleHabitObserver } from './ai/opponentModel.js';
import { RevealedIntelTracker } from './ai/revealedIntel.js';
import { buildScrubbedHypotheses } from './ai/scrub.js';
import { pickBestForceSwitch } from './ai/turnSearch.js';
import { attachRogueBattleHooks, cloneBattleWithHooks, serializeFrostbiteSet, serializeTeraMap } from './battleHooks.js';
import { calculateCaptureAttempt } from './capture.js';
import { applyExpGain, calculateDefeatExp } from './experience.js';
import { applyPostTrainerNatureEvGain, calcMaxHp, expForLevel, getBaseEggSpeciesId, toShowdownSet } from './monFactory.js';

const PSEUDO_WEATHER_ZH: Record<string, string> = {
  trickroom: '戏法空间',
  gravity: '重力',
  magicroom: '魔法空间',
  wonderroom: '奇妙空间',
  mudsport: '玩泥巴',
  watersport: '玩水',
  fairylock: '妖精之锁',
  iondeluge: '等离子浴',
};

const LOG_STAT_ZH: Record<string, string> = {
  atk: '攻击',
  def: '防御',
  spa: '特攻',
  spd: '特防',
  spe: '速度',
  accuracy: '命中率',
  evasion: '闪避率',
};

const VOLATILE_ZH: Record<string, string> = {
  confusion: '混乱',
  taunt: '挑衅',
  encore: '再来一次',
  disable: '定身法',
  torment: '无理取闹',
  perishsong: '灭亡之歌',
  leechseed: '寄生种子',
  substitute: '替身',
  yawn: '哈欠',
  curse: '诅咒',
  healblock: '回复封锁',
  embargo: '查封',
  magnetrise: '电磁飘浮',
  focusenergy: '聚气',
  aquaring: '水流环',
  ingrain: '扎根',
};

function extractTimedMap(
  source: Record<string, unknown> | undefined,
  labelFn: (id: string) => string | null
): BattleTimedEffect[] {
  if (!source) return [];
  const out: BattleTimedEffect[] = [];
  for (const [id, raw] of Object.entries(source)) {
    const label = labelFn(id);
    if (!label) continue;
    const state = raw as { duration?: number; layers?: number; time?: number } | undefined;
    const rem =
      typeof state?.duration === 'number' && state.duration > 0
        ? state.duration
        : typeof state?.time === 'number' && state.time > 0
          ? state.time
          : undefined;
    const layers = typeof state?.layers === 'number' && state.layers > 0 ? state.layers : undefined;
    out.push({ id, label, remainingTurns: rem, layers });
  }
  return out;
}

const HEAL_ITEMS: Record<
  BagHealItemId,
  {
    nameZh: string;
    amount: number;
    cureStatus?: boolean;
    revive?: boolean;
    fullRevive?: boolean;
    restorePp?: 'single10' | 'singleFull' | 'allFull';
    statBoost?: 'atk' | 'def' | 'spa' | 'spe';
    critBoost?: boolean;
    gimmickRechargeAll?: boolean;
    fieldOnly?: boolean;
  }
> = {
  potion: { nameZh: '伤药', amount: 20 },
  'super-potion': { nameZh: '好伤药', amount: 50 },
  'hyper-potion': { nameZh: '厉害伤药', amount: 120 },
  'max-potion': { nameZh: '全满药', amount: 9999 },
  'full-restore': { nameZh: '全复药', amount: 9999, cureStatus: true },
  'full-heal': { nameZh: '万灵药', amount: 0, cureStatus: true },
  revive: { nameZh: '活力碎片', amount: 0, revive: true },
  'max-revive': { nameZh: '活力块', amount: 0, revive: true, fullRevive: true },
  ether: { nameZh: 'PP 单项小补剂', amount: 0, restorePp: 'single10' },
  'max-ether': { nameZh: 'PP 单项全补剂', amount: 0, restorePp: 'singleFull' },
  'max-elixir': { nameZh: 'PP 多项全补剂', amount: 0, restorePp: 'allFull' },
  'pp-up': { nameZh: 'PP 提升剂', amount: 0, fieldOnly: true },
  'rare-candy': { nameZh: '神奇糖果', amount: 0, fieldOnly: true },
  'ability-capsule': { nameZh: '特性胶囊', amount: 0, fieldOnly: true },
  'ability-patch': { nameZh: '特性膏药', amount: 0, fieldOnly: true },
  'x-attack': { nameZh: '力量强化', amount: 0, statBoost: 'atk' },
  'x-defense': { nameZh: '防御强化', amount: 0, statBoost: 'def' },
  'x-sp-atk': { nameZh: '特攻强化', amount: 0, statBoost: 'spa' },
  'x-speed': { nameZh: '速度强化', amount: 0, statBoost: 'spe' },
  'dire-hit': { nameZh: '要害攻击', amount: 0, critBoost: true },
  'gimmick-charge': { nameZh: '星愿充能核', amount: 0, fieldOnly: true },
};

const HELD_ITEM_ZH: Record<string, string> = {
  leftovers: '吃剩的东西',
  lifeorb: '生命宝珠',
  focussash: '气势披带',
  choiceband: '讲究头带',
  choicespecs: '讲究眼镜',
  choicescarf: '讲究围巾',
  assaultvest: '突击背心',
  eviolite: '进化奇石',
  rockyhelmet: '凸凸头盔',
  expertbelt: '达人带',
  weaknesspolicy: '弱点保险',
  heavydutyboots: '厚底靴',
  safetygoggles: '防尘护目镜',
  shellbell: '贝壳之铃',
  widelens: '广角镜',
  quickclaw: '先制之爪',
  charcoal: '木炭',
  mysticwater: '神秘水滴',
  miracleseed: '奇迹种子',
  magnet: '磁铁',
  nevermeltice: '不融冰',
  blackbelt: '黑带',
  poisonbarb: '毒针',
  softsand: '柔软沙子',
  sharpbeak: '锐利鸟嘴',
  twistedspoon: '弯曲的汤匙',
  silverpowder: '银粉',
  hardstone: '硬石头',
  spelltag: '诅咒之符',
  dragonfang: '龙之牙',
  blackglasses: '黑色眼镜',
  metalcoat: '金属膜',
  silkscarf: '丝绸围巾',
  pixieplate: '妖精石板',
  sitrusberry: '文柚果',
  lumberry: '木子果',
  chestoberry: '零余果',
  leppaberry: '苹野果',
  cheriberry: '樱子果',
  pechaberry: '桃桃果',
  rawstberry: '莓莓果',
  aspearberry: '利木果',
  persimberry: '柿仔果',
  aguavberry: '乐芭果',
  figyberry: '勿花果',
  iapapaberry: '芭亚果',
  magoberry: '芒芒果',
  wikiberry: '异奇果',
  occaberry: '巧可果',
  passhoberry: '千香果',
  wacanberry: '独木果',
  rindoberry: '罗子果',
  yacheberry: '番荔果',
  chopleberry: '莲蒲果',
  kebiaberry: '通通果',
  shucaberry: '腰木果',
  cobaberry: '棱瓜果',
  payapaberry: '福禄果',
  tangaberry: '扁樱果',
  chartiberry: '草蚕果',
  kasibberry: '佛柑果',
  habanberry: '莓榴果',
  colburberry: '刺耳果',
  babiriberry: '霹霹果',
  roseliberry: '洛玫果',
  chilanberry: '灯浆果',
  liechiberry: '枝荔果',
  ganlonberry: '龙睛果',
  salacberry: '沙鳞果',
  petayaberry: '龙火果',
  apicotberry: '杏仔果',
  starfberry: '星桃果',
  blacksludge: '黑色污泥',
  airballoon: '气球',
  scopelens: '焦点镜',
  razorclaw: '锐利之爪',
  razorfang: '锐利之牙',
  kingsrock: '王者之证',
  leek: '大葱',
  thickclub: '粗骨头',
  lightball: '电气球',
  deepseatooth: '深海之牙',
  deepseascale: '深海鳞片',
  soulDew: '心之水滴',
  souldew: '心之水滴',
  loadeddice: '机变骰子',
  clearamulet: '清净坠饰',
  covertcloak: '密探斗篷',
  muscleband: '力量头带',
  wiseglasses: '博识眼镜',
  whiteherb: '白色香草',
  powerherb: '强力香草',
  mentalherb: '心灵香草',
  mirrorherb: '模仿香草',
  flameorb: '火焰宝珠',
  toxicorb: '剧毒宝珠',
  throatspray: '爽喉喷雾',
  boosterenergy: '驱劲能量',
  brightpowder: '光粉',
  focusband: '气势头带',
  lightclay: '光之黏土',
  terrainextender: '大地膜',
  damprock: '潮湿岩石',
  heatrock: '炽热岩石',
  smoothrock: '沙沙岩石',
  icyrock: '冰冷岩石',
  protectivepads: '部位护具',
  punchingglove: '拳击手套',
  redcard: '红牌',
  ejectbutton: '逃脱按键',
  ejectpack: '避难背包',
  shedshell: '美丽空壳',
  bigroot: '大根茎',
  metronome: '节拍器',
  normalgem: '一般宝石',
  blunderpolicy: '打空保险',
  roomservice: '客房服务',
  abilityshield: '特性护具',
  rustedsword: '腐朽的剑',
  rustedshield: '腐朽的盾',
  redorb: '朱红色宝珠',
  blueorb: '靛蓝色宝珠',
  griseousorb: '白金宝珠',
  adamantorb: '金刚宝珠',
  lustrousorb: '白玉宝珠',
  adrenalineorb: '胆怯球',
};

const SIDE_CONDITION_ZH: Record<string, string> = {
  stealthrock: '隐形岩',
  spikes: '撒菱',
  toxicspikes: '毒菱',
  stickyweb: '黏黏网',
  reflect: '反射壁',
  lightscreen: '光墙',
  auroraveil: '极光幕',
  tailwind: '顺风',
  safeguard: '神秘守护',
  mist: '白雾',
  luckychant: '幸运咒语',
  wideguard: '广域防守',
  quickguard: '快速防守',
  matblock: '掀榻榻米',
  craftyshield: '戏法防守',
  gmaxsteelsurge: '超极巨钢铁阵',
  gmaxwildfire: '超极巨地狱灭焰',
  gmaxvolcalith: '超极巨岩阵以待',
  gmaxvinelash: '超极巨灰飞鞭灭',
  gmaxcannonade: '超极巨水炮轰灭',
};

function translateItemName(raw?: string): string {
  if (!raw) return '';
  const dictZh = getItemZh(raw, '');
  if (dictZh) return dictZh;
  const key = raw.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (HELD_ITEM_ZH[key]) return HELD_ITEM_ZH[key];
  const dexItem = Dex.items.get(raw);
  if (dexItem.exists) {
    if (dexItem.megaStone) {
      const baseSpecies = Object.keys(dexItem.megaStone)[0];
      if (baseSpecies) {
        const spZh = getSpeciesZh(baseSpecies, baseSpecies);
        const xyzMatch = dexItem.name.match(/\s([XYZ])$/);
        return `${spZh}进化石${xyzMatch ? xyzMatch[1] : ''}`;
      }
    }
    if (dexItem.zMoveType) {
      return `${getTypeZh(dexItem.zMoveType)}Z`;
    }
  }
  return raw;
}

function translateSideCondition(raw?: string): string {
  if (!raw) return '';
  const clean = raw.replace(/^move:\s*/i, '').trim();
  const key = clean.toLowerCase().replace(/[^a-z0-9]/g, '');
  return SIDE_CONDITION_ZH[key] ?? getMoveZh(key, clean);
}

function translateFieldEffect(raw?: string): string {
  if (!raw) return '';
  const clean = raw.replace(/^move:\s*/i, '').trim();
  const key = clean.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (PSEUDO_WEATHER_ZH[key]) return PSEUDO_WEATHER_ZH[key];
  const terrainZh = getTerrainZh(key);
  if (terrainZh !== key) return terrainZh;
  return getMoveZh(key, clean);
}

function normalizeLogKey(raw?: string): string {
  return (raw ?? '').replace(/^(?:move|ability|item):\s*/i, '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

const STATUS_ZH: Record<string, string> = {
  par: '麻痹',
  brn: '灼伤',
  psn: '中毒',
  tox: '剧毒',
  slp: '睡眠',
  frz: '冰冻',
};

function moveNeedsTarget(target?: string): boolean {
  return (
    target === 'normal' ||
    target === 'any' ||
    target === 'adjacentFoe' ||
    target === 'adjacentAlly' ||
    target === 'adjacentAllyOrSelf'
  );
}

function createDeterministicRng(seedStr: string): () => number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let state = (h >>> 0) || 0x9e3779b9;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function deriveShowdownSeed(seedStr: string): [number, number, number, number] {
  const rng = createDeterministicRng(`sd:${seedStr}`);
  return [
    Math.floor(rng() * 65536),
    Math.floor(rng() * 65536),
    Math.floor(rng() * 65536),
    Math.floor(rng() * 65536),
  ];
}

export class RogueBattleSession {
  private battle: Battle;
  private config: BattleConfig;
  private doubles: boolean;
  private playerParty: RogueMonInstance[];
  private enemyParty: RogueMonInstance[];
  private originalOrderUids: string[] = [];
  private p1SimToMon = new Map<SimPokemon, RogueMonInstance>();
  private p1MonToSim = new Map<RogueMonInstance, SimPokemon>();
  private p2SimToMon = new Map<SimPokemon, RogueMonInstance>();
  private preBattleFaintedSims = new Set<SimPokemon>();
  private faintedPlayerSimsThisBattle = new Set<SimPokemon>();
  private outcome: BattleOutcome = 'ONGOING';
  private logs: BattleLogEntry[] = [];
  private logCounter = 1;
  private lastParsedLogIndex = 0;
  private currentLogTurn = 1;
  private activeWeatherLogId = '';
  private awardedEnemySims = new Set<SimPokemon>();
  private caughtMon: RogueMonInstance | null = null;
  private expGainedTotal = 0;
  private moneyReward = 0;
  private pendingDoublesChoices: string[] = [];
  private pendingDoublesLabels: Array<string | undefined> = [];
  private pendingDoublesDynamaxSlots = new Set<number>();
  private initialHeldItems = new Map<string, string>();
  private battleStartHeldItems = new Map<string, string>();
  private eatenBerryUids = new Set<string>();
  private enemyStolenItemUids = new Map<string, string>();
  private enabledBattleGimmicks: BattleGimmickId[] = [];
  private enemyEnabledBattleGimmicks: BattleGimmickId[] = [];
  private enemyAceSim: SimPokemon | null = null;
  private dynamaxTeraNotice?: string;
  private gimmickCharges: GimmickChargeMap | null = null;
  private ultraBurstBonusZSim: SimPokemon | null = null;
  private enemyUltraBurstBonusZSim: SimPokemon | null = null;
  private playerUsedGimmickSims = new Set<SimPokemon>();
  private enemyUsedGimmickSims = new Set<SimPokemon>();
  private teraMap = new Map<SimPokemon, { teraType: string; originalTypes: string[] }>();
  private playerTeraMonUid: string | null = null;
  private enemyUsedMega = false;
  private enemyUsedZMove = false;
  private enemyUsedTera = false;
  private playerDynamaxUsed = false;
  private enemyDynamaxUsed = false;
  private lastBallRejected = false;
  private lastHealRejected = false;
  private battleRng: () => number;
  private transformedShinyMap = new Map<SimPokemon, boolean>();
  private activeIllusionSpecies = new Map<SimPokemon, string>();
  private lastTurnMoves: BattleTurnMoveEvent[] = [];
  private turnCues: NonNullable<BattleSnapshot['turnCues']> = [];
  private itemRecovery?: BattleSnapshot['itemRecovery'];
  private enemyFailedMoves = new WeakMap<SimPokemon, Map<string, { sig: string; turn: number }>>();
  private resolvedAiTier: ResolvedAiTier;
  private enemyDecider: EnemyDecider = new SyncSearchDecider();
  private precomputedChoice: { turn: number; choice: string } | null = null;
  private aiDecisionMsSamples: number[] = [];
  private aiTimeoutCount = 0;
  private aiFallbackCount = 0;
  private playerUsedHealInBattle = false;
  private enemyLastVoluntarySwitchTurn = -99;
  private readonly legacySwitchHistory = {};
  private habitObserver = new BattleHabitObserver();
  private playerIntelTracker: RevealedIntelTracker;

  constructor(playerParty: RogueMonInstance[], enemyParty: RogueMonInstance[], config: BattleConfig) {
    this.originalOrderUids = playerParty.map((m) => m.uid);
    this.playerParty = structuredClone(playerParty);
    this.enemyParty = structuredClone(enemyParty);
    this.config = config;
    const effectiveSeed = config.battleSeed || `${config.enemyName}:${this.enemyParty[0]?.uid ?? ''}`;
    this.battleRng = config.battleSeed ? createDeterministicRng(`battle:${effectiveSeed}`) : Math.random;
    this.resolvedAiTier = resolveEffectiveAiTier({
      battleRole: config.battleRole,
      isTeamAdmin: config.isTeamAdmin,
      difficulty: config.difficulty,
      stage: config.stage,
      profileId: config.aiProfileId,
      config: config.aiConfig,
    });
    const seedRivalMemory =
      this.resolvedAiTier.role === 'RIVAL' && this.resolvedAiTier.config.rivalCrossBattleMemory
        ? config.initialPlayerIntel
        : undefined;
    this.playerIntelTracker = new RevealedIntelTracker('p1', seedRivalMemory);

    // Ensure living mons are placed at front so Showdown leads with healthy mons
    const alive = this.playerParty.filter((m) => m.currentHp > 0);
    const fainted = this.playerParty.filter((m) => m.currentHp <= 0);
    this.playerParty = [...alive, ...fainted];
    // Remember pre-battle held items (mirrors RememberPartyHeldItems in rogue_controller.c:6762)
    this.initialHeldItems = new Map(this.playerParty.map((m) => [m.uid, m.item || '']));

    // Authentic GBA Item Shuffle Curse (rogue_controller.c:7033): shuffle held items among living party mons on battle entry
    if (config.activeCurses?.includes('curse_item_shuffle') && alive.length >= 2) {
      const items = alive.map((m) => m.item || '');
      if (items.some(Boolean)) {
        for (let i = items.length - 1; i > 0; i--) {
          const j = Math.floor(this.battleRng() * (i + 1));
          [items[i], items[j]] = [items[j], items[i]];
        }
        alive.forEach((m, idx) => {
          m.item = items[idx];
        });
      }
    }
    this.battleStartHeldItems = new Map(this.playerParty.map((m) => [m.uid, m.item || '']));

    this.doubles = Boolean(config.doubles) && alive.length >= 2 && this.enemyParty.length >= 2;
    const formatId = config.formatId || (this.doubles ? 'gen9doublescustomgame' : 'gen9customgame');

    // Plan B: All 4 enabled battle gimmicks (Mega / Z-Move / Dynamax / Terastallization) coexist in the same battle!
    // Resolve enabled pools BEFORE constructing Battle so Primal Reversion (Red/Blue Orb) is gated by Mega Pedestal,
    // while keeping authentic free entry-triggered Primal Reversion whenever Mega is enabled.
    const resolveGimmickPool = (rawList: BattleGimmickId[]): BattleGimmickId[] => {
      const requested = Array.from(new Set(rawList));
      const active: BattleGimmickId[] = [];
      if (requested.includes('mega')) active.push('mega');
      if (requested.includes('zmove')) active.push('zmove');
      if (requested.includes('dynamax')) active.push('dynamax');
      if (requested.includes('tera')) active.push('tera');
      return active;
    };
    this.enabledBattleGimmicks = resolveGimmickPool(config.enabledGimmicks ?? []);
    this.enemyEnabledBattleGimmicks = this.isEnemyGimmickEligible()
      ? config.enemyEnabledGimmicks
        ? resolveGimmickPool(config.enemyEnabledGimmicks)
        : [...this.enabledBattleGimmicks]
      : [];
    if (this.enabledBattleGimmicks.length > 0 && config.gimmickCharges) {
      const initCharges: GimmickChargeMap = {};
      for (const g of this.enabledBattleGimmicks) {
        initCharges[g] = config.gimmickCharges[g] !== false;
      }
      this.gimmickCharges = initCharges;
    }

    const toBattleSet = (mon: RogueMonInstance, allowPrimal: boolean) => {
      const set = toShowdownSet(mon);
      if (!allowPrimal && set.item) {
        const key = set.item.toLowerCase().replace(/[^a-z0-9]/g, '');
        if (key === 'redorb' || key === 'blueorb') {
          set.item = '';
        }
      }
      return set;
    };

    this.battle = new Battle({
      formatid: formatId as never,
      ...(config.battleSeed ? { seed: deriveShowdownSeed(config.battleSeed) as never } : {}),
      p1: {
        name: 'Player',
        team: this.playerParty.map((m) => toBattleSet(m, this.enabledBattleGimmicks.includes('mega'))) as never,
      },
      p2: {
        name: config.enemyName,
        team: this.enemyParty.map((m) => toBattleSet(m, this.enemyEnabledBattleGimmicks.includes('mega'))) as never,
      },
    });

    // Bind permanent SimPokemon <-> RogueMonInstance identity maps BEFORE any Showdown switch mutates side.pokemon order!
    for (let i = 0; i < this.battle.p1.pokemon.length; i++) {
      const simMon = this.battle.p1.pokemon[i];
      const src = this.playerParty[i];
      if (simMon && src) {
        this.p1SimToMon.set(simMon, src);
        this.p1MonToSim.set(src, simMon);
      }
    }
    for (let i = 0; i < this.battle.p2.pokemon.length; i++) {
      const simMon = this.battle.p2.pokemon[i];
      const src = this.enemyParty[i];
      if (simMon && src) {
        this.p2SimToMon.set(simMon, src);
      }
    }
    // Enable Mega Rayquaza (Dragon Ascent without Mega Stone) in gen9customgame where +tag:past is absent,
    // strictly gated per side by that side's enabled Mega pool.
    const enableRayquazaMegaForSide = (mons: SimPokemon[], allowMega: boolean) => {
      if (!allowMega) return;
      for (const simMon of mons) {
        if (
          simMon &&
          !simMon.canMegaEvo &&
          simMon.baseSpecies.id === 'rayquaza' &&
          simMon.baseMoves.includes('dragonascent' as never) &&
          !simMon.getItem().zMove
        ) {
          simMon.canMegaEvo = 'Rayquaza-Mega';
        }
      }
    };
    enableRayquazaMegaForSide(this.battle.p1.pokemon, this.enabledBattleGimmicks.includes('mega'));
    enableRayquazaMegaForSide(this.battle.p2.pokemon, this.enemyEnabledBattleGimmicks.includes('mega'));
    this.enemyAceSim = this.battle.p2.pokemon[this.battle.p2.pokemon.length - 1] ?? null;

    // Inject persisted HP / status / fainted flags BEFORE Turn-0 Team Preview switch-in so Illusion, Schooling, Power Construct & Berries evaluate real state! (D14)
    this.injectInitialPartyState();

    // Authentic Emerald Rogue Route / Boss Opening Weather & Terrain (battle_main.c:3966-3982, rogue_trainers.c:295-319):
    // MUST be applied BEFORE Team Preview lead SwitchIn with an explicit source so:
    //   1. Initial field weather/terrain is permanent (duration = 0) until overwritten.
    //   2. Lead weather/terrain abilities (Drizzle, Drought, Sand Stream, Snow Warning, Primal Weather, Surges)
    //      properly OVERRIDE the initial field weather/terrain in speed order (slower wins).
    //   3. Entry consumers (Protosynthesis, Quark Drive, Seeds, Forecast, Flower Gift) activate on Turn 0.
    //   4. setTerrain/setWeather never throw "without a source" and silently fail!
    const envSource = this.battle.p2.pokemon[0] ?? this.battle.p1.pokemon[0];
    if (config.initialWeather && envSource) {
      try {
        const normalizedWeather = normalizeLogKey(config.initialWeather) === 'snow'
          ? 'snowscape'
          : config.initialWeather;
        this.battle.field.setWeather(normalizedWeather as never, envSource);
        const ws = (this.battle.field as unknown as { weatherState?: { duration?: number } }).weatherState;
        if (ws) ws.duration = 0;
        this.activeWeatherLogId = normalizeLogKey(normalizedWeather);
      } catch {
        // ignore unsupported weather id
      }
    }
    if (config.initialTerrain && envSource) {
      try {
        this.battle.field.setTerrain(config.initialTerrain as never, envSource);
        const ts = (this.battle.field as unknown as { terrainState?: { duration?: number } }).terrainState;
        if (ts) ts.duration = 0;
      } catch {
        // ignore unsupported terrain id
      }
    }

    // Snapshot log cursor AFTER initial field weather/terrain setup so Turn-0 SwitchIn abilities
    // (Drizzle, Drought, Surges, Primal Reversion, Protosynthesis, Imposter, Schooling, Intimidate, etc.)
    // are parsed cleanly AFTER the field announcement without duplicating initialWeather/initialTerrain!
    const postInitialEnvLogIdx = this.battle.log.length;

    // Skip Showdown Team Preview (enabled by default in gen8/9 customgame)
    if ((this.battle.p1.activeRequest as { teamPreview?: boolean } | undefined)?.teamPreview) {
      this.battle.makeChoices('default', 'default');
    }
    // Re-sync pokemonLeft & re-apply persisted HP/fainted flags in case Battle.start() reset pokemonLeft
    const preFaintedTotal = this.preBattleFaintedSims.size;
    if (preFaintedTotal > 0) {
      for (const fSim of this.preBattleFaintedSims) {
        fSim.hp = 0;
        fSim.fainted = true;
        fSim.status = 'fnt' as never;
      }
      this.battle.p1.pokemonLeft = this.battle.p1.pokemon.filter((p) => !p.fainted).length;
    }

    // Apply authentic GBA in-run Battle Charms & Curses (Torment, Crit)
    this.applyActiveCharmCurseVolatiles(false);

    // Install unified Showdown `runEvent` + `fieldEvent` interceptors (shared with sandbox/search clones)
    attachRogueBattleHooks(this.battle, {
      activeCharms: this.config.activeCharms,
      activeCurses: this.config.activeCurses,
      teraEnabled:
        this.enabledBattleGimmicks.includes('tera') || this.enemyEnabledBattleGimmicks.includes('tera'),
      teraMap: this.teraMap,
      patchMode: Boolean(this.config.patchMode),
      rng: () => this.battleRng(),
      onLog: (text, kind) => this.appendLog(text, kind),
    });

    // Refresh Showdown's initial move request after injecting persisted PP/HP/fainted state
    // so a Pokémon entering battle with 0 PP immediately receives Struggle instead of deadlocking!
    if (!this.battle.ended && this.battle.p1.activeRequest) {
      try {
        this.battle.makeRequest('move');
      } catch {
        // ignore if battle already ended or awaiting switch
      }
    }
    // Seed active Illusion disguises from Showdown's initial switch-in state
    for (const simMon of [...this.battle.p1.active, ...this.battle.p2.active]) {
      const ill = (simMon as unknown as { illusion?: SimPokemon | null } | undefined)?.illusion;
      if (simMon && ill) {
        this.activeIllusionSpecies.set(simMon, ill.species.id);
      }
    }

    const firstEnemySim = this.battle.p2.active[0];
    const firstEnemyIllusion =
      (firstEnemySim as unknown as { illusion?: SimPokemon | null } | undefined)?.illusion ?? null;
    const firstEnemySpeciesId = firstEnemyIllusion?.species.id ?? this.enemyParty[0]?.speciesId ?? '';
    const firstEnemyRawName = firstEnemyIllusion?.name ?? this.enemyParty[0]?.name ?? '宝可梦';
    const firstEnemyName = getSpeciesZh(firstEnemySpeciesId, firstEnemyRawName);
    const firstEnemyShiny = firstEnemyIllusion
      ? Boolean(this.p2SimToMon.get(firstEnemyIllusion)?.shiny ?? firstEnemyIllusion.set?.shiny)
      : Boolean(this.enemyParty[0]?.shiny);
    this.appendLog(
      config.kind === 'WILD'
        ? firstEnemyShiny
          ? `✨ 闪光的野生 ${firstEnemyName} 出现了！`
          : `野生的 ${firstEnemyName} 出现了！`
        : firstEnemyShiny
          ? `${config.enemyName} 发起了${this.doubles ? '双打' : ''}对战！派出了 ✨ 闪光 ${firstEnemyName}！`
          : `${config.enemyName} 发起了${this.doubles ? '双打' : ''}对战！`,
      firstEnemyShiny ? 'capture' : 'system'
    );
    if (config.initialWeather || config.initialTerrain) {
      const envNameMap: Record<string, string> = {
        sunnyday: '大晴天',
        raindance: '下雨',
        sandstorm: '沙暴',
        hail: '冰雹',
        snow: '下雪',
        snowscape: '下雪',
        grassyterrain: '青草场地',
        electricterrain: '电气场地',
        psychicterrain: '精神场地',
        mistyterrain: '薄雾场地',
      };
      const envParts = [
        config.initialWeather ? envNameMap[normalizeLogKey(config.initialWeather)] ?? getWeatherZh(config.initialWeather) : '',
        config.initialTerrain ? envNameMap[normalizeLogKey(config.initialTerrain)] ?? translateFieldEffect(config.initialTerrain) : '',
      ].filter(Boolean);
      const envZh = envParts.length > 0 ? envParts.join(' + ') : '特殊场地';
      this.appendLog(
        config.kind === 'BOSS' ? `道馆领域展开：${envZh}生效！` : `环境天气：${envZh}生效！`,
        'system'
      );
    }
    if (this.dynamaxTeraNotice) {
      this.appendLog(`⚡ ${this.dynamaxTeraNotice}`, 'system');
    }
    this.parseShowdownLogLines(this.battle.log.slice(postInitialEnvLogIdx), true);
    this.lastParsedLogIndex = this.battle.log.length;
    // A team carried over after a mutual KO can lose during team preview, before any turn.
    if (this.battle.ended) {
      this.syncAndCheckEnemyDefeats();
    } else {
      this.prepareTurnDecision();
    }
  }

  public needsAsyncAi(): boolean {
    return this.resolvedAiTier.params.engine === 'search';
  }

  public setEnemyDecider(decider: EnemyDecider): void {
    this.enemyDecider.dispose();
    decider.resetSession?.();
    this.enemyDecider = decider;
    this.precomputedChoice = null;
    this.prepareTurnDecision();
  }

  public dispose(): void {
    this.enemyDecider.dispose();
  }

  /** Never dispatch a real team snapshot as a fallback for failed inference. */
  private publicEnemyHypotheses(count: number) {
    try {
      const revealedByFoeIdx = this.playerIntelTracker.buildByPokemonIndex(
        this.battle,
        this.config.stage ?? 0,
        (mon, idx) => {
          const ill = (mon as unknown as { illusion?: SimPokemon | null }).illusion;
          if (ill) {
            // While Illusion is active, never read the true species's cross-battle memory;
            // only consult the publicly visible disguise's identity.
            return this.p1SimToMon.get(ill)?.uid ?? `__illusion:disguise:${ill.species.id}`;
          }
          return this.p1SimToMon.get(mon)?.uid ?? `p1:${idx}`;
        }
      );
      return buildScrubbedHypotheses({
        battle: this.battle,
        aiSideId: 'p2',
        revealedByFoeIdx,
        difficulty: this.config.difficulty ?? 'AVERAGE',
        setInference: this.resolvedAiTier.config.setInference,
        hypothesisCount: count,
        patchMode: Boolean(this.config.patchMode),
      }).hypotheses;
    } catch {
      return [];
    }
  }

  /**
   * T0, item turns, replacements and worker timeouts obey the same information boundary
   * as search. Use the live RNG only for the original choice logic, never to make a copy.
   */
  private chooseLocalEnemyAction(mode: 'turn' | 'free' | 'replacement' = 'turn', publicSnapshot?: string): string {
    const hookConfig = this.getSerializableHookConfig();
    let view = this.battle;
    if (this.config.kind !== 'WILD') {
      const snap = publicSnapshot ?? this.publicEnemyHypotheses(1)[0]?.battleSnapStr;
      if (!snap) return 'default';
      try {
        view = cloneBattleWithHooks(snap, hookConfig);
      } catch {
        return 'default';
      }
    }
    if (mode === 'replacement' && this.needsAsyncAi()) return pickBestForceSwitch(view, 'p2');

    // Preserve ownership and identity checks on the copied enemy side (Ace, Mega, Ultra Z).
    const byIndex = (mon: SimPokemon | null | undefined) =>
      mon ? view.p2.pokemon[this.battle.p2.pokemon.indexOf(mon)] ?? null : null;
    // Free turns invoke useMove directly, so they cannot spend an enemy gimmick.
    const enabled = mode === 'turn' ? this.getEnemyAllowedGimmicks() : [];
    return chooseEnemyAction(view, this.config.kind, {
      difficulty: this.config.difficulty,
      stage: this.config.stage,
      isKeyTrainer: this.config.kind === 'BOSS' || this.config.isKeyBattle,
      enabledGimmicks: enabled,
      dynamaxAvailable: !this.enemyDynamaxUsed && enabled.includes('dynamax'),
      zMoveChargeAvailable: enabled.includes('zmove') && !this.enemyUsedZMove,
      usedGimmickMons: new Set(this.getEnemyUsedGimmickMonIndices().map(idx => view.p2.pokemon[idx])),
      ultraBurstBonusZSim: byIndex(this.enemyUltraBurstBonusZSim),
      aceSim: byIndex(this.enemyAceSim),
      failedMoveIdsBySlot: this.getFailedMoveIdsByEnemySlot(),
      switchHistory: this.legacySwitchHistory,
      rng: this.battleRng,
      hookConfig,
    });
  }

  protected buildEnemyDecisionRequest(): EnemyDecisionRequest | null {
    if (this.outcome !== 'ONGOING' || this.battle.ended) return null;
    const req2 = this.battle.p2.activeRequest as
      | { wait?: boolean; forceSwitch?: boolean[]; active?: unknown[] }
      | undefined;
    if (!req2 || req2.wait || req2.forceSwitch || !req2.active) return null;
    const count = this.resolvedAiTier.tierId === 'T3' || this.resolvedAiTier.tierId === 'T2' ? 2 : 1;
    const hypotheses = this.publicEnemyHypotheses(count);
    const battleSnapStr = hypotheses[0]?.battleSnapStr;
    if (!battleSnapStr) return null;
    const aceIndex = this.enemyAceSim
      ? Math.max(0, this.battle.p2.pokemon.indexOf(this.enemyAceSim))
      : this.battle.p2.pokemon.length - 1;
    return {
      turn: this.battle.turn,
      battleSnapStr,
      hypotheses,
      kind: this.config.kind,
      battleRole: this.resolvedAiTier.role,
      tierId: this.resolvedAiTier.tierId,
      tierParams: this.resolvedAiTier.params,
      config: this.resolvedAiTier.config,
      sideId: 'p2',
      stage: this.config.stage ?? 0,
      difficulty: this.config.difficulty ?? 'AVERAGE',
      isKeyTrainer: this.config.kind === 'BOSS' || Boolean(this.config.isKeyBattle),
      enabledGimmicks: this.getEnemyAllowedGimmicks(),
      playerMayTransform: this.enabledBattleGimmicks.length > 0,
      dynamaxAvailable:
        !this.enemyDynamaxUsed && this.getEnemyAllowedGimmicks().includes('dynamax'),
      zMoveChargeAvailable:
        this.isEnemyGimmickEligible() &&
        this.enemyEnabledBattleGimmicks.includes('zmove') &&
        !this.enemyUsedZMove,
      usedGimmickMonIndices: this.getEnemyUsedGimmickMonIndices(),
      ...(this.enemyUltraBurstBonusZSim && !this.enemyUltraBurstBonusZSim.fainted
        ? {
            ultraBurstBonusZMonIndex: this.battle.p2.pokemon.indexOf(this.enemyUltraBurstBonusZSim),
          }
        : {}),
      turnsSinceLastSwitch: this.battle.turn - this.enemyLastVoluntarySwitchTurn,
      aceIndex,
      failedMoveIdsBySlot: this.getFailedMoveIdsByEnemySlot().map((s) => Array.from(s)),
      hookConfig: this.getSerializableHookConfig(),
      seedStr: `${this.config.battleSeed || this.config.enemyName}:ai`,
      habitModel: this.config.playerHabitPrior,
      playerUsedHeal: this.playerUsedHealInBattle,
    };
  }

  public prepareTurnDecision(): void {
    if (!this.needsAsyncAi()) return;
    const req = this.buildEnemyDecisionRequest();
    if (!req) return;
    this.enemyDecider.prepareTurn(req);
  }

  public getAiTelemetry(): AiBattleTelemetry | undefined {
    if (this.resolvedAiTier.role === 'OTHER') return undefined;
    const samples = this.aiDecisionMsSamples;
    const avg = samples.length > 0 ? samples.reduce((s, v) => s + v, 0) / samples.length : 0;
    const sorted = [...samples].sort((a, b) => a - b);
    const p95 = sorted.length > 0 ? sorted[Math.min(sorted.length - 1, Math.floor(0.95 * sorted.length))] : 0;
    const playerRemaining = this.battle.p1.pokemon.filter((p) => !p.fainted).length;
    const outcome = this.outcome === 'ONGOING' ? 'LOSE' : this.outcome;
    return {
      aiConfigVersion: this.resolvedAiTier.config.version,
      battleRole: this.resolvedAiTier.role,
      difficulty: this.config.difficulty ?? 'AVERAGE',
      tier: this.resolvedAiTier.tierId,
      outcome,
      turns: this.battle.turn,
      playerRemaining,
      avgDecisionMs: Math.round(avg * 10) / 10,
      p95DecisionMs: Math.round(p95 * 10) / 10,
      timeoutCount: this.aiTimeoutCount,
      fallbackCount: this.aiFallbackCount,
    };
  }

  public getAiBattleReport(): AiBattleReport | undefined {
    const telemetry = this.getAiTelemetry();
    const habitDelta =
      this.resolvedAiTier.role !== 'OTHER' && this.habitObserver.hasObservations()
        ? this.habitObserver.getDelta()
        : undefined;
    const rivalIntelDelta =
      this.resolvedAiTier.role === 'RIVAL' && this.resolvedAiTier.config.rivalCrossBattleMemory
        ? this.playerIntelTracker.exportDelta(this.config.stage ?? 0)
        : undefined;
    if (!telemetry && !habitDelta && !rivalIntelDelta) return undefined;
    return {
      ...(telemetry ? { telemetry } : {}),
      ...(habitDelta ? { habitDelta } : {}),
      ...(rivalIntelDelta ? { rivalIntelDelta } : {}),
    };
  }

  private isPlayerGimmickCharged(gimmick: BattleGimmickId): boolean {
    if (this.gimmickCharges === null) return true;
    return this.gimmickCharges[gimmick] !== false;
  }

  private consumePlayerGimmickCharge(gimmick: BattleGimmickId) {
    if (this.gimmickCharges !== null && this.enabledBattleGimmicks.includes(gimmick)) {
      this.gimmickCharges[gimmick] = false;
    }
  }

  private hasAnyDepletedGimmickCharge(): boolean {
    if (this.gimmickCharges === null) return false;
    return this.enabledBattleGimmicks.some((g) => this.gimmickCharges![g] === false);
  }

  private isEnemyGimmickEligible(): boolean {
    if (this.config.kind === 'WILD') return false;
    if (!this.config.enemyGimmicksEnabled) return false;
    return this.config.kind === 'BOSS' || Boolean(this.config.isKeyBattle);
  }

  private isUltraNecrozmaSignatureZ(simMon?: SimPokemon | null): boolean {
    return Boolean(
      simMon &&
        simMon.species.id === 'necrozmaultra' &&
        simMon.item === 'ultranecroziumz'
    );
  }

  private getEnemyUsedGimmickMonIndices(): number[] {
    const out: number[] = [];
    this.battle.p2.pokemon.forEach((mon, idx) => {
      if (this.enemyUsedGimmickSims.has(mon)) out.push(idx);
    });
    return out;
  }

  private canSimDynamax(side: 'p1' | 'p2', simMon?: SimPokemon): boolean {
    if (!simMon || simMon.fainted) return false;
    const spAny = simMon.species as unknown as { cannotDynamax?: boolean };
    if (
      spAny.cannotDynamax ||
      simMon.baseSpecies.id === 'zacian' ||
      simMon.baseSpecies.id === 'zamazenta' ||
      simMon.baseSpecies.id === 'eternatus'
    ) {
      return false;
    }
    if (side === 'p2' && !this.isEnemyGimmickEligible()) return false;
    const pool = side === 'p1' ? this.enabledBattleGimmicks : this.enemyEnabledBattleGimmicks;
    if (!pool.includes('dynamax')) return false;
    if (side === 'p1' && (this.playerDynamaxUsed || this.playerUsedGimmickSims.has(simMon))) return false;
    if (side === 'p2' && (this.enemyDynamaxUsed || this.enemyUsedGimmickSims.has(simMon))) return false;
    if (isMegaSpecies(simMon.species) || isPrimalSpecies(simMon.species)) return false;
    if ((simMon as unknown as { terastallized?: string }).terastallized) return false;
    if ((simMon.volatiles as Record<string, unknown>)?.dynamax) return false;
    const dmaxReq = (
      simMon as unknown as { getDynamaxRequest?: (skipChecks?: boolean) => { maxMoves?: unknown[] } | null }
    ).getDynamaxRequest?.(true);
    return Boolean(dmaxReq?.maxMoves && dmaxReq.maxMoves.length > 0);
  }

  private activateSimDynamax(side: 'p1' | 'p2', simMon: SimPokemon): boolean {
    if (!this.canSimDynamax(side, simMon)) return false;
    if (side === 'p1' && !this.isPlayerGimmickCharged('dynamax')) return false;
    simMon.addVolatile('dynamax' as never);
    if (side === 'p1') {
      this.playerDynamaxUsed = true;
      this.playerUsedGimmickSims.add(simMon);
      this.consumePlayerGimmickCharge('dynamax');
    } else {
      this.enemyDynamaxUsed = true;
      this.enemyUsedGimmickSims.add(simMon);
    }
    return true;
  }

  private applyTerastallize(side: 'p1' | 'p2', simMon: SimPokemon, teraType: string, monUid?: string) {
    if (this.teraMap.has(simMon)) return;
    if (isMegaSpecies(simMon.species) || isPrimalSpecies(simMon.species)) return;
    if ((simMon.volatiles as Record<string, unknown>)?.dynamax) return;
    if (side === 'p1' && (!this.isPlayerGimmickCharged('tera') || this.playerUsedGimmickSims.has(simMon))) return;
    if (
      side === 'p2' &&
      (!this.isEnemyGimmickEligible() ||
        !this.enemyEnabledBattleGimmicks.includes('tera') ||
        this.enemyUsedTera ||
        this.enemyUsedGimmickSims.has(simMon))
    ) {
      return;
    }
    const originalTypes = [...simMon.getTypes()];
    this.teraMap.set(simMon, { teraType, originalTypes });
    if (!(simMon as unknown as { terastallized?: string }).terastallized) {
      simMon.setType(teraType, true);
    }
    if (side === 'p1') {
      this.playerTeraMonUid = monUid ?? simMon.name;
      this.playerUsedGimmickSims.add(simMon);
      this.consumePlayerGimmickCharge('tera');
    } else {
      this.enemyUsedTera = true;
      this.enemyUsedGimmickSims.add(simMon);
    }
    const actor = `${side === 'p1' ? '我方' : '敌方'} ${getSpeciesZh(simMon.species.id, simMon.name)}`;
    this.appendLog(`💎 ${actor} 太晶化为【${getTypeZh(teraType)}】属性！`, 'status');
  }

  private injectInitialPartyState() {
    const patchMode = Boolean(this.config.patchMode);
    let preFaintedCount = 0;
    for (const simMon of this.battle.p1.pokemon) {
      const src = this.p1SimToMon.get(simMon);
      if (!simMon || !src) continue;

      const effBaseStats = getEffectiveSpeciesBaseStats(src.speciesId, patchMode);
      const baseMaxHp = patchMode
        ? calcMaxHp(effBaseStats.hp, src.ivs.hp, src.evs.hp, src.level)
        : ((simMon as unknown as { baseMaxhp?: number }).baseMaxhp ?? simMon.maxhp);
      if (patchMode && baseMaxHp > 0 && simMon.maxhp !== baseMaxHp) {
        (simMon as unknown as { baseMaxhp?: number }).baseMaxhp = baseMaxHp;
        simMon.maxhp = baseMaxHp;
      }
      src.maxHp = baseMaxHp;
      if (src.currentHp <= 0) {
        simMon.hp = 0;
        simMon.fainted = true;
        simMon.status = 'fnt' as never;
        this.preBattleFaintedSims.add(simMon);
        preFaintedCount += 1;
      } else {
        simMon.hp = Math.min(baseMaxHp, src.currentHp);
        if (src.status) {
          const st = src.status === 'tox' ? 'psn' : src.status;
          simMon.status = st as never;
          if (st === 'slp') {
            const sleepTurns = this.battle.random(2, 5);
            (simMon as unknown as { statusState: Record<string, unknown> }).statusState = {
              id: 'slp',
              target: simMon,
              startTime: sleepTurns,
              time: sleepTurns,
            };
          } else {
            (simMon as unknown as { statusState: Record<string, unknown> }).statusState = {
              id: st,
              target: simMon,
              stage: 0,
            };
          }
        }
      }

      // Override @pkmn/sim's automatic 8/5 (1.6x) PP-Max inflation back to authentic base PP
      // (using Patch Mode revised PP caps when enabled, while preserving legitimate PP Ups up to 1.6x).
      // Skip if the mon already transformed on entry (e.g. Imposter Ditto copies foe moves at 5/5 PP).
      if (!this.isSimTransformed(simMon)) {
        for (let mIdx = 0; mIdx < simMon.moveSlots.length; mIdx++) {
          const slot = simMon.moveSlots[mIdx];
          const srcMove = src.moves[mIdx];
          if (slot && srcMove) {
            const dexMv = Dex.moves.get(slot.id);
            const patchMv = getPatchModeMove(slot.id, patchMode);
            const basePp =
              patchMv?.pp !== undefined && patchMv.pp > 0
                ? patchMv.pp
                : dexMv.exists && dexMv.pp > 0
                  ? dexMv.pp
                  : 0;
            const trueMaxPp =
              basePp > 0
                ? Math.max(
                    basePp,
                    Math.min(srcMove.maxPp > 0 ? srcMove.maxPp : basePp, Math.floor((basePp * 8) / 5))
                  )
                : srcMove.maxPp > 0
                  ? srcMove.maxPp
                  : slot.maxpp;
            // Preserve legitimate player PP Ups up to 1.6x (never wipe 3x PP Up back to base PP!) (D12)
            const isFull = srcMove.maxPp > 0 && srcMove.pp >= srcMove.maxPp;
            slot.maxpp = trueMaxPp;
            slot.pp = isFull ? trueMaxPp : Math.max(0, Math.min(trueMaxPp, srcMove.pp));
            srcMove.maxPp = trueMaxPp;
            srcMove.pp = slot.pp;
          }
        }
      }
    }
    if (preFaintedCount > 0) {
      this.battle.p1.pokemonLeft = Math.max(0, this.battle.p1.pokemon.length - preFaintedCount);
    }

    // Also normalize enemy PP so foes don't get free 1.6x PP Max (skip Imposter-transformed foes)
    for (const simMon of this.battle.p2.pokemon) {
      if (this.isSimTransformed(simMon)) continue;
      const src = this.p2SimToMon.get(simMon);
      for (let mIdx = 0; mIdx < simMon.moveSlots.length; mIdx++) {
        const slot = simMon.moveSlots[mIdx];
        const srcMove = src?.moves[mIdx];
        const dexMv = Dex.moves.get(slot.id);
        const patchMv = getPatchModeMove(slot.id, patchMode);
        const basePp =
          patchMv?.pp !== undefined && patchMv.pp > 0
            ? patchMv.pp
            : dexMv.exists && dexMv.pp > 0
              ? dexMv.pp
              : 0;
        const trueMaxPp =
          basePp > 0
            ? basePp
            : srcMove?.maxPp && srcMove.maxPp > 0
              ? srcMove.maxPp
              : slot.maxpp;
        slot.maxpp = trueMaxPp;
        slot.pp = Math.min(trueMaxPp, slot.pp);
      }
    }
  }

  private appendLog(text: string, kind: BattleLogEntry['kind'] = 'info', turnOverride?: number) {
    this.logs.push({
      id: this.logCounter++,
      turn: turnOverride ?? this.battle.turn,
      text,
      kind,
    });
    if (this.logs.length > 160) {
      this.logs = this.logs.slice(-160);
    }
  }

  private isSimTransformed(simMon: SimPokemon | undefined): boolean {
    if (!simMon) return false;
    return Boolean(
      (simMon as unknown as { transformed?: boolean }).transformed ||
        (simMon.volatiles as Record<string, unknown>)?.transform
    );
  }

  private parseNewShowdownLogs() {
    this.lastTurnMoves = [];
    this.turnCues = [];
    const rawLines = this.battle.log.slice(this.lastParsedLogIndex);
    this.lastParsedLogIndex = this.battle.log.length;
    this.parseShowdownLogLines(rawLines, false);
  }

  private resolveSimPokemonByIdent(ident?: string): SimPokemon | undefined {
    if (!ident) return undefined;
    const side = ident.startsWith('p1')
      ? this.battle.p1
      : ident.startsWith('p2')
        ? this.battle.p2
        : null;
    if (!side) return undefined;
    const slotChar = ident[2];
    const slotIdx = slotChar === 'a' ? 0 : slotChar === 'b' ? 1 : slotChar === 'c' ? 2 : -1;
    const rawName = ident.split(': ')[1]?.trim();
    if (slotIdx >= 0 && side.active[slotIdx]) {
      const active = side.active[slotIdx];
      const ill = (active as unknown as { illusion?: SimPokemon | null }).illusion;
      if (
        !rawName ||
        active.name === rawName ||
        active.species.name === rawName ||
        (ill && (ill.name === rawName || ill.species.name === rawName))
      ) {
        return active;
      }
    }
    if (rawName) {
      const byName = side.pokemon.find((p) => p.name === rawName || p.species.name === rawName);
      if (byName) return byName;
    }
    return slotIdx >= 0 ? side.active[slotIdx] : undefined;
  }

  private formatFormeLabel(rawSpecies: string): string {
    const cleanId = rawSpecies.toLowerCase().replace(/[^a-z0-9]/g, '');
    const exactFormeZh: Record<string, string> = {
      aegislashblade: '坚盾剑怪（刀剑形态）',
      aegislash: '坚盾剑怪（盾牌形态）',
      mimikyubusted: '谜拟丘（现形形态）',
      wishiwashischool: '弱丁鱼（鱼群形态）',
      wishiwashi: '弱丁鱼（单独形态）',
      eiscuenoice: '冰砌鹅（解冻头）',
      eiscue: '冰砌鹅（结冻头）',
      morpekohangry: '莫鲁贝可（空腹花纹）',
      morpeko: '莫鲁贝可（满腹花纹）',
      miniormeteor: '小陨星（流星形态）',
      minior: '小陨星（核心形态）',
      darmanitanzen: '达摩狒狒（达摩模式）',
      darmanitangalarzen: '伽勒尔达摩狒狒（达摩模式）',
      cherrimsunshine: '樱花儿（晴天形态）',
      castformsunny: '飘浮泡泡（太阳形态）',
      castformrainy: '飘浮泡泡（雨水形态）',
      castformsnowy: '飘浮泡泡（雪云形态）',
      greninjaash: '小智版甲贺忍蛙',
      cramorantgulping: '古月鸟（一口吞形态）',
      cramorantgorging: '古月鸟（大口吞形态）',
      palafinhero: '海豚侠（全能形态）',
      zygardecomplete: '基格尔德（完全体）',
      meloettapirouette: '美洛耶塔（舞步形态）',
      terapagosterastal: '太乐巴戈斯（太晶形态）',
      terapagosstellar: '太乐巴戈斯（星晶形态）',
    };
    if (exactFormeZh[cleanId]) return exactFormeZh[cleanId];
    const basePart = rawSpecies.split('-')[0]?.trim() || rawSpecies;
    return getSpeciesZh(cleanId, getSpeciesZh(basePart, rawSpecies));
  }

  private parseShowdownLogLines(rawLines: string[], isInitialEntry: boolean) {
    const replacedIllusionIdents = new Set<string>();
    let activeMoveEvent: BattleTurnMoveEvent | null = null;
    let skipMoveHitLineIdx = -1;

    const parseIdentTarget = (ident?: string): { side: 'player' | 'enemy'; slot: number } | null => {
      if (!ident || (!ident.startsWith('p1') && !ident.startsWith('p2'))) return null;
      return {
        side: ident.startsWith('p1') ? 'player' : 'enemy',
        slot: ident[2] === 'b' ? 1 : 0,
      };
    };

    // Showdown reports the private HP line first and a public duplicate second.
    // Use the former for both entries and residuals, like direct move damage.
    const readHealth = (raw?: string) => {
      if (!raw) return;
      if (raw.includes('fnt')) return { hp: 0 };
      const match = /^(\d+)\s*\/\s*(\d+)/.exec(raw.trim());
      if (match) return { hp: Number(match[1]), maxHp: Number(match[2]) };
    };
    // A disguised name can belong to a different team member. Track the
    // occupant independently of the public appearance. A final switch can
    // be matched against the simulator's slot even if its illusion broke.
    const entries = new Map<string, number>();
    const occupants = new Map<string, SimPokemon>();
    for (let n = 0; n < rawLines.length; n++) {
      if (rawLines[n - 2]?.startsWith('|split|')) continue;
      const entry = /^\|(?:switch|drag)\|(p[12][ab])/.exec(rawLines[n] ?? '');
      if (entry) entries.set(entry[1], n);
    }
    const finalOccupant = (ident: string) => {
      const t = parseIdentTarget(ident);
      if (t) return (t.side === 'enemy' ? this.battle.p2 : this.battle.p1).active[t.slot];
    };
    const uidFor = (ident?: string) => {
      if (!ident) return;
      const key = ident.slice(0, 3);
      const sim = occupants.get(key) ?? (!entries.has(key) ? finalOccupant(ident) : undefined)
        ?? this.resolveSimPokemonByIdent(ident);
      if (!sim) return;
      return (sim.side.id === 'p1' ? this.p1SimToMon : this.p2SimToMon).get(sim)?.uid ?? sim.name;
    };
    const rememberForm = (ident: string, appearance: BattleVisibleForm) => {
      const target = parseIdentTarget(ident);
      const uid = uidFor(ident);
      if (!isInitialEntry && target && uid) {
        this.turnCues.push({ kind: 'form', beforeMove: this.lastTurnMoves.length, ...target, uid, appearance });
      }
    };
    const visibleSpecies = (raw: string) => {
      const species = Dex.species.get(raw.split(',')[0].trim());
      if (!species.exists) return;
      return {
        speciesId: species.id, name: species.name, dexNum: species.num, types: [...species.types],
        isMega: isMegaSpecies(species), isPrimal: isPrimalSpecies(species), isUltraBurst: species.id === 'necrozmaultra',
      };
    };
    const rememberHealth = (ident?: string, raw?: string) => {
      const target = parseIdentTarget(ident);
      const health = readHealth(raw);
      const uid = uidFor(ident);
      if (target && health && uid) {
        this.turnCues.push({ kind: 'hp', beforeMove: this.lastTurnMoves.length, ...target, uid, ...health });
      }
    };

    const getOrCreateHit = (move: BattleTurnMoveEvent, side: 'player' | 'enemy', slot: number) => {
      if (!move.hits) move.hits = [];
      let hit = move.hits.find((h) => h.side === side && h.slot === slot);
      if (!hit) {
        hit = { side, slot };
        move.hits.push(hit);
      }
      return hit;
    };

    let activeEnemyMoveSim: SimPokemon | null = null;
    let activeEnemyMoveId = '';
    let activeEnemyBlockedByTemp = false;
    let activeEnemyHadPositiveEffect = false;
    const recordEnemyMoveFail = () => {
      if (!activeEnemyMoveSim || !activeEnemyMoveId || activeEnemyBlockedByTemp || activeEnemyHadPositiveEffect) return;
      let map = this.enemyFailedMoves.get(activeEnemyMoveSim);
      if (!map) {
        map = new Map();
        this.enemyFailedMoves.set(activeEnemyMoveSim, map);
      }
      map.set(activeEnemyMoveId, {
        sig: this.getEnemyFailureTargetSig(),
        turn: this.battle.turn,
      });
    };
    const clearEnemyMoveFail = () => {
      if (!activeEnemyMoveSim || !activeEnemyMoveId) return;
      activeEnemyHadPositiveEffect = true;
      this.enemyFailedMoves.get(activeEnemyMoveSim)?.delete(activeEnemyMoveId);
    };

    // Track player slots whose Illusion broke during this log batch (`|replace|p1a:...`) so pre-break
    // disguised idents (e.g. `p1a: Pikachu`) resolve to the actual active mon, never a benched teammate.
    const illusionBrokenSlots = new Set<number>();
    for (const rawLine of rawLines) {
      if (rawLine.startsWith('|replace|p1') || (rawLine.startsWith('|-end|p1') && rawLine.includes('|Illusion'))) {
        const p = rawLine.split('|');
        const sc = p[2]?.[2];
        const sIdx = sc === 'a' ? 0 : sc === 'b' ? 1 : sc === 'c' ? 2 : -1;
        if (sIdx >= 0) illusionBrokenSlots.add(sIdx);
      }
    }

    for (let i = 0; i < rawLines.length; i++) {
      // Skip public duplicate line of Showdown |split| blocks so logs & hit tracking never double-fire (D22)
      if (i === skipMoveHitLineIdx) continue;
      const line = rawLines[i];
      if (!line.startsWith('|')) continue;
      this.playerIntelTracker.observeRawLogLine(line, (ident) => {
        const slotChar = ident[2];
        const slotIdx = slotChar === 'a' ? 0 : slotChar === 'b' ? 1 : slotChar === 'c' ? 2 : -1;
        let sim = this.resolveSimPokemonByIdent(ident);
        if (
          ident.startsWith('p1') &&
          slotIdx >= 0 &&
          illusionBrokenSlots.has(slotIdx) &&
          this.battle.p1.active[slotIdx]
        ) {
          sim = this.battle.p1.active[slotIdx];
        }
        if (!sim || sim.side.id !== 'p1') return null;
        const idx = this.battle.p1.pokemon.indexOf(sim);
        const ill = (sim as unknown as { illusion?: SimPokemon | null }).illusion;
        if (ill) {
          // Record in-battle disguised observations under a transient slot key so we neither
          // overwrite the true mon's speciesId nor corrupt the disguise's permanent Rival memory.
          return { uid: `__illusion:${idx >= 0 ? idx : 0}`, speciesId: ill.species.id };
        }
        const uid = this.p1SimToMon.get(sim)?.uid ?? `p1:${idx >= 0 ? idx : 0}`;
        return { uid, speciesId: sim.species.id };
      });
      const parts = line.split('|');
      const cmd = parts[1];
      const extraTags = parts.slice(2);
      const isSilent = extraTags.some((p) => p.trim() === '[silent]');
      const logTurn = this.currentLogTurn > 0 ? this.currentLogTurn : this.battle.turn;
      const pushLog = (text: string, kind: BattleLogEntry['kind'] = 'info') => {
        this.appendLog(text, kind, logTurn);
      };
      const findFromTag = (startIdx: number): string | undefined =>
        parts.slice(startIdx).find((p) => p.startsWith('[from] '))?.slice(7).trim();

      if (cmd === 'split') {
        skipMoveHitLineIdx = i + 2;
        continue;
      }

      if (!isInitialEntry) {
        if (cmd === '-heal' || (cmd === '-damage' && (!activeMoveEvent || findFromTag(4)))) {
          rememberHealth(parts[2], parts[3]);
        } else if (cmd === '-sethp') {
          rememberHealth(parts[2], parts[3]);
          rememberHealth(parts[4], parts[5]);
        }
      }

      if ((cmd === '-start' || cmd === '-end') && parts[2] && normalizeLogKey(parts[3]).includes('dynamax')) {
        rememberForm(parts[2], { isDynamaxed: cmd === '-start' });
      }
      if (activeMoveEvent && !isInitialEntry) {
        // A spread move may miss one slot while hitting another. Keep the
        // protocol's outcome per target instead of guessing from translated text.
        const target = parseIdentTarget(cmd === '-miss' ? parts[3] : parts[2]);
        const guarded = cmd === '-block' || (cmd === '-activate' && (
          ['protect', 'detect', 'spikyshield', 'kingsshield', 'banefulbunker', 'obstruct',
            'silktrap', 'burningbulwark', 'maxguard', 'quickguard', 'wideguard', 'craftyshield',
            'matblock', 'psychicterrain'].includes(normalizeLogKey(parts[3])) ||
          (normalizeLogKey(parts[3]) === 'substitute' && extraTags.includes('[damage]'))
        ));
        if (target && (guarded || cmd === '-miss')) {
          (activeMoveEvent.targetResults ??= []).push({ ...target, result: guarded ? 'blocked' : 'miss' });
        }
        if (target && cmd === '-hitcount' && Number(parts[3]) > 1) {
          getOrCreateHit(activeMoveEvent, target.side, target.slot).hitCount = Number(parts[3]);
        }
        if (cmd === '-fail' || cmd === '-notarget' || cmd === '-nothing') activeMoveEvent.failed = true;
        if (cmd === '-prepare') activeMoveEvent.preparing = true;
      }

      if (cmd === 'turn') {
        const parsedTurn = Number(parts[2]);
        if (Number.isFinite(parsedTurn) && parsedTurn > 0) {
          this.currentLogTurn = parsedTurn;
        }
        activeMoveEvent = null;
        activeEnemyMoveSim = null;
        activeEnemyMoveId = '';
        continue;
      }

      if (cmd === 'upkeep') {
        activeMoveEvent = null;
        activeEnemyMoveSim = null;
        activeEnemyMoveId = '';
        continue;
      }

      if (cmd === 'move') {
        const actor = this.formatActor(parts[2]);
        const moveName = getMoveZh(parts[3] ?? '', parts[3] ?? '');
        pushLog(`${actor} 使出了 ${moveName}！`, 'attack');
        activeMoveEvent = null;
        activeEnemyMoveSim = null;
        activeEnemyMoveId = '';
        activeEnemyBlockedByTemp = false;
        activeEnemyHadPositiveEffect = false;
        if (!isInitialEntry && parts[2]) {
          const attackerSide: 'player' | 'enemy' | null = parts[2].startsWith('p1')
            ? 'player'
            : parts[2].startsWith('p2')
              ? 'enemy'
              : null;
          if (attackerSide) {
            const attackerSlot = parts[2][2] === 'b' ? 1 : 0;
            const targetIdent = parts[4];
            let targetSide: 'player' | 'enemy' | undefined;
            let targetSlot: number | undefined;
            if (targetIdent && (targetIdent.startsWith('p1') || targetIdent.startsWith('p2'))) {
              targetSide = targetIdent.startsWith('p1') ? 'player' : 'enemy';
              targetSlot = targetIdent[2] === 'b' ? 1 : 0;
            }
            const rawMove = parts[3] ?? '';
            const dexMove = Dex.moves.get(rawMove);
            const normalizedMoveId = dexMove.exists ? dexMove.id : rawMove.toLowerCase().replace(/[^a-z0-9]/g, '');
            if (attackerSide === 'enemy') {
              activeEnemyMoveSim = this.resolveSimPokemonByIdent(parts[2]) ?? this.battle.p2.active[attackerSlot] ?? null;
              activeEnemyMoveId = normalizedMoveId;
            }
            const isZOrMax =
              parts.slice(5).some((p) => p.includes('[zeffect]')) ||
              Boolean(dexMove.isZ || dexMove.isMax) ||
              rawMove.startsWith('Max ') ||
              rawMove.startsWith('G-Max ');
            const moveEvent: BattleTurnMoveEvent = {
              attackerSide,
              attackerSlot,
              targetSide,
              targetSlot,
              moveId: normalizedMoveId,
              moveNameZh: moveName,
              type: dexMove.exists ? dexMove.type : 'Normal',
              category: dexMove.exists ? dexMove.category : 'Physical',
              basePower: dexMove.exists ? dexMove.basePower : 0,
              target: dexMove.exists ? dexMove.target : undefined,
              isZOrMax: isZOrMax || undefined,
            };
            if (moveEvent.category === 'Status') {
              const spread = extraTags.find(tag => tag.startsWith('[spread] '));
              for (const ident of spread?.slice(9).split(/[,\s]+/) ?? []) {
                const t = parseIdentTarget(ident);
                if (t) (moveEvent.targetResults ??= []).push({ ...t, result: 'support' });
              }
            }
            this.lastTurnMoves.push(moveEvent);
            activeMoveEvent = moveEvent;
          }
        }
      } else if (cmd === 'cant' && parts[2]) {
        const actor = this.formatActor(parts[2]);
        const reasonRaw = (parts[3] ?? '').trim();
        const reasonKey = normalizeLogKey(reasonRaw);
        const blockedMoveZh = parts[4] ? getMoveZh(parts[4], parts[4]) : '';
        if (reasonKey === 'par') {
          pushLog(`${actor} 因麻痹而无法动弹！`, 'status');
        } else if (reasonKey === 'slp') {
          pushLog(`${actor} 正在呼呼大睡，无法行动！`, 'status');
        } else if (reasonKey === 'frz') {
          pushLog(`${actor} 被冻住了，无法动弹！`, 'status');
        } else if (reasonKey === 'flinch') {
          pushLog(`${actor} 畏缩了，无法出招！`, 'status');
        } else if (reasonKey === 'recharge') {
          pushLog(`${actor} 因反作用力无法动弹！`, 'status');
        } else if (reasonKey === 'attract') {
          pushLog(`${actor} 陷入着迷，无法出招！`, 'status');
        } else if (reasonKey === 'truant') {
          pushLog(`${actor} 正在偷懒！`, 'status');
        } else if (reasonKey === 'focuspunch') {
          pushLog(`${actor} 失去了专注，无法使出气合拳！`, 'status');
        } else if (reasonKey === 'shelltrap') {
          pushLog(`${actor} 的陷阱甲壳没有触发！`, 'status');
        } else if (reasonKey === 'nopp') {
          pushLog(`${actor} 的招式已经没有 PP 了！`, 'info');
        } else if (reasonRaw.startsWith('ability:')) {
          const abRaw = reasonRaw.replace(/^ability:\s*/i, '').trim();
          const ofTag = parts.slice(4).find((p) => p.startsWith('[of] '));
          if (ofTag) {
            const blockedIdent = ofTag.slice(5).trim();
            const blockedActor = this.formatActor(blockedIdent);
            pushLog(
              `${actor} 凭借特性【${getAbilityZh(abRaw, abRaw)}】挡下了 ${blockedActor} 的${blockedMoveZh ? `「${blockedMoveZh}」` : '招式'}！`,
              'status'
            );
            if (blockedIdent.startsWith('p2')) recordEnemyMoveFail();
          } else {
            pushLog(
              `${actor} 受特性【${getAbilityZh(abRaw, abRaw)}】影响，无法使出${blockedMoveZh ? `「${blockedMoveZh}」` : '招式'}！`,
              'status'
            );
          }
        } else if (reasonRaw) {
          const reasonZh =
            VOLATILE_ZH[reasonKey] ??
            PSEUDO_WEATHER_ZH[reasonKey] ??
            getMoveZh(reasonKey, reasonRaw.replace(/^move:\s*/i, '').trim());
          pushLog(
            `${actor} 受「${reasonZh}」影响，无法使出${blockedMoveZh ? `「${blockedMoveZh}」` : '招式'}！`,
            'status'
          );
        } else {
          pushLog(`${actor} 无法行动！`, 'status');
        }
      } else if (cmd === '-supereffective') {
        const actor = parts[2] ? this.formatActor(parts[2]) : '';
        pushLog(actor ? `对 ${actor} 效果绝佳！` : '效果绝佳！', 'damage');
        if (!isInitialEntry && activeMoveEvent && i !== skipMoveHitLineIdx) {
          const t = parseIdentTarget(parts[2]);
          if (t) getOrCreateHit(activeMoveEvent, t.side, t.slot).superEffective = true;
        }
      } else if (cmd === '-resisted') {
        pushLog('效果不是很理想…', 'info');
        if (!isInitialEntry && activeMoveEvent && i !== skipMoveHitLineIdx) {
          const t = parseIdentTarget(parts[2]);
          if (t) getOrCreateHit(activeMoveEvent, t.side, t.slot).resisted = true;
        }
      } else if (cmd === '-immune') {
        const fromAbPart = parts.slice(3).find((p) => p.includes('ability:'));
        if (fromAbPart) {
          const abRaw = fromAbPart.split('ability:')[1]?.trim() ?? '';
          const actor = parts[2] ? this.formatActor(parts[2]) : '';
          const abZh = getAbilityZh(abRaw, abRaw);
          pushLog(
            actor ? `${actor} 的特性【${abZh}】令招式无效！` : `特性【${abZh}】令招式无效！`,
            'status'
          );
        } else if (!isSilent) {
          pushLog('似乎没有效果…', 'info');
        }
        if (!isInitialEntry && activeMoveEvent && i !== skipMoveHitLineIdx) {
          const t = parseIdentTarget(parts[2]);
          if (t) getOrCreateHit(activeMoveEvent, t.side, t.slot).immune = true;
        }
        if (parts[2]?.startsWith('p1')) recordEnemyMoveFail();
      } else if (cmd === '-crit') {
        const actor = parts[2] ? this.formatActor(parts[2]) : '';
        pushLog(actor ? `对 ${actor} 击中了要害！` : '击中了要害！', 'damage');
        if (!isInitialEntry && activeMoveEvent && i !== skipMoveHitLineIdx) {
          const t = parseIdentTarget(parts[2]);
          if (t) getOrCreateHit(activeMoveEvent, t.side, t.slot).crit = true;
        }
      } else if (cmd === '-ohko') {
        pushLog('一击必杀！', 'damage');
      } else if (cmd === '-miss') {
        pushLog('但是没有命中！', 'info');
        if (!isInitialEntry && activeMoveEvent && i !== skipMoveHitLineIdx) {
          activeMoveEvent.missed = true;
        }
      } else if (cmd === '-notarget') {
        pushLog('但是没有攻击目标！', 'info');
        recordEnemyMoveFail();
      } else if (cmd === '-nothing') {
        recordEnemyMoveFail();
      } else if (cmd === '-fail') {
        recordEnemyMoveFail();
        if (!isSilent) {
          const failReason = (parts[3] ?? '').trim();
          const failKey = normalizeLogKey(failReason);
          const actor = parts[2] ? this.formatActor(parts[2]) : '';
          if (failKey === 'unboost') {
            pushLog(actor ? `${actor} 的能力已经无法再降低了！` : '能力已经无法再降低了！', 'info');
          } else if (failKey === 'heal') {
            pushLog(actor ? `${actor} 的体力已经是满的！` : '体力已经是满的！', 'info');
          } else if (failKey === 'substitute') {
            pushLog('体力不足或已有替身，招式失败了！', 'info');
          } else if (STATUS_ZH[failKey]) {
            pushLog(actor ? `${actor} 已经处于${STATUS_ZH[failKey]}状态，招式没有生效！` : '但是招式失败了！', 'info');
          } else {
            pushLog('但是招式失败了！', 'info');
          }
        }
      } else if (cmd === '-hitcount' && parts[3]) {
        const hits = Number(parts[3]);
        if (Number.isFinite(hits) && hits > 1) {
          pushLog(`连续命中了 ${hits} 次！`, 'damage');
        }
      } else if (cmd === '-prepare' && parts[2] && parts[3]) {
        const actor = this.formatActor(parts[2]);
        const moveZh = getMoveZh(parts[3], parts[3]);
        pushLog(`${actor} 正在蓄力准备「${moveZh}」！`, 'status');
      } else if (cmd === '-mustrecharge' && parts[2]) {
        // Logged via `cant|...|recharge` on the next turn; no duplicate pre-notice needed
      } else if (cmd === '-damage') {
        const fromSource = findFromTag(4);
        if (parts[2] && fromSource && !isSilent) {
          const actor = this.formatActor(parts[2]);
          const fromKey = normalizeLogKey(fromSource);
          const isPartiallyTrapped = parts.slice(4).some((p) => p.trim() === '[partiallytrapped]');
          if (fromSource.includes('item:')) {
            const itemRaw = fromSource.split('item:')[1]?.trim();
            const itemKey = normalizeLogKey(itemRaw);
            const itemZh = translateItemName(itemRaw);
            if (itemKey === 'lifeorb') {
              pushLog(`${actor} 因「${itemZh}」消耗了体力！`, 'damage');
            } else {
              pushLog(`${actor} 受到了「${itemZh}」的反伤！`, 'damage');
            }
          } else if (fromSource.includes('ability:')) {
            const abRaw = fromSource.split('ability:')[1]?.trim() ?? '';
            pushLog(`${actor} 受到了特性【${getAbilityZh(abRaw, abRaw)}】的伤害！`, 'damage');
          } else if (fromKey === 'brn') {
            pushLog(`${actor} 受到了灼伤的伤害！`, 'damage');
          } else if (fromKey === 'psn' || fromKey === 'tox') {
            pushLog(`${actor} 受到了中毒的伤害！`, 'damage');
          } else if (fromKey === 'confusion') {
            pushLog(`${actor} 陷入混乱，不小心攻击了自己！`, 'damage');
          } else if (fromKey === 'leechseed') {
            pushLog(`${actor} 的体力被寄生种子吸取了！`, 'damage');
          } else if (fromKey === 'curse') {
            pushLog(`${actor} 受到了诅咒的伤害！`, 'damage');
          } else if (fromKey === 'nightmare') {
            pushLog(`${actor} 受到了噩梦的伤害！`, 'damage');
          } else if (fromKey === 'saltcure') {
            pushLog(`${actor} 受到了盐腌的伤害！`, 'damage');
          } else if (fromKey === 'sandstorm' || fromKey === 'hail') {
            pushLog(`${actor} 受到了${getWeatherZh(fromKey)}的袭击！`, 'damage');
          } else if (
            fromKey === 'stealthrock' ||
            fromKey === 'spikes' ||
            fromKey === 'gmaxsteelsurge' ||
            fromKey === 'gmaxwildfire' ||
            fromKey === 'gmaxvolcalith' ||
            fromKey === 'gmaxvinelash' ||
            fromKey === 'gmaxcannonade'
          ) {
            pushLog(`${actor} 受到了「${translateSideCondition(fromSource)}」的伤害！`, 'damage');
          } else if (fromKey === 'recoil') {
            pushLog(`${actor} 受到了反作用力伤害！`, 'damage');
          } else if (fromKey === 'highjumpkick' || fromKey === 'jumpkick') {
            pushLog(`${actor} 势头过猛，撞伤了自己！`, 'damage');
          } else if (fromKey === 'mindblown' || fromKey === 'steelbeam' || fromKey === 'chloroblast') {
            pushLog(`${actor} 承受了招式的反噬伤害！`, 'damage');
          } else if (isPartiallyTrapped || fromSource.startsWith('move:')) {
            const mvRaw = fromSource.replace(/^move:\s*/i, '').trim();
            const mvZh = getMoveZh(mvRaw, mvRaw);
            pushLog(
              isPartiallyTrapped
                ? `${actor} 受到了「${mvZh}」的束缚伤害！`
                : `${actor} 受到了「${mvZh}」的伤害！`,
              'damage'
            );
          }
        }
        if (
          !isInitialEntry &&
          activeMoveEvent &&
          i !== skipMoveHitLineIdx &&
          !parts.slice(4).some((p) => p.includes('[from]'))
        ) {
          if (parts[2]?.startsWith('p1')) clearEnemyMoveFail();
          const t = parseIdentTarget(parts[2]);
          if (t && parts[3]) {
            const hit = getOrCreateHit(activeMoveEvent, t.side, t.slot);
            const health = readHealth(parts[3]);
            hit.uid = uidFor(parts[2]);
            if (health) {
              hit.hpAfter = health.hp;
              hit.maxHp = health.maxHp;
              hit.fainted = health.hp === 0;
            }
          }
        }
      } else if (cmd === '-status' && parts[2] && parts[3]) {
        if (!isSilent) {
          const actor = this.formatActor(parts[2]);
          const stKey = parts[3].trim().toLowerCase();
          const st = STATUS_ZH[stKey] ?? parts[3];
          const fromSource = findFromTag(4);
          if (fromSource?.includes('item:')) {
            const itemRaw = fromSource.split('item:')[1]?.trim();
            pushLog(`${actor} 因「${translateItemName(itemRaw)}」陷入了${st}状态！`, 'status');
          } else if (fromSource?.includes('ability:')) {
            const abRaw = fromSource.split('ability:')[1]?.trim() ?? '';
            pushLog(`${actor} 因特性【${getAbilityZh(abRaw, abRaw)}】陷入了${st}状态！`, 'status');
          } else {
            pushLog(`${actor} 陷入了${st}状态！`, 'status');
          }
        }
      } else if (cmd === '-curestatus' && parts[2] && parts[3]) {
        if (!isSilent) {
          const actor = this.formatActor(parts[2]);
          const stKey = parts[3].trim().toLowerCase();
          const st = STATUS_ZH[stKey] ?? parts[3];
          const fromSource = findFromTag(4);
          const sourceSuffix = fromSource?.includes('item:')
            ? `（通过「${translateItemName(fromSource.split('item:')[1]?.trim())}」）`
            : fromSource?.includes('ability:')
              ? `（特性【${getAbilityZh(fromSource.split('ability:')[1]?.trim() ?? '', '')}】）`
              : '';
          if (stKey === 'slp') {
            pushLog(`${actor} 醒过来了！${sourceSuffix}`, 'status');
          } else if (stKey === 'frz') {
            pushLog(`${actor} 的冰冻解除了！${sourceSuffix}`, 'status');
          } else {
            pushLog(`${actor} 的${st}状态解除了！${sourceSuffix}`, 'status');
          }
        }
      } else if (cmd === '-cureteam' && parts[2]) {
        const sideLabel = parts[2].startsWith('p1') ? '我方' : '敌方';
        pushLog(`${sideLabel}全队的异常状态解除了！`, 'status');
      } else if (cmd === '-boost' || cmd === '-unboost') {
        clearEnemyMoveFail();
        if (!isSilent) {
          const actor = this.formatActor(parts[2]);
          const stat = LOG_STAT_ZH[parts[3]] ?? BOOST_STAT_ZH[parts[3]] ?? parts[3];
          const stage = Number(parts[4] || 1);
          const dir = cmd === '-boost' ? '提升了' : '降低了';
          pushLog(`${actor} 的${stat}${dir} ${stage} 级！`, 'status');
        }
      } else if (cmd === '-setboost' && parts[2] && parts[3] && parts[4]) {
        if (!isSilent) {
          const actor = this.formatActor(parts[2]);
          const stat = LOG_STAT_ZH[parts[3]] ?? BOOST_STAT_ZH[parts[3]] ?? parts[3];
          const stage = Number(parts[4]);
          pushLog(
            stage >= 6
              ? `${actor} 的${stat}直接提升到了最大！`
              : `${actor} 的${stat}变化为 ${stage > 0 ? `+${stage}` : stage} 级！`,
            'status'
          );
        }
      } else if (cmd === '-clearallboost') {
        pushLog('场上所有宝可梦的能力变化被重置了！', 'status');
      } else if (cmd === '-clearboost' && parts[2]) {
        pushLog(`${this.formatActor(parts[2])} 的能力变化被重置了！`, 'status');
      } else if (cmd === '-clearnegativeboost' && parts[2]) {
        pushLog(`${this.formatActor(parts[2])} 降低了的能力恢复原状了！`, 'status');
      } else if (cmd === '-clearpositiveboost' && parts[2]) {
        pushLog(`${this.formatActor(parts[2])} 提升的能力被夺走了！`, 'status');
      } else if (cmd === '-invertboost' && parts[2]) {
        pushLog(`${this.formatActor(parts[2])} 的能力变化完全颠倒了！`, 'status');
      } else if (cmd === '-copyboost' && parts[2] && parts[3]) {
        pushLog(`${this.formatActor(parts[2])} 复制了 ${this.formatActor(parts[3])} 的能力变化！`, 'status');
      } else if (cmd === '-swapboost' && parts[2] && parts[3]) {
        pushLog(`${this.formatActor(parts[2])} 与 ${this.formatActor(parts[3])} 互换了能力变化！`, 'status');
      } else if (cmd === '-weather' && parts[2]) {
        const isUpkeep = parts.slice(3).some((p) => p.trim() === '[upkeep]');
        const wRaw = parts[2].trim();
        const wKey = normalizeLogKey(wRaw);
        if (wKey === 'none') {
          if (this.activeWeatherLogId) {
            pushLog(`${getWeatherZh(this.activeWeatherLogId)}停了，天气恢复正常。`, 'info');
            this.activeWeatherLogId = '';
          }
        } else if (!isUpkeep) {
          if (wKey !== this.activeWeatherLogId) {
            this.activeWeatherLogId = wKey;
            const fromSource = findFromTag(3);
            const ofIdent = parts.slice(3).find((p) => p.startsWith('[of] '))?.slice(5).trim();
            if (fromSource?.includes('ability:')) {
              const abRaw = fromSource.split('ability:')[1]?.trim() ?? '';
              const abZh = getAbilityZh(abRaw, abRaw);
              const actor = ofIdent ? this.formatActor(ofIdent) : '';
              pushLog(
                actor
                  ? `${actor} 的特性【${abZh}】将天气变成了 ${getWeatherZh(wRaw)}！`
                  : `特性【${abZh}】将天气变成了 ${getWeatherZh(wRaw)}！`,
                'status'
              );
            } else {
              pushLog(`天气变成了 ${getWeatherZh(wRaw)}！`, 'status');
            }
          }
        } else {
          this.activeWeatherLogId = wKey;
        }
      } else if (cmd === '-fieldstart' && parts[2]) {
        const clean = parts[2].replace(/^move:\s*/i, '').trim();
        const fromSource = findFromTag(3);
        const ofIdent = parts.slice(3).find((p) => p.startsWith('[of] '))?.slice(5).trim();
        if (fromSource?.includes('ability:')) {
          const abRaw = fromSource.split('ability:')[1]?.trim() ?? '';
          const abZh = getAbilityZh(abRaw, abRaw);
          const actor = ofIdent ? this.formatActor(ofIdent) : '';
          pushLog(
            actor
              ? `${actor} 的特性【${abZh}】展开了 ${translateFieldEffect(clean)}！`
              : `场地展开：${translateFieldEffect(clean)}！`,
            'status'
          );
        } else {
          pushLog(`场地展开：${translateFieldEffect(clean)}！`, 'status');
        }
      } else if (cmd === '-fieldend' && parts[2]) {
        const clean = parts[2].replace(/^move:\s*/i, '').trim();
        pushLog(`${translateFieldEffect(clean)} 结束了。`, 'info');
      } else if (cmd === '-sidestart' && parts[2] && parts[3]) {
        const sideLabel = parts[2].startsWith('p1') ? '我方场地' : '敌方场地';
        pushLog(`${sideLabel}布下了 ${translateSideCondition(parts[3])}！`, 'status');
      } else if (cmd === '-sideend' && parts[2] && parts[3]) {
        const sideLabel = parts[2].startsWith('p1') ? '我方场地' : '敌方场地';
        pushLog(`${sideLabel}的 ${translateSideCondition(parts[3])} 消散了！`, 'info');
      } else if (cmd === '-swapsideconditions') {
        pushLog('双方的场地效果互换了！', 'status');
      } else if (cmd === '-ability' && parts[2] && parts[3]) {
        if (!isSilent) {
          const actor = this.formatActor(parts[2]);
          const abZh = getAbilityZh(parts[3], parts[3]);
          const isFailed = parts.slice(4).some((p) => p.trim() === '[fail]');
          if (isFailed) {
            const fromSource = findFromTag(4);
            const blockWeather = fromSource ? getWeatherZh(fromSource) : '极端天气';
            pushLog(`${actor} 的特性【${abZh}】受${blockWeather}压制，未能改变天气！`, 'info');
          } else {
            pushLog(`${actor} 的特性【${abZh}】发动了！`, 'status');
          }
        }
      } else if (cmd === '-endability' && parts[2]) {
        if (!isSilent) {
          pushLog(`${this.formatActor(parts[2])} 的特性被压制了！`, 'status');
        }
      } else if (cmd === '-singleturn' && parts[2] && parts[3]) {
        const actor = this.formatActor(parts[2]);
        const effKey = normalizeLogKey(parts[3]);
        if (
          effKey === 'protect' ||
          effKey === 'detect' ||
          effKey === 'spikyshield' ||
          effKey === 'kingsshield' ||
          effKey === 'banefulbunker' ||
          effKey === 'obstruct' ||
          effKey === 'silktrap' ||
          effKey === 'burningbulwark' ||
          effKey === 'maxguard'
        ) {
          pushLog(`${actor} 守住了自己！`, 'status');
        } else if (effKey === 'endure') {
          pushLog(`${actor} 摆出了挺住的架势！`, 'status');
        } else if (effKey === 'helpinghand') {
          pushLog(`${actor} 准备协助同伴进攻！`, 'status');
        } else if (effKey === 'followme' || effKey === 'ragepowder') {
          pushLog(`${actor} 吸引了对手的注意力！`, 'status');
        } else if (effKey === 'magiccoat') {
          pushLog(`${actor} 张开了魔法反射屏障！`, 'status');
        }
      } else if (cmd === '-singlemove' && parts[2] && parts[3]) {
        const actor = this.formatActor(parts[2]);
        const effKey = normalizeLogKey(parts[3]);
        if (effKey === 'destinybond') {
          pushLog(`${actor} 准备与对手同命！`, 'status');
        } else if (effKey === 'grudge') {
          pushLog(`${actor} 埋下了怨念！`, 'status');
        }
      } else if (cmd === '-block' && parts[2] && parts[3]) {
        const actor = this.formatActor(parts[2]);
        const blkRaw = parts[3].trim();
        if (blkRaw.startsWith('ability:')) {
          const abRaw = blkRaw.replace(/^ability:\s*/i, '').trim();
          pushLog(`${actor} 的特性【${getAbilityZh(abRaw, abRaw)}】挡下了效果！`, 'status');
        } else if (blkRaw.startsWith('move:')) {
          const mvRaw = blkRaw.replace(/^move:\s*/i, '').trim();
          pushLog(`${actor} 用「${getMoveZh(mvRaw, mvRaw)}」挡下了效果！`, 'status');
        }
      } else if (cmd === '-activate' && parts[2] && parts[3]) {
        const actor = this.formatActor(parts[2]);
        const actRaw = parts[3].trim();
        const actKey = normalizeLogKey(actRaw);
        if (actRaw.startsWith('ability:')) {
          const abRaw = actRaw.replace(/^ability:\s*/i, '').trim();
          pushLog(`${actor} 的特性【${getAbilityZh(abRaw, abRaw)}】发动了！`, 'status');
        } else if (actRaw.startsWith('item:')) {
          const itemRaw = actRaw.replace(/^item:\s*/i, '').trim();
          const itemKey = normalizeLogKey(itemRaw);
          if (itemKey === 'focussash' || itemKey === 'focusband') {
            pushLog(`${actor} 凭借「${translateItemName(itemRaw)}」挺住了致命一击！`, 'status');
          } else {
            pushLog(`${actor} 的「${translateItemName(itemRaw)}」发动了！`, 'status');
          }
        } else if (
          actKey === 'protect' ||
          actKey === 'detect' ||
          actKey === 'spikyshield' ||
          actKey === 'kingsshield' ||
          actKey === 'banefulbunker' ||
          actKey === 'obstruct' ||
          actKey === 'silktrap' ||
          actKey === 'burningbulwark' ||
          actKey === 'maxguard'
        ) {
          activeEnemyBlockedByTemp = true;
          pushLog(`${actor} 守住了这次攻击！`, 'status');
        } else if (actKey === 'substitute' && parts.slice(4).some((p) => p.includes('[damage]'))) {
          activeEnemyBlockedByTemp = true;
          pushLog(`${actor} 的替身挡下了攻击！`, 'status');
        } else if (actKey === 'psychicterrain') {
          pushLog(`${actor} 受【精神场地】保护，挡下了先制招式！`, 'status');
          if (parts[2].startsWith('p1')) recordEnemyMoveFail();
        } else if (actKey === 'endure') {
          pushLog(`${actor} 咬牙挺住了致命一击！`, 'status');
        } else if (actKey === 'destinybond') {
          pushLog(`${actor} 触发同命，将对手一同拖入濒死！`, 'damage');
        } else if (actKey === 'trick' || actKey === 'switcheroo') {
          pushLog(`${actor} 与对手互换了携带道具！`, 'status');
        } else if (
          actKey === 'firespin' ||
          actKey === 'bind' ||
          actKey === 'wrap' ||
          actKey === 'whirlpool' ||
          actKey === 'sandtomb' ||
          actKey === 'infestation' ||
          actKey === 'magmastorm' ||
          actKey === 'clamp' ||
          actKey === 'snaptrap' ||
          actKey === 'thundercage'
        ) {
          const mvRaw = actRaw.replace(/^move:\s*/i, '').trim();
          pushLog(`${actor} 被「${getMoveZh(mvRaw, mvRaw)}」困住了！`, 'status');
        } else if (actKey === 'struggle') {
          // Struggle damage logged normally
        } else if (actKey === 'confusion') {
          // Self-hit or snap-out is logged directly by -damage [from] confusion / -end confusion
        }
      } else if (cmd === '-transform' && parts[2] && parts[3]) {
        const actorSim = this.resolveSimPokemonByIdent(parts[2]);
        const targetSim = this.resolveSimPokemonByIdent(parts[3]);
        if (actorSim && targetSim) {
          const targetSideMap = targetSim.side.id === 'p1' ? this.p1SimToMon : this.p2SimToMon;
          const targetShiny = Boolean(targetSideMap.get(targetSim)?.shiny ?? targetSim.set?.shiny);
          this.transformedShinyMap.set(actorSim, targetShiny);
          const shape = visibleSpecies(parts[3].split(': ')[1] ?? '') ?? visibleSpecies(targetSim.species.id);
          if (shape) rememberForm(parts[2], { ...shape, shiny: targetShiny });
        }
        const actor = this.formatActor(parts[2]);
        const targetSpeciesId = targetSim?.species.id ?? (parts[3].split(': ')[1] ?? parts[3]);
        const targetZh = getSpeciesZh(targetSpeciesId, targetSim?.name ?? targetSpeciesId);
        pushLog(`🧬 ${actor} 变身成了 ${targetZh}！`, 'status');
      } else if (cmd === 'replace' && parts[2]) {
        const ident = parts[2];
        const details = parts[3] ?? '';
        const realSpecies = details.split(',')[0]?.trim() || (ident.split(': ')[1] ?? '');
        const simMon = this.resolveSimPokemonByIdent(ident);
        const prevActor = this.formatActor(ident);
        if (simMon) this.activeIllusionSpecies.delete(simMon);
        replacedIllusionIdents.add(ident);
        const revealed = visibleSpecies(realSpecies);
        if (revealed) rememberForm(ident, { ...revealed, shiny: details.includes(', shiny') });
        const realZh = getSpeciesZh(realSpecies, realSpecies);
        pushLog(
          ident.startsWith('p2')
            ? `✨ ${prevActor} 的【幻觉】破灭，露出了 ${realZh} 的真面目！`
            : `✨ ${prevActor} 的【幻觉】破灭，露出了真面目！`,
          'status'
        );
      } else if (cmd === '-end' && parts[2] && parts[3]) {
        const effRaw = parts[3].trim();
        const effKey = normalizeLogKey(effRaw);
        if (effKey === 'illusion') {
          const simMon = this.resolveSimPokemonByIdent(parts[2]);
          if (!replacedIllusionIdents.has(parts[2])) {
            const prevActor = this.formatActor(parts[2]);
            if (simMon) this.activeIllusionSpecies.delete(simMon);
            const realName = simMon ? getSpeciesZh(simMon.species.id, simMon.name) : '';
            pushLog(
              parts[2].startsWith('p2') && realName
                ? `✨ ${prevActor} 的【幻觉】破灭，露出了 ${realName} 的真面目！`
                : `✨ ${prevActor} 的【幻觉】破灭，露出了真面目！`,
              'status'
            );
          }
        } else if (effKey.includes('dynamax')) {
          pushLog(`${this.formatActor(parts[2])} 的极巨化结束了。`, 'info');
        } else if (!isSilent) {
          const actor = this.formatActor(parts[2]);
          const isPartiallyTrapped = parts.slice(4).some((p) => p.trim() === '[partiallytrapped]');
          if (effKey === 'confusion') {
            pushLog(`${actor} 的混乱解除了！`, 'status');
          } else if (effKey === 'substitute') {
            pushLog(`${actor} 的替身消失了！`, 'info');
          } else if (effKey === 'taunt') {
            pushLog(`${actor} 的挑衅解除了。`, 'info');
          } else if (effKey === 'encore') {
            pushLog(`${actor} 的再来一次结束了。`, 'info');
          } else if (effKey === 'disable') {
            pushLog(`${actor} 的定身法解除了。`, 'info');
          } else if (effKey === 'healblock') {
            pushLog(`${actor} 的回复封锁解除了。`, 'info');
          } else if (effKey === 'magnetrise') {
            pushLog(`${actor} 的电磁飘浮结束了。`, 'info');
          } else if (effKey === 'attract') {
            pushLog(`${actor} 的着迷解除了！`, 'info');
          } else if (effKey === 'futuresight' || effKey === 'doomdesire') {
            pushLog(`${actor} 承受了「${getMoveZh(effKey, effRaw)}」的攻击！`, 'damage');
          } else if (isPartiallyTrapped) {
            const mvRaw = effRaw.replace(/^move:\s*/i, '').trim();
            pushLog(`${actor} 挣脱了「${getMoveZh(mvRaw, mvRaw)}」的束缚！`, 'info');
          }
        }
      } else if ((cmd === '-formechange' || cmd === 'detailschange') && parts[2] && parts[3]) {
        const rawDetails = parts[3].split(',')[0]?.trim() ?? '';
        const shape = visibleSpecies(rawDetails);
        if (shape) rememberForm(parts[2], shape);
        const isMegaDetail =
          cmd === 'detailschange' &&
          (/-mega(?:-?[xyz])?$/i.test(rawDetails) || isMegaSpecies(Dex.species.get(rawDetails)));
        if (rawDetails && !isMegaDetail) {
          const actor = this.formatActor(parts[2]);
          const formZh = this.formatFormeLabel(rawDetails);
          pushLog(`🔄 ${actor} 切换为了 ${formZh}！`, 'status');
        }
      } else if (cmd === '-start' && parts[2] && parts[3]) {
        clearEnemyMoveFail();
        const effRaw = parts[3].trim();
        const effKey = normalizeLogKey(effRaw);
        const actor = this.formatActor(parts[2]);
        if (effRaw === 'typechange' && parts[4]) {
          const typeZh = parts[4]
            .split('/')
            .map((t) => getTypeZh(t.trim()))
            .join('/');
          pushLog(`${actor} 的属性变成了【${typeZh}】！`, 'status');
        } else if (effKey.includes('dynamax')) {
          const isGmax = effKey.includes('gmax');
          if (parts[2].startsWith('p1')) {
            this.playerDynamaxUsed = true;
            this.consumePlayerGimmickCharge('dynamax');
            const dmaxSlot = parts[2].startsWith('p1b') ? 1 : 0;
            const dmaxSim = this.battle.p1.active[dmaxSlot];
            if (dmaxSim) this.playerUsedGimmickSims.add(dmaxSim);
          } else if (parts[2].startsWith('p2')) {
            this.enemyDynamaxUsed = true;
            const dmaxSlot = parts[2].startsWith('p2b') ? 1 : 0;
            const dmaxSim = this.battle.p2.active[dmaxSlot];
            if (dmaxSim) this.enemyUsedGimmickSims.add(dmaxSim);
          }
          pushLog(`🔴 ${actor} ${isGmax ? '超极巨化' : '极巨化'}了！`, 'status');
        } else if (!isSilent) {
          if (effKey === 'confusion') {
            const isFatigue = parts.slice(4).some((p) => p.includes('[fatigue]'));
            pushLog(isFatigue ? `${actor} 因疲劳陷入了混乱！` : `${actor} 陷入了混乱！`, 'status');
          } else if (effKey === 'yawn') {
            pushLog(`${actor} 打了个大哈欠，渐渐产生睡意！`, 'status');
          } else if (effKey === 'leechseed') {
            pushLog(`${actor} 被种下了寄生种子！`, 'status');
          } else if (effKey === 'taunt') {
            pushLog(`${actor} 陷入了挑衅状态，无法使出变化招式！`, 'status');
          } else if (effKey === 'encore') {
            pushLog(`${actor} 被迫再来一次！`, 'status');
          } else if (effKey === 'disable') {
            const disabledMv = parts[4] ? getMoveZh(parts[4], parts[4]) : '';
            pushLog(
              disabledMv ? `${actor} 的「${disabledMv}」被定身法封印了！` : `${actor} 陷入了定身法状态！`,
              'status'
            );
          } else if (effKey === 'torment') {
            pushLog(`${actor} 陷入了无理取闹，无法连续使用同一招式！`, 'status');
          } else if (effKey === 'healblock') {
            pushLog(`${actor} 被封锁了体力回复！`, 'status');
          } else if (effKey === 'embargo') {
            pushLog(`${actor} 被查封了携带道具！`, 'status');
          } else if (effKey === 'substitute') {
            pushLog(`${actor} 制造了替身！`, 'status');
          } else if (effKey === 'curse') {
            pushLog(`${actor} 被施加了诅咒！`, 'status');
          } else if (effKey === 'attract') {
            pushLog(`${actor} 陷入了着迷状态！`, 'status');
          } else if (effKey === 'saltcure') {
            pushLog(`${actor} 陷入了盐腌状态！`, 'status');
          } else if (effKey === 'smackdown') {
            pushLog(`${actor} 被击落到了地面！`, 'status');
          } else if (effKey === 'focusenergy') {
            pushLog(`${actor} 深吸一口气，进入了聚气状态！`, 'status');
          } else if (effKey === 'aquaring') {
            pushLog(`${actor} 被水流环包围了！`, 'status');
          } else if (effKey === 'ingrain') {
            pushLog(`${actor} 扎根在了地面上！`, 'status');
          } else if (effKey === 'magnetrise') {
            pushLog(`${actor} 凭借电磁力飘浮起来了！`, 'status');
          } else if (effKey === 'futuresight' || effKey === 'doomdesire') {
            pushLog(`${actor} 预知了未来的攻击！`, 'status');
          } else if (/^perish[0-3]$/.test(effKey)) {
            pushLog(`${actor} 的灭亡之歌倒计时：${effKey.slice(-1)}！`, 'status');
          } else if (/^(protosynthesis|quarkdrive)(atk|def|spa|spd|spe)$/.test(effKey)) {
            const m = /^(protosynthesis|quarkdrive)(atk|def|spa|spd|spe)$/.exec(effKey);
            if (m) {
              const abName = m[1] === 'protosynthesis' ? '古代活性' : '夸克充能';
              const statName = LOG_STAT_ZH[m[2]] ?? m[2];
              pushLog(`${actor} 触发特性【${abName}】，${statName}大幅提升了！`, 'status');
            }
          }
        }
      } else if (cmd === '-item' && parts[2] && parts[3]) {
        // Track items genuinely obtained from an enemy (Thief / Covet / Trick / Pickpocket / Magician) so ally swaps never duplicate items! (D13)
        if (parts[2].startsWith('p1')) {
          const fromEnemy = parts.slice(4).some((p) => p.includes('[of] p2'));
          if (fromEnemy) {
            const simMon = this.resolveSimPokemonByIdent(parts[2]);
            const src = simMon ? this.p1SimToMon.get(simMon) : undefined;
            if (src) {
              this.enemyStolenItemUids.set(src.uid, parts[3].toLowerCase().replace(/[^a-z0-9]/g, ''));
            }
          }
        }
        const fromSource = findFromTag(4);
        if (!isSilent && fromSource) {
          const actor = this.formatActor(parts[2]);
          const itemZh = translateItemName(parts[3]);
          const fromKey = normalizeLogKey(fromSource);
          if (fromKey === 'frisk') {
            pushLog(`察觉到 ${actor} 携带着「${itemZh}」！`, 'info');
          } else if (fromKey === 'thief' || fromKey === 'covet' || fromKey === 'pickpocket' || fromKey === 'magician') {
            pushLog(`${actor} 夺取了「${itemZh}」！`, 'status');
          } else if (fromKey === 'harvest' || fromKey === 'recycle') {
            pushLog(`${actor} 找回了「${itemZh}」！`, 'status');
          }
        }
      } else if (cmd === '-enditem' && parts[2] && parts[3]) {
        const actor = this.formatActor(parts[2]);
        const itemZh = translateItemName(parts[3]);
        const fromSource = findFromTag(4);
        const fromKey = normalizeLogKey(fromSource);
        const wasEaten = parts.slice(4).some((p) => p.includes('[eat]'));
        if (!isSilent) {
          if (fromKey === 'knockoff') {
            pushLog(`${actor} 的「${itemZh}」被打落了！`, 'status');
          } else if (fromKey === 'incinerate') {
            pushLog(`${actor} 的「${itemZh}」被烧毁了！`, 'status');
          } else if (fromKey === 'corrosivegas') {
            pushLog(`${actor} 的「${itemZh}」被腐蚀融化了！`, 'status');
          } else if (wasEaten) {
            pushLog(`${actor} 吃下了「${itemZh}」！`, 'status');
          } else {
            pushLog(`${actor} 消耗了携带道具「${itemZh}」！`, 'status');
          }
        }
        // Track truly consumed berries (not Tricked/Knocked-off/shuffled berries!) (D13)
        if (parts[2].startsWith('p1')) {
          const itemRaw = parts[3].trim();
          const itemKey = itemRaw.toLowerCase().replace(/[^a-z0-9]/g, '');
          const dexIt = Dex.items.get(itemRaw);
          const isBerryItem = Boolean(dexIt.isBerry || itemKey.endsWith('berry'));
          const wasKnocked = parts.slice(4).some((p) => p.includes('Knock Off') || p.includes('Incinerate') || p.includes('Corrosive Gas'));
          if (isBerryItem && (wasEaten || !wasKnocked)) {
            const simMon = this.resolveSimPokemonByIdent(parts[2]);
            const src = simMon ? this.p1SimToMon.get(simMon) : undefined;
            if (src) this.eatenBerryUids.add(src.uid);
          }
        }
      } else if (cmd === '-heal' && parts[2]) {
        if (!isSilent) {
          const actor = this.formatActor(parts[2]);
          const fromSource = findFromTag(4);
          const fromKey = normalizeLogKey(fromSource);
          if (fromSource?.includes('item:')) {
            const itemRaw = fromSource.split('item:')[1]?.trim();
            pushLog(`${actor} 通过「${translateItemName(itemRaw)}」回复了体力！`, 'status');
          } else if (fromSource?.includes('ability:')) {
            const abRaw = fromSource.split('ability:')[1]?.trim() ?? '';
            pushLog(`${actor} 通过特性【${getAbilityZh(abRaw, abRaw)}】回复了体力！`, 'status');
          } else if (fromKey === 'drain') {
            pushLog(`${actor} 吸取对手的体力并回复了体力！`, 'status');
          } else if (fromKey === 'grassyterrain') {
            pushLog(`${actor} 通过青草场地回复了体力！`, 'status');
          } else if (fromKey === 'aquaring') {
            pushLog(`${actor} 通过水流环回复了体力！`, 'status');
          } else if (fromKey === 'ingrain') {
            pushLog(`${actor} 通过扎根回复了体力！`, 'status');
          } else if (fromKey === 'leechseed') {
            pushLog(`${actor} 通过寄生种子回复了体力！`, 'status');
          } else if (fromKey === 'wish') {
            pushLog(`${actor} 的祈愿生效，回复了体力！`, 'status');
          } else if (fromKey === 'lunardance' || fromKey === 'healingwish') {
            pushLog(`${actor} 接受了祝福，体力完全恢复！`, 'status');
          } else {
            pushLog(`${actor} 回复了体力！`, 'status');
          }
        }
      } else if (cmd === '-mega' && parts[2]) {
        const actor = this.formatActor(parts[2]);
        const simMon = this.resolveSimPokemonByIdent(parts[2]);
        if (parts[2].startsWith('p1')) {
          if (simMon) this.playerUsedGimmickSims.add(simMon);
          this.consumePlayerGimmickCharge('mega');
        } else {
          this.enemyUsedMega = true;
          if (simMon) this.enemyUsedGimmickSims.add(simMon);
        }
        pushLog(`🧬 ${actor} 触发了超级进化！`, 'status');
      } else if (cmd === '-primal' && parts[2]) {
        const actor = this.formatActor(parts[2]);
        const simMon = this.resolveSimPokemonByIdent(parts[2]);
        if (simMon) {
          if (parts[2].startsWith('p1')) {
            this.playerUsedGimmickSims.add(simMon);
          } else {
            this.enemyUsedGimmickSims.add(simMon);
          }
        }
        pushLog(`🌋 ${actor} 触发了原始回归！`, 'status');
      } else if (cmd === '-burst' && parts[2]) {
        const actor = this.formatActor(parts[2]);
        const simMon = this.resolveSimPokemonByIdent(parts[2]);
        if (parts[2].startsWith('p1')) {
          if (simMon) this.playerUsedGimmickSims.add(simMon);
          if (this.enabledBattleGimmicks.includes('mega') && this.isPlayerGimmickCharged('mega')) {
            this.consumePlayerGimmickCharge('mega');
          } else if (this.enabledBattleGimmicks.includes('zmove') && this.isPlayerGimmickCharged('zmove')) {
            this.consumePlayerGimmickCharge('zmove');
            // When Ultra Burst consumed the Z-Move charge (Z-only or depleted Mega), allow Ultra Necrozma
            // to still unleash its 1 signature Z-Move (Light That Burns the Sky) in this same battle.
            if (simMon) this.ultraBurstBonusZSim = simMon;
          }
        } else {
          if (simMon) this.enemyUsedGimmickSims.add(simMon);
          if (this.enemyEnabledBattleGimmicks.includes('mega') && !this.enemyUsedMega) {
            this.enemyUsedMega = true;
          } else if (this.enemyEnabledBattleGimmicks.includes('zmove') && !this.enemyUsedZMove) {
            this.enemyUsedZMove = true;
            if (simMon) this.enemyUltraBurstBonusZSim = simMon;
          }
        }
        pushLog(`✨ ${actor} 触发了究极爆发！`, 'status');
      } else if (cmd === '-terastallize' && parts[2] && parts[3]) {
        const actor = this.formatActor(parts[2]);
        const simMon = this.resolveSimPokemonByIdent(parts[2]);
        const teraType = parts[3].trim();
        rememberForm(parts[2], { terastallizedType: teraType });
        if (simMon) {
          if (!this.teraMap.has(simMon)) {
            this.teraMap.set(simMon, { teraType, originalTypes: [...simMon.baseSpecies.types] });
          }
          if (parts[2].startsWith('p1')) {
            const src = this.p1SimToMon.get(simMon);
            this.playerTeraMonUid = src?.uid ?? simMon.name;
            this.playerUsedGimmickSims.add(simMon);
            this.consumePlayerGimmickCharge('tera');
          } else {
            this.enemyUsedTera = true;
            this.enemyUsedGimmickSims.add(simMon);
          }
        }
        pushLog(`💎 ${actor} 太晶化为【${getTypeZh(teraType)}】属性！`, 'status');
      } else if (cmd === '-zpower' && parts[2]) {
        const actor = this.formatActor(parts[2]);
        const simMon = this.resolveSimPokemonByIdent(parts[2]);
        if (parts[2].startsWith('p1')) {
          if (simMon) this.playerUsedGimmickSims.add(simMon);
          if (simMon && this.ultraBurstBonusZSim === simMon) {
            this.ultraBurstBonusZSim = null;
          } else {
            this.consumePlayerGimmickCharge('zmove');
          }
        } else {
          if (simMon) this.enemyUsedGimmickSims.add(simMon);
          if (simMon && this.enemyUltraBurstBonusZSim === simMon) {
            this.enemyUltraBurstBonusZSim = null;
          } else {
            this.enemyUsedZMove = true;
          }
        }
        pushLog(`⚡ ${actor} 释放了全力 Z 力量！`, 'status');
      } else if (cmd === '-zbroken' && parts[2]) {
        pushLog(`${this.formatActor(parts[2])} 没能完全守住 Z 招式的威力！`, 'damage');
      } else if (cmd === 'faint') {
        const actor = this.formatActor(parts[2]);
        pushLog(`${actor} 倒下了！`, 'damage');
        if (!isInitialEntry && activeMoveEvent && i !== skipMoveHitLineIdx) {
          const t = parseIdentTarget(parts[2]);
          if (t) {
            // Recoil, poison or hazards can cause a faint after a move. Do not
            // turn those into a second direct hit on the move's last target.
            const uid = uidFor(parts[2]);
            const hit = activeMoveEvent.hits?.find(h => h.side === t.side && h.slot === t.slot && h.uid === uid);
            if (hit?.hpAfter === 0) hit.fainted = true;
            else if (!this.turnCues.some(c => c.kind === 'hp' && c.uid === uid && c.hp === 0)) {
              rememberHealth(parts[2], '0 fnt');
            }
          }
        }
      } else if (cmd === 'switch' || cmd === 'drag') {
        const simMon = this.resolveSimPokemonByIdent(parts[2]);
        const detailsSpecies = (parts[3] ?? '').split(',')[0]?.trim() ?? '';
        if (simMon && parts[2]?.startsWith('p2') && detailsSpecies) {
          const cleanDet = detailsSpecies.toLowerCase().replace(/[^a-z0-9]/g, '');
          const cleanReal = simMon.species.id.toLowerCase().replace(/[^a-z0-9]/g, '');
          if (cleanDet && cleanDet !== cleanReal) {
            this.activeIllusionSpecies.set(simMon, detailsSpecies);
          } else {
            this.activeIllusionSpecies.delete(simMon);
          }
        }
        if (!isInitialEntry) {
          const target = parseIdentTarget(parts[2]);
          const health = readHealth(parts[4]);
          const key = parts[2].slice(0, 3);
          const entrant = entries.get(key) === i ? finalOccupant(parts[2]) ?? simMon : simMon;
          if (entrant) occupants.set(key, entrant);
          const appearance = visibleSpecies(detailsSpecies);
          if (target && health && entrant && appearance) {
            const src = (target.side === 'enemy' ? this.p2SimToMon : this.p1SimToMon).get(entrant);
            const level = src?.level ?? entrant.level;
            this.turnCues.push({
              kind: 'entry', beforeMove: this.lastTurnMoves.length, ...target,
              // Never read end-of-turn boosts, ailments, item loss or future
              // changes of form into the entry frame.
              mon: {
                ...appearance, uid: src?.uid ?? entrant.name, level,
                prevLevelExp: expForLevel(level), exp: src?.exp ?? expForLevel(level),
                nextLevelExp: src?.nextLevelExp ?? expForLevel(level + 1),
                hp: health.hp, maxHp: health.maxHp ?? entrant.maxhp,
                status: parts[4].trim().split(/\s+/)[1] ?? '', fainted: health.hp === 0,
                shiny: parts[3]?.includes(', shiny') ?? false, boosts: {},
              },
            });
          }
          const actor = this.formatActor(parts[2]);
          const isShinySwitch = Boolean(parts[3]?.includes(', shiny'));
          if (cmd === 'drag') {
            pushLog(
              isShinySwitch ? `✨ 闪光 ${actor} 被强行拖上场了！` : `${actor} 被强行拖上场了！`,
              isShinySwitch ? 'capture' : 'info'
            );
          } else {
            pushLog(
              isShinySwitch ? `✨ 闪光 ${actor} 上场了！` : `${actor} 上场了！`,
              isShinySwitch ? 'capture' : 'info'
            );
          }
        }
      }
    }
  }

  private formatActor(ident?: string): string {
    if (!ident) return '宝可梦';
    const isPlayer = ident.startsWith('p1');
    const simMon = this.resolveSimPokemonByIdent(ident);
    if (!isPlayer && simMon) {
      const disguisedSpecies = this.activeIllusionSpecies.get(simMon);
      if (disguisedSpecies) {
        return `敌方 ${getSpeciesZh(disguisedSpecies, disguisedSpecies)}`;
      }
    }
    const rawName = ident.split(': ')[1] ?? ident;
    const useSimSpecies = Boolean(simMon && !this.isSimTransformed(simMon));
    const speciesKey = useSimSpecies ? simMon!.species.id : rawName;
    const zhName = getSpeciesZh(speciesKey, getSpeciesZh(rawName, rawName));
    return isPlayer ? `我方 ${zhName}` : `敌方 ${zhName}`;
  }

  private syncAndCheckEnemyDefeats() {
    for (const simMon of this.battle.p1.pokemon) {
      const dst = this.p1SimToMon.get(simMon);
      if (!simMon || !dst) continue;

      const volatiles = simMon.volatiles as Record<string, unknown> | undefined;
      const isDynamaxed = Boolean(volatiles?.dynamax);
      const isTransformed = this.isSimTransformed(simMon);
      const baseDexSp = Dex.species.get(dst.speciesId);
      const effBaseStats = getEffectiveSpeciesBaseStats(dst.speciesId, Boolean(this.config.patchMode));
      const trueBaseMaxHp = baseDexSp.exists
        ? calcMaxHp(effBaseStats.hp, dst.ivs.hp, dst.evs.hp, dst.level)
        : ((simMon as unknown as { baseMaxhp?: number }).baseMaxhp ?? simMon.maxhp);

      dst.maxHp = trueBaseMaxHp;
      if (simMon.fainted) {
        dst.currentHp = 0;
        dst.status = '';
        if (!this.preBattleFaintedSims.has(simMon)) {
          this.faintedPlayerSimsThisBattle.add(simMon);
        }
      } else {
        // Once actually revived (item or Revival Blessing), a subsequent KO
        // is new this battle. Keep the per-battle set intact across revivals.
        if (simMon.hp > 0) this.preBattleFaintedSims.delete(simMon);
        // Restore true base-form HP ratio if Dynamaxed, Zygarde-Complete, or Terapagos-Terastal/Stellar! (D14)
        dst.currentHp =
          (isDynamaxed || simMon.maxhp !== trueBaseMaxHp) && simMon.maxhp > 0
            ? Math.max(1, Math.min(trueBaseMaxHp, Math.round((simMon.hp / simMon.maxhp) * trueBaseMaxHp)))
            : Math.max(0, Math.min(trueBaseMaxHp, simMon.hp));
        // Authentic GBA: Badly Poisoned ('tox') reverts to regular Poison ('psn') once battle ends; never leak 'fnt' onto living mon!
        const rawSt = String(simMon.status || '');
        dst.status = rawSt === 'fnt' ? '' : rawSt === 'tox' && this.outcome !== 'ONGOING' ? 'psn' : rawSt;
      }

      if (simMon.item) {
        const liveItem = Dex.items.get(simMon.item);
        dst.item = liveItem.exists ? liveItem.name : String(simMon.item);
      } else {
        dst.item = '';
      }

      if (!isTransformed) {
        // Guard against Mimic / Sketch temporary move slot PP overflow (D23)
        const baseSlots = (simMon as unknown as { baseMoveSlots?: typeof simMon.moveSlots }).baseMoveSlots;
        for (let mIdx = 0; mIdx < dst.moves.length; mIdx++) {
          const dstMv = dst.moves[mIdx];
          const liveSlot = simMon.moveSlots[mIdx];
          if (liveSlot && liveSlot.id === dstMv.id) {
            dstMv.pp = Math.max(0, Math.min(dstMv.maxPp, liveSlot.pp));
          } else if (baseSlots?.[mIdx] && baseSlots[mIdx].id === dstMv.id) {
            dstMv.pp = Math.max(0, Math.min(dstMv.maxPp, baseSlots[mIdx].pp));
          }
        }
      }
    }

    for (const enemySim of this.battle.p2.pokemon) {
      if (enemySim.fainted && !this.awardedEnemySims.has(enemySim)) {
        this.awardedEnemySims.add(enemySim);
        const species = Dex.species.get(enemySim.species.id);
        const rawExp = calculateDefeatExp(enemySim.level, species.bst || 300, this.config.kind !== 'WILD');
        const expMult = this.config.cardExpMult ?? 1.0;
        const exp = Math.round(rawExp * expMult);
        let maxExpAwardedForKo = 0;

        const activeRecipients = this.doubles
          ? [this.getActivePlayerMonInstance(0), this.getActivePlayerMonInstance(1)].filter(
              (m): m is RogueMonInstance => Boolean(m && m.currentHp > 0)
            )
          : [this.getActivePlayerMonInstance(0)].filter((m): m is RogueMonInstance =>
              Boolean(m && m.currentHp > 0)
            );
        const recipients = this.config.expAll
          ? this.playerParty.filter((m) => m.currentHp > 0)
          : activeRecipients;

        const softCap = this.config.softLevelCap ?? this.config.levelCap;
        const allowOverLevel = Boolean(this.config.overLevel);

        for (const rec of recipients) {
          const prevMaxHp = rec.maxHp;
          const res = applyExpGain(rec, exp, this.config.levelCap, {
            softLevelCap: softCap,
            overLevel: allowOverLevel,
            expMult,
            patchMode: Boolean(this.config.patchMode),
          });
          // Sync mid-battle level-up HP, level & live combat stats cleanly
          // (preserving Zygarde-Complete / Terapagos form HP, while keeping transformed Ditto's true base HP & copied combat stats!) (D14, D23)
          if (res.leveledUp) {
            const simP = this.p1MonToSim.get(rec);
            if (simP && !simP.fainted) {
              const hpGain = Math.max(0, rec.maxHp - prevMaxHp);
              const simIsDmax = Boolean((simP.volatiles as Record<string, unknown>)?.dynamax);
              const simIsTransformed = this.isSimTransformed(simP);
              const simMutable = simP as unknown as {
                level: number;
                baseMaxhp?: number;
                storedStats?: Record<string, number>;
                baseStoredStats?: Record<string, number>;
              };
              const baseSp = Dex.species.get(rec.speciesId);
              const statSourceSp = simIsTransformed && baseSp.exists ? baseSp : simP.species;
              const liveBaseStats = getEffectiveSpeciesBaseStats(statSourceSp.id, Boolean(this.config.patchMode));
              const liveFormMaxHp = calcMaxHp(liveBaseStats.hp, rec.ivs.hp, rec.evs.hp, rec.level);
              simMutable.level = rec.level;
              simMutable.baseMaxhp = liveFormMaxHp;
              simP.maxhp = simIsDmax ? liveFormMaxHp * 2 : liveFormMaxHp;
              simP.hp = Math.min(simP.maxhp, simP.hp + (simIsDmax ? hpGain * 2 : hpGain));
              const nat = Dex.natures.get(rec.nature);
              const statKeys: Array<'atk' | 'def' | 'spa' | 'spd' | 'spe'> = ['atk', 'def', 'spa', 'spd', 'spe'];
              for (const sk of statKeys) {
                const rawStat = Math.floor(((2 * liveBaseStats[sk] + rec.ivs[sk] + Math.floor(rec.evs[sk] / 4)) * rec.level) / 100) + 5;
                const mult = nat.plus === sk ? 1.1 : nat.minus === sk ? 0.9 : 1;
                const computed = Math.max(1, Math.floor(rawStat * mult));
                if (simMutable.baseStoredStats) simMutable.baseStoredStats[sk] = computed;
                // Transformed mons retain their copied target's combat stats until switching out
                if (!simIsTransformed && simMutable.storedStats) simMutable.storedStats[sk] = computed;
              }
            }
          }
          if (res.expGained > maxExpAwardedForKo) {
            maxExpAwardedForKo = res.expGained;
          }
        }
        this.expGainedTotal += maxExpAwardedForKo;
      }
    }

    // Authentic GBA in-run Shed Skin / Torment / Crit charm & curse turn tick
    if (this.outcome === 'ONGOING' && !this.battle.ended) {
      this.applyActiveCharmCurseVolatiles(true);
    }

    if (this.battle.ended && this.outcome === 'ONGOING') {
      if (this.battle.winner === 'Player') {
        this.outcome = 'WIN';
        const stage = Math.max(0, this.config.stage ?? 0);
        const baseMoney =
          this.config.kind === 'BOSS'
            ? 1100 + stage * 160
            : this.config.kind === 'TRAINER'
              ? 350 + stage * 55
              : 70 + stage * 15;
        // Authentic GBA: Curses give 0% bounty bonus; Amulet Coin doubles Trainer/Boss prize money even if Knocked Off mid-battle! (D22)
        const hasAmuletCoin =
          this.config.kind !== 'WILD' &&
          (this.playerParty.some((m) => m.item.toLowerCase().replace(/[^a-z0-9]/g, '') === 'amuletcoin') ||
            Array.from(this.initialHeldItems.values()).some((it) => it.toLowerCase().replace(/[^a-z0-9]/g, '') === 'amuletcoin'));
        const cardBountyMult = this.config.kind !== 'WILD' ? (this.config.trainerBountyMult ?? 1.0) : 1.0;
        this.moneyReward = Math.round(baseMoney * (hasAmuletCoin ? 2 : 1) * cardBountyMult);
        this.appendLog(
          hasAmuletCoin
            ? `战斗胜利！护符金币生效，获得双倍赏金 ₽${this.moneyReward}！`
            : `战斗胜利！获得赏金 ₽${this.moneyReward}。`,
          'system'
        );
      } else {
        this.outcome = 'LOSE';
        this.appendLog('你眼前一黑… 全部宝可梦都失去了战斗能力。', 'system');
      }
    }
  }

  private applyActiveCharmCurseVolatiles(isTurnTick: boolean) {
    const charms = this.config.activeCharms ?? [];
    const curses = this.config.activeCurses ?? [];
    const countOf = (arr: string[], id: string) => arr.filter((x) => x === id).length;

    const p1Actives = this.battle.p1.active.filter((p): p is SimPokemon => Boolean(p && !p.fainted));
    const p2Actives = this.battle.p2.active.filter((p): p is SimPokemon => Boolean(p && !p.fainted));

    if (charms.includes('charm_torment')) {
      for (const p of p2Actives) if (!p.volatiles?.torment) p.addVolatile('torment' as never);
    }
    if (curses.includes('curse_torment')) {
      for (const p of p1Actives) if (!p.volatiles?.torment) p.addVolatile('torment' as never);
    }

    if (isTurnTick) {
      const p1ShedStacks = countOf(charms, 'charm_shed_skin');
      if (p1ShedStacks > 0) {
        const prob = Math.min(0.9, p1ShedStacks * 0.25);
        for (const p of p1Actives) {
          if (p.status && this.battleRng() < prob) {
            p.clearStatus();
            this.appendLog(`【蜕皮护符】${getSpeciesZh(p.species.id, p.name)} 的异常状态解除了！`, 'status');
          }
        }
      }
      const p2ShedStacks = countOf(curses, 'curse_shed_skin');
      if (p2ShedStacks > 0) {
        const prob = Math.min(0.9, p2ShedStacks * 0.15);
        for (const p of p2Actives) {
          if (p.status && this.battleRng() < prob) {
            p.clearStatus();
            this.appendLog(`【蜕皮诅咒】敌方 ${getSpeciesZh(p.species.id, p.name)} 的异常状态解除了！`, 'status');
          }
        }
      }
    }
  }

  private getActivePlayerMonInstance(slotIdx = 0): RogueMonInstance | null {
    const active = this.battle.p1.active[slotIdx];
    if (!active) return null;
    return this.p1SimToMon.get(active) ?? null;
  }

  private getEnemyAllowedGimmicks(): BattleGimmickId[] {
    if (!this.isEnemyGimmickEligible()) return [];
    const hasUltraBonusZ = Boolean(
      this.enemyUltraBurstBonusZSim &&
        !this.enemyUltraBurstBonusZSim.fainted &&
        this.isUltraNecrozmaSignatureZ(this.enemyUltraBurstBonusZSim)
    );
    return this.enemyEnabledBattleGimmicks.filter((g) => {
      if (g === 'mega' && this.enemyUsedMega) return false;
      if (g === 'zmove' && this.enemyUsedZMove && !hasUltraBonusZ) return false;
      if (g === 'dynamax' && this.enemyDynamaxUsed) return false;
      if (g === 'tera' && this.enemyUsedTera) return false;
      return true;
    });
  }

  /**
   * Session-boundary guard enforcing exact player-parity gimmick rules on enemy choices:
   * - Key-battle + enemyGimmicksEnabled eligibility gate
   * - Strict 1-gimmick-per-Pokémon (`enemyUsedGimmickSims`, canonical Ultra Necrozma Z exception only)
   * - Strict 1-use-per-gimmick per battle & no same-gimmick Doubles collision
   * - Clean Gen 9 Dynamax volatile activation & base-move target recovery if a gimmick token is stripped
   */
  private sanitizeAndPrepareEnemyChoice(p2Choice: string): string {
    const p2ActiveReq = (
      this.battle.p2.activeRequest as
        | {
            active?: Array<{
              moves?: Array<{ id: string; target?: string }>;
              canMegaEvo?: boolean;
              canUltraBurst?: boolean;
              canZMove?: Array<{ move: string; target?: string } | null>;
              canTerastallize?: string;
            } | null>;
          }
        | undefined
    )?.active;

    const eligible = this.isEnemyGimmickEligible();
    let turnMegaUsed = false;
    let turnZUsed = false;
    let turnDmaxUsed = false;
    let turnTeraUsed = false;

    const tokens = p2Choice.split(',').map((t) => t.trim());
    const stripGimmick = (tok: string, slotIdx: number): string => {
      const noSuffix = tok.replace(/\s+(mega|ultra|zmove|dynamax|terastallize)\b/i, '').trim();
      const mvMatch = /^move\s+(\d+)(?:\s+([+-]\d+))?$/i.exec(noSuffix);
      if (mvMatch && mvMatch[2] && this.doubles) {
        const mvIdx = Number(mvMatch[1]) - 1;
        const reqMv = p2ActiveReq?.[slotIdx]?.moves?.[mvIdx];
        const baseTarget = reqMv?.target ?? (reqMv?.id ? Dex.moves.get(reqMv.id).target : undefined);
        if (baseTarget && !moveNeedsTarget(baseTarget)) {
          return `move ${mvMatch[1]}`;
        }
      }
      return noSuffix;
    };

    const rewritten = tokens.map((tok, slotIdx) => {
      const m = /\s+(mega|ultra|zmove|dynamax|terastallize)\b/i.exec(tok);
      if (!m) return tok;
      const rawKind = m[1].toLowerCase();
      const foeSim = this.battle.p2.active[slotIdx];
      const slotReq = p2ActiveReq?.[slotIdx];
      if (!eligible || !foeSim || foeSim.fainted) {
        return stripGimmick(tok, slotIdx);
      }

      const allowUltraNecroZ = rawKind === 'zmove' && this.isUltraNecrozmaSignatureZ(foeSim);
      if (this.enemyUsedGimmickSims.has(foeSim) && !allowUltraNecroZ) {
        return stripGimmick(tok, slotIdx);
      }

      if (rawKind === 'mega') {
        if (
          this.enemyEnabledBattleGimmicks.includes('mega') &&
          !this.enemyUsedMega &&
          !turnMegaUsed &&
          Boolean(slotReq?.canMegaEvo)
        ) {
          turnMegaUsed = true;
          return tok;
        }
        return stripGimmick(tok, slotIdx);
      }

      if (rawKind === 'ultra') {
        const megaCanFund =
          this.enemyEnabledBattleGimmicks.includes('mega') && !this.enemyUsedMega && !turnMegaUsed;
        const zCanFund =
          this.enemyEnabledBattleGimmicks.includes('zmove') && !this.enemyUsedZMove && !turnZUsed;
        if (Boolean(slotReq?.canUltraBurst) && (megaCanFund || zCanFund)) {
          if (megaCanFund) turnMegaUsed = true;
          else turnZUsed = true;
          return tok;
        }
        return stripGimmick(tok, slotIdx);
      }

      if (rawKind === 'zmove') {
        const mvMatch = /^move\s+(\d+)/i.exec(tok);
        const mvSlot = mvMatch ? Number(mvMatch[1]) : 0;
        const hasBonusZ = allowUltraNecroZ && this.enemyUltraBurstBonusZSim === foeSim;
        const hasRegularZ = !this.enemyUsedZMove;
        if (
          this.enemyEnabledBattleGimmicks.includes('zmove') &&
          !turnZUsed &&
          (hasRegularZ || hasBonusZ) &&
          mvSlot >= 1 &&
          Boolean(slotReq?.canZMove?.[mvSlot - 1])
        ) {
          turnZUsed = true;
          return tok;
        }
        return stripGimmick(tok, slotIdx);
      }

      if (rawKind === 'dynamax') {
        if (!turnDmaxUsed && this.canSimDynamax('p2', foeSim)) {
          if (this.activateSimDynamax('p2', foeSim)) {
            turnDmaxUsed = true;
            return tok.replace(/\s+dynamax\b/i, '').trim();
          }
        }
        return stripGimmick(tok, slotIdx);
      }

      if (rawKind === 'terastallize') {
        const canTera =
          this.enemyEnabledBattleGimmicks.includes('tera') &&
          !this.enemyUsedTera &&
          !turnTeraUsed &&
          !isMegaSpecies(foeSim.species) &&
          !isPrimalSpecies(foeSim.species) &&
          !(foeSim.volatiles as Record<string, unknown>)?.dynamax &&
          !(foeSim as unknown as { terastallized?: string }).terastallized &&
          (this.battle.gen >= 9 ? Boolean(slotReq?.canTerastallize) : true);
        if (canTera) {
          turnTeraUsed = true;
          if (slotReq?.canTerastallize) {
            return tok;
          }
          const src = this.p2SimToMon.get(foeSim);
          const teraType = src?.teraType || foeSim.getTypes()[0] || 'Normal';
          this.applyTerastallize('p2', foeSim, teraType);
          return stripGimmick(tok, slotIdx);
        }
        return stripGimmick(tok, slotIdx);
      }

      return stripGimmick(tok, slotIdx);
    });

    return rewritten.join(', ');
  }

  private isPlayerMonTrappedForWildRun(slotIdx: number): boolean {
    const req = this.battle.p1.activeRequest as
      | { active?: Array<{ trapped?: boolean; maybeTrapped?: boolean } | null> }
      | undefined;
    const activeSim = this.battle.p1.active[slotIdx] ?? this.battle.p1.active[0];
    if (!activeSim || activeSim.fainted) return false;
    // Ghost types, Run Away, Smoke Ball & Shed Shell always escape wild encounters (authentic Gen 6+/GBA)
    const activeTypes = activeSim.getTypes();
    if (activeTypes.includes('Ghost')) return false;
    const ab = (activeSim.ability || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const item = (activeSim.item || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const srcMon = this.p1SimToMon.get(activeSim);
    const srcItem = (srcMon?.item || (srcMon ? this.battleStartHeldItems.get(srcMon.uid) : '') || '')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '');
    if (ab === 'runaway' || item === 'smokeball' || srcItem === 'smokeball' || item === 'shedshell') return false;
    const slotReq = req?.active?.[slotIdx];
    if (slotReq?.trapped || slotReq?.maybeTrapped) return true;
    const vol = (activeSim.volatiles ?? {}) as Record<string, unknown>;
    if (vol.trapped || vol.partiallytrapped || vol.ingrain || vol.noretreat || vol.octolock || vol.jawlock) {
      return true;
    }
    // In 1-mon parties, Showdown omits slotReq.trapped because there is no bench to switch to — check opposing trapping abilities directly!
    const isGrounded =
      typeof activeSim.isGrounded === 'function'
        ? Boolean(activeSim.isGrounded())
        : !activeTypes.includes('Flying') && ab !== 'levitate' && item !== 'airballoon';
    for (const foe of this.battle.p2.active) {
      if (!foe || foe.fainted) continue;
      const foeAb = (foe.ability || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      if (foeAb === 'shadowtag' && ab !== 'shadowtag') return true;
      if (foeAb === 'arenatrap' && isGrounded) return true;
      if (foeAb === 'magnetpull' && activeTypes.includes('Steel')) return true;
    }
    return false;
  }

  private getEnemyFailureTargetSig(): string {
    const p1Sig = this.battle.p1.active
      .map((p, idx) => {
        if (!p || p.fainted) return 'fnt';
        const hasFm = Boolean(
          (this.battle.p1 as unknown as { slotConditions?: Array<Record<string, unknown>> }).slotConditions?.[idx]?.futuremove
        );
        const tera = String((p as unknown as { terastallized?: string }).terastallized || '');
        const uid = this.p1SimToMon.get(p)?.uid ?? `p1:${this.battle.p1.pokemon.indexOf(p)}`;
        const seen = this.playerIntelTracker.getRecord(uid);
        const species = p.illusion?.species.id ?? p.species.id;
        return `${species}:${p.status || ''}:${seen?.item ?? ''}:${tera}:${seen?.ability ?? ''}:${hasFm ? 1 : 0}`;
      })
      .join('|');
    const w = String(this.battle.field?.weather || '');
    const t = String(this.battle.field?.terrain || '');
    return `${p1Sig}@${w}/${t}`;
  }

  public getSerializableHookConfig() {
    return {
      activeCharms: this.config.activeCharms,
      activeCurses: this.config.activeCurses,
      teraEnabled:
        this.enabledBattleGimmicks.includes('tera') || this.enemyEnabledBattleGimmicks.includes('tera'),
      teraBySideIndex: serializeTeraMap(this.battle, this.teraMap),
      patchMode: Boolean(this.config.patchMode),
      frostbiteBySideIndex: serializeFrostbiteSet(this.battle),
    };
  }

  private getFailedMoveIdsByEnemySlot(): Array<Set<string>> {
    const curSig = this.getEnemyFailureTargetSig();
    return this.battle.p2.active.map((sim) => {
      const out = new Set<string>();
      if (!sim || sim.fainted) return out;
      const map = this.enemyFailedMoves.get(sim);
      if (!map) return out;
      for (const [mvId, info] of map.entries()) {
        if (info.sig === curSig && this.battle.turn - info.turn <= 4) {
          out.add(mvId);
        } else {
          map.delete(mvId);
        }
      }
      return out;
    });
  }

  private executeEnemyFreeTurn() {
    if (this.outcome !== 'ONGOING' || this.battle.ended) return;
    const livingEnemies = this.battle.p2.active.filter((p) => p && !p.fainted);
    if (livingEnemies.length === 0) return;

    const enemyChoiceStr = this.chooseLocalEnemyAction('free');
    const enemyTokens = enemyChoiceStr.split(',').map((s) => s.trim());
    const p2ActiveReq = (
      this.battle.p2.activeRequest as
        | { active?: Array<{ moves?: Array<{ id: string }> } | null> }
        | undefined
    )?.active;

    for (let idx = 0; idx < this.battle.p2.active.length; idx++) {
      const enemyActive = this.battle.p2.active[idx];
      if (!enemyActive || enemyActive.fainted) continue;
      const livingPlayers = this.battle.p1.active.filter((p) => p && !p.fainted);
      if (livingPlayers.length === 0) break;

      const token = enemyTokens[idx] ?? enemyTokens[0] ?? 'move 1';
      // Honor enemy AI switch decisions on free turns instead of falling back to move 1
      const switchMatch = /^switch\s+(\d+)/.exec(token);
      if (switchMatch) {
        const targetPos = Number(switchMatch[1]) - 1;
        const benchMon = this.battle.p2.pokemon[targetPos];
        if (benchMon && !benchMon.fainted && !benchMon.isActive) {
          try {
            this.battle.actions.switchIn(benchMon, idx);
            while (this.battle.queue.peek()?.choice === 'runSwitch') {
              const nextSwitch = this.battle.queue.shift() as { pokemon?: SimPokemon } | undefined;
              if (nextSwitch?.pokemon) {
                this.battle.actions.runSwitch(nextSwitch.pokemon);
              }
            }
            this.battle.resolveFaints();
            this.battle.checkFainted();
          } catch {
            // fallback to move if switchIn fails
          }
          continue;
        }
      }

      const cleanToken = token.replace(/\s+(mega|ultra|zmove|dynamax|terastallize)$/i, '').trim();
      const moveAndTargetMatch = /^move\s+(\d+)(?:\s+([+-]\d+))?/.exec(cleanToken);
      const moveIdx = moveAndTargetMatch ? Number(moveAndTargetMatch[1]) - 1 : 0;

      // Resolve actual requested move (honors Recharge, locked 2-turn moves & Struggle!) (D4)
      const reqMoveId = p2ActiveReq?.[idx]?.moves?.[moveIdx]?.id;
      if (reqMoveId === 'recharge') {
        const enemyZh = getSpeciesZh(enemyActive.species.id, enemyActive.name);
        this.appendLog(`敌方 ${enemyZh} 因反作用力无法动弹！`, 'status');
        continue;
      }
      const isStruggleMove = reqMoveId === 'struggle';
      const slot = isStruggleMove
        ? undefined
        : (reqMoveId ? enemyActive.moveSlots.find((s) => s.id === reqMoveId) : undefined) ??
          enemyActive.moveSlots[moveIdx] ??
          enemyActive.moveSlots[0];
      const moveId = isStruggleMove ? 'struggle' : (reqMoveId || slot?.id);
      if (!moveId) continue;

      // Strictly parse explicit signed target (+1/+2 for player, -1/-2 for enemy ally!) (D4)
      let resolvedTarget: SimPokemon = livingPlayers[0];
      if (moveAndTargetMatch?.[2]) {
        const signedTarget = Number(moveAndTargetMatch[2]);
        if (signedTarget < 0) {
          const allySlotIdx = Math.abs(signedTarget) - 1;
          const ally = this.battle.p2.active[allySlotIdx];
          if (ally && !ally.fainted) resolvedTarget = ally;
        } else if (signedTarget > 0) {
          const foeSlotIdx = signedTarget - 1;
          const foe = this.battle.p1.active[foeSlotIdx];
          if (foe && !foe.fainted) resolvedTarget = foe;
        }
      }

      const move = this.battle.dex.getActiveMove(moveId);
      // Respect Sleep / Freeze / Paralysis / Flinch / Confusion via Showdown BeforeMove event
      const logLenBefore = this.battle.log.length;
      const canAct = this.battle.runEvent('BeforeMove', enemyActive, resolvedTarget, move);
      if (!canAct) {
        const emittedCant = this.battle.log
          .slice(logLenBefore)
          .some((l) => l.startsWith('|cant|'));
        if (!emittedCant) {
          const enemyZh = getSpeciesZh(enemyActive.species.id, enemyActive.name);
          this.appendLog(`敌方 ${enemyZh} 因异常状态无法行动！`, 'status');
        }
        continue;
      }

      if (slot && typeof slot.pp === 'number' && slot.pp > 0) {
        slot.pp -= 1;
      }
      this.battle.actions.useMove(move, enemyActive, { target: resolvedTarget });
      this.battle.resolveFaints();
      this.battle.checkFainted();
      if (this.battle.ended) break;
    }

    // Run end-of-turn Residual effects (weather, Leftovers, burn/poison, screen/terrain timers)
    if (!this.battle.ended) {
      try {
        const b = this.battle as unknown as {
          fieldEvent?: (eventid: string) => void;
          eachEvent?: (eventid: string) => void;
        };
        if (typeof b.fieldEvent === 'function') b.fieldEvent('Residual');
        else if (typeof b.eachEvent === 'function') b.eachEvent('Residual');
        this.battle.resolveFaints();
        this.battle.checkFainted();
      } catch {
        // ignore if residual cannot run
      }
    }
    this.battle.turn += 1;

    // Handle enemy self-KO (recoil / explosion / Life Orb) so battle never soft-locks
    const anyLivingEnemy = this.battle.p2.pokemon.some((p) => !p.fainted);
    const anyLivingPlayer = this.battle.p1.pokemon.some((p) => !p.fainted);

    if (!anyLivingEnemy && anyLivingPlayer) {
      try {
        this.battle.win('p1');
      } catch {
        this.outcome = 'WIN';
      }
    } else if (!anyLivingPlayer) {
      try {
        this.battle.win('p2');
      } catch {
        this.outcome = 'LOSE';
      }
    } else {
      // Check both fainted slots AND pivot switchFlags (U-turn/Volt Switch/Red Card/Eject Button) (D2, D4)
      const hasEnemyBench = this.battle.p2.pokemon.some((p) => !p.fainted && !p.isActive);
      const hasPlayerBench = this.battle.p1.pokemon.some((p) => !p.fainted && !p.isActive);
      let needEnemySwitch = false;
      let needPlayerSwitch = false;
      for (const p of this.battle.p2.active) {
        if (!p) continue;
        if ((p.fainted || Boolean(p.switchFlag)) && hasEnemyBench) {
          p.switchFlag = true;
          needEnemySwitch = true;
        } else {
          p.switchFlag = false;
        }
      }
      for (const p of this.battle.p1.active) {
        if (!p) continue;
        if ((p.fainted || Boolean(p.switchFlag)) && hasPlayerBench) {
          p.switchFlag = true;
          needPlayerSwitch = true;
        } else {
          p.switchFlag = false;
        }
      }

      if (needPlayerSwitch || needEnemySwitch) {
        try {
          this.battle.makeRequest('switch');
        } catch {
          // Recover cleanly so activeRequest is NEVER left in { wait: true } after Doubles Revive! (D2)
          try {
            this.battle.makeRequest('move');
          } catch {
            // ignore
          }
        }
        // Auto-resolve enemy-only force switch if player doesn't need to switch
        const r1 = this.battle.p1.activeRequest as { wait?: boolean } | undefined;
        const r2 = this.battle.p2.activeRequest as { forceSwitch?: boolean[] } | undefined;
        if (r1?.wait && r2?.forceSwitch) {
          const p2Switch = this.chooseLocalEnemyAction('free');
          try {
            this.battle.makeChoices('', p2Switch);
          } catch {
            try {
              this.battle.makeChoices('', 'default');
            } catch {
              // ignore
            }
          }
        }
      } else if (!this.battle.ended) {
        // Refresh move request so PP recovery (Ether/Elixir) immediately unlocks moves out of Struggle
        try {
          this.battle.makeRequest('move');
        } catch {
          // ignore
        }
      }
    }

    this.parseNewShowdownLogs();
    this.syncAndCheckEnemyDefeats();
    if (this.outcome === 'ONGOING' && !this.battle.ended) {
      this.prepareTurnDecision();
    }
  }

  private getCurrentControlSlot(): number {
    if (!this.doubles) return 0;
    const req = this.battle.p1.activeRequest as
      | { forceSwitch?: boolean[]; active?: Array<unknown> }
      | undefined;

    if (req?.forceSwitch) {
      for (let i = 0; i < req.forceSwitch.length; i++) {
        if (req.forceSwitch[i] && this.pendingDoublesChoices[i] === undefined) {
          return i;
        }
      }
      return 0;
    }

    const total = req?.active?.length ?? 1;
    for (let i = 0; i < total; i++) {
      if (this.pendingDoublesChoices[i] === undefined) {
        const mon = this.battle.p1.active[i];
        if (mon && !mon.fainted) return i;
      }
    }
    return 0;
  }

  private finalizeTurnChoices(p1ChoiceStr: string, hasHpHealAvailable?: boolean) {
    const req1 = this.battle.p1.activeRequest as { forceSwitch?: boolean[] } | undefined;
    const req2 = this.battle.p2.activeRequest as { forceSwitch?: boolean[]; wait?: boolean } | undefined;

    const pendingHabits = this.resolvedAiTier.role === 'OTHER' || req1?.forceSwitch
      ? this.habitObserver
      : this.habitObserver.afterChoices(
          this.battle, p1ChoiceStr,
          hasHpHealAvailable === true && !this.config.activeCurses?.includes('curse_no_battle_heal')
        );

    // Activate deferred player Gen 9 Dynamax volatile right before makeChoices so Doubles Undo is 100% reversible! (D5)
    if (this.pendingDoublesDynamaxSlots.size > 0) {
      for (const slotIdx of this.pendingDoublesDynamaxSlots) {
        const pSim = this.battle.p1.active[slotIdx];
        if (pSim) this.activateSimDynamax('p1', pSim);
      }
      this.pendingDoublesDynamaxSlots.clear();
    }

    if (req1?.forceSwitch && req2?.wait) {
      try {
        this.battle.makeChoices(p1ChoiceStr, '');
      } catch {
        try {
          this.battle.makeChoices('default', '');
        } catch {
          // recover gracefully without crashing UI
        }
      }
    } else {
      let p2Choice: string;
      if (this.precomputedChoice && this.precomputedChoice.turn === this.battle.turn) {
        p2Choice = this.precomputedChoice.choice;
        this.precomputedChoice = null;
      } else if (this.needsAsyncAi()) {
        const decReq = this.buildEnemyDecisionRequest();
        if (decReq) {
          const decRes = this.enemyDecider.resolveDecisionSync(decReq, () =>
            this.chooseLocalEnemyAction('turn', decReq.battleSnapStr)
          );
          this.aiDecisionMsSamples.push(decRes.ms);
          if (decRes.timedOut) this.aiTimeoutCount += 1;
          if (decRes.fallback) this.aiFallbackCount += 1;
          p2Choice = decRes.choice;
        } else {
          p2Choice = this.chooseLocalEnemyAction();
        }
      } else {
        p2Choice = this.chooseLocalEnemyAction();
      }
      // Track voluntary enemy switch turns for search anti-oscillation tempo
      if (/\bswitch\s+\d+/i.test(p2Choice)) {
        this.enemyLastVoluntarySwitchTurn = this.battle.turn;
      }
      // Enforce per-Pokémon non-stacking, key-battle gate, once-per-battle limits & Gen 9 Dynamax adapter
      p2Choice = this.sanitizeAndPrepareEnemyChoice(p2Choice);
      try {
        this.battle.makeChoices(p1ChoiceStr, p2Choice);
        this.habitObserver = pendingHabits;
      } catch {
        // Fallback: retry with Showdown-safe default on whichever side rejected the choice
        try {
          this.battle.makeChoices(p1ChoiceStr, 'default');
          this.habitObserver = pendingHabits;
        } catch {
          try {
            this.battle.makeChoices('default', 'default');
          } catch {
            // keep battle state intact
          }
        }
      }
    }

    this.pendingDoublesChoices = [];
    this.pendingDoublesLabels = [];
    this.pendingDoublesDynamaxSlots.clear();

    let safety = 0;
    while (!this.battle.ended && safety < 6) {
      const r1 = this.battle.p1.activeRequest as { wait?: boolean } | undefined;
      const r2 = this.battle.p2.activeRequest as { forceSwitch?: boolean[] } | undefined;
      if (r1?.wait && r2?.forceSwitch) {
        const p2Switch = this.chooseLocalEnemyAction('replacement');
        try {
          this.battle.makeChoices('', p2Switch);
        } catch {
          try {
            this.battle.makeChoices('', 'default');
          } catch {
            break;
          }
        }
        safety++;
      } else {
        break;
      }
    }

    this.parseNewShowdownLogs();
    this.syncAndCheckEnemyDefeats();
    if (this.outcome === 'ONGOING' && !this.battle.ended) {
      this.prepareTurnDecision();
    }
  }

  public async submitActionAsync(action: BattlePlayerAction, hasHpHealAvailable?: boolean): Promise<BattleSnapshot> {
    if (this.outcome !== 'ONGOING') {
      return this.getSnapshot();
    }
    const isSimultaneousMoveOrSwitch = action.type === 'move' || action.type === 'switch';
    const req1 = this.battle.p1.activeRequest as { forceSwitch?: boolean[] } | undefined;
    const isForceSwitch = Boolean(req1?.forceSwitch);

    let willFinalizeTurn = false;
    if (isSimultaneousMoveOrSwitch && !isForceSwitch) {
      if (!this.doubles) {
        willFinalizeTurn = true;
      } else {
        const livingActives = this.battle.p1.active.filter((p) => p && !p.fainted).length;
        const alreadyQueued = this.pendingDoublesChoices.filter((c) => c !== undefined).length;
        willFinalizeTurn = alreadyQueued + 1 >= Math.max(1, livingActives);
      }
    }

    if (willFinalizeTurn && this.needsAsyncAi()) {
      const decReq = this.buildEnemyDecisionRequest();
      if (decReq) {
        const decRes = await this.enemyDecider.resolveDecision(decReq, () =>
          this.chooseLocalEnemyAction('turn', decReq.battleSnapStr)
        );
        this.aiDecisionMsSamples.push(decRes.ms);
        if (decRes.timedOut) this.aiTimeoutCount += 1;
        if (decRes.fallback) this.aiFallbackCount += 1;
        this.precomputedChoice = { turn: this.battle.turn, choice: decRes.choice };
      }
    }

    return this.submitAction(action, hasHpHealAvailable);
  }

  public submitAction(action: BattlePlayerAction, hasHpHealAvailable?: boolean): BattleSnapshot {
    // A queued doubles choice or a rejected action must not replay the preceding move.
    this.lastTurnMoves = [];
    this.turnCues = [];
    this.itemRecovery = undefined;
    this.lastBallRejected = false;
    this.lastHealRejected = false;
    if (this.outcome !== 'ONGOING') {
      return this.getSnapshot();
    }
    if (action.type === 'undo') {
      if (this.doubles && this.pendingDoublesChoices.length > 0) {
        this.pendingDoublesChoices = [];
        this.pendingDoublesLabels = [];
        this.pendingDoublesDynamaxSlots.clear();
      }
      return this.getSnapshot();
    }

    if (action.type === 'run') {
      if (this.config.kind !== 'WILD') {
        this.appendLog('训练家对战中无法逃跑！', 'system');
        return this.getSnapshot();
      }
      // Option A Wild Escape: strictly enforce trapping abilities/moves (Shadow Tag / Arena Trap / Mean Look / Bind), 100% escape when untrapped! (D16)
      const controlSlot = this.getCurrentControlSlot();
      if (this.isPlayerMonTrappedForWildRun(controlSlot)) {
        this.appendLog('被束缚住了，无法逃跑！', 'system');
        return this.getSnapshot();
      }
      this.outcome = 'FLED';
      this.appendLog('顺利逃跑了！', 'system');
      this.syncAndCheckEnemyDefeats();
      return this.getSnapshot();
    }

    // Strictly reject non-switch actions while awaiting a forced replacement or Revival Blessing pick
    const activeForceReq = this.battle.p1.activeRequest as { forceSwitch?: boolean[] } | undefined;
    if (activeForceReq?.forceSwitch?.some(Boolean) && action.type !== 'switch') {
      if (action.type === 'ball') this.lastBallRejected = true;
      return this.getSnapshot();
    }

    if (action.type === 'ball') {
      const livingWildEnemies = this.battle.p2.active.filter((p) => p && !p.fainted);
      if (this.config.kind !== 'WILD' || livingWildEnemies.length !== 1) {
        this.lastBallRejected = true;
        this.appendLog(
          this.config.kind !== 'WILD'
            ? '训练家对战中无法投掷精灵球！'
            : '双打野生战需先击败 1 只，仅剩 1 只目标时才能投球！',
          'system'
        );
        return this.getSnapshot();
      }
      const enemyActive = livingWildEnemies[0];
      if (!enemyActive || enemyActive.fainted) {
        this.lastBallRejected = true;
        return this.getSnapshot();
      }

      // Use authoritative original species (prevents transformed Ditto / form-changers from breaking catch rate & Species Clause!) (D15)
      const sourceMon = this.p2SimToMon.get(enemyActive);
      const speciesId = sourceMon?.speciesId ?? enemyActive.baseSpecies.id;
      const disguisedSpecies = this.activeIllusionSpecies.get(enemyActive);
      const displayEnemyZh = disguisedSpecies
        ? getSpeciesZh(disguisedSpecies, disguisedSpecies)
        : getSpeciesZh(speciesId, sourceMon?.name ?? enemyActive.name);

      // Authentic GBA Species Clause Curse (battle_script_commands.c:10050): checks egg evolution chain
      const targetEggSp = getBaseEggSpeciesId(speciesId);
      if (
        this.config.activeCurses?.includes('curse_species_clause') &&
        this.playerParty.some((m) => getBaseEggSpeciesId(m.speciesId) === targetEggSp)
      ) {
        this.lastBallRejected = true;
        this.appendLog(`【唯一物种诅咒】生效：队伍中已有 ${displayEnemyZh} 同进化链物种，无法收服！`, 'system');
        return this.getSnapshot();
      }

      const catchCharmStacks = (this.config.activeCharms ?? []).filter((c) => c === 'charm_catching').length;
      const catchCurseStacks = (this.config.activeCurses ?? []).filter((c) => c === 'curse_catching').length;
      const charmCatchMult = Math.max(0.1, (100 + catchCharmStacks * 200 - catchCurseStacks * 40) / 100);

      const fbSetForCatch = (this.battle as unknown as { __patchFrostbittenMons?: Set<SimPokemon> }).__patchFrostbittenMons;
      const captureStatus = String(enemyActive.status || '') || (fbSetForCatch?.has(enemyActive) ? 'fb' : '');
      const attempt = calculateCaptureAttempt({
        ballId: action.ballId,
        currentHp: enemyActive.hp,
        maxHp: enemyActive.maxhp,
        status: captureStatus,
        turn: this.battle.turn,
        targetLevel: enemyActive.level,
        isDarkRoom:
          this.config.enemyName.includes('巢穴') ||
          this.config.enemyName.includes('洞') ||
          this.config.enemyName.includes('传说'),
        isRoamer: this.config.enemyName.includes('游走'),
        speciesId,
        stage: this.config.stage ?? 0,
        speciesCatchCount: this.config.speciesCatchCounts?.[speciesId] ?? 0,
        alreadyCaughtInDex: Boolean(
          this.config.caughtSpeciesIds?.includes(speciesId) ||
            this.config.caughtSpeciesIds?.includes(targetEggSp)
        ),
        charmMultiplier: charmCatchMult * (this.config.wildCaptureBonusMult ?? 1.0),
        rng: this.battleRng,
      });

      this.appendLog(`投出了 ${attempt.ballNameZh}！`, 'capture');
      if (attempt.caught) {
        const caughtSrc = sourceMon ?? this.enemyParty[0];
        const caught = structuredClone(caughtSrc);
        const caughtDexSp = Dex.species.get(caught.speciesId);
        const caughtEffStats = getEffectiveSpeciesBaseStats(caught.speciesId, Boolean(this.config.patchMode));
        const caughtBaseMaxHp = caughtDexSp.exists
          ? calcMaxHp(caughtEffStats.hp, caught.ivs.hp, caught.evs.hp, caught.level)
          : ((enemyActive as unknown as { baseMaxhp?: number }).baseMaxhp ?? enemyActive.maxhp);
        const caughtIsDmax = Boolean((enemyActive.volatiles as Record<string, unknown>)?.dynamax);
        caught.maxHp = caughtBaseMaxHp;
        if (action.ballId === 'heal-ball') {
          caught.currentHp = caughtBaseMaxHp;
          caught.status = '';
        } else {
          caught.currentHp =
            (caughtIsDmax || enemyActive.maxhp !== caughtBaseMaxHp) && enemyActive.maxhp > 0
              ? Math.max(1, Math.min(caughtBaseMaxHp, Math.round((enemyActive.hp / enemyActive.maxhp) * caughtBaseMaxHp)))
              : Math.max(1, Math.min(caughtBaseMaxHp, enemyActive.hp));
          const caughtSt = String(enemyActive.status || '');
          caught.status = caughtSt === 'tox' ? 'psn' : caughtSt;
        }
        caught.pokeball = action.ballId;

        this.caughtMon = caught;
        this.outcome = 'CAUGHT';
        this.moneyReward = 90 + Math.max(0, this.config.stage ?? 0) * 15;
        const trueCaughtZh = getSpeciesZh(caught.speciesId, caught.name);
        this.appendLog(
          caught.shiny
            ? `✨ 摇晃了 3 次——成功收服了 ★ 闪光 ${trueCaughtZh}！`
            : `✨ 摇晃了 3 次——成功收服了 ${trueCaughtZh}！`,
          'capture'
        );
        this.syncAndCheckEnemyDefeats();
        return this.getSnapshot();
      } else {
        this.appendLog(`精灵球摇晃了 ${attempt.shakes} 次，${displayEnemyZh} 挣脱出来了！`, 'capture');
        // Always clear pending Doubles choices before enemy free turn so Turn N Slot 0 choice never leaks into Turn N+1! (D6)
        this.pendingDoublesChoices = [];
        this.pendingDoublesLabels = [];
        this.pendingDoublesDynamaxSlots.clear();
        this.executeEnemyFreeTurn();
        return this.getSnapshot();
      }
    }

    if (action.type === 'heal') {
      if (this.config.activeCurses?.includes('curse_no_battle_heal')) {
        this.lastHealRejected = true;
        this.appendLog('【禁药诅咒】生效中，战斗内无法使用恢复类道具！', 'system');
        return this.getSnapshot();
      }
      const item = HEAL_ITEMS[action.itemId];
      if (!item) {
        this.lastHealRejected = true;
        return this.getSnapshot();
      }

      const controlSlot = this.getCurrentControlSlot();
      const activeSim = this.battle.p1.active[controlSlot] ?? this.battle.p1.active[0];
      let targetIdx = action.partySlot ? action.partySlot - 1 : this.battle.p1.pokemon.indexOf(activeSim);
      if (item.revive && !action.partySlot) {
        // Prefer fainted bench members first so Doubles revivals fill empty slots via clean forceSwitch
        const activeSimSet = new Set(this.battle.p1.active.filter(Boolean));
        const faintedBenchIdx = this.battle.p1.pokemon.findIndex((p) => p.fainted && !activeSimSet.has(p));
        const faintedIdx =
          faintedBenchIdx >= 0
            ? faintedBenchIdx
            : this.battle.p1.pokemon.findIndex((p) => p.fainted);
        if (faintedIdx >= 0) targetIdx = faintedIdx;
      }
      const simMon = this.battle.p1.pokemon[targetIdx];
      if (!simMon) {
        this.lastHealRejected = true;
        return this.getSnapshot();
      }

      if (item.fieldOnly) {
        this.lastHealRejected = true;
        this.appendLog(`${item.nameZh} 只能在战斗外的队伍整备界面使用！`, 'system');
        return this.getSnapshot();
      }
      if (item.statBoost || item.critBoost) {
        if (!activeSim || activeSim.fainted) {
          this.lastHealRejected = true;
          return this.getSnapshot();
        }
        const activeZh = getSpeciesZh(activeSim.species.id, activeSim.name);
        if (item.statBoost) {
          const cur = (activeSim.boosts as unknown as Record<string, number>)[item.statBoost] ?? 0;
          if (cur >= 6) {
            this.lastHealRejected = true;
            this.appendLog(`${activeZh} 的能力已经无法再提升了！`, 'system');
            return this.getSnapshot();
          }
          this.battle.boost({ [item.statBoost]: 2 } as never, activeSim);
          const statZh: Record<string, string> = { atk: '攻击', def: '防御', spa: '特攻', spe: '速度' };
          this.appendLog(`对 ${activeZh} 使用了 ${item.nameZh}，${statZh[item.statBoost]}大幅提升 2 级！`, 'status');
        } else {
          if (activeSim.volatiles?.focusenergy) {
            this.lastHealRejected = true;
            this.appendLog(`${activeZh} 已经处于要害集中状态！`, 'system');
            return this.getSnapshot();
          }
          activeSim.addVolatile('focusenergy' as never);
          this.appendLog(`对 ${activeZh} 使用了 ${item.nameZh}，击中要害的几率大幅提高（+2 级）！`, 'status');
        }
      } else if (item.revive) {
        if (!simMon.fainted) {
          this.lastHealRejected = true;
          this.appendLog('当前队伍中没有需要复活的濒死宝可梦。', 'system');
          return this.getSnapshot();
        }
        // Restore HP BEFORE clearing status AND explicitly wipe 'fnt' statusState so Showdown doesn't leave status='fnt'! (D2)
        const baseMaxHp = (simMon as unknown as { baseMaxhp?: number }).baseMaxhp ?? simMon.maxhp;
        simMon.fainted = false;
        // Showdown keeps this flag after a KO. Clear it so the next faint can enter the queue.
        simMon.faintQueued = false;
        simMon.hp = item.fullRevive ? baseMaxHp : Math.max(1, Math.floor(baseMaxHp / 2));
        simMon.status = '' as never;
        (simMon as unknown as { statusState: Record<string, unknown> }).statusState = { id: '' };
        this.battle.p1.pokemonLeft = this.battle.p1.pokemon.filter((p) => !p.fainted).length;
        this.appendLog(
          `使用了 ${item.nameZh}，${getSpeciesZh(simMon.species.id, simMon.name)} 重新恢复了战斗能力！`,
          'status'
        );
        // If reviving a fainted mon still sitting in a Doubles active slot (no bench swap),
        // re-enter it cleanly via switchIn + runSwitch so isActive/isStarted are restored
        // and it can neither dodge enemy attacks nor soft-lock the battle.
        const revivedActiveSlot = this.battle.p1.active.indexOf(simMon);
        if (revivedActiveSlot >= 0 && !simMon.isActive) {
          this.battle.p1.active[revivedActiveSlot] = null as never;
          this.battle.actions.switchIn(simMon, revivedActiveSlot);
          while (this.battle.queue.peek()?.choice === 'runSwitch') {
            const nextSwitch = this.battle.queue.shift() as { pokemon?: SimPokemon } | undefined;
            if (nextSwitch?.pokemon) {
              this.battle.actions.runSwitch(nextSwitch.pokemon);
            }
          }
          this.battle.resolveFaints();
          this.battle.checkFainted();
        }
      } else if (item.restorePp) {
        if (simMon.fainted) {
          this.lastHealRejected = true;
          this.appendLog('无法对失去战斗能力的宝可梦使用 PP 恢复道具。', 'system');
          return this.getSnapshot();
        }
        if (item.restorePp === 'allFull') {
          if (simMon.moveSlots.every((s) => s.pp >= s.maxpp)) {
            this.lastHealRejected = true;
            this.appendLog(`${getSpeciesZh(simMon.species.id, simMon.name)} 的招式 PP 已满！`, 'system');
            return this.getSnapshot();
          }
          for (const slot of simMon.moveSlots) slot.pp = slot.maxpp;
          this.appendLog(`对 ${getSpeciesZh(simMon.species.id, simMon.name)} 使用了 ${item.nameZh}，所有招式 PP 已回满！`, 'status');
        } else {
          const targetSlot =
            (typeof action.moveSlot === 'number' ? simMon.moveSlots[action.moveSlot] : undefined) ??
            simMon.moveSlots.find((s) => s.pp < s.maxpp);
          if (!targetSlot || targetSlot.pp >= targetSlot.maxpp) {
            this.lastHealRejected = true;
            this.appendLog(`${getSpeciesZh(simMon.species.id, simMon.name)} 的招式 PP 已满！`, 'system');
            return this.getSnapshot();
          }
          targetSlot.pp = item.restorePp === 'single10' ? Math.min(targetSlot.maxpp, targetSlot.pp + 10) : targetSlot.maxpp;
          this.appendLog(`对 ${getSpeciesZh(simMon.species.id, simMon.name)} 使用了 ${item.nameZh}，招式 PP 已回复！`, 'status');
        }
      } else {
        if (simMon.fainted) {
          this.lastHealRejected = true;
          this.appendLog('无法对失去战斗能力的宝可梦使用伤药。', 'system');
          return this.getSnapshot();
        }
        const before = simMon.hp;
        const fbSet = (this.battle as unknown as { __patchFrostbittenMons?: Set<SimPokemon> }).__patchFrostbittenMons;
        const hadFrostbite = Boolean(fbSet?.has(simMon));
        const hadStatus = Boolean(simMon.status) || hadFrostbite;
        if (item.amount > 0) {
          simMon.hp = Math.min(simMon.maxhp, simMon.hp + item.amount);
        }
        if (item.cureStatus) {
          simMon.clearStatus();
          if (hadFrostbite) fbSet?.delete(simMon);
        }
        const healed = simMon.hp - before;
        if (healed <= 0 && !(item.cureStatus && hadStatus)) {
          this.lastHealRejected = true;
          this.appendLog(`${getSpeciesZh(simMon.species.id, simMon.name)} 当前无需使用 ${item.nameZh}。`, 'system');
          return this.getSnapshot();
        }
        if (healed > 0 && this.resolvedAiTier.role !== 'OTHER' && this.battle.p1.active.includes(simMon)) {
          this.habitObserver.observeHpRecovery(before, simMon.maxhp);
        }
        const slot = this.battle.p1.active.indexOf(simMon);
        if (slot >= 0 && healed > 0) {
          this.itemRecovery = {
            uid: this.p1SimToMon.get(simMon)?.uid ?? simMon.name,
            slot,
            hp: simMon.hp,
            maxHp: simMon.maxhp,
            status: simMon.status || '',
          };
        }
        this.appendLog(
          item.amount > 0
            ? `对 ${getSpeciesZh(simMon.species.id, simMon.name)} 使用了 ${item.nameZh}，回复了 ${healed} 点体力！`
            : `对 ${getSpeciesZh(simMon.species.id, simMon.name)} 使用了 ${item.nameZh}，异常状态解除了！`,
          'status'
        );
      }
      this.playerUsedHealInBattle = true;
      this.pendingDoublesChoices = [];
      this.pendingDoublesLabels = [];
      this.pendingDoublesDynamaxSlots.clear();
      this.executeEnemyFreeTurn();
      return this.getSnapshot();
    }

    // Check which once-per-battle gimmicks are already queued on another Doubles slot (D5)
    const pendingHasToken = (tok: RegExp) => this.pendingDoublesChoices.some((c) => Boolean(c && tok.test(c)));
    const pendingMegaQueued = pendingHasToken(/\b(mega|ultra)\b/i);
    const pendingZQueued = pendingHasToken(/\bzmove\b/i);
    const pendingDmaxQueued = pendingHasToken(/\bdynamax\b/i) || this.pendingDoublesDynamaxSlots.size > 0;
    const pendingTeraQueued = pendingHasToken(/\bterastallize\b/i);

    // Standard Showdown move / switch (+ Mega / Ultra Burst / Z-Move / Dynamax / Native Gen 9 Terastallize)
    const resolvePlayerGimmickSuffix = (slotIdx: number, moveSlot: number, gimmick?: BattleGimmickId): string => {
      if (!gimmick) return '';
      const activeReq = (this.battle.p1.activeRequest as {
        active?: Array<{
          canMegaEvo?: boolean;
          canUltraBurst?: boolean;
          canZMove?: Array<{ move: string } | null>;
          canDynamax?: boolean;
          canTerastallize?: string;
        } | null>;
      } | undefined)?.active?.[slotIdx];
      const activeSim = this.battle.p1.active[slotIdx];
      if (!activeReq || !activeSim || activeSim.fainted) return '';
      const allowUltraNecrozmaZ =
        gimmick === 'zmove' &&
        activeSim.species.id === 'necrozmaultra' &&
        activeSim.item === 'ultranecroziumz';
      if (this.playerUsedGimmickSims.has(activeSim) && !allowUltraNecrozmaZ) return '';

      // Allow Ultra Burst when EITHER 'mega' OR 'zmove' is enabled and charged! (D19)
      const ultraCharged =
        (this.enabledBattleGimmicks.includes('mega') && this.isPlayerGimmickCharged('mega')) ||
        (this.enabledBattleGimmicks.includes('zmove') && this.isPlayerGimmickCharged('zmove'));
      if (
        (gimmick === 'mega' || gimmick === 'zmove') &&
        ultraCharged &&
        activeReq.canUltraBurst &&
        !pendingMegaQueued
      ) {
        return ' ultra';
      }
      if (!this.enabledBattleGimmicks.includes(gimmick)) return '';
      const allowUltraBonusZ =
        gimmick === 'zmove' &&
        allowUltraNecrozmaZ &&
        this.ultraBurstBonusZSim === activeSim;
      if (!this.isPlayerGimmickCharged(gimmick) && !allowUltraBonusZ) return '';
      if (gimmick === 'mega' && activeReq.canMegaEvo && !pendingMegaQueued) {
        return ' mega';
      }
      if (gimmick === 'zmove' && activeReq.canZMove?.[moveSlot - 1] && !pendingZQueued) {
        return ' zmove';
      }
      if (gimmick === 'dynamax' && !pendingDmaxQueued && this.canSimDynamax('p1', activeSim)) {
        if (activeReq.canDynamax) {
          return ' dynamax';
        }
        // Defer Gen 9 Dynamax volatile activation to finalizeTurnChoices so Doubles Undo cleanly cancels it! (D5)
        this.pendingDoublesDynamaxSlots.add(slotIdx);
        return '';
      }
      if (
        gimmick === 'tera' &&
        !pendingTeraQueued &&
        !this.playerTeraMonUid &&
        !isMegaSpecies(activeSim.species) &&
        !isPrimalSpecies(activeSim.species) &&
        !(activeSim.volatiles as Record<string, unknown>)?.dynamax
      ) {
        if (activeReq.canTerastallize) {
          return ' terastallize';
        }
        // In Gen 9 formats, respect Showdown's Mega Stone / Z-Crystal / Primal Orb Tera lockout (no illegal Tera+Mega!) (D14)
        if (this.battle.gen < 9) {
          const src = this.p1SimToMon.get(activeSim);
          const teraType = src?.teraType || activeSim.getTypes()[0] || 'Normal';
          this.applyTerastallize('p1', activeSim, teraType, src?.uid);
        }
      }
      return '';
    };

    // Never allow a fainted, 0-HP, or inactive mon to submit a move
    if (action.type === 'move') {
      const moveSlotIdx = this.doubles ? this.getCurrentControlSlot() : 0;
      const moveActor = this.battle.p1.active[moveSlotIdx];
      if (!moveActor || moveActor.fainted || moveActor.hp <= 0 || !moveActor.isActive) {
        return this.getSnapshot();
      }
    }

    if (!this.doubles) {
      let p1Choice: string;
      if (action.type === 'move') {
        const suffix = resolvePlayerGimmickSuffix(0, action.moveSlot, action.gimmick);
        p1Choice = `move ${action.moveSlot}${suffix}`;
      } else {
        p1Choice = `switch ${action.partySlot}`;
      }
      this.finalizeTurnChoices(p1Choice, hasHpHealAvailable);
      return this.getSnapshot();
    }

    // Doubles: collect choice for each active slot
    const req = this.battle.p1.activeRequest as
      | {
          forceSwitch?: boolean[];
          active?: Array<{
            moves: Array<{ id: string; move?: string; target?: string }>;
            trapped?: boolean;
            maybeTrapped?: boolean;
            canZMove?: Array<{ move: string; target?: string } | null>;
            maxMoves?: { maxMoves: Array<{ move: string; target?: string; disabled?: boolean }> };
          } | null>;
        }
      | undefined;

    const slot = this.getCurrentControlSlot();
    let choiceToken: string;
    let choiceLabel: string;

    if (action.type === 'switch') {
      const candidateToken = `switch ${action.partySlot}`;
      if (this.pendingDoublesChoices.includes(candidateToken)) {
        this.appendLog('该替补宝可梦已被另一个出战位选中，请选择其他宝可梦。', 'system');
        return this.getSnapshot();
      }
      choiceToken = candidateToken;
      const swMon = this.battle.p1.pokemon[action.partySlot - 1];
      choiceLabel = swMon ? `换 ${getSpeciesZh(swMon.species.id, swMon.name)}` : '换人';
    } else {
      const activeReqSlot = req?.active?.[slot];
      const moveReq = activeReqSlot?.moves?.[action.moveSlot - 1];
      const dexMove = moveReq ? Dex.moves.get(moveReq.id) : null;
      const suffix = resolvePlayerGimmickSuffix(slot, action.moveSlot, action.gimmick);
      const isAlreadyDmax = Boolean((this.battle.p1.active[slot]?.volatiles as Record<string, unknown>)?.dynamax);
      const liveMaxMoves =
        activeReqSlot?.maxMoves?.maxMoves ??
        (this.battle.p1.active[slot] as unknown as {
          getDynamaxRequest?: (skip?: boolean) => { maxMoves?: Array<{ move: string; target?: string }> } | null;
        } | undefined)?.getDynamaxRequest?.(true)?.maxMoves;

      // Compute effective move target (Dynamax / Z-Move change move targeting; 2-turn locked moves omit target)
      let targetStr: string | undefined;
      const isQueuedDmax = suffix === ' dynamax' || this.pendingDoublesDynamaxSlots.has(slot);
      if ((isQueuedDmax || isAlreadyDmax) && liveMaxMoves?.[action.moveSlot - 1]) {
        targetStr = liveMaxMoves[action.moveSlot - 1]?.target;
      } else if (suffix === ' zmove' && activeReqSlot?.canZMove?.[action.moveSlot - 1]) {
        targetStr = activeReqSlot.canZMove[action.moveSlot - 1]?.target;
      } else if (activeReqSlot?.moves?.length === 1 && moveReq?.target === undefined) {
        // Locked 2-turn / Struggle / Recharge move: Showdown forbids explicit target
        targetStr = undefined;
      } else {
        targetStr = moveReq?.target ?? dexMove?.target;
      }

      const allyIdx = slot === 0 ? 1 : 0;
      const allyMon = this.battle.p1.active[allyIdx];
      const allyAlive = Boolean(allyMon && !allyMon.fainted);

      if (targetStr === 'adjacentAlly') {
        // ALWAYS emit -allySlot even if ally is fainted so @pkmn/sim never throws "needs a target" (D9)
        choiceToken = `move ${action.moveSlot} -${allyIdx + 1}${suffix}`;
      } else if (targetStr === 'adjacentAllyOrSelf') {
        const requestedAllyIdx =
          typeof action.targetSlot === 'number' && action.targetSlot < 0
            ? Math.abs(action.targetSlot) - 1
            : slot;
        const useAlly = requestedAllyIdx === allyIdx && allyAlive;
        const resolvedSelfOrAlly = useAlly ? -(allyIdx + 1) : -(slot + 1);
        choiceToken = `move ${action.moveSlot} ${resolvedSelfOrAlly}${suffix}`;
      } else if (
        (targetStr === 'normal' || targetStr === 'any') &&
        typeof action.targetSlot === 'number' &&
        action.targetSlot < 0
      ) {
        const requestedAllyIdx = Math.abs(action.targetSlot) - 1;
        if (requestedAllyIdx !== slot && this.battle.p1.active[requestedAllyIdx] && !this.battle.p1.active[requestedAllyIdx].fainted) {
          choiceToken = `move ${action.moveSlot} -${requestedAllyIdx + 1}${suffix}`;
        } else {
          const livingFoeIdx = this.battle.p2.active.findIndex((p) => p && !p.fainted);
          const targetSlot = livingFoeIdx >= 0 ? livingFoeIdx + 1 : 1;
          choiceToken = `move ${action.moveSlot} +${targetSlot}${suffix}`;
        }
      } else if (moveNeedsTarget(targetStr)) {
        const preferredIdx = typeof action.targetSlot === 'number' && action.targetSlot > 0 ? action.targetSlot - 1 : -1;
        const preferredFoe = preferredIdx >= 0 ? this.battle.p2.active[preferredIdx] : undefined;
        const livingFoeIdx =
          preferredFoe && !preferredFoe.fainted
            ? preferredIdx
            : this.battle.p2.active.findIndex((p) => p && !p.fainted);
        const targetSlot = livingFoeIdx >= 0 ? livingFoeIdx + 1 : 1;
        choiceToken = `move ${action.moveSlot} +${targetSlot}${suffix}`;
      } else {
        choiceToken = `move ${action.moveSlot}${suffix}`;
      }

      const maxMv = (isQueuedDmax || isAlreadyDmax) ? liveMaxMoves?.[action.moveSlot - 1]?.move : undefined;
      const zMv = suffix === ' zmove' ? activeReqSlot?.canZMove?.[action.moveSlot - 1]?.move : undefined;
      const labelId = zMv ? zMv.toLowerCase().replace(/[^a-z0-9]/g, '') : (maxMv || moveReq?.id || '');
      const labelFallback = zMv || maxMv || moveReq?.move || dexMove?.name || '招式';
      choiceLabel = getMoveZh(labelId, labelFallback);
    }

    this.pendingDoublesChoices[slot] = choiceToken;
    this.pendingDoublesLabels[slot] = choiceLabel;

    // Auto-fill 'pass' for fainted, non-forced, or bench-exhausted force-switch slots (supports Revival Blessing!) (D1)
    const totalSlots = req?.forceSwitch ? req.forceSwitch.length : (req?.active?.length ?? 2);
    const reqSidePokemon = (req as { side?: { pokemon?: Array<{ reviving?: boolean }> } } | undefined)?.side?.pokemon;
    const pickedSwitchSlots = new Set(
      this.pendingDoublesChoices
        .map((c) => /^switch\s+(\d+)$/.exec(c || '')?.[1])
        .filter((s): s is string => Boolean(s))
        .map(Number)
    );
    const activeSimSet = new Set(this.battle.p1.active.filter(Boolean));
    const remainingLivingBench = this.battle.p1.pokemon
      .map((p, idx) => ({ p, slotNum: idx + 1 }))
      .filter(({ p, slotNum }) => !p.fainted && !activeSimSet.has(p) && !pickedSwitchSlots.has(slotNum));
    const remainingFaintedBench = this.battle.p1.pokemon
      .map((p, idx) => ({ p, slotNum: idx + 1 }))
      .filter(({ p, slotNum }) => p.fainted && !activeSimSet.has(p) && !pickedSwitchSlots.has(slotNum));

    for (let i = 0; i < totalSlots; i++) {
      if (this.pendingDoublesChoices[i] !== undefined) continue;
      if (req?.forceSwitch) {
        const isRevivingSlot = Boolean(reqSidePokemon?.[i]?.reviving);
        const eligibleCount = isRevivingSlot ? remainingFaintedBench.length : remainingLivingBench.length;
        if (!req.forceSwitch[i] || eligibleCount === 0) {
          this.pendingDoublesChoices[i] = 'pass';
        }
      } else {
        const mon = this.battle.p1.active[i];
        if (!mon || mon.fainted) {
          this.pendingDoublesChoices[i] = 'pass';
        }
      }
    }

    const allReady = Array.from({ length: totalSlots }, (_, i) => this.pendingDoublesChoices[i]).every(
      (c) => typeof c === 'string' && c.length > 0
    );

    if (allReady) {
      this.finalizeTurnChoices(this.pendingDoublesChoices.slice(0, totalSlots).join(', '), hasHpHealAvailable);
    }

    return this.getSnapshot();
  }

  /**
   * Authentic Emerald Rogue 2.0 post-battle held item restoration
   * (mirrors TryRestorePartyHeldItems in rogue_controller.c:6794-6843):
   * - Non-berry consumable / knocked-off held items (Focus Sash, Weakness Policy, Air Balloon, Herbs, etc.)
   *   are automatically restored to surviving party members after battle.
   * - Berries are consumed on use and automatically re-equipped from bag stock if available.
   * - Items stolen via Thief/Covet/Trick are kept in WILD battles (allowThief=true) and reverted in TRAINER/BOSS battles.
   */
  public exportSyncedPartyWithItemRestore(bag?: RunBag): {
    party: RogueMonInstance[];
    bag?: RunBag;
    itemNotices: PostBattleItemNotice[];
  } {
    this.syncAndCheckEnemyDefeats();
    const clonedParty = structuredClone(this.playerParty);
    const clonedBag = bag ? structuredClone(bag) : undefined;
    const itemNotices: PostBattleItemNotice[] = [];
    const allowThief = this.config.kind === 'WILD';

    const normalizeItemId = (raw: string | undefined): string =>
      (raw || '').toLowerCase().replace(/[^a-z0-9]/g, '');

    for (const mon of clonedParty) {
      const isFainted = mon.currentHp <= 0;
      const preItem = this.initialHeldItems.get(mon.uid) ?? '';
      const endItem = mon.item || '';
      const preId = normalizeItemId(preItem);
      const endId = normalizeItemId(endItem);

      if (preId === endId) continue;

      const monName = getSpeciesZh(mon.speciesId, mon.name);

      if (!preId && endId) {
        // Only keep stolen_kept if genuinely stolen from an enemy (never duplicate items shuffled by curse_item_shuffle or ally Trick!) (D13)
        const genuinelyFromEnemy = this.enemyStolenItemUids.get(mon.uid) === endId;
        if (allowThief && !isFainted && genuinelyFromEnemy) {
          itemNotices.push({
            monUid: mon.uid,
            monName,
            itemId: endId,
            itemNameZh: translateItemName(endItem),
            action: 'stolen_kept',
          });
        } else {
          mon.item = '';
          if (genuinelyFromEnemy) {
            itemNotices.push({
              monUid: mon.uid,
              monName,
              itemId: endId,
              itemNameZh: translateItemName(endItem),
              action: 'stolen_reverted',
            });
          }
        }
        continue;
      }

      if (preId) {
        const dexItem = Dex.items.get(preItem);
        const isBerry = Boolean(dexItem.isBerry || preId.endsWith('berry'));
        const itemNameZh = translateItemName(preItem);

        // Only consume/re-equip a Berry if it was ACTUALLY eaten during battle (not shuffled/Tricked without being eaten!) (D13)
        if (isBerry && this.eatenBerryUids.has(mon.uid)) {
          if (isFainted) {
            mon.item = '';
            continue;
          }
          const bagHeld = clonedBag?.heldItems;
          const stock = bagHeld?.[preId] ?? 0;
          if (bagHeld && stock > 0) {
            const nextStock = stock - 1;
            if (nextStock <= 0) {
              delete bagHeld[preId];
            } else {
              bagHeld[preId] = nextStock;
            }
            mon.item = preItem;
            itemNotices.push({
              monUid: mon.uid,
              monName,
              itemId: preId,
              itemNameZh,
              action: 'berry_requipped',
              remainingInBag: nextStock,
            });
          } else {
            mon.item = '';
            itemNotices.push({
              monUid: mon.uid,
              monName,
              itemId: preId,
              itemNameZh,
              action: 'berry_depleted',
              remainingInBag: 0,
            });
          }
        } else {
          // Restore non-berry held items (and uneaten Berries shuffled by curse_item_shuffle / Tricked)
          mon.item = preItem;
          if (!isBerry && !this.config.activeCurses?.includes('curse_item_shuffle')) {
            itemNotices.push({
              monUid: mon.uid,
              monName,
              itemId: preId,
              itemNameZh,
              action: 'restored',
            });
          }
        }
      }
    }

    // Authentic Emerald Rogue 2.0: Post-Trainer Nature EV Gain (rogue_controller.c:6591-6604)
    if (
      this.config.kind !== 'WILD' &&
      this.outcome === 'WIN' &&
      this.config.evGain !== false
    ) {
      for (const mon of clonedParty) {
        if (mon.currentHp > 0) {
          applyPostTrainerNatureEvGain(mon, Boolean(this.config.patchMode));
        }
      }
    }

    // Authentic GBA Pickup Ability (battle_script_commands.c:9797-9852):
    // 10% chance per battle victory for each surviving empty-handed Pickup party member
    if (clonedBag && (this.outcome === 'WIN' || this.outcome === 'CAUGHT')) {
      const pickupTable: Array<{ minLvl: number; kind: 'ball' | 'heal' | 'held'; key: string; nameZh: string }> = [
        { minLvl: 1, kind: 'heal', key: 'potion', nameZh: '伤药' },
        { minLvl: 1, kind: 'ball', key: 'poke-ball', nameZh: '精灵球' },
        { minLvl: 10, kind: 'heal', key: 'super-potion', nameZh: '好伤药' },
        { minLvl: 15, kind: 'ball', key: 'great-ball', nameZh: '超级球' },
        { minLvl: 25, kind: 'heal', key: 'hyper-potion', nameZh: '厉害伤药' },
        { minLvl: 30, kind: 'ball', key: 'ultra-ball', nameZh: '高级球' },
        { minLvl: 40, kind: 'heal', key: 'full-restore', nameZh: '全复药' },
        { minLvl: 45, kind: 'heal', key: 'rare-candy', nameZh: '神奇糖果' },
        { minLvl: 55, kind: 'held', key: 'leftovers', nameZh: '吃剩的东西' },
      ];
      for (const mon of clonedParty) {
        if (mon.currentHp <= 0 || mon.item) continue;
        if (mon.ability.toLowerCase().replace(/[^a-z]/g, '') !== 'pickup') continue;
        if (this.battleRng() >= 0.1) continue;
        const eligible = pickupTable.filter((e) => mon.level >= e.minLvl);
        const picked = eligible[Math.floor(this.battleRng() * eligible.length)] ?? pickupTable[0];
        if (picked.kind === 'ball') {
          clonedBag.balls[picked.key as PokeballId] = (clonedBag.balls[picked.key as PokeballId] ?? 0) + 1;
        } else if (picked.kind === 'heal') {
          clonedBag.heals[picked.key as BagHealItemId] = (clonedBag.heals[picked.key as BagHealItemId] ?? 0) + 1;
        } else {
          clonedBag.heldItems = clonedBag.heldItems ?? {};
          clonedBag.heldItems[picked.key] = (clonedBag.heldItems[picked.key] ?? 0) + 1;
        }
        itemNotices.push({
          monUid: mon.uid,
          monName: getSpeciesZh(mon.speciesId, mon.name),
          itemId: picked.key,
          itemNameZh: `捡拾：${picked.nameZh}`,
          action: 'stolen_kept',
        });
      }
    }

    // Restore original party slot ordering so battle-lead reordering never shuffles the player's party.
    // Always retain fainted mons in the exported array so server applyReleaseOnFaint can return held items & log fallenMons!
    const orderIdx = new Map(this.originalOrderUids.map((uid, idx) => [uid, idx]));
    const finalParty = [...clonedParty].sort(
      (a, b) => (orderIdx.get(a.uid) ?? 999) - (orderIdx.get(b.uid) ?? 999)
    );

    return {
      party: finalParty,
      bag: clonedBag,
      itemNotices,
    };
  }

  public exportSyncedParty(): RogueMonInstance[] {
    return this.exportSyncedPartyWithItemRestore().party;
  }

  private mapActiveMon(
    simMon: SimPokemon | undefined,
    sideMap: Map<SimPokemon, RogueMonInstance>,
    isEnemy = false
  ): BattleActiveMonView | null {
    if (!simMon) return null;
    const src = sideMap.get(simMon);
    const level = src?.level ?? simMon.level;
    const illusionTarget = (simMon as unknown as { illusion?: SimPokemon | null }).illusion ?? null;
    const isTransformed = this.isSimTransformed(simMon);

    const displaySpeciesId = illusionTarget ? illusionTarget.species.id : simMon.species.id;
    const displayDexNum = illusionTarget ? illusionTarget.species.num : simMon.species.num;
    const displayName = illusionTarget
      ? illusionTarget.name
      : isTransformed
        ? simMon.species.name
        : simMon.name;
    const displayShiny = illusionTarget
      ? Boolean(sideMap.get(illusionTarget)?.shiny ?? illusionTarget.set?.shiny)
      : isTransformed
        ? (this.transformedShinyMap.get(simMon) ?? Boolean(src?.shiny))
        : Boolean(src?.shiny);
    const displayTypes =
      illusionTarget && isEnemy ? [...illusionTarget.getTypes()] : [...simMon.getTypes()];
    const displayAbility =
      illusionTarget && isEnemy
        ? ''
        : simMon.ability
          ? getAbilityZh(simMon.ability, simMon.ability)
          : '';

    return {
      uid: src?.uid ?? simMon.name,
      speciesId: displaySpeciesId,
      dexNum: displayDexNum,
      name: displayName,
      types: displayTypes,
      level,
      exp: src?.exp ?? expForLevel(level),
      prevLevelExp: expForLevel(level),
      nextLevelExp: src?.nextLevelExp ?? expForLevel(level + 1),
      hp: simMon.fainted ? 0 : Math.max(0, simMon.hp),
      maxHp: simMon.maxhp,
      status: simMon.fainted ? '' : String(simMon.status || ''),
      item: simMon.item ? translateItemName(simMon.item) : '',
      itemId: simMon.item || '',
      ability: displayAbility,
      shiny: displayShiny,
      fainted: simMon.fainted,
      boosts: { ...(simMon.boosts as unknown as Record<string, number>) },
      volatiles: (() => {
        const list = extractTimedMap(
          simMon.volatiles as unknown as Record<string, unknown>,
          (id) => VOLATILE_ZH[id] ?? null
        );
        const fbSet = (this.battle as unknown as { __patchFrostbittenMons?: Set<SimPokemon> }).__patchFrostbittenMons;
        if (fbSet?.has(simMon) && !simMon.fainted) {
          list.unshift({ id: 'frostbite', label: '冻伤' });
        }
        return list;
      })(),
      terastallizedType:
        (simMon as unknown as { terastallized?: string }).terastallized ||
        this.teraMap.get(simMon)?.teraType,
      isDynamaxed: Boolean((simMon.volatiles as Record<string, unknown>)?.dynamax),
      isMega: isMegaSpecies(simMon.species),
      isPrimal: isPrimalSpecies(simMon.species),
      isUltraBurst: simMon.species.id === 'necrozmaultra',
      uniqueRarity: src?.uniqueMeta?.rarity,
      isRevised: Boolean(this.config.patchMode && hasSpeciesProfileRevision(displaySpeciesId)),
      hasMissingPp: simMon.moveSlots.some((s) => s.pp < s.maxpp),
    };
  }

  public getSnapshot(): BattleSnapshot {
    const req = this.battle.p1.activeRequest as
      | {
          forceSwitch?: boolean[];
          side?: { pokemon?: Array<{ reviving?: boolean }> };
          active?: Array<{
            trapped?: boolean;
            maybeTrapped?: boolean;
            canMegaEvo?: boolean;
            canUltraBurst?: boolean;
            canZMove?: Array<{ move: string; target: string } | null>;
            canDynamax?: boolean;
            canTerastallize?: string;
            maxMoves?: { maxMoves: Array<{ move: string; target: string; disabled?: boolean }> };
            moves: Array<{
              id: string;
              move: string;
              target?: string;
              pp: number;
              maxpp: number;
              disabled?: boolean | string;
            }>;
          } | null>;
        }
      | undefined;

    const activeControlSlot = this.getCurrentControlSlot();
    const playerActiveSim = this.battle.p1.active[activeControlSlot] ?? this.battle.p1.active[0];
    const playerActiveSrc = playerActiveSim ? this.p1SimToMon.get(playerActiveSim) : undefined;
    const playerTypes = playerActiveSim ? playerActiveSim.getTypes() : [];
    const playerTeraInfo = playerActiveSim ? this.teraMap.get(playerActiveSim) : undefined;
    const playerStabTypes = playerTeraInfo
      ? Array.from(new Set([...playerTypes, ...playerTeraInfo.originalTypes, playerTeraInfo.teraType]))
      : playerTypes;
    const enemyActiveSim = this.battle.p2.active.find((p) => p && !p.fainted) ?? this.battle.p2.active[0];

    const forceSwitch =
      Boolean(req?.forceSwitch?.some(Boolean)) && this.outcome === 'ONGOING';
    const reviving =
      forceSwitch && Boolean(req?.side?.pokemon?.[activeControlSlot]?.reviving);
    const activeSlotReq = req?.active?.[activeControlSlot];
    const trapped = Boolean(activeSlotReq?.trapped || activeSlotReq?.maybeTrapped);
    const dynamaxVolatile = playerActiveSim
      ? ((playerActiveSim.volatiles as Record<string, { turns?: number }> | undefined)?.dynamax ?? null)
      : null;
    const isDynamaxed = Boolean(dynamaxVolatile);
    const dynamaxTurnsLeft =
      isDynamaxed && typeof dynamaxVolatile?.turns === 'number' && dynamaxVolatile.turns > 0
        ? dynamaxVolatile.turns
        : undefined;
    const rawMoves = activeSlotReq?.moves ?? [];
    const pendingHasToken = (tok: RegExp) => this.pendingDoublesChoices.some((c) => Boolean(c && tok.test(c)));
    const pendingMegaQueued = pendingHasToken(/\b(mega|ultra)\b/i);
    const pendingZQueued = pendingHasToken(/\bzmove\b/i);
    const pendingDmaxQueued = pendingHasToken(/\bdynamax\b/i) || this.pendingDoublesDynamaxSlots.size > 0;
    const pendingTeraQueued = pendingHasToken(/\bterastallize\b/i);
    const megaCharged = this.isPlayerGimmickCharged('mega') && !pendingMegaQueued;
    const zCharged = this.isPlayerGimmickCharged('zmove') && !pendingZQueued;
    const dmaxCharged = this.isPlayerGimmickCharged('dynamax') && !pendingDmaxQueued;
    const teraCharged = this.isPlayerGimmickCharged('tera') && !pendingTeraQueued;
    const activeMonUsedGimmick = Boolean(playerActiveSim && this.playerUsedGimmickSims.has(playerActiveSim));
    const canDynamaxNow =
      !forceSwitch &&
      this.outcome === 'ONGOING' &&
      dmaxCharged &&
      !activeMonUsedGimmick &&
      this.canSimDynamax('p1', playerActiveSim);
    const maxMovesArr =
      activeSlotReq?.maxMoves?.maxMoves ??
      (canDynamaxNow || isDynamaxed
        ? ((playerActiveSim as unknown as {
            getDynamaxRequest?: (skip?: boolean) => { maxMoves?: Array<{ move: string; target: string; disabled?: boolean }> } | null;
          } | undefined)?.getDynamaxRequest?.(true)?.maxMoves ?? [])
        : []);
    const matchup = (effectiveMoveId: string, moveType: string, category: string, effectiveTarget?: string) => {
      let effectivenessByTarget: Record<number, number> | undefined;
      if (category !== 'Status') {
        effectivenessByTarget = {};
        for (let foeIdx = 0; foeIdx < this.battle.p2.active.length; foeIdx++) {
          const foeSim = this.battle.p2.active[foeIdx];
          if (foeSim && !foeSim.fainted) {
            effectivenessByTarget[foeIdx + 1] = computeEffectiveTypeMultiplier(
              effectiveMoveId,
              moveType,
              playerActiveSim,
              foeSim,
              true,
              this.battle
            );
          }
        }
        if (this.doubles && (effectiveTarget === 'normal' || effectiveTarget === 'any')) {
          const allyIdx = activeControlSlot === 0 ? 1 : 0;
          const allySim = this.battle.p1.active[allyIdx];
          if (allySim && !allySim.fainted) {
            effectivenessByTarget[-(allyIdx + 1)] = computeEffectiveTypeMultiplier(
              effectiveMoveId,
              moveType,
              playerActiveSim,
              allySim,
              true,
              this.battle
            );
          }
        }
      }
      const primaryEff =
        category !== 'Status' && enemyActiveSim
          ? computeEffectiveTypeMultiplier(
              effectiveMoveId,
              moveType,
              playerActiveSim,
              enemyActiveSim,
              true,
              this.battle
            )
          : undefined;
      return {
        isStab: category !== 'Status' && playerStabTypes.includes(moveType),
        effectiveness: primaryEff,
        effectivenessByTarget,
      };
    };

    const availableMoves: BattleMoveChoice[] = rawMoves.map((m, idx) => {
      const baseDexMove = Dex.moves.get(m.id);
      const effectiveMoveId = isDynamaxed && maxMovesArr[idx]?.move ? maxMovesArr[idx].move : m.id;
      const dexMove = Dex.moves.get(effectiveMoveId);
      const isStruggle = effectiveMoveId === 'struggle';
      const liveSlot = isStruggle
        ? undefined
        : playerActiveSim?.moveSlots.find((s) => s.id === m.id) ??
          (rawMoves.length === (playerActiveSim?.moveSlots.length ?? 0)
            ? playerActiveSim?.moveSlots[idx]
            : undefined);
      const patchMove = !isDynamaxed ? getPatchModeMove(effectiveMoveId, this.config.patchMode) : undefined;
      let category =
        isDynamaxed && effectiveMoveId !== 'maxguard' && baseDexMove.exists
          ? baseDexMove.category
          : patchMove?.cat
            ? patchMove.cat
            : dexMove.exists
              ? dexMove.category
              : 'Physical';
      let moveType: string = patchMove?.t ?? (dexMove.exists ? dexMove.type : 'Normal');
      // Compute REAL Gen 8 Max Move base power (90-150 BP, never @pkmn/dex's placeholder 10!) (D20)
      let displayBasePower =
        isDynamaxed && maxMovesArr[idx]?.move
          ? getMaxMoveBasePower(baseDexMove)
          : patchMove?.bp !== undefined
            ? patchMove.bp
            : dexMove.exists
              ? dexMove.basePower
              : 0;

      // Dynamic live basePower & type for conditional moves (matches @pkmn/sim basePowerCallback)
      if (!isDynamaxed && playerActiveSim && dexMove.exists && category !== 'Status') {
        const curItemId = (playerActiveSim.item || '').toLowerCase().replace(/[^a-z0-9]/g, '');
        const fieldWeather = String(this.battle.field?.weather || '');
        const fieldTerrain = String(this.battle.field?.terrain || '');
        const isGrounded = typeof playerActiveSim.isGrounded === 'function' ? Boolean(playerActiveSim.isGrounded()) : true;

        if (effectiveMoveId === 'acrobatics') {
          if (!curItemId || curItemId === 'flyinggem') displayBasePower = 110;
        } else if (effectiveMoveId === 'return') {
          displayBasePower = Math.max(1, Math.floor(((playerActiveSim.happiness ?? 255) * 10) / 25));
        } else if (effectiveMoveId === 'facade') {
          if (playerActiveSim.status) displayBasePower = 140;
        } else if (effectiveMoveId === 'storedpower' || effectiveMoveId === 'powertrip') {
          const boosts = playerActiveSim.boosts ?? {};
          const posBoosts = Object.values(boosts).reduce((s, v) => s + (v > 0 ? v : 0), 0);
          displayBasePower = 20 + 20 * posBoosts;
        } else if (
          effectiveMoveId === 'eruption' ||
          effectiveMoveId === 'waterspout' ||
          effectiveMoveId === 'dragonenergy'
        ) {
          displayBasePower = Math.max(
            1,
            Math.floor((150 * playerActiveSim.hp) / Math.max(1, playerActiveSim.maxhp))
          );
        } else if (effectiveMoveId === 'weatherball' && curItemId !== 'utilityumbrella') {
          if (fieldWeather === 'sunnyday' || fieldWeather === 'desolateland') {
            moveType = 'Fire';
            displayBasePower = 100;
          } else if (fieldWeather === 'raindance' || fieldWeather === 'primordialsea') {
            moveType = 'Water';
            displayBasePower = 100;
          } else if (fieldWeather === 'sandstorm') {
            moveType = 'Rock';
            displayBasePower = 100;
          } else if (fieldWeather === 'hail' || fieldWeather === 'snow' || fieldWeather === 'snowscape') {
            moveType = 'Ice';
            displayBasePower = 100;
          }
        } else if (effectiveMoveId === 'terrainpulse' && isGrounded) {
          if (fieldTerrain === 'electricterrain') {
            moveType = 'Electric';
            displayBasePower = 100;
          } else if (fieldTerrain === 'grassyterrain') {
            moveType = 'Grass';
            displayBasePower = 100;
          } else if (fieldTerrain === 'mistyterrain') {
            moveType = 'Fairy';
            displayBasePower = 100;
          } else if (fieldTerrain === 'psychicterrain') {
            moveType = 'Psychic';
            displayBasePower = 100;
          }
        } else if (effectiveMoveId === 'expandingforce' && isGrounded && fieldTerrain === 'psychicterrain') {
          displayBasePower = 120;
        } else if (effectiveMoveId === 'terablast' && playerActiveSim.terastallized) {
          if (playerActiveSim.terastallized === 'Stellar') {
            displayBasePower = 100;
          } else {
            moveType = playerActiveSim.terastallized;
          }
          const getStatFn = (
            playerActiveSim as unknown as { getStat?: (s: string, u?: boolean, m?: boolean) => number }
          ).getStat;
          const atkStat =
            typeof getStatFn === 'function'
              ? getStatFn.call(playerActiveSim, 'atk', false, true)
              : (playerActiveSim.storedStats?.atk ?? 0);
          const spaStat =
            typeof getStatFn === 'function'
              ? getStatFn.call(playerActiveSim, 'spa', false, true)
              : (playerActiveSim.storedStats?.spa ?? 0);
          if (atkStat > spaStat) {
            category = 'Physical';
          }
        }
      }

      const isLockedSingleMove = rawMoves.length === 1 && !m.disabled;
      const ppVal = isStruggle ? 1 : (liveSlot ? liveSlot.pp : (m.pp ?? 1));
      const maxPpVal = isStruggle ? 1 : (liveSlot ? liveSlot.maxpp : (m.maxpp ?? ppVal));
      const disabledVal =
        isStruggle || isLockedSingleMove
          ? false
          : isDynamaxed
            ? Boolean(maxMovesArr[idx]?.disabled) || (liveSlot ? liveSlot.pp <= 0 : false)
            : Boolean(m.disabled) || (liveSlot ? liveSlot.pp <= 0 : false);

      const effectiveTarget =
        isDynamaxed && maxMovesArr[idx]?.target
          ? maxMovesArr[idx].target
          : (m.target ?? (dexMove.exists ? dexMove.target : undefined));

      const basePriority = isDynamaxed
        ? (dexMove.exists ? dexMove.priority : 0)
        : patchMove?.prio !== undefined
          ? patchMove.prio
          : playerActiveSim && dexMove.exists
            ? getEffectiveMovePriority(dexMove, playerActiveSim, this.battle)
            : dexMove.exists
              ? dexMove.priority
              : 0;
      const effectivePriority =
        !isDynamaxed &&
        basePriority === 0 &&
        playerActiveSim &&
        dexMove.exists &&
        isMoveAbilityDelayed(dexMove, playerActiveSim, this.battle)
          ? -0.1
          : basePriority;

      return {
        slotIndex: idx + 1,
        id: effectiveMoveId,
        name: dexMove.exists ? dexMove.name : m.move,
        type: moveType,
        category,
        target: effectiveTarget,
        basePower: displayBasePower,
        accuracy: patchMove?.acc !== undefined ? patchMove.acc : (dexMove.exists ? dexMove.accuracy : 100),
        shortDesc: getMoveDescZh(effectiveMoveId, dexMove.exists ? dexMove.shortDesc : ''),
        ...(patchMove ? { isRevised: true } : {}),
        pp: ppVal,
        maxPp: maxPpVal,
        disabled: disabledVal,
        priority: effectivePriority,
        ...matchup(effectiveMoveId, moveType, category, effectiveTarget),
      };
    });

    const STAT_LABEL_ZH: Record<string, string> = {
      atk: '攻击',
      def: '防御',
      spa: '特攻',
      spd: '特防',
      spe: '速度',
      accuracy: '命中率',
      evasion: '闪避率',
    };
    const Z_STATUS_EFFECT_ZH: Record<string, string> = {
      clearnegativeboost: '消除自身所有能力下降',
      crit2: '击中要害率提升 2 级',
      heal: '回复全部体力',
      healreplacement: '下只上场同伴回复全部体力',
      curse: '幽灵系回满体力，其他属性攻击+1',
      redirect: '吸引对手攻击',
    };
    const formatZMoveName = (zId: string, rawName: string, baseMv: ReturnType<typeof Dex.moves.get> | null): string => {
      if (zId.startsWith('z') && baseMv?.exists && baseMv.category === 'Status') {
        return `Z-${getMoveZh(baseMv.id, baseMv.name)}`;
      }
      return getMoveZh(zId, rawName);
    };
    const formatZMoveDesc = (
      zId: string,
      zDex: ReturnType<typeof Dex.moves.get>,
      baseMv: ReturnType<typeof Dex.moves.get> | null,
      zType: string
    ): string => {
      if (baseMv?.exists && baseMv.category === 'Status') {
        const zInfo = (baseMv as unknown as { zMove?: { boost?: Record<string, number>; effect?: string } }).zMove;
        const parts: string[] = [];
        if (zInfo?.boost) {
          const boostStr = Object.entries(zInfo.boost)
            .map(([k, v]) => `${STAT_LABEL_ZH[k] ?? k}+${v}`)
            .join('、');
          if (boostStr) parts.push(`自身${boostStr}`);
        }
        if (zInfo?.effect) {
          parts.push(Z_STATUS_EFFECT_ZH[zInfo.effect] ?? zInfo.effect);
        }
        const baseDesc = getMoveDescZh(baseMv.id, baseMv.shortDesc || '');
        const zPrefix = parts.length > 0 ? `Z 强化：${parts.join('，')}。` : 'Z 变化强化效果。';
        return baseDesc ? `${zPrefix}${baseDesc}` : zPrefix;
      }
      const dictDesc = getMoveDescZh(zId, '');
      if (dictDesc) return dictDesc;
      if (zDex.exists && zDex.shortDesc && !/Power is equal to the base move's Z-Power/i.test(zDex.shortDesc)) {
        return zDex.shortDesc;
      }
      return `全力释放的${getTypeZh(zType)}属性 Z 招式，必中且可穿透守住造成 25% 伤害。`;
    };
    const zMoveNames = activeSlotReq?.canZMove?.map((z, idx) => {
      if (!z) return null;
      const zId = z.move.toLowerCase().replace(/[^a-z0-9]/g, '');
      const baseMv = rawMoves[idx] ? Dex.moves.get(rawMoves[idx].id) : null;
      return formatZMoveName(zId, z.move, baseMv);
    });
    const zMovesMeta: Array<BattleTransformedMoveMeta | null> | undefined = activeSlotReq?.canZMove?.map((z, idx) => {
      if (!z) return null;
      const zId = z.move.toLowerCase().replace(/[^a-z0-9]/g, '');
      const zDex = Dex.moves.get(zId);
      const baseMv = rawMoves[idx] ? Dex.moves.get(rawMoves[idx].id) : null;
      const zType = zDex.exists ? zDex.type : (baseMv?.type ?? 'Normal');
      const bp = baseMv
        ? getZMoveBasePower(baseMv, z.move)
        : (zDex.exists && zDex.category !== 'Status' && zDex.basePower > 1 ? zDex.basePower : 0);
      return {
        id: zId,
        name: formatZMoveName(zId, z.move, baseMv),
        type: zType,
        category: baseMv?.category ?? (zDex.exists ? zDex.category : 'Physical'),
        target: z.target ?? (zDex.exists ? zDex.target : 'normal'),
        basePower: bp,
        accuracy: true,
        shortDesc: formatZMoveDesc(zId, zDex, baseMv, zType),
        priority: baseMv?.category === 'Status' ? availableMoves[idx]?.priority : (zDex.priority ?? 0),
        ...matchup(zId, zType, baseMv?.category ?? zDex.category, z.target ?? zDex.target),
      };
    });
    const maxMoveNames = maxMovesArr.map((mm) =>
      mm?.move ? getMoveZh(mm.move, mm.move) : null
    );
    const maxMovesMeta: Array<BattleTransformedMoveMeta | null> | undefined =
      maxMovesArr.length > 0
        ? maxMovesArr.map((mm, idx) => {
            if (!mm?.move) return null;
            const mDex = Dex.moves.get(mm.move);
            const baseMv = rawMoves[idx] ? Dex.moves.get(rawMoves[idx].id) : null;
            const bp = baseMv ? getMaxMoveBasePower(baseMv) : 100;
            const maxCategory =
              mm.move === 'maxguard'
                ? 'Status'
                : baseMv?.exists
                  ? baseMv.category
                  : (mDex.exists ? mDex.category : 'Physical');
            return {
              id: mm.move,
              name: getMoveZh(mm.move, mDex.exists ? mDex.name : mm.move),
              type: mDex.exists ? mDex.type : (baseMv?.type ?? 'Normal'),
              category: maxCategory,
              target: mm.target ?? (mDex.exists ? mDex.target : 'adjacentFoe'),
              basePower: bp,
              accuracy: true,
              shortDesc: getMoveDescZh(mm.move, mDex.exists ? mDex.shortDesc : ''),
              priority: mDex.exists ? mDex.priority : 0,
              ...matchup(mm.move, mDex.type, maxCategory, mm.target ?? mDex.target),
            };
          })
        : undefined;
    const activeTeraType = activeSlotReq?.canTerastallize || playerActiveSrc?.teraType || playerTypes[0] || 'Normal';
    const isUltraBurst = Boolean(activeSlotReq?.canUltraBurst && !activeSlotReq?.canMegaEvo);
    const ultraCharged =
      (this.enabledBattleGimmicks.includes('mega') && megaCharged) ||
      (this.enabledBattleGimmicks.includes('zmove') && zCharged);
    const effectiveCharges: GimmickChargeMap | undefined =
      this.gimmickCharges !== null
        ? Object.fromEntries(
            this.enabledBattleGimmicks.map((g) => {
              const ready =
                g === 'mega'
                  ? megaCharged
                  : g === 'zmove'
                    ? zCharged
                    : g === 'dynamax'
                      ? dmaxCharged
                      : teraCharged;
              return [g, ready];
            })
          )
        : undefined;
    const gimmickState: BattleGimmickState = {
      enabledInBattle: [...this.enabledBattleGimmicks],
      canMega:
        !forceSwitch &&
        this.outcome === 'ONGOING' &&
        !activeMonUsedGimmick &&
        Boolean(
          (this.enabledBattleGimmicks.includes('mega') && megaCharged && activeSlotReq?.canMegaEvo) ||
            (ultraCharged && activeSlotReq?.canUltraBurst)
        ),
      ...(isUltraBurst ? { isUltraBurst: true } : {}),
      canZMove:
        !forceSwitch &&
        this.outcome === 'ONGOING' &&
        (zCharged ||
          Boolean(
            playerActiveSim &&
              this.ultraBurstBonusZSim === playerActiveSim &&
              playerActiveSim.species.id === 'necrozmaultra' &&
              playerActiveSim.item === 'ultranecroziumz' &&
              !pendingZQueued
          )) &&
        (!activeMonUsedGimmick ||
          Boolean(
            playerActiveSim &&
              playerActiveSim.species.id === 'necrozmaultra' &&
              playerActiveSim.item === 'ultranecroziumz'
          )) &&
        this.enabledBattleGimmicks.includes('zmove') &&
        Boolean(activeSlotReq?.canZMove?.some(Boolean)),
      zMoveNames,
      zMovesMeta,
      canDynamax: canDynamaxNow,
      isDynamaxed,
      ...(dynamaxTurnsLeft !== undefined ? { dynamaxTurnsLeft } : {}),
      maxMoveNames: maxMoveNames.length > 0 ? maxMoveNames : undefined,
      maxMovesMeta,
      canTera:
        !forceSwitch &&
        this.outcome === 'ONGOING' &&
        teraCharged &&
        !activeMonUsedGimmick &&
        this.enabledBattleGimmicks.includes('tera') &&
        !this.playerTeraMonUid &&
        Boolean(
          playerActiveSim &&
            !playerActiveSim.fainted &&
            !isMegaSpecies(playerActiveSim.species) &&
            !isPrimalSpecies(playerActiveSim.species) &&
            !isDynamaxed &&
            (this.battle.gen >= 9
              ? Boolean(activeSlotReq?.canTerastallize)
              : activeSlotReq?.canTerastallize || !(playerActiveSim as unknown as { terastallized?: string }).terastallized)
        ),
      activeTeraType,
      playerTeraMonUid: this.playerTeraMonUid ?? undefined,
      dynamaxTeraNotice: this.dynamaxTeraNotice,
      ...(effectiveCharges ? { charges: effectiveCharges } : {}),
    };

    const activeSet = new Set(this.battle.p1.active.filter(Boolean));
    const fbSetParty = (this.battle as unknown as { __patchFrostbittenMons?: Set<SimPokemon> }).__patchFrostbittenMons;
    const playerParty: BattlePartyMemberView[] = this.battle.p1.pokemon.map((simMon, idx) => {
      const src = this.p1SimToMon.get(simMon);
      const isTransformed = this.isSimTransformed(simMon);
      return {
        slotIndex: idx + 1,
        uid: src?.uid ?? `p1_${idx}`,
        speciesId: isTransformed ? (src?.speciesId ?? simMon.baseSpecies.id) : simMon.species.id,
        dexNum: isTransformed ? (src?.dexNum ?? simMon.baseSpecies.num) : simMon.species.num,
        name: isTransformed ? (src?.name ?? simMon.baseSpecies.name) : simMon.name,
        level: src?.level ?? simMon.level,
        hp: simMon.fainted ? 0 : Math.max(0, simMon.hp),
        maxHp: simMon.maxhp,
        status: simMon.fainted ? '' : String(simMon.status || (fbSetParty?.has(simMon) ? 'fb' : '')),
        fainted: simMon.fainted,
        active: activeSet.has(simMon),
        shiny: Boolean(src?.shiny),
        item: simMon.item || '',
        hasMissingPp: simMon.moveSlots.some((s) => s.pp < s.maxpp),
      };
    });

    const playerActives = this.battle.p1.active
      .map((m) => this.mapActiveMon(m, this.p1SimToMon, false))
      .filter((x): x is BattleActiveMonView => Boolean(x));

    const enemyActives = this.battle.p2.active
      .map((m) => this.mapActiveMon(m, this.p2SimToMon, true))
      .filter((x): x is BattleActiveMonView => Boolean(x));

    const fieldRaw = this.battle.field as unknown as {
      weatherState?: { duration?: number };
      weatherData?: { duration?: number };
      terrainState?: { duration?: number };
      terrainData?: { duration?: number };
    };
    const rawWeatherDur = fieldRaw.weatherState?.duration ?? fieldRaw.weatherData?.duration;
    const rawTerrainDur = fieldRaw.terrainState?.duration ?? fieldRaw.terrainData?.duration;

    const pendingSwitchUids = this.pendingDoublesChoices
      .map((c) => {
        const m = /^switch\s+(\d+)$/.exec(c || '');
        if (!m) return null;
        const simMon = this.battle.p1.pokemon[Number(m[1]) - 1];
        return simMon ? (this.p1SimToMon.get(simMon)?.uid ?? null) : null;
      })
      .filter((u): u is string => Boolean(u));

    const pendingDoublesChoicesList = this.pendingDoublesChoices
      .map((choice, slotIdx) => {
        if (!choice || choice === 'pass') return null;
        return { slot: slotIdx, label: this.pendingDoublesLabels[slotIdx] ?? '已选' };
      })
      .filter((x): x is { slot: number; label: string } => Boolean(x));

    const livingWildEnemiesNow = this.battle.p2.active.filter((p) => p && !p.fainted);
    const wildTargetSrc = livingWildEnemiesNow.length === 1 ? this.p2SimToMon.get(livingWildEnemiesNow[0]) : undefined;
    const wildTargetSpId = wildTargetSrc?.speciesId ?? livingWildEnemiesNow[0]?.baseSpecies.id;
    const speciesClauseBlocked = Boolean(
      this.config.kind === 'WILD' &&
        wildTargetSpId &&
        this.config.activeCurses?.includes('curse_species_clause') &&
        this.playerParty.some((m) => getBaseEggSpeciesId(m.speciesId) === getBaseEggSpeciesId(wildTargetSpId))
    );

    return {
      turn: this.battle.turn,
      kind: this.config.kind,
      doubles: this.doubles,
      enemyName: this.config.enemyName,
      outcome: this.outcome,
      forceSwitch,
      ...(reviving ? { reviving: true } : {}),
      trapped,
      ...(speciesClauseBlocked ? { speciesClauseBlocked: true } : {}),
      ...(this.lastBallRejected ? { lastBallRejected: true } : {}),
      ...(this.lastHealRejected ? { lastHealRejected: true } : {}),
      pendingSwitchUids: pendingSwitchUids.length > 0 ? pendingSwitchUids : undefined,
      pendingDoublesChoices: pendingDoublesChoicesList.length > 0 ? pendingDoublesChoicesList : undefined,
      itemRecovery: this.itemRecovery,
      turnCues: this.turnCues.length ? [...this.turnCues] : undefined,
      lastTurnMoves: this.lastTurnMoves.length > 0 ? [...this.lastTurnMoves] : undefined,
      canCatch:
        this.config.kind === 'WILD' &&
        livingWildEnemiesNow.length === 1 &&
        this.outcome === 'ONGOING' &&
        !forceSwitch,
      canRun:
        this.config.kind === 'WILD' &&
        this.outcome === 'ONGOING' &&
        !forceSwitch &&
        !this.isPlayerMonTrappedForWildRun(activeControlSlot),
      weather: String(this.battle.field.weather || ''),
      weatherTurns: typeof rawWeatherDur === 'number' && rawWeatherDur > 0 ? rawWeatherDur : undefined,
      terrain: String(this.battle.field.terrain || ''),
      terrainTurns: typeof rawTerrainDur === 'number' && rawTerrainDur > 0 ? rawTerrainDur : undefined,
      pseudoWeathers: extractTimedMap(
        this.battle.field.pseudoWeather as unknown as Record<string, unknown>,
        (id) => PSEUDO_WEATHER_ZH[id] ?? null
      ),
      playerSideEffects: extractTimedMap(
        this.battle.p1.sideConditions as unknown as Record<string, unknown>,
        (id) => translateSideCondition(id)
      ),
      enemySideEffects: extractTimedMap(
        this.battle.p2.sideConditions as unknown as Record<string, unknown>,
        (id) => translateSideCondition(id)
      ),
      playerHazards: Object.keys(this.battle.p1.sideConditions || {}).map(translateSideCondition),
      enemyHazards: Object.keys(this.battle.p2.sideConditions || {}).map(translateSideCondition),
      activeControlSlot,
      playerActive: playerActives[activeControlSlot] ?? playerActives[0] ?? null,
      enemyActive: enemyActives[0] ?? null,
      playerActives,
      enemyActives,
      playerParty,
      enemyPartyRemaining: this.battle.p2.pokemon.filter((p) => !p.fainted).length,
      enemyPartyTotal: this.battle.p2.pokemon.length,
      availableMoves,
      gimmickState,
      ...(this.gimmickCharges !== null ? { gimmickCharges: { ...this.gimmickCharges } } : {}),
      logs: [...this.logs],
      caughtMon: this.caughtMon,
      expGainedTotal: this.expGainedTotal,
      moneyReward: this.moneyReward,
      faintedInBattle: this.faintedPlayerSimsThisBattle.size,
      // sim positions change on switches. The original binding survives revival and evolution.
      faintedPlayerUids: Array.from(this.p1SimToMon)
        .filter(([sim]) => this.faintedPlayerSimsThisBattle.has(sim))
        .map(([, member]) => member.uid),
    };
  }
}
