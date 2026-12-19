import assert from 'node:assert/strict';
import { createRogueMon } from '../../packages/battle-adapter/src/monFactory.ts';
import { observe } from './baseline.mjs';
import { button, check, enter, grass, nav, nextFrame, prepareEntry, reload, roundTrip,
  snapshot, start, stored } from './run-recovery-state.mjs';
import { fixedRoute } from './run-recovery-battle.mjs';
import { emptyParty } from './revive-outcome-fixtures.mjs';
import { launchBoss } from './revive-outcome-battle.mjs';
import { available, cancel, confirmEntry, confirmLoss, counters, dialog, pending, posts, submit, warn }
  from './battle-entry-state.mjs';

export async function select(s, data, label) {
  const choice = await prepareEntry(s, data, label);
  const node = data.run.nodes.find(n => n.id === s.nodeId);
  const text = await s.page.getByRole('status').filter({ hasText: /全队濒死|本场使用租借/ }).innerText();
  const nurse = data.run.nodes.some(n => data.selectableNodeIds.includes(n.id)
    && n.roomType === 'RESTSTOP' && ['DAYCARE', 'FULL'].includes(n.subType));
  const medicine = counters(s).revives.some(Boolean);
  check(s, label + '-advice', { room: node.roomType, text, nurse, medicine });
  if (node.roomType === 'BATTLE_SIM') assert.equal(text, '本场使用租借队伍。');
  else {
    assert(text.includes('出战将立即战败'));
    assert.equal(text.includes('护士'), nurse);
    assert.equal(text.includes('药品'), medicine);
  }
  return choice;
}

export async function open(s, data, label) {
  const choice = await select(s, data, label);
  const response = await observe(s.page, 'runs/enter-node', () => s.tap(choice, label));
  assert.equal(response.node.id, s.nodeId);
  assert.equal(stored(s).active, s.nodeId);
  return response;
}

function mapFixtures(run, node) {
  // A nearby shop and a nurse outside the selectable layer are not recovery.
  for (const other of run.nodes) {
    if (other.id !== node.id && /^s0-d0-y/.test(other.id))
      Object.assign(other, { roomType: 'RESTSTOP', subType: 'SHOP' });
    if (/^s0-d1-y/.test(other.id))
      Object.assign(other, { roomType: 'RESTSTOP', subType: 'DAYCARE' });
  }
  return { adjacent: 'SHOP', inaccessible: 'DAYCARE' };
}

async function nurse(s, type) {
  const data = await start(s, (run, p, node) => {
    const note = emptyParty('RESTSTOP')(run, p, node);
    node.subType = type;
    return { ...note, subType: type, ...mapFixtures(run, node) };
  });
  const fresh = await open(s, data, 'nurse');
  const after = snapshot(s, 'nurse-healed', fresh);
  assert(fresh.reststopAutoHealed && after.party[0].hp === after.caps[0].hp);
  assert.equal(after.money, s.result.snapshots.fixture.money);
  assert(!await dialog(s).isVisible());
  await s.shot('nurse-healed');
  const repeat = await enter(s, await reload(s, 'nurse-refresh'), 'nurse-again');
  assert(!repeat.reststopAutoHealed);
  assert.deepEqual(snapshot(s, 'nurse-reentered', repeat), after);
}

async function ordinaryBoss(s) {
  const calls = posts(s);
  await launchBoss(s);
  await available(s).waitFor();
  assert(!await dialog(s).isVisible());
  assert.equal(posts(s), calls);
  await s.shot('healthy-battle');
  check(s, 'healthy-battle', { immediate: true, usableMove: true });
}

async function stock(s, type, priorLoss = false) {
  const data = await start(s, (run, p, node) => {
    const note = emptyParty('BOSS')(run, p, node);
    run.bag.heals[type] = 1;
    if (priorLoss) {
      run.stats.faintedCount = 1;
      const mon = createRogueMon({ uid: 'c02-prior', speciesId: 'gastly', ability: 'Levitate',
        customMoves: ['Memento'], level: 5, nature: 'Hardy', fixedIv: 19, rng: () => 0.2 });
      mon.currentHp = 0;
      run.party = [mon];
    }
    return { ...note, revives: 1, type, ...mapFixtures(run, node),
      priorLoss: priorLoss ? 'controlled earlier faint, Gastly, Memento' : null };
  });
  await open(s, data, 'stock');
  await cancel(s, button(s.page, /开始 Boss 战/), 'stock-warning', { how: 'backdrop' });
  const before = stored(s), calls = posts(s);
  await s.tap(button(s.page, '整备'), 'open-prep');
  await s.tap(s.page.getByRole('tab', { name: /药品/ }), 'medicine-tab');
  const medicine = s.page.getByText(type === 'revive' ? '活力碎片' : '活力块', { exact: true });
  const row = medicine.locator('xpath=ancestor::div[button][1]');
  await s.shot('medicine');
  const response = await observe(s.page, 'runs/use-heal', () => s.tap(button(row, '使用'), 'revive'));
  const after = snapshot(s, 'after-revive', response);
  assert.equal(after.party[0].uid, before.party[0].uid);
  assert.equal(after.party[0].hp, Math.floor(after.caps[0].hp / (type === 'revive' ? 2 : 1)));
  assert.equal(after.bag.heals[type], 0);
  assert.equal(after.money, before.money);
  assert.equal(posts(s), calls + 1);
  await s.shot('stock-used');
  await s.tap(button(s.page, '关闭').last(), 'close-prep');
  await ordinaryBoss(s);
  if (priorLoss) {
    assert.equal(counters(s, 'previous-faint').totalFainted, 1);
    await s.tap(button(s.page, '跳过战斗动画'), 'public-skip');
    await s.tap(available(s), 'select-move');
    await s.tap(button(s.page, '出招'), 'commit-action');
    await submit(s).waitFor();
    const lines = (await s.page.getByRole('tabpanel', { name: '战报' }).innerText()).split('\n');
    assert.equal(lines.filter(l => /我方 .*倒下/.test(l)).length, 1);
    check(s, 'revived-then-fainted', { lines, priorCount: 1, inBattle: 1 });
    await s.shot('new-faint');
    await confirmLoss(s, 'complete-node', 1);
  }
}

async function extra(s, room) {
  const data = await start(s, (run, p, node) => {
    const note = emptyParty(room)(run, p, node);
    if (room === 'ROUTE') fixedRoute(run, node);
    run.activeCharms = ['charm_extra_life'];
    return { ...note, seed: run.seed, mode: note.mode.replace('charms, ', ''), charm: 'charm_extra_life',
      ...mapFixtures(run, node) };
  });
  const first = await open(s, data, 'charm');
  const boss = room === 'BOSS';
  const trigger = boss ? button(s.page, /开始 Boss 战/) : grass(s);
  await cancel(s, trigger, 'charm-warning', { animated: !boss });
  await confirmEntry(s, trigger, boss ? 'complete-node' : 'sync-route-step', { animated: !boss,
    followup: async fresh => {
      const saved = stored(s);
      assert.equal(counters(s).extraLives, 0);
      const second = await enter(s, fresh, 'healed');
      if (boss) await ordinaryBoss(s);
      else {
        assert.deepEqual(second.routeExplore.wildSpots, first.routeExplore.wildSpots);
        check(s, 'route-after-heal', { sameWilds: true, progress: saved.progress[s.nodeId] ?? null });
        await grass(s).waitFor();
        await s.shot('healed-route');
      }
    } });
}

async function hidden(s) {
  const data = await start(s, emptyParty('BOSS'));
  await open(s, data, 'background');
  const launch = button(s.page, /开始 Boss 战/);
  const before = await warn(s, launch, 'before-background');
  // The modal covers the page. A real touch over navigation must dismiss
  // only the prompt. An ordinary tab round trip then keeps the preview.
  const menu = nav(s, '城镇'), rect = await menu.boundingBox();
  await s.page.touchscreen.tap(rect.x + rect.width / 2, rect.y + rect.height / 2);
  await dialog(s).waitFor({ state: 'hidden' });
  await launch.waitFor();
  assert(await nav(s, '冒险').and(s.page.locator('[aria-current="page"]')).isVisible());
  await roundTrip(s, 'preview-retained', async () => {
    await launch.waitFor();
    return { visible: true, warning: await dialog(s).isVisible(), pending: await pending(s).isVisible() };
  });
  await warn(s, launch, 'before-hide');
  // Headless Chromium keeps documents visible across emulated freezes.
  // Observe a real pagehide from browser navigation instead. This is not a
  // same-document background/resume test and must not be reported as one.
  const events = [];
  await s.page.exposeFunction('__c02ObserveVisibility', state => {
    if (['pagehide', 'hidden', 'visible'].includes(state)) events.push(state);
  });
  await s.page.evaluate(() => {
    window.addEventListener('pagehide', e => { if (e.isTrusted) void window.__c02ObserveVisibility('pagehide'); }, { once: true });
    document.addEventListener('visibilitychange', e => { if (e.isTrusted) void window.__c02ObserveVisibility(document.visibilityState); });
  });
  const away = await s.page.goto(s.origin + '/version.json');
  assert.equal(away.status(), 200);
  const resumed = await reload(s, 'page-back', () => s.page.goBack({ waitUntil: 'domcontentloaded' }));
  const navType = await s.page.evaluate(() => performance.getEntriesByType('navigation')[0].type);
  check(s, 'navigation', { events, navType, sameDocument: false, unchanged: true });
  assert.equal(navType, 'back_forward');
  assert.deepEqual(stored(s), before.before);
  assert.equal(posts(s), before.calls);
  await enter(s, resumed, 'reopen-preview');
  await launch.waitFor();
  assert(!await dialog(s).isVisible());
  await s.shot('returned-from-navigation');
  assert(!await pending(s).isVisible());
  await cancel(s, launch, 'manual-after-background');
}

export const careCases = {
  'entry-charm-boss': [390, s => extra(s, 'BOSS')],
  'entry-charm-wild': [360, s => extra(s, 'ROUTE')],
  'entry-revive': [360, s => stock(s, 'revive')],
  'entry-max-revive': [390, s => stock(s, 'max-revive')],
  'entry-revived-loss': [390, s => stock(s, 'revive', true)],
  'entry-daycare': [390, s => nurse(s, 'DAYCARE')],
  'entry-full': [360, s => nurse(s, 'FULL')],
  'entry-nav': [390, hidden],
};
