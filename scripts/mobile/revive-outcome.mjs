// C02 issue 10. From the worktree root:
// node --import tsx scripts/mobile/revive-outcome.mjs --list
// node --import tsx scripts/mobile/revive-outcome.mjs --video [--only=revive-orb]
// No live user data. Each scenario uses a fresh, local disposable guest.
import assert from 'node:assert/strict';
import { runScenario, withMobileLab, tag } from './harness.mjs';
import { observe } from './baseline.mjs';
import { button, check, enter, finish, map, moves, resume, grass, nextFrame, snapshot, stored,
  start, reload } from './run-recovery-state.mjs';
import { fixedRoute } from './run-recovery-battle.mjs';
import { emptyParty } from './revive-outcome-fixtures.mjs';
import { launchBoss, repeated, legalWin } from './revive-outcome-battle.mjs';

async function confirmVoluntaryExit(s, irreversible) {
  const before = stored(s);
  await s.tap(map(s), 'show-abandon');
  const warning = s.page.getByText(/清空.*放弃本局战败结算/);
  await warning.waitFor();
  await s.shot('leave-warning');
  await s.tap(button(s.page, '继续冒险'), 'cancel-leave');
  await warning.waitFor({ state: 'hidden' });
  assert.deepEqual(stored(s), before);
  assert(!s.result.api.some(r => r.action === 'runs/abandon'));
  check(s, 'leave-warning', { cancellationUnchanged: true });
  if (!irreversible) return;
  // Only our own isolated, disposable fixture. No abandonment outside this case.
  assert(s.result.controlled && s.result.fixture && before.party.every(m => m.hp === 0));
  await s.tap(map(s), 'show-abandon-again');
  const response = await observe(s.page, 'runs/abandon', () => s.tap(button(s.page, '确认放弃'), 'confirm-abandon'));
  assert(response.ok && tag(response.profile.id) === s.result.guest);
  await button(s.page, /出发冒险/).waitFor();
  const current = await observe(s.page, /^\/api\/runs\/current\//, () => s.page.reload({ waitUntil: 'domcontentloaded' }));
  assert(!current.run);
  await button(s.page, /出发冒险/).waitFor();
  await s.shot('after-voluntary-exit');
  assert.equal(s.result.api.filter(r => r.action === 'runs/abandon').length, 1);
  check(s, 'voluntary-exit', { writes: 1, returnedToPrep: true, run: null });
}

async function recoverAfterWin(s, stock) {
  const next = await legalWin(s, stock);
  const before = stored(s);
  await s.tap(button(s.page, '整备'), 'open-prep');
  await s.tap(s.page.getByRole('tab', { name: /药品/ }), 'medicine-tab');
  const medicine = s.page.getByText('活力碎片', { exact: true });
  await nextFrame(s);
  await s.shot('next-inventory');
  if (!stock) {
    assert(!await medicine.isVisible());
    assert.equal(before.bag.heals.revive ?? 0, 0);
    assert.equal(before.bag.heals['max-revive'] ?? 0, 0);
    await s.tap(button(s.page, '关闭').last(), 'close-prep');
    await confirmVoluntaryExit(s, true);
    return;
  }
  const row = medicine.locator('xpath=ancestor::div[button][1]');
  const applied = await observe(s.page, 'runs/use-heal', () => s.tap(button(row, '使用'), 'field-revive'));
  const after = snapshot(s, 'field-healed', applied);
  assert.equal(after.party[0].uid, before.party[0].uid);
  assert.equal(after.party[0].hp, Math.floor(after.caps[0].hp / 2));
  assert.equal(after.bag.heals.revive, 0);
  assert.equal(after.money, before.money);
  assert.equal(after.badges, 1);
  await s.shot('after-field-revive');
  const restored = await reload(s, 'field-refresh');
  assert.deepEqual(restored.selectableNodeIds, next.selectableNodeIds);
  const route = restored.run.nodes.find(n => restored.selectableNodeIds.includes(n.id) && n.roomType === 'ROUTE');
  assert(route);
  s.nodeId = route.id;
  await enter(s, restored, 'next-route');
  await grass(s).waitFor();
  await s.shot('next-route');
  check(s, 'legitimate-field-revive', { hp: after.party[0].hp, noBonus: true, newNode: route.id });
}

async function nurse(s) {
  const started = await start(s, emptyParty('RESTSTOP'));
  const response = await enter(s, started, 'daycare');
  await s.page.getByRole('heading', { name: /培育屋/ }).waitFor();
  const healed = snapshot(s, 'daycare-healed', response);
  assert(response.reststopAutoHealed);
  assert.equal(healed.party[0].hp, healed.caps[0].hp);
  assert.equal(healed.money, s.result.snapshots.fixture.money);
  assert.equal(healed.bag.heals.revive, 0);
  await s.shot('daycare-healed');
  const repeat = await enter(s, await reload(s, 'daycare-refresh'), 'daycare-repeat');
  assert(!repeat.reststopAutoHealed);
  assert.deepEqual(snapshot(s, 'daycare-reentered', repeat), healed);
  check(s, 'daycare', { actualFullHeal: true, extraCost: 0, saved: true });
}

// Exposes a genuine risk when a completely fainted party can still enter a
// trainer fight. Capture both the in-battle dead end and the reload escape.
async function unfit(s, room) {
  const data = await start(s, (run, p, node) => {
    const note = emptyParty(room)(run, p, node);
    if (room === 'ROUTE') fixedRoute(run, node, 'trainer');
    return note;
  });
  await confirmVoluntaryExit(s, false);
  await enter(s, data, 'all-down');
  if (room === 'BOSS') {
    await button(s.page, /开始 Boss 战/).waitFor();
    await s.shot('boss-foyer');
    await launchBoss(s);
  } else {
    const pickup = await observe(s.page, 'runs/sync-route-step', () => s.tap(grass(s), 'pickup', { animated: true }));
    assert.equal(pickup.run.bag.heals.potion, s.result.snapshots.fixture.bag.heals.potion + 2);
    await s.tap(grass(s), 'reveal-trainer', { animated: true });
    await button(s.page, '迎战').waitFor();
    await s.shot('trainer-warning');
    await s.tap(button(s.page, '迎战'), 'start-trainer');
  }
  const log = s.page.getByRole('tabpanel', { name: '战报' });
  await log.waitFor();
  await s.page.waitForTimeout(1400);
  const locked = snapshot(s, 'locked-on-entry');
  const state = { room, log: (await log.innerText()).split('\n'),
    usableMoves: await moves(s).and(s.page.locator(':enabled')).count(),
    end: await finish(s).isVisible(), forced: await button(s.page, /换人[!！]/).isVisible(),
    flee: await button(s.page, /逃跑|退出|返回地图/).and(s.page.locator(':enabled')).count() };
  check(s, 'all-down-battle', state);
  await s.shot('all-down-battle');
  if (await button(s.page, '宝可梦').isVisible()) {
    await s.tap(button(s.page, '宝可梦'), 'check-switches');
    const choices = s.page.locator('button:enabled').filter({ hasText: /\bLv\.\d+[\s\S]*\d+\/\d+/ });
    await s.shot('all-down-switches');
    check(s, 'switch-options', { available: await choices.count() });
  }
  await reload(s, 'all-down-reload');
  assert.deepEqual(stored(s), locked);
  assert(await resume(s).isVisible());
  await confirmVoluntaryExit(s, false);
  assert(state.usableMoves || state.end || state.forced || state.flee,
    'No actionable move, switch, result or exit for an all-down party');
}

const cases = {
  'empty-boss': s => unfit(s, 'BOSS'),
  'empty-trainer': s => unfit(s, 'ROUTE'),
  'empty-daycare': nurse,
  'boss-no-stock': s => recoverAfterWin(s, false),
  'boss-stock': s => recoverAfterWin(s, true),
  'revive-orb': s => repeated(s, { orb: true }),
  'revive-plain': s => repeated(s),
  'revive-full': s => repeated(s, { item: 'max-revive' }),
  'revive-reserve': s => repeated(s, { reserve: true }),
};
const args = process.argv.slice(2);
const filter = args.find(a => a.startsWith('--only='))?.slice(7);
const selected = filter ? filter.split(',') : Object.keys(cases);
assert(selected.every(k => Object.hasOwn(cases, k)), 'Unknown case');
if (args.includes('--list')) console.log(selected.join('\n'));
else await withMobileLab({ smoke: args.includes('--smoke') }, async lab => {
  console.log('Build', lab.build.id, lab.build.version);
  const want = args.find(a => a.startsWith('--build='))?.slice(8);
  if (want) assert.equal(lab.build.id, want, 'Unexpected frozen build');
  for (const name of selected) {
    try {
      const viewport = ['revive-orb', 'boss-stock', 'empty-trainer'].includes(name)
        ? { width: 360, height: 640 } : { width: 390, height: 844 };
      await runScenario(lab, { task: 'C02', name, controlled: true, viewport, video: args.includes('--video') }, async s => {
        await cases[name](s);
        assert.deepEqual(s.result.errors, []);
        assert(s.result.api.every(r => r.status < 400));
        assert.equal(s.result.api.filter(r => r.action === 'auth/guest').length, 1);
      });
    } catch (e) {
      const lines = e.stack?.match(/(?:battle-entry|revive-outcome|observation|baseline)[\w-]*\.mjs:\d+:\d+/g);
      console.error(name, e.name, lines?.slice(0,3));
      process.exitCode = 1;
    }
  }
});
