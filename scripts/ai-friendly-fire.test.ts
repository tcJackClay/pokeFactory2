import assert from 'node:assert/strict';
import test from 'node:test';
import { createRogueMon, RogueBattleSession } from '../packages/battle-adapter/src/index.js';

// Keep the battle seed constant and vary ONLY the four individuals. The old
// regression used random natures, so a failure depended on the attack stat.
function doubles(seed: number, options: {
  ally?: string;
  ability?: string;
  moves?: string[];
  reverse?: boolean;
  target?: string;
} = {}) {
  let state = seed >>> 0;
  const rng = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const mon = (speciesId: string, customMoves: string[], ability?: string) =>
    createRogueMon({ uid: speciesId, speciesId, customMoves, level: 50, rng, ability });
  const players = [mon('snorlax', ['splash']), mon(options.target ?? 'blissey', ['splash'])];
  const foes = [
    mon('garchomp', options.moves ?? ['earthquake', 'dragonclaw']),
    mon(options.ally ?? 'jolteon', ['thunderbolt'], options.ability),
  ];
  if (options.reverse) foes.reverse();
  const session = new RogueBattleSession(players, foes, {
    kind: 'BOSS', enemyName: '双打天王', levelCap: 50, difficulty: 'BRUTAL',
    doubles: true, battleSeed: 'AI-DOUBLES-FF',
  });
  try {
    session.submitAction({ type: 'move', moveSlot: 1 });
    session.submitAction({ type: 'move', moveSlot: 1 });
    const logs = session.getSnapshot().logs.map(entry => entry.text).join('\n');
    return { logs, quake: logs.includes('地震'), claw: logs.includes('龙爪') };
  } finally {
    session.dispose();
  }
}

test('Doubles prefer an effective safe attack when a spread move could knock out a teammate', () => {
  for (const seed of [0, 3, 5, 7, 11, 19, 21, 42]) {
    const result = doubles(seed);
    assert.ok(result.claw && !result.quake, 'seed ' + seed + '\n' + result.logs);
  }
  assert.ok(doubles(3, { moves: ['dragonclaw', 'earthquake'] }).claw);
  assert.ok(doubles(3, { reverse: true }).claw);
});

test('Doubles: Flying and Telepathy partners do not block Earthquake', () => {
  assert.ok(doubles(3, { ally: 'zapdos' }).quake);
  assert.ok(doubles(3, { ally: 'gardevoir', ability: 'Telepathy' }).quake);
});

test('Doubles: keep the original option when there is no usable safer attack', () => {
  assert.ok(doubles(3, { moves: ['earthquake'] }).quake);
  assert.ok(doubles(3, { moves: ['earthquake', 'splash'] }).quake);
  assert.ok(doubles(3, { moves: ['earthquake', 'shadowclaw'] }).quake);
});
