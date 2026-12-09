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
        protect: new Set(),  // monUid currently protected until hit or next own turn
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

  const TEXT = {
    'zh-Hans': {
      stat: { atk: '攻击', def: '防御', spa: '特攻', spd: '特防', spe: '速度' },
      weatherName: { rain: '下雨', sun: '大晴天', sand: '沙暴', hail: '冰雹' },
      descBuff: b => '强化 · ' + Object.entries(b).map(([k, v]) => `${tStat(k)} +${v}阶`).join(' / '),
      descHeal: w => w ? '回复 · 回复 HP（晴天 66% / 常规 50%）' : '回复 · 回复 50% 最大 HP',
      descRest: '回复 · 回满 HP 并清除异常，进入睡眠',
      descProtect: '防御 · 抵挡下一次敌方攻击（冷却 2 回合）',
      descSeed: '消耗 · 寄生目标，每回合吸取 HP（草系免疫）',
      descWeather: w => `天气 · 开启${tWeather(w)} 5 回合`,
      logBuff: (m, mv, txt) => `<b>${m}</b> 使用了 ${mv}！${txt}！`,
      logHeal: (m, mv, n) => `<b>${m}</b> 使用了 ${mv}，回复了 <b>${n}</b> 点 HP！`,
      logRest: (m, mv) => `<b>${m}</b> 使用了 ${mv}，回复全部 HP 并沉沉睡去！`,
      logProtect: (m, mv) => `<b>${m}</b> 使出了 ${mv}，进入了守住姿态！`,
      logBlocked: (m) => `<b>${m}</b> 守住了本次攻击！`,
      logSeed: (m, mv, tgt) => `<b>${m}</b> 使用了 ${mv}，在 <b>${tgt}</b> 身上种下了种子！`,
      logSeedImmune: (tgt) => `寄生种子对 <b>${tgt}</b> 没有效果…`,
      logSeedDrain: (tgt, d, h) => `寄生种子吸取了 <b>${tgt}</b> ${d} 点体力（己方回复 ${h} 点）！`,
      logWeather: (m, mv, w) => `<b>${m}</b> 使用了 ${mv}，场上变成了<b>${w}</b>天气！`,
      logWeatherTick: (m, w, d) => `<b>${m}</b> 受到了${w}的伤害（-${d}）！`,
      logWeatherEnd: (w) => `场上的${w}天气结束了。`,
    },
    en: {
      stat: { atk: 'Atk', def: 'Def', spa: 'SpA', spd: 'SpD', spe: 'Spe' },
      weatherName: { rain: 'Rain', sun: 'Harsh Sunlight', sand: 'Sandstorm', hail: 'Hail' },
      descBuff: b => 'Setup · ' + Object.entries(b).map(([k, v]) => `${tStat(k)} +${v}`).join(' / '),
      descHeal: w => w ? 'Heal · Restores HP (66% Sun / 50% Normal)' : 'Heal · Restores 50% Max HP',
      descRest: 'Heal · Full HP & cures status, then sleeps',
      descProtect: 'Defense · Blocks next enemy hit (2-turn CD)',
      descSeed: 'Drain · Drains target HP every turn (Grass immune)',
      descWeather: w => `Weather · Sets ${tWeather(w)} for 5 turns`,
      logBuff: (m, mv, txt) => `<b>${m}</b> used ${mv}! ${txt}!`,
      logHeal: (m, mv, n) => `<b>${m}</b> used ${mv} and restored <b>${n}</b> HP!`,
      logRest: (m, mv) => `<b>${m}</b> used ${mv}, restored full HP and fell asleep!`,
      logProtect: (m, mv) => `<b>${m}</b> used ${mv} and protected itself!`,
      logBlocked: (m) => `<b>${m}</b> protected itself from the attack!`,
      logSeed: (m, mv, tgt) => `<b>${m}</b> planted a Leech Seed on <b>${tgt}</b>!`,
      logSeedImmune: (tgt) => `Leech Seed doesn't affect <b>${tgt}</b>…`,
      logSeedDrain: (tgt, d, h) => `Leech Seed sapped ${d} HP from <b>${tgt}</b> (+${h} HP)!`,
      logWeather: (m, mv, w) => `<b>${m}</b> used ${mv}! ${w} began!`,
      logWeatherTick: (m, w, d) => `<b>${m}</b> is buffeted by ${w} (-${d})!`,
      logWeatherEnd: (w) => `The ${w} subsided.`,
    },
  };

  function lang() {
    const l = ctx.I18n?.lang || ctx.LANG_PICK?.lang || global.LANG_PICK?.lang || 'zh-Hans';
    return l.startsWith('zh') ? 'zh-Hans' : 'en';
  }
  function T() { return TEXT[lang()] || TEXT.en; }
  function tStat(s) { return T().stat[s] || s; }
  function tWeather(w) { return T().weatherName[w] || w; }

  function bind(appScope) {
    if (appScope) ctx = appScope;
  }

  function isTactical(moveKey) {
    return !!TACTICAL[moveKey];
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

  function stageMult(battle, mon, stat) {
    const s = getStage(battle, mon, stat);
    return s ? stageToMult(s) : 1;
  }

  function addStages(battle, mon, boosts) {
    const st = getBState(battle);
    if (!st || !mon?.uid) return [];
    let cur = st.stages.get(mon.uid);
    if (!cur) {
      cur = { atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
      st.stages.set(mon.uid, cur);
    }
    const applied = [];
    for (const [k, delta] of Object.entries(boosts)) {
      const prev = cur[k] || 0;
      const next = Math.max(-6, Math.min(6, prev + delta));
      if (next !== prev) {
        cur[k] = next;
        applied.push([k, next - prev]);
      }
    }
    return applied;
  }

  function activeWeather(battle) {
    const st = battle && battleStates.get(battle);
    return st?.weather?.left > 0 ? st.weather.type : null;
  }

  function weatherDamageMult(battle, moveType, fallbackMult = 1) {
    const w = activeWeather(battle);
    if (!w) return fallbackMult;
    if (w === 'rain') return moveType === 'water' ? 1.5 : moveType === 'fire' ? 0.5 : 1;
    if (w === 'sun') return moveType === 'fire' ? 1.5 : moveType === 'water' ? 0.5 : 1;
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

  function isProtected(battle, mon) {
    const st = battle && battleStates.get(battle);
    return !!(st && mon?.uid && st.protect.has(mon.uid));
  }

  function consumeProtect(battle, mon) {
    const st = battle && battleStates.get(battle);
    if (!st || !mon?.uid || !st.protect.has(mon.uid)) return false;
    st.protect.delete(mon.uid);
    return true;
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
    let eff = 1;
    for (const tp of tDex.types) eff *= ctx.TYPE_CHART?.[mv.type]?.[tp] ?? 1;
    if (eff === 0) return 0;
    const effClamped = Math.min(ctx.CONFIG?.TYPE_EFF_MAX || 2, Math.max(ctx.CONFIG?.TYPE_EFF_MIN || 0.25, eff));

    const aSt = Game.statsOf(actor);
    const tSt = Game.statsOf(target);
    const isPhys = mv.cat === 'phys';
    const burnMult = isPhys && actor.status === 'burn' ? 0.5 : 1;
    const atk = (isPhys ? aSt.atk * burnMult : aSt.spa) * stageMult(battle, actor, isPhys ? 'atk' : 'spa');
    const def = Math.max(1, (isPhys ? tSt.def : tSt.spd) * stageMult(battle, target, isPhys ? 'def' : 'spd'));

    const stab = aDex.types.includes(mv.type) ? 1.5 : 1;
    const acc = (Game.moveAcc(moveKey, actor) || 100) / 100;
    const wMult = weatherDamageMult(battle, mv.type, 1);
    const lv = Game.lvl ? Game.lvl(actor) : actor.level;
    return (((2 * lv / 5 + 2) * pw * atk / def) / 50 + 2) * stab * effClamped * wMult * acc;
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

      // Enemy AI boosts slightly less aggressively than player-configured 4-move kit
      if (!isAlly) score *= 0.65;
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
      if (curW === def.weather || isOnCooldown(battle, actor, mk)) continue;

      if (def.weather === 'rain' && moves.some(k => MOVES[k]?.type === 'water' && Game.movePower(k, actor) > 0)) return mk;
      if (def.weather === 'sun' && moves.some(k => (MOVES[k]?.type === 'fire' && Game.movePower(k, actor) > 0) || k === 'synthesis' || k === 'moonlight')) return mk;
      if (def.weather === 'sand' && !tTypes.some(tp => tp === 'rock' || tp === 'ground' || tp === 'steel')) return mk;
      if (def.weather === 'hail' && !tTypes.includes('ice')) return mk;
    }
    return null;
  }

  // Main 7-Tier Tactical Auto-Cast Decision Engine
  // Returns null -> fall through to standard attack; OR { kind: 'tactical', key } / { kind: 'status', info } / { kind: 'attack', key }
  function decide(battle, actor, target, isAlly, hasLethal) {
    // Tier 1: Lethal Finisher always wins!
    if (hasLethal) return null;

    const Game = ctx.Game;
    const moves = actorMoves(actor);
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

    // Tier 2.5: Protect (when low HP, or target taking DoT/Leech Seed, or boss rage nearly full)
    if (moves.includes('protect') && !isOnCooldown(battle, actor, 'protect')) {
      const st = battleStates.get(battle);
      const tgtBleeding = target.status === 'burn' || target.status === 'poison' || st?.seeded.has(target.uid);
      const bossNearRage = target.rageMax != null && (target.rage || 0) >= target.rageMax - 1;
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

    // Tier 4: Smart Status Control (80% priority when target is healthy & not statused)
    const stPick = pickBestStatusMove(battle, actor, target, moves);
    if (stPick && rng() < (isAlly ? 0.8 : 0.45)) {
      return { kind: 'status', info: stPick };
    }

    // Tier 5: Setup / Stat Buffs (when healthy & below stage cap)
    const buffKey = pickBestBuffMove(battle, actor, target, moves, isAlly);
    if (buffKey && rng() < (isAlly ? 0.85 : 0.4)) {
      return { kind: 'tactical', key: buffKey };
    }

    // Tier 6: Optimal Attack Move (expected damage + secondary status bonus when >= 88% of top damage)
    let topKey = null;
    let topDmg = 0;
    const scored = [];
    for (const mk of moves) {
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

    if (def.cd) setCooldown(battle, actor, moveKey, def.cd);

    if (def.kind === 'buff') {
      const applied = addStages(battle, actor, def.boosts);
      if (applied.length) {
        battle.calm = 0;
        const txt = applied.map(([k, v]) => `${tStat(k)} +${v}`).join('、');
        baseEv.tacticalText = tx.logBuff(aName, mvName, txt);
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
        else if (w === 'rain' || w === 'sand' || w === 'hail') ratio = 0.25;
      }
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
      actor.hp = maxHp;
      ctx.STATUS?.clear?.(actor);
      ctx.STATUS?.inflict?.(actor, 'sleep');
      actor.sleep = 2;
      battle.calm = 0;
      baseEv.heal = Math.max(0, maxHp - curHp);
      baseEv.selfHp = maxHp;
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
      getBState(battle).weather = { type: def.weather, left: def.turns };
      battle.calm = 0;
      baseEv.tacticalTarget = 'self';
      baseEv.tacticalText = tx.logWeather(aName, mvName, tWeather(def.weather));
      return [baseEv];
    }

    return [baseEv];
  }

  // Round-end effects for an acting mon: Leech Seed drain & Sandstorm/Hail chip damage
  function turnEnd(battle, mon, isAlly, dealDmg, onKo) {
    const st = battle && battleStates.get(battle);
    if (!st || !mon) return [];
    const Game = ctx.Game;
    const esc = ctx.UI?.esc || (s => String(s));
    const tx = T();
    const out = [];

    // 1. Leech Seed drain on mon
    if (Game.curHp(mon) > 0 && st.seeded.has(mon.uid)) {
      const seed = st.seeded.get(mon.uid);
      const isBossTarget = !isAlly && (battle.boss || mon.rageMax != null);
      const drain = Math.max(1, Math.floor(Game.maxHp(mon) / (isBossTarget ? 16 : 8)));
      const newHp = dealDmg(mon, drain);
      battle.calm = 0;
      // Heal an active opponent mon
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

    // 2. Sandstorm / Hail chip damage (1/16 max HP)
    if (Game.curHp(mon) > 0 && st.weather && st.weather.left > 0) {
      const w = st.weather.type;
      const types = Game.DEX[mon.id]?.types || [];
      const immune = w === 'sand'
        ? types.some(tp => tp === 'rock' || tp === 'ground' || tp === 'steel')
        : w === 'hail'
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
          status: w === 'hail' ? 'freeze' : 'burn',
          what: 'hurt',
          damage: chip,
          hp: newHp,
          maxHp: Game.maxHp(mon),
          customLog: tx.logWeatherTick(esc(Game.DEX[mon.id]?.name || ''), tWeather(w), chip),
        });
        if (newHp <= 0 && onKo) out.push(...onKo(battle, mon, isAlly));
      }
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

  global.BATTLE_AI = {
    TACTICAL,
    bind,
    isTactical,
    describe,
    stageToMult,
    getStage,
    stageMult,
    addStages,
    activeWeather,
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
