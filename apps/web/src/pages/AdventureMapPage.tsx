import { useEffect, useMemo, useRef, useState } from 'react';
import {
  canReachKantoOriginSpecies,
  getDexMoveLearnPreview,
  getDexSpeciesById,
  getEffectiveSpeciesBst,
  getSpeciesForwardLineageTypes,
  isLegendaryOrMythicalSpecies,
} from '@rogue/battle-adapter/dex';
import type { StarterBlindBoxOption } from '@rogue/battle-adapter';
import {
  BERRY_MAX_PENDING_ROUNDS,
  CAMPAIGNS_CATALOG,
  countClearedOrthodoxGenerations,
  explainPostRunHubRewards,
  FORM_CHANGE_ITEMS_CATALOG,
  FRONTIER_PEDESTALS_CATALOG,
  GENERATIONS_CATALOG,
  getCampaignById,
  getCharacterCardById,
  getCharmCurseMeta,
  getHeldItemZh,
  getMaxFlaskCharges,
  getMaxPartySize,
  getProgressSyncTargetLevel,
  getUniqueLabMaxLocked,
  getUnlockedGimmicks,
  getWildIvFloorBonus,
  hasHubUpgrade,
  HUB_UPGRADES_CATALOG,
  isCampaignsUnlocked,
  isDoublesUnlocked,
  isGenerationsUnlocked,
  isHardDifficultyUnlocked,
  isHealingFlaskUnlocked,
  isLabDexRulesUnlocked,
  isTownDistrictUnlocked,
  resolveGenerationByVariantKey,
} from '@rogue/core';
import {
  getAbilityZh,
  getCategoryZh,
  getMoveZh,
  getNatureZh,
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
  BookOpen,
  Check,
  ChevronRight,
  Coins,
  Crown,
  Dices,
  Droplets,
  Flame,
  Hammer,
  Lock,
  Pencil,
  PhoneCall,
  Play,
  Repeat2,
  Shield,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Swords,
  TrendingUp,
  Volume2,
} from 'lucide-react';
import { AdventurePathMap } from '../components/AdventurePathMap';
import { AdventureRecovery, AdventureRecoveryPanel, lazyAdventure as lazy } from '../components/AdventureRecovery';
import type { BattleFinishPayload } from '../components/BattleArena';
import { GimmickIcon, ItemUsageIcon } from '../components/BattleIcons';
import { resolveBattleBiome } from '../components/battleStageThemes';
import { ItemSprite } from '../components/ItemSprite';
import type { CultivationTab } from '../components/PartnerCultivationSheet';
import type { PartyReadyEvoEntry } from '../components/PartyEvolutionModal';
import { PartyMonCard } from '../components/PartyMonCard';
import type { PrepTab } from '../components/PartyPrepDrawer';
import { PokemonSprite } from '../components/PokemonSprite';
import { ShinyIcon } from '../components/ShinyIcon';
import { TrainerAvatar } from '../components/TrainerAvatar';
import { TypeBadge } from '../components/TypeBadge';
import { UniqueBadge, UniqueIcon } from '../components/UniqueBadge';
import { NoticeBar, WfBanner, WfModal, WfSearchInput, WfSegment } from '../components/WfUi';
import type { TopBarMeta } from '../layouts/MobileViewportShell';
import { battleAudio } from '../utils/battleAudio';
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
const PartyEvolutionModal = lazy(() =>
  import('../components/PartyEvolutionModal').then((m) => ({ default: m.PartyEvolutionModal }))
);
const PartyPrepDrawer = lazy(() =>
  import('../components/PartyPrepDrawer').then((m) => ({ default: m.PartyPrepDrawer }))
);
const ReststopServicesModal = lazy(() =>
  import('../components/ReststopServicesModal').then((m) => ({ default: m.ReststopServicesModal }))
);
const RouteExploreView = lazy(() =>
  import('../components/RouteExploreView').then((m) => ({ default: m.RouteExploreView }))
);
const VictoryLapArena = lazy(() =>
  import('../components/VictoryLapArena').then((m) => ({ default: m.VictoryLapArena }))
);

const RESTSTOP_LABELS: Record<string, string> = {
  SHOP: '补给商店',
  BATTLE: '招式武装站',
  DAYCARE: '培育屋特训',
  FULL: '综合大休整',
};

const SUBTYPE_LABELS_ZH: Record<string, string> = {
  CALM: '轻松',
  AVERAGE: '标准',
  TOUGH: '险峻',
  SHOP: '补给店',
  BATTLE: '招式站',
  DAYCARE: '培育屋',
  FULL: '大休整',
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
  onGoTown: () => void;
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
  onGoTown,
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
  const [berryHarvesting, setBerryHarvesting] = useState(false);
  const [berryHarvestNotice, setBerryHarvestNotice] = useState<string | null>(null);

  // Departure Gate local picker state
  const [starterId, setStarterId] = useState('');
  const [starterUid, setStarterUid] = useState<string>('');
  const [daycarePartnerId, setDaycarePartnerId] = useState<string>('');
  const [daycarePartnerUid, setDaycarePartnerUid] = useState<string>('');
  const [pickerTargetSlot, setPickerTargetSlot] = useState<'starter' | 'partner'>('starter');
  const [launchError, setLaunchError] = useState<string | null>(null);
  const [starterQuery, setStarterQuery] = useState('');
  const [starterType, setStarterType] = useState('ALL');
  const [confirmContractEmbark, setConfirmContractEmbark] = useState(false);
  const [starterPickerOpen, setStarterPickerOpen] = useState(false);
  const [safariZoneTab, setSafariZoneTab] = useState<'regular' | 'legends'>('regular');
  const [firstAdoptOpen, setFirstAdoptOpen] = useState(false);
  const [embarkStep, setEmbarkStep] = useState<'pick_random' | null>(null);
  const [reststopServicesOpen, setReststopServicesOpen] = useState(false);
  const [reststopRandomanOpen, setReststopRandomanOpen] = useState(false);
  const [reststopRandomanBusy, setReststopRandomanBusy] = useState(false);
  const [encounterConfirmed, setEncounterConfirmed] = useState(false);
  const [battleSimWager, setBattleSimWager] = useState<'money' | 'held_item' | 'iv_boost'>('held_item');
  const [battleSimTargetMonUid, setBattleSimTargetMonUid] = useState<string>('');
  const [battleSimRentalOrder, setBattleSimRentalOrder] = useState<RogueMonInstance[]>([]);
  const [battleSimToast, setBattleSimToast] = useState<string | null>(null);
  const [cryPlayNotice, setCryPlayNotice] = useState<'muted' | 'error' | null>(null);
  const [pendingLabAdopt, setPendingLabAdopt] = useState<RogueMonInstance | null>(null);
  const [shrineDropOpen, setShrineDropOpen] = useState(false);
  const [gameshowSession, setGameshowSession] = useState<GameshowSessionView | null>(null);
  const [gameshowSubmitting, setGameshowSubmitting] = useState(false);
  const [busyNodeAction, setBusyNodeAction] = useState(false);
  const [fallenNotice, setFallenNotice] = useState<FallenMonRecord[]>([]);

  // Map & Active Node state
  const [selectedNode, setSelectedNode] = useState<AdventureNode | null>(null);
  const [activeNodeData, setActiveNodeData] = useState<EnterNodeResponse | null>(null);

  // Auto-dismiss Battle Sim wager toast after 5s
  useEffect(() => {
    if (!battleSimToast) return;
    const timer = window.setTimeout(() => setBattleSimToast(null), 5000);
    return () => window.clearTimeout(timer);
  }, [battleSimToast]);

  // Reset cry notice on node switch & default Battle Sim IV target to first living non-6V teammate
  useEffect(() => {
    setCryPlayNotice(null);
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

    const rawWeather = activeNodeData?.routeExplore?.weatherHint;
    const shortWeather = rawWeather ? rawWeather.slice(0, 2) : undefined;
    const meta: TopBarMeta | undefined = run
      ? {
          stageDepthLabel: activeNodeData
            ? `第${run.stage + 1}关·${(activeNodeData.node.depth ?? 0) + 1}层`
            : `第${run.stage + 1}关`,
          levelCap: run.levelCap,
          softLevelCap: run.softLevelCap,
          weatherLabel: shortWeather,
          inRunMoney: run.status === 'ACTIVE' ? run.money : undefined,
        }
      : undefined;

    onTopBarStatusChange?.(region, balls, meta);
  }, [run, activeNodeData, onTopBarStatusChange]);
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
  const [evoModalOpen, setEvoModalOpen] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [quizFeedback, setQuizFeedback] = useState<string | null>(null);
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
  const [evoHelpers, setEvoHelpers] = useState<{
    getPartyReadyEvoEntries: (r: RunState, includeSuppressed?: boolean) => PartyReadyEvoEntry[];
    getMonPendingEvoIds: (mon: RogueMonInstance) => string[];
  } | null>(null);

  useEffect(() => {
    if (!run || evoHelpers) return;
    let cancelled = false;
    Promise.all([
      import('../components/PartyEvolutionModal'),
      import('@rogue/battle-adapter/battle'),
    ])
      .then(([evoMod, battleMod]) => {
        if (!cancelled) {
          setEvoHelpers({
            getPartyReadyEvoEntries: evoMod.getPartyReadyEvoEntries,
            getMonPendingEvoIds: battleMod.getMonPendingEvoIds,
          });
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [run, evoHelpers]);

  const readyEvoCount = useMemo(
    () => (run && evoHelpers ? evoHelpers.getPartyReadyEvoEntries(run, false).length : 0),
    [run, evoHelpers]
  );
  const pendingMoveCount = run
    ? run.party.reduce((sum, m) => sum + (m.pendingLearnMoves?.length ?? 0), 0)
    : 0;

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
        unlockedEvoCount?: number;
        newPendingMoveCount?: number;
        error?: string;
      };
      if (!res.ok || !data.run) {
        setSyncNotice(data.error || '等级同步失败');
        window.setTimeout(() => setSyncNotice(null), 2600);
        return;
      }
      battleAudio.playHeal();
      setRun(data.run);
      const extras: string[] = [];
      if ((data.unlockedEvoCount ?? 0) > 0) extras.push(`${data.unlockedEvoCount} 只可进化`);
      if ((data.newPendingMoveCount ?? 0) > 0) extras.push(`${data.newPendingMoveCount} 个新招`);
      const text = `已免费同步 ${data.syncedCount ?? 1} 只队友至 Lv.${data.targetLevel ?? run.levelCap}${
        extras.length > 0 ? `（${extras.join(' · ')}）` : ''
      }`;
      setSyncNotice(text);
      window.setTimeout(() => setSyncNotice((cur) => (cur === text ? null : cur)), 3200);
    } finally {
      setBusyNodeAction(false);
    }
  };
  const [hofNicknameInput, setHofNicknameInput] = useState<string>('');
  const [hofNameSaving, setHofNameSaving] = useState(false);
  const [hofNameSaved, setHofNameSaved] = useState(false);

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
      }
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
    setEvoModalOpen(false);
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
          types: dex?.types ? [...dex.types] : [],
          bst: dex?.bst ?? 0,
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
        types: dex?.types ? [...dex.types] : [],
        bst: dex?.bst ?? 0,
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
          overLevel: launchConfig.overLevel,
          evGain: launchConfig.evGain ?? true,
          releaseOnFaint: launchConfig.releaseOnFaint,
          bagWipe: Boolean(launchConfig.bagWipe),
        },
        campaignId: launchConfig.campaignId,
        activeCharms: [],
        activeCurses: [],
        enabledGimmicks: launchConfig.enabledGimmicks ?? [],
        enemyGimmicksEnabled: Boolean(launchConfig.enemyGimmicksEnabled),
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
    } catch (error) {
      if (signal.aborted) return;
      setEmbarkStep(null);
      handleWriteFailure(error);
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  };

  const handleQuickHarvestBerries = async () => {
    if (berryHarvesting || !profile || (profile.pendingBerryHarvest ?? 0) <= 0) return;
    setBerryHarvesting(true);
    try {
      const res = await apiFetch(`/api/profile/${profile.id}/berry-harvest`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        harvested?: number;
        profile?: PlayerProfile;
        error?: string;
      };
      if (res.ok && data.profile) {
        battleAudio.playCaptureSuccess();
        onProfileUpdated(data.profile);
        setBerryHarvestNotice(`已收获 +${data.harvested ?? 0} 颗树果入仓`);
        window.setTimeout(() => setBerryHarvestNotice(null), 2600);
      } else if (!res.ok) {
        setLaunchError(data.error || '树果收获失败，请稍后重试');
      }
    } catch {
      setLaunchError('网络异常，树果收获失败');
    } finally {
      setBerryHarvesting(false);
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
      setActiveNodeData(data);
      setEncounterConfirmed(false);
      setBattleSimWager('held_item');
      setBattleSimTargetMonUid(run.party.find(m => m.currentHp > 0)?.uid ?? run.party[0]?.uid ?? '');
      setBattleSimRentalOrder(data.encounter?.rentalParty ? [...data.encounter.rentalParty] : []);
      setPendingLabAdopt(null);
      setShrineDropOpen(false);
      setReststopRandomanOpen(false);
      setConfirmFullSwap(false);
      setShopToast(null);
      setGameshowSession(data.gameshowSession ?? null);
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
      setEncounterConfirmed(false);
      setLaunchError(null);
      if (data.battleSimSummaryZh) setBattleSimToast(data.battleSimSummaryZh);
      if (data.releasedMons?.length) setFallenNotice(data.releasedMons);
      if (payload.outcome === 'CAUGHT' && payload.caughtMon) {
        const mon = payload.caughtMon;
        const message = getSpeciesZh(mon.speciesId, mon.name) + ' · ' +
          captureReceipt(mon, profile, data.profile, data.run);
        setSyncNotice(message);
        window.setTimeout(() => setSyncNotice(current => current === message ? null : current), 4200);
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
        setLaunchError('受同种禁令诅咒限制，无法领养队伍中已有的同种宝可梦');
        return;
      }
      nextParty.push(offer);
    } else if (swapTarget) {
      const idx = nextParty.findIndex((m) => m.uid === swapTarget);
      if (idx < 0) return;
      if (hasSpeciesClause && nextParty.some((m, i) => i !== idx && m.speciesId === offer.speciesId)) {
        setLaunchError('受同种禁令诅咒限制，必须替换队内现有的同种宝可梦');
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
    await changeRoom('reststop-randoman-trade', {
      nodeId: activeNodeData.node.id, giveMonUid, fullPartySwap, offerMon: activeNodeData.reststopRandoman.offerMon,
    }, () => true, () => {
      battleAudio.playCaptureSuccess();
      setActiveNodeData(prev => prev && { ...prev, reststopRandoman: undefined });
      setReststopRandomanOpen(false);
      setConfirmFullSwap(false);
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
      battleSimWager: activeNodeData.node.roomType === 'BATTLE_SIM' ? battleSimWager : undefined,
      battleSimTargetMonUid:
        activeNodeData.node.roomType === 'BATTLE_SIM' && battleSimWager === 'iv_boost'
          ? battleSimTargetMonUid || undefined
          : undefined,
    }, !!activeNodeData.encounter);
  };

  const handleShopBuy = async (itemId: string, targetFormSpeciesId?: string, itemLabel?: string) => {
    if (!activeNodeData) return;
    const targetMonUid = run?.party.some(m => m.uid === daycareTargetUid) ? daycareTargetUid : run?.party[0]?.uid;
    await changeRoom<RoomResult & { shopItems?: ShopItemDefinition[] }>('shop-buy', {
      itemId, quantity: 1, nodeId: activeNodeData.node.id, targetMonUid, targetFormSpeciesId,
    }, data => data.shopItems === undefined || (Array.isArray(data.shopItems) && data.shopItems.every(validShop)), data => {
      battleAudio.playHeal();
      if (data.shopItems) setActiveNodeData(prev => prev && { ...prev, shopItems: data.shopItems });
      if (itemLabel) {
        const text = `已购买「${itemLabel}」`;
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

    if (opt.isQuizCorrect !== undefined) {
      const text = opt.isQuizCorrect
        ? `🎉 回答正确！赢得 ₽${opt.moneyDelta ?? 0}${opt.grantHeldItem ? ` 与「${getHeldItemZh(opt.grantHeldItem)}」` : ''}！`
        : `😅 回答有误，获得参与奖 ₽${opt.moneyDelta ?? 0}！`;
      setQuizFeedback(text);
      if (opt.isQuizCorrect) battleAudio.playCaptureSuccess();
      await new Promise((r) => setTimeout(r, 1100));
      setQuizFeedback(null);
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
        <div className="h-8 w-8 animate-spin rounded-full border-3 border-[#1fc3b3]/30 border-t-[#1fc3b3] motion-reduce:animate-none" />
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

  // 0. Active Route Exploration Hub (Multi-Wild + Route Trainers + Ground Loot + Berry + Randoman)
  if (run && activeNodeData?.routeExplore) {
    const routeWildIvBonus =
      getWildIvFloorBonus(profile?.hubUpgrades) +
      (getCharacterCardById(run.equippedCardId || profile?.equippedCardId || 'brendan').wildIvFloorBonus ?? 0);
    return (
      <div key="view-route" className="relative h-full">
        {launchError && (
          <div className="absolute inset-x-3 top-2 z-40">
            <NoticeBar tone="error" variant="floating" onDismiss={() => setLaunchError(null)}>
              {launchError}
            </NoticeBar>
          </div>
        )}
        {syncNotice && (
          <div className="absolute inset-x-3 top-2 z-40">
            <NoticeBar tone="success" variant="floating" onDismiss={() => setSyncNotice(null)}>
              {syncNotice}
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
          onRunUpdated={setRun}
          onSyncSubStep={handleSyncRouteStep}
          onOpenPrep={() => openPrep()}
          readyEvoCount={readyEvoCount}
          progressSyncTarget={progressSyncTarget}
          laggingProgressCount={laggingProgressCount}
          busySync={busyNodeAction}
          onSyncProgressLevel={() => void handleSyncPartyLevel('progress')}
          onOpenEvoModal={() => setEvoModalOpen(true)}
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
        {prepDrawerOpen && profile && (
          <PartyPrepDrawer
            profileId={profile.id}
            run={run}
            initialMonUid={prepTarget?.monUid}
            initialTab={prepTarget?.tab}
            onRunUpdated={updateParty}
            onUseFlask={handleUseFlaskGlobal}
            flaskBusy={busyNodeAction}
            onClose={closePrep}
          />
        )}
        {evoModalOpen && profile && (
          <PartyEvolutionModal
            profileId={profile.id}
            run={run}
            onRunUpdated={updateParty}
            onJumpToMoves={(uid) => openPrep(uid, 'moves')}
            onClose={() => setEvoModalOpen(false)}
          />
        )}
      </div>
    );
  }

  // 0b. Active Hideout Raid (Grunt -> Supply Box -> Team Boss)
  if (run && activeNodeData?.hideoutRaid) {
    return (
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
            <NoticeBar tone="success" variant="inline" onDismiss={() => setSyncNotice(null)}>
              {syncNotice}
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
            readyEvoCount={readyEvoCount}
            progressSyncTarget={progressSyncTarget}
            laggingProgressCount={laggingProgressCount}
            busySync={busyNodeAction}
            onSyncProgressLevel={() => void handleSyncPartyLevel('progress')}
            onOpenEvoModal={() => setEvoModalOpen(true)}
            onFinishBoss={handleBattleFinish}
          />
        </div>
        {prepDrawerOpen && profile && (
          <PartyPrepDrawer
            profileId={profile.id}
            run={run}
            initialMonUid={prepTarget?.monUid}
            initialTab={prepTarget?.tab}
            onRunUpdated={updateParty}
            onUseFlask={handleUseFlaskGlobal}
            flaskBusy={busyNodeAction}
            onClose={closePrep}
          />
        )}
        {evoModalOpen && profile && (
          <PartyEvolutionModal
            profileId={profile.id}
            run={run}
            onRunUpdated={updateParty}
            onJumpToMoves={(uid) => openPrep(uid, 'moves')}
            onClose={() => setEvoModalOpen(false)}
          />
        )}
      </div>
    );
  }

  // 0c. Active Catching Contest (3 Contest Balls + Scoring Judge + Party Prep)
  if (run && activeNodeData?.catchingContest) {
    return (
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
            onReviewProgress={reviewProgress}
            onFinishContest={(payload) =>
              submitNodeCompletion({
                nodeId: activeNodeData.node.id,
                ...payload,
              }, payload.outcome === 'LOSE')
            }
          />
        </div>
        {prepDrawerOpen && profile && (
          <PartyPrepDrawer
            profileId={profile.id}
            run={run}
            initialMonUid={prepTarget?.monUid}
            initialTab={prepTarget?.tab}
            onRunUpdated={updateParty}
            onUseFlask={handleUseFlaskGlobal}
            flaskBusy={busyNodeAction}
            onClose={closePrep}
          />
        )}
      </div>
    );
  }

  // 0d. Active Honey Tree View (Attracted Wild Mon + Pokéblock Bait)
  if (run && activeNodeData?.honeyTree) {
    return (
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
        {prepDrawerOpen && profile && (
          <PartyPrepDrawer
            profileId={profile.id}
            run={run}
            initialMonUid={prepTarget?.monUid}
            initialTab={prepTarget?.tab}
            onRunUpdated={updateParty}
            onUseFlask={handleUseFlaskGlobal}
            flaskBusy={busyNodeAction}
            onClose={closePrep}
          />
        )}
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
      return (
        <div key="view-boss-foyer" className="relative flex h-full flex-col justify-between gap-2.5 p-3 text-[var(--wf-ink)]">
          <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto">
            <div className="wf-panel flex items-center gap-3 p-3.5">
              <TrainerAvatar sprite={enc.trainerSprite} alt={enc.enemyName} variant="boss" className="h-16 w-16 shrink-0 rounded-2xl" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="wf-keep-white rounded-full bg-[#e11d48] px-2 py-0.5 text-[10px] font-black text-white">
                    {stageBadge}
                  </span>
                  {enc.specialtyType && <TypeBadge type={enc.specialtyType} size="xs" />}
                  {enc.trainerPokeballSlug && (
                    <ItemSprite itemKey={enc.trainerPokeballSlug} alt="球" className="h-5 w-5 shrink-0" />
                  )}
                  {enc.weatherLabelZh && (
                    <span className="rounded-full bg-[#ff9421]/15 px-2 py-0.5 text-[10px] font-black text-[#e0760c]">
                      {enc.weatherLabelZh}
                    </span>
                  )}
                </div>
                <div className="mt-1 flex items-baseline justify-between gap-2">
                  <h2 className="truncate text-lg font-black text-[var(--wf-ink)]">{enc.enemyName}</h2>
                  <span className="font-pixel-num shrink-0 text-xs font-black text-[#e0760c]">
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
                  <span className="text-[10.5px] font-black text-[#0284c7]">路标情报</span>
                  {scouted.leadMon && (
                    <span className="inline-flex flex-wrap items-center gap-1 font-black text-[var(--wf-ink)]">
                      <PokemonSprite
                        speciesId={scouted.leadMon.speciesId}
                        dexNum={scouted.leadMon.dexNum}
                        variant="gen5"
                        className="h-5 w-5"
                      />
                      <span className="text-[10px] text-[#14998c]">首发</span>
                      <span>{getSpeciesZh(scouted.leadMon.speciesId, scouted.leadMon.name)}</span>
                      <span className="font-pixel-num text-[10px] text-[#e0760c]">Lv.{scouted.leadMon.level}</span>
                      {(scouted.leadMon.types ?? []).map((t) => (
                        <TypeBadge key={t} type={t} size="xs" />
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
                      <span className="text-[10px] text-[#be123c]">王牌</span>
                      <span>{getSpeciesZh(scouted.aceMon.speciesId, scouted.aceMon.name)}</span>
                      <span className="font-pixel-num text-[10px] text-[#e0760c]">Lv.{scouted.aceMon.level}</span>
                      {(scouted.aceMon.types ?? []).map((t) => (
                        <TypeBadge key={t} type={t} size="xs" />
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
                    ? `同步Lv.${run.levelCap}(${laggingBossCount})`
                    : `已满Lv.${run.levelCap}`}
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
              <button
                type="button"
                onClick={() => openPrep()}
                className="wf-btn wf-btn-slate min-h-12 h-auto py-1.5 flex-col gap-0.5 text-[10px] leading-tight"
              >
                <Shield className="h-4 w-4 shrink-0 text-[#e0760c]" />
                <span>整备</span>
              </button>
            </div>

            {launchError && (
              <NoticeBar tone="error" variant="inline" onDismiss={() => setLaunchError(null)}>
                {launchError}
              </NoticeBar>
            )}
            {syncNotice && (
              <NoticeBar tone="success" variant="inline">
                {syncNotice}
              </NoticeBar>
            )}

            {/* Quick Manual Evolution & Pending Move Strip after Level Sync */}
            {(readyEvoCount > 0 || pendingMoveCount > 0) && (
              <div className="flex flex-wrap gap-2">
                {readyEvoCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setEvoModalOpen(true)}
                    className="wf-btn wf-btn-gold h-9 flex-1 gap-1.5 text-xs"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>手动进化 ({readyEvoCount})</span>
                  </button>
                )}
                {pendingMoveCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const firstWithMove = run.party.find((m) => (m.pendingLearnMoves?.length ?? 0) > 0);
                      openPrep(firstWithMove?.uid, 'moves');
                    }}
                    className="wf-btn wf-btn-cyan h-9 flex-1 gap-1.5 text-xs"
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    <span>待学新招 ({pendingMoveCount})</span>
                  </button>
                )}
              </div>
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
                    disabled={busyNodeAction || (!isLead && fainted)}
                    onClick={() => {
                      if (isLead) openPrep(m.uid, 'moves');
                      else void handleQuickSetLead(idx);
                    }}
                    badge={
                      isLead ? (
                        <span className="font-sans font-bold text-emerald-600">首发·整备</span>
                      ) : fainted ? (
                        <span className="font-sans font-bold text-rose-500">濒死</span>
                      ) : (
                        <span className="font-sans text-[9px] text-[#0284c7]">点换首发</span>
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

          {prepDrawerOpen && profile && (
            <PartyPrepDrawer
              profileId={profile.id}
              run={run}
              initialMonUid={prepTarget?.monUid}
              initialTab={prepTarget?.tab}
              syncMode="boss"
              bossNodeId={activeNodeData.node.id}
              onRunUpdated={updateParty}
              onUseFlask={handleUseFlaskGlobal}
              flaskBusy={busyNodeAction}
              onClose={closePrep}
            />
          )}
          {evoModalOpen && profile && (
            <PartyEvolutionModal
              profileId={profile.id}
              run={run}
              onRunUpdated={updateParty}
              onJumpToMoves={(uid) => openPrep(uid, 'moves')}
              onClose={() => setEvoModalOpen(false)}
            />
          )}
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
          title: `携带物 · ${itemPrizeNameZh}`,
          winText: `胜：${itemPrizeNameZh} ×1 + ₽${itemWinBonus}`,
          loseText: `负：没收 ${itemLoseCount} 件常规补给（不足扣 25% 现金）`,
          itemKey: itemPrizeId,
        },
        {
          id: 'money',
          title: '高额赏金',
          winText: `胜：+₽${moneyWin.toLocaleString()}`,
          loseText: `负：扣除 ${moneyLosePct}% 局内现金`,
          itemKey: 'amulet-coin',
        },
        {
          id: 'iv_boost',
          title: '个体特训',
          winText: `胜：自选队友全 6 项个体 +${ivWinDelta} + ₽400`,
          loseText: `负：所选队友全 6 项个体 -${ivLoseDelta}`,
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
                  <span className="text-[10.5px] font-bold text-[#e11d48]">禁背包道具 · 真赌注</span>
                </div>
                <h2 className="mt-1 truncate text-base font-black text-[var(--wf-ink)]">{enc.enemyName}</h2>
              </div>
              <Swords className="h-6 w-6 shrink-0 text-[#ff9421]" />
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
                  <span>{enc.doubles ? '我方租借队（双打前两位首发 · 点击交换首位）' : '我方租借队（点击切换首发）'}</span>
                  <span className="font-pixel-num text-[#14998c]">Lv.{rentalList[0]?.level} · 6V</span>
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
                          ? 'bg-[#1fc3b3]/15 ring-1 ring-[#1fc3b3]'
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
                        <span className="max-w-full truncate text-[9px] font-bold text-[#e0760c]">
                          {getHeldItemZh(rm.item)}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-col gap-2">
              {wagers.map((w) => {
                const active = battleSimWager === w.id;
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => setBattleSimWager(w.id)}
                    className={`wf-panel flex items-center gap-3 p-2.5 text-left transition active:scale-[0.99] ${
                      active ? '!border-[#ff9421] ring-2 ring-[#ff9421]/30' : ''
                    }`}
                  >
                    <ItemSprite itemKey={w.itemKey} alt={w.title} className="h-8 w-8 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-black text-[var(--wf-ink)]">{w.title}</div>
                      <div className="font-pixel-num text-[11px] font-black text-[#128a7e]">{w.winText}</div>
                      <div className="font-pixel-num text-[10px] font-bold text-[#e11d48]">{w.loseText}</div>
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
                    <span>选择接受个体特训的队友</span>
                    {!hasNonMaxLiving && (
                      <span className="text-[#e11d48]">存活队友均已满 6V</span>
                    )}
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {run.party.map((pm) => {
                      const ivSum =
                        pm.ivs.hp + pm.ivs.atk + pm.ivs.def + pm.ivs.spa + pm.ivs.spd + pm.ivs.spe;
                      const isMaxed = ivSum >= 186;
                      const fainted = pm.currentHp <= 0;
                      const disabledTarget = fainted || (isMaxed && hasNonMaxLiving);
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
                          <span className="font-pixel-num text-[9px] font-bold text-[#e0760c]">
                            {fainted ? '濒死' : isMaxed ? '已6V' : `IV ${ivSum}`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })()}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={busyNodeAction}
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
              放弃离开
            </button>
            <button
              type="button"
              disabled={busyNodeAction}
              onClick={() => battleEntry.request(handleStartBattleSim)}
              className="wf-btn wf-btn-gold h-11 text-xs disabled:opacity-50"
            >
              {busyNodeAction ? '锁定赌注…' : '下注开战'}
            </button>
          </div>
        </div>
      );
    }

    // 1c. WILD_DEN / LEGENDARY Encounter Preview Card
    if ((rType === 'WILD_DEN' || rType === 'LEGENDARY') && !encounterConfirmed) {
      const leadEnemy = enc.enemyTeam[0];
      const leadDex = leadEnemy ? getDexSpeciesById(leadEnemy.speciesId) : undefined;
      const isLegend = rType === 'LEGENDARY';
      return (
        <div key="view-legend-foyer" className="relative flex h-full flex-col justify-between gap-3 p-3 text-[var(--wf-ink)]">
          <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto">
            <div
              className={`wf-panel p-4 text-center ${
                isLegend ? '!border-[#f59e0b]' : '!border-[#1fc3b3]'
              }`}
            >
              <span
                className={`wf-keep-white rounded-full px-2.5 py-0.5 text-[10px] font-black text-white ${
                  isLegend ? 'bg-[#f59e0b]' : 'bg-[#1fc3b3]'
                }`}
              >
                {isLegend ? '传说遭遇' : '野生巢穴'}
              </span>
              {leadEnemy && (
                <div className="mt-2 flex flex-col items-center">
                  <PokemonSprite
                    speciesId={leadEnemy.speciesId}
                    dexNum={leadEnemy.dexNum}
                    shiny={leadEnemy.shiny}
                    variant="sky-gen9"
                    className="animate-sprite-idle h-28 w-28 object-contain drop-shadow-lg"
                  />
                  <h2 className="mt-1 inline-flex flex-wrap items-center justify-center gap-1 text-lg font-black text-[var(--wf-ink)]">
                    {leadEnemy.shiny && <ShinyIcon className="h-4 w-4 shrink-0" pulse />}
                    {leadEnemy.uniqueMeta && <UniqueBadge rarity={leadEnemy.uniqueMeta.rarity} iconOnly />}
                    <span>{getSpeciesZh(leadEnemy.speciesId, leadEnemy.name)}</span>
                    <span className="font-pixel-num ml-1 text-sm text-[#e0760c]">Lv.{leadEnemy.level}</span>
                  </h2>
                  <div className="mt-1.5 flex flex-wrap justify-center gap-1">
                    {(leadDex?.types ?? []).map((t) => (
                      <TypeBadge key={t} type={t} size="xs" />
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              {laggingProgressCount > 0 && (
                <button
                  type="button"
                  disabled={busyNodeAction}
                  onClick={() => void handleSyncPartyLevel('progress')}
                  className="wf-btn wf-btn-gold h-10 flex-1 gap-1 text-xs"
                >
                  <TrendingUp className="h-4 w-4" />
                  <span>同步Lv.{progressSyncTarget}</span>
                </button>
              )}
              {readyEvoCount > 0 && (
                <button
                  type="button"
                  onClick={() => setEvoModalOpen(true)}
                  className="wf-btn wf-btn-emerald h-10 flex-1 gap-1 text-xs"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>进化({readyEvoCount})</span>
                </button>
              )}
              {run.healingFlaskEnabled && (
                <button
                  type="button"
                  disabled={busyNodeAction || flaskCharges <= 0 || !needsHeal}
                  onClick={handleUseFlaskGlobal}
                  className="wf-btn wf-btn-cyan h-10 flex-1 gap-1.5 text-xs"
                >
                  <Droplets className="h-4 w-4" />
                  <span>水壶 {flaskCharges}/{flaskMax}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => openPrep()}
                className="wf-btn wf-btn-slate h-10 flex-1 gap-1.5 text-xs"
              >
                <Shield className="h-4 w-4 text-[#14998c]" />
                <span>整备</span>
              </button>
            </div>
            {launchError && (
              <NoticeBar tone="error" variant="inline" onDismiss={() => setLaunchError(null)}>
                {launchError}
              </NoticeBar>
            )}
            {syncNotice && (
              <NoticeBar tone="success" variant="inline">
                {syncNotice}
              </NoticeBar>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={busyNodeAction}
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
              绕行
            </button>
            <button
              type="button"
              disabled={busyNodeAction}
              onClick={() => battleEntry.request(() => setEncounterConfirmed(true))}
              className={`wf-btn h-11 text-xs disabled:opacity-50 ${isLegend ? 'wf-btn-gold' : 'wf-btn-cyan'}`}
            >
              发起遭遇
            </button>
          </div>

          {prepDrawerOpen && profile && (
            <PartyPrepDrawer
              profileId={profile.id}
              run={run}
              initialMonUid={prepTarget?.monUid}
              initialTab={prepTarget?.tab}
              onRunUpdated={updateParty}
              onUseFlask={handleUseFlaskGlobal}
              flaskBusy={busyNodeAction}
              onClose={closePrep}
            />
          )}
          {evoModalOpen && profile && (
            <PartyEvolutionModal
              profileId={profile.id}
              run={run}
              onRunUpdated={updateParty}
              onJumpToMoves={(uid) => openPrep(uid, 'moves')}
              onClose={() => setEvoModalOpen(false)}
            />
          )}
        </div>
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

    return (
      <BattleArena
        key={`view-battle-${activeNodeData.node.id}`}
        roomType={activeNodeData.node.roomType}
        isRentalSim={isRentalBattleSim}
        initialParty={isRentalBattleSim ? rentalList : run.party}
        enemyTeam={enc.enemyTeam}
        initialBag={isRentalBattleSim ? emptySimBag : run.bag}
        config={{
          kind: enc.kind,
          enemyName: enc.enemyName,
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
          enemyGimmicksEnabled: Boolean(run.enemyGimmicksEnabled),
          gimmickCharges: run.gimmickCharges,
          isKeyBattle: enc.kind === 'BOSS' || activeNodeData.node.roomType === 'MINIBOSS',
          wildCaptureBonusMult: run.wildCaptureBonusMult,
          cardExpMult: run.cardExpMult,
          trainerBountyMult: run.cardBountyMult,
          battleSeed: `${run.seed}-${activeNodeData.node.id}`,
          expAll: run.configLab?.expAll ?? true,
        }}
        onFinish={handleBattleFinish}
        onReviewProgress={reviewProgress}
      />
    );
  }

  // 2. Active Reststop Shop View
  if (run && activeNodeData?.shopItems) {
    const firstWithPendingMove = run.party.find((m) => (m.pendingLearnMoves?.length ?? 0) > 0);
    const hasDaycareItems = activeNodeData.shopItems.some(
      (i) => i.category === 'daycare' || i.category === 'gimmick_item' || i.category === 'form_item'
    );
    const selectedDaycareUid =
      run.party.some((m) => m.uid === daycareTargetUid) ? daycareTargetUid : (run.party[0]?.uid ?? '');
    const restSubType = activeNodeData.reststopSubType ?? 'SHOP';
    const restLabel = RESTSTOP_LABELS[restSubType] ?? '冒险休息站';
    const freeHealItem = activeNodeData.shopItems.find((i) => i.price === 0);
    const paidShopItems = activeNodeData.shopItems.filter((i) => i.price > 0);
    const allowDaycarePhone = Boolean(
      profile && (restSubType === 'DAYCARE' || restSubType === 'FULL') && hasHubUpgrade(profile.hubUpgrades, 'hub_daycare_phone')
    );
    const showReststopServices = restSubType === 'BATTLE' || restSubType === 'DAYCARE' || restSubType === 'FULL';
    const servicesLabel =
      restSubType === 'BATTLE'
        ? '教学/忘招'
        : restSubType === 'DAYCARE'
          ? allowDaycarePhone
            ? '快递/电话'
            : '道具快递'
          : '教学/快递';

    return (
      <div key="view-reststop" className="flex h-full flex-col text-[var(--wf-ink)]">
        <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3">
          {/* Compact Reststop Header & Quick Action Strip (Single .wf-panel, zero nested boxes) */}
          <div className="wf-panel p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <ShoppingBag className="h-4.5 w-4.5 shrink-0 text-[#14998c]" />
                <h2 className="truncate text-sm font-black text-[var(--wf-ink)]">{restLabel}</h2>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {activeNodeData.reststopFlaskRefilled && (
                  <span className="rounded-full bg-[#1fc3b3]/15 px-2 py-0.5 text-[10px] font-black text-[#128a7e]">
                    水壶满
                  </span>
                )}
                {activeNodeData.reststopAutoHealed && (
                  <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-black text-emerald-600">
                    全队满血
                  </span>
                )}
                <span className="font-pixel-num text-xs font-black text-[#e0760c]">
                  ₽{run.money}
                </span>
              </div>
            </div>

            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              {profile && (
                <button
                  type="button"
                  onClick={() => openPrep()}
                  className="wf-btn wf-btn-slate !rounded-lg px-2.5 py-1 text-[11px]"
                >
                  整备
                </button>
              )}
              {showReststopServices && (
                <button
                  type="button"
                  onClick={() => setReststopServicesOpen(true)}
                  className="wf-btn wf-btn-cyan !rounded-lg gap-1 px-2.5 py-1 text-[11px]"
                >
                  <PhoneCall className="h-3 w-3" />
                  {servicesLabel}
                </button>
              )}
              {activeNodeData.reststopRandoman && (
                <button
                  type="button"
                  onClick={() => setReststopRandomanOpen(true)}
                  className="wf-btn wf-btn-gold !rounded-lg gap-1 px-2.5 py-1 text-[11px]"
                >
                  <Repeat2 className="h-3 w-3" />
                  神秘人
                </button>
              )}
              {readyEvoCount > 0 && (
                <button
                  type="button"
                  onClick={() => setEvoModalOpen(true)}
                  className="wf-btn wf-btn-gold !rounded-lg gap-1 px-2.5 py-1 text-[11px]"
                >
                  <Sparkles className="h-3 w-3" />
                  进化 ({readyEvoCount})
                </button>
              )}
              {pendingMoveCount > 0 && firstWithPendingMove && (
                <button
                  type="button"
                  onClick={() => openPrep(firstWithPendingMove.uid, 'moves')}
                  className="wf-btn wf-btn-cyan !rounded-lg px-2.5 py-1 text-[11px]"
                >
                  学招 ({pendingMoveCount})
                </button>
              )}
            </div>
          </div>

          {/* 1-Tap Free Heal CTA (if this Reststop includes Nurse) */}
          {launchError && (
            <NoticeBar tone="error" variant="inline" onDismiss={() => setLaunchError(null)}>
              {launchError}
            </NoticeBar>
          )}
          {shopToast && (
            <NoticeBar tone="success" variant="inline" onDismiss={() => setShopToast(null)}>
              {shopToast}
            </NoticeBar>
          )}
          {freeHealItem && (
            <button
              type="button"
              disabled={busyNodeAction}
              onClick={() => handleShopBuy(freeHealItem.id, undefined, freeHealItem.nameZh)}
              className="wf-btn wf-btn-emerald h-11 w-full justify-between px-3.5 text-xs"
            >
              <span className="flex items-center gap-2">
                <ItemSprite itemKey={freeHealItem.itemKey} alt={freeHealItem.nameZh} className="h-5 w-5" />
                <span>{freeHealItem.nameZh}</span>
              </span>
              <span className="rounded-full bg-black/20 px-2 py-0.5 text-[10.5px] font-black">免费</span>
            </button>
          )}

          {/* Slim Target Mon Picker with Nature & Tera Context (Prevents Accidental Mint Overwrite) */}
          {hasDaycareItems && (
            <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto py-0.5">
              {run.party.map((m) => (
                <button
                  key={m.uid}
                  type="button"
                  onClick={() => setDaycareTargetUid(m.uid)}
                  className={`flex shrink-0 items-center gap-1 rounded-xl px-2 py-1 text-[10.5px] font-black transition ${
                    selectedDaycareUid === m.uid
                      ? 'wf-keep-white bg-[#1fc3b3] text-white shadow-xs'
                      : 'bg-[var(--wf-bg-panel)] text-[var(--wf-ink-muted)]'
                  }`}
                >
                  <PokemonSprite speciesId={m.speciesId} dexNum={m.dexNum} variant="gen5" className="h-5 w-5" />
                  <span>{getSpeciesZh(m.speciesId, m.name)}</span>
                  <span className="opacity-80">·{getNatureZh(m.nature)}</span>
                  {m.teraType && <span className="opacity-80">·太{getTypeZh(m.teraType)}</span>}
                </button>
              ))}
            </div>
          )}

          {/* Flat Single-Panel Shop Shelf (Icon + Name + Concise Tag + Price, zero nested borders) */}
          <div className="wf-panel divide-y divide-[var(--wf-border-card)] px-3 py-1">
            {paidShopItems.map((item) => {
              const isBoughtRare = Boolean(
                (item.isRare || item.category === 'tm') &&
                  run.shopBoughtRareByNode?.[activeNodeData.node.id]?.includes(item.id)
              );
              const isOwnedTm = item.category === 'tm' && (run.bag.tms?.[item.itemKey] ?? 0) > 0;
              const isSoldOut = Boolean(item.soldOut || isBoughtRare || isOwnedTm);
              const canAfford = run.money >= item.price && !isSoldOut;
              const ownedQty =
                item.category === 'ball'
                  ? (run.bag.balls?.[item.itemKey as keyof typeof run.bag.balls] ?? 0)
                  : item.category === 'heal'
                    ? (run.bag.heals?.[item.itemKey as keyof typeof run.bag.heals] ?? 0)
                    : item.category === 'held_item'
                      ? (run.bag.heldItems?.[item.itemKey] ?? 0)
                      : item.category === 'tr'
                        ? (run.bag.trs?.[item.itemKey] ?? 0)
                        : item.category === 'evo_item'
                          ? (run.bag.evoItems?.[item.itemKey] ?? 0)
                          : 0;
              const spriteSlug =
                item.category === 'tm' || item.category === 'tr'
                  ? `tm-${(item.meta?.moveType ?? 'normal').toLowerCase()}`
                  : item.meta?.daycareAction === 'mint'
                    ? 'adamant-mint'
                    : item.itemKey;
              const formDef =
                item.category === 'form_item'
                  ? FORM_CHANGE_ITEMS_CATALOG.find((f) => f.id === item.itemKey)
                  : undefined;
              return (
                <div key={item.id} className="py-2.5">
                  <div className="flex items-center justify-between gap-2.5">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <ItemSprite itemKey={spriteSlug} alt={item.nameZh} className="h-7 w-7 shrink-0 object-contain" />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1">
                          <span className="truncate text-xs font-black text-[var(--wf-ink)]">{item.nameZh}</span>
                          {item.meta?.usageMode && (
                            <ItemUsageIcon mode={item.meta.usageMode} className="h-3.5 w-3.5" />
                          )}
                          {item.isRare && (
                            <span className="shrink-0 rounded bg-[#ff9421]/15 px-1.5 py-0.5 text-[9.5px] font-black text-[#e0760c]">
                              稀有
                            </span>
                          )}
                          {item.discountBadgeZh && !isSoldOut && (
                            <span className="shrink-0 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-black text-emerald-600">
                              {item.discountBadgeZh}
                            </span>
                          )}
                          {ownedQty > 0 && (
                            <span className="font-pixel-num shrink-0 rounded bg-[var(--wf-seg-bg)] px-1.5 py-0.5 text-[9px] font-bold text-[var(--wf-ink-muted)]">
                              持有×{ownedQty}
                            </span>
                          )}
                        </div>
                        <div className="line-clamp-2 text-[10px] font-medium leading-snug text-[var(--wf-ink-muted)]">{item.descZh}</div>
                      </div>
                    </div>
                    {(!formDef || formDef.targetForms.length === 0) && (
                      <button
                        type="button"
                        disabled={!canAfford || busyNodeAction}
                        onClick={() => handleShopBuy(item.id, undefined, item.nameZh)}
                        className={`wf-btn font-pixel-num h-8 shrink-0 !rounded-lg px-2.5 text-xs ${
                          canAfford ? 'wf-btn-emerald' : 'wf-btn-slate'
                        }`}
                      >
                        {isSoldOut ? (
                          <span>{isOwnedTm ? '已拥有' : '已售罄'}</span>
                        ) : (
                          <span className="flex items-center gap-1">
                            {item.basePrice && item.basePrice > item.price && (
                              <span className="text-[9.5px] line-through opacity-65">₽{item.basePrice}</span>
                            )}
                            <span>₽{item.price}</span>
                          </span>
                        )}
                      </button>
                    )}
                    {formDef && formDef.targetForms.length > 0 && (
                      <span className="font-pixel-num shrink-0 text-xs font-black text-[#128a7e]">
                        ₽{item.price}
                      </span>
                    )}
                  </div>
                  {formDef && formDef.targetForms.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5 pl-9">
                      {formDef.targetForms.map((tf) => (
                        <button
                          key={tf.speciesId}
                          type="button"
                          disabled={!canAfford || busyNodeAction}
                          onClick={() => handleShopBuy(item.id, tf.speciesId, `${item.nameZh}·${tf.labelZh}`)}
                          className={`wf-btn h-7 !rounded-lg px-2 text-[10.5px] font-black ${
                            canAfford ? 'wf-btn-cyan' : 'wf-btn-slate'
                          }`}
                        >
                          {tf.labelZh}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Sticky Bottom Leave Reststop CTA */}
        <div className="shrink-0 border-t-2 border-[var(--wf-border-panel)] bg-[var(--wf-bg-panel)] px-3.5 py-2.5">
          <button
            type="button"
            disabled={busyNodeAction}
            onClick={() =>
              submitNodeCompletion({
                nodeId: activeNodeData.node.id,
                outcome: 'EVENT_DONE',
                party: run.party,
                bag: run.bag,
                moneyDelta: 0,
              })
            }
            className="wf-btn wf-btn-gold h-11 w-full text-sm"
          >
            继续冒险 →
          </button>
        </div>

        {prepDrawerOpen && profile && (
          <PartyPrepDrawer
            profileId={profile.id}
            run={run}
            initialMonUid={prepTarget?.monUid}
            initialTab={prepTarget?.tab}
            onRunUpdated={updateParty}
            onUseFlask={handleUseFlaskGlobal}
            flaskBusy={busyNodeAction}
            onClose={closePrep}
          />
        )}
        {evoModalOpen && profile && (
          <PartyEvolutionModal
            profileId={profile.id}
            run={run}
            onRunUpdated={updateParty}
            onJumpToMoves={(uid) => openPrep(uid, 'moves')}
            onClose={() => setEvoModalOpen(false)}
          />
        )}
        {reststopServicesOpen && profile && (
          <ReststopServicesModal
            profile={profile}
            run={run}
            nodeId={activeNodeData.node.id}
            reststopSubType={restSubType}
            allowPhone={allowDaycarePhone}
            onRunUpdated={updateParty}
            onClose={() => setReststopServicesOpen(false)}
          />
        )}
        {reststopRandomanOpen && activeNodeData.reststopRandoman && (
          <WfModal
            variant="sheet"
            title="神秘人 · 换宠"
            onClose={() => setReststopRandomanOpen(false)}
            panelClassName="max-w-[410px] md:!rounded-2xl"
          >
              <div className="flex items-center gap-3 border-b border-[var(--wf-border-card)] pb-3">
                <PokemonSprite
                  speciesId={activeNodeData.reststopRandoman.offerMon.speciesId}
                  dexNum={activeNodeData.reststopRandoman.offerMon.dexNum}
                  shiny={activeNodeData.reststopRandoman.offerMon.shiny}
                  variant="sky-gen9"
                  className="h-14 w-14 shrink-0 object-contain"
                />
                <div className="min-w-0">
                  <div className="text-[10px] font-black text-[#7c3aed]">可换得</div>
                  <div className="flex items-center gap-1 truncate text-sm font-black text-[var(--wf-ink)]">
                    {activeNodeData.reststopRandoman.offerMon.shiny && <ShinyIcon className="h-3.5 w-3.5 shrink-0" pulse />}
                    <span className="truncate">
                      {getSpeciesZh(
                        activeNodeData.reststopRandoman.offerMon.speciesId,
                        activeNodeData.reststopRandoman.offerMon.name
                      )}
                    </span>
                    <span className="font-pixel-num ml-1 shrink-0 text-xs text-[#14998c]">
                      Lv.{Math.max(8, run.levelCap - 2)}
                    </span>
                  </div>
                </div>
              </div>
              <div className="mt-2.5 flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-[var(--wf-ink-muted)]">
                  选择送出队友（₽1,000，保留携带物{run.money < 1000 ? ' · 资金不足' : ''}）
                </span>
                {confirmFullSwap ? (
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      disabled={reststopRandomanBusy}
                      onClick={() => setConfirmFullSwap(false)}
                      className="wf-btn wf-btn-slate h-7 !rounded-lg px-2 text-[10px]"
                    >
                      取消
                    </button>
                    <button
                      type="button"
                      disabled={reststopRandomanBusy}
                      onClick={() => void handleReststopRandomanTrade(undefined, true)}
                      className="wf-btn wf-btn-danger h-7 !rounded-lg px-2 text-[10px]"
                    >
                      确认全换
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={reststopRandomanBusy}
                    onClick={() => setConfirmFullSwap(true)}
                    className="wf-btn wf-btn-gold h-7 shrink-0 !rounded-lg px-2.5 text-[10.5px]"
                  >
                    免费全队重抽
                  </button>
                )}
              </div>
              {launchError && (
                <NoticeBar tone="error" variant="inline" className="mt-2" onDismiss={() => setLaunchError(null)}>
                  {launchError}
                </NoticeBar>
              )}
              <div className="mt-2 grid max-h-[240px] grid-cols-2 gap-2 overflow-y-auto">
                {run.party.map((m) => (
                  <PartyMonCard
                    key={m.uid}
                    speciesId={m.speciesId}
                    name={m.name}
                    dexNum={m.dexNum}
                    shiny={m.shiny}
                    level={m.level}
                    hp={m.currentHp}
                    maxHp={m.maxHp}
                    disabled={reststopRandomanBusy || run.money < 1000}
                    onClick={() => handleReststopRandomanTrade(m.uid)}
                    badge={<span className="font-sans text-[10px] font-bold text-[#7c3aed]">交换</span>}
                  />
                ))}
              </div>
          </WfModal>
        )}
      </div>
    );
  }

  // 3. Active Special Event View (Dark Deal / Shrine / Sign / Lab / Gameshow — Unified Dual-Theme)
  if (run && (activeNodeData?.eventOptions || activeNodeData?.gameshowRounds)) {
    const maxParty = getMaxPartySize(run.activeCurses);
    const partyFull = run.party.length >= maxParty;
    const scout = activeNodeData.signScout;
    const labOffers = activeNodeData.labOffers;
    const darkDealOffers = activeNodeData.darkDealOffers;
    const shrineContract = activeNodeData.shrineContract;
    const gameshowRounds = activeNodeData.gameshowRounds;

    // 3a. GAMESHOW: Server-Authoritative 3-Round Multi-Mode Quiz (Silhouette / Cry / Stat Comparison)
    if (gameshowRounds && gameshowRounds.length > 0) {
      const gsState: GameshowSessionView = gameshowSession ?? activeNodeData.gameshowSession ?? {
        currentRound: 0,
        wins: 0,
        status: 'playing',
        currentPrizeZh: '₽150 参与安慰奖',
        nextPrizeZh: gameshowRounds[0]?.prizeSummaryZh,
      };
      const displayIdx =
        gsState.status === 'playing'
          ? Math.min(gsState.currentRound, gameshowRounds.length - 1)
          : Math.min(gsState.lastResult?.roundIndex ?? gsState.currentRound, gameshowRounds.length - 1);
      const currentRound = gameshowRounds[displayIdx];
      const hasNextRound = gsState.status === 'won_round' && gsState.wins < gameshowRounds.length;

      const handleGameshowAnswer = async (optionId: string) => {
        const owner = checkpointOwner.current;
        if (!profile || !owner || owner.signal.aborted || gameshowSubmitting || gsState.status !== 'playing') return;
        setGameshowSubmitting(true);
        setLaunchError(null);
        try {
          const data = await requestCheckpoint<{ run: RunState; session: GameshowSessionView }>(
            checkpointFetch, `/api/runs/${profile.id}/gameshow-answer`, owner.signal,
            { nodeId: activeNodeData.node.id, optionId },
          );
          if (owner.signal.aborted) return;
          if (!validRun(data.run, profile.id, run.id) || data.run.activeNodeId !== activeNodeData.node.id ||
              !validQuizSession(data.session, gameshowRounds.length)) throw new Error(progressUi.invalid);
          actions.acceptCheckpoint(data);
          setRun(data.run);
          setGameshowSession(data.session);
          setCryPlayNotice(null);
          if (data.session.lastResult?.correct) battleAudio.playCaptureSuccess();
        } catch (error) {
          if (!owner.signal.aborted) handleWriteFailure(error);
        } finally {
          if (!owner.signal.aborted) setGameshowSubmitting(false);
        }
      };

      const finishGameshow = () => {
        submitNodeCompletion({
          nodeId: activeNodeData.node.id,
          outcome: 'EVENT_DONE',
          party: run.party,
          bag: run.bag,
          moneyDelta: 0,
        });
      };

      const isSilhouette = currentRound.mode === 'silhouette';
      const isCry = currentRound.mode === 'cry';
      const isPlaying = gsState.status === 'playing';

      return (
        <div key="view-gameshow" className="flex h-full flex-col justify-between gap-3 p-3 text-[var(--wf-ink)]">
          <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto">
            <div className="wf-panel p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="wf-keep-white rounded-full bg-[#c026d3] px-2.5 py-0.5 text-[10px] font-black text-white">
                  {currentRound.title} · {displayIdx + 1}/{gameshowRounds.length}
                </span>
                <span className="font-pixel-num truncate text-[11px] font-black text-[#e0760c]">
                  {currentRound.prizeSummaryZh}
                </span>
              </div>
              <h2 className="mt-2 text-sm font-black text-[var(--wf-ink)]">{currentRound.desc}</h2>

              {/* Visual / Audio Prompt Stage for Silhouette & Cry Modes */}
              {isPlaying && (isSilhouette || isCry) && currentRound.promptSpeciesId && (
                <div className="mt-3 flex flex-col items-center gap-2 border-t border-[var(--wf-border-card)] pt-3">
                  {isSilhouette ? (
                    <div className="relative flex h-28 w-28 items-center justify-center rounded-2xl border border-sky-300/60 bg-gradient-to-b from-[#e0f2fe] to-[#bae6fd] shadow-inner">
                      <PokemonSprite
                        speciesId={currentRound.promptSpeciesId}
                        dexNum={currentRound.promptDexNum}
                        variant="sky-gen9"
                        className="h-24 w-24 object-contain brightness-0 contrast-200"
                      />
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-1.5">
                      <button
                        type="button"
                        onClick={async () => {
                          if (!currentRound.promptSpeciesId) return;
                          setCryPlayNotice(null);
                          const status = await battleAudio.playCry(currentRound.promptSpeciesId);
                          if (status !== 'ok') setCryPlayNotice(status);
                        }}
                        className="wf-btn wf-btn-cyan h-12 gap-2 px-5 text-xs"
                      >
                        <Volume2 className="h-5 w-5" />
                        <span>播放宝可梦叫声</span>
                      </button>
                      {cryPlayNotice === 'muted' && (
                        <div className="flex items-center gap-2 rounded-lg bg-amber-500/15 px-2.5 py-1 text-[11px] font-bold text-[#d97706]">
                          <span>当前处于静音状态</span>
                          <button
                            type="button"
                            onClick={async () => {
                              battleAudio.muted = false;
                              if (currentRound.promptSpeciesId) {
                                const status = await battleAudio.playCry(currentRound.promptSpeciesId);
                                setCryPlayNotice(status === 'ok' ? null : status);
                              }
                            }}
                            className="underline font-black"
                          >
                            取消静音并播放
                          </button>
                        </div>
                      )}
                      {cryPlayNotice === 'error' && (
                        <div className="rounded-lg bg-rose-500/15 px-2.5 py-1 text-[11px] font-bold text-[#be123c]">
                          叫声音频加载失败，请检查音量或稍后重试
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {launchError && (
              <NoticeBar tone="error" variant="inline" onDismiss={() => setLaunchError(null)}>
                {launchError}
              </NoticeBar>
            )}

            {isPlaying && (
              <div className="wf-panel divide-y divide-[var(--wf-border-card)] px-3 py-1">
                {currentRound.options.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={gameshowSubmitting}
                    onClick={() => void handleGameshowAnswer(opt.id)}
                    className="flex w-full items-center justify-between gap-2 py-2.5 text-left transition active:opacity-80 disabled:opacity-50"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      {!isSilhouette && !isCry && (
                        <PokemonSprite
                          speciesId={opt.speciesId}
                          dexNum={opt.dexNum}
                          alt={opt.label}
                          variant="gen5"
                          className="h-10 w-10 shrink-0"
                        />
                      )}
                      <div className="min-w-0">
                        <span className="block truncate text-sm font-black text-[var(--wf-ink)]">
                          {opt.label}
                        </span>
                        <div className="mt-0.5 flex gap-1">
                          {opt.types.map((t) => (
                            <TypeBadge key={t} type={t} size="xs" />
                          ))}
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-[var(--wf-ink-muted)]" />
                  </button>
                ))}
              </div>
            )}

            {/* Answer Breakdown + Explicit Prize Upgrade Preview */}
            {!isPlaying && gsState.lastResult && (
              <div className="wf-panel flex flex-col gap-2.5 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <PokemonSprite
                      speciesId={gsState.lastResult.correctSpeciesId}
                      dexNum={gsState.lastResult.correctDexNum}
                      variant="sky-gen9"
                      className="h-12 w-12 shrink-0 object-contain"
                    />
                    <div>
                      <div
                        className={`text-sm font-black ${
                          gsState.lastResult.correct ? 'text-[#14998c]' : 'text-[#e11d48]'
                        }`}
                      >
                        {gsState.status === 'won_all'
                          ? '全胜大满贯！'
                          : gsState.lastResult.correct
                            ? '回答正确！'
                            : '回答有误'}
                      </div>
                      <div className="text-xs font-bold text-[var(--wf-ink)]">
                        正确答案：{gsState.lastResult.correctLabel}
                      </div>
                    </div>
                  </div>
                </div>

                {/* All Options Revealed */}
                <div className="divide-y divide-[var(--wf-border-card)] border-y border-[var(--wf-border-card)] py-1 text-xs">
                  {gsState.lastResult.details.map((d) => (
                    <div key={d.id} className="flex items-center justify-between gap-2 py-1">
                      <span
                        className={`flex items-center gap-1.5 font-black ${
                          d.isCorrect
                            ? 'text-[#14998c]'
                            : d.id === gsState.lastResult?.pickedId
                              ? 'text-[#e11d48]'
                              : 'text-[var(--wf-ink-muted)]'
                        }`}
                      >
                        <PokemonSprite speciesId={d.speciesId} dexNum={d.dexNum} variant="gen5" className="h-6 w-6" />
                        <span>{d.label}</span>
                      </span>
                      <span className="font-pixel-num font-bold text-[var(--wf-ink)]">{d.statText}</span>
                    </div>
                  ))}
                </div>

                {/* Current Prize vs Next Round Preview */}
                <div className="flex flex-col gap-1 text-xs">
                  <div className="font-black text-[#e0760c]">
                    当前奖品：{gsState.currentPrizeZh}
                  </div>
                  {hasNextRound && gsState.nextPrizeZh && (
                    <div className="font-bold text-[var(--wf-ink-muted)]">
                      下轮升级：{gsState.nextPrizeZh}（答错回落 ₽150）
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {(gsState.status === 'won_round' || gsState.status === 'won_all') && (
            <div className={`grid shrink-0 gap-2 ${hasNextRound ? 'grid-cols-2' : 'grid-cols-1'}`}>
              <button
                type="button"
                disabled={busyNodeAction}
                onClick={finishGameshow}
                className="wf-btn wf-btn-emerald h-11 text-xs"
              >
                {busyNodeAction ? '领取中…' : hasNextRound ? '见好就收' : '领取大满贯 →'}
              </button>
              {hasNextRound && (
                <button
                  type="button"
                  disabled={busyNodeAction}
                  onClick={() => {
                    setGameshowSession((prev) =>
                      prev ? { ...prev, status: 'playing', currentRound: Math.min(2, prev.wins) } : prev
                    );
                  }}
                  className="wf-btn wf-btn-gold h-11 text-xs"
                >
                  继续加码 →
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
              {busyNodeAction ? '结算中…' : '领取 ₽150 安慰奖离开'}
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

    return (
      <div key="view-event" className="relative flex h-full flex-col justify-between gap-3 overflow-y-auto p-3 text-[var(--wf-ink)]">
        <div className="flex flex-col gap-2.5">
          {/* Compact Single-Line Event Header (Zero duplicate eyebrow+title, zero prose) */}
          <div className="wf-panel flex items-center justify-between gap-2 px-3.5 py-2.5">
            <h2 className="truncate text-sm font-black text-[var(--wf-ink)]">{headerTitle}</h2>
            <div className="flex shrink-0 items-center gap-2">
              <span className="font-pixel-num text-xs font-black text-[#e0760c]">
                {labOffers
                  ? '3 选 1'
                  : darkDealOffers
                    ? '护符 ↔ 诅咒'
                    : scout
                      ? `₽${run.money}`
                      : shrineContract
                        ? shrineContract.titleZh ?? '神殿契约'
                        : ''}
              </span>
              <button
                type="button"
                onClick={() => openPrep()}
                className="wf-btn wf-btn-slate h-7 !rounded-lg px-2 text-[10.5px]"
              >
                整备
              </button>
            </div>
          </div>

          {launchError && (
            <NoticeBar tone="error" variant="inline" onDismiss={() => setLaunchError(null)}>
              {launchError}
            </NoticeBar>
          )}

          {quizFeedback && (
            <div className="wf-panel !border-[#ff9421] px-3 py-2 text-xs font-black text-[#e0760c]">
              {quizFeedback}
            </div>
          )}

          {/* DARK_DEAL: Icon-First Charm ↔ Curse Comparison Panel */}
          {darkDealOffers && darkDealOffers.length > 0 && (
            <div className="wf-panel divide-y divide-[var(--wf-border-card)] px-3 py-1">
              {darkDealOffers.map((offer) => (
                <button
                  key={offer.id}
                  type="button"
                  disabled={busyNodeAction}
                  onClick={() =>
                    submitNodeCompletion({
                      nodeId: activeNodeData.node.id,
                      outcome: 'EVENT_DONE',
                      party: run.party,
                      bag: run.bag,
                      moneyDelta: 0,
                      grantCharmId: offer.charmId,
                      grantCurseId: offer.curseId,
                    })
                  }
                  className="flex w-full flex-col gap-1.5 py-3 text-left transition active:opacity-80 disabled:opacity-50"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1 text-xs font-black text-[#14998c]">
                      <Sparkles className="h-3.5 w-3.5 shrink-0" />
                      {offer.charmNameZh}
                    </span>
                    <span className="rounded-full bg-[#ffe4e6] px-2 py-0.5 text-[10px] font-black text-[#be123c]">
                      ↔ {offer.curseNameZh}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[10.5px]">
                    <span className="min-w-0 font-medium text-[var(--wf-ink-muted)]">{offer.charmDescZh}</span>
                    <span className="font-bold text-[#e11d48]">{offer.curseDescZh}</span>
                  </div>
                  {offer.curseId === 'curse_species_clause' && hasPartyDuplicates && (
                    <div className="text-[10px] font-bold text-[#d97706]">
                      提示：仅限制后续捕获与领养，不会移除队内现有重复宝可梦
                    </div>
                  )}
                </button>
              ))}
            </div>
          )}

          {/* SHRINE: 4-Variant Random Altar Contract (Sacred Ash / War Altar / Vitality Spring / Relic Altar) */}
          {shrineContract && (
            <div className="wf-panel flex flex-col gap-2.5 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-sm font-black text-[#14998c]">
                  <Sparkles className="h-4 w-4 shrink-0" />
                  {shrineContract.grantCharmNameZh}
                </span>
                <span className="rounded-full bg-[#ffe4e6] px-2 py-0.5 text-[10px] font-black text-[#be123c]">
                  ↔ {shrineContract.costCurseNameZh}
                </span>
              </div>
              {(shrineContract.ivBonusAll || shrineContract.healsParty || shrineContract.bonusItemsZh) && (
                <div className="flex flex-wrap gap-1.5">
                  {shrineContract.ivBonusAll && (
                    <span className="rounded-full bg-[#ff9421]/15 px-2 py-0.5 text-[10px] font-black text-[#e0760c]">
                      存活全队 6 项个体 +{shrineContract.ivBonusAll}
                    </span>
                  )}
                  {shrineContract.healsParty && (
                    <span className="rounded-full bg-[#1fc3b3]/15 px-2 py-0.5 text-[10px] font-black text-[#128a7e]">
                      存活全队满血满PP{run.healingFlaskEnabled ? ' + 补满水壶' : ''}
                    </span>
                  )}
                  {shrineContract.bonusItemsZh && (
                    <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-black text-[#d97706]">
                      附赠：{shrineContract.bonusItemsZh}
                    </span>
                  )}
                </div>
              )}
              <div className="flex flex-col gap-1 text-[11px]">
                <div className="font-bold text-[var(--wf-ink)]">{shrineContract.grantCharmDescZh}</div>
                <div className="font-bold text-[#e11d48]">代价：{shrineContract.costCurseDescZh}</div>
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
                      <span className="rounded-full bg-[#ff9421]/15 px-1.5 py-0.5 text-[9.5px] font-black text-[#e0760c]">
                        {scout.weatherLabelZh}
                      </span>
                    )}
                  </div>
                  <div className="mt-1 flex items-baseline justify-between gap-2">
                    <span className="truncate text-sm font-black text-[var(--wf-ink)]">{scout.bossName}</span>
                    <span className="font-pixel-num shrink-0 text-xs font-black text-[#e0760c]">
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
                        <span className="rounded bg-[#1fc3b3]/15 px-1.5 py-0.5 text-[9.5px] font-black text-[#128a7e]">首发</span>
                        <span className="truncate text-xs font-black text-[var(--wf-ink)]">
                          {getSpeciesZh(scout.leadMon.speciesId, scout.leadMon.name)}
                        </span>
                        <span className="font-pixel-num text-[11px] font-black text-[#e0760c]">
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
                    <span>侦察守关者与首发</span>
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
                        <span className="rounded bg-[#ffe4e6] px-1.5 py-0.5 text-[9.5px] font-black text-[#be123c]">王牌</span>
                        <span className="truncate text-xs font-black text-[var(--wf-ink)]">
                          {getSpeciesZh(scout.aceMon.speciesId, scout.aceMon.name)}
                        </span>
                        <span className="font-pixel-num text-[11px] font-black text-[#e0760c]">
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
                    <span>侦察守关者与王牌</span>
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
                          <span className="font-pixel-num text-[11px] font-black text-[#14998c]">
                            Lv.{offer.level}
                          </span>
                          {isFallenReunion && (
                            <span className="rounded-full bg-[#ff9421]/18 px-1.5 py-0.5 text-[9.5px] font-black text-[#e0760c]">
                              阵亡重逢
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1">
                          {offer.types.map((t) => (
                            <TypeBadge key={t} type={t} size="xs" />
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

        <div className="flex flex-col gap-2">
          {(activeNodeData.eventOptions ?? []).map((opt) => (
            <button
              key={opt.id}
              type="button"
              disabled={Boolean(quizFeedback) || busyNodeAction}
              onClick={() => handleEventOption(opt)}
              className="wf-btn wf-btn-slate h-11 w-full justify-between px-3.5 text-xs"
            >
              <span>{opt.label}</span>
              {opt.desc && <span className="text-[10.5px] font-bold text-[var(--wf-ink-muted)]">{opt.desc}</span>}
            </button>
          ))}
        </div>

        {/* Full-Party Shrine Sacrifice Picker Modal (NEVER silently deletes slot #6 or sole living mon!) */}
        {shrineDropOpen && shrineContract && (
          <WfModal
            variant="sheet"
            title={<span className="text-[#be123c]">选择 1 只放生队友（携带物退还背包）</span>}
            onClose={() => setShrineDropOpen(false)}
            panelClassName="max-w-[410px] md:!rounded-2xl"
          >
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
                          <span className="font-sans text-[10px] font-bold text-[#be123c]">放生</span>
                        )
                      }
                    />
                  );
                })}
              </div>
          </WfModal>
        )}

        {/* On-Demand Full-Party Swap Modal for Lab Adoption */}
        {pendingLabAdopt && (
          <WfModal
            variant="sheet"
            title="选择替换队友（携带物退还背包）"
            onClose={() => setPendingLabAdopt(null)}
            panelClassName="max-w-[410px] md:!rounded-2xl"
          >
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
                          <span className="font-sans text-[10px] font-bold text-[#14998c]">替换</span>
                        )
                      }
                    />
                  );
                })}
              </div>
          </WfModal>
        )}

        {prepDrawerOpen && profile && (
          <PartyPrepDrawer
            profileId={profile.id}
            run={run}
            initialMonUid={prepTarget?.monUid}
            initialTab={prepTarget?.tab}
            onRunUpdated={updateParty}
            onUseFlask={handleUseFlaskGlobal}
            flaskBusy={busyNodeAction}
            onClose={closePrep}
          />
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
              <Crown className="h-9 w-9 text-[#d97706]" />
            ) : (
              <Shield className="h-9 w-9 text-[#e11d48]" />
            )}
            <h2 className="mt-1.5 text-lg font-black text-[var(--wf-ink)]">
              {vlSettlement
                ? `冠军连战终局 · ${vlSettlement.totalWins} 连胜！`
                : isWin
                  ? '荣登名人堂！'
                  : '冒险结算'}
            </h2>
            {isWin && !vlSettlement && (
              run.difficulty === 'EASY' ? (
                <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-[var(--wf-seg-bg)] px-2.5 py-0.5 text-[10.5px] font-bold text-[var(--wf-ink-muted)]">
                  简单休闲通关（不计入全服榜单、名人堂与冠军连战）
                </span>
              ) : (
                <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-[#f59e0b]/15 px-2.5 py-0.5 text-[10.5px] font-black text-[#d97706]">
                  <Sparkles className="h-3 w-3" />
                  阵容已载入全服名人堂（{diffZhMap[run.difficulty] ?? '普通'}难度）
                </span>
              )
            )}
          </div>

          {/* Inline Hall of Fame Signature / Rename Bar on Ranked Stage 12 Victory */}
          {isWin && run.difficulty !== 'EASY' && profile && (
            <div
              className={`flex flex-col gap-1.5 rounded-xl border px-3 py-2 text-left ${
                isDefaultGuestName
                  ? 'border-[#f59e0b] bg-[#f59e0b]/12'
                  : 'border-[var(--wf-border-card)] bg-[var(--wf-bg-card)]'
              }`}
            >
              <div className="flex items-center justify-between text-[10.5px] font-black">
                <span className="inline-flex items-center gap-1 text-[#b45309]">
                  <Pencil className="h-3 w-3" />
                  名人堂署名{isDefaultGuestName ? '（建议修改为你的专属昵称）' : ''}
                </span>
                {hofNameSaved && (
                  <span className="inline-flex items-center gap-0.5 text-[#0f9d8e]">
                    <Check className="h-3 w-3" />
                    已同步榜单
                  </span>
                )}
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
                <span className="inline-flex items-center gap-1 text-xs font-black text-[#d97706]">
                  <Flame className="h-3.5 w-3.5" />
                  冠军连战战果（{diffZhMap[vlSettlement.difficulty] ?? '普通'}榜）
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
                  <div className="font-pixel-num text-sm font-black text-[#d97706]">
                    {vlSettlement.totalWins} 胜
                  </div>
                </div>
                <div className="px-1">
                  <div className="text-[9.5px] font-bold text-[var(--wf-ink-muted)]">连战金币</div>
                  <div className="font-pixel-num text-sm font-black text-[#0f9d8e]">
                    +₽{vlSettlement.hubMoneyAwarded.toLocaleString()}
                  </div>
                </div>
                <div className="px-1">
                  <div className="text-[9.5px] font-bold text-[var(--wf-ink-muted)]">连战建材</div>
                  <div className="font-pixel-num text-sm font-black text-[#0284c7]">
                    +{vlSettlement.buildingSuppliesAwarded + vlSettlement.milestoneSuppliesAwarded}
                  </div>
                </div>
              </div>
              {vlSettlement.newlyClaimedMilestones.length > 0 && (
                <div className="rounded-lg bg-[#f59e0b]/15 px-2.5 py-1.5 text-center text-[10.5px] font-black text-[#d97706]">
                  🎉 首次达成 {vlSettlement.newlyClaimedMilestones.join(' / ')} 连胜里程碑！额外获得 +
                  {vlSettlement.milestoneSuppliesAwarded} ◈ 建材
                </div>
              )}
              {vlSettlement.defeatedOpponents.length > 0 && (
                <div className="flex flex-col gap-1.5">
                  <div className="text-[10.5px] font-black text-[var(--wf-ink-muted)]">
                    本次击败的真实玩家冠军（{vlSettlement.defeatedOpponents.length} 位）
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
                            <span className="font-pixel-num text-[10px] font-black text-[#d97706]">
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
                                  <span className="ml-1 rounded bg-[#7c3aed]/15 px-1 text-[9px] text-[#7c3aed]">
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
              <dd className="font-pixel-num mt-0.5 text-base font-black text-[#d97706]">{run.badges}</dd>
            </div>
            <div>
              <dt className="text-[10px] font-bold text-[var(--wf-ink-muted)]">胜场</dt>
              <dd className="font-pixel-num mt-0.5 text-base font-black text-[#0f9d8e]">{run.stats.battlesWon}</dd>
            </div>
            <div>
              <dt className="text-[10px] font-bold text-[var(--wf-ink-muted)]">收服</dt>
              <dd className="font-pixel-num mt-0.5 text-base font-black text-[#0284c7]">{run.stats.monsCaught}</dd>
            </div>
          </dl>

          {settlement && (() => {
            const rewardBreakdown = explainPostRunHubRewards(settlement, run.equippedCardId, run.party);
            return (
            <div className="flex flex-col gap-2 border-t border-[var(--wf-border-card)] pt-3 text-left">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-black text-[#0f766e] dark:text-[#5eead4]">城镇奖励</span>
                  {settlement.enemyGimmickBonus && (
                    <span className="rounded-full bg-[#e11d48]/15 px-1.5 py-0.5 text-[10px] font-black text-[#e11d48] dark:text-[#fda4af]">
                      敌方机制 +30%
                    </span>
                  )}
                </div>
                <span className="font-pixel-num text-[10.5px] font-bold text-[var(--wf-ink-muted)]">
                  {rewardBreakdown.effectiveSteps} {rewardBreakdown.usedBattlesWon ? '胜' : '房'}
                  {settlement.badges > 0 ? ` · ${settlement.badges} 徽章` : ''} · ×₽{settlement.difficultyRate}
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
                  <div className="font-pixel-num text-sm font-black text-[#0f9d8e] dark:text-[#5eead4]">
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
                  <span className="font-pixel-num text-[10px] text-[#0f9d8e] dark:text-[#5eead4]">
                    取 max({settlement.roomsCleared}房, {settlement.battlesWon}胜) ▾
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
                      <span className="text-[var(--wf-ink-muted)]">{st.labelZh}（四舍五入）</span>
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
                      <span className="text-[var(--wf-ink-muted)]">{st.labelZh}（四舍五入）</span>
                      <span className="font-pixel-num font-black text-[#0f9d8e] dark:text-[#5eead4]">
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
                    <span className="font-pixel-num text-[10px] text-[#0284c7]">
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
                              item.points < 0 ? 'text-[#e11d48]' : 'text-[var(--wf-ink)]'
                            }`}
                          >
                            {item.points > 0 ? `+${item.points.toLocaleString()}` : item.points.toLocaleString()}
                          </span>
                        </div>
                      ))}
                    </div>
                    <div className="flex flex-wrap items-center gap-1 border-t border-[var(--wf-border-card)] pt-1.5">
                      <span className="rounded bg-[#0284c7]/12 px-1.5 py-0.5 text-[9.5px] font-black text-[#0284c7]">
                        {settlement.scoreBreakdown.difficultyLabelZh} ×{settlement.scoreBreakdown.difficultyMult.toFixed(2)}
                      </span>
                      {settlement.scoreBreakdown.additiveModifiers.map((mod) => (
                        <span
                          key={mod.labelZh}
                          className={`rounded px-1.5 py-0.5 text-[9.5px] font-black ${
                            mod.deltaPct >= 0
                              ? 'bg-[#10b981]/12 text-[#0f766e]'
                              : 'bg-[#e11d48]/12 text-[#e11d48]'
                          }`}
                        >
                          {mod.labelZh} {mod.deltaPct >= 0 ? `+${Math.round(mod.deltaPct * 100)}%` : `${Math.round(mod.deltaPct * 100)}%`}
                        </span>
                      ))}
                    </div>
                    {settlement.scoreBreakdown.contractStatus?.hasContract && (
                      <div
                        className={`text-[9.5px] font-bold ${
                          settlement.scoreBreakdown.contractStatus.intact ? 'text-[#d97706]' : 'text-[#e11d48]'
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
                    <span className="text-[#128a7e]">
                      树果田待收 +{settlement.berriesMatured} 颗（{settlement.berryRoundsMatured} 轮）
                    </span>
                  )}
                  {(settlement.safariBallsAwarded ?? 0) > 0 && (
                    <span className="text-[#0284c7]">
                      原野球 +{settlement.safariBallsAwarded}
                    </span>
                  )}
                  {settlement.daycareGrowthAwarded && (
                    <span className="text-[#d97706]">
                      培育屋免费特训 +1 次
                    </span>
                  )}
                </div>
              )}
            </div>
            );
          })()}

          {run.party.length > 0 && (
            <div className="flex flex-wrap justify-center gap-3 border-t border-[var(--wf-border-card)] pt-3">
              {run.party.map((m) => (
                <div key={m.uid} className="flex flex-col items-center">
                  <PokemonSprite speciesId={m.speciesId} dexNum={m.dexNum} variant="sky-gen9" className="h-11 w-11" />
                  <span className="text-[10px] font-extrabold text-[var(--wf-ink)]">{getSpeciesZh(m.speciesId, m.name)}</span>
                  <span className="font-pixel-num text-[9px] font-bold text-[var(--wf-ink-muted)]">Lv.{m.level}</span>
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
                    <span className="text-[10px] font-black text-[#14998c]">{snap.labelZh}</span>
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
              className="wf-btn wf-btn-gold h-11 w-full text-sm disabled:opacity-50"
            >
              🏆 开启冠军连战（连战全服真实冠军）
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
    const maxFlask = getMaxFlaskCharges(profile?.hubUpgrades);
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

    const equippedCard = getCharacterCardById(profile?.equippedCardId ?? 'brendan');
    const embarkSquad = [selectedStarterMeta, ...(allowSecondPartner && selectedPartnerMeta ? [selectedPartnerMeta] : [])].filter(
      (m): m is NonNullable<typeof m> => Boolean(m)
    );
    const contractPreflight = (() => {
      const c = equippedCard.leaderboardContract;
      if (!c) return null;
      if (c === 'kanto_origin') {
        if (effectiveGen.id === 'gen1') {
          return { ok: false, text: '阵容冲突：赤红须在非 Gen 1 世代模式中挑战' };
        }
        const legendMon = embarkSquad.find((m) => isLegendaryOrMythicalSpecies(m.id));
        if (legendMon) {
          return { ok: false, text: `阵容冲突：${legendMon.zhName} 为传说宝可梦，不符合初代传奇规则` };
        }
        const nonKanto = embarkSquad.find((m) => !canReachKantoOriginSpecies(m.id));
        if (nonKanto) {
          return { ok: false, text: `阵容冲突：${nonKanto.zhName} 不属于关都初代血脉（#001~#151）` };
        }
        return { ok: true, text: '试炼就绪 · 训练家战关都初代非传说（通关 +35% 评分）' };
      }
      if (c === 'dragon_flight') {
        const bad = embarkSquad.find((m) => {
          const lt = new Set([...m.types, ...getSpeciesForwardLineageTypes(m.id)]);
          return !lt.has('Dragon') && !lt.has('Flying');
        });
        if (bad) {
          return { ok: false, text: `阵容冲突：${bad.zhName} 不具备龙/飞行进化血脉` };
        }
        return { ok: true, text: '试炼就绪 · 训练家战龙/飞血脉（存活每只 +5% 评分）' };
      }
      if (c === 'mineral_guard') {
        const bad = embarkSquad.find((m) => {
          const lt = new Set([...m.types, ...getSpeciesForwardLineageTypes(m.id)]);
          return !lt.has('Steel') && !lt.has('Rock');
        });
        if (bad) {
          return { ok: false, text: `阵容冲突：${bad.zhName} 不具备钢/岩石进化血脉` };
        }
        return { ok: true, text: '试炼就绪 · 训练家战钢/岩血脉（携宝每只 +5% 评分）' };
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
          return { ok: false, text: `阵容冲突：双首发重样了 ${Array.from(new Set(dups)).join('/')} 系` };
        }
        return { ok: true, text: '试炼就绪 · 训练家战主副属性零重样（每种 +3% 评分）' };
      }
      if (c === 'low_bst') {
        const over = embarkSquad.find(
          (m) => getEffectiveSpeciesBst(m.id, m.item ?? undefined, m.ability ?? undefined) > 450
        );
        if (over) {
          const effBst = getEffectiveSpeciesBst(over.id, over.item ?? undefined, over.ability ?? undefined);
          return { ok: false, text: `阵容冲突：${over.zhName}（BST ${effBst}）超过满充 ≤450 上限` };
        }
        return { ok: true, text: '试炼就绪 · 训练家战种族值 ≤450（含 Mega/变身，通关 +45% 评分）' };
      }
      if (c === 'small_squad') {
        return { ok: true, text: '试炼就绪 · 训练家战同行不超 3 只（通关 +40% 评分）' };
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
    const showFullRulesSummary =
      (profile?.hallOfFameCount ?? 0) > 0 ||
      starterPool.length > 1 ||
      (profile?.hubUpgrades?.length ?? 0) > 0 ||
      flaskUnlocked ||
      effectiveCampaign.id !== 'standard';

    return (
      <div key="view-departure" className="relative flex h-full flex-col text-[var(--wf-ink)]">
        {/* Scrollable Departure Gate Content (block scroll container prevents flexbox child crushing on short screens) */}
        <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto px-3 pb-4 pt-2.5">
          {/* Compact Campaign Banner with Town shortcut (Rules trigger lives directly on the Rules card below) */}
          <WfBanner
            title={effectiveCampaign.nameZh}
            rightSlot={
              <button
                type="button"
                onClick={onGoTown}
                className="wf-btn wf-btn-slate !rounded-lg px-2.5 py-1.5 text-[10.5px]"
              >
                <Hammer className="mr-1 h-3 w-3" />
                城镇
              </button>
            }
          />

          {/* Hero Partner Stage (Single .wf-panel, internal dividers only — zero nested bordered boxes) */}
          <div className="wf-panel relative overflow-hidden p-3.5">
            {!profileHydrated ? (
              <div className="py-8 text-center text-xs font-bold text-[var(--wf-ink-muted)]">
                读取档案中…
              </div>
            ) : needsFirstAdopt ? (
              <div className="flex flex-col items-center gap-2.5 py-4 text-center">
                <ItemSprite itemKey="poke-ball" alt="精灵球" className="h-12 w-12" />
                <div className="text-sm font-black text-[var(--wf-ink)]">领养首位搭档</div>
                <button
                  type="button"
                  onClick={() => setFirstAdoptOpen(true)}
                  className="wf-btn wf-btn-gold h-10 gap-1.5 px-5 text-xs"
                >
                  <Dices className="h-4 w-4" />
                  <span>领取搭档</span>
                </button>
              </div>
            ) : allowSecondPartner ? (
              <>
                {/* Doubles 2v2: Equal-size side-by-side Co-Lead Slots (zero nested boxes, compact mobile height) */}
                <div className="relative z-10 flex items-center justify-between gap-2 pb-2">
                  <div className="flex items-center gap-1.5">
                    <span className="wf-keep-white rounded-full bg-[#0284c7] px-2.5 py-0.5 text-[10px] font-black text-white">
                      双打搭档 ×2
                    </span>
                    <span className="font-pixel-num text-[11px] font-black text-[#14998c]">
                      Lv.{entryStartLevel}
                    </span>
                  </div>
                  {selectedStarterMeta && selectedPartnerMeta ? (
                    <button
                      type="button"
                      onClick={() =>
                        void handleSwapDoublesLeads(
                          { id: selectedStarterMeta.id, uid: selectedStarterMeta.uid },
                          { id: selectedPartnerMeta.id, uid: selectedPartnerMeta.uid }
                        )
                      }
                      className="wf-btn wf-btn-slate h-6 gap-1 !rounded-lg px-2 text-[10px]"
                      title="互换首发 1 与首发 2 位置"
                    >
                      <ArrowLeftRight className="h-3 w-3" />
                      <span>互换</span>
                    </button>
                  ) : (
                    <span className="text-[10px] font-bold text-[var(--wf-ink-muted)]">
                      2v2 双首发同场出战
                    </span>
                  )}
                </div>

                <div className="relative z-10 grid grid-cols-2 divide-x divide-[var(--wf-border-card)] border-t border-[var(--wf-border-card)] pt-2.5">
                  {([
                    { slot: 'starter' as const, badge: '首发 1', badgeCls: 'bg-[#1fc3b3]', ringCls: 'bg-[#1fc3b3]/20 ring-[#1fc3b3]/35', meta: selectedStarterMeta },
                    { slot: 'partner' as const, badge: '首发 2', badgeCls: 'bg-[#ff9421]', ringCls: 'bg-[#ff9421]/20 ring-[#ff9421]/35', meta: selectedPartnerMeta },
                  ]).map(({ slot, badge, badgeCls, ringCls, meta }, idx) => (
                    <div
                      key={slot}
                      className={`flex min-w-0 flex-col justify-between gap-2 ${idx === 0 ? 'pr-2.5' : 'pl-2.5'}`}
                    >
                      {meta ? (
                        <>
                          <div
                            onClick={() => {
                              setPickerTargetSlot(slot);
                              setStarterPickerOpen(true);
                            }}
                            className="flex cursor-pointer flex-col items-center text-center"
                          >
                            <div className="flex w-full items-center justify-between gap-1">
                              <span className={`wf-keep-white rounded-full px-2 py-0.5 text-[9px] font-black text-white ${badgeCls}`}>
                                {badge}
                              </span>
                              {meta.ivTotal !== null && (
                                <span className="font-pixel-num text-[9.5px] font-black text-[#e0760c]">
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
                                <span className="shrink-0 text-[9.5px] font-bold text-[#128a7e]">
                                  {getNatureZh(meta.nature)}
                                </span>
                              )}
                            </div>

                            <div className="mt-1 flex flex-wrap items-center justify-center gap-1">
                              {meta.types.map((t) => (
                                <TypeBadge key={t} type={t} size="xs" />
                              ))}
                            </div>

                            <div className="mt-1.5 flex flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 text-[9.5px] font-bold text-[var(--wf-ink-muted)]">
                              {meta.ability && (
                                <span className="max-w-full truncate">
                                  {getAbilityZh(meta.ability, meta.ability)}
                                </span>
                              )}
                              {meta.uid && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setCultivatingMon({ uid: meta.uid!, tab: 'item' });
                                  }}
                                  className="inline-flex max-w-full items-center gap-0.5 font-black text-[#e0760c] hover:underline"
                                >
                                  {meta.item && (
                                    <ItemSprite itemKey={meta.item} className="h-3.5 w-3.5 shrink-0" />
                                  )}
                                  <span className="truncate">
                                    {meta.item ? getHeldItemZh(meta.item) : '配道具'}
                                  </span>
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-1 pt-0.5">
                            {meta.uid && (
                              <button
                                type="button"
                                onClick={() => setCultivatingMon({ uid: meta.uid!, tab: 'iv' })}
                                className="wf-btn wf-btn-cyan h-7 flex-1 gap-0.5 !rounded-lg px-1.5 text-[10px]"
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
                              className="wf-btn wf-btn-slate h-7 flex-1 !rounded-lg px-1.5 text-[10px]"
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
                            <span className="text-[9.5px] font-bold text-[var(--wf-ink-muted)]">
                              {starterPool.length <= 1 ? '自动补位' : '未配置'}
                            </span>
                          </div>
                          <div className="flex flex-1 flex-col items-center justify-center gap-1.5 py-3">
                            <div className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-dashed border-[#ff9421]/45 bg-[#ff9421]/8 text-lg font-black text-[#e0760c]">
                              +
                            </div>
                            <span className="text-[10px] font-bold text-[var(--wf-ink-muted)]">
                              {starterPool.length <= 1 ? '出发时随机补齐副手' : '选择第 2 位首发搭档'}
                            </span>
                          </div>
                          {starterPool.length > 1 && (
                            <button
                              type="button"
                              onClick={() => {
                                setPickerTargetSlot('partner');
                                setStarterPickerOpen(true);
                              }}
                              className="wf-btn wf-btn-gold h-7 w-full !rounded-lg px-2 text-[10px]"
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
                    <span className="wf-keep-white rounded-full bg-[#1fc3b3] px-2.5 py-0.5 text-[10px] font-black text-white">
                      搭档
                    </span>
                    <span className="font-pixel-num text-[11px] font-black text-[#14998c]">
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
                        className="wf-btn wf-btn-cyan !rounded-lg gap-1 px-2.5 py-1 text-[10.5px]"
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
                      className="wf-btn wf-btn-slate !rounded-lg gap-0.5 px-2.5 py-1 text-[10.5px]"
                    >
                      <span>更换</span>
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {selectedStarterMeta && (
                  <div
                    onClick={() => {
                      setPickerTargetSlot('starter');
                      setStarterPickerOpen(true);
                    }}
                    className="relative z-10 mt-2 flex cursor-pointer items-center gap-3.5 py-1"
                  >
                    <div className="relative flex h-24 w-24 shrink-0 items-end justify-center">
                      <div className="pointer-events-none absolute bottom-1 h-6 w-20 rounded-[100%] bg-[#1fc3b3]/20 ring-2 ring-[#1fc3b3]/35" />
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
                          <TypeBadge key={t} type={t} size="xs" />
                        ))}
                        {selectedStarterMeta.nature && (
                          <span className="rounded-full bg-[#1fc3b3]/15 px-2 py-0.5 text-[10px] font-black text-[#128a7e]">
                            {getNatureZh(selectedStarterMeta.nature)}
                          </span>
                        )}
                        {selectedStarterMeta.ivTotal !== null && (
                          <span className="font-pixel-num text-[10.5px] font-black text-[#e0760c]">
                            IV {selectedStarterMeta.ivTotal}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10.5px] font-bold text-[var(--wf-ink-muted)]">
                        {selectedStarterMeta.ability && (
                          <span>特性：{getAbilityZh(selectedStarterMeta.ability, selectedStarterMeta.ability)}</span>
                        )}
                        {selectedStarterMeta.uid && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setCultivatingMon({ uid: selectedStarterMeta.uid!, tab: 'item' });
                            }}
                            className="inline-flex items-center gap-1 font-black text-[#e0760c] hover:underline"
                          >
                            {selectedStarterMeta.item && (
                              <ItemSprite itemKey={selectedStarterMeta.item} className="h-4 w-4 shrink-0" />
                            )}
                            <span>
                              {selectedStarterMeta.item ? getHeldItemZh(selectedStarterMeta.item) : '装配携带物'}
                            </span>
                          </button>
                        )}
                        {selectedStarterMeta.uid && selectedStarterMeta.customMoveIds && selectedStarterMeta.customMoveIds.length > 0 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setCultivatingMon({ uid: selectedStarterMeta.uid!, tab: 'moves' });
                            }}
                            className="font-black text-[#0284c7] hover:underline"
                          >
                            已配招
                          </button>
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

          {/* Conditional 1-Line Quick Berry Harvest Strip (Visible ONLY when ripe berries await collection) */}
          {((profile?.pendingBerryHarvest ?? 0) > 0 || berryHarvestNotice) && (
            <div
              className={`wf-panel flex items-center justify-between gap-2 px-3 py-2 ${
                (profile?.pendingBerryRounds ?? 0) >= BERRY_MAX_PENDING_ROUNDS
                  ? '!border-[#ff9421]'
                  : '!border-[#1fc3b3]/60'
              }`}
            >
              {(profile?.pendingBerryHarvest ?? 0) > 0 ? (
                <>
                  <div className="flex min-w-0 items-center gap-2 text-xs">
                    <ItemSprite itemKey="sitrusberry" alt="树果" className="h-5 w-5 shrink-0" />
                    <span className="truncate font-black text-[var(--wf-ink)]">
                      树果熟了 +{profile?.pendingBerryHarvest} 颗
                    </span>
                    <span
                      className={`font-pixel-num shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-black ${
                        (profile?.pendingBerryRounds ?? 0) >= BERRY_MAX_PENDING_ROUNDS
                          ? 'bg-[#ff9421]/18 text-[#e0760c]'
                          : 'bg-[#1fc3b3]/15 text-[#128a7e]'
                      }`}
                    >
                      {profile?.pendingBerryRounds ?? 0}/{BERRY_MAX_PENDING_ROUNDS}轮
                      {(profile?.pendingBerryRounds ?? 0) >= BERRY_MAX_PENDING_ROUNDS ? ' 满' : ''}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={berryHarvesting}
                    onClick={() => void handleQuickHarvestBerries()}
                    className={`wf-btn h-7 shrink-0 !rounded-lg px-2.5 text-[11px] ${
                      (profile?.pendingBerryRounds ?? 0) >= BERRY_MAX_PENDING_ROUNDS
                        ? 'wf-btn-gold'
                        : 'wf-btn-emerald'
                    }`}
                  >
                    {berryHarvesting ? '采摘中…' : '一键全收'}
                  </button>
                </>
              ) : (
                <div className="flex items-center gap-2 text-xs font-black text-[#128a7e]">
                  <ItemSprite itemKey="sitrusberry" alt="树果" className="h-4.5 w-4.5 shrink-0" />
                  <span>{berryHarvestNotice}</span>
                </div>
              )}
            </div>
          )}

          {/* Unified First-Class Generation Selector Card (10 Pure Modes: Modern + Gen 1~9) */}
          {!needsFirstAdopt && (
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
              className={`wf-panel flex items-center justify-between gap-2.5 p-2.5 ${
                onLaunchConfigChange ? 'wf-card-interactive cursor-pointer' : ''
              }`}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <TrainerAvatar
                  sprite={effectiveGen.representativeSprite}
                  alt={effectiveGen.nameZh}
                  variant="trainer"
                  className="h-11 w-11 shrink-0"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span
                      className="wf-keep-white shrink-0 rounded-md px-1.5 py-0.5 text-[9.5px] font-black text-white"
                      style={{ backgroundColor: effectiveGen.accentHex }}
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
                    {generationsUnlocked
                      ? `${effectiveGen.speciesCount} 种生态 · 已制霸 ${clearedGenCount}/9`
                      : `${effectiveGen.speciesCount} 种生态 · 首通名人堂解锁 Gen 1~9`}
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
                  className={`wf-btn shrink-0 !rounded-lg gap-0.5 px-2.5 py-1 text-[10.5px] ${
                    generationsUnlocked ? 'wf-btn-cyan' : 'wf-btn-slate'
                  }`}
                >
                  {!generationsUnlocked && <Lock className="h-3 w-3" />}
                  <span>{generationsUnlocked ? '切换世代' : '预览'}</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}

          {/* Active Character Card & Champion Prestige Contract Pre-Flight Strip */}
          {!needsFirstAdopt && profile && (
            <div
              className={`wf-panel flex items-center gap-2.5 px-2.5 py-2 ${
                contractPreflight && !contractPreflight.ok
                  ? '!border-[#e11d48]/70 bg-[#e11d48]/5'
                  : contractPreflight?.ok
                    ? '!border-[#1fc3b3]/60'
                    : ''
              }`}
            >
              <TrainerAvatar
                sprite={equippedCard.trainerSprite}
                alt={equippedCard.nameZh}
                variant="trainer"
                className="h-9 w-9 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-xs font-black text-[var(--wf-ink)]">
                    {equippedCard.nameZh}
                  </span>
                  <span className="shrink-0 rounded-md bg-[#1fc3b3]/15 px-1.5 py-0.5 text-[9.5px] font-black text-[#128a7e]">
                    {equippedCard.passiveTagZh}
                  </span>
                  {allowSecondPartner && !selectedPartnerMeta && contractPreflight && (
                    <span className="shrink-0 rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-black text-[#d97706]">
                      双打自动补位适配搭档
                    </span>
                  )}
                </div>
                {contractPreflight ? (
                  <div
                    className={`mt-0.5 flex items-start gap-1 text-[10px] font-bold leading-snug ${
                      contractPreflight.ok ? 'text-[#0f766e] dark:text-[#2dd4bf]' : 'text-[#e11d48] dark:text-[#fda4af]'
                    }`}
                  >
                    {!contractPreflight.ok && <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />}
                    <span>{contractPreflight.text}</span>
                  </div>
                ) : (
                  <p className="mt-0.5 truncate text-[10px] font-bold text-[var(--wf-ink-muted)]">
                    {equippedCard.passiveDescZh}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Progressive-disclosure Run Summary (Interactive panel — config trigger sits directly on the displayed rules card) */}
          {!needsFirstAdopt && (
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
              className={`wf-panel p-3 ${onLaunchConfigChange ? 'wf-card-interactive cursor-pointer' : ''}`}
            >
              {!showFullRulesSummary ? (
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex min-w-0 items-center gap-2">
                    <Swords className="h-4 w-4 shrink-0 text-[#14998c]" />
                    <span className="truncate font-black text-[var(--wf-ink)]">
                      {diffLabelZh} · {effectiveBattleFormat === 'DOUBLES' ? '双打' : '单打'} ·{' '}
                      {effectiveReleaseOnFaint ? '经典放生' : '休闲模式'}
                    </span>
                  </div>
                  {onLaunchConfigChange && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setRulesDrawerOpen(true);
                      }}
                      className="wf-btn wf-btn-slate shrink-0 !rounded-lg gap-0.5 px-2.5 py-1 text-[10.5px]"
                    >
                      <span>配置</span>
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ) : (
                <>
                  <div className="mb-2.5 flex items-center justify-between gap-2 border-b border-[var(--wf-border-card)] pb-2">
                    <span className="flex items-center gap-1.5 text-xs font-black text-[var(--wf-ink)]">
                      <SlidersHorizontal className="h-3.5 w-3.5 text-[#14998c]" />
                      冒险规则
                    </span>
                    {onLaunchConfigChange && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setRulesDrawerOpen(true);
                        }}
                        className="wf-btn wf-btn-slate shrink-0 !rounded-lg gap-0.5 px-2.5 py-1 text-[10.5px]"
                      >
                        <span>配置</span>
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-x-3 gap-y-2.5 text-xs">
                    <div className="flex items-center gap-2">
                      <Swords className="h-4 w-4 shrink-0 text-[#e11d48]" />
                      <div className="min-w-0">
                        <div className="text-[10px] font-bold text-[var(--wf-ink-muted)]">难度 / 赛制</div>
                        <div className="truncate font-black text-[var(--wf-ink)]">
                          {diffLabelZh} · {effectiveBattleFormat === 'DOUBLES' ? '双打' : '单打'}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Coins className="h-4 w-4 shrink-0 text-[#f59e0b]" />
                      <div className="min-w-0">
                        <div className="text-[10px] font-bold text-[var(--wf-ink-muted)]">赏金 / 设施</div>
                        <div className="font-pixel-num truncate font-black text-[#e0760c]">
                          {bountyMult.toFixed(2)}× · {(profile?.hubUpgrades?.length ?? 0)}/{HUB_UPGRADES_CATALOG.length}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Sparkles className="h-4 w-4 shrink-0 text-[#ec4899]" />
                      <div className="min-w-0">
                        <div className="text-[10px] font-bold text-[var(--wf-ink-muted)]">对战机制</div>
                        {(() => {
                          if (!frontierBuilt || unlockedGimmicks.length === 0) {
                            return (
                              <div className="truncate font-black text-[var(--wf-ink-muted)]">
                                挑战前沿解锁
                              </div>
                            );
                          }
                          const activeGimmickNames = FRONTIER_PEDESTALS_CATALOG.filter(
                            (p) =>
                              unlockedGimmicks.includes(p.id) &&
                              (launchConfig.enabledGimmicks ?? []).includes(p.id)
                          ).map((p) => p.nameZh);
                          return (
                            <div
                              className={`truncate font-black ${
                                activeGimmickNames.length > 0
                                  ? 'text-[#ec4899]'
                                  : 'text-[var(--wf-ink-muted)]'
                              }`}
                            >
                              {activeGimmickNames.length > 0
                                ? activeGimmickNames.join('·')
                                : '未开启'}
                            </div>
                          );
                        })()}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Droplets className="h-4 w-4 shrink-0 text-[#14998c]" />
                      <div className="min-w-0">
                        <div className="text-[10px] font-bold text-[var(--wf-ink-muted)]">水壶 / 局外背包</div>
                        <div className="font-pixel-num truncate font-black text-[#14998c]">
                          {flaskUnlocked ? `${maxFlask}次` : '无水壶'} · {effectiveBagWipe ? '裸包开局' : '快照带入'}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-[var(--wf-border-card)] pt-2">
                    {hasHubUpgrade(profile?.hubUpgrades, 'town_lab_unique_mon') &&
                      (() => {
                        const maxLocks = getUniqueLabMaxLocked(profile?.hubUpgrades);
                        const lockedOffers = (profile?.uniqueLabOffers ?? [])
                          .filter((o) => o.locked)
                          .slice(0, maxLocks);
                        const hasExoticLocked = lockedOffers.some((o) => o.rarity === 'EXOTIC');
                        const names = lockedOffers
                          .map((o) => `${o.isShiny ? '★' : ''}${o.titleZh || getSpeciesZh(o.speciesId, o.name)}`)
                          .join('、');
                        return (
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-black ${
                              lockedOffers.length > 0
                                ? hasExoticLocked
                                  ? 'bg-rose-500/18 text-rose-700 dark:text-rose-300'
                                  : 'bg-violet-500/15 text-violet-700 dark:text-violet-300'
                                : 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)]'
                            }`}
                          >
                            <UniqueIcon
                              rarity={hasExoticLocked ? 'EXOTIC' : 'EPIC'}
                              className="h-3 w-3"
                            />
                            <span>
                              独特追踪 {lockedOffers.length}/{maxLocks}
                              {names ? `：${names}` : '（实验室未锁定）'}
                            </span>
                          </span>
                        );
                      })()}
                    {campaignConstraintLabels.map((lbl) => (
                      <span
                        key={lbl}
                        className="rounded-full bg-[#ff9421]/18 px-2 py-0.5 text-[10px] font-black text-[#d97706]"
                      >
                        挑战·{lbl}
                      </span>
                    ))}
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
                        effectiveReleaseOnFaint
                          ? 'bg-[#f43f5e]/15 text-[#e11d48]'
                          : 'bg-[#1fc3b3]/15 text-[#128a7e]'
                      }`}
                    >
                      {effectiveReleaseOnFaint ? '濒死放生' : '休闲模式'}
                    </span>
                    {hasActiveEnemyGimmickBonus && (
                      <span className="rounded-full bg-[#e11d48]/15 px-2 py-0.5 text-[10px] font-black text-[#e11d48]">
                        敌方机制 +30%
                      </span>
                    )}
                    {effectiveEvGain && (
                      <span className="rounded-full bg-[#0284c7]/15 px-2 py-0.5 text-[10px] font-black text-[#0284c7]">
                        性格EV
                      </span>
                    )}
                    {hardDiffUnlocked && launchConfig.seed.trim() && (
                      <span className="font-pixel-num rounded-full bg-[#1fc3b3]/15 px-2 py-0.5 text-[10px] font-black text-[#0f766e]">
                        种子 {launchConfig.seed.trim()}
                      </span>
                    )}
                    {labDexRulesUnlocked && launchConfig.overLevel && (
                      <span className="rounded-full bg-[#f59e0b]/15 px-2 py-0.5 text-[10px] font-black text-[#d97706]">
                        允许超限
                      </span>
                    )}
                    {effectiveBagWipe && (
                      <span className="rounded-full bg-slate-500/15 px-2 py-0.5 text-[10px] font-black text-[var(--wf-ink-muted)]">
                        裸包模式
                      </span>
                    )}
                    {!effectiveBagWipe && (() => {
                      const hb = profile?.hubBag;
                      const ballCnt = Object.values(hb?.balls ?? {}).reduce((s, n) => s + (n > 0 ? n : 0), 0);
                      const healCnt = Object.entries(hb?.heals ?? {}).reduce(
                        (s, [k, n]) => (k === 'pp-up' ? s : s + (n > 0 ? n : 0)),
                        0
                      );
                      const tmCnt = hb?.tms?.length ?? 0;
                      const heldCnt = Object.values(hb?.heldItems ?? {}).reduce((s, n) => s + (n > 0 ? n : 0), 0);
                      const evoCnt = Object.values(hb?.evoItems ?? {}).reduce((s, n) => s + (n > 0 ? n : 0), 0);
                      const totalHub = ballCnt + healCnt + tmCnt + heldCnt + evoCnt;
                      if (totalHub <= 0) return null;
                      return (
                        <span className="font-pixel-num rounded-full bg-[#1fc3b3]/15 px-2 py-0.5 text-[10px] font-black text-[#128a7e]">
                          随身包 球{ballCnt}·药{healCnt}·TM{tmCnt}·携{heldCnt}
                          {evoCnt > 0 ? `·进${evoCnt}` : ''}
                        </span>
                      );
                    })()}
                    {!effectiveBagWipe &&
                      ((profile?.hubBag?.coinCases?.small ?? 0) > 0 || (profile?.hubBag?.coinCases?.large ?? 0) > 0) && (
                        <span className="rounded-full bg-[#ff9421]/18 px-2 py-0.5 text-[10px] font-black text-[#e0760c]">
                          硬币盒 +₽
                          {(
                            (profile?.hubBag?.coinCases?.small ?? 0) * 1000 +
                            (profile?.hubBag?.coinCases?.large ?? 0) * 10000
                          ).toLocaleString()}
                        </span>
                      )}
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        {/* Sticky Bottom Launch Bar (Only shown once starter is adopted — zero duplicate adopt button!) */}
        {!needsFirstAdopt && (
          <div className="shrink-0 border-t-2 border-[var(--wf-border-panel)] bg-[var(--wf-bg-panel)] px-3.5 py-2.5">
            {confirmContractEmbark && contractPreflight && !contractPreflight.ok && (
              <div className="mb-2 flex items-center justify-between gap-2 rounded-lg bg-rose-500/12 px-2.5 py-1.5 text-[10.5px] font-black text-[#be123c] dark:text-[#fda4af]">
                <span>当前阵容将直接导致角色冲榜试炼失效，确认仍要出发？</span>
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
                title="本局临时随机 3 选 1 搭档（不影响原搭档）"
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
          <PartnerCultivationSheet
            profile={profile}
            monUid={cultivatingMon.uid}
            initialTab={cultivatingMon.tab ?? 'iv'}
            onProfileUpdated={onProfileUpdated}
            onClose={() => setCultivatingMon(null)}
            onGoTown={onGoTown}
          />
        )}

        {/* Clean 2-Column 10-Generation Selector Modal */}
        {genModalOpen && onLaunchConfigChange && (
          <WfModal
            variant="sheet"
            onClose={() => setGenModalOpen(false)}
            panelClassName="max-h-[84dvh] max-w-md p-3.5 sm:!rounded-2xl"
            title={
              <>
                <Sparkles className="h-4 w-4 text-[#0284c7]" />
                <span>选择冒险世代</span>
              </>
            }
            subtitle={
              generationsUnlocked
                ? `已制霸 ${clearedGenCount}/9 正统世代 · 制霸各世代解锁专属角色卡与渡`
                : '首次通关名人堂后解锁 Gen 1~9 自由切换（通关各世代解锁专属角色卡）'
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
                      className={`flex flex-col justify-between rounded-xl border p-2.5 text-left transition ${
                        active
                          ? 'border-[#1fc3b3] bg-[#1fc3b3]/10 ring-1 ring-[#1fc3b3]/40'
                          : locked
                            ? 'border-[var(--wf-border-card)] bg-[var(--wf-seg-bg)] opacity-60'
                            : 'border-[var(--wf-border-card)] bg-[var(--wf-bg-card)] active:scale-[0.98]'
                      }`}
                    >
                      <div>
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
                                className="wf-keep-white rounded px-1.5 py-[1px] text-[9px] font-black text-white"
                                style={{ backgroundColor: gen.accentHex }}
                              >
                                {gen.badgeZh}
                              </span>
                              {cleared && <Crown className="h-3 w-3 shrink-0 text-[#f59e0b]" />}
                              {locked && <Lock className="h-3 w-3 shrink-0 text-[var(--wf-ink-muted)]" />}
                            </div>
                            <div className="mt-0.5 truncate text-xs font-black text-[var(--wf-ink)]">
                              {gen.nameZh}
                            </div>
                            <div className="font-pixel-num text-[9.5px] font-bold text-[var(--wf-ink-muted)]">
                              {gen.speciesCount} 种宝可梦
                            </div>
                          </div>
                        </div>
                        <p className="mt-1.5 line-clamp-2 text-[9.5px] font-medium leading-snug text-[var(--wf-ink-muted)]">
                          {gen.descZh}
                        </p>
                      </div>

                      <div className="mt-2 flex items-center justify-between gap-1 text-[9.5px] font-black">
                        {cleared ? (
                          <span className="text-[#d97706]">👑 已制霸</span>
                        ) : rewardCard ? (
                          <span className="truncate text-[#0369a1]">🎴 解锁·{rewardCard.nameZh}</span>
                        ) : (
                          <span className="text-[#14998c]">全世代平衡池</span>
                        )}
                        {active && <span className="shrink-0 text-[#0f766e]">✓ 当前</span>}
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
              panelClassName="max-h-[84dvh] pb-3.5 pt-2.5"
              title={
                <>
                  <SlidersHorizontal className="h-4 w-4 text-[#14998c]" />
                  <span>冒险规则</span>
                  {bountyMult > 1 && (
                    <span className="font-pixel-num rounded-full bg-[#ff9421]/15 px-2 py-0.5 text-[10px] font-black text-[#e0760c]">
                      赏金 {bountyMult.toFixed(2)}×
                    </span>
                  )}
                </>
              }
            >
                {rulesFocusTip && (
                  <div className="mb-2 rounded-xl bg-[#1fc3b3]/12 px-2.5 py-1.5 text-[10.5px] font-bold text-[#0f766e]">
                    {rulesFocusTip}
                  </div>
                )}

                <div className="flex flex-col gap-3 overflow-y-auto pr-0.5 text-xs">
                  {/* 1. Difficulty — Segmented Track */}
                  <div>
                    <div className="mb-1 text-[11px] font-black text-[var(--wf-ink-muted)]">难度</div>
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
                          nextDiff === 'EASY'
                            ? '简单模式为休闲体验：敌方较弱、AI 放水，不计入全服排行榜、名人堂与冠军连战'
                            : null
                        );
                        onLaunchConfigChange({ ...launchConfig, difficulty: nextDiff });
                      }}
                      options={DIFFICULTIES.map((d) => ({
                        id: d.id,
                        label: d.label,
                        activeTone: 'gold',
                        locked: d.id === 'BRUTAL' && !hardDiffUnlocked,
                      }))}
                    />
                    {effectiveDifficulty === 'EASY' && (
                      <div className="mt-1 text-[10px] font-bold text-[var(--wf-ink-muted)]">
                        休闲体验模式 · 不计入全服排行榜、名人堂与冠军连战
                      </div>
                    )}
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

                  {/* 3. Rule Toggles (3 compact pills — Exp All is always ON by default) */}
                  <div>
                    <div className="mb-1 text-[11px] font-black text-[var(--wf-ink-muted)]">规则</div>
                    <div className="grid grid-cols-3 gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const nextVal = !launchConfig.releaseOnFaint;
                          setRulesFocusTip(
                            nextVal
                              ? '濒死放生（经典）：战斗中濒死的宝可梦战后永久离队'
                              : '濒死放生（休闲）：濒死宝可梦保留在队伍中，不放生'
                          );
                          onLaunchConfigChange({ ...launchConfig, releaseOnFaint: nextVal });
                        }}
                        className={`flex h-9 flex-col items-center justify-center rounded-xl text-[10.5px] font-black transition ${
                          launchConfig.releaseOnFaint
                            ? 'bg-[#f43f5e]/15 text-[#e11d48] ring-1 ring-[#fb7185]/45'
                            : 'bg-[#1fc3b3]/15 text-[#128a7e] ring-1 ring-[#1fc3b3]/45'
                        }`}
                      >
                        <span>濒死放生</span>
                        <span className="text-[9.5px] opacity-85">
                          {launchConfig.releaseOnFaint ? '经典' : '休闲'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (!labDexRulesUnlocked) {
                            setRulesFocusTip('突破上限：需在城镇「博士实验室」升级「高阶规则仪」解锁');
                            return;
                          }
                          setRulesFocusTip(null);
                          onLaunchConfigChange({ ...launchConfig, overLevel: !launchConfig.overLevel });
                        }}
                        className={`flex h-9 flex-col items-center justify-center rounded-xl text-[10.5px] font-black transition ${
                          !labDexRulesUnlocked
                            ? 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)] opacity-55'
                            : launchConfig.overLevel
                              ? 'bg-[#f59e0b]/15 text-[#d97706] ring-1 ring-[#f59e0b]/45'
                              : 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)]'
                        }`}
                      >
                        <span className="inline-flex items-center gap-0.5">
                          {!labDexRulesUnlocked && <Lock className="h-2.5 w-2.5" />}
                          突破上限
                        </span>
                        <span className="text-[9.5px] opacity-85">
                          {labDexRulesUnlocked && launchConfig.overLevel ? '开' : '关'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (!labDexRulesUnlocked) {
                            setRulesFocusTip('性格努力值：需在城镇「博士实验室」升级「高阶规则仪」解锁开关');
                            return;
                          }
                          setRulesFocusTip(null);
                          onLaunchConfigChange({
                            ...launchConfig,
                            evGain: !(launchConfig.evGain ?? true),
                          });
                        }}
                        className={`flex h-9 flex-col items-center justify-center rounded-xl text-[10.5px] font-black transition ${
                          !labDexRulesUnlocked
                            ? 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)] opacity-55'
                            : (launchConfig.evGain ?? true)
                              ? 'bg-[#0284c7]/15 text-[#0284c7] ring-1 ring-[#0ea5e9]/45'
                              : 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)]'
                        }`}
                      >
                        <span className="inline-flex items-center gap-0.5">
                          {!labDexRulesUnlocked && <Lock className="h-2.5 w-2.5" />}
                          性格 EV
                        </span>
                        <span className="text-[9.5px] opacity-85">
                          {!labDexRulesUnlocked || (launchConfig.evGain ?? true) ? '开' : '关'}
                        </span>
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (!labDexRulesUnlocked) {
                          setRulesFocusTip('裸包开局：需在城镇「博士实验室」升级「高阶规则仪」解锁');
                          return;
                        }
                        const next = !launchConfig.bagWipe;
                        setRulesFocusTip(
                          next
                            ? '裸包开局：不带入局外背包与硬币盒，以 5 球 + 1 伤药纯净起步'
                            : '快照带入：自动带入局外背包、硬币盒与搭档携带物（局后无损恢复）'
                        );
                        onLaunchConfigChange({ ...launchConfig, bagWipe: next });
                      }}
                      className={`mt-1.5 flex h-8 w-full items-center justify-between rounded-xl px-3 text-[10.5px] font-black transition ${
                        !labDexRulesUnlocked
                          ? 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)] opacity-55'
                          : launchConfig.bagWipe
                            ? 'bg-[#f59e0b]/15 text-[#d97706] ring-1 ring-[#f59e0b]/45'
                            : 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)]'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1">
                        {!labDexRulesUnlocked && <Lock className="h-2.5 w-2.5" />}
                        裸包开局（清空局外背包带入）
                      </span>
                      <span>{labDexRulesUnlocked && launchConfig.bagWipe ? '开' : '关'}</span>
                    </button>
                  </div>

                  {/* 4. Custom Seed & Special Challenges (Collapsed to 1-line locked rows until unlocked) */}
                  <div className="border-t border-[var(--wf-border-card)] pt-2.5">
                    {hardDiffUnlocked ? (
                      <div className="flex items-center gap-2">
                        <span className="shrink-0 text-[11px] font-black text-[var(--wf-ink-muted)]">种子</span>
                        <input
                          type="text"
                          value={launchConfig.seed}
                          onChange={(e) => onLaunchConfigChange({ ...launchConfig, seed: e.target.value })}
                          placeholder="留空随机生成"
                          className="h-8 min-w-0 flex-1 rounded-xl border border-[var(--wf-border-panel)] bg-[var(--wf-bg-card)] px-2.5 text-xs font-bold text-[var(--wf-ink)] placeholder:text-[var(--wf-ink-muted)] focus:border-[#1fc3b3] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1fc3b3]/40"
                        />
                      </div>
                    ) : (
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="inline-flex items-center gap-1.5 font-bold text-[var(--wf-ink-muted)]">
                          <Lock className="h-3 w-3" />
                          自定义种子 · 对战学院
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setRulesDrawerOpen(false);
                            onGoTown();
                          }}
                          className="wf-btn wf-btn-slate !rounded-lg px-2 py-0.5 text-[10px]"
                        >
                          去解锁
                        </button>
                      </div>
                    )}
                  </div>

                  {/* 5. Special Challenges (Hidden behind 1-line row until Town Square Challenge Sandbox is built) */}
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
                                className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-[10.5px] font-black transition ${
                                  active
                                    ? 'wf-keep-white bg-[#ff9421] text-white shadow-xs'
                                    : 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)]'
                                }`}
                              >
                                {camp.nameZh}
                                {camp.scoreBonusPct > 0 && (
                                  <span className={`font-pixel-num text-[9.5px] ${active ? 'opacity-90' : 'text-[#d97706]'}`}>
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
                        <span className="inline-flex items-center gap-1.5 font-bold text-[var(--wf-ink-muted)]">
                          <Lock className="h-3 w-3 text-[#e0760c]" />
                          特殊挑战 · 城镇广场
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setRulesDrawerOpen(false);
                            onGoTown();
                          }}
                          className="wf-btn wf-btn-slate shrink-0 !rounded-lg px-2 py-0.5 text-[10px]"
                        >
                          去解锁
                        </button>
                      </div>
                    )}
                  </div>

                  {/* 5. Battle Gimmicks (Decision #3: Hub Charms & Curses removed; in-run only!) */}
                  <div className="border-t border-[var(--wf-border-card)] pt-2.5">
                    {frontierBuilt ? (
                      <div className="flex flex-col gap-2">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-black text-[#ec4899]">对战机制</span>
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
                                    setRulesFocusTip(`需在城镇「挑战前沿」建造「${p.nameZh}台座」解锁（纯我方正向收益）`);
                                    return;
                                  }
                                  toggleGimmick(p.id);
                                }}
                                className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-[10.5px] font-black transition ${
                                  !unlocked
                                    ? 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)] opacity-55'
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
                          <button
                            type="button"
                            onClick={() => {
                              const nextVal = !launchConfig.enemyGimmicksEnabled;
                              setRulesFocusTip(
                                nextVal
                                  ? '敌方机制解放：馆主与冠军可启用对应机制，结算赏金与建材 +30%'
                                  : '已关闭敌方机制解放：仅我方使用对战机制'
                              );
                              onLaunchConfigChange({
                                ...launchConfig,
                                enemyGimmicksEnabled: nextVal,
                              });
                            }}
                            className={`flex h-8 w-full items-center justify-between rounded-xl px-3 text-[11px] font-black transition ${
                              launchConfig.enemyGimmicksEnabled
                                ? 'bg-[#ffe4e6] text-[#be123c] ring-1 ring-[#fb7185]/45'
                                : 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)]'
                            }`}
                          >
                            <span>敌方机制解放：{launchConfig.enemyGimmicksEnabled ? '开' : '关'}</span>
                            <span className="font-pixel-num text-[10px]">赏金/建材 +30%</span>
                          </button>
                        )}
                        {activeGimmicks.length > 0 && (
                          <p className="text-[10px] font-bold text-[#d97706]">
                            ✨ 4 大机制同场共存（单只不叠加），各自独立拥有 1 点充能（图标发光=可用 / 置灰=无能量），仅击败劲敌掉落「星愿充能核」可一键重新点亮
                          </p>
                        )}
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="inline-flex items-center gap-1.5 font-bold text-[var(--wf-ink-muted)]">
                          <Lock className="h-3 w-3 text-[#ec4899]" />
                          对战机制 · 挑战前沿
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setRulesDrawerOpen(false);
                            onGoTown();
                          }}
                          className="wf-btn wf-btn-slate shrink-0 !rounded-lg px-2 py-0.5 text-[10px]"
                        >
                          查看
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
            panelClassName="max-h-[82dvh]"
            title={
              <>
                <span>{pickerTargetSlot === 'partner' ? '选择双打副搭档' : '选择搭档'}</span>
                <span className="font-pixel-num rounded-full bg-[#1fc3b3]/15 px-2 py-0.5 text-[10px] font-black text-[#128a7e]">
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
                <div className="mt-2 text-[11px] font-bold text-[#e0760c]">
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
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-black ${
                        starterType === 'ALL'
                          ? 'wf-keep-white bg-[#1fc3b3] text-white'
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
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-black ${
                          starterType === t
                            ? 'wf-keep-white bg-[#1fc3b3] text-white'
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
                          active ? 'ring-2 ring-[#1fc3b3]' : ''
                        }`}
                      >
                        <div className="absolute left-1.5 top-1.5 flex items-center gap-0.5">
                          <ItemSprite itemKey={sp.pokeball} className="h-3.5 w-3.5" />
                          {sp.item && <ItemSprite itemKey={sp.item} className="h-3.5 w-3.5" />}
                        </div>
                        {occupiedByOther ? (
                          <span className="wf-keep-white absolute right-1 top-1 rounded bg-[#1fc3b3] px-1 text-[10px] font-black text-white">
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
                          <span className="max-w-full truncate text-[10px] font-bold text-[#14998c] dark:text-[#5eead4]">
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
        )}

        {/* One-Shot 3-Ball Random Starter Preview: closing/Esc cancels cleanly without starting a run */}
        {embarkStep === 'pick_random' && selectedStarterMeta && (
          <InitialStarterModal
            pokedexVariant={effectiveGen.pokedexVariantKey}
            profileId={profile?.id}
            mode="embark_random"
            cancelLabel="取消返回"
            fallbackEmbarkLabel={`带「${selectedStarterMeta.zhName}」出发`}
            onClose={() => {
              setEmbarkStep(null);
            }}
            onFallbackEmbark={async () => {
              await executeStartRun();
            }}
            onClaim={async (choice: StarterBlindBoxOption, unchosenIds: string[]) => {
              await executeStartRun({ choice, unchosenIds });
            }}
          />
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
  const pendingContest = run.nodes.find(node => node.roomType === 'CATCHING_CONTEST' &&
    node.id === run.activeNodeId && !!run.catchingContestByNode?.[node.id]?.settledResult?.pendingBattle);
  const resumeContest = () => {
    if (!pendingContest) return;
    setPrizeGuard(false);
    closePrep();
    setEvoModalOpen(false);
    void handleEnterNode(pendingContest);
  };

  return (
    <div key="view-map" className="relative h-full">
      {launchError && (
        <div className="absolute inset-x-3 top-2 z-40">
          <NoticeBar tone="error" variant="floating" onDismiss={() => setLaunchError(null)}>
            {launchError}
          </NoticeBar>
        </div>
      )}
      {(battleSimToast || syncNotice) && (
        <div className="pointer-events-none absolute inset-x-3 top-2 z-30">
          <NoticeBar
            tone="warning"
            variant="floating"
            onDismiss={() => {
              setBattleSimToast(null);
              setSyncNotice(null);
            }}
          >
            {battleSimToast || syncNotice}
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
            捕捉大赛评委已计分，请先回大赛领奖再推进其他操作
          </NoticeBar>
        </div>
      )}
      <AdventurePathMap
        run={run}
        selectableNodeIds={selectableNodeIds}
        selectedNode={selectedNode}
        onSelectNode={setSelectedNode}
        onEnterNode={node => node.roomType === 'MINIBOSS'
          ? battleEntry.request(() => handleEnterNode(node))
          : handleEnterNode(node)}
        loading={loading}
        busyNodeAction={busyNodeAction}
        onUseFlask={pendingContest ? () => setPrizeGuard(true) : handleUseFlaskGlobal}
        onOpenPrep={() => profile && openPrep()}
        onOpenPrepForMon={(uid, tab) => profile && openPrep(uid, tab)}
        onQuickSetLead={(idx) => void handleQuickSetLead(idx)}
        readyEvoCount={readyEvoCount}
        progressSyncTarget={progressSyncTarget}
        laggingProgressCount={laggingProgressCount}
        onSyncProgressLevel={() => pendingContest ? setPrizeGuard(true) : void handleSyncPartyLevel('progress')}
        onOpenEvoModal={() => pendingContest ? setPrizeGuard(true) : setEvoModalOpen(true)}
        onRequestAbandon={() => setConfirmAbandon(true)}
        fallenNotice={fallenNotice}
        onDismissFallenNotice={() => setFallenNotice([])}
      />

      {pendingContest && prizeGuard && (
        <WfModal variant="dialog" title={progressUi.continuePrize} onClose={() => setPrizeGuard(false)}>
          <p className="p-3 text-sm">{progressUi.prizeGuard}</p>
          <div className="flex gap-2 p-3">
            <button type="button" className="wf-btn wf-btn-slate min-h-11" onClick={() => setPrizeGuard(false)}>
              {progressUi.cancel}
            </button>
            <button type="button" className="wf-btn wf-btn-cyan min-h-11 flex-1" onClick={resumeContest}>
              {progressUi.continuePrize}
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
              清空 {stageLabel} 进度并放弃本局战败结算（金币 / 建材 / 树果成熟；已解锁图鉴与成就保留）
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

      {prepDrawerOpen && profile && (
        <PartyPrepDrawer
          profileId={profile.id}
          run={run}
          initialMonUid={prepTarget?.monUid}
          initialTab={prepTarget?.tab}
          onRunUpdated={updateParty}
          onUseFlask={handleUseFlaskGlobal}
          flaskBusy={busyNodeAction}
          onClose={closePrep}
          onResumeContest={pendingContest ? resumeContest : undefined}
        />
      )}
      {evoModalOpen && profile && (
        <PartyEvolutionModal
          profileId={profile.id}
          run={run}
          onRunUpdated={updateParty}
          onJumpToMoves={(uid) => openPrep(uid, 'moves')}
          onClose={() => setEvoModalOpen(false)}
        />
      )}
    </div>
  );
}
