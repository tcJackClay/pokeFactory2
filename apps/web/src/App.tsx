import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { TOWN_DISTRICTS_CATALOG, getAchievementById, isTownDistrictUnlocked } from '@rogue/core';
import type {
  AchievementUnlockNotice,
  ApiHealthResponse,
  PlayerProfile,
  RunLaunchConfig,
} from '@rogue/shared';
import { Trophy } from 'lucide-react';
import { MobileViewportShell, type NavTab, type TopBarMeta } from './layouts/MobileViewportShell';
import { UpdateBanner } from './components/UpdateBanner';
import { AdventureMapPage } from './pages/AdventureMapPage';
import { BattleSandboxPage } from './pages/BattleSandboxPage';
import { PcBoxPage } from './pages/PcBoxPage';
import { PokedexSpritePage } from './pages/PokedexSpritePage';
import { AchievementsPage } from './pages/AchievementsPage';
import { ProfilePage } from './pages/ProfilePage';
import { SafariZonePage } from './pages/SafariZonePage';
import { TownPage } from './pages/TownPage';
import { apiFetch } from './utils/basePath';

const DEFAULT_LAUNCH_CONFIG: RunLaunchConfig = {
  difficulty: 'AVERAGE',
  battleFormat: 'SINGLES',
  campaignId: 'standard',
  pokedexVariant: 'POKEDEX_VARIANT_ROGUE_MODERN',
  selectedCharms: [],
  selectedCurses: [],
  enabledGimmicks: [],
  healingFlaskMode: false,
  expAll: true,
  overLevel: false,
  evGain: true,
  releaseOnFaint: false,
  seed: '',
};

function loadLaunchConfig(): RunLaunchConfig {
  try {
    const raw = localStorage.getItem('rogue_launch_config');
    if (raw) return { ...DEFAULT_LAUNCH_CONFIG, ...(JSON.parse(raw) as Partial<RunLaunchConfig>) };
  } catch {
    // ignore storage errors
  }
  return DEFAULT_LAUNCH_CONFIG;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('adventure');
  const [sandboxOpen, setSandboxOpen] = useState(false);
  const [launchConfig, setLaunchConfig] = useState<RunLaunchConfig>(() => loadLaunchConfig());
  const [health, setHealth] = useState<ApiHealthResponse | null>(null);
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [profileHydrated, setProfileHydrated] = useState<boolean>(false);
  const [topBarRegion, setTopBarRegion] = useState<string>('自由冒险');
  const [topBarBalls, setTopBarBalls] = useState<number>(0);
  const [topBarMeta, setTopBarMeta] = useState<TopBarMeta | undefined>(undefined);
  const [sandboxSettingsNode, setSandboxSettingsNode] = useState<ReactNode>(null);
  const [toastQueue, setToastQueue] = useState<AchievementUnlockNotice[]>([]);

  const handleGuestLogin = useCallback(async (): Promise<PlayerProfile | null> => {
    const res = await apiFetch('/api/auth/guest', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    if (res.ok) {
      const data = (await res.json()) as { profile: PlayerProfile; authToken?: string };
      setProfile(data.profile);
      localStorage.setItem('rogue_profile_id', data.profile.id);
      if (data.authToken) {
        localStorage.setItem('rogue_profile_token', data.authToken);
      }
      return data.profile;
    }
    return null;
  }, []);

  const handleResetProfile = useCallback(async () => {
    localStorage.removeItem('rogue_profile_id');
    localStorage.removeItem('rogue_profile_token');
    setProfile(null);
    setTopBarMeta(undefined);
    setActiveTab('adventure');
    await handleGuestLogin();
  }, [handleGuestLogin]);

  useEffect(() => {
    apiFetch('/api/health')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setHealth(data as ApiHealthResponse);
      })
      .catch(() => {
        setHealth(null);
      });

    let cancelled = false;
    const bootProfile = async () => {
      try {
        const savedId = localStorage.getItem('rogue_profile_id');
        if (savedId) {
          const r = await apiFetch(`/api/profile/${savedId}`);
          if (r.ok) {
            const data = (await r.json()) as { profile?: PlayerProfile; authToken?: string };
            if (data?.authToken) {
              localStorage.setItem('rogue_profile_token', data.authToken);
            }
            if (!cancelled && data?.profile) {
              setProfile(data.profile);
              return;
            }
          }
        }
        // Auto-initialize guest profile on first visit to eliminate unlogged state mismatch & hydration flash
        if (!cancelled) {
          await handleGuestLogin();
        }
      } catch {
        // Offline fallback
      } finally {
        if (!cancelled) setProfileHydrated(true);
      }
    };
    void bootProfile();
    return () => {
      cancelled = true;
    };
  }, [handleGuestLogin]);

  const handleAchievementsUnlocked = useCallback((notices: AchievementUnlockNotice[]) => {
    if (notices.length === 0) return;
    setToastQueue((prev) => [...prev, ...notices]);
    setTimeout(() => {
      setToastQueue((prev) => prev.slice(notices.length));
    }, 4200);
  }, []);

  const handleAdventureTopBarStatus = useCallback(
    (region: string, balls: number, meta?: TopBarMeta) => {
      setTopBarRegion((prev) => (prev === region ? prev : region));
      setTopBarBalls((prev) => (prev === balls ? prev : balls));
      setTopBarMeta((prev) => {
        if (
          prev?.stageDepthLabel === meta?.stageDepthLabel &&
          prev?.levelCap === meta?.levelCap &&
          prev?.softLevelCap === meta?.softLevelCap &&
          prev?.weatherLabel === meta?.weatherLabel &&
          prev?.inRunMoney === meta?.inRunMoney
        ) {
          return prev;
        }
        return meta;
      });
    },
    []
  );

  const handleSandboxTopBarStatus = useCallback((region: string, balls: number) => {
    setTopBarRegion((prev) => (prev === region ? prev : region));
    setTopBarBalls((prev) => (prev === balls ? prev : balls));
  }, []);

  const handleLaunchConfigChange = useCallback((next: RunLaunchConfig) => {
    setLaunchConfig(next);
    try {
      localStorage.setItem('rogue_launch_config', JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleSelectTab = useCallback((tab: NavTab) => {
    setSandboxOpen(false);
    setActiveTab(tab);
  }, []);

  const activeToast = toastQueue[0];
  const claimableCount = profile
    ? profile.completedQuests.filter(
        (id) => Boolean(getAchievementById(id)) && !profile.claimedQuests.includes(id)
      ).length
    : 0;
  const safariPoolCount = profile?.safariWildPool?.length ?? 0;

  const effectiveRegion = sandboxOpen
    ? topBarRegion
    : activeTab === 'town'
      ? '冒险城镇'
      : activeTab === 'safari'
        ? '原野区'
        : activeTab === 'adventure'
          ? topBarRegion
          : activeTab === 'pc'
            ? '宝可梦电脑'
            : activeTab === 'pokedex'
              ? '精灵图鉴'
              : activeTab === 'achievements'
                ? '冒险成就'
                : '训练家';

  const settingsExtraNode = (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <span className="font-black text-[var(--wf-ink)]">对战沙盒</span>
        <button
          type="button"
          onClick={() => setSandboxOpen((v) => !v)}
          className={`wf-btn px-2.5 py-1 text-[11px] ${
            sandboxOpen ? 'wf-btn-gold' : 'wf-btn-slate'
          }`}
        >
          {sandboxOpen ? '返回冒险' : '进入演练'}
        </button>
      </div>
      {sandboxOpen && sandboxSettingsNode}
    </div>
  );

  const trainerRank = Math.max(
    1,
    1 + (profile?.hallOfFameCount ?? 0) * 5 + Math.floor((profile?.completedQuests.length ?? 0) / 2)
  );
  const builtDistrictCount = profile
    ? TOWN_DISTRICTS_CATALOG.filter((d) =>
        isTownDistrictUnlocked(profile.townDistricts, profile.hubUpgrades, d.id)
      ).length
    : 4;
  const trainerSubLabel = profile
    ? `${profile.hallOfFameCount > 0 ? `殿堂×${profile.hallOfFameCount}` : `已建${builtDistrictCount}/${TOWN_DISTRICTS_CATALOG.length}`}`
    : '新手训练家';

  return (
    <MobileViewportShell
      activeTab={activeTab}
      onSelectTab={handleSelectTab}
      regionLabel={effectiveRegion}
      trainerSubLabel={trainerSubLabel}
      rankNumber={trainerRank}
      money={profile?.money ?? 0}
      supplies={profile?.buildingSupplies ?? 0}
      ballCount={topBarBalls}
      inRunActive={topBarMeta?.inRunMoney !== undefined}
      online={Boolean(health)}
      claimableBadgeCount={claimableCount}
      safariPoolBadgeCount={safariPoolCount}
      topBarMeta={!sandboxOpen && activeTab === 'adventure' ? topBarMeta : undefined}
      onResetProfile={handleResetProfile}
      settingsExtra={settingsExtraNode}
    >
      {/* Non-intrusive Production Update Banner */}
      <UpdateBanner hasActiveToast={Boolean(activeToast)} />

      {/* Global Achievement Unlock Toast */}
      {activeToast && (
        <div className="pointer-events-none absolute inset-x-3 top-3 z-40">
          <div className="wf-banner wf-banner-gold flex items-center gap-2.5 p-2.5 shadow-xl">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/25 text-white">
              <Trophy className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[10px] font-black tracking-wider text-white/90">成就解锁！</div>
              <div className="truncate text-xs font-black text-white">{activeToast.nameZh}</div>
              <div className="text-[10px] font-bold text-white/90">
                前往「成就」领取 ₽{activeToast.rewardMoney} + ◈{activeToast.rewardSupplies}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Keep AdventureMapPage mounted across tab switches so active battles are never lost */}
      <div className={!sandboxOpen && activeTab === 'adventure' ? 'h-full' : 'hidden'}>
        <AdventureMapPage
          profile={profile}
          profileHydrated={profileHydrated}
          ensureProfile={handleGuestLogin}
          onProfileUpdated={setProfile}
          onAchievementsUnlocked={handleAchievementsUnlocked}
          onTopBarStatusChange={handleAdventureTopBarStatus}
          launchConfig={launchConfig}
          onLaunchConfigChange={handleLaunchConfigChange}
          onGoTown={() => handleSelectTab('town')}
        />
      </div>
      {!sandboxOpen && activeTab === 'town' && (
        <TownPage
          profile={profile}
          ensureProfile={handleGuestLogin}
          onProfileUpdated={setProfile}
          launchConfig={launchConfig}
          onLaunchConfigChange={handleLaunchConfigChange}
          onGoPcBox={() => handleSelectTab('pc')}
          onGoAdventure={() => handleSelectTab('adventure')}
          onGoSafari={() => handleSelectTab('safari')}
        />
      )}
      {!sandboxOpen && activeTab === 'safari' && (
        <SafariZonePage
          profile={profile}
          ensureProfile={handleGuestLogin}
          onProfileUpdated={setProfile}
          onGoPcBox={() => handleSelectTab('pc')}
          onGoAdventure={() => handleSelectTab('adventure')}
          onGoTown={() => handleSelectTab('town')}
        />
      )}
      {sandboxOpen && (
        <BattleSandboxPage
          profile={profile}
          onProfileUpdated={setProfile}
          onTopBarStatusChange={handleSandboxTopBarStatus}
          onRegisterTestControls={setSandboxSettingsNode}
        />
      )}
      {!sandboxOpen && activeTab === 'pc' && (
        <PcBoxPage
          profile={profile}
          onProfileUpdated={setProfile}
          onGoAdventure={() => handleSelectTab('adventure')}
          onGoTown={() => handleSelectTab('town')}
        />
      )}
      {!sandboxOpen && activeTab === 'pokedex' && <PokedexSpritePage profile={profile} />}
      {!sandboxOpen && activeTab === 'achievements' && (
        <AchievementsPage profile={profile} onProfileUpdated={setProfile} />
      )}
      {!sandboxOpen && activeTab === 'profile' && (
        <ProfilePage
          health={health}
          profile={profile}
          onGuestLogin={async () => {
            await handleGuestLogin();
          }}
          onProfileUpdated={setProfile}
        />
      )}
    </MobileViewportShell>
  );
}
