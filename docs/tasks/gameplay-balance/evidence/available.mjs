// 固定参照队，只装备沿一条完整路线在普通六格货架可见的目标道具。
// 按最佳可达路径估算装备机会。未限制钱包、占用的房间和玩家是否愿意买。
import { readFileSync } from 'node:fs';
import { core, assert } from './common.mjs';
import { fixture, play } from './reference.mjs';

const { pairedMasks, gear } = JSON.parse(readFileSync(new URL('./shelves.json', import.meta.url), 'utf8'));
const positions = [[0, 1, 2], [0, 2, 3]];
const [begin = 0, end = 192] = process.argv.slice(2).map(Number);
assert(Number.isInteger(begin) && Number.isInteger(end) && begin >= 0 && end > begin);
for (const { i, line, stage, mask } of pairedMasks) {
  if (i < begin || i >= end) continue;
  const row = { i, line, shelfStage: stage, mask };
  // 无装备沿用空手结果，三件齐备沿用 gear.mjs，避免同场重复计数。
  if (mask !== 0 && mask !== 7) {
    const { enc, party, battleSeed } = fixture(i, stage - 1);
    for (const [j, slot] of positions[line].entries()) {
      if (mask & (1 << j)) {
        const item = core.HELD_ITEMS_CATALOG.find(it => it.id === gear[line][j]);
        assert(item?.tier === 1 && item.price === 1100 && !party[slot].item);
        party[slot].item = item.showdownName;
      }
    }
    row.sourced = play(stage - 1, battleSeed, party, enc, enc.enemyTeam);
  }
  console.log(JSON.stringify(row));
}
