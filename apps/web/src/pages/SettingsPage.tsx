import { profileUi } from '../data/uiStrings';
import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Heart,
  Scale,
  ShieldCheck,
  SkipForward,
  Sliders,
} from 'lucide-react';
import { ProfileResetButton, type PrepareReset } from '../components/ProfileResetButton';
import { ThemeSwatchGrid } from '../components/ThemeSwatchGrid';
import { WfEmptyState, WfSearchInput, WfSegment } from '../components/WfUi';
import { CHANGELOG_RELEASES, type ChangelogTag } from '../data/changelog';
import {
  GAME_CREDITS,
  GAME_DISCLAIMER_SECTIONS,
  GAME_GUIDE_CHAPTERS,
} from '../data/gameGuide';
import {
  APP_RELEASE_VERSION,
  markChangelogSeen,
  type SettingsPageTab,
} from '../data/releaseMeta';
import { battleAudio, type BattleSpeedMode } from '../utils/battleAudio';
import { resolveEffectiveTheme, type ThemePreference } from '../utils/theme';
import { uiPrefs, type VisualQualityPreset } from '../utils/uiPrefs';
import type { PlayerProfile, TownStyleId, UiThemeId } from '@rogue/shared';

interface SettingsPageProps {
  activeTab: SettingsPageTab;
  onChangeTab: (tab: SettingsPageTab) => void;
  online: boolean;
  themePref: ThemePreference;
  onSelectTheme: (next: ThemePreference) => void;
  profile?: PlayerProfile | null;
  onSelectSkin?: (themeId: UiThemeId) => Promise<string | null>;
  onTogglePatchMode?: (next: boolean) => Promise<string | null>;
  onGoTownStyle?: (styleId: TownStyleId) => void;
  hasUnreadChangelog: boolean;
  onChangelogSeen: () => void;
  prepareReset: PrepareReset;
  resetAwaitingWrite: boolean;
  onGoProfile: () => void;
  onBack: () => void;
}

const THEME_OPTIONS: Array<{ id: ThemePreference; label: string }> = [
  { id: 'light', label: '浅色' },
  { id: 'dark', label: '深色' },
  { id: 'system', label: '跟随系统' },
];

const VISUAL_PRESET_OPTIONS: Array<{ id: VisualQualityPreset; label: string }> = [
  { id: 'eco', label: '流畅' },
  { id: 'balanced', label: '标准' },
  { id: 'rich', label: '华丽' },
];

function SettingSwitch({
  checked,
  label,
  disabled = false,
  onToggle,
}: {
  checked: boolean;
  label: string;
  disabled?: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={onToggle}
      className={`relative h-7 w-12 shrink-0 rounded-full transition before:absolute before:-inset-x-1 before:-inset-y-2 before:content-[''] disabled:cursor-not-allowed disabled:opacity-55 ${
        checked
          ? 'bg-[color:var(--skin-accent)]'
          : 'bg-[var(--wf-seg-bg)] ring-1 ring-inset ring-[var(--wf-seg-border)]'
      }`}
    >
      <span
        className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-[left] dark:bg-slate-200 ${
          checked ? 'left-[22px]' : 'left-0.5'
        }`}
      />
    </button>
  );
}

const TAG_STYLE: Record<ChangelogTag, { label: string; cls: string }> = {
  feat: {
    label: '新玩法',
    cls: 'bg-[color:var(--skin-accent)]/15 text-[color:var(--skin-accent-ink)] dark:text-[color:var(--skin-accent-light)]',
  },
  balance: {
    label: '平衡',
    cls: 'bg-[#f59e0b]/18 text-[#b45309] dark:text-[#fcd34d]',
  },
  fix: {
    label: '修复',
    cls: 'bg-[#f43f5e]/15 text-[#e11d48] dark:text-[#fda4af]',
  },
  perf: {
    label: '优化',
    cls: 'bg-[#0ea5e9]/15 text-[#0369a1] dark:text-[#7dd3fc]',
  },
};

export function SettingsPage({
  activeTab,
  onChangeTab,
  online,
  themePref,
  onSelectTheme,
  profile,
  onSelectSkin,
  onTogglePatchMode,
  onGoTownStyle,
  hasUnreadChangelog,
  onChangelogSeen,
  prepareReset,
  resetAwaitingWrite,
  onGoProfile,
  onBack,
}: SettingsPageProps) {
  const [muted, setMuted] = useState(battleAudio.muted);
  const [hapticsEnabled, setHapticsEnabled] = useState(() => uiPrefs.hapticsEnabled);
  const [skipEmbarkReveal, setSkipEmbarkReveal] = useState(() => uiPrefs.skipEmbarkReveal);
  const [safariTapThrow, setSafariTapThrow] = useState(() => uiPrefs.safariTapThrow);
  const [visualPreset, setVisualPreset] = useState<VisualQualityPreset>(() => uiPrefs.visualPreset);
  const isDarkEffective = resolveEffectiveTheme(themePref) === 'dark';

  const handleVisualPreset = (next: VisualQualityPreset) => {
    uiPrefs.applyVisualPreset(next);
    setVisualPreset(next);
  };
  const [speedMode, setSpeedMode] = useState<BattleSpeedMode>(() => battleAudio.speedMode);
  const [patchBusy, setPatchBusy] = useState(false);
  const [patchError, setPatchError] = useState<string | null>(null);
  const [guideQuery, setGuideQuery] = useState('');
  const [openChapterId, setOpenChapterId] = useState<string | null>(
    GAME_GUIDE_CHAPTERS[0]?.id ?? null
  );
  const [openVersion, setOpenVersion] = useState<string | null>(
    CHANGELOG_RELEASES[0]?.version ?? null
  );

  useEffect(() => {
    setMuted(battleAudio.muted);
    const unsubSpeed = battleAudio.subscribeSpeed(setSpeedMode);
    const unsubMute = battleAudio.subscribeMuted(setMuted);
    return () => {
      unsubSpeed();
      unsubMute();
    };
  }, []);

  useEffect(() => {
    if (activeTab === 'changelog') {
      markChangelogSeen();
      onChangelogSeen();
    }
  }, [activeTab, onChangelogSeen]);

  const filteredChapters = useMemo(() => {
    const kw = guideQuery.trim().toLowerCase();
    if (!kw) return GAME_GUIDE_CHAPTERS;
    return GAME_GUIDE_CHAPTERS.filter(
      (ch) =>
        ch.title.toLowerCase().includes(kw) ||
        ch.summary.toLowerCase().includes(kw) ||
        ch.badge.toLowerCase().includes(kw) ||
        ch.points.some(
          (p) => p.label.toLowerCase().includes(kw) || p.desc.toLowerCase().includes(kw)
        )
    );
  }, [guideQuery]);

  const buildTag =
    typeof __APP_VERSION__ === 'string' && __APP_VERSION__ !== 'dev'
      ? __APP_VERSION__.split('-')[0]
      : null;

  const toggleMute = () => {
    const next = !muted;
    battleAudio.muted = next;
    setMuted(next);
  };

  const handleSelectSpeed = (next: BattleSpeedMode) => {
    battleAudio.setSpeedMode(next);
  };

  return (
    <div className="flex flex-col gap-3 p-3 pb-6">
      {/* Compact Top Page Bar */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="wf-btn wf-btn-slate h-9 gap-1 !rounded-xl px-2.5 text-[11px]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>返回</span>
        </button>

        <div className="flex min-w-0 items-center gap-1.5">
          <span className="font-pixel-num rounded-lg bg-[var(--wf-seg-bg)] px-2 py-1 text-[10px] font-black text-[var(--wf-ink-muted)]">
            {APP_RELEASE_VERSION}
            {buildTag ? ` · ${buildTag}` : ''}
          </span>
          <span
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-black ${
              online
                ? 'bg-[color:var(--skin-accent)]/15 text-[color:var(--skin-accent-ink)] dark:text-[color:var(--skin-accent-light)]'
                : 'bg-[#f59e0b]/18 text-[#b45309] dark:text-[#fcd34d]'
            }`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${online ? 'bg-[#22c55e]' : 'bg-[#f59e0b]'}`} />
            {online ? '在线' : '离线'}
          </span>
        </div>
      </div>

      {/* Unified 4-Section Page Switcher (Zero nested modals!) */}
      <WfSegment
        size="sm"
        value={activeTab}
        onChange={onChangeTab}
        options={[
          { id: 'prefs', label: '偏好', activeTone: 'cyan' },
          { id: 'guide', label: '玩法', activeTone: 'cyan' },
          {
            id: 'changelog',
            label: (
              <span className="inline-flex items-center gap-1">
                <span>日志</span>
                {hasUnreadChangelog && activeTab !== 'changelog' && (
                  <span className="h-1.5 w-1.5 rounded-full bg-[#f43f5e]" />
                )}
              </span>
            ),
            activeTone: 'cyan',
          },
          { id: 'about', label: '关于', activeTone: 'gold' },
        ]}
      />

      {/* ── TAB 1: PREFERENCES ── */}
      {activeTab === 'prefs' && (
        <div className="flex flex-col gap-3">
          {/* Display & Battle Preferences */}
          <section className="wf-panel space-y-3 p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-black text-[var(--wf-ink)]">
              <Sliders className="h-3.5 w-3.5 text-[color:var(--skin-accent-strong)]" />
              <span>画面与战斗偏好</span>
            </div>

            {/* Theme */}
            <div className="flex items-center justify-between gap-2">
              <span className="shrink-0 text-xs font-black text-[var(--wf-ink)]">明暗模式</span>
              <WfSegment
                size="sm"
                value={themePref}
                onChange={onSelectTheme}
                options={THEME_OPTIONS.map((o) => ({
                  id: o.id,
                  label: o.label,
                  activeTone: 'cyan',
                }))}
                className="w-52 shrink-0"
              />
            </div>

            {/* Curated Full UI Themes (Town Styles + Achievement Themes, non-mix-and-match) */}
            <div className="border-t border-[var(--wf-border-card)] pt-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-xs font-black text-[var(--wf-ink)]">主题皮肤</span>
              </div>
              <ThemeSwatchGrid
                profile={profile}
                isDark={isDarkEffective}
                onSelectTheme={async (id) => (onSelectSkin ? onSelectSkin(id) : null)}
                onGoTownStyle={onGoTownStyle}
              />
            </div>

            {/* Visual Effect Preset */}
            <div className="flex items-center justify-between gap-2 border-t border-[var(--wf-border-card)] pt-3">
              <span className="shrink-0 text-xs font-black text-[var(--wf-ink)]">画面效果</span>
              <WfSegment
                size="sm"
                value={visualPreset}
                onChange={handleVisualPreset}
                options={VISUAL_PRESET_OPTIONS.map((o) => ({
                  id: o.id,
                  label: o.label,
                  activeTone: 'cyan',
                }))}
                className="w-52 shrink-0"
              />
            </div>

            {/* Embark opening animation (positive toggle: ON shows animation, OFF skips) */}
            <div className="flex items-center justify-between gap-2 border-t border-[var(--wf-border-card)] pt-3">
              <span className="text-xs font-black text-[var(--wf-ink)]">冒险开场动画</span>
              <SettingSwitch
                checked={!skipEmbarkReveal}
                label="冒险开场动画"
                onToggle={() => {
                  const nextSkip = !skipEmbarkReveal;
                  uiPrefs.skipEmbarkReveal = nextSkip;
                  setSkipEmbarkReveal(nextSkip);
                }}
              />
            </div>

            {/* Safari throw mode: swipe vs tap */}
            <div className="flex items-center justify-between gap-2 border-t border-[var(--wf-border-card)] pt-3">
              <span className="shrink-0 text-xs font-black text-[var(--wf-ink)]">原野丢球</span>
              <WfSegment
                size="sm"
                value={safariTapThrow ? 'tap' : 'swipe'}
                onChange={(v) => {
                  const nextTap = v === 'tap';
                  uiPrefs.safariTapThrow = nextTap;
                  setSafariTapThrow(nextTap);
                }}
                options={[
                  { id: 'swipe', label: '拉弓', activeTone: 'cyan' },
                  { id: 'tap', label: '点击', activeTone: 'cyan' },
                ]}
                className="w-32 shrink-0"
              />
            </div>

            {/* Battle Audio */}
            <div className="flex items-center justify-between gap-2 border-t border-[var(--wf-border-card)] pt-3">
              <span className="text-xs font-black text-[var(--wf-ink)]">战斗音效</span>
              <SettingSwitch
                checked={!muted}
                label="战斗音效"
                onToggle={toggleMute}
              />
            </div>

            {/* Haptic Vibration Toggle */}
            <div className="flex items-center justify-between gap-2 border-t border-[var(--wf-border-card)] pt-3">
              <span className="text-xs font-black text-[var(--wf-ink)]">震动反馈</span>
              <SettingSwitch
                checked={hapticsEnabled}
                label="震动反馈"
                onToggle={() => {
                  const next = !hapticsEnabled;
                  uiPrefs.hapticsEnabled = next;
                  setHapticsEnabled(next);
                }}
              />
            </div>

            {/* Patch Mode Toggle */}
            {onTogglePatchMode && (
              <div className="border-t border-[var(--wf-border-card)] pt-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-black text-[var(--wf-ink)]">补丁模式</span>
                  <SettingSwitch
                    checked={Boolean(profile?.patchMode)}
                    disabled={patchBusy}
                    label="补丁模式"
                    onToggle={() => {
                      if (patchBusy) return;
                      setPatchBusy(true);
                      setPatchError(null);
                      void Promise.resolve(onTogglePatchMode(!profile?.patchMode))
                        .then((err) => {
                          if (typeof err === 'string' && err) setPatchError(err);
                        })
                        .catch((err) => {
                          setPatchError(err instanceof Error ? err.message : '切换失败，请重试');
                        })
                        .finally(() => setPatchBusy(false));
                    }}
                  />
                </div>
                {patchError && (
                  <div
                    role="alert"
                    className="mt-2 rounded-lg bg-rose-500/12 px-2.5 py-1.5 text-[11px] font-bold text-rose-600 dark:text-rose-300"
                  >
                    {patchError}
                  </div>
                )}
              </div>
            )}

            {/* Battle Speed */}
            <div className="flex items-center justify-between gap-2 border-t border-[var(--wf-border-card)] pt-3">
              <span className="text-xs font-black text-[var(--wf-ink)]">战斗倍速</span>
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
                className="w-36 shrink-0"
              />
            </div>
          </section>

          {/* Save & Account Maintenance */}
          <section className="wf-panel space-y-3 p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-black text-[var(--wf-ink)]">
              <ShieldCheck className="h-3.5 w-3.5 text-[color:var(--skin-accent-strong)]" />
              <span>存档与账号</span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-black text-[var(--wf-ink)]">换机引继与备份</span>
              <button
                type="button"
                onClick={onGoProfile}
                className="wf-btn wf-btn-cyan h-9 shrink-0 !rounded-xl px-2.5 text-[11px]"
              >
                去备份 →
              </button>
            </div>

            <div className="border-t border-[var(--wf-border-card)] pt-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0 flex-1 basis-36">
                  <div className="text-xs font-black text-[var(--wf-ink)]">
                    {resetAwaitingWrite ? profileUi.savePending : profileUi.restart}
                  </div>
                  {resetAwaitingWrite && (
                    <div className="text-xs font-bold text-[var(--wf-ink-muted)]">
                      {profileUi.resetRetryGate}
                    </div>
                  )}
                </div>
                <ProfileResetButton prepareReset={prepareReset} saveIssued={resetAwaitingWrite}
                  className="wf-btn wf-btn-slate min-h-11 shrink-0 !rounded-xl px-3 text-xs" />
              </div>
            </div>
          </section>
        </div>
      )}

      {/* ── TAB 2: GAMEPLAY GUIDE ── */}
      {activeTab === 'guide' && (
        <div className="flex flex-col gap-2.5">
          <WfSearchInput
            value={guideQuery}
            onChange={setGuideQuery}
            placeholder="搜索玩法关键词..."
          />
          {filteredChapters.length === 0 ? (
            <WfEmptyState size="sm">未找到匹配的玩法条目</WfEmptyState>
          ) : (
            <div className="flex flex-col gap-2">
              {filteredChapters.map((ch) => {
                const expanded = guideQuery.trim().length > 0 || openChapterId === ch.id;
                return (
                  <div key={ch.id} className="wf-panel overflow-hidden">
                    <button
                      type="button"
                      aria-expanded={expanded}
                      onClick={() =>
                        setOpenChapterId((prev) => (prev === ch.id ? null : ch.id))
                      }
                      className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="shrink-0 rounded bg-[color:var(--skin-accent)]/15 px-1.5 py-0.5 text-[10px] font-black text-[color:var(--skin-accent-ink)] dark:text-[color:var(--skin-accent-light)]">
                            {ch.badge}
                          </span>
                          <span className="truncate text-xs font-black text-[var(--wf-ink)]">
                            {ch.title}
                          </span>
                        </div>
                      </div>
                      {expanded ? (
                        <ChevronUp className="h-4 w-4 shrink-0 text-[var(--wf-ink-muted)]" />
                      ) : (
                        <ChevronDown className="h-4 w-4 shrink-0 text-[var(--wf-ink-muted)]" />
                      )}
                    </button>

                    {expanded && (
                      <div className="space-y-2 border-t border-[var(--wf-border-card)] px-3 py-2.5">
                        {ch.points.map((pt) => (
                          <div key={pt.label} className="text-[11px] leading-relaxed">
                            <span className="mr-1.5 inline-block rounded bg-[var(--wf-seg-bg)] px-1.5 py-0.5 text-[10px] font-black text-[var(--wf-ink)]">
                              {pt.label}
                            </span>
                            <span className="font-bold text-[var(--wf-ink-muted)]">
                              {pt.desc}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ── TAB 3: CHANGELOG ── */}
      {activeTab === 'changelog' && (
        <div className="flex flex-col gap-2.5">
          {CHANGELOG_RELEASES.map((rel, idx) => {
            const expanded = openVersion === rel.version;
            const isLatest = idx === 0;
            return (
              <div
                key={rel.version}
                className={`wf-panel overflow-hidden ${isLatest ? '!border-[color:var(--skin-accent)]/70' : ''}`}
              >
                <button
                  type="button"
                  aria-expanded={expanded}
                  onClick={() =>
                    setOpenVersion((prev) => (prev === rel.version ? null : rel.version))
                  }
                  className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-pixel-num rounded bg-[#0284c7]/15 px-1.5 py-0.5 text-[10px] font-black text-[#0284c7] dark:text-[#7dd3fc]">
                        {rel.version}
                      </span>
                      {isLatest && (
                        <span className="wf-keep-white rounded bg-[color:var(--skin-accent)] px-1.5 py-0.5 text-[9px] font-black text-white">
                          最新
                        </span>
                      )}
                      <span className="font-pixel-num text-[10px] font-bold text-[var(--wf-ink-muted)]">
                        {rel.date}
                      </span>
                    </div>
                    <div className="mt-1 truncate text-xs font-black text-[var(--wf-ink)]">
                      {rel.title}
                    </div>
                  </div>
                  {expanded ? (
                    <ChevronUp className="h-4 w-4 shrink-0 text-[var(--wf-ink-muted)]" />
                  ) : (
                    <ChevronDown className="h-4 w-4 shrink-0 text-[var(--wf-ink-muted)]" />
                  )}
                </button>

                {expanded && (
                  <div className="space-y-2 border-t border-[var(--wf-border-card)] px-3 py-2.5">
                    <p className="text-[10.5px] font-bold leading-relaxed text-[var(--wf-ink-muted)]">
                      {rel.summary}
                    </p>
                    <ul className="space-y-1.5">
                      {rel.items.map((item, i) => {
                        const meta = TAG_STYLE[item.tag];
                        return (
                          <li
                            key={i}
                            className="flex items-start gap-1.5 text-[11px] leading-relaxed"
                          >
                            <span
                              className={`mt-0.5 shrink-0 rounded px-1.5 py-0.5 text-[9.5px] font-black ${meta.cls}`}
                            >
                              {meta.label}
                            </span>
                            <span className="font-bold text-[var(--wf-ink)]">{item.text}</span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* ── TAB 4: CREDITS (Static, No External Links) & DISCLAIMER ── */}
      {activeTab === 'about' && (
        <div className="flex flex-col gap-3">
          {/* Credits Section */}
          <section className="space-y-2">
            <div className="flex items-center gap-1.5 px-0.5 text-xs font-black text-[var(--wf-ink)]">
              <Heart className="h-3.5 w-3.5 text-[#f43f5e]" />
              <span>致谢名单</span>
            </div>
            <div className="flex flex-col gap-2">
              {GAME_CREDITS.map((credit) => (
                <div key={credit.name} className="wf-panel space-y-1.5 p-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-black text-[var(--wf-ink)]">{credit.name}</span>
                    <span className="rounded bg-[#f59e0b]/15 px-1.5 py-0.5 text-[9.5px] font-black text-[#b45309] dark:text-[#fcd34d]">
                      {credit.role}
                    </span>
                  </div>
                  <p className="text-[11px] font-bold leading-relaxed text-[var(--wf-ink-muted)]">
                    {credit.desc}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* Disclaimer Section */}
          <section className="space-y-2">
            <div className="flex items-center gap-1.5 px-0.5 text-xs font-black text-[var(--wf-ink)]">
              <Scale className="h-3.5 w-3.5 text-[#d97706]" />
              <span>免责与隐私说明</span>
            </div>
            <div className="flex flex-col gap-2">
              {GAME_DISCLAIMER_SECTIONS.map((sec) => (
                <div key={sec.title} className="wf-panel space-y-1 p-3">
                  <h4 className="text-xs font-black text-[var(--wf-ink)]">{sec.title}</h4>
                  <p className="text-[11px] font-bold leading-relaxed text-[var(--wf-ink-muted)]">
                    {sec.body}
                  </p>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
