// B02 V7–V8. Keep the original 18 V1–V6 scenarios separately reproducible.
// node scripts/mobile/run-recovery-extended.mjs --list
// node scripts/mobile/run-recovery-extended.mjs --build=<frozen id> [--only=a,b]
import assert from 'node:assert/strict';
import { apiRoute, expectedProtocol, matchesApi, responseFor } from './observation.mjs';
import { assertBlocked, competingWrite } from './run-recovery-check.mjs';
import { getBuildInfo, runScenario, withMobileLab } from './harness.mjs';
import { observe } from './baseline.mjs';
import { button, check, enter, finish, grass, map, masterThrow, moves, prepareEntry, reload, snapshot,
  start, stored } from './run-recovery-state.mjs';
import { fixedRoute } from './run-recovery-battle.mjs';
import { complete, errorScreen, intercept, recover, reread, sibling } from './run-recovery-network.mjs';

const small = { width: 360, height: 640 };
const normal = { width: 390, height: 844 };
const mutations = {
  'missing-ground': d => { delete d.routeExplore.groundItems; },
  'null-wild': d => { d.routeExplore.wildSpots = [null]; },
  'null-trainer': d => { d.routeExplore.trainerSpots = [null]; },
  'cross-room': d => { d.encounter = { enemyTeam: [] }; },
  'wrong-room': d => { d.roomType = 'WILD_DEN'; },
  'wrong-run': (d, data) => { d.updatedRun = { ...(d.updatedRun ?? data.run), id: 'other-local-run', activeNodeId: d.node.id }; },
};

async function fragments(s) {
  let data = await start(s, (run, _p, node) => fixedRoute(run, node, 'trainer'));
  const opening = snapshot(s, 'begin');
  const attempts = [];
  s.page.on('request', req => {
    if (new URL(req.url()).origin === s.origin && req.method() === 'POST' &&
        apiRoute(req.url(), req.method()).protocol !== 'check') attempts.push(s.at());
  });
  await intercept(s, 'current', 'hint', () => s.page.reload({ waitUntil: 'domcontentloaded' }), {
    corrupt: d => { d.run.nodes[0].routeTypeHint = 42; },
    after: async () => {
      await reread(s).waitFor();
      await s.page.getByText(/无法确认冒险记录/).waitFor();
      assert.equal(await button(s.page, /出发冒险|领取搭档|继续/).count(), 0);
      await s.shot('bad-hint');
    },
  });
  data = await recover(s, 'hint');
  assert.deepEqual(stored(s), opening);
  assert.equal(attempts.length, 0);
  for (const [name, mutate] of Object.entries(mutations)) {
    const action = await prepareEntry(s, data, name);
    const before = attempts.length;
    const first = await intercept(s, 'enter-node', name, () => s.tap(action, name + '-enter'), {
      corrupt: d => mutate(d, data), after: () => errorScreen(s, name),
    });
    assert.equal(first.node.id, s.nodeId);
    assert.deepEqual(stored(s), { ...opening, active: s.nodeId });
    data = await recover(s, name);
    assert.equal(attempts.length, before + 1);
    assert.equal(data.run.activeNodeId, s.nodeId);
  }
  await enter(s, data, 'valid-entry');
  await grass(s).waitFor();
  const collected = await intercept(s, 'sync-route-step', 'bad-claim-list',
    () => s.tap(grass(s), 'take-potion', { animated: true }), {
      corrupt: d => { d.run.routeProgressByNode[s.nodeId].claimedItemIds = [null]; },
      after: () => errorScreen(s, 'bad-claim-list'),
    });
  const loot = snapshot(s, 'loot', collected);
  assert.deepEqual(loot.progress[s.nodeId].claimedItemIds, ['ground_heal_1']);
  assert.equal(loot.bag.heals.potion, opening.bag.heals.potion + 2);
  const current = await recover(s, 'loot');
  await enter(s, current, 'after-loot');
  await grass(s).waitFor();
  assert.deepEqual(stored(s), loot);
  const closed = await intercept(s, complete, 'bad-release',
    () => s.tap(button(s.page, /^离开/), 'leave-after-loot'), {
      corrupt: d => { d.releasedMons = [null]; }, after: () => errorScreen(s, 'bad-release'),
    });
  const paid = snapshot(s, 'closed', closed);
  assert.deepEqual(paid.completed, [s.nodeId]);
  assert.equal(paid.rooms, opening.rooms + 1);
  assert.deepEqual(paid.bag, loot.bag);
  const restored = await recover(s, 'completed');
  assert(!restored.selectableNodeIds.includes(s.nodeId) && restored.selectableNodeIds.length > 0);
  assert.deepEqual(stored(s), paid);
  assert.equal(attempts.length, Object.keys(mutations).length + 4);
  check(s, 'controlled-broken-200', { entries: Object.keys(mutations), writes: attempts.length, lootKeptOnce: true });
}

async function den(s, data, label) {
  await enter(s, data, label);
  // '进入' and '发起遭遇' share a touch point. Make a separate deliberate
  // choice beyond the 350 ms repeat window, without auto-tapping a second time.
  const challenge = button(s.page, '发起遭遇');
  await challenge.waitFor();
  const offset = s.result.apiRequests.length;
  const since = s.at();
  await s.page.waitForTimeout(400);
  const interval = s.at() - since;
  assert(interval >= 350 && await challenge.isEnabled());
  await s.tap(challenge, label + '-battle');
  const posts = s.result.apiRequests.slice(offset).filter(r => r.method === 'POST').length;
  assert.equal(posts, 0);
  check(s, label + '-separate-choice', { interval, posts });
  await moves(s).first().waitFor();
  assert.equal(await s.page.getByRole('alert').count(), 0, 'Old rejection leaked into new battle');
  await s.shot(label + '-turn');
}

async function denial(s, mode) {
  const data = await start(s, (run, _p, node) => {
    Object.assign(node, { roomType: 'WILD_DEN', subType: undefined });
    run.bag.balls['master-ball'] = 1;
    return ['isolated WILD_DEN', 'one Master Ball'];
  });
  await den(s, data, 'den');
  await masterThrow(s);
  const baseline = snapshot(s, 'uncommitted');
  const action = finish(s);
  const posts = [];
  s.page.on('request', r => {
    if (matchesApi(r, s, 'runs/complete-node')) posts.push(s.at());
  });
  let expected = baseline, localBlock = false;
  if (mode === 'already') {
    // Two real views of one temporary save. The first tab keeps its live result,
    // the second gets to the server first. Never edit the authoritative result.
    const { other, data: fresh } = await sibling(s, 'other-map');
    try {
      await den(other, fresh, 'other-den');
      await masterThrow(other);
      const paid = await observe(other.page, 'runs/complete-node', () => other.tap(finish(other), 'other-settle'));
      await map(other).waitFor();
      expected = snapshot(s, 'other-confirmed', paid);
      assert.equal(expected.caught, baseline.caught + 1);
      assert.equal(expected.bag.balls['master-ball'], 0);
      await other.shot('other-settled');
    } finally {
      await other.page.close();
      await s.page.bringToFront();
    }
    if (expectedProtocol(s.page, 'runs/complete-node') === 'once') {
      const result = await competingWrite(s,'runs/complete-node',action,'stale-finish');
      localBlock = result.reason === 'LOCAL_REVIEW';
      await s.shot('stale-result');
      check(s, 'already-complete', { status: result.status, code: result.reason, otherTabFirst: true });
    } else {
      const [response] = await Promise.all([
        s.page.waitForResponse(responseFor(s, 'runs/complete-node')), s.tap(action, 'stale-finish'),
      ]);
      assert.equal(response.status(), 400);
      const reason = (await response.json()).error;
      assert.equal(reason, '该节点已结算完成，无法重复领取奖励');
      await errorScreen(s, 'real-400', reason);
      check(s, 'already-complete', { status: 400, reason, otherTabFirst: true });
    }
  } else if (mode === 'lost') {
    const paid = await intercept(s, complete, 'den-lost', () => s.tap(action, 'settle-lost'), {
      lose: true, after: () => errorScreen(s, 'den-lost'),
    });
    expected = snapshot(s, 'settled-unseen', paid);
    assert.equal(expected.caught, baseline.caught + 1);
    assert.equal(expected.hub.safariCount, baseline.hub.safariCount + 1);
  } else {
    const refusal = { status: Number(mode), error: '测试拒绝 ' + mode + '，请核对当前节点。' };
    await intercept(s, complete, 'den-' + mode, () => s.tap(action, 'synthetic-refusal'), {
      refusal, after: () => errorScreen(s, 'den-' + mode, refusal.error),
    });
    check(s, 'controlled-refusal', { ...refusal, forwarded: false });
  }
  assert.deepEqual(stored(s), expected);
  if (expectedProtocol(s.page, 'runs/complete-node') === 'once') await assertBlocked(action);
  else assert(!await action.isVisible());
  const current = await recover(s, 'den');
  assert.deepEqual(stored(s), expected);
  if (expected.active) {
    await den(s, current, 'new-battle');
    assert(!await reread(s).isVisible());
    assert.deepEqual(stored(s), baseline);
  } else {
    assert.deepEqual(expected.completed, [s.nodeId]);
    assert.equal(expected.rooms, baseline.rooms + 1);
    assert(!current.selectableNodeIds.includes(s.nodeId));
  }
  assert.equal(posts.length, localBlock ? 0 : 1);
  check(s, 'den-recheck', { mode, posts, localBlock, newBattleClean: Boolean(expected.active), authoritative: true });
}

async function surrender(s, mode) {
  await start(s, (run, _profile) => {
    // Only the opening state is controlled. No historical player is queried.
    const enemy = { ...structuredClone(run.party[0]), uid: 'controlled-lap-opponent' };
    Object.assign(run, { stage: 12, levelCap: 100, softLevelCap: 100, difficulty: 'AVERAGE',
      victoryLap: { active: true, streak: 0, cycle: 1, difficulty: 'AVERAGE', defeatedHistory: [],
        defeatedChampionIds: [], currentOpponent: { matchNumber: 1, score: 0, isSelfMirror: true,
          championId: 'controlled-local', nickname: '本机镜像', partySpeciesIds: [enemy.speciesId],
          enemyTeam: [enemy], equippedBadgeIds: [] } } });
    return ['controlled lap opener', 'one temporary mirror, no Hall of Fame player'];
  });
  const baseline = snapshot(s, 'before-exit');
  await button(s.page, '退出').waitFor({ timeout: 16000 });
  await s.tap(button(s.page, '退出'), 'lap-exit');
  await button(s.page, '确认退出').waitFor();
  await s.shot('confirm-exit');
  const reason = mode === '409' ? '受控测试，连战进度有变。' : null;
  await intercept(s, 'victory-lap/report', 'exit-' + mode,
    () => s.tap(button(s.page, '确认退出'), 'confirm-exit'), {
      ...(reason ? { refusal: { status: 409, error: reason } } : { lose: true }),
      after: () => errorScreen(s, 'exit-' + mode, reason),
    });
  const state = snapshot(s, 'after-exit-attempt');
  if (reason) assert.deepEqual(state, baseline);
  else assert(!state.lap && state.status !== 'ACTIVE');
  await recover(s, 'exit');
  if (reason) {
    await button(s.page, '退出').waitFor({ timeout: 16000 });
    assert.equal(await s.page.getByRole('alert').count(), 0);
  }
  assert.deepEqual(stored(s), state);
  assert.equal(s.result.api.filter(r => r.action === 'runs/victory-lap/report').length, reason ? 1 : 0);
  check(s, 'surrender', { mode, settled: !reason, intentionalTap: 1 });
}

const cases = [
  ['fragments', normal, fragments],
  ...['already', '409', '422', 'lost'].map(m => ['den-' + m, small, s => denial(s, m)]),
  ...['409', 'lost'].map(m => ['surrender-' + m, small, s => surrender(s, m)]),
];
const args = process.argv.slice(2);
const names = args.find(a => a.startsWith('--only='))?.slice(7).split(',');
const build = args.find(a => a.startsWith('--build='))?.slice(8);
assert(args.every(a => a === '--list' || a === '--continue' || a.startsWith('--only=') || a.startsWith('--build=')));
assert(!names || names.every(key => cases.some(([name]) => key === name)));
const todo = cases.filter(([name]) => !names || names.includes(name));
async function main() {
  if (args.includes('--list')) return console.log(todo.map(([name]) => name).join('\n'));
  assert(/^[a-f0-9]{8}-[a-f0-9]{12}$/.test(build), 'Supply the approved --build=<id>');
  assert.equal(getBuildInfo().id, build, 'Frozen build changed before startup');
  await withMobileLab({}, async lab => {
    assert.equal(lab.build.id, build);
    for (const [name, viewport, exercise] of todo) {
      try {
        await runScenario(lab, { task: 'B02', name, viewport, controlled: true }, async s => {
          await exercise(s);
          assert.equal(s.result.errors.length, 0);
        });
      } catch (error) {
        if (!args.includes('--continue')) throw error;
        assert.deepEqual(getBuildInfo(), lab.build, 'Unexpected change during failure');
        report(error);
      }
    }
  });
}
function report(e) {
  console.error(e.name, e.stack?.match(/(?:contest|run-recovery|observation|baseline)[\w-]*\.mjs:\d+:\d+/g));
  process.exitCode = 1;
}
main().catch(report);
