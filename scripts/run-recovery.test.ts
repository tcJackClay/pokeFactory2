import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { createRogueMon } from '../packages/battle-adapter/src/index.js';
import { matchesPartyOrder, type EnterNodeResponse, type PlayerProfile, type RunState } from '../packages/shared/src/index.js';
import { progressUi } from '../apps/web/src/data/uiStrings.js';
import {
  captureReceipt, CheckpointRejected, quickLeadChange, readRunCheckpoint, requestCheckpoint, resumeHint, validEntry, validRun,
  validRentalOrder, validQuizSession, validResultDetails,
} from '../apps/web/src/utils/runRecovery.js';

const node = { id: 'room', roomType: 'ROUTE', depth: 0, lane: 0, visited: false, nextIds: ['next'] } as const;
const mon = createRogueMon({
  uid: 'caught', speciesId: 'azumarill', level: 9, rng: () => .1, fixedIv: 11, customMoves: ['Aqua Jet'],
});
function sample() {
  return {
    id: 'run', profileId: 'visitor', status: 'ACTIVE', stage: 0, badges: 0, money: 100,
    levelCap: 15, battleFormat: 'SINGLES', seed: 'legacy', activeCharms: [], activeCurses: [],
    bag: { balls: { 'poke-ball': 2 }, heals: { potion: 1 } }, party: [structuredClone(mon)],
    stats: { battlesWon: 0, monsCaught: 0, legendsCaught: 0, shinyCaught: 0, faintedCount: 0 },
    nodes: [{ ...node }, { ...node, id: 'next', depth: 1, nextIds: [] }], currentNodeId: null,
    activeNodeId: node.id, completedNodeIds: [],
  } as unknown as RunState;
}
const read = (run: unknown, selectableNodeIds: unknown = [node.id]) =>
  readRunCheckpoint({ run, selectableNodeIds }, 'visitor');

describe('mobile adventure checkpoints', () => {
  test('only an explicit empty run allows starting, old saves without an active node keep the map', () => {
    assert.equal(read(null, []).run, null);
    assert.throws(() => read(undefined, []));
    assert.throws(() => read(null, [node.id]));
    assert.throws(() => readRunCheckpoint({ run: null }, 'visitor'));
    const run = sample();
    delete run.activeNodeId;
    assert.equal(read(run).resume, null);
    assert.deepEqual(read(run).selectableNodeIds, [node.id]);
  });

  test('resume points exclusively to the unfinished, reachable room and preserves saved progress', () => {
    const run = sample();
    const first = read(run);
    assert.equal(first.resume, run.nodes[0]);
    assert.equal(resumeHint(run, first.resume!), progressUi.routeStart);
    run.routeProgressByNode = { room: { deckCursor: 3, claimedItemIds: ['item'] } };
    const before = structuredClone(run);
    assert.equal(resumeHint(run, read(run).resume!), progressUi.routeStep);
    assert.deepEqual(run, before);
    assert.throws(() => read(run, ['next']));
    assert.throws(() => read(run, ['room', 'next']));
    assert.throws(() => read(run, []));
    run.completedNodeIds.push('room');
    run.currentNodeId = 'room';
    assert.equal(read(run, ['next']).resume, null);
    assert.throws(() => read(run));
    run.activeNodeId = 'removed';
    assert.equal(read(run, ['next']).resume, null);
  });

  test('terminal results override leftover rooms, victory lap stays separate and PASS never auto-enters', () => {
    const base = sample();
    for (const status of ['DEFEAT', 'VICTORY']) {
      const terminal = read({ ...base, status, party: [], victoryLap: { active: true } }, []);
      assert.equal(terminal.resume, null);
      assert.equal(terminal.run?.status, status);
    }
    assert.throws(() => read({ ...base, victoryLap: { active: true } }, []));
    const lap = read({ ...base, victoryLap: { active: true, streak: 0, cycle: 1, currentOpponent: {
      nickname: 'Guest', score: 100, matchNumber: 1, partySpeciesIds: [mon.speciesId], enemyTeam: [mon],
    } } }, []);
    assert.equal(lap.resume, null);
    base.nodes[0].roomType = 'PASS';
    assert.equal(read(base).resume, null);
  });

  test('a confirmed next stage with six fainted party members still permits map recovery', () => {
    const run = sample();
    run.activeNodeId = null;
    run.party = Array.from({ length: 6 }, (_, i) => ({ ...run.party[0], uid: 'party-' + i, currentHp: 0 }));
    run.stage = 9;
    run.badges = 9;
    const restored = read(run);
    assert.equal(restored.run?.party.length, 6);
    assert.deepEqual(restored.selectableNodeIds, ['room']);
    assert.equal(restored.resume, null);
  });

  test('invalid records, crossed owners and corrupt response fragments cannot reach a room', () => {
    const base = sample();
    for (const patch of [
      { status: 'UNKNOWN' }, { profileId: 'other' }, { id: '' }, { party: [null] }, { party: [] },
      { party: [{ ...mon, moves: [null] }] }, { nodes: [null] }, { nodes: [{}] },
      { party: [{ ...mon, ivs: null }] }, { status: 'DEFEAT', settlement: {} },
      { status: 'VICTORY', partySnapshots: [null] }, { routeProgressByNode: { room: { consumedSpotIds: {} } } },
      { nodes: [{ ...node, roomType: 'GONE' }] }, { nodes: [{ ...node, nextIds: null }] },
      { bag: {} }, { bag: { ...base.bag, balls: { ball: null } } }, { completedNodeIds: null },
    ]) assert.throws(() => read({ ...base, ...patch }));
    assert(!validRun(base, 'visitor', 'another-run'));
    assert.throws(() => read(base, [null]));
    assert.throws(() => read(base, ['missing']));
    const route = { node: base.nodes[0], roomType: 'ROUTE' as const };
    assert(!validEntry(route, base, route.node));
    const partial = { routeTitle: 'route', difficultyLabel: 'normal', wildSpots: [], trainerSpots: [] };
    assert(!validEntry({ ...route, routeExplore: partial } as EnterNodeResponse, base, route.node));
    const good: EnterNodeResponse = { ...route, routeExplore: { ...partial, groundItems: [] } };
    assert(validEntry(good, base, route.node));
    assert(!validEntry({ ...good, updatedRun: { ...base, id: 'replaced' } }, base, route.node));
    assert(!validEntry({ ...good, node: base.nodes[1] }, base, route.node));
  });

  test('a map must expose the full reachable set, not just unfinished rooms from anywhere', () => {
    const run = sample();
    delete run.activeNodeId;
    run.nodes.push({ ...run.nodes[0], lane: 1, id: 'branch' });
    assert.deepEqual(read(run, ['branch', 'room']).selectableNodeIds, ['branch', 'room']);
    for (const choices of [['room'], ['next'], ['room', 'branch', 'next'], ['room', 'room']]) {
      assert.throws(() => read(run, choices));
    }
    const next = run.nodes[1];
    next.roomType = 'RESTSTOP';
    const locked = { ...run, activeNodeId: next.id };
    const shop = { node: next, roomType: next.roomType, updatedRun: locked, shopItems: [] };
    assert(!validEntry(shop, run, next));
    run.nodes[0].roomType = 'PASS';
    const advanced = { ...run, currentNodeId: 'room', completedNodeIds: ['room'] };
    const pass = { node: run.nodes[0], roomType: 'PASS' as const, passCompleted: true, updatedRun: advanced };
    assert(validEntry({ ...pass, selectableNodeIds: ['next'] }, run, run.nodes[0]));
    assert(!validEntry({ ...pass, selectableNodeIds: ['branch'] }, run, run.nodes[0]));
    assert(!validEntry({ ...pass, selectableNodeIds: ['next', 'next'] }, run, run.nodes[0]));
    assert(validEntry({ ...shop, updatedRun: { ...advanced, activeNodeId: next.id } }, advanced, next));
  });

  test('optional map names and current shop purchases are validated at their render sites', () => {
    const run = sample();
    run.nodes[0].roomType = 'RESTSTOP';
    const shop = { node: run.nodes[0], roomType: 'RESTSTOP' as const, shopItems: [] };
    for (const evilTeamNameZh of [undefined, null, '', 'Team']) assert(read({ ...run, evilTeamNameZh }).run);
    for (const evilTeamNameZh of [{}, 1, ['unknown']]) assert.throws(() => read({ ...run, evilTeamNameZh }));
    for (const value of [undefined, null, [], ['tm_protect']]) {
      const updatedRun = { ...run, shopBoughtRareByNode: { room: value } } as RunState;
      assert(read(updatedRun).run);
      assert(validEntry({ ...shop, updatedRun }, run, shop.node));
    }
    for (const value of [{}, 'tm_protect', [1], [null], ['']]) {
      const updatedRun = { ...run, shopBoughtRareByNode: { room: value } } as unknown as RunState;
      assert.throws(() => read(updatedRun));
      assert(!validEntry({ ...shop, updatedRun }, run, shop.node));
      assert(!validEntry(shop, { ...updatedRun, activeNodeId: null }, shop.node));
    }
    assert(read({ ...run, shopBoughtRareByNode: { prior: {} } }).run);
    assert(read({ ...run, status: 'DEFEAT', shopBoughtRareByNode: { room: {} }, evilTeamNameZh: {} }, []).run);
  });

  test('quick lead preconditions cover the current owner, room and ordered party without mutating it', () => {
    const run = sample();
    run.party.push({ ...mon, uid: 'middle' }, { ...mon, uid: 'bench' });
    const original = structuredClone(run);
    const { request, accept } = quickLeadChange(run, 2);
    assert.equal(request.fromIndex, 2);
    assert.equal(request.toIndex, 0);
    assert(matchesPartyOrder(run, request.expected!));
    const party = [run.party[2], run.party[1], run.party[0]];
    const swapped = { ...run, party };
    assert(accept({ ok: true, run: swapped }));
    assert(accept({ ok: true, run: { ...swapped, currentNodeId: undefined } as unknown as RunState }));
    assert(!accept({ run: swapped }));
    assert(!accept({ ok: false, run: swapped }));
    assert(!accept({ ok: true, run }));
    assert(!accept({ ok: true, run: { ...run, party: [party[0], party[2], party[1]] } }));
    for (const patch of [{ id: 'other' }, { profileId: 'other' }, { stage: 1 }, { activeNodeId: null },
      { currentNodeId: 'next' }, { status: 'DEFEAT' as const }]) {
      assert(!accept({ ok: true, run: { ...swapped, ...patch } }));
    }
    for (const patch of [{ id: 'other' }, { stage: 1 }, { activeNodeId: null }, { party }, { party: party.slice(0, 2) }]) {
      assert(!matchesPartyOrder({ ...run, ...patch }, request.expected!));
    }
    assert.deepEqual(run, original);
  });

  test('a boss entered without updatedRun uses its confirmed lock and a consumed old lock is ignored', () => {
    const run = sample();
    run.nodes[0].roomType = 'BOSS';
    run.activeNodeId = null;
    run.party.push({ ...mon, uid: 'bench' });
    const boss = quickLeadChange(run, 1, 'room');
    const saved = { ...run, activeNodeId: 'room' };
    assert(matchesPartyOrder(saved, boss.request.expected!));
    assert(boss.accept({ ok: true, run: { ...saved, party: [...run.party].reverse() } }));
    assert(!matchesPartyOrder(run, boss.request.expected!));
    const consumed = { ...saved, completedNodeIds: ['room'], currentNodeId: 'room' };
    assert.equal(quickLeadChange(consumed, 1).request.expected?.activeNodeId, null);
    assert.equal(quickLeadChange({ ...saved, activeNodeId: 'old' }, 1).request.expected?.activeNodeId, null);
  });

  test('simulations require the same three rentals and cannot substitute the original party', () => {
    const run = sample();
    const current = run.nodes[0];
    current.roomType = 'BATTLE_SIM';
    const rentals = ['one', 'two', 'three'].map(uid => ({ ...mon, uid }));
    const opponent = { ...mon, uid: 'opponent' };
    const encounter = { kind: 'TRAINER' as const, enemyName: 'Rival', enemyTeam: [opponent], doubles: true, rentalParty: rentals };
    const entry = { node: current, roomType: current.roomType, encounter };
    assert(validEntry(entry, run, current));
    run.battleSimStateByNode = { room: {
      ...encounter, itemPrizeId: 'leftovers', itemPrizeNameZh: 'Leftovers', lockedWager: 'held_item',
    } };
    assert(validEntry(entry, run, current));
    assert(validRentalOrder([rentals[2], rentals[1], rentals[0]], rentals));
    for (const rentalParty of [undefined, [], [mon], [mon, ...rentals], [mon, rentals[0], rentals[1]],
      [rentals[0], rentals[0], rentals[1]], [rentals[0], rentals[1], null],
      [rentals[0], rentals[1], { ...rentals[2], moves: [null] }]]) {
      assert(!validEntry({ ...entry, encounter: { ...encounter, rentalParty } } as EnterNodeResponse, run, current));
    }
    run.battleSimStateByNode.room.rentalParty = [];
    assert.throws(() => read(run));
  });

  test('the route cannot be displaced by a higher-priority renderer or incomplete nested content', () => {
    const run = sample();
    const current = run.nodes[0];
    const routeExplore = {
      routeTitle: 'Water', difficultyLabel: 'normal', wildSpots: [{ id: 'w1', mon }],
      trainerSpots: [{ id: 't1', enemyTeam: [mon], doubles: false, rewardMoney: 200, enemyName: 'Trainer' }],
      groundItems: [{ id: 'p1', itemKey: 'potion', kind: 'heal' as const, nameZh: 'Potion', descZh: '', count: 1 }],
    };
    const entry = { node: current, roomType: current.roomType, routeExplore };
    assert(validEntry(entry, run, current));
    assert(!validEntry({ ...entry, shopItems: [] }, run, current));
    assert(!validEntry({ ...entry, honeyTree: { attractedMon: mon } }, run, current));
    for (const patch of [{ trainerSpots: [null] }, { wildSpots: [{ id: 'wild', mon: { ...mon, types: {} } }] },
      { groundItems: [null] }, { gatekeeperRival: {} }, { ecologyTypes: 'Normal' }, { randoman: {} }, { berryTree: {} }]) {
      assert(!validEntry({ ...entry, routeExplore: { ...routeExplore, ...patch } } as EnterNodeResponse, run, current));
    }
    run.nodes[1].nextIds = ['missing'];
    assert.throws(() => read(run));
    run.nodes[1].nextIds = [];
    run.nodes[1].id = current.id;
    assert.throws(() => read(run));
  });

  test('malformed quiz feedback, notices and saved destinations never become receipts', () => {
    const session = { status: 'playing' as const, currentRound: 0, wins: 0, currentPrizeZh: 'Participation' };
    assert(validQuizSession(session, 3));
    assert(!validQuizSession({ ...session, currentRound: 3 }, 3));
    assert(!validQuizSession({ ...session, status: 'won_round', lastResult: { details: [null] } as never }, 3));
    const profile = { id: 'visitor', safariWildPool: [] } as unknown as PlayerProfile;
    assert(validResultDetails({ profile, newlyUnlocked: [], releasedMons: [] }));
    assert(!validResultDetails({ profile, newlyUnlocked: [null!] }));
    assert(!validResultDetails({ profile, releasedMons: [null!] }));
    assert(!validResultDetails({ profile: { ...profile, safariWildPool: [null!] } }));
  });

  test('reports capture only in the saved destinations even if a full pool retained its size', () => {
    const run = sample();
    const profile = (uid: string, hp = 11) => ({
      safariWildPool: [{ ...mon, uid, ivs: { ...mon.ivs, hp } }],
    } as unknown as PlayerProfile);
    const before = profile('prior');
    const after = profile('fresh');
    assert.equal(captureReceipt(run.party[0], before, after, run), progressUi.joined);
    assert.equal(captureReceipt(run.party[0], before, before, run), progressUi.joinedOnly);
    assert.equal(captureReceipt(run.party[0], before, profile('different', 15), run), progressUi.joinedOnly);
    assert.equal(captureReceipt(run.party[0], before, after, { ...run, party: [] }), progressUi.safariOnly);
    assert.equal(captureReceipt(run.party[0], before, before, { ...run, party: [] }), progressUi.checkCapture);
  });

  test('explicit rejection is distinct from an unknown write, without automatic resubmission', async () => {
    const signal = new AbortController().signal;
    let count = 0;
    const write = (make: () => Response) => requestCheckpoint(async (_path, init) => {
      count++;
      assert.equal(init.method, 'POST');
      return make();
    }, '/local', signal, { nodeId: 'room' });
    for (const status of [400, 409, 422]) {
      await assert.rejects(write(() => Response.json({ error: 'already completed' }, { status })),
        e => e instanceof CheckpointRejected && e.message === 'already completed');
    }
    for (const response of [
      new Response('{'), Response.json(null), Response.json({ error: 'unavailable' }, { status: 503 }),
    ]) await assert.rejects(write(() => response), e => !(e instanceof CheckpointRejected));
    assert.equal(count, 6);
  });

  test('a stalled response body times out, cancelled owner and late replies never resolve as success', async () => {
    const owner = new AbortController();
    let resolveBody!: () => void;
    const late = new Promise<void>(resolve => { resolveBody = resolve; });
    let timedOut: AbortSignal | null | undefined;
    const stalled = requestCheckpoint(async (_url, init) => {
      timedOut = init.signal;
      assert.equal(init.cache, 'no-store');
      return { status: 200, json: async () => { await late; return { ok: true }; } } as Response;
    }, '/local', owner.signal, undefined, 15);
    await assert.rejects(stalled, { message: progressUi.timeout });
    assert(timedOut?.aborted);
    resolveBody();
    const pending = requestCheckpoint(() => new Promise<Response>(() => {}), '/local', owner.signal, {});
    owner.abort();
    await assert.rejects(pending, { name: 'AbortError' });
    let calls = 0;
    await assert.rejects(requestCheckpoint(async () => { calls++; return Response.json({}); }, '/local', owner.signal));
    assert.equal(calls, 0);
  });
});
