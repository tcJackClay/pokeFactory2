// Issue 16. Supplements B02's anonymous state with server-maintained counters.
// Reads only the current lab's local SQLite file, never the user's data.
import assert from 'node:assert/strict';
import { appliedReply, responseFor } from './observation.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { ROOT, tag } from './harness.mjs';
import { button, check, moves, nextFrame, reload, snapshot, stored } from './run-recovery-state.mjs';

export const dialog = s => s.page.getByRole('dialog', { name: /全队濒死|租借队全员濒死/ });
export const pending = s => s.page.getByRole('heading', { name: '无人可出战，战败' });
export const submit = s => button(s.page, /^(结算冒险|确认战果|结算连战|结算赌注并返回)$/);
export const posts = s => s.result.apiRequests.filter(a => a.method === 'POST').length;
export const available = s => moves(s).and(s.page.locator(':enabled')).first();

export async function showScore(s, run) {
  const details = s.page.locator('details').filter({ hasText: '积分明细拆解' });
  await s.tap(details.locator('summary'), 'expand-score');
  const text = await details.innerText();
  const { baseTotal, totalMult, baseItems } = run.settlement.scoreBreakdown;
  const loss = baseItems.find(item => item.labelZh.includes('阵亡'));
  check(s, 'score-visible', { text, baseTotal, totalMult, score: run.settlement.score,
    penalty: loss?.points ?? 0, fainted: run.stats.faintedCount, baseItems });
  await s.shot('score');
  assert(text.includes(baseTotal.toLocaleString('en-US')));
  if (loss) assert(text.includes(loss.detailZh) && text.includes(loss.points.toLocaleString('en-US')));
  assert.equal(loss?.points ?? 0, -Math.min(6000, run.stats.faintedCount * 500) || 0);
}

export function countState(run) {
  return {
    run: tag(run.id), status: run.status, badges: run.badges, money: run.money,
    party: run.party.map(m => [tag(m.uid), m.currentHp]), down: run.party.filter(m => !m.currentHp).length,
    totalFainted: run.stats.faintedCount, extraLives: run.activeCharms.filter(x => x === 'charm_extra_life').length,
    rental: Object.entries(run.battleSimStateByNode ?? {}).map(([id, room]) => ({
      node: id, wager: room.lockedWager ?? null, order: room.rentalParty.map(m => [tag(m.uid), m.currentHp]),
      opposition: tag(JSON.stringify(room.enemyTeam.map(m => m.uid))),
    })),
    lap: run.victoryLap ? { active: run.victoryLap.active, wins: run.victoryLap.streak,
      settledWins: run.victoryLap.settlement?.totalWins ?? null,
      opponent: run.victoryLap.currentOpponent ? tag(run.victoryLap.currentOpponent.championId) : null } : null,
    balls: run.bag.balls, revives: [run.bag.heals.revive ?? 0, run.bag.heals['max-revive'] ?? 0],
    active: run.activeNodeId ?? null, settlement: run.settlement ? {
      amount: run.settlement.hubMoneyAwarded, supplies: run.settlement.buildingSuppliesAwarded,
      won: run.settlement.isVictory, score: run.settlement.score } : null,
  };
}

export function counters(s, label, netRun) {
  const { cwd, dbPath } = s.lab;
  assert.equal(path.dirname(cwd), path.join(ROOT, '.mobile-lab.local'));
  assert.match(path.basename(cwd), /^run-[a-z0-9]+$/i);
  assert.equal(fs.realpathSync(dbPath), path.join(cwd, 'data', 'rogue.sqlite'));
  assert(s.visitor && tag(s.visitor) === s.result.guest);
  const db = new DatabaseSync(dbPath, { readOnly: true, timeout: 3000 });
  try {
    const run = JSON.parse(db.prepare('SELECT payload FROM runs WHERE profile_id=?').get(s.visitor).payload);
    assert(run.profileId === s.visitor && tag(run.id) === s.result.embark.run);
    const value = countState(run);
    if (netRun) assert.deepEqual(countState(netRun), value, 'Server response differs from SQLite');
    if (label) check(s, label, { ...value, matchedNetwork: !!netRun });
    return value;
  } finally { db.close(); }
}

export async function warn(s, trigger, label, option = {}) {
  const before = stored(s), calls = posts(s);
  const count = counters(s);
  const target = typeof trigger === 'function' ? trigger() : trigger;
  if (option.key) {
    await target.focus();
    await s.page.keyboard.press(option.key);
  } else await s.tap(target, label, { animated: !!option.animated });
  await dialog(s).waitFor();
  const text = await dialog(s).innerText();
  const back = button(dialog(s), '返回');
  assert(await back.evaluate(el => document.activeElement === el), 'Cancel is the initial focus');
  assert.match(text, option.evade ? /绕行失败会立即战败/ : /开战后会立即战败/);
  const effect = option.lap ? /结束冠军连战/ : option.rental ? /落败结算赌注/
    : count.extraLives ? /消耗一枚复活护符/ : /本次冒险将结束/;
  assert.match(text, effect);
  assert.equal(text.includes('复活队员'), !option.lap && !option.rental && count.revives.some(Boolean));
  assert.equal(posts(s), calls);
  assert.deepEqual(stored(s), before);
  check(s, label, { text, initialCancelFocus: true, zeroWrites: true, key: option.key });
  await s.shot(label);
  return { calls, before, count, target };
}

export async function cancel(s, trigger, label, option = {}) {
  const { calls, before, count, target } = await warn(s, trigger, label, option);
  if (option.how === 'escape') await s.page.keyboard.press('Escape');
  else if (option.how === 'backdrop') await s.page.touchscreen.tap(10, 100);
  else await s.tap(button(dialog(s), option.how === 'close' ? '关闭' : '返回'), label + '-cancel');
  await dialog(s).waitFor({ state: 'hidden' });
  await target.waitFor();
  await nextFrame(s);
  assert.equal(posts(s), calls);
  assert.deepEqual(stored(s), before);
  assert.deepEqual(counters(s), count);
  assert(!await pending(s).isVisible());
  check(s, label + '-returned', { originVisible: true, how: option.how ?? 'return', zeroWrites: true,
    triggerFocused: await target.evaluate(el => document.activeElement === el) });
  await s.shot(label + '-back');
}

export async function accept(s, option = {}) {
  const choice = button(dialog(s), option.evade ? '尝试绕行' : '仍然开战');
  await s.tap(choice, 'accept-warning');
  await dialog(s).waitFor({ state: 'hidden' });
}

export async function result(s, label = 'pending-result') {
  await pending(s).waitFor({ timeout: 12000 });
  await submit(s).waitFor();
  const lines = (await s.page.getByRole('tabpanel', { name: '战报' }).innerText()).split('\n');
  assert(lines.some(l => /失去了战斗能力/.test(l)));
  const controls = await button(s.page, /^(招式|道具|逃跑|换人!|宝可梦|出招)$/).count();
  assert.equal(controls, 0);
  assert(!await available(s).isVisible());
  const title = await pending(s).locator('..').innerText();
  assert.match(title, /0 EXP.*₽0|结算赌注/);
  check(s, label, { title, lines, controls, action: await submit(s).innerText() });
  await s.shot(label);
}

export async function confirmLoss(s, endpoint, expectedNew = 0, options = {}) {
  const before = counters(s, 'state-before-submit');
  const prior = snapshot(s, 'before-submit');
  const calls = posts(s);
  const [res] = await Promise.all([
    s.page.waitForResponse(responseFor(s, 'runs/' + endpoint)),
    s.tap(submit(s), 'save-result'),
  ]);
  const body = res.request().postDataJSON();
  const data = await appliedReply(res);
  check(s, 'submission', { endpoint, status: res.status(), outcome: body.outcome,
    faintedInBattle: body.faintedInBattle, reward: body.moneyDelta, battleKind: body.battleKind,
    party: body.party?.map(m => [tag(m.uid), m.currentHp]), wild: body.wildSpeciesId,
    progress: body.progress, gatekeeper: body.isRivalGatekeeper ?? false });
  assert.equal(res.status(), 200);
  const after = counters(s, 'server-and-db', data.run);
  const saved = snapshot(s, 'saved-result', data);
  const delta = after.totalFainted - before.totalFainted;
  const deltaOk = delta === expectedNew;
  check(s, 'count-check', { expectedNew, priorDown: before.down, reported: body.faintedInBattle,
    serverBefore: before.totalFainted, serverAfter: after.totalFainted, serverDelta: delta, deltaOk });
  assert.equal(body.outcome, 'LOSE');
  assert.equal(body.moneyDelta, 0);
  assert.equal(body.faintedInBattle, expectedNew);
  assert.equal(after.badges, before.badges);
  assert.deepEqual(after.balls, before.balls);
  assert.deepEqual(after.revives, before.revives);
  assert.equal(after.money, before.money);
  if (before.extraLives) {
    assert(data.extraLifeTriggered);
    assert.equal(after.extraLives, before.extraLives - 1);
    assert.equal(after.status, 'ACTIVE');
    assert(!after.settlement);
    assert(saved.party.every((m,i) => m.hp === saved.caps[i].hp && !m.status));
    assert.deepEqual(saved.hub, prior.hub);
    await nextFrame(s);
  } else {
    assert.equal(after.status, 'DEFEAT');
    assert.equal(after.settlement.won, false);
    assert.equal(saved.hub.money, prior.hub.money + saved.settlement.money);
    assert.equal(saved.hub.supplies, prior.hub.supplies + saved.settlement.supplies);
    await s.page.getByRole('heading', { name: /冒险结算/ }).waitFor();
  }
  await s.shot('saved-result');
  if (after.status === 'DEFEAT') await showScore(s, data.run);
  assert.equal(posts(s), calls + 1);
  const fresh = await reload(s, 'after-final-refresh');
  assert.deepEqual(counters(s, 'refreshed-counters', fresh.run), after);
  check(s, 'once', { extraLife: !!data.extraLifeTriggered, sameRun: before.run === after.run,
    writes: posts(s) - calls, totalsMatchDb: true, status: after.status });
  if (options.followup) await options.followup(fresh, data);
  assert.equal(delta, expectedNew, 'Server counted a member who started the battle fainted');
}

export async function confirmEntry(s, trigger, endpoint, option = {}) {
  const { before, count, calls } = await warn(s, trigger, 'confirm-entry', option);
  await accept(s, option);
  await result(s);
  assert.equal(posts(s), calls);
  assert.deepEqual(stored(s), before);
  assert.deepEqual(counters(s), count);
  await confirmLoss(s, endpoint, 0, option);
}
