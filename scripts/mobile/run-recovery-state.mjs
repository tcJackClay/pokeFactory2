// B02. Read only the temporary database created for this scenario. Writes are
// limited to the named controlled starting fixture, before any node is entered.
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { ROOT, runSummary, tag } from './harness.mjs';
import { bindRun, writesSince } from './observation.mjs';
import { adoptStarter, embark, observe } from './baseline.mjs';

export const button = (page, name) => page.getByRole('button', { name, exact: typeof name === 'string' });
export const nav = (s, name) => button(s.page.locator('nav'), name);
export const grass = s => button(s.page, '探索草丛');
export const moves = s => s.page.locator('section button[aria-pressed]').filter({ hasText: /\d+\/\d+/ });
export const finish = s => button(s.page, /^(继续前进|结算冒险)/);
export const map = s => button(s.page, '放弃');
export const resume = s => button(s.page, /^继续(?:上次|探索|进入|冒险)?$/);
export const readPath = /^\/api\/runs\/current\//;
export const nextFrame = s => s.page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))));

export function check(s, name, detail = {}) {
  s.result.checks.push({ at: s.at(), name, ...detail });
  s.save();
}

function database(s, write, fn) {
  const { cwd, dbPath } = s.lab;
  const root = s.lab.historicalA03 ? path.join(ROOT, '.mobile-releases.local/runner-a03') : ROOT;
  if (s.lab.historicalA03) {
    assert.equal(s.lab.historicalA03.id, '5bb21ece-bd8e48d5b244');
    assert.equal(s.lab.historicalA03.distHash, '55d12a1f60ce35de8c11620164921bb1ea5b287c84931ea6a1da52d23c3a8a20');
  }
  assert.equal(path.dirname(cwd), path.join(root, '.mobile-lab.local'));
  assert.equal(fs.realpathSync(cwd), cwd);
  assert.match(path.basename(cwd), /^run-[a-z0-9]+$/i);
  assert.equal(fs.realpathSync(dbPath), path.join(cwd, 'data', 'rogue.sqlite'));
  assert(s.visitor && tag(s.visitor) === s.result.guest);
  if (write) assert(s.result.controlled && !s.result.fixture);
  const db = new DatabaseSync(dbPath, { readOnly: !write, timeout: 3000 });
  try {
    db.exec(write ? 'BEGIN IMMEDIATE' : 'BEGIN');
    const profile = JSON.parse(db.prepare('SELECT payload FROM profiles WHERE id=?').get(s.visitor).payload);
    const run = JSON.parse(db.prepare('SELECT payload FROM runs WHERE profile_id=?').get(s.visitor).payload);
    assert(profile.id === s.visitor && run.profileId === s.visitor && tag(run.id) === s.result.embark.run);
    if (write) assert(run.status === 'ACTIVE' && !run.currentNodeId && !run.activeNodeId && !run.completedNodeIds.length);
    const out = fn(run, profile, db);
    if (write) {
      assert.equal(db.prepare('UPDATE profiles SET payload=? WHERE id=?').run(JSON.stringify(profile), s.visitor).changes, 1);
      assert.equal(db.prepare('UPDATE runs SET payload=? WHERE profile_id=?').run(JSON.stringify(run), s.visitor).changes, 1);
    }
    db.exec('COMMIT');
    return out;
  } finally {
    db.close();
  }
}

// Compare raw values inside the isolated DB transaction only.
export function assertReceipt(s, key, action, outcome, revision) {
  return database(s, false, (_run, _profile, db) => {
    const rows = db.prepare('SELECT action, outcome FROM action_receipts WHERE profile_id=? AND action_id=?')
      .all(s.visitor, key);
    assert.equal(rows.length, Number(!!outcome));
    if (outcome) assert(rows[0].action === action && rows[0].outcome === outcome, 'Receipt differs from request');
    const current = db.prepare('SELECT revision FROM action_revisions WHERE profile_id=?').get(s.visitor)?.revision;
    assert(typeof current === 'string' && current === revision, 'Revision differs from database');
    return { count: rows.length, revision: tag(current), outcome };
  });
}

export function runState(run) {
  const base = runSummary({ run });
  delete base.selectable;
  return {
    ...base,
    caps: run.party.map(m => ({ hp: m.maxHp, pp: m.moves.map(move => move.maxPp), ivs: tag(JSON.stringify(m.ivs)) })),
    lap: run.victoryLap?.active ? { wins: run.victoryLap.streak, match: run.victoryLap.currentOpponent?.matchNumber,
      opponent: tag(run.victoryLap.currentOpponent?.championId) } : null,
    rooms: run.stats.roomsCleared, caught: run.stats.monsCaught ?? 0, won: run.stats.battlesWon,
    spent: run.stats.totalMoneySpent ?? 0, speciesCatchCounts: run.speciesCatchCounts ?? {},
    flask: [run.flaskCharges, run.flaskMaxCharges], gimmicks: run.gimmickCharges ?? {},
    courierPending: Boolean(run.courierOrder), progress: run.routeProgressByNode ?? {},
    honey: Object.entries(run.honeyTreeEncounterByNode ?? {}).map(([node, entry]) => ({
      node, paid: entry.usedPaidBait, bait: entry.baitTypes, mon: tag(entry.mon.uid),
      species: entry.mon.speciesId, shiny: !!entry.mon.shiny, ivs: tag(JSON.stringify(entry.mon.ivs)),
    })),
    settlement: run.settlement ? {
      victory: run.settlement.isVictory, money: run.settlement.hubMoneyAwarded,
      supplies: run.settlement.buildingSuppliesAwarded, score: run.settlement.score,
      stamp: tag(run.settlement.settledAt),
    } : null,
  };
}

function profileState(profile) {
  return { visitor: tag(profile.id), money: profile.money, supplies: profile.buildingSupplies,
    safariCount: profile.safariWildPool?.length ?? 0,
    safari: (profile.safariWildPool ?? []).map(m => [tag(m.uid), m.speciesId, tag(JSON.stringify(m.ivs))]),
    pc: profile.safariMons?.length ?? 0,
    flaskLevel: profile.hubUpgrades.filter(k => k.startsWith('town_berry_flask')).length };
}

export function stored(s, expected) {
  return database(s, false, (run, profile) => {
    if (expected) {
      const actual = expected.run ?? expected.updatedRun;
      assert(actual?.id === run.id && actual.profileId === profile.id,'HTTP run has the wrong original identity');
      if (expected.profile) assert(expected.profile.id === profile.id,'HTTP profile has the wrong original identity');
    }
    return { ...runState(run), hub: profileState(profile) };
  });
}

// Return only this node's scoring summary and a fingerprint of the contestants.
export function contestCheckpoint(s) {
  return database(s, false, run => {
    const entry = run.catchingContestByNode?.[s.nodeId];
    if (!entry) return null;
    const score = entry.settledResult;
    return {
      candidates: tag(JSON.stringify(entry.data)), target: entry.data.targetScore,
      score: score ? {
        outcome: score.outcome, speciesId: score.speciesId, uid: tag(score.caughtMon?.uid),
        ivs: tag(JSON.stringify(score.caughtMon?.ivs)), total: score.totalScore, reward: score.rewardMoney,
        won: score.wonPrize, item: score.prizeItemNameZh,
      } : null,
    };
  });
}

// These fields are supplementary to the frozen pre-fix comparison. Always hash
// identifiers. Never include a full battle reservation, profile or run in a log.
export function contestState(s, label, payload) {
  const summarize = run => {
    const entry = run.catchingContestByNode?.[s.nodeId];
    const score = entry?.settledResult;
    const p = score?.pendingBattle;
    const member = m => ({
      uid: tag(m.uid), species: m.speciesId, iv: tag(JSON.stringify(m.ivs)), shiny: !!m.shiny,
      hp: m.currentHp, status: m.status ?? '', moves: m.moves.map(move => [move.id, move.pp]),
      item: m.item ?? '', quiet: !!m.suppressEvoPrompt, ball: m.pokeball,
    });
    return {
      members: run.party.map(member), ashes: run.activeCharms.filter(key => key === 'charm_extra_life').length,
      fallen: run.fallenMons?.length ?? 0, fainted: run.stats.faintedCount ?? 0,
      scoreHash: tag(JSON.stringify(score)), entryHash: tag(JSON.stringify(entry)),
      capture: score?.caughtMon ? member(score.caughtMon) : null, applied: score?.awardApplied === true,
      pending: p ? { sameRun: p.runId === run.id, sameNode: p.nodeId === s.nodeId, candidate: tag(p.candidateId),
        version: p.version, party: p.party.map(member), heals: p.heals, heldItems: p.heldItems,
        fainted: p.faintedInBattle, charges: p.gimmickCharges, choice: p.choice.kind, replacing: tag(p.choice.uid) } : null,
    };
  };
  const state = snapshot(s, label, payload);
  const { extra, safari, hubStats } = database(s, false, (run, profile) => ({
    extra: summarize(run),
    safari: (profile.safariWildPool ?? []).map(m => ({
      uid: tag(m.uid), species: m.speciesId, iv: tag(JSON.stringify(m.ivs)), shiny: !!m.shiny,
    })),
    hubStats: { wins: profile.totalBattlesWon ?? 0, quests: profile.completedQuests?.length ?? 0,
      claims: profile.claimedQuests?.length ?? 0 },
  }));
  if (payload) assert.deepEqual(summarize(payload.run ?? payload.updatedRun), extra, 'HTTP contest differs from SQLite');
  const checkpoint = contestCheckpoint(s);
  (s.result.contests ??= {})[label] = { ...extra, safari, hubStats, checkpoint };
  s.save();
  return { ...state, ...s.result.contests[label] };
}

export function snapshot(s, label, data) {
  const state = stored(s,data);
  if (data) {
    const { hub, ...expected } = state;
    assert.deepEqual(runState(data.run ?? data.updatedRun), expected, 'HTTP run differs from SQLite: ' + label);
    if (data.profile) assert.deepEqual(profileState(data.profile), hub, 'HTTP profile differs from SQLite: ' + label);
  }
  s.result.snapshots[label] = state;
  s.save();
  return state;
}

export async function start(s, fixture) {
  s.result.checks = [];
  s.result.snapshots = {};
  await adoptStarter(s);
  let data = await embark(s);
  s.visitor = data.run.profileId;
  snapshot(s, 'embarked', data);
  if (!fixture) return data;
  if (s.archiveFirstRun) {
    // A signed backup of a fresh first run is restored later over the same
    // guest's second run. No mutable fixture was installed in the first run.
    s.result.firstEmbark = s.result.embark;
    await s.archiveFirstRun();
    data = await embark(s);
    assert.equal(data.run.profileId, s.visitor);
    assert.notEqual(s.result.firstEmbark.run, s.result.embark.run);
    snapshot(s, 'second-embark', data);
  }
  const node = data.run.nodes.find(n => data.selectableNodeIds.includes(n.id));
  assert(node);
  s.nodeId = node.id;
  const notes = database(s, true, (run, profile) => fixture(run, profile, run.nodes.find(n => n.id === node.id)));
  s.result.fixture = notes;
  snapshot(s, 'fixture');
  return reload(s, 'fixture-loaded');
}

export async function reload(s, label, navigate = () => s.page.reload({ waitUntil: 'domcontentloaded' }), checks = 0) {
  const before = stored(s);
  const offset = s.result.apiRequests.length;
  const data = await observe(s.page, 'runs/current', navigate, { visitor: s.visitor });
  if (data.run.status === 'ACTIVE' && data.run.victoryLap?.active) {
    await s.page.getByText(/冠军连战 · 第\s*\d+\s*战/).first().waitFor();
  } else if (data.run.status === 'ACTIVE') await map(s).waitFor();
  else await s.page.getByRole('heading', { name: /冒险结算|荣登名人堂|冠军连战终局/ }).waitFor();
  await nextFrame(s);
  const after = snapshot(s, label, data);
  assert.deepEqual(after, before, 'Reload changed saved state: ' + label);
  writesSince(s.result, offset, { business: [], checks });
  check(s, label, { status: after.status, active: after.active, selectable: data.selectableNodeIds, unchanged: true });
  await s.shot(label);
  return data;
}

// For a result-unknown retry, a local run alone cannot prove the profile was
// updated. Require the application's two GETs and check both against storage.
export async function reloadBoth(s, label, action, checks = 0) {
  let profile;
  const startAt = s.result.api.length;
  const current = await reload(s, label, async () => {
    const response = await observe(s.page, 'profile', action, { visitor: s.visitor });
    profile = profileState(response.profile);
  }, checks);
  assert.deepEqual(profile, stored(s).hub, 'Profile and SQLite differ after recovery');
  const requests = s.result.api.slice(startAt);
  for (const endpoint of ['profile', 'runs/current']) {
    assert.equal(requests.filter(r => r.action === endpoint && r.method === 'GET' && r.status === 200).length, 1);
  }
  const order = requests.filter(r => ['profile/action-check', 'profile', 'runs/current'].includes(r.action));
  assert.deepEqual(order.map(r => r.action), [...Array(checks).fill('profile/action-check'), 'profile', 'runs/current']);
  check(s, label + '-pair', { bothReadsMatched: true, checks, visitor: profile.visitor });
  return current;
}

export async function prepareEntry(s, data, label) {
  const nodeId = s.nodeId || data.run.activeNodeId;
  assert(nodeId && data.selectableNodeIds.includes(nodeId));
  const active = data.run.activeNodeId === nodeId;
  const hasResume = await resume(s).isVisible();
  if (active) {
    assert.deepEqual(data.selectableNodeIds, [nodeId]);
    check(s, label + '-prompt', { active, hasResume });
    if (!s.before) {
      assert(hasResume, 'No explicit continue button after interruption');
      const room = data.run.nodes.find(n => n.id === nodeId);
      const where = '第' + (data.run.stage + 1) + '关 · 第' + (room.depth + 1) + '层';
      await s.page.getByText(where, { exact: false }).first().waitFor();
      if (['ROUTE', 'WILD_DEN'].includes(room.roomType)) {
        const text = await s.page.locator('main').innerText();
        assert.match(text, /未结算的战斗需重打/);
        if (room.roomType === 'ROUTE') {
          const progress = data.run.routeProgressByNode?.[nodeId];
          assert.match(text, progress ? /已保存探索进度/ : /从路线入口继续/);
        }
        check(s, label + '-checkpoint', { room: room.roomType, hasInterruptionHint: true,
          steps: data.run.routeProgressByNode?.[nodeId]?.deckCursor ?? 0 });
      }
    }
  }
  if (!hasResume) {
    const nodes = s.page.locator('main button[style*="left:"][style*="top:"]');
    assert.equal(await nodes.count(), data.run.nodes.length);
    const index = data.run.nodes.findIndex(n => n.id === nodeId);
    assert(index >= 0);
    await s.tap(nodes.nth(index), label + '-select');
  }
  const choice = hasResume ? resume(s) : button(s.page, '进入');
  await choice.waitFor();
  await s.shot(label + '-confirm');
  return choice;
}

export async function enter(s, data, label) {
  bindRun(s,data.run);
  const nodeId = s.nodeId || data.run.activeNodeId;
  const choice = await prepareEntry(s, data, label);
  const response = await observe(s.page, 'runs/enter-node', () => s.tap(choice, label), { visitor: s.visitor, runId:data.run.id });
  assert.equal(response.node.id, nodeId);
  assert.equal(stored(s).active, nodeId);
  return response;
}

export async function roundTrip(s, label, verify) {
  const before = stored(s);
  const count = () => s.result.apiRequests.filter(a => a.action === 'runs/current' || a.method === 'POST').length;
  const writes = count();
  const initial = await verify();
  await s.shot(label + '-initial');
  await s.tap(nav(s, '城镇'), 'town');
  await nav(s, '城镇').and(s.page.locator('[aria-current="page"]')).waitFor();
  await s.shot(label + '-away');
  await s.tap(nav(s, '冒险'), 'return');
  await nav(s, '冒险').and(s.page.locator('[aria-current="page"]')).waitFor();
  const final = await verify();
  await s.shot(label + '-back');
  assert.deepEqual(final, initial);
  assert.deepEqual(stored(s), before);
  assert.equal(count(), writes, 'Unexpected write or current-run read across tabs');
  check(s, label, { tabState: initial, stable: true, requests: 0 });
}

export async function masterThrow(s) {
  await moves(s).first().waitFor();
  await s.tap(button(s.page, '道具'), 'open-bag');
  const ball = button(s.page, /大师球 必中/);
  await ball.waitFor();
  assert(await ball.isEnabled(), 'Master Ball blocked by the current encounter');
  await s.tap(ball, 'select-master');
  await s.tap(button(s.page, /再点确认投大师球/), 'throw-master');
  await finish(s).waitFor({ timeout: 16000 });
  assert(!(await finish(s).innerText()).includes('结算冒险'));
  await s.shot('capture-before-sync');
  if (!s.before) {
    const text = await s.page.locator('main').innerText();
    assert.match(text, /待确认|尚未保存|等待确认|确认后|尚未提交|未保存/);
    assert.doesNotMatch(text, /已入队|已录入原野区|已加入本局队伍|已送往原野区/);
    check(s, 'capture-preview', { pendingMessage: true, noPrematureClaim: true });
  }
}
