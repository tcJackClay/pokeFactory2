import fs from 'node:fs';
import path from 'node:path';
import { db, persistDb, ROOT_DIR, buildTrainerCard, getSave, mutateSaveInPlace } from './db.mjs';
import { broadcastEvent } from './ws.mjs';

export const GENE_TYPES = [
  'normal', 'fire', 'water', 'grass', 'electric', 'ice',
  'fighting', 'poison', 'ground', 'flying', 'psychic', 'bug',
  'rock', 'ghost', 'dragon', 'dark', 'steel', 'fairy',
];

export const STAT_KEYS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
export const IV_MAX = 31;
export const IV_TOTAL_MAX = IV_MAX * STAT_KEYS.length; // 186
export const BREAKTHROUGH_POINTS = 6; // +6 total IV points allocated per breakthrough

export function thresholdForLevel(level = 0) {
  return 10 + Math.min(40, Math.max(0, Math.floor(level)) * 2);
}

// ── Authoritative Family-by-Type Catalog built once from bundle ──────────
function buildFamilyCatalog() {
  const byType = Object.fromEntries(GENE_TYPES.map(t => [t, new Set()]));
  const allFamilies = new Set();
  try {
    const appPath = path.join(ROOT_DIR, 'bundle', 'app.5d38d857f1.js');
    const src = fs.readFileSync(appPath, 'utf8');

    // 1. Parse all species { id, types }
    const speciesTypes = new Map();
    const reMon = /\{"id":(\d+),"name":"[^"]+","key":"[^"]+","types":\[([^\]]+)\]/g;
    let m;
    while ((m = reMon.exec(src)) !== null) {
      const id = +m[1];
      if (!id || id > 10000) continue; // skip special/mega/unown synthetic IDs
      const types = m[2].replace(/"/g, '').split(',').map(x => x.trim()).filter(Boolean);
      if (types.length) speciesTypes.set(id, types);
    }

    // 2. Parse pre-evolution edges from EVOLUTIONS blocks
    const prevo = new Map();
    const reEv = /[,{](\d+):\[\{to:(\d+),/g;
    while ((m = reEv.exec(src)) !== null) {
      const from = +m[1], to = +m[2];
      if (from > 0 && from < 10000 && to > 0 && to < 10000 && !prevo.has(to)) {
        prevo.set(to, from);
      }
    }
    // Also pick up branch evolutions like {to:182,item:...}
    const reBranch = /[,{](\d+):\[((?:\{to:\d+,[^}]+\},?)+)\]/g;
    while ((m = reBranch.exec(src)) !== null) {
      const from = +m[1];
      if (from <= 0 || from >= 10000) continue;
      const reTo = /to:(\d+)/g;
      let tm;
      while ((tm = reTo.exec(m[2])) !== null) {
        const to = +tm[1];
        if (to > 0 && to < 10000 && !prevo.has(to)) prevo.set(to, from);
      }
    }

    const rootOf = id => {
      let cur = id, guard = 0;
      while (prevo.has(cur) && guard++ < 8) cur = prevo.get(cur);
      return cur;
    };

    for (const [id, types] of speciesTypes.entries()) {
      const root = rootOf(id);
      allFamilies.add(root);
      for (const t of types) {
        if (byType[t]) byType[t].add(root);
      }
    }
  } catch (err) {
    console.warn('[gene-lab] Failed to parse family catalog, using fallback:', err.message);
  }

  return {
    byType: Object.fromEntries(GENE_TYPES.map(t => [t, [...byType[t]].sort((a, b) => a - b)])),
    all: [...allFamilies].sort((a, b) => a - b),
  };
}

export const FAMILY_CATALOG = buildFamilyCatalog();

export function ensureGeneLabDb() {
  if (!db.geneLab || typeof db.geneLab !== 'object') {
    db.geneLab = {
      totalSubmitted: 0,
      breakthroughs: 0,
      typePools: {},
      families: {},
      contributors: {},
      log: [],
    };
  }
  const gl = db.geneLab;
  gl.totalSubmitted = Math.max(0, Math.floor(gl.totalSubmitted || 0));
  gl.breakthroughs = Math.max(0, Math.floor(gl.breakthroughs || 0));
  gl.typePools ||= {};
  for (const t of GENE_TYPES) {
    if (!gl.typePools[t]) gl.typePools[t] = { progress: 0, level: 0, total: 0 };
  }
  gl.families ||= {};
  gl.contributors ||= {};
  gl.log ||= [];
  return gl;
}

function ivSum(iv) {
  if (!iv) return 0;
  return STAT_KEYS.reduce((acc, k) => acc + (Math.min(IV_MAX, Math.max(0, Math.floor(iv[k] || 0)))), 0);
}

function allocateBreakthrough(gl, type, contributorName) {
  const typeList = FAMILY_CATALOG.byType[type] || [];
  let candidates = typeList.filter(fid => ivSum(gl.families[fid]) < IV_TOTAL_MAX);
  if (!candidates.length) {
    candidates = FAMILY_CATALOG.all.filter(fid => ivSum(gl.families[fid]) < IV_TOTAL_MAX);
  }
  if (!candidates.length) return null;

  const famId = candidates[Math.floor(Math.random() * candidates.length)];
  const fam = gl.families[famId] || (gl.families[famId] = {
    hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0, ver: 0, updatedAt: 0,
  });

  // Allocate +BREAKTHROUGH_POINTS across 1..3 unmaxed stats randomly (each stat capped at 31)
  let remaining = BREAKTHROUGH_POINTS;
  const changesMap = {};
  let safety = 0;
  while (remaining > 0 && safety++ < 30) {
    const openStats = STAT_KEYS.filter(k => (fam[k] || 0) < IV_MAX);
    if (!openStats.length) break;
    const stat = openStats[Math.floor(Math.random() * openStats.length)];
    const room = IV_MAX - (fam[stat] || 0);
    const step = Math.min(remaining, room, remaining >= 3 ? (1 + Math.floor(Math.random() * 3)) : remaining);
    const before = fam[stat] || 0;
    fam[stat] = before + step;
    if (!changesMap[stat]) changesMap[stat] = { stat, from: before, to: fam[stat], delta: step };
    else {
      changesMap[stat].to = fam[stat];
      changesMap[stat].delta += step;
    }
    remaining -= step;
  }

  const changes = Object.values(changesMap);
  if (!changes.length) return null;

  fam.ver = (fam.ver || 0) + 1;
  fam.updatedAt = Date.now();
  gl.breakthroughs += 1;

  const entry = {
    at: fam.updatedAt,
    type,
    famId,
    changes,
    totalIv: ivSum(fam),
    ver: fam.ver,
    by: contributorName || '火箭队特工',
    level: gl.typePools[type]?.level || 1,
  };
  gl.log.unshift(entry);
  if (gl.log.length > 40) gl.log.length = 40;

  try {
    broadcastEvent('gene_breakthrough', entry);
  } catch { /* ignore ws broadcast errors */ }

  return entry;
}

function publicGeneLabState(uid = null) {
  const gl = ensureGeneLabDb();
  const typePools = {};
  for (const t of GENE_TYPES) {
    const p = gl.typePools[t];
    typePools[t] = {
      progress: p.progress || 0,
      level: p.level || 0,
      total: p.total || 0,
      threshold: thresholdForLevel(p.level || 0),
    };
  }
  const topContributors = Object.entries(gl.contributors || {})
    .map(([id, c]) => ({
      uid: id,
      name: c.name || '火箭队特工',
      total: c.total || 0,
      breakthroughs: c.breakthroughs || 0,
    }))
    .sort((a, b) => b.total - a.total)
    .slice(0, 15);

  const me = uid && gl.contributors?.[uid]
    ? { total: gl.contributors[uid].total || 0, breakthroughs: gl.contributors[uid].breakthroughs || 0 }
    : { total: 0, breakthroughs: 0 };

  return {
    totalSubmitted: gl.totalSubmitted,
    breakthroughs: gl.breakthroughs,
    typePools,
    families: gl.families,
    topContributors,
    log: gl.log.slice(0, 25),
    myContrib: me,
  };
}

const submitRateBuckets = new Map();
const MAX_QTY_PER_SUBMIT = 100;
const MAX_SUBMITS_PER_MIN = 30;

function checkSubmitRate(uid) {
  const now = Date.now();
  const list = (submitRateBuckets.get(uid) || []).filter(ts => now - ts < 60_000);
  if (list.length >= MAX_SUBMITS_PER_MIN) {
    submitRateBuckets.set(uid, list);
    return false;
  }
  list.push(now);
  submitRateBuckets.set(uid, list);
  return true;
}

export function createGeneLabRpcs() {
  return {
    gene_lab_state(_params, user) {
      return { ok: true, state: publicGeneLabState(user?.id || null) };
    },

    gene_lab_submit(params, user) {
      if (!user?.id) {
        return { ok: false, error: 'not_signed_in', msg: '请先登录火箭队账号后再上交基因样本！' };
      }
      const type = String(params?.type || '').toLowerCase();
      const qty = Math.floor(Number(params?.qty) || 0);
      if (!GENE_TYPES.includes(type)) return { ok: false, error: 'invalid_type' };
      if (qty < 1 || qty > MAX_QTY_PER_SUBMIT) {
        return { ok: false, error: 'invalid_qty', msg: `单次上交数量须在 1~${MAX_QTY_PER_SUBMIT} 之间。` };
      }
      if (!checkSubmitRate(user.id)) {
        return { ok: false, error: 'rate_limited', msg: '上交过于频繁，请稍后再试。' };
      }

      // Server-side inventory verification & atomic deduction from user's cloud save!
      const itemKey = `gene-${type}`;
      const sv = getSave(user.id);
      const have = Math.floor(Number(sv?.data?.items?.[itemKey]) || 0);
      if (!sv?.data || have < qty) {
        return {
          ok: false,
          error: 'insufficient_samples',
          have,
          need: qty,
          msg: `云端存档中该属性基因样本不足（服务器记录：${have}，请求：${qty}），请先同步存档后再试！`,
        };
      }
      const deducted = mutateSaveInPlace(user.id, d => {
        d.items ||= {};
        const cur = Math.floor(Number(d.items[itemKey]) || 0);
        if (cur < qty) return false;
        const left = cur - qty;
        if (left > 0) d.items[itemKey] = left;
        else delete d.items[itemKey];
        return true;
      });
      if (!deducted) {
        return { ok: false, error: 'insufficient_samples', msg: '基因样本扣除失败，请重试。' };
      }

      const gl = ensureGeneLabDb();
      const uid = user.id;
      let displayName = String(params?.name || '').trim();
      if (!displayName) {
        try {
          displayName = buildTrainerCard(user.id)?.name || user.username || '火箭队特工';
        } catch {
          displayName = user.username || '火箭队特工';
        }
      }
      if (!displayName) displayName = '火箭队特工';

      const contrib = gl.contributors[uid] || (gl.contributors[uid] = {
        name: displayName, total: 0, breakthroughs: 0, honorRem: 0, byType: {},
      });
      contrib.name = displayName;
      contrib.total += qty;
      contrib.byType[type] = (contrib.byType[type] || 0) + qty;

      // Every 5 donated samples earns +1 Rocket Honor Coin (cumulative remainder preserved!)
      const totalForReward = (contrib.honorRem || 0) + qty;
      const honorReward = Math.floor(totalForReward / 5);
      contrib.honorRem = totalForReward % 5;

      const pool = gl.typePools[type];
      pool.progress = (pool.progress || 0) + qty;
      pool.total = (pool.total || 0) + qty;
      gl.totalSubmitted += qty;

      const breakthroughs = [];
      let safety = 0;
      while (pool.progress >= thresholdForLevel(pool.level) && safety++ < 50) {
        pool.progress -= thresholdForLevel(pool.level);
        pool.level += 1;
        const entry = allocateBreakthrough(gl, type, displayName);
        if (entry) {
          contrib.breakthroughs += 1;
          breakthroughs.push(entry);
        }
      }

      persistDb();
      return {
        ok: true,
        type,
        qty,
        honorReward,
        breakthroughs,
        state: publicGeneLabState(uid),
      };
    },
  };
}
