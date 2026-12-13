/* ============================================================================
 * PokeFactory Starpoint Shell Enhancer
 * Mirrors D:/02/web-starpoint App.tsx + TutorialGuide.tsx header & guidance:
 *   - Topbar Quota Mini-Bar + Quick HQ "+" button + Stacked Honor Coin Pill
 *   - Compact Progressive Top Onboarding Ribbon during 99-ball recruit trial
 *   - Pulsing Amber Tutorial/Ready Hint on Rocket Bottom Dock button
 * Non-invasive: preserves all existing DOM IDs, bindings & game logic.
 * ============================================================================ */
(function (global) {
  'use strict';

  let ctx = global;
  let syncTimer = null;

  function ensureTopbarWidgets() {
    if (typeof document === 'undefined') return;
    const tb = document.getElementById('topbar');
    if (!tb) return;

    // 1. Live Quota Mini-Bar under Trainer Name (mirrors Starpoint Stamina bar + "+" button)
    const who = tb.querySelector('.tb-who');
    if (who && !who.querySelector('#wf-tb-quota')) {
      const qEl = document.createElement('div');
      qEl.id = 'wf-tb-quota';
      qEl.className = 'wf-tb-quota';
      qEl.innerHTML = `
        <span class="wf-tb-qbadge" id="wf-tb-qbadge">球</span>
        <div class="wf-tb-qtrack"><i class="wf-tb-qfill" id="wf-tb-qfill" style="width:100%"></i></div>
        <span class="wf-tb-qtxt" id="wf-tb-qtxt">99/99</span>
        <button type="button" class="wf-tb-qgo" id="wf-tb-qgo" title="前往火箭队总部上交" hidden>+</button>
      `;
      who.appendChild(qEl);
      const goBtn = qEl.querySelector('#wf-tb-qgo');
      if (goBtn) {
        goBtn.onclick = (ev) => {
          ev.stopPropagation();
          ctx.App?.show?.('rockethq');
        };
      }
    }

    // 2. Stacked Rocket Honor Coin Pill inside .side-wallet (mirrors Starpoint 2nd currency pill)
    const wallet = tb.querySelector('.side-wallet');
    if (wallet && !wallet.querySelector('#wf-tb-coins')) {
      const pill = document.createElement('button');
      pill.type = 'button';
      pill.id = 'wf-tb-coins';
      pill.className = 'wf-tb-coin-pill';
      pill.title = '火箭队荣誉币（点击前往总部）';
      pill.hidden = true;
      pill.innerHTML = `<img src="assets/items/rocket-token.svg" alt=""><span id="wf-tb-coins-n">0</span>`;
      pill.onclick = () => ctx.App?.show?.('rockethq');
      wallet.appendChild(pill);
    }
  }

  function ensureOnboardingRibbon() {
    if (typeof document === 'undefined') return null;
    const app = document.getElementById('app');
    const tb = document.getElementById('topbar');
    if (!app || !tb) return null;
    let rib = document.getElementById('wf-onboard-ribbon');
    if (!rib) {
      rib = document.createElement('div');
      rib.id = 'wf-onboard-ribbon';
      rib.hidden = true;
      tb.insertAdjacentElement('afterend', rib);
    }
    return rib;
  }

  function sync() {
    if (typeof document === 'undefined') return;
    ensureTopbarWidgets();
    const RQ = ctx.ROCKET_QUOTA;
    const S = ctx.Game?.S;
    if (!RQ || !S) return;

    const q = RQ.ensureState?.();
    if (!q) return;

    const tut = RQ.isTutorial();
    const cap = q.cap || (tut ? 99 : 999);
    const balls = q.balls ?? cap;
    const caught = q.batch?.count ?? 0;
    const ready = RQ.canSubmit() && RQ.cooldownLeftMs() <= 0;
    const rkOpen = RQ.isRocketUnlocked();

    // Update Topbar Quota Mini-Bar
    const qBadge = document.getElementById('wf-tb-qbadge');
    const qFill = document.getElementById('wf-tb-qfill');
    const qTxt = document.getElementById('wf-tb-qtxt');
    const qGo = document.getElementById('wf-tb-qgo');
    if (qBadge) qBadge.textContent = tut ? '试炼' : '配额';
    if (qFill) {
      const pct = Math.min(100, Math.round((balls / Math.max(1, cap)) * 100));
      qFill.style.width = `${ready ? 100 : pct}%`;
      qFill.classList.toggle('ready', ready);
    }
    if (qTxt) qTxt.textContent = `${balls}/${cap}`;
    if (qGo) {
      qGo.hidden = !rkOpen;
      qGo.textContent = ready ? '!' : '+';
      qGo.classList.toggle('pulse', ready);
    }

    // Update Topbar Honor Coin Pill (hidden while Rocket nav is still locked!)
    const coinPill = document.getElementById('wf-tb-coins');
    const coinNum = document.getElementById('wf-tb-coins-n');
    const tokens = ctx.Game?.itemCount ? ctx.Game.itemCount('rocket-token') : (S.items?.['rocket-token'] || 0);
    if (coinPill) coinPill.hidden = !rkOpen && tokens <= 0;
    if (coinNum) coinNum.textContent = Number(tokens || 0).toLocaleString();

    // Update Rocket Bottom Dock Pulsing Amber Hint (Starpoint isTutorialHint parity)
    const rkGrp = document.querySelector('#tabs .nav-grp[data-grp="rocket"]');
    if (rkGrp) rkGrp.classList.toggle('wf-nav-hint', ready && rkOpen);

    // Update Compact Top Progressive Onboarding Ribbon (shown ONLY during 99-ball recruit trial)
    const rib = ensureOnboardingRibbon();
    if (rib) {
      if (!tut) {
        rib.hidden = true;
      } else {
        rib.hidden = false;
        const pct = Math.min(100, Math.round((caught / 99) * 100));
        const step = ready ? 2 : 1;
        const onHq = !!document.querySelector('#screen-rockethq.active');
        rib.innerHTML = `
          <div class="wf-ob-top">
            <div class="wf-ob-left">
              <span class="wf-ob-pill">新兵试炼 ${step}/2</span>
              <span class="wf-ob-title">${ready ? '前往火箭队总部提交考核' : '使用 99 颗新兵球捕获宝可梦'}</span>
            </div>
            <span class="wf-ob-count">${caught}/99</span>
          </div>
          <p class="wf-ob-desc"><strong>坂木老大：</strong>${
            ready
              ? '99 只已到手，总部通道已开放——点击前往「总部上交」完成入队核验！'
              : '带队冒险捕获 99 只宝可梦（仅成功捕获得计），满额立即解锁火箭队总部权限。'
          }</p>
          <div class="wf-ob-bot">
            <div class="wf-ob-prog-wrap">
              <div class="wf-ob-bar"><i style="width:${pct}%"></i></div>
              <span class="wf-ob-reward">晋升奖：+1 荣誉币 & 999 颗正式球</span>
            </div>
            ${
              ready
                ? (onHq
                    ? `<span class="wf-ob-pill" style="background:linear-gradient(180deg,#34d399,#059669)">当前页可提交 ✓</span>`
                    : `<button type="button" class="wf-btn wf-btn-gold wf-ob-cta" id="wf-ob-go">总部上交 →</button>`)
                : `<span class="wf-ob-count">${pct}%</span>`
            }
          </div>
        `;
        const obGo = rib.querySelector('#wf-ob-go');
        if (obGo) obGo.onclick = () => ctx.App?.show?.('rockethq');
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
    bind,
    sync,
  };
})(window);
