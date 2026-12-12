import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { sanitizeSaveData } from './save-guard.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = path.resolve(__dirname, '..');
export const DATA_DIR = path.join(ROOT_DIR, 'data');
export const SAVES_DIR = path.join(DATA_DIR, 'saves');
const DB_PATH = path.join(DATA_DIR, 'db.json');

fs.mkdirSync(SAVES_DIR, { recursive: true });

function defaultDb() {
  const now = new Date().toISOString();
  return {
    users: {
      '00000000-0000-4000-8000-000000000001': {
        id: '00000000-0000-4000-8000-000000000001',
        username: 'Red',
        usernameLower: 'red',
        email: 'red@local.pokecatch',
        name: 'Red',
        provider: 'local',
        avatar_url: null,
        passwordSalt: null,
        passwordHash: null,
        recoverySalt: null,
        recoveryHash: null,
        isAdmin: true,
        verified: true,
        ban: null,
        hold: null,
        created_at: now,
        last_seen: Date.now(),
      },
    },
    friends: [], // { a, b, requester, status: 'pending'|'accepted', created_at }
    trades: [],  // trade rows
    market: [],  // market rows
    gifts: [],   // { id, uid, kind, payload, message, created_at, expires_at, claimed }
    raids: {
      rerolls: {}, // `${uid}:${day}` -> reg
      scores: [],  // { uid, reg, boss, ms, team, name, tag, sprite, frame, at }
      zones: [],   // { uid, zone, mons, name, tag, sprite, frame, at }
    },
    tower: {
      scores: [],  // { uid, week, floor, team, name, tag, sprite, frame, at }
    },
    worldboss: {
      first: null,
      ed: null,
      attacks: [], // { uid, n, day, uids, dmg, at }
    },
    events: {
      fete: {},    // `${uid}:${reg}` -> { id, uid }
      fete15: {},  // `${uid}:${reg}` -> { id, uid }
      noel: {},    // uid -> { [day]: box }
      under: {},   // `${uid}:${day}` -> { n }
    },
    news: [], // { id, at, p, k, ... }
    sessions: {}, // uid/anon -> { lastSeen, playMs, badges, dex, name }
    coop: {
      rooms: {},       // roomId -> room state
      unlocks: {},     // uid -> { [speciesId]: true } (local Solo Trial clears)
      hostClears: {},  // uid -> { [speciesId]: true } (active Host Co-op victories ONLY; guest rescue does NOT count)
      daily: {},       // `${uid}:${day}` -> { hosts: { [speciesId]: n } }
      history: [],     // recent completed rooms
    },
    geneLab: {
      totalSubmitted: 0,
      breakthroughs: 0,
      typePools: {},
      families: {},
      contributors: {},
      log: [],
    },
    quota: {},      // uid -> { seq, lastSubmitAt, totalBatches, carryPts, violations, lastK }
    cheatLogs: [],  // [{ uid, at, reasons, kValue, pValue, warnings }]
  };
}

function loadDb() {
  try {
    if (fs.existsSync(DB_PATH)) {
      const raw = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
      return Object.assign(defaultDb(), raw);
    }
  } catch (err) {
    console.warn('[db] Failed to parse db.json, creating fresh DB:', err.message);
  }
  const fresh = defaultDb();
  writeJsonAtomic(DB_PATH, fresh);
  return fresh;
}

function writeJsonAtomic(filePath, data) {
  const tmp = filePath + '.' + process.pid + '.' + Math.random().toString(36).slice(2) + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, filePath);
}

export const db = loadDb();

let saveTimer = null;
export function persistDb(immediate = false) {
  if (immediate) {
    if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
    try { writeJsonAtomic(DB_PATH, db); } catch (e) { console.error('[db] persist error:', e); }
    return;
  }
  if (!saveTimer) {
    saveTimer = setTimeout(() => {
      saveTimer = null;
      try { writeJsonAtomic(DB_PATH, db); } catch (e) { console.error('[db] persist error:', e); }
    }, 250);
  }
}

function saveFilePath(userId) {
  const safe = String(userId).replace(/[^a-zA-Z0-9_-]/g, '');
  return path.join(SAVES_DIR, `${safe}.json`);
}

export function getSave(userId) {
  const fp = saveFilePath(userId);
  if (!fs.existsSync(fp)) return null;
  try {
    return JSON.parse(fs.readFileSync(fp, 'utf8'));
  } catch {
    return null;
  }
}

export function listAllSaves() {
  const out = [];
  if (!fs.existsSync(SAVES_DIR)) return out;
  for (const f of fs.readdirSync(SAVES_DIR)) {
    if (!f.endsWith('.json')) continue;
    try {
      out.push(JSON.parse(fs.readFileSync(path.join(SAVES_DIR, f), 'utf8')));
    } catch {}
  }
  return out;
}

export function putSave(userId, saveData, updatedAt = new Date().toISOString()) {
  const prev = getSave(userId);
  const { data: cleanData } = sanitizeSaveData(saveData, { userId, prevSave: prev, db });
  const backups = Array.isArray(prev?.backups) ? prev.backups.slice(0, 4) : [];
  if (prev?.data) {
    backups.unshift({
      id: crypto.randomUUID(),
      at: prev.updated_at,
      data: prev.data,
    });
  }
  const trainer = cleanData?.trainer || {};
  let tag = trainer.tag;
  if (trainer.name && !/^\d{4}$/.test(String(tag || ''))) {
    tag = String(Math.floor(1000 + Math.random() * 9000));
    cleanData.trainer.tag = tag;
  }
  const record = {
    user_id: userId,
    data: cleanData,
    updated_at: updatedAt,
    name: trainer.name || prev?.name || db.users[userId]?.name || 'Trainer',
    tag: tag || prev?.tag || '0001',
    sprite: trainer.sprite || prev?.sprite || 'red',
    frame: trainer.frame || prev?.frame || 'base',
    backups,
  };
  writeJsonAtomic(saveFilePath(userId), record);
  if (db.users[userId]) {
    db.users[userId].last_seen = Date.now();
    if (trainer.name) db.users[userId].trainerName = trainer.name;
    persistDb();
  }
  return record;
}

// Atomically mutate a player's server-side save data in place (preserving updated_at so optimistic lock stays intact)
export function mutateSaveInPlace(userId, mutator) {
  const rec = getSave(userId);
  if (!rec || !rec.data || typeof mutator !== 'function') return null;
  const ok = mutator(rec.data);
  if (ok === false) return null;
  writeJsonAtomic(saveFilePath(userId), rec);
  return rec;
}

export function createUser({ name, username, provider = 'local', isAdmin = false, passwordSalt = null, passwordHash = null, recoverySalt = null, recoveryHash = null }) {
  const id = crypto.randomUUID();
  const cleanName = (String(username || name || 'Trainer').trim().slice(0, 24)) || 'Trainer';
  const slug = cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '') || 'trainer';
  const user = {
    id,
    username: cleanName,
    usernameLower: cleanName.toLowerCase(),
    email: `${slug}.${id.slice(0, 6)}@local.pokecatch`,
    name: cleanName,
    provider,
    avatar_url: null,
    passwordSalt,
    passwordHash,
    recoverySalt,
    recoveryHash,
    isAdmin,
    verified: false,
    ban: null,
    hold: null,
    created_at: new Date().toISOString(),
    last_seen: Date.now(),
  };
  db.users[id] = user;
  persistDb(true);
  return user;
}

export function findUserByUsername(username) {
  const key = String(username || '').trim().toLowerCase();
  if (!key) return null;
  for (const u of Object.values(db.users)) {
    const uName = (u.usernameLower || u.username || u.name || '').toLowerCase();
    if (uName === key || String(u.email || '').toLowerCase() === key) return u;
  }
  return null;
}

export function getUserByTrainerCode(code) {
  const clean = String(code || '').trim();
  const m = clean.match(/^(.+)#(\d{4})$/);
  const saves = listAllSaves();
  if (m) {
    const [, nm, tg] = m;
    const hit = saves.find(s => String(s.name || '').toLowerCase() === nm.toLowerCase() && String(s.tag) === tg);
    if (hit) return { uid: hit.user_id, save: hit };
  }
  // Fallback: match by user name or id
  for (const u of Object.values(db.users)) {
    if (u.id === clean || u.name.toLowerCase() === clean.toLowerCase()) {
      return { uid: u.id, save: getSave(u.id) };
    }
  }
  return null;
}

export function buildTrainerCard(uid) {
  const u = db.users[uid];
  const sv = getSave(uid);
  const d = sv?.data || {};
  const tr = d.trainer || {};
  const mons = Array.isArray(d.mons) ? d.mons : [];
  const teamIds = Array.isArray(d.team) ? d.team : [];
  const team = teamIds.map(id => mons.find(m => m && m.uid === id)).filter(Boolean).map(m => ({
    id: m.id, level: m.level, shiny: !!m.shiny, rank: m.rank || 0,
  }));
  const dex = d.dex || {};
  const seenShiny = d.seenShiny || {};
  return {
    uid,
    name: tr.name || sv?.name || u?.name || 'Trainer',
    tag: tr.tag || sv?.tag || '0001',
    sprite: tr.sprite || sv?.sprite || 'red',
    frame: tr.frame || sv?.frame || 'base',
    since: tr.since || Date.parse(u?.created_at || new Date().toISOString()),
    badges: Array.isArray(d.adv?.badges) ? d.adv.badges : [],
    dex: Object.keys(dex).length,
    shiny: Object.keys(seenShiny).length,
    team,
    stats: d.stats || {},
    verified: !!u?.verified,
    admin: !!u?.isAdmin,
    online: !!(u && Date.now() - (u.last_seen || 0) < 10 * 60_000),
    updated_at: sv?.updated_at || u?.created_at || new Date().toISOString(),
  };
}

process.on('SIGINT', () => { persistDb(true); process.exit(0); });
process.on('SIGTERM', () => { persistDb(true); process.exit(0); });
