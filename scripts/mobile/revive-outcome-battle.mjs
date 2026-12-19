// Public UI observations only. No state injection after start(), forced calls,
// network mocks, action replays, raw responses or browser credentials.
import assert from 'node:assert/strict';
import { appliedReply, responseFor } from './observation.mjs';
import { tag } from './harness.mjs';
import { button, check, enter, finish, map, moves, nextFrame, reload, snapshot, start, stored }
  from './run-recovery-state.mjs';
import { honey, boss } from './revive-outcome-fixtures.mjs';
import { counters, showScore } from './battle-entry-state.mjs';
import { observe } from './baseline.mjs';

const active = (s, label) => button(s.page, label).and(s.page.locator(':enabled'));
const enabledMoves = s => moves(s).and(s.page.locator(':enabled'));
const forced = s => active(s, /换人[!！]/);
const panel = s => s.page.getByRole('tabpanel', { name: '战报' });

export async function launchBoss(s) {
  await s.tap(button(s.page, /开始 Boss 战/), 'fight-boss');
  const intro = button(s.page, '跳过首领出场动画');
  await intro.or(button(s.page, '招式')).first().waitFor();
  if (await intro.isVisible()) await s.tap(intro, 'skip-intro');
}

export async function ready(s) {
  await enabledMoves(s).first().waitFor();
  await s.tap(button(s.page, '跳过战斗动画'), 'public-skip');
  await nextFrame(s);
  await frame(s, 'opening');
}

async function captureHud(s) {
  // Read the two public, rendered health bars. Never infer hidden enemy HP.
  const bars = await s.page.getByText('HP', { exact: true }).evaluateAll(els =>
    els.filter(el => el.offsetWidth).map(el => {
      const bar = el.nextElementSibling;
      const fill = bar?.lastElementChild;
      return { target: fill?.style.width, fillPx: fill?.getBoundingClientRect().width,
        totalPx: bar?.getBoundingClientRect().width };
    }));
  return { at: s.at(), bars, lines: (await panel(s).innerText()).split('\n').filter(Boolean),
    forced: await forced(s).isVisible(), moves: await enabledMoves(s).count(),
    terminal: await finish(s).isVisible() };
}

export async function frame(s, label) {
  await nextFrame(s);
  const reading = await captureHud(s);
  (s.result.frames ??= {})[label] = reading;
  await s.shot(label);
  return reading;
}

export async function choose(s, text, label) {
  const choice = enabledMoves(s).filter({ hasText: text });
  await s.tap(choice, label + '-move');
  const confirm = button(s.page, '出招');
  await s.tap(confirm, label + '-commit');
  await confirm.waitFor({ state: 'hidden' });
  await finish(s).or(forced(s)).or(enabledMoves(s)).first().waitFor({ timeout: 18000 });
}

export async function switchInto(s, name, label, expectedHp) {
  await forced(s).waitFor();
  assert(await button(s.page, '招式').isDisabled());
  assert(await button(s.page, '道具').isDisabled());
  const card = s.page.locator('button:enabled').filter({ hasText: name }).filter({ hasText: expectedHp });
  await card.waitFor();
  check(s, label + '-available', { choice: (await card.innerText()).split('\n'), forced: true });
  await frame(s, label);
  await s.tap(card, label + '-confirm');
  await enabledMoves(s).first().waitFor();
}

async function resultFrames(s, win, doubleKO) {
  await finish(s).waitFor();
  const heading = s.page.getByRole('heading', { name: win ? /战斗胜利/ : /全队阵亡/ });
  await heading.waitFor();
  const initial = await frame(s, 'result-first');
  await s.page.waitForTimeout(1000);
  const stable = await frame(s, 'result-stable');
  assert.deepEqual(initial.lines, stable.lines);
  assert(stable.terminal && !stable.forced && !stable.moves);
  assert.equal(stable.bars.length, 2);
  assert(stable.bars.every(b => b.totalPx > 0));
  assert.equal(stable.bars.filter(b => b.fillPx === 0).length, doubleKO ? 2 : 1);
  assert.match(stable.lines.at(-1), win ? /战斗胜利.*1100/ : /全部宝可梦都失去了战斗能力/);
  assert.match(await heading.locator('..').innerText(), win ? /₽1100/ : /₽0/);
  return stable.lines;
}

async function confirm(s, before, win, count, item = null) {
  counters(s, 'first-pending');
  assert.deepEqual(stored(s), before, 'State changed before the player confirmed');
  assert(!s.result.api.some(r => r.action === 'runs/complete-node'));
  const [res] = await Promise.all([
    s.page.waitForResponse(responseFor(s, 'runs/complete-node')),
    s.tap(finish(s), 'confirm-result'),
  ]);
  assert.equal(res.status(), 200);
  const body = res.request().postDataJSON();
  const data = await appliedReply(res);
  const receipt = { status: res.status(), outcome: body.outcome, money: body.moneyDelta,
    faintedInBattle: body.faintedInBattle, party: body.party.map(m => [tag(m.uid), m.currentHp]),
    revive: body.bag.heals.revive ?? 0, maxRevive: body.bag.heals['max-revive'] ?? 0,
    server: data.run.status, fainted: data.run.stats.faintedCount, badge: data.run.badges,
    balance: data.run.money, released: data.releasedMons?.length ?? 0 };
  check(s, 'receipt', receipt);
  const after = snapshot(s, 'saved', data);
  assert.equal(receipt.outcome, win ? 'WIN' : 'LOSE');
  assert.equal(receipt.faintedInBattle, count, 'Count individual members, not repeated KOs');
  assert.equal(receipt.fainted, count);
  assert.equal(receipt.released, 0);
  assert.equal(receipt.money, win ? 1100 : 0);
  assert.equal(after.money, before.money + receipt.money);
  assert.equal(after.badges, before.badges + Number(win));
  assert.equal(after.stage, before.stage + Number(win));
  assert.equal(after.won, before.won + Number(win));
  assert.equal(after.status, win ? 'ACTIVE' : 'DEFEAT');
  assert.equal(after.party.length, count);
  assert(after.party.every(m => m.hp === 0));
  assert.deepEqual(after.party.map(m => [m.uid, m.hp]).sort(), receipt.party.toSorted());
  assert.deepEqual(after.party.map(m => m.uid).sort(), before.party.map(m => m.uid).sort());
  assert.equal(after.bag.heals.revive ?? 0, receipt.revive);
  assert.equal(after.bag.heals['max-revive'] ?? 0, receipt.maxRevive);
  if (item) assert.equal(before.bag.heals[item] - after.bag.heals[item], 1);
  if (win) {
    assert.equal(after.settlement, null);
    assert.equal(after.bag.heals.revive, before.bag.heals.revive);
    await map(s).waitFor();
  } else {
    assert.equal(after.settlement.victory, false);
    assert.equal(after.hub.money, before.hub.money + after.settlement.money);
    assert.equal(after.hub.supplies, before.hub.supplies + after.settlement.supplies);
    await s.page.getByRole('heading', { name: /冒险结算/ }).waitFor();
  }
  await s.shot('saved');
  counters(s, 'first-saved-count', data.run);
  if (!win) await showScore(s, data.run);
  const restored = await reload(s, 'after-refresh');
  assert.equal(restored.run.stats.faintedCount, count);
  assert.deepEqual(stored(s), after);
  assert.equal(s.result.api.filter(r => r.action === 'runs/complete-node').length, 1);
  check(s, 'once-and-reloaded', { sameState: true, sameRun: after.run, writes: 1 });
  return restored;
}

export async function repeated(s, { orb = false, reserve = false, item = 'revive' } = {}) {
  const data = await start(s, honey({ orb, reserve, item }));
  const encounter = await enter(s, data, 'honey');
  assert.equal(encounter.honeyTree.attractedMon.speciesId, 'dugtrioalola');
  assert.equal(encounter.honeyTree.attractedMon.item, orb ? 'Life Orb' : '');
  assert(!encounter.honeyTree.usedPaidBait);
  const before = snapshot(s, 'locked');
  assert.equal(before.money, s.result.snapshots.fixture.money);
  await s.tap(button(s.page, '遭遇').last(), 'start-honey');
  await ready(s);
  if (orb) {
    await choose(s, '水流喷射', 'jet');
    const turn = await frame(s, 'jet');
    assert(turn.lines.some(l => /水流喷射/.test(l)));
    assert(turn.lines.some(l => /生命宝珠/.test(l)));
  }
  await choose(s, '水炮', 'first');
  await switchInto(s, '迷唇姐', 'first-faint', '229/229');
  await s.tap(button(s.page, '道具'), 'bag');
  await s.tap(button(s.page, /恢复药/), 'heals');
  const label = item === 'max-revive' ? '活力块' : '活力碎片';
  const medicine = active(s, new RegExp(label));
  await medicine.scrollIntoViewIfNeeded();
  await s.shot('medicine');
  await s.tap(medicine, 'revive');
  const expected = orb ? '145/290' : item === 'max-revive' ? '41/41' : '20/41';
  await switchInto(s, '玛力露丽', 'revived', expected);
  const returned = await frame(s, 'return');
  assert(returned.lines.some(l => l.includes(label) && /玛力露丽 重新恢复/.test(l)));
  await choose(s, '水炮', 'second');
  if (reserve) {
    await switchInto(s, '鲤鱼王', 'second-faint', /\d+\/\d+/);
    await choose(s, '跃起', 'reserve');
  }
  const lines = await resultFrames(s, false, orb);
  const events = lines.map((line, index) => ({ line, index }));
  const faints = events.filter(e => /我方 玛力露丽 倒下/.test(e.line));
  const revived = events.find(e => /玛力露丽 重新恢复/.test(e.line));
  assert.equal(faints.length, 2);
  assert(faints[0].index < revived.index && revived.index < faints[1].index);
  assert.equal(lines.filter(l => /生命宝珠/.test(l)).length, orb ? 4 : 0);
  if (orb) assert(lines.findIndex(l => /敌方 .*倒下/.test(l)) > faints[1].index);
  await confirm(s, before, false, reserve ? 3 : 2, item);
  if (orb) {
    const score = s.result.checks.find(c => c.name === 'score-visible');
    assert.deepEqual([score.fainted, score.penalty, score.baseTotal, score.score], [2, -1000, 7000, 4463]);
  }
}

export async function legalWin(s, stock) {
  const data = await start(s, boss(stock));
  counters(s, 'first-start', data.run);
  const encounter = await enter(s, data, 'boss-first');
  const enemy = encounter.encounter.enemyTeam.map(m => m.speciesId);
  check(s, 'boss-generated', { enemy, kind: encounter.encounter.kind });
  assert.deepEqual(enemy, ['dottler', 'crustle', 'nymble']);
  const before = snapshot(s, 'locked');
  await launchBoss(s);
  await ready(s);
  for (const i of [1, 2, 3]) {
    await choose(s, '喷射火焰', 'blast-' + i);
    if (i < 3) {
      await frame(s, 'recoil-' + i);
      await s.page.getByText((15 - i * 5) + '/59', { exact: true }).first().waitFor();
    }
  }
  const lines = await resultFrames(s, true, true);
  assert.equal(lines.filter(l => /我方 .*生命宝珠/.test(l)).length, 3);
  assert.equal(lines.filter(l => /敌方 .*倒下/.test(l)).length, 3);
  assert.match(lines.at(-4), /敌方 .*倒下/);
  assert.match(lines.at(-3), /我方 .*生命宝珠/);
  assert.match(lines.at(-2), /我方 .*倒下/);
  const restored = await confirm(s, before, true, 1);
  const choices = restored.run.nodes.filter(n => restored.selectableNodeIds.includes(n.id));
  check(s, 'next-options', { choices: choices.map(n => [n.id, n.roomType, n.subType]) });
  assert(choices.length > 0);
  return restored;
}
