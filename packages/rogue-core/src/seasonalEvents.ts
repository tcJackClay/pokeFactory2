import type { PlayerProfile, UniqueLabSignalDefinition, UniqueMonMeta } from '@rogue/shared';
import { UNIQUE_LAB_SIGNALS_CATALOG } from './hubUpgrades.js';

export const CHRISTMAS_EVENT_ID = 'christmas_2026';

/** 2026-12-23 00:00:00 UTC+8 */
export const CHRISTMAS_EVENT_START_MS = Date.UTC(2026, 11, 22, 16, 0, 0);
/** 2027-01-05 23:59:59 UTC+8 */
export const CHRISTMAS_EVENT_END_MS = Date.UTC(2027, 0, 5, 15, 59, 59);

export const CHRISTMAS_EVENT_REFRESH_COST = 500;
export const CHRISTMAS_EVENT_MILESTONE_STAGES = 3;
export const CHRISTMAS_EVENT_RUN_STAGES = 3;
export const CHRISTMAS_EVENT_STARTER_LEVEL = 15;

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
    id: 'xmas_snorlax',
    speciesId: 'snorlax',
    nameZh: '圣诞卡比兽',
    traitZh: '圣诞',
    taglineZh: '再生厚盾 · 冰柱神速',
    ability: 'Regenerator',
    abilityZh: '再生力',
    signatureMoveId: 'milkdrink',
    signatureMoveZh: '喝牛奶',
    extraMoveIds: ['bodypress', 'iciclecrash', 'extremespeed'],
    nature: 'Adamant',
  },
  {
    id: 'xmas_stantler',
    speciesId: 'stantler',
    nameZh: '驯鹿惊角鹿',
    traitZh: '驯鹿',
    taglineZh: '加速雪橇 · 剑舞神速',
    ability: 'Speed Boost',
    abilityZh: '加速',
    signatureMoveId: 'iciclecrash',
    signatureMoveZh: '冰柱坠击',
    extraMoveIds: ['psyshieldbash', 'swordsdance', 'extremespeed'],
    nature: 'Jolly',
  },
  {
    id: 'xmas_pikachu',
    speciesId: 'pikachu',
    nameZh: '圣诞皮卡丘',
    traitZh: '圣诞',
    taglineZh: '降雪开墙 · 冰电双攻',
    ability: 'Snow Warning',
    abilityZh: '降雪',
    signatureMoveId: 'freezedry',
    signatureMoveZh: '冷冻干燥',
    extraMoveIds: ['auroraveil', 'thunderbolt', 'nastyplot'],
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

/**
 * Resolves the canonical 2-4 char Exotic trait/theme tag (without species name, e.g. '威吓', '电涌冲浪', '圣诞')
 * from an Exotic catalog ID, UniqueMonMeta, or DynamicUniqueOffer — safely compatible with legacy saves
 * whose `titleZh` still stored the pre-evolution concatenated name.
 */
export function getExoticTraitLabel(
  source?:
    | string
    | {
        exoticTemplateId?: string | null;
        uniqueId?: string | null;
        id?: string | null;
      }
    | null
): string | undefined {
  if (!source) return undefined;
  const candidates =
    typeof source === 'string'
      ? [source]
      : [source.exoticTemplateId, source.uniqueId, source.id].filter(
          (v): v is string => typeof v === 'string' && v.length > 0
        );
  for (const cid of candidates) {
    const seasonal = getChristmasUniqueTemplate(cid);
    if (seasonal) return seasonal.traitZh;
    const perm =
      UNIQUE_LAB_SIGNALS_CATALOG.find((s) => s.id === cid) ??
      UNIQUE_LAB_SIGNALS_CATALOG.find((s) => cid.startsWith(`${s.id}_`));
    if (perm) return perm.traitZh;
  }
  return undefined;
}

export interface SeasonalExoticEventEntry {
  eventId: string;
  labelZh: string;
  isActive: (now?: Date | number) => boolean;
  catalog: readonly UniqueLabSignalDefinition[];
  resolveTemplateId: (rawId?: string | null) => string | null;
  getRecordedCollection: (profile?: PlayerProfile | null) => {
    normalIds: readonly string[];
    shinyIds: readonly string[];
  };
}

export interface ExoticDexCatalogEntry extends UniqueLabSignalDefinition {
  seasonalEventId?: string;
  seasonalLabelZh?: string;
}

export const SEASONAL_EXOTIC_EVENTS: readonly SeasonalExoticEventEntry[] = [
  {
    eventId: CHRISTMAS_EVENT_ID,
    labelZh: '冬夜限定',
    isActive: isChristmasEventActive,
    catalog: CHRISTMAS_UNIQUE_CATALOG,
    resolveTemplateId: (rawId) => getChristmasUniqueTemplate(rawId)?.id ?? null,
    getRecordedCollection: (profile) => ({
      normalIds: profile?.christmasEvent?.caughtTemplateIds ?? [],
      shinyIds: profile?.christmasEvent?.caughtShinyTemplateIds ?? [],
    }),
  },
];

const PERMANENT_EXOTIC_ID_SET: ReadonlySet<string> = new Set(
  UNIQUE_LAB_SIGNALS_CATALOG.map((s) => s.id)
);

function resolvePermanentExoticIdFromMeta(meta?: UniqueMonMeta | null): string | null {
  if (!meta || meta.rarity !== 'EXOTIC') return null;
  if (meta.exoticTemplateId && PERMANENT_EXOTIC_ID_SET.has(meta.exoticTemplateId)) {
    return meta.exoticTemplateId;
  }
  const uid = typeof meta.uniqueId === 'string' ? meta.uniqueId : '';
  if (!uid) return null;
  const matched = UNIQUE_LAB_SIGNALS_CATALOG.find((s) => uid === s.id || uid.startsWith(`${s.id}_`));
  return matched?.id ?? null;
}

function resolveSeasonalExoticIdFromMeta(meta?: UniqueMonMeta | null): string | null {
  if (!meta || meta.rarity !== 'EXOTIC') return null;
  const candidate = meta.exoticTemplateId || meta.uniqueId;
  if (!candidate) return null;
  for (const ev of SEASONAL_EXOTIC_EVENTS) {
    const resolved = ev.resolveTemplateId(candidate);
    if (resolved) return resolved;
  }
  return null;
}

export function getExoticDexCollection(profile?: PlayerProfile | null): {
  normalSet: Set<string>;
  shinySet: Set<string>;
  loggedSet: Set<string>;
} {
  const normalSet = new Set<string>(profile?.collectedExoticIds ?? []);
  const shinySet = new Set<string>(profile?.collectedShinyExoticIds ?? []);

  for (const ev of SEASONAL_EXOTIC_EVENTS) {
    const rec = ev.getRecordedCollection(profile);
    for (const id of rec.normalIds) {
      const resolved = ev.resolveTemplateId(id);
      if (resolved) normalSet.add(resolved);
    }
    for (const id of rec.shinyIds) {
      const resolved = ev.resolveTemplateId(id);
      if (resolved) shinySet.add(resolved);
    }
  }

  const scanRecords = [
    ...(profile?.safariMons ?? []),
    ...(profile?.safariWildPool ?? []),
  ];
  for (const rec of scanRecords) {
    const meta = rec.uniqueMeta;
    if (!meta || meta.rarity !== 'EXOTIC') continue;
    const permId = resolvePermanentExoticIdFromMeta(meta);
    if (permId) {
      if (rec.shiny) shinySet.add(permId);
      else normalSet.add(permId);
      continue;
    }
    const seasonalId = resolveSeasonalExoticIdFromMeta(meta);
    if (seasonalId) {
      normalSet.add(seasonalId);
      if (rec.shiny) shinySet.add(seasonalId);
    }
  }

  const loggedSet = new Set<string>([...normalSet, ...shinySet]);
  return { normalSet, shinySet, loggedSet };
}

export function getVisibleExoticDexCatalog(
  profile?: PlayerProfile | null,
  now: Date | number = Date.now()
): ExoticDexCatalogEntry[] {
  const { loggedSet } = getExoticDexCollection(profile);
  const catalog: ExoticDexCatalogEntry[] = [...UNIQUE_LAB_SIGNALS_CATALOG];
  for (const ev of SEASONAL_EXOTIC_EVENTS) {
    const active = ev.isActive(now);
    for (const sig of ev.catalog) {
      if (active || loggedSet.has(sig.id)) {
        catalog.push({
          ...sig,
          seasonalEventId: ev.eventId,
          seasonalLabelZh: ev.labelZh,
        });
      }
    }
  }
  return catalog;
}
