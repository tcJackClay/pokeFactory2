import test from 'node:test';
import assert from 'node:assert/strict';
import { createRogueMon } from '../packages/battle-adapter/src/monFactory.js';
import { RogueBattleSession } from '../packages/battle-adapter/src/RogueBattleSession.js';
import { attackTargets } from '../apps/web/src/components/battleVfx/targets.js';

const mon = (speciesId: string, move = 'Splash', ability?: string) => createRogueMon({
  uid: 'own-' + speciesId, speciesId, level: 50, nature: 'Hardy', fixedIv: 31, rng: () => 0.27,
  customMoves: [move], ...(ability ? { ability } : {}),
});
const session = (team: ReturnType<typeof mon>[], response = 'Tackle') => new RogueBattleSession(
  team, [{ ...mon('snorlax', response), uid: 'other' }], {
    battleSeed: 'visual-test', kind: 'WILD', enemyName: 'test', levelCap: 50, stage: 0, difficulty: 'EASY',
  });

test('illusion uses the active UID, shows the disguise at entry and reveals only after the hit', () => {
  const battle = session([mon('pikachu'), mon('zoroark', 'Tackle', 'Illusion'), mon('snorlax')]);
  const next = battle.submitAction({ type: 'switch', partySlot: 2 });
  const [entry, reveal] = next.turnCues!;
  assert.ok(entry.kind === 'entry' && entry.beforeMove === 0);
  assert.equal(entry.mon.uid, 'own-zoroark');
  assert.equal(entry.mon.speciesId, 'snorlax');
  assert.equal(entry.mon.hp, next.playerActive!.maxHp);
  const hit = next.lastTurnMoves![0].hits![0];
  assert.equal(hit.uid, entry.mon.uid);
  assert.ok(hit.hpAfter! < entry.mon.hp);
  assert.equal(next.playerActive!.hp, hit.hpAfter);
  assert.ok(reveal.kind === 'form' && reveal.beforeMove === 1);
  assert.equal(reveal.uid, entry.mon.uid);
  assert.equal(reveal.appearance.speciesId, 'zoroark');
});

test('a switch-in frame cannot include a future debuff or item from the result snapshot', () => {
  const next = session([mon('pikachu'), mon('snorlax')], 'Charm').submitAction({ type: 'switch', partySlot: 2 });
  const entry = next.turnCues![0];
  assert.ok(entry.kind === 'entry');
  assert.deepEqual(entry.mon.boosts, {});
  assert.equal(entry.mon.item, undefined);
  assert.equal(next.playerActive!.boosts.atk, -2);
});

test('Stance Change precedes Iron Head; Transform affects the user before the opponent hits', () => {
  const sword = session([mon('aegislash', 'Iron Head')]).submitAction({ type: 'move', moveSlot: 1 });
  const stance = sword.turnCues![0];
  assert.ok(stance.kind === 'form' && stance.beforeMove === 0);
  assert.equal(stance.appearance.speciesId, 'aegislashblade');
  const copy = session([mon('ditto', 'Transform', 'Limber')]).submitAction({ type: 'move', moveSlot: 1 });
  const form = copy.turnCues![0];
  assert.ok(form.kind === 'form' && form.beforeMove === 1);
  assert.equal(form.uid, 'own-ditto');
  assert.equal(form.appearance.speciesId, 'snorlax');
  assert.deepEqual(attackTargets(copy.lastTurnMoves![0], copy), [{ side: 'player', slot: 0, result: 'support' }]);
  assert.equal(copy.lastTurnMoves![1].hits![0].uid, 'own-ditto');
});
