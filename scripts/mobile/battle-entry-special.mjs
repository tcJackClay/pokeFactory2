import assert from 'node:assert/strict';
import { appliedReply, responseFor } from './observation.mjs';
import { generateRentalParty } from '../../packages/battle-adapter/src/trainerBuilder.ts';
import { observe } from './baseline.mjs';
import { button, check, enter, map, nextFrame, reload, snapshot, start, stored } from './run-recovery-state.mjs';
import { emptyParty } from './revive-outcome-fixtures.mjs';
import { open } from './battle-entry-care.mjs';
import { accept, available, cancel, counters, dialog, pending, posts, result, submit, warn }
  from './battle-entry-state.mjs';

function simulator(down) {
  return (run, p, node) => {
    const note = emptyParty('BATTLE_SIM')(run, p, node);
    if (!down) return { ...note, source: 'live Fastify rental roll' };
    // Deliberate boundary only. Normal newly rolled rentals are healthy.
    const make = side => generateRentalParty('entry-rental-' + side, run.pokedexVariant, run.levelCap, 3, run.stage);
    const rentalParty = make('player');
    rentalParty.forEach(m => { m.currentHp = 0; });
    run.battleSimStateByNode = { [node.id]: { rentalParty, enemyTeam: make('enemy'),
      enemyName: '模拟训练家', trainerSprite: 'brendan', itemPrizeId: 'leftovers', itemPrizeNameZh: '吃剩的东西' } };
    return { ...note, source: 'controlled rental checkpoint, uncommitted wager, three fainted rentals' };
  };
}

async function rental(s, down) {
  const data = await start(s, simulator(down));
  const response = await open(s, data, 'sim');
  const squad = response.encounter.rentalParty;
  assert.equal(squad.length, 3);
  assert.equal(squad.every(m => m.currentHp === 0), down);
  const before = counters(s, 'sim-before');
  assert.equal(before.down, 1);
  const launch = button(s.page, '下注开战');
  const calls = posts(s);
  if (!down) {
    const receipt = await observe(s.page, 'runs/battle-sim-start', () => s.tap(launch, 'healthy-rentals'));
    await available(s).waitFor();
    const ready = counters(s, 'sim-locked', receipt.run);
    assert(!await dialog(s).isVisible());
    assert.equal(posts(s), calls + 1);
    assert.equal(ready.rental[0].wager, receipt.lockedWager);
    assert.deepEqual(ready.rental[0].order, before.rental[0].order);
    assert.deepEqual(ready.party, before.party);
    await s.shot('rentals-ready');
    check(s, 'sim-normal', { realTeamDown: true, rentalUsable: true, locks: 1 });
    return;
  }
  const list = s.page.locator('main div.grid.grid-cols-3 > button.flex.flex-col.items-center');
  await list.nth(1).waitFor();
  const names = () => list.allInnerTexts();
  const old = await names();
  await s.tap(list.nth(1), 'change-rental-lead');
  const swapped = await names();
  assert.notDeepEqual(swapped, old);
  await s.tap(button(s.page, /高额赏金/), 'cash-stake');
  await cancel(s, launch, 'rental-cancel', { rental: true });
  assert.deepEqual(await names(), swapped);
  assert.deepEqual(counters(s), before);
  check(s, 'rental-preview', { old, swapped, noLock: true });
  await warn(s, launch, 'rental-accept', { rental: true });
  const receipt = await observe(s.page, 'runs/battle-sim-start', () => accept(s));
  const locked = counters(s, 'wager-locked', receipt.run);
  assert.equal(receipt.lockedWager, 'money');
  assert.equal(locked.rental[0].wager, 'money');
  assert.equal(locked.money, before.money);
  await result(s, 'rental-unsaved');
  assert.equal(posts(s), calls + 1);
  const resumed = await enter(s, await reload(s, 'rental-refresh'), 'rental-resume');
  assert.deepEqual(resumed.encounter.rentalParty, squad);
  assert.deepEqual(counters(s), locked);
  await cancel(s, launch, 'cancel-locked', { rental: true });
  assert.deepEqual(counters(s), locked);
  await warn(s, launch, 'confirm-locked', { rental: true });
  const again = await observe(s.page, 'runs/battle-sim-start', () => accept(s));
  assert.deepEqual(counters(s, 'same-lock', again.run), locked);
  await result(s);
  const atRisk = posts(s);
  const [res] = await Promise.all([
    s.page.waitForResponse(responseFor(s, 'runs/complete-node')),
    s.tap(submit(s), 'settle-wager'),
  ]);
  const body = res.request().postDataJSON();
  assert.equal(body.outcome, 'LOSE');
  assert.equal(body.faintedInBattle, 0);
  assert.equal(body.battleSimWager, 'money');
  const out = await appliedReply(res);
  const after = counters(s, 'wager-paid', out.run);
  snapshot(s, 'wager-receipt', out);
  check(s, 'wager-settled', { outcome: body.outcome, status: res.status(), wager: body.battleSimWager,
    faintedInBattle: body.faintedInBattle, before: before.money, after: after.money, delta: after.money - before.money });
  assert.equal(res.status(), 200);
  assert.equal(after.status, 'ACTIVE');
  assert.equal(after.money, before.money - Math.floor(before.money * 0.4));
  assert.deepEqual(after.party, before.party);
  assert.equal(after.totalFainted, before.totalFainted);
  await map(s).waitFor();
  await s.shot('after-sim');
  const fresh = await reload(s, 'sim-refresh');
  assert.deepEqual(counters(s, 'sim-reloaded', fresh.run), after);
  assert.equal(posts(s), atRisk + 1);
}

export function lapStart(down) {
  return (run, p, node) => {
    const note = emptyParty('BOSS')(run, p, node);
    run.difficulty = 'AVERAGE';
    run.stage = 12;
    run.levelCap = run.softLevelCap = 100;
    run.levelOffset = 0;
    run.party = generateRentalParty('c02-lap-hero', run.pokedexVariant, 100, 3, 12);
    run.party.forEach(m => { m.currentHp = 0; });
    if (!down) run.party[1].currentHp = 1;
    const enemyTeam = generateRentalParty('c02-lap-rival', run.pokedexVariant, 100, 3, 12);
    const opponent = { matchNumber: 1, championId: 'local-sample', profileId: 'local-sample', nickname: '本机测试队',
      equippedCardId: 'brendan', trainerSprite: 'brendan', sourceDifficulty: 'AVERAGE', battleFormat: 'SINGLES',
      campaignId: run.campaignId, bestStreak: 0, score: 0, isSelfMirror: false, isCrossDifficulty: false,
      isMilestoneBoss: false, partySpeciesIds: enemyTeam.map(m => m.speciesId), partyShinyFlags: enemyTeam.map(m => m.shiny),
      enemyTeam, enabledGimmicks: [] };
    run.victoryLap = { active: true, difficulty: 'AVERAGE', streak: 0, cycle: 1, selfMirrorUsed: false,
      defeatedChampionIds: [], defeatedHistory: [], currentOpponent: opponent };
    return { ...note, mode: 'controlled AVERAGE singles VS checkpoint, synthetic opponent only',
      room: 'victory-lap', allDown: down, hp: run.party.map(m => m.currentHp), stage: run.stage };
  };
}

async function lap(s, down) {
  const data = await start(s, lapStart(down));
  const initial = counters(s, 'lap-start', data.run);
  const calls = posts(s);
  const prompt = s.page.getByText('全队濒死 · 轻点查看开战后果');
  const card = s.page.locator('main div[role=button][tabindex="0"]').filter({ hasText: /冠军连战 · 第/ });
  if (!down) {
    assert(!await prompt.isVisible());
    await available(s).waitFor({ timeout: 13000 });
    assert(!await dialog(s).isVisible());
    assert.equal(posts(s), calls);
    check(s, 'auto-lap', { direct: true, activeReserve: true });
    await s.shot('auto-lap');
    return;
  }
  const idle = async label => {
    await s.page.waitForTimeout(2850);
    assert(await prompt.isVisible());
    assert(!await dialog(s).isVisible());
    assert(!await button(s.page, '整备').isVisible());
    assert(!await pending(s).isVisible());
    assert.deepEqual(counters(s), initial);
    assert.equal(posts(s), calls);
    check(s, label, { idleMs: 2850, locked: true, sameOpponent: true });
    await s.shot(label);
  };
  await idle('lap-wait');
  await cancel(s, card, 'lap-keyboard', { lap: true, key: 'Enter', how: 'escape' });
  await idle('lap-after-cancel');
  await warn(s, card, 'lap-touch', { lap: true });
  await accept(s);
  await result(s);
  assert.equal(await submit(s).innerText(), '结算连战');
  assert.equal(posts(s), calls);
  assert.deepEqual(counters(s), initial);
  const [res] = await Promise.all([
    s.page.waitForResponse(responseFor(s, 'runs/victory-lap/report')),
    s.tap(submit(s), 'submit-lap'),
  ]);
  const receipt = await appliedReply(res), body = res.request().postDataJSON();
  assert.equal(body.outcome, 'LOSE');
  assert.equal(res.status(), 200);
  const after = counters(s, 'lap-receipt', receipt.run);
  const settled = snapshot(s, 'lap-saved', receipt);
  assert(receipt.ended);
  assert(!after.lap.active);
  assert.equal(after.lap.settledWins, 0);
  assert.equal(after.status, 'VICTORY');
  assert.deepEqual(after.party, initial.party);
  await s.page.getByRole('heading', { name: /冠军连战终局/ }).waitFor();
  await nextFrame(s);
  await s.shot('lap-over');
  const fresh = await reload(s, 'lap-refresh');
  assert.deepEqual(counters(s, 'lap-reloaded', fresh.run), after);
  assert.deepEqual(stored(s), settled);
  assert.equal(posts(s), calls + 1);
  check(s, 'lap-final', { outcome: body.outcome, previousVictoryPreserved: true, streak: 0, reports: 1 });
}

export const specialCases = {
  'entry-rental': [360, s => rental(s, false)],
  'entry-rental-down': [390, s => rental(s, true)],
  'entry-lap': [390, s => lap(s, true)],
  'entry-lap-live': [360, s => lap(s, false)],
};
