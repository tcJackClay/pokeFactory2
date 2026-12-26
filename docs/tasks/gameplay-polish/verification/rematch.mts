// Replays isolated first turns and forced replacements. No browser profile or save is opened.
// From the repo root, run node --import tsx docs/tasks/gameplay-polish/verification/rematch.mts
import assert from 'node:assert/strict';
import {
  createRogueMon, createRunTrainerPlan, generateTrainerEncounter,
  resolveMapNodeBattleRole, RogueBattleSession, runAiDecisionRequest,
} from '../../../../packages/battle-adapter/src/index.ts';
import { mergeRivalIntelDelta } from '../../../../packages/game-engine/src/aiHelpers.ts';
import { getLevelCapForStage } from '../../../../packages/rogue-core/src/index.ts';

const seed = 'review-22';
const plan = createRunTrainerPlan({ seed, starterSpeciesId: 'squirtle' });
const fixed = { fixedIv: 31, nature: 'Serious', rng: () => 0.35 };
const firstTurns = [];
const replacements = [];
const difficulties = ['AVERAGE', 'BRUTAL'] as const;
const visits = [...plan.rivalEncounterStages, 13];
const slot = ['protect', 'fakeout', 'aquajet', 'endure'];

assert.equal(visits.length, slot.length);

for (const difficulty of difficulties) {
  let history;
  for (const [visit, stage] of visits.entries()) {
    const level = getLevelCapForStage(stage);
    const battleSeed = seed + '-visit-' + stage;
    const rival = generateTrainerEncounter({
      seed: battleSeed, levelCap: level, stage, difficulty, diffBonus: 0, doubles: false,
      roomType: stage === 13 ? 'BOSS' : 'RIVAL',
      rivalTrainerId: plan.rivalTrainerId, rivalBaseSpeciesIds: plan.rivalBaseSpeciesIds,
      rivalHasShiny: plan.rivalHasShiny, bossTrainerId: plan.bossTrainerIds[stage],
    });
    const start = (move: string) => {
      const lead = createRogueMon({
        ...fixed, level, uid: 'hero', speciesId: 'blastoise', ability: 'Torrent',
        customMoves: [move, 'surf', 'icebeam', 'bite'],
      });
      return new RogueBattleSession([lead], structuredClone(rival.enemyTeam), {
        kind: rival.kind, enemyName: rival.enemyName, levelCap: level, stage, difficulty,
        battleRole: resolveMapNodeBattleRole(stage === 13 ? 'BOSS' : 'MINIBOSS', stage),
        battleSeed, initialPlayerIntel: history,
      });
    };
    const actual = start(slot[visit]);
    const alternative = start('hydropump');
    try {
      const known = [...(actual['playerIntelTracker'].getRecord('hero')?.moves ?? [])];
      assert.deepEqual(known, history?.hero?.moves ?? []);
      assert.ok(!known.includes(slot[visit]) && !known.includes('hydropump'));
      const a = actual['buildEnemyDecisionRequest']();
      const b = alternative['buildEnemyDecisionRequest']();
      assert.ok(a && b);
      assert.equal(a.battleRole, 'RIVAL');
      assert.ok(JSON.stringify(a) === JSON.stringify(b), 'paired public requests must match');
      const first = runAiDecisionRequest(a).choice;
      const second = runAiDecisionRequest(b).choice;
      assert.ok(first && first === second);
      await actual.submitActionAsync({ type: 'move', moveSlot: 1 });
      history = mergeRivalIntelDelta(history, actual.getAiBattleReport()?.rivalIntelDelta);
      const seen = history?.hero?.moves ?? [];
      assert.ok(seen.includes(slot[visit]), 'the selected move must have been shown at stage ' + stage);
      assert.ok(known.every(move => seen.includes(move)));
      firstTurns.push({
        difficulty, stage, level, rival: rival.enemyName, team: rival.enemyTeam.map(mon => mon.speciesId),
        known, changedTo: slot[visit], other: 'hydropump', requestsEqual: true, choices: [first, second], seen,
      });
    } finally {
      actual.dispose();
      alternative.dispose();
    }
  }

  // Both teams are controlled. Arena Trap prevents the first target from switching out.
  // Deliberately offer the same rival history. Unrelated roles must ignore it.
  for (const stage of [2, 3, 4, 5, 8, 9, 10, 11, 12, 13]) {
    for (const trapped of [true, false]) {
      const level = getLevelCapForStage(stage);
      const role = resolveMapNodeBattleRole('BOSS', stage);
      const lead = createRogueMon({
        ...fixed, level, uid: 'hero', speciesId: trapped ? 'dugtrio' : 'quagsire',
        ability: trapped ? 'Arena Trap' : 'Unaware', customMoves: ['earthquake'],
      });
      const foe = (speciesId: string, move: string) =>
        createRogueMon({ ...fixed, level, uid: speciesId, speciesId, customMoves: [move] });
      const first = trapped ? foe('pikachu', 'thundershock') : foe('magikarp', 'splash');
      const session = new RogueBattleSession([lead], [first, foe('blastoise', 'surf'), foe('venusaur', 'gigadrain')], {
        kind: 'BOSS', enemyName: 'test', difficulty, levelCap: level, stage, battleRole: role,
        battleSeed: seed + '-replacement-' + stage, initialPlayerIntel: history,
      });
      try {
        const inherited = [...(session['playerIntelTracker'].getRecord('hero')?.moves ?? [])];
        assert.deepEqual(inherited, role === 'RIVAL' ? history?.hero?.moves : []);
        const state = session.submitAction({ type: 'move', moveSlot: 1 });
        const faint = session['battle'].log.some(line => line.startsWith('|faint|p2'));
        assert.equal(faint, trapped, 'separate voluntary switches from replacements after a KO');
        assert.equal(state.outcome, 'ONGOING');
        const reserve = state.enemyActive?.speciesId;
        assert.ok(reserve === 'venusaur' || reserve === 'blastoise');
        replacements.push({
          difficulty, stage, level, role, trapped, inherited, faint,
          first: first.speciesId, reserve, outcome: state.outcome,
        });
      } finally {
        session.dispose();
      }
    }
  }
}
console.log(JSON.stringify({ seed, trainer: plan.rivalTrainerId, visits, firstTurns, replacements }, null, 2));
