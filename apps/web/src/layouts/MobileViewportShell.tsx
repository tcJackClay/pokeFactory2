import type { ReactNode } from 'react';
import { Lock, Settings, Trophy } from 'lucide-react';
import { WfNavIcon } from '../components/WfUi';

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
  trainerSubClassName?: string;
  trainerBadges?: Array<{ id: string; icon: string; nameZh: string }>;
  rankNumber?: number;
  rankBadgeClass?: string;
  money: number;
  supplies: number;
  ballCount: number;
  inRunActive?: boolean;
  online: boolean;
  claimableBadgeCount?: number;
  townBadgeCount?: number;
  lockedTabs?: NavTab[];
  onLockedTabClick?: (tab: NavTab) => void;
  hasUnreadChangelog?: boolean;
  leaderboardActive?: boolean;
  onToggleLeaderboard?: () => void;
  settingsActive?: boolean;
  onToggleSettings?: () => void;
  topBarMeta?: TopBarMeta;
  profileNotice?: ReactNode;
  children: ReactNode;
}

const TABS: Array<{ id: NavTab; label: string }> = [
  { id: 'adventure', label: '冒险' },
  { id: 'town', label: '城镇' },
  { id: 'safari', label: '原野' },
  { id: 'pc', label: '电脑' },
  { id: 'pokedex', label: '图鉴' },
  { id: 'achievements', label: '成就' },
];

export function MobileViewportShell({
  activeTab,
  onSelectTab,
  regionLabel,
  trainerSubLabel,
  trainerSubClassName,
  trainerBadges,
  rankNumber = 1,
  rankBadgeClass,
  money,
  supplies,
  ballCount,
  inRunActive = false,
  online,
  claimableBadgeCount = 0,
  townBadgeCount = 0,
  lockedTabs,
  onLockedTabClick,
  hasUnreadChangelog = false,
  leaderboardActive = false,
  onToggleLeaderboard,
  settingsActive = false,
  onToggleSettings,
  topBarMeta,
  profileNotice,
  children,
}: MobileViewportShellProps) {
  return (
    <div className="relative flex h-[100dvh] w-full justify-center overflow-hidden bg-[var(--wf-bg-outer)] text-[var(--wf-ink)]">
      {/* 9:16 World Flipper Mobile Viewport Frame */}
      <div className="wf-shell relative flex h-[100dvh] w-full max-w-[430px] flex-col overflow-hidden">
        {/* Crisp White Top Status Bar (web-starpoint style) */}
        <header
          className="wf-glass-bar relative z-20 shrink-0 border-b border-[var(--wf-border-panel)] bg-gradient-to-b from-[var(--wf-bar-from)] via-[var(--wf-bar-via)] to-[var(--wf-bar-to)] px-3 py-1.5 shadow-[0_2px_8px_rgba(36,52,71,0.1)]"
          style={{ paddingTop: 'max(0.375rem, var(--sat))' }}
        >
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-px opacity-80"
            style={{ backgroundImage: 'var(--skin-trim)' }}
          />
          <div className="flex items-center justify-between gap-2">
            {/* Left: Tiered RANK Badge + Player Nickname / In-Run Stage Meta (whole block opens Profile) */}
            <button
              type="button"
              onClick={() => onSelectTab('profile')}
              className="group flex min-w-0 items-center gap-2 rounded-xl text-left transition active:scale-[0.98]"
              title="训练家档案（装扮 / 角色 / 引继）"
              aria-label="训练家档案"
              aria-current={!settingsActive && !leaderboardActive && activeTab === 'profile' ? 'page' : undefined}
            >
              <span
                className={`wf-keep-white relative flex h-9 w-9 shrink-0 flex-col items-center justify-center rounded-xl border-2 shadow-sm ${
                  rankBadgeClass ??
                  'border-[color:var(--skin-btn-edge)] bg-[linear-gradient(180deg,var(--skin-btn-from)_0%,var(--skin-btn-to)_100%)]'
                } ${
                  !settingsActive && !leaderboardActive && activeTab === 'profile'
                    ? 'ring-2 ring-[color:var(--skin-accent)]/40 ring-offset-1 ring-offset-[var(--wf-bar-from)]'
                    : ''
                }`}
              >
                <span className="text-[8px] font-black leading-none tracking-wider text-white/90">
                  RANK
                </span>
                <span className="font-pixel-num text-sm font-black leading-tight text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.3)]">
                  {rankNumber}
                </span>
                {!online && (
                  <span
                    className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-[#f59e0b] ring-2 ring-[var(--wf-bar-from)]"
                    title="离线模式"
                  />
                )}
              </span>

              <span className="min-w-0">
                <span className="flex min-w-0 items-center gap-1">
                  <span className="truncate text-xs font-black tracking-wide text-[var(--wf-ink)]">
                    {topBarMeta?.stageDepthLabel ?? regionLabel}
                  </span>
                  {!topBarMeta?.stageDepthLabel &&
                    !settingsActive &&
                    !leaderboardActive &&
                    trainerBadges &&
                    trainerBadges.length > 0 && (
                      <span
                        className="inline-flex shrink-0 items-center gap-0.5 text-[11px] leading-none"
                        title={trainerBadges.map((b) => b.nameZh).join(' · ')}
                      >
                        {trainerBadges.slice(0, 3).map((b) => (
                          <span key={b.id}>{b.icon}</span>
                        ))}
                      </span>
                    )}
                </span>
                <span className="mt-0.5 flex items-center gap-1">
                  {topBarMeta?.levelCap !== undefined ? (
                    <span className="wf-keep-white font-pixel-num rounded bg-[color:var(--skin-accent)] px-1.5 py-0.5 text-[10px] font-black leading-none text-white">
                      {topBarMeta.softLevelCap !== undefined && topBarMeta.softLevelCap < topBarMeta.levelCap
                        ? `软上限 Lv.${topBarMeta.softLevelCap}/${topBarMeta.levelCap}`
                        : `上限 Lv.${topBarMeta.levelCap}`}
                    </span>
                  ) : (
                    <span
                      className={`inline-flex max-w-full items-center truncate rounded px-1.5 py-0.5 text-[10px] font-black leading-none ${
                        trainerSubClassName ?? 'wf-keep-white bg-[color:var(--skin-accent)] text-white'
                      }`}
                    >
                      {trainerSubLabel ?? '新星 · 档案 ›'}
                    </span>
                  )}
                </span>
              </span>
            </button>

            {/* Right: Stacked Currencies (.wf-pill) + Leaderboard & Settings Buttons */}
            <div className="flex shrink-0 items-center gap-1">
              <div className="flex flex-col items-end gap-1 text-[11px]">
                {topBarMeta?.inRunMoney !== undefined ? (
                  <>
                    <div className="wf-pill border-[#f59e0b]/60 px-2 py-0.5 leading-none" title="本局冒险资金">
                      <span className="text-[10px] font-black text-[#e0760c]">局内₽</span>
                      <span className="font-pixel-num font-black text-[var(--wf-ink)]">
                        {topBarMeta.inRunMoney.toLocaleString()}
                      </span>
                    </div>
                    <div className="wf-pill border-[var(--wf-mint)]/55 px-2 py-0.5 leading-none" title="本局精灵球总数">
                      <span className="text-[10px] font-black text-[var(--wf-mint-dark)]">球</span>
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

              {onToggleLeaderboard && (
                <button
                  type="button"
                  onClick={onToggleLeaderboard}
                  className={`wf-btn relative h-9 w-9 shrink-0 !rounded-xl p-0 ${
                    leaderboardActive ? 'wf-btn-cyan' : 'wf-btn-slate'
                  }`}
                  title="排行榜"
                  aria-label="排行榜"
                  aria-pressed={leaderboardActive}
                >
                  <Trophy className="h-4 w-4" aria-hidden="true" />
                </button>
              )}

              <button
                type="button"
                onClick={onToggleSettings}
                className={`wf-btn relative h-9 w-9 shrink-0 !rounded-xl p-0 ${
                  settingsActive ? 'wf-btn-cyan' : 'wf-btn-slate'
                }`}
                title="系统设置"
                aria-label="系统设置"
                aria-pressed={settingsActive}
              >
                <Settings className="h-4 w-4" aria-hidden="true" />
                {hasUnreadChangelog && !settingsActive && (
                  <span
                    aria-label="有未读更新日志"
                    className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-[#f43f5e] ring-2 ring-[var(--wf-bg-panel)]"
                  />
                )}
              </button>
            </div>
          </div>
        </header>
        {profileNotice}

        {/* Scrollable Content Area */}
        <main className="relative flex-1 overflow-y-auto overscroll-contain">{children}</main>

        {/* Crisp White 3D-Beveled 6-Tab Bottom Navigation Dock (profile moved exclusively to top-left RANK tile) */}
        <nav
          className="wf-glass-dock relative z-10 grid shrink-0 grid-cols-6 gap-1 border-t border-[var(--wf-dock-border)] bg-gradient-to-b from-[var(--wf-dock-from)] to-[var(--wf-dock-to)] px-1.5 py-1.5 shadow-[0_-4px_12px_rgba(36,52,71,0.12)]"
          style={{ paddingBottom: 'max(0.4rem, var(--sab))' }}
        >
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-px opacity-75"
            style={{ backgroundImage: 'var(--skin-trim)' }}
          />
          {TABS.map((tab) => {
            const active = !settingsActive && !leaderboardActive && activeTab === tab.id;
            const locked = Boolean(lockedTabs?.includes(tab.id));
            const showDot = !locked && tab.id === 'achievements' && claimableBadgeCount > 0;
            const showTownBadge = !locked && tab.id === 'town' && townBadgeCount > 0;
            const showRunDot = !locked && tab.id === 'adventure' && inRunActive && !active;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => (locked ? onLockedTabClick?.(tab.id) : onSelectTab(tab.id))}
                className={`relative flex flex-col items-center justify-center rounded-xl py-1.5 transition active:translate-y-[1px] ${
                  active
                    ? 'wf-btn wf-btn-cyan !rounded-xl'
                    : locked
                      ? 'border border-[var(--wf-border-panel)] bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)] opacity-60'
                      : 'border border-[var(--wf-border-panel)] border-b-2 border-b-[var(--wf-slate-lip)] bg-gradient-to-b from-[var(--wf-slate-from)] to-[var(--wf-slate-to)] text-[var(--wf-ink-muted)] shadow-[inset_0_1px_0_rgba(255,255,255,0.75)] hover:brightness-[0.98]'
                }`}
                aria-label={locked ? `${tab.label}（需先领养首位搭档）` : tab.label}
                aria-current={active ? 'page' : undefined}
              >
                {active && (
                  <span className="absolute -top-1 h-1 w-4 rounded-full bg-[#fef08a] shadow-[0_0_6px_#fef08a]" />
                )}
                <div className="relative">
                  <WfNavIcon id={tab.id} active={active} />
                  {locked && (
                    <span className="absolute -right-1.5 -top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[var(--wf-bg-panel)] text-[var(--wf-ink-muted)] shadow-2xs">
                      <Lock className="h-2.5 w-2.5" />
                    </span>
                  )}
                  {showDot && (
                    <span className="wf-keep-white font-pixel-num absolute -right-2 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#ff9421] px-1 text-[9px] font-black text-white shadow">
                      {claimableBadgeCount > 9 ? '9+' : claimableBadgeCount}
                    </span>
                  )}
                  {showTownBadge && (
                    <span
                      title="城镇有待领取奖励"
                      className="wf-keep-white font-pixel-num absolute -right-2 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#10b981] px-1 text-[9px] font-black text-white shadow"
                    >
                      {townBadgeCount > 9 ? '9+' : townBadgeCount}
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
      </div>
    </div>
  );
}
