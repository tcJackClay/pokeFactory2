import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DATA_DIR, db, createUser, findUserByUsername, persistDb } from './db.mjs';

const SECRET_PATH = path.join(DATA_DIR, 'secret.key');
function loadSecret() {
  if (fs.existsSync(SECRET_PATH)) return fs.readFileSync(SECRET_PATH, 'utf8').trim();
  const s = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(SECRET_PATH, s, 'utf8');
  return s;
}
const JWT_SECRET = loadSecret();

// ---------- Password & Recovery Code Crypto (Node built-in scrypt) ----------
const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function hashSecret(plain, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(String(plain), salt, 64).toString('hex');
  return { salt, hash };
}

export function verifySecret(plain, salt, expectedHash) {
  if (!salt || !expectedHash) return false;
  try {
    const derived = crypto.scryptSync(String(plain), salt, 64);
    const expected = Buffer.from(expectedHash, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function generateRecoveryCode() {
  const bytes = crypto.randomBytes(12);
  let chars = '';
  for (let i = 0; i < 12; i++) {
    chars += RECOVERY_ALPHABET[bytes[i] % RECOVERY_ALPHABET.length];
  }
  return `POKE-${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}`;
}

function normalizeRecoveryCode(code) {
  return String(code || '').trim().toUpperCase().replace(/\s+/g, '');
}

// Ensure default admin account 'Red' has a strong password (NEVER hardcoded weak '123456')
(function ensureDefaultAdminPassword() {
  const admin = db.users['00000000-0000-4000-8000-000000000001'];
  if (!admin) return;
  let changed = false;
  if (!admin.username) { admin.username = admin.name || 'Red'; changed = true; }
  if (!admin.usernameLower) { admin.usernameLower = admin.username.toLowerCase(); changed = true; }
  if (!Number.isInteger(admin.tokenVersion) || admin.tokenVersion < 1) { admin.tokenVersion = 1; changed = true; }
  if (!Array.isArray(admin.refreshTokens)) { admin.refreshTokens = []; changed = true; }
  const envPass = String(process.env.POKEFACTORY_ADMIN_PASSWORD || '').trim();
  const isWeakLegacy = admin.passwordHash && verifySecret('123456', admin.passwordSalt, admin.passwordHash);
  if (!admin.passwordHash || isWeakLegacy) {
    const strongPass = envPass.length >= 8 ? envPass : crypto.randomBytes(15).toString('base64url');
    const { salt, hash } = hashSecret(strongPass);
    admin.passwordSalt = salt;
    admin.passwordHash = hash;
    admin.tokenVersion = (admin.tokenVersion || 1) + 1;
    admin.refreshTokens = [];
    changed = true;
    if (!envPass) {
      console.log('[auth] Default admin account initialized with a strong random password (set POKEFACTORY_ADMIN_PASSWORD env to customize).');
    }
  }
  if (!admin.recoveryHash) {
    const code = generateRecoveryCode();
    const { salt, hash } = hashSecret(normalizeRecoveryCode(code));
    admin.recoverySalt = salt;
    admin.recoveryHash = hash;
    changed = true;
  }
  if (changed) persistDb();
})();

// ---------- Lightweight In-Memory IP Rate Limiter ----------
const rateBuckets = new Map();
function getClientIp(req) {
  if (process.env.TRUST_PROXY === '1' && req.headers['x-forwarded-for']) {
    return String(req.headers['x-forwarded-for']).split(',')[0].trim();
  }
  return String(req.socket?.remoteAddress || 'local');
}
function checkRateLimit(req, action, maxHits, windowMs) {
  const ip = getClientIp(req);
  const key = `${action}:${ip}`;
  const now = Date.now();
  const list = (rateBuckets.get(key) || []).filter(ts => now - ts < windowMs);
  if (list.length >= maxHits) {
    rateBuckets.set(key, list);
    return false;
  }
  list.push(now);
  rateBuckets.set(key, list);
  return true;
}

// ---------- Validation ----------
function validateUsername(raw) {
  const u = String(raw || '').trim();
  if (u.length < 2 || u.length > 24) {
    return { ok: false, error: '用户名长度需在 2~24 个字符之间。' };
  }
  if (!/^[\u4e00-\u9fa5\u3040-\u30ff\uac00-\ud7afa-zA-Z0-9_-]+$/.test(u)) {
    return { ok: false, error: '用户名仅支持中英文、数字、下划线和连字符。' };
  }
  return { ok: true, value: u };
}

function validatePassword(raw) {
  const p = String(raw || '');
  if (p.length < 6 || p.length > 72) {
    return { ok: false, error: '密码长度需在 6~72 个字符之间。' };
  }
  return { ok: true, value: p };
}

// ---------- JWT & Supabase Session Helpers ----------
function b64url(input) {
  return Buffer.from(input).toString('base64url');
}

export function signJwt(payload, expiresInSec = 86400 * 30) {
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: 'HS256', typ: 'JWT' };
  const body = { ...payload, iat: now, exp: now + expiresInSec };
  const segs = `${b64url(JSON.stringify(header))}.${b64url(JSON.stringify(body))}`;
  const sig = crypto.createHmac('sha256', JWT_SECRET).update(segs).digest('base64url');
  return `${segs}.${sig}`;
}

export function verifyJwt(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [h, p, s] = parts;
  const expected = crypto.createHmac('sha256', JWT_SECRET).update(`${h}.${p}`).digest('base64url');
  const sigBuf = Buffer.from(s, 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const header = JSON.parse(Buffer.from(h, 'base64url').toString('utf8'));
    if (header?.alg !== 'HS256' || header?.typ !== 'JWT') return null;
    const payload = JSON.parse(Buffer.from(p, 'base64url').toString('utf8'));
    if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

const REFRESH_TTL_MS = 86400 * 60 * 1000; // 60 days
const MAX_REFRESH_TOKENS_PER_USER = 5;

function ensureUserSessionFields(user) {
  if (!Number.isInteger(user.tokenVersion) || user.tokenVersion < 1) user.tokenVersion = 1;
  if (!Array.isArray(user.refreshTokens)) user.refreshTokens = [];
  const now = Date.now();
  user.refreshTokens = user.refreshTokens.filter(rt => rt && rt.id && rt.hash && (!rt.expiresAt || rt.expiresAt > now));
}

function revokeAllUserSessions(user) {
  ensureUserSessionFields(user);
  user.tokenVersion = (user.tokenVersion || 1) + 1;
  user.refreshTokens = [];
}

function consumeRefreshToken(rawToken) {
  if (!rawToken || typeof rawToken !== 'string') return null;
  const m = rawToken.match(/^rt_([0-9a-f]{16})\.([0-9a-f]{48})$/i);
  if (!m) return null;
  const [, tokenId, secret] = m;
  const now = Date.now();
  for (const user of Object.values(db.users)) {
    if (!Array.isArray(user?.refreshTokens) || !user.refreshTokens.length) continue;
    const idx = user.refreshTokens.findIndex(entry => entry && entry.id === tokenId);
    if (idx === -1) continue;
    const entry = user.refreshTokens[idx];
    if (entry.expiresAt && entry.expiresAt <= now) {
      user.refreshTokens.splice(idx, 1);
      persistDb();
      return null;
    }
    if (!verifySecret(secret, entry.salt, entry.hash)) return null;
    // Rotate: single-use refresh token is immediately consumed
    user.refreshTokens.splice(idx, 1);
    return user;
  }
  return null;
}

export function toSupabaseUser(u) {
  const displayName = u.username || u.name || 'Trainer';
  return {
    id: u.id,
    aud: 'authenticated',
    role: 'authenticated',
    email: u.email,
    email_confirmed_at: u.created_at,
    phone: '',
    confirmed_at: u.created_at,
    last_sign_in_at: new Date().toISOString(),
    app_metadata: {
      provider: 'local',
      providers: ['local'],
    },
    user_metadata: {
      name: displayName,
      full_name: displayName,
      username: displayName,
      avatar_url: u.avatar_url || null,
      custom_claims: { global_name: displayName },
    },
    identities: [],
    created_at: u.created_at,
    updated_at: u.created_at,
  };
}

export function issueSession(user) {
  ensureUserSessionFields(user);
  const expiresIn = 86400 * 30;
  const expiresAt = Math.floor(Date.now() / 1000) + expiresIn;
  const access_token = signJwt({
    sub: user.id,
    tv: user.tokenVersion,
    aud: 'authenticated',
    role: 'authenticated',
    email: user.email,
    provider: 'local',
  }, expiresIn);
  const rtId = crypto.randomBytes(8).toString('hex');
  const rtSecret = crypto.randomBytes(24).toString('hex');
  const rtHash = hashSecret(rtSecret);
  user.refreshTokens.push({
    id: rtId,
    salt: rtHash.salt,
    hash: rtHash.hash,
    createdAt: Date.now(),
    expiresAt: Date.now() + REFRESH_TTL_MS,
  });
  if (user.refreshTokens.length > MAX_REFRESH_TOKENS_PER_USER) {
    user.refreshTokens = user.refreshTokens.slice(-MAX_REFRESH_TOKENS_PER_USER);
  }
  const refresh_token = `rt_${rtId}.${rtSecret}`;
  user.last_seen = Date.now();
  persistDb();
  return {
    access_token,
    token_type: 'bearer',
    expires_in: expiresIn,
    expires_at: expiresAt,
    refresh_token,
    user: toSupabaseUser(user),
  };
}

export function getUserFromToken(token) {
  const payload = verifyJwt(token);
  if (!payload?.sub) return null;
  const user = db.users[payload.sub] || null;
  if (!user) return null;
  // Legacy sessions created before tokenVersion rollout have user.tokenVersion === undefined and payload.tv === undefined.
  // Any logout, password change, recovery, or new login sets user.tokenVersion >= 1 and strictly revokes older tokens.
  const expectedTv = user.tokenVersion == null ? 0 : Number(user.tokenVersion);
  const actualTv = payload.tv == null ? 0 : Number(payload.tv);
  if (actualTv !== expectedTv) return null;
  return user;
}

export function getUserFromRequest(req) {
  const auth = req.headers.authorization || '';
  const m = auth.match(/^Bearer\s+(.+)$/i);
  if (!m) return null;
  return getUserFromToken(m[1].trim());
}

function sanitizeRedirectTo(raw, req) {
  const fallback = '/';
  if (!raw || typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    const reqHost = String(req.headers.host || '').toLowerCase();
    if ((parsed.protocol === 'http:' || parsed.protocol === 'https:') && parsed.host.toLowerCase() === reqHost) {
      return parsed.pathname + parsed.search;
    }
  } catch {}
  return fallback;
}

function sendJson(res, status, obj) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
  return true;
}

function escHtml(s) {
  return String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export async function handleAuth(req, res, urlObj, readBody) {
  const pathname = urlObj.pathname;

  // POST /auth/v1/signup -> Register with username + password, returns session + one-time recovery_code
  if (req.method === 'POST' && pathname === '/auth/v1/signup') {
    if (!checkRateLimit(req, 'signup', 8, 10 * 60_000)) {
      return sendJson(res, 429, { error: 'rate_limit', error_description: '注册请求过于频繁，请稍后再试。' });
    }
    const body = await readBody();
    const uCheck = validateUsername(body?.username || body?.name || String(body?.email || '').split('@')[0]);
    if (!uCheck.ok) return sendJson(res, 400, { error: 'invalid_username', error_description: uCheck.error });

    const pCheck = validatePassword(body?.password);
    if (!pCheck.ok) return sendJson(res, 400, { error: 'invalid_password', error_description: pCheck.error });

    if (findUserByUsername(uCheck.value)) {
      return sendJson(res, 409, { error: 'user_exists', error_description: '该用户名已被注册，请换一个或直接登录。' });
    }

    const pw = hashSecret(pCheck.value);
    const recoveryCode = generateRecoveryCode();
    const rc = hashSecret(normalizeRecoveryCode(recoveryCode));

    const user = createUser({
      username: uCheck.value,
      name: uCheck.value,
      provider: 'local',
      isAdmin: Object.keys(db.users).length === 0,
      passwordSalt: pw.salt,
      passwordHash: pw.hash,
      recoverySalt: rc.salt,
      recoveryHash: rc.hash,
    });

    const session = issueSession(user);
    return sendJson(res, 200, { ...session, recovery_code: recoveryCode });
  }

  // POST /auth/v1/recover -> Reset password using username + one-time recovery code
  if (req.method === 'POST' && pathname === '/auth/v1/recover') {
    if (!checkRateLimit(req, 'recover', 12, 60_000)) {
      return sendJson(res, 429, { error: 'rate_limit', error_description: '尝试次数过多，请 1 分钟后再试。' });
    }
    const body = await readBody();
    const user = findUserByUsername(body?.username);
    const code = normalizeRecoveryCode(body?.recovery_code || body?.code);
    const pCheck = validatePassword(body?.new_password || body?.password);
    if (!pCheck.ok) return sendJson(res, 400, { error: 'invalid_password', error_description: pCheck.error });

    if (!user || !verifySecret(code, user.recoverySalt, user.recoveryHash)) {
      return sendJson(res, 400, { error: 'invalid_recovery', error_description: '用户名或恢复码不正确。' });
    }

    const pw = hashSecret(pCheck.value);
    const newCode = generateRecoveryCode();
    const rc = hashSecret(normalizeRecoveryCode(newCode));
    user.passwordSalt = pw.salt;
    user.passwordHash = pw.hash;
    user.recoverySalt = rc.salt;
    user.recoveryHash = rc.hash;
    revokeAllUserSessions(user);
    persistDb(true);

    const session = issueSession(user);
    return sendJson(res, 200, { ...session, recovery_code: newCode });
  }

  // POST /auth/v1/change-password -> Change password or regenerate recovery code (authenticated)
  if (req.method === 'POST' && pathname === '/auth/v1/change-password') {
    const user = getUserFromRequest(req);
    if (!user) return sendJson(res, 401, { error: 'unauthorized', error_description: '请先登录。' });
    if (!checkRateLimit(req, 'chpw', 12, 60_000)) {
      return sendJson(res, 429, { error: 'rate_limit', error_description: '操作过于频繁，请稍后再试。' });
    }
    const body = await readBody();
    if (!verifySecret(body?.current_password || '', user.passwordSalt, user.passwordHash)) {
      return sendJson(res, 400, { error: 'wrong_password', error_description: '当前密码不正确。' });
    }
    let newRecovery = null;
    let passwordChanged = false;
    if (body?.new_password) {
      const pCheck = validatePassword(body.new_password);
      if (!pCheck.ok) return sendJson(res, 400, { error: 'invalid_password', error_description: pCheck.error });
      const pw = hashSecret(pCheck.value);
      user.passwordSalt = pw.salt;
      user.passwordHash = pw.hash;
      revokeAllUserSessions(user);
      passwordChanged = true;
    }
    if (body?.regen_recovery) {
      newRecovery = generateRecoveryCode();
      const rc = hashSecret(normalizeRecoveryCode(newRecovery));
      user.recoverySalt = rc.salt;
      user.recoveryHash = rc.hash;
    }
    persistDb(true);
    const session = passwordChanged ? issueSession(user) : null;
    return sendJson(res, 200, {
      ok: true,
      ...(newRecovery ? { recovery_code: newRecovery } : {}),
      ...(session ? { session } : {}),
    });
  }

  // POST /auth/v1/token -> grant_type=password | refresh_token
  if (req.method === 'POST' && pathname === '/auth/v1/token') {
    const grantType = urlObj.searchParams.get('grant_type') || 'refresh_token';
    const body = await readBody();

    if (grantType === 'password') {
      if (!checkRateLimit(req, 'login', 15, 60_000)) {
        return sendJson(res, 429, { error: 'rate_limit', error_description: '登录尝试过于频繁，请 1 分钟后再试。' });
      }
      const ident = body?.username || body?.email || '';
      const password = String(body?.password || '');
      const user = findUserByUsername(ident);
      if (!user || !verifySecret(password, user.passwordSalt, user.passwordHash)) {
        return sendJson(res, 400, { error: 'invalid_grant', error_description: '用户名或密码错误。' });
      }
      return sendJson(res, 200, issueSession(user));
    }

    if (grantType === 'refresh_token') {
      if (!checkRateLimit(req, 'refresh', 30, 60_000)) {
        return sendJson(res, 429, { error: 'rate_limit', error_description: '刷新请求过于频繁，请稍后再试。' });
      }
      const rt = String(body?.refresh_token || '').trim();
      const user = consumeRefreshToken(rt);
      if (!user) {
        return sendJson(res, 400, { error: 'invalid_grant', error_description: '登录状态已失效，请重新登录。' });
      }
      return sendJson(res, 200, issueSession(user));
    }

    return sendJson(res, 400, { error: 'unsupported_grant_type', error_description: '不支持的登录方式。' });
  }

  // GET /auth/v1/user
  if (req.method === 'GET' && pathname === '/auth/v1/user') {
    const u = getUserFromRequest(req);
    if (!u) return sendJson(res, 401, { message: 'Invalid JWT', status: 401 });
    return sendJson(res, 200, toSupabaseUser(u));
  }

  // POST /auth/v1/logout -> Revoke active tokens server-side
  if (req.method === 'POST' && pathname === '/auth/v1/logout') {
    const u = getUserFromRequest(req);
    if (u) {
      revokeAllUserSessions(u);
      persistDb(true);
    }
    res.writeHead(204);
    res.end();
    return true;
  }

  // GET /auth/v1/authorize -> Fallback standalone username/password/recovery page
  if (req.method === 'GET' && pathname === '/auth/v1/authorize') {
    const redirectTo = sanitizeRedirectTo(urlObj.searchParams.get('redirect_to'), req);
    const html = `<!doctype html>
<html lang="zh-Hans">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>PokeFactory 账号登录</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center; background: #12141c; color: #e8ecf4; font-family: system-ui, -apple-system, sans-serif; padding: 20px; }
    .card { width: 100%; max-width: 420px; background: #1b1f2e; border: 1px solid #2d344d; border-radius: 16px; padding: 24px; box-shadow: 0 20px 60px rgba(0,0,0,.45); }
    h1 { margin: 0 0 14px; font-size: 20px; color: #ffcb05; }
    .tabs { display: grid; grid-template-columns: repeat(3,1fr); gap: 6px; margin-bottom: 16px; }
    .tabs button { padding: 8px; border-radius: 9px; border: 1px solid #323a56; background: #23283b; color: #b6c0dc; cursor: pointer; font: inherit; font-size: 13px; font-weight: 700; }
    .tabs button.on { background: #ffcb05; color: #12141c; border-color: #ffcb05; }
    label { display: block; font-size: 12px; color: #9aa4bf; margin: 10px 0 4px; }
    input { width: 100%; background: #12141c; border: 1px solid #323a56; color: #e8ecf4; padding: 10px 12px; border-radius: 10px; font: inherit; font-size: 14px; }
    input:focus { outline: none; border-color: #ffcb05; }
    .submit { width: 100%; margin-top: 16px; background: #ffcb05; color: #12141c; border: 0; border-radius: 10px; padding: 11px; font: inherit; font-weight: 800; cursor: pointer; }
    .err { margin-top: 10px; color: #ff6b6b; font-size: 13px; min-height: 18px; }
    .rec-box { margin-top: 12px; padding: 14px; border-radius: 10px; background: #12141c; border: 1px solid #ffcb05; text-align: center; }
    .rec-code { font-family: ui-monospace, monospace; font-size: 18px; font-weight: 800; color: #ffcb05; letter-spacing: 1px; margin: 8px 0; user-select: all; }
    .back { display: inline-block; margin-top: 14px; color: #8c96b2; font-size: 12px; text-decoration: none; }
  </style>
</head>
<body>
  <div class="card">
    <h1>🔑 PokeFactory 账号服务</h1>
    <div class="tabs">
      <button type="button" data-t="login" class="on">登录</button>
      <button type="button" data-t="signup">注册</button>
      <button type="button" data-t="recover">恢复码找回</button>
    </div>
    <form id="f">
      <label>用户名</label>
      <input id="u" autocomplete="username" placeholder="2~24位中英文或数字" required>
      <div id="rc-wrap" hidden>
        <label>一次性恢复码</label>
        <input id="rc" placeholder="POKE-XXXX-XXXX-XXXX">
      </div>
      <label id="pw-lbl">密码</label>
      <input id="p" type="password" autocomplete="current-password" placeholder="至少 6 位" required>
      <div id="p2-wrap" hidden>
        <label>确认密码</label>
        <input id="p2" type="password" autocomplete="new-password" placeholder="再次输入密码">
      </div>
      <button class="submit" type="submit" id="btn">登录</button>
      <div class="err" id="err"></div>
    </form>
    <div id="done" hidden></div>
    <a class="back" href="${escHtml(redirectTo)}">← 返回游戏</a>
  </div>
  <script>
    const redirectTo = ${JSON.stringify(redirectTo)};
    let tab = 'login';
    const tabs = document.querySelectorAll('.tabs button');
    const rcWrap = document.getElementById('rc-wrap');
    const p2Wrap = document.getElementById('p2-wrap');
    const pwLbl = document.getElementById('pw-lbl');
    const btn = document.getElementById('btn');
    const err = document.getElementById('err');
    const f = document.getElementById('f');
    const done = document.getElementById('done');
    function setTab(t) {
      tab = t; err.textContent = '';
      tabs.forEach(b => b.classList.toggle('on', b.dataset.t === t));
      rcWrap.hidden = t !== 'recover';
      p2Wrap.hidden = t === 'login';
      pwLbl.textContent = t === 'recover' ? '新密码' : '密码';
      btn.textContent = t === 'login' ? '登录' : t === 'signup' ? '注册并登录' : '重置密码并登录';
    }
    tabs.forEach(b => b.onclick = () => setTab(b.dataset.t));
    function goBack(sess) {
      const hash = new URLSearchParams({
        access_token: sess.access_token,
        expires_at: String(sess.expires_at),
        expires_in: String(sess.expires_in),
        refresh_token: sess.refresh_token,
        token_type: 'bearer',
        type: 'magiclink',
      }).toString();
      location.replace(redirectTo.split('#')[0] + '#' + hash);
    }
    f.onsubmit = async (ev) => {
      ev.preventDefault(); err.textContent = '';
      const username = document.getElementById('u').value.trim();
      const password = document.getElementById('p').value;
      if (tab !== 'login' && password !== document.getElementById('p2').value) {
        err.textContent = '两次输入的密码不一致。'; return;
      }
      const url = tab === 'login' ? '/auth/v1/token?grant_type=password' : tab === 'signup' ? '/auth/v1/signup' : '/auth/v1/recover';
      const payload = tab === 'recover'
        ? { username, recovery_code: document.getElementById('rc').value.trim(), new_password: password }
        : { username, password };
      const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { err.textContent = d.error_description || d.message || '操作失败'; return; }
      if (d.recovery_code) {
        f.hidden = true; done.hidden = false;
        done.innerHTML = '<div class="rec-box"><b>请务必保存你的恢复码（仅显示一次）</b><div class="rec-code">' + d.recovery_code + '</div><p style="font-size:12px;color:#9aa4bf">忘记密码时可凭此恢复码自助重置密码。</p><button class="submit" id="go">我已保存，进入游戏</button></div>';
        document.getElementById('go').onclick = () => goBack(d);
      } else {
        goBack(d);
      }
    };
  </script>
</body>
</html>`;
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(html);
    return true;
  }

  return false;
}
