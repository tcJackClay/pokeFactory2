import { Dex } from '@pkmn/dex';
import { Battle, type Pokemon as SimPokemon } from '@pkmn/sim';
import {
  BOOST_STAT_ZH,
  getAbilityZh,
  getMoveDescZh,
  getMoveZh,
  getSpeciesZh,
  getTerrainZh,
  getTypeZh,
  getWeatherZh,
} from '@rogue/assets';
import type {
  BagHealItemId,
  BattleActiveMonView,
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
  PostBattleItemNotice,
  RogueMonInstance,
  RunBag,
} from '@rogue/shared';
import { chooseEnemyAction, getTypeMultiplier } from './ai.js';
import { calculateCaptureAttempt } from './capture.js';
import { applyExpGain, calculateDefeatExp } from './experience.js';
import { applyPostTrainerNatureEvGain, expForLevel, toShowdownSet } from './monFactory.js';

const PSEUDO_WEATHER_ZH: Record<string, string> = {
  trickroom: '戏法空间',
  gravity: '重力',
  magicroom: '魔法空间',
  wonderroom: '奇妙空间',
  mudsport: '玩泥巴',
  watersport: '玩水',
  fairylock: '妖精之锁',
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
  { nameZh: string; amount: number; cureStatus?: boolean; revive?: boolean; restorePp?: boolean }
> = {
  potion: { nameZh: '伤药', amount: 20 },
  'super-potion': { nameZh: '好伤药', amount: 60 },
  'hyper-potion': { nameZh: '厉害伤药', amount: 120 },
  'full-restore': { nameZh: '全复药', amount: 9999, cureStatus: true },
  revive: { nameZh: '活力碎片', amount: 0, revive: true },
  'max-ether': { nameZh: 'PP 多项全补剂', amount: 0, restorePp: true },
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
  sitrusberry: '文柚果',
  lumberry: '木子果',
  blacksludge: '黑色污泥',
  airballoon: '气球',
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
};

function translateItemName(raw?: string): string {
  if (!raw) return '';
  const key = raw.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (HELD_ITEM_ZH[key]) return HELD_ITEM_ZH[key];
  const dexItem = Dex.items.get(raw);
  if (dexItem.exists) {
    if (dexItem.megaStone) {
      const baseSpecies = Object.keys(dexItem.megaStone)[0];
      if (baseSpecies) {
        const spZh = getSpeciesZh(baseSpecies, baseSpecies);
        const xyMatch = dexItem.name.match(/\s([XY])$/);
        return `${spZh}进化石${xyMatch ? xyMatch[1] : ''}`;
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

const STATUS_ZH: Record<string, string> = {
  par: '麻痹',
  brn: '灼伤',
  psn: '中毒',
  tox: '剧毒',
  slp: '睡眠',
  frz: '冰冻',
};

function moveNeedsTarget(target?: string): boolean {
  return target === 'normal' || target === 'any' || target === 'adjacentFoe' || target === 'adjacentAllyOrSelf';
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
  private awardedEnemySims = new Set<SimPokemon>();
  private caughtMon: RogueMonInstance | null = null;
  private expGainedTotal = 0;
  private moneyReward = 0;
  private pendingDoublesChoices: string[] = [];
  private initialHeldItems = new Map<string, string>();
  private enabledBattleGimmicks: BattleGimmickId[] = [];
  private dynamaxTeraNotice?: string;
  private teraMap = new Map<SimPokemon, { teraType: string; originalTypes: string[] }>();
  private playerTeraMonUid: string | null = null;
  private enemyUsedTera = false;

  constructor(playerParty: RogueMonInstance[], enemyParty: RogueMonInstance[], config: BattleConfig) {
    this.originalOrderUids = playerParty.map((m) => m.uid);
    this.playerParty = structuredClone(playerParty);
    this.enemyParty = structuredClone(enemyParty);
    this.config = config;

    // Ensure living mons are placed at front so Showdown leads with healthy mons
    const alive = this.playerParty.filter((m) => m.currentHp > 0);
    const fainted = this.playerParty.filter((m) => m.currentHp <= 0);
    this.playerParty = [...alive, ...fainted];
    // Remember pre-battle held items (mirrors RememberPartyHeldItems in rogue_controller.c:6762)
    this.initialHeldItems = new Map(this.playerParty.map((m) => [m.uid, m.item || '']));

    this.doubles = Boolean(config.doubles) && alive.length >= 2 && this.enemyParty.length >= 2;
    const formatId = config.formatId || (this.doubles ? 'gen8doublescustomgame' : 'gen8customgame');

    this.battle = new Battle({
      formatid: formatId as never,
      p1: {
        name: 'Player',
        team: this.playerParty.map(toShowdownSet) as never,
      },
      p2: {
        name: config.enemyName,
        team: this.enemyParty.map(toShowdownSet) as never,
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

    // Skip Showdown Team Preview (enabled by default in gen8doublescustomgame)
    if ((this.battle.p1.activeRequest as { teamPreview?: boolean } | undefined)?.teamPreview) {
      this.battle.makeChoices('default', 'default');
    }

    // Resolve active battle gimmicks (GBA Challenge Frontier rule: Dynamax & Tera cannot coexist in the same battle)
    const requestedGimmicks = Array.from(new Set(config.enabledGimmicks ?? []));
    const activeGimmicks: BattleGimmickId[] = [];
    if (requestedGimmicks.includes('mega')) activeGimmicks.push('mega');
    if (requestedGimmicks.includes('zmove')) activeGimmicks.push('zmove');
    const hasDmax = requestedGimmicks.includes('dynamax');
    const hasTera = requestedGimmicks.includes('tera');
    if (hasDmax && hasTera) {
      const seedStr = `${config.battleSeed ?? ''}:${config.enemyName}:${this.enemyParty[0]?.uid ?? ''}`;
      let h = 2166136261 >>> 0;
      for (let i = 0; i < seedStr.length; i++) {
        h ^= seedStr.charCodeAt(i);
        h = Math.imul(h, 16777619);
      }
      if ((h & 1) === 0) {
        activeGimmicks.push('dynamax');
        this.dynamaxTeraNotice = '本场判定：极巨腕带激活（太晶珠暂休）';
      } else {
        activeGimmicks.push('tera');
        this.dynamaxTeraNotice = '本场判定：太晶珠激活（极巨腕带暂休）';
      }
    } else if (hasDmax) {
      activeGimmicks.push('dynamax');
    } else if (hasTera) {
      activeGimmicks.push('tera');
    }
    this.enabledBattleGimmicks = activeGimmicks;

    // Install authentic Gen 9 Terastallization STAB hook (2.0x matching original+Tera, 1.5x original & new Tera type)
    if (this.enabledBattleGimmicks.includes('tera')) {
      const origRunEvent = this.battle.runEvent.bind(this.battle);
      const teraMapRef = this.teraMap;
      this.battle.runEvent = ((
        eventid: string,
        target?: unknown,
        source?: unknown,
        sourceEffect?: { type?: string } | null,
        relayVar?: unknown,
        onEffect?: unknown,
        fastExit?: unknown
      ) => {
        const res = origRunEvent(
          eventid,
          target as never,
          source as never,
          sourceEffect as never,
          relayVar as never,
          onEffect as never,
          fastExit as never
        );
        if (eventid === 'ModifySTAB' && target && sourceEffect?.type) {
          const info = teraMapRef.get(target as SimPokemon);
          if (info) {
            const mvType = sourceEffect.type;
            if (mvType === info.teraType && info.originalTypes.includes(info.teraType)) {
              return 2;
            }
            if (mvType === info.teraType || info.originalTypes.includes(mvType)) {
              return Math.max(typeof res === 'number' ? res : 1, 1.5);
            }
          }
        }
        return res;
      }) as typeof this.battle.runEvent;
    }

    this.injectInitialPartyState();
    // Authentic Emerald Rogue Boss Opening Weather / Terrain (rogue_trainers.c:295-319)
    if (config.initialWeather) {
      try {
        this.battle.field.setWeather(config.initialWeather as never);
      } catch {
        // ignore unsupported weather id
      }
    }
    if (config.initialTerrain) {
      try {
        this.battle.field.setTerrain(config.initialTerrain as never);
      } catch {
        // ignore unsupported terrain id
      }
    }

    const firstEnemyName = getSpeciesZh(
      this.enemyParty[0]?.speciesId ?? '',
      this.enemyParty[0]?.name ?? '宝可梦'
    );
    this.appendLog(
      config.kind === 'WILD'
        ? `野生的 ${firstEnemyName} 出现了！`
        : `${config.enemyName} 发起了${this.doubles ? '双打' : ''}对战！`,
      'system'
    );
    if (config.initialWeather || config.initialTerrain) {
      const envNameMap: Record<string, string> = {
        sunnyday: '大晴天',
        raindance: '下雨',
        sandstorm: '沙暴',
        hail: '冰雹',
        grassyterrain: '青草场地',
        electricterrain: '电气场地',
        psychicterrain: '精神场地',
        mistyterrain: '薄雾场地',
      };
      const envZh =
        envNameMap[config.initialWeather ?? ''] ??
        envNameMap[config.initialTerrain ?? ''] ??
        '特殊场地';
      this.appendLog(`道馆领域展开：${envZh}生效！`, 'system');
    }
    if (this.dynamaxTeraNotice) {
      this.appendLog(`⚡ ${this.dynamaxTeraNotice}`, 'system');
    }
    this.lastParsedLogIndex = this.battle.log.length;
  }

  private applyTerastallize(side: 'p1' | 'p2', simMon: SimPokemon, teraType: string, monUid?: string) {
    if (this.teraMap.has(simMon)) return;
    const originalTypes = [...simMon.getTypes()];
    this.teraMap.set(simMon, { teraType, originalTypes });
    simMon.setType(teraType, true);
    if (side === 'p1') {
      this.playerTeraMonUid = monUid ?? simMon.name;
    } else {
      this.enemyUsedTera = true;
    }
    const actor = `${side === 'p1' ? '我方' : '敌方'} ${getSpeciesZh(simMon.species.id, simMon.name)}`;
    this.appendLog(`💎 ${actor} 太晶化为【${getTypeZh(teraType)}】属性！`, 'status');
  }

  private injectInitialPartyState() {
    for (const simMon of this.battle.p1.pokemon) {
      const src = this.p1SimToMon.get(simMon);
      if (!simMon || !src) continue;

      const baseMaxHp = (simMon as unknown as { baseMaxhp?: number }).baseMaxhp ?? simMon.maxhp;
      src.maxHp = baseMaxHp;
      if (src.currentHp <= 0) {
        simMon.hp = 0;
        simMon.fainted = true;
        simMon.status = 'fnt' as never;
        this.preBattleFaintedSims.add(simMon);
      } else {
        simMon.hp = Math.min(baseMaxHp, src.currentHp);
        if (src.status) {
          simMon.status = src.status as never;
        }
      }

      for (let mIdx = 0; mIdx < simMon.moveSlots.length; mIdx++) {
        const slot = simMon.moveSlots[mIdx];
        const srcMove = src.moves[mIdx];
        if (slot && srcMove) {
          const isFull = srcMove.pp >= srcMove.maxPp;
          slot.pp = isFull ? slot.maxpp : Math.max(0, Math.min(slot.maxpp, srcMove.pp));
          srcMove.maxPp = slot.maxpp;
          srcMove.pp = slot.pp;
        }
      }
    }
  }

  private appendLog(text: string, kind: BattleLogEntry['kind'] = 'info') {
    this.logs.push({
      id: this.logCounter++,
      turn: this.battle.turn,
      text,
      kind,
    });
    if (this.logs.length > 80) {
      this.logs = this.logs.slice(-80);
    }
  }

  private parseNewShowdownLogs() {
    const rawLines = this.battle.log.slice(this.lastParsedLogIndex);
    this.lastParsedLogIndex = this.battle.log.length;

    for (const line of rawLines) {
      if (!line.startsWith('|')) continue;
      const parts = line.split('|');
      const cmd = parts[1];

      if (cmd === 'move') {
        const actor = this.formatActor(parts[2]);
        const moveName = getMoveZh(parts[3] ?? '', parts[3] ?? '');
        this.appendLog(`${actor} 使出了 ${moveName}！`, 'attack');
      } else if (cmd === '-supereffective') {
        this.appendLog('效果绝佳！', 'damage');
      } else if (cmd === '-resisted') {
        this.appendLog('效果不是很理想…', 'info');
      } else if (cmd === '-immune') {
        this.appendLog('似乎没有效果…', 'info');
      } else if (cmd === '-crit') {
        this.appendLog('击中了要害！', 'damage');
      } else if (cmd === '-miss') {
        this.appendLog('但是没有命中！', 'info');
      } else if (cmd === '-status') {
        const actor = this.formatActor(parts[2]);
        const st = STATUS_ZH[parts[3]] ?? parts[3];
        this.appendLog(`${actor} 陷入了${st}状态！`, 'status');
      } else if (cmd === '-boost' || cmd === '-unboost') {
        const actor = this.formatActor(parts[2]);
        const stat = BOOST_STAT_ZH[parts[3]] ?? parts[3];
        const stage = Number(parts[4] || 1);
        const dir = cmd === '-boost' ? '提升了' : '降低了';
        this.appendLog(`${actor} 的${stat}${dir} ${stage} 级！`, 'status');
      } else if (cmd === '-weather' && parts[2] && parts[2] !== 'none') {
        this.appendLog(`天气变成了 ${getWeatherZh(parts[2])}！`, 'status');
      } else if (cmd === '-fieldstart' && parts[2]) {
        const clean = parts[2].replace(/^move:\s*/i, '');
        this.appendLog(`场地展开：${getTerrainZh(clean)}！`, 'status');
      } else if (cmd === '-sidestart' && parts[2] && parts[3]) {
        const sideLabel = parts[2].startsWith('p1') ? '我方场地' : '敌方场地';
        this.appendLog(`${sideLabel}布下了 ${translateSideCondition(parts[3])}！`, 'status');
      } else if (cmd === '-sideend' && parts[2] && parts[3]) {
        const sideLabel = parts[2].startsWith('p1') ? '我方场地' : '敌方场地';
        this.appendLog(`${sideLabel}的 ${translateSideCondition(parts[3])} 消散了！`, 'info');
      } else if (cmd === '-ability' && parts[2] && parts[3]) {
        const actor = this.formatActor(parts[2]);
        this.appendLog(`${actor} 的特性【${getAbilityZh(parts[3], parts[3])}】发动了！`, 'status');
      } else if (cmd === '-enditem' && parts[2] && parts[3]) {
        const actor = this.formatActor(parts[2]);
        this.appendLog(`${actor} 消耗了携带道具「${translateItemName(parts[3])}」！`, 'status');
      } else if (cmd === '-heal' && parts[2] && parts[4]?.includes('item:')) {
        const actor = this.formatActor(parts[2]);
        const itemRaw = parts[4].split('item:')[1]?.trim();
        this.appendLog(`${actor} 通过「${translateItemName(itemRaw)}」回复了体力！`, 'status');
      } else if (cmd === '-damage' && parts[2] && parts[4]?.includes('item:')) {
        const actor = this.formatActor(parts[2]);
        const itemRaw = parts[4].split('item:')[1]?.trim();
        this.appendLog(`${actor} 受到了「${translateItemName(itemRaw)}」的反伤！`, 'damage');
      } else if (cmd === '-mega' && parts[2]) {
        const actor = this.formatActor(parts[2]);
        this.appendLog(`🧬 ${actor} 触发了超级进化！`, 'status');
      } else if (cmd === '-zpower' && parts[2]) {
        const actor = this.formatActor(parts[2]);
        this.appendLog(`⚡ ${actor} 释放了全力 Z 力量！`, 'status');
      } else if (cmd === '-start' && parts[2] && parts[3]?.toLowerCase().includes('dynamax')) {
        const actor = this.formatActor(parts[2]);
        const isGmax = parts[3]?.toLowerCase().includes('gmax');
        this.appendLog(`🔴 ${actor} ${isGmax ? '超极巨化' : '极巨化'}了！`, 'status');
      } else if (cmd === '-end' && parts[2] && parts[3]?.toLowerCase().includes('dynamax')) {
        const actor = this.formatActor(parts[2]);
        this.appendLog(`${actor} 的极巨化结束了。`, 'info');
      } else if (cmd === 'faint') {
        const actor = this.formatActor(parts[2]);
        this.appendLog(`${actor} 倒下了！`, 'damage');
      } else if (cmd === 'switch' && this.battle.turn > 1) {
        const actor = this.formatActor(parts[2]);
        this.appendLog(`${actor} 上场了！`, 'info');
      }
    }
  }

  private formatActor(ident?: string): string {
    if (!ident) return '宝可梦';
    const isPlayer = ident.startsWith('p1');
    const rawName = ident.split(': ')[1] ?? ident;
    const zhName = getSpeciesZh(rawName, rawName);
    return isPlayer ? `我方 ${zhName}` : `敌方 ${zhName}`;
  }

  private syncAndCheckEnemyDefeats() {
    for (const simMon of this.battle.p1.pokemon) {
      const dst = this.p1SimToMon.get(simMon);
      if (!simMon || !dst) continue;

      const volatiles = simMon.volatiles as Record<string, unknown> | undefined;
      const isDynamaxed = Boolean(volatiles?.dynamax);
      const isTransformed = Boolean(volatiles?.transform);
      const baseMaxHp = (simMon as unknown as { baseMaxhp?: number }).baseMaxhp ?? simMon.maxhp;

      dst.maxHp = baseMaxHp;
      if (simMon.fainted) {
        dst.currentHp = 0;
        dst.status = '';
        if (!this.preBattleFaintedSims.has(simMon)) {
          this.faintedPlayerSimsThisBattle.add(simMon);
        }
      } else {
        // Restore true un-dynamaxed HP ratio if battle ends while Dynamaxed (never persist doubled Dynamax HP!)
        dst.currentHp =
          isDynamaxed && simMon.maxhp > 0
            ? Math.max(1, Math.min(baseMaxHp, Math.round((simMon.hp / simMon.maxhp) * baseMaxHp)))
            : Math.max(0, Math.min(baseMaxHp, simMon.hp));
        dst.status = String(simMon.status || '');
      }

      if (simMon.item) {
        const liveItem = Dex.items.get(simMon.item);
        dst.item = liveItem.exists ? liveItem.name : String(simMon.item);
      } else {
        dst.item = '';
      }

      if (!isTransformed) {
        for (let mIdx = 0; mIdx < simMon.moveSlots.length; mIdx++) {
          if (dst.moves[mIdx]) {
            dst.moves[mIdx].pp = simMon.moveSlots[mIdx].pp;
          }
        }
      }
    }

    for (const enemySim of this.battle.p2.pokemon) {
      if (enemySim.fainted && !this.awardedEnemySims.has(enemySim)) {
        this.awardedEnemySims.add(enemySim);
        const species = Dex.species.get(enemySim.species.id);
        const rawExp = calculateDefeatExp(enemySim.level, species.bst || 300, this.config.kind !== 'WILD');
        const expMult = this.config.activeCharms?.includes('charm_exp') ? 1.5 : 1.0;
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
          const zhName = getSpeciesZh(rec.speciesId, rec.name);
          const res = applyExpGain(rec, exp, this.config.levelCap, {
            softLevelCap: softCap,
            overLevel: allowOverLevel,
          });
          // Sync mid-battle level-up HP gain back onto the exact live Showdown simMon via object identity map
          if (res.leveledUp) {
            const simP = this.p1MonToSim.get(rec);
            if (simP && !simP.fainted) {
              const hpGain = Math.max(0, rec.maxHp - prevMaxHp);
              const simIsDmax = Boolean((simP.volatiles as Record<string, unknown>)?.dynamax);
              const simMutable = simP as unknown as { baseMaxhp?: number };
              simMutable.baseMaxhp = rec.maxHp;
              simP.maxhp = simIsDmax ? rec.maxHp * 2 : rec.maxHp;
              simP.hp = Math.min(simP.maxhp, simP.hp + (simIsDmax ? hpGain * 2 : hpGain));
            }
          }
          if (res.expGained > maxExpAwardedForKo) {
            maxExpAwardedForKo = res.expGained;
          }
          if (res.expGained > 0) {
            if (res.catchupApplied) {
              this.appendLog(`${zhName} 触发追赶经验，获得了 ${res.expGained} 点经验！`, 'exp');
            } else if (res.overLeveled) {
              this.appendLog(`${zhName} 突破上限获得了 ${res.expGained} 点经验！`, 'exp');
            } else {
              this.appendLog(`${zhName} 获得了 ${res.expGained} 点经验！`, 'exp');
            }
          } else if (res.softCapped) {
            this.appendLog(`${zhName} 已达当前软上限 Lv.${softCap}（战后将继续提升，阶段上限 Lv.${this.config.levelCap}）。`, 'exp');
          } else if (res.capped) {
            this.appendLog(`${zhName} 已达到当前阶段等级上限 Lv.${this.config.levelCap}。`, 'exp');
          }
          if (res.leveledUp) {
            this.appendLog(`${zhName} 升到了 Lv.${res.newLevel}！`, 'exp');
          }
          if (res.autoLearnedMoves && res.autoLearnedMoves.length > 0) {
            for (const mvId of res.autoLearnedMoves) {
              this.appendLog(`📚 ${zhName} 学会了新招式 ${getMoveZh(mvId, mvId)}！`, 'exp');
            }
          }
          if (res.queuedLearnMoves && res.queuedLearnMoves.length > 0) {
            for (const mvId of res.queuedLearnMoves) {
              this.appendLog(`💡 ${zhName} 想要学习 ${getMoveZh(mvId, mvId)}（战后可替换招式）！`, 'exp');
            }
          }
          if (res.canEvolveTo) {
            this.appendLog(`✨ ${zhName} 看起来可以进化了（战后可进化）！`, 'exp');
          }
        }
        this.expGainedTotal += maxExpAwardedForKo > 0 ? maxExpAwardedForKo : exp;
      }
    }

    if (this.battle.ended && this.outcome === 'ONGOING') {
      if (this.battle.winner === 'Player') {
        this.outcome = 'WIN';
        const baseMoney =
          this.config.kind === 'BOSS' ? 1500 : this.config.kind === 'TRAINER' ? 500 : 120;
        let bonusPct = 0;
        if (this.config.activeCharms?.includes('charm_bounty')) bonusPct += 50;
        if (this.config.activeCurses?.includes('curse_party_limit')) bonusPct += 30;
        if (this.config.activeCurses?.includes('curse_no_battle_heal')) bonusPct += 25;
        if (this.config.activeCurses?.includes('curse_shop_tax')) bonusPct += 20;
        if (this.config.activeCurses?.includes('curse_release_fainted')) bonusPct += 50;
        if (this.config.activeCurses?.includes('curse_wild_tough')) bonusPct += 35;
        if (this.config.activeCurses?.includes('curse_everstone')) bonusPct += 40;
        if (this.config.activeCurses?.includes('curse_species_clause')) bonusPct += 20;
        this.moneyReward = Math.round(baseMoney * (1 + bonusPct / 100));
        this.appendLog(`战斗胜利！获得赏金 ₽${this.moneyReward}。`, 'system');
      } else {
        this.outcome = 'LOSE';
        this.appendLog('你眼前一黑… 全部宝可梦都失去了战斗能力。', 'system');
      }
    }
  }

  private getActivePlayerMonInstance(slotIdx = 0): RogueMonInstance | null {
    const active = this.battle.p1.active[slotIdx];
    if (!active) return null;
    return this.p1SimToMon.get(active) ?? null;
  }

  private executeEnemyFreeTurn() {
    if (this.outcome !== 'ONGOING' || this.battle.ended) return;
    const enemyActive = this.battle.p2.active.find((p) => p && !p.fainted);
    const playerActive = this.battle.p1.active.find((p) => p && !p.fainted);
    if (!enemyActive || !playerActive) return;

    const enemyChoice = chooseEnemyAction(this.battle, this.config.kind, {
      difficulty: this.config.difficulty,
      stage: this.config.stage,
      isKeyTrainer: this.config.kind === 'BOSS',
    });
    const match = /^move\s+(\d+)/.exec(enemyChoice);
    const moveIdx = match ? Number(match[1]) - 1 : 0;
    const slot = enemyActive.moveSlots[moveIdx] ?? enemyActive.moveSlots[0];
    if (!slot) return;

    const move = this.battle.dex.getActiveMove(slot.id);
    if (typeof slot.pp === 'number' && slot.pp > 0) {
      slot.pp -= 1;
    }
    this.battle.useMove(move, enemyActive, playerActive);
    this.battle.checkFainted();
    this.battle.faintMessages();
    this.battle.turn += 1;

    // If the free attack KO'd our active mon, synchronize Showdown's request state so it never soft-locks
    if (playerActive.fainted) {
      const hasLivingBench = this.battle.p1.pokemon.some((p) => !p.fainted && !p.isActive);
      const anyLivingPlayer = this.battle.p1.pokemon.some((p) => !p.fainted);
      if (!anyLivingPlayer) {
        this.outcome = 'LOSE';
      } else if (hasLivingBench) {
        try {
          this.battle.makeRequest('switch');
        } catch {
          // Fallback: force direct switch request shape if Showdown already queued one
        }
      }
    }

    this.parseNewShowdownLogs();
    this.syncAndCheckEnemyDefeats();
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

  private finalizeTurnChoices(p1ChoiceStr: string) {
    const req1 = this.battle.p1.activeRequest as { forceSwitch?: boolean[] } | undefined;
    const req2 = this.battle.p2.activeRequest as { forceSwitch?: boolean[]; wait?: boolean } | undefined;

    if (req1?.forceSwitch && req2?.wait) {
      this.battle.makeChoices(p1ChoiceStr, '');
    } else {
      // Plan A: enemies only use Battle Gimmicks when player explicitly enabled the high-bounty toggle
      const enemyAllowedGimmicks = this.config.enemyGimmicksEnabled ? this.enabledBattleGimmicks : [];
      if (
        enemyAllowedGimmicks.includes('tera') &&
        !this.enemyUsedTera &&
        (this.config.kind === 'BOSS' || this.config.isKeyBattle)
      ) {
        const livingFoes = this.battle.p2.pokemon.filter((p) => !p.fainted);
        const enemyLead = this.battle.p2.active[0];
        if (enemyLead && !enemyLead.fainted && livingFoes.length <= 1 && !enemyLead.species.isMega) {
          const enemySrc = this.p2SimToMon.get(enemyLead);
          const teraType = enemySrc?.teraType || this.config.specialtyType || enemyLead.getTypes()[0] || 'Normal';
          this.applyTerastallize('p2', enemyLead, teraType, enemySrc?.uid);
        }
      }
      const p2Choice = chooseEnemyAction(this.battle, this.config.kind, {
        difficulty: this.config.difficulty,
        stage: this.config.stage,
        isKeyTrainer: this.config.kind === 'BOSS' || this.config.isKeyBattle,
        enabledGimmicks: enemyAllowedGimmicks,
      });
      this.battle.makeChoices(p1ChoiceStr, p2Choice);
    }

    this.pendingDoublesChoices = [];

    let safety = 0;
    while (!this.battle.ended && safety < 6) {
      const r1 = this.battle.p1.activeRequest as { wait?: boolean } | undefined;
      const r2 = this.battle.p2.activeRequest as { forceSwitch?: boolean[] } | undefined;
      if (r1?.wait && r2?.forceSwitch) {
        const p2Switch = chooseEnemyAction(this.battle, this.config.kind, {
          difficulty: this.config.difficulty,
          stage: this.config.stage,
          isKeyTrainer: this.config.kind === 'BOSS',
        });
        this.battle.makeChoices('', p2Switch);
        safety++;
      } else {
        break;
      }
    }

    this.parseNewShowdownLogs();
    this.syncAndCheckEnemyDefeats();
  }

  public submitAction(action: BattlePlayerAction): BattleSnapshot {
    if (this.outcome !== 'ONGOING') {
      return this.getSnapshot();
    }

    if (action.type === 'run') {
      if (this.config.kind !== 'WILD') {
        this.appendLog('训练家对战中无法逃跑！', 'system');
        return this.getSnapshot();
      }
      this.outcome = 'FLED';
      this.appendLog('顺利逃跑了！', 'system');
      this.syncAndCheckEnemyDefeats();
      return this.getSnapshot();
    }

    if (action.type === 'ball') {
      const livingWildEnemies = this.battle.p2.active.filter((p) => p && !p.fainted);
      if (this.config.kind !== 'WILD' || livingWildEnemies.length !== 1) {
        this.appendLog(
          this.config.kind !== 'WILD'
            ? '训练家对战中无法投掷精灵球！'
            : '双打野生战需先击败 1 只，仅剩 1 只目标时才能投球！',
          'system'
        );
        return this.getSnapshot();
      }
      const enemyActive = livingWildEnemies[0];
      if (!enemyActive || enemyActive.fainted) return this.getSnapshot();

      const enemyZh = getSpeciesZh(enemyActive.species.id, enemyActive.name);
      const speciesId = enemyActive.species.id;
      const attempt = calculateCaptureAttempt({
        ballId: action.ballId,
        currentHp: enemyActive.hp,
        maxHp: enemyActive.maxhp,
        status: String(enemyActive.status || ''),
        turn: this.battle.turn,
        isDarkRoom: this.config.enemyName.includes('巢穴') || this.config.enemyName.includes('洞'),
        speciesId,
        stage: this.config.stage ?? 0,
        speciesCatchCount: this.config.speciesCatchCounts?.[speciesId] ?? 0,
        charmMultiplier:
          (this.config.activeCharms?.includes('charm_catching') ? 1.8 : 1.0) *
          (this.config.wildCaptureBonusMult ?? 1.0),
      });

      this.appendLog(`投出了 ${attempt.ballNameZh}！`, 'capture');
      if (attempt.caught) {
        const caughtSrc = this.p2SimToMon.get(enemyActive) ?? this.enemyParty[0];
        const caught = structuredClone(caughtSrc);
        const caughtBaseMaxHp = (enemyActive as unknown as { baseMaxhp?: number }).baseMaxhp ?? enemyActive.maxhp;
        const caughtIsDmax = Boolean((enemyActive.volatiles as Record<string, unknown>)?.dynamax);
        caught.maxHp = caughtBaseMaxHp;
        caught.currentHp =
          caughtIsDmax && enemyActive.maxhp > 0
            ? Math.max(1, Math.min(caughtBaseMaxHp, Math.round((enemyActive.hp / enemyActive.maxhp) * caughtBaseMaxHp)))
            : Math.max(1, Math.min(caughtBaseMaxHp, enemyActive.hp));
        caught.status = String(enemyActive.status || '');
        caught.pokeball = action.ballId;

        this.caughtMon = caught;
        this.outcome = 'CAUGHT';
        this.moneyReward = 150;
        this.appendLog(`✨ 摇晃了 3 次——成功收服了 ${enemyZh}！`, 'capture');
        this.syncAndCheckEnemyDefeats();
        return this.getSnapshot();
      } else {
        this.appendLog(`精灵球摇晃了 ${attempt.shakes} 次，${enemyZh} 挣脱出来了！`, 'capture');
        this.executeEnemyFreeTurn();
        return this.getSnapshot();
      }
    }

    if (action.type === 'heal') {
      if (this.config.activeCurses?.includes('curse_no_battle_heal')) {
        this.appendLog('【禁药诅咒】生效中，战斗内无法使用恢复类道具！', 'system');
        return this.getSnapshot();
      }
      const item = HEAL_ITEMS[action.itemId];
      if (!item) return this.getSnapshot();

      const controlSlot = this.getCurrentControlSlot();
      const activeSim = this.battle.p1.active[controlSlot] ?? this.battle.p1.active[0];
      let targetIdx = action.partySlot ? action.partySlot - 1 : this.battle.p1.pokemon.indexOf(activeSim);
      if (item.revive && !action.partySlot) {
        const faintedIdx = this.battle.p1.pokemon.findIndex((p) => p.fainted);
        if (faintedIdx >= 0) targetIdx = faintedIdx;
      }
      const simMon = this.battle.p1.pokemon[targetIdx];
      if (!simMon) return this.getSnapshot();

      if (item.revive) {
        if (!simMon.fainted) {
          this.appendLog('当前队伍中没有需要复活的濒死宝可梦。', 'system');
          return this.getSnapshot();
        }
        simMon.fainted = false;
        simMon.status = '' as never;
        simMon.hp = Math.max(1, Math.floor(simMon.maxhp / 2));
        this.appendLog(
          `使用了 ${item.nameZh}，${getSpeciesZh(simMon.species.id, simMon.name)} 重新恢复了战斗能力！`,
          'status'
        );
      } else if (item.restorePp) {
        if (simMon.fainted) {
          this.appendLog('无法对失去战斗能力的宝可梦使用 PP 恢复道具。', 'system');
          return this.getSnapshot();
        }
        for (const slot of simMon.moveSlots) {
          slot.pp = slot.maxpp;
        }
        this.appendLog(
          `对 ${getSpeciesZh(simMon.species.id, simMon.name)} 使用了 ${item.nameZh}，所有招式 PP 已回满！`,
          'status'
        );
      } else {
        if (simMon.fainted) {
          this.appendLog('无法对失去战斗能力的宝可梦使用伤药。', 'system');
          return this.getSnapshot();
        }
        const before = simMon.hp;
        simMon.hp = Math.min(simMon.maxhp, simMon.hp + item.amount);
        if (item.cureStatus) {
          simMon.status = '' as never;
        }
        const healed = simMon.hp - before;
        this.appendLog(
          `对 ${getSpeciesZh(simMon.species.id, simMon.name)} 使用了 ${item.nameZh}，回复了 ${healed} 点体力！`,
          'status'
        );
      }
      this.pendingDoublesChoices = [];
      this.syncAndCheckEnemyDefeats();
      this.executeEnemyFreeTurn();
      return this.getSnapshot();
    }

    // Standard Showdown move / switch (+ Mega / Z-Move / Dynamax / Terastallize activation)
    const resolvePlayerGimmickSuffix = (slotIdx: number, moveSlot: number, gimmick?: BattleGimmickId): string => {
      if (!gimmick || !this.enabledBattleGimmicks.includes(gimmick)) return '';
      const activeReq = (this.battle.p1.activeRequest as {
        active?: Array<{
          canMegaEvo?: boolean;
          canZMove?: Array<{ move: string } | null>;
          canDynamax?: boolean;
        } | null>;
      } | undefined)?.active?.[slotIdx];
      const activeSim = this.battle.p1.active[slotIdx];
      if (!activeReq || !activeSim || activeSim.fainted) return '';

      if (gimmick === 'mega' && activeReq.canMegaEvo) {
        return ' mega';
      }
      if (gimmick === 'zmove' && activeReq.canZMove?.[moveSlot - 1]) {
        return ' zmove';
      }
      if (gimmick === 'dynamax' && activeReq.canDynamax) {
        return ' dynamax';
      }
      if (
        gimmick === 'tera' &&
        !this.playerTeraMonUid &&
        !activeSim.species.isMega &&
        !(activeSim.volatiles as Record<string, unknown>)?.dynamax
      ) {
        const src = this.p1SimToMon.get(activeSim);
        const teraType = src?.teraType || activeSim.getTypes()[0] || 'Normal';
        this.applyTerastallize('p1', activeSim, teraType, src?.uid);
      }
      return '';
    };

    if (!this.doubles) {
      let p1Choice: string;
      if (action.type === 'move') {
        const suffix = resolvePlayerGimmickSuffix(0, action.moveSlot, action.gimmick);
        p1Choice = `move ${action.moveSlot}${suffix}`;
      } else {
        p1Choice = `switch ${action.partySlot}`;
      }
      this.finalizeTurnChoices(p1Choice);
      return this.getSnapshot();
    }

    // Doubles: collect choice for each active slot
    const req = this.battle.p1.activeRequest as
      | {
          forceSwitch?: boolean[];
          active?: Array<{ moves: Array<{ id: string; target?: string }> } | null>;
        }
      | undefined;

    const slot = this.getCurrentControlSlot();
    let choiceToken: string;

    if (action.type === 'switch') {
      choiceToken = `switch ${action.partySlot}`;
    } else {
      const moveReq = req?.active?.[slot]?.moves?.[action.moveSlot - 1];
      const dexMove = moveReq ? Dex.moves.get(moveReq.id) : null;
      const targetStr = moveReq?.target ?? dexMove?.target;
      const livingFoeIdx = this.battle.p2.active.findIndex((p) => p && !p.fainted);
      const targetSlot = action.targetSlot ?? (livingFoeIdx >= 0 ? livingFoeIdx + 1 : 1);
      const suffix = resolvePlayerGimmickSuffix(slot, action.moveSlot, action.gimmick);
      choiceToken = moveNeedsTarget(targetStr)
        ? `move ${action.moveSlot} +${targetSlot}${suffix}`
        : `move ${action.moveSlot}${suffix}`;
    }

    this.pendingDoublesChoices[slot] = choiceToken;

    // Auto-fill 'pass' for fainted or non-forced slots
    const totalSlots = req?.forceSwitch ? req.forceSwitch.length : (req?.active?.length ?? 2);
    for (let i = 0; i < totalSlots; i++) {
      if (this.pendingDoublesChoices[i] !== undefined) continue;
      if (req?.forceSwitch && !req.forceSwitch[i]) {
        this.pendingDoublesChoices[i] = 'pass';
      } else if (!req?.forceSwitch) {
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
      this.finalizeTurnChoices(this.pendingDoublesChoices.slice(0, totalSlots).join(', '));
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
      if (mon.currentHp <= 0) continue; // Ignore fainted mons (rogue_controller.c:6808)

      const preItem = this.initialHeldItems.get(mon.uid) ?? '';
      const endItem = mon.item || '';
      const preId = normalizeItemId(preItem);
      const endId = normalizeItemId(endItem);

      if (preId === endId) continue;

      const monName = getSpeciesZh(mon.speciesId, mon.name);

      if (!preId && endId) {
        if (allowThief) {
          itemNotices.push({
            monUid: mon.uid,
            monName,
            itemId: endId,
            itemNameZh: translateItemName(endItem),
            action: 'stolen_kept',
          });
        } else {
          mon.item = '';
          itemNotices.push({
            monUid: mon.uid,
            monName,
            itemId: endId,
            itemNameZh: translateItemName(endItem),
            action: 'stolen_reverted',
          });
        }
        continue;
      }

      if (preId) {
        const dexItem = Dex.items.get(preItem);
        const isBerry = Boolean(dexItem.isBerry || preId.endsWith('berry'));
        const itemNameZh = translateItemName(preItem);

        if (isBerry) {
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
          mon.item = preItem;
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

    // Authentic Emerald Rogue 2.0: Post-Trainer Nature EV Gain (rogue_controller.c:6591-6604)
    if (
      this.config.kind !== 'WILD' &&
      this.outcome === 'WIN' &&
      this.config.evGain !== false
    ) {
      for (const mon of clonedParty) {
        if (mon.currentHp > 0) {
          applyPostTrainerNatureEvGain(mon);
        }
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
    sideMap: Map<SimPokemon, RogueMonInstance>
  ): BattleActiveMonView | null {
    if (!simMon) return null;
    const src = sideMap.get(simMon);
    const level = src?.level ?? simMon.level;
    return {
      uid: src?.uid ?? simMon.name,
      speciesId: simMon.species.id,
      dexNum: simMon.species.num,
      name: simMon.name,
      types: [...simMon.getTypes()],
      level,
      exp: src?.exp ?? expForLevel(level),
      prevLevelExp: expForLevel(level),
      nextLevelExp: src?.nextLevelExp ?? expForLevel(level + 1),
      hp: simMon.fainted ? 0 : Math.max(0, simMon.hp),
      maxHp: simMon.maxhp,
      status: simMon.fainted ? '' : String(simMon.status || ''),
      item: simMon.item ? translateItemName(simMon.item) : '',
      itemId: simMon.item || '',
      ability: simMon.ability ? getAbilityZh(simMon.ability, simMon.ability) : '',
      shiny: Boolean(src?.shiny),
      fainted: simMon.fainted,
      boosts: { ...(simMon.boosts as unknown as Record<string, number>) },
      volatiles: extractTimedMap(
        simMon.volatiles as unknown as Record<string, unknown>,
        (id) => VOLATILE_ZH[id] ?? null
      ),
      terastallizedType: this.teraMap.get(simMon)?.teraType,
      isDynamaxed: Boolean((simMon.volatiles as Record<string, unknown>)?.dynamax),
      isMega: Boolean(simMon.species.isMega),
    };
  }

  public getSnapshot(): BattleSnapshot {
    const req = this.battle.p1.activeRequest as
      | {
          forceSwitch?: boolean[];
          active?: Array<{
            canMegaEvo?: boolean;
            canZMove?: Array<{ move: string; target: string } | null>;
            canDynamax?: boolean;
            maxMoves?: { maxMoves: Array<{ move: string; target: string; disabled?: boolean }> };
            moves: Array<{
              id: string;
              move: string;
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
    const enemyActiveSim = this.battle.p2.active.find((p) => p && !p.fainted) ?? this.battle.p2.active[0];
    const enemyTypes = enemyActiveSim ? enemyActiveSim.getTypes() : [];

    const forceSwitch =
      Boolean(req?.forceSwitch?.some(Boolean)) && this.outcome === 'ONGOING';
    const activeSlotReq = req?.active?.[activeControlSlot];
    const isDynamaxed = Boolean(
      playerActiveSim && (playerActiveSim.volatiles as Record<string, unknown>)?.dynamax
    );
    const rawMoves = activeSlotReq?.moves ?? [];
    const maxMovesArr = activeSlotReq?.maxMoves?.maxMoves ?? [];
    const availableMoves: BattleMoveChoice[] = rawMoves.map((m, idx) => {
      const effectiveMoveId = isDynamaxed && maxMovesArr[idx]?.move ? maxMovesArr[idx].move : m.id;
      const dexMove = Dex.moves.get(effectiveMoveId);
      const liveSlot = playerActiveSim?.moveSlots[idx];
      const category = dexMove.exists ? dexMove.category : 'Physical';
      const moveType = dexMove.exists ? dexMove.type : 'Normal';
      return {
        slotIndex: idx + 1,
        id: effectiveMoveId,
        name: dexMove.exists ? dexMove.name : m.move,
        type: moveType,
        category,
        basePower: dexMove.exists ? dexMove.basePower : 0,
        accuracy: dexMove.exists ? dexMove.accuracy : 100,
        shortDesc: getMoveDescZh(effectiveMoveId, dexMove.exists ? dexMove.shortDesc : ''),
        pp: liveSlot ? liveSlot.pp : (m.pp ?? 0),
        maxPp: liveSlot ? liveSlot.maxpp : (m.maxpp ?? 0),
        disabled: Boolean(m.disabled) || (liveSlot ? liveSlot.pp <= 0 : false),
        priority: dexMove.exists ? dexMove.priority : 0,
        isStab: category !== 'Status' && playerTypes.includes(moveType),
        effectiveness:
          category !== 'Status' && enemyTypes.length > 0
            ? getTypeMultiplier(moveType, enemyTypes)
            : undefined,
      };
    });

    const zMoveNames = activeSlotReq?.canZMove?.map((z) =>
      z ? getMoveZh(z.move.toLowerCase().replace(/[^a-z0-9]/g, ''), z.move) : null
    );
    const maxMoveNames = maxMovesArr.map((mm) =>
      mm?.move ? getMoveZh(mm.move, mm.move) : null
    );
    const activeTeraType = playerActiveSrc?.teraType || playerTypes[0] || 'Normal';
    const gimmickState: BattleGimmickState = {
      enabledInBattle: [...this.enabledBattleGimmicks],
      canMega:
        !forceSwitch &&
        this.outcome === 'ONGOING' &&
        this.enabledBattleGimmicks.includes('mega') &&
        Boolean(activeSlotReq?.canMegaEvo),
      canZMove:
        !forceSwitch &&
        this.outcome === 'ONGOING' &&
        this.enabledBattleGimmicks.includes('zmove') &&
        Boolean(activeSlotReq?.canZMove?.some(Boolean)),
      zMoveNames,
      canDynamax:
        !forceSwitch &&
        this.outcome === 'ONGOING' &&
        this.enabledBattleGimmicks.includes('dynamax') &&
        Boolean(activeSlotReq?.canDynamax) &&
        !isDynamaxed,
      isDynamaxed,
      maxMoveNames: maxMoveNames.length > 0 ? maxMoveNames : undefined,
      canTera:
        !forceSwitch &&
        this.outcome === 'ONGOING' &&
        this.enabledBattleGimmicks.includes('tera') &&
        !this.playerTeraMonUid &&
        Boolean(playerActiveSim && !playerActiveSim.fainted && !playerActiveSim.species.isMega && !isDynamaxed),
      activeTeraType,
      playerTeraMonUid: this.playerTeraMonUid ?? undefined,
      dynamaxTeraNotice: this.dynamaxTeraNotice,
    };

    const activeSet = new Set(this.battle.p1.active.filter(Boolean));
    const playerParty: BattlePartyMemberView[] = this.battle.p1.pokemon.map((simMon, idx) => {
      const src = this.p1SimToMon.get(simMon);
      return {
        slotIndex: idx + 1,
        uid: src?.uid ?? `p1_${idx}`,
        speciesId: simMon.species.id,
        dexNum: simMon.species.num,
        name: simMon.name,
        level: src?.level ?? simMon.level,
        hp: simMon.fainted ? 0 : Math.max(0, simMon.hp),
        maxHp: simMon.maxhp,
        status: simMon.fainted ? '' : String(simMon.status || ''),
        fainted: simMon.fainted,
        active: activeSet.has(simMon),
        shiny: Boolean(src?.shiny),
      };
    });

    const playerActives = this.battle.p1.active
      .map((m) => this.mapActiveMon(m, this.p1SimToMon))
      .filter((x): x is BattleActiveMonView => Boolean(x));

    const enemyActives = this.battle.p2.active
      .map((m) => this.mapActiveMon(m, this.p2SimToMon))
      .filter((x): x is BattleActiveMonView => Boolean(x));

    const fieldRaw = this.battle.field as unknown as {
      weatherState?: { duration?: number };
      weatherData?: { duration?: number };
      terrainState?: { duration?: number };
      terrainData?: { duration?: number };
    };
    const rawWeatherDur = fieldRaw.weatherState?.duration ?? fieldRaw.weatherData?.duration;
    const rawTerrainDur = fieldRaw.terrainState?.duration ?? fieldRaw.terrainData?.duration;

    return {
      turn: this.battle.turn,
      kind: this.config.kind,
      doubles: this.doubles,
      enemyName: this.config.enemyName,
      outcome: this.outcome,
      forceSwitch,
      canCatch:
        this.config.kind === 'WILD' &&
        this.battle.p2.active.filter((p) => p && !p.fainted).length === 1 &&
        this.outcome === 'ONGOING' &&
        !forceSwitch,
      canRun: this.config.kind === 'WILD' && this.outcome === 'ONGOING' && !forceSwitch,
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
      logs: [...this.logs],
      caughtMon: this.caughtMon,
      expGainedTotal: this.expGainedTotal,
      moneyReward: this.moneyReward,
      faintedInBattle: this.faintedPlayerSimsThisBattle.size,
    };
  }
}
