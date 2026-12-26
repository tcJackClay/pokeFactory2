import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { getAbilityZh, getNatureZh, getSpeciesZh } from '@rogue/assets/client';
import { getEffectiveDexAbilities } from '@rogue/battle-adapter/dex';
import {
  getHubUpgradeById,
  getSafariMaxRoamers,
  getSafariRoamingEntries,
  getSafariNormalPoolLimit,
  getTownDistrictById,
  hasHubUpgrade,
  hasSafariRadar,
  isTownDistrictUnlocked,
  SAFARI_LEGEND_POOL_LIMIT,
  SAFARI_REFRESH_COST,
  SAFARI_SHOP_CATALOG,
} from '@rogue/core';
import type {
  PlayerProfile,
  SafariShopItemKind,
  SafariWildPoolEntry,
  SafariZoneArea,
} from '@rogue/shared';
import { ClipboardList, Compass, Heart, Lock, RefreshCw, Sparkles } from 'lucide-react';
import { ItemSprite } from '../components/ItemSprite';
import { PokemonSprite } from '../components/PokemonSprite';
import { ShinyIcon } from '../components/ShinyIcon';
import { ExoticTraitTag, UniqueBadge } from '../components/UniqueBadge';
import { WfEmptyState, WfModal } from '../components/WfUi';
import { SafariCapacityWarning } from '../components/SafariDeparture';
import { withBase, apiFetch } from '../utils/basePath';
import { actions } from '../utils/actionClient';
import { battleAudio } from '../utils/battleAudio';
import { masterBallDecision, SafariInteraction, safariFieldView, safariRatingPosition, type SafariNotice } from '../utils/safariInteraction';
import { countBestIvs, getIvTotal } from '../utils/pokemonStats';
import { uiPrefs } from '../utils/uiPrefs';
import {
  evaluateSlingshot,
  type SlingshotState,
  type SwipeResult,
  type SwipeSample,
} from '../utils/safariSwipe';

const toSwipeSummary = (s: SwipeResult) => ({
  speed: Number(s.speed.toFixed(3)),
  angleDeg: Number(s.angleDeg.toFixed(1)),
  curvature: Number(s.curvature.toFixed(1)),
  durationMs: Math.round(s.durationMs),
});

interface SafariZonePageProps {
  profile: PlayerProfile | null;
  ensureProfile: () => Promise<PlayerProfile | null>;
  onProfileUpdated: (profile: PlayerProfile) => void;
  onGoPcBox: () => void;
  adventureLabel: string;
  onGoAdventure: () => void;
  onGoTown: () => void;
}

interface RoamActor {
  uid: string;
  x: number; // 12..88 %
  y: number; // 18..76 %
  vx: number;
  vy: number;
  facingLeft: boolean;
  hopUntil: number;
  nextDecisionAt: number;
  ringPhase: number; // 0..1 shrinking ring phase
}

interface ActiveThrowAnim {
  id: number;
  item: SafariShopItemKind;
  spriteKey: string;
  targetUid?: string;
  toX: number;
  toY: number;
  launched?: boolean;
  phase: 'flying' | 'shaking' | 'caught' | 'missed' | 'berry';
  shakes: number;
  shakePeriodMs?: number;
  ratingLabel?: string;
  ratingTone?: 'gold' | 'mint' | 'slate';
}

function ThrowRating({ anim }: { anim: ActiveThrowAnim }) {
  const ref = useRef<HTMLDivElement>(null);
  const x = anim.launched ? anim.toX : 50;
  const y = anim.launched ? anim.toY : 92;
  useLayoutEffect(() => {
    const chip = ref.current;
    const field = chip?.parentElement;
    if (!chip || !field) return;
    const place = () => {
      const { left, top } = safariRatingPosition(
        field.clientWidth, field.clientHeight, chip.offsetWidth, chip.offsetHeight, x, y,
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
  const tone = anim.ratingTone === 'gold' ? 'bg-[#f59e0b]'
    : anim.ratingTone === 'mint' ? 'bg-[color:var(--skin-accent)]' : 'bg-slate-800/85';
  return (
    <div ref={ref}
      className={'wf-keep-white pointer-events-none absolute z-[29] w-max max-w-[calc(100%-16px)] ' +
        'break-words rounded-full px-2 py-0.5 text-center text-[10px] font-black text-white shadow ' +
        'transition-[left,top] duration-300 ease-out ' + tone}>
      {anim.ratingLabel}
    </div>
  );
}

export function SafariZonePage({
  profile,
  ensureProfile,
  onProfileUpdated,
  onGoPcBox,
  adventureLabel,
  onGoAdventure,
  onGoTown,
}: SafariZonePageProps) {
  const fieldRef = useRef<HTMLDivElement | null>(null);
  const fieldSizeRef = useRef<{ w: number; h: number }>({ w: 360, h: 320 });
  const actorsRef = useRef<Record<string, RoamActor>>({});
  const actorElRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const shadowElRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const ringElRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const spriteWrapRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const [interaction] = useState(() => new SafariInteraction());
  const review = useSyncExternalStore(actions.subscribe, actions.hasReview);
  const timersRef = useRef<number[]>([]);

  const isCurrent = (id: number) => interaction.owns(id) && !actions.hasReview();
  const scheduleTimer = (id: number, fn: () => void, ms: number) => {
    const timer = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== timer);
      if (isCurrent(id)) fn();
    }, ms);
    timersRef.current.push(timer);
  };

  const [selectedItem, setSelectedItem] = useState<SafariShopItemKind>('safari');
  const [busy, setBusy] = useState(false);
  const [rosterOpen, setRosterOpen] = useState(false);
  const [focusedUid, setFocusedUid] = useState<string | null>(null);
  const suppressClickRef = useRef(false);
  const swipeSamplesRef = useRef<SwipeSample[] | null>(null);
  const swipeRafRef = useRef(0);
  const [slingshotGuide, setSlingshotGuide] = useState<(SlingshotState & { inRange: boolean }) | null>(null);
  const [notice, setNotice] = useState<SafariNotice | null>(null);
  const [throwAnim, setThrowAnim] = useState<ActiveThrowAnim | null>(null);
  const [berrySpot, setBerrySpot] = useState<{ x: number; y: number; until: number } | null>(null);

  // The shell remounts on a new archive revision, including same-ID imports.
  useLayoutEffect(() => {
    setBusy(false);
    setThrowAnim(null);
    setBerrySpot(null);
    setNotice(null);
    return () => {
      interaction.invalidate();
      cancelAnimationFrame(swipeRafRef.current);
      for (const timer of timersRef.current) window.clearTimeout(timer);
      timersRef.current = [];
    };
  }, [interaction, profile?.id, review]);

  const beginAction = () => {
    if (actions.hasReview()) return null;
    const id = interaction.begin();
    if (id !== null) {
      setNotice(null);
      setBusy(true);
    }
    return id;
  };

  const finishAction = (id: number, result: SafariNotice | null) => {
    if (!interaction.finish(id)) return;
    setThrowAnim(null);
    setBusy(false);
    setNotice(actions.hasReview() ? null : result);
  };

  const hasLegendsCave = hasHubUpgrade(profile?.hubUpgrades, 'hub_safari_legends');
  const maxRoamers = getSafariMaxRoamers(profile?.hubUpgrades);
  const normalPoolLimit = getSafariNormalPoolLimit(profile?.hubUpgrades);
  const radarUnlocked = hasSafariRadar(profile?.hubUpgrades);
  const overworld = profile?.safariOverworld;
  const activeArea: SafariZoneArea = overworld?.area ?? 'grass';
  const wildPool = profile?.safariWildPool ?? [];

  const grassPool = useMemo(() => wildPool.filter((e) => !e.isLegendary), [wildPool]);
  const legendPool = useMemo(() => wildPool.filter((e) => e.isLegendary), [wildPool]);
  const areaPool = activeArea === 'legends_cave' ? legendPool : grassPool;

  const roamingEntries = useMemo(() => getSafariRoamingEntries(profile), [profile]);

  const bag = profile?.safariBag ?? { safari: 3, great: 0, ultra: 0, master: 0, razz: 1 };
  const calmedSet = useMemo(
    () => new Set(overworld?.berryCalmedUids ?? []),
    [overworld?.berryCalmedUids]
  );
  const alertByUid = overworld?.alertByUid ?? {};

  // Do not apply a delayed free initialization over a newer field or archive.
  const renderedProfile = useRef(profile);
  useLayoutEffect(() => {
    renderedProfile.current = profile;
    return () => { renderedProfile.current = null; };
  }, [profile]);

  // Ensure server session is populated when entering Safari with pool mons
  useEffect(() => {
    if (!profile || actions.hasReview()) return;
    if (areaPool.length > 0 && (overworld?.roamingUids?.length ?? 0) === 0 && (overworld?.fledUids?.length ?? 0) === 0) {
      apiFetch(`/api/profile/${profile.id}/safari/refresh-field`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ area: activeArea, paid: false }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { profile?: PlayerProfile } | null) => {
          if (d?.profile && renderedProfile.current === profile && !actions.hasReview()) onProfileUpdated(d.profile);
        })
        .catch(() => undefined);
    }
  }, [profile?.id, activeArea, areaPool.length]);

  // Keep latest reactive state in ref so the GPU RAF loop never tears down or triggers React re-renders
  const liveRafStateRef = useRef({ calmedSet, alertByUid, selectedItem, throwAnim, berrySpot });
  liveRafStateRef.current = { calmedSet, alertByUid, selectedItem, throwAnim, berrySpot };

  // Synchronously ensure every visible roaming entry has an actor record before first paint
  const nowInitTs = performance.now();
  const activeIdSet = new Set(roamingEntries.map((e) => e.uid));
  for (const k of Object.keys(actorsRef.current)) {
    if (!activeIdSet.has(k)) {
      delete actorsRef.current[k];
      delete actorElRefs.current[k];
      delete shadowElRefs.current[k];
      delete ringElRefs.current[k];
      delete spriteWrapRefs.current[k];
    }
  }
  roamingEntries.forEach((entry, idx) => {
    if (!actorsRef.current[entry.uid]) {
      const cols = [18, 42, 66, 84, 24, 52, 78, 36];
      const rows = [28, 26, 30, 50, 62, 66, 68, 46];
      actorsRef.current[entry.uid] = {
        uid: entry.uid,
        x: cols[idx % cols.length] + (Math.random() * 4 - 2),
        y: rows[idx % rows.length] + (Math.random() * 4 - 2),
        vx: (Math.random() - 0.5) * 0.14,
        vy: (Math.random() - 0.5) * 0.1,
        facingLeft: Math.random() > 0.5,
        hopUntil: 0,
        nextDecisionAt: nowInitTs + 1200 + Math.random() * 1800,
        ringPhase: Math.random(),
      };
    }
  });
  // Enforce initial pairwise separation so roaming sprites never spawn overlapping
  {
    const initKeys = Object.keys(actorsRef.current);
    const { w: initFw, h: initFh } = fieldSizeRef.current;
    const minInitDistPx = 72;
    for (let iter = 0; iter < 3; iter++) {
      for (let i = 0; i < initKeys.length; i++) {
        for (let j = i + 1; j < initKeys.length; j++) {
          const a = actorsRef.current[initKeys[i]];
          const b = actorsRef.current[initKeys[j]];
          let dxPx = ((b.x - a.x) / 100) * initFw;
          let dyPx = ((b.y - a.y) / 100) * initFh;
          let distPx = Math.hypot(dxPx, dyPx);
          if (distPx < minInitDistPx) {
            if (distPx < 0.1) {
              const angle = (i * 1.7 + j * 0.9) % (Math.PI * 2);
              dxPx = Math.cos(angle);
              dyPx = Math.sin(angle);
              distPx = 1;
            }
            const pushPx = (minInitDistPx - distPx) * 0.52;
            const ux = dxPx / distPx;
            const uy = dyPx / distPx;
            const pushX = (ux * pushPx / initFw) * 100;
            const pushY = (uy * pushPx / initFh) * 100;
            a.x = Math.max(12, Math.min(88, a.x - pushX));
            a.y = Math.max(25, Math.min(72, a.y - pushY));
            b.x = Math.max(12, Math.min(88, b.x + pushX));
            b.y = Math.max(25, Math.min(72, b.y + pushY));
          }
        }
      }
    }
  }

  // A fast pull can start the browser's fling gesture, which then consumes the
  // first tap on the confirmation dialog. Only the active sling owns this drag.
  useEffect(() => {
    const field = fieldRef.current;
    if (!field || selectedItem !== 'master' || uiPrefs.safariTapThrow) return;
    const ownDrag = (e: TouchEvent) => {
      if (swipeSamplesRef.current && e.touches.length === 1 && e.cancelable) e.preventDefault();
    };
    field.addEventListener('touchmove', ownDrag, { passive: false });
    return () => field.removeEventListener('touchmove', ownDrag);
  }, [selectedItem]);

  // Track field dimensions via ResizeObserver so RAF never triggers layout reflow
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
  }, [roamingEntries.length]);

  // Clear thrown berry marker cleanly via a single timeout instead of per-frame React renders
  useEffect(() => {
    if (!berrySpot) return;
    const remaining = Math.max(0, berrySpot.until - performance.now());
    const tid = window.setTimeout(() => setBerrySpot(null), remaining);
    return () => window.clearTimeout(tid);
  }, [berrySpot]);

  const view = safariFieldView({
    area: activeArea,
    poolSize: areaPool.length,
    roaming: activeIdSet,
    item: selectedItem,
    notice,
    busy,
    animating: !!throwAnim,
    review,
  });

  useLayoutEffect(() => {
    if (view.invalidAim) setNotice(null);
  }, [view.invalidAim]);

  const heldSling = view.notice?.kind === 'aim' ? view.notice.sling : undefined;
  const heldTarget = heldSling && roamingEntries.find(m => m.uid === view.aimedUid);
  useEffect(() => {
    if (!view.aimedUid) return;
    const cancelAim = () => setNotice(current => current?.kind === 'aim' ? null : current);
    document.addEventListener('visibilitychange', cancelAim);
    return () => document.removeEventListener('visibilitychange', cancelAim);
  }, [view.aimedUid]);

  // Only the field and refresh control participate. Tabs and settings remain usable.
  const fieldPress = {
    onPointerDownCapture(e: React.PointerEvent<HTMLElement>) {
      if (!e.isPrimary) return;
      const target = e.target as Element;
      const button = target.closest('button');
      interaction.press(button ?? target, !view.blocked && !button?.disabled);
    },
    onPointerCancelCapture(e: React.PointerEvent<HTMLElement>) {
      if (e.isPrimary) interaction.cancelPress();
    },
    onClickCapture(e: React.MouseEvent<HTMLElement>) {
      const target = e.target as Element;
      const fromPointer = e.detail > 0 && 'PointerEvent' in window;
      if (view.blocked || actions.hasReview() ||
          !interaction.acceptClick(target.closest('button') ?? target, fromPointer)) {
        e.preventDefault();
        e.stopPropagation();
      }
    },
  };

  // Trigger real start -> end parabolic transition on the next animation frame after mounting throwAnim
  useLayoutEffect(() => {
    if (!throwAnim || throwAnim.launched) return;
    const id = throwAnim.id;
    const raf = window.requestAnimationFrame(() => {
      if (!isCurrent(id)) return;
      setThrowAnim((cur) => (cur?.id === id ? { ...cur, launched: true } : cur));
    });
    return () => window.cancelAnimationFrame(raf);
  }, [throwAnim]);

  // Pure GPU compositor RAF loop: pauses automatically when field is empty or roster modal is open
  useEffect(() => {
    if (roamingEntries.length === 0 || rosterOpen || heldSling) return;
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
          alertByUid: curAlert,
          selectedItem: curItem,
          throwAnim: curThrow,
          berrySpot: curBerry,
        } = liveRafStateRef.current;
        const activeBerry = curBerry && curBerry.until > ts ? curBerry : null;
        const { w: fw, h: fh } = fieldSizeRef.current;

        for (const uid of keys) {
          const a = actors[uid];
          const isCalmed = curCalmed.has(uid);
          const alert = curAlert[uid] ?? 0;
          const speedMult = isCalmed ? 0.25 : 1 + alert / 120;

          // Shrink targeting ring smoothly (slower & easier when calmed or Great/Ultra ball selected)
          const ringSpeed =
            isCalmed || curItem === 'great' || curItem === 'ultra' ? 0.00042 : 0.00058;
          a.ringPhase = (a.ringPhase + dt * ringSpeed) % 1;

          const isFrozen =
            curThrow?.targetUid === uid && (curThrow.phase === 'shaking' || curThrow.phase === 'caught');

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
                } else if (roll < 0.44 && !isCalmed) {
                  a.hopUntil = ts + 420;
                  a.vx = 0;
                  a.vy = 0;
                } else {
                  const angle = Math.random() * Math.PI * 2;
                  const spd = (0.011 + Math.random() * 0.011) * speedMult;
                  a.vx = Math.cos(angle) * spd;
                  a.vy = Math.sin(angle) * spd * 0.72;
                  if (Math.abs(a.vx) > 0.002) a.facingLeft = a.vx < 0;
                }
                a.nextDecisionAt = ts + 1100 + Math.random() * 1900;
              }

              a.x += a.vx * dt;
              a.y += a.vy * dt;
              if (a.x < 12) {
                a.x = 12;
                a.vx = Math.abs(a.vx);
                a.facingLeft = false;
              } else if (a.x > 88) {
                a.x = 88;
                a.vx = -Math.abs(a.vx);
                a.facingLeft = true;
              }
              if (a.y < 25) {
                a.y = 25;
                a.vy = Math.abs(a.vy);
              } else if (a.y > 72) {
                a.y = 72;
                a.vy = -Math.abs(a.vy);
              }
            }
          }
        }

        // Pairwise separation repulsion so roaming Pokémon never overlap or stack hitboxes
        const minDistPx = 72;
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
              const pushX = (overlapPx * ux / fw) * 100;
              const pushY = (overlapPx * uy / fh) * 100;
              const aFrozen =
                curThrow?.targetUid === a.uid && (curThrow.phase === 'shaking' || curThrow.phase === 'caught');
              const bFrozen =
                curThrow?.targetUid === b.uid && (curThrow.phase === 'shaking' || curThrow.phase === 'caught');
              if (!aFrozen) {
                a.x = Math.max(12, Math.min(88, a.x - pushX));
                a.y = Math.max(25, Math.min(72, a.y - pushY));
                if (a.vx * ux + a.vy * uy > 0) {
                  a.vx -= ux * 0.004;
                  a.vy -= uy * 0.003;
                }
              }
              if (!bFrozen) {
                b.x = Math.max(12, Math.min(88, b.x + pushX));
                b.y = Math.max(25, Math.min(72, b.y + pushY));
                if (b.vx * ux + b.vy * uy < 0) {
                  b.vx += ux * 0.004;
                  b.vy += uy * 0.003;
                }
              }
            }
          }
        }

        for (const uid of keys) {
          const a = actors[uid];
          // Apply GPU-composited transforms directly to DOM nodes + depth zIndex by Y
          const rootEl = actorElRefs.current[uid];
          if (rootEl) {
            const px = (a.x / 100) * fw;
            const py = (a.y / 100) * fh;
            rootEl.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0) translate(-50%, -50%)`;
            rootEl.style.zIndex = String(15 + Math.round(a.y * 0.2));
          }

          const isHopping = a.hopUntil > ts;
          const wrapEl = spriteWrapRefs.current[uid];
          if (wrapEl) {
            wrapEl.style.transform = `translate3d(0, ${isHopping ? -14 : 0}px, 0)`;
            wrapEl.dataset.flip = a.facingLeft ? '0' : '1';
          }

          const shadowEl = shadowElRefs.current[uid];
          if (shadowEl) {
            shadowEl.style.transform = `translateX(-50%) scale(${isHopping ? 0.75 : 1})`;
            shadowEl.style.opacity = isHopping ? '0.6' : '1';
          }

          const ringEl = ringElRefs.current[uid];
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
  }, [roamingEntries.length, rosterOpen, heldSling]);

  const handleRefreshArea = async (area: SafariZoneArea, paid: boolean) => {
    const p = profile ?? (await ensureProfile());
    if (!p || view.blocked || actions.hasReview()) return;
    if (paid && (!canPaidRefresh || p.money < SAFARI_REFRESH_COST)) return;
    if (area === 'legends_cave' && !hasLegendsCave) {
      setNotice({ kind: 'error', text: '请先在城镇原野区建造「传说洞窟」' });
      return;
    }
    const id = beginAction();
    if (id === null) return;
    try {
      const res = await apiFetch(`/api/profile/${p.id}/safari/refresh-field`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ area, paid }),
      });
      const data = (await res.json()) as { ok?: boolean; profile?: PlayerProfile; error?: string };
      if (!isCurrent(id)) return;
      if (!res.ok || !data.profile) {
        finishAction(id, { kind: 'error', text: data.error || '刷新失败' });
        return;
      }
      onProfileUpdated(data.profile);
      battleAudio.playHeal();
      finishAction(id, paid
        ? { kind: 'message', text: `花费 ₽${SAFARI_REFRESH_COST} 刷新了一批原野漫游宝可梦！` }
        : null);
    } catch {
      finishAction(id, null);
    }
  };

  const handleBuyItem = async (item: SafariShopItemKind, bundle = false) => {
    const p = profile ?? (await ensureProfile());
    if (!p || view.blocked) return;
    const id = beginAction();
    if (id === null) return;
    try {
      const res = await apiFetch(`/api/profile/${p.id}/safari/buy-item`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ item, bundle }),
      });
      const data = (await res.json()) as { ok?: boolean; profile?: PlayerProfile; error?: string };
      if (!isCurrent(id)) return;
      if (!res.ok || !data.profile) {
        finishAction(id, { kind: 'error', text: data.error || '购买失败' });
        return;
      }
      onProfileUpdated(data.profile);
      battleAudio.playHeal();
      setSelectedItem(item);
      const def = SAFARI_SHOP_CATALOG.find((s) => s.id === item);
      finishAction(id, {
        kind: 'message',
        text: `已购入 ${def?.nameZh ?? item} ×${bundle && def?.bundleQty ? def.bundleQty : 1}`,
      });
    } catch {
      finishAction(id, null);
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
    // Slingshot mode: quick tap inspects the nearest Pokémon's IV / hidden-ability badges without nagging
    let nearest: string | null = null;
    let best = 52;
    for (const entry of roamingEntries) {
      const a = actorsRef.current[entry.uid];
      if (!a) continue;
      const d = Math.hypot(((a.x - tapX) / 100) * rect.width, ((a.y - tapY) / 100) * rect.height);
      if (d < best) {
        best = d;
        nearest = entry.uid;
      }
    }
    setFocusedUid((prev) => (nearest && prev === nearest ? null : nearest));
  };

  const performThrow = async (tapX: number, tapY: number, swipe?: SwipeResult, confirmingUid?: string) => {
    const p = profile ?? (await ensureProfile());
    if (!p || view.blocked || actions.hasReview() || roamingEntries.length === 0) return;

    const rect = fieldRef.current?.getBoundingClientRect();
    if (!rect) return;

    if ((bag[selectedItem] ?? 0) <= 0) {
      const def = SAFARI_SHOP_CATALOG.find((s) => s.id === selectedItem);
      const isItemUnlocked =
        (!def?.requiresDistrictId ||
          isTownDistrictUnlocked(p.townDistricts, p.hubUpgrades, def.requiresDistrictId)) &&
        (!def?.requiresUpgradeId || hasHubUpgrade(p.hubUpgrades, def.requiresUpgradeId));
      setNotice({
        kind: 'error',
        text: isItemUnlocked
          ? `${def?.nameZh ?? '道具'}已用完，请点下方快捷补购`
          : `${def?.nameZh ?? '道具'}尚未解锁，请先前往城镇升级解锁`,
      });
      return;
    }

    // Find closest roaming Pokémon to the tapped point using true pixel distance (aspect-ratio independent)
    let closestEntry: SafariWildPoolEntry | null = null;
    let closestActor: RoamActor | null = null;
    let closestDistPx = Infinity;
    for (const entry of roamingEntries) {
      const a = actorsRef.current[entry.uid];
      if (!a) continue;
      const dxPx = ((a.x - tapX) / 100) * rect.width;
      const dyPx = ((a.y - tapY) / 100) * rect.height;
      const dPx = Math.hypot(dxPx, dyPx);
      if (dPx < closestDistPx) {
        closestDistPx = dPx;
        closestEntry = entry;
        closestActor = a;
      }
    }

    const now = performance.now();
    const itemDef = SAFARI_SHOP_CATALOG.find((s) => s.id === selectedItem)!;

    if (confirmingUid !== undefined && (selectedItem !== 'master' || !closestEntry || closestDistPx > 48)) {
      setNotice({ kind: 'message', text: '目标已离开，请重新瞄准' });
      return;
    }

    // Razz Berry attracts nearest mon within generous pixel radius (125px)
    if (selectedItem === 'razz') {
      const attracted = closestEntry && closestDistPx <= 125 ? closestEntry : roamingEntries[0];
      const animId = beginAction();
      if (animId === null) return;
      setThrowAnim({
        id: animId,
        item: 'razz',
        spriteKey: itemDef.spriteKey,
        targetUid: attracted?.uid,
        toX: tapX,
        toY: tapY,
        launched: false,
        phase: 'berry',
        shakes: 0,
      });
      setBerrySpot({ x: tapX, y: tapY, until: now + 5200 });
      try {
        const res = await apiFetch(`/api/profile/${p.id}/safari/throw`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            targetUid: attracted?.uid,
            item: 'razz',
            accuracy: 'nice',
            ...(swipe ? { swipe: toSwipeSummary(swipe) } : {}),
          }),
        });
        const data = (await res.json()) as { profile?: PlayerProfile; logZh?: string; error?: string };
        if (!isCurrent(animId)) return;
        if (!res.ok || !data.profile) {
          setBerrySpot(null);
          finishAction(animId, { kind: 'error', text: data.error || '投喂失败' });
          return;
        }
        onProfileUpdated(data.profile);
        scheduleTimer(animId, () => {
          battleAudio.playHeal();
          finishAction(animId, { kind: 'message', text: data.logZh ?? '蔓莓果吸引成功！' });
        }, 420);
      } catch {
        if (!isCurrent(animId)) return;
        setBerrySpot(null);
        finishAction(animId, null);
      }
      return;
    }

    // Empty grass protection: never spend a ball when the throw lands far from every Pokémon
    if (!closestEntry || !closestActor || closestDistPx > 48) {
      setNotice({
        kind: 'message',
        text: swipe ? '未命中，球已收回' : '请点击宝可梦投球',
      });
      return;
    }

    if (selectedItem === 'master') {
      const decision = masterBallDecision(closestEntry.uid, view.aimedUid, !!swipe, confirmingUid);
      if (decision === 'stale') {
        setNotice({ kind: 'message', text: '目标已改变，请重新瞄准' });
        return;
      }
      if (decision === 'aim') {
        setNotice({
          kind: 'aim', area: activeArea, uid: closestEntry.uid,
          text: `再点一次「${getSpeciesZh(closestEntry.speciesId, closestEntry.name)}」确认投掷大师球！`,
          sling: swipe ? { x: tapX, y: tapY, swipe } : undefined,
        });
        return;
      }
    }

    // Ball Throw: determine accuracy from pixel hit distance + shrinking ring tightness + hop dodge
    let accuracy: 'miss' | 'nice' | 'great' | 'excellent' = 'miss';
    let targetUid: string | undefined;
    let ratingLabel: string | undefined;
    let ratingTone: 'gold' | 'mint' | 'slate' = 'slate';

    const isHopping = closestActor.hopUntil > now;
    if (isHopping && selectedItem !== 'master') {
      accuracy = 'miss';
      ratingLabel = '被跳开躲掉了!';
      ratingTone = 'slate';
    } else {
      targetUid = closestEntry.uid;
      const ringTightness = closestActor.ringPhase;
      if (selectedItem === 'master' || (closestDistPx <= 22 && ringTightness >= 0.58)) {
        accuracy = 'excellent';
        ratingLabel = 'Excellent! 1.55×';
        ratingTone = 'gold';
      } else if (closestDistPx <= 34 && ringTightness >= 0.3) {
        accuracy = 'great';
        ratingLabel = 'Great! 1.25×';
        ratingTone = 'mint';
      } else {
        accuracy = 'nice';
        ratingLabel = 'Nice!';
        ratingTone = 'slate';
      }
      // Tap-throw accessibility mode settles as a fixed "nice" (no timing bonus)
      if (!swipe && selectedItem !== 'master' && (accuracy === 'great' || accuracy === 'excellent')) {
        accuracy = 'nice';
        ratingLabel = 'Nice!';
        ratingTone = 'slate';
      }
      if (swipe?.curve && (accuracy === 'great' || accuracy === 'excellent')) {
        ratingLabel = `曲线球 ${ratingLabel}`;
      }
    }

    const landX = targetUid && closestActor ? closestActor.x : tapX;
    const landY = targetUid && closestActor ? closestActor.y : tapY;

    const animId = beginAction();
    if (animId === null) return;
    setThrowAnim({
      id: animId,
      item: selectedItem,
      spriteKey: itemDef.spriteKey,
      targetUid,
      toX: landX,
      toY: landY,
      launched: false,
      phase: 'flying',
      shakes: 0,
      ratingLabel,
      ratingTone,
    });

    try {
      const res = await apiFetch(`/api/profile/${p.id}/safari/throw`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetUid,
          item: selectedItem,
          accuracy,
          ...(swipe ? { swipe: toSwipeSummary(swipe), curve: swipe.curve } : {}),
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        result?: 'caught' | 'broke_free' | 'fled' | 'miss';
        shakes: number;
        upgradedPc?: boolean;
        logZh?: string;
        profile?: PlayerProfile;
        error?: string;
      };

      if (!isCurrent(animId)) return;
      if (!res.ok || !data.profile) {
        finishAction(animId, { kind: 'error', text: data.error || '投球失败' });
        return;
      }

      // Apply the verified save once. Animation timers only own local effects.
      onProfileUpdated(data.profile);
      if (data.result === 'miss') {
        scheduleTimer(animId, () => {
          setThrowAnim((cur) => (cur?.id === animId ? { ...cur, phase: 'missed' } : cur));
        }, 280);
        scheduleTimer(animId, () => {
          finishAction(animId, { kind: 'error', text: data.logZh || '球滚偏了！' });
        }, 720);
        return;
      }

      // Fit the returned shake count inside the existing result timing.
      const shakeStart = 300;
      const shakeEnd = data.result === 'caught' ? 1150 : 880;
      scheduleTimer(animId, () => {
        setThrowAnim((cur) =>
          cur?.id === animId ? {
            ...cur,
            phase: 'shaking',
            shakes: data.shakes,
            shakePeriodMs: (shakeEnd - shakeStart) / Math.max(1, data.shakes),
          } : cur
        );
      }, shakeStart);

      scheduleTimer(animId, () => {
        if (data.result === 'caught') {
          battleAudio.playCaptureSuccess();
          setThrowAnim((cur) => (cur?.id === animId ? { ...cur, phase: 'caught' } : cur));
          scheduleTimer(animId, () => {
            finishAction(animId, {
              kind: data.upgradedPc ? 'collected' : 'refund',
              text: data.logZh || '收服成功！',
            });
          }, 550);
        } else {
          finishAction(animId, {
            kind: data.result === 'fled' ? 'error' : 'message',
            text: data.logZh || '挣脱了！',
          });
        }
      }, shakeEnd);
    } catch {
      finishAction(animId, null);
    }
  };

  const selectedShopDef = SAFARI_SHOP_CATALOG.find((s) => s.id === selectedItem) ?? SAFARI_SHOP_CATALOG[0];
  const selectedItemUnlocked =
    (!selectedShopDef.requiresDistrictId ||
      isTownDistrictUnlocked(profile?.townDistricts, profile?.hubUpgrades, selectedShopDef.requiresDistrictId)) &&
    (!selectedShopDef.requiresUpgradeId ||
      hasHubUpgrade(profile?.hubUpgrades, selectedShopDef.requiresUpgradeId));

  const selectedUnlockHint = selectedShopDef.requiresDistrictId
    ? `建「${getTownDistrictById(selectedShopDef.requiresDistrictId)?.nameZh ?? ''}」解锁`
    : selectedShopDef.requiresUpgradeId
      ? `升「${getHubUpgradeById(selectedShopDef.requiresUpgradeId)?.nameZh ?? ''}」解锁`
      : '';

  const canPaidRefresh =
    areaPool.length > 0 && (areaPool.length > maxRoamers || (overworld?.fledUids?.length ?? 0) > 0);
  const nowTs = performance.now();

  return (
    <div className="flex h-full flex-col gap-2 px-3 pb-3 pt-2.5 text-[var(--wf-ink)]">
      {/* 1. Single-Line Top Control Bar */}
      <div className="wf-panel flex items-center justify-between gap-1 px-2 py-2">
        <div className="flex min-w-0 items-center gap-1">
          <button
            type="button"
            disabled={view.blocked}
            onClick={() => handleRefreshArea('grass', false)}
            className={`h-9 shrink-0 whitespace-nowrap rounded-lg px-2 text-[11px] font-black transition ${
              activeArea === 'grass'
                ? 'wf-keep-white bg-[color:var(--skin-accent)] text-white shadow-xs'
                : 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)]'
            }`}
          >
            草丛 ({grassPool.length})
          </button>
          <button
            type="button"
            disabled={view.blocked}
            onClick={() => handleRefreshArea('legends_cave', false)}
            className={`inline-flex h-9 shrink-0 whitespace-nowrap items-center gap-1 rounded-lg px-2 text-[11px] font-black transition ${
              !hasLegendsCave
                ? 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)] opacity-60'
                : activeArea === 'legends_cave'
                  ? 'wf-keep-white bg-[#d97706] text-white shadow-xs'
                  : 'bg-[var(--wf-seg-bg)] text-[var(--wf-ink-muted)]'
            }`}
          >
            {!hasLegendsCave && <Lock className="h-2.5 w-2.5" />}
            传说 ({legendPool.length})
          </button>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => setRosterOpen(true)}
            className="wf-btn wf-btn-slate h-9 shrink-0 gap-1 whitespace-nowrap !rounded-lg px-2 text-[10.5px]"
          >
            <ClipboardList className="h-3.5 w-3.5" />
            名录
          </button>
          <button
            type="button"
            {...fieldPress}
            disabled={view.blocked || !canPaidRefresh || (profile?.money ?? 0) < SAFARI_REFRESH_COST}
            onClick={() => handleRefreshArea(activeArea, true)}
            title="花费 ₽300 刷新漫游宝可梦"
            className={`wf-btn h-9 shrink-0 gap-1 whitespace-nowrap !rounded-lg px-2 text-[10.5px] ${
              canPaidRefresh && (profile?.money ?? 0) >= SAFARI_REFRESH_COST
                ? 'wf-btn-gold'
                : 'wf-btn-slate'
            }`}
          >
            <RefreshCw className={`h-3 w-3 ${busy ? 'animate-spin' : ''}`} />
            ₽{SAFARI_REFRESH_COST}
          </button>
        </div>
      </div>

      {/* 2. Top-Down Overworld Pixel Lawn / Cave Throwing Field */}
      <div
        ref={fieldRef}
        {...fieldPress}
        onClick={handleFieldClick}
        onPointerDown={(e) => {
          if ((e.target as Element | null)?.closest('button')) return;
          suppressClickRef.current = false;
          if (uiPrefs.safariTapThrow || view.blocked || roamingEntries.length === 0) return;
          const el = fieldRef.current;
          if (!el) return;
          const rect = el.getBoundingClientRect();
          swipeSamplesRef.current = [{ x: e.clientX - rect.left, y: e.clientY - rect.top, t: e.timeStamp }];
          try {
            el.setPointerCapture?.(e.pointerId);
          } catch {
            // pointer already released or synthetic; samples still collect via bubbling moves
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
          let bestDist = activeSling ? (selectedItem === 'razz' ? 125 : 48) : 52;
          for (const entry of roamingEntries) {
            const a = actorsRef.current[entry.uid];
            if (!a) continue;
            const ax = (a.x / 100) * rect.width;
            const ay = (a.y / 100) * rect.height;
            const d = Math.hypot(aimX - ax, aimY - ay);
            if (d < bestDist) {
              bestDist = d;
              nearest = entry.uid;
            }
          }
          if (activeSling) {
            const guide = { ...activeSling, inRange: Boolean(nearest) };
            setNotice((cur) => (cur && cur.kind !== 'aim' ? null : cur));
            cancelAnimationFrame(swipeRafRef.current);
            swipeRafRef.current = requestAnimationFrame(() => setSlingshotGuide(guide));
          }
          if (activeSling || e.pointerType === 'mouse') {
            setFocusedUid((prev) => (prev === nearest ? prev : nearest));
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
          if (e.pointerType === 'mouse' && !swipeSamplesRef.current) setFocusedUid(null);
        }}
        className={`wf-panel theme-keep-dark relative flex-1 min-h-[290px] touch-none cursor-crosshair select-none overflow-hidden border-2 ${
          activeArea === 'legends_cave'
            ? '!border-amber-500/50'
            : 'wf-safari-grass !border-[color:var(--skin-accent)]/60'
        }`}
        style={
          activeArea === 'legends_cave'
            ? { background: 'radial-gradient(circle at 50% 35%, #3b2d4a 0%, #1e1930 62%, #131122 100%)' }
            : undefined
        }
      >
        {/* Overlay Status Toast (anchored at top so it never covers the bottom swipe launch zone!) */}
        {view.notice && !heldSling && (
          <div
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            className={`absolute inset-x-2.5 top-9 z-40 flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-[11px] font-black shadow-lg backdrop-blur-sm ${
              view.notice.kind === 'aim' || view.notice.kind === 'collected' || view.notice.kind === 'refund'
                ? 'bg-amber-950/90 text-amber-200 ring-1 ring-amber-400/50'
                : view.notice.kind === 'error'
                  ? 'bg-rose-950/90 text-rose-200 ring-1 ring-rose-400/50'
                  : 'bg-slate-900/88 text-teal-200 ring-1 ring-teal-400/45'
            }`}
          >
            <span className="min-w-0 flex-1 leading-snug">{view.notice.text}</span>
            {view.showPc && (
              <button
                type="button"
                onClick={onGoPcBox}
                className="shrink-0 rounded-md bg-amber-400/20 px-2 py-1 font-black text-amber-200"
              >
                电脑 ›
              </button>
            )}
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label="关闭提示"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-sm opacity-80 hover:opacity-100"
            >
              ×
            </button>
          </div>
        )}
        {/* Pixel Terrain Texture Backdrop */}
        <img
          src={withBase(
            activeArea === 'legends_cave'
              ? '/town-buildings/challenge_frontier.png'
              : '/town-buildings/safari_zone.png'
          )}
          alt=""
          draggable={false}
          className={`pixelated pointer-events-none absolute inset-0 h-full w-full object-cover ${
            activeArea === 'legends_cave' ? 'opacity-30 saturate-75' : 'opacity-45'
          }`}
        />
        <div
          className={`pointer-events-none absolute inset-0 ${
            activeArea === 'legends_cave'
              ? 'bg-gradient-to-b from-[#1e1530]/45 via-transparent to-[#0f172a]/70'
              : 'bg-gradient-to-b from-emerald-950/10 via-transparent to-emerald-950/45'
          }`}
        />

        {/* Top-left subtle field indicator */}
        <div className="pointer-events-none absolute left-2.5 top-2 z-10 flex flex-wrap items-center gap-1.5">
          <span className="wf-keep-white rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-black text-white">
            在场 {roamingEntries.length}/{maxRoamers}
          </span>
          {radarUnlocked && (
            <span className="wf-keep-white rounded-full bg-amber-700/90 px-2 py-0.5 text-[9.5px] font-black text-white">
              雷达 +15%
            </span>
          )}
        </div>

        {/* Thrown Berry on the Grass */}
        {berrySpot && berrySpot.until > nowTs && (
          <div
            className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-1/2 animate-bounce"
            style={{ left: `${berrySpot.x}%`, top: `${berrySpot.y}%` }}
          >
            <ItemSprite itemKey="razzberry" className="h-6 w-6 drop-shadow" />
          </div>
        )}

        {/* Roaming Pokémon Sprites directly on Top-Down Field (GPU transform-driven via refs) */}
        {roamingEntries.map((entry) => {
          const actor = actorsRef.current[entry.uid];
          if (!actor) return null;
          const isHopping = actor.hopUntil > nowTs;
          const isCalmed = calmedSet.has(entry.uid);
          const alert = alertByUid[entry.uid] ?? 0;
          const bestVs = countBestIvs(entry.ivs);
          const isHiddenAbility =
            radarUnlocked &&
            getEffectiveDexAbilities(entry.speciesId, Boolean(profile?.patchMode))['H'] === entry.ability;
          const isBeingCaptured =
            throwAnim?.targetUid === entry.uid &&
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
              key={entry.uid}
              ref={(node) => {
                actorElRefs.current[entry.uid] = node;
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
                  shadowElRefs.current[entry.uid] = node;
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

              {/* Subtle 3V+ Golden Ground Aura */}
              {bestVs >= 3 && (
                <div className="pointer-events-none absolute -bottom-0.5 left-1/2 h-5 w-12 -translate-x-1/2 rounded-full bg-[#fbbf24]/25 ring-1 ring-[#fbbf24]/60" />
              )}

              {/* Timing Target Ring (Visible when a Poké Ball is selected) */}
              {selectedItem !== 'razz' && (
                <div className="pointer-events-none absolute left-1/2 top-1/2 h-14 w-14 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/35">
                  <div
                    ref={(node) => {
                      ringElRefs.current[entry.uid] = node;
                    }}
                    className="h-full w-full rounded-full border-2 will-change-transform"
                    style={{
                      borderColor: ringBorderHex,
                      transform: `scale(${ringScale.toFixed(3)})`,
                    }}
                  />
                </div>
              )}

              {/* Status Floating Badges (Shiny / Calmed ♥ / Alert ! / Focus-only IV & Hidden Ability) */}
              <div className="absolute -top-3.5 left-1/2 flex -translate-x-1/2 items-center gap-0.5 whitespace-nowrap">
                {entry.shiny && <ShinyIcon className="h-3.5 w-3.5" pulse />}
                {isCalmed && (
                  <Heart className="h-3 w-3 fill-pink-300 text-pink-300 drop-shadow" aria-label="已安抚" />
                )}
                {alert > 0 && !isCalmed && (
                  <span className="rounded bg-rose-600/90 px-1 text-[8.5px] font-black text-white">
                    !
                  </span>
                )}
                {(entry.uniqueMeta || entry.isUniqueVariant) && (
                  <UniqueBadge rarity={entry.uniqueMeta?.rarity ?? 'EXOTIC'} iconOnly compact />
                )}
                {(focusedUid === entry.uid || throwAnim?.targetUid === entry.uid) && (
                  <>
                    {isHiddenAbility && (
                      <span className="rounded bg-sky-600/90 px-1 text-[8.5px] font-black text-white">
                        梦特
                      </span>
                    )}
                    {(radarUnlocked ? bestVs >= 1 : bestVs >= 2) && (
                      <span className="font-pixel-num rounded bg-black/65 px-1 text-[8.5px] font-black text-amber-200">
                        {bestVs}V
                      </span>
                    )}
                  </>
                )}
              </div>

              {/* Bare Pixel Sprite (horizontal flip targets ONLY <img>, never fallback #dex text) */}
              <div
                ref={(node) => {
                  spriteWrapRefs.current[entry.uid] = node;
                }}
                data-flip={actor.facingLeft ? '0' : '1'}
                className="will-change-transform [&[data-flip='1']>img]:-scale-x-100"
                style={{
                  transform: `translate3d(0, ${isHopping ? -14 : 0}px, 0)`,
                }}
              >
                <PokemonSprite
                  speciesId={entry.speciesId}
                  dexNum={entry.dexNum}
                  shiny={entry.shiny}
                  costumeId={entry.uniqueMeta?.exoticTemplateId}
                  variant="gen5"
                  className="h-14 w-14 drop-shadow-[0_3px_4px_rgba(0,0,0,0.45)]"
                />
              </div>
            </div>
          );
        })}

        {/* Thrown Pokéball / Berry Parabolic & Shaking Animation */}
        {throwAnim?.ratingLabel && <ThrowRating key={throwAnim.id} anim={throwAnim} />}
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
              style={throwAnim.phase === 'shaking' ? {
                animationDuration: `${throwAnim.shakePeriodMs}ms`,
                animationIterationCount: throwAnim.shakes,
              } : undefined}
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

        {/* Empty Pool State */}
        {view.emptyAction && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-2.5 bg-black/35 px-6 text-center backdrop-blur-[1px]">
            <Compass className="h-8 w-8 text-emerald-200" />
            <div className="wf-keep-white text-sm font-black text-white drop-shadow">
              {areaPool.length === 0
                ? activeArea === 'legends_cave'
                  ? '传说洞窟暂无宝可梦'
                  : '原野草坪暂无漫游宝可梦'
                : '本轮草坪精灵已全部收服或遁走'}
            </div>
            <p className="wf-keep-white text-[11px] font-bold text-white/85">
              {areaPool.length === 0
                ? '冒险捕获的宝可梦会放归于此'
                : `池内余 ${areaPool.length} 只，可刷新或下局自动重置`}
            </p>
            {view.emptyAction === 'adventure' ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onGoAdventure();
                }}
                className="wf-btn wf-btn-gold h-9 px-4 text-xs"
              >
                {adventureLabel}
              </button>
            ) : (
              <button
                type="button"
                disabled={!canPaidRefresh || (profile?.money ?? 0) < SAFARI_REFRESH_COST}
                onClick={(e) => {
                  e.stopPropagation();
                  void handleRefreshArea(activeArea, true);
                }}
                className="wf-btn wf-btn-gold h-9 px-4 text-xs"
              >
                刷新 ₽{SAFARI_REFRESH_COST}
              </button>
            )}
          </div>
        )}

        {/* Live slingshot elastic bands + true parabolic landing trajectory */}
        {slingshotGuide && (
          <>
            <svg aria-hidden="true" className="pointer-events-none absolute inset-0 z-30 h-full w-full overflow-visible">
              {/* Slingshot elastic bands */}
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

              {/* True WYSIWYG parabolic flight path */}
              <path
                d={`M ${slingshotGuide.anchorX} ${slingshotGuide.anchorY} Q ${slingshotGuide.controlX} ${slingshotGuide.controlY} ${slingshotGuide.landX} ${slingshotGuide.landY}`}
                fill="none"
                stroke={slingshotGuide.curve ? '#fde047' : slingshotGuide.inRange ? '#5eead4' : 'rgba(255,255,255,0.85)'}
                strokeWidth={2.6}
                strokeDasharray="6 6"
                strokeLinecap="round"
              />

              {/* Exact landing reticle (lights up when a Pokémon is in hit range) */}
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
            {/* Pulled-back ball in elastic pouch */}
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
                  itemKey={selectedShopDef.spriteKey}
                  className={`h-6 w-6 ${slingshotGuide.curve ? 'animate-spin' : ''}`}
                />
              </div>
            </div>
          </>
        )}

        {/* Bottom-Center Slingshot Cradle (idle state; pulls back from anywhere on the lawn) */}
        {!uiPrefs.safariTapThrow && roamingEntries.length > 0 && !slingshotGuide && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex h-[24%] flex-col items-center justify-end gap-1 bg-gradient-to-t from-black/35 to-transparent pb-2">
            <span className="anim-ball-float wf-keep-white text-[11px] font-black text-white/90 drop-shadow">
              ↓ 按住向后拉弓，松手抛球
            </span>
            <div className="flex items-center justify-center rounded-full bg-black/60 p-1.5 ring-1 ring-white/30">
              <ItemSprite itemKey={selectedShopDef.spriteKey} className="h-5 w-5" />
            </div>
          </div>
        )}
      </div>

      {/* 3. Compact Gold Ball & Berry Bar (Single Flat .wf-panel, bare sprites) */}
      <div className="wf-panel flex flex-col gap-2 p-2.5">
        <div className="grid grid-cols-5 gap-1">
          {SAFARI_SHOP_CATALOG.map((item) => {
            const unlocked =
              (!item.requiresDistrictId ||
                isTownDistrictUnlocked(profile?.townDistricts, profile?.hubUpgrades, item.requiresDistrictId)) &&
              (!item.requiresUpgradeId || hasHubUpgrade(profile?.hubUpgrades, item.requiresUpgradeId));
            const active = selectedItem === item.id;
            const count = bag[item.id] ?? 0;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelectedItem(item.id)}
                className={`relative flex flex-col items-center rounded-xl py-1.5 transition ${
                  active
                    ? 'bg-[color:var(--skin-accent)]/18 ring-2 ring-[color:var(--skin-accent)]'
                    : unlocked
                      ? 'bg-[var(--wf-seg-bg)]'
                      : 'bg-[var(--wf-seg-bg)] opacity-55'
                }`}
              >
                <ItemSprite itemKey={item.spriteKey} className="h-6 w-6" />
                <span className="mt-0.5 text-[9.5px] font-black text-[var(--wf-ink)]">
                  {item.nameZh}
                </span>
                <span className="font-pixel-num inline-flex items-center justify-center text-[9px] font-black text-[color:var(--skin-accent-ink)]">
                  {unlocked ? `×${count}` : <Lock className="h-3 w-3 text-[var(--wf-ink-muted)]" aria-hidden="true" />}
                </span>
              </button>
            );
          })}
        </div>

        {/* Selected Item Quick Gold Purchase Strip */}
        <div className="flex items-center justify-between gap-2 border-t border-[var(--wf-border-card)] pt-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1 truncate text-[11px] font-black text-[var(--wf-ink)]">
              <span className="shrink-0 rounded bg-[color:var(--skin-accent)]/15 px-1 text-[9px] font-black text-[color:var(--skin-accent-ink)]">
                仅原野用
              </span>
              <span className="truncate font-bold text-[var(--wf-ink-muted)]">
                {selectedShopDef.descZh.replace(/（[^）]*解锁）/g, '')}
              </span>
            </div>
          </div>
          {selectedItemUnlocked ? (
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                disabled={view.blocked || (profile?.money ?? 0) < selectedShopDef.price}
                onClick={() => handleBuyItem(selectedShopDef.id, false)}
                className="wf-btn wf-btn-gold h-9 shrink-0 whitespace-nowrap !rounded-lg px-2.5 text-[10.5px]"
              >
                +1 ₽{selectedShopDef.price}
              </button>
              {selectedShopDef.bundleQty && selectedShopDef.bundlePrice && (
                <button
                  type="button"
                  disabled={view.blocked || (profile?.money ?? 0) < selectedShopDef.bundlePrice}
                  onClick={() => handleBuyItem(selectedShopDef.id, true)}
                  className="wf-btn wf-btn-emerald h-9 shrink-0 whitespace-nowrap !rounded-lg px-2.5 text-[10.5px]"
                >
                  +{selectedShopDef.bundleQty} ₽{selectedShopDef.bundlePrice}
                </button>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={onGoTown}
              className="wf-btn wf-btn-slate h-9 shrink-0 whitespace-nowrap !rounded-lg px-2.5 text-[10.5px]"
            >
              {selectedUnlockHint} ›
            </button>
          )}
        </div>
      </div>

      {heldTarget && heldSling && (
        <WfModal
          variant="dialog"
          title={<><ItemSprite itemKey="masterball" className="h-5 w-5" />投掷大师球？</>}
          onClose={() => setNotice(null)}
        >
          <div className="mb-3 flex items-center gap-3">
            <PokemonSprite speciesId={heldTarget.speciesId} dexNum={heldTarget.dexNum}
              shiny={heldTarget.shiny} costumeId={heldTarget.uniqueMeta?.exoticTemplateId}
              variant="gen5" className="h-14 w-14 shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-1 font-black">
                {heldTarget.shiny && <ShinyIcon className="h-4 w-4" />}
                {getSpeciesZh(heldTarget.speciesId, heldTarget.name)}
              </div>
              <div className="text-xs font-bold text-[var(--wf-ink-muted)]">
                {getNatureZh(heldTarget.nature)} · {getAbilityZh(heldTarget.ability)} · IV {getIvTotal(heldTarget.ivs)}
              </div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" autoFocus className="wf-btn wf-btn-slate h-11" onClick={() => setNotice(null)}>
              取消
            </button>
            <button type="button" {...fieldPress} className="wf-btn wf-btn-gold h-11"
              onClick={() => void performThrow(heldSling.x, heldSling.y, heldSling.swipe, heldTarget.uid)}>
              确认投掷
            </button>
          </div>
        </WfModal>
      )}

      {/* Safari Pool Signboard Modal (Authentic GBA Rogue_Area_SafariZone_TalkSign) */}
      {rosterOpen && (
        <WfModal
          variant="sheet"
          title={
            <>
              <ClipboardList className="h-4 w-4 text-[color:var(--skin-accent-strong)]" />
              <span>
                原野放归名录 ·{' '}
                {activeArea === 'legends_cave'
                  ? `${legendPool.length}/${SAFARI_LEGEND_POOL_LIMIT}`
                  : `${grassPool.length}/${normalPoolLimit}`}
              </span>
            </>
          }
          onClose={() => setRosterOpen(false)}
          panelClassName="max-h-[78dvh]"
        >
            <SafariCapacityWarning profile={profile} legendary={activeArea === 'legends_cave'} />
            <div className="flex-1 divide-y divide-[var(--wf-border-card)] overflow-y-auto">
              {areaPool.length === 0 ? (
                <WfEmptyState className="py-8">暂无放归个体，快去冒险捕捉吧！</WfEmptyState>
              ) : (
                areaPool.map((m, poolIdx) => {
                  const totalIv = getIvTotal(m.ivs);
                  const bestV = countBestIvs(m.ivs);
                  const onField = roamingEntries.some((r) => r.uid === m.uid);
                  const destBucketLabel = m.uniqueMeta?.rarity === 'EXOTIC'
                    ? '入异域仓'
                    : m.uniqueMeta || m.isUniqueVariant
                      ? '入独特仓'
                      : m.isLegendary
                        ? '入传说仓'
                        : '入常规仓';
                  return (
                    <div key={m.uid} className="flex items-center justify-between gap-2 py-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <PokemonSprite
                          speciesId={m.speciesId}
                          dexNum={m.dexNum}
                          shiny={m.shiny}
                          costumeId={m.uniqueMeta?.exoticTemplateId}
                          variant="gen5"
                          className="h-10 w-10 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1">
                            <span className="font-pixel-num text-[10px] font-bold text-[var(--wf-ink-muted)]">
                              #{poolIdx + 1}
                            </span>
                            <span className="inline-flex min-w-0 items-center gap-1 truncate text-xs font-black text-[var(--wf-ink)]">
                              {m.shiny && <ShinyIcon className="h-3 w-3 shrink-0" pulse />}
                              <span className="truncate">{getSpeciesZh(m.speciesId, m.name)}</span>
                              <ExoticTraitTag source={m.uniqueMeta} compact />
                            </span>
                            {onField && (
                              <span className="rounded-full bg-[color:var(--skin-accent)]/15 px-1.5 py-0.5 text-[10px] font-black text-[color:var(--skin-accent-ink)] dark:text-[color:var(--skin-accent-light)]">
                                在草坪
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] font-bold text-[var(--wf-ink-muted)]">
                            {getNatureZh(m.nature)} · {getAbilityZh(m.ability)} · {destBucketLabel}
                          </div>
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="font-pixel-num text-xs font-black text-[#c2410c] dark:text-[#fbbf24]">
                          IV {totalIv} {bestV > 0 ? `(${bestV}V)` : ''}
                        </div>
                        <div className="mt-1 grid w-[138px] grid-cols-6 gap-0.5 text-center">
                          {(
                            [
                              ['HP', m.ivs.hp],
                              ['攻击', m.ivs.atk],
                              ['防御', m.ivs.def],
                              ['特攻', m.ivs.spa],
                              ['特防', m.ivs.spd],
                              ['速度', m.ivs.spe],
                            ] as const
                          ).map(([label, val]) => {
                            const isMax = val >= 31;
                            return (
                              <div key={label} className="flex flex-col items-center">
                                <span className="text-[10px] font-bold leading-none text-[var(--wf-ink-muted)]">
                                  {label}
                                </span>
                                <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--wf-seg-bg)]">
                                  <div
                                    className={`h-full rounded-full ${
                                      isMax ? 'bg-[#ff9421]' : val >= 25 ? 'bg-[color:var(--skin-accent)]' : 'bg-[#64748b]'
                                    }`}
                                    style={{ width: `${Math.round((val / 31) * 100)}%` }}
                                  />
                                </div>
                                <span
                                  className={`font-pixel-num mt-0.5 text-[10px] leading-none ${
                                    isMax
                                      ? 'font-black text-[#c2410c] dark:text-[#fbbf24]'
                                      : 'font-bold text-[var(--wf-ink-muted)]'
                                  }`}
                                >
                                  {isMax ? 'V' : val}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
        </WfModal>
      )}
    </div>
  );
}
