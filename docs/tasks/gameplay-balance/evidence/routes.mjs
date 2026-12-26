// 普通第 3 馆，取实际地图中从入口直接连向下一普通路线的第一对节点。
import { adapter, core, variant, assert, species, seedCount } from './common.mjs';
import { decide } from './pilot.mjs';

function pairOfNodes(seed) {
  const nodes = core.generateStagePath(seed, 2, 5, 'standard', core.createRunSchedule(seed));
  const ordinary = n => n.roomType === 'ROUTE' && n.subType === 'AVERAGE';
  for (const a of nodes.filter(n => n.depth === 0 && ordinary(n))) {
    const b = nodes.find(n => a.nextIds.includes(n.id) && ordinary(n));
    if (b) return [a, b];
  }
  return null;
}

function squad(second) {
  return ['marshtomp', second, 'swellow', 'breloom'].map((id, i) => adapter.createRogueMon({
    speciesId: id, uid: 'local-' + i, level: 25, nature: 'Hardy', fixedIv: 15,
    ability: species(id).abilities[0], rng: adapter.createEncounterRng('test-' + id),
  }));
}

function encounter(seed, node, cap) {
  const nodeSeed = seed + '-s2-' + (node.rngSeed !== undefined ? 'r' + node.rngSeed : node.id);
  return adapter.generateTrainerEncounter({
    seed: nodeSeed + '-tr0', stage: 2, levelCap: 35, softLevelCap: cap, diffBonus: 0,
    subType: 'AVERAGE', roomType: 'ROUTE_TRAINER', difficulty: 'AVERAGE',
    pokedexVariant: variant, evilTeamId: adapter.pickEvilTeamForSeed(seed, 'ROGUE').id,
    doubles: false, patchMode: false,
  });
}

function one(seed, node, player, cap, enemyCap) {
  const enc = encounter(seed, node, enemyCap);
  const config = {
    kind: 'TRAINER', stage: 2, levelCap: 35, softLevelCap: cap,
    difficulty: 'AVERAGE', enemyName: enc.enemyName, battleRole: 'OTHER',
    battleSeed: seed + '-' + node.id + '-tr_0-r0-a1', doubles: false,
    expAll: true, evGain: true, overLevel: false, patchMode: false,
    enabledGimmicks: [], enemyEnabledGimmicks: [], enemyGimmicksEnabled: false,
  };
  enc.enemyTeam.forEach((m, i) => { m.uid = 'other-' + i; });
  const session = new adapter.RogueBattleSession(player, enc.enemyTeam, config);
  try {
    assert.equal(session.resolvedAiTier.tierId, 'T0');
    let shot = session.getSnapshot(), count = 0;
    while (shot.outcome === 'ONGOING' && shot.turn < 60 && count++ < 100) {
      shot = session.submitAction(decide(session.battle));
    }
    const party = session.exportSyncedParty();
    const left = party.filter(m => m.currentHp > 0).length;
    const hp = Math.round(100 * party.reduce((a, m) => a + m.currentHp / m.maxHp, 0) / player.length);
    return { party, record: [shot.outcome, left, hp, shot.turn] };
  } finally {
    session.dispose();
  }
}

function run(seed, nodes, second, ownBoost, enemyBoost, secondBoost = ownBoost, accept = true) {
  const first = one(seed, nodes[0], squad(second), 29 + ownBoost, 29 + enemyBoost);
  if (first.record[0] !== 'WIN') return [first.record, null, false];
  const partner = first.party.find(m => m.uid === 'local-1');
  assert(partner);
  if (partner.currentHp > 0) assert.equal(partner.level, 29 + ownBoost);
  let evolved = false;
  if (accept && second === 'mudbray' && partner.currentHp > 0 && ownBoost) {
    evolved = adapter.evolveRogueMon(partner, 'mudsdale');
    assert(evolved);
  }
  const next = one(seed, nodes[1], first.party, 33 + secondBoost, 33 + enemyBoost);
  return [first.record, next.record, evolved];
}

const data = [];
for (let i = 0; i < seedCount; i++) {
  const seed = 'review-' + i;
  const nodes = pairOfNodes(seed);
  if (!nodes) continue;
  for (const second of ['mudbray', 'aron']) {
    data.push({ i, second, ids: nodes.map(n => n.id),
      current: run(seed, nodes, second, 0, 0),
      linked: run(seed, nodes, second, 1, 1),
      rewardOnly: run(seed, nodes, second, 1, 0),
      firstOnly: run(seed, nodes, second, 1, 0, 0),
      ...(second === 'mudbray' ? { noEvo: run(seed, nodes, second, 1, 0, 0, false) } : {}),
    });
  }
}
const totals = {};
for (const second of ['mudbray', 'aron']) {
  const group = data.filter(r => r.second === second);
  totals[second] = {};
  for (const key of Object.keys(group[0]).slice(3)) {
    const rows = group.map(r => r[key]);
    if (key === 'firstOnly' || key === 'noEvo') {
      for (const r of group) assert.deepEqual(r[key][0], r.rewardOnly[0]);
    }
    const win = x => x?.[0] === 'WIN';
    const active = rows.filter(r => win(r[0]));
    const avg = (rs, f) => Number((rs.reduce((s, r) => s + f(r), 0) / rs.length).toFixed(3));
    totals[second][key] = {
      n: rows.length, firstWon: active.length, secondWon: active.filter(r => win(r[1])).length,
      evolved: rows.filter(r => r[2]).length, battles: rows.length + active.length,
      open: rows.filter(r => [r[0][0], r[1]?.[0]].includes('ONGOING')).length,
      afterFirst: avg(rows, r => r[0][1]), hpAfterFirst: avg(rows, r => r[0][2]),
      afterBoth: avg(rows, r => r[1]?.[1] ?? 0), hpAfterBoth: avg(rows, r => r[1]?.[2] ?? 0),
      clean: rows.filter(r => r[1]?.[1] === 4).length,
      flipsToWin: group.filter(r => !win(r.current[1]) && win(r[key][1])).length,
      flipsToLoss: group.filter(r => win(r.current[1]) && !win(r[key][1])).length,
    };
  }
}
console.log(JSON.stringify({ totals, data }));
