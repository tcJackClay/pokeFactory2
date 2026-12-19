// B02 V2–V4 and V6. Only test fixtures may change starting data. All decisions,
// encounters, item use and progress commits after setup use visible touch targets.
import assert from 'node:assert/strict';
import { tag } from './harness.mjs';
import { observe, enterRoute, startBattle, visibleMoves, leaveRoute } from './baseline.mjs';
import { button, grass, moves, finish, map, check, stored, snapshot, start, reload, enter,
  roundTrip, masterThrow, nextFrame } from './run-recovery-state.mjs';

const submit = s => button(s.page, '出招');
const usable = s => moves(s).and(s.page.locator(':enabled')).first();

export function fixedRoute(run, node, mode = 'wild') {
  // Controlled placement of eight real cards from the existing route generator.
  // The UI is expected to deal one wild encounter, then a potion. The alternate
  // fixture offers two potions, a trainer and a wild encounter, in that order.
  const seeds = mode === 'trainer' ? [14, 28, 42] : [117, 200, 33];
  assert.match(node.id, /^s0-d0-y[0-2]$/);
  run.seed = 'b02.' + seeds[Number(node.id.at(-1))];
  run.rivalEncounterStages = [];
  Object.assign(node, { roomType: 'ROUTE', subType: 'CALM', routeTypeHint: undefined, rngSeed: 22 });
  return ['first node CALM, no rival, no type, rngSeed=22', 'controlled seed ' + run.seed];
}

export async function routeFixture(s, mode = 'wild') {
  const data = await start(s, (run, _profile, node) => {
    const notes = fixedRoute(run, node, mode);
    if (mode === 'wild') {
      run.bag.balls['master-ball'] = 1;
      notes.push('one Master Ball');
    }
    if (mode === 'trainer') {
      run.party[0].level = 15;
      // Keep this battle predictable across starter species while still
      // playing every turn through the live battle UI.
      run.party[0].moves = [
        { id: 'dragonrage', name: 'Dragon Rage', type: 'Dragon', category: 'Special',
          target: 'normal', basePower: 0, accuracy: 100, pp: 10, maxPp: 10 },
        { id: 'sonicboom', name: 'Sonic Boom', type: 'Normal', category: 'Special',
          target: 'normal', basePower: 0, accuracy: 90, pp: 20, maxPp: 20 },
      ];
      notes.push('Lv.15 test starter with Dragon Rage and Sonic Boom');
    }
    if (mode === 'loss') {
      run.party[0].currentHp = 1;
      run.party[0].moves = [{ id: 'memento', name: 'Memento', type: 'Dark', category: 'Status',
        target: 'normal', basePower: 0, accuracy: 100, pp: 10, maxPp: 10 }];
      notes.push('1 HP and Memento for controlled defeat');
    }
    return notes;
  });
  const response = await enter(s, data, 'route-first');
  assert(response.routeExplore && !response.routeExplore.gatekeeperRival);
  await grass(s).waitFor();
  const route = response.routeExplore;
  check(s, 'controlled-deck', { wild: route.wildSpots.length, ground: route.groundItems.length,
    berry: Boolean(route.berryTree), trainers: route.trainerSpots.length });
  return response;
}

async function encounterState(s) {
  await usable(s).waitFor();
  await nextFrame(s);
  const available = await visibleMoves(s.page);
  const hp = await s.page.locator('main span.font-pixel-num:visible').filter({ hasText: /^\d+\/\d+$/ }).first().innerText();
  const selected = await moves(s).evaluateAll(rows => rows.map(row => row.getAttribute('aria-pressed') === 'true'));
  const toggled = await submit(s).isVisible();
  const log = await s.page.getByRole('tabpanel', { name: '战报' }).innerText();
  return { hp, pp: available.map(m => m.pp), selected, confirm: toggled,
    lines: log.split('\n').length, logFingerprint: tag(log) };
}

async function act(s, index) {
  const choices = await visibleMoves(s.page);
  const choice = index == null ? choices.filter(m => !m.disabled).sort((a, b) => a.power - b.power)[0] : choices[index];
  assert(choice && !choice.disabled);
  if (!await submit(s).isVisible()) await s.tap(moves(s).nth(choice.index), 'select-move');
  await s.tap(submit(s), 'confirm-move');
  await submit(s).waitFor({ state: 'hidden' });
  await finish(s).or(usable(s)).first().waitFor({ timeout: 18000 });
  const ended = await finish(s).isVisible();
  const left = ended ? null : (await visibleMoves(s.page))[choice.index]?.pp;
  check(s, 'turn', { index: choice.index, before: choice.pp, after: left, ended });
  return { choice, left, ended };
}

async function revisit(s, kind, label) {
  const data = kind === 'restart' ? await s.restart(label) : await reload(s, label);
  assert.equal(data.run.activeNodeId, s.nodeId);
  const confirmed = stored(s);
  const response = await enter(s, data, label + '-resume');
  assert.deepEqual(stored(s), confirmed, 'Room entry rewrote a checked checkpoint');
  if (response.routeExplore) await grass(s).waitFor();
  await s.shot(label + '-resumed');
  return response;
}

export async function naturalCommand(s) {
  const data = await start(s);
  const room = await enterRoute(s, data);
  s.nodeId = room.node.id;
  // A route starts at its most recent saved pickup, not necessarily cursor zero.
  let live = false;
  for (const stage of ['ready', 'selected', 'turn']) {
    for (const action of ['reload', 'restart']) {
      const key = stage + '-' + action;
      await startBattle(s);
      const base = snapshot(s, key + '-base');
      const opts = (await visibleMoves(s.page)).filter(m => !m.disabled);
      assert(opts.length);
      const choice = opts.sort((a, b) => a.power - b.power)[0];
      if (stage === 'selected') {
        await s.tap(moves(s).nth(choice.index), 'preview');
        await submit(s).waitFor();
      }
      if (stage === 'turn') {
        const result = await act(s, choice.index);
        if (result.ended || result.left >= choice.pp) {
          await s.shot(key + '-short-encounter');
          const error = new Error('Opening did not leave a measurable next turn');
          error.name = 'NaturalRetry';
          throw error;
        }
        live = true;
      }
      const state = await encounterState(s);
      assert.equal(state.confirm, stage === 'selected');
      if (stage === 'selected') assert(state.selected[choice.index]);
      await roundTrip(s, key, () => encounterState(s));
      assert.deepEqual(stored(s), base);
      await revisit(s, action, key);
      assert.deepEqual(stored(s), base);
      check(s, key + '-retained', { uncommittedTurn: stage === 'turn', savedPp: base.party[0].moves[choice.index][1],
        livePp: state.pp[choice.index], priorStateRestored: true });
    }
  }
  assert(live);
}

async function beforeBall(s) {
  await s.tap(button(s.page, '道具'), 'bag-before-throw');
  const master = button(s.page, /大师球 必中/);
  await master.waitFor();
  assert(await master.isEnabled());
  await s.tap(master, 'master-preview');
  await button(s.page, /再点确认投大师球/).waitFor();
}

export function assertCaught(before, after, node) {
  assert.equal(after.status, 'ACTIVE');
  assert.equal(after.active, node);
  assert.equal(after.caught, before.caught + 1);
  assert.equal(after.party.length, before.party.length + 1);
  assert.equal(after.hub.safariCount, before.hub.safariCount + 1);
  assert.equal(after.bag.balls['master-ball'], before.bag.balls['master-ball'] - 1);
  const mon = after.party.at(-1);
  assert.equal(mon.speciesId, after.hub.safari[0][1]);
  assert.equal(after.caps.at(-1).ivs, after.hub.safari[0][2]);
  assert.equal(after.speciesCatchCounts[mon.speciesId], (before.speciesCatchCounts[mon.speciesId] ?? 0) + 1);
  assert(after.progress[node].deckCursor > (before.progress[node]?.deckCursor ?? 0));
  assert(after.progress[node].consumedSpotIds.length > 0);
}

export async function capture(s) {
  await routeFixture(s);
  const stable = snapshot(s, 'before-battle');
  for (const stage of ['preview', 'caught']) {
    for (const action of ['reload', 'restart']) {
      const key = stage + '-' + action;
      await startBattle(s);
      if (stage === 'preview') await beforeBall(s);
      else await masterThrow(s);
      await roundTrip(s, key, async () => {
        const control = stage === 'preview' ? button(s.page, /再点确认投大师球/) : finish(s);
        await control.waitFor();
        return { visible: true, button: (await control.innerText()).slice(0, 24) };
      });
      assert.deepEqual(stored(s), stable, 'Capture was not explicitly confirmed');
      await revisit(s, action, key);
    }
  }
  await startBattle(s);
  await masterThrow(s);
  const sync = await observe(s.page, 'runs/sync-route-step', () => s.tap(finish(s), 'save-capture'));
  await grass(s).waitFor();
  const paid = snapshot(s, 'captured', sync);
  assertCaught(stable, paid, s.nodeId);
  await roundTrip(s, 'captured', async () => {
    await grass(s).waitFor();
    return { bush: await grass(s).innerText() };
  });
  await revisit(s, 'reload', 'captured-refresh');
  await revisit(s, 'restart', 'captured-reopen');
  assert.deepEqual(stored(s), paid);
  assert.equal(s.result.api.filter(r => r.action === 'runs/sync-route-step').length, 1);
  const left = await leaveRoute(s);
  const completed = snapshot(s, 'completed', left);
  assert(completed.completed.includes(s.nodeId) && !completed.active);
  assert(left.selectableNodeIds.length > 0);
  await roundTrip(s, 'completed-map', async () => {
    await map(s).waitFor();
    return { canContinue: await map(s).isVisible() };
  });
  for (const next of [await reload(s, 'completed-refresh'), await s.restart('completed-reopen')]) {
    assert.deepEqual(next.selectableNodeIds, left.selectableNodeIds);
  }
  assert.deepEqual(stored(s), completed);
  check(s, 'confirmed-once', { catches: 1, ballsSpent: 1, completedOnce: true });
}

export async function trainerAndLoot(s) {
  await routeFixture(s, 'trainer');
  const initial = stored(s);
  const loot = await observe(s.page, 'runs/sync-route-step', () => s.tap(grass(s), 'pick-up', { animated: true }));
  const collected = snapshot(s, 'loot', loot);
  assert.equal(collected.bag.heals.potion, initial.bag.heals.potion + 2);
  assert.deepEqual(collected.progress[s.nodeId].claimedItemIds, ['ground_heal_1']);
  await revisit(s, 'reload', 'loot-refresh');
  await s.tap(grass(s), 'find-trainer', { animated: true });
  await s.tap(button(s.page, '迎战'), 'fight-trainer');
  for (let turn = 0; turn < 15; turn++) {
    await finish(s).or(usable(s)).first().waitFor();
    if (await finish(s).isVisible()) break;
    const choices = await visibleMoves(s.page);
    const selected = choices.find(m => !m.disabled && m.factor > 0) ?? choices.find(m => !m.disabled);
    assert(selected);
    const outcome = await act(s, selected.index);
    if (outcome.ended) break;
  }
  await finish(s).waitFor();
  assert((await finish(s).innerText()).includes('继续'));
  const response = await observe(s.page, 'runs/sync-route-step', () => s.tap(finish(s), 'settle-trainer'));
  const saved = snapshot(s, 'cleared', response);
  assert.deepEqual(saved.progress[s.nodeId].clearedTrainerIds, ['tr_0']);
  await revisit(s, 'reload', 'trainer-refresh');
  await revisit(s, 'restart', 'trainer-reopen');
  assert.deepEqual(stored(s), saved);
  await s.tap(grass(s), 'next-encounter', { animated: true });
  await moves(s).first().waitFor();
  assert(!await button(s.page, '迎战').isVisible());
  assert.equal(s.result.api.filter(r => r.action === 'runs/sync-route-step').length, 2);
  assert.deepEqual(stored(s), saved);
  await s.shot('next-wild');
  check(s, 'past-rewards-not-repeated', { uniqueItems: 1, trainersCleared: 1, nextWild: true });
}

export async function den(s) {
  const data = await start(s, (_run, _profile, node) => {
    Object.assign(node, { roomType: 'WILD_DEN', subType: undefined });
    return ['first node WILD_DEN'];
  });
  const opening = await enter(s, data, 'den');
  const original = opening.encounter.enemyTeam[0];
  const foe = { species: original.speciesId, level: original.level, shiny: Boolean(original.shiny) };
  for (const action of ['reload', 'restart']) {
    await s.tap(button(s.page, '发起遭遇'), 'start-den');
    await usable(s).waitFor();
    await roundTrip(s, 'den-' + action, () => encounterState(s));
    const second = await revisit(s, action, 'den-' + action);
    await button(s.page, '发起遭遇').waitFor();
    const next = second.encounter.enemyTeam[0];
    assert.deepEqual({ species: next.speciesId, level: next.level, shiny: Boolean(next.shiny) }, foe);
    check(s, 'foe-' + action, { ...foe, backAtPreview: true });
  }
}

export async function terminal(s, victory = false) {
  const heading = s.page.getByRole('heading', { name: victory ? /荣登名人堂/ : /冒险结算/ });
  let settled;
  if (victory) {
    // This verifies only routing for a terminal save with a stale active node.
    // No achievement, leaderboard or payout assertion is based on this record.
    const data = await start(s, (run, _profile, node) => {
      Object.assign(run, { status: 'VICTORY', stage: 13, badges: 14, activeNodeId: node.id, difficulty: 'EASY',
        settlement: { isVictory: true, roomsCleared: 60, badges: 14, battlesWon: 40, difficultyRate: 1,
          hubMoneyAwarded: 1000, buildingSuppliesAwarded: 5, score: 5000, settledAt: new Date().toISOString() } });
      return ['stored VICTORY and settlement with leftover active node, display only, no actual clear'];
    });
    settled = snapshot(s, 'victory-fixture', data);
  } else {
    await routeFixture(s, 'loss');
    await startBattle(s);
    const prior = stored(s);
    for (let n = 0; n < 5; n++) if ((await act(s, 0)).ended) break;
    assert((await finish(s).innerText()).includes('结算冒险'));
    await s.shot('defeated-before-confirm');
    const response = await observe(s.page, 'runs/sync-route-step', () => s.tap(finish(s), 'confirm-defeat'));
    settled = snapshot(s, 'defeat', response);
    assert.equal(settled.status, 'DEFEAT');
    assert.equal(settled.hub.money, prior.hub.money + settled.settlement.money);
    assert.equal(settled.hub.supplies, prior.hub.supplies + settled.settlement.supplies);
  }
  await heading.waitFor();
  await roundTrip(s, 'terminal', async () => {
    await heading.waitFor();
    return { heading: await heading.innerText() };
  });
  await reload(s, 'terminal-refresh');
  await s.restart('terminal-reopen');
  assert.deepEqual(stored(s), settled);
  assert.equal(s.result.api.filter(r => r.action === 'runs/sync-route-step').length, victory ? 0 : 1);
  check(s, 'terminal-stable', { status: settled.status, noExtraPayout: true, fixture: victory });
}
