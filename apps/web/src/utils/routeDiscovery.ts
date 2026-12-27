import type { RouteWildSpot } from '@rogue/shared';

export function summarizeRouteWildDiscovery(
  visibleWildSpots: readonly RouteWildSpot[],
  discoveredWildIds: readonly string[]
): {
  discoveredCount: number;
  undiscoveredSpots: RouteWildSpot[];
} {
  const discoveredSet = new Set(discoveredWildIds);
  let discoveredCount = 0;
  const undiscoveredSpots: RouteWildSpot[] = [];
  for (const spot of visibleWildSpots) {
    if (discoveredSet.has(spot.id)) {
      discoveredCount += 1;
    } else if (!spot.isRoamer) {
      undiscoveredSpots.push(spot);
    }
  }
  return { discoveredCount, undiscoveredSpots };
}

export function pickExtraBushWildSpot(
  visibleWildSpots: readonly RouteWildSpot[],
  discoveredWildIds: readonly string[],
  rng: () => number
): { spot: RouteWildSpot; isRepeat: boolean } | null {
  const { undiscoveredSpots } = summarizeRouteWildDiscovery(visibleWildSpots, discoveredWildIds);
  if (undiscoveredSpots.length > 0) {
    const picked = undiscoveredSpots[Math.floor(rng() * undiscoveredSpots.length)];
    return { spot: picked, isRepeat: false };
  }
  const repeatablePool = visibleWildSpots.filter((s) => !s.isRoamer);
  if (repeatablePool.length === 0) return null;
  const picked = repeatablePool[Math.floor(rng() * repeatablePool.length)];
  return { spot: picked, isRepeat: true };
}
