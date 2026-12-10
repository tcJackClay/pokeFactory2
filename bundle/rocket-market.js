(function (global) {
  'use strict';

  let ctx = global;
  let activeTab = 'mints';
  let showMissing = false;

  const TOKEN_KEY = 'rocket-token';
  const KANTO_SEEN_GOAL = 150;
  const DUP_PTS_PER_TOKEN = 500;
  const DUP_SHINY_PTS = 10;

  const TEXT = {
    'zh-Hans': {
      tokenName: '火箭队荣誉币',
      title: '火箭队内部补给黑市',
      help: '击败训练家、道馆馆主、传说头目、联机共斗战、首次遇见新图鉴或回收多余宝可梦均可获得「火箭队荣誉币」，用于兑换共斗自发信标、折扣性格薄荷、进化道具与走私稀有宝可梦。',
      tabMints: '性格薄荷',
      tabItems: '养成物资',
      tabCoop: '共斗物资',
      tabGear: '战术装备',
      tabGenes: '🧬 基因工程',
      tabMons: '走私精灵',
      tabRecycle: '总部回收',
      kantoProg: (n, t) => `关都见闻图鉴：<b>${n} / ${t}</b>`,
      kantoDone: '✓ 已集齐 150 种关都见闻，击败关都联盟即可进军城都！',
      kantoTip: '点亮 150 种关都图鉴（只需在战斗或获取中见过，无需全部捕捉）即可解锁城都！',
      btnMissing: n => showMissing ? '收起未见清单' : `查看未见图鉴 (${n})`,
      missingEmpty: '关都 #001~#150 已全部见过！',
      buy: c => `兑换 · ${c}`,
      boughtItem: (n, q) => `兑换成功：获得 ${n}${q > 1 ? ` ×${q}` : ''}！`,
      boughtMon: n => `走私交付完成：${n} 已加入你的火箭队宝可梦库！`,
      notEnough: '火箭队荣誉币不足！击败训练家/道馆、参与联机共斗、点亮新图鉴或回收重复宝可梦获取。',
      tagUnseen: '未见 ✦',
      tagSeen: '已见',
      owned: n => `持有 ${n}`,
      dailyLeft: (l, m) => `今日余 ${l}/${m}`,
      needTrial: '需先通过本机单机试炼解锁',
      rpTonicName: '火箭队救援回复剂 (+5 RP)',
      rpTonicBought: '已恢复 +5 点共斗救援点数 (RP)！',
      beaconName: n => `${n} · 自发信标`,
      beaconBought: n => `兑换成功：获得 ${n}自发信标 ×1！`,
      dailyCap: '今日限购次数已用完！',
      recycleTitle: '上交多余重复宝可梦换取荣誉币',
      recycleDesc: '安全规则：自动保留队伍中、育儿屋、地下探险、总部租赁、闪光、传说/幻兽、超级进化以及每个物种等级最高的那 1 只，仅回收多余的普通重复个体（每只 +3 荣誉币）。',
      recycleCount: (n, tok) => `当前可安全回收 <b>${n}</b> 只多余宝可梦，共可得 <b>+${tok}</b> 火箭队荣誉币`,
      recycleBtn: '一键上交回收',
      recycleNone: '当前电脑中没有可安全回收的多余重复宝可梦。',
      recycleDone: (n, tok) => `已向火箭队总部上交 ${n} 只重复宝可梦，获得 +${tok} 火箭队荣誉币！`,
      earnHint: '获取途径：重复捕获满500计数 +1（闪光计10，传说/幻兽不计） / 训练家 +1 / 道馆 +8（首通 +15） / 传说试炼 +25~50 / 联机共斗宝箱 / 新图鉴 +2 / 电脑回收 +3',
      lockJohto: (n, t, leagueDone) => leagueDone
        ? `关都见闻图鉴 ${n}/${t}（只需见过，无需捕捉）`
        : `征服关都联盟并遇见关都图鉴 ${n}/${t}`,
    },
    'zh-Hant': {
      tokenName: '火箭隊榮譽幣',
      title: '火箭隊內部補給黑市',
      help: '擊敗訓練家、道館館主、傳說頭目、聯機共鬥戰、首次遇見新圖鑑或回收多餘寶可夢均可獲得「火箭隊榮譽幣」。',
      tabMints: '性格薄荷',
      tabItems: '養成物資',
      tabCoop: '共鬥物資',
      tabGear: '戰術裝備',
      tabGenes: '🧬 基因工程',
      tabMons: '走私精靈',
      tabRecycle: '總部回收',
      kantoProg: (n, t) => `關都見聞圖鑑：<b>${n} / ${t}</b>`,
      kantoDone: '✓ 已集齊 150 種關都見聞，擊敗關都聯盟即可進軍城都！',
      kantoTip: '點亮 150 種關都圖鑑（只需見過，無需全部捕捉）即可解鎖城都！',
      btnMissing: n => showMissing ? '收起未見清單' : `查看未見圖鑑 (${n})`,
      missingEmpty: '關都 #001~#150 已全部見過！',
      buy: c => `兌換 · ${c}`,
      boughtItem: (n, q) => `兌換成功：獲得 ${n}${q > 1 ? ` ×${q}` : ''}！`,
      boughtMon: n => `走私交付完成：${n} 已加入你的火箭隊寶可夢庫！`,
      notEnough: '火箭隊榮譽幣不足！',
      tagUnseen: '未見 ✦',
      tagSeen: '已見',
      owned: n => `持有 ${n}`,
      dailyLeft: (l, m) => `今日餘 ${l}/${m}`,
      needTrial: '需先通過本機單機試煉解鎖',
      rpTonicName: '火箭隊救援回復劑 (+5 RP)',
      rpTonicBought: '已恢復 +5 點共鬥救援點數 (RP)！',
      beaconName: n => `${n} · 自發信標`,
      beaconBought: n => `兌換成功：獲得 ${n}自發信標 ×1！`,
      dailyCap: '今日限購次數已用完！',
      recycleTitle: '上交多餘重複寶可夢換取榮譽幣',
      recycleDesc: '自動保留隊伍中、培育屋、地下探險、總部租賃、異色、傳說/幻獸、超級進化以及每個物種最高等級的 1 隻（每隻 +3 榮譽幣）。',
      recycleCount: (n, tok) => `目前可安全回收 <b>${n}</b> 隻多餘寶可夢，共可得 <b>+${tok}</b> 火箭隊榮譽幣`,
      recycleBtn: '一鍵上交回收',
      recycleNone: '目前電腦中沒有可回收的多餘重複寶可夢。',
      recycleDone: (n, tok) => `已上交 ${n} 隻重複寶可夢，獲得 +${tok} 火箭隊榮譽幣！`,
      earnHint: '獲取途徑：重複捕獲滿500計數 +1（異色計10，傳說/幻獸不計） / 訓練家 +1 / 道館 +8（首通 +15） / 傳說試煉 +25~50 / 聯機共鬥寶箱 / 新圖鑑 +2 / 電腦回收 +3',
      lockJohto: (n, t, leagueDone) => leagueDone
        ? `關都見聞圖鑑 ${n}/${t}（只需見過，無需捕捉）`
        : `征服關都聯盟並遇見關都圖鑑 ${n}/${t}`,
    },
    en: {
      tokenName: 'Rocket Honor Coin',
      title: 'Team Rocket Black Market',
      help: 'Earn Rocket Honor Coins from Trainers, Gyms, Solo Trials, Online Co-op Raids, new Pokédex sightings, or recycling duplicate PC Pokémon.',
      tabMints: 'Mints',
      tabItems: 'Supplies',
      tabCoop: 'Co-op Gear',
      tabGear: 'Held Items',
      tabGenes: '🧬 Gene Lab',
      tabMons: 'Smuggled Mons',
      tabRecycle: 'HQ Recycle',
      kantoProg: (n, t) => `Kanto Pokédex Seen: <b>${n} / ${t}</b>`,
      kantoDone: '✓ All 150 Kanto species seen! Beat Kanto League to invade Johto!',
      kantoTip: 'See all 150 Kanto Pokémon (#1–#150, catching not required) to unlock Johto!',
      btnMissing: n => showMissing ? 'Hide Unseen' : `Unseen List (${n})`,
      missingEmpty: 'All Kanto #001–#150 species have been seen!',
      buy: c => `Trade · ${c}`,
      boughtItem: (n, q) => `Received ${n}${q > 1 ? ` ×${q}` : ''}!`,
      boughtMon: n => `Smuggled delivery: ${n} joined your Rocket PC!`,
      notEnough: 'Not enough Rocket Honor Coins!',
      tagUnseen: 'UNSEEN ✦',
      tagSeen: 'Seen',
      owned: n => `Owned ${n}`,
      dailyLeft: (l, m) => `Today ${l}/${m}`,
      needTrial: 'Clear local Solo Trial first',
      rpTonicName: 'Co-op Rescue Tonic (+5 RP)',
      rpTonicBought: 'Restored +5 Co-op Rescue Points (RP)!',
      beaconName: n => `${n} · Host Beacon`,
      beaconBought: n => `Received ${n} Host Beacon ×1!`,
      dailyCap: 'Daily purchase limit reached!',
      recycleTitle: 'Donate Duplicate Pokémon for Honor Coins',
      recycleDesc: 'Safely keeps your team, Pension, Underground, HQ Leased, Shiny, Legendary/Mythical, Mega, and your highest-level copy of every species (+3 Honor Coins per extra duplicate).',
      recycleCount: (n, tok) => `Ready to recycle <b>${n}</b> extra duplicates for <b>+${tok}</b> Rocket Honor Coins`,
      recycleBtn: 'Recycle Duplicates',
      recycleNone: 'No extra duplicate Pokémon available to recycle.',
      recycleDone: (n, tok) => `Donated ${n} duplicates to Rocket HQ for +${tok} Rocket Honor Coins!`,
      earnHint: 'Earn: Trainer +1 / Gym +8 (First +15) / Solo Trial +25~50 / Co-op Chests / New Seen +2 / Recycle +3',
      lockJohto: (n, t, leagueDone) => leagueDone
        ? `Kanto Seen Dex ${n}/${t} (no capture needed)`
        : `Beat Kanto League & See ${n}/${t} Kanto Dex`,
    },
  };

  function getLang() {
    const l = ctx.I18n?.lang || ctx.LANG_PICK?.lang || global.LANG_PICK?.lang || 'zh-Hans';
    return TEXT[l] ? l : (l.startsWith('zh') ? 'zh-Hans' : 'en');
  }
  function T() { return TEXT[getLang()] || TEXT.en; }

  const MINT_CATALOG = [
    { item: 'mint-adamant', cost: 12 },
    { item: 'mint-jolly',   cost: 12 },
    { item: 'mint-modest',  cost: 12 },
    { item: 'mint-timid',   cost: 12 },
    { item: 'mint-bold',    cost: 12 },
    { item: 'mint-calm',    cost: 12 },
    { item: 'mint-impish',  cost: 12 },
    { item: 'mint-careful', cost: 12 },
    { item: 'mint-brave',   cost: 12 },
    { item: 'mint-quiet',   cost: 12 },
    { item: 'mint-serious', cost: 8  },
  ];

  const SUPPLY_CATALOG = [
    { item: 'exp-candy-m',  qty: 2, cost: 8  },
    { item: 'exp-candy-xl', qty: 1, cost: 18 },
    { item: 'exp-candy-big',qty: 1, cost: 30 },
    { item: 'rare-candy',   qty: 1, cost: 25 },
    { item: 'fire-stone',   qty: 1, cost: 10 },
    { item: 'water-stone',  qty: 1, cost: 10 },
    { item: 'thunder-stone',qty: 1, cost: 10 },
    { item: 'leaf-stone',   qty: 1, cost: 10 },
    { item: 'moon-stone',   qty: 1, cost: 10 },
    { item: 'sun-stone',    qty: 1, cost: 12 },
    { item: 'shiny-stone',  qty: 1, cost: 12 },
    { item: 'dusk-stone',   qty: 1, cost: 12 },
    { item: 'dawn-stone',   qty: 1, cost: 12 },
    { item: 'kings-rock',   qty: 1, cost: 15 },
    { item: 'metal-coat',   qty: 1, cost: 15 },
    { item: 'up-grade',     qty: 1, cost: 15 },
    { item: 'great-ball',   qty: 5, cost: 5  },
    { item: 'ultra-ball',   qty: 5, cost: 8  },
  ];

  // Smuggled Kanto Pokémon (Rocket signature + starters + fossils + rare Safari/Celadon picks to assist 150 Seen Dex!)
  const MON_CATALOG = [
    { id: 52,  lv: 15, cost: 15 }, // Meowth
    { id: 23,  lv: 15, cost: 15 }, // Ekans
    { id: 109, lv: 18, cost: 15 }, // Koffing
    { id: 1,   lv: 15, cost: 25 }, // Bulbasaur
    { id: 4,   lv: 15, cost: 25 }, // Charmander
    { id: 7,   lv: 15, cost: 25 }, // Squirtle
    { id: 133, lv: 20, cost: 20 }, // Eevee
    { id: 106, lv: 25, cost: 30 }, // Hitmonlee
    { id: 107, lv: 25, cost: 30 }, // Hitmonchan
    { id: 138, lv: 20, cost: 30 }, // Omanyte
    { id: 140, lv: 20, cost: 30 }, // Kabuto
    { id: 142, lv: 25, cost: 30 }, // Aerodactyl
    { id: 123, lv: 25, cost: 30 }, // Scyther
    { id: 127, lv: 25, cost: 30 }, // Pinsir
    { id: 128, lv: 25, cost: 30 }, // Tauros
    { id: 115, lv: 25, cost: 30 }, // Kangaskhan
    { id: 113, lv: 25, cost: 30 }, // Chansey
    { id: 132, lv: 20, cost: 30 }, // Ditto
    { id: 137, lv: 22, cost: 35 }, // Porygon
    { id: 131, lv: 25, cost: 35 }, // Lapras
    { id: 143, lv: 25, cost: 35 }, // Snorlax
    { id: 147, lv: 20, cost: 35 }, // Dratini
  ];

  function getCoopCatalogEntries() {
    const out = [
      { kind: 'rp',   id: 'rp-tonic',  qty: 5, cost: 8,  dailyMax: 3 },
      { kind: 'pass', id: 'coop-pass', qty: 1, cost: 10, dailyMax: 5 },
    ];
    const cat = global.COOP_CATALOG;
    if (cat?.ALL_BOSS_IDS?.length) {
      const sched = cat.getSchedule ? cat.getSchedule() : null;
      const inToday = new Set(sched?.activeBossIds || []);
      // Show today's active pool beacons first, then all remaining unlocked/other legendaries
      const ordered = [
        ...cat.ALL_BOSS_IDS.filter(id => inToday.has(id)),
        ...cat.ALL_BOSS_IDS.filter(id => !inToday.has(id)),
      ];
      for (const id of ordered) {
        const b = cat.BOSSES[id];
        if (!b) continue;
        out.push({ kind: 'beacon', id, tier: b.tier, cost: b.tier === 'S' ? 30 : 15, dailyMax: 2 });
      }
      return out;
    }
    return [
      ...out,
      { kind: 'beacon', id: 145, tier: 'A', cost: 15, dailyMax: 2 },
      { kind: 'beacon', id: 144, tier: 'A', cost: 15, dailyMax: 2 },
      { kind: 'beacon', id: 146, tier: 'A', cost: 15, dailyMax: 2 },
      { kind: 'beacon', id: 150, tier: 'S', cost: 30, dailyMax: 2 },
      { kind: 'beacon', id: 151, tier: 'S', cost: 30, dailyMax: 2 },
    ];
  }
  const COOP_CATALOG = getCoopCatalogEntries();

  function todayKey() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function dailyBuyState() {
    const S = ctx.Game?.S;
    if (!S) return { day: todayKey(), bought: {} };
    const day = todayKey();
    if (!S.rmDaily || S.rmDaily.day !== day) S.rmDaily = { day, bought: {} };
    if (!S.rmDaily.bought) S.rmDaily.bought = {};
    return S.rmDaily;
  }

  function buyCoopGear(entry) {
    const tx = T();
    const S = ctx.Game?.S;
    if (!S || !entry) return false;
    if (entry.kind === 'beacon') {
      const pre = ctx.COOP_RAID?.coopPrereqStatus ? ctx.COOP_RAID.coopPrereqStatus(entry.id) : { ok: !!S.raidUnlocks?.[entry.id], lockMsg: tx.needTrial };
      if (!pre.ok) {
        ctx.UI?.toast?.(pre.lockMsg || tx.needTrial, null, 'error');
        return false;
      }
    }
    const st = dailyBuyState();
    const key = entry.kind === 'rp' ? 'rp-tonic' : entry.kind === 'pass' ? 'coop-pass' : `b-${entry.id}`;
    const used = st.bought[key] || 0;
    if (used >= entry.dailyMax) {
      ctx.UI?.toast?.(tx.dailyCap, null, 'error');
      return false;
    }
    if (!spend(entry.cost)) {
      ctx.UI?.toast?.(tx.notEnough, null, 'error');
      return false;
    }
    st.bought[key] = used + 1;
    if (entry.kind === 'rp') {
      if (ctx.COOP_RAID?.addRp) ctx.COOP_RAID.addRp(entry.qty);
      else {
        S.raidRp = S.raidRp || { val: 10, at: Date.now() };
        S.raidRp.val = Math.min(20, (S.raidRp.val || 0) + entry.qty);
      }
      ctx.Game.save?.();
      ctx.UI?.toast?.(tx.rpTonicBought, 'assets/items/rocket-token.svg', 'reward');
    } else if (entry.kind === 'pass') {
      if (ctx.Game?.addItem) ctx.Game.addItem('coop-pass', entry.qty || 1);
      else {
        S.items = S.items || {};
        S.items['coop-pass'] = (S.items['coop-pass'] || 0) + (entry.qty || 1);
        ctx.Game?.save?.();
      }
      ctx.UI?.toast?.('🎫 已兑换「跨日特许令」×1！可在共斗大厅强开非当日池神兽。', 'assets/items/rocket-token.svg', 'reward');
    } else {
      S.raidBeacons = S.raidBeacons || {};
      S.raidBeacons[entry.id] = (S.raidBeacons[entry.id] || 0) + 1;
      ctx.Game.save?.();
      const nm = ctx.Game?.DEX?.[entry.id]?.name || `#${entry.id}`;
      ctx.UI?.toast?.(tx.beaconBought(nm), ctx.UI?.monSrc?.(entry.id, false), 'reward');
    }
    ctx.App?.refresh?.();
    render();
    return true;
  }

  function bind(appScope) {
    if (appScope) ctx = appScope;
    if (ctx.ITEM_NAMES) {
      ctx.ITEM_NAMES[TOKEN_KEY] = T().tokenName;
      ctx.ITEM_NAMES['coop-pass'] = '跨日特许令';
    }
  }

  function isUnlocked() {
    const S = ctx.Game?.S;
    if (!S) return false;
    return !!(S.mktFound || S.adv?.gifts?.['silph-scope'] || (S.adv?.unlocked || 0) >= 5);
  }

  function tokens() {
    return ctx.Game?.itemCount ? ctx.Game.itemCount(TOKEN_KEY) : (ctx.Game?.S?.items?.[TOKEN_KEY] || 0);
  }

  function grant(n) {
    const amt = Math.floor(+n || 0);
    if (amt <= 0 || !ctx.Game) return 0;
    if (ctx.Game.addItem) ctx.Game.addItem(TOKEN_KEY, amt);
    else if (ctx.Game.S) {
      ctx.Game.S.items = ctx.Game.S.items || {};
      ctx.Game.S.items[TOKEN_KEY] = (ctx.Game.S.items[TOKEN_KEY] || 0) + amt;
      ctx.Game.save?.();
    }
    return amt;
  }

  function spend(n) {
    const amt = Math.floor(+n || 0);
    if (amt <= 0 || tokens() < amt) return false;
    if (ctx.Game?.addItem) ctx.Game.addItem(TOKEN_KEY, -amt);
    else if (ctx.Game?.S?.items) {
      ctx.Game.S.items[TOKEN_KEY] = Math.max(0, (ctx.Game.S.items[TOKEN_KEY] || 0) - amt);
      ctx.Game.save?.();
    }
    return true;
  }

  // Reward Rocket Tokens on battle victory (Trainers, Gyms, Elite Four, Bosses, Mega Raids)
  function onBattleWin(battle, wasFirstGym) {
    if (!battle) return 0;
    if (battle.kind === 'gym') return grant(wasFirstGym ? 15 : 8);
    if (battle.megaRaid || battle.boss || battle.zone || battle.kind === 'static') return grant(10);
    if (battle.kind === 'trainer') return grant(battle.league ? 2 : 1);
    return 0;
  }

  // Accumulate duplicate capture counter toward Rocket Honor Coins:
  // Normal = +1 pt, Shiny = +10 pts, Legendary/Mythical = 0 pts (no Honor Coins); every 200 pts -> +1 Rocket Honor Coin!
  function onDuplicateCapture(mon) {
    const S = ctx.Game?.S;
    const cur0 = Math.max(0, Math.floor(+(S?.dupRecyclePts) || 0));
    if (!mon || !S) return { pts: 0, tokens: 0, cur: cur0, goal: DUP_PTS_PER_TOKEN };
    const dex = ctx.Game?.DEX?.[mon.id];
    if (dex?.legendary || dex?.mythical) {
      return { pts: 0, tokens: 0, cur: cur0, goal: DUP_PTS_PER_TOKEN, skippedLegend: true };
    }
    const pts = mon.shiny ? DUP_SHINY_PTS : 1;
    const total = cur0 + pts;
    const earned = Math.floor(total / DUP_PTS_PER_TOKEN);
    const rem = total % DUP_PTS_PER_TOKEN;
    S.dupRecyclePts = rem;
    const tokens = earned > 0 ? grant(earned) : 0;
    if (earned === 0) ctx.Game?.save?.();
    return { pts, tokens, cur: rem, goal: DUP_PTS_PER_TOKEN };
  }

  // Reward +2 Rocket Tokens whenever a brand-new species is seen for the first time
  function onNewSeen(speciesId) {
    const id = +speciesId;
    if (!id || id < 1) return 0;
    const baseId = ctx.FORMS?.baseOf ? ctx.FORMS.baseOf(id) : id;
    if (baseId > 10000) return 0;
    return grant(2);
  }

  // Kanto 150 Seen Pokédex check (#1..#150, excluding Mythical #151 Mew — NO capture required!)
  function kantoSeen() {
    const S = ctx.Game?.S;
    const seenMap = S?.seen || {};
    const dexMap = S?.dex || {};
    const missing = [];
    let seen = 0;
    for (let id = 1; id <= KANTO_SEEN_GOAL; id++) {
      if (seenMap[id] || dexMap[id]) seen++;
      else missing.push(id);
    }
    return { seen, total: KANTO_SEEN_GOAL, done: seen >= KANTO_SEEN_GOAL, missing };
  }

  function johtoLockText(leagueCleared) {
    const k = kantoSeen();
    return T().lockJohto(k.seen, k.total, !!leagueCleared);
  }

  // Identify safely recyclable extra duplicate normal Pokémon in PC
  function recyclableMons() {
    const Game = ctx.Game;
    const S = Game?.S;
    if (!S || !Array.isArray(S.mons)) return [];
    const protectedUids = new Set([
      ...(S.team || []),
      ...(S.road || []),
      ...(S.link?.stash?.team || []),
      ...Object.values(S.eventTeams || {}).flat(),
      ...((Game.pension?.().mons || []).map(x => x?.mon?.uid)),
      ...((S.under?.slots || []).flatMap(sl => (sl?.mons || []).map(m => m?.uid))),
      S.tradeOut?.mon?.uid,
      S.tradeIn?.mon?.uid,
      ...((S.mktOut || []).map(x => x?.mon?.uid)),
      S.buddy?.uid,
    ].filter(Boolean));

    const bySpecies = new Map();
    for (const m of S.mons) {
      if (!m || !m.id) continue;
      const list = bySpecies.get(m.id) || [];
      list.push(m);
      bySpecies.set(m.id, list);
    }

    const out = [];
    for (const [id, list] of bySpecies.entries()) {
      if (list.length <= 1) continue;
      const dex = Game.DEX?.[id];
      if (!dex || dex.legendary || dex.mythical || dex.unique) continue;
      if (ctx.FORMS?.isMega?.(id)) continue;
      // Keep the highest-level copy (or any protected/shiny copy)
      const sorted = list.slice().sort((a, b) => (b.level || 1) - (a.level || 1));
      let keptOne = false;
      for (const m of sorted) {
        if (!keptOne) { keptOne = true; continue; }
        if (m.shiny || m.lease || m.held || protectedUids.has(m.uid) || m.nature) continue;
        out.push(m);
      }
    }
    return out;
  }

  function recycleDuplicates() {
    const Game = ctx.Game;
    const list = recyclableMons();
    if (!list.length) return { count: 0, tokens: 0 };
    const rmSet = new Set(list.map(m => m.uid));
    Game.S.mons = Game.S.mons.filter(m => !rmSet.has(m.uid));
    const tok = grant(list.length * 3);
    Game.save?.();
    return { count: list.length, tokens: tok };
  }

  function buySupply(itemKey, qty, cost) {
    const tx = T();
    if (!spend(cost)) {
      ctx.UI?.toast?.(tx.notEnough, null, 'error');
      return false;
    }
    ctx.Game.addItem(itemKey, qty);
    ctx.Game.save?.();
    const nm = ctx.UI?.itemName ? ctx.UI.itemName(itemKey) : (ctx.ITEM_NAMES?.[itemKey] || itemKey);
    ctx.UI?.toast?.(tx.boughtItem(nm, qty), ctx.UI?.itemSrc?.(itemKey), 'reward');
    ctx.App?.refresh?.();
    render();
    return true;
  }

  function buyMon(speciesId, level, cost) {
    const tx = T();
    const Game = ctx.Game;
    if (!spend(cost)) {
      ctx.UI?.toast?.(tx.notEnough, null, 'error');
      return false;
    }
    const mon = Game.makeMon(speciesId, level, { shiny: false });
    mon.where = tx.title;
    mon.reg = 'kanto';
    Game.receive(mon);
    Game.save?.();
    const nm = Game.DEX?.[speciesId]?.name || `#${speciesId}`;
    ctx.UI?.toast?.(tx.boughtMon(nm), ctx.UI?.artSrc?.(speciesId, false), 'reward');
    ctx.App?.refresh?.();
    render();
    return true;
  }

  function render() {
    const root = document.querySelector('#market-root');
    if (!root) return;
    if (!isUnlocked()) {
      root.innerHTML = '';
      return;
    }
    if (ctx.ITEM_NAMES) ctx.ITEM_NAMES[TOKEN_KEY] = T().tokenName;

    const tx = T();
    const esc = ctx.UI?.esc || (s => String(s));
    const tok = tokens();
    const ks = kantoSeen();
    const pct = Math.min(100, Math.round((ks.seen / ks.total) * 100));
    const tokIc = '<img class="rm-tok-ic" src="assets/items/rocket-token.svg" alt="">';

    let bodyHtml = '';
    if (activeTab === 'mints') {
      bodyHtml = `<div class="rm-grid">${MINT_CATALOG.map(it => {
        const nm = ctx.UI?.itemName ? ctx.UI.itemName(it.item) : (ctx.ITEM_NAMES?.[it.item] || it.item);
        const src = ctx.UI?.itemSrc ? ctx.UI.itemSrc(it.item) : `assets/items/${it.item}.svg`;
        const owned = ctx.Game?.itemCount?.(it.item) || 0;
        const can = tok >= it.cost;
        const nKey = it.item.replace(/^mint-/, '');
        const sub = ctx.NATURES?.tag ? ctx.NATURES.tag(nKey) : '';
        return `<div class="rm-card">
          <div class="rm-top"><img class="rm-ic" src="${src}" alt=""><div><b>${esc(nm)}</b><small>${esc(sub)} · ${tx.owned(owned)}</small></div></div>
          <button class="btn small ${can ? 'gold' : 'outline'}" data-rm-item="${it.item}" data-rm-qty="1" data-rm-cost="${it.cost}" ${can ? '' : 'disabled'}>${tokIc} ${tx.buy(it.cost)}</button>
        </div>`;
      }).join('')}</div>`;
    } else if (activeTab === 'items') {
      bodyHtml = `<div class="rm-grid">${SUPPLY_CATALOG.map(it => {
        const nm = ctx.UI?.itemName ? ctx.UI.itemName(it.item) : (ctx.ITEM_NAMES?.[it.item] || it.item);
        const src = ctx.UI?.itemSrc ? ctx.UI.itemSrc(it.item) : `assets/items/${it.item}.png`;
        const owned = ctx.Game?.itemCount?.(it.item) || 0;
        const can = tok >= it.cost;
        return `<div class="rm-card">
          <div class="rm-top"><img class="rm-ic" src="${src}" alt=""><div><b>${esc(nm)}${it.qty > 1 ? ` ×${it.qty}` : ''}</b><small>${tx.owned(owned)}</small></div></div>
          <button class="btn small ${can ? 'gold' : 'outline'}" data-rm-item="${it.item}" data-rm-qty="${it.qty}" data-rm-cost="${it.cost}" ${can ? '' : 'disabled'}>${tokIc} ${tx.buy(it.cost)}</button>
        </div>`;
      }).join('')}</div>`;
    } else if (activeTab === 'coop') {
      const st = dailyBuyState();
      const S = ctx.Game?.S || {};
      const entries = getCoopCatalogEntries();
      const hubOk = !ctx.COOP_RAID?.isHubUnlocked || ctx.COOP_RAID.isHubUnlocked();
      const sched = global.COOP_CATALOG?.getSchedule ? global.COOP_CATALOG.getSchedule() : null;
      const inToday = new Set(sched?.activeBossIds || []);
      bodyHtml = `<div class="rm-grid">${entries.map((it, idx) => {
        const key = it.kind === 'rp' ? 'rp-tonic' : it.kind === 'pass' ? 'coop-pass' : `b-${it.id}`;
        const used = st.bought[key] || 0;
        const left = Math.max(0, it.dailyMax - used);
        const pre = (it.kind === 'rp' || it.kind === 'pass')
          ? { ok: hubOk, lockMsg: '🔒 需先单机击败超梦解锁共斗' }
          : (ctx.COOP_RAID?.coopPrereqStatus ? ctx.COOP_RAID.coopPrereqStatus(it.id) : { ok: !!S.raidUnlocks?.[it.id], lockMsg: tx.needTrial });
        const unlocked = pre.ok;
        const can = unlocked && left > 0 && tok >= it.cost;
        if (it.kind === 'rp') {
          const curRp = ctx.COOP_RAID?.getRp ? ctx.COOP_RAID.getRp() : (S.raidRp?.val ?? 10);
          return `<div class="rm-card ${unlocked ? '' : 'rm-locked'}">
            <div class="rm-top"><img class="rm-ic" src="assets/items/rocket-token.svg" alt=""><div><b>${esc(tx.rpTonicName)}</b><small>${unlocked ? `RP ${curRp} · ${tx.dailyLeft(left, it.dailyMax)}` : esc(pre.lockMsg)}</small></div></div>
            <button class="btn small ${can ? 'gold' : 'outline'}" data-rm-coop-key="rp" ${can ? '' : 'disabled'}>${tokIc} ${tx.buy(it.cost)}</button>
          </div>`;
        }
        if (it.kind === 'pass') {
          const ownPass = ctx.Game?.itemCount?.('coop-pass') || 0;
          return `<div class="rm-card ${unlocked ? '' : 'rm-locked'}">
            <div class="rm-top"><span style="font-size:24px">🎫</span><div><b>跨日特许令</b><small>${unlocked ? `强开非当日池神兽 · ${tx.owned(ownPass)} · ${tx.dailyLeft(left, it.dailyMax)}` : esc(pre.lockMsg)}</small></div></div>
            <button class="btn small ${can ? 'gold' : 'outline'}" data-rm-coop-key="pass" ${can ? '' : 'disabled'}>${tokIc} ${tx.buy(it.cost)}</button>
          </div>`;
        }
        const nm = global.COOP_CATALOG?.BOSSES?.[it.id]?.name || ctx.Game?.DEX?.[it.id]?.name || `#${it.id}`;
        const src = ctx.UI?.monSrc ? ctx.UI.monSrc(it.id, false) : `assets/pokemon/${it.id}.png`;
        const owned = S.raidBeacons?.[it.id] || 0;
        const todayBadge = inToday.has(it.id) ? ' <span style="color:#fde047;font-size:10px">[今日]</span>' : '';
        const sub = unlocked ? `${tx.owned(owned)} · ${tx.dailyLeft(left, it.dailyMax)}` : (pre.lockMsg || tx.needTrial);
        return `<div class="rm-card ${unlocked ? '' : 'rm-locked'}">
          <div class="rm-top"><img class="rm-mon" src="${src}" alt=""><div><b>${esc(tx.beaconName(nm))}${todayBadge}</b><small>${esc(sub)}</small></div></div>
          <button class="btn small ${can ? 'gold' : 'outline'}" data-rm-coop-boss="${it.id}" ${can ? '' : 'disabled'}>${tokIc} ${tx.buy(it.cost)}</button>
        </div>`;
      }).join('')}</div>`;
    } else if (activeTab === 'gear') {
      const HI = ctx.HELD_ITEMS;
      if (!HI) {
        bodyHtml = '<div class="rm-recycle"><p>战术装备模块未加载。</p></div>';
      } else {
        const groups = ['johto', 'hoenn', 'sinnoh', 'unova', 'kalos'];
        bodyHtml = groups.map(reg => {
          const regOk = HI.regionUnlocked(reg);
          const list = HI.CATALOG.filter(it => it.region === reg);
          const title = HI.REGION_NAMES[reg] || reg;
          // Region special items: Hoenn -> Ability Capsule, Unova -> Ability Patch
          let specialCard = '';
          if (reg === 'hoenn' && ctx.ABILITIES) {
            const capOwned = ctx.Game?.itemCount?.('ability-capsule') || 0;
            const capCan = regOk && tok >= 25;
            specialCard = `<div class="rm-card ${regOk ? '' : 'rm-locked'}">
              <div class="rm-top"><span style="font-size:24px">💊</span><div><b>特性胶囊</b><small>丰缘同步解锁：在常规特性 1↔2 之间自由切换 · ${tx.owned(capOwned)}</small></div></div>
              <button class="btn small ${capCan ? 'gold' : 'outline'}" data-rm-item="ability-capsule" data-rm-qty="1" data-rm-cost="25" ${capCan ? '' : 'disabled'}>${tokIc} ${tx.buy(25)}</button>
            </div>`;
          } else if (reg === 'unova' && ctx.ABILITIES) {
            const patOwned = ctx.Game?.itemCount?.('ability-patch') || 0;
            const patCan = regOk && tok >= 60;
            specialCard = `<div class="rm-card ${regOk ? '' : 'rm-locked'}">
              <div class="rm-top"><span style="font-size:24px">🧪</span><div><b>特性膏药</b><small>合众同步解锁：直接觉醒隐藏特性（梦特）· ${tx.owned(patOwned)}</small></div></div>
              <button class="btn small ${patCan ? 'gold' : 'outline'}" data-rm-item="ability-patch" data-rm-qty="1" data-rm-cost="60" ${patCan ? '' : 'disabled'}>${tokIc} ${tx.buy(60)}</button>
            </div>`;
          }
          return `<div style="margin:8px 0 4px;font-size:13px;font-weight:800;opacity:.9">${esc(title)} ${regOk ? '<span style="color:#4ade80">✓ 已解锁</span>' : '<span style="color:#f4a261">🔒 进军该地区解锁</span>'}</div>
          <div class="rm-grid">${specialCard}${list.map(it => {
            const owned = HI.countInBag(it.id);
            const can = regOk && tok >= it.cost;
            return `<div class="rm-card ${regOk ? '' : 'rm-locked'}">
              <div class="rm-top"><span style="font-size:24px">${it.icon}</span><div><b>${esc(it.name)}</b><small>${esc(it.desc)} · ${tx.owned(owned)}</small></div></div>
              <button class="btn small ${can ? 'gold' : 'outline'}" data-rm-gear="${it.id}" ${can ? '' : 'disabled'}>${tokIc} ${tx.buy(it.cost)}</button>
            </div>`;
          }).join('')}</div>`;
        }).join('');
      }
    } else if (activeTab === 'genes') {
      bodyHtml = ctx.IV_EV ? ctx.IV_EV.renderGeneLabHTML() : '<div class="rm-hint">基因工程模块加载中…</div>';
    } else if (activeTab === 'mons') {
      bodyHtml = `<div class="rm-grid">${MON_CATALOG.map(it => {
        const dex = ctx.Game?.DEX?.[it.id];
        const nm = dex?.name || `#${it.id}`;
        const src = ctx.UI?.monSrc ? ctx.UI.monSrc(it.id, false) : `assets/pokemon/${it.id}.png`;
        const isSeen = !!(ctx.Game?.S?.seen?.[it.id] || ctx.Game?.S?.dex?.[it.id]);
        const can = tok >= it.cost;
        return `<div class="rm-card ${isSeen ? '' : 'rm-unseen'}">
          <div class="rm-top"><img class="rm-mon" src="${src}" alt=""><div><b>${esc(nm)} <em class="rm-lv">Lv.${it.lv}</em></b><small class="${isSeen ? 'rm-seen-tag' : 'rm-new-tag'}">${isSeen ? tx.tagSeen : tx.tagUnseen}</small></div></div>
          <button class="btn small ${can ? 'gold' : 'outline'}" data-rm-mon="${it.id}" data-rm-lv="${it.lv}" data-rm-cost="${it.cost}" ${can ? '' : 'disabled'}>${tokIc} ${tx.buy(it.cost)}</button>
        </div>`;
      }).join('')}</div>`;
    } else {
      const rec = recyclableMons();
      const gainTok = rec.length * 3;
      bodyHtml = `<div class="rm-recycle">
        <h3>${esc(tx.recycleTitle)}</h3>
        <p>${esc(tx.recycleDesc)}</p>
        <div class="rm-rec-stat">${rec.length ? tx.recycleCount(rec.length, gainTok) : esc(tx.recycleNone)}</div>
        <button class="btn primary lg" id="rm-recycle-btn" ${rec.length ? '' : 'disabled'}>${tokIc} ${esc(tx.recycleBtn)}${rec.length ? ` (+${gainTok})` : ''}</button>
      </div>`;
    }

    const missingHtml = showMissing ? `<div class="rm-missing">${
      ks.missing.length
        ? ks.missing.map(id => `<span class="rm-miss-chip">#${String(id).padStart(3, '0')} ${esc(ctx.Game?.DEX?.[id]?.name || '')}</span>`).join('')
        : `<span class="rm-miss-ok">${esc(tx.missingEmpty)}</span>`
    }</div>` : '';

    root.innerHTML = `<div class="map-region rm-panel" style="--c:#e63946">
      <div class="map-head">
        <img class="rm-head-ic" src="assets/items/rocket-token.svg" alt="">
        <h2>${esc(tx.title)}</h2>
        <span class="rm-wallet" title="${esc(tx.tokenName)}">${tokIc} <b>${tok}</b> ${esc(tx.tokenName)}</span>
      </div>
      <div class="rm-banner">
        <div class="rm-kanto-row">
          <span>${tx.kantoProg(ks.seen, ks.total)}</span>
          <button class="btn small outline" id="rm-toggle-missing">${esc(tx.btnMissing(ks.missing.length))}</button>
        </div>
        <div class="rm-bar"><i style="width:${pct}%"></i></div>
        <small>${esc(ks.done ? tx.kantoDone : tx.kantoTip)}</small>
        ${missingHtml}
      </div>
      <div class="rm-hint">${esc(tx.earnHint)}</div>
      <div class="rm-tabs">
        <button class="rm-tab ${activeTab === 'coop' ? 'on' : ''}" data-rm-tab="coop">${esc(tx.tabCoop)}</button>
        <button class="rm-tab ${activeTab === 'genes' ? 'on' : ''}" data-rm-tab="genes">${esc(tx.tabGenes)}</button>
        <button class="rm-tab ${activeTab === 'gear' ? 'on' : ''}" data-rm-tab="gear">${esc(tx.tabGear)}</button>
        <button class="rm-tab ${activeTab === 'mints' ? 'on' : ''}" data-rm-tab="mints">${esc(tx.tabMints)}</button>
        <button class="rm-tab ${activeTab === 'items' ? 'on' : ''}" data-rm-tab="items">${esc(tx.tabItems)}</button>
        <button class="rm-tab ${activeTab === 'mons' ? 'on' : ''}" data-rm-tab="mons">${esc(tx.tabMons)}</button>
        <button class="rm-tab ${activeTab === 'recycle' ? 'on' : ''}" data-rm-tab="recycle">${esc(tx.tabRecycle)}</button>
      </div>
      ${bodyHtml}
    </div>`;

    root.querySelectorAll('[data-rm-tab]').forEach(btn => {
      btn.onclick = () => {
        activeTab = btn.dataset.rmTab;
        render();
        if (activeTab === 'genes') ctx.IV_EV?.fetchState?.(true)?.then(() => { if (activeTab === 'genes') render(); });
      };
    });
    if (activeTab === 'genes') ctx.IV_EV?.wireGeneLabEvents?.(root, () => render());
    const missBtn = root.querySelector('#rm-toggle-missing');
    if (missBtn) missBtn.onclick = () => { showMissing = !showMissing; render(); };

    root.querySelectorAll('[data-rm-item]').forEach(btn => {
      btn.onclick = () => buySupply(btn.dataset.rmItem, +btn.dataset.rmQty || 1, +btn.dataset.rmCost || 0);
    });
    root.querySelectorAll('[data-rm-mon]').forEach(btn => {
      btn.onclick = () => buyMon(+btn.dataset.rmMon, +btn.dataset.rmLv || 20, +btn.dataset.rmCost || 0);
    });
    root.querySelectorAll('[data-rm-coop]').forEach(btn => {
      btn.onclick = () => buyCoopGear(COOP_CATALOG[+btn.dataset.rmCoop]);
    });
    root.querySelectorAll('[data-rm-coop-key]').forEach(btn => {
      btn.onclick = () => {
        const k = btn.dataset.rmCoopKey;
        const entry = getCoopCatalogEntries().find(x => x.kind === k);
        if (entry) buyCoopGear(entry);
      };
    });
    root.querySelectorAll('[data-rm-coop-boss]').forEach(btn => {
      btn.onclick = () => {
        const bid = +btn.dataset.rmCoopBoss;
        const entry = getCoopCatalogEntries().find(x => x.kind === 'beacon' && x.id === bid);
        if (entry) buyCoopGear(entry);
      };
    });
    root.querySelectorAll('[data-rm-gear]').forEach(btn => {
      btn.onclick = () => {
        const HI = ctx.HELD_ITEMS;
        const def = HI?.BY_ID?.[btn.dataset.rmGear];
        if (!def || !HI.isItemUnlocked(def.id)) return;
        if (!spend(def.cost)) { ctx.UI?.toast?.(tx.notEnough, null, 'error'); return; }
        HI.addToBag(def.id, 1);
        ctx.Game?.save?.();
        ctx.UI?.toast?.(tx.boughtItem(def.name, 1), 'assets/items/rocket-token.svg', 'reward');
        ctx.App?.refresh?.();
        render();
      };
    });
    const recBtn = root.querySelector('#rm-recycle-btn');
    if (recBtn) {
      recBtn.onclick = () => {
        const res = recycleDuplicates();
        if (res.count > 0) {
          ctx.UI?.toast?.(tx.recycleDone(res.count, res.tokens), 'assets/items/rocket-token.svg', 'reward');
          ctx.App?.refresh?.();
          render();
        }
      };
    }
  }

  function enter() {
    if (!isUnlocked()) {
      ctx.App?.show?.('adventure');
      return;
    }
    render();
  }

  global.ROCKET_MARKET = {
    TOKEN_KEY,
    KANTO_SEEN_GOAL,
    DUP_PTS_PER_TOKEN,
    DUP_SHINY_PTS,
    MINT_CATALOG,
    SUPPLY_CATALOG,
    COOP_CATALOG,
    MON_CATALOG,
    bind,
    isUnlocked,
    tokens,
    grant,
    spend,
    onBattleWin,
    onDuplicateCapture,
    onNewSeen,
    kantoSeen,
    johtoLockText,
    recyclableMons,
    recycleDuplicates,
    buySupply,
    buyCoopGear,
    buyMon,
    render,
    enter,
  };
})(window);
