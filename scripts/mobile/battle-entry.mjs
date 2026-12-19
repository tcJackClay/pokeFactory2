// node --import tsx scripts/mobile/battle-entry.mjs --video --build=<frozen id>
// --list never launches a browser. --only=entry-boss,entry-trainer,entry-chain
import assert from 'node:assert/strict';
import { withMobileLab, runScenario } from './harness.mjs';
import { appliedReply, responseFor } from './observation.mjs';
import { button, check, enter, grass, nextFrame, reload, snapshot, start, stored } from './run-recovery-state.mjs';
import { emptyParty } from './revive-outcome-fixtures.mjs';
import { legalWin } from './revive-outcome-battle.mjs';
import { createRogueMon } from '../../packages/battle-adapter/src/monFactory.ts';
import { launchBoss } from './revive-outcome-battle.mjs';
import { available, submit } from './battle-entry-state.mjs';
import { careCases } from './battle-entry-care.mjs';
import { roomCases } from './battle-entry-rooms.mjs';
import { pickupThenTrainer, routeCases } from './battle-entry-route.mjs';
import { specialCases } from './battle-entry-special.mjs';
import { midCases } from './battle-entry-mid.mjs';
import { loadCases } from './battle-entry-load.mjs';
import { accept, cancel, confirmEntry, confirmLoss, counters, dialog, pending, posts, result, warn }
  from './battle-entry-state.mjs';

async function leading(s, room) {
  const launch = () => button(s.page, room === 'BOSS' ? /开始 Boss 战/ : '迎战');
  const data = await start(s, emptyParty(room));
  counters(s, 'initial', data.run);
  await enter(s, data, 'first');
  if (room === 'ROUTE') {
    const pickup = await pickupThenTrainer(s);
    assert.equal(pickup.run.bag.heals.potion, s.result.snapshots.fixture.bag.heals.potion + 2);
  }
  await launch().waitFor();
  await s.shot('arrival');
  await cancel(s, launch, 'entry-warning');
  if (room === 'BOSS') {
    // Reload while consent is pending, then reload during unsubmitted defeat.
    await warn(s, launch, 'before-close');
    const loaded = await reload(s, 'reopen-locked');
    assert(!await dialog(s).isVisible());
    await enter(s, loaded, 'resume');
    await cancel(s, launch, 'cancel-after-reopen', { how: 'escape' });
    const { before, calls } = await warn(s, launch, 'before-unsaved');
    await accept(s);
    await result(s, 'unsubmitted');
    assert.deepEqual(stored(s), before);
    assert.equal(posts(s), calls);
    await enter(s, await reload(s, 'pending-reload'), 'reenter-locked');
    assert(!await pending(s).isVisible());
    await cancel(s, launch, 'cancel-post-reload', { how: 'close' });
  }
  await confirmEntry(s, launch, room === 'BOSS' ? 'complete-node' : 'sync-route-step');
}

// The first battle is a real double KO WON with one member, no extra life or
// revives. This intentionally keeps that same run and never writes a new fixture.
async function consecutive(s) {
  const next = await legalWin(s, false);
  const first = s.result.checks.find(c => c.name === 'receipt');
  const after = counters(s, 'first-refreshed', next.run);
  check(s, 'first-count', { priorDown: 0, expectedNew: 1, reported: first.faintedInBattle,
    serverBefore: 0, serverAfter: first.fainted, serverDelta: first.fainted, deltaOk: first.fainted === 1 });
  assert.equal(after.totalFainted, 1);
  assert.equal(after.down, 1);
  const choices = next.run.nodes.filter(n => next.selectableNodeIds.includes(n.id));
  assert(choices.length && choices.every(n => n.roomType === 'ROUTE' && n.subType === 'CALM'));
  s.nodeId = choices[0].id;
  await enter(s, next, 'next-stage');
  for (let i = 1; i <= 12; i++) {
    const calls = posts(s), before = stored(s);
    const replies = [];
    const matches = responseFor(s, 'runs/sync-route-step');
    const collect = res => { if (matches(res)) replies.push(res); };
    s.page.on('response', collect);
    try {
      await s.tap(grass(s), 'search-' + i, { animated: true });
      await s.page.waitForTimeout(620);
    } finally { s.page.off('response', collect); }
    assert.equal(replies.length, posts(s) - calls);
    assert(replies.length <= 1);
    if (await dialog(s).isVisible()) {
      assert.equal(posts(s), calls);
      assert.deepEqual(stored(s), before);
      const warning = await dialog(s).innerText();
      assert.match(warning, /立即战败/);
      assert.doesNotMatch(warning, /复活队员|护士/);
      await s.shot('second-warning');
      await s.tap(button(dialog(s), '返回'), 'cancel-second');
      await grass(s).waitFor();
      assert.deepEqual(stored(s), before);
      await confirmEntry(s, () => grass(s), 'sync-route-step', { animated: true });
      return;
    }
    if (await button(s.page, '迎战').isVisible()) {
      await cancel(s, button(s.page, '迎战'), 'second-trainer');
      await confirmEntry(s, button(s.page, '迎战'), 'sync-route-step');
      return;
    }
    await grass(s).waitFor();
    await nextFrame(s);
    assert.equal(replies.length, 1);
    const collected = await appliedReply(replies[0]);
    snapshot(s, 'pickup-' + i, collected);
    check(s, 'confirmed-chain-pickup', { ordinal: i, status: replies[0].status(), accepted: true });
  }
  assert.fail('No second encounter');
}

async function scoredChain(s) {
  await consecutive(s);
  const score = s.result.checks.find(c => c.name === 'score-visible');
  const after = s.result.checks.find(c => c.name === 'refreshed-counters');
  assert.deepEqual([score.fainted, score.penalty, score.baseTotal, score.totalMult, score.score],
    [1, -500, 620, 0.6375, 395]);
  assert.deepEqual([after.settlement.amount, after.settlement.supplies], [1100, 1]);
}

async function partial(s, room) {
  const data = await start(s, (run, profile, node) => {
    const note = emptyParty(room)(run, profile, node);
    run.stats.faintedCount = 1;
    const live = createRogueMon({ uid: 'c02-new', speciesId: 'gastly', ability: 'Levitate',
      customMoves: ['Memento'], level: 5, nature: 'Hardy', fixedIv: 19, rng: () => 0.2 });
    live.currentHp = 1;
    run.party.push(live);
    return { ...note, allDown: false, firstFaintedPreviously: true, livingReserve: 'Gastly 1 HP Memento' };
  });
  const first = counters(s, 'initial', data.run);
  assert.equal(first.down, 1);
  assert.equal(first.totalFainted, 1);
  await enter(s, data, 'partial');
  if (room === 'BOSS') await launchBoss(s);
  else {
    await pickupThenTrainer(s);
    await s.tap(button(s.page, '迎战'), 'accept-trainer');
  }
  await available(s).waitFor();
  assert(!await dialog(s).isVisible());
  await s.tap(button(s.page, '跳过战斗动画'), 'public-skip');
  await s.shot('reserve-alive');
  await s.tap(available(s), 'last-action');
  await s.tap(button(s.page, '出招'), 'commit-action');
  await submit(s).waitFor();
  const lines = (await s.page.getByRole('tabpanel', { name: '战报' }).innerText()).split('\n');
  assert.equal(lines.filter(l => /我方 .*倒下/.test(l)).length, 1);
  check(s, 'one-new-faint', { lines });
  await s.shot('one-new-faint');
  await confirmLoss(s, room === 'BOSS' ? 'complete-node' : 'sync-route-step', 1);
  const score = s.result.checks.find(c => c.name === 'score-visible');
  assert.deepEqual([score.fainted, score.penalty, score.score], [2, -1000, 100]);
}

const cases = {
  ...careCases,
  ...roomCases,
  ...routeCases,
  ...specialCases,
  'entry-boss': [390, s => leading(s, 'BOSS')],
  'entry-trainer': [360, s => leading(s, 'ROUTE')],
  'entry-chain': [390, scoredChain],
  'entry-partial-node': [390, s => partial(s, 'BOSS')],
  'entry-partial-route': [360, s => partial(s, 'ROUTE')],
  ...midCases,
  ...loadCases,
};
const args = process.argv.slice(2);
const filter = args.find(a => a.startsWith('--only='))?.slice(7);
const selected = filter ? filter.split(',') : Object.keys(cases);
assert(selected.every(k => Object.hasOwn(cases, k)), 'Unknown case');
if (args.includes('--list')) console.log(selected.join('\n'));
else await withMobileLab({ smoke: args.includes('--smoke') }, async lab => {
  const expected = args.find(a => a.startsWith('--build='))?.slice(8);
  if (expected) assert.equal(lab.build.id, expected, 'Wrong build');
  console.log('Build', lab.build.id, lab.build.version);
  for (const name of selected) {
    const [width, run] = cases[name];
    const viewport = { width, height: width === 360 ? 640 : 844 };
    try {
      await runScenario(lab, { task: 'C02', name, controlled: true, viewport, video: args.includes('--video') }, async s => {
        await run(s);
        assert.equal(s.result.api.filter(a => a.action === 'auth/guest').length, 1);
        assert(s.result.api.every(a => a.status < 400 && a.action !== 'runs/abandon'));
        if (name === 'entry-lap-chunk') {
          // Only this scenario injects a failed asset. It separately classifies
          // the exact expected console fingerprints and rejects every other error.
          assert.equal(s.result.errors.length, s.confirmedControlledErrors);
        } else assert.deepEqual(s.result.errors, []);
      });
    } catch (e) {
      const lines = e.stack?.match(/(?:battle-entry|revive-outcome|observation|baseline)[\w-]*\.mjs:\d+:\d+/g);
      console.error(name, e.name, lines?.slice(0,3));
      process.exitCode = 1;
    }
  }
});
