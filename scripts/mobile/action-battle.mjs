// V4 and V7. All terminal states must result from ordinary on-screen commands.
// Only the opening state is installed, before node entry, via B02 start().
import assert from 'node:assert/strict';
import { tag } from './harness.mjs';
import { startBattle } from './baseline.mjs';
import { routeFixture } from './run-recovery-battle.mjs';
import { button, contestState, enter, finish, grass, map, masterThrow, moves, nextFrame, start }
  from './run-recovery-state.mjs';
import { claim, compete, judge, judgePage, openContest } from './contest-current.mjs';
import { ledger } from './action-state.mjs';
import { fresh } from './action-economy.mjs';

const prep = s => button(s.page, /出发冒险/);
const heading = (s, label) => s.page.getByRole('heading', { name: label });

function launch(s) {
  return { action: 'runs/start', control: prep(s), newRun: true,
    verify: (b, a, reply) => {
      assert(!b.run);
      assert.equal(a.run.status, 'ACTIVE');
      assert.equal(a.run.stage, 0);
      assert(!a.run.settlement && !a.run.active);
      assert(reply.selectable?.length > 0);
      assert.deepEqual(a.hall, b.hall);
      assert.deepEqual(a.rankings, b.rankings);
    },
    done: () => map(s).waitFor(),
    next: () => abandon(s) };
}
async function abandon(s, settled = false) {
  if (!settled) {
    const before = ledger(s);
    await s.tap(map(s), 'select-abandon');
    await s.tap(button(s.page, '继续冒险'), 'keep-run');
    await map(s).waitFor();
    assert.deepEqual(ledger(s), before);
    await s.tap(map(s), 'select-abandon-again');
  }
  return { action: 'runs/abandon', control: button(s.page, settled ? '再来一局' : '确认放弃'),
    verify: (b, a) => {
      assert(b.run);
      assert.deepEqual(a, { ...b, run: null });
    },
    done: () => prep(s).waitFor(),
    next: () => launch(s) };
}

function leaveRoute(s) {
  return { action: 'runs/complete-node', control: button(s.page, /^离开/),
    expect: body => assert.equal(body.nodeId, s.nodeId),
    verify: (b, a, reply, d) => {
      assert.equal(a.run.status, 'ACTIVE');
      assert.equal(a.run.active, null);
      assert.equal(a.run.current, s.nodeId);
      assert.equal(d.run.rooms, 1);
      assert.deepEqual(d.run.completed.added, [s.nodeId]);
      assert.equal(d.run.caught, 0);
      assert.deepEqual(a.profile.wild, b.profile.wild);
      assert(reply.selectable?.length > 0);
    },
    done: () => map(s).waitFor(), next: () => abandon(s) };
}

function terminal(s, win) {
  return { action: win ? 'runs/complete-node' : 'runs/sync-route-step', control: finish(s),
    expect: body => {
      assert.equal(body.nodeId, s.nodeId);
      assert.equal(body.outcome, win ? 'WIN' : 'LOSE');
    },
    verify: (b, a, _reply, d) => {
      assert.equal(b.run.status, 'ACTIVE');
      assert.equal(b.run.settlement, null);
      assert.equal(a.run.status, win ? 'VICTORY' : 'DEFEAT');
      const end = a.run.settlement;
      assert.equal(end.victory, win);
      assert.equal(d.money, end.money);
      assert.equal(d.supplies, end.supplies);
      assert.equal(a.profile.hall - b.profile.hall, Number(win));
      const ranked = ['AVERAGE', 'BRUTAL'].includes(a.run.difficulty);
      assert.equal(d.scores, Number(ranked));
      assert.equal(d.hall, Number(ranked && win));
      if (ranked) assert.equal(a.rankings[0].score, end.score);
      if (ranked && win) assert.equal(a.hall[0].score, end.score);
      if (win) assert.equal(a.run.badges, b.run.badges + 1);
    },
    done: () => heading(s, win ? /荣登名人堂/ : /冒险结算/).waitFor(),
    next: () => abandon(s, true), newRun: true };
}

async function route(s, kind) {
  const loss = kind === 'loss';
  await routeFixture(s, loss ? 'loss' : 'wild');
  if (kind === 'leave') return leaveRoute(s);
  const before = ledger(s);
  await startBattle(s);
  if (loss) {
    await s.tap(moves(s).first(), 'choose-memento');
    await s.tap(button(s.page, '出招'), 'use-memento');
    await finish(s).waitFor({ timeout: 18000 });
    assert.match(await finish(s).innerText(), /结算冒险/);
    assert.deepEqual(ledger(s), before);
    return terminal(s, false);
  }
  await masterThrow(s);
  assert.deepEqual(ledger(s), before);
  return { action: 'runs/sync-route-step', control: finish(s),
    expect: body => assert(body.nodeId === s.nodeId && body.outcome === 'CAUGHT' && body.caughtMon?.uid),
    verify: (b, a, _reply, changes) => {
      assert.equal(a.run.status, 'ACTIVE');
      assert.equal(a.run.active, s.nodeId);
      assert.equal(changes.run.caught, 1);
      assert.equal(changes.run.team.added.length, 1);
      assert.equal(changes.run.team.removed.length, 0);
      assert.equal(changes.wild.added.length, 1);
      assert.equal(a.run.bag.balls['master-ball'], b.run.bag.balls['master-ball'] - 1);
      const member = a.run.party.at(-1);
      assert.equal(member.iv, a.profile.wild[0].iv);
      assert.equal(member.species, a.profile.wild[0].species);
      assert.equal(a.run.counts[member.species], (b.run.counts[member.species] ?? 0) + 1);
      assert(a.run.progress[s.nodeId].deckCursor > (b.run.progress[s.nodeId]?.deckCursor ?? 0));
      assert(a.run.progress[s.nodeId].consumedSpotIds.length > 0);
    },
    done: () => grass(s).waitFor(),
    next: async current => {
      if (current) await enter(s, current, 'resume-after-capture');
      return leaveRoute(s);
    } };
}

async function contest(s, kind) {
  const row = await openContest(s), control = await compete(s, row);
  const award = { action: 'runs/complete-node', control: claim(s),
    expect: body => assert(body.nodeId === s.nodeId && body.contestAction === 'claim' &&
      tag(body.contestRunId) === row.saved.run),
    verify: (b, a, _reply, d) => {
      assert.equal(b.run.contest.outcome, 'CAUGHT');
      assert.equal(a.run.contest, null);
      assert.equal(a.run.active, null);
      assert.equal(d.run.money, b.run.contest.reward);
      assert.equal(d.run.rooms, 1);
      assert.equal(d.run.caught, 1);
      assert.equal(d.run.wins, 1);
      assert.deepEqual(d.run.completed.added, [s.nodeId]);
      assert.equal(d.wild.added.length, 1);
      assert.deepEqual(a.run.bag.balls, b.run.bag.balls);
      assert.equal(d.run.team.added.length, 1);
      assert.equal(a.run.party.at(-1).iv, a.profile.wild[0].iv);
    },
    done: () => map(s).waitFor(), next: () => abandon(s) };
  if (kind === 'award') {
    await judge(s, row, control);
    return award;
  }
  return { action: 'runs/catching-contest-submit', control,
    expect: body => assert(body.battle && tag(body.candidateId) === tag(row.entrant.id)),
    verify: (b, a) => {
      const score = a.run.contest;
      assert.equal(score.outcome, 'CAUGHT');
      assert.equal(score.reward, 1000);
      assert.equal(score.points, 395);
      assert(score.won && score.pending && !score.applied);
      assert.deepEqual(a, { ...b, run: { ...b.run, contest: score } });
    },
    done: async () => {
      row.scored = contestState(s, 'scored');
      await judgePage(s, row);
    },
    next: async current => {
      if (current) await enter(s, current, 'resume-scored');
      row.scored = contestState(s, 'verified-score');
      await judgePage(s, row);
      return award;
    } };
}

// A real final trainer generated on the server. The opposing team is never
// replaced, and neither the encounter result nor the reward is provided here.
async function champion(s, ranked) {
  const { createRogueMon } = await import('../../packages/battle-adapter/src/monFactory.ts');
  const data = await start(s, (r, _p, node) => {
    Object.assign(node, { roomType: 'BOSS', subType: undefined });
    Object.assign(r, { stage: 13, badges: 13, levelCap: 100, softLevelCap: 100,
      seed: 'b03-finale', difficulty: ranked ? 'AVERAGE' : 'EASY', battleFormat: 'SINGLES',
      pokedexVariant: 'POKEDEX_VARIANT_ROGUE_MODERN', activeCharms: [], activeCurses: [],
      rivalEncounterStages: [], bossTrainerIds: [], enemyGimmicksEnabled: false });
    r.party = ['mewtwo', 'reshiram', 'kyogre', 'dialga', 'yveltal', 'palkia'].map((speciesId, i) =>
      createRogueMon({ uid: 'b03_final_' + i, speciesId, level: 100, nature: 'Modest', fixedIv: 31,
        item: 'Life Orb', ability: 'Adaptability', rng: () => 0.2,
        customMoves: ['Psystrike', 'Water Spout', 'Astral Barrage', 'Eruption'] }));
    return { controlled: 'pre-fight stage 14, six level 100 test members, fixed IV, ability and offensive moves',
      ranked, bossGeneratedByServer: true, initialStatus: r.status };
  });
  const room = await enter(s, data, 'final-boss');
  assert(room.encounter?.enemyTeam?.length);
  const initial = ledger(s);
  await s.tap(button(s.page, /开始 Boss 战/), 'start-final-boss');
  const legal = moves(s).and(s.page.locator(':enabled')).first();
  const switcher = button(s.page, /^换人/), skip = button(s.page, /^跳过首领出场动画/);
  const turns = s.result.finalTurns = [];
  for (let n = 0; n < 80; n++) {
    await legal.or(switcher).or(finish(s)).or(skip).first().waitFor({ timeout: 18000 });
    if (await finish(s).isVisible()) break;
    if (await skip.isVisible()) {
      await s.tap(skip, 'skip-intro');
      await skip.waitFor({ state: 'hidden' });
      continue;
    }
    if (await switcher.isVisible()) {
      await s.tap(s.page.locator('button.wf-card.wf-card-interactive:enabled').first(), 'send-out');
      await nextFrame(s);
      continue;
    }
    if (!turns.length && await button(s.page, '跳过战斗动画').isVisible()) {
      await s.tap(button(s.page, '跳过战斗动画'), 'use-public-skip');
    }
    const choices = await moves(s).evaluateAll(cards => cards.flatMap((el, index) => {
      if (el.disabled) return [];
      const chart = { '没有效果': 0, '几乎无效': 0.25, '效果不好': 0.5, '效果绝佳': 2, '效果极佳': 4 };
      const hint = [...el.querySelectorAll('span[title]')].find(el => Object.hasOwn(chart, el.title));
      return [{ index, factor: chart[hint?.title] ?? 1 }];
    }));
    const choice = choices.sort((a, b) => b.factor - a.factor || a.index - b.index)[0];
    assert(choice);
    turns.push({ at: s.at(), ...choice });
    if (turns.length === 1) await s.shot('final-battle');
    const card = moves(s).nth(choice.index);
    if (await card.getAttribute('aria-pressed') !== 'true') await s.tap(card, 'select-final-move');
    await s.tap(button(s.page, '出招'), 'play-final-move');
    await button(s.page, '出招').waitFor({ state: 'hidden' });
  }
  assert(turns.length);
  assert.match(await finish(s).innerText(), /继续前进/);
  assert.deepEqual(ledger(s), initial);
  return terminal(s, true);
}

async function lap(s) {
  const { createRogueMon } = await import('../../packages/battle-adapter/src/monFactory.ts');
  await start(s, r => {
    const lead = createRogueMon({ uid: 'b03_lap', speciesId: 'mew', level: 100, customMoves: ['Memento'] });
    lead.currentHp = 1;
    const foe = createRogueMon({ uid: 'b03_foe', speciesId: 'mewtwo', level: 100, customMoves: ['Psychic'] });
    Object.assign(r, { stage: 13, levelCap: 100, difficulty: 'AVERAGE', battleFormat: 'SINGLES', party: [lead] });
    const opponent = { matchNumber: 1, championId: 'local-sample', profileId: 'local-sample', nickname: '本机测试队',
      equippedCardId: 'brendan', trainerSprite: 'brendan', sourceDifficulty: 'AVERAGE', battleFormat: 'SINGLES',
      campaignId: r.campaignId, bestStreak: 0, score: 0, isSelfMirror: false, isCrossDifficulty: false,
      isMilestoneBoss: false, partySpeciesIds: [foe.speciesId], partyShinyFlags: [false], enemyTeam: [foe], enabledGimmicks: [] };
    r.victoryLap = { active: true, difficulty: 'AVERAGE', streak: 0, cycle: 1, selfMirrorUsed: false,
      defeatedChampionIds: [], defeatedHistory: [], currentOpponent: opponent };
    return ['active AVERAGE lap first battle, 1 HP, Memento, isolated simulated opponent'];
  });
  const old = ledger(s);
  await moves(s).first().waitFor({ timeout: 15000 });
  await s.tap(moves(s).first(), 'lap-memento');
  await s.tap(button(s.page, '出招'), 'lap-command');
  const control = button(s.page, '结算连战');
  await control.waitFor({ timeout: 18000 });
  assert.deepEqual(old, ledger(s));
  return { action: 'runs/victory-lap/report', control,
    expect: body => assert.equal(body.outcome, 'LOSE'),
    verify: (_b, a, _reply, d) => {
      assert.equal(a.run.status, 'VICTORY');
      assert(!a.run.lap.active && a.run.lap.settlement);
      assert.equal(d.money, a.run.lap.money);
      assert.equal(d.supplies, a.run.lap.supplies + a.run.lap.milestones);
      assert.equal(d.laps, 0);
    },
    done: () => heading(s, /冠军连战终局/).waitFor(),
    next: () => abandon(s, true), newRun: true };
}

export async function battleAction(s, kind) {
  if (['capture', 'loss', 'leave'].includes(kind)) return route(s, kind);
  if (['score', 'award'].includes(kind)) return contest(s, kind);
  if (['win', 'casual'].includes(kind)) return champion(s, kind === 'win');
  if (kind === 'lap') return lap(s);
  if (kind === 'start') { await fresh(s); return launch(s); }
  assert.equal(kind, 'abandon');
  await start(s);
  return abandon(s);
}
