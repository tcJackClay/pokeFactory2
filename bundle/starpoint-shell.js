/* ============================================================================
 * PokeFactory Starpoint Shell Enhancer (Single-Row Capsule Topbar)
 *   - All topbar info displayed in one single horizontal row of uniform capsules
 *   - Gold formatted as "货币符号 + 金额 + K" (e.g. ₽1842K, ₽12.5K, ₽850)
 *   - Poké Ball count pill placed right inside the topbar single-row capsule strip
 *   - Rocket Honor Coin pill & Poké Ball pill click -> Rocket HQ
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
      return `${k}K`;
    }
    if (abs < 10_000_000) {
      return `${Math.floor(num / 1000)}K`;
    }
    const m = (num / 1_000_000).toFixed(1).replace(/\.0$/, '');
    return `${m}M`;
  }

  function ensureBallPill() {
    if (typeof document === 'undefined') return null;
    const wallet = document.querySelector('#topbar .side-wallet');
    if (!wallet) return null;
    // Clean legacy ball row if previously attached under .tb-who
    document.querySelector('#topbar .tb-who #wf-tb-balls')?.remove();
    let pill = wallet.querySelector('#wf-tb-ball-pill');
    if (!pill) {
      pill = document.createElement('button');
      pill.type = 'button';
      pill.id = 'wf-tb-ball-pill';
      pill.className = 'side-money wf-tb-ball-pill';
      pill.innerHTML = `<img src="assets/items/poke-ball.png" alt=""><b id="wf-tb-btxt">99/99</b>`;
      pill.onclick = (ev) => {
        if (!ctx.ROCKET_QUOTA?.isRocketUnlocked?.()) return;
        ev.stopPropagation();
        ctx.App?.show?.('rockethq');
      };
      wallet.insertBefore(pill, wallet.firstChild);
    }
    return pill;
  }

  function sync() {
    if (typeof document === 'undefined') return;

    document.getElementById('wf-tb-quota')?.remove();
    document.getElementById('wf-tb-coins')?.remove();
    document.getElementById('wf-onboard-ribbon')?.remove();

    const S = ctx.Game?.S;
    const RQ = ctx.ROCKET_QUOTA;

    // 1. Format Pokédollars as "₽ + amount + K" (exact full value in tooltip)
    const moneyEl = document.getElementById('money');
    if (moneyEl && S && Number.isFinite(Number(S.money))) {
      const compact = fmtK(S.money);
      if (moneyEl.textContent !== compact) moneyEl.textContent = compact;
      const box = moneyEl.closest('.side-money');
      if (box) box.title = `₽${Math.floor(Number(S.money)).toLocaleString()}`;
    }

    // 2. Sync Poké Ball capsule inside single-row .side-wallet
    const ballPill = ensureBallPill();
    if (ballPill && RQ && S) {
      const q = RQ.ensureState?.();
      if (q) {
        const cap = q.cap || (RQ.isTutorial() ? 99 : 999);
        const balls = q.balls ?? cap;
        const ready = RQ.canSubmit() && RQ.cooldownLeftMs() <= 0;
        const rkOpen = RQ.isRocketUnlocked();
        const txt = document.getElementById('wf-tb-btxt');
        if (txt) txt.textContent = `${balls}/${cap}`;
        ballPill.classList.toggle('ready', ready);
        ballPill.classList.toggle('clickable', rkOpen);
        ballPill.title = rkOpen
          ? `配额精灵球 ${balls}/${cap}（点击前往火箭队总部上交）`
          : `新兵试炼球 ${balls}/${cap}`;

        // 3. Built-in Rocket Honor Coin pill -> compact if >= 10k & clickable to Rocket HQ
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
