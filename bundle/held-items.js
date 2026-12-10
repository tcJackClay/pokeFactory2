(function (global) {
  'use strict';

  let ctx = global;
  // Ephemeral per-battle state (zero save pollution!)
  // battle -> { choiceLock: Map<uid, moveKey>, metro: Map<uid, {key, count}>, used: Set<`${uid}:${item}`> }
  const battleMap = new WeakMap();

  function getBState(battle) {
    if (!battle) return null;
    let st = battleMap.get(battle);
    if (!st) {
      st = { choiceLock: new Map(), metro: new Map(), used: new Set() };
      battleMap.set(battle, st);
    }
    return st;
  }

  const REGION_ORDER = ['kanto', 'johto', 'hoenn', 'sinnoh', 'unova', 'kalos'];
  const REGION_NAMES = {
    johto: '城都 (Gen II)',
    hoenn: '丰缘 (Gen III)',
    sinnoh: '神奥 (Gen IV)',
    unova: '合众 (Gen V)',
    kalos: '卡洛斯 (Gen VI)',
  };

  // 5-Region Staged Held Item Catalog (Initial Era: Johto / Gen II)
  const CATALOG = [
    // ── Tier 1: Johto (Gen II — Initial Held Items Era!) ──
    { id: 'leftovers',       region: 'johto',  cost: 35, icon: '🍎', name: '吃剩的东西',     consumable: false, desc: '每回合末回复 1/16 最大 HP' },
    { id: 'quick-claw',      region: 'johto',  cost: 22, icon: '⚡', name: '先制之爪',       consumable: false, desc: '每回合 20% 概率抢先出手' },
    { id: 'scope-lens',      region: 'johto',  cost: 22, icon: '🎯', name: '焦点镜',         consumable: false, desc: '招式暴击率提升至 1/8' },
    { id: 'kings-rock-held', region: 'johto',  cost: 24, icon: '👑', name: '王者之证(战)',   consumable: false, desc: '攻击命中后 10% 概率造成畏缩/减速' },
    // 18-Type Boosters (Johto Gen II iconic items, +20% type damage)
    { id: 'charcoal',        region: 'johto',  cost: 16, icon: '🔥', name: '木炭',           consumable: false, boostType: 'fire',     desc: '火属性招式威力 ×1.2' },
    { id: 'mystic-water',    region: 'johto',  cost: 16, icon: '💧', name: '神秘水滴',       consumable: false, boostType: 'water',    desc: '水属性招式威力 ×1.2' },
    { id: 'miracle-seed',    region: 'johto',  cost: 16, icon: '🌿', name: '奇迹种子',       consumable: false, boostType: 'grass',    desc: '草属性招式威力 ×1.2' },
    { id: 'magnet',          region: 'johto',  cost: 16, icon: '🧲', name: '磁铁',           consumable: false, boostType: 'electric', desc: '电属性招式威力 ×1.2' },
    { id: 'never-melt-ice',  region: 'johto',  cost: 16, icon: '❄️', name: '不融冰',         consumable: false, boostType: 'ice',      desc: '冰属性招式威力 ×1.2' },
    { id: 'black-belt',      region: 'johto',  cost: 16, icon: '🥋', name: '黑带',           consumable: false, boostType: 'fighting', desc: '格斗属性招式威力 ×1.2' },
    { id: 'poison-barb',     region: 'johto',  cost: 16, icon: '☠️', name: '毒针',           consumable: false, boostType: 'poison',   desc: '毒属性招式威力 ×1.2' },
    { id: 'soft-sand',       region: 'johto',  cost: 16, icon: '🏜️', name: '柔软沙子',       consumable: false, boostType: 'ground',   desc: '地面属性招式威力 ×1.2' },
    { id: 'sharp-beak',      region: 'johto',  cost: 16, icon: '🪶', name: '锐利鸟嘴',       consumable: false, boostType: 'flying',   desc: '飞行属性招式威力 ×1.2' },
    { id: 'twisted-spoon',   region: 'johto',  cost: 16, icon: '🥄', name: '弯曲的汤匙',     consumable: false, boostType: 'psychic',  desc: '超能力属性招式威力 ×1.2' },
    { id: 'silver-powder',   region: 'johto',  cost: 16, icon: '🦋', name: '银粉',           consumable: false, boostType: 'bug',      desc: '虫属性招式威力 ×1.2' },
    { id: 'hard-stone',      region: 'johto',  cost: 16, icon: '🪨', name: '硬石头',         consumable: false, boostType: 'rock',     desc: '岩石属性招式威力 ×1.2' },
    { id: 'spell-tag',       region: 'johto',  cost: 16, icon: '👻', name: '诅咒之符',       consumable: false, boostType: 'ghost',    desc: '幽灵属性招式威力 ×1.2' },
    { id: 'dragon-fang',     region: 'johto',  cost: 18, icon: '🐉', name: '龙之牙',         consumable: false, boostType: 'dragon',   desc: '龙属性招式威力 ×1.2' },
    { id: 'black-glasses',   region: 'johto',  cost: 16, icon: '🕶️', name: '黑色眼镜',       consumable: false, boostType: 'dark',     desc: '恶属性招式威力 ×1.2' },
    { id: 'metal-coat-held', region: 'johto',  cost: 16, icon: '⚙️', name: '金属膜(战)',     consumable: false, boostType: 'steel',    desc: '钢属性招式威力 ×1.2' },
    { id: 'pixie-plate',     region: 'johto',  cost: 16, icon: '✨', name: '妖精石板',       consumable: false, boostType: 'fairy',    desc: '妖精属性招式威力 ×1.2' },
    { id: 'silk-scarf',      region: 'johto',  cost: 14, icon: '🧣', name: '丝绸围巾',       consumable: false, boostType: 'normal',   desc: '一般属性招式威力 ×1.2' },

    // ── Tier 2: Hoenn (Gen III — Sustain, Berries & First Choice Item) ──
    { id: 'shell-bell',      region: 'hoenn',  cost: 28, icon: '🔔', name: '贝壳之铃',       consumable: false, desc: '造成伤害后回复 1/8 伤害量 HP' },
    { id: 'choice-band',     region: 'hoenn',  cost: 42, icon: '🥊', name: '讲究头带',       consumable: false, desc: '物攻 ×1.5，但单场战斗锁定首次使用的招式' },
    { id: 'sitrus-berry',    region: 'hoenn',  cost: 6,  icon: '🍋', name: '文柚果(消耗)',   consumable: true,  desc: 'HP ≤ 50% 时立即回复 25% HP（消耗品，支持自动续装）' },
    { id: 'lum-berry',       region: 'hoenn',  cost: 6,  icon: '🫐', name: '木子果(消耗)',   consumable: true,  desc: '中异常状态时立即治愈（消耗品，支持自动续装）' },
    { id: 'white-herb',      region: 'hoenn',  cost: 8,  icon: '🌱', name: '白色香草(消耗)', consumable: true,  desc: '能力下降时立即复原（消耗品，支持自动续装）' },

    // ── Tier 3: Sinnoh (Gen IV — Competitive Core + Weather Rocks!) ──
    { id: 'life-orb',        region: 'sinnoh', cost: 48, icon: '🔴', name: '生命宝珠',       consumable: false, desc: '所有攻击伤害 ×1.3，每次命中自损 1/10 最大 HP' },
    { id: 'choice-specs',    region: 'sinnoh', cost: 45, icon: '👓', name: '讲究眼镜',       consumable: false, desc: '特攻 ×1.5，但单场战斗锁定首次使用的招式' },
    { id: 'choice-scarf',    region: 'sinnoh', cost: 45, icon: '🧣', name: '讲究围巾',       consumable: false, desc: '速度 ×1.5，但单场战斗锁定首次使用的招式' },
    { id: 'focus-sash',      region: 'sinnoh', cost: 10, icon: '🎀', name: '气势披带(消耗)', consumable: true,  desc: '满血受致命伤害必留 1 HP（消耗品，支持自动续装）' },
    { id: 'expert-belt',     region: 'sinnoh', cost: 36, icon: '🥋', name: '达人带',         consumable: false, desc: '效果绝佳（≥2×）招式伤害额外 ×1.2' },
    { id: 'black-sludge',    region: 'sinnoh', cost: 32, icon: '🟣', name: '黑色污泥',       consumable: false, desc: '毒系每回合末回复 1/16 HP（非毒系反扣血）' },
    { id: 'wide-lens',       region: 'sinnoh', cost: 28, icon: '🔍', name: '广角镜',         consumable: false, desc: '所有招式命中率 ×1.1' },
    { id: 'damp-rock',       region: 'sinnoh', cost: 30, icon: '💧', name: '潮湿岩石',       consumable: false, weatherRock: 'rain', desc: '求雨/降雨持续时间延长至 8 回合（全图天气 8 分钟）' },
    { id: 'heat-rock',       region: 'sinnoh', cost: 30, icon: '☀️', name: '炽热岩石',       consumable: false, weatherRock: 'sun',  desc: '大晴天/日照持续时间延长至 8 回合（全图天气 8 分钟）' },
    { id: 'smooth-rock',     region: 'sinnoh', cost: 30, icon: '🏜️', name: '沙沙岩石',       consumable: false, weatherRock: 'sand', desc: '沙暴/扬沙持续时间延长至 8 回合（全图天气 8 分钟）' },
    { id: 'icy-rock',        region: 'sinnoh', cost: 30, icon: '❄️', name: '冰冷岩石',       consumable: false, weatherRock: 'hail', desc: '冰雹/降雪持续时间延长至 8 回合（全图天气 8 分钟）' },

    // ── Tier 4: Unova (Gen V — Defensive & Niche Meta) ──
    { id: 'eviolite',        region: 'unova',  cost: 44, icon: '💎', name: '进化奇石',       consumable: false, desc: '尚可进化的宝可梦防御与特防 ×1.5' },
    { id: 'rocky-helmet',    region: 'unova',  cost: 40, icon: '⛑️', name: '凹凸头盔',       consumable: false, desc: '受物理攻击时反伤攻击方 1/6 最大 HP' },
    { id: 'air-balloon',     region: 'unova',  cost: 10, icon: '🎈', name: '气球(消耗)',     consumable: true,  desc: '免疫地面系招式，受攻击后破裂（消耗品，支持自动续装）' },
    { id: 'metronome-held',  region: 'unova',  cost: 34, icon: '🎵', name: '节拍器',         consumable: false, desc: '连续使用同一招式每回合增伤 +20%（最高 ×2.0）' },

    // ── Tier 5: Kalos (Gen VI — Endgame Counters & Signature Gear) ──
    { id: 'assault-vest',    region: 'kalos',  cost: 50, icon: '🦺', name: '突击背心',       consumable: false, desc: '特防 ×1.5，自动战斗禁用变化技（4 攻手神器）' },
    { id: 'weakness-policy', region: 'kalos',  cost: 12, icon: '⚡', name: '弱点保险(消耗)', consumable: true,  desc: '受克制攻击存活时物攻与特攻 +2 阶（消耗品，支持自动续装）' },
    { id: 'light-ball',      region: 'kalos',  cost: 45, icon: '⚡', name: '电气球',         consumable: false, species: [25],       desc: '皮卡丘专属：物攻与特攻 ×2.0' },
    { id: 'thick-club',      region: 'kalos',  cost: 45, icon: '🦴', name: '粗骨头',         consumable: false, species: [104, 105], desc: '卡拉卡拉/嘎啦嘎啦专属：物攻 ×2.0' },
  ];

  const BY_ID = Object.fromEntries(CATALOG.map(x => [x.id, x]));
  const CHOICE_IDS = new Set(['choice-band', 'choice-specs', 'choice-scarf']);

  function itemKey(id) { return `held-${id}`; }
  function idFromKey(k) { return typeof k === 'string' && k.startsWith('held-') ? k.slice(5) : null; }

  function regionUnlocked(regionKey) {
    if (!regionKey || regionKey === 'kanto') return true;
    const S = ctx.Game?.S;
    if (!S) return false;
    // Check official STORY.regionUnlocked(regionKey, S.adv)
    if (ctx.STORY?.regionUnlocked?.(regionKey, S.adv)) return true;
    // Honor regional travel history & active cross-region aside link
    if (Array.isArray(S.travel?.to) && S.travel.to.includes(regionKey)) return true;
    if (S.link?.to === regionKey || S.link?.from === regionKey) return true;
    // Fallback check against unlocked chapter index
    const firstCh = ctx.STORY?.firstChapterOf?.(regionKey);
    if (typeof firstCh === 'number' && firstCh >= 0 && (S.adv?.unlocked || 0) >= firstCh) return true;
    // Johto unlock also honors Kanto League + 150 seen
    if (regionKey === 'johto' && ctx.Game?.regionDone?.('kanto') && ctx.ROCKET_MARKET?.kantoSeen?.().done) return true;
    return false;
  }

  const REGION_COLORS = {
    johto: '#f59e0b',
    hoenn: '#10b981',
    sinnoh: '#6366f1',
    unova: '#ec4899',
    kalos: '#3b82f6',
  };
  const SPECIAL_ITEMS = {
    'ability-capsule': { icon: '💊', color: '#10b981', desc: '在宝可梦详情卡使用，可于双常规特性物种的常规特性 1 ↔ 2 之间自由切换（丰缘解锁）。' },
    'ability-patch':   { icon: '🧬', color: '#a855f7', desc: '在宝可梦详情卡使用，唤醒拥有隐藏特性物种的梦境隐藏特性（合众解锁）。' },
    'coop-pass':       { icon: '🎫', color: '#ef4444', desc: '联合共斗大厅使用，可突破当日轮换限制强开任意已解锁传说/幻兽房间。' },
  };
  const iconCache = new Map();

  function makeBadgeSvg(emoji, stroke) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect x="2" y="2" width="36" height="36" rx="9" fill="#1b2030" stroke="${stroke}" stroke-width="2.5"/><text x="20" y="26.5" text-anchor="middle" font-size="20">${emoji}</text></svg>`;
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }

  function itemIcon(key) {
    if (!key) return null;
    if (iconCache.has(key)) return iconCache.get(key);
    let url = null;
    const id = idFromKey(key);
    if (id && BY_ID[id]) {
      const def = BY_ID[id];
      url = makeBadgeSvg(def.icon || '🎒', REGION_COLORS[def.region] || '#60a5fa');
    } else if (SPECIAL_ITEMS[key]) {
      const sp = SPECIAL_ITEMS[key];
      url = makeBadgeSvg(sp.icon, sp.color);
    }
    if (url) iconCache.set(key, url);
    return url;
  }

  function itemDesc(key) {
    if (!key) return '';
    const id = idFromKey(key);
    if (id && BY_ID[id]) {
      const def = BY_ID[id];
      const reg = REGION_NAMES[def.region] || def.region;
      return `【携带道具 · ${reg}】${def.desc}（在宝可梦详情卡「装备」槽穿戴）`;
    }
    if (SPECIAL_ITEMS[key]) return SPECIAL_ITEMS[key].desc;
    return '';
  }

  // Held Items system officially opens in Johto (Gen II initial era)!
  function isUnlocked() {
    return regionUnlocked('johto');
  }

  function isItemUnlocked(id) {
    const def = BY_ID[id];
    if (!def) return false;
    return regionUnlocked(def.region);
  }

  function countInBag(id) {
    return ctx.Game?.itemCount ? ctx.Game.itemCount(itemKey(id)) : (ctx.Game?.S?.items?.[itemKey(id)] || 0);
  }

  function addToBag(id, qty) {
    if (!BY_ID[id] || !ctx.Game) return;
    if (ctx.Game.addItem) ctx.Game.addItem(itemKey(id), qty);
    else if (ctx.Game.S) {
      ctx.Game.S.items ||= {};
      ctx.Game.S.items[itemKey(id)] = Math.max(0, (ctx.Game.S.items[itemKey(id)] || 0) + qty);
      ctx.Game.save?.();
    }
  }

  function heldDef(mon, battle = null) {
    if (!mon?.held) return null;
    if (ctx.ABILITIES?.blocksHeldItem?.(mon, battle)) return null;
    return BY_ID[mon.held] || null;
  }

  // Equip an item from bag onto mon (swaps previous item back to bag cleanly)
  function equip(monUid, id) {
    const Game = ctx.Game;
    if (!Game) return { ok: false, error: 'no_game' };
    if (!isUnlocked()) return { ok: false, error: 'locked', msg: '推进至「城都地区」后解锁宝可梦道具装备系统！' };
    const mon = Game.getMon(monUid);
    if (!mon) return { ok: false, error: 'not_found' };
    const def = BY_ID[id];
    if (!def) return { ok: false, error: 'invalid' };
    if (mon.held === id) return { ok: true, same: true };
    if (countInBag(id) <= 0) return { ok: false, error: 'no_stock', msg: `背包中没有 ${def.name}，请先在黑市购买！` };

    // Return old held item to bag (or safely unequip Mega Stone)
    if (mon.held && ctx.MEGA_GEAR?.isMegaHeld?.(mon.held)) {
      ctx.MEGA_GEAR.unequipMegaStone(monUid);
    } else if (mon.held && BY_ID[mon.held]) {
      addToBag(mon.held, 1);
    }
    addToBag(id, -1);
    mon.held = id;
    if (def.consumable && mon.autoRestock === undefined) mon.autoRestock = true;
    Game.save?.();
    ctx.Cloud?.touch?.();
    return { ok: true, mon, item: def };
  }

  function unequip(monUid) {
    const Game = ctx.Game;
    const mon = Game?.getMon?.(monUid);
    if (!mon || !mon.held) return { ok: false };
    if (ctx.MEGA_GEAR?.isMegaHeld?.(mon.held)) {
      return ctx.MEGA_GEAR.unequipMegaStone(monUid);
    }
    const oldId = mon.held;
    if (BY_ID[oldId]) addToBag(oldId, 1);
    mon.held = null;
    Game.save?.();
    ctx.Cloud?.touch?.();
    return { ok: true, oldId };
  }

  function setAutoRestock(monUid, on) {
    const Game = ctx.Game;
    const mon = Game?.getMon?.(monUid);
    if (!mon) return false;
    mon.autoRestock = !!on;
    Game.save?.();
    return mon.autoRestock;
  }

  // Real consumption of consumable held item + optional Auto-Restock from bag!
  function consumeHeld(battle, mon) {
    const def = heldDef(mon);
    if (!def || !def.consumable) return { consumed: false, restocked: false };
    const st = getBState(battle);
    const useKey = `${mon.uid}:${def.id}`;
    if (st && st.used.has(useKey)) return { consumed: false, restocked: false };
    if (st) st.used.add(useKey);

    // Ability Synergy on consumable use (Harvest keep item, Cheek Pouch / Symbiosis heal, Unburden speed!)
    const abSyn = ctx.ABILITIES?.onConsumableUse?.(battle, mon, def) || { keepItem: false, bonusHeal: 0 };

    // Enemy/temporary clones do not touch player bag
    const isPlayerMon = !!ctx.Game?.S?.mons?.some(m => m.uid === mon.uid);
    if (!isPlayerMon) return { consumed: true, restocked: false, harvested: !!abSyn.keepItem, bonusHeal: abSyn.bonusHeal || 0, name: def.name };

    // Harvest preserved the consumable without spending bag stock!
    if (abSyn.keepItem) {
      ctx.Game?.save?.();
      return { consumed: true, restocked: false, harvested: true, bonusHeal: abSyn.bonusHeal || 0, name: def.name, leftInBag: countInBag(def.id) };
    }

    // Real consumption!
    mon.held = null;
    let restocked = false;
    const autoOn = mon.autoRestock !== false;
    if (autoOn && countInBag(def.id) > 0) {
      addToBag(def.id, -1);
      mon.held = def.id;
      restocked = true;
    } else if (autoOn) {
      ctx.UI?.toast?.(`📦 ${def.name} 已消耗且背包库存不足，请前往黑市补货！`, null, 'info');
    }
    ctx.Game?.save?.();
    return { consumed: true, restocked, harvested: false, bonusHeal: abSyn.bonusHeal || 0, name: def.name, leftInBag: countInBag(def.id) };
  }

  function isNotUsedThisBattle(battle, mon, id) {
    if (!mon || mon.held !== id) return false;
    if (ctx.ABILITIES?.blocksHeldItem?.(mon, battle)) return false;
    const st = battle && battleMap.get(battle);
    return !(st && st.used.has(`${mon.uid}:${id}`));
  }

  // ── Combat Calculation Hooks ─────────────────────────────────────────────

  function canEvolveFurther(mon) {
    const evos = ctx.EVOLUTIONS?.[mon?.id];
    return Array.isArray(evos) && evos.length > 0;
  }

  // Stat multiplier for Atk / Def / SpA / SpD / Spe
  function statMult(battle, mon, stat) {
    const def = heldDef(mon, battle);
    if (!def) return 1;
    if (def.id === 'choice-band' && stat === 'atk') return 1.5;
    if (def.id === 'choice-specs' && stat === 'spa') return 1.5;
    if (def.id === 'choice-scarf' && stat === 'spe') return 1.5;
    if (def.id === 'assault-vest' && stat === 'spd') return 1.5;
    if (def.id === 'eviolite' && (stat === 'def' || stat === 'spd') && canEvolveFurther(mon)) return 1.5;
    if (def.id === 'light-ball' && (stat === 'atk' || stat === 'spa') && mon.id === 25) return 2.0;
    if (def.id === 'thick-club' && stat === 'atk' && (mon.id === 104 || mon.id === 105)) return 2.0;
    return 1;
  }

  // Quick Claw 20% priority check for speed ordering
  function speedBonus(battle, mon, rng = Math.random) {
    if (mon?.held === 'quick-claw' && rng() < 0.20) return 99999;
    return 0;
  }

  // Accuracy multiplier (Wide Lens x1.1)
  function accMult(mon) {
    return mon?.held === 'wide-lens' ? 1.1 : 1;
  }

  // Crit chance override (Scope Lens -> 1/8)
  function critChance(mon, baseChance) {
    return mon?.held === 'scope-lens' ? 0.125 : baseChance;
  }

  // Air Balloon Ground immunity
  function blocksGround(battle, target) {
    return isNotUsedThisBattle(battle, target, 'air-balloon');
  }

  // Damage multiplier (Type Boosters x1.2, Life Orb x1.3, Expert Belt x1.2 SE, Metronome)
  function damageMult(battle, actor, target, move, eff) {
    const def = heldDef(actor, battle);
    if (!def || !move) return 1;
    let m = 1;
    if (def.boostType && move.type === def.boostType) m *= 1.2;
    if (def.id === 'life-orb') m *= 1.3;
    if (def.id === 'expert-belt' && eff > 1) m *= 1.2;
    if (def.id === 'metronome-held' && battle && actor.uid) {
      const rec = battleMap.get(battle)?.metro.get(actor.uid);
      if (rec && rec.key === move.key) {
        m *= Math.min(2.0, 1 + 0.2 * rec.count);
      }
    }
    return m;
  }

  // Weather Rock duration extension (5 -> 8 turns / 5min -> 8min map weather!)
  function weatherDuration(actor, weatherType) {
    const def = heldDef(actor);
    if (!def?.weatherRock) return { turns: 5, mapMs: 5 * 60_000 };
    const match = def.weatherRock === weatherType || (def.weatherRock === 'hail' && weatherType === 'snow');
    return match ? { turns: 8, mapMs: 8 * 60_000 } : { turns: 5, mapMs: 5 * 60_000 };
  }

  // Focus Sash survival clamp inside damage application so(mon, dmg)
  function tryFocusSash(battle, mon, incomingDmg) {
    if (!mon || incomingDmg <= 0) return incomingDmg;
    if (!isNotUsedThisBattle(battle, mon, 'focus-sash')) return incomingDmg;
    const Game = ctx.Game;
    const cur = Game.curHp(mon);
    const max = Game.maxHp(mon);
    if (cur >= max && incomingDmg >= cur) {
      consumeHeld(battle, mon);
      return Math.max(0, cur - 1);
    }
    return incomingDmg;
  }

  // Filter usable moves for Choice Lock & Assault Vest
  function filterBattleMoves(battle, actor, moves) {
    if (!actor?.held || !Array.isArray(moves) || !moves.length) return moves;
    let list = moves;
    // Assault Vest: ban status moves
    if (actor.held === 'assault-vest') {
      const attacks = list.filter(mk => (ctx.MOVES?.[mk]?.cat || 'phys') !== 'status');
      if (attacks.length) list = attacks;
    }
    // Choice Lock: lock onto first used move of this battle
    if (CHOICE_IDS.has(actor.held) && battle) {
      const locked = battleMap.get(battle)?.choiceLock.get(actor.uid);
      if (locked && list.includes(locked)) return [locked];
    }
    return list;
  }

  // Record move use for Choice Lock & Metronome
  function onMoveUsed(battle, actor, moveKey) {
    if (!battle || !actor?.uid || !moveKey) return;
    if (CHOICE_IDS.has(actor.held)) {
      const st = getBState(battle);
      if (!st.choiceLock.has(actor.uid)) st.choiceLock.set(actor.uid, moveKey);
    }
    if (actor.held === 'metronome-held') {
      const st = getBState(battle);
      const prev = st.metro.get(actor.uid);
      if (prev && prev.key === moveKey) prev.count = Math.min(5, prev.count + 1);
      else st.metro.set(actor.uid, { key: moveKey, count: 0 });
    }
  }

  // Post-hit item triggers (Life Orb, Shell Bell, Rocky Helmet, Air Balloon Pop, Weakness Policy, Sitrus Berry)
  function afterHit(battle, actor, target, move, dealt, eff, dealDmg) {
    const Game = ctx.Game;
    if (!battle || !Game || !move) return [];
    const logs = [];
    onMoveUsed(battle, actor, move.key);

    if (dealt > 0) {
      // 1. Air Balloon pops when hit by any damaging move
      if (isNotUsedThisBattle(battle, target, 'air-balloon')) {
        consumeHeld(battle, target);
        logs.push({ kind: 'balloonPop', uid: target.uid });
      }
      // 2. Weakness Policy (+2 Atk / +2 SpA on surviving SE hit)
      if (eff > 1 && Game.curHp(target) > 0 && isNotUsedThisBattle(battle, target, 'weakness-policy')) {
        consumeHeld(battle, target);
        ctx.BATTLE_AI?.addStages?.(battle, target, { atk: 2, spa: 2 });
        logs.push({ kind: 'weaknessPolicy', uid: target.uid });
      }
      // 3. Sitrus Berry (heal 25% when dropping to <= 50% HP; Gluttony triggers at 65%!)
      const sitrusThr = ctx.ABILITIES?.sitrusThreshold ? ctx.ABILITIES.sitrusThreshold(target) : 0.5;
      if (Game.curHp(target) > 0 && Game.curHp(target) <= Game.maxHp(target) * sitrusThr && isNotUsedThisBattle(battle, target, 'sitrus-berry')) {
        consumeHeld(battle, target);
        const heal = Math.max(1, Math.round(Game.maxHp(target) * 0.25));
        target.hp = Math.min(Game.maxHp(target), Game.curHp(target) + heal);
        logs.push({ kind: 'sitrus', uid: target.uid, heal });
      }
      // 4. Rocky Helmet (physical move attacker takes 1/6 max HP; Magic Guard & Rock Head immune!)
      if (move.cat === 'phys' && target.held === 'rocky-helmet' && !ctx.ABILITIES?.blocksHeldItem?.(target, battle) && Game.curHp(actor) > 0 && !ctx.ABILITIES?.isImmuneToIndirect?.(actor, 'contact', battle)) {
        const rec = Math.max(1, Math.floor(Game.maxHp(actor) / 6));
        dealDmg ? dealDmg(actor, rec) : (actor.hp = Math.max(0, Game.curHp(actor) - rec));
        logs.push({ kind: 'rockyHelmet', uid: actor.uid, damage: rec });
      }
      // 5. Life Orb recoil (1/10 max HP; Magic Guard & Rock Head immune!)
      if (actor.held === 'life-orb' && !ctx.ABILITIES?.blocksHeldItem?.(actor, battle) && Game.curHp(actor) > 0 && !ctx.ABILITIES?.isImmuneToIndirect?.(actor, 'life-orb', battle)) {
        const rec = Math.max(1, Math.floor(Game.maxHp(actor) / 10));
        dealDmg ? dealDmg(actor, rec) : (actor.hp = Math.max(0, Game.curHp(actor) - rec));
        logs.push({ kind: 'lifeOrb', uid: actor.uid, damage: rec });
      }
      // 6. Shell Bell heal (1/8 dealt)
      if (actor.held === 'shell-bell' && Game.curHp(actor) > 0) {
        const heal = Math.max(1, Math.floor(dealt / 8));
        actor.hp = Math.min(Game.maxHp(actor), Game.curHp(actor) + heal);
        logs.push({ kind: 'shellBell', uid: actor.uid, heal });
      }
    }
    return logs;
  }

  // Turn-end triggers: Leftovers, Black Sludge, Lum Berry status cure, White Herb stat-drop cure
  function turnEnd(battle, mon, isAlly, dealDmg, onKo) {
    const Game = ctx.Game;
    if (!battle || !mon || !Game || Game.curHp(mon) <= 0) return [];
    const esc = ctx.UI?.esc || (s => String(s));
    const nm = esc(Game.DEX?.[mon.id]?.name || '');
    const out = [];

    // Lum Berry: immediately cure status & consume (auto-restock)
    if (mon.status && isNotUsedThisBattle(battle, mon, 'lum-berry')) {
      const res = consumeHeld(battle, mon);
      ctx.STATUS?.clear?.(mon);
      out.push({
        type: 'status', uid: mon.uid, side: isAlly ? 'ally' : 'enemy', status: 'heal', what: 'end',
        hp: Game.curHp(mon), maxHp: Game.maxHp(mon),
        customLog: `🫐 <b>${nm}</b> 吃下木子果治好了异常状态！${res.restocked ? '（已自动续装）' : ''}`,
      });
    }

    // White Herb: restore any negative stat stages
    if (isNotUsedThisBattle(battle, mon, 'white-herb') && ctx.BATTLE_AI?.getStages) {
      const stg = ctx.BATTLE_AI.getStages(battle, mon);
      const drops = {};
      let hasDrop = false;
      for (const [k, v] of Object.entries(stg || {})) {
        if (v < 0) { drops[k] = -v; hasDrop = true; }
      }
      if (hasDrop) {
        const res = consumeHeld(battle, mon);
        ctx.BATTLE_AI.addStages(battle, mon, drops);
        out.push({
          type: 'status', uid: mon.uid, side: isAlly ? 'ally' : 'enemy', status: 'heal', what: 'end',
          hp: Game.curHp(mon), maxHp: Game.maxHp(mon),
          customLog: `🌱 <b>${nm}</b> 的白色香草复原了下降的能力！${res.restocked ? '（已自动续装）' : ''}`,
        });
      }
    }

    // Leftovers: +1/16 max HP
    if (mon.held === 'leftovers' && Game.curHp(mon) < Game.maxHp(mon)) {
      const max = Game.maxHp(mon);
      const heal = Math.max(1, Math.floor(max / 16));
      mon.hp = Math.min(max, Game.curHp(mon) + heal);
      out.push({
        type: 'status', uid: mon.uid, side: isAlly ? 'ally' : 'enemy', status: 'heal', what: 'heal',
        hp: mon.hp, maxHp: max,
        customLog: `🍎 <b>${nm}</b> 通过吃剩的东西回复了 ${heal} 点 HP！`,
      });
    }

    // Black Sludge: +1/16 max HP for Poison, -1/16 for non-Poison
    if (mon.held === 'black-sludge') {
      const types = Game.DEX?.[mon.id]?.types || [];
      const max = Game.maxHp(mon);
      const amt = Math.max(1, Math.floor(max / 16));
      if (types.includes('poison')) {
        if (Game.curHp(mon) < max) {
          mon.hp = Math.min(max, Game.curHp(mon) + amt);
          out.push({
            type: 'status', uid: mon.uid, side: isAlly ? 'ally' : 'enemy', status: 'heal', what: 'heal',
            hp: mon.hp, maxHp: max,
            customLog: `🟣 <b>${nm}</b> 吸收黑色污泥回复了 ${amt} 点 HP！`,
          });
        }
      } else {
        const newHp = dealDmg ? dealDmg(mon, amt) : Math.max(0, Game.curHp(mon) - amt);
        out.push({
          type: 'status', uid: mon.uid, side: isAlly ? 'ally' : 'enemy', status: 'poison', what: 'hurt',
          damage: amt, hp: newHp, maxHp: max,
          customLog: `🟣 <b>${nm}</b> 受到黑色污泥的侵蚀（-${amt}）！`,
        });
        if (newHp <= 0 && onKo) out.push(...onKo(battle, mon, isAlly));
      }
    }

    return out;
  }

  // ── DexCard Tile & Equip Modal UI ────────────────────────────────────────
  function tileHTML(mon) {
    if (!isUnlocked()) return '';
    const esc = ctx.UI?.esc || (s => String(s));
    if (mon?.held && ctx.MEGA_GEAR?.isMegaHeld?.(mon.held)) {
      const gk = ctx.MEGA_GEAR.gemKeyFromHeld(mon.held);
      const gName = ctx.MEGA_GEAR.gemDisplayName(gk);
      return `<button type="button" class="dc-fact held-tile has" data-held="1" title="Mega 特殊进化石：战斗耗能触发超进化">装备<b>💎 ${esc(gName)}<small class="nat-sub" style="color:#c084fc">Mega 特殊道具</small></b></button>`;
    }
    const def = heldDef(mon);
    if (!def) {
      return `<button type="button" class="dc-fact held-tile" data-held="1" title="点击装备道具">装备<b><span class="nat-none">未装备</span><small class="nat-hint">🎒</small></b></button>`;
    }
    const sub = def.consumable
      ? `<small class="nat-sub neu">${mon.autoRestock !== false ? '自动续装✓' : '单次消耗'} · 库${countInBag(def.id)}</small>`
      : `<small class="nat-sub neu">永久装备</small>`;
    return `<button type="button" class="dc-fact held-tile has" data-held="1" title="${esc(def.desc)}">装备<b>${def.icon} ${esc(def.name)}${sub}</b></button>`;
  }

  function openEquipModal(monUid) {
    const Game = ctx.Game;
    const UI = ctx.UI;
    if (!Game || !UI) return Promise.resolve(false);
    if (!isUnlocked()) {
      UI.toast?.('推进至「城都地区」后解锁宝可梦道具装备系统！', null, 'info');
      return Promise.resolve(false);
    }
    const mon = Game.getMon(monUid);
    if (!mon) return Promise.resolve(false);

    const esc = UI.esc || (s => String(s));
    const MG = ctx.MEGA_GEAR;
    const isWearingMega = !!(MG?.isMegaHeld?.(mon.held));
    const curGemKey = isWearingMega ? MG.gemKeyFromHeld(mon.held) : null;
    const curDef = heldDef(mon);
    const ownedList = CATALOG.filter(it => countInBag(it.id) > 0 || mon.held === it.id);

    // Matching Mega Stones (Kalos Gen VI Special Held Items!)
    const matchingGems = MG?.isUnlocked?.() ? (MG.gemsForSpecies(mon.id) || []) : [];
    const megaSection = matchingGems.length ? `
      ${MG.energyBarHTML()}
      <div class="mint-grid" style="margin-bottom:10px">${matchingGems.map(g => {
        const gName = MG.gemDisplayName(g.key);
        const owned = MG.hasGemInPool(g.key);
        const cal = MG.isGemCalibrated(g.key);
        const isCur = curGemKey === g.key;
        return `<div class="mint-card ${owned ? 'has' : ''} ${isCur ? 'cur' : ''}" style="border-left-color:#c084fc">
          <div class="mint-top"><span style="font-size:22px">💎</span><div class="mint-info"><b>${esc(gName)}</b><small>${cal ? `已解封 · 单场耗能 ${MG.BATTLE_COST}` : `首次解封需 ${MG.CALIBRATE_COST} 能量`} · ${owned ? '已持有' : '未持有'}</small></div></div>
          <div class="mint-act">${isCur ? '<span class="mint-tag cur">✓ 已装备</span>' : `<button class="btn small gold" data-held-mega="${g.key}" ${owned ? '' : 'disabled'}>${cal ? '装备' : `耗能${MG.CALIBRATE_COST}解封并装备`}</button>`}</div>
        </div>`;
      }).join('')}</div>` : '';

    const curLabel = isWearingMega
      ? `💎 ${esc(MG.gemDisplayName(curGemKey))}`
      : (curDef ? `${curDef.icon} ${esc(curDef.name)}` : '未装备');
    const curDesc = isWearingMega
      ? 'Mega 特殊携带道具：能量充足时战斗自动触发超级进化（战后恢复原形态）'
      : (curDef ? curDef.desc : '');

    const body = `<div class="dexcard v2 held-modal">
      <div class="dc-head">
        <h2>🎒 宝可梦道具装备</h2>
        <div class="dc-sum"><button class="dc-x" aria-label="关闭"><i class="dc-x-ic"></i></button></div>
      </div>
      <div class="mint-cur">
        当前装备：<b>${curLabel}</b>
        ${(curDef || isWearingMega) ? `<span class="nat-eff">${esc(curDesc)}</span> <button class="btn small outline" data-held-off="1">卸下</button>` : ''}
        <label class="la-chk" style="margin-top:8px"><input type="checkbox" data-held-auto="1" ${mon.autoRestock !== false ? 'checked' : ''}><span>消耗类道具触发后自动从背包续装（库存不足时清空提示）</span></label>
      </div>
      ${megaSection}
      <div class="mint-grid">
        ${ownedList.length ? ownedList.map(it => {
          const qty = countInBag(it.id);
          const isCur = mon.held === it.id;
          return `<div class="mint-card ${qty > 0 ? 'has' : ''} ${isCur ? 'cur' : ''}">
            <div class="mint-top"><span style="font-size:22px">${it.icon}</span><div class="mint-info"><b>${esc(it.name)}</b><small>${esc(it.desc)}</small></div><span class="mint-qty">×${qty}</span></div>
            <div class="mint-act">${isCur ? '<span class="mint-tag cur">✓ 已装备</span>' : `<button class="btn small gold" data-held-pick="${it.id}">装备</button>`}</div>
          </div>`;
        }).join('') : `<div style="grid-column:1/-1;padding:18px;text-align:center;opacity:.75">背包中暂无可用常规战术装备，请前往「火箭队黑市 → 战术装备」用荣誉币兑换！</div>`}
      </div>
    </div>`;

    return UI.modal({
      className: 'dexcard-modal',
      body,
      actions: [],
      onOpen(el, close) {
        const x = el.querySelector('.dc-x');
        if (x) x.onclick = () => close(false);
        const off = el.querySelector('[data-held-off]');
        if (off) off.onclick = () => { unequip(monUid); close(true); };
        const autoChk = el.querySelector('[data-held-auto]');
        if (autoChk) autoChk.onchange = () => setAutoRestock(monUid, autoChk.checked);
        const gymChk = el.querySelector('[data-mg-gym-only]');
        if (gymChk) gymChk.onchange = () => MG?.setGymOnly?.(gymChk.checked);
        el.querySelectorAll('[data-held-mega]').forEach(btn => {
          btn.onclick = () => {
            const res = MG?.equipMegaStone?.(monUid, btn.dataset.heldMega);
            if (res?.ok) {
              UI.toast?.(`💎 已装备 ${res.name}！能量充足时将在战斗中自动超频进化！`, null, 'reward');
              close(true);
            } else if (res?.msg) {
              UI.toast?.(res.msg, null, 'error');
            }
          };
        });
        el.querySelectorAll('[data-held-pick]').forEach(btn => {
          btn.onclick = () => {
            const res = equip(monUid, btn.dataset.heldPick);
            if (res.ok) close(true);
            else if (res.msg) UI.toast?.(res.msg, null, 'error');
          };
        });
      },
    });
  }

  function bind(appScope) {
    if (appScope) ctx = appScope;
    if (ctx.ITEM_NAMES) {
      for (const it of CATALOG) ctx.ITEM_NAMES[itemKey(it.id)] = it.name;
    }
  }

  global.HELD_ITEMS = {
    CATALOG,
    BY_ID,
    REGION_ORDER,
    REGION_NAMES,
    CHOICE_IDS,
    itemKey,
    idFromKey,
    bind,
    regionUnlocked,
    isUnlocked,
    isItemUnlocked,
    countInBag,
    addToBag,
    heldDef,
    equip,
    unequip,
    setAutoRestock,
    consumeHeld,
    statMult,
    speedBonus,
    accMult,
    critChance,
    blocksGround,
    damageMult,
    weatherDuration,
    tryFocusSash,
    filterBattleMoves,
    onMoveUsed,
    afterHit,
    turnEnd,
    tileHTML,
    openEquipModal,
    itemIcon,
    itemDesc,
  };
})(window);
