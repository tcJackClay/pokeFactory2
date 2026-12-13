(function (global) {
  'use strict';

  let ctx = global;

  function esc(s) {
    return ctx.UI?.esc ? ctx.UI.esc(s) : String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function isCoopOpen() { return !!ctx.COOP_RAID?.isHubUnlocked?.(); }
  function isDailyGymOpen() { return !!ctx.DAILY_GYM?.isUnlocked?.(); }
  function isMegaRaidOpen() { return !!ctx.MegaRaid?.unlocked?.(); }

  function hasAnyUnlocked() {
    return isCoopOpen() || isDailyGymOpen() || isMegaRaidOpen();
  }

  function dailyGymLeft() {
    if (!isDailyGymOpen()) return 0;
    try {
      return (ctx.DAILY_GYM.allTodayChallenges() || []).filter(c => !c.done).length;
    } catch { return 0; }
  }

  function totalBadge() {
    return dailyGymLeft();
  }

  function monSprite(id, shiny = false) {
    if (ctx.UI?.monSrc) return ctx.UI.monSrc(id, shiny);
    return `assets/pokemon/${id}.png`;
  }

  function formatCountdown(ms) {
    const sec = Math.max(0, Math.floor((ms || 0) / 1000));
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    if (h > 0) return `${h}h ${m}m`;
    return `${m}m`;
  }

  function buildCards() {
    const cards = [];

    // 1. 围剿 (Legendary Co-op Raid)
    if (isCoopOpen()) {
      const sched = ctx.COOP_RAID?.currentSchedule?.() || {};
      const rp = ctx.COOP_RAID?.getRp ? ctx.COOP_RAID.getRp() : 10;
      const inRoom = !!ctx.COOP_RAID?.hasActiveRoom?.();
      const ids = (sched.activeBossIds || [150, 145, 144]).slice(0, 3);
      const shortTheme = sched.isWeekend
        ? `${sched.icon || '🔥'} 周末 · ${sched.theme?.name || '主题作战'}`
        : `${sched.icon || '⚡'} ${(sched.title?.split('·')[1] || sched.title || '今日围剿').trim()}`;
      const resLabel = sched.resonancePhase === 'day' ? '☀️ 白昼+20%' : '🌙 暗夜+20%';
      const statusLine = inRoom ? `⚔ 战线进行中 · RP ${rp}/10` : `RP ${rp}/10 · ${resLabel}`;
      cards.push({
        id: 'coop',
        priority: inRoom ? 0 : (sched.isWeekend ? 1 : 2),
        done: false,
        accent: '#99535c',
        bg: 'assets/bg/scenes/11-approche-ligue-710x400.webp',
        title: '围剿',
        badge: shortTheme,
        badgeTone: sched.isWeekend ? 'gold' : 'red',
        sub: statusLine,
        sprites: ids.map(id => monSprite(id, false)),
      });
    }

    // 2. 每日道馆 (6v6 Daily Gym)
    if (isDailyGymOpen()) {
      const list = ctx.DAILY_GYM?.allTodayChallenges?.() || [];
      const total = list.length;
      const leftList = list.filter(c => !c.done);
      const left = leftList.length;
      const pick = leftList[0] || list[0] || null;
      const sprites = [];
      if (pick?.sprite) sprites.push(`assets/trainers/${pick.sprite}.png`);
      if (pick?.team?.length) {
        const ace = pick.team[pick.team.length - 1];
        if (ace?.[0]) sprites.push(monSprite(ace[0], false));
      }
      cards.push({
        id: 'dailygym',
        priority: left > 0 ? 3 : 20,
        done: total > 0 && left === 0,
        accent: '#5a7d9a',
        bg: 'assets/bg/scenes/05-pont-pepite-v2-710x400.webp',
        title: '每日道馆',
        badge: left > 0 ? `今日余 ${left}/${total}` : '✓ 今日已清空',
        badgeTone: left > 0 ? 'blue' : 'done',
        sub: '6v6 满编 · 努力值增强剂',
        sprites,
        trainerLead: !!pick?.sprite,
      });
    }

    // 3. Mega 团战 (Mega Raid)
    if (isMegaRaidOpen()) {
      const bossId = ctx.MegaRaid?.boss?.() || ctx.MegaRaid?.BOSSES?.[0] || 71501;
      const bossName = ctx.Game?.DEX?.[bossId]?.name || 'Mega 头目';
      const endAt = ctx.MegaRaid?.weekEnds?.() || 0;
      const endMs = endAt ? (endAt - Date.now()) : 0;
      const badge = endMs > 0 ? `${bossName} · ${formatCountdown(endMs)}` : bossName;
      cards.push({
        id: 'raid',
        priority: 4,
        done: false,
        accent: '#746894',
        bg: 'assets/bg/scenes/16-tour-pokemon-710x400.webp',
        title: 'Mega 团战',
        badge,
        badgeTone: 'purple',
        sub: 'Mega 进化石 · 团战挑战',
        sprites: [monSprite(bossId, false)],
      });
    }

    cards.sort((a, b) => a.priority - b.priority);
    return cards;
  }

  function render() {
    const root = document.getElementById('activities-root');
    if (!root) return;
    const cards = buildCards();
    if (!cards.length) {
      root.innerHTML = `<div class="act-hub"><div class="act-empty">暂无已解锁活动</div></div>`;
      return;
    }

    const html = cards.map(c => {
      const sprHtml = c.sprites.map((src, idx) =>
        `<img class="act-spr ${c.trainerLead && idx === 0 ? 'tr' : 'mon'} s${idx}" src="${esc(src)}" alt="" loading="lazy">`
      ).join('');
      return `<button type="button" class="act-card ${c.done ? 'done' : ''}" data-act-go="${esc(c.id)}" data-act-tone="${esc(c.badgeTone)}">
        <div class="act-bg" style="background-image:url('${esc(c.bg)}')"></div>
        <div class="act-veil"></div>
        <div class="act-info">
          <div class="act-top">
            <span class="act-title">${esc(c.title)}</span>
            <span class="act-pill ${esc(c.badgeTone)}">${esc(c.badge)}</span>
          </div>
          <div class="act-sub">${esc(c.sub)}</div>
        </div>
        <div class="act-art">${sprHtml}</div>
        <span class="act-go-ic" aria-hidden="true">›</span>
      </button>`;
    }).join('');

    root.innerHTML = `<div class="act-hub">
      <div class="act-head"><h2>⚔ 活动</h2></div>
      <div class="act-list">${html}</div>
    </div>`;

    root.querySelectorAll('[data-act-go]').forEach(btn => {
      btn.onclick = () => {
        const target = btn.dataset.actGo;
        if (target) ctx.App?.show?.(target);
      };
    });
  }

  // Inject or update merged top switcher bars (Shop+Market, Friends+Trade) and "← 活动" return bars
  function ensureMergeBar(screenId, barId, tabs, activeKey) {
    const sec = document.getElementById(screenId);
    if (!sec) return;
    let bar = sec.querySelector(`#${barId}`);
    if (!tabs || tabs.length < 2) {
      if (bar) bar.remove();
      return;
    }
    if (!bar) {
      bar = document.createElement('div');
      bar.id = barId;
      bar.className = 'pf-merge-tabs';
      sec.insertBefore(bar, sec.firstChild);
    }
    bar.innerHTML = tabs.map(tb =>
      `<button type="button" class="pf-mtab ${tb.key === activeKey ? 'on' : ''}" data-mt-go="${tb.key}">` +
      `<span>${esc(tb.label)}</span>${tb.badge ? `<em class="pf-mbadge">${tb.badge}</em>` : ''}</button>`
    ).join('');
    bar.querySelectorAll('[data-mt-go]').forEach(b => {
      b.onclick = () => {
        const k = b.dataset.mtGo;
        if (k && k !== activeKey) ctx.App?.show?.(k);
      };
    });
  }

  function ensureBackBar(screenId) {
    const sec = document.getElementById(screenId);
    if (!sec) return;
    let bar = sec.querySelector('.pf-back-bar');
    if (!bar) {
      bar = document.createElement('div');
      bar.className = 'pf-back-bar';
      bar.innerHTML = `<button type="button" class="pf-back-act">← 返回活动</button>`;
      bar.querySelector('button').onclick = () => ctx.App?.show?.('activities');
      sec.insertBefore(bar, sec.firstChild);
    }
  }

  function syncShell(currentScreen) {
    const marketOpen = !!ctx.ROCKET_MARKET?.isUnlocked?.();
    const supplyTabs = marketOpen
      ? [{ key: 'shop', label: '🏪 商店' }, { key: 'market', label: '🕶 黑市' }]
      : null;
    ensureMergeBar('screen-shop', 'pf-mt-supply-shop', supplyTabs, 'shop');
    ensureMergeBar('screen-market', 'pf-mt-supply-mkt', supplyTabs, 'market');

    const frBadge = ctx.Screens?.friends?.incoming?.() || 0;
    const trBadge = currentScreen === 'trade' ? 0 : (ctx.Screens?.trade?.npcBadge?.() || 0);
    const socialTabs = [
      { key: 'friends', label: '👥 好友', badge: frBadge },
      { key: 'trade', label: '🔄 交易', badge: trBadge },
    ];
    ensureMergeBar('screen-friends', 'pf-mt-social-fr', socialTabs, 'friends');
    ensureMergeBar('screen-trade', 'pf-mt-social-tr', socialTabs, 'trade');

    ensureBackBar('screen-coop');
    ensureBackBar('screen-dailygym');
    ensureBackBar('screen-raid');
  }

  function enter() {
    if (!hasAnyUnlocked()) {
      ctx.App?.show?.('adventure');
      return;
    }
    render();
  }

  function bind(appScope) {
    if (appScope) ctx = appScope;
  }

  global.ACTIVITY_HUB = {
    bind,
    hasAnyUnlocked,
    totalBadge,
    render,
    enter,
    syncShell,
  };
})(window);
