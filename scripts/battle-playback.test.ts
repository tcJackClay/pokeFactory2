import assert from 'node:assert/strict';
import test from 'node:test';
import { createRogueMon } from '../packages/battle-adapter/src/monFactory.js';
import { RogueBattleSession } from '../packages/battle-adapter/src/RogueBattleSession.js';
import { finalChanges, showEntry, showHp } from '../apps/web/src/components/battlePlayback.js';

const member = (speciesId: string, move = 'Splash', missing = 0, level = 50) => {
  const mon = createRogueMon({
    uid: 'mon-' + speciesId, speciesId, level, nature: 'Hardy', fixedIv: 31, rng: () => 0.25, customMoves: [move],
  });
  mon.currentHp -= missing;
  return mon;
};
const config = {
  battleSeed: 'switch-hp', kind: 'WILD', enemyName: 'test', levelCap: 50, stage: 0, difficulty: 'EASY',
} as const;

test('switch before damage uses the incoming HP, including at skip speed, without editing the party', () => {
  const lead = member('snorlax', 'Splash', 7);
  const reserve = member('stantler', 'Splash', 12);
  const session = new RogueBattleSession([lead, reserve], [member('pikachu', 'Seismic Toss', 0, 4)], config);
  const previous = session.getSnapshot();
  const next = session.submitAction({ type: 'switch', partySlot: 2 });
  assert.equal(next.turnCues?.length, 1);
  const entry = next.turnCues![0];
  assert.ok(entry.kind === 'entry' && entry.beforeMove === 0);
  assert.equal(entry.mon.uid, reserve.uid);
  assert.equal(entry.mon.hp, reserve.currentHp);
  const frame = structuredClone(previous);
  showEntry(frame, entry);
  assert.equal(frame.playerActive, frame.playerActives[0]);
  const hit = next.lastTurnMoves![0].hits![0];
  assert.equal(hit.uid, reserve.uid);
  assert.equal(showHp(previous.playerActive!, { ...hit, hp: hit.hpAfter! }), 0);
  assert.equal(showHp(frame.playerActive!, { ...hit, hp: hit.hpAfter! }), -4);
  assert.equal(frame.playerActive?.hp, next.playerActive?.hp);
  assert.equal(previous.playerActive?.hp, lead.currentHp);
  assert.equal(entry.mon.hp, reserve.currentHp);
  assert.equal(session.exportSyncedParty().find(m => m.uid === lead.uid)?.currentHp, lead.currentHp);
  assert.deepEqual(finalChanges(previous, next, 'player').map(c => [c.uid, c.diff]), [[reserve.uid, -4]]);
  assert.equal(session.submitAction({ type: 'move', moveSlot: 1 }).turnCues, undefined);
});

test('simultaneous doubles replacements have distinct slots and queued actions do not replay', () => {
  const party = ['snorlax', 'squirtle', 'stantler', 'ditto'].map(id => member(id));
  const session = new RogueBattleSession(party, [member('pikachu'), member('charmander')], { ...config, doubles: true });
  const frame = session.getSnapshot();
  const first = session.submitAction({ type: 'switch', partySlot: 3 });
  assert.equal(first.turnCues, undefined);
  assert.equal(first.lastTurnMoves, undefined);
  const next = session.submitAction({ type: 'switch', partySlot: 4 });
  const entries = next.turnCues?.filter(c => c.kind === 'entry') ?? [];
  assert.equal(entries.length, 2);
  for (const cue of entries) showEntry(frame, cue);
  assert.deepEqual(frame.playerActives.map(m => m.uid), party.slice(2).map(m => m.uid));
  assert.deepEqual(finalChanges(frame, next, 'player'), []);
  const queued = session.submitAction({ type: 'move', moveSlot: 1 });
  assert.equal(queued.turnCues, undefined);
  assert.equal(queued.lastTurnMoves, undefined);
});

test('drain recovery and recoil follow actual HP, separately from the direct hit', () => {
  for (const [move, sign] of [['Giga Drain', 1], ['Double-Edge', -1]] as const) {
    const lead = member('venusaur', move, 48);
    const session = new RogueBattleSession([lead], [member('snorlax')], config);
    const frame = session.getSnapshot();
    const next = session.submitAction({ type: 'move', moveSlot: 1 });
    const hp = next.turnCues?.filter(c => c.kind === 'hp') ?? [];
    assert.equal(hp.length, 1);
    assert.equal(hp[0].beforeMove, 1);
    assert.equal(hp[0].uid, lead.uid);
    assert.equal(Math.sign(showHp(frame.playerActive!, hp[0])), sign);
    assert.equal(frame.playerActive?.hp, next.playerActive?.hp);
    assert.equal(next.lastTurnMoves![0].hits?.length, 1);
    assert.equal(next.lastTurnMoves![0].hits![0].side, 'enemy');
  }
});

test('recoil KO does not add a fictitious attack on the user', () => {
  const lead = member('snorlax', 'Double-Edge');
  lead.currentHp = 1;
  const session = new RogueBattleSession([lead, member('squirtle')], [member('blissey')], config);
  const next = session.submitAction({ type: 'move', moveSlot: 1 });
  const recoil = next.turnCues?.filter(c => c.kind === 'hp' && c.uid === lead.uid && c.hp === 0);
  assert.equal(recoil?.length, 1);
  assert.equal(next.lastTurnMoves?.find(m => m.moveId === 'doubleedge')?.hits?.length, 1);
  assert.equal(next.forceSwitch, true);
  const replacement = session.submitAction({ type: 'switch', partySlot: 2 });
  assert.ok(replacement.turnCues?.some(c => c.kind === 'entry' && c.mon.uid === 'mon-squirtle'));
});
