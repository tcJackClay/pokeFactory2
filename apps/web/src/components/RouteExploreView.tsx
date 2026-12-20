import { useEffect, useMemo, useRef, useState } from 'react';
import { getSpeciesZh, getTrainerSpriteUrl } from '@rogue/assets/client';
import { createRogueMon } from '@rogue/battle-adapter/battle';
import {
  applyWildIvCharmDelta,
  createEncounterRng,
  rollWildHeldItemForSpecies,
} from '@rogue/battle-adapter/encounters';
import { getMaxPartySize, getWildChainShinyOdds, getWildIvCharmDelta } from '@rogue/core';
import type {
  BagHealItemId,
  FallenMonRecord,
  RouteBerryTree,
  RouteExploreData,
  RouteGroundItem,
  RouteNodeProgress,
  RouteTrainerSpot,
  RouteWildSpot,
  RunBag,
  RunState,
} from '@rogue/shared';
import { Droplets, EyeOff, HelpCircle, Lock, ShieldAlert, Skull, Swords } from 'lucide-react';
import { BagItemButton } from './BagItemButton';
import { progressUi } from '../data/uiStrings';
import { useBattleEntry } from './BattleEntry';
import { BattleArena, type BattleFinishPayload } from './BattleArena';
import { BattleActionIcon, MedicineFlatIcon, PokeballStatusIcon } from './BattleIcons';
import { PartyMonCard } from './PartyMonCard';
import { PokemonSprite } from './PokemonSprite';
import { ShinyIcon } from './ShinyIcon';
import { UniqueBadge } from './UniqueBadge';
import {
  TACTICAL_INFO_BODY_CLASS,
  TacticalActionConsole,
  TacticalInfoCard,
  TacticalSceneShell,
  TacticalStageFrame,
  TacticalTabBar,
} from './TacticalSceneShell';
import { resolveBattleBiome, triggerHaptic } from './battleStageThemes';
import { battleAudio } from '../utils/battleAudio';
import { getCachedAiConfig } from '../utils/aiConfigClient';
import { withBase, apiFetch } from '../utils/basePath';

interface ActiveSubBattle {
  spotId: string;
  kind: 'WILD' | 'TRAINER';
  enemyName: string;
  enemyTeam: RunState['party'];
  doubles: boolean;
  trainerSprite?: string;
  specialtyType?: string;
  bonusMoney?: number;
  isGatekeeper?: boolean;
  isWildRepeat?: boolean;
}

interface RouteLogEntry {
  id: number;
  kind: 'system' | 'loot' | 'ok' | 'warn';
  text: string;
}

type BushEvent =
  | { id: string; kind: 'wild'; spot: RouteWildSpot }
  | { id: string; kind: 'item'; item: RouteGroundItem }
  | { id: string; kind: 'berry'; berry: RouteBerryTree }
  | { id: string; kind: 'trainer'; spot: RouteTrainerSpot };

type RouteActionTab = 'wild' | 'items' | 'pokemon';

interface RouteExploreViewProps {
  profileId: string;
  run: RunState;
  nodeId: string;
  routeData: RouteExploreData;
  onRunUpdated: (run: RunState) => void;
  onSyncSubStep: (payload: {
    outcome: 'WIN' | 'LOSE' | 'CAUGHT' | 'FLED' | 'LOOT';
    party: RunState['party'];
    bag: RunBag;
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
    progress?: RouteNodeProgress;
    aiBattleReport?: import('@rogue/shared').AiBattleReport;
  }) => Promise<{ ok: boolean; releasedMons: FallenMonRecord[]; error?: string; capture?: string }>;
  onLeaveRoute: () => void;
  onOpenPrep: () => void;
  wildIvFloorBonus?: number;
  readyEvoCount?: number;
  progressSyncTarget?: number;
  laggingProgressCount?: number;
  busySync?: boolean;
  onSyncProgressLevel?: () => void;
  onOpenEvoModal?: () => void;
  onBallCountChange?: (count: number) => void;
  caughtSpeciesIds?: string[];
  playerHabitPrior?: import('@rogue/shared').AiPlayerModelSnapshot;
}

const ROUTE_HEAL_ITEMS: Array<{
  id: BagHealItemId;
  label: string;
  amount: number;
  cureStatus?: boolean;
  revive?: boolean;
  restorePp?: boolean;
}> = [
  { id: 'potion', label: '伤药 +20', amount: 20 },
  { id: 'super-potion', label: '好伤药 +50', amount: 50 },
  { id: 'hyper-potion', label: '厉害伤药 +120', amount: 120 },
  { id: 'max-potion', label: '全满药', amount: 9999 },
  { id: 'full-restore', label: '全复药', amount: 9999, cureStatus: true },
  { id: 'full-heal', label: '万灵药', amount: 0, cureStatus: true },
  { id: 'revive', label: '活力碎片', amount: 0, revive: true },
  { id: 'max-revive', label: '活力块', amount: 9999, revive: true },
  { id: 'ether', label: 'PP 单项 +10', amount: 10, restorePp: true },
  { id: 'max-ether', label: 'PP 单项全补', amount: 0, restorePp: true },
  { id: 'max-elixir', label: 'PP 全招全补', amount: 0, restorePp: true },
];

function PixelTallGrassArt({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 48 30"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className={`pixelated ${className}`}
    >
      {/* Ground contact shadow */}
      <rect x="4" y="26" width="40" height="3" fill="#0b1f14" fillOpacity="0.48" />
      <rect x="7" y="25" width="34" height="3" fill="#102a1c" fillOpacity="0.62" />

      {/* Back row darker tall grass blades */}
      <path
        d="M6 25 V14 H8 V11 H10 V14 H12 V9 H14 V13 H16 V11 H18 V15 H20 V10 H22 V7 H24 V11 H26 V8 H28 V13 H30 V10 H32 V14 H34 V9 H36 V13 H38 V11 H40 V15 H42 V25 Z"
        fill="#14532d"
      />
      <rect x="8" y="10" width="2" height="1" fill="#0c2918" />
      <rect x="12" y="8" width="2" height="1" fill="#0c2918" />
      <rect x="22" y="6" width="2" height="1" fill="#0c2918" />
      <rect x="26" y="7" width="2" height="1" fill="#0c2918" />
      <rect x="34" y="8" width="2" height="1" fill="#0c2918" />
      <rect x="38" y="10" width="2" height="1" fill="#0c2918" />

      {/* Mid row rich emerald tall grass */}
      <path
        d="M3 26 V17 H5 V14 H7 V17 H9 V13 H11 V16 H13 V12 H15 V17 H17 V14 H19 V11 H21 V15 H23 V10 H25 V14 H27 V11 H29 V16 H31 V13 H33 V11 H35 V16 H37 V13 H39 V16 H41 V14 H43 V17 H45 V26 Z"
        fill="#16a34a"
      />

      {/* Front row bright sunlit emerald blades */}
      <path
        d="M5 26 V20 H7 V17 H9 V21 H11 V16 H13 V20 H15 V18 H17 V21 H19 V15 H21 V19 H23 V14 H25 V19 H27 V16 H29 V20 H31 V17 H33 V21 H35 V15 H37 V19 H39 V17 H41 V21 H43 V26 Z"
        fill="#22c55e"
      />

      {/* Sunlit pixel tip highlights + firefly sparkle */}
      <rect x="7" y="17" width="2" height="2" fill="#86efac" />
      <rect x="11" y="16" width="2" height="2" fill="#86efac" />
      <rect x="19" y="15" width="2" height="2" fill="#bbf7d0" />
      <rect x="23" y="14" width="2" height="2" fill="#bbf7d0" />
      <rect x="27" y="16" width="2" height="2" fill="#86efac" />
      <rect x="35" y="15" width="2" height="2" fill="#bbf7d0" />
      <rect x="39" y="17" width="2" height="2" fill="#86efac" />
      <rect x="15" y="6" width="2" height="2" fill="#fef08a" fillOpacity="0.9" />
      <rect x="33" y="4" width="2" height="2" fill="#fef08a" fillOpacity="0.85" />

      {/* Layered base crevices */}
      <rect x="8" y="23" width="2" height="3" fill="#14532d" />
      <rect x="16" y="22" width="2" height="4" fill="#14532d" />
      <rect x="24" y="23" width="2" height="3" fill="#14532d" />
      <rect x="32" y="22" width="2" height="4" fill="#14532d" />
      <rect x="39" y="23" width="2" height="3" fill="#14532d" />
    </svg>
  );
}

function mapWeatherHintToCode(hint?: string): string | undefined {
  if (!hint) return undefined;
  if (hint.includes('雨')) return 'raindance';
  if (hint.includes('沙')) return 'sandstorm';
  if (hint.includes('雪')) return 'hail';
  if (hint.includes('烈日') || hint.includes('大晴')) return 'sunnyday';
  return undefined;
}

function buildShuffledBushDeck(routeData: RouteExploreData, seedStr: string): BushEvent[] {
  const deck: BushEvent[] = [
    ...routeData.wildSpots.map((spot) => ({ id: spot.id, kind: 'wild' as const, spot })),
    ...routeData.groundItems.map((item) => ({ id: item.id, kind: 'item' as const, item })),
    ...(routeData.berryTree
      ? [{ id: routeData.berryTree.id, kind: 'berry' as const, berry: routeData.berryTree }]
      : []),
    ...routeData.trainerSpots.map((spot) => ({ id: spot.id, kind: 'trainer' as const, spot })),
  ];

  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  for (let i = deck.length - 1; i > 0; i--) {
    h ^= h << 13;
    h ^= h >>> 17;
    h ^= h << 5;
    const j = Math.abs(h) % (i + 1);
    const tmp = deck[i];
    deck[i] = deck[j];
    deck[j] = tmp;
  }
  return deck;
}

/**
 * Full-Bleed Immersive Route Exploration View (Redesigned Commercial Mobile Layout):
 * - Expansive upper pixel meadow stage seamlessly fading into the dark/light lower console.
 * - Prominent 16-bit Pixel Tall Grass Patch centered in the meadow as the primary interactive object.
 * - LARGE, thumb-friendly Wild Species Discovery cards ("?" -> 52px Pokémon sprite + Name/Lv)
 *   for instant repeat battles without re-rolling the bush.
 * - Compact translucent Route Info strip + Bottom thumb-zone dock ("宝可梦 >" | "道具 >" | "离开路线 >>")
 *   opening clean bottom sheets with zero dead space.
 */
export function RouteExploreView({
  profileId,
  run,
  nodeId,
  routeData,
  onRunUpdated,
  onSyncSubStep,
  onLeaveRoute,
  onOpenPrep,
  wildIvFloorBonus = 0,
  readyEvoCount = 0,
  progressSyncTarget,
  laggingProgressCount = 0,
  busySync = false,
  onSyncProgressLevel,
  onOpenEvoModal,
  onBallCountChange,
  caughtSpeciesIds,
  playerHabitPrior,
}: RouteExploreViewProps) {
  const savedProgress = run.routeProgressByNode?.[nodeId];
  const bushDeck = useMemo(
    () => buildShuffledBushDeck(routeData, `${run.seed}-${nodeId}-${routeData.routeTitle}`),
    [routeData, nodeId, run.seed]
  );

  const [routeTab, setRouteTab] = useState<RouteActionTab>('wild');
  const [deckCursor, setDeckCursor] = useState(() => savedProgress?.deckCursor ?? 0);
  const [discoveredWildIds, setDiscoveredWildIds] = useState<string[]>(
    () => savedProgress?.discoveredWildIds ?? []
  );
  const [consumedSpotIds, setConsumedSpotIds] = useState<string[]>(
    () => savedProgress?.consumedSpotIds ?? []
  );
  const [wildRepeatCounts, setWildRepeatCounts] = useState<Record<string, number>>(
    () => savedProgress?.wildRepeatCounts ?? {}
  );
  const [activeTrainerEncounter, setActiveTrainerEncounter] = useState<RouteTrainerSpot | null>(null);
  const [clearedTrainerIds, setClearedTrainerIds] = useState<string[]>(
    () => savedProgress?.clearedTrainerIds ?? []
  );
  const [confirmGatekeeper, setConfirmGatekeeper] = useState(false);
  const [activeBattle, setActiveBattle] = useState<ActiveSubBattle | null>(null);
  const [recentFallen, setRecentFallen] = useState<FallenMonRecord[]>([]);
  const [busyAction, setBusyAction] = useState(false);
  const [bushRustle, setBushRustle] = useState(false);
  const [spottingId, setSpottingId] = useState<string | null>(null);
  const spottingTimerRef = useRef<number | null>(null);
  const [failedTrainerImgs, setFailedTrainerImgs] = useState<Record<string, boolean>>({});
  const repeatSeqRef = useRef(1);
  const battleEntry = useBattleEntry(
    run, JSON.stringify([nodeId, deckCursor, activeTrainerEncounter?.id, confirmGatekeeper, routeTab]),
    busyAction || busySync || !!spottingId || !!activeBattle,
  );

  useEffect(() => {
    return () => {
      if (spottingTimerRef.current !== null) {
        window.clearTimeout(spottingTimerRef.current);
      }
    };
  }, [run.id, nodeId]);

  useEffect(() => {
    if (!confirmGatekeeper) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setConfirmGatekeeper(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [confirmGatekeeper]);

  const visibleWildSpots = useMemo(
    () =>
      routeData.wildSpots
        .filter((s) => !(s.isRoamer && (consumedSpotIds.includes(s.id) || run.roamer?.caughtOrDefeated)))
        .map((s) =>
          consumedSpotIds.includes(s.id) && (s.mon.shiny || s.mon.uniqueMeta)
            ? { ...s, mon: { ...s.mon, shiny: false, uniqueMeta: undefined } }
            : s
        ),
    [routeData.wildSpots, consumedSpotIds, run.roamer?.caughtOrDefeated]
  );

  const logSeqRef = useRef(2);
  const logEndRef = useRef<HTMLDivElement | null>(null);
  const [logs, setLogs] = useState<RouteLogEntry[]>(() => {
    const init: RouteLogEntry[] = [
      {
        id: 1,
        kind: 'system',
        text: `进入 ${routeData.routeTitle}`,
      },
    ];
    if (routeData.gatekeeperRival) {
      init.push({
        id: 2,
        kind: 'warn',
        text: routeData.gatekeeperRival.rivalDialogueZh
          ? `${routeData.gatekeeperRival.enemyName}：「${routeData.gatekeeperRival.rivalDialogueZh}」`
          : `守门劲敌：${routeData.gatekeeperRival.enemyName}`,
      });
    }
    return init;
  });

  const appendLog = (kind: RouteLogEntry['kind'], text: string) => {
    logSeqRef.current += 1;
    setLogs((prev) => [...prev, { id: logSeqRef.current, kind, text }]);
  };

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [logs.length]);

  const gatekeeper = routeData.gatekeeperRival;
  const gatekeeperBlocking = Boolean(gatekeeper && !clearedTrainerIds.includes(gatekeeper.id));
  const remainingBushCount = Math.max(0, bushDeck.length - deckCursor);
  const biome = resolveBattleBiome(
    'ROUTE',
    'WILD',
    routeData.ecologyTypes?.[0],
    run.stage,
    `${run.seed}-${nodeId}`
  );
  const stageWeather = mapWeatherHintToCode(routeData.weatherHint);

  const launchWildBattle = (spot: RouteWildSpot, isRepeat: boolean) => {
    const alreadyConsumed = consumedSpotIds.includes(spot.id);
    if (spot.isRoamer && (alreadyConsumed || run.roamer?.caughtOrDefeated)) {
      appendLog('system', '游走传说已经离开了这片区域');
      return;
    }
    const nextRep = (wildRepeatCounts[spot.id] ?? 0) + 1;
    repeatSeqRef.current += 1;
    const isFreshRoll = isRepeat || alreadyConsumed;

    let encounterMon: RunState['party'][number];
    if (!isFreshRoll) {
      // First encounter on this spot uses the exact server-rolled individual (1-time shiny / Unique Signal / Roamer)
      encounterMon = {
        ...structuredClone(spot.mon),
        uid: `${spot.mon.uid}-enc-0`,
        currentHp: spot.isRoamer ? spot.mon.currentHp : spot.mon.maxHp,
        status: spot.isRoamer ? spot.mon.status : ('' as const),
      };
    } else {
      // Repeat encounters ALWAYS roll a fresh deterministic individual — NEVER clone initial shiny or Unique Signal!
      const chainCount =
        run.wildChain?.speciesId === spot.mon.speciesId ? run.wildChain.count : 0;
      const effectiveOdds = getWildChainShinyOdds(chainCount, Boolean(run.shinyResearch));
      const repRng = createEncounterRng(`${run.seed}-${nodeId}-${spot.id}-rep-${nextRep}`);
      const repItemRng = createEncounterRng(`${run.seed}-${nodeId}-${spot.id}-rep-${nextRep}-item`);
      const effectiveShinyRate = Math.min(0.25, (1 / Math.max(1, effectiveOdds)) * (run.cardShinyMult ?? 1));
      const rolledShiny = repRng() < effectiveShinyRate;
      encounterMon = createRogueMon({
        speciesId: spot.mon.speciesId,
        level: spot.mon.level,
        shiny: rolledShiny,
        minIv: Math.min(31, 8 + Math.max(0, Math.min(12, wildIvFloorBonus))),
        item: rollWildHeldItemForSpecies(spot.mon.speciesId, repItemRng, 'ROUTE'),
        rng: repRng,
      });
      const ivDelta = getWildIvCharmDelta(run.activeCharms, run.activeCurses);
      if (ivDelta) applyWildIvCharmDelta(encounterMon, ivDelta);
    }

    setWildRepeatCounts((prev) => ({ ...prev, [spot.id]: nextRep }));
    setConsumedSpotIds((prev) => (prev.includes(spot.id) ? prev : [...prev, spot.id]));
    setDiscoveredWildIds((prev) => (prev.includes(spot.id) ? prev : [...prev, spot.id]));
    setActiveBattle({
      spotId: spot.id,
      kind: 'WILD',
      enemyName: `${spot.isRoamer ? '游走传说' : '野生'} ${getSpeciesZh(encounterMon.speciesId, encounterMon.name)}`,
      enemyTeam: [encounterMon],
      doubles: false,
      isWildRepeat: isFreshRoll,
    });
    return encounterMon;
  };

  const launchTrainerBattle = (spot: RouteTrainerSpot) => {
    setActiveTrainerEncounter(null);
    setActiveBattle({
      spotId: spot.id,
      kind: 'TRAINER',
      enemyName: spot.enemyName,
      enemyTeam: spot.enemyTeam,
      doubles: spot.doubles && run.party.filter((m) => m.currentHp > 0).length >= 2,
      trainerSprite: spot.trainerSprite,
      specialtyType: spot.specialtyType,
      bonusMoney: spot.rewardMoney,
      isGatekeeper: Boolean(spot.isGatekeeper),
    });
  };

  const handleTapBush = async () => {
    if (busyAction || busySync || spottingId || activeTrainerEncounter) return;

    setBushRustle(true);
    triggerHaptic(14);
    window.setTimeout(() => setBushRustle(false), 240);

    if (remainingBushCount <= 0) {
      const repeatablePool = visibleWildSpots.filter((s) => !s.isRoamer);
      if (repeatablePool.length > 0) {
        battleEntry.request(() => {
          const pickRng = createEncounterRng(`${run.seed}-${nodeId}-bush-extra-${repeatSeqRef.current}`);
          const picked = repeatablePool[Math.floor(pickRng() * repeatablePool.length)];
          const spawned = launchWildBattle(picked, true);
          appendLog(
            spawned?.shiny ? 'ok' : 'system',
            `${spawned?.shiny ? '★ 闪光野生 ' : '野生 '}${getSpeciesZh(picked.mon.speciesId, picked.mon.name)} Lv.${picked.mon.level} 出现`
          );
        });
      } else {
        appendLog('system', '草丛已无动静');
      }
      return;
    }

    // Advance past any already-claimed items / cleared trainers / consumed roamers (F5 resume safe)
    const claimedItems = savedProgress?.claimedItemIds ?? [];
    const claimedEvents = savedProgress?.claimedEventIds ?? [];
    let cursor = deckCursor;
    while (cursor < bushDeck.length) {
      const cand = bushDeck[cursor];
      if (cand.kind === 'item' && claimedItems.includes(cand.item.id)) {
        cursor += 1;
        continue;
      }
      if (cand.kind === 'berry' && claimedEvents.includes(cand.berry.id)) {
        cursor += 1;
        continue;
      }
      if (cand.kind === 'trainer' && clearedTrainerIds.includes(cand.spot.id)) {
        cursor += 1;
        continue;
      }
      if (cand.kind === 'wild' && cand.spot.isRoamer && (consumedSpotIds.includes(cand.spot.id) || run.roamer?.caughtOrDefeated)) {
        cursor += 1;
        continue;
      }
      break;
    }
    const nextEvent = bushDeck[cursor];
    if (!nextEvent) {
      setDeckCursor(bushDeck.length);
      appendLog('system', '草丛已探索完毕，再次点击可继续搜寻野生宝可梦');
      return;
    }

    const nextCursor = cursor + 1;
    if (nextEvent.kind === 'wild') {
      battleEntry.request(() => {
        setDeckCursor(nextCursor);
        const spot = nextEvent.spot;
        const alreadySeen = consumedSpotIds.includes(spot.id);
        appendLog(
          'system',
          `野生 ${!alreadySeen && spot.mon.shiny ? '★ ' : ''}${getSpeciesZh(
            spot.mon.speciesId,
            spot.mon.name
          )} Lv.${spot.mon.level} 出现`
        );
        launchWildBattle(spot, alreadySeen);
      });
      return;
    }

    setBusyAction(true);
    try {
      if (nextEvent.kind === 'trainer') {
        setDeckCursor(nextCursor);
        const spot = nextEvent.spot;
        setActiveTrainerEncounter(spot);
        appendLog('warn', `遭遇巡逻：${spot.enemyName}`);
      } else if (nextEvent.kind === 'item') {
        const item = nextEvent.item;
        const nextBag = structuredClone(run.bag);
        let moneyDelta = 0;
        if (item.kind === 'ball') {
          const key = item.itemKey as keyof RunBag['balls'];
          nextBag.balls[key] = (nextBag.balls[key] ?? 0) + item.count;
        } else if (item.kind === 'heal') {
          const key = item.itemKey as keyof RunBag['heals'];
          nextBag.heals[key] = (nextBag.heals[key] ?? 0) + item.count;
        } else if (item.kind === 'held_item') {
          nextBag.heldItems = nextBag.heldItems ?? {};
          nextBag.heldItems[item.itemKey] = (nextBag.heldItems[item.itemKey] ?? 0) + item.count;
        } else if (item.kind === 'tm') {
          nextBag.tms = nextBag.tms ?? {};
          nextBag.tms[item.itemKey] = 1;
        } else if (item.kind === 'tr') {
          nextBag.trs = nextBag.trs ?? {};
          nextBag.trs[item.itemKey] = (nextBag.trs[item.itemKey] ?? 0) + item.count;
        } else if (item.kind === 'evo_item') {
          nextBag.evoItems = nextBag.evoItems ?? {};
          nextBag.evoItems[item.itemKey] = (nextBag.evoItems[item.itemKey] ?? 0) + item.count;
        } else if (item.kind === 'money') {
          moneyDelta = item.count;
        }
        const syncRes = await onSyncSubStep({
          outcome: 'LOOT',
          party: run.party,
          bag: nextBag,
          moneyDelta,
          claimedItemId: item.id,
          progress: { deckCursor: nextCursor, discoveredWildIds, consumedSpotIds, wildRepeatCounts },
        });
        if (!syncRes.ok) {
          appendLog('warn', syncRes.error || '同步拾取道具失败，请重试');
          return;
        }
        battleAudio.playHeal();
        setDeckCursor(nextCursor);
        appendLog('loot', `捡到「${item.nameZh}」`);
      } else if (nextEvent.kind === 'berry') {
        const berry = nextEvent.berry;
        const nextBag = structuredClone(run.bag);
        nextBag.heldItems = nextBag.heldItems ?? {};
        const qty = Math.max(1, berry.count ?? 1);
        nextBag.heldItems[berry.berryKey] = (nextBag.heldItems[berry.berryKey] ?? 0) + qty;
        const syncRes = await onSyncSubStep({
          outcome: 'LOOT',
          party: run.party,
          bag: nextBag,
          moneyDelta: 0,
          claimedEventId: berry.id,
          progress: { deckCursor: nextCursor, discoveredWildIds, consumedSpotIds, wildRepeatCounts },
        });
        if (!syncRes.ok) {
          appendLog('warn', syncRes.error || '同步采摘树果失败，请重试');
          return;
        }
        battleAudio.playHeal();
        setDeckCursor(nextCursor);
        appendLog('loot', `采摘「${berry.nameZh}」`);
      }
    } finally {
      setBusyAction(false);
    }
  };

  const handleEvadeActiveTrainer = () => {
    if (!activeTrainerEncounter || spottingId) return;
    const spot = activeTrainerEncounter;
    const chance = spot.evadeChance ?? 68;
    const roll = Math.random() * 100;
    if (roll < chance) {
      triggerHaptic(12);
      setActiveTrainerEncounter(null);
      appendLog('ok', `绕行避开 ${spot.enemyName}`);
    } else {
      triggerHaptic([25, 40, 25]);
      setSpottingId(spot.id);
      appendLog('warn', `被 ${spot.enemyName} 发现！`);
      if (spottingTimerRef.current !== null) {
        window.clearTimeout(spottingTimerRef.current);
      }
      spottingTimerRef.current = window.setTimeout(() => {
        spottingTimerRef.current = null;
        setSpottingId(null);
        launchTrainerBattle(spot);
      }, 600);
    }
  };

  const handleSetLeadMon = async (index: number) => {
    if (index === 0 || busyAction || !run.party[index] || run.party[index].currentHp <= 0) return;
    setBusyAction(true);
    try {
      const nextParty = structuredClone(run.party);
      const picked = nextParty[index];
      // Consistent with server /reorder-party: swap slot 0 and target slot
      [nextParty[0], nextParty[index]] = [nextParty[index], nextParty[0]];
      const syncRes = await onSyncSubStep({
        outcome: 'LOOT',
        party: nextParty,
        bag: run.bag,
        moneyDelta: 0,
      });
      if (!syncRes.ok) {
        appendLog('warn', syncRes.error || '切换首发失败');
        return;
      }
      appendLog('system', `首发：${getSpeciesZh(picked.speciesId, picked.name)}`);
    } finally {
      setBusyAction(false);
    }
  };

  const flaskCharges = run.flaskCharges ?? 3;
  const flaskMaxCharges = run.flaskMaxCharges ?? 3;
  const partyNeedsHeal = run.party.some(
    (m) => m.currentHp > 0 && (m.currentHp < m.maxHp || Boolean(m.status) || m.moves.some((mv) => mv.pp < mv.maxPp))
  );

  const handleUseFlask = async () => {
    if (busyAction || flaskCharges <= 0 || !partyNeedsHeal || !profileId) return;
    setBusyAction(true);
    try {
      const res = await apiFetch(`/api/runs/${profileId}/use-flask`, { method: 'POST' });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; run?: RunState; error?: string };
      if (!res.ok || !data.run) {
        appendLog('system', data.error || '当前无法使用疗伤水壶');
        return;
      }
      battleAudio.playHeal();
      onRunUpdated(data.run);
      appendLog(
        'ok',
        `水壶满恢复（${data.run.flaskCharges ?? 0}/${data.run.flaskMaxCharges ?? 3}）`
      );
    } catch {
      appendLog('warn', '网络异常，使用疗伤水壶失败');
    } finally {
      setBusyAction(false);
    }
  };

  const handleUseRouteHeal = async (itemDef: (typeof ROUTE_HEAL_ITEMS)[number]) => {
    const count = run.bag.heals[itemDef.id] ?? 0;
    if (count <= 0 || busyAction) return;

    const nextParty = structuredClone(run.party);
    let target: (typeof nextParty)[number] | undefined;

    if (itemDef.revive) {
      target = nextParty.find((m) => m.currentHp <= 0);
    } else if (itemDef.restorePp) {
      target = nextParty.find((m) => m.moves.some((mv) => mv.pp < mv.maxPp));
    } else {
      target = nextParty.find(
        (m) =>
          m.currentHp > 0 &&
          ((itemDef.amount > 0 && m.currentHp < m.maxHp) || (itemDef.cureStatus && Boolean(m.status)))
      );
    }

    if (!target) {
      appendLog('system', `无需使用 ${itemDef.label}`);
      return;
    }

    setBusyAction(true);
    try {
      const nextBag = structuredClone(run.bag);
      nextBag.heals[itemDef.id] = Math.max(0, count - 1);

      if (itemDef.revive) {
        target.currentHp =
          itemDef.id === 'max-revive' ? target.maxHp : Math.max(1, Math.floor(target.maxHp / 2));
        target.status = '';
      } else if (itemDef.restorePp) {
        if (itemDef.id === 'ether') {
          const mv = target.moves.find((m) => m.pp < m.maxPp) ?? target.moves[0];
          if (mv) mv.pp = Math.min(mv.maxPp, mv.pp + 10);
        } else if (itemDef.id === 'max-ether') {
          const mv = target.moves.find((m) => m.pp < m.maxPp) ?? target.moves[0];
          if (mv) mv.pp = mv.maxPp;
        } else {
          target.moves.forEach((mv) => (mv.pp = mv.maxPp));
        }
      } else {
        if (itemDef.amount > 0) {
          target.currentHp = Math.min(target.maxHp, target.currentHp + itemDef.amount);
        }
        if (itemDef.cureStatus) target.status = '';
      }

      const syncRes = await onSyncSubStep({
        outcome: 'LOOT',
        party: nextParty,
        bag: nextBag,
        moneyDelta: 0,
      });
      if (!syncRes.ok) {
        appendLog('warn', syncRes.error || '使用药品同步失败');
        return;
      }
      battleAudio.playHeal();
      appendLog('ok', `${getSpeciesZh(target.speciesId, target.name)} 使用 ${itemDef.label}`);
    } finally {
      setBusyAction(false);
    }
  };

  const handleSubBattleFinish = async (result: BattleFinishPayload) => {
    if (!activeBattle) return;
    const spotId = activeBattle.spotId;
    const isGatekeeperWin = Boolean(activeBattle.isGatekeeper && result.outcome === 'WIN');
    const nextConsumed = consumedSpotIds.includes(spotId) ? consumedSpotIds : [...consumedSpotIds, spotId];
    const nextCleared =
      activeBattle.kind === 'TRAINER' && result.outcome === 'WIN' && !clearedTrainerIds.includes(spotId)
        ? [...clearedTrainerIds, spotId]
        : clearedTrainerIds;

    const syncRes = await onSyncSubStep({
      outcome: result.outcome,
      party: result.syncedParty,
      bag: result.bag,
      moneyDelta: result.moneyReward,
      caughtMon: result.caughtMon,
      battleKind: activeBattle.kind,
      wildSpeciesId: activeBattle.kind === 'WILD' ? activeBattle.enemyTeam[0]?.speciesId : undefined,
      roamerRemainingHp: result.enemyLeadRemainingHp,
      roamerRemainingStatus: result.enemyLeadStatus,
      isRivalGatekeeper: activeBattle.isGatekeeper,
      faintedInBattle: result.faintedInBattle,
      faintedPlayerUids: result.faintedPlayerUids,
      gimmickCharges: result.gimmickCharges,
      clearedTrainerId: activeBattle.kind === 'TRAINER' && result.outcome === 'WIN' ? spotId : undefined,
      aiBattleReport: result.aiBattleReport,
      progress: {
        deckCursor,
        discoveredWildIds,
        consumedSpotIds: nextConsumed,
        wildRepeatCounts,
      },
    });
    if (!syncRes.ok) {
      const msg = syncRes.error || '战果同步失败，请检查网络后重试';
      appendLog('warn', msg);
      throw new Error(msg);
    }
    if (syncRes.releasedMons.length > 0) {
      setRecentFallen(syncRes.releasedMons);
    }
    setConsumedSpotIds(nextConsumed);
    if (activeBattle.kind === 'TRAINER' && result.outcome === 'WIN') {
      setClearedTrainerIds(nextCleared);
    }
    setActiveBattle(null);

    if (isGatekeeperWin) {
      battleAudio.playHeal();
      const chargeDropNote = (run.enabledGimmicks?.length ?? 0) > 0 ? ' · 获得星愿充能核 ×1' : '';
      appendLog(
        'ok',
        `击败 ${activeBattle.enemyName} · 出口解封 · ${run.healingFlaskEnabled ? '存活队友 +50% HP' : '全队满恢复'}${chargeDropNote}`
      );
    } else if (result.outcome === 'CAUGHT' && result.caughtMon) {
      appendLog(
        'ok',
        `${result.caughtMon.shiny ? '★ 闪光 ' : ''}${getSpeciesZh(result.caughtMon.speciesId, result.caughtMon.name)} · ${syncRes.capture ?? progressUi.checkCapture}`
      );
    } else if (result.outcome === 'WIN') {
      appendLog(
        'ok',
        result.moneyReward > 0
          ? `战胜 ${activeBattle.enemyName} +₽${result.moneyReward}`
          : `战胜 ${activeBattle.enemyName}`
      );
    } else if (result.outcome === 'FLED') {
      appendLog('system', '脱离战斗');
    }
  };

  if (activeBattle) {
    return (
      <BattleArena
        titleBadge={`${routeData.routeTitle} · ${activeBattle.enemyName}`}
        roomType="ROUTE"
        initialParty={run.party}
        enemyTeam={activeBattle.enemyTeam}
        initialBag={run.bag}
        onBallCountChange={onBallCountChange}
        config={{
          kind: activeBattle.kind,
          enemyName: activeBattle.enemyName,
          levelCap: run.levelCap,
          softLevelCap: run.softLevelCap ?? run.levelCap,
          stage: run.stage,
          difficulty: run.difficulty,
          speciesCatchCounts: run.speciesCatchCounts,
          caughtSpeciesIds,
          overLevel: Boolean(run.configLab?.overLevel),
          evGain: run.configLab?.evGain ?? true,
          doubles: activeBattle.doubles,
          releaseFainted: Boolean(run.configLab?.releaseOnFaint),
          maxPartySize: getMaxPartySize(run.activeCurses),
          trainerSprite: activeBattle.trainerSprite,
          specialtyType: activeBattle.specialtyType ?? routeData.ecologyTypes?.[0],
          initialWeather: stageWeather,
          activeCharms: run.activeCharms,
          activeCurses: run.activeCurses,
          enabledGimmicks: run.enabledGimmicks,
          enemyGimmicksEnabled: Boolean(run.enemyGimmicksEnabled),
          gimmickCharges: run.gimmickCharges,
          isKeyBattle: Boolean(activeBattle.isGatekeeper),
          battleRole: activeBattle.isGatekeeper ? 'RIVAL' : 'OTHER',
          aiConfig: getCachedAiConfig(),
          aiProfileId: profileId,
          initialPlayerIntel: activeBattle.isGatekeeper ? run.rivalIntel : undefined,
          playerHabitPrior: activeBattle.isGatekeeper ? playerHabitPrior : undefined,
          wildCaptureBonusMult: run.wildCaptureBonusMult,
          cardExpMult: run.cardExpMult,
          trainerBountyMult: run.cardBountyMult,
          battleSeed: `${run.seed}-${nodeId}-${activeBattle.spotId}-r${wildRepeatCounts[activeBattle.spotId] ?? 0}`,
          expAll: run.configLab?.expAll ?? true,
        }}
        onFinish={handleSubBattleFinish}
      />
    );
  }

  const totalBalls = Object.values(run.bag.balls).reduce((s, n) => s + (n ?? 0), 0);
  const totalHeals = ROUTE_HEAL_ITEMS.reduce((s, it) => s + (run.bag.heals[it.id] ?? 0), 0);
  const isTwoRowWildGrid = visibleWildSpots.length > 3;

  return (
    <TacticalSceneShell
      stage={
        <TacticalStageFrame
          bgImage={biome.bgImage}
          bgAlt={biome.labelZh}
          biomeId={biome.id}
          bgFilter={biome.bgFilter}
          atmosphereGradient={biome.atmosphereGradient}
          horizonGlow={biome.horizonGlow}
          weather={stageWeather}
        >
          {/* Top Overlay Inside Canvas: Route Title (Left) + Gatekeeper / Prep (Right) */}
          <div className="relative z-20 flex flex-wrap items-center justify-between gap-1.5 px-2.5 pt-2">
            <div className="flex min-w-0 items-center gap-1">
              <span className="truncate rounded-md border border-white/15 bg-slate-950/75 px-2 py-0.5 text-[10.5px] font-bold text-slate-100 shadow">
                {routeData.routeTitle}
              </span>
              {stageWeather && routeData.weatherHint && (
                <span className="shrink-0 rounded-md border border-sky-400/40 bg-slate-950/75 px-1.5 py-0.5 text-[9.5px] font-bold text-sky-200 shadow">
                  {routeData.weatherHint.slice(0, 2)}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-end gap-1">
              {run.wildChain && run.wildChain.count > 0 && (
                <span className="font-pixel-num flex items-center gap-1 rounded-md border border-amber-400/55 bg-slate-950/85 px-1.5 py-0.5 text-[10px] font-black text-amber-300 shadow">
                  <PokemonSprite
                    speciesId={run.wildChain.speciesId}
                    variant="gen5"
                    className="h-5 w-5 object-contain"
                  />
                  <ShinyIcon className="h-3 w-3 shrink-0" />
                  <span>×{run.wildChain.count}</span>
                </span>
              )}
              {gatekeeperBlocking && (
                <span className="flex items-center gap-1 rounded-md border border-rose-400/50 bg-rose-950/85 px-2 py-0.5 text-[10px] font-bold text-rose-200 shadow">
                  <ShieldAlert className="h-3 w-3" />
                  守门劲敌
                </span>
              )}
              {laggingProgressCount > 0 && progressSyncTarget && onSyncProgressLevel && (
                <button
                  type="button"
                  disabled={busyAction || busySync || Boolean(spottingId)}
                  onClick={onSyncProgressLevel}
                  className="rounded-md border border-sky-400/50 bg-slate-950/80 px-2 py-0.5 text-[10px] font-bold text-sky-300 shadow active:scale-95 disabled:opacity-50"
                >
                  同步Lv.{progressSyncTarget}
                </button>
              )}
              {readyEvoCount > 0 && onOpenEvoModal && (
                <button
                  type="button"
                  disabled={busyAction || busySync || Boolean(spottingId)}
                  onClick={onOpenEvoModal}
                  className="rounded-md border border-amber-400/60 bg-slate-950/85 px-2 py-0.5 text-[10px] font-bold text-amber-300 shadow active:scale-95 disabled:opacity-50"
                >
                  进化({readyEvoCount})
                </button>
              )}
              <button
                type="button"
                disabled={busyAction || busySync || Boolean(spottingId)}
                onClick={onOpenPrep}
                className="rounded-md border border-emerald-400/45 bg-slate-950/80 px-2 py-0.5 text-[10.5px] font-bold text-emerald-300 shadow active:scale-95 disabled:opacity-50"
              >
                整备
              </button>
            </div>
          </div>

          {/* Center Stage Hero: Pure 16-Bit Pixel Tall Grass Patch OR Patrolling Trainer */}
          <div className="relative z-10 flex flex-1 items-center justify-center px-3 pb-2">
            {activeTrainerEncounter ? (
              <div className="flex items-center gap-3 rounded-2xl border border-amber-400/60 bg-[#0d121d]/90 px-3.5 py-2.5 backdrop-blur-md shadow-xl">
                {activeTrainerEncounter.trainerSprite && !failedTrainerImgs[activeTrainerEncounter.id] ? (
                  <img
                    src={withBase(getTrainerSpriteUrl(activeTrainerEncounter.trainerSprite))}
                    alt={activeTrainerEncounter.enemyName}
                    onError={() =>
                      setFailedTrainerImgs((prev) => ({ ...prev, [activeTrainerEncounter.id]: true }))
                    }
                    className="pixelated h-14 w-14 shrink-0 object-contain"
                  />
                ) : (
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center text-amber-300">
                    <Swords className="h-7 w-7" />
                  </div>
                )}
                <div className="min-w-0">
                  <div className="truncate text-xs font-extrabold text-white">
                    {activeTrainerEncounter.enemyName}
                  </div>
                  <div className="mt-0.5 text-[10.5px] text-slate-300">
                    {activeTrainerEncounter.enemyTeam.length} 只宝可梦
                    {activeTrainerEncounter.rewardMoney > 0 ? ` · +₽${activeTrainerEncounter.rewardMoney}` : ''}
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <button
                      type="button"
                      disabled={Boolean(spottingId)}
                      onClick={() => battleEntry.request(handleEvadeActiveTrainer, true)}
                      className="flex h-8 items-center gap-1 rounded-lg border border-white/20 bg-slate-800 px-2.5 text-[11px] font-bold text-slate-200 active:bg-slate-700"
                    >
                      <EyeOff className="h-3.5 w-3.5" />
                      绕行 {activeTrainerEncounter.evadeChance ?? 68}%
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(spottingId)}
                      onClick={() => battleEntry.request(() => launchTrainerBattle(activeTrainerEncounter))}
                      className="h-8 rounded-lg bg-rose-500 px-3.5 text-[11px] font-black text-white active:bg-rose-400"
                    >
                      迎战
                    </button>
                  </div>
                </div>
              </div>
            ) : confirmGatekeeper && gatekeeper ? (
              <div className="flex items-center gap-3 rounded-2xl border border-rose-400/50 bg-[#1a0b12]/92 px-3.5 py-2.5 shadow-xl backdrop-blur-sm">
                <div className="min-w-0">
                  <div className="truncate text-xs font-extrabold text-rose-200">
                    守门劲敌 · {gatekeeper.enemyName}
                  </div>
                  <div className="mt-0.5 text-[10.5px] text-slate-300">
                    {gatekeeper.enemyTeam.length} 只宝可梦 · 无法逃跑 · 击败后可离开路线
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmGatekeeper(false)}
                      className="flex h-8 items-center rounded-lg border border-white/20 bg-slate-800 px-3 text-[11px] font-bold text-slate-200 active:bg-slate-700"
                    >
                      先整备
                    </button>
                    <button
                      type="button"
                      disabled={busyAction || busySync || Boolean(spottingId)}
                      onClick={() => battleEntry.request(() => {
                        setConfirmGatekeeper(false);
                        launchTrainerBattle(gatekeeper);
                      })}
                      className="h-8 rounded-lg bg-rose-500 px-3.5 text-[11px] font-black text-white active:bg-rose-400 disabled:opacity-50"
                    >
                      确认迎战
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <button
                type="button"
                disabled={busyAction || Boolean(spottingId)}
                onClick={handleTapBush}
                aria-label="探索草丛"
                className={`group relative flex cursor-pointer flex-col items-center justify-center rounded-2xl bg-transparent p-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--skin-accent)]/50 transition-transform hover:scale-105 active:scale-95 ${
                  bushRustle ? 'animate-hit-shake' : 'animate-sprite-idle'
                }`}
              >
                <PixelTallGrassArt className="h-[104px] w-[170px] drop-shadow-[0_10px_14px_rgba(0,0,0,0.5)]" />
                <span className="font-pixel-num -mt-1.5 flex items-center gap-1.5 rounded-full border border-emerald-300/60 bg-[#0d121d]/85 px-3.5 py-1 text-[11px] font-extrabold text-emerald-200 shadow-lg backdrop-blur-xs">
                  <span className="text-emerald-400">‹</span>
                  <span>
                    {remainingBushCount > 0 ? `探索草丛 · ${remainingBushCount}` : '继续探索'}
                  </span>
                  <span className="text-emerald-400">›</span>
                </span>
              </button>
            )}
          </div>
        </TacticalStageFrame>
      }
      infoPanel={
        <TacticalInfoCard
          header={
            <div className="flex items-center justify-between border-b border-[var(--ui-border)] bg-[var(--ui-surface-inset)] px-3 py-1.5 text-[11px] font-bold">
              <span className="text-[var(--ui-text)]">路线情报</span>
              {recentFallen.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setRecentFallen([])}
                  className="flex items-center gap-1 text-[10px] font-bold text-rose-500"
                >
                  <Skull className="h-3 w-3" />
                  {recentFallen.length} 只已离队
                </button>
              ) : (
                <span className="font-pixel-num text-[10.5px] font-bold text-[#0f9d8e]">
                  发现 {discoveredWildIds.length}/{visibleWildSpots.length}
                </span>
              )}
            </div>
          }
        >
          <div className={`${TACTICAL_INFO_BODY_CLASS} px-3 py-2 text-[11px] font-medium leading-relaxed`}>
            {logs.map((entry) => (
              <div
                key={entry.id}
                className={`border-l-2 py-0.5 pl-2 ${
                  entry.kind === 'warn'
                    ? 'border-rose-500/70 text-rose-500'
                    : entry.kind === 'ok'
                      ? 'border-emerald-500/70 text-emerald-600'
                      : entry.kind === 'loot'
                        ? 'border-amber-500/70 text-amber-600'
                        : 'border-sky-500/70 text-[var(--wf-ink)]'
                }`}
              >
                {entry.text}
              </div>
            ))}
            <div ref={logEndRef} />
          </div>
        </TacticalInfoCard>
      }
      console={
        <TacticalActionConsole
          tabBar={
            <TacticalTabBar>
              <button
                type="button"
                aria-pressed={routeTab === 'wild'}
                onClick={() => setRouteTab('wild')}
                className={`flex h-9 items-center justify-center gap-1 rounded-lg text-xs font-black transition ${
                  routeTab === 'wild'
                    ? 'border-b-2 border-[color:var(--skin-accent)] bg-[var(--wf-bg-panel)] text-[var(--wf-ink)] shadow-xs'
                    : 'text-[var(--wf-ink-muted)] hover:text-[var(--wf-ink)]'
                }`}
              >
                <BattleActionIcon kind="moves" className="h-[18px] w-[18px]" />
                野生
              </button>
              <button
                type="button"
                aria-pressed={routeTab === 'items'}
                onClick={() => setRouteTab('items')}
                className={`flex h-9 items-center justify-center gap-1 rounded-lg text-xs font-black transition ${
                  routeTab === 'items'
                    ? 'border-b-2 border-[#ff9421] bg-[var(--wf-bg-panel)] text-[var(--wf-ink)] shadow-xs'
                    : 'text-[var(--wf-ink-muted)] hover:text-[var(--wf-ink)]'
                }`}
              >
                <BattleActionIcon kind="bag" className="h-[18px] w-[18px]" />
                道具
              </button>
              <button
                type="button"
                aria-pressed={routeTab === 'pokemon'}
                onClick={() => setRouteTab('pokemon')}
                className={`flex h-9 items-center justify-center gap-1 rounded-lg text-xs font-black transition ${
                  routeTab === 'pokemon'
                    ? 'border-b-2 border-[#0ea5e9] bg-[var(--wf-bg-panel)] text-[var(--wf-ink)] shadow-xs'
                    : 'text-[var(--wf-ink-muted)] hover:text-[var(--wf-ink)]'
                }`}
              >
                <BattleActionIcon kind="party" className="h-[18px] w-[18px]" />
                宝可梦
              </button>
              {gatekeeperBlocking && gatekeeper ? (
                <button
                  type="button"
                  disabled={busyAction || busySync || Boolean(spottingId) || Boolean(activeTrainerEncounter)}
                  onClick={() => setConfirmGatekeeper((v) => !v)}
                  className="wf-btn wf-btn-danger h-9 !rounded-lg gap-1 text-xs"
                >
                  <Lock className="h-3.5 w-3.5 shrink-0" />
                  守门战
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busyAction || busySync || Boolean(spottingId) || Boolean(activeTrainerEncounter)}
                  onClick={onLeaveRoute}
                  className="wf-btn wf-btn-emerald h-9 !rounded-lg gap-1 text-xs"
                >
                  离开 »
                </button>
              )}
            </TacticalTabBar>
          }
        >
          {routeTab === 'wild' && (
            <div className="grid grid-cols-3 gap-2">
              {visibleWildSpots.map((spot) => {
                const discovered = discoveredWildIds.includes(spot.id);
                const isUniqueSpot = Boolean(spot.mon.uniqueMeta);
                return (
                  <button
                    key={spot.id}
                    type="button"
                    disabled={!discovered || busyAction || busySync || Boolean(spottingId) || Boolean(activeTrainerEncounter)}
                  onClick={() => discovered && battleEntry.request(() => launchWildBattle(spot, true))}
                    title={
                      discovered
                        ? `${isUniqueSpot ? (spot.mon.uniqueMeta?.rarity === 'EXOTIC' ? '异域奇遇 · ' : '独特奇遇 · ') : ''}${getSpeciesZh(spot.mon.speciesId, spot.mon.name)} Lv.${spot.mon.level}`
                        : '未发现'
                    }
                    className={`relative flex flex-col items-center justify-center gap-0.5 rounded-xl border transition ${
                      isTwoRowWildGrid ? 'h-[88px]' : 'h-[112px]'
                    } ${
                      discovered
                        ? isUniqueSpot
                          ? spot.mon.uniqueMeta?.rarity === 'EXOTIC'
                            ? 'cursor-pointer border-[#e11d48] bg-[#e11d48]/10 shadow-xs ring-1 ring-[#e11d48]/35 active:scale-95'
                            : 'cursor-pointer border-[#8b5cf6] bg-[#8b5cf6]/10 shadow-xs ring-1 ring-[#8b5cf6]/35 active:scale-95'
                          : 'cursor-pointer border-[color:var(--skin-accent)] bg-[var(--wf-bg-panel)] shadow-xs active:scale-95'
                        : 'cursor-default border-[var(--wf-border-card)] bg-[var(--wf-bg-card)] text-[var(--wf-ink-muted)]'
                    }`}
                  >
                    {discovered ? (
                      <>
                        <span className="font-pixel-num absolute left-1 top-1 rounded bg-[var(--wf-bg-card)]/90 px-1 py-0.5 text-[8.5px] font-black leading-none text-[var(--wf-ink-muted)]">
                          Lv.{spot.mon.level}
                        </span>
                        {isUniqueSpot && spot.mon.uniqueMeta && (
                          <UniqueBadge
                            rarity={spot.mon.uniqueMeta.rarity}
                            iconOnly
                            compact
                            className="absolute right-1.5 top-1.5"
                          />
                        )}
                        <PokemonSprite
                          speciesId={spot.mon.speciesId}
                          dexNum={spot.mon.dexNum}
                          shiny={spot.mon.shiny}
                          variant="sky-gen9"
                          className="h-14 w-14 object-contain drop-shadow"
                        />
                        <span className="max-w-full truncate px-1.5 text-[11px] font-black leading-none text-[var(--wf-ink)]">
                          {spot.mon.uniqueMeta?.titleZh || getSpeciesZh(spot.mon.speciesId, spot.mon.name)}
                        </span>
                      </>
                    ) : (
                      <>
                        <HelpCircle className="h-8 w-8 text-[var(--wf-ink-muted)] opacity-60" />
                        <span className="text-[10.5px] font-bold text-[var(--wf-ink-muted)]">
                          未发现
                        </span>
                      </>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {routeTab === 'items' && (
            <div className="flex flex-col gap-2">
              {run.healingFlaskEnabled && (
                <button
                  type="button"
                  disabled={busyAction || flaskCharges <= 0 || !partyNeedsHeal}
                  onClick={handleUseFlask}
                  className="wf-btn wf-btn-cyan h-10 w-full justify-between px-3 text-xs"
                >
                  <span className="flex items-center gap-1.5">
                    <Droplets className="h-4 w-4 shrink-0" />
                    <span>疗伤水壶</span>
                  </span>
                  <span className="font-pixel-num rounded-full bg-black/20 px-2 py-0.5 text-[11px] font-black">
                    {flaskCharges}/{flaskMaxCharges}
                  </span>
                </button>
              )}
              {(() => {
                const ownedHeals = ROUTE_HEAL_ITEMS.filter((item) => (run.bag.heals[item.id] ?? 0) > 0);
                if (ownedHeals.length === 0) {
                  return (
                    <div className="py-2 text-center text-[11px] font-bold text-[var(--wf-ink-muted)]">
                      暂无可用回复药品
                    </div>
                  );
                }
                return (
                  <div className="grid grid-cols-2 gap-2">
                    {ownedHeals.map((item) => {
                      const count = run.bag.heals[item.id] ?? 0;
                      return (
                        <BagItemButton
                          key={item.id}
                          itemKey={item.id}
                          label={item.label}
                          count={count}
                          accent="neutral"
                          disabled={count <= 0 || busyAction}
                          onClick={() => handleUseRouteHeal(item)}
                        />
                      );
                    })}
                  </div>
                );
              })()}
              <button
                type="button"
                disabled={busyAction || busySync || Boolean(spottingId)}
                onClick={onOpenPrep}
                className="wf-btn wf-btn-slate h-9 w-full justify-between px-3 text-xs disabled:opacity-50"
              >
                <span className="font-pixel-num inline-flex items-center gap-2 text-[11px] font-bold text-[var(--wf-ink-muted)]">
                  <span className="inline-flex items-center gap-1" title={`精灵球 ${totalBalls}`}>
                    <PokeballStatusIcon alive className="h-3 w-3" />
                    <span>{totalBalls}</span>
                  </span>
                  <span className="inline-flex items-center gap-1" title={`回复药 ${totalHeals}`}>
                    <MedicineFlatIcon className="h-3 w-3" />
                    <span>{totalHeals}</span>
                  </span>
                </span>
                <span className="font-black text-[color:var(--skin-accent-strong)]">整备 →</span>
              </button>
            </div>
          )}

          {routeTab === 'pokemon' && (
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
                    disabled={isLead || fainted || busyAction}
                    onClick={() => handleSetLeadMon(idx)}
                    badge={
                      isLead ? (
                        <span className="font-sans font-bold text-emerald-500">首发</span>
                      ) : fainted ? (
                        <span className="font-sans font-bold text-rose-500">濒死</span>
                      ) : (
                        <span className="font-sans text-[9px]">设为首发</span>
                      )
                    }
                  />
                );
              })}
            </div>
          )}
        </TacticalActionConsole>
      }
    />
  );
}
