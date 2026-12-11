(function (global) {
  'use strict';

  let ctx = global;
  let sb = null;

  const TEXT = {
    'zh-Hans': {
      btnLogin: '火箭队档案登录 / 注册',
      btnStartRocket: '加入火箭队',
      btnResumeRocket: '重返行动',
      btnLoginStart: '加入火箭队',
      btnLoginContinue: '重返行动',
      guestStart: '离线试玩',
      guestContinue: '离线继续',
      switchAccount: '切换账号',
      saveNow: '☁ 立即云端存档',
      savedCloudOk: '☁ 已同步保存至云端档案！',
      syncingProfile: '正在同步火箭队档案…',
      subLogin: '使用用户名和密码保存 PokeFactory 云存档，支持多设备同步',
      btnSecurity: '修改密码 / 重新生成恢复码',
      subSecurity: '更新登录密码或重新获取一次性恢复码',
      title: '火箭队特工鉴权',
      secTitle: '账号安全',
      tabLogin: '登录',
      tabSignup: '注册',
      tabRecover: '找回',
      username: '用户名',
      usernamePh: '2~24 位中英文、数字、_ 或 -',
      password: '密码',
      newPassword: '新密码',
      curPassword: '当前密码',
      confirmPassword: '确认密码',
      passwordPh: '至少 6 位字符',
      confirmPh: '再次输入密码',
      recoveryCode: '一次性恢复码',
      recoveryPh: '例如：POKE-XXXX-XXXX-XXXX',
      submitLogin: '登录',
      submitSignup: '注册并登录',
      submitRecover: '重置密码并登录',
      submitSecurity: '保存修改',
      regenLabel: '同时重新生成新的恢复码（旧恢复码将失效）',
      errMismatch: '两次输入的密码不一致。',
      errEmpty: '请填写完整信息。',
      errNet: '无法连接服务器，请检查本地后端服务。',
      errSecEmpty: '请填写新密码或勾选重新生成恢复码。',
      recTitle: '请务必妥善保存你的恢复码！',
      recDesc: '本游戏不依赖短信/邮箱验证码。此恢复码仅显示一次，忘记密码时可凭「用户名 + 恢复码」自助找回账号。',
      copy: '复制恢复码',
      copied: '已复制 ✓',
      savedDone: '我已妥善保存，继续游戏',
      close: '关闭',
      secSaved: '账号安全设置已更新。',
      tipNoCode: '无短信/邮箱验证，注册后将发放一次性恢复密钥。',
    },
    'zh-Hant': {
      btnLogin: '火箭隊檔案登入 / 註冊',
      btnStartRocket: '加入火箭隊',
      btnResumeRocket: '重返行動',
      btnLoginStart: '加入火箭隊',
      btnLoginContinue: '重返行動',
      guestStart: '離線試玩',
      guestContinue: '離線繼續',
      switchAccount: '切換帳號',
      saveNow: '☁ 立即雲端存檔',
      savedCloudOk: '☁ 已同步保存至雲端檔案！',
      syncingProfile: '正在同步火箭隊檔案…',
      subLogin: '使用使用者名稱與密碼保存 PokeFactory 雲端存檔，支援跨裝置同步',
      btnSecurity: '修改密碼 / 重新產生恢復碼',
      subSecurity: '更新登入密碼或重新取得一次性恢復碼',
      title: '火箭隊特工鑑權',
      secTitle: '帳號安全',
      tabLogin: '登入',
      tabSignup: '註冊',
      tabRecover: '恢復碼找回',
      username: '使用者名稱',
      usernamePh: '2~24 位中英文、數字、_ 或 -',
      password: '密碼',
      newPassword: '新密碼',
      curPassword: '目前密碼',
      confirmPassword: '確認密碼',
      passwordPh: '至少 6 位字元',
      confirmPh: '再次輸入密碼',
      recoveryCode: '一次性恢復碼',
      recoveryPh: '例如：POKE-XXXX-XXXX-XXXX',
      submitLogin: '登入',
      submitSignup: '註冊並登入',
      submitRecover: '重設密碼並登入',
      submitSecurity: '儲存變更',
      regenLabel: '同時重新產生新的恢復碼（舊恢復碼將失效）',
      errMismatch: '兩次輸入的密碼不一致。',
      errEmpty: '請填寫完整資訊。',
      errNet: '無法連線至伺服器，請檢查後端服務。',
      errSecEmpty: '請輸入新密碼或勾選重新產生恢復碼。',
      recTitle: '請務必妥善保存你的恢復碼！',
      recDesc: '本遊戲不依賴簡訊/信箱驗證碼。此恢復碼僅顯示一次，忘記密碼時可憑「使用者名稱 + 恢復碼」自助找回帳號。',
      copy: '複製恢復碼',
      copied: '已複製 ✓',
      savedDone: '我已妥善保存，繼續遊戲',
      close: '關閉',
      secSaved: '帳號安全設定已更新。',
      tipNoCode: '提示：無需驗證碼，註冊後會發放一次性恢復碼供找回密碼。',
    },
    en: {
      btnLogin: 'Team Rocket Sign In / Register',
      btnStartRocket: 'Join Team Rocket',
      btnResumeRocket: 'Resume Mission',
      btnLoginStart: 'Join Team Rocket',
      btnLoginContinue: 'Resume Mission',
      guestStart: 'Play Offline',
      guestContinue: 'Continue Offline',
      switchAccount: 'Switch Account',
      saveNow: '☁ Save to Cloud',
      savedCloudOk: '☁ Progress saved to cloud!',
      syncingProfile: 'Syncing Rocket profile…',
      subLogin: 'Save your PokeFactory conquest progress across devices',
      btnSecurity: 'Password & Recovery Code',
      subSecurity: 'Change your password or generate a new one-time recovery code',
      title: 'Rocket Agent Auth',
      secTitle: 'Account Security',
      tabLogin: 'Sign In',
      tabSignup: 'Register',
      tabRecover: 'Recover',
      username: 'Username',
      usernamePh: '2–24 characters',
      password: 'Password',
      newPassword: 'New Password',
      curPassword: 'Current Password',
      confirmPassword: 'Confirm Password',
      passwordPh: 'At least 6 characters',
      confirmPh: 'Repeat password',
      recoveryCode: 'Recovery Code',
      recoveryPh: 'e.g. POKE-XXXX-XXXX-XXXX',
      submitLogin: 'Sign In',
      submitSignup: 'Create Account',
      submitRecover: 'Reset Password & Sign In',
      submitSecurity: 'Save Changes',
      regenLabel: 'Also generate a new recovery code (invalidates old one)',
      errMismatch: 'Passwords do not match.',
      errEmpty: 'Please fill in all required fields.',
      errNet: 'Could not reach the server.',
      errSecEmpty: 'Enter a new password or check regenerate recovery code.',
      recTitle: 'Save your Recovery Code now!',
      recDesc: 'Shown only once. Use your username + this code to reset your password if you ever forget it.',
      copy: 'Copy Code',
      copied: 'Copied ✓',
      savedDone: 'I saved it — Continue',
      close: 'Close',
      secSaved: 'Account security updated.',
      tipNoCode: 'No email or SMS required. A one-time recovery code is issued upon registration.',
    },
    fr: {
      btnLogin: 'Connexion / Inscription',
      btnStartRocket: 'Rejoindre la Team Rocket',
      btnResumeRocket: 'Reprendre la mission',
      btnLoginStart: 'Rejoindre la Team Rocket',
      btnLoginContinue: 'Reprendre la mission',
      guestStart: 'Jouer en local (sans sauvegarde cloud)',
      guestContinue: 'Continuer hors ligne',
      switchAccount: 'Changer de compte',
      saveNow: '☁ Sauvegarder',
      savedCloudOk: '☁ Partie sauvegardée dans le cloud !',
      syncingProfile: 'Synchronisation du profil…',
      subLogin: 'Sauvegarde ta partie avec un identifiant et un mot de passe',
      btnSecurity: 'Mot de passe et code de secours',
      subSecurity: 'Modifier ton mot de passe ou régénérer ton code de secours',
      title: 'Compte Dresseur',
      secTitle: 'Sécurité du compte',
      tabLogin: 'Connexion',
      tabSignup: 'Inscription',
      tabRecover: 'Récupération',
      username: 'Nom d’utilisateur',
      usernamePh: '2 à 24 caractères',
      password: 'Mot de passe',
      newPassword: 'Nouveau mot de passe',
      curPassword: 'Mot de passe actuel',
      confirmPassword: 'Confirmer le mot de passe',
      passwordPh: '6 caractères minimum',
      confirmPh: 'Répéter le mot de passe',
      recoveryCode: 'Code de secours',
      recoveryPh: 'ex. POKE-XXXX-XXXX-XXXX',
      submitLogin: 'Se connecter',
      submitSignup: 'Créer un compte',
      submitRecover: 'Réinitialiser et se connecter',
      submitSecurity: 'Enregistrer',
      regenLabel: 'Générer un nouveau code de secours',
      errMismatch: 'Les mots de passe ne correspondent pas.',
      errEmpty: 'Veuillez remplir tous les champs.',
      errNet: 'Serveur injoignable.',
      errSecEmpty: 'Indique un nouveau mot de passe ou coche la régénération.',
      recTitle: 'Conserve précieusement ton code de secours !',
      recDesc: 'Affiché une seule fois. Il permet de réinitialiser ton mot de passe sans e-mail ni SMS.',
      copy: 'Copier le code',
      copied: 'Copié ✓',
      savedDone: 'J’ai noté le code, continuer',
      close: 'Fermer',
      secSaved: 'Paramètres mis à jour.',
      tipNoCode: 'Aucun e-mail ni SMS requis : un code de secours unique est fourni à l’inscription.',
    },
  };

  function getLang() {
    const l = ctx.I18n?.lang || ctx.LANG_PICK?.lang || global.LANG_PICK?.lang || 'zh-Hans';
    return TEXT[l] ? l : (l.startsWith('zh') ? 'zh-Hans' : 'en');
  }

  function t(key) {
    const dict = TEXT[getLang()] || TEXT.en;
    return dict[key] ?? TEXT.en[key] ?? key;
  }

  function bind(appScope, supabaseClient) {
    if (appScope) ctx = appScope;
    if (supabaseClient) sb = supabaseClient;
  }

  function esc(s) {
    return ctx.UI?.esc ? ctx.UI.esc(s) : String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function showRecoveryCodeStep(el, code, onContinue) {
    const wrap = el.querySelector('.la-body');
    if (!wrap) return onContinue();
    wrap.innerHTML = `<div class="la-rec">
      <div class="la-rec-title">⚠️ ${esc(t('recTitle'))}</div>
      <p class="la-rec-desc">${esc(t('recDesc'))}</p>
      <div class="la-rec-code">${esc(code)}</div>
      <div class="la-rec-acts">
        <button type="button" class="btn outline la-copy">${esc(t('copy'))}</button>
        <button type="button" class="btn gold la-done">${esc(t('savedDone'))}</button>
      </div>
    </div>`;
    const copyBtn = wrap.querySelector('.la-copy');
    copyBtn.onclick = async () => {
      try {
        await navigator.clipboard.writeText(code);
        copyBtn.textContent = t('copied');
      } catch {
        const range = document.createRange();
        range.selectNodeContents(wrap.querySelector('.la-rec-code'));
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
        copyBtn.textContent = t('copied');
      }
    };
    wrap.querySelector('.la-done').onclick = onContinue;
  }

  // Dedicated immediate top-level modal overlay so auth/security modals never queue behind Settings (UI.modal)
  function openOverlay({ className, body, onOpen }) {
    return new Promise((resolve) => {
      document.querySelectorAll('.la-overlay-root').forEach(n => n.remove());
      const root = document.createElement('div');
      root.className = 'modal-root open la-overlay-root';
      root.style.zIndex = '10050';
      const box = document.createElement('div');
      box.className = `modal ${className || ''}`;
      const bodyEl = document.createElement('div');
      bodyEl.className = 'modal-body';
      bodyEl.innerHTML = body;
      box.appendChild(bodyEl);
      root.appendChild(box);
      document.body.appendChild(root);

      let done = false;
      const onKey = (ev) => { if (ev.key === 'Escape') close(false); };
      function close(val) {
        if (done) return;
        done = true;
        document.removeEventListener('keydown', onKey);
        root.remove();
        resolve(val);
      }
      root.addEventListener('click', (ev) => { if (ev.target === root) close(false); });
      document.addEventListener('keydown', onKey);
      if (onOpen) onOpen(box, close);
    });
  }

  function open(appScope, supabaseClient, initialTab = 'login') {
    if (appScope) ctx = appScope;
    if (supabaseClient) sb = supabaseClient;
    const UI = ctx.UI;
    if (!UI || !sb) {
      location.href = '/auth/v1/authorize?redirect_to=' + encodeURIComponent(location.origin + location.pathname);
      return Promise.resolve(false);
    }

    let tab = ['login', 'signup', 'recover'].includes(initialTab) ? initialTab : 'login';
    const body = `<div class="dexcard v2 la-modal la-rocket">
      <div class="dc-head">
        <h2><span class="la-r-badge">R</span> ${esc(t('title'))}</h2>
        <div class="dc-sum"><button class="dc-x" aria-label="${esc(t('close'))}"><i class="dc-x-ic"></i></button></div>
      </div>
      <div class="la-body">
        <div class="seg la-tabs">
          <button type="button" data-la-tab="login">${esc(t('tabLogin'))}</button>
          <button type="button" data-la-tab="signup">${esc(t('tabSignup'))}</button>
          <button type="button" data-la-tab="recover">${esc(t('tabRecover'))}</button>
        </div>
        <form class="la-form" novalidate>
          <label class="la-field"><span>${esc(t('username'))}</span>
            <input type="text" name="username" autocomplete="username" maxlength="24" placeholder="${esc(t('usernamePh'))}" required>
          </label>
          <label class="la-field la-only-recover" hidden><span>${esc(t('recoveryCode'))}</span>
            <input type="text" name="recovery_code" autocomplete="off" maxlength="32" placeholder="${esc(t('recoveryPh'))}">
          </label>
          <label class="la-field"><span class="la-pw-lbl">${esc(t('password'))}</span>
            <input type="password" name="password" autocomplete="current-password" maxlength="72" placeholder="${esc(t('passwordPh'))}" required>
          </label>
          <label class="la-field la-only-confirm" hidden><span>${esc(t('confirmPassword'))}</span>
            <input type="password" name="confirm" autocomplete="new-password" maxlength="72" placeholder="${esc(t('confirmPh'))}">
          </label>
          <div class="la-err" role="alert"></div>
          <button type="submit" class="btn primary la-submit">${esc(t('submitLogin'))}</button>
          <p class="la-tip">${esc(t('tipNoCode'))}</p>
        </form>
      </div>
    </div>`;

    return openOverlay({
      className: 'dexcard-modal la-modal-wrap',
      body,
      onOpen(el, close) {
        const closeBtn = el.querySelector('.dc-x');
        if (closeBtn) closeBtn.onclick = () => close(false);

        const tabBtns = el.querySelectorAll('[data-la-tab]');
        const form = el.querySelector('.la-form');
        const errEl = el.querySelector('.la-err');
        const recRow = el.querySelector('.la-only-recover');
        const confRow = el.querySelector('.la-only-confirm');
        const pwLbl = el.querySelector('.la-pw-lbl');
        const submitBtn = el.querySelector('.la-submit');

        function syncTab() {
          errEl.textContent = '';
          tabBtns.forEach(b => b.classList.toggle('on', b.dataset.laTab === tab));
          recRow.hidden = tab !== 'recover';
          confRow.hidden = tab === 'login';
          pwLbl.textContent = tab === 'recover' ? t('newPassword') : t('password');
          form.password.autocomplete = tab === 'login' ? 'current-password' : 'new-password';
          submitBtn.textContent = tab === 'login' ? t('submitLogin') : tab === 'signup' ? t('submitSignup') : t('submitRecover');
        }
        tabBtns.forEach(b => {
          b.onclick = () => { tab = b.dataset.laTab; syncTab(); };
        });
        syncTab();
        setTimeout(() => form.username?.focus(), 60);

        form.onsubmit = async (ev) => {
          ev.preventDefault();
          errEl.textContent = '';
          const username = form.username.value.trim();
          const password = form.password.value;
          const confirm = form.confirm.value;
          const recovery_code = form.recovery_code.value.trim();

          if (!username || !password || (tab === 'recover' && !recovery_code)) {
            errEl.textContent = t('errEmpty');
            return;
          }
          if (tab !== 'login' && password !== confirm) {
            errEl.textContent = t('errMismatch');
            return;
          }

          submitBtn.disabled = true;
          try {
            const url = tab === 'login'
              ? '/auth/v1/token?grant_type=password'
              : tab === 'signup'
                ? '/auth/v1/signup'
                : '/auth/v1/recover';
            const payload = tab === 'recover'
              ? { username, recovery_code, new_password: password }
              : { username, password };
            const res = await fetch(url, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payload),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
              ctx.Sfx?.error?.();
              errEl.textContent = data.error_description || data.message || t('errNet');
              return;
            }
            const { error: sessErr } = await sb.auth.setSession({
              access_token: data.access_token,
              refresh_token: data.refresh_token,
            });
            if (sessErr) {
              errEl.textContent = sessErr.message || t('errNet');
              return;
            }
            ctx.Sfx?.buy?.();
            if (data.recovery_code) {
              if (closeBtn) closeBtn.hidden = true;
              showRecoveryCodeStep(el, data.recovery_code, () => close(true));
            } else {
              close(true);
            }
          } catch {
            errEl.textContent = t('errNet');
          } finally {
            submitBtn.disabled = false;
          }
        };
      },
    });
  }

  function openSecurity(appScope, supabaseClient) {
    if (appScope) ctx = appScope;
    if (supabaseClient) sb = supabaseClient;
    const UI = ctx.UI;
    if (!UI || !sb) return Promise.resolve(false);

    const body = `<div class="dexcard v2 la-modal">
      <div class="dc-head">
        <h2>🛡️ ${esc(t('secTitle'))}</h2>
        <div class="dc-sum"><button class="dc-x" aria-label="${esc(t('close'))}"><i class="dc-x-ic"></i></button></div>
      </div>
      <div class="la-body">
        <form class="la-form" novalidate>
          <label class="la-field"><span>${esc(t('curPassword'))}</span>
            <input type="password" name="current_password" autocomplete="current-password" maxlength="72" placeholder="${esc(t('passwordPh'))}" required>
          </label>
          <label class="la-field"><span>${esc(t('newPassword'))}（选填）</span>
            <input type="password" name="new_password" autocomplete="new-password" maxlength="72" placeholder="${esc(t('passwordPh'))}">
          </label>
          <label class="la-field"><span>${esc(t('confirmPassword'))}</span>
            <input type="password" name="confirm" autocomplete="new-password" maxlength="72" placeholder="${esc(t('confirmPh'))}">
          </label>
          <label class="la-chk">
            <input type="checkbox" name="regen_recovery">
            <span>${esc(t('regenLabel'))}</span>
          </label>
          <div class="la-err" role="alert"></div>
          <button type="submit" class="btn gold la-submit">${esc(t('submitSecurity'))}</button>
        </form>
      </div>
    </div>`;

    return openOverlay({
      className: 'dexcard-modal la-modal-wrap',
      body,
      onOpen(el, close) {
        const closeBtn = el.querySelector('.dc-x');
        if (closeBtn) closeBtn.onclick = () => close(false);
        const form = el.querySelector('.la-form');
        const errEl = el.querySelector('.la-err');
        const submitBtn = el.querySelector('.la-submit');

        form.onsubmit = async (ev) => {
          ev.preventDefault();
          errEl.textContent = '';
          const current_password = form.current_password.value;
          const new_password = form.new_password.value;
          const confirm = form.confirm.value;
          const regen_recovery = !!form.regen_recovery.checked;

          if (!current_password) { errEl.textContent = t('errEmpty'); return; }
          if (!new_password && !regen_recovery) { errEl.textContent = t('errSecEmpty'); return; }
          if (new_password && new_password !== confirm) { errEl.textContent = t('errMismatch'); return; }

          submitBtn.disabled = true;
          try {
            const { data: sessData } = await sb.auth.getSession();
            const token = sessData?.session?.access_token;
            const res = await fetch('/auth/v1/change-password', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                ...(token ? { Authorization: 'Bearer ' + token } : {}),
              },
              body: JSON.stringify({ current_password, new_password: new_password || undefined, regen_recovery }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
              ctx.Sfx?.error?.();
              errEl.textContent = data.error_description || data.message || t('errNet');
              return;
            }
            if (data.session?.access_token && data.session?.refresh_token) {
              try {
                await sb.auth.setSession({
                  access_token: data.session.access_token,
                  refresh_token: data.session.refresh_token,
                });
              } catch {}
            }
            ctx.Sfx?.buy?.();
            UI.toast(t('secSaved'));
            if (data.recovery_code) {
              if (closeBtn) closeBtn.hidden = true;
              showRecoveryCodeStep(el, data.recovery_code, () => close(true));
            } else {
              close(true);
            }
          } catch {
            errEl.textContent = t('errNet');
          } finally {
            submitBtn.disabled = false;
          }
        };
      },
    });
  }

  function hasStoredSession() {
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k || !/^sb-.*-auth-token$/.test(k)) continue;
        const raw = JSON.parse(localStorage.getItem(k) || 'null');
        const rt = raw?.refresh_token || raw?.currentSession?.refresh_token;
        if (rt && typeof rt === 'string' && rt.length > 8) return true;
        const tok = raw?.access_token || raw?.currentSession?.access_token;
        const exp = Number(raw?.expires_at || raw?.currentSession?.expires_at || 0);
        if (tok && (!exp || exp > Math.floor(Date.now() / 1000) + 10)) return true;
      }
    } catch {}
    return false;
  }

  global.LOCAL_AUTH = {
    t,
    bind,
    open,
    openSecurity,
    hasStoredSession,
  };
})(window);
