/* PokeFactory Local Dev Testing Toolbar (?dev=1 on localhost/127.0.0.1 ONLY)
 * Provides non-intrusive speed multipliers (1x-50x), progression presets,
 * item/currency kits, server co-op 5+2 schedule & day/night simulation,
 * and regional weather overrides for fast manual QA.
 */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'pf_dev_toolbar';
  let ctx = global;
  let rootEl = null;
  let panelEl = null;
  let toggleBtn = null;
  let isOpen = false;
  let activeTab = 'speed';
  let simPeriod = 'day'; // 'day' | 'night'
  let lastClockLabel = '真实时间';
  let bound = false;

  function isLocalHost() {
    try {
      const h = global.location?.hostname || '';
      return h === 'localhost' || h === '127.0.0.1' || h === '[::1]' || h === '';
    } catch { return false; }
  }

  function isEnabled() {
    if (!isLocalHost()) return false;
    try {
      const qs = new URLSearchParams(global.location?.search || '');
      if (qs.get('dev') === '0') {
        global.sessionStorage?.removeItem(STORAGE_KEY);
        return false;
      }
      if (qs.get('dev') === '1') {
        global.sessionStorage?.setItem(STORAGE_KEY, '1');
        return true;
      }
      return global.sessionStorage?.getItem(STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  }

  function S() { return ctx.Game?.S || null; }

  function toast(msg) {
    try {
      if (ctx.UI?.toast) { ctx.UI.toast(`🧪 ${msg}`); return; }
    } catch {}
    const st = rootEl?.querySelector('#pf-dev-status');
    if (st) st.textContent = msg;
  }

  function refreshUI() {
    try { ctx.Game?.save?.(); } catch {}
    try { ctx.App?.refreshHeader?.(); } catch {}
    try { ctx.App?.refreshNav?.(); } catch {}
    try { ctx.App?.updateTabs?.(); } catch {}
    // Re-sync speed button highlights
    try {
      const sp = +(S()?.adv?.speed || 1);
      document.querySelectorAll('#speed-btns button').forEach(btn => {
        btn.classList.toggle('on', +btn.dataset.speed === sp);
      });
    } catch {}
    // Refresh currently visible custom screens if open
    try {
      const activeScreen = document.querySelector('.screen.on')?.id || '';
      if (activeScreen === 'screen-coop') ctx.COOP_RAID?.refreshLobby?.();
      else if (activeScreen === 'screen-dailygym') ctx.DAILY_GYM?.render?.();
      else if (activeScreen === 'screen-market' || activeScreen === 'screen-shop') {
        ctx.ROCKET_MARKET?.render?.();
      }
    } catch {}
    renderBody();
  }

  // ---- 1. Speed & Battle Controls ----
  function setSpeed(mult) {
    const s = S();
    if (!s) return toast('存档尚未加载');
    s.adv ||= {};
    s.adv.speed = Math.max(1, Number(mult) || 1);
    refreshUI();
    toast(`战斗倍速已设为 ×${s.adv.speed}`);
  }

  function toggleNoAnim() {
    ctx.CHEAT = ctx.CHEAT || {};
    ctx.CHEAT.noAnim = !ctx.CHEAT.noAnim;
    renderBody();
    toast(ctx.CHEAT.noAnim ? '已开启极速无动画模式' : '已恢复战斗动画');
  }

  function healTeam() {
    const s = S();
    if (!s) return;
    try { ctx.Game?.healTeam?.(); } catch {}
    const team = ctx.Game?.activeTeam?.() || s.team || [];
    for (const m of team) {
      if (!m) continue;
      const st = ctx.Game?.statsOf?.(m);
      if (st?.hp) m.hp = st.hp;
      m.status = null;
    }
    refreshUI();
    toast('出战队伍已全员满血并解除异常');
  }

  function setTeamLevel(mode) {
    const s = S();
    if (!s) return;
    const team = ctx.Game?.activeTeam?.() || s.team || [];
    if (!team.length) return toast('当前队伍为空');
    for (const m of team) {
      if (!m) continue;
      if (mode === 'add10') m.level = Math.min(100, (m.level || 1) + 10);
      else m.level = Math.max(1, Math.min(100, Number(mode) || 50));
      m.xp = 0;
      const st = ctx.Game?.statsOf?.(m);
      if (st?.hp) m.hp = st.hp;
    }
    refreshUI();
    toast(mode === 'add10' ? '出战队伍全员 +10 级' : `出战队伍全员直达 Lv.${mode}`);
  }

  function weakenCurrentFoe() {
    const b = ctx.Adventure?.state?.battle;
    if (!b) return toast('当前没有进行中的战斗');
    const foes = Array.isArray(b.enemies) && b.enemies.length ? b.enemies : (b.enemy ? [b.enemy] : []);
    let hit = 0;
    for (const e of foes) {
      if (e && e.hp > 1) { e.hp = 1; hit++; }
    }
    if (!hit) return toast('敌方已经处于残血或已倒下');
    refreshUI();
    toast(`已将 ${hit} 个敌方目标降至 1 HP`);
  }

  // ---- 2. Progression Stage Presets ----
  function ensureBadgesForChapters(maxCh) {
    const s = S();
    if (!s || !ctx.STORY?.CHAPTERS) return;
    s.adv ||= {};
    s.adv.badges = Array.isArray(s.adv.badges) ? s.adv.badges : [];
    s.adv.paidLeaders ||= {};
    const bSet = new Set(s.adv.badges);
    const limit = Math.min(maxCh, ctx.STORY.CHAPTERS.length - 1);
    for (let i = 0; i <= limit; i++) {
      const ch = ctx.STORY.CHAPTERS[i];
      if (!ch?.steps) continue;
      for (const st of ch.steps) {
        if (st.kind === 'gym') {
          if (st.badge) bSet.add(st.badge);
          if (st.leader) s.adv.paidLeaders[`${i}:${st.leader}`] = true;
        }
      }
    }
    s.adv.badges = [...bSet];
  }

  function markKantoSeen150() {
    const s = S();
    if (!s) return;
    s.seen ||= {};
    for (let id = 1; id <= 150; id++) {
      s.seen[id] = Math.max(1, s.seen[id] || 0);
    }
  }

  function unlockRegion(regionKey, includeClear) {
    const s = S();
    if (!s || !ctx.STORY?.CHAPTERS) return;
    s.adv ||= {};
    const chs = ctx.STORY.chaptersOf?.(regionKey) || [];
    if (!chs.length) return;
    const targetUnlocked = includeClear
      ? Math.min(ctx.STORY.CHAPTERS.length - 1, chs[chs.length - 1] + 1)
      : chs[0];
    s.adv.unlocked = Math.max(s.adv.unlocked || 0, targetUnlocked);
    ensureBadgesForChapters(includeClear ? chs[chs.length - 1] : Math.max(0, chs[0] - 1));
  }

  function applyStagePreset(stage) {
    const s = S();
    if (!s) return toast('请先进入游戏存档');
    s.adv ||= {};
    s.items ||= {};

    if (stage === 'kanto_ch5') {
      s.adv.unlocked = Math.max(s.adv.unlocked || 0, 5);
      s.items['silph-scope'] = Math.max(1, s.items['silph-scope'] || 0);
      ensureBadgesForChapters(4); // Includes Cascade (Pension) & Foudre (Casino)
      refreshUI();
      return toast('已直达：关都 Ch.5（黑市 + 基因工程 + 培育屋 + 游戏城已开）');
    }

    if (stage === 'kanto_clear') {
      s.items['silph-scope'] = Math.max(1, s.items['silph-scope'] || 0);
      markKantoSeen150();
      unlockRegion('kanto', true);
      unlockRegion('johto', false);
      refreshUI();
      return toast('已直达：关都通关 + 150图鉴（城都装备 + 每日道馆 + EV 全开）');
    }

    if (stage === 'hoenn') {
      s.items['silph-scope'] = Math.max(1, s.items['silph-scope'] || 0);
      markKantoSeen150();
      unlockRegion('kanto', true);
      unlockRegion('johto', true);
      unlockRegion('hoenn', false);
      refreshUI();
      return toast('已直达：丰缘解锁（全721常规特性 + 特性胶囊已开）');
    }

    if (stage === 'unova') {
      s.items['silph-scope'] = Math.max(1, s.items['silph-scope'] || 0);
      markKantoSeen150();
      for (const r of ['kanto', 'johto', 'hoenn', 'sinnoh']) unlockRegion(r, true);
      unlockRegion('unova', false);
      refreshUI();
      return toast('已直达：合众解锁（隐藏特性 + 特性膏药已开）');
    }

    if (stage === 'kalos_all') {
      s.items['silph-scope'] = Math.max(1, s.items['silph-scope'] || 0);
      markKantoSeen150();
      for (const r of ['kanto', 'johto', 'hoenn', 'sinnoh', 'unova', 'kalos']) unlockRegion(r, true);
      ctx.MEGA_GEAR?.addEnergy?.(100);
      refreshUI();
      return toast('已直达：卡洛斯六地区全通关（Mega携带装备 + 6地区每日道馆全开）');
    }

    if (stage === 'coop_all') {
      s.items['silph-scope'] = Math.max(1, s.items['silph-scope'] || 0);
      markKantoSeen150();
      unlockRegion('kanto', true);
      unlockRegion('johto', false);
      const allIds = ctx.COOP_CATALOG?.ALL_BOSS_IDS || [144, 145, 146, 150, 151, 249, 250];
      s.raidUnlocks ||= {};
      s.raidHostClears ||= {};
      s.raidBeacons ||= {};
      for (const id of allIds) {
        s.raidUnlocks[String(id)] = true;
        s.seen[id] = Math.max(1, s.seen[id] || 0);
        s.raidBeacons[String(id)] = Math.max(3, s.raidBeacons[String(id)] || 0);
      }
      // Also pre-clear Kanto 3 birds host prereq so Mewtwo co-op is immediately open
      for (const id of [144, 145, 146, 150]) {
        s.raidHostClears[String(id)] = Math.max(1, s.raidHostClears[String(id)] || 0);
      }
      s.items['coop-pass'] = Math.max(10, s.items['coop-pass'] || 0);
      ctx.COOP_RAID?.addRp?.(10);
      // Sync unlock to localhost server DB if signed in
      callDevRpc({ action: 'unlock_trials', boss_ids: allIds, host_clears: [144, 145, 146, 150] })
        .then(res => {
          refreshUI();
          if (res?.ok) toast('已解锁：全 54 只共斗试炼 + 前置房主通关 + 信标×3 + 特许令×10');
          else toast('本地共斗已解锁（登录云端账号后可同步服务端共斗房间权限）');
        });
      return;
    }
  }

  // ---- 3. Resource & Item Kits ----
  function addItem(key, qty) {
    const s = S();
    if (!s) return;
    s.items ||= {};
    s.items[key] = Math.min(9999, (s.items[key] || 0) + qty);
  }

  function grantResource(kind) {
    const s = S();
    if (!s) return toast('请先进入游戏存档');

    if (kind === 'money') {
      s.money = Math.min(99_999_999, (s.money || 0) + 500_000);
      refreshUI();
      return toast('已发放 +500,000 金币');
    }
    if (kind === 'honor') {
      addItem('rocket-token', 500);
      refreshUI();
      return toast('已发放 +500 火箭队荣誉币');
    }
    if (kind === 'rp_mega') {
      ctx.COOP_RAID?.addRp?.(10);
      ctx.MEGA_GEAR?.addEnergy?.(100);
      refreshUI();
      return toast('共斗 RP (10/10) 与 Mega 超频能量 (100/100) 已拉满');
    }
    if (kind === 'passes') {
      addItem('coop-pass', 10);
      refreshUI();
      return toast('已发放 🎫 跨日特许令 ×10');
    }
    if (kind === 'ability_kit') {
      addItem(ctx.ABILITIES?.CAPSULE_KEY || 'ability-capsule', 5);
      addItem(ctx.ABILITIES?.PATCH_KEY || 'ability-patch', 5);
      refreshUI();
      return toast('已发放 特性胶囊 ×5 + 特性膏药 ×5');
    }
    if (kind === 'mints') {
      const keys = ctx.NATURES?.MINT_KEYS || [];
      for (const k of keys) addItem(ctx.NATURES.mintId(k), 5);
      refreshUI();
      return toast(`已发放 全套 ${keys.length} 种性格薄荷 各×5`);
    }
    if (kind === 'ev_kit') {
      for (const id of ['hp-up', 'protein', 'iron', 'calcium', 'zinc', 'carbos']) addItem(id, 30);
      addItem('ev-reset-berry', 10);
      refreshUI();
      return toast('已发放 6种EV营养增强剂 各×30 + 清零树果 ×10');
    }
    if (kind === 'genes') {
      const types = ctx.IV_EV?.GENE_TYPES || [];
      for (const t of types) addItem(`gene-${t.key}`, 30);
      refreshUI();
      return toast(`已发放 全 ${types.length} 系基因样本 各×30`);
    }
    if (kind === 'held_kit') {
      const list = ctx.HELD_ITEMS?.CATALOG || [];
      for (const it of list) {
        if (ctx.HELD_ITEMS?.addToBag) ctx.HELD_ITEMS.addToBag(it.id, 3);
        else addItem(`held-${it.id}`, 3);
      }
      refreshUI();
      return toast(`已发放 全 ${list.length} 种携带道具 各×3`);
    }
    if (kind === 'mega_stones') {
      s.mega ||= { g: {}, s: {} };
      s.mega.g ||= {};
      const allKeys = Object.keys(ctx.Mega?.byKey || {});
      for (const k of allKeys) s.mega.g[k] = true;
      ctx.MEGA_GEAR?.addEnergy?.(100);
      refreshUI();
      return toast(`已解锁全部 ${allKeys.length} 颗通用 Mega 石并回满能量`);
    }
    if (kind === 'shards') {
      s.raidShards ||= {};
      for (const id of [144, 145, 146, 150, 151, 249, 250, 384, 483, 493, 716, 717]) {
        s.raidShards[String(id)] = (s.raidShards[String(id)] || 0) + 50;
      }
      refreshUI();
      return toast('已发放热门神兽武器库碎片 各+50');
    }
    if (kind === 'quota_full') {
      const q = ctx.ROCKET_QUOTA?.ensureState?.();
      const cap = ctx.ROCKET_QUOTA?.activeCap?.() || 99;
      if (q) {
        const wasLocked = !ctx.ROCKET_QUOTA?.isRocketUnlocked?.();
        const add = Math.max(0, cap - q.batch.count);
        s.stats ||= {};
        s.stats.caught = (s.stats.caught || 0) + add;
        q.balls = 0;
        q.batch.count = cap;
        q.batch.startedAt = Date.now() - (q.tutorialDone ? 900_000 : 60_000);
        q.batch.lastAt = Date.now();
        q.hqUnlocked = true;
        q.cooldownUntil = 0;
        ctx.ROCKET_QUOTA?.renderBar?.();
        ctx.ROCKET_QUOTA?.renderHq?.();
        if (wasLocked && !q.tutorialDone && !q.storyShown) {
          ctx.ROCKET_QUOTA?.showUnlockStory?.();
        }
      }
      refreshUI();
      return toast(`已模拟配额球耗尽（${cap}/${cap}），可前往火箭队总部提交核验！`);
    }
    if (kind === 'quota_submit_bypass') {
      const q = ctx.ROCKET_QUOTA?.ensureState?.();
      const cap = ctx.ROCKET_QUOTA?.activeCap?.() || 99;
      if (q) {
        if (q.batch.count < cap) {
          const add = cap - q.batch.count;
          s.stats ||= {};
          s.stats.caught = (s.stats.caught || 0) + add;
          q.balls = 0;
          q.batch.count = cap;
        }
        q.hqUnlocked = true;
        q.batch.startedAt = Date.now() - (q.tutorialDone ? 900_000 : 60_000);
        q.cooldownUntil = 0;
        ctx.ROCKET_QUOTA?.submitQuota?.({ devBypassTime: true });
      }
      return;
    }
    if (kind === 'rare_candy') {
      addItem('rare-candy', 20);
      refreshUI();
      return toast('已发放 🍬 神奇糖果 ×20');
    }
  }

  // ---- 4. Server Co-op Schedule / Day-Night & Region Weather Simulation ----
  async function callDevRpc(payload) {
    try {
      if (ctx.COOP_RAID?.callRpc) {
        return await ctx.COOP_RAID.callRpc('dev_coop_override', payload);
      }
      const headers = { 'Content-Type': 'application/json' };
      const token = global.LOCAL_AUTH?.getToken?.();
      if (token) headers.Authorization = `Bearer ${token}`;
      const r = await fetch('/rest/v1/rpc/dev_coop_override', {
        method: 'POST', headers, body: JSON.stringify(payload || {}),
      });
      return await r.json();
    } catch (e) {
      return { error: String(e?.message || e) };
    }
  }

  async function setSchedulePreset(opts, label) {
    const res = await callDevRpc({ action: 'set_clock', ...opts, period: opts.mode === 'real' ? undefined : simPeriod });
    if (res?.ok) {
      lastClockLabel = opts.mode === 'real'
        ? '真实时间'
        : `${label} · ${simPeriod === 'night' ? '🌙暗夜' : '☀️白昼'}`;
      try { await ctx.COOP_RAID?.refreshLobby?.(); } catch {}
      renderBody();
      toast(`共斗排期已切换：${res.schedule?.icon || ''} ${res.schedule?.title || lastClockLabel} (${res.schedule?.resonancePhase === 'night' ? '🌙夜晚' : '☀️白天'})`);
    } else {
      toast(`排期切换失败：${res?.msg || res?.error || '未知错误'}`);
    }
  }

  async function resetCoopLimits() {
    const res = await callDevRpc({ action: 'reset_limits' });
    if (res?.ok) {
      try { await ctx.COOP_RAID?.refreshLobby?.(); } catch {}
      toast('已重置今日建房上限 & 本周免费跨日额度 (2/2)');
    } else {
      toast(`重置失败（请先登录账号）：${res?.error || ''}`);
    }
  }

  function setMapWeather(w) {
    if (!ctx.WEATHER) return toast('天气模块未就绪');
    if (w === 'clear') {
      ctx.WEATHER.clearMapWeather?.();
      toast('已清除模拟天气，恢复地区自然天气');
    } else {
      ctx.WEATHER.setMapWeather?.(w, 2 * 60_000);
      toast(`已强制切换当前路线天气为：${w}（持续 2 分钟，战败时取消）`);
    }
    renderBody();
  }

  async function resetSave(alsoSignOut) {
    const tip = alsoSignOut
      ? '确认清空本地全部存档并退出登录？（用于从零测试「加入火箭队」注册流程）'
      : '确认重置当前存档（含云端存档）并刷新重开 Lv.5 新档？（保留当前账号登录状态）';
    if (typeof global.confirm === 'function' && !global.confirm(tip)) return;
    toast(alsoSignOut ? '正在清档并退出账号…' : '正在重置存档并同步云端…');
    try {
      if (alsoSignOut) {
        try { await ctx.Cloud?.signOut?.(); } catch {}
        try { ctx.Game?.stopSaving?.(); } catch {}
        try { global.onbeforeunload = null; } catch {}
        try { global.localStorage?.clear?.(); } catch {}
      } else {
        try { ctx.Game?.reset?.(); } catch {}
        if (ctx.Cloud?.user && ctx.Cloud?.wipe) {
          try { await ctx.Cloud.wipe(); } catch {}
        } else {
          try { global.localStorage?.removeItem?.(ctx.CONFIG?.SAVE_KEY || 'gachamon-save-v1'); } catch {}
          for (const k of ['pokecatch-cloud-user', 'pokecatch-cloud-pushed', 'pokecatch-cloud-parts', 'pokecatch-cloud-keep']) {
            try { global.localStorage?.removeItem?.(k); } catch {}
          }
        }
        try { global.onbeforeunload = null; } catch {}
        try { ctx.Game?.stopSaving?.(); } catch {}
      }
      try { global.sessionStorage?.setItem?.(STORAGE_KEY, '1'); } catch {}
    } finally {
      global.location?.reload?.();
    }
  }

  function jumpScreen(screenName) {
    try {
      const btn = document.querySelector(`#tabs [data-screen="${screenName}"], [data-screen="${screenName}"]`);
      if (btn) { btn.click(); return; }
      ctx.App?.go?.(screenName);
    } catch {}
  }

  // ---- 5. Styling & Floating UI ----
  function injectStyles() {
    if (document.getElementById('pf-dev-style')) return;
    const style = document.createElement('style');
    style.id = 'pf-dev-style';
    style.textContent = `
      #pf-dev-root {
        position: fixed; right: max(10px, calc(50% - var(--phone-w, 430px) / 2 + 10px)); bottom: calc(76px + env(safe-area-inset-bottom, 0px)); z-index: 99999;
        font-family: system-ui, -apple-system, "Segoe UI", sans-serif;
        font-size: 12px; color: #f3f4f6;
      }
      @media (min-width: 860px) {
        #pf-dev-root { right: 16px; bottom: 16px; }
      }
      #pf-dev-pill {
        display: inline-flex; align-items: center; gap: 6px;
        padding: 8px 13px; border-radius: 999px; cursor: pointer;
        border: 1px solid rgba(239, 68, 68, 0.7);
        background: linear-gradient(135deg, #1f1218, #3b1020);
        color: #fecaca; font-weight: 700; font-size: 12px;
        box-shadow: 0 6px 20px rgba(0, 0, 0, 0.55);
        transition: transform .12s ease, box-shadow .12s ease;
      }
      #pf-dev-pill:hover { transform: translateY(-1px); box-shadow: 0 8px 24px rgba(220, 38, 38, 0.35); }
      #pf-dev-panel {
        width: 392px; max-width: calc(min(100vw, var(--phone-w, 430px)) - 20px);
        max-height: min(70dvh, 560px);
        display: none; flex-direction: column;
        background: rgba(17, 19, 27, 0.96);
        backdrop-filter: blur(10px);
        border: 1px solid rgba(239, 68, 68, 0.55);
        border-radius: 12px; overflow: hidden;
        box-shadow: 0 14px 40px rgba(0, 0, 0, 0.72);
        margin-bottom: 8px;
      }
      #pf-dev-panel.open { display: flex; }
      .pf-dev-hd {
        display: flex; align-items: center; justify-content: space-between;
        padding: 9px 12px;
        background: linear-gradient(90deg, rgba(185, 28, 28, 0.32), rgba(30, 41, 59, 0.6));
        border-bottom: 1px solid rgba(255, 255, 255, 0.08);
      }
      .pf-dev-title { font-weight: 800; font-size: 13px; color: #fca5a5; display: flex; align-items: center; gap: 6px; }
      .pf-dev-close {
        background: rgba(255,255,255,0.08); border: none; color: #d1d5db;
        border-radius: 6px; padding: 3px 8px; cursor: pointer; font-size: 11px;
      }
      .pf-dev-close:hover { background: rgba(239,68,68,0.35); color: #fff; }
      .pf-dev-tabs {
        display: grid; grid-template-columns: repeat(5, 1fr); gap: 4px;
        padding: 7px 8px; background: rgba(0,0,0,0.28);
        border-bottom: 1px solid rgba(255,255,255,0.06);
      }
      .pf-dev-tab {
        padding: 5px 2px; border-radius: 6px; border: 1px solid transparent;
        background: rgba(255,255,255,0.05); color: #9ca3af;
        cursor: pointer; font-size: 11px; font-weight: 600; text-align: center;
      }
      .pf-dev-tab.on {
        background: rgba(220, 38, 38, 0.28); border-color: rgba(248, 113, 113, 0.65); color: #fff;
      }
      .pf-dev-body { padding: 10px 12px; overflow-y: auto; flex: 1; display: flex; flex-direction: column; gap: 10px; }
      .pf-dev-sec-t { font-size: 11px; font-weight: 700; color: #93c5fd; margin-bottom: 5px; letter-spacing: .3px; }
      .pf-dev-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 6px; }
      .pf-dev-grid-3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 5px; }
      .pf-dev-grid-5 { display: grid; grid-template-columns: repeat(5, 1fr); gap: 5px; }
      .pf-dev-btn {
        padding: 6px 8px; border-radius: 7px; cursor: pointer;
        border: 1px solid rgba(255, 255, 255, 0.12);
        background: rgba(31, 41, 55, 0.85); color: #e5e7eb;
        font-size: 11px; font-weight: 600; text-align: center; line-height: 1.3;
        transition: background .1s ease, border-color .1s ease;
      }
      .pf-dev-btn:hover { background: rgba(55, 65, 81, 0.95); border-color: rgba(147, 197, 253, 0.6); }
      .pf-dev-btn.on { background: rgba(220, 38, 38, 0.42); border-color: #f87171; color: #fff; }
      .pf-dev-btn.accent { background: rgba(37, 99, 235, 0.28); border-color: rgba(96, 165, 250, 0.5); }
      .pf-dev-btn.warn { background: rgba(180, 83, 9, 0.28); border-color: rgba(251, 191, 36, 0.5); }
      .pf-dev-btn.full { grid-column: 1 / -1; text-align: left; padding: 7px 10px; }
      .pf-dev-kv {
        display: grid; grid-template-columns: 1fr auto; gap: 4px 8px;
        background: rgba(0,0,0,0.3); padding: 8px 10px; border-radius: 8px;
        font-size: 11px; color: #cbd5e1;
      }
      .pf-dev-kv b { color: #fde68a; }
      #pf-dev-status {
        padding: 6px 12px; font-size: 11px; color: #9ca3af;
        background: rgba(0,0,0,0.38); border-top: 1px solid rgba(255,255,255,0.06);
        white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      }
    `;
    document.head.appendChild(style);
  }

  function renderBody() {
    if (!panelEl) return;
    const body = panelEl.querySelector('.pf-dev-body');
    if (!body) return;

    // Update tab highlight
    panelEl.querySelectorAll('.pf-dev-tab').forEach(t => {
      t.classList.toggle('on', t.dataset.tab === activeTab);
    });

    const s = S();
    const curSp = +(s?.adv?.speed || 1);
    const noAnim = !!ctx.CHEAT?.noAnim;
    const sched = ctx.COOP_RAID?.currentSchedule?.();
    const pillSp = toggleBtn?.querySelector('.pf-dev-sp');
    if (pillSp) pillSp.textContent = `×${curSp}`;

    if (activeTab === 'speed') {
      body.innerHTML = `
        <div>
          <div class="pf-dev-sec-t">⚡ 战斗倍速（当前 ×${curSp}，本地不限上限）</div>
          <div class="pf-dev-grid-5">
            ${[1, 4, 10, 20, 50].map(v => `
              <button class="pf-dev-btn ${curSp === v ? 'on' : ''}" data-act="speed" data-val="${v}">×${v}</button>
            `).join('')}
          </div>
        </div>
        <div>
          <div class="pf-dev-sec-t">🔥 战斗快捷操控</div>
          <div class="pf-dev-grid">
            <button class="pf-dev-btn ${noAnim ? 'on' : ''}" data-act="noanim">${noAnim ? '✅ 无动画极速中' : '🎬 跳过动画极速'}</button>
            <button class="pf-dev-btn warn" data-act="weaken">💥 当前敌方残血(1HP)</button>
            <button class="pf-dev-btn accent" data-act="heal">💊 队伍全员满血清异常</button>
            <button class="pf-dev-btn" data-act="lvl" data-val="add10">⬆ 出战队伍 +10 级</button>
            <button class="pf-dev-btn" data-act="lvl" data-val="50">⭐ 队伍直达 Lv.50</button>
            <button class="pf-dev-btn" data-act="lvl" data-val="100">👑 队伍直达 Lv.100</button>
          </div>
        </div>
      `;
    } else if (activeTab === 'stage') {
      body.innerHTML = `
        <div>
          <div class="pf-dev-sec-t">🗺 一键跃迁测试阶段（按真实解锁门槛补齐前置）</div>
          <div class="pf-dev-grid">
            <button class="pf-dev-btn full" data-act="stage" data-val="kanto_ch5">1️⃣ 关都 Ch.5 — 解锁黑市 + 基因工程 + 培育屋 + 游戏城</button>
            <button class="pf-dev-btn full" data-act="stage" data-val="kanto_clear">2️⃣ 关都通关 + 150 图鉴 — 解锁城都装备 + 每日道馆 + EV</button>
            <button class="pf-dev-btn full" data-act="stage" data-val="hoenn">3️⃣ 丰缘解锁 — 开放全 721 常规特性 + 特性胶囊</button>
            <button class="pf-dev-btn full" data-act="stage" data-val="unova">4️⃣ 合众解锁 — 开放隐藏特性（梦特）+ 特性膏药</button>
            <button class="pf-dev-btn full accent" data-act="stage" data-val="kalos_all">5️⃣ 六地区全通关 — 卡洛斯 Mega 携带装备 + 6地区每日道馆</button>
            <button class="pf-dev-btn full warn" data-act="stage" data-val="coop_all">6️⃣ 共斗全开 — 同步解锁全 54 只试炼 + 三圣鸟房主 + 信标</button>
          </div>
        </div>
        <div>
          <div class="pf-dev-sec-t">🚀 快捷切屏</div>
          <div class="pf-dev-grid-3">
            <button class="pf-dev-btn" data-act="jump" data-val="adventure">⚔ 冒险</button>
            <button class="pf-dev-btn" data-act="jump" data-val="coop">🛰 围剿</button>
            <button class="pf-dev-btn" data-act="jump" data-val="dailygym">🏟 每日道馆</button>
            <button class="pf-dev-btn" data-act="jump" data-val="gems">💎 超级石</button>
            <button class="pf-dev-btn" data-act="jump" data-val="team">🎒 队伍/PC</button>
            <button class="pf-dev-btn" data-act="jump" data-val="dex">📖 图鉴</button>
          </div>
        </div>
      `;
    } else if (activeTab === 'items') {
      body.innerHTML = `
        <div>
          <div class="pf-dev-sec-t">💰 货币与精力</div>
          <div class="pf-dev-grid">
            <button class="pf-dev-btn" data-act="grant" data-val="money">💵 +50万 金币</button>
            <button class="pf-dev-btn warn" data-act="grant" data-val="honor">🪙 +500 荣誉币</button>
            <button class="pf-dev-btn accent" data-act="grant" data-val="rp_mega">🔋 回满 RP & Mega能量</button>
            <button class="pf-dev-btn" data-act="grant" data-val="passes">🎫 +10 跨日特许令</button>
          </div>
        </div>
        <div>
          <div class="pf-dev-sec-t">🎁 养成与装备大礼包</div>
          <div class="pf-dev-grid">
            <button class="pf-dev-btn" data-act="grant" data-val="mints">🌿 全套薄荷 ×5</button>
            <button class="pf-dev-btn" data-act="grant" data-val="ability_kit">💊 胶囊×5 + 膏药×5</button>
            <button class="pf-dev-btn" data-act="grant" data-val="ev_kit">🧪 6种EV×30 + 清零果</button>
            <button class="pf-dev-btn" data-act="grant" data-val="genes">🧬 18系基因样本 ×30</button>
            <button class="pf-dev-btn" data-act="grant" data-val="held_kit">🛡 全携带道具 ×3</button>
            <button class="pf-dev-btn accent" data-act="grant" data-val="mega_stones">💎 解锁全部 Mega 石</button>
            <button class="pf-dev-btn" data-act="grant" data-val="rare_candy">🍬 神奇糖果 ×20</button>
            <button class="pf-dev-btn warn" data-act="grant" data-val="quota_full">🔴 配额球拉满(99/999)</button>
            <button class="pf-dev-btn full" data-act="grant" data-val="quota_submit_bypass">📡 本地测试：跳过冷却立即提交当前配额</button>
            <button class="pf-dev-btn full warn" data-act="grant" data-val="shards">⚡ 热门神兽武器库碎片（三圣鸟/超梦/凤王/烈空坐等 +50）</button>
          </div>
        </div>
      `;
    } else if (activeTab === 'schedule') {
      const themes = ctx.COOP_CATALOG?.WEEKEND_THEMES || [];
      body.innerHTML = `
        <div>
          <div class="pf-dev-sec-t">🕐 共斗昼夜共鸣模拟（当前：${sched?.resonanceLabel || lastClockLabel}）</div>
          <div class="pf-dev-grid">
            <button class="pf-dev-btn ${simPeriod === 'day' ? 'on' : ''}" data-act="period" data-val="day">☀️ 设为白天 (12:00)</button>
            <button class="pf-dev-btn ${simPeriod === 'night' ? 'on' : ''}" data-act="period" data-val="night">🌙 设为夜晚 (22:00)</button>
          </div>
        </div>
        <div>
          <div class="pf-dev-sec-t">📅 模拟周一～周五均衡生态池</div>
          <div class="pf-dev-grid-5">
            ${[['1', '周一'], ['2', '周二'], ['3', '周三'], ['4', '周四'], ['5', '周五']].map(([d, lb]) => `
              <button class="pf-dev-btn" data-act="simday" data-val="${d}">${lb}</button>
            `).join('')}
          </div>
        </div>
        <div>
          <div class="pf-dev-sec-t">🏆 模拟周末 5 套主题活动（+25%荣誉/RP-1/上限3）</div>
          <div class="pf-dev-grid">
            ${themes.map((th, idx) => `
              <button class="pf-dev-btn" data-act="simtheme" data-val="${idx}">${th.icon} ${th.name}</button>
            `).join('')}
            <button class="pf-dev-btn accent" data-act="simreal">🔄 恢复真实时间</button>
            <button class="pf-dev-btn warn" data-act="resetlimits">♻ 重置建房上限&跨日券</button>
          </div>
        </div>
        <div>
          <div class="pf-dev-sec-t">🌦 当前地区全图天气模拟（5分钟）</div>
          <div class="pf-dev-grid-3">
            <button class="pf-dev-btn" data-act="weather" data-val="sun">☀️ 大晴天</button>
            <button class="pf-dev-btn" data-act="weather" data-val="rain">🌧 雨天</button>
            <button class="pf-dev-btn" data-act="weather" data-val="storm">⛈ 雷暴</button>
            <button class="pf-dev-btn" data-act="weather" data-val="sand">🏜 沙暴</button>
            <button class="pf-dev-btn" data-act="weather" data-val="snow">❄️ 降雪</button>
            <button class="pf-dev-btn accent" data-act="weather" data-val="clear">🌤 恢复自然</button>
          </div>
        </div>
      `;
    } else if (activeTab === 'state') {
      const seenKanto = Object.keys(s?.seen || {}).filter(id => +id >= 1 && +id <= 150 && s.seen[id] > 0).length;
      const honor = s?.items?.['rocket-token'] || 0;
      const rp = ctx.COOP_RAID?.getRp?.()?.val ?? '-';
      const megaE = Math.floor(ctx.MEGA_GEAR?.getEnergy?.() ?? 0);
      body.innerHTML = `
        <div class="pf-dev-kv">
          <span>当前倍速</span><b>×${curSp} ${noAnim ? '(无动画)' : ''}</b>
          <span>已解锁章节 / 徽章</span><b>Ch.${s?.adv?.unlocked ?? 0} / ${(s?.adv?.badges || []).length} 枚</b>
          <span>关都已见图鉴</span><b>${seenKanto} / 150</b>
          <span>火箭队荣誉币</span><b>${honor}</b>
          <span>共斗 RP / Mega 能量</span><b>${rp}/10 · ${megaE}/100</b>
          <span>共斗排期状态</span><b>${sched ? `${sched.icon} ${sched.title}` : lastClockLabel}</b>
        </div>
        <div class="pf-dev-grid">
          <button class="pf-dev-btn accent" data-act="save">💾 立即保存存档</button>
          <button class="pf-dev-btn" data-act="pushcloud">☁ 推送云端存档</button>
          <button class="pf-dev-btn warn" data-act="resetsave">🔄 重置存档（保留登录）</button>
          <button class="pf-dev-btn warn" data-act="resetall">💣 清档并退登（测注册）</button>
          <button class="pf-dev-btn full" data-act="exitdev">🚪 退出本地测试模式（隐藏此栏）</button>
        </div>
      `;
    }
  }

  function handleAction(btn) {
    const act = btn.dataset.act;
    const val = btn.dataset.val;
    if (act === 'speed') return setSpeed(val);
    if (act === 'noanim') return toggleNoAnim();
    if (act === 'weaken') return weakenCurrentFoe();
    if (act === 'heal') return healTeam();
    if (act === 'lvl') return setTeamLevel(val);
    if (act === 'stage') return applyStagePreset(val);
    if (act === 'jump') return jumpScreen(val);
    if (act === 'grant') return grantResource(val);
    if (act === 'period') {
      simPeriod = val === 'night' ? 'night' : 'day';
      renderBody();
      toast(`已选模拟时段：${simPeriod === 'night' ? '🌙 夜晚 (22:00)' : '☀️ 白天 (12:00)'}，点击下方星期/主题即可生效`);
      return;
    }
    if (act === 'simday') return setSchedulePreset({ weekday: Number(val) }, `周${['', '一', '二', '三', '四', '五'][+val]}`);
    if (act === 'simtheme') {
      const th = ctx.COOP_CATALOG?.WEEKEND_THEMES?.[+val];
      return setSchedulePreset({ weekendTheme: Number(val) }, th?.name || `主题${+val + 1}`);
    }
    if (act === 'simreal') return setSchedulePreset({ mode: 'real' }, '真实时间');
    if (act === 'resetlimits') return resetCoopLimits();
    if (act === 'weather') return setMapWeather(val);
    if (act === 'save') { refreshUI(); return toast('本地存档已保存'); }
    if (act === 'pushcloud') {
      refreshUI();
      if (!ctx.Cloud?.user) return toast('当前未登录账号，请先点左上角软盘或设置登录');
      Promise.resolve(ctx.Cloud?.saveNow?.()).then(ok => {
        renderBody();
        toast(ok ? '☁ 云端存档同步成功！' : '云端存档失败，请检查登录状态或查看控制台');
      }).catch(() => toast('云端同步失败'));
      return;
    }
    if (act === 'resetsave') return resetSave(false);
    if (act === 'resetall') return resetSave(true);
    if (act === 'exitdev') {
      try { global.sessionStorage?.removeItem(STORAGE_KEY); } catch {}
      const url = new URL(global.location.href);
      url.searchParams.delete('dev');
      global.location.href = url.toString();
    }
  }

  function mountUI() {
    if (typeof document === 'undefined' || !isEnabled()) return;
    if (document.getElementById('pf-dev-root')) return;
    injectStyles();

    rootEl = document.createElement('div');
    rootEl.id = 'pf-dev-root';
    rootEl.innerHTML = `
      <div id="pf-dev-panel">
        <div class="pf-dev-hd">
          <div class="pf-dev-title">🧪 PokeFactory 本地测试工具栏</div>
          <div style="display:flex;gap:5px;align-items:center">
            <button class="pf-dev-close" data-act="resetsave" title="一键重置当前存档并刷新重开">🔄 重置存档</button>
            <button class="pf-dev-close" id="pf-dev-hide">收起</button>
          </div>
        </div>
        <div class="pf-dev-tabs">
          <button class="pf-dev-tab on" data-tab="speed">⚡ 加速</button>
          <button class="pf-dev-tab" data-tab="stage">🗺 阶段</button>
          <button class="pf-dev-tab" data-tab="items">🎒 物资</button>
          <button class="pf-dev-tab" data-tab="schedule">📅 排期</button>
          <button class="pf-dev-tab" data-tab="state">💾 状态</button>
        </div>
        <div class="pf-dev-body"></div>
        <div id="pf-dev-status">提示：仅 localhost/?dev=1 可见 · Alt+D 快速展开/收起</div>
      </div>
      <div style="text-align:right">
        <button id="pf-dev-pill">🧪 测试工具 <span class="pf-dev-sp">×1</span></button>
      </div>
    `;
    document.body.appendChild(rootEl);

    panelEl = rootEl.querySelector('#pf-dev-panel');
    toggleBtn = rootEl.querySelector('#pf-dev-pill');

    const setOpen = (v) => {
      isOpen = !!v;
      panelEl.classList.toggle('open', isOpen);
      if (isOpen) renderBody();
    };

    toggleBtn.addEventListener('click', () => setOpen(!isOpen));
    rootEl.querySelector('#pf-dev-hide').addEventListener('click', () => setOpen(false));
    rootEl.querySelectorAll('.pf-dev-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        activeTab = tab.dataset.tab;
        renderBody();
      });
    });
    panelEl.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-act]');
      if (btn) handleAction(btn);
    });
    global.addEventListener('keydown', (e) => {
      if (e.altKey && (e.key === 'd' || e.key === 'D')) {
        e.preventDefault();
        setOpen(!isOpen);
      }
    });

    renderBody();
  }

  function bind(appScope) {
    if (appScope) ctx = appScope;
    if (bound) return;
    bound = true;
    if (!isEnabled()) return;
    if (typeof document !== 'undefined') {
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', mountUI, { once: true });
      } else {
        setTimeout(mountUI, 150);
      }
    }
  }

  global.DEV_TOOLBAR = {
    isEnabled,
    bind,
    setSpeed,
    applyStagePreset,
    grantResource,
    setSchedulePreset,
    setMapWeather,
    resetSave,
    mountUI,
  };
})(window);
