import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyExpGain, createRogueMon, evolveRogueMon, RogueBattleSession,
  runAiDecisionRequest, type EnemyDecisionRequest,
} from '../packages/battle-adapter/src/index.js';

const basic = ['thunderbolt', 'thundershock', 'quickattack', 'swift'];
const fixed = { fixedIv: 31, nature: 'Serious', rng: () => 0.35 };

function starter(evolve: boolean, uid = 'starter') {
  const mon = createRogueMon({
    ...fixed, uid, speciesId: 'mudkip', level: 15, ability: 'Torrent',
    customMoves: ['tackle', 'watergun', 'growl', 'mudslap'],
  });
  applyExpGain(mon, 1, 25, { softLevelCap: 19, overLevel: false, patchMode: false });
  assert.equal(mon.level, 19);
  if (evolve) assert.ok(evolveRogueMon(mon, 'marshtomp', false, undefined, false));
  return mon;
}

function encounter(opts: {
  seed?: number; difficulty?: 'EASY' | 'AVERAGE'; bench?: boolean;
  evolved?: boolean; moves?: string[]; teraCharge?: boolean;
} = {}) {
  const players = [starter(opts.evolved ?? true)];
  if (opts.bench) players.push(starter(false, 'reserve'));
  const enemy = createRogueMon({
    ...fixed, uid: 'enemy', speciesId: 'pikachu', level: 19, ability: 'Static',
    customMoves: opts.moves ?? basic,
  });
  return new RogueBattleSession(players, [enemy], {
    kind: 'BOSS', battleRole: 'GYM', stage: 1, levelCap: 25, difficulty: opts.difficulty ?? 'AVERAGE',
    enemyName: 'test', battleSeed: `pair-grow-${opts.seed ?? 1}`,
    enabledGimmicks: opts.teraCharge === undefined ? [] : ['tera'],
    gimmickCharges: opts.teraCharge === undefined ? undefined : { tera: opts.teraCharge },
  });
}

function request(opts?: Parameters<typeof encounter>[0]) {
  const session = encounter(opts);
  try {
    const exposed = session as unknown as { buildEnemyDecisionRequest(): EnemyDecisionRequest | null };
    const req = exposed.buildEnemyDecisionRequest();
    assert.ok(req);
    return req;
  } finally {
    session.dispose();
  }
}

for (const difficulty of ['EASY', 'AVERAGE'] as const) {
  test(`${difficulty} gym uses a damage option into a lone Water/Ground starter across twelve seeds`, async () => {
    for (let seed = 0; seed < 12; seed++) {
      const s = encounter({ seed, difficulty });
      try {
        await s.submitActionAsync({ type: 'move', moveSlot: 2 });
        const { log } = (s as unknown as { battle: { log: string[] } }).battle;
        const move = log.find(line => line.startsWith('|move|p2'))?.split('|')[3];
        assert.ok(move === 'Quick Attack' || move === 'Swift', `seed=${seed} move=${move}`);
        assert.ok(log.some(line => line.startsWith('|-damage|p1')), `seed=${seed}`);
        assert.ok(!log.some(line => line.startsWith('|-immune|p1')));
      } finally {
        s.dispose();
      }
    }
  });
}

test('Same search and seed only correct a type-immune draw when public options are exhausted', () => {
  const req = request();
  assert.equal(req.playerMayTransform, false);
  const baseline = runAiDecisionRequest({ ...req, playerMayTransform: undefined });
  const corrected = runAiDecisionRequest(req);
  assert.equal(baseline.choice, 'move 1');
  assert.equal(corrected.choice, 'move 4');
  assert.equal(corrected.fallback, false);
  assert.equal(corrected.nodesEvaluated, baseline.nodesEvaluated);
  assert.equal(runAiDecisionRequest(request({ evolved: false })).choice, 'move 1');
  assert.equal(runAiDecisionRequest(request({ bench: true })).choice, 'move 1');
});

test('Public transformation rule leaves prediction intact even when a hidden charge is spent', () => {
  for (const teraCharge of [true, false]) {
    const req = request({ teraCharge });
    assert.equal(req.playerMayTransform, true);
    assert.equal(runAiDecisionRequest(req).choice, 'move 1');
  }
});

test('No invented fallback when only immune moves, status actions or pivot tactics are available', () => {
  for (const moves of [
    ['thunderbolt', 'thundershock'],
    ['thunderbolt', 'thundershock', 'protect'],
    ['voltswitch', 'thundershock', 'quickattack', 'swift'],
  ]) {
    const req = request({ moves });
    const expected = runAiDecisionRequest({ ...req, playerMayTransform: undefined });
    const actual = runAiDecisionRequest(req);
    assert.equal(actual.fallback, false);
    assert.equal(actual.choice, expected.choice);
  }
});
