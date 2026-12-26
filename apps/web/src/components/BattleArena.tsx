import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BrowserWorkerDecider,
  createShedinjaClone,
  evolveRogueMon,
  getBaseEggSpeciesId,
  getMonPendingEvoIds,
  getMoveLearnPreview,
  refreshPendingEvolutions,
  RogueBattleSession,
  syncKeldeoResoluteForm,
} from '@rogue/battle-adapter/battle';
import { getMaxPartySize } from '@rogue/core';
import {
  BOOST_STAT_ZH,
  getCategoryZh,
  getMoveZh,
  getSpeciesZh,
  getTerrainZh,
  getTrainerSpriteUrl,
  getTypeZh,
  getWeatherZh,
} from '@rogue/assets/client';
import type {
  BagHealItemId,
  BattleConfig,
  BattleGimmickId,
  BattleMoveChoice,
  BattleOutcome,
  BattleSnapshot,
  GimmickChargeMap,
  PokeballId,
  PostBattleItemNotice,
  RogueMonInstance,
  RoomType,
  RunBag,
} from '@rogue/shared';
import { AlertTriangle, Clock, Crosshair, Minus, SkipForward, Sparkles, Undo2, Volume2, VolumeX, Zap } from 'lucide-react';
import { BagItemButton } from './BagItemButton';
import { battleEntryUi, progressUi } from '../data/uiStrings';
import { allFainted } from '../utils/battleEntry';
import { reportBattleField } from '../utils/battleField';
import { BattleCanvasVfx, type CanvasVfxEvent } from './BattleCanvasVfx';
import { BattleFieldHazards } from './BattleFieldHazards';
import { BattleHudPlate } from './BattleHudPlate';
import { HP_TRAVEL_MS } from './useBattleHp';
import { FramedTrainerAvatar } from './FramedTrainerAvatar';
import { LegendaryIntroCinematic } from './LegendaryIntroCinematic';
import {
  resolveEligibleBossIntroTier,
  TrainerBossIntroCinematic,
} from './TrainerBossIntroCinematic';
import { hasSeenLegendaryIntro, markLegendaryIntroSeen } from '../utils/legendaryIntroSeen';
import { hasSeenBossIntro, markBossIntroSeen } from '../utils/bossIntroSeen';
import {
  BattleActionIcon,
  EffectivenessIcon,
  getEffectivenessMeta,
  GimmickIcon,
  PokeballStatusIcon,
  WeatherStatusIcon,
} from './BattleIcons';
import { PartyMonCard } from './PartyMonCard';
import { RunCharmsCursesTrigger } from './RunCharmsCursesTrigger';
import {
  TACTICAL_INFO_BODY_CLASS,
  TacticalActionConsole,
  TacticalInfoCard,
  TacticalSceneShell,
  TacticalStageFrame,
  TacticalTabBar,
} from './TacticalSceneShell';
import {
  resolveBattleBiome,
  triggerHaptic,
} from './battleStageThemes';
import { resolveMoveVfx } from './moveVfxCatalog';
import { ItemSprite } from './ItemSprite';
import { PokemonSprite } from './PokemonSprite';
import { ShinyIcon } from './ShinyIcon';
import { SkyCategoryBadge, TypeBadge } from './TypeBadge';
import { battleAudio, type BattleSpeedMode } from '../utils/battleAudio';
import { withBase } from '../utils/basePath';
import { preloadPokemonSprites, prioritizeSprite } from '../utils/spriteCache';

const TYPE_COLORS: Record<string, string> = {
  Normal: 'bg-stone-500',
  Fire: 'bg-orange-500',
  Water: 'bg-sky-500',
  Grass: 'bg-emerald-500',
  Electric: 'bg-amber-400 text-slate-950',
  Ice: 'bg-cyan-400 text-slate-950',
  Fighting: 'bg-red-700',
  Poison: 'bg-purple-600',
  Ground: 'bg-amber-700',
  Flying: 'bg-indigo-400',
  Psychic: 'bg-pink-500',
  Bug: 'bg-lime-600',
  Rock: 'bg-yellow-700',
  Ghost: 'bg-violet-700',
  Dragon: 'bg-indigo-600',
  Dark: 'bg-slate-700',
  Steel: 'bg-slate-400 text-slate-950',
  Fairy: 'bg-pink-400 text-slate-950',
};

const TYPE_ACCENT_HEX: Record<string, string> = {
  Normal: '#94a3b8',
  Fire: '#f97316',
  Water: '#38bdf8',
  Grass: '#22c55e',
  Electric: '#facc15',
  Ice: '#22d3ee',
  Fighting: '#ef4444',
  Poison: '#a855f7',
  Ground: '#d97706',
  Flying: '#818cf8',
  Psychic: '#ec4899',
  Bug: '#84cc16',
  Rock: '#ca8a04',
  Ghost: '#8b5cf6',
  Dragon: '#6366f1',
  Dark: '#64748b',
  Steel: '#cbd5e1',
  Fairy: '#f472b6',
};

type ActionTab = 'moves' | 'bag' | 'party';
type InfoPanelTab = 'log' | 'field' | 'boosts';
type MoveTargetScope =
  | 'foe_or_ally'
  | 'foe_only'
  | 'ally_only'
  | 'ally_or_self'
  | 'spread_foes'
  | 'spread_all'
  | 'self_or_auto';

function classifyMoveTarget(target?: string): MoveTargetScope {
  switch (target) {
    case 'normal':
    case 'any':
      return 'foe_or_ally';
    case 'adjacentFoe':
    case 'scripted':
      return 'foe_only';
    case 'adjacentAlly':
      return 'ally_only';
    case 'adjacentAllyOrSelf':
      return 'ally_or_self';
    case 'allAdjacentFoes':
    case 'foeSide':
    case 'randomNormal':
      return 'spread_foes';
    case 'allAdjacent':
    case 'all':
      return 'spread_all';
    default:
      return 'self_or_auto';
  }
}

function getDoublesMoveScopeTag(scope: MoveTargetScope): { label: string; cls: string } | null {
  switch (scope) {
    case 'spread_foes':
      return { label: '群攻', cls: 'bg-[#0284c7]/15 text-[#0284c7]' };
    case 'spread_all':
      return { label: '含队友', cls: 'bg-[#f59e0b]/15 text-[#d97706]' };
    case 'ally_only':
      return { label: '队友', cls: 'bg-[color:var(--skin-accent)]/15 text-[color:var(--skin-accent-strong)]' };
    case 'ally_or_self':
      return { label: '我方', cls: 'bg-[color:var(--skin-accent)]/15 text-[color:var(--skin-accent-strong)]' };
    default:
      return null;
  }
}

function resolveTargetForMove(
  move: BattleMoveChoice | null | undefined,
  preferredTargetSlot: number,
  snapshot: BattleSnapshot
): number {
  const activeSlot = snapshot.activeControlSlot;
  const allyIdx = activeSlot === 0 ? 1 : 0;
  const selfSlot = -(activeSlot + 1);
  const allySlot = -(allyIdx + 1);
  const allyMon = snapshot.playerActives[allyIdx];
  const allyAlive = Boolean(allyMon && !allyMon.fainted);
  const firstAliveFoeIdx = snapshot.enemyActives.findIndex((e) => e && !e.fainted);
  const firstFoeSlot = firstAliveFoeIdx >= 0 ? firstAliveFoeIdx + 1 : 1;

  if (!move) {
    if (preferredTargetSlot < 0) {
      return preferredTargetSlot === allySlot && allyAlive ? allySlot : firstFoeSlot;
    }
    const prefFoe = snapshot.enemyActives[preferredTargetSlot - 1];
    return prefFoe && !prefFoe.fainted ? preferredTargetSlot : firstFoeSlot;
  }

  const scope = classifyMoveTarget(move.target);
  if (scope === 'ally_only') {
    return allyAlive ? allySlot : selfSlot;
  }
  if (scope === 'ally_or_self') {
    return preferredTargetSlot === allySlot && allyAlive ? allySlot : selfSlot;
  }
  if (scope === 'foe_or_ally') {
    if (preferredTargetSlot === allySlot && allyAlive) return allySlot;
    if (preferredTargetSlot > 0) {
      const prefFoe = snapshot.enemyActives[preferredTargetSlot - 1];
      if (prefFoe && !prefFoe.fainted) return preferredTargetSlot;
    }
    return firstFoeSlot;
  }
  if (scope === 'foe_only') {
    if (preferredTargetSlot > 0) {
      const prefFoe = snapshot.enemyActives[preferredTargetSlot - 1];
      if (prefFoe && !prefFoe.fainted) return preferredTargetSlot;
    }
    return firstFoeSlot;
  }
  return firstFoeSlot;
}

interface FloatingDelta {
  key: number;
  uid?: string;
  text: string;
  positive: boolean;
  callout?: string;
}

export interface BattleFinishPayload {
  outcome: Exclude<BattleOutcome, 'ONGOING'>;
  syncedParty: RogueMonInstance[];
  bag: RunBag;
  moneyReward: number;
  expGainedTotal: number;
  caughtMon: RogueMonInstance | null;
  faintedInBattle: number;
  faintedPlayerUids?: string[];
  gimmickCharges?: GimmickChargeMap;
  enemyLeadRemainingHp?: number;
  enemyLeadStatus?: string;
  contestBattle?: import('@rogue/shared').ContestBattle;
  aiBattleReport?: import('@rogue/shared').AiBattleReport;
}

interface BattleArenaProps {
  titleBadge?: string;
  roomType?: RoomType;
  isRentalSim?: boolean;
  allowSurrender?: boolean;
  playerAvatar?: {
    sprite: string;
    frameId?: string;
    nickname?: string;
  };
  initialParty: RogueMonInstance[];
  enemyTeam: RogueMonInstance[];
  initialBag: RunBag;
  config: BattleConfig;
  onBallCountChange?: (count: number) => void;
  onFieldChange?: (field: { weather?: string; terrain?: string }) => void;
  onReviewProgress?: () => void;
  onFinish: (result: BattleFinishPayload) => void | boolean | Promise<void | boolean>;
}

export function BattleArena({
  titleBadge,
  roomType,
  isRentalSim: isRentalSimProp,
  allowSurrender = false,
  playerAvatar,
  initialParty,
  enemyTeam,
  initialBag,
  config,
  onBallCountChange,
  onFieldChange,
  onReviewProgress,
  onFinish,
}: BattleArenaProps) {
  const isRentalSim = Boolean(isRentalSimProp ?? roomType === 'BATTLE_SIM');
  const costumeByUid = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of [...initialParty, ...enemyTeam]) {
      if (m.uniqueMeta?.exoticTemplateId) {
        map.set(m.uid, m.uniqueMeta.exoticTemplateId);
      }
    }
    return map;
  }, [initialParty, enemyTeam]);
  const preBattlePendingMovesByUid = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const m of initialParty) {
      if (m.pendingLearnMoves?.length) {
        map.set(m.uid, new Set(m.pendingLearnMoves));
      }
    }
    return map;
  }, [initialParty]);
  const preBattlePendingEvosByUid = useMemo(() => {
    const map = new Map<string, Set<string>>();
    const isPatch = Boolean(config.patchMode);
    for (const m of initialParty) {
      const targets = getMonPendingEvoIds(m, isPatch);
      if (targets.length > 0) {
        map.set(m.uid, new Set(targets));
      }
    }
    return map;
  }, [initialParty, config.patchMode]);
  const logEndRef = useRef<HTMLDivElement | null>(null);
  const [bag, setBag] = useState<RunBag>(() => structuredClone(initialBag));
  const [selectedTargetSlot, setSelectedTargetSlot] = useState(1);
  const [actionTab, setActionTab] = useState<ActionTab>('moves');
  const [infoTab, setInfoTab] = useState<InfoPanelTab>('log');
  const [infoExpanded, setInfoExpanded] = useState(
    () => !config.doubles && typeof window !== 'undefined' && window.innerHeight >= 800
  );
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => {
      if (window.innerHeight < 740) setInfoExpanded(false);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  const [selectedMoveSlot, setSelectedMoveSlot] = useState<number | null>(null);
  const [armedGimmick, setArmedGimmick] = useState<BattleGimmickId | null>(null);
  const [gimmickHint, setGimmickHint] = useState<string | null>(null);
  useEffect(() => {
    if (!gimmickHint) return;
    const timer = window.setTimeout(() => setGimmickHint(null), 2800);
    return () => window.clearTimeout(timer);
  }, [gimmickHint]);
  const [bagSubTab, setBagSubTab] = useState<'balls' | 'heals'>(() =>
    config.kind === 'WILD' ? 'balls' : 'heals'
  );
  const [pendingHealItem, setPendingHealItem] = useState<{ itemId: BagHealItemId; label: string } | null>(null);
  const [inspectMove, setInspectMove] = useState<BattleMoveChoice | null>(null);
  const [busyAnimating, setBusyAnimating] = useState(false);
  const [activeActor, setActiveActor] = useState<{
    side: 'player' | 'enemy';
    slot: number;
    style: 'dash' | 'charge';
  } | null>(null);
  const [faintingSlots, setFaintingSlots] = useState<Array<{ side: 'player' | 'enemy'; slot: number }>>([]);
  const [moveBanner, setMoveBanner] = useState<{
    key: number;
    label: string;
    type: string;
    side: 'player' | 'enemy';
    intensity: 'normal' | 'heavy' | 'signature';
  } | null>(null);
  const [stageDim, setStageDim] = useState<{ key: number; color: string; signature?: boolean } | null>(null);
  const [enemyHitSlots, setEnemyHitSlots] = useState<number[]>([]);
  const [playerHitSlots, setPlayerHitSlots] = useState<number[]>([]);
  const [stageShake, setStageShake] = useState<'none' | 'sm' | 'heavy'>('none');
  const [impactFlash, setImpactFlash] = useState<{ key: number; color: string } | null>(null);
  const [thrownBall, setThrownBall] = useState<{ key: number; ballId: PokeballId } | null>(null);
  const [speedMode, setSpeedMode] = useState<BattleSpeedMode>(() => battleAudio.speedMode);
  const [muted, setMuted] = useState<boolean>(() => battleAudio.muted);
  const [canvasVfx, setCanvasVfx] = useState<CanvasVfxEvent | null>(null);
  const [playerDeltas, setPlayerDeltas] = useState<Record<number, FloatingDelta>>({});
  const [enemyDeltas, setEnemyDeltas] = useState<Record<number, FloatingDelta>>({});
  const [showLegendaryCinematic, setShowLegendaryCinematic] = useState<boolean>(() => {
    if (roomType !== 'LEGENDARY') return false;
    const lead = enemyTeam[0];
    if (!lead || allFainted(initialParty) || battleAudio.speedMode === 'skip') return false;
    return !hasSeenLegendaryIntro(config.aiProfileId, lead.speciesId);
  });
  const legendCinematicPlayedOnMountRef = useRef(showLegendaryCinematic);
  useEffect(() => {
    if (!showLegendaryCinematic) return;
    const lead = enemyTeam[0];
    if (lead) markLegendaryIntroSeen(config.aiProfileId, lead.speciesId);
  }, [showLegendaryCinematic]);
  const eligibleBossIntroTier = resolveEligibleBossIntroTier(
    config.kind,
    roomType,
    config.battleRole,
    config.isTeamAdmin
  );
  const [showBossCinematic, setShowBossCinematic] = useState<boolean>(
    () =>
      Boolean(eligibleBossIntroTier) &&
      enemyTeam.length > 0 &&
      !allFainted(initialParty) &&
      battleAudio.speedMode !== 'skip' &&
      !hasSeenBossIntro(config.aiProfileId, config.trainerSprite, config.enemyName)
  );
  const bossCinematicPlayedOnMountRef = useRef(showBossCinematic);
  useEffect(() => {
    if (!showBossCinematic) return;
    markBossIntroSeen(config.aiProfileId, config.trainerSprite, config.enemyName);
  }, [showBossCinematic]);
  const [showVsBanner, setShowVsBanner] = useState(
    () =>
      !allFainted(initialParty) &&
      battleAudio.speedMode !== 'skip' &&
      config.kind === 'BOSS' &&
      roomType !== 'LEGENDARY' &&
      !eligibleBossIntroTier
  );
  const [postPartyOverride, setPostPartyOverride] = useState<RogueMonInstance[] | null>(null);
  const [replaceUid, setReplaceUid] = useState<string | null>(null);
  const [confirmMasterBall, setConfirmMasterBall] = useState(false);
  const [confirmRareFlee, setConfirmRareFlee] = useState(false);

  useEffect(() => {
    if (!confirmRareFlee) return;
    const timer = window.setTimeout(() => setConfirmRareFlee(false), 4000);
    return () => window.clearTimeout(timer);
  }, [confirmRareFlee]);
  const [finishing, setFinishing] = useState(false);
  const [finishError, setFinishError] = useState<string | null>(null);
  const [confirmSurrenderOpen, setConfirmSurrenderOpen] = useState(false);
  const [trainerImgError, setTrainerImgError] = useState(false);
  const isMountedRef = useRef(true);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressFiredRef = useRef(false);
  const pointerStartRef = useRef<{ x: number; y: number } | null>(null);
  const lastMoveIdRef = useRef<string>('');
  const lastMoveTypeRef = useRef<string>('Normal');
  const lastMoveCatRef = useRef<'Physical' | 'Special' | 'Status'>('Physical');
  const lastMovePowerRef = useRef<number>(0);
  const lastMoveTargetRef = useRef<string | undefined>(undefined);
  const lastMoveZOrMaxRef = useRef<boolean>(false);
  const fxSeqRef = useRef(1);
  const seenShinyUidsRef = useRef<Set<string>>(new Set());
  const feedbackTimersRef = useRef<number[]>([]);
  const pendingSnapRef = useRef<BattleSnapshot | null>(null);

  const clearFeedbackTimers = () => {
    feedbackTimersRef.current.forEach((t) => window.clearTimeout(t));
    feedbackTimersRef.current = [];
  };

  const scheduleFeedback = (fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      feedbackTimersRef.current = feedbackTimersRef.current.filter((t) => t !== id);
      fn();
    }, ms);
    feedbackTimersRef.current.push(id);
    return id;
  };

  const flushActiveAnimation = () => {
    clearFeedbackTimers();
    if (pendingSnapRef.current) {
      setSnapshot(pendingSnapRef.current);
      pendingSnapRef.current = null;
    }
    setActiveActor(null);
    setFaintingSlots([]);
    setMoveBanner(null);
    setStageDim(null);
    setEnemyHitSlots([]);
    setPlayerHitSlots([]);
    setStageShake('none');
    setImpactFlash(null);
    setThrownBall(null);
    setCanvasVfx(null);
    setPlayerDeltas({});
    setEnemyDeltas({});
    setBusyAnimating(false);
  };

  useEffect(() => {
    isMountedRef.current = true;
    const unsubSpeed = battleAudio.subscribeSpeed((next) => {
      setSpeedMode(next);
      if (next === 'skip') {
        setShowLegendaryCinematic(false);
        setShowBossCinematic(false);
        setShowVsBanner(false);
        flushActiveAnimation();
      }
    });
    const unsubMute = battleAudio.subscribeMuted((nextMuted) => {
      setMuted(nextMuted);
    });
    return () => {
      isMountedRef.current = false;
      unsubSpeed();
      unsubMute();
      clearFeedbackTimers();
      if (longPressTimerRef.current !== null) {
        window.clearTimeout(longPressTimerRef.current);
        longPressTimerRef.current = null;
      }
    };
  }, []);

  const biome = resolveBattleBiome(
    roomType,
    config.kind,
    config.specialtyType,
    config.stage,
    config.battleSeed
  );
  const isLegendaryIntro = roomType === 'LEGENDARY';
  const introDurationMs =
    speedMode === 'skip' ? 0 : speedMode === 2 ? 950 : isLegendaryIntro ? 1450 : 1400;
  const introDurationMsRef = useRef(introDurationMs);
  introDurationMsRef.current = introDurationMs;

  useEffect(() => {
    if (
      battleAudio.speedMode === 'skip' ||
      legendCinematicPlayedOnMountRef.current ||
      bossCinematicPlayedOnMountRef.current
    ) {
      return;
    }
    const leadCount = config.doubles ? 2 : 1;
    const hasLeadEnemyShiny = enemyTeam.slice(0, leadCount).some((e) => Boolean(e?.shiny));
    if (!hasLeadEnemyShiny) {
      setCanvasVfx({
        id: fxSeqRef.current++,
        kind: 'summon',
        side: 'enemy',
        doubles: Boolean(config.doubles),
        color: '#ef4444',
      });
    }
  }, []);

  useEffect(() => {
    if (!showVsBanner) return;
    const durMs = introDurationMsRef.current;
    if (durMs <= 0) {
      setShowVsBanner(false);
      return;
    }
    triggerHaptic([35, 50, 75]);
    battleAudio.playIntroSting(isLegendaryIntro);

    const timers: number[] = [];
    const impactDelay = Math.round(durMs * 0.26);
    timers.push(
      window.setTimeout(() => {
        setStageShake('sm');
        if (isLegendaryIntro) {
          const leadMon = enemyTeam[0];
          const leadSpeciesId =
            sessionRef.current?.getSnapshot().enemyActives[0]?.speciesId ?? leadMon?.speciesId;
          if (leadSpeciesId) battleAudio.playCry(leadSpeciesId);
          if (!leadMon?.shiny) {
            const legendAccent = TYPE_ACCENT_HEX[leadMon?.types[0] || 'Dragon'] ?? '#f59e0b';
            setCanvasVfx({
              id: fxSeqRef.current++,
              kind: 'status',
              side: 'enemy',
              doubles: Boolean(config.doubles),
              color: legendAccent,
            });
          }
        }
        timers.push(window.setTimeout(() => setStageShake('none'), 280));
      }, impactDelay)
    );
    timers.push(window.setTimeout(() => setShowVsBanner(false), durMs));

    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      setStageShake('none');
    };
  }, [showVsBanner, isLegendaryIntro]);

  const maxPartySize = config.maxPartySize ?? getMaxPartySize(config.activeCurses);

  const sessionRef = useRef<RogueBattleSession | null>(null);
  if (!sessionRef.current) {
    sessionRef.current = new RogueBattleSession(initialParty, enemyTeam, config);
  }
  const [aiThinking, setAiThinking] = useState(false);
  const dispatchingActionRef = useRef(false);

  // Attach off-main-thread Web Worker decider only for search-tier BOSS/Rival/Champion/TeamBoss battles
  useEffect(() => {
    const sess = sessionRef.current;
    if (!sess || !sess.needsAsyncAi() || typeof Worker === 'undefined') return;
    const decider = new BrowserWorkerDecider(
      () => new Worker(new URL('../workers/aiWorker.ts', import.meta.url), { type: 'module' })
    );
    sess.setEnemyDecider(decider);
    return () => {
      sess.dispose();
    };
  }, []);

  useEffect(() => {
    if (legendCinematicPlayedOnMountRef.current) return;
    const initEnemySpeciesId =
      sessionRef.current?.getSnapshot().enemyActives[0]?.speciesId ?? enemyTeam[0]?.speciesId;
    if (initEnemySpeciesId) battleAudio.playCry(initEnemySpeciesId);
  }, []);

  const [snapshot, setSnapshot] = useState<BattleSnapshot>(() => sessionRef.current!.getSnapshot());
  const bagRef = useRef(bag);
  bagRef.current = bag;

  // Report live battle weather/terrain so the top bar always matches the active battlefield
  useEffect(() => {
    onFieldChange?.({ weather: snapshot.weather, terrain: snapshot.terrain });
    reportBattleField({ active: true, weather: snapshot.weather, terrain: snapshot.terrain });
  }, [snapshot.weather, snapshot.terrain, onFieldChange]);

  useEffect(() => () => reportBattleField({ active: false }), []);

  // Hold the exact images used by the battlefield and switch menu until this battle ends.
  useEffect(() => {
    const sprite = (m: RogueMonInstance, variant: 'sky-gen9' | 'sky-gen9-back') => ({
      speciesId: m.speciesId, dexNum: m.dexNum, shiny: m.shiny, costumeId: costumeByUid.get(m.uid), variant,
    });
    return preloadPokemonSprites([
      ...initialParty.map((m) => sprite(m, 'sky-gen9-back')),
      ...enemyTeam.map((m) => sprite(m, 'sky-gen9')),
      ...initialParty.map((m) => sprite(m, 'sky-gen9')),
    ], true);
  }, [initialParty, enemyTeam, costumeByUid]);

  // Trigger golden 4-point starburst VFX + chime whenever an unseen shiny Pokemon is active on stage
  useEffect(() => {
    if (showVsBanner || showLegendaryCinematic || showBossCinematic) return;
    const queue: Array<{ side: 'enemy' | 'player'; slot: number; uid: string }> = [];
    snapshot.enemyActives.forEach((m, idx) => {
      if (m && !m.fainted && m.shiny && !seenShinyUidsRef.current.has(m.uid)) {
        seenShinyUidsRef.current.add(m.uid);
        queue.push({ side: 'enemy', slot: idx, uid: m.uid });
      }
    });
    snapshot.playerActives.forEach((m, idx) => {
      if (m && !m.fainted && m.shiny && !seenShinyUidsRef.current.has(m.uid)) {
        seenShinyUidsRef.current.add(m.uid);
        queue.push({ side: 'player', slot: idx, uid: m.uid });
      }
    });
    if (queue.length === 0) return;
    if (battleAudio.speedMode === 'skip') return;
    const timers: number[] = [];
    queue.forEach((item, qIdx) => {
      const delayMs = Math.round((qIdx * 420) / battleAudio.speedMult);
      const t = window.setTimeout(() => {
        setCanvasVfx({
          id: fxSeqRef.current++,
          kind: 'shiny',
          side: item.side,
          slot: item.slot,
          doubles: snapshot.doubles,
          color: '#fde047',
        });
        battleAudio.playShinySparkle();
      }, delayMs);
      timers.push(t);
    });
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, [
    snapshot.enemyActives,
    snapshot.playerActives,
    snapshot.doubles,
    showVsBanner,
    showLegendaryCinematic,
    showBossCinematic,
  ]);
  const postBattleSyncRef = useRef<{
    outcome: Exclude<BattleOutcome, 'ONGOING'>;
    party: RogueMonInstance[];
    bag: RunBag;
    itemNotices: PostBattleItemNotice[];
  } | null>(null);

  const ensurePostBattleSync = () => {
    if (!sessionRef.current || snapshot.outcome === 'ONGOING') return null;
    if (!postBattleSyncRef.current) {
      const res = sessionRef.current.exportSyncedPartyWithItemRestore(bagRef.current);
      postBattleSyncRef.current = {
        outcome: snapshot.outcome,
        party: res.party,
        bag: res.bag ?? bagRef.current,
        itemNotices: res.itemNotices,
      };
    }
    return postBattleSyncRef.current;
  };

  const playSteppedFeedback = (
    prev: BattleSnapshot,
    next: BattleSnapshot,
    actionType: string,
    ballId?: PokeballId
  ) => {
    const nextFxId = () => fxSeqRef.current++;
    const stepMs = (ms: number) => Math.max(40, Math.round(ms / battleAudio.speedMult));
    const prevLastLogId = prev.logs[prev.logs.length - 1]?.id ?? 0;
    const newLogs = next.logs.filter((l) => l.id > prevLastLogId);
    const enemySuper = newLogs.some(
      (l) => l.text.includes('效果绝佳') && (l.text.includes('敌方') || !l.text.includes('我方'))
    );
    const enemyCrit = newLogs.some(
      (l) => l.text.includes('要害') && (l.text.includes('敌方') || !l.text.includes('我方'))
    );
    const playerSuper = newLogs.some((l) => l.text.includes('效果绝佳') && l.text.includes('我方'));
    const playerCrit = newLogs.some((l) => l.text.includes('要害') && l.text.includes('我方'));

    const enemyChanges: Array<{ idx: number; diff: number }> = [];
    next.enemyActives.forEach((m, idx) => {
      const old = prev.enemyActives[idx];
      if (old && old.uid === m.uid && m.hp !== old.hp) {
        enemyChanges.push({ idx, diff: m.hp - old.hp });
      }
    });

    const playerChanges: Array<{ idx: number; diff: number }> = [];
    next.playerActives.forEach((m, idx) => {
      const old = prev.playerActives[idx];
      if (old && old.uid === m.uid && m.hp !== old.hp) {
        playerChanges.push({ idx, diff: m.hp - old.hp });
      }
    });

    const enemyDamaged = enemyChanges.filter((c) => c.diff < 0);
    const playerDamaged = playerChanges.filter((c) => c.diff < 0);
    const playerHealed = playerChanges.filter((c) => c.diff > 0);

    const setAutoClearingDelta = (
      side: 'enemy' | 'player',
      slot: number,
      delta: FloatingDelta
    ) => {
      const setter = side === 'enemy' ? setEnemyDeltas : setPlayerDeltas;
      setter((prevD) => ({ ...prevD, [slot]: delta }));
      scheduleFeedback(() => {
        setter((curr) => {
          if (curr[slot]?.key !== delta.key) return curr;
          const nextD = { ...curr };
          delete nextD[slot];
          return nextD;
        });
      }, stepMs(920));
    };

    if ((actionType === 'ball' && next.lastBallRejected) || (actionType === 'heal' && next.lastHealRejected)) {
      setSnapshot(next);
      return;
    }

    setPlayerDeltas({});
    setEnemyDeltas({});
    if (battleAudio.speedMode === 'skip') {
      clearFeedbackTimers();
      pendingSnapRef.current = null;
      setBusyAnimating(false);
      setSnapshot(next);

      if (actionType === 'ball') {
        if (next.outcome === 'CAUGHT') {
          battleAudio.playCaptureSuccess();
          triggerHaptic([25, 45, 25, 45, 80]);
        } else {
          battleAudio.playBallShake();
          triggerHaptic(20);
        }
      } else if (actionType === 'heal') {
        battleAudio.playHeal();
        triggerHaptic([15, 25, 15]);
      } else if (enemyDamaged.length > 0 || playerDamaged.length > 0) {
        const anyAccent = enemySuper || enemyCrit || playerSuper || playerCrit;
        battleAudio.playHit(anyAccent);
        triggerHaptic(anyAccent ? [25, 30, 50] : 16);
      }

      if (enemyDamaged.length > 0) {
        const eCallout = enemyCrit ? '击中要害!' : enemySuper ? '效果绝佳!' : undefined;
        enemyDamaged.forEach((c) => {
          setAutoClearingDelta('enemy', c.idx, {
            key: nextFxId(),
            uid: next.enemyActives[c.idx]?.uid,
            text: `${c.diff}`,
            positive: false,
            callout: eCallout,
          });
        });
      }

      if (actionType === 'heal' && (playerHealed.length > 0 || playerDamaged.length > 0)) {
        playerChanges.forEach((c) => {
          setAutoClearingDelta('player', c.idx, {
            key: nextFxId(),
            uid: next.playerActives[c.idx]?.uid,
            text: c.diff > 0 ? `+${c.diff}` : `${c.diff}`,
            positive: c.diff > 0,
          });
        });
      } else if (playerDamaged.length > 0) {
        const pCallout = playerCrit ? '击中要害!' : playerSuper ? '效果绝佳!' : undefined;
        playerDamaged.forEach((c) => {
          setAutoClearingDelta('player', c.idx, {
            key: nextFxId(),
            uid: next.playerActives[c.idx]?.uid,
            text: `${c.diff}`,
            positive: false,
            callout: pCallout,
          });
        });
      }
      return;
    }

    if (actionType === 'ball') {
      clearFeedbackTimers();
      pendingSnapRef.current = next;
      setBusyAnimating(true);
      const targetWildSlot = Math.max(0, prev.enemyActives.findIndex((e) => !e.fainted));
      if (ballId) setThrownBall({ key: nextFxId(), ballId });
      battleAudio.playBallShake();
      triggerHaptic(20);
      scheduleFeedback(() => {
        if (next.outcome === 'CAUGHT') {
          battleAudio.playCaptureSuccess();
          setImpactFlash({ key: nextFxId(), color: 'rgba(52,211,153,0.42)' });
          setCanvasVfx({
            id: nextFxId(),
            kind: 'capture',
            side: 'enemy',
            slot: targetWildSlot,
            doubles: next.doubles,
            color: '#fde047',
          });
          triggerHaptic([25, 45, 25, 45, 80]);
        } else {
          battleAudio.playBallShake();
        }
        pendingSnapRef.current = null;
        setSnapshot(next);
        if (playerDamaged.length > 0) {
          setActiveActor({ side: 'enemy', slot: targetWildSlot, style: 'dash' });
          setPlayerHitSlots(playerDamaged.map((c) => c.idx));
          playerDamaged.forEach((c) => {
            setAutoClearingDelta('player', c.idx, {
              key: nextFxId(),
              uid: next.playerActives[c.idx]?.uid,
              text: `${c.diff}`,
              positive: false,
            });
          });
          battleAudio.playHit(false);
          triggerHaptic(22);
        }
        scheduleFeedback(() => {
          setThrownBall(null);
          setImpactFlash(null);
          setActiveActor(null);
          setPlayerHitSlots([]);
          setCanvasVfx(null);
          setBusyAnimating(false);
        }, stepMs(320));
      }, stepMs(360));
      return;
    }

    if (actionType === 'heal') {
      battleAudio.playHeal();
      triggerHaptic([15, 25, 15]);
    }

    if (next.doubles && next.turn === prev.turn && next.outcome === 'ONGOING' && actionType !== 'heal') {
      setSnapshot(next);
      return;
    }

    clearFeedbackTimers();
    pendingSnapRef.current = next;
    setBusyAnimating(true);

    const moves = next.lastTurnMoves ?? [];
    const workingSnap = structuredClone(prev);
    const recovery = actionType === 'heal' ? next.itemRecovery : undefined;
    const recipient = recovery && workingSnap.playerActives[recovery.slot];
    let recoveryDelay = 0;
    if (recovery && recipient?.uid === recovery.uid && recipient.maxHp === recovery.maxHp && recovery.hp > recipient.hp) {
      const restored = recovery.hp - recipient.hp;
      recipient.hp = recovery.hp;
      recipient.status = recovery.status;
      setSnapshot(structuredClone(workingSnap));
      setAutoClearingDelta('player', recovery.slot, {
        key: nextFxId(),
        uid: recovery.uid,
        text: `+${restored}`,
        positive: true,
      });
      // The counterattack may begin while the meter finishes filling. Its impact
      // must follow a visible frame at the healed endpoint, even for a net zero turn.
      recoveryDelay = stepMs(HP_TRAVEL_MS + 95 - (moves.length ? 195 : 0));
    }
    if (moves.length === 0 && recoveryDelay) {
      scheduleFeedback(() => {
        pendingSnapRef.current = null;
        setSnapshot(next);
        setBusyAnimating(false);
      }, recoveryDelay);
      return;
    }
    if (moves.length === 0) {
      pendingSnapRef.current = null;
      setSnapshot(next);
      if (enemyDamaged.length > 0 || playerDamaged.length > 0) {
        if (enemyDamaged.length > 0) {
          setEnemyHitSlots(enemyDamaged.map((c) => c.idx));
          enemyDamaged.forEach((c) => {
            setAutoClearingDelta('enemy', c.idx, {
              key: nextFxId(),
              uid: next.enemyActives[c.idx]?.uid,
              text: `${c.diff}`,
              positive: false,
            });
          });
        }
        if (playerDamaged.length > 0) {
          setPlayerHitSlots(playerDamaged.map((c) => c.idx));
          playerDamaged.forEach((c) => {
            setAutoClearingDelta('player', c.idx, {
              key: nextFxId(),
              uid: next.playerActives[c.idx]?.uid,
              text: `${c.diff}`,
              positive: false,
            });
          });
        }
        battleAudio.playHit(false);
        scheduleFeedback(() => {
          setEnemyHitSlots([]);
          setPlayerHitSlots([]);
          setBusyAnimating(false);
        }, stepMs(220));
      } else {
        setBusyAnimating(false);
      }
      return;
    }

    const playMoveStep = (idx: number) => {
      if (idx >= moves.length) {
        pendingSnapRef.current = null;
        setSnapshot(next);
        setActiveActor(null);
        setFaintingSlots([]);
        setMoveBanner(null);
        setStageDim(null);
        setEnemyHitSlots([]);
        setPlayerHitSlots([]);
        setStageShake('none');
        setImpactFlash(null);
        setCanvasVfx(null);
        setBusyAnimating(false);
        return;
      }

      const move = moves[idx];
      const vfx = resolveMoveVfx({
        moveId: move.moveId,
        type: move.type,
        category: move.category,
        basePower: move.basePower,
        target: move.target,
        isZOrMax: move.isZOrMax,
      });
      const moveLabel = move.moveNameZh || getMoveZh(move.moveId, move.moveId);
      const actStyle: 'dash' | 'charge' =
        move.category === 'Physical' && !vfx.isSpread ? 'dash' : 'charge';

      // Beat 1 (0ms): Move callout + attacker preparation + optional backdrop dim
      setMoveBanner({
        key: nextFxId(),
        label: moveLabel,
        type: move.type,
        side: move.attackerSide,
        intensity: vfx.intensity,
      });
      setActiveActor({ side: move.attackerSide, slot: move.attackerSlot, style: actStyle });
      if (vfx.intensity === 'heavy' || vfx.intensity === 'signature') {
        setStageDim({
          key: nextFxId(),
          color: vfx.color,
          signature: vfx.intensity === 'signature',
        });
      } else {
        setStageDim(null);
      }

      const rawHits = move.hits ?? [];
      const fallbackOpposingSide: 'enemy' | 'player' =
        move.attackerSide === 'player' ? 'enemy' : 'player';

      // Beat 2 (80ms): Fire HD Canvas VFX across stage
      scheduleFeedback(() => {
        let vfxSide: 'enemy' | 'player';
        let vfxSlots: number[];
        if (move.category === 'Status') {
          const isDebuffOrAttackSide = vfx.kind === 'debuff' || Boolean(move.targetSide && move.targetSide !== move.attackerSide);
          vfxSide = isDebuffOrAttackSide ? (move.targetSide ?? fallbackOpposingSide) : move.attackerSide;
          const activeList = vfxSide === 'enemy' ? workingSnap.enemyActives : workingSnap.playerActives;
          if (vfx.isSpread && workingSnap.doubles) {
            vfxSlots = activeList.map((m, i) => (!m.fainted ? i : -1)).filter((i) => i >= 0);
          } else {
            vfxSlots = [vfxSide === move.attackerSide ? move.attackerSlot : (move.targetSlot ?? 0)];
          }
        } else if (rawHits.length > 0) {
          vfxSide = rawHits[0].side;
          vfxSlots = rawHits.map((h) => h.slot);
        } else {
          vfxSide = move.targetSide ?? fallbackOpposingSide;
          const activeList = vfxSide === 'enemy' ? workingSnap.enemyActives : workingSnap.playerActives;
          if (vfx.isSpread && workingSnap.doubles) {
            vfxSlots = activeList.map((m, i) => (!m.fainted ? i : -1)).filter((i) => i >= 0);
          } else {
            vfxSlots = [move.targetSlot ?? 0];
          }
        }

        if (vfxSlots.length === 0) vfxSlots = [0];

        if (!move.missed) {
          const vfxTargets =
            rawHits.length > 0
              ? rawHits.map((h) => ({ side: h.side, slot: h.slot }))
              : vfxSlots.map((s) => ({ side: vfxSide, slot: s }));
          setCanvasVfx({
            id: nextFxId(),
            kind: vfx.kind,
            side: vfxSide,
            attackerSide: move.attackerSide,
            attackerSlot: move.attackerSlot,
            targetSlots: vfxSlots,
            targets: vfxTargets,
            doubles: workingSnap.doubles,
            color: vfx.color,
            secondaryColor: vfx.secondaryColor,
            intensity: vfx.intensity,
          });
        }
        const accentSfx =
          vfx.intensity === 'signature' ||
          rawHits.some((h) => Boolean(h.superEffective || h.crit));
        battleAudio.playMoveSfx(vfx.kind, accentSfx);

        // Beat 3 (195ms total): Hit-stop white flash + incremental HP deduction + floating delta
        scheduleFeedback(() => {
          setActiveActor(null);

          const eHit: number[] = [];
          const pHit: number[] = [];
          const newlyFainted: Array<{ side: 'player' | 'enemy'; slot: number }> = [];
          let anyCrit = false;
          let anySuper = false;

          if (rawHits.length > 0) {
            rawHits.forEach((h) => {
              const list = h.side === 'enemy' ? workingSnap.enemyActives : workingSnap.playerActives;
              const targetMon = list[h.slot];
              if (!targetMon) return;
              if (h.crit) anyCrit = true;
              if (h.superEffective) anySuper = true;

              const callout = h.crit ? '击中要害!' : h.superEffective ? '效果绝佳!' : undefined;
              let diff = 0;
              if (typeof h.hpAfter === 'number') {
                const clamped = Math.max(0, Math.min(targetMon.maxHp, h.hpAfter));
                diff = clamped - targetMon.hp;
                targetMon.hp = clamped;
                if (h.fainted || clamped <= 0) {
                  targetMon.hp = 0;
                  targetMon.fainted = true;
                  newlyFainted.push({ side: h.side, slot: h.slot });
                }
              }

              if (diff < 0 || h.fainted) {
                if (h.side === 'enemy') eHit.push(h.slot);
                else pHit.push(h.slot);
              }

              if (diff < 0) {
                setAutoClearingDelta(h.side, h.slot, {
                  key: nextFxId(),
                  uid: targetMon.uid,
                  text: `${diff}`,
                  positive: false,
                  callout,
                });
              } else if (h.immune) {
                setAutoClearingDelta(h.side, h.slot, {
                  key: nextFxId(),
                  uid: targetMon.uid,
                  text: '无效',
                  positive: false,
                });
              }
            });
            setSnapshot(structuredClone(workingSnap));
          } else if (move.missed) {
            const missSide = move.targetSide ?? fallbackOpposingSide;
            const missSlot = move.targetSlot ?? 0;
            const missMon = (missSide === 'enemy' ? workingSnap.enemyActives : workingSnap.playerActives)[missSlot];
            setAutoClearingDelta(missSide, missSlot, {
              key: nextFxId(),
              uid: missMon?.uid,
              text: '未命中',
              positive: false,
            });
          }

          setEnemyHitSlots(eHit);
          setPlayerHitSlots(pHit);
          setFaintingSlots(newlyFainted);

          if (eHit.length > 0 || pHit.length > 0) {
            if (anyCrit || anySuper || vfx.intensity !== 'normal') {
              setImpactFlash({
                key: nextFxId(),
                color: anyCrit
                  ? 'rgba(254,240,138,0.48)'
                  : vfx.intensity === 'signature'
                    ? `${vfx.color}55`
                    : 'rgba(255,255,255,0.28)',
              });
            }
            const heavyShake = anyCrit || anySuper || vfx.intensity !== 'normal';
            setStageShake(heavyShake ? 'heavy' : 'sm');
            triggerHaptic(heavyShake ? [26, 32, 58] : 18);
          }

          // Clear step transient flags & launch next move (total ~375ms/move at x1)
          scheduleFeedback(() => {
            setEnemyHitSlots([]);
            setPlayerHitSlots([]);
            setFaintingSlots([]);
            setStageShake('none');
            setImpactFlash(null);
            setMoveBanner(null);
            setStageDim(null);
            playMoveStep(idx + 1);
          }, stepMs(180));
        }, stepMs(115));
      }, stepMs(80));
    };

    if (recoveryDelay) scheduleFeedback(() => playMoveStep(0), recoveryDelay);
    else playMoveStep(0);
  };

  const dispatchAction = async (action: Parameters<RogueBattleSession['submitAction']>[0]) => {
    if (!sessionRef.current || busyAnimating || dispatchingActionRef.current) return;
    if (confirmRareFlee) setConfirmRareFlee(false);

    if (action.type === 'ball') {
      if (!snapshot.canCatch || snapshot.speciesClauseBlocked || (bag.balls[action.ballId] ?? 0) <= 0) return;
    } else if (action.type === 'heal') {
      if (config.activeCurses?.includes('curse_no_battle_heal')) return;
      if ((bag.heals[action.itemId] ?? 0) <= 0) return;
      if (snapshot.doubles && (snapshot.pendingDoublesChoices?.length ?? 0) > 0) return;
      const controlledActive =
        snapshot.playerActives[snapshot.activeControlSlot] ?? snapshot.playerActives[0];
      const isReviveItem = action.itemId === 'revive' || action.itemId === 'max-revive';
      const isPpItem =
        action.itemId === 'ether' || action.itemId === 'max-ether' || action.itemId === 'max-elixir';
      const isXStatItem =
        action.itemId === 'x-attack' ||
        action.itemId === 'x-defense' ||
        action.itemId === 'x-sp-atk' ||
        action.itemId === 'x-speed';
      const isDireHit = action.itemId === 'dire-hit';
      if (action.itemId === 'gimmick-charge') return;
      {
      const targetMon =
        action.partySlot != null
          ? snapshot.playerParty[action.partySlot - 1]
          : isReviveItem
            ? snapshot.playerParty.find((p) => p.fainted || p.hp <= 0)
            : controlledActive;
      if (!targetMon) return;

      if (isReviveItem) {
        if (!targetMon.fainted && targetMon.hp > 0) return;
      } else if (isDireHit) {
        if (!controlledActive || controlledActive.fainted || controlledActive.hp <= 0) return;
        if (controlledActive.volatiles?.some((v) => v.id === 'focusenergy')) return;
      } else if (isXStatItem) {
        if (!controlledActive || controlledActive.fainted || controlledActive.hp <= 0) return;
        const statKey =
          action.itemId === 'x-attack'
            ? 'atk'
            : action.itemId === 'x-defense'
              ? 'def'
              : action.itemId === 'x-sp-atk'
                ? 'spa'
                : 'spe';
        if ((controlledActive.boosts?.[statKey] ?? 0) >= 6) return;
      } else if (action.itemId === 'full-heal') {
        if (targetMon.fainted || targetMon.hp <= 0 || !targetMon.status) return;
      } else if (isPpItem) {
        if (targetMon.fainted || targetMon.hp <= 0) return;
        const isControlledActive = controlledActive && targetMon.uid === controlledActive.uid;
        const hasMissingPp = isControlledActive
          ? (controlledActive?.hasMissingPp ??
              snapshot.availableMoves.some((m) => m.id !== 'struggle' && m.pp < m.maxPp))
          : Boolean(targetMon.hasMissingPp);
        if (!hasMissingPp) return;
      } else if (action.itemId === 'full-restore') {
        if (targetMon.fainted || targetMon.hp <= 0) return;
        if (targetMon.hp >= targetMon.maxHp && !targetMon.status) return;
      } else {
        if (targetMon.fainted || targetMon.hp <= 0) return;
        if (targetMon.hp >= targetMon.maxHp) return;
      }
      }
    }

    const prevSnap = snapshot;
    dispatchingActionRef.current = true;
    let nextSnap: BattleSnapshot;
    const needsWait = sessionRef.current.needsAsyncAi() && (action.type === 'move' || action.type === 'switch');
    let thinkTimer: ReturnType<typeof setTimeout> | null = null;
    try {
      if (needsWait) {
        thinkTimer = setTimeout(() => setAiThinking(true), 80);
      }
      nextSnap = await sessionRef.current.submitActionAsync(action);
    } finally {
      if (thinkTimer) clearTimeout(thinkTimer);
      setAiThinking(false);
      dispatchingActionRef.current = false;
    }

    if (action.type === 'ball') {
      if (!nextSnap.lastBallRejected) {
        setBag((prev) => ({
          ...prev,
          balls: { ...prev.balls, [action.ballId]: Math.max(0, (prev.balls[action.ballId] ?? 0) - 1) },
        }));
      }
    } else if (action.type === 'heal') {
      if (!nextSnap.lastHealRejected) {
        setBag((prev) => ({
          ...prev,
          heals: { ...prev.heals, [action.itemId]: Math.max(0, (prev.heals[action.itemId] ?? 0) - 1) },
        }));
      }
      setPendingHealItem(null);
    }

    if (nextSnap.forceSwitch) setActionTab('party');
    playSteppedFeedback(prevSnap, nextSnap, action.type, action.type === 'ball' ? action.ballId : undefined);
  };

  const getEffectivePostParty = (): RogueMonInstance[] => {
    if (postPartyOverride) return postPartyOverride;
    const synced = ensurePostBattleSync();
    if (synced) return synced.party;
    return initialParty;
  };

  const handlePostBattleEvolve = (uid: string, targetSpeciesId: string) => {
    if (finishing) return;
    const cloned = structuredClone(getEffectivePostParty());
    const mon = cloned.find((m) => m.uid === uid);
    const wasNincada = mon?.speciesId === 'nincada';
    const preEvoSnapshot = wasNincada && mon ? structuredClone(mon) : null;
    const willReleaseFainted = Boolean(
      !isRentalSim && (config.releaseFainted || config.activeCurses?.includes('curse_release_fainted'))
    );
    const effectiveOccupied = willReleaseFainted
      ? cloned.filter((m) => m.currentHp > 0).length
      : cloned.length;
    if (mon && evolveRogueMon(mon, targetSpeciesId, false, undefined, Boolean(config.patchMode))) {
      if (wasNincada && mon.speciesId === 'ninjask' && preEvoSnapshot && effectiveOccupied < maxPartySize) {
        const shedinja = createShedinjaClone(preEvoSnapshot);
        if (shedinja) cloned.push(shedinja);
      }
      battleAudio.playCaptureSuccess();
      triggerHaptic([30, 40, 30, 40, 80]);
      setPostPartyOverride(cloned);
    }
  };

  const handleConfirmSurrender = () => {
    if (finishing || !sessionRef.current) return;
    setConfirmSurrenderOpen(false);
    setFinishing(true);
    setFinishError(null);
    const exported = sessionRef.current.exportSyncedPartyWithItemRestore(bagRef.current);
    Promise.resolve(
      onFinish({
        outcome: 'FLED',
        syncedParty: exported.party,
        bag: exported.bag ?? bagRef.current,
        moneyReward: 0,
        expGainedTotal: 0,
        caughtMon: null,
        faintedInBattle: snapshot.faintedInBattle ?? 0,
        faintedPlayerUids: isRentalSim ? undefined : snapshot.faintedPlayerUids,
        gimmickCharges: isRentalSim ? undefined : snapshot.gimmickCharges,
        aiBattleReport: isRentalSim ? undefined : sessionRef.current?.getAiBattleReport(),
      })
    )
      .then((res) => {
        if (res === false && isMountedRef.current) {
          setFinishing(false);
          setFinishError('退出同步失败，请重试');
        }
      })
      .catch((err) => {
        if (isMountedRef.current) {
          setFinishing(false);
          setFinishError(err instanceof Error && err.message ? err.message : '退出同步失败，请重试');
        }
      });
  };

  const handleConfirmFinish = (mode: 'auto_or_swap' | 'safari_only' = 'auto_or_swap') => {
    if (finishing || !sessionRef.current || snapshot.outcome === 'ONGOING') return;
    setFinishing(true);
    setFinishError(null);
    const syncedParty = structuredClone(getEffectivePostParty());
    const syncedResult = ensurePostBattleSync();
    const finalBag = structuredClone(syncedResult?.bag ?? bagRef.current);
    const willReleaseFainted = Boolean(
      config.releaseFainted || config.activeCurses?.includes('curse_release_fainted')
    );
    const effectiveOccupiedSlots = willReleaseFainted
      ? syncedParty.filter((m) => m.currentHp > 0).length
      : syncedParty.length;

    // The judge reserves the pre-replacement team. Item return and the
    // actual roster change happen only on the server when claiming.
    const contestBattle: BattleFinishPayload['contestBattle'] =
      roomType === 'CATCHING_CONTEST' && snapshot.outcome !== 'LOSE' ? {
        party: structuredClone(syncedParty), heals: finalBag.heals,
        heldItems: syncedResult?.bag.heldItems ?? bagRef.current.heldItems,
        faintedInBattle: snapshot.faintedInBattle ?? 0,
        faintedPlayerUids: isRentalSim ? undefined : snapshot.faintedPlayerUids,
        gimmickCharges: snapshot.gimmickCharges,
        choice: !snapshot.caughtMon ? { kind: 'none' }
          : mode === 'safari_only' ? { kind: 'safari' }
          : config.activeCurses?.includes('curse_species_clause') &&
            syncedParty.some(
              (m) =>
                m.speciesId === snapshot.caughtMon!.speciesId ||
                getBaseEggSpeciesId(m.speciesId) === getBaseEggSpeciesId(snapshot.caughtMon!.speciesId)
            )
            ? { kind: 'restricted' }
          : effectiveOccupiedSlots >= maxPartySize && replaceUid
            ? { kind: 'replace', uid: replaceUid } : { kind: 'join' },
      } : undefined;
    if (snapshot.caughtMon && mode !== 'safari_only' && !contestBattle) {
      const speciesClauseBlocked =
        Boolean(config.activeCurses?.includes('curse_species_clause')) &&
        syncedParty.some(
          (m) =>
            m.speciesId === snapshot.caughtMon!.speciesId ||
            getBaseEggSpeciesId(m.speciesId) === getBaseEggSpeciesId(snapshot.caughtMon!.speciesId)
        );
      if (!speciesClauseBlocked) {
        if (effectiveOccupiedSlots < maxPartySize) {
          // Do NOT overwrite fainted mons client-side: append caughtMon so server releases fainted mons, returns held items, then keeps caughtMon!
          syncedParty.push(snapshot.caughtMon);
        } else if (replaceUid) {
          const idx = syncedParty.findIndex((m) => m.uid === replaceUid);
          if (idx >= 0) {
            const replacedItem = syncedParty[idx]?.item;
            if (replacedItem) {
              const itemKey = replacedItem.toLowerCase().replace(/[^a-z0-9]/g, '');
              if (itemKey) {
                finalBag.heldItems = finalBag.heldItems ?? {};
                finalBag.heldItems[itemKey] = (finalBag.heldItems[itemKey] ?? 0) + 1;
              }
            }
            syncedParty[idx] = snapshot.caughtMon;
          }
        }
      }
    }

    const leadEnemy = snapshot.enemyActives[0];
    Promise.resolve(
      onFinish({
        outcome: snapshot.outcome,
        syncedParty: willReleaseFainted ? syncedParty : syncedParty.slice(0, maxPartySize),
        bag: finalBag,
        moneyReward: isRentalSim ? 0 : snapshot.moneyReward,
        expGainedTotal: isRentalSim ? 0 : snapshot.expGainedTotal,
        caughtMon: snapshot.caughtMon,
        faintedInBattle: isRentalSim ? 0 : (snapshot.faintedInBattle ?? 0),
        faintedPlayerUids: isRentalSim ? undefined : snapshot.faintedPlayerUids,
        gimmickCharges: isRentalSim ? undefined : snapshot.gimmickCharges,
        enemyLeadRemainingHp: leadEnemy ? leadEnemy.hp : undefined,
        enemyLeadStatus: leadEnemy ? leadEnemy.status : undefined,
        contestBattle,
        aiBattleReport: isRentalSim ? undefined : sessionRef.current?.getAiBattleReport(),
      })
    )
      .then((res) => {
        if (res === false && isMountedRef.current) {
          setFinishing(false);
          setFinishError(progressUi.rejected);
        }
      })
      .catch((err) => {
        if (isMountedRef.current) {
          setFinishing(false);
          setFinishError(err instanceof Error && err.message ? err.message : '战果同步失败，请重试');
        }
      });
  };

  const effectiveTab: ActionTab = snapshot.forceSwitch ? 'party' : actionTab;
  const totalBalls = Object.values(bag.balls).reduce((s, n) => s + (n ?? 0), 0);
  const FIELD_ONLY_HEALS = new Set(['pp-up', 'rare-candy', 'ability-capsule', 'ability-patch', 'gimmick-charge']);
  const totalHeals = Object.entries(bag.heals).reduce(
    (s, [k, n]) => (FIELD_ONLY_HEALS.has(k) ? s : s + (n ?? 0)),
    0
  );

  const cycleLocalSpeed = () => {
    const next: BattleSpeedMode = speedMode === 1 ? 2 : speedMode === 2 ? 'skip' : 1;
    battleAudio.setSpeedMode(next);
  };

  useEffect(() => {
    onBallCountChange?.(totalBalls);
  }, [totalBalls, onBallCountChange]);

  const lastLogId = snapshot.logs[snapshot.logs.length - 1]?.id ?? 0;
  useEffect(() => {
    if (infoTab === 'log') {
      logEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [lastLogId, infoTab]);

  // Reset transient selection / gimmick arming whenever active turn, control slot, or active mon changes
  useEffect(() => {
    setSelectedMoveSlot(null);
    setArmedGimmick(null);
  }, [snapshot.turn, snapshot.activeControlSlot, snapshot.playerActive?.uid]);

  // Auto-switch doubles target slot if the currently targeted enemy fainted
  useEffect(() => {
    if (!snapshot.doubles) return;
    if (selectedTargetSlot < 0) {
      const allyIdx = snapshot.activeControlSlot === 0 ? 1 : 0;
      const expectedAllySlot = -(allyIdx + 1);
      const allyMon = snapshot.playerActives[allyIdx];
      const selfSlot = -(snapshot.activeControlSlot + 1);
      const allyOk = selectedTargetSlot === expectedAllySlot && allyMon && !allyMon.fainted;
      const selfOk = selectedTargetSlot === selfSlot;
      if (allyOk || selfOk) return;
      const firstAliveIdx = snapshot.enemyActives.findIndex((e) => !e.fainted);
      setSelectedTargetSlot(firstAliveIdx >= 0 ? firstAliveIdx + 1 : 1);
      return;
    }
    const currentTarget = snapshot.enemyActives[selectedTargetSlot - 1];
    if (!currentTarget || currentTarget.fainted) {
      const firstAliveIdx = snapshot.enemyActives.findIndex((e) => !e.fainted);
      if (firstAliveIdx >= 0 && firstAliveIdx + 1 !== selectedTargetSlot) {
        setSelectedTargetSlot(firstAliveIdx + 1);
      }
    }
  }, [snapshot.doubles, snapshot.activeControlSlot, snapshot.enemyActives, snapshot.playerActives, selectedTargetSlot]);

  // Reset ally target selection to living enemy whenever active control slot or turn advances
  useEffect(() => {
    if (!snapshot.doubles) return;
    setSelectedTargetSlot((prev) => {
      if (prev > 0) {
        const cur = snapshot.enemyActives[prev - 1];
        if (cur && !cur.fainted) return prev;
      }
      const firstAliveIdx = snapshot.enemyActives.findIndex((e) => !e.fainted);
      return firstAliveIdx >= 0 ? firstAliveIdx + 1 : 1;
    });
  }, [snapshot.doubles, snapshot.activeControlSlot, snapshot.turn]);

  const getSpriteMotionClass = (side: 'player' | 'enemy', slot: number, isHit: boolean) => {
    if (faintingSlots.some((f) => f.side === side && f.slot === slot)) {
      return 'animate-faint-drop';
    }
    if (isHit) return 'animate-hit-impact';
    if (activeActor && activeActor.side === side && activeActor.slot === slot) {
      if (activeActor.style === 'dash') {
        return side === 'player' ? 'animate-contact-dash-player' : 'animate-contact-dash-enemy';
      }
      return 'animate-special-charge';
    }
    return 'animate-sprite-idle';
  };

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
          weather={snapshot.weather}
          terrain={snapshot.terrain}
          pseudoWeathers={snapshot.pseudoWeathers}
          stageClassName={`${snapshot.doubles ? '!h-[clamp(188px,27.5dvh,222px)] ' : ''}${
            speedMode === 2 ? 'battle-speed-2x ' : speedMode === 'skip' ? 'battle-speed-skip ' : ''
          }${
            stageShake === 'heavy'
              ? 'animate-screen-shake-heavy'
              : stageShake === 'sm'
                ? 'animate-screen-shake-sm'
                : ''
          }`}
        >

        {/* Backdrop Dimmer + Optional Signature Ribbon for Heavy / Signature Moves */}
        {stageDim && (
          <div
            key={`dim-${stageDim.key}`}
            className="animate-stage-dim pointer-events-none absolute inset-0 z-[18] overflow-hidden bg-slate-950/50"
          >
            {stageDim.signature && (
              <div
                className="animate-signature-ribbon absolute -inset-x-12 top-1/2 h-24 -translate-y-1/2 border-y border-white/35"
                style={{
                  background: `linear-gradient(90deg, transparent 0%, ${stageDim.color}55 35%, ${stageDim.color}88 55%, transparent 100%)`,
                }}
              />
            )}
          </div>
        )}

        {/* 480x280 HD Vector & Additive-Glow Canvas VFX Overlay */}
        <BattleCanvasVfx event={canvasVfx} speedMode={speedMode} />

        {/* Super-Effective / Critical Hit Screen Flash */}
        {impactFlash && (
          <div
            key={`flash-${impactFlash.key}`}
            className="animate-impact-flash pointer-events-none absolute inset-0 z-30"
            style={{ background: impactFlash.color }}
          />
        )}

        {/* Compact Active Move Callout Banner */}
        {moveBanner && (
          <div
            key={`move-banner-${moveBanner.key}`}
            className={`animate-move-callout pointer-events-none absolute left-1/2 z-30 -translate-x-1/2 ${
              snapshot.doubles ? 'top-[68px]' : 'top-1.5'
            }`}
          >
            <div className="flex items-center gap-1.5 whitespace-nowrap rounded-full border border-white/25 bg-slate-950/88 px-2.5 py-0.5 text-[10.5px] font-black text-white shadow-lg backdrop-blur-[2px]">
              <span
                className="inline-block h-2 w-2 rounded-full ring-1 ring-white/55"
                style={{ backgroundColor: TYPE_ACCENT_HEX[moveBanner.type] ?? '#94a3b8' }}
              />
              <span className="text-[9.5px] font-bold text-slate-300">
                {moveBanner.side === 'player' ? '我方' : '敌方'}
              </span>
              <span>{moveBanner.label}</span>
            </div>
          </div>
        )}

        {/* Weather / Terrain / Trick Room Micro-Rail (positioned away from enemy sprite & HUD) */}
        {(() => {
          const trickRoom = snapshot.pseudoWeathers?.find((p) => p.id === 'trickroom');
          if (!snapshot.weather && !snapshot.terrain && !trickRoom) return null;
          return (
            <div
              className={`pointer-events-none absolute z-20 flex gap-1 text-[8.5px] ${
                snapshot.doubles
                  ? 'no-scrollbar left-2 top-[49px] max-w-[48%] flex-row flex-nowrap items-center overflow-x-auto'
                  : 'bottom-[82px] right-2 flex-row flex-wrap items-center justify-end'
              }`}
            >
              {snapshot.weather && (
                <span className="inline-flex items-center gap-1 rounded-md bg-amber-950/85 px-1.5 py-0.5 font-bold text-amber-200 ring-1 ring-amber-400/40 backdrop-blur-[1px]">
                  <WeatherStatusIcon kind={snapshot.weather} className="h-2.5 w-2.5" />
                  <span>{getWeatherZh(snapshot.weather)}</span>
                  <span className="font-pixel-num text-[8px] opacity-85">
                    {snapshot.weatherTurns ? snapshot.weatherTurns : '∞'}
                  </span>
                </span>
              )}
              {snapshot.terrain && (
                <span className="inline-flex items-center gap-1 rounded-md bg-cyan-950/85 px-1.5 py-0.5 font-bold text-cyan-200 ring-1 ring-cyan-400/40 backdrop-blur-[1px]">
                  <WeatherStatusIcon kind={snapshot.terrain} className="h-2.5 w-2.5" />
                  <span>{getTerrainZh(snapshot.terrain)}</span>
                  <span className="font-pixel-num text-[8px] opacity-85">
                    {snapshot.terrainTurns ? snapshot.terrainTurns : '∞'}
                  </span>
                </span>
              )}
              {trickRoom && (
                <span className="inline-flex items-center gap-1 rounded-md bg-violet-950/85 px-1.5 py-0.5 font-bold text-violet-200 ring-1 ring-violet-400/45 backdrop-blur-[1px]">
                  <WeatherStatusIcon kind="trickroom" className="h-2.5 w-2.5" />
                  <span>戏法空间</span>
                  {trickRoom.remainingTurns && (
                    <span className="font-pixel-num text-[8px] opacity-85">{trickRoom.remainingTurns}</span>
                  )}
                </span>
              )}
            </div>
          );
        })()}

        {/* Open Angled Battle Arena (Viewport-Safe Anchored HUD & Grounded Sprites) */}
        <div className="relative z-10 flex-1">
          {/* Enemy Row: Anchored Top-Left HUD + Upper-Right Sprite & Platform (Singles) or Angled 2v2 Stage (Doubles) */}
          {!snapshot.doubles ? (
            (() => {
              const enemy = snapshot.enemyActives[0];
              if (!enemy) return null;
              const delta = enemyDeltas[0];
              const isHit = enemyHitSlots.includes(0);
              const isActingDash =
                activeActor?.side === 'enemy' && activeActor.slot === 0 && activeActor.style === 'dash';
              return (
                <>
                  <div className="absolute left-2 top-2 z-20 w-[54%] max-w-[192px]">
                    <BattleHudPlate
                      key={`single-enemy-hud-${enemy.uid}`}
                      mon={enemy}
                      side="enemy"
                      compact
                      speedMode={speedMode}
                    />
                  </div>
                  <div
                    className={`absolute right-[6%] top-[16%] flex h-[96px] w-[140px] shrink-0 items-end justify-center ${
                      isActingDash ? 'z-[24]' : 'z-10'
                    }`}
                  >
                    <img
                      src={biome.enemyBaseImage}
                      alt=""
                      className="pixelated pointer-events-none absolute -bottom-2 h-11 w-36 object-contain"
                    />
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute bottom-1 h-3 w-16 rounded-full bg-slate-950/38 blur-[2px]"
                    />
                    <BattleFieldHazards
                      side="enemy"
                      sideEffects={snapshot.enemySideEffects}
                      hazardLabels={snapshot.enemyHazards}
                    />
                    {thrownBall && (
                      <div
                        key={`ball-${thrownBall.key}`}
                        className="animate-ball-throw pointer-events-none absolute bottom-5 z-30 flex items-center justify-center"
                      >
                        <ItemSprite
                          itemKey={thrownBall.ballId}
                          className="h-8 w-8 drop-shadow-[0_4px_6px_rgba(0,0,0,0.65)]"
                        />
                      </div>
                    )}
                    {delta && (!delta.uid || delta.uid === enemy.uid) && (
                      <div
                        key={`delta-${delta.key}`}
                        className="animate-float-pop pointer-events-none absolute -top-3 z-30 flex flex-col items-center gap-0.5"
                      >
                        {delta.callout && (
                          <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[9px] font-black tracking-wide text-slate-950 shadow">
                            {delta.callout}
                          </span>
                        )}
                        <span className="rounded-full bg-rose-600/95 px-2 py-0.5 text-xs font-black text-white shadow-lg ring-1 ring-white/30">
                          {delta.text}
                        </span>
                      </div>
                    )}
                    <div className={`relative z-10 mb-0.5 ${getSpriteMotionClass('enemy', 0, isHit)}`}>
                      <PokemonSprite
                        speciesId={enemy.speciesId}
                        dexNum={enemy.dexNum}
                        shiny={enemy.shiny}
                        costumeId={costumeByUid.get(enemy.uid)}
                        onBattlefield
                        variant="sky-gen9"
                        priority="eager"
                        className="h-[88px] w-[88px] object-contain object-bottom drop-shadow-[0_3px_4px_rgba(0,0,0,0.3)]"
                      />
                    </div>
                  </div>
                </>
              );
            })()
          ) : (
            (() => {
              const rawPreviewMove =
                selectedMoveSlot != null && snapshot.outcome === 'ONGOING' && !snapshot.forceSwitch && actionTab === 'moves'
                  ? (snapshot.availableMoves.find((m) => m.slotIndex === selectedMoveSlot) ?? null)
                  : null;
              const previewMeta =
                rawPreviewMove && armedGimmick === 'dynamax'
                  ? snapshot.gimmickState?.maxMovesMeta?.[rawPreviewMove.slotIndex - 1]
                  : rawPreviewMove && armedGimmick === 'zmove'
                    ? snapshot.gimmickState?.zMovesMeta?.[rawPreviewMove.slotIndex - 1]
                    : null;
              const previewMove =
                rawPreviewMove && previewMeta
                  ? { ...rawPreviewMove, target: previewMeta.target ?? rawPreviewMove.target }
                  : rawPreviewMove;
              const previewScope = previewMove ? classifyMoveTarget(previewMove.target) : null;
              const resolvedTarget = resolveTargetForMove(previewMove, selectedTargetSlot, snapshot);
              const isEnemyTargeted = (idx: number) => {
                const foe = snapshot.enemyActives[idx];
                if (!foe || foe.fainted) return false;
                if (previewScope === 'spread_foes' || previewScope === 'spread_all') return true;
                if (previewScope === 'self_or_auto' || previewScope === 'ally_only' || previewScope === 'ally_or_self') {
                  return false;
                }
                return resolvedTarget === idx + 1;
              };

              return (
                <>
                  {/* Top Doubles Enemy HUD Row */}
                  <div className="absolute inset-x-1.5 top-1.5 z-20 grid grid-cols-2 gap-1.5">
                    {snapshot.enemyActives.map((enemy, idx) => {
                      const slotNum = idx + 1;
                      return (
                        <BattleHudPlate
                          key={`enemy-hud-${enemy.uid}-${idx}`}
                          mon={enemy}
                          side="enemy"
                          doublesSlim
                          speedMode={speedMode}
                          isTarget={isEnemyTargeted(idx)}
                          onClick={() => !enemy.fainted && setSelectedTargetSlot(slotNum)}
                        />
                      );
                    })}
                  </div>

                  {/* Side-Level Doubles Enemy Hazards (independent of Slot 0 faint grayscale) */}
                  <div className="pointer-events-none absolute right-[12%] top-[36%] z-[14] h-14 w-[132px]">
                    <BattleFieldHazards
                      side="enemy"
                      sideEffects={snapshot.enemySideEffects}
                      hazardLabels={snapshot.enemyHazards}
                    />
                  </div>

                  {/* Staggered Upper-Right 2v2 Enemy Platforms & Grounded Sprites */}
                  {snapshot.enemyActives.map((enemy, idx) => {
                    const slotNum = idx + 1;
                    const targeted = isEnemyTargeted(idx);
                    const delta = enemyDeltas[idx];
                    const isHit = enemyHitSlots.includes(idx);
                    const isActingDash =
                      activeActor?.side === 'enemy' && activeActor.slot === idx && activeActor.style === 'dash';
                    const posCls =
                      idx === 0
                        ? `right-[24%] top-[25%] ${isActingDash ? 'z-[24]' : 'z-10'} h-[66px] w-[94px]`
                        : `right-[2%] top-[34%] ${isActingDash ? 'z-[24]' : 'z-[12]'} h-[66px] w-[94px]`;
                    const spriteSizeCls = 'h-[62px] w-[62px]';
                    return (
                      <button
                        key={`enemy-sprite-${enemy.uid}-${idx}`}
                        type="button"
                        disabled={enemy.fainted}
                        aria-label={`选择敌方${slotNum}号位 ${getSpeciesZh(enemy.speciesId, enemy.name)}`}
                        onClick={() => !enemy.fainted && setSelectedTargetSlot(slotNum)}
                        className={`absolute flex cursor-pointer items-end justify-center bg-transparent p-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/80 ${posCls} ${
                          enemy.fainted && !faintingSlots.some((f) => f.side === 'enemy' && f.slot === idx)
                            ? 'pointer-events-none opacity-35 grayscale'
                            : ''
                        }`}
                      >
                        <img
                          src={biome.enemyBaseImage}
                          alt=""
                          className={`pixelated pointer-events-none absolute -bottom-1 h-8 w-24 object-contain ${
                            targeted ? 'drop-shadow-[0_0_8px_rgba(251,191,36,0.75)]' : ''
                          }`}
                        />
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute bottom-0.5 h-2.5 w-14 rounded-full bg-slate-950/38 blur-[2px]"
                        />
                        {targeted && (
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute bottom-0.5 h-4 w-16 rounded-[100%] border-2 border-amber-400/90 shadow-[0_0_10px_rgba(251,191,36,0.7)]"
                          />
                        )}
                        {thrownBall && !enemy.fainted && (
                          <div
                            key={`ball-${thrownBall.key}`}
                            className="animate-ball-throw pointer-events-none absolute bottom-3 z-30 flex items-center justify-center"
                          >
                            <ItemSprite
                              itemKey={thrownBall.ballId}
                              className="h-7 w-7 drop-shadow-[0_4px_6px_rgba(0,0,0,0.65)]"
                            />
                          </div>
                        )}
                        {delta && (!delta.uid || delta.uid === enemy.uid) && (
                          <div
                            key={`delta-${delta.key}`}
                            className="animate-float-pop pointer-events-none absolute -top-2 z-30 flex flex-col items-center gap-0.5"
                          >
                            {delta.callout && (
                              <span className="whitespace-nowrap rounded bg-amber-400 px-1 py-0.5 text-[8.5px] font-black text-slate-950 shadow">
                                {delta.callout}
                              </span>
                            )}
                            <span className="rounded-full bg-rose-600/95 px-1.5 py-0.5 text-[10px] font-black text-white shadow">
                              {delta.text}
                            </span>
                          </div>
                        )}
                        <div className={`relative z-10 mb-0.5 ${getSpriteMotionClass('enemy', idx, isHit)}`}>
                          <PokemonSprite
                            speciesId={enemy.speciesId}
                            dexNum={enemy.dexNum}
                            shiny={enemy.shiny}
                            costumeId={costumeByUid.get(enemy.uid)}
                            onBattlefield
                            variant="sky-gen9"
                            priority="eager"
                            className={`${spriteSizeCls} object-contain object-bottom drop-shadow-[0_3px_4px_rgba(0,0,0,0.28)]`}
                          />
                        </div>
                      </button>
                    );
                  })}
                </>
              );
            })()
          )}

          {/* Player Row: Angled Platform & Large Grounded Back-Sprite Bottom-Left + HUD Bottom-Right */}
          {!snapshot.doubles ? (
            (() => {
              const mon = snapshot.playerActives[0];
              if (!mon) return null;
              const isControlling = snapshot.activeControlSlot === 0 && snapshot.outcome === 'ONGOING';
              const delta = playerDeltas[0];
              const isHit = playerHitSlots.includes(0);
              const isActingDash =
                activeActor?.side === 'player' && activeActor.slot === 0 && activeActor.style === 'dash';
              return (
                <>
                  <div
                    className={`absolute bottom-[5%] left-[5%] flex h-[108px] w-[148px] shrink-0 items-end justify-center ${
                      isActingDash ? 'z-[24]' : 'z-10'
                    }`}
                  >
                    <img
                      src={biome.playerBaseImage}
                      alt=""
                      className="pixelated pointer-events-none absolute -bottom-2.5 h-12 w-40 object-contain"
                    />
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute bottom-1 h-3.5 w-20 rounded-full bg-slate-950/40 blur-[2px]"
                    />
                    <BattleFieldHazards
                      side="player"
                      sideEffects={snapshot.playerSideEffects}
                      hazardLabels={snapshot.playerHazards}
                    />
                    {delta && (!delta.uid || delta.uid === mon.uid) && (
                      <div
                        key={`delta-${delta.key}`}
                        className="animate-float-pop pointer-events-none absolute -top-3 z-30 flex flex-col items-center gap-0.5"
                      >
                        {delta.callout && (
                          <span className="whitespace-nowrap rounded bg-amber-400 px-1.5 py-0.5 text-[9.5px] font-black text-slate-950 shadow">
                            {delta.callout}
                          </span>
                        )}
                        <span
                          className={`rounded-full px-2 py-0.5 text-xs font-black text-white shadow-lg ring-1 ring-white/30 ${
                            delta.positive ? 'bg-emerald-500/95' : 'bg-rose-600/95'
                          }`}
                        >
                          {delta.text}
                        </span>
                      </div>
                    )}
                    <div className={`relative z-10 mb-0.5 ${getSpriteMotionClass('player', 0, isHit)}`}>
                      <PokemonSprite
                        speciesId={mon.speciesId}
                        dexNum={mon.dexNum}
                        shiny={mon.shiny}
                        costumeId={costumeByUid.get(mon.uid)}
                        onBattlefield
                        variant="sky-gen9-back"
                        priority="eager"
                        className="h-[104px] w-[104px] object-contain object-bottom drop-shadow-[0_4px_5px_rgba(0,0,0,0.34)]"
                      />
                    </div>
                  </div>
                  <div className="absolute bottom-2.5 right-2 z-20 w-[54%] max-w-[192px]">
                    <BattleHudPlate
                      key={`single-player-hud-${mon.uid}`}
                      mon={mon}
                      side="player"
                      compact
                      speedMode={speedMode}
                      isControlling={isControlling}
                    />
                  </div>
                </>
              );
            })()
          ) : (
            (() => {
              const rawPreviewMove =
                selectedMoveSlot != null && snapshot.outcome === 'ONGOING' && !snapshot.forceSwitch && actionTab === 'moves'
                  ? (snapshot.availableMoves.find((m) => m.slotIndex === selectedMoveSlot) ?? null)
                  : null;
              const previewMeta =
                rawPreviewMove && armedGimmick === 'dynamax'
                  ? snapshot.gimmickState?.maxMovesMeta?.[rawPreviewMove.slotIndex - 1]
                  : rawPreviewMove && armedGimmick === 'zmove'
                    ? snapshot.gimmickState?.zMovesMeta?.[rawPreviewMove.slotIndex - 1]
                    : null;
              const previewMove =
                rawPreviewMove && previewMeta
                  ? { ...rawPreviewMove, target: previewMeta.target ?? rawPreviewMove.target }
                  : rawPreviewMove;
              const previewScope = previewMove ? classifyMoveTarget(previewMove.target) : null;
              const resolvedTarget = resolveTargetForMove(previewMove, selectedTargetSlot, snapshot);
              const queuedSet = new Set((snapshot.pendingDoublesChoices ?? []).map((c) => c.slot));
              const isPlayerTargeted = (idx: number) => {
                const pm = snapshot.playerActives[idx];
                if (!pm || pm.fainted) return false;
                if (previewScope === 'spread_all' && idx !== snapshot.activeControlSlot) return true;
                if (
                  (previewScope === 'ally_only' || previewScope === 'ally_or_self' || previewScope === 'foe_or_ally') &&
                  resolvedTarget === -(idx + 1)
                ) {
                  return true;
                }
                if (!previewMove && selectedTargetSlot === -(idx + 1)) return true;
                return false;
              };

              return (
                <>
                  {/* Side-Level Doubles Player Hazards (independent of Slot 0 faint grayscale) */}
                  <div className="pointer-events-none absolute bottom-[22%] left-[10%] z-[14] h-14 w-[144px]">
                    <BattleFieldHazards
                      side="player"
                      sideEffects={snapshot.playerSideEffects}
                      hazardLabels={snapshot.playerHazards}
                    />
                  </div>

                  {/* Staggered Lower-Left 2v2 Player Platforms & Large Grounded Back-Sprites */}
                  {snapshot.playerActives.map((mon, idx) => {
                    const isControlling = snapshot.activeControlSlot === idx && snapshot.outcome === 'ONGOING';
                    const isAllyTapAllowed = idx !== snapshot.activeControlSlot && !mon.fainted;
                    const targeted = isPlayerTargeted(idx);
                    const delta = playerDeltas[idx];
                    const isHit = playerHitSlots.includes(idx);
                    const isActingDash =
                      activeActor?.side === 'player' && activeActor.slot === idx && activeActor.style === 'dash';
                    const posCls =
                      idx === 0
                        ? `left-[2%] bottom-[26%] ${isActingDash ? 'z-[24]' : 'z-[13]'} h-[66px] w-[94px]`
                        : `left-[24%] bottom-[11%] ${isActingDash ? 'z-[24]' : 'z-[15]'} h-[66px] w-[94px]`;
                    const spriteSizeCls = 'h-[62px] w-[62px]';
                    const inner = (
                      <>
                        <img
                          src={biome.playerBaseImage}
                          alt=""
                          className={`pixelated pointer-events-none absolute -bottom-1 h-8 w-24 object-contain ${
                            isControlling
                              ? 'drop-shadow-[0_0_8px_rgba(31,195,179,0.65)]'
                              : targeted
                                ? 'drop-shadow-[0_0_8px_rgba(251,191,36,0.75)]'
                                : ''
                          }`}
                        />
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute bottom-0.5 h-2.5 w-14 rounded-full bg-slate-950/40 blur-[2px]"
                        />
                        {isControlling && (
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute bottom-0 h-4 w-20 rounded-[100%] border-2 border-[color:var(--skin-accent)]/85 shadow-[0_0_10px_rgba(31,195,179,0.6)]"
                          />
                        )}
                        {targeted && (
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute bottom-0 h-4 w-20 rounded-[100%] border-2 border-amber-400/90 shadow-[0_0_10px_rgba(251,191,36,0.7)]"
                          />
                        )}
                        {delta && (!delta.uid || delta.uid === mon.uid) && (
                          <div
                            key={`delta-${delta.key}`}
                            className="animate-float-pop pointer-events-none absolute -top-2 z-30 flex flex-col items-center gap-0.5"
                          >
                            {delta.callout && (
                              <span className="whitespace-nowrap rounded bg-amber-400 px-1 py-0.5 text-[8.5px] font-black text-slate-950 shadow">
                                {delta.callout}
                              </span>
                            )}
                            <span
                              className={`rounded-full px-1.5 py-0.5 text-[10px] font-black text-white shadow ${
                                delta.positive ? 'bg-emerald-500/95' : 'bg-rose-600/95'
                              }`}
                            >
                              {delta.text}
                            </span>
                          </div>
                        )}
                        <div
                          className={`relative z-10 mb-0.5 transition-transform ${
                            isControlling
                              ? 'scale-105'
                              : mon.fainted && !faintingSlots.some((f) => f.side === 'player' && f.slot === idx)
                                ? 'opacity-35 grayscale'
                                : 'opacity-95'
                          } ${getSpriteMotionClass('player', idx, isHit)}`}
                        >
                          <PokemonSprite
                            speciesId={mon.speciesId}
                            dexNum={mon.dexNum}
                            shiny={mon.shiny}
                            costumeId={costumeByUid.get(mon.uid)}
                            onBattlefield
                            variant="sky-gen9-back"
                            priority="eager"
                            className={`${spriteSizeCls} object-contain object-bottom drop-shadow-[0_4px_5px_rgba(0,0,0,0.32)]`}
                          />
                        </div>
                      </>
                    );

                    return isAllyTapAllowed ? (
                      <button
                        key={`player-sprite-${mon.uid}-${idx}`}
                        type="button"
                        aria-label={`指向队友 ${getSpeciesZh(mon.speciesId, mon.name)}`}
                        onClick={() => setSelectedTargetSlot(-(idx + 1))}
                        className={`absolute flex cursor-pointer items-end justify-center bg-transparent p-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/80 ${posCls}`}
                      >
                        {inner}
                      </button>
                    ) : (
                      <div
                        key={`player-sprite-${mon.uid}-${idx}`}
                        className={`absolute flex items-end justify-center ${posCls}`}
                      >
                        {inner}
                      </div>
                    );
                  })}

                  {/* Bottom Doubles Player HUD Row */}
                  <div className="absolute inset-x-1.5 bottom-1 z-20 grid grid-cols-2 gap-1.5">
                    {snapshot.playerActives.map((mon, idx) => {
                      const isControlling = snapshot.activeControlSlot === idx && snapshot.outcome === 'ONGOING';
                      const isAllyTapAllowed = idx !== snapshot.activeControlSlot && !mon.fainted;
                      return (
                        <BattleHudPlate
                          key={`player-hud-${mon.uid}-${idx}`}
                          mon={mon}
                          side="player"
                          doublesSlim
                          speedMode={speedMode}
                          isControlling={isControlling}
                          isReady={!isControlling && queuedSet.has(idx)}
                          isTarget={isPlayerTargeted(idx)}
                          onClick={
                            isAllyTapAllowed
                              ? () => setSelectedTargetSlot(-(idx + 1))
                              : previewScope === 'ally_or_self' && isControlling
                                ? () => setSelectedTargetSlot(-(idx + 1))
                                : undefined
                          }
                        />
                      );
                    })}
                  </div>
                </>
              );
            })()
          )}
        </div>

        {/* Differentiated Boss / Legendary Entrance Overlay (Tap anywhere to skip) */}
        {showVsBanner && (() => {
          const leadMon = enemyTeam[0];
          const durStyle = { animationDuration: `${introDurationMs}ms` };

          if (isLegendaryIntro && leadMon) {
            const legendType = leadMon.types[0] || 'Dragon';
            const legendAccent = TYPE_ACCENT_HEX[legendType] ?? '#f59e0b';
            return (
              <button
                type="button"
                onClick={() => setShowVsBanner(false)}
                aria-label="跳过传说宝可梦出场动画"
                style={durStyle}
                className="animate-vs-banner absolute inset-0 z-40 flex w-full cursor-pointer flex-col items-center justify-center overflow-hidden bg-slate-950/92 p-0 backdrop-blur-[2px] focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--skin-accent)]/60"
              >
                {/* 11% Cinema Letterbox Bars with Type-Colored Edge Lines */}
                <div
                  aria-hidden="true"
                  style={{ ...durStyle, borderBottom: `2px solid ${legendAccent}` }}
                  className="animate-cinema-bar-top pointer-events-none absolute inset-x-0 top-0 z-20 h-[11%] bg-slate-950"
                />
                <div
                  aria-hidden="true"
                  style={{ ...durStyle, borderTop: `2px solid ${legendAccent}` }}
                  className="animate-cinema-bar-bottom pointer-events-none absolute inset-x-0 bottom-0 z-20 h-[11%] bg-slate-950"
                />

                {/* Radial Type Aura */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background: `radial-gradient(circle at 50% 42%, ${legendAccent}38 0%, transparent 66%)`,
                  }}
                />
                {/* Center Flash & Expanding Shockwave */}
                <div
                  aria-hidden="true"
                  style={durStyle}
                  className="animate-legend-flash pointer-events-none absolute inset-0 bg-white/80"
                />
                <span
                  aria-hidden="true"
                  style={{ ...durStyle, borderColor: legendAccent }}
                  className="animate-legend-shockwave pointer-events-none absolute top-[40%] h-24 w-24 -translate-y-1/2 rounded-full border-2 shadow-[0_0_20px_rgba(255,255,255,0.65)]"
                />

                {/* Silhouette -> Flash -> Squash-and-Stretch Sprite Reveal */}
                <div
                  style={durStyle}
                  className="animate-legend-reveal relative z-10 flex h-24 w-24 items-center justify-center"
                >
                  <PokemonSprite
                    speciesId={leadMon.speciesId}
                    dexNum={leadMon.dexNum}
                    shiny={leadMon.shiny}
                    costumeId={leadMon.uniqueMeta?.exoticTemplateId}
                    variant="sky-gen9"
                    priority="eager"
                    className="h-24 w-24 object-contain"
                  />
                </div>

                {/* Title, Shiny Badge & Type Pills */}
                <div
                  style={durStyle}
                  className="animate-legend-title relative z-10 mt-1 flex flex-col items-center gap-1"
                >
                  <span
                    className="rounded-full px-2.5 py-0.5 text-[9.5px] font-black tracking-widest text-slate-950 shadow"
                    style={{ backgroundColor: legendAccent }}
                  >
                    传说降临
                  </span>
                  <div className="flex items-center gap-1 text-base font-black text-white drop-shadow">
                    {leadMon.shiny && <ShinyIcon className="h-4 w-4 shrink-0" pulse />}
                    <span>{getSpeciesZh(leadMon.speciesId, leadMon.name)}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    {leadMon.types.map((t) => (
                      <TypeBadge key={t} type={t} size="xs" />
                    ))}
                  </div>
                </div>

                <span className="pointer-events-none absolute bottom-[13%] right-2.5 z-20 text-[9.5px] font-bold text-slate-400/80">
                  轻点跳过
                </span>
              </button>
            );
          }

          const accentHex = config.specialtyType ? (TYPE_ACCENT_HEX[config.specialtyType] ?? '#f59e0b') : '#f59e0b';
          const isEvilBoss =
            roomType === 'TEAM_HIDEOUT' ||
            /火箭队|水舰队|熔岩队|银河队|等离子|闪焰|骷髅|喊叫|星|反派/.test(config.enemyName);
          const bossTierLabel = isEvilBoss
            ? '反派首领'
            : (config.stage ?? 0) >= 12 || config.enemyName.includes('冠军')
              ? '联盟冠军'
              : (config.stage ?? 0) >= 8 || config.enemyName.includes('天王')
                ? '四天王'
                : '道馆馆主';

          return (
            <button
              type="button"
              onClick={() => setShowVsBanner(false)}
              aria-label="跳过首领出场动画"
              style={durStyle}
              className="animate-vs-banner absolute inset-0 z-40 flex w-full cursor-pointer items-center justify-center overflow-hidden bg-slate-950/92 p-0 backdrop-blur-[2px] focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--skin-accent)]/60"
            >
              {/* 11% Cinema Letterbox Bars with Type-Colored Edge Lines */}
              <div
                aria-hidden="true"
                style={{ ...durStyle, borderBottom: `2px solid ${accentHex}` }}
                className="animate-cinema-bar-top pointer-events-none absolute inset-x-0 top-0 z-20 h-[11%] bg-slate-950"
              />
              <div
                aria-hidden="true"
                style={{ ...durStyle, borderTop: `2px solid ${accentHex}` }}
                className="animate-cinema-bar-bottom pointer-events-none absolute inset-x-0 bottom-0 z-20 h-[11%] bg-slate-950"
              />

              {/* Diagonal Speed-Lines Backdrop */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 opacity-20"
                style={{
                  backgroundImage: `repeating-linear-gradient(-14deg, transparent 0px, transparent 10px, ${accentHex} 10px, ${accentHex} 12px)`,
                }}
              />
              {/* Specialty-Type Angled Light Ribbon */}
              <div
                aria-hidden="true"
                style={{
                  ...durStyle,
                  background: `linear-gradient(90deg, ${accentHex}44 0%, ${accentHex}88 50%, ${accentHex}33 100%)`,
                  boxShadow: `0 0 24px ${accentHex}55`,
                }}
                className="animate-vs-ribbon pointer-events-none absolute -inset-x-10 h-28 border-y border-white/40"
              />
              {/* Clash Impact White Flash */}
              <div
                aria-hidden="true"
                style={durStyle}
                className="animate-legend-flash pointer-events-none absolute inset-0 bg-white/55"
              />

              {(() => {
                const cleanEnemyName = config.enemyName.replace(/[（(][^）)]*系[）)]/g, '').trim();
                const [namePrefix, nameBody] = cleanEnemyName.includes(' · ')
                  ? cleanEnemyName.split(/\s*·\s*/, 2)
                  : ['', cleanEnemyName];
                const fallbackTier = /^第\d+道馆馆主$/.test(cleanEnemyName)
                  ? '道馆战'
                  : cleanEnemyName.startsWith('四天王')
                    ? '四天王战'
                    : cleanEnemyName.includes('冠军')
                      ? '冠军战'
                      : bossTierLabel;
                const displayTier = namePrefix || fallbackTier;
                const displayName = nameBody || cleanEnemyName;
                return (
                  <div className="relative z-10 flex w-full items-center justify-between gap-2 px-4">
                    {playerAvatar ? (
                      <>
                        <div
                          style={durStyle}
                          className="animate-vs-slide-right flex w-[112px] shrink-0 flex-col items-center text-center"
                        >
                          <FramedTrainerAvatar
                            sprite={playerAvatar.sprite}
                            alt={playerAvatar.nickname || '训练家'}
                            frameId={playerAvatar.frameId}
                            size="lg"
                            className="shadow-lg"
                          />
                          <span className="mt-1.5 max-w-full truncate rounded bg-slate-950/70 px-1.5 py-0.5 text-[11px] font-black text-white">
                            {playerAvatar.nickname || '训练家'}
                          </span>
                        </div>

                        <div
                          style={{
                            ...durStyle,
                            textShadow: `0 0 18px ${accentHex}`,
                          }}
                          className="animate-vs-slam shrink-0 text-3xl font-black italic tracking-tighter text-white"
                        >
                          VS
                        </div>

                        <div
                          style={durStyle}
                          className="animate-boss-reveal flex w-[124px] shrink-0 flex-col items-center text-center"
                        >
                          <div className="flex h-16 w-16 items-center justify-center">
                            {config.trainerSprite && !trainerImgError ? (
                              <img
                                src={withBase(getTrainerSpriteUrl(config.trainerSprite))}
                                alt={displayName}
                                style={{ filter: `drop-shadow(0 0 14px ${accentHex})` }}
                                className="pixelated max-h-16 max-w-16 object-contain"
                              />
                            ) : (
                              leadMon && (
                                <PokemonSprite
                                  speciesId={leadMon.speciesId}
                                  dexNum={leadMon.dexNum}
                                  shiny={leadMon.shiny}
                                  costumeId={leadMon.uniqueMeta?.exoticTemplateId}
                                  variant="sky-gen9"
                                  priority="eager"
                                  className="max-h-16 max-w-16 object-contain drop-shadow-[0_0_16px_rgba(250,204,21,0.65)]"
                                />
                              )
                            )}
                          </div>
                          <span
                            className="mt-1 rounded px-1.5 py-0.5 text-[9.5px] font-black tracking-wider text-slate-950 shadow"
                            style={{ backgroundColor: accentHex }}
                          >
                            {displayTier}
                          </span>
                          <div className="mt-0.5 max-w-full truncate text-xs font-black text-white drop-shadow">
                            {displayName}
                          </div>
                          {config.specialtyType && (
                            <span
                              className={`mt-0.5 rounded-full px-1.5 py-0.5 text-[9px] font-bold text-white ${
                                TYPE_COLORS[config.specialtyType] ?? 'bg-slate-700'
                              }`}
                            >
                              {getTypeZh(config.specialtyType)}系
                            </span>
                          )}
                        </div>
                      </>
                    ) : (
                      <>
                        <div style={durStyle} className="animate-vs-slide-right flex flex-col items-start text-left">
                          <span
                            className="rounded px-2 py-0.5 text-[10px] font-black tracking-wider text-slate-950 shadow"
                            style={{ backgroundColor: accentHex }}
                          >
                            {displayTier}
                          </span>
                          <div className="mt-1 text-lg font-black text-white drop-shadow">{displayName}</div>
                          {config.specialtyType && (
                            <span
                              className={`mt-1 rounded-full px-2 py-0.5 text-[10px] font-bold text-white ${
                                TYPE_COLORS[config.specialtyType] ?? 'bg-slate-700'
                              }`}
                            >
                              {getTypeZh(config.specialtyType)}系
                            </span>
                          )}
                        </div>

                        <div
                          style={{
                            ...durStyle,
                            textShadow: `0 0 18px ${accentHex}`,
                          }}
                          className="animate-vs-slam text-3xl font-black italic tracking-tighter text-white"
                        >
                          VS
                        </div>

                        <div style={durStyle} className="animate-boss-reveal flex h-24 w-24 items-center justify-center">
                          {config.trainerSprite && !trainerImgError ? (
                            <img
                              src={withBase(getTrainerSpriteUrl(config.trainerSprite))}
                              alt={displayName}
                              style={{ filter: `drop-shadow(0 0 16px ${accentHex})` }}
                              className="pixelated max-h-24 max-w-24 object-contain"
                            />
                          ) : (
                            leadMon && (
                              <PokemonSprite
                                speciesId={leadMon.speciesId}
                                dexNum={leadMon.dexNum}
                                shiny={leadMon.shiny}
                                costumeId={leadMon.uniqueMeta?.exoticTemplateId}
                                variant="sky-gen9"
                                priority="eager"
                                className="max-h-24 max-w-24 object-contain drop-shadow-[0_0_18px_rgba(250,204,21,0.65)]"
                              />
                            )
                          )}
                        </div>
                      </>
                    )}
                  </div>
                );
              })()}

              <span className="pointer-events-none absolute bottom-[13%] right-2.5 z-20 text-[9.5px] font-bold text-slate-400/80">
                轻点跳过
              </span>
            </button>
          );
        })()}
        </TacticalStageFrame>
      }
      infoPanel={(() => {
        const hasFieldActive = Boolean(
          snapshot.weather ||
            snapshot.terrain ||
            (snapshot.pseudoWeathers?.length ?? 0) > 0 ||
            (snapshot.playerSideEffects?.length ?? 0) > 0 ||
            (snapshot.enemySideEffects?.length ?? 0) > 0
        );
        const formatBoosts = (boosts: Record<string, number>) =>
          Object.entries(boosts)
            .filter(([, v]) => typeof v === 'number' && v !== 0)
            .map(([k, v]) => ({
              key: k,
              label: `${v > 0 ? '▲' : '▼'}${BOOST_STAT_ZH[k] ?? k}${v > 0 ? `+${v}` : v}`,
              positive: v > 0,
            }));
        const statusZhMap: Record<string, string> = {
          brn: '灼伤',
          par: '麻痹',
          psn: '中毒',
          tox: '剧毒',
          slp: '睡眠',
          frz: '冰冻',
        };
        const hasAnyBoost = [...snapshot.playerActives, ...snapshot.enemyActives].some(
          (m) =>
            Object.values(m.boosts).some((v) => typeof v === 'number' && v !== 0) ||
            Boolean(m.status) ||
            (m.volatiles?.length ?? 0) > 0
        );
        const formatTimed = (e: { label: string; remainingTurns?: number; layers?: number }) => {
          if (e.remainingTurns) {
            return (
              <span className="inline-flex items-center gap-0.5">
                <span>{e.label}</span>
                <Clock className="h-2.5 w-2.5 shrink-0 opacity-80" aria-label="剩余回合" />
                <span className="font-pixel-num">{e.remainingTurns}</span>
              </span>
            );
          }
          if (e.layers) return `${e.label} ×${e.layers}`;
          return e.label;
        };
        const battleHeaderTitle =
          titleBadge || config.enemyName.replace(/[（(][^）)]*系[）)]/g, '').trim();
        return (
          <TacticalInfoCard
            header={
              <div>
                <div className="flex items-center justify-between gap-2 border-b border-[var(--ui-border)] bg-[var(--ui-surface-inset)] px-2.5 py-1">
                  <div className="flex min-w-0 flex-1 items-center gap-1.5">
                    <span className="truncate text-[10.5px] font-black text-[color:var(--skin-accent-strong)]">
                      {battleHeaderTitle}
                    </span>
                    {snapshot.enemyPartyTotal > 1 && (
                      <div
                        className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-[var(--wf-border-card)] bg-[var(--wf-bg-panel)] px-1.5 py-0.5"
                        aria-label={`敌方剩余 ${snapshot.enemyPartyRemaining}/${snapshot.enemyPartyTotal} 只宝可梦`}
                      >
                        {Array.from({ length: Math.min(6, snapshot.enemyPartyTotal) }, (_, idx) => {
                          const alive = idx < snapshot.enemyPartyRemaining;
                          return <PokeballStatusIcon key={idx} alive={alive} className="h-2.5 w-2.5" />;
                        })}
                      </div>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <RunCharmsCursesTrigger
                      activeCharms={config.activeCharms}
                      activeCurses={config.activeCurses}
                      variant="bar"
                    />
                    <button
                      type="button"
                      title={muted ? '开启战斗音效' : '静音战斗音效'}
                      aria-label={muted ? '开启战斗音效' : '静音战斗音效'}
                      aria-pressed={muted}
                      onClick={() => battleAudio.setMuted(!muted)}
                      className={`inline-flex h-7 w-7 items-center justify-center rounded-md border transition ${
                        muted
                          ? 'border-rose-400/50 bg-rose-500/10 text-rose-500 dark:text-rose-400'
                          : 'border-[var(--wf-border-card)] bg-[var(--wf-bg-panel)] text-[var(--wf-ink-muted)] hover:text-[var(--wf-ink)]'
                      }`}
                    >
                      {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                    </button>
                    <button
                      type="button"
                      title={
                        speedMode === 'skip'
                          ? '跳过动画（点击切回 ×1）'
                          : speedMode === 2
                            ? '×2 倍速（点击切换跳过动画）'
                            : '×1 常速（点击切换 ×2 倍速）'
                      }
                      aria-label={
                        speedMode === 'skip'
                          ? '跳过战斗动画，点击切回1倍战斗速度'
                          : `${speedMode}倍战斗速度，点击切换下一档`
                      }
                      onClick={cycleLocalSpeed}
                      className={`font-pixel-num inline-flex h-7 min-w-[44px] items-center justify-center gap-0.5 rounded-md border px-2 text-[10.5px] font-black leading-none transition active:scale-95 ${
                        speedMode === 'skip'
                          ? 'border-amber-500/55 bg-amber-400/20 text-[#b45309] dark:bg-amber-400/25 dark:text-amber-300'
                          : speedMode === 2
                            ? 'wf-keep-white border-[color:var(--skin-accent-strong)] bg-[color:var(--skin-accent-strong)] text-white shadow-2xs'
                            : 'border-[var(--wf-border-card)] bg-[var(--wf-bg-panel)] text-[var(--wf-ink-muted)] hover:text-[var(--wf-ink)]'
                      }`}
                    >
                      {speedMode === 'skip' ? (
                        <>
                          <SkipForward className="h-2.5 w-2.5 shrink-0" strokeWidth={2.5} aria-hidden="true" />
                          <span>跳过</span>
                        </>
                      ) : (
                        `×${speedMode}`
                      )}
                    </button>
                  </div>
                </div>
                <div
                  role="tablist"
                  aria-label="战斗信息面板"
                  className="flex items-center border-b border-[var(--ui-border)] bg-[var(--ui-surface-inset)] px-1 pt-0.5 text-[10.5px] font-bold"
                >
                  <div className="grid flex-1 grid-cols-3">
                <button
                  type="button"
                  role="tab"
                  aria-selected={infoTab === 'log'}
                  onClick={() => setInfoTab('log')}
                  className={`ui-tab rounded-t-lg py-1 transition-colors ${
                    infoTab === 'log'
                      ? 'bg-[var(--wf-bg-panel)] text-[var(--wf-ink)]'
                      : 'text-[var(--wf-ink-muted)] hover:text-[var(--wf-ink)]'
                  }`}
                >
                  战报
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={infoTab === 'field'}
                  onClick={() => setInfoTab('field')}
                  className={`ui-tab relative rounded-t-lg py-1 transition-colors ${
                    infoTab === 'field'
                      ? 'bg-[var(--wf-bg-panel)] text-[var(--wf-ink)]'
                      : 'text-[var(--wf-ink-muted)] hover:text-[var(--wf-ink)]'
                  }`}
                >
                  天气场地
                  {hasFieldActive && infoTab !== 'field' && (
                    <span className="ml-1 inline-block h-1.5 w-1.5 rounded-full bg-sky-500 align-middle" />
                  )}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={infoTab === 'boosts'}
                  onClick={() => setInfoTab('boosts')}
                  className={`ui-tab relative rounded-t-lg py-1 transition-colors ${
                    infoTab === 'boosts'
                      ? 'bg-[var(--wf-bg-panel)] text-[var(--wf-ink)]'
                      : 'text-[var(--wf-ink-muted)] hover:text-[var(--wf-ink)]'
                  }`}
                >
                  强化状态
                  {hasAnyBoost && infoTab !== 'boosts' && (
                    <span className="ml-1 inline-block h-1.5 w-1.5 rounded-full bg-amber-500 align-middle" />
                  )}
                </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setInfoExpanded((v) => !v)}
                    aria-label={infoExpanded ? '收起情报区' : '展开情报区'}
                    className="mb-0.5 ml-1 shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-black text-[var(--wf-ink-muted)] hover:text-[var(--wf-ink)]"
                  >
                    {infoExpanded ? '收起▴' : '展开▾'}
                  </button>
              </div>
              </div>
            }
          >
            {/* Tab 1: Scrollable Combat Broadcast */}
            {infoTab === 'log' && (
              <div
                role="tabpanel"
                aria-label="战报"
                className={`${TACTICAL_INFO_BODY_CLASS} ${infoExpanded ? '!h-[120px]' : ''} px-2.5 py-1 text-[11px] font-medium leading-[18px]`}
              >
                {snapshot.logs.map((log) => (
                  <div
                    key={log.id}
                    className={`border-l-2 py-[1px] pl-2 ${
                      log.kind === 'damage'
                        ? 'border-rose-500/70 text-rose-600 dark:text-rose-400'
                        : log.kind === 'status'
                          ? 'border-amber-500/75 text-[#b45309] dark:text-amber-300'
                          : log.kind === 'capture' || log.kind === 'exp'
                            ? 'border-emerald-500/70 text-[#0f766e] dark:text-emerald-300'
                            : log.kind === 'system'
                              ? 'border-sky-500/70 font-semibold text-[#0369a1] dark:text-sky-300'
                              : 'border-[var(--wf-border-card)] text-[var(--wf-ink)]'
                    }`}
                  >
                    {roomType === 'CATCHING_CONTEST' && log.kind === 'system' && log.text.includes('获得赏金')
                      ? progressUi.contestWin : log.text}
                  </div>
                ))}
                <div ref={logEndRef} />
              </div>
            )}

            {/* Tab 2: Weather & Field Terrain Remaining-Turn Stats + Combat Rule Notes */}
            {infoTab === 'field' && (
              <div
                role="tabpanel"
                aria-label="天气场地"
                className={`${TACTICAL_INFO_BODY_CLASS} ${infoExpanded ? '!h-[120px]' : ''} grid grid-cols-2 content-start gap-1.5 p-2 text-[10.5px]`}
              >
                <div className="flex items-center justify-between gap-1 rounded-lg bg-[var(--wf-bg-card)] px-2 py-1.5">
                  <span className="font-bold text-[var(--wf-ink-muted)]">天气</span>
                  <span className={snapshot.weather ? 'inline-flex items-center gap-1 font-black text-[#b45309] dark:text-amber-300' : 'inline-flex items-center text-[var(--wf-ink-muted)]'}>
                    {snapshot.weather ? (
                      <>
                        <span>{getWeatherZh(snapshot.weather)}</span>
                        {snapshot.weatherTurns ? (
                          <span className="font-pixel-num inline-flex items-center gap-0.5">
                            <Clock className="h-2.5 w-2.5 shrink-0" aria-label="剩余回合" />
                            {snapshot.weatherTurns}
                          </span>
                        ) : (
                          <span>· 永久</span>
                        )}
                      </>
                    ) : (
                      <Minus className="h-3.5 w-3.5" aria-label="无" />
                    )}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-1 rounded-lg bg-[var(--wf-bg-card)] px-2 py-1.5">
                  <span className="font-bold text-[var(--wf-ink-muted)]">场地</span>
                  <span className={snapshot.terrain ? 'inline-flex items-center gap-1 font-black text-[#0f766e] dark:text-emerald-300' : 'text-[var(--wf-ink-muted)]'}>
                    {snapshot.terrain ? (
                      <>
                        <span>{getTerrainZh(snapshot.terrain)}</span>
                        {snapshot.terrainTurns ? (
                          <span className="font-pixel-num inline-flex items-center gap-0.5">
                            <Clock className="h-2.5 w-2.5 shrink-0" aria-label="剩余回合" />
                            {snapshot.terrainTurns}
                          </span>
                        ) : (
                          <span>· 永久</span>
                        )}
                      </>
                    ) : (
                      '常规'
                    )}
                  </span>
                </div>
                {(() => {
                  const notes: string[] = [];
                  const w = (snapshot.weather ?? '').toLowerCase();
                  const t = (snapshot.terrain ?? '').toLowerCase();
                  if (w.includes('sun') || w === 'desolateland') notes.push('火×1.5 · 水×0.5');
                  else if (w.includes('rain') || w === 'primordialsea') notes.push('水×1.5 · 火×0.5');
                  else if (w.includes('sand')) notes.push('岩特防×1.5 · 非岩钢地损血');
                  else if (w.includes('snow') || w.includes('hail')) notes.push('冰物防×1.5');
                  if (t.includes('grassy')) notes.push('草×1.3 · 地震/重踏减半 · 接地回 1/16');
                  else if (t.includes('electric')) notes.push('电×1.3 · 接地防眠');
                  else if (t.includes('psychic')) notes.push('超×1.3 · 接地免先制');
                  else if (t.includes('misty')) notes.push('龙×0.5 · 接地防异常');
                  if (notes.length === 0) return null;
                  return (
                    <div className="col-span-2 rounded-lg bg-sky-500/10 px-2 py-1 text-[10px] font-bold leading-snug text-[#0369a1] dark:text-[#7dd3fc]">
                      {notes.join(' ｜ ')}
                    </div>
                  );
                })()}
                {(snapshot.pseudoWeathers?.length ?? 0) > 0 && (
                  <div className="col-span-2 flex flex-wrap items-center gap-1 rounded-lg bg-[var(--wf-bg-card)] px-2 py-1.5">
                    <span className="font-bold text-[var(--wf-ink-muted)]">全场</span>
                    {snapshot.pseudoWeathers?.map((pw) => (
                      <span
                        key={pw.id}
                        className="rounded bg-violet-500/15 px-1.5 py-0.5 text-[10px] font-black text-[#7c3aed] dark:text-violet-300"
                      >
                        {formatTimed(pw)}
                      </span>
                    ))}
                  </div>
                )}
                <div className="flex flex-wrap items-center justify-between gap-1 rounded-lg bg-[var(--wf-bg-card)] px-2 py-1.5">
                  <span className="font-bold text-[var(--wf-ink-muted)]">我方场效</span>
                  {(snapshot.playerSideEffects?.length ?? 0) > 0 ? (
                    <div className="flex flex-wrap justify-end gap-1">
                      {snapshot.playerSideEffects?.map((se) => (
                        <span
                          key={se.id}
                          className="rounded bg-emerald-500/15 px-1 py-0.5 text-[10px] font-black text-[#0f766e] dark:text-emerald-300"
                        >
                          {formatTimed(se)}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <Minus className="h-3.5 w-3.5 text-[var(--wf-ink-muted)]" aria-label="无" />
                  )}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-1 rounded-lg bg-[var(--wf-bg-card)] px-2 py-1.5">
                  <span className="font-bold text-[var(--wf-ink-muted)]">敌方场效</span>
                  {(snapshot.enemySideEffects?.length ?? 0) > 0 ? (
                    <div className="flex flex-wrap justify-end gap-1">
                      {snapshot.enemySideEffects?.map((se) => (
                        <span
                          key={se.id}
                          className="rounded bg-rose-500/15 px-1 py-0.5 text-[10px] font-black text-rose-600 dark:text-rose-400"
                        >
                          {formatTimed(se)}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <Minus className="h-3.5 w-3.5 text-[var(--wf-ink-muted)]" aria-label="无" />
                  )}
                </div>
              </div>
            )}

            {/* Tab 3: Active Stat Stages (-6 ~ +6) & Timed Volatiles */}
            {infoTab === 'boosts' && (
              <div
                role="tabpanel"
                aria-label="强化状态"
                className={`${TACTICAL_INFO_BODY_CLASS} ${infoExpanded ? '!h-[120px]' : ''} flex flex-col gap-1.5 p-2 text-[10.5px]`}
              >
                {snapshot.playerActives.map((mon) => {
                  const list = formatBoosts(mon.boosts);
                  const stLabel = mon.status ? statusZhMap[mon.status.toLowerCase()] ?? mon.status : '';
                  const vols = mon.volatiles ?? [];
                  return (
                    <div
                      key={`p-${mon.uid}`}
                      className="flex flex-wrap items-center gap-1 rounded-lg bg-[var(--wf-bg-card)] px-2 py-1.5"
                    >
                      <span className="font-black text-[#0f766e] dark:text-emerald-300">
                        我方 {getSpeciesZh(mon.speciesId, mon.name)}
                      </span>
                      {stLabel && (
                        <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-black text-[#b45309] dark:text-amber-300">
                          {stLabel}
                        </span>
                      )}
                      {list.map((b) => (
                        <span
                          key={b.key}
                          className={`font-pixel-num rounded px-1.5 py-0.5 text-[10px] font-black ${
                            b.positive
                              ? 'bg-emerald-500/15 text-[#0f766e] dark:text-emerald-300'
                              : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {b.label}
                        </span>
                      ))}
                      {vols.map((v) => (
                        <span
                          key={v.id}
                          className="rounded bg-violet-500/15 px-1.5 py-0.5 text-[10px] font-black text-[#7c3aed] dark:text-violet-300"
                        >
                          {formatTimed(v)}
                        </span>
                      ))}
                      {!stLabel && list.length === 0 && vols.length === 0 && (
                        <span className="text-[var(--wf-ink-muted)]">常规</span>
                      )}
                    </div>
                  );
                })}
                {snapshot.enemyActives.map((mon) => {
                  const list = formatBoosts(mon.boosts);
                  const stLabel = mon.status ? statusZhMap[mon.status.toLowerCase()] ?? mon.status : '';
                  const vols = mon.volatiles ?? [];
                  return (
                    <div
                      key={`e-${mon.uid}`}
                      className="flex flex-wrap items-center gap-1 rounded-lg bg-[var(--wf-bg-card)] px-2 py-1.5"
                    >
                      <span className="font-black text-rose-600 dark:text-rose-400">
                        敌方 {getSpeciesZh(mon.speciesId, mon.name)}
                      </span>
                      {stLabel && (
                        <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-black text-[#b45309] dark:text-amber-300">
                          {stLabel}
                        </span>
                      )}
                      {list.map((b) => (
                        <span
                          key={b.key}
                          className={`font-pixel-num rounded px-1.5 py-0.5 text-[10px] font-black ${
                            b.positive
                              ? 'bg-emerald-500/15 text-[#0f766e] dark:text-emerald-300'
                              : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {b.label}
                        </span>
                      ))}
                      {vols.map((v) => (
                        <span
                          key={v.id}
                          className="rounded bg-violet-500/15 px-1.5 py-0.5 text-[10px] font-black text-[#7c3aed] dark:text-violet-300"
                        >
                          {formatTimed(v)}
                        </span>
                      ))}
                      {!stLabel && list.length === 0 && vols.length === 0 && (
                        <span className="text-[var(--wf-ink-muted)]">常规</span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </TacticalInfoCard>
        );
      })()}
      console={
        <div className="relative">
          {aiThinking && (
            <div className="pointer-events-none absolute inset-x-0 -top-7 z-30 flex justify-center">
              <span className="rounded-full bg-slate-900/85 px-2.5 py-0.5 text-[11px] font-bold text-amber-200 shadow">
                对手思考中…
              </span>
            </div>
          )}
          <TacticalActionConsole
          tabBar={
            snapshot.outcome === 'ONGOING' ? (
              <TacticalTabBar>
                <button
                  type="button"
                  aria-pressed={effectiveTab === 'moves'}
                  disabled={snapshot.forceSwitch || busyAnimating || aiThinking}
                  onClick={() => {
                    setConfirmRareFlee(false);
                    setActionTab('moves');
                  }}
                  className={`flex h-8 items-center justify-center gap-1 rounded-lg text-xs font-black transition ${
                    effectiveTab === 'moves'
                      ? 'border-b-2 border-[color:var(--skin-accent)] bg-[var(--wf-bg-panel)] text-[var(--wf-ink)] shadow-xs'
                      : 'text-[var(--wf-ink-muted)] hover:text-[var(--wf-ink)]'
                  } disabled:opacity-40`}
                >
                  <BattleActionIcon kind="moves" className="h-[16px] w-[16px]" />
                  招式
                </button>
                <button
                  type="button"
                  aria-pressed={effectiveTab === 'bag'}
                  disabled={snapshot.forceSwitch || busyAnimating || aiThinking || isRentalSim}
                  onClick={() => {
                    setConfirmRareFlee(false);
                    setActionTab('bag');
                  }}
                  title={isRentalSim ? '模拟竞技战禁止使用背包道具' : undefined}
                  className={`flex h-8 items-center justify-center gap-1 rounded-lg text-xs font-black transition ${
                    effectiveTab === 'bag'
                      ? 'border-b-2 border-[#ff9421] bg-[var(--wf-bg-panel)] text-[var(--wf-ink)] shadow-xs'
                      : 'text-[var(--wf-ink-muted)] hover:text-[var(--wf-ink)]'
                  } disabled:opacity-40`}
                >
                  <BattleActionIcon kind="bag" className="h-[16px] w-[16px]" />
                  道具
                </button>
                <button
                  type="button"
                  aria-pressed={effectiveTab === 'party'}
                  disabled={busyAnimating || aiThinking}
                  onClick={() => {
                    setConfirmRareFlee(false);
                    setActionTab('party');
                  }}
                  className={`flex h-8 items-center justify-center gap-1 rounded-lg text-xs font-black transition ${
                    effectiveTab === 'party'
                      ? 'border-b-2 border-[#0ea5e9] bg-[var(--wf-bg-panel)] text-[var(--wf-ink)] shadow-xs'
                      : 'text-[var(--wf-ink-muted)] hover:text-[var(--wf-ink)]'
                  } disabled:opacity-40`}
                >
                  <BattleActionIcon kind="party" className="h-[16px] w-[16px]" />
                  {snapshot.forceSwitch ? '换人!' : '宝可梦'}
                </button>
                <button
                  type="button"
                  disabled={(!snapshot.canRun && !allowSurrender) || busyAnimating || aiThinking || finishing}
                  onClick={() => {
                    if (allowSurrender && !snapshot.canRun) {
                      setConfirmSurrenderOpen(true);
                      return;
                    }
                    const needsFleeConfirm =
                      roomType === 'LEGENDARY' ||
                      roomType === 'HONEY_TREE' ||
                      roomType === 'CATCHING_CONTEST' ||
                      snapshot.enemyActives.some(
                        (e) => !e.fainted && (e.shiny || Boolean(e.uniqueRarity))
                      );
                    if (needsFleeConfirm && !confirmRareFlee) {
                      setConfirmRareFlee(true);
                      return;
                    }
                    setConfirmRareFlee(false);
                    dispatchAction({ type: 'run' });
                  }}
                  className={`flex h-8 items-center justify-center gap-1 whitespace-nowrap rounded-lg text-xs font-black transition disabled:opacity-35 ${
                    confirmRareFlee
                      ? 'bg-rose-500/18 text-rose-600 ring-1 ring-inset ring-rose-500/40 dark:text-rose-300'
                      : 'text-[var(--wf-ink-muted)] hover:text-[var(--wf-ink)]'
                  }`}
                >
                  {!confirmRareFlee && <BattleActionIcon kind="run" className="h-[16px] w-[16px]" />}
                  {allowSurrender && !snapshot.canRun ? '退出' : confirmRareFlee ? '确认逃跑' : '逃跑'}
                </button>
              </TacticalTabBar>
            ) : undefined
          }
        >
        {finishError && onReviewProgress ? (
          <div className="wf-panel flex flex-col gap-3 p-3">
            <p role="alert" className="text-sm font-bold text-rose-700 dark:text-rose-300">{finishError}</p>
            <button type="button" onClick={onReviewProgress} className="wf-btn wf-btn-cyan min-h-11 w-full">
              {progressUi.reload}
            </button>
          </div>
        ) : snapshot.outcome !== 'ONGOING' ? (
          (() => {
            const postSync = ensurePostBattleSync();
            const postParty = getEffectivePostParty();
            const itemNotices = !isRentalSim && snapshot.outcome !== 'LOSE' ? (postSync?.itemNotices ?? []) : [];
            const willReleaseFainted = Boolean(
              !isRentalSim && (config.releaseFainted || config.activeCurses?.includes('curse_release_fainted'))
            );
            const effectivePostCount = willReleaseFainted
              ? postParty.filter((m) => m.currentHp > 0).length
              : postParty.length;
            const speciesClauseBlocked =
              snapshot.outcome === 'CAUGHT' &&
              Boolean(snapshot.caughtMon) &&
              Boolean(config.activeCurses?.includes('curse_species_clause')) &&
              postParty.some(
                (m) =>
                  m.speciesId === snapshot.caughtMon!.speciesId ||
                  getBaseEggSpeciesId(m.speciesId) === getBaseEggSpeciesId(snapshot.caughtMon!.speciesId)
              );
            const isPartyFullOnCatch =
              snapshot.outcome === 'CAUGHT' &&
              Boolean(snapshot.caughtMon) &&
              !speciesClauseBlocked &&
              effectivePostCount >= maxPartySize;
            const replaceableParty = willReleaseFainted
              ? postParty.filter((m) => m.currentHp > 0)
              : postParty;
            const pendingEvoMons =
              snapshot.outcome !== 'LOSE' && !config.activeCurses?.includes('curse_everstone')
                ? postParty
                    .filter((m) => m.currentHp > 0 && !m.suppressEvoPrompt)
                    .map((m) => {
                      const prevSet = preBattlePendingEvosByUid.get(m.uid);
                      const targets = getMonPendingEvoIds(m, Boolean(config.patchMode)).filter((id) => !prevSet?.has(id));
                      return { mon: m, targets };
                    })
                    .filter((x) => x.targets.length > 0)
                : [];
            const pendingMoveMons =
              snapshot.outcome !== 'LOSE'
                ? postParty
                    .filter((m) => m.currentHp > 0 && (m.pendingLearnMoves?.length ?? 0) > 0)
                    .map((m) => {
                      const prevSet = preBattlePendingMovesByUid.get(m.uid);
                      const newlyUnlocked = (m.pendingLearnMoves ?? []).filter((mvId) => !prevSet?.has(mvId));
                      const moveNames = newlyUnlocked.map((mvId) => {
                        const prev = getMoveLearnPreview(mvId, Boolean(config.patchMode));
                        return getMoveZh(mvId, prev?.name ?? mvId);
                      });
                      return { mon: m, moveNames };
                    })
                    .filter((entry) => entry.moveNames.length > 0)
                : [];
            const selectedReplaceMon = postParty.find((m) => m.uid === replaceUid);
            let pending = progressUi.pending;
            if (roomType === 'CATCHING_CONTEST' && snapshot.outcome !== 'LOSE') {
              pending = progressUi.pendingScore;
            } else if (snapshot.outcome === 'CAUGHT' && snapshot.caughtMon) {
              pending = speciesClauseBlocked ? progressUi.restricted
                : isPartyFullOnCatch ? progressUi.pendingSwap
                : progressUi.pendingJoin(effectivePostCount + 1, maxPartySize);
            }

            return (
              <div className="wf-panel flex flex-col gap-2.5 p-3.5 text-[var(--wf-ink)]">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-black text-[var(--wf-ink)]">
                    {snapshot.outcome === 'WIN' && (isRentalSim ? '模拟战大胜！' : '战斗胜利！')}
                    {snapshot.outcome === 'CAUGHT' &&
                      `收服 ${getSpeciesZh(snapshot.caughtMon?.speciesId ?? '', snapshot.caughtMon?.name ?? '')}！`}
                    {snapshot.outcome === 'FLED' && '已脱离战斗'}
                    {snapshot.outcome === 'LOSE' && (snapshot.turn === 0 ? battleEntryUi.lostAtEntry
                      : isRentalSim ? '模拟战落败' : '全队阵亡')}
                  </h3>
                  <span className="font-pixel-num shrink-0 rounded-full bg-[color:var(--skin-accent)]/15 px-2 py-0.5 text-xs font-black text-[color:var(--skin-accent-strong)]">
                    {isRentalSim
                      ? '租借 3v3'
                      : roomType === 'CATCHING_CONTEST' && snapshot.outcome !== 'LOSE'
                        ? '评委打分'
                        : `+${snapshot.expGainedTotal} EXP · +₽${snapshot.moneyReward}`}
                  </span>
                </div>

                {(finishing || !isPartyFullOnCatch) && (
                  <div role="status" className="text-xs font-bold leading-snug text-[var(--wf-ink-muted)]">
                    {finishing ? progressUi.saving : pending}
                  </div>
                )}

                {isPartyFullOnCatch && snapshot.caughtMon && (
                  <div className="flex flex-col gap-2 border-t border-[var(--wf-border-card)] pt-2.5">
                    <div className="text-xs font-black text-[#d97706]">
                      队伍已满 {effectivePostCount}/{maxPartySize} · 选择替换
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {replaceableParty.map((m) => {
                        const chosen = replaceUid === m.uid;
                        return (
                          <button
                            key={m.uid}
                            type="button"
                            disabled={finishing}
                            onClick={() => setReplaceUid(chosen ? null : m.uid)}
                            className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition ${
                              chosen
                                ? 'bg-[#f59e0b]/15 text-[var(--wf-ink)] ring-2 ring-[#f59e0b]'
                                : 'bg-[var(--wf-bg-card)] text-[var(--wf-ink)]'
                            }`}
                          >
                            <span className="truncate font-bold">{getSpeciesZh(m.speciesId, m.name)}</span>
                            <span className="font-pixel-num shrink-0 text-[10px] text-[var(--wf-ink-muted)]">Lv.{m.level}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {itemNotices.length > 0 && (
                  <div className="flex flex-col gap-1 border-t border-[var(--wf-border-card)] pt-2 text-xs text-[#0284c7]">
                    <span className="text-[11px] font-black">携带物结算</span>
                    {itemNotices.map((n, idx) => (
                      <div key={`${n.monUid}-${n.itemId}-${idx}`} className="text-[11px] font-semibold text-[var(--wf-ink)]">
                        {n.action === 'restored' && `返还 ${n.monName}「${n.itemNameZh}」`}
                        {n.action === 'berry_requipped' &&
                          `${n.monName} 补齐「${n.itemNameZh}」· ×${n.remainingInBag ?? 0}`}
                        {n.action === 'berry_depleted' && `${n.monName} 耗尽「${n.itemNameZh}」`}
                        {n.action === 'stolen_kept' && `${n.monName} 保留「${n.itemNameZh}」`}
                        {n.action === 'stolen_reverted' && `归还「${n.itemNameZh}」`}
                      </div>
                    ))}
                  </div>
                )}

                {!isRentalSim && pendingEvoMons.length > 0 && (
                  <div className="flex flex-col gap-1.5 border-t border-[var(--wf-border-card)] pt-2">
                    <span className="text-xs font-black text-[#d97706]">可进化</span>
                    {pendingEvoMons.map(({ mon, targets }) => (
                      <div key={mon.uid} className="flex flex-wrap gap-1.5">
                        {targets.map((targetId) => (
                          <button
                            key={`${mon.uid}-${targetId}`}
                            type="button"
                            disabled={finishing}
                            onClick={() => handlePostBattleEvolve(mon.uid, targetId)}
                            className="wf-btn wf-btn-gold h-9 flex-1 gap-1 px-2.5 text-xs disabled:opacity-45"
                          >
                            <Sparkles className="h-3.5 w-3.5 shrink-0" />
                            <span>
                              {getSpeciesZh(mon.speciesId, mon.name)} → {getSpeciesZh(targetId, targetId)}
                            </span>
                          </button>
                        ))}
                      </div>
                    ))}
                  </div>
                )}

                {!isRentalSim && pendingMoveMons.length > 0 && (
                  <div className="flex flex-col gap-1 border-t border-[var(--wf-border-card)] pt-2 text-[11px]">
                    <span className="font-black text-[#0284c7]">
                      领悟新招
                    </span>
                    {pendingMoveMons.map(({ mon, moveNames }) => (
                      <div key={mon.uid} className="truncate font-semibold text-[var(--wf-ink)]">
                        <span className="font-black">{getSpeciesZh(mon.speciesId, mon.name)}：</span>
                        <span className="text-[var(--wf-ink-muted)]">{moveNames.join('、')}</span>
                      </div>
                    ))}
                  </div>
                )}

                {finishError && (
                  <div role="alert" className="rounded-lg bg-rose-500/15 px-2.5 py-1.5 text-center text-xs font-bold text-rose-700 dark:text-rose-300">
                    {finishError}
                  </div>
                )}

                {isPartyFullOnCatch ? (
                  <div className="flex flex-col gap-2">
                    <button
                      type="button"
                      disabled={finishing || !selectedReplaceMon}
                      onClick={() => handleConfirmFinish('auto_or_swap')}
                      className="wf-btn wf-btn-emerald h-11 w-full text-xs"
                    >
                      {selectedReplaceMon
                        ? `替换 ${getSpeciesZh(selectedReplaceMon.speciesId, selectedReplaceMon.name)} →`
                        : '确认替换'}
                    </button>
                    <button
                      type="button"
                      disabled={finishing}
                      onClick={() => handleConfirmFinish('safari_only')}
                      className="wf-btn wf-btn-slate h-10 w-full text-xs"
                    >
                      仅送往原野区 →
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={finishing}
                    onClick={() => handleConfirmFinish('auto_or_swap')}
                    className={`wf-btn h-11 w-full text-sm ${
                      snapshot.outcome === 'LOSE' ? 'wf-btn-danger' : 'wf-btn-emerald'
                    }`}
                  >
                    {isRentalSim
                      ? snapshot.outcome === 'LOSE'
                        ? '结算赌注并返回'
                        : '领取赌注 →'
                      : snapshot.outcome === 'LOSE'
                        ? allowSurrender ? battleEntryUi.finishLap
                          : config.activeCharms?.includes('charm_extra_life') ? battleEntryUi.finish
                          : '结算冒险'
                        : '继续前进 →'}
                  </button>
                )}
              </div>
            );
          })()
        ) : (
          <>
            {/* Standalone Doubles Slot Bar only when NOT on Moves tab (on Moves tab it merges cleanly with Gimmick Bar to save 40px!) */}
            {snapshot.doubles && snapshot.outcome === 'ONGOING' && effectiveTab !== 'moves' && (() => {
              const p0 = snapshot.playerActives[0];
              const p1 = snapshot.playerActives[1];
              const q0 = snapshot.pendingDoublesChoices?.find((c) => c.slot === 0);
              const q1 = snapshot.pendingDoublesChoices?.find((c) => c.slot === 1);
              const hasUndo = Boolean(snapshot.pendingDoublesChoices && snapshot.pendingDoublesChoices.length > 0);
              return (
                <div className="mb-1 flex items-center justify-between gap-1.5 rounded-xl border border-[var(--wf-border-card)] bg-[var(--wf-bg-card)] px-2 py-1 text-[10px]">
                  <div className="flex min-w-0 flex-1 items-center gap-1 overflow-hidden">
                    {p0 && (!p0.fainted || snapshot.forceSwitch) && (
                      <span
                        className={`inline-flex min-w-0 items-center gap-0.5 truncate rounded-md px-1.5 py-0.5 font-black ${
                          snapshot.activeControlSlot === 0
                            ? 'bg-[color:var(--skin-accent)]/15 text-[color:var(--skin-accent-strong)] ring-1 ring-[color:var(--skin-accent)]/50'
                            : q0
                              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                              : 'text-[var(--wf-ink-muted)]'
                        }`}
                      >
                        <span>①</span>
                        <span className="truncate">{getSpeciesZh(p0.speciesId, p0.name)}</span>
                        <span className="shrink-0 opacity-85">
                          {q0
                            ? `· ${q0.label}`
                            : snapshot.activeControlSlot === 0 && snapshot.forceSwitch && p0.fainted
                              ? '· 待替补'
                              : ''}
                        </span>
                      </span>
                    )}
                    {p1 && (!p1.fainted || snapshot.forceSwitch) && (
                      <span
                        className={`inline-flex min-w-0 items-center gap-0.5 truncate rounded-md px-1.5 py-0.5 font-black ${
                          snapshot.activeControlSlot === 1
                            ? 'bg-[color:var(--skin-accent)]/15 text-[color:var(--skin-accent-strong)] ring-1 ring-[color:var(--skin-accent)]/50'
                            : q1
                              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                              : 'text-[var(--wf-ink-muted)]'
                        }`}
                      >
                        <span>②</span>
                        <span className="truncate">{getSpeciesZh(p1.speciesId, p1.name)}</span>
                        <span className="shrink-0 opacity-85">
                          {q1
                            ? `· ${q1.label}`
                            : snapshot.activeControlSlot === 1
                              ? snapshot.forceSwitch && p1.fainted
                                ? '· 待替补'
                                : ''
                              : '· 待命'}
                        </span>
                      </span>
                    )}
                  </div>
                  {hasUndo && (
                    <button
                      type="button"
                      disabled={busyAnimating}
                      onClick={() => {
                        setSelectedMoveSlot(null);
                        setArmedGimmick(null);
                        dispatchAction({ type: 'undo' });
                      }}
                      className="wf-btn wf-btn-slate h-7 shrink-0 gap-1 !rounded-md px-2 text-[10.5px] font-black"
                    >
                      <Undo2 className="h-3 w-3" />
                      重选①
                    </button>
                  )}
                </div>
              );
            })()}
            {effectiveTab === 'moves' && (() => {
              const gm = snapshot.gimmickState;
              const hasAnyGimmickBtn = Boolean(
                gm && (gm.enabledInBattle.length > 0 || gm.canMega || gm.canZMove || gm.canDynamax || gm.canTera || gm.isDynamaxed)
              );
              const resolveEffectiveMove = (baseMove: BattleMoveChoice): BattleMoveChoice => {
                const idx = baseMove.slotIndex - 1;
                if (armedGimmick === 'dynamax') {
                  const meta = gm?.maxMovesMeta?.[idx];
                  if (meta) {
                    return {
                      ...baseMove,
                      id: meta.id,
                      name: meta.name,
                      type: meta.type,
                      category: meta.category,
                      target: meta.target ?? baseMove.target,
                      basePower: meta.basePower,
                      accuracy: meta.accuracy,
                      shortDesc: meta.shortDesc ?? baseMove.shortDesc,
                      disabled: baseMove.pp <= 0 ? true : false,
                    };
                  }
                } else if (armedGimmick === 'zmove') {
                  const meta = gm?.zMovesMeta?.[idx];
                  if (meta) {
                    return {
                      ...baseMove,
                      id: meta.id,
                      name: meta.name,
                      type: meta.type,
                      category: meta.category,
                      target: meta.target ?? baseMove.target,
                      basePower: meta.basePower,
                      accuracy: meta.accuracy,
                      shortDesc: meta.shortDesc ?? baseMove.shortDesc,
                    };
                  }
                }
                return baseMove;
              };
              const rawSelectedMove =
                selectedMoveSlot != null
                  ? (snapshot.availableMoves.find((m) => m.slotIndex === selectedMoveSlot) ?? null)
                  : null;
              const activeSelectedMove = rawSelectedMove ? resolveEffectiveMove(rawSelectedMove) : null;
              const triggerMove = (move: BattleMoveChoice) => {
                const effMove = resolveEffectiveMove(move);
                if (effMove.disabled || busyAnimating) return;
                lastMoveIdRef.current = effMove.id;
                lastMoveTypeRef.current = effMove.type;
                lastMoveCatRef.current = effMove.category;
                lastMovePowerRef.current = effMove.basePower;
                lastMoveTargetRef.current = effMove.target;
                lastMoveZOrMaxRef.current =
                  armedGimmick === 'zmove' ||
                  armedGimmick === 'dynamax' ||
                  Boolean(snapshot.gimmickState?.isDynamaxed);
                const chosenGimmick = armedGimmick ?? undefined;
                const resolvedTarget = snapshot.doubles
                  ? resolveTargetForMove(effMove, selectedTargetSlot, snapshot)
                  : undefined;
                setSelectedMoveSlot(null);
                setArmedGimmick(null);
                dispatchAction({
                  type: 'move',
                  moveSlot: move.slotIndex,
                  targetSlot: resolvedTarget,
                  gimmick: chosenGimmick,
                });
              };

              return (
                <div className="flex min-h-full flex-1 flex-col gap-1">
                  {/* Unified Compact Strip: Doubles Slot Indicator (Left) + Battle Gimmick Emblems (Right) */}
                  {(snapshot.doubles || (hasAnyGimmickBtn && gm)) && (() => {
                    const p0 = snapshot.playerActives[0];
                    const p1 = snapshot.playerActives[1];
                    const q0 = snapshot.pendingDoublesChoices?.find((c) => c.slot === 0);
                    const q1 = snapshot.pendingDoublesChoices?.find((c) => c.slot === 1);
                    const hasUndo = Boolean(snapshot.pendingDoublesChoices && snapshot.pendingDoublesChoices.length > 0);
                    const controlledActive =
                      snapshot.playerActives[snapshot.activeControlSlot] ?? snapshot.playerActives[0];
                    const showGimmicks = Boolean(hasAnyGimmickBtn && gm);
                    const compactRow = Boolean(snapshot.doubles && showGimmicks);
                    return (
                    <div className="flex min-w-0 items-center justify-between gap-1.5">
                      {snapshot.doubles && (
                        <div className="flex min-w-0 flex-1 items-center gap-1 overflow-hidden rounded-lg border border-[var(--wf-border-card)] bg-[var(--wf-bg-card)] px-1.5 py-0.5 text-[10px]">
                          {p0 && (!p0.fainted || snapshot.forceSwitch) && (
                            <span
                              className={`inline-flex min-w-0 items-center gap-0.5 truncate rounded px-1 py-[2px] font-black ${
                                snapshot.activeControlSlot === 0
                                  ? 'bg-[color:var(--skin-accent)]/15 text-[color:var(--skin-accent-strong)] ring-1 ring-[color:var(--skin-accent)]/50'
                                  : q0
                                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                                    : 'text-[var(--wf-ink-muted)]'
                              }`}
                            >
                              <span>①</span>
                              <span className="truncate">{getSpeciesZh(p0.speciesId, p0.name)}</span>
                            </span>
                          )}
                          {p1 && (!p1.fainted || snapshot.forceSwitch) && (
                            <span
                              className={`inline-flex min-w-0 items-center gap-0.5 truncate rounded px-1 py-[2px] font-black ${
                                snapshot.activeControlSlot === 1
                                  ? 'bg-[color:var(--skin-accent)]/15 text-[color:var(--skin-accent-strong)] ring-1 ring-[color:var(--skin-accent)]/50'
                                  : q1
                                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                                    : 'text-[var(--wf-ink-muted)]'
                              }`}
                            >
                              <span>②</span>
                              <span className="truncate">{getSpeciesZh(p1.speciesId, p1.name)}</span>
                              {!compactRow && !q1 && snapshot.activeControlSlot !== 1 && (
                                <span className="shrink-0 opacity-75">·待命</span>
                              )}
                            </span>
                          )}
                          {hasUndo && (
                            <button
                              type="button"
                              disabled={busyAnimating}
                              onClick={() => {
                                setSelectedMoveSlot(null);
                                setArmedGimmick(null);
                                dispatchAction({ type: 'undo' });
                              }}
                              title="重选①"
                              className="wf-btn wf-btn-slate ml-auto h-6 shrink-0 gap-0.5 !rounded px-1.5 text-[9.5px] font-black"
                            >
                              <Undo2 className="h-3 w-3" />
                              <span>①</span>
                            </button>
                          )}
                        </div>
                      )}
                      {showGimmicks && gm && (
                      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                      {(gm.isUltraBurst && gm.canMega && !gm.enabledInBattle.includes('mega')
                        ? (['mega', ...gm.enabledInBattle] as BattleGimmickId[])
                        : gm.enabledInBattle
                      ).map((gId) => {
                        const isCharged = gm.charges?.[gId] !== false;
                        const isArmed = armedGimmick === gId;
                        const isActiveOnField =
                          (gId === 'dynamax' && gm.isDynamaxed) ||
                          (gId === 'mega' && Boolean(controlledActive?.isMega)) ||
                          (gId === 'tera' && Boolean(controlledActive?.terastallizedType));

                        const canActivate =
                          gId === 'mega'
                            ? gm.canMega
                            : gId === 'zmove'
                              ? gm.canZMove
                              : gId === 'dynamax'
                                ? gm.canDynamax
                                : gm.canTera;

                        const teraTypeToShow =
                          gId === 'tera'
                            ? controlledActive?.terastallizedType || gm.activeTeraType
                            : undefined;

                        const accessibleName =
                          gId === 'mega'
                            ? gm.isUltraBurst
                              ? '究极爆发'
                              : '超级进化'
                            : gId === 'zmove'
                              ? 'Z 招式'
                              : gId === 'dynamax'
                                ? '极巨化'
                                : `太晶·${getTypeZh(teraTypeToShow || 'Normal')}`;

                        const theme =
                          gId === 'mega'
                            ? gm.isUltraBurst
                              ? {
                                  ready: 'bg-white dark:bg-slate-800 border-2 border-[#f59e0b] shadow-[0_2.5px_0_#b45309] dark:shadow-[0_2.5px_0_#92400e]',
                                  armed: 'bg-gradient-to-b from-[#facc15] to-[#ea580c] border-2 border-white shadow-[0_0_0_2px_#ea580c,0_2px_0_1px_#9a3412] -translate-y-px scale-[1.04]',
                                  active: 'bg-[#fef3c7] dark:bg-amber-500/25 border-2 border-[#d97706] dark:border-[#fbbf24]',
                                }
                              : {
                                  ready: 'bg-white dark:bg-slate-800 border-2 border-[#ec4899] shadow-[0_2.5px_0_#be185d] dark:shadow-[0_2.5px_0_#9d174d]',
                                  armed: 'bg-gradient-to-b from-[#f472b6] to-[#db2777] border-2 border-white shadow-[0_0_0_2px_#db2777,0_2px_0_1px_#9d174d] -translate-y-px scale-[1.04]',
                                  active: 'bg-[#fce7f3] dark:bg-pink-500/25 border-2 border-[#db2777] dark:border-[#f472b6]',
                                }
                            : gId === 'zmove'
                              ? {
                                  ready: 'bg-white dark:bg-slate-800 border-2 border-[#f59e0b] shadow-[0_2.5px_0_#b45309] dark:shadow-[0_2.5px_0_#92400e]',
                                  armed: 'bg-gradient-to-b from-[#facc15] to-[#ea580c] border-2 border-white shadow-[0_0_0_2px_#ea580c,0_2px_0_1px_#9a3412] -translate-y-px scale-[1.04]',
                                  active: 'bg-[#fef3c7] dark:bg-amber-500/25 border-2 border-[#d97706] dark:border-[#fbbf24]',
                                }
                              : gId === 'dynamax'
                                ? {
                                    ready: 'bg-white dark:bg-slate-800 border-2 border-[#f43f5e] shadow-[0_2.5px_0_#be123c] dark:shadow-[0_2.5px_0_#9f1239]',
                                    armed: 'bg-gradient-to-b from-[#fb7185] to-[#e11d48] border-2 border-white shadow-[0_0_0_2px_#e11d48,0_2px_0_1px_#9f1239] -translate-y-px scale-[1.04]',
                                    active: 'bg-[#e11d48] border-2 border-[#fda4af]',
                                  }
                                : {
                                    ready: 'bg-white dark:bg-slate-800 border-2 border-[#0ea5e9] shadow-[0_2.5px_0_#0369a1] dark:shadow-[0_2.5px_0_#075985]',
                                    armed: 'bg-gradient-to-b from-[#38bdf8] to-[#0284c7] border-2 border-white shadow-[0_0_0_2px_#0284c7,0_2px_0_1px_#075985] -translate-y-px scale-[1.04]',
                                    active: 'bg-[#e0f2fe] dark:bg-sky-500/25 border-2 border-[#0284c7] dark:border-[#38bdf8]',
                                  };

                        // Active on field (Dynamax with numeric remaining turns badge, or active Mega/Tera hard-edge badge)
                        if (isActiveOnField) {
                          const turnsLeft = gId === 'dynamax' ? gm.dynamaxTurnsLeft : undefined;
                          const hasExtraChip = Boolean(
                            (gId === 'tera' && teraTypeToShow) || turnsLeft !== undefined
                          );
                          return (
                            <span
                              key={`${gId}-active`}
                              role="status"
                              aria-label={turnsLeft ? `${accessibleName} 剩余 ${turnsLeft} 回合` : accessibleName}
                              title={turnsLeft ? `${accessibleName} · 剩余 ${turnsLeft} 回合` : accessibleName}
                              className={`relative inline-flex ${compactRow ? 'h-7' : 'h-8'} items-center justify-center gap-0.5 rounded-full transition ${
                                hasExtraChip ? 'px-1.5' : compactRow ? 'w-7' : 'w-8'
                              } ${theme.active}`}
                            >
                              <GimmickIcon
                                kind={gId}
                                teraType={teraTypeToShow}
                                className={compactRow ? 'h-4 w-4' : 'h-5 w-5'}
                              />
                              {gId === 'tera' && teraTypeToShow && (
                                <TypeBadge type={teraTypeToShow} size={compactRow ? '2xs' : 'xs'} iconOnly />
                              )}
                              {turnsLeft !== undefined && (
                                <span className="font-pixel-num wf-keep-white inline-flex h-[16px] min-w-[16px] items-center justify-center rounded-full border-[1.5px] border-white bg-slate-950 px-0.5 text-[9.5px] font-black leading-none text-white">
                                  {turnsLeft}
                                </span>
                              )}
                            </span>
                          );
                        }

                        // Clickable battle activation button (Ready 3D key -> Armed solid double-ring)
                        if (canActivate) {
                          const showTeraChip = gId === 'tera' && Boolean(teraTypeToShow);
                          return (
                            <button
                              key={gId}
                              type="button"
                              disabled={busyAnimating}
                              aria-pressed={isArmed}
                              aria-label={accessibleName}
                              title={isArmed ? `${accessibleName} · 点击招式发动` : accessibleName}
                              onClick={() => setArmedGimmick((g) => (g === gId ? null : gId))}
                              className={`relative inline-flex ${compactRow ? 'h-7' : 'h-8'} items-center justify-center gap-0.5 rounded-full transition active:translate-y-px active:scale-95 ${
                                showTeraChip ? 'px-1.5' : compactRow ? 'w-7' : 'w-8'
                              } ${isArmed ? theme.armed : theme.ready}`}
                            >
                              <GimmickIcon
                                kind={gId}
                                teraType={teraTypeToShow}
                                className={compactRow ? 'h-4 w-4' : 'h-5 w-5'}
                              />
                              {showTeraChip && teraTypeToShow && (
                                <TypeBadge type={teraTypeToShow} size={compactRow ? '2xs' : 'xs'} iconOnly />
                              )}
                            </button>
                          );
                        }

                        // Unavailable: clickable feedback distinguishing depleted energy vs current mon ineligible
                        const unavailableHint = !isCharged
                          ? `${accessibleName}：本关能量已用，过关自动回满或可在整备中使用星愿充能核`
                          : `${accessibleName}：当前出场宝可梦无法发动`;
                        return (
                          <button
                            key={gId}
                            type="button"
                            title={unavailableHint}
                            aria-label={unavailableHint}
                            onClick={() => setGimmickHint(unavailableHint)}
                            className={`relative inline-flex ${compactRow ? 'h-7 w-7' : 'h-8 w-8'} items-center justify-center rounded-full bg-[var(--wf-seg-bg)] opacity-45 grayscale transition active:scale-95`}
                          >
                            <GimmickIcon
                              kind={gId}
                              teraType={teraTypeToShow}
                              className={compactRow ? 'h-4 w-4' : 'h-5 w-5'}
                            />
                            {!isCharged && (
                              <span
                                aria-hidden="true"
                                className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full border border-[var(--wf-bg-card)] bg-rose-500"
                              />
                            )}
                          </button>
                        );
                      })}
                      </div>
                      )}
                      {gimmickHint && (
                        <div className="w-full rounded-lg bg-[var(--wf-seg-bg)] px-2 py-0.5 text-[10px] font-bold text-[var(--wf-ink-muted)]">
                          {gimmickHint}
                        </div>
                      )}
                    </div>
                    );
                  })()}

                  {/* Responsive 2x2 Move Buttons (fits cleanly above the fold even on 360x660 doubles!) */}
                  <div className="grid max-h-[clamp(100px,22dvh,220px)] min-h-[94px] flex-1 grid-cols-2 grid-rows-2 gap-1.5">
                    {snapshot.availableMoves.map((rawMove) => {
                      const move = resolveEffectiveMove(rawMove);
                      const isSelected = activeSelectedMove?.slotIndex === rawMove.slotIndex;
                      const accent = TYPE_ACCENT_HEX[move.type] ?? '#94a3b8';
                      const zPreviewName = armedGimmick === 'zmove' ? gm?.zMoveNames?.[rawMove.slotIndex - 1] : null;
                      const maxPreviewName = armedGimmick === 'dynamax' ? gm?.maxMoveNames?.[rawMove.slotIndex - 1] : null;
                      const displayMoveLabel = zPreviewName || maxPreviewName || getMoveZh(move.id, move.name);
                      const zBlocked = armedGimmick === 'zmove' && !zPreviewName;
                      const moveScope = snapshot.doubles ? classifyMoveTarget(move.target) : null;
                      const scopeTag = moveScope ? getDoublesMoveScopeTag(moveScope) : null;
                      const moveTargetSlot = snapshot.doubles
                        ? resolveTargetForMove(move, selectedTargetSlot, snapshot)
                        : 1;
                      const moveEff =
                        snapshot.doubles && move.effectivenessByTarget?.[moveTargetSlot] !== undefined
                          ? move.effectivenessByTarget[moveTargetSlot]
                          : move.effectiveness;
                      const cancelLongPress = () => {
                        if (longPressTimerRef.current) {
                          clearTimeout(longPressTimerRef.current);
                          longPressTimerRef.current = null;
                        }
                        pointerStartRef.current = null;
                      };
                      return (
                        <button
                          key={rawMove.id + rawMove.slotIndex}
                          type="button"
                          aria-pressed={isSelected}
                          disabled={move.disabled || busyAnimating || zBlocked}
                          onContextMenu={(e) => e.preventDefault()}
                          onPointerDown={(e) => {
                            cancelLongPress();
                            longPressFiredRef.current = false;
                            pointerStartRef.current = { x: e.clientX, y: e.clientY };
                            longPressTimerRef.current = window.setTimeout(() => {
                              longPressFiredRef.current = true;
                              triggerHaptic(18);
                              setInspectMove(move);
                            }, 360);
                          }}
                          onPointerMove={(e) => {
                            if (!pointerStartRef.current) return;
                            const dx = e.clientX - pointerStartRef.current.x;
                            const dy = e.clientY - pointerStartRef.current.y;
                            if (Math.hypot(dx, dy) > 10) cancelLongPress();
                          }}
                          onPointerUp={cancelLongPress}
                          onPointerLeave={cancelLongPress}
                          onPointerCancel={cancelLongPress}
                          onClick={() => {
                            if (longPressFiredRef.current) {
                              longPressFiredRef.current = false;
                              return;
                            }
                            if (!isSelected) {
                              setSelectedMoveSlot(rawMove.slotIndex);
                              triggerHaptic(10);
                              return;
                            }
                            triggerMove(rawMove);
                          }}
                          className={`relative flex h-full min-h-[44px] w-full select-none items-center justify-between gap-1 overflow-hidden rounded-xl border pl-2.5 pr-2 text-left transition-[transform,box-shadow,opacity,border-color,background-color] active:translate-y-[1px] ${
                            move.disabled || busyAnimating || zBlocked ? 'opacity-45' : ''
                          } ${isSelected ? 'shadow-md' : 'shadow-xs'}`}
                          style={{
                            borderColor: isSelected ? accent : 'var(--ui-border)',
                            backgroundColor: isSelected ? 'var(--ui-move-card-mix)' : 'var(--ui-move-card)',
                            backgroundImage: isSelected ? `linear-gradient(${accent}22, ${accent}22)` : undefined,
                            boxShadow: isSelected ? `0 0 0 1px ${accent}73` : undefined,
                          }}
                        >
                          {/* Left Vertical Type Accent Bar */}
                          <span
                            aria-hidden="true"
                            className="absolute inset-y-0 left-0 w-1"
                            style={{ backgroundColor: accent }}
                          />

                          <div className="flex min-w-0 flex-1 flex-col justify-center">
                            <span className="truncate text-[13px] font-bold leading-tight text-[var(--ui-text)]">
                              {displayMoveLabel}
                            </span>
                            <div className="mt-0.5 flex min-w-0 items-center gap-1 text-[10.5px] font-semibold text-[var(--ui-text-muted)]">
                              <TypeBadge type={move.type} size="xs" iconOnly />
                              <span className="font-pixel-num whitespace-nowrap leading-none">
                                {move.pp}/{move.maxPp}
                              </span>
                              {scopeTag && (
                                <span
                                  className={`shrink-0 rounded px-1 py-[1px] text-[9px] font-black leading-none ${scopeTag.cls}`}
                                >
                                  {scopeTag.label}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-1">
                            <EffectivenessIcon eff={moveEff} className="h-4 w-4" />
                            <span
                              className={`font-pixel-num whitespace-nowrap text-[14.5px] font-black leading-none ${
                                move.basePower > 0 ? 'text-[var(--ui-text)]' : 'text-[var(--ui-text-muted)]'
                              }`}
                            >
                              {move.basePower > 0 ? move.basePower : '—'}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Dual-Theme Tactical Move Preview & Primary Confirm Bar (with Doubles Thumb-Friendly Target Selector) */}
                  {activeSelectedMove ? (() => {
                    const activeScope = snapshot.doubles ? classifyMoveTarget(activeSelectedMove.target) : null;
                    const resolvedActiveTarget = snapshot.doubles
                      ? resolveTargetForMove(activeSelectedMove, selectedTargetSlot, snapshot)
                      : 1;
                    const activeEff =
                      snapshot.doubles && activeSelectedMove.effectivenessByTarget?.[resolvedActiveTarget] !== undefined
                        ? activeSelectedMove.effectivenessByTarget[resolvedActiveTarget]
                        : activeSelectedMove.effectiveness;
                    const activeZBlocked =
                      armedGimmick === 'zmove' && !gm?.zMoveNames?.[activeSelectedMove.slotIndex - 1];
                    const allyIdx = snapshot.activeControlSlot === 0 ? 1 : 0;
                    const allyMon = snapshot.playerActives[allyIdx];
                    const allyAlive = Boolean(allyMon && !allyMon.fainted);
                    const selfMon = snapshot.playerActives[snapshot.activeControlSlot];

                    return (
                    <div
                      className="wf-panel relative flex min-h-[46px] shrink-0 items-center justify-between gap-2 overflow-hidden !rounded-xl py-1.5 pl-3 pr-2"
                    >
                      <span
                        aria-hidden="true"
                        className="absolute inset-y-0 left-0 w-1"
                        style={{ backgroundColor: TYPE_ACCENT_HEX[activeSelectedMove.type] ?? '#94a3b8' }}
                      />
                      <div className="flex min-w-0 flex-1 flex-col gap-1">
                        {snapshot.doubles && activeScope && (
                          <div className="no-scrollbar flex flex-nowrap items-center gap-1 overflow-x-auto">
                            <span className="shrink-0 text-[10px] font-black text-[var(--wf-ink-muted)]">目标</span>
                            {(activeScope === 'foe_only' || activeScope === 'foe_or_ally') &&
                              snapshot.enemyActives.map((foe, idx) => {
                                if (!foe || foe.fainted) return null;
                                const fSlot = idx + 1;
                                const active = resolvedActiveTarget === fSlot;
                                const foeEff = activeSelectedMove.effectivenessByTarget?.[fSlot];
                                return (
                                  <button
                                    key={`tgt-foe-${fSlot}`}
                                    type="button"
                                    onClick={() => setSelectedTargetSlot(fSlot)}
                                    className={`inline-flex h-6 max-w-[96px] shrink-0 items-center gap-0.5 truncate rounded-md px-1.5 text-[10px] font-black transition ${
                                      active
                                        ? 'wf-keep-white bg-amber-500 text-white shadow-2xs'
                                        : 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink)] hover:opacity-90'
                                    }`}
                                  >
                                    <span className="inline-flex min-w-0 items-center gap-0.5 truncate">
                                      <Crosshair className="h-2.5 w-2.5 shrink-0 opacity-85" aria-label="敌方" />
                                      <span className="font-pixel-num">{fSlot}</span>
                                      <span className="truncate">{getSpeciesZh(foe.speciesId, foe.name)}</span>
                                    </span>
                                    <EffectivenessIcon eff={foeEff} className="h-3 w-3 shrink-0" />
                                  </button>
                                );
                              })}
                            {(activeScope === 'foe_or_ally' || activeScope === 'ally_only' || activeScope === 'ally_or_self') &&
                              allyAlive &&
                              allyMon && (
                                <button
                                  type="button"
                                  onClick={() => setSelectedTargetSlot(-(allyIdx + 1))}
                                  className={`inline-flex h-6 max-w-[84px] shrink-0 items-center gap-0.5 truncate rounded-md px-1.5 text-[10px] font-black transition ${
                                    resolvedActiveTarget === -(allyIdx + 1)
                                      ? 'wf-keep-white bg-[color:var(--skin-accent)] text-white shadow-2xs'
                                      : 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink)] hover:opacity-90'
                                  }`}
                                >
                                  <span className="truncate">
                                    友·{getSpeciesZh(allyMon.speciesId, allyMon.name)}
                                  </span>
                                  <EffectivenessIcon
                                    eff={activeSelectedMove.effectivenessByTarget?.[-(allyIdx + 1)]}
                                    className="h-3 w-3 shrink-0"
                                  />
                                </button>
                              )}
                            {activeScope === 'ally_or_self' && selfMon && (
                              <button
                                type="button"
                                onClick={() => setSelectedTargetSlot(-(snapshot.activeControlSlot + 1))}
                                className={`inline-flex h-6 items-center truncate rounded-md px-1.5 text-[10px] font-black transition ${
                                  resolvedActiveTarget === -(snapshot.activeControlSlot + 1)
                                    ? 'wf-keep-white bg-[color:var(--skin-accent)] text-white shadow-2xs'
                                    : 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink)] hover:opacity-90'
                                }`}
                              >
                                自身
                              </button>
                            )}
                            {activeScope === 'spread_foes' && (
                              <span className="rounded-md bg-[#0284c7]/15 px-1.5 py-0.5 text-[10px] font-black text-[#0284c7]">
                                全体敌方
                              </span>
                            )}
                            {activeScope === 'spread_all' && (
                              <span className="inline-flex items-center gap-0.5 rounded-md bg-[#f59e0b]/15 px-1.5 py-0.5 text-[10px] font-black text-[#d97706]">
                                <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
                                <span>全场含队友</span>
                              </span>
                            )}
                            {activeScope === 'self_or_auto' && (
                              <span className="rounded-md bg-[color:var(--skin-accent)]/15 px-1.5 py-0.5 text-[10px] font-black text-[color:var(--skin-accent-strong)]">
                                自身 / 我方
                              </span>
                            )}
                          </div>
                        )}
                        <div className="flex flex-wrap items-center gap-1.5">
                          <TypeBadge type={activeSelectedMove.type} size="xs" />
                          <SkyCategoryBadge category={activeSelectedMove.category} />
                          <span
                            className="font-pixel-num inline-flex items-center gap-0.5 text-[11px] font-black text-[var(--wf-ink)]"
                            title={activeSelectedMove.basePower > 0 ? `威力 ${activeSelectedMove.basePower}` : '无威力'}
                          >
                            <Zap className="h-3 w-3 shrink-0 text-[#f59e0b]" aria-label="威力" />
                            <span>{activeSelectedMove.basePower > 0 ? activeSelectedMove.basePower : '—'}</span>
                          </span>
                          <span
                            className="font-pixel-num inline-flex items-center gap-0.5 text-[11px] font-bold text-[var(--wf-ink-muted)]"
                            title={activeSelectedMove.accuracy === true ? '必中' : `命中 ${activeSelectedMove.accuracy}%`}
                          >
                            <Crosshair className="h-3 w-3 shrink-0 text-[#0ea5e9]" aria-label="命中" />
                            <span>{activeSelectedMove.accuracy === true ? '必中' : `${activeSelectedMove.accuracy}%`}</span>
                          </span>
                          {activeSelectedMove.isStab && (
                            <span className="rounded bg-emerald-500/15 px-1.5 py-[1px] text-[9.5px] font-black text-[#0f9d8e]">
                              本系
                            </span>
                          )}
                          {(() => {
                            const effMeta = getEffectivenessMeta(activeEff);
                            if (!effMeta) return null;
                            return (
                              <span
                                className={`inline-flex items-center gap-0.5 rounded px-1.5 py-[1px] text-[10px] font-black ${effMeta.cls}`}
                              >
                                <EffectivenessIcon
                                  eff={activeEff}
                                  className="h-3 w-3"
                                />
                                {effMeta.label}
                              </span>
                            );
                          })()}
                          {(activeSelectedMove.priority ?? 0) > 0 && (
                            <span className="font-pixel-num rounded bg-amber-500/15 px-1.5 py-[1px] text-[9.5px] font-black text-[#d97706]">
                              先制+{activeSelectedMove.priority}
                            </span>
                          )}
                          {(activeSelectedMove.priority ?? 0) < 0 && (activeSelectedMove.priority ?? 0) > -1 && (
                            <span className="rounded bg-slate-500/15 px-1.5 py-[1px] text-[9.5px] font-black text-slate-500">
                              滞后出手
                            </span>
                          )}
                          {(activeSelectedMove.priority ?? 0) <= -1 && (
                            <span className="font-pixel-num rounded bg-slate-500/15 px-1.5 py-[1px] text-[9.5px] font-black text-slate-500">
                              后制{activeSelectedMove.priority}
                            </span>
                          )}
                        </div>
                        {activeSelectedMove.shortDesc && (
                          <p className="line-clamp-1 text-[11px] font-medium leading-snug text-[var(--wf-ink-muted)] [@media(max-height:700px)]:hidden">
                            {activeSelectedMove.shortDesc}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={activeSelectedMove.disabled || busyAnimating || activeZBlocked}
                        onClick={() => triggerMove(activeSelectedMove)}
                        className="wf-btn wf-btn-gold h-9 shrink-0 px-3.5 text-xs"
                      >
                        出招
                      </button>
                    </div>
                    );
                  })() : null}
                </div>
              );
            })()}

            {/* Inline Fixed-Height Panel for Battle "道具" & "宝可梦" */}
            {effectiveTab === 'bag' && (
              <div className="flex flex-col gap-2">
                <div className="wf-segment grid grid-cols-2 gap-1">
                  <button
                    type="button"
                    onClick={() => setBagSubTab('balls')}
                    className={`flex h-8 items-center justify-center gap-1.5 rounded-lg text-xs font-black transition ${
                      bagSubTab === 'balls'
                        ? 'wf-keep-white bg-gradient-to-b from-[#ffba38] to-[#ff8d1a] text-white shadow-xs'
                        : 'text-[var(--wf-ink-muted)]'
                    }`}
                  >
                    <ItemSprite itemKey="poke-ball" className="h-4 w-4" />
                    <span>精灵球 {totalBalls}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setBagSubTab('heals')}
                    className={`flex h-8 items-center justify-center gap-1.5 rounded-lg text-xs font-black transition ${
                      bagSubTab === 'heals'
                        ? 'wf-keep-white bg-gradient-to-b from-[#4ade80] to-[#16a34a] text-white shadow-xs'
                        : 'text-[var(--wf-ink-muted)]'
                    }`}
                  >
                    <ItemSprite itemKey="hyper-potion" className="h-4 w-4" />
                    <span>恢复药 {totalHeals}</span>
                  </button>
                </div>

                {bagSubTab === 'balls' ? (
                  <div className="flex flex-col gap-1.5">
                    {snapshot.speciesClauseBlocked && (
                      <div className="rounded-lg bg-amber-500/15 px-2.5 py-1 text-center text-[11px] font-black text-[#d97706]">
                        同种限制 · 不可捕捉
                      </div>
                    )}
                    <div className="grid grid-cols-2 gap-2">
                    {(() => {
                      const turn = Math.max(1, snapshot.turn ?? 1);
                      const isDarkRoom =
                        snapshot.enemyName.includes('巢穴') ||
                        snapshot.enemyName.includes('洞') ||
                        snapshot.enemyName.includes('传说');
                      const quickRate = turn <= 1 ? '4×' : '1×';
                      const duskRate = isDarkRoom ? '3×' : '1×';
                      const timerMult = Math.min(4.0, (turn + 10) / 10);
                      const timerRate = `${Number(timerMult.toFixed(1))}×`;
                      const allBallChoices: Array<[PokeballId, string, boolean]> = [
                        ['poke-ball', '精灵球 1×', true],
                        ['great-ball', '超级球 1.5×', true],
                        ['ultra-ball', '高级球 2×', true],
                        ['quick-ball', `先机球 ${quickRate}`, false],
                        ['dusk-ball', `黑暗球 ${duskRate}`, false],
                        ['timer-ball', `计时球 ${timerRate}`, false],
                        ['net-ball', '捕网球 水虫3×', false],
                        ['dive-ball', '潜水球 水3.5×', false],
                        ['nest-ball', '巢穴球 低级+', false],
                        ['repeat-ball', '重复球 已收3×', false],
                        ['luxury-ball', '豪华球 1×', false],
                        ['heal-ball', '治愈球 满血', false],
                        ['beast-ball', '究极球 传说+', false],
                        ['master-ball', '大师球 必中', false],
                      ];
                      const visibleBalls = allBallChoices.filter(
                        ([ballId, , alwaysShow]) => alwaysShow || (bag.balls[ballId] ?? 0) > 0
                      );
                      return visibleBalls.map(([ballId, label]) => {
                        const count = bag.balls[ballId] ?? 0;
                        const isMasterConfirm = ballId === 'master-ball' && confirmMasterBall;
                        return (
                          <BagItemButton
                            key={ballId}
                            itemKey={ballId}
                            label={isMasterConfirm ? '再点确认投大师球!' : label}
                            count={count}
                            accent={isMasterConfirm ? 'emerald' : 'amber'}
                            disabled={!snapshot.canCatch || Boolean(snapshot.speciesClauseBlocked) || count <= 0 || busyAnimating}
                            onClick={() => {
                              if (ballId === 'master-ball' && !confirmMasterBall) {
                                setConfirmMasterBall(true);
                                return;
                              }
                              setConfirmMasterBall(false);
                              setConfirmRareFlee(false);
                              setActionTab('moves');
                              dispatchAction({ type: 'ball', ballId });
                            }}
                          />
                        );
                      });
                    })()}
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col gap-1.5">
                    {config.activeCurses?.includes('curse_no_battle_heal') && (
                      <div className="rounded-lg bg-rose-500/12 px-2.5 py-1 text-center text-[11px] font-black text-rose-600 dark:text-rose-400">
                        禁药生效 · 无法用药
                      </div>
                    )}
                    {snapshot.doubles && (snapshot.pendingDoublesChoices?.length ?? 0) > 0 && (
                      <div className="rounded-lg bg-amber-500/15 px-2.5 py-1 text-center text-[11px] font-black text-[#b45309] dark:text-amber-300">
                        用药请先点上方「重选①」
                      </div>
                    )}
                    {(() => {
                      const isMonEligibleForHeal = (
                        itemId: BagHealItemId,
                        mon: BattleSnapshot['playerParty'][number]
                      ): boolean => {
                        const isRevive = itemId === 'revive' || itemId === 'max-revive';
                        const isPp = itemId === 'ether' || itemId === 'max-ether' || itemId === 'max-elixir';
                        if (isRevive) return mon.fainted || mon.hp <= 0;
                        if (mon.fainted || mon.hp <= 0) return false;
                        if (itemId === 'full-heal') return Boolean(mon.status);
                        if (itemId === 'full-restore') return mon.hp < mon.maxHp || Boolean(mon.status);
                        if (isPp) return Boolean(mon.hasMissingPp);
                        return mon.hp < mon.maxHp;
                      };

                      if (pendingHealItem) {
                        return (
                          <div className="flex flex-col gap-1.5">
                            <div className="flex items-center justify-between gap-2 rounded-lg bg-[var(--wf-bg-card)] px-2.5 py-1 text-[11px] font-black text-[var(--wf-ink)]">
                              <span>选择目标 · {pendingHealItem.label}</span>
                              <button
                                type="button"
                                onClick={() => setPendingHealItem(null)}
                                className="wf-btn wf-btn-slate h-6 !rounded-md px-2 text-[10px]"
                              >
                                返回
                              </button>
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                              {snapshot.playerParty.map((m) => {
                                const canUse = isMonEligibleForHeal(pendingHealItem.itemId, m);
                                return (
                                  <PartyMonCard
                                    key={m.uid}
                                    speciesId={m.speciesId}
                                    name={m.name}
                                    dexNum={m.dexNum}
                                    shiny={m.shiny}
                                    costumeId={costumeByUid.get(m.uid)}
                                    level={m.level}
                                    hp={m.hp}
                                    maxHp={m.maxHp}
                                    status={m.status}
                                    item={m.item}
                                    highlighted={canUse}
                                    fainted={m.fainted && !canUse}
                                    disabled={!canUse || busyAnimating}
                                    badge={
                                      canUse ? (
                                        <span className="font-sans font-bold text-[#0f766e] dark:text-emerald-300">
                                          {m.fainted ? '可复活' : '可用'}
                                        </span>
                                      ) : null
                                    }
                                    onClick={() => {
                                      setPendingHealItem(null);
                                      setActionTab('moves');
                                      dispatchAction({
                                        type: 'heal',
                                        itemId: pendingHealItem.itemId,
                                        partySlot: m.slotIndex,
                                      });
                                    }}
                                  />
                                );
                              })}
                            </div>
                          </div>
                        );
                      }

                      return (
                    <div className="grid grid-cols-2 gap-2">
                      {(
                        [
                          ['potion', '伤药 +20', true],
                          ['super-potion', '好伤药 +50', true],
                          ['hyper-potion', '厉害伤药 +120', true],
                          ['max-potion', '全满药', false],
                          ['full-restore', '全复药', true],
                          ['full-heal', '万灵药', false],
                          ['revive', '活力碎片', true],
                          ['max-revive', '活力块', false],
                          ['ether', 'PP小补 +10', false],
                          ['max-ether', 'PP单项全补', false],
                          ['max-elixir', 'PP全招全补', false],
                          ['x-attack', '力量强化 +2攻', false],
                          ['x-defense', '防御强化 +2防', false],
                          ['x-sp-atk', '特攻强化 +2特攻', false],
                          ['x-speed', '速度强化 +2速', false],
                          ['dire-hit', '要害攻击', false],
                        ] as Array<[BagHealItemId, string, boolean]>
                      )
                        .filter(([itemId, , alwaysShow]) => alwaysShow || (bag.heals[itemId] ?? 0) > 0)
                        .map(([itemId, label]) => {
                          const count = bag.heals[itemId] ?? 0;
                          const curseBlocked = Boolean(config.activeCurses?.includes('curse_no_battle_heal'));
                          const doublesQueuedBlocked = Boolean(
                            snapshot.doubles && (snapshot.pendingDoublesChoices?.length ?? 0) > 0
                          );
                          const activeMon =
                            snapshot.playerActives[snapshot.activeControlSlot] ?? snapshot.playerActives[0];
                          const isDire = itemId === 'dire-hit';
                          const isXStat =
                            itemId === 'x-attack' ||
                            itemId === 'x-defense' ||
                            itemId === 'x-sp-atk' ||
                            itemId === 'x-speed';
                          const isSelfOnly = isDire || isXStat;
                          const eligibleTargets = isSelfOnly
                            ? []
                            : snapshot.playerParty.filter((p) => isMonEligibleForHeal(itemId, p));
                          const itemBlocked =
                            doublesQueuedBlocked ||
                            (isSelfOnly
                              ? !activeMon ||
                                activeMon.fainted ||
                                activeMon.hp <= 0 ||
                                (isDire && Boolean(activeMon.volatiles?.some((v) => v.id === 'focusenergy'))) ||
                                (isXStat &&
                                  (activeMon.boosts?.[
                                    itemId === 'x-attack'
                                      ? 'atk'
                                      : itemId === 'x-defense'
                                        ? 'def'
                                        : itemId === 'x-sp-atk'
                                          ? 'spa'
                                          : 'spe'
                                  ] ?? 0) >= 6)
                              : eligibleTargets.length === 0);
                          return (
                            <BagItemButton
                              key={itemId}
                              itemKey={itemId}
                              label={label}
                              count={count}
                              accent="emerald"
                              disabled={count <= 0 || busyAnimating || curseBlocked || itemBlocked}
                              onClick={() => {
                                if (isSelfOnly) {
                                  setActionTab('moves');
                                  dispatchAction({ type: 'heal', itemId });
                                  return;
                                }
                                if (eligibleTargets.length === 1) {
                                  setActionTab('moves');
                                  dispatchAction({
                                    type: 'heal',
                                    itemId,
                                    partySlot: eligibleTargets[0].slotIndex,
                                  });
                                  return;
                                }
                                setPendingHealItem({ itemId, label });
                              }}
                            />
                          );
                        })}
                    </div>
                      );
                    })()}
                  </div>
                )}
              </div>
            )}

            {effectiveTab === 'party' && (
              <div className="flex flex-col gap-1.5">
                {snapshot.reviving && (
                  <div className="rounded-lg bg-emerald-500/15 px-2.5 py-1 text-center text-[11px] font-black text-[#0f766e] dark:text-emerald-300">
                    复生祈祷 · 选濒死队友复活 50% HP
                  </div>
                )}
                {snapshot.trapped && !snapshot.forceSwitch && (
                  <div className="rounded-lg bg-amber-500/15 px-2.5 py-1 text-center text-[11px] font-black text-[#b45309] dark:text-amber-300">
                    已被束缚，无法换人
                  </div>
                )}
                <div className="grid grid-cols-2 gap-2">
                  {snapshot.playerParty.map((m) => {
                    const alreadyQueued = Boolean(snapshot.pendingSwitchUids?.includes(m.uid));
                    const isRevivingMode = Boolean(snapshot.reviving);
                    const switchBlocked = isRevivingMode
                      ? !m.fainted || m.active || alreadyQueued || busyAnimating
                      : m.active ||
                        m.fainted ||
                        alreadyQueued ||
                        busyAnimating ||
                        (Boolean(snapshot.trapped) && !snapshot.forceSwitch);
                    return (
                      <PartyMonCard
                        key={m.uid}
                        speciesId={m.speciesId}
                        name={m.name}
                        dexNum={m.dexNum}
                        shiny={m.shiny}
                        costumeId={costumeByUid.get(m.uid)}
                        level={m.level}
                        hp={m.hp}
                        maxHp={m.maxHp}
                        status={m.status}
                        item={m.item}
                        highlighted={m.active || alreadyQueued || (isRevivingMode && m.fainted)}
                        fainted={m.fainted && !isRevivingMode}
                        disabled={switchBlocked}
                        onClick={() => {
                          prioritizeSprite({
                            speciesId: m.speciesId, dexNum: m.dexNum, shiny: m.shiny,
                            costumeId: costumeByUid.get(m.uid), variant: 'sky-gen9-back',
                          });
                          dispatchAction({ type: 'switch', partySlot: m.slotIndex });
                          setActionTab('moves');
                        }}
                        badge={
                          isRevivingMode && m.fainted ? (
                            <span className="font-sans font-bold text-emerald-500">可复活</span>
                          ) : m.active ? (
                            <span className="font-sans font-bold text-emerald-500">出战中</span>
                          ) : alreadyQueued ? (
                            <span className="font-sans font-bold text-[#0284c7]">已选中</span>
                          ) : m.fainted ? (
                            <span className="font-sans font-bold text-rose-500">濒死</span>
                          ) : null
                        }
                      />
                    );
                  })}
                </div>
              </div>
            )}
          </>
        )}
        </TacticalActionConsole>
        </div>
      }
      overlay={
        <>
        {showLegendaryCinematic && enemyTeam[0] && (
          <LegendaryIntroCinematic
            speciesId={enemyTeam[0].speciesId}
            name={enemyTeam[0].name}
            dexNum={enemyTeam[0].dexNum}
            level={enemyTeam[0].level}
            shiny={enemyTeam[0].shiny}
            types={enemyTeam[0].types}
            bgImage={biome.bgImage}
            onComplete={() => setShowLegendaryCinematic(false)}
          />
        )}
        {!showLegendaryCinematic && showBossCinematic && eligibleBossIntroTier && enemyTeam[0] && (
          <TrainerBossIntroCinematic
            tier={eligibleBossIntroTier}
            enemyName={config.enemyName}
            trainerSprite={config.trainerSprite}
            specialtyType={config.specialtyType}
            enemyTeam={enemyTeam}
            speedScale={speedMode === 2 ? 1.35 : 1}
            onComplete={() => setShowBossCinematic(false)}
          />
        )}
        {confirmSurrenderOpen && (
          <div
            className="absolute inset-0 z-40 flex items-center justify-center bg-[#0f172a]/60 p-4 backdrop-blur-[2px]"
            onClick={() => setConfirmSurrenderOpen(false)}
          >
            <div
              className="wf-panel flex w-full max-w-xs flex-col gap-3 p-4 text-[var(--wf-ink)]"
              onClick={(e) => e.stopPropagation()}
            >
              <h4 className="text-sm font-black">确认退出本场连战？</h4>
              <p className="text-xs leading-relaxed text-[var(--wf-ink-muted)]">
                退出后将立刻结束当前冠军连战并按当前连胜纪录结算榜单，已触发的每战一次携带物会按规则返还。
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmSurrenderOpen(false)}
                  className="wf-btn wf-btn-slate h-9 text-xs"
                >
                  继续战斗
                </button>
                <button
                  type="button"
                  disabled={finishing}
                  onClick={handleConfirmSurrender}
                  className="wf-btn wf-btn-danger h-9 text-xs"
                >
                  确认退出
                </button>
              </div>
            </div>
          </div>
        )}
        {inspectMove && (
        <div
          className="absolute inset-0 z-30 flex items-end justify-center bg-[#0f172a]/55 p-3 backdrop-blur-[2px]"
          onClick={() => setInspectMove(null)}
        >
          <div
            className="wf-panel w-full p-4 text-[var(--wf-ink)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <h4 className="text-sm font-black text-[var(--wf-ink)]">
                  {getMoveZh(inspectMove.id, inspectMove.name)}
                </h4>
                <TypeBadge type={inspectMove.type} size="sm" />
                {inspectMove.isStab && (
                  <span className="rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[9.5px] font-black text-[#0f9d8e]">
                    本系
                  </span>
                )}
                {(inspectMove.priority ?? 0) > 0 && (
                  <span className="font-pixel-num rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[9.5px] font-black text-[#d97706]">
                    先制+{inspectMove.priority}
                  </span>
                )}
                {(inspectMove.priority ?? 0) < 0 && (inspectMove.priority ?? 0) > -1 && (
                  <span className="rounded-md bg-slate-500/15 px-1.5 py-0.5 text-[9.5px] font-black text-slate-500">
                    滞后出手
                  </span>
                )}
                {(inspectMove.priority ?? 0) <= -1 && (
                  <span className="font-pixel-num rounded-md bg-slate-500/15 px-1.5 py-0.5 text-[9.5px] font-black text-slate-500">
                    后制{inspectMove.priority}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setInspectMove(null)}
                className="wf-btn wf-btn-slate !rounded-lg px-2.5 py-1 text-[11px]"
              >
                关闭
              </button>
            </div>
            <div className="mt-3 grid grid-cols-4 divide-x divide-[var(--wf-border-card)] border-t border-[var(--wf-border-card)] pt-2.5 text-center text-xs">
              <div>
                <div className="text-[9.5px] font-bold text-[var(--wf-ink-muted)]">类别</div>
                <div className="mt-0.5 text-[11px] font-black text-[var(--wf-ink)]">
                  {getCategoryZh(inspectMove.category)}
                </div>
              </div>
              <div>
                <div className="text-[9.5px] font-bold text-[var(--wf-ink-muted)]">威力</div>
                <div className="font-pixel-num mt-0.5 text-[11px] font-black text-[#d97706]">
                  {inspectMove.basePower > 0 ? inspectMove.basePower : '—'}
                </div>
              </div>
              <div>
                <div className="text-[9.5px] font-bold text-[var(--wf-ink-muted)]">命中</div>
                <div className="font-pixel-num mt-0.5 text-[11px] font-black text-[#0284c7]">
                  {inspectMove.accuracy === true ? '必中' : `${inspectMove.accuracy}%`}
                </div>
              </div>
              <div>
                <div className="text-[9.5px] font-bold text-[var(--wf-ink-muted)]">PP</div>
                <div className="font-pixel-num mt-0.5 text-[11px] font-black text-[#0f9d8e]">
                  {inspectMove.pp}/{inspectMove.maxPp}
                </div>
              </div>
            </div>
            {inspectMove.shortDesc && (
              <p className="mt-2.5 border-t border-[var(--wf-border-card)] pt-2 text-xs leading-relaxed text-[var(--wf-ink-muted)]">
                {inspectMove.shortDesc}
              </p>
            )}
          </div>
        </div>
        )}
        </>
      }
    />
  );
}
