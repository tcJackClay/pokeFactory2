import { lazy, memo, Suspense, useCallback, useEffect, useState, type ComponentProps } from 'react';
import {
  HUB_UPGRADES_CATALOG,
  TOWN_DISTRICTS_CATALOG,
  getAchievementById,
  getTownDistrictStatus,
  hasHubUpgrade,
  isTownDistrictUnlocked,
} from '@rogue/core';
import type {
  AchievementUnlockNotice,
  ApiHealthResponse,
  PlayerProfile,
  RunLaunchConfig,
} from '@rogue/shared';
import { Trophy } from 'lucide-react';
import { MobileViewportShell, type NavTab, type TopBarMeta } from './layouts/MobileViewportShell';
import { UpdateBanner } from './components/UpdateBanner';
import { NoticeBar } from './components/WfUi';
import { hasUnreadChangelog, type SettingsPageTab } from './data/releaseMeta';
import { AdventureMapPage } from './pages/AdventureMapPage';
import { apiFetch } from './utils/basePath';
import {
  applyThemePreference,
  getStoredThemePreference,
  type ThemePreference,
} from './utils/theme';

const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);
const TownPage = lazy(() => import('./pages/TownPage').then((m) => ({ default: m.TownPage })));
const SafariZonePage = lazy(() =>
  import('./pages/SafariZonePage').then((m) => ({ default: m.SafariZonePage }))
);
const PcBoxPage = lazy(() => import('./pages/PcBoxPage').then((m) => ({ default: m.PcBoxPage })));
const PokedexSpritePage = lazy(() =>
  import('./pages/PokedexSpritePage').then((m) => ({ default: m.PokedexSpritePage }))
);
const AchievementsPage = lazy(() =>
  import('./pages/AchievementsPage').then((m) => ({ default: m.AchievementsPage }))
);
const ProfilePage = lazy(() => import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage })));

const TAB_FALLBACK = (
  <div className="flex h-full min-h-[240px] items-center justify-center p-6 text-xs font-bold text-[var(--wf-ink-muted)]">
    正在加载页面…
  </div>
);

type AdventureKeepAliveProps = ComponentProps<typeof AdventureMapPage> & { visible: boolean };

/**
 * Keeps AdventureMapPage mounted across tab switches (preserving active battles) while
 * blocking wasted re-renders of the 4,900-line tree whenever another tab updates profile state.
 */
const AdventureKeepAlive = memo(
  function AdventureKeepAlive({ visible, ...props }: AdventureKeepAliveProps) {
    return (
      <div className={visible ? 'h-full' : 'hidden'}>
        <Suspense fallback={TAB_FALLBACK}>
          <AdventureMapPage {...props} />
        </Suspense>
      </div>
    );
  },
  (prev, next) => !prev.visible && !next.visible && prev.saveSyncNonce === next.saveSyncNonce
);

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
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<RunLaunchConfig> & { difficulty?: string };
      const diff =
        parsed.difficulty === 'EASY' || parsed.difficulty === 'AVERAGE' || parsed.difficulty === 'BRUTAL'
          ? parsed.difficulty
          : 'AVERAGE';
      return { ...DEFAULT_LAUNCH_CONFIG, ...parsed, difficulty: diff };
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_LAUNCH_CONFIG;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('adventure');
  const [settingsTab, setSettingsTab] = useState<SettingsPageTab | null>(null);
  const [themePref, setThemePref] = useState<ThemePreference>(() => getStoredThemePreference());
  const [launchConfig, setLaunchConfig] = useState<RunLaunchConfig>(() => loadLaunchConfig());
  const [health, setHealth] = useState<ApiHealthResponse | null>(null);
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [profileHydrated, setProfileHydrated] = useState<boolean>(false);
  const [saveSyncNonce, setSaveSyncNonce] = useState<number>(0);
  const [topBarRegion, setTopBarRegion] = useState<string>('自由冒险');
  const [topBarBalls, setTopBarBalls] = useState<number>(0);
  const [topBarMeta, setTopBarMeta] = useState<TopBarMeta | undefined>(undefined);
  const [toastQueue, setToastQueue] = useState<AchievementUnlockNotice[]>([]);
  const [unreadChangelog, setUnreadChangelog] = useState<boolean>(() => hasUnreadChangelog());

  useEffect(() => {
    applyThemePreference(themePref, false);
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    const onMqChange = () => {
      if (themePref === 'system') applyThemePreference('system', false);
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'color-scheme') {
        const next = getStoredThemePreference();
        setThemePref(next);
        applyThemePreference(next, false);
      }
    };
    mq?.addEventListener?.('change', onMqChange);
    window.addEventListener('storage', onStorage);
    return () => {
      mq?.removeEventListener?.('change', onMqChange);
      window.removeEventListener('storage', onStorage);
    };
  }, [themePref]);

  const handleSelectTheme = useCallback((next: ThemePreference) => {
    setThemePref(next);
    applyThemePreference(next, true);
  }, []);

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
    setSettingsTab(null);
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

  const handleLaunchConfigChange = useCallback((next: RunLaunchConfig) => {
    setLaunchConfig(next);
    try {
      localStorage.setItem('rogue_launch_config', JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleSelectTab = useCallback((tab: NavTab) => {
    setSettingsTab(null);
    setActiveTab(tab);
  }, []);

  const handleToggleSettings = useCallback(() => {
    setSettingsTab((prev) => (prev ? null : 'prefs'));
  }, []);

  const handleSaveRestored = useCallback((nextProfile: PlayerProfile) => {
    setProfile(nextProfile);
    setSaveSyncNonce((n) => n + 1);
  }, []);

  const activeToast = toastQueue[0];
  const claimableCount = profile
    ? profile.completedQuests.filter(
        (id) => Boolean(getAchievementById(id)) && !profile.claimedQuests.includes(id)
      ).length
    : 0;

  const effectiveRegion = settingsTab
    ? '系统设置'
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

  const trainerRank = Math.max(
    1,
    1 + (profile?.hallOfFameCount ?? 0) * 5 + Math.floor((profile?.completedQuests.length ?? 0) / 2)
  );
  const builtDistrictCount = profile
    ? TOWN_DISTRICTS_CATALOG.filter((d) =>
        isTownDistrictUnlocked(profile.townDistricts, profile.hubUpgrades, d.id)
      ).length
    : 3;
  const townBadgeCount = (() => {
    if (!profile) return 0;
    let count = 0;
    if (profile.ballGuyAvailable) count += 1;
    if ((profile.pendingBerryHarvest ?? 0) > 0) count += 1;
    if (profile.pendingBreederEgg && profile.pendingBreederEgg.gymsRemaining <= 0) count += 1;
    if (
      hasHubUpgrade(profile.hubUpgrades, 'town_daycare_exp') &&
      (profile.daycareGrowthCharges ?? 0) > 0
    ) {
      count += 1;
    }
    const builtUpgrades = new Set(profile.hubUpgrades ?? []);
    for (const dist of TOWN_DISTRICTS_CATALOG) {
      const status = getTownDistrictStatus(profile.townDistricts, profile.hubUpgrades, dist.id, {
        hallOfFameCount: profile.hallOfFameCount ?? 0,
      });
      if (
        status === 'BUILDABLE' &&
        profile.buildingSupplies >= dist.costSupplies &&
        profile.money >= dist.costMoney
      ) {
        count += 1;
      } else if (status === 'BUILT') {
        const hasAffordableUpgrade = HUB_UPGRADES_CATALOG.some(
          (u) =>
            u.districtId === dist.id &&
            !builtUpgrades.has(u.id) &&
            (!u.requiresUpgradeId || builtUpgrades.has(u.requiresUpgradeId)) &&
            profile.buildingSupplies >= u.costSupplies &&
            profile.money >= u.costMoney
        );
        if (hasAffordableUpgrade) count += 1;
      }
    }
    return count;
  })();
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
      townBadgeCount={townBadgeCount}
      hasUnreadChangelog={unreadChangelog}
      settingsActive={Boolean(settingsTab)}
      onToggleSettings={handleToggleSettings}
      topBarMeta={!settingsTab && activeTab === 'adventure' ? topBarMeta : undefined}
    >
      {/* Unified Floating Global Notification Stack (sticky so scroll never hides toasts) */}
      <div className="pointer-events-none sticky top-2 z-40 h-0 overflow-visible px-3">
        <div className="flex flex-col gap-1.5">
          {activeToast && (
            <NoticeBar
              tone="warning"
              variant="floating"
              icon={<Trophy className="h-3.5 w-3.5 shrink-0 text-[#d97706] dark:text-[#fde047]" />}
              onDismiss={() => setToastQueue((prev) => prev.slice(1))}
            >
              解锁「{activeToast.nameZh}」· +₽{activeToast.rewardMoney} ◈{activeToast.rewardSupplies}
            </NoticeBar>
          )}
          <UpdateBanner onOpenChangelog={() => setSettingsTab('changelog')} />
        </div>
      </div>

      {/* Keep AdventureMapPage mounted across tab switches so active battles are never lost */}
      <AdventureKeepAlive
        visible={!settingsTab && activeTab === 'adventure'}
        saveSyncNonce={saveSyncNonce}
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
      <Suspense fallback={TAB_FALLBACK}>
        {settingsTab && (
          <SettingsPage
            activeTab={settingsTab}
            onChangeTab={setSettingsTab}
            online={Boolean(health)}
            themePref={themePref}
            onSelectTheme={handleSelectTheme}
            hasUnreadChangelog={unreadChangelog}
            onChangelogSeen={() => setUnreadChangelog(false)}
            onResetProfile={handleResetProfile}
            onGoProfile={() => handleSelectTab('profile')}
            onBack={() => setSettingsTab(null)}
          />
        )}
        {!settingsTab && activeTab === 'town' && (
          <TownPage
            profile={profile}
            ensureProfile={handleGuestLogin}
            onProfileUpdated={setProfile}
            launchConfig={launchConfig}
            onGoPcBox={() => handleSelectTab('pc')}
            onGoAdventure={() => handleSelectTab('adventure')}
            onGoSafari={() => handleSelectTab('safari')}
          />
        )}
        {!settingsTab && activeTab === 'safari' && (
          <SafariZonePage
            profile={profile}
            ensureProfile={handleGuestLogin}
            onProfileUpdated={setProfile}
            onGoPcBox={() => handleSelectTab('pc')}
            onGoAdventure={() => handleSelectTab('adventure')}
            onGoTown={() => handleSelectTab('town')}
          />
        )}
        {!settingsTab && activeTab === 'pc' && (
          <PcBoxPage
            profile={profile}
            onProfileUpdated={setProfile}
            onGoAdventure={() => handleSelectTab('adventure')}
            onGoTown={() => handleSelectTab('town')}
          />
        )}
        {!settingsTab && activeTab === 'pokedex' && <PokedexSpritePage profile={profile} />}
        {!settingsTab && activeTab === 'achievements' && (
          <AchievementsPage profile={profile} onProfileUpdated={setProfile} />
        )}
        {!settingsTab && activeTab === 'profile' && (
          <ProfilePage
            health={health}
            profile={profile}
            onGuestLogin={async () => {
              await handleGuestLogin();
            }}
            onProfileUpdated={setProfile}
            onSaveRestored={handleSaveRestored}
            onOpenSettings={setSettingsTab}
            hasUnreadChangelog={unreadChangelog}
          />
        )}
      </Suspense>
    </MobileViewportShell>
  );
}
