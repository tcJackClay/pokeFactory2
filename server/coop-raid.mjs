import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { db, persistDb, getSave, mutateSaveInPlace, buildTrainerCard, ROOT_DIR } from './db.mjs';
import { broadcastEvent } from './ws.mjs';

// Load single-source-of-truth 54-Legendary Co-op Catalog + 5+2 Rotation + Weekend Themes + Day/Night Resonance
function loadCoopCatalog() {
  const file = path.join(ROOT_DIR, 'bundle', 'coop-catalog.js');
  const src = fs.readFileSync(file, 'utf8');
  const sb = {};
  sb.window = sb;
  sb.globalThis = sb;
  vm.runInNewContext(src, sb, { timeout: 1000 });
  return sb.COOP_CATALOG;
}

export const COOP_CATALOG = loadCoopCatalog();
export const COOP_BOSSES = COOP_CATALOG.BOSSES;
export const COOP_HOST_PREREQS = COOP_CATALOG.HOST_PREREQS;
export const WEEKLY_FREE_PASSES = COOP_CATALOG.WEEKLY_FREE_PASSES || 2;

export const ARMORY_RULES = {
  A: {
    unlockShards: 15,
    rank2Shards: 20,
    rank3Shards: 30,
    baseDurationMs: 48 * 3600_000,
    rank3DurationMs: 72 * 3600_000,
    rentCoins: 20,
    rentShards: 2,
    rentCoinsDiscount: 14,
    rentShardsDiscount: 1,
    maxConcurrent: 1,
  },
  S: {
    unlockShards: 25,
    rank2Shards: 30,
    rank3Shards: 45,
    baseDurationMs: 24 * 3600_000,
    rank3DurationMs: 36 * 3600_000,
    rentCoins: 40,
    rentShards: 3,
    rentCoinsDiscount: 28,
    rentShardsDiscount: 2,
    maxConcurrent: 1,
  },
};

const NPC_ROSTER = [
  { uid: 'npc-lance', name: '火箭队干员·兰斯', sprite: 'archer', dpsRatio: 0.011 },
  { uid: 'npc-ariana', name: '火箭队干员·雅典娜', sprite: 'rocketgrunt-f', dpsRatio: 0.010 },
  { uid: 'npc-proton', name: '火箭队干员·拉姆达', sprite: 'rocketgrunt', dpsRatio: 0.009 },
];

const DAILY_HOST_CAP = 2;
const NPC_WAIT_MS = 90_000;
const MIN_HONOR_RATIO = 0.02; // 2% Boss HP minimum contribution threshold
const BLUE_CHEST_RATIO = 0.10; // 10% Boss HP guaranteed GBF Blue Chest

const COOP_HUB_TRIAL_BOSS = 150; // Must unlock & defeat Mewtwo in Solo Trial to open Co-op Raid hub

// Localhost-only dev schedule clock override (never affects room TTLs, only 5+2 schedule & resonance)
let devClockMs = null;
function scheduleNow() { return devClockMs != null ? devClockMs : Date.now(); }

function isLoopbackReq(req) {
  const ip = String(req?.socket?.remoteAddress || '');
  return ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';
}

function buildPresetClockMs({ weekday, weekendTheme, period }) {
  const hour = period === 'night' ? 22 : 12;
  if (weekendTheme != null && weekendTheme !== '') {
    const targetIdx = ((Number(weekendTheme) % 5) + 5) % 5;
    // Start from Saturday 2026-01-10 local time and step weeks until weekIndex matches targetIdx
    for (let w = 0; w < 10; w++) {
      const d = new Date(2026, 0, 10 + w * 7, hour, 0, 0, 0);
      const sched = COOP_CATALOG.getSchedule(d.getTime());
      if (sched.isWeekend && sched.weekIndex === targetIdx) return d.getTime();
    }
  }
  const targetDow = Math.max(1, Math.min(5, Number(weekday) || 1));
  // 2026-01-05 is a Monday (dow=1)
  return new Date(2026, 0, 5 + (targetDow - 1), hour, 0, 0, 0).getTime();
}

function ensureCoopDb() {
  if (!db.coop || typeof db.coop !== 'object') {
    db.coop = { rooms: {}, unlocks: {}, hostClears: {}, daily: {}, weeklyPasses: {}, history: [] };
  }
  db.coop.rooms ||= {};
  db.coop.unlocks ||= {};
  db.coop.hostClears ||= {};
  db.coop.daily ||= {};
  db.coop.weeklyPasses ||= {};
  db.coop.history ||= [];
  return db.coop;
}

function getFreePassesLeft(uid, weekKey) {
  if (!uid || !weekKey) return WEEKLY_FREE_PASSES;
  const coop = ensureCoopDb();
  const used = coop.weeklyPasses[`${uid}:${weekKey}`] || 0;
  return Math.max(0, WEEKLY_FREE_PASSES - used);
}

function getHostClears(uid) {
  if (!uid) return {};
  const coop = ensureCoopDb();
  // Strictly server-authoritative: NEVER trust client save's raidHostClears!
  return { ...(coop.hostClears[uid] || {}) };
}

function checkCoopAccess(uid, bossId) {
  if (!hasTrialUnlock(uid, COOP_HUB_TRIAL_BOSS)) {
    return {
      ok: false,
      error: 'hub_locked',
      msg: '🔒 必须先在本机单机试炼中解锁并击败超梦，才可开启「联合共斗」！',
    };
  }
  if (!hasTrialUnlock(uid, bossId)) {
    return {
      ok: false,
      error: 'trial_locked',
      msg: '🔒 必须先在本机单机试炼中击败该目标，才可参与对应联机共斗！',
    };
  }
  const reqs = COOP_HOST_PREREQS[bossId] || [];
  if (reqs.length) {
    const hc = getHostClears(uid);
    const missing = reqs.filter(id => !hc[String(id)]);
    if (missing.length) {
      const names = missing.map(id => COOP_BOSSES[id]?.name || `#${id}`).join('、');
      return {
        ok: false,
        error: 'host_prereq_locked',
        missing,
        msg: `🔒 需先主动自发开房并击败【${names}】共斗（救援参与不算），才可解锁该目标共斗！`,
      };
    }
  }
  return { ok: true };
}

function todayKey(ms = Date.now()) {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

function makeCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) out += chars[crypto.randomInt(0, chars.length)];
  return out;
}

function hasTrialUnlock(uid, bossId) {
  const coop = ensureCoopDb();
  const id = String(bossId);
  if (coop.unlocks[uid]?.[id]) return true;
  const save = getSave(uid);
  if (save?.data?.raidUnlocks?.[id]) {
    coop.unlocks[uid] ||= {};
    coop.unlocks[uid][id] = true;
    return true;
  }
  return false;
}

function cleanupRooms(now = Date.now()) {
  const coop = ensureCoopDb();
  let dirty = false;
  for (const [rid, room] of Object.entries(coop.rooms)) {
    if (!room) { delete coop.rooms[rid]; dirty = true; continue; }
    if (room.status === 'active' && now >= room.expiresAt) {
      room.status = 'failed';
      room.endedAt = now;
      room.log.unshift({ at: now, kind: 'fail', msg: '讨伐超时，目标逃脱了能量场！' });
      broadcastEvent(`raid:room:${rid}`, 'state', publicRoomView(room));
      broadcastEvent('raid:lobby', 'room_close', { id: rid, status: 'failed' });
      dirty = true;
    }
    // Prune completed/failed rooms older than 2 hours
    if (room.status !== 'active' && now - (room.endedAt || room.expiresAt || 0) > 2 * 3600_000) {
      delete coop.rooms[rid];
      dirty = true;
    }
  }
  if (dirty) persistDb();
}

function summarizeRoom(room) {
  const boss = COOP_BOSSES[room.bossId];
  const players = Object.values(room.players || {});
  return {
    id: room.id,
    code: room.code,
    bossId: room.bossId,
    tier: boss?.tier || 'A',
    bossName: boss?.name || `#${room.bossId}`,
    hostUid: room.hostUid,
    hostName: room.hostName,
    isPrivate: !!room.isPrivate,
    status: room.status,
    hp: room.hp,
    maxHp: room.maxHp,
    hpPct: Math.max(0, Math.round((room.hp / room.maxHp) * 1000) / 10),
    playerCount: players.length,
    maxPlayers: room.maxPlayers,
    npcCount: (room.npcs || []).length,
    phase: room.phase,
    shield: room.shield,
    bonusFlags: room.bonusFlags || null,
    createdAt: room.createdAt,
    expiresAt: room.expiresAt,
  };
}

function publicRoomView(room, viewerUid = null) {
  const now = Date.now();
  // Clean expired debuffs on view
  const activeDebuffs = {};
  for (const [k, d] of Object.entries(room.debuffs || {})) {
    if (d && d.until > now) activeDebuffs[k] = d;
  }
  const players = Object.values(room.players || {})
    .sort((a, b) => (b.honor || 0) - (a.honor || 0))
    .map(p => ({
      uid: p.uid,
      name: p.name,
      sprite: p.sprite,
      isHost: !!p.isHost,
      honor: Math.round(p.honor || 0),
      honorPct: Math.round(((p.honor || 0) / room.maxHp) * 1000) / 10,
      dmg: Math.round(p.dmg || 0),
      support: Math.round(p.support || 0),
      ct: p.ct || 0,
      claimed: !!p.claimed,
    }));

  const me = viewerUid ? room.players?.[viewerUid] : null;
  return {
    ...summarizeRoom(room),
    now,
    ctMax: Math.max(1, (COOP_BOSSES[room.bossId]?.ctMax || 3) - (room.phase >= 4 ? 1 : 0)),
    breakUntil: room.breakUntil > now ? room.breakUntil : 0,
    debuffs: activeDebuffs,
    players,
    npcs: (room.npcs || []).map(n => ({ uid: n.uid, name: n.name, dmg: Math.round(n.dmg || 0) })),
    log: (room.log || []).slice(0, 15),
    myChestPreview: me && room.rewards?.[viewerUid] ? room.rewards[viewerUid] : null,
    myClaimed: !!me?.claimed,
    canCallNpc: room.status === 'active'
      && viewerUid === room.hostUid
      && (room.npcs || []).length < 3
      && (now - room.createdAt >= NPC_WAIT_MS),
    npcReadyInMs: Math.max(0, NPC_WAIT_MS - (now - room.createdAt)),
  };
}

function pushLog(room, kind, msg, now = Date.now()) {
  room.log ||= [];
  room.log.unshift({ at: now, kind, msg });
  if (room.log.length > 30) room.log.length = 30;
}

// Compute GBF 4-tier chests for all real players (strictly NO mints and NO mega stones/shards!)
function computeVictoryRewards(room) {
  const boss = COOP_BOSSES[room.bossId];
  const isS = boss.tier === 'S';
  const minHonor = Math.round(room.maxHp * MIN_HONOR_RATIO);
  const blueHonor = Math.round(room.maxHp * BLUE_CHEST_RATIO);

  // Only REAL players compete for MVP / Vice-MVP Red Chests (NPCs never steal chests!)
  const ranked = Object.values(room.players || {})
    .filter(p => (p.honor || 0) >= minHonor)
    .sort((a, b) => (b.honor || 0) - (a.honor || 0));

  const mvpUid = ranked[0]?.uid || null;
  const viceUid = ranked[1]?.uid || null;
  const rewards = {};

  for (const p of Object.values(room.players || {})) {
    const qualified = (p.honor || 0) >= minHonor;
    if (!qualified) {
      rewards[p.uid] = {
        qualified: false,
        minHonor,
        honorCoins: 0,
        shardId: boss.id,
        shardName: boss.shardName,
        shardQty: 0,
        money: 0,
        items: [],
        chests: [],
      };
      continue;
    }

    const chests = [];
    let honorCoins = 0;
    let shardQty = 0;
    let money = 0;
    const itemMap = {};
    const addItem = (k, q) => {
      // Hard invariant guard: never mints, never mega stones/shards
      if (/^mint-|^mega-|mega-stone/i.test(k)) return;
      itemMap[k] = (itemMap[k] || 0) + q;
    };

    const EV_VITAMINS = ['hp-up', 'protein', 'iron', 'calcium', 'zinc', 'carbos'];
    const pickVitamin = () => EV_VITAMINS[Math.floor(Math.random() * EV_VITAMINS.length)];
    const bossGenes = (boss.geneTypes && boss.geneTypes.length === 3) ? boss.geneTypes : (boss.types || ['psychic']);
    const pickBossGene = () => `gene-${bossGenes[Math.floor(Math.random() * bossGenes.length)]}`;

    // 1. Base Participation Chest (always earned when qualified >= 2%)
    {
      const cCoins = isS ? 8 : 5;
      const cShards = Math.random() < 0.60 ? 1 : 0;
      const cMoney = isS ? 3500 : 2000;
      honorCoins += cCoins;
      shardQty += cShards;
      money += cMoney;
      addItem(isS ? 'exp-candy-m' : 'exp-candy-s', 2);
      addItem('ultra-ball', 2);
      // Guaranteed 1 sample of EACH of the Legendary's 3 affinity gene types!
      for (const gt of bossGenes) addItem(`gene-${gt}`, 1);
      chests.push({ type: 'base', label: '基础参战箱', honorCoins: cCoins, shards: cShards });
    }

    // 2. Host Red Chest (房主自发红箱) — ALSO records authoritative Host Clear (guest rescue does NOT count!)
    if (p.isHost) {
      const coop = ensureCoopDb();
      coop.hostClears[p.uid] ||= {};
      coop.hostClears[p.uid][String(room.bossId)] = true;
      const cCoins = isS ? 25 : 15;
      const cShards = 2 + (Math.random() < 0.5 ? 1 : 0); // guaranteed 2~3 shards
      const cMoney = isS ? 6000 : 4000;
      honorCoins += cCoins;
      shardQty += cShards;
      money += cMoney;
      addItem('exp-candy-xl', 1);
      addItem(pickBossGene(), isS ? 2 : 1);
      for (let i = 0; i < (isS ? 3 : 2); i++) addItem(pickVitamin(), 1);
      chests.push({ type: 'host', label: '自发红箱', honorCoins: cCoins, shards: cShards });
    }

    // 3. MVP / Vice-MVP Red Chest
    if (p.uid === mvpUid) {
      const cCoins = isS ? 18 : 12;
      const cShards = 2; // guaranteed 2 shards
      const cMoney = isS ? 5000 : 3000;
      honorCoins += cCoins;
      shardQty += cShards;
      money += cMoney;
      addItem('exp-candy-xl', 1);
      addItem('ultra-ball', 3);
      addItem(pickBossGene(), isS ? 2 : 1);
      for (let i = 0; i < (isS ? 3 : 2); i++) addItem(pickVitamin(), 1);
      chests.push({ type: 'mvp', label: 'MVP 红箱', honorCoins: cCoins, shards: cShards });
    } else if (p.uid === viceUid) {
      const cCoins = isS ? 12 : 8;
      const cShards = 1 + (Math.random() < 0.5 ? 1 : 0); // 1~2 shards
      const cMoney = isS ? 3500 : 2000;
      honorCoins += cCoins;
      shardQty += cShards;
      money += cMoney;
      addItem('exp-candy-m', 2);
      addItem(pickBossGene(), 1);
      addItem(pickVitamin(), 1);
      chests.push({ type: 'vice', label: '准 MVP 红箱', honorCoins: cCoins, shards: cShards });
    }

    // 4. Blue Chest (贡献蓝箱线 >= 10% Boss HP, no player count cap!)
    if ((p.honor || 0) >= blueHonor) {
      const cCoins = isS ? 15 : 10;
      const cShards = 1 + (Math.random() < 0.40 ? 1 : 0); // guaranteed 1 (40% for 2)
      const cMoney = isS ? 4000 : 2500;
      honorCoins += cCoins;
      shardQty += cShards;
      money += cMoney;
      addItem('exp-candy-m', 2);
      addItem(pickBossGene(), 1);
      for (let i = 0; i < (isS ? 2 : 1); i++) addItem(pickVitamin(), 1);
      if (Math.random() < 0.25) addItem('ev-reset-berry', 1);
      chests.push({ type: 'blue', label: '贡献蓝箱', honorCoins: cCoins, shards: cShards });
    }

    // 5. Weekend Theme Event (+25% Honor & +1 Affinity Gene) + Day/Night Resonance (+20% Honor & +1 Affinity Gene)
    const bf = room.bonusFlags || {};
    let honorMult = 1;
    let bonusGenes = 0;
    if (bf.weekendTheme) {
      honorMult *= (COOP_CATALOG.WEEKEND_PERKS?.honorMult || 1.25);
      bonusGenes += (COOP_CATALOG.WEEKEND_PERKS?.extraGene || 1);
    }
    if (bf.resonance) {
      honorMult *= (COOP_CATALOG.RESONANCE_BONUS?.honorMult || 1.20);
      bonusGenes += (COOP_CATALOG.RESONANCE_BONUS?.extraGene || 1);
    }
    if (honorMult > 1) {
      honorCoins = Math.max(honorCoins + 1, Math.round(honorCoins * honorMult));
    }
    if (bonusGenes > 0) {
      for (let i = 0; i < bonusGenes; i++) addItem(pickBossGene(), 1);
    }

    rewards[p.uid] = {
      qualified: true,
      honorCoins,
      shardId: boss.id,
      shardName: boss.shardName,
      shardQty,
      money,
      items: Object.entries(itemMap).map(([id, qty]) => ({ id, qty })),
      chests,
      bonuses: {
        weekendTheme: !!bf.weekendTheme,
        resonance: !!bf.resonance,
        resonancePhase: bf.resonancePhase || null,
        honorMult: Number(honorMult.toFixed(2)),
        bonusGenes,
      },
    };
  }
  return rewards;
}

function tickRoomAmbient(room, now) {
  if (room.status !== 'active') return;
  const boss = COOP_BOSSES[room.bossId];
  const lastTick = room.lastAmbientAt || room.createdAt;
  const elapsed = now - lastTick;
  if (elapsed < 4000) return;
  const ticks = Math.min(6, Math.floor(elapsed / 4000));
  room.lastAmbientAt = lastTick + ticks * 4000;

  let ambientDmg = 0;

  // Shared DoT debuffs (poison / seed)
  for (const key of ['poison', 'seed']) {
    const d = room.debuffs?.[key];
    if (d && d.until > now) {
      ambientDmg += Math.round(room.maxHp * 0.0045) * ticks;
    }
  }

  // NPC Rocket Agents backup DPS & shield hits (never steal MVP!)
  for (const npc of (room.npcs || [])) {
    const step = Math.round(room.maxHp * npc.dpsRatio) * ticks;
    const actual = room.shield ? Math.round(step * 0.5) : step;
    npc.dmg = (npc.dmg || 0) + actual;
    ambientDmg += actual;
    if (room.shield && room.shield.hitsLeft > 0) {
      room.shield.hitsLeft = Math.max(0, room.shield.hitsLeft - ticks);
      if (room.shield.hitsLeft <= 0) {
        room.shield = null;
        room.phase = Math.max(room.phase, 3);
        room.breakUntil = now + 30_000;
        pushLog(room, 'break', `${npc.name} 协力击碎了能量护盾！全房进入 30 秒崩溃虚弱（+35%伤害）！`, now);
      }
    }
  }

  if (ambientDmg > 0) {
    room.hp = Math.max(0, room.hp - ambientDmg);
  }
}

function checkHpTriggers(room, now) {
  const boss = COOP_BOSSES[room.bossId];
  const pct = (room.hp / room.maxHp) * 100;
  let triggeredOmen = null;

  if (room.phase < 1 && pct <= 75) {
    room.phase = 1;
    room.debuffs.weather = { key: boss.weather, by: 'BOSS', until: now + 90_000, isBoss: true };
    triggeredOmen = { phase: 1, hpPct: 75, title: `75% 特动 · ${boss.burstName}`, desc: 'BOSS 展开专属领域并发动全队压制！' };
    pushLog(room, 'trigger', `⚠ 75% 血线特动：${boss.name} 展开领域！`, now);
  }
  if (room.phase < 2 && pct <= 50) {
    room.phase = 2;
    // Clear existing player debuffs & raise V2 Energy Shield
    room.debuffs = {};
    room.shield = { hitsLeft: boss.shieldHits, hitsMax: boss.shieldHits };
    triggeredOmen = { phase: 2, hpPct: 50, title: '50% 予兆 · 高能护盾展开', desc: `清除异常并减伤 50%！全房累计命中 ${boss.shieldHits} 次克制技或异常技即可破盾！` };
    pushLog(room, 'shield', `🛡 50% 血线予兆：${boss.name} 展开高能护盾（需破盾 ${boss.shieldHits} 次）！`, now);
  }
  if (room.phase < 4 && pct <= 25) {
    room.phase = 4;
    triggeredOmen = { phase: 4, hpPct: 25, title: `25% 狂暴 · ${boss.burstName}`, desc: 'BOSS 攻击提升、CT 蓄力加速，进入最后斩杀期！' };
    pushLog(room, 'trigger', `🔥 25% 血线狂暴：${boss.name} 进入背水斩杀阶段！`, now);
  }
  return triggeredOmen;
}

// ── Exported RPC Handlers ─────────────────────────────────────────────────

export function createCoopRpcs() {
  return {
    // 1. Record Solo Trial clear on server (authoritative unlock for Co-op)
    coop_record_trial({ boss_id }, user) {
      if (!user) return { error: 'not_signed_in' };
      const bossId = Number(boss_id);
      if (!COOP_BOSSES[bossId]) return { error: 'invalid_boss' };
      const coop = ensureCoopDb();
      coop.unlocks[user.id] ||= {};
      const first = !coop.unlocks[user.id][String(bossId)];
      coop.unlocks[user.id][String(bossId)] = true;
      persistDb();
      return { ok: true, bossId, first, unlocks: coop.unlocks[user.id], now: Date.now() };
    },

    // 2. Fetch Lobby rooms + boss catalog + player unlocks + authoritative time
    coop_lobby(_params, user) {
      const now = Date.now();
      cleanupRooms(now);
      const coop = ensureCoopDb();
      const uid = user?.id || null;
      const unlocks = uid ? (coop.unlocks[uid] || {}) : {};
      // Also merge from cloud save if present
      if (uid) {
        const sv = getSave(uid)?.data?.raidUnlocks;
        if (sv && typeof sv === 'object') {
          for (const [k, v] of Object.entries(sv)) if (v) unlocks[k] = true;
        }
      }

      const day = todayKey(now);
      const dailyHosts = uid ? (coop.daily[`${uid}:${day}`]?.hosts || {}) : {};

      const openRooms = [];
      const myRooms = [];
      for (const room of Object.values(coop.rooms)) {
        if (!room) continue;
        const inRoom = !!(uid && room.players?.[uid]);
        if (inRoom) myRooms.push(publicRoomView(room, uid));
        if (room.status === 'active' && !room.isPrivate) {
          openRooms.push(summarizeRoom(room));
        }
      }
      openRooms.sort((a, b) => b.createdAt - a.createdAt);
      myRooms.sort((a, b) => b.createdAt - a.createdAt);

      const sched = COOP_CATALOG.getSchedule(scheduleNow());
      const freePassesLeft = uid ? getFreePassesLeft(uid, sched.weekKey) : WEEKLY_FREE_PASSES;

      return {
        now,
        devClockMs,
        schedule: sched,
        weekdayPools: COOP_CATALOG.WEEKDAY_POOLS,
        weekendThemes: COOP_CATALOG.WEEKEND_THEMES,
        freePassesLeft,
        weeklyFreePasses: WEEKLY_FREE_PASSES,
        bosses: COOP_BOSSES,
        armoryRules: ARMORY_RULES,
        hubBossId: COOP_HUB_TRIAL_BOSS,
        hostPrereqs: COOP_HOST_PREREQS,
        unlocks,
        hostClears: uid ? getHostClears(uid) : {},
        dailyHosts,
        dailyHostCap: sched.isWeekend ? (sched.perks?.dailyHostCap || 3) : DAILY_HOST_CAP,
        openRooms,
        myRooms,
      };
    },

    // 3. Create Co-op Raid Room (requires Solo Trial clear + Schedule or Cross-Day Pass!)
    coop_create({ boss_id, is_private, use_pass }, user) {
      if (!user) return { error: 'not_signed_in' };
      const now = Date.now();
      cleanupRooms(now);
      const bossId = Number(boss_id);
      const boss = COOP_BOSSES[bossId];
      if (!boss) return { error: 'invalid_boss' };

      const access = checkCoopAccess(user.id, bossId);
      if (!access.ok) {
        return { error: access.error, missing: access.missing, msg: access.msg };
      }

      const coop = ensureCoopDb();
      const sched = COOP_CATALOG.getSchedule(scheduleNow());
      const inPool = COOP_CATALOG.isBossInSchedule(bossId, sched);
      const hostCap = COOP_CATALOG.effectiveDailyHostCap(bossId, sched);
      const day = todayKey(now);
      const dKey = `${user.id}:${day}`;
      coop.daily[dKey] ||= { hosts: {} };
      const hostedToday = coop.daily[dKey].hosts[String(bossId)] || 0;
      if (hostedToday >= hostCap) {
        return { error: 'daily_host_cap', msg: `今日自发 ${boss.name} 共斗次数已达上限 (${hostCap}/${hostCap})！` };
      }

      // 5+2 Schedule Gate + Cross-Day Special Pass (2 free/week + purchasable coop-pass item!)
      let passSource = null;
      if (!inPool) {
        const wKey = `${user.id}:${sched.weekKey}`;
        const freeLeft = getFreePassesLeft(user.id, sched.weekKey);
        if (use_pass === false) {
          return {
            error: 'not_in_today_pool',
            freePassesLeft: freeLeft,
            msg: `${boss.name} 不在今日轮换池中！请使用「跨日特许令」强开（本周免费剩余 ${freeLeft}/${WEEKLY_FREE_PASSES} 次）。`,
          };
        }
        if (freeLeft > 0) {
          coop.weeklyPasses[wKey] = (coop.weeklyPasses[wKey] || 0) + 1;
          passSource = 'free';
        } else {
          const sv = getSave(user.id);
          const itemCnt = Math.floor(Number(sv?.data?.items?.['coop-pass']) || 0);
          if (itemCnt > 0) {
            mutateSaveInPlace(user.id, d => {
              d.items ||= {};
              const cur = Math.floor(Number(d.items['coop-pass']) || 0);
              if (cur <= 0) return false;
              if (cur === 1) delete d.items['coop-pass'];
              else d.items['coop-pass'] = cur - 1;
              return true;
            });
            passSource = 'item';
          } else {
            return {
              error: 'need_cross_day_pass',
              freePassesLeft: 0,
              msg: `本周免费跨日特许令已用完，且背包中没有「跨日特许令」！可前往黑市共斗物资兑换。`,
            };
          }
        }
      }

      const weekendThemeBonus = !!(sched.isWeekend && inPool);
      const resonanceBonus = COOP_CATALOG.bossResonanceActive(bossId, sched);
      const bonusFlags = {
        weekendTheme: weekendThemeBonus,
        resonance: resonanceBonus,
        resonancePhase: sched.resonancePhase,
        usedCrossDayPass: !inPool,
        passSource,
      };
      const bonusNote = [
        weekendThemeBonus ? '🔥周末主题+25%' : '',
        resonanceBonus ? (sched.resonancePhase === 'day' ? '☀️白昼共鸣+20%' : '🌙暗夜共鸣+20%') : '',
        passSource ? '🎫跨日特许强开' : '',
      ].filter(Boolean).join(' · ');

      const card = buildTrainerCard(user.id);
      const id = 'r_' + crypto.randomBytes(6).toString('hex');
      const code = makeCode();
      const room = {
        id,
        code,
        bossId,
        hostUid: user.id,
        hostName: card?.name || user.name || 'Rocket',
        isPrivate: !!is_private,
        bonusFlags,
        status: 'active',
        hp: boss.maxHp,
        maxHp: boss.maxHp,
        maxPlayers: boss.maxPlayers,
        phase: 0,
        shield: null,
        breakUntil: 0,
        debuffs: {},
        debuffCooldowns: {},
        players: {
          [user.id]: {
            uid: user.id,
            name: card?.name || user.name || 'Rocket',
            sprite: card?.sprite || 'rocketgrunt',
            isHost: true,
            honor: 0,
            dmg: 0,
            support: 0,
            breakHits: 0,
            ct: 0,
            joinedAt: now,
            lastTurnAt: 0,
            claimed: false,
          },
        },
        npcs: [],
        rewards: null,
        log: [{ at: now, kind: 'open', msg: `${card?.name || user.name || 'Rocket'} 发射了 ${boss.name} 联合共斗信标！救援码：${code}${bonusNote ? `（${bonusNote}）` : ''}` }],
        createdAt: now,
        lastAmbientAt: now,
        expiresAt: now + boss.durationMs,
        endedAt: null,
      };

      coop.rooms[id] = room;
      coop.daily[dKey].hosts[String(bossId)] = hostedToday + 1;
      persistDb();

      if (!room.isPrivate) {
        broadcastEvent('raid:lobby', 'room_open', summarizeRoom(room));
      }
      return {
        ok: true,
        room: publicRoomView(room, user.id),
        passSource,
        freePassesLeft: getFreePassesLeft(user.id, sched.weekKey),
        bonusFlags,
      };
    },

    // 4. Join Co-op Raid Room (strict dual-lock: also requires Solo Trial clear!)
    coop_join({ room_id, code }, user) {
      if (!user) return { error: 'not_signed_in' };
      const now = Date.now();
      cleanupRooms(now);
      const coop = ensureCoopDb();

      let room = room_id ? coop.rooms[room_id] : null;
      if (!room && code) {
        const clean = String(code).trim().toUpperCase().replace(/^RK-/, '');
        room = Object.values(coop.rooms).find(r => r && r.code === clean);
      }
      if (!room) return { error: 'room_not_found', msg: '未找到该共斗房间或救援码无效。' };

      // Strict sequential lock: requires Mewtwo Solo Trial (hub) + target Solo Trial + Host prereqs (e.g., 3 Birds -> Mewtwo)
      const access = checkCoopAccess(user.id, room.bossId);
      if (!access.ok) {
        return { error: access.error, missing: access.missing, msg: access.msg };
      }

      const alreadyIn = !!room.players[user.id];
      if (!alreadyIn) {
        if (room.status !== 'active') return { error: 'room_ended', msg: '该共斗房间已结束。' };
        if (Object.keys(room.players).length >= room.maxPlayers) return { error: 'room_full', msg: '该共斗房间人数已满。' };
        const card = buildTrainerCard(user.id);
        room.players[user.id] = {
          uid: user.id,
          name: card?.name || user.name || 'Rocket',
          sprite: card?.sprite || 'rocketgrunt',
          isHost: false,
          honor: 0,
          dmg: 0,
          support: 0,
          breakHits: 0,
          ct: 0,
          joinedAt: now,
          lastTurnAt: 0,
          claimed: false,
        };
        pushLog(room, 'join', `${room.players[user.id].name} 响应救援加入了共斗战线！`, now);
        persistDb();
        broadcastEvent(`raid:room:${room.id}`, 'state', publicRoomView(room));
        if (!room.isPrivate) broadcastEvent('raid:lobby', 'room_update', summarizeRoom(room));
      }
      return { ok: true, room: publicRoomView(room, user.id), alreadyIn };
    },

    // 5. Fetch single room state snapshot
    coop_state({ room_id }, user) {
      const now = Date.now();
      cleanupRooms(now);
      const coop = ensureCoopDb();
      const room = coop.rooms[room_id];
      if (!room) return { error: 'room_not_found' };
      tickRoomAmbient(room, now);
      if (room.status === 'active' && room.hp <= 0) {
        room.status = 'victory';
        room.endedAt = now;
        room.rewards = computeVictoryRewards(room);
        pushLog(room, 'victory', `🎉 讨伐成功！全员可领取 GBF 共斗宝箱！`, now);
        persistDb();
        broadcastEvent(`raid:room:${room.id}`, 'state', publicRoomView(room));
        broadcastEvent('raid:lobby', 'room_close', { id: room.id, status: 'victory' });
      }
      return { ok: true, room: publicRoomView(room, user?.id) };
    },

    // 6. Submit personal turn in Co-op Raid (server-authoritative HP, Shield, Debuffs, CT, Honor)
    coop_turn({ room_id, damage, move_name, super_effective, debuff, delay, guard }, user) {
      if (!user) return { error: 'not_signed_in' };
      const now = Date.now();
      cleanupRooms(now);
      const coop = ensureCoopDb();
      const room = coop.rooms[room_id];
      if (!room) return { error: 'room_not_found' };
      const player = room.players[user.id];
      if (!player) return { error: 'not_in_room' };
      if (room.status !== 'active') return { ok: true, ended: true, room: publicRoomView(room, user.id) };

      // Anti-spam rate limit (allow rapid testing if gap >= 150ms, clamp damage cap strictly)
      if (now - (player.lastTurnAt || 0) < 150) {
        return { error: 'too_fast', room: publicRoomView(room, user.id) };
      }
      player.lastTurnAt = now;

      // Ambient tick (shared DoTs + NPC agents)
      tickRoomAmbient(room, now);

      const boss = COOP_BOSSES[room.bossId];
      // Prune expired shared debuffs
      for (const [k, d] of Object.entries(room.debuffs)) {
        if (!d || d.until <= now) delete room.debuffs[k];
      }

      // Compute authoritative clamped damage
      const maxPerTurn = Math.round(room.maxHp * 0.048);
      let rawDmg = Math.max(0, Math.min(maxPerTurn, Math.round(Number(damage) || 0)));

      // Apply shared room multipliers (defDown +18%/stack up to 2, Break +35%, Shield -50%)
      const defStacks = room.debuffs.defDown?.stacks || 0;
      let mult = 1 + defStacks * 0.18;
      if (room.breakUntil > now) mult *= 1.35;
      if (room.shield) mult *= 0.50;

      const finalDmg = Math.min(room.hp, Math.round(rawDmg * mult));
      room.hp = Math.max(0, room.hp - finalDmg);
      player.dmg += finalDmg;

      let honorGain = finalDmg;
      if (room.shield && super_effective && finalDmg > 0) {
        honorGain += Math.round(finalDmg * 0.5); // 1.5x total honor for super-effective hits on shield
      }

      // Shared Debuff / Weather application (+1.5% maxHp support honor)
      let debuffApplied = false;
      const validDebuffs = new Set(['burn', 'para', 'poison', 'seed', 'atkDown', 'defDown', 'weather']);
      if (debuff && validDebuffs.has(debuff)) {
        const cdKey = debuff === 'para' ? 'para_cc' : null;
        const onCd = cdKey && (room.debuffCooldowns?.[cdKey] || 0) > now;
        if (!onCd) {
          const existing = room.debuffs[debuff];
          const isNew = !existing || existing.until <= now || (debuff === 'weather' && existing.isBoss);
          const canStack = (debuff === 'defDown' || debuff === 'atkDown') && existing && (existing.stacks || 1) < 2;
          if (isNew || canStack) {
            const stacks = (debuff === 'defDown' || debuff === 'atkDown') ? Math.min(2, (existing?.stacks || 0) + 1) : 1;
            room.debuffs[debuff] = {
              key: debuff,
              by: player.name,
              stacks,
              until: now + (debuff === 'para' ? 35_000 : 60_000),
            };
            if (cdKey) room.debuffCooldowns[cdKey] = now + 90_000;
            debuffApplied = true;
            const supHonor = Math.round(room.maxHp * 0.015);
            player.support += supHonor;
            honorGain += supHonor;
            pushLog(room, 'debuff', `${player.name} 施加了全房共享效果 [${debuff}]！`, now);
          }
        }
      }

      // 50% V2 Shield Break progress
      let shieldBroken = false;
      if (room.shield && (super_effective || debuffApplied)) {
        room.shield.hitsLeft = Math.max(0, room.shield.hitsLeft - 1);
        player.breakHits = (player.breakHits || 0) + 1;
        const brkHonor = Math.round(room.maxHp * 0.02);
        player.support += brkHonor;
        honorGain += brkHonor;
        if (room.shield.hitsLeft <= 0) {
          room.shield = null;
          room.phase = Math.max(room.phase, 3);
          room.breakUntil = now + 30_000;
          shieldBroken = true;
          const finishBonus = Math.round(room.maxHp * 0.03);
          player.support += finishBonus;
          honorGain += finishBonus;
          pushLog(room, 'break', `💥 ${player.name} 击碎了 ${boss.name} 的能量护盾！全房进入 30 秒崩溃虚弱（+35% 伤害）！`, now);
        }
      }

      player.honor += honorGain;

      // Personal CT Diamonds + Boss counterattack calculation
      const ctMax = Math.max(1, boss.ctMax - (room.phase >= 4 ? 1 : 0));
      let bossAction = { kind: 'normal', dmgMult: 1, blocked: false, delayed: false };
      if (delay && player.ct > 0) {
        player.ct = Math.max(0, player.ct - 1);
        bossAction.delayed = true;
      } else {
        player.ct = (player.ct || 0) + 1;
      }

      if (room.debuffs.para && Math.random() < 0.20) {
        bossAction = { kind: 'paralyzed', dmgMult: 0, blocked: true, delayed: false };
      } else if (player.ct >= ctMax) {
        player.ct = 0;
        bossAction = {
          kind: 'charge_attack',
          name: boss.burstName,
          dmgMult: guard ? 0.15 : 2.1,
          blocked: !!guard,
          delayed: false,
        };
      } else {
        if (room.debuffs.burn) bossAction.dmgMult *= 0.75;
        if (room.debuffs.atkDown) bossAction.dmgMult *= (1 - 0.15 * (room.debuffs.atkDown.stacks || 1));
        if (guard) { bossAction.dmgMult *= 0.2; bossAction.blocked = true; }
      }

      // Check HP Triggers (75% / 50% / 25%)
      const omen = checkHpTriggers(room, now);

      // Victory check
      let victory = false;
      if (room.hp <= 0) {
        room.status = 'victory';
        room.endedAt = now;
        room.rewards = computeVictoryRewards(room);
        victory = true;
        pushLog(room, 'victory', `🎉 ${boss.name} 讨伐成功！共 ${Object.keys(room.players).length} 名干员参战！`, now);
        coop.history.unshift({
          id: room.id, bossId: room.bossId, endedAt: now,
          players: Object.keys(room.players).length,
        });
        if (coop.history.length > 50) coop.history.length = 50;
      }

      persistDb();
      broadcastEvent(`raid:room:${room.id}`, 'state', publicRoomView(room));
      if (victory) {
        broadcastEvent('raid:lobby', 'room_close', { id: room.id, status: 'victory' });
      } else if (!room.isPrivate) {
        broadcastEvent('raid:lobby', 'room_update', summarizeRoom(room));
      }

      return {
        ok: true,
        turnResult: {
          finalDmg,
          honorGain,
          moveName: move_name || '',
          debuffApplied,
          shieldBroken,
          bossAction,
          omen,
          victory,
        },
        room: publicRoomView(room, user.id),
      };
    },

    // 7. Call Rocket Agent NPC Backup (after 90s wait, or allow_immediate for self-hosted testing)
    coop_npc_backup({ room_id, allow_immediate }, user) {
      if (!user) return { error: 'not_signed_in' };
      const now = Date.now();
      const coop = ensureCoopDb();
      const room = coop.rooms[room_id];
      if (!room || room.status !== 'active') return { error: 'room_not_active' };
      if (room.hostUid !== user.id) return { error: 'host_only' };
      if (!allow_immediate && now - room.createdAt < NPC_WAIT_MS) {
        return { error: 'wait_90s', waitMs: NPC_WAIT_MS - (now - room.createdAt) };
      }
      room.npcs ||= [];
      if (room.npcs.length >= NPC_ROSTER.length) return { error: 'npc_full', room: publicRoomView(room, user.id) };

      const toAdd = NPC_ROSTER.slice(room.npcs.length);
      for (const n of toAdd) room.npcs.push({ ...n, dmg: 0, joinedAt: now });
      pushLog(room, 'npc', `🚁 火箭队增援抵达：${toAdd.map(x => x.name).join('、')} 加入火力支援（不抢占 MVP 红箱）！`, now);
      persistDb();
      broadcastEvent(`raid:room:${room.id}`, 'state', publicRoomView(room));
      return { ok: true, added: toAdd.length, room: publicRoomView(room, user.id) };
    },

    // 8. Claim GBF 4-tier Chest Rewards (idempotent, strictly NO mints/mega-stones!)
    coop_claim({ room_id }, user) {
      if (!user) return { error: 'not_signed_in' };
      const coop = ensureCoopDb();
      const room = coop.rooms[room_id];
      if (!room) return { error: 'room_not_found' };
      if (room.status !== 'victory') return { error: 'not_victory' };
      const player = room.players[user.id];
      if (!player) return { error: 'not_in_room' };
      if (player.claimed) return { error: 'already_claimed', reward: room.rewards?.[user.id] };

      const reward = room.rewards?.[user.id];
      if (!reward) return { error: 'no_reward' };
      player.claimed = true;
      persistDb();
      return { ok: true, reward, hostClears: getHostClears(user.id), now: Date.now() };
    },

    // 9. Authoritative Lease Timestamp Issuance (anti-clock-tamper for Lv.100 Rocket Armory Lease)
    lease_issue({ boss_id, rank }, user) {
      if (!user) return { error: 'not_signed_in' };
      const bossId = Number(boss_id);
      const boss = COOP_BOSSES[bossId];
      if (!boss) return { error: 'invalid_boss' };
      const r = Math.max(1, Math.min(3, Math.floor(Number(rank) || 1)));
      const rules = ARMORY_RULES[boss.tier];
      const now = Date.now();
      const durationMs = r >= 3 ? rules.rank3DurationMs : rules.baseDurationMs;
      return {
        ok: true,
        now,
        bossId,
        tier: boss.tier,
        rank: r,
        level: 100,
        rentedAt: now,
        expiresAt: now + durationMs,
        durationMs,
      };
    },

    // 10. Localhost-Only Dev Testing Helper (Schedule/Clock Sim, Trial Unlocks, Limit Reset)
    dev_coop_override(params, user, req) {
      if (!isLoopbackReq(req)) {
        return { error: 'dev_localhost_only', msg: 'Dev overrides are strictly restricted to localhost.' };
      }
      const action = String(params?.action || '');
      const coop = ensureCoopDb();

      if (action === 'set_clock') {
        if (params?.mode === 'real' || params?.reset) {
          devClockMs = null;
        } else {
          devClockMs = buildPresetClockMs({
            weekday: params?.weekday,
            weekendTheme: params?.weekendTheme,
            period: params?.period === 'night' ? 'night' : 'day',
          });
        }
        const sched = COOP_CATALOG.getSchedule(scheduleNow());
        return { ok: true, devClockMs, schedule: sched };
      }

      if (action === 'unlock_trials') {
        if (!user) return { error: 'not_signed_in' };
        const bossIds = Array.isArray(params?.boss_ids) && params.boss_ids.length
          ? params.boss_ids.map(Number).filter(id => !!COOP_BOSSES[id])
          : COOP_CATALOG.ALL_BOSS_IDS;
        coop.unlocks[user.id] ||= {};
        for (const id of bossIds) coop.unlocks[user.id][String(id)] = true;
        if (Array.isArray(params?.host_clears) && params.host_clears.length) {
          coop.hostClears[user.id] ||= {};
          for (const id of params.host_clears) {
            if (COOP_BOSSES[Number(id)]) {
              coop.hostClears[user.id][String(id)] = (coop.hostClears[user.id][String(id)] || 0) + 1;
            }
          }
        }
        persistDb();
        return {
          ok: true,
          unlocks: { ...coop.unlocks[user.id] },
          hostClears: getHostClears(user.id),
        };
      }

      if (action === 'reset_limits') {
        if (!user) return { error: 'not_signed_in' };
        const day = todayKey(Date.now());
        delete coop.daily[`${user.id}:${day}`];
        const sched = COOP_CATALOG.getSchedule(scheduleNow());
        delete coop.weeklyPasses[`${user.id}:${sched.weekKey}`];
        persistDb();
        return { ok: true, freePassesLeft: WEEKLY_FREE_PASSES };
      }

      return { error: 'unknown_dev_action' };
    },
  };
}
