/* PokeFactory Official Canon Move Power & Effects Engine
 * Restores true official Pokémon move accuracy (removes artificial ACC_CURVE),
 * canon powers (dynamic/fixed damage, weight/speed/HP/status scaling, Psyshock/Body Press/Foul Play),
 * move priority, high/guaranteed crits, Drain, Recoil, Recharge, Flinch, Damp self-KO block,
 * and 55+ secondary/side-effect stat changes wired directly into BATTLE_AI stages & UI chips.
 */
(function (global) {
  'use strict';

  let ctx = global;
  const battleMap = new WeakMap();

  function getBState(battle) {
    if (!battle) return null;
    let st = battleMap.get(battle);
    if (!st) {
      st = {
        actedThisRound: new Set(),
        flinched: new Set(),
        recharging: new Set(),
      };
      battleMap.set(battle, st);
    }
    return st;
  }

  function abilityId(mon, battle) {
    if (!mon) return null;
    if (ctx.ABILITIES?.activeAbility) return ctx.ABILITIES.activeAbility(mon, battle);
    return ctx.ABILITIES?.abilityOf?.(mon) || null;
  }

  function rand() {
    return ctx.Game?.random ? ctx.Game.random() : Math.random();
  }

  // ---- 1. Never-Miss Moves (official acc = null / ∞) ----
  const NEVER_MISS = new Set([
    'aerial-ace', 'aura-sphere', 'swift', 'magical-leaf', 'shock-wave',
    'shadow-punch', 'feint-attack', 'magnet-bomb', 'vital-throw',
    'disarming-voice', 'smart-strike', 'clear-smog', 'false-surrender',
    'kowtow-cleave', 'trump-card', 'shadow-force',
  ]);

  // ---- 2. High-Crit (+1 stage -> 12.5%) & Always-Crit Moves ----
  const ALWAYS_CRIT = new Set([
    'frost-breath', 'storm-throw', 'wicked-blow', 'surging-strikes', 'flower-trick',
  ]);
  const HIGH_CRIT = new Set([
    'stone-edge', 'leaf-blade', 'night-slash', 'cross-chop', 'psycho-cut',
    'shadow-claw', 'slash', 'crabhammer', 'karate-chop', 'razor-leaf',
    'drill-run', 'blaze-kick', 'cross-poison', 'spacial-rend', 'aeroblast',
    'attack-order', 'air-cutter', 'aqua-cutter', 'sky-attack', 'poison-tail',
    'razor-wind', 'dire-claw', 'esper-wing', 'ivy-cudgel', 'triple-arrows',
    'snipe-shot',
  ]);

  // ---- 3. Official Move Priority ----
  const PRIORITY = {
    'fake-out': 3,
    'extreme-speed': 2, 'feint': 2, 'first-impression': 2,
    'quick-attack': 1, 'bullet-punch': 1, 'mach-punch': 1, 'aqua-jet': 1,
    'ice-shard': 1, 'shadow-sneak': 1, 'vacuum-wave': 1, 'sucker-punch': 1,
    'water-shuriken': 1, 'accelerock': 1, 'jet-punch': 1, 'baby-doll-eyes': 1,
    'bide': 1, 'protect': 4, 'detect': 4, 'spiky-shield': 4, 'kings-shield': 4,
    'vital-throw': -1,
    'avalanche': -4, 'revenge': -4,
    'counter': -5, 'mirror-coat': -5,
    'roar': -6, 'whirlwind': -6, 'dragon-tail': -6, 'circle-throw': -6,
  };

  // ---- 4. Official Drain Moves (ratio of ACTUAL damage dealt) ----
  const DRAIN = {
    'absorb': 0.5,
    'mega-drain': 0.5,
    'giga-drain': 0.5,
    'drain-punch': 0.5,
    'leech-life': 0.5,
    'horn-leech': 0.5,
    'parabolic-charge': 0.5,
    'draining-kiss': 0.75,
    'oblivion-wing': 0.75,
    'bitter-blade': 0.5,
    'matcha-gotcha': 0.5,
    'dream-eater': 0.5,
  };

  // ---- 5. Official Recoil Moves (positive = fraction of damage dealt; negative = fraction of user max HP) ----
  const RECOIL = {
    'flare-blitz': 1 / 3,
    'brave-bird': 1 / 3,
    'double-edge': 1 / 3,
    'wood-hammer': 1 / 3,
    'volt-tackle': 1 / 3,
    'wave-crash': 1 / 3,
    'head-smash': 1 / 2,
    'light-of-ruin': 1 / 2,
    'take-down': 1 / 4,
    'submission': 1 / 4,
    'wild-charge': 1 / 4,
    'head-charge': 1 / 4,
    'struggle': -0.25, // 1/4 of user max HP
  };

  // ---- 6. Official Recharge Moves (150 canon power + 1-turn recharge lock) ----
  const RECHARGE_MOVES = new Set([
    'hyper-beam', 'giga-impact', 'blast-burn', 'hydro-cannon', 'frenzy-plant',
    'rock-wrecker', 'roar-of-time', 'eternabeam', 'prismatic-laser', 'meteor-assault',
  ]);

  // ---- 7. Self-KO Moves (blocked by Damp) ----
  const SELF_KO_MOVES = new Set(['explosion', 'self-destruct', 'misty-explosion']);

  // ---- 8. Official Flinch Moves (chance in %) ----
  const FLINCH = {
    'fake-out': 100,
    'rock-slide': 30, 'iron-head': 30, 'air-slash': 30, 'bite': 30,
    'icicle-crash': 30, 'headbutt': 30, 'stomp': 30, 'astonish': 30,
    'heart-stamp': 30, 'steamroller': 30, 'zing-zap': 30, 'sky-attack': 30,
    'rolling-kick': 30, 'needle-arm': 30, 'snore': 30, 'low-kick': 0,
    'waterfall': 20, 'dark-pulse': 20, 'zen-headbutt': 20, 'dragon-rush': 20,
    'twister': 20, 'waterfall-hit': 20,
    'extrasensory': 10, 'fire-fang': 10, 'ice-fang': 10, 'thunder-fang': 10,
    'bone-club': 10, 'hyper-fang': 10,
  };

  // ---- 9. Official Attack Secondary & Side-Effect Stat Changes ----
  // target: 'self' | 'foe', chance: 0..100, onKo?: boolean, stats: { atk?, def?, spa?, spd?, spe? }
  const STAT_EFFECTS = {
    // 100% Self Stat Drops (High-Power Drawbacks)
    'close-combat':   { target: 'self', chance: 100, stats: { def: -1, spd: -1 } },
    'superpower':     { target: 'self', chance: 100, stats: { atk: -1, def: -1 } },
    'draco-meteor':   { target: 'self', chance: 100, stats: { spa: -2 } },
    'overheat':       { target: 'self', chance: 100, stats: { spa: -2 } },
    'leaf-storm':     { target: 'self', chance: 100, stats: { spa: -2 } },
    'psycho-boost':   { target: 'self', chance: 100, stats: { spa: -2 } },
    'fleur-cannon':   { target: 'self', chance: 100, stats: { spa: -2 } },
    'hammer-arm':     { target: 'self', chance: 100, stats: { spe: -1 } },
    'ice-hammer':     { target: 'self', chance: 100, stats: { spe: -1 } },
    'v-create':       { target: 'self', chance: 100, stats: { def: -1, spd: -1, spe: -1 } },
    'dragon-ascent':  { target: 'self', chance: 100, stats: { def: -1, spd: -1 } },
    'scale-shot':     { target: 'self', chance: 100, stats: { def: -1, spe: 1 } },
    'clanging-scales':{ target: 'self', chance: 100, stats: { def: -1 } },
    'hyperspace-fury':{ target: 'self', chance: 100, stats: { def: -1 } },

    // Self Stat Boosts on Attack
    'flame-charge':   { target: 'self', chance: 100, stats: { spe: 1 } },
    'power-up-punch': { target: 'self', chance: 100, stats: { atk: 1 } },
    'rapid-spin':     { target: 'self', chance: 100, stats: { spe: 1 } },
    'trailblaze':     { target: 'self', chance: 100, stats: { spe: 1 } },
    'aqua-step':      { target: 'self', chance: 100, stats: { spe: 1 } },
    'torch-song':     { target: 'self', chance: 100, stats: { spa: 1 } },
    'charge-beam':    { target: 'self', chance: 70,  stats: { spa: 1 } },
    'fiery-dance':    { target: 'self', chance: 50,  stats: { spa: 1 } },
    'meteor-mash':    { target: 'self', chance: 20,  stats: { atk: 1 } },
    'metal-claw':     { target: 'self', chance: 10,  stats: { atk: 1 } },
    'steel-wing':     { target: 'self', chance: 10,  stats: { def: 1 } },
    'ancient-power':  { target: 'self', chance: 10,  stats: { atk: 1, def: 1, spa: 1, spd: 1, spe: 1 } },
    'silver-wind':    { target: 'self', chance: 10,  stats: { atk: 1, def: 1, spa: 1, spd: 1, spe: 1 } },
    'ominous-wind':   { target: 'self', chance: 10,  stats: { atk: 1, def: 1, spa: 1, spd: 1, spe: 1 } },
    'fell-stinger':   { target: 'self', chance: 100, onKo: true, stats: { atk: 3 } },

    // Target SpD Drops
    'acid-spray':     { target: 'foe', chance: 100, stats: { spd: -2 } },
    'apple-acid':     { target: 'foe', chance: 100, stats: { spd: -1 } },
    'lumina-crash':   { target: 'foe', chance: 100, stats: { spd: -2 } },
    'luster-purge':   { target: 'foe', chance: 50,  stats: { spd: -1 } },
    'seed-flare':     { target: 'foe', chance: 40,  stats: { spd: -2 } },
    'shadow-ball':    { target: 'foe', chance: 20,  stats: { spd: -1 } },
    'crunch':         { target: 'foe', chance: 20,  stats: { def: -1 } },
    'liquidation':    { target: 'foe', chance: 20,  stats: { def: -1 } },
    'iron-tail':      { target: 'foe', chance: 30,  stats: { def: -1 } },
    'rock-smash':     { target: 'foe', chance: 50,  stats: { def: -1 } },
    'razor-shell':    { target: 'foe', chance: 50,  stats: { def: -1 } },
    'crush-claw':     { target: 'foe', chance: 50,  stats: { def: -1 } },
    'fire-lash':      { target: 'foe', chance: 100, stats: { def: -1 } },
    'grav-apple':     { target: 'foe', chance: 100, stats: { def: -1 } },
    'psychic':        { target: 'foe', chance: 10,  stats: { spd: -1 } },
    'earth-power':    { target: 'foe', chance: 10,  stats: { spd: -1 } },
    'energy-ball':    { target: 'foe', chance: 10,  stats: { spd: -1 } },
    'bug-buzz':       { target: 'foe', chance: 10,  stats: { spd: -1 } },
    'flash-cannon':   { target: 'foe', chance: 10,  stats: { spd: -1 } },
    'focus-blast':    { target: 'foe', chance: 10,  stats: { spd: -1 } },
    'acid':           { target: 'foe', chance: 10,  stats: { spd: -1 } },

    // Target Atk / SpA Drops
    'mystical-fire':  { target: 'foe', chance: 100, stats: { spa: -1 } },
    'snarl':          { target: 'foe', chance: 100, stats: { spa: -1 } },
    'struggle-bug':   { target: 'foe', chance: 100, stats: { spa: -1 } },
    'spirit-break':   { target: 'foe', chance: 100, stats: { spa: -1 } },
    'skitter-smack':  { target: 'foe', chance: 100, stats: { spa: -1 } },
    'mist-ball':      { target: 'foe', chance: 50,  stats: { spa: -1 } },
    'moonblast':      { target: 'foe', chance: 30,  stats: { spa: -1 } },
    'lunge':          { target: 'foe', chance: 100, stats: { atk: -1 } },
    'breaking-swipe': { target: 'foe', chance: 100, stats: { atk: -1 } },
    'chilling-water': { target: 'foe', chance: 100, stats: { atk: -1 } },
    'trop-kick':      { target: 'foe', chance: 100, stats: { atk: -1 } },
    'play-rough':     { target: 'foe', chance: 10,  stats: { atk: -1 } },
    'aurora-beam':    { target: 'foe', chance: 10,  stats: { atk: -1 } },

    // Target Speed Drops
    'icy-wind':       { target: 'foe', chance: 100, stats: { spe: -1 } },
    'rock-tomb':      { target: 'foe', chance: 100, stats: { spe: -1 } },
    'bulldoze':       { target: 'foe', chance: 100, stats: { spe: -1 } },
    'low-sweep':      { target: 'foe', chance: 100, stats: { spe: -1 } },
    'electroweb':     { target: 'foe', chance: 100, stats: { spe: -1 } },
    'mud-shot':       { target: 'foe', chance: 100, stats: { spe: -1 } },
    'drum-beating':   { target: 'foe', chance: 100, stats: { spe: -1 } },
    'glaciate':       { target: 'foe', chance: 100, stats: { spe: -1 } },
    'bubble-beam':    { target: 'foe', chance: 10,  stats: { spe: -1 } },
    'bubble':         { target: 'foe', chance: 10,  stats: { spe: -1 } },
    'constrict':      { target: 'foe', chance: 10,  stats: { spe: -1 } },
  };

  // ---- Special Defensive/Offensive Stat Override Moves ----
  const HIT_PHYS_DEF = new Set(['psystrike', 'psyshock', 'secret-sword']);
  const IGNORE_DEF_BOOST = new Set(['sacred-sword', 'darkest-lariat', 'chip-away']);

  // ---- Official Accuracy (replaces artificial ACC_CURVE!) ----
  function moveAcc(moveKey) {
    if (NEVER_MISS.has(moveKey)) return 100;
    const mv = ctx.MOVES?.[moveKey];
    if (!mv) return 100;
    return mv.acc == null ? 100 : mv.acc;
  }

  function isNeverMiss(moveKey) {
    return NEVER_MISS.has(moveKey) || (ctx.MOVES?.[moveKey]?.acc == null);
  }

  // ---- Official Crit Chance ----
  function critChance(moveKey, baseChance) {
    if (ALWAYS_CRIT.has(moveKey)) return 1;
    if (HIGH_CRIT.has(moveKey)) {
      // +1 crit stage: 1/24 (4.17%) -> 1/8 (12.5%), 1/8 -> 1/2 (50%), 1/2 -> 100%
      if (baseChance >= 0.45) return 1;
      if (baseChance >= 0.11) return 0.5;
      return 0.125;
    }
    return baseChance;
  }

  // ---- Official Priority ----
  function priorityOf(battle, mon, moveKey) {
    if (!moveKey) return 0;
    let p = PRIORITY[moveKey] ?? 0;
    const mv = ctx.MOVES?.[moveKey];
    const ab = abilityId(mon, battle);
    if (ab === 'prankster' && mv?.cat === 'status') p += 1;
    if (ab === 'gale-wings' && mv?.type === 'flying' && ctx.Game) {
      if (ctx.Game.curHp(mon) >= ctx.Game.maxHp(mon)) p += 1;
    }
    if (ab === 'triage' && (DRAIN[moveKey] || ['recover', 'roost', 'synthesis', 'moonlight', 'morning-sun', 'soft-boiled', 'slack-off', 'milk-drink', 'shore-up', 'heal-order', 'rest'].includes(moveKey))) {
      p += 3;
    }
    return p;
  }

  // Peek highest-priority usable attack/tactical move for queue sorting
  function peekPlannedPriority(battle, mon, target, isAlly) {
    if (!battle || !mon || !ctx.Game) return 0;
    try {
      const dec = ctx.BATTLE_AI?.decide?.(battle, mon, target, isAlly, false);
      if (dec?.key) return priorityOf(battle, mon, dec.key);
    } catch {}
    try {
      const learn = ctx.Game.learnOf ? ctx.Game.learnOf(mon) : [];
      let bestKey = null, bestScore = -1;
      for (const [lv, k] of learn) {
        if (lv > mon.level) continue;
        const pw = ctx.Game.movePower ? ctx.Game.movePower(k, mon) : (ctx.MOVES?.[k]?.power || 0);
        if (pw > bestScore) { bestScore = pw; bestKey = k; }
      }
      if (bestKey) return priorityOf(battle, mon, bestKey);
    } catch {}
    return 0;
  }

  // ---- Fixed Damage Moves (exact canon damage, bypasses standard Atk/Def) ----
  function fixedDamage(battle, att, tgt, moveKey) {
    if (!att || !tgt || !ctx.Game) return null;
    if (moveKey === 'seismic-toss' || moveKey === 'night-shade') {
      return Math.max(1, ctx.Game.lvl(att));
    }
    if (moveKey === 'dragon-rage') return 40;
    if (moveKey === 'sonic-boom') return 20;
    if (moveKey === 'super-fang' || moveKey === 'natures-madness' || moveKey === 'ruination') {
      return Math.max(1, Math.floor(ctx.Game.curHp(tgt) / 2));
    }
    if (moveKey === 'psywave') {
      return Math.max(1, Math.floor(ctx.Game.lvl(att) * (0.5 + rand())));
    }
    return null;
  }

  // ---- Dynamic Canon Power (Weight / Speed / HP / Status / Held Item / Stages) ----
  function dynamicPower(battle, att, tgt, move) {
    if (!move || !att || !tgt || !ctx.Game) return move?.power || 0;
    const k = move.key;
    let pw = move.power || 0;

    if (k === 'low-kick' || k === 'grass-knot') {
      const w = ctx.Game.DEX?.[tgt.id]?.weight || 30;
      return w < 10 ? 20 : w < 25 ? 40 : w < 50 ? 60 : w < 100 ? 80 : w < 200 ? 100 : 120;
    }
    if (k === 'heavy-slam' || k === 'heat-crash') {
      const wa = ctx.Game.DEX?.[att.id]?.weight || 50;
      const wt = Math.max(0.1, ctx.Game.DEX?.[tgt.id]?.weight || 50);
      const ratio = wa / wt;
      return ratio >= 5 ? 120 : ratio >= 4 ? 100 : ratio >= 3 ? 80 : ratio >= 2 ? 60 : 40;
    }
    if (k === 'gyro-ball') {
      const sa = Math.max(1, ctx.Game.statsOf(att).spe);
      const st = Math.max(1, ctx.Game.statsOf(tgt).spe);
      return Math.min(150, Math.max(1, Math.floor(25 * st / sa) + 1));
    }
    if (k === 'electro-ball') {
      const sa = Math.max(1, ctx.Game.statsOf(att).spe);
      const st = Math.max(1, ctx.Game.statsOf(tgt).spe);
      const r = sa / st;
      return r >= 4 ? 150 : r >= 3 ? 120 : r >= 2 ? 80 : r >= 1 ? 60 : 40;
    }
    if (k === 'flail' || k === 'reversal') {
      const ratio = ctx.Game.curHp(att) / Math.max(1, ctx.Game.maxHp(att));
      return ratio <= 0.042 ? 200 : ratio <= 0.104 ? 150 : ratio <= 0.208 ? 100 : ratio <= 0.354 ? 80 : ratio <= 0.687 ? 40 : 20;
    }
    if (k === 'eruption' || k === 'water-spout' || k === 'dragon-energy') {
      return Math.max(1, Math.floor(150 * ctx.Game.curHp(att) / Math.max(1, ctx.Game.maxHp(att))));
    }
    if (k === 'crush-grip' || k === 'wring-out') {
      return Math.max(1, Math.floor(120 * ctx.Game.curHp(tgt) / Math.max(1, ctx.Game.maxHp(tgt))));
    }
    if (k === 'magnitude') {
      const r = rand();
      return r < 0.05 ? 10 : r < 0.15 ? 30 : r < 0.35 ? 50 : r < 0.65 ? 70 : r < 0.85 ? 90 : r < 0.95 ? 110 : 150;
    }
    if (k === 'facade' && ['burn', 'paralysis', 'poison'].includes(att.status)) {
      pw = 140;
    } else if (k === 'venoshock' && tgt.status === 'poison') {
      pw = 130;
    } else if (k === 'hex' && tgt.status) {
      pw = 130;
    } else if (k === 'brine' && ctx.Game.curHp(tgt) * 2 <= ctx.Game.maxHp(tgt)) {
      pw = 130;
    } else if (k === 'acrobatics' && !att.held) {
      pw = 110;
    } else if (k === 'knock-off' && tgt.held) {
      pw = Math.round(pw * 1.5);
    } else if (k === 'stored-power' || k === 'power-trip') {
      const stg = ctx.BATTLE_AI?.getStages?.(battle, att);
      let totalPos = 0;
      if (stg) {
        for (const s of ['atk', 'def', 'spa', 'spd', 'spe']) {
          if ((stg[s] || 0) > 0) totalPos += stg[s];
        }
      }
      pw = 20 + 20 * totalPos;
    }
    return pw;
  }

  // ---- Special Atk/Def Stat Substitution (Psyshock, Psystrike, Secret Sword, Body Press, Foul Play, Sacred Sword) ----
  function statPair(moveKey, cat) {
    if (HIT_PHYS_DEF.has(moveKey)) {
      return { attStat: 'spa', attFrom: 'att', defStat: 'def', ignoreDefBoost: false };
    }
    if (moveKey === 'body-press') {
      return { attStat: 'def', attFrom: 'att', defStat: 'def', ignoreDefBoost: false };
    }
    if (moveKey === 'foul-play') {
      return { attStat: 'atk', attFrom: 'tgt', defStat: 'def', ignoreDefBoost: false };
    }
    const isPhys = cat === 'phys';
    return {
      attStat: isPhys ? 'atk' : 'spa',
      attFrom: 'att',
      defStat: isPhys ? 'def' : 'spd',
      ignoreDefBoost: IGNORE_DEF_BOOST.has(moveKey),
    };
  }

  // ---- Damp Check for Self-KO Moves ----
  function isDampBlocked(battle, moveKey) {
    if (!SELF_KO_MOVES.has(moveKey) || !battle) return false;
    const all = [
      ...(battle.allies || []).map(uid => ctx.Game?.getMon?.(uid)),
      ...(battle.enemies || []),
    ].filter(m => m && ctx.Game?.curHp?.(m) > 0);
    return all.some(m => abilityId(m, battle) === 'damp');
  }

  // ---- Round & Pre-Turn Hooks (Recharge + Flinch) ----
  function onNewRound(battle) {
    const st = getBState(battle);
    if (!st) return;
    st.actedThisRound.clear();
    st.flinched.clear();
  }

  function checkPreTurn(battle, mon, isAlly) {
    const st = getBState(battle);
    if (!st || !mon) return null;
    const side = isAlly ? 'ally' : 'enemy';
    const name = ctx.Game?.DEX?.[mon.id]?.name || `#${mon.id}`;

    if (st.recharging.has(mon.uid)) {
      st.recharging.delete(mon.uid);
      st.actedThisRound.add(mon.uid);
      return {
        skip: true,
        ev: [{
          type: 'status', uid: mon.uid, side, status: 'recharge', what: 'stuck',
          tacticalText: `${name} 因释放大招硬直，本回合无法行动！`,
        }],
      };
    }

    if (st.flinched.has(mon.uid)) {
      st.flinched.delete(mon.uid);
      st.actedThisRound.add(mon.uid);
      return {
        skip: true,
        ev: [{
          type: 'status', uid: mon.uid, side, status: 'flinch', what: 'stuck',
          tacticalText: `${name} 畏缩了，无法行动！`,
        }],
      };
    }

    st.actedThisRound.add(mon.uid);
    return null;
  }

  const STAT_CN = { atk: '物攻', def: '物防', spa: '特攻', spd: '特防', spe: '速度' };

  function pushFloat(ev, text) {
    if (!ev || !text) return;
    ev.stageFloat = ev.stageFloat ? `${ev.stageFloat} · ${text}` : text;
  }

  // ---- Post-Hit Canon Move Effects: Recoil, Recharge, Flinch, Clear Smog, Stat Changes ----
  function afterAttack(battle, att, tgt, move, dealtDmg, takeDmgFn, evObj) {
    if (!battle || !att || !move) return;
    const key = move.key;
    const st = getBState(battle);
    const attAlive = () => ctx.Game.curHp(att) > 0;
    const tgtAlive = () => tgt && ctx.Game.curHp(tgt) > 0;

    // 1. Recharge turn (applies on hit or miss? Official: only on hit — dealtDmg > 0)
    if (dealtDmg > 0 && RECHARGE_MOVES.has(key) && attAlive()) {
      st.recharging.add(att.uid);
      pushFloat(evObj, '下回合硬直');
    }

    if (dealtDmg <= 0) return;

    // 2. Recoil Damage (respects Rock Head & Magic Guard!)
    const rec = RECOIL[key];
    if (rec && attAlive()) {
      const ab = abilityId(att, battle);
      const immune = ab === 'rock-head' || ab === 'magic-guard' || ctx.ABILITIES?.isImmuneToIndirect?.(att, 'recoil', battle);
      if (!immune || key === 'struggle') {
        const recDmg = rec < 0
          ? Math.max(1, Math.floor(ctx.Game.maxHp(att) * (-rec)))
          : Math.max(1, Math.round(dealtDmg * rec));
        takeDmgFn(att, recDmg);
        if (evObj) {
          evObj.recoil = (evObj.recoil || 0) + recDmg;
          evObj.attHp = ctx.Game.curHp(att);
        }
      }
    }

    // 3. Flinch (only if target is still alive AND hasn't acted yet this round!)
    const flChance = FLINCH[key];
    if (flChance > 0 && tgtAlive() && !st.actedThisRound.has(tgt.uid)) {
      const tgtAb = abilityId(tgt, battle);
      const immuneFlinch = tgtAb === 'inner-focus' || tgtAb === 'shield-dust' || tgtAb === 'own-tempo';
      if (!immuneFlinch) {
        const sgMult = ctx.ABILITIES?.secondaryChanceMult ? ctx.ABILITIES.secondaryChanceMult(att, tgt) : 1;
        if (rand() * 100 < flChance * sgMult) {
          st.flinched.add(tgt.uid);
          if (evObj) evObj.flinched = true;
          pushFloat(evObj, '畏缩!');
        }
      }
    }

    // 4. Clear Smog: resets target's stat stages to 0
    if (key === 'clear-smog' && tgtAlive() && ctx.BATTLE_AI?.resetStages) {
      if (ctx.BATTLE_AI.resetStages(battle, tgt)) pushFloat(evObj, '能力变化清零');
    }

    // 5. Secondary & Side-Effect Stat Changes (wired directly into BATTLE_AI.addStages!)
    const eff = STAT_EFFECTS[key];
    if (eff && ctx.BATTLE_AI?.addStages) {
      if (eff.onKo && tgtAlive()) return; // e.g. Fell Stinger triggers only on KO
      const isSelf = eff.target === 'self';
      if (isSelf && !attAlive()) return;
      if (!isSelf && !tgtAlive()) return;

      const tgtAb = tgt ? abilityId(tgt, battle) : null;
      // Shield Dust blocks secondary effects targeting the foe
      if (!isSelf && tgtAb === 'shield-dust') return;

      const sgMult = (!isSelf && eff.chance < 100 && ctx.ABILITIES?.secondaryChanceMult)
        ? ctx.ABILITIES.secondaryChanceMult(att, tgt)
        : (isSelf && eff.chance < 100 && abilityId(att, battle) === 'serene-grace' ? 2 : 1);

      if (rand() * 100 < eff.chance * sgMult) {
        const subject = isSelf ? att : tgt;
        const applied = ctx.BATTLE_AI.addStages(battle, subject, eff.stats, !isSelf);
        if (applied.length) {
          const notes = applied.map(([stat, actual]) => `${isSelf ? '' : '敌'}${STAT_CN[stat] || stat}${actual > 0 ? `+${actual}` : actual}`);
          pushFloat(evObj, notes.join(' '));
          // Trigger White Herb if a stat was lowered on subject
          if (applied.some(([, d]) => d < 0) && subject.held === 'white-herb' && ctx.HELD_ITEMS?.consumeHeld && ctx.BATTLE_AI?.clearNegativeStages) {
            if (ctx.BATTLE_AI.clearNegativeStages(battle, subject)) {
              ctx.HELD_ITEMS.consumeHeld(subject);
              pushFloat(evObj, '白色香草复原');
            }
          }
        }
      }
    }
  }

  function bind(appScope) {
    if (appScope) ctx = appScope;
    // Populate CONFIG.DRAIN with all official canon drain moves
    if (ctx.CONFIG) {
      ctx.CONFIG.DRAIN = { ...(ctx.CONFIG.DRAIN || {}), ...DRAIN };
      // Restore official canon signature powers & remove artificial nerfs on recharge beams
      if (ctx.CONFIG.SIGNATURE_POWER) {
        Object.assign(ctx.CONFIG.SIGNATURE_POWER, {
          psystrike: 100,
          aeroblast: 100,
          'sacred-fire': 100,
          'origin-pulse': 110,
          'roar-of-time': 150,
          'spacial-rend': 100,
          'magma-storm': 100,
          'mist-ball': 95,
          'luster-purge': 95,
          'secret-sword': 85,
          'sacred-sword': 90,
        });
      }
      if (ctx.CONFIG.MOVE_POWER_OVERRIDES) {
        for (const rk of RECHARGE_MOVES) delete ctx.CONFIG.MOVE_POWER_OVERRIDES[rk];
        delete ctx.CONFIG.MOVE_POWER_OVERRIDES['blue-flare']; // Official canon 130
      }
    }
  }

  global.MOVE_EFFECTS = {
    NEVER_MISS,
    ALWAYS_CRIT,
    HIGH_CRIT,
    PRIORITY,
    DRAIN,
    RECOIL,
    RECHARGE_MOVES,
    SELF_KO_MOVES,
    FLINCH,
    STAT_EFFECTS,
    bind,
    moveAcc,
    isNeverMiss,
    critChance,
    priorityOf,
    peekPlannedPriority,
    fixedDamage,
    dynamicPower,
    statPair,
    isDampBlocked,
    onNewRound,
    checkPreTurn,
    afterAttack,
  };
})(window);
