import {
  PC_BOX_EXOTIC_CAPACITY,
  PC_BOX_LEGEND_CAPACITY,
  PC_BOX_REGULAR_CAPACITY,
  PC_BOX_UNIQUE_CAPACITY,
  type PlayerProfile,
  type SafariMonRecord,
  type StatBlock,
  type UniqueMonMeta,
} from '@rogue/shared';

export type PcBoxBucket = 'regular' | 'unique' | 'exotic' | 'legend';

export interface PcBoxBucketCounts {
  regular: number;
  unique: number;
  exotic: number;
  legend: number;
}

export interface PcDuplicateCleanupPlan {
  removeUids: string[];
  removeCount: number;
  refundMoney: number;
}

function sumIvBlock(ivs?: StatBlock): number {
  if (!ivs) return 0;
  return (
    (ivs.hp ?? 0) +
    (ivs.atk ?? 0) +
    (ivs.def ?? 0) +
    (ivs.spa ?? 0) +
    (ivs.spd ?? 0) +
    (ivs.spe ?? 0)
  );
}

export function classifyPcBoxBucket(mon: {
  isLegendary?: boolean;
  isUniqueVariant?: boolean;
  uniqueMeta?: UniqueMonMeta;
}): PcBoxBucket {
  if (mon.uniqueMeta?.rarity === 'EXOTIC') return 'exotic';
  if (mon.uniqueMeta || mon.isUniqueVariant) return 'unique';
  if (mon.isLegendary) return 'legend';
  return 'regular';
}

export function getPcBoxBucketCapacity(bucket: PcBoxBucket): number {
  if (bucket === 'exotic') return PC_BOX_EXOTIC_CAPACITY;
  if (bucket === 'unique') return PC_BOX_UNIQUE_CAPACITY;
  if (bucket === 'legend') return PC_BOX_LEGEND_CAPACITY;
  return PC_BOX_REGULAR_CAPACITY;
}

export function getPcBoxBucketCounts(mons: readonly SafariMonRecord[]): PcBoxBucketCounts {
  const counts: PcBoxBucketCounts = { regular: 0, unique: 0, exotic: 0, legend: 0 };
  for (const m of mons) {
    counts[classifyPcBoxBucket(m)] += 1;
  }
  return counts;
}

export type PcCleanupReason = 'starter' | 'partner' | 'daycare' | 'shiny' | 'unique' | 'exotic'
  | 'item' | 'moves' | 'pp' | 'best' | 'only' | 'last';

export interface PcMemberReview {
  mon: SafariMonRecord;
  bucket: PcBoxBucket;
  /** 1-based, stable across page, sort and search changes in this snapshot. */
  position: number;
  reasons: PcCleanupReason[];
  tiedBest: boolean;
  refund: number;
}

type CleanupSource = Pick<PlayerProfile, 'safariMons' | 'preferredStarterUid' | 'preferredStarterSpeciesId'
  | 'preferredDaycarePartnerUid' | 'preferredDaycarePartnerId' | 'daycareSlotUids'>;

/** Keep preview and server selection on exactly the same tie order and protection rules. */
export function reviewPcCleanup(profile: CleanupSource) {
  const mons = profile.safariMons ?? [];
  const plan: PcDuplicateCleanupPlan = { removeUids: [], removeCount: 0, refundMoney: 0 };
  const rows: PcMemberReview[] = [];
  if (mons.some(m => typeof m?.uid !== 'string' || !m.uid.trim()) || new Set(mons.map(m => m.uid)).size !== mons.length) {
    return { plan, rows, ambiguous: true };
  }
  const starter =
    (profile.preferredStarterUid && mons.find(m => m.uid === profile.preferredStarterUid)) ||
    (profile.preferredStarterSpeciesId
      ? mons.find(m => m.speciesId === profile.preferredStarterSpeciesId)
      : mons[0]);
  const partner =
    (profile.preferredDaycarePartnerUid && mons.find(m => m.uid === profile.preferredDaycarePartnerUid)) ||
    (profile.preferredDaycarePartnerId
      ? mons.find(m => m.speciesId === profile.preferredDaycarePartnerId && m.uid !== starter?.uid)
      : undefined);
  const daycareSlotSet = new Set(profile.daycareSlotUids ?? []);

  const counts: PcBoxBucketCounts = { regular: 0, unique: 0, exotic: 0, legend: 0 };
  const groups = new Map<string, PcMemberReview[]>();
  for (const mon of mons) {
    const bucket = classifyPcBoxBucket(mon);
    const row: PcMemberReview = {
      mon, bucket, position: ++counts[bucket], reasons: [], tiedBest: false, refund: 0,
    };
    rows.push(row);
    if (mon === starter) row.reasons.push('starter');
    if (mon === partner) row.reasons.push('partner');
    if (daycareSlotSet.has(mon.uid)) row.reasons.push('daycare');
    if (mon.shiny) row.reasons.push('shiny');
    if (bucket === 'unique' || bucket === 'exotic') row.reasons.push(bucket);
    if (mon.item) row.reasons.push('item');
    if (Array.isArray(mon.customMoveIds) && mon.customMoveIds.length) row.reasons.push('moves');
    if (mon.movePpUps != null && Object.keys(mon.movePpUps).length) row.reasons.push('pp');
    if (!mon.shiny && (bucket === 'regular' || bucket === 'legend')) {
      const group = groups.get(mon.speciesId) ?? [];
      group.push(row);
      groups.set(mon.speciesId, group);
    }
  }

  for (const group of groups.values()) {
    // Stable sort keeps the earliest stored record on equal six-stat totals.
    group.sort((a, b) => sumIvBlock(b.mon.ivs) - sumIvBlock(a.mon.ivs));
    const best = sumIvBlock(group[0].mon.ivs);
    const tied = group.length > 1 && best === sumIvBlock(group[1].mon.ivs);
    group[0].reasons.push(group.length > 1 ? 'best' : 'only');
    for (const row of group) {
      row.tiedBest = tied && sumIvBlock(row.mon.ivs) === best;
      if (row.reasons.length) continue;
      if (mons.length - plan.removeCount <= 1) {
        row.reasons.push('last');
        continue;
      }
      row.refund = row.mon.isLegendary ? 300 : 150;
      plan.removeUids.push(row.mon.uid);
      plan.removeCount++;
      plan.refundMoney += row.refund;
    }
  }
  return { plan, rows, ambiguous: false };
}

export function planPcDuplicateCleanup(profile: CleanupSource): PcDuplicateCleanupPlan {
  return reviewPcCleanup(profile).plan;
}
