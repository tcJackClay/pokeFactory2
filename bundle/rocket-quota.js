(function (global) {
  'use strict';

  const CAP = 999;
  const SUBMIT_COOLDOWN_MS = 4 * 3_600_000;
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

  function cooldownLeftMs() {
    const q = ensureState();
    const until = Number(q?.cooldownUntil || 0);
    return Math.max(0, until - Date.now());
  }

  function syncCdTimer() {
    const needTick = canSubmit() && cooldownLeftMs() > 0;
    if (needTick && !cdTimer && typeof setInterval !== 'undefined') {
      cdTimer = setInterval(() => {
        if (!canSubmit() || cooldownLeftMs() <= 0) {
          clearInterval(cdTimer);
          cdTimer = null;
        }
        renderBar();
      }, 1000);
    } else if (!needTick && cdTimer) {
      clearInterval(cdTimer);
      cdTimer = null;
    }
  }

  function freshBatch(now = Date.now()) {
    return { count: 0, shiny: 0, legend: 0, dup: 0, startedAt: now, lastAt: now };
  }

  function ensureState() {
    const S = ctx.Game?.S;
    if (!S) return null;
    if (!S.rocketQuota || typeof S.rocketQuota !== 'object') {
      S.rocketQuota = { balls: CAP, cap: CAP, seq: 0, carryPts: 0, batch: freshBatch() };
    }
    const q = S.rocketQuota;
    q.cap = CAP;
    if (!Number.isFinite(Number(q.balls))) q.balls = CAP;
    q.balls = Math.max(0, Math.min(CAP, Math.floor(Number(q.balls))));
    q.seq = Math.max(0, Math.floor(Number(q.seq) || 0));
    q.carryPts = Math.max(0, Math.floor(Number(q.carryPts) || 0));
    if (!q.batch || typeof q.batch !== 'object') q.batch = freshBatch();
    q.batch.count = Math.max(0, Math.min(CAP, Math.floor(Number(q.batch.count) || 0)));
    q.batch.shiny = Math.max(0, Math.floor(Number(q.batch.shiny) || 0));
    q.batch.legend = Math.max(0, Math.floor(Number(q.batch.legend) || 0));
    q.batch.dup = Math.max(0, Math.floor(Number(q.batch.dup) || 0));
    if (!q.batch.startedAt) q.batch.startedAt = Date.now();
    return q;
  }

  function ballsLeft() {
    const q = ensureState();
    return q ? q.balls : CAP;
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
    return !!(q && (q.batch.count >= CAP || q.balls <= 0));
  }

  // Called ONLY on successful Pokémon capture!
  function onCaptureSuccess(mon, isDup = false) {
    const q = ensureState();
    if (!q) return null;
    const now = Date.now();
    if (q.batch.count === 0) q.batch.startedAt = now;
    if (q.balls > 0) q.balls -= 1;
    q.batch.count = Math.min(CAP, q.batch.count + 1);
    q.batch.lastAt = now;
    if (mon?.shiny) q.batch.shiny += 1;
    if (isDup) q.batch.dup += 1;
    const dex = mon?.id ? ctx.Game?.DEX?.[mon.id] : null;
    if (dex?.legendary || dex?.mythical) q.batch.legend += 1;
    ctx.Game?.save?.();
    renderBar();
    if (q.balls === 0) {
      ctx.UI?.toast?.(`🔴 ${CAP} 颗配额精灵球已用满！请点击「提交校验补球」同步存档并补领 ${CAP} 颗。`, 'assets/items/poke-ball.png', 'info');
    }
    return { balls: q.balls, count: q.batch.count, full: q.balls === 0 };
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
    if (!canSubmit()) {
      ctx.UI?.toast?.(`当前捕获配额 ${q.batch.count}/${CAP}，满 ${CAP} 次后方可提交校验。`, null, 'info');
      return { ok: false, error: 'not_full' };
    }
    const cdMs = devBypassTime ? 0 : cooldownLeftMs();
    if (cdMs > 0) {
      const s = Math.ceil(cdMs / 1000);
      const h = Math.floor(s / 3600);
      const m = Math.floor((s % 3600) / 60);
      const r = s % 60;
      const waitTxt = h > 0 ? `${h} 小时 ${m} 分` : m > 0 ? `${m} 分 ${r} 秒` : `${s} 秒`;
      ctx.UI?.toast?.(`⏳ 总部核验冷却中，请 ${waitTxt} 后再提交（每 4 小时限提交 1 次）。`, null, 'info');
      syncCdTimer();
      renderBar();
      return { ok: false, cooldown: true, retryAfterMs: cdMs };
    }

    // Must be logged in to submit & run server-side anti-cheat verification!
    const loggedIn = !!(ctx.Cloud?.profile?.() || readAuthToken());
    if (!loggedIn) {
      ctx.UI?.toast?.(`🔒 提交 ${CAP} 捕获校验并补领精灵球前，请先登录火箭队账号！`, null, 'info');
      if (ctx.Cloud?.signIn) {
        const ok = await ctx.Cloud.signIn('login');
        if (!ok) return { ok: false, error: 'auth_required' };
      } else {
        return { ok: false, error: 'auth_required' };
      }
    }

    submitting = true;
    renderBar();
    try {
      const payload = {
        batch: { ...q.batch, count: CAP, seq: (q.seq || 0) + 1 },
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
          balls: res.balls ?? CAP,
          cap: CAP,
          seq: res.seq ?? (q.seq + 1),
          carryPts: res.carryPts ?? 0,
          cooldownUntil: res.cooldownUntil || (Date.now() + SUBMIT_COOLDOWN_MS),
          batch: freshBatch(),
        };
        ctx.Game?.save?.();
        ctx.App?.refresh?.();
        syncCdTimer();
        renderBar();
        ctx.UI?.toast?.(
          `✅ 总部校验通过（K=${res.kValue ?? 0}）！云端已同步，获荣誉币 +${res.rewardTokens}，补发 ${CAP} 颗精灵球！`,
          'assets/items/rocket-token.svg',
          'reward'
        );
        return res;
      }

      if (res?.cooldown) {
        q.cooldownUntil = res.cooldownUntil || (Date.now() + (res.retryAfterMs || SUBMIT_COOLDOWN_MS));
        ctx.Game?.save?.();
        syncCdTimer();
        renderBar();
        ctx.UI?.toast?.(res.msg || `⏳ 总部核验冷却中，请稍后再试。`, null, 'info');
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
        return res;
      }

      ctx.UI?.toast?.(res?.msg || res?.error || '提交失败，请检查网络或重新登录。', null, 'error');
      return res || { ok: false, error: 'unknown' };
    } finally {
      submitting = false;
      renderBar();
    }
  }

  function renderBar() {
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

    const full = canSubmit();
    const cdMs = cooldownLeftMs();
    const pct = Math.min(100, Math.round((q.batch.count / CAP) * 100));
    bar.classList.toggle('full', full && cdMs <= 0);
    bar.innerHTML = `
      <div class="rq-left">
        <img class="rq-ic" src="assets/items/poke-ball.png" alt="">
        <div class="rq-meta">
          <div class="rq-row"><b>配额球 ${q.balls}/${CAP}</b><small>已捕 ${q.batch.count}/${CAP}</small></div>
          <div class="rq-prog"><i style="width:${pct}%"></i></div>
        </div>
      </div>
      <div class="rq-act">
        ${full
          ? (cdMs > 0
            ? `<button type="button" class="btn small outline rq-submit-btn" disabled>⏳ 冷却 ${formatCd(cdMs)}</button>`
            : `<button type="button" class="btn small primary rq-submit-btn" ${submitting ? 'disabled' : ''}>${submitting ? '校验中…' : '📡 提交校验补球'}</button>`)
          : `<span class="rq-tag">满${CAP}可交</span>`}
      </div>
    `;
    const btn = bar.querySelector('.rq-submit-btn');
    if (btn && !btn.disabled) btn.onclick = () => submitQuota();
    syncCdTimer();
  }

  function bind(appScope) {
    if (appScope) ctx = appScope;
    ensureState();
    renderBar();
  }

  global.ROCKET_QUOTA = {
    CAP,
    SUBMIT_COOLDOWN_MS,
    bind,
    ensureState,
    ballsLeft,
    batchCount,
    cooldownLeftMs,
    canCapture,
    canSubmit,
    onCaptureSuccess,
    submitQuota,
    renderBar,
  };
})(window);
