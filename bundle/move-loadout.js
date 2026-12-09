(function (global) {
  'use strict';

  const MAX_MOVES = 4;
  let ctx = global;

  const TEXT = {
    'zh-Hans': {
      equippedLabel: (n, max) => `已配置 <b>${n} / ${max}</b>`,
      tip: '点击已学会的技能进行装备或卸下（最多配置 4 个出战技能，至少保留 1 个攻击技能）。',
      footOwn: '战斗中宝可梦只会从已配置的最多 4 个技能中自动选择出招。',
      autoBtn: '自动配招',
      autoDone: '已自动配置推荐的 4 个技能。',
      errMax: '最多只能配置 4 个技能，请先取消一个已装备的技能。',
      errNeedAtk: '至少需要保留 1 个攻击技能！',
      slotTag: i => `招式 ${i}`,
    },
    'zh-Hant': {
      equippedLabel: (n, max) => `已配置 <b>${n} / ${max}</b>`,
      tip: '點擊已學會的招式進行裝備或卸下（最多配置 4 個出戰招式，至少保留 1 個攻擊招式）。',
      footOwn: '戰鬥中寶可夢只會從已配置的最多 4 個招式中自動選擇出招。',
      autoBtn: '自動配招',
      autoDone: '已自動配置推薦的 4 個招式。',
      errMax: '最多只能配置 4 個招式，請先取消一個已裝備的招式。',
      errNeedAtk: '至少需要保留 1 個攻擊招式！',
      slotTag: i => `招式 ${i}`,
    },
    en: {
      equippedLabel: (n, max) => `Equipped <b>${n} / ${max}</b>`,
      tip: 'Click learned moves to equip or unequip them (up to 4 active moves, keep at least 1 attack move).',
      footOwn: 'In battle, your Pokémon only chooses from its equipped moves (up to 4).',
      autoBtn: 'Auto 4',
      autoDone: 'Auto-equipped recommended 4 moves.',
      errMax: 'You can equip at most 4 moves. Unequip one first.',
      errNeedAtk: 'Keep at least 1 damaging move equipped!',
      slotTag: i => `Slot ${i}`,
    },
    fr: {
      equippedLabel: (n, max) => `Équipées <b>${n} / ${max}</b>`,
      tip: 'Touche une capacité apprise pour l’équiper ou la retirer (4 max, au moins 1 attaque offensive).',
      footOwn: 'En combat, le Pokémon choisit uniquement parmi ses 4 capacités équipées.',
      autoBtn: 'Auto 4',
      autoDone: '4 capacités recommandées équipées.',
      errMax: 'Maximum 4 capacités équipées : retire-en une d’abord.',
      errNeedAtk: 'Garde au moins 1 capacité offensive équipée !',
      slotTag: i => `#${i}`,
    },
  };

  function getLang() {
    const l = ctx.I18n?.lang || ctx.LANG_PICK?.lang || global.LANG_PICK?.lang || 'zh-Hans';
    return TEXT[l] ? l : (l.startsWith('zh') ? 'zh-Hans' : 'en');
  }

  function t(key) {
    const d = TEXT[getLang()] || TEXT.en;
    return d[key] ?? TEXT.en[key] ?? key;
  }

  function bind(appScope) {
    if (appScope) ctx = appScope;
  }

  function sourceMon(mon) {
    if (!mon) return mon;
    if (!mon.moves && /^[tc]:/.test(mon.uid || '') && mon.src) {
      const real = ctx.Game?.S?.mons?.find(m => m.uid === mon.src);
      if (real) return real;
    }
    return mon;
  }

  function isUsableMove(moveKey, mon) {
    const Game = ctx.Game;
    const CONFIG = ctx.CONFIG;
    const MOVES = ctx.MOVES;
    if (!MOVES || !MOVES[moveKey]) return false;
    if (CONFIG?.MOVE_BLACKLIST?.includes(moveKey)) return false;
    const pw = Game?.movePower ? Game.movePower(moveKey, mon) : (MOVES[moveKey].power || 0);
    if (pw > 0) return true;
    return !!ctx.STATUS?.MOVES?.[moveKey] || !!ctx.BATTLE_AI?.isTactical?.(moveKey);
  }

  function isDamaging(moveKey, mon) {
    const Game = ctx.Game;
    const MOVES = ctx.MOVES;
    if (!MOVES || !MOVES[moveKey]) return false;
    const pw = Game?.movePower ? Game.movePower(moveKey, mon) : (MOVES[moveKey].power || 0);
    return pw > 0;
  }

  function usableLearned(mon, learnAll) {
    const lv = mon?.level ?? 100;
    const seen = new Set();
    const out = [];
    for (const entry of learnAll || []) {
      const reqLv = entry[0];
      const mk = entry[1];
      if (reqLv > lv || seen.has(mk)) continue;
      if (!isUsableMove(mk, mon)) continue;
      seen.add(mk);
      out.push({ lv: reqLv, key: mk, dmg: isDamaging(mk, mon) });
    }
    return out;
  }

  function moveScore(mon, moveKey) {
    const Game = ctx.Game;
    const MOVES = ctx.MOVES;
    const mv = MOVES?.[moveKey];
    if (!mv) return 0;
    const pw = Game?.movePower ? Game.movePower(moveKey, mon) : (mv.power || 0);
    if (pw <= 0) {
      const st = ctx.STATUS?.MOVES?.[moveKey];
      if (st) return st[1] || 50;
      if (ctx.BATTLE_AI?.isTactical?.(moveKey)) return 80;
      return 0;
    }
    const dex = Game?.DEX?.[mon.id];
    const stab = dex?.types?.includes(mv.type) ? 1.5 : 1;
    const acc = (Game?.moveAcc ? Game.moveAcc(moveKey, mon) : (mv.acc || 100)) / 100;
    const stat = mv.cat === 'phys' ? (dex?.stats?.atk || 50) : (dex?.stats?.spa || 50);
    const selfKoScale = ctx.BATTLE_AI?.isSelfKo?.(moveKey) ? 0.32 : 1;
    return pw * stab * acc * stat * selfKoScale;
  }

  function autoPick(mon, learnAll) {
    const learned = usableLearned(mon, learnAll);
    if (learned.length <= MAX_MOVES) return learned.map(x => x.key);

    const attacks = learned.filter(x => x.dmg).sort((a, b) => moveScore(mon, b.key) - moveScore(mon, a.key) || b.lv - a.lv);
    const statuses = learned.filter(x => !x.dmg).sort((a, b) => moveScore(mon, b.key) - moveScore(mon, a.key) || b.lv - a.lv);

    const picked = [];
    const usedTypes = new Set();
    // Prefer strong attacks with diverse types first
    for (const a of attacks) {
      if (picked.length >= MAX_MOVES) break;
      const tp = ctx.MOVES?.[a.key]?.type;
      if (!usedTypes.has(tp)) {
        picked.push(a.key);
        if (tp) usedTypes.add(tp);
      }
    }
    // If we have 3 attacks and a good status move, or fill remaining with strongest attacks
    if (picked.length < MAX_MOVES && statuses.length > 0 && picked.length === MAX_MOVES - 1) {
      picked.push(statuses[0].key);
    }
    for (const a of attacks) {
      if (picked.length >= MAX_MOVES) break;
      if (!picked.includes(a.key)) picked.push(a.key);
    }
    for (const s of statuses) {
      if (picked.length >= MAX_MOVES) break;
      if (!picked.includes(s.key)) picked.push(s.key);
    }
    return picked.slice(0, MAX_MOVES);
  }

  function equipped(mon, learnAll) {
    const list = learnAll || ctx.Game?.DEX?.[mon?.id]?.learnAll || [];
    const learned = usableLearned(mon, list);
    const learnedSet = new Set(learned.map(x => x.key));
    const hasAnyDmg = learned.some(x => x.dmg);

    const src = sourceMon(mon);
    if (Array.isArray(src?.moves) && src.moves.length > 0) {
      const valid = [];
      for (const mk of src.moves) {
        if (learnedSet.has(mk) && !valid.includes(mk)) valid.push(mk);
        if (valid.length >= MAX_MOVES) break;
      }
      if (valid.length > 0 && (!hasAnyDmg || valid.some(mk => isDamaging(mk, mon)))) {
        return valid;
      }
    }
    return autoPick(mon, list);
  }

  function filterLearn(mon, learnAll) {
    if (!mon || mon.foe || mon.level == null) return [...(learnAll || [])];
    const eq = new Set(equipped(mon, learnAll));
    if (!eq.size) return [...(learnAll || [])];
    const filtered = (learnAll || []).filter(([, mk]) => eq.has(mk));
    return filtered.length ? filtered : [...(learnAll || [])];
  }

  function toggleMove(mon, moveKey, learnAll) {
    const list = learnAll || ctx.Game?.DEX?.[mon?.id]?.learnAll || [];
    const learned = usableLearned(mon, list);
    const learnedSet = new Set(learned.map(x => x.key));
    if (!learnedSet.has(moveKey)) return { ok: false, reason: 'not_learned' };

    const cur = [...equipped(mon, list)];
    const hasAnyDmg = learned.some(x => x.dmg);
    const idx = cur.indexOf(moveKey);

    let next;
    if (idx >= 0) {
      next = cur.filter(k => k !== moveKey);
      if (next.length === 0 || (hasAnyDmg && !next.some(k => isDamaging(k, mon)))) {
        return { ok: false, reason: 'need_attack' };
      }
    } else {
      if (cur.length >= MAX_MOVES) {
        return { ok: false, reason: 'max_4' };
      }
      next = [...cur, moveKey];
    }

    mon.moves = next;
    if (mon.ban) delete mon.ban;
    ctx.Game?.save?.();
    ctx.Cloud?.touch?.();
    return { ok: true, equipped: next };
  }

  function resetAuto(mon, learnAll) {
    if (!mon) return { ok: false };
    delete mon.moves;
    if (mon.ban) delete mon.ban;
    ctx.Game?.save?.();
    ctx.Cloud?.touch?.();
    return { ok: true, equipped: equipped(mon, learnAll) };
  }

  function cacheTag(mon) {
    const src = sourceMon(mon);
    if (Array.isArray(src?.moves) && src.moves.length) return '-' + src.moves.join(',');
    return '';
  }

  global.MOVE_LOADOUT = {
    MAX_MOVES,
    t,
    bind,
    sourceMon,
    usableLearned,
    autoPick,
    equipped,
    filterLearn,
    toggleMove,
    resetAuto,
    cacheTag,
  };
})(window);
