// 只读离线测算。运行方式见同目录 README.md。
import { adapter, core, Dex, assert, variant, seedCount, starterSpeciesId, species, pools, inPool,
  trainerPlan, boss, eligible, protect, normalizedItem, considerTeam } from './common.mjs';

// 地图统计的是能走到首领的完整路径。每个地图种子只计一次，不按岔路数量加权。
const isTough = n => n.roomType === 'ROUTE' && n.subType === 'TOUGH';
const isNurse = n => n.roomType === 'RESTSTOP' && ['DAYCARE', 'FULL'].includes(n.subType);
const isShop = n => n.roomType === 'RESTSTOP' && ['SHOP', 'FULL'].includes(n.subType || 'SHOP');
const isTutor = n => n.roomType === 'RESTSTOP' && ['BATTLE', 'FULL'].includes(n.subType);

function measureRoutes(nodes, row) {
  const byId = new Map(nodes.map(n => [n.id, n]));
  let min = Infinity, max = 0, nurse = false, shop = false, tutor = false, both = false, nurseWithMin = Infinity;
  function walk(n, count, heal, teach) {
    count += Number(isTough(n));
    shop ||= isShop(n);
    heal ||= isNurse(n);
    teach ||= isTutor(n);
    if (n.roomType === 'BOSS') {
      min = Math.min(min, count);
      max = Math.max(max, count);
      nurse ||= heal;
      tutor ||= teach;
      both ||= heal && teach;
      if (heal) nurseWithMin = Math.min(nurseWithMin, count);
      return;
    }
    assert(n.nextIds.length > 0);
    for (const next of n.nextIds) {
      const child = byId.get(next);
      assert(child && child.depth === n.depth + 1);
      walk(child, count, heal, teach);
    }
  }
  for (const n of nodes) if (n.depth === 0) walk(n, 0, false, false);
  assert(Number.isFinite(min));
  row.routes += nodes.filter(n => n.roomType === 'ROUTE').length;
  row.toughNodes += nodes.filter(isTough).length;
  row.allPathsTough += Number(min > 0);
  row.allPathsTwoTough += Number(min > 1);
  row.canChooseTough += Number(max > min);
  row.canBuyRevive += Number(shop);
  row.shopWithoutNurse += Number(shop && !nurse);
  row.noShopOrNurse += Number(!shop && !nurse);
  row.noShopNurseAndForcedTough += Number(!shop && !nurse && min > 0);
  row.canVisitNurse += Number(nurse);
  row.canVisitTutor += Number(tutor);
  row.canVisitBoth += Number(both);
  row.noNurseAndForcedTough += Number(!nurse && min > 0);
  row.nurseOnCalmPath += Number(nurseWithMin === 0);
  row.sumMin += min;
  row.sumMax += max;
  return tutor;
}

const stageCount = 14;
const stages = fn => Array.from({ length: stageCount }, (_, i) => fn(i));
const routes = stages(i => ({
  stage: i + 1, routes: 0, toughNodes: 0, allPathsTough: 0, allPathsTwoTough: 0,
  canBuyRevive: 0, shopWithoutNurse: 0, noShopOrNurse: 0, noShopNurseAndForcedTough: 0,
  canChooseTough: 0, canVisitNurse: 0, canVisitTutor: 0, canVisitBoth: 0,
  noNurseAndForcedTough: 0, nurseOnCalmPath: 0, sumMin: 0, sumMax: 0, noTutorToDate: 0,
}));
const difficulties = ['EASY', 'AVERAGE', 'BRUTAL'];
const rawAverage = (sum, n) => Number((sum / n).toFixed(2));
function parameters(difficulty) {
  return stages(stage => {
    const opts = { stage, difficulty, isKeyTrainer: true };
    const size = adapter.calculateAuthenticTrainerTeamSize({ ...opts, role: 'BOSS', doubles: false });
    const slots = Array.from({ length: size }, (_, i) => adapter.shouldUseCompetitiveSet({
      ...opts, monIndex: i, totalMonCount: size,
    })).filter(Boolean).length;
    return { stage: stage + 1, size, slots, iv: adapter.calculateAuthenticTrainerFixedIv(opts) };
  });
}

const table = Object.fromEntries(difficulties.map(d => [d, parameters(d)]));
const controls = Object.fromEntries(difficulties.map(d => [d, table[d].map(p => ({
  ...p, members: 0, held: 0, withField: 0, rawTotal: 0, adjustedTotal: 0, aceLevel: 0,
}))]));
function measureTeam(row, encounter) {
  const team = encounter.enemyTeam;
  assert.equal(team.length, row.size);
  row.members += team.length;
  row.held += team.filter(m => Boolean(m.item)).length;
  row.withField += Number(Boolean(encounter.initialWeather || encounter.initialTerrain));
  row.rawTotal += team.reduce((s, m) => s + species(m.speciesId).bst, 0);
  row.adjustedTotal += team.reduce((s, m) => s + m.bst, 0);
  row.aceLevel = Math.max(row.aceLevel, ...team.map(m => m.level));
  assert(team.every(m => m.ivs.hp === row.iv));
}

// 只沿现代图鉴内原有进化链进行原始种族值估算，不重新生成配招、个体值、道具或 AI。
const scenarios = ['asIs', 'one', 'two', 'all', 'guardedOne', 'guardedTwo', 'guardedAll'];
function finalMetrics() {
  return {
    teamsWithEvo: 0, teamsWithTwo: 0, slotsWithEvo: 0, pastSlots: 0, protectedSlots: 0, protectedItems: {},
    policies: Object.fromEntries(scenarios.map(k => [k, {
      changedTeams: 0, changedSlots: 0, total: 0, below360: 0, below400: 0, overChampion: 0, means: [],
    }])),
  };
}
const rivals = Object.fromEntries(difficulties.map(d => [d, finalMetrics()]));
const examples = [];
function measureRival(final, team, champion, anchor) {
  const base = team.map(m => species(m.speciesId));
  const possible = base.filter(s => s.evos.map(species).some(eligible)).length;
  final.teamsWithEvo += Number(possible > 0);
  final.teamsWithTwo += Number(possible > 1);
  final.slotsWithEvo += possible;
  final.pastSlots += base.filter(s => s.evos.map(species).some(e => eligible(e) && e.isNonstandard === 'Past')).length;
  final.protectedSlots += team.filter((m, i) => protect.has(normalizedItem(m)) && base[i].evos.map(species).some(eligible)).length;
  for (const m of team) {
    const key = normalizedItem(m);
    if (protect.has(key) && species(m.speciesId).evos.map(species).some(eligible)) {
      final.protectedItems[key] = (final.protectedItems[key] || 0) + 1;
    }
  }
  const championSum = champion.reduce((a, m) => a + species(m.speciesId).bst, 0);
  for (const key of scenarios) {
    const row = final.policies[key];
    const protectRoles = key.startsWith('guarded');
    const limit = key === 'asIs' ? 0 : /one$/i.test(key) ? 1 : /two$/i.test(key) ? 2 : team.length;
    const { copy, applied } = considerTeam(team, limit, protectRoles);
    row.changedTeams += Number(applied > 0);
    row.changedSlots += applied;
    const sum = copy.reduce((a, m) => a + m.bst, 0);
    row.total += sum;
    row.below360 += copy.filter(s => s.bst < 360).length;
    row.below400 += copy.filter(s => s.bst < 400).length;
    row.overChampion += Number(sum > championSum);
    row.means.push(sum / team.length);
    if (anchor && key === 'guardedTwo') {
      examples.push({ seed: anchor, before: base.map(s => s.id), levels: team.map(m => m.level), guardedTwo: copy.map(s => s.id) });
    }
  }
}

for (let i = 0; i < seedCount; i++) {
  const seed = 'review-' + i;
  const schedule = core.createRunSchedule(seed);
  const plan = trainerPlan(seed);
  let hadTutor = false;
  for (let stage = 0; stage < stageCount; stage++) {
    const nodes = core.generateStagePath(seed, stage, 5, 'standard', schedule);
    hadTutor = measureRoutes(nodes, routes[stage]) || hadTutor;
    routes[stage].noTutorToDate += Number(!hadTutor);
  }
  for (const d of difficulties) {
    let champion;
    for (let stage = 0; stage < stageCount; stage++) {
      const enc = boss(seed, plan, stage, d);
      measureTeam(controls[d][stage], enc);
      if (stage === 12) champion = enc.enemyTeam;
      if (stage === 13) {
        const anchor = d === 'AVERAGE' && [1, 13].includes(i) ? seed : null;
        measureRival(rivals[d], enc.enemyTeam, champion, anchor);
      }
    }
  }
  if ((i + 1) % 100 === 0) console.error('已完成 ' + (i + 1) + ' 个配对种子');
}
for (const d of difficulties) {
  for (const row of controls[d]) {
    row.rawMean = rawAverage(row.rawTotal, row.members);
    row.adjustedMean = rawAverage(row.adjustedTotal, row.members);
    delete row.rawTotal;
    delete row.adjustedTotal;
  }
  for (const row of Object.values(rivals[d].policies)) {
    row.rawMean = rawAverage(row.total, controls[d][13].members);
    row.means.sort((a, b) => a - b);
    for (const p of [10, 50, 90]) row['p' + p] = Number(row.means[Math.ceil(seedCount * p / 100) - 1].toFixed(2));
    delete row.total;
    delete row.means;
  }
  assert.equal(rivals[d].policies.asIs.rawMean, controls[d][13].rawMean);
}
assert.deepEqual(routes.slice(2, 6).map(r => r.noTutorToDate), [208, 135, 85, 40]);
const results = { seedCount, variant, starterSpeciesId, routes, controls, rivals, examples };

function teamPace(stage, school, wally, trial) {
  const start = school ? 11 : 10;
  const previous = stage === 0 ? start : (school && stage === 1 ? 16 : core.getLevelCapForStage(stage - 1));
  const hard = school && stage === 0 ? 16 : core.getLevelCapForStage(stage);
  const release = trial && stage >= 1 && stage < 8 ? 5 : 4;
  let offset = stage === 0 ? core.getInitialLevelOffset(hard, start)
    : core.computeNextStageLevelOffset(previous, hard, release);
  const levels = [];
  for (let i = 0; i < 3; i++) {
    levels.push(core.getSoftLevelCap(hard, offset));
    offset = core.advanceLevelOffsetAfterBattle(offset, wally ? 5 : 4);
  }
  const route = ['CALM', 'AVERAGE', 'TOUGH'].map(subType =>
    adapter.calculateAuthenticRouteTrainerLevel({ stage, levelCap: hard, softLevelCap: levels[0], subType, diffBonus: 0 }));
  return { previous, hard, levels, route };
}

// 一种形态只计一次，不按该形态在玩家队伍中出现的概率加权。只看当级解锁的普通升等级进化。
// 在同一形态上比较首次/第二次可达等级，不把第一次进化后的新形态当成同一只继续累加。
const regular = [...new Set(pools.allRegular.map(s => s.id))].filter(id => adapter.isSimBattleSpecies(id));
function thresholds(level) {
  const learns = [], evolves = [];
  for (const id of regular) {
    const list = adapter.getEffectiveLevelUpLearnset(id, false);
    if (list.some(([at]) => at === level)) learns.push(id);
    for (const toId of adapter.getEligibleEvolutionIds(id, level, undefined, false)) {
      const to = species(toId);
      if (!inPool.has(toId) || to.evoLevel !== level || to.evoType) continue;
      if (!adapter.getEligibleEvolutionIds(id, level - 1, undefined, false).includes(toId)) {
        evolves.push([id, toId]);
      }
    }
  }
  return { level, learnForms: learns.length, evolveForms: new Set(evolves.map(([id]) => id)).size, evolves };
}

const shelves = {};
for (const mode of ['DAYCARE', 'FULL', 'SHOP', 'BATTLE']) {
  shelves[mode] = [false, true].map(releaseOnFaint => stages(stage => {
    const list = core.buildReststopShopItems(mode, 'test-shelf', 1, stage, false, false, { releaseOnFaint });
    return list.find(m => m.itemKey === 'revive')?.price || 0;
  }));
  assert(shelves[mode][0].every(p => p === (['SHOP', 'FULL'].includes(mode) ? 2000 : 0)));
  assert(shelves[mode][1].every(p => p === 0));
}
const pace = stages(stage => {
  const current = teamPace(stage, false, false, false);
  const trial = teamPace(stage, false, false, true);
  const thresholdsRaised = trial.levels.filter((lv, i) => current.levels[i] < lv);
  return {
    stage: stage + 1, current, trial,
    school: teamPace(stage, true, false, false).levels, schoolTrial: teamPace(stage, true, false, true).levels,
    wally: teamPace(stage, false, true, false).levels, wallyTrial: teamPace(stage, false, true, true).levels,
    newlyReachable: thresholdsRaised.map(thresholds),
  };
});

function checkGrowth(trial, amount) {
  const mon = adapter.createRogueMon({
    speciesId: 'mudbray', level: 25, fixedIv: 15, nature: 'Adamant', uid: 'g', rng: () => 0.25,
  });
  const curve = teamPace(2, false, false, trial);
  return curve.levels.map(softLevelCap => {
    const gain = adapter.applyExpGain(mon, amount, curve.hard, { softLevelCap, overLevel: false, patchMode: false });
    return { level: mon.level, exp: mon.exp, granted: gain.expGained, canEvolve: adapter.getMonPendingEvoIds(mon, false) };
  });
}
const growth = { forms: regular.length, pace, current: checkGrowth(false, 1),
  double: checkGrowth(false, 2), trial: checkGrowth(true, 1) };
assert.deepEqual(growth.current, growth.double);

function evTrack(held) {
  const mon = adapter.createRogueMon({
    speciesId: 'mudkip', level: 10, item: held, fixedIv: 15, nature: 'Adamant', uid: 'ev', rng: () => 0.2,
  });
  let sum = 0;
  const points = [];
  for (let n = 1; n <= 30; n++) {
    sum += adapter.applyPostTrainerNatureEvGain(mon, false);
    if ([1, 4, 8, 12, 16, 20, 24].includes(n) || sum === 510) points.push([n, sum]);
    if (sum === 510) break;
  }
  return points;
}

function awards(difficulty, badges, steps) {
  const isVictory = badges === 14;
  const run = { stats: { roomsCleared: steps, battlesWon: steps }, stage: badges, badges, difficulty, completedNodeIds: [] };
  const reward = core.calculatePostRunHubRewards(run, isVictory, 0);
  const gain = embarkedPcMonCount => core.calculatePostRunHubLevelGain({ badges, isVictory, difficulty, embarkedPcMonCount });
  const extra = [4, 8, 14].filter(n => n <= badges).length;
  return { badges, steps, coins: reward.hubMoneyAwarded, materials: reward.buildingSuppliesAwarded,
    solo: gain(1), pairEach: gain(2), soloTrial: gain(1) + extra, pairEachTrial: gain(2) + extra,
    materialsTrial: reward.buildingSuppliesAwarded + (difficulty === 'BRUTAL' ? extra : 0) };
}
const awardsGrid = Object.fromEntries(difficulties.map(d => [d,
  [[0, 2], [1, 4], [2, 8], [4, 16], [8, 32], [13, 52], [14, 56]].map(([b, n]) => awards(d, b, n))]));
assert.equal(awardsGrid.AVERAGE.at(-1).coins, 20000);
assert.equal(awardsGrid.AVERAGE[3].solo, 8);
Object.assign(results, { shelves, growth, evs: { noItem: evTrack(''), brace: evTrack('Macho Brace') }, awardsGrid });
console.log(JSON.stringify(results, null, 2));
