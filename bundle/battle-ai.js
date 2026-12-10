(function (global) {
  'use strict';

  let ctx = global;

  // All temporary combat states live in WeakMaps keyed by battle object -> zero save pollution & auto-GC
  const battleStates = new WeakMap();

  function getBState(battle) {
    if (!battle || typeof battle !== 'object') return null;
    let st = battleStates.get(battle);
    if (!st) {
      st = {
        stages: new Map(),   // monUid -> { atk, def, spa, spd, spe } (-6..+6)
        protect: new Set(),  // monUid currently protected until actor's next own turn
        seeded: new Map(),   // monUid -> { bySide: 'ally'|'enemy' }
        cd: new Map(),       // `${monUid}:${moveKey}` -> turn number when usable again
        weather: null,       // { type: 'rain'|'sun'|'sand'|'hail', left: 5 }
        turn: 0,
      };
      battleStates.set(battle, st);
    }
    return st;
  }

  // 19 Strategic Moves Definitions (real combat effects + AI metadata)
  const TACTICAL = {
    // Setup / Stat Buffs (8)
    'swords-dance': { kind: 'buff', boosts: { atk: 2 }, role: 'phys', cd: 0 },
    'dragon-dance': { kind: 'buff', boosts: { atk: 1, spe: 1 }, role: 'phys', cd: 0 },
    'bulk-up':      { kind: 'buff', boosts: { atk: 1, def: 1 }, role: 'phys', cd: 0 },
    'nasty-plot':   { kind: 'buff', boosts: { spa: 2 }, role: 'spec', cd: 0 },
    'calm-mind':    { kind: 'buff', boosts: { spa: 1, spd: 1 }, role: 'spec', cd: 0 },
    'quiver-dance': { kind: 'buff', boosts: { spa: 1, spd: 1, spe: 1 }, role: 'spec', cd: 0 },
    'iron-defense': { kind: 'buff', boosts: { def: 2 }, role: 'tank', cd: 0 },
    'agility':      { kind: 'buff', boosts: { spe: 2 }, role: 'speed', cd: 0 },

    // Recovery (5)
    'recover':   { kind: 'heal', ratio: 0.5, weatherScale: false, cd: 2 },
    'roost':     { kind: 'heal', ratio: 0.5, weatherScale: false, cd: 2 },
    'synthesis': { kind: 'heal', ratio: 0.5, weatherScale: true, cd: 2 },
    'moonlight': { kind: 'heal', ratio: 0.5, weatherScale: true, cd: 2 },
    'rest':      { kind: 'rest', ratio: 1.0, cd: 4 },

    // Utility / Defense (2)
    'protect':    { kind: 'protect', cd: 2 },
    'leech-seed': { kind: 'seed', cd: 0 },

    // Weather (4)
    'rain-dance': { kind: 'weather', weather: 'rain', turns: 5, cd: 4 },
    'sunny-day':  { kind: 'weather', weather: 'sun', turns: 5, cd: 4 },
    'sandstorm':  { kind: 'weather', weather: 'sand', turns: 5, cd: 4 },
    'hail':       { kind: 'weather', weather: 'hail', turns: 5, cd: 4 },
  };

  // Canonical Pokémon Spread / Multi-Target Moves
  // allAdjacent: hits all adjacent enemies AND adjacent teammates (friendly fire!)
  const ALL_ADJACENT_MOVES = new Set([
    'earthquake', 'surf', 'discharge', 'lava-plume', 'sludge-wave', 'bulldoze',
    'magnitude', 'boomburst', 'explosion', 'self-destruct', 'petal-blizzard',
    'parabolic-charge', 'searing-shot', 'synchronoise',
  ]);

  // allFoes: hits all adjacent enemies ONLY (no friendly fire!)
  const ALL_FOES_MOVES = new Set([
    'rock-slide', 'heat-wave', 'blizzard', 'muddy-water', 'dazzling-gleam',
    'razor-leaf', 'hyper-voice', 'icy-wind', 'air-cutter', 'swift', 'eruption',
    'water-spout', 'snarl', 'electroweb', 'acid', 'bubble', 'twister',
    'powder-snow', 'struggle-bug', 'incinerate', 'glaciate', 'origin-pulse',
    'precipice-blades', 'diamond-storm', 'thousand-arrows', 'thousand-waves',
    'lands-wrath', 'core-enforcer', 'disarming-voice', 'bleakwind-storm',
    'wildbolt-storm', 'sandsear-storm', 'breaking-swipe', 'burning-jealousy',
    'relic-song', 'razor-wind', 'expanding-force',
  ]);

  // Moves that KO the user after firing
  const SELF_KO_MOVES = new Set(['explosion', 'self-destruct']);

  // Spread drain moves (fraction of total damage dealt restored to attacker)
  const SPREAD_DRAIN = { 'parabolic-charge': 0.5 };

  // Official Gen 4+ spread damage multiplier when hitting 2+ targets
  const SPREAD_MULT = 0.75;

  const TEXT = {
    'zh-Hans': {
      stat: { atk: '攻击', def: '防御', spa: '特攻', spd: '特防', spe: '速度' },
      shortStat: { atk: '攻', def: '防', spa: '特攻', spd: '特防', spe: '速' },
      weatherName: {
        rain: '下雨', storm: '雷暴', sun: '大晴天', sand: '沙暴',
        hail: '冰雹', snow: '降雪', blizzard: '暴风雪',
        ash: '火山灰', fog: '大雾', breeze: '微风', gale: '狂风',
      },
      weatherIcon: {
        rain: '🌧', storm: '⛈️', sun: '☀️', sand: '🌪',
        hail: '❄️', snow: '❄️', blizzard: '🌨️',
        ash: '🌋', fog: '🌫️', breeze: '🍃', gale: '🌬️',
      },
      chipProtect: '🛡守住',
      chipProtectTip: '守住生效中：抵挡本回合所有攻击',
      chipSeed: '🌱寄生',
      chipSeedTip: '寄生种子：回合末被吸取体力',
      weatherTurn: (icon, name, left) => `${icon} ${name} · ${left}回合`,
      weatherMapTime: (icon, name, mmss) => `${icon} ${name} · 当前路线 ${mmss}`,
      weatherRegion: (icon, name) => `${icon} ${name} · 地区天气`,
      descBuff: b => '强化 · ' + Object.entries(b).map(([k, v]) => `${tStat(k)} +${v}阶`).join(' / '),
      descHeal: w => w ? '回复 · 回复 HP（晴天 66% / 常规 50% / 恶劣天气 25%）' : '回复 · 回复 50% 最大 HP',
      descRest: '回复 · 回满 HP 并清除异常，进入睡眠',
      descProtect: '防御 · 抵挡本回合所有攻击含群攻（冷却 2 回合）',
      descSeed: '消耗 · 寄生目标，每回合吸取 HP（草系免疫）',
      descWeather: w => `天气 · 改变整个当前地区地图天气为${tWeather(w)}（持续 5 分钟 / 战斗至少 5 回合）`,
      spreadLabelFoes: ' · 群攻(敌方全体)',
      spreadLabelAll: ' · 群攻(波及队友)',
      logBuff: (m, mv, txt) => `<b>${m}</b> 使用了 ${mv}！${txt}！`,
      logHeal: (m, mv, n) => `<b>${m}</b> 使用了 ${mv}，回复了 <b>${n}</b> 点 HP！`,
      logRest: (m, mv) => `<b>${m}</b> 使用了 ${mv}，回复全部 HP 并沉沉睡去！`,
      logProtect: (m, mv) => `<b>${m}</b> 使出了 ${mv}，进入了守住姿态！`,
      logBlocked: (m) => `<b>${m}</b> 守住了本次攻击！`,
      logSeed: (m, mv, tgt) => `<b>${m}</b> 使用了 ${mv}，在 <b>${tgt}</b> 身上种下了种子！`,
      logSeedImmune: (tgt) => `寄生种子对 <b>${tgt}</b> 没有效果…`,
      logSeedDrain: (tgt, d, h) => `寄生种子吸取了 <b>${tgt}</b> ${d} 点体力（己方回复 ${h} 点）！`,
      logWeather: (m, mv, w) => `<b>${m}</b> 使用了 ${mv}，场上变成了<b>${w}</b>天气！`,
      logWeatherMap: (m, mv, w) => `<b>${m}</b> 使用了 ${mv}，当前路线的天气变成了<b>${w}</b>（持续 2 分钟，战败时取消）！`,
      logWeatherTick: (m, w, d) => `<b>${m}</b> 受到了${w}的伤害（-${d}）！`,
      logWeatherEnd: (w) => `场上的${w}天气结束了。`,
      logSpreadFoes: (actor, mv) => `${actor} 使出了 <b>${mv}</b>！（敌方全体攻击！）`,
      logSpreadAll: (actor, mv, hasAlly) => hasAlly
        ? `${actor} 使出了 <b>${mv}</b>！（波及周围敌我全体！）`
        : `${actor} 使出了 <b>${mv}</b>！（范围攻击！）`,
      friendlyHit: d => `友伤 -${d}`,
      friendlyImmune: '免疫',
    },
    en: {
      stat: { atk: 'Atk', def: 'Def', spa: 'SpA', spd: 'SpD', spe: 'Spe' },
      shortStat: { atk: 'Atk', def: 'Def', spa: 'SpA', spd: 'SpD', spe: 'Spe' },
      weatherName: {
        rain: 'Rain', storm: 'Thunderstorm', sun: 'Harsh Sunlight', sand: 'Sandstorm',
        hail: 'Hail', snow: 'Snow', blizzard: 'Blizzard',
        ash: 'Volcanic Ash', fog: 'Fog', breeze: 'Breeze', gale: 'Gale',
      },
      weatherIcon: {
        rain: '🌧', storm: '⛈️', sun: '☀️', sand: '🌪',
        hail: '❄️', snow: '❄️', blizzard: '🌨️',
        ash: '🌋', fog: '🌫️', breeze: '🍃', gale: '🌬️',
      },
      chipProtect: '🛡Protect',
      chipProtectTip: 'Protected from all attacks until next turn',
      chipSeed: '🌱Seeded',
      chipSeedTip: 'Leech Seed drains HP at end of turn',
      weatherTurn: (icon, name, left) => `${icon} ${name} · ${left}T`,
      weatherMapTime: (icon, name, mmss) => `${icon} ${name} · Map ${mmss}`,
      weatherRegion: (icon, name) => `${icon} ${name} · Region`,
      descBuff: b => 'Setup · ' + Object.entries(b).map(([k, v]) => `${tStat(k)} +${v}`).join(' / '),
      descHeal: w => w ? 'Heal · Restores HP (66% Sun / 50% Normal / 25% Harsh)' : 'Heal · Restores 50% Max HP',
      descRest: 'Heal · Full HP & cures status, then sleeps',
      descProtect: 'Defense · Blocks all incoming hits this turn (2-turn CD)',
      descSeed: 'Drain · Drains target HP every turn (Grass immune)',
      descWeather: w => `Weather · Changes the entire region map weather to ${tWeather(w)} (5 min)`,
      spreadLabelFoes: ' · AoE (All Foes)',
      spreadLabelAll: ' · AoE (Hits Allies)',
      logBuff: (m, mv, txt) => `<b>${m}</b> used ${mv}! ${txt}!`,
      logHeal: (m, mv, n) => `<b>${m}</b> used ${mv} and restored <b>${n}</b> HP!`,
      logRest: (m, mv) => `<b>${m}</b> used ${mv}, restored full HP and fell asleep!`,
      logProtect: (m, mv) => `<b>${m}</b> used ${mv} and protected itself!`,
      logBlocked: (m) => `<b>${m}</b> protected itself from the attack!`,
      logSeed: (m, mv, tgt) => `<b>${m}</b> planted a Leech Seed on <b>${tgt}</b>!`,
      logSeedImmune: (tgt) => `Leech Seed doesn't affect <b>${tgt}</b>…`,
      logSeedDrain: (tgt, d, h) => `Leech Seed sapped ${d} HP from <b>${tgt}</b> (+${h} HP)!`,
      logWeather: (m, mv, w) => `<b>${m}</b> used ${mv}! ${w} began!`,
      logWeatherMap: (m, mv, w) => `<b>${m}</b> used ${mv}! The entire region map weather shifted to <b>${w}</b> (5 min)!`,
      logWeatherTick: (m, w, d) => `<b>${m}</b> is buffeted by ${w} (-${d})!`,
      logWeatherEnd: (w) => `The ${w} subsided.`,
      logSpreadFoes: (actor, mv) => `${actor} used <b>${mv}</b>! (Hits all foes!)`,
      logSpreadAll: (actor, mv, hasAlly) => hasAlly
        ? `${actor} used <b>${mv}</b>! (Hits all adjacent Pokémon!)`
        : `${actor} used <b>${mv}</b>! (Area attack!)`,
      friendlyHit: d => `Ally -${d}`,
      friendlyImmune: 'Immune',
    },
  };

  function lang() {
    const l = ctx.I18n?.lang || ctx.LANG_PICK?.lang || global.LANG_PICK?.lang || 'zh-Hans';
    return l.startsWith('zh') ? 'zh-Hans' : 'en';
  }
  function T() { return TEXT[lang()] || TEXT.en; }
  function tStat(s) { return T().stat[s] || s; }
  function tShortStat(s) { return T().shortStat[s] || s; }
  function tWeather(w) { return T().weatherName[w] || w; }

  function bind(appScope) {
    if (appScope) ctx = appScope;
  }

  function isTactical(moveKey) {
    return !!TACTICAL[moveKey];
  }

  function moveScope(moveKey) {
    if (ALL_ADJACENT_MOVES.has(moveKey)) return 'allAdjacent';
    if (ALL_FOES_MOVES.has(moveKey)) return 'allFoes';
    return 'single';
  }

  function isSelfKo(moveKey) {
    return SELF_KO_MOVES.has(moveKey);
  }

  function spreadDrainRatio(moveKey) {
    return SPREAD_DRAIN[moveKey] || 0;
  }

  function spreadLabel(moveKey) {
    const sc = moveScope(moveKey);
    if (sc === 'allFoes') return T().spreadLabelFoes;
    if (sc === 'allAdjacent') return T().spreadLabelAll;
    return '';
  }

  function spreadLog(actorHtml, moveHtml, scope, hasAllyHit) {
    const tx = T();
    return scope === 'allAdjacent'
      ? tx.logSpreadAll(actorHtml, moveHtml, !!hasAllyHit)
      : tx.logSpreadFoes(actorHtml, moveHtml);
  }

  function describe(moveKey) {
    const def = TACTICAL[moveKey];
    if (!def) return '';
    const tx = T();
    if (def.kind === 'buff') return tx.descBuff(def.boosts);
    if (def.kind === 'heal') return tx.descHeal(def.weatherScale);
    if (def.kind === 'rest') return tx.descRest;
    if (def.kind === 'protect') return tx.descProtect;
    if (def.kind === 'seed') return tx.descSeed;
    if (def.kind === 'weather') return tx.descWeather(def.weather);
    return '';
  }

  // Resolve active mon object by slot UID
  function getActiveSideMons(battle, wantAlly) {
    const Game = ctx.Game;
    const slots = wantAlly ? (battle?.allies || []) : (battle?.foes || []);
    const activeSet = wantAlly && Game.activeTeam ? new Set(Game.activeTeam()) : null;
    const out = [];
    for (let i = 0; i < slots.length; i++) {
      const uid = slots[i];
      if (!uid) continue;
      const mon = wantAlly
        ? Game.getMon(uid)
        : battle.enemies?.find(e => e.uid === uid);
      if (!mon || Game.curHp(mon) <= 0) continue;
      if (activeSet && !activeSet.has(uid)) continue;
      out.push({ slot: i, mon });
    }
    return out;
  }

  // Adjacency check between actor slot `a` and target slot `b`
  // - 1v1 / 2v2: all active slots are adjacent
  // - 3v3 (Triple): |a - b| <= 1 (slot 0 <-> 0,1; slot 1 Center <-> 0,1,2; slot 2 <-> 1,2)
  // - Horde (>3 foes): spread hits all foes
  // - 6-ally raid/static (2 rows of 3): ally friendly-fire hits same-row neighbors (|colA-colB|===1), all allies can reach solo boss
  function isSlotAdjacent(mySlot, ownCount, targetSlot, targetCount, sameSide) {
    if (sameSide) {
      if (mySlot === targetSlot) return false;
      if (ownCount <= 3) return Math.abs(mySlot - targetSlot) <= 1;
      // 6-ally formation: 2 rows of 3 ([0,1,2] front, [3,4,5] back)
      return Math.floor(mySlot / 3) === Math.floor(targetSlot / 3)
        && Math.abs((mySlot % 3) - (targetSlot % 3)) === 1;
    }
    // Opposing side
    if (targetCount <= 1 || targetCount > 3) return true; // Solo boss or 5-foe horde
    if (ownCount <= 2 && targetCount <= 2) return true;   // 1v1 or 2v2
    if (ownCount > 3) return true;                         // 6-ally raid attacking 1-3 foes
    // 3v3 Triple Battle (or 2v3 / 3v2): standard Pokémon slot adjacency |a - b| <= 1
    return Math.abs(mySlot - targetSlot) <= 1;
  }

  // Resolve full target list and spread damage multiplier for a move in Single/Double/Triple/Horde/Boss
  function resolveTargets(battle, actor, primaryTarget, isAlly, moveKey) {
    const scope = moveScope(moveKey);
    if (scope === 'single' || !battle) {
      return {
        scope: 'single',
        targets: primaryTarget ? [{ mon: primaryTarget, isAllyTarget: !isAlly, friendlyFire: false }] : [],
        enemyTargets: primaryTarget ? [primaryTarget] : [],
        allyTargets: [],
        hitCount: primaryTarget ? 1 : 0,
        spreadMult: 1,
      };
    }

    const ownSlots = isAlly ? (battle.allies || []) : (battle.foes || []);
    const oppSlots = isAlly ? (battle.foes || []) : (battle.allies || []);
    const mySlot = Math.max(0, ownSlots.indexOf(actor.uid));
    const ownCount = Math.max(ownSlots.length, isAlly ? (battle.slots || 1) : (battle.foeSlots || Math.min(battle.slots || 1, 3)));
    const oppCount = oppSlots.length;

    const livingOpps = getActiveSideMons(battle, !isAlly);
    const livingAllies = getActiveSideMons(battle, isAlly);

    // 1. Collect adjacent opposing targets
    let enemyEntries = livingOpps
      .filter(e => isSlotAdjacent(mySlot, ownCount, e.slot, oppCount, false))
      .map(e => ({ mon: e.mon, isAllyTarget: !isAlly, friendlyFire: false }));

    // Edge-case fallback in 3v3: if corner actor has no adjacent living enemy left (e.g. only far corner alive),
    // target primaryTarget / nearest living enemy so auto-battle never stalls into empty air.
    if (!enemyEntries.length && livingOpps.length) {
      const fallback = (primaryTarget && livingOpps.some(e => e.mon === primaryTarget))
        ? primaryTarget
        : livingOpps.slice().sort((a, b) => Math.abs(a.slot - mySlot) - Math.abs(b.slot - mySlot))[0].mon;
      enemyEntries = [{ mon: fallback, isAllyTarget: !isAlly, friendlyFire: false }];
    }

    // 2. Collect adjacent teammate targets (ONLY for allAdjacent moves!)
    let allyEntries = [];
    if (scope === 'allAdjacent') {
      allyEntries = livingAllies
        .filter(a => a.mon.uid !== actor.uid && isSlotAdjacent(mySlot, ownCount, a.slot, ownCount, true))
        .map(a => ({ mon: a.mon, isAllyTarget: isAlly, friendlyFire: true }));
    }

    const targets = [...enemyEntries, ...allyEntries];
    // Official Pokémon rule: 0.75x damage when hitting 2 or more targets (including allies for allAdjacent)
    const spreadMult = targets.length > 1 ? SPREAD_MULT : 1;

    return {
      scope,
      targets,
      enemyTargets: enemyEntries.map(e => e.mon),
      allyTargets: allyEntries.map(a => a.mon),
      hitCount: targets.length,
      spreadMult,
    };
  }

  // Standard Pokémon stat stage multiplier (-6 .. +6)
  function stageToMult(stage) {
    const s = Math.max(-6, Math.min(6, Math.round(+stage || 0)));
    return s >= 0 ? (2 + s) / 2 : 2 / (2 - s);
  }

  function getStage(battle, mon, stat) {
    if (!battle || !mon?.uid) return 0;
    const st = battleStates.get(battle);
    return st?.stages.get(mon.uid)?.[stat] || 0;
  }

  function getStages(battle, mon) {
    if (!battle || !mon?.uid) return null;
    const st = battleStates.get(battle);
    const cur = st?.stages.get(mon.uid);
    if (!cur) return null;
    const out = {};
    let any = false;
    for (const k of ['atk', 'spa', 'def', 'spd', 'spe']) {
      if (cur[k]) { out[k] = cur[k]; any = true; }
    }
    return any ? out : null;
  }

  // Compact UI chip descriptors for arena sprite overlay (stat stages, Protect, Leech Seed)
  function uiChips(battle, mon) {
    if (!battle || !mon?.uid) return [];
    const st = battleStates.get(battle);
    if (!st) return [];
    const tx = T();
    const chips = [];
    const cur = st.stages.get(mon.uid);
    if (cur) {
      for (const k of ['atk', 'spa', 'def', 'spd', 'spe']) {
        const v = cur[k] || 0;
        if (!v) continue;
        const sign = v > 0 ? '+' : '';
        chips.push({
          key: k,
          cls: (v > 0 ? 'up ' : 'dn ') + 'st-' + k,
          label: `${tShortStat(k)}${sign}${v}`,
          title: `${tStat(k)} ${sign}${v} (×${stageToMult(v).toFixed(2)})`,
        });
      }
    }
    if (st.protect.has(mon.uid)) {
      chips.push({ key: 'protect', cls: 'prot', label: tx.chipProtect, title: tx.chipProtectTip });
    }
    if (st.seeded.has(mon.uid)) {
      chips.push({ key: 'seed', cls: 'seed', label: tx.chipSeed, title: tx.chipSeedTip });
    }
    return chips;
  }

  function currentMapNode() {
    const adv = ctx.Adventure?.state;
    return adv?.nodes?.[adv.node] || null;
  }

  function formatMmSs(ms) {
    const sec = Math.max(0, Math.ceil(ms / 1000));
    return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
  }

  // Active weather badge descriptor for top of arena (unified: map override > battle move > natural region weather)
  function weatherBadge(battle) {
    const tx = T();
    const node = currentMapNode();
    const mapOv = ctx.WEATHER?.mapOverride?.(node) || null;
    if (mapOv && mapOv.leftMs > 0) {
      const w = mapOv.key;
      return {
        type: w,
        left: Math.ceil(mapOv.leftMs / 1000),
        source: 'mapOverride',
        label: tx.weatherMapTime(tx.weatherIcon[w] || '', tWeather(w), formatMmSs(mapOv.leftMs)),
      };
    }
    const st = battle && battleStates.get(battle);
    if (st?.weather && st.weather.left > 0) {
      const w = st.weather.type;
      return {
        type: w,
        left: st.weather.left,
        source: 'battle',
        label: tx.weatherTurn(tx.weatherIcon[w] || '', tWeather(w), st.weather.left),
      };
    }
    const regW = ctx.WEATHER?.current?.(node) || null;
    if (regW) {
      return {
        type: regW,
        left: null,
        source: 'region',
        label: tx.weatherRegion(tx.weatherIcon[regW] || '', tWeather(regW)),
      };
    }
    return null;
  }

  function stageMult(battle, mon, stat, opp = null) {
    const ignoreStages = !!(opp && ctx.ABILITIES?.isUnlocked?.() && (ctx.ABILITIES?.activeAbility ? ctx.ABILITIES.activeAbility(opp, battle) : ctx.ABILITIES?.abilityOf?.(opp)) === 'unaware');
    const s = ignoreStages ? 0 : getStage(battle, mon, stat);
    let mult = s ? stageToMult(s) : 1;
    // Official regional/battle weather defense bonuses: Sandstorm boosts Rock SpD; Snow/Hail boosts Ice Def
    if (mon && (stat === 'spd' || stat === 'def')) {
      const w = activeWeather(battle);
      const types = ctx.Game?.DEX?.[mon.id]?.types || [];
      if (w === 'sand' && stat === 'spd' && types.includes('rock')) mult *= 1.35;
      if ((w === 'hail' || w === 'snow' || w === 'blizzard') && stat === 'def' && types.includes('ice')) mult *= 1.35;
    }
    return mult;
  }

  function addStages(battle, mon, boosts, fromFoe = false) {
    const st = getBState(battle);
    if (!st || !mon?.uid) return [];
    const effBoosts = ctx.ABILITIES?.adjustStageBoosts ? ctx.ABILITIES.adjustStageBoosts(mon, boosts, fromFoe, battle) : boosts;
    let cur = st.stages.get(mon.uid);
    if (!cur) {
      cur = { atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
      st.stages.set(mon.uid, cur);
    }
    const applied = [];
    for (const [k, delta] of Object.entries(effBoosts)) {
      const prev = cur[k] || 0;
      const next = Math.max(-6, Math.min(6, prev + delta));
      if (next !== prev) {
        cur[k] = next;
        applied.push([k, next - prev]);
      }
    }
    return applied;
  }

  function resetStages(battle, mon) {
    const st = getBState(battle);
    if (!st || !mon?.uid) return false;
    const cur = st.stages.get(mon.uid);
    if (!cur) return false;
    let changed = false;
    for (const k of ['atk', 'def', 'spa', 'spd', 'spe']) {
      if (cur[k]) { cur[k] = 0; changed = true; }
    }
    return changed;
  }

  function clearNegativeStages(battle, mon) {
    const st = getBState(battle);
    if (!st || !mon?.uid) return false;
    const cur = st.stages.get(mon.uid);
    if (!cur) return false;
    let changed = false;
    for (const k of ['atk', 'def', 'spa', 'spd', 'spe']) {
      if ((cur[k] || 0) < 0) { cur[k] = 0; changed = true; }
    }
    return changed;
  }

  function setBattleWeather(battle, type, turns = 5) {
    const st = getBState(battle);
    if (st && type) st.weather = { type, left: turns };
  }

  function activeWeather(battle) {
    if (ctx.ABILITIES?.isWeatherSuppressed?.(battle)) return null;
    const st = battle && battleStates.get(battle);
    if (st?.weather?.left > 0) return st.weather.type;
    const node = currentMapNode();
    return ctx.WEATHER?.current?.(node) || null;
  }

  // Visual weather key for arena background particles (Mt(s) in app.js)
  function arenaWeather(battle, node) {
    const st = battle && battleStates.get(battle);
    if (st?.weather?.left > 0) {
      return st.weather.type === 'hail' ? 'snow' : st.weather.type;
    }
    return ctx.WEATHER?.current?.(node || currentMapNode()) || null;
  }

  function weatherDamageMult(battle, moveType, fallbackMult = 1) {
    const w = activeWeather(battle);
    if (!w) return fallbackMult;
    // Unified damage multipliers for BOTH natural region weather and move-cast map weather
    if (w === 'rain') return moveType === 'water' ? 1.5 : moveType === 'fire' ? 0.5 : 1;
    if (w === 'storm') return moveType === 'water' ? 1.35 : moveType === 'electric' ? 1.25 : moveType === 'fire' ? 0.6 : 1;
    if (w === 'sun') return moveType === 'fire' ? 1.5 : moveType === 'water' ? 0.5 : 1;
    if (w === 'blizzard') return moveType === 'ice' ? 1.25 : moveType === 'fire' ? 0.75 : 1;
    if (w === 'ash') return moveType === 'fire' ? 1.2 : moveType === 'ground' ? 1.15 : moveType === 'water' ? 0.85 : 1;
    if (w === 'fog') return moveType === 'ghost' ? 1.2 : moveType === 'psychic' ? 1.1 : 1;
    if (w === 'gale') return moveType === 'flying' ? 1.2 : moveType === 'dragon' ? 1.1 : 1;
    return 1;
  }

  function isOnCooldown(battle, mon, moveKey) {
    const st = battle && battleStates.get(battle);
    if (!st || !mon?.uid) return false;
    const readyAt = st.cd.get(`${mon.uid}:${moveKey}`) || 0;
    return (battle.turn || 0) < readyAt;
  }

  function setCooldown(battle, mon, moveKey, turns) {
    if (!turns || !mon?.uid) return;
    const st = getBState(battle);
    if (st) st.cd.set(`${mon.uid}:${moveKey}`, (battle.turn || 0) + turns);
  }

  // Protect lasts across ALL incoming attacks (single & spread, enemy & friendly fire) until mon's own next turn
  function isProtected(battle, mon) {
    const st = battle && battleStates.get(battle);
    return !!(st && mon?.uid && st.protect.has(mon.uid));
  }

  // Backward-compatible alias used by single-target check; does NOT expire on first hit so multi-target & 2v2/3v3 Protect works!
  function consumeProtect(battle, mon) {
    return isProtected(battle, mon);
  }

  function onTurnStart(battle, actor) {
    // Own protect fades when it's actor's turn again
    const st = battle && battleStates.get(battle);
    if (st && actor?.uid) st.protect.delete(actor.uid);
  }

  // Helper: collect actor's usable learned moves at current level (already filtered to 4-move loadout by Game.learnOf!)
  function actorMoves(actor) {
    const Game = ctx.Game;
    const MOVES = ctx.MOVES;
    const blacklist = ctx.CONFIG?.MOVE_BLACKLIST || [];
    const seen = new Set();
    const out = [];
    for (const [reqLv, mk] of Game.learnOf(actor)) {
      if (reqLv > actor.level || seen.has(mk) || blacklist.includes(mk)) continue;
      if (!MOVES[mk]) continue;
      seen.add(mk);
      out.push(mk);
    }
    return out;
  }

  // Estimate expected damage of an attack move (incorporating stages, weather, accuracy, STAB, effectiveness)
  function expectedDamage(battle, actor, target, moveKey) {
    const Game = ctx.Game;
    const MOVES = ctx.MOVES;
    const mv = MOVES[moveKey];
    if (!mv) return 0;
    const pw = Game.movePower(moveKey, actor);
    if (pw <= 0) return 0;

    const aDex = Game.DEX[actor.id];
    const tDex = Game.DEX[target.id];
    const aTypes = ctx.ABILITIES?.effectiveTypes ? ctx.ABILITIES.effectiveTypes(battle, actor) : aDex.types;
    const tTypes = ctx.ABILITIES?.effectiveTypes ? ctx.ABILITIES.effectiveTypes(battle, target) : tDex.types;
    const mType = ctx.ABILITIES?.effectiveMoveType ? ctx.ABILITIES.effectiveMoveType(actor, mv, battle) : mv.type;
    let eff = 1;
    for (const tp of tTypes) eff *= ctx.TYPE_CHART?.[mType]?.[tp] ?? 1;
    if (ctx.ABILITIES?.adjustTypeEff) eff = ctx.ABILITIES.adjustTypeEff(actor, target, mType, eff, battle);
    if (eff === 0) return 0;
    if (ctx.ABILITIES?.blocksType?.(battle, actor, target, mType, eff, moveKey)) return 0;
    if (mType === 'ground' && ctx.HELD_ITEMS?.blocksGround?.(battle, target)) return 0;
    const effClamped = Math.min(ctx.CONFIG?.TYPE_EFF_MAX || 2, Math.max(ctx.CONFIG?.TYPE_EFF_MIN || 0.25, eff));

    const aSt = Game.statsOf(actor);
    const tSt = Game.statsOf(target);
    const isPhys = mv.cat === 'phys';
    const burnMult = isPhys && actor.status === 'burn' ? 0.5 : 1;
    const atk = (isPhys ? aSt.atk * burnMult : aSt.spa) * stageMult(battle, actor, isPhys ? 'atk' : 'spa', target);
    const def = Math.max(1, (isPhys ? tSt.def : tSt.spd) * stageMult(battle, target, isPhys ? 'def' : 'spd', actor));

    const stab = aTypes.includes(mType) ? 1.5 : 1;
    const acc = (Game.moveAcc(moveKey, actor) || 100) / 100;
    const wMult = weatherDamageMult(battle, mType, 1);
    const lv = Game.lvl ? Game.lvl(actor) : actor.level;
    return (((2 * lv / 5 + 2) * pw * atk / def) / 50 + 2) * stab * effClamped * wMult * acc;
  }

  // Count total living Pokémon on opponent's ENTIRE roster (including bench) to know if a move wins the battle immediately
  function totalOppLiving(battle, isAlly) {
    const Game = ctx.Game;
    if (!battle) return 1;
    if (isAlly) return (battle.enemies || []).filter(e => Game.curHp(e) > 0).length;
    const team = Game.teamMons ? Game.teamMons() : [];
    return team.filter(m => Game.curHp(m) > 0).length;
  }

  function totalOwnLiving(battle, isAlly) {
    const Game = ctx.Game;
    if (!battle) return 1;
    if (isAlly) {
      const team = Game.teamMons ? Game.teamMons() : [];
      return team.filter(m => Game.curHp(m) > 0).length;
    }
    return (battle.enemies || []).filter(e => Game.curHp(e) > 0).length;
  }

  // Evaluate multi-target attack value (accounts for 0.75x spread, multi-foe hits, KO bonus, secondary status, and friendly-fire!)
  function evaluateAttackMove(battle, actor, primaryTarget, isAlly, moveKey) {
    const Game = ctx.Game;
    const res = resolveTargets(battle, actor, primaryTarget, isAlly, moveKey);
    if (!res.enemyTargets.length) return { score: -Infinity, enemyDmg: 0, allyDmg: 0, killsAlly: false, kosEnemy: 0, winsBattle: false };

    let totalEnemyVal = 0;
    let totalEnemyDmg = 0;
    let kosEnemy = 0;
    const fx = ctx.STATUS?.MOVES?.[moveKey];

    for (const foe of res.enemyTargets) {
      if (isProtected(battle, foe)) continue;
      const raw = expectedDamage(battle, actor, foe, moveKey) * res.spreadMult;
      if (raw <= 0) continue;
      const foeHp = Game.curHp(foe);
      const effDmg = Math.min(raw, foeHp);
      totalEnemyDmg += effDmg;
      let val = effDmg;
      if (raw >= foeHp) {
        kosEnemy++;
        val += Math.max(10, foeHp * 0.35); // KO bonus
      } else if (fx && ctx.STATUS?.canGet?.(foe, fx[0])) {
        // Secondary status tactical value (e.g. Scald 30% burn, Discharge 30% para)
        val *= 1 + Math.min(0.22, (fx[1] / 100) * 0.55);
      }
      totalEnemyVal += val;
    }

    const winsBattle = kosEnemy >= totalOppLiving(battle, isAlly);

    let totalAllyDmg = 0;
    let totalAllyPenalty = 0;
    let killsAlly = false;

    for (const mate of res.allyTargets) {
      if (isProtected(battle, mate)) continue; // Teammate is Protecting -> 0 friendly fire!
      const aDmg = expectedDamage(battle, actor, mate, moveKey) * res.spreadMult;
      if (aDmg <= 0) continue; // Teammate is immune (e.g. Flying vs Earthquake) -> 0 friendly fire!
      const mateHp = Game.curHp(mate);
      totalAllyDmg += Math.min(aDmg, mateHp);
      if (aDmg >= mateHp) {
        killsAlly = true;
        // Strictly avoid killing teammates unless this single move immediately wins the entire battle
        totalAllyPenalty += winsBattle ? aDmg * 0.5 : 1e6 + aDmg * 4;
      } else {
        // Hurt penalty weighted 1.65x so AI avoids chunking teammates for marginal AoE gains
        const hpRatio = aDmg / Math.max(1, Game.maxHp(mate));
        totalAllyPenalty += aDmg * (hpRatio >= 0.45 ? 2.1 : 1.65);
      }
    }

    // Self-KO guard (Explosion / Self-Destruct): never blow up at healthy HP or as last ally unless winning
    let selfPenalty = 0;
    if (SELF_KO_MOVES.has(moveKey)) {
      const aHpPct = Game.curHp(actor) / Math.max(1, Game.maxHp(actor));
      const ownLeft = totalOwnLiving(battle, isAlly);
      if (!winsBattle && (aHpPct > 0.35 || ownLeft <= 1)) {
        selfPenalty = 1e6;
      } else if (!winsBattle) {
        selfPenalty = Game.curHp(actor) * 1.5;
      }
    }

    return {
      score: totalEnemyVal - totalAllyPenalty - selfPenalty,
      enemyDmg: totalEnemyDmg,
      allyDmg: totalAllyDmg,
      killsAlly,
      kosEnemy,
      winsBattle,
      spreadMult: res.spreadMult,
    };
  }

  // Used by app.js Ns() to check spread multiplier & ensure lethal finisher does not recklessly team-kill or self-KO
  function lethalScale(battle, actor, target, isAlly, moveKey) {
    const res = resolveTargets(battle, actor, target, isAlly, moveKey);
    // Reject self-KO moves from casual lethal finisher unless winning battle
    if (SELF_KO_MOVES.has(moveKey) && totalOppLiving(battle, isAlly) > res.enemyTargets.length) return 0;
    // Reject moves that would KO a teammate unless winning battle
    if (res.allyTargets.length) {
      const ev = evaluateAttackMove(battle, actor, target, isAlly, moveKey);
      if (ev.killsAlly && !ev.winsBattle) return 0;
    }
    return res.spreadMult;
  }

  // Status move priority scoring (Sleep > Burn vs Phys > Para vs Faster > Toxic vs Tank > Confusion)
  function pickBestStatusMove(battle, actor, target, moves) {
    const Game = ctx.Game;
    const STATUS = ctx.STATUS;
    const MOVES = ctx.MOVES;
    if (!STATUS?.MOVES) return null;
    const tTypes = Game.DEX[target.id]?.types || [];
    const aStats = Game.statsOf(actor);
    const tStats = Game.statsOf(target);
    const tMaxHp = Game.maxHp(target);
    const tHpPct = Game.curHp(target) / Math.max(1, tMaxHp);
    if (tHpPct <= 0.35) return null; // Don't waste turn statusing nearly dead target

    let best = null;
    let bestScore = 0;

    for (const mk of moves) {
      const stInfo = STATUS.MOVES[mk];
      if (!stInfo || Game.movePower(mk, actor) > 0) continue;
      const mv = MOVES[mk];
      if (!mv || !STATUS.canGet(target, stInfo[0])) continue;
      // Type immunity check (e.g. Thunder Wave vs Ground)
      let eff = 1;
      for (const tp of tTypes) eff *= ctx.TYPE_CHART?.[mv.type]?.[tp] ?? 1;
      if (eff === 0) continue;

      const chance = Math.min(mv.acc || stInfo[1], STATUS.capOf(mk));
      let weight = 1.0;
      if (stInfo[0] === 'sleep') weight = 1.45;
      else if (stInfo[0] === 'burn') weight = tStats.atk >= tStats.spa ? 1.35 : 0.85;
      else if (stInfo[0] === 'paralysis') weight = tStats.spe >= aStats.spe ? 1.3 : 0.95;
      else if (stInfo[0] === 'poison') weight = (battle.boss || battle.zone || tHpPct > 0.7) ? 1.2 : 0.85;
      else if (stInfo[0] === 'confusion') weight = 0.75;

      const score = (chance / 100) * weight;
      if (score > bestScore) {
        bestScore = score;
        best = { key: mk, status: stInfo[0], chance };
      }
    }
    return best;
  }

  // Pick best setup/buff move matching actor's attack kit & cap
  function pickBestBuffMove(battle, actor, target, moves, isAlly) {
    const Game = ctx.Game;
    const MOVES = ctx.MOVES;
    const aHpPct = Game.curHp(actor) / Math.max(1, Game.maxHp(actor));
    const tHpPct = Game.curHp(target) / Math.max(1, Game.maxHp(target));
    if (aHpPct < 0.55 || tHpPct < 0.35) return null;

    // Max setup cap: +2 for normal fights (fast farming), +4 for boss/gym/league fights
    const isLongFight = !!(battle.boss || battle.zone || battle.league || battle.kind === 'gym' || battle.raid);
    const maxStage = isLongFight ? 4 : 2;

    const attacks = moves.filter(k => Game.movePower(k, actor) > 0);
    const hasPhys = attacks.some(k => MOVES[k]?.cat === 'phys');
    const hasSpec = attacks.some(k => MOVES[k]?.cat === 'spec');
    const aStats = Game.statsOf(actor);
    const tStats = Game.statsOf(target);
    const aSpe = aStats.spe * stageMult(battle, actor, 'spe');
    const tSpe = tStats.spe * stageMult(battle, target, 'spe');

    let best = null;
    let bestScore = 0;

    for (const mk of moves) {
      const def = TACTICAL[mk];
      if (!def || def.kind !== 'buff') continue;
      if (isOnCooldown(battle, actor, mk)) continue;

      let score = 0;
      for (const [stat, delta] of Object.entries(def.boosts)) {
        const cur = getStage(battle, actor, stat);
        if (cur >= maxStage) continue;
        const room = Math.min(delta, maxStage - cur);
        if (stat === 'atk') score += hasPhys ? room * 2.4 : 0;
        else if (stat === 'spa') score += hasSpec ? room * 2.4 : 0;
        else if (stat === 'spe') score += aSpe < tSpe ? room * 2.0 : room * 0.5;
        else if (stat === 'def') score += tStats.atk >= tStats.spa ? room * 1.1 : room * 0.4;
        else if (stat === 'spd') score += tStats.spa >= tStats.atk ? room * 1.1 : room * 0.4;
      }

      // Enemy AI boosts less aggressively than player, EXCEPT Gym Leaders / League who play smart tactics!
      const isGymFoe = !isAlly && (battle?.kind === 'gym' || battle?.league);
      if (!isAlly) score *= isGymFoe ? 0.9 : 0.65;
      if (score > bestScore) {
        bestScore = score;
        best = mk;
      }
    }
    return bestScore >= 1.5 ? best : null;
  }

  // Pick best weather move if beneficial and not already active
  function pickWeatherMove(battle, actor, target, moves) {
    const Game = ctx.Game;
    const MOVES = ctx.MOVES;
    const tHpPct = Game.curHp(target) / Math.max(1, Game.maxHp(target));
    if (tHpPct < 0.4) return null;
    const curW = activeWeather(battle);
    const tTypes = Game.DEX[target.id]?.types || [];

    for (const mk of moves) {
      const def = TACTICAL[mk];
      if (!def || def.kind !== 'weather') continue;
      const sameFamily =
        (def.weather === 'rain' && (curW === 'rain' || curW === 'storm')) ||
        (def.weather === 'sun' && curW === 'sun') ||
        (def.weather === 'sand' && curW === 'sand') ||
        (def.weather === 'hail' && (curW === 'hail' || curW === 'snow' || curW === 'blizzard'));
      if (sameFamily || isOnCooldown(battle, actor, mk)) continue;

      if (def.weather === 'rain' && moves.some(k => MOVES[k]?.type === 'water' && Game.movePower(k, actor) > 0)) return mk;
      if (def.weather === 'sun' && moves.some(k => (MOVES[k]?.type === 'fire' && Game.movePower(k, actor) > 0) || k === 'synthesis' || k === 'moonlight')) return mk;
      if (def.weather === 'sand' && !tTypes.some(tp => tp === 'rock' || tp === 'ground' || tp === 'steel')) return mk;
      if (def.weather === 'hail' && !tTypes.includes('ice')) return mk;
    }
    return null;
  }

  // Main 7-Tier Tactical Auto-Cast Decision Engine (Single, Double & Triple Battle aware!)
  // Returns null -> fall through to standard attack; OR { kind: 'tactical', key } / { kind: 'status', info } / { kind: 'attack', key }
  function decide(battle, actor, target, isAlly, hasLethal) {
    // Tier 1: Lethal Finisher always wins!
    if (hasLethal) return null;

    const Game = ctx.Game;
    const rawMoves = actorMoves(actor);
    const heldFiltered = ctx.HELD_ITEMS?.filterBattleMoves ? ctx.HELD_ITEMS.filterBattleMoves(battle, actor, rawMoves) : rawMoves;
    const moves = ctx.ABILITIES?.filterBattleMoves ? ctx.ABILITIES.filterBattleMoves(battle, actor, heldFiltered) : heldFiltered;
    if (!moves.length) return null;

    const aMaxHp = Math.max(1, Game.maxHp(actor));
    const aHpPct = Game.curHp(actor) / aMaxHp;
    const tMaxHp = Math.max(1, Game.maxHp(target));
    const tHpPct = Game.curHp(target) / tMaxHp;
    const rng = Game.random || Math.random;

    // Tier 2: Emergency Recovery (HP <= 48% for normal heal, <= 35% or bad DoT for Rest)
    for (const mk of moves) {
      const def = TACTICAL[mk];
      if (!def || isOnCooldown(battle, actor, mk)) continue;
      if (def.kind === 'heal' && aHpPct <= 0.48) {
        return { kind: 'tactical', key: mk };
      }
      if (def.kind === 'rest' && (aHpPct <= 0.35 || ((actor.status === 'burn' || actor.status === 'poison') && aHpPct <= 0.55))) {
        return { kind: 'tactical', key: mk };
      }
    }

    // Tier 2.5: Protect (low HP, target taking DoT/Leech Seed, boss rage/CT nearly full)
    if (moves.includes('protect') && !isOnCooldown(battle, actor, 'protect')) {
      const st = battleStates.get(battle);
      const tgtBleeding = target.status === 'burn' || target.status === 'poison' || st?.seeded.has(target.uid);
      const bossNearRage = (target.rageMax != null && (target.rage || 0) >= target.rageMax - 1) || !!battle?.raidCtx?.ctFull;
      if (bossNearRage || (tgtBleeding && aHpPct <= 0.65 && rng() < 0.6) || (aHpPct <= 0.4 && rng() < 0.5)) {
        return { kind: 'tactical', key: 'protect' };
      }
    }

    // Tier 3: Weather setup (early/mid fight when beneficial)
    const wMove = pickWeatherMove(battle, actor, target, moves);
    if (wMove && (battle.turn <= 2 || rng() < 0.7)) {
      return { kind: 'tactical', key: wMove };
    }

    // Tier 3.5: Leech Seed (non-Grass target, not yet seeded, healthy target HP)
    if (moves.includes('leech-seed') && tHpPct > 0.35) {
      const st = battleStates.get(battle);
      const tTypes = Game.DEX[target.id]?.types || [];
      if (!tTypes.includes('grass') && !st?.seeded.has(target.uid)) {
        return { kind: 'tactical', key: 'leech-seed' };
      }
    }

    // Tier 4: Smart Status Control (80% player, 75% Gym/League, 45% wild/regular)
    const isGymFoe = !isAlly && (battle?.kind === 'gym' || battle?.league);
    const stPick = pickBestStatusMove(battle, actor, target, moves);
    if (stPick && rng() < (isAlly ? 0.8 : isGymFoe ? 0.75 : 0.45)) {
      return { kind: 'status', info: stPick };
    }

    // Tier 5: Setup / Stat Buffs (when healthy & below stage cap)
    const buffKey = pickBestBuffMove(battle, actor, target, moves, isAlly);
    if (buffKey && rng() < (isAlly ? 0.85 : isGymFoe ? 0.75 : 0.4)) {
      return { kind: 'tactical', key: buffKey };
    }

    // Tier 6: Optimal Attack Move (Single vs Spread, 0.75x calc, multi-foe KO value, secondary status & friendly-fire safety!)
    const isMultiField = (battle?.allies?.length || 0) > 1 || (battle?.foes?.length || 0) > 1;
    if (isMultiField) {
      let bestKey = null;
      let bestScore = -Infinity;
      let bestRawDmg = 0;
      for (const mk of moves) {
        if (Game.movePower(mk, actor) <= 0) continue;
        const ev = evaluateAttackMove(battle, actor, target, isAlly, mk);
        if (ev.enemyDmg <= 0) continue;
        if (ev.score > bestScore || (ev.score === bestScore && ev.enemyDmg > bestRawDmg)) {
          bestScore = ev.score;
          bestRawDmg = ev.enemyDmg;
          bestKey = mk;
        }
      }
      if (bestKey) return { kind: 'attack', key: bestKey };
      return null;
    }

    // Single battle (1v1): raw expected damage + secondary status bonus when >= 88% of top damage
    let topKey = null;
    let topDmg = 0;
    const scored = [];
    for (const mk of moves) {
      if (SELF_KO_MOVES.has(mk)) {
        const aHpPctNow = Game.curHp(actor) / Math.max(1, Game.maxHp(actor));
        if (aHpPctNow > 0.35 || totalOwnLiving(battle, isAlly) <= 1) continue;
      }
      const d = expectedDamage(battle, actor, target, mk);
      if (d > 0) {
        scored.push({ key: mk, dmg: d });
        if (d > topDmg) { topDmg = d; topKey = mk; }
      }
    }
    if (topKey) {
      let bestKey = topKey;
      let bestVal = topDmg;
      for (const item of scored) {
        if (item.dmg < topDmg * 0.88) continue;
        const fx = ctx.STATUS?.MOVES?.[item.key];
        if (fx && ctx.STATUS.canGet(target, fx[0])) {
          const bonus = item.dmg * (1 + Math.min(0.22, (fx[1] / 100) * 0.55));
          if (bonus > bestVal) { bestVal = bonus; bestKey = item.key; }
        }
      }
      return { kind: 'attack', key: bestKey };
    }

    return null;
  }

  // Execute one of the 19 tactical moves and return attack-compatible battle event(s)
  function execTactical(battle, actor, target, moveKey, isAlly) {
    const Game = ctx.Game;
    const MOVES = ctx.MOVES;
    const mv = MOVES[moveKey];
    const def = TACTICAL[moveKey];
    const tx = T();
    const esc = ctx.UI?.esc || (s => String(s));
    const aName = esc(Game.DEX[actor.id]?.name || '');
    const tName = esc(Game.DEX[target.id]?.name || '');
    const mvName = esc(mv?.name || moveKey);

    const baseEv = {
      type: 'attack',
      side: isAlly ? 'ally' : 'enemy',
      targetSide: isAlly ? 'enemy' : 'ally',
      kind: battle.kind,
      uid: actor.uid,
      target: target.uid,
      move: { key: moveKey, name: mv?.name || moveKey, type: mv?.type || 'normal', power: 0, acc: 100 },
      damage: 0,
      miss: false,
      crit: false,
      eff: 1,
      statusMove: true,
      tactical: def.kind,
      hp: Game.curHp(target),
      maxHp: Game.maxHp(target),
    };

    const foeHpMult = !isAlly && (actor.hpMult || 1) > 1 ? actor.hpMult : 1;
    if (def.cd) setCooldown(battle, actor, moveKey, (def.kind === 'heal' || def.kind === 'rest') && foeHpMult > 1 ? def.cd + 2 : def.cd);

    if (def.kind === 'buff') {
      const applied = addStages(battle, actor, def.boosts);
      if (applied.length) {
        battle.calm = 0;
        const txt = applied.map(([k, v]) => `${tStat(k)} +${v}`).join('、');
        baseEv.tacticalText = tx.logBuff(aName, mvName, txt);
        baseEv.stageFloat = applied.map(([k, v]) => `${tShortStat(k)} +${v}`).join(' ');
        baseEv.tacticalTarget = 'self';
      } else {
        baseEv.miss = true;
      }
      return [baseEv];
    }

    if (def.kind === 'heal') {
      const maxHp = Game.maxHp(actor);
      const curHp = Game.curHp(actor);
      let ratio = def.ratio;
      if (def.weatherScale) {
        const w = activeWeather(battle);
        if (w === 'sun') ratio = 2 / 3;
        else if (w === 'rain' || w === 'storm' || w === 'sand' || w === 'hail' || w === 'snow' || w === 'blizzard') ratio = 0.25;
      }
      // Prevent inflated-HP enemies (e.g. raid/legend bosses with hpMult > 1) from healing multiple Pokémon bars
      if (foeHpMult > 1) ratio = Math.max(0.12, ratio / foeHpMult);
      const gain = Math.max(1, Math.min(maxHp - curHp, Math.round(maxHp * ratio)));
      actor.hp = Math.min(maxHp, curHp + gain);
      battle.calm = 0;
      baseEv.heal = gain;
      baseEv.selfHp = actor.hp;
      baseEv.selfMaxHp = maxHp;
      baseEv.tacticalTarget = 'self';
      baseEv.tacticalText = tx.logHeal(aName, mvName, gain);
      return [baseEv];
    }

    if (def.kind === 'rest') {
      const maxHp = Game.maxHp(actor);
      const curHp = Game.curHp(actor);
      // On high-hpMult bosses, Rest restores 1 base HP bar rather than full inflated bar
      const targetHp = foeHpMult > 1
        ? Math.min(maxHp, curHp + Math.max(1, Math.round(maxHp / foeHpMult)))
        : maxHp;
      actor.hp = targetHp;
      ctx.STATUS?.clear?.(actor);
      ctx.STATUS?.inflict?.(actor, 'sleep');
      actor.sleep = 2;
      battle.calm = 0;
      baseEv.heal = Math.max(0, targetHp - curHp);
      baseEv.selfHp = actor.hp;
      baseEv.selfMaxHp = maxHp;
      baseEv.tacticalTarget = 'self';
      baseEv.tacticalText = tx.logRest(aName, mvName);
      return [baseEv];
    }

    if (def.kind === 'protect') {
      getBState(battle).protect.add(actor.uid);
      battle.calm = 0;
      baseEv.tacticalTarget = 'self';
      baseEv.tacticalText = tx.logProtect(aName, mvName);
      return [baseEv];
    }

    if (def.kind === 'seed') {
      const tTypes = Game.DEX[target.id]?.types || [];
      if (tTypes.includes('grass')) {
        baseEv.eff = 0;
        baseEv.tacticalText = tx.logSeedImmune(tName);
      } else {
        getBState(battle).seeded.set(target.uid, { bySide: isAlly ? 'ally' : 'enemy' });
        battle.calm = 0;
        baseEv.tacticalText = tx.logSeed(aName, mvName, tName);
      }
      return [baseEv];
    }

    if (def.kind === 'weather') {
      const wd = ctx.HELD_ITEMS?.weatherDuration ? ctx.HELD_ITEMS.weatherDuration(actor, def.weather) : { turns: def.turns, mapMs: 2 * 60_000 };
      getBState(battle).weather = { type: def.weather, left: wd.turns };
      const mapUpdated = !!ctx.WEATHER?.setMapWeather?.(def.weather, wd.mapMs);
      battle.calm = 0;
      baseEv.tacticalTarget = 'self';
      baseEv.tacticalText = mapUpdated
        ? tx.logWeatherMap(aName, mvName, tWeather(def.weather))
        : tx.logWeather(aName, mvName, tWeather(def.weather));
      return [baseEv];
    }

    return [baseEv];
  }

  // Round-end effects for an acting mon: Leech Seed drain & Sandstorm/Hail/Snow/Blizzard chip damage
  function turnEnd(battle, mon, isAlly, dealDmg, onKo) {
    if (!battle || !mon) return [];
    const st = battleStates.get(battle);
    const Game = ctx.Game;
    const esc = ctx.UI?.esc || (s => String(s));
    const tx = T();
    const out = [];

    // 1. Leech Seed drain on mon (Magic Guard immune!)
    if (st && Game.curHp(mon) > 0 && st.seeded.has(mon.uid) && !ctx.ABILITIES?.isImmuneToIndirect?.(mon, 'leech', battle)) {
      const seed = st.seeded.get(mon.uid);
      const isBossTarget = !isAlly && (battle.boss || mon.rageMax != null);
      const drain = Math.max(1, Math.floor(Game.maxHp(mon) / (isBossTarget ? 16 : 8)));
      const newHp = dealDmg(mon, drain);
      battle.calm = 0;
      const receivers = seed.bySide === 'ally'
        ? (battle.allies || []).map(u => Game.getMon(u)).filter(m => m && Game.curHp(m) > 0)
        : (battle.foes || []).map(u => battle.enemies?.find(e => e.uid === u)).filter(m => m && Game.curHp(m) > 0);
      let healed = 0;
      const rx = receivers[0];
      if (rx) {
        const rMax = Game.maxHp(rx);
        const rCur = Game.curHp(rx);
        healed = Math.min(rMax - rCur, drain);
        rx.hp = rCur + healed;
      }
      out.push({
        type: 'status',
        uid: mon.uid,
        side: isAlly ? 'ally' : 'enemy',
        status: 'poison',
        what: 'hurt',
        damage: drain,
        hp: newHp,
        maxHp: Game.maxHp(mon),
        customLog: tx.logSeedDrain(esc(Game.DEX[mon.id]?.name || ''), drain, healed),
      });
      if (newHp <= 0 && onKo) out.push(...onKo(battle, mon, isAlly));
    }

    // 2. Sandstorm / Hail / Snow / Blizzard chip damage (1/16 max HP; Magic Guard & Overcoat immune!)
    const curW = activeWeather(battle);
    if (Game.curHp(mon) > 0 && !ctx.ABILITIES?.isImmuneToIndirect?.(mon, 'weather', battle) && (curW === 'sand' || curW === 'hail' || curW === 'snow' || curW === 'blizzard')) {
      const w = curW;
      const types = Game.DEX[mon.id]?.types || [];
      const isIceWeather = w === 'hail' || w === 'snow' || w === 'blizzard';
      const immune = w === 'sand'
        ? types.some(tp => tp === 'rock' || tp === 'ground' || tp === 'steel')
        : isIceWeather
          ? types.includes('ice')
          : true;
      if (!immune) {
        const isBossTarget = !isAlly && (battle.boss || mon.rageMax != null);
        const chip = Math.max(1, Math.floor(Game.maxHp(mon) / (isBossTarget ? 24 : 16)));
        const newHp = dealDmg(mon, chip);
        battle.calm = 0;
        out.push({
          type: 'status',
          uid: mon.uid,
          side: isAlly ? 'ally' : 'enemy',
          status: isIceWeather ? 'freeze' : 'burn',
          what: 'hurt',
          damage: chip,
          hp: newHp,
          maxHp: Game.maxHp(mon),
          customLog: tx.logWeatherTick(esc(Game.DEX[mon.id]?.name || ''), tWeather(w), chip),
        });
        if (newHp <= 0 && onKo) out.push(...onKo(battle, mon, isAlly));
      }
    }

    // 3. Held Item turn-end triggers (Leftovers, Black Sludge, Lum Berry, White Herb)
    if (ctx.HELD_ITEMS?.turnEnd && Game.curHp(mon) > 0) {
      out.push(...ctx.HELD_ITEMS.turnEnd(battle, mon, isAlly, dealDmg, onKo));
    }

    // 4. Ability turn-end triggers (Speed Boost, Poison Heal, Rain Dish, Ice Body, Dry Skin, Solar Power)
    if (ctx.ABILITIES?.turnEnd && Game.curHp(mon) > 0) {
      out.push(...ctx.ABILITIES.turnEnd(battle, mon, isAlly, dealDmg, onKo));
    }

    return out;
  }

  // Called once per full battle round when queue refills
  function onNewRound(battle) {
    const st = battle && battleStates.get(battle);
    if (!st) return;
    if (st.weather && st.weather.left > 0) {
      st.weather.left--;
      if (st.weather.left <= 0) st.weather = null;
    }
  }

  function blockedLog(target) {
    const esc = ctx.UI?.esc || (s => String(s));
    return T().logBlocked(esc(ctx.Game?.DEX?.[target.id]?.name || ''));
  }

  function friendlyTag(dmg) {
    const tx = T();
    return dmg > 0 ? tx.friendlyHit(dmg) : tx.friendlyImmune;
  }

  global.BATTLE_AI = {
    TACTICAL,
    ALL_ADJACENT_MOVES,
    ALL_FOES_MOVES,
    SELF_KO_MOVES,
    SPREAD_DRAIN,
    SPREAD_MULT,
    bind,
    isTactical,
    moveScope,
    isSelfKo,
    spreadDrainRatio,
    spreadLabel,
    spreadLog,
    friendlyTag,
    resolveTargets,
    evaluateAttackMove,
    lethalScale,
    describe,
    stageToMult,
    getStage,
    getStages,
    stageMult,
    addStages,
    resetStages,
    clearNegativeStages,
    uiChips,
    weatherBadge,
    activeWeather,
    setBattleWeather,
    arenaWeather,
    weatherDamageMult,
    isProtected,
    consumeProtect,
    onTurnStart,
    onNewRound,
    decide,
    execTactical,
    turnEnd,
    blockedLog,
    expectedDamage,
  };
})(window);
