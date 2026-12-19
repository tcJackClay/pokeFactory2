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

/**
 * Plans a safe one-click cleanup of low-IV duplicate regular/legendary (non-shiny, non-unique, non-exotic) Pokémon.
 * Always protects: active starter, active doubles partner, all shinies, all uniques/exotics,
 * all Pokémon holding an item or custom cultivated moves/PP Ups, the top-1 highest-IV non-shiny
 * individual per species, and at least 1 Pokémon in the entire PC Box.
 */
export function planPcDuplicateCleanup(
  profile: Pick<
    PlayerProfile,
    | 'safariMons'
    | 'preferredStarterUid'
    | 'preferredStarterSpeciesId'
    | 'preferredDaycarePartnerUid'
    | 'preferredDaycarePartnerId'
  >
): PcDuplicateCleanupPlan {
  const mons = profile.safariMons ?? [];
  if (mons.length <= 1) {
    return { removeUids: [], removeCount: 0, refundMoney: 0 };
  }

  const protectedUids = new Set<string>();
  const starterRec =
    (profile.preferredStarterUid && mons.find((m) => m.uid === profile.preferredStarterUid)) ||
    (profile.preferredStarterSpeciesId
      ? mons.find((m) => m.speciesId === profile.preferredStarterSpeciesId)
      : mons[0]);
  if (starterRec) protectedUids.add(starterRec.uid);

  const partnerRec =
    (profile.preferredDaycarePartnerUid && mons.find((m) => m.uid === profile.preferredDaycarePartnerUid)) ||
    (profile.preferredDaycarePartnerId
      ? mons.find((m) => m.speciesId === profile.preferredDaycarePartnerId && m.uid !== starterRec?.uid)
      : undefined);
  if (partnerRec) protectedUids.add(partnerRec.uid);

  const cleanupCandidatesBySpecies = new Map<string, SafariMonRecord[]>();
  for (const m of mons) {
    const bucket = classifyPcBoxBucket(m);
    const isStandardBucket = bucket === 'regular' || bucket === 'legend';
    const hasCultivation =
      Boolean(m.item) ||
      (Array.isArray(m.customMoveIds) && m.customMoveIds.length > 0) ||
      (m.movePpUps != null && Object.keys(m.movePpUps).length > 0);

    if (m.shiny || !isStandardBucket || hasCultivation) {
      protectedUids.add(m.uid);
    }
    if (isStandardBucket && !m.shiny) {
      const arr = cleanupCandidatesBySpecies.get(m.speciesId) ?? [];
      arr.push(m);
      cleanupCandidatesBySpecies.set(m.speciesId, arr);
    }
  }

  const removeUids: string[] = [];
  let refundMoney = 0;

  for (const group of cleanupCandidatesBySpecies.values()) {
    if (group.length <= 1) continue;
    const sorted = [...group].sort((a, b) => sumIvBlock(b.ivs) - sumIvBlock(a.ivs));
    // Always protect the single highest-IV non-shiny individual of each species
    protectedUids.add(sorted[0].uid);
    for (let i = 1; i < sorted.length; i++) {
      const candidate = sorted[i];
      if (protectedUids.has(candidate.uid)) continue;
      if (mons.length - removeUids.length <= 1) break;
      removeUids.push(candidate.uid);
      refundMoney += candidate.isLegendary ? 300 : 150;
    }
  }

  return {
    removeUids,
    removeCount: removeUids.length,
    refundMoney,
  };
}
