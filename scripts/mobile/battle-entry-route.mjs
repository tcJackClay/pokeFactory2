import assert from 'node:assert/strict';
import { observe } from './baseline.mjs';
import { tag } from './harness.mjs';
import { button, check, grass, nextFrame, snapshot, start, stored } from './run-recovery-state.mjs';
import { fixedRoute } from './run-recovery-battle.mjs';
import { emptyParty } from './revive-outcome-fixtures.mjs';
import { open } from './battle-entry-care.mjs';
import { accept, cancel, confirmEntry, confirmLoss, dialog, pending, posts, result, warn } from './battle-entry-state.mjs';

const routeSync = 'sync-route-step';
const lastReceipt = s => s.result.checks.find(c => c.name === 'submission');
function route(type) {
  return (run, p, node) => {
    const note = emptyParty('ROUTE')(run, p, node);
    if (type === 'evade-tough') {
      // A tough route rolls 50% rather than CALM's 85%. These seeds put a
      // patrol first and a wild second. The live UI alone rolls avoidance.
      node.subType = 'TOUGH';
      run.seed = 'c02ev.' + [29, 20, 24][Number(node.id.at(-1))];
      note.subType = node.subType;
    } else if (type !== 'evade') fixedRoute(run, node);
    if (type === 'gate') {
      // A scheduled depth-zero rival requires no other ROUTE downstream.
      run.rivalEncounterStages = [0];
      run.rivalEncounteredStages = [];
      for (const other of run.nodes) {
        if (other.depth && other.roomType === 'ROUTE') Object.assign(other, { roomType: 'RESTSTOP', subType: 'SHOP' });
      }
      note.mode = note.mode.replace('rival or ', '');
      note.rival = 'stage zero with no downstream routes';
    }
    if (type === 'repeat' || type === 'discovered') {
      // The first spot is rolled on the server. IDs calibrated with the
      // encounter constructor and checked again against this run on entry.
      const spot = 'wild_0_' + ['zorua', 'meditite', 'timburr'][Number(node.id.at(-1))];
      const cursor = type === 'repeat' ? 8 : 1;
      run.routeProgressByNode = { [node.id]: { deckCursor: cursor, discoveredWildIds: [spot],
        consumedSpotIds: [spot], wildRepeatCounts: { [spot]: 1 } } };
      Object.assign(note, { priorSpot: spot, cursor });
    }
    return { ...note, seed: run.seed, type };
  };
}

async function wild(s, type) {
  const data = await start(s, route(type));
  const { routeExplore: area } = await open(s, data, type);
  const prior = stored(s).progress[s.nodeId];
  const spot = area.wildSpots[0];
  const total = area.wildSpots.length + area.groundItems.length + Number(!!area.berryTree) + area.trainerSpots.length;
  assert.equal(total, 8);
  if (prior) assert.equal(spot.id, prior.discoveredWildIds[0]);
  check(s, 'first-id', { spot: spot.id, mon: tag(spot.mon.uid), total, prior: prior ?? null });
  const listed = type === 'discovered';
  const target = listed ? s.page.locator('main button[title*=" Lv."]:enabled').first() : grass(s);
  const label = async () => [await grass(s).innerText(), await s.page.getByText(/发现\s+\d+\/\d+/).innerText()];
  const labels = await label();
  await cancel(s, target, 'wild-warning', { animated: !listed });
  assert.deepEqual(await label(), labels);
  await cancel(s, target, 'wild-again', { animated: !listed });
  assert.deepEqual(await label(), labels);
  check(s, 'same-route', { labels, repeatsUnchanged: true, cancellations: 2 });
  await confirmEntry(s, target, routeSync, { animated: !listed, followup: fresh => {
    const { wild, progress } = lastReceipt(s);
    const after = fresh.run.routeProgressByNode[s.nodeId];
    assert.equal(progress.deckCursor, type === 'repeat' ? 8 : 1);
    assert.equal(after.deckCursor, progress.deckCursor);
    assert.deepEqual(after.wildRepeatCounts, progress.wildRepeatCounts);
    const ids = Object.keys(progress.wildRepeatCounts).filter(id => id.endsWith('_' + wild));
    assert.equal(ids.length, 1);
    const id = ids[0];
    assert.equal(progress.wildRepeatCounts[id], (prior?.wildRepeatCounts[id] ?? 0) + 1);
    assert(progress.discoveredWildIds.includes(id) && progress.consumedSpotIds.includes(id));
    if (listed) assert.equal(id, spot.id);
    check(s, 'one-wild', { target: id, priorCount: prior?.wildRepeatCounts[id] ?? 0,
      afterCount: progress.wildRepeatCounts[id], deck: progress.deckCursor, confirmedOnce: true });
  } });
}

async function gate(s) {
  const data = await start(s, route('gate'));
  const response = await open(s, data, 'gate');
  assert(response.routeExplore.gatekeeperRival);
  await s.tap(button(s.page, '守门战'), 'gate-challenge');
  const choice = button(s.page, '确认迎战');
  await cancel(s, choice, 'gate-warning');
  await s.tap(button(s.page, '先整备'), 'prepare');
  await grass(s).waitFor();
  await s.tap(button(s.page, '守门战'), 'gate-again');
  await confirmEntry(s, choice, routeSync, { followup: () => assert(lastReceipt(s).gatekeeper) });
}

// Revisit the same animated grass only after the previous intentional write
// has visibly committed. Rapid repeat inputs are covered separately by B03.
export async function pickupThenTrainer(s) {
  const before = stored(s), atEntry = posts(s);
  const reply = await observe(s.page, 'runs/sync-route-step', () => s.tap(grass(s), 'pickup', { animated: true }));
  const since = s.at();
  const pickup = snapshot(s, 'stored-pickup', reply);
  assert.equal(pickup.bag.heals.potion, before.bag.heals.potion + 2);
  assert.deepEqual(pickup.progress[s.nodeId].claimedItemIds, ['ground_heal_1']);
  assert.equal(posts(s), atEntry + 1);
  const receipt = s.result.api.filter(r => r.action === 'runs/sync-route-step');
  assert.equal(receipt.length, 1);
  assert.equal(receipt[0].receipt, 'APPLIED');
  await grass(s).getByText(/探索草丛.*7/).waitFor();
  await s.page.waitForTimeout(400);
  const interval = s.at() - since;
  assert(interval >= 350);
  await s.shot('after-pickup');
  await s.tap(grass(s), 'trainer', { animated: true });
  await button(s.page, '迎战').waitFor();
  assert.equal(posts(s), atEntry + 1);
  assert.deepEqual(stored(s), pickup);
  check(s, 'deliberate-next-action', { interval, potions: pickup.bag.heals.potion,
    added: pickup.bag.heals.potion - before.bag.heals.potion, receipt: receipt[0].receipt,
    trainerVisible: true, postsForPickup: 1, postsBeforeAccepting: 0 });
  return reply;
}

async function evade(s, tough = false) {
  const data = await start(s, route(tough ? 'evade-tough' : 'evade'));
  await open(s, data, 'evade');
  if (!tough) await pickupThenTrainer(s);
  else await s.tap(grass(s), 'trainer', { animated: true });
  const choice = button(s.page, tough ? /绕行\s*50%/ : /绕行\s*85%/);
  await cancel(s, choice, 'evade-warning', { evade: true });
  assert(await button(s.page, '迎战').isEnabled());
  const { calls, before } = await warn(s, choice, 'evade-retry', { evade: true });
  await accept(s, { evade: true });
  await nextFrame(s);
  const spotted = await choice.isVisible() && await choice.isDisabled();
  if (spotted) {
    assert(await button(s.page, '迎战').isDisabled());
    await s.shot('evade-spotted');
  }
  await pending(s).or(grass(s)).first().waitFor();
  assert(!await dialog(s).isVisible());
  assert.equal(posts(s), calls);
  assert.deepEqual(stored(s), before);
  const avoided = await grass(s).isVisible();
  check(s, 'evade-result', { avoided, spotted, writesBeforeResult: 0 });
  if (!avoided) {
    await result(s);
    await confirmLoss(s, routeSync);
  } else {
    assert(!spotted);
    await s.shot('avoided');
    await cancel(s, grass(s), 'next-wild', { animated: true });
    assert.deepEqual(snapshot(s, 'after-avoidance'), before);
  }
}

export const routeCases = {
  'entry-wild': [360, s => wild(s, 'wild')],
  'entry-discovered': [390, s => wild(s, 'discovered')],
  'entry-repeat': [390, s => wild(s, 'repeat')],
  'entry-gate': [360, gate],
  'entry-evade': [390, evade],
  'entry-evade-tough': [360, s => evade(s, true)],
};
