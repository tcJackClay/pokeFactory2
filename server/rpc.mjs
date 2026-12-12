import crypto from 'node:crypto';
import {
  db, persistDb, getSave, putSave, listAllSaves,
  getUserByTrainerCode, buildTrainerCard,
} from './db.mjs';
import { getUserFromRequest } from './auth.mjs';
import { broadcastEvent } from './ws.mjs';
import { createCoopRpcs } from './coop-raid.mjs';
import { createGeneLabRpcs } from './gene-lab.mjs';
import { TUTORIAL_QUOTA_CAP, QUOTA_CAP, SUBMIT_COOLDOWN_MS, auditSaveAndQuota } from './save-guard.mjs';

const CANDY_TYPES = [
  'normal', 'fire', 'water', 'grass', 'electric', 'ice',
  'fighting', 'poison', 'ground', 'flying', 'psychic', 'bug',
  'rock', 'ghost', 'dragon', 'dark', 'steel', 'fairy',
];
const BLOC_BOSSES = [143, 217, 463, 631, 317, 89, 518, 321, 71, 450, 306, 604, 473, 297, 214, 279];
const BLOC_TASTES = ['atk', 'def', 'spa', 'spd', 'spe'];
const MEGA_BOSSES = [71501, 73801, 73821, 77191, 71502, 73841, 73811, 73831];

const PARIS_FMT = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit',
});

function dateKeyParis(ms = Date.now()) {
  const parts = Object.fromEntries(PARIS_FMT.formatToParts(ms).map(p => [p.type, p.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function weekKeyParis(ms = Date.now()) {
  const day = dateKeyParis(ms);
  const d = new Date(day + 'T12:00:00Z');
  const dow = (d.getUTCDay() + 6) % 7; // Monday = 0
  return new Date(d.getTime() - dow * 86400_000).toISOString().slice(0, 10);
}

function fnv1a(str) {
  let h = 2166136261;
  for (const ch of String(str)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

function seededRand(seed) {
  let s = (seed % 2147483647) || 1;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

function sameTimestamp(a, b) {
  return !!a && !!b && Date.parse(a) === Date.parse(b);
}

function communityStats() {
  const now = Date.now();
  const users = Object.values(db.users);
  const online = Math.max(1, users.filter(u => now - (u.last_seen || 0) < 10 * 60_000).length);
  return { players: Math.max(1, users.length), online };
}

function getUserGifts(uid) {
  const now = Date.now();
  return db.gifts.filter(g =>
    (!g.uid || g.uid === uid) &&
    !g.claimed?.[uid] &&
    (!g.expires_at || Date.parse(g.expires_at) > now)
  ).map(g => ({
    id: g.id,
    kind: g.kind,
    payload: g.payload,
    message: g.message,
    created_at: g.created_at,
    expires_at: g.expires_at,
  }));
}

function getFriendsList(uid) {
  const out = [];
  for (const f of db.friends) {
    if (f.a !== uid && f.b !== uid) continue;
    const otherId = f.a === uid ? f.b : f.a;
    const card = buildTrainerCard(otherId);
    out.push({
      uid: otherId,
      status: f.status,
      incoming: f.status === 'pending' && f.requester !== uid,
      name: card.name,
      tag: card.tag,
      sprite: card.sprite,
      frame: card.frame,
      badges: card.badges.length,
      dex: card.dex,
      online: card.online,
      since: f.created_at,
    });
  }
  return out;
}

function getFriendsCounts(uid) {
  const list = getFriendsList(uid);
  return {
    acc: list.filter(x => x.status === 'accepted').length,
    inc: list.filter(x => x.incoming).length,
    out: list.filter(x => x.status === 'pending' && !x.incoming).length,
  };
}

function getMyTradeRow(uid) {
  const row = db.trades.find(t => t.owner === uid && t.status !== 'closed');
  return row || null;
}

function buildHead(user) {
  return {
    admin: !!user?.isAdmin,
    ban: user?.ban || null,
    hold: user?.hold || null,
    community: communityStats(),
    support: null,
  };
}

function processSessionLog(user, lg) {
  if (!lg || typeof lg !== 'object') return null;
  const key = user?.id || lg.anon || 'anon';
  db.sessions[key] = {
    lastSeen: Date.now(),
    playMs: +lg.ms || 0,
    badges: +lg.b || 0,
    dex: +lg.d || 0,
    name: lg.n || user?.name || 'Trainer',
  };
  if (user) user.last_seen = Date.now();

  if (Array.isArray(lg.ev) && lg.ev.length) {
    const playerName = (lg.n || user?.name || 'Trainer').split('#')[0];
    for (const ev of lg.ev.slice(0, 10)) {
      if (!ev || typeof ev !== 'object') continue;
      db.news.push({
        id: (db.news.at(-1)?.id || 0) + 1,
        at: Date.now(),
        p: playerName,
        ...ev,
      });
    }
    if (db.news.length > 200) db.news = db.news.slice(-200);
  }
  persistDb();

  const since = +lg.since || 0;
  const fresh = db.news.filter(n => n.id > since).slice(-30);
  const latest = db.news.at(-1)?.id || since;
  return { events: fresh, since: latest };
}

function jsonRes(res, status, data, extraHeaders = {}) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(JSON.stringify(data));
  return true;
}

function errRes(res, status, message, code = 'P0001') {
  return jsonRes(res, status, { code, message, details: null, hint: null });
}

// ---------- RPC Implementations ----------
const RPCS = {
  // === Sync / Save / Session ===
  log_session(params, user) {
    return processSessionLog(user, params) || { events: [], since: 0 };
  },

  cloud_head(_params, user) {
    if (!user) return { error: 'not_signed_in' };
    const sv = getSave(user.id);
    return {
      updated_at: sv?.updated_at || null,
      ...buildHead(user),
      gifts: getUserGifts(user.id).map(g => g.id),
      friends: getFriendsCounts(user.id),
    };
  },

  cloud_load(_params, user) {
    if (!user) return { error: 'not_signed_in' };
    const sv = getSave(user.id);
    return {
      ...buildHead(user),
      wire: false,
      gifts: getUserGifts(user.id),
      friends: getFriendsList(user.id),
      save: sv ? { data: sv.data, updated_at: sv.updated_at } : null,
    };
  },

  cloud_sync(params, user) {
    if (!user) return { error: 'not_signed_in' };
    const head = buildHead(user);
    const feed = params?.lg ? processSessionLog(user, params.lg) : null;
    const flist = getFriendsList(user.id);
    const gifts = getUserGifts(user.id);
    const existing = getSave(user.id);
    const resp = {
      head,
      wire: false,
      gifts,
      flist,
      ...(feed ? { feed } : {}),
      ...(params?.tr ? { trade: getMyTradeRow(user.id) } : {}),
    };

    // Write request
    if (params?.d && typeof params.d === 'object') {
      if (existing && params.base && !sameTimestamp(existing.updated_at, params.base)) {
        // Optimistic lock mismatch -> return server copy
        resp.save = { data: existing.data, updated_at: existing.updated_at };
        return resp;
      }
      const rec = putSave(user.id, params.d, new Date().toISOString());
      resp.wrote = { updated_at: rec.updated_at, name: rec.name, tag: rec.tag };
      return resp;
    }

    // Read / sync request
    if (!existing) {
      resp.save = null;
      return resp;
    }
    if (!params?.base || !sameTimestamp(existing.updated_at, params.base)) {
      resp.save = { data: existing.data, updated_at: existing.updated_at };
    } else {
      resp.name = existing.name;
      resp.tag = existing.tag;
    }
    return resp;
  },

  cloud_sync_p(params, user) {
    if (!params?.d && params?.p) {
      // Request full save since we store plain JSON locally
      return { full: true, delta: 'off' };
    }
    return RPCS.cloud_sync(params, user);
  },

  save_push(params, user) {
    if (!user) return null;
    const existing = getSave(user.id);
    if (existing && params?.base && !sameTimestamp(existing.updated_at, params.base)) {
      return null;
    }
    const rec = putSave(user.id, params.d, new Date().toISOString());
    return { updated_at: rec.updated_at, name: rec.name, tag: rec.tag };
  },

  save_put(params, user) {
    const r = RPCS.save_push(params, user);
    return r ? r.updated_at : null;
  },

  // === Friends ===
  friends_list(_params, user) {
    if (!user) return [];
    return getFriendsList(user.id);
  },

  friends_clear(_params, user) {
    if (!user) return { ok: false };
    db.friends = db.friends.filter(f => f.a !== user.id && f.b !== user.id);
    persistDb();
    return { ok: true };
  },

  friend_request(params, user) {
    if (!user) return { ok: false, error: 'not_signed_in' };
    const hit = getUserByTrainerCode(params?.code);
    if (!hit) return { ok: false, error: 'not_found' };
    if (hit.uid === user.id) return { ok: false, error: 'self' };
    const existing = db.friends.find(f =>
      (f.a === user.id && f.b === hit.uid) || (f.a === hit.uid && f.b === user.id)
    );
    if (existing) {
      if (existing.status === 'accepted') return { ok: false, error: 'already' };
      if (existing.requester !== user.id) {
        existing.status = 'accepted';
        persistDb();
        broadcastEvent(`friends:${hit.uid}`, 'accepted', { uid: user.id });
        return { ok: true, accepted: true, list: getFriendsList(user.id) };
      }
      return { ok: false, error: 'pending' };
    }
    db.friends.push({
      a: user.id,
      b: hit.uid,
      requester: user.id,
      status: 'pending',
      created_at: new Date().toISOString(),
    });
    persistDb();
    broadcastEvent(`friends:${hit.uid}`, 'request', { uid: user.id });
    return { ok: true, list: getFriendsList(user.id) };
  },

  friend_respond(params, user) {
    if (!user) return [];
    const other = params?.other;
    const idx = db.friends.findIndex(f =>
      ((f.a === user.id && f.b === other) || (f.a === other && f.b === user.id)) && f.status === 'pending'
    );
    if (idx >= 0) {
      if (params?.yes) {
        db.friends[idx].status = 'accepted';
        broadcastEvent(`friends:${other}`, 'accepted', { uid: user.id });
      } else {
        db.friends.splice(idx, 1);
      }
      persistDb();
    }
    return getFriendsList(user.id);
  },

  friend_remove(params, user) {
    if (!user) return [];
    const other = params?.other;
    db.friends = db.friends.filter(f =>
      !((f.a === user.id && f.b === other) || (f.a === other && f.b === user.id))
    );
    persistDb();
    return getFriendsList(user.id);
  },

  friend_card(params) {
    if (!params?.other || !db.users[params.other]) return null;
    return buildTrainerCard(params.other);
  },

  raid_card(params) {
    if (!params?.other || !db.users[params.other]) return null;
    return buildTrainerCard(params.other);
  },

  // === Trades (GTS) ===
  pick_check(params) {
    const now = Date.now();
    if (params?.tid) {
      const t = db.trades.find(x => x.id === params.tid);
      const open = !!t && ['open', 'any'].includes(t.status) && Date.parse(t.expires_at) > now;
      return { open, linked: false };
    }
    if (params?.mid) {
      const m = db.market.find(x => x.id === params.mid);
      const open = !!m && m.status === 'open' && Date.parse(m.expires_at) > now;
      return { open, linked: false };
    }
    return { open: false, linked: false };
  },

  linked_to() {
    return false;
  },

  trade_one(params) {
    const t = db.trades.find(x => x.id === params?.tid);
    if (!t) return null;
    return {
      id: t.id,
      owner: t.owner,
      live: ['open', 'any'].includes(t.status) && Date.parse(t.expires_at) > Date.now(),
    };
  },

  trade_me() {
    return { rules: [] };
  },

  trade_species(params, user) {
    const now = Date.now();
    const regs = new Set(params?.regs || []);
    const can = new Set(params?.can || []);
    const shy = new Set(params?.shy || []);
    const live = db.trades.filter(t =>
      ['open', 'any'].includes(t.status) &&
      t.owner !== user?.id &&
      Date.parse(t.expires_at) > now &&
      (!regs.size || regs.has(t.reg))
    );
    const counts = new Map();
    for (const t of live) {
      const key = `${t.give_id}:${t.give_shiny ? 1 : 0}`;
      const match = t.want_id == null || (t.give_shiny ? shy.has(t.want_id) : can.has(t.want_id));
      const cur = counts.get(key) || { id: t.give_id, shiny: !!t.give_shiny, n: 0, match: 0 };
      cur.n++;
      if (match) cur.match++;
      counts.set(key, cur);
    }
    return [...counts.values()];
  },

  trade_offers(params, user) {
    const now = Date.now();
    const regs = new Set(params?.regs || []);
    return db.trades.filter(t =>
      ['open', 'any'].includes(t.status) &&
      t.owner !== user?.id &&
      Date.parse(t.expires_at) > now &&
      t.give_id === params?.mon &&
      !!t.give_shiny === !!params?.shiny &&
      (!regs.size || regs.has(t.reg))
    );
  },

  trade_fresh(params, user) {
    const now = Date.now();
    const regs = new Set(params?.regs || []);
    return db.trades.filter(t =>
      ['open', 'any'].includes(t.status) &&
      t.owner !== user?.id &&
      Date.parse(t.expires_at) > now &&
      (!regs.size || regs.has(t.reg))
    ).slice(-40).reverse();
  },

  trade_friends(params, user) {
    if (!user) return [];
    const now = Date.now();
    const regs = new Set(params?.regs || []);
    const friendIds = new Set(getFriendsList(user.id).filter(f => f.status === 'accepted').map(f => f.uid));
    return db.trades.filter(t =>
      ['open', 'any'].includes(t.status) &&
      friendIds.has(t.owner) &&
      Date.parse(t.expires_at) > now &&
      (!regs.size || regs.has(t.reg))
    );
  },

  trade_wants(params, user) {
    const now = Date.now();
    const regs = new Set(params?.regs || []);
    const mons = new Set(params?.mons || []);
    return db.trades.filter(t =>
      ['open', 'any'].includes(t.status) &&
      t.owner !== user?.id &&
      Date.parse(t.expires_at) > now &&
      (!regs.size || regs.has(t.reg)) &&
      !!t.give_shiny === !!params?.shiny &&
      (t.want_id == null || mons.has(t.want_id))
    );
  },

  trade_create(params, user) {
    if (!user) return { error: 'not_signed_in' };
    const mon = params?.mon;
    if (!mon) return { error: 'invalid_mon' };
    // Close any old open trade by same owner
    for (const t of db.trades) {
      if (t.owner === user.id && ['open', 'any'].includes(t.status)) t.status = 'closed';
    }
    const days = Math.max(1, Math.min(14, +params?.days || 3));
    const now = Date.now();
    const row = {
      id: crypto.randomUUID(),
      owner: user.id,
      owner_name: params?.name || user.name,
      owner_sprite: params?.sprite || 'red',
      give_id: mon.id,
      give_shiny: !!mon.shiny,
      give_mon: mon,
      want_id: params?.want ?? null,
      have: params?.have || null,
      friends_only: !!params?.friends,
      reg: params?.region || 'kanto',
      status: params?.want ? 'open' : 'any',
      taker: null,
      taker_name: null,
      taker_sprite: null,
      taker_mon: null,
      created_at: new Date(now).toISOString(),
      expires_at: new Date(now + days * 86400_000).toISOString(),
    };
    db.trades.push(row);
    persistDb();
    return row;
  },

  trade_accept(params, user) {
    if (!user) return { error: 'not_signed_in' };
    const t = db.trades.find(x => x.id === params?.tid);
    if (!t || !['open', 'any'].includes(t.status) || Date.parse(t.expires_at) <= Date.now()) {
      return { error: 'gone' };
    }
    if (t.owner === user.id) return { error: 'self' };
    t.status = 'accepted';
    t.taker = user.id;
    t.taker_name = params?.name || user.name;
    t.taker_sprite = params?.sprite || 'red';
    t.taker_mon = params?.mon;
    persistDb();
    broadcastEvent(`trades:${t.owner}`, 'accepted', {
      id: t.id,
      taker_name: t.taker_name,
      taker_sprite: t.taker_sprite,
      taker_mon: t.taker_mon,
    });
    return { id: t.id, give_mon: t.give_mon, owner_name: t.owner_name };
  },

  trade_close(params, user) {
    if (!user) return { error: 'not_signed_in' };
    const t = db.trades.find(x => x.id === params?.tid && x.owner === user.id);
    if (t) {
      t.status = 'closed';
      persistDb();
    }
    return { ok: true };
  },

  trade_given(params) {
    const uids = Array.isArray(params?.uids) ? params.uids : [];
    const out = {};
    for (const u of uids) out[u] = 0;
    return out;
  },

  // === Black Market ===
  mkt_list(params, user) {
    const now = Date.now();
    const regs = new Set(params?.regs || []);
    const ids = Array.isArray(params?.ids) && params.ids.length ? new Set(params.ids) : null;
    let rows = db.market.filter(m =>
      m.status === 'open' &&
      m.seller !== user?.id &&
      Date.parse(m.expires_at) > now &&
      (!regs.size || regs.has(m.reg)) &&
      (!ids || ids.has(m.mon_id)) &&
      (!params?.shy || m.shiny)
    );
    const sort = params?.sort || 'new';
    if (sort === 'cheap') rows.sort((a, b) => a.price - b.price || Date.parse(b.created_at) - Date.parse(a.created_at));
    else if (sort === 'dear') rows.sort((a, b) => b.price - a.price || Date.parse(b.created_at) - Date.parse(a.created_at));
    else rows.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
    const frm = +params?.frm || 0;
    const lim = +params?.lim || 120;
    return rows.slice(frm, frm + lim);
  },

  mkt_recent(params) {
    const ids = new Set(params?.ids || []);
    return db.market.filter(m => m.status === 'sold' && (!ids.size || ids.has(m.mon_id))).slice(-30);
  },

  mkt_create(params, user) {
    if (!user) return { error: 'not_signed_in' };
    const mon = params?.mon;
    if (!mon) return { error: 'invalid_mon' };
    const now = Date.now();
    const row = {
      id: crypto.randomUUID(),
      seller: user.id,
      seller_name: params?.name || user.name,
      seller_sprite: params?.sprite || 'red',
      mon,
      mon_id: mon.id,
      shiny: !!mon.shiny,
      level: mon.level || 5,
      reg: params?.region || 'kanto',
      price: Math.max(1000, Math.round(+params?.price || 1000)),
      status: 'open',
      buyer: null,
      buyer_name: null,
      created_at: new Date(now).toISOString(),
      expires_at: new Date(now + 3 * 86400_000).toISOString(),
    };
    db.market.push(row);
    persistDb();
    return row;
  },

  mkt_buy(params, user) {
    if (!user) return { error: 'not_signed_in' };
    const m = db.market.find(x => x.id === params?.mid);
    if (!m || m.status !== 'open' || Date.parse(m.expires_at) <= Date.now()) return { error: 'gone' };
    if (m.seller === user.id) return { error: 'self' };
    m.status = 'sold';
    m.buyer = user.id;
    m.buyer_name = params?.name || user.name;
    persistDb();
    return { id: m.id, mon: m.mon, price: m.price };
  },

  mkt_close(params, user) {
    if (!user) return { error: 'not_signed_in' };
    const m = db.market.find(x => x.id === params?.mid && x.seller === user.id);
    if (m) {
      m.status = 'closed';
      persistDb();
    }
    return { ok: true };
  },

  // === Raids, Legend Zones & Battle Tower ===
  raid_today(params, user) {
    const today = dateKeyParis();
    const regs = Array.isArray(params?.regs) && params.regs.length ? params.regs : ['kanto', 'johto', 'hoenn', 'sinnoh', 'unova', 'kalos'];
    const days = {};
    for (const r of regs) days[r] = today;
    const rerollKey = `${user?.id || 'anon'}:${today}`;
    const rerolled = db.raids.rerolls[rerollKey] || null;
    const draw = rerolled || regs[fnv1a(`${user?.id || ''}|${today}`) % regs.length];
    return {
      today,
      from: '2026-01-01',
      days,
      draw,
      drawFrom: '2026-01-01',
      rerolled: rerolled ? today : null,
      drawN: regs.length,
    };
  },

  raid_reroll(_params, user) {
    if (!user) return { error: 'not_signed_in' };
    const today = dateKeyParis();
    const key = `${user.id}:${today}`;
    if (db.raids.rerolls[key]) {
      return { error: 'used', draw: db.raids.rerolls[key], rerolled: today };
    }
    const regs = ['kanto', 'johto', 'hoenn', 'sinnoh', 'unova', 'kalos'];
    const prev = regs[fnv1a(`${user.id}|${today}`) % regs.length];
    const others = regs.filter(r => r !== prev);
    const next = others[Math.floor(Math.random() * others.length)];
    db.raids.rerolls[key] = next;
    persistDb();
    return { draw: next, rerolled: today };
  },

  raid_submit_many(params, user) {
    if (!user) return { ok: false };
    const card = buildTrainerCard(user.id);
    const entries = Array.isArray(params?.entries) ? params.entries : [];
    for (const e of entries) {
      if (!e?.reg || !e?.boss) continue;
      const idx = db.raids.scores.findIndex(s => s.uid === user.id && s.reg === e.reg && s.boss === e.boss);
      const row = {
        uid: user.id,
        reg: e.reg,
        boss: e.boss,
        ms: +e.ms || 0,
        team: e.team || [],
        name: card.name,
        tag: card.tag,
        sprite: card.sprite,
        frame: card.frame,
        at: Date.now(),
      };
      if (idx >= 0) {
        if (row.ms < db.raids.scores[idx].ms) db.raids.scores[idx] = row;
      } else {
        db.raids.scores.push(row);
      }
    }
    persistDb();
    return { ok: true, refused: [] };
  },

  raid_board(params, user) {
    const list = db.raids.scores
      .filter(s => s.reg === params?.reg && s.boss === params?.boss)
      .sort((a, b) => a.ms - b.ms);
    const top = list.slice(0, 50).map((s, idx) => ({ ...s, rank: idx + 1 }));
    const mineIdx = user ? list.findIndex(s => s.uid === user.id) : -1;
    const mine = mineIdx >= 0 ? { ...list[mineIdx], rank: mineIdx + 1 } : null;
    return { top, mine, total: list.length };
  },

  zone_submit_many(params, user) {
    if (!user) return { ok: false };
    const card = buildTrainerCard(user.id);
    const entries = Array.isArray(params?.entries) ? params.entries : [];
    for (const e of entries) {
      if (!e?.zone) continue;
      const idx = db.raids.zones.findIndex(z => z.uid === user.id && z.zone === e.zone);
      const row = {
        uid: user.id,
        zone: e.zone,
        mons: e.mons || [],
        name: card.name,
        tag: card.tag,
        sprite: card.sprite,
        frame: card.frame,
        at: Date.now(),
      };
      if (idx >= 0) db.raids.zones[idx] = row;
      else db.raids.zones.push(row);
    }
    persistDb();
    return { ok: true };
  },

  zone_board(params, user) {
    const rows = db.raids.zones.filter(z => z.zone === params?.zone);
    const pop = new Map();
    for (const r of rows) {
      for (const m of r.mons || []) {
        const id = typeof m === 'object' ? m.id : m;
        if (id) pop.set(id, (pop.get(id) || 0) + 1);
      }
    }
    const popular = [...pop.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12)
      .map(([id, n]) => ({ id, n }));
    const mine = user ? rows.find(r => r.uid === user.id) || null : null;
    return { teams: rows.slice(0, 30), popular, total: rows.length, all: rows.length, mine };
  },

  tower_submit(params, user) {
    if (!user) return { ok: false };
    const e = params?.entry;
    if (!e) return { ok: false, error: 'bad_entry' };
    const card = buildTrainerCard(user.id);
    const week = e.week || weekKeyParis();
    const idx = db.tower.scores.findIndex(s => s.uid === user.id && s.week === week);
    const row = {
      uid: user.id,
      week,
      floor: +e.floor || 0,
      team: e.team || [],
      name: card.name,
      tag: card.tag,
      sprite: card.sprite,
      frame: card.frame,
      at: Date.now(),
    };
    if (idx >= 0) {
      if (row.floor >= db.tower.scores[idx].floor) db.tower.scores[idx] = row;
    } else {
      db.tower.scores.push(row);
    }
    persistDb();
    return { ok: true };
  },

  tower_friends(params, user) {
    if (!user) return [];
    const week = params?.week || weekKeyParis();
    const friendIds = new Set(getFriendsList(user.id).filter(f => f.status === 'accepted').map(f => f.uid));
    friendIds.add(user.id);
    return db.tower.scores
      .filter(s => s.week === week && friendIds.has(s.uid))
      .map(s => ({ ...s, me: s.uid === user.id }))
      .sort((a, b) => b.floor - a.floor);
  },

  // === World Boss ===
  wb_state(_params, user) {
    const wb = db.worldboss;
    if (!wb.first) return { first: null, ed: null, mine: [] };
    const mine = user ? wb.attacks.filter(a => a.uid === user.id && a.n === (wb.ed?.n || 1)) : [];
    return { first: wb.first, ed: wb.ed, mine };
  },

  wb_attack(params, user) {
    if (!user) return { ok: false, error: 'not_signed_in' };
    const wb = db.worldboss;
    if (!wb.first || !wb.ed) return { ok: false, error: 'closed' };
    const dmg = Math.max(0, Math.round(+params?.dmg || 0));
    wb.ed.dealt = Math.min(wb.ed.hp, (wb.ed.dealt || 0) + dmg);
    if (wb.ed.dealt >= wb.ed.hp && !wb.ed.fallAt) {
      wb.ed.fallAt = Date.now();
    }
    wb.attacks.push({
      uid: user.id,
      n: +params?.n || wb.ed.n,
      day: +params?.day || 0,
      uids: Array.isArray(params?.uids) ? params.uids : [],
      dmg,
      at: Date.now(),
    });
    persistDb();
    return { ok: true, state: RPCS.wb_state({}, user) };
  },

  wb_launch(params, user) {
    if (!user?.isAdmin) return { ok: false, error: 'forbidden' };
    const first = Date.parse(params?.first || new Date().toISOString()) || Date.now();
    const players = Math.max(1, +params?.players || 1);
    db.worldboss = {
      first,
      ed: { n: 1, hp: players * 500_000, dealt: 0, fallAt: null, boost: [1, 1, 1] },
      attacks: [],
    };
    persistDb();
    return { ok: true, state: RPCS.wb_state({}, user) };
  },

  wb_admin(_params, user) {
    if (!user?.isAdmin) return { error: 'forbidden' };
    return { state: RPCS.wb_state({}, user), attacks: db.worldboss.attacks.length };
  },

  // === Dailies, Weeklies, Events & Server RNG ===
  candy_day() {
    const day = dateKeyParis();
    const type = CANDY_TYPES[fnv1a('candy|' + day) % CANDY_TYPES.length];
    return { day, type };
  },

  bloc_day() {
    const day = dateKeyParis();
    const rng = seededRand(fnv1a('bloc|' + day));
    const dow = new Date(day + 'T12:00:00Z').getUTCDay();
    const boss = BLOC_BOSSES[Math.floor(rng() * BLOC_BOSSES.length)];
    const taste = (dow === 0 || dow === 6) ? 'all' : BLOC_TASTES[Math.floor(rng() * BLOC_TASTES.length)];
    return { day, boss, taste };
  },

  mega_week() {
    const week = weekKeyParis();
    const idx = Math.round((Date.parse(week) - Date.parse('2026-12-01')) / (7 * 86400_000));
    const boss = MEGA_BOSSES[((idx % MEGA_BOSSES.length) + MEGA_BOSSES.length) % MEGA_BOSSES.length];
    return { week, boss };
  },

  fete_claim(params, user) {
    if (!user) return { error: 'not_signed_in' };
    const reg = params?.reg_ || 'kanto';
    const key = `${user.id}:${reg}`;
    if (db.events.fete[key]) {
      return { ...db.events.fete[key], again: true };
    }
    const starters = { kanto: [1, 4, 7, 25], johto: [152, 155, 158], hoenn: [252, 255, 258], sinnoh: [387, 390, 393], unova: [495, 498, 501], kalos: [650, 653, 656] };
    const pool = starters[reg] || [25];
    const id = pool[Math.floor(Math.random() * pool.length)];
    const uid = params?.uid_ || crypto.randomUUID();
    db.events.fete[key] = { id, uid };
    persistDb();
    return { id, uid, again: false };
  },

  fete15_pick(params, user) {
    if (!user) return { error: 'not_signed_in' };
    const reg = params?.reg_ || 'kanto';
    const key = `${user.id}:${reg}`;
    if (db.events.fete15[key]) return { ...db.events.fete15[key], again: true };
    const id = +params?.id_ || 25;
    const uid = params?.uid_ || crypto.randomUUID();
    db.events.fete15[key] = { id, uid };
    persistDb();
    return { id, uid, again: false };
  },

  noel_claim(params, user) {
    if (!user) return { error: 'not_signed_in' };
    const got = db.events.noel[user.id] || (db.events.noel[user.id] = {});
    const day = new Date().getDate();
    if (got[day]) return { got };
    const uid = params?.uid_ || crypto.randomUUID();
    const box = { k: 'mon', id: 225, uid }; // Delibird shiny
    got[day] = box;
    persistDb();
    return { day, box, got };
  },

  egg_open(params, user) {
    if (!user) return { wait: 'off' };
    // Server-side shiny roll (standard odds ~1/64, boosted if sp/bx set)
    const mult = (+params?.sp === 2 ? 4 : +params?.sp === 1 ? 2 : 1) * (params?.bx ? 2 : 1);
    const shiny = Math.random() < Math.min(0.25, (1 / 64) * mult);
    const g = Number.isInteger(params?.g) ? params.g : 0;
    const sig = shiny ? crypto.randomBytes(16).toString('hex') : null;
    return { s: shiny, g, ...(sig ? { sig } : {}) };
  },

  tower_egg_open(params, user) {
    if (!user) return { wait: 'off' };
    const ids = Array.isArray(params?.ids) && params.ids.length ? params.ids : [25];
    const id = ids[Math.floor(Math.random() * ids.length)];
    const sig = crypto.randomBytes(16).toString('hex');
    return { id, sig };
  },

  under_seed(params, user) {
    if (!user) return { wait: 'off' };
    const n = Number.isInteger(params?.n) && params.n >= 0 ? params.n : 0;
    const s = crypto.randomBytes(12).toString('hex');
    return { n, s };
  },

  // === Gifts ===
  gift_claim(params, user) {
    if (!user) return { error: 'not_signed_in' };
    const g = db.gifts.find(x => x.id === params?.gid);
    if (!g) return { error: 'not_found' };
    g.claimed ||= {};
    g.claimed[user.id] = new Date().toISOString();
    persistDb();
    return { ok: true, id: g.id };
  },

  // === Admin RPCs ===
  admin_snapshot(_params, user) {
    if (!user?.isAdmin) return { error: 'forbidden' };
    return {
      players: Object.keys(db.users).length,
      online: communityStats().online,
      trades: db.trades.filter(t => ['open', 'any'].includes(t.status)).length,
      market: db.market.filter(m => m.status === 'open').length,
      gifts: db.gifts.length,
    };
  },

  admin_find(params, user) {
    if (!user?.isAdmin) return [];
    const q = String(params?.q || '').toLowerCase().trim();
    return Object.values(db.users)
      .map(u => buildTrainerCard(u.id))
      .filter(c => !q || c.name.toLowerCase().includes(q) || `${c.name}#${c.tag}`.toLowerCase().includes(q) || c.uid.includes(q));
  },

  admin_stats(_params, user) {
    if (!user?.isAdmin) return { error: 'forbidden' };
    return { users: Object.keys(db.users).length, saves: listAllSaves().length, ...communityStats() };
  },

  admin_economy(_params, user) {
    if (!user?.isAdmin) return { error: 'forbidden' };
    const saves = listAllSaves();
    const totalMoney = saves.reduce((sum, s) => sum + (+s.data?.money || 0), 0);
    return { totalMoney, saves: saves.length, marketOpen: db.market.filter(m => m.status === 'open').length };
  },

  admin_server(_params, user) {
    if (!user?.isAdmin) return { error: 'forbidden' };
    return { uptime: process.uptime(), memory: process.memoryUsage().rss, mode: 'local' };
  },

  admin_progress(_params, user) {
    if (!user?.isAdmin) return { error: 'forbidden' };
    return listAllSaves().map(s => ({
      uid: s.user_id,
      name: s.name,
      badges: s.data?.adv?.badges?.length || 0,
      dex: Object.keys(s.data?.dex || {}).length,
    }));
  },

  admin_player(params, user) {
    if (!user?.isAdmin) return null;
    const sv = getSave(params?.uid);
    const u = db.users[params?.uid];
    if (!u) return null;
    return {
      ...buildTrainerCard(u.id),
      email: u.email,
      ban: u.ban,
      hold: u.hold,
      backups: (sv?.backups || []).map(b => ({ id: b.id, at: b.at })),
      save: sv?.data || null,
    };
  },

  admin_gift(params, user) {
    if (!user?.isAdmin) return { error: 'forbidden' };
    const days = Math.max(1, +params?.days || 7);
    const now = Date.now();
    const gift = {
      id: crypto.randomUUID(),
      uid: params?.uid || null,
      kind: params?.kind || 'item',
      payload: params?.payload || {},
      message: params?.message || '',
      created_at: new Date(now).toISOString(),
      expires_at: new Date(now + days * 86400_000).toISOString(),
      claimed: {},
    };
    db.gifts.push(gift);
    persistDb();
    return { ok: true, id: gift.id };
  },

  admin_gift_cancel(params, user) {
    if (!user?.isAdmin) return { error: 'forbidden' };
    db.gifts = db.gifts.filter(g => g.id !== params?.gid);
    persistDb();
    return { ok: true };
  },

  admin_mod(params, user) {
    if (!user?.isAdmin) return { error: 'forbidden' };
    const u = db.users[params?.uid];
    if (u) { u.isAdmin = !u.isAdmin; persistDb(); }
    return { ok: !!u };
  },

  admin_rename(params, user) {
    if (!user?.isAdmin) return { error: 'forbidden' };
    return { ok: true };
  },

  admin_ban(params, user) {
    if (!user?.isAdmin) return { error: 'forbidden' };
    const u = db.users[params?.uid];
    if (!u) return { error: 'not_found' };
    const days = +params?.days || 0;
    u.ban = {
      reason: params?.reason || 'Banned',
      until: days > 0 ? new Date(Date.now() + days * 86400_000).toISOString() : null,
    };
    persistDb();
    return { ok: true };
  },

  admin_unban(params, user) {
    if (!user?.isAdmin) return { error: 'forbidden' };
    const u = db.users[params?.uid];
    if (u) { u.ban = null; persistDb(); }
    return { ok: true };
  },

  admin_reset(params, user) {
    if (!user?.isAdmin) return { error: 'forbidden' };
    const sv = getSave(params?.uid);
    if (sv) {
      putSave(params.uid, { wipedAt: Date.now(), wipeId: crypto.randomUUID(), wipedBy: 'admin' });
    }
    return { ok: true };
  },

  admin_restore(params, user) {
    if (!user?.isAdmin) return { error: 'forbidden' };
    const sv = getSave(params?.uid);
    const bk = sv?.backups?.find(b => b.id === params?.bid);
    if (!bk) return { error: 'not_found' };
    putSave(params.uid, { ...bk.data, wipedBy: 'restore' });
    return { ok: true };
  },

  admin_take() { return { ok: true }; },
  admin_take_mons() { return { ok: true }; },
  admin_clock() { return {}; },
  admin_verify(params, user) {
    if (!user?.isAdmin) return { error: 'forbidden' };
    const u = db.users[params?.uid];
    if (u) { u.verified = !u.verified; persistDb(); }
    return { ok: !!u };
  },
  admin_hold(params, user) {
    if (!user?.isAdmin) return { error: 'forbidden' };
    const u = db.users[params?.uid];
    if (u) { u.hold = u.hold ? null : { ref: crypto.randomUUID(), hidden: false }; persistDb(); }
    return { ok: !!u };
  },
  ...createCoopRpcs(),
  ...createGeneLabRpcs(),

  rocket_quota_status(params, user) {
    if (!user) return { error: 'auth_required' };
    db.quota ||= {};
    const q = db.quota[user.id] || { seq: 0, tutorialDone: false, lastSubmitAt: 0, lastRegularSubmitAt: 0, totalBatches: 0, carryPts: 0, violations: 0, lastK: 0 };
    const now = Date.now();
    const tutorialDone = !!(q.tutorialDone || Number(q.seq || 0) >= 1);
    const cap = tutorialDone ? QUOTA_CAP : TUTORIAL_QUOTA_CAP;
    const cooldownUntil = (tutorialDone && q.lastRegularSubmitAt) ? (q.lastRegularSubmitAt + SUBMIT_COOLDOWN_MS) : 0;
    const retryAfterMs = Math.max(0, cooldownUntil - now);
    return { ok: true, cap, tutorialDone, cooldownMs: SUBMIT_COOLDOWN_MS, cooldownUntil, retryAfterMs, ...q };
  },

  rocket_quota_submit(params, user, req) {
    if (!user) return { error: 'auth_required', msg: '必须登录后才可前往火箭队总部提交捕获配额并补领精灵球！' };
    db.quota ||= {};
    db.cheatLogs ||= [];
    const now = Date.now();
    const prevSave = getSave(user.id);
    const quotaState = db.quota[user.id] || { seq: 0, tutorialDone: false, lastSubmitAt: 0, lastRegularSubmitAt: 0, totalBatches: 0, carryPts: 0, violations: 0, lastK: 0 };
    const isTutorial = !quotaState.tutorialDone && Number(quotaState.seq || 0) === 0;

    // Only allow localhost dev time bypass when explicitly requested from loopback
    const host = String(req?.headers?.host || '');
    const isLoopback = /^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(host);
    const devBypassTime = !!(isLoopback && params?.dev_bypass_time === true);

    // Minimum submission cooldown gate applies to regular 999-ball batches (NOT the 99-ball recruit trial)
    const cooldownUntil = (!isTutorial && quotaState.lastRegularSubmitAt) ? (quotaState.lastRegularSubmitAt + SUBMIT_COOLDOWN_MS) : 0;
    const retryAfterMs = Math.max(0, cooldownUntil - now);
    if (!devBypassTime && retryAfterMs > 0) {
      const sec = Math.ceil(retryAfterMs / 1000);
      const hr = Math.floor(sec / 3600);
      const min = Math.floor((sec % 3600) / 60);
      const rem = sec % 60;
      const waitTxt = hr > 0 ? `${hr} 小时 ${min} 分` : min > 0 ? `${min} 分 ${rem} 秒` : `${sec} 秒`;
      return {
        ok: false,
        cooldown: true,
        retryAfterMs,
        cooldownUntil,
        cooldownMs: SUBMIT_COOLDOWN_MS,
        msg: `总部核验冷却中，请 ${waitTxt} 后再提交（每 4 小时限提交 1 次）。`,
      };
    }

    const audit = auditSaveAndQuota(params?.save, params?.batch, {
      userId: user.id,
      prevSave,
      db,
      quotaState,
      now,
      devBypassTime,
    });

    if (!audit.ok) {
      quotaState.violations = (quotaState.violations || 0) + 1;
      quotaState.lastK = audit.kValue;
      db.quota[user.id] = quotaState;
      db.cheatLogs.unshift({
        uid: user.id,
        name: user.name || user.username,
        at: new Date(now).toISOString(),
        reasons: audit.reasons,
        kValue: audit.kValue,
        pValue: audit.pValue,
        warnings: audit.warnings.slice(0, 8),
      });
      if (db.cheatLogs.length > 200) db.cheatLogs.length = 200;
      persistDb(true);
      console.warn(`[anti-cheat] QUOTA REJECTED uid=${user.id} K=${audit.kValue} reasons=${audit.reasons.join(';')}`);
      return {
        ok: false,
        cheat: true,
        reasons: audit.reasons,
        kValue: audit.kValue,
        pValue: audit.pValue,
        violations: quotaState.violations,
        rollbackSave: prevSave?.data || null,
      };
    }

    // Passed all anti-cheat & K-value checks!
    const nextSeq = audit.expectedSeq;
    const HONOR_COIN_STEP = 500; // Keep 500 pts = 1 Honor Coin (normal=1pt, shiny=10pts, legend=0pts)
    let rewardTokens = 1;
    let carryPts = quotaState.carryPts || 0;
    let nextCooldownUntil = 0;

    if (isTutorial) {
      // Recruit 99-ball trial graduated: award +1 promotion coin, upgrade to 999 balls, NO 4h lockout yet!
      rewardTokens = 1;
      carryPts = 0;
      nextCooldownUntil = 0;
    } else {
      const nonLegend = Math.max(0, QUOTA_CAP - audit.legend);
      const pts = nonLegend + audit.shiny * 9;
      const totalPts = (quotaState.carryPts || 0) + pts;
      rewardTokens = Math.max(1, Math.floor(totalPts / HONOR_COIN_STEP));
      carryPts = totalPts % HONOR_COIN_STEP;
      nextCooldownUntil = now + SUBMIT_COOLDOWN_MS;
    }

    const saveData = audit.data;
    saveData.items = (saveData.items && typeof saveData.items === 'object') ? saveData.items : {};
    saveData.items['rocket-token'] = (Math.max(0, Math.floor(Number(saveData.items['rocket-token']) || 0))) + rewardTokens;
    saveData.rocketQuota = {
      balls: QUOTA_CAP,
      cap: QUOTA_CAP,
      seq: nextSeq,
      tutorialDone: true,
      hqUnlocked: true,
      storyShown: true,
      carryPts,
      cooldownUntil: nextCooldownUntil,
      batch: { count: 0, shiny: 0, legend: 0, dup: 0, startedAt: now, lastAt: now },
    };
    // Mark approved for putSave's sanitizeSaveData refill guard
    saveData.__srvQuotaApproved = true;

    quotaState.seq = nextSeq;
    quotaState.tutorialDone = true;
    quotaState.lastSubmitAt = now;
    if (!isTutorial) quotaState.lastRegularSubmitAt = now;
    quotaState.totalBatches = (quotaState.totalBatches || 0) + 1;
    quotaState.carryPts = carryPts;
    quotaState.lastK = audit.kValue;
    db.quota[user.id] = quotaState;

    const rec = putSave(user.id, saveData, new Date(now).toISOString());
    if (rec?.data && '__srvQuotaApproved' in rec.data) delete rec.data.__srvQuotaApproved;
    persistDb(true);

    return {
      ok: true,
      isTutorial,
      tutorialDone: true,
      seq: nextSeq,
      balls: QUOTA_CAP,
      cap: QUOTA_CAP,
      rewardTokens,
      carryPts,
      totalTokens: rec.data.items['rocket-token'],
      kValue: audit.kValue,
      pValue: audit.pValue,
      totalBatches: quotaState.totalBatches,
      cooldownMs: SUBMIT_COOLDOWN_MS,
      cooldownUntil: nextCooldownUntil,
      updated_at: rec.updated_at,
    };
  },
};

// ---------- PostgREST Table Helpers ----------
function matchFilter(val, expr) {
  const dot = expr.indexOf('.');
  if (dot < 0) return true;
  const op = expr.slice(0, dot);
  const raw = expr.slice(dot + 1);
  if (op === 'eq') return String(val) === raw || (raw === 'true' && val === true) || (raw === 'false' && val === false);
  if (op === 'neq') return String(val) !== raw;
  if (op === 'gt') {
    const a = Date.parse(val), b = Date.parse(raw);
    if (!Number.isNaN(a) && !Number.isNaN(b)) return a > b;
    return Number(val) > Number(raw);
  }
  if (op === 'gte') return Number(val) >= Number(raw);
  if (op === 'lt') return Number(val) < Number(raw);
  if (op === 'in') {
    const inner = raw.replace(/^\(/, '').replace(/\)$/, '');
    const set = new Set(inner.split(',').map(s => s.replace(/^"|"$/g, '')));
    return set.has(String(val));
  }
  return true;
}

function applyPostgrestQuery(rows, urlObj, req) {
  let out = rows.slice();
  for (const [k, v] of urlObj.searchParams.entries()) {
    if (k === 'select' || k === 'order' || k === 'limit' || k === 'offset' || k === 'on_conflict') continue;
    out = out.filter(r => matchFilter(r?.[k], v));
  }
  const order = urlObj.searchParams.get('order');
  if (order) {
    const parts = order.split(',').map(p => {
      const [col, dir] = p.split('.');
      return { col, desc: dir === 'desc' };
    });
    out.sort((a, b) => {
      for (const { col, desc } of parts) {
        const va = a?.[col], vb = b?.[col];
        if (va === vb) continue;
        const cmp = va > vb ? 1 : -1;
        return desc ? -cmp : cmp;
      }
      return 0;
    });
  }
  const range = req.headers.range;
  if (range) {
    const m = String(range).match(/^(\d+)-(\d+)$/);
    if (m) out = out.slice(+m[1], +m[2] + 1);
  }
  return out;
}

function sendPostgrestRows(req, res, rows) {
  const accept = String(req.headers.accept || '');
  if (accept.includes('application/vnd.pgrst.object+json')) {
    if (!rows.length) {
      // maybeSingle expects 200 null or 406; supabase-js maybeSingle treats 406 PGRST116 as null
      return errRes(res, 406, 'JSON object requested, multiple (or no) rows returned', 'PGRST116');
    }
    return jsonRes(res, 200, rows[0]);
  }
  return jsonRes(res, 200, rows);
}

const AUTH_REQUIRED_RPCS = new Set([
  'cloud_load', 'cloud_sync', 'cloud_sync_p', 'save_push', 'save_put',
  'rocket_quota_submit', 'rocket_quota_status',
]);

export async function handleRest(req, res, urlObj, readBody) {
  const pathname = urlObj.pathname;
  const user = getUserFromRequest(req);

  // RPC: POST /rest/v1/rpc/:fn
  if (pathname.startsWith('/rest/v1/rpc/')) {
    const fn = pathname.slice('/rest/v1/rpc/'.length);
    const handler = RPCS[fn];
    if (!handler) {
      console.warn('[rpc] Unknown RPC:', fn);
      return errRes(res, 404, `Could not find the function public.${fn}`, 'PGRST202');
    }
    if (AUTH_REQUIRED_RPCS.has(fn) && !user) {
      return errRes(res, 401, 'JWT expired or invalid', 'PGRST301');
    }
    const params = req.method === 'POST' ? await readBody() : Object.fromEntries(urlObj.searchParams.entries());
    try {
      const result = await handler(params || {}, user, req);
      return jsonRes(res, 200, result);
    } catch (e) {
      console.error(`[rpc] Error in ${fn}:`, e);
      return errRes(res, 500, e.message || 'Internal error');
    }
  }

  // Table: /rest/v1/saves (strict authentication + owner-only isolation + server-authoritative timestamp!)
  if (pathname === '/rest/v1/saves') {
    if (!user) {
      return errRes(res, 401, 'Authentication required', '42501');
    }
    if (req.method === 'GET') {
      const source = user.isAdmin
        ? listAllSaves()
        : [getSave(user.id)].filter(Boolean);
      const rows = source.map(s => ({
        user_id: s.user_id,
        data: s.data,
        updated_at: s.updated_at,
        name: s.name,
        tag: s.tag,
      }));
      return sendPostgrestRows(req, res, applyPostgrestQuery(rows, urlObj, req));
    }
    if (req.method === 'POST' || req.method === 'PATCH') {
      const rawBody = await readBody();
      const body = Array.isArray(rawBody) ? (rawBody[0] || {}) : (rawBody || {});
      const reqUid = body?.user_id || urlObj.searchParams.get('user_id')?.replace(/^eq\./, '') || null;
      if (reqUid && reqUid !== user.id && !user.isAdmin) {
        return errRes(res, 403, 'Forbidden: cannot modify another user save', '42501');
      }
      const targetUid = (user.isAdmin && reqUid) ? reqUid : user.id;
      const existing = getSave(targetUid);
      const eqUpdated = urlObj.searchParams.get('updated_at')?.replace(/^eq\./, '');
      if (req.method === 'PATCH' && eqUpdated && existing && !sameTimestamp(existing.updated_at, eqUpdated)) {
        return jsonRes(res, 200, []);
      }
      // Always generate authoritative server timestamp (never trust client body.updated_at)
      const rec = putSave(targetUid, body?.data ?? existing?.data ?? {}, new Date().toISOString());
      return sendPostgrestRows(req, res, [{
        user_id: rec.user_id,
        updated_at: rec.updated_at,
        name: rec.name,
        tag: rec.tag,
      }]);
    }
  }

  // Table: /rest/v1/trades
  if (pathname === '/rest/v1/trades') {
    if (req.method === 'GET') {
      return sendPostgrestRows(req, res, applyPostgrestQuery(db.trades, urlObj, req));
    }
  }

  // Table: /rest/v1/market
  if (pathname === '/rest/v1/market') {
    if (req.method === 'GET') {
      return sendPostgrestRows(req, res, applyPostgrestQuery(db.market, urlObj, req));
    }
  }

  return false;
}
