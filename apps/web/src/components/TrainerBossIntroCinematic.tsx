import { useEffect, useMemo, useRef, useState } from 'react';
import { getTrainerSpriteUrl } from '@rogue/assets/client';
import type { BattleConfig, RogueMonInstance, RoomType } from '@rogue/shared';
import { PokemonSprite } from './PokemonSprite';
import { isCanonLegendarySpecies } from './LegendaryIntroCinematic';
import { triggerHaptic } from './battleStageThemes';
import { battleAudio } from '../utils/battleAudio';
import { withBase } from '../utils/basePath';
import { getCachedSpriteUrls } from '../utils/spriteCache';
import { CW, CH } from './legendaryIntroPixelCore';
import {
  buildBossSpriteLayer,
  createBossIntroController,
  resolveBossPartyBalls,
  type BossAudioEvent,
  type BossSpriteLayer,
  type TrainerBossTier,
} from './trainerBossIntroEngine';

export type { TrainerBossTier };

/**
 * Strictly qualifies ONLY Elite Four, League Champion, and Evil Team Leader encounters.
 * Gym Leaders, Rivals, Team Admins, and Victory Lap mirrors return null and keep the compact VS banner.
 */
export function resolveEligibleBossIntroTier(
  kind: BattleConfig['kind'],
  roomType: RoomType | undefined,
  battleRole: BattleConfig['battleRole'],
  isTeamAdmin?: boolean
): TrainerBossTier | null {
  if (kind !== 'BOSS' || roomType === 'LEGENDARY') return null;
  if (battleRole === 'CHAMPION') return 'champion';
  if (battleRole === 'ELITE') return 'elite_four';
  if (battleRole === 'TEAM_BOSS' && !isTeamAdmin) return 'evil_boss';
  return null;
}

function parseBossDisplayPlate(
  tier: TrainerBossTier,
  rawEnemyName: string
): { tierLabel: string; trainerName: string } {
  const cleaned = rawEnemyName.replace(/[（(][^）)]*系[）)]/g, '').trim();
  const defaultTier =
    tier === 'champion' ? '冠军' : tier === 'elite_four' ? '四天王' : '首领';

  if (cleaned.includes(' · ')) {
    const [prefix, body] = cleaned.split(/\s*·\s*/, 2);
    const shortPrefix = prefix
      .replace(/^联盟冠军$/, '冠军')
      .replace(/^反派首领$/, '首领')
      .trim();
    return {
      tierLabel: shortPrefix && shortPrefix.length <= 4 ? shortPrefix : defaultTier,
      trainerName: body?.trim() || cleaned,
    };
  }

  return {
    tierLabel: defaultTier,
    trainerName: cleaned,
  };
}

interface TrainerBossIntroCinematicProps {
  tier: TrainerBossTier;
  enemyName: string;
  trainerSprite?: string;
  specialtyType?: string;
  enemyTeam: readonly RogueMonInstance[];
  speedScale?: number;
  onComplete: () => void;
}

/**
 * 320x180 GBA/DS pixel-art VS Cut-in for Elite Four, League Champion, and Evil Team Leaders.
 * - Dynamically loads current battle's Lead Pokemon (enemyTeam[0]) + local same-origin Trainer sprite
 * - Renders authentic canon per-slot Pokeball types (defaulting strictly to Red/White Pokeball)
 * - Solid #080f18 fullscreen backdrop prevents 1-frame battle bleed; tap anywhere to skip
 */
export function TrainerBossIntroCinematic({
  tier,
  enemyName,
  trainerSprite,
  specialtyType,
  enemyTeam,
  speedScale = 1,
  onComplete,
}: TrainerBossIntroCinematicProps) {
  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const cameraRef = useRef<HTMLDivElement | null>(null);
  const flashRef = useRef<HTMLDivElement | null>(null);
  const negRef = useRef<HTMLDivElement | null>(null);
  const barTopRef = useRef<HTMLDivElement | null>(null);
  const barBotRef = useRef<HTMLDivElement | null>(null);
  const plateTextRef = useRef<HTMLDivElement | null>(null);
  const doneRef = useRef(false);

  const [fadingOut, setFadingOut] = useState(false);
  const [fallbackState, setFallbackState] = useState<{
    leadVisible: boolean;
    leadX: number;
    leadY: number;
    trainerVisible: boolean;
    trainerX: number;
    trainerY: number;
  }>({
    leadVisible: false,
    leadX: 114,
    leadY: 102,
    trainerVisible: false,
    trainerX: 216,
    trainerY: 116,
  });

  const leadMon = enemyTeam[0];
  const { tierLabel, trainerName } = useMemo(
    () => parseBossDisplayPlate(tier, enemyName),
    [tier, enemyName]
  );

  const partyBalls = useMemo(
    () =>
      resolveBossPartyBalls(
        tier,
        specialtyType,
        enemyName,
        enemyTeam.map((m) => ({
          speciesId: m.speciesId,
          shiny: Boolean(m.shiny),
          isLegendary: isCanonLegendarySpecies(m.speciesId),
        }))
      ),
    [tier, specialtyType, enemyName, enemyTeam]
  );

  const controller = useMemo(
    () =>
      createBossIntroController({
        tier,
        specialtyType,
        partyBalls,
        trainerName,
        tierLabel,
      }),
    [tier, specialtyType, partyBalls, trainerName, tierLabel]
  );

  const pal = controller.palette;
  const trainerUrl = trainerSprite ? withBase(getTrainerSpriteUrl(trainerSprite)) : null;

  const finish = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    onComplete();
  };

  useEffect(() => {
    doneRef.current = false;
    setFadingOut(false);
    controller.reset();

    let cancelled = false;
    let leadLayer: BossSpriteLayer | null = null;
    let trainerLayer: BossSpriteLayer | null = null;

    // 1. Dynamically load current Lead Pokemon pixel sprite (enemyTeam[0])
    if (leadMon) {
      const { urls } = getCachedSpriteUrls({
        speciesId: leadMon.speciesId,
        dexNum: leadMon.dexNum,
        shiny: Boolean(leadMon.shiny),
        variant: 'sky-gen9',
      });
      const tryLoadLead = (idx: number) => {
        if (cancelled || idx >= urls.length) return;
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          if (cancelled) return;
          const built = buildBossSpriteLayer(img, pal, false);
          if (built) leadLayer = built;
          else tryLoadLead(idx + 1);
        };
        img.onerror = () => {
          if (!cancelled) tryLoadLead(idx + 1);
        };
        img.src = urls[idx];
      };
      tryLoadLead(0);
    }

    // 2. Load local same-origin Trainer pixel sprite (258 zero-CORS assets in /trainers/)
    if (trainerUrl) {
      const tImg = new Image();
      tImg.onload = () => {
        if (cancelled) return;
        const built = buildBossSpriteLayer(tImg, pal, false);
        if (built) trainerLayer = built;
      };
      tImg.src = trainerUrl;
    }

    const effectiveTotalMs = Math.round(controller.totalMs / Math.max(0.5, speedScale));
    battleAudio.playIntroSting(tier === 'champion');
    triggerHaptic([24, 30, 42]);

    const handleAudio = (ev: BossAudioEvent) => {
      if (ev === 'slide') {
        triggerHaptic(14);
      } else if (ev === 'impact') {
        battleAudio.playHit(tier === 'champion' || tier === 'evil_boss');
        triggerHaptic([32, 22, 48]);
      } else if (ev === 'cry' && leadMon?.speciesId) {
        void battleAudio.playCry(leadMon.speciesId);
      } else if (ev === 'ball') {
        triggerHaptic(8);
      }
    };

    const fadeTimer = window.setTimeout(() => {
      setFadingOut(true);
    }, Math.max(200, effectiveTotalMs - 280));

    const endTimer = window.setTimeout(() => {
      finish();
    }, effectiveTotalMs);

    let rafId = 0;
    let lastTs = performance.now();
    let lastFallbackKey = '';

    const render = (now: number) => {
      const dt = Math.min(40, now - lastTs) * Math.max(0.5, speedScale);
      lastTs = now;
      const bgCtx = bgCanvasRef.current?.getContext('2d');
      const fgCtx = fgCanvasRef.current?.getContext('2d');

      if (bgCtx && fgCtx) {
        const frame = controller.step(dt, bgCtx, fgCtx, leadLayer, trainerLayer, handleAudio);
        if (cameraRef.current) {
          cameraRef.current.style.transform = `translate(${frame.shakeX}px, ${frame.shakeY}px) scale(${frame.zoom.toFixed(4)})`;
        }
        if (flashRef.current) {
          flashRef.current.style.background = frame.flashColor;
          flashRef.current.style.opacity = frame.flashOpacity.toFixed(3);
        }
        if (negRef.current) {
          negRef.current.style.display = frame.negativeStrike ? 'block' : 'none';
        }
        if (barTopRef.current) {
          barTopRef.current.style.height = `${frame.barPct.toFixed(2)}%`;
        }
        if (barBotRef.current) {
          barBotRef.current.style.height = `${frame.barPct.toFixed(2)}%`;
        }
        if (plateTextRef.current) {
          plateTextRef.current.style.opacity = frame.plateVisible ? '1' : '0';
          plateTextRef.current.style.transform = `translateX(${((frame.plateOffsetX / CW) * 100).toFixed(2)}%)`;
        }

        const needLeadFallback = !leadLayer && frame.fallbackLeadVisible;
        const needTrainerFallback = !trainerLayer && Boolean(trainerUrl) && frame.fallbackTrainerVisible;
        const nextKey = `${needLeadFallback ? Math.round(frame.fallbackLeadX) : 'c'}:${needTrainerFallback ? Math.round(frame.fallbackTrainerX) : 'c'}`;
        if (nextKey !== lastFallbackKey) {
          lastFallbackKey = nextKey;
          setFallbackState({
            leadVisible: needLeadFallback,
            leadX: frame.fallbackLeadX,
            leadY: frame.fallbackLeadY,
            trainerVisible: needTrainerFallback,
            trainerX: frame.fallbackTrainerX,
            trainerY: frame.fallbackTrainerY,
          });
        }
      }

      if (!doneRef.current && !controller.isDone()) {
        rafId = window.requestAnimationFrame(render);
      }
    };

    rafId = window.requestAnimationFrame(render);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(fadeTimer);
      window.clearTimeout(endTimer);
    };
  }, [controller, leadMon, pal, speedScale, tier, trainerUrl]);

  return (
    <button
      type="button"
      onClick={finish}
      aria-label="跳过首领出场演出"
      className={`theme-keep-dark absolute inset-0 z-50 flex w-full cursor-pointer items-center justify-center overflow-hidden bg-[#080f18] p-0 transition-opacity duration-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
        fadingOut ? 'opacity-0' : 'opacity-100'
      }`}
    >
      {/* 16:9 320x180 Dual-Canvas DS Pixel VS Stage */}
      <div className="relative aspect-video w-full max-w-[440px] overflow-hidden border-y-2 border-white/10 bg-[#080f18] shadow-2xl">
        <div ref={cameraRef} className="absolute inset-0 will-change-transform">
          <canvas
            ref={bgCanvasRef}
            width={CW}
            height={CH}
            className="pixelated pointer-events-none absolute inset-0 h-full w-full"
          />

          {/* Seamless fallback Lead Pokemon if sprite pixel extraction is still pending */}
          {fallbackState.leadVisible && leadMon && (
            <div
              className="pointer-events-none absolute z-[5] flex h-[62%] w-[36%] -translate-x-1/2 -translate-y-1/2 items-center justify-center"
              style={{
                left: `${(fallbackState.leadX / CW) * 100}%`,
                top: `${(fallbackState.leadY / CH) * 100}%`,
                transform: 'translate(-50%, -50%) scaleX(-1)',
              }}
            >
              <PokemonSprite
                speciesId={leadMon.speciesId}
                dexNum={leadMon.dexNum}
                shiny={leadMon.shiny}
                variant="sky-gen9"
                priority="eager"
                className="h-full w-full object-contain"
              />
            </div>
          )}

          {/* Seamless fallback Trainer if sprite pixel extraction is still pending */}
          {fallbackState.trainerVisible && trainerUrl && (
            <img
              src={trainerUrl}
              alt={trainerName}
              className="pixelated pointer-events-none absolute z-[12] h-[68%] w-auto -translate-x-1/2 -translate-y-1/2 object-contain"
              style={{
                left: `${(fallbackState.trainerX / CW) * 100}%`,
                top: `${(fallbackState.trainerY / CH) * 100}%`,
              }}
            />
          )}

          <canvas
            ref={fgCanvasRef}
            width={CW}
            height={CH}
            className="pixelated pointer-events-none absolute inset-0 z-20 h-full w-full"
          />

          {/* Pixel-aligned crisp Chinese text inside the top-right DS nameplate (zero subtitles) */}
          <div
            ref={plateTextRef}
            className="pointer-events-none absolute left-[60.6%] top-[6.2%] z-30 flex h-[14.8%] w-[34.5%] items-center justify-center gap-1 overflow-hidden whitespace-nowrap opacity-0"
          >
            <span
              className="shrink-0 rounded-[3px] px-1.5 py-[1px] text-[9.5px] font-black leading-tight tracking-wider"
              style={{ backgroundColor: pal.tierBg, color: pal.tierText }}
            >
              {tierLabel}
            </span>
            <span
              className="truncate text-[13.5px] font-black leading-none tracking-[0.06em]"
              style={{ color: pal.plateText }}
            >
              {trainerName}
            </span>
          </div>
        </div>

        {/* High-Contrast Negative Strike Overlay (Champion & Evil Boss impact blink) */}
        <div
          ref={negRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-30"
          style={{
            display: 'none',
            backdropFilter: 'grayscale(1) contrast(38) brightness(1.15) invert(1)',
            WebkitBackdropFilter: 'grayscale(1) contrast(38) brightness(1.15) invert(1)',
          }}
        />

        {/* Stepped 6-Level Pixel Impact Flash */}
        <div
          ref={flashRef}
          aria-hidden="true"
          className="wf-keep-white pointer-events-none absolute inset-0 z-30 bg-white opacity-0"
        />

        {/* Dynamic Cinema Shutter Bars */}
        <div
          ref={barTopRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 z-40 bg-[#080f18]"
          style={{ height: '0%', boxShadow: `0 2px 0 ${pal.accent}` }}
        />
        <div
          ref={barBotRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 z-40 bg-[#080f18]"
          style={{ height: '0%', boxShadow: `0 -2px 0 ${pal.accent}` }}
        />
      </div>

      <span className="pointer-events-none absolute bottom-5 right-4 z-50 rounded-full bg-black/60 px-2.5 py-1 text-[10.5px] font-bold text-slate-300">
        轻点跳过
      </span>
    </button>
  );
}
