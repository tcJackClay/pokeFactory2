// B02. Run with --before for old-version probes. --list never starts a lab.
import assert from 'node:assert/strict';
import { matchesApi, setObservationProtocol, urlFor } from './observation.mjs';
import { expectCheck, recoveryNotice, verifyProgress } from './run-recovery-check.mjs';
import { getBuildInfo, withMobileLab, runScenario } from './harness.mjs';
import { observe, enterRoute, startBattle, visibleMoves } from './baseline.mjs';
import { button, nav, grass, moves, finish, resume, check, stored, snapshot, start, reload, enter,
  roundTrip, masterThrow, nextFrame } from './run-recovery-state.mjs';
import { persistent } from './run-recovery-process.mjs';
import { naturalCommand, capture, trainerAndLoot, den, terminal } from './run-recovery-battle.mjs';
import { readFailures, writeFault } from './run-recovery-faults.mjs';

const small = { width: 360, height: 640 };
const normal = { width: 390, height: 844 };

async function priorRoute(s) {
  const data = await start(s);
  const room = await enterRoute(s, data);
  s.nodeId = room.node.id;
  await startBattle(s);
  const action = async () => {
    await moves(s).first().waitFor();
    const available = await visibleMoves(s.page);
    return { choices: available.map(m => m.pp), preview: await button(s.page, '出招').isVisible() };
  };
  const selected = (await visibleMoves(s.page)).find(m => !m.disabled);
  assert(selected);
  await s.tap(moves(s).nth(selected.index), 'choose-move');
  await button(s.page, '出招').waitFor();
  await roundTrip(s, 'preview-retained', action);
  const last = snapshot(s, 'checkpoint');
  const current = await reload(s, 'battle-refresh');
  assert(!await resume(s).isVisible(), 'Old build now presents a continue button');
  await enter(s, current, 'reopen');
  await grass(s).waitFor();
  await s.shot('reopened');
  assert.deepEqual(stored(s), last);
  check(s, 'prior-route', { probeOnly: true, missingContinue: true, manualNodeSelectionWorked: true });
}

async function nurse(s) {
  const data = await start(s, (run, profile, node) => {
    Object.assign(node, { roomType: 'RESTSTOP', subType: 'FULL' });
    profile.townDistricts = [...new Set([...(profile.townDistricts ?? []), 'berry_field'])];
    profile.hubUpgrades = [...new Set([...(profile.hubUpgrades ?? []), 'town_berry_flask'])];
    profile.buildingSupplies = 10;
    Object.assign(run, { healingFlaskEnabled: true, flaskCharges: 0, flaskMaxCharges: 1,
      courierOrder: { itemKey: 'potion', quantity: 2, category: 'heal', orderedAtNodeId: 'earlier-stop' } });
    const m = run.party[0];
    m.currentHp -= 5;
    m.moves[0].pp -= 1;
    m.status = 'psn';
    return ['first node FULL', 'berry field + flask level 1, 10 supplies', 'empty flask',
      'one pending courier order for 2 potions', 'first team member -5 HP -1 PP poisoned'];
  });
  const first = await enter(s, data, 'nurse-first');
  const station = s.page.getByRole('heading', { name: '综合大休整' });
  await station.waitFor();
  const healed = snapshot(s, 'nurse-healed', first);
  assert(first.reststopAutoHealed && first.reststopFlaskRefilled);
  assert.deepEqual(healed.flask, [1, 1]);
  assert.equal(healed.party[0].hp, healed.caps[0].hp);
  assert.equal(healed.party[0].moves[0][1], healed.caps[0].pp[0]);
  assert.equal(healed.party[0].status, '');
  assert.equal(healed.bag.heals.potion, s.result.snapshots.fixture.bag.heals.potion + 2);
  assert(!healed.courierPending);
  await s.shot('first-service');
  const back = await enter(s, await reload(s, 'station-refresh'), 'station-back');
  await station.waitFor();
  assert.deepEqual(snapshot(s, 'repeat-service', back), healed);
  assert(!back.reststopAutoHealed && !back.reststopFlaskRefilled);
  await s.shot('repeat-no-double');
  check(s, 'arrival', { autoHealedOnce: true, flaskFilledOnce: true, deliveredOnce: true });
  // The only change after initial arrival is a paid capacity upgrade in Town.
  // Increased capacity is a legitimate purchase, never treated as a duplicate.
  await s.tap(nav(s, '城镇'), 'town');
  const berry = s.page.locator('button[aria-expanded]').filter({ has: s.page.getByRole('heading', { name: '树果田' }) });
  await berry.waitFor();
  if (await berry.getAttribute('aria-expanded') !== 'true') await s.tap(berry, 'berry-field');
  const upgrade = s.page.getByText('水壶扩容', { exact: true }).locator('xpath=ancestor::div[button][1]').getByRole('button');
  await upgrade.waitFor();
  await s.shot('before-upgrade');
  const paid = await observe(s.page, 'profile/hub-upgrade', () => s.tap(upgrade, 'upgrade-flask'));
  assert.equal(paid.unlockedUpgrade.id, 'town_berry_flask_plus');
  assert.equal(paid.profile.buildingSupplies, 0);
  await s.tap(nav(s, '冒险'), 'back-after-upgrade');
  await station.waitFor();
  const after = snapshot(s, 'capacity-bought');
  assert.equal(after.hub.flaskLevel, 2);
  const upgraded = await enter(s, await reload(s, 'upgrade-refresh'), 'after-upgrade');
  await station.waitFor();
  const next = snapshot(s, 'expanded', upgraded);
  assert.deepEqual(next.bag, after.bag);
  assert.deepEqual(next.party, after.party);
  assert.deepEqual(next.hub, after.hub);
  assert.equal(next.money, after.money);
  await s.shot('after-upgrade-return');
  check(s, 'purchased-expansion', { paidSupplies: 10, before: after.flask, after: next.flask, refilled: upgraded.reststopFlaskRefilled });
  if (!s.before) assert.deepEqual(next.flask, [2, 2], 'Retain a purchased capacity upgrade');
}

async function honey(s) {
  const data = await start(s, (run, _profile, node) => {
    Object.assign(node, { roomType: 'HONEY_TREE', subType: undefined });
    run.bag.balls['master-ball'] = 1;
    return ['first node HONEY_TREE', 'one Master Ball'];
  });
  const first = await enter(s, data, 'honey-first');
  assert(!first.honeyTree.usedPaidBait);
  const original = snapshot(s, 'unbaited');
  await s.tap(button(s.page, '方块'), 'honey-bait');
  await s.tap(button(s.page, /^水(?:系)?$/), 'water');
  const paid = await observe(s.page, 'runs/honey-tree-bait', () => s.tap(button(s.page, /涂抹 ₽600/), 'pay-bait'));
  const locked = snapshot(s, 'paid-honey', paid);
  assert.equal(locked.money, original.money - 600);
  assert(locked.honey[0].paid);
  assert.deepEqual(locked.honey[0].bait, ['Water']);
  await s.shot('paid');
  const repeat = await enter(s, await reload(s, 'honey-refresh'), 'honey-back');
  assert.deepEqual(repeat.honeyTree.attractedMon, paid.attractedMon);
  assert.deepEqual(stored(s), locked);
  await s.tap(button(s.page, '方块'), 'verify-bait-lock');
  await s.page.getByText(/本树已完成精准涂抹/).waitFor();
  await s.shot('bait-lock');
  assert(await button(s.page, /^水(?:系)?$/).isDisabled());
  await s.tap(button(s.page, '遭遇').first(), 'encounter-tab');
  await s.tap(button(s.page, '遭遇').last(), 'encounter');
  await masterThrow(s);
  assert.deepEqual(stored(s), locked);
  let fails = 0;
  await s.page.route(urlFor(s, 'runs/complete-node'), route => {
    fails++;
    if (!s.before) expectCheck(s, route.request(), 'CANCELLED');
    return route.abort('failed');
  }, { times: 1 });
  const rejection = s.page.waitForEvent('requestfailed', req => matchesApi(req, s, 'runs/complete-node'));
  await s.tap(finish(s), 'submit-without-network');
  await rejection;
  assert.equal(fails, 1);
  await nextFrame(s);
  assert.deepEqual(stored(s), locked);
  const recheck = button(s.page, /重新读取进度|重新读取云端存档|核对进度/);
  if (!s.before) await recoveryNotice(s);
  await s.shot('honey-sync-error');
  check(s, 'honey-failure', { recheckAvailable: await recheck.isVisible(), errors: [...s.result.errors], samePaidEncounter: true });
  const recovered = s.before ? await reload(s, 'honey-after-error')
    : await verifyProgress(s, 'honey-after-error', () => s.tap(recheck, 'recheck'));
  await enter(s, recovered, 'honey-verify');
  await button(s.page, '方块').waitFor();
  assert.deepEqual(stored(s), locked);
  await s.shot('honey-restored');
  check(s, 'honey-reload', { samePaidEncounter: true, lostResponse: false, abortedBeforeServer: 1 });
}

// Enter and Challenge overlap on short screens. Keep them two intentional
// decisions outside the 350 ms same-coordinate repeat guard. Never retry a tap.
async function deliberateDen(s) {
  const tap = s.tap;
  let enterPoint;
  const point = async locator => {
    const box = await locator.boundingBox();
    assert(box);
    return [Math.round(box.x + box.width / 2), Math.round(box.y + box.height / 2)];
  };
  s.tap = async (control, label, options) => {
    if (label === 'den' || label.endsWith('-resume')) enterPoint = await point(control);
    if (label !== 'start-den') return tap(control, label, options);
    await control.waitFor();
    const offset = s.result.apiRequests.length;
    const since = s.at();
    await s.page.waitForTimeout(400);
    const challengePoint = await point(control);
    const interval = s.at() - since;
    assert(interval >= 350 && await control.isEnabled());
    await tap(control, label, options);
    const writes = s.result.apiRequests.slice(offset).filter(r => r.method === 'POST');
    assert.equal(writes.length, 0);
    check(s, 'start-den-distinct-tap', { enterPoint, challengePoint, interval, posts: writes.length });
  };
  try { await den(s); } finally { s.tap = tap; }
}

const probes = [
  ['before-route', small, false, priorRoute],
  ['before-nurse', normal, true, nurse],
  ['before-honey', small, true, honey],
];
const cases = [
  ['read', small, true, readFailures],
  ['commands', small, false, persistent(naturalCommand)],
  ['den', small, true, persistent(deliberateDen)],
  ['capture', normal, true, persistent(capture)],
  ['defeat', small, true, persistent(terminal)],
  ['victory', normal, true, persistent(s => terminal(s, true))],
  ...['enter-node', 'sync-route-step', 'complete-node'].flatMap(endpoint =>
    ['offline', 'lost'].map(mode => [endpoint + '-' + mode, mode === 'lost' ? normal : small,
      true, s => writeFault(s, endpoint, mode)])),
  ['enter-timeout', normal, true, s => writeFault(s, 'enter-node', 'timeout')],
  ['sync-503', small, true, s => writeFault(s, 'sync-route-step', '503')],
  ['complete-corrupt', small, true, s => writeFault(s, 'complete-node', 'corrupt')],
  ['trainer', normal, true, persistent(trainerAndLoot)],
  ['nurse', normal, true, nurse],
  ['honey', small, true, honey],
];

async function run(args) {
  const before = args.includes('--before');
  const build = args.find(a => a.startsWith('--build='))?.slice(8);
  const smoke = args.includes('--smoke');
  const selected = args.find(a => a.startsWith('--only='))?.slice(7).split(',');
  assert(args.every(a => ['--before', '--smoke', '--list'].includes(a) || a.startsWith('--only=') || a.startsWith('--build=')), 'Invalid arguments');
  const group = before ? probes : cases;
  assert(!selected || selected.every(n => group.some(([key]) => key === n)), 'Unknown scenario name');
  const todo = group.filter(([key]) => !selected || selected.includes(key));
  if (args.includes('--list')) return console.log(todo.map(([key]) => key).join('\n'));
  if (build !== undefined) assert.equal(getBuildInfo().id, build, 'Frozen build changed before startup');
  await withMobileLab({ smoke }, async lab => {
    if (build !== undefined) assert.equal(lab.build.id, build);
    console.log('Build', lab.build.id, lab.build.version, before ? 'before probe only' : 'acceptance');
    for (const [name, viewport, controlled, exercise] of todo) {
      for (let attempt = 1; ; attempt++) {
        try {
          await runScenario(lab, { task: 'B02', name, viewport, controlled }, async s => {
            s.before = before;
            if (before) setObservationProtocol(s.page, 'legacy');
            s.result.probeOnly = before;
            await exercise(s);
            if (!before) assert.equal(s.result.errors.length, 0, 'Unexpected page errors');
          });
          break;
        } catch (e) {
          if (e.name !== 'NaturalRetry' || attempt >= 4) throw e;
        }
      }
    }
  });
}
run(process.argv.slice(2)).catch(e => {
  console.error(e.name, e.stack?.match(/(?:run-recovery[\w-]*|observation|baseline)\.mjs:\d+:\d+/g));
  process.exitCode = 1;
});
