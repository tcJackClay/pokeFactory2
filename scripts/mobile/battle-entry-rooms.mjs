import assert from 'node:assert/strict';
import { tag } from './harness.mjs';
import { observe } from './baseline.mjs';
import { button, check, contestCheckpoint, enter, reload, snapshot, start, stored } from './run-recovery-state.mjs';
import { emptyParty } from './revive-outcome-fixtures.mjs';
import { open, select } from './battle-entry-care.mjs';
import { accept, cancel, confirmEntry, confirmLoss, counters, posts, result, warn } from './battle-entry-state.mjs';

async function preview(s, room) {
  const data = await start(s, emptyParty(room));
  const response = await open(s, data, 'preview');
  const trigger = button(s.page, '发起遭遇');
  const uid = tag(response.encounter.enemyTeam[0].uid);
  await cancel(s, trigger, 'preview-warning');
  assert(await button(s.page, '绕行').isEnabled());
  assert(await button(s.page, '整备').isEnabled());
  const again = await enter(s, await reload(s, 'preview-refresh'), 'preview-resume');
  assert.equal(tag(again.encounter.enemyTeam[0].uid), uid);
  check(s, 'preview-stable', { uid, bypass: true, prep: true });
  await confirmEntry(s, trigger, 'complete-node');
}

async function miniboss(s) {
  const data = await start(s, emptyParty('MINIBOSS'));
  const choice = await select(s, data, 'mini');
  await cancel(s, choice, 'mini-warning');
  assert(!stored(s).active);
  assert(await button(s.page, '整备').isEnabled());
  const { calls } = await warn(s, choice, 'mini-accept');
  const lock = await observe(s.page, 'runs/enter-node', () => accept(s));
  assert.equal(lock.node.id, s.nodeId);
  assert.equal(counters(s).active, s.nodeId);
  await result(s);
  assert.equal(posts(s), calls + 1);
  check(s, 'mini-entered', { lockedAfterConsent: true, calls: 1 });
  await confirmLoss(s, 'complete-node');
}

async function honey(s) {
  const data = await start(s, emptyParty('HONEY_TREE'));
  const first = await open(s, data, 'honey');
  assert(!first.honeyTree.usedPaidBait);
  const initial = stored(s);
  await s.tap(button(s.page, '方块'), 'bait');
  await s.tap(button(s.page, /^水(?:系)?$/), 'water');
  const paid = await observe(s.page, 'runs/honey-tree-bait', () => s.tap(button(s.page, /涂抹 ₽600/), 'pay-bait'));
  const locked = snapshot(s, 'paid', paid);
  assert.equal(locked.money, initial.money - 600);
  assert(locked.honey[0].paid);
  assert.deepEqual(locked.honey[0].bait, ['Water']);
  const icon = s.page.locator('main button.group.flex.flex-col').first();
  const row = button(s.page, '遭遇').last();
  await cancel(s, icon, 'honey-avatar');
  assert(await button(s.page, '整备').isEnabled());
  assert(await button(s.page, /离开/).isEnabled());
  const again = await enter(s, await reload(s, 'paid-refresh'), 'paid-again');
  assert.deepEqual(again.honeyTree.attractedMon, paid.attractedMon);
  await cancel(s, row, 'honey-row');
  await s.tap(button(s.page, '方块'), 'verify-paid');
  await s.page.getByText(/本树已完成精准涂抹/).waitFor();
  assert(await button(s.page, /^水(?:系)?$/).isDisabled());
  assert.deepEqual(stored(s), locked);
  await s.shot('bait-locked');
  await s.tap(button(s.page, '遭遇').first(), 'encounter-list');
  const charges = () => s.result.api.filter(r => r.action === 'runs/honey-tree-bait').length;
  assert.equal(charges(), 1);
  check(s, 'honey-stable', { charged: 600, writes: 1, sameTarget: true, canLeave: true, canPrep: true });
  await confirmEntry(s, row, 'complete-node', { followup: () => assert.equal(charges(), 1) });
}

async function contest(s) {
  const data = await start(s, (run, p, node) => {
    const note = emptyParty('CATCHING_CONTEST')(run, p, node);
    run.bag.balls['ultra-ball'] = 1;
    return { ...note, personalUltraBall: 1 };
  });
  const first = await open(s, data, 'contest');
  const saved = contestCheckpoint(s);
  assert.equal(saved.score, null);
  assert.equal(saved.candidates, tag(JSON.stringify(first.catchingContest)));
  assert.equal(first.catchingContest.contestBalls, 3);
  const icon = s.page.locator('main button.flex.flex-col.items-center.transition').first();
  const row = button(s.page, /挑战/).filter({ hasText: /Lv\./ }).first();
  await cancel(s, icon, 'contest-avatar');
  await cancel(s, row, 'contest-row');
  assert(await button(s.page, '整备').isEnabled());
  assert(await button(s.page, '离开').isEnabled());
  const again = await enter(s, await reload(s, 'contest-refresh'), 'contest-again');
  assert.deepEqual(contestCheckpoint(s), saved);
  assert.equal(tag(JSON.stringify(again.catchingContest)), saved.candidates);
  check(s, 'contest-stable', { ...saved, contestBalls: 3, personalUltraBall: 1, canLeave: true, canPrep: true });
  await confirmEntry(s, row, 'complete-node', { followup: () => {
    const judgment = s.result.api.filter(r => r.action === 'runs/catching-contest-submit');
    assert.equal(judgment.length, 0);
    assert.equal(counters(s).balls['ultra-ball'], 1);
    const report = s.result.checks.find(c => c.name === 'pending-result');
    assert(!/打分|评委|评分/.test(report.title));
    check(s, 'contest-lost', { judgments: 0, personalUltraBall: 1,
      contestStillStored: !!contestCheckpoint(s), noJudgmentPrompt: true });
  } });
}

async function hideout(s, boss) {
  const data = await start(s, (run, p, node) => {
    const note = emptyParty('TEAM_HIDEOUT')(run, p, node);
    if (boss) run.routeProgressByNode = { [node.id]: { clearedTrainerIds: ['hideout_grunt'] } };
    return { ...note, gruntPreviouslyDefeated: boss };
  });
  await open(s, data, 'hideout');
  const icon = button(s.page, boss ? /决战 ·/ : /1\. 前哨守卫/);
  const row = button(s.page, boss ? /决战$/ : /迎战$/);
  await cancel(s, icon, 'hideout-avatar');
  await cancel(s, row, 'hideout-row');
  assert(await button(s.page, '整备').isEnabled());
  if (boss) {
    assert(await button(s.page, /拾取/).isEnabled());
    assert.deepEqual(stored(s).progress[s.nodeId].clearedTrainerIds, ['hideout_grunt']);
  }
  check(s, 'hideout-available', { canPrep: true, supply: boss, priorGruntVictoryKept: boss });
  await confirmEntry(s, row, boss ? 'complete-node' : 'sync-route-step');
}

export const roomCases = {
  'entry-den': [360, s => preview(s, 'WILD_DEN')],
  'entry-legend': [390, s => preview(s, 'LEGENDARY')],
  'entry-mini': [390, miniboss],
  'entry-honey': [390, honey],
  'entry-contest': [360, contest],
  'entry-grunt': [390, s => hideout(s, false)],
  'entry-hideout': [390, s => hideout(s, true)],
};
