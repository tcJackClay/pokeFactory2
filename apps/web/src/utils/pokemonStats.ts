import type { StatBlock } from '@rogue/shared';

export const STAT_IV_ROWS: ReadonlyArray<{ key: keyof StatBlock; label: string }> = [
  { key: 'hp', label: 'HP' },
  { key: 'atk', label: '攻击' },
  { key: 'def', label: '防御' },
  { key: 'spa', label: '特攻' },
  { key: 'spd', label: '特防' },
  { key: 'spe', label: '速度' },
];

export function getStatLabelZh(key: keyof StatBlock): string {
  return STAT_IV_ROWS.find((r) => r.key === key)?.label ?? key;
}

export function getIvTotal(ivs: StatBlock): number {
  return ivs.hp + ivs.atk + ivs.def + ivs.spa + ivs.spd + ivs.spe;
}

export function countBestIvs(ivs: StatBlock): number {
  return STAT_IV_ROWS.reduce((acc, row) => acc + (ivs[row.key] >= 31 ? 1 : 0), 0);
}
