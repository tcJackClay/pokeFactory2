import crypto from 'node:crypto';
import { db, persistDb, getSave, buildTrainerCard } from './db.mjs';
import { broadcastEvent } from './ws.mjs';

// ── Co-op Boss Catalog (Kanto 5 live + Johto extensible) ─────────────────
export const COOP_BOSSES = {
  145: {
    id: 145, tier: 'A', region: 'kanto', name: '闪电鸟', en: 'Zapdos',
    shardName: '闪电鸟雷羽', shardEn: 'Zapdos Thunder Feather',
    maxHp: 45000, maxPlayers: 6, durationMs: 15 * 60_000, ctMax: 3, rpCost: 2,
    weather: 'storm', types: ['electric', 'flying'], weakTypes: ['ice', 'rock'],
    geneTypes: ['electric', 'flying', 'steel'],
    shieldHits: 12, burstName: '雷鸣风暴',
    defaultNature: 'timid', defaultMoves: ['thunderbolt', 'hurricane', 'roost', 'heat-wave'],
  },
  144: {
    id: 144, tier: 'A', region: 'kanto', name: '急冻鸟', en: 'Articuno',
    shardName: '急冻鸟霜羽', shardEn: 'Articuno Frost Feather',
    maxHp: 48000, maxPlayers: 6, durationMs: 15 * 60_000, ctMax: 3, rpCost: 2,
    weather: 'snow', types: ['ice', 'flying'], weakTypes: ['rock', 'fire', 'electric', 'steel'],
    geneTypes: ['ice', 'flying', 'water'],
    shieldHits: 12, burstName: '绝对零度风暴',
    defaultNature: 'modest', defaultMoves: ['blizzard', 'hurricane', 'roost', 'freeze-dry'],
  },
  146: {
    id: 146, tier: 'A', region: 'kanto', name: '火焰鸟', en: 'Moltres',
    shardName: '火焰鸟炎羽', shardEn: 'Moltres Flame Feather',
    maxHp: 50000, maxPlayers: 6, durationMs: 15 * 60_000, ctMax: 3, rpCost: 2,
    weather: 'ash', types: ['fire', 'flying'], weakTypes: ['rock', 'water', 'electric'],
    geneTypes: ['fire', 'flying', 'ground'],
    shieldHits: 12, burstName: '烈焰焚空',
    defaultNature: 'modest', defaultMoves: ['fire-blast', 'hurricane', 'roost', 'solar-beam'],
  },
  150: {
    id: 150, tier: 'S', region: 'kanto', name: '超梦', en: 'Mewtwo',
    shardName: '超梦基因碎片', shardEn: 'Mewtwo Gene Shard',
    maxHp: 90000, maxPlayers: 8, durationMs: 20 * 60_000, ctMax: 2, rpCost: 3,
    weather: 'motes', types: ['psychic'], weakTypes: ['bug', 'ghost', 'dark'],
    geneTypes: ['psychic', 'fighting', 'dark'],
    shieldHits: 16, burstName: '精神击破·超载',
    defaultNature: 'timid', defaultMoves: ['psystrike', 'aura-sphere', 'ice-beam', 'recover'],
  },
  151: {
    id: 151, tier: 'S', region: 'kanto', name: '梦幻', en: 'Mew',
    shardName: '梦幻起源样本', shardEn: 'Mew Origin Sample',
    maxHp: 95000, maxPlayers: 8, durationMs: 20 * 60_000, ctMax: 2, rpCost: 3,
    weather: 'bubbles', types: ['psychic'], weakTypes: ['bug', 'ghost', 'dark'],
    geneTypes: ['psychic', 'fairy', 'normal'],
    shieldHits: 16, burstName: '起源超新星',
    defaultNature: 'timid', defaultMoves: ['psychic', 'dazzling-gleam', 'aura-sphere', 'soft-boiled'],
  },
  250: {
    id: 250, tier: 'S', region: 'johto', name: '凤王', en: 'Ho-Oh',
    shardName: '凤王虹羽', shardEn: 'Ho-Oh Rainbow Feather',
    maxHp: 95000, maxPlayers: 8, durationMs: 20 * 60_000, ctMax: 2, rpCost: 3,
    weather: 'sun', types: ['fire', 'flying'], weakTypes: ['rock', 'water', 'electric'],
    geneTypes: ['fire', 'flying', 'fairy'],
    shieldHits: 16, burstName: '神圣之火·净世',
    defaultNature: 'adamant', defaultMoves: ['sacred-fire', 'brave-bird', 'earthquake', 'recover'],
  },
  249: {
    id: 249, tier: 'S', region: 'johto', name: '洛奇亚', en: 'Lugia',
    shardName: '洛奇亚银羽', shardEn: 'Lugia Silver Feather',
    maxHp: 95000, maxPlayers: 8, durationMs: 20 * 60_000, ctMax: 2, rpCost: 3,
    weather: 'rain', types: ['psychic', 'flying'], weakTypes: ['rock', 'ghost', 'electric', 'ice', 'dark'],
    geneTypes: ['psychic', 'flying', 'water'],
    shieldHits: 16, burstName: '气旋攻击·海渊',
    defaultNature: 'bold', defaultMoves: ['aeroblast', 'psychic', 'ice-beam', 'recover'],
  },
};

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
const COOP_HOST_PREREQS = {
  150: [144, 145, 146], // Must actively HOST & defeat Articuno + Zapdos + Moltres Co-op (guest rescue does NOT count!)
  151: [150],           // Must actively HOST & defeat Mewtwo Co-op to unlock Mew Co-op
};

function ensureCoopDb() {
  if (!db.coop || typeof db.coop !== 'object') {
    db.coop = { rooms: {}, unlocks: {}, hostClears: {}, daily: {}, history: [] };
  }
  db.coop.rooms ||= {};
  db.coop.unlocks ||= {};
  db.coop.hostClears ||= {};
  db.coop.daily ||= {};
  db.coop.history ||= [];
  return db.coop;
}

function getHostClears(uid) {
  if (!uid) return {};
  const coop = ensureCoopDb();
  const out = { ...(coop.hostClears[uid] || {}) };
  const sv = getSave(uid)?.data?.raidHostClears;
  if (sv && typeof sv === 'object') {
    for (const [k, v] of Object.entries(sv)) if (v) out[k] = true;
  }
  return out;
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

    rewards[p.uid] = {
      qualified: true,
      honorCoins,
      shardId: boss.id,
      shardName: boss.shardName,
      shardQty,
      money,
      items: Object.entries(itemMap).map(([id, qty]) => ({ id, qty })),
      chests,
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

      return {
        now,
        bosses: COOP_BOSSES,
        armoryRules: ARMORY_RULES,
        hubBossId: COOP_HUB_TRIAL_BOSS,
        hostPrereqs: COOP_HOST_PREREQS,
        unlocks,
        hostClears: uid ? getHostClears(uid) : {},
        dailyHosts,
        dailyHostCap: DAILY_HOST_CAP,
        openRooms,
        myRooms,
      };
    },

    // 3. Create Co-op Raid Room (requires Solo Trial clear!)
    coop_create({ boss_id, is_private }, user) {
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
      const day = todayKey(now);
      const dKey = `${user.id}:${day}`;
      coop.daily[dKey] ||= { hosts: {} };
      const hostedToday = coop.daily[dKey].hosts[String(bossId)] || 0;
      if (hostedToday >= DAILY_HOST_CAP) {
        return { error: 'daily_host_cap', msg: `今日自发 ${boss.name} 共斗次数已达上限 (${DAILY_HOST_CAP}/${DAILY_HOST_CAP})！` };
      }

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
        log: [{ at: now, kind: 'open', msg: `${card?.name || user.name || 'Rocket'} 发射了 ${boss.name} 联合共斗信标！救援码：${code}` }],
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
      return { ok: true, room: publicRoomView(room, user.id) };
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
  };
}
