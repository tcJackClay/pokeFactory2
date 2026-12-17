import { useEffect, useMemo, useState } from 'react';
import {
  createRogueMon,
  evolveRogueMon,
  getDexSpeciesById,
  getMonPendingEvoIds,
  getMoveLearnPreview,
  learnOrReplaceMove,
  type StarterBlindBoxOption,
} from '@rogue/battle-adapter';
import {
  BERRY_MAX_PENDING_ROUNDS,
  CAMPAIGNS_CATALOG,
  CHARMS_CATALOG,
  CURSES_CATALOG,
  FRONTIER_PEDESTALS_CATALOG,
  getBountyMultiplier,
  getCampaignById,
  getHeldItemZh,
  getMaxFlaskCharges,
  getMaxPartySize,
  getMaxStartCharms,
  getMaxStartPartners,
  getUnlockedGimmicks,
  hasHubUpgrade,
  HUB_UPGRADES_CATALOG,
  isCampaignsUnlocked,
  isDoublesUnlocked,
  isHardDifficultyUnlocked,
  isHealingFlaskUnlocked,
  isLabDexRulesUnlocked,
  isTownDistrictUnlocked,
  pickStageHeldItem,
} from '@rogue/core';
import {
  getAbilityZh,
  getCategoryZh,
  getMoveZh,
  getNatureZh,
  getPokedexVariantByKey,
  getSpeciesZh,
  getTypeZh,
  POKEDEX_VARIANTS,
} from '@rogue/assets';
import type {
  AchievementUnlockNotice,
  AdventureNode,
  BattleGimmickId,
  DifficultyPreset,
  EnterNodeResponse,
  FallenMonRecord,
  NodeEventOption,
  PlayerProfile,
  RogueMonInstance,
  RunLaunchConfig,
  RunState,
} from '@rogue/shared';
import {
  ChevronRight,
  Coins,
  Crown,
  Dices,
  Droplets,
  Hammer,
  Lock,
  PhoneCall,
  Play,
  Repeat2,
  Shield,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Swords,
  X,
} from 'lucide-react';
import { AdventurePathMap } from '../components/AdventurePathMap';
import { BattleArena, type BattleFinishPayload } from '../components/BattleArena';
import { GimmickIcon, ItemUsageIcon } from '../components/BattleIcons';
import { resolveBattleBiome } from '../components/battleStageThemes';
import { CatchingContestView } from '../components/CatchingContestView';
import { HideoutRaidView } from '../components/HideoutRaidView';
import { HoneyTreeView } from '../components/HoneyTreeView';
import { InitialStarterModal } from '../components/InitialStarterModal';
import { ItemSprite } from '../components/ItemSprite';
import { PartnerCultivationSheet, type CultivationTab } from '../components/PartnerCultivationSheet';
import { PartyMonCard } from '../components/PartyMonCard';
import { PartyPrepDrawer, type PrepTab } from '../components/PartyPrepDrawer';
import { PokemonSprite } from '../components/PokemonSprite';
import { ReststopServicesModal } from '../components/ReststopServicesModal';
import { RouteExploreView } from '../components/RouteExploreView';
import { TrainerAvatar } from '../components/TrainerAvatar';
import { TypeBadge } from '../components/TypeBadge';
import { WfBanner, WfSegment } from '../components/WfUi';
import type { TopBarMeta } from '../layouts/MobileViewportShell';
import { battleAudio } from '../utils/battleAudio';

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
  { id: 'HARD', label: '困难' },
  { id: 'BRUTAL', label: '残酷' },
];

interface AdventureMapPageProps {
  profile: PlayerProfile | null;
  profileHydrated?: boolean;
  ensureProfile: () => Promise<PlayerProfile | null>;
  onProfileUpdated: (profile: PlayerProfile) => void;
  onAchievementsUnlocked: (notices: AchievementUnlockNotice[]) => void;
  onTopBarStatusChange?: (region: string, balls: number, meta?: TopBarMeta) => void;
  launchConfig: RunLaunchConfig;
  onLaunchConfigChange?: (next: RunLaunchConfig) => void;
  onGoTown: () => void;
}

export function AdventureMapPage({
  profile,
  profileHydrated = true,
  ensureProfile,
  onProfileUpdated,
  onAchievementsUnlocked,
  onTopBarStatusChange,
  launchConfig,
  onLaunchConfigChange,
  onGoTown,
}: AdventureMapPageProps) {
  const [run, setRun] = useState<RunState | null>(null);
  const [selectableNodeIds, setSelectableNodeIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [rulesDrawerOpen, setRulesDrawerOpen] = useState(false);
  const [rulesDexQuery, setRulesDexQuery] = useState('');
  const [rulesFocusTip, setRulesFocusTip] = useState<string | null>(null);
  const [cultivatingMon, setCultivatingMon] = useState<{ uid: string; tab?: CultivationTab } | null>(null);
  const [berryHarvesting, setBerryHarvesting] = useState(false);
  const [berryHarvestNotice, setBerryHarvestNotice] = useState<string | null>(null);

  // Departure Gate local picker state
  const [starterId, setStarterId] = useState('');
  const [daycarePartnerId, setDaycarePartnerId] = useState<string>('');
  const [pickerTargetSlot, setPickerTargetSlot] = useState<'starter' | 'partner'>('starter');
  const [launchError, setLaunchError] = useState<string | null>(null);
  const [starterQuery, setStarterQuery] = useState('');
  const [starterType, setStarterType] = useState('ALL');
  const [starterPickerOpen, setStarterPickerOpen] = useState(false);
  const [safariZoneTab, setSafariZoneTab] = useState<'regular' | 'legends'>('regular');
  const [firstAdoptOpen, setFirstAdoptOpen] = useState(false);
  const [embarkStep, setEmbarkStep] = useState<'ask_random' | 'pick_random' | null>(null);
  const [reststopServicesOpen, setReststopServicesOpen] = useState(false);
  const [evolvingKey, setEvolvingKey] = useState<string | null>(null);
  const [learningKey, setLearningKey] = useState<string | null>(null);
  const [reststopTodoModal, setReststopTodoModal] = useState<'evo' | 'moves' | null>(null);
  const [reststopRandomanOpen, setReststopRandomanOpen] = useState(false);
  const [reststopRandomanBusy, setReststopRandomanBusy] = useState(false);
  const [encounterConfirmed, setEncounterConfirmed] = useState(false);
  const [battleSimWager, setBattleSimWager] = useState<'money' | 'held_item' | 'iv_boost'>('held_item');
  const [pendingLabAdopt, setPendingLabAdopt] = useState<RogueMonInstance | null>(null);
  const [gameshowRoundIdx, setGameshowRoundIdx] = useState(0);
  const [gameshowWonMoney, setGameshowWonMoney] = useState(0);
  const [gameshowDecision, setGameshowDecision] = useState<'playing' | 'won_round' | 'lost'>('playing');
  const [busyNodeAction, setBusyNodeAction] = useState(false);
  const [fallenNotice, setFallenNotice] = useState<FallenMonRecord[]>([]);
  const [labSwapUid, setLabSwapUid] = useState<string | null>(null);

  // Map & Active Node state
  const [selectedNode, setSelectedNode] = useState<AdventureNode | null>(null);
  const [activeNodeData, setActiveNodeData] = useState<EnterNodeResponse | null>(null);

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
    if (!profile || !run || fromIndex <= 0 || busyNodeAction) return;
    const mon = run.party[fromIndex];
    if (!mon || mon.currentHp <= 0) return;
    setBusyNodeAction(true);
    try {
      const res = await fetch(`/api/runs/${profile.id}/reorder-party`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fromIndex, toIndex: 0 }),
      });
      const data = (await res.json()) as { run?: RunState };
      if (res.ok && data.run) {
        battleAudio.playHeal();
        setRun(data.run);
      }
    } finally {
      setBusyNodeAction(false);
    }
  };
  const [daycareTargetUid, setDaycareTargetUid] = useState<string>('');
  const [quizFeedback, setQuizFeedback] = useState<string | null>(null);

  // Load existing cloud run on profile change (reset stale run/node state first!)
  useEffect(() => {
    setRun(null);
    setSelectableNodeIds([]);
    setActiveNodeData(null);
    setSelectedNode(null);
    closePrep();
    setEmbarkStep(null);
    if (!profile) return;
    let cancelled = false;
    fetch(`/api/runs/current/${profile.id}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled && data?.run) {
          setRun(data.run as RunState);
          setSelectableNodeIds((data.selectableNodeIds as string[]) ?? []);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [profile?.id]);

  const starterPool = useMemo(() => {
    const shinySet = new Set(profile?.shinySafariSpeciesIds ?? []);
    const pcMons = profile?.safariMons ?? [];
    const monBySpecies = new Map(pcMons.map((m) => [m.speciesId, m]));
    const orderedIds: string[] = [];
    const existing = new Set<string>();

    // Authentic Emerald Rogue PC Box: ONLY starter + individuals caught in Safari Zone (legacy fallback if safariMons empty)
    const sourceIds =
      pcMons.length > 0 ? pcMons.map((m) => m.speciesId) : (profile?.safariSpeciesIds ?? []);
    for (const sp of sourceIds) {
      if (!existing.has(sp)) {
        existing.add(sp);
        orderedIds.push(sp);
      }
    }

    return orderedIds.map((id) => {
      const dex = getDexSpeciesById(id);
      const rec = monBySpecies.get(id);
      const ivTotal = rec
        ? rec.ivs.hp + rec.ivs.atk + rec.ivs.def + rec.ivs.spa + rec.ivs.spd + rec.ivs.spe
        : null;
      return {
        id,
        uid: rec?.uid,
        dexNum: dex?.num ?? rec?.dexNum ?? 0,
        zhName: getSpeciesZh(id, dex?.name ?? id),
        types: dex?.types ? [...dex.types] : [],
        bst: dex?.bst ?? 0,
        shiny: Boolean(rec?.shiny || shinySet.has(id)),
        nature: rec?.nature,
        ability: rec?.ability,
        item: rec?.item,
        customMoveIds: rec?.customMoveIds,
        ivTotal,
        pokeball: rec?.pokeball ?? 'poke-ball',
        isLegendary: Boolean(rec?.isLegendary),
        fromSafari: true,
      };
    });
  }, [profile?.safariSpeciesIds, profile?.safariMons, profile?.shinySafariSpeciesIds]);

  useEffect(() => {
    if (
      profile?.preferredStarterSpeciesId &&
      starterPool.some((s) => s.id === profile.preferredStarterSpeciesId)
    ) {
      setStarterId(profile.preferredStarterSpeciesId);
    } else if (starterPool.length > 0) {
      setStarterId((prev) => (starterPool.some((s) => s.id === prev) ? prev : starterPool[0].id));
    } else {
      setStarterId('');
    }
  }, [starterPool, profile?.preferredStarterSpeciesId]);

  useEffect(() => {
    if (profile?.preferredDaycarePartnerId !== undefined) {
      setDaycarePartnerId(profile.preferredDaycarePartnerId ?? '');
    }
  }, [profile?.preferredDaycarePartnerId]);

  const handleSelectOwnedSlot = async (role: 'starter' | 'partner', speciesId: string) => {
    setLaunchError(null);
    if (role === 'starter') {
      setStarterId(speciesId);
      if (daycarePartnerId === speciesId) {
        setDaycarePartnerId('');
      }
    } else {
      setDaycarePartnerId(speciesId);
    }
    if (!profile) return;
    try {
      const res = await fetch(`/api/profile/${profile.id}/pc-select`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role, speciesId }),
      });
      if (res.ok) {
        const data = (await res.json()) as { profile?: PlayerProfile };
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
    const ownedStarterId = starterPool.some((s) => s.id === starterId)
      ? starterId
      : starterPool[0]?.id ?? '';
    const resolvedStarterId = randomOpt ? randomOpt.choice.speciesId : ownedStarterId;

    if (!resolvedStarterId) {
      setEmbarkStep(null);
      setFirstAdoptOpen(true);
      return;
    }

    setLoading(true);
    setLaunchError(null);
    try {
      const activeProfile = profile ?? (await ensureProfile());
      if (!activeProfile) return;

      const allowSecond =
        !randomOpt &&
        (launchConfig.battleFormat === 'DOUBLES' ||
          getMaxStartPartners(activeProfile.townDistricts, activeProfile.hubUpgrades) >= 2);
      const resolvedPartnerId =
        allowSecond &&
        daycarePartnerId &&
        daycarePartnerId !== resolvedStarterId &&
        starterPool.some((s) => s.id === daycarePartnerId)
          ? daycarePartnerId
          : undefined;

      const res = await fetch('/api/runs/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profileId: activeProfile.id,
          starterSpeciesId: resolvedStarterId,
          daycarePartnerSpeciesId: resolvedPartnerId,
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
          healingFlaskMode: Boolean(launchConfig.healingFlaskMode),
          seed: launchConfig.seed.trim() || undefined,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          run: RunState;
          profile?: PlayerProfile;
          selectableNodeIds: string[];
        };
        setRun(data.run);
        if (data.profile) onProfileUpdated(data.profile);
        setSelectableNodeIds(data.selectableNodeIds);
        setSelectedNode(null);
        setActiveNodeData(null);
        setEmbarkStep(null);
      } else {
        const err = (await res.json().catch(() => null)) as { error?: string } | null;
        setLaunchError(err?.error ?? '出发失败，请检查搭档配置');
        setEmbarkStep(null);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleQuickHarvestBerries = async () => {
    if (berryHarvesting || !profile || (profile.pendingBerryHarvest ?? 0) <= 0) return;
    setBerryHarvesting(true);
    try {
      const res = await fetch(`/api/profile/${profile.id}/berry-harvest`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        harvested?: number;
        profile?: PlayerProfile;
      };
      if (res.ok && data.profile) {
        battleAudio.playCaptureSuccess();
        onProfileUpdated(data.profile);
        setBerryHarvestNotice(`已收获 +${data.harvested ?? 0} 颗树果入仓`);
        window.setTimeout(() => setBerryHarvestNotice(null), 2600);
      }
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
    if (!profile) return;
    const res = await fetch(`/api/runs/${profile.id}/abandon`, { method: 'POST' });
    const data = await res.json().catch(() => null);
    if (res.ok && data?.profile) {
      onProfileUpdated(data.profile);
    }
    setRun(null);
    setSelectableNodeIds([]);
    setSelectedNode(null);
    setActiveNodeData(null);
  };

  const handleStartVictoryLap = async () => {
    if (!profile) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/runs/${profile.id}/victory-lap`, { method: 'POST' });
      if (res.ok) {
        const data = (await res.json()) as { run: RunState; selectableNodeIds: string[] };
        battleAudio.playCaptureSuccess();
        setRun(data.run);
        setSelectableNodeIds(data.selectableNodeIds);
        setSelectedNode(null);
        setActiveNodeData(null);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleEnterNode = async (node: AdventureNode) => {
    if (!profile || !run) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/runs/${profile.id}/enter-node`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nodeId: node.id }),
      });
      if (res.ok) {
        const data = (await res.json()) as EnterNodeResponse;
        if (data.updatedRun) {
          setRun(data.updatedRun);
        }
        // Safe PASS shortcut node completes immediately on the map without opening a sub-view
        if (data.passCompleted) {
          if (data.selectableNodeIds) {
            setSelectableNodeIds(data.selectableNodeIds);
          }
          setSelectedNode(null);
          return;
        }
        setActiveNodeData(data);
        setSelectedNode(null);
        setEncounterConfirmed(false);
        setBattleSimWager('held_item');
        setPendingLabAdopt(null);
        setReststopRandomanOpen(false);
        setGameshowRoundIdx(0);
        setGameshowWonMoney(0);
        setGameshowDecision('playing');
      }
    } finally {
      setLoading(false);
    }
  };

  const submitNodeCompletion = async (payload: {
    nodeId: string;
    outcome: 'WIN' | 'LOSE' | 'CAUGHT' | 'FLED' | 'EVENT_DONE';
    party: RunState['party'];
    bag: RunState['bag'];
    moneyDelta: number;
    caughtMon?: RunState['party'][number] | null;
    faintedInBattle?: number;
    grantCharmId?: string;
    grantCurseId?: string;
    battleSimWager?: 'money' | 'held_item' | 'iv_boost';
    contestWonPrize?: boolean;
  }) => {
    if (!profile || busyNodeAction) return;
    setBusyNodeAction(true);
    try {
      const res = await fetch(`/api/runs/${profile.id}/complete-node`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          run: RunState;
          profile: PlayerProfile;
          selectableNodeIds: string[];
          newlyUnlocked: AchievementUnlockNotice[];
          releasedMons?: FallenMonRecord[];
        };
        setRun(data.run);
        setSelectableNodeIds(data.selectableNodeIds);
        setActiveNodeData(null);
        setLabSwapUid(null);
        setPendingLabAdopt(null);
        setEncounterConfirmed(false);
        if (data.releasedMons && data.releasedMons.length > 0) {
          setFallenNotice(data.releasedMons);
        }
        onProfileUpdated(data.profile);
        if (data.newlyUnlocked?.length > 0) {
          onAchievementsUnlocked(data.newlyUnlocked);
        }
      } else {
        const err = (await res.json().catch(() => null)) as { error?: string } | null;
        setLaunchError(err?.error ?? '结算节点失败，请重试');
      }
    } finally {
      setBusyNodeAction(false);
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
    claimedItemId?: string;
    clearedTrainerId?: string;
    claimedEventId?: string;
    progress?: import('@rogue/shared').RouteNodeProgress;
  }): Promise<FallenMonRecord[]> => {
    if (!profile || !activeNodeData) return [];
    const res = await fetch(`/api/runs/${profile.id}/sync-route-step`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nodeId: activeNodeData.node.id,
        ...payload,
      }),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      run: RunState;
      profile: PlayerProfile;
      newlyUnlocked?: AchievementUnlockNotice[];
      releasedMons?: FallenMonRecord[];
    };
    setRun(data.run);
    onProfileUpdated(data.profile);
    if (data.newlyUnlocked && data.newlyUnlocked.length > 0) {
      onAchievementsUnlocked(data.newlyUnlocked);
    }
    if (data.run.status !== 'ACTIVE') {
      setActiveNodeData(null);
    }
    return data.releasedMons ?? [];
  };

  const handleAdoptLabMon = async (offer: RogueMonInstance, overrideSwapUid?: string) => {
    if (!run || !activeNodeData) return;
    const maxParty = getMaxPartySize(run.activeCurses);
    const nextParty = structuredClone(run.party);
    const swapTarget = overrideSwapUid ?? labSwapUid;
    if (nextParty.length < maxParty) {
      nextParty.push(offer);
    } else if (swapTarget) {
      const idx = nextParty.findIndex((m) => m.uid === swapTarget);
      if (idx >= 0) nextParty[idx] = offer;
      else return;
    } else {
      setPendingLabAdopt(offer);
      return;
    }
    battleAudio.playCaptureSuccess();
    await submitNodeCompletion({
      nodeId: activeNodeData.node.id,
      outcome: 'EVENT_DONE',
      party: nextParty,
      bag: run.bag,
      moneyDelta: 0,
    });
  };

  const handleUseFlaskGlobal = async () => {
    if (!profile || !run || busyNodeAction) return;
    setBusyNodeAction(true);
    try {
      const res = await fetch(`/api/runs/${profile.id}/use-flask`, { method: 'POST' });
      const data = (await res.json()) as { ok?: boolean; run?: RunState };
      if (res.ok && data.run) {
        battleAudio.playHeal();
        setRun(data.run);
      }
    } finally {
      setBusyNodeAction(false);
    }
  };

  const handleBossPaidHeal = async () => {
    if (!profile || !run || busyNodeAction || run.money < 500) return;
    setBusyNodeAction(true);
    try {
      const res = await fetch(`/api/runs/${profile.id}/boss-prep-heal`, { method: 'POST' });
      const data = (await res.json()) as { ok?: boolean; run?: RunState };
      if (res.ok && data.run) {
        battleAudio.playHeal();
        setRun(data.run);
      }
    } finally {
      setBusyNodeAction(false);
    }
  };

  const handleBuySignIntel = async (target: 'lead' | 'ace') => {
    if (!profile || !activeNodeData?.signScout || busyNodeAction) return;
    setBusyNodeAction(true);
    try {
      const res = await fetch(`/api/runs/${profile.id}/sign-buy-intel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target }),
      });
      const data = (await res.json()) as { ok?: boolean; run?: RunState };
      if (res.ok && data.run) {
        battleAudio.playCaptureSuccess();
        setRun(data.run);
        setActiveNodeData((prev) =>
          prev?.signScout
            ? {
                ...prev,
                signScout: {
                  ...prev.signScout,
                  revealedLead: target === 'lead' ? true : prev.signScout.revealedLead,
                  revealedAce: target === 'ace' ? true : prev.signScout.revealedAce,
                },
              }
            : prev
        );
      }
    } finally {
      setBusyNodeAction(false);
    }
  };

  const handleReststopRandomanTrade = async (giveMonUid?: string, fullPartySwap = false) => {
    if (!profile || !activeNodeData?.reststopRandoman || reststopRandomanBusy) return;
    setReststopRandomanBusy(true);
    try {
      const res = await fetch(`/api/runs/${profile.id}/reststop-randoman-trade`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nodeId: activeNodeData.node.id,
          giveMonUid,
          fullPartySwap,
          offerMon: activeNodeData.reststopRandoman.offerMon,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; run?: RunState };
      if (res.ok && data.run) {
        battleAudio.playCaptureSuccess();
        setRun(data.run);
        setActiveNodeData((prev) => (prev ? { ...prev, reststopRandoman: undefined } : prev));
        setReststopRandomanOpen(false);
      }
    } finally {
      setReststopRandomanBusy(false);
    }
  };

  const handleBattleFinish = async (result: BattleFinishPayload) => {
    if (!activeNodeData) return;
    await submitNodeCompletion({
      nodeId: activeNodeData.node.id,
      outcome: result.outcome,
      party: result.syncedParty,
      bag: result.bag,
      moneyDelta: result.moneyReward,
      caughtMon: result.caughtMon,
      faintedInBattle: result.faintedInBattle,
      battleSimWager: activeNodeData.node.roomType === 'BATTLE_SIM' ? battleSimWager : undefined,
    });
  };

  const handleShopBuy = async (itemId: string) => {
    if (!profile || !activeNodeData || busyNodeAction) return;
    setBusyNodeAction(true);
    try {
      const res = await fetch(`/api/runs/${profile.id}/shop-buy`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          itemId,
          quantity: 1,
          nodeId: activeNodeData.node.id,
          targetMonUid: daycareTargetUid || run?.party[0]?.uid,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { run: RunState };
        battleAudio.playHeal();
        setRun(data.run);
      } else {
        const err = (await res.json().catch(() => null)) as { error?: string } | null;
        if (err?.error) setLaunchError(err.error);
      }
    } finally {
      setBusyNodeAction(false);
    }
  };

  const handleEvolveInReststop = async (uid: string, targetSpeciesId: string) => {
    if (!run) return;
    const key = `${uid}-${targetSpeciesId}`;
    setEvolvingKey(key);
    try {
      if (profile) {
        const res = await fetch(`/api/runs/${profile.id}/evolve`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ monUid: uid, targetSpeciesId }),
        });
        if (res.ok) {
          const data = (await res.json()) as { run: RunState };
          battleAudio.playCaptureSuccess();
          setRun(data.run);
          return;
        }
        const err = (await res.json().catch(() => null)) as { error?: string } | null;
        setLaunchError(err?.error ?? '当前不满足进化条件');
        return;
      }
    } finally {
      setEvolvingKey(null);
    }
  };

  const handleLearnMoveInReststop = async (
    uid: string,
    moveId: string,
    replaceSlotIndex: number | 'skip'
  ) => {
    if (!run) return;
    const key = `${uid}-${moveId}`;
    setLearningKey(key);
    try {
      if (profile) {
        const res = await fetch(`/api/runs/${profile.id}/learn-move`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ monUid: uid, moveId, replaceSlotIndex }),
        });
        if (res.ok) {
          const data = (await res.json()) as { run: RunState };
          if (replaceSlotIndex !== 'skip') battleAudio.playHeal();
          setRun(data.run);
          return;
        }
      }
      const clonedParty = structuredClone(run.party);
      const mon = clonedParty.find((m) => m.uid === uid);
      if (mon && learnOrReplaceMove(mon, moveId, replaceSlotIndex)) {
        if (replaceSlotIndex !== 'skip') battleAudio.playHeal();
        setRun({ ...run, party: clonedParty });
      }
    } finally {
      setLearningKey(null);
    }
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
    });
  };

  // 0. Active Route Exploration Hub (Multi-Wild + Route Trainers + Ground Loot + Berry + Randoman)
  if (run && activeNodeData?.routeExplore) {
    return (
      <div key="view-route" className="relative h-full">
        <RouteExploreView
          profileId={profile?.id ?? ''}
          run={run}
          nodeId={activeNodeData.node.id}
          routeData={activeNodeData.routeExplore}
          caughtSpeciesIds={profile?.safariSpeciesIds}
          onRunUpdated={setRun}
          onSyncSubStep={handleSyncRouteStep}
          onOpenPrep={() => openPrep()}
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
            onRunUpdated={setRun}
            onUseFlask={handleUseFlaskGlobal}
            flaskBusy={busyNodeAction}
            onClose={closePrep}
          />
        )}
      </div>
    );
  }

  // 0b. Active Hideout Raid (Grunt -> Supply Box -> Team Boss)
  if (run && activeNodeData?.hideoutRaid) {
    return (
      <div key="view-hideout" className="relative h-full">
        <HideoutRaidView
          run={run}
          nodeId={activeNodeData.node.id}
          raidData={activeNodeData.hideoutRaid}
          onSyncSubStep={handleSyncRouteStep}
          onOpenPrep={() => openPrep()}
          onFinishBoss={handleBattleFinish}
        />
        {prepDrawerOpen && profile && (
          <PartyPrepDrawer
            profileId={profile.id}
            run={run}
            initialMonUid={prepTarget?.monUid}
            initialTab={prepTarget?.tab}
            onRunUpdated={setRun}
            onUseFlask={handleUseFlaskGlobal}
            flaskBusy={busyNodeAction}
            onClose={closePrep}
          />
        )}
      </div>
    );
  }

  // 0c. Active Catching Contest (3 Contest Balls + Scoring Judge)
  if (run && activeNodeData?.catchingContest) {
    return (
      <CatchingContestView
        key="view-contest"
        run={run}
        contestData={activeNodeData.catchingContest}
        onFinishContest={(payload) =>
          submitNodeCompletion({
            nodeId: activeNodeData.node.id,
            ...payload,
          })
        }
      />
    );
  }

  // 0d. Active Honey Tree View (Attracted Wild Mon + Pokéblock Bait)
  if (run && activeNodeData?.honeyTree) {
    return (
      <div key="view-honey" className="relative h-full">
        <HoneyTreeView
          profileId={profile?.id ?? ''}
          run={run}
          nodeId={activeNodeData.node.id}
          honeyTree={activeNodeData.honeyTree}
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
        {prepDrawerOpen && profile && (
          <PartyPrepDrawer
            profileId={profile.id}
            run={run}
            initialMonUid={prepTarget?.monUid}
            initialTab={prepTarget?.tab}
            onRunUpdated={setRun}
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
      (m) => m.currentHp < m.maxHp || Boolean(m.status) || m.moves.some((mv) => mv.pp < mv.maxPp)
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

            {/* Prep Actions: Flask (if enabled) / Paid Heal / Party Prep */}
            <div className={`grid gap-2 ${run.healingFlaskEnabled ? 'grid-cols-3' : 'grid-cols-2'}`}>
              {run.healingFlaskEnabled && (
                <button
                  type="button"
                  disabled={busyNodeAction || flaskCharges <= 0 || !needsHeal}
                  onClick={handleUseFlaskGlobal}
                  className="wf-btn wf-btn-cyan h-12 flex-col gap-0.5 text-[11px]"
                >
                  <Droplets className="h-4 w-4" />
                  <span>水壶 {flaskCharges}/{flaskMax}</span>
                </button>
              )}
              <button
                type="button"
                disabled={busyNodeAction || !needsHeal || run.money < 500}
                onClick={handleBossPaidHeal}
                className="wf-btn wf-btn-emerald h-12 flex-col gap-0.5 text-[11px]"
              >
                <Coins className="h-4 w-4" />
                <span>满血 ₽500</span>
              </button>
              <button
                type="button"
                onClick={() => openPrep()}
                className="wf-btn wf-btn-slate h-12 flex-col gap-0.5 text-[11px]"
              >
                <Shield className="h-4 w-4 text-[#e0760c]" />
                <span>整备</span>
              </button>
            </div>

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
                        <span className="font-sans font-bold text-emerald-600">★ 首发·整备</span>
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
            onClick={() => setEncounterConfirmed(true)}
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
              onRunUpdated={setRun}
              onUseFlask={handleUseFlaskGlobal}
              flaskBusy={busyNodeAction}
              onClose={closePrep}
            />
          )}
        </div>
      );
    }

    // 1b. BATTLE_SIM Pre-Battle 3-Way Wager Card
    if (rType === 'BATTLE_SIM' && !encounterConfirmed) {
      const wagers: Array<{ id: 'money' | 'held_item' | 'iv_boost'; title: string; reward: string; itemKey: string }> = [
        { id: 'held_item', title: '携带物', reward: '战术携带物 ×1 + ₽400', itemKey: 'leftovers' },
        { id: 'money', title: '赏金', reward: '₽1,200', itemKey: 'amulet-coin' },
        { id: 'iv_boost', title: '特训', reward: '2 项个体 31 + ₽300', itemKey: 'bottle-cap' },
      ];
      return (
        <div key="view-sim-foyer" className="flex h-full flex-col justify-between gap-3 p-3 text-[var(--wf-ink)]">
          <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto">
            <div className="wf-panel flex items-center justify-between gap-2 p-3.5">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="wf-keep-white rounded-full bg-[#ff9421] px-2 py-0.5 text-[10px] font-black text-white">
                    3v3 租借战
                  </span>
                  <span className="text-[11px] font-bold text-[var(--wf-ink-muted)]">零风险</span>
                </div>
                <h2 className="mt-1 truncate text-base font-black text-[var(--wf-ink)]">{enc.enemyName}</h2>
              </div>
              <Swords className="h-6 w-6 shrink-0 text-[#ff9421]" />
            </div>
            <div className="flex flex-col gap-2">
              {wagers.map((w) => {
                const active = battleSimWager === w.id;
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => setBattleSimWager(w.id)}
                    className={`wf-panel flex items-center gap-3 p-3 text-left transition active:scale-[0.99] ${
                      active ? '!border-[#ff9421] ring-2 ring-[#ff9421]/30' : ''
                    }`}
                  >
                    <ItemSprite itemKey={w.itemKey} alt={w.title} className="h-8 w-8 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-black text-[var(--wf-ink)]">{w.title}</div>
                      <div className="font-pixel-num text-xs font-bold text-[#e0760c]">{w.reward}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() =>
                submitNodeCompletion({
                  nodeId: activeNodeData.node.id,
                  outcome: 'EVENT_DONE',
                  party: run.party,
                  bag: run.bag,
                  moneyDelta: 0,
                })
              }
              className="wf-btn wf-btn-slate h-11 text-xs"
            >
              离开
            </button>
            <button
              type="button"
              onClick={() => setEncounterConfirmed(true)}
              className="wf-btn wf-btn-gold h-11 text-xs"
            >
              开始模拟战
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
                  <h2 className="mt-1 text-lg font-black text-[var(--wf-ink)]">
                    {leadEnemy.shiny ? '★ ' : ''}
                    {getSpeciesZh(leadEnemy.speciesId, leadEnemy.name)}
                    <span className="font-pixel-num ml-1.5 text-sm text-[#e0760c]">Lv.{leadEnemy.level}</span>
                  </h2>
                  <div className="mt-1.5 flex flex-wrap justify-center gap-1">
                    {(leadDex?.types ?? []).map((t) => (
                      <TypeBadge key={t} type={t} size="xs" />
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className={`grid gap-2 ${run.healingFlaskEnabled ? 'grid-cols-2' : 'grid-cols-1'}`}>
              {run.healingFlaskEnabled && (
                <button
                  type="button"
                  disabled={busyNodeAction || flaskCharges <= 0 || !needsHeal}
                  onClick={handleUseFlaskGlobal}
                  className="wf-btn wf-btn-cyan h-10 gap-1.5 text-xs"
                >
                  <Droplets className="h-4 w-4" />
                  <span>水壶 {flaskCharges}/{flaskMax}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => openPrep()}
                className="wf-btn wf-btn-slate h-10 gap-1.5 text-xs"
              >
                <Shield className="h-4 w-4 text-[#14998c]" />
                <span>整备</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() =>
                submitNodeCompletion({
                  nodeId: activeNodeData.node.id,
                  outcome: 'EVENT_DONE',
                  party: run.party,
                  bag: run.bag,
                  moneyDelta: 0,
                })
              }
              className="wf-btn wf-btn-slate h-11 text-xs"
            >
              绕行
            </button>
            <button
              type="button"
              onClick={() => setEncounterConfirmed(true)}
              className={`wf-btn h-11 text-xs ${isLegend ? 'wf-btn-gold' : 'wf-btn-cyan'}`}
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
              onRunUpdated={setRun}
              onUseFlask={handleUseFlaskGlobal}
              flaskBusy={busyNodeAction}
              onClose={closePrep}
            />
          )}
        </div>
      );
    }

    return (
      <BattleArena
        key={`view-battle-${activeNodeData.node.id}`}
        roomType={activeNodeData.node.roomType}
        initialParty={enc.rentalParty ?? run.party}
        enemyTeam={enc.enemyTeam}
        initialBag={run.bag}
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
          isKeyBattle: enc.kind === 'BOSS' || activeNodeData.node.roomType === 'MINIBOSS',
          wildCaptureBonusMult: run.wildCaptureBonusMult,
          battleSeed: `${run.seed}-${activeNodeData.node.id}`,
          expAll: run.configLab?.expAll ?? true,
        }}
        onFinish={handleBattleFinish}
      />
    );
  }

  // 2. Active Reststop Shop View
  if (run && activeNodeData?.shopItems) {
    const everstoneBlocked = Boolean(run.activeCurses?.includes('curse_everstone'));
    const pendingEvos = everstoneBlocked
      ? []
      : run.party
          .filter((m) => m.currentHp > 0)
          .map((m) => ({ mon: m, targets: getMonPendingEvoIds(m) }))
          .filter((x) => x.targets.length > 0);
    const pendingMoves = run.party
      .map((m) => {
        const nextMoveId = m.pendingLearnMoves?.[0];
        const preview = nextMoveId ? getMoveLearnPreview(nextMoveId) : null;
        return preview ? { mon: m, preview } : null;
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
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
                  <span className="rounded-full bg-[#e6faf7] px-2 py-0.5 text-[10px] font-black text-[#128a7e]">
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
              {pendingEvos.length > 0 && (
                <button
                  type="button"
                  onClick={() => setReststopTodoModal('evo')}
                  className="wf-btn wf-btn-gold !rounded-lg gap-1 px-2.5 py-1 text-[11px]"
                >
                  <Sparkles className="h-3 w-3" />
                  进化 ({pendingEvos.length})
                </button>
              )}
              {pendingMoves.length > 0 && (
                <button
                  type="button"
                  onClick={() => setReststopTodoModal('moves')}
                  className="wf-btn wf-btn-cyan !rounded-lg px-2.5 py-1 text-[11px]"
                >
                  学招 ({pendingMoves.length})
                </button>
              )}
            </div>
          </div>

          {/* 1-Tap Free Heal CTA (if this Reststop includes Nurse) */}
          {freeHealItem && (
            <button
              type="button"
              onClick={() => handleShopBuy(freeHealItem.id)}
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
              const canAfford = run.money >= item.price;
              const spriteSlug =
                item.category === 'tm'
                  ? `tm-${(item.meta?.moveType ?? 'normal').toLowerCase()}`
                  : item.meta?.daycareAction === 'mint'
                    ? 'adamant-mint'
                    : item.itemKey;
              return (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2.5 py-2.5"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <ItemSprite itemKey={spriteSlug} alt={item.nameZh} className="h-7 w-7 shrink-0 object-contain" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-xs font-black text-[var(--wf-ink)]">{item.nameZh}</span>
                        {item.meta?.usageMode && (
                          <ItemUsageIcon mode={item.meta.usageMode} className="h-3.5 w-3.5" />
                        )}
                        {item.isRare && (
                          <span className="shrink-0 rounded bg-[#ff9421]/15 px-1.5 py-0.5 text-[9.5px] font-black text-[#e0760c]">
                            稀有
                          </span>
                        )}
                      </div>
                      <div className="line-clamp-2 text-[10px] font-medium leading-snug text-[var(--wf-ink-muted)]">{item.descZh}</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!canAfford}
                    onClick={() => handleShopBuy(item.id)}
                    className={`wf-btn font-pixel-num h-8 shrink-0 !rounded-lg px-3 text-xs ${
                      canAfford ? 'wf-btn-emerald' : 'wf-btn-slate'
                    }`}
                  >
                    ₽{item.price}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Sticky Bottom Leave Reststop CTA */}
        <div className="shrink-0 border-t-2 border-[var(--wf-border-panel)] bg-[var(--wf-bg-panel)] px-3.5 py-2.5">
          <button
            type="button"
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

        {/* On-Demand Evolution / Pending Move Modal */}
        {reststopTodoModal && (
          <div
            className="fixed inset-0 z-40 flex items-end justify-center bg-[#0f172a]/55 p-3 backdrop-blur-[2px] md:items-center"
            onClick={() => setReststopTodoModal(null)}
          >
            <div
              className="wf-panel w-full max-w-[410px] p-4 text-[var(--wf-ink)]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-[var(--wf-border-card)] pb-2.5">
                <span className="text-sm font-black">
                  {reststopTodoModal === 'evo' ? '可进化' : '待学招式'}
                </span>
                <button
                  type="button"
                  onClick={() => setReststopTodoModal(null)}
                  className="wf-btn wf-btn-slate !rounded-lg px-2.5 py-1 text-[11px]"
                >
                  关闭
                </button>
              </div>

              {reststopTodoModal === 'evo' && (
                <div className="mt-3 flex flex-col gap-2">
                  {pendingEvos.length === 0 ? (
                    <p className="py-3 text-center text-xs font-bold text-[var(--wf-ink-muted)]">已全部进化</p>
                  ) : (
                    pendingEvos.map(({ mon, targets }) => (
                      <div key={mon.uid} className="flex flex-wrap gap-1.5">
                        {targets.map((targetId) => {
                          const busy = evolvingKey === `${mon.uid}-${targetId}`;
                          return (
                            <button
                              key={`${mon.uid}-${targetId}`}
                              type="button"
                              disabled={Boolean(evolvingKey)}
                              onClick={() => handleEvolveInReststop(mon.uid, targetId)}
                              className="wf-btn wf-btn-gold h-10 flex-1 gap-1.5 px-3 text-xs"
                            >
                              <Sparkles className="h-4 w-4 shrink-0" />
                              <span>
                                {busy
                                  ? '进化中…'
                                  : `${getSpeciesZh(mon.speciesId, mon.name)} → ${getSpeciesZh(targetId, targetId)}`}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    ))
                  )}
                </div>
              )}

              {reststopTodoModal === 'moves' && (
                <div className="mt-3 flex flex-col gap-3">
                  {pendingMoves.length === 0 ? (
                    <p className="py-3 text-center text-xs font-bold text-[var(--wf-ink-muted)]">暂无待学招式</p>
                  ) : (
                    pendingMoves.map(({ mon, preview }) => {
                      const busy = learningKey === `${mon.uid}-${preview.id}`;
                      return (
                        <div key={`${mon.uid}-${preview.id}`} className="flex flex-col gap-2">
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="text-xs font-black text-[#0284c7]">
                              {getSpeciesZh(mon.speciesId, mon.name)} · {getMoveZh(preview.id, preview.name)}
                            </span>
                            <span className="rounded bg-[#e6faf7] px-1.5 py-0.5 text-[10px] font-black text-[#128a7e]">
                              {getTypeZh(preview.type)} · {getCategoryZh(preview.category)}{' '}
                              {preview.basePower > 0 ? preview.basePower : ''}
                            </span>
                          </div>
                          <div className="grid grid-cols-2 gap-1.5">
                            {mon.moves.map((oldMv, slotIdx) => (
                              <button
                                key={oldMv.id + slotIdx}
                                type="button"
                                disabled={busy}
                                onClick={() => handleLearnMoveInReststop(mon.uid, preview.id, slotIdx)}
                                className="flex items-center justify-between rounded-lg bg-[var(--wf-bg-card)] px-2.5 py-2 text-left text-[11px] text-[var(--wf-ink)] disabled:opacity-50"
                              >
                                <span className="truncate font-bold">
                                  替 {getMoveZh(oldMv.id, oldMv.name)}
                                </span>
                                <span className="shrink-0 text-[9px] font-bold text-[var(--wf-ink-muted)]">
                                  {getTypeZh(oldMv.type)}
                                </span>
                              </button>
                            ))}
                          </div>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleLearnMoveInReststop(mon.uid, preview.id, 'skip')}
                            className="wf-btn wf-btn-slate h-8 text-[11px]"
                          >
                            放弃
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {prepDrawerOpen && profile && (
          <PartyPrepDrawer
            profileId={profile.id}
            run={run}
            initialMonUid={prepTarget?.monUid}
            initialTab={prepTarget?.tab}
            onRunUpdated={setRun}
            onUseFlask={handleUseFlaskGlobal}
            flaskBusy={busyNodeAction}
            onClose={closePrep}
          />
        )}
        {reststopServicesOpen && profile && (
          <ReststopServicesModal
            profile={profile}
            run={run}
            nodeId={activeNodeData.node.id}
            reststopSubType={restSubType}
            allowPhone={allowDaycarePhone}
            onRunUpdated={setRun}
            onClose={() => setReststopServicesOpen(false)}
          />
        )}
        {reststopRandomanOpen && activeNodeData.reststopRandoman && (
          <div
            className="fixed inset-0 z-40 flex items-end justify-center bg-[#0f172a]/55 p-3 backdrop-blur-[2px] md:items-center"
            onClick={() => setReststopRandomanOpen(false)}
          >
            <div
              className="wf-panel w-full max-w-[410px] p-4 text-[var(--wf-ink)]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-[var(--wf-border-card)] pb-2.5">
                <span className="text-sm font-black">神秘人 · 换宠</span>
                <button
                  type="button"
                  onClick={() => setReststopRandomanOpen(false)}
                  className="wf-btn wf-btn-slate !rounded-lg px-2.5 py-1 text-[11px]"
                >
                  关闭
                </button>
              </div>
              <div className="mt-3 flex items-center gap-3 pb-3 border-b border-[var(--wf-border-card)]">
                <PokemonSprite
                  speciesId={activeNodeData.reststopRandoman.offerMon.speciesId}
                  dexNum={activeNodeData.reststopRandoman.offerMon.dexNum}
                  shiny={activeNodeData.reststopRandoman.offerMon.shiny}
                  variant="sky-gen9"
                  className="h-14 w-14 shrink-0 object-contain"
                />
                <div className="min-w-0">
                  <div className="text-[10px] font-black text-[#7c3aed]">可换得</div>
                  <div className="truncate text-sm font-black text-[var(--wf-ink)]">
                    {activeNodeData.reststopRandoman.offerMon.shiny ? '★ ' : ''}
                    {getSpeciesZh(
                      activeNodeData.reststopRandoman.offerMon.speciesId,
                      activeNodeData.reststopRandoman.offerMon.name
                    )}
                    <span className="font-pixel-num ml-1.5 text-xs text-[#14998c]">
                      Lv.{Math.max(8, run.levelCap - 2)}
                    </span>
                  </div>
                </div>
              </div>
              <div className="mt-2.5 flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-[var(--wf-ink-muted)]">
                  选择送出队友（₽1,000，保留携带物）
                </span>
                <button
                  type="button"
                  disabled={reststopRandomanBusy}
                  onClick={() => handleReststopRandomanTrade(undefined, true)}
                  className="wf-btn wf-btn-gold h-7 shrink-0 !rounded-lg px-2.5 text-[10.5px]"
                >
                  免费全队重抽
                </button>
              </div>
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
                    disabled={reststopRandomanBusy}
                    onClick={() => handleReststopRandomanTrade(m.uid)}
                    badge={<span className="font-sans text-[10px] font-bold text-[#7c3aed]">交换</span>}
                  />
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // 3. Active Special Event View (Dark Deal / Shrine / Sign / Lab / Gameshow — Unified Dual-Theme)
  if (run && activeNodeData?.eventOptions) {
    const maxParty = getMaxPartySize(run.activeCurses);
    const partyFull = run.party.length >= maxParty;
    const scout = activeNodeData.signScout;
    const labOffers = activeNodeData.labOffers;
    const darkDealOffers = activeNodeData.darkDealOffers;
    const shrineContract = activeNodeData.shrineContract;
    const gameshowRounds = activeNodeData.gameshowRounds;

    // 3a. GAMESHOW: 1~3 Round Cash-Out vs Double-Down
    if (gameshowRounds && gameshowRounds.length > 0) {
      const currentRound = gameshowRounds[Math.min(gameshowRoundIdx, gameshowRounds.length - 1)];
      const hasNextRound = gameshowRoundIdx + 1 < gameshowRounds.length;

      const handleGameshowPick = (opt: NodeEventOption) => {
        if (gameshowDecision !== 'playing') return;
        if (opt.isQuizCorrect) {
          battleAudio.playCaptureSuccess();
          setGameshowWonMoney(currentRound.rewardMoney);
          setGameshowDecision('won_round');
        } else {
          setGameshowWonMoney(100);
          setGameshowDecision('lost');
        }
      };

      const gameshowBonusItem = pickStageHeldItem(
        run.stage,
        `${run.seed}-${activeNodeData.node.id}-gs-held`
      );
      const finishGameshow = (wonMoney: number, giveHeldItem: boolean) => {
        const nextBag = structuredClone(run.bag);
        if (giveHeldItem && gameshowBonusItem) {
          nextBag.heldItems = nextBag.heldItems ?? {};
          nextBag.heldItems[gameshowBonusItem.id] = (nextBag.heldItems[gameshowBonusItem.id] ?? 0) + 1;
        }
        submitNodeCompletion({
          nodeId: activeNodeData.node.id,
          outcome: 'EVENT_DONE',
          party: run.party,
          bag: nextBag,
          moneyDelta: wonMoney,
        });
      };

      return (
        <div className="flex h-full flex-col justify-between gap-3 overflow-y-auto p-3 text-[var(--wf-ink)]">
          <div className="flex flex-col gap-2.5">
            <div className="wf-panel p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="wf-keep-white rounded-full bg-[#c026d3] px-2.5 py-0.5 text-[10px] font-black text-white">
                  趣味问答 · {gameshowRoundIdx + 1}/{gameshowRounds.length}
                </span>
                <span className="font-pixel-num text-xs font-black text-[#e0760c]">
                  ₽{currentRound.rewardMoney}
                  {currentRound.bonusHeldItem ? ' + 携带物' : ''}
                </span>
              </div>
              <h2 className="mt-2 text-sm font-black text-[var(--wf-ink)]">哪只宝可梦种族值最高？</h2>
            </div>

            {gameshowDecision === 'playing' && (
              <div className="wf-panel divide-y divide-[var(--wf-border-card)] px-3 py-1">
                {currentRound.options.map((opt) => {
                  const spId = opt.id.startsWith('quiz_') ? opt.id.slice(5) : '';
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleGameshowPick(opt)}
                      className="flex w-full items-center justify-between gap-2 py-2.5 text-left transition active:opacity-80"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        {spId && (
                          <PokemonSprite
                            speciesId={spId}
                            alt={opt.label}
                            variant="gen5"
                            className="h-10 w-10 shrink-0"
                          />
                        )}
                        <span className="truncate text-sm font-black text-[var(--wf-ink)]">{opt.label}</span>
                      </div>
                      <ChevronRight className="h-4 w-4 shrink-0 text-[var(--wf-ink-muted)]" />
                    </button>
                  );
                })}
              </div>
            )}

            {gameshowDecision === 'won_round' && (
              <div className="wf-panel p-4 text-center">
                <div className="text-base font-black text-[#14998c]">回答正确！</div>
                <div className="font-pixel-num mt-1 text-sm font-black text-[#e0760c]">
                  ₽{gameshowWonMoney}
                  {currentRound.bonusHeldItem ? ` + ${gameshowBonusItem.nameZh}` : ''}
                </div>
                {hasNextRound && (
                  <p className="mt-1 text-[11px] font-bold text-[var(--wf-ink-muted)]">
                    下轮 ₽{gameshowRounds[gameshowRoundIdx + 1].rewardMoney} · 答错回落 ₽100
                  </p>
                )}
              </div>
            )}

            {gameshowDecision === 'lost' && (
              <div className="wf-panel p-4 text-center">
                <div className="text-base font-black text-[#e11d48]">回答有误</div>
                <div className="font-pixel-num mt-1 text-xs font-bold text-[var(--wf-ink-muted)]">
                  参与奖 ₽100
                </div>
              </div>
            )}
          </div>

          {gameshowDecision === 'won_round' && (
            <div className={`grid gap-2 ${hasNextRound ? 'grid-cols-2' : 'grid-cols-1'}`}>
              <button
                type="button"
                onClick={() => finishGameshow(gameshowWonMoney, Boolean(currentRound.bonusHeldItem))}
                className="wf-btn wf-btn-emerald h-11 text-xs"
              >
                {hasNextRound ? `收手 +₽${gameshowWonMoney}` : '领取大满贯 →'}
              </button>
              {hasNextRound && (
                <button
                  type="button"
                  onClick={() => {
                    setGameshowRoundIdx((r) => r + 1);
                    setGameshowDecision('playing');
                  }}
                  className="wf-btn wf-btn-gold h-11 text-xs"
                >
                  继续加码 →
                </button>
              )}
            </div>
          )}

          {gameshowDecision === 'lost' && (
            <button
              type="button"
              onClick={() => finishGameshow(100, false)}
              className="wf-btn wf-btn-slate h-11 w-full text-xs"
            >
              领取 ₽100 离开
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
            ? '古老神殿'
            : activeNodeData.eventTitle || '特殊节点';

    return (
      <div key="view-event" className="relative flex h-full flex-col justify-between gap-3 overflow-y-auto p-3 text-[var(--wf-ink)]">
        <div className="flex flex-col gap-2.5">
          {/* Compact Single-Line Event Header (Zero duplicate eyebrow+title, zero prose) */}
          <div className="wf-panel flex items-center justify-between gap-2 px-3.5 py-2.5">
            <h2 className="text-sm font-black text-[var(--wf-ink)]">{headerTitle}</h2>
            <div className="flex items-center gap-2">
              <span className="font-pixel-num text-xs font-black text-[#e0760c]">
                {labOffers
                  ? '3 选 1'
                  : darkDealOffers
                    ? '护符 ↔ 诅咒'
                    : scout
                      ? `₽${run.money}`
                      : shrineContract
                        ? '圣灰契约'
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
                  className="flex w-full flex-col gap-1.5 py-3 text-left transition active:opacity-80"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1 text-xs font-black text-[#14998c]">
                      <Sparkles className="h-3.5 w-3.5 shrink-0" />
                      {offer.charmNameZh}
                    </span>
                    <span className="rounded-full bg-[#ffe4e6] px-2 py-0.5 text-[10px] font-black text-[#be123c]">
                      ↔ {offer.curseNameZh} +{offer.curseBonusPct}%
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[10.5px]">
                    <span className="min-w-0 font-medium text-[var(--wf-ink-muted)]">{offer.charmDescZh}</span>
                    <span className="font-bold text-[#e11d48]">{offer.curseDescZh}</span>
                  </div>
                </button>
              ))}
            </div>
          )}

          {/* SHRINE: Clean Icon-First Altar Contract */}
          {shrineContract && (
            <div className="wf-panel flex flex-col gap-2.5 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-sm font-black text-[#14998c]">
                  <Sparkles className="h-4 w-4" />
                  {shrineContract.grantCharmNameZh}
                </span>
                <span className="rounded-full bg-[#ffe4e6] px-2 py-0.5 text-[10px] font-black text-[#be123c]">
                  ↔ {shrineContract.costCurseNameZh}
                </span>
              </div>
              <div className="flex flex-col gap-1 text-[11px]">
                <div className="font-bold text-[var(--wf-ink)]">{shrineContract.grantCharmDescZh}</div>
                <div className="font-bold text-[#e11d48]">代价：{shrineContract.costCurseDescZh}</div>
              </div>
              <button
                type="button"
                disabled={Boolean(shrineContract.alreadyOwned) || busyNodeAction}
                onClick={() => {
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
                className="wf-btn wf-btn-cyan h-10 w-full text-xs"
              >
                {shrineContract.alreadyOwned ? '已持有圣灰' : '接受神殿契约'}
              </button>
            </div>
          )}

          {/* SIGN: Flat Single-Panel Progressive Boss Intel */}
          {scout && (
            <div className="wf-panel divide-y divide-[var(--wf-border-card)] p-3.5">
              <div className="flex items-center gap-3 pb-3">
                <TrainerAvatar sprite={scout.trainerSprite} alt={scout.bossName} variant="boss" className="h-14 w-14" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="wf-keep-white rounded-full bg-[#ff9421] px-2 py-0.5 text-[9.5px] font-black text-white">
                      {scout.stageLabel}
                    </span>
                    {scout.specialtyType && <TypeBadge type={scout.specialtyType} size="xs" />}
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
              {scout.leadMon && (
                <div className="py-2.5">
                  {scout.revealedLead ? (
                    <div className="flex items-center gap-2.5">
                      <PokemonSprite
                        speciesId={scout.leadMon.speciesId}
                        dexNum={scout.leadMon.dexNum}
                        variant="sky-gen9"
                        className="h-12 w-12 shrink-0 object-contain"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="rounded bg-[#e6faf7] px-1.5 py-0.5 text-[9.5px] font-black text-[#128a7e]">首发</span>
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
                      disabled={busyNodeAction || run.money < (scout.leadCost ?? 800)}
                      onClick={() => handleBuySignIntel('lead')}
                      className="wf-btn wf-btn-cyan h-10 w-full justify-between px-3 text-xs"
                    >
                      <span>侦察首发</span>
                      <span className="font-pixel-num">₽{scout.leadCost ?? 800}</span>
                    </button>
                  )}
                </div>
              )}

              {/* Ace Intel Slot */}
              <div className="pt-2.5">
                {scout.revealedAce ? (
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
                    disabled={busyNodeAction || run.money < (scout.aceCost ?? 1200)}
                    onClick={() => handleBuySignIntel('ace')}
                    className="wf-btn wf-btn-gold h-10 w-full justify-between px-3 text-xs"
                  >
                    <span>侦察王牌</span>
                    <span className="font-pixel-num">₽{scout.aceCost ?? 1200}</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* LAB: Flat Single-Panel 3-Pick Showcase */}
          {labOffers && labOffers.length > 0 && (
            <div className="wf-panel divide-y divide-[var(--wf-border-card)] px-3 py-1">
              {labOffers.map((offer) => (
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
                      <div className="flex items-baseline gap-1.5">
                        <span className="truncate text-sm font-black text-[var(--wf-ink)]">
                          {offer.shiny ? '★ ' : ''}
                          {getSpeciesZh(offer.speciesId, offer.name)}
                        </span>
                        <span className="font-pixel-num text-[11px] font-black text-[#14998c]">
                          Lv.{offer.level}
                        </span>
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
                    onClick={() => handleAdoptLabMon(offer)}
                    className="wf-btn wf-btn-cyan h-9 shrink-0 !rounded-lg px-3 text-xs"
                  >
                    {partyFull ? '替换' : '领养'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-col gap-2">
          {activeNodeData.eventOptions.map((opt) => (
            <button
              key={opt.id}
              type="button"
              disabled={Boolean(quizFeedback)}
              onClick={() => handleEventOption(opt)}
              className="wf-btn wf-btn-slate h-11 w-full justify-between px-3.5 text-xs"
            >
              <span>{opt.label}</span>
              {opt.desc && <span className="text-[10.5px] font-bold text-[var(--wf-ink-muted)]">{opt.desc}</span>}
            </button>
          ))}
        </div>

        {/* On-Demand Full-Party Swap Modal for Lab Adoption */}
        {pendingLabAdopt && (
          <div
            className="fixed inset-0 z-40 flex items-end justify-center bg-[#0f172a]/55 p-3 backdrop-blur-[2px] md:items-center"
            onClick={() => setPendingLabAdopt(null)}
          >
            <div
              className="wf-panel w-full max-w-[410px] p-4 text-[var(--wf-ink)]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-[var(--wf-border-card)] pb-2">
                <span className="text-sm font-black">选择替换队友</span>
                <button
                  type="button"
                  onClick={() => setPendingLabAdopt(null)}
                  className="wf-btn wf-btn-slate !rounded-lg px-2.5 py-1 text-[11px]"
                >
                  取消
                </button>
              </div>
              <div className="mt-3 grid max-h-[260px] grid-cols-2 gap-2 overflow-y-auto">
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
                    item={m.item}
                    status={m.status}
                    onClick={() => handleAdoptLabMon(pendingLabAdopt, m.uid)}
                    badge={<span className="font-sans text-[10px] font-bold text-[#14998c]">替换</span>}
                  />
                ))}
              </div>
            </div>
          </div>
        )}

        {prepDrawerOpen && profile && (
          <PartyPrepDrawer
            profileId={profile.id}
            run={run}
            initialMonUid={prepTarget?.monUid}
            initialTab={prepTarget?.tab}
            onRunUpdated={setRun}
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
    return (
      <div key="view-summary" className="flex h-full flex-col justify-between gap-3 overflow-y-auto p-3 text-[var(--wf-ink)]">
        <div className="wf-panel flex flex-col gap-3 p-4 text-center">
          <div className="flex flex-col items-center">
            {isWin ? (
              <Crown className="h-9 w-9 text-[#d97706]" />
            ) : (
              <Shield className="h-9 w-9 text-[#e11d48]" />
            )}
            <h2 className="mt-1.5 text-lg font-black text-[var(--wf-ink)]">
              {isWin ? '荣登名人堂！' : '冒险结算'}
            </h2>
          </div>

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

          {settlement && (
            <div className="flex flex-col gap-2 border-t border-[var(--wf-border-card)] pt-3 text-left">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-black text-[#0f766e]">城镇奖励</span>
                  {settlement.enemyGimmickBonus && (
                    <span className="rounded-full bg-[#e11d48]/15 px-1.5 py-0.5 text-[9.5px] font-black text-[#e11d48]">
                      敌方机制 +30%
                    </span>
                  )}
                </div>
                <span className="font-pixel-num text-[10.5px] font-bold text-[var(--wf-ink-muted)]">
                  {settlement.roomsCleared} 房 · ×₽{settlement.difficultyRate}
                </span>
              </div>
              <div className="grid grid-cols-3 divide-x divide-[var(--wf-border-card)] text-center">
                <div className="px-1">
                  <div className="text-[9.5px] font-bold text-[var(--wf-ink-muted)]">资金</div>
                  <div className="font-pixel-num text-sm font-black text-[#d97706]">
                    +₽{settlement.hubMoneyAwarded.toLocaleString()}
                  </div>
                </div>
                <div className="px-1">
                  <div className="text-[9.5px] font-bold text-[var(--wf-ink-muted)]">建材</div>
                  <div className="font-pixel-num text-sm font-black text-[#0f9d8e]">
                    +{settlement.buildingSuppliesAwarded}
                  </div>
                </div>
                <div className="px-1">
                  <div className="text-[9.5px] font-bold text-[var(--wf-ink-muted)]">评分</div>
                  <div className="font-pixel-num text-sm font-black text-[#0284c7]">
                    {settlement.score.toLocaleString()}
                  </div>
                </div>
              </div>
              {((settlement.berriesMatured ?? 0) > 0 || (settlement.safariBallsAwarded ?? 0) > 0) && (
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
                </div>
              )}
            </div>
          )}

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
          {isWin && (
            <button
              type="button"
              disabled={loading}
              onClick={handleStartVictoryLap}
              className="wf-btn wf-btn-gold h-11 w-full text-sm disabled:opacity-50"
            >
              开启胜利圈（第 {(run.victoryLapCount ?? 0) + 1} 圈）
            </button>
          )}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => void handleAbandonRun()}
              className="wf-btn wf-btn-gold h-11 text-sm"
            >
              再来一局
            </button>
            <button
              type="button"
              onClick={async () => {
                await handleAbandonRun();
                onGoTown();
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
    const selectedStarterMeta = starterPool.find((s) => s.id === starterId) ?? starterPool[0];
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
    const maxStartCharms = getMaxStartCharms(profile?.hubUpgrades);
    const effectiveDifficulty: DifficultyPreset =
      (launchConfig.difficulty === 'HARD' || launchConfig.difficulty === 'BRUTAL') && !hardDiffUnlocked
        ? 'AVERAGE'
        : launchConfig.difficulty;
    const effectiveBattleFormat =
      launchConfig.battleFormat === 'DOUBLES' && !doublesUnlocked
        ? 'SINGLES'
        : launchConfig.battleFormat;
    const effectiveCampaign = getCampaignById(campaignsUnlocked ? launchConfig.campaignId : 'standard');
    const effectiveDexVariant = getPokedexVariantByKey(
      labDexRulesUnlocked ? launchConfig.pokedexVariant : 'POKEDEX_VARIANT_ROGUE_MODERN'
    );
    const bountyMult = getBountyMultiplier(
      frontierBuilt ? launchConfig.selectedCharms : [],
      frontierBuilt ? launchConfig.selectedCurses : []
    );
    const diffLabelZh =
      DIFFICULTIES.find((d) => d.id === effectiveDifficulty)?.label ?? effectiveDifficulty;
    const maxFlask = getMaxFlaskCharges(profile?.hubUpgrades);
    const needsFirstAdopt = profileHydrated && starterPool.length === 0;
    const hasDaycareUpgrade =
      getMaxStartPartners(profile?.townDistricts, profile?.hubUpgrades) >= 2;
    const allowSecondPartner = effectiveBattleFormat === 'DOUBLES' || hasDaycareUpgrade;
    const selectedPartnerMeta =
      allowSecondPartner && daycarePartnerId
        ? starterPool.find((s) => s.id === daycarePartnerId && s.id !== selectedStarterMeta?.id)
        : undefined;
    const entryStartLevel =
      (effectiveCampaign.starterLevelOverride ?? 10) +
      (hasHubUpgrade(profile?.hubUpgrades, 'town_square_school') ? 1 : 0);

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
                      {selectedStarterMeta.shiny && (
                        <span className="wf-keep-white absolute right-0.5 top-0.5 rounded-full bg-[#ff9421] px-1.5 py-0.5 text-[9px] font-black text-white shadow">
                          ★ 闪光
                        </span>
                      )}
                      <PokemonSprite
                        speciesId={selectedStarterMeta.id}
                        dexNum={selectedStarterMeta.dexNum || undefined}
                        shiny={selectedStarterMeta.shiny}
                        variant="sky-gen9"
                        className="wf-town-unit relative z-10 mb-1.5 max-h-22 max-w-22 object-contain drop-shadow-[0_6px_8px_rgba(36,52,71,0.3)]"
                      />
                    </div>

                    <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                      <div className="flex items-baseline gap-1.5">
                        <h2 className="truncate text-lg font-black tracking-tight text-[var(--wf-ink)]">
                          {selectedStarterMeta.zhName}
                        </h2>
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
                          <span className="rounded-full bg-[#e6faf7] px-2 py-0.5 text-[10px] font-black text-[#128a7e]">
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

                {/* 2nd Partner Row (Clean divider row inside the same panel — no nested box) */}
                {allowSecondPartner && (
                  <div className="relative z-10 mt-2.5 flex items-center justify-between gap-2 border-t border-[var(--wf-border-card)] pt-2.5 text-[11px]">
                    {selectedPartnerMeta ? (
                      <>
                        <div className="flex min-w-0 items-center gap-2">
                          <PokemonSprite
                            speciesId={selectedPartnerMeta.id}
                            dexNum={selectedPartnerMeta.dexNum || undefined}
                            shiny={selectedPartnerMeta.shiny}
                            variant="gen5"
                            className="h-8 w-8 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1 truncate font-black text-[#e0760c]">
                              <span className="truncate">
                                {selectedPartnerMeta.shiny ? '★ ' : ''}
                                {selectedPartnerMeta.zhName}
                              </span>
                              {selectedPartnerMeta.item && (
                                <ItemSprite itemKey={selectedPartnerMeta.item} className="h-4 w-4 shrink-0" />
                              )}
                            </div>
                            <div className="font-pixel-num text-[10px] font-bold text-[var(--wf-ink-muted)]">
                              同行搭档 · Lv.{entryStartLevel}
                            </div>
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          {selectedPartnerMeta.uid && (
                            <button
                              type="button"
                              onClick={() =>
                                setCultivatingMon({ uid: selectedPartnerMeta.uid!, tab: 'iv' })
                              }
                              className="wf-btn wf-btn-cyan !rounded-lg px-2 py-1 text-[10px]"
                            >
                              培养
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setPickerTargetSlot('partner');
                              setStarterPickerOpen(true);
                            }}
                            className="wf-btn wf-btn-slate !rounded-lg px-2 py-1 text-[10px]"
                          >
                            更换
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleSelectOwnedSlot('partner', '')}
                            className="wf-btn wf-btn-slate !rounded-lg px-2 py-1 text-[10px]"
                          >
                            卸下
                          </button>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="font-black text-[#e0760c]">同行搭档</span>
                          <span className="text-[10px] font-bold text-[var(--wf-ink-muted)]">
                            {effectiveBattleFormat === 'DOUBLES' && starterPool.length <= 1 ? '自动补位' : '空位'}
                          </span>
                        </div>
                        {starterPool.length > 1 && (
                          <button
                            type="button"
                            onClick={() => {
                              setPickerTargetSlot('partner');
                              setStarterPickerOpen(true);
                            }}
                            className="wf-btn wf-btn-gold shrink-0 !rounded-lg px-2.5 py-1 text-[10px]"
                          >
                            选择
                          </button>
                        )}
                      </>
                    )}
                  </div>
                )}
              </>
            )}
          </div>

          {launchError && (
            <div className="wf-panel !border-[#fb7185] px-3 py-2 text-xs font-bold text-[#be123c]">
              {launchError}
            </div>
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
              {(profile?.hallOfFameCount ?? 0) === 0 && starterPool.length <= 1 ? (
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex min-w-0 items-center gap-2">
                    <Swords className="h-4 w-4 shrink-0 text-[#14998c]" />
                    <span className="truncate font-black text-[var(--wf-ink)]">
                      {diffLabelZh} · {effectiveBattleFormat === 'DOUBLES' ? '双打' : '单打'} ·{' '}
                      {launchConfig.releaseOnFaint ? '经典放生' : '休闲模式'}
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
                      <Sparkles className="h-4 w-4 shrink-0 text-[#0284c7]" />
                      <div className="min-w-0">
                        <div className="text-[10px] font-bold text-[var(--wf-ink-muted)]">图鉴池</div>
                        <div className="truncate font-black text-[#0284c7]">{effectiveDexVariant.nameZh}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Droplets className="h-4 w-4 shrink-0 text-[#14998c]" />
                      <div className="min-w-0">
                        <div className="text-[10px] font-bold text-[var(--wf-ink-muted)]">水壶 / 局外背包</div>
                        <div className="font-pixel-num truncate font-black text-[#14998c]">
                          {flaskUnlocked ? `${maxFlask}次` : '无水壶'} · {launchConfig.bagWipe ? '裸包开局' : '快照带入'}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-[var(--wf-border-card)] pt-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
                        launchConfig.releaseOnFaint
                          ? 'bg-[#ffe4e6] text-[#be123c]'
                          : 'bg-[#e6faf7] text-[#128a7e]'
                      }`}
                    >
                      {launchConfig.releaseOnFaint ? '濒死放生' : '休闲模式'}
                    </span>
                    {frontierBuilt && launchConfig.enemyGimmicksEnabled && unlockedGimmicks.length > 0 && (
                      <span className="rounded-full bg-[#e11d48]/15 px-2 py-0.5 text-[10px] font-black text-[#e11d48]">
                        敌方机制 +30%
                      </span>
                    )}
                    {launchConfig.evGain !== false && (
                      <span className="rounded-full bg-[#e0f2fe] px-2 py-0.5 text-[10px] font-black text-[#0369a1]">
                        性格EV
                      </span>
                    )}
                    {labDexRulesUnlocked && launchConfig.overLevel && (
                      <span className="rounded-full bg-[#fef3c7] px-2 py-0.5 text-[10px] font-black text-[#b45309]">
                        允许超限
                      </span>
                    )}
                    {labDexRulesUnlocked && launchConfig.bagWipe && (
                      <span className="rounded-full bg-slate-500/15 px-2 py-0.5 text-[10px] font-black text-[var(--wf-ink-muted)]">
                        裸包模式
                      </span>
                    )}
                    {!launchConfig.bagWipe && (() => {
                      const hb = profile?.hubBag;
                      const ballCnt = Object.values(hb?.balls ?? {}).reduce((s, n) => s + (n > 0 ? n : 0), 0);
                      const healCnt = Object.values(hb?.heals ?? {}).reduce((s, n) => s + (n > 0 ? n : 0), 0);
                      const tmCnt = hb?.tms?.length ?? 0;
                      const heldCnt = Object.values(hb?.heldItems ?? {}).reduce((s, n) => s + (n > 0 ? n : 0), 0);
                      const totalHub = ballCnt + healCnt + tmCnt + heldCnt;
                      if (totalHub <= 0) return null;
                      return (
                        <span className="font-pixel-num rounded-full bg-[#e6faf7] px-2 py-0.5 text-[10px] font-black text-[#128a7e]">
                          随身包 球{ballCnt}·药{healCnt}·TM{tmCnt}·携{heldCnt}
                        </span>
                      );
                    })()}
                    {!launchConfig.bagWipe &&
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
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={loading || !profileHydrated}
                onClick={handleClickEmbark}
                className="wf-btn wf-btn-gold h-12 flex-1 gap-2 text-sm"
              >
                <Play className="h-4 w-4 fill-current" />
                {loading ? '生成路径中…' : '出发冒险！'}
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

        {/* Quick In-Adventure Rules Drawer */}
        {rulesDrawerOpen && onLaunchConfigChange && (() => {
          const activeGimmicks = launchConfig.enabledGimmicks ?? [];
          const hasBothDmaxTera = activeGimmicks.includes('dynamax') && activeGimmicks.includes('tera');
          const filteredDex = rulesDexQuery.trim()
            ? POKEDEX_VARIANTS.filter((v) =>
                v.nameZh.toLowerCase().includes(rulesDexQuery.trim().toLowerCase())
              )
            : POKEDEX_VARIANTS;

          const toggleGimmick = (id: BattleGimmickId) => {
            const meta = FRONTIER_PEDESTALS_CATALOG.find((p) => p.id === id);
            if (meta) setRulesFocusTip(`${meta.itemNameZh}：${meta.descZh}`);
            const next = activeGimmicks.includes(id)
              ? activeGimmicks.filter((g) => g !== id)
              : [...activeGimmicks, id];
            onLaunchConfigChange({ ...launchConfig, enabledGimmicks: next });
          };
          const toggleCharm = (id: string) => {
            const prev = launchConfig.selectedCharms;
            const next = prev.includes(id)
              ? prev.filter((x) => x !== id)
              : prev.length >= maxStartCharms
                ? [...prev.slice(prev.length - maxStartCharms + 1), id]
                : [...prev, id];
            onLaunchConfigChange({ ...launchConfig, selectedCharms: next });
            const meta = CHARMS_CATALOG.find((c) => c.id === id);
            if (meta) setRulesFocusTip(`${meta.nameZh}：${meta.descZh}`);
          };
          const toggleCurse = (id: string) => {
            const prev = launchConfig.selectedCurses;
            const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
            onLaunchConfigChange({ ...launchConfig, selectedCurses: next });
            const meta = CURSES_CATALOG.find((c) => c.id === id);
            if (meta) setRulesFocusTip(`${meta.nameZh}：${meta.descZh}`);
          };

          return (
            <div
              className="fixed inset-0 z-50 flex items-end justify-center bg-[#0f172a]/55 backdrop-blur-[2px]"
              onClick={() => setRulesDrawerOpen(false)}
            >
              <div
                className="wf-panel flex max-h-[84dvh] w-full max-w-[430px] flex-col !rounded-b-none !rounded-t-3xl px-4 pb-3.5 pt-2.5 text-[var(--wf-ink)]"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="mx-auto mb-2 h-1 w-9 rounded-full bg-[var(--wf-border-panel)]" />
                <div className="flex items-center justify-between border-b border-[var(--wf-border-card)] pb-2.5">
                  <div className="flex items-center gap-2">
                    <SlidersHorizontal className="h-4 w-4 text-[#14998c]" />
                    <span className="text-sm font-black">冒险规则</span>
                    {bountyMult > 1 && (
                      <span className="font-pixel-num rounded-full bg-[#ff9421]/15 px-2 py-0.5 text-[10px] font-black text-[#e0760c]">
                        赏金 {bountyMult.toFixed(2)}×
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setRulesDrawerOpen(false)}
                    className="wf-btn wf-btn-slate h-7 w-7 !rounded-lg p-0"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {rulesFocusTip && (
                  <div className="mt-2 rounded-xl bg-[#1fc3b3]/12 px-2.5 py-1.5 text-[10.5px] font-bold text-[#0f766e]">
                    {rulesFocusTip}
                  </div>
                )}

                <div className="mt-2.5 flex flex-col gap-3 overflow-y-auto pr-0.5 text-xs">
                  {/* 1. Difficulty — Sleek web-starpoint Segmented Track */}
                  <div>
                    <div className="mb-1 text-[11px] font-black text-[var(--wf-ink-muted)]">难度</div>
                    <div className="grid grid-cols-4 gap-1 rounded-xl bg-[var(--wf-seg-bg)] p-1">
                      {DIFFICULTIES.map((d) => {
                        const locked = (d.id === 'HARD' || d.id === 'BRUTAL') && !hardDiffUnlocked;
                        const active = !locked && effectiveDifficulty === d.id;
                        return (
                          <button
                            key={d.id}
                            type="button"
                            onClick={() => {
                              if (locked) {
                                setRulesFocusTip('困难/残酷难度：需在城镇「城镇广场」升级「对战学院」解锁');
                                return;
                              }
                              setRulesFocusTip(null);
                              onLaunchConfigChange({ ...launchConfig, difficulty: d.id });
                            }}
                            className={`flex h-8 items-center justify-center gap-1 rounded-lg text-[11px] font-black transition ${
                              active
                                ? 'wf-keep-white bg-[#ff9421] text-white shadow-xs'
                                : locked
                                  ? 'text-[var(--wf-ink-muted)] opacity-55'
                                  : 'text-[var(--wf-ink-muted)] hover:text-[var(--wf-ink)]'
                            }`}
                          >
                            {locked && <Lock className="h-2.5 w-2.5" />}
                            <span>{d.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 2. Format — Sleek Segmented Track */}
                  <div>
                    <div className="mb-1 text-[11px] font-black text-[var(--wf-ink-muted)]">赛制</div>
                    <div className="grid grid-cols-2 gap-1 rounded-xl bg-[var(--wf-seg-bg)] p-1">
                      {(
                        [
                          ['SINGLES', '单打 1v1'],
                          ['DOUBLES', '双打 2v2'],
                        ] as const
                      ).map(([fmt, label]) => {
                        const locked = fmt === 'DOUBLES' && !doublesUnlocked;
                        const active = !locked && effectiveBattleFormat === fmt;
                        return (
                          <button
                            key={fmt}
                            type="button"
                            onClick={() => {
                              if (locked) {
                                setRulesFocusTip('双打 2v2：需在城镇「城镇广场」升级「对战学院」解锁');
                                return;
                              }
                              setRulesFocusTip(null);
                              onLaunchConfigChange({ ...launchConfig, battleFormat: fmt });
                            }}
                            className={`flex h-8 items-center justify-center gap-1 rounded-lg text-[11.5px] font-black transition ${
                              active
                                ? 'wf-keep-white bg-[#1fc3b3] text-white shadow-xs'
                                : locked
                                  ? 'text-[var(--wf-ink-muted)] opacity-55'
                                  : 'text-[var(--wf-ink-muted)] hover:text-[var(--wf-ink)]'
                            }`}
                          >
                            {locked && <Lock className="h-2.5 w-2.5" />}
                            <span>{label}</span>
                          </button>
                        );
                      })}
                    </div>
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
                            ? 'bg-[#ffe4e6] text-[#be123c] ring-1 ring-[#fb7185]/45'
                            : 'bg-[#e6faf7] text-[#128a7e] ring-1 ring-[#1fc3b3]/45'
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
                            setRulesFocusTip('突破上限：需在城镇「博士实验室」升级「生态图鉴仪」解锁');
                            return;
                          }
                          setRulesFocusTip(null);
                          onLaunchConfigChange({ ...launchConfig, overLevel: !launchConfig.overLevel });
                        }}
                        className={`flex h-9 flex-col items-center justify-center rounded-xl text-[10.5px] font-black transition ${
                          !labDexRulesUnlocked
                            ? 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)] opacity-55'
                            : launchConfig.overLevel
                              ? 'bg-[#fef3c7] text-[#b45309] ring-1 ring-[#f59e0b]/45'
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
                            setRulesFocusTip('性格努力值：需在城镇「博士实验室」升级「生态图鉴仪」解锁开关');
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
                              ? 'bg-[#e0f2fe] text-[#0369a1] ring-1 ring-[#0ea5e9]/45'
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
                          setRulesFocusTip('裸包开局：需在城镇「博士实验室」升级「生态图鉴仪」解锁');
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
                            ? 'bg-[#fef3c7] text-[#b45309] ring-1 ring-[#f59e0b]/45'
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
                          className="h-8 min-w-0 flex-1 rounded-xl border border-[var(--wf-border-panel)] bg-[var(--wf-bg-card)] px-2.5 text-xs font-bold text-[var(--wf-ink)] placeholder:text-[var(--wf-ink-muted)] focus:border-[#1fc3b3] focus:outline-none"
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

                  {/* 5. Regional / Gen Pokédex Pool */}
                  <div className="border-t border-[var(--wf-border-card)] pt-2.5">
                    {labDexRulesUnlocked ? (
                      <>
                        <div className="mb-1.5 flex items-center justify-between gap-2">
                          <span className="truncate text-[11px] font-black text-[#0284c7]">
                            图鉴池：{effectiveDexVariant.nameZh} ({effectiveDexVariant.speciesIds.length})
                          </span>
                          <input
                            type="search"
                            value={rulesDexQuery}
                            onChange={(e) => setRulesDexQuery(e.target.value)}
                            placeholder="筛选生态"
                            className="h-7 w-24 shrink-0 rounded-lg border border-[var(--wf-border-panel)] bg-[var(--wf-bg-card)] px-2 text-[10.5px] font-bold text-[var(--wf-ink)] focus:border-[#1fc3b3] focus:outline-none"
                          />
                        </div>
                        <div className="no-scrollbar flex max-h-24 flex-wrap gap-1 overflow-y-auto">
                          {filteredDex.map((v) => (
                            <button
                              key={v.key}
                              type="button"
                              onClick={() => onLaunchConfigChange({ ...launchConfig, pokedexVariant: v.key })}
                              className={`rounded-lg px-2 py-0.5 text-[10px] font-bold transition ${
                                launchConfig.pokedexVariant === v.key
                                  ? 'wf-keep-white bg-[#0284c7] text-white'
                                  : 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)]'
                              }`}
                            >
                              {v.nameZh}
                            </button>
                          ))}
                        </div>
                      </>
                    ) : (
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="inline-flex items-center gap-1.5 font-bold text-[var(--wf-ink-muted)]">
                          <Lock className="h-3 w-3 text-[#0284c7]" />
                          37 种生态图鉴 · 博士实验室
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

                  {/* 6. Battle Gimmicks (Decision #3: Hub Charms & Curses removed; in-run only!) */}
                  <div className="border-t border-[var(--wf-border-card)] pt-2.5">
                    {frontierBuilt ? (
                      <div className="flex flex-col gap-2">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-black text-[#ec4899]">对战机制</span>
                          <span className="text-[10px] font-bold text-[var(--wf-ink-muted)]">
                            护符与诅咒仅在局内暗黑交易/神殿触发
                          </span>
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
                        {hasBothDmaxTera && (
                          <p className="text-[10px] font-bold text-[#e0760c]">
                            极巨与太晶同开时，每战随机生效其一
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
              </div>
            </div>
          );
        })()}

        {/* Starter / Partner Picker Bottom Sheet Drawer */}
        {starterPickerOpen && (
          <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-[#0f172a]/55 backdrop-blur-[2px]"
            onClick={() => setStarterPickerOpen(false)}
          >
            <div
              className="wf-panel flex max-h-[82dvh] w-full max-w-[430px] flex-col !rounded-b-none !rounded-t-3xl p-4 text-[var(--wf-ink)]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-black text-[var(--wf-ink)]">
                    {pickerTargetSlot === 'partner' ? '选择同行搭档' : '选择搭档'}
                  </h3>
                  <span className="font-pixel-num rounded-full bg-[#e6faf7] px-2 py-0.5 text-[10px] font-black text-[#128a7e]">
                    Lv.{entryStartLevel}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setStarterPickerOpen(false)}
                  className="wf-btn wf-btn-slate h-8 w-8 !rounded-lg p-0"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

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
                className="mt-2.5"
              />

              {safariZoneTab === 'legends' && !hasHubUpgrade(profile?.hubUpgrades, 'hub_safari_legends') && (
                <div className="mt-2 text-[11px] font-bold text-[#e0760c]">
                  城镇建造传说洞窟或捕获传说后解锁
                </div>
              )}

              <div className="mt-2.5 flex flex-col gap-2">
                <input
                  type="search"
                  value={starterQuery}
                  onChange={(e) => setStarterQuery(e.target.value)}
                  placeholder="搜索名称 / 属性 / 编号"
                  className="h-9 w-full rounded-xl border border-[var(--wf-border-panel)] bg-[var(--wf-bg-card)] px-3 text-xs font-bold text-[var(--wf-ink)] placeholder:text-[var(--wf-ink-muted)] focus:border-[#1fc3b3] focus:outline-none"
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
                  return zoneList.map((sp) => {
                    const active =
                      pickerTargetSlot === 'partner'
                        ? daycarePartnerId === sp.id
                        : selectedStarterMeta?.id === sp.id;
                    const occupiedByOther =
                      pickerTargetSlot === 'partner' && sp.id === selectedStarterMeta?.id;
                    return (
                      <button
                        key={sp.id}
                        type="button"
                        disabled={occupiedByOther}
                        onClick={() => {
                          void handleSelectOwnedSlot(pickerTargetSlot, sp.id);
                          setStarterPickerOpen(false);
                        }}
                        className={`relative flex flex-col items-center rounded-xl bg-[var(--wf-bg-card)] p-2 transition active:scale-95 disabled:opacity-45 ${
                          active ? 'ring-2 ring-[#1fc3b3]' : ''
                        }`}
                      >
                        <div className="absolute left-1.5 top-1.5">
                          <ItemSprite itemKey={sp.pokeball} className="h-3.5 w-3.5" />
                        </div>
                        {occupiedByOther ? (
                          <span className="wf-keep-white absolute right-1 top-1 rounded bg-[#1fc3b3] px-1 text-[8px] font-black text-white">
                            搭档
                          </span>
                        ) : (
                          sp.shiny && (
                            <span className="absolute right-1.5 top-1.5 text-[10px] font-black text-[#f59e0b]">
                              ★
                            </span>
                          )
                        )}
                        <PokemonSprite
                          speciesId={sp.id}
                          dexNum={sp.dexNum || undefined}
                          shiny={sp.shiny}
                          variant="sky-gen9"
                          className="h-14 w-14"
                        />
                        <span className="mt-1 truncate text-xs font-black text-[var(--wf-ink)]">{sp.zhName}</span>
                        <span className="mt-0.5 text-[9px] font-bold text-[var(--wf-ink-muted)]">
                          {sp.nature ? getNatureZh(sp.nature) : sp.types.map((t) => getTypeZh(t)).join('/')}
                          {sp.ivTotal !== null ? ` · ${sp.ivTotal}` : ''}
                        </span>
                      </button>
                    );
                  });
                })()}
              </div>
            </div>
          </div>
        )}

        {/* First-time Prof Lab Initial Partner Adoption (empty PC Box only) */}
        {firstAdoptOpen && needsFirstAdopt && (
          <InitialStarterModal
            pokedexVariant={launchConfig.pokedexVariant}
            profileId={profile?.id}
            mode="initial_adopt"
            onClose={() => setFirstAdoptOpen(false)}
            onClaim={async (choice: StarterBlindBoxOption) => {
              const activeProfile = profile ?? (await ensureProfile());
              if (!activeProfile) return;
              const res = await fetch(`/api/profile/${activeProfile.id}/claim-starter`, {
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

        {/* Authentic Post-Embark Adventure Entrance Prompt (mirrors Rogue_StartAdventureInternal) */}
        {embarkStep === 'ask_random' && selectedStarterMeta && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#0f172a]/60 p-4 backdrop-blur-[2px]"
            onClick={() => !loading && setEmbarkStep(null)}
          >
            <div
              className="wf-panel w-full max-w-[360px] p-4 text-[var(--wf-ink)]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-black text-[var(--wf-ink)]">
                  是否更换为本局随机搭档？
                </h3>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => setEmbarkStep(null)}
                  className="wf-btn wf-btn-slate h-7 w-7 shrink-0 !rounded-lg p-0"
                  aria-label="返回整备"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              <p className="mt-2 text-xs font-medium leading-relaxed text-[var(--wf-ink-muted)]">
                当前搭档：<strong className="font-black text-[var(--wf-ink)]">{selectedStarterMeta.zhName}</strong>
                {selectedPartnerMeta ? ` + ${selectedPartnerMeta.zhName}` : ''}
              </p>

              <div className="mt-4 flex flex-col gap-2">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void executeStartRun()}
                  className="wf-btn wf-btn-gold h-11 w-full text-xs"
                >
                  {loading
                    ? '正在进入冒险…'
                    : `带「${selectedStarterMeta.zhName}」直接出发`}
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => setEmbarkStep('pick_random')}
                  className="wf-btn wf-btn-cyan h-11 w-full gap-1.5 text-xs"
                >
                  <Dices className="h-4 w-4" />
                  <span>更换为本局随机搭档</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Authentic Post-Embark One-Shot 3-Ball Choice (mirrors GBA ChooseStarter) */}
        {embarkStep === 'pick_random' && selectedStarterMeta && (
          <InitialStarterModal
            pokedexVariant={launchConfig.pokedexVariant}
            profileId={profile?.id}
            mode="embark_random"
            cancelLabel={`带「${selectedStarterMeta.zhName}」出发`}
            onClose={() => {
              // Matches GBA pressing B in ChooseStarter: keep own partner and proceed into run
              void executeStartRun();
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
      ? `胜利圈 #${run.victoryLapCount}`
      : run.stage < 8
        ? `道馆 ${run.stage + 1}/8`
        : run.stage < 12
          ? `四天王 ${run.stage - 7}/4`
          : run.stage === 12
            ? '冠军战'
            : '最终冠军';

  return (
    <div key="view-map" className="relative h-full">
      <AdventurePathMap
        run={run}
        selectableNodeIds={selectableNodeIds}
        selectedNode={selectedNode}
        onSelectNode={setSelectedNode}
        onEnterNode={handleEnterNode}
        loading={loading}
        busyNodeAction={busyNodeAction}
        onUseFlask={handleUseFlaskGlobal}
        onOpenPrep={() => profile && openPrep()}
        onOpenPrepForMon={(uid, tab) => profile && openPrep(uid, tab)}
        onQuickSetLead={(idx) => void handleQuickSetLead(idx)}
        onRequestAbandon={() => setConfirmAbandon(true)}
        fallenNotice={fallenNotice}
        onDismissFallenNotice={() => setFallenNotice([])}
      />

      {confirmAbandon && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0f172a]/55 p-4 backdrop-blur-[2px]">
          <div className="wf-panel w-full max-w-xs p-4 text-[var(--wf-ink)]">
            <h3 className="text-sm font-black">放弃本次冒险？</h3>
            <p className="mt-1.5 text-xs font-medium text-[var(--wf-ink-muted)]">
              清空 {stageLabel} 进度（图鉴与成就保留）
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
          </div>
        </div>
      )}

      {prepDrawerOpen && profile && (
        <PartyPrepDrawer
          profileId={profile.id}
          run={run}
          initialMonUid={prepTarget?.monUid}
          initialTab={prepTarget?.tab}
          onRunUpdated={setRun}
          onUseFlask={handleUseFlaskGlobal}
          flaskBusy={busyNodeAction}
          onClose={closePrep}
        />
      )}
    </div>
  );
}
