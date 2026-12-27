import { Suspense, useMemo, useState } from 'react';
import {
  canReachKantoOriginSpecies,
  getEffectiveSpeciesBst,
  getSpeciesForwardLineageTypes,
  getSpeciesLineageIds,
  isLegendaryOrMythicalSpecies,
} from '@rogue/battle-adapter/dex';
import type { StarterBlindBoxOption } from '@rogue/battle-adapter';
import {
  CAMPAIGNS_CATALOG,
  CHRISTMAS_THEME_ID,
  countClearedOrthodoxGenerations,
  FRONTIER_PEDESTALS_CATALOG,
  GENERATIONS_CATALOG,
  getCampaignById,
  getCharacterCardById,
  getCharmCurseMeta,
  getGimmickRequirementForHeldItem,
  getHeldItemMeta,
  getHeldItemZh,
  getTrainerLookById,
  getUniqueLabMaxLocked,
  getUnlockedGimmicks,
  getWildIvFloorBonus,
  hasHubUpgrade,
  isCampaignsUnlocked,
  isChristmasEventActive,
  isDoublesUnlocked,
  isGenerationsUnlocked,
  isHardDifficultyUnlocked,
  isHealingFlaskUnlocked,
  isLabDexRulesUnlocked,
  isPermanentRareHeldItem,
  isTownDistrictUnlocked,
  resolveEquippedTrainerSprite,
  resolveGenerationByVariantKey,
} from '@rogue/core';
import { getAbilityZh, getNatureZh, getSpeciesZh, getTypeZh } from '@rogue/assets/client';
import type {
  BattleGimmickId,
  DifficultyPreset,
  PlayerProfile,
  PokeballId,
  RunLaunchConfig,
  TownDistrictId,
  UniqueMonMeta,
} from '@rogue/shared';
import {
  AlertTriangle,
  ArrowLeftRight,
  Check,
  ChevronRight,
  Crown,
  Dices,
  Flame,
  IdCard,
  Lock,
  Play,
  SlidersHorizontal,
  Snowflake,
  Sparkles,
} from 'lucide-react';
import { lazyAdventure as lazy } from './AdventureRecovery';
import { GimmickIcon, PatchModeIcon } from './BattleIcons';
import { FramedTrainerAvatar } from './FramedTrainerAvatar';
import { ItemSprite } from './ItemSprite';
import type { CultivationTab } from './PartnerCultivationSheet';
import { PokemonSprite } from './PokemonSprite';
import { ShinyIcon } from './ShinyIcon';
import { TrainerAvatar } from './TrainerAvatar';
import { TypeBadge } from './TypeBadge';
import { ExoticTraitTag, UniqueBadge, UniqueIcon } from './UniqueBadge';
import { NoticeBar, WfModal, WfSearchInput, WfSegment } from './WfUi';
import { apiFetch, withBase } from '../utils/basePath';
import { departureCardBenefit } from '../utils/departureCardBenefit';

const InitialStarterModal = lazy(() =>
  import('./InitialStarterModal').then((m) => ({ default: m.InitialStarterModal }))
);
const PartnerCultivationSheet = lazy(() =>
  import('./PartnerCultivationSheet').then((m) => ({ default: m.PartnerCultivationSheet }))
);
const ChristmasEventModal = lazy(() =>
  import('./ChristmasEventModal').then((m) => ({ default: m.ChristmasEventModal }))
);

const DIFFICULTIES: Array<{ id: DifficultyPreset; label: string }> = [
  { id: 'EASY', label: '简单' },
  { id: 'AVERAGE', label: '普通' },
  { id: 'BRUTAL', label: '残酷' },
];

export interface StarterPoolEntry {
  id: string;
  uid: string | undefined;
  dexNum: number;
  zhName: string;
  types: string[];
  bst: number;
  shiny: boolean;
  nature: string | undefined;
  ability: string | undefined;
  item: string | undefined;
  customMoveIds: string[] | undefined;
  ivTotal: number | null;
  pokeball: PokeballId;
  isLegendary: boolean;
  isUniqueVariant: boolean;
  uniqueMeta: UniqueMonMeta | undefined;
  fromSafari: boolean;
}

export interface AdventureDepartureGateProps {
  profile: PlayerProfile | null;
  profileHydrated: boolean;
  loading: boolean;
  launchError: string | null;
  setLaunchError: (err: string | null) => void;
  launchConfig: RunLaunchConfig;
  onLaunchConfigChange?: (config: RunLaunchConfig) => void;
  onTogglePatchMode?: (enabled: boolean) => Promise<string | null>;
  starterPool: StarterPoolEntry[];
  starterId: string;
  setStarterId: (id: string) => void;
  starterUid: string;
  daycarePartnerId: string;
  daycarePartnerUid: string;
  firstAdoptOpen: boolean;
  setFirstAdoptOpen: (open: boolean) => void;
  embarkStep: 'pick_random' | null;
  setEmbarkStep: (step: 'pick_random' | null) => void;
  ensureProfile: () => Promise<PlayerProfile | null>;
  onProfileUpdated: (profile: PlayerProfile) => void;
  onGoTown: (district?: TownDistrictId) => void;
  onGoCharacterCards?: () => void;
  handleSelectOwnedSlot: (role: 'starter' | 'partner', speciesId: string, uid?: string) => Promise<void>;
  handleSwapDoublesLeads: (lead: { id: string; uid?: string }, partner: { id: string; uid?: string }) => Promise<void>;
  executeStartRun: (randomOpt?: { choice: StarterBlindBoxOption; unchosenIds: string[] }) => Promise<void>;
  executeStartChristmasRun: () => Promise<void>;
  handleClickEmbark: () => void;
}

export function AdventureDepartureGate({
  profile,
  profileHydrated,
  loading,
  launchError,
  setLaunchError,
  launchConfig,
  onLaunchConfigChange,
  onTogglePatchMode,
  starterPool,
  starterId,
  setStarterId,
  starterUid,
  daycarePartnerId,
  daycarePartnerUid,
  firstAdoptOpen,
  setFirstAdoptOpen,
  embarkStep,
  setEmbarkStep,
  ensureProfile,
  onProfileUpdated,
  onGoTown,
  onGoCharacterCards,
  handleSelectOwnedSlot,
  handleSwapDoublesLeads,
  executeStartRun,
  executeStartChristmasRun,
  handleClickEmbark,
}: AdventureDepartureGateProps) {
  const [rulesDrawerOpen, setRulesDrawerOpen] = useState(false);
  const [genModalOpen, setGenModalOpen] = useState(false);
  const [rulesFocusTip, setRulesFocusTip] = useState<string | null>(null);
  const [cultivatingMon, setCultivatingMon] = useState<{ uid: string; tab?: CultivationTab } | null>(null);
  const [pickerTargetSlot, setPickerTargetSlot] = useState<'starter' | 'partner'>('starter');
  const [patchModeBusy, setPatchModeBusy] = useState(false);
  const [starterQuery, setStarterQuery] = useState('');
  const [starterType, setStarterType] = useState('ALL');
  const [confirmContractEmbark, setConfirmContractEmbark] = useState(false);
  const [starterPickerOpen, setStarterPickerOpen] = useState(false);
  const [safariZoneTab, setSafariZoneTab] = useState<'regular' | 'legends'>('regular');
  const [christmasModalOpen, setChristmasModalOpen] = useState(false);

  const starterTypes = useMemo(() => {
    const set = new Set<string>();
    for (const sp of starterPool) {
      for (const t of sp.types) set.add(t);
    }
    return Array.from(set);
  }, [starterPool]);

  const filteredStarters = useMemo(() => {
    const kw = starterQuery.trim().toLowerCase();
    return starterPool.filter((sp) => {
      if (starterType !== 'ALL' && !sp.types.includes(starterType)) return false;
      if (!kw) return true;
      return (
        sp.zhName.toLowerCase().includes(kw) ||
        sp.id.includes(kw) ||
        (sp.dexNum > 0 && String(sp.dexNum) === kw) ||
        sp.types.some((t) => t.toLowerCase().includes(kw) || getTypeZh(t).includes(kw))
      );
    });
  }, [starterPool, starterQuery, starterType]);

  const selectedStarterMeta =
    (starterUid ? starterPool.find((s) => s.uid === starterUid) : undefined) ??
    starterPool.find((s) => s.id === starterId) ??
    starterPool[0];
  const hardDiffUnlocked = isHardDifficultyUnlocked(profile?.hubUpgrades);
  const doublesUnlocked = isDoublesUnlocked(profile?.hubUpgrades);
  const campaignsUnlocked = isCampaignsUnlocked(profile?.hubUpgrades);
  const labDexRulesUnlocked = isLabDexRulesUnlocked(profile?.hubUpgrades);
  const flaskUnlocked = isHealingFlaskUnlocked(profile?.hubUpgrades);
  const unlockedGimmicks = getUnlockedGimmicks(profile?.hubUpgrades);
  const frontierBuilt = isTownDistrictUnlocked(
    profile?.townDistricts,
    profile?.hubUpgrades,
    'challenge_frontier'
  );
  const normalizedLaunchDiff: DifficultyPreset =
    launchConfig.difficulty === 'EASY' || launchConfig.difficulty === 'AVERAGE' || launchConfig.difficulty === 'BRUTAL'
      ? launchConfig.difficulty
      : 'AVERAGE';
  const effectiveDifficulty: DifficultyPreset =
    normalizedLaunchDiff === 'BRUTAL' && !hardDiffUnlocked
      ? 'AVERAGE'
      : normalizedLaunchDiff;
  const effectiveBattleFormat =
    launchConfig.battleFormat === 'DOUBLES' && !doublesUnlocked
      ? 'SINGLES'
      : launchConfig.battleFormat;
  const effectiveCampaign = getCampaignById(campaignsUnlocked ? launchConfig.campaignId : 'standard');
  const generationsUnlocked = isGenerationsUnlocked(profile);
  const effectiveGen = generationsUnlocked
    ? resolveGenerationByVariantKey(launchConfig.pokedexVariant)
    : resolveGenerationByVariantKey('POKEDEX_VARIANT_ROGUE_MODERN');
  const clearedGenSet = new Set(profile?.clearedGenerations ?? []);
  const clearedGenCount = countClearedOrthodoxGenerations(profile?.clearedGenerations);
  const effectiveBagWipe = labDexRulesUnlocked && Boolean(launchConfig.bagWipe);
  const effectiveEvGain = !labDexRulesUnlocked || (launchConfig.evGain ?? true);
  const effectiveReleaseOnFaint = Boolean(
    launchConfig.releaseOnFaint || effectiveCampaign.forcedCurses.includes('curse_release_fainted')
  );
  const hasActiveEnemyGimmickBonus =
    frontierBuilt &&
    Boolean(launchConfig.enemyGimmicksEnabled) &&
    (launchConfig.enabledGimmicks ?? []).some((g) => unlockedGimmicks.includes(g));
  const bountyMult = hasActiveEnemyGimmickBonus ? 1.3 : 1.0;
  const diffLabelZh =
    DIFFICULTIES.find((d) => d.id === effectiveDifficulty)?.label ?? effectiveDifficulty;
  const needsFirstAdopt = profileHydrated && starterPool.length === 0;
  const allowSecondPartner = effectiveBattleFormat === 'DOUBLES';
  const selectedPartnerMeta =
    allowSecondPartner && (daycarePartnerUid || daycarePartnerId)
      ? (daycarePartnerUid
          ? starterPool.find((s) => s.uid === daycarePartnerUid && s.uid !== selectedStarterMeta?.uid)
          : undefined) ??
        (daycarePartnerId
          ? starterPool.find(
              (s) =>
                s.id === daycarePartnerId &&
                (s.uid ? s.uid !== selectedStarterMeta?.uid : s.id !== selectedStarterMeta?.id)
            )
          : undefined)
      : undefined;
  const entryStartLevel =
    (effectiveCampaign.starterLevelOverride ?? 10) +
    (hasHubUpgrade(profile?.hubUpgrades, 'town_square_school') ? 1 : 0);

  const effectivePatchMode = Boolean(profile?.patchMode ?? launchConfig.patchMode);
  const equippedCard = getCharacterCardById(profile?.equippedCardId ?? 'brendan');
  const embarkSquad = [selectedStarterMeta, ...(allowSecondPartner && selectedPartnerMeta ? [selectedPartnerMeta] : [])].filter(
    (m): m is NonNullable<typeof m> => Boolean(m)
  );
  const contractPreflight = (() => {
    const c = equippedCard.leaderboardContract;
    if (!c) return null;
    if (c === 'kanto_origin') {
      if (effectiveGen.id === 'gen1') {
        return { ok: false, text: '冲突：赤红须在非 Gen 1 世代挑战' };
      }
      const legendMon = embarkSquad.find((m) => isLegendaryOrMythicalSpecies(m.id));
      if (legendMon) {
        return { ok: false, text: `冲突：${legendMon.zhName} 为传说宝可梦` };
      }
      const nonKanto = embarkSquad.find((m) => !canReachKantoOriginSpecies(m.id));
      if (nonKanto) {
        return { ok: false, text: `冲突：${nonKanto.zhName} 非关都初代血脉` };
      }
      return { ok: true, text: '试炼就绪 · 关都初代非传说 · 通关 +35%' };
    }
    if (c === 'dragon_flight') {
      const bad = embarkSquad.find((m) => {
        const lt = new Set([...m.types, ...getSpeciesForwardLineageTypes(m.id, effectivePatchMode)]);
        return !lt.has('Dragon') && !lt.has('Flying');
      });
      if (bad) {
        return { ok: false, text: `冲突：${bad.zhName} 非龙/飞血脉` };
      }
      return { ok: true, text: '试炼就绪 · 龙/飞血脉 · 存活每只 +5%' };
    }
    if (c === 'mineral_guard') {
      const bad = embarkSquad.find((m) => {
        const lt = new Set([...m.types, ...getSpeciesForwardLineageTypes(m.id, effectivePatchMode)]);
        return !lt.has('Steel') && !lt.has('Rock');
      });
      if (bad) {
        return { ok: false, text: `冲突：${bad.zhName} 非钢/岩血脉` };
      }
      return { ok: true, text: '试炼就绪 · 钢/岩血脉 · 携宝每只 +5%' };
    }
    if (c === 'rainbow_pure') {
      const seen = new Set<string>();
      const dups: string[] = [];
      for (const m of embarkSquad) {
        for (const t of m.types) {
          if (seen.has(t)) dups.push(getTypeZh(t));
          else seen.add(t);
        }
      }
      if (dups.length > 0) {
        return { ok: false, text: `冲突：双首发重复 ${Array.from(new Set(dups)).join('/')} 系` };
      }
      return { ok: true, text: '试炼就绪 · 属性零重样 · 每种 +3%' };
    }
    if (c === 'low_bst') {
      const over = embarkSquad.find(
        (m) =>
          getEffectiveSpeciesBst(
            m.id,
            m.item ?? undefined,
            m.ability ?? undefined,
            effectivePatchMode
          ) > 450
      );
      if (over) {
        const effBst = getEffectiveSpeciesBst(
          over.id,
          over.item ?? undefined,
          over.ability ?? undefined,
          effectivePatchMode
        );
        return { ok: false, text: `冲突：${over.zhName} 种族 ${effBst} 超 450 上限` };
      }
      return { ok: true, text: '试炼就绪 · 种族值 ≤450 · 通关 +45%' };
    }
    if (c === 'small_squad') {
      return { ok: true, text: '试炼就绪 · 同行 ≤3 只 · 通关 +40%' };
    }
    return null;
  })();
  const campaignConstraintLabels = (() => {
    if (effectiveCampaign.id === 'standard') return [];
    const chips: string[] = [];
    if (effectiveCampaign.starterLevelOverride) {
      chips.push(`Lv.${effectiveCampaign.starterLevelOverride}起步`);
    }
    if (effectiveCampaign.maxPokeballsOverride !== undefined) {
      chips.push(`${effectiveCampaign.maxPokeballsOverride}球上限`);
    }
    const partyLimitStacks = effectiveCampaign.forcedCurses.filter((id) => id === 'curse_party_limit').length;
    if (partyLimitStacks > 0) {
      chips.push(`最多${Math.max(1, 6 - partyLimitStacks)}人队`);
    }
    const seenCurse = new Set<string>();
    for (const cid of effectiveCampaign.forcedCurses) {
      if (cid === 'curse_party_limit' || seenCurse.has(cid)) continue;
      seenCurse.add(cid);
      const meta = getCharmCurseMeta(cid);
      chips.push(meta ? meta.nameZh : cid);
    }
    return chips;
  })();
  const activeGimmickNames =
    frontierBuilt && unlockedGimmicks.length > 0
      ? FRONTIER_PEDESTALS_CATALOG.filter(
          (p) =>
            unlockedGimmicks.includes(p.id) &&
            (launchConfig.enabledGimmicks ?? []).includes(p.id)
        ).map((p) => p.nameZh)
      : [];
  const lockedUniqueOffers = hasHubUpgrade(profile?.hubUpgrades, 'town_lab_unique_mon')
    ? (profile?.uniqueLabOffers ?? [])
        .filter((o) => o.locked)
        .slice(0, getUniqueLabMaxLocked(profile?.hubUpgrades))
    : [];
  const hasExoticLocked = lockedUniqueOffers.some((o) => o.rarity === 'EXOTIC');
  const christmasActive = isChristmasEventActive();
  const xmasState = profile?.christmasEvent;
  const xmasThemeClaimed =
    Boolean(xmasState?.themeClaimed) ||
    Boolean(profile?.unlockedThemeIds?.includes(CHRISTMAS_THEME_ID));
  const xmasHasRedDot = Boolean(
    christmasActive &&
      profile &&
      (!xmasThemeClaimed || (xmasState?.milestoneEligible && !xmasState?.milestoneClaimed))
  );
  const effectiveRainbowMode = Boolean(launchConfig.rainbowMode);
  const hasActiveRuleDeviations =
    effectiveRainbowMode ||
    hasActiveEnemyGimmickBonus ||
    effectiveBagWipe ||
    !effectiveEvGain ||
    (labDexRulesUnlocked && effectiveDifficulty !== 'BRUTAL' && Boolean(launchConfig.overLevel)) ||
    (hardDiffUnlocked && Boolean(launchConfig.seed.trim())) ||
    lockedUniqueOffers.length > 0;

  return (
    <div key="view-departure" className="relative flex h-full flex-col text-[var(--wf-ink)]">
      {/* Scrollable Departure Gate Content */}
      <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto px-3 pb-4 pt-2.5">
        {/* Compact Single-Layer Challenge Strip (Only when a Special Challenge is active — zero subtitle) */}
        {effectiveCampaign.id !== 'standard' && (
          <div className="wf-panel flex flex-wrap items-center justify-between gap-1.5 border-amber-500/45 bg-amber-500/10 px-3 py-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-black text-[#b45309] dark:text-[#fbbf24]">
              <Flame className="h-3.5 w-3.5 shrink-0" />
              <span>{effectiveCampaign.nameZh}</span>
            </span>
            {campaignConstraintLabels.length > 0 && (
              <div className="flex flex-wrap items-center gap-1">
                {campaignConstraintLabels.map((chip) => (
                  <span
                    key={chip}
                    className="rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[9.5px] font-black text-[#92400e] dark:text-amber-200"
                  >
                    {chip}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Standalone Seasonal Event Image Banner (Zero settings, direct modal entry) */}
        {christmasActive && profile && !needsFirstAdopt && (
          <button
            type="button"
            onClick={() => setChristmasModalOpen(true)}
            className="theme-keep-dark group wf-panel relative flex h-[86px] w-full items-center justify-between overflow-hidden !border-[#15803d]/55 px-3.5 py-2.5 text-left transition active:scale-[0.99]"
          >
            <img
              src={withBase('/events/christmas-banner.jpg')}
              alt=""
              draggable={false}
              className="pixelated pointer-events-none absolute inset-0 h-full w-full object-cover object-[76%_50%] transition-transform duration-300 group-hover:scale-[1.03]"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0a1626]/85 via-[#0a1626]/45 to-transparent"
            />

            <div className="relative z-10 flex min-w-0 flex-col items-start gap-1.5">
              <div className="flex items-center gap-1.5">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#15803d]/90 text-white shadow-sm ring-1 ring-white/25">
                  <Snowflake className="h-3.5 w-3.5" />
                </span>
                <span
                  className="wf-keep-white truncate text-[14px] font-black tracking-wide text-white"
                  style={{ textShadow: '0 1px 4px rgba(0,0,0,0.85)' }}
                >
                  冬夜圣诞活动
                </span>
              </div>
              <span className="font-pixel-num wf-keep-white inline-flex items-center rounded-full bg-[#b91c1c]/85 px-2 py-0.5 text-[9.5px] font-black text-white shadow-sm ring-1 ring-white/25">
                12/23–1/05
              </span>
            </div>

            <span className="wf-keep-white relative z-10 self-start inline-flex shrink-0 items-center gap-1 rounded-full bg-slate-950/60 px-2 py-0.5 text-[10.5px] font-black text-white ring-1 ring-white/20 backdrop-blur-[2px]">
              {xmasHasRedDot && (
                <span className="h-2 w-2 rounded-full bg-[#ef4444] ring-1 ring-white" />
              )}
              <span>活动</span>
              <ChevronRight className="h-3 w-3" />
            </span>
          </button>
        )}

        {/* Hero Partner Stage (Single .wf-panel, internal dividers only — zero nested bordered boxes) */}
        <div className="wf-panel skin-stage-surface relative overflow-hidden p-3.5">
          {!profileHydrated ? (
            <div className="py-8 text-center text-xs font-bold text-[var(--wf-ink-muted)]">
              读取档案中…
            </div>
          ) : needsFirstAdopt ? (
            <div className="flex flex-col gap-3 py-1">
              <Suspense
                fallback={
                  <div className="py-6 text-center text-xs font-bold text-[var(--wf-ink-muted)]">
                    正在准备首位搭档…
                  </div>
                }
              >
                <InitialStarterModal
                  inline
                  pokedexVariant={effectiveGen.pokedexVariantKey}
                  profileId={profile?.id}
                  mode="initial_adopt"
                  onClaim={async (choice: StarterBlindBoxOption) => {
                    const activeProfile = profile ?? (await ensureProfile());
                    if (!activeProfile) return;
                    const res = await apiFetch(`/api/profile/${activeProfile.id}/claim-starter`, {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ speciesId: choice.speciesId, shiny: choice.shiny }),
                    });
                    if (res.ok) {
                      const data = (await res.json()) as { profile: PlayerProfile };
                      onProfileUpdated(data.profile);
                      setStarterId(choice.speciesId);
                    } else {
                      const err = (await res.json().catch(() => null)) as { error?: string } | null;
                      setLaunchError(err?.error ?? '领养首位搭档失败');
                    }
                    setFirstAdoptOpen(false);
                  }}
                />
              </Suspense>

              {/* 3-Step Onboarding Progress Strip */}
              <div className="grid grid-cols-3 gap-1.5 border-t border-[var(--wf-border-card)] pt-2.5 text-center text-[10.5px] font-black">
                <div className="rounded-lg bg-[color:var(--skin-accent)]/15 px-1.5 py-1.5 text-[#0f766e] ring-1 ring-[color:var(--skin-accent)]/45 dark:text-[color:var(--skin-accent-light)]">
                  1. 领养搭档
                </div>
                <div className="rounded-lg bg-[var(--wf-seg-bg)] px-1.5 py-1.5 text-[var(--wf-ink-muted)]">
                  2. 出发冒险
                </div>
                <div className="rounded-lg bg-[var(--wf-seg-bg)] px-1.5 py-1.5 text-[var(--wf-ink-muted)]">
                  3. 回城建设
                </div>
              </div>
            </div>
          ) : allowSecondPartner ? (
            <>
              {/* Doubles 2v2: Equal-size side-by-side Co-Lead Slots (zero nested boxes, compact mobile height) */}
              <div className="relative z-10 flex items-center justify-between gap-2 pb-2">
                <div className="flex items-center gap-1.5">
                  <span className="wf-keep-white rounded-full bg-[#0284c7] px-2.5 py-0.5 text-[10px] font-black text-white">
                    双打搭档 ×2
                  </span>
                  <span className="font-pixel-num text-[11px] font-black text-[color:var(--skin-accent-strong)] dark:text-[color:var(--skin-accent-light)]">
                    Lv.{entryStartLevel}
                  </span>
                </div>
                {selectedStarterMeta && selectedPartnerMeta && (
                  <button
                    type="button"
                    onClick={() =>
                      void handleSwapDoublesLeads(
                        { id: selectedStarterMeta.id, uid: selectedStarterMeta.uid },
                        { id: selectedPartnerMeta.id, uid: selectedPartnerMeta.uid }
                      )
                    }
                    className="wf-btn wf-btn-slate h-8 gap-1 !rounded-lg px-2.5 text-[10.5px]"
                    title="互换首发 1 与首发 2 位置"
                  >
                    <ArrowLeftRight className="h-3 w-3" />
                    <span>互换</span>
                  </button>
                )}
              </div>

              <div className="relative z-10 grid grid-cols-2 divide-x divide-[var(--wf-border-card)] border-t border-[var(--wf-border-card)] pt-2.5">
                {([
                  { slot: 'starter' as const, badge: '首发 1', badgeCls: 'bg-[color:var(--skin-accent)]', ringCls: 'bg-[color:var(--skin-accent)]/20 ring-[color:var(--skin-accent)]/35', meta: selectedStarterMeta },
                  { slot: 'partner' as const, badge: '首发 2', badgeCls: 'bg-[#ff9421]', ringCls: 'bg-[#ff9421]/20 ring-[#ff9421]/35', meta: selectedPartnerMeta },
                ]).map(({ slot, badge, badgeCls, ringCls, meta }, idx) => (
                  <div
                    key={slot}
                    className={`flex min-w-0 flex-col justify-between gap-2 ${idx === 0 ? 'pr-2.5' : 'pl-2.5'}`}
                  >
                    {meta ? (
                      <>
                        <div
                          role="button"
                          tabIndex={0}
                          onClick={() => {
                            setPickerTargetSlot(slot);
                            setStarterPickerOpen(true);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setPickerTargetSlot(slot);
                              setStarterPickerOpen(true);
                            }
                          }}
                          className="flex cursor-pointer flex-col items-center text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--skin-accent)] rounded-xl"
                        >
                          <div className="flex w-full items-center justify-between gap-1">
                            <span className={`wf-keep-white rounded-full px-2 py-0.5 text-[9px] font-black text-white ${badgeCls}`}>
                              {badge}
                            </span>
                            {meta.ivTotal !== null && (
                              <span className="font-pixel-num text-[9.5px] font-black text-[#c2410c] dark:text-[#fbbf24]">
                                IV {meta.ivTotal}
                              </span>
                            )}
                          </div>

                          <div className="relative mt-1 flex h-18 w-18 items-end justify-center">
                            <div className={`pointer-events-none absolute bottom-0.5 h-4.5 w-15 rounded-[100%] ring-2 ${ringCls}`} />
                            {(meta.shiny || meta.isUniqueVariant) && (
                              <div className="absolute right-0 top-0 z-20 flex items-center gap-0.5">
                                {meta.shiny && <ShinyIcon className="h-3.5 w-3.5" pulse />}
                                {meta.isUniqueVariant && (
                                  <UniqueBadge rarity={meta.uniqueMeta?.rarity} iconOnly compact />
                                )}
                              </div>
                            )}
                            <PokemonSprite
                              speciesId={meta.id}
                              dexNum={meta.dexNum || undefined}
                              shiny={meta.shiny}
                              costumeId={meta.uniqueMeta?.exoticTemplateId}
                              variant="sky-gen9"
                              className="wf-town-unit relative z-10 mb-1 max-h-16 max-w-16 object-contain drop-shadow-[0_4px_6px_rgba(36,52,71,0.28)]"
                            />
                          </div>

                          <div className="mt-1 flex max-w-full items-baseline justify-center gap-1">
                            <h3 className="truncate text-[13px] font-black text-[var(--wf-ink)]">
                              {meta.zhName}
                            </h3>
                            {meta.nature && (
                              <span className="shrink-0 text-[9.5px] font-bold text-[color:var(--skin-accent-ink)] dark:text-[color:var(--skin-accent-light)]">
                                {getNatureZh(meta.nature)}
                              </span>
                            )}
                          </div>

                          <div className="mt-1 flex flex-wrap items-center justify-center gap-1">
                            {meta.types.map((t) => (
                              <TypeBadge key={t} type={t} size="xs" iconOnly />
                            ))}
                          </div>

                          <div className="mt-1.5 flex flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 text-[10px] font-bold text-[var(--wf-ink-muted)]">
                            {meta.ability && (
                              <span className="max-w-full truncate">
                                {getAbilityZh(meta.ability, meta.ability)}
                              </span>
                            )}
                            {meta.item && (
                              <span className="inline-flex max-w-full items-center gap-0.5 font-black text-[#c2410c] dark:text-[#fbbf24]">
                                <ItemSprite itemKey={meta.item} className="h-3.5 w-3.5 shrink-0" />
                                <span className="truncate">{getHeldItemZh(meta.item)}</span>
                                {isPermanentRareHeldItem(getHeldItemMeta(meta.item)?.id ?? meta.item) && (
                                  <span className="shrink-0 rounded bg-[color:var(--skin-accent)]/15 px-1 text-[8.5px] font-black text-[color:var(--skin-accent-ink)] dark:text-[color:var(--skin-accent-light)]">
                                    永久
                                  </span>
                                )}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1 pt-0.5">
                          {meta.uid && (
                            <button
                              type="button"
                              onClick={() => setCultivatingMon({ uid: meta.uid!, tab: 'iv' })}
                              className="wf-btn wf-btn-cyan h-8 flex-1 gap-0.5 !rounded-lg px-1.5 text-[10.5px]"
                            >
                              <Sparkles className="h-3 w-3 shrink-0" />
                              <span>培养</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setPickerTargetSlot(slot);
                              setStarterPickerOpen(true);
                            }}
                            className="wf-btn wf-btn-slate h-8 flex-1 !rounded-lg px-1.5 text-[10.5px]"
                          >
                            更换
                          </button>
                        </div>
                      </>
                    ) : (
                      <div className="flex h-full flex-col items-center justify-between gap-2 py-1 text-center">
                        <div className="flex w-full items-center justify-between">
                          <span className={`wf-keep-white rounded-full px-2 py-0.5 text-[9px] font-black text-white ${badgeCls}`}>
                            {badge}
                          </span>
                          {starterPool.length > 1 && (
                            <span className="text-[9.5px] font-bold text-[var(--wf-ink-muted)]">未配置</span>
                          )}
                        </div>
                        <div className="flex flex-1 flex-col items-center justify-center gap-1.5 py-3">
                          <div className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-dashed border-[#ff9421]/45 bg-[#ff9421]/8 text-lg font-black text-[#c2410c] dark:text-[#fbbf24]">
                            +
                          </div>
                          {starterPool.length <= 1 && (
                            <span className="text-[10px] font-bold text-[var(--wf-ink-muted)]">
                              出发随机补位
                            </span>
                          )}
                        </div>
                        {starterPool.length > 1 && (
                          <button
                            type="button"
                            onClick={() => {
                              setPickerTargetSlot('partner');
                              setStarterPickerOpen(true);
                            }}
                            className="wf-btn wf-btn-gold h-8 w-full !rounded-lg px-2 text-[10.5px]"
                          >
                            选择副搭档
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </>
          ) : (
            <>
              <div className="relative z-10 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="wf-keep-white rounded-full bg-[color:var(--skin-accent)] px-2.5 py-0.5 text-[10px] font-black text-white">
                    搭档
                  </span>
                  <span className="font-pixel-num text-[11px] font-black text-[color:var(--skin-accent-strong)] dark:text-[color:var(--skin-accent-light)]">
                    Lv.{entryStartLevel}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  {selectedStarterMeta?.uid && (
                    <button
                      type="button"
                      onClick={() =>
                        setCultivatingMon({ uid: selectedStarterMeta.uid!, tab: 'iv' })
                      }
                      className="wf-btn wf-btn-cyan h-8 !rounded-lg gap-1 px-2.5 text-[10.5px]"
                    >
                      <Sparkles className="h-3 w-3" />
                      <span>培养</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setPickerTargetSlot('starter');
                      setStarterPickerOpen(true);
                    }}
                    className="wf-btn wf-btn-slate h-8 !rounded-lg gap-0.5 px-2.5 text-[10.5px]"
                  >
                    <span>更换</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {selectedStarterMeta && (
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    setPickerTargetSlot('starter');
                    setStarterPickerOpen(true);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setPickerTargetSlot('starter');
                      setStarterPickerOpen(true);
                    }
                  }}
                  className="relative z-10 mt-2 flex cursor-pointer items-center gap-3.5 rounded-xl py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--skin-accent)]"
                >
                  <div className="relative flex h-24 w-24 shrink-0 items-end justify-center">
                    <div className="skin-partner-stage pointer-events-none absolute bottom-1 h-6 w-20 rounded-[100%]" />
                    <PokemonSprite
                      speciesId={selectedStarterMeta.id}
                      dexNum={selectedStarterMeta.dexNum || undefined}
                      shiny={selectedStarterMeta.shiny}
                      costumeId={selectedStarterMeta.uniqueMeta?.exoticTemplateId}
                      variant="sky-gen9"
                      className="wf-town-unit relative z-10 mb-1.5 max-h-22 max-w-22 object-contain drop-shadow-[0_6px_8px_rgba(36,52,71,0.3)]"
                    />
                  </div>

                  <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {selectedStarterMeta.shiny && <ShinyIcon className="h-4 w-4 shrink-0" pulse />}
                      <h2 className="truncate text-lg font-black tracking-tight text-[var(--wf-ink)]">
                        {selectedStarterMeta.zhName}
                      </h2>
                      {selectedStarterMeta.isUniqueVariant && (
                        <UniqueBadge rarity={selectedStarterMeta.uniqueMeta?.rarity} iconOnly />
                      )}
                      <ExoticTraitTag source={selectedStarterMeta.uniqueMeta} compact />
                      {selectedStarterMeta.dexNum > 0 && (
                        <span className="font-pixel-num text-xs font-bold text-[var(--wf-ink-muted)]">
                          #{String(selectedStarterMeta.dexNum).padStart(3, '0')}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {selectedStarterMeta.types.map((t) => (
                        <TypeBadge key={t} type={t} size="xs" iconOnly />
                      ))}
                      {selectedStarterMeta.nature && (
                        <span className="rounded-full bg-[color:var(--skin-accent)]/15 px-2 py-0.5 text-[10px] font-black text-[color:var(--skin-accent-ink)] dark:text-[color:var(--skin-accent-light)]">
                          {getNatureZh(selectedStarterMeta.nature)}
                        </span>
                      )}
                      {selectedStarterMeta.ivTotal !== null && (
                        <span className="font-pixel-num text-[10.5px] font-black text-[#c2410c] dark:text-[#fbbf24]">
                          IV {selectedStarterMeta.ivTotal}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-bold text-[var(--wf-ink-muted)]">
                      {selectedStarterMeta.ability && (
                        <span>特性：{getAbilityZh(selectedStarterMeta.ability, selectedStarterMeta.ability)}</span>
                      )}
                      {selectedStarterMeta.item && (
                        <span className="inline-flex items-center gap-1 font-black text-[#c2410c] dark:text-[#fbbf24]">
                          <ItemSprite itemKey={selectedStarterMeta.item} className="h-4 w-4 shrink-0" />
                          <span>{getHeldItemZh(selectedStarterMeta.item)}</span>
                          {isPermanentRareHeldItem(getHeldItemMeta(selectedStarterMeta.item)?.id ?? selectedStarterMeta.item) && (
                            <span className="rounded bg-[color:var(--skin-accent)]/15 px-1 text-[9px] font-black text-[color:var(--skin-accent-ink)] dark:text-[color:var(--skin-accent-light)]">
                              永久
                            </span>
                          )}
                        </span>
                      )}
                      {selectedStarterMeta.customMoveIds && selectedStarterMeta.customMoveIds.length > 0 && (
                        <span className="rounded bg-[#0284c7]/12 px-1.5 py-0.5 text-[10px] font-black text-[#0284c7] dark:text-[#7dd3fc]">
                          已配招
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {launchError && (
          <NoticeBar tone="error" variant="inline" onDismiss={() => setLaunchError(null)}>
            {launchError}
          </NoticeBar>
        )}

        {!needsFirstAdopt && !effectiveBagWipe && (() => {
          const activeEnabledSet = new Set<BattleGimmickId>(
            frontierBuilt
              ? (launchConfig.enabledGimmicks ?? []).filter((g) => unlockedGimmicks.includes(g))
              : []
          );
          const checkedMons = [
            selectedStarterMeta,
            effectiveBattleFormat === 'DOUBLES' ? selectedPartnerMeta : null,
          ].filter((m): m is NonNullable<typeof m> => Boolean(m && m.item));
          const warnings: string[] = [];
          for (const m of checkedMons) {
            const req = getGimmickRequirementForHeldItem(m.item);
            if (req === 'mega' && !activeEnabledSet.has('mega')) {
              warnings.push(`未开启「超级进化」，${getHeldItemZh(m.item)} 不会生效`);
            } else if (req === 'zmove' && !activeEnabledSet.has('zmove')) {
              warnings.push(`未开启「Z 招式」，${getHeldItemZh(m.item)} 不会生效`);
            }
          }
          if (warnings.length === 0) return null;
          return (
            <NoticeBar tone="warning" variant="inline">
              {warnings.join('；')}
            </NoticeBar>
          );
        })()}

        {/* Unified Pre-Run Configuration Card: Generation (when unlocked) + Character Card + Rules */}
        {!needsFirstAdopt && (
          <div className="wf-panel divide-y divide-[var(--wf-border-card)] overflow-hidden">
            {/* Row 1: Generation Selector (shown once unlocked after first Hall of Fame clear) */}
            {generationsUnlocked && (
              <div
                role={onLaunchConfigChange ? 'button' : undefined}
                tabIndex={onLaunchConfigChange ? 0 : undefined}
                onClick={onLaunchConfigChange ? () => setGenModalOpen(true) : undefined}
                onKeyDown={
                  onLaunchConfigChange
                    ? (e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setGenModalOpen(true);
                        }
                      }
                    : undefined
                }
                className={`flex items-center justify-between gap-2.5 px-3 py-2.5 transition ${
                  onLaunchConfigChange ? 'cursor-pointer hover:bg-[var(--wf-bg-card)]' : ''
                }`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <TrainerAvatar
                    sprite={effectiveGen.representativeSprite}
                    alt={effectiveGen.nameZh}
                    variant="trainer"
                    className="h-9 w-9 shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={
                          effectiveGen.id === 'modern'
                            ? 'shrink-0 rounded-md bg-[var(--wf-seg-bg)] px-1.5 py-0.5 text-[10px] font-black text-[var(--wf-ink-muted)]'
                            : 'wf-keep-white shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-black text-white'
                        }
                        style={effectiveGen.id === 'modern' ? undefined : { backgroundColor: effectiveGen.accentHex }}
                      >
                        {effectiveGen.badgeZh}
                      </span>
                      <span className="truncate text-xs font-black text-[var(--wf-ink)]">
                        {effectiveGen.nameZh}
                      </span>
                      {effectiveGen.id !== 'modern' && clearedGenSet.has(effectiveGen.id) && (
                        <Crown className="h-3.5 w-3.5 shrink-0 text-[#f59e0b]" />
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-[10px] font-bold text-[var(--wf-ink-muted)]">
                      已制霸 {clearedGenCount}/9 世代
                    </p>
                  </div>
                </div>
                {onLaunchConfigChange && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setGenModalOpen(true);
                    }}
                    className="wf-btn wf-btn-slate h-8 shrink-0 !rounded-lg gap-0.5 px-2.5 text-[11px]"
                  >
                    <span>切换</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )}

            {/* Row 2: Active Character Card & Trial Status (1-tap jump to Profile -> Character Cards) */}
            {profile && (
              <div
                role={onGoCharacterCards ? 'button' : undefined}
                tabIndex={onGoCharacterCards ? 0 : undefined}
                onClick={onGoCharacterCards}
                onKeyDown={
                  onGoCharacterCards
                    ? (e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onGoCharacterCards();
                        }
                      }
                    : undefined
                }
                className={`flex items-center justify-between gap-2.5 px-3 py-2.5 transition ${
                  onGoCharacterCards ? 'cursor-pointer hover:bg-[var(--wf-bg-card)]' : ''
                } ${
                  contractPreflight && !contractPreflight.ok ? 'bg-rose-500/8' : ''
                }`}
              >
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <FramedTrainerAvatar
                    sprite={resolveEquippedTrainerSprite(profile, equippedCard.id, getSpeciesLineageIds)}
                    alt={getTrainerLookById(profile.equippedLookId)?.nameZh ?? equippedCard.nameZh}
                    frameId={profile.equippedFrameId}
                    size="sm"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-xs font-black text-[var(--wf-ink)]">
                        {equippedCard.nameZh}
                      </span>
                      <span className="shrink-0 rounded-md bg-[color:var(--skin-accent)]/15 px-1.5 py-0.5 text-[10px] font-black text-[color:var(--skin-accent-ink)] dark:text-[color:var(--skin-accent-light)]">
                        {departureCardBenefit(equippedCard, effectiveBagWipe, effectiveCampaign.maxPokeballsOverride)}
                      </span>
                      {profile.equippedLookId && getTrainerLookById(profile.equippedLookId) && (
                        <span className="shrink-0 rounded-md bg-[var(--wf-seg-bg)] px-1.5 py-0.5 text-[9.5px] font-black text-[var(--wf-ink-muted)]">
                          形象 · {getTrainerLookById(profile.equippedLookId)!.nameZh}
                        </span>
                      )}
                    </div>
                    {contractPreflight && (
                      <div
                        className={`mt-0.5 flex items-start gap-1 text-[10.5px] font-bold leading-snug ${
                          contractPreflight.ok
                            ? 'text-[#0f766e] dark:text-[color:var(--skin-accent-bright)]'
                            : 'text-[#e11d48] dark:text-[#fda4af]'
                        }`}
                      >
                        {!contractPreflight.ok && <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />}
                        <span>{contractPreflight.text}</span>
                      </div>
                    )}
                  </div>
                </div>
                {onGoCharacterCards && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onGoCharacterCards();
                    }}
                    className="wf-btn wf-btn-slate h-8 shrink-0 !rounded-lg gap-0.5 px-2.5 text-[11px]"
                  >
                    <span>角色</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )}

            {/* Row 3: Concise Rules Summary (Core 1-line tuple + active non-default deviations only) */}
            <div
              role={onLaunchConfigChange ? 'button' : undefined}
              tabIndex={onLaunchConfigChange ? 0 : undefined}
              onClick={onLaunchConfigChange ? () => setRulesDrawerOpen(true) : undefined}
              onKeyDown={
                onLaunchConfigChange
                  ? (e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setRulesDrawerOpen(true);
                      }
                    }
                  : undefined
              }
              className={`px-3 py-2.5 transition ${
                onLaunchConfigChange ? 'cursor-pointer hover:bg-[var(--wf-bg-card)]' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="flex min-w-0 items-center gap-2">
                  <SlidersHorizontal className="h-4 w-4 shrink-0 text-[color:var(--skin-accent-strong)]" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 font-black text-[var(--wf-ink)]">
                      <span className="truncate">
                        {diffLabelZh} · {effectiveBattleFormat === 'DOUBLES' ? '双打' : '单打'} ·{' '}
                        {effectiveReleaseOnFaint ? '濒死放生' : '休闲模式'}
                      </span>
                      {effectivePatchMode && (
                        <span
                          className="inline-flex shrink-0 items-center"
                          title="补丁模式"
                          aria-label="补丁模式"
                        >
                          <PatchModeIcon variant="badge" className="h-4.5 w-4.5" />
                        </span>
                      )}
                    </div>
                    {activeGimmickNames.length > 0 && (
                      <div className="mt-0.5 truncate text-[10px] font-black text-[#ec4899] dark:text-[#f472b6]">
                        机制：{activeGimmickNames.join(' · ')}
                      </div>
                    )}
                  </div>
                </div>
                {onLaunchConfigChange && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setRulesDrawerOpen(true);
                    }}
                    className="wf-btn wf-btn-slate h-8 shrink-0 !rounded-lg gap-0.5 px-2.5 text-[11px]"
                  >
                    <span>配置</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {hasActiveRuleDeviations && (
                <div className="mt-2 flex flex-wrap gap-1.5 border-t border-[var(--wf-border-card)] pt-2">
                  {effectiveRainbowMode && (
                    <span className="rounded-full bg-gradient-to-r from-[#ec4899]/18 via-[#f59e0b]/18 to-[#06b6d4]/18 px-2 py-0.5 text-[10px] font-black text-[#c026d3] dark:text-[#f0abfc]">
                      彩虹模式
                    </span>
                  )}
                  {hasActiveEnemyGimmickBonus && (
                    <span className="rounded-full bg-[#e11d48]/15 px-2 py-0.5 text-[10px] font-black text-[#e11d48] dark:text-[#fda4af]">
                      敌方机制 +30%
                    </span>
                  )}
                  {effectiveBagWipe && (
                    <span className="rounded-full bg-slate-500/15 px-2 py-0.5 text-[10px] font-black text-[var(--wf-ink-muted)]">
                      裸包开局
                    </span>
                  )}
                  {!effectiveEvGain && (
                    <span className="rounded-full bg-[#0284c7]/15 px-2 py-0.5 text-[10px] font-black text-[#0284c7] dark:text-[#7dd3fc]">
                      关 EV
                    </span>
                  )}
                  {labDexRulesUnlocked && effectiveDifficulty !== 'BRUTAL' && launchConfig.overLevel && (
                    <span className="rounded-full bg-[#f59e0b]/15 px-2 py-0.5 text-[10px] font-black text-[#d97706] dark:text-[#fbbf24]">
                      允许超限
                    </span>
                  )}
                  {hardDiffUnlocked && launchConfig.seed.trim() && (
                    <span className="font-pixel-num rounded-full bg-[color:var(--skin-accent)]/15 px-2 py-0.5 text-[10px] font-black text-[#0f766e] dark:text-[color:var(--skin-accent-light)]">
                      种子 {launchConfig.seed.trim()}
                    </span>
                  )}
                  {lockedUniqueOffers.length > 0 && (
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-black ${
                        hasExoticLocked
                          ? 'bg-rose-500/18 text-rose-700 dark:text-rose-300'
                          : 'bg-violet-500/15 text-violet-700 dark:text-violet-300'
                      }`}
                    >
                      <UniqueIcon
                        rarity={hasExoticLocked ? 'EXOTIC' : 'EPIC'}
                        className="h-3 w-3"
                      />
                      <span className="inline-flex flex-wrap items-center gap-0.5">
                        <span>独特追踪：</span>
                        {lockedUniqueOffers.map((o, i) => (
                          <span key={o.id} className="inline-flex items-center gap-0.5">
                            {i > 0 && <span>、</span>}
                            {o.isShiny && <ShinyIcon className="h-3 w-3 shrink-0" />}
                            <span>{getSpeciesZh(o.speciesId, o.name)}</span>
                            <ExoticTraitTag source={o} compact />
                          </span>
                        ))}
                      </span>
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Sticky Bottom Launch Bar (Only shown once starter is adopted — zero duplicate adopt button!) */}
      {!needsFirstAdopt && (
        <div className="shrink-0 border-t-2 border-[var(--wf-border-panel)] bg-[var(--wf-bg-panel)] px-3.5 py-2.5">
          {confirmContractEmbark && contractPreflight && !contractPreflight.ok && (
            <div className="mb-2 flex items-center justify-between gap-2 rounded-lg bg-rose-500/12 px-2.5 py-1.5 text-[10.5px] font-black text-[#be123c] dark:text-[#fda4af]">
              <span>当前阵容将使角色试炼失效，仍要出发？</span>
              <button
                type="button"
                onClick={() => setConfirmContractEmbark(false)}
                className="shrink-0 underline"
              >
                取消
              </button>
            </div>
          )}
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={loading || !profileHydrated}
              onClick={() => {
                if (contractPreflight && !contractPreflight.ok && !confirmContractEmbark) {
                  setConfirmContractEmbark(true);
                  return;
                }
                setConfirmContractEmbark(false);
                handleClickEmbark();
              }}
              className={`wf-btn h-12 flex-1 gap-2 text-sm ${
                confirmContractEmbark && contractPreflight && !contractPreflight.ok
                  ? 'wf-btn-danger'
                  : 'wf-btn-gold'
              }`}
            >
              <Play className="h-4 w-4 fill-current" />
              {loading
                ? '生成路径中…'
                : confirmContractEmbark && contractPreflight && !contractPreflight.ok
                  ? '确认破约出发'
                  : '出发冒险！'}
            </button>
            <button
              type="button"
              disabled={loading || !profileHydrated}
              onClick={() => setEmbarkStep('pick_random')}
              title="本局临时 3 选 1，不影响原搭档"
              className="wf-btn wf-btn-cyan h-12 shrink-0 gap-1 px-3 text-xs"
            >
              <Dices className="h-4 w-4" />
              <span>随机搭档</span>
            </button>
          </div>
        </div>
      )}

      {/* 1-Tap Out-of-Run Partner Cultivation Sheet */}
      {cultivatingMon && profile && (
        <Suspense fallback={null}>
          <PartnerCultivationSheet
            profile={profile}
            monUid={cultivatingMon.uid}
            initialTab={cultivatingMon.tab ?? 'iv'}
            onProfileUpdated={onProfileUpdated}
            onClose={() => setCultivatingMon(null)}
            onGoTown={onGoTown}
          />
        </Suspense>
      )}

      {/* Clean 2-Column 10-Generation Selector Modal */}
      {genModalOpen && onLaunchConfigChange && (
        <WfModal
          variant="sheet"
          onClose={() => setGenModalOpen(false)}
          panelClassName="max-h-[90dvh] max-w-md p-3.5 sm:!rounded-2xl"
          title={
            <>
              <Sparkles className="h-4 w-4 text-[#0284c7] dark:text-[#7dd3fc]" />
              <span>选择冒险世代</span>
              <span className="font-pixel-num rounded-full bg-[var(--wf-seg-bg)] px-2 py-0.5 text-[10px] font-black text-[var(--wf-ink-muted)]">
                {generationsUnlocked ? `${clearedGenCount}/9` : '首通解锁'}
              </span>
            </>
          }
        >
            <div className="grid grid-cols-2 gap-2 overflow-y-auto pr-0.5">
              {GENERATIONS_CATALOG.map((gen) => {
                const locked = gen.id !== 'modern' && !generationsUnlocked;
                const active = effectiveGen.id === gen.id;
                const cleared = gen.id !== 'modern' && clearedGenSet.has(gen.id);
                const rewardCard = gen.unlockCardId ? getCharacterCardById(gen.unlockCardId) : null;

                return (
                  <button
                    key={gen.id}
                    type="button"
                    disabled={locked}
                    onClick={() => {
                      onLaunchConfigChange({
                        ...launchConfig,
                        pokedexVariant: gen.pokedexVariantKey,
                      });
                      setGenModalOpen(false);
                    }}
                    className={`flex flex-col justify-between rounded-xl p-2.5 text-left transition ${
                      active
                        ? 'bg-[color:var(--skin-accent)]/12 ring-2 ring-[color:var(--skin-accent)]'
                        : locked
                          ? 'bg-[var(--wf-seg-bg)] opacity-60'
                          : 'bg-[var(--wf-bg-card)] active:scale-[0.98]'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <TrainerAvatar
                        sprite={gen.representativeSprite}
                        alt={gen.nameZh}
                        variant="trainer"
                        className={`h-11 w-11 shrink-0 ${locked ? 'grayscale' : ''}`}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1">
                          <span
                            className="wf-keep-white rounded px-1.5 py-[1px] text-[10px] font-black text-white"
                            style={{ backgroundColor: gen.accentHex }}
                          >
                            {gen.badgeZh}
                          </span>
                          {locked && <Lock className="h-3 w-3 shrink-0 text-[var(--wf-ink-muted)]" />}
                        </div>
                        <div className="mt-0.5 truncate text-xs font-black text-[var(--wf-ink)]">
                          {gen.nameZh}
                        </div>
                        <div className="font-pixel-num text-[10px] font-bold text-[var(--wf-ink-muted)]">
                          {gen.speciesCount} 种
                        </div>
                      </div>
                    </div>

                    <div className="mt-2 flex items-center justify-between gap-1 text-[10px] font-black">
                      {cleared ? (
                        <span className="inline-flex items-center gap-0.5 text-[#b45309] dark:text-[#fbbf24]">
                          <Crown className="h-3 w-3 shrink-0" aria-hidden="true" />
                          <span>已制霸</span>
                        </span>
                      ) : rewardCard ? (
                        <span className="inline-flex min-w-0 items-center gap-0.5 text-[#0369a1] dark:text-[#7dd3fc]">
                          <IdCard className="h-3 w-3 shrink-0" aria-hidden="true" />
                          <span className="truncate">{rewardCard.nameZh}</span>
                        </span>
                      ) : (
                        <span className="text-[color:var(--skin-accent-ink)] dark:text-[color:var(--skin-accent-light)]">全世代</span>
                      )}
                      {active && (
                        <span className="inline-flex shrink-0 items-center gap-0.5 text-[color:var(--skin-accent-ink)] dark:text-[color:var(--skin-accent-light)]">
                          <Check className="h-3 w-3" />
                          当前
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
        </WfModal>
      )}

      {/* Quick In-Adventure Rules Drawer */}
      {rulesDrawerOpen && onLaunchConfigChange && (() => {
        const activeGimmicks = launchConfig.enabledGimmicks ?? [];

        const toggleGimmick = (id: BattleGimmickId) => {
          const meta = FRONTIER_PEDESTALS_CATALOG.find((p) => p.id === id);
          if (meta) setRulesFocusTip(`${meta.itemNameZh}：${meta.descZh}`);
          const next = activeGimmicks.includes(id)
            ? activeGimmicks.filter((g) => g !== id)
            : [...activeGimmicks, id];
          onLaunchConfigChange({ ...launchConfig, enabledGimmicks: next });
        };

        return (
          <WfModal
            variant="sheet"
            onClose={() => setRulesDrawerOpen(false)}
            panelClassName="max-h-[90dvh] pb-3.5 pt-2.5"
            title={
              <>
                <SlidersHorizontal className="h-4 w-4 text-[color:var(--skin-accent-ink)] dark:text-[color:var(--skin-accent-light)]" />
                <span>冒险规则</span>
                {bountyMult > 1 && (
                  <span className="font-pixel-num rounded-full bg-[#ff9421]/15 px-2 py-0.5 text-[10px] font-black text-[#c2410c] dark:text-[#fdba74]">
                    赏金 {bountyMult.toFixed(2)}×
                  </span>
                )}
              </>
            }
          >
              {rulesFocusTip && (
                <div className="mb-2 rounded-xl bg-[color:var(--skin-accent)]/12 px-2.5 py-1.5 text-[10.5px] font-bold text-[color:var(--skin-accent-ink)] dark:text-[color:var(--skin-accent-light)]">
                  {rulesFocusTip}
                </div>
              )}

              <div className="flex flex-col gap-3 overflow-y-auto pr-0.5 text-xs">
                {/* 1. Difficulty — Segmented Track */}
                <div>
                  <div className="mb-1 flex items-center justify-between text-[11px] font-black text-[var(--wf-ink-muted)]">
                    <span>难度</span>
                    {effectiveDifficulty === 'EASY' && (
                      <span className="rounded-full bg-[var(--wf-seg-bg)] px-2 py-0.5 text-[10px] font-black text-[var(--wf-ink-muted)]">
                        不计榜
                      </span>
                    )}
                  </div>
                  <WfSegment
                    size="sm"
                    value={effectiveDifficulty}
                    onChange={(nextDiff) => {
                      const locked = nextDiff === 'BRUTAL' && !hardDiffUnlocked;
                      if (locked) {
                        setRulesFocusTip('残酷难度：需在城镇「城镇广场」升级「对战学院」解锁');
                        return;
                      }
                      setRulesFocusTip(
                        nextDiff === 'EASY' ? '休闲模式：不计入榜单、名人堂与冠军连战' : null
                      );
                      onLaunchConfigChange({
                        ...launchConfig,
                        difficulty: nextDiff,
                        ...(nextDiff === 'BRUTAL' ? { overLevel: false } : {}),
                      });
                    }}
                    options={DIFFICULTIES.map((d) => ({
                      id: d.id,
                      label: d.label,
                      activeTone: 'gold',
                      locked: d.id === 'BRUTAL' && !hardDiffUnlocked,
                    }))}
                  />
                </div>

                {/* 2. Format — Segmented Track */}
                <div>
                  <div className="mb-1 text-[11px] font-black text-[var(--wf-ink-muted)]">赛制</div>
                  <WfSegment
                    size="sm"
                    value={effectiveBattleFormat}
                    onChange={(fmt) => {
                      const locked = fmt === 'DOUBLES' && !doublesUnlocked;
                      if (locked) {
                        setRulesFocusTip('双打 2v2：需在城镇「城镇广场」升级「对战学院」解锁');
                        return;
                      }
                      setRulesFocusTip(null);
                      onLaunchConfigChange({ ...launchConfig, battleFormat: fmt });
                    }}
                    options={[
                      { id: 'SINGLES', label: '单打 1v1', activeTone: 'cyan' },
                      {
                        id: 'DOUBLES',
                        label: '双打 2v2',
                        activeTone: 'cyan',
                        locked: !doublesUnlocked,
                      },
                    ]}
                  />
                </div>

                {/* 3. Rule Toggles (Unified Name + Switch rows & 2-Segment Faint Mode) */}
                <div className="space-y-2 border-t border-[var(--wf-border-card)] pt-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-black text-[var(--wf-ink-muted)]">濒死处理</span>
                    <WfSegment
                      size="sm"
                      value={launchConfig.releaseOnFaint ? 'classic' : 'casual'}
                      onChange={(v) => {
                        const nextVal = v === 'classic';
                        setRulesFocusTip(
                          nextVal
                            ? '经典放生：战斗中濒死的宝可梦战后永久离队'
                            : '休闲保留：濒死宝可梦保留在队伍中，不放生'
                        );
                        onLaunchConfigChange({ ...launchConfig, releaseOnFaint: nextVal });
                      }}
                      options={[
                        { id: 'casual', label: '休闲 · 保留', activeTone: 'cyan' },
                        { id: 'classic', label: '经典 · 放生', activeTone: 'rose' },
                      ]}
                      className="w-52"
                    />
                  </div>

                  <div className="flex min-h-10 items-center justify-between gap-2 border-t border-[var(--wf-border-card)] pt-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-black text-[var(--wf-ink)]">
                      <PatchModeIcon variant="badge" className="h-4 w-4 shrink-0" />
                      <span>补丁模式</span>
                    </span>
                    <button
                      type="button"
                      role="switch"
                      disabled={patchModeBusy}
                      aria-checked={effectivePatchMode}
                      aria-label="补丁模式"
                      onClick={async () => {
                        if (patchModeBusy) return;
                        const prevVal = effectivePatchMode;
                        const nextVal = !prevVal;
                        setPatchModeBusy(true);
                        onLaunchConfigChange({ ...launchConfig, patchMode: nextVal });
                        try {
                          if (onTogglePatchMode) {
                            const err = await onTogglePatchMode(nextVal);
                            if (err) {
                              onLaunchConfigChange({ ...launchConfig, patchMode: prevVal });
                              setRulesFocusTip(`切换失败：${err}`);
                              return;
                            }
                          }
                          setRulesFocusTip(
                            nextVal
                              ? '补丁模式：启用原版 825 只物种改版与 95 个招式调整（含冻伤与进化简化）'
                              : '标准模式：恢复官方默认物种属性、种族值、特性与招式'
                          );
                        } finally {
                          setPatchModeBusy(false);
                        }
                      }}
                      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition before:absolute before:-inset-x-1 before:-inset-y-2 before:content-[''] disabled:opacity-50 ${
                        effectivePatchMode ? 'bg-[#7c3aed]' : 'bg-slate-400/50 dark:bg-slate-600'
                      }`}
                    >
                      <span
                        className={`h-6 w-6 rounded-full bg-slate-50 shadow-xs transition-transform dark:bg-slate-200 ${
                          effectivePatchMode ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  <div className="flex min-h-10 items-center justify-between gap-2 border-t border-[var(--wf-border-card)] pt-2">
                    <span className="text-[11px] font-black text-[var(--wf-ink)]">彩虹模式</span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={effectiveRainbowMode}
                      aria-label="彩虹模式"
                      onClick={() => {
                        const nextVal = !effectiveRainbowMode;
                        setRulesFocusTip(
                          nextVal
                            ? '彩虹模式：馆主、四天王与冠军全混池随机打乱，整局 13 场首领属性全程不重样'
                            : '顺序模式：按 8 道馆 → 4 天王 → 冠军的经典阶段顺序迎战'
                        );
                        onLaunchConfigChange({ ...launchConfig, rainbowMode: nextVal });
                      }}
                      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition before:absolute before:-inset-x-1 before:-inset-y-2 before:content-[''] ${
                        effectiveRainbowMode
                          ? 'bg-gradient-to-r from-[#ec4899] via-[#f59e0b] to-[#06b6d4]'
                          : 'bg-slate-400/50 dark:bg-slate-600'
                      }`}
                    >
                      <span
                        className={`h-6 w-6 rounded-full bg-slate-50 shadow-xs transition-transform dark:bg-slate-200 ${
                          effectiveRainbowMode ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  {!labDexRulesUnlocked ? (
                    <div className="flex items-center justify-between gap-2 border-t border-[var(--wf-border-card)] pt-2 text-[11px]">
                      <span className="inline-flex min-w-0 items-center gap-1.5 font-bold text-[var(--wf-ink-muted)]">
                        <Lock className="h-3 w-3 shrink-0" />
                        <span className="truncate">高阶规则 · 博士实验室解锁</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setRulesDrawerOpen(false);
                          onGoTown('prof_lab');
                        }}
                        className="wf-btn wf-btn-slate h-8 shrink-0 !rounded-lg px-2.5 text-[10.5px]"
                      >
                        前往 →
                      </button>
                    </div>
                  ) : (
                    <div className="divide-y divide-[var(--wf-border-card)] border-t border-[var(--wf-border-card)]">
                      {([
                        {
                          id: 'overLevel',
                          label: '突破等级上限',
                          on: effectiveDifficulty !== 'BRUTAL' && Boolean(launchConfig.overLevel),
                          disabled: effectiveDifficulty === 'BRUTAL',
                          disabledBadge: effectiveDifficulty === 'BRUTAL' ? '残酷禁用' : undefined,
                          onToggle: () => {
                            if (effectiveDifficulty === 'BRUTAL') return;
                            setRulesFocusTip(null);
                            onLaunchConfigChange({ ...launchConfig, overLevel: !launchConfig.overLevel });
                          },
                        },
                        {
                          id: 'evGain',
                          label: '性格与努力值',
                          on: Boolean(launchConfig.evGain ?? true),
                          disabled: false,
                          disabledBadge: undefined,
                          onToggle: () => {
                            setRulesFocusTip(null);
                            onLaunchConfigChange({ ...launchConfig, evGain: !(launchConfig.evGain ?? true) });
                          },
                        },
                        {
                          id: 'bagWipe',
                          label: '裸包开局',
                          on: Boolean(launchConfig.bagWipe),
                          disabled: false,
                          disabledBadge: undefined,
                          onToggle: () => {
                            const next = !launchConfig.bagWipe;
                            setRulesFocusTip(
                              next
                                ? '裸包开局：不带入局外背包与硬币盒，以 5 球 + 1 伤药起步'
                                : '快照带入：带入局外背包、硬币盒与搭档携带物，局后无损恢复'
                            );
                            onLaunchConfigChange({ ...launchConfig, bagWipe: next });
                          },
                        },
                      ]).map((rule) => (
                        <div key={rule.id} className="flex min-h-10 items-center justify-between gap-2 py-1.5">
                          <span className="truncate text-[11px] font-black text-[var(--wf-ink)]">
                            {rule.label}
                          </span>
                          <div className="flex shrink-0 items-center gap-1.5">
                            {rule.disabledBadge && (
                              <span className="rounded-full bg-rose-500/15 px-1.5 py-0.5 text-[9.5px] font-black text-rose-600 dark:text-rose-300">
                                {rule.disabledBadge}
                              </span>
                            )}
                            <button
                              type="button"
                              role="switch"
                              disabled={rule.disabled}
                              aria-checked={rule.on}
                              aria-label={rule.label}
                              onClick={rule.onToggle}
                              className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition before:absolute before:-inset-x-1 before:-inset-y-2 before:content-[''] disabled:opacity-45 ${
                                rule.on ? 'bg-[color:var(--skin-accent)]' : 'bg-slate-400/50 dark:bg-slate-600'
                              }`}
                            >
                              <span
                                className={`h-6 w-6 rounded-full bg-slate-50 shadow-xs transition-transform dark:bg-slate-200 ${
                                  rule.on ? 'translate-x-5' : 'translate-x-0'
                                }`}
                              />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* 4. Custom Seed & Special Challenges (Explicit unlock conditions + deep link to district upgrade tab) */}
                <div className="border-t border-[var(--wf-border-card)] pt-2.5">
                  {hardDiffUnlocked ? (
                    <div className="flex items-center gap-2">
                      <span className="shrink-0 text-[11px] font-black text-[var(--wf-ink-muted)]">种子</span>
                      <input
                        type="text"
                        value={launchConfig.seed}
                        onChange={(e) => onLaunchConfigChange({ ...launchConfig, seed: e.target.value })}
                        placeholder="留空随机生成"
                        className="h-9 min-w-0 flex-1 rounded-xl border border-[var(--wf-border-panel)] bg-[var(--wf-bg-card)] px-2.5 text-xs font-bold text-[var(--wf-ink)] placeholder:text-[var(--wf-ink-muted)] focus:border-[color:var(--skin-accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--skin-accent)]/40"
                      />
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="inline-flex min-w-0 items-center gap-1.5 font-bold text-[var(--wf-ink-muted)]">
                        <Lock className="h-3 w-3 shrink-0" />
                        <span className="truncate">自定义种子 · 城镇广场升「对战学院」</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setRulesDrawerOpen(false);
                          onGoTown('town_square');
                        }}
                        className="wf-btn wf-btn-slate h-8 shrink-0 !rounded-lg px-2.5 text-[10.5px]"
                      >
                        前往 →
                      </button>
                    </div>
                  )}
                </div>

                {/* 5. Special Challenges */}
                <div className="border-t border-[var(--wf-border-card)] pt-2.5">
                  {campaignsUnlocked ? (
                    <>
                      <div className="mb-1.5 text-[11px] font-black text-[var(--wf-ink-muted)]">特殊挑战</div>
                      <div className="flex flex-wrap gap-1.5">
                        {CAMPAIGNS_CATALOG.map((camp) => {
                          const active = effectiveCampaign.id === camp.id;
                          return (
                            <button
                              key={camp.id}
                              type="button"
                              onClick={() => {
                                setRulesFocusTip(`${camp.nameZh}：${camp.descZh}`);
                                onLaunchConfigChange({ ...launchConfig, campaignId: camp.id });
                              }}
                              className={`inline-flex min-h-8 items-center gap-1 rounded-xl px-2.5 py-1 text-[10.5px] font-black transition ${
                                active
                                  ? 'wf-keep-white bg-[#ff9421] text-white shadow-xs'
                                  : 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)]'
                              }`}
                            >
                              {camp.nameZh}
                              {camp.scoreBonusPct > 0 && (
                                <span className={`font-pixel-num text-[9.5px] ${active ? 'opacity-90' : 'text-[#b45309] dark:text-[#fbbf24]'}`}>
                                  +{Math.round(camp.scoreBonusPct * 100)}%
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </>
                  ) : (
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="inline-flex min-w-0 items-center gap-1.5 font-bold text-[var(--wf-ink-muted)]">
                        <Lock className="h-3 w-3 shrink-0 text-[#c2410c] dark:text-[#fbbf24]" />
                        <span className="truncate">特殊挑战 · 城镇广场升「挑战沙盘」</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setRulesDrawerOpen(false);
                          onGoTown('town_square');
                        }}
                        className="wf-btn wf-btn-slate h-8 shrink-0 !rounded-lg px-2.5 text-[10.5px]"
                      >
                        前往 →
                      </button>
                    </div>
                  )}
                </div>

                {/* 6. Battle Gimmicks */}
                <div className="border-t border-[var(--wf-border-card)] pt-2.5">
                  {frontierBuilt ? (
                    <div className="flex flex-col gap-2">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-black text-[#db2777] dark:text-[#f472b6]">对战机制</span>
                        {unlockedGimmicks.length < FRONTIER_PEDESTALS_CATALOG.length && (
                          <button
                            type="button"
                            onClick={() => {
                              setRulesDrawerOpen(false);
                              onGoTown('challenge_frontier');
                            }}
                            className="text-[10px] font-black text-[#0f766e] dark:text-[color:var(--skin-accent-light)]"
                          >
                            建造台座 →
                          </button>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {FRONTIER_PEDESTALS_CATALOG.map((p) => {
                          const unlocked = unlockedGimmicks.includes(p.id);
                          const active = unlocked && activeGimmicks.includes(p.id);
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => {
                                if (!unlocked) {
                                  setRulesFocusTip(`挑战前沿 · 建造「${p.nameZh}台座」后解锁`);
                                  return;
                                }
                                toggleGimmick(p.id);
                              }}
                              className={`inline-flex h-8 items-center gap-1 rounded-xl px-2.5 text-[10.5px] font-black transition ${
                                !unlocked
                                  ? 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)] opacity-65'
                                  : active
                                    ? 'wf-keep-white text-white shadow-xs'
                                    : 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)]'
                              }`}
                              style={active ? { backgroundColor: p.accentHex } : undefined}
                            >
                              {!unlocked ? <Lock className="h-2.5 w-2.5" /> : <GimmickIcon kind={p.id} className="h-3.5 w-3.5" />}
                              {p.nameZh}
                            </button>
                          );
                        })}
                      </div>
                      {unlockedGimmicks.length > 0 && (
                        <div className="flex min-h-9 items-center justify-between gap-2 border-t border-[var(--wf-border-card)] pt-2">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[11px] font-black text-[var(--wf-ink)]">敌方机制解放</span>
                            <span className="font-pixel-num rounded-full bg-[#f59e0b]/15 px-1.5 py-0.5 text-[10px] font-black text-[#b45309] dark:text-[#fbbf24]">
                              赏金/建材 +30%
                            </span>
                          </div>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={Boolean(launchConfig.enemyGimmicksEnabled)}
                            aria-label="敌方机制解放"
                            onClick={() => {
                              const nextOn = !launchConfig.enemyGimmicksEnabled;
                              setRulesFocusTip(
                                nextOn
                                  ? '敌方机制解放：强敌与馆主启用特殊机制，赏金与建材 +30%'
                                  : null
                              );
                              onLaunchConfigChange({
                                ...launchConfig,
                                enemyGimmicksEnabled: nextOn,
                              });
                            }}
                            className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition before:absolute before:-inset-x-1 before:-inset-y-2 before:content-[''] ${
                              launchConfig.enemyGimmicksEnabled ? 'bg-[#e11d48]' : 'bg-slate-400/50 dark:bg-slate-600'
                            }`}
                          >
                            <span
                              className={`h-6 w-6 rounded-full bg-slate-50 shadow-xs transition-transform dark:bg-slate-200 ${
                                launchConfig.enemyGimmicksEnabled ? 'translate-x-5' : 'translate-x-0'
                              }`}
                            />
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="inline-flex min-w-0 items-center gap-1.5 font-bold text-[var(--wf-ink-muted)]">
                        <Lock className="h-3 w-3 shrink-0 text-[#db2777] dark:text-[#f472b6]" />
                        <span className="truncate">对战机制 · 首通名人堂后建「挑战前沿」</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setRulesDrawerOpen(false);
                          onGoTown('challenge_frontier');
                        }}
                        className="wf-btn wf-btn-slate h-8 shrink-0 !rounded-lg px-2.5 text-[10.5px]"
                      >
                        前往 →
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-3 border-t border-[var(--wf-border-card)] pt-2.5">
                <button
                  type="button"
                  onClick={() => setRulesDrawerOpen(false)}
                  className="wf-btn wf-btn-emerald h-10 w-full text-xs"
                >
                  完成配置
                </button>
              </div>
          </WfModal>
        );
      })()}

      {/* Starter / Partner Picker Bottom Sheet Drawer */}
      {starterPickerOpen && (
        <WfModal
          variant="sheet"
          onClose={() => setStarterPickerOpen(false)}
          panelClassName="max-h-[90dvh]"
          title={
            <>
              <span>{pickerTargetSlot === 'partner' ? '选择双打副搭档' : '选择搭档'}</span>
              <span className="font-pixel-num rounded-full bg-[color:var(--skin-accent)]/15 px-2 py-0.5 text-[10px] font-black text-[color:var(--skin-accent-ink)] dark:text-[color:var(--skin-accent-light)]">
                Lv.{entryStartLevel}
              </span>
            </>
          }
        >
            {/* Safari Zone Tabs: Regular vs Legends Cave */}
            <WfSegment
              size="sm"
              value={safariZoneTab}
              onChange={setSafariZoneTab}
              options={[
                {
                  id: 'regular',
                  label: '常规原野区',
                  badge: starterPool.filter((s) => !s.isLegendary).length,
                  activeTone: 'cyan',
                },
                {
                  id: 'legends',
                  label: '传说洞窟',
                  badge: starterPool.filter((s) => s.isLegendary).length,
                  activeTone: 'gold',
                },
              ]}
            />

            {safariZoneTab === 'legends' && !hasHubUpgrade(profile?.hubUpgrades, 'hub_safari_legends') && (
              <div className="mt-2 text-[11px] font-bold text-[#c2410c] dark:text-[#fbbf24]">
                城镇建造传说洞窟或捕获传说后解锁
              </div>
            )}

            <div className="mt-2.5 flex flex-col gap-2">
              <WfSearchInput
                value={starterQuery}
                onChange={setStarterQuery}
                placeholder="搜索名称 / 属性 / 编号"
                inputClassName="h-9 rounded-xl"
              />
              {starterTypes.length > 1 && (
                <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
                  <button
                    type="button"
                    onClick={() => setStarterType('ALL')}
                    className={`min-h-7 shrink-0 rounded-full px-2.5 py-1 text-[10.5px] font-black ${
                      starterType === 'ALL'
                        ? 'wf-keep-white bg-[color:var(--skin-accent)] text-white'
                        : 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)]'
                    }`}
                  >
                    全部
                  </button>
                  {starterTypes.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setStarterType(t)}
                      className={`min-h-7 shrink-0 rounded-full px-2.5 py-1 text-[10.5px] font-black ${
                        starterType === t
                          ? 'wf-keep-white bg-[color:var(--skin-accent)] text-white'
                          : 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)]'
                      }`}
                    >
                      {getTypeZh(t)}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="mt-3 grid flex-1 grid-cols-3 gap-2 overflow-y-auto pb-2">
              {(() => {
                const zoneList = filteredStarters.filter((s) =>
                  safariZoneTab === 'legends' ? s.isLegendary : !s.isLegendary
                );
                if (zoneList.length === 0) {
                  return (
                    <div className="col-span-3 py-8 text-center text-xs font-bold text-[var(--wf-ink-muted)]">
                      {safariZoneTab === 'legends' ? '暂无传说宝可梦' : '无匹配搭档'}
                    </div>
                  );
                }
                const speciesTotals = new Map<string, number>();
                for (const item of zoneList) {
                  speciesTotals.set(item.id, (speciesTotals.get(item.id) ?? 0) + 1);
                }
                const speciesSeen = new Map<string, number>();
                return zoneList.map((sp) => {
                  const dupTotal = speciesTotals.get(sp.id) ?? 1;
                  const dupIndex = (speciesSeen.get(sp.id) ?? 0) + 1;
                  speciesSeen.set(sp.id, dupIndex);
                  const sameAsStarter = sp.uid && selectedStarterMeta?.uid
                    ? sp.uid === selectedStarterMeta.uid
                    : sp.id === selectedStarterMeta?.id;
                  const sameAsPartner = sp.uid && selectedPartnerMeta?.uid
                    ? sp.uid === selectedPartnerMeta.uid
                    : sp.id === daycarePartnerId;
                  const active = pickerTargetSlot === 'partner' ? sameAsPartner : sameAsStarter;
                  const occupiedByOther = pickerTargetSlot === 'partner' && sameAsStarter;
                  return (
                    <button
                      key={sp.uid ?? sp.id}
                      type="button"
                      disabled={occupiedByOther}
                      onClick={() => {
                        void handleSelectOwnedSlot(pickerTargetSlot, sp.id, sp.uid);
                        setStarterPickerOpen(false);
                      }}
                      className={`relative flex flex-col items-center rounded-xl bg-[var(--wf-bg-card)] p-2 transition active:scale-95 disabled:opacity-45 ${
                        active ? 'ring-2 ring-[color:var(--skin-accent)]' : ''
                      }`}
                    >
                      <div className="absolute left-1.5 top-1.5 flex items-center gap-0.5">
                        <ItemSprite itemKey={sp.pokeball} className="h-3.5 w-3.5" />
                        {sp.item && <ItemSprite itemKey={sp.item} className="h-3.5 w-3.5" />}
                      </div>
                      {occupiedByOther ? (
                        <span className="wf-keep-white absolute right-1 top-1 rounded bg-[color:var(--skin-accent)] px-1 text-[10px] font-black text-white">
                          搭档
                        </span>
                      ) : (
                        <div className="absolute right-1.5 top-1.5 flex items-center gap-0.5">
                          {sp.shiny && <ShinyIcon className="h-3.5 w-3.5" pulse />}
                          {sp.isUniqueVariant && <UniqueBadge rarity={sp.uniqueMeta?.rarity} iconOnly compact />}
                        </div>
                      )}
                      <PokemonSprite
                        speciesId={sp.id}
                        dexNum={sp.dexNum || undefined}
                        shiny={sp.shiny}
                        costumeId={sp.uniqueMeta?.exoticTemplateId}
                        variant="sky-gen9"
                        className="h-14 w-14"
                      />
                      <span className="mt-1 max-w-full truncate text-xs font-black text-[var(--wf-ink)]">
                        {sp.zhName}
                        {dupTotal > 1 ? ` #${dupIndex}` : ''}
                      </span>
                      <ExoticTraitTag source={sp.uniqueMeta} compact className="mt-0.5" />
                      <span className="mt-0.5 max-w-full truncate text-[10px] font-bold text-[var(--wf-ink-muted)]">
                        {sp.nature ? getNatureZh(sp.nature) : sp.types.map((t) => getTypeZh(t)).join('/')}
                        {sp.ivTotal !== null ? ` · ${sp.ivTotal}` : ''}
                      </span>
                      {dupTotal > 1 && sp.ability && (
                        <span className="max-w-full truncate text-[10px] font-bold text-[color:var(--skin-accent-strong)] dark:text-[color:var(--skin-accent-light)]">
                          {getAbilityZh(sp.ability, sp.ability)}
                        </span>
                      )}
                    </button>
                  );
                });
              })()}
            </div>
        </WfModal>
      )}

      {/* First-time Prof Lab Initial Partner Adoption (empty PC Box only) */}
      {firstAdoptOpen && needsFirstAdopt && (
        <Suspense fallback={null}>
          <InitialStarterModal
            pokedexVariant={effectiveGen.pokedexVariantKey}
            profileId={profile?.id}
            mode="initial_adopt"
            onClose={() => setFirstAdoptOpen(false)}
            onClaim={async (choice: StarterBlindBoxOption) => {
              const activeProfile = profile ?? (await ensureProfile());
              if (!activeProfile) return;
              const res = await apiFetch(`/api/profile/${activeProfile.id}/claim-starter`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ speciesId: choice.speciesId, shiny: choice.shiny }),
              });
              if (res.ok) {
                const data = (await res.json()) as { profile: PlayerProfile };
                onProfileUpdated(data.profile);
                setStarterId(choice.speciesId);
              } else {
                const err = (await res.json().catch(() => null)) as { error?: string } | null;
                setLaunchError(err?.error ?? '领养首位搭档失败');
              }
              setFirstAdoptOpen(false);
            }}
          />
        </Suspense>
      )}

      {/* One-Shot 3-Ball Random Starter Preview: closing/Esc cancels cleanly without starting a run */}
      {embarkStep === 'pick_random' && selectedStarterMeta && (
        <Suspense fallback={null}>
          <InitialStarterModal
            pokedexVariant={effectiveGen.pokedexVariantKey}
            profileId={profile?.id}
            patchMode={effectivePatchMode}
            mode="embark_random"
            cancelLabel="返回"
            fallbackEmbarkLabel={`带「${selectedStarterMeta.zhName}」出发`}
            onClose={() => {
              setEmbarkStep(null);
            }}
            onFallbackEmbark={async () => {
              if (contractPreflight && !contractPreflight.ok) {
                setEmbarkStep(null);
                setConfirmContractEmbark(true);
                return;
              }
              await executeStartRun();
            }}
            onClaim={async (choice: StarterBlindBoxOption, unchosenIds: string[]) => {
              await executeStartRun({ choice, unchosenIds });
            }}
          />
        </Suspense>
      )}

      {christmasModalOpen && profile && (
        <Suspense fallback={null}>
          <ChristmasEventModal
            profile={profile}
            launching={loading}
            onStartExpedition={async () => {
              setChristmasModalOpen(false);
              await executeStartChristmasRun();
            }}
            onProfileUpdated={onProfileUpdated}
            onClose={() => setChristmasModalOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
}
