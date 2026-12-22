import { useEffect, useMemo, useRef, useState } from 'react';
import { getSpeciesZh } from '@rogue/assets/client';
import { PokemonSprite } from './PokemonSprite';
import { ShinyIcon } from './ShinyIcon';
import { triggerHaptic } from './battleStageThemes';
import { battleAudio } from '../utils/battleAudio';
import { getCachedSpriteUrls } from '../utils/spriteCache';
import {
  CW,
  CH,
  buildSpriteVariants,
  type SpriteVariants,
} from './legendaryIntroPixelCore';
import {
  ARCHETYPE_THEMES,
  createIntroController,
  type IntroAudioEvent,
  type LegendCinematicArchetype,
} from './legendaryIntroScenes';

export type { LegendCinematicArchetype };

const SPECIES_ARCHETYPE_OVERRIDES: Record<string, LegendCinematicArchetype> = {
  // Batch 1 canon stages: Gene Lab (Cinnabar Cloning Lab -> Cerulean Cave / P2 Lab / Aether)
  mewtwo: 'gene_lab',
  genesect: 'gene_lab',
  typenull: 'gene_lab',
  silvally: 'gene_lab',
  magearna: 'gene_lab',
  // Batch 1 canon stages: Kanto Power Plant
  zapdos: 'power_plant',
  zeraora: 'power_plant',
  xurkitree: 'power_plant',
  // Batch 1 canon stages: Seafoam Islands / Giant Chasm Glacier
  articuno: 'seafoam_glacier',
  kyurem: 'seafoam_glacier',
  glastrier: 'seafoam_glacier',
  // Batch 1 canon stages: Mt. Coronet Spear Pillar (Time & Space)
  dialga: 'spear_pillar_time',
  uxie: 'spear_pillar_time',
  azelf: 'spear_pillar_time',
  palkia: 'spear_pillar_space',
  mesprit: 'spear_pillar_space',
  cresselia: 'spear_pillar_space',
  // Approved Sky Pillar / Eon Sky
  rayquaza: 'dragon',
  latias: 'dragon',
  latios: 'dragon',
  // Batch 4 canon stages: Outer Space / Orbital Meteorite / Ultra Wormhole (17 species)
  deoxys: 'outer_space_ultra',
  jirachi: 'outer_space_ultra',
  eternatus: 'outer_space_ultra',
  cosmog: 'outer_space_ultra',
  cosmoem: 'outer_space_ultra',
  solgaleo: 'outer_space_ultra',
  lunala: 'outer_space_ultra',
  necrozma: 'outer_space_ultra',
  nihilego: 'outer_space_ultra',
  buzzwole: 'outer_space_ultra',
  pheromosa: 'outer_space_ultra',
  celesteela: 'outer_space_ultra',
  kartana: 'outer_space_ultra',
  guzzlord: 'outer_space_ultra',
  poipole: 'outer_space_ultra',
  naganadel: 'outer_space_ultra',
  stakataka: 'outer_space_ultra',
  blacephalon: 'outer_space_ultra',
  // Batch 2 canon stages: Burned / Bell Tower (Ecruteak City)
  hooh: 'burned_bell_tower',
  raikou: 'burned_bell_tower',
  entei: 'burned_bell_tower',
  suicune: 'burned_bell_tower',
  // Batch 2 canon stages: Ancient Braille Chamber (Hoenn / Snowpoint / Crown Tundra)
  regirock: 'braille_chamber',
  regice: 'braille_chamber',
  registeel: 'braille_chamber',
  regigigas: 'braille_chamber',
  regieleki: 'braille_chamber',
  regidrago: 'braille_chamber',
  // Batch 2 canon stages: Cave of Origin / Stark Mountain Magma Chamber
  groudon: 'magma_origin',
  heatran: 'magma_origin',
  moltres: 'magma_origin',
  volcanion: 'magma_origin',
  // Batch 2 canon stages: Abyssal Sea / Whirlpool Islands Storm Sea
  kyogre: 'abyssal_sea',
  lugia: 'abyssal_sea',
  manaphy: 'abyssal_sea',
  phione: 'abyssal_sea',
  keldeo: 'abyssal_sea',
  tapufini: 'abyssal_sea',
  // Batch 3 canon stages: Distortion World / Nightmare / Shadow
  giratina: 'distortion_world',
  darkrai: 'distortion_world',
  yveltal: 'distortion_world',
  marshadow: 'distortion_world',
  hoopa: 'distortion_world',
  spectrier: 'distortion_world',
  pecharunt: 'distortion_world',
  // Batch 3 canon stages: Unova Dragonspiral Tower / Forces of Nature
  reshiram: 'dragonspiral_tower',
  zekrom: 'dragonspiral_tower',
  tornadus: 'dragonspiral_tower',
  thundurus: 'dragonspiral_tower',
  landorus: 'dragonspiral_tower',
  enamorus: 'dragonspiral_tower',
  // Batch 3 canon stages: Hall of Origin / Royal Guardians / Swords of Justice
  arceus: 'hall_of_origin',
  zacian: 'hall_of_origin',
  zamazenta: 'hall_of_origin',
  calyrex: 'hall_of_origin',
  cobalion: 'hall_of_origin',
  terrakion: 'hall_of_origin',
  virizion: 'hall_of_origin',
  kubfu: 'hall_of_origin',
  urshifu: 'hall_of_origin',
  // Batch 3 canon stages: Ancient Sacred Forest / Flower Paradise / Ilex Shrine
  mew: 'ancient_forest',
  celebi: 'ancient_forest',
  shaymin: 'ancient_forest',
  xerneas: 'ancient_forest',
  zarude: 'ancient_forest',
  ogerpon: 'ancient_forest',
  tapulele: 'ancient_forest',
  tapubulu: 'ancient_forest',
  meloetta: 'ancient_forest',
  victini: 'ancient_forest',
  // Batch 4 canon stages: Paldea Ominous Stake Ruin Shrine & Kitakami Loyal Three (7 species)
  wochien: 'ruin_shrine',
  chienpao: 'ruin_shrine',
  tinglu: 'ruin_shrine',
  chiyu: 'ruin_shrine',
  okidogi: 'ruin_shrine',
  munkidori: 'ruin_shrine',
  fezandipiti: 'ruin_shrine',
  // Batch 4 canon stages: Area Zero Underdepths Crystal Cavern / Crystal Legendaries (14 species)
  terapagos: 'area_zero_crystal',
  koraidon: 'area_zero_crystal',
  miraidon: 'area_zero_crystal',
  zygarde: 'area_zero_crystal',
  diancie: 'area_zero_crystal',
  walkingwake: 'area_zero_crystal',
  ironleaves: 'area_zero_crystal',
  gougingfire: 'area_zero_crystal',
  ragingbolt: 'area_zero_crystal',
  ironboulder: 'area_zero_crystal',
  ironcrown: 'area_zero_crystal',
  meltan: 'area_zero_crystal',
  melmetal: 'area_zero_crystal',
  tapukoko: 'area_zero_crystal',
};

export function isCanonLegendarySpecies(speciesId: string): boolean {
  const norm = speciesId.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (SPECIES_ARCHETYPE_OVERRIDES[norm]) return true;
  const base = speciesId.toLowerCase().split('-')[0].replace(/[^a-z0-9]/g, '');
  return Boolean(base && SPECIES_ARCHETYPE_OVERRIDES[base]);
}

export function resolveLegendArchetype(
  speciesId: string,
  types: readonly string[]
): LegendCinematicArchetype {
  const norm = speciesId.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (SPECIES_ARCHETYPE_OVERRIDES[norm]) return SPECIES_ARCHETYPE_OVERRIDES[norm];
  // Match alternate forms (e.g. giratina-origin, deoxys-attack, calyrex-shadow, terapagos-terastal)
  const base = speciesId.toLowerCase().split('-')[0].replace(/[^a-z0-9]/g, '');
  if (base && SPECIES_ARCHETYPE_OVERRIDES[base]) return SPECIES_ARCHETYPE_OVERRIDES[base];
  const t0 = types[0] ?? '';
  if (t0 === 'Electric') return 'power_plant';
  if (t0 === 'Fire' || t0 === 'Ground') return 'magma_origin';
  if (t0 === 'Water') return 'abyssal_sea';
  if (t0 === 'Ice') return 'seafoam_glacier';
  if (t0 === 'Ghost' || t0 === 'Dark' || t0 === 'Poison') return 'distortion_world';
  if (t0 === 'Dragon' || t0 === 'Flying') return 'dragon';
  if (t0 === 'Psychic') return 'outer_space_ultra';
  return 'hall_of_origin';
}

interface LegendaryIntroCinematicProps {
  speciesId: string;
  name: string;
  dexNum?: number;
  level: number;
  shiny?: boolean;
  types: readonly string[];
  bgImage?: string;
  onComplete: () => void;
}

/**
 * 320x180 dual-canvas Bayer-dithered pixel-art Legendary Entrance Cutscene.
 * - 8 concrete handcrafted landmark stages (Sky Pillar, Magma Cavern, Storm Sea,
 *   Thunder Spire, Glacial Sanctuary, Distortion World, Starfall Observatory, Hall of Origin)
 * - Dynamic cinema letterbox bars & minimal clean nameplate (zero level/domain/type clutter)
 * - Plays once on first species encounter; tap anywhere to skip immediately
 */
export function LegendaryIntroCinematic({
  speciesId,
  name,
  dexNum,
  shiny = false,
  types,
  onComplete,
}: LegendaryIntroCinematicProps) {
  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const cameraRef = useRef<HTMLDivElement | null>(null);
  const flashRef = useRef<HTMLDivElement | null>(null);
  const negRef = useRef<HTMLDivElement | null>(null);
  const barTopRef = useRef<HTMLDivElement | null>(null);
  const barBotRef = useRef<HTMLDivElement | null>(null);
  const doneRef = useRef(false);

  const [showCard, setShowCard] = useState(false);
  const [fadingOut, setFadingOut] = useState(false);
  const [fallbackSprite, setFallbackSprite] = useState<{
    phase: 'hidden' | 'sil' | 'color';
    x: number;
    y: number;
    sx: number;
    sy: number;
  }>({ phase: 'hidden', x: 214, y: 92, sx: 1, sy: 1 });

  const archetype = useMemo(() => resolveLegendArchetype(speciesId, types), [speciesId, types]);
  const theme = ARCHETYPE_THEMES[archetype];
  const zhName = getSpeciesZh(speciesId, name);

  const finish = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    onComplete();
  };

  useEffect(() => {
    doneRef.current = false;
    setShowCard(false);
    setFadingOut(false);

    // Try loading sprite image with CORS anonymous so we can extract crisp pixel silhouette & afterimages
    let sprites: SpriteVariants | null = null;
    let cancelled = false;
    const { urls } = getCachedSpriteUrls({ speciesId, dexNum, shiny, variant: 'sky-gen9' });
    const tryLoadSprite = (idx: number) => {
      if (cancelled || idx >= urls.length) return;
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (cancelled) return;
        const built = buildSpriteVariants(img, theme.rimHex, theme.ghostHex);
        if (built) sprites = built;
        else tryLoadSprite(idx + 1);
      };
      img.onerror = () => {
        if (!cancelled) tryLoadSprite(idx + 1);
      };
      img.src = urls[idx];
    };
    tryLoadSprite(0);

    const controller = createIntroController(archetype);
    battleAudio.playIntroSting(true);
    triggerHaptic(18);

    const handleAudio = (ev: IntroAudioEvent) => {
      if (ev === 'dash') {
        triggerHaptic(12);
      } else if (ev === 'boom') {
        if (theme.useThunder) battleAudio.playThunder();
        else battleAudio.playHit(true);
        triggerHaptic([24, 20, 36]);
      } else if (ev === 'impact') {
        if (theme.useThunder) battleAudio.playThunder();
        else battleAudio.playHit(true);
        if (shiny) battleAudio.playShinySparkle();
        triggerHaptic([36, 24, 52]);
      } else if (ev === 'roar') {
        void battleAudio.playCry(speciesId);
        triggerHaptic(22);
      } else if (ev === 'card') {
        setShowCard(true);
      }
    };

    const fadeTimer = window.setTimeout(() => {
      setFadingOut(true);
    }, theme.totalMs - 340);

    const endTimer = window.setTimeout(() => {
      finish();
    }, theme.totalMs);

    let rafId = 0;
    let lastTs = performance.now();
    let lastFallbackKey = 'hidden';

    const render = (now: number) => {
      const dt = Math.min(40, now - lastTs);
      lastTs = now;
      const bgCtx = bgCanvasRef.current?.getContext('2d');
      const fgCtx = fgCanvasRef.current?.getContext('2d');

      if (bgCtx && fgCtx) {
        const frame = controller.step(dt, bgCtx, fgCtx, sprites, handleAudio);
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

        // Only update fallback DOM sprite state when pixel canvas sprite isn't available
        const nextKey = sprites
          ? 'canvas'
          : `${frame.fallbackSpritePhase}:${Math.round(frame.fallbackSpriteY)}:${frame.fallbackScaleX.toFixed(2)}`;
        if (nextKey !== lastFallbackKey) {
          lastFallbackKey = nextKey;
          setFallbackSprite(
            sprites
              ? { phase: 'hidden', x: 214, y: 92, sx: 1, sy: 1 }
              : {
                  phase: frame.fallbackSpritePhase,
                  x: frame.fallbackSpriteX,
                  y: frame.fallbackSpriteY,
                  sx: frame.fallbackScaleX,
                  sy: frame.fallbackScaleY,
                }
          );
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
  }, [archetype, dexNum, shiny, speciesId, theme]);

  return (
    <button
      type="button"
      onClick={finish}
      aria-label="跳过传说宝可梦出场演出"
      className={`theme-keep-dark absolute inset-0 z-50 flex w-full cursor-pointer items-center justify-center overflow-hidden bg-[#080f18] p-0 transition-opacity duration-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
        fadingOut ? 'opacity-0' : 'opacity-100'
      }`}
    >
      {/* 16:9 320x180 Dual-Canvas Pixel Cinema Stage */}
      <div className="relative aspect-video w-full max-w-[440px] overflow-hidden border-y-2 border-white/10 bg-[#080f18] shadow-2xl">
        <div ref={cameraRef} className="absolute inset-0 will-change-transform">
          <canvas
            ref={bgCanvasRef}
            width={CW}
            height={CH}
            className="pixelated pointer-events-none absolute inset-0 h-full w-full"
          />

          {/* Seamless fallback sprite when CORS prevents canvas pixel extraction */}
          {fallbackSprite.phase !== 'hidden' && (
            <div
              className="pointer-events-none absolute z-10 flex h-28 w-28 -translate-x-1/2 -translate-y-1/2 items-center justify-center"
              style={{
                left: `${(fallbackSprite.x / CW) * 100}%`,
                top: `${(fallbackSprite.y / CH) * 100}%`,
                transform: `translate(-50%, -50%) scale(${fallbackSprite.sx}, ${fallbackSprite.sy})`,
                filter:
                  fallbackSprite.phase === 'color'
                    ? `drop-shadow(0 0 10px ${theme.accent}aa)`
                    : `brightness(0) invert(1) drop-shadow(0 0 10px ${theme.accent})`,
              }}
            >
              <PokemonSprite
                speciesId={speciesId}
                dexNum={dexNum}
                shiny={shiny}
                variant="sky-gen9"
                priority="eager"
                className="h-28 w-28 object-contain"
              />
            </div>
          )}

          <canvas
            ref={fgCanvasRef}
            width={CW}
            height={CH}
            className="pixelated pointer-events-none absolute inset-0 z-20 h-full w-full"
          />
        </div>

        {/* High-Contrast Negative Strike Overlay */}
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

        {/* Clean Minimal Nameplate ONLY (no level, no domain, no type pills) */}
        <div
          className={`pointer-events-none absolute left-[7%] top-1/2 z-30 flex max-w-[46%] -translate-y-1/2 flex-col items-start text-left transition-[transform,opacity] duration-300 ease-out ${
            showCard ? 'translate-x-0 opacity-100' : '-translate-x-7 opacity-0'
          }`}
        >
          <div
            className="flex items-center gap-1.5 text-2xl font-black leading-none tracking-[0.06em] text-white"
            style={{
              textShadow: `3px 3px 0 ${theme.titleOutline}, -2px -2px 0 ${theme.titleOutline}, 2px -2px 0 ${theme.titleOutline}, -2px 2px 0 ${theme.titleOutline}, 0 4px 0 ${theme.titleOutline}`,
            }}
          >
            {shiny && <ShinyIcon className="h-5 w-5 shrink-0" pulse />}
            <span className="truncate">{zhName}</span>
          </div>
          <div
            className="mt-1.5 h-[3px] transition-[width] duration-300 ease-out"
            style={{
              width: showCard ? '72px' : '0px',
              backgroundColor: theme.accent,
              boxShadow: `0 2px 0 ${theme.titleOutline}`,
            }}
          />
        </div>

        {/* Dynamic Cinema Black Letterbox Bars */}
        <div
          ref={barTopRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 z-40 bg-[#080f18]"
          style={{
            height: '0%',
            boxShadow: `0 2px 0 ${theme.barEdge}`,
          }}
        />
        <div
          ref={barBotRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 z-40 bg-[#080f18]"
          style={{
            height: '0%',
            boxShadow: `0 -2px 0 ${theme.barEdge}`,
          }}
        />
      </div>

      <span className="pointer-events-none absolute bottom-5 right-4 z-50 rounded-full bg-black/60 px-2.5 py-1 text-[10.5px] font-bold text-slate-300">
        轻点跳过
      </span>
    </button>
  );
}
