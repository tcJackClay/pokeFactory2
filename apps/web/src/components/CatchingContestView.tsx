import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { getSpeciesZh } from '@rogue/assets/client';
import {
  validContest,
  validContestFieldState,
  type CatchingContestData,
  type CatchingContestFieldState,
  type ContestChoice,
  type ContestScore,
  type EnterNodeResponse,
  type PlayerProfile,
  type RunBag,
  type RunState,
} from '@rogue/shared';
import { Award, Compass, Heart, Sparkles } from 'lucide-react';
import { ItemSprite } from './ItemSprite';
import { PartyMonCard } from './PartyMonCard';
import { PokemonSprite } from './PokemonSprite';
import { PrepTriggerButton } from './PrepTriggerButton';
import { RunCharmsCursesTrigger } from './RunCharmsCursesTrigger';
import { ShinyIcon } from './ShinyIcon';
import {
  TACTICAL_INFO_BODY_CLASS,
  TacticalActionConsole,
  TacticalInfoCard,
  TacticalSceneShell,
  TacticalStageFrame,
} from './TacticalSceneShell';
import { TypeBadge } from './TypeBadge';
import { WfModal } from './WfUi';
import { contestBreakdown } from '../utils/contestBreakdown';
import { resolvedThrowRating, type ThrowReceipt } from '../utils/throwRating';
import { isLegendaryOrMythicalSpecies } from '@rogue/battle-adapter/dex';
import { SafariCapacityWarning } from './SafariDeparture';
import { resolveBattleBiome, triggerHaptic } from './battleStageThemes';
import { battleAudio } from '../utils/battleAudio';
import { withBase } from '../utils/basePath';
import { progressUi } from '../data/uiStrings';
import { SafariInteraction, safariRatingPosition } from '../utils/safariInteraction';
import {
  evaluateSlingshot,
  type SlingshotState,
  type SwipeResult,
  type SwipeSample,
} from '../utils/safariSwipe';
import { uiPrefs } from '../utils/uiPrefs';
import type { SaveRoomStep } from '../utils/runRecovery';

type ContestItemKind = 'ball' | 'razz';

interface RoamActor {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facingLeft: boolean;
  hopUntil: number;
  nextDecisionAt: number;
  ringPhase: number;
}

interface ActiveThrowAnim {
  id: number;
  item: ContestItemKind;
  spriteKey: string;
  targetId?: string;
  toX: number;
  toY: number;
  launched?: boolean;
  phase: 'flying' | 'shaking' | 'caught' | 'missed' | 'berry';
  shakes: number;
  shakePeriodMs?: number;
  ratingLabel?: string;
  ratingTone?: 'gold' | 'mint' | 'slate';
}

type FieldNotice = { kind: 'message' | 'error' | 'caught'; text: string };

const toSwipeSummary = (s: SwipeResult) => ({
  speed: Number(s.speed.toFixed(3)),
  angleDeg: Number(s.angleDeg.toFixed(1)),
  curvature: Number(s.curvature.toFixed(1)),
  durationMs: Math.round(s.durationMs),
});

function ContestThrowRating({ anim }: { anim: ActiveThrowAnim }) {
  const ref = useRef<HTMLDivElement>(null);
  const x = anim.launched ? anim.toX : 50;
  const y = anim.launched ? anim.toY : 92;
  useLayoutEffect(() => {
    const chip = ref.current;
    const field = chip?.parentElement;
    if (!chip || !field) return;
    const place = () => {
      const { left, top } = safariRatingPosition(
        field.clientWidth,
        field.clientHeight,
        chip.offsetWidth,
        chip.offsetHeight,
        x,
        y,
      );
      chip.style.left = left + 'px';
      chip.style.top = top + 'px';
    };
    place();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', place);
      return () => window.removeEventListener('resize', place);
    }
    const observer = new ResizeObserver(place);
    observer.observe(field);
    observer.observe(chip);
    return () => observer.disconnect();
  }, [x, y, anim.ratingLabel]);
  const tone =
    anim.ratingTone === 'gold'
      ? 'bg-[#f59e0b]'
      : anim.ratingTone === 'mint'
        ? 'bg-[color:var(--skin-accent)]'
        : 'bg-slate-800/85';
  return (
    <div
      ref={ref}
      className={
        'wf-keep-white pointer-events-none absolute z-[29] w-max max-w-[calc(100%-16px)] ' +
        'break-words rounded-full px-2 py-0.5 text-center text-[10px] font-black text-white shadow ' +
        'transition-[left,top] duration-300 ease-out ' +
        tone
      }
    >
      {anim.ratingLabel}
    </div>
  );
}

interface CatchingContestViewProps {
  profile?: PlayerProfile | null;
  saveRoomStep: SaveRoomStep;
  nodeId: string;
  run: RunState;
  contestData: CatchingContestData;
  initialSettled?: EnterNodeResponse['catchingContestSettled'];
  caughtSpeciesIds?: string[];
  busyNodeAction?: boolean;
  onRunUpdated?: (run: RunState) => void;
  onOpenPrep?: () => void;
  prepBadgeCount?: number;
  onReviewProgress: () => void;
  onReturnToMap: () => void;
  checkpointVersion?: 1;
  claimRejected?: boolean;
  onFinishContest: (payload: {
    outcome: 'CAUGHT' | 'WIN' | 'FLED' | 'EVENT_DONE' | 'LOSE';
    party: RunState['party'];
    bag: RunBag;
    moneyDelta: number;
    caughtMon?: RunState['party'][number] | null;
    contestCapturedMon?: RunState['party'][number] | null;
    wildSpeciesId?: string;
    faintedInBattle?: number;
    faintedPlayerUids?: string[];
    gimmickCharges?: import('@rogue/shared').GimmickChargeMap;
    contestWonPrize?: boolean;
    contestAction?: 'claim' | 'continue' | 'legacy';
    contestRunId?: string;
    contestChoice?: ContestChoice;
  }) => Promise<boolean>;
}

export function CatchingContestView({
  profile,
  saveRoomStep,
  nodeId,
  run,
  contestData,
  initialSettled,
  busyNodeAction = false,
  onRunUpdated,
  onOpenPrep,
  prepBadgeCount = 0,
  onReturnToMap,
  claimRejected,
  onFinishContest,
}: CatchingContestViewProps) {
  const fieldRef = useRef<HTMLDivElement | null>(null);
  const fieldSizeRef = useRef<{ w: number; h: number }>({ w: 360, h: 320 });
  const actorsRef = useRef<Record<string, RoamActor>>({});
  const actorElRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const shadowElRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const ringElRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const spriteWrapRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const [interaction] = useState(() => new SafariInteraction());
  const timersRef = useRef<number[]>([]);

  const [selectedItem, setSelectedItem] = useState<ContestItemKind>('ball');
  const [busy, setBusy] = useState(false);
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const suppressClickRef = useRef(false);
  const swipeSamplesRef = useRef<SwipeSample[] | null>(null);
  const swipeRafRef = useRef(0);
  const [slingshotGuide, setSlingshotGuide] = useState<(SlingshotState & { inRange: boolean }) | null>(null);
  const [notice, setNotice] = useState<FieldNotice | null>(null);
  const [throwAnim, setThrowAnim] = useState<ActiveThrowAnim | null>(null);
  const [finalRating, setFinalRating] = useState<string>();
  const [berrySpot, setBerrySpot] = useState<{ x: number; y: number; until: number } | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [replaceModalOpen, setReplaceModalOpen] = useState(false);
  const [scoreSummary, setScoreSummary] = useState<ContestScore | undefined>(
    () => initialSettled ?? run.catchingContestByNode?.[nodeId]?.settledResult
  );

  const serverFieldState: CatchingContestFieldState = useMemo(() => {
    const saved = run.catchingContestByNode?.[nodeId]?.fieldState;
    if (saved) return saved;
    return {
      ballsRemaining: contestData.contestBalls,
      berriesRemaining: 1,
      roamingCandidateIds: contestData.candidates.map((c) => c.id),
      fledCandidateIds: [],
      alertByCandidateId: {},
      berryCalmedIds: [],
    };
  }, [run.catchingContestByNode, nodeId, contestData]);

  const [fieldState, setFieldState] = useState<CatchingContestFieldState>(serverFieldState);
  useEffect(() => {
    setFieldState(serverFieldState);
  }, [serverFieldState]);

  useEffect(() => {
    const latestSettled = initialSettled ?? run.catchingContestByNode?.[nodeId]?.settledResult;
    if (latestSettled && !throwAnim) {
      setScoreSummary(latestSettled);
    }
  }, [initialSettled, run.catchingContestByNode, nodeId, throwAnim]);

  const isCurrent = (id: number) => interaction.owns(id);
  const scheduleTimer = (id: number, fn: () => void, ms: number) => {
    const timer = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== timer);
      if (isCurrent(id)) fn();
    }, ms);
    timersRef.current.push(timer);
  };

  useLayoutEffect(() => {
    return () => {
      interaction.invalidate();
      cancelAnimationFrame(swipeRafRef.current);
      for (const timer of timersRef.current) window.clearTimeout(timer);
      timersRef.current = [];
    };
  }, [interaction, nodeId]);

  const beginAction = () => {
    const id = interaction.begin();
    if (id !== null) {
      setNotice(null);
      setBusy(true);
    }
    return id;
  };

  const finishAction = (id: number, result: FieldNotice | null) => {
    if (!interaction.finish(id)) return;
    setThrowAnim(null);
    setBusy(false);
    setNotice(result);
  };

  const roamingCandidates = useMemo(() => {
    const roamSet = new Set(fieldState.roamingCandidateIds);
    return contestData.candidates.filter((c) => roamSet.has(c.id));
  }, [contestData.candidates, fieldState.roamingCandidateIds]);

  const calmedSet = useMemo(() => new Set(fieldState.berryCalmedIds), [fieldState.berryCalmedIds]);
  const alertById = fieldState.alertByCandidateId;
  const blocked = busy || Boolean(throwAnim) || busyNodeAction;

  const liveRafStateRef = useRef({ calmedSet, alertById, selectedItem, throwAnim, berrySpot });
  liveRafStateRef.current = { calmedSet, alertById, selectedItem, throwAnim, berrySpot };

  // Synchronously initialize roaming actors for active candidates
  const nowInitTs = performance.now();
  const activeIdSet = new Set(roamingCandidates.map((c) => c.id));
  for (const k of Object.keys(actorsRef.current)) {
    if (!activeIdSet.has(k)) {
      delete actorsRef.current[k];
      delete actorElRefs.current[k];
      delete shadowElRefs.current[k];
      delete ringElRefs.current[k];
      delete spriteWrapRefs.current[k];
    }
  }
  roamingCandidates.forEach((cand, idx) => {
    if (!actorsRef.current[cand.id]) {
      const cols = [24, 50, 76];
      const rows = [38, 30, 44];
      actorsRef.current[cand.id] = {
        id: cand.id,
        x: cols[idx % cols.length] + (Math.random() * 6 - 3),
        y: rows[idx % rows.length] + (Math.random() * 6 - 3),
        vx: (Math.random() - 0.5) * 0.12,
        vy: (Math.random() - 0.5) * 0.09,
        facingLeft: idx === 2,
        hopUntil: 0,
        nextDecisionAt: nowInitTs + 1200 + Math.random() * 1600,
        ringPhase: (idx * 0.33 + Math.random() * 0.2) % 1,
      };
    }
  });

  useEffect(() => {
    const el = fieldRef.current;
    if (!el) return;
    const syncSize = () => {
      if (el.clientWidth > 0 && el.clientHeight > 0) {
        fieldSizeRef.current = { w: el.clientWidth, h: el.clientHeight };
      }
    };
    syncSize();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(syncSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, [roamingCandidates.length, scoreSummary]);

  useEffect(() => {
    if (!berrySpot) return;
    const remaining = Math.max(0, berrySpot.until - performance.now());
    const tid = window.setTimeout(() => setBerrySpot(null), remaining);
    return () => window.clearTimeout(tid);
  }, [berrySpot]);

  useLayoutEffect(() => {
    if (!throwAnim || throwAnim.launched) return;
    const id = throwAnim.id;
    const raf = window.requestAnimationFrame(() => {
      if (!isCurrent(id)) return;
      setThrowAnim((cur) => (cur?.id === id ? { ...cur, launched: true } : cur));
    });
    return () => window.cancelAnimationFrame(raf);
  }, [throwAnim]);

  // GPU RAF roaming & targeting ring loop (identical physics feel to SafariZonePage)
  useEffect(() => {
    if (roamingCandidates.length === 0 || scoreSummary) return;
    let rafId = 0;
    let lastTs = performance.now();
    const step = (ts: number) => {
      const dt = Math.min(50, ts - lastTs);
      lastTs = ts;
      const actors = actorsRef.current;
      const keys = Object.keys(actors);
      if (keys.length > 0) {
        const {
          calmedSet: curCalmed,
          alertById: curAlert,
          selectedItem: curItem,
          throwAnim: curThrow,
          berrySpot: curBerry,
        } = liveRafStateRef.current;
        const activeBerry = curBerry && curBerry.until > ts ? curBerry : null;
        const { w: fw, h: fh } = fieldSizeRef.current;

        for (const id of keys) {
          const a = actors[id];
          const isCalmed = curCalmed.has(id);
          const alert = curAlert[id] ?? 0;
          const speedMult = isCalmed ? 0.25 : 1 + alert / 120;
          const ringSpeed = isCalmed || curItem === 'ball' ? 0.00044 : 0.00055;
          a.ringPhase = (a.ringPhase + dt * ringSpeed) % 1;

          const isFrozen =
            curThrow?.targetId === id && (curThrow.phase === 'shaking' || curThrow.phase === 'caught');

          if (!isFrozen) {
            if (activeBerry && isCalmed) {
              const dx = activeBerry.x - a.x;
              const dy = activeBerry.y - a.y;
              const dist = Math.hypot(dx, dy);
              if (dist > 4) {
                a.x += (dx / dist) * 0.08 * dt;
                a.y += (dy / dist) * 0.08 * dt;
                a.facingLeft = dx < 0;
              }
              a.hopUntil = 0;
            } else {
              if (ts >= a.nextDecisionAt) {
                const roll = Math.random();
                if (roll < 0.28) {
                  a.vx = 0;
                  a.vy = 0;
                } else if (roll < 0.42 && !isCalmed) {
                  a.hopUntil = ts + 420;
                  a.vx = 0;
                  a.vy = 0;
                } else {
                  const angle = Math.random() * Math.PI * 2;
                  const spd = (0.011 + Math.random() * 0.01) * speedMult;
                  a.vx = Math.cos(angle) * spd;
                  a.vy = Math.sin(angle) * spd * 0.72;
                  if (Math.abs(a.vx) > 0.002) a.facingLeft = a.vx < 0;
                }
                a.nextDecisionAt = ts + 1100 + Math.random() * 1900;
              }

              a.x += a.vx * dt;
              a.y += a.vy * dt;
              if (a.x < 14) {
                a.x = 14;
                a.vx = Math.abs(a.vx);
                a.facingLeft = false;
              } else if (a.x > 86) {
                a.x = 86;
                a.vx = -Math.abs(a.vx);
                a.facingLeft = true;
              }
              if (a.y < 24) {
                a.y = 24;
                a.vy = Math.abs(a.vy);
              } else if (a.y > 70) {
                a.y = 70;
                a.vy = -Math.abs(a.vy);
              }
            }
          }
        }

        const minDistPx = 76;
        for (let i = 0; i < keys.length; i++) {
          for (let j = i + 1; j < keys.length; j++) {
            const a = actors[keys[i]];
            const b = actors[keys[j]];
            let dxPx = ((b.x - a.x) / 100) * fw;
            let dyPx = ((b.y - a.y) / 100) * fh;
            let distPx = Math.hypot(dxPx, dyPx);
            if (distPx < minDistPx) {
              if (distPx < 0.1) {
                const angle = (i * 1.7 + j * 0.9) % (Math.PI * 2);
                dxPx = Math.cos(angle);
                dyPx = Math.sin(angle);
                distPx = 1;
              }
              const ux = dxPx / distPx;
              const uy = dyPx / distPx;
              const overlapPx = (minDistPx - distPx) * 0.52;
              const pushX = ((overlapPx * ux) / fw) * 100;
              const pushY = ((overlapPx * uy) / fh) * 100;
              const aFrozen =
                curThrow?.targetId === a.id && (curThrow.phase === 'shaking' || curThrow.phase === 'caught');
              const bFrozen =
                curThrow?.targetId === b.id && (curThrow.phase === 'shaking' || curThrow.phase === 'caught');
              if (!aFrozen) {
                a.x = Math.max(14, Math.min(86, a.x - pushX));
                a.y = Math.max(24, Math.min(70, a.y - pushY));
              }
              if (!bFrozen) {
                b.x = Math.max(14, Math.min(86, b.x + pushX));
                b.y = Math.max(24, Math.min(70, b.y + pushY));
              }
            }
          }
        }

        for (const id of keys) {
          const a = actors[id];
          const rootEl = actorElRefs.current[id];
          if (rootEl) {
            const px = (a.x / 100) * fw;
            const py = (a.y / 100) * fh;
            rootEl.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0) translate(-50%, -50%)`;
            rootEl.style.zIndex = String(15 + Math.round(a.y * 0.2));
          }
          const isHopping = a.hopUntil > ts;
          const wrapEl = spriteWrapRefs.current[id];
          if (wrapEl) {
            wrapEl.style.transform = `translate3d(0, ${isHopping ? -14 : 0}px, 0)`;
            wrapEl.dataset.flip = a.facingLeft ? '0' : '1';
          }
          const shadowEl = shadowElRefs.current[id];
          if (shadowEl) {
            shadowEl.style.transform = `translateX(-50%) scale(${isHopping ? 0.75 : 1})`;
            shadowEl.style.opacity = isHopping ? '0.6' : '1';
          }
          const ringEl = ringElRefs.current[id];
          if (ringEl) {
            const ringScale = 1 - a.ringPhase * 0.72;
            ringEl.style.transform = `scale(${ringScale.toFixed(3)})`;
            ringEl.style.borderColor =
              a.ringPhase >= 0.58
                ? '#fbbf24'
                : a.ringPhase >= 0.3
                  ? '#2dd4bf'
                  : 'rgba(255,255,255,0.75)';
          }
        }
      }
      rafId = window.requestAnimationFrame(step);
    };
    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [roamingCandidates.length, scoreSummary]);

  const performThrow = async (tapX: number, tapY: number, swipe?: SwipeResult) => {
    if (blocked || roamingCandidates.length === 0 || scoreSummary) return;
    const rect = fieldRef.current?.getBoundingClientRect();
    if (!rect) return;

    if (selectedItem === 'razz' && fieldState.berriesRemaining <= 0) {
      setNotice({ kind: 'error', text: '大赛蔓莓果已用完，请切换大赛球' });
      return;
    }
    if (selectedItem === 'ball' && fieldState.ballsRemaining <= 0) {
      setNotice({ kind: 'error', text: '大赛球已用完' });
      return;
    }

    let closestCand: CatchingContestData['candidates'][number] | null = null;
    let closestActor: RoamActor | null = null;
    let closestDistPx = Infinity;
    for (const cand of roamingCandidates) {
      const a = actorsRef.current[cand.id];
      if (!a) continue;
      const dxPx = ((a.x - tapX) / 100) * rect.width;
      const dyPx = ((a.y - tapY) / 100) * rect.height;
      const dPx = Math.hypot(dxPx, dyPx);
      if (dPx < closestDistPx) {
        closestDistPx = dPx;
        closestCand = cand;
        closestActor = a;
      }
    }

    const now = performance.now();

    if (selectedItem === 'razz') {
      const attracted = closestCand && closestDistPx <= 130 ? closestCand : roamingCandidates[0];
      const animId = beginAction();
      if (animId === null) return;
      setThrowAnim({
        id: animId,
        item: 'razz',
        spriteKey: 'razzberry',
        targetId: attracted?.id,
        toX: tapX,
        toY: tapY,
        launched: false,
        phase: 'berry',
        shakes: 0,
      });
      setBerrySpot({ x: tapX, y: tapY, until: now + 5200 });
      try {
        const data = await saveRoomStep<{
          run: RunState;
          result: 'calmed';
          fieldState: CatchingContestFieldState;
          logZh?: string;
        }>(
          'catching-contest-throw',
          {
            nodeId,
            candidateId: attracted?.id,
            item: 'razz',
            accuracy: 'nice',
            ...(swipe ? { swipe: toSwipeSummary(swipe) } : {}),
          },
          (value) => {
            const locked = value.run.catchingContestByNode?.[nodeId];
            return (
              !!locked &&
              value.run.activeNodeId === nodeId &&
              validContestFieldState(locked.fieldState, locked.data)
            );
          }
        );
        if (!isCurrent(animId)) return;
        onRunUpdated?.(data.run);
        setFieldState(data.fieldState);
        setSelectedItem('ball');
        scheduleTimer(
          animId,
          () => {
            battleAudio.playHeal();
            finishAction(animId, { kind: 'message', text: data.logZh ?? '蔓莓果吸引成功！' });
          },
          420
        );
      } catch (err) {
        if (!isCurrent(animId)) return;
        setBerrySpot(null);
        finishAction(animId, {
          kind: 'error',
          text: err instanceof Error ? err.message : '投喂失败，请重试',
        });
      }
      return;
    }

    // Empty grass protection: never waste a limited contest ball when far from all mons
    if (!closestCand || !closestActor || closestDistPx > 48) {
      setNotice({
        kind: 'message',
        text: swipe ? '未命中，球已收回' : '请点击宝可梦投球',
      });
      return;
    }

    let accuracy: 'miss' | 'nice' | 'great' | 'excellent' = 'miss';
    let targetId: string | undefined;

    const isHopping = closestActor.hopUntil > now;
    if (isHopping) {
      accuracy = 'miss';
    } else {
      targetId = closestCand.id;
      const ringTightness = closestActor.ringPhase;
      if (closestDistPx <= 22 && ringTightness >= 0.58) {
        accuracy = 'excellent';
      } else if (closestDistPx <= 34 && ringTightness >= 0.3) {
        accuracy = 'great';
      } else {
        accuracy = 'nice';
      }
      if (!swipe && (accuracy === 'great' || accuracy === 'excellent')) {
        accuracy = 'nice';
      }
    }

    const landX = targetId && closestActor ? closestActor.x : tapX;
    const landY = targetId && closestActor ? closestActor.y : tapY;

    const animId = beginAction();
    if (animId === null) return;
    triggerHaptic(12);
    setThrowAnim({
      id: animId,
      item: 'ball',
      spriteKey: 'ultra-ball',
      targetId,
      toX: landX,
      toY: landY,
      launched: false,
      phase: 'flying',
      shakes: 0,
      ratingLabel: accuracy === 'miss' ? '被跳开躲掉了！' : '命中！',
      ratingTone: 'slate',
    });

    try {
      const data = await saveRoomStep<ThrowReceipt & {
        run: RunState;
        result: 'caught' | 'broke_free' | 'fled' | 'miss';
        shakes: number;
        fieldState: CatchingContestFieldState;
        settledResult?: ContestScore;
        logZh?: string;
      }>(
        'catching-contest-throw',
        {
          nodeId,
          ...(targetId ? { candidateId: targetId } : {}),
          item: 'ball',
          accuracy,
          ...(swipe ? { swipe: toSwipeSummary(swipe), curve: swipe.curve } : {}),
        },
        (value) => {
          const locked = value.run.catchingContestByNode?.[nodeId];
          return (
            !!locked &&
            value.run.activeNodeId === nodeId &&
            validContest(locked.data, locked.settledResult, value.run, nodeId) &&
            validContestFieldState(locked.fieldState, locked.data)
          );
        }
      );

      if (!isCurrent(animId)) return;
      onRunUpdated?.(data.run);
      setFieldState(data.fieldState);

      if (data.result === 'miss') {
        scheduleTimer(
          animId,
          () => {
            setThrowAnim((cur) => (cur?.id === animId ? { ...cur, phase: 'missed' } : cur));
          },
          280
        );
        scheduleTimer(
          animId,
          () => {
            finishAction(animId, { kind: 'error', text: data.logZh || '球滚偏了！' });
            if (data.settledResult) setScoreSummary(data.settledResult);
          },
          720
        );
        return;
      }

      const rating = resolvedThrowRating(data);
      const resultText = data.logZh || (data.result === 'caught' ? '收服成功！' : '挣脱了！');
      const noticeText = rating ? `${rating.ratingLabel} · ${resultText}` : resultText;
      if (data.settledResult) setFinalRating(rating?.ratingLabel);
      const shakeStart = 300;
      const shakeEnd = data.result === 'caught' ? 1150 : 880;
      scheduleTimer(
        animId,
        () => {
          battleAudio.playBallShake();
          setThrowAnim((cur) =>
            cur?.id === animId
              ? {
                  ...cur,
                  ...rating,
                  phase: 'shaking',
                  shakes: data.shakes,
                  shakePeriodMs: (shakeEnd - shakeStart) / Math.max(1, data.shakes),
                }
              : cur
          );
        },
        shakeStart
      );

      scheduleTimer(
        animId,
        () => {
          if (data.result === 'caught') {
            battleAudio.playCaptureSuccess();
            triggerHaptic([18, 30, 26]);
            setThrowAnim((cur) => (cur?.id === animId ? { ...cur, phase: 'caught' } : cur));
            scheduleTimer(
              animId,
              () => {
                finishAction(animId, { kind: 'caught', text: noticeText });
                if (data.settledResult) setScoreSummary(data.settledResult);
              },
              550
            );
          } else {
            finishAction(animId, {
              kind: data.result === 'fled' ? 'error' : 'message',
              text: noticeText,
            });
            if (data.settledResult) {
              setScoreSummary(data.settledResult);
            }
          }
        },
        shakeEnd
      );
    } catch (err) {
      if (!isCurrent(animId)) return;
      finishAction(animId, {
        kind: 'error',
        text: err instanceof Error ? err.message : '投球同步失败，请重试',
      });
    }
  };

  const handleFieldClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    const rect = fieldRef.current?.getBoundingClientRect();
    if (!rect) return;
    const tapX = ((e.clientX - rect.left) / rect.width) * 100;
    const tapY = ((e.clientY - rect.top) / rect.height) * 100;
    if (uiPrefs.safariTapThrow) {
      void performThrow(tapX, tapY);
      return;
    }
    let nearest: string | null = null;
    let best = 54;
    for (const cand of roamingCandidates) {
      const a = actorsRef.current[cand.id];
      if (!a) continue;
      const d = Math.hypot(((a.x - tapX) / 100) * rect.width, ((a.y - tapY) / 100) * rect.height);
      if (d < best) {
        best = d;
        nearest = cand.id;
      }
    }
    setFocusedId((prev) => (nearest && prev === nearest ? null : nearest));
  };

  const biome = resolveBattleBiome('CATCHING_CONTEST', 'WILD', contestData.themeType, run.stage, run.seed);

  // Judge Settlement Screen
  if (scoreSummary) {
    const { pendingBattle: pending, awardApplied } = scoreSummary;
    const breakdown = contestBreakdown(contestData, scoreSummary, !!run.patchMode);
    const choice = pending?.choice;
    const target = choice?.kind === 'replace' ? run.party.find((mon) => mon.uid === choice.uid) : undefined;
    const destination = target
      ? progressUi.contestReplace(getSpeciesZh(target.speciesId, target.name))
      : choice?.kind === 'join'
        ? progressUi.contestJoin
        : choice?.kind === 'safari'
          ? progressUi.contestSafari
          : choice?.kind === 'restricted'
            ? progressUi.contestRestricted
            : '';

    const needsPartyChoice =
      scoreSummary.outcome === 'CAUGHT' && !awardApplied && !pending && Boolean(scoreSummary.caughtMon);
    const livingPartyCount = run.party.filter((m) => m.currentHp > 0).length;

    const collect = (explicitChoice?: ContestChoice) =>
      onFinishContest({
        outcome: scoreSummary.outcome,
        party: run.party,
        bag: run.bag,
        moneyDelta: 0,
        caughtMon: scoreSummary.caughtMon ?? null,
        contestCapturedMon: scoreSummary.caughtMon ?? null,
        wildSpeciesId: scoreSummary.speciesId,
        contestWonPrize: scoreSummary.wonPrize,
        contestRunId: run.id,
        contestAction: awardApplied ? 'continue' : pending ? 'claim' : 'legacy',
        ...(explicitChoice ? { contestChoice: explicitChoice } : {}),
      });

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
          >
            <div className="relative z-20 flex items-center justify-between gap-2 px-2.5 pt-2">
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="inline-flex h-6 shrink-0 items-center gap-1 rounded-md border border-emerald-400/45 bg-slate-950/75 px-2 text-[10.5px] font-black text-emerald-200 shadow">
                  <Compass className="h-3 w-3" />
                  捕捉大赛
                </span>
                <TypeBadge type={contestData.themeType} size="xs" />
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <RunCharmsCursesTrigger
                  activeCharms={run.activeCharms}
                  activeCurses={run.activeCurses}
                  variant="overlay"
                />
                {onOpenPrep && (
                  <PrepTriggerButton variant="overlay" badgeCount={prepBadgeCount} onClick={onOpenPrep} />
                )}
              </div>
            </div>

            <div className="relative z-10 flex flex-1 flex-col items-center justify-center gap-1 pb-2 text-center">
              {scoreSummary.outcome === 'CAUGHT' && scoreSummary.caughtMon ? (
                <PokemonSprite
                  speciesId={scoreSummary.caughtMon.speciesId}
                  dexNum={scoreSummary.caughtMon.dexNum}
                  shiny={scoreSummary.caughtMon.shiny}
                  variant="sky-gen9"
                  className="animate-sprite-idle h-24 w-24 object-contain drop-shadow-[0_8px_14px_rgba(0,0,0,0.65)]"
                />
              ) : (
                <Award
                  className={`h-14 w-14 drop-shadow-[0_6px_12px_rgba(0,0,0,0.65)] ${
                    scoreSummary.wonPrize ? 'text-[#fbbf24]' : 'text-slate-300'
                  }`}
                />
              )}
              <span className="rounded-full border border-white/25 bg-slate-950/85 px-3 py-0.5 text-xs font-black text-white shadow">
                {scoreSummary.wonPrize ? '大赛冠军！' : '未达夺冠线'} ·{' '}
                {scoreSummary.outcome === 'CAUGHT' ? scoreSummary.monName : '未收服'}
              </span>
            </div>
          </TacticalStageFrame>
        }
        infoPanel={
          <TacticalInfoCard
            header={
              <div className="flex items-center justify-between border-b border-[var(--ui-border)] bg-[var(--ui-surface-inset)] px-3 py-1.5 text-[11px] font-bold">
                <span className="text-[var(--ui-text)]">评委终审</span>
                {finalRating && <span className="text-[var(--ui-text)]">{finalRating}</span>}
                {contestData.scoringStatZh && (
                  <span className="rounded-full bg-[color:var(--skin-accent)]/15 px-1.5 py-0.5 text-[10px] font-black text-[color:var(--skin-accent-ink)]">
                    {contestData.scoringStatZh}权重
                  </span>
                )}
              </div>
            }
          >
            <div
              className={`${TACTICAL_INFO_BODY_CLASS} flex items-center px-3 text-xs font-black text-[color:var(--skin-accent-strong)]`}
            >
              {awardApplied
                ? progressUi.prizeComplete
                : scoreSummary.wonPrize
                  ? `${scoreSummary.prizeItemNameZh ?? '精选携带物'} ×1 · +₽${scoreSummary.rewardMoney.toLocaleString()}`
                  : scoreSummary.rewardMoney > 0
                    ? `参与纪念奖 +₽${scoreSummary.rewardMoney.toLocaleString()}`
                    : '本次未获名次奖励'}
            </div>
          </TacticalInfoCard>
        }
        console={
          <TacticalActionConsole>
            <div className="flex h-full flex-col justify-between gap-2.5">
              <div className="wf-panel grid grid-cols-2 divide-x divide-[var(--wf-border-card)] py-3 text-center">
                <div>
                  <div className="text-[11px] font-bold text-[var(--wf-ink-muted)]">参赛得分</div>
                  <div className="font-pixel-num mt-0.5 text-xl font-black text-[#c2410c] dark:text-[#fbbf24]">
                    {scoreSummary.totalScore}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-bold text-[var(--wf-ink-muted)]">夺冠线</div>
                  <div className="font-pixel-num mt-0.5 text-xl font-black text-[color:var(--skin-accent-strong)]">
                    {contestData.targetScore}
                  </div>
                </div>
              </div>

              {breakdown && (
                <details className="wf-panel px-3 text-xs font-bold text-[var(--wf-ink)]">
                  <summary className="cursor-pointer py-3 text-[color:var(--skin-accent-strong)]">评分明细</summary>
                  <dl className="space-y-1.5 pb-2">
                    {breakdown.rows.map(row => (
                      <div key={row.label} className="flex items-center justify-between gap-2">
                        <dt>{row.label}</dt>
                        <dd className="font-pixel-num">+{row.value}</dd>
                      </div>
                    ))}
                  </dl>
                  {breakdown.rounded && <p className="pb-2">总分按合计四舍五入。</p>}
                  {breakdown.withoutTheme !== null && (
                    <p className="pb-2 text-[var(--wf-ink-muted)]">不计主题加分为 {breakdown.withoutTheme} 分。</p>
                  )}
                </details>
              )}
              {!awardApplied && !claimRejected && scoreSummary.caughtMon && (
                <SafariCapacityWarning profile={profile} legendary={isLegendaryOrMythicalSpecies(scoreSummary.caughtMon.speciesId)} />
              )}
              {!awardApplied && !needsPartyChoice && (
                <p role="status" className="text-center text-xs font-bold leading-snug text-[var(--wf-ink-muted)]">
                  {pending ? progressUi.prizePending : progressUi.prizeLegacy}
                  {destination && <span className="block">{destination}</span>}
                </p>
              )}

              {!claimRejected &&
                (needsPartyChoice ? (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={busyNodeAction}
                      onClick={() => void collect({ kind: 'safari' })}
                      className="wf-btn wf-btn-slate h-11 flex-1 text-xs disabled:opacity-50"
                    >
                      放归原野领奖
                    </button>
                    <button
                      type="button"
                      disabled={busyNodeAction}
                      onClick={() => setReplaceModalOpen(true)}
                      className="wf-btn wf-btn-emerald h-11 flex-[1.3] text-xs disabled:opacity-50"
                    >
                      替换队友领奖
                    </button>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={busyNodeAction}
                      onClick={onReturnToMap}
                      className="wf-btn wf-btn-slate h-11 flex-1 text-sm"
                    >
                      {progressUi.returnToMap}
                    </button>
                    <button
                      type="button"
                      disabled={busyNodeAction}
                      onClick={() => void collect()}
                      className="wf-btn wf-btn-emerald h-11 flex-[1.5] text-sm disabled:opacity-50"
                    >
                      {busyNodeAction ? '结算中…' : awardApplied ? progressUi.continueRun : '领取奖励 →'}
                    </button>
                  </div>
                ))}
            </div>
          </TacticalActionConsole>
        }
        overlay={
          replaceModalOpen && scoreSummary.caughtMon ? (
            <WfModal
              variant="sheet"
              title="选择替换队友"
              onClose={() => setReplaceModalOpen(false)}
              panelClassName="max-w-[410px] md:!rounded-2xl"
            >
              <p className="mb-2 text-[10.5px] font-bold text-[var(--wf-ink-muted)]">被替换队友携带物退还背包</p>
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
                      costumeId={m.uniqueMeta?.exoticTemplateId}
                      level={m.level}
                      hp={m.currentHp}
                      maxHp={m.maxHp}
                      item={m.item}
                      status={m.status}
                      fainted={m.currentHp <= 0}
                      disabled={busyNodeAction || isSoleLiving}
                      onClick={() => {
                        if (isSoleLiving) return;
                        setReplaceModalOpen(false);
                        void collect({ kind: 'replace', uid: m.uid });
                      }}
                      badge={
                        isSoleLiving ? (
                          <span className="font-sans text-[10px] font-bold text-[var(--wf-ink-muted)]">仅存存活</span>
                        ) : (
                          <span className="font-sans text-[10px] font-bold text-[color:var(--skin-accent-strong)]">
                            替换
                          </span>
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

  const nowTs = performance.now();
  const focusedCand = focusedId ? roamingCandidates.find((c) => c.id === focusedId) ?? null : null;
  const activeSpriteKey = selectedItem === 'razz' ? 'razzberry' : 'ultra-ball';

  return (
    <div className="flex h-full flex-col gap-2 px-2.5 pb-2.5 pt-2 text-[var(--wf-ink)]">
      {/* 1. Compact Single-Line Contest Header (No spoilers, no subtitles) */}
      <div className="wf-panel flex items-center justify-between gap-1.5 px-2.5 py-2">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <span className="inline-flex h-6 shrink-0 items-center gap-1 rounded-md bg-[color:var(--skin-accent)]/15 px-2 text-[11px] font-black text-[color:var(--skin-accent-ink)]">
            <Compass className="h-3 w-3" />
            捕捉大赛
          </span>
          <TypeBadge type={contestData.themeType} size="xs" />
          {contestData.scoringStatZh && (
            <span className="rounded-full bg-[var(--wf-seg-bg)] px-2 py-0.5 text-[10px] font-black text-[var(--wf-ink)]">
              {contestData.scoringStatZh}权重
            </span>
          )}
          <span className="font-pixel-num text-[10.5px] font-black text-[#c2410c] dark:text-[#fbbf24]">
            夺冠线 {contestData.targetScore}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <RunCharmsCursesTrigger
            activeCharms={run.activeCharms}
            activeCurses={run.activeCurses}
            variant="bar"
          />
          {onOpenPrep && (
            <PrepTriggerButton variant="bar" badgeCount={prepBadgeCount} onClick={onOpenPrep} />
          )}
        </div>
      </div>

      {/* 2. Unified Safari Overworld Catching Field */}
      <div
        ref={fieldRef}
        onClick={handleFieldClick}
        onPointerDown={(e) => {
          if ((e.target as Element | null)?.closest('button')) return;
          if (uiPrefs.safariTapThrow || blocked || roamingCandidates.length === 0) return;
          const el = fieldRef.current;
          if (!el) return;
          const rect = el.getBoundingClientRect();
          swipeSamplesRef.current = [{ x: e.clientX - rect.left, y: e.clientY - rect.top, t: e.timeStamp }];
          try {
            el.setPointerCapture?.(e.pointerId);
          } catch {
            // Pointer capture optional
          }
        }}
        onPointerMove={(e) => {
          const el = fieldRef.current;
          if (!el) return;
          const rect = el.getBoundingClientRect();
          const px = e.clientX - rect.left;
          const py = e.clientY - rect.top;
          const samples = swipeSamplesRef.current;
          let aimX = px;
          let aimY = py;
          let activeSling: SlingshotState | null = null;
          if (samples) {
            samples.push({ x: px, y: py, t: e.timeStamp });
            if (samples.length > 80) samples.splice(1, samples.length - 80);
            const sling = evaluateSlingshot(samples, rect.width, rect.height);
            if (sling.active) {
              activeSling = sling;
              aimX = sling.landX;
              aimY = sling.landY;
            } else {
              cancelAnimationFrame(swipeRafRef.current);
              swipeRafRef.current = requestAnimationFrame(() => setSlingshotGuide(null));
            }
          }
          let nearest: string | null = null;
          let bestDist = activeSling ? (selectedItem === 'razz' ? 125 : 48) : 54;
          for (const cand of roamingCandidates) {
            const a = actorsRef.current[cand.id];
            if (!a) continue;
            const ax = (a.x / 100) * rect.width;
            const ay = (a.y / 100) * rect.height;
            const d = Math.hypot(aimX - ax, aimY - ay);
            if (d < bestDist) {
              bestDist = d;
              nearest = cand.id;
            }
          }
          if (activeSling) {
            const guide = { ...activeSling, inRange: Boolean(nearest) };
            setNotice((cur) => (cur ? null : cur));
            cancelAnimationFrame(swipeRafRef.current);
            swipeRafRef.current = requestAnimationFrame(() => setSlingshotGuide(guide));
          }
          if (activeSling || e.pointerType === 'mouse') {
            setFocusedId((prev) => (prev === nearest ? prev : nearest));
          }
        }}
        onPointerUp={(e) => {
          const samples = swipeSamplesRef.current;
          swipeSamplesRef.current = null;
          cancelAnimationFrame(swipeRafRef.current);
          setSlingshotGuide(null);
          if (!samples) return;
          const el = fieldRef.current;
          if (!el) return;
          const rect = el.getBoundingClientRect();
          samples.push({ x: e.clientX - rect.left, y: e.clientY - rect.top, t: e.timeStamp });
          const moved = samples.length >= 2
            ? Math.hypot(samples.at(-1)!.x - samples[0].x, samples.at(-1)!.y - samples[0].y)
            : 0;
          if (moved > 8) {
            suppressClickRef.current = true;
          }
          const sling = evaluateSlingshot(samples, rect.width, rect.height);
          if (sling.cancelled) return;
          void performThrow((sling.landX / rect.width) * 100, (sling.landY / rect.height) * 100, sling.swipe);
        }}
        onPointerCancel={() => {
          swipeSamplesRef.current = null;
          cancelAnimationFrame(swipeRafRef.current);
          setSlingshotGuide(null);
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === 'mouse' && !swipeSamplesRef.current) setFocusedId(null);
        }}
        className="wf-panel wf-safari-grass theme-keep-dark relative min-h-[260px] flex-1 touch-none cursor-crosshair select-none overflow-hidden border-2 !border-[color:var(--skin-accent)]/60"
      >
        {/* Pixel Terrain Texture Backdrop */}
        <img
          src={withBase('/town-buildings/safari_zone.png')}
          alt=""
          draggable={false}
          className="pixelated pointer-events-none absolute inset-0 h-full w-full object-cover opacity-45"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-emerald-950/10 via-transparent to-emerald-950/45" />

        {/* Top Field Status Pills */}
        <div className="pointer-events-none absolute inset-x-2.5 top-2 z-10 flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5">
            <span className="font-pixel-num wf-keep-white rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-black text-white">
              大赛球 {fieldState.ballsRemaining}/{contestData.contestBalls}
            </span>
            <span className="font-pixel-num wf-keep-white rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-black text-emerald-200">
              在场 {roamingCandidates.length}/{contestData.candidates.length}
            </span>
          </div>
          {focusedCand && (
            <div className="wf-keep-white flex items-center gap-1 rounded-full bg-slate-950/80 px-2 py-0.5 text-[10px] font-black text-white shadow">
              {focusedCand.mon.shiny && <ShinyIcon className="h-3 w-3 shrink-0" pulse />}
              <span>{getSpeciesZh(focusedCand.mon.speciesId, focusedCand.mon.name)}</span>
              <span className="font-pixel-num text-amber-300">Lv.{focusedCand.mon.level}</span>
              <span className="flex items-center gap-0.5">
                {focusedCand.types.map((t) => (
                  <TypeBadge key={t} type={t} size="xs" iconOnly />
                ))}
              </span>
            </div>
          )}
        </div>

        {/* Overlay Status Toast */}
        {notice && !blocked && (
          <div
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            className={`absolute inset-x-2.5 bottom-2.5 z-40 flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-[11px] font-black shadow-lg backdrop-blur-sm ${
              notice.kind === 'caught'
                ? 'bg-amber-950/88 text-amber-200 ring-1 ring-amber-400/50'
                : notice.kind === 'error'
                  ? 'bg-rose-950/88 text-rose-200 ring-1 ring-rose-400/50'
                  : 'bg-slate-900/85 text-teal-200 ring-1 ring-teal-400/45'
            }`}
          >
            <span className="min-w-0 flex-1 leading-snug">{notice.text}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label="关闭提示"
              className="shrink-0 rounded px-1 opacity-75 hover:opacity-100"
            >
              ×
            </button>
          </div>
        )}

        {/* Thrown Berry Marker */}
        {berrySpot && berrySpot.until > nowTs && (
          <div
            className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-1/2 animate-bounce"
            style={{ left: `${berrySpot.x}%`, top: `${berrySpot.y}%` }}
          >
            <ItemSprite itemKey="razzberry" className="h-6 w-6 drop-shadow" />
          </div>
        )}

        {/* Roaming Contest Candidates (Zero Spoiler Badges) */}
        {roamingCandidates.map((cand) => {
          const actor = actorsRef.current[cand.id];
          if (!actor) return null;
          const isHopping = actor.hopUntil > nowTs;
          const isCalmed = calmedSet.has(cand.id);
          const alert = alertById[cand.id] ?? 0;
          const isBeingCaptured =
            throwAnim?.targetId === cand.id &&
            (throwAnim.phase === 'shaking' || throwAnim.phase === 'caught');
          const { w: fw, h: fh } = fieldSizeRef.current;
          const initPx = ((actor.x / 100) * fw).toFixed(1);
          const initPy = ((actor.y / 100) * fh).toFixed(1);
          const ringScale = 1 - actor.ringPhase * 0.72;
          const ringBorderHex =
            actor.ringPhase >= 0.58
              ? '#fbbf24'
              : actor.ringPhase >= 0.3
                ? '#2dd4bf'
                : 'rgba(255,255,255,0.75)';

          return (
            <div
              key={cand.id}
              ref={(node) => {
                actorElRefs.current[cand.id] = node;
              }}
              className="pointer-events-none absolute left-0 top-0 z-20 transition-opacity duration-200 will-change-transform"
              style={{
                transform: `translate3d(${initPx}px, ${initPy}px, 0) translate(-50%, -50%)`,
                opacity: isBeingCaptured ? 0 : 1,
              }}
            >
              {/* Ground Shadow */}
              <div
                ref={(node) => {
                  shadowElRefs.current[cand.id] = node;
                }}
                className="mx-auto h-2.5 w-10 rounded-full bg-black/35 blur-[1px]"
                style={{
                  position: 'absolute',
                  bottom: '2px',
                  left: '50%',
                  transform: `translateX(-50%) scale(${isHopping ? 0.75 : 1})`,
                  opacity: isHopping ? 0.6 : 1,
                }}
              />

              {/* Shrinking Timing Target Ring */}
              {selectedItem === 'ball' && (
                <div className="pointer-events-none absolute left-1/2 top-1/2 h-14 w-14 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/35">
                  <div
                    ref={(node) => {
                      ringElRefs.current[cand.id] = node;
                    }}
                    className="h-full w-full rounded-full border-2 will-change-transform"
                    style={{
                      borderColor: ringBorderHex,
                      transform: `scale(${ringScale.toFixed(3)})`,
                    }}
                  />
                </div>
              )}

              {/* Status Floating Indicators (Shiny / Calmed / Alert only — NO score/tier spoilers) */}
              <div className="absolute -top-3.5 left-1/2 flex -translate-x-1/2 items-center gap-0.5 whitespace-nowrap">
                {cand.mon.shiny && <ShinyIcon className="h-3.5 w-3.5" pulse />}
                {isCalmed && (
                  <Heart className="h-3 w-3 fill-pink-300 text-pink-300 drop-shadow" aria-label="已安抚" />
                )}
                {alert > 0 && !isCalmed && (
                  <span className="rounded bg-rose-600/90 px-1 text-[8.5px] font-black text-white">!</span>
                )}
              </div>

              <div
                ref={(node) => {
                  spriteWrapRefs.current[cand.id] = node;
                }}
                data-flip={actor.facingLeft ? '0' : '1'}
                className="will-change-transform [&[data-flip='1']>img]:-scale-x-100"
                style={{
                  transform: `translate3d(0, ${isHopping ? -14 : 0}px, 0)`,
                }}
              >
                <PokemonSprite
                  speciesId={cand.mon.speciesId}
                  dexNum={cand.mon.dexNum}
                  shiny={cand.mon.shiny}
                  variant="gen5"
                  className="h-14 w-14 drop-shadow-[0_3px_4px_rgba(0,0,0,0.45)]"
                />
              </div>
            </div>
          );
        })}

        {/* Thrown Pokéball / Berry Animation */}
        {throwAnim?.ratingLabel && <ContestThrowRating key={throwAnim.id} anim={throwAnim} />}
        {throwAnim && (
          <div
            className="pointer-events-none absolute z-30 h-9 w-9 transition-[left,top,transform] duration-300 ease-out"
            style={{
              left: `${throwAnim.launched ? throwAnim.toX : 50}%`,
              top: `${throwAnim.launched ? throwAnim.toY : 92}%`,
              transform: `translate(-50%, -50%) scale(${throwAnim.launched ? 1 : 1.35})`,
            }}
          >
            <div
              style={
                throwAnim.phase === 'shaking'
                  ? {
                      animationDuration: `${throwAnim.shakePeriodMs}ms`,
                      animationIterationCount: throwAnim.shakes,
                    }
                  : undefined
              }
              className={`mx-auto flex h-9 w-9 items-center justify-center ${
                throwAnim.phase === 'shaking'
                  ? 'animate-bounce'
                  : throwAnim.phase === 'caught'
                    ? 'scale-110'
                    : throwAnim.phase === 'missed'
                      ? 'opacity-45'
                      : 'scale-125'
              }`}
            >
              <ItemSprite
                itemKey={throwAnim.spriteKey}
                className="h-8 w-8 drop-shadow-[0_3px_5px_rgba(0,0,0,0.5)]"
              />
            </div>
            {throwAnim.phase === 'caught' && (
              <div className="absolute inset-x-0 top-full mt-0.5 flex items-center justify-center gap-0.5 text-[#fde047]">
                <Sparkles className="h-4 w-4 animate-ping" />
              </div>
            )}
          </div>
        )}

        {/* Live Slingshot Elastic Bands + True Parabolic Trajectory */}
        {slingshotGuide && (
          <>
            <svg
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-30 h-full w-full overflow-visible"
            >
              <line
                x1={slingshotGuide.anchorX - 18}
                y1={slingshotGuide.anchorY - 2}
                x2={slingshotGuide.pouchX}
                y2={slingshotGuide.pouchY}
                stroke={slingshotGuide.curve ? '#fbbf24' : 'rgba(255,255,255,0.75)'}
                strokeWidth={3}
                strokeLinecap="round"
              />
              <line
                x1={slingshotGuide.anchorX + 18}
                y1={slingshotGuide.anchorY - 2}
                x2={slingshotGuide.pouchX}
                y2={slingshotGuide.pouchY}
                stroke={slingshotGuide.curve ? '#fbbf24' : 'rgba(255,255,255,0.75)'}
                strokeWidth={3}
                strokeLinecap="round"
              />
              <circle cx={slingshotGuide.anchorX - 18} cy={slingshotGuide.anchorY - 2} r={3.5} fill="#e2e8f0" />
              <circle cx={slingshotGuide.anchorX + 18} cy={slingshotGuide.anchorY - 2} r={3.5} fill="#e2e8f0" />
              <path
                d={`M ${slingshotGuide.anchorX} ${slingshotGuide.anchorY} Q ${slingshotGuide.controlX} ${slingshotGuide.controlY} ${slingshotGuide.landX} ${slingshotGuide.landY}`}
                fill="none"
                stroke={slingshotGuide.curve ? '#fde047' : slingshotGuide.inRange ? '#5eead4' : 'rgba(255,255,255,0.85)'}
                strokeWidth={2.6}
                strokeDasharray="6 6"
                strokeLinecap="round"
              />
              <circle
                cx={slingshotGuide.landX}
                cy={slingshotGuide.landY}
                r={slingshotGuide.inRange ? 17 : 13}
                fill={slingshotGuide.inRange ? 'rgba(251,191,36,0.22)' : 'rgba(255,255,255,0.14)'}
                stroke={slingshotGuide.inRange ? '#fbbf24' : 'rgba(255,255,255,0.85)'}
                strokeWidth={slingshotGuide.inRange ? 2.5 : 1.8}
              />
              <circle
                cx={slingshotGuide.landX}
                cy={slingshotGuide.landY}
                r={3}
                fill={slingshotGuide.inRange ? '#fde047' : '#ffffff'}
              />
            </svg>
            <div
              className="pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-1/2"
              style={{ left: `${slingshotGuide.pouchX}px`, top: `${slingshotGuide.pouchY}px` }}
            >
              {slingshotGuide.curve && (
                <div className="wf-keep-white absolute bottom-full left-1/2 mb-1 -translate-x-1/2 whitespace-nowrap rounded-full bg-amber-500/95 px-1.5 py-0.5 text-center text-[9px] font-black text-white shadow">
                  弧线 ×1.1
                </div>
              )}
              <div
                className={`flex items-center justify-center rounded-full p-1 shadow-md ${
                  slingshotGuide.curve
                    ? 'bg-amber-400/30 ring-2 ring-amber-300'
                    : 'bg-black/55 ring-1 ring-white/50'
                }`}
              >
                <ItemSprite
                  itemKey={activeSpriteKey}
                  className={`h-6 w-6 ${slingshotGuide.curve ? 'animate-spin' : ''}`}
                />
              </div>
            </div>
          </>
        )}

        {/* Bottom-Center Slingshot Cradle (idle state) */}
        {!notice && !uiPrefs.safariTapThrow && roamingCandidates.length > 0 && !slingshotGuide && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex h-[24%] flex-col items-center justify-end gap-1 bg-gradient-to-t from-black/35 to-transparent pb-2">
            <span className="anim-ball-float wf-keep-white text-[11px] font-black text-white/90 drop-shadow">
              ↓ 按住向后拉弓，松手抛球
            </span>
            <div className="flex items-center justify-center rounded-full bg-black/60 p-1.5 ring-1 ring-white/30">
              <ItemSprite itemKey={activeSpriteKey} className="h-5 w-5" />
            </div>
          </div>
        )}
      </div>

      {/* 3. Compact Candidate Roster Strip (Name + Types only, ZERO score/tier spoilers) + Tool Bar */}
      <div className="wf-panel flex flex-col gap-2 p-2">
        <div className="grid grid-cols-3 gap-1">
          {contestData.candidates.map((cand) => {
            const fled = fieldState.fledCandidateIds.includes(cand.id);
            const focused = focusedId === cand.id;
            return (
              <button
                key={cand.id}
                type="button"
                disabled={fled}
                onClick={() => setFocusedId(focused ? null : cand.id)}
                className={`flex items-center gap-1 rounded-lg px-1.5 py-1 text-left transition ${
                  fled
                    ? 'bg-[var(--wf-seg-bg)] opacity-45 grayscale'
                    : focused
                      ? 'bg-[color:var(--skin-accent)]/15 ring-1 ring-[color:var(--skin-accent)]'
                      : 'bg-[var(--wf-seg-bg)]'
                }`}
              >
                <PokemonSprite
                  speciesId={cand.mon.speciesId}
                  dexNum={cand.mon.dexNum}
                  shiny={cand.mon.shiny}
                  variant="gen5"
                  className="h-7 w-7 shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-0.5 truncate text-[10px] font-black text-[var(--wf-ink)]">
                    {cand.mon.shiny && <ShinyIcon className="h-2.5 w-2.5 shrink-0" pulse />}
                    <span className="truncate">{getSpeciesZh(cand.mon.speciesId, cand.mon.name)}</span>
                  </div>
                  <div className="mt-0.5 flex items-center gap-0.5">
                    {fled ? (
                      <span className="text-[9px] font-bold text-[#e11d48]">已遁走</span>
                    ) : (
                      cand.types.map((t) => <TypeBadge key={t} type={t} size="xs" iconOnly />)
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-3 gap-1.5 border-t border-[var(--wf-border-card)] pt-2">
          <button
            type="button"
            disabled={blocked}
            onClick={() => setSelectedItem('ball')}
            className={`flex h-10 items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-black transition ${
              selectedItem === 'ball'
                ? 'bg-[color:var(--skin-accent)]/18 text-[var(--wf-ink)] ring-2 ring-[color:var(--skin-accent)]'
                : 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)]'
            }`}
          >
            <ItemSprite itemKey="ultra-ball" className="h-5 w-5 shrink-0" />
            <span>大赛球</span>
            <span className="font-pixel-num text-[color:var(--skin-accent-ink)]">×{fieldState.ballsRemaining}</span>
          </button>

          <button
            type="button"
            disabled={blocked || fieldState.berriesRemaining <= 0}
            onClick={() => setSelectedItem('razz')}
            className={`flex h-10 items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-black transition disabled:opacity-45 ${
              selectedItem === 'razz'
                ? 'bg-[#ff9421]/18 text-[var(--wf-ink)] ring-2 ring-[#ff9421]'
                : 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)]'
            }`}
          >
            <ItemSprite itemKey="razzberry" className="h-5 w-5 shrink-0" />
            <span>蔓莓果</span>
            <span className="font-pixel-num text-[#c2410c] dark:text-[#fbbf24]">×{fieldState.berriesRemaining}</span>
          </button>

          <button
            type="button"
            disabled={blocked}
            onClick={() => {
              if (!confirmLeave) {
                setConfirmLeave(true);
                return;
              }
              setConfirmLeave(false);
              void onFinishContest({
                outcome: 'EVENT_DONE',
                party: run.party,
                bag: run.bag,
                moneyDelta: 0,
              });
            }}
            className={`wf-btn h-10 !rounded-xl text-xs disabled:opacity-50 ${
              confirmLeave ? 'wf-btn-danger' : 'wf-btn-slate'
            }`}
          >
            {confirmLeave ? '确认放弃' : '离开'}
          </button>
        </div>
      </div>
    </div>
  );
}
