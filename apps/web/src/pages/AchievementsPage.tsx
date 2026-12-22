import { useEffect, useMemo, useRef, useState } from 'react';
import { getSpeciesZh } from '@rogue/assets/client';
import { getDexSpeciesById, isLegendaryOrMythicalSpecies } from '@rogue/battle-adapter/dex';
import {
  ACHIEVEMENTS_CATALOG,
  computeQuestRewards,
  getAchievementProgress,
  getCardFrameById,
  getCharacterCardById,
  getGimmickConsumableMeta,
  getHeldItemZh,
  getTitleById,
  RARITY_STYLE_MAP,
} from '@rogue/core';
import type { PlayerProfile, QuestCategory, QuestDefinition } from '@rogue/shared';
import { CheckCircle2, Crown, Gift, IdCard, ShoppingBag, Sparkles } from 'lucide-react';
import { PokemonSprite } from '../components/PokemonSprite';
import { NoticeBar, WfEmptyState, WfSearchInput, WfSegment } from '../components/WfUi';
import { apiFetch } from '../utils/basePath';

const CATEGORY_TABS: Array<{ id: 'ALL' | QuestCategory; label: string }> = [
  { id: 'ALL', label: '全部' },
  { id: 'ADVENTURE', label: '冒险' },
  { id: 'CHALLENGE', label: '挑战' },
  { id: 'HALL_OF_FAME', label: '殿堂' },
  { id: 'COLLECTION', label: '收藏' },
];

const CATEGORY_LABEL_ZH: Record<QuestCategory, string> = {
  ADVENTURE: '冒险征程',
  CHALLENGE: '极限挑战',
  HALL_OF_FAME: '冠军连战',
  COLLECTION: '原野收藏',
};

function getShopUnlockLabelZh(itemId: string): string {
  return getGimmickConsumableMeta(itemId)?.nameZh ?? getHeldItemZh(itemId);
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
  const toggleQuestExpand = (id: string) => {
    setExpandedQuestIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };
  const [claimingAll, setClaimingAll] = useState(false);
  const [showAllMastered, setShowAllMastered] = useState(false);
  const [toast, setToast] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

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
    let active = true;
    const kw = query.trim().toLowerCase();
    const applyLocal = () => {
      setItems(
        ACHIEVEMENTS_CATALOG.filter((q) => {
          if (category !== 'ALL' && q.category !== category) return false;
          if (!kw) return true;
          const titleZh = q.rewardTitleId ? getTitleById(q.rewardTitleId)?.nameZh.toLowerCase() ?? '' : '';
          const frameZh = q.rewardFrameId ? getCardFrameById(q.rewardFrameId).nameZh.toLowerCase() : '';
          const cardZh = q.rewardCardId ? getCharacterCardById(q.rewardCardId).nameZh.toLowerCase() : '';
          return (
            q.name.toLowerCase().includes(kw) ||
            q.nameZh.toLowerCase().includes(kw) ||
            q.descriptionZh.toLowerCase().includes(kw) ||
            (titleZh.length > 0 && titleZh.includes(kw)) ||
            (frameZh.length > 0 && frameZh.includes(kw)) ||
            (cardZh.length > 0 && cardZh.includes(kw))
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

  const validIdSet = useMemo(() => new Set(ACHIEVEMENTS_CATALOG.map((q) => q.id)), []);
  const completedSet = useMemo(
    () => new Set((profile?.completedQuests ?? []).filter((id) => validIdSet.has(id))),
    [profile?.completedQuests, validIdSet]
  );
  const claimedSet = useMemo(
    () => new Set((profile?.claimedQuests ?? []).filter((id) => validIdSet.has(id))),
    [profile?.claimedQuests, validIdSet]
  );

  const sortedItems = useMemo(() => {
    const filtered = onlyCompleted ? items.filter((q) => completedSet.has(q.id)) : items;
    return [...filtered].sort((a, b) => {
      const aScore = completedSet.has(a.id) && !claimedSet.has(a.id) ? 3 : completedSet.has(a.id) ? 1 : 2;
      const bScore = completedSet.has(b.id) && !claimedSet.has(b.id) ? 3 : completedSet.has(b.id) ? 1 : 2;
      return bScore - aScore;
    });
  }, [items, onlyCompleted, completedSet, claimedSet]);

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
          const names = data.unlockedShopItems.map((id) => `「${getShopUnlockLabelZh(id)}」`).join('、');
          extras.push(`商店解锁 ${names}`);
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
    try {
      const res = await apiFetch('/api/achievements/claim-all', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profileId: profile.id,
          actionExpected: { questIds: [...completedSet].filter(id => !claimedSet.has(id)).sort() },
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
        };
        onProfileUpdated(data.profile);
        const unlockedTotal =
          data.unlockedTitles.length +
          data.unlockedFrames.length +
          data.unlockedCards.length;
        const shopCount = data.unlockedShopItems?.length ?? 0;
        showToast(
          'success',
          `已一键领取 ${data.claimedIds.length} 项：+₽${data.totalMoney.toLocaleString()} · ◈+${data.totalSupplies}${
            unlockedTotal > 0 ? ` · 解锁 ${unlockedTotal} 项装扮/角色卡` : ''
          }${shopCount > 0 ? ` · 商店上架 ${shopCount} 项道具` : ''}`,
          4000
        );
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
    const counts: Record<string, number> = { ALL: 0 };
    for (const q of ACHIEVEMENTS_CATALOG) {
      if (completedSet.has(q.id) && !claimedSet.has(q.id)) {
        counts.ALL += 1;
        counts[q.category] = (counts[q.category] ?? 0) + 1;
      }
    }
    return counts;
  }, [completedSet, claimedSet]);
  const claimableCount = claimableByCategory.ALL;
  const totalCount = ACHIEVEMENTS_CATALOG.length;
  const progressPct = totalCount > 0 ? Math.round((completedSet.size / totalCount) * 100) : 0;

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
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-sm font-black text-[var(--wf-ink)]">冒险成就</span>
            <span className="font-pixel-num text-[11px] font-black text-[color:var(--skin-accent-strong)]">
              {completedSet.size}/{totalCount}
            </span>
          </div>
          {claimableCount > 0 ? (
            <button
              type="button"
              disabled={claimingAll}
              onClick={() => void handleClaimAll()}
              className="wf-btn wf-btn-gold h-8 gap-1 !rounded-full px-2.5 text-[10.5px] font-black shadow-sm"
            >
              <Gift className="h-3 w-3" />
              {claimingAll ? '领取中…' : `一键全领 ${claimableCount}`}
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
          value={category}
          onChange={setCategory}
          options={CATEGORY_TABS.map((t) => ({
            id: t.id,
            label: t.label,
            badge: t.id !== 'ALL' && claimableByCategory[t.id] ? claimableByCategory[t.id] : undefined,
            activeTone: t.id === 'CHALLENGE' || t.id === 'HALL_OF_FAME' ? 'gold' : 'cyan',
          }))}
        />

        <div className="flex items-center gap-2">
          <WfSearchInput
            value={query}
            onChange={setQuery}
            placeholder="搜索成就或称号..."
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
        {(profile?.masteredSpeciesIds?.length ?? 0) > 0 && category === 'ALL' && !query.trim() && (
          <div className="wf-panel !border-[#ff9421]/65 p-3">
            <div className="flex items-center justify-between text-xs font-black text-[#c25e00] dark:text-[#fbbf24]">
              <span className="flex items-center gap-1.5">
                <Crown className="h-4 w-4" />
                名人堂精通墙
              </span>
              <span className="font-pixel-num">{profile?.masteredSpeciesIds?.length ?? 0} 种</span>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {(showAllMastered
                ? profile?.masteredSpeciesIds ?? []
                : (profile?.masteredSpeciesIds ?? []).slice(0, 24)
              ).map((spId) => (
                <div
                  key={spId}
                  className="flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-black text-[var(--wf-ink)]"
                >
                  <PokemonSprite
                    speciesId={spId}
                    dexNum={getDexSpeciesById(spId)?.num || undefined}
                    variant="gen5"
                    className="h-6 w-6 object-contain"
                  />
                  <span>{getSpeciesZh(spId, spId)}</span>
                </div>
              ))}
            </div>
            {(profile?.masteredSpeciesIds?.length ?? 0) > 24 && (
              <button
                type="button"
                onClick={() => setShowAllMastered((v) => !v)}
                className="mt-2 w-full rounded-lg bg-[var(--wf-seg-bg)] py-1 text-[10.5px] font-black text-[var(--wf-ink-muted)] transition hover:text-[var(--wf-ink)]"
              >
                {showAllMastered
                  ? '收起精通墙'
                  : `展开全部 ${(profile?.masteredSpeciesIds?.length ?? 0)} 种精通宝可梦`}
              </button>
            )}
          </div>
        )}

        {sortedItems.length === 0 ? (
          <div className="wf-panel flex flex-col items-center gap-2.5 py-6 text-center">
            <WfEmptyState size="sm">
              {query.trim()
                ? `未找到匹配「${query.trim()}」的成就`
                : onlyCompleted
                  ? '暂无已达成成就'
                  : '暂无成就'}
            </WfEmptyState>
            {(query.trim() || onlyCompleted || category !== 'ALL') && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setOnlyCompleted(false);
                  setCategory('ALL');
                }}
                className="wf-btn wf-btn-slate h-8 px-4 text-xs"
              >
                重置筛选
              </button>
            )}
          </div>
        ) : sortedItems.map((quest) => {
          const isCompleted = completedSet.has(quest.id);
          const isClaimed = claimedSet.has(quest.id);
          const isClaimable = isCompleted && !isClaimed;
          const isExpanded = Boolean(expandedQuestIds[quest.id]);
          const rewards = computeQuestRewards(quest);
          const prog = getAchievementProgress(quest.id, profile, null, {
            isLegendarySpecies: isLegendaryOrMythicalSpecies,
          });
          const showProgressBar = prog.target > 1;
          const titleDef = rewards.titleId ? getTitleById(rewards.titleId) : null;
          const frameDef = rewards.frameId ? getCardFrameById(rewards.frameId) : null;
          const cardDef = rewards.cardId ? getCharacterCardById(rewards.cardId) : null;
          const shopItemLabels = rewards.shopItemIds.map(getShopUnlockLabelZh);
          const rarityStyle = RARITY_STYLE_MAP[quest.rarity ?? 'common'];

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
                    className="flex min-w-0 flex-1 flex-col text-left"
                  >
                    <div className="flex min-w-0 items-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[color:var(--skin-accent-strong)]" />
                      <span className="truncate text-[12.5px] font-black text-[var(--wf-ink)]">
                        {quest.nameZh}
                      </span>
                      <span className={`shrink-0 rounded-full px-1.5 py-0.5 text-[8.5px] font-black ${rarityStyle.pillClass}`}>
                        {rarityStyle.labelZh}
                      </span>
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 pl-5 text-[10.5px]">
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
                      {titleDef && <span className="font-black text-[#b45309] dark:text-[#fbbf24]">称号·{titleDef.nameZh}</span>}
                      {frameDef && <span className="font-black text-[#b45309] dark:text-[#fbbf24]">头像框·{frameDef.nameZh}</span>}
                      {cardDef && <span className="font-black text-[#0369a1] dark:text-sky-300">角色卡·{cardDef.nameZh}</span>}
                      {shopItemLabels.map((label) => (
                        <span key={label} className="font-black text-[#047857] dark:text-emerald-300">商店·{label}</span>
                      ))}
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
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[color:var(--skin-accent-strong)]" />
                    <span className="truncate">{quest.nameZh}</span>
                  </span>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {category === 'ALL' && (
                      <span className="rounded-full bg-[var(--wf-seg-bg)] px-2 py-0.5 text-[9px] font-black text-[var(--wf-ink-muted)]">
                        {CATEGORY_LABEL_ZH[quest.category] ?? quest.category}
                      </span>
                    )}
                    <span className="rounded-full bg-[color:var(--skin-accent)]/15 px-2 py-0.5 text-[10px] font-black text-[var(--wf-mint-dark)]">
                      已领取
                    </span>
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
            <div
              key={quest.id}
              className="wf-panel p-3"
            >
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
      </div>
      </div>
    </div>
  );
}
