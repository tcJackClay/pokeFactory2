import { useEffect, useMemo, useState } from 'react';
import { getSpeciesZh, QUESTS } from '@rogue/assets';
import { computeQuestRewards } from '@rogue/core';
import type { PlayerProfile, QuestCategory, QuestDefinition } from '@rogue/shared';
import { CheckCircle2, Crown, Gift } from 'lucide-react';
import { PokemonSprite } from '../components/PokemonSprite';
import { WfBanner, WfSegment } from '../components/WfUi';

const CATEGORY_TABS: Array<{ id: 'ALL' | QuestCategory; label: string }> = [
  { id: 'ALL', label: '全部' },
  { id: 'MAIN', label: '主线任务' },
  { id: 'CHALLENGE', label: '挑战成就' },
  { id: 'MON_MASTERY', label: '宝可梦精通' },
];

const CATEGORY_LABEL_ZH: Record<QuestCategory, string> = {
  MAIN: '主线任务',
  CHALLENGE: '挑战成就',
  MON_MASTERY: '宝可梦精通',
};

interface AchievementsPageProps {
  profile: PlayerProfile | null;
  onProfileUpdated: (profile: PlayerProfile) => void;
}

export function AchievementsPage({ profile, onProfileUpdated }: AchievementsPageProps) {
  const [category, setCategory] = useState<'ALL' | QuestCategory>('ALL');
  const [query, setQuery] = useState('');
  const [onlyCompleted, setOnlyCompleted] = useState(false);
  const [items, setItems] = useState<QuestDefinition[]>(QUESTS);
  const [claimingId, setClaimingId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams();
    if (category !== 'ALL') params.set('category', category);
    if (query.trim()) params.set('q', query.trim());

    fetch(`/api/achievements?${params.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data?.items) {
          setItems(data.items as QuestDefinition[]);
        }
      })
      .catch(() => {
        if (!active) return;
        const kw = query.trim().toLowerCase();
        setItems(
          QUESTS.filter((q) => {
            if (category !== 'ALL' && q.category !== category) return false;
            if (!kw) return true;
            return (
              q.name.toLowerCase().includes(kw) ||
              q.nameZh.toLowerCase().includes(kw) ||
              q.descriptionZh.toLowerCase().includes(kw)
            );
          })
        );
      });

    return () => {
      active = false;
    };
  }, [category, query]);

  const completedSet = useMemo(() => new Set(profile?.completedQuests ?? []), [profile?.completedQuests]);
  const claimedSet = useMemo(() => new Set(profile?.claimedQuests ?? []), [profile?.claimedQuests]);

  const sortedItems = useMemo(() => {
    const filtered = onlyCompleted ? items.filter((q) => completedSet.has(q.id)) : items;
    return [...filtered].sort((a, b) => {
      const aClaimable = completedSet.has(a.id) && !claimedSet.has(a.id) ? 2 : completedSet.has(a.id) ? 1 : 0;
      const bClaimable = completedSet.has(b.id) && !claimedSet.has(b.id) ? 2 : completedSet.has(b.id) ? 1 : 0;
      return bClaimable - aClaimable;
    });
  }, [items, onlyCompleted, completedSet, claimedSet]);

  const handleClaim = async (questId: string) => {
    if (!profile) return;
    setClaimingId(questId);
    try {
      const res = await fetch('/api/achievements/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profileId: profile.id, questId }),
      });
      if (res.ok) {
        const data = (await res.json()) as { profile: PlayerProfile };
        onProfileUpdated(data.profile);
      }
    } finally {
      setClaimingId(null);
    }
  };

  const claimableCount = (profile?.completedQuests ?? []).filter((id) => !claimedSet.has(id)).length;
  const progressPct = QUESTS.length > 0 ? Math.round((completedSet.size / QUESTS.length) * 100) : 0;

  return (
    <div className="flex flex-col gap-2.5 px-3 pb-5 pt-2.5 text-[var(--wf-ink)]">
      <WfBanner
        title="冒险成就"
        subtitle={`${completedSet.size}/${QUESTS.length} (${progressPct}%)`}
        tone={claimableCount > 0 ? 'gold' : 'mint'}
        rightSlot={
          claimableCount > 0 ? (
            <span className="wf-pill font-pixel-num px-2.5 py-1 text-[10.5px] font-black text-[#e0760c]">
              🎁 {claimableCount} 待领
            </span>
          ) : (
            <span className="wf-pill font-pixel-num px-2.5 py-1 text-[10.5px] font-black text-[#14998c]">
              {progressPct}%
            </span>
          )
        }
        bottomSlot={
          <div className="h-2 w-full overflow-hidden rounded-full bg-black/20">
            <div
              className="h-full rounded-full bg-[#fef08a] transition-all duration-500"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        }
      />

      <div className="wf-panel space-y-2 p-2.5">
        <WfSegment
          size="sm"
          value={category}
          onChange={setCategory}
          options={CATEGORY_TABS.map((t) => ({
            id: t.id,
            label: t.label,
            activeTone: t.id === 'CHALLENGE' ? 'gold' : 'cyan',
          }))}
        />

        <div className="flex items-center gap-2">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索成就名称或描述..."
            className="h-8 flex-1 rounded-lg border border-[var(--wf-border-panel)] bg-[var(--wf-bg-card)] px-2.5 text-xs font-bold text-[var(--wf-ink)] placeholder:text-[var(--wf-ink-muted)] focus:border-[#1fc3b3] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setOnlyCompleted((v) => !v)}
            className={`wf-btn h-8 shrink-0 !rounded-lg px-2.5 text-[10.5px] ${
              onlyCompleted ? 'wf-btn-gold' : 'wf-btn-slate'
            }`}
          >
            仅已解锁
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        {(profile?.masteredSpeciesIds?.length ?? 0) > 0 && (
          <div className="wf-panel !border-[#ff9421]/65 p-3">
            <div className="flex items-center justify-between text-xs font-black text-[#e0760c]">
              <span className="flex items-center gap-1.5">
                <Crown className="h-4 w-4" />
                精通勋章墙
              </span>
              <span className="font-pixel-num">{profile?.masteredSpeciesIds?.length ?? 0} 种</span>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {(profile?.masteredSpeciesIds ?? []).map((spId) => (
                <div
                  key={spId}
                  className="flex items-center gap-1 rounded-lg bg-[var(--wf-bg-card)] px-2 py-1 text-[10px] font-black text-[var(--wf-ink)]"
                >
                  <PokemonSprite speciesId={spId} variant="gen5" className="h-6 w-6 object-contain" />
                  <span>{getSpeciesZh(spId, spId)}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {sortedItems.map((quest) => {
          const isCompleted = completedSet.has(quest.id);
          const isClaimed = claimedSet.has(quest.id);
          const { money, supplies, rewardSpecies } = computeQuestRewards(quest);
          const speciesRewardText =
            rewardSpecies.length > 0
              ? ` · 解锁原野区：${rewardSpecies
                  .map((s) => `${s.shiny ? '★' : ''}${getSpeciesZh(s.speciesId, s.speciesId)}`)
                  .join('、')}`
              : '';

          return (
            <div
              key={quest.id}
              className={`wf-panel p-3 ${
                isCompleted && !isClaimed
                  ? '!border-[#ff9421] ring-1 ring-[#ff9421]/30'
                  : isCompleted
                    ? '!border-[#1fc3b3]/65'
                    : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-1.5 text-[13px] font-black text-[var(--wf-ink)]">
                  {isCompleted && <CheckCircle2 className="h-4 w-4 shrink-0 text-[#14998c]" />}
                  {quest.nameZh}
                </h3>
                <span className="shrink-0 rounded-full bg-[#1fc3b3]/15 px-2 py-0.5 text-[9.5px] font-black text-[var(--wf-mint-dark)]">
                  {CATEGORY_LABEL_ZH[quest.category] ?? quest.category}
                </span>
              </div>
              <p className="mt-1 text-[11.5px] font-medium leading-relaxed text-[var(--wf-ink-muted)]">
                {quest.descriptionZh}
              </p>

              <div className="mt-2 flex items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {money > 0 && (
                    <span className="font-pixel-num text-[11px] font-black text-[#e0760c]">
                      ₽{money}
                    </span>
                  )}
                  {supplies > 0 && (
                    <span className="font-pixel-num text-[11px] font-black text-[#14998c]">
                      ◈+{supplies}
                    </span>
                  )}
                  {speciesRewardText && (
                    <span className="text-[10px] font-bold text-[#14998c]">{speciesRewardText}</span>
                  )}
                </div>

                {isCompleted && !isClaimed ? (
                  <button
                    type="button"
                    disabled={claimingId === quest.id}
                    onClick={() => handleClaim(quest.id)}
                    className="wf-btn wf-btn-gold h-8 shrink-0 gap-1 px-3 text-xs"
                  >
                    <Gift className="h-3.5 w-3.5" />
                    {claimingId === quest.id ? '领取中…' : '领取'}
                  </button>
                ) : isClaimed ? (
                  <span className="rounded-full bg-[#1fc3b3]/15 px-2.5 py-0.5 text-[10.5px] font-black text-[var(--wf-mint-dark)]">
                    已领取
                  </span>
                ) : (
                  <span className="text-[10.5px] font-bold text-[var(--wf-ink-muted)]">未解锁</span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
