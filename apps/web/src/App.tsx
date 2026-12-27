import { lazy, memo, Suspense, useCallback, useEffect, useLayoutEffect, useState, type ComponentProps } from 'react';
import {
  calculateTrainerRank,
  getAchievementById,
  hasHubUpgrade,
  resolveActiveThemeId,
} from '@rogue/core';
import type {
  AchievementUnlockNotice,
  ApiHealthResponse,
  PlayerProfile,
  RunLaunchConfig,
  TownDistrictId,
  TownStyleId,
  UiThemeId,
} from '@rogue/shared';
import { Trophy } from 'lucide-react';
import { MobileViewportShell, type NavTab, type TopBarMeta } from './layouts/MobileViewportShell';
import { UpdateBanner } from './components/UpdateBanner';
import { SnowfallOverlay } from './components/SnowfallOverlay';
import { NoticeBar } from './components/WfUi';
import { hasUnreadChangelog, type SettingsPageTab } from './data/releaseMeta';
import { AdventureMapPage } from './pages/AdventureMapPage';
import { BattleEntryProvider } from './components/BattleEntry';
import { apiFetch, baseRequest } from './utils/basePath';
import { actions } from './utils/actionClient';
import { ActionNotice } from './components/ActionNotice';
import { SafariDepartureNotice } from './components/SafariDeparture';
import { useProfileSession } from './utils/useProfileSession';
import { isPreparingFromReceipt, type AdventureEntry } from './utils/adventureEntry';
import { ProfileGate } from './components/ProfileGate';
import { profileUi } from './data/uiStrings';
import {
  applySkin,
  applyThemePreference,
  getStoredThemePreference,
  resolveEffectiveTheme,
  type ThemePreference,
} from './utils/theme';
import { applyVisualPrefs } from './utils/uiPrefs';

const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);
const LeaderboardPage = lazy(() =>
  import('./pages/LeaderboardPage').then((m) => ({ default: m.LeaderboardPage }))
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
        <BattleEntryProvider visible={visible}>
          <Suspense fallback={TAB_FALLBACK}>
            <AdventureMapPage {...props} />
          </Suspense>
        </BattleEntryProvider>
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
  patchMode: false,
  rainbowMode: false,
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
  const [adventureEntry, setAdventureEntry] = useState<AdventureEntry>({ label: '冒险' });
  const [prepareFromRunId, setPrepareFromRunId] = useState<string>();
  const [profileInitialSection, setProfileInitialSection] = useState<'wardrobe' | 'backup' | undefined>(undefined);
  const [settingsTab, setSettingsTab] = useState<SettingsPageTab | null>(null);
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [themePref, setThemePref] = useState<ThemePreference>(() => getStoredThemePreference());
  const [, setSystemThemeTick] = useState(0);
  const [launchConfig, setLaunchConfig] = useState<RunLaunchConfig>(() => loadLaunchConfig());
  const [health, setHealth] = useState<ApiHealthResponse | null>(null);
  const [topBarBalls, setTopBarBalls] = useState<number>(0);
  const [topBarMeta, setTopBarMeta] = useState<TopBarMeta | undefined>(undefined);
  const [toastQueue, setToastQueue] = useState<AchievementUnlockNotice[]>([]);
  const [unreadChangelog, setUnreadChangelog] = useState<boolean>(() => hasUnreadChangelog());
  const [townFocusDistrict, setTownFocusDistrict] = useState<{ id: TownDistrictId; nonce: number } | null>(null);
  const [townFocusStyle, setTownFocusStyle] = useState<{ id: TownStyleId; nonce: number } | null>(null);
  const [pokedexFocus, setPokedexFocus] = useState<{ mode: 'national' | 'exotic'; nonce: number } | null>(null);
  const [lockedNavNotice, setLockedNavNotice] = useState<string | null>(null);

  useEffect(() => {
    applyThemePreference(themePref, false);
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    const onMqChange = () => {
      if (themePref === 'system') {
        applyThemePreference('system', false);
        setSystemThemeTick((n) => n + 1);
      }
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

  const handleBound = useCallback(() => {
    setAdventureEntry({ label: '冒险' });
    setPrepareFromRunId(undefined);
    setTopBarMeta(undefined);
    setTopBarBalls(0);
    setToastQueue([]);
    setSettingsTab(null);
    setLeaderboardOpen(false);
    setActiveTab('adventure');
  }, []);
  const session = useProfileSession(handleBound);
  const { profile, updateProfile, ensureProfile } = session;

  useEffect(() => {
    applyVisualPrefs();
  }, []);

  useEffect(() => {
    if (profile) applySkin(resolveActiveThemeId(profile));
  }, [profile?.equippedThemeId, profile?.townStyle, profile?.unlockedThemeIds, profile?.unlockedTownStyles, profile?.id]);

  useEffect(() => {
    if (!profile) return;
    const profPatch = Boolean(profile.patchMode);
    setLaunchConfig((prev) => {
      if (Boolean(prev.patchMode) === profPatch) return prev;
      const next = { ...prev, patchMode: profPatch };
      try {
        localStorage.setItem('rogue_launch_config', JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, [profile?.id, profile?.patchMode]);

  const handleTogglePatchMode = useCallback(
    async (nextPatchMode: boolean): Promise<string | null> => {
      const p = profile ?? (await ensureProfile());
      if (!p) return '档案尚未就绪';
      try {
        const res = await apiFetch(`/api/profile/${p.id}/patch-mode`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ patchMode: nextPatchMode }),
        });
        const data = (await res.json().catch(() => ({}))) as { profile?: PlayerProfile; error?: string };
        if (!res.ok || !data.profile) return data.error || '切换补丁模式失败';
        updateProfile(data.profile);
        setLaunchConfig((prev) => {
          const next = { ...prev, patchMode: Boolean(data.profile?.patchMode) };
          try {
            localStorage.setItem('rogue_launch_config', JSON.stringify(next));
          } catch {
            // ignore storage errors
          }
          return next;
        });
        return null;
      } catch {
        return '网络异常，切换补丁模式失败';
      }
    },
    [profile, ensureProfile, updateProfile]
  );

  const handleSelectSkin = useCallback(
    async (themeId: UiThemeId): Promise<string | null> => {
      const p = profile ?? (await ensureProfile());
      if (!p) return '档案尚未就绪';
      try {
        const res = await apiFetch('/api/cosmetics/theme', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ profileId: p.id, themeId }),
        });
        const data = (await res.json().catch(() => ({}))) as { profile?: PlayerProfile; error?: string };
        if (!res.ok || !data.profile) return data.error || '切换主题皮肤失败';
        updateProfile(data.profile);
        return null;
      } catch {
        return '网络异常，切换主题皮肤失败';
      }
    },
    [profile, ensureProfile, updateProfile]
  );

  const probe = useCallback(() => { void actions.probe(baseRequest).then(setHealth); }, []);
  useLayoutEffect(() => {
    actions.setPage(settingsTab ? 'settings' : leaderboardOpen ? 'leaderboard' : activeTab);
  }, [activeTab, settingsTab, leaderboardOpen]);

  useEffect(() => {
    probe();
    const onShow = (event: PageTransitionEvent) => { if (event.persisted) probe(); };
    window.addEventListener('pageshow', onShow);
    window.addEventListener('online', probe);
    document.addEventListener('pointerdown', actions.press, true);
    document.addEventListener('keydown', actions.keyDown, true);
    document.addEventListener('click', actions.capture, true);
    return () => {
      window.removeEventListener('pageshow', onShow);
      window.removeEventListener('online', probe);
      document.removeEventListener('pointerdown', actions.press, true);
      document.removeEventListener('keydown', actions.keyDown, true);
      document.removeEventListener('click', actions.capture, true);
    };
  }, [probe]);

  const handleAchievementsUnlocked = useCallback((notices: AchievementUnlockNotice[]) => {
    if (notices.length === 0) return;
    setToastQueue((prev) => [...prev, ...notices]);
    setTimeout(() => {
      setToastQueue((prev) => prev.slice(notices.length));
    }, 4200);
  }, []);

  const handleAdventureTopBarStatus = useCallback(
    (_region: string, balls: number, meta?: TopBarMeta) => {
      setTopBarBalls((prev) => (prev === balls ? prev : balls));
      setTopBarMeta((prev) => {
        if (
          prev?.stageDepthLabel === meta?.stageDepthLabel &&
          prev?.levelCap === meta?.levelCap &&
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

  const handleSelectTab = useCallback((tab: NavTab, settledRunId?: string) => {
    if (tab === 'adventure') setPrepareFromRunId(settledRunId);
    setProfileInitialSection(undefined);
    setSettingsTab(null);
    setLeaderboardOpen(false);
    setActiveTab(tab);
  }, []);

  const handleGoTown = useCallback((focusDistrict?: TownDistrictId) => {
    setProfileInitialSection(undefined);
    setSettingsTab(null);
    setLeaderboardOpen(false);
    setActiveTab('town');
    if (focusDistrict) {
      setTownFocusDistrict({ id: focusDistrict, nonce: Date.now() });
    }
  }, []);

  const handleGoTownStyle = useCallback((styleId: TownStyleId) => {
    setProfileInitialSection(undefined);
    setSettingsTab(null);
    setLeaderboardOpen(false);
    setActiveTab('town');
    setTownFocusStyle({ id: styleId, nonce: Date.now() });
  }, []);

  const handleLockedTabClick = useCallback(() => {
    setLockedNavNotice('先领养首位搭档，即可解锁原野区与宝可梦电脑');
    window.setTimeout(() => {
      setLockedNavNotice((cur) => (cur ? null : cur));
    }, 2600);
  }, []);

  const handleGoCharacterCards = useCallback(() => {
    setProfileInitialSection('wardrobe');
    setSettingsTab(null);
    setLeaderboardOpen(false);
    setActiveTab('profile');
  }, []);

  const handleGoBackup = useCallback(() => {
    setProfileInitialSection('backup');
    setSettingsTab(null);
    setLeaderboardOpen(false);
    setActiveTab('profile');
  }, []);

  const handleToggleSettings = useCallback(() => {
    setLeaderboardOpen(false);
    setSettingsTab((prev) => (prev ? null : 'prefs'));
  }, []);

  const handleToggleLeaderboard = useCallback(() => {
    setSettingsTab(null);
    setLeaderboardOpen((prev) => !prev);
  }, []);

  if (!profile) {
    return (
      <ProfileGate
        key={session.issue ?? 'loading'}
        issue={session.issue}
        creating={session.resetting}
        loadAwaitingWrite={session.loadAwaitingWrite}
        resetAwaitingWrite={session.resetAwaitingWrite}
        onRetry={session.retry}
        prepareReset={session.prepareReset}
      >
        <Suspense fallback={TAB_FALLBACK}>
          <ProfilePage profile={null} onProfileUpdated={updateProfile} onRestore={session.restore} />
        </Suspense>
      </ProfileGate>
    );
  }

  const activeToast = toastQueue[0];
  const claimableCount = profile
    ? profile.completedQuests.filter(
        (id) => Boolean(getAchievementById(id)) && !profile.claimedQuests.includes(id)
      ).length
    : 0;

  const rankInfo = calculateTrainerRank(profile);

  const effectiveRegion = settingsTab
    ? '系统设置'
    : leaderboardOpen
      ? '排行榜'
      : profile.nickname?.trim() || '游客训练家';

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
    return count;
  })();
  const needsStarterLock = Boolean(
    profile && !profile.hasClaimedInitialStarter && (profile.safariMons?.length ?? 0) === 0
  );
  const lockedTabs: NavTab[] | undefined = needsStarterLock ? ['safari', 'pc'] : undefined;
  const noStarter = !profile.safariMons?.length && !profile.safariSpeciesIds?.length;
  const adventureLabel = noStarter && adventureEntry.label === '备战' ? '领养搭档' : adventureEntry.label;
  const goAdventure = () => handleSelectTab('adventure', adventureEntry.settledRunId);
  const preparing = isPreparingFromReceipt(adventureEntry.settledRunId, prepareFromRunId);

  return (
    <>
    {session.resetting && (
      <div role="status" className="fixed inset-0 z-[200] grid place-items-center bg-black/40">
        <div className="wf-panel p-5 text-sm font-bold text-[var(--wf-ink)]">{profileUi.creating}</div>
      </div>
    )}
    <div className="contents" inert={session.resetting}>
    <MobileViewportShell
      key={session.revision}
      activeTab={activeTab}
      onSelectTab={handleSelectTab}
      regionLabel={effectiveRegion}
      rankNumber={rankInfo.rank}
      money={profile?.money ?? 0}
      supplies={profile?.buildingSupplies ?? 0}
      ballCount={topBarBalls}
      inRunActive={topBarMeta?.inRunMoney !== undefined}
      online={Boolean(health)}
      claimableBadgeCount={claimableCount}
      townBadgeCount={townBadgeCount}
      lockedTabs={lockedTabs}
      onLockedTabClick={handleLockedTabClick}
      hasUnreadChangelog={unreadChangelog}
      leaderboardActive={leaderboardOpen}
      onToggleLeaderboard={handleToggleLeaderboard}
      settingsActive={Boolean(settingsTab)}
      onToggleSettings={handleToggleSettings}
        topBarMeta={!settingsTab && !leaderboardOpen && activeTab === 'adventure' && !preparing ? topBarMeta : undefined}
      profileNotice={(
        <>
          <SafariDepartureNotice key={session.revision} profile={profile} />
          <ActionNotice probe={probe} onOpenBackup={handleGoBackup} />
          {session.notice && (
            <NoticeBar
              tone={session.notice.tone}
              variant="inline"
              className="mx-3 mt-1.5 shrink-0 !text-xs"
              onDismiss={session.notice.tone === 'error' ? session.dismissNotice : undefined}
            >
              {session.notice.text}
            </NoticeBar>
          )}
          {activeToast && (
            <NoticeBar
              tone="warning"
              variant="inline"
              className="mx-3 mt-1.5 shrink-0"
              icon={<Trophy className="h-3.5 w-3.5 shrink-0 text-[#d97706] dark:text-[#fde047]" />}
              onDismiss={() => setToastQueue((prev) => prev.slice(1))}
            >
              解锁「{activeToast.nameZh}」· +₽{activeToast.rewardMoney} ◈{activeToast.rewardSupplies}
            </NoticeBar>
          )}
        </>
      )}
    >
      {/* Unified Floating Global Notification Stack (sticky so scroll never hides toasts) */}
      <div className="pointer-events-none sticky top-2 z-40 h-0 overflow-visible px-3">
        <div className="flex flex-col gap-1.5">
          {lockedNavNotice && (
            <NoticeBar tone="info" variant="floating" onDismiss={() => setLockedNavNotice(null)}>
              {lockedNavNotice}
            </NoticeBar>
          )}
          <UpdateBanner
            onOpenChangelog={() => {
              setLeaderboardOpen(false);
              setSettingsTab('changelog');
            }}
          />
        </div>
      </div>

      {/* Seasonal gentle snowfall on Town & Embark Gate only (single instance) */}
      {!settingsTab &&
        !leaderboardOpen &&
        (activeTab === 'town' || (activeTab === 'adventure' && !topBarMeta?.stageDepthLabel)) && (
          <SnowfallOverlay />
        )}

      {/* Keep AdventureMapPage mounted across tab switches so active battles are never lost */}
      <AdventureKeepAlive
        visible={!settingsTab && !leaderboardOpen && activeTab === 'adventure'}
        saveSyncNonce={session.revision}
        restoredCheckpoint={session.restoredCheckpoint}
        profile={profile}
        profileHydrated
        ensureProfile={ensureProfile}
        onProfileUpdated={updateProfile}
        onAchievementsUnlocked={handleAchievementsUnlocked}
        onTopBarStatusChange={handleAdventureTopBarStatus}
        onAdventureEntryChange={setAdventureEntry}
        prepareFromRunId={prepareFromRunId}
        launchConfig={launchConfig}
        onLaunchConfigChange={handleLaunchConfigChange}
        onTogglePatchMode={handleTogglePatchMode}
        onGoTown={handleGoTown}
        onGoCharacterCards={handleGoCharacterCards}
      />
      <Suspense fallback={TAB_FALLBACK}>
        {settingsTab && (
          <SettingsPage
            activeTab={settingsTab}
            onChangeTab={setSettingsTab}
            online={Boolean(health)}
            themePref={themePref}
            onSelectTheme={handleSelectTheme}
            profile={profile}
            onSelectSkin={handleSelectSkin}
            onTogglePatchMode={handleTogglePatchMode}
            onGoTownStyle={handleGoTownStyle}
            hasUnreadChangelog={unreadChangelog}
            onChangelogSeen={() => setUnreadChangelog(false)}
            prepareReset={session.prepareReset}
            resetAwaitingWrite={session.resetAwaitingWrite}
            onGoProfile={handleGoBackup}
            onBack={() => setSettingsTab(null)}
          />
        )}
        {!settingsTab && leaderboardOpen && (
          <LeaderboardPage profile={profile} onBack={() => setLeaderboardOpen(false)} />
        )}
        {!settingsTab && !leaderboardOpen && activeTab === 'town' && (
          <TownPage
            profile={profile}
            ensureProfile={ensureProfile}
            onProfileUpdated={updateProfile}
            launchConfig={launchConfig}
            focusDistrict={townFocusDistrict}
            focusStyle={townFocusStyle}
            onGoPcBox={() => handleSelectTab('pc')}
            adventureLabel={adventureLabel}
            onGoAdventure={goAdventure}
            onGoSafari={() => handleSelectTab('safari')}
            onGoPokedexExotic={() => {
              setSettingsTab(null);
              setLeaderboardOpen(false);
              setPokedexFocus({ mode: 'exotic', nonce: Date.now() });
              setActiveTab('pokedex');
            }}
          />
        )}
        {!settingsTab && !leaderboardOpen && activeTab === 'safari' && (
          <SafariZonePage
            profile={profile}
            ensureProfile={ensureProfile}
            onProfileUpdated={updateProfile}
            onGoPcBox={() => handleSelectTab('pc')}
            adventureLabel={adventureLabel}
            onGoAdventure={goAdventure}
            onGoTown={() => handleSelectTab('town')}
          />
        )}
        {!settingsTab && !leaderboardOpen && activeTab === 'pc' && (
          <PcBoxPage
            profile={profile}
            onProfileUpdated={updateProfile}
            adventureLabel={adventureLabel}
            onGoAdventure={goAdventure}
            onGoTown={() => handleSelectTab('town')}
          />
        )}
        {!settingsTab && !leaderboardOpen && activeTab === 'pokedex' && (
          <PokedexSpritePage profile={profile} focusMode={pokedexFocus} />
        )}
        {!settingsTab && !leaderboardOpen && activeTab === 'achievements' && (
          <AchievementsPage profile={profile} onProfileUpdated={updateProfile} />
        )}
        {!settingsTab && !leaderboardOpen && activeTab === 'profile' && (
          <ProfilePage
            profile={profile}
            initialSection={profileInitialSection}
            onProfileUpdated={updateProfile}
            onRestore={session.restore}
            onOpenSettings={(tab) => {
              setLeaderboardOpen(false);
              setSettingsTab(tab);
            }}
            onOpenLeaderboard={() => {
              setSettingsTab(null);
              setLeaderboardOpen(true);
            }}
            onSelectTheme={handleSelectSkin}
            onGoTownStyle={handleGoTownStyle}
            hasUnreadChangelog={unreadChangelog}
            isDark={resolveEffectiveTheme(themePref) === 'dark'}
          />
        )}
      </Suspense>
    </MobileViewportShell>
    </div>
    </>
  );
}
