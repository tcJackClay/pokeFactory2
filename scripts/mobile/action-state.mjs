// B03 browser evidence. Only project known game fields. Never serialize the
// browser's request, response, headers, identity, backup or a whole DB row.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { ROOT, tag } from './harness.mjs';
import { actions, keySummary, revisionTag } from './action-protocol.mjs';

const ids = xs => (xs ?? []).map(tag).sort();
const sorted = xs => [...(xs ?? [])].sort();
const mon = m => ({
  uid: tag(m.uid), species: m.speciesId, iv: tag(JSON.stringify(m.ivs)), shiny: !!m.shiny,
  item: m.item || null, ball: m.pokeball ?? null, hpIv: m.ivs?.hp,
});
function areaState(area) {
  if (!area) return null;
  return { roaming: ids(area.roamingUids), fled: ids(area.fledUids), calmed: ids(area.berryCalmedUids),
    alert: Object.entries(area.alertByUid ?? {}).map(([uid, n]) => [tag(uid), n]).sort() };
}

export function profileView(p) {
  return {
    guest: tag(p.id), money: p.money, supplies: p.buildingSupplies, berries: p.hubBerries ?? 0,
    hubBag: p.hubBag ?? null, safariBag: p.safariBag, upgrades: sorted(p.hubUpgrades),
    wild: (p.safariWildPool ?? []).map(mon), pc: (p.safariMons ?? []).map(mon),
    overworld: p.safariOverworld ? { area: p.safariOverworld.area, ...areaState(p.safariOverworld),
      grass: areaState(p.safariOverworld.roamingByArea?.grass),
      cave: areaState(p.safariOverworld.roamingByArea?.legends_cave) } : null,
    lead: tag(p.preferredStarterUid), daycare: tag(p.preferredDaycarePartnerUid),
    caughtShiny: p.totalShinyCaught ?? 0, wins: p.totalBattlesWon ?? 0, hall: p.hallOfFameCount,
    completed: sorted(p.completedQuests), claimed: sorted(p.claimedQuests),
    titles: sorted(p.unlockedTitleIds), frames: sorted(p.unlockedFrameIds),
    cards: sorted(p.unlockedCardIds), badges: sorted(p.unlockedBadgeIds), flags: sorted(p.unlockedFlags),
    lab: tag(JSON.stringify(p.uniqueLabOffers)), refresh: p.uniqueLabRefreshCount ?? 0,
    pokeblocks: p.pokeblocks ?? null, moves: p.daycareGrowthCharges ?? 0,
  };
}

export function adventureView(r, node) {
  if (!r) return null;
  const score = r.catchingContestByNode?.[node]?.settledResult;
  const end = r.settlement;
  return {
    guest: tag(r.profileId), id: tag(r.id), status: r.status, difficulty: r.difficulty, stage: r.stage, badges: r.badges,
    current: r.currentNodeId, active: r.activeNodeId ?? null, completed: sorted(r.completedNodeIds),
    party: r.party.map(m => ({ ...mon(m), level: m.level, hp: m.currentHp, maxHp: m.maxHp,
      pp: m.moves.map(move => [move.id, move.pp]), status: m.status || null })),
    money: r.money, bag: r.bag, rooms: r.stats.roomsCleared ?? 0, wins: r.stats.battlesWon,
    caught: r.stats.monsCaught, shiny: r.stats.shinyCaught, counts: r.speciesCatchCounts ?? {},
    spent: r.stats.totalMoneySpent ?? 0, stopSpent: r.stats.reststopMoneySpent ?? 0,
    sold: sorted(r.shopBoughtRareByNode?.[node]),
    progress: r.routeProgressByNode ?? {}, courier: tag(JSON.stringify(r.courierOrder)),
    honey: tag(r.honeyTreeEncounterByNode?.[node]?.mon?.uid),
    paidBait: r.honeyTreeEncounterByNode?.[node]?.usedPaidBait ?? false,
    bait: r.honeyTreeEncounterByNode?.[node]?.baitTypes ?? [],
    baitRolls: r.honeyBaitRollCount ?? 0, ordered: sorted(r.courierUsedNodes),
    orderItem: r.courierOrder?.itemKey, orderCount: r.courierOrder?.quantity,
    called: sorted(r.daycarePhoneUsedNodes), traded: sorted(r.randomanUsedNodes),
    scout: ['lead', 'ace'].filter(k => r.signIntelBought?.['s' + r.stage]?.[k]),
    quiz: r.gameshowSessionByNode?.[node] ? {
      status: r.gameshowSessionByNode[node].status, wins: r.gameshowSessionByNode[node].wins,
      round: r.gameshowSessionByNode[node].currentRound,
    } : null,
    contest: score ? { outcome: score.outcome, uid: tag(score.caughtMon?.uid), points: score.totalScore,
      won: !!score.wonPrize, reward: score.rewardMoney, pending: !!score.pendingBattle,
      applied: !!score.awardApplied, digest: tag(JSON.stringify(score)) } : null,
    settlement: end ? { victory: end.isVictory, money: end.hubMoneyAwarded, supplies: end.buildingSuppliesAwarded,
      score: end.score, rooms: end.roomsCleared, at: tag(end.settledAt) } : null,
    lap: r.victoryLap ? { active: r.victoryLap.active, streak: r.victoryLap.streak,
      match: r.victoryLap.currentOpponent?.matchNumber, opponent: tag(r.victoryLap.currentOpponent?.championId),
      settlement: tag(r.victoryLap.settlement?.settledAt), money: r.victoryLap.settlement?.hubMoneyAwarded,
      supplies: r.victoryLap.settlement?.buildingSuppliesAwarded,
      milestones: r.victoryLap.settlement?.milestoneSuppliesAwarded } : null,
  };
}

export function assertTemporaryDatabase({ cwd, dbPath }) {
  assert.equal(path.dirname(cwd), path.join(ROOT, '.mobile-lab.local'));
  assert.equal(fs.realpathSync(cwd), cwd);
  assert.match(path.basename(cwd), /^run-[a-z0-9]+$/i);
  const data = path.join(cwd, 'data');
  assert.equal(dbPath, path.join(data, 'rogue.sqlite'));
  assert.equal(fs.realpathSync(data), data);
  assert.equal(fs.realpathSync(dbPath), dbPath);
  const file = fs.lstatSync(dbPath);
  assert(file.isFile() && !file.isSymbolicLink() && file.nlink === 1);
  return dbPath;
}

export function localDatabase(s, read) {
  const dbPath = assertTemporaryDatabase(s.lab);
  assert(/^guest_[a-f0-9]{12}$/.test(s.visitor) && tag(s.visitor) === s.result.guest);
  const db = new DatabaseSync(dbPath, { readOnly: true, timeout: 3000 });
  try {
    db.exec('PRAGMA query_only = ON; BEGIN');
    return read(db, s.visitor);
  } finally { db.close(); }
}

export function ledger(s) {
  return localDatabase(s, (db, id) => {
    const profile = profileView(JSON.parse(db.prepare('SELECT payload FROM profiles WHERE id=?').get(id).payload));
    assert.equal(profile.guest, s.result.guest);
    const row = db.prepare('SELECT payload FROM runs WHERE profile_id=?').get(id);
    const run = row ? adventureView(JSON.parse(row.payload), s.nodeId) : null;
    if (run) assert.equal(run.guest, s.result.guest);
    const lines = sql => db.prepare(sql + ' WHERE profile_id=? ORDER BY id').all(id)
      .map(({ id, ...fields }) => ({ entry: tag(id), ...fields }));
    return { profile, run,
      rankings: lines('SELECT id, score FROM leaderboard'),
      hall: lines('SELECT id, score, is_active_pool, best_streak FROM hall_of_fame_champions'),
      laps: lines('SELECT id, score, best_streak FROM victory_lap_rankings') };
  });
}

// Keep receipt and revision inspection separate from the business ledger, so
// cancelling an unforwarded key can be verified as a zero gameplay change.
export function receipt(s, id, action) {
  keySummary(id);
  if (action !== undefined) assert(actions.has(action));
  return localDatabase(s, (db, owner) => {
    const versions = db.prepare('SELECT revision FROM action_revisions WHERE profile_id=?').all(owner);
    assert.equal(versions.length, 1);
    const revision = revisionTag(versions[0].revision);
    const population = db.prepare('SELECT COUNT(*) AS n FROM action_receipts WHERE profile_id=?').get(owner).n;
    assert(population <= 128, 'Per-profile receipt retention exceeded');
    const rows = db.prepare(`SELECT seq, action, outcome, request_hash IS NOT NULL AS hasHash,
      length(request_hash) AS hashLength, length(result_code) AS resultLength
      FROM action_receipts WHERE profile_id=? AND action_id=?`).all(owner, id);
    assert(rows.length <= 1);
    const row = rows[0];
    if (row) {
      assert(actions.has(row.action));
      if (action !== undefined) assert.equal(row.action, action);
      assert(Number.isSafeInteger(row.seq) && row.seq > 0);
      assert(['APPLIED', 'CANCELLED', 'REJECTED'].includes(row.outcome));
      if (row.outcome === 'CANCELLED') assert(!row.hasHash || row.hashLength === 0);
      else assert(row.hasHash && row.hashLength > 0);
    }
    const summary = { revision, count: rows.length, outcome: row?.outcome ?? null };
    // Keep the compact exported shape for versions-* scripts. Locally record
    // only whether a digest and result exist, never their contents.
    return action === undefined ? summary : { ...summary, population, seq: row?.seq ?? null,
      hasDigest: !!row?.hashLength, hasResult: !!row?.resultLength };
  });
}

export function replyView(s, data, state, action) {
  const run = data.run ?? data.updatedRun;
  const profile = data.profile ?? data.updatedProfile;
  if (run) assert.deepEqual(adventureView(run, s.nodeId), state.run, 'Reply and committed run disagree');
  if (profile) assert.deepEqual(profileView(profile), state.profile, 'Reply and committed profile disagree');
  if (action === 'runs/enter-node' && !run) {
    // Most rooms return just a node and its listed options. PASS does supply
    // updatedRun. A bare ok cannot stand in for a successful node transition.
    assert(data.node?.id === s.nodeId && state.run?.active === s.nodeId && !data.passCompleted);
  } else {
    assert(run || profile, 'No committed business state in response');
    if (action?.startsWith('runs/') && action !== 'runs/abandon') assert(run);
    if (action === 'runs/abandon' || action?.startsWith('profile/') || action?.startsWith('achievements/')) assert(profile);
  }
  if (action === 'runs/catching-contest-submit') {
    assert(data.settledResult && tag(JSON.stringify(data.settledResult)) === state.run.contest?.digest);
  }
  const result = ['caught', 'broke_free', 'fled', 'miss', 'calmed'].includes(data.result) ? data.result : null;
  return { profile: !!profile, run: !!run, result, selectable: data.selectableNodeIds?.toSorted(),
    removed: ids(data.removedUids), removedCount: data.removedCount, refund: data.refundMoney,
    returned: data.returnedItem, claimed: sorted(data.claimedIds),
    money: data.totalMoney ?? data.rewardMoney, supplies: data.totalSupplies ?? data.rewardSupplies,
    upgradedPc: data.upgradedPc, caught: tag(data.caughtRecord?.uid) };
}

const added = (before, after) => after.filter(id => !before.includes(id));
const change = (b, a) => ({ added: added(b, a), removed: added(a, b) });
const members = (b, a) => change(b.map(m => m.uid), a.map(m => m.uid));
export function delta(before, after) {
  const b = before.profile, a = after.profile;
  const rb = before.run, ra = after.run;
  return {
    money: a.money - b.money, supplies: a.supplies - b.supplies, berries: a.berries - b.berries,
    safariBag: Object.fromEntries(Object.keys(b.safariBag ?? {}).map(k => [k, a.safariBag[k] - b.safariBag[k]])),
    pc: members(b.pc, a.pc), wild: members(b.wild, a.wild), claims: change(b.claimed, a.claimed),
    completed: change(b.completed, a.completed), shiny: a.caughtShiny - b.caughtShiny,
    scores: after.rankings.length - before.rankings.length, hall: after.hall.length - before.hall.length,
    laps: after.laps.length - before.laps.length, run: rb && ra ? {
      same: rb.id === ra.id, money: ra.money - rb.money, spent: ra.spent - rb.spent,
      stopSpent: ra.stopSpent - rb.stopSpent, caught: ra.caught - rb.caught,
      wins: ra.wins - rb.wins, rooms: ra.rooms - rb.rooms, team: members(rb.party, ra.party),
      completed: change(rb.completed, ra.completed) } : null,
  };
}
