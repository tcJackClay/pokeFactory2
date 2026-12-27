import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BrowserWorkerDecider,
  RevealedIntelTracker,
  DEFAULT_AI_REMOTE_CONFIG,
  RogueBattleSession,
  createRogueMon,
  type EnemyDecisionRequest,
} from '../packages/battle-adapter/src/index.js';

type Path = 'trainer' | 'gym' | 'disabled' | 'timeout';
type Ability = 'Water Absorb' | 'Unaware';

function encounter(path: Path, ability: Ability, seed = 'pair-0', patchMode = false, damaged = false) {
  const fixed = { level: 50, fixedIv: 31, nature: 'Serious', rng: () => 0.35, patchMode };
  const player = createRogueMon({
    ...fixed, uid: 'p1', speciesId: 'quagsire', ability,
    customMoves: ['protect', 'earthquake', 'surf', 'recover'],
  });
  if (damaged) player.currentHp -= 30;
  const foe = createRogueMon({
    ...fixed, uid: 'e1', speciesId: 'blastoise', ability: 'Torrent',
    customMoves: ['surf', 'tackle', 'protect', 'bite'],
  });
  const session = new RogueBattleSession([player], [foe], {
    kind: path === 'trainer' ? 'TRAINER' : 'BOSS',
    battleRole: path === 'trainer' ? 'OTHER' : 'GYM',
    stage: 3, levelCap: 50, difficulty: 'AVERAGE', enemyName: 'test', battleSeed: seed, patchMode,
    aiConfig: { ...DEFAULT_AI_REMOTE_CONFIG, killSwitch: path === 'disabled', hardTimeoutMs: path === 'timeout' ? 300 : 1800 },
  });
  if (path === 'timeout') {
    session.setEnemyDecider(new BrowserWorkerDecider(() => ({
      onmessage: null, onerror: null, postMessage() {}, terminate() {},
    })));
  }
  return session;
}

function internals(session: RogueBattleSession) {
  return session as unknown as {
    battle: { log: string[]; toJSON(): unknown };
    buildEnemyDecisionRequest(): EnemyDecisionRequest | null;
    getEnemyFailureTargetSig(): string;
  };
}

function enemyMoves(session: RogueBattleSession) {
  return internals(session).battle.log.filter(line => line.startsWith('|move|p2')).map(line => line.split('|')[3]);
}

async function opener(path: Path, ability: Ability, moveSlot: number, seed: string, patchMode = false) {
  const session = encounter(path, ability, seed, patchMode);
  try {
    const signature = internals(session).getEnemyFailureTargetSig();
    await session.submitActionAsync({ type: 'move', moveSlot });
    const moves = enemyMoves(session);
    assert.equal(moves.length, 1, path);
    if (path === 'timeout') assert.equal(session.getAiTelemetry()?.timeoutCount, 1);
    return { move: moves[0], signature };
  } finally {
    session.dispose();
  }
}

for (const path of ['trainer', 'gym', 'disabled', 'timeout'] as const) {
  test(`AI ${path}: unrevealed ability and current input do not determine the first move`, async () => {
    for (const seed of path === 'timeout' ? ['pair-0'] : ['pair-0', 'pair-1', 'pair-7']) {
      const expected = await opener(path, 'Unaware', 1, seed);
      assert.deepEqual(await opener(path, 'Water Absorb', 1, seed), expected, seed);
      assert.deepEqual(await opener(path, 'Water Absorb', 2, seed), expected, seed);
    }
  });
}

test('A public Water Absorb activation informs the next turn without changing real ability resolution', () => {
  const s = encounter('trainer', 'Water Absorb');
  const start = internals(s).getEnemyFailureTargetSig();
  s.submitAction({ type: 'move', moveSlot: 2 });
  assert.deepEqual(enemyMoves(s), ['Surf']);
  assert.ok(internals(s).battle.log.some(line => line.includes('[from] ability: Water Absorb')));
  assert.notEqual(internals(s).getEnemyFailureTargetSig(), start);
  const req = internals(s).buildEnemyDecisionRequest();
  assert.ok(req);
  assert.equal(JSON.parse(req.battleSnapStr).sides[0].pokemon[0].ability, 'waterabsorb');
  s.submitAction({ type: 'move', moveSlot: 1 });
  assert.equal(enemyMoves(s).length, 2);
  assert.notEqual(enemyMoves(s)[1], 'Surf');
  s.dispose();
});

test('Patch-mode trainer and ordinary trainer both use public intel, without sharing the mode', async () => {
  const run = (ability: Ability) => opener('trainer', ability, 1, 'pair-0', true);
  assert.deepEqual(await run('Unaware'), await run('Water Absorb'));
});

test('AI request creation fails closed when the battle cannot be serialized', () => {
  const s = encounter('gym', 'Water Absorb');
  const b = internals(s).battle;
  const original = b.toJSON;
  b.toJSON = () => { throw new Error('unsupported public snapshot'); };
  try {
    assert.equal(internals(s).buildEnemyDecisionRequest(), null);
  } finally {
    b.toJSON = original;
    s.dispose();
  }
});

test('Item free turns use the same public view and credit absorption to the healed target', async () => {
  for (const ability of ['Water Absorb', 'Unaware'] as const) {
    const s = encounter('gym', ability, 'pair-0', false, true);
    await s.submitActionAsync({ type: 'heal', itemId: 'potion', partySlot: 1 });
    assert.deepEqual(enemyMoves(s), ['Surf']);
    const sig = internals(s).getEnemyFailureTargetSig();
    assert.equal(sig.includes('Water Absorb'), ability === 'Water Absorb');
    s.dispose();
  }

  const intel = new RevealedIntelTracker('p1');
  intel.observeRawLogLine('|-heal|p2a: Enemy|90/100|[from] ability: Volt Absorb|[of] p1a: Hero',
    () => ({ uid: 'hero', speciesId: 'pikachu' }));
  assert.equal(intel.getRecord('hero'), undefined, 'do not attribute an enemy ability to the attacker');
});

test('Forced enemy replacement remains legal with a copied team and hidden player traits', () => {
  const replacements = (ability: Ability) => {
    const fixed = { level: 50, fixedIv: 31, nature: 'Serious', rng: () => 0.35 };
    const lead = createRogueMon({
      ...fixed, uid: 'lead', speciesId: 'quagsire', ability, customMoves: ['earthquake'],
    });
    const foe = (speciesId: string, move: string) =>
      createRogueMon({ ...fixed, uid: speciesId, speciesId, customMoves: [move] });
    const first = foe('magikarp', 'splash');
    first.currentHp = 1;
    const s = new RogueBattleSession([lead], [first, foe('blastoise', 'surf'), foe('venusaur', 'gigadrain')], {
      kind: 'BOSS', battleRole: 'GYM', stage: 3, levelCap: 50, difficulty: 'AVERAGE',
      enemyName: 'test', battleSeed: 'replacement',
    });
    const snap = s.submitAction({ type: 'move', moveSlot: 1 });
    assert.equal(snap.outcome, 'ONGOING');
    assert.ok(snap.enemyActive && ['venusaur', 'blastoise'].includes(snap.enemyActive.speciesId));
    s.dispose();
    return snap.enemyActive.speciesId;
  };
  assert.equal(replacements('Water Absorb'), replacements('Unaware'));
});
