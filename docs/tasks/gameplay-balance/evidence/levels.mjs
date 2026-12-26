// 只比较第 4 馆前四名队员降低一级的效果。所有技能、特性、持物、性格、顺序保持原样。
import { adapter, assert, species } from './common.mjs';
import { fixture, play } from './reference.mjs';

function downOne(m) {
  assert.equal(m.level, 44);
  const level = m.level - 1;
  const hp = n => adapter.calcMaxHp(species(m.speciesId).baseStats.hp, m.ivs.hp, m.evs.hp, n);
  assert.equal(hp(m.level), m.maxHp);
  const maxHp = hp(level);
  return { ...m, level, exp: adapter.expForLevel(level), nextLevelExp: adapter.expForLevel(level + 1),
    maxHp, currentHp: maxHp };
}

const [begin = 0, end = 192] = process.argv.slice(2).map(Number);
assert(Number.isInteger(begin) && Number.isInteger(end) && begin >= 0 && end > begin);
for (let i = begin; i < end; i++) {
  const { line, party, enc, battleSeed } = fixture(i, 3);
  const next = enc.enemyTeam.map((m, j) => j < 4 ? downOne(m) : m);
  assert.deepEqual(next.map(m => m.level), [43, 43, 43, 43, 45]);
  const result = play(3, battleSeed, party, enc, next);
  console.log(JSON.stringify({ i, line, result }));
  if ((i + 1) % 24 === 0) console.error('完成至 review-' + i);
}
