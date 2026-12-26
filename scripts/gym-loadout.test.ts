import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createRunTrainerPlan, generateTrainerEncounter, getEffectiveLevelUpLearnset, pickEvilTeamForSeed,
  type TrainerEncounterParams,
} from '../packages/battle-adapter/src/index.js';
import { equipEnemyGimmickGear } from '../packages/game-engine/src/index.js';
import type { RunState } from '../packages/shared/src/index.js';
import { balanceRoom } from './balance-run-fixture.js';

function gym(seed: string): TrainerEncounterParams {
  const pokedexVariant = 'POKEDEX_VARIANT_ROGUE_MODERN';
  const evilTeamId = pickEvilTeamForSeed(seed, 'ROGUE').id;
  const trainers = createRunTrainerPlan({ seed, pokedexVariant, starterSpeciesId: 'mudkip', evilTeamId });
  return {
    seed: seed + '-s3-boss-scout', pokedexVariant, bossTrainerId: trainers.bossTrainerIds[3],
    roomType: 'BOSS', stage: 3, levelCap: 45, difficulty: 'AVERAGE', diffBonus: 0, doubles: false,
  };
}

const withSecond = (seed: string) => ({ ...gym(seed), gymFourSecondSlotSeed: seed + '-control-3-1' });

test('Gym 4 only replaces slot two, retaining the original roll and equipment on all four neighbors', async () => {
  const { run } = await balanceRoom('review-0', 3, 'BOSS');
  run.enemyGimmicksEnabled = true;
  run.enabledGimmicks = ['mega', 'zmove', 'tera', 'dynamax'];
  const total = Number(process.env.BALANCE_SEEDS ?? 24);
  assert.ok(Number.isInteger(total) && total >= 1);
  for (let i = 0; i < total; i++) {
    const seed = 'review-' + i;
    run.seed = seed;
    const params = withSecond(seed);
    const control = generateTrainerEncounter({ ...params, gymFourSecondSlotSeed: undefined });
    const tuned = generateTrainerEncounter(params);
    assert.deepEqual(generateTrainerEncounter(params), tuned, seed + ' replay');
    const { enemyTeam: base, ...oldMeta } = control;
    const { enemyTeam: next, ...newMeta } = tuned;
    assert.deepEqual(newMeta, oldMeta, seed);
    assert.equal(next.length, 5);
    for (const pos of [0, 2, 3, 4]) assert.deepEqual(next[pos], base[pos], seed + ' neighbor ' + pos);
    for (const key of ['uid', 'speciesId', 'level', 'ivs', 'evs', 'shiny', 'pokeball', 'maxHp'] as const) {
      assert.deepEqual(next[1][key], base[1][key], seed + ' ' + key);
    }
    assert.equal(next[1].item, '', seed);
    const moves = next[1].moves.map(m => m.id);
    assert.ok(moves.length && moves.length <= 4 && new Set(moves).size === moves.length, seed);
    assert.ok(!moves.some(move => ['naturalgift', 'recycle', 'fling', 'belch', 'helpinghand'].includes(move)), seed);
    // Optional enemy mechanics are applied after the team is built.
    equipEnemyGimmickGear(base, run, control.specialtyType);
    equipEnemyGimmickGear(next, run, tuned.specialtyType);
    for (const pos of [0, 2, 3, 4]) assert.deepEqual(next[pos], base[pos], seed + ' gear ' + pos);
  }
});

test('Gym 4 normal singles: the actual battle gets a usable itemless set, with no extra level or reroll', async () => {
  const { enter } = await balanceRoom('review-5', 3, 'BOSS');
  const room = await enter();
  const team = room.encounter!.enemyTeam;
  assert.deepEqual(team, generateTrainerEncounter(withSecond('review-5')).enemyTeam);
  assert.deepEqual(team.map(m => m.level), [44, 44, 44, 44, 45]);
  const second = team[1];
  assert.equal(second.speciesId, 'simisear');
  assert.equal(second.moves.length, 4);
  const learned = getEffectiveLevelUpLearnset(second.speciesId).filter(([level]) => level <= second.level);
  for (const move of second.moves) assert.ok(learned.some(([, id]) => id === move.id), move.id);
  assert.ok(!second.moves.some(m => m.id === 'naturalgift' || m.id === 'recycle'));
});

test('the sign and actual battle use the same lead, ace and trainer', async () => {
  const sign = await balanceRoom('review-9', 3, 'SIGN');
  const boss = await balanceRoom('review-9', 3, 'BOSS');
  for (const f of [sign, boss]) f.run.signIntelBought = { s3: { lead: true, ace: true } };
  const { signScout } = await sign.enter();
  const { encounter } = await boss.enter();
  assert.ok(signScout?.leadMon && signScout.aceMon && encounter);
  assert.equal(signScout.bossName, encounter.enemyName);
  for (const [peek, pos] of [[signScout.leadMon, 0], [signScout.aceMon, 4]] as const) {
    assert.equal(peek.speciesId, encounter.enemyTeam[pos].speciesId);
    assert.equal(peek.level, encounter.enemyTeam[pos].level);
  }
});

test('the actual gym keeps its original team for other settings', async () => {
  const settings: Partial<RunState>[] = [
    { battleFormat: 'MIXED' }, { campaignId: 'gauntlet' }, { seasonalEventId: 'season' },
    { configLab: { expAll: true, overLevel: false, rainbowMode: true } },
  ];
  const control = generateTrainerEncounter(gym('review-5')).enemyTeam;
  for (const other of settings) {
    const { run, enter } = await balanceRoom('review-5', 3, 'BOSS');
    Object.assign(run, other);
    assert.deepEqual((await enter()).encounter?.enemyTeam, control, JSON.stringify(other));
  }
});

test('other difficulties, formats, stages, and non-gym trainers ignore the second-slot seed', () => {
  const controls: Partial<TrainerEncounterParams>[] = [
    { difficulty: 'EASY' }, { difficulty: 'BRUTAL' }, { doubles: true }, { patchMode: true },
    { stage: 2, levelCap: 35 }, { stage: 4, levelCap: 55 }, { stage: 5, levelCap: 65 },
    { roomType: 'ROUTE_TRAINER' }, { roomType: 'RIVAL' }, { roomType: 'TEAM_HIDEOUT' }, { roomType: 'BATTLE_SIM' },
  ];
  for (const other of controls) {
    const args = { ...withSecond('review-5'), ...other };
    assert.deepEqual(generateTrainerEncounter(args),
      generateTrainerEncounter({ ...args, gymFourSecondSlotSeed: undefined }), JSON.stringify(other));
  }
});
