// B02 #15. Diagnostic only. The UI performs all actions after initial setup.
// node --import tsx scripts/mobile/contest-recovery.mjs --before [--only=solo|full]
import assert from 'node:assert/strict';
import { matchesApi, setObservationProtocol } from './observation.mjs';
import { pathToFileURL } from 'node:url';
import { createRogueMon } from '../../packages/battle-adapter/src/monFactory.ts';
import { createSeededRng } from '../../packages/rogue-core/src/index.ts';
import { runScenario, withMobileLab, tag } from './harness.mjs';
import { observe, visibleMoves } from './baseline.mjs';
import { button, moves, map, check, stored, snapshot, start, reload, enter, nextFrame,
  contestCheckpoint } from './run-recovery-state.mjs';

const available = s => moves(s).and(s.page.locator(':enabled')).first();
const prize = s => button(s.page, /^领取奖励/);
const hp = s => s.page.locator('main span.font-pixel-num:visible').filter({ hasText: /^\d+\/\d+$/ }).first();

export function fixture(run, node, full) {
  const seed = 'contestB02-1';
  run.seed = seed;
  run.levelCap = 15;
  run.softLevelCap = 11;
  run.levelOffset = 4;
  run.pokedexVariant = 'POKEDEX_VARIANT_ROGUE_MODERN';
  run.difficulty = 'AVERAGE';
  run.battleFormat = 'SINGLES';
  run.money = 1100;
  run.bag.heals.potion = 2;
  run.bag.balls['ultra-ball'] = 1;
  Object.assign(node, { roomType: 'CATCHING_CONTEST', subType: undefined, rngSeed: 27 });
  assert(!run.catchingContestByNode?.[node.id], 'Unexpected stored result before first visit');
  const rng = createSeededRng('b02-paired');
  const roster = full ? ['breloom', 'treecko', 'mudkip', 'torchic', 'pikachu', 'eevee'] : ['breloom'];
  run.party = roster.map((speciesId, index) => createRogueMon({ speciesId,
    rng, level: index ? 10 : 15, shiny: false, ...(index ? {} : { customMoves: ['Spore', 'False Swipe'] }),
    ...(speciesId === 'eevee' ? { item: 'Leftovers' } : {}),
  }));
  run.party[0].currentHp -= 12;
  return { seed, rngSeed: 27, difficulty: run.difficulty, levelCap: 15, softCap: 11, roster,
    lead: 'Lv.15, Spore, False Swipe, -12 HP', reserve: full ? 'Lv.10, Eevee holds Leftovers' : null,
    money: 1100, potion: 2, personalUltraBall: 1, contest: 'Fastify-generated candidates and score, no injected result' };
}

async function live(s, label) {
  await available(s).waitFor({ timeout: 16000 });
  await nextFrame(s);
  const visible = (await visibleMoves(s.page)).map(m => m.pp);
  const health = await hp(s).innerText();
  await s.shot(label);
  check(s, label, { hp: health, pp: visible });
  return { hp: health, pp: visible };
}

async function action(s, index, name) {
  await s.tap(moves(s).nth(index), 'choose-' + name);
  await s.tap(button(s.page, '出招'), 'use-' + name);
  await button(s.page, '出招').waitFor({ state: 'hidden' });
  return live(s, 'after-' + name);
}

export async function battle(s, full, choice = 'eevee') {
  const original = await live(s, 'opening');
  const first = await action(s, 0, 'spore');
  assert.equal(first.pp[0], original.pp[0] - 1);
  await s.tap(button(s.page, '道具'), 'bag-heal');
  await s.tap(button(s.page, /恢复药 \(/), 'heals');
  const potion = button(s.page, /伤药 \+20/);
  await potion.waitFor();
  await s.shot('before-potion');
  await s.tap(potion, 'potion');
  const healed = await live(s, 'healed');
  assert.deepEqual(healed.pp, first.pp);
  const second = await action(s, 1, 'false-swipe');
  assert.equal(second.pp[1], original.pp[1] - 1);
  const captured = s.page.getByRole('heading', { name: /收服/ });
  let throws = 0;
  while (throws < 3) {
    await s.tap(button(s.page, '道具'), 'bag-ball');
    await s.tap(button(s.page, /精灵球 \(/), 'contest-balls');
    const ball = button(s.page, /高级球 2×/);
    await ball.waitFor();
    await s.shot('before-ball-' + (++throws));
    await s.tap(ball, 'throw-ultra');
    await captured.or(available(s)).first().waitFor({ timeout: 18000 });
    if (await captured.isVisible()) break;
  }
  assert(await captured.isVisible(), 'No capture in this trial');
  await s.shot('before-scoring');
  let submit = button(s.page, /^继续前进/);
  if (full) {
    await s.page.getByText(/队伍已满.*选择替换|待确认.*选择队友替换/).first().waitFor();
    assert(await button(s.page, /仅送往原野区/).isVisible());
    if (choice === 'safari') {
      submit = button(s.page, /仅送往原野区/);
    } else {
      assert(['eevee', 'pikachu'].includes(choice));
      const target = choice === 'eevee' ? /伊布\s*Lv\.10/ : /皮卡丘\s*Lv\.10/;
      await s.tap(button(s.page, target), 'select-' + choice);
      submit = button(s.page, choice === 'eevee' ? /^替换 伊布/ : /^替换 皮卡丘/);
    }
    await submit.waitFor();
    await s.shot('replacement');
  }
  check(s, 'battle', { original, first, healed, second, throws, replace: full ? choice : null });
  return submit;
}

function recordBody(s, req) {
  const endpoint = ['catching-contest-submit', 'complete-node'].find(name => matchesApi(req, s, 'runs/' + name));
  if (!endpoint) return;
  const body = req.postDataJSON();
  s.result.submissions.push({ at: s.at(), endpoint, outcome: body.outcome, candidate: tag(body.candidateId),
    catch: tag(body.caughtMon?.uid), includesParty: Array.isArray(body.party), includesBag: Boolean(body.bag),
    party: body.party?.map(m => m.speciesId), hp: body.party?.[0]?.currentHp,
    pp: body.party?.[0]?.moves.map(m => m.pp), potion: body.bag?.heals.potion,
    balls: body.bag?.balls, items: body.bag?.heldItems });
}

async function runOne(s, full, refresh) {
  setObservationProtocol(s.page, 'legacy');
  s.result.probeOnly = true;
  s.result.submissions = [];
  s.page.on('request', req => recordBody(s, req));
  const data = await start(s, (run, _profile, node) => fixture(run, node, full));
  const room = await enter(s, data, 'contest');
  const contest = room.catchingContest;
  const saved = contestCheckpoint(s);
  assert.equal(saved.candidates, tag(JSON.stringify(contest)));
  assert.equal(saved.score, null);
  const initial = snapshot(s, 'prior');
  const { run: runId, active, hub, ...input } = initial;
  const fixtureHash = tag(JSON.stringify({ input, candidates: saved.candidates }));
  const options = contest.candidates.map(c => ({ species: c.mon.speciesId, level: c.mon.level, hint: c.hintTier,
    moves: c.mon.moves.map(m => m.id), uid: tag(c.mon.uid), ivs: tag(JSON.stringify(c.mon.ivs)) }));
  check(s, 'contest', { fixtureHash, options, ...saved, theme: contest.themeType, stat: contest.scoringStat,
    balls: contest.contestBalls });
  await s.shot('contest');
  const challenge = button(s.page, /挑战/).filter({ hasText: /Lv\./ }).first();
  await s.tap(challenge, 'challenge-first');
  const submit = await battle(s, full);
  assert.deepEqual(stored(s), initial);
  const scored = await observe(s.page, 'runs/catching-contest-submit', () => s.tap(submit, 'score'));
  await prize(s).waitFor();
  const atScore = snapshot(s, 'scored', scored);
  const lock = contestCheckpoint(s);
  assert.equal(lock.score.outcome, 'CAUGHT');
  assert.equal(lock.score.speciesId, options[0].species);
  assert.equal(lock.score.ivs, options[0].ivs);
  assert.equal(lock.score.uid, tag(scored.settledResult.caughtMon.uid));
  assert.equal(lock.score.total, scored.settledResult.totalScore);
  assert.equal(lock.score.reward, scored.settledResult.rewardMoney);
  check(s, 'score', { lock, beforeAward: true });
  await s.shot('scored');
  if (refresh) {
    const current = await reload(s, 'before-award-refresh');
    assert.deepEqual(current.run.catchingContestByNode[s.nodeId].settledResult, scored.settledResult);
    const reopened = await enter(s, current, 'contest-back');
    assert.deepEqual(reopened.catchingContestSettled, scored.settledResult);
    assert.deepEqual(contestCheckpoint(s), lock);
    assert.deepEqual(stored(s), atScore);
    await prize(s).waitFor();
    await s.shot('same-score');
    check(s, 'scoring-locked', { sameScore: true, sameCandidate: true });
  }
  const paid = await observe(s.page, 'runs/complete-node', () => s.tap(prize(s), 'collect'));
  await map(s).waitFor();
  const after = snapshot(s, 'awarded', paid);
  await s.shot('awarded');
  assert.equal(contestCheckpoint(s), null);
  assert.equal(after.caught, initial.caught + 1);
  assert.equal(after.hub.safariCount, initial.hub.safariCount + 1);
  assert.equal(after.hub.safari[0][1], lock.score.speciesId);
  assert.equal(after.hub.safari[0][2], lock.score.ivs);
  assert.deepEqual(after.bag.balls, initial.bag.balls);
  assert.equal(after.money - initial.money, lock.score.reward);
  assert.equal(after.speciesCatchCounts[lock.score.speciesId], 1);
  assert.deepEqual(after.completed, [s.nodeId]);
  assert.equal(after.active, null);
  await reload(s, 'verified-after-award');
  assert.deepEqual(stored(s), after);
  assert.deepEqual(s.result.submissions.map(r => r.endpoint), ['catching-contest-submit', 'complete-node']);
  assert(s.result.api.every(r => r.status === 200));
  assert.equal(s.result.errors.length, 0);
  const summary = { fixtureHash, full, refresh, score: lock.score.total, prize: lock.score.won,
    reward: after.money - initial.money, hp: after.party[0].hp, pp: after.party[0].moves.map(m => m[1]),
    potion: after.bag.heals.potion, items: after.bag.heldItems, balls: after.bag.balls,
    party: after.party.map(m => m.speciesId), capturedInTeam: after.party.some(m => m.uid === lock.score.uid),
    safari: after.hub.safariCount, catches: after.caught, rooms: after.rooms,
    responseAndDbMatched: true, scoreAttempts: 1, claims: 1 };
  s.result.diagnostic = summary;
  check(s, 'result', summary);
  console.log(summary);
  return summary;
}

async function main() {
  const args = process.argv.slice(2);
  assert(args.includes('--before') && args.every(a => ['--before', '--only=solo', '--only=full'].includes(a)));
  await withMobileLab({}, async lab => {
    assert.equal(lab.build.id, '5bb21ece-38b4485d0e51', 'Use only the approved diagnostic build');
    for (const full of [false, true]) {
      if (args.includes(full ? '--only=solo' : '--only=full')) continue;
      const pair = [];
      for (const refresh of [false, true]) {
        const name = 'before-contest-' + (full ? 'full' : 'solo') + (refresh ? '-refresh' : '-direct');
        await runScenario(lab, { task: 'B02', name, viewport: { width: 390, height: 844 }, controlled: true },
          async s => { pair.push(await runOne(s, full, refresh)); });
      }
      for (const key of ['fixtureHash', 'score', 'reward', 'catches', 'rooms', 'balls', 'safari']) {
        assert.deepEqual(pair[0][key], pair[1][key], 'Mismatched comparison: ' + key);
      }
    }
  });
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch(error => {
  console.error(error.name, error.stack?.match(/(?:contest|run-recovery)[\w-]*\.mjs:\d+:\d+/g), tag(error.message));
  process.exitCode = 1;
});
