/* ============================================================================
 * PokeFactory Starpoint Shell Enhancer (Option A: Overlapping-Icon Capsules)
 *   - Poké Ball, Gold & Rocket Honor Coin each float a crisp 20px icon on the
 *     left rim of a pure-number capsule (zero cramped inner icons/symbols)
 *   - Gold formatted compactly with uppercase K (e.g. 1842K, 12.5K, 850)
 *   - Rocket Honor Coin & Poké Ball pills click -> Rocket HQ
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

  function ensureTopbarPills() {
    if (typeof document === 'undefined') return null;
    const wallet = document.querySelector('#topbar .side-wallet');
    if (!wallet) return null;

    // Clean any legacy injected nodes
    document.querySelector('#topbar .tb-who #wf-tb-balls')?.remove();
    document.getElementById('wf-tb-quota')?.remove();
    document.getElementById('wf-tb-coins')?.remove();
    document.getElementById('wf-onboard-ribbon')?.remove();

    // Keep bottom dock "队伍/电脑" concise ("队伍") so 430px & 360px never truncate
    const teamLbl = document.querySelector('#tabs button[data-screen="team"] .l');
    if (teamLbl && (teamLbl.textContent === '队伍/电脑' || teamLbl.textContent === 'Équipe/PC')) {
      teamLbl.textContent = '队伍';
    }

    // Ensure gold pill has its floating coin icon & pure-number <b><span id="money">
    const moneySpan = document.getElementById('money');
    const goldPill = moneySpan?.closest('.side-money');
    if (goldPill) {
      goldPill.classList.add('wf-tb-gold-pill');
      if (!goldPill.querySelector('.wf-tb-gold-ic')) {
        const ic = document.createElement('img');
        ic.className = 'wf-tb-gold-ic';
        ic.src = 'assets/items/pokedollar-coin.svg';
        ic.alt = '';
        goldPill.insertBefore(ic, goldPill.firstChild);
      }
      // Strip any stray "₽" text node inside <b> so capsule displays pure digits
      const b = moneySpan.parentElement;
      if (b) {
        [...b.childNodes].forEach(n => {
          if (n.nodeType === 3 && n.textContent.trim()) n.textContent = '';
        });
      }
    }

    // Ensure Poké Ball overlapping-icon capsule exists first in .side-wallet
    let ballPill = wallet.querySelector('#wf-tb-ball-pill');
    if (!ballPill) {
      ballPill = document.createElement('button');
      ballPill.type = 'button';
      ballPill.id = 'wf-tb-ball-pill';
      ballPill.className = 'side-money wf-tb-ball-pill';
      ballPill.innerHTML = `<img src="assets/items/poke-ball.png" alt=""><b id="wf-tb-btxt">99/99</b>`;
      ballPill.onclick = (ev) => {
        if (!ctx.ROCKET_QUOTA?.isRocketUnlocked?.()) return;
        ev.stopPropagation();
        ctx.App?.show?.('rockethq');
      };
      wallet.insertBefore(ballPill, wallet.firstChild);
    }
    return ballPill;
  }

  function sync() {
    if (typeof document === 'undefined') return;

    const S = ctx.Game?.S;
    const RQ = ctx.ROCKET_QUOTA;
    const ballPill = ensureTopbarPills();

    // 1. Format Gold as pure compact K-digits (exact full value in tooltip)
    const moneyEl = document.getElementById('money');
    if (moneyEl && S && Number.isFinite(Number(S.money))) {
      const compact = fmtK(S.money);
      if (moneyEl.textContent !== compact) moneyEl.textContent = compact;
      const box = moneyEl.closest('.side-money');
      if (box) box.title = `金币：${Math.floor(Number(S.money)).toLocaleString()} ₽`;
    }

    // 2. Sync Poké Ball capsule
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
          rkPill.title = `火箭队荣誉币：${Number(rawTok || 0).toLocaleString()}（点击前往总部）`;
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
