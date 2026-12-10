import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

const STAT_KEYS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
const IV_MAX = 31;
const EV_STAT_MAX = 63;
const EV_TOTAL_MAX = 127;
const MAX_LEVEL = 100;
const MAX_MONEY = 99_999_999;
const MAX_MONS = 2500;
const MAX_LEASE_DURATION_MS = 72 * 3600_000 + 5 * 60_000; // 72h + 5m grace

const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const HIGH_VALUE_ITEM_PREFIXES = ['gene-', 'held-', 'mega-', 'shard-'];
const HIGH_VALUE_ITEM_KEYS = new Set([
  'rocket-token', 'coop-pass', 'master-ball', 'ability-capsule', 'ability-patch',
  'hp-up', 'protein', 'iron', 'calcium', 'zinc', 'carbos', 'ev-reset-berry',
]);

// Load authoritative 721 + Mega/Forms canonical ability map once at startup
function loadCanonAbilityMap() {
  try {
    const file = path.join(ROOT_DIR, 'bundle', 'abilities-data.js');
    const src = fs.readFileSync(file, 'utf8');
    const sandbox = {};
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;
    vm.runInNewContext(src, sandbox, { timeout: 1000 });
    return sandbox.ABILITIES_DATA?.SPECIES_MAP || {};
  } catch (err) {
    console.warn('[save-guard] Failed to load abilities-data.js:', err.message);
    return {};
  }
}

// Build authoritative evolution root map (speciesId -> family root id) once at startup
function loadFamilyRootMap() {
  const prevo = new Map();
  try {
    const appPath = path.join(ROOT_DIR, 'bundle', 'app.5d38d857f1.js');
    const src = fs.readFileSync(appPath, 'utf8');
    const reEv = /[,{](\d+):\[\{to:(\d+),/g;
    let m;
    while ((m = reEv.exec(src)) !== null) {
      const from = +m[1], to = +m[2];
      if (from > 0 && from < 10000 && to > 0 && to < 10000 && !prevo.has(to)) {
        prevo.set(to, from);
      }
    }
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
  } catch (err) {
    console.warn('[save-guard] Failed to load family root map:', err.message);
  }
  return function rootOf(speciesId) {
    let id = Math.floor(Number(speciesId) || 0);
    // Normalize Mega/Form synthetic IDs (e.g. 70061 -> 6)
    if (id > 70000 && id < 80000) id = Math.floor((id - 70000) / 10);
    let cur = id, guard = 0;
    while (prevo.has(cur) && guard++ < 8) cur = prevo.get(cur);
    return cur;
  };
}

export const CANON_SPECIES_ABILITIES = loadCanonAbilityMap();
export const familyRootOf = loadFamilyRootMap();

function stripDangerousKeys(obj, depth = 0) {
  if (!obj || typeof obj !== 'object' || depth > 12) return obj;
  if (Array.isArray(obj)) {
    for (let i = 0; i < obj.length; i++) stripDangerousKeys(obj[i], depth + 1);
    return obj;
  }
  for (const k of Object.keys(obj)) {
    if (DANGEROUS_KEYS.has(k)) {
      delete obj[k];
      continue;
    }
    if (obj[k] && typeof obj[k] === 'object') {
      stripDangerousKeys(obj[k], depth + 1);
    }
  }
  return obj;
}

function clampInt(val, min, max) {
  const n = Number(val);
  if (!Number.isFinite(n)) return min;
  const i = Math.floor(n);
  return i < min ? min : (i > max ? max : i);
}

function isHighValueItem(key) {
  if (HIGH_VALUE_ITEM_KEYS.has(key)) return true;
  return HIGH_VALUE_ITEM_PREFIXES.some(p => key.startsWith(p));
}

function legalAbilitiesFor(speciesId) {
  const direct = CANON_SPECIES_ABILITIES[String(speciesId)];
  if (Array.isArray(direct)) return direct.filter(Boolean);
  let base = Math.floor(Number(speciesId) || 0);
  if (base > 70000 && base < 80000) base = Math.floor((base - 70000) / 10);
  const fb = CANON_SPECIES_ABILITIES[String(base)];
  return Array.isArray(fb) ? fb.filter(Boolean) : null;
}

/**
 * Level-1 Server-Side Save Validator & Anti-Tamper Sanitizer.
 * Runs automatically inside putSave() for every cloud write path.
 */
export function sanitizeSaveData(rawData, { userId, prevSave = null, db = null } = {}) {
  const warnings = [];
  if (!rawData || typeof rawData !== 'object' || Array.isArray(rawData)) {
    return { data: {}, warnings: ['non_object_save_reset'] };
  }

  // Deep clone safely via JSON roundtrip + strip prototype-pollution keys
  let data;
  try {
    data = JSON.parse(JSON.stringify(rawData));
  } catch {
    return { data: {}, warnings: ['unserializable_save_reset'] };
  }
  stripDangerousKeys(data);

  // 1. Money bounds
  if (data.money !== undefined) {
    const clean = clampInt(data.money, 0, MAX_MONEY);
    if (clean !== data.money) {
      warnings.push(`money_clamped:${data.money}->${clean}`);
      data.money = clean;
    }
  }

  // 2. Inventory items bounds & cleanup
  if (data.items && typeof data.items === 'object' && !Array.isArray(data.items)) {
    const cleanItems = {};
    for (const [k, v] of Object.entries(data.items)) {
      if (DANGEROUS_KEYS.has(k) || typeof k !== 'string' || k.length > 64) continue;
      const cap = isHighValueItem(k) ? 9999 : 99999;
      const n = clampInt(v, 0, cap);
      if (n !== v && Number(v) !== 0) {
        warnings.push(`item_clamped:${k}:${v}->${n}`);
      }
      if (n > 0) cleanItems[k] = n;
    }
    data.items = cleanItems;
  } else if (data.items !== undefined) {
    data.items = {};
    warnings.push('items_invalid_reset');
  }

  // 3. Team array length cap (max 6)
  if (Array.isArray(data.team) && data.team.length > 6) {
    warnings.push(`team_truncated:${data.team.length}->6`);
    data.team = data.team.slice(0, 6);
  }

  // 4. Pokémon roster integrity: Level, Rank, EV (63/127), Authoritative IV Blueprint, Canon Ability, Lease Expiry
  const prevMonsByUid = new Map();
  if (Array.isArray(prevSave?.data?.mons)) {
    for (const pm of prevSave.data.mons) {
      if (pm?.uid) prevMonsByUid.set(pm.uid, pm);
    }
  }
  const serverFamilies = db?.geneLab?.families || {};
  const now = Date.now();

  if (Array.isArray(data.mons)) {
    if (data.mons.length > MAX_MONS) {
      warnings.push(`mons_truncated:${data.mons.length}->${MAX_MONS}`);
      data.mons = data.mons.slice(0, MAX_MONS);
    }
    for (const m of data.mons) {
      if (!m || typeof m !== 'object') continue;

      // Level [1..100]
      if (m.level !== undefined) {
        const lv = clampInt(m.level, 1, MAX_LEVEL);
        if (lv !== m.level) {
          warnings.push(`mon_level_clamped:${m.uid || m.id}:${m.level}->${lv}`);
          m.level = lv;
        }
      }

      // XP >= 0
      if (m.xp !== undefined) {
        const xp = clampInt(m.xp, 0, 100_000_000);
        if (xp !== m.xp) m.xp = xp;
      }

      // Underground rank bonus is permanently removed (rank must be 0)
      if (m.rank && m.rank !== 0) {
        warnings.push(`mon_rank_cleared:${m.uid || m.id}:${m.rank}->0`);
        m.rank = 0;
      }

      // EV strict bounds: each stat [0..63] AND total <= 127
      if (m.ev && typeof m.ev === 'object') {
        let total = 0;
        let evChanged = false;
        const cleanEv = {};
        for (const sk of STAT_KEYS) {
          const orig = m.ev[sk];
          let v = clampInt(orig || 0, 0, EV_STAT_MAX);
          if (total + v > EV_TOTAL_MAX) v = Math.max(0, EV_TOTAL_MAX - total);
          if (v !== (Number(orig) || 0)) evChanged = true;
          cleanEv[sk] = v;
          total += v;
        }
        if (evChanged) {
          warnings.push(`mon_ev_clamped:${m.uid || m.id}`);
          m.ev = cleanEv;
        }
      }

      // IV authoritative cap against server-wide Gene Lab family blueprint!
      if (m.iv && typeof m.iv === 'object') {
        const fid = familyRootOf(m.id);
        const bp = serverFamilies[fid] || serverFamilies[String(fid)] || null;
        let ivChanged = false;
        const cleanIv = {};
        for (const sk of STAT_KEYS) {
          const maxAllowed = bp ? clampInt(bp[sk] || 0, 0, IV_MAX) : 0;
          const orig = m.iv[sk];
          const v = clampInt(orig || 0, 0, maxAllowed);
          if (v !== (Number(orig) || 0)) ivChanged = true;
          cleanIv[sk] = v;
        }
        if (ivChanged) {
          warnings.push(`mon_iv_clamped_to_blueprint:${m.uid || m.id}:fam${fid}`);
          m.iv = cleanIv;
        }
      }

      // Canon Ability legality check (blocks forged Wonder Guard / Huge Power etc.)
      if (m.ability) {
        const legal = legalAbilitiesFor(m.id);
        if (legal && legal.length && !legal.includes(m.ability)) {
          warnings.push(`mon_ability_forged:${m.uid || m.id}:${m.ability}->${legal[0]}`);
          m.ability = legal[0];
          m.dreamAura = false;
        }
      }

      // Leased Legendary expiry tamper protection
      if (m.lease && typeof m.lease === 'object') {
        const prevMon = m.uid ? prevMonsByUid.get(m.uid) : null;
        const maxExp = prevMon?.lease?.expiresAt
          ? Math.max(prevMon.lease.expiresAt, now)
          : (now + MAX_LEASE_DURATION_MS);
        const exp = Number(m.lease.expiresAt) || 0;
        if (exp > maxExp) {
          warnings.push(`mon_lease_extended_blocked:${m.uid || m.id}`);
          m.lease.expiresAt = maxExp;
        }
      }
    }
  }

  // 5. Server-authoritative Co-op Host Clears (prevent client forging 3-Bird clears to skip into Mewtwo Co-op!)
  if (userId && db?.coop) {
    const authHostClears = db.coop.hostClears?.[userId] || {};
    if (data.raidHostClears && typeof data.raidHostClears === 'object') {
      for (const k of Object.keys(data.raidHostClears)) {
        if (data.raidHostClears[k] && !authHostClears[k]) {
          warnings.push(`forged_host_clear_stripped:${k}`);
        }
      }
    }
    data.raidHostClears = { ...authHostClears };
  }

  if (warnings.length) {
    console.warn(`[save-guard] uid=${userId || '?'} sanitized ${warnings.length} field(s):`, warnings.slice(0, 8).join(', '));
  }

  return { data, warnings };
}
