/* ============================================================================
 * PokeFactory Starpoint Shell Enhancer (Aligned to D:/02/web-starpoint Topbar)
 *   - Compact k-formatter for Pokédollars (e.g. 1,842,753 -> 1842k, 12,500 -> 12.5k)
 *   - Unified-font Poké Ball quota counter under Trainer Name (mirrors Starpoint stamina row)
 *   - Clickable topbar Rocket Honor Coin pill & Poké Ball counter -> Rocket HQ
 *   - Warm Amber ready-to-submit hint on Rocket bottom dock button
 * ============================================================================ */
(function (global) {
  'use strict';

  let ctx = global;
  let syncTimer = null;

  function fmtK(val) {
    const num = Math.floor(Number(val) || 0);
    const abs = Math.abs(num);
    if (abs < 1000) return String(num);
    if (abs < 100_000) {
      const k = (num / 1000).toFixed(1).replace(/\.0$/, '');
      return `${k}k`;
    }
    if (abs < 10_000_000) {
      return `${Math.floor(num / 1000)}k`;
    }
    const m = (num / 1_000_000).toFixed(1).replace(/\.0$/, '');
    return `${m}M`;
  }

  function ensureBallCounter() {
    if (typeof document === 'undefined') return null;
    const tb = document.getElementById('topbar');
    const who = tb?.querySelector('.tb-who');
    if (!who) return null;
    let row = who.querySelector('#wf-tb-balls');
    if (!row) {
      row = document.createElement('div');
      row.id = 'wf-tb-balls';
      row.className = 'wf-tb-balls';
      row.innerHTML = `
        <img class="wf-tb-bic" src="assets/items/poke-ball.png" alt="">
        <span class="wf-tb-btrack"><i class="wf-tb-bfill" id="wf-tb-bfill" style="width:100%"></i></span>
        <span class="wf-tb-btxt" id="wf-tb-btxt">99/99</span>
      `;
      row.onclick = (ev) => {
        if (!ctx.ROCKET_QUOTA?.isRocketUnlocked?.()) return;
        ev.stopPropagation();
        ctx.App?.show?.('rockethq');
      };
      who.appendChild(row);
    }
    return row;
  }

  function sync() {
    if (typeof document === 'undefined') return;

    // Clean any legacy injected duplicate elements
    document.getElementById('wf-tb-quota')?.remove();
    document.getElementById('wf-tb-coins')?.remove();
    document.getElementById('wf-onboard-ribbon')?.remove();

    const S = ctx.Game?.S;
    const RQ = ctx.ROCKET_QUOTA;

    // 1. Keep #money compact in k-format with exact full number in tooltip
    const moneyEl = document.getElementById('money');
    if (moneyEl && S && Number.isFinite(Number(S.money))) {
      const compact = fmtK(S.money);
      if (moneyEl.textContent !== compact) moneyEl.textContent = compact;
      const box = moneyEl.closest('.side-money');
      if (box) box.title = `${Math.floor(Number(S.money)).toLocaleString()} ₽`;
    }

    // 2. Keep Poké Ball counter row synced under Trainer Name
    const ballRow = ensureBallCounter();
    if (ballRow && RQ && S) {
      const q = RQ.ensureState?.();
      if (q) {
        const cap = q.cap || (RQ.isTutorial() ? 99 : 999);
        const balls = q.balls ?? cap;
        const ready = RQ.canSubmit() && RQ.cooldownLeftMs() <= 0;
        const rkOpen = RQ.isRocketUnlocked();
        const pct = Math.min(100, Math.round((balls / Math.max(1, cap)) * 100));
        const fill = document.getElementById('wf-tb-bfill');
        const txt = document.getElementById('wf-tb-btxt');
        if (fill) {
          fill.style.width = `${ready ? 100 : pct}%`;
          fill.classList.toggle('ready', ready);
        }
        if (txt) {
          txt.textContent = `${balls}/${cap}`;
          txt.classList.toggle('ready', ready);
        }
        ballRow.classList.toggle('clickable', rkOpen);
        ballRow.title = rkOpen ? '点击前往火箭队总部上交核验' : `新兵试炼球 ${balls}/${cap}`;

        // 3. Clickable built-in Rocket Honor Coin pill -> Rocket HQ (and compact if >= 100k)
        const rkPill = document.querySelector('#topbar .side-wallet [data-cur="rocket-token"]');
        if (rkPill) {
          if (!rkPill.dataset.hqBound) {
            rkPill.dataset.hqBound = '1';
            rkPill.onclick = () => ctx.App?.show?.('rockethq');
          }
          const b = rkPill.querySelector('b');
          const rawTok = ctx.Game?.itemCount ? ctx.Game.itemCount('rocket-token') : (S.items?.['rocket-token'] || 0);
          if (b && rawTok >= 10_000) b.textContent = fmtK(rawTok);
        }

        // 4. Warm Amber Hint on Rocket Bottom Dock Button when ready to submit
        const rkGrp = document.querySelector('#tabs .nav-grp[data-grp="rocket"]');
        if (rkGrp) rkGrp.classList.toggle('wf-nav-hint', ready && rkOpen);
      }
    }
  }

  function bind(appScope) {
    if (appScope) ctx = appScope;
    sync();
    if (!syncTimer && typeof setInterval !== 'undefined') {
      syncTimer = setInterval(sync, 1200);
    }
  }

  global.STARPOINT_SHELL = {
    fmtK,
    bind,
    sync,
  };
})(window);
