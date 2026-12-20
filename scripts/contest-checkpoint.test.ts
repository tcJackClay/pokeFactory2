import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  applyContestReservation, alreadyCollected, basisDigest, contestChanged, contestClaimError,
  hasReservedBattle, legacyBasis, reserveContestBattle,
} from '../packages/game-engine/src/contestCheckpoint.js';
import {
  contestBasis, validContest, type CompleteNodeRequest, type ContestBattle,
  type ContestChoice, type ContestScore, type RogueMonInstance, type RunBag, type RunState,
} from '../packages/shared/src/index.js';
import { createRogueMon, createShedinjaClone, evolveRogueMon } from '../packages/battle-adapter/src/index.js';
import { quickLeadChange, readRunCheckpoint, validEntry } from '../apps/web/src/utils/runRecovery.js';

const wire = <T>(value: T): T => JSON.parse(JSON.stringify(value));
const member = (uid: string, speciesId = 'azumarill') => wire(createRogueMon({
  uid, speciesId, level: 35, fixedIv: 18, rng: () => .25, customMoves: ['Tackle'],
}));
const node = { id: 'contest', roomType: 'CATCHING_CONTEST' as const, depth: 1, lane: 0, visited: false, nextIds: [] };

function fixture(size: number, choice: ContestChoice, outcome: ContestScore['outcome'] = 'CAUGHT') {
  const candidate = member('wild', 'pikachu');
  const data = { themeType: 'Electric', targetScore: 420, contestBalls: 3,
    candidates: [{ id: 'target', mon: candidate, types: candidate.types, bst: 320 }] };
  const run = {
    id: 'run', profileId: 'p', money: 1100, nodes: [node], activeNodeId: node.id, completedNodeIds: [],
    stage: 11, badges: 11, status: 'ACTIVE', levelCap: 100, battleFormat: 'SINGLES',
    activeCurses: [], activeCharms: ['charm_extra_life'], enabledGimmicks: ['tera'], gimmickCharges: { tera: true },
    configLab: { expAll: true, overLevel: false, releaseOnFaint: false },
    stats: { battlesWon: 42, monsCaught: 2, faintedCount: 3, shinyCaught: 0, legendsCaught: 0 },
    party: Array.from({ length: size }, (_, i) => member('p' + i)),
    bag: { balls: { 'ultra-ball': 11 }, heals: { potion: 3 }, heldItems: { sitrusberry: 1 }, tms: { protect: 1 } },
    catchingContestByNode: { contest: { data } },
  } as unknown as RunState;
  run.party[0].item = 'Leftovers';
  const score: ContestScore = {
    outcome, totalScore: outcome === 'CAUGHT' ? 476 : 0, rewardMoney: outcome === 'CAUGHT' ? 2100 : outcome === 'WIN' ? 320 : 0,
    targetScore: 420, wonPrize: outcome === 'CAUGHT', monName: candidate.name, speciesId: candidate.speciesId,
    ...(outcome === 'CAUGHT' && { caughtMon: candidate }),
  };
  const battle: ContestBattle = {
    party: structuredClone(run.party), choice, heals: { potion: 2 }, heldItems: { sitrusberry: 1 },
    faintedInBattle: 0, gimmickCharges: { tera: false },
  };
  battle.party.at(-1)!.currentHp--;
  battle.party.at(-1)!.moves[0].pp--;
  const reserve = (expected: unknown = contestBasis(run)) =>
    reserveContestBattle(run, node.id, 'target', score, wire(battle), wire(expected));
  const request: CompleteNodeRequest = {
    nodeId: node.id, contestAction: 'claim', contestRunId: run.id, outcome, party: run.party, bag: run.bag, moneyDelta: 0,
  };
  const save = () => {
    const pending = reserve();
    assert(pending);
    score.pendingBattle = pending;
    run.catchingContestByNode!.contest.settledResult = score;
    return pending;
  };
  return { run, data, score, battle, reserve, save, request };
}

function collect(run: RunState) {
  const score = run.catchingContestByNode!.contest.settledResult!;
  const returned: string[] = [];
  const result = applyContestReservation(run, score.pendingBattle!, score.caughtMon ?? null,
    (bag: RunBag, item?: string) => {
      const id = item!.toLowerCase();
      returned.push(id);
      bag.heldItems ??= {};
      bag.heldItems[id] = (bag.heldItems[id] ?? 0) + 1;
    });
  return { party: result.reorder(result.party), bag: result.bag, returned };
}

describe('catching contest result reservation', () => {
  for (const [size, choice] of [
    [2, { kind: 'join' }], [6, { kind: 'replace', uid: 'p0' }], [6, { kind: 'safari' }],
  ] as const) {
    test('direct and restored ' + choice.kind + ' share the same saved decision, items and post-battle party', () => {
      const { run, score, battle, save, request } = fixture(size, choice);
      const before = wire(run);
      const pending = save();
      assert(hasReservedBattle(run));
      assert.deepEqual({ ...run, catchingContestByNode: before.catchingContestByNode }, before);
      assert.equal(pending.gimmickCharges?.tera, false);
      assert.equal(pending.faintedInBattle, 0);
      assert(!('balls' in pending));
      const resumed = readRunCheckpoint({ run: wire(run), selectableNodeIds: [node.id] }, 'p');
      const stored = resumed.run!.catchingContestByNode!.contest;
      assert.equal(resumed.resume!.id, node.id);
      assert(validEntry({ node, roomType: node.roomType, catchingContest: stored.data,
        catchingContestSettled: stored.settledResult }, resumed.run!, node));
      assert(!validEntry({ node, roomType: node.roomType, catchingContest: stored.data }, resumed.run!, node));
      assert.equal(contestClaimError(run, request, score), undefined);
      assert.equal(contestClaimError(run, { ...request, contestRunId: undefined, contestAction: undefined }, score), undefined);
      const direct = collect(run);
      assert.deepEqual(direct, collect(resumed.run!));
      assert.deepEqual(direct.bag.balls, before.bag.balls);
      assert.deepEqual(direct.bag.tms, before.bag.tms);
      assert.equal(direct.bag.heals.potion, 2);
      assert.deepEqual(direct.party.find(m => m.uid === 'p' + (size - 1))?.moves, battle.party.at(-1)?.moves);
      assert.equal(direct.party.find(m => m.uid === 'p' + (size - 1))?.currentHp, battle.party.at(-1)?.currentHp);
      assert.equal(direct.party.some(m => m.uid === 'wild'), choice.kind !== 'safari');
      assert.deepEqual(direct.returned, choice.kind === 'replace' ? ['leftovers'] : []);
      assert.equal(direct.bag.heldItems?.leftovers ?? 0, choice.kind === 'replace' ? 1 : 0);
      assert.deepEqual(run.bag, before.bag);
    });
  }

  test('a quick lead swap keeps the saved judgement and reminder until the selected member is replaced', () => {
    const { run, save, request, score } = fixture(6, { kind: 'replace', uid: 'p0' });
    save();
    const change = quickLeadChange(run, 4);
    const next = wire(run);
    [next.party[0], next.party[4]] = [next.party[4], next.party[0]];
    next.party[0].suppressEvoPrompt = true;
    assert(change.accept({ ok: true, run: next }));
    assert(!change.accept({ ok: true, run: { ...next, catchingContestByNode: {} } }));
    const mismatch = wire(next);
    mismatch.catchingContestByNode!.contest.settledResult!.rewardMoney++;
    assert(!change.accept({ ok: true, run: mismatch }));
    const restored = readRunCheckpoint({ run: next, selectableNodeIds: [node.id] }, 'p').run!;
    assert.equal(contestClaimError(restored, request, score), undefined);
    const result = collect(restored);
    assert.deepEqual(result.party.map(member => member.uid), ['p4', 'p1', 'p2', 'p3', 'wild', 'p5']);
    assert.equal(result.party[0].suppressEvoPrompt, true);
    assert.deepEqual(result.returned, ['leftovers']);
  });

  test('latest lead order, reminders, real balls and unrelated inventory survive a replacement', () => {
    const { run, score, request, save } = fixture(6, { kind: 'replace', uid: 'p0' });
    save();
    const legacy = legacyBasis(run);
    run.party.reverse();
    run.party[0].suppressEvoPrompt = true;
    run.bag.balls['ultra-ball'] = 9;
    run.bag.tms!.protect = 3;
    assert.notEqual(legacy, legacyBasis(run));
    assert.equal(contestClaimError(run, request, score), undefined);
    const result = collect(run);
    assert.deepEqual(result.party.map(m => m.uid), ['p5', 'p4', 'p3', 'p2', 'p1', 'wild']);
    assert.equal(result.party[0].suppressEvoPrompt, true);
    assert.equal(result.bag.balls['ultra-ball'], 9);
    assert.equal(result.bag.tms!.protect, 3);
    run.party.pop();
    assert.equal(contestClaimError(run, request, score), contestChanged);
  });

  test('changes before judging, forged party and minted supplies cannot become a reservation', () => {
    const changes: Array<(b: ContestBattle) => void> = [
      b => b.party.pop(), b => b.party.push(member('unrelated')), b => b.party[0].uid = b.party[1].uid,
      b => b.party[0].speciesId = 'mewtwo', b => b.party[0].item = 'Life Orb', b => b.party[0].ivs.hp++,
      b => b.party[0].moves[0].pp = 999, b => b.party[0].moves[0].id = 'fissure',
      b => b.choice = { kind: 'replace', uid: 'p0' }, b => b.choice = { kind: 'safari' },
      b => b.heals.potion = 8, b => b.heldItems = { leftovers: 5 }, b => b.faintedInBattle = 3,
    ];
    for (const change of changes) {
      const { reserve, battle } = fixture(2, { kind: 'join' });
      change(battle);
      assert.equal(reserve(), null, String(change));
    }
    const { run, reserve } = fixture(2, { kind: 'join' });
    const original = wire(contestBasis(run));
    run.bag.heals.potion = 1;
    assert.equal(reserve(original), null);
    run.party.pop();
    assert.equal(reserve(), null);
  });

  test('legitimate berry restock, Pickup and fainted holders remain in the result for server reconciliation', () => {
    const { run, battle, save } = fixture(6, { kind: 'join' });
    run.configLab!.releaseOnFaint = true;
    run.party[2].ability = battle.party[2].ability = 'Pickup';
    run.party[3].item = battle.party[3].item = 'Sitrus Berry';
    battle.party[0].currentHp = 0;
    battle.faintedInBattle = 1;
    battle.heals = { potion: 3, 'super-potion': 1 };
    battle.heldItems = {};
    const pending = save();
    const { party, returned, bag } = collect(run);
    assert.equal(party.length, 7);
    assert.equal(party[0].currentHp, 0);
    assert.equal(party[0].item, 'Leftovers');
    assert.equal(party[3].item, 'Sitrus Berry');
    assert.equal(party[6].uid, 'wild');
    assert.deepEqual(returned, []);
    assert.equal(pending.faintedInBattle, 1);
    assert.equal(bag.heals['super-potion'], 1);
    assert.deepEqual(bag.heldItems, {});
  });

  test('a valid Nincada evolution may append exactly its own Shedinja with no extra items', () => {
    const { run, battle, save, reserve } = fixture(2, { kind: 'join' });
    const nincada = member('p1', 'nincada');
    run.party[1] = wire(nincada);
    const shed = createShedinjaClone(nincada)!;
    assert(evolveRogueMon(nincada, 'ninjask'));
    battle.party = [run.party[0], nincada, shed];
    const pending = save();
    assert.equal(pending.party[2].speciesId, 'shedinja');
    assert.deepEqual(collect(run).party.map(m => m.speciesId), ['azumarill', 'ninjask', 'shedinja', 'pikachu']);
    battle.party[2].item = 'Leftovers';
    assert.equal(reserve(), null);
  });

  test('species restrictions, fleeing and pre-versioned results do not invent a replacement', () => {
    const { run, score, data, request } = fixture(2, { kind: 'restricted' });
    run.activeCurses = ['curse_species_clause'];
    run.catchingContestByNode!.contest.settledResult = score;
    assert(validContest(data, score, run, node.id));
    assert.equal(contestClaimError(run, { ...request, contestAction: 'legacy' }, score), undefined);
    assert.equal(contestClaimError(run, request, score), contestChanged);
    const same = fixture(2, { kind: 'restricted' });
    same.run.activeCurses = run.activeCurses;
    same.battle.party[1] = same.run.party[1] = member('p1', 'pikachu');
    assert.equal(same.save().choice.kind, 'restricted');
    const fled = fixture(1, { kind: 'none' }, 'FLED');
    assert.equal(fled.save().choice.kind, 'none');
    assert.equal(fled.score.rewardMoney, 0);
  });

  test('after an extra life only a matching continuation is allowed, rejected claims have no effects', () => {
    for (const release of [false, true]) {
      const { run, score, battle, request, save } = fixture(1, { kind: 'none' }, 'WIN');
      run.configLab!.releaseOnFaint = release;
      battle.party[0].currentHp = 0;
      battle.faintedInBattle = 1;
      save();
      assert.equal(contestClaimError(run, request, score), undefined);
      // This fixture represents the early return after the original settlement,
      // not evidence of real payout. Endpoint side effects are verified separately.
      run.money += score.rewardMoney;
      run.activeCharms = [];
      run.stats.faintedCount++;
      run.party[0].currentHp = run.party[0].maxHp;
      delete score.pendingBattle;
      score.awardApplied = true;
      assert.equal(hasReservedBattle(run), false);
      assert.equal(run.money, 1420);
      const settled = wire(run);
      for (const stale of [request, { ...request, contestAction: undefined, contestRunId: undefined }]) {
        assert.equal(contestClaimError(run, stale, score), alreadyCollected);
        assert.deepEqual(run, settled);
      }
      assert.equal(contestClaimError(run, { ...request, contestAction: 'continue' }, score), undefined);
      assert.equal(contestClaimError(run, { ...request, contestAction: 'continue', contestRunId: 'previous-run' }, score), contestChanged);
      assert.equal(contestClaimError(run, { ...request, contestAction: 'continue' }, undefined), contestChanged);
      assert.equal(run.stats.battlesWon, 42);
      assert.deepEqual(run.completedNodeIds, []);
    }
  });
});

test('C03 contest preserves a pre-replacement faint through judging, lead changes and serialization', () => {
  const f = fixture(6, { kind: 'replace', uid: 'p1' });
  f.battle.faintedInBattle = 1;
  f.battle.faintedPlayerUids = ['p1'];
  f.battle.party[1].currentHp = 0;
  const pending = f.save();
  assert.deepEqual(wire(pending).faintedPlayerUids, ['p1']);
  f.run.party.reverse();
  assert(validContest(f.data, f.score, f.run, node.id));
  f.request.faintedPlayerUids = ['p4'];
  assert.equal(contestClaimError(f.run, f.request, f.score), undefined);
  assert.deepEqual(f.score.pendingBattle?.faintedPlayerUids, ['p1']);
  f.battle.faintedPlayerUids = ['p2'];
  assert.equal(f.reserve(), null, 'a visible KO must be present');
  pending.faintedPlayerUids = ['wild'];
  assert(!validContest(f.data, f.score, f.run, node.id));
  delete pending.faintedPlayerUids;
  assert(validContest(f.data, f.score, f.run, node.id), 'old checkpoint without a personal log');
});
