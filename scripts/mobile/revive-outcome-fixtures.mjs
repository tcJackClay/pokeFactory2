// Test-only starting fixtures for a newly issued temporary guest. start() is
// the sole SQLite writer. Each encounter and all outcomes go through the UI.
import assert from 'node:assert/strict';
import { createRogueMon } from '../../packages/battle-adapter/src/monFactory.ts';
import { createRunSchedule } from '../../packages/rogue-core/src/index.ts';

function member(uid, speciesId, level, ability, moves, item = '', nature = 'Hardy', fixedIv = 19) {
  return createRogueMon({ uid, speciesId, level, ability, item, nature, fixedIv,
    customMoves: moves, rng: () => 0.2 });
}

function base(run, node, type) {
  assert.match(node.id, /^s0-d0-y[012]$/);
  Object.assign(node, { roomType: type, subType: undefined });
  Object.assign(run, { difficulty: 'EASY', battleFormat: 'SINGLES',
    pokedexVariant: 'POKEDEX_VARIANT_ROGUE_MODERN', activeCharms: [], activeCurses: [],
    bossTrainerIds: [], rivalEncounterStages: [], enemyGimmicksEnabled: false,
    configLab: { ...run.configLab, releaseOnFaint: false, overLevel: false } });
  run.bag.heals.revive = 0;
  run.bag.heals['max-revive'] = 0;
  return { mode: 'EASY / SINGLES / keep fainted / no overlevel, charms, curses, rival or enemy gimmicks',
    variant: run.pokedexVariant, node: node.id, room: type, controlled: true, postSetupWrites: 'only from UI' };
}

// Choose an initial run seed for the real node id. The listed seeds were
// calibrated with the unmodified constructor, not selected after seeing a win.
export function honey({ orb, reserve, item }) {
  return (run, _profile, node) => {
    const info = base(run, node, 'HONEY_TREE');
    run.seed = 'c02.' + [2, 10, 10][Number(node.id.at(-1))];
    run.stage = run.badges = 8;
    run.levelCap = run.softLevelCap = 88;
    run.party = [
      member('c02-a', 'azumarill', orb ? 88 : 10, 'Huge Power', ['Aqua Jet', 'Hydro Pump', 'Superpower']),
      member('c02-j', 'jynx', 88, 'Forewarn', ['Psychic']),
    ];
    if (reserve) run.party.push(member('c02-r', 'magikarp', 5, 'Swift Swim', ['Splash']));
    const mon = member('c02-d', 'dugtrioalola', 87, 'Tangling Hair', ['Iron Head'],
      orb ? 'Life Orb' : '', 'Adamant', 31);
    run.honeyTreeEncounterByNode = { [node.id]: { mon, baitTypes: [], usedPaidBait: false } };
    run.bag.heals[item] = 1;
    assert(run.party.every(m => m.maxHp > 0 && m.currentHp === m.maxHp));
    return { ...info, seed: run.seed, battleSeed: run.seed + '-' + node.id + '-honey-' + mon.speciesId,
      stage: run.stage, levelCap: run.levelCap, item, reserve, fullHp: true,
      enemy: { species: mon.speciesId, level: mon.level, maxHp: mon.maxHp, item: mon.item,
        moves: mon.moves.map(m => m.id), paidBait: false }, source: 'test-only persistent Honey Tree encounter' };
  };
}

export function boss(stock) {
  return (run, _profile, node) => {
    const info = base(run, node, 'BOSS');
    run.seed = 'c02.legal7'; // no enemy priority moves interrupt the three-recoil sequence
    // The guest's independent random schedule may otherwise replace a CALM
    // branch at stage 2. Let the server construct the new map after combat.
    run.schedule = createRunSchedule('c02.1');
    run.levelCap = run.softLevelCap = 15;
    run.bag.heals.revive = stock ? 1 : 0;
    const mon = member('c02-p', 'reshiram', 15, 'Turboblaze', ['Flamethrower'], 'Life Orb', 'Modest', 31);
    assert.equal(mon.maxHp, 59);
    mon.currentHp = 15;
    run.party = [mon];
    return { ...info, seed: run.seed, battleSeed: run.seed + '-' + node.id, revives: run.bag.heals.revive,
      held: mon.item, expectedRecoil: 5, levelCap: 15, scheduleSeed: 'c02.1',
      source: 'controlled lead and initial schedule, server generates boss and next map' };
  };
}

// Independent all-down checkpoints. Only valid as boundary tests. Use boss()
// above to establish whether this state can result from actual play.
export function emptyParty(type) {
  return (run, _profile, node) => {
    const info = base(run, node, type);
    run.seed = 'c02-boss';
    run.party[0].currentHp = 0;
    assert.equal(run.party.length, 1);
    if (type === 'RESTSTOP') node.subType = 'DAYCARE';
    if (type === 'ROUTE') {
      node.subType = 'CALM';
      node.rngSeed = 22;
      delete node.routeTypeHint;
      // B02's first card is a pair of potions and the second is a trainer.
      run.seed = 'b02.' + [14, 28, 42][Number(node.id.at(-1))];
    }
    return { ...info, seed: run.seed, subType: node.subType, allDown: true, revives: 0 };
  };
}
