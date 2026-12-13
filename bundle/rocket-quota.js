(function (global) {
  'use strict';

  const TUTORIAL_CAP = 99;
  const REGULAR_CAP = 999;
  const CAP = REGULAR_CAP;
  const SUBMIT_COOLDOWN_MS = 4 * 3_600_000; // 4-hour CD for regular 999-ball submissions
  let ctx = global;
  let submitting = false;
  let cdTimer = null;

  function formatCd(ms) {
    const s = Math.max(0, Math.ceil(ms / 1000));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    if (h > 0) return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }

  function formatWaitText(ms) {
    const s = Math.max(0, Math.ceil(ms / 1000));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    return h > 0 ? `${h} 小时 ${m} 分` : m > 0 ? `${m} 分 ${r} 秒` : `${s} 秒`;
  }

  function freshBatch(now = Date.now()) {
    return { count: 0, shiny: 0, legend: 0, dup: 0, startedAt: now, lastAt: now };
  }

  function ensureState() {
    const S = ctx.Game?.S;
    if (!S) return null;
    if (!S.rocketQuota || typeof S.rocketQuota !== 'object') {
      S.rocketQuota = {
        balls: TUTORIAL_CAP,
        cap: TUTORIAL_CAP,
        seq: 0,
        tutorialDone: false,
        hqUnlocked: false,
        storyShown: false,
        carryPts: 0,
        cooldownUntil: 0,
        batch: freshBatch(),
      };
    }
    const q = S.rocketQuota;
    q.seq = Math.max(0, Math.floor(Number(q.seq) || 0));
    if (q.seq >= 1) {
      q.tutorialDone = true;
      q.hqUnlocked = true;
      q.storyShown = true;
    } else {
      q.tutorialDone = !!q.tutorialDone;
    }
    const activeCap = q.tutorialDone ? REGULAR_CAP : TUTORIAL_CAP;
    q.cap = activeCap;
    if (!Number.isFinite(Number(q.balls))) q.balls = activeCap;
    q.balls = Math.max(0, Math.min(activeCap, Math.floor(Number(q.balls))));
    q.carryPts = Math.max(0, Math.floor(Number(q.carryPts) || 0));
    if (!q.batch || typeof q.batch !== 'object') q.batch = freshBatch();
    q.batch.count = Math.max(0, Math.min(activeCap, Math.floor(Number(q.batch.count) || 0)));
    q.batch.shiny = Math.max(0, Math.floor(Number(q.batch.shiny) || 0));
    q.batch.legend = Math.max(0, Math.floor(Number(q.batch.legend) || 0));
    q.batch.dup = Math.max(0, Math.floor(Number(q.batch.dup) || 0));
    if (!q.batch.startedAt) q.batch.startedAt = Date.now();
    if (q.tutorialDone || q.batch.count >= activeCap || q.balls <= 0) q.hqUnlocked = true;
    return q;
  }

  function activeCap() {
    const q = ensureState();
    return q ? q.cap : TUTORIAL_CAP;
  }

  function isTutorial() {
    const q = ensureState();
    return !!(q && !q.tutorialDone);
  }

  function isRocketUnlocked() {
    const q = ensureState();
    if (!q) return false;
    return !!(q.tutorialDone || q.hqUnlocked || q.seq >= 1 || q.batch.count >= TUTORIAL_CAP || q.balls <= 0);
  }

  function ballsLeft() {
    const q = ensureState();
    return q ? q.balls : TUTORIAL_CAP;
  }

  function batchCount() {
    const q = ensureState();
    return q ? q.batch.count : 0;
  }

  function canCapture() {
    const q = ensureState();
    return !q || q.balls > 0;
  }

  function canSubmit() {
    const q = ensureState();
    return !!(q && (q.batch.count >= q.cap || q.balls <= 0));
  }

  function skipReason() {
    const cap = activeCap();
    return isTutorial()
      ? `新兵试炼已满 ${cap}/${cap}，请前往「火箭队 → 总部上交」通过考核！`
      : `配额球已满 ${cap}/${cap}，请前往「火箭队 → 总部上交」核验补领！`;
  }

  function cooldownLeftMs() {
    const q = ensureState();
    if (!q || !q.tutorialDone) return 0;
    const until = Number(q.cooldownUntil || 0);
    return Math.max(0, until - Date.now());
  }

  function syncCdTimer() {
    const needTick = !isTutorial() && cooldownLeftMs() > 0;
    if (needTick && !cdTimer && typeof setInterval !== 'undefined') {
      cdTimer = setInterval(() => {
        if (cooldownLeftMs() <= 0) {
          clearInterval(cdTimer);
          cdTimer = null;
        }
        renderBar();
        renderHq();
      }, 1000);
    } else if (!needTick && cdTimer) {
      clearInterval(cdTimer);
      cdTimer = null;
    }
  }

  function showStoryModal({ badge, title, lines, chips = [], primaryLabel, onPrimary, secondaryLabel }) {
    if (typeof document === 'undefined') return;
    const existing = document.getElementById('rq-story-overlay');
    if (existing) existing.remove();
    const wrap = document.createElement('div');
    wrap.id = 'rq-story-overlay';
    wrap.className = 'rq-story-back';
    wrap.innerHTML = `
      <div class="rq-story-card" role="dialog" aria-modal="true">
        <div class="rq-story-ribbon">
          <div class="rq-story-badge">${badge}</div>
          ${secondaryLabel ? `<button type="button" class="wf-btn wf-btn-slate rq-story-x" style="padding:3px 8px;font-size:11px">✕</button>` : ''}
        </div>
        <div class="rq-story-inner">
          <div class="rq-story-head">
            <div class="rq-story-av"><img src="assets/trainers/still/giovanni.png" alt="坂木"></div>
            <div class="rq-story-who">
              <b>坂木老大</b>
              <span>${title}</span>
            </div>
          </div>
          <div class="rq-story-body">
            ${lines.map(l => `<p>${l}</p>`).join('')}
          </div>
          ${chips.length ? `<div class="rq-story-chips">${chips.map(c => `<span>${c}</span>`).join('')}</div>` : ''}
          <div class="rq-story-acts">
            <button type="button" class="wf-btn wf-btn-gold rq-story-go">${primaryLabel}</button>
            ${secondaryLabel ? `<button type="button" class="wf-btn wf-btn-slate rq-story-later">${secondaryLabel}</button>` : ''}
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(wrap);
    const close = () => wrap.remove();
    wrap.querySelector('.rq-story-go').onclick = () => {
      close();
      if (typeof onPrimary === 'function') onPrimary();
    };
    const later = wrap.querySelector('.rq-story-later');
    if (later) later.onclick = close;
    const xBtn = wrap.querySelector('.rq-story-x');
    if (xBtn) xBtn.onclick = close;
  }

  function showUnlockStory() {
    const q = ensureState();
    if (q) {
      q.hqUnlocked = true;
      q.storyShown = true;
      ctx.Game?.save?.();
    }
    ctx.App?.refresh?.();
    showStoryModal({
      badge: 'TEAM ROCKET · 新兵考核解锁',
      title: '火箭队总部直连通讯',
      lines: [
        '「99 只到手，动作还算利索。」',
        '「总部权限已为你开放——现在点下方 <b>「火箭队 → 总部上交」</b>，把这批宝可梦交上来核验，通过考核就发你 <b>999 颗正式配额球</b>。」',
      ],
      chips: ['🔓 已解锁「火箭队」菜单', '🏛 新增「总部上交」入口'],
      primaryLabel: '🏛 前往火箭队总部上交',
      onPrimary: () => ctx.App?.show?.('rockethq'),
      secondaryLabel: '稍后去',
    });
  }

  function showPromotionStory(res) {
    showStoryModal({
      badge: 'TEAM ROCKET · 正式特工晋升',
      title: '坂木老大嘉奖令',
      lines: [
        '「核验通过。从现在起，你是火箭队正式特工。」',
        '「给你配发 <b>999 颗精灵球</b>。以后每满 999 只就可回总部上交核验，每 <b>4 小时</b> 限交一次，换荣誉币再领下一批。去把所有地区都拿下！」',
      ],
      chips: [
        `🪙 荣誉币 +${res?.rewardTokens || 1}`,
        `🔴 精灵球 ${REGULAR_CAP}/${REGULAR_CAP}`,
        '⏱ 每 4 小时限交 1 次',
      ],
      primaryLabel: '⚔ 继续征服行动',
      onPrimary: () => ctx.App?.show?.('adventure'),
    });
  }

  // Called ONLY on successful Pokémon capture!
  function onCaptureSuccess(mon, isDup = false) {
    const q = ensureState();
    if (!q) return null;
    const now = Date.now();
    if (q.batch.count === 0) q.batch.startedAt = now;
    if (q.balls > 0) q.balls -= 1;
    q.batch.count = Math.min(q.cap, q.batch.count + 1);
    q.batch.lastAt = now;
    if (mon?.shiny) q.batch.shiny += 1;
    if (isDup) q.batch.dup += 1;
    const dex = mon?.id ? ctx.Game?.DEX?.[mon.id] : null;
    if (dex?.legendary || dex?.mythical) q.batch.legend += 1;

    const justHitTutorial = !q.tutorialDone && (q.balls === 0 || q.batch.count >= TUTORIAL_CAP);
    if (justHitTutorial) q.hqUnlocked = true;

    ctx.Game?.save?.();
    renderBar();
    renderHq();

    if (justHitTutorial && !q.storyShown) {
      q.storyShown = true;
      ctx.Game?.save?.();
      ctx.App?.refresh?.();
      showUnlockStory();
    } else if (q.balls === 0 && q.tutorialDone) {
      ctx.App?.refresh?.();
      ctx.UI?.toast?.(`🔴 ${REGULAR_CAP} 颗配额精灵球已用满！请前往「火箭队 → 总部上交」核验补球。`, 'assets/items/poke-ball.png', 'info');
    }
    return { balls: q.balls, count: q.batch.count, cap: q.cap, full: q.balls === 0 };
  }

  function readAuthToken() {
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && /^sb-.*-auth-token$/i.test(k)) {
          const parsed = JSON.parse(localStorage.getItem(k) || 'null');
          if (parsed?.access_token) return parsed.access_token;
          if (parsed?.currentSession?.access_token) return parsed.currentSession.access_token;
        }
      }
    } catch {}
    return null;
  }

  async function submitQuota({ devBypassTime = false } = {}) {
    if (submitting) return { ok: false, error: 'busy' };
    const q = ensureState();
    if (!q) return { ok: false, error: 'no_save' };
    const cap = q.cap;
    const tut = !q.tutorialDone;
    if (!canSubmit()) {
      ctx.UI?.toast?.(`当前捕获配额 ${q.batch.count}/${cap}，满 ${cap} 只后方可提交总部核验。`, null, 'info');
      return { ok: false, error: 'not_full' };
    }
    const cdMs = (devBypassTime || tut) ? 0 : cooldownLeftMs();
    if (cdMs > 0) {
      ctx.UI?.toast?.(`⏳ 总部核验冷却中，请 ${formatWaitText(cdMs)} 后再提交（每 4 小时限提交 1 次）。`, null, 'info');
      syncCdTimer();
      renderBar();
      renderHq();
      return { ok: false, cooldown: true, retryAfterMs: cdMs };
    }

    // Must be logged in to submit & run server-side anti-cheat verification!
    const loggedIn = !!(ctx.Cloud?.profile?.() || readAuthToken());
    if (!loggedIn) {
      ctx.UI?.toast?.(`🔒 提交 ${cap} 捕获核验并补领精灵球前，请先登录火箭队账号！`, null, 'info');
      if (ctx.Cloud?.signIn) {
        const ok = await ctx.Cloud.signIn('login');
        if (!ok) return { ok: false, error: 'auth_required' };
      } else {
        return { ok: false, error: 'auth_required' };
      }
    }

    submitting = true;
    renderBar();
    renderHq();
    try {
      const payload = {
        batch: { ...q.batch, count: cap, seq: (q.seq || 0) + 1 },
        save: ctx.Game.S,
        dev_bypass_time: !!devBypassTime,
      };
      let res = null;
      if (ctx.Cloud?.rpc) {
        const out = await ctx.Cloud.rpc('rocket_quota_submit', payload);
        if (out?.error) {
          res = { error: out.error.message || 'rpc_error' };
        } else {
          res = out?.data || out;
        }
      } else {
        const tok = readAuthToken();
        const r = await fetch('/rest/v1/rpc/rocket_quota_submit', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(tok ? { Authorization: `Bearer ${tok}` } : {}),
          },
          body: JSON.stringify(payload),
        });
        res = await r.json().catch(() => ({ error: 'bad_json' }));
        if (r.status === 401) res = { error: 'auth_required', msg: '请先登录火箭队账号！' };
      }

      if (res?.ok) {
        const S = ctx.Game.S;
        S.items ||= {};
        if (typeof res.totalTokens === 'number') S.items['rocket-token'] = res.totalTokens;
        else if (res.rewardTokens > 0) S.items['rocket-token'] = (S.items['rocket-token'] || 0) + res.rewardTokens;
        S.rocketQuota = {
          balls: res.balls ?? REGULAR_CAP,
          cap: res.cap ?? REGULAR_CAP,
          seq: res.seq ?? (q.seq + 1),
          tutorialDone: true,
          hqUnlocked: true,
          storyShown: true,
          carryPts: res.carryPts ?? 0,
          cooldownUntil: res.cooldownUntil ?? (res.isTutorial ? 0 : (Date.now() + SUBMIT_COOLDOWN_MS)),
          batch: freshBatch(),
        };
        ctx.Game?.save?.();
        ctx.App?.refresh?.();
        syncCdTimer();
        renderBar();
        renderHq();
        if (res.isTutorial || tut) {
          showPromotionStory(res);
        } else {
          ctx.UI?.toast?.(
            `✅ 总部核验通过（K=${res.kValue ?? 0}）！云端已同步，获荣誉币 +${res.rewardTokens}，补发 ${REGULAR_CAP} 颗精灵球！`,
            'assets/items/rocket-token.svg',
            'reward'
          );
        }
        return res;
      }

      if (res?.cooldown) {
        q.cooldownUntil = res.cooldownUntil || (Date.now() + (res.retryAfterMs || SUBMIT_COOLDOWN_MS));
        ctx.Game?.save?.();
        syncCdTimer();
        renderBar();
        renderHq();
        ctx.UI?.toast?.(res.msg || '⏳ 总部核验冷却中，请稍后再试。', null, 'info');
        return res;
      }

      if (res?.cheat) {
        const why = (res.reasons || []).join(' / ');
        ctx.UI?.toast?.(`⚠️ 总部反作弊校验未通过（K=${res.kValue ?? '?'}）：${why}`, null, 'error');
        if (res.rollbackSave && typeof res.rollbackSave === 'object') {
          try {
            Object.assign(ctx.Game.S, res.rollbackSave);
            ctx.Game?.save?.();
            ctx.App?.refresh?.();
          } catch {}
        }
        renderBar();
        renderHq();
        return res;
      }

      ctx.UI?.toast?.(res?.msg || res?.error || '提交失败，请检查网络或重新登录。', null, 'error');
      return res || { ok: false, error: 'unknown' };
    } finally {
      submitting = false;
      renderBar();
      renderHq();
    }
  }

  function renderBar() {
    if (typeof document === 'undefined') return;
    const zp = document.querySelector('#screen-adventure .zone-panel');
    if (!zp) return;
    const q = ensureState();
    if (!q) return;

    let bar = zp.querySelector('#rocket-quota-bar');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'rocket-quota-bar';
      bar.className = 'rq-bar';
      zp.insertBefore(bar, zp.firstChild);
    }

    const tut = !q.tutorialDone;
    const cap = q.cap;
    const full = canSubmit();
    const cdMs = tut ? 0 : cooldownLeftMs();
    const pct = Math.min(100, Math.round((q.batch.count / cap) * 100));
    bar.classList.toggle('full', full && cdMs <= 0);
    bar.innerHTML = `
      <div class="rq-left">
        <img class="rq-ic" src="assets/items/poke-ball.png" alt="">
        <div class="rq-meta">
          <div class="rq-row"><b>${tut ? '新兵球' : '配额球'} ${q.balls}/${cap}</b><small>已捕 ${q.batch.count}/${cap}</small></div>
          <div class="rq-prog"><i style="width:${pct}%"></i></div>
        </div>
      </div>
      <div class="rq-act">
        ${full
          ? (cdMs > 0
            ? `<button type="button" class="btn small outline rq-submit-btn" data-rq-go="hq">⏳ ${formatCd(cdMs)}</button>`
            : `<button type="button" class="btn small primary rq-submit-btn" data-rq-go="hq">${tut ? '🏛 总部考核' : '🏛 总部上交'}</button>`)
          : `<span class="rq-tag">${tut ? `满${cap}解锁总部` : `满${cap}去总部`}</span>`}
      </div>
    `;
    const btn = bar.querySelector('[data-rq-go="hq"]');
    if (btn) btn.onclick = () => ctx.App?.show?.('rockethq');
    ctx.STARPOINT_SHELL?.sync?.();
    syncCdTimer();
  }

  function renderHq() {
    if (typeof document === 'undefined') return;
    const root = document.getElementById('rockethq-root');
    if (!root) return;
    const q = ensureState();
    if (!q) return;

    const tut = !q.tutorialDone;
    const cap = q.cap;
    const full = canSubmit();
    const cdMs = tut ? 0 : cooldownLeftMs();
    const pct = Math.min(100, Math.round((q.batch.count / cap) * 100));
    const tokens = ctx.Game?.itemCount ? ctx.Game.itemCount('rocket-token') : (ctx.Game?.S?.items?.['rocket-token'] || 0);
    const nonLeg = Math.max(0, q.batch.count - (q.batch.legend || 0));
    const estPts = (q.carryPts || 0) + nonLeg + (q.batch.shiny || 0) * 9;
    const estCoins = tut ? 1 : Math.max(1, Math.floor(estPts / 500));

    let ctaHtml = '';
    if (!full) {
      ctaHtml = `<button type="button" class="btn outline lg rq-hq-cta" disabled>还差 ${cap - q.batch.count} 只满配额（${q.batch.count}/${cap}）</button>`;
    } else if (cdMs > 0) {
      ctaHtml = `<button type="button" class="btn outline lg rq-hq-cta" disabled>⏳ 总部核验冷却中 ${formatCd(cdMs)}</button>`;
    } else {
      ctaHtml = `<button type="button" class="btn primary lg rq-hq-cta" id="rq-hq-submit" ${submitting ? 'disabled' : ''}>` +
        `${submitting ? '正在连线总部核验…' : (tut ? '📡 提交 99 只新兵考核 · 领取 999 颗球' : '📡 上交 999 只核验 · 领荣誉币并补球')}</button>`;
    }

    root.innerHTML = `
      <div class="rq-hq">
        <div class="rq-hq-hero">
          <div class="rq-hq-av"><img src="assets/trainers/still/giovanni.png" alt="坂木"></div>
          <div class="rq-hq-info">
            <span class="rq-hq-eyebrow">${tut ? 'NEW RECRUIT TRIAL · 新兵考核' : 'TEAM ROCKET HQ · 配额核验中心'}</span>
            <h2>${tut ? '新兵 99 球入队考核' : '总部配额上交与补给'}</h2>
            <p>${tut
              ? '「捕满 99 只交上来核验。通过即晋升正式特工，配发 <b>999 颗精灵球</b>。」'
              : '「捕满 999 只回总部核验，同步云端存档，领荣誉币再领下一批。」'}</p>
          </div>
        </div>

        <div class="rq-hq-card">
          <div class="rq-hq-top">
            <div>
              <span class="rq-hq-lbl">${tut ? '新兵试炼球' : '当前配额球'}</span>
              <b class="rq-hq-big">${q.balls} <small>/ ${cap}</small></b>
            </div>
            <div class="rq-hq-tok">
              <img src="assets/items/rocket-token.svg" alt="">
              <span>荣誉币 <b>${tokens}</b></span>
            </div>
          </div>
          <div class="rq-hq-prog"><i style="width:${pct}%"></i></div>
          <div class="rq-hq-stats">
            <div><span>本批已捕</span><b>${q.batch.count} / ${cap}</b></div>
            <div><span>本批闪光</span><b>✨ ${q.batch.shiny || 0}</b></div>
            <div><span>预计可得</span><b>+${estCoins} 荣誉币</b></div>
            <div><span>已验批次</span><b>#${q.seq || 0}</b></div>
          </div>
          ${ctaHtml}
          <div class="rq-hq-foot">
            ${tut
              ? '新手考核免 4 小时冷却 · 通过后解锁 999 球正式配额'
              : `每 4 小时限提交 1 次 · 500 计数 = 1 荣誉币（闪光 ×10，神兽不计，当前结转 ${q.carryPts || 0}/500）`}
          </div>
        </div>
      </div>
    `;

    const subBtn = root.querySelector('#rq-hq-submit');
    if (subBtn && !subBtn.disabled) subBtn.onclick = () => submitQuota();
    syncCdTimer();
  }

  function bind(appScope) {
    if (appScope) ctx = appScope;
    ensureState();
    renderBar();
    renderHq();
  }

  global.ROCKET_QUOTA = {
    TUTORIAL_CAP,
    REGULAR_CAP,
    CAP,
    SUBMIT_COOLDOWN_MS,
    bind,
    ensureState,
    activeCap,
    isTutorial,
    isRocketUnlocked,
    ballsLeft,
    batchCount,
    cooldownLeftMs,
    canCapture,
    canSubmit,
    skipReason,
    onCaptureSuccess,
    showUnlockStory,
    showPromotionStory,
    submitQuota,
    renderBar,
    renderHq,
  };
})(window);
