(function (global) {
  'use strict';

  let ctx = global;
  let activeTab = 'lobby'; // 'lobby' | 'room' | 'armory'
  let lobbyData = null;
  let currentRoom = null;
  let autoLoopTimer = null;
  let autoRunning = false;
  let forceGuardNext = false;
  let revivesLeft = 2;
  let myPartyHp = []; // local HP tracker during a co-op battle session
  let myPartyIdx = 0;
  let wsLobbyChan = null;
  let wsRoomChan = null;
  let pollTimer = null;
  let expiryTimer = null;
  let serverTimeOffset = 0;
  let editingMovesFor = null;

  let lobbyFilter = 'today'; // 'today' | 'kanto' | 'johto' | 'hoenn' | 'sinnoh' | 'unova' | 'kalos' | 'all'
  let armoryFilter = 'owned'; // 'owned' | 'kanto' | 'johto' | 'hoenn' | 'sinnoh' | 'unova' | 'kalos'
  let showCalendar = false;

  const CAT = global.COOP_CATALOG || {};
  const COOP_BOSSES = CAT.BOSSES || {
    145: { id: 145, tier: 'A', subTier: 'sub', region: 'kanto', day: 1, resonance: 'day', name: '闪电鸟', en: 'Zapdos', shardName: '闪电鸟雷羽', maxHp: 45000, maxPlayers: 6, ctMax: 3, rpCost: 2, types: ['electric', 'flying'], weakTypes: ['ice', 'rock'], geneTypes: ['electric', 'flying', 'steel'], burstName: '雷鸣风暴', defaultNature: 'timid', defaultMoves: ['thunderbolt', 'hurricane', 'roost', 'heat-wave'] },
    144: { id: 144, tier: 'A', subTier: 'sub', region: 'kanto', day: 3, resonance: 'night', name: '急冻鸟', en: 'Articuno', shardName: '急冻鸟霜羽', maxHp: 48000, maxPlayers: 6, ctMax: 3, rpCost: 2, types: ['ice', 'flying'], weakTypes: ['rock', 'fire', 'electric', 'steel'], geneTypes: ['ice', 'flying', 'water'], burstName: '绝对零度风暴', defaultNature: 'modest', defaultMoves: ['blizzard', 'hurricane', 'roost', 'freeze-dry'] },
    146: { id: 146, tier: 'A', subTier: 'sub', region: 'kanto', day: 2, resonance: 'day', name: '火焰鸟', en: 'Moltres', shardName: '火焰鸟炎羽', maxHp: 50000, maxPlayers: 6, ctMax: 3, rpCost: 2, types: ['fire', 'flying'], weakTypes: ['rock', 'water', 'electric'], geneTypes: ['fire', 'flying', 'ground'], burstName: '烈焰焚空', defaultNature: 'modest', defaultMoves: ['fire-blast', 'hurricane', 'roost', 'solar-beam'] },
    150: { id: 150, tier: 'S', subTier: 'box', region: 'kanto', day: 5, resonance: 'night', name: '超梦', en: 'Mewtwo', shardName: '超梦基因碎片', maxHp: 90000, maxPlayers: 8, ctMax: 2, rpCost: 3, types: ['psychic'], weakTypes: ['bug', 'ghost', 'dark'], geneTypes: ['psychic', 'fighting', 'dark'], burstName: '精神击破·超载', defaultNature: 'timid', defaultMoves: ['psystrike', 'aura-sphere', 'ice-beam', 'recover'] },
    151: { id: 151, tier: 'S', subTier: 'myth', region: 'kanto', day: 4, resonance: 'day', name: '梦幻', en: 'Mew', shardName: '梦幻起源样本', maxHp: 95000, maxPlayers: 8, ctMax: 2, rpCost: 3, types: ['psychic'], weakTypes: ['bug', 'ghost', 'dark'], geneTypes: ['psychic', 'fairy', 'normal'], burstName: '起源超新星', defaultNature: 'timid', defaultMoves: ['psychic', 'dazzling-gleam', 'aura-sphere', 'recover'] },
  };
  const ALL_BOSS_IDS = CAT.ALL_BOSS_IDS || Object.keys(COOP_BOSSES).map(Number);
  const KANTO_BOSS_IDS = [145, 144, 146, 150, 151];
  const REGION_LABELS = {
    kanto: '关都', johto: '城都', hoenn: '丰缘', sinnoh: '神奥', unova: '合众', kalos: '卡洛斯',
  };
  const SUBTIER_LABELS = { sub: '二级神', box: '一级神', myth: '幻兽' };

  const ARMORY_RULES = {
    A: {
      unlockShards: 15, rank2Shards: 20, rank3Shards: 30,
      baseDurationMs: 48 * 3600_000, rank3DurationMs: 72 * 3600_000,
      rentCoins: 20, rentShards: 2, rentCoinsDiscount: 14, rentShardsDiscount: 1,
      maxConcurrent: 1,
    },
    S: {
      unlockShards: 25, rank2Shards: 30, rank3Shards: 45,
      baseDurationMs: 24 * 3600_000, rank3DurationMs: 36 * 3600_000,
      rentCoins: 40, rentShards: 3, rentCoinsDiscount: 28, rentShardsDiscount: 2,
      maxConcurrent: 1,
    },
  };

  const NATURE_CHIPS = [
    { key: 'adamant', label: '固执 (+攻/-特攻)' },
    { key: 'jolly',   label: '爽朗 (+速/-特攻)' },
    { key: 'modest',  label: '内敛 (+特攻/-攻)' },
    { key: 'timid',   label: '胆小 (+速/-攻)' },
    { key: 'bold',    label: '大胆 (+防/-攻)' },
    { key: 'calm',    label: '温和 (+特防/-攻)' },
    { key: 'impish',  label: '淘气 (+防/-特攻)' },
    { key: 'careful', label: '慎重 (+特防/-特攻)' },
    { key: 'serious', label: '认真 (均衡)' },
  ];

  const DEBUFF_LABELS = {
    burn: '🔥 灼伤 (-25%物攻)',
    para: '⚡ 麻痹 (20%跳过)',
    poison: '☠ 剧毒 (共享跳伤)',
    seed: '🌱 寄生 (共享跳伤)',
    atkDown: '⚔ 降攻',
    defDown: '🛡 破防 (+18%/层)',
    weather: '🌦 场地天气',
  };

  const MOVE_TO_DEBUFF = {
    'will-o-wisp': 'burn', 'sacred-fire': 'burn', 'scald': 'burn',
    'thunder-wave': 'para', 'glare': 'para', 'stun-spore': 'para', 'nuzzle': 'para',
    'toxic': 'poison', 'poison-powder': 'poison',
    'leech-seed': 'seed',
    'screech': 'defDown', 'fake-tears': 'defDown', 'acid-spray': 'defDown', 'metal-sound': 'defDown', 'leer': 'defDown', 'tail-whip': 'defDown', 'crunch': 'defDown', 'shadow-ball': 'defDown', 'psychic': 'defDown',
    'charm': 'atkDown', 'parting-shot': 'atkDown', 'growl': 'atkDown', 'feather-dance': 'atkDown',
    'rain-dance': 'weather', 'sunny-day': 'weather', 'sandstorm': 'weather', 'hail': 'weather', 'snowscape': 'weather',
  };

  const DELAY_MOVES = new Set(['thunder-wave', 'glare', 'sleep-powder', 'spore', 'hypnosis', 'yawn', 'dark-void', 'air-slash', 'iron-head', 'rock-slide', 'fake-out', 'bite']);
  const PROTECT_MOVES = new Set(['protect', 'detect', 'spiky-shield', 'kings-shield', 'baneful-bunker', 'obstruct', 'silk-trap', 'endure']);

  function nowMs() { return Date.now() + serverTimeOffset; }

  const COOP_HUB_TRIAL_BOSS = 150; // Must unlock & defeat Mewtwo in Solo Trial to unlock Co-op Raid hub
  const COOP_HOST_PREREQS = CAT.HOST_PREREQS || {
    150: [144, 145, 146],
    151: [150],
  };

  function currentSchedule() {
    if (lobbyData?.schedule) return lobbyData.schedule;
    return CAT.getSchedule ? CAT.getSchedule(nowMs()) : {
      isWeekend: false, mode: 'weekday', icon: '⚡', title: '今日共斗池', desc: '',
      activeBossIds: KANTO_BOSS_IDS, perks: { honorMult: 1, extraGene: 0, rpDiscount: 0, dailyHostCap: 2 },
      resonancePhase: 'day', resonanceLabel: '☀️ 白昼共鸣',
    };
  }
  function getPassItems() {
    return ctx.Game?.itemCount ? ctx.Game.itemCount('coop-pass') : (ctx.Game?.S?.items?.['coop-pass'] || 0);
  }

  function S() {
    const g = ctx.Game?.S;
    if (!g) return null;
    g.raidUnlocks ||= {};
    g.raidHostClears ||= {};
    g.raidShards ||= {};
    g.raidBeacons ||= {};
    g.rocketArmory ||= {};
    g.raidRp ||= { val: 10, at: Date.now() };
    return g;
  }

  function isSoloTrialBoss(speciesId) { return !!COOP_BOSSES[+speciesId]; }
  function isHubUnlocked() { return !!S()?.raidUnlocks?.[String(COOP_HUB_TRIAL_BOSS)]; }
  function isUnlocked(speciesId) { return !!S()?.raidUnlocks?.[String(+speciesId)]; }
  function hasHostClear(speciesId) {
    const k = String(+speciesId);
    return !!(S()?.raidHostClears?.[k] || lobbyData?.hostClears?.[k]);
  }
  function coopPrereqStatus(speciesId) {
    const id = +speciesId;
    const hubOk = isHubUnlocked();
    const trialOk = isUnlocked(id);
    const reqs = COOP_HOST_PREREQS[id] || [];
    const missingHostIds = reqs.filter(r => !hasHostClear(r));
    if (!hubOk) {
      return { ok: false, hubOk: false, trialOk, missingHostIds, lockMsg: '🔒 需先单机击败超梦解锁围剿' };
    }
    if (!trialOk) {
      return { ok: false, hubOk: true, trialOk: false, missingHostIds, lockMsg: '🔒 需先通过本机单机试炼解锁' };
    }
    if (missingHostIds.length) {
      const names = missingHostIds.map(r => COOP_BOSSES[r]?.name || `#${r}`).join('、');
      return { ok: false, hubOk: true, trialOk: true, missingHostIds, lockMsg: `🔒 需主动自发击败【${names}】共斗（救援参与不算）` };
    }
    return { ok: true, hubOk: true, trialOk: true, missingHostIds: [], lockMsg: '' };
  }
  function getShards(speciesId) { return S()?.raidShards?.[String(+speciesId)] || 0; }
  function getBeacons(speciesId) { return S()?.raidBeacons?.[String(+speciesId)] || 0; }

  // ── Rescue Points (RP: max 10 natural regen, +1 per 15min, tonics up to 20) ──
  function getRp() {
    const st = S();
    if (!st) return 10;
    const rp = st.raidRp || (st.raidRp = { val: 10, at: Date.now() });
    const now = Date.now();
    if (rp.val < 10) {
      const gained = Math.floor((now - (rp.at || now)) / (15 * 60_000));
      if (gained > 0) {
        rp.val = Math.min(10, rp.val + gained);
        rp.at = (rp.at || now) + gained * 15 * 60_000;
      }
    } else {
      rp.at = now;
    }
    return rp.val;
  }

  function addRp(n) {
    const st = S();
    if (!st) return 0;
    const cur = getRp();
    st.raidRp.val = Math.min(20, cur + Math.max(0, Math.floor(+n || 0)));
    st.raidRp.at = Date.now();
    ctx.Game?.save?.();
    return st.raidRp.val;
  }

  function spendRp(cost) {
    const st = S();
    if (!st) return false;
    const cur = getRp();
    if (cur < cost) return false;
    st.raidRp.val = cur - cost;
    if (cur >= 10 && st.raidRp.val < 10) st.raidRp.at = Date.now();
    ctx.Game?.save?.();
    return true;
  }

  // ── RPC helper (uses Cloud client or direct local backend fetch) ──
  async function callRpc(fn, params = {}) {
    try {
      if (ctx.Cloud?.rpc) {
        const res = await ctx.Cloud.rpc(fn, params);
        if (res?.data?.now) serverTimeOffset = res.data.now - Date.now();
        return res?.error ? { error: res.error.message || 'rpc_error' } : (res?.data || res);
      }
      // Fallback: direct fetch to local backend with current session token if available
      let token = null;
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && /auth-token/i.test(k)) {
            const parsed = JSON.parse(localStorage.getItem(k) || '{}');
            if (parsed?.access_token) { token = parsed.access_token; break; }
          }
        }
      } catch {}
      const headers = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      const r = await fetch(`/rest/v1/rpc/${fn}`, {
        method: 'POST', headers, body: JSON.stringify(params || {}),
      });
      const data = await r.json().catch(() => ({ error: 'bad_json' }));
      if (data?.now) serverTimeOffset = data.now - Date.now();
      return data;
    } catch (e) {
      return { error: 'network_error', msg: e?.message || '网络异常' };
    }
  }

  // ── Solo Trial Integration ───────────────────────────────────────────────
  function onSoloTrialClear(zoneId, foeId) {
    const id = +(foeId || zoneId);
    const boss = COOP_BOSSES[id];
    const st = S();
    if (!boss || !st) return null;

    // 1. Permanently light up `seen` Pokédex (counts toward Kanto 150 Seen -> Johto unlock!)
    st.seen ||= {};
    if (!st.seen[id]) {
      st.seen[id] = 1;
      ctx.ROCKET_MARKET?.onNewSeen?.(id);
    }

    const firstClear = !st.raidUnlocks[String(id)];
    st.raidUnlocks[String(id)] = true;

    let coins = 0;
    let beacons = 0;
    if (firstClear) {
      beacons = 1;
      coins = boss.tier === 'S' ? 50 : 25;
      st.raidBeacons[String(id)] = (st.raidBeacons[String(id)] || 0) + beacons;
      ctx.ROCKET_MARKET?.grant?.(coins);
    } else {
      coins = boss.tier === 'S' ? 8 : 5;
      ctx.ROCKET_MARKET?.grant?.(coins);
    }

    ctx.Game?.save?.();
    ctx.Cloud?.touch?.();
    // Sync unlock to server immediately for authoritative Co-op gate
    callRpc('coop_record_trial', { boss_id: id }).catch(() => {});

    if (firstClear) {
      ctx.UI?.toast?.(
        `⚡ 单机试炼首通！已点亮 ${boss.name} 图鉴并解锁「联机共斗」，获得自发信标 ×1 与 荣誉币 +${coins}！`,
        ctx.UI?.monSrc?.(id, false),
        'reward'
      );
    } else {
      ctx.UI?.toast?.(
        `✓ 再次压制 ${boss.name} 单机试炼！获得荣誉币 +${coins}（前往「围剿」收集 ${boss.shardName}）。`,
        ctx.UI?.monSrc?.(id, false),
        'reward'
      );
    }
    return { firstClear, bossId: id, coins, beacons };
  }

  // ── Lv.100 Rocket Armory & Mode-3 Timed Lease System ─────────────────────
  function isLeased(mon) { return !!(mon && mon.lease); }

  function hasLeasedInTeam() {
    const Game = ctx.Game;
    const st = S();
    if (!Game || !st) return false;
    const teamUids = Game.activeTeam ? Game.activeTeam() : (st.team || []);
    return teamUids.some(u => isLeased(Game.getMon ? Game.getMon(u) : (st.mons || []).find(m => m.uid === u)));
  }

  function safeBackfillTeam(st) {
    if (!st || !Array.isArray(st.team)) return;
    if (st.team.length > 0) return;
    const nonLeased = (st.mons || [])
      .filter(m => m && !m.lease)
      .sort((a, b) => (b.level || 1) - (a.level || 1));
    if (nonLeased[0]) st.team.push(nonLeased[0].uid);
  }

  function removeLeasedMonFromRoster(st, monUid) {
    if (!st || !monUid) return;
    // Safely return any equipped Held Item to the player's bag before removing the leased mon!
    const target = (st.mons || []).find(m => m && m.uid === monUid);
    if (target?.held) {
      if (ctx.HELD_ITEMS?.addToBag) ctx.HELD_ITEMS.addToBag(target.held, 1);
      else {
        st.items ||= {};
        const k = `held-${target.held}`;
        st.items[k] = (st.items[k] || 0) + 1;
      }
      target.held = null;
    }
    st.mons = (st.mons || []).filter(m => m && m.uid !== monUid);
    if (Array.isArray(st.team)) st.team = st.team.filter(u => u !== monUid);
    if (Array.isArray(st.road)) st.road = st.road.filter(u => u !== monUid);
    if (st.buddy?.uid === monUid) st.buddy = null;
    if (st.eventTeams) {
      for (const k of Object.keys(st.eventTeams)) {
        if (Array.isArray(st.eventTeams[k])) st.eventTeams[k] = st.eventTeams[k].filter(u => u !== monUid);
      }
    }
    safeBackfillTeam(st);
  }

  function purgeExpiredLeases(now = nowMs()) {
    const st = S();
    if (!st || !Array.isArray(st.mons)) return [];
    const expired = st.mons.filter(m => m?.lease && now >= (m.lease.expiresAt || 0));
    if (!expired.length) return [];
    for (const m of expired) {
      removeLeasedMonFromRoster(st, m.uid);
      const boss = COOP_BOSSES[m.id];
      const nm = boss?.name || ctx.Game?.DEX?.[m.id]?.name || `#${m.id}`;
      ctx.UI?.toast?.(`🛸 ${nm} 租期已满，已安全归还火箭队总部实验舱（权限与配招永久保留）。`, ctx.UI?.monSrc?.(m.id, false), 'info');
    }
    ctx.Game?.save?.();
    ctx.App?.refresh?.();
    return expired;
  }

  function activeLeases(now = nowMs()) {
    purgeExpiredLeases(now);
    const st = S();
    const list = (st?.mons || []).filter(m => m && m.lease);
    return {
      S: list.find(m => m.lease.tier === 'S') || null,
      A: list.find(m => m.lease.tier === 'A') || null,
      list,
    };
  }

  function getArmoryEntry(bossId) {
    return S()?.rocketArmory?.[String(+bossId)] || null;
  }

  function unlockArmory(bossId) {
    const id = +bossId;
    const boss = COOP_BOSSES[id];
    const st = S();
    if (!boss || !st) return { ok: false, error: 'invalid_boss' };
    if (st.rocketArmory[String(id)]?.rank >= 1) return { ok: false, error: 'already_unlocked' };
    const rules = ARMORY_RULES[boss.tier];
    const have = getShards(id);
    if (have < rules.unlockShards) {
      return { ok: false, error: 'not_enough_shards', need: rules.unlockShards, have };
    }
    st.raidShards[String(id)] = have - rules.unlockShards;
    const learnable = getBossLearnPool(id);
    const initMoves = boss.defaultMoves.filter(m => learnable.includes(m));
    const fallbackMoves = initMoves.length ? initMoves.slice(0, 4) : learnable.slice(0, 4);
    st.rocketArmory[String(id)] = {
      rank: 1,
      moves: fallbackMoves,
      natureChip: boss.defaultNature || 'serious',
      freeRent: true,
      clears: 0,
    };
    // Permanently register `caught` Pokédex!
    if (ctx.Game?.registerDex) {
      ctx.Game.registerDex(id, false, boss.region || 'kanto');
    } else {
      st.dex ||= {};
      st.dex[id] = st.dex[id] || { caught: 1, firstAt: Date.now() };
      st.seen ||= {};
      st.seen[id] = 1;
    }
    ctx.Game?.save?.();
    ctx.Cloud?.touch?.();
    ctx.UI?.toast?.(`🧪 研发建档成功！已永久点亮 ${boss.name} 图鉴并解锁 Lv.100 租赁资格（附赠 1 次免费首租）！`, ctx.UI?.monSrc?.(id, false), 'reward');
    ctx.App?.refresh?.();
    render();
    return { ok: true, entry: st.rocketArmory[String(id)] };
  }

  function upgradeArmory(bossId) {
    const id = +bossId;
    const boss = COOP_BOSSES[id];
    const st = S();
    if (!boss || !st) return { ok: false, error: 'invalid_boss' };
    const entry = st.rocketArmory[String(id)];
    if (!entry || !entry.rank) return { ok: false, error: 'not_unlocked' };
    if (entry.rank >= 3) return { ok: false, error: 'max_rank' };
    const rules = ARMORY_RULES[boss.tier];
    const need = entry.rank === 1 ? rules.rank2Shards : rules.rank3Shards;
    const have = getShards(id);
    if (have < need) return { ok: false, error: 'not_enough_shards', need, have };

    st.raidShards[String(id)] = have - need;
    entry.rank += 1;
    // Update active leased mon's rank badge if currently rented
    const cur = (st.mons || []).find(m => m?.lease && m.id === id);
    if (cur) cur.lease.rank = entry.rank;
    ctx.Game?.save?.();
    ctx.Cloud?.touch?.();
    const perk = entry.rank === 2
      ? '解锁自定义 4 技能配招 + 租金 7 折！'
      : '解锁总部免费性格芯片切换 + 租期延长 50% + 干部金色徽章！';
    ctx.UI?.toast?.(`⭐ ${boss.name} 调遣权限晋升至 Lv.${entry.rank}：${perk}`, ctx.UI?.monSrc?.(id, false), 'reward');
    render();
    return { ok: true, rank: entry.rank };
  }

  function getBossLearnPool(bossId) {
    const dex = ctx.Game?.DEX?.[+bossId];
    if (dex?.learnAll?.length) {
      const seen = new Set();
      const out = [];
      for (const item of dex.learnAll) {
        const key = Array.isArray(item) ? item[1] : item;
        if (typeof key === 'string' && key && !seen.has(key)) {
          seen.add(key);
          out.push(key);
        }
      }
      if (out.length) return out;
    }
    return (COOP_BOSSES[+bossId]?.defaultMoves || []).slice();
  }

  function setArmoryMoves(bossId, moves) {
    const id = +bossId;
    const st = S();
    const entry = st?.rocketArmory?.[String(id)];
    if (!entry || entry.rank < 2) return { ok: false, error: 'need_rank_2' };
    const pool = new Set(getBossLearnPool(id));
    const clean = [...new Set((moves || []).filter(k => pool.has(k)))].slice(0, 4);
    if (!clean.length) return { ok: false, error: 'empty_moves' };
    entry.moves = clean;
    const cur = (st.mons || []).find(m => m?.lease && m.id === id);
    if (cur) {
      cur.moves = clean.slice();
      if (ctx.MOVE_LOADOUT?.setLoadout) ctx.MOVE_LOADOUT.setLoadout(cur, clean);
    }
    ctx.Game?.save?.();
    render();
    return { ok: true, moves: clean };
  }

  function setArmoryHiddenAbility(bossId, on) {
    const id = +bossId;
    const st = S();
    const entry = st?.rocketArmory?.[String(id)];
    if (!entry || entry.rank < 3) return { ok: false, error: 'need_rank_3' };
    if (!ctx.ABILITIES?.isHiddenUnlocked?.()) return { ok: false, error: 'need_unova' };
    const spec = ctx.ABILITIES.speciesAbilities(id);
    entry.useHidden = !!on;
    const cur = (st.mons || []).find(m => m?.lease && m.id === id);
    if (cur) {
      cur.ability = entry.useHidden ? spec.hidden : spec.reg[0];
      cur.dreamAura = !!entry.useHidden;
    }
    ctx.Game?.save?.();
    render();
    return { ok: true, useHidden: entry.useHidden, ability: entry.useHidden ? spec.hidden : spec.reg[0] };
  }

  function setArmoryNatureChip(bossId, natureKey) {
    const id = +bossId;
    const st = S();
    const entry = st?.rocketArmory?.[String(id)];
    if (!entry || entry.rank < 3) return { ok: false, error: 'need_rank_3' };
    if (!NATURE_CHIPS.some(n => n.key === natureKey)) return { ok: false, error: 'invalid_nature' };
    entry.natureChip = natureKey;
    const cur = (st.mons || []).find(m => m?.lease && m.id === id);
    if (cur) {
      cur.nature = natureKey;
      // Refresh HP cleanly to match new nature if maxHp changed
      if (ctx.Game?.maxHp) cur.hp = ctx.Game.maxHp(cur);
    }
    ctx.Game?.save?.();
    render();
    return { ok: true, natureChip: natureKey };
  }

  async function rentLegendary(bossId, opts = {}) {
    const id = +bossId;
    const boss = COOP_BOSSES[id];
    const st = S();
    const Game = ctx.Game;
    if (!boss || !st || !Game) return { ok: false, error: 'invalid' };
    const entry = st.rocketArmory[String(id)];
    if (!entry || entry.rank < 1) return { ok: false, error: 'not_unlocked' };

    const leases = activeLeases();
    const existingSame = leases.list.find(m => m.id === id);
    const tierSlot = leases[boss.tier];
    if (tierSlot && !existingSame) {
      const occName = COOP_BOSSES[tierSlot.id]?.name || `#${tierSlot.id}`;
      return {
        ok: false,
        error: 'slot_occupied',
        msg: `Tier ${boss.tier} 租赁槽位正被 ${occName} 占用，请先点击「提前归还」腾出槽位！`,
      };
    }

    const rules = ARMORY_RULES[boss.tier];
    const isFree = !existingSame && !!entry.freeRent;
    const coinCost = isFree ? 0 : (entry.rank >= 2 ? rules.rentCoinsDiscount : rules.rentCoins);
    const shardCost = isFree ? 0 : (entry.rank >= 2 ? rules.rentShardsDiscount : rules.rentShards);

    if (coinCost > 0 && (ctx.ROCKET_MARKET?.tokens?.() || 0) < coinCost) {
      return { ok: false, error: 'not_enough_coins', msg: `火箭队荣誉币不足（需要 ${coinCost} 枚）！` };
    }
    if (shardCost > 0 && getShards(id) < shardCost) {
      return { ok: false, error: 'not_enough_shards', msg: `${boss.shardName}不足（需要 ${shardCost} 片）！` };
    }

    // Request authoritative timestamp from server when online
    let rentedAt = nowMs();
    let durationMs = entry.rank >= 3 ? rules.rank3DurationMs : rules.baseDurationMs;
    let expiresAt = rentedAt + durationMs;
    if (!opts.offline) {
      const srv = await callRpc('lease_issue', { boss_id: id, rank: entry.rank });
      if (srv?.ok && srv.expiresAt) {
        rentedAt = srv.rentedAt;
        expiresAt = srv.expiresAt;
        durationMs = srv.durationMs;
      }
    }

    // Deduct cost
    if (coinCost > 0) ctx.ROCKET_MARKET.spend(coinCost);
    if (shardCost > 0) st.raidShards[String(id)] = getShards(id) - shardCost;
    if (isFree) entry.freeRent = false;

    const chosenNature = entry.rank >= 3 ? (entry.natureChip || boss.defaultNature) : boss.defaultNature;
    const chosenMoves = entry.rank >= 2 && entry.moves?.length ? entry.moves.slice(0, 4) : boss.defaultMoves.slice(0, 4);

    if (existingSame) {
      existingSame.level = 100;
      existingSame.xp = 0;
      existingSame.nature = chosenNature;
      existingSame.moves = chosenMoves;
      existingSame.lease = { tier: boss.tier, rank: entry.rank, rentedAt, expiresAt };
      if (Game.maxHp) existingSame.hp = Game.maxHp(existingSame);
      Game.save?.();
      ctx.App?.refresh?.();
      ctx.UI?.toast?.(`🔋 ${boss.name} (Lv.100) 续租成功！租期已刷新为 ${Math.round(durationMs / 3600_000)} 小时！`, ctx.UI?.monSrc?.(id, false), 'reward');
      render();
      return { ok: true, mon: existingSame, renewed: true };
    }

    // Create Lv.100 full-strength Leased Legendary instance
    const mon = Game.makeMon ? Game.makeMon(id, 100, { shiny: false }) : {
      uid: Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
      id, level: 100, xp: 0, shiny: false,
    };
    mon.level = 100;
    mon.xp = 0;
    mon.shiny = false;
    mon.nature = chosenNature;
    mon.moves = chosenMoves;
    if (entry.rank >= 3 && entry.useHidden && ctx.ABILITIES?.isHiddenUnlocked?.()) {
      const spec = ctx.ABILITIES.speciesAbilities(id);
      mon.ability = spec.hidden;
      mon.dreamAura = true;
    }
    mon.where = '火箭队总部租赁舱';
    mon.reg = boss.region || 'kanto';
    mon.lease = { tier: boss.tier, rank: entry.rank, rentedAt, expiresAt };
    if (Game.maxHp) mon.hp = Game.maxHp(mon);

    st.mons ||= [];
    st.mons.push(mon);
    if (Array.isArray(st.team) && st.team.length < 6) {
      st.team.push(mon.uid);
    }
    Game.save?.();
    ctx.Cloud?.touch?.();
    ctx.App?.refresh?.();
    ctx.UI?.toast?.(
      `🚀 已从总部实验舱调遣 ${boss.name} (Lv.100)！租期 ${Math.round(durationMs / 3600_000)} 小时（不可用于本机单机试炼）。`,
      ctx.UI?.monSrc?.(id, false),
      'reward'
    );
    render();
    return { ok: true, mon, renewed: false };
  }

  function returnLegendary(bossId) {
    const id = +bossId;
    const st = S();
    if (!st) return { ok: false, error: 'no_save' };
    const mon = (st.mons || []).find(m => m?.lease && m.id === id);
    if (!mon) return { ok: false, error: 'not_rented' };
    removeLeasedMonFromRoster(st, mon.uid);
    ctx.Game?.save?.();
    ctx.Cloud?.touch?.();
    ctx.App?.refresh?.();
    const nm = COOP_BOSSES[id]?.name || `#${id}`;
    ctx.UI?.toast?.(`🛸 已提前归还 ${nm} 至火箭队总部实验舱，对应租赁槽位已释放。`, ctx.UI?.monSrc?.(id, false), 'info');
    render();
    return { ok: true };
  }

  function formatLeft(expiresAt) {
    const ms = Math.max(0, (expiresAt || 0) - nowMs());
    const h = Math.floor(ms / 3600_000);
    const m = Math.floor((ms % 3600_000) / 60_000);
    return h > 0 ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`;
  }

  // ── GBF Co-op Auto-Battle Runner (Personal Turn x Authoritative Server Boss) ──
  function initLocalParty() {
    const Game = ctx.Game;
    const st = S();
    if (!Game || !st) { myPartyHp = []; myPartyIdx = 0; return; }
    const teamUids = Game.activeTeam ? Game.activeTeam() : (st.team || []);
    myPartyHp = teamUids.map(u => {
      const m = Game.getMon ? Game.getMon(u) : (st.mons || []).find(x => x.uid === u);
      if (!m) return null;
      const maxHp = Game.maxHp ? Game.maxHp(m) : 300;
      return { uid: m.uid, mon: m, hp: maxHp, maxHp };
    }).filter(Boolean);
    myPartyIdx = 0;
    revivesLeft = 2;
  }

  function currentAlly() {
    if (!myPartyHp.length) initLocalParty();
    while (myPartyIdx < myPartyHp.length && myPartyHp[myPartyIdx].hp <= 0) myPartyIdx++;
    return myPartyHp[myPartyIdx] || null;
  }

  function pickCoopMove(allyMon, room) {
    const Game = ctx.Game;
    const boss = COOP_BOSSES[room.bossId];
    const learn = Game?.learnOf ? Game.learnOf(allyMon) : (allyMon.moves || ['tackle']);
    const moves = (learn && learn.length) ? learn : ['tackle'];

    const myUid = ctx.Cloud?.user?.id;
    const me = (room.players || []).find(p => p.uid === myUid);
    const ctFull = ((me?.ct || 0) + 1) >= (room.ctMax || 3);

    // 1. Manual guard or AI co-op awareness: Protect on full CT!
    if (forceGuardNext) {
      forceGuardNext = false;
      return { key: 'protect', name: '守住', guard: true, damage: 0, superEffective: false, debuff: null, delay: false };
    }
    if (ctFull) {
      const prot = moves.find(k => PROTECT_MOVES.has(k));
      if (prot) {
        return { key: prot, name: ctx.MOVES?.[prot]?.name || prot, guard: true, damage: 0, superEffective: false, debuff: null, delay: false };
      }
    }

    // Score each move using Co-op tactical heuristics (Shield > Missing Shared Debuff > Best Effective DPS)
    let best = null;
    let bestScore = -1;
    const stats = Game?.monStats ? Game.monStats(allyMon) : { atk: 120, spa: 120, spe: 100 };
    const lv = allyMon.level || 50;

    for (const k of moves) {
      const mv = ctx.MOVES?.[k] || { name: k, type: 'normal', cat: 'phys', power: 50 };
      const debuffKey = MOVE_TO_DEBUFF[k] || null;
      const isDelay = DELAY_MOVES.has(k);
      const isProt = PROTECT_MOVES.has(k);
      if (isProt) continue;

      let eff = 1;
      if (ctx.Adventure?.effectiveness && mv.type) {
        eff = ctx.Adventure.effectiveness(mv.type, boss.types);
      } else if (boss.weakTypes.includes(mv.type)) {
        eff = 2;
      }
      const isSE = eff > 1 && (mv.power || 0) > 0;
      const stab = (Game?.DEX?.[allyMon.id]?.types || []).includes(mv.type) ? 1.5 : 1;
      const off = mv.cat === 'spec' ? stats.spa : stats.atk;
      const pwr = mv.power || 0;
      const estDmg = pwr > 0 ? Math.round(((2 * lv / 5 + 2) * pwr * (off / 115) / 50 + 2) * stab * eff * 6.5) : 0;

      let score = estDmg;
      // 50% V2 Shield awareness: heavily favor super-effective or debuff moves!
      if (room.shield) {
        if (isSE) score += 2500;
        if (debuffKey && !room.debuffs?.[debuffKey]) score += 2200;
      }
      // Shared Debuff awareness: apply missing burn / defDown / para / seed / poison
      if (debuffKey && (!room.debuffs?.[debuffKey] || (debuffKey === 'defDown' && (room.debuffs.defDown.stacks || 1) < 2))) {
        score += 1800;
      }
      if (isDelay && (me?.ct || 0) >= (room.ctMax || 3) - 1) {
        score += 1200;
      }
      if (score > bestScore) {
        bestScore = score;
        best = {
          key: k,
          name: mv.name || k,
          guard: false,
          damage: estDmg,
          superEffective: isSE,
          debuff: debuffKey,
          delay: isDelay,
        };
      }
    }
    return best || { key: 'tackle', name: '撞击', guard: false, damage: 450, superEffective: false, debuff: null, delay: false };
  }

  async function runOneCoopTurn() {
    if (!currentRoom || currentRoom.status !== 'active') {
      stopAutoLoop();
      return;
    }
    const ally = currentAlly();
    if (!ally) {
      stopAutoLoop();
      ctx.UI?.toast?.('队伍已全员重伤！请点击「火箭队全复药」重返战线，或等待队友完成讨伐。', null, 'info');
      render();
      return;
    }

    const chosen = pickCoopMove(ally.mon, currentRoom);
    const res = await callRpc('coop_turn', {
      room_id: currentRoom.id,
      damage: chosen.damage,
      move_name: chosen.name,
      super_effective: chosen.superEffective,
      debuff: chosen.debuff,
      delay: chosen.delay,
      guard: chosen.guard,
    });
    if (res?.room) currentRoom = res.room;
    if (res?.turnResult?.bossAction) {
      const ba = res.turnResult.bossAction;
      const bossBase = COOP_BOSSES[currentRoom.bossId]?.tier === 'S' ? 88 : 65;
      const taken = Math.round(bossBase * (ba.dmgMult ?? 1));
      ally.hp = Math.max(0, ally.hp - taken);
    }
    if (res?.turnResult?.omen) {
      ctx.UI?.toast?.(`⚠ ${res.turnResult.omen.title}：${res.turnResult.omen.desc}`, null, 'info');
    }
    if (res?.turnResult?.victory || currentRoom.status !== 'active') {
      stopAutoLoop();
    }
    render();
  }

  function startAutoLoop() {
    if (autoRunning) return;
    autoRunning = true;
    if (!myPartyHp.length) initLocalParty();
    autoLoopTimer = setInterval(() => {
      if (!autoRunning || !currentRoom || currentRoom.status !== 'active') {
        stopAutoLoop();
        return;
      }
      runOneCoopTurn();
    }, 1800);
    render();
  }

  function stopAutoLoop() {
    autoRunning = false;
    if (autoLoopTimer) { clearInterval(autoLoopTimer); autoLoopTimer = null; }
  }

  function useRaidRevive() {
    if (revivesLeft <= 0) return;
    revivesLeft--;
    for (const slot of myPartyHp) slot.hp = slot.maxHp;
    myPartyIdx = 0;
    ctx.UI?.toast?.(`💊 火箭队全复药生效！全队恢复满血重返战线（本场剩余 ${revivesLeft} 次）。`, null, 'reward');
    render();
  }

  // ── Room Actions (Host / Join / Claim / NPC Backup) ──────────────────────
  async function refreshLobby() {
    const res = await callRpc('coop_lobby', {});
    if (res && !res.error) {
      lobbyData = res;
      const st = S();
      if (st && res.hostClears) {
        Object.assign(st.raidHostClears, res.hostClears);
      }
    }
    render();
    return lobbyData;
  }

  async function hostRoom(bossId, isPrivate = false, usePass = false) {
    const id = +bossId;
    const boss = COOP_BOSSES[id];
    const st = S();
    if (!boss || !st) return;
    const pre = coopPrereqStatus(id);
    if (!pre.ok) {
      ctx.UI?.toast?.(pre.lockMsg, null, 'error');
      return;
    }
    if (getBeacons(id) <= 0) {
      ctx.UI?.toast?.(`自发信标不足！请前往「黑市 → 共斗物资」使用火箭队荣誉币兑换 ${boss.name} 自发信标。`, null, 'error');
      return;
    }
    // Sync trial unlocks (including Mewtwo hub unlock) first
    if (isUnlocked(COOP_HUB_TRIAL_BOSS)) await callRpc('coop_record_trial', { boss_id: COOP_HUB_TRIAL_BOSS });
    await callRpc('coop_record_trial', { boss_id: id });
    const res = await callRpc('coop_create', { boss_id: id, is_private: !!isPrivate, use_pass: !!usePass });
    if (res?.error) {
      ctx.UI?.toast?.(res.msg || `开房失败：${res.error}`, null, 'error');
      return;
    }
    st.raidBeacons[String(id)] = Math.max(0, getBeacons(id) - 1);
    if (res.passSource === 'item' && ctx.Game?.addItem) {
      ctx.Game.addItem('coop-pass', -1);
    }
    if (lobbyData && typeof res.freePassesLeft === 'number') {
      lobbyData.freePassesLeft = res.freePassesLeft;
    }
    ctx.Game?.save?.();
    if (res.passSource === 'free') {
      ctx.UI?.toast?.(`🎫 已消耗 1 次本周免费跨日特许令强开 ${boss.name}（剩余 ${res.freePassesLeft}/${lobbyData?.weeklyFreePasses || 2}）！`, null, 'info');
    } else if (res.passSource === 'item') {
      ctx.UI?.toast?.(`🎫 已消耗背包「跨日特许令」×1 强开 ${boss.name}！`, null, 'info');
    }
    enterRoom(res.room);
  }

  async function joinRoom({ roomId, code, bossId }) {
    const id = bossId ? +bossId : null;
    if (id) {
      const pre = coopPrereqStatus(id);
      if (!pre.ok) {
        ctx.UI?.toast?.(pre.lockMsg, null, 'error');
        return;
      }
    } else if (!isHubUnlocked()) {
      ctx.UI?.toast?.('🔒 需先单机击败超梦解锁围剿！', null, 'error');
      return;
    }
    const sched = currentSchedule();
    const needRp = id ? (CAT.effectiveRpCost ? CAT.effectiveRpCost(id, sched) : (COOP_BOSSES[id]?.rpCost || 2)) : 1;
    if (getRp() < needRp) {
      ctx.UI?.toast?.(`救援点数 (RP) 不足（需要 ${needRp} RP），可在黑市兑换救援回复剂。`, null, 'error');
      return;
    }
    // Sync all local trial unlocks before joining
    for (const [k, v] of Object.entries(S()?.raidUnlocks || {})) {
      if (v) await callRpc('coop_record_trial', { boss_id: +k });
    }
    const res = await callRpc('coop_join', { room_id: roomId || undefined, code: code || undefined });
    if (res?.error) {
      ctx.UI?.toast?.(res.msg || `加入失败：${res.error}`, null, 'error');
      return;
    }
    if (!res.alreadyIn) {
      const actualCost = CAT.effectiveRpCost ? CAT.effectiveRpCost(res.room.bossId, sched) : (COOP_BOSSES[res.room.bossId]?.rpCost || 2);
      spendRp(actualCost);
    }
    enterRoom(res.room);
  }

  function enterRoom(room) {
    stopAutoLoop();
    currentRoom = room;
    activeTab = 'room';
    initLocalParty();
    subscribeRoomWs(room.id);
    render();
  }

  async function callNpcBackup() {
    if (!currentRoom) return;
    const res = await callRpc('coop_npc_backup', { room_id: currentRoom.id });
    if (res?.error) {
      const sec = res.waitMs ? Math.ceil(res.waitMs / 1000) : 0;
      ctx.UI?.toast?.(sec ? `请再等待 ${sec} 秒后方可呼叫火箭队干员增援。` : (res.msg || res.error), null, 'info');
      return;
    }
    if (res.room) currentRoom = res.room;
    ctx.UI?.toast?.('🚁 火箭队干员小队已抵达火力支援（不抢占 MVP 红箱）！', null, 'reward');
    render();
  }

  async function claimRoomReward(roomId) {
    const rid = roomId || currentRoom?.id;
    if (!rid) return null;
    const res = await callRpc('coop_claim', { room_id: rid });
    if (res?.error) {
      ctx.UI?.toast?.(res.error === 'already_claimed' ? '该场宝箱已领取过了。' : `领取失败：${res.error}`, null, 'info');
      return null;
    }
    const rw = res.reward;
    const st = S();
    if (rw?.qualified && st) {
      if (res.hostClears) Object.assign(st.raidHostClears, res.hostClears);
      if (rw.honorCoins > 0) ctx.ROCKET_MARKET?.grant?.(rw.honorCoins);
      if (rw.shardQty > 0) st.raidShards[String(rw.shardId)] = getShards(rw.shardId) + rw.shardQty;
      if (rw.money > 0) ctx.Game?.earn?.(rw.money);
      for (const it of (rw.items || [])) {
        // Double-guard invariant on client too: never mints / never mega stones
        if (/^mint-|^mega-|mega-stone/i.test(it.id)) continue;
        ctx.Game?.addItem?.(it.id, it.qty);
      }
      ctx.Game?.save?.();
      ctx.Cloud?.touch?.();
      ctx.UI?.toast?.(
        `🎁 共斗宝箱领取完成：荣誉币 +${rw.honorCoins}，${rw.shardName} +${rw.shardQty}！`,
        'assets/items/rocket-token.svg',
        'reward'
      );
    }
    if (currentRoom && currentRoom.id === rid) currentRoom.myClaimed = true;
    await refreshLobby();
    ctx.App?.refresh?.();
    return rw;
  }

  // ── WebSocket realtime subscriptions (via Cloud.channel if available) ───
  function subscribeLobbyWs() {
    if (wsLobbyChan || !ctx.Cloud?.channel) return;
    try {
      wsLobbyChan = ctx.Cloud.channel('raid:lobby');
      wsLobbyChan?.on?.('broadcast', { event: 'room_open' }, () => refreshLobby());
      wsLobbyChan?.on?.('broadcast', { event: 'room_update' }, () => refreshLobby());
      wsLobbyChan?.on?.('broadcast', { event: 'room_close' }, () => refreshLobby());
      wsLobbyChan?.subscribe?.();
    } catch {}
  }

  function subscribeRoomWs(roomId) {
    if (wsRoomChan?.unsubscribe) { try { wsRoomChan.unsubscribe(); } catch {} wsRoomChan = null; }
    if (!ctx.Cloud?.channel || !roomId) return;
    try {
      wsRoomChan = ctx.Cloud.channel(`raid:room:${roomId}`);
      wsRoomChan?.on?.('broadcast', { event: 'state' }, msg => {
        const snap = msg?.payload;
        if (snap && snap.id === currentRoom?.id) {
          currentRoom = { ...currentRoom, ...snap };
          if (currentRoom.status !== 'active') stopAutoLoop();
          render();
        }
      });
      wsRoomChan?.subscribe?.();
    } catch {}
  }

  // ── UI Renderer (#coop-root) ─────────────────────────────────────────────
  function esc(s) { return ctx.UI?.esc ? ctx.UI.esc(s) : String(s ?? ''); }

  function renderCalendarBox(sched) {
    if (!showCalendar) return '';
    const pools = CAT.WEEKDAY_POOLS || {};
    const themes = CAT.WEEKEND_THEMES || [];
    const dayRows = [1, 2, 3, 4, 5].map(d => {
      const p = pools[d];
      const ids = ALL_BOSS_IDS.filter(id => COOP_BOSSES[id]?.day === d);
      const isToday = !sched.isWeekend && sched.dow === d;
      return `<div class="cp-cal-row ${isToday ? 'cur' : ''}">
        <b>${p?.icon || ''} ${p?.label || ''} · ${p?.title || ''} (${ids.length})</b>
        <small>${ids.map(id => {
          const b = COOP_BOSSES[id];
          const tag = b.subTier === 'box' ? '★' : b.subTier === 'myth' ? '✦' : '';
          return `${tag}${b.name}`;
        }).join('、')}</small>
      </div>`;
    }).join('');
    const wkRows = themes.map((t, idx) => {
      const isThis = sched.isWeekend && sched.weekIndex === idx;
      return `<div class="cp-cal-row ${isThis ? 'cur' : ''}">
        <b>周${idx + 1}主题 · ${t.icon} ${t.name}</b>
        <small>${t.bosses.map(id => COOP_BOSSES[id]?.name || `#${id}`).join('、')}</small>
      </div>`;
    }).join('');
    return `<div class="cp-cal-box">
      <div class="cp-cal-col"><h4>📅 工作日 5 大生态池（每日 3★一级 + 3✦幻兽 + 4~5 二级）</h4>${dayRows}</div>
      <div class="cp-cal-col"><h4>🔥 周末 5 期轮换主题作战（收益 +25% · RP -1 · 自发 3 次）</h4>${wkRows}</div>
    </div>`;
  }

  function renderLobbyTab(tokIc) {
    const st = S() || {};
    const openRooms = lobbyData?.openRooms || [];
    const myRooms = lobbyData?.myRooms || [];
    const dailyHosts = lobbyData?.dailyHosts || {};
    const sched = currentSchedule();
    const freeLeft = lobbyData?.freePassesLeft ?? (CAT.WEEKLY_FREE_PASSES || 2);
    const freeMax = lobbyData?.weeklyFreePasses || CAT.WEEKLY_FREE_PASSES || 2;
    const bagPasses = getPassItems();
    const canCrossDay = freeLeft > 0 || bagPasses > 0;

    // Show ONLY unlocked Bosses (hide locked targets cleanly!)
    const unlockedAll = ALL_BOSS_IDS.filter(id => isUnlocked(id));
    const unlockedToday = (sched.activeBossIds || KANTO_BOSS_IDS).filter(id => !!COOP_BOSSES[id] && isUnlocked(id));
    let visibleIds = [];
    if (lobbyFilter === 'today') {
      visibleIds = unlockedToday;
    } else if (lobbyFilter === 'all') {
      visibleIds = unlockedAll;
    } else {
      visibleIds = unlockedAll.filter(id => COOP_BOSSES[id]?.region === lobbyFilter);
    }

    const filterDefs = [
      { k: 'today', lbl: `${sched.isWeekend ? '🔥 周末主题' : '今日池'} (${unlockedToday.length})`, show: true },
      ...['kanto', 'johto', 'hoenn', 'sinnoh', 'unova', 'kalos'].map(reg => {
        const cnt = unlockedAll.filter(id => COOP_BOSSES[id]?.region === reg).length;
        return { k: reg, lbl: `${REGION_LABELS[reg]} (${cnt})`, show: cnt > 0 };
      }),
      { k: 'all', lbl: `全部 (${unlockedAll.length})`, show: unlockedAll.length > 0 },
    ].filter(f => f.show);
    const filterBtns = filterDefs.map(f => `<button class="btn small ${lobbyFilter === f.k ? 'gold' : 'outline'}" data-cp-filter="${f.k}">${esc(f.lbl)}</button>`).join('');

    const hostCards = visibleIds.map(id => {
      const b = COOP_BOSSES[id];
      const pre = coopPrereqStatus(id);
      const unlocked = pre.ok;
      const inToday = CAT.isBossInSchedule ? CAT.isBossInSchedule(id, sched) : true;
      const hostCap = CAT.effectiveDailyHostCap ? CAT.effectiveDailyHostCap(id, sched) : 2;
      const isRes = CAT.bossResonanceActive ? CAT.bossResonanceActive(id, sched) : false;
      const isWkBonus = !!(sched.isWeekend && inToday);
      const beacons = getBeacons(id);
      const used = dailyHosts[String(id)] || 0;
      const shards = getShards(id);
      const src = ctx.UI?.monSrc ? ctx.UI.monSrc(id, false) : `assets/pokemon/${id}.png`;
      const gTypes = b.geneTypes || ctx.IV_EV?.legendGeneTypes?.(id) || b.types || [];
      const geneHint = gTypes.length
        ? `<div class="cp-meta-line">🧬 ${gTypes.map(t => {
            const tm = ctx.IV_EV?.GENE_TYPE_BY_KEY?.[t];
            return `<span class="cp-gtype-pill" data-gtype="${esc(t)}">${esc(tm?.name || t)}</span>`;
          }).join('')}</div>`
        : '';
      const resBadge = b.resonance === 'day'
        ? `<span class="cp-res-tag ${isRes ? 'on' : ''}">☀️${isRes ? '白昼共鸣+20%' : '白昼'}</span>`
        : `<span class="cp-res-tag ${isRes ? 'on' : ''}">🌙${isRes ? '暗夜共鸣+20%' : '暗夜'}</span>`;
      const wkBadge = isWkBonus ? '<span class="cp-res-tag wk">🔥周末+25%·RP-1</span>' : '';
      const dayTag = !inToday && b.day ? `<span class="cp-res-tag">周${'一二三四五'[b.day - 1] || b.day}</span>` : '';
      const reqs = COOP_HOST_PREREQS[id] || [];
      const reqHtml = reqs.length
        ? `<div class="cp-meta-line">自发前置：${reqs.map(r => {
            const done = hasHostClear(r);
            return `<span class="${done ? 'cp-req-ok' : 'cp-req-wait'}">${esc(COOP_BOSSES[r]?.name || `#${r}`)} ${done ? '✓' : '✗'}</span>`;
          }).join('')}</div>`
        : (hasHostClear(id) ? '<div class="cp-meta-line cp-req-ok">✓ 已主动自发讨伐</div>' : '');

      let actHtml = `<div class="cp-lock-note">${esc(pre.lockMsg)}</div>`;
      if (unlocked) {
        if (inToday) {
          actHtml = `<div class="cp-boss-acts">
            <button class="btn small gold" data-cp-host="${id}" ${beacons > 0 && used < hostCap ? '' : 'disabled'}>发射公开信标</button>
            <button class="btn small outline" data-cp-host-priv="${id}" ${beacons > 0 && used < hostCap ? '' : 'disabled'}>私密房</button>
          </div>`;
        } else {
          actHtml = `<div class="cp-boss-acts">
            <button class="btn small primary" data-cp-host-pass="${id}" ${beacons > 0 && used < hostCap && canCrossDay ? '' : 'disabled'}>🎫 跨日特许强开${freeLeft > 0 ? `(免费${freeLeft}/${freeMax})` : `(令×${bagPasses})`}</button>
            <button class="btn small outline" data-cp-host-pass-priv="${id}" ${beacons > 0 && used < hostCap && canCrossDay ? '' : 'disabled'}>特许私密</button>
          </div>`;
        }
      }
      return `<div class="cp-boss-card ${unlocked ? '' : 'cp-locked'} ${isWkBonus ? 'cp-wk-card' : ''}">
        <div class="cp-boss-head">
          <img src="${src}" alt="">
          <div>
            <b>${esc(b.name)} <span class="cp-tier cp-tier-${b.tier}">${esc(SUBTIER_LABELS[b.subTier] || `Tier ${b.tier}`)}</span> ${resBadge}${wkBadge}${dayTag}</b>
            <small>${esc(REGION_LABELS[b.region] || '')} · ${esc(b.shardName)}: <b>${shards}</b> · 信标: <b>${beacons}</b> · 自发 ${used}/${hostCap}</small>
            ${geneHint}${reqHtml}
          </div>
        </div>
        ${actHtml}
      </div>`;
    }).join('');

    const bannerHtml = `<div class="cp-sched-banner ${sched.isWeekend ? 'weekend' : ''}">
      <div class="cp-sched-top">
        <div><b>${sched.icon} ${esc(sched.title)}</b></div>
        <div class="cp-sched-meta">
          <span class="cp-res-pill">${sched.resonancePhase === 'day' ? '☀️ 白昼+20%' : '🌙 暗夜+20%'}</span>
          <span class="cp-pass-pill">🎫 跨日 ${freeLeft}/${freeMax}${bagPasses ? ` (+${bagPasses})` : ''}</span>
          <button class="btn small outline" id="cp-cal-btn">${showCalendar ? '收起日历' : '📅 排期日历'}</button>
        </div>
      </div>
      ${renderCalendarBox(sched)}
    </div>`;

    const myHtml = myRooms.length ? `<div class="cp-sec">
      <h3>我的共斗战线 (${myRooms.length})</h3>
      <div class="cp-room-list">${myRooms.map(r => {
        const b = COOP_BOSSES[r.bossId];
        const statusTag = r.status === 'victory'
          ? (r.myClaimed ? '<span class="cp-tag ok">已领箱</span>' : '<span class="cp-tag gold">可领 GBF 宝箱！</span>')
          : r.status === 'failed' ? '<span class="cp-tag dim">已超时</span>' : '<span class="cp-tag live">战斗中</span>';
        return `<div class="cp-room-row">
          <div><b>${esc(b?.name || r.bossName)}</b> <small>救援码 ${esc(r.code)} · HP ${r.hpPct}% · ${r.playerCount}/${r.maxPlayers}人</small> ${statusTag}</div>
          <button class="btn small ${r.status === 'victory' && !r.myClaimed ? 'gold' : 'primary'}" data-cp-reenter="${r.id}">${r.status === 'victory' ? '查看/领箱' : '返回战线'}</button>
        </div>`;
      }).join('')}</div>
    </div>` : '';

    const pubHtml = openRooms.length
      ? openRooms.map(r => {
          const b = COOP_BOSSES[r.bossId];
          const pre = coopPrereqStatus(r.bossId);
          const unlocked = pre.ok;
          const rpNeed = CAT.effectiveRpCost ? CAT.effectiveRpCost(r.bossId, sched) : (b?.rpCost || 2);
          const wkTag = r.bonusFlags?.weekendTheme ? '<span class="cp-res-tag wk">🔥+25%</span>' : '';
          const resTag = r.bonusFlags?.resonance ? `<span class="cp-res-tag on">${r.bonusFlags.resonancePhase === 'day' ? '☀️+20%' : '🌙+20%'}</span>` : '';
          return `<div class="cp-room-row">
            <div>
              <b>${esc(r.bossName)} <span class="cp-tier cp-tier-${r.tier}">Tier ${r.tier}</span> ${wkTag}${resTag}</b>
              <small>房主 ${esc(r.hostName)} · HP <b>${r.hpPct}%</b> · ${r.playerCount}/${r.maxPlayers}人${r.npcCount ? ` (+${r.npcCount}干员)` : ''} · 码 ${esc(r.code)}</small>
            </div>
            <button class="btn small ${unlocked ? 'gold' : 'outline'}" data-cp-join="${r.id}" data-cp-boss="${r.bossId}" ${unlocked ? '' : 'disabled'}>
              ${unlocked ? `救援 (-${rpNeed} RP)` : (pre.missingHostIds.length ? '🔒 缺前置自发' : '🔒 未过试炼')}
            </button>
          </div>`;
        }).join('')
      : `<div class="cp-empty">当前大厅暂无公开救援房间，可先消耗自发信标开房或输入好友 6 位救援码。</div>`;

    return `
      ${bannerHtml}
      <div class="cp-join-bar">
        <input id="cp-code-input" type="text" maxlength="10" placeholder="输入 6 位救援码（如 RK-7F9A）">
        <button class="btn small primary" id="cp-code-btn">救援码参战</button>
        <button class="btn small outline" id="cp-refresh-btn">刷新大厅</button>
      </div>
      ${myHtml}
      <div class="cp-sec">
        <h3>自发围剿</h3>
        <div class="cp-filter-bar">${filterBtns}</div>
        <div class="cp-boss-grid">${hostCards || '<div class="cp-empty">当前池暂无已解锁目标，切换其他筛选或先通关对应单机试炼。</div>'}</div>
      </div>
      <div class="cp-sec">
        <h3>救援大厅</h3>
        <div class="cp-room-list">${pubHtml}</div>
      </div>
    `;
  }

  function renderRoomTab() {
    if (!currentRoom) return `<div class="cp-empty">尚未进入共斗房间。<button class="btn small primary" data-cp-tab="lobby">返回大厅</button></div>`;
    const r = currentRoom;
    const b = COOP_BOSSES[r.bossId] || { name: r.bossName, tier: r.tier, shardName: '专属碎片', burstName: '高能奥义' };
    const src = ctx.UI?.monSrc ? ctx.UI.monSrc(r.bossId, false) : `assets/pokemon/${r.bossId}.png`;
    const myUid = ctx.Cloud?.user?.id;
    const me = (r.players || []).find(p => p.uid === myUid);
    const ctMax = r.ctMax || b.ctMax || 3;
    const ctCur = me?.ct || 0;
    const ctDots = Array.from({ length: ctMax }, (_, i) => `<span class="cp-ct-dot ${i < ctCur ? 'on' : ''}">◆</span>`).join('');
    const debuffChips = Object.values(r.debuffs || {}).map(d => {
      const lbl = DEBUFF_LABELS[d.key] || d.key;
      const st = d.stacks > 1 ? ` ×${d.stacks}` : '';
      return `<span class="cp-debuff">${esc(lbl + st)}</span>`;
    }).join('') || '<span class="cp-debuff dim">暂无全房共享异常</span>';

    const shieldHtml = r.shield
      ? `<div class="cp-shield-bar">🛡 50% 高能护盾展开（减伤50%）· 破盾进度：<b>${r.shield.hitsMax - r.shield.hitsLeft} / ${r.shield.hitsMax}</b>（使用克制技或异常技破盾！）</div>`
      : (r.breakUntil > nowMs()
        ? `<div class="cp-break-bar">💥 崩溃虚弱中！全房伤害 +35%（剩 ${Math.ceil((r.breakUntil - nowMs()) / 1000)}s）</div>`
        : '');

    const ally = currentAlly();
    const partyHtml = myPartyHp.map((sl, i) => {
      const pct = Math.max(0, Math.round((sl.hp / Math.max(1, sl.maxHp)) * 100));
      const nm = ctx.Game?.DEX?.[sl.mon.id]?.name || `#${sl.mon.id}`;
      return `<span class="cp-ally-chip ${i === myPartyIdx ? 'cur' : ''} ${sl.hp <= 0 ? 'ko' : ''}">${esc(nm)} ${pct}%</span>`;
    }).join('');

    const boardHtml = (r.players || []).map((p, idx) => {
      const blueOk = p.honorPct >= 10;
      const minOk = p.honorPct >= 2;
      return `<div class="cp-rank-row ${p.uid === myUid ? 'me' : ''}">
        <span>#${idx + 1} ${esc(p.name)} ${p.isHost ? '<em class="cp-badge host">房主</em>' : ''} ${idx === 0 && minOk ? '<em class="cp-badge mvp">MVP</em>' : ''} ${blueOk ? '<em class="cp-badge blue">蓝箱达标</em>' : ''}</span>
        <b>${p.honor.toLocaleString()} (${p.honorPct}%)</b>
      </div>`;
    }).join('');

    let actionOrRewardHtml = '';
    if (r.status === 'victory') {
      const rw = r.myChestPreview;
      if (!rw || !rw.qualified) {
        actionOrRewardHtml = `<div class="cp-reward-box">
          <h3>讨伐成功</h3>
          <p>本次贡献度未达到 2% 最低参战门槛，无法领取宝箱。</p>
          <button class="btn small primary" data-cp-tab="lobby">返回共斗大厅</button>
        </div>`;
      } else {
        actionOrRewardHtml = `<div class="cp-reward-box">
          <h3>🎉 讨伐成功！GBF 共斗宝箱结算（无薄荷 / 无 Mega 石）</h3>
          <div class="cp-chest-grid">${rw.chests.map(c => `<div class="cp-chest cp-chest-${c.type}">
            <b>${esc(c.label)}</b>
            <small>荣誉币 +${c.honorCoins} · 碎片 +${c.shards}</small>
          </div>`).join('')}</div>
          <div class="cp-reward-sum">总计：<b>火箭队荣誉币 +${rw.honorCoins}</b> · <b>${esc(rw.shardName)} +${rw.shardQty}</b> · 金币 +${rw.money} · 基础补给 ${rw.items.map(x => `${x.id}×${x.qty}`).join(', ')}</div>
          <div class="cp-room-acts">
            <button class="btn gold" id="cp-claim-btn" ${r.myClaimed ? 'disabled' : ''}>${r.myClaimed ? '✓ 已领取入库' : '一键领取全部宝箱'}</button>
            <button class="btn outline" data-cp-tab="armory">前往总部武器库</button>
            <button class="btn outline" data-cp-tab="lobby">返回大厅</button>
          </div>
        </div>`;
      }
    } else if (r.status === 'failed') {
      actionOrRewardHtml = `<div class="cp-reward-box"><h3>讨伐超时失败</h3><button class="btn small primary" data-cp-tab="lobby">返回大厅</button></div>`;
    } else {
      const npcWaitSec = Math.ceil((r.npcReadyInMs || 0) / 1000);
      const isHost = r.hostUid === myUid;
      actionOrRewardHtml = `<div class="cp-ctrl-bar">
        <button class="btn ${autoRunning ? 'outline' : 'gold'}" id="cp-auto-btn">${autoRunning ? '⏸ 暂停自动出招' : '▶ 启动自动共斗'}</button>
        <button class="btn small primary" id="cp-step-btn">手动出一回合</button>
        <button class="btn small outline" id="cp-guard-btn">${forceGuardNext ? '✓ 下回合守住' : '🛡 下回合守住'}</button>
        <button class="btn small outline" id="cp-revive-btn" ${revivesLeft > 0 ? '' : 'disabled'}>💊 全复药 (${revivesLeft})</button>
        ${isHost ? `<button class="btn small outline" id="cp-npc-btn" ${r.canCallNpc ? '' : 'disabled'}>🚁 火箭队增援${r.canCallNpc ? '' : ` (${npcWaitSec}s)`}</button>` : ''}
      </div>`;
    }

    return `
      <div class="cp-room-top">
        <div>
          <b>${esc(b.name)} <span class="cp-tier cp-tier-${b.tier}">Tier ${b.tier}</span></b>
          <small>救援码：<code>${esc(r.code)}</code> · 剩余 ${formatLeft(r.expiresAt)}</small>
        </div>
        <button class="btn small outline" data-cp-tab="lobby">返回大厅</button>
      </div>
      <div class="cp-stage">
        <img class="cp-boss-img" src="${src}" alt="">
        <div class="cp-boss-stat">
          <div class="cp-hp-head"><span>共享 BOSS HP</span><b>${r.hp.toLocaleString()} / ${r.maxHp.toLocaleString()} (${r.hpPct}%)</b></div>
          <div class="cp-hp-bar">
            <i style="width:${r.hpPct}%"></i>
            <em class="cp-notch cp-notch-75">75%</em>
            <em class="cp-notch cp-notch-50">50%</em>
            <em class="cp-notch cp-notch-25">25%</em>
          </div>
          <div class="cp-ct-row">BOSS CT 蓄力：${ctDots} <small>${ctCur + 1 >= ctMax ? '⚠ 下回合满豆奥义，建议守住！' : ''}</small></div>
          ${shieldHtml}
          <div class="cp-debuff-row">${debuffChips}</div>
        </div>
      </div>
      <div class="cp-party-row">出战小队：${partyHtml || '请先编队'}</div>
      ${actionOrRewardHtml}
      <div class="cp-split">
        <div class="cp-box">
          <h4>实时贡献度排名（≥2% 门槛 / ≥10% 🔵 蓝箱）</h4>
          ${boardHtml}
        </div>
        <div class="cp-box">
          <h4>战线情报日志</h4>
          <div class="cp-log">${(r.log || []).map(l => `<div>${esc(l.msg)}</div>`).join('')}</div>
        </div>
      </div>
    `;
  }

  function renderArmoryTab(tokIc) {
    const leases = activeLeases();
    const slotBox = (tier, mon) => {
      if (!mon) return `<div class="cp-slot empty"><b>Tier ${tier} 租赁槽位 (0/1)</b><small>空闲 · 可随时从下方调遣 Lv.100 满级神兽</small></div>`;
      const b = COOP_BOSSES[mon.id];
      const src = ctx.UI?.monSrc ? ctx.UI.monSrc(mon.id, false) : `assets/pokemon/${mon.id}.png`;
      return `<div class="cp-slot active">
        <img src="${src}" alt="">
        <div>
          <b>Tier ${tier} 在租：${esc(b?.name || mon.id)} <em>Lv.100</em></b>
          <small>剩余租期：<b>${formatLeft(mon.lease.expiresAt)}</b> · 权限 Lv.${mon.lease.rank}</small>
        </div>
        <button class="btn small outline" data-cp-return="${mon.id}">提前归还</button>
      </div>`;
    };

    const armOwnedIds = ALL_BOSS_IDS.filter(id => getArmoryEntry(id) || getShards(id) > 0 || isUnlocked(id));
    const armFilterBtns = [
      { k: 'owned', lbl: `已解锁 (${armOwnedIds.length})`, show: true },
      ...['kanto', 'johto', 'hoenn', 'sinnoh', 'unova', 'kalos'].map(reg => {
        const cnt = armOwnedIds.filter(id => COOP_BOSSES[id]?.region === reg).length;
        return { k: reg, lbl: `${REGION_LABELS[reg]} (${cnt})`, show: cnt > 0 };
      }),
    ].filter(f => f.show).map(f => `<button class="btn small ${armoryFilter === f.k ? 'gold' : 'outline'}" data-cp-arm-filter="${f.k}">${esc(f.lbl)}</button>`).join('');

    let armIds = armoryFilter === 'owned'
      ? armOwnedIds
      : armOwnedIds.filter(id => COOP_BOSSES[id]?.region === armoryFilter);

    const cards = armIds.map(id => {
      const b = COOP_BOSSES[id];
      const rules = ARMORY_RULES[b.tier];
      const entry = getArmoryEntry(id);
      const shards = getShards(id);
      const src = ctx.UI?.monSrc ? ctx.UI.monSrc(id, false) : `assets/pokemon/${id}.png`;
      const rented = leases.list.find(m => m.id === id);

      if (!entry) {
        const canUnlock = shards >= rules.unlockShards;
        return `<div class="cp-arm-card">
          <div class="cp-boss-head">
            <img src="${src}" alt="">
            <div>
              <b>${esc(b.name)} <span class="cp-tier cp-tier-${b.tier}">Tier ${b.tier}</span></b>
              <small>${esc(b.shardName)}：<b>${shards} / ${rules.unlockShards}</b>（建档即永久点亮图鉴 + 赠 Lv.100 首租）</small>
            </div>
          </div>
          <button class="btn small ${canUnlock ? 'gold' : 'outline'}" data-cp-unlock="${id}" ${canUnlock ? '' : 'disabled'}>研发建档 (${rules.unlockShards} 碎片)</button>
        </div>`;
      }

      const nextNeed = entry.rank === 1 ? rules.rank2Shards : entry.rank === 2 ? rules.rank3Shards : 0;
      const coinCost = entry.freeRent && !rented ? 0 : (entry.rank >= 2 ? rules.rentCoinsDiscount : rules.rentCoins);
      const shardCost = entry.freeRent && !rented ? 0 : (entry.rank >= 2 ? rules.rentShardsDiscount : rules.rentShards);
      const durHours = Math.round((entry.rank >= 3 ? rules.rank3DurationMs : rules.baseDurationMs) / 3600_000);

      const moveNames = (entry.moves || []).map(k => {
        const key = Array.isArray(k) ? k[1] : k;
        return ctx.MOVES?.[key]?.name || key;
      }).join(' / ');
      const chipSelect = entry.rank >= 3
        ? `<label class="cp-chip-sel">总部性格芯片(免薄荷)：<select data-cp-chip="${id}">${NATURE_CHIPS.map(n => `<option value="${n.key}" ${entry.natureChip === n.key ? 'selected' : ''}>${esc(n.label)}</option>`).join('')}</select></label>${ctx.ABILITIES?.isHiddenUnlocked?.() ? `<label class="la-chk cp-hid-chk"><input type="checkbox" data-cp-hid="${id}" ${entry.useHidden ? 'checked' : ''}><span>✦ 启用总部隐藏特性（${esc(ctx.ABILITIES.defOf(ctx.ABILITIES.speciesAbilities(id).hidden)?.name || '梦特')} · 免膏药）</span></label>` : ''}`
        : `<small class="cp-dim">Lv.3 解锁总部性格芯片自由切换（不消耗私人薄荷）</small>`;

      let moveEditor = '';
      if (editingMovesFor === id && entry.rank >= 2) {
        const pool = getBossLearnPool(id);
        const curSet = new Set(entry.moves || []);
        moveEditor = `<div class="cp-move-pick">
          <small>勾选 1~4 个技能（记忆在总部档案中）：</small>
          <div class="cp-move-grid">${pool.slice(0, 28).map(k => `<label><input type="checkbox" data-cp-mv="${k}" ${curSet.has(k) ? 'checked' : ''}> ${esc(ctx.MOVES?.[k]?.name || k)}</label>`).join('')}</div>
          <button class="btn small gold" data-cp-save-mv="${id}">保存 4 技能配招</button>
        </div>`;
      }

      return `<div class="cp-arm-card unlocked">
        <div class="cp-boss-head">
          <img src="${src}" alt="">
          <div>
            <b>${esc(b.name)} <span class="cp-tier cp-tier-${b.tier}">Tier ${b.tier}</span> <span class="cp-rank-pill">权限 Lv.${entry.rank}${entry.rank >= 3 ? ' ★干部特权' : ''}</span></b>
            <small>${esc(b.shardName)}：<b>${shards}</b> · 租期 <b>${durHours}h</b> · 满级 <b>Lv.100</b></small>
            <small>当前配招：${esc(moveNames)}</small>
          </div>
        </div>
        ${chipSelect}
        ${moveEditor}
        <div class="cp-boss-acts">
          <button class="btn small gold" data-cp-rent="${id}">
            ${rented ? `续租刷新 (${coinCost}币+${shardCost}片)` : (entry.freeRent ? '🚀 免费首租 Lv.100' : `🚀 租借 Lv.100 (${coinCost}币+${shardCost}片)`)}
          </button>
          ${entry.rank >= 2 ? `<button class="btn small outline" data-cp-edit-mv="${id}">${editingMovesFor === id ? '收起配招' : '自定义4技能'}</button>` : ''}
          ${entry.rank < 3 ? `<button class="btn small primary" data-cp-upgrade="${id}" ${shards >= nextNeed ? '' : 'disabled'}>升至 Lv.${entry.rank + 1} (${nextNeed}片)</button>` : ''}
        </div>
      </div>`;
    }).join('');

    return `
      <div class="cp-arm-note">最多同时在租 <b>1 只 Tier S + 1 只 Tier A</b>（Lv.100，可随时归还；禁入单机试炼/培育屋/交易）。</div>
      <div class="cp-slot-grid">
        ${slotBox('S', leases.S)}
        ${slotBox('A', leases.A)}
      </div>
      <div class="cp-filter-bar">${armFilterBtns}</div>
      <div class="cp-arm-grid">${cards}</div>
    `;
  }

  function render() {
    const root = document.querySelector('#coop-root');
    if (!root) return;
    purgeExpiredLeases();

    const tok = ctx.ROCKET_MARKET?.tokens ? ctx.ROCKET_MARKET.tokens() : 0;
    const rp = getRp();
    const tokIc = '<img class="rm-tok-ic" src="assets/items/rocket-token.svg" alt="">';

    const body = activeTab === 'room'
      ? renderRoomTab()
      : activeTab === 'armory'
        ? renderArmoryTab(tokIc)
        : renderLobbyTab(tokIc);

    const sched = currentSchedule();
    const themeTabLabel = sched.isWeekend
      ? `${sched.icon} ${sched.theme?.name || '周末主题'}`
      : `${sched.icon} ${(sched.title?.split('·')[1] || sched.title || '今日围剿').trim()}`;

    root.innerHTML = `<div class="map-region cp-panel">
      <div class="map-head">
        <img class="rm-head-ic" src="assets/items/rocket-token.svg" alt="">
        <h2>围剿</h2>
        <span class="rm-wallet">${tokIc} <b>${tok}</b> 荣誉币 · <b>RP ${rp}/10</b></span>
      </div>
      <div class="rm-tabs">
        <button class="rm-tab ${activeTab === 'lobby' ? 'on' : ''}" data-cp-tab="lobby">${esc(themeTabLabel)}</button>
        ${currentRoom ? `<button class="rm-tab ${activeTab === 'room' ? 'on' : ''}" data-cp-tab="room">⚔ 战线 (${currentRoom.hpPct}%)</button>` : ''}
        <button class="rm-tab ${activeTab === 'armory' ? 'on' : ''}" data-cp-tab="armory">🏛 总部武器库</button>
      </div>
      ${body}
    </div>`;

    // Bind events
    root.querySelectorAll('[data-cp-tab]').forEach(b => {
      b.onclick = () => { activeTab = b.dataset.cpTab; if (activeTab === 'lobby') refreshLobby(); else render(); };
    });
    const refBtn = root.querySelector('#cp-refresh-btn');
    if (refBtn) refBtn.onclick = () => refreshLobby();
    const codeBtn = root.querySelector('#cp-code-btn');
    if (codeBtn) {
      codeBtn.onclick = () => {
        const val = root.querySelector('#cp-code-input')?.value?.trim();
        if (val) joinRoom({ code: val });
      };
    }
    root.querySelectorAll('[data-cp-host]').forEach(b => { b.onclick = () => hostRoom(+b.dataset.cpHost, false, false); });
    root.querySelectorAll('[data-cp-host-priv]').forEach(b => { b.onclick = () => hostRoom(+b.dataset.cpHostPriv, true, false); });
    root.querySelectorAll('[data-cp-host-pass]').forEach(b => { b.onclick = () => hostRoom(+b.dataset.cpHostPass, false, true); });
    root.querySelectorAll('[data-cp-host-pass-priv]').forEach(b => { b.onclick = () => hostRoom(+b.dataset.cpHostPassPriv, true, true); });
    root.querySelectorAll('[data-cp-filter]').forEach(b => { b.onclick = () => { lobbyFilter = b.dataset.cpFilter; render(); }; });
    root.querySelectorAll('[data-cp-arm-filter]').forEach(b => { b.onclick = () => { armoryFilter = b.dataset.cpArmFilter; render(); }; });
    const calBtn = root.querySelector('#cp-cal-btn');
    if (calBtn) calBtn.onclick = () => { showCalendar = !showCalendar; render(); };
    root.querySelectorAll('[data-cp-join]').forEach(b => {
      b.onclick = () => joinRoom({ roomId: b.dataset.cpJoin, bossId: +b.dataset.cpBoss });
    });
    root.querySelectorAll('[data-cp-reenter]').forEach(b => {
      b.onclick = async () => {
        const res = await callRpc('coop_state', { room_id: b.dataset.cpReenter });
        if (res?.room) enterRoom(res.room);
      };
    });

    // Room controls
    const autoBtn = root.querySelector('#cp-auto-btn');
    if (autoBtn) autoBtn.onclick = () => { if (autoRunning) { stopAutoLoop(); render(); } else startAutoLoop(); };
    const stepBtn = root.querySelector('#cp-step-btn');
    if (stepBtn) stepBtn.onclick = () => runOneCoopTurn();
    const guardBtn = root.querySelector('#cp-guard-btn');
    if (guardBtn) guardBtn.onclick = () => { forceGuardNext = !forceGuardNext; render(); };
    const revBtn = root.querySelector('#cp-revive-btn');
    if (revBtn) revBtn.onclick = () => useRaidRevive();
    const npcBtn = root.querySelector('#cp-npc-btn');
    if (npcBtn) npcBtn.onclick = () => callNpcBackup();
    const claimBtn = root.querySelector('#cp-claim-btn');
    if (claimBtn) claimBtn.onclick = () => claimRoomReward();

    // Armory controls
    root.querySelectorAll('[data-cp-unlock]').forEach(b => { b.onclick = () => unlockArmory(+b.dataset.cpUnlock); });
    root.querySelectorAll('[data-cp-upgrade]').forEach(b => { b.onclick = () => upgradeArmory(+b.dataset.cpUpgrade); });
    root.querySelectorAll('[data-cp-rent]').forEach(b => {
      b.onclick = async () => {
        const r = await rentLegendary(+b.dataset.cpRent);
        if (r && !r.ok && r.msg) ctx.UI?.toast?.(r.msg, null, 'error');
      };
    });
    root.querySelectorAll('[data-cp-return]').forEach(b => { b.onclick = () => returnLegendary(+b.dataset.cpReturn); });
    root.querySelectorAll('[data-cp-chip]').forEach(sel => {
      sel.onchange = () => setArmoryNatureChip(+sel.dataset.cpChip, sel.value);
    });
    root.querySelectorAll('[data-cp-hid]').forEach(chk => {
      chk.onchange = () => setArmoryHiddenAbility(+chk.dataset.cpHid, chk.checked);
    });
    root.querySelectorAll('[data-cp-edit-mv]').forEach(b => {
      b.onclick = () => {
        const id = +b.dataset.cpEditMv;
        editingMovesFor = editingMovesFor === id ? null : id;
        render();
      };
    });
    root.querySelectorAll('[data-cp-save-mv]').forEach(b => {
      b.onclick = () => {
        const id = +b.dataset.cpSaveMv;
        const checked = [...root.querySelectorAll('[data-cp-mv]:checked')].map(el => el.dataset.cpMv);
        if (!checked.length || checked.length > 4) {
          ctx.UI?.toast?.('请选择 1 到 4 个技能！', null, 'error');
          return;
        }
        setArmoryMoves(id, checked);
        editingMovesFor = null;
        ctx.UI?.toast?.('已保存总部神兽 4 技能配招！', null, 'reward');
        render();
      };
    });
  }

  function injectStyles() {
    if (typeof document === 'undefined' || document.getElementById('cp-raid-styles')) return;
    const style = document.createElement('style');
    style.id = 'cp-raid-styles';
    style.textContent = `
      .cp-panel { --c: var(--wf-rose); display:flex; flex-direction:column; gap:12px; }
      .cp-join-bar { display:flex; gap:8px; flex-wrap:wrap; align-items:center; }
      .cp-join-bar input { flex:1; min-width:160px; padding:7px 10px; border-radius:9px; border:1.5px solid var(--wf-border-card); background:var(--wf-bg-sunken); color:var(--wf-ink); font:inherit; }
      .cp-sec h3 { margin:4px 0 8px; font-size:13.5px; color:var(--wf-ink); }
      .cp-boss-grid, .cp-arm-grid { display:grid; grid-template-columns:1fr; gap:8px; }
      .cp-boss-card, .cp-arm-card { padding:10px; border-radius:12px; background:var(--wf-bg-card); border:1.5px solid var(--wf-border-card); display:flex; flex-direction:column; gap:8px; }
      .cp-boss-card.cp-locked { opacity:.68; }
      .cp-boss-head { display:flex; gap:10px; align-items:center; }
      .cp-boss-head img { width:48px; height:48px; object-fit:contain; image-rendering:pixelated; }
      .cp-boss-head small { display:block; color:var(--wf-ink-muted); font-size:12px; margin-top:2px; }
      .cp-boss-acts { display:flex; gap:6px; flex-wrap:wrap; }
      .cp-meta-line { margin-top:3px; font-size:11px; color:var(--wf-ink-muted); }
      .cp-gtype-pill { display:inline-block; padding:1px 6px; border-radius:99px; background:var(--gt-c, var(--wf-accent-dark)); color:#f3f6fa; font-weight:700; margin-right:3px; font-size:10.5px; }
      .cp-req-ok { color:var(--wf-emerald-ink); font-weight:700; margin-right:5px; }
      .cp-req-wait { color:var(--wf-amber-ink); font-weight:700; margin-right:5px; }
      .cp-hid-chk { margin:2px 0; }
      .cp-tier { font-size:11px; padding:1px 6px; border-radius:99px; font-weight:700; margin-left:4px; }
      .cp-tier-A { background:var(--wf-accent-dark); color:#f3f6fa; }
      .cp-tier-S { background:var(--wf-rose-mid); color:var(--wf-amber-ink); }
      .cp-rank-pill { font-size:11px; padding:1px 6px; border-radius:99px; background:var(--wf-amber-soft); color:var(--wf-amber-ink); border:1px solid var(--wf-amber-border); margin-left:4px; }
      .cp-lock-note { font-size:12px; color:var(--wf-amber-ink); }
      .cp-room-list { display:flex; flex-direction:column; gap:8px; }
      .cp-room-row { display:flex; justify-content:space-between; align-items:center; gap:10px; padding:9px 12px; border-radius:10px; background:var(--wf-bg-card); border:1.5px solid var(--wf-border-card); }
      .cp-room-row small { display:block; color:var(--wf-ink-muted); font-size:12px; }
      .cp-empty { padding:16px; text-align:center; color:var(--wf-ink-muted); border:1.5px dashed var(--wf-border-card); border-radius:10px; }
      .cp-stage { display:flex; gap:12px; align-items:center; padding:12px; border-radius:12px; background:var(--wf-bg-sunken); border:1.5px solid var(--wf-rose-border); }
      .cp-boss-img { width:80px; height:80px; object-fit:contain; image-rendering:pixelated; }
      .cp-boss-stat { flex:1; min-width:0; display:flex; flex-direction:column; gap:6px; }
      .cp-hp-head { display:flex; justify-content:space-between; font-size:12.5px; }
      .cp-hp-bar { position:relative; height:15px; border-radius:99px; background:var(--wf-bg-panel); border:1px solid var(--wf-border-panel); overflow:hidden; }
      .cp-hp-bar i { display:block; height:100%; background:linear-gradient(90deg, var(--wf-rose-mid), var(--wf-amber)); transition:width .3s; }
      .cp-notch { position:absolute; top:0; bottom:0; border-left:1px dashed rgba(255,255,255,.35); font-size:9px; padding-left:2px; font-style:normal; opacity:.72; }
      .cp-notch-75 { left:75%; }
      .cp-notch-50 { left:50%; }
      .cp-notch-25 { left:25%; }
      .cp-ct-row { font-size:12.5px; }
      .cp-ct-dot { color:var(--wf-ink-dim); margin-right:3px; }
      .cp-ct-dot.on { color:var(--wf-amber-ink); }
      .cp-shield-bar { padding:6px 10px; border-radius:8px; background:var(--wf-accent-soft); border:1px solid var(--wf-accent-border); color:var(--wf-accent-ink); font-size:12px; }
      .cp-break-bar { padding:6px 10px; border-radius:8px; background:var(--wf-amber-soft); border:1px solid var(--wf-amber-border); color:var(--wf-amber-ink); font-size:12px; font-weight:700; }
      .cp-debuff-row { display:flex; flex-wrap:wrap; gap:5px; }
      .cp-debuff { font-size:11px; padding:2px 7px; border-radius:99px; background:var(--wf-bg-card); border:1px solid var(--wf-border-panel); }
      .cp-debuff.dim { opacity:.55; }
      .cp-party-row { display:flex; flex-wrap:wrap; gap:6px; font-size:12px; align-items:center; }
      .cp-ally-chip { padding:3px 8px; border-radius:99px; background:var(--wf-bg-card); border:1px solid var(--wf-border-panel); }
      .cp-ally-chip.cur { border-color:var(--wf-amber); color:var(--wf-amber-ink); }
      .cp-ally-chip.ko { opacity:.4; text-decoration:line-through; }
      .cp-ctrl-bar { display:flex; gap:8px; flex-wrap:wrap; }
      .cp-split { display:grid; grid-template-columns:1fr; gap:8px; }
      .cp-box { padding:10px; border-radius:10px; background:var(--wf-bg-card); border:1.5px solid var(--wf-border-panel); }
      .cp-box h4 { margin:0 0 8px; font-size:13px; }
      .cp-rank-row { display:flex; justify-content:space-between; font-size:12px; padding:4px 6px; border-radius:6px; }
      .cp-rank-row.me { background:var(--wf-amber-soft); }
      .cp-badge { font-style:normal; font-size:10px; padding:1px 5px; border-radius:6px; margin-left:3px; }
      .cp-badge.host { background:var(--wf-rose-mid); color:#f8f3f4; }
      .cp-badge.mvp { background:var(--wf-amber); color:#151821; font-weight:700; }
      .cp-badge.blue { background:var(--wf-accent-dark); color:#f3f6fa; }
      .cp-log { max-height:150px; overflow-y:auto; font-size:12px; display:flex; flex-direction:column; gap:4px; color:var(--wf-ink-muted); }
      .cp-reward-box { padding:14px; border-radius:12px; background:var(--wf-amber-soft); border:1.5px solid var(--wf-amber-border); display:flex; flex-direction:column; gap:10px; }
      .cp-chest-grid { display:flex; flex-wrap:wrap; gap:8px; }
      .cp-chest { padding:8px 12px; border-radius:8px; min-width:130px; }
      .cp-chest-host, .cp-chest-mvp, .cp-chest-vice { background:var(--wf-rose-soft); border:1px solid var(--wf-rose-border); }
      .cp-chest-blue { background:var(--wf-accent-soft); border:1px solid var(--wf-accent-border); }
      .cp-chest-base { background:var(--wf-bg-card); border:1px solid var(--wf-border-card); }
      .cp-chest small { display:block; color:var(--wf-ink-muted); margin-top:2px; }
      .cp-slot-grid { display:grid; grid-template-columns:1fr; gap:8px; }
      .cp-slot { display:flex; gap:10px; align-items:center; padding:10px 12px; border-radius:10px; background:var(--wf-bg-card); border:1.5px solid var(--wf-border-panel); }
      .cp-slot.active { border-color:var(--wf-accent); background:var(--wf-accent-soft); }
      .cp-slot img { width:44px; height:44px; object-fit:contain; image-rendering:pixelated; }
      .cp-slot > div { flex:1; min-width:0; }
      .cp-slot small { display:block; font-size:12px; color:var(--wf-ink-muted); }
      .cp-arm-note { padding:10px 12px; border-radius:10px; background:var(--wf-rose-soft); border:1px solid var(--wf-rose-border); color:var(--wf-ink); font-size:12px; line-height:1.5; }
      .cp-chip-sel { font-size:12px; display:flex; align-items:center; gap:6px; }
      .cp-chip-sel select { padding:3px 6px; border-radius:6px; background:var(--wf-bg-sunken); color:var(--wf-ink); border:1px solid var(--wf-border-card); }
      .cp-move-pick { padding:8px; border-radius:8px; background:var(--wf-bg-sunken); display:flex; flex-direction:column; gap:6px; }
      .cp-move-grid { display:grid; grid-template-columns:1fr 1fr; gap:4px; max-height:140px; overflow-y:auto; font-size:12px; }
      .cp-room-top { display:flex; justify-content:space-between; align-items:center; }
      .cp-tag { font-size:11px; padding:1px 6px; border-radius:99px; margin-left:4px; }
      .cp-tag.live { background:var(--wf-rose-mid); color:#f8f3f4; }
      .cp-tag.gold { background:var(--wf-amber); color:#151821; font-weight:700; }
      .cp-tag.ok { background:var(--wf-emerald); color:#f2f7f4; }
      .cp-tag.dim { background:var(--wf-bg-elev); color:var(--wf-ink-muted); }
      .lease-badge { display:inline-block; font-size:10px; padding:1px 5px; border-radius:6px; background:linear-gradient(90deg, var(--wf-accent-dark), var(--wf-accent)); color:#f3f6fa; font-weight:700; margin-left:4px; }
      .cp-sched-banner { padding:12px 14px; border-radius:12px; background:var(--wf-bg-card); border:1.5px solid var(--wf-border-card); display:flex; flex-direction:column; gap:8px; }
      .cp-sched-banner.weekend { background:linear-gradient(135deg, var(--wf-amber-soft), var(--wf-rose-soft)); border-color:var(--wf-amber-border); }
      .cp-sched-top { display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; }
      .cp-sched-top b { font-size:14px; display:block; }
      .cp-sched-top small { font-size:12px; color:var(--wf-ink-muted); }
      .cp-sched-meta { display:flex; gap:6px; flex-wrap:wrap; align-items:center; font-size:11px; }
      .cp-res-pill, .cp-pass-pill { padding:3px 8px; border-radius:99px; background:var(--wf-bg-sunken); border:1px solid var(--wf-border-panel); color:var(--wf-ink-muted); }
      .cp-filter-bar { display:flex; gap:6px; overflow-x:auto; flex-wrap:nowrap; -webkit-overflow-scrolling:touch; margin-bottom:8px; padding-bottom:2px; scrollbar-width:none; }
      .cp-filter-bar::-webkit-scrollbar { display:none; }
      .cp-filter-bar .btn { flex:0 0 auto; white-space:nowrap; }
      .cp-res-tag { display:inline-block; font-size:10px; padding:1px 5px; border-radius:99px; background:var(--wf-bg-elev); color:var(--wf-ink-muted); margin-left:3px; font-weight:700; }
      .cp-res-tag.on { background:var(--wf-amber-soft); color:var(--wf-amber-ink); border:1px solid var(--wf-amber-border); }
      .cp-res-tag.wk { background:var(--wf-rose-soft); color:var(--wf-rose-ink); border:1px solid var(--wf-rose-border); }
      .cp-boss-card.cp-wk-card { border-color:var(--wf-amber-border); }
      .cp-cal-box { display:grid; grid-template-columns:1fr; gap:8px; padding-top:8px; border-top:1px dashed var(--wf-border-card); font-size:11px; }
      .cp-cal-col h4 { margin:0 0 6px; font-size:12px; }
      .cp-cal-row { padding:5px 8px; border-radius:7px; background:var(--wf-bg-sunken); margin-bottom:4px; }
      .cp-cal-row.cur { border:1px solid var(--wf-amber); background:var(--wf-amber-soft); }
      .cp-cal-row small { display:block; color:var(--wf-ink-muted); margin-top:2px; line-height:1.4; }
    `;
    document.head.appendChild(style);
  }

  function bind(appScope) {
    if (appScope) ctx = appScope;
    injectStyles();
    if (!expiryTimer && typeof setInterval !== 'undefined') {
      expiryTimer = setInterval(() => { purgeExpiredLeases(); }, 30_000);
    }
  }

  function enter() {
    if (!isHubUnlocked()) {
      ctx.UI?.toast?.('🔒 需先单机击败超梦解锁「围剿」！', null, 'error');
      ctx.App?.show?.('adventure');
      return;
    }
    injectStyles();
    purgeExpiredLeases();
    subscribeLobbyWs();
    if (activeTab === 'lobby') refreshLobby();
    else render();
    if (!pollTimer) {
      pollTimer = setInterval(() => {
        if (activeTab === 'lobby') refreshLobby();
        else if (activeTab === 'room' && currentRoom?.status === 'active') {
          callRpc('coop_state', { room_id: currentRoom.id }).then(res => {
            if (res?.room) { currentRoom = res.room; render(); }
          });
        }
      }, 6000);
    }
  }

  function leave() {
    stopAutoLoop();
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
  }

  global.COOP_RAID = {
    COOP_BOSSES,
    ALL_BOSS_IDS,
    KANTO_BOSS_IDS,
    COOP_HUB_TRIAL_BOSS,
    COOP_HOST_PREREQS,
    ARMORY_RULES,
    NATURE_CHIPS,
    currentSchedule,
    hasActiveRoom: () => !!(currentRoom && currentRoom.status === 'active'),
    bind,
    enter,
    leave,
    render,
    isSoloTrialBoss,
    isHubUnlocked,
    isUnlocked,
    hasHostClear,
    coopPrereqStatus,
    onSoloTrialClear,
    getRp,
    addRp,
    spendRp,
    getShards,
    getBeacons,
    isLeased,
    hasLeasedInTeam,
    activeLeases,
    purgeExpiredLeases,
    getArmoryEntry,
    unlockArmory,
    upgradeArmory,
    setArmoryMoves,
    setArmoryNatureChip,
    setArmoryHiddenAbility,
    rentLegendary,
    returnLegendary,
    formatLeft,
    refreshLobby,
    hostRoom,
    joinRoom,
    callNpcBackup,
    claimRoomReward,
    pickCoopMove,
    runOneCoopTurn,
    callRpc,
  };
})(window);
