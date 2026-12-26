// 只看商店能提供的机会。未模拟购买、持有、其他掉落和真实选路。
// 固定六只参照物种，避免不同阶段专属持物挤占格数的差异。
import { assert, core, seedCount } from './common.mjs';
const lineups = [
  ['swampert', 'manectric', 'breloom', 'gardevoir', 'crobat', 'mudsdale'],
  ['blaziken', 'pelipper', 'raichu', 'vileplume', 'absol', 'aggron'],
];
const gear = [['mysticwater', 'magnet', 'shellbell'], ['charcoal', 'magnet', 'shellbell']];
const count = n => Number(Boolean(n & 1)) + Number(Boolean(n & 2)) + Number(Boolean(n & 4));
function masks(seed, stage, nodes, line, extraHeldSlots) {
  const nodeMasks = new Map();
  for (const node of nodes) {
    let mask = 0;
    if (node.roomType === 'RESTSTOP' && ['BATTLE', 'FULL'].includes(node.subType)) {
      const key = seed + '-s' + stage + '-' + (node.rngSeed !== undefined ? 'r' + node.rngSeed : node.id);
      const items = core.buildReststopShopItems(node.subType, key, 1, stage, true, false,
        { partySpeciesIds: lineups[line], enabledGimmicks: [], extraHeldSlots });
      for (const item of items.filter(it => it.category === 'held_item' && !it.soldOut)) {
        const i = gear[line].indexOf(item.itemKey);
        if (i >= 0) { assert.equal(item.price, 1100); mask |= 1 << i; }
      }
    }
    nodeMasks.set(node.id, mask);
  }
  const index = new Map(nodes.map(n => [n.id, n]));
  const result = new Set();
  function visit(n, collected) {
    const next = collected | nodeMasks.get(n.id);
    if (n.roomType === 'BOSS') { result.add(next); return; }
    assert(n.nextIds.length);
    for (const id of n.nextIds) visit(index.get(id), next);
  }
  for (const node of nodes.filter(n => n.depth === 0)) visit(node, 0);
  assert(result.size);
  return result;
}
const total = {};
const pairedMasks = [];
for (let i = 0; i < seedCount; i++) {
  const seed = 'review-' + i;
  const schedule = core.createRunSchedule(seed);
  const maps = Array.from({ length: 7 }, (_, s) => core.generateStagePath(seed, s, 5, 'standard', schedule));
  for (const line of [0, 1]) {
    for (const extra of [0, 1]) {
      let states = new Set([0]);
      for (const [stage, nodes] of maps.entries()) {
        const options = masks(seed, stage, nodes, line, extra);
        const next = new Set();
        for (const prev of states) for (const mask of options) next.add(prev | mask);
        states = next;
        const union = [...states].reduce((a, b) => a | b, 0);
        const max = Math.max(...[...states].map(count));
        if (extra === 0 && i < 192 && i % 2 === line && stage >= 5) {
          // 能凑到最多目标物品的可达路径。平手时优先首发，其次电系，最后草系。
          const mask = [...states].filter(m => count(m) === max).sort((a, b) => a - b)[0];
          pairedMasks.push({ i, line, stage: stage + 1, mask });
        }
        for (const sample of ['all', ...(i < 192 && i % 2 === line ? ['paired'] : [])]) {
          const group = total[sample + '-' + line + '-' + (6 + extra)] ??= [];
          const row = group[stage] ??= { stage: stage + 1, n: 0, maxAvailable: [0, 0, 0, 0], falseComplete: 0 };
          row.n++;
          row.maxAvailable[max]++;
          if (union === 7 && max !== 3) row.falseComplete++;
        }
      }
    }
  }
}
console.log(JSON.stringify({ lineups, gear, total, pairedMasks }, null, 2));
