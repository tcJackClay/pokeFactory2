// 第 4 馆的减压若延续到第 5、6 馆，是否会出现新的落差？
// 第 5 馆沿用 sparring.mjs 中的现行结果。第 7 馆只测现状。
import { adapter, assert, species } from './common.mjs';
import { fixture, play, rng } from './reference.mjs';

function relaxLead(seed, stage, team) {
  const [m, ...others] = team;
  const lead = adapter.buildTrainerMonWithCompetitiveSet({
    sp: species(m.speciesId), level: m.level, difficulty: 'AVERAGE', stage,
    // 以常规配招逻辑生成这一个席位。全队固定个体值沿用馆主值。
    isKeyTrainer: false, monIndex: 0, totalMonCount: team.length,
    doubles: false, fixedIv: m.ivs.hp, shiny: m.shiny, pokeball: m.pokeball,
    scratch: {}, patchMode: false, rng: rng(seed + '-control-' + stage + '-0'),
  });
  assert(!lead.item && lead.moves.length);
  assert.equal(lead.speciesId, m.speciesId);
  assert.deepEqual(lead.ivs, m.ivs);
  lead.uid = m.uid;
  return [lead, ...others];
}

const [begin = 0, end = 192] = process.argv.slice(2).map(Number);
assert(Number.isInteger(begin) && Number.isInteger(end) && begin >= 0 && end > begin);
for (let i = begin; i < end; i++) {
  const samples = [];
  for (const stage of [4, 5, 6]) {
    const { seed, enc, party, battleSeed, line } = fixture(i, stage);
    const row = { i, line, mid: stage + 1 };
    if (stage !== 4) row.before = play(stage, battleSeed, party, enc, enc.enemyTeam);
    if (stage !== 6) {
      row.after = play(stage, battleSeed, party, enc, relaxLead(seed, stage, enc.enemyTeam));
      row.changed = [[enc.enemyTeam[0].speciesId, enc.enemyTeam[0].speciesId]];
    }
    samples.push(row);
  }
  console.log(JSON.stringify(samples));
  if ((i + 1) % 12 === 0) console.error('完成至 review-' + i);
}
