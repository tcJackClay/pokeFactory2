// 第 3、4、5、13、14 关的同种子对照，不读写游戏档案。
import { adapter, assert, species, considerTeam, normalizedItem } from './common.mjs';
import { fixture, play, rng } from './reference.mjs';

function scratchFor(team) {
  const keys = team.map(normalizedItem);
  return {
    hasLeftovers: keys.includes('leftovers'), hasShellBell: keys.includes('shellbell'),
    hasBlackSludge: keys.includes('blacksludge'), hasChoiceItem: keys.some(k => k.startsWith('choice')),
    hasFocusSash: keys.includes('focussash'),
  };
}

// 不重抽其他席位。第 4 馆仅把第 2 只换成同种、同等级、同个体值的普通配招。
// 第 14 关只重配实际进化的席位。重配使用独立固定种子，避免改变未选成员。
function alternative(seed, stage, team) {
  const { copy } = stage === 13 ? considerTeam(team, 2, true) : { copy: team.map(m => species(m.speciesId)) };
  const changing = team.map((m, i) => stage === 3 ? i === 1 : m.speciesId !== copy[i].id);
  const scratch = scratchFor(team.filter((_, i) => !changing[i]));
  const changed = [];
  const out = team.map((m, i) => {
    if (!changing[i]) return m;
    const n = adapter.buildTrainerMonWithCompetitiveSet({
      sp: copy[i], level: m.level, difficulty: 'AVERAGE', stage, isKeyTrainer: true,
      // 普通第 4 馆的第一个位置恰好使用常规配招，索引仅用于取得该模板。
      monIndex: stage === 3 ? 0 : i, totalMonCount: team.length,
      doubles: false, fixedIv: m.ivs.hp, shiny: m.shiny, pokeball: m.pokeball,
      scratch, patchMode: false, rng: rng(seed + '-control-' + stage + '-' + i),
    });
    n.uid = m.uid;
    assert.equal(n.level, m.level);
    assert.equal(n.speciesId, copy[i].id);
    assert(n.moves.length > 0);
    if (stage === 3) assert(!n.item);
    changed.push([m.speciesId, n.speciesId]);
    return n;
  });
  return { team: out, changed };
}

const [begin = 0, end = 192] = process.argv.slice(2).map(Number);
assert(Number.isInteger(begin) && Number.isInteger(end) && begin >= 0 && end > begin);

for (let i = begin; i < end; i++) {
  const samples = [];
  for (const stage of [2, 3, 4, 12, 13]) {
    const { seed, line, enc, party, battleSeed } = fixture(i, stage);
    const before = play(stage, battleSeed, party, enc, enc.enemyTeam);
    const row = { i, line, stage: stage + 1, before };
    if (stage === 3 || stage === 13) {
      const next = alternative(seed, stage, enc.enemyTeam);
      row.changed = next.changed;
      row.after = next.changed.length ? play(stage, battleSeed, party, enc, next.team) : before;
    }
    samples.push(row);
  }
  console.log(JSON.stringify(samples));
  if ((i + 1) % 8 === 0) console.error('完成至 review-' + i);
}
