import { useEffect, useMemo, useRef, useState } from 'react';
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
  getBountyMultiplier,
  getCampaignById,
  getHeldItemZh,
  getMaxFlaskCharges,
  getMaxPartySize,
  hasHubUpgrade,
  HUB_UPGRADES_CATALOG,
} from '@rogue/core';
import {
  getAbilityZh,
  getCategoryZh,
  getMoveZh,
  getNatureZh,
  getPokedexVariantByKey,
  getSpeciesZh,
  getTypeZh,
} from '@rogue/assets';
import type {
  AchievementUnlockNotice,
  AdventureNode,
  DifficultyPreset,
  EnterNodeResponse,
  FallenMonRecord,
  NodeEventOption,
  PlayerProfile,
  RogueMonInstance,
  RoomType,
  RunLaunchConfig,
  RunState,
} from '@rogue/shared';
import {
  CheckCircle2,
  ChevronRight,
  Coins,
  Compass,
  Crown,
  Dices,
  Droplets,
  Eye,
  Flame,
  FlaskConical,
  Hammer,
  PhoneCall,
  Play,
  Repeat2,
  Shield,
  ShoppingBag,
  Skull,
  SlidersHorizontal,
  Sparkles,
  Swords,
  Tent,
  Trees,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { BattleArena, type BattleFinishPayload } from '../components/BattleArena';
import { resolveBattleBiome } from '../components/battleStageThemes';
import { CatchingContestView } from '../components/CatchingContestView';
import { HideoutRaidView } from '../components/HideoutRaidView';
import { HoneyTreeView } from '../components/HoneyTreeView';
import { InitialStarterModal } from '../components/InitialStarterModal';
import { ItemSprite } from '../components/ItemSprite';
import { PartyMonCard } from '../components/PartyMonCard';
import { PartyPrepDrawer } from '../components/PartyPrepDrawer';
import { PokemonSprite } from '../components/PokemonSprite';
import { ReststopServicesModal } from '../components/ReststopServicesModal';
import { RouteExploreView } from '../components/RouteExploreView';
import { TrainerAvatar } from '../components/TrainerAvatar';
import { TypeBadge } from '../components/TypeBadge';
import { WfBanner, WfSegment } from '../components/WfUi';
import type { TopBarMeta } from '../layouts/MobileViewportShell';
import { battleAudio } from '../utils/battleAudio';

const RESTSTOP_LABELS: Record<string, string> = {
  SHOP: '综合球药与携带物店',
  BATTLE: '招式机与战术武装站',
  DAYCARE: '培育屋特训中心',
  FULL: '全功能大休整站',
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

const ROOM_META: Record<RoomType, { label: string; color: string; desc: string }> = {
  ROUTE: { label: '野生路线', color: 'bg-emerald-600 border-emerald-400', desc: '探索草丛遇野怪、巡逻训练家与路边补给。' },
  RESTSTOP: { label: '休息站', color: 'bg-sky-600 border-sky-400', desc: '补满疗伤水壶、选购补给，概率遇见神秘人。' },
  LEGENDARY: { label: '传说遭遇', color: 'bg-amber-600 border-amber-300', desc: '传说宝可梦现身，可发起挑战或绕行。' },
  TEAM_HIDEOUT: { label: '反派据点', color: 'bg-rose-700 border-rose-400', desc: '突破干员、拾取军需并迎战反派首领。' },
  WILD_DEN: { label: '野生巢穴', color: 'bg-teal-600 border-teal-300', desc: '高规格野生宝可梦巢穴，闪光概率更高。' },
  HONEY_TREE: { label: '甜蜜树', color: 'bg-yellow-600 border-yellow-300', desc: '遭遇被吸引的精灵，可涂抹属性宝可方块。' },
  GAMESHOW: { label: '趣味节目', color: 'bg-fuchsia-600 border-fuchsia-300', desc: '1～3 轮问答竞猜，支持见好就收或加码。' },
  DARK_DEAL: { label: '暗黑交易', color: 'bg-purple-800 border-purple-400', desc: '3 选 1 护符契约，附带 1 项随机诅咒。' },
  LAB: { label: '博士实验室', color: 'bg-indigo-600 border-indigo-300', desc: '3 选 1 领养阵亡伙伴同类或区域实验精灵。' },
  SHRINE: { label: '古老神殿', color: 'bg-cyan-700 border-cyan-300', desc: '以永久诅咒换取圣灰复活庇佑与满状态恢复。' },
  CATCHING_CONTEST: { label: '捕捉大赛', color: 'bg-lime-600 border-lime-300', desc: '限 3 颗大赛球捕捉并由评委打分领奖。' },
  SIGN: { label: '神秘路标', color: 'bg-slate-600 border-slate-400', desc: '免费查看本关专精属性，可付费侦察首发与王牌。' },
  BATTLE_SIM: { label: '对战模拟', color: 'bg-orange-600 border-orange-300', desc: '零风险 3v3 租借战，战前自选押注奖励。' },
  MINIBOSS: { label: '劲敌遭遇', color: 'bg-amber-700 border-amber-300', desc: '劲敌拦路挑战，胜出获高额赏金与携带物。' },
  BOSS: { label: '道馆/Boss', color: 'bg-red-600 border-amber-300', desc: '进入战前备战厅并挑战守关强敌。' },
};

const ROOM_ICONS: Record<RoomType, typeof Trees> = {
  ROUTE: Trees,
  RESTSTOP: Tent,
  LEGENDARY: Flame,
  TEAM_HIDEOUT: Skull,
  WILD_DEN: Compass,
  HONEY_TREE: Trees,
  GAMESHOW: Sparkles,
  DARK_DEAL: Eye,
  LAB: FlaskConical,
  SHRINE: Sparkles,
  CATCHING_CONTEST: Compass,
  SIGN: Compass,
  BATTLE_SIM: Swords,
  MINIBOSS: Swords,
  BOSS: Crown,
};

const ROUTE_TYPE_NODE_COLOR: Record<string, string> = {
  Normal: 'bg-stone-600 border-stone-300',
  Fire: 'bg-orange-600 border-orange-300',
  Water: 'bg-sky-600 border-sky-300',
  Grass: 'bg-emerald-600 border-emerald-300',
  Electric: 'bg-amber-500 border-yellow-200',
  Ice: 'bg-cyan-500 border-cyan-200',
  Fighting: 'bg-red-700 border-red-300',
  Poison: 'bg-purple-600 border-purple-300',
  Ground: 'bg-amber-700 border-amber-300',
  Flying: 'bg-indigo-500 border-indigo-200',
  Psychic: 'bg-pink-600 border-pink-300',
  Bug: 'bg-lime-600 border-lime-300',
  Rock: 'bg-yellow-700 border-yellow-300',
  Ghost: 'bg-violet-700 border-violet-300',
  Dragon: 'bg-indigo-700 border-purple-300',
  Dark: 'bg-slate-700 border-slate-400',
  Steel: 'bg-slate-500 border-slate-200',
  Fairy: 'bg-pink-500 border-pink-200',
};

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
  onGoTown,
}: AdventureMapPageProps) {
  const [run, setRun] = useState<RunState | null>(null);
  const [selectableNodeIds, setSelectableNodeIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);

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
  const [scale, setScale] = useState(1);
  const [selectedNode, setSelectedNode] = useState<AdventureNode | null>(null);
  const [activeNodeData, setActiveNodeData] = useState<EnterNodeResponse | null>(null);

  useEffect(() => {
    const balls = run
      ? Object.values(run.bag.balls).reduce((s, n) => s + (n ?? 0), 0)
      : 0;
    const region = !run
      ? '冒险城镇'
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
        }
      : undefined;

    onTopBarStatusChange?.(region, balls, meta);
  }, [run, activeNodeData, onTopBarStatusChange]);
  const [prepDrawerOpen, setPrepDrawerOpen] = useState(false);
  const [confirmAbandon, setConfirmAbandon] = useState(false);
  const [daycareTargetUid, setDaycareTargetUid] = useState<string>('');
  const [quizFeedback, setQuizFeedback] = useState<string | null>(null);
  const mapScrollRef = useRef<HTMLDivElement | null>(null);

  // Load existing cloud run on profile change
  useEffect(() => {
    if (!profile) return;
    fetch(`/api/runs/current/${profile.id}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.run) {
          setRun(data.run as RunState);
          setSelectableNodeIds((data.selectableNodeIds as string[]) ?? []);
        }
      })
      .catch(() => {});
  }, [profile?.id]);

  const starterPool = useMemo(() => {
    const shinySet = new Set(profile?.shinySafariSpeciesIds ?? []);
    const monBySpecies = new Map((profile?.safariMons ?? []).map((m) => [m.speciesId, m]));
    const orderedIds: string[] = [];
    const existing = new Set<string>();

    // Authentic Emerald Rogue Safari: ONLY species claimed in Prof Lab or caught in runs
    for (const sp of profile?.safariSpeciesIds ?? []) {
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
        dexNum: dex?.num ?? rec?.dexNum ?? 0,
        zhName: getSpeciesZh(id, dex?.name ?? id),
        types: dex?.types ? [...dex.types] : [],
        bst: dex?.bst ?? 0,
        shiny: Boolean(rec?.shiny || shinySet.has(id)),
        nature: rec?.nature,
        ability: rec?.ability,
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
          hasHubUpgrade(activeProfile.hubUpgrades, 'hub_daycare_partner'));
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
            expAll: launchConfig.expAll,
            overLevel: launchConfig.overLevel,
            releaseOnFaint: launchConfig.releaseOnFaint,
          },
          campaignId: launchConfig.campaignId,
          activeCharms: launchConfig.selectedCharms,
          activeCurses: launchConfig.selectedCurses,
          seed: launchConfig.seed.trim() || undefined,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { run: RunState; selectableNodeIds: string[] };
        setRun(data.run);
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

  const handleClickEmbark = () => {
    setLaunchError(null);
    if (starterPool.length === 0) {
      setFirstAdoptOpen(true);
      return;
    }
    // Authentic Emerald Rogue: random partner prompt happens AFTER confirming departure!
    setEmbarkStep('ask_random');
  };

  const handleAbandonRun = async () => {
    if (!profile) return;
    await fetch(`/api/runs/${profile.id}/abandon`, { method: 'POST' });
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
    grantCharmId?: string;
    grantCurseId?: string;
    battleSimWager?: 'money' | 'held_item' | 'iv_boost';
  }) => {
    if (!profile) return;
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
    }
  };

  const handleSyncRouteStep = async (payload: {
    outcome: 'WIN' | 'LOSE' | 'CAUGHT' | 'FLED' | 'LOOT';
    party: RunState['party'];
    bag: RunState['bag'];
    moneyDelta: number;
    caughtMon?: RunState['party'][number] | null;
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

  const handleReststopRandomanTrade = async (giveMonUid: string) => {
    if (!profile || !activeNodeData?.reststopRandoman || reststopRandomanBusy) return;
    setReststopRandomanBusy(true);
    try {
      const res = await fetch(`/api/runs/${profile.id}/reststop-randoman-trade`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nodeId: activeNodeData.node.id,
          giveMonUid,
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
      battleSimWager: activeNodeData.node.roomType === 'BATTLE_SIM' ? battleSimWager : undefined,
    });
  };

  const handleShopBuy = async (itemId: string) => {
    if (!profile || !activeNodeData) return;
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
      }
      // Offline fallback
      const clonedParty = structuredClone(run.party);
      const mon = clonedParty.find((m) => m.uid === uid);
      if (mon && evolveRogueMon(mon, targetSpeciesId)) {
        battleAudio.playCaptureSuccess();
        setRun({ ...run, party: clonedParty });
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

  const layers = useMemo(() => {
    if (!run) return [];
    const map = new Map<number, AdventureNode[]>();
    for (const n of run.nodes) {
      const list = map.get(n.depth) ?? [];
      list.push(n);
      map.set(n.depth, list);
    }
    return Array.from(map.entries())
      .sort((a, b) => b[0] - a[0])
      .map(([, list]) => list.sort((a, b) => a.lane - b.lane));
  }, [run]);

  // Auto-scroll DAG map to the active selectable layer
  useEffect(() => {
    if (!run || activeNodeData || !mapScrollRef.current) return;
    const targetNode = run.nodes.find((n) => selectableNodeIds.includes(n.id));
    if (!targetNode) return;
    const totalLayers = Math.max(1, layers.length);
    const ROW_H = 104;
    const PAD_Y = 56;
    const nodeY = (PAD_Y + (totalLayers - 1 - targetNode.depth) * ROW_H) * scale;
    const container = mapScrollRef.current;
    const scrollTop = Math.max(0, nodeY - container.clientHeight * 0.52);
    container.scrollTo({ top: scrollTop, behavior: 'smooth' });
  }, [run?.id, run?.stage, selectableNodeIds, activeNodeData, layers.length, scale]);

  // 0. Active Route Exploration Hub (Multi-Wild + Route Trainers + Ground Loot + Berry + Randoman)
  if (run && activeNodeData?.routeExplore) {
    return (
      <div className="relative h-full">
        <RouteExploreView
          profileId={profile?.id ?? ''}
          run={run}
          nodeId={activeNodeData.node.id}
          routeData={activeNodeData.routeExplore}
          onRunUpdated={setRun}
          onSyncSubStep={handleSyncRouteStep}
          onOpenPrep={() => setPrepDrawerOpen(true)}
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
            onRunUpdated={setRun}
            onClose={() => setPrepDrawerOpen(false)}
          />
        )}
      </div>
    );
  }

  // 0b. Active Hideout Raid (Grunt -> Supply Box -> Team Boss)
  if (run && activeNodeData?.hideoutRaid) {
    return (
      <div className="relative h-full">
        <HideoutRaidView
          run={run}
          raidData={activeNodeData.hideoutRaid}
          onSyncSubStep={handleSyncRouteStep}
          onOpenPrep={() => setPrepDrawerOpen(true)}
          onFinishBoss={handleBattleFinish}
        />
        {prepDrawerOpen && profile && (
          <PartyPrepDrawer
            profileId={profile.id}
            run={run}
            onRunUpdated={setRun}
            onClose={() => setPrepDrawerOpen(false)}
          />
        )}
      </div>
    );
  }

  // 0c. Active Catching Contest (3 Contest Balls + Scoring Judge)
  if (run && activeNodeData?.catchingContest) {
    return (
      <CatchingContestView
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
      <div className="relative h-full">
        <HoneyTreeView
          profileId={profile?.id ?? ''}
          run={run}
          nodeId={activeNodeData.node.id}
          honeyTree={activeNodeData.honeyTree}
          onRunUpdated={setRun}
          onOpenPrep={() => setPrepDrawerOpen(true)}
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
            onRunUpdated={setRun}
            onClose={() => setPrepDrawerOpen(false)}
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

    // 1a. BOSS Foyer Prep Hall
    if (rType === 'BOSS' && !encounterConfirmed) {
      const stageBadge = formatSubTypeZh(activeNodeData.node.subType) || `第${run.stage + 1}关 Boss`;
      return (
        <div className="relative flex h-full flex-col justify-between gap-3 bg-[var(--ui-canvas)] p-4 text-[var(--ui-text)]">
          <div className="flex flex-1 flex-col gap-3 overflow-y-auto">
            <div className="rounded-2xl border border-rose-500/45 bg-[var(--ui-surface)] p-4 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-full bg-rose-500/15 px-2.5 py-0.5 text-[10px] font-black text-rose-500">
                  {stageBadge} · 战前备战厅
                </span>
                <span className="font-pixel-num text-[11px] font-bold text-amber-500">
                  {enc.enemyTeam.length} 只阵容
                </span>
              </div>
              <div className="mt-3 flex items-center gap-3">
                <TrainerAvatar sprite={enc.trainerSprite} alt={enc.enemyName} variant="boss" className="h-16 w-16 rounded-2xl" />
                <div className="min-w-0">
                  <h2 className="truncate text-lg font-black text-[var(--ui-text)]">{enc.enemyName}</h2>
                  {enc.specialtyType && (
                    <div className="mt-1 flex items-center gap-1.5">
                      <TypeBadge type={enc.specialtyType} size="xs" />
                      <span className="text-[11px] text-[var(--ui-text-muted)]">专精属性</span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Prep Actions: Flask / Paid Heal / Party Prep */}
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                disabled={busyNodeAction || flaskCharges <= 0 || !needsHeal}
                onClick={handleUseFlaskGlobal}
                className="flex flex-col items-center justify-center gap-1 rounded-xl border border-sky-500/40 bg-sky-500/10 py-2.5 text-xs font-bold text-sky-500 active:scale-95 disabled:opacity-45"
              >
                <Droplets className="h-4 w-4" />
                <span>水壶 {flaskCharges}/{flaskMax}</span>
              </button>
              <button
                type="button"
                disabled={busyNodeAction || !needsHeal || run.money < 500}
                onClick={handleBossPaidHeal}
                className="flex flex-col items-center justify-center gap-1 rounded-xl border border-emerald-500/40 bg-emerald-500/10 py-2.5 text-xs font-bold text-emerald-500 active:scale-95 disabled:opacity-45"
              >
                <Coins className="h-4 w-4" />
                <span>恢复 ₽500</span>
              </button>
              <button
                type="button"
                onClick={() => setPrepDrawerOpen(true)}
                className="flex flex-col items-center justify-center gap-1 rounded-xl border border-[var(--ui-border-strong)] bg-[var(--ui-surface)] py-2.5 text-xs font-bold text-[var(--ui-text)] active:scale-95"
              >
                <Shield className="h-4 w-4 text-amber-500" />
                <span>队伍整备</span>
              </button>
            </div>

            {/* Party Status Overview */}
            <div className="grid grid-cols-2 gap-2">
              {run.party.map((m, idx) => (
                <PartyMonCard
                  key={m.uid}
                  speciesId={m.speciesId}
                  name={m.name}
                  dexNum={m.dexNum}
                  shiny={m.shiny}
                  level={m.level}
                  hp={m.currentHp}
                  maxHp={m.maxHp}
                  highlighted={idx === 0}
                  fainted={m.currentHp <= 0}
                  disabled
                  badge={
                    idx === 0 ? (
                      <span className="font-sans font-bold text-emerald-500">★ 首发</span>
                    ) : null
                  }
                />
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setEncounterConfirmed(true)}
            className="theme-keep-dark h-12 w-full shrink-0 rounded-xl border-b-[3px] border-rose-800 bg-[var(--ui-accent)] text-sm font-black text-white shadow active:translate-y-[1px] active:border-b"
          >
            踏入竞技场 · 开始 Boss 战
          </button>

          {prepDrawerOpen && profile && (
            <PartyPrepDrawer
              profileId={profile.id}
              run={run}
              onRunUpdated={setRun}
              onClose={() => setPrepDrawerOpen(false)}
            />
          )}
        </div>
      );
    }

    // 1b. BATTLE_SIM Pre-Battle 3-Way Wager Card
    if (rType === 'BATTLE_SIM' && !encounterConfirmed) {
      const wagers: Array<{ id: 'money' | 'held_item' | 'iv_boost'; title: string; desc: string }> = [
        { id: 'held_item', title: '押注携带物', desc: '胜出获随机战术携带物 ×1 + ₽400' },
        { id: 'money', title: '押注赏金', desc: '胜出获 ₽1200 高额奖金' },
        { id: 'iv_boost', title: '押注特训', desc: '胜出令首发 2 项个体值拉满 31 + ₽300' },
      ];
      return (
        <div className="flex h-full flex-col justify-between gap-3 bg-[var(--ui-canvas)] p-4 text-[var(--ui-text)]">
          <div className="flex flex-col gap-3">
            <div className="rounded-2xl border border-orange-500/45 bg-[var(--ui-surface)] p-4 shadow-xs">
              <span className="rounded-full bg-orange-500/15 px-2.5 py-0.5 text-[10px] font-black text-orange-500">
                对战模拟 · 3v3 零风险租借战
              </span>
              <h2 className="mt-2 text-base font-black text-[var(--ui-text)]">{enc.enemyName}</h2>
              <p className="mt-1 text-xs text-[var(--ui-text-secondary)]">
                使用系统租借队出战，战败不扣真实队友状态。请先选择胜出押注：
              </p>
            </div>
            <div className="flex flex-col gap-2">
              {wagers.map((w) => {
                const active = battleSimWager === w.id;
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => setBattleSimWager(w.id)}
                    className={`rounded-2xl border p-3.5 text-left transition ${
                      active
                        ? 'border-orange-400 bg-orange-500/12 ring-1 ring-orange-400/40'
                        : 'border-[var(--ui-border)] bg-[var(--ui-surface)]'
                    }`}
                  >
                    <div className="text-sm font-extrabold text-[var(--ui-text)]">{w.title}</div>
                    <div className="mt-0.5 text-xs text-[var(--ui-text-secondary)]">{w.desc}</div>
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
              className="h-11 rounded-xl border border-[var(--ui-border-strong)] bg-[var(--ui-surface)] text-xs font-bold text-[var(--ui-text-secondary)]"
            >
              放弃离开
            </button>
            <button
              type="button"
              onClick={() => setEncounterConfirmed(true)}
              className="theme-keep-dark h-11 rounded-xl border-b-[3px] border-orange-700 bg-orange-500 text-xs font-black text-slate-950 active:translate-y-[1px] active:border-b"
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
        <div className="relative flex h-full flex-col justify-between gap-3 bg-[var(--ui-canvas)] p-4 text-[var(--ui-text)]">
          <div className="flex flex-col gap-3">
            <div
              className={`rounded-2xl border p-5 text-center shadow-xs ${
                isLegend
                  ? 'border-amber-400/55 bg-amber-500/10'
                  : 'border-teal-500/45 bg-[var(--ui-surface)]'
              }`}
            >
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-black ${
                  isLegend ? 'bg-amber-500/20 text-amber-500' : 'bg-teal-500/15 text-teal-500'
                }`}
              >
                {isLegend ? '传说遭遇' : '野生巢穴'}
              </span>
              {leadEnemy && (
                <div className="mt-3 flex flex-col items-center">
                  <PokemonSprite
                    speciesId={leadEnemy.speciesId}
                    dexNum={leadEnemy.dexNum}
                    shiny={leadEnemy.shiny}
                    variant="sky-gen9"
                    className="animate-sprite-idle h-28 w-28 object-contain drop-shadow-lg"
                  />
                  <h2 className="mt-1 text-lg font-black text-[var(--ui-text)]">
                    {leadEnemy.shiny ? '★ ' : ''}
                    {getSpeciesZh(leadEnemy.speciesId, leadEnemy.name)}
                    <span className="font-pixel-num ml-1.5 text-sm text-amber-500">Lv.{leadEnemy.level}</span>
                  </h2>
                  <div className="mt-1.5 flex flex-wrap justify-center gap-1">
                    {(leadDex?.types ?? []).map((t) => (
                      <TypeBadge key={t} type={t} size="xs" />
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={busyNodeAction || flaskCharges <= 0 || !needsHeal}
                onClick={handleUseFlaskGlobal}
                className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-500/10 text-xs font-bold text-sky-500 disabled:opacity-45"
              >
                <Droplets className="h-4 w-4" />
                <span>水壶 {flaskCharges}/{flaskMax}</span>
              </button>
              <button
                type="button"
                onClick={() => setPrepDrawerOpen(true)}
                className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-[var(--ui-border-strong)] bg-[var(--ui-surface)] text-xs font-bold text-[var(--ui-text)]"
              >
                <Shield className="h-4 w-4 text-emerald-500" />
                <span>队伍整备</span>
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
              className="h-11 rounded-xl border border-[var(--ui-border-strong)] bg-[var(--ui-surface)] text-xs font-bold text-[var(--ui-text-secondary)]"
            >
              绕行离开
            </button>
            <button
              type="button"
              onClick={() => setEncounterConfirmed(true)}
              className="theme-keep-dark h-11 rounded-xl border-b-[3px] border-rose-800 bg-[var(--ui-accent)] text-xs font-black text-white active:translate-y-[1px] active:border-b"
            >
              发起遭遇
            </button>
          </div>

          {prepDrawerOpen && profile && (
            <PartyPrepDrawer
              profileId={profile.id}
              run={run}
              onRunUpdated={setRun}
              onClose={() => setPrepDrawerOpen(false)}
            />
          )}
        </div>
      );
    }

    return (
      <BattleArena
        roomType={activeNodeData.node.roomType}
        initialParty={enc.rentalParty ?? run.party}
        enemyTeam={enc.enemyTeam}
        initialBag={run.bag}
        config={{
          kind: enc.kind,
          enemyName: enc.enemyName,
          levelCap: run.levelCap,
          softLevelCap: run.softLevelCap ?? run.levelCap,
          overLevel: Boolean(run.configLab?.overLevel),
          doubles: enc.doubles,
          maxPartySize: getMaxPartySize(run.activeCurses),
          trainerSprite: enc.trainerSprite,
          specialtyType: enc.specialtyType,
          activeCharms: run.activeCharms,
          activeCurses: run.activeCurses,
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
          .map((m) => ({ mon: m, targets: getMonPendingEvoIds(m) }))
          .filter((x) => x.targets.length > 0);
    const pendingMoves = run.party
      .map((m) => {
        const nextMoveId = m.pendingLearnMoves?.[0];
        const preview = nextMoveId ? getMoveLearnPreview(nextMoveId) : null;
        return preview ? { mon: m, preview } : null;
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
    const hasDaycareItems = activeNodeData.shopItems.some((i) => i.category === 'daycare');
    const selectedDaycareUid =
      run.party.some((m) => m.uid === daycareTargetUid) ? daycareTargetUid : (run.party[0]?.uid ?? '');
    const restLabel = RESTSTOP_LABELS[activeNodeData.reststopSubType ?? 'SHOP'] ?? '冒险休息站';
    const freeHealItem = activeNodeData.shopItems.find((i) => i.price === 0);
    const paidShopItems = activeNodeData.shopItems.filter((i) => i.price > 0);
    const showPhoneService =
      Boolean(profile) &&
      (activeNodeData.reststopSubType === 'DAYCARE' ||
        activeNodeData.reststopSubType === 'FULL' ||
        activeNodeData.reststopSubType === 'BATTLE');

    return (
      <div className="flex h-full flex-col bg-[var(--ui-canvas)] text-[var(--ui-text)]">
        <div className="flex flex-1 flex-col gap-3 overflow-y-auto p-3.5">
          {/* Compact Reststop Header & Top Action Pills */}
          <div className="rounded-2xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-3 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-500 ring-1 ring-sky-500/30">
                  <ShoppingBag className="h-4.5 w-4.5" />
                </div>
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-extrabold text-[var(--ui-text)]">{restLabel}</h2>
                  <p className="text-[10px] text-[var(--ui-text-muted)]">
                    {activeNodeData.reststopAutoHealed
                      ? '全队已自动满恢复 · 疗伤水壶已补满'
                      : activeNodeData.reststopFlaskRefilled
                        ? '疗伤水壶已补满 · 按需选购补给'
                        : '按需选购补给或整备队伍'}
                  </p>
                </div>
              </div>
            </div>

            {/* Compact Badge Action Strip (Secondary actions tucked cleanly out of main flow) */}
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              {profile && (
                <button
                  type="button"
                  onClick={() => setPrepDrawerOpen(true)}
                  className="rounded-lg border border-[var(--ui-border-strong)] bg-[var(--ui-surface-raised)] px-2.5 py-1 text-[11px] font-bold text-emerald-500"
                >
                  队伍整备
                </button>
              )}
              {showPhoneService && (
                <button
                  type="button"
                  onClick={() => setReststopServicesOpen(true)}
                  className="flex items-center gap-1 rounded-lg border border-[var(--ui-border-strong)] bg-[var(--ui-surface-raised)] px-2.5 py-1 text-[11px] font-bold text-sky-500"
                >
                  <PhoneCall className="h-3 w-3" />
                  电话/回忆
                </button>
              )}
              {activeNodeData.reststopRandoman && (
                <button
                  type="button"
                  onClick={() => setReststopRandomanOpen(true)}
                  className="theme-keep-dark flex items-center gap-1 rounded-lg bg-purple-500 px-2.5 py-1 text-[11px] font-extrabold text-white shadow-xs"
                >
                  <Repeat2 className="h-3 w-3" />
                  神秘人
                </button>
              )}
              {pendingEvos.length > 0 && (
                <button
                  type="button"
                  onClick={() => setReststopTodoModal('evo')}
                  className="theme-keep-dark flex items-center gap-1 rounded-lg bg-amber-400 px-2.5 py-1 text-[11px] font-extrabold text-slate-950 shadow-xs"
                >
                  <Sparkles className="h-3 w-3" />
                  可进化 ({pendingEvos.length})
                </button>
              )}
              {pendingMoves.length > 0 && (
                <button
                  type="button"
                  onClick={() => setReststopTodoModal('moves')}
                  className="theme-keep-dark flex items-center gap-1 rounded-lg bg-sky-500 px-2.5 py-1 text-[11px] font-extrabold text-white shadow-xs"
                >
                  待学招 ({pendingMoves.length})
                </button>
              )}
            </div>
          </div>

          {/* Hoisted 1-Tap Free Heal Card (if this Reststop includes Nurse) */}
          {freeHealItem && (
            <button
              type="button"
              onClick={() => handleShopBuy(freeHealItem.id)}
              className="flex items-center justify-between gap-2.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2.5 text-left transition active:scale-[0.99]"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--ui-surface)]">
                  <ItemSprite itemKey={freeHealItem.itemKey} alt={freeHealItem.nameZh} className="h-6 w-6" />
                </div>
                <div className="min-w-0">
                  <div className="truncate text-xs font-extrabold text-emerald-500">{freeHealItem.nameZh}</div>
                  <div className="truncate text-[10px] text-[var(--ui-text-muted)]">{freeHealItem.descZh}</div>
                </div>
              </div>
              <span className="theme-keep-dark shrink-0 rounded-lg bg-emerald-500 px-3 py-1.5 text-[11px] font-extrabold text-slate-950">
                免费恢复
              </span>
            </button>
          )}

          {/* Slim Target Mon Picker (Only for Daycare / Training items) */}
          {hasDaycareItems && (
            <div className="rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-2.5">
              <div className="text-[11px] font-bold text-[var(--ui-text-secondary)]">选择特训 / 薄荷目标队友</div>
              <div className="mt-1.5 flex gap-1.5 overflow-x-auto pb-0.5">
                {run.party.map((m) => (
                  <button
                    key={m.uid}
                    type="button"
                    onClick={() => setDaycareTargetUid(m.uid)}
                    className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                      selectedDaycareUid === m.uid
                        ? 'theme-keep-dark bg-indigo-500 text-white'
                        : 'bg-[var(--ui-surface-inset)] text-[var(--ui-text-secondary)]'
                    }`}
                  >
                    {getSpeciesZh(m.speciesId, m.name)} Lv.{m.level}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Clean Single-Focus Shop Shelf */}
          <div className="flex flex-col gap-2">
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
                  className="flex items-center justify-between gap-2.5 rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-2.5 shadow-xs"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface-inset)]">
                      <ItemSprite itemKey={spriteSlug} alt={item.nameZh} className="h-7 w-7 object-contain" />
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold text-[var(--ui-text)]">{item.nameZh}</div>
                      <div className="truncate text-[10px] text-[var(--ui-text-muted)]">{item.descZh}</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!canAfford}
                    onClick={() => handleShopBuy(item.id)}
                    className="theme-keep-dark font-pixel-num h-9 shrink-0 rounded-lg bg-emerald-500 px-3 text-xs font-extrabold text-slate-950 active:bg-emerald-400 disabled:bg-[var(--ui-surface-inset)] disabled:text-[var(--ui-text-muted)]"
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
            离开休息站，继续冒险 →
          </button>
        </div>

        {/* On-Demand Evolution / Pending Move Modal */}
        {reststopTodoModal && (
          <div
            className="fixed inset-0 z-40 flex items-end justify-center bg-slate-950/60 p-3 backdrop-blur-xs md:items-center"
            onClick={() => setReststopTodoModal(null)}
          >
            <div
              className="w-full max-w-[410px] rounded-2xl border border-[var(--ui-border-strong)] bg-[var(--ui-surface)] p-4 text-[var(--ui-text)] shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-[var(--ui-border)] pb-2.5">
                <span className="text-sm font-extrabold">
                  {reststopTodoModal === 'evo' ? '✨ 队伍可进化宝可梦' : '💡 待学习新招式'}
                </span>
                <button
                  type="button"
                  onClick={() => setReststopTodoModal(null)}
                  className="rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] px-2.5 py-1 text-[11px] font-bold text-[var(--ui-text-secondary)]"
                >
                  关闭
                </button>
              </div>

              {reststopTodoModal === 'evo' && (
                <div className="mt-3 flex flex-col gap-2">
                  {pendingEvos.length === 0 ? (
                    <p className="py-3 text-center text-xs text-[var(--ui-text-muted)]">全部进化已完成</p>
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
                              className="theme-keep-dark flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-amber-400 px-3 py-1.5 text-xs font-bold text-slate-950 active:bg-amber-300 disabled:opacity-50"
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
                    <p className="py-3 text-center text-xs text-[var(--ui-text-muted)]">暂无待学招式</p>
                  ) : (
                    pendingMoves.map(({ mon, preview }) => {
                      const busy = learningKey === `${mon.uid}-${preview.id}`;
                      return (
                        <div key={`${mon.uid}-${preview.id}`} className="flex flex-col gap-2">
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="text-xs font-bold text-sky-500">
                              {getSpeciesZh(mon.speciesId, mon.name)} 想学「{getMoveZh(preview.id, preview.name)}」
                            </span>
                            <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-bold text-sky-500">
                              {getTypeZh(preview.type)} · {getCategoryZh(preview.category)}{' '}
                              {preview.basePower > 0 ? preview.basePower : ''}
                            </span>
                          </div>
                          {preview.shortDesc && (
                            <p className="text-[11px] text-[var(--ui-text-secondary)]">{preview.shortDesc}</p>
                          )}
                          <div className="grid grid-cols-2 gap-1.5">
                            {mon.moves.map((oldMv, slotIdx) => (
                              <button
                                key={oldMv.id + slotIdx}
                                type="button"
                                disabled={busy}
                                onClick={() => handleLearnMoveInReststop(mon.uid, preview.id, slotIdx)}
                                className="flex items-center justify-between rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface-inset)] px-2.5 py-2 text-left text-[11px] text-[var(--ui-text)] disabled:opacity-50"
                              >
                                <span className="truncate font-semibold">
                                  替换 {getMoveZh(oldMv.id, oldMv.name)}
                                </span>
                                <span className="shrink-0 text-[9px] text-[var(--ui-text-muted)]">
                                  {getTypeZh(oldMv.type)}
                                </span>
                              </button>
                            ))}
                          </div>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleLearnMoveInReststop(mon.uid, preview.id, 'skip')}
                            className="rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] py-1.5 text-[11px] font-medium text-[var(--ui-text-muted)] disabled:opacity-50"
                          >
                            放弃学习 {getMoveZh(preview.id, preview.name)}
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
            onRunUpdated={setRun}
            onClose={() => setPrepDrawerOpen(false)}
          />
        )}
        {reststopServicesOpen && profile && (
          <ReststopServicesModal
            profile={profile}
            run={run}
            nodeId={activeNodeData.node.id}
            onRunUpdated={setRun}
            onClose={() => setReststopServicesOpen(false)}
          />
        )}
        {reststopRandomanOpen && activeNodeData.reststopRandoman && (
          <div
            className="fixed inset-0 z-40 flex items-end justify-center bg-slate-950/65 p-3 backdrop-blur-xs md:items-center"
            onClick={() => setReststopRandomanOpen(false)}
          >
            <div
              className="w-full max-w-[410px] rounded-2xl border border-[var(--ui-border-strong)] bg-[var(--ui-surface)] p-4 text-[var(--ui-text)] shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-[var(--ui-border)] pb-2.5">
                <span className="text-sm font-extrabold">神秘交易员 · 换宠</span>
                <button
                  type="button"
                  onClick={() => setReststopRandomanOpen(false)}
                  className="rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] px-2.5 py-1 text-[11px] font-bold text-[var(--ui-text-secondary)]"
                >
                  关闭
                </button>
              </div>
              <div className="mt-3 flex items-center gap-3 rounded-xl border border-purple-500/35 bg-purple-500/10 p-3">
                <PokemonSprite
                  speciesId={activeNodeData.reststopRandoman.offerMon.speciesId}
                  dexNum={activeNodeData.reststopRandoman.offerMon.dexNum}
                  shiny={activeNodeData.reststopRandoman.offerMon.shiny}
                  variant="sky-gen9"
                  className="h-14 w-14 shrink-0 object-contain"
                />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-purple-400">对方提供</div>
                  <div className="truncate text-sm font-black text-[var(--ui-text)]">
                    {activeNodeData.reststopRandoman.offerMon.shiny ? '★ ' : ''}
                    {getSpeciesZh(
                      activeNodeData.reststopRandoman.offerMon.speciesId,
                      activeNodeData.reststopRandoman.offerMon.name
                    )}
                    <span className="font-pixel-num ml-1.5 text-xs text-emerald-500">
                      Lv.{Math.max(8, run.levelCap - 2)}
                    </span>
                  </div>
                </div>
              </div>
              <div className="mt-3 text-[11px] font-bold text-[var(--ui-text-muted)]">
                点击选择要送出的队友（每站限 1 次）：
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
                    badge={<span className="font-sans text-[10px] font-bold text-purple-400">交换</span>}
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

      const finishGameshow = (wonMoney: number, giveHeldItem: boolean) => {
        const nextBag = structuredClone(run.bag);
        if (giveHeldItem) {
          nextBag.heldItems = nextBag.heldItems ?? {};
          nextBag.heldItems.leftovers = (nextBag.heldItems.leftovers ?? 0) + 1;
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
        <div className="flex h-full flex-col justify-between gap-3 overflow-y-auto bg-[var(--ui-canvas)] p-4 text-[var(--ui-text)]">
          <div className="flex flex-col gap-3">
            <div className="rounded-2xl border border-fuchsia-500/40 bg-[var(--ui-surface)] p-4 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-full bg-fuchsia-500/15 px-2.5 py-0.5 text-[10px] font-black text-fuchsia-500">
                  趣味节目 · 第 {gameshowRoundIdx + 1}/{gameshowRounds.length} 轮
                </span>
                <span className="font-pixel-num text-xs font-black text-amber-500">
                  本轮奖金 ₽{currentRound.rewardMoney}
                  {currentRound.bonusHeldItem ? ' + 携带物' : ''}
                </span>
              </div>
              <h2 className="mt-2 text-base font-black text-[var(--ui-text)]">{currentRound.title}</h2>
              <p className="mt-1 text-xs leading-relaxed text-[var(--ui-text-secondary)]">
                {currentRound.desc}
              </p>
            </div>

            {gameshowDecision === 'playing' && (
              <div className="flex flex-col gap-2">
                {currentRound.options.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleGameshowPick(opt)}
                    className="rounded-2xl border border-[var(--ui-border-strong)] bg-[var(--ui-surface)] p-3.5 text-left transition active:scale-[0.99]"
                  >
                    <div className="text-sm font-bold text-[var(--ui-text)]">{opt.label}</div>
                    {opt.desc && <div className="mt-0.5 text-xs text-[var(--ui-text-muted)]">{opt.desc}</div>}
                  </button>
                ))}
              </div>
            )}

            {gameshowDecision === 'won_round' && (
              <div className="rounded-2xl border border-emerald-500/45 bg-emerald-500/10 p-4 text-center">
                <div className="text-base font-black text-emerald-500">回答正确</div>
                <div className="font-pixel-num mt-1 text-sm font-bold text-[var(--ui-text)]">
                  当前累计奖金：₽{gameshowWonMoney}
                  {currentRound.bonusHeldItem ? ' + 吃剩的东西' : ''}
                </div>
                <p className="mt-1 text-xs text-[var(--ui-text-muted)]">
                  {hasNextRound
                    ? `继续加码答对下一轮可赢 ₽${gameshowRounds[gameshowRoundIdx + 1].rewardMoney}，答错将回落至 ₽100。`
                    : '已达成 3 连胜大满贯！'}
                </p>
              </div>
            )}

            {gameshowDecision === 'lost' && (
              <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4 text-center">
                <div className="text-base font-black text-rose-500">回答有误</div>
                <div className="font-pixel-num mt-1 text-xs text-[var(--ui-text-secondary)]">
                  获得参与奖 ₽100
                </div>
              </div>
            )}
          </div>

          {gameshowDecision === 'won_round' && (
            <div className={`grid gap-2 ${hasNextRound ? 'grid-cols-2' : 'grid-cols-1'}`}>
              <button
                type="button"
                onClick={() => finishGameshow(gameshowWonMoney, Boolean(currentRound.bonusHeldItem))}
                className="theme-keep-dark h-11 rounded-xl bg-emerald-500 text-xs font-black text-slate-950"
              >
                {hasNextRound ? `见好就收 (+₽${gameshowWonMoney})` : '领取大满贯奖励 →'}
              </button>
              {hasNextRound && (
                <button
                  type="button"
                  onClick={() => {
                    setGameshowRoundIdx((r) => r + 1);
                    setGameshowDecision('playing');
                  }}
                  className="theme-keep-dark h-11 rounded-xl border-b-[3px] border-fuchsia-800 bg-fuchsia-600 text-xs font-black text-white active:translate-y-[1px] active:border-b"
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
              className="h-11 w-full rounded-xl border border-[var(--ui-border-strong)] bg-[var(--ui-surface)] text-xs font-bold text-[var(--ui-text)]"
            >
              领取 ₽100 离开
            </button>
          )}
        </div>
      );
    }

    return (
      <div className="relative flex h-full flex-col justify-between gap-3 overflow-y-auto bg-[var(--ui-canvas)] p-4 text-[var(--ui-text)]">
        <div className="flex flex-col gap-3">
          <div className="rounded-2xl border border-[var(--ui-border-strong)] bg-[var(--ui-surface)] p-4 shadow-xs">
            <span className="rounded-full bg-purple-500/15 px-2.5 py-0.5 text-[10px] font-black text-purple-500">
              {scout
                ? 'Boss 侦察'
                : labOffers
                  ? activeNodeData.labHasFallen
                    ? '实验室 · 阵亡重逢'
                    : '博士实验室'
                  : darkDealOffers
                    ? '暗黑交易 · 3 选 1'
                    : shrineContract
                      ? '古老神殿'
                      : '特殊节点'}
            </span>
            <h2 className="mt-2 text-base font-black text-[var(--ui-text)]">{activeNodeData.eventTitle}</h2>
            <p className="mt-1 text-xs leading-relaxed text-[var(--ui-text-secondary)]">
              {activeNodeData.eventDesc}
            </p>
            {quizFeedback && (
              <div className="mt-3 rounded-xl border border-amber-400/50 bg-amber-500/15 px-3 py-2 text-xs font-bold text-amber-500">
                {quizFeedback}
              </div>
            )}
          </div>

          {/* DARK_DEAL: Authentic 3-Charm Graveyard Visual Cards */}
          {darkDealOffers && darkDealOffers.length > 0 && (
            <div className="flex flex-col gap-2.5">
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
                  className="flex flex-col gap-1.5 rounded-2xl border border-purple-500/40 bg-[var(--ui-surface)] p-3.5 text-left shadow-xs transition active:scale-[0.99]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-black text-emerald-500">获得：{offer.charmNameZh}</span>
                    <span className="rounded-md bg-rose-500/15 px-2 py-0.5 text-[10px] font-bold text-rose-500">
                      附带：{offer.curseNameZh}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--ui-text-secondary)]">{offer.charmDescZh}</p>
                  <p className="text-[11px] text-rose-500/90">
                    代价：{offer.curseDescZh}（赏金 +{offer.curseBonusPct}%）
                  </p>
                </button>
              ))}
            </div>
          )}

          {/* SHRINE: Authentic Single High-Stakes Altar Contract */}
          {shrineContract && (
            <div className="rounded-2xl border border-cyan-500/45 bg-[var(--ui-surface)] p-4 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-black text-cyan-500">{shrineContract.grantCharmNameZh}</span>
                <span className="rounded-md bg-rose-500/15 px-2 py-0.5 text-[10px] font-bold text-rose-500">
                  代价：{shrineContract.costCurseNameZh}
                </span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--ui-text-secondary)]">
                {shrineContract.grantCharmDescZh}
              </p>
              <p className="mt-1 text-[11px] text-rose-500">{shrineContract.costCurseDescZh}</p>
              <button
                type="button"
                disabled={Boolean(shrineContract.alreadyOwned)}
                onClick={() => {
                  const healedParty = run.party.map((m) => ({
                    ...m,
                    currentHp: m.maxHp,
                    status: '' as const,
                    moves: m.moves.map((mv) => ({ ...mv, pp: mv.maxPp })),
                  }));
                  battleAudio.playCaptureSuccess();
                  submitNodeCompletion({
                    nodeId: activeNodeData.node.id,
                    outcome: 'EVENT_DONE',
                    party: healedParty,
                    bag: run.bag,
                    moneyDelta: 0,
                    grantCharmId: shrineContract.grantCharmId,
                    grantCurseId: shrineContract.costCurseId,
                  });
                }}
                className="theme-keep-dark mt-3 h-10 w-full rounded-xl bg-cyan-500 text-xs font-black text-slate-950 disabled:opacity-45"
              >
                {shrineContract.alreadyOwned ? '已持有圣灰庇佑' : '接受神殿契约'}
              </button>
            </div>
          )}

          {/* SIGN: Authentic Progressive Boss Intel (Free Specialty + Paid Lead/Ace) */}
          {scout && (
            <div className="flex flex-col gap-2.5 rounded-2xl border border-amber-500/40 bg-[var(--ui-surface)] p-4 shadow-xs">
              <div className="flex items-center gap-3">
                <TrainerAvatar sprite={scout.trainerSprite} alt={scout.bossName} variant="boss" className="h-12 w-12" />
                <div className="min-w-0">
                  <div className="text-[10px] font-bold text-amber-500">{scout.stageLabel} 守关强敌</div>
                  <div className="truncate text-sm font-black text-[var(--ui-text)]">{scout.bossName}</div>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--ui-text-secondary)]">
                    <span>阵容 {scout.teamSize} 只</span>
                    {scout.specialtyType && <TypeBadge type={scout.specialtyType} size="xs" />}
                  </div>
                </div>
              </div>

              {/* Lead Intel Slot */}
              {scout.leadMon && (
                scout.revealedLead ? (
                  <div className="flex items-center gap-2.5 rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface-inset)] p-2.5">
                    <PokemonSprite
                      speciesId={scout.leadMon.speciesId}
                      dexNum={scout.leadMon.dexNum}
                      variant="sky-gen9"
                      className="h-12 w-12 shrink-0 object-contain"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-[10px] font-bold text-sky-500">首发情报</div>
                      <div className="flex items-baseline gap-1.5">
                        <span className="truncate text-xs font-black text-[var(--ui-text)]">
                          {getSpeciesZh(scout.leadMon.speciesId, scout.leadMon.name)}
                        </span>
                        <span className="font-pixel-num text-[11px] font-bold text-amber-500">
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
                    className="flex items-center justify-between rounded-xl border border-[var(--ui-border-strong)] bg-[var(--ui-surface-raised)] px-3 py-2.5 text-left text-xs font-bold text-[var(--ui-text)] disabled:opacity-45"
                  >
                    <span>侦察 Boss 首发宝可梦</span>
                    <span className="font-pixel-num text-amber-500">₽{scout.leadCost ?? 800}</span>
                  </button>
                )
              )}

              {/* Ace Intel Slot */}
              {scout.revealedAce ? (
                <div className="flex items-center gap-2.5 rounded-xl border border-rose-500/35 bg-rose-500/8 p-2.5">
                  <PokemonSprite
                    speciesId={scout.aceMon.speciesId}
                    dexNum={scout.aceMon.dexNum}
                    variant="sky-gen9"
                    className="h-12 w-12 shrink-0 object-contain"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-[10px] font-bold text-rose-500">王牌主力情报</div>
                    <div className="flex items-baseline gap-1.5">
                      <span className="truncate text-xs font-black text-[var(--ui-text)]">
                        {getSpeciesZh(scout.aceMon.speciesId, scout.aceMon.name)}
                      </span>
                      <span className="font-pixel-num text-[11px] font-bold text-amber-500">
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
                  className="flex items-center justify-between rounded-xl border border-[var(--ui-border-strong)] bg-[var(--ui-surface-raised)] px-3 py-2.5 text-left text-xs font-bold text-[var(--ui-text)] disabled:opacity-45"
                >
                  <span>侦察 Boss 王牌主力</span>
                  <span className="font-pixel-num text-amber-500">₽{scout.aceCost ?? 1200}</span>
                </button>
              )}
            </div>
          )}

          {/* LAB: 3-Pick Pokémon Visual Showcase (On-Demand Full-Party Swap Modal) */}
          {labOffers && labOffers.length > 0 && (
            <div className="flex flex-col gap-2.5">
              {labOffers.map((offer) => (
                <div
                  key={offer.uid}
                  className="flex items-center justify-between gap-2.5 rounded-2xl border border-[var(--ui-border-strong)] bg-[var(--ui-surface)] p-3 shadow-xs"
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
                        <span className="truncate text-sm font-black text-[var(--ui-text)]">
                          {offer.shiny ? '★ ' : ''}
                          {getSpeciesZh(offer.speciesId, offer.name)}
                        </span>
                        <span className="font-pixel-num text-[11px] font-bold text-emerald-500">
                          Lv.{offer.level}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[10px] text-[var(--ui-text-secondary)]">
                        {getAbilityZh(offer.ability, offer.ability)} · {getNatureZh(offer.nature)}
                      </div>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {offer.moves.slice(0, 4).map((mv) => (
                          <span
                            key={mv.id}
                            className="rounded bg-[var(--ui-surface-inset)] px-1.5 py-0.5 text-[9px] text-[var(--ui-text-secondary)]"
                          >
                            {getMoveZh(mv.id, mv.name)}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleAdoptLabMon(offer)}
                    className="theme-keep-dark h-10 shrink-0 rounded-xl bg-indigo-500 px-3 text-xs font-extrabold text-white active:bg-indigo-400"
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
              className="flex flex-col rounded-2xl border border-[var(--ui-border-strong)] bg-[var(--ui-surface)] p-3.5 text-left transition active:scale-[0.98] disabled:opacity-50"
            >
              <span className="text-sm font-bold text-emerald-500">{opt.label}</span>
              <span className="mt-0.5 text-xs text-[var(--ui-text-muted)]">{opt.desc}</span>
            </button>
          ))}
        </div>

        {/* On-Demand Full-Party Swap Modal for Lab Adoption */}
        {pendingLabAdopt && (
          <div
            className="fixed inset-0 z-40 flex items-end justify-center bg-slate-950/65 p-3 backdrop-blur-xs md:items-center"
            onClick={() => setPendingLabAdopt(null)}
          >
            <div
              className="w-full max-w-[410px] rounded-2xl border border-[var(--ui-border-strong)] bg-[var(--ui-surface)] p-4 text-[var(--ui-text)] shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-[var(--ui-border)] pb-2">
                <span className="text-sm font-extrabold">
                  队伍已满 · 选择要替换的队友
                </span>
                <button
                  type="button"
                  onClick={() => setPendingLabAdopt(null)}
                  className="rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] px-2.5 py-1 text-[11px] font-bold text-[var(--ui-text-secondary)]"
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
                    onClick={() => handleAdoptLabMon(pendingLabAdopt, m.uid)}
                    badge={<span className="font-sans text-[10px] font-bold text-indigo-400">替换</span>}
                  />
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // 4. Victory / Defeat Summary View
  if (run && run.status !== 'ACTIVE') {
    const isWin = run.status === 'VICTORY';
    const settlement = run.settlement;
    return (
      <div className="flex h-full flex-col justify-between gap-3 overflow-y-auto p-3 text-[var(--wf-ink)]">
        <div className="wf-panel flex flex-col gap-3 p-4 text-center">
          <div className="flex flex-col items-center">
            <div
              className={`flex h-12 w-12 items-center justify-center rounded-2xl border-2 shadow-sm ${
                isWin
                  ? 'border-[#f59e0b] bg-[#fef3c7] text-[#d97706]'
                  : 'border-[#fb7185] bg-[#ffe4e6] text-[#e11d48]'
              }`}
            >
              <Crown className="h-6 w-6" />
            </div>
            <h2 className="mt-2 text-lg font-black text-[var(--wf-ink)]">
              {isWin ? '恭喜通关！荣登名人堂！' : '冒险结算 · 返回城镇'}
            </h2>
            <p className="mt-0.5 text-[11px] font-bold text-[var(--wf-muted)]">
              种子：{run.seed}
            </p>
          </div>

          <dl className="grid grid-cols-3 gap-2">
            <div className="wf-card p-2">
              <dt className="text-[10px] font-bold text-[var(--wf-muted)]">获得徽章</dt>
              <dd className="font-pixel-num mt-0.5 text-base font-black text-[#d97706]">{run.badges}</dd>
            </div>
            <div className="wf-card p-2">
              <dt className="text-[10px] font-bold text-[var(--wf-muted)]">胜场</dt>
              <dd className="font-pixel-num mt-0.5 text-base font-black text-[#0f9d8e]">{run.stats.battlesWon}</dd>
            </div>
            <div className="wf-card p-2">
              <dt className="text-[10px] font-bold text-[var(--wf-muted)]">收服宝可梦</dt>
              <dd className="font-pixel-num mt-0.5 text-base font-black text-[#0284c7]">{run.stats.monsCaught}</dd>
            </div>
          </dl>

          {settlement && (
            <div className="wf-card flex flex-col gap-2 border-[#1fc3b3]/45 bg-[#f0fdfa] p-3 text-left">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-black text-[#0f766e]">
                  城镇带回奖励
                </span>
                <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-extrabold text-[var(--wf-muted)]">
                  探索 {settlement.roomsCleared} 房 · ×₽{settlement.difficultyRate}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-lg border border-[#d6e4ed] bg-white px-2 py-1.5">
                  <div className="text-[9.5px] font-bold text-[var(--wf-muted)]">城镇资金</div>
                  <div className="font-pixel-num text-sm font-black text-[#d97706]">
                    +₽{settlement.hubMoneyAwarded.toLocaleString()}
                  </div>
                </div>
                <div className="rounded-lg border border-[#d6e4ed] bg-white px-2 py-1.5">
                  <div className="text-[9.5px] font-bold text-[var(--wf-muted)]">建材补给</div>
                  <div className="font-pixel-num text-sm font-black text-[#0f9d8e]">
                    +{settlement.buildingSuppliesAwarded}
                  </div>
                </div>
                <div className="rounded-lg border border-[#d6e4ed] bg-white px-2 py-1.5">
                  <div className="text-[9.5px] font-bold text-[var(--wf-muted)]">综合评分</div>
                  <div className="font-pixel-num text-sm font-black text-[#0284c7]">
                    {settlement.score.toLocaleString()}
                  </div>
                </div>
              </div>
              {!isWin && settlement.hubMoneyAwarded === 0 && (
                <p className="text-[10.5px] font-bold text-[var(--wf-muted)]">
                  本局尚未取得探索推进（0 房间 / 0 胜场），未触发中途城镇奖励。
                </p>
              )}
            </div>
          )}

          {run.party.length > 0 && (
            <div className="flex flex-wrap justify-center gap-2">
              {run.party.map((m) => (
                <div key={m.uid} className="wf-card flex flex-col items-center p-2">
                  <PokemonSprite speciesId={m.speciesId} dexNum={m.dexNum} variant="sky-gen9" className="h-11 w-11" />
                  <span className="text-[10px] font-extrabold text-[var(--wf-ink)]">{getSpeciesZh(m.speciesId, m.name)}</span>
                  <span className="font-pixel-num text-[9px] font-bold text-[var(--wf-muted)]">Lv.{m.level}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-col gap-2">
          {isWin && (
            <button
              type="button"
              disabled={loading}
              onClick={handleStartVictoryLap}
              className="wf-btn-amber h-11 w-full rounded-xl text-sm font-black disabled:opacity-50"
            >
              🏆 开启胜利圈（第 {(run.victoryLapCount ?? 0) + 1} 圈）
            </button>
          )}
          <button
            type="button"
            onClick={handleAbandonRun}
            className="wf-btn-teal h-11 w-full rounded-xl text-sm font-black"
          >
            返回城镇开启新冒险
          </button>
        </div>
      </div>
    );
  }

  // 5. No Active Run -> Clean Adventure Departure Gate (Configuration lives in Town tab)
  if (!run) {
    const selectedStarterMeta = starterPool.find((s) => s.id === starterId) ?? starterPool[0];
    const activeCampaign = getCampaignById(launchConfig.campaignId);
    const activeDexVariant = getPokedexVariantByKey(launchConfig.pokedexVariant);
    const bountyMult = getBountyMultiplier(launchConfig.selectedCharms, launchConfig.selectedCurses);
    const diffLabelZh =
      DIFFICULTIES.find((d) => d.id === launchConfig.difficulty)?.label ?? launchConfig.difficulty;
    const maxFlask = getMaxFlaskCharges(profile?.hubUpgrades);
    const needsFirstAdopt = profileHydrated && starterPool.length === 0;
    const hasDaycareUpgrade = hasHubUpgrade(profile?.hubUpgrades, 'hub_daycare_partner');
    const allowSecondPartner = launchConfig.battleFormat === 'DOUBLES' || hasDaycareUpgrade;
    const selectedPartnerMeta =
      allowSecondPartner && daycarePartnerId
        ? starterPool.find((s) => s.id === daycarePartnerId && s.id !== selectedStarterMeta?.id)
        : undefined;
    const entryStartLevel =
      (activeCampaign.starterLevelOverride ?? 10) +
      (hasHubUpgrade(profile?.hubUpgrades, 'town_square_school') ? 1 : 0) +
      (hasHubUpgrade(profile?.hubUpgrades, 'town_daycare_exp') ? 1 : 0);
    const activeStarterLabel = selectedStarterMeta
      ? `${selectedStarterMeta.shiny ? '★ ' : ''}${selectedStarterMeta.zhName}`
      : '未领养';

    return (
      <div className="relative flex h-full flex-col text-[var(--wf-ink)]">
        {/* Scrollable Departure Gate Content */}
        <div className="flex flex-1 flex-col gap-2.5 overflow-y-auto px-3 pb-4 pt-2.5">
          {/* Adventure Quest Header Ribbon (QuestListPage style) */}
          <WfBanner
            eyebrow="ADVENTURE · 冒险入口"
            title={activeCampaign.nameZh}
            subtitle={`${diffLabelZh} · ${launchConfig.battleFormat === 'DOUBLES' ? '双打 2v2' : '单打 1v1'} · 赏金 ${bountyMult.toFixed(2)}x`}
            rightSlot={
              <button
                type="button"
                onClick={onGoTown}
                className="wf-btn wf-btn-slate !rounded-lg px-2.5 py-1.5 text-[10.5px]"
              >
                <Hammer className="mr-1 h-3 w-3" />
                城镇整备
              </button>
            }
          />

          {/* Hero Partner Showcase Stage (Before Embarking: ONLY owned PC Box Partner) */}
          <div className="wf-panel relative overflow-hidden p-3.5">
            {!profileHydrated ? (
              <div className="py-8 text-center text-xs font-bold text-[var(--wf-ink-muted)]">
                正在读取训练家搭档档案…
              </div>
            ) : needsFirstAdopt ? (
              <div className="flex flex-col items-center gap-2.5 py-4 text-center">
                <span className="wf-keep-white rounded-full bg-[#ff9421] px-3 py-0.5 text-[10px] font-black text-white">
                  出发前必做 · 领养首位搭档
                </span>
                <p className="max-w-[260px] text-xs font-bold leading-relaxed text-[var(--wf-ink-muted)]">
                  按原版绿宝石肉鸽规则，需先在博士处从 3 颗属性克制精灵球中领养首位搭档，才能踏出冒险大门。
                </p>
                <button
                  type="button"
                  onClick={() => setFirstAdoptOpen(true)}
                  className="wf-btn wf-btn-gold mt-1 h-10 gap-1.5 px-5 text-xs"
                >
                  <Dices className="h-4 w-4" />
                  <span>领养首位搭档宝可梦</span>
                </button>
              </div>
            ) : (
              <>
                <div className="relative z-10 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="wf-keep-white rounded-full bg-[#1fc3b3] px-2.5 py-0.5 text-[10px] font-black text-white">
                      ★ 搭档宝可梦
                    </span>
                    <span className="wf-pill font-pixel-num px-2 py-0.5 text-[9.5px] font-black text-[#14998c]">
                      入场 Lv.{entryStartLevel}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setPickerTargetSlot('starter');
                      setStarterPickerOpen(true);
                    }}
                    className="wf-btn wf-btn-slate !rounded-lg gap-0.5 px-2.5 py-1 text-[10.5px]"
                  >
                    <span>更换搭档</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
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
                          <span className="wf-pill font-pixel-num px-2 py-0.5 text-[10px] font-black text-[#e0760c]">
                            IV {selectedStarterMeta.ivTotal}/186
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* Quick 6 Partner Shortcuts */}
                {starterPool.length > 1 && (
                  <div className="no-scrollbar relative z-10 mt-2 flex gap-1.5 overflow-x-auto pb-0.5">
                    {starterPool.slice(0, 6).map((sp) => {
                      const active = selectedStarterMeta?.id === sp.id;
                      return (
                        <button
                          key={sp.id}
                          type="button"
                          onClick={() => void handleSelectOwnedSlot('starter', sp.id)}
                          className={`wf-card wf-card-interactive flex shrink-0 items-center gap-1 px-2 py-1 text-[11px] font-black ${
                            active
                              ? '!border-[#1fc3b3] bg-[#e6faf7] text-[#127a70]'
                              : 'text-[var(--wf-ink-muted)]'
                          }`}
                        >
                          <PokemonSprite
                            speciesId={sp.id}
                            dexNum={sp.dexNum || undefined}
                            shiny={sp.shiny}
                            variant="sky-gen9"
                            className="h-6 w-6"
                          />
                          <span>{sp.zhName}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* 2nd Partner Slot (Always editable in DOUBLES or when Daycare Partner upgrade is built) */}
                {allowSecondPartner && (
                  <div className="wf-card relative z-10 mt-2.5 flex items-center justify-between gap-2 !border-[#ff9421]/65 px-2.5 py-2 text-[11px]">
                    {selectedPartnerMeta ? (
                      <>
                        <div className="flex min-w-0 items-center gap-2">
                          <PokemonSprite
                            speciesId={selectedPartnerMeta.id}
                            dexNum={selectedPartnerMeta.dexNum || undefined}
                            shiny={selectedPartnerMeta.shiny}
                            variant="gen5"
                            className="h-7 w-7 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="truncate font-black text-[#e0760c]">
                              第 2 搭档：{selectedPartnerMeta.shiny ? '★ ' : ''}
                              {selectedPartnerMeta.zhName}
                            </div>
                            <div className="text-[9.5px] font-bold text-[var(--wf-ink-muted)]">
                              {launchConfig.battleFormat === 'DOUBLES' ? '双打 2v2 出战位' : '培育屋同伴槽'} · 入场 Lv.{entryStartLevel}
                            </div>
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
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
                        <div className="min-w-0">
                          <div className="font-black text-[#e0760c]">
                            {launchConfig.battleFormat === 'DOUBLES' ? '双打第 2 出战位（未指定）' : '培育屋第 2 搭档槽（空）'}
                          </div>
                          <div className="text-[9.5px] font-bold text-[var(--wf-ink-muted)]">
                            {starterPool.length > 1
                              ? '可直接从电脑挑选第 2 只搭档同行'
                              : launchConfig.battleFormat === 'DOUBLES'
                                ? `仅持有 1 只，出发将自动临时补位 Lv.${entryStartLevel} 协力伙伴`
                                : '收服更多宝可梦后可带第 2 搭档开局'}
                          </div>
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
                            选择搭档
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
            <div className="wf-card !border-[#fb7185] px-3 py-2 text-xs font-bold text-[#be123c]">
              {launchError}
            </div>
          )}

          {/* Current Town Configuration Readout Card */}
          <div className="wf-panel p-3">
            <div className="flex items-center justify-between gap-2 border-b border-[var(--wf-border-card)] pb-2">
              <div className="flex items-center gap-1.5">
                <SlidersHorizontal className="h-4 w-4 text-[#14998c]" />
                <span className="text-xs font-black text-[var(--wf-ink)]">当前出发配置</span>
              </div>
              <span className="wf-pill font-pixel-num px-2 py-0.5 text-[10px] font-black text-[#e0760c]">
                设施 {(profile?.hubUpgrades?.length ?? 0)}/{HUB_UPGRADES_CATALOG.length}
              </span>
            </div>

            <div className="mt-2.5 grid grid-cols-2 gap-2 text-xs">
              <div className="wf-card px-2.5 py-2">
                <div className="text-[10px] font-bold text-[var(--wf-ink-muted)]">难度 / 赛制</div>
                <div className="mt-0.5 font-black text-[var(--wf-ink)]">
                  {diffLabelZh} · {launchConfig.battleFormat === 'DOUBLES' ? '双打' : '单打'}
                </div>
              </div>
              <div className="wf-card px-2.5 py-2">
                <div className="text-[10px] font-bold text-[var(--wf-ink-muted)]">主题战役</div>
                <div className="mt-0.5 truncate font-black text-[#e0760c]">{activeCampaign.nameZh}</div>
              </div>
              <div className="wf-card px-2.5 py-2">
                <div className="text-[10px] font-bold text-[var(--wf-ink-muted)]">生态图鉴</div>
                <div className="mt-0.5 truncate font-black text-[#0284c7]">{activeDexVariant.nameZh}</div>
              </div>
              <div className="wf-card px-2.5 py-2">
                <div className="text-[10px] font-bold text-[var(--wf-ink-muted)]">护符 / 诅咒 / 水壶</div>
                <div className="font-pixel-num mt-0.5 font-black text-[#14998c]">
                  {launchConfig.selectedCharms.length}符 · {launchConfig.selectedCurses.length}咒 · {maxFlask}壶
                </div>
              </div>
            </div>

            <div className="mt-2 text-[10.5px] font-bold text-[var(--wf-ink-muted)]">
              {launchConfig.releaseOnFaint ? '濒死永久离队' : '休闲模式'}
              {launchConfig.expAll ? ' · 全队经验共享' : ''}
              {launchConfig.overLevel ? ' · 允许超上限' : ''}
            </div>
          </div>
        </div>

        {/* Sticky Bottom Launch Bar (World Flipper Signature Gold CTA) */}
        <div className="shrink-0 border-t-2 border-[var(--wf-border-panel)] bg-[var(--wf-bg-panel)] px-3.5 py-2.5">
          <div className="mb-1.5 flex items-center justify-between text-[11px]">
            <span className="truncate font-bold text-[var(--wf-ink-muted)]">
              出战：<strong className="font-black text-[#14998c]">{activeStarterLabel}</strong>
              {selectedPartnerMeta ? ` + ${selectedPartnerMeta.zhName}` : ''} · {diffLabelZh}
            </span>
            <span className="font-pixel-num shrink-0 font-black text-[#e0760c]">
              赏金 {bountyMult.toFixed(2)}x
            </span>
          </div>
          <button
            type="button"
            disabled={loading || !profileHydrated}
            onClick={handleClickEmbark}
            className={`wf-btn h-12 w-full gap-2 text-sm ${
              needsFirstAdopt ? 'wf-btn-cyan' : 'wf-btn-gold'
            }`}
          >
            <Play className="h-4 w-4 fill-current" />
            {loading
              ? '正在生成冒险路径…'
              : needsFirstAdopt
                ? '先领养首位搭档宝可梦'
                : '出发冒险！'}
          </button>
        </div>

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
                <div>
                  <h3 className="text-sm font-black text-[var(--wf-ink)]">
                    {pickerTargetSlot === 'partner'
                      ? `选择同行搭档（电脑 ${starterPool.length} 种）`
                      : `选择搭档宝可梦（电脑 ${starterPool.length} 种）`}
                  </h3>
                  <p className="text-[11px] font-bold text-[var(--wf-ink-muted)]">
                    选择后自动同步至城镇与电脑 · 入场统一重置为 Lv.{entryStartLevel}
                  </p>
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
                <div className="wf-card mt-2 !border-[#ff9421]/65 px-3 py-2 text-[11px] font-bold text-[#e0760c]">
                  前往「城镇 → 原野区」升级传说洞窟，或捕获传说宝可梦后解锁。
                </div>
              )}

              <div className="mt-2.5 flex flex-col gap-2">
                <input
                  type="search"
                  value={starterQuery}
                  onChange={(e) => setStarterQuery(e.target.value)}
                  placeholder="搜索原野区伙伴（中文名 / 属性 / 编号）"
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
                      全部属性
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
                      <div className="wf-card col-span-3 border-dashed py-8 text-center text-xs font-bold text-[var(--wf-ink-muted)]">
                        {safariZoneTab === 'legends'
                          ? '传说洞窟暂无栖息宝可梦，去冒险收服传说宝可梦吧！'
                          : '未找到匹配的原野区搭档'}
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
                        className={`wf-card wf-card-interactive relative flex flex-col items-center p-2 disabled:opacity-45 ${
                          active ? '!border-[#1fc3b3] ring-2 ring-[#1fc3b3]/30' : ''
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
                          {sp.ivTotal !== null ? ` · IV ${sp.ivTotal}` : ''}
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

  // 6. Active Run -> Interactive DAG Node Map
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

  const mapFlaskCharges = run.flaskCharges ?? 3;
  const mapFlaskMax = run.flaskMaxCharges ?? 3;
  const mapNeedsHeal = run.party.some(
    (m) => m.currentHp < m.maxHp || Boolean(m.status) || m.moves.some((mv) => mv.pp < mv.maxPp)
  );

  return (
    <div className="flex h-full flex-col bg-[var(--ui-canvas)] text-[var(--ui-text)]">
      {/* Run Status Header (Unified Dual-Theme, Zero Duplicate Money/LvCap) */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--ui-border)] bg-[var(--ui-surface)] px-3 py-2 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-bold text-emerald-500">
            <Shield className="h-3.5 w-3.5" />
            {stageLabel}
          </span>
          {run.evilTeamNameZh && (
            <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-bold text-rose-500">
              {run.evilTeamNameZh}
            </span>
          )}
          {(run.activeCharms?.length > 0 || run.activeCurses?.length > 0) && (
            <span className="rounded-full border border-[var(--ui-border)] bg-[var(--ui-surface-inset)] px-2 py-0.5 text-[10px] font-semibold text-[var(--ui-text-secondary)]">
              护符 {run.activeCharms?.length ?? 0} · 诅咒 {run.activeCurses?.length ?? 0}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={busyNodeAction || mapFlaskCharges <= 0 || !mapNeedsHeal}
            onClick={handleUseFlaskGlobal}
            className="flex items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/12 px-2 py-1 text-[10px] font-bold text-sky-500 disabled:opacity-40"
            title="使用疗伤水壶全队满恢复"
          >
            <Droplets className="h-3 w-3" />
            <span className="font-pixel-num">
              {mapFlaskCharges}/{mapFlaskMax}
            </span>
          </button>
          {profile && (
            <button
              type="button"
              onClick={() => setPrepDrawerOpen(true)}
              className="rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2 py-1 text-[10px] font-bold text-emerald-500"
            >
              整备
            </button>
          )}
          <button
            type="button"
            onClick={() => setScale((s) => Math.max(0.75, Number((s - 0.1).toFixed(2))))}
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] text-[var(--ui-text-secondary)]"
            aria-label="缩小地图"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setScale((s) => Math.min(1.3, Number((s + 0.1).toFixed(2))))}
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] text-[var(--ui-text-secondary)]"
            aria-label="放大地图"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setConfirmAbandon(true)}
            className="rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] px-2 py-1 text-[10px] font-bold text-rose-500"
          >
            放弃
          </button>
        </div>
      </div>

      {/* Party Mini Strip (Click to open Party Prep Drawer) */}
      <div
        onClick={() => profile && setPrepDrawerOpen(true)}
        className="grid shrink-0 cursor-pointer grid-cols-6 gap-1 border-b border-[var(--ui-border)] bg-[var(--ui-surface-inset)] px-2 py-1.5 transition"
        title="队伍整备"
      >
        {(() => {
          const maxParty = getMaxPartySize(run.activeCurses);
          return Array.from({ length: 6 }, (_, i) => {
            if (i >= maxParty) {
              return (
                <div
                  key={i}
                  className="flex h-9 items-center justify-center rounded-lg border border-dashed border-rose-500/35 bg-rose-500/10 text-[9px] font-bold text-rose-500"
                >
                  锁定
                </div>
              );
            }
            const m = run.party[i];
            if (!m) {
              return (
                <div
                  key={i}
                  className="flex h-9 items-center justify-center rounded-lg border border-dashed border-[var(--ui-border)] text-[10px] text-[var(--ui-text-muted)]"
                >
                  空
                </div>
              );
            }
            const pct = Math.max(0, Math.min(100, (m.currentHp / Math.max(1, m.maxHp)) * 100));
            return (
              <div
                key={m.uid}
                className="flex h-9 flex-col items-center justify-center rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface)] px-1"
              >
                <span className="w-full truncate text-center text-[10px] font-bold text-[var(--ui-text)]">
                  {m.shiny ? '★' : ''}
                  {getSpeciesZh(m.speciesId, m.name)}
                </span>
                <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-[var(--ui-surface-inset)]">
                  <div className="h-full bg-emerald-400" style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          });
        })()}
      </div>

      {/* Authentic 14-Stage Journey Progress Bar (8 Gyms + 4 E4 + Champion + Final Champion) */}
      <div className="flex shrink-0 items-center gap-1 border-b border-[var(--ui-border)] bg-[var(--ui-surface)] px-3 py-1">
        {Array.from({ length: 14 }, (_, idx) => {
          const done = idx < run.stage;
          const current = idx === run.stage;
          const isElite = idx >= 8 && idx < 12;
          const isChamp = idx >= 12;
          return (
            <span
              key={idx}
              className={`h-1.5 flex-1 rounded-full transition-all ${
                done
                  ? 'bg-emerald-400'
                  : current
                    ? isChamp
                      ? 'bg-amber-400 shadow-[0_0_8px_rgba(250,204,21,0.85)]'
                      : 'bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.8)]'
                    : isChamp
                      ? 'bg-amber-500/30'
                      : isElite
                        ? 'bg-purple-500/30'
                        : 'bg-[var(--ui-surface-inset)]'
              }`}
            />
          );
        })}
      </div>

      {/* Fallen Mons Memorial Notice on Map */}
      {fallenNotice.length > 0 && (
        <div className="shrink-0 border-b border-rose-500/40 bg-rose-950/55 px-3 py-2 text-[11px] text-rose-100">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1 font-extrabold text-rose-300">
              <Skull className="h-3.5 w-3.5" />
              濒死永久离队：{fallenNotice.map((f) => `${getSpeciesZh(f.speciesId, f.name)} Lv.${f.level}`).join('、')}
            </span>
            <button
              type="button"
              onClick={() => setFallenNotice([])}
              className="shrink-0 rounded bg-rose-900/70 px-2 py-0.5 text-[10px] font-bold text-rose-200"
            >
              关闭
            </button>
          </div>
          {fallenNotice.some((f) => f.heldItemReturned) && (
            <div className="mt-0.5 text-[10px] text-amber-200">离队队友的携带道具已自动回收至战术背包。</div>
          )}
        </div>
      )}

      {/* Scroll-Style Topographic DAG Node Map with Circular / Altar Totem Nodes */}
      <div
        ref={mapScrollRef}
        className="flex-1 overflow-auto bg-[radial-gradient(circle_at_50%_18%,rgba(16,185,129,0.12),transparent_60%),linear-gradient(rgba(148,163,184,0.04)_1px,transparent_1px),linear-gradient(90deg,rgba(148,163,184,0.04)_1px,transparent_1px)] bg-[length:100%_100%,28px_28px,28px_28px] p-3"
      >
        {(() => {
          const MAP_W = 356;
          const ROW_H = 104;
          const PAD_Y = 56;
          const totalLayers = Math.max(1, layers.length);
          const MAP_H = PAD_Y * 2 + (totalLayers - 1) * ROW_H;

          const posMap = new Map<string, { x: number; y: number }>();
          for (const layer of layers) {
            const count = layer.length;
            layer.forEach((node, idx) => {
              const x = (MAP_W / (count + 1)) * (idx + 1);
              const y = PAD_Y + (totalLayers - 1 - node.depth) * ROW_H;
              posMap.set(node.id, { x, y });
            });
          }

          return (
            <div
              className="relative mx-auto origin-top transition-transform"
              style={{ width: MAP_W, height: MAP_H, transform: `scale(${scale})` }}
            >
              {/* SVG Connections Layer */}
              <svg
                width={MAP_W}
                height={MAP_H}
                className="pointer-events-none absolute inset-0 overflow-visible"
              >
                {run.nodes.flatMap((from) => {
                  const p1 = posMap.get(from.id);
                  if (!p1) return [];
                  const fromVisited = from.visited || run.completedNodeIds.includes(from.id);
                  return from.nextIds.map((toId) => {
                    const p2 = posMap.get(toId);
                    if (!p2) return null;
                    const toVisited = run.completedNodeIds.includes(toId);
                    const isActiveBranch =
                      from.id === run.currentNodeId && selectableNodeIds.includes(toId);
                    const midY = (p1.y + p2.y) / 2;
                    const d = `M ${p1.x} ${p1.y} C ${p1.x} ${midY}, ${p2.x} ${midY}, ${p2.x} ${p2.y}`;

                    if (fromVisited && toVisited) {
                      return (
                        <path
                          key={`${from.id}-${toId}`}
                          d={d}
                          fill="none"
                          stroke="#34d399"
                          strokeWidth={3.5}
                          strokeLinecap="round"
                        />
                      );
                    }
                    if (isActiveBranch) {
                      return (
                        <path
                          key={`${from.id}-${toId}`}
                          d={d}
                          fill="none"
                          stroke="#6ee7b7"
                          strokeWidth={3}
                          strokeDasharray="6 6"
                          className="animate-dash-flow"
                        />
                      );
                    }
                    return (
                      <path
                        key={`${from.id}-${toId}`}
                        d={d}
                        fill="none"
                        stroke="rgba(148,163,184,0.28)"
                        strokeWidth={2}
                        strokeDasharray="4 4"
                      />
                    );
                  });
                })}
              </svg>

              {/* Circular / Altar Totem Nodes Layer */}
              {run.nodes.map((node) => {
                const pos = posMap.get(node.id);
                if (!pos) return null;
                const meta = ROOM_META[node.roomType];
                const Icon = ROOM_ICONS[node.roomType] ?? Compass;
                const isSelectable = selectableNodeIds.includes(node.id);
                const isVisited = node.visited || run.completedNodeIds.includes(node.id);
                const isSelected = selectedNode?.id === node.id;
                const isAltar = node.roomType === 'BOSS' || node.roomType === 'LEGENDARY';
                const nodeColorCls =
                  node.roomType === 'ROUTE' && node.routeTypeHint
                    ? (ROUTE_TYPE_NODE_COLOR[node.routeTypeHint] ?? meta.color)
                    : meta.color;

                return (
                  <button
                    key={node.id}
                    type="button"
                    onClick={() => setSelectedNode(node)}
                    style={{ left: pos.x, top: pos.y }}
                    className={`absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center transition ${
                      isSelectable ? 'z-10' : isVisited ? 'opacity-70' : 'opacity-45'
                    } ${isSelected ? 'z-20 scale-110' : ''}`}
                  >
                    <div
                      className={`relative flex items-center justify-center border-2 shadow-xl transition ${
                        isAltar ? 'h-16 w-16 rounded-2xl rotate-45' : 'h-12 w-12 rounded-full'
                      } ${nodeColorCls} ${
                        isSelectable
                          ? isAltar
                            ? 'ring-4 ring-amber-300/75 shadow-[0_0_24px_rgba(250,204,21,0.65)] active:scale-95'
                            : 'ring-4 ring-emerald-300/70 shadow-[0_0_20px_rgba(52,211,153,0.55)] active:scale-95'
                          : ''
                      } ${isSelected ? 'ring-4 ring-white/85' : ''}`}
                    >
                      <Icon
                        className={`${isAltar ? '-rotate-45 h-7 w-7' : 'h-5 w-5'} text-white drop-shadow`}
                      />
                      {isVisited && (
                        <CheckCircle2
                          className={`absolute h-4 w-4 rounded-full bg-slate-950 text-emerald-400 ${
                            isAltar ? '-rotate-45 -right-1 -top-1' : '-right-1 -top-1'
                          }`}
                        />
                      )}
                    </div>
                    <span
                      className={`mt-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-extrabold shadow ${
                        isAltar
                          ? 'border-amber-400/50 bg-slate-950/95 text-amber-200'
                          : node.routeTypeHint
                            ? 'border-emerald-400/40 bg-slate-950/95 text-emerald-200'
                            : 'border-white/10 bg-slate-950/90 text-slate-100'
                      }`}
                    >
                      {node.routeTypeHint ? `${getTypeZh(node.routeTypeHint)}系` : meta.label}
                      {node.subType ? ` · ${formatSubTypeZh(node.subType)}` : ''}
                    </span>
                  </button>
                );
              })}
            </div>
          );
        })()}
      </div>

      {/* Selected Node Bottom Sheet (WF Style) */}
      {selectedNode && (
        <div className="shrink-0 border-t-2 border-[var(--wf-border-panel)] bg-[var(--wf-bg-panel)] p-3.5 shadow-lg">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-black text-[var(--wf-ink)]">
                {selectedNode.routeTypeHint
                  ? `${getTypeZh(selectedNode.routeTypeHint)}系`
                  : ROOM_META[selectedNode.roomType].label}
                {selectedNode.subType ? ` · ${formatSubTypeZh(selectedNode.subType)}` : ''}
              </h3>
              <p className="mt-0.5 text-xs font-medium text-[var(--wf-ink-muted)]">
                {ROOM_META[selectedNode.roomType].desc}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedNode(null)}
              className="wf-btn wf-btn-slate !rounded-lg px-2.5 py-1 text-xs"
            >
              关闭
            </button>
          </div>

          <div className="mt-3">
            {selectableNodeIds.includes(selectedNode.id) ? (
              <button
                type="button"
                disabled={loading}
                onClick={() => handleEnterNode(selectedNode)}
                className="wf-btn wf-btn-gold h-11 w-full text-sm"
              >
                {loading ? '进入中…' : '进入节点'}
              </button>
            ) : (
              <div className="wf-card py-2.5 text-center text-xs font-bold text-[var(--wf-ink-muted)]">
                {selectedNode.visited ? '已完成' : '请先完成前置高亮节点'}
              </div>
            )}
          </div>
        </div>
      )}

      {confirmAbandon && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0f172a]/55 p-4 backdrop-blur-[2px]">
          <div className="wf-panel w-full max-w-xs p-4 text-[var(--wf-ink)]">
            <h3 className="text-sm font-black">确认放弃本次冒险？</h3>
            <p className="mt-1.5 text-xs font-medium leading-relaxed text-[var(--wf-ink-muted)]">
              当前阶段（{stageLabel}）进度将清空，已收服的原野区图鉴与成就永久保留。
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
          onRunUpdated={setRun}
          onClose={() => setPrepDrawerOpen(false)}
        />
      )}
    </div>
  );
}
