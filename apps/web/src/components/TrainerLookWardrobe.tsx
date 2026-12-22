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
import { FramedTrainerAvatar } from './FramedTrainerAvatar';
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
  { id: 'defeat', label: '击败' },
  { id: 'dex', label: '图鉴' },
  { id: 'gold', label: '金币' },
  { id: 'secret', label: '秘密' },
];

const SOURCE_LABEL: Record<TrainerLookUnlockSource, string> = {
  card: '角色卡',
  defeat: '击败',
  dex: '图鉴',
  gold: '金币',
  achievement: '隐藏',
};

export function TrainerLookWardrobe({
  profile,
  busyId,
  onEquipLook,
}: TrainerLookWardrobeProps) {
  const [filter, setFilter] = useState<LookFilter>('ALL');
  const [selectedHint, setSelectedHint] = useState<string | null>(null);
  const [confirmBuyLookId, setConfirmBuyLookId] = useState<string | null>(null);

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
      setConfirmBuyLookId(null);
      if (profile.equippedLookId === look.id) return;
      await onEquipLook(look.id, 'equip');
      return;
    }
    if (look.source === 'gold') {
      const price = look.priceMoney ?? 0;
      if ((profile.money ?? 0) >= price) {
        if (confirmBuyLookId === look.id) {
          setConfirmBuyLookId(null);
          await onEquipLook(look.id, 'buy');
        } else {
          setConfirmBuyLookId(look.id);
        }
      } else {
        setConfirmBuyLookId(null);
        setSelectedHint(`${look.nameZh} · 需 ₽${price.toLocaleString()}`);
      }
      return;
    }
    setConfirmBuyLookId(null);
    if (look.secret) {
      setSelectedHint('隐藏成就解锁');
      return;
    }
    setSelectedHint(`${look.nameZh} · ${look.unlockConditionZh}`);
  };

  return (
    <div className="mt-2.5 space-y-2.5">
      {/* Active Decoupled Look Header */}
      <div className="flex items-center justify-between gap-2.5 rounded-xl border border-[var(--wf-border-card)] bg-[var(--wf-bg-card)] px-2.5 py-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <FramedTrainerAvatar
            sprite={activeSprite}
            alt={equippedLook?.nameZh ?? equippedCard.nameZh}
            frameId={profile.equippedFrameId}
            size="sm"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-xs font-black text-[var(--wf-ink)]">
                {equippedLook ? equippedLook.nameZh : equippedCard.nameZh}
              </span>
              <span
                className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-black ${
                  equippedLook
                    ? 'bg-[color:var(--skin-accent)]/15 text-[color:var(--skin-accent-ink)] dark:text-[color:var(--skin-accent-light)]'
                    : 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)]'
                }`}
              >
                {equippedLook ? '独立形象' : '跟随能力卡'}
              </span>
            </div>
            <div className="mt-0.5 truncate text-[10px] font-bold text-[var(--wf-ink-muted)]">
              出战能力：{equippedCard.nameZh} · 已收 {unlockedSet.size}/{TRAINER_LOOKS_CATALOG.length}
            </div>
          </div>
        </div>
        {equippedLook && (
          <button
            type="button"
            disabled={busyId !== null}
            onClick={() => void onEquipLook(null, 'equip')}
            className="wf-btn wf-btn-slate h-8 shrink-0 gap-1 !rounded-lg px-2 text-[10px]"
            title="还原为当前能力卡形象"
          >
            <RotateCcw className="h-3 w-3" />
            <span>还原</span>
          </button>
        )}
      </div>

      {/* Poké'Catch-inspired "就差一点！" Highlight Strip (calm tonal styling) */}
      {almostThere.length > 0 && (
        <div className="rounded-xl border border-[var(--wf-border-card)] bg-[var(--wf-bg-card)] px-2.5 py-2">
          <div className="mb-1.5 flex items-center gap-1 text-[10.5px] font-black text-[var(--wf-ink)]">
            <Sparkles className="h-3.5 w-3.5 text-[color:var(--skin-accent-strong)] dark:text-[color:var(--skin-accent-light)]" />
            <span>就差一点</span>
          </div>
          <div className="space-y-1.5">
            {almostThere.map(({ look, progress }) => (
              <div key={look.id} className="flex items-center justify-between gap-2 text-[10px]">
                <div className="flex min-w-0 items-center gap-1.5">
                  <TrainerAvatar
                    sprite={look.trainerSprite}
                    alt={look.nameZh}
                    variant="trainer"
                    className="h-7 w-7 shrink-0 opacity-90"
                  />
                  <div className="min-w-0">
                    <div className="truncate font-black text-[var(--wf-ink)]">{look.nameZh}</div>
                    <div className="truncate text-[9.5px] font-semibold text-[var(--wf-ink-muted)]">
                      {look.source === 'dex' ? look.dexHintZh : look.unlockConditionZh}
                    </div>
                  </div>
                </div>
                {look.source === 'gold' && (profile.money ?? 0) >= (look.priceMoney ?? 0) ? (
                  <button
                    type="button"
                    disabled={busyId !== null}
                    onClick={() => {
                      if (confirmBuyLookId === look.id) {
                        setConfirmBuyLookId(null);
                        void onEquipLook(look.id, 'buy');
                      } else {
                        setConfirmBuyLookId(look.id);
                      }
                    }}
                    className={`wf-btn h-8 shrink-0 !rounded-md px-2.5 text-[10px] ${
                      confirmBuyLookId === look.id ? 'wf-btn-gold' : 'wf-btn-cyan'
                    }`}
                  >
                    {confirmBuyLookId === look.id
                      ? `确认 ₽${(look.priceMoney ?? 0).toLocaleString()}`
                      : `₽${(look.priceMoney ?? 0).toLocaleString()}`}
                  </button>
                ) : (
                  <span className="font-pixel-num shrink-0 rounded-md bg-[var(--wf-seg-bg)] px-1.5 py-0.5 text-[9.5px] font-black text-[var(--wf-ink-muted)]">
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
              onClick={() => {
                setConfirmBuyLookId(null);
                setSelectedHint(null);
                setFilter(tab.id);
              }}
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
          const sourceLabel = SOURCE_LABEL[look.source];

          return (
            <button
              key={look.id}
              type="button"
              disabled={busyId !== null}
              onClick={() => void handleTap(look, unlocked)}
              className={`relative flex flex-col items-center justify-between rounded-xl border p-2 text-center transition active:scale-[0.98] ${
                active
                  ? 'border-[color:var(--skin-accent)] bg-[color:var(--skin-accent)]/8 ring-1 ring-[color:var(--skin-accent)]/25'
                  : 'border-[var(--wf-border-card)] bg-[var(--wf-bg-card)]'
              } ${unlocked || canBuyGold ? '' : 'opacity-75'}`}
            >
              {/* Status indicator */}
              {active && (
                <span className="wf-keep-white absolute right-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-[color:var(--skin-accent)] text-white">
                  <Check className="h-2.5 w-2.5 stroke-[3]" />
                </span>
              )}
              {!unlocked && (
                <span className="absolute right-1.5 top-1.5 text-[var(--wf-ink-muted)]/70">
                  {isMystery ? (
                    <HelpCircle className="h-3 w-3" />
                  ) : look.source === 'defeat' ? (
                    <Swords className="h-3 w-3" />
                  ) : look.source === 'dex' ? (
                    <BookOpen className="h-3 w-3" />
                  ) : look.source === 'gold' ? (
                    <Coins className="h-3 w-3" />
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
                    ? 'brightness-0 opacity-35 dark:invert dark:opacity-25'
                    : unlocked
                      ? ''
                      : 'grayscale opacity-55'
                }`}
              />

              <div className="mt-1 w-full">
                <div className="truncate text-[10.5px] font-black text-[var(--wf-ink)]">
                  {busyId === look.id ? '处理中…' : isMystery ? '???' : look.nameZh}
                </div>
                <div className="mt-0.5 truncate text-[9px] font-semibold text-[var(--wf-ink-muted)]">
                  {unlocked ? look.regionZh : sourceLabel}
                </div>
                {!unlocked && look.source === 'dex' && (
                  <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-[var(--wf-seg-bg)]">
                    <div
                      className="h-full rounded-full bg-[color:var(--skin-accent)]"
                      style={{ width: `${Math.round(progress.ratio * 100)}%` }}
                    />
                  </div>
                )}
                {!unlocked && look.source === 'gold' && (
                  <div
                    className={`font-pixel-num mt-1 rounded py-0.5 text-[9px] font-black ${
                      confirmBuyLookId === look.id
                        ? 'wf-keep-white bg-[#d97706] text-white'
                        : canBuyGold
                          ? 'wf-keep-white bg-[color:var(--skin-accent)] text-white'
                          : 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)]'
                    }`}
                  >
                    {confirmBuyLookId === look.id
                      ? `确认 ₽${(look.priceMoney ?? 0).toLocaleString()}`
                      : `₽${(look.priceMoney ?? 0).toLocaleString()}`}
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
