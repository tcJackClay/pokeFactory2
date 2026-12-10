(function (global) {
  'use strict';

  let ctx = global;

  const REGIONS = [
    { key: 'kanto',  name: '关都', levels: [68, 69, 69, 70, 71, 72], power: 1.28, vitamins: 4, money: 6000 },
    { key: 'johto',  name: '城都', levels: [74, 75, 76, 77, 78, 80], power: 1.32, vitamins: 5, money: 7500 },
    { key: 'hoenn',  name: '丰缘', levels: [78, 79, 80, 81, 82, 84], power: 1.35, vitamins: 5, money: 8500 },
    { key: 'sinnoh', name: '神奥', levels: [84, 85, 86, 87, 88, 90], power: 1.38, vitamins: 6, money: 10000 },
    { key: 'unova',  name: '合众', levels: [88, 89, 90, 91, 92, 94], power: 1.40, vitamins: 6, money: 11000 },
    { key: 'kalos',  name: '卡洛斯', levels: [92, 93, 94, 95, 96, 98], power: 1.42, vitamins: 6, money: 12000 },
  ];
  const REGION_BY_KEY = Object.fromEntries(REGIONS.map(r => [r.key, r]));
  const DAILY_PER_REGION = 2; // 2 rotating full-6 Gym Leaders per conquered region per day

  // Curated full 6-Pokemon rematch teams for ALL 48 Gym Leaders (Gen 1–6)
  const REMATCH_TEAMS = {
    // Kanto (8)
    brock:       [76, 139, 141, 142, 208, 464],
    misty:       [55, 195, 131, 130, 186, 121],
    ltsurge:     [101, 82, 135, 125, 466, 26],
    erika:       [47, 103, 71, 182, 465, 45],
    koga:        [169, 89, 49, 168, 73, 110],
    sabrina:     [122, 196, 80, 124, 97, 65],
    blaine:      [38, 78, 136, 219, 467, 59],
    giovanni:    [51, 53, 31, 34, 115, 464],
    // Johto (8)
    falkner:     [164, 277, 430, 398, 227, 18],
    bugsy:       [214, 269, 416, 469, 127, 212],
    whitney:     [36, 162, 203, 210, 424, 241],
    morty:       [426, 477, 302, 429, 94, 94],
    chuck:       [57, 68, 237, 106, 107, 62],
    jasmine:     [227, 205, 306, 462, 376, 208],
    pryce:       [87, 461, 124, 91, 365, 473],
    clair:       [130, 330, 334, 149, 445, 230],
    // Hoenn (8)
    roxanne:     [76, 346, 348, 306, 248, 476],
    brawly:      [68, 308, 286, 214, 257, 297],
    wattson:     [101, 462, 311, 312, 181, 310],
    flannery:    [219, 323, 229, 257, 38, 324],
    norman:      [327, 335, 277, 264, 295, 289],
    winona:      [357, 279, 227, 277, 373, 334],
    tateliza:    [344, 178, 337, 338, 282, 376],
    juan:        [340, 365, 342, 350, 272, 230],
    // Sinnoh (8)
    roark:       [76, 208, 411, 142, 248, 409],
    gardenia:    [421, 389, 465, 470, 455, 407],
    fantina:     [426, 477, 442, 94, 478, 429],
    maylene:     [308, 68, 454, 475, 392, 448],
    crasherwake: [130, 195, 423, 272, 395, 419],
    byron:       [462, 208, 437, 306, 212, 411],
    candice:     [461, 473, 471, 460, 131, 478],
    volkner:     [135, 26, 405, 479, 462, 466],
    // Unova (8)
    cilan:       [508, 512, 514, 516, 549, 598],
    lenora:      [508, 505, 573, 626, 628, 531],
    burgh:       [545, 558, 589, 617, 632, 542],
    elesa:       [587, 596, 604, 618, 181, 523],
    clay:        [553, 537, 618, 623, 330, 530],
    skyla:       [528, 521, 561, 567, 628, 581],
    brycen:      [615, 584, 461, 473, 131, 614],
    drayden:     [621, 635, 330, 373, 445, 612],
    // Kalos (8)
    viola:       [284, 596, 637, 212, 214, 666],
    grant:       [699, 689, 248, 409, 142, 697],
    korrina:     [620, 68, 675, 448, 257, 701],
    ramos:       [189, 71, 652, 709, 598, 673],
    clemont:     [587, 462, 702, 466, 604, 695],
    valerie:     [303, 122, 671, 685, 683, 700],
    olympia:     [561, 199, 122, 687, 282, 678],
    wulfric:     [615, 460, 473, 131, 461, 713],
  };

  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function todayKey(now = Date.now()) {
    const d = new Date(now);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function hashStr(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
    return h >>> 0;
  }

  function ensureStore() {
    const S = ctx.Game?.S;
    if (!S) return {};
    if (!S.dailyGyms || typeof S.dailyGyms !== 'object') S.dailyGyms = {};
    // Prune days older than 7 entries
    const days = Object.keys(S.dailyGyms).sort();
    while (days.length > 7) delete S.dailyGyms[days.shift()];
    return S.dailyGyms;
  }

  function regionCleared(regKey) {
    const Game = ctx.Game;
    if (!Game) return false;
    return !!Game.regionCleared?.(regKey);
  }

  function clearedRegions() {
    return REGIONS.filter(r => regionCleared(r.key));
  }

  function isUnlocked() {
    return clearedRegions().length > 0;
  }

  function gymsForRegion(regKey) {
    const STORY = ctx.STORY;
    if (!STORY?.CHAPTERS) return [];
    const out = [];
    STORY.CHAPTERS.forEach((ch, chIdx) => {
      if (ch.league) return;
      const rKey = STORY.regionOf ? STORY.regionOf(chIdx)?.key : (ch.reg || 'kanto');
      if (rKey !== regKey) return;
      for (const st of ch.steps || []) {
        if (st.kind === 'gym' && st.badge && st.leader) {
          out.push({
            key: `${regKey}:${st.sprite || st.leader}`,
            reg: regKey,
            chIdx,
            name: st.name,
            leader: st.leader,
            sprite: st.sprite || 'youngster',
            type: st.type || 'normal',
            badge: st.badge,
            color: st.color || '#e63946',
            bg: st.bg || 'town',
            fallback: st.fallback || 'town',
            scene: st.scene || null,
            baseTeam: st.team || [],
          });
        }
      }
    });
    return out;
  }

  function buildFullSixTeam(gymMeta) {
    const regCfg = REGION_BY_KEY[gymMeta.reg] || REGIONS[0];
    const levels = regCfg.levels;
    let species = REMATCH_TEAMS[gymMeta.sprite] ? [...REMATCH_TEAMS[gymMeta.sprite]] : [];

    // Fallback: evolve base gym team & pad to 6 if sprite not in table
    if (species.length < 6) {
      const ev = ctx.EVOLUTIONS || {};
      const evolveMax = id => {
        let cur = id, guard = 0;
        while (ev[cur]?.[0]?.to && guard++ < 4) cur = ev[cur][0].to;
        return cur;
      };
      for (const [id] of gymMeta.baseTeam || []) {
        if (species.length < 6) species.push(evolveMax(id));
      }
      while (species.length < 6 && species.length > 0) {
        species.push(species[species.length - 1]);
      }
      while (species.length < 6) species.push(143);
    }

    // Filter to species actually present in DEX just in case
    const DEX = ctx.Game?.DEX;
    if (DEX) {
      species = species.map(id => (DEX[id] ? id : (gymMeta.baseTeam?.[0]?.[0] || 25)));
    }
    return species.slice(0, 6).map((id, i) => [id, levels[i] || levels[levels.length - 1]]);
  }

  function dailyChallengesForRegion(regKey, day = todayKey()) {
    const all = gymsForRegion(regKey);
    if (!all.length) return [];
    const seed = hashStr(`${day}|${regKey}|daily-gym`);
    // Pick DAILY_PER_REGION distinct Gym Leaders deterministically for today
    const picked = [];
    const pool = [...all];
    const take = Math.min(DAILY_PER_REGION, pool.length);
    let s = seed;
    while (picked.length < take) {
      s = Math.imul(s ^ 0x9e3779b9, 1664525) + 1013904223 >>> 0;
      const idx = s % pool.length;
      picked.push(pool.splice(idx, 1)[0]);
    }
    const regCfg = REGION_BY_KEY[regKey] || REGIONS[0];
    const store = ensureStore();
    const doneMap = store[day] || {};

    return picked.map(g => ({
      ...g,
      day,
      team: buildFullSixTeam(g),
      power: regCfg.power,
      vitaminsCount: regCfg.vitamins,
      money: regCfg.money,
      done: !!doneMap[g.key],
      doneInfo: doneMap[g.key] || null,
    }));
  }

  function allTodayChallenges(day = todayKey()) {
    const list = [];
    for (const reg of clearedRegions()) {
      list.push(...dailyChallengesForRegion(reg.key, day));
    }
    return list;
  }

  function isDoneToday(gymKey, day = todayKey()) {
    return !!ensureStore()?.[day]?.[gymKey];
  }

  function startChallenge(gymKey, day = todayKey()) {
    const list = allTodayChallenges(day);
    const target = list.find(c => c.key === gymKey);
    if (!target) {
      ctx.UI?.toast?.('该地区尚未通关或今日未轮换到此道馆主！', null, 'error');
      return false;
    }
    if (target.done) {
      ctx.UI?.toast?.('今日已完成该道馆主的满编挑战，明天再来！', null, 'error');
      return false;
    }
    if (!ctx.Adventure?.startDailyGym) {
      ctx.UI?.toast?.('战斗引擎尚未就绪，请稍后重试。', null, 'error');
      return false;
    }
    const ok = ctx.Adventure.startDailyGym(target);
    if (ok) {
      ctx.App?.show?.('adventure');
    }
    return ok;
  }

  function onVictory(run, rng = Math.random) {
    const Game = ctx.Game;
    if (!Game || !run) return { ok: false };
    const day = run.day || todayKey();
    const store = ensureStore();
    store[day] ||= {};
    if (store[day][run.key]) {
      return { ok: true, alreadyDone: true, vitamins: [], resetBerry: 0, honor: 0, gene: null, money: 0 };
    }

    const regCfg = REGION_BY_KEY[run.reg] || REGIONS[0];
    const vitCount = run.vitaminsCount || regCfg.vitamins || 4;
    const money = run.money || regCfg.money || 6000;
    const honor = 15;

    // 1. Random EV Vitamin Drinks + 35% EV Reset Berry
    let evDrop = { vitamins: [], resetBerry: 0 };
    if (ctx.IV_EV?.dropVitamins) {
      evDrop = ctx.IV_EV.dropVitamins(vitCount, 0.35, rng);
    }

    // 2. Rocket Honor Coins + Money
    ctx.ROCKET_MARKET?.grant?.(honor);
    Game.earn?.(money);

    // 3. Type Gene Samples matching this Gym Leader's specialty type!
    let gene = null;
    if (ctx.IV_EV?.isIvUnlocked?.() && run.type && ctx.IV_EV.GENE_TYPE_BY_KEY?.[run.type]) {
      const gKey = `gene-${run.type}`;
      Game.addItem(gKey, 3);
      gene = { key: gKey, type: run.type, name: `${ctx.IV_EV.GENE_TYPE_BY_KEY[run.type].name}系基因样本`, qty: 3 };
    }

    store[day][run.key] = {
      at: Date.now(),
      leader: run.leader,
      vitamins: evDrop.vitamins,
      resetBerry: evDrop.resetBerry,
    };
    Game.save?.();

    const parts = [];
    if (evDrop.vitamins.length) parts.push(evDrop.vitamins.map(v => `${v.name}×${v.qty}`).join('、'));
    if (evDrop.resetBerry) parts.push('清零树果×1');
    if (gene) parts.push(`${gene.name}×${gene.qty}`);
    parts.push(`荣誉币+${honor}`);

    const leaderLabel = ctx.I18n?.t ? ctx.I18n.t(run.leader) : run.leader;
    ctx.UI?.toast?.(`🏆 每日道馆首胜 [${leaderLabel} 6v6]：${parts.join(' · ')}！`, ctx.IV_EV?.itemIcon?.(evDrop.vitamins[0]?.id || 'hp-up'), 'reward');
    ctx.App?.refresh?.();

    return { ok: true, vitamins: evDrop.vitamins, resetBerry: evDrop.resetBerry, honor, gene, money };
  }

  // ── Screen Renderer (#dailygym-root) ─────────────────────────────────────
  function tr(str) {
    return ctx.I18n?.t ? ctx.I18n.t(str) : str;
  }

  function render() {
    const root = document.getElementById('dailygym-root');
    if (!root) return;
    const Game = ctx.Game;
    const day = todayKey();
    const cleared = clearedRegions();
    const allToday = allTodayChallenges(day);
    const doneCount = allToday.filter(c => c.done).length;

    const vitStrip = (ctx.IV_EV?.VITAMINS || []).map(v => {
      const qty = Game?.itemCount?.(v.id) || 0;
      return `<span class="dg-vit-chip"><img src="${ctx.IV_EV.itemIcon(v.id)}" alt="">${v.name} <b>×${qty}</b></span>`;
    }).join('');
    const berryQty = Game?.itemCount?.('ev-reset-berry') || 0;

    if (!cleared.length) {
      root.innerHTML = `<div class="dg-wrap">
        <div class="dg-head">
          <h2>🏟 每日满编道馆挑战 (6v6)</h2>
          <span class="dg-date">${day}</span>
        </div>
        <div class="dg-lock-box">
          <h3>🔒 尚未通关任何地区</h3>
          <p>征服任意地区联盟（例如通关关都石英高原）后，即在「活动」菜单解锁该地区的 <b>每日道馆挑战</b>！</p>
          <p>每日轮换已征服地区的道馆馆主，携 <b>满编 6 只强力宝可梦</b> 迎战，胜利必得 <b>随机努力值营养增强剂</b>、荣誉币与属性基因样本。</p>
        </div>
      </div>`;
      return;
    }

    const regionsHtml = REGIONS.map(reg => {
      const isOpen = regionCleared(reg.key);
      if (!isOpen) {
        return `<div class="dg-reg dg-reg-locked">
          <div class="dg-reg-h"><b>${reg.name}地区</b><span>🔒 通关${reg.name}联盟后解锁每日 6v6 道馆挑战（奖励 ${reg.vitamins} 瓶营养剂/场）</span></div>
        </div>`;
      }
      const list = dailyChallengesForRegion(reg.key, day);
      const cards = list.map(c => {
        const leaderName = tr(c.leader);
        const gymName = tr(c.name);
        const typeMeta = ctx.IV_EV?.GENE_TYPE_BY_KEY?.[c.type];
        const monsHtml = c.team.map(([id, lv]) => {
          const src = ctx.UI?.monSrc ? ctx.UI.monSrc(id, false) : `assets/pokemon/${id}.png`;
          const nm = Game?.DEX?.[id]?.name || `#${id}`;
          return `<div class="dg-mon" title="${esc(nm)} Lv.${lv}"><img src="${src}" alt="${esc(nm)}"><small>Lv.${lv}</small></div>`;
        }).join('');
        return `<div class="dg-card ${c.done ? 'done' : ''}" style="--gc:${c.color}">
          <div class="dg-card-top">
            <img class="dg-tr" src="assets/trainers/${esc(c.sprite)}.png" alt="${esc(leaderName)}">
            <div class="dg-info">
              <b>${esc(leaderName)} <span class="dg-type" style="background:${typeMeta?.color || c.color}">${esc(typeMeta?.name || c.type)}</span></b>
              <small>${esc(gymName)} · 满编 6 只</small>
              <div class="dg-rew">奖励：随机努力值增强剂 <b>×${c.vitaminsCount}</b> · 荣誉币 <b>+15</b> · ${esc(typeMeta?.name || c.type)}系基因 <b>×3</b> · 35%清零树果</div>
            </div>
            <div class="dg-act">
              ${c.done
                ? `<span class="dg-done-tag">✓ 今日已通关</span>`
                : `<button class="btn primary small" data-dg-go="${esc(c.key)}">发起 6v6 挑战</button>`}
            </div>
          </div>
          <div class="dg-team">${monsHtml}</div>
        </div>`;
      }).join('');

      return `<div class="dg-reg">
        <div class="dg-reg-h">
          <b>${reg.name}地区 · 今日轮换道馆</b>
          <span>已通关 ✓ · 每场掉 ${reg.vitamins} 瓶随机营养增强剂</span>
        </div>
        <div class="dg-grid">${cards}</div>
      </div>`;
    }).join('');

    root.innerHTML = `<div class="dg-wrap">
      <div class="dg-head">
        <div>
          <h2>🏟 每日满编道馆挑战 (6v6)</h2>
          <small>已征服地区的道馆馆主每日轮换 2 位，满编 6 只王牌阵容；胜利必掉不可购买的努力值增强剂！</small>
        </div>
        <span class="dg-date">${day} · 今日进度 <b>${doneCount} / ${allToday.length}</b></span>
      </div>
      <div class="dg-bag">
        ${vitStrip}
        ${ctx.IV_EV ? `<span class="dg-vit-chip"><img src="${ctx.IV_EV.itemIcon('ev-reset-berry')}" alt="">清零树果 <b>×${berryQty}</b></span>` : ''}
      </div>
      ${regionsHtml}
    </div>`;

    root.querySelectorAll('[data-dg-go]').forEach(btn => {
      btn.onclick = () => startChallenge(btn.dataset.dgGo, day);
    });
  }

  function enter() {
    render();
  }

  function bind(appScope) {
    if (appScope) ctx = appScope;
  }

  global.DAILY_GYM = {
    REGIONS,
    REMATCH_TEAMS,
    DAILY_PER_REGION,
    bind,
    todayKey,
    regionCleared,
    clearedRegions,
    isUnlocked,
    gymsForRegion,
    buildFullSixTeam,
    dailyChallengesForRegion,
    allTodayChallenges,
    isDoneToday,
    startChallenge,
    onVictory,
    render,
    enter,
  };
})(window);
