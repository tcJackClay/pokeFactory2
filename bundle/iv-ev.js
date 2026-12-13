(function (global) {
  'use strict';

  let ctx = global;
  const STAT_KEYS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
  const STAT_META = {
    hp:  { label: 'HP',   short: '生命', color: '#99535c' },
    atk: { label: '攻击', short: '物攻', color: '#a87654' },
    def: { label: '防御', short: '物防', color: '#a88b54' },
    spa: { label: '特攻', short: '特攻', color: '#5a7d9a' },
    spd: { label: '特防', short: '特防', color: '#56836c' },
    spe: { label: '速度', short: '速度', color: '#7c6894' },
  };

  const IV_MAX = 31;
  const IV_TOTAL_MAX = 186;  // 31 * 6
  const EV_STAT_MAX = 63;    // Exact equivalent of official 252 EVs (252 / 4 = 63)
  const EV_TOTAL_MAX = 127;  // Exact equivalent of official 510 EVs (floor(510 / 4) = 127; classic 63+63+1 = 127)

  // Original 6 Pokémon EV Vitamin Drinks — STRICTLY non-purchasable (high-difficulty drops only!)
  const VITAMINS = [
    { id: 'hp-up',   stat: 'hp',  name: 'HP增强剂',   en: 'HP Up',   color: '#99535c', badge: 'HP' },
    { id: 'protein', stat: 'atk', name: '攻击增强剂', en: 'Protein', color: '#a87654', badge: '攻' },
    { id: 'iron',    stat: 'def', name: '防御增强剂', en: 'Iron',    color: '#a88b54', badge: '防' },
    { id: 'calcium', stat: 'spa', name: '特攻增强剂', en: 'Calcium', color: '#5a7d9a', badge: '特' },
    { id: 'zinc',    stat: 'spd', name: '特防增强剂', en: 'Zinc',    color: '#56836c', badge: '盾' },
    { id: 'carbos',  stat: 'spe', name: '速度增强剂', en: 'Carbos',  color: '#7c6894', badge: '速' },
  ];
  const VITAMIN_BY_STAT = Object.fromEntries(VITAMINS.map(v => [v.stat, v]));
  const VITAMIN_BY_ID = Object.fromEntries(VITAMINS.map(v => [v.id, v]));
  const EV_RESET_ITEM = 'ev-reset-berry';

  // 18 Pokémon Type Gene Materials
  const GENE_TYPES = [
    { key: 'normal',   name: '一般', color: '#787e8a' },
    { key: 'fire',     name: '火',   color: '#a86d52' },
    { key: 'water',    name: '水',   color: '#547b9c' },
    { key: 'grass',    name: '草',   color: '#568567' },
    { key: 'electric', name: '电',   color: '#a6924b' },
    { key: 'ice',      name: '冰',   color: '#5c8899' },
    { key: 'fighting', name: '格斗', color: '#945353' },
    { key: 'poison',   name: '毒',   color: '#7b608f' },
    { key: 'ground',   name: '地面', color: '#967a54' },
    { key: 'flying',   name: '飞行', color: '#6f789e' },
    { key: 'psychic',  name: '超能', color: '#9c657c' },
    { key: 'bug',      name: '虫',   color: '#74874d' },
    { key: 'rock',     name: '岩石', color: '#857255' },
    { key: 'ghost',    name: '幽灵', color: '#685c87' },
    { key: 'dragon',   name: '龙',   color: '#5e6796' },
    { key: 'dark',     name: '恶',   color: '#545a68' },
    { key: 'steel',    name: '钢',   color: '#6e7b8a' },
    { key: 'fairy',    name: '妖精', color: '#9e7386' },
  ];
  const GENE_TYPE_BY_KEY = Object.fromEntries(GENE_TYPES.map(t => [t.key, t]));

  // Curated 3-Type Gene Affinity for EVERY Legendary & Mythical Pokemon (Gen 1–6, all 54!)
  const LEGEND_GENE_AFFINITY = {
    // Kanto (5)
    144: ['ice', 'flying', 'water'],         // 急冻鸟 Articuno
    145: ['electric', 'flying', 'steel'],    // 闪电鸟 Zapdos
    146: ['fire', 'flying', 'ground'],       // 火焰鸟 Moltres
    150: ['psychic', 'fighting', 'dark'],    // 超梦 Mewtwo
    151: ['psychic', 'fairy', 'normal'],     // 梦幻 Mew
    // Johto (6)
    243: ['electric', 'dark', 'normal'],     // 雷公 Raikou
    244: ['fire', 'rock', 'ground'],         // 炎帝 Entei
    245: ['water', 'ice', 'fairy'],          // 水君 Suicune
    249: ['psychic', 'flying', 'water'],     // 洛奇亚 Lugia
    250: ['fire', 'flying', 'fairy'],        // 凤王 Ho-Oh
    251: ['psychic', 'grass', 'fairy'],      // 时拉比 Celebi
    // Hoenn (10)
    377: ['rock', 'ground', 'fighting'],     // 雷吉洛克 Regirock
    378: ['ice', 'water', 'rock'],           // 雷吉艾斯 Regice
    379: ['steel', 'rock', 'electric'],      // 雷吉斯奇鲁 Registeel
    380: ['dragon', 'psychic', 'fairy'],     // 拉帝亚斯 Latias
    381: ['dragon', 'psychic', 'flying'],    // 拉帝欧斯 Latios
    382: ['water', 'electric', 'ice'],       // 盖欧卡 Kyogre
    383: ['ground', 'fire', 'rock'],         // 固拉多 Groudon
    384: ['dragon', 'flying', 'fire'],       // 烈空坐 Rayquaza
    385: ['steel', 'psychic', 'fairy'],      // 基拉祈 Jirachi
    386: ['psychic', 'fighting', 'dark'],    // 代欧奇希斯 Deoxys
    // Sinnoh (14)
    480: ['psychic', 'normal', 'fairy'],     // 由克希 Uxie
    481: ['psychic', 'fairy', 'ice'],        // 艾姆利多 Mesprit
    482: ['psychic', 'fire', 'fighting'],    // 亚克诺姆 Azelf
    483: ['steel', 'dragon', 'psychic'],     // 帝牙卢卡 Dialga
    484: ['water', 'dragon', 'psychic'],     // 帕路奇亚 Palkia
    485: ['fire', 'steel', 'ground'],        // 席多蓝恩 Heatran
    486: ['normal', 'rock', 'fighting'],     // 雷吉奇卡斯 Regigigas
    487: ['ghost', 'dragon', 'dark'],        // 骑拉帝纳 Giratina
    488: ['psychic', 'fairy', 'ice'],        // 克雷色利亚 Cresselia
    489: ['water', 'ice', 'fairy'],          // 菲奥奈 Phione
    490: ['water', 'fairy', 'psychic'],      // 玛纳霏 Manaphy
    491: ['dark', 'ghost', 'poison'],        // 达克莱伊 Darkrai
    492: ['grass', 'flying', 'fairy'],       // 谢米 Shaymin
    493: ['normal', 'dragon', 'fairy'],      // 阿尔宙斯 Arceus
    // Unova (13)
    494: ['psychic', 'fire', 'fighting'],    // 比克提尼 Victini
    638: ['steel', 'fighting', 'normal'],    // 勾帕路翁 Cobalion
    639: ['rock', 'fighting', 'ground'],     // 代拉基翁 Terrakion
    640: ['grass', 'fighting', 'fairy'],     // 毕力吉翁 Virizion
    641: ['flying', 'dark', 'fighting'],     // 龙卷云 Tornadus
    642: ['electric', 'flying', 'dark'],     // 雷电云 Thundurus
    643: ['dragon', 'fire', 'psychic'],      // 莱希拉姆 Reshiram
    644: ['dragon', 'electric', 'dark'],     // 捷克罗姆 Zekrom
    645: ['ground', 'flying', 'rock'],       // 土地云 Landorus
    646: ['dragon', 'ice', 'steel'],         // 酋雷姆 Kyurem
    647: ['water', 'fighting', 'ice'],       // 凯路迪欧 Keldeo
    648: ['normal', 'psychic', 'fighting'],  // 美洛耶塔 Meloetta
    649: ['bug', 'steel', 'electric'],       // 盖诺赛克特 Genesect
    // Kalos (6)
    716: ['fairy', 'grass', 'psychic'],      // 哲尔尼亚斯 Xerneas
    717: ['dark', 'flying', 'ghost'],        // 伊裴尔塔尔 Yveltal
    718: ['dragon', 'ground', 'rock'],       // 基格尔德 Zygarde
    719: ['rock', 'fairy', 'steel'],         // 蒂安希 Diancie
    720: ['psychic', 'ghost', 'dark'],       // 胡帕 Hoopa
    721: ['fire', 'water', 'ground'],        // 波尔凯尼恩 Volcanion
  };

  const ZERO_STATS = Object.freeze({ hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 });
  const iconCache = {};
  let serverState = null;
  let lastFetchAt = 0;
  let fetchingPromise = null;
  let famFilterOwned = true;

  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function svgDataUri(svg) {
    return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
  }

  function itemIcon(itemId) {
    if (iconCache[itemId]) return iconCache[itemId];
    const vit = VITAMIN_BY_ID[itemId];
    if (vit) {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect x="9" y="4" width="14" height="5" rx="2" fill="#e2e8f0" stroke="#1e293b" stroke-width="1.5"/><rect x="7" y="9" width="18" height="19" rx="5" fill="${vit.color}" stroke="#1e293b" stroke-width="1.8"/><rect x="10" y="13" width="12" height="10" rx="2" fill="rgba(255,255,255,.22)"/><text x="16" y="21" text-anchor="middle" font-size="8.5" font-weight="900" fill="#fff" font-family="sans-serif">${vit.badge}</text></svg>`;
      return (iconCache[itemId] = svgDataUri(svg));
    }
    if (itemId === EV_RESET_ITEM) {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><circle cx="16" cy="18" r="10" fill="#56836c" stroke="#2f4d3d" stroke-width="1.8"/><path d="M16 8 C17 4, 22 4, 22 7 C19 8, 17 9, 16 10 Z" fill="#74874d"/><path d="M11 18 A5 5 0 1 1 18 22.5" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/><polygon points="10,15 10,20 14,18" fill="#fff"/></svg>`;
      return (iconCache[itemId] = svgDataUri(svg));
    }
    if (typeof itemId === 'string' && itemId.startsWith('gene-')) {
      const t = GENE_TYPE_BY_KEY[itemId.slice(5)];
      if (t) {
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect x="4" y="4" width="24" height="24" rx="7" fill="#0f172a" stroke="${t.color}" stroke-width="2"/><path d="M10 9 C16 13, 16 19, 22 23 M22 9 C16 13, 16 19, 10 23" stroke="${t.color}" stroke-width="2.4" fill="none" stroke-linecap="round"/><line x1="12" y1="12" x2="20" y2="12" stroke="#f8fafc" stroke-width="1.4" opacity=".85"/><line x1="12" y1="20" x2="20" y2="20" stroke="#f8fafc" stroke-width="1.4" opacity=".85"/></svg>`;
        return (iconCache[itemId] = svgDataUri(svg));
      }
    }
    return null;
  }

  // ── Unlock Gates ─────────────────────────────────────────────────────────
  // IV Gene Lab unlocks alongside Ch.5 Rocket Black Market (Silph Scope)
  function isIvUnlocked() {
    return !!ctx.ROCKET_MARKET?.isUnlocked?.();
  }

  // EV Vitamin system unlocks upon Kanto Champion clear / Johto unlock (Gen II)
  function isEvUnlocked() {
    if (ctx.HELD_ITEMS?.isUnlocked?.()) return true;
    const Game = ctx.Game;
    if (!Game) return false;
    return !!(Game.regionCleared?.('kanto') || ctx.STORY?.regionUnlocked?.('johto'));
  }

  // ── Stat Reading Helpers (used inside Game.statsOf) ──────────────────────
  function clampInt(v, min, max) {
    const n = Math.floor(Number(v) || 0);
    return n < min ? min : (n > max ? max : n);
  }

  function ivOf(mon) {
    if (!mon || !mon.iv) return ZERO_STATS;
    return {
      hp:  clampInt(mon.iv.hp,  0, IV_MAX),
      atk: clampInt(mon.iv.atk, 0, IV_MAX),
      def: clampInt(mon.iv.def, 0, IV_MAX),
      spa: clampInt(mon.iv.spa, 0, IV_MAX),
      spd: clampInt(mon.iv.spd, 0, IV_MAX),
      spe: clampInt(mon.iv.spe, 0, IV_MAX),
    };
  }

  function evOf(mon) {
    if (!mon || !mon.ev) return ZERO_STATS;
    let total = 0;
    const out = {};
    for (const k of STAT_KEYS) {
      let v = clampInt(mon.ev[k], 0, EV_STAT_MAX);
      if (total + v > EV_TOTAL_MAX) v = Math.max(0, EV_TOTAL_MAX - total);
      out[k] = v;
      total += v;
    }
    return out;
  }

  function sumStats(obj) {
    if (!obj) return 0;
    return STAT_KEYS.reduce((acc, k) => acc + (Number(obj[k]) || 0), 0);
  }

  function ivTotal(mon) { return sumStats(ivOf(mon)); }
  function evTotal(mon) { return sumStats(evOf(mon)); }

  function familyIdOf(speciesId) {
    const Game = ctx.Game;
    if (!speciesId || !Game) return Number(speciesId) || 0;
    const base = Game.speciesOf ? Game.speciesOf(speciesId) : speciesId;
    if (Game.famRoot) return Game.famRoot(base);
    let cur = base, guard = 0;
    while (Game.PREVO?.[cur] && guard++ < 8) cur = Game.PREVO[cur].from;
    return cur;
  }

  function getCachedState() {
    if (serverState) return serverState;
    const saved = ctx.Game?.S?.geneLabCache;
    if (saved && typeof saved === 'object') {
      serverState = saved;
      return serverState;
    }
    return {
      totalSubmitted: 0,
      breakthroughs: 0,
      typePools: Object.fromEntries(GENE_TYPES.map(t => [t.key, { progress: 0, level: 0, total: 0, threshold: 10 }])),
      families: {},
      familyHeat: {},
      topContributors: [],
      log: [],
      myContrib: { total: 0, breakthroughs: 0 },
    };
  }

  function setCachedState(st) {
    if (!st || typeof st !== 'object') return;
    serverState = st;
    if (ctx.Game?.S) {
      ctx.Game.S.geneLabCache = {
        totalSubmitted: st.totalSubmitted || 0,
        breakthroughs: st.breakthroughs || 0,
        typePools: st.typePools || {},
        families: st.families || {},
        familyHeat: st.familyHeat || {},
        topContributors: (st.topContributors || []).slice(0, 10),
        log: (st.log || []).slice(0, 15),
        myContrib: st.myContrib || { total: 0, breakthroughs: 0 },
      };
    }
  }

  function blueprintOf(speciesId) {
    const fid = familyIdOf(speciesId);
    const st = getCachedState();
    const bp = st?.families?.[fid] || st?.families?.[String(fid)];
    if (!bp) return ZERO_STATS;
    return {
      hp:  clampInt(bp.hp,  0, IV_MAX),
      atk: clampInt(bp.atk, 0, IV_MAX),
      def: clampInt(bp.def, 0, IV_MAX),
      spa: clampInt(bp.spa, 0, IV_MAX),
      spd: clampInt(bp.spd, 0, IV_MAX),
      spe: clampInt(bp.spe, 0, IV_MAX),
      ver: bp.ver || 0,
    };
  }

  function pendingIvDelta(mon) {
    if (!mon) return { deltaSum: 0, perStat: { ...ZERO_STATS }, blueprint: ZERO_STATS, current: ZERO_STATS };
    const cur = ivOf(mon);
    const bp = blueprintOf(mon.id);
    const perStat = {};
    let deltaSum = 0;
    for (const k of STAT_KEYS) {
      const d = Math.max(0, bp[k] - cur[k]);
      perStat[k] = d;
      deltaSum += d;
    }
    return { deltaSum, perStat, blueprint: bp, current: cur };
  }

  // Incremental Honor Coin sync cost: fair whether syncing +6 or full +186!
  function syncCost(mon) {
    const { deltaSum } = pendingIvDelta(mon);
    if (deltaSum <= 0) return 0;
    return Math.max(3, Math.ceil(deltaSum / 3));
  }

  function adjustHpAfterStatChange(mon, prevMaxHp) {
    const Game = ctx.Game;
    if (!Game || !mon) return;
    const newMax = Game.maxHp(mon);
    if (mon.hp == null) { mon.hp = newMax; return; }
    if (newMax > prevMaxHp) mon.hp = Math.min(newMax, mon.hp + (newMax - prevMaxHp));
    else if (mon.hp > newMax) mon.hp = newMax;
  }

  // ── RPC Client ───────────────────────────────────────────────────────────
  async function callRpc(fn, params) {
    try {
      let token = null;
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && /auth-token/i.test(k)) {
            const parsed = JSON.parse(localStorage.getItem(k) || 'null');
            if (parsed?.access_token) { token = parsed.access_token; break; }
          }
        }
      } catch {}
      const headers = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      const r = await fetch(`/rest/v1/rpc/${fn}`, {
        method: 'POST', headers, body: JSON.stringify(params || {}),
      });
      return await r.json().catch(() => ({ ok: false, error: 'bad_json' }));
    } catch (e) {
      return { ok: false, error: 'network_error', msg: e?.message || '网络异常' };
    }
  }

  async function fetchState(force = false) {
    const now = Date.now();
    if (!force && serverState && now - lastFetchAt < 8000) return serverState;
    if (fetchingPromise) return fetchingPromise;
    fetchingPromise = callRpc('gene_lab_state', {}).then(res => {
      fetchingPromise = null;
      if (res?.ok && res.state) {
        lastFetchAt = Date.now();
        setCachedState(res.state);
        return res.state;
      }
      return getCachedState();
    }).catch(() => {
      fetchingPromise = null;
      return getCachedState();
    });
    return fetchingPromise;
  }

  function anonId() {
    try {
      let id = localStorage.getItem('pokefactory.gene_anon');
      if (!id) {
        id = 'agent-' + Math.random().toString(36).slice(2, 10);
        localStorage.setItem('pokefactory.gene_anon', id);
      }
      return id;
    } catch {
      return 'local-agent';
    }
  }

  async function submitGene(type, qty) {
    const Game = ctx.Game;
    if (!Game) return { ok: false, error: 'no_game' };
    if (!isIvUnlocked()) return { ok: false, error: 'locked', msg: '完成 Ch.5 解锁火箭队黑市后开放基因工程！' };
    if (!GENE_TYPE_BY_KEY[type]) return { ok: false, error: 'invalid_type' };

    const itemKey = `gene-${type}`;
    const held = Game.itemCount(itemKey);
    const n = Math.min(100, held, Math.max(1, Math.floor(Number(qty) || held)));
    if (n <= 0) return { ok: false, error: 'no_samples', msg: '当前没有该属性的基因样本！' };

    const trainerName = Game.S?.trainer?.name || '火箭队特工';
    let res = await callRpc('gene_lab_submit', { type, qty: n, name: trainerName, anon_id: anonId() });
    // If local drops haven't synced to cloud yet, flush save once and retry cleanly
    if (!res?.ok && res?.error === 'insufficient_samples' && ctx.Cloud?.available) {
      try {
        ctx.Cloud.touch?.();
        ctx.Cloud.rush?.();
        await new Promise(r => setTimeout(r, 350));
        res = await callRpc('gene_lab_submit', { type, qty: n, name: trainerName, anon_id: anonId() });
      } catch {}
    }
    if (!res?.ok) {
      return { ok: false, error: res?.error || 'submit_failed', msg: res?.msg || '连接总部基因服务器失败，请稍后重试。' };
    }

    Game.addItem(itemKey, -n);
    if (res.honorReward > 0) ctx.ROCKET_MARKET?.grant?.(res.honorReward);
    if (res.state) {
      lastFetchAt = Date.now();
      setCachedState(res.state);
    }
    Game.save?.();

    const typeName = GENE_TYPE_BY_KEY[type].name;
    if (res.breakthroughs?.length) {
      const b = res.breakthroughs[res.breakthroughs.length - 1];
      const famName = Game.DEX?.[b.famId]?.name || `#${b.famId}`;
      const desc = b.changes.map(c => `${STAT_META[c.stat].label}+${c.delta}`).join(' ');
      ctx.UI?.toast?.(
        `🧬 全服基因突破！[${famName}家族] 个体值蓝图提升：${desc}（${b.totalIv}/186）` + (res.honorReward ? ` · +${res.honorReward} 荣誉币` : ''),
        itemIcon(itemKey),
        'reward'
      );
    } else {
      ctx.UI?.toast?.(
        `🧬 已上交 ${typeName}系基因样本 ×${n}！` + (res.honorReward ? `获得 +${res.honorReward} 火箭队荣誉币` : ''),
        itemIcon(itemKey),
        'reward'
      );
    }
    ctx.App?.refresh?.();
    return res;
  }

  // ── IV Sync ──────────────────────────────────────────────────────────────
  function syncMonIv(monUid) {
    const Game = ctx.Game;
    if (!Game) return { ok: false, error: 'no_game' };
    if (!isIvUnlocked()) return { ok: false, error: 'locked', msg: '完成 Ch.5 解锁火箭队黑市后可同步个体值！' };
    const mon = Game.getMon(monUid);
    if (!mon) return { ok: false, error: 'not_found' };

    const { deltaSum, blueprint, current } = pendingIvDelta(mon);
    if (deltaSum <= 0) return { ok: false, error: 'already_synced', msg: '该宝可梦已同步至最新全服家族基因蓝图！' };

    const cost = syncCost(mon);
    if (!ctx.ROCKET_MARKET?.spend?.(cost)) {
      return { ok: false, error: 'no_tokens', msg: `火箭队荣誉币不足（需要 ${cost} 荣誉币）！` };
    }

    const prevMaxHp = Game.maxHp(mon);
    mon.iv = {
      hp:  Math.max(current.hp,  blueprint.hp),
      atk: Math.max(current.atk, blueprint.atk),
      def: Math.max(current.def, blueprint.def),
      spa: Math.max(current.spa, blueprint.spa),
      spd: Math.max(current.spd, blueprint.spd),
      spe: Math.max(current.spe, blueprint.spe),
    };
    mon.ivVer = blueprint.ver || 1;
    adjustHpAfterStatChange(mon, prevMaxHp);
    Game.save?.();
    ctx.App?.refresh?.();
    return { ok: true, mon, cost, deltaSum, iv: mon.iv };
  }

  function syncTeamIv() {
    const Game = ctx.Game;
    if (!Game || !isIvUnlocked()) return { ok: false, synced: 0, totalCost: 0 };
    const team = Game.teamMons?.() || [];
    const targets = team.filter(m => pendingIvDelta(m).deltaSum > 0);
    if (!targets.length) return { ok: false, error: 'none', msg: '当前出战队伍已全部同步至最新全服个体值！' };
    const totalCost = targets.reduce((acc, m) => acc + syncCost(m), 0);
    if ((ctx.ROCKET_MARKET?.tokens?.() || 0) < totalCost) {
      return { ok: false, error: 'no_tokens', msg: `一键同步全队需要 ${totalCost} 荣誉币，当前余额不足！` };
    }
    let synced = 0, totalDelta = 0;
    for (const m of targets) {
      const r = syncMonIv(m.uid);
      if (r.ok) { synced++; totalDelta += r.deltaSum; }
    }
    return { ok: true, synced, totalCost, totalDelta };
  }

  // ── EV Allocation & Reset (127 Total Cap / 63 Per-Stat Cap) ──────────────
  function allocateEv(monUid, stat, amount = 1) {
    const Game = ctx.Game;
    if (!Game) return { ok: false, error: 'no_game' };
    if (!isEvUnlocked()) return { ok: false, error: 'locked', msg: '征服关都并解锁「城都地区」后开放努力值培育！' };
    if (!STAT_KEYS.includes(stat)) return { ok: false, error: 'invalid_stat' };
    const mon = Game.getMon(monUid);
    if (!mon) return { ok: false, error: 'not_found' };

    const vit = VITAMIN_BY_STAT[stat];
    const held = Game.itemCount(vit.id);
    if (held <= 0) return { ok: false, error: 'no_item', msg: `${vit.name}不足！该道具无法购买，请通过高难战斗（道馆/联盟/Mega/试炼/共斗/对战塔）获取。` };

    const cur = evOf(mon);
    const curTotal = sumStats(cur);
    const statRoom = EV_STAT_MAX - cur[stat];
    const totalRoom = EV_TOTAL_MAX - curTotal;
    if (statRoom <= 0) return { ok: false, error: 'stat_capped', msg: `${STAT_META[stat].label}努力值已达单项上限 (${EV_STAT_MAX}/${EV_STAT_MAX})！` };
    if (totalRoom <= 0) return { ok: false, error: 'total_capped', msg: `总努力值已达上限 (${EV_TOTAL_MAX}/${EV_TOTAL_MAX})！可使用清零树果洗点后重新分配。` };

    const req = Math.max(1, Math.floor(Number(amount) || 1));
    const add = Math.min(req, held, statRoom, totalRoom);
    if (add <= 0) return { ok: false, error: 'zero_add' };

    const prevMaxHp = Game.maxHp(mon);
    Game.addItem(vit.id, -add);
    mon.ev = { ...cur, [stat]: cur[stat] + add };
    adjustHpAfterStatChange(mon, prevMaxHp);
    Game.save?.();
    ctx.App?.refresh?.();
    return { ok: true, mon, stat, added: add, item: vit, ev: mon.ev, total: curTotal + add };
  }

  function resetEv(monUid, stat = null) {
    const Game = ctx.Game;
    if (!Game) return { ok: false, error: 'no_game' };
    if (!isEvUnlocked()) return { ok: false, error: 'locked', msg: '解锁城都地区后开放努力值系统！' };
    const mon = Game.getMon(monUid);
    if (!mon) return { ok: false, error: 'not_found' };
    if (stat != null && !STAT_KEYS.includes(stat)) return { ok: false, error: 'invalid_stat' };

    const cur = evOf(mon);
    const curVal = stat ? cur[stat] : sumStats(cur);
    if (curVal <= 0) return { ok: false, error: 'already_zero', msg: '当前该项努力值已为 0，无需清零。' };

    if (Game.itemCount(EV_RESET_ITEM) <= 0) {
      return { ok: false, error: 'no_berry', msg: '清零树果不足！可通过道馆/联盟/Mega/试炼/共斗等高难战斗掉落获取。' };
    }

    const prevMaxHp = Game.maxHp(mon);
    Game.addItem(EV_RESET_ITEM, -1);
    if (stat) mon.ev = { ...cur, [stat]: 0 };
    else mon.ev = { ...ZERO_STATS };
    adjustHpAfterStatChange(mon, prevMaxHp);
    Game.save?.();
    ctx.App?.refresh?.();
    return { ok: true, mon, stat, cleared: curVal, ev: mon.ev };
  }

  // ── Battle & Capture Drops ───────────────────────────────────────────────
  function pickRandomVitamin(rng = Math.random) {
    return VITAMINS[Math.floor(rng() * VITAMINS.length)];
  }

  function legendGeneTypes(speciesId) {
    const Game = ctx.Game;
    const base = Game?.speciesOf ? Game.speciesOf(speciesId) : Number(speciesId);
    if (LEGEND_GENE_AFFINITY[base]) return [...LEGEND_GENE_AFFINITY[base]];
    // Deterministic 3-type fallback for any special/alternate legendary form
    const own = (Game?.DEX?.[speciesId]?.types || Game?.DEX?.[base]?.types || []).filter(t => GENE_TYPE_BY_KEY[t]);
    const pool = [...new Set(own)];
    const fallbackOrder = ['psychic', 'dragon', 'fairy', 'dark', 'steel', 'flying'];
    for (const t of fallbackOrder) {
      if (pool.length >= 3) break;
      if (!pool.includes(t)) pool.push(t);
    }
    return pool.slice(0, 3);
  }

  function isLegendarySpecies(speciesId) {
    const Game = ctx.Game;
    if (!speciesId) return false;
    const base = Game?.speciesOf ? Game.speciesOf(speciesId) : Number(speciesId);
    if (LEGEND_GENE_AFFINITY[base]) return true;
    if (Game?.isLegend?.(speciesId) || Game?.isLegend?.(base)) return true;
    const d = Game?.DEX?.[speciesId] || Game?.DEX?.[base];
    return !!(d?.legendary || d?.mythical);
  }

  function dropLegendGenes(speciesId, bonusRolls = 2, rng = Math.random) {
    const Game = ctx.Game;
    if (!Game || !isIvUnlocked() || !speciesId) return [];
    const types = legendGeneTypes(speciesId);
    const counts = {};
    // Guaranteed 1 sample of EACH of the Legendary's 3 affinity types
    for (const t of types) {
      counts[t] = (counts[t] || 0) + 1;
    }
    // Plus bonusRolls extra samples randomly drawn from its 3 affinity types
    for (let i = 0; i < bonusRolls; i++) {
      const t = types[Math.floor(rng() * types.length)];
      counts[t] = (counts[t] || 0) + 1;
    }
    const out = [];
    for (const [t, qty] of Object.entries(counts)) {
      const key = `gene-${t}`;
      Game.addItem(key, qty);
      out.push({ key, type: t, name: `${GENE_TYPE_BY_KEY[t].name}系基因样本`, qty });
    }
    return out;
  }

  function dropGeneFromSpecies(speciesId, qty = 1, rng = Math.random) {
    const Game = ctx.Game;
    if (!Game || !isIvUnlocked() || !speciesId) return null;
    const types = Game.DEX?.[speciesId]?.types || [];
    if (!types.length) return null;
    const syncPref = ctx.ABILITIES?.syncPreferredType?.();
    const t = (syncPref && GENE_TYPE_BY_KEY[syncPref] && rng() < 0.35)
      ? syncPref
      : types[Math.floor(rng() * types.length)];
    if (!GENE_TYPE_BY_KEY[t]) return null;
    const key = `gene-${t}`;
    Game.addItem(key, qty);
    return { key, type: t, name: `${GENE_TYPE_BY_KEY[t].name}系基因样本`, qty };
  }

  function dropVitamins(count, resetChance = 0, rng = Math.random) {
    const Game = ctx.Game;
    if (!Game || !isEvUnlocked() || count <= 0) return { vitamins: [], resetBerry: 0 };
    const counts = {};
    for (let i = 0; i < count; i++) {
      const v = pickRandomVitamin(rng);
      Game.addItem(v.id, 1);
      counts[v.id] = (counts[v.id] || 0) + 1;
    }
    let resetBerry = 0;
    if (resetChance > 0 && rng() < resetChance) {
      Game.addItem(EV_RESET_ITEM, 1);
      resetBerry = 1;
    }
    const vitamins = Object.entries(counts).map(([id, qty]) => ({ id, name: VITAMIN_BY_ID[id].name, qty }));
    return { vitamins, resetBerry };
  }

  function onWildCapture(speciesId, rng = Math.random) {
    if (!isIvUnlocked() || !speciesId) return null;
    if (rng() < 0.45) return dropGeneFromSpecies(speciesId, 1, rng);
    return null;
  }

  function onBattleWin(battle, isFirstGym = false, rng = Math.random) {
    const Game = ctx.Game;
    if (!Game || !battle) return { gene: null, vitamins: [], resetBerry: 0 };

    const foeId = battle.enemy?.id
      || battle.foes?.[0]?.id
      || (Array.isArray(battle.team) ? battle.team[battle.team.length - 1]?.id : null);

    const isGym = battle.kind === 'gym';
    const isDailyGym = !!battle.dailyGym || !!battle.gym?.dailyGym;
    const isLeague = !!battle.league || !!battle.elite;
    const isMega = !!battle.megaRaid;
    const isSoloBoss = !!(battle.zone || battle.boss || battle.kind === 'static' || battle.raid);
    const isTrainer = battle.kind === 'trainer';
    const isWild = battle.kind === 'wild';
    const isLegendFoe = isLegendarySpecies(foeId);

    // Daily Gym awards its own dedicated curated rewards in DAILY_GYM.onVictory — avoid double-dipping!
    if (isDailyGym) return { gene: null, legendGenes: [], vitamins: [], resetBerry: 0 };

    // 1. Gene Samples (Ch.5+ once Rocket Black Market unlocked)
    let gene = null;
    let legendGenes = [];
    if (isIvUnlocked() && foeId) {
      if (isLegendFoe) {
        // Defeating ANY Legendary/Mythical grants themed 3-type gene affinity rewards!
        const bonus = (isSoloBoss || isLeague) ? 3 : 2;
        legendGenes = dropLegendGenes(foeId, bonus, rng);
        if (legendGenes.length) {
          const summary = legendGenes.map(g => `${GENE_TYPE_BY_KEY[g.type].name}×${g.qty}`).join(' / ');
          const lName = Game.DEX?.[foeId]?.name || `#${foeId}`;
          ctx.UI?.toast?.(`🧬 传说基因采集 [${lName}]：${summary}`, itemIcon(legendGenes[0].key), 'reward');
        }
      } else if (isSoloBoss || isLeague || isMega) gene = dropGeneFromSpecies(foeId, 3, rng);
      else if (isGym) gene = dropGeneFromSpecies(foeId, isFirstGym ? 3 : 2, rng);
      else if (isTrainer && rng() < 0.35) gene = dropGeneFromSpecies(foeId, 1, rng);
      else if (isWild && rng() < 0.22) gene = dropGeneFromSpecies(foeId, 1, rng);
    }

    // 2. EV Vitamin Drinks (Johto+ — STRICTLY high-difficulty battles ONLY!)
    let evDrop = { vitamins: [], resetBerry: 0 };
    if (isEvUnlocked()) {
      if (isSoloBoss || isLegendFoe) evDrop = dropVitamins(4, 0.40, rng);
      else if (isLeague || isMega) evDrop = dropVitamins(3, 0.25, rng);
      else if (isGym) evDrop = dropVitamins(isFirstGym ? 3 : 2, 0.15, rng);
    }

    if (evDrop.vitamins.length || evDrop.resetBerry) {
      const parts = evDrop.vitamins.map(v => `${v.name}×${v.qty}`);
      if (evDrop.resetBerry) parts.push(`清零树果×${evDrop.resetBerry}`);
      ctx.UI?.toast?.(`💪 高难战利品：${parts.join('、')}`, itemIcon(evDrop.vitamins[0]?.id || EV_RESET_ITEM), 'reward');
    }

    return { gene, legendGenes, ...evDrop };
  }

  function onTowerWin(floor = 1, rng = Math.random) {
    if (!isEvUnlocked()) return { vitamins: [], resetBerry: 0 };
    const f = Math.max(1, Math.floor(Number(floor) || 1));
    if (f % 5 === 0) {
      const drop = dropVitamins(2, 0.20, rng);
      const parts = drop.vitamins.map(v => `${v.name}×${v.qty}`);
      if (drop.resetBerry) parts.push('清零树果×1');
      ctx.UI?.toast?.(`🗼 对战塔第 ${f} 层奖励：${parts.join('、')}`, itemIcon(drop.vitamins[0]?.id || EV_RESET_ITEM), 'reward');
      return drop;
    }
    if (rng() < 0.50) return dropVitamins(1, 0, rng);
    return { vitamins: [], resetBerry: 0 };
  }

  // ── DexCard Tile & Modal ─────────────────────────────────────────────────
  function tileHTML(mon) {
    if (!mon) return '';
    const ivOn = isIvUnlocked();
    const evOn = isEvUnlocked();
    if (!ivOn && !evOn) return '';

    const ivSum = ivTotal(mon);
    const evSum = evTotal(mon);
    const { deltaSum } = ivOn ? pendingIvDelta(mon) : { deltaSum: 0 };
    const syncTag = deltaSum > 0 ? `<span class="ivev-sync-dot">+${deltaSum} 可同步</span>` : '';

    return `<div class="dc-fact ivev-tile" data-ivev-uid="${esc(mon.uid)}" role="button" tabindex="0" title="查看与同步个体值 / 分配努力值">
      <small>基因·努力</small>
      <b>IV ${ivSum}/${IV_TOTAL_MAX}${evOn ? ` · EV ${evSum}/${EV_TOTAL_MAX}` : ''}${syncTag}</b>
    </div>`;
  }

  function openModal(monUid, onChanged) {
    const Game = ctx.Game;
    const UI = ctx.UI;
    if (!Game || !UI) return Promise.resolve(false);
    const mon = Game.getMon(monUid);
    if (!mon) return Promise.resolve(false);

    // Kick off fresh server blueprint fetch if stale
    fetchState(false).then(() => {});

    const renderBody = () => {
      const m = Game.getMon(monUid);
      if (!m) return '';
      const ivOn = isIvUnlocked();
      const evOn = isEvUnlocked();
      const curIv = ivOf(m);
      const curEv = evOf(m);
      const { deltaSum, perStat, blueprint } = pendingIvDelta(m);
      const cost = syncCost(m);
      const tokens = ctx.ROCKET_MARKET?.tokens?.() || 0;
      const monName = Game.DEX?.[m.id]?.name || `#${m.id}`;
      const fid = familyIdOf(m.id);
      const famName = Game.DEX?.[fid]?.name || `#${fid}`;
      const evSum = sumStats(curEv);
      const resetQty = Game.itemCount(EV_RESET_ITEM);

      const ivRows = STAT_KEYS.map(k => {
        const cur = curIv[k], bp = blueprint[k], d = perStat[k];
        const curPct = (cur / IV_MAX * 100).toFixed(1);
        const bpPct = (bp / IV_MAX * 100).toFixed(1);
        return `<div class="ivev-row" data-stat="${k}">
          <span class="ivev-k">${STAT_META[k].label}</span>
          <div class="ivev-bar">
            <i class="ivev-bp" style="width:${bpPct}%"></i>
            <i class="ivev-cur" style="width:${curPct}%"></i>
          </div>
          <span class="ivev-v"><b>${cur}</b><small>/${IV_MAX}</small>${d > 0 ? `<em class="ivev-up">→${bp}</em>` : ''}</span>
        </div>`;
      }).join('');

      const evRows = STAT_KEYS.map(k => {
        const v = curEv[k];
        const vit = VITAMIN_BY_STAT[k];
        const held = Game.itemCount(vit.id);
        const pct = (v / EV_STAT_MAX * 100).toFixed(1);
        const canAdd = evOn && held > 0 && v < EV_STAT_MAX && evSum < EV_TOTAL_MAX;
        const canMax = canAdd;
        return `<div class="ivev-ev-row" data-stat="${k}">
          <div class="ivev-ev-top">
            <span class="ivev-k">${STAT_META[k].label}</span>
            <div class="ivev-bar"><i class="ivev-cur" style="width:${pct}%"></i></div>
            <span class="ivev-v"><b>${v}</b><small>/${EV_STAT_MAX}</small></span>
          </div>
          <div class="ivev-ev-ctl">
            <span class="ivev-vit"><img src="${itemIcon(vit.id)}" alt="">${vit.name} <b>×${held}</b></span>
            <div class="ivev-btns">
              <button class="btn small outline" data-ev-add="${k}:1" ${canAdd ? '' : 'disabled'}>+1</button>
              <button class="btn small outline" data-ev-add="${k}:10" ${canAdd ? '' : 'disabled'}>+10</button>
              <button class="btn small primary" data-ev-add="${k}:63" ${canMax ? '' : 'disabled'}>拉满</button>
              ${v > 0 ? `<button class="btn small ghost" data-ev-reset="${k}" title="消耗 1 颗清零树果清空该项" ${resetQty > 0 ? '' : 'disabled'}>清零</button>` : ''}
            </div>
          </div>
        </div>`;
      }).join('');

      return `<div class="ivev-modal">
        <div class="dc-head">
          <h2>🧬 ${esc(monName)} · 基因${evOn ? '与努力' : ''}</h2>
          <div class="dc-sum"><button class="dc-x" aria-label="关闭"><i class="dc-x-ic"></i></button></div>
        </div>

        ${ivOn ? `<div class="ivev-sec">
          <div class="ivev-sec-h">
            <b>个体值 (IV) · ${esc(famName)}家族</b>
            <span class="ivev-tot"><b>${sumStats(curIv)}</b>/${IV_TOTAL_MAX} · 蓝图 <b>${sumStats(blueprint)}</b>/${IV_TOTAL_MAX}</span>
          </div>
          <div class="ivev-bars">${ivRows}</div>
          <div class="ivev-sync-bar">
            <span>荣誉币 <b>${tokens}</b></span>
            ${deltaSum > 0
              ? `<button class="btn primary small" id="ivev-sync-btn" ${tokens >= cost ? '' : 'disabled'}>同步 +${deltaSum} IV (${cost}币)</button>`
              : `<span class="ivev-synced">✓ 已同步</span>`}
          </div>
        </div>` : ''}

        ${evOn ? `<div class="ivev-sec">
          <div class="ivev-sec-h">
            <b>努力值 (EV)</b>
            <span class="ivev-tot"><b>${evSum}</b> / ${EV_TOTAL_MAX}</span>
          </div>
          <div class="ivev-ev-list">${evRows}</div>
          <div class="ivev-reset-bar">
            <span class="ivev-vit"><img src="${itemIcon(EV_RESET_ITEM)}" alt="">清零树果 <b>×${resetQty}</b></span>
            <button class="btn small outline" id="ivev-reset-all" ${(evSum > 0 && resetQty > 0) ? '' : 'disabled'}>清空全部努力值</button>
          </div>
        </div>` : ''}
      </div>`;
    };

    let changed = false;
    return UI.modal({
      className: 'dexcard-modal ivev-dlg',
      body: renderBody(),
      actions: [],
      onOpen(el, close) {
        const bindEvents = () => {
          const x = el.querySelector('.dc-x');
          if (x) x.onclick = () => close(changed);
          const syncBtn = el.querySelector('#ivev-sync-btn');
          if (syncBtn) {
            syncBtn.onclick = () => {
              const res = syncMonIv(monUid);
              if (res.ok) {
                changed = true;
                UI.toast?.(`🧬 个体值同步成功！总计提升 +${res.deltaSum} IV（消耗 ${res.cost} 荣誉币）`, null, 'reward');
                rerender();
                onChanged?.();
              } else if (res.msg) {
                UI.toast?.(res.msg, null, 'error');
              }
            };
          }
          el.querySelectorAll('[data-ev-add]').forEach(btn => {
            btn.onclick = () => {
              const [stat, amt] = btn.dataset.evAdd.split(':');
              const res = allocateEv(monUid, stat, +amt);
              if (res.ok) {
                changed = true;
                rerender();
                onChanged?.();
              } else if (res.msg) {
                UI.toast?.(res.msg, null, 'error');
              }
            };
          });
          el.querySelectorAll('[data-ev-reset]').forEach(btn => {
            btn.onclick = () => {
              const stat = btn.dataset.evReset;
              const res = resetEv(monUid, stat);
              if (res.ok) {
                changed = true;
                UI.toast?.(`🍃 已清空 ${STAT_META[stat].label} 努力值（-${res.cleared} 点）`, itemIcon(EV_RESET_ITEM), 'reward');
                rerender();
                onChanged?.();
              } else if (res.msg) {
                UI.toast?.(res.msg, null, 'error');
              }
            };
          });
          const resetAll = el.querySelector('#ivev-reset-all');
          if (resetAll) {
            resetAll.onclick = () => {
              const res = resetEv(monUid, null);
              if (res.ok) {
                changed = true;
                UI.toast?.(`🍃 已清空全部努力值（-${res.cleared} 点）`, itemIcon(EV_RESET_ITEM), 'reward');
                rerender();
                onChanged?.();
              } else if (res.msg) {
                UI.toast?.(res.msg, null, 'error');
              }
            };
          }
        };
        const rerender = () => {
          const box = el.querySelector('.ivev-modal');
          if (box) {
            box.outerHTML = renderBody();
            bindEvents();
          }
        };
        bindEvents();
        // Refresh from server once modal opens in case other players broke through
        fetchState(true).then(() => rerender());
      },
    });
  }

  // ── Rocket Black Market Embedded Tab: 「🧬 基因工程」 ─────────────────────
  function renderGeneLabHTML() {
    const Game = ctx.Game;
    const st = getCachedState();
    const myMons = Game?.S?.mons || [];
    const ownedFamIds = new Set(myMons.map(m => familyIdOf(m.id)));
    const teamSyncable = (Game?.teamMons?.() || []).filter(m => pendingIvDelta(m).deltaSum > 0);
    const teamSyncCost = teamSyncable.reduce((a, m) => a + syncCost(m), 0);

    // 18-Type Gene Donation Grid
    const typeCards = GENE_TYPES.map(t => {
      const key = `gene-${t.key}`;
      const held = Game?.itemCount?.(key) || 0;
      const pool = st.typePools?.[t.key] || { progress: 0, level: 0, total: 0, threshold: 10 };
      const th = pool.threshold || (10 + Math.min(40, (pool.level || 0) * 2));
      const pct = Math.min(100, Math.round(((pool.progress || 0) / th) * 100));
      return `<div class="gl-type-card" data-gtype="${t.key}">
        <div class="gl-type-top">
          <span class="gl-type-badge">${t.name}</span>
          <small>Lv.${pool.level || 0} · ${pool.progress || 0}/${th}</small>
        </div>
        <div class="gl-bar"><i style="width:${pct}%"></i></div>
        <div class="gl-type-foot">
          <span>持有 <b>×${held}</b></span>
          <div class="gl-type-acts">
            <button class="btn small outline" data-gl-submit="${t.key}:1" ${held >= 1 ? '' : 'disabled'}>交1</button>
            <button class="btn small primary" data-gl-submit="${t.key}:${held}" ${held >= 1 ? '' : 'disabled'}>全交</button>
          </div>
        </div>
      </div>`;
    }).join('');

    // Family IV Blueprint List
    const famEntries = Object.entries(st.families || {})
      .map(([fid, bp]) => ({ fid: +fid, bp, total: sumStats(bp), owned: ownedFamIds.has(+fid) }))
      .filter(x => x.total > 0 && (!famFilterOwned || x.owned))
      .sort((a, b) => (b.owned - a.owned) || (b.bp.updatedAt || 0) - (a.bp.updatedAt || 0) || b.total - a.total);

    const famHtml = famEntries.length
      ? famEntries.slice(0, 30).map(({ fid, bp, total }) => {
          const name = Game?.DEX?.[fid]?.name || `#${fid}`;
          const heat = st.familyHeat?.[fid] || st.familyHeat?.[String(fid)] || { level: 0, score: 0 };
          const heatLabel = heat.level <= 1 ? '低热度 · 优先补强' : `热度 Lv.${heat.level}`;
          const myFamMons = myMons.filter(m => familyIdOf(m.id) === fid);
          const syncTarget = myFamMons.find(m => pendingIvDelta(m).deltaSum > 0);
          const cost = syncTarget ? syncCost(syncTarget) : 0;
          const delta = syncTarget ? pendingIvDelta(syncTarget).deltaSum : 0;
          const pills = STAT_KEYS.map(k => `<span class="gl-iv-p" data-stat="${k}">${STAT_META[k].label} <b>${bp[k] || 0}</b></span>`).join('');
          return `<div class="gl-fam-row">
            <div class="gl-fam-l">
              <img src="${ctx.UI?.monSrc ? ctx.UI.monSrc(fid, false) : ''}" alt="" onerror="this.style.display='none'">
              <div>
                <b>${esc(name)}家族 <small>(${total}/${IV_TOTAL_MAX})</small></b>
                <small class="gl-heat gl-heat-${Math.min(5, heat.level || 0)}">🎯 ${heatLabel}</small>
                <div class="gl-iv-pills">${pills}</div>
              </div>
            </div>
            <div class="gl-fam-r">
              ${syncTarget
                ? `<button class="btn small primary" data-gl-sync-mon="${esc(syncTarget.uid)}">同步 +${delta} (${cost}币)</button>`
                : (myFamMons.length ? '<span class="ivev-synced">✓ 已同步</span>' : '<small class="wf-txt-dim">未持有</small>')}
            </div>
          </div>`;
        }).join('')
      : `<div class="gl-empty">${famFilterOwned ? '已持有家族暂无蓝图突破。' : '暂无基因突破记录。'}</div>`;

    const quietIntel = [...ownedFamIds]
      .map(fid => ({ fid, heat: st.familyHeat?.[fid] || st.familyHeat?.[String(fid)] || { level: 0, score: 0 }, total: sumStats(st.families?.[fid] || st.families?.[String(fid)] || {}) }))
      .sort((a, b) => (a.heat.score || 0) - (b.heat.score || 0) || a.total - b.total)
      .slice(0, 3)
      .map(({ fid, heat, total }) => `<span class="gl-quiet-chip">🎯 ${esc(Game?.DEX?.[fid]?.name || `#${fid}`)} · 热度 Lv.${heat.level || 0} · IV ${total}/${IV_TOTAL_MAX}</span>`)
      .join('');

    // Recent Breakthrough Log
    const logHtml = (st.log || []).slice(0, 8).map(e => {
      const fname = Game?.DEX?.[e.famId]?.name || `#${e.famId}`;
      const tname = GENE_TYPE_BY_KEY[e.type]?.name || e.type;
      const diff = (e.changes || []).map(c => `${STAT_META[c.stat]?.label || c.stat}+${c.delta}`).join(' ');
      return `<li><b>${esc(e.by)}</b> 推动【${tname}系】突破 → <b>${esc(fname)}家族</b> <span class="ivev-up">${diff}</span> <small>(${e.totalIv}/186)</small></li>`;
    }).join('');

    return `<div class="gl-panel">
      <div class="gl-banner">
        <div>
          <b>🧬 全服基因工程</b>
          <p>上交属性基因推进全服家族个体值蓝图。系统会优先补强低覆盖、低通缉热度家族，让全服贡献更平均。</p>
        </div>
        <div class="gl-stats">
          <span>全服样本 <b>${st.totalSubmitted || 0}</b></span>
          <span>突破 <b>${st.breakthroughs || 0}</b></span>
          <span>我的贡献 <b>${st.myContrib?.total || 0}</b></span>
        </div>
      </div>

      <div class="gl-sec-h">
        <b>属性基因上交</b>
        <button class="btn small outline" id="gl-refresh-btn">刷新</button>
      </div>
      <div class="gl-type-grid">${typeCards}</div>

      <div class="gl-sec-h spaced">
        <b>家族个体值蓝图</b>
        <div class="wf-row">
          <button class="btn small outline" id="gl-toggle-owned">${famFilterOwned ? '仅已持有' : '全部家族'}</button>
          ${teamSyncable.length ? `<button class="btn small gold" id="gl-sync-team">同步全队 (${teamSyncCost}币)</button>` : ''}
        </div>
      </div>
      ${quietIntel ? `<div class="gl-quiet-intel"><b>总部低热度情报</b><div>${quietIntel}</div><small>下次全服突破会提高这些家族被补强的权重。</small></div>` : ''}
      <div class="gl-fam-list">${famHtml}</div>

      ${logHtml ? `<div class="gl-log"><b>📡 最近突破</b><ul>${logHtml}</ul></div>` : ''}
    </div>`;
  }

  function wireGeneLabEvents(root, rerender) {
    if (!root) return;
    root.querySelectorAll('[data-gl-submit]').forEach(btn => {
      btn.onclick = async () => {
        const [type, qty] = btn.dataset.glSubmit.split(':');
        btn.disabled = true;
        const res = await submitGene(type, +qty);
        if (!res.ok && res.msg) ctx.UI?.toast?.(res.msg, null, 'error');
        rerender();
      };
    });
    const refBtn = root.querySelector('#gl-refresh-btn');
    if (refBtn) {
      refBtn.onclick = async () => {
        refBtn.disabled = true;
        await fetchState(true);
        rerender();
      };
    }
    const togBtn = root.querySelector('#gl-toggle-owned');
    if (togBtn) {
      togBtn.onclick = () => {
        famFilterOwned = !famFilterOwned;
        rerender();
      };
    }
    const teamBtn = root.querySelector('#gl-sync-team');
    if (teamBtn) {
      teamBtn.onclick = () => {
        const res = syncTeamIv();
        if (res.ok) {
          ctx.UI?.toast?.(`🧬 全队 ${res.synced} 只宝可梦已同步至全服最新个体值（总 +${res.totalDelta} IV，耗 ${res.totalCost} 荣誉币）！`, null, 'reward');
          rerender();
        } else if (res.msg) {
          ctx.UI?.toast?.(res.msg, null, 'error');
        }
      };
    }
    root.querySelectorAll('[data-gl-sync-mon]').forEach(btn => {
      btn.onclick = () => {
        const res = syncMonIv(btn.dataset.glSyncMon);
        if (res.ok) {
          ctx.UI?.toast?.(`🧬 同步成功！提升 +${res.deltaSum} IV（消耗 ${res.cost} 荣誉币）`, null, 'reward');
          rerender();
        } else if (res.msg) {
          ctx.UI?.toast?.(res.msg, null, 'error');
        }
      };
    });
  }

  function bind(appScope) {
    if (appScope) ctx = appScope;
    if (ctx.ITEM_NAMES) {
      for (const v of VITAMINS) ctx.ITEM_NAMES[v.id] = v.name;
      ctx.ITEM_NAMES[EV_RESET_ITEM] = '清零树果';
      for (const t of GENE_TYPES) ctx.ITEM_NAMES[`gene-${t.key}`] = `${t.name}系基因样本`;
    }
    // Prefetch global gene blueprints once game is initialized
    if (typeof fetch === 'function') {
      setTimeout(() => { fetchState(false).catch(() => {}); }, 800);
    }
  }

  global.IV_EV = {
    STAT_KEYS,
    STAT_META,
    IV_MAX,
    IV_TOTAL_MAX,
    EV_STAT_MAX,
    EV_TOTAL_MAX,
    VITAMINS,
    VITAMIN_BY_STAT,
    VITAMIN_BY_ID,
    EV_RESET_ITEM,
    GENE_TYPES,
    GENE_TYPE_BY_KEY,
    LEGEND_GENE_AFFINITY,
    bind,
    itemIcon,
    isIvUnlocked,
    isEvUnlocked,
    legendGeneTypes,
    isLegendarySpecies,
    dropLegendGenes,
    dropVitamins,
    ivOf,
    evOf,
    ivTotal,
    evTotal,
    familyIdOf,
    getCachedState,
    setCachedState,
    blueprintOf,
    pendingIvDelta,
    syncCost,
    fetchState,
    submitGene,
    syncMonIv,
    syncTeamIv,
    allocateEv,
    resetEv,
    onWildCapture,
    onBattleWin,
    onTowerWin,
    tileHTML,
    openModal,
    renderGeneLabHTML,
    wireGeneLabEvents,
  };
})(window);
