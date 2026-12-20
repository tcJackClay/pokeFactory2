import { useMemo, useState } from 'react';
import { getSpeciesLineageIds } from '@rogue/battle-adapter/dex';
import {
  evaluateTrainerLookProgress,
  getAlmostThereLooks,
  getCharacterCardById,
  getTrainerLookById,
  getUnlockedLookIds,
  resolveEquippedTrainerSprite,
  TRAINER_LOOKS_CATALOG,
} from '@rogue/core';
import type { PlayerProfile, TrainerLookDefinition, TrainerLookUnlockSource } from '@rogue/shared';
import { Check, HelpCircle, Lock, RotateCcw, Sparkles, Swords, BookOpen, Coins } from 'lucide-react';
import { TrainerAvatar } from './TrainerAvatar';

interface TrainerLookWardrobeProps {
  profile: PlayerProfile;
  busyId: string | null;
  onEquipLook: (lookId: string | null, action?: 'equip' | 'buy') => Promise<void>;
}

type LookFilter = 'ALL' | 'UNLOCKED' | 'defeat' | 'dex' | 'gold' | 'secret';

const FILTER_TABS: Array<{ id: LookFilter; label: string }> = [
  { id: 'ALL', label: '全部' },
  { id: 'UNLOCKED', label: '已解锁' },
  { id: 'defeat', label: '击败掉落' },
  { id: 'dex', label: '图鉴羁绊' },
  { id: 'gold', label: '金币' },
  { id: 'secret', label: '秘密' },
];

const SOURCE_BADGE: Record<TrainerLookUnlockSource, { label: string; cls: string }> = {
  card: { label: '角色卡', cls: 'bg-[color:var(--skin-accent)]/15 text-[color:var(--skin-accent-ink)] dark:text-[color:var(--skin-accent-light)]' },
  defeat: { label: '击败掉落', cls: 'bg-rose-500/12 text-rose-600 dark:text-rose-300' },
  dex: { label: '图鉴羁绊', cls: 'bg-sky-500/12 text-sky-700 dark:text-sky-300' },
  gold: { label: '金币商店', cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300' },
  achievement: { label: '秘密成就', cls: 'bg-violet-500/15 text-violet-700 dark:text-violet-300' },
};

export function TrainerLookWardrobe({
  profile,
  busyId,
  onEquipLook,
}: TrainerLookWardrobeProps) {
  const [filter, setFilter] = useState<LookFilter>('ALL');
  const [selectedHint, setSelectedHint] = useState<string | null>(null);

  const equippedCard = getCharacterCardById(profile.equippedCardId ?? 'brendan');
  const equippedLook = getTrainerLookById(profile.equippedLookId);
  const activeSprite = resolveEquippedTrainerSprite(profile, equippedCard.id, getSpeciesLineageIds);

  const unlockedSet = useMemo(
    () => new Set(getUnlockedLookIds(profile, getSpeciesLineageIds)),
    [profile]
  );

  const almostThere = useMemo(
    () => getAlmostThereLooks(profile, 3, getSpeciesLineageIds),
    [profile]
  );

  const items = useMemo(() => {
    return TRAINER_LOOKS_CATALOG.map((look) => ({
      look,
      progress: evaluateTrainerLookProgress(look, profile, getSpeciesLineageIds),
    })).filter(({ look, progress }) => {
      if (filter === 'ALL') return true;
      if (filter === 'UNLOCKED') return progress.unlocked;
      if (filter === 'secret') return Boolean(look.secret || look.source === 'achievement');
      return look.source === filter;
    });
  }, [filter, profile]);

  const handleTap = async (look: TrainerLookDefinition, unlocked: boolean) => {
    setSelectedHint(null);
    if (busyId) return;
    if (unlocked) {
      if (profile.equippedLookId === look.id) return;
      await onEquipLook(look.id, 'equip');
      return;
    }
    if (look.source === 'gold') {
      const price = look.priceMoney ?? 0;
      if ((profile.money ?? 0) >= price) {
        await onEquipLook(look.id, 'buy');
      } else {
        setSelectedHint(`解锁「${look.nameZh}」需 ₽${price.toLocaleString()}，当前金币不足`);
      }
      return;
    }
    if (look.secret) {
      setSelectedHint('??? · 继续推进冒险与高难挑战即可发现秘密外观');
      return;
    }
    setSelectedHint(`${look.nameZh}：${look.unlockConditionZh}`);
  };

  return (
    <div className="mt-2.5 space-y-2.5">
      {/* Active Decoupled Look Header */}
      <div className="flex items-center justify-between gap-2.5 rounded-xl border border-[var(--wf-border-card)] bg-[var(--wf-bg-card)] px-2.5 py-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <TrainerAvatar
            sprite={activeSprite}
            alt={equippedLook?.nameZh ?? equippedCard.nameZh}
            variant="trainer"
            className="h-11 w-11 shrink-0"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-xs font-black text-[var(--wf-ink)]">
                {equippedLook ? equippedLook.nameZh : `${equippedCard.nameZh}（跟随角色卡）`}
              </span>
              {equippedLook && (
                <span className="shrink-0 rounded bg-[color:var(--skin-accent)]/15 px-1.5 py-0.5 text-[9px] font-black text-[color:var(--skin-accent-ink)] dark:text-[color:var(--skin-accent-light)]">
                  幻化中
                </span>
              )}
            </div>
            <div className="mt-0.5 text-[10px] font-bold text-[var(--wf-ink-muted)]">
              已收集 {unlockedSet.size}/{TRAINER_LOOKS_CATALOG.length} · 外观不影响角色卡被动与试炼
            </div>
          </div>
        </div>
        {equippedLook && (
          <button
            type="button"
            disabled={busyId !== null}
            onClick={() => void onEquipLook(null, 'equip')}
            className="wf-btn wf-btn-slate h-8 shrink-0 gap-1 !rounded-lg px-2 text-[10px]"
            title="恢复跟随当前战术角色卡立绘"
          >
            <RotateCcw className="h-3 w-3" />
            <span>跟随卡</span>
          </button>
        )}
      </div>

      {/* Poké'Catch-inspired "就差一点！" Highlight Strip */}
      {almostThere.length > 0 && (
        <div className="rounded-xl border border-amber-400/35 bg-amber-500/8 px-2.5 py-2">
          <div className="mb-1.5 flex items-center gap-1 text-[10.5px] font-black text-amber-700 dark:text-amber-300">
            <Sparkles className="h-3.5 w-3.5" />
            <span>就差一点！</span>
          </div>
          <div className="space-y-1.5">
            {almostThere.map(({ look, progress }) => (
              <div key={look.id} className="flex items-center justify-between gap-2 text-[10px]">
                <div className="flex min-w-0 items-center gap-1.5">
                  <TrainerAvatar
                    sprite={look.trainerSprite}
                    alt={look.nameZh}
                    variant="trainer"
                    className="h-7 w-7 shrink-0 opacity-85"
                  />
                  <div className="min-w-0">
                    <div className="truncate font-black text-[var(--wf-ink)]">{look.nameZh}</div>
                    <div className="truncate text-[9.5px] font-bold text-[var(--wf-ink-muted)]">
                      {look.source === 'dex' ? look.dexHintZh : look.unlockConditionZh}
                    </div>
                  </div>
                </div>
                {look.source === 'gold' && (profile.money ?? 0) >= (look.priceMoney ?? 0) ? (
                  <button
                    type="button"
                    disabled={busyId !== null}
                    onClick={() => void onEquipLook(look.id, 'buy')}
                    className="wf-btn wf-btn-gold h-6 shrink-0 !rounded-md px-2 text-[9.5px]"
                  >
                    ₽{(look.priceMoney ?? 0).toLocaleString()}
                  </button>
                ) : (
                  <span className="font-pixel-num shrink-0 rounded bg-[var(--wf-bg-panel)] px-1.5 py-0.5 text-[9.5px] font-black text-amber-700 dark:text-amber-300">
                    {progress.current}/{progress.target}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Compact Source Filter Row */}
      <div className="flex flex-wrap gap-1">
        {FILTER_TABS.map((tab) => {
          const active = filter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`rounded-full px-2.5 py-1 text-[10px] font-black transition ${
                active
                  ? 'wf-keep-white bg-[color:var(--skin-accent)] text-white shadow-2xs'
                  : 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)] hover:text-[var(--wf-ink)]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {selectedHint && (
        <p
          role="status"
          className="rounded-lg border border-[var(--wf-border-card)] bg-[var(--wf-bg-card)] px-2.5 py-1.5 text-[10.5px] font-bold text-[var(--wf-ink)]"
        >
          {selectedHint}
        </p>
      )}

      {/* 3-Column Trainer Looks Grid */}
      <div className="grid grid-cols-3 gap-2">
        {items.map(({ look, progress }) => {
          const unlocked = progress.unlocked;
          const active = profile.equippedLookId === look.id || (!profile.equippedLookId && look.sourceCardId === equippedCard.id);
          const isMystery = Boolean(look.secret && !unlocked);
          const canBuyGold = !unlocked && look.source === 'gold' && (profile.money ?? 0) >= (look.priceMoney ?? 0);
          const badge = SOURCE_BADGE[look.source];

          return (
            <button
              key={look.id}
              type="button"
              disabled={busyId !== null}
              onClick={() => void handleTap(look, unlocked)}
              className={`relative flex flex-col items-center justify-between rounded-xl border-2 p-2 text-center transition active:scale-[0.98] ${
                active
                  ? 'border-[color:var(--skin-accent)] bg-[color:var(--skin-accent)]/10 shadow-xs'
                  : 'border-[var(--wf-border-card)] bg-[var(--wf-bg-card)]'
              } ${unlocked || canBuyGold ? '' : 'opacity-80'}`}
            >
              {/* Status indicator */}
              {active && (
                <span className="wf-keep-white absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[color:var(--skin-accent)] text-white">
                  <Check className="h-2.5 w-2.5 stroke-[3]" />
                </span>
              )}
              {!unlocked && (
                <span className="absolute right-1 top-1 text-[var(--wf-ink-muted)]">
                  {isMystery ? (
                    <HelpCircle className="h-3.5 w-3.5 text-violet-500" />
                  ) : look.source === 'defeat' ? (
                    <Swords className="h-3 w-3 text-rose-500" />
                  ) : look.source === 'dex' ? (
                    <BookOpen className="h-3 w-3 text-sky-500" />
                  ) : look.source === 'gold' ? (
                    <Coins className="h-3 w-3 text-amber-500" />
                  ) : (
                    <Lock className="h-3 w-3" />
                  )}
                </span>
              )}

              <TrainerAvatar
                sprite={look.trainerSprite}
                alt={isMystery ? '神秘外观' : look.nameZh}
                variant="trainer"
                className={`mt-1 h-12 w-12 ${
                  isMystery
                    ? 'brightness-0 opacity-40 dark:invert dark:opacity-30'
                    : unlocked
                      ? ''
                      : 'grayscale opacity-60'
                }`}
              />

              <div className="mt-1 w-full">
                <div className="truncate text-[10.5px] font-black text-[var(--wf-ink)]">
                  {busyId === look.id ? '处理中…' : isMystery ? '???' : look.nameZh}
                </div>
                <div className="mt-0.5 flex items-center justify-center gap-1">
                  <span className={`truncate rounded px-1 py-[1px] text-[8.5px] font-black ${badge.cls}`}>
                    {unlocked ? look.regionZh : badge.label}
                  </span>
                </div>
                {!unlocked && look.source === 'dex' && (
                  <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-[var(--wf-seg-bg)]">
                    <div
                      className="h-full rounded-full bg-sky-500"
                      style={{ width: `${Math.round(progress.ratio * 100)}%` }}
                    />
                  </div>
                )}
                {!unlocked && look.source === 'gold' && (
                  <div
                    className={`font-pixel-num mt-1 rounded py-0.5 text-[9px] font-black ${
                      canBuyGold
                        ? 'wf-keep-white bg-amber-500 text-white'
                        : 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)]'
                    }`}
                  >
                    ₽{(look.priceMoney ?? 0).toLocaleString()}
                  </div>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
