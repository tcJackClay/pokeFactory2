import { profileUi } from '../data/uiStrings';
import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Heart,
  Lock,
  Scale,
  ShieldCheck,
  SkipForward,
  Sliders,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ProfileResetButton, type PrepareReset } from '../components/ProfileResetButton';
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
import type { ThemePreference } from '../utils/theme';
import { uiPrefs } from '../utils/uiPrefs';
import { TOWN_STYLES_CATALOG } from '@rogue/core';
import type { PlayerProfile, TownStyleId } from '@rogue/shared';

interface SettingsPageProps {
  activeTab: SettingsPageTab;
  onChangeTab: (tab: SettingsPageTab) => void;
  online: boolean;
  themePref: ThemePreference;
  onSelectTheme: (next: ThemePreference) => void;
  profile?: PlayerProfile | null;
  onSelectSkin?: (styleId: TownStyleId) => Promise<string | null>;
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

const SKIN_SWATCH: Record<TownStyleId, { accent: string; shell: string }> = {
  wooden: { accent: '#1fc3b3', shell: '#e5eef7' },
  red_brick: { accent: '#e8683f', shell: '#f3e6dc' },
  flowers: { accent: '#ec4899', shell: '#f6e8f0' },
  gym_fort: { accent: '#3b82f6', shell: '#e2eaf7' },
  champion_hall: { accent: '#8b5cf6', shell: '#ece6f8' },
};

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
  onGoTownStyle,
  hasUnreadChangelog,
  onChangelogSeen,
  prepareReset,
  resetAwaitingWrite,
  onGoProfile,
  onBack,
}: SettingsPageProps) {
  const [muted, setMuted] = useState(battleAudio.muted);
  const [skipEmbarkReveal, setSkipEmbarkReveal] = useState(() => uiPrefs.skipEmbarkReveal);
  const [safariTapThrow, setSafariTapThrow] = useState(() => uiPrefs.safariTapThrow);
  const [skinBusy, setSkinBusy] = useState<TownStyleId | null>(null);
  const [skinError, setSkinError] = useState<string | null>(null);
  const activeSkin: TownStyleId = profile?.townStyle ?? 'wooden';
  const unlockedSkins = new Set<TownStyleId>(['wooden', ...(profile?.unlockedTownStyles ?? [])]);
  const handlePickSkin = async (id: TownStyleId, price: number) => {
    setSkinError(null);
    if (id === activeSkin || skinBusy) return;
    if (price > 0 && !unlockedSkins.has(id)) {
      onGoTownStyle?.(id);
      return;
    }
    if (!onSelectSkin) return;
    setSkinBusy(id);
    const err = await onSelectSkin(id);
    setSkinBusy(null);
    if (err) setSkinError(err);
  };
  const [speedMode, setSpeedMode] = useState<BattleSpeedMode>(() => battleAudio.speedMode);
  const [guideQuery, setGuideQuery] = useState('');
  const [openChapterId, setOpenChapterId] = useState<string | null>(
    GAME_GUIDE_CHAPTERS[0]?.id ?? null
  );
  const [openVersion, setOpenVersion] = useState<string | null>(
    CHANGELOG_RELEASES[0]?.version ?? null
  );

  useEffect(() => {
    setMuted(battleAudio.muted);
    return battleAudio.subscribeSpeed(setSpeedMode);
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
          className="wf-btn wf-btn-slate h-8 gap-1 !rounded-xl px-2.5 text-[11px]"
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
                className="w-48"
              />
            </div>

            {/* Town Skin (unlocked in Town → 城镇风貌) */}
            <div className="border-t border-[var(--wf-border-card)] pt-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-xs font-black text-[var(--wf-ink)]">主题皮肤</span>
                <span className="text-[10px] font-bold text-[var(--wf-ink-muted)]">在城镇风貌中解锁</span>
              </div>
              <div className="grid grid-cols-5 gap-1.5" role="radiogroup" aria-label="主题皮肤">
                {TOWN_STYLES_CATALOG.map((st) => {
                  const owned = st.price === 0 || unlockedSkins.has(st.id);
                  const active = activeSkin === st.id;
                  const sw = SKIN_SWATCH[st.id];
                  return (
                    <button
                      key={st.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      disabled={skinBusy !== null}
                      onClick={() => void handlePickSkin(st.id, st.price)}
                      title={owned ? st.nameZh : `${st.nameZh} · 去城镇解锁 ₽${st.price.toLocaleString()}`}
                      className={`relative flex flex-col items-center gap-1 rounded-xl border-2 px-1 py-1.5 transition active:scale-95 ${
                        active
                          ? 'border-[color:var(--skin-accent)] bg-[color:var(--skin-accent)]/10'
                          : 'border-[var(--wf-border-card)] bg-[var(--wf-bg-card)]'
                      } ${owned ? '' : 'opacity-70'}`}
                    >
                      <span
                        aria-hidden="true"
                        className="relative h-7 w-7 overflow-hidden rounded-full ring-1 ring-black/10"
                        style={{ background: `linear-gradient(135deg, ${sw.shell} 0 50%, ${sw.accent} 50% 100%)` }}
                      >
                        {!owned && (
                          <span className="absolute inset-0 flex items-center justify-center bg-black/35">
                            <Lock className="h-3 w-3 text-white" />
                          </span>
                        )}
                      </span>
                      <span className="w-full truncate text-center text-[10px] font-black text-[var(--wf-ink)]">
                        {skinBusy === st.id ? '切换中' : st.nameZh}
                      </span>
                    </button>
                  );
                })}
              </div>
              {skinError && (
                <p role="alert" className="mt-1.5 text-[11px] font-bold text-[#e11d48]">
                  {skinError}
                </p>
              )}
            </div>

            {/* Embark reveal */}
            <div className="flex items-center justify-between gap-2 border-t border-[var(--wf-border-card)] pt-3">
              <div>
                <div className="text-xs font-black text-[var(--wf-ink)]">跳过启程演出</div>
                <div className="text-[10px] font-bold text-[var(--wf-ink-muted)]">出发时不播放启程签翻牌</div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={skipEmbarkReveal}
                aria-label="跳过启程演出"
                onClick={() => {
                  const next = !skipEmbarkReveal;
                  uiPrefs.skipEmbarkReveal = next;
                  setSkipEmbarkReveal(next);
                }}
                className={`relative h-7 w-12 shrink-0 rounded-full transition ${
                  skipEmbarkReveal ? 'bg-[color:var(--skin-accent)]' : 'bg-[var(--wf-seg-bg)]'
                }`}
              >
                <span
                  className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-[left] ${
                    skipEmbarkReveal ? 'left-[22px]' : 'left-0.5'
                  }`}
                />
              </button>
            </div>

            {/* Safari tap throw (accessibility) */}
            <div className="flex items-center justify-between gap-2 border-t border-[var(--wf-border-card)] pt-3">
              <div>
                <div className="text-xs font-black text-[var(--wf-ink)]">原野轻点投球</div>
                <div className="text-[10px] font-bold text-[var(--wf-ink-muted)]">轻点目标即投掷，固定普通判定</div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={safariTapThrow}
                aria-label="原野轻点投球"
                onClick={() => {
                  const next = !safariTapThrow;
                  uiPrefs.safariTapThrow = next;
                  setSafariTapThrow(next);
                }}
                className={`relative h-7 w-12 shrink-0 rounded-full transition ${
                  safariTapThrow ? 'bg-[color:var(--skin-accent)]' : 'bg-[var(--wf-seg-bg)]'
                }`}
              >
                <span
                  className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-[left] ${
                    safariTapThrow ? 'left-[22px]' : 'left-0.5'
                  }`}
                />
              </button>
            </div>

            {/* Battle Audio */}
            <div className="flex items-center justify-between border-t border-[var(--wf-border-card)] pt-3">
              <div>
                <div className="text-xs font-black text-[var(--wf-ink)]">战斗音效</div>
                <div className="text-[10px] font-bold text-[var(--wf-ink-muted)]">
                  技能命中、叫声与捕获提示音
                </div>
              </div>
              <button
                type="button"
                onClick={toggleMute}
                className={`wf-btn h-8 gap-1.5 !rounded-xl px-3 text-[11px] ${
                  muted ? 'wf-btn-slate' : 'wf-btn-emerald'
                }`}
              >
                {muted ? (
                  <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{muted ? '已静音' : '已开启'}</span>
              </button>
            </div>

            {/* Battle Speed */}
            <div className="flex items-center justify-between gap-2 border-t border-[var(--wf-border-card)] pt-3">
              <div>
                <div className="text-xs font-black text-[var(--wf-ink)]">战斗倍速</div>
                <div className="text-[10px] font-bold text-[var(--wf-ink-muted)]">
                  {speedMode === 'skip'
                    ? '跳过招式动画，快速结算回合'
                    : speedMode === 2
                      ? '2 倍速播放战斗演出'
                      : '标准节奏播放战斗演出'}
                </div>
              </div>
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
              <ShieldCheck className="h-3.5 w-3.5 text-[#0284c7]" />
              <span>存档与账号</span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-black text-[var(--wf-ink)]">换机引继与备份</div>
                <div className="text-[10px] font-bold text-[var(--wf-ink-muted)]">
                  生成一次性引继码或导出签名 JSON 备份
                </div>
              </div>
              <button
                type="button"
                onClick={onGoProfile}
                className="wf-btn wf-btn-cyan h-8 shrink-0 !rounded-xl px-2.5 text-[11px]"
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
                  <div className="text-xs font-bold text-[var(--wf-ink-muted)]">
                    {resetAwaitingWrite ? profileUi.resetRetryGate : profileUi.resetHint}
                  </div>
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
            placeholder="搜索玩法关键词（如：独特、异域、原野、引继码、机制）"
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
                      onClick={() =>
                        setOpenChapterId((prev) => (prev === ch.id ? null : ch.id))
                      }
                      className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="shrink-0 rounded bg-[color:var(--skin-accent)]/15 px-1.5 py-0.5 text-[9.5px] font-black text-[color:var(--skin-accent-ink)] dark:text-[color:var(--skin-accent-light)]">
                            {ch.badge}
                          </span>
                          <span className="truncate text-xs font-black text-[var(--wf-ink)]">
                            {ch.title}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-[10.5px] font-bold text-[var(--wf-ink-muted)]">
                          {ch.summary}
                        </p>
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
          <div className="flex items-center justify-between rounded-xl border border-[color:var(--skin-accent)]/35 bg-[color:var(--skin-accent)]/10 px-3 py-2 text-[11px]">
            <span className="font-black text-[color:var(--skin-accent-ink)] dark:text-[color:var(--skin-accent-light)]">
              当前版本：{APP_RELEASE_VERSION}
            </span>
            <span className="font-pixel-num text-[10px] font-bold text-[var(--wf-ink-muted)]">
              {buildTag ? `Build ${buildTag}` : '本地开发版'}
            </span>
          </div>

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
