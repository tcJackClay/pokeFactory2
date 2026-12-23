import type { UniqueLabSignalDefinition } from '@rogue/shared';

export const CHRISTMAS_EVENT_ID = 'christmas_2026';

/** 2026-12-23 00:00:00 UTC+8 */
export const CHRISTMAS_EVENT_START_MS = Date.UTC(2026, 11, 22, 16, 0, 0);
/** 2027-01-05 23:59:59 UTC+8 */
export const CHRISTMAS_EVENT_END_MS = Date.UTC(2027, 0, 5, 15, 59, 59);

export const CHRISTMAS_EVENT_REFRESH_COST = 500;
export const CHRISTMAS_EVENT_MILESTONE_STAGES = 3;

export const CHRISTMAS_THEME_ID = 'christmas_eve' as const;
export const CHRISTMAS_FRAME_ID = 'christmas_wreath' as const;
export const CHRISTMAS_TITLE_ID = 'title_christmas_courier' as const;
export const CHRISTMAS_BADGE_ID = 'badge_christmas' as const;
export const CHRISTMAS_ACHIEVEMENT_ID = 'christmas_festival' as const;

export function isChristmasEventActive(now: Date | number = Date.now()): boolean {
  const ts = typeof now === 'number' ? now : now.getTime();
  return ts >= CHRISTMAS_EVENT_START_MS && ts <= CHRISTMAS_EVENT_END_MS;
}

/**
 * 3 Seasonal Christmas-themed Exotic Pokémon (4x31 IVs, curated cross-species ability + 4-move kit).
 * Kept strictly separate from the permanent 24-species UNIQUE_LAB_SIGNALS_CATALOG so non-participants
 * never suffer an uncollectible Pokédex denominator after the event ends.
 */
export const CHRISTMAS_UNIQUE_CATALOG: readonly UniqueLabSignalDefinition[] = [
  {
    id: 'xmas_delibird',
    speciesId: 'delibird',
    nameZh: '圣诞礼官 · 信使鸟',
    taglineZh: '降雪开墙 · 冰水通吃',
    ability: 'Snow Warning',
    abilityZh: '降雪',
    signatureMoveId: 'freezedry',
    signatureMoveZh: '冷冻干燥',
    extraMoveIds: ['auroraveil', 'partingshot', 'icebeam'],
    nature: 'Timid',
  },
  {
    id: 'xmas_wyrdeer',
    speciesId: 'wyrdeer',
    nameZh: '雪橇领航 · 诡角鹿',
    taglineZh: '拨雪高速 · 剑舞神速',
    ability: 'Slush Rush',
    abilityZh: '拨雪',
    signatureMoveId: 'iciclecrash',
    signatureMoveZh: '冰柱坠击',
    extraMoveIds: ['psyshieldbash', 'swordsdance', 'extremespeed'],
    nature: 'Jolly',
  },
  {
    id: 'xmas_vulpixalola',
    speciesId: 'vulpixalola',
    nameZh: '冰晶绒尾 · 阿罗拉六尾',
    taglineZh: '妖精皮肤 · 爆音波诡计',
    ability: 'Pixilate',
    abilityZh: '妖精皮肤',
    signatureMoveId: 'boomburst',
    signatureMoveZh: '爆音波',
    extraMoveIds: ['icebeam', 'nastyplot', 'morningsun'],
    nature: 'Timid',
  },
];

export const CHRISTMAS_UNIQUE_TEMPLATE_ID_SET: ReadonlySet<string> = new Set(
  CHRISTMAS_UNIQUE_CATALOG.map((s) => s.id)
);

export function isChristmasUniqueId(id?: string | null): boolean {
  if (!id) return false;
  if (CHRISTMAS_UNIQUE_TEMPLATE_ID_SET.has(id)) return true;
  return id.startsWith('xmas_');
}

export function getChristmasUniqueTemplate(templateId?: string | null): UniqueLabSignalDefinition | null {
  if (!templateId) return null;
  return (
    CHRISTMAS_UNIQUE_CATALOG.find((s) => s.id === templateId) ??
    CHRISTMAS_UNIQUE_CATALOG.find((s) => templateId.startsWith(`${s.id}_`)) ??
    null
  );
}
