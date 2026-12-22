import { Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  canReachKantoOriginSpecies,
  getDexMoveLearnPreview,
  getDexSpeciesById,
  getEffectiveSpeciesBst,
  getSpeciesForwardLineageTypes,
  getSpeciesLineageIds,
  isLegendaryOrMythicalSpecies,
} from '@rogue/battle-adapter/dex';
import type { StarterBlindBoxOption } from '@rogue/battle-adapter';
import {
  CAMPAIGNS_CATALOG,
  countClearedOrthodoxGenerations,
  explainPostRunHubRewards,
  FRONTIER_PEDESTALS_CATALOG,
  GENERATIONS_CATALOG,
  getCampaignById,
  getCharacterCardById,
  getTrainerLookById,
  getCharmCurseMeta,
  getGimmickRequirementForHeldItem,
  getHeldItemMeta,
  getHeldItemZh,
  getMaxPartySize,
  getProgressSyncTargetLevel,
  getUniqueLabMaxLocked,
  getUnlockedGimmicks,
  getWildIvFloorBonus,
  hasHubUpgrade,
  isCampaignsUnlocked,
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
import {
  getAbilityZh,
  getCategoryZh,
  getMoveZh,
  getNatureZh,
  getRawPatchModeSpecies,
  getSpeciesZh,
  getTypeZh,
} from '@rogue/assets/client';
import type {
  AchievementUnlockNotice,
  AdventureNode,
  BattleGimmickId,
  DifficultyPreset,
  EnterNodeResponse,
  FallenMonRecord,
  GameshowSessionView,
  NodeEventOption,
  PlayerProfile,
  RogueMonInstance,
  RunLaunchConfig,
  RunState,
  ShopItemDefinition,
} from '@rogue/shared';
import {
  AlertTriangle,
  ArrowLeftRight,
  Check,
  ChevronRight,
  Coins,
  Crown,
  Dices,
  Droplets,
  Flame,
  IdCard,
  Lock,
  Pencil,
  Play,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Swords,
  TrendingUp,
  Trophy,
  Volume2,
} from 'lucide-react';
import { AdventurePathMap } from '../components/AdventurePathMap';
import { getShortWeatherZh, useLiveBattleField } from '../utils/battleField';
import { uiPrefs } from '../utils/uiPrefs';
import { EmbarkRevealOverlay } from '../components/EmbarkRevealOverlay';
import { AdventureRecovery, AdventureRecoveryPanel, lazyAdventure as lazy } from '../components/AdventureRecovery';
import type { BattleFinishPayload } from '../components/BattleArena';
import { GimmickIcon, PatchModeIcon } from '../components/BattleIcons';
import { resolveBattleBiome, triggerHaptic } from '../components/battleStageThemes';
import {
  TacticalActionConsole,
  TacticalInfoCard,
  TacticalSceneShell,
  TacticalStageFrame,
} from '../components/TacticalSceneShell';
import { DarkDealGraveyardStageArt, ShrineAltarStageArt } from '../components/SpecialRoomStageArt';
import { ItemSprite } from '../components/ItemSprite';
import { RunCharmsCursesTrigger } from '../components/RunCharmsCursesTrigger';
import { RunHudHeader } from '../components/RunHudHeader';
import { ReststopShopView, type ShopBuyOptions } from '../components/ReststopShopView';
import type { CultivationTab } from '../components/PartnerCultivationSheet';
import { PartyMonCard } from '../components/PartyMonCard';
import type { PrepTab } from '../components/PartyPrepDrawer';
import { PokemonSprite } from '../components/PokemonSprite';
import { PrepTriggerButton } from '../components/PrepTriggerButton';
import type { PartyReadyEvoEntry } from '../utils/partyEvolution';
import { FramedTrainerAvatar } from '../components/FramedTrainerAvatar';
import { ShinyIcon } from '../components/ShinyIcon';
import { TrainerAvatar } from '../components/TrainerAvatar';
import { TypeBadge } from '../components/TypeBadge';
import { UniqueBadge, UniqueIcon } from '../components/UniqueBadge';
import { NoticeBar, WfModal, WfSearchInput, WfSegment } from '../components/WfUi';
import type { TopBarMeta } from '../layouts/MobileViewportShell';
import { battleAudio } from '../utils/battleAudio';
import { getCachedAiConfig, refreshAiConfig } from '../utils/aiConfigClient';
import { resolveMapNodeBattleRole } from '@rogue/battle-adapter/battle';
import { apiFetch, checkpointFetch } from '../utils/basePath';
import { actions, type RecoveredCheckpoint } from '../utils/actionClient';
import { progressUi } from '../data/uiStrings';
import { useBattleEntry } from '../components/BattleEntry';
import { rentalRoster } from '../utils/battleEntry';
import { validProfile } from '../utils/profileSession';
import { validScout, validShop } from '../utils/roomValidation';
import {
  captureReceipt, CheckpointRejected, quickLeadChange, readRunCheckpoint, requestCheckpoint, validEntry, validRun,
  validResultDetails, validQuizSession, validRentalOrder,
  type RoomResult, type RoomStep,
} from '../utils/runRecovery';

const BattleArena = lazy(() =>
  import('../components/BattleArena').then((m) => ({ default: m.BattleArena }))
);
const CatchingContestView = lazy(() =>
  import('../components/CatchingContestView').then((m) => ({ default: m.CatchingContestView }))
);
const HideoutRaidView = lazy(() =>
  import('../components/HideoutRaidView').then((m) => ({ default: m.HideoutRaidView }))
);
const HoneyTreeView = lazy(() =>
  import('../components/HoneyTreeView').then((m) => ({ default: m.HoneyTreeView }))
);
const InitialStarterModal = lazy(() =>
  import('../components/InitialStarterModal').then((m) => ({ default: m.InitialStarterModal }))
);
const PartnerCultivationSheet = lazy(() =>
  import('../components/PartnerCultivationSheet').then((m) => ({ default: m.PartnerCultivationSheet }))
);
const PartyPrepDrawer = lazy(() =>
  import('../components/PartyPrepDrawer').then((m) => ({ default: m.PartyPrepDrawer }))
);
const RouteExploreView = lazy(() =>
  import('../components/RouteExploreView').then((m) => ({ default: m.RouteExploreView }))
);
const VictoryLapArena = lazy(() =>
  import('../components/VictoryLapArena').then((m) => ({ default: m.VictoryLapArena }))
);

const SUBTYPE_LABELS_ZH: Record<string, string> = {
  CALM: '轻松',
  AVERAGE: '标准',
  TOUGH: '险峻',
  SHOP: '商店',
  BATTLE: '训练屋',
  DAYCARE: '培育屋',
  FULL: '综合休整站',
  RIVAL: '劲敌',
  CHAMPION: '冠军战',
};

function formatSubTypeZh(subType?: string): string {
  if (!subType) return '';
  if (SUBTYPE_LABELS_ZH[subType]) return SUBTYPE_LABELS_ZH[subType];
  const gymMatch = /^GYM_(\d+)$/.exec(subType);
  if (gymMatch) return `第${gymMatch[1]}道馆`;
  const eliteMatch = /^ELITE_(\d+)$/.exec(subType);
  if (eliteMatch) return `四天王 ${eliteMatch[1]}`;
  return subType;
}

const DIFFICULTIES: Array<{ id: DifficultyPreset; label: string }> = [
  { id: 'EASY', label: '简单' },
  { id: 'AVERAGE', label: '普通' },
  { id: 'BRUTAL', label: '残酷' },
];

interface AdventureMapPageProps {
  profile: PlayerProfile | null;
  profileHydrated?: boolean;
  saveSyncNonce?: number;
  restoredCheckpoint?: RecoveredCheckpoint;
  ensureProfile: () => Promise<PlayerProfile | null>;
  onProfileUpdated: (profile: PlayerProfile) => void;
  onAchievementsUnlocked: (notices: AchievementUnlockNotice[]) => void;
  onTopBarStatusChange?: (region: string, balls: number, meta?: TopBarMeta) => void;
  launchConfig: RunLaunchConfig;
  onLaunchConfigChange?: (next: RunLaunchConfig) => void;
  onTogglePatchMode?: (next: boolean) => Promise<string | null>;
  onGoTown: (focusDistrict?: import('@rogue/shared').TownDistrictId) => void;
  onGoCharacterCards?: () => void;
}

export function AdventureMapPage(props: AdventureMapPageProps) {
  return (
    <AdventureRecovery
      key={JSON.stringify([props.profile?.id, props.saveSyncNonce])}
      onGoTown={props.onGoTown}
      onTopBarStatusChange={props.onTopBarStatusChange}
    >
      {generation => <AdventureScreen {...props} recoveryGeneration={generation} />}
    </AdventureRecovery>
  );
}

function AdventureScreen({
  recoveryGeneration,
  profile,
  profileHydrated = true,
  saveSyncNonce = 0,
  restoredCheckpoint,
  ensureProfile,
  onProfileUpdated,
  onAchievementsUnlocked,
  onTopBarStatusChange,
  launchConfig,
  onLaunchConfigChange,
  onTogglePatchMode,
  onGoTown,
  onGoCharacterCards,
}: AdventureMapPageProps & { recoveryGeneration: number }) {
  const [run, setRun] = useState<RunState | null>(null);
  // Party actions can change the field as well as the party. Publish the
  // verified pair together even while the adventure tab stays mounted.
  function updateParty(next: RunState, saved?: PlayerProfile) {
    if (saved) {
      if (saved.id !== profile?.id || saved.id !== next.profileId || next.id !== run?.id || actions.hasReview()) return;
      onProfileUpdated(saved);
    }
    setRun(next);
  }
  const [selectableNodeIds, setSelectableNodeIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [rulesDrawerOpen, setRulesDrawerOpen] = useState(false);
  const [genModalOpen, setGenModalOpen] = useState(false);
  const [rulesFocusTip, setRulesFocusTip] = useState<string | null>(null);
  const [cultivatingMon, setCultivatingMon] = useState<{ uid: string; tab?: CultivationTab } | null>(null);

  // Departure Gate local picker state
  const [starterId, setStarterId] = useState('');
  const [starterUid, setStarterUid] = useState<string>('');
  const [daycarePartnerId, setDaycarePartnerId] = useState<string>('');
  const [daycarePartnerUid, setDaycarePartnerUid] = useState<string>('');
  const [pickerTargetSlot, setPickerTargetSlot] = useState<'starter' | 'partner'>('starter');
  const [launchError, setLaunchError] = useState<string | null>(null);
  const [patchModeBusy, setPatchModeBusy] = useState(false);
  const [starterQuery, setStarterQuery] = useState('');
  const [starterType, setStarterType] = useState('ALL');
  const [confirmContractEmbark, setConfirmContractEmbark] = useState(false);
  const [starterPickerOpen, setStarterPickerOpen] = useState(false);
  const [safariZoneTab, setSafariZoneTab] = useState<'regular' | 'legends'>('regular');
  const [firstAdoptOpen, setFirstAdoptOpen] = useState(false);
  const [embarkStep, setEmbarkStep] = useState<'pick_random' | null>(null);
  const [reststopRandomanOpen, setReststopRandomanOpen] = useState(false);
  const [reststopRandomanBusy, setReststopRandomanBusy] = useState(false);
  const [reststopRivalBattle, setReststopRivalBattle] = useState(false);
  const [reststopRivalRetryCount, setReststopRivalRetryCount] = useState(0);
  const [encounterConfirmed, setEncounterConfirmed] = useState(false);
  const [battleSimWager, setBattleSimWager] = useState<'money' | 'held_item' | 'iv_boost'>('held_item');
  const [battleSimTargetMonUid, setBattleSimTargetMonUid] = useState<string>('');
  const [battleSimRentalOrder, setBattleSimRentalOrder] = useState<RogueMonInstance[]>([]);
  const [battleSimToast, setBattleSimToast] = useState<string | null>(null);
  const [cryPlayNotice, setCryPlayNotice] = useState<'muted' | 'error' | null>(null);
  const [cryPlaying, setCryPlaying] = useState(false);
  const [pendingLabAdopt, setPendingLabAdopt] = useState<RogueMonInstance | null>(null);
  const [shrineDropOpen, setShrineDropOpen] = useState(false);
  const [gameshowSession, setGameshowSession] = useState<GameshowSessionView | null>(null);
  const [gameshowSubmitting, setGameshowSubmitting] = useState(false);
  const [gameshowSelectedOptId, setGameshowSelectedOptId] = useState<string | null>(null);
  const [darkDealSelectedId, setDarkDealSelectedId] = useState<string | null>(null);
  const [darkDealStriking, setDarkDealStriking] = useState(false);
  const darkDealStrikeTimerRef = useRef<number | null>(null);
  const [confirmBypass, setConfirmBypass] = useState(false);
  const [busyNodeAction, setBusyNodeAction] = useState(false);
  const [fallenNotice, setFallenNotice] = useState<FallenMonRecord[]>([]);

  // Map & Active Node state
  const [selectedNode, setSelectedNode] = useState<AdventureNode | null>(null);
  const [activeNodeData, setActiveNodeData] = useState<EnterNodeResponse | null>(null);
  const liveBattleField = useLiveBattleField();
  const [embarkRevealRunId, setEmbarkRevealRunId] = useState<string | null>(null);
  const [aiRemoteConfig, setAiRemoteConfig] = useState(() => getCachedAiConfig());

  useEffect(() => {
    void refreshAiConfig().then((cfg) => setAiRemoteConfig(cfg));
  }, []);

  // Auto-dismiss Battle Sim wager toast after 5s
  useEffect(() => {
    if (!battleSimToast) return;
    const timer = window.setTimeout(() => setBattleSimToast(null), 5000);
    return () => window.clearTimeout(timer);
  }, [battleSimToast]);

  // Auto-reset WILD_DEN / LEGENDARY bypass confirmation after 4s
  useEffect(() => {
    if (!confirmBypass) return;
    const timer = window.setTimeout(() => setConfirmBypass(false), 4000);
    return () => window.clearTimeout(timer);
  }, [confirmBypass]);

  // Cleanup Dark Deal thunderstrike timer on unmount
  useEffect(() => {
    return () => {
      if (darkDealStrikeTimerRef.current !== null) {
        window.clearTimeout(darkDealStrikeTimerRef.current);
        darkDealStrikeTimerRef.current = null;
      }
    };
  }, []);

  // Reset cry notice on node switch & default Battle Sim IV target to first living non-6V teammate
  useEffect(() => {
    battleAudio.stopCry();
    setCryPlayNotice(null);
    setCryPlaying(false);
    setReststopRivalBattle(false);
    setReststopRivalRetryCount(0);
    setConfirmBypass(false);
    setDarkDealSelectedId(null);
    setDarkDealStriking(false);
    if (darkDealStrikeTimerRef.current !== null) {
      window.clearTimeout(darkDealStrikeTimerRef.current);
      darkDealStrikeTimerRef.current = null;
    }
    if (run && activeNodeData?.node.roomType === 'BATTLE_SIM') {
      const locked = run.battleSimStateByNode?.[activeNodeData.node.id];
      if (locked?.lockedWager) {
        setBattleSimWager(locked.lockedWager);
      }
      if (locked?.lockedTargetMonUid) {
        setBattleSimTargetMonUid(locked.lockedTargetMonUid);
      } else {
        const ivKeys: Array<keyof RogueMonInstance['ivs']> = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
        const bestTarget =
          run.party.find((m) => m.currentHp > 0 && ivKeys.some((k) => m.ivs[k] < 31)) ??
          run.party.find((m) => m.currentHp > 0) ??
          run.party[0];
        if (bestTarget) setBattleSimTargetMonUid(bestTarget.uid);
      }
    }
  }, [activeNodeData?.node.id, activeNodeData?.node.roomType]);

  useEffect(() => {
    const balls = run
      ? Object.values(run.bag.balls).reduce((s, n) => s + (n ?? 0), 0)
      : 0;
    const region = !run
      ? '自由冒险'
      : activeNodeData?.encounter
        ? resolveBattleBiome(
            activeNodeData.node.roomType,
            activeNodeData.encounter.kind,
            activeNodeData.encounter.specialtyType
          ).labelZh
        : activeNodeData?.routeExplore
          ? activeNodeData.routeExplore.routeTitle.split(' · ')[0] || `第${run.stage + 1}关`
          : `第${run.stage + 1}关`;

    const shortWeather = liveBattleField.active
      ? getShortWeatherZh(liveBattleField.weather)
      : getShortWeatherZh(activeNodeData?.routeExplore?.weatherHint);
    const meta: TopBarMeta | undefined = run
      ? {
          stageDepthLabel: activeNodeData
            ? `第${run.stage + 1}关·${(activeNodeData.node.depth ?? 0) + 1}层`
            : `第${run.stage + 1}关`,
          levelCap: run.levelCap,
          weatherLabel: shortWeather,
          inRunMoney: run.status === 'ACTIVE' ? run.money : undefined,
        }
      : undefined;

    onTopBarStatusChange?.(region, balls, meta);
  }, [run, activeNodeData, liveBattleField, onTopBarStatusChange]);
  const [prepTarget, setPrepTarget] = useState<{ monUid?: string; tab?: PrepTab } | null>(null);
  const prepDrawerOpen = Boolean(prepTarget);
  const openPrep = (monUid?: string, tab?: PrepTab) => setPrepTarget({ monUid, tab });
  const closePrep = () => setPrepTarget(null);
  const [confirmAbandon, setConfirmAbandon] = useState(false);

  const handleQuickSetLead = async (fromIndex: number) => {
    const signal = checkpointOwner.current?.signal;
    if (!profile || !run || !signal || signal.aborted || loading || enteringNodeRef.current ||
        busyNodeAction || savingRef.current || fromIndex <= 0) return;
    const mon = run.party[fromIndex];
    if (!mon || mon.currentHp <= 0) return;

    const change = quickLeadChange(run, fromIndex, activeNodeData?.node.id);
    setBusyNodeAction(true);
    setLaunchError(null);
    try {
      const data = await saveRoomStep('reorder-party', change.request, change.accept);
      if (signal.aborted) return;
      setRun(data.run);
      battleAudio.playHeal();
    } catch (error) {
      // Uncertain writes already require review in saveRoomStep. A stale
      // position is a definite rejection, and also needs a fresh map.
      if (!signal.aborted && error instanceof CheckpointRejected) setRunLoadError(error.message);
    } finally {
      if (!signal.aborted) setBusyNodeAction(false);
    }
  };
  const [daycareTargetUid, setDaycareTargetUid] = useState<string>('');
  useEffect(() => {
    setDaycareTargetUid('');
  }, [run?.id, activeNodeData?.node.id]);
  const [syncNotice, setSyncNotice] = useState<{
    text: string;
    evoCta?: boolean;
    movesMonUid?: string;
  } | null>(null);
  const [shopToast, setShopToast] = useState<string | null>(null);
  const [confirmFullSwap, setConfirmFullSwap] = useState(false);
  const [runHydrating, setRunHydrating] = useState<boolean>(Boolean(profile));
  const [runLoadError, setRunLoadError] = useState<string | null>(null);
  const [runReloadTick, setRunReloadTick] = useState(recoveryGeneration);
  const enteringNodeRef = useRef(false);
  const checkpointOwner = useRef<AbortController | null>(null);
  const savingRef = useRef(false);
  const [reviewNeeded, setReviewNeeded] = useState(false);
  const [prizeGuard, setPrizeGuard] = useState(false);
  const reviewProgress = () => setRunReloadTick(tick => tick + 1);
  const isRentalBattleSim = activeNodeData?.node.roomType === 'BATTLE_SIM';
  const rentalList = rentalRoster(battleSimRentalOrder, activeNodeData?.encounter?.rentalParty);
  const battleEntry = useBattleEntry(
    run,
    JSON.stringify([activeNodeData?.node.id, selectedNode?.id, battleSimWager, battleSimTargetMonUid]),
    loading || busyNodeAction || prepDrawerOpen || runHydrating || !!runLoadError || reviewNeeded || encounterConfirmed,
    isRentalBattleSim ? 'rental' : 'battle', isRentalBattleSim ? rentalList : run?.party,
  );

  const progressSyncTarget = run ? getProgressSyncTargetLevel(run) : 5;
  const laggingProgressCount = run
    ? run.party.filter((m) => m.currentHp > 0 && m.level < progressSyncTarget).length
    : 0;
  const laggingBossCount = run
    ? run.party.filter((m) => m.currentHp > 0 && m.level < run.levelCap).length
    : 0;
  const isBossPrepActive = Boolean(
    activeNodeData?.encounter && activeNodeData.node.roomType === 'BOSS' && !encounterConfirmed
  );
  const [readyEvoFn, setReadyEvoFn] = useState<
    ((r: RunState, includeSuppressed?: boolean) => PartyReadyEvoEntry[]) | null
  >(null);
  useEffect(() => {
    if (!run || readyEvoFn) return;
    let cancelled = false;
    import('../utils/partyEvolution')
      .then((mod) => {
        if (!cancelled) setReadyEvoFn(() => mod.getPartyReadyEvoEntries);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [run, readyEvoFn]);
  const readyEvoEntries = useMemo(
    () => (run && readyEvoFn ? readyEvoFn(run, false) : []),
    [run, readyEvoFn]
  );
  const readyEvoUids = useMemo(() => readyEvoEntries.map((e) => e.mon.uid), [readyEvoEntries]);
  const todoMonUids = useMemo(() => {
    if (!run) return [];
    const syncTarget = isBossPrepActive ? run.levelCap : progressSyncTarget;
    return run.party
      .filter(
        (m) =>
          readyEvoUids.includes(m.uid) ||
          (m.pendingLearnMoves?.length ?? 0) > 0 ||
          (m.currentHp > 0 && m.level < syncTarget)
      )
      .map((m) => m.uid);
  }, [run, isBossPrepActive, progressSyncTarget, readyEvoUids]);
  const readyEvoCount = readyEvoEntries.length;
  const pendingMoveCount = run
    ? run.party.reduce((sum, m) => sum + (m.pendingLearnMoves?.length ?? 0), 0)
    : 0;
  const prepBadgeCount =
    (isBossPrepActive ? laggingBossCount : laggingProgressCount) + readyEvoCount + pendingMoveCount;

  const renderSyncNoticeAction = () => {
    if (!syncNotice || (!syncNotice.evoCta && !syncNotice.movesMonUid)) return undefined;
    return (
      <div className="pointer-events-auto flex shrink-0 items-center gap-1">
        {syncNotice.evoCta && (
          <button
            type="button"
            onClick={() => {
              setSyncNotice(null);
              openPrep(readyEvoUids[0], 'stats');
            }}
            className="wf-btn wf-btn-gold h-7 !rounded-lg px-2 text-[10px]"
          >
            去进化
          </button>
        )}
        {syncNotice.movesMonUid && (
          <button
            type="button"
            onClick={() => {
              const targetUid = syncNotice.movesMonUid;
              setSyncNotice(null);
              openPrep(targetUid, 'moves');
            }}
            className="wf-btn wf-btn-cyan h-7 !rounded-lg px-2 text-[10px]"
          >
            去配招
          </button>
        )}
      </div>
    );
  };

  const handleSyncPartyLevel = async (
    mode: 'boss' | 'progress',
    opts?: { nodeId?: string; monUid?: string }
  ) => {
    if (!profile || !run || busyNodeAction) return;
    setBusyNodeAction(true);
    try {
      const res = await apiFetch(`/api/runs/${profile.id}/sync-level`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          ...(opts?.nodeId ? { nodeId: opts.nodeId } : {}),
          ...(opts?.monUid ? { monUid: opts.monUid } : {}),
        }),
      });
      const data = (await res.json()) as {
        run?: RunState;
        targetLevel?: number;
        syncedCount?: number;
        skippedFaintedCount?: number;
        unlockedEvoCount?: number;
        newPendingMoveCount?: number;
        error?: string;
      };
      if (!res.ok || !data.run) {
        const errNotice = { text: data.error || '等级同步失败' };
        setSyncNotice(errNotice);
        window.setTimeout(() => setSyncNotice((cur) => (cur === errNotice ? null : cur)), 2800);
        return;
      }
      battleAudio.playHeal();
      setRun(data.run);
      const extras: string[] = [];
      if ((data.unlockedEvoCount ?? 0) > 0) extras.push(`${data.unlockedEvoCount} 只可进化`);
      if ((data.newPendingMoveCount ?? 0) > 0) extras.push(`${data.newPendingMoveCount} 个新招`);
      if ((data.skippedFaintedCount ?? 0) > 0) {
        extras.push(`另有 ${data.skippedFaintedCount} 只濒死复活后可同步`);
      }
      const monWithMove =
        (data.newPendingMoveCount ?? 0) > 0
          ? data.run.party.find((m) => (m.pendingLearnMoves?.length ?? 0) > 0)?.uid
          : undefined;
      const notice = {
        text: `已同步 ${data.syncedCount ?? 1} 只至 Lv.${data.targetLevel ?? run.levelCap}${
          extras.length > 0 ? ` · ${extras.join(' · ')}` : ''
        }`,
        evoCta: (data.unlockedEvoCount ?? 0) > 0,
        movesMonUid: monWithMove,
      };
      setSyncNotice(notice);
      window.setTimeout(
        () => setSyncNotice((cur) => (cur === notice ? null : cur)),
        notice.evoCta || notice.movesMonUid ? 5200 : 3200
      );
    } finally {
      setBusyNodeAction(false);
    }
  };
  const [hofNicknameInput, setHofNicknameInput] = useState<string>('');
  const [hofNameSaving, setHofNameSaving] = useState(false);
  const [hofNameSaved, setHofNameSaved] = useState(false);
  const [hofNameError, setHofNameError] = useState<string | null>(null);

  useEffect(() => {
    if (profile?.nickname) {
      setHofNicknameInput(profile.nickname);
    }
  }, [profile?.nickname]);

  const handleSaveHofNickname = async () => {
    if (!profile) return;
    const cleaned = hofNicknameInput.trim().slice(0, 16);
    if (!cleaned) return;
    setHofNameSaving(true);
    setHofNameError(null);
    try {
      const res = await apiFetch(`/api/profile/${profile.id}/nickname`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nickname: cleaned }),
      });
      if (res.ok) {
        const data = (await res.json()) as { profile: PlayerProfile };
        onProfileUpdated(data.profile);
        setHofNameSaved(true);
        setTimeout(() => setHofNameSaved(false), 2500);
      } else {
        const err = (await res.json().catch(() => null)) as { error?: string } | null;
        setHofNameError(err?.error ?? '署名同步失败，请稍后重试');
      }
    } catch {
      setHofNameError('网络异常，署名未能同步');
    } finally {
      setHofNameSaving(false);
    }
  };

  // A tab switch keeps this owner alive. A new binding or a deliberate re-read
  // cancels every response belonging to the previous adventure screen.
  useEffect(() => {
    const owner = new AbortController();
    const { signal } = owner;
    checkpointOwner.current = owner;
    setRun(null);
    setSelectableNodeIds([]);
    setActiveNodeData(null);
    setEncounterConfirmed(false);
    setBattleSimRentalOrder([]);
    setBattleSimTargetMonUid('');
    setReststopRandomanBusy(false);
    setGameshowSubmitting(false);
    setGameshowSession(null);
    setSelectedNode(null);
    closePrep();
    setEmbarkStep(null);
    setRunLoadError(null);
    setReviewNeeded(false);
    setPrizeGuard(false);
    setLaunchError(null);
    setSyncNotice(null);
    setBusyNodeAction(false);
    setConfirmAbandon(false);
    setLoading(false);
    enteringNodeRef.current = false;
    savingRef.current = false;
    setRunHydrating(!!profile);
    const load = async (id: string) => {
      try {
        if (restoredCheckpoint && !runReloadTick) {
          setRun(restoredCheckpoint.run);
          setSelectableNodeIds(restoredCheckpoint.selectableNodeIds);
          setSelectedNode(restoredCheckpoint.resume);
          return;
        }
        // On first mount App just verified the profile. After an interruption
        // recheck both records, including rewards outside this adventure.
        const encoded = encodeURIComponent(id);
        let profileReply: { profile?: PlayerProfile } | undefined;
        if (runReloadTick > 0) {
          const bound = await ensureProfile();
          if (signal.aborted) return;
          if (bound?.id !== id) throw new Error(progressUi.invalid);
          profileReply = await requestCheckpoint(apiFetch, `/api/profile/${encoded}`, signal);
          if (signal.aborted) return;
          if (!validProfile(profileReply?.profile) || profileReply.profile.id !== id) throw new Error(progressUi.invalid);
        }
        const response = await requestCheckpoint(apiFetch, `/api/runs/current/${encoded}`, signal);
        if (signal.aborted) return;
        const checkpoint = readRunCheckpoint(response, id);
        actions.current(id, checkpoint.run, response, profileReply);
        if (profileReply?.profile) onProfileUpdated(profileReply.profile);
        setRun(checkpoint.run);
        setSelectableNodeIds(checkpoint.selectableNodeIds);
        setSelectedNode(checkpoint.resume);
      } catch (error) {
        if (signal.aborted) return;
        const message = error instanceof Error ? error.message : '';
        setRunLoadError(message === progressUi.invalid || message === progressUi.timeout
          ? message : progressUi.readFailed);
      } finally {
        if (!signal.aborted) setRunHydrating(false);
      }
    };
    if (profile) void load(profile.id);
    return () => owner.abort();
  }, [profile?.id, saveSyncNonce, runReloadTick]);

  const requireReview = () => {
    actions.requireReview();
    checkpointOwner.current?.abort();
    setReviewNeeded(true);
  };

  const handleWriteFailure = (error: unknown) => {
    if (error instanceof CheckpointRejected) {
      setLaunchError(error.message);
      return error.message;
    }
    requireReview();
    return progressUi.uncertain;
  };

  const saveRoomStep = async <T extends RoomResult>(
    action: RoomStep, body: unknown, accept?: (value: T) => boolean,
  ): Promise<T> => {
    const signal = checkpointOwner.current?.signal;
    if (!profile || !run || !signal || signal.aborted || savingRef.current) {
      throw new CheckpointRejected(progressUi.rejected);
    }
    savingRef.current = true;
    try {
      const data = await requestCheckpoint<T>(checkpointFetch, `/api/runs/${profile.id}/${action}`, signal, body);
      signal.throwIfAborted();
      if (!validRun(data.run, profile.id, run.id) ||
          (data.profile && (!validProfile(data.profile) || data.profile.id !== profile.id || !validResultDetails({ ...data, profile: data.profile }))) ||
          (accept && !accept(data))) throw new Error(progressUi.invalid);
      actions.acceptCheckpoint(data);
      return data;
    } catch (error) {
      if (!signal.aborted && !(error instanceof CheckpointRejected)) requireReview();
      throw error;
    } finally {
      if (!signal.aborted) savingRef.current = false;
    }
  };

  const starterPool = useMemo(() => {
    const shinySet = new Set(profile?.shinySafariSpeciesIds ?? []);
    const pcMons = profile?.safariMons ?? [];
    const hubPatchMode = Boolean(profile?.patchMode ?? launchConfig.patchMode);

    const resolveEffectiveTypes = (id: string, fallback?: readonly string[]) => {
      if (hubPatchMode) {
        const pm = getRawPatchModeSpecies(id);
        if (pm?.t && pm.t.length > 0) return [...pm.t];
      }
      return fallback ? [...fallback] : [];
    };
    const resolveEffectiveBst = (id: string, fallbackBst: number) => {
      if (hubPatchMode) {
        const pm = getRawPatchModeSpecies(id);
        if (pm?.bs && pm.bs.length === 6) {
          return pm.bs[0] + pm.bs[1] + pm.bs[2] + pm.bs[3] + pm.bs[4] + pm.bs[5];
        }
      }
      return fallbackBst;
    };

    // Authentic Emerald Rogue PC Box: preserve EVERY distinct individual (Normal / Shiny / Unique) by UID!
    if (pcMons.length > 0) {
      return pcMons.map((rec) => {
        const dex = getDexSpeciesById(rec.speciesId);
        const ivTotal =
          rec.ivs.hp + rec.ivs.atk + rec.ivs.def + rec.ivs.spa + rec.ivs.spd + rec.ivs.spe;
        return {
          id: rec.speciesId,
          uid: rec.uid as string | undefined,
          dexNum: dex?.num ?? rec.dexNum ?? 0,
          zhName: getSpeciesZh(rec.speciesId, dex?.name ?? rec.name ?? rec.speciesId),
          types: resolveEffectiveTypes(rec.speciesId, dex?.types),
          bst: resolveEffectiveBst(rec.speciesId, dex?.bst ?? 0),
          shiny: Boolean(rec.shiny),
          nature: rec.nature,
          ability: rec.ability,
          item: rec.item,
          customMoveIds: rec.customMoveIds,
          ivTotal: ivTotal as number | null,
          pokeball: rec.pokeball ?? 'poke-ball',
          isLegendary: Boolean(rec.isLegendary),
          isUniqueVariant: Boolean(rec.isUniqueVariant || rec.uniqueMeta),
          uniqueMeta: rec.uniqueMeta,
          fromSafari: true,
        };
      });
    }

    const orderedIds = Array.from(new Set(profile?.safariSpeciesIds ?? []));
    return orderedIds.map((id) => {
      const dex = getDexSpeciesById(id);
      return {
        id,
        uid: undefined as string | undefined,
        dexNum: dex?.num ?? 0,
        zhName: getSpeciesZh(id, dex?.name ?? id),
        types: resolveEffectiveTypes(id, dex?.types),
        bst: resolveEffectiveBst(id, dex?.bst ?? 0),
        shiny: shinySet.has(id),
        nature: undefined as string | undefined,
        ability: undefined as string | undefined,
        item: undefined as string | undefined,
        customMoveIds: undefined as string[] | undefined,
        ivTotal: null as number | null,
        pokeball: 'poke-ball' as const,
        isLegendary: isLegendaryOrMythicalSpecies(id),
        isUniqueVariant: false,
        uniqueMeta: undefined,
        fromSafari: true,
      };
    });
  }, [
    profile?.safariSpeciesIds,
    profile?.safariMons,
    profile?.shinySafariSpeciesIds,
    profile?.patchMode,
    launchConfig.patchMode,
  ]);

  useEffect(() => {
    const byUid = profile?.preferredStarterUid
      ? starterPool.find((s) => s.uid === profile.preferredStarterUid)
      : undefined;
    const bySp = profile?.preferredStarterSpeciesId
      ? starterPool.find((s) => s.id === profile.preferredStarterSpeciesId)
      : undefined;
    const chosen = byUid ?? bySp ?? starterPool[0];
    if (chosen) {
      setStarterId(chosen.id);
      setStarterUid(chosen.uid ?? '');
    } else {
      setStarterId('');
      setStarterUid('');
    }
  }, [starterPool, profile?.preferredStarterSpeciesId, profile?.preferredStarterUid]);

  useEffect(() => {
    if (profile?.preferredDaycarePartnerUid || profile?.preferredDaycarePartnerId) {
      const byUid = profile.preferredDaycarePartnerUid
        ? starterPool.find((s) => s.uid === profile.preferredDaycarePartnerUid)
        : undefined;
      const bySp = profile.preferredDaycarePartnerId
        ? starterPool.find((s) => s.id === profile.preferredDaycarePartnerId)
        : undefined;
      const chosen = byUid ?? bySp;
      setDaycarePartnerId(chosen?.id ?? profile.preferredDaycarePartnerId ?? '');
      setDaycarePartnerUid(chosen?.uid ?? profile.preferredDaycarePartnerUid ?? '');
    } else {
      setDaycarePartnerId('');
      setDaycarePartnerUid('');
    }
  }, [starterPool, profile?.preferredDaycarePartnerId, profile?.preferredDaycarePartnerUid]);

  const handleSelectOwnedSlot = async (
    role: 'starter' | 'partner',
    speciesId: string,
    uid?: string
  ) => {
    setLaunchError(null);
    if (role === 'starter') {
      setStarterId(speciesId);
      setStarterUid(uid ?? '');
      const collidesPartner =
        (uid && daycarePartnerUid === uid) ||
        (!uid && !daycarePartnerUid && daycarePartnerId === speciesId);
      if (collidesPartner) {
        setDaycarePartnerId('');
        setDaycarePartnerUid('');
      }
    } else {
      setDaycarePartnerId(speciesId);
      setDaycarePartnerUid(uid ?? '');
    }
    if (!profile) return;
    try {
      const res = await apiFetch(`/api/profile/${profile.id}/pc-select`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role, speciesId, ...(uid ? { uid } : {}) }),
      });
      const data = (await res.json().catch(() => ({}))) as { profile?: PlayerProfile; error?: string };
      if (res.ok && data.profile) {
        onProfileUpdated(data.profile);
      } else if (!res.ok && data.error) {
        setLaunchError(data.error);
      }
    } catch {
      // keep optimistic local state
    }
  };

  const handleSwapDoublesLeads = async (
    lead: { id: string; uid?: string },
    partner: { id: string; uid?: string }
  ) => {
    if (!lead.id || !partner.id) return;
    if (lead.uid && partner.uid ? lead.uid === partner.uid : lead.id === partner.id) return;
    setLaunchError(null);
    setStarterId(partner.id);
    setStarterUid(partner.uid ?? '');
    setDaycarePartnerId(lead.id);
    setDaycarePartnerUid(lead.uid ?? '');
    if (!profile) return;
    try {
      const res1 = await apiFetch(`/api/profile/${profile.id}/pc-select`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: 'starter', speciesId: partner.id, ...(partner.uid ? { uid: partner.uid } : {}) }),
      });
      const res2 = await apiFetch(`/api/profile/${profile.id}/pc-select`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: 'partner', speciesId: lead.id, ...(lead.uid ? { uid: lead.uid } : {}) }),
      });
      if (res2.ok) {
        const data = (await res2.json().catch(() => ({}))) as { profile?: PlayerProfile };
        if (data.profile) onProfileUpdated(data.profile);
      } else if (res1.ok) {
        const data = (await res1.json().catch(() => ({}))) as { profile?: PlayerProfile };
        if (data.profile) onProfileUpdated(data.profile);
      }
    } catch {
      // keep optimistic local state
    }
  };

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

  const executeStartRun = async (randomOpt?: {
    choice: StarterBlindBoxOption;
    unchosenIds: string[];
  }) => {
    const ownedStarterEntry =
      (starterUid ? starterPool.find((s) => s.uid === starterUid) : undefined) ??
      starterPool.find((s) => s.id === starterId) ??
      starterPool[0];
    const resolvedStarterId = randomOpt ? randomOpt.choice.speciesId : (ownedStarterEntry?.id ?? '');

    if (!resolvedStarterId) {
      setEmbarkStep(null);
      setFirstAdoptOpen(true);
      return;
    }

    const signal = checkpointOwner.current?.signal;
    if (!signal || signal.aborted || loading) return;
    setLoading(true);
    setLaunchError(null);
    try {
      const activeProfile = profile ?? (await ensureProfile());
      if (!activeProfile || signal.aborted) return;

      const allowSecond = !randomOpt && launchConfig.battleFormat === 'DOUBLES';
      const ownedPartnerEntry = allowSecond
        ? (daycarePartnerUid
            ? starterPool.find((s) => s.uid === daycarePartnerUid && s.uid !== ownedStarterEntry?.uid)
            : undefined) ??
          (daycarePartnerId
            ? starterPool.find(
                (s) =>
                  s.id === daycarePartnerId &&
                  (s.uid ? s.uid !== ownedStarterEntry?.uid : s.id !== ownedStarterEntry?.id)
              )
            : undefined)
        : undefined;

      const data = await requestCheckpoint<RoomResult & { selectableNodeIds: string[] }>(checkpointFetch, '/api/runs/start', signal, {
        profileId: activeProfile.id,
        starterSpeciesId: resolvedStarterId,
        starterUid: !randomOpt ? (ownedStarterEntry?.uid ?? activeProfile.preferredStarterUid) : undefined,
        daycarePartnerSpeciesId: ownedPartnerEntry?.id,
        daycarePartnerUid: ownedPartnerEntry?.uid,
        isTemporaryRandomStarter: Boolean(randomOpt),
        randomStarterShiny: randomOpt?.choice.shiny,
        unchosenRandomStarterIds: randomOpt?.unchosenIds,
        difficulty: launchConfig.difficulty,
        battleFormat: launchConfig.battleFormat,
        pokedexVariant: launchConfig.pokedexVariant,
        configLab: {
          expAll: true,
          overLevel: launchConfig.difficulty !== 'BRUTAL' && Boolean(launchConfig.overLevel),
          evGain: launchConfig.evGain ?? true,
          releaseOnFaint: launchConfig.releaseOnFaint,
          bagWipe: Boolean(launchConfig.bagWipe),
          rainbowMode: Boolean(launchConfig.rainbowMode),
        },
        campaignId: launchConfig.campaignId,
        activeCharms: [],
        activeCurses: [],
        enabledGimmicks: launchConfig.enabledGimmicks ?? [],
        enemyGimmicksEnabled: Boolean(launchConfig.enemyGimmicksEnabled),
        patchMode: Boolean(profile?.patchMode ?? launchConfig.patchMode),
        seed: launchConfig.seed.trim() || undefined,
      });
      if (signal.aborted) return;
      const checkpoint = readRunCheckpoint(data, activeProfile.id);
      if (checkpoint.run?.status !== 'ACTIVE' || checkpoint.run.victoryLap?.active ||
          (data.profile !== undefined && (!validProfile(data.profile) || data.profile.id !== activeProfile.id))) {
        throw new Error(progressUi.invalid);
      }
      actions.acceptCheckpoint(data);
      setRun(checkpoint.run);
      if (data.profile) onProfileUpdated(data.profile);
      setSelectableNodeIds(checkpoint.selectableNodeIds);
      setSelectedNode(checkpoint.resume);
      setActiveNodeData(null);
      setEmbarkStep(null);
      if (!uiPrefs.skipEmbarkReveal) setEmbarkRevealRunId(checkpoint.run.id);
    } catch (error) {
      if (signal.aborted) return;
      setEmbarkStep(null);
      handleWriteFailure(error);
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  };

  const handleClickEmbark = () => {
    setLaunchError(null);
    if (starterPool.length === 0) {
      setFirstAdoptOpen(true);
      return;
    }
    // Start directly with chosen partner (random partner option sits cleanly beside launch CTA, never interrupting newcomers)
    void executeStartRun();
  };

  const handleAbandonRun = async () => {
    const signal = checkpointOwner.current?.signal;
    if (!profile || !signal || signal.aborted || busyNodeAction || savingRef.current || loading) return false;
    savingRef.current = true;
    setBusyNodeAction(true);
    try {
      const data = await requestCheckpoint<{ ok?: boolean; profile?: PlayerProfile }>(
        checkpointFetch, `/api/runs/${profile.id}/abandon`, signal, {},
      );
      if (signal.aborted) return false;
      if (!data.ok || !validProfile(data.profile) || data.profile.id !== profile.id) throw new Error(progressUi.invalid);
      actions.acceptCheckpoint(data);
      onProfileUpdated(data.profile);
      setRun(null);
      setSelectableNodeIds([]);
      setSelectedNode(null);
      setActiveNodeData(null);
      setLaunchError(null);
      return true;
    } catch (error) {
      if (!signal.aborted) handleWriteFailure(error);
      return false;
    } finally {
      if (!signal.aborted) {
        savingRef.current = false;
        setBusyNodeAction(false);
      }
    }
  };

  const handleStartVictoryLap = async () => {
    if (!profile || loading || busyNodeAction) return;
    setLoading(true);
    try {
      const data = await saveRoomStep('victory-lap', {}, value => !!value.run.victoryLap?.active);
      battleAudio.playCaptureSuccess();
      setRun(data.run);
      setSelectableNodeIds([]);
      setSelectedNode(null);
      setActiveNodeData(null);
      setLaunchError(null);
    } catch (error) {
      if (error instanceof CheckpointRejected) setLaunchError(error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleEnterNode = async (node: AdventureNode) => {
    const signal = checkpointOwner.current?.signal;
    if (!profile || !run || !signal || signal.aborted || enteringNodeRef.current || loading ||
        busyNodeAction || !selectableNodeIds.includes(node.id)) return;
    enteringNodeRef.current = true;
    setLoading(true);
    try {
      const data = await requestCheckpoint<EnterNodeResponse>(
        checkpointFetch, `/api/runs/${profile.id}/enter-node`, signal, { nodeId: node.id },
      );
      if (signal.aborted) return;
      if (!validEntry(data, run, node)) {
        throw new Error(progressUi.invalid);
      }
      actions.acceptCheckpoint(data);
      setLaunchError(null);
      setSelectedNode(null);
      if (data.updatedRun) setRun(data.updatedRun);
      if (data.passCompleted) {
        setSelectableNodeIds(data.selectableNodeIds!);
        return;
      }
      const nextRun = data.updatedRun ?? run;
      const lockedSim = nextRun.battleSimStateByNode?.[node.id];
      setActiveNodeData(data);
      setEncounterConfirmed(false);
      setBattleSimWager(lockedSim?.lockedWager ?? 'held_item');
      setBattleSimTargetMonUid(
        lockedSim?.lockedTargetMonUid ??
          nextRun.party.find((m) => m.currentHp > 0)?.uid ??
          nextRun.party[0]?.uid ??
          ''
      );
      setBattleSimRentalOrder(data.encounter?.rentalParty ? [...data.encounter.rentalParty] : []);
      setPendingLabAdopt(null);
      setShrineDropOpen(false);
      setReststopRandomanOpen(false);
      setConfirmFullSwap(false);
      setDarkDealSelectedId(null);
      if (data.reststopCourierDelivered) {
        const d = data.reststopCourierDelivered;
        const deliveredLabel = d.quantity > 1 ? `${d.nameZh} ×${d.quantity}` : d.nameZh;
        const msg = `快递已签收：${deliveredLabel} 已放入背包`;
        battleAudio.playCaptureSuccess();
        setShopToast(msg);
        window.setTimeout(() => setShopToast((current) => (current === msg ? null : current)), 4200);
      } else {
        setShopToast(null);
      }
      setGameshowSession(data.gameshowSession ?? null);
      setGameshowSelectedOptId(null);
    } catch (error) {
      if (!signal.aborted) handleWriteFailure(error);
    } finally {
      if (!signal.aborted) {
        enteringNodeRef.current = false;
        setLoading(false);
      }
    }
  };

  const submitNodeCompletion = async (
    payload: import('@rogue/shared').CompleteNodeRequest,
    forwardRejection = false,
  ) => {
    const signal = checkpointOwner.current?.signal;
    if (!profile || !run || !signal || signal.aborted || busyNodeAction || savingRef.current) return false;
    savingRef.current = true;
    setBusyNodeAction(true);
    setLaunchError(null);
    try {
      const data = await requestCheckpoint<{
        run: RunState;
        extraLifeTriggered?: boolean;
        profile: PlayerProfile;
        selectableNodeIds: string[];
        newlyUnlocked: AchievementUnlockNotice[];
        releasedMons?: FallenMonRecord[];
        battleSimSummaryZh?: string;
        gameshowSummaryZh?: string;
      }>(checkpointFetch, `/api/runs/${profile.id}/complete-node`, signal, payload);
      if (signal.aborted) return false;
      const checkpoint = readRunCheckpoint(data, profile.id);
      if (checkpoint.run?.id !== run.id || !validProfile(data.profile) || data.profile.id !== profile.id ||
          !validResultDetails(data) || (data.run.status === 'ACTIVE' &&
            (data.extraLifeTriggered ? data.run.activeNodeId !== payload.nodeId :
              data.run.stage === run.stage && !data.run.completedNodeIds.includes(payload.nodeId)))) {
        throw new Error(progressUi.invalid);
      }
      actions.acceptCheckpoint(data);
      setRun(data.run);
      setSelectableNodeIds(checkpoint.selectableNodeIds);
      setSelectedNode(checkpoint.resume);
      setActiveNodeData(null);
      setPendingLabAdopt(null);
      setShrineDropOpen(false);
      setGameshowSession(null);
      setGameshowSelectedOptId(null);
      setEncounterConfirmed(false);
      setLaunchError(null);
      if (data.battleSimSummaryZh) setBattleSimToast(data.battleSimSummaryZh);
      if (data.gameshowSummaryZh) setBattleSimToast(data.gameshowSummaryZh);
      if (data.releasedMons?.length) setFallenNotice(data.releasedMons);
      if (payload.outcome === 'CAUGHT' && payload.caughtMon) {
        const mon = payload.caughtMon;
        const notice = {
          text:
            getSpeciesZh(mon.speciesId, mon.name) +
            ' · ' +
            captureReceipt(mon, profile, data.profile, data.run),
        };
        setSyncNotice(notice);
        window.setTimeout(() => setSyncNotice((current) => (current === notice ? null : current)), 4200);
      }
      onProfileUpdated(data.profile);
      if (data.newlyUnlocked?.length) onAchievementsUnlocked(data.newlyUnlocked);
      return true;
    } catch (error) {
      if (forwardRejection && !signal.aborted && error instanceof CheckpointRejected) throw error;
      if (!signal.aborted) handleWriteFailure(error);
      return false;
    } finally {
      if (!signal.aborted) {
        savingRef.current = false;
        setBusyNodeAction(false);
      }
    }
  };

  const handleSyncRouteStep = async (payload: {
    outcome: 'WIN' | 'LOSE' | 'CAUGHT' | 'FLED' | 'LOOT';
    party: RunState['party'];
    bag: RunState['bag'];
    moneyDelta: number;
    caughtMon?: RunState['party'][number] | null;
    battleKind?: 'WILD' | 'TRAINER';
    wildSpeciesId?: string;
    roamerRemainingHp?: number;
    roamerRemainingStatus?: string;
    isRivalGatekeeper?: boolean;
    faintedInBattle?: number;
    faintedPlayerUids?: string[];
    gimmickCharges?: import('@rogue/shared').GimmickChargeMap;
    claimedItemId?: string;
    clearedTrainerId?: string;
    claimedEventId?: string;
    progress?: import('@rogue/shared').RouteNodeProgress;
    aiBattleReport?: import('@rogue/shared').AiBattleReport;
  }): Promise<{ ok: boolean; releasedMons: FallenMonRecord[]; error?: string; capture?: string }> => {
    const signal = checkpointOwner.current?.signal;
    if (!profile || !run || !activeNodeData || !signal || signal.aborted || savingRef.current) {
      return { ok: false, releasedMons: [], error: progressUi.rejected };
    }
    savingRef.current = true;
    try {
      const data = await requestCheckpoint<{
        run: RunState;
        profile: PlayerProfile;
        newlyUnlocked?: AchievementUnlockNotice[];
        releasedMons?: FallenMonRecord[];
      }>(checkpointFetch, `/api/runs/${profile.id}/sync-route-step`, signal,
        { nodeId: activeNodeData.node.id, ...payload });
      if (signal.aborted) return { ok: false, releasedMons: [] };
      if (!validRun(data.run, profile.id, run.id) || !validProfile(data.profile) ||
          data.profile.id !== profile.id || !validResultDetails(data) ||
          (data.run.status === 'ACTIVE' && data.run.activeNodeId !== activeNodeData.node.id)) {
        throw new Error(progressUi.invalid);
      }
      actions.acceptCheckpoint(data);
      setRun(data.run);
      setLaunchError(null);
      onProfileUpdated(data.profile);
      if (data.newlyUnlocked?.length) onAchievementsUnlocked(data.newlyUnlocked);
      if (data.run.status !== 'ACTIVE') setActiveNodeData(null);
      const capture = payload.outcome === 'CAUGHT' && payload.caughtMon
        ? captureReceipt(payload.caughtMon, profile, data.profile, data.run) : undefined;
      return { ok: true, releasedMons: data.releasedMons ?? [], capture };
    } catch (error) {
      return { ok: false, releasedMons: [], error: signal.aborted ? undefined : handleWriteFailure(error) };
    } finally {
      if (!signal.aborted) savingRef.current = false;
    }
  };

  const handleAdoptLabMon = async (offer: RogueMonInstance, overrideSwapUid?: string) => {
    if (!run || !activeNodeData || busyNodeAction) return;
    const maxParty = getMaxPartySize(run.activeCurses);
    const hasSpeciesClause = Boolean(run.activeCurses?.includes('curse_species_clause'));
    const nextParty = structuredClone(run.party);
    const swapTarget = overrideSwapUid;
    if (nextParty.length < maxParty) {
      if (hasSpeciesClause && nextParty.some((m) => m.speciesId === offer.speciesId)) {
        setLaunchError('同种禁令生效，无法领养已有物种');
        return;
      }
      nextParty.push(offer);
    } else if (swapTarget) {
      const idx = nextParty.findIndex((m) => m.uid === swapTarget);
      if (idx < 0) return;
      if (hasSpeciesClause && nextParty.some((m, i) => i !== idx && m.speciesId === offer.speciesId)) {
        setLaunchError('同种禁令生效，须替换队内现有同种');
        return;
      }
      nextParty[idx] = offer;
    } else {
      setPendingLabAdopt(offer);
      return;
    }
    const offerIndex = activeNodeData.labOffers?.findIndex((o) => o.uid === offer.uid);
    battleAudio.playCaptureSuccess();
    await submitNodeCompletion({
      nodeId: activeNodeData.node.id,
      outcome: 'EVENT_DONE',
      party: nextParty,
      bag: run.bag,
      moneyDelta: 0,
      labAdoptedMon: offer,
      labOfferIndex: offerIndex !== undefined && offerIndex >= 0 ? offerIndex : undefined,
      labReplaceMonUid: swapTarget,
      labFallenSpeciesId: activeNodeData.labHasFallen ? offer.speciesId : undefined,
    });
  };

  const handleUseFlaskGlobal = async (): Promise<{ ok: boolean; error?: string }> => {
    if (!profile || !run || busyNodeAction) return { ok: false };
    setBusyNodeAction(true);
    try {
      const res = await apiFetch(`/api/runs/${profile.id}/use-flask`, { method: 'POST' });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; run?: RunState; error?: string } | null;
      if (res.ok && data?.run) {
        battleAudio.playHeal();
        setRun(data.run);
        setLaunchError(null);
        return { ok: true };
      }
      const errMsg = data?.error ?? '当前无法使用疗伤水壶';
      setLaunchError(errMsg);
      return { ok: false, error: errMsg };
    } catch {
      const errMsg = '网络异常，使用疗伤水壶失败';
      setLaunchError(errMsg);
      return { ok: false, error: errMsg };
    } finally {
      setBusyNodeAction(false);
    }
  };

  const bossHealCost = useMemo(() => {
    const card = getCharacterCardById(run?.equippedCardId || profile?.equippedCardId || 'brendan');
    return Math.max(50, Math.round(500 * (card.reststopHealDiscountMult ?? 1.0)));
  }, [run?.equippedCardId, profile?.equippedCardId]);

  // These steps replace data consumed by the current room. Never adopt a
  // successful-looking body for another room, profile, run or render owner.
  const changeRoom = async <T extends RoomResult>(
    action: 'boss-prep-heal' | 'sign-buy-intel' | 'reststop-randoman-trade' | 'shop-buy',
    input: unknown, accept: (data: T) => boolean, apply: (data: T) => void,
  ) => {
    const signal = checkpointOwner.current?.signal;
    if (!profile || !run || !activeNodeData || busyNodeAction || reststopRandomanBusy || !signal || signal.aborted) return;
    setBusyNodeAction(true);
    setLaunchError(null);
    if (action === 'reststop-randoman-trade') setReststopRandomanBusy(true);
    try {
      const data = await saveRoomStep<T>(action, input, value => value.run.status === 'ACTIVE' &&
        value.run.activeNodeId === activeNodeData.node.id && accept(value));
      if (signal.aborted) return;
      setRun(data.run);
      apply(data);
    } catch (error) {
      if (!signal.aborted && error instanceof CheckpointRejected) setLaunchError(error.message);
    } finally {
      if (!signal.aborted) {
        setBusyNodeAction(false);
        setReststopRandomanBusy(false);
      }
    }
  };

  const handleBossPaidHeal = async () => {
    if (!run || run.money < bossHealCost) return;
    await changeRoom('boss-prep-heal', {}, () => true, () => battleAudio.playHeal());
  };

  const handleBuySignIntel = async (target: 'lead' | 'ace') => {
    if (!activeNodeData?.signScout) return;
    await changeRoom<RoomResult & {
      trainerSprite?: string; intel: NonNullable<RunState['signIntelBought']>[string];
    }>('sign-buy-intel', { target }, data => validScout(data.intel) && data.intel[target] === true &&
      (data.trainerSprite == null || typeof data.trainerSprite === 'string'), data => {
      battleAudio.playCaptureSuccess();
      setActiveNodeData(prev => prev?.signScout ? {
        ...prev,
        signScout: {
          ...prev.signScout,
          bossName: data.intel.bossName ?? prev.signScout.bossName,
          trainerSprite: data.trainerSprite ?? prev.signScout.trainerSprite,
          leadMon: data.intel.leadMon ?? prev.signScout.leadMon,
          aceMon: data.intel.aceMon ?? prev.signScout.aceMon,
          revealedLead: target === 'lead' || prev.signScout.revealedLead,
          revealedAce: target === 'ace' || prev.signScout.revealedAce,
        },
      } : prev);
    });
  };

  const handleReststopRandomanTrade = async (giveMonUid?: string, fullPartySwap = false) => {
    if (!activeNodeData?.reststopRandoman) return;
    await changeRoom<RoomResult & { received?: RogueMonInstance; fullPartySwapped?: boolean }>('reststop-randoman-trade', {
      nodeId: activeNodeData.node.id, giveMonUid, fullPartySwap,
    }, () => true, (data) => {
      battleAudio.playCaptureSuccess();
      setActiveNodeData(prev => prev && { ...prev, reststopRandoman: undefined });
      setReststopRandomanOpen(false);
      setConfirmFullSwap(false);
      const recv = data.received;
      const text = fullPartySwap
        ? '全队随机重抽完成'
        : recv
          ? `神秘交换获得：${recv.shiny ? '闪光·' : ''}${getSpeciesZh(recv.speciesId, recv.name)} Lv.${recv.level}`
          : '换宠成功';
      setShopToast(text);
      window.setTimeout(() => setShopToast(current => current === text ? null : current), 4200);
    });
  };

  const handleStartBattleSim = async () => {
    if (!profile || !run || !activeNodeData || busyNodeAction) return;
    setBusyNodeAction(true);
    setLaunchError(null);
    try {
      const data = await saveRoomStep<{
        run: RunState;
        lockedWager?: 'money' | 'held_item' | 'iv_boost';
        lockedTargetMonUid?: string;
      }>('battle-sim-start', {
        nodeId: activeNodeData.node.id,
        wager: battleSimWager,
        targetMonUid: battleSimWager === 'iv_boost' ? battleSimTargetMonUid || undefined : undefined,
      }, value => {
        const saved = value.run.battleSimStateByNode?.[activeNodeData.node.id];
        return !!saved && value.run.activeNodeId === activeNodeData.node.id &&
          !!value.lockedWager && value.lockedWager === saved.lockedWager &&
          value.lockedTargetMonUid === saved.lockedTargetMonUid &&
          validRentalOrder(rentalList, saved.rentalParty);
      });
      setRun(data.run);
      if (data.lockedWager) setBattleSimWager(data.lockedWager);
      if (data.lockedTargetMonUid) setBattleSimTargetMonUid(data.lockedTargetMonUid);
      setEncounterConfirmed(true);
    } catch (error) {
      if (error instanceof CheckpointRejected) setLaunchError(error.message);
    } finally {
      setBusyNodeAction(false);
    }
  };

  const handleBattleFinish = async (result: BattleFinishPayload, overrideWildSpeciesId?: string) => {
    if (!activeNodeData) return false;
    return submitNodeCompletion({
      nodeId: activeNodeData.node.id,
      outcome: result.outcome,
      party: result.syncedParty,
      bag: result.bag,
      moneyDelta: result.moneyReward,
      caughtMon: result.caughtMon,
      wildSpeciesId:
        overrideWildSpeciesId ??
        (activeNodeData.encounter?.kind === 'WILD'
          ? activeNodeData.encounter.enemyTeam[0]?.speciesId
          : undefined),
      faintedInBattle: result.faintedInBattle,
      faintedPlayerUids: result.faintedPlayerUids,
      gimmickCharges: result.gimmickCharges,
      aiBattleReport: result.aiBattleReport,
      battleSimWager: activeNodeData.node.roomType === 'BATTLE_SIM' ? battleSimWager : undefined,
      battleSimTargetMonUid:
        activeNodeData.node.roomType === 'BATTLE_SIM' && battleSimWager === 'iv_boost'
          ? battleSimTargetMonUid || undefined
          : undefined,
    }, !!activeNodeData.encounter);
  };

  const handleShopBuy = async (itemId: string, options?: ShopBuyOptions) => {
    if (!activeNodeData) return;
    const targetMonUid = run?.party.some(m => m.uid === daycareTargetUid) ? daycareTargetUid : run?.party[0]?.uid;
    const qty = options?.quantity ?? 1;
    await changeRoom<RoomResult & { shopItems?: ShopItemDefinition[] }>('shop-buy', {
      itemId,
      quantity: qty,
      nodeId: activeNodeData.node.id,
      targetMonUid,
      targetFormSpeciesId: options?.targetFormSpeciesId,
    }, data => data.shopItems === undefined || (Array.isArray(data.shopItems) && data.shopItems.every(validShop)), data => {
      battleAudio.playHeal();
      if (data.shopItems) setActiveNodeData(prev => prev && { ...prev, shopItems: data.shopItems });
      const text = options?.isHealService
        ? '已全队恢复并补满水壶'
        : options?.itemLabel
          ? qty > 1
            ? `已购买「${options.itemLabel}」×${qty}`
            : `已购买「${options.itemLabel}」`
          : null;
      if (text) {
        setShopToast(text);
        window.setTimeout(() => setShopToast(current => current === text ? null : current), 2000);
      }
    });
  };

  const handleEventOption = async (opt: NodeEventOption) => {
    if (!run || !activeNodeData) return;
    const maxParty = getMaxPartySize(run.activeCurses);
    const nextParty = structuredClone(run.party);
    const nextBag = structuredClone(run.bag);

    if (opt.hpPercentDelta) {
      for (const mon of nextParty) {
        if (opt.hpPercentDelta >= 100) {
          mon.currentHp = mon.maxHp;
          mon.status = '';
          mon.moves.forEach((mv) => (mv.pp = mv.maxPp));
        } else if (mon.currentHp > 0) {
          const delta = Math.round((mon.maxHp * opt.hpPercentDelta) / 100);
          mon.currentHp = Math.max(1, Math.min(mon.maxHp, mon.currentHp + delta));
        }
      }
    }

    if (opt.grantSpeciesId && nextParty.length < maxParty) {
      const { createRogueMon } = await import('@rogue/battle-adapter/battle');
      nextParty.push(createRogueMon({ speciesId: opt.grantSpeciesId, level: Math.max(8, run.levelCap - 3) }));
    } else if (opt.grantBall) {
      nextBag.balls[opt.grantBall.id] = (nextBag.balls[opt.grantBall.id] ?? 0) + opt.grantBall.count;
    }

    if (opt.grantHeal) {
      nextBag.heals[opt.grantHeal.id] = (nextBag.heals[opt.grantHeal.id] ?? 0) + opt.grantHeal.count;
    }

    if (opt.grantHeldItem) {
      nextBag.heldItems = nextBag.heldItems ?? {};
      nextBag.heldItems[opt.grantHeldItem] = (nextBag.heldItems[opt.grantHeldItem] ?? 0) + 1;
    }

    await submitNodeCompletion({
      nodeId: activeNodeData.node.id,
      outcome: 'EVENT_DONE',
      party: nextParty,
      bag: nextBag,
      moneyDelta: opt.moneyDelta ?? 0,
      grantCharmId: opt.grantCharmId,
      grantCurseId: opt.grantCurseId,
      ...(activeNodeData.node.roomType === 'LAB' && opt.id === 'lab_supply' ? { labTakeSupply: true } : {}),
    });
  };

  if (runHydrating) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 overflow-y-auto p-5 text-center text-[var(--wf-ink)]">
        <div className="h-8 w-8 animate-spin rounded-full border-3 border-[color:var(--skin-accent)]/30 border-t-[color:var(--skin-accent)] motion-reduce:animate-none" />
        <div role="status" className="text-sm font-bold text-[var(--wf-ink-muted)]">{progressUi.loading}</div>
      </div>
    );
  }
  if (reviewNeeded || runLoadError) {
    return (
      <AdventureRecoveryPanel
        title={reviewNeeded ? progressUi.uncertain : runLoadError ?? progressUi.invalid}
        hint={reviewNeeded ? progressUi.recheck : undefined}
        retry={reviewProgress}
        onGoTown={onGoTown}
      />
    );
  }

  // 00. Active Victory Lap Continuous Real-Player Gauntlet (Zero between-battle editing / Zero staging buttons)
  if (run?.status === 'ACTIVE' && profile && run.victoryLap?.active && run.victoryLap.currentOpponent) {
    return (
      <VictoryLapArena
        key={`view-victory-lap-${run.id}`}
        saveRoomStep={saveRoomStep}
        profile={profile}
        run={run}
        onReviewProgress={reviewProgress}
        onRunAndProfileUpdated={(nextRun, nextProfile) => {
          setRun(nextRun);
          if (nextProfile) onProfileUpdated(nextProfile);
        }}
      />
    );
  }

  const pendingContest = run?.nodes.find(
    (node) =>
      node.roomType === 'CATCHING_CONTEST' &&
      node.id === run.activeNodeId &&
      Boolean(run.catchingContestByNode?.[node.id]?.settledResult?.pendingBattle)
  );
  const resumeContest = () => {
    if (!pendingContest) return;
    setPrizeGuard(false);
    closePrep();
    void handleEnterNode(pendingContest);
  };

  const renderWithPrepHost = (content: ReactNode) => (
    <>
      {content}
      {prepDrawerOpen && profile && run && run.status === 'ACTIVE' && (
        <Suspense fallback={null}>
          <PartyPrepDrawer
            profileId={profile.id}
            run={run}
            initialMonUid={prepTarget?.monUid}
            initialTab={prepTarget?.tab}
            syncMode={isBossPrepActive ? 'boss' : 'progress'}
            bossNodeId={isBossPrepActive ? activeNodeData?.node.id : undefined}
            onRunUpdated={updateParty}
            onUseFlask={handleUseFlaskGlobal}
            flaskBusy={busyNodeAction}
            onClose={closePrep}
            onResumeContest={
              pendingContest && !activeNodeData?.catchingContest ? resumeContest : undefined
            }
          />
        </Suspense>
      )}
    </>
  );

  // 0. Active Route Exploration Hub (Multi-Wild + Route Trainers + Ground Loot + Berry + Randoman)
  if (run && activeNodeData?.routeExplore) {
    const routeWildIvBonus =
      getWildIvFloorBonus(profile?.hubUpgrades) +
      (getCharacterCardById(run.equippedCardId || profile?.equippedCardId || 'brendan').wildIvFloorBonus ?? 0);
    return renderWithPrepHost(
      <div key="view-route" className="relative h-full">
        {launchError && (
          <div className="absolute inset-x-3 top-2 z-40">
            <NoticeBar tone="error" variant="floating" onDismiss={() => setLaunchError(null)}>
              {launchError}
            </NoticeBar>
          </div>
        )}
        {syncNotice && (
          <div className="pointer-events-none absolute inset-x-3 bottom-3 z-40">
            <NoticeBar
              tone="success"
              variant="floating"
              action={renderSyncNoticeAction()}
              onDismiss={() => setSyncNotice(null)}
            >
              {syncNotice.text}
            </NoticeBar>
          </div>
        )}
        <RouteExploreView
          profileId={profile?.id ?? ''}
          run={run}
          nodeId={activeNodeData.node.id}
          routeData={activeNodeData.routeExplore}
          caughtSpeciesIds={profile?.safariSpeciesIds}
          wildIvFloorBonus={routeWildIvBonus}
          playerHabitPrior={profile?.aiPlayerModel}
          onRunUpdated={setRun}
          onSyncSubStep={handleSyncRouteStep}
          onOpenPrep={() => openPrep()}
          onOpenPrepForMon={(uid, tab) => openPrep(uid, tab)}
          prepBadgeCount={prepBadgeCount}
          busySync={busyNodeAction}
          onLeaveRoute={() =>
            submitNodeCompletion({
              nodeId: activeNodeData.node.id,
              outcome: 'EVENT_DONE',
              party: run.party,
              bag: run.bag,
              moneyDelta: 0,
            })
          }
        />
      </div>
    );
  }

  // 0b. Active Hideout Raid (Grunt -> Supply Box -> Team Boss)
  if (run && activeNodeData?.hideoutRaid) {
    return renderWithPrepHost(
      <div key="view-hideout" className="relative flex h-full flex-col">
        {launchError && (
          <div className="px-3 pt-2">
            <NoticeBar tone="error" variant="inline" onDismiss={() => setLaunchError(null)}>
              {launchError}
            </NoticeBar>
          </div>
        )}
        {syncNotice && (
          <div className="px-3 pt-2">
            <NoticeBar
              tone="success"
              variant="inline"
              action={renderSyncNoticeAction()}
              onDismiss={() => setSyncNotice(null)}
            >
              {syncNotice.text}
            </NoticeBar>
          </div>
        )}
        <div className="min-h-0 flex-1">
          <HideoutRaidView
            run={run}
            nodeId={activeNodeData.node.id}
            raidData={activeNodeData.hideoutRaid}
            onSyncSubStep={handleSyncRouteStep}
            onFallenMons={(fallen) => setFallenNotice(fallen)}
            onOpenPrep={() => openPrep()}
            prepBadgeCount={prepBadgeCount}
            busySync={busyNodeAction}
            playerHabitPrior={profile?.aiPlayerModel}
            onFinishBoss={handleBattleFinish}
          />
        </div>
      </div>
    );
  }

  // 0c. Active Catching Contest (3 Contest Balls + Scoring Judge + Party Prep)
  if (run && activeNodeData?.catchingContest) {
    return renderWithPrepHost(
      <div key="view-contest" className="relative flex h-full flex-col">
        {launchError && (
          <div className="px-3 pt-2">
            <NoticeBar tone="error" variant="inline">
              {launchError}
              <button type="button" className="wf-btn wf-btn-cyan ml-2 min-h-11" onClick={reviewProgress}>
                {progressUi.reload}
              </button>
            </NoticeBar>
          </div>
        )}
        <div className="min-h-0 flex-1">
          <CatchingContestView
            saveRoomStep={saveRoomStep}
            nodeId={activeNodeData.node.id}
            run={run}
            contestData={activeNodeData.catchingContest}
            initialSettled={activeNodeData.catchingContestSettled}
            checkpointVersion={activeNodeData.contestCheckpointVersion}
            onReturnToMap={() => {
              setActiveNodeData(null);
              setSelectedNode(activeNodeData.node);
              setSelectableNodeIds([activeNodeData.node.id]);
            }}
            caughtSpeciesIds={profile?.safariSpeciesIds}
            busyNodeAction={busyNodeAction || !!launchError}
            claimRejected={!!launchError}
            onRunUpdated={setRun}
            onOpenPrep={() => openPrep()}
            prepBadgeCount={prepBadgeCount}
            onReviewProgress={reviewProgress}
            onFinishContest={(payload) =>
              submitNodeCompletion({
                nodeId: activeNodeData.node.id,
                ...payload,
              }, payload.outcome === 'LOSE')
            }
          />
        </div>
      </div>
    );
  }

  // 0d. Active Honey Tree View (Attracted Wild Mon + Pokéblock Bait)
  if (run && activeNodeData?.honeyTree) {
    return renderWithPrepHost(
      <div key="view-honey" className="relative flex h-full flex-col">
        {launchError && (
          <div className="px-3 pt-2">
            <NoticeBar tone="error" variant="inline" onDismiss={() => setLaunchError(null)}>
              {launchError}
            </NoticeBar>
          </div>
        )}
        <div className="min-h-0 flex-1">
          <HoneyTreeView
            saveRoomStep={saveRoomStep}
            profileId={profile?.id ?? ''}
            run={run}
            nodeId={activeNodeData.node.id}
            honeyTree={activeNodeData.honeyTree}
            caughtSpeciesIds={profile?.safariSpeciesIds}
            busyNodeAction={busyNodeAction}
            onRunUpdated={setRun}
            onOpenPrep={() => openPrep()}
            onOpenPrepForMon={(uid, tab) => openPrep(uid, tab)}
            prepBadgeCount={prepBadgeCount}
            onFinishEncounter={handleBattleFinish}
            onLeaveTree={() =>
              submitNodeCompletion({
                nodeId: activeNodeData.node.id,
                outcome: 'EVENT_DONE',
                party: run.party,
                bag: run.bag,
                moneyDelta: 0,
              })
            }
          />
        </div>
      </div>
    );
  }

  // 1. Active Combat View (with Authentic Pre-Battle Cards for BOSS / BATTLE_SIM / WILD_DEN / LEGENDARY)
  if (run && activeNodeData?.encounter) {
    const enc = activeNodeData.encounter;
    const rType = activeNodeData.node.roomType;
    const flaskCharges = run.flaskCharges ?? 3;
    const flaskMax = run.flaskMaxCharges ?? 3;
    const needsHeal = run.party.some(
      (m) => m.currentHp > 0 && (m.currentHp < m.maxHp || Boolean(m.status) || m.moves.some((mv) => mv.pp < mv.maxPp))
    );

    // 1a. BOSS Foyer Prep Hall (Game-first: single opponent panel, 3D .wf-btn prep strip, no stacked boxes)
    if (rType === 'BOSS' && !encounterConfirmed) {
      const stageBadge = formatSubTypeZh(activeNodeData.node.subType) || `第${run.stage + 1}关`;
      const bossScoutedIntel = run.signIntelBought?.[`s${run.stage}`];
      const hasBossIdentityIntel = Boolean(bossScoutedIntel?.lead || bossScoutedIntel?.ace);
      const maskedBossTitle =
        run.stage < 8
          ? `第${run.stage + 1}道馆馆主`
          : run.stage < 12
            ? `四天王 ${run.stage - 7}`
            : run.stage >= 13
              ? '终极冠军'
              : '联盟冠军';
      const foyerBossTitle = hasBossIdentityIntel
        ? enc.enemyName.replace(/[（(][^）)]*系[）)]/g, '').trim()
        : maskedBossTitle;
      return renderWithPrepHost(
        <div key="view-boss-foyer" className="relative flex h-full flex-col justify-between gap-2.5 p-3 text-[var(--wf-ink)]">
          <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto">
            <div className="wf-panel flex items-center gap-3 p-3.5">
              {hasBossIdentityIntel ? (
                <TrainerAvatar sprite={enc.trainerSprite} alt={foyerBossTitle} variant="boss" className="h-16 w-16 shrink-0 rounded-2xl" />
              ) : (
                <div
                  aria-label="未侦察馆主"
                  className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-[var(--wf-border-card)] bg-[var(--wf-seg-bg)] text-2xl font-black text-[var(--wf-ink-muted)]"
                >
                  ?
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="wf-keep-white rounded-full bg-[#e11d48] px-2 py-0.5 text-[10px] font-black text-white">
                      {stageBadge}
                    </span>
                    {enc.specialtyType && <TypeBadge type={enc.specialtyType} size="xs" />}
                    {enc.trainerPokeballSlug && (
                      <ItemSprite itemKey={enc.trainerPokeballSlug} alt="球" className="h-5 w-5 shrink-0" />
                    )}
                    {enc.weatherLabelZh && (
                      <span className="rounded-full bg-[#ff9421]/15 px-2 py-0.5 text-[10px] font-black text-[#c2410c] dark:text-[#fdba74]">
                        {enc.weatherLabelZh}
                      </span>
                    )}
                  </div>
                  <RunCharmsCursesTrigger
                    activeCharms={run.activeCharms}
                    activeCurses={run.activeCurses}
                    variant="bar"
                  />
                </div>
                <div className="mt-1 flex items-baseline justify-between gap-2">
                  <h2 className="truncate text-lg font-black text-[var(--wf-ink)]">{foyerBossTitle}</h2>
                  <span className="font-pixel-num shrink-0 text-xs font-black text-[#c2410c] dark:text-[#fdba74]">
                    {enc.enemyTeam.length} 只
                  </span>
                </div>
              </div>
            </div>

            {/* Scouted Sign Intel Banner (Persisted from SIGN node so paid intel stays visible right before Boss!) */}
            {(() => {
              const scouted = run.signIntelBought?.[`s${run.stage}`];
              if (!scouted || (!scouted.leadMon && !scouted.aceMon)) return null;
              return (
                <div className="wf-panel flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2 text-xs">
                  <span className="text-[10.5px] font-black text-[color:var(--skin-accent-strong)]">路标情报</span>
                  {scouted.leadMon && (
                    <span className="inline-flex flex-wrap items-center gap-1 font-black text-[var(--wf-ink)]">
                      <PokemonSprite
                        speciesId={scouted.leadMon.speciesId}
                        dexNum={scouted.leadMon.dexNum}
                        variant="gen5"
                        className="h-5 w-5"
                      />
                      <span className="text-[10px] text-[color:var(--skin-accent-strong)]">首发</span>
                      <span>{getSpeciesZh(scouted.leadMon.speciesId, scouted.leadMon.name)}</span>
                      <span className="font-pixel-num text-[10px] text-[#c2410c] dark:text-[#fbbf24]">Lv.{scouted.leadMon.level}</span>
                      {(scouted.leadMon.types ?? []).map((t) => (
                        <TypeBadge key={t} type={t} size="xs" iconOnly />
                      ))}
                    </span>
                  )}
                  {scouted.aceMon && (
                    <span className="inline-flex flex-wrap items-center gap-1 font-black text-[var(--wf-ink)]">
                      <PokemonSprite
                        speciesId={scouted.aceMon.speciesId}
                        dexNum={scouted.aceMon.dexNum}
                        variant="gen5"
                        className="h-5 w-5"
                      />
                      <span className="text-[10px] text-[#be123c] dark:text-[#fda4af]">王牌</span>
                      <span>{getSpeciesZh(scouted.aceMon.speciesId, scouted.aceMon.name)}</span>
                      <span className="font-pixel-num text-[10px] text-[#c2410c] dark:text-[#fbbf24]">Lv.{scouted.aceMon.level}</span>
                      {(scouted.aceMon.types ?? []).map((t) => (
                        <TypeBadge key={t} type={t} size="xs" iconOnly />
                      ))}
                    </span>
                  )}
                </div>
              );
            })()}

            {/* Prep Actions: Free Boss Level Sync / Flask / Paid Heal / Party Prep */}
            <div className={`grid gap-1.5 ${run.healingFlaskEnabled ? 'grid-cols-4' : 'grid-cols-3'}`}>
              <button
                type="button"
                disabled={busyNodeAction || laggingBossCount === 0}
                onClick={() => void handleSyncPartyLevel('boss', { nodeId: activeNodeData.node.id })}
                className={`wf-btn min-h-12 h-auto py-1.5 flex-col gap-0.5 text-[10px] leading-tight ${
                  laggingBossCount > 0 ? 'wf-btn-gold' : 'wf-btn-slate opacity-65'
                }`}
              >
                <TrendingUp className="h-4 w-4 shrink-0" />
                <span className="text-center">
                  {laggingBossCount > 0
                    ? `同步 Lv.${run.levelCap} (${laggingBossCount})`
                    : `已满 Lv.${run.levelCap}`}
                </span>
              </button>
              {run.healingFlaskEnabled && (
                <button
                  type="button"
                  disabled={busyNodeAction || flaskCharges <= 0 || !needsHeal}
                  onClick={() => void handleUseFlaskGlobal()}
                  className="wf-btn wf-btn-cyan min-h-12 h-auto py-1.5 flex-col gap-0.5 text-[10px] leading-tight"
                >
                  <Droplets className="h-4 w-4 shrink-0" />
                  <span>水壶 {flaskCharges}/{flaskMax}</span>
                </button>
              )}
              <button
                type="button"
                disabled={busyNodeAction || !needsHeal || run.money < bossHealCost}
                onClick={handleBossPaidHeal}
                className="wf-btn wf-btn-emerald min-h-12 h-auto py-1.5 flex-col gap-0.5 text-[10px] leading-tight"
              >
                <Coins className="h-4 w-4 shrink-0" />
                <span>满血 ₽{bossHealCost}</span>
              </button>
              <PrepTriggerButton
                variant="tile"
                badgeCount={prepBadgeCount}
                onClick={() => openPrep()}
              />
            </div>

            {launchError && (
              <NoticeBar tone="error" variant="inline" onDismiss={() => setLaunchError(null)}>
                {launchError}
              </NoticeBar>
            )}
            {syncNotice && (
              <NoticeBar
                tone="success"
                variant="inline"
                action={renderSyncNoticeAction()}
                onDismiss={() => setSyncNotice(null)}
              >
                {syncNotice.text}
              </NoticeBar>
            )}

            {/* Interactive Party Overview (1-Tap Lead Swap or Open Mon Prep!) */}
            <div className="grid grid-cols-2 gap-2">
              {run.party.map((m, idx) => {
                const isLead = idx === 0;
                const fainted = m.currentHp <= 0;
                return (
                  <PartyMonCard
                    key={m.uid}
                    speciesId={m.speciesId}
                    name={m.name}
                    dexNum={m.dexNum}
                    shiny={m.shiny}
                    level={m.level}
                    hp={m.currentHp}
                    maxHp={m.maxHp}
                    item={m.item}
                    status={m.status}
                    highlighted={isLead}
                    fainted={fainted}
                    disabled={busyNodeAction}
                    onClick={() => {
                      if (isLead) openPrep(m.uid, 'moves');
                      else if (fainted) openPrep(m.uid, 'heals');
                      else void handleQuickSetLead(idx);
                    }}
                    badge={
                      isLead ? (
                        <span className="font-sans font-bold text-emerald-600 dark:text-emerald-400">首发·整备</span>
                      ) : fainted ? (
                        <span className="font-sans font-bold text-rose-500 dark:text-rose-400">濒死·复活</span>
                      ) : (
                        <span className="font-sans text-[10px] text-[color:var(--skin-accent-strong)]">点换首发</span>
                      )
                    }
                  />
                );
              })}
            </div>
          </div>

          <button
            type="button"
            disabled={busyNodeAction}
            onClick={() => battleEntry.request(() => setEncounterConfirmed(true))}
            className="wf-btn wf-btn-danger h-12 w-full shrink-0 gap-1.5 text-sm"
          >
            <Swords className="h-4 w-4" />
            <span>开始 Boss 战</span>
          </button>
        </div>
      );
    }

    // 1b. BATTLE_SIM Pre-Battle Fair 3v3 Rental Preview + True-Risk Wager Card (Option A)
    if (rType === 'BATTLE_SIM' && !encounterConfirmed) {
      const wp = enc.battleSimWagerPreview;
      const moneyWin = wp?.moneyWin ?? 2000 + run.stage * 300;
      const moneyLosePct = wp?.moneyLosePct ?? 40;
      const ivWinDelta = wp?.ivWinDelta ?? 8;
      const ivLoseDelta = wp?.ivLoseDelta ?? 6;
      const itemPrizeNameZh = wp?.itemPrizeNameZh ?? '精选携带物';
      const itemPrizeId = wp?.itemPrizeId ?? 'leftovers';
      const itemWinBonus = wp?.itemWinBonusMoney ?? 400;
      const itemLoseCount = wp?.itemLoseCount ?? 2;

      const wagers: Array<{
        id: 'money' | 'held_item' | 'iv_boost';
        title: string;
        winText: string;
        loseText: string;
        itemKey: string;
      }> = [
        {
          id: 'held_item',
          title: '精选携带物',
          winText: `${itemPrizeNameZh} ×1 + ₽${itemWinBonus}`,
          loseText: `没收 ${itemLoseCount} 件常规补给，不足扣 25% 现金`,
          itemKey: itemPrizeId,
        },
        {
          id: 'money',
          title: '高额赏金',
          winText: `+₽${moneyWin.toLocaleString()}`,
          loseText: `扣除 ${moneyLosePct}% 局内现金`,
          itemKey: 'amulet-coin',
        },
        {
          id: 'iv_boost',
          title: '个体特训',
          winText: `自选队友全 6 项个体 +${ivWinDelta} + ₽400`,
          loseText: `所选队友全 6 项个体 -${ivLoseDelta}`,
          itemKey: 'bottle-cap',
        },
      ];
      return (
        <div key="view-sim-foyer" className="flex h-full flex-col justify-between gap-3 p-3 text-[var(--wf-ink)]">
          <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto">
            <div className="wf-panel flex items-center justify-between gap-2 p-3">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="wf-keep-white rounded-full bg-[#ff9421] px-2 py-0.5 text-[10px] font-black text-white">
                    公平 3v3 租借战
                  </span>
                  <span className="text-[10.5px] font-bold text-[#be123c] dark:text-[#fda4af]">禁背包道具 · 真赌注</span>
                </div>
                <h2 className="mt-1 truncate text-base font-black text-[var(--wf-ink)]">{enc.enemyName}</h2>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <RunCharmsCursesTrigger
                  activeCharms={run.activeCharms}
                  activeCurses={run.activeCurses}
                  variant="bar"
                />
                <Swords className="h-6 w-6 shrink-0 text-[#ff9421]" />
              </div>
            </div>

            {launchError && (
              <NoticeBar tone="error" variant="inline" onDismiss={() => setLaunchError(null)}>
                {launchError}
              </NoticeBar>
            )}

            {/* Rental Squad Preview (1-Tap to swap Rental Lead!) */}
            {rentalList.length > 0 && (
              <div className="wf-panel p-2.5">
                <div className="mb-1.5 flex items-center justify-between text-[10.5px] font-black text-[var(--wf-ink-muted)]">
                  <span>我方租借队</span>
                  <span className="font-pixel-num text-[color:var(--skin-accent-strong)]">
                    点换首发 · Lv.{rentalList[0]?.level} · 6V
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {rentalList.map((rm, idx) => (
                    <button
                      key={rm.uid}
                      type="button"
                      onClick={() => {
                        if (idx === 0) return;
                        const next = [...rentalList];
                        [next[0], next[idx]] = [next[idx], next[0]];
                        setBattleSimRentalOrder(next);
                        battleAudio.playHeal();
                      }}
                      className={`flex flex-col items-center rounded-xl px-1.5 py-1.5 transition ${
                        idx === 0 || (enc.doubles && idx === 1)
                          ? 'bg-[color:var(--skin-accent)]/15 ring-1 ring-[color:var(--skin-accent)]'
                          : 'bg-[var(--wf-seg-bg)] active:opacity-80'
                      }`}
                    >
                      <PokemonSprite
                        speciesId={rm.speciesId}
                        dexNum={rm.dexNum}
                        variant="gen5"
                        className="h-9 w-9 object-contain"
                      />
                      <span className="max-w-full truncate text-[10px] font-black text-[var(--wf-ink)]">
                        {idx === 0 ? '首发 · ' : enc.doubles && idx === 1 ? '副首发 · ' : ''}
                        {getSpeciesZh(rm.speciesId, rm.name)}
                      </span>
                      {rm.item && (
                        <span className="max-w-full truncate text-[10px] font-bold text-[#c2410c] dark:text-[#fbbf24]">
                          {getHeldItemZh(rm.item)}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {(() => {
              const simLocked = Boolean(run.battleSimStateByNode?.[activeNodeData.node.id]?.lockedWager);
              return (
                <>
                  <div className="flex flex-col gap-2">
                    {wagers.map((w) => {
                      const active = battleSimWager === w.id;
                      return (
                        <button
                          key={w.id}
                          type="button"
                          disabled={simLocked && !active}
                          onClick={() => {
                            if (!simLocked) setBattleSimWager(w.id);
                          }}
                          className={`wf-panel flex items-center gap-3 p-2.5 text-left transition active:scale-[0.99] disabled:opacity-45 ${
                            active ? '!border-[#ff9421] ring-2 ring-[#ff9421]/30' : ''
                          }`}
                        >
                          <ItemSprite itemKey={w.itemKey} alt={w.title} className="h-8 w-8 shrink-0" />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 text-xs font-black text-[var(--wf-ink)]">
                              <span>{w.title}</span>
                              {simLocked && active && (
                                <span className="rounded bg-[#ff9421]/18 px-1.5 py-0.5 text-[10px] font-black text-[#c2410c] dark:text-[#fbbf24]">
                                  已锁定
                                </span>
                              )}
                            </div>
                            <div className="font-pixel-num flex items-center gap-1 text-[11px] font-black text-[color:var(--skin-accent-ink)]">
                              <Trophy className="h-3 w-3 shrink-0" aria-label="胜利奖励" />
                              <span>{w.winText}</span>
                            </div>
                            <div className="font-pixel-num flex items-center gap-1 text-[10px] font-bold text-[#e11d48] dark:text-[#fda4af]">
                              <AlertTriangle className="h-3 w-3 shrink-0" aria-label="失败代价" />
                              <span>{w.loseText}</span>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Teammate Selector when iv_boost wager is chosen */}
                  {battleSimWager === 'iv_boost' && run.party.length > 0 && (() => {
                    const hasNonMaxLiving = run.party.some(
                      (pm) =>
                        pm.currentHp > 0 &&
                        pm.ivs.hp + pm.ivs.atk + pm.ivs.def + pm.ivs.spa + pm.ivs.spd + pm.ivs.spe < 186
                    );
                    return (
                      <div className="wf-panel p-2.5">
                        <div className="mb-1.5 flex items-center justify-between text-[10.5px] font-black text-[var(--wf-ink-muted)]">
                          <span>特训目标队友</span>
                          {!hasNonMaxLiving && (
                            <span className="text-[#e11d48] dark:text-[#fda4af]">存活队友均已满 6V</span>
                          )}
                        </div>
                        <div className="grid grid-cols-3 gap-1.5">
                          {run.party.map((pm) => {
                            const ivSum =
                              pm.ivs.hp + pm.ivs.atk + pm.ivs.def + pm.ivs.spa + pm.ivs.spd + pm.ivs.spe;
                            const isMaxed = ivSum >= 186;
                            const fainted = pm.currentHp <= 0;
                            const disabledTarget = simLocked || fainted || (isMaxed && hasNonMaxLiving);
                            const selected = (battleSimTargetMonUid || run.party[0]?.uid) === pm.uid;
                            return (
                              <button
                                key={pm.uid}
                                type="button"
                                disabled={disabledTarget}
                                onClick={() => setBattleSimTargetMonUid(pm.uid)}
                                className={`flex flex-col items-center rounded-xl px-1.5 py-1 transition disabled:cursor-not-allowed disabled:opacity-45 ${
                                  selected
                                    ? 'bg-[#f59e0b]/15 ring-1 ring-[#f59e0b]'
                                    : 'bg-[var(--wf-seg-bg)] opacity-85'
                                }`}
                              >
                                <PokemonSprite
                                  speciesId={pm.speciesId}
                                  dexNum={pm.dexNum}
                                  variant="gen5"
                                  className={`h-7 w-7 ${fainted ? 'grayscale' : ''}`}
                                />
                                <span className="max-w-full truncate text-[10px] font-black">
                                  {getSpeciesZh(pm.speciesId, pm.name)}
                                </span>
                                <span className="font-pixel-num text-[10px] font-bold text-[#c2410c] dark:text-[#fbbf24]">
                                  {fainted ? '濒死' : isMaxed ? '已6V' : `IV ${ivSum}`}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}
                </>
              );
            })()}
          </div>
          {(() => {
            const simLocked = Boolean(run.battleSimStateByNode?.[activeNodeData.node.id]?.lockedWager);
            return (
              <div className="grid shrink-0 grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={busyNodeAction || simLocked}
                  onClick={() =>
                    submitNodeCompletion({
                      nodeId: activeNodeData.node.id,
                      outcome: 'EVENT_DONE',
                      party: run.party,
                      bag: run.bag,
                      moneyDelta: 0,
                    })
                  }
                  className="wf-btn wf-btn-slate h-11 text-xs disabled:opacity-50"
                >
                  {simLocked ? '赌注已锁定' : '放弃离开'}
                </button>
                <button
                  type="button"
                  disabled={busyNodeAction}
                  onClick={() => battleEntry.request(handleStartBattleSim)}
                  className="wf-btn wf-btn-gold h-11 text-xs disabled:opacity-50"
                >
                  {busyNodeAction ? '锁定赌注…' : simLocked ? '继续租借战' : '下注开战'}
                </button>
              </div>
            );
          })()}
        </div>
      );
    }

    // 1c. WILD_DEN Encounter Preview Stage (TacticalSceneShell + 2-Step Bypass Confirmation; LEGENDARY enters BattleArena directly with fullscreen intro cinematic)
    if (rType === 'WILD_DEN' && !encounterConfirmed) {
      const leadEnemy = enc.enemyTeam[0];
      const leadDex = leadEnemy ? getDexSpeciesById(leadEnemy.speciesId) : undefined;
      const stageBiome = resolveBattleBiome(rType, 'WILD', leadDex?.types?.[0], run.stage, run.seed);
      return renderWithPrepHost(
        <TacticalSceneShell
          key="view-wild-den-foyer"
          stage={
            <TacticalStageFrame
              bgImage={stageBiome.bgImage}
              bgAlt={stageBiome.labelZh}
              biomeId={stageBiome.id}
              bgFilter={stageBiome.bgFilter}
              atmosphereGradient={stageBiome.atmosphereGradient}
              horizonGlow={stageBiome.horizonGlow}
              stageClassName="h-[clamp(204px,31dvh,248px)]"
            >
              <div className="relative z-20 flex items-center justify-between gap-2 px-2.5 pt-2">
                <div className="flex items-center gap-1.5">
                  <span className="inline-flex h-6 items-center gap-1 rounded-md border border-emerald-300/45 bg-slate-950/75 px-2 text-[10.5px] font-black text-emerald-200 shadow">
                    野生巢穴
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <RunCharmsCursesTrigger
                    activeCharms={run.activeCharms}
                    activeCurses={run.activeCurses}
                    variant="overlay"
                  />
                  <PrepTriggerButton
                    variant="overlay"
                    badgeCount={prepBadgeCount}
                    onClick={() => openPrep()}
                  />
                </div>
              </div>

              {leadEnemy && (
                <div className="relative z-10 flex flex-1 flex-col items-center justify-center pb-2">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute h-28 w-28 rounded-full blur-xl"
                    style={{
                      background: 'radial-gradient(circle, rgba(56,189,248,0.28) 0%, transparent 72%)',
                    }}
                  />
                  <button
                    type="button"
                    disabled={busyNodeAction}
                    onClick={() => {
                      setConfirmBypass(false);
                      battleEntry.request(() => setEncounterConfirmed(true));
                    }}
                    className="group relative flex flex-col items-center transition-transform hover:scale-105 active:scale-95 disabled:opacity-60"
                  >
                    <PokemonSprite
                      speciesId={leadEnemy.speciesId}
                      dexNum={leadEnemy.dexNum}
                      shiny={leadEnemy.shiny}
                      variant="sky-gen9"
                      className="animate-sprite-idle h-28 w-28 object-contain drop-shadow-[0_10px_16px_rgba(0,0,0,0.68)]"
                    />
                    <span className="font-pixel-num -mt-1 flex items-center gap-1 rounded-full border border-cyan-300/55 bg-[#0d121d]/85 px-3 py-1 text-[11px] font-extrabold text-cyan-100 shadow-lg">
                      {leadEnemy.shiny && <ShinyIcon className="h-3.5 w-3.5 shrink-0" pulse />}
                      {leadEnemy.uniqueMeta && (
                        <UniqueBadge rarity={leadEnemy.uniqueMeta.rarity} iconOnly compact />
                      )}
                      <span>
                        {getSpeciesZh(leadEnemy.speciesId, leadEnemy.name)} Lv.{leadEnemy.level}
                      </span>
                    </span>
                  </button>
                </div>
              )}
            </TacticalStageFrame>
          }
          infoPanel={
            <TacticalInfoCard
              header={
                <div className="flex items-center justify-between gap-2 bg-[var(--ui-surface-inset)] px-3 py-2 text-[11px] font-bold">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate text-xs font-black text-[var(--ui-text)]">
                      {leadEnemy ? getSpeciesZh(leadEnemy.speciesId, leadEnemy.name) : '野生宝可梦'}
                    </span>
                    <div className="flex shrink-0 items-center gap-1">
                      {(leadDex?.types ?? []).map((t) => (
                        <TypeBadge key={t} type={t} size="xs" />
                      ))}
                    </div>
                  </div>
                  {run.healingFlaskEnabled && (
                    <button
                      type="button"
                      disabled={busyNodeAction || flaskCharges <= 0 || !needsHeal}
                      onClick={handleUseFlaskGlobal}
                      className="wf-btn wf-btn-cyan h-7 shrink-0 gap-1 !rounded-lg px-2 text-[10.5px]"
                    >
                      <Droplets className="h-3.5 w-3.5" />
                      <span>水壶 {flaskCharges}/{flaskMax}</span>
                    </button>
                  )}
                </div>
              }
            >
              {null}
            </TacticalInfoCard>
          }
          console={
            <TacticalActionConsole>
              <div className="flex h-full flex-col justify-between gap-2">
                <div className="space-y-2">
                  {launchError && (
                    <NoticeBar tone="error" variant="inline" onDismiss={() => setLaunchError(null)}>
                      {launchError}
                    </NoticeBar>
                  )}
                  {syncNotice && (
                    <NoticeBar
                      tone="success"
                      variant="inline"
                      action={renderSyncNoticeAction()}
                      onDismiss={() => setSyncNotice(null)}
                    >
                      {syncNotice.text}
                    </NoticeBar>
                  )}
                  <div className="grid grid-cols-2 gap-2">
                    {run.party.map((m, idx) => {
                      const isLead = idx === 0;
                      const fainted = m.currentHp <= 0;
                      return (
                        <PartyMonCard
                          key={m.uid}
                          speciesId={m.speciesId}
                          name={m.name}
                          dexNum={m.dexNum}
                          shiny={m.shiny}
                          level={m.level}
                          hp={m.currentHp}
                          maxHp={m.maxHp}
                          item={m.item}
                          status={m.status}
                          highlighted={isLead}
                          fainted={fainted}
                          disabled={busyNodeAction}
                          onClick={() => {
                            if (isLead) openPrep(m.uid, 'moves');
                            else if (fainted) openPrep(m.uid, 'heals');
                            else void handleQuickSetLead(idx);
                          }}
                          badge={
                            isLead ? (
                              <span className="font-sans font-bold text-emerald-600 dark:text-emerald-400">首发·整备</span>
                            ) : fainted ? (
                              <span className="font-sans font-bold text-rose-500 dark:text-rose-400">濒死·复活</span>
                            ) : (
                              <span className="font-sans text-[10px] text-[color:var(--skin-accent-strong)]">点换首发</span>
                            )
                          }
                        />
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    disabled={busyNodeAction}
                    onClick={() => {
                      if (!confirmBypass) {
                        setConfirmBypass(true);
                        triggerHaptic(14);
                        return;
                      }
                      setConfirmBypass(false);
                      submitNodeCompletion({
                        nodeId: activeNodeData.node.id,
                        outcome: 'EVENT_DONE',
                        party: run.party,
                        bag: run.bag,
                        moneyDelta: 0,
                      });
                    }}
                    className={`wf-btn h-11 text-xs disabled:opacity-50 ${
                      confirmBypass ? 'wf-btn-danger' : 'wf-btn-slate'
                    }`}
                  >
                    {confirmBypass ? '确认绕行' : '绕行'}
                  </button>
                  <button
                    type="button"
                    disabled={busyNodeAction}
                    onClick={() => {
                      setConfirmBypass(false);
                      battleEntry.request(() => setEncounterConfirmed(true));
                    }}
                    className="wf-btn wf-btn-cyan h-11 text-xs disabled:opacity-50"
                  >
                    发起遭遇
                  </button>
                </div>
              </div>
            </TacticalActionConsole>
          }
        />
      );
    }

    const emptySimBag: RunState['bag'] = {
      balls: {
        'poke-ball': 0,
        'great-ball': 0,
        'ultra-ball': 0,
        'master-ball': 0,
        'quick-ball': 0,
        'dusk-ball': 0,
        'timer-ball': 0,
      },
      heals: {
        potion: 0,
        'super-potion': 0,
        'hyper-potion': 0,
        'full-restore': 0,
        revive: 0,
        'max-ether': 0,
      },
      heldItems: {},
      tms: {},
    };

    const battlePlayerAvatar = profile
      ? {
          sprite: resolveEquippedTrainerSprite(profile, profile.equippedCardId ?? 'brendan', getSpeciesLineageIds),
          frameId: profile.equippedFrameId,
          nickname: profile.nickname,
        }
      : undefined;

    return (
      <BattleArena
        key={`view-battle-${activeNodeData.node.id}`}
        roomType={activeNodeData.node.roomType}
        isRentalSim={isRentalBattleSim}
        playerAvatar={battlePlayerAvatar}
        initialParty={isRentalBattleSim ? rentalList : run.party}
        enemyTeam={enc.enemyTeam}
        initialBag={isRentalBattleSim ? emptySimBag : run.bag}
        config={{
          kind: enc.kind,
          enemyName: enc.battleEnemyName ?? enc.enemyName,
          levelCap: run.levelCap,
          softLevelCap: run.softLevelCap ?? run.levelCap,
          stage: run.stage,
          difficulty: run.difficulty,
          speciesCatchCounts: run.speciesCatchCounts,
          caughtSpeciesIds: profile?.safariSpeciesIds,
          overLevel: Boolean(run.configLab?.overLevel),
          evGain: run.configLab?.evGain ?? true,
          doubles: enc.doubles,
          releaseFainted: Boolean(run.configLab?.releaseOnFaint),
          maxPartySize: getMaxPartySize(run.activeCurses),
          trainerSprite: enc.trainerSprite,
          specialtyType: enc.specialtyType,
          initialWeather: enc.initialWeather,
          initialTerrain: enc.initialTerrain,
          activeCharms: run.activeCharms,
          activeCurses: run.activeCurses,
          enabledGimmicks: run.enabledGimmicks,
          enemyGimmicksEnabled: !isRentalBattleSim && Boolean(run.enemyGimmicksEnabled),
          gimmickCharges: run.gimmickCharges,
          isKeyBattle: enc.kind === 'BOSS' || activeNodeData.node.roomType === 'MINIBOSS',
          battleRole: resolveMapNodeBattleRole(activeNodeData.node.roomType, run.stage),
          aiConfig: aiRemoteConfig,
          aiProfileId: profile?.id,
          initialPlayerIntel:
            resolveMapNodeBattleRole(activeNodeData.node.roomType, run.stage) === 'RIVAL'
              ? run.rivalIntel
              : undefined,
          playerHabitPrior: profile?.aiPlayerModel,
          wildCaptureBonusMult: run.wildCaptureBonusMult,
          cardExpMult: run.cardExpMult,
          trainerBountyMult: run.cardBountyMult,
          battleSeed: `${run.seed}-${activeNodeData.node.id}`,
          expAll: run.configLab?.expAll ?? true,
          patchMode: Boolean(run.patchMode),
        }}
        onFinish={handleBattleFinish}
        onReviewProgress={reviewProgress}
      />
    );
  }

  // 2. Active Reststop Shop View (with optional Gatekeeper Rival battle on exit)
  if (run && activeNodeData?.shopItems) {
    const reststopRival = activeNodeData.reststopRival;
    if (reststopRivalBattle && reststopRival) {
      const restLabel = formatSubTypeZh(activeNodeData.reststopSubType) || '休息站';
      const battlePlayerAvatar = profile
        ? {
            sprite: resolveEquippedTrainerSprite(profile, profile.equippedCardId ?? 'brendan', getSpeciesLineageIds),
            frameId: profile.equippedFrameId,
            nickname: profile.nickname,
          }
        : undefined;
      return (
        <BattleArena
          key={`view-reststop-rival-${activeNodeData.node.id}`}
          titleBadge={`${restLabel} · ${reststopRival.enemyName}`}
          roomType="RESTSTOP"
          playerAvatar={battlePlayerAvatar}
          initialParty={run.party}
          enemyTeam={reststopRival.enemyTeam}
          initialBag={run.bag}
          config={{
            kind: 'TRAINER',
            enemyName: reststopRival.enemyName,
            levelCap: run.levelCap,
            softLevelCap: run.softLevelCap ?? run.levelCap,
            stage: run.stage,
            difficulty: run.difficulty,
            speciesCatchCounts: run.speciesCatchCounts,
            caughtSpeciesIds: profile?.safariSpeciesIds,
            overLevel: Boolean(run.configLab?.overLevel),
            evGain: run.configLab?.evGain ?? true,
            doubles:
              run.battleFormat === 'DOUBLES' &&
              run.party.filter((m) => m.currentHp > 0).length >= 2 &&
              reststopRival.enemyTeam.length >= 2,
            releaseFainted: Boolean(run.configLab?.releaseOnFaint),
            maxPartySize: getMaxPartySize(run.activeCurses),
            trainerSprite: reststopRival.trainerSprite,
            specialtyType: reststopRival.specialtyType,
            activeCharms: run.activeCharms,
            activeCurses: run.activeCurses,
            enabledGimmicks: run.enabledGimmicks,
            enemyGimmicksEnabled: Boolean(run.enemyGimmicksEnabled),
            gimmickCharges: run.gimmickCharges,
            isKeyBattle: true,
            battleRole: 'RIVAL',
            aiConfig: aiRemoteConfig,
            aiProfileId: profile?.id,
            initialPlayerIntel: run.rivalIntel,
            playerHabitPrior: profile?.aiPlayerModel,
            wildCaptureBonusMult: run.wildCaptureBonusMult,
            cardExpMult: run.cardExpMult,
            trainerBountyMult: run.cardBountyMult,
            battleSeed: `${run.seed}-${activeNodeData.node.id}-${reststopRival.id}-a${reststopRivalRetryCount}`,
            expAll: run.configLab?.expAll ?? true,
            patchMode: Boolean(run.patchMode),
          }}
          onFinish={async (result) => {
            const syncRes = await handleSyncRouteStep({
              outcome: result.outcome,
              party: result.syncedParty,
              bag: result.bag,
              moneyDelta: result.moneyReward,
              battleKind: 'TRAINER',
              isRivalGatekeeper: true,
              faintedInBattle: result.faintedInBattle,
              faintedPlayerUids: result.faintedPlayerUids,
              gimmickCharges: result.gimmickCharges,
              clearedTrainerId: result.outcome === 'WIN' ? reststopRival.id : undefined,
              aiBattleReport: result.aiBattleReport,
            });
            if (!syncRes.ok) {
              const msg = syncRes.error || '战果同步失败，请检查网络后重试';
              setLaunchError(msg);
              throw new Error(msg);
            }
            if (syncRes.releasedMons.length > 0) {
              setFallenNotice(syncRes.releasedMons);
            }
            setReststopRivalBattle(false);
            if (result.outcome === 'LOSE') {
              setReststopRivalRetryCount((n) => n + 1);
            }
            if (result.outcome === 'WIN') {
              setActiveNodeData((prev) => (prev ? { ...prev, reststopRival: undefined } : prev));
              battleAudio.playHeal();
              const chargeDrop = (run.enabledGimmicks?.length ?? 0) > 0 ? ' · 获得星愿充能核 ×1' : '';
              setShopToast(
                `击败 ${reststopRival.enemyName} · 出口解封 · ${
                  run.healingFlaskEnabled ? '存活队友 +50% HP' : '全队满恢复'
                }${chargeDrop}`
              );
            }
          }}
          onReviewProgress={reviewProgress}
        />
      );
    }

    const selectedRestMonUid = run.party.some((m) => m.uid === daycareTargetUid)
      ? daycareTargetUid
      : (run.party[0]?.uid ?? '');
    return renderWithPrepHost(
      <div key="view-reststop" className="relative flex h-full flex-col overflow-hidden bg-[var(--wf-bg-canvas)]">
        <RunHudHeader
          run={run}
          compact
          busyNodeAction={busyNodeAction}
          onUseFlask={handleUseFlaskGlobal}
          onOpenPrep={() => profile && openPrep()}
          prepBadgeCount={prepBadgeCount}
          readyEvoUids={readyEvoUids}
          todoMonUids={todoMonUids}
          partyMode="select"
          selectedMonUid={selectedRestMonUid}
          onSelectMonUid={setDaycareTargetUid}
        />
        <div className="min-h-0 flex-1 overflow-hidden">
          <ReststopShopView
            profile={profile}
            run={run}
            activeNodeData={activeNodeData}
            daycareTargetUid={selectedRestMonUid}
            busyNodeAction={busyNodeAction}
            launchError={launchError}
            onDismissLaunchError={() => setLaunchError(null)}
            shopToast={shopToast}
            onDismissShopToast={() => setShopToast(null)}
            onRunUpdated={updateParty}
            reststopRandomanOpen={reststopRandomanOpen}
            onSetReststopRandomanOpen={setReststopRandomanOpen}
            reststopRandomanBusy={reststopRandomanBusy}
            confirmFullSwap={confirmFullSwap}
            onSetConfirmFullSwap={setConfirmFullSwap}
            onBuyItem={handleShopBuy}
            onRandomanTrade={handleReststopRandomanTrade}
            onChallengeRival={() => battleEntry.request(() => setReststopRivalBattle(true))}
            onLeaveReststop={() =>
              submitNodeCompletion({
                nodeId: activeNodeData.node.id,
                outcome: 'EVENT_DONE',
                party: run.party,
                bag: run.bag,
                moneyDelta: 0,
              })
            }
          />
        </div>
      </div>
    );
  }

  // 3. Active Special Event View (Dark Deal / Shrine / Sign / Lab / Gameshow — Unified Dual-Theme)
  if (run && (activeNodeData?.eventOptions || activeNodeData?.gameshowRounds || activeNodeData?.gameshowSession)) {
    const maxParty = getMaxPartySize(run.activeCurses);
    const partyFull = run.party.length >= maxParty;
    const scout = activeNodeData.signScout;
    const labOffers = activeNodeData.labOffers;
    const darkDealOffers = activeNodeData.darkDealOffers;
    const shrineContract = activeNodeData.shrineContract;
    const gameshowRounds = activeNodeData.gameshowRounds;

    // 3a. GAMESHOW: Random Single-Theme 3-Round Quiz (Blind Prizes Until Answer, Server-Locked Advance)
    if (
      activeNodeData.node.roomType === 'GAMESHOW' &&
      (activeNodeData.gameshowSession || (gameshowRounds && gameshowRounds.length > 0))
    ) {
      const gsState: GameshowSessionView = gameshowSession ?? activeNodeData.gameshowSession ?? {
        currentRound: 0,
        wins: 0,
        status: 'playing',
        currentPrizeZh: '',
      };
      const currentRound = gsState.currentRoundData ?? gameshowRounds?.[0];
      const hasNextRound = gsState.status === 'won_round' && gsState.wins < 3;

      const sendGameshowAction = async (body: {
        action: 'answer' | 'advance' | 'swap_audio_theme';
        optionId?: string;
      }) => {
        const owner = checkpointOwner.current;
        if (!profile || !owner || owner.signal.aborted || gameshowSubmitting) return;
        setGameshowSubmitting(true);
        setLaunchError(null);
        battleAudio.stopCry();
        setCryPlaying(false);
        try {
          const payload =
            body.action === 'answer'
              ? { nodeId: activeNodeData.node.id, optionId: body.optionId }
              : { nodeId: activeNodeData.node.id, action: body.action };
          const data = await requestCheckpoint<{ run: RunState; session: GameshowSessionView }>(
            checkpointFetch,
            `/api/runs/${profile.id}/gameshow-answer`,
            owner.signal,
            payload,
          );
          if (owner.signal.aborted) return;
          if (
            !validRun(data.run, profile.id, run.id) ||
            data.run.activeNodeId !== activeNodeData.node.id ||
            !validQuizSession(data.session, 3)
          ) {
            throw new Error(progressUi.invalid);
          }
          actions.acceptCheckpoint(data);
          setRun(data.run);
          setGameshowSession(data.session);
          setGameshowSelectedOptId(null);
          setCryPlayNotice(null);
          if (body.action === 'answer' && data.session.lastResult?.correct) {
            battleAudio.playCaptureSuccess();
          }
        } catch (error) {
          if (!owner.signal.aborted) handleWriteFailure(error);
        } finally {
          if (!owner.signal.aborted) setGameshowSubmitting(false);
        }
      };

      const finishGameshow = () => {
        battleAudio.stopCry();
        setCryPlaying(false);
        submitNodeCompletion({
          nodeId: activeNodeData.node.id,
          outcome: 'EVENT_DONE',
          party: run.party,
          bag: run.bag,
          moneyDelta: 0,
        });
      };

      const isPlaying = gsState.status === 'playing' && Boolean(currentRound);
      const isSilhouette = currentRound?.mode === 'silhouette';
      const isCry = currentRound?.mode === 'cry';
      const isAbility = currentRound?.mode === 'ability';
      const isStat = Boolean(currentRound && !isSilhouette && !isCry && !isAbility);
      const canSwapAudio =
        isPlaying &&
        isCry &&
        currentRound?.roundIndex === 0 &&
        gsState.wins === 0 &&
        !gsState.swappedAudioOnce;
      const selectedGameshowOpt =
        isPlaying && currentRound && gameshowSelectedOptId
          ? currentRound.options.find((o) => o.id === gameshowSelectedOptId) ?? null
          : null;

      return (
        <div key="view-gameshow" className="flex h-full flex-col justify-between gap-3 p-3 text-[var(--wf-ink)]">
          <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto">
            {isPlaying && currentRound && (
              <>
                <div className="wf-panel p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="wf-keep-white rounded-full bg-[color:var(--skin-accent)] px-2.5 py-0.5 text-[11px] font-black text-white">
                      {currentRound.title} {currentRound.roundIndex + 1}/3
                    </span>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {gsState.wins > 0 && (
                        <span className="text-[11px] font-black text-[color:var(--skin-accent-ink)]">
                          {gsState.wins}连胜
                        </span>
                      )}
                      <RunCharmsCursesTrigger
                        activeCharms={run.activeCharms}
                        activeCurses={run.activeCurses}
                        variant="bar"
                      />
                    </div>
                  </div>

                  {/* Silhouette Prompt (bare sprite, zero nested box, dark-mode invert) */}
                  {isSilhouette && currentRound.promptSpeciesId && (
                    <div className="mt-3 flex justify-center py-1 select-none">
                      <PokemonSprite
                        speciesId={currentRound.promptSpeciesId}
                        dexNum={currentRound.promptDexNum}
                        alt=""
                        draggable={false}
                        hideFallbackDex
                        variant="sky-gen9"
                        className="pointer-events-none h-28 w-28 select-none object-contain brightness-0 contrast-200 dark:invert"
                      />
                    </div>
                  )}

                  {/* Cry Prompt (zero text filler, louder volume, one-time silent swap) */}
                  {isCry && currentRound.promptSpeciesId && (
                    <div className="mt-3 flex flex-col items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          if (!currentRound.promptSpeciesId) return;
                          setCryPlayNotice(null);
                          setCryPlaying(true);
                          const status = await battleAudio.playCry(currentRound.promptSpeciesId, () => {
                            setCryPlaying(false);
                          });
                          if (status !== 'ok') {
                            setCryPlaying(false);
                            setCryPlayNotice(status);
                          }
                        }}
                        className="wf-btn wf-btn-cyan h-12 gap-2 px-6 text-xs"
                      >
                        <Volume2 className={`h-5 w-5 ${cryPlaying ? 'animate-pulse' : ''}`} />
                        <span>{cryPlaying ? '播放中…' : '播放叫声'}</span>
                      </button>
                      {cryPlayNotice === 'muted' && (
                        <div className="flex items-center gap-2 rounded-lg bg-amber-500/15 px-2.5 py-1 text-[11px] font-bold text-[#b45309] dark:text-[#fbbf24]">
                          <span>已静音</span>
                          <button
                            type="button"
                            onClick={async () => {
                              battleAudio.muted = false;
                              if (currentRound.promptSpeciesId) {
                                setCryPlaying(true);
                                const status = await battleAudio.playCry(currentRound.promptSpeciesId, () => {
                                  setCryPlaying(false);
                                });
                                if (status !== 'ok') setCryPlaying(false);
                                setCryPlayNotice(status === 'ok' ? null : status);
                              }
                            }}
                            className="font-black underline"
                          >
                            开启并播放
                          </button>
                        </div>
                      )}
                      {cryPlayNotice === 'error' && (
                        <div className="rounded-lg bg-rose-500/15 px-2.5 py-1 text-[11px] font-bold text-[#be123c] dark:text-[#fda4af]">
                          音频加载失败，请重试
                        </div>
                      )}
                      {canSwapAudio && (
                        <button
                          type="button"
                          disabled={gameshowSubmitting}
                          onClick={() => void sendGameshowAction({ action: 'swap_audio_theme' })}
                          className="text-[11px] font-bold text-[var(--wf-ink-muted)] underline underline-offset-2 transition active:opacity-70 disabled:opacity-50"
                        >
                          不便听声 · 换题
                        </button>
                      )}
                    </div>
                  )}

                  {/* Stat / Ability Compact Prompt */}
                  {(isStat || isAbility) && currentRound.desc && (
                    <div className="mt-3 flex justify-center">
                      <span className="rounded-xl bg-[var(--wf-bg-card)] px-4 py-2 text-base font-black text-[var(--wf-ink)] ring-1 ring-[var(--wf-border-card)]">
                        {currentRound.desc}
                      </span>
                    </div>
                  )}
                </div>

                <div className="wf-panel divide-y divide-[var(--wf-border-card)] overflow-hidden">
                  {currentRound.options.map((opt) => {
                    const isSelected = selectedGameshowOpt?.id === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={isSelected}
                        disabled={gameshowSubmitting}
                        onClick={() => setGameshowSelectedOptId(opt.id)}
                        className={`flex min-h-12 w-full items-center justify-between gap-2 px-3 py-2.5 text-left transition active:opacity-80 disabled:opacity-50 ${
                          isSelected
                            ? 'bg-[color:var(--skin-accent)]/12 ring-2 ring-inset ring-[color:var(--skin-accent)]'
                            : ''
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          {isStat && opt.speciesId && (
                            <PokemonSprite
                              speciesId={opt.speciesId}
                              dexNum={opt.dexNum}
                              alt={opt.label}
                              variant="gen5"
                              className="h-9 w-9 shrink-0"
                            />
                          )}
                          <span
                            className={`truncate text-sm font-black ${
                              isSelected ? 'text-[color:var(--skin-accent-ink)]' : 'text-[var(--wf-ink)]'
                            }`}
                          >
                            {opt.label}
                          </span>
                        </div>
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition ${
                            isSelected
                              ? 'wf-keep-white border-[color:var(--skin-accent)] bg-[color:var(--skin-accent)] text-white'
                              : 'border-[var(--wf-border-panel)] bg-[var(--wf-bg-card)]'
                          }`}
                        >
                          {isSelected && <Check className="h-3 w-3 stroke-[3]" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {launchError && (
              <NoticeBar tone="error" variant="inline" onDismiss={() => setLaunchError(null)}>
                {launchError}
              </NoticeBar>
            )}

            {/* Answer Reveal + Won Prize (next tier stays blind!) */}
            {!isPlaying && gsState.lastResult && (
              <div className="wf-panel flex flex-col gap-2.5 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <PokemonSprite
                      speciesId={gsState.lastResult.correctSpeciesId}
                      dexNum={gsState.lastResult.correctDexNum}
                      alt={gsState.lastResult.correctLabel}
                      variant="sky-gen9"
                      className="h-12 w-12 shrink-0 object-contain"
                    />
                    <div className="min-w-0">
                      <span
                        className={`wf-keep-white inline-flex rounded px-1.5 py-0.5 text-[10px] font-black text-white ${
                          gsState.lastResult.correct ? 'bg-[color:var(--skin-accent)]' : 'bg-[#e11d48]'
                        }`}
                      >
                        {gsState.status === 'won_all' ? '全胜' : gsState.lastResult.correct ? '答对' : '答错'}
                      </span>
                      <div className="mt-0.5 truncate text-base font-black text-[var(--wf-ink)]">
                        {gsState.lastResult.correctLabel}
                      </div>
                    </div>
                  </div>
                  <RunCharmsCursesTrigger
                    activeCharms={run.activeCharms}
                    activeCurses={run.activeCurses}
                    variant="bar"
                  />
                </div>

                <div className="divide-y divide-[var(--wf-border-card)] border-y border-[var(--wf-border-card)] py-1 text-xs">
                  {gsState.lastResult.details.map((d) => (
                    <div key={d.id} className="flex items-center justify-between gap-2 py-1.5">
                      <span
                        className={`flex min-w-0 items-center gap-1.5 font-black ${
                          d.isCorrect
                            ? 'text-[color:var(--skin-accent-strong)]'
                            : d.id === gsState.lastResult?.pickedId
                              ? 'text-[#e11d48] dark:text-[#fda4af]'
                              : 'text-[var(--wf-ink-muted)]'
                        }`}
                      >
                        <PokemonSprite
                          speciesId={d.speciesId}
                          dexNum={d.dexNum}
                          alt={d.label}
                          variant="gen5"
                          className="h-6 w-6 shrink-0"
                        />
                        <span className="truncate">{d.label}</span>
                      </span>
                      <span className="font-pixel-num shrink-0 font-bold text-[var(--wf-ink)]">
                        {d.statText}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="space-y-1 text-xs">
                  {gsState.currentPrizeZh && (
                    <div className="flex items-center gap-1.5 font-black text-[#c2410c] dark:text-[#fbbf24]">
                      <span className="shrink-0 rounded bg-[#f59e0b]/15 px-1.5 py-0.5 text-[10px]">已得</span>
                      <span className="font-pixel-num">{gsState.currentPrizeZh}</span>
                    </div>
                  )}
                  {hasNextRound && gsState.nextPrizeZh && (
                    <div className="flex flex-wrap items-center gap-1.5 font-bold text-[var(--wf-ink-muted)]">
                      <span className="shrink-0 rounded bg-[var(--wf-bg-card)] px-1.5 py-0.5 text-[10px]">
                        下轮
                      </span>
                      <span>{gsState.nextPrizeZh}</span>
                      <span className="text-[10px] text-[#e11d48] dark:text-[#fda4af]">答错 ₽150</span>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {isPlaying && (
            <button
              type="button"
              disabled={gameshowSubmitting || !selectedGameshowOpt}
              onClick={() =>
                selectedGameshowOpt &&
                void sendGameshowAction({ action: 'answer', optionId: selectedGameshowOpt.id })
              }
              className={`wf-btn h-11 w-full shrink-0 text-sm ${
                selectedGameshowOpt ? 'wf-btn-cyan' : 'wf-btn-slate'
              }`}
            >
              {gameshowSubmitting
                ? '提交中…'
                : selectedGameshowOpt
                  ? `确认提交 · ${selectedGameshowOpt.label}`
                  : '请先选择一项'}
            </button>
          )}

          {(gsState.status === 'won_round' || gsState.status === 'won_all') && (
            <div className={`grid shrink-0 gap-2 ${hasNextRound ? 'grid-cols-2' : 'grid-cols-1'}`}>
              <button
                type="button"
                disabled={busyNodeAction || gameshowSubmitting}
                onClick={finishGameshow}
                className="wf-btn wf-btn-cyan h-11 text-xs"
              >
                {busyNodeAction ? '领取中…' : hasNextRound ? '收奖' : '领奖'}
              </button>
              {hasNextRound && (
                <button
                  type="button"
                  disabled={busyNodeAction || gameshowSubmitting}
                  onClick={() => void sendGameshowAction({ action: 'advance' })}
                  className="wf-btn wf-btn-gold h-11 text-xs"
                >
                  {gameshowSubmitting ? '出题中…' : '加码'}
                </button>
              )}
            </div>
          )}

          {gsState.status === 'lost' && (
            <button
              type="button"
              disabled={busyNodeAction}
              onClick={finishGameshow}
              className="wf-btn wf-btn-slate h-11 w-full shrink-0 text-xs"
            >
              {busyNodeAction ? '结算中…' : '领 ₽150 离开'}
            </button>
          )}
        </div>
      );
    }

    const headerTitle = scout
      ? 'Boss 侦察'
      : labOffers
        ? activeNodeData.labHasFallen
          ? '阵亡伙伴重逢'
          : '博士实验室'
        : darkDealOffers
          ? '暗黑交易'
          : shrineContract
            ? `古老神殿 · ${shrineContract.titleZh ?? '圣灰祭坛'}`
            : activeNodeData.eventTitle || '特殊节点';

    const hasPartyDuplicates = new Set(run.party.map((m) => m.speciesId)).size < run.party.length;
    const hasSpeciesClauseCurse = Boolean(run.activeCurses?.includes('curse_species_clause'));
    const livingPartyCount = run.party.filter((m) => m.currentHp > 0).length;

    // 3b. SHRINE: Sanctum Atmospheric Stage (gameplay unchanged)
    if (shrineContract) {
      const sanctumBiome = resolveBattleBiome('SHRINE');
      return renderWithPrepHost(
        <TacticalSceneShell
          key="view-shrine"
          stage={
            <TacticalStageFrame
              bgImage={sanctumBiome.bgImage}
              bgAlt={sanctumBiome.labelZh}
              biomeId={sanctumBiome.id}
              bgFilter={sanctumBiome.bgFilter}
              atmosphereGradient={sanctumBiome.atmosphereGradient}
              horizonGlow={sanctumBiome.horizonGlow}
            >
              <div className="relative z-20 flex items-center justify-between gap-2 px-2.5 pt-2">
                <span className="inline-flex h-6 items-center gap-1 rounded-md border border-purple-300/45 bg-slate-950/75 px-2 text-[10.5px] font-black text-purple-200 shadow">
                  古老神殿
                </span>
                <div className="flex shrink-0 items-center gap-1">
                  <RunCharmsCursesTrigger
                    activeCharms={run.activeCharms}
                    activeCurses={run.activeCurses}
                    variant="overlay"
                  />
                  <PrepTriggerButton
                    variant="overlay"
                    badgeCount={prepBadgeCount}
                    onClick={() => openPrep()}
                  />
                </div>
              </div>
              <ShrineAltarStageArt
                variantId={shrineContract.variantId}
                titleZh={shrineContract.titleZh ?? '圣灰祭坛'}
              />
            </TacticalStageFrame>
          }
          infoPanel={null}
          console={
            <TacticalActionConsole>
              <div className="flex h-full flex-col justify-between gap-2.5">
                <div className="flex flex-col gap-2">
                  {launchError && (
                    <NoticeBar tone="error" variant="inline" onDismiss={() => setLaunchError(null)}>
                      {launchError}
                    </NoticeBar>
                  )}
                  <div className="wf-panel flex flex-col gap-2.5 p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-sm font-black text-[color:var(--skin-accent-strong)]">
                        <Sparkles className="h-4 w-4 shrink-0" />
                        {shrineContract.grantCharmNameZh}
                      </span>
                      <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-black text-[#be123c] dark:text-[#fda4af]">
                        ↔ {shrineContract.costCurseNameZh}
                      </span>
                    </div>
                    {(shrineContract.ivBonusAll || shrineContract.healsParty || shrineContract.bonusItemsZh) && (
                      <div className="flex flex-wrap gap-1.5">
                        {shrineContract.ivBonusAll && (
                          <span className="rounded-full bg-[#ff9421]/15 px-2 py-0.5 text-[10px] font-black text-[#c2410c] dark:text-[#fbbf24]">
                            存活全队 6 项个体 +{shrineContract.ivBonusAll}
                          </span>
                        )}
                        {shrineContract.healsParty && (
                          <span className="rounded-full bg-[color:var(--skin-accent)]/15 px-2 py-0.5 text-[10px] font-black text-[color:var(--skin-accent-ink)]">
                            存活全队满血满PP{run.healingFlaskEnabled ? ' + 补满水壶' : ''}
                          </span>
                        )}
                        {shrineContract.bonusItemsZh && (
                          <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-black text-[#b45309] dark:text-[#fbbf24]">
                            附赠：{shrineContract.bonusItemsZh}
                          </span>
                        )}
                      </div>
                    )}
                    <div className="flex flex-col gap-1 text-[11px]">
                      <div className="font-bold text-[var(--wf-ink)]">
                        {shrineContract.ivBonusAll || shrineContract.healsParty || shrineContract.bonusItemsZh
                          ? (getCharmCurseMeta(shrineContract.grantCharmId)?.descZh ?? shrineContract.grantCharmDescZh)
                          : shrineContract.grantCharmDescZh}
                      </div>
                      <div className="font-bold text-[#e11d48] dark:text-[#fda4af]">代价：{shrineContract.costCurseDescZh}</div>
                    </div>
                    <button
                      type="button"
                      disabled={busyNodeAction}
                      onClick={() => {
                        const nextCap =
                          shrineContract.costCurseId === 'curse_party_limit'
                            ? Math.max(1, maxParty - 1)
                            : maxParty;
                        if (run.party.length > nextCap) {
                          setShrineDropOpen(true);
                          return;
                        }
                        battleAudio.playCaptureSuccess();
                        triggerHaptic(18);
                        submitNodeCompletion({
                          nodeId: activeNodeData.node.id,
                          outcome: 'EVENT_DONE',
                          party: run.party,
                          bag: run.bag,
                          moneyDelta: 0,
                          grantCharmId: shrineContract.grantCharmId,
                          grantCurseId: shrineContract.costCurseId,
                        });
                      }}
                      className="wf-btn wf-btn-cyan h-10 w-full text-xs disabled:opacity-50"
                    >
                      {busyNodeAction
                        ? '缔结契约中…'
                        : shrineContract.costCurseId === 'curse_party_limit' && run.party.length > Math.max(1, maxParty - 1)
                          ? '选择 1 只放生并接受契约'
                          : `接受${shrineContract.titleZh ?? '神殿'}契约`}
                    </button>
                  </div>
                </div>

                <div className="flex flex-col gap-2">
                  {(activeNodeData.eventOptions ?? []).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={busyNodeAction}
                      onClick={() => handleEventOption(opt)}
                      className={`wf-btn wf-btn-slate h-11 w-full px-3.5 text-xs ${
                        opt.desc ? 'justify-between' : 'justify-center'
                      }`}
                    >
                      <span>{opt.label}</span>
                      {opt.desc && <span className="text-[10.5px] font-bold text-[var(--wf-ink-muted)]">{opt.desc}</span>}
                    </button>
                  ))}
                </div>
              </div>
            </TacticalActionConsole>
          }
          overlay={
            shrineDropOpen ? (
              <WfModal
                variant="sheet"
                title={<span className="text-[#be123c] dark:text-[#fda4af]">选择 1 只放生队友</span>}
                onClose={() => setShrineDropOpen(false)}
                panelClassName="max-w-[410px] md:!rounded-2xl"
              >
                <p className="mb-2 text-[10.5px] font-bold text-[var(--wf-ink-muted)]">携带物退还背包</p>
                <div className="grid max-h-[260px] grid-cols-2 gap-2 overflow-y-auto">
                  {run.party.map((m) => {
                    const isSoleLiving = m.currentHp > 0 && livingPartyCount <= 1;
                    return (
                      <PartyMonCard
                        key={m.uid}
                        speciesId={m.speciesId}
                        name={m.name}
                        dexNum={m.dexNum}
                        shiny={m.shiny}
                        level={m.level}
                        hp={m.currentHp}
                        maxHp={m.maxHp}
                        item={m.item}
                        status={m.status}
                        fainted={m.currentHp <= 0}
                        disabled={busyNodeAction || isSoleLiving}
                        onClick={() => {
                          if (isSoleLiving) return;
                          setShrineDropOpen(false);
                          battleAudio.playCaptureSuccess();
                          triggerHaptic(18);
                          submitNodeCompletion({
                            nodeId: activeNodeData.node.id,
                            outcome: 'EVENT_DONE',
                            party: run.party,
                            bag: run.bag,
                            moneyDelta: 0,
                            grantCharmId: shrineContract.grantCharmId,
                            grantCurseId: shrineContract.costCurseId,
                            shrineDropMonUid: m.uid,
                          });
                        }}
                        badge={
                          isSoleLiving ? (
                            <span className="font-sans text-[10px] font-bold text-[var(--wf-ink-muted)]">仅存存活</span>
                          ) : (
                            <span className="font-sans text-[10px] font-bold text-[#be123c] dark:text-[#fda4af]">放生</span>
                          )
                        }
                      />
                    );
                  })}
                </div>
              </WfModal>
            ) : undefined
          }
        />
      );
    }

    // 3c. DARK_DEAL: Graveyard Shadow Stage + Thunder & Shake Pact Seal FX (gameplay unchanged)
    if (darkDealOffers && darkDealOffers.length > 0) {
      const graveyardBiome = resolveBattleBiome('DARK_DEAL');
      const pickedOffer = darkDealOffers.find((o) => o.id === darkDealSelectedId) ?? null;
      return renderWithPrepHost(
        <div
          key="view-dark-deal"
          className={`relative h-full ${darkDealStriking ? 'animate-screen-shake-heavy' : ''}`}
        >
          <TacticalSceneShell
            stage={
              <TacticalStageFrame
                bgImage={graveyardBiome.bgImage}
                bgAlt={graveyardBiome.labelZh}
                biomeId={graveyardBiome.id}
                bgFilter={graveyardBiome.bgFilter}
                atmosphereGradient={graveyardBiome.atmosphereGradient}
                horizonGlow={graveyardBiome.horizonGlow}
              >
                <div className="relative z-20 flex items-center justify-between gap-2 px-2.5 pt-2">
                  <div className="flex items-center gap-1.5">
                    <span className="inline-flex h-6 items-center rounded-md border border-purple-400/45 bg-slate-950/80 px-2 text-[10.5px] font-black text-purple-200 shadow">
                      暗黑交易
                    </span>
                    <span className="rounded-md bg-slate-950/70 px-1.5 py-0.5 text-[10px] font-black text-rose-300">
                      护符 ↔ 诅咒
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <RunCharmsCursesTrigger
                      activeCharms={run.activeCharms}
                      activeCurses={run.activeCurses}
                      variant="overlay"
                    />
                    <PrepTriggerButton
                      variant="overlay"
                      badgeCount={prepBadgeCount}
                      onClick={() => openPrep()}
                    />
                  </div>
                </div>
                <DarkDealGraveyardStageArt striking={darkDealStriking} />
              </TacticalStageFrame>
            }
            infoPanel={null}
            console={
              <TacticalActionConsole>
                <div className="flex h-full flex-col justify-between gap-2.5">
                  <div className="flex flex-col gap-2">
                    {launchError && (
                      <NoticeBar tone="error" variant="inline" onDismiss={() => setLaunchError(null)}>
                        {launchError}
                      </NoticeBar>
                    )}
                    <div className="wf-panel divide-y divide-[var(--wf-border-card)] px-3 py-1">
                      {darkDealOffers.map((offer) => {
                        const isPicked = darkDealSelectedId === offer.id;
                        return (
                          <button
                            key={offer.id}
                            type="button"
                            aria-pressed={isPicked}
                            disabled={busyNodeAction || darkDealStriking}
                            onClick={() => setDarkDealSelectedId(isPicked ? null : offer.id)}
                            className={`flex w-full flex-col gap-1.5 rounded-lg px-1.5 py-2.5 text-left transition active:opacity-80 disabled:opacity-50 ${
                              isPicked ? 'bg-[color:var(--skin-accent)]/12 ring-2 ring-[color:var(--skin-accent)]' : ''
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="flex items-center gap-1 text-xs font-black text-[color:var(--skin-accent-strong)]">
                                <Sparkles className="h-3.5 w-3.5 shrink-0" />
                                {offer.charmNameZh}
                              </span>
                              <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-black text-[#be123c] dark:text-[#fda4af]">
                                ↔ {offer.curseNameZh}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[10.5px]">
                              <span className="min-w-0 font-medium text-[var(--wf-ink-muted)]">{offer.charmDescZh}</span>
                              <span className="font-bold text-[#e11d48] dark:text-[#fda4af]">{offer.curseDescZh}</span>
                            </div>
                            {offer.curseId === 'curse_species_clause' && hasPartyDuplicates && (
                              <div className="text-[10px] font-bold text-[#b45309] dark:text-[#fbbf24]">
                                仅限后续捕获与领养，不移除现有重复队友
                              </div>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex flex-col gap-2">
                    {pickedOffer && (
                      <button
                        type="button"
                        disabled={busyNodeAction || darkDealStriking}
                        onClick={() => {
                          if (darkDealStriking || busyNodeAction) return;
                          const sealed = pickedOffer;
                          setDarkDealStriking(true);
                          battleAudio.playThunder();
                          triggerHaptic([40, 35, 65]);
                          darkDealStrikeTimerRef.current = window.setTimeout(() => {
                            darkDealStrikeTimerRef.current = null;
                            setDarkDealSelectedId(null);
                            setDarkDealStriking(false);
                            submitNodeCompletion({
                              nodeId: activeNodeData.node.id,
                              outcome: 'EVENT_DONE',
                              party: run.party,
                              bag: run.bag,
                              moneyDelta: 0,
                              grantCharmId: sealed.charmId,
                              grantCurseId: sealed.curseId,
                            });
                          }, 460);
                        }}
                        className="wf-btn wf-btn-gold h-11 w-full text-xs disabled:opacity-60"
                      >
                        {darkDealStriking ? '缔结契约中…' : `确认缔结「${pickedOffer.charmNameZh}」`}
                      </button>
                    )}
                    {(activeNodeData.eventOptions ?? []).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={busyNodeAction || darkDealStriking}
                        onClick={() => handleEventOption(opt)}
                        className={`wf-btn wf-btn-slate h-11 w-full px-3.5 text-xs ${
                          opt.desc ? 'justify-between' : 'justify-center'
                        }`}
                      >
                        <span>{opt.label}</span>
                        {opt.desc && <span className="text-[10.5px] font-bold text-[var(--wf-ink-muted)]">{opt.desc}</span>}
                      </button>
                    ))}
                  </div>
                </div>
              </TacticalActionConsole>
            }
          />
        </div>
      );
    }

    return renderWithPrepHost(
      <div key="view-event" className="relative flex h-full flex-col justify-between gap-2.5 overflow-hidden p-3 text-[var(--wf-ink)]">
        <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto overscroll-contain">
          {/* Compact Single-Line Event Header (Zero duplicate eyebrow+title, zero prose) */}
          <div className="wf-panel flex shrink-0 items-center justify-between gap-2 px-3.5 py-2.5">
            <h2 className="truncate text-sm font-black text-[var(--wf-ink)]">{headerTitle}</h2>
            <div className="flex shrink-0 items-center gap-1.5">
              {labOffers && (
                <span className="font-pixel-num text-xs font-black text-[#c2410c] dark:text-[#fdba74]">
                  3 选 1
                </span>
              )}
              <RunCharmsCursesTrigger
                activeCharms={run.activeCharms}
                activeCurses={run.activeCurses}
                variant="bar"
              />
              <PrepTriggerButton
                variant="bar"
                badgeCount={prepBadgeCount}
                onClick={() => openPrep()}
              />
            </div>
          </div>

          {launchError && (
            <NoticeBar tone="error" variant="inline" onDismiss={() => setLaunchError(null)}>
              {launchError}
            </NoticeBar>
          )}

          {/* SIGN: Flat Single-Panel Progressive Boss Intel */}
          {scout && (
            <div className="wf-panel divide-y divide-[var(--wf-border-card)] p-3.5">
              <div className="flex items-center gap-3 pb-3">
                {scout.trainerSprite ? (
                  <TrainerAvatar sprite={scout.trainerSprite} alt={scout.bossName} variant="boss" className="h-14 w-14" />
                ) : (
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[var(--wf-seg-bg)] text-xl font-black text-[var(--wf-ink-muted)]">
                    ?
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="wf-keep-white rounded-full bg-[#ff9421] px-2 py-0.5 text-[9.5px] font-black text-white">
                      {scout.stageLabel}
                    </span>
                    {scout.specialtyType && <TypeBadge type={scout.specialtyType} size="xs" />}
                    {scout.weatherLabelZh && (
                      <span className="rounded-full bg-[#ff9421]/15 px-1.5 py-0.5 text-[10px] font-black text-[#c2410c] dark:text-[#fdba74]">
                        {scout.weatherLabelZh}
                      </span>
                    )}
                  </div>
                  <div className="mt-1 flex items-baseline justify-between gap-2">
                    <span className="truncate text-sm font-black text-[var(--wf-ink)]">
                      {scout.bossName.replace(/[（(][^）)]*系[）)]/g, '').trim()}
                    </span>
                    <span className="font-pixel-num shrink-0 text-xs font-black text-[#c2410c] dark:text-[#fdba74]">
                      {scout.teamSize} 只
                    </span>
                  </div>
                </div>
              </div>

              {/* Lead Intel Slot */}
              <div className="py-2.5">
                {scout.revealedLead && scout.leadMon ? (
                  <div className="flex items-center gap-2.5">
                    <PokemonSprite
                      speciesId={scout.leadMon.speciesId}
                      dexNum={scout.leadMon.dexNum}
                      variant="sky-gen9"
                      className="h-12 w-12 shrink-0 object-contain"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="rounded bg-[color:var(--skin-accent)]/15 px-1.5 py-0.5 text-[10px] font-black text-[color:var(--skin-accent-ink)] dark:text-[color:var(--skin-accent-light)]">首发</span>
                        <span className="truncate text-xs font-black text-[var(--wf-ink)]">
                          {getSpeciesZh(scout.leadMon.speciesId, scout.leadMon.name)}
                        </span>
                        <span className="font-pixel-num text-[11px] font-black text-[#c2410c] dark:text-[#fdba74]">
                          Lv.{scout.leadMon.level}
                        </span>
                      </div>
                      <div className="mt-1 flex gap-1">
                        {scout.leadMon.types.map((t) => (
                          <TypeBadge key={t} type={t} size="xs" />
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={busyNodeAction || run.money < (scout.leadCost ?? 300)}
                    onClick={() => handleBuySignIntel('lead')}
                    className="wf-btn wf-btn-cyan h-10 w-full justify-between px-3 text-xs"
                  >
                    <span>侦察首发</span>
                    <span className="font-pixel-num">₽{scout.leadCost ?? 300}</span>
                  </button>
                )}
              </div>

              {/* Ace Intel Slot */}
              <div className="pt-2.5">
                {scout.revealedAce && scout.aceMon ? (
                  <div className="flex items-center gap-2.5">
                    <PokemonSprite
                      speciesId={scout.aceMon.speciesId}
                      dexNum={scout.aceMon.dexNum}
                      variant="sky-gen9"
                      className="h-12 w-12 shrink-0 object-contain"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-black text-[#be123c] dark:text-[#fda4af]">王牌</span>
                        <span className="truncate text-xs font-black text-[var(--wf-ink)]">
                          {getSpeciesZh(scout.aceMon.speciesId, scout.aceMon.name)}
                        </span>
                        <span className="font-pixel-num text-[11px] font-black text-[#c2410c] dark:text-[#fbbf24]">
                          Lv.{scout.aceMon.level}
                        </span>
                      </div>
                      <div className="mt-1 flex gap-1">
                        {scout.aceMon.types.map((t) => (
                          <TypeBadge key={t} type={t} size="xs" />
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={busyNodeAction || run.money < (scout.aceCost ?? 500)}
                    onClick={() => handleBuySignIntel('ace')}
                    className="wf-btn wf-btn-gold h-10 w-full justify-between px-3 text-xs"
                  >
                    <span>侦察王牌</span>
                    <span className="font-pixel-num">₽{scout.aceCost ?? 500}</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* LAB: Flat Single-Panel 3-Pick Showcase */}
          {labOffers && labOffers.length > 0 && (
            <div className="wf-panel divide-y divide-[var(--wf-border-card)] px-3 py-1">
              {labOffers.map((offer) => {
                const isFallenReunion = Boolean(run.fallenMons?.some((f) => f.speciesId === offer.speciesId));
                const isDupBlocked =
                  hasSpeciesClauseCurse && !partyFull && run.party.some((m) => m.speciesId === offer.speciesId);
                return (
                  <div
                    key={offer.uid}
                    className="flex items-center justify-between gap-2.5 py-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <PokemonSprite
                        speciesId={offer.speciesId}
                        dexNum={offer.dexNum}
                        shiny={offer.shiny}
                        variant="sky-gen9"
                        className="h-14 w-14 shrink-0 object-contain"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="inline-flex min-w-0 items-center gap-1 truncate text-sm font-black text-[var(--wf-ink)]">
                            {offer.shiny && <ShinyIcon className="h-3.5 w-3.5 shrink-0" pulse />}
                            <span className="truncate">{getSpeciesZh(offer.speciesId, offer.name)}</span>
                          </span>
                          <span className="font-pixel-num text-[11px] font-black text-[color:var(--skin-accent-strong)]">
                            Lv.{offer.level}
                          </span>
                          {isFallenReunion && (
                            <span className="rounded-full bg-[#ff9421]/18 px-1.5 py-0.5 text-[10px] font-black text-[#c2410c] dark:text-[#fbbf24]">
                              阵亡重逢
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1">
                          {offer.types.map((t) => (
                            <TypeBadge key={t} type={t} size="xs" iconOnly />
                          ))}
                          <span className="text-[10px] font-bold text-[var(--wf-ink-muted)]">
                            {getAbilityZh(offer.ability, offer.ability)} · {getNatureZh(offer.nature)}
                          </span>
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busyNodeAction || isDupBlocked}
                      onClick={() => handleAdoptLabMon(offer)}
                      className="wf-btn wf-btn-cyan h-9 shrink-0 !rounded-lg px-3 text-xs disabled:opacity-50"
                    >
                      {isDupBlocked ? '已有同种' : partyFull ? '替换' : '领养'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex shrink-0 flex-col gap-2">
          {(activeNodeData.eventOptions ?? []).map((opt) => (
            <button
              key={opt.id}
              type="button"
              disabled={busyNodeAction}
              onClick={() => handleEventOption(opt)}
              className={`wf-btn wf-btn-slate h-11 w-full px-3.5 text-xs ${
                opt.desc ? 'justify-between' : 'justify-center'
              }`}
            >
              <span>{opt.label}</span>
              {opt.desc && <span className="text-[10.5px] font-bold text-[var(--wf-ink-muted)]">{opt.desc}</span>}
            </button>
          ))}
        </div>

        {/* On-Demand Full-Party Swap Modal for Lab Adoption */}
        {pendingLabAdopt && (
          <WfModal
            variant="sheet"
            title="选择替换队友"
            onClose={() => setPendingLabAdopt(null)}
            panelClassName="max-w-[410px] md:!rounded-2xl"
          >
              <p className="mb-2 text-[10.5px] font-bold text-[var(--wf-ink-muted)]">携带物退还背包</p>
              <div className="grid max-h-[260px] grid-cols-2 gap-2 overflow-y-auto">
                {run.party.map((m, idx) => {
                  const blockedBySpeciesClause =
                    hasSpeciesClauseCurse &&
                    run.party.some((other, oi) => oi !== idx && other.speciesId === pendingLabAdopt.speciesId);
                  return (
                    <PartyMonCard
                      key={m.uid}
                      speciesId={m.speciesId}
                      name={m.name}
                      dexNum={m.dexNum}
                      shiny={m.shiny}
                      level={m.level}
                      hp={m.currentHp}
                      maxHp={m.maxHp}
                      item={m.item}
                      status={m.status}
                      fainted={m.currentHp <= 0}
                      disabled={busyNodeAction || blockedBySpeciesClause}
                      onClick={() => handleAdoptLabMon(pendingLabAdopt, m.uid)}
                      badge={
                        blockedBySpeciesClause ? (
                          <span className="font-sans text-[10px] font-bold text-[var(--wf-ink-muted)]">同种禁令</span>
                        ) : (
                          <span className="font-sans text-[10px] font-bold text-[color:var(--skin-accent-strong)]">替换</span>
                        )
                      }
                    />
                  );
                })}
              </div>
          </WfModal>
        )}
      </div>
    );
  }

  // 4. Victory / Defeat Summary View (Single flat .wf-panel, zero nested boxes)
  if (run && run.status !== 'ACTIVE') {
    const isWin = run.status === 'VICTORY';
    const settlement = run.settlement;
    const vlSettlement = run.victoryLap?.settlement;
    const isDefaultGuestName = Boolean(profile?.nickname && /^训练家-[A-F0-9]{4}$/i.test(profile.nickname));
    const diffZhMap: Record<string, string> = {
      EASY: '简单',
      AVERAGE: '普通',
      BRUTAL: '残酷',
    };
    return (
      <div key="view-summary" className="flex h-full flex-col justify-between gap-3 overflow-y-auto p-3 text-[var(--wf-ink)]">
        {launchError && <NoticeBar tone="error" variant="inline">{launchError}</NoticeBar>}
        <div className="wf-panel flex flex-col gap-3 p-4 text-center">
          <div className="flex flex-col items-center">
            {isWin ? (
              <Crown className="h-9 w-9 text-[#d97706] dark:text-[#fbbf24]" />
            ) : (
              <Shield className="h-9 w-9 text-[#e11d48] dark:text-rose-400" />
            )}
            <h2 className="mt-1.5 text-lg font-black text-[var(--wf-ink)]">
              {vlSettlement
                ? '冠军连战终局'
                : isWin
                  ? '荣登名人堂！'
                  : '冒险结算'}
            </h2>
            {isWin && !vlSettlement && (
              run.difficulty === 'EASY' ? (
                <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-[var(--wf-seg-bg)] px-2.5 py-0.5 text-[10.5px] font-bold text-[var(--wf-ink-muted)]">
                  简单难度 · 不计入榜单与名人堂
                </span>
              ) : (
                <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-[#f59e0b]/15 px-2.5 py-0.5 text-[10.5px] font-black text-[#b45309] dark:text-[#fbbf24]">
                  <Sparkles className="h-3 w-3" />
                  {diffZhMap[run.difficulty] ?? '普通'}难度 · 已入榜
                </span>
              )
            )}
            {((run.activeCharms?.length ?? 0) > 0 || (run.activeCurses?.length ?? 0) > 0) && (
              <div className="mt-1.5 flex justify-center">
                <RunCharmsCursesTrigger
                  activeCharms={run.activeCharms}
                  activeCurses={run.activeCurses}
                  variant="bar"
                />
              </div>
            )}
          </div>

          {/* Inline Hall of Fame Signature / Rename Bar on Ranked Stage 12 Victory */}
          {isWin && run.difficulty !== 'EASY' && profile && (
            <div
              className={`flex flex-col gap-1.5 border-t pt-2.5 text-left ${
                isDefaultGuestName ? 'border-[#f59e0b]/60' : 'border-[var(--wf-border-card)]'
              }`}
            >
              <div className="flex items-center justify-between text-[10.5px] font-black">
                <span className="inline-flex items-center gap-1 text-[#b45309] dark:text-[#fbbf24]">
                  <Pencil className="h-3 w-3" />
                  名人堂署名
                </span>
                {hofNameSaved ? (
                  <span className="inline-flex items-center gap-0.5 text-[color:var(--skin-accent-ink)] dark:text-[color:var(--skin-accent-light)]">
                    <Check className="h-3 w-3" />
                    已同步榜单
                  </span>
                ) : hofNameError ? (
                  <span className="text-[#e11d48] dark:text-[#fda4af]">{hofNameError}</span>
                ) : null}
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  maxLength={16}
                  value={hofNicknameInput}
                  onChange={(e) => setHofNicknameInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleSaveHofNickname();
                  }}
                  placeholder="输入你的训练家姓名"
                  className="h-8 min-w-0 flex-1 rounded-lg border border-[var(--wf-border-panel)] bg-[var(--wf-bg-panel)] px-2 text-xs font-bold text-[var(--wf-ink)]"
                />
                <button
                  type="button"
                  disabled={
                    hofNameSaving ||
                    !hofNicknameInput.trim() ||
                    hofNicknameInput.trim() === profile.nickname
                  }
                  onClick={() => void handleSaveHofNickname()}
                  className="wf-btn wf-btn-emerald h-8 shrink-0 px-3 text-[11px] disabled:opacity-45"
                >
                  {hofNameSaving ? '保存中…' : '确认署名'}
                </button>
              </div>
            </div>
          )}

          {/* Victory Lap Final Report (Shown after Victory Lap concludes) */}
          {vlSettlement && (
            <div className="flex flex-col gap-2.5 border-t border-[var(--wf-border-card)] pt-3 text-left">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 text-xs font-black text-[#b45309] dark:text-[#fbbf24]">
                  <Flame className="h-3.5 w-3.5" />
                  {diffZhMap[vlSettlement.difficulty] ?? '普通'}榜战果
                </span>
                {vlSettlement.isNewPersonalBest && vlSettlement.totalWins > 0 && (
                  <span className="wf-keep-white rounded-full bg-[#f59e0b] px-2 py-0.5 text-[10px] font-black text-white">
                    新纪录！
                  </span>
                )}
              </div>
              <div className="grid grid-cols-3 divide-x divide-[var(--wf-border-card)] text-center">
                <div className="px-1">
                  <div className="text-[9.5px] font-bold text-[var(--wf-ink-muted)]">本次连胜</div>
                  <div className="font-pixel-num text-sm font-black text-[#b45309] dark:text-[#fbbf24]">
                    {vlSettlement.totalWins} 胜
                  </div>
                </div>
                <div className="px-1">
                  <div className="text-[9.5px] font-bold text-[var(--wf-ink-muted)]">连战金币</div>
                  <div className="font-pixel-num text-sm font-black text-[#0f9d8e] dark:text-emerald-400">
                    +₽{vlSettlement.hubMoneyAwarded.toLocaleString()}
                  </div>
                </div>
                <div className="px-1">
                  <div className="text-[9.5px] font-bold text-[var(--wf-ink-muted)]">连战建材</div>
                  <div className="font-pixel-num text-sm font-black text-[#0284c7] dark:text-sky-400">
                    +{vlSettlement.buildingSuppliesAwarded + vlSettlement.milestoneSuppliesAwarded}
                  </div>
                </div>
              </div>
              {vlSettlement.newlyClaimedMilestones.length > 0 && (
                <div className="flex items-center justify-center gap-1 rounded-lg bg-[#f59e0b]/15 px-2.5 py-1.5 text-center text-[10.5px] font-black text-[#b45309] dark:text-[#fbbf24]">
                  <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    首次达成 {vlSettlement.newlyClaimedMilestones.join(' / ')} 连胜里程碑，额外 +
                    {vlSettlement.milestoneSuppliesAwarded} 建材
                  </span>
                </div>
              )}
              {vlSettlement.defeatedOpponents.length > 0 && (
                <div className="flex flex-col gap-1.5">
                  <div className="text-[10.5px] font-black text-[var(--wf-ink-muted)]">
                    本次击败冠军 · {vlSettlement.defeatedOpponents.length} 位
                  </div>
                  <div className="max-h-40 space-y-1.5 overflow-y-auto pr-0.5">
                    {vlSettlement.defeatedOpponents.map((opp) => {
                      const card = getCharacterCardById(opp.equippedCardId);
                      return (
                        <div
                          key={`${opp.matchNumber}-${opp.championId}`}
                          className="flex items-center justify-between gap-2 rounded-xl bg-[var(--wf-bg-card)] px-2.5 py-1.5"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <span className="font-pixel-num text-[10px] font-black text-[#b45309] dark:text-[#fbbf24]">
                              #{opp.matchNumber}
                            </span>
                            <TrainerAvatar
                              sprite={card.trainerSprite}
                              alt={opp.nickname}
                              variant="trainer"
                              className="h-7 w-7 shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="truncate text-[11px] font-black text-[var(--wf-ink)]">
                                {opp.nickname}
                                {opp.isSelfMirror && (
                                  <span className="ml-1 rounded bg-[#7c3aed]/15 px-1 text-[9px] text-[#7c3aed] dark:text-[#c4b5fd]">
                                    镜像
                                  </span>
                                )}
                              </div>
                              <div className="text-[9.5px] font-bold text-[var(--wf-ink-muted)]">
                                {diffZhMap[opp.sourceDifficulty] ?? '普通'}冠军
                              </div>
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-0.5">
                            {opp.partySpeciesIds.slice(0, 6).map((spId, sIdx) => (
                              <PokemonSprite
                                key={`${opp.matchNumber}-${spId}-${sIdx}`}
                                speciesId={spId}
                                dexNum={getDexSpeciesById(spId)?.num || undefined}
                                variant="gen5"
                                className="h-5 w-5 object-contain"
                              />
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          <dl className="grid grid-cols-3 divide-x divide-[var(--wf-border-card)] border-t border-[var(--wf-border-card)] pt-3">
            <div>
              <dt className="text-[10px] font-bold text-[var(--wf-ink-muted)]">徽章</dt>
              <dd className="font-pixel-num mt-0.5 text-base font-black text-[#b45309] dark:text-[#fbbf24]">{run.badges}</dd>
            </div>
            <div>
              <dt className="text-[10px] font-bold text-[var(--wf-ink-muted)]">胜场</dt>
              <dd className="font-pixel-num mt-0.5 text-base font-black text-[#0f9d8e] dark:text-emerald-400">{run.stats.battlesWon}</dd>
            </div>
            <div>
              <dt className="text-[10px] font-bold text-[var(--wf-ink-muted)]">收服</dt>
              <dd className="font-pixel-num mt-0.5 text-base font-black text-[#0284c7] dark:text-sky-400">{run.stats.monsCaught}</dd>
            </div>
          </dl>

          {settlement && (() => {
            const rewardBreakdown = explainPostRunHubRewards(settlement, run.equippedCardId, run.party);
            return (
            <div className="flex flex-col gap-2 border-t border-[var(--wf-border-card)] pt-3 text-left">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-black text-[#0f766e] dark:text-[color:var(--skin-accent-light)]">城镇奖励</span>
                  {settlement.enemyGimmickBonus && (
                    <span className="rounded-full bg-[#e11d48]/15 px-1.5 py-0.5 text-[10px] font-black text-[#e11d48] dark:text-[#fda4af]">
                      敌方机制 +30%
                    </span>
                  )}
                </div>
                <span className="font-pixel-num text-[10.5px] font-bold text-[var(--wf-ink-muted)]">
                  倍率 ×₽{settlement.difficultyRate}
                </span>
              </div>
              <div className="grid grid-cols-3 divide-x divide-[var(--wf-border-card)] text-center">
                <div className="px-1">
                  <div className="text-[10px] font-bold text-[var(--wf-ink-muted)]">资金</div>
                  <div className="font-pixel-num text-sm font-black text-[#d97706] dark:text-[#fbbf24]">
                    +₽{settlement.hubMoneyAwarded.toLocaleString()}
                  </div>
                </div>
                <div className="px-1">
                  <div className="text-[10px] font-bold text-[var(--wf-ink-muted)]">建材</div>
                  <div className="font-pixel-num text-sm font-black text-[#0f9d8e] dark:text-[color:var(--skin-accent-light)]">
                    +{settlement.buildingSuppliesAwarded}
                  </div>
                </div>
                <div className="px-1">
                  <div className="text-[10px] font-bold text-[var(--wf-ink-muted)]">评分</div>
                  <div className="font-pixel-num text-sm font-black text-[#0284c7] dark:text-[#7dd3fc]">
                    {settlement.score.toLocaleString()}
                  </div>
                </div>
              </div>
              <details className="border-t border-[var(--wf-border-card)] pt-2">
                <summary className="flex cursor-pointer list-none items-center justify-between text-[10.5px] font-black text-[var(--wf-ink-muted)]">
                  <span>奖励明细拆解</span>
                  <span className="font-pixel-num text-[10px] text-[#0f9d8e] dark:text-[color:var(--skin-accent-light)]">
                    展开 ▾
                  </span>
                </summary>
                <div className="mt-1.5 space-y-1 text-[10.5px]">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-[var(--wf-ink-muted)]">基础资金</span>
                    <span className="font-pixel-num text-right font-bold text-[var(--wf-ink)]">
                      {rewardBreakdown.moneyFormulaZh}
                    </span>
                  </div>
                  {rewardBreakdown.moneySteps.map((st) => (
                    <div key={`m-${st.labelZh}`} className="flex items-center justify-between gap-2">
                      <span className="text-[var(--wf-ink-muted)]">{st.labelZh}</span>
                      <span className="font-pixel-num font-black text-[#d97706] dark:text-[#fbbf24]">
                        ×{st.mult.toFixed(2)} → ₽{st.result.toLocaleString()}
                      </span>
                    </div>
                  ))}
                  <div className="flex items-start justify-between gap-2 border-t border-[var(--wf-border-card)] pt-1">
                    <span className="text-[var(--wf-ink-muted)]">基础建材</span>
                    <span className="font-pixel-num text-right font-bold text-[var(--wf-ink)]">
                      {rewardBreakdown.suppliesFormulaZh}
                    </span>
                  </div>
                  {rewardBreakdown.suppliesSteps.map((st) => (
                    <div key={`s-${st.labelZh}`} className="flex items-center justify-between gap-2">
                      <span className="text-[var(--wf-ink-muted)]">{st.labelZh}</span>
                      <span className="font-pixel-num font-black text-[#0f9d8e] dark:text-[color:var(--skin-accent-light)]">
                        ×{st.mult.toFixed(2)} → +{st.result} ◈
                      </span>
                    </div>
                  ))}
                </div>
              </details>
              {settlement.scoreBreakdown && (
                <details className="border-t border-[var(--wf-border-card)] pt-2">
                  <summary className="flex cursor-pointer list-none items-center justify-between text-[10.5px] font-black text-[var(--wf-ink-muted)]">
                    <span>积分明细拆解</span>
                    <span className="font-pixel-num text-[10px] text-[#0369a1] dark:text-[#7dd3fc]">
                      基础 {settlement.scoreBreakdown.baseTotal.toLocaleString()} × {settlement.scoreBreakdown.totalMult.toFixed(2)} ▾
                    </span>
                  </summary>
                  <div className="mt-2 space-y-1.5 text-[10.5px]">
                    <div className="space-y-0.5">
                      {settlement.scoreBreakdown.baseItems.map((item) => (
                        <div key={item.labelZh} className="flex items-center justify-between gap-2">
                          <span className="text-[var(--wf-ink-muted)]">
                            {item.labelZh}
                            {item.detailZh ? <span className="ml-1 text-[9.5px] opacity-80">({item.detailZh})</span> : null}
                          </span>
                          <span
                            className={`font-pixel-num shrink-0 font-black ${
                              item.points < 0 ? 'text-[#e11d48] dark:text-rose-400' : 'text-[var(--wf-ink)]'
                            }`}
                          >
                            {item.points > 0 ? `+${item.points.toLocaleString()}` : item.points.toLocaleString()}
                          </span>
                        </div>
                      ))}
                    </div>
                    <div className="flex flex-wrap items-center gap-1 border-t border-[var(--wf-border-card)] pt-1.5">
                      <span className="rounded bg-[#0284c7]/12 px-1.5 py-0.5 text-[10px] font-black text-[#0369a1] dark:text-[#7dd3fc]">
                        {settlement.scoreBreakdown.difficultyLabelZh} ×{settlement.scoreBreakdown.difficultyMult.toFixed(2)}
                      </span>
                      {settlement.scoreBreakdown.additiveModifiers.map((mod) => (
                        <span
                          key={mod.labelZh}
                          className={`rounded px-1.5 py-0.5 text-[10px] font-black ${
                            mod.deltaPct >= 0
                              ? 'bg-[#10b981]/12 text-[#0f766e] dark:text-[#6ee7b7]'
                              : 'bg-[#e11d48]/12 text-[#e11d48] dark:text-[#fda4af]'
                          }`}
                        >
                          {mod.labelZh} {mod.deltaPct >= 0 ? `+${Math.round(mod.deltaPct * 100)}%` : `${Math.round(mod.deltaPct * 100)}%`}
                        </span>
                      ))}
                    </div>
                    {settlement.scoreBreakdown.contractStatus?.hasContract && (
                      <div
                        className={`text-[10px] font-bold ${
                          settlement.scoreBreakdown.contractStatus.intact
                            ? 'text-[#b45309] dark:text-[#fbbf24]'
                            : 'text-[#e11d48] dark:text-[#fda4af]'
                        }`}
                      >
                        {settlement.scoreBreakdown.contractStatus.labelZh}：{settlement.scoreBreakdown.contractStatus.statusZh}
                      </div>
                    )}
                  </div>
                </details>
              )}
              {((settlement.berriesMatured ?? 0) > 0 ||
                (settlement.safariBallsAwarded ?? 0) > 0 ||
                Boolean(settlement.daycareGrowthAwarded)) && (
                <div className="flex flex-wrap items-center justify-center gap-2 border-t border-[var(--wf-border-card)] pt-1.5 text-[10.5px] font-black text-[var(--wf-ink-muted)]">
                  {(settlement.berriesMatured ?? 0) > 0 && (
                    <span className="text-[color:var(--skin-accent-ink)] dark:text-[color:var(--skin-accent-light)]">
                      树果田待收 +{settlement.berriesMatured} 颗 · {settlement.berryRoundsMatured} 轮
                    </span>
                  )}
                  {(settlement.safariBallsAwarded ?? 0) > 0 && (
                    <span className="text-[#0369a1] dark:text-[#7dd3fc]">
                      原野球 +{settlement.safariBallsAwarded}
                    </span>
                  )}
                  {settlement.daycareGrowthAwarded && (
                    <span className="text-[#b45309] dark:text-[#fbbf24]">
                      培育屋免费特训 +1 次
                    </span>
                  )}
                </div>
              )}
              {settlement.hubLevelsGained && settlement.hubLevelsGained.length > 0 && (
                <div className="flex flex-col gap-1 border-t border-[var(--wf-border-card)] pt-1.5 text-[10.5px]">
                  <div className="font-black text-[var(--wf-ink-muted)]">局外成长</div>
                  <div className="flex flex-wrap items-center justify-center gap-1.5">
                    {settlement.hubLevelsGained.map((g) => (
                      <span
                        key={`${g.monUid}-${g.source}`}
                        className="inline-flex items-center gap-1 rounded-lg bg-[var(--wf-seg-bg)] px-2 py-0.5 font-black text-[var(--wf-ink)]"
                      >
                        <PokemonSprite
                          speciesId={g.speciesId}
                          dexNum={getDexSpeciesById(g.speciesId)?.num || undefined}
                          variant="gen5"
                          className="h-4 w-4 shrink-0"
                        />
                        <span>{g.nameZh || getSpeciesZh(g.speciesId, g.speciesId)}</span>
                        <span className="font-pixel-num text-[color:var(--skin-accent-ink)] dark:text-[color:var(--skin-accent-light)]">
                          Lv.{g.fromLevel}→{g.toLevel}
                        </span>
                        {g.source === 'daycare' && (
                          <span className="rounded bg-[#0284c7]/15 px-1 text-[10px] text-[#0369a1] dark:text-[#7dd3fc]">寄放</span>
                        )}
                        {g.canEvolveNow && (
                          <span className="rounded bg-emerald-500/15 px-1 text-[10px] text-emerald-700 dark:text-emerald-300">
                            可进化
                          </span>
                        )}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
            );
          })()}

          {run.party.length > 0 && (
            <div className="flex flex-wrap justify-center gap-3 border-t border-[var(--wf-border-card)] pt-3">
              {run.party.map((m) => (
                <div key={m.uid} className="flex flex-col items-center">
                  <PokemonSprite speciesId={m.speciesId} dexNum={m.dexNum} shiny={m.shiny} variant="sky-gen9" className="h-11 w-11" />
                  <span className="text-[10px] font-extrabold text-[var(--wf-ink)]">{getSpeciesZh(m.speciesId, m.name)}</span>
                  <span className="font-pixel-num text-[10px] font-bold text-[var(--wf-ink-muted)]">Lv.{m.level}</span>
                </div>
              ))}
            </div>
          )}

          {run.partySnapshots && run.partySnapshots.length > 0 && (
            <div className="flex flex-col gap-1.5 border-t border-[var(--wf-border-card)] pt-3 text-left">
              <div className="text-[11px] font-black text-[var(--wf-ink-muted)]">战史快照</div>
              <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
                {run.partySnapshots.map((snap, snapIdx) => (
                  <div
                    key={`${snapIdx}-${snap.stage}-${snap.labelZh}`}
                    className="flex shrink-0 flex-col gap-1 overflow-hidden rounded-xl bg-[var(--wf-bg-card)] px-2.5 py-1.5"
                  >
                    <span className="text-[10px] font-black text-[color:var(--skin-accent-ink)] dark:text-[color:var(--skin-accent-light)]">{snap.labelZh}</span>
                    <div className="flex items-center gap-1">
                      {snap.speciesIds.map((spId, idx) => (
                        <PokemonSprite
                          key={`${snapIdx}-${spId}-${idx}`}
                          speciesId={spId}
                          dexNum={getDexSpeciesById(spId)?.num || undefined}
                          variant="gen5"
                          className="h-6 w-6 shrink-0 object-contain"
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-2">
          {isWin && run.difficulty !== 'EASY' && !vlSettlement && (
            <button
              type="button"
              disabled={loading}
              onClick={handleStartVictoryLap}
              className="wf-btn wf-btn-gold h-11 w-full gap-1.5 text-sm disabled:opacity-50"
            >
              <Trophy className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>开启冠军连战</span>
            </button>
          )}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={busyNodeAction || loading}
              onClick={() => void handleAbandonRun()}
              className="wf-btn wf-btn-gold h-11 text-sm"
            >
              再来一局
            </button>
            <button
              type="button"
              disabled={busyNodeAction || loading}
              onClick={async () => {
                if (await handleAbandonRun()) onGoTown();
              }}
              className="wf-btn wf-btn-emerald h-11 text-sm"
            >
              返回城镇
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 5. No Active Run -> Clean Game-First Adventure Departure Gate (Zero stacked boxes, icon + short labels)
  if (!run) {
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
                          {equippedCard.passiveTagZh}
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
                              <span>{o.titleZh || getSpeciesZh(o.speciesId, o.name)}</span>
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
                        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition ${
                          effectiveRainbowMode
                            ? 'bg-gradient-to-r from-[#ec4899] via-[#f59e0b] to-[#06b6d4]'
                            : 'bg-slate-400/50 dark:bg-slate-600'
                        }`}
                      >
                        <span
                          className={`h-5 w-5 rounded-full bg-white shadow-xs transition-transform ${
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
                          variant="sky-gen9"
                          className="h-14 w-14"
                        />
                        <span className="mt-1 max-w-full truncate text-xs font-black text-[var(--wf-ink)]">
                          {sp.uniqueMeta?.titleZh || sp.zhName}
                          {dupTotal > 1 ? ` #${dupIndex}` : ''}
                        </span>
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
      </div>
    );
  }

  // 6. Active Run -> Authentic 5-Layer Bright Tactile Adventure Path Map
  const stageLabel =
    (run.victoryLapCount ?? 0) > 0
      ? `冠军连战 #${run.victoryLapCount}`
      : run.stage < 8
        ? `道馆 ${run.stage + 1}/8`
        : run.stage < 12
          ? `四天王 ${run.stage - 7}/4`
          : run.stage === 12
            ? '冠军战'
            : '最终冠军';

  return renderWithPrepHost(
    <div key="view-map" className="relative h-full">
      {embarkRevealRunId === run.id && (
        <EmbarkRevealOverlay
          run={run}
          cardNameZh={getCharacterCardById(run.equippedCardId || profile?.equippedCardId || 'brendan')?.nameZh}
          onDone={() => setEmbarkRevealRunId(null)}
        />
      )}
      {launchError && (
        <div className="absolute inset-x-3 top-2 z-40">
          <NoticeBar tone="error" variant="floating" onDismiss={() => setLaunchError(null)}>
            {launchError}
          </NoticeBar>
        </div>
      )}
      {(battleSimToast || syncNotice) && (
        <div className="pointer-events-none absolute inset-x-3 bottom-3 z-40">
          <NoticeBar
            tone={battleSimToast ? 'warning' : 'success'}
            variant="floating"
            action={!battleSimToast ? renderSyncNoticeAction() : undefined}
            onDismiss={() => {
              setBattleSimToast(null);
              setSyncNotice(null);
            }}
          >
            {battleSimToast || syncNotice?.text}
          </NoticeBar>
        </div>
      )}
      {pendingContest && (
        <div className="pointer-events-none absolute inset-x-3 top-2 z-30">
          <NoticeBar
            tone="warning"
            variant="floating"
            action={
              <button
                type="button"
                onClick={resumeContest}
                className="wf-btn wf-btn-gold pointer-events-auto h-8 shrink-0 !rounded-lg px-2.5 text-[11px]"
              >
                去领奖 →
              </button>
            }
          >
            捕捉大赛已计分，请先回大赛领奖
          </NoticeBar>
        </div>
      )}
      <AdventurePathMap
        run={run}
        trainerSprite={resolveEquippedTrainerSprite(
          profile,
          run.equippedCardId ?? profile?.equippedCardId ?? 'brendan',
          getSpeciesLineageIds
        )}
        trainerAlt={profile?.nickname || '训练家'}
        selectableNodeIds={selectableNodeIds}
        selectedNode={selectedNode}
        onSelectNode={setSelectedNode}
        onEnterNode={node =>
          node.roomType === 'MINIBOSS' || node.roomType === 'LEGENDARY'
            ? battleEntry.request(() => handleEnterNode(node))
            : handleEnterNode(node)
        }
        loading={loading}
        busyNodeAction={busyNodeAction}
        onUseFlask={pendingContest ? () => setPrizeGuard(true) : handleUseFlaskGlobal}
        onOpenPrep={() => profile && openPrep()}
        onOpenPrepForMon={(uid, tab) => profile && openPrep(uid, tab)}
        prepBadgeCount={prepBadgeCount}
        readyEvoUids={readyEvoUids}
        todoMonUids={todoMonUids}
        onRequestAbandon={() => setConfirmAbandon(true)}
        fallenNotice={fallenNotice}
        onDismissFallenNotice={() => setFallenNotice([])}
      />

      {pendingContest && prizeGuard && (
        <WfModal variant="dialog" title="大赛待领奖" onClose={() => setPrizeGuard(false)}>
          <p className="p-3 text-sm">{progressUi.prizeGuard}</p>
          <div className="flex gap-2 p-3">
            <button type="button" className="wf-btn wf-btn-slate min-h-11" onClick={() => setPrizeGuard(false)}>
              {progressUi.cancel}
            </button>
            <button type="button" className="wf-btn wf-btn-cyan min-h-11 flex-1" onClick={resumeContest}>
              去领奖
            </button>
          </div>
        </WfModal>
      )}

      {confirmAbandon && (
        <WfModal
          variant="dialog"
          title="放弃本次冒险？"
          onClose={() => setConfirmAbandon(false)}
          panelClassName="max-w-xs"
        >
            <p className="text-xs font-medium text-[var(--wf-ink-muted)]">
              清空 {stageLabel} 进度并放弃本局结算，已解锁图鉴与成就保留
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setConfirmAbandon(false)}
                className="wf-btn wf-btn-slate h-10 text-xs"
              >
                继续冒险
              </button>
              <button
                type="button"
                onClick={async () => {
                  setConfirmAbandon(false);
                  await handleAbandonRun();
                }}
                className="wf-btn wf-btn-danger h-10 text-xs"
              >
                确认放弃
              </button>
            </div>
        </WfModal>
      )}
    </div>
  );
}
