import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { getSpeciesZh } from '@rogue/assets/client';
import { getDexSpeciesById } from '@rogue/battle-adapter/dex';
import {
  CAMPAIGNS_CATALOG,
  RARITY_STYLE_MAP,
  getCampaignById,
  getCharacterCardById,
  getTitleById,
} from '@rogue/core';
import type {
  BattleFormat,
  CampaignId,
  HallOfFameChampionSummary,
  LeaderboardEntry,
  PlayerProfile,
  VictoryLapDifficulty,
  VictoryLapRankEntry,
} from '@rogue/shared';
import { ArrowLeft, Crown, Hash, Medal, RefreshCw, Shield, Star } from 'lucide-react';
import { FramedTrainerAvatar } from '../components/FramedTrainerAvatar';
import { PokemonSprite } from '../components/PokemonSprite';
import { ProfileCopyButton, ProfileCopyNote, useProfileCopy } from '../components/ProfileCopy';
import { NoticeBar, WfEmptyState, WfSegment } from '../components/WfUi';
import { copyUi } from '../data/uiStrings';
import { apiFetch } from '../utils/basePath';

interface LeaderboardPageProps {
  profile: PlayerProfile | null;
  onBack: () => void;
}

const DIFFICULTY_TABS: Array<{ id: VictoryLapDifficulty; label: string }> = [
  { id: 'AVERAGE', label: '普通' },
  { id: 'BRUTAL', label: '残酷' },
];

const FORMAT_TABS: Array<{ id: BattleFormat; label: string }> = [
  { id: 'SINGLES', label: '单打' },
  { id: 'DOUBLES', label: '双打' },
];

const OPTIONAL_FORMAT_TABS: Array<{ id: 'ALL' | BattleFormat; label: string }> = [
  { id: 'ALL', label: '全部' },
  { id: 'SINGLES', label: '单打' },
  { id: 'DOUBLES', label: '双打' },
];

const DIFF_LABEL_ZH: Record<VictoryLapDifficulty, string> = {
  EASY: '简单',
  AVERAGE: '普通',
  BRUTAL: '残酷',
};

type BoardViewTab = 'MINE' | 'VICTORY_LAP' | 'HALL_OF_FAME' | 'ADVENTURE';

function formatShortDate(iso?: string): string {
  if (!iso || iso.length < 10) return '';
  return iso.slice(5, 10);
}

function buildRunShareText(opts: {
  difficulty?: VictoryLapDifficulty;
  battleFormat?: BattleFormat;
  campaignId: CampaignId;
  victory?: boolean;
  score: number;
  streak?: number;
  partySpeciesIds: string[];
  seed?: string;
}): string {
  const diffLabel = DIFF_LABEL_ZH[opts.difficulty ?? 'AVERAGE'] ?? '普通';
  const formatLabel = opts.battleFormat === 'DOUBLES' ? '双打' : '单打';
  const campLabel = opts.campaignId !== 'standard' ? `·${getCampaignById(opts.campaignId).nameZh}` : '';
  const resultTag =
    opts.streak && opts.streak > 0
      ? `冠军连战${opts.streak}胜`
      : opts.victory
        ? '通关'
        : '挑战';
  const teamNames = opts.partySpeciesIds
    .slice(0, 6)
    .map((sp) => getSpeciesZh(sp, sp))
    .join(' / ');
  const lines = [
    `【绿宝石肉鸽】${diffLabel}·${formatLabel}${campLabel} ${resultTag} ${opts.score.toLocaleString()}分`,
    `阵容：${teamNames || '未知'}`,
  ];
  if (opts.seed) lines.push(`地图种子：${opts.seed}`);
  return lines.join('\n');
}

function RankBadge({ rank }: { rank: number }) {
  const cls =
    rank === 1
      ? 'bg-[#ff9421] text-white'
      : rank === 2
        ? 'bg-[#94a3b8] text-white'
        : rank === 3
          ? 'bg-[#b45309] text-white'
          : 'bg-[var(--wf-seg-bg)] !text-[var(--wf-ink-muted)]';
  return (
    <span
      className={`wf-keep-white font-pixel-num flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-black ${cls}`}
    >
      {rank}
    </span>
  );
}

export function LeaderboardPage({ profile, onBack }: LeaderboardPageProps) {
  const copy = useProfileCopy();
  const [boardDiff, setBoardDiff] = useState<VictoryLapDifficulty>('AVERAGE');
  const [boardFormat, setBoardFormat] = useState<BattleFormat>('SINGLES');
  const [optionalFormat, setOptionalFormat] = useState<'ALL' | BattleFormat>('ALL');
  const [boardTab, setBoardTab] = useState<BoardViewTab>('VICTORY_LAP');
  const [lbCampaign, setLbCampaign] = useState<'ALL' | CampaignId>('ALL');
  const [myRecords, setMyRecords] = useState<LeaderboardEntry[]>([]);
  const [vlRanks, setVlRanks] = useState<VictoryLapRankEntry[]>([]);
  const [hofChampions, setHofChampions] = useState<HallOfFameChampionSummary[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [refreshingBoards, setRefreshingBoards] = useState(false);
  const [boardError, setBoardError] = useState<string | null>(null);
  const [loadedBoardKey, setLoadedBoardKey] = useState('');

  const effectiveFormat: 'ALL' | BattleFormat =
    boardTab === 'HALL_OF_FAME' || boardTab === 'MINE' ? optionalFormat : boardFormat;
  const activeBoardKey = `${boardTab}:${boardDiff}:${effectiveFormat}:${lbCampaign}:${profile?.id ?? ''}`;
  const boardReqSeqRef = useRef(0);
  const boardAbortRef = useRef<AbortController | null>(null);

  useEffect(() => () => boardAbortRef.current?.abort(), []);

  useLayoutEffect(() => {
    copy.clear();
  }, [copy.clear, profile?.id, boardDiff, effectiveFormat, boardTab, lbCampaign]);

  const fetchBoards = useCallback(async () => {
    const seq = ++boardReqSeqRef.current;
    boardAbortRef.current?.abort();
    const controller = new AbortController();
    boardAbortRef.current = controller;
    const reqKey = activeBoardKey;
    setRefreshingBoards(true);
    setBoardError(null);
    const clearActiveBoard = () => {
      if (boardTab === 'VICTORY_LAP') setVlRanks([]);
      else if (boardTab === 'HALL_OF_FAME') setHofChampions([]);
      else if (boardTab === 'ADVENTURE') setLeaderboard([]);
      else if (boardTab === 'MINE') setMyRecords([]);
      setLoadedBoardKey('');
    };
    try {
      const fmtQs = effectiveFormat === 'ALL' ? '' : `&battleFormat=${effectiveFormat}`;
      const qsAdv =
        lbCampaign === 'ALL'
          ? `?difficulty=${boardDiff}${fmtQs}`
          : `?difficulty=${boardDiff}${fmtQs}&campaignId=${lbCampaign}`;

      if (boardTab === 'VICTORY_LAP') {
        const res = await apiFetch(
          `/api/victory-lap/leaderboard?difficulty=${boardDiff}&battleFormat=${boardFormat}`,
          {
            signal: controller.signal,
          }
        );
        if (seq !== boardReqSeqRef.current) return;
        if (res.ok) {
          const d = (await res.json()) as { items?: VictoryLapRankEntry[] };
          if (seq !== boardReqSeqRef.current) return;
          setVlRanks(d.items ?? []);
          setLoadedBoardKey(reqKey);
        } else {
          clearActiveBoard();
          setBoardError('连战榜加载失败，请稍后重试');
        }
      } else if (boardTab === 'HALL_OF_FAME') {
        const res = await apiFetch(
          `/api/hall-of-fame?difficulty=${boardDiff}${fmtQs}`,
          {
            signal: controller.signal,
          }
        );
        if (seq !== boardReqSeqRef.current) return;
        if (res.ok) {
          const d = (await res.json()) as { items?: HallOfFameChampionSummary[] };
          if (seq !== boardReqSeqRef.current) return;
          setHofChampions(d.items ?? []);
          setLoadedBoardKey(reqKey);
        } else {
          clearActiveBoard();
          setBoardError('殿堂墙加载失败，请稍后重试');
        }
      } else if (boardTab === 'ADVENTURE') {
        const res = await apiFetch(`/api/leaderboard${qsAdv}`, {
          signal: controller.signal,
        });
        if (seq !== boardReqSeqRef.current) return;
        if (res.ok) {
          const d = (await res.json()) as { items?: LeaderboardEntry[] };
          if (seq !== boardReqSeqRef.current) return;
          setLeaderboard(d.items ?? []);
          setLoadedBoardKey(reqKey);
        } else {
          clearActiveBoard();
          setBoardError('总分榜加载失败，请稍后重试');
        }
      } else if (boardTab === 'MINE') {
        if (!profile?.id) {
          setMyRecords([]);
          setLoadedBoardKey(reqKey);
        } else {
          const res = await apiFetch(`/api/profile/${profile.id}/leaderboard${qsAdv}`, {
            signal: controller.signal,
          });
          if (seq !== boardReqSeqRef.current) return;
          if (res.ok) {
            const d = (await res.json()) as { items?: LeaderboardEntry[] };
            if (seq !== boardReqSeqRef.current) return;
            setMyRecords(d.items ?? []);
            setLoadedBoardKey(reqKey);
          } else {
            clearActiveBoard();
            setBoardError('个人战绩加载失败，请稍后重试');
          }
        }
      }
    } catch {
      if (seq === boardReqSeqRef.current && !controller.signal.aborted) {
        clearActiveBoard();
        setBoardError('网络异常，榜单加载失败');
      }
    } finally {
      if (seq === boardReqSeqRef.current) {
        setRefreshingBoards(false);
      }
    }
  }, [activeBoardKey, boardDiff, boardFormat, effectiveFormat, boardTab, lbCampaign, profile?.id]);

  useEffect(() => {
    void fetchBoards();
  }, [fetchBoards, profile?.hallOfFameCount, profile?.updatedAt]);

  const renderSeedBar = (rowId: string, seed: string, shareText: string) => {
    const seedKey = 'seed-' + rowId;
    const reportKey = 'report-' + rowId;
    return (
      <div className="mt-1.5 border-t border-[var(--wf-border-card)] pt-1.5">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex min-w-0 flex-1 basis-16 items-center gap-1 text-[11px]">
            <Hash className="h-3 w-3 shrink-0 text-[color:var(--skin-accent-strong)]" />
            <code className="font-pixel-num select-all truncate font-bold text-[var(--wf-ink)]">
              {seed}
            </code>
          </div>
          <div className="flex flex-wrap items-center gap-1">
            <ProfileCopyButton
              copy={copy}
              target={seedKey}
              text={seed}
              label={copyUi.seed}
              short
              className="inline-flex min-h-9 min-w-9 items-center justify-center gap-1 rounded bg-[color:var(--skin-accent)]/15 px-2 text-[11px] font-black text-[color:var(--skin-accent-ink)] dark:text-[color:var(--skin-accent-light)]"
            />
            <ProfileCopyButton
              copy={copy}
              target={reportKey}
              text={shareText}
              label={copyUi.report}
              className="inline-flex min-h-9 items-center gap-1 rounded bg-[#f59e0b]/15 px-2 text-[11px] font-black text-[#b45309] dark:text-[#fbbf24]"
            />
          </div>
        </div>
        <ProfileCopyNote copy={copy} target={seedKey} text={seed} />
        <ProfileCopyNote copy={copy} target={reportKey} text={shareText} />
      </div>
    );
  };

  const renderSpriteStrip = (speciesIds: string[], keyPrefix: string, shinyFlags?: boolean[]) => (
    <div className="flex items-center gap-0.5">
      {speciesIds.slice(0, 6).map((sp, sIdx) => (
        <PokemonSprite
          key={`${keyPrefix}-${sp}-${sIdx}`}
          speciesId={sp}
          dexNum={getDexSpeciesById(sp)?.num || undefined}
          shiny={Boolean(shinyFlags?.[sIdx])}
          variant="gen5"
          className="h-5 w-5 object-contain"
        />
      ))}
    </div>
  );

  const boardReady = loadedBoardKey === activeBoardKey;
  const myRankBanner = (() => {
    if (!profile || boardTab === 'MINE' || !boardReady) return null;
    if (boardTab === 'VICTORY_LAP') {
      const idx = vlRanks.findIndex((r) => r.profileId === profile.id);
      if (idx < 0) return null;
      const e = vlRanks[idx];
      return {
        key: `vl-top-${e.id}`,
        rank: idx + 1,
        metric: `${e.bestStreak}连胜 · ${Number(e.score ?? 0).toLocaleString()}分`,
        seed: e.seed,
      };
    }
    if (boardTab === 'HALL_OF_FAME') {
      const idx = hofChampions.findIndex((c) => c.profileId === profile.id);
      if (idx < 0) return null;
      const c = hofChampions[idx];
      const dateStr = formatShortDate(c.clearedAt);
      return {
        key: `hof-top-${c.id}`,
        prefix: '已入选近期殿堂',
        rank: idx + 1,
        metric: `${dateStr ? `${dateStr}通关 · ` : ''}${Number(c.score ?? 0).toLocaleString()}分`,
        seed: c.seed,
      };
    }
    const idx = leaderboard.findIndex((e) => e.profileId === profile.id);
    if (idx < 0) return null;
    const e = leaderboard[idx];
    return {
      key: `adv-top-${e.id}`,
      rank: idx + 1,
      metric: `${Number(e.score ?? 0).toLocaleString()}分`,
      seed: e.seed,
    };
  })();

  return (
    <div className="flex flex-col gap-3 p-3 pb-6 text-[var(--wf-ink)]">
      {/* Compact Top Page Bar (mirrors SettingsPage) */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="wf-btn wf-btn-slate h-8 gap-1 !rounded-xl px-2.5 text-[11px]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>返回</span>
        </button>

        <div className="flex items-center gap-1.5">
          <Medal className="h-4 w-4 text-[#c25e00] dark:text-[#fbbf24]" />
          <span className="text-xs font-black text-[var(--wf-ink)]">排行榜</span>
        </div>

        <button
          type="button"
          disabled={refreshingBoards}
          onClick={() => void fetchBoards()}
          aria-label="刷新榜单"
          className="wf-btn wf-btn-slate h-8 w-8 !rounded-xl p-0"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshingBoards ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Main Leaderboard Panel */}
      <section className="wf-panel p-3.5">
        <WfSegment
          size="sm"
          value={boardTab}
          onChange={setBoardTab}
          options={[
            { id: 'VICTORY_LAP', label: '冠军连战' },
            { id: 'HALL_OF_FAME', label: '殿堂墙' },
            { id: 'ADVENTURE', label: '总分' },
            { id: 'MINE', label: '我的' },
          ]}
        />

        {/* Difficulty + Format + Mode Filter Strip */}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--wf-border-card)] pb-2">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1" role="tablist" aria-label="榜单难度筛选">
              {DIFFICULTY_TABS.map((t) => {
                const active = boardDiff === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setBoardDiff(t.id)}
                    className={`min-h-8 rounded-md px-2.5 py-1 text-[10.5px] font-black transition ${
                      active
                        ? 'bg-[var(--wf-bg-panel)] text-[color:var(--skin-accent-ink)] ring-1 ring-[color:var(--skin-accent)]/50 shadow-2xs dark:text-[color:var(--skin-accent-light)]'
                        : 'text-[var(--wf-ink-muted)] hover:text-[var(--wf-ink)]'
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>
            <div className="h-4 w-px bg-[var(--wf-border-card)]" aria-hidden="true" />
            <div className="flex items-center gap-1" role="tablist" aria-label="榜单赛制筛选">
              {(boardTab === 'HALL_OF_FAME' || boardTab === 'MINE' ? OPTIONAL_FORMAT_TABS : FORMAT_TABS).map((f) => {
                const active = effectiveFormat === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      if (boardTab === 'HALL_OF_FAME' || boardTab === 'MINE') {
                        setOptionalFormat(f.id);
                      } else if (f.id === 'SINGLES' || f.id === 'DOUBLES') {
                        setBoardFormat(f.id);
                      }
                    }}
                    className={`min-h-8 rounded-md px-2.5 py-1 text-[10.5px] font-black transition ${
                      active
                        ? 'bg-[var(--wf-bg-panel)] text-[color:var(--skin-accent-ink)] ring-1 ring-[color:var(--skin-accent)]/50 shadow-2xs dark:text-[color:var(--skin-accent-light)]'
                        : 'text-[var(--wf-ink-muted)] hover:text-[var(--wf-ink)]'
                    }`}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>
          </div>
          {(boardTab === 'ADVENTURE' || boardTab === 'MINE') && (
            <select
              aria-label="筛选模式"
              value={lbCampaign}
              onChange={(e) => setLbCampaign(e.target.value as 'ALL' | CampaignId)}
              className="h-8 rounded-lg border border-[var(--wf-border-card)] bg-[var(--wf-bg-panel)] px-2 text-[10.5px] font-bold text-[var(--wf-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--skin-accent)]"
            >
              <option value="ALL">全部模式</option>
              {CAMPAIGNS_CATALOG.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nameZh}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Personal Best Anchor */}
        {myRankBanner && (
          <div className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-[color:var(--skin-accent)]/45 bg-[color:var(--skin-accent)]/10 px-2.5 py-1.5 text-[10.5px]">
            <span className="inline-flex min-w-0 items-center gap-1 font-black text-[color:var(--skin-accent-ink)] dark:text-[color:var(--skin-accent-light)]">
              <Star className="h-3 w-3 shrink-0 fill-current" aria-hidden="true" />
              <span className="truncate">
                {myRankBanner.prefix ?? `我的最佳 #${myRankBanner.rank}`} · {myRankBanner.metric}
              </span>
            </span>
            {myRankBanner.seed && (
              <ProfileCopyButton
                copy={copy}
                target={myRankBanner.key}
                text={myRankBanner.seed}
                label={copyUi.seed}
                className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded bg-[var(--wf-bg-panel)] px-2 text-[11px] font-black text-[color:var(--skin-accent-ink)] shadow-xs dark:text-[color:var(--skin-accent-light)]"
              />
            )}
          </div>
        )}
        {myRankBanner?.seed && (
          <ProfileCopyNote copy={copy} target={myRankBanner.key} text={myRankBanner.seed} />
        )}

        {boardError && (
          <div className="mt-2 flex items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              <NoticeBar tone="error" onDismiss={() => setBoardError(null)}>
                {boardError}
              </NoticeBar>
            </div>
            <button
              type="button"
              onClick={() => void fetchBoards()}
              className="wf-btn wf-btn-slate h-9 shrink-0 !rounded-lg px-3 text-xs"
            >
              重试
            </button>
          </div>
        )}

        <div className={`mt-2.5 transition-opacity ${refreshingBoards ? 'opacity-55' : 'opacity-100'}`}>
          {!boardReady ? (
            refreshingBoards ? (
              <WfEmptyState size="sm">读取榜单中…</WfEmptyState>
            ) : null
          ) : (
            <>
              {/* Tab 1: MINE */}
              {boardTab === 'MINE' && (
                <div>
                  {!profile ? (
                    <WfEmptyState>登录后查看个人战绩</WfEmptyState>
                  ) : myRecords.length === 0 ? (
                    <WfEmptyState>暂无个人记录</WfEmptyState>
                  ) : (
                    <div className="space-y-2">
                      {myRecords.slice(0, 20).map((entry, idx) => {
                        const camp = getCampaignById(entry.campaignId);
                        const card = getCharacterCardById(entry.equippedCardId);
                        const titleDef = getTitleById(entry.equippedTitleId);
                        const dateTag = formatShortDate(entry.finishedAt);
                        const shareText = buildRunShareText({
                          difficulty: entry.difficulty ?? boardDiff,
                          battleFormat: entry.battleFormat,
                          campaignId: entry.campaignId,
                          victory: entry.victory,
                          score: entry.score,
                          partySpeciesIds: entry.partySpeciesIds,
                          seed: entry.seed,
                        });
                        return (
                          <div
                            key={entry.id}
                            className="rounded-xl border border-[var(--wf-border-card)] bg-[var(--wf-bg-panel)] p-2 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex min-w-0 items-center gap-2">
                                <RankBadge rank={idx + 1} />
                                <FramedTrainerAvatar
                                  sprite={entry.trainerSprite || card.trainerSprite}
                                  alt={entry.nickname}
                                  frameId={entry.equippedFrameId}
                                  size="sm"
                                />
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1">
                                    {typeof entry.trainerRank === 'number' && (
                                      <span className="font-pixel-num inline-flex shrink-0 items-center rounded bg-[color:var(--skin-accent)]/15 px-1.5 py-0.5 text-[8.5px] font-black leading-none text-[color:var(--skin-accent-ink)] dark:text-[color:var(--skin-accent-light)]">
                                        RANK {entry.trainerRank}
                                      </span>
                                    )}
                                    {titleDef && (
                                      <span
                                        className={`inline-flex shrink-0 items-center rounded-full px-1.5 py-0.5 text-[8.5px] font-black leading-none ${
                                          RARITY_STYLE_MAP[titleDef.rarity].pillClass
                                        }`}
                                      >
                                        {titleDef.nameZh}
                                      </span>
                                    )}
                                    {entry.victory && (
                                      <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-[#f59e0b]/15 px-1.5 py-0.5 text-[8.5px] font-black leading-none text-[#b45309] dark:text-[#fbbf24]">
                                        <Crown className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                                        <span>通关</span>
                                      </span>
                                    )}
                                  </div>
                                  <div className="mt-1 flex flex-wrap items-center gap-1 text-[9.5px] font-bold text-[var(--wf-ink-muted)]">
                                    <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-[var(--wf-seg-bg)] px-1.5 py-0.5 text-[8.5px] font-black leading-none text-[var(--wf-ink)]">
                                      <Shield className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                                      {card.nameZh}
                                    </span>
                                    <span className="rounded bg-[var(--wf-seg-bg)] px-1 py-0.5 text-[8.5px] font-black leading-none text-[var(--wf-ink-muted)]">
                                      {entry.battleFormat === 'DOUBLES' ? '双打' : '单打'}
                                    </span>
                                    {entry.campaignId !== 'standard' && (
                                      <span className="rounded bg-[#0284c7]/15 px-1 py-0.5 text-[8.5px] font-black leading-none text-[#0369a1] dark:text-sky-300">
                                        {camp.nameZh}
                                      </span>
                                    )}
                                    <span>
                                      {entry.badges}徽章·{entry.battlesWon}胜
                                    </span>
                                  </div>
                                </div>
                              </div>
                              <div className="shrink-0 text-right">
                                <div className="font-pixel-num text-sm font-black text-[color:var(--skin-accent-strong)]">
                                  {Number(entry.score ?? 0).toLocaleString()}
                                </div>
                                {dateTag && (
                                  <div className="font-pixel-num text-[9px] font-bold text-[var(--wf-ink-muted)]">
                                    {dateTag}
                                  </div>
                                )}
                              </div>
                            </div>
                            <div className="mt-1.5 flex items-center justify-between gap-2">
                              {renderSpriteStrip(entry.partySpeciesIds, `mine-${entry.id}`, entry.partyShinyFlags)}
                            </div>
                            {entry.seed && renderSeedBar(`mine-${entry.id}`, entry.seed, shareText)}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Tab 2: VICTORY_LAP */}
              {boardTab === 'VICTORY_LAP' && (
                <div>
                  {vlRanks.length === 0 ? (
                    <WfEmptyState>暂无连战记录</WfEmptyState>
                  ) : (
                    <div className="space-y-2">
                      {vlRanks.slice(0, 20).map((entry, idx) => {
                        const isSelf = Boolean(profile?.id && entry.profileId === profile.id);
                        const card = getCharacterCardById(entry.equippedCardId);
                        const titleDef = getTitleById(entry.equippedTitleId);
                        const shareText = buildRunShareText({
                          difficulty: entry.difficulty,
                          battleFormat: entry.battleFormat,
                          campaignId: entry.campaignId,
                          score: entry.score,
                          streak: entry.bestStreak,
                          partySpeciesIds: entry.partySpeciesIds,
                          seed: entry.seed,
                        });
                        return (
                          <div
                            key={entry.id}
                            className={`rounded-xl border p-2 text-xs ${
                              isSelf
                                ? 'border-[color:var(--skin-accent)] bg-[color:var(--skin-accent)]/5'
                                : 'border-[var(--wf-border-card)] bg-[var(--wf-bg-panel)]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex min-w-0 items-center gap-2">
                                <RankBadge rank={idx + 1} />
                                <FramedTrainerAvatar
                                  sprite={entry.trainerSprite || card.trainerSprite}
                                  alt={entry.nickname}
                                  frameId={entry.equippedFrameId}
                                  size="sm"
                                />
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1">
                                    <span className="truncate font-black text-[var(--wf-ink)]">
                                      {entry.nickname}
                                    </span>
                                    {typeof entry.trainerRank === 'number' && (
                                      <span className="font-pixel-num inline-flex shrink-0 items-center rounded bg-[color:var(--skin-accent)]/15 px-1.5 py-0.5 text-[8.5px] font-black leading-none text-[color:var(--skin-accent-ink)] dark:text-[color:var(--skin-accent-light)]">
                                        RANK {entry.trainerRank}
                                      </span>
                                    )}
                                    {titleDef && (
                                      <span
                                        className={`inline-flex shrink-0 items-center rounded-full px-1.5 py-0.5 text-[8.5px] font-black leading-none ${
                                          RARITY_STYLE_MAP[titleDef.rarity].pillClass
                                        }`}
                                      >
                                        {titleDef.nameZh}
                                      </span>
                                    )}
                                    {isSelf && (
                                      <span className="rounded bg-[color:var(--skin-accent)]/20 px-1 text-[9px] font-black text-[color:var(--skin-accent-ink)] dark:text-[color:var(--skin-accent-light)]">
                                        我
                                      </span>
                                    )}
                                  </div>
                                  <div className="mt-1 flex flex-wrap items-center gap-1 text-[9.5px] font-bold text-[var(--wf-ink-muted)]">
                                    <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-[var(--wf-seg-bg)] px-1.5 py-0.5 text-[8.5px] font-black leading-none text-[var(--wf-ink)]">
                                      <Shield className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                                      {card.nameZh}
                                    </span>
                                    <span className="rounded bg-[var(--wf-seg-bg)] px-1 py-0.5 text-[8.5px] font-black leading-none text-[var(--wf-ink-muted)]">
                                      {entry.battleFormat === 'DOUBLES' ? '双打' : '单打'}
                                    </span>
                                    {entry.campaignId !== 'standard' && (
                                      <span className="rounded bg-[#0284c7]/15 px-1 py-0.5 text-[8.5px] font-black leading-none text-[#0369a1] dark:text-sky-300">
                                        {getCampaignById(entry.campaignId).nameZh}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>
                              <div className="shrink-0 text-right">
                                <div className="font-pixel-num text-sm font-black text-[#b45309] dark:text-[#fbbf24]">
                                  {entry.bestStreak}连胜
                                </div>
                                <div className="font-pixel-num text-[9.5px] font-bold text-[var(--wf-ink-muted)]">
                                  {Number(entry.score ?? 0).toLocaleString()}
                                </div>
                              </div>
                            </div>
                            <div className="mt-1.5">
                              {renderSpriteStrip(entry.partySpeciesIds, `vl-${entry.id}`, entry.partyShinyFlags)}
                            </div>
                            {isSelf && entry.seed && renderSeedBar(`vl-${entry.id}`, entry.seed, shareText)}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Tab 3: HALL_OF_FAME */}
              {boardTab === 'HALL_OF_FAME' && (
                <div>
                  {hofChampions.length === 0 ? (
                    <WfEmptyState>暂无近期通关殿堂记录</WfEmptyState>
                  ) : (
                    <div className="space-y-2">
                      {hofChampions.slice(0, 30).map((champ) => {
                        const isSelf = Boolean(profile?.id && champ.profileId === profile.id);
                        const card = getCharacterCardById(champ.equippedCardId);
                        const titleDef = getTitleById(champ.equippedTitleId);
                        const dateTag = formatShortDate(champ.clearedAt);
                        const shareText = buildRunShareText({
                          difficulty: champ.difficulty,
                          battleFormat: champ.battleFormat,
                          campaignId: champ.campaignId,
                          victory: true,
                          score: champ.score,
                          streak: champ.bestStreak,
                          partySpeciesIds: champ.partySpeciesIds,
                          seed: champ.seed,
                        });
                        return (
                          <div
                            key={champ.id}
                            className={`rounded-xl border p-2 text-xs ${
                              isSelf
                                ? 'border-[color:var(--skin-accent)] bg-[color:var(--skin-accent)]/5'
                                : 'border-[var(--wf-border-card)] bg-[var(--wf-bg-panel)]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex min-w-0 items-center gap-2">
                                <FramedTrainerAvatar
                                  sprite={champ.trainerSprite || card.trainerSprite}
                                  alt={champ.nickname}
                                  frameId={champ.equippedFrameId}
                                  size="sm"
                                />
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1">
                                    <span className="truncate font-black text-[var(--wf-ink)]">
                                      {champ.nickname}
                                    </span>
                                    {typeof champ.trainerRank === 'number' && (
                                      <span className="font-pixel-num inline-flex shrink-0 items-center rounded bg-[color:var(--skin-accent)]/15 px-1.5 py-0.5 text-[8.5px] font-black leading-none text-[color:var(--skin-accent-ink)] dark:text-[color:var(--skin-accent-light)]">
                                        RANK {champ.trainerRank}
                                      </span>
                                    )}
                                    {titleDef && (
                                      <span
                                        className={`inline-flex shrink-0 items-center rounded-full px-1.5 py-0.5 text-[8.5px] font-black leading-none ${
                                          RARITY_STYLE_MAP[titleDef.rarity].pillClass
                                        }`}
                                      >
                                        {titleDef.nameZh}
                                      </span>
                                    )}
                                    {isSelf && (
                                      <span className="rounded bg-[color:var(--skin-accent)]/20 px-1 text-[9px] font-black text-[color:var(--skin-accent-ink)] dark:text-[color:var(--skin-accent-light)]">
                                        我
                                      </span>
                                    )}
                                  </div>
                                  <div className="mt-1 flex flex-wrap items-center gap-1 text-[9.5px] font-bold text-[var(--wf-ink-muted)]">
                                    <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-[var(--wf-seg-bg)] px-1.5 py-0.5 text-[8.5px] font-black leading-none text-[var(--wf-ink)]">
                                      <Shield className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                                      {card.nameZh}
                                    </span>
                                    <span>
                                      {champ.battleFormat === 'DOUBLES' ? '双打' : '单打'}
                                      {champ.campaignId !== 'standard'
                                        ? ` · ${getCampaignById(champ.campaignId).nameZh}`
                                        : ''}
                                      {` · ${Number(champ.score ?? 0).toLocaleString()}分`}
                                    </span>
                                  </div>
                                </div>
                              </div>
                              <div className="flex shrink-0 flex-col items-end gap-0.5 text-right">
                                {dateTag && (
                                  <span className="font-pixel-num text-[10px] font-bold text-[var(--wf-ink-muted)]">
                                    {dateTag} 通关
                                  </span>
                                )}
                                {champ.bestStreak > 0 && (
                                  <span className="font-pixel-num rounded-full bg-[#f59e0b]/15 px-1.5 py-0.5 text-[9.5px] font-black text-[#b45309] dark:text-[#fbbf24]">
                                    {champ.bestStreak}连胜
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className="mt-1.5 grid grid-cols-6 gap-1">
                              {champ.partySpeciesIds.slice(0, 6).map((sp, sIdx) => (
                                <div
                                  key={`${champ.id}-${sp}-${sIdx}`}
                                  className="flex h-8 items-center justify-center"
                                >
                                  <PokemonSprite
                                    speciesId={sp}
                                    dexNum={getDexSpeciesById(sp)?.num || undefined}
                                    shiny={Boolean(champ.partyShinyFlags?.[sIdx])}
                                    variant="sky-gen9"
                                    className="h-7 w-7 object-contain"
                                  />
                                </div>
                              ))}
                            </div>
                            {isSelf && champ.seed && renderSeedBar(`hof-${champ.id}`, champ.seed, shareText)}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Tab 4: ADVENTURE */}
              {boardTab === 'ADVENTURE' && (
                <div>
                  {leaderboard.length === 0 ? (
                    <WfEmptyState>暂无总分记录</WfEmptyState>
                  ) : (
                    <div className="space-y-2">
                      {leaderboard.slice(0, 20).map((entry, idx) => {
                        const isSelf = Boolean(profile?.id && entry.profileId === profile.id);
                        const card = getCharacterCardById(entry.equippedCardId);
                        const titleDef = getTitleById(entry.equippedTitleId);
                        const shareText = buildRunShareText({
                          difficulty: entry.difficulty ?? boardDiff,
                          battleFormat: entry.battleFormat,
                          campaignId: entry.campaignId,
                          victory: entry.victory,
                          score: entry.score,
                          partySpeciesIds: entry.partySpeciesIds,
                          seed: entry.seed,
                        });
                        return (
                          <div
                            key={entry.id}
                            className={`rounded-xl border p-2 text-xs ${
                              isSelf
                                ? 'border-[color:var(--skin-accent)] bg-[color:var(--skin-accent)]/5'
                                : 'border-[var(--wf-border-card)] bg-[var(--wf-bg-panel)]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex min-w-0 items-center gap-2">
                                <RankBadge rank={idx + 1} />
                                <FramedTrainerAvatar
                                  sprite={entry.trainerSprite || card.trainerSprite}
                                  alt={entry.nickname}
                                  frameId={entry.equippedFrameId}
                                  size="sm"
                                />
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1">
                                    <span className="inline-flex min-w-0 items-center gap-1 font-black text-[var(--wf-ink)]">
                                      <span className="truncate">{entry.nickname}</span>
                                      {entry.victory && (
                                        <Crown className="h-3 w-3 shrink-0 text-[#f59e0b] dark:text-amber-400" aria-label="通关" />
                                      )}
                                    </span>
                                    {typeof entry.trainerRank === 'number' && (
                                      <span className="font-pixel-num inline-flex shrink-0 items-center rounded bg-[color:var(--skin-accent)]/15 px-1.5 py-0.5 text-[8.5px] font-black leading-none text-[color:var(--skin-accent-ink)] dark:text-[color:var(--skin-accent-light)]">
                                        RANK {entry.trainerRank}
                                      </span>
                                    )}
                                    {titleDef && (
                                      <span
                                        className={`inline-flex shrink-0 items-center rounded-full px-1.5 py-0.5 text-[8.5px] font-black leading-none ${
                                          RARITY_STYLE_MAP[titleDef.rarity].pillClass
                                        }`}
                                      >
                                        {titleDef.nameZh}
                                      </span>
                                    )}
                                    {isSelf && (
                                      <span className="rounded bg-[color:var(--skin-accent)]/20 px-1 text-[9px] font-black text-[color:var(--skin-accent-ink)] dark:text-[color:var(--skin-accent-light)]">
                                        我
                                      </span>
                                    )}
                                  </div>
                                  <div className="mt-1 flex flex-wrap items-center gap-1 text-[9.5px] font-bold text-[var(--wf-ink-muted)]">
                                    <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-[var(--wf-seg-bg)] px-1.5 py-0.5 text-[8.5px] font-black leading-none text-[var(--wf-ink)]">
                                      <Shield className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                                      {card.nameZh}
                                    </span>
                                    <span className="rounded bg-[var(--wf-seg-bg)] px-1 py-0.5 text-[8.5px] font-black leading-none text-[var(--wf-ink-muted)]">
                                      {entry.battleFormat === 'DOUBLES' ? '双打' : '单打'}
                                    </span>
                                    {entry.campaignId !== 'standard' && (
                                      <span className="rounded bg-[#0284c7]/15 px-1 py-0.5 text-[8.5px] font-black leading-none text-[#0369a1] dark:text-sky-300">
                                        {getCampaignById(entry.campaignId).nameZh}
                                      </span>
                                    )}
                                    <span>
                                      {entry.badges}徽章·{entry.battlesWon}胜
                                    </span>
                                  </div>
                                </div>
                              </div>
                              <span className="font-pixel-num shrink-0 text-sm font-black text-[color:var(--skin-accent-strong)]">
                                {Number(entry.score ?? 0).toLocaleString()}
                              </span>
                            </div>
                            <div className="mt-1.5">
                              {renderSpriteStrip(entry.partySpeciesIds, `adv-${entry.id}`, entry.partyShinyFlags)}
                            </div>
                            {isSelf && entry.seed && renderSeedBar(`adv-${entry.id}`, entry.seed, shareText)}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </section>
    </div>
  );
}
