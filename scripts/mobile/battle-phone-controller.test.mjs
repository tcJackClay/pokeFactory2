// Pure controller contracts for controlled starting states. These tests do
// not start the UI, record player data, or replace any browser assertions.
import assert from 'node:assert/strict';
import test from 'node:test';
import { controller, fixture, initialRun, mechanisms, move, recipes, swap, undo }
  from './battle-phone-fixtures.mjs';

const our = s => s.lastTurnMoves.filter(x => x.attackerSide === 'player');
const logs = (s, index = 0) => s.logs.slice(index).map(x => x.text).join('\n');
const remaining = s => s.availableMoves.map(m => m.pp);
function comparePP(before, after, chosen) {
  const expected = remaining(before);
  expected[chosen - 1]--;
  assert.deepEqual(remaining(after), expected);
}
function queue(q, a, b) {
  const before = q.getSnapshot();
  const waiting = q.submitAction(a);
  assert.equal(before.turn, waiting.turn);
  assert.equal(waiting.activeControlSlot, 1);
  assert.equal(waiting.pendingDoublesChoices[0].slot, 0);
  return q.submitAction(b);
}
const lock = (key, nodeIndex) => {
  const node = { id: 's0-d0-y' + nodeIndex };
  const run = { stage: 0, bag: { heals: {}, balls: {} } };
  const notes = initialRun(key)(run, {}, node);
  assert.equal(notes.controlled, true);
  assert(!('seed' in notes));
  if (node.roomType === 'BOSS') {
    assert(!run.honeyTreeEncounterByNode);
    return null;
  }
  const target = run.honeyTreeEncounterByNode[node.id].mon;
  assert.deepEqual(run.party, fixture(key).player);
  assert.deepEqual(target, fixture(key).enemy[0]);
  return controller(key, { battleSeed: [run.seed, node.id, 'honey', target.speciesId].join('-') });
};

test('controlled inputs are fresh and stable, historical saves cannot be used as a first node', () => {
  for (const name of Object.keys(recipes)) {
    const first = fixture(name), second = fixture(name);
    assert.deepEqual(first, second);
    assert.notEqual(first.player[0], second.player[0]);
    assert.throws(() => initialRun(name)({ stage: 2 }, {}, { id: 's0-d0-y0' }));
    assert.throws(() => initialRun(name)({ stage: 0 }, {}, { id: 's1-d0-y0' }));
  }
  for (const name of ['targets', 'force-pair', 'dynamax', 'together']) assert.equal(lock(name, 1), null);
});

test('single selected command consumes one PP, retained when switching and preserved on export', () => {
  const q = controller('short-screen'), before = q.getSnapshot();
  assert.equal(before.availableMoves.length, 4);
  assert.deepEqual(remaining(before), [10, 20, 20, 30]);
  const turn = q.submitAction(move(3));
  assert.equal(turn.turn, before.turn + 1);
  assert.deepEqual(our(turn).map(m => m.moveId), ['swift']);
  comparePP(before, turn, 3);
  const next = q.submitAction(swap(2));
  assert.equal(next.playerActive.speciesId, 'snorlax');
  assert.equal(next.turn, turn.turn + 1);
  const saved = q.exportSyncedParty().find(p => p.speciesId === 'eevee');
  assert.deepEqual(saved.moves.map(m => m.pp), remaining(turn));
});

test('singles and doubles choice locks, trapped state, and ignored pre-commit charge', () => {
  const lock = controller('locked').submitAction(move(1));
  assert.deepEqual(lock.availableMoves.map(m => m.disabled), [false, true, true, true]);
  const p = controller('trapped');
  const v = p.submitAction(move(1));
  assert(v.trapped && !v.forceSwitch);
  const double = controller('targets');
  const before = double.getSnapshot();
  const pending = double.submitAction(move(1, 1, 'zmove'));
  assert.equal(pending.turn, before.turn);
  assert.equal(pending.activeControlSlot, 1);
  assert.match(pending.pendingDoublesChoices[0].label, /终极伏特/);
  assert.equal(pending.gimmickCharges.zmove, true);
  const reset = double.submitAction(undo);
  assert.equal(reset.turn, before.turn);
  assert.equal(reset.pendingDoublesChoices, undefined);
  assert.equal(reset.activeControlSlot, 0);
  assert.equal(reset.gimmickState.canZMove, true);
  assert.equal(reset.gimmickCharges.zmove, true);
  assert.deepEqual(remaining(reset), remaining(before));
});

test('double target multipliers cover all six tiers, retargeted choices use the correct slots once', () => {
  const q = controller('targets'), before = q.getSnapshot();
  assert.deepEqual(before.availableMoves.map(m => m.effectivenessByTarget[1]), [4, 1, 0.5, 0]);
  assert.deepEqual(before.availableMoves.map(m => m.effectivenessByTarget[2]), [0.5, 0.25, 2, 1]);
  q.submitAction(move(1, 1));
  q.submitAction(undo);
  const t = queue(q, move(1, 2), move(1, 1));
  assert.equal(t.turn, before.turn + 1);
  assert.deepEqual(our(t).map(x => [x.attackerSlot, x.targetSlot, x.hits[0].slot]), [[0, 1, 1], [1, 0, 0]]);
  assert(our(t).every(x => x.hits[0].side === 'enemy' && x.hits[0].hpAfter === t.enemyActives[x.targetSlot].hp));
  assert(our(t)[0].hits[0].resisted);
  assert.deepEqual(q.exportSyncedParty().slice(0, 2).map(m => m.moves[0].pp), [29, 34]);
});

test('ally assistance, ally damage and spread damage remain three different visible actions', () => {
  const q = controller('allies');
  const support = queue(q, move(1, -2), move(1, 1));
  const aid = our(support)[0];
  assert.deepEqual([aid.moveId, aid.targetSide, aid.targetSlot], ['helpinghand', 'player', 1]);
  assert.match(logs(support), /帮助/);
  const single = queue(q, move(2, -2), move(2));
  assert(our(single).some(m => m.moveId === 'ember' && m.hits[0].side === 'player' && m.hits[0].slot === 1));
  assert(single.playerActives[1].hp < support.playerActives[1].hp);
  const spread = queue(q, move(3), move(2));
  const hit = our(spread).find(m => m.moveId === 'earthquake');
  assert.deepEqual(hit.hits.map(h => [h.side, h.slot]), [['player', 1], ['enemy', 0], ['enemy', 1]]);
  assert.equal(hit.target, 'allAdjacent');
});

test('single forced switch, doubles single vacancy, two vacancies and one legal reserve', () => {
  for (const [key, count] of [['force-single', 1], ['force-double', 1], ['force-pair', 2], ['force-last', 2]]) {
    const q = controller(key), start = q.getSnapshot();
    const forced = start.doubles ? queue(q, move(1, 1), move(1, 2)) : q.submitAction(move(1));
    assert(forced.forceSwitch && !forced.reviving);
    assert.equal(forced.faintedInBattle, count);
    assert.equal(forced.playerActives.filter(p => p.fainted).length, count);
    let after = q.submitAction(swap(start.doubles ? 3 : 2));
    if (key === 'force-pair') {
      assert.equal(after.turn, forced.turn);
      assert.equal(after.activeControlSlot, 1);
      assert.deepEqual(after.pendingSwitchUids, [start.playerParty[2].uid]);
      const duplicate = q.submitAction(swap(3));
      assert.deepEqual(duplicate.pendingSwitchUids, after.pendingSwitchUids);
      assert.equal(duplicate.turn, after.turn);
      assert.match(logs(duplicate), /已被另一个出战位选中/);
      after = q.submitAction(swap(4));
    }
    assert(!after.forceSwitch && !after.reviving && !after.pendingSwitchUids);
    assert.equal(after.turn, start.turn + 1);
    assert.equal(after.playerActives.filter(m => !m.fainted).length, key === 'force-last' || !start.doubles ? 1 : 2);
    assert(after.availableMoves.some(m => !m.disabled));
    assert.equal(after.faintedInBattle, count);
  }
});

for (const id of mechanisms) test(id + ' consumes its charge and one PP, isolated from permanent party form', () => {
  const action = { mega: 'canMega', zmove: 'canZMove', dynamax: 'canDynamax', tera: 'canTera' }[id];
  const phrase = { mega: /超级进化/, zmove: /Z 力量/, dynamax: /超极巨深渊灭焰/, tera: /太晶化为【水】/ }[id];
  const q = controller(id), before = q.getSnapshot();
  assert.equal(before.gimmickState[action], true);
  assert.equal(before.gimmickCharges[id], true);
  for (const config of [{ enabledGimmicks: [] }, { gimmickCharges: { [id]: false } }])
    assert.equal(controller(id, config).getSnapshot().gimmickState[action], false);
  const used = q.submitAction(move(1, 1, id));
  assert.equal(used.gimmickState[action], false);
  assert.deepEqual(used.gimmickCharges, { [id]: false });
  assert.match(logs(used), phrase);
  comparePP(before, used, 1);
  if (id === 'mega') assert.equal(used.playerActive.speciesId, 'charizardmegax');
  if (id === 'zmove') assert(our(used)[0].isZOrMax && our(used)[0].moveId !== 'thunderbolt');
  if (id === 'dynamax') {
    assert(used.playerActive.isDynamaxed);
    assert(used.playerActive.maxHp > before.playerActive.maxHp);
  }
  if (id === 'tera') assert.deepEqual(used.playerActive.types, ['Water']);
  const saved = q.exportSyncedParty()[0];
  assert.equal(saved.speciesId, before.playerActive.speciesId);
  assert.equal(saved.maxHp, before.playerActive.maxHp);
  assert.equal(saved.moves[0].pp, before.availableMoves[0].pp - 1);
});

test('one boss controller permits four independent mechanisms on distinct members', () => {
  const q = controller('together');
  const expected = Object.fromEntries(mechanisms.map(k => [k, true]));
  for (const [i, id] of mechanisms.entries()) {
    if (i) q.submitAction(swap(i + 1));
    const t = q.submitAction(move(1, 1, id));
    expected[id] = false;
    assert.deepEqual(t.gimmickCharges, expected);
  }
});

test('all three stored tree node IDs yield actual priority, status and damage immunity, misses and type damage', () => {
  for (const n of [0, 1, 2]) {
    const q = lock('priority', n);
    const normal = q.submitAction(move(2)), priority = q.submitAction(move(1));
    assert.deepEqual(normal.lastTurnMoves.map(t => t.attackerSide), ['enemy', 'player']);
    assert.deepEqual(priority.lastTurnMoves.map(t => t.attackerSide), ['player', 'enemy']);
    assert.equal(our(priority)[0].moveId, 'quickattack');
    assert(priority.playerActive.hp > 0 && priority.playerActive.hp < normal.playerActive.hp);
    const m = lock('immune', n), before = m.getSnapshot();
    const immune = m.submitAction(move(1)), status = m.submitAction(move(2)), bite = m.submitAction(move(3));
    for (const [turn, previous, slot] of [[immune, before, 1], [status, immune, 2]]) {
      comparePP(previous, turn, slot);
      assert(our(turn)[0].hits[0].immune && !our(turn)[0].missed);
      assert.equal(turn.enemyActive.hp, previous.enemyActive.hp);
      assert.equal(turn.enemyActive.status, previous.enemyActive.status);
      assert.match(logs(turn, previous.logs.length), /没有效果/);
    }
    assert.equal(our(status)[0].category, 'Status');
    assert.equal(our(immune)[0].category, 'Physical');
    assert(our(bite)[0].hits[0].superEffective && bite.enemyActive.hp < status.enemyActive.hp);
    assert.match(logs(bite, status.logs.length), /效果绝佳/);
    const random = lock('miss', n), initial = random.getSnapshot();
    const fail = random.submitAction(move(1));
    assert(our(fail)[0].missed && !our(fail)[0].hits?.length);
    assert.equal(initial.enemyActive.hp, fail.enemyActive.hp);
    assert.match(logs(fail), /没有命中/);
    comparePP(initial, fail, 1);
  }
});

test('both weather changes have explicit counters and opposite effects on the same water move', () => {
  for (const n of [0,1,2]) {
    const q = lock('weather', n);
    const [a,b,c,d] = [1,2,3,2].map(k => q.submitAction(move(k)));
    assert.deepEqual([a,b,c,d].map(s => [s.weather, s.weatherTurns]),
      [['raindance',4], ['raindance',3], ['sunnyday',4], ['sunnyday',3]]);
    assert.match(logs(a), /下雨/);
    assert.match(logs(c, b.logs.length), /大晴天/);
    const wet = a.enemyActive.hp - b.enemyActive.hp, dry = c.enemyActive.hp - d.enemyActive.hp;
    assert(wet > dry && dry > 0);
    comparePP(a, b, 2);
    comparePP(c, d, 2);
  }
});

test('breakout then capture, ordinary defeat and win produce distinct reports', () => {
  for (const n of [0,1,2]) {
    const q = lock('capture', n);
    const escaped = q.submitAction({ type:'ball', ballId:'poke-ball' });
    assert.equal(escaped.outcome, 'ONGOING');
    assert(!escaped.caughtMon);
    assert.match(logs(escaped), /挣脱/);
    const caught = q.submitAction({ type:'ball', ballId:'master-ball' });
    assert.equal(caught.outcome, 'CAUGHT');
    assert.equal(caught.caughtMon.speciesId, 'blissey');
    assert.match(logs(caught, escaped.logs.length), /成功收服/);
    const victory = lock('win', n).submitAction(move(1)), loss = lock('loss', n).submitAction(move(1));
    assert.equal(victory.outcome, 'WIN');
    assert.equal(victory.enemyActive.hp, 0);
    assert.match(logs(victory), /战斗胜利/);
    assert.equal(loss.outcome, 'LOSE');
    assert.equal(loss.playerActive.hp, 0);
    assert.equal(loss.faintedInBattle, 1);
    assert.match(logs(loss), /全部宝可梦都失去/);
  }
});
