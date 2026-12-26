// 整备对照。模拟玩家已有三件道具。只比较装备和空手，不推断真实商店的出现率。
import { core, assert } from './common.mjs';
import { fixture, play } from './reference.mjs';

function wear(party, line) {
  const items = line === 0
    ? { swampert: 'mysticwater', manectric: 'magnet', breloom: 'shellbell' }
    : { blaziken: 'charcoal', raichu: 'magnet', vileplume: 'shellbell' };
  let price = 0;
  const next = party.map(m => {
    assert(!m.item);
    const key = items[m.speciesId];
    if (!key) return m;
    const held = core.HELD_ITEMS_CATALOG.find(i => i.id === key);
    assert(held && held.tier === 1);
    price += held.price;
    if (key !== 'shellbell') {
      const type = { mysticwater: 'Water', magnet: 'Electric', charcoal: 'Fire' }[key];
      assert(m.moves.some(move => move.type === type && move.basePower > 0));
    }
    return { ...m, item: held.showdownName };
  });
  assert.equal(price, 3300);
  return next;
}

const [begin = 0, end = 192] = process.argv.slice(2).map(Number);
assert(Number.isInteger(begin) && Number.isInteger(end) && begin >= 0 && end > begin);
for (let i = begin; i < end; i++) {
  const samples = [];
  for (const stage of [5, 6]) {
    const { enc, party, battleSeed, line } = fixture(i, stage);
    const geared = play(stage, battleSeed, wear(party, line), enc, enc.enemyTeam);
    samples.push({ i, line, gearStage: stage + 1, geared });
  }
  console.log(JSON.stringify(samples));
}
