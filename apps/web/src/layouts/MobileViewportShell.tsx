import { useEffect, useState, type ReactNode } from 'react';
import { BookOpen, Heart, History, Scale, SkipForward } from 'lucide-react';
import { PixelIcon } from '../components/PixelIcon';
import { WfModal, WfNavIcon, WfSegment } from '../components/WfUi';
import type { GameInfoTab } from '../data/releaseMeta';
import { battleAudio, type BattleSpeedMode } from '../utils/battleAudio';
import {
  applyThemePreference,
  getStoredThemePreference,
  type ThemePreference,
} from '../utils/theme';

export type NavTab = 'town' | 'adventure' | 'safari' | 'pc' | 'pokedex' | 'achievements' | 'profile';

export interface TopBarMeta {
  stageDepthLabel?: string;
  levelCap?: number;
  softLevelCap?: number;
  weatherLabel?: string;
  inRunMoney?: number;
}

interface MobileViewportShellProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  regionLabel: string;
  trainerSubLabel?: string;
  rankNumber?: number;
  money: number;
  supplies: number;
  ballCount: number;
  inRunActive?: boolean;
  online: boolean;
  claimableBadgeCount?: number;
  hasUnreadChangelog?: boolean;
  releaseVersion?: string;
  onOpenInfoModal?: (tab: GameInfoTab) => void;
  topBarMeta?: TopBarMeta;
  onResetProfile?: () => void;
  settingsExtra?: ReactNode;
  children: ReactNode;
}

const TABS: Array<{ id: NavTab; label: string }> = [
  { id: 'adventure', label: '冒险' },
  { id: 'town', label: '城镇' },
  { id: 'safari', label: '原野' },
  { id: 'pc', label: '电脑' },
  { id: 'pokedex', label: '图鉴' },
  { id: 'achievements', label: '成就' },
  { id: 'profile', label: '我的' },
];

const THEME_OPTIONS: Array<{ id: ThemePreference; label: string }> = [
  { id: 'light', label: '浅色' },
  { id: 'dark', label: '深色' },
  { id: 'system', label: '系统' },
];

export function MobileViewportShell({
  activeTab,
  onSelectTab,
  regionLabel,
  trainerSubLabel,
  rankNumber = 1,
  money,
  supplies,
  ballCount,
  inRunActive = false,
  online,
  claimableBadgeCount = 0,
  hasUnreadChangelog = false,
  releaseVersion,
  onOpenInfoModal,
  topBarMeta,
  onResetProfile,
  settingsExtra,
  children,
}: MobileViewportShellProps) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [muted, setMuted] = useState(battleAudio.muted);
  const [speedMode, setSpeedMode] = useState<BattleSpeedMode>(() => battleAudio.speedMode);
  const [themePref, setThemePref] = useState<ThemePreference>(() => getStoredThemePreference());

  useEffect(() => {
    return battleAudio.subscribeSpeed(setSpeedMode);
  }, []);

  useEffect(() => {
    if (settingsOpen) {
      setMuted(battleAudio.muted);
      setSpeedMode(battleAudio.speedMode);
      setConfirmReset(false);
    }
  }, [settingsOpen]);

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

  const handleSelectTheme = (next: ThemePreference) => {
    setThemePref(next);
    applyThemePreference(next, true);
  };

  const toggleMute = () => {
    const next = !muted;
    battleAudio.muted = next;
    setMuted(next);
  };

  const handleSelectSpeed = (next: BattleSpeedMode) => {
    battleAudio.setSpeedMode(next);
  };

  return (
    <div className="relative flex h-[100dvh] w-full justify-center overflow-hidden bg-[var(--wf-bg-outer)] text-[var(--wf-ink)]">
      {/* 9:16 World Flipper Mobile Viewport Frame */}
      <div className="wf-shell relative flex h-[100dvh] w-full max-w-[430px] flex-col overflow-hidden">
        {/* Crisp White Top Status Bar (web-starpoint style) */}
        <header
          className="relative z-20 shrink-0 border-b-2 border-[var(--wf-border-panel)] bg-gradient-to-b from-[var(--wf-bar-from)] via-[var(--wf-bar-via)] to-[var(--wf-bar-to)] px-3 py-1.5 shadow-[0_2px_8px_rgba(36,52,71,0.1)]"
          style={{ paddingTop: 'max(0.375rem, var(--sat))' }}
        >
          <div className="flex items-center justify-between gap-2">
            {/* Left: Mint-Teal RANK/HOF Tile + Region & Compact Meta */}
            <div className="flex min-w-0 items-center gap-2">
              <button
                type="button"
                onClick={() => onSelectTab('profile')}
                className="wf-keep-white relative flex h-9 w-9 shrink-0 flex-col items-center justify-center rounded-xl border-2 border-[#1fc3b3] bg-gradient-to-b from-[#2fd8c7] to-[#139c8f] shadow-sm transition active:scale-95"
                title="训练家档案"
                aria-label="训练家档案"
              >
                <span className="text-[7px] font-black leading-none tracking-wider text-white/90">
                  RANK
                </span>
                <span className="font-pixel-num text-sm font-black leading-tight text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.3)]">
                  {rankNumber}
                </span>
                <span
                  className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-[var(--wf-bar-from)] ${
                    online ? 'bg-[#22c55e]' : 'bg-[#f59e0b]'
                  }`}
                />
              </button>

              <div className="min-w-0">
                <div className="truncate text-xs font-black tracking-wide text-[var(--wf-ink)]">
                  {topBarMeta?.stageDepthLabel ?? regionLabel}
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-1">
                  {topBarMeta?.levelCap !== undefined ? (
                    <span className="wf-keep-white font-pixel-num rounded bg-[#1fc3b3] px-1.5 py-0.5 text-[8.5px] font-black leading-none text-white">
                      {topBarMeta.softLevelCap !== undefined && topBarMeta.softLevelCap < topBarMeta.levelCap
                        ? `软上限 Lv.${topBarMeta.softLevelCap}/${topBarMeta.levelCap}`
                        : `上限 Lv.${topBarMeta.levelCap}`}
                    </span>
                  ) : (
                    <span className="wf-keep-white rounded bg-[#1fc3b3] px-1.5 py-0.5 text-[8.5px] font-black leading-none text-white">
                      {trainerSubLabel ?? '绿宝石肉鸽'}
                    </span>
                  )}
                  {topBarMeta?.weatherLabel && (
                    <span className="rounded bg-[#0284c7]/15 px-1.5 py-0.5 text-[8.5px] font-black leading-none text-[#0284c7]">
                      ☁ {topBarMeta.weatherLabel}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Right: Stacked Currencies (.wf-pill) + Settings Button (shows in-run money & balls during active adventure!) */}
            <div className="flex shrink-0 items-center gap-1.5">
              <div className="flex flex-col items-end gap-1 text-[10.5px]">
                {topBarMeta?.inRunMoney !== undefined ? (
                  <>
                    <div className="wf-pill border-[#f59e0b]/60 px-2 py-0.5 leading-none" title="本局冒险资金">
                      <span className="text-[9px] font-black text-[#e0760c]">局内₽</span>
                      <span className="font-pixel-num font-black text-[var(--wf-ink)]">
                        {topBarMeta.inRunMoney.toLocaleString()}
                      </span>
                    </div>
                    <div className="wf-pill border-[var(--wf-mint)]/55 px-2 py-0.5 leading-none" title="本局精灵球总数">
                      <span className="text-[9px] font-black text-[var(--wf-mint-dark)]">球</span>
                      <span className="font-pixel-num font-black text-[var(--wf-mint-dark)]">
                        ×{ballCount}
                      </span>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="wf-pill px-2 py-0.5 leading-none" title="城镇存款">
                      <span className="text-[#f59e0b]">₽</span>
                      <span className="font-pixel-num font-black text-[var(--wf-ink)]">
                        {money.toLocaleString()}
                      </span>
                    </div>
                    <div className="wf-pill border-[var(--wf-mint)]/55 px-2 py-0.5 leading-none" title="城镇建材">
                      <span className="text-[var(--wf-mint)]">◈</span>
                      <span className="font-pixel-num font-black text-[var(--wf-mint-dark)]">
                        {supplies.toLocaleString()}
                      </span>
                    </div>
                  </>
                )}
              </div>

              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="wf-btn wf-btn-slate relative h-9 w-9 shrink-0 !rounded-xl p-0"
                title="系统设置"
                aria-label="系统设置"
              >
                <PixelIcon name="settings" className="h-4 w-4" />
                {hasUnreadChangelog && (
                  <span
                    aria-label="有未读更新日志"
                    className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-[#f43f5e] ring-2 ring-[var(--wf-bg-panel)]"
                  />
                )}
              </button>
            </div>
          </div>
        </header>

        {/* Scrollable Content Area */}
        <main className="relative flex-1 overflow-y-auto overscroll-contain">{children}</main>

        {/* Crisp White 3D-Beveled 7-Tab Bottom Navigation Dock (web-starpoint style) */}
        <nav
          className="relative z-10 grid shrink-0 grid-cols-7 gap-1 border-t-2 border-[var(--wf-dock-border)] bg-gradient-to-b from-[var(--wf-dock-from)] to-[var(--wf-dock-to)] px-1.5 py-1.5 shadow-[0_-4px_12px_rgba(36,52,71,0.12)]"
          style={{ paddingBottom: 'max(0.4rem, var(--sab))' }}
        >
          {TABS.map((tab) => {
            const active = activeTab === tab.id;
            const showDot = tab.id === 'achievements' && claimableBadgeCount > 0;
            const showRunDot = tab.id === 'adventure' && inRunActive && !active;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(tab.id)}
                className={`relative flex flex-col items-center justify-center rounded-xl py-1.5 transition active:translate-y-[1px] ${
                  active
                    ? 'wf-btn wf-btn-cyan !rounded-xl'
                    : 'border border-[var(--wf-border-panel)] border-b-2 border-b-[var(--wf-slate-lip)] bg-gradient-to-b from-[var(--wf-slate-from)] to-[var(--wf-slate-to)] text-[var(--wf-ink-muted)] shadow-[inset_0_1px_0_rgba(255,255,255,0.75)] hover:brightness-[0.98]'
                }`}
                aria-label={tab.label}
                aria-current={active ? 'page' : undefined}
              >
                {active && (
                  <span className="absolute -top-1 h-1 w-4 rounded-full bg-[#fef08a] shadow-[0_0_6px_#fef08a]" />
                )}
                <div className="relative">
                  <WfNavIcon id={tab.id} active={active} />
                  {showDot && (
                    <span className="wf-keep-white font-pixel-num absolute -right-2 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#ff9421] px-1 text-[9px] font-black text-white shadow">
                      {claimableBadgeCount}
                    </span>
                  )}
                  {showRunDot && (
                    <span
                      title="冒险进行中"
                      className="absolute -right-1.5 -top-1 h-2.5 w-2.5 animate-pulse rounded-full bg-[#22c55e] ring-2 ring-[var(--wf-bg-panel)]"
                    />
                  )}
                </div>
                <span className="mt-1 text-[9.5px] font-black leading-none">{tab.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Tactile WF Settings Modal */}
        {settingsOpen && (
          <WfModal
            variant="dialog"
            positioning="absolute"
            title={
              <>
                <PixelIcon name="settings" className="h-4 w-4" />
                <span>系统设置</span>
              </>
            }
            onClose={() => setSettingsOpen(false)}
            panelClassName="max-w-[340px] text-xs"
          >
            <div className="flex flex-col gap-3">
                {/* Theme Selector */}
                <div className="flex items-center justify-between gap-2">
                  <span className="shrink-0 font-black text-[var(--wf-ink)]">界面主题</span>
                  <WfSegment
                    size="sm"
                    value={themePref}
                    onChange={handleSelectTheme}
                    options={THEME_OPTIONS.map((o) => ({
                      id: o.id,
                      label: o.label,
                      activeTone: 'cyan',
                    }))}
                    className="w-44"
                  />
                </div>

                {/* Battle Audio */}
                <div className="flex items-center justify-between">
                  <span className="font-black text-[var(--wf-ink)]">战斗音效</span>
                  <button
                    type="button"
                    onClick={toggleMute}
                    className={`wf-btn gap-1.5 px-3 py-1.5 text-[11px] ${
                      muted ? 'wf-btn-slate' : 'wf-btn-emerald'
                    }`}
                  >
                    <PixelIcon name={muted ? 'sound-off' : 'sound-on'} className="h-3.5 w-3.5" />
                    <span>{muted ? '已静音' : '开启'}</span>
                  </button>
                </div>

                {/* Battle Speed */}
                <div className="flex items-center justify-between gap-2">
                  <span className="font-black text-[var(--wf-ink)]">战斗倍速</span>
                  <WfSegment
                    size="sm"
                    value={String(speedMode) as '1' | '2' | 'skip'}
                    onChange={(v) =>
                      handleSelectSpeed(v === 'skip' ? 'skip' : (Number(v) as 1 | 2))
                    }
                    options={[
                      { id: '1', label: '×1', activeTone: 'cyan' },
                      { id: '2', label: '×2', activeTone: 'gold' },
                      {
                        id: 'skip',
                        label: <SkipForward className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden="true" />,
                        title: '跳过战斗动画',
                        ariaLabel: '跳过战斗动画',
                        activeTone: 'gold',
                      },
                    ]}
                    className="w-36"
                  />
                </div>

                <div className="flex items-center justify-between border-t border-[var(--wf-border-card)] pt-2.5 text-[11px] text-[var(--wf-ink-muted)]">
                  <span>服务连接</span>
                  <span
                    className={
                      online ? 'font-black text-[#14998c]' : 'font-black text-[#e0760c]'
                    }
                  >
                    {online ? '● 在线同步' : '○ 离线模式'}
                  </span>
                </div>

                {onResetProfile && (
                  <div className="flex items-center justify-between border-t border-[var(--wf-border-card)] pt-2.5">
                    <span className="font-black text-[var(--wf-ink)]">重新开档</span>
                    {!confirmReset ? (
                      <button
                        type="button"
                        onClick={() => setConfirmReset(true)}
                        className="wf-btn wf-btn-slate px-2.5 py-1 text-[11px]"
                      >
                        新建档案
                      </button>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setConfirmReset(false)}
                          className="wf-btn wf-btn-slate px-2 py-1 text-[10.5px]"
                        >
                          取消
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmReset(false);
                            setSettingsOpen(false);
                            onResetProfile();
                          }}
                          className="wf-btn wf-btn-danger px-2.5 py-1 text-[10.5px]"
                        >
                          确认新档
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {onOpenInfoModal && (
                  <div className="space-y-2 border-t border-[var(--wf-border-card)] pt-2.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-black text-[var(--wf-ink)]">帮助与关于</span>
                      {releaseVersion && (
                        <span className="font-pixel-num rounded bg-[var(--wf-seg-bg)] px-1.5 py-0.5 text-[9.5px] font-black text-[var(--wf-ink-muted)]">
                          {releaseVersion}
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setSettingsOpen(false);
                          onOpenInfoModal('guide');
                        }}
                        className="wf-btn wf-btn-slate h-8 gap-1.5 !rounded-lg text-[11px]"
                      >
                        <BookOpen className="h-3.5 w-3.5 text-[#14998c]" />
                        <span>玩法说明</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSettingsOpen(false);
                          onOpenInfoModal('changelog');
                        }}
                        className="wf-btn wf-btn-slate relative h-8 gap-1.5 !rounded-lg text-[11px]"
                      >
                        <History className="h-3.5 w-3.5 text-[#0284c7]" />
                        <span>更新日志</span>
                        {hasUnreadChangelog && (
                          <span className="h-2 w-2 rounded-full bg-[#f43f5e]" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSettingsOpen(false);
                          onOpenInfoModal('credits');
                        }}
                        className="wf-btn wf-btn-slate h-8 gap-1.5 !rounded-lg text-[11px]"
                      >
                        <Heart className="h-3.5 w-3.5 text-[#f43f5e]" />
                        <span>致谢名单</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSettingsOpen(false);
                          onOpenInfoModal('disclaimer');
                        }}
                        className="wf-btn wf-btn-slate h-8 gap-1.5 !rounded-lg text-[11px]"
                      >
                        <Scale className="h-3.5 w-3.5 text-[#d97706]" />
                        <span>免责说明</span>
                      </button>
                    </div>
                  </div>
                )}

                {settingsExtra && (
                  <div className="mt-1 border-t border-[var(--wf-border-card)] pt-3">
                    {settingsExtra}
                  </div>
                )}
            </div>
          </WfModal>
        )}
      </div>
    </div>
  );
}
