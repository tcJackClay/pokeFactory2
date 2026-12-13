/* ============================================================================
 * PokeFactory Starpoint Shell Enhancer (Clean & Uncluttered)
 *   - Keeps topbar slim (~52px): only Pokédollars + Rocket Honor Coins
 *   - Makes the topbar Rocket Honor Coin pill clickable -> Rocket HQ
 *   - Highlights the Rocket bottom dock button with warm amber glow when quota is ready
 * ============================================================================ */
(function (global) {
  'use strict';

  let ctx = global;
  let syncTimer = null;

  function sync() {
    if (typeof document === 'undefined') return;

    // Clean up any legacy injected duplicate elements if hot-reloaded
    document.getElementById('wf-tb-quota')?.remove();
    document.getElementById('wf-tb-coins')?.remove();
    document.getElementById('wf-onboard-ribbon')?.remove();

    const RQ = ctx.ROCKET_QUOTA;
    const S = ctx.Game?.S;
    if (!RQ || !S) return;

    const ready = RQ.canSubmit() && RQ.cooldownLeftMs() <= 0;
    const rkOpen = RQ.isRocketUnlocked();

    // Make the built-in Rocket Honor Coin pill in topbar jump straight to Rocket HQ
    const rkPill = document.querySelector('#topbar .side-wallet [data-cur="rocket-token"]');
    if (rkPill && !rkPill.dataset.hqBound) {
      rkPill.dataset.hqBound = '1';
      rkPill.onclick = () => ctx.App?.show?.('rockethq');
    }

    // Warm Amber Hint on Rocket Bottom Dock Button when 99/99 or 999/999 is ready
    const rkGrp = document.querySelector('#tabs .nav-grp[data-grp="rocket"]');
    if (rkGrp) rkGrp.classList.toggle('wf-nav-hint', ready && rkOpen);
  }

  function bind(appScope) {
    if (appScope) ctx = appScope;
    sync();
    if (!syncTimer && typeof setInterval !== 'undefined') {
      syncTimer = setInterval(sync, 1500);
    }
  }

  global.STARPOINT_SHELL = {
    bind,
    sync,
  };
})(window);
