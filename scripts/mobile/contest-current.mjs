// V9 plus the browser-visible part of V10–11. All action controls are real.
// Only fixture() and an optional initial customization can write test data.
import assert from 'node:assert/strict';
import { matchesApi } from './observation.mjs';
import { tag } from './harness.mjs';
import { observe } from './baseline.mjs';
import { button, check, contestState, enter, map, moves, reload, roundTrip, start } from './run-recovery-state.mjs';
import { complete, dropped, submitScore } from './run-recovery-network.mjs';
import { versusCapture } from './contest-history.mjs';

export const claim = s => button(s.page, /^领取奖励/);
export const challenge = s => button(s.page, /挑战/).filter({ hasText: /Lv\./ });
const signed = s => s.page.getByRole('status').filter({ hasText: /成绩已保存，领奖时应用队伍变动/ });
const legacy = s => s.page.getByRole('status').filter({ hasText: /旧记录未包含战后调整/ });

function watch(s) {
  s.page.on('request', req => {
    const name = [submitScore, complete].find(endpoint => matchesApi(req, s, 'runs/' + endpoint));
    if (!name) return;
    const d = req.postDataJSON();
    s.result.attempts.push({ at: s.at(), name, action: d.contestAction ?? null, outcome: d.outcome,
      caught: tag(d.caughtMon?.uid), candidate: tag(d.candidateId),
      battle: !!d.battle, expected: !!d.expected, choice: d.battle?.choice?.kind, replace: tag(d.battle?.choice?.uid),
      pp: d.battle?.party?.[0]?.moves.map(m => m.pp), potion: d.battle?.heals?.potion,
      copiesBalls: !!d.battle?.balls, run: tag(d.contestRunId) });
  });
}
const count = (s, name) => s.result.attempts.filter(r => r.name === name).length;
const pp = member => member.moves.map(m => m[1]);

export async function openContest(s, options = {}) {
  const { full = false, kind = 'capture', choice = full ? 'eevee' : 'join', customize } = options;
  const index = kind === 'runnerup' ? 2 : 0;
  const { fixture } = await import('./contest-recovery.mjs');
  s.result.attempts = [];
  watch(s);
  const data = await start(s, (run, profile, node) => {
    const notes = fixture(run, node, full);
    if (kind === 'ko' || kind === 'lose') {
      const lose = kind === 'lose';
      if (lose) run.party[0].currentHp = 1;
      run.party[0].moves = [{ id: lose ? 'memento' : 'dragonrage', name: lose ? 'Memento' : 'Dragon Rage',
        type: lose ? 'Dark' : 'Dragon', category: lose ? 'Status' : 'Special',
        target: 'normal', basePower: 0, accuracy: 100, pp: 10, maxPp: 10 }];
      notes.lead = lose ? 'Lv.15 Memento 1 HP' : 'Lv.15 Dragon Rage';
    }
    if (customize) notes.extra = customize(run, profile);
    return notes;
  });
  if (options.beforeEntry) await options.beforeEntry(s, data);
  const room = await enter(s, data, 'contest');
  const contest = room.catchingContest;
  const saved = contestState(s, 'entered');
  assert.equal(saved.checkpoint.candidates, tag(JSON.stringify(contest)));
  assert.equal(saved.checkpoint.score, null);
  assert.equal(contest.contestBalls, 3);
  const entrant = contest.candidates[index];
  assert.equal(entrant.mon.speciesId, index ? 'salandit' : 'horsea');
  const { run, active, hub, ...input } = s.result.snapshots.entered;
  const fixtureHash = tag(JSON.stringify({ input, candidates: saved.checkpoint.candidates }));
  check(s, 'matched-opening', { full, choice, kind, fixtureHash, candidates: saved.checkpoint.candidates,
    target: saved.checkpoint.target, species: entrant.mon.speciesId, ivs: tag(JSON.stringify(entrant.mon.ivs)),
    uid: tag(entrant.mon.uid), level: entrant.mon.level, balls: contest.contestBalls });
  await challenge(s).nth(index).waitFor();
  await s.shot('options');
  return { ...options, full, choice, kind, index, saved, entrant, fixtureHash };
}

export async function compete(s, row) {
  await s.tap(challenge(s).nth(row.index), 'challenge');
  let control;
  if (['capture', 'runnerup'].includes(row.kind)) {
    const { battle } = await import('./contest-recovery.mjs');
    control = await battle(s, row.full, row.choice);
  } else {
    await moves(s).first().waitFor();
    await s.shot('first-turn');
    if (row.kind === 'fled') {
      await s.tap(button(s.page, '逃跑'), 'flee');
      await s.page.getByRole('heading', { name: '已脱离战斗' }).waitFor({ timeout: 18000 });
    } else {
      await s.tap(moves(s).first(), 'choose-move');
      await s.tap(button(s.page, '出招'), 'commit-turn');
    }
    control = button(s.page, row.kind === 'lose' ? /^结算冒险/ : /^继续前进/);
  }
  await control.waitFor({ timeout: 18000 });
  if (!s.before && row.kind !== 'lose') {
    await s.page.getByText(/待确认.*先提交成绩/).first().waitFor();
    assert(!await claim(s).isVisible());
  }
  await s.shot('actual-result');
  assert.deepEqual(contestState(s, 'before-score'), row.saved);
  return control;
}

export async function judgePage(s, row) {
  await claim(s).waitFor();
  assert.equal(await challenge(s).count(), 0);
  if (s.before) return;
  if (row.isLegacy) {
    await legacy(s).waitFor();
    assert.equal(await signed(s).count(), 0);
    return;
  }
  await signed(s).waitFor();
  const destinations = { join: '领取时加入本局队伍', eevee: '领取时替换伊布', pikachu: '领取时替换皮卡丘',
    safari: '仅送往原野区' };
  if (row.scored.capture) assert((await signed(s).innerText()).includes(destinations[row.choice]));
}

export async function judge(s, row, control) {
  const lost = row.path === 'lost-score';
  const result = lost ? await dropped(s, submitScore, 'lost-score', control)
    : { reply: await observe(s.page, 'runs/catching-contest-submit', () => s.tap(control, 'score')) };
  const scored = contestState(s, 'scored', result.reply);
  row.scored = scored;
  const { checkpoint, pending, capture } = scored;
  const { score } = checkpoint;
  const request = s.result.attempts.find(r => r.name === submitScore);
  assert.equal(count(s, submitScore), 1);
  assert.equal(request.battle, !s.before);
  assert.equal(request.expected, !s.before);
  assert.equal(request.copiesBalls, false);
  assert.equal(request.candidate, tag(row.entrant.id));
  assert.equal(score.outcome, row.kind === 'ko' ? 'WIN' : row.kind === 'fled' ? 'FLED' : 'CAUGHT');
  assert.equal(score.speciesId, row.entrant.mon.speciesId);
  assert.equal(checkpoint.candidates, row.saved.checkpoint.candidates);
  assert.equal(scored.scoreHash, tag(JSON.stringify(result.reply.settledResult)));
  assert.equal(score.reward, ({ capture: 1000, runnerup: 150, ko: 100, fled: 0 })[row.kind]);
  assert.equal(score.won, row.kind === 'capture');
  if (score.won) assert.equal(score.total, 395);
  if (score.outcome === 'CAUGHT') {
    assert.equal(capture.iv, tag(JSON.stringify(row.entrant.mon.ivs)));
    assert.equal(capture.uid, tag(row.entrant.mon.uid));
    assert.equal(capture.shiny, !!row.entrant.mon.shiny);
  } else assert.equal(capture, null);
  for (const key of ['members', 'bag', 'money', 'safari', 'hub', 'hubStats', 'active', 'caught', 'won', 'rooms',
    'completed', 'gimmicks', 'fallen', 'fainted', 'speciesCatchCounts']) {
    assert.deepEqual(scored[key], row.saved[key], 'Premature application at scoring: ' + key);
  }
  assert(!scored.applied);
  if (row.isLegacy) assert.equal(pending, null);
  else {
    assert.equal(pending.version, 1);
    assert(pending.sameRun && pending.sameNode);
    assert.equal(pending.candidate, request.candidate);
    assert.deepEqual(pending.party.map(m => m.uid), row.saved.members.map(m => m.uid));
    const expected = !capture ? 'none' : row.full && row.choice !== 'safari' ? 'replace' : row.choice;
    assert.equal(pending.choice, expected);
    assert.equal(request.choice, expected);
    if (expected === 'replace') {
      assert.equal(pending.replacing, row.saved.members.find(m => m.species === row.choice).uid);
      assert.equal(request.replace, pending.replacing);
    }
    if (capture) {
      assert.equal(pending.heals.potion, 1);
      assert.deepEqual(pp(pending.party[0]), [14, 39]);
      assert.deepEqual(request.pp, [14, 39]);
      assert.equal(request.potion, 1);
    }
  }
  check(s, 'score-is-reservation', { afterConfirmation: false, legacy: !!row.isLegacy, unchangedBeforeClaim: true });
  if (lost) await reopen(s, row, result.restored);
  else {
    await judgePage(s, row);
    await s.shot('awaiting-prize');
  }
}

export async function reopen(s, row, current) {
  assert.equal(tag(JSON.stringify(current.run.catchingContestByNode[s.nodeId].settledResult)), row.scored.scoreHash);
  const room = await enter(s, current, 'reopen');
  assert.equal(tag(JSON.stringify(room.catchingContestSettled)), row.scored.scoreHash);
  assert.deepEqual(contestState(s, 'resumed'), row.scored);
  await judgePage(s, row);
  await s.shot('same-score');
}

export async function interrupt(s, row) {
  if (row.path === 'tab') {
    await roundTrip(s, 'judged-tab', async () => {
      await judgePage(s, row);
      return { awaiting: true, saved: (await signed(s).innerText()) };
    });
  } else if (row.path === 'refresh' || row.path === 'restart') {
    const fresh = row.path === 'restart' ? await s.restart('browser-restart') : await reload(s, 'refresh');
    if (row.path === 'restart') watch(s);
    await reopen(s, row, fresh);
  } else if (row.path === 'back') {
    await s.tap(button(s.page, '返回地图'), 'back-to-map');
    await map(s).waitFor();
    await s.shot('back-map');
    assert.deepEqual(contestState(s, 'back-preserved'), row.scored);
    const current = await reload(s, 'back-refresh');
    await reopen(s, row, current);
  }
  assert.equal(count(s, submitScore), 1);
  assert.equal(count(s, complete), 0);
}

export async function award(s, row) {
  const { saved, scored } = row;
  const { score } = scored.checkpoint;
  const lost = row.path === 'lost-award';
  const reply = lost ? (await dropped(s, complete, 'lost-award', claim(s))).reply
    : await observe(s.page, 'runs/complete-node', () => s.tap(claim(s), 'claim'));
  await map(s).waitFor();
  await s.shot('award-delivered');
  const paid = contestState(s, 'paid', reply);
  const request = s.result.attempts.find(r => r.name === complete);
  assert.equal(count(s, submitScore), 1);
  assert.equal(count(s, complete), 1);
  assert.equal(request.action, s.before ? null : row.isLegacy ? 'legacy' : 'claim');
  if (!s.before) assert.equal(request.run, saved.run);
  assert.equal(paid.checkpoint, null);
  assert.equal(paid.money - saved.money, score.reward);
  assert.equal(paid.rooms, saved.rooms + 1);
  assert.deepEqual(paid.completed, [s.nodeId]);
  assert.equal(paid.active, null);
  assert.equal(paid.won - saved.won, Number(score.outcome !== 'FLED'));
  assert.deepEqual(paid.bag.balls, saved.bag.balls);
  assert.equal(paid.caught - saved.caught, Number(!!scored.capture));
  assert.equal(paid.safari.length - saved.safari.length, Number(!!scored.capture));
  if (scored.capture) {
    const mon = scored.capture;
    const wild = paid.safari.find(m => m.species === mon.species && m.iv === mon.iv && m.shiny === mon.shiny);
    assert(wild && wild.uid !== mon.uid);
    assert.equal(paid.speciesCatchCounts[mon.species], 1);
    const joined = paid.members.find(m => m.uid === mon.uid);
    const replaced = row.full && row.choice !== 'safari' && !row.legacyMissing;
    if (row.choice === 'safari' || (row.legacyMissing && row.full)) assert(!joined);
    else {
      assert(joined);
      for (const key of ['species', 'iv', 'shiny', 'hp', 'status', 'ball']) assert.equal(joined[key], mon[key]);
    }
    const lead = paid.members.find(m => m.species === 'breloom');
    assert.equal(paid.bag.heals.potion, row.legacyMissing ? 2 : 1);
    assert.deepEqual(pp(lead), row.legacyMissing ? [15, 40] : [14, 39]);
    if (scored.pending) {
      assert.equal(lead.hp, scored.pending.party[0].hp);
      assert.equal(lead.status, scored.pending.party[0].status);
    }
    assert.equal(paid.bag.heldItems.softsand ?? 0, Number(score.won));
    assert.equal(paid.bag.heldItems.leftovers ?? 0, Number(replaced && row.choice === 'eevee'));
    if (row.full) {
      assert.equal(paid.members.length, 6);
      if (replaced) assert(!paid.members.some(m => m.species === row.choice));
      if (row.choice !== 'eevee' || row.legacyMissing) {
        assert.equal(paid.members.find(m => m.species === 'eevee').item, 'Leftovers');
      }
    }
    const summary = { fixtureHash: row.fixtureHash, score: score.total, prize: score.won, reward: paid.money - saved.money,
      hp: lead.hp, pp: pp(lead), potion: paid.bag.heals.potion, items: paid.bag.heldItems, balls: paid.bag.balls,
      party: paid.members.map(m => m.species), capturedInTeam: !!joined, safari: paid.safari.length,
      catches: paid.caught, rooms: paid.rooms };
    s.result.comparison = summary;
    if (row.compare) versusCapture(s, row.full, summary);
  } else {
    assert.deepEqual(paid.bag, saved.bag);
    assert.deepEqual(paid.members[0].moves, scored.pending.party[0].moves);
    assert.equal(paid.members[0].hp, scored.pending.party[0].hp);
    if (row.kind === 'ko') assert.equal(pp(paid.members[0])[0], 9);
  }
  const fresh = await reload(s, 'after-prize');
  assert.deepEqual(contestState(s, 'verified', fresh), paid);
  assert.equal(count(s, complete), 1);
  check(s, 'claim-verified', { once: true, ballsUntouched: true, roomAdvanced: true, outcome: score.outcome });
  return paid;
}

async function regular(s, options) {
  const row = await openContest(s, options);
  const { saved, kind } = row;
  if (kind === 'leave' || kind === 'lose') {
    const ctrl = kind === 'leave' ? button(s.page, '离开') : await compete(s, row);
    const result = await observe(s.page, 'runs/complete-node', () => s.tap(ctrl, kind));
    const state = contestState(s, 'no-prize', result);
    assert.equal(count(s, submitScore), 0);
    assert.equal(count(s, complete), 1);
    assert.equal(state.money, saved.money);
    assert.equal(state.caught, saved.caught);
    assert.deepEqual(state.safari, saved.safari);
    assert(!state.checkpoint?.score);
    if (kind === 'leave') {
      assert.equal(state.active, null);
      assert.equal(state.rooms, saved.rooms + 1);
      assert.deepEqual(state.members, saved.members);
      await map(s).waitFor();
    } else {
      assert.equal(state.status, 'DEFEAT');
      assert.equal(state.fainted, saved.fainted + 1);
      await s.page.getByRole('heading', { name: /冒险结算/ }).waitFor();
    }
    await s.shot('without-prize');
    const fresh = await reload(s, 'after-unjudged');
    assert.deepEqual(contestState(s, 'unjudged-verified', fresh), state);
    return;
  }
  await judge(s, row, await compete(s, row));
  await interrupt(s, row);
  await award(s, row);
}

const test = (name, options) => ({ name: 'contest-' + name, persistent: options.path === 'restart',
  run: s => regular(s, options) });
export const regularCases = [
  ...['direct', 'refresh', 'restart', 'tab'].flatMap(path => [false, true].map(full =>
    test((full ? 'full-' : 'solo-') + path, { full, path, compare: true }))),
  ...['safari', 'pikachu'].flatMap(choice => ['direct', 'refresh'].map(path =>
    test(choice + '-' + path, { full: true, path, choice }))),
  ...['runnerup', 'ko', 'fled'].flatMap(kind => ['direct', 'refresh'].map(path =>
    test(kind + '-' + path, { kind, path }))),
  ...['leave', 'lose'].map(kind => test(kind, { kind })),
  ...['lost-score', 'lost-award', 'back'].map(path => test(path, { full: true, path, compare: true })),
];
