import { adapter, core, Dex, assert, species, trainerPlan, boss } from './common.mjs';
import { accuracy, decide } from './pilot.mjs';

const playerTeams = [
  ['swampert', 'manectric', 'breloom', 'gardevoir', 'crobat', 'mudsdale'],
  ['blaziken', 'pelipper', 'raichu', 'vileplume', 'absol', 'aggron'],
];
const lowForms = { swampert: 'marshtomp', blaziken: 'combusken', aggron: 'lairon' };
const rng = s => adapter.createEncounterRng(s);

function roster(stage, line) {
  // 每个阶段使用同样的挑招标准，保留同属性加成和覆盖面。只选该形态等级表内的攻击招。
  const level = core.getLevelCapForStage(stage);
  return playerTeams[line].map((id, i) => {
    const speciesId = level < 36 ? lowForms[id] || id : id;
    const sp = species(speciesId);
    const options = adapter.getEffectiveLevelUpLearnset(speciesId, false)
      .filter(([at]) => at <= level).map(([, name]) => Dex.moves.get(name))
      .filter(m => m.exists && m.basePower > 0 && m.category !== 'Status' && !m.isZ && !m.isMax);
    const score = m => m.basePower * accuracy(m) * (sp.types.includes(m.type) ? 1.5 : 1)
      * (m.category === 'Physical' ? sp.baseStats.atk : sp.baseStats.spa);
    options.sort((a, b) => score(b) - score(a));
    const unique = options.filter((m, idx) => options.findIndex(mv => mv.id === m.id) === idx);
    const chosen = unique.filter((m, idx) => unique.findIndex(mv => mv.type === m.type) === idx);
    const customMoves = [...new Set([...chosen, ...unique])].slice(0, 4).map(m => m.id);
    assert(customMoves.length);
    const mon = adapter.createRogueMon({
      speciesId, level, nature: 'Hardy', fixedIv: 15, uid: 'p' + i, customMoves,
      item: '', ability: sp.abilities[0], rng: rng('line-' + line + '-' + i),
    });
    // 参照队 1 练度较低，参照队 2 已积累了一部分努力值。上场时全部满血。
    const wins = line === 0 ? 0 : Math.min(24, (stage + 1) * 3);
    for (let n = 0; n < wins; n++) adapter.applyPostTrainerNatureEvGain(mon);
    mon.currentHp = mon.maxHp;
    return mon;
  });
}

function play(stage, battleSeed, party, enc, team) {
  const config = {
    kind: 'BOSS', stage, levelCap: core.getLevelCapForStage(stage), enemyName: enc.enemyName,
    difficulty: 'AVERAGE', battleRole: adapter.resolveMapNodeBattleRole('BOSS', stage),
    initialWeather: enc.initialWeather, initialTerrain: enc.initialTerrain, specialtyType: enc.specialtyType,
    battleSeed, doubles: false, enabledGimmicks: [], enemyEnabledGimmicks: [],
    enemyGimmicksEnabled: false, evGain: true, patchMode: false,
  };
  const session = new adapter.RogueBattleSession(party, team, config);
  try {
    assert.equal(session.resolvedAiTier.tierId, 'T2');
    let shot = session.getSnapshot(), actions = 0;
    const sim = session.battle;
    while (shot.outcome === 'ONGOING' && shot.turn < 60 && actions < 100) {
      shot = session.submitAction(decide(sim));
      actions++;
    }
    const a = sim.p1.pokemonLeft, b = sim.p2.pokemonLeft;
    if (shot.outcome === 'WIN') assert.equal(b, 0);
    if (shot.outcome === 'LOSE') assert.equal(a, 0);
    return [shot.outcome, a, b, shot.turn, session.aiFallbackCount, session.aiTimeoutCount];
  } finally {
    session.dispose();
  }
}

function fixture(i, stage) {
  const seed = 'review-' + i;
  const plan = trainerPlan(seed);
  const schedule = core.createRunSchedule(seed);
  const line = i % 2;
  const route = core.generateStagePath(seed, stage, 5, 'standard', schedule);
  const node = route.find(n => n.roomType === 'BOSS');
  const battleSeed = seed + '-' + node.id;
  const enc = boss(seed, plan, stage);
  enc.enemyTeam.forEach((mon, j) => { mon.uid = 'e' + j; });
  const party = roster(stage, line);
  return { seed, line, enc, party, battleSeed };
}
export { fixture, play, rng };
