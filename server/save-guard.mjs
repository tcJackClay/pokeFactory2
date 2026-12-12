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
export const TUTORIAL_QUOTA_CAP = 99;
export const QUOTA_CAP = 999;
export const SUBMIT_COOLDOWN_MS = 4 * 3_600_000; // 4-hour minimum CD between regular 999-ball quota submissions
export const MIN_TUTORIAL_ELAPSED_MS = 20_000; // 20s physical floor for 99-ball recruit trial
export const MIN_QUOTA_ELAPSED_MS = 600_000; // 10-min hard physical floor per 999 captures with real catch rate
const EV_VITAMIN_KEYS = ['hp-up', 'protein', 'iron', 'calcium', 'zinc', 'carbos', 'ev-reset-berry'];
const SEVERE_WARNING_PREFIXES = [
  'mon_ability_forged:',
  'forged_host_clear_stripped:',
  'mon_iv_clamped_to_blueprint:',
  'mon_ev_clamped:',
  'mon_level_clamped:',
  'mon_rank_cleared:',
  'mon_lease_extended_blocked:',
  'money_clamped:',
  'quota_balls_refill_blocked:',
];

// Exact log-factorial helper for Binomial K-value & upper-tail p-value probability audit
const _logFact = [0, 0];
function logFact(n) {
  for (let i = _logFact.length; i <= n; i++) _logFact[i] = _logFact[i - 1] + Math.log(i);
  return _logFact[n] || 0;
}

/**
 * Shared statistical K-value & Binomial upper-tail probability detector
 * (aligns with original pokecatch-online `burst` shiny probability detection).
 */
export function computeBinomialK(k, n, p) {
  const trials = Math.max(0, Math.floor(Number(n) || 0));
  const hits = Math.max(0, Math.min(trials, Math.floor(Number(k) || 0)));
  if (trials <= 0 || p <= 0 || p >= 1) return { k: 0, pValue: 1, expected: 0, sigma: 0, hits, trials };
  const expected = trials * p;
  const sigma = Math.sqrt(trials * p * (1 - p));
  const z = sigma > 0 ? (hits - expected) / sigma : 0;
  // Exact upper-tail P(X >= hits)
  let pValue = 0;
  if (hits === 0) {
    pValue = 1;
  } else if (trials <= 50000) {
    const lnP = Math.log(p);
    const lnQ = Math.log(1 - p);
    const lnNFact = logFact(trials);
    const limit = Math.min(trials, hits + 250);
    for (let j = hits; j <= limit; j++) {
      const lnPmf = lnNFact - logFact(j) - logFact(trials - j) + j * lnP + (trials - j) * lnQ;
      const term = Math.exp(lnPmf);
      pValue += term;
      if (j > expected && term < 1e-15) break;
    }
    pValue = Math.min(1, Math.max(0, pValue));
  } else {
    // Normal survival approximation for huge N
    pValue = z > 0 ? Math.exp(-0.5 * z * z) / Math.max(1, z * Math.sqrt(2 * Math.PI)) : 1;
  }
  return {
    k: Number(z.toFixed(2)),
    pValue: Number(pValue.toExponential(3)),
    expected: Number(expected.toFixed(2)),
    sigma: Number(sigma.toFixed(2)),
    hits,
    trials,
  };
}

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

  // 6. Rocket Quota (99 tutorial -> 999 regular) tamper protection (cannot illegally refill balls outside server RPC!)
  const approvedRefill = data.__srvQuotaApproved === true;
  if ('__srvQuotaApproved' in data) delete data.__srvQuotaApproved;
  if (data.rocketQuota && typeof data.rocketQuota === 'object') {
    const prevQ = prevSave?.data?.rocketQuota || null;
    const srvQ = userId && db?.quota?.[userId] ? db.quota[userId] : null;
    const tutorialDone = approvedRefill
      ? !!(data.rocketQuota.tutorialDone || Number(data.rocketQuota.seq || 0) >= 1)
      : srvQ
        ? !!(srvQ.tutorialDone || Number(srvQ.seq || 0) >= 1)
        : !!(prevQ?.tutorialDone || Number(prevQ?.seq || 0) >= 1);
    const activeCap = tutorialDone ? QUOTA_CAP : TUTORIAL_QUOTA_CAP;
    const maxBalls = prevQ && Number.isFinite(Number(prevQ.balls))
      ? Math.min(activeCap, Math.max(0, Math.floor(Number(prevQ.balls))))
      : activeCap;
    const rawBalls = clampInt(data.rocketQuota.balls ?? activeCap, 0, activeCap);
    if (prevQ && !approvedRefill && rawBalls > maxBalls) {
      warnings.push(`quota_balls_refill_blocked:${rawBalls}->${maxBalls}`);
      data.rocketQuota.balls = maxBalls;
    } else {
      data.rocketQuota.balls = rawBalls;
    }
    data.rocketQuota.cap = activeCap;
    data.rocketQuota.tutorialDone = tutorialDone;
    if (srvQ && !approvedRefill) {
      data.rocketQuota.seq = Math.max(0, Number(srvQ.seq) || 0);
    }
  }

  if (warnings.length) {
    console.warn(`[save-guard] uid=${userId || '?'} sanitized ${warnings.length} field(s):`, warnings.slice(0, 8).join(', '));
  }

  return { data, warnings };
}

function optsRefillAllowed(data, srvQ) {
  // Authorized refill happens when server's quota seq already advanced past client prevSave
  if (!srvQ) return false;
  return Number(data?.rocketQuota?.seq || 0) === Number(srvQ.seq || 0) && Number(srvQ.seq || 0) > 0 && data.__srvQuotaApproved === true;
}

/**
 * Full Save + 500-Capture Quota Anti-Cheat Audit (Shared with K-value probability detection).
 */
export function auditSaveAndQuota(rawSave, batch, { userId, prevSave = null, db = null, quotaState = null, now = Date.now(), devBypassTime = false } = {}) {
  const { data, warnings } = sanitizeSaveData(rawSave, { userId, prevSave, db });
  const reasons = [];

  // 1. Severe Level-1 structural/tamper violations
  const severe = warnings.filter(w => SEVERE_WARNING_PREFIXES.some(p => w.startsWith(p)));
  if (severe.length) {
    reasons.push(`tamper_detected:${severe.slice(0, 4).join(',')}`);
  }

  // 2. Batch completeness & sequence anti-replay check (99 recruit trial -> 999 regular)
  const isTutorial = !quotaState?.tutorialDone && Number(quotaState?.seq || 0) === 0;
  const batchCap = isTutorial ? TUTORIAL_QUOTA_CAP : QUOTA_CAP;
  const minElapsedMs = isTutorial ? MIN_TUTORIAL_ELAPSED_MS : MIN_QUOTA_ELAPSED_MS;

  const b = (batch && typeof batch === 'object') ? batch : {};
  const count = Math.floor(Number(b.count) || 0);
  const shiny = Math.max(0, Math.floor(Number(b.shiny) || 0));
  const legend = Math.max(0, Math.floor(Number(b.legend) || 0));
  const dup = Math.max(0, Math.floor(Number(b.dup) || 0));
  const startedAt = Number(b.startedAt) || 0;
  const expectedSeq = (quotaState?.seq || 0) + 1;
  const submittedSeq = Math.floor(Number(b.seq ?? data?.rocketQuota?.seq ?? 0)) + (b.seq != null ? 0 : 1);

  if (count !== batchCap) {
    reasons.push(`quota_incomplete:${count}/${batchCap}`);
  }
  if (shiny > count || legend > count || dup > count) {
    reasons.push(`quota_batch_impossible:shiny=${shiny},legend=${legend},dup=${dup}`);
  }
  if (b.seq != null && Number(b.seq) !== expectedSeq) {
    reasons.push(`quota_seq_mismatch:${b.seq}!=${expectedSeq}`);
  }

  // 3. Physical wall-clock time anti-speedhack check
  if (!devBypassTime) {
    if (startedAt > now + 60_000) {
      reasons.push('rt_future_clock');
    }
    const prevSubmitAt = Number(quotaState?.lastSubmitAt || 0);
    if (prevSubmitAt > 0 && (now - prevSubmitAt) < minElapsedMs) {
      reasons.push(`rt_too_fast:${Math.floor((now - prevSubmitAt) / 1000)}s`);
    }
    if (startedAt > 0 && (now - startedAt) < minElapsedMs) {
      reasons.push(`rt_batch_too_fast:${Math.floor((now - startedAt) / 1000)}s`);
    }
  }

  // 4. Shared K-Value Statistical Probability Check (Original `burst` detector!)
  const batchK = computeBinomialK(shiny, batchCap, 1 / 128);
  if (batchK.k >= 5.0 && batchK.pValue < 1e-4) {
    reasons.push(`burst_shiny_k:K=${batchK.k},shiny=${shiny}/${batchCap}`);
  }

  // Account-wide wild shiny K-value across owned roster vs stats.caught
  const totalCaught = Math.max(0, Math.floor(Number(data?.stats?.caught) || 0));
  let accK = { k: 0, pValue: 1, hits: 0, trials: totalCaught };
  if (totalCaught >= batchCap && Array.isArray(data.mons)) {
    const wildShinies = data.mons.filter(m => m && m.shiny && !m.egg && !m.lease && !m.ot).length;
    accK = computeBinomialK(wildShinies, totalCaught, 1 / 96);
    if (accK.k >= 6.0 && accK.pValue < 1e-6) {
      reasons.push(`burst_total_shiny_k:K=${accK.k},shiny=${wildShinies}/${totalCaught}`);
    }
  }

  // 5. Delta consistency vs previous authoritative server snapshot
  if (prevSave?.data) {
    const prevCaught = Math.max(0, Math.floor(Number(prevSave.data?.stats?.caught) || 0));
    if (totalCaught < prevCaught + Math.floor(batchCap * 0.9)) {
      reasons.push(`caught_delta_mismatch:${totalCaught - prevCaught}<${batchCap}`);
    }
    const prevMoney = Math.max(0, Math.floor(Number(prevSave.data?.money) || 0));
    const curMoney = Math.max(0, Math.floor(Number(data?.money) || 0));
    if (curMoney - prevMoney > 50_000_000) {
      reasons.push(`money_delta_spike:+${curMoney - prevMoney}`);
    }
    const prevTok = Math.max(0, Math.floor(Number(prevSave.data?.items?.['rocket-token']) || 0));
    const curTok = Math.max(0, Math.floor(Number(data?.items?.['rocket-token']) || 0));
    if (curTok - prevTok > 2000) {
      reasons.push(`token_delta_spike:+${curTok - prevTok}`);
    }
    let prevVit = 0, curVit = 0;
    for (const vk of EV_VITAMIN_KEYS) {
      prevVit += Math.max(0, Math.floor(Number(prevSave.data?.items?.[vk]) || 0));
      curVit += Math.max(0, Math.floor(Number(data?.items?.[vk]) || 0));
    }
    if (curVit - prevVit > 120) {
      reasons.push(`ev_vitamin_delta_spike:+${curVit - prevVit}`);
    }
  }

  const maxK = Math.max(batchK.k, accK.k);
  const minP = Math.min(batchK.pValue, accK.pValue);
  return {
    ok: reasons.length === 0,
    cheat: reasons.length > 0,
    reasons,
    warnings,
    data,
    kValue: maxK,
    pValue: minP,
    batchK,
    accK,
    expectedSeq,
    submittedSeq,
    isTutorial,
    batchCap,
    shiny,
    legend,
    dup,
  };
}
