import type { BattleSimWagerPreview, RunState } from '@rogue/shared';

const protectedSupplies = new Set(['rare-candy', 'ability-patch', 'ability-capsule', 'pp-up', 'master-ball']);

// The rental battle can't use the bag. Mirror the current settlement's cash rounding
// and count only the supplies that can be taken from this run.
export function rentalWagerAmounts(
  { stage, money, bag }: Pick<RunState, 'stage' | 'money' | 'bag'>,
  wager?: Pick<BattleSimWagerPreview, 'moneyWin' | 'moneyLosePct' | 'itemLoseCount'>,
) {
  const win = wager?.moneyWin ?? 2000 + stage * 300;
  const pct = wager?.moneyLosePct ?? 40;
  const loss = Math.floor(money * (pct / 100));
  const required = wager?.itemLoseCount ?? 2;
  const available = [...Object.entries(bag.heals), ...Object.entries(bag.balls)]
    .reduce((count, [id, qty]) => count + (protectedSupplies.has(id) ? 0 : (qty ?? 0)), 0);
  const taken = Math.min(available, required);
  const penalty = taken < required ? Math.floor(money * 0.25) : 0;
  const cash = (value: number) => `₽${value.toLocaleString('zh-CN')}`;
  const losses = [
    taken > 0 && `常规补给 −${taken}`,
    penalty > 0 && `−${cash(penalty)}（25%）`,
  ];
  return {
    winText: `+${cash(win)}`,
    loseText: loss > 0 ? `−${cash(loss)}（${pct}%）` : '扣款 ₽0',
    itemLoseText: losses.filter(Boolean).join(' · ') || '无补给或现金损失',
  };
}
