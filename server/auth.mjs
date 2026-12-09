import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DATA_DIR, db, createUser, persistDb } from './db.mjs';

const SECRET_PATH = path.join(DATA_DIR, 'secret.key');
function loadSecret() {
  if (fs.existsSync(SECRET_PATH)) return fs.readFileSync(SECRET_PATH, 'utf8').trim();
  const s = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(SECRET_PATH, s, 'utf8');
  return s;
}
const JWT_SECRET = loadSecret();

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
  if (s !== expected) return null;
  try {
    const payload = JSON.parse(Buffer.from(p, 'base64url').toString('utf8'));
    if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

export function toSupabaseUser(u) {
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
      provider: u.provider || 'discord',
      providers: [u.provider || 'discord'],
    },
    user_metadata: {
      name: u.name,
      full_name: u.name,
      avatar_url: u.avatar_url || null,
      custom_claims: { global_name: u.name },
    },
    identities: [],
    created_at: u.created_at,
    updated_at: u.created_at,
  };
}

export function issueSession(user) {
  const expiresIn = 86400 * 30;
  const expiresAt = Math.floor(Date.now() / 1000) + expiresIn;
  const access_token = signJwt({
    sub: user.id,
    aud: 'authenticated',
    role: 'authenticated',
    email: user.email,
    provider: user.provider || 'discord',
  }, expiresIn);
  const refresh_token = `rt_${user.id}_${crypto.randomBytes(12).toString('hex')}`;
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

export function getUserFromRequest(req) {
  const auth = req.headers.authorization || '';
  const m = auth.match(/^Bearer\s+(.+)$/i);
  if (!m) return null;
  const payload = verifyJwt(m[1].trim());
  if (!payload?.sub) return null;
  return db.users[payload.sub] || null;
}

function escHtml(s) {
  return String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function redirectWithSession(res, redirectTo, user) {
  const sess = issueSession(user);
  const hash = new URLSearchParams({
    access_token: sess.access_token,
    expires_at: String(sess.expires_at),
    expires_in: String(sess.expires_in),
    refresh_token: sess.refresh_token,
    token_type: 'bearer',
    type: 'magiclink',
  }).toString();
  const base = (redirectTo || '/').split('#')[0];
  res.writeHead(302, { Location: `${base}#${hash}` });
  res.end();
}

export async function handleAuth(req, res, urlObj, readBody) {
  const pathname = urlObj.pathname;

  // GET /auth/v1/authorize -> local trainer login / account switcher
  if (req.method === 'GET' && pathname === '/auth/v1/authorize') {
    const provider = urlObj.searchParams.get('provider') || 'discord';
    const redirectTo = urlObj.searchParams.get('redirect_to') || '/';
    const pickUid = urlObj.searchParams.get('uid');
    const newName = urlObj.searchParams.get('create');

    if (pickUid && db.users[pickUid]) {
      return redirectWithSession(res, redirectTo, db.users[pickUid]);
    }
    if (newName && newName.trim()) {
      const u = createUser({ name: newName.trim(), provider, isAdmin: false });
      return redirectWithSession(res, redirectTo, u);
    }

    const users = Object.values(db.users);
    const cards = users.map(u => {
      const link = `/auth/v1/authorize?provider=${encodeURIComponent(provider)}&redirect_to=${encodeURIComponent(redirectTo)}&uid=${encodeURIComponent(u.id)}`;
      return `<a class="acct" href="${escHtml(link)}">
        <div class="av">${escHtml(u.name.slice(0, 1).toUpperCase())}</div>
        <div class="info">
          <b>${escHtml(u.name)} ${u.isAdmin ? '<span class="badge">ADMIN</span>' : ''}</b>
          <small>${escHtml(u.email)}</small>
        </div>
        <span class="go">登录 →</span>
      </a>`;
    }).join('');

    const html = `<!doctype html>
<html lang="zh-Hans">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Poke'Catch 本地账号登录</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center; background: #12141c; color: #e8ecf4; font-family: system-ui, -apple-system, sans-serif; padding: 20px; }
    .card { width: 100%; max-width: 440px; background: #1b1f2e; border: 1px solid #2d344d; border-radius: 16px; padding: 24px; box-shadow: 0 20px 60px rgba(0,0,0,.45); }
    h1 { margin: 0 0 6px; font-size: 20px; color: #ffcb05; }
    p.sub { margin: 0 0 18px; color: #9aa4bf; font-size: 13px; line-height: 1.5; }
    .list { display: flex; flex-direction: column; gap: 10px; margin-bottom: 18px; }
    .acct { display: flex; align-items: center; gap: 12px; padding: 12px 14px; border-radius: 12px; background: #23283b; border: 1px solid #323a56; color: inherit; text-decoration: none; transition: .15s; }
    .acct:hover { border-color: #ffcb05; background: #2a3047; }
    .av { width: 38px; height: 38px; border-radius: 10px; background: #3b4cca; color: #fff; font-weight: 800; display: grid; place-items: center; font-size: 16px; flex-shrink: 0; }
    .info { flex: 1; min-width: 0; }
    .info b { display: flex; align-items: center; gap: 6px; font-size: 15px; }
    .info small { color: #8c96b2; font-size: 12px; }
    .badge { font-size: 10px; padding: 2px 6px; border-radius: 6px; background: #ffcb05; color: #12141c; font-weight: 800; }
    .go { color: #ffcb05; font-weight: 700; font-size: 13px; }
    form { display: flex; gap: 8px; padding-top: 14px; border-top: 1px solid #2d344d; }
    input { flex: 1; background: #12141c; border: 1px solid #323a56; color: #e8ecf4; padding: 10px 12px; border-radius: 10px; font: inherit; font-size: 14px; }
    input:focus { outline: none; border-color: #ffcb05; }
    button { background: #ffcb05; color: #12141c; border: 0; border-radius: 10px; padding: 10px 16px; font: inherit; font-weight: 700; cursor: pointer; }
    button:hover { filter: brightness(1.06); }
    .back { display: inline-block; margin-top: 14px; color: #8c96b2; font-size: 12px; text-decoration: none; }
    .back:hover { color: #e8ecf4; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Poke'Catch 本地账号服务</h1>
    <p class="sub">选择一个本地训练家账号登录（所有存档、好友、交换与市场数据均保存在本地后端）。</p>
    <div class="list">${cards}</div>
    <form method="GET" action="/auth/v1/authorize">
      <input type="hidden" name="provider" value="${escHtml(provider)}">
      <input type="hidden" name="redirect_to" value="${escHtml(redirectTo)}">
      <input name="create" placeholder="新建本地训练家名称…" maxlength="24" required>
      <button type="submit">创建并登录</button>
    </form>
    <a class="back" href="${escHtml(redirectTo)}">← 返回游戏（暂不登录）</a>
  </div>
</body>
</html>`;
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(html);
    return true;
  }

  // GET /auth/v1/user
  if (req.method === 'GET' && pathname === '/auth/v1/user') {
    const u = getUserFromRequest(req);
    if (!u) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ message: 'Invalid JWT', status: 401 }));
      return true;
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(toSupabaseUser(u)));
    return true;
  }

  // POST /auth/v1/token
  if (req.method === 'POST' && pathname === '/auth/v1/token') {
    const grantType = urlObj.searchParams.get('grant_type') || 'refresh_token';
    const body = await readBody();
    let user = null;
    if (grantType === 'refresh_token') {
      const rt = String(body?.refresh_token || '');
      const m = rt.match(/^rt_([0-9a-f-]+)_/i);
      if (m && db.users[m[1]]) user = db.users[m[1]];
      if (!user) user = getUserFromRequest(req);
      if (!user) user = Object.values(db.users)[0];
    } else if (grantType === 'password') {
      const email = String(body?.email || '').toLowerCase();
      user = Object.values(db.users).find(u => u.email.toLowerCase() === email) || Object.values(db.users)[0];
    }
    if (!user) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'invalid_grant', error_description: 'User not found' }));
      return true;
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(issueSession(user)));
    return true;
  }

  // POST /auth/v1/logout
  if (req.method === 'POST' && pathname === '/auth/v1/logout') {
    res.writeHead(204);
    res.end();
    return true;
  }

  return false;
}
