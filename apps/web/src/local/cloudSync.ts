import type {
  AiBattleTelemetry,
  HallOfFameChampion,
  LeaderboardEntry,
  VictoryLapDifficulty,
  VictoryLapRankEntry,
} from '@rogue/shared';

export type RawFetchFn = (url: string, init?: RequestInit) => Promise<Response>;

async function fetchWithTimeout(
  rawFetch: RawFetchFn,
  url: string,
  init: RequestInit | undefined,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onCallerAbort = () => controller.abort();
  init?.signal?.addEventListener('abort', onCallerAbort, { once: true });
  try {
    return await rawFetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
    init?.signal?.removeEventListener('abort', onCallerAbort);
  }
}

export async function fetchCloudVictoryLapPool(
  rawFetch: RawFetchFn,
  difficulty?: VictoryLapDifficulty,
  timeoutMs = 5000
): Promise<HallOfFameChampion[] | null> {
  try {
    const qs = difficulty ? `?difficulty=${encodeURIComponent(difficulty)}` : '';
    const res = await fetchWithTimeout(
      rawFetch,
      `/api/victory-lap/pool${qs}`,
      { method: 'GET', cache: 'no-store' },
      timeoutMs
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { items?: HallOfFameChampion[] };
    return Array.isArray(data?.items) ? data.items : null;
  } catch {
    return null;
  }
}

export function createCloudSyncBridge(rawFetch: RawFetchFn) {
  const postQuiet = (url: string, body: unknown) => {
    void fetchWithTimeout(
      rawFetch,
      url,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      },
      6000
    ).catch(() => {
      // Offline-first: cloud leaderboard/telemetry upload failures never block single-player saves
    });
  };

  return {
    onLeaderboardEntry(entry: LeaderboardEntry) {
      postQuiet('/api/leaderboard/submit', { entry });
    },
    onHallOfFameChampion(champion: HallOfFameChampion) {
      postQuiet('/api/hall-of-fame/submit', { champion });
    },
    onVictoryLapResult(entry: VictoryLapRankEntry) {
      postQuiet('/api/victory-lap/leaderboard/submit', { entry });
    },
    onProfileRename(profileId: string, nickname: string) {
      postQuiet('/api/leaderboard/sync-nickname', { profileId, nickname });
    },
    onAiTelemetry(telemetry: AiBattleTelemetry) {
      postQuiet('/api/ai-telemetry', { telemetry });
    },
  };
}
