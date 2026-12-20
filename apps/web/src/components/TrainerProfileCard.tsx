import { useMemo, useState } from 'react';
import { getSpeciesZh } from '@rogue/assets/client';
import { getDexSpeciesById, getSpeciesLineageIds } from '@rogue/battle-adapter/dex';
import {
  ACHIEVEMENTS_CATALOG,
  CARD_FRAMES_CATALOG,
  CHARACTER_CARDS,
  ORTHODOX_GENERATION_IDS,
  RARITY_STYLE_MAP,
  TRAINER_LOOKS_CATALOG,
  calculateTrainerRank,
  getCardFrameById,
  getCharacterCardById,
  getHonorBadgeById,
  getTitleById,
  getTrainerLookById,
  getUnlockedLookIds,
  resolveEquippedTrainerSprite,
} from '@rogue/core';
import type { PlayerProfile, SafariMonRecord } from '@rogue/shared';
import {
  Crown,
  Pencil,
  RotateCcw,
  RotateCw,
  Shield,
  Sparkles,
  Trophy,
  UserCheck,
} from 'lucide-react';
import { FramedTrainerAvatar } from './FramedTrainerAvatar';
import { PokemonSprite } from './PokemonSprite';
import { ProfileCopyButton, ProfileCopyNote, type useProfileCopy } from './ProfileCopy';
import { ShinyIcon } from './ShinyIcon';
import { TrainerAvatar } from './TrainerAvatar';
import { UniqueBadge } from './UniqueBadge';
import { WfModal } from './WfUi';

interface TrainerProfileCardProps {
  profile: PlayerProfile;
  cardText: string;
  copy: ReturnType<typeof useProfileCopy>;
  editingName: boolean;
  nicknameInput: string;
  savingName: boolean;
  onToggleEditName: () => void;
  onNicknameChange: (v: string) => void;
  onSaveNickname: () => Promise<void>;
  onJumpWardrobe: (tab: 'CARDS' | 'LOOKS' | 'FRAMES') => void;
  onResetLook: () => Promise<void>;
  onPickCardPartner: (mon: SafariMonRecord | null) => Promise<void>;
  onOpenLeaderboard?: () => void;
  busyPartner?: boolean;
  busyLook?: boolean;
}

const GEN_SHORT: Record<string, string> = {
  gen1: 'G1',
  gen2: 'G2',
  gen3: 'G3',
  gen4: 'G4',
  gen5: 'G5',
  gen6: 'G6',
  gen7: 'G7',
  gen8: 'G8',
  gen9: 'G9',
};

export function TrainerProfileCard({
  profile,
  cardText,
  copy,
  editingName,
  nicknameInput,
  savingName,
  onToggleEditName,
  onNicknameChange,
  onSaveNickname,
  onJumpWardrobe,
  onResetLook,
  onPickCardPartner,
  onOpenLeaderboard,
  busyPartner = false,
  busyLook = false,
}: TrainerProfileCardProps) {
  const [flipped, setFlipped] = useState(false);
  const [partnerModalOpen, setPartnerModalOpen] = useState(false);

  const equippedCard = getCharacterCardById(profile.equippedCardId ?? 'brendan');
  const equippedLook = getTrainerLookById(profile.equippedLookId);
  const equippedFrame = getCardFrameById(profile.equippedFrameId);
  const equippedTitle = getTitleById(profile.equippedTitleId);
  const equippedBadges = (profile.equippedBadgeIds ?? [])
    .map((id) => getHonorBadgeById(id))
    .filter((b): b is NonNullable<typeof b> => Boolean(b));

  const activeSprite = resolveEquippedTrainerSprite(profile, equippedCard.id, getSpeciesLineageIds);
  const rankInfo = calculateTrainerRank(profile);
  const clearedGenSet = new Set(profile.clearedGenerations ?? []);
  const unlockedLookCount = useMemo(
    () => getUnlockedLookIds(profile, getSpeciesLineageIds).length,
    [profile]
  );
  const unlockedFrameCount = new Set(['classic_mint', 'pokeball_ring', ...(profile.unlockedFrameIds ?? [])]).size;
  const trainerTag = `#${profile.id.slice(-4).toUpperCase()}`;

  // Resolve the Pokémon posed beside the trainer on the front stage
  const cardPartner = useMemo(() => {
    const mons = profile.safariMons ?? [];
    if (profile.cardPartnerUid) {
      const exact = mons.find((m) => m.uid === profile.cardPartnerUid);
      if (exact) return { speciesId: exact.speciesId, shiny: Boolean(exact.shiny), uniqueRarity: exact.uniqueMeta?.rarity };
    }
    if (profile.cardPartnerSpeciesId) {
      return { speciesId: profile.cardPartnerSpeciesId, shiny: Boolean(profile.cardPartnerShiny), uniqueRarity: undefined };
    }
    if (profile.preferredStarterUid) {
      const starter = mons.find((m) => m.uid === profile.preferredStarterUid);
      if (starter) return { speciesId: starter.speciesId, shiny: Boolean(starter.shiny), uniqueRarity: starter.uniqueMeta?.rarity };
    }
    if (profile.preferredStarterSpeciesId) {
      return { speciesId: profile.preferredStarterSpeciesId, shiny: false, uniqueRarity: undefined };
    }
    const firstBest = (profile.bestPartySpeciesIds ?? []).find(Boolean);
    if (firstBest) return { speciesId: firstBest, shiny: false, uniqueRarity: undefined };
    if (mons[0]) return { speciesId: mons[0].speciesId, shiny: Boolean(mons[0].shiny), uniqueRarity: mons[0].uniqueMeta?.rarity };
    return null;
  }, [profile]);

  const bestStreakMax = Math.max(
    0,
    ...Object.values(profile.victoryLapBestStreakByDifficulty ?? {}).map((v) => v ?? 0)
  );
  const validCompletedCount = (profile.completedQuests ?? []).filter((id) =>
    ACHIEVEMENTS_CATALOG.some((a) => a.id === id)
  ).length;

  return (
    <>
      <section className="wf-panel relative overflow-hidden p-3.5">
        {/* Top Utility Strip: Trainer Tag + Flip + Leaderboard + Copy */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-black tracking-wide text-[var(--wf-ink)]">
              训练家证
            </span>
            <span className="font-pixel-num rounded bg-[var(--wf-seg-bg)] px-1.5 py-0.5 text-[9.5px] font-bold text-[var(--wf-ink-muted)]">
              {trainerTag}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setFlipped((f) => !f)}
              aria-pressed={flipped}
              className="wf-btn wf-btn-slate h-8 gap-1 !rounded-full px-2.5 text-[10.5px]"
            >
              <RotateCw className="h-3 w-3" />
              <span>{flipped ? '正面' : '背面战绩'}</span>
            </button>
            {onOpenLeaderboard && (
              <button
                type="button"
                onClick={onOpenLeaderboard}
                className="wf-btn wf-btn-cyan h-8 gap-1 !rounded-full px-2.5 text-[10.5px]"
              >
                <Trophy className="h-3 w-3" />
                <span>榜单</span>
              </button>
            )}
            <ProfileCopyButton
              copy={copy}
              target="card"
              text={cardText}
              label="复制"
              className="wf-btn wf-btn-slate h-8 gap-1 !rounded-full px-2 text-[10.5px]"
            />
          </div>
        </div>
        <ProfileCopyNote copy={copy} target="card" text={cardText} />

        {/* ── FRONT FACE: Stage + Identity + Ability/Look Decoupling + 9-Gen Crests + Team ── */}
        {!flipped ? (
          <div className="mt-2.5 space-y-2.5">
            {/* Character × Partner Co-Stage (Poké'Catch-inspired showcase) */}
            <div className="relative flex items-end justify-around overflow-hidden rounded-xl border border-[var(--wf-border-card)] bg-[var(--wf-bg-card)] px-4 pb-2.5 pt-3">
              {/* Clickable Trainer Full-Body Sprite -> opens Looks */}
              <button
                type="button"
                onClick={() => onJumpWardrobe('LOOKS')}
                className="group relative flex flex-col items-center focus:outline-none"
                title="更换训练家形象"
              >
                <div className="relative flex h-20 w-20 items-end justify-center">
                  <span className="skin-partner-stage pointer-events-none absolute bottom-0.5 h-3.5 w-14 rounded-[100%]" />
                  <TrainerAvatar
                    sprite={activeSprite}
                    alt={equippedLook?.nameZh ?? equippedCard.nameZh}
                    variant="boss"
                    className="relative z-10 h-19 w-19 !border-0 !bg-transparent !shadow-none transition group-active:scale-95"
                  />
                </div>
                <span className="mt-0.5 text-[9.5px] font-bold text-[var(--wf-ink-muted)] group-hover:text-[var(--wf-ink)]">
                  {equippedLook ? equippedLook.nameZh : equippedCard.nameZh}
                </span>
              </button>

              {/* Clickable Card Partner Pokémon -> opens Partner Picker */}
              <button
                type="button"
                disabled={busyPartner || (profile.safariMons?.length ?? 0) === 0}
                onClick={() => setPartnerModalOpen(true)}
                className="group relative flex flex-col items-center focus:outline-none disabled:cursor-default"
                title="更换名片搭档"
              >
                <div className="relative flex h-20 w-20 items-end justify-center">
                  <span className="skin-partner-stage pointer-events-none absolute bottom-0.5 h-3.5 w-16 rounded-[100%]" />
                  {cardPartner ? (
                    <PokemonSprite
                      speciesId={cardPartner.speciesId}
                      dexNum={getDexSpeciesById(cardPartner.speciesId)?.num || undefined}
                      shiny={cardPartner.shiny}
                      variant="sky-gen9"
                      className="wf-town-unit relative z-10 mb-0.5 max-h-18 max-w-18 object-contain transition group-active:scale-95"
                    />
                  ) : (
                    <span className="relative z-10 mb-4 text-[10px] font-bold text-[var(--wf-ink-muted)]">
                      暂无搭档
                    </span>
                  )}
                </div>
                <span className="mt-0.5 inline-flex items-center gap-0.5 text-[9.5px] font-bold text-[var(--wf-ink-muted)] group-hover:text-[var(--wf-ink)]">
                  {cardPartner?.shiny && <ShinyIcon className="h-2.5 w-2.5" />}
                  {cardPartner?.uniqueRarity && <UniqueBadge rarity={cardPartner.uniqueRarity} iconOnly />}
                  <span>{cardPartner ? getSpeciesZh(cardPartner.speciesId, cardPartner.speciesId) : '选搭档'}</span>
                </span>
              </button>
            </div>

            {/* Identity Row: Framed Portrait + Name + Rank + Title + Badges */}
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => onJumpWardrobe('FRAMES')}
                title={`头像框 · ${equippedFrame.nameZh}`}
                className="shrink-0 transition active:scale-95"
              >
                <FramedTrainerAvatar
                  sprite={activeSprite}
                  alt={profile.nickname}
                  frameId={profile.equippedFrameId}
                  size="md"
                />
              </button>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="wf-keep-white font-pixel-num inline-flex items-center rounded-md bg-[linear-gradient(180deg,var(--skin-btn-from)_0%,var(--skin-btn-to)_100%)] px-1.5 py-0.5 text-[9.5px] font-black leading-none text-white">
                    RANK {rankInfo.rank}
                  </span>
                  {equippedTitle && (
                    <span
                      className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[9px] font-black ${
                        RARITY_STYLE_MAP[equippedTitle.rarity].pillClass
                      }`}
                    >
                      <Crown className="h-2.5 w-2.5" />
                      {equippedTitle.nameZh}
                    </span>
                  )}
                </div>
                <div className="mt-0.5 flex items-center gap-1.5">
                  <h2 className="truncate text-sm font-black text-[var(--wf-ink)]">
                    {profile.nickname}
                  </h2>
                  {equippedBadges.length > 0 && (
                    <span
                      className="inline-flex shrink-0 items-center gap-0.5 text-xs"
                      title={equippedBadges.map((b) => b.nameZh).join(' · ')}
                    >
                      {equippedBadges.map((b) => (
                        <span key={b.id}>{b.icon}</span>
                      ))}
                    </span>
                  )}
                  <button
                    type="button"
                    aria-label="修改昵称"
                    onClick={onToggleEditName}
                    className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)] transition hover:text-[var(--wf-ink)] active:scale-95"
                  >
                    <Pencil className="h-3 w-3" />
                  </button>
                </div>
              </div>
            </div>

            {/* Inline Nickname Editor */}
            {editingName && (
              <div className="flex items-center gap-2 border-t border-[var(--wf-border-card)] pt-2">
                <input
                  type="text"
                  maxLength={16}
                  value={nicknameInput}
                  onChange={(e) => onNicknameChange(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void onSaveNickname();
                  }}
                  placeholder="输入昵称（≤16字）"
                  className="h-8 min-w-0 flex-1 rounded-lg border border-[var(--wf-border-panel)] bg-[var(--wf-bg-card)] px-2.5 text-xs font-bold text-[var(--wf-ink)]"
                />
                <button
                  type="button"
                  disabled={savingName || !nicknameInput.trim()}
                  onClick={() => void onSaveNickname()}
                  className="wf-btn wf-btn-emerald h-8 shrink-0 px-3 text-xs disabled:opacity-50"
                >
                  {savingName ? '保存…' : '保存'}
                </button>
              </div>
            )}

            {/* Explicit 2-Slot Ability vs Look Decoupling Bar */}
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => onJumpWardrobe('CARDS')}
                className="flex items-center justify-between gap-1.5 rounded-lg border border-[var(--wf-border-card)] bg-[var(--wf-bg-card)] px-2.5 py-1.5 text-left transition hover:border-[color:var(--skin-accent)]/50 active:scale-[0.99]"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1 text-[9.5px] font-bold text-[var(--wf-ink-muted)]">
                    <Shield className="h-2.5 w-2.5" />
                    <span>出战能力</span>
                  </div>
                  <div className="mt-0.5 truncate text-[11px] font-black text-[var(--wf-ink)]">
                    {equippedCard.nameZh} · {equippedCard.passiveTagZh}
                  </div>
                </div>
              </button>

              <div className="flex items-center justify-between gap-1 rounded-lg border border-[var(--wf-border-card)] bg-[var(--wf-bg-card)] px-2.5 py-1.5">
                <button
                  type="button"
                  onClick={() => onJumpWardrobe('LOOKS')}
                  className="min-w-0 flex-1 text-left transition active:scale-[0.99]"
                >
                  <div className="flex items-center gap-1 text-[9.5px] font-bold text-[var(--wf-ink-muted)]">
                    <UserCheck className="h-2.5 w-2.5" />
                    <span>展示形象</span>
                  </div>
                  <div className="mt-0.5 truncate text-[11px] font-black text-[var(--wf-ink)]">
                    {equippedLook ? equippedLook.nameZh : '跟随能力卡'}
                  </div>
                </button>
                {equippedLook && (
                  <button
                    type="button"
                    disabled={busyLook}
                    onClick={() => void onResetLook()}
                    aria-label="还原默认形象"
                    title="还原为能力卡默认形象"
                    className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)] transition hover:text-[var(--wf-ink)]"
                  >
                    <RotateCcw className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>

            {/* 9-Generation Diamond Crest Bar */}
            <div className="flex items-center justify-between gap-2 border-t border-[var(--wf-border-card)] pt-2">
              <span className="shrink-0 text-[10px] font-bold text-[var(--wf-ink-muted)]">
                世代徽光 {clearedGenSet.size}/9
              </span>
              <div className="flex items-center gap-1.5" aria-label="9 世代制霸进度">
                {ORTHODOX_GENERATION_IDS.map((gid) => {
                  const cleared = clearedGenSet.has(gid);
                  return (
                    <span
                      key={gid}
                      title={`${GEN_SHORT[gid]} ${cleared ? '已制霸' : '未制霸'}`}
                      className={`inline-flex h-4 w-4 rotate-45 items-center justify-center rounded-[3px] border text-[7px] font-black transition ${
                        cleared
                          ? 'wf-keep-white border-[color:var(--skin-accent)] bg-[color:var(--skin-accent)] text-white'
                          : 'border-[var(--wf-border-panel)] bg-transparent text-[var(--wf-ink-muted)] opacity-55'
                      }`}
                    >
                      <span className="-rotate-45 leading-none">{gid.slice(-1)}</span>
                    </span>
                  );
                })}
              </div>
            </div>

            {/* Representative 6-Slot Team */}
            <div className="border-t border-[var(--wf-border-card)] pt-2">
              <div className="mb-1 flex items-center justify-between text-[10px] font-bold text-[var(--wf-ink-muted)]">
                <span>代表阵容</span>
                <span className="font-pixel-num">
                  殿堂 {profile.hallOfFameCount} · 图鉴 {profile.safariSpeciesIds.length}
                </span>
              </div>
              <div className="grid grid-cols-6 gap-1">
                {Array.from({ length: 6 }, (_, idx) => {
                  const sp = (profile.bestPartySpeciesIds ?? []).filter(Boolean)[idx];
                  if (!sp) {
                    return (
                      <div
                        key={idx}
                        className="flex h-9 items-center justify-center text-[11px] font-bold text-[var(--wf-ink-muted)] opacity-40"
                      >
                        ·
                      </div>
                    );
                  }
                  return (
                    <div key={sp + idx} className="flex h-9 items-center justify-center">
                      <PokemonSprite
                        speciesId={sp}
                        dexNum={getDexSpeciesById(sp)?.num || undefined}
                        variant="sky-gen9"
                        className="h-8 w-8 object-contain"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          /* ── BACK FACE: Career Stats + RANK 5-Pillar Mastery + Passive Details ── */
          <div className="mt-2.5 space-y-2.5">
            {/* RANK 5-Pillar Mastery Breakdown */}
            <div className="rounded-xl border border-[var(--wf-border-card)] bg-[var(--wf-bg-card)] px-2.5 py-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="wf-keep-white font-pixel-num inline-flex items-center rounded-md bg-[linear-gradient(180deg,var(--skin-btn-from)_0%,var(--skin-btn-to)_100%)] px-1.5 py-0.5 text-[10px] font-black leading-none text-white">
                    RANK {rankInfo.rank}
                  </span>
                  <span className="text-[11px] font-black text-[var(--wf-ink)]">
                    {rankInfo.tier.nameZh}训练家
                  </span>
                </div>
                <span className="font-pixel-num text-[10px] font-bold text-[var(--wf-ink-muted)]">
                  {rankInfo.isMaxRank
                    ? `已满级 · ${rankInfo.totalExp.toLocaleString()} EXP`
                    : `${rankInfo.currentLevelExp.toLocaleString()} / ${rankInfo.nextLevelExp.toLocaleString()} EXP`}
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--wf-seg-bg)]">
                <div
                  className="h-full rounded-full bg-[linear-gradient(90deg,var(--skin-btn-from)_0%,var(--skin-btn-to)_100%)] transition-all"
                  style={{ width: `${Math.max(rankInfo.progressPct, rankInfo.totalExp > 0 ? 3 : 0)}%` }}
                />
              </div>
              <ul className="mt-2 space-y-1 border-t border-[var(--wf-border-card)] pt-1.5 text-[10px]">
                {rankInfo.pillars.map((pillar) => (
                  <li key={pillar.id} className="flex items-center justify-between gap-2">
                    <span className="min-w-0 truncate font-bold text-[var(--wf-ink)]">
                      {pillar.labelZh}
                      <span className="ml-1.5 font-normal text-[var(--wf-ink-muted)]">
                        {pillar.summaryZh}
                      </span>
                    </span>
                    <span className="font-pixel-num shrink-0 font-black text-[color:var(--skin-accent-ink)] dark:text-[color:var(--skin-accent-light)]">
                      +{pillar.exp.toLocaleString()}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            {/* 2x3 Career Stats Grid */}
            <dl className="grid grid-cols-3 gap-1.5 text-center">
              {[
                { label: '名人堂', value: String(profile.hallOfFameCount) },
                { label: '总胜场', value: String(profile.totalBattlesWon ?? 0) },
                { label: '最高连战', value: bestStreakMax > 0 ? `${bestStreakMax}胜` : '0' },
                { label: '成就', value: `${validCompletedCount}/${ACHIEVEMENTS_CATALOG.length}` },
                { label: '图鉴 / 闪光', value: `${profile.safariSpeciesIds.length} / ${profile.shinySafariSpeciesIds?.length ?? 0}` },
                { label: '外观 / 框', value: `${unlockedLookCount}/${TRAINER_LOOKS_CATALOG.length} · ${unlockedFrameCount}/${CARD_FRAMES_CATALOG.length}` },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-lg border border-[var(--wf-border-card)] bg-[var(--wf-bg-card)] px-1.5 py-2"
                >
                  <dt className="text-[9.5px] font-bold text-[var(--wf-ink-muted)]">{stat.label}</dt>
                  <dd className="font-pixel-num mt-0.5 text-[11.5px] font-black text-[var(--wf-ink)]">
                    {stat.value}
                  </dd>
                </div>
              ))}
            </dl>

            {/* Current Tactical Card Detail */}
            <div className="rounded-lg border border-[var(--wf-border-card)] bg-[var(--wf-bg-card)] px-2.5 py-2 text-[10px]">
              <div className="flex items-center justify-between font-black text-[var(--wf-ink)]">
                <span className="inline-flex items-center gap-1">
                  <Sparkles className="h-3 w-3 text-[color:var(--skin-accent-strong)]" />
                  {equippedCard.nameZh} · {equippedCard.passiveTagZh}
                </span>
                <span className="font-bold text-[var(--wf-ink-muted)]">
                  角色卡 {profile.unlockedCardIds.length}/{CHARACTER_CARDS.length}
                </span>
              </div>
              <p className="mt-1 font-medium leading-snug text-[var(--wf-ink-muted)]">
                {equippedCard.passiveDescZh}
              </p>
            </div>
          </div>
        )}
      </section>

      {/* Card Partner Pokémon Picker Modal */}
      {partnerModalOpen && (
        <WfModal
          variant="dialog"
          onClose={() => setPartnerModalOpen(false)}
          title="选择名片搭档"
        >
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-[10.5px] font-bold text-[var(--wf-ink-muted)]">
              <span>共 {(profile.safariMons ?? []).length} 只</span>
              {profile.cardPartnerUid && (
                <button
                  type="button"
                  disabled={busyPartner}
                  onClick={async () => {
                    await onPickCardPartner(null);
                    setPartnerModalOpen(false);
                  }}
                  className="font-black text-[color:var(--skin-accent-ink)] dark:text-[color:var(--skin-accent-light)]"
                >
                  跟随首发
                </button>
              )}
            </div>
            <div className="grid max-h-72 grid-cols-3 gap-1.5 overflow-y-auto pr-0.5">
              {(profile.safariMons ?? []).slice(0, 120).map((mon) => {
                const selected = profile.cardPartnerUid === mon.uid;
                return (
                  <button
                    key={mon.uid}
                    type="button"
                    disabled={busyPartner}
                    onClick={async () => {
                      await onPickCardPartner(mon);
                      setPartnerModalOpen(false);
                    }}
                    className={`flex flex-col items-center rounded-xl border p-2 text-center transition active:scale-95 ${
                      selected
                        ? 'border-[color:var(--skin-accent)] bg-[color:var(--skin-accent)]/10'
                        : 'border-[var(--wf-border-card)] bg-[var(--wf-bg-card)]'
                    }`}
                  >
                    <PokemonSprite
                      speciesId={mon.speciesId}
                      dexNum={getDexSpeciesById(mon.speciesId)?.num || undefined}
                      shiny={Boolean(mon.shiny)}
                      variant="sky-gen9"
                      className="h-11 w-11 object-contain"
                    />
                    <span className="mt-0.5 inline-flex max-w-full items-center gap-0.5 truncate text-[10px] font-black text-[var(--wf-ink)]">
                      {mon.shiny && <ShinyIcon className="h-2.5 w-2.5 shrink-0" />}
                      <span className="truncate">{getSpeciesZh(mon.speciesId, mon.speciesId)}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </WfModal>
      )}
    </>
  );
}
