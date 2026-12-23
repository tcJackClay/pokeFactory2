import { useMemo, useState } from 'react';
import { getSpeciesZh } from '@rogue/assets/client';
import { getDexSpeciesById, getSpeciesLineageIds } from '@rogue/battle-adapter/dex';
import {
  ACHIEVEMENTS_CATALOG,
  CARD_FRAMES_CATALOG,
  CHARACTER_CARDS,
  RARITY_STYLE_MAP,
  TRAINER_LOOKS_CATALOG,
  calculateTrainerRank,
  getCardFrameById,
  getCharacterCardById,
  getTitleById,
  getTrainerLookById,
  getUnlockedLookIds,
  resolveEquippedTrainerSprite,
} from '@rogue/core';
import type { PlayerProfile, SafariMonRecord } from '@rogue/shared';
import {
  Pencil,
  RotateCcw,
  RotateCw,
  Shield,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { FramedTrainerAvatar } from './FramedTrainerAvatar';
import { PokemonSprite } from './PokemonSprite';
import { ProfileCopyButton, ProfileCopyNote, type useProfileCopy } from './ProfileCopy';
import { ShinyIcon } from './ShinyIcon';
import { UniqueBadge } from './UniqueBadge';
import { WfEmptyState, WfModal, WfSearchInput } from './WfUi';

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
  onJumpWardrobe: (tab: 'CARDS' | 'LOOKS' | 'FRAMES' | 'TITLES') => void;
  onResetLook: () => Promise<void>;
  onPickCardPartner: (mon: SafariMonRecord | null) => Promise<void>;
  busyPartner?: boolean;
  busyLook?: boolean;
}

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
  busyPartner = false,
  busyLook = false,
}: TrainerProfileCardProps) {
  const [flipped, setFlipped] = useState(false);
  const [partnerModalOpen, setPartnerModalOpen] = useState(false);
  const [partnerQuery, setPartnerQuery] = useState('');
  const [partnerLimit, setPartnerLimit] = useState(60);

  const equippedCard = getCharacterCardById(profile.equippedCardId ?? 'brendan');
  const equippedLook = getTrainerLookById(profile.equippedLookId);
  const equippedFrame = getCardFrameById(profile.equippedFrameId);
  const equippedTitle = profile.equippedTitleId ? getTitleById(profile.equippedTitleId) : null;

  const activeSprite = resolveEquippedTrainerSprite(profile, equippedCard.id, getSpeciesLineageIds);
  const rankInfo = calculateTrainerRank(profile);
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
      if (exact) {
        return {
          speciesId: exact.speciesId,
          shiny: Boolean(exact.shiny),
          uniqueRarity: exact.uniqueMeta?.rarity,
          costumeId: exact.uniqueMeta?.exoticTemplateId,
        };
      }
    }
    if (profile.cardPartnerSpeciesId) {
      return {
        speciesId: profile.cardPartnerSpeciesId,
        shiny: Boolean(profile.cardPartnerShiny),
        uniqueRarity: undefined,
        costumeId: undefined,
      };
    }
    if (profile.preferredStarterUid) {
      const starter = mons.find((m) => m.uid === profile.preferredStarterUid);
      if (starter) {
        return {
          speciesId: starter.speciesId,
          shiny: Boolean(starter.shiny),
          uniqueRarity: starter.uniqueMeta?.rarity,
          costumeId: starter.uniqueMeta?.exoticTemplateId,
        };
      }
    }
    if (profile.preferredStarterSpeciesId) {
      return { speciesId: profile.preferredStarterSpeciesId, shiny: false, uniqueRarity: undefined, costumeId: undefined };
    }
    const firstBest = (profile.bestPartySpeciesIds ?? []).find(Boolean);
    if (firstBest) return { speciesId: firstBest, shiny: false, uniqueRarity: undefined, costumeId: undefined };
    if (mons[0]) {
      return {
        speciesId: mons[0].speciesId,
        shiny: Boolean(mons[0].shiny),
        uniqueRarity: mons[0].uniqueMeta?.rarity,
        costumeId: mons[0].uniqueMeta?.exoticTemplateId,
      };
    }
    return null;
  }, [profile]);

  const filteredPartnerMons = useMemo(() => {
    const mons = profile.safariMons ?? [];
    const kw = partnerQuery.trim().toLowerCase();
    if (!kw) return mons;
    const numericKw = kw.replace(/^#/, '');
    return mons.filter((mon) => {
      const zh = getSpeciesZh(mon.speciesId, mon.speciesId).toLowerCase();
      if (zh.includes(kw) || mon.speciesId.toLowerCase().includes(kw)) return true;
      const num = getDexSpeciesById(mon.speciesId)?.num;
      return Boolean(num && String(num).includes(numericKw));
    });
  }, [profile.safariMons, partnerQuery]);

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
        {/* Top Utility Strip: Trainer Tag + Flip + Copy */}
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
            <ProfileCopyButton
              copy={copy}
              target="card"
              text={cardText}
              label="复制"
              className="wf-btn wf-btn-slate h-8 gap-1 !rounded-full px-2.5 text-[10.5px]"
            />
          </div>
        </div>
        <ProfileCopyNote copy={copy} target="card" text={cardText} />

        {/* ── FRONT FACE: Merged Pixel Portrait × Partner Stage + Ability/Look Bar ── */}
        {!flipped ? (
          <div className="mt-2.5 space-y-2">
            {/* Merged Stage: Framed Pixel Portrait + Name on left, Card Partner on right */}
            <div className="skin-stage-surface relative flex items-center justify-between gap-3 overflow-hidden rounded-xl border border-[var(--wf-border-card)] bg-[var(--wf-bg-card)] px-3.5 py-2.5">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <button
                  type="button"
                  onClick={() => onJumpWardrobe('FRAMES')}
                  title={`更换头像框（当前 ${equippedFrame.nameZh}）`}
                  className="shrink-0 transition active:scale-95"
                >
                  <FramedTrainerAvatar
                    sprite={activeSprite}
                    alt={profile.nickname}
                    frameId={profile.equippedFrameId}
                    size="lg"
                  />
                </button>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <h2 className="truncate text-sm font-black text-[var(--wf-ink)]">
                      {profile.nickname}
                    </h2>
                    <button
                      type="button"
                      aria-label="修改昵称"
                      onClick={onToggleEditName}
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--wf-bg-panel)]/85 text-[var(--wf-ink-muted)] ring-1 ring-[var(--wf-border-card)] transition hover:text-[var(--wf-ink)] active:scale-95"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  {equippedTitle ? (
                    <button
                      type="button"
                      onClick={() => onJumpWardrobe('TITLES')}
                      title={`更换称号（当前 ${equippedTitle.nameZh}）`}
                      className={`mt-1 inline-flex max-w-full items-center gap-1 truncate rounded-full px-2 py-0.5 text-[9.5px] font-black transition active:scale-95 ${
                        RARITY_STYLE_MAP[equippedTitle.rarity].pillClass
                      }`}
                    >
                      <span className="truncate">{equippedTitle.nameZh}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onJumpWardrobe('FRAMES')}
                      className="mt-1 inline-flex max-w-full items-center gap-1 truncate rounded-md bg-[var(--wf-bg-panel)]/75 px-1.5 py-0.5 text-[9.5px] font-bold text-[var(--wf-ink-muted)] ring-1 ring-[var(--wf-border-card)] transition hover:text-[var(--wf-ink)]"
                    >
                      <span className="truncate">{equippedFrame.nameZh}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Clickable Card Partner Pokémon -> opens Partner Picker */}
              <button
                type="button"
                disabled={busyPartner || (profile.safariMons?.length ?? 0) === 0}
                onClick={() => {
                  setPartnerQuery('');
                  setPartnerLimit(60);
                  setPartnerModalOpen(true);
                }}
                className="group relative flex shrink-0 flex-col items-center rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--skin-accent)]/50 disabled:cursor-default"
                title="更换名片搭档"
              >
                <div className="relative flex h-16 w-16 items-end justify-center">
                  <span className="skin-partner-stage pointer-events-none absolute bottom-0.5 h-3 w-14 rounded-[100%]" />
                  {cardPartner ? (
                    <PokemonSprite
                      speciesId={cardPartner.speciesId}
                      dexNum={getDexSpeciesById(cardPartner.speciesId)?.num || undefined}
                      shiny={cardPartner.shiny}
                      costumeId={cardPartner.costumeId}
                      variant="sky-gen9"
                      className="wf-town-unit relative z-10 mb-0.5 max-h-14 max-w-14 object-contain transition group-active:scale-95"
                    />
                  ) : (
                    <span className="relative z-10 mb-3 text-[10px] font-bold text-[var(--wf-ink-muted)]">
                      暂无搭档
                    </span>
                  )}
                </div>
                <span className="mt-0.5 inline-flex max-w-[76px] items-center gap-0.5 truncate text-[9.5px] font-bold text-[var(--wf-ink-muted)] group-hover:text-[var(--wf-ink)]">
                  {cardPartner?.shiny && <ShinyIcon className="h-2.5 w-2.5 shrink-0" />}
                  {cardPartner?.uniqueRarity && <UniqueBadge rarity={cardPartner.uniqueRarity} iconOnly />}
                  <span className="truncate">
                    {cardPartner ? getSpeciesZh(cardPartner.speciesId, cardPartner.speciesId) : '选搭档'}
                  </span>
                </span>
              </button>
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
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)] transition hover:text-[var(--wf-ink)]"
                  >
                    <RotateCcw className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>
          </div>
        ) : (
          /* ── BACK FACE: Career Stats + RANK 5-Pillar Mastery + Representative Team + Passive Details ── */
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
                  className="h-full rounded-full bg-[linear-gradient(90deg,var(--skin-btn-from)_0%,var(--skin-btn-to)_100%)] transition-[width] duration-300"
                  style={{ width: `${Math.max(rankInfo.progressPct, rankInfo.totalExp > 0 ? 3 : 0)}%` }}
                />
              </div>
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
                  <dd className="font-pixel-num mt-0.5 whitespace-nowrap text-[10.5px] font-black text-[var(--wf-ink)]">
                    {stat.value}
                  </dd>
                </div>
              ))}
            </dl>

            {/* Representative 6-Slot Team (moved to Back Face career view) */}
            <div className="rounded-lg border border-[var(--wf-border-card)] bg-[var(--wf-bg-card)] px-2.5 py-2">
              <div className="mb-1 text-[10px] font-bold text-[var(--wf-ink-muted)]">
                代表阵容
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
            <WfSearchInput
              value={partnerQuery}
              onChange={(v) => {
                setPartnerQuery(v);
                setPartnerLimit(60);
              }}
              placeholder="搜索宝可梦名称或编号…"
            />
            <div className="flex items-center justify-between text-[10.5px] font-bold text-[var(--wf-ink-muted)]">
              <span>
                {partnerQuery.trim()
                  ? `匹配 ${filteredPartnerMons.length} / ${(profile.safariMons ?? []).length} 只`
                  : `共 ${(profile.safariMons ?? []).length} 只`}
              </span>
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
            {filteredPartnerMons.length === 0 ? (
              <WfEmptyState size="sm">暂无匹配宝可梦</WfEmptyState>
            ) : (
              <div className="grid max-h-72 grid-cols-3 gap-1.5 overflow-y-auto pr-0.5">
                {filteredPartnerMons.slice(0, partnerLimit).map((mon) => {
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
                        costumeId={mon.uniqueMeta?.exoticTemplateId}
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
            )}
            {filteredPartnerMons.length > partnerLimit && (
              <button
                type="button"
                onClick={() => setPartnerLimit((n) => n + 60)}
                className="wf-btn wf-btn-slate h-8 w-full !rounded-lg text-[11px]"
              >
                显示更多（剩余 {filteredPartnerMons.length - partnerLimit} 只）
              </button>
            )}
          </div>
        </WfModal>
      )}
    </>
  );
}
