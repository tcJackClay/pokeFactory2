import { useEffect, useMemo, useRef, useState } from 'react';
import { getSpeciesZh } from '@rogue/assets/client';
import { getDexSpeciesById, getSpeciesLineageIds, isLegendaryOrMythicalSpecies } from '@rogue/battle-adapter/dex';
import {
  ACHIEVEMENTS_CATALOG,
  MASTERY_ACHIEVEMENTS_CATALOG,
  computeQuestRewards,
  getAchievementProgress,
  getCardFrameById,
  getCharacterCardById,
  getGimmickConsumableMeta,
  getHeldItemZh,
  getTitleById,
  isChristmasEventActive,
  RARITY_STYLE_MAP,
} from '@rogue/core';
import type { PlayerProfile, QuestCategory, QuestDefinition } from '@rogue/shared';
import { CheckCircle2, Crown, Flame, Gift, IdCard, ShoppingBag, Sparkles } from 'lucide-react';
import { PokemonSprite } from '../components/PokemonSprite';
import { NoticeBar, WfEmptyState, WfSearchInput, WfSegment } from '../components/WfUi';
import { apiFetch } from '../utils/basePath';

const CATEGORY_TABS: Array<{ id: 'ALL' | QuestCategory; label: string }> = [
  { id: 'ALL', label: '全部' },
  { id: 'ADVENTURE', label: '冒险' },
  { id: 'CHALLENGE', label: '挑战' },
  { id: 'HALL_OF_FAME', label: '殿堂' },
  { id: 'COLLECTION', label: '收藏' },
  { id: 'MASTERY', label: '精通' },
];

const CATEGORY_LABEL_ZH: Record<QuestCategory, string> = {
  ADVENTURE: '冒险征程',
  CHALLENGE: '极限挑战',
  HALL_OF_FAME: '冠军连战',
  COLLECTION: '原野收藏',
  MASTERY: '名人堂精通',
};

const MASTERY_PAGE_SIZE = 48;

function getShopUnlockLabelZh(itemId: string): string {
  return getGimmickConsumableMeta(itemId)?.nameZh ?? getHeldItemZh(itemId);
}

function summarizeShopUnlockLabels(questId: string, shopItemIds: string[]): string[] {
  if (shopItemIds.length === 0) return [];
  if (questId === 'mastery_arceus' && shopItemIds.length >= 10) {
    return [`全${shopItemIds.length}属性石板`];
  }
  if (questId === 'mastery_typenull' && shopItemIds.length >= 10) {
    return [`全${shopItemIds.length}属性存储碟`];
  }
  return shopItemIds.map(getShopUnlockLabelZh);
}

interface AchievementsPageProps {
  profile: PlayerProfile | null;
  onProfileUpdated: (profile: PlayerProfile) => void;
}

export function AchievementsPage({ profile, onProfileUpdated }: AchievementsPageProps) {
  const [category, setCategory] = useState<'ALL' | QuestCategory>('ALL');
  const [query, setQuery] = useState('');
  const [onlyCompleted, setOnlyCompleted] = useState(false);
  const [items, setItems] = useState<QuestDefinition[]>(ACHIEVEMENTS_CATALOG);
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [expandedQuestIds, setExpandedQuestIds] = useState<Record<string, boolean>>({});
  const [visibleMasteryCount, setVisibleMasteryCount] = useState(MASTERY_PAGE_SIZE);
  const toggleQuestExpand = (id: string) => {
    setExpandedQuestIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };
  const [claimingAll, setClaimingAll] = useState(false);
  const [toast, setToast] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const isMasteryTab = category === 'MASTERY';

  const showToast = (tone: 'success' | 'error', text: string, ms = 3600) => {
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    setToast({ tone, text });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, ms);
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    setVisibleMasteryCount(MASTERY_PAGE_SIZE);
  }, [category, query, onlyCompleted]);

  useEffect(() => {
    let active = true;
    const kw = query.trim().toLowerCase();
    const applyLocal = () => {
      const source =
        category === 'MASTERY'
          ? MASTERY_ACHIEVEMENTS_CATALOG
          : category === 'ALL'
            ? ACHIEVEMENTS_CATALOG
            : ACHIEVEMENTS_CATALOG.filter((q) => q.category === category);
      setItems(
        source.filter((q) => {
          if (!kw) return true;
          const titleZh = q.rewardTitleId ? getTitleById(q.rewardTitleId)?.nameZh.toLowerCase() ?? '' : '';
          const frameZh = q.rewardFrameId ? getCardFrameById(q.rewardFrameId).nameZh.toLowerCase() : '';
          const cardZh = q.rewardCardId ? getCharacterCardById(q.rewardCardId).nameZh.toLowerCase() : '';
          const shopMatch = (q.rewardShopItemIds ?? []).some(
            (id) => getShopUnlockLabelZh(id).toLowerCase().includes(kw) || id.toLowerCase().includes(kw)
          );
          const gmaxMatch =
            (q.rewardGmaxSpeciesIds?.length ?? 0) > 0 &&
            ('超极巨'.includes(kw) || 'gmax'.includes(kw));
          return (
            q.name.toLowerCase().includes(kw) ||
            q.nameZh.toLowerCase().includes(kw) ||
            q.descriptionZh.toLowerCase().includes(kw) ||
            (q.masterySpeciesId?.toLowerCase().includes(kw) ?? false) ||
            (titleZh.length > 0 && titleZh.includes(kw)) ||
            (frameZh.length > 0 && frameZh.includes(kw)) ||
            (cardZh.length > 0 && cardZh.includes(kw)) ||
            shopMatch ||
            gmaxMatch
          );
        })
      );
    };
    applyLocal();
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams();
      if (category !== 'ALL') params.set('category', category);
      if (query.trim()) params.set('q', query.trim());
      apiFetch(`/api/achievements?${params.toString()}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (active && data?.items) {
            setItems(data.items as QuestDefinition[]);
          }
        })
        .catch(() => {
          // Local catalog fallback already applied synchronously
        });
    }, 260);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [category, query]);

  const visibleStandardCatalog = useMemo(() => {
    const seasonalOpen = isChristmasEventActive();
    const earnedSet = new Set([...(profile?.completedQuests ?? []), ...(profile?.claimedQuests ?? [])]);
    return ACHIEVEMENTS_CATALOG.filter(
      (q) => !q.flags.includes('SEASONAL_EVENT') || seasonalOpen || earnedSet.has(q.id)
    );
  }, [profile?.completedQuests, profile?.claimedQuests]);

  const standardValidIdSet = useMemo(
    () => new Set(visibleStandardCatalog.map((q) => q.id)),
    [visibleStandardCatalog]
  );
  const masteryValidIdSet = useMemo(() => new Set(MASTERY_ACHIEVEMENTS_CATALOG.map((q) => q.id)), []);
  const allValidIdSet = useMemo(
    () => new Set([...standardValidIdSet, ...masteryValidIdSet]),
    [standardValidIdSet, masteryValidIdSet]
  );

  const completedSet = useMemo(
    () => new Set((profile?.completedQuests ?? []).filter((id) => allValidIdSet.has(id))),
    [profile?.completedQuests, allValidIdSet]
  );
  const claimedSet = useMemo(
    () => new Set((profile?.claimedQuests ?? []).filter((id) => allValidIdSet.has(id))),
    [profile?.claimedQuests, allValidIdSet]
  );

  const standardCompletedCount = useMemo(
    () => visibleStandardCatalog.reduce((n, q) => n + (completedSet.has(q.id) ? 1 : 0), 0),
    [visibleStandardCatalog, completedSet]
  );
  const masteryCompletedCount = useMemo(
    () => MASTERY_ACHIEVEMENTS_CATALOG.reduce((n, q) => n + (completedSet.has(q.id) ? 1 : 0), 0),
    [completedSet]
  );

  const sortedItems = useMemo(() => {
    const visibleItems = items.filter((q) => allValidIdSet.has(q.id));
    const filtered = onlyCompleted ? visibleItems.filter((q) => completedSet.has(q.id)) : visibleItems;
    return [...filtered].sort((a, b) => {
      const aScore = completedSet.has(a.id) && !claimedSet.has(a.id) ? 3 : completedSet.has(a.id) ? 1 : 2;
      const bScore = completedSet.has(b.id) && !claimedSet.has(b.id) ? 3 : completedSet.has(b.id) ? 1 : 2;
      return bScore - aScore;
    });
  }, [items, allValidIdSet, onlyCompleted, completedSet, claimedSet]);

  const displayedItems = useMemo(() => {
    if (!isMasteryTab || query.trim()) return sortedItems;
    return sortedItems.slice(0, visibleMasteryCount);
  }, [isMasteryTab, query, sortedItems, visibleMasteryCount]);

  const handleClaim = async (questId: string) => {
    if (!profile) return;
    setClaimingId(questId);
    try {
      const res = await apiFetch('/api/achievements/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profileId: profile.id, questId }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          profile: PlayerProfile;
          rewardMoney: number;
          rewardSupplies: number;
          unlockedTitleId?: string | null;
          unlockedFrameId?: string | null;
          unlockedCardId?: string | null;
          unlockedShopItems?: string[];
          unlockedGmaxSpeciesIds?: string[];
        };
        onProfileUpdated(data.profile);
        const extras: string[] = [];
        if (data.unlockedTitleId) {
          const t = getTitleById(data.unlockedTitleId);
          if (t) extras.push(`称号「${t.nameZh}」`);
        }
        if (data.unlockedFrameId) {
          const f = getCardFrameById(data.unlockedFrameId);
          extras.push(`头像框「${f.nameZh}」`);
        }
        if (data.unlockedCardId) {
          const c = getCharacterCardById(data.unlockedCardId);
          extras.push(`角色卡「${c.nameZh}」`);
        }
        if (data.unlockedShopItems && data.unlockedShopItems.length > 0) {
          if (data.unlockedShopItems.length > 4) {
            extras.push(`商店上架 ${data.unlockedShopItems.length} 项专属道具`);
          } else {
            const names = data.unlockedShopItems.map((id) => `「${getShopUnlockLabelZh(id)}」`).join('、');
            extras.push(`商店上架 ${names}`);
          }
        }
        if (data.unlockedGmaxSpeciesIds && data.unlockedGmaxSpeciesIds.length > 0) {
          const names = data.unlockedGmaxSpeciesIds.map((id) => `「${getSpeciesZh(id, id)}」`).join('、');
          extras.push(`超极巨化 ${names}`);
        }
        const msg = `领取成功：+₽${data.rewardMoney.toLocaleString()}${
          data.rewardSupplies > 0 ? ` · ◈+${data.rewardSupplies}` : ''
        }${extras.length > 0 ? ` · 解锁 ${extras.join('、')}` : ''}`;
        showToast('success', msg, 3600);
      } else {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        showToast('error', errData.error ?? '领取失败，请稍后重试');
      }
    } catch {
      showToast('error', '网络异常，领取失败，请重试');
    } finally {
      setClaimingId(null);
    }
  };

  const handleClaimAll = async () => {
    if (!profile || claimingAll) return;
    setClaimingAll(true);
    const scope: 'STANDARD' | 'MASTERY' = isMasteryTab ? 'MASTERY' : 'STANDARD';
    const targetValidSet = isMasteryTab ? masteryValidIdSet : standardValidIdSet;
    const expectedIds = [...completedSet].filter((id) => targetValidSet.has(id) && !claimedSet.has(id)).sort();
    try {
      const res = await apiFetch('/api/achievements/claim-all', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profileId: profile.id,
          scope,
          actionExpected: { questIds: expectedIds },
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          profile: PlayerProfile;
          claimedIds: string[];
          totalMoney: number;
          totalSupplies: number;
          unlockedTitles: string[];
          unlockedFrames: string[];
          unlockedCards: string[];
          unlockedShopItems?: string[];
          unlockedGmaxSpeciesIds?: string[];
        };
        onProfileUpdated(data.profile);
        const unlockedTotal =
          data.unlockedTitles.length +
          data.unlockedFrames.length +
          data.unlockedCards.length;
        const shopCount = data.unlockedShopItems?.length ?? 0;
        const gmaxCount = data.unlockedGmaxSpeciesIds?.length ?? 0;
        const parts: string[] = [`+₽${data.totalMoney.toLocaleString()}`];
        if (data.totalSupplies > 0) parts.push(`◈+${data.totalSupplies}`);
        if (unlockedTotal > 0) parts.push(`解锁 ${unlockedTotal} 项装扮/角色卡`);
        if (shopCount > 0) parts.push(`商店上架 ${shopCount} 项道具`);
        if (gmaxCount > 0) parts.push(`超极巨化 ${gmaxCount} 项`);
        showToast('success', `已一键领取 ${data.claimedIds.length} 项：${parts.join(' · ')}`, 4000);
      } else {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        showToast('error', errData.error ?? '一键领取失败，请稍后重试');
      }
    } catch {
      showToast('error', '网络异常，一键领取失败，请重试');
    } finally {
      setClaimingAll(false);
    }
  };

  const claimableByCategory = useMemo(() => {
    const counts: Record<string, number> = { ALL: 0, MASTERY: 0 };
    for (const q of visibleStandardCatalog) {
      if (completedSet.has(q.id) && !claimedSet.has(q.id)) {
        counts.ALL += 1;
        counts[q.category] = (counts[q.category] ?? 0) + 1;
      }
    }
    for (const q of MASTERY_ACHIEVEMENTS_CATALOG) {
      if (completedSet.has(q.id) && !claimedSet.has(q.id)) {
        counts.MASTERY += 1;
      }
    }
    return counts;
  }, [visibleStandardCatalog, completedSet, claimedSet]);

  const activeClaimableCount = isMasteryTab ? claimableByCategory.MASTERY : claimableByCategory.ALL;
  const headerCompleted = isMasteryTab ? masteryCompletedCount : standardCompletedCount;
  const headerTotal = isMasteryTab ? MASTERY_ACHIEVEMENTS_CATALOG.length : visibleStandardCatalog.length;
  const progressPct = headerTotal > 0 ? Math.round((headerCompleted / headerTotal) * 100) : 0;

  return (
    <div className="px-3 pb-5 pt-2.5 text-[var(--wf-ink)]">
      {toast && (
        <div className="pointer-events-none sticky top-2 z-30 h-0 overflow-visible">
          <NoticeBar tone={toast.tone} variant="floating" onDismiss={() => setToast(null)}>
            {toast.text}
          </NoticeBar>
        </div>
      )}

      <div className="flex flex-col gap-2.5">
        <div className="wf-panel space-y-2 p-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span className="text-sm font-black text-[var(--wf-ink)]">
                {isMasteryTab ? '名人堂精通' : '冒险成就'}
              </span>
              <span className="font-pixel-num text-[11px] font-black text-[color:var(--skin-accent-strong)]">
                {headerCompleted}/{headerTotal}
              </span>
            </div>
            {activeClaimableCount > 0 ? (
              <button
                type="button"
                disabled={claimingAll}
                onClick={() => void handleClaimAll()}
                className="wf-btn wf-btn-gold h-8 gap-1 !rounded-full px-2.5 text-[10.5px] font-black shadow-sm"
              >
                <Gift className="h-3 w-3" />
                {claimingAll ? '领取中…' : `一键全领 ${activeClaimableCount}`}
              </button>
            ) : (
              <span className="wf-pill font-pixel-num px-2 py-0.5 text-[10px] font-black text-[color:var(--skin-accent-strong)]">
                {progressPct}%
              </span>
            )}
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--wf-seg-bg)]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[color:var(--skin-accent)] to-[#f59e0b] transition-[width] duration-500"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <WfSegment
            size="sm"
            className="[&>button]:gap-0.5 [&>button]:px-1"
            value={category}
            onChange={setCategory}
            options={CATEGORY_TABS.map((t) => ({
              id: t.id,
              label: t.label,
              badge: t.id !== 'ALL' && claimableByCategory[t.id] ? claimableByCategory[t.id] : undefined,
              activeTone:
                t.id === 'CHALLENGE' || t.id === 'HALL_OF_FAME' || t.id === 'MASTERY' ? 'gold' : 'cyan',
            }))}
          />

          <div className="flex items-center gap-2">
            <WfSearchInput
              value={query}
              onChange={setQuery}
              placeholder={isMasteryTab ? '搜索宝可梦或奖励道具...' : '搜索成就或称号...'}
              className="flex-1"
            />
            <button
              type="button"
              onClick={() => setOnlyCompleted((v) => !v)}
              className={`wf-btn h-9 shrink-0 !rounded-lg px-2.5 text-[10.5px] ${
                onlyCompleted ? 'wf-btn-gold' : 'wf-btn-slate'
              }`}
            >
              仅已达成
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          {sortedItems.length === 0 ? (
            <div className="wf-panel flex flex-col items-center gap-2.5 py-6 text-center">
              <WfEmptyState size="sm">
                {query.trim()
                  ? `未找到匹配「${query.trim()}」的${isMasteryTab ? '精通成就' : '成就'}`
                  : onlyCompleted
                    ? `暂无已达成${isMasteryTab ? '精通成就' : '成就'}`
                    : `暂无${isMasteryTab ? '精通成就' : '成就'}`}
              </WfEmptyState>
              {(query.trim() || onlyCompleted || category !== 'ALL') && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setOnlyCompleted(false);
                    if (!isMasteryTab) setCategory('ALL');
                  }}
                  className="wf-btn wf-btn-slate h-8 px-4 text-xs"
                >
                  重置筛选
                </button>
              )}
            </div>
          ) : (
            <>
              {displayedItems.map((quest) => {
                const isCompleted = completedSet.has(quest.id);
                const isClaimed = claimedSet.has(quest.id);
                const isClaimable = isCompleted && !isClaimed;
                const isExpanded = Boolean(expandedQuestIds[quest.id]);
                const isMasteryQuest = quest.category === 'MASTERY';
                const rewards = computeQuestRewards(quest);
                const prog = isMasteryQuest
                  ? { current: isCompleted ? 1 : 0, target: 1, ratio: isCompleted ? 1 : 0 }
                  : getAchievementProgress(quest.id, profile, null, {
                      isLegendarySpecies: isLegendaryOrMythicalSpecies,
                      getSpeciesLineageIds,
                    });
                const showProgressBar = prog.target > 1;
                const titleDef = rewards.titleId ? getTitleById(rewards.titleId) : null;
                const frameDef = rewards.frameId ? getCardFrameById(rewards.frameId) : null;
                const cardDef = rewards.cardId ? getCharacterCardById(rewards.cardId) : null;
                const shopItemLabels = summarizeShopUnlockLabels(quest.id, rewards.shopItemIds);
                const gmaxLabels = rewards.gmaxSpeciesIds.map((spId) => getSpeciesZh(spId, spId));
                const rarityStyle = RARITY_STYLE_MAP[quest.rarity ?? 'common'];
                const masteryDexNum =
                  quest.masteryDexNum ??
                  (quest.masterySpeciesId ? getDexSpeciesById(quest.masterySpeciesId)?.num : undefined);

                if (isClaimable) {
                  return (
                    <div
                      key={quest.id}
                      className="wf-panel !border-[#ff9421] px-3 py-2 ring-1 ring-[#ff9421]/30"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => toggleQuestExpand(quest.id)}
                          aria-expanded={isExpanded}
                          className="flex min-w-0 flex-1 items-center gap-2 text-left"
                        >
                          {isMasteryQuest && quest.masterySpeciesId && (
                            <PokemonSprite
                              speciesId={quest.masterySpeciesId}
                              dexNum={masteryDexNum || undefined}
                              variant="sky-gen9"
                              className="h-9 w-9 shrink-0 object-contain"
                            />
                          )}
                          <div className="flex min-w-0 flex-1 flex-col">
                            <div className="flex min-w-0 items-center gap-1.5">
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[color:var(--skin-accent-strong)]" />
                              <span className="truncate text-[12.5px] font-black text-[var(--wf-ink)]">
                                {quest.nameZh}
                              </span>
                              <span className={`shrink-0 rounded-full px-1.5 py-0.5 text-[8.5px] font-black ${rarityStyle.pillClass}`}>
                                {rarityStyle.labelZh}
                              </span>
                            </div>
                            <div
                              className={`mt-0.5 flex flex-wrap items-center gap-1.5 text-[10.5px] ${
                                isMasteryQuest ? '' : 'pl-5'
                              }`}
                            >
                              {rewards.money > 0 && (
                                <span className="font-pixel-num font-black text-[#c25e00] dark:text-[#fbbf24]">
                                  ₽{rewards.money.toLocaleString()}
                                </span>
                              )}
                              {rewards.supplies > 0 && (
                                <span className="font-pixel-num font-black text-[color:var(--skin-accent-strong)]">
                                  ◈+{rewards.supplies}
                                </span>
                              )}
                              {titleDef && (
                                <span className="font-black text-[#b45309] dark:text-[#fbbf24]">
                                  称号·{titleDef.nameZh}
                                </span>
                              )}
                              {frameDef && (
                                <span className="font-black text-[#b45309] dark:text-[#fbbf24]">
                                  头像框·{frameDef.nameZh}
                                </span>
                              )}
                              {cardDef && (
                                <span className="font-black text-[#0369a1] dark:text-sky-300">
                                  角色卡·{cardDef.nameZh}
                                </span>
                              )}
                              {shopItemLabels.map((label) => (
                                <span key={label} className="font-black text-[#047857] dark:text-emerald-300">
                                  商店·{label}
                                </span>
                              ))}
                              {gmaxLabels.map((label) => (
                                <span key={label} className="font-black text-[#be123c] dark:text-rose-300">
                                  超极巨·{label}
                                </span>
                              ))}
                            </div>
                          </div>
                        </button>
                        <button
                          type="button"
                          disabled={claimingId === quest.id}
                          onClick={() => handleClaim(quest.id)}
                          className="wf-btn wf-btn-gold h-8 shrink-0 gap-1 px-3 text-xs"
                        >
                          <Gift className="h-3.5 w-3.5" />
                          {claimingId === quest.id ? '领取中…' : '领取'}
                        </button>
                      </div>
                      {isExpanded && (
                        <p className="mt-1.5 border-t border-[var(--wf-border-card)] pt-1.5 text-[11px] font-medium leading-relaxed text-[var(--wf-ink-muted)]">
                          {quest.descriptionZh}
                        </p>
                      )}
                    </div>
                  );
                }

                if (isClaimed) {
                  return (
                    <div
                      key={quest.id}
                      className="wf-panel !border-[color:var(--skin-accent)]/45 px-3 py-2 opacity-75"
                    >
                      <button
                        type="button"
                        onClick={() => toggleQuestExpand(quest.id)}
                        aria-expanded={isExpanded}
                        className="flex w-full items-center justify-between gap-2 text-left"
                      >
                        <span className="flex min-w-0 items-center gap-1.5 text-[12px] font-black text-[var(--wf-ink)]">
                          {isMasteryQuest && quest.masterySpeciesId ? (
                            <PokemonSprite
                              speciesId={quest.masterySpeciesId}
                              dexNum={masteryDexNum || undefined}
                              variant="sky-gen9"
                              className="h-7 w-7 shrink-0 object-contain"
                            />
                          ) : (
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[color:var(--skin-accent-strong)]" />
                          )}
                          <span className="truncate">{quest.nameZh}</span>
                        </span>
                        <div className="flex shrink-0 items-center gap-1.5">
                          {isMasteryQuest ? (
                            shopItemLabels[0] ? (
                              <span className="max-w-[120px] truncate rounded-full bg-[#059669]/12 px-2 py-0.5 text-[9px] font-black text-[#047857] dark:text-emerald-300">
                                {shopItemLabels[0]}
                              </span>
                            ) : gmaxLabels[0] ? (
                              <span className="max-w-[120px] truncate rounded-full bg-[#e11d48]/12 px-2 py-0.5 text-[9px] font-black text-[#be123c] dark:text-rose-300">
                                超极巨·{gmaxLabels[0]}
                              </span>
                            ) : null
                          ) : (
                            category === 'ALL' && (
                              <span className="rounded-full bg-[var(--wf-seg-bg)] px-2 py-0.5 text-[9px] font-black text-[var(--wf-ink-muted)]">
                                {CATEGORY_LABEL_ZH[quest.category] ?? quest.category}
                              </span>
                            )
                          )}
                          <span className="rounded-full bg-[color:var(--skin-accent)]/15 px-2 py-0.5 text-[10px] font-black text-[var(--wf-mint-dark)]">
                            已领取
                          </span>
                        </div>
                      </button>
                      {isExpanded && (
                        <div className="mt-1.5 space-y-1 border-t border-[var(--wf-border-card)] pt-1.5 text-[11px] font-medium leading-relaxed text-[var(--wf-ink-muted)]">
                          <p>{quest.descriptionZh}</p>
                          {isMasteryQuest && (shopItemLabels.length > 0 || gmaxLabels.length > 0) && (
                            <div className="flex flex-wrap gap-1">
                              {shopItemLabels.map((label) => (
                                <span
                                  key={label}
                                  className="inline-flex items-center gap-0.5 rounded-full bg-[#059669]/15 px-2 py-0.5 text-[9.5px] font-black text-[#047857] dark:text-emerald-300"
                                >
                                  <ShoppingBag className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                                  <span>商店·{label}</span>
                                </span>
                              ))}
                              {gmaxLabels.map((label) => (
                                <span
                                  key={label}
                                  className="inline-flex items-center gap-0.5 rounded-full bg-[#e11d48]/15 px-2 py-0.5 text-[9.5px] font-black text-[#be123c] dark:text-rose-300"
                                >
                                  <Flame className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                                  <span>超极巨·{label}</span>
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                }

                if (isMasteryQuest) {
                  return (
                    <div key={quest.id} className="wf-panel px-3 py-2.5">
                      <button
                        type="button"
                        onClick={() => toggleQuestExpand(quest.id)}
                        aria-expanded={isExpanded}
                        className="flex w-full items-center gap-2.5 text-left"
                      >
                        {quest.masterySpeciesId && (
                          <PokemonSprite
                            speciesId={quest.masterySpeciesId}
                            dexNum={masteryDexNum || undefined}
                            variant="sky-gen9"
                            className="h-11 w-11 shrink-0 object-contain"
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-1.5">
                              {masteryDexNum && masteryDexNum < 9999 && (
                                <span className="font-pixel-num shrink-0 text-[10px] font-bold text-[var(--wf-ink-muted)]">
                                  #{String(masteryDexNum).padStart(3, '0')}
                                </span>
                              )}
                              <h3 className="truncate text-[13px] font-black text-[var(--wf-ink)]">
                                {quest.nameZh}
                              </h3>
                            </div>
                            <span className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-black ${rarityStyle.pillClass}`}>
                              {rarityStyle.labelZh}
                            </span>
                          </div>

                          <div className="mt-1.5 flex flex-wrap items-center gap-1">
                            {shopItemLabels.map((label) => (
                              <span
                                key={label}
                                className="inline-flex items-center gap-0.5 rounded-full bg-[#059669]/15 px-2 py-0.5 text-[9.5px] font-black text-[#047857] dark:text-emerald-300"
                              >
                                <ShoppingBag className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                                <span>商店·{label}</span>
                              </span>
                            ))}
                            {gmaxLabels.map((label) => (
                              <span
                                key={label}
                                className="inline-flex items-center gap-0.5 rounded-full bg-[#e11d48]/15 px-2 py-0.5 text-[9.5px] font-black text-[#be123c] dark:text-rose-300"
                              >
                                <Flame className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                                <span>超极巨·{label}</span>
                              </span>
                            ))}
                          </div>

                          <div className="mt-1.5 flex items-center justify-between gap-2">
                            <span className="font-pixel-num text-[11px] font-black text-[#c25e00] dark:text-[#fbbf24]">
                              ₽{rewards.money.toLocaleString()}
                            </span>
                            <span className="text-[10.5px] font-bold text-[var(--wf-ink-muted)]">未达成</span>
                          </div>
                        </div>
                      </button>
                      {isExpanded && (
                        <p className="mt-1.5 border-t border-[var(--wf-border-card)] pt-1.5 text-[11px] font-medium leading-relaxed text-[var(--wf-ink-muted)]">
                          {quest.descriptionZh}
                        </p>
                      )}
                    </div>
                  );
                }

                return (
                  <div key={quest.id} className="wf-panel p-3">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="flex min-w-0 items-center gap-1.5 text-[13px] font-black text-[var(--wf-ink)]">
                        <span className="truncate">{quest.nameZh}</span>
                      </h3>
                      <div className="flex shrink-0 items-center gap-1">
                        <span className={`rounded-full px-1.5 py-0.5 text-[9px] font-black ${rarityStyle.pillClass}`}>
                          {rarityStyle.labelZh}
                        </span>
                        {category === 'ALL' && (
                          <span className="rounded-full bg-[var(--wf-seg-bg)] px-2 py-0.5 text-[9.5px] font-black text-[var(--wf-ink-muted)]">
                            {CATEGORY_LABEL_ZH[quest.category] ?? quest.category}
                          </span>
                        )}
                      </div>
                    </div>

                    <p className="mt-1 text-[11.5px] font-medium leading-relaxed text-[var(--wf-ink-muted)]">
                      {quest.descriptionZh}
                    </p>

                    {/* Real-time Progress Bar for multi-step achievements */}
                    {showProgressBar && (
                      <div className="mt-2">
                        <div className="mb-1 flex items-center justify-between text-[10px] font-bold text-[var(--wf-ink-muted)]">
                          <span>达成进度</span>
                          <span className="font-pixel-num font-black text-[var(--wf-ink)]">
                            {prog.current.toLocaleString()} / {prog.target.toLocaleString()}
                            {prog.unitZh ? ` ${prog.unitZh}` : ''}
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--wf-seg-bg)]">
                          <div
                            className="h-full rounded-full bg-[#f59e0b] transition-[width] duration-300"
                            style={{ width: `${Math.round(prog.ratio * 100)}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {/* Prestige Cosmetic / Character Card / Hub Shop Unlock Previews */}
                    {(titleDef || frameDef || cardDef || shopItemLabels.length > 0) && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {titleDef && (
                          <span
                            className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[9.5px] font-black ${
                              RARITY_STYLE_MAP[titleDef.rarity].pillClass
                            }`}
                          >
                            <Crown className="h-2.5 w-2.5" />
                            称号·{titleDef.nameZh}
                          </span>
                        )}
                        {frameDef && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-[#f59e0b]/15 px-2 py-0.5 text-[9.5px] font-black text-[#b45309] dark:text-[#fbbf24]">
                            <Sparkles className="h-2.5 w-2.5" />
                            头像框·{frameDef.nameZh}
                          </span>
                        )}
                        {cardDef && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-[#0284c7]/15 px-2 py-0.5 text-[9.5px] font-black text-[#0369a1] dark:text-sky-300">
                            <IdCard className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                            <span>角色卡·{cardDef.nameZh}</span>
                          </span>
                        )}
                        {shopItemLabels.map((label) => (
                          <span
                            key={label}
                            className="inline-flex items-center gap-0.5 rounded-full bg-[#059669]/15 px-2 py-0.5 text-[9.5px] font-black text-[#047857] dark:text-emerald-300"
                          >
                            <ShoppingBag className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                            <span>商店·{label}</span>
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="mt-2 flex items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        {rewards.money > 0 && (
                          <span className="font-pixel-num text-[11px] font-black text-[#c25e00] dark:text-[#fbbf24]">
                            ₽{rewards.money.toLocaleString()}
                          </span>
                        )}
                        {rewards.supplies > 0 && (
                          <span className="font-pixel-num text-[11px] font-black text-[color:var(--skin-accent-strong)]">
                            ◈+{rewards.supplies}
                          </span>
                        )}
                      </div>
                      <span className="text-[10.5px] font-bold text-[var(--wf-ink-muted)]">未达成</span>
                    </div>
                  </div>
                );
              })}

              {isMasteryTab && !query.trim() && displayedItems.length < sortedItems.length && (
                <button
                  type="button"
                  onClick={() => setVisibleMasteryCount((c) => c + MASTERY_PAGE_SIZE)}
                  className="wf-btn wf-btn-slate h-9 w-full text-xs"
                >
                  加载更多 · 余 {sortedItems.length - displayedItems.length}
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
