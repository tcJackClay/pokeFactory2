import type { ReactNode } from 'react';
import { PixelIcon } from '../components/PixelIcon';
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
  rankNumber?: number;
  money: number;
  supplies: number;
  ballCount: number;
  inRunActive?: boolean;
  online: boolean;
  claimableBadgeCount?: number;
  townBadgeCount?: number;
  hasUnreadChangelog?: boolean;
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
  rankNumber = 1,
  money,
  supplies,
  ballCount,
  inRunActive = false,
  online,
  claimableBadgeCount = 0,
  townBadgeCount = 0,
  hasUnreadChangelog = false,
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
          className="relative z-20 shrink-0 border-b-2 border-[var(--wf-border-panel)] bg-gradient-to-b from-[var(--wf-bar-from)] via-[var(--wf-bar-via)] to-[var(--wf-bar-to)] px-3 py-1.5 shadow-[0_2px_8px_rgba(36,52,71,0.1)]"
          style={{ paddingTop: 'max(0.375rem, var(--sat))' }}
        >
          <div className="flex items-center justify-between gap-2">
            {/* Left: Mint-Teal RANK/HOF Tile + Region & Compact Meta */}
            <div className="flex min-w-0 items-center gap-2">
              <button
                type="button"
                onClick={() => onSelectTab('profile')}
                className={`wf-keep-white relative flex h-9 w-9 shrink-0 flex-col items-center justify-center rounded-xl border-2 border-[#1fc3b3] bg-gradient-to-b from-[#2fd8c7] to-[#139c8f] shadow-sm transition active:scale-95 ${
                  !settingsActive && activeTab === 'profile'
                    ? 'ring-2 ring-[#fef08a] ring-offset-1 ring-offset-[var(--wf-bar-from)]'
                    : ''
                }`}
                title="训练家档案（装扮 / 榜单 / 引继）"
                aria-label="训练家档案"
                aria-current={!settingsActive && activeTab === 'profile' ? 'page' : undefined}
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
                    <span className="wf-keep-white font-pixel-num rounded bg-[#1fc3b3] px-1.5 py-0.5 text-[10px] font-black leading-none text-white">
                      {topBarMeta.softLevelCap !== undefined && topBarMeta.softLevelCap < topBarMeta.levelCap
                        ? `软上限 Lv.${topBarMeta.softLevelCap}/${topBarMeta.levelCap}`
                        : `上限 Lv.${topBarMeta.levelCap}`}
                    </span>
                  ) : (
                    <span className="wf-keep-white rounded bg-[#1fc3b3] px-1.5 py-0.5 text-[10px] font-black leading-none text-white">
                      {trainerSubLabel ?? '绿宝石肉鸽'}
                    </span>
                  )}
                  {topBarMeta?.weatherLabel && (
                    <span className="rounded bg-[#0284c7]/15 px-1.5 py-0.5 text-[10px] font-black leading-none text-[#0284c7] dark:text-[#7dd3fc]">
                      ☁ {topBarMeta.weatherLabel}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Right: Stacked Currencies (.wf-pill) + Settings Button (shows in-run money & balls during active adventure!) */}
            <div className="flex shrink-0 items-center gap-1.5">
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
                <PixelIcon name="settings" className="h-4 w-4" />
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
          className="relative z-10 grid shrink-0 grid-cols-6 gap-1 border-t-2 border-[var(--wf-dock-border)] bg-gradient-to-b from-[var(--wf-dock-from)] to-[var(--wf-dock-to)] px-1.5 py-1.5 shadow-[0_-4px_12px_rgba(36,52,71,0.12)]"
          style={{ paddingBottom: 'max(0.4rem, var(--sab))' }}
        >
          {TABS.map((tab) => {
            const active = !settingsActive && activeTab === tab.id;
            const showDot = tab.id === 'achievements' && claimableBadgeCount > 0;
            const showTownBadge = tab.id === 'town' && townBadgeCount > 0;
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
                  {showTownBadge && (
                    <span
                      title="城镇有待领奖励或可建/可升级设施"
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
