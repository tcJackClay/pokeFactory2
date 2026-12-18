import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Heart,
  History,
  Scale,
  ShieldCheck,
  SkipForward,
  Sliders,
} from 'lucide-react';
import { PixelIcon } from '../components/PixelIcon';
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

interface SettingsPageProps {
  activeTab: SettingsPageTab;
  onChangeTab: (tab: SettingsPageTab) => void;
  online: boolean;
  themePref: ThemePreference;
  onSelectTheme: (next: ThemePreference) => void;
  hasUnreadChangelog: boolean;
  onChangelogSeen: () => void;
  onResetProfile: () => void;
  onGoProfile: () => void;
  onBack: () => void;
}

const THEME_OPTIONS: Array<{ id: ThemePreference; label: string }> = [
  { id: 'light', label: '浅色' },
  { id: 'dark', label: '深色' },
  { id: 'system', label: '跟随系统' },
];

const TAG_STYLE: Record<ChangelogTag, { label: string; cls: string }> = {
  feat: {
    label: '新玩法',
    cls: 'bg-[#1fc3b3]/15 text-[#128a7e] dark:text-[#5eead4]',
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
  hasUnreadChangelog,
  onChangelogSeen,
  onResetProfile,
  onGoProfile,
  onBack,
}: SettingsPageProps) {
  const [muted, setMuted] = useState(battleAudio.muted);
  const [speedMode, setSpeedMode] = useState<BattleSpeedMode>(() => battleAudio.speedMode);
  const [confirmReset, setConfirmReset] = useState(false);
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
    if (activeTab !== 'prefs') {
      setConfirmReset(false);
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
                ? 'bg-[#1fc3b3]/15 text-[#128a7e] dark:text-[#5eead4]'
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
              <Sliders className="h-3.5 w-3.5 text-[#14998c]" />
              <span>画面与战斗偏好</span>
            </div>

            {/* Theme */}
            <div className="flex items-center justify-between gap-2">
              <span className="shrink-0 text-xs font-black text-[var(--wf-ink)]">界面主题</span>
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
                <PixelIcon name={muted ? 'sound-off' : 'sound-on'} className="h-3.5 w-3.5" />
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

          {/* Help & Info Quick Links */}
          <section className="wf-panel divide-y divide-[var(--wf-border-card)] overflow-hidden p-1">
            <button
              type="button"
              onClick={() => onChangeTab('guide')}
              className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left transition hover:bg-[var(--wf-seg-bg)]/60"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <BookOpen className="h-4 w-4 shrink-0 text-[#14998c]" />
                <div className="min-w-0">
                  <div className="text-xs font-black text-[var(--wf-ink)]">玩法说明</div>
                  <div className="truncate text-[10px] font-bold text-[var(--wf-ink-muted)]">
                    路线规则、城镇建设、独特异域与胜利圈指南
                  </div>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-[var(--wf-ink-muted)]" />
            </button>

            <button
              type="button"
              onClick={() => onChangeTab('changelog')}
              className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left transition hover:bg-[var(--wf-seg-bg)]/60"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <History className="h-4 w-4 shrink-0 text-[#0284c7]" />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-black text-[var(--wf-ink)]">
                    <span>版本更新日志</span>
                    {hasUnreadChangelog && (
                      <span className="rounded-full bg-[#f43f5e] px-1.5 py-0.2 text-[8.5px] font-black text-white">
                        NEW
                      </span>
                    )}
                  </div>
                  <div className="truncate text-[10px] font-bold text-[var(--wf-ink-muted)]">
                    查看 {APP_RELEASE_VERSION} 新玩法、平衡调整与修复记录
                  </div>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-[var(--wf-ink-muted)]" />
            </button>

            <button
              type="button"
              onClick={() => onChangeTab('about')}
              className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left transition hover:bg-[var(--wf-seg-bg)]/60"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <Heart className="h-4 w-4 shrink-0 text-[#f43f5e]" />
                <div className="min-w-0">
                  <div className="text-xs font-black text-[var(--wf-ink)]">致谢名单与免责说明</div>
                  <div className="truncate text-[10px] font-bold text-[var(--wf-ink-muted)]">
                    原作致谢、开源引擎声明与存档隐私说明
                  </div>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-[var(--wf-ink-muted)]" />
            </button>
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
              {!confirmReset ? (
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-black text-[var(--wf-ink)]">重新开档</div>
                    <div className="text-[10px] font-bold text-[var(--wf-ink-muted)]">
                      清除本机登录状态并创建全新访客档案
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(true)}
                    className="wf-btn wf-btn-slate h-8 shrink-0 !rounded-xl px-2.5 text-[11px]"
                  >
                    新建档案
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-[#f43f5e]/40 bg-[#f43f5e]/8 px-3 py-2">
                  <span className="text-[11px] font-black text-[#be123c] dark:text-[#fda4af]">
                    确认清空本机凭证并新建档案？建议先备份
                  </span>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="wf-btn wf-btn-slate h-7 !rounded-lg px-2 text-[10.5px]"
                    >
                      取消
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmReset(false);
                        onResetProfile();
                      }}
                      className="wf-btn wf-btn-danger h-7 !rounded-lg px-2.5 text-[10.5px]"
                    >
                      确认新档
                    </button>
                  </div>
                </div>
              )}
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
                          <span className="shrink-0 rounded bg-[#1fc3b3]/15 px-1.5 py-0.5 text-[9.5px] font-black text-[#128a7e] dark:text-[#5eead4]">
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
          <div className="flex items-center justify-between rounded-xl border border-[#1fc3b3]/35 bg-[#1fc3b3]/10 px-3 py-2 text-[11px]">
            <span className="font-black text-[#128a7e] dark:text-[#5eead4]">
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
                className={`wf-panel overflow-hidden ${isLatest ? '!border-[#1fc3b3]/70' : ''}`}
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
                        <span className="wf-keep-white rounded bg-[#1fc3b3] px-1.5 py-0.5 text-[9px] font-black text-white">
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
                              className={`mt-0.5 shrink-0 rounded px-1.5 py-0.2 text-[9.5px] font-black ${meta.cls}`}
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
