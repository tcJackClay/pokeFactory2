// C02 #20. Match the controlled controller probe's individuals and actions.
// The public Honey Tree path, unlike the in-memory trainer probe, uses a
// wild battle and a locked target. Only the initial checkpoint is provided.
import assert from 'node:assert/strict';
import { appliedReply, responseFor } from './observation.mjs';
import { createRogueMon } from '../../packages/battle-adapter/src/monFactory.ts';
import { tag } from './harness.mjs';
import { button, check, enter, finish, map, moves, reload, snapshot, start, stored } from './run-recovery-state.mjs';
import { emptyParty } from './revive-outcome-fixtures.mjs';
import { choose, frame, ready, switchInto } from './revive-outcome-battle.mjs';
import { available, counters, dialog, posts } from './battle-entry-state.mjs';

const label = { revive: '活力碎片', 'max-revive': '活力块', blessing: '复生祈祷' };
function setup(method) {
  return (run, profile, node) => {
    const notes = emptyParty('HONEY_TREE')(run, profile, node);
    const create = (uid, speciesId, customMoves) => createRogueMon({
      uid, speciesId, customMoves, level: 40, nature: 'Hardy', fixedIv: 19, rng: () => 0.2,
    });
    const lead = create('lead', 'pawmot', ['Revival Blessing', 'Spark']);
    const old = create('old', 'gastly', ['Memento']);
    const enemy = create('foe', 'magikarp', ['Splash']);
    assert.deepEqual([lead.maxHp, old.maxHp], [113, 81]);
    old.currentHp = 0;
    run.party = [lead, old];
    run.seed = 'C02-faint';
    run.stats.faintedCount = 1;
    run.stage = run.badges = 3;
    run.levelCap = run.softLevelCap = 40;
    run.levelOffset = 0;
    if (method !== 'blessing') run.bag.heals[method] = 1;
    run.honeyTreeEncounterByNode = { [node.id]: { mon: enemy, baitTypes: [], usedPaidBait: false } };
    return { ...notes, seed: run.seed, method, stage: run.stage, level: 40, fixedIv: 19, nature: 'Hardy',
      battleSeed: run.seed + '-' + node.id + '-honey-magikarp', origin: 'controlled wild Honey Tree, Magikarp with Splash',
      allDown: false, previousFaints: 1, prior: 'Gastly 0/81 with Memento', lead: 'Pawmot 113/113 with Revival Blessing and Spark',
      revives: Number(method !== 'blessing') };
  };
}

const bench = s => s.page.locator('button:enabled').filter({ hasText: '鬼斯' });
const bagCounts = bag => [bag.heals.revive ?? 0, bag.heals['max-revive'] ?? 0];
async function revive(s, method) {
  if (method === 'blessing') {
    await choose(s, label[method], 'blessing');
    await s.page.getByText(/复生祈祷.*请选择一位濒死队友/).waitFor();
    const candidate = bench(s).filter({ hasText: '可复活' });
    assert.equal(await candidate.count(), 1);
    await frame(s, 'revival-target');
    await s.tap(candidate, 'revive-bench');
  } else {
    await s.tap(button(s.page, '道具'), 'open-bag');
    await s.tap(button(s.page, /恢复药/), 'heals');
    const item = button(s.page, new RegExp(label[method])).and(s.page.locator(':enabled'));
    await item.scrollIntoViewIfNeeded();
    await s.shot('available-item');
    await s.tap(item, 'revive-bench');
  }
  await available(s).waitFor();
  const healed = await frame(s, 'revive-action');
  assert(healed.lines.some(line => line.includes(label[method])));
  await s.tap(button(s.page, '宝可梦'), 'party-after-revive');
  const hp = method === 'max-revive' ? '81/81' : '40/81';
  const target = bench(s).filter({ hasText: hp });
  await target.waitFor();
  check(s, 'live-bench', { hp, method, card: (await target.innerText()).split('\n') });
  await s.shot('bench-hp');
  await s.tap(target, 'switch-into-revived');
  await available(s).waitFor();
  await moves(s).filter({ hasText: '临别礼物' }).waitFor();
  await frame(s, 'revived-active');
}

async function priorFaint(s, method) {
  const data = await start(s, setup(method));
  const initial = counters(s, 'before-node', data.run);
  assert.deepEqual([initial.totalFainted, initial.down], [1, 1]);
  const room = await enter(s, data, 'saved-honey');
  assert.equal(room.honeyTree.attractedMon.speciesId, 'magikarp');
  const before = snapshot(s, 'locked');
  const prior = counters(s, 'before-battle');
  const calls = posts(s);
  await s.tap(button(s.page, '遭遇').last(), 'start-battle');
  await ready(s);
  assert(!await dialog(s).isVisible());
  await revive(s, method);
  await choose(s, '临别礼物', 'memento');
  await switchInto(s, '巴布土拨', 'after-memento', '113/113');
  const back = await frame(s, 'switch-back');
  assert.equal(back.lines.filter(line => /我方 鬼斯 倒下/.test(line)).length, 1);
  assert(back.lines.some(line => /鬼斯.*临别礼物/.test(line)));
  assert.deepEqual(counters(s), prior);
  await choose(s, '电光', 'finish');
  await finish(s).waitFor();
  await s.page.getByRole('heading', { name: '战斗胜利！' }).waitFor();
  const pending = await frame(s, 'pending');
  await s.page.waitForTimeout(1000);
  const stable = await frame(s, 'stable');
  assert.deepEqual(stable.lines, pending.lines);
  assert.equal(stable.lines.filter(line => /我方 .*倒下/.test(line)).length, 1);
  assert(!stable.moves && !stable.forced && stable.terminal);
  assert.equal(posts(s), calls);
  assert.deepEqual(stored(s), before);
  assert.deepEqual(counters(s, 'before-submit'), prior);
  const [response] = await Promise.all([
    s.page.waitForResponse(responseFor(s, 'runs/complete-node')),
    s.tap(finish(s), 'submit-once'),
  ]);
  const body = response.request().postDataJSON();
  const receipt = await appliedReply(response);
  const sent = body.party.map(m => ({ uid: tag(m.uid), hp: m.currentHp, pp: m.moves.map(x => [x.id, x.pp]) }));
  check(s, 'submission', { endpoint: 'complete-node', outcome: body.outcome, status: response.status(),
    memberEvents: 1, faintedInBattle: body.faintedInBattle, money: body.moneyDelta, party: sent,
    revives: bagCounts(body.bag), released: receipt.releasedMons?.length ?? 0 });
  assert.equal(response.status(), 200);
  const after = counters(s, 'server-and-db', receipt.run);
  const saved = snapshot(s, 'saved-result', receipt);
  const delta = after.totalFainted - prior.totalFainted;
  check(s, 'count-check', { priorDown: 1, expectedNew: 1, reported: body.faintedInBattle, serverBefore: prior.totalFainted,
    serverAfter: after.totalFainted, serverDelta: delta, deltaOk: delta === 1 });
  assert.equal(body.outcome, 'WIN');
  assert.equal(after.status, 'ACTIVE');
  assert.equal(saved.won, before.won + 1);
  assert.equal(saved.money, before.money + body.moneyDelta);
  assert.equal(saved.badges, before.badges);
  assert.equal(receipt.releasedMons?.length ?? 0, 0);
  assert.deepEqual(after.revives, [0, 0]);
  assert.deepEqual(bagCounts(body.bag), after.revives);
  assert.deepEqual(after.balls, prior.balls);
  assert.equal(saved.party.length, 2);
  for (const mon of before.party) {
    const reported = sent.find(m => m.uid === mon.uid);
    const current = saved.party.find(m => m.uid === mon.uid);
    assert(reported && current);
    assert.equal(reported.hp, current.hp);
    assert.equal(current.hp, mon.hp);
    assert.deepEqual(reported.pp, current.moves);
    const costs = { revivalblessing: Number(method === 'blessing'), memento: 1, spark: 1 };
    assert.deepEqual(reported.pp, mon.moves.map(([id, pp]) => [id, pp - costs[id]]));
  }
  await map(s).waitFor();
  await s.shot('saved-result');
  const restored = await reload(s, 'after-final-refresh');
  assert.deepEqual(counters(s, 'refreshed-counters', restored.run), after);
  assert.deepEqual(stored(s), saved);
  assert.equal(posts(s), calls + 1);
  check(s, 'once', { sameRun: prior.run === after.run, writes: posts(s) - calls, totalsMatchDb: true, status: after.status });
  assert.equal(body.faintedInBattle, 1, 'The revived member must count after its new faint');
  assert.equal(delta, 1, 'The server must retain a real faint invisible in the before/after HP');
}

export const midCases = {
  'entry-mid-revive': [360, s => priorFaint(s, 'revive')],
  'entry-mid-max-revive': [390, s => priorFaint(s, 'max-revive')],
  'entry-mid-blessing': [390, s => priorFaint(s, 'blessing')],
};
