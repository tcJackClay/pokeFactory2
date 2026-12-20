import type {
  AiBattleTelemetry,
  HallOfFameChampion,
  LeaderboardEntry,
  PlayerProfile,
  RunState,
  VictoryLapDifficulty,
  VictoryLapRankEntry,
} from '@rogue/shared';

export type RawFetchFn = (url: string, init?: RequestInit) => Promise<Response>;

export type LegacyCloudPullResult =
  | { status: 'ok'; profile: PlayerProfile; activeRun: RunState | null; authToken?: string }
  | { status: 'unauthorized' }
  | { status: 'missing' }
  | { status: 'offline' };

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

export async function pullLegacyCloudSave(
  rawFetch: RawFetchFn,
  profileId: string,
  token?: string,
  timeoutMs = 10_000
): Promise<LegacyCloudPullResult> {
  try {
    const headers: Record<string, string> = {};
    if (token) headers['X-Profile-Token'] = token;
    const res = await fetchWithTimeout(
      rawFetch,
      `/api/legacy-cloud/pull/${encodeURIComponent(profileId)}`,
      {
        method: 'GET',
        cache: 'no-store',
        headers,
      },
      timeoutMs
    );
    if (res.status === 401) return { status: 'unauthorized' };
    if (res.status === 404) return { status: 'missing' };
    if (!res.ok) return { status: 'offline' };
    const data = (await res.json()) as {
      ok?: boolean;
      profile?: PlayerProfile;
      activeRun?: RunState | null;
      authToken?: string;
    };
    if (!data?.profile || data.profile.id !== profileId) {
      return { status: 'offline' };
    }
    return {
      status: 'ok',
      profile: data.profile,
      activeRun: data.activeRun ?? null,
      authToken: typeof data.authToken === 'string' ? data.authToken : undefined,
    };
  } catch {
    return { status: 'offline' };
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
