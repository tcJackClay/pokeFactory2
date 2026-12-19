import { getSafariNormalPoolLimit, getSafariMaxRoamers, resolveSafariField, SAFARI_LEGEND_POOL_LIMIT } from '@rogue/core';
import type { PlayerProfile, SafariOverworldAreaState, SafariWildPoolEntry, SafariZoneArea } from '@rogue/shared';

function clearEvictedMember(field: SafariOverworldAreaState | undefined, uid: string) {
  if (!field) return;
  if (field.roamingUids) field.roamingUids = field.roamingUids.filter(id => id !== uid);
  if (field.fledUids) field.fledUids = field.fledUids.filter(id => id !== uid);
  if (field.berryCalmedUids) field.berryCalmedUids = field.berryCalmedUids.filter(id => id !== uid);
  if (field.alertByUid) delete field.alertByUid[uid];
}

/** A single insertion. Never refresh or disturb the other partition's occupants. */
export function insertSafariEntry(profile: PlayerProfile, entry: SafariWildPoolEntry) {
  const pool = [...(profile.safariWildPool ?? [])];
  const partition = pool.filter(m => m.isLegendary === entry.isLegendary);
  const limit = entry.isLegendary ? SAFARI_LEGEND_POOL_LIMIT : getSafariNormalPoolLimit(profile.hubUpgrades);
  const area: SafariZoneArea = entry.isLegendary ? 'legends_cave' : 'grass';
  const active = profile.safariOverworld;
  const current = active?.area ?? 'grass';
  const cached = active?.roamingByArea?.[area];
  // A missing or empty session can still display a full reserve. Read it
  // before unshifting the newcomer would displace the last visible member.
  const before = current === area ? resolveSafariField(profile) : undefined;

  if (partition.length >= limit) {
    // Decrement before choosing. Equal scores evict the last tied member.
    let removed = partition[0];
    for (const member of partition) {
      if (member.priority > 0) member.priority -= 1;
      if (member.priority <= removed.priority) removed = member;
    }
    pool.splice(pool.indexOf(removed), 1);
    // JSON persistence can split formerly shared arrays. Clean both views.
    if (!pool.some(m => m.uid === removed.uid)) {
      clearEvictedMember(cached, removed.uid);
      if (current === area) clearEvictedMember(active, removed.uid);
    }
  }

  pool.unshift(entry);
  profile.safariWildPool = pool;
  if (current !== area) return;
  const field = profile.safariOverworld ??= {
    area, roamingUids: [], alertByUid: {}, fledUids: [], berryCalmedUids: [],
  };
  const capacity = getSafariMaxRoamers(profile.hubUpgrades);
  const roaming = before?.usingReserve
    ? before.entries.map(m => m.uid).filter(uid => pool.some(m => m.uid === uid))
    : field.roamingUids;
  const add = roaming.length < capacity && !roaming.includes(entry.uid);
  if (add || before?.usingReserve) {
    field.roamingUids = add ? [entry.uid, ...roaming] : roaming;
    if (cached) cached.roamingUids = [...field.roamingUids];
  }
}
