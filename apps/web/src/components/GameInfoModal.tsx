import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Heart,
  History,
  Scale,
} from 'lucide-react';
import { CHANGELOG_RELEASES, type ChangelogTag } from '../data/changelog';
import {
  GAME_CREDITS,
  GAME_DISCLAIMER_SECTIONS,
  GAME_GUIDE_CHAPTERS,
} from '../data/gameGuide';
import { APP_RELEASE_VERSION, markChangelogSeen, type GameInfoTab } from '../data/releaseMeta';
import { WfEmptyState, WfModal, WfSearchInput, WfSegment } from './WfUi';

interface GameInfoModalProps {
  initialTab: GameInfoTab;
  hasUnreadChangelog?: boolean;
  onChangelogSeen?: () => void;
  onClose: () => void;
}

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

export function GameInfoModal({
  initialTab,
  hasUnreadChangelog = false,
  onChangelogSeen,
  onClose,
}: GameInfoModalProps) {
  const [tab, setTab] = useState<GameInfoTab>(initialTab);
  const [guideQuery, setGuideQuery] = useState('');
  const [openChapterId, setOpenChapterId] = useState<string | null>(
    GAME_GUIDE_CHAPTERS[0]?.id ?? null
  );
  const [openVersion, setOpenVersion] = useState<string | null>(
    CHANGELOG_RELEASES[0]?.version ?? null
  );

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (tab === 'changelog') {
      markChangelogSeen();
      onChangelogSeen?.();
    }
  }, [tab, onChangelogSeen]);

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

  const headerMeta: Record<GameInfoTab, { icon: ReactNode; title: string; subtitle: string }> = {
    guide: {
      icon: <BookOpen className="h-4 w-4 text-[#14998c]" />,
      title: '游戏玩法说明',
      subtitle: `绿宝石肉鸽网页版 · ${APP_RELEASE_VERSION}`,
    },
    changelog: {
      icon: <History className="h-4 w-4 text-[#0284c7]" />,
      title: '版本更新日志',
      subtitle: buildTag
        ? `当前版本 ${APP_RELEASE_VERSION}（构建 ${buildTag}）`
        : `当前版本 ${APP_RELEASE_VERSION}`,
    },
    credits: {
      icon: <Heart className="h-4 w-4 text-[#f43f5e]" />,
      title: '致谢名单',
      subtitle: '感谢以下原作、开源引擎与素材项目',
    },
    disclaimer: {
      icon: <Scale className="h-4 w-4 text-[#d97706]" />,
      title: '免责说明',
      subtitle: '非商业免费同人作品声明与存档隐私说明',
    },
  };

  const activeHeader = headerMeta[tab];

  return (
    <WfModal
      variant="sheet"
      positioning="absolute"
      title={
        <>
          {activeHeader.icon}
          <span>{activeHeader.title}</span>
        </>
      }
      subtitle={activeHeader.subtitle}
      onClose={onClose}
      panelClassName="max-h-[86dvh]"
    >
      <div className="flex flex-col gap-3">
        {/* 4-Tab Switcher */}
        <WfSegment
          size="sm"
          value={tab}
          onChange={setTab}
          options={[
            { id: 'guide', label: '玩法说明', activeTone: 'cyan' },
            {
              id: 'changelog',
              label: (
                <span className="inline-flex items-center gap-1">
                  <span>更新日志</span>
                  {hasUnreadChangelog && tab !== 'changelog' && (
                    <span className="h-1.5 w-1.5 rounded-full bg-[#f43f5e]" />
                  )}
                </span>
              ),
              activeTone: 'cyan',
            },
            { id: 'credits', label: '致谢名单', activeTone: 'gold' },
            { id: 'disclaimer', label: '免责说明', activeTone: 'gold' },
          ]}
        />

        {/* Tab 1: Gameplay Guide */}
        {tab === 'guide' && (
          <div className="flex flex-col gap-2">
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
                    <div key={ch.id} className="wf-card overflow-hidden">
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

        {/* Tab 2: Version Changelog */}
        {tab === 'changelog' && (
          <div className="flex flex-col gap-2">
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
                  className={`wf-card overflow-hidden ${
                    isLatest ? '!border-[#1fc3b3]/70' : ''
                  }`}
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

        {/* Tab 3: Credits */}
        {tab === 'credits' && (
          <div className="flex flex-col gap-2">
            {GAME_CREDITS.map((credit) => (
              <div key={credit.name} className="wf-card space-y-1.5 p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-black text-[var(--wf-ink)]">{credit.name}</div>
                    <span className="mt-0.5 inline-block rounded bg-[#f59e0b]/15 px-1.5 py-0.5 text-[9.5px] font-black text-[#b45309] dark:text-[#fcd34d]">
                      {credit.role}
                    </span>
                  </div>
                  {credit.url && (
                    <a
                      href={credit.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="wf-btn wf-btn-slate h-7 shrink-0 gap-1 !rounded-lg px-2 text-[10px]"
                    >
                      <span>访问</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
                <p className="text-[11px] font-bold leading-relaxed text-[var(--wf-ink-muted)]">
                  {credit.desc}
                </p>
              </div>
            ))}
          </div>
        )}

        {/* Tab 4: Disclaimer */}
        {tab === 'disclaimer' && (
          <div className="flex flex-col gap-2">
            {GAME_DISCLAIMER_SECTIONS.map((sec) => (
              <div key={sec.title} className="wf-card space-y-1 p-3">
                <h4 className="text-xs font-black text-[var(--wf-ink)]">{sec.title}</h4>
                <p className="text-[11px] font-bold leading-relaxed text-[var(--wf-ink-muted)]">
                  {sec.body}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </WfModal>
  );
}
