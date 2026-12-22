import {
  CW,
  CH,
  bay,
  clamp,
  lerp,
  easeOut,
  smooth,
  createPixelCanvas,
  px,
  rect,
  disc,
  ringPx,
  oval,
  line,
  drawGradientSky,
  drawStarGlint,
  drawPixelBolt,
  fillMasonry,
  drawSpriteCentered,
  type SpriteVariants,
} from './legendaryIntroPixelCore';

export type Batch4Archetype =
  | 'outer_space_ultra'
  | 'ruin_shrine'
  | 'area_zero_crystal';

export type Batch4AudioEvent = 'dash' | 'boom' | 'impact' | 'roar' | 'card';

export interface Batch4FrameOutput {
  shakeX: number;
  shakeY: number;
  zoom: number;
  flashOpacity: number;
  flashColor: string;
  negativeStrike: boolean;
  barPct: number;
  showCard: boolean;
  fallbackSpritePhase: 'hidden' | 'sil' | 'color';
  fallbackSpriteX: number;
  fallbackSpriteY: number;
  fallbackScaleX: number;
  fallbackScaleY: number;
}

export interface Batch4Controller {
  step: (
    dtMs: number,
    bgCtx: CanvasRenderingContext2D,
    fgCtx: CanvasRenderingContext2D,
    sprites: SpriteVariants | null,
    onAudio: (ev: Batch4AudioEvent) => void
  ) => Batch4FrameOutput;
  isDone: () => boolean;
  drawInspectStill?: (ctx: CanvasRenderingContext2D, which: number) => void;
}

const ULTRA_FX = ['#ffffff', '#ffe0f8', '#ff64c4', '#48e0ff', '#7c38e8'];
const RUIN_FX = ['#ffffff', '#e8d8ff', '#a855f7', '#68d8ff', '#2a1044'];
const TERA_FX = ['#ffffff', '#e4fcff', '#68e8ff', '#ff88d8', '#ffe868'];
const PRISM_COLS = ['#68e8ff', '#ff88d8', '#ffe868', '#68f0a8', '#b888ff', '#ffffff'];

const SHRINE_MASONRY = { hi: '#82748e', lit: '#60546e', mid: '#443a52', sh: '#2c2438', dark: '#181222' };

const cache: Partial<Record<string, HTMLCanvasElement>> = {};
function cached(key: string, paint: (c: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const hit = cache[key];
  if (hit) return hit;
  const cv = createPixelCanvas(CW, CH);
  const ctx = cv.getContext('2d');
  if (ctx) paint(ctx);
  cache[key] = cv;
  return cv;
}

// =============================================================================
// 1. OUTER SPACE / LOW-EARTH ORBIT & ULTRA WORMHOLE (Deoxys / Jirachi / UBs)
// =============================================================================

function getOrbitalSpace(): HTMLCanvasElement {
  return cached('orbital_space_v1', (sc) => {
    // Deep cosmic starfield
    drawGradientSky(sc, ['#03040c', '#060818', '#0a0e28', '#10163c'], 0, CH);

    // Subtle distant magenta-cyan cosmic nebula ribbons
    for (let y = 14; y < 120; y += 2) {
      for (let x = 0; x < CW; x += 2) {
        const n = Math.sin(x * 0.022 + y * 0.03) + Math.cos(x * 0.015 - y * 0.045);
        if (n > 1.25 && bay(x, y) < 0.36) px(sc, x, y, y < 68 ? '#4c1e6e' : '#184c78');
      }
    }

    // Crisp multi-brightness stars across deep space
    for (let i = 0; i < 64; i++) {
      const sx = (i * 89 + 13) % CW;
      const sy = 6 + ((i * 37 + 7) % 126);
      const col = i % 7 === 0 ? '#ffe0f8' : i % 5 === 0 ? '#88ecff' : '#ffffff';
      px(sc, sx, sy, col);
      if (i % 13 === 0) {
        px(sc, sx + 1, sy, '#a8c8f8');
        px(sc, sx, sy + 1, '#a8c8f8');
      }
    }

    // Gleaming curved Earth horizon arching gently across the bottom (center x=160, y=388, R=258)
    const ex = 160;
    const ey = 388;
    const R = 258;
    for (let x = 0; x < CW; x++) {
      const dx = x - ex;
      const surfY = Math.round(ey - Math.sqrt(Math.max(0, R * R - dx * dx)));
      // Glowing cyan-blue atmospheric halo above horizon (10px rim)
      for (let y = Math.max(0, surfY - 11); y < Math.min(CH, surfY); y++) {
        const u = 1 - (surfY - y) / 11;
        if (bay(x, y) < u * 0.85) px(sc, x, y, u > 0.65 ? '#aef4ff' : '#3898f0');
      }
      // Curved sapphire ocean + emerald continents + swirling white cloud bands
      for (let y = Math.max(0, surfY); y < CH; y++) {
        const depth = y - surfY;
        const cont = Math.sin(x * 0.042 + y * 0.025) + Math.cos(x * 0.019 - y * 0.035);
        const cloud = Math.sin(x * 0.075 - y * 0.06) + Math.cos(x * 0.03 + y * 0.09);
        let col = depth < 4 ? '#78dcff' : depth < 14 ? '#2272d0' : '#124096';
        if (depth > 3 && cont > 0.72) col = depth < 14 ? '#42b878' : '#26845a';
        if (cloud > 1.15 && bay(x, y) < 0.78) col = depth < 12 ? '#ffffff' : '#d8f0ff';
        px(sc, x, y, col);
      }
    }
  });
}

// =============================================================================
// 2. PALDEA RUIN SHRINE (Ominous Sealing Stakes & Circular Vault Door)
// =============================================================================

function drawRuinShrine(sc: CanvasRenderingContext2D, unsealed: boolean): void {
  // Windswept dusk Paldean highland sky
  drawGradientSky(
    sc,
    unsealed
      ? ['#140822', '#26103e', '#3e1858', '#562266', '#2c123c']
      : ['#100c1c', '#1e1632', '#322042', '#4c2c4a', '#683c52'],
    0,
    124
  );

  // Distant jagged Paldean mountain peaks
  for (let x = 0; x < CW; x++) {
    const mh = Math.round(16 + Math.sin(x * 0.032) * 10 + Math.cos(x * 0.08) * 5);
    line(sc, x, 124 - mh, x, 124, '#1c1428');
  }

  // Rugged Paldean cliffside rock framing the embedded Ruin Shrine vault (x = 128..320)
  for (let y = 14; y < 126; y++) {
    const edgeL = clamp(122 + Math.round(Math.sin(y * 0.09) * 8 + (y < 36 ? (36 - y) * 0.7 : 0)), 112, 152);
    for (let x = edgeL; x < CW; x++) {
      const dist = x - edgeL;
      const col =
        dist <= 1
          ? '#82748e'
          : dist <= 5
            ? (bay(x, y) < 0.45 ? '#4e425e' : '#2e263c')
            : bay(x, y) < 0.35
              ? '#241c30'
              : '#181222';
      px(sc, x, y, col);
    }
  }

  // Carved Ancient Stone Archway framing the Circular Paldean Vault centered at (214, 80)
  const TX = 214;
  const TY = 80;
  disc(sc, TX, TY, 46, '#443a52');
  ringPx(sc, TX, TY, 46, 3, '#82748e');
  ringPx(sc, TX, TY, 42, 2, '#181222');

  if (!unsealed) {
    // Tightly sealed Paldean circular stone door with ancient ominous emblem
    disc(sc, TX, TY, 40, '#362e44');
    for (let y = TY - 38; y <= TY + 38; y += 8) {
      line(sc, TX - 36, y, TX + 36, y, '#241e30');
    }
    // Glowing ominous Paldean seal sigil etched into center of circular vault door
    ringPx(sc, TX, TY, 22, 2, '#a855f7', 0.25);
    ringPx(sc, TX, TY, 12, 1.5, '#68d8ff', 0.25);
    line(sc, TX - 26, TY, TX + 26, TY, '#a855f7');
    line(sc, TX, TY - 26, TX, TY + 26, '#a855f7');
  } else {
    // Blasted open dark Paldean Ruin Sanctum swirling with violet-cyan calamity miasma!
    disc(sc, TX, TY, 40, '#07040e');
    oval(sc, TX, TY, 32, 34, (q, b) => (b < (1 - q) * 0.72 ? (q < 0.45 ? '#a855f7' : '#3a145c') : null));
    // Jagged broken stone fragments clinging around the open vault rim
    for (let a = 0; a < 12; a++) {
      const ang = (a / 12) * 6.283;
      const jx = TX + Math.cos(ang) * 38;
      const jy = TY + Math.sin(ang) * 38;
      disc(sc, jx, jy, 3 + (a % 3), '#443a52');
    }
  }

  // Stepped ancient stone shrine terrace floor (y = 124..180)
  rect(sc, 0, 124, CW, 4, '#82748e');
  fillMasonry(sc, 0, 128, CW, CH - 128, SHRINE_MASONRY, 20, 9);
  oval(sc, TX, 140, 48, 9, (q) => (q > 0.84 ? (unsealed ? '#a855f7' : '#60546e') : q > 0.74 ? '#181222' : null));
}

function getRuinShrine(unsealed: boolean): HTMLCanvasElement {
  return cached(`ruin_shrine_${unsealed ? 'open' : 'sealed'}`, (sc) => drawRuinShrine(sc, unsealed));
}

/** Draws one glowing Paldean Ominous Sealing Stake (封印杭) */
function drawOminousStake(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  liftPx: number,
  glowing: boolean
): void {
  const y = sy - liftPx;
  const colCore = glowing ? '#ffffff' : '#d8b4fe';
  const colRim = glowing ? '#68d8ff' : '#9333ea';
  // Stake shaft planted in stone
  rect(ctx, sx - 2, y - 16, 5, 18, '#2c2438');
  rect(ctx, sx - 1, y - 15, 3, 16, colRim);
  line(ctx, sx, y - 14, sx, y - 2, colCore);
  // Glowing diamond ring head of stake
  rect(ctx, sx - 4, y - 22, 9, 6, colRim);
  rect(ctx, sx - 2, y - 20, 5, 2, colCore);
  if (glowing) disc(ctx, sx, y - 18, 9, '#a855f7', 0.45);
}

// =============================================================================
// 3. AREA ZERO UNDERDEPTHS TERASTAL CRYSTAL CAVERN (Terapagos / Paradox / Zygarde)
// =============================================================================

function drawHexTile(
  sc: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  col: string
): void {
  const pts: [number, number][] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * 6.283 + Math.PI / 6;
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.85]);
  }
  for (let i = 0; i < 6; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[(i + 1) % 6];
    line(sc, x0, y0, x1, y1, col);
  }
}

function drawAreaZeroCavern(sc: CanvasRenderingContext2D, awakened: boolean): void {
  // Deep luminous Area Zero Underdepths crystal vault
  drawGradientSky(
    sc,
    awakened
      ? ['#102652', '#1c4284', '#2c68b8', '#4c9ce4', '#94e4ff']
      : ['#070e20', '#0c1a38', '#122854', '#183870', '#224c8c'],
    0,
    126
  );

  // Subtle crystalline hexagonal wall lattice across the cavern interior
  const hexCol = awakened ? '#68e8ff' : '#1e4278';
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 11; col++) {
      const hx = 18 + col * 28 + (row % 2) * 14;
      const hy = 22 + row * 22;
      if ((row + col) % 3 === 0 || awakened) drawHexTile(sc, hx, hy, 12, hexCol);
    }
  }

  // Towering faceted Terastal Crystal Pillars framing left & right cavern walls!
  const crystalPillars: readonly [number, number, number, string, string][] = [
    [16, 128, 86, awakened ? '#aef8ff' : '#4094d8', awakened ? '#3898f0' : '#163a72'],
    [44, 128, 56, awakened ? '#ffb4ea' : '#566cb8', awakened ? '#a855f7' : '#262e68'],
    [296, 128, 92, awakened ? '#aef8ff' : '#4094d8', awakened ? '#3898f0' : '#163a72'],
    [270, 128, 62, awakened ? '#fff498' : '#4ca4cc', awakened ? '#38bdf8' : '#1a4a78'],
  ];
  for (const [cx, baseY, h, lit, sh] of crystalPillars) {
    const topY = baseY - h;
    for (let y = 0; y < h; y++) {
      const taper = y < 16 ? Math.max(1, Math.round((y / 16) * 14)) : 14;
      line(sc, cx - taper, topY + y, cx, topY + y, lit);
      line(sc, cx, topY + y, cx + taper, topY + y, sh);
      px(sc, cx - taper, topY + y, '#ffffff');
    }
  }

  // Hanging prismatic crystal stalactites from upper cavern ceiling
  for (const [sx, sh] of [[78, 28], [136, 22], [192, 18], [244, 26]]) {
    for (let y = 0; y < sh; y++) {
      const hw = Math.max(1, Math.round((1 - y / sh) * 6));
      line(sc, sx - hw, y, sx, y, awakened ? '#d8fcff' : '#58b4e8');
      line(sc, sx, y, sx + hw, y, awakened ? '#68c8ff' : '#225294');
    }
  }

  // Sleek illuminated crystalline deck floor with hexagonal Terastal inlay (y = 124..180)
  rect(sc, 0, 124, CW, 4, awakened ? '#ffffff' : '#74c8f8');
  for (let y = 128; y < CH; y++) {
    const u = (y - 128) / (CH - 128);
    sc.fillStyle = awakened
      ? u < 0.35 ? '#469ee8' : u < 0.7 ? '#2c72c4' : '#1a4c94'
      : u < 0.35 ? '#163464' : u < 0.7 ? '#0f244a' : '#091834';
    sc.fillRect(0, y, CW, 1);
    for (let x = 0; x < CW; x++) {
      if (bay(x, y) < 0.2) px(sc, x, y, awakened ? '#a8f0ff' : '#285896');
    }
  }
  // Perspective crystal bridge beams & central Terastal hexagonal dais at REST_X = 214
  for (let i = -3; i <= 5; i++) {
    line(sc, 160 + i * 38, 126, 160 + i * 74, CH - 1, awakened ? '#aef8ff' : '#2a629e');
  }
  oval(sc, 214, 140, 50, 10, (q, b) =>
    q > 0.84 ? (awakened ? '#ffffff' : '#68d8ff') : q > 0.72 ? (awakened ? '#ff88d8' : '#2864a8') : b < 0.16 && awakened ? '#ffe868' : null
  );
}

function getAreaZeroCavern(awakened: boolean): HTMLCanvasElement {
  return cached(`area_zero_${awakened ? 'awake' : 'dormant'}`, (sc) => drawAreaZeroCavern(sc, awakened));
}

// =============================================================================
// BATCH 4 PIXEL-ART CHOREOGRAPHY CONTROLLER
// =============================================================================

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  grav: number;
  drag: number;
  pal: readonly string[];
  kind: 'spark' | 'round' | 'chunk' | 'smoke';
  front: boolean;
  floor?: number;
  bounces?: number;
}

interface RingFX {
  x: number;
  y: number;
  R: number;
  max: number;
  pal: readonly string[];
  life: number;
  front: boolean;
}

interface GustFX {
  x: number;
  y: number;
  t0: number;
  pal: readonly string[];
}

const REST_X = 214;
const REST_Y = 92;
const FLOOR_Y = 138;

export function createBatch4Controller(archetype: Batch4Archetype): Batch4Controller {
  const totalMs = 4800;
  let t = 0;
  let shake = 0;
  let zoom = 1;
  let flash = 0;
  let flashColor = '#ffffff';
  let negUntil = 0;
  let barPct = 0;

  const fired: Record<string, boolean> = {};
  const parts: Particle[] = [];
  const rings: RingFX[] = [];
  const gusts: GustFX[] = [];
  const cracks: [number, number][][] = [];

  const motes = Array.from({ length: 40 }, (_, i) => ({
    x: (i * 71 + 19) % CW,
    y: (i * 41 + 11) % CH,
    spd: 0.65 + (i % 4) * 0.4,
    s: i % 5 === 0 ? 2 : 1,
  }));

  const emit = (o: Partial<Particle> & { x: number; y: number }) => {
    if (parts.length > 260) parts.shift();
    parts.push({
      vx: 0, vy: 0, life: 0, max: 440, size: 1, grav: 0, drag: 0.96,
      pal: ULTRA_FX, kind: 'spark', front: false, ...o,
    });
  };

  const burst = (x: number, y: number, n: number, spd: number, o: Partial<Particle> = {}) => {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283;
      const sp = spd * (0.35 + Math.random() * 0.85);
      emit({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        max: 320 + Math.random() * 340, size: 1 + ((Math.random() * 2.2) | 0), ...o,
      });
    }
  };

  const addRing = (x: number, y: number, R: number, max: number, pal: readonly string[], front = true) => {
    rings.push({ x, y, R, max, pal, life: 0, front });
  };

  const buildFloorCracks = () => {
    cracks.length = 0;
    for (let i = 0; i < 8; i++) {
      let an = (i / 8) * 6.283 + (Math.random() - 0.5) * 0.35;
      let cx = REST_X;
      let cy = FLOOR_Y;
      const pts: [number, number][] = [[cx, cy]];
      const segs = 5 + ((Math.random() * 5) | 0);
      for (let j = 0; j < segs; j++) {
        an += (Math.random() - 0.5) * 0.7;
        cx += Math.cos(an) * 7;
        cy += Math.sin(an) * 7 * 0.24;
        pts.push([cx, cy]);
      }
      cracks.push(pts);
    }
  };

  const getDims = (sprites: SpriteVariants | null, scale = 1) => {
    if (!sprites) return { w: 86 * scale, h: 86 * scale };
    const norm = Math.min(104 / sprites.w, 90 / sprites.h);
    return { w: sprites.w * norm * scale, h: sprites.h * norm * scale };
  };

  // 4 Ominous Sealing Stakes anchored around the Paldean Ruin Shrine
  const STAKES: readonly [number, number, number][] = [
    [54, 134, 220],
    [106, 128, 500],
    [152, 136, 780],
    [284, 134, 1060],
  ];

  return {
    isDone: () => t >= totalMs,
    drawInspectStill(ctx, which) {
      ctx.clearRect(0, 0, CW, CH);
      if (archetype === 'outer_space_ultra') {
        ctx.drawImage(getOrbitalSpace(), 0, 0);
      } else if (archetype === 'ruin_shrine') {
        ctx.drawImage(getRuinShrine(which === 1), 0, 0);
      } else {
        ctx.drawImage(getAreaZeroCavern(which === 1), 0, 0);
      }
    },
    step(dtMs, g, f, sprites, onAudio) {
      const dt = Math.min(40, dtMs);
      t += dt;
      const k = dt / 16.67;

      g.clearRect(0, 0, CW, CH);
      f.clearRect(0, 0, CW, CH);

      let fallbackSpritePhase: 'hidden' | 'sil' | 'color' = 'hidden';
      let fallbackSpriteX = REST_X;
      let fallbackSpriteY = REST_Y;
      let fallbackScaleX = 1;
      let fallbackScaleY = 1;
      let targetBar = 12;

      // =======================================================================
      // 1. OUTER SPACE / ULTRA WORMHOLE (Deoxys / Jirachi / Eternatus / UBs)
      // =======================================================================
      if (archetype === 'outer_space_ultra') {
        if (t < 1180) targetBar = smooth(0, 240, t) * 13;
        else if (t < 3020) targetBar = 16.5;
        else targetBar = lerp(16.5, 11.5, smooth(3020, 3400, t));

        g.drawImage(getOrbitalSpace(), 0, 0);

        // ACT A (0..1180ms): Flaming Space Meteorite streaks diagonally across low Earth orbit!
        if (t < 1180) {
          const u = clamp((t - 120) / 1020, 0, 1);
          if (t >= 120) {
            if (!fired.meteor) {
              fired.meteor = true;
              onAudio('dash');
            }
            const mu = easeOut(u);
            const mx = lerp(-24, REST_X, mu);
            const my = lerp(18, 86, mu);
            // Blazing ionized reentry tail
            for (let i = 1; i <= 14; i++) {
              const tx = mx - i * 4.5 * (1 - mu * 0.45);
              const ty = my - i * 1.4 * (1 - mu * 0.45);
              disc(f, tx, ty, Math.max(1, 9 - i * 0.55), i < 5 ? '#ffe0f8' : i < 10 ? '#ff64c4' : '#48e0ff', 0.35 + i * 0.04);
            }
            // Jagged dark pixel space meteorite core
            disc(g, mx, my, 12, '#3a2c44');
            disc(g, mx - 2, my - 2, 9, '#624c6e');
            px(g, mx - 4, my - 4, '#ffe0f8');
            if (Math.random() < 0.8 * k) {
              emit({
                x: mx, y: my, vx: -1.8 - Math.random() * 2, vy: -0.6 + (Math.random() - 0.5) * 1.4,
                size: 1.5, max: 440, pal: ULTRA_FX, front: true,
              });
            }
          }
        }
        // ACT B (1180..2260ms): METEORITE CRACKS + ULTRA WORMHOLE PRISM RING EXPANDS!
        else if (t < 2260) {
          const u = clamp((t - 1180) / 1080, 0, 1);
          // Swirling concentric Ultra Wormhole rings opening behind the meteorite!
          const wr = easeOut(u) * 54;
          ringPx(g, REST_X, 86, wr, 2.5, '#7c38e8', 0.25);
          ringPx(g, REST_X, 86, wr * 0.74, 2, '#ff64c4', 0.25);
          ringPx(g, REST_X, 86, wr * 0.48, 2, '#48e0ff', 0.2);

          for (const [idx, ct] of [[1, 1280], [2, 1580], [3, 1880]] as const) {
            if (t >= ct && !fired['mc' + idx]) {
              fired['mc' + idx] = true;
              shake = 3.5 + idx * 2;
              onAudio('dash');
              burst(REST_X, 86, 12, 2.4, { pal: ULTRA_FX, front: true });
            }
          }
          // Cracking glowing meteorite core
          disc(g, REST_X, 86, 13 + u * 3, '#3a2c44');
          disc(g, REST_X, 86, 10 + u * 2, '#5c4668');
          if (t >= 1280) line(f, REST_X - 8, 80, REST_X + 7, 92, '#48e0ff');
          if (t >= 1580) line(f, REST_X + 9, 78, REST_X - 9, 95, '#ff64c4');
          if (t >= 1880) {
            disc(f, REST_X, 86, 7, '#ffffff');
            drawStarGlint(f, REST_X, 86, 0.85, 1.0, ['#ffffff', '#ffe0f8', '#48e0ff'], ULTRA_FX);
          }
        }
        // ACT C (2260..3020ms): METEORITE SHATTERS -> TWIN DNA DOUBLE HELIX RECOMPOSITION!
        else if (t < 3020) {
          const u = clamp((t - 2260) / 760, 0, 1);
          const su = easeOut(u);
          if (!fired.shatterMeteor) {
            fired.shatterMeteor = true;
            shake = 13;
            zoom = 1.08;
            flash = 0.92;
            flashColor = '#ffe0f8';
            onAudio('boom');
            for (let i = 0; i < 32; i++) {
              const a = Math.random() * 6.283;
              const sp = 2.0 + Math.random() * 4.6;
              emit({
                kind: 'chunk', x: REST_X + (Math.random() - 0.5) * 24, y: 86 + (Math.random() - 0.5) * 24,
                vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
                grav: 0, drag: 0.985, size: 1.8 + Math.random() * 2.5, max: 980,
                pal: ['#ffe0f8', '#624c6e', '#3a2c44', '#161224'], front: true,
              });
            }
          }
          // Glowing Ultra Wormhole halo behind emerging alien silhouette
          ringPx(g, REST_X, 88, 48 + Math.sin(t / 120) * 3, 2, '#7c38e8', 0.35);
          ringPx(g, REST_X, 88, 34, 1.5, '#48e0ff', 0.3);

          const dy = lerp(86, REST_Y, su);
          const dim = getDims(sprites, lerp(0.64, 1.0, su));
          if (sprites) drawSpriteCentered(g, sprites.sil, REST_X, dy, dim.w, dim.h);
          else {
            fallbackSpritePhase = 'sil';
            fallbackSpriteY = dy;
          }

          // Twin intertwined Coral-Red & Cyan DNA Double Helix waves twisting around Deoxys!
          for (let y = 34; y < 142; y += 3) {
            const ph = y * 0.12 - t * 0.015;
            const amp = 28 * (1 - su * 0.35);
            const x1 = REST_X + Math.sin(ph) * amp;
            const x2 = REST_X - Math.sin(ph) * amp;
            rect(f, x1, y, 2, 2, '#ff64c4');
            rect(f, x2, y, 2, 2, '#48e0ff');
            if (y % 9 === 0) line(g, x1, y, x2, y, '#ffe0f8', true);
          }
        }
        // ACT D–E (3020..4800ms): PSYCHO BOOST / ULTRA PRISM BURST -> FULL COLOR REVEAL!
        else {
          // Persistent swirling Ultra Wormhole aura behind Deoxys over Earth
          ringPx(g, REST_X, 88, 44 + Math.sin(t / 140) * 3, 2, '#7c38e8', 0.35);
          ringPx(g, REST_X, 88, 30 + Math.cos(t / 160) * 2, 1.5, '#48e0ff', 0.35);
          if (!fired.impact) {
            fired.impact = true;
            shake = 14;
            zoom = 1.1;
            flash = 1.0;
            flashColor = '#ffe4fa';
            negUntil = t + 130;
            onAudio('impact');
            addRing(REST_X, REST_Y, 98, 380, ULTRA_FX, true);
            addRing(REST_X, REST_Y, 62, 290, ['#ffffff', '#48e0ff'], true);
            burst(REST_X, REST_Y, 38, 3.8, { pal: ULTRA_FX, kind: 'round', front: true });
          }
          for (const m of motes) {
            m.x = (m.x - m.spd * 0.6 * k + CW) % CW;
            f.fillStyle = m.s > 1 ? '#ff64c4' : '#48e0ff';
            f.fillRect(m.x | 0, m.y | 0, 1, 1);
          }
          if (t >= 3560 && !fired.roar) {
            fired.roar = true;
            shake = 7;
            onAudio('roar');
            drawStarGlint(f, REST_X, REST_Y - 6, 1.0, 1.25, ['#ffffff', '#ffe0f8', '#48e0ff'], ULTRA_FX);
            burst(REST_X, REST_Y, 24, 3.2, { pal: ULTRA_FX, front: true });
          }
          if (t >= 3780 && !fired.card) {
            fired.card = true;
            onAudio('card');
            burst(66, 94, 14, 2.2, { pal: ULTRA_FX, front: true });
          }
          const dim = getDims(sprites, 1);
          const bob = Math.sin((t - 3020) / 270) * 2.4;
          if (sprites) drawSpriteCentered(g, sprites.color, REST_X, REST_Y + bob, dim.w, dim.h);
          else {
            fallbackSpritePhase = 'color';
            fallbackSpriteY = REST_Y + bob;
          }
        }
      }

      // =======================================================================
      // 2. PALDEA RUIN SHRINE (Four Treasures of Ruin / Loyal Three — 4 Stakes!)
      // =======================================================================
      else if (archetype === 'ruin_shrine') {
        if (t < 1320) targetBar = smooth(0, 240, t) * 13;
        else if (t < 3020) targetBar = 16.5;
        else targetBar = lerp(16.5, 11.5, smooth(3020, 3400, t));

        // ACT A (0..1320ms): 4 Ominous Sealing Stakes pull up & shatter one by one, snapping chains!
        if (t < 1320) {
          g.drawImage(getRuinShrine(false), 0, 0);
          STAKES.forEach(([sx, sy, st], idx) => {
            if (t < st) {
              // Intact stake + taut glowing purple sealing chain connecting to circular vault door!
              line(g, sx, sy - 16, REST_X, 80, '#a855f7', true);
              drawOminousStake(g, sx, sy, 0, false);
            } else if (t < st + 190) {
              // Pulling upward & glowing white-violet before shattering!
              if (!fired['sk' + idx]) {
                fired['sk' + idx] = true;
                shake = 4 + idx * 1.4;
                onAudio('dash');
                burst(sx, sy - 16, 16, 2.8, { pal: RUIN_FX, front: true });
              }
              const lu = (t - st) / 190;
              drawOminousStake(f, sx, sy, easeOut(lu) * 18, true);
            }
          });
        }
        // ACT B (1320..2280ms): ALL 4 STAKES BROKEN -> OMINOUS FISSURES CRACK VAULT DOOR!
        else if (t < 2280) {
          const u = clamp((t - 1320) / 960, 0, 1);
          g.drawImage(getRuinShrine(false), 0, 0);
          shake = 2.5 + u * 6.5;
          if (!fired.sealBreak) {
            fired.sealBreak = true;
            onAudio('boom');
          }
          // Glowing dark-violet & frost-cyan calamity fissures tearing across circular stone seal
          const r = Math.round(easeOut(u) * 38);
          drawPixelBolt(f, REST_X, 80, REST_X - r, 80 - r * 0.7, '#ffffff', '#a855f7', 5, false, 11);
          drawPixelBolt(f, REST_X, 80, REST_X + r, 80 - r * 0.6, '#ffffff', '#68d8ff', 5, false, 23);
          drawPixelBolt(f, REST_X, 80, REST_X - r * 0.8, 80 + r * 0.9, '#ffffff', '#a855f7', 5, false, 37);
          drawPixelBolt(f, REST_X, 80, REST_X + r * 0.9, 80 + r * 0.8, '#ffffff', '#68d8ff', 5, false, 49);
          disc(f, REST_X, 80, 6 + u * 10, '#a855f7', 0.35);
          if (Math.random() < 0.7 * k) {
            emit({
              kind: 'smoke', x: REST_X + (Math.random() - 0.5) * 44, y: 80 + (Math.random() - 0.5) * 44,
              vx: (Math.random() - 0.5) * 1.4, vy: -0.9 - Math.random() * 1.2,
              size: 4 + Math.random() * 4, max: 520, pal: RUIN_FX, front: true,
            });
          }
        }
        // ACT C (2280..3020ms): VAULT DOOR BLASTS OPEN -> CALAMITY SILHOUETTE EMERGES IN PLACE!
        else if (t < 3020) {
          const u = clamp((t - 2280) / 740, 0, 1);
          const su = easeOut(u);
          g.drawImage(getRuinShrine(true), 0, 0);
          if (!fired.vaultOpen) {
            fired.vaultOpen = true;
            shake = 14;
            zoom = 1.09;
            flash = 0.92;
            flashColor = '#e8d8ff';
            onAudio('boom');
            for (let i = 0; i < 34; i++) {
              const a = Math.random() * 6.283;
              const sp = 2.2 + Math.random() * 4.8;
              emit({
                kind: 'chunk', x: REST_X + (Math.random() - 0.5) * 56, y: 80 + (Math.random() - 0.5) * 56,
                vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1.5,
                grav: 0.22, drag: 0.98, size: 1.8 + Math.random() * 2.8, max: 1020,
                floor: FLOOR_Y + 4 + Math.random() * 22, bounces: 0,
                pal: ['#82748e', '#60546e', '#2c2438', '#181222'], front: true,
              });
            }
          }
          const ry = lerp(84, REST_Y, su);
          const dim = getDims(sprites, lerp(0.64, 1.0, su));
          disc(g, REST_X, ry, 24 + su * 18, '#a855f7', 0.55);
          oval(g, REST_X, FLOOR_Y, 34 * su, 6 * su, (q, b) => (b < (1 - q) * 0.7 ? '#181222' : null));
          if (sprites) drawSpriteCentered(g, sprites.sil, REST_X, ry, dim.w, dim.h);
          else {
            fallbackSpritePhase = 'sil';
            fallbackSpriteY = ry;
          }
          if (t >= 2660) {
            drawStarGlint(f, REST_X - 8, ry - 12, 1 - (t - 2660) / 360, 1.1, ['#ffffff', '#e8d8ff', '#68d8ff'], RUIN_FX);
          }
        }
        // ACT D–E (3020..4800ms): RUINATION SHOCKWAVE -> FULL COLOR RUIN LEGENDARY!
        else {
          g.drawImage(getRuinShrine(true), 0, 0);
          if (!fired.impact) {
            fired.impact = true;
            shake = 15;
            zoom = 1.1;
            flash = 1.0;
            flashColor = '#f0e4ff';
            negUntil = t + 135;
            onAudio('impact');
            buildFloorCracks();
            addRing(REST_X, REST_Y, 96, 360, RUIN_FX, true);
            for (let i = 0; i < 4; i++) gusts.push({ x: REST_X, y: FLOOR_Y, t0: t + i * 90, pal: RUIN_FX });
            burst(REST_X, REST_Y, 38, 3.8, { pal: RUIN_FX, kind: 'round', front: true });
          }
          const ck = Math.min(1, (t - 3020) / 160);
          for (const pts of cracks) {
            const cnt = Math.floor((pts.length - 1) * ck);
            for (let i = 0; i < cnt; i++) {
              line(g, pts[i][0], pts[i][1] + 1, pts[i + 1][0], pts[i + 1][1] + 1, '#a855f7');
              line(g, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], '#181222');
            }
          }
          for (const m of motes) {
            m.y = (m.y - m.spd * 0.9 * k + CH) % CH;
            f.fillStyle = m.s > 1 ? '#68d8ff' : '#a855f7';
            f.fillRect(m.x | 0, m.y | 0, m.s, m.s);
          }
          if (t >= 3560 && !fired.roar) {
            fired.roar = true;
            shake = 7;
            onAudio('roar');
            burst(REST_X, REST_Y, 24, 3.4, { pal: RUIN_FX, front: true });
          }
          if (t >= 3780 && !fired.card) {
            fired.card = true;
            onAudio('card');
            burst(66, 94, 14, 2.2, { pal: RUIN_FX, front: true });
          }
          const dim = getDims(sprites, 1);
          const bob = Math.sin((t - 3020) / 280) * 1.6;
          oval(g, REST_X, FLOOR_Y, 34, 6, (q, b) => (b < (1 - q) * 0.72 ? '#181222' : null));
          if (sprites) drawSpriteCentered(g, sprites.color, REST_X, REST_Y + bob, dim.w, dim.h);
          else {
            fallbackSpritePhase = 'color';
            fallbackSpriteY = REST_Y + bob;
          }
        }
      }

      // =======================================================================
      // 3. AREA ZERO TERASTAL CRYSTAL CAVERN (Terapagos / Paradox / Zygarde / Diancie)
      // =======================================================================
      else {
        if (t < 1220) targetBar = smooth(0, 240, t) * 12.5;
        else if (t < 3020) targetBar = 16;
        else targetBar = lerp(16, 11.5, smooth(3020, 3400, t));

        const awakened = t >= 2280;
        g.drawImage(getAreaZeroCavern(awakened), 0, 0);

        // ACT A (0..1220ms): Dormant Underdepths -> Hexagonal Terastal Lattice Chimes Awake!
        if (t < 1220) {
          for (const [idx, pt] of [[1, 260], [2, 600], [3, 940]] as const) {
            if (t >= pt && !fired['hx' + idx]) {
              fired['hx' + idx] = true;
              onAudio('dash');
              addRing(REST_X, 88, 36 + idx * 18, 340, TERA_FX, true);
            }
          }
          // Expanding pulsing crystal hexagons radiating from center
          const pulseR = 14 + ((t % 380) / 380) * 42;
          drawHexTile(f, REST_X, 88, pulseR, '#68e8ff');
          drawHexTile(f, REST_X, 88, Math.max(8, pulseR * 0.55), '#ff88d8');
          for (const m of motes) {
            m.y = (m.y - m.spd * 0.6 * k + CH) % CH;
            f.fillStyle = PRISM_COLS[m.x % PRISM_COLS.length];
            f.fillRect(m.x | 0, m.y | 0, 1, 1);
          }
        }
        // ACT B (1220..2280ms): PRISMATIC HEXAGONAL TERASTAL COCOON CRYSTALLIZES & REFRACTS 6 BEAMS!
        else if (t < 2280) {
          const u = clamp((t - 1220) / 1060, 0, 1);
          if (!fired.cocoon) {
            fired.cocoon = true;
            onAudio('boom');
            shake = 5;
          }
          // 6 rotating rainbow-prism Terastal light rays refracting across the cavern!
          const rot = u * 2.4;
          for (let i = 0; i < 6; i++) {
            const ang = (i / 6) * 6.283 + rot;
            const len = easeOut(u) * 150;
            line(f, REST_X, 88, REST_X + Math.cos(ang) * len, 88 + Math.sin(ang) * len, PRISM_COLS[i], i % 2 === 1);
          }
          // Faceted hexagonal crystal cocoon growing & vibrating before shattering!
          const cr = 16 + easeOut(u) * 20;
          disc(g, REST_X, 88, cr * 0.85, '#68e8ff', 0.35);
          drawHexTile(f, REST_X, 88, cr, '#ffffff');
          drawHexTile(f, REST_X, 88, cr * 0.72, '#ff88d8');
          drawHexTile(f, REST_X, 88, cr * 0.42, '#ffe868');
          if (t >= 1860) {
            shake = 3 + ((t - 1860) / 420) * 6;
            drawStarGlint(f, REST_X, 88, 0.9, 1.15, ['#ffffff', '#e4fcff', '#68e8ff'], TERA_FX);
          }
        }
        // ACT C (2280..3020ms): CRYSTAL COCOON SHATTERS -> PRISM GUARDIAN EMERGES IN PLACE!
        else if (t < 3020) {
          const u = clamp((t - 2280) / 740, 0, 1);
          const su = easeOut(u);
          if (!fired.shatterCrystal) {
            fired.shatterCrystal = true;
            shake = 13;
            zoom = 1.09;
            flash = 0.96;
            flashColor = '#e8fcff';
            onAudio('boom');
            for (let i = 0; i < 36; i++) {
              const a = Math.random() * 6.283;
              const sp = 2.2 + Math.random() * 4.8;
              emit({
                kind: 'chunk', x: REST_X + (Math.random() - 0.5) * 44, y: 88 + (Math.random() - 0.5) * 44,
                vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1.2,
                grav: 0.16, drag: 0.98, size: 1.6 + Math.random() * 2.6, max: 1020,
                floor: FLOOR_Y + 4 + Math.random() * 20, bounces: 0,
                pal: PRISM_COLS, front: true,
              });
            }
          }
          // Glowing hexagonal Terastal resonance halo behind emerging silhouette
          drawHexTile(g, REST_X, REST_Y, 44 - su * 6, '#ffffff');
          drawHexTile(g, REST_X, REST_Y, 34, '#ff88d8');
          const cy = lerp(88, REST_Y, su);
          const dim = getDims(sprites, lerp(0.7, 1.0, su));
          oval(g, REST_X, FLOOR_Y, 34 * su, 6 * su, (q, b) => (b < (1 - q) * 0.65 ? '#1a4c94' : null));
          if (sprites) drawSpriteCentered(g, sprites.sil, REST_X, cy, dim.w, dim.h);
          else {
            fallbackSpritePhase = 'sil';
            fallbackSpriteY = cy;
          }
        }
        // ACT D–E (3020..4800ms): TERA STARSTORM PRISM BURST -> FULL COLOR CRYSTAL GUARDIAN!
        else {
          drawHexTile(g, REST_X, REST_Y, 38 + Math.sin(t / 180) * 3, '#aef8ff');
          if (!fired.impact) {
            fired.impact = true;
            shake = 13;
            zoom = 1.09;
            flash = 1.0;
            flashColor = '#f0fcff';
            negUntil = t + 120;
            onAudio('impact');
            addRing(REST_X, REST_Y, 98, 380, TERA_FX, true);
            addRing(REST_X, REST_Y, 64, 300, PRISM_COLS, true);
            for (let i = 0; i < 4; i++) gusts.push({ x: REST_X, y: FLOOR_Y, t0: t + i * 90, pal: TERA_FX });
            burst(REST_X, REST_Y, 40, 3.8, { pal: PRISM_COLS, kind: 'round', front: true });
          }
          // Sparkling iridescent crystal dust motes drifting up
          for (const m of motes) {
            m.y = (m.y - m.spd * 0.7 * k + CH) % CH;
            f.fillStyle = PRISM_COLS[(m.x + Math.floor(t / 120)) % PRISM_COLS.length];
            f.fillRect(m.x | 0, m.y | 0, m.s, m.s);
          }
          if (t >= 3560 && !fired.roar) {
            fired.roar = true;
            shake = 6;
            onAudio('roar');
            drawStarGlint(f, REST_X, REST_Y - 10, 1.0, 1.3, ['#ffffff', '#e4fcff', '#68e8ff'], TERA_FX);
            burst(REST_X, REST_Y, 26, 3.2, { pal: PRISM_COLS, front: true });
          }
          if (t >= 3780 && !fired.card) {
            fired.card = true;
            onAudio('card');
            burst(66, 94, 14, 2.2, { pal: PRISM_COLS, front: true });
          }
          const dim = getDims(sprites, 1);
          const bob = Math.sin((t - 3020) / 280) * 1.8;
          oval(g, REST_X, FLOOR_Y, 34, 6, (q, b) => (b < (1 - q) * 0.65 ? '#1a4c94' : null));
          if (sprites) drawSpriteCentered(g, sprites.color, REST_X, REST_Y + bob, dim.w, dim.h);
          else {
            fallbackSpritePhase = 'color';
            fallbackSpriteY = REST_Y + bob;
          }
        }
      }

      // =======================================================================
      // SHARED PIXEL GUSTS, RINGS & PARTICLES
      // =======================================================================
      for (let i = gusts.length - 1; i >= 0; i--) {
        const gu = gusts[i];
        const age = t - gu.t0;
        if (age < 0) continue;
        const u = age / 420;
        if (u >= 1) { gusts.splice(i, 1); continue; }
        const rx = 18 + easeOut(u) * 145;
        const ry = 4 + easeOut(u) * 26;
        oval(f, gu.x, gu.y, rx, ry, (q, b) => (q < 0.76 || b < u * 0.95 ? null : u < 0.35 ? '#ffffff' : gu.pal[1] ?? '#ffffff'));
      }

      for (let i = rings.length - 1; i >= 0; i--) {
        const R = rings[i];
        R.life += dt;
        if (R.life > R.max) { rings.splice(i, 1); continue; }
        const u = R.life / R.max;
        const rad = Math.max(2, easeOut(u) * R.R);
        const th = Math.max(1, (1 - u) * 3.5);
        const col = R.pal[Math.min(R.pal.length - 1, Math.floor(u * (R.pal.length - 1)))];
        ringPx(R.front ? f : g, R.x, R.y, rad, th, col, u * 0.7);
      }

      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        p.life += dt;
        if (p.life > p.max) { parts.splice(i, 1); continue; }
        const u = p.life / p.max;
        p.vx *= p.drag ** k;
        p.vy = p.vy * p.drag ** k + p.grav * k;
        p.x += p.vx * k;
        p.y += p.vy * k;
        const tc = p.front ? f : g;

        if (p.kind === 'chunk') {
          if (p.floor !== undefined && p.y > p.floor && p.vy > 0) {
            if (!p.bounces) { p.bounces = 1; p.vy *= -0.36; p.vx *= 0.55; }
            else { p.vy = 0; p.vx = 0; p.grav = 0; p.y = p.floor; }
          }
          if (u > 0.72 && bay(p.x | 0, p.y | 0) < (u - 0.72) / 0.28) continue;
          disc(tc, p.x, p.y, p.size, p.pal[p.pal.length - 1]);
          disc(tc, p.x - 0.5, p.y - 0.5, Math.max(0.5, p.size - 0.8), p.pal[Math.min(2, p.pal.length - 1)]);
          px(tc, p.x - p.size * 0.3, p.y - p.size * 0.3, p.pal[0]);
          continue;
        }
        if (p.kind === 'smoke') {
          const col = p.pal[Math.min(p.pal.length - 1, Math.floor(u * p.pal.length))];
          disc(tc, p.x, p.y, p.size * (0.7 + u * 0.5), col, 0.25 + u * 0.72);
          continue;
        }
        if (u > 0.55 && bay(p.x | 0, p.y | 0) < (u - 0.55) / 0.45) continue;
        const col = p.pal[Math.min(p.pal.length - 1, Math.floor(u * p.pal.length))];
        if (p.kind === 'round') disc(tc, p.x, p.y, Math.max(0.8, p.size * (1 - u * 0.5)), col, u * 0.5);
        else { tc.fillStyle = col; tc.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size); }
      }

      shake *= 0.84 ** k;
      zoom = lerp(zoom, 1, Math.min(1, k * 0.16));
      flash = Math.max(0, flash - dt / 380);
      barPct = lerp(barPct, targetBar, Math.min(1, k * 0.24));

      return {
        shakeX: shake > 0.4 ? Math.round((Math.random() - 0.5) * shake * 2) : 0,
        shakeY: shake > 0.4 ? Math.round((Math.random() - 0.5) * shake * 2) : 0,
        zoom,
        flashOpacity: Math.floor(flash * 6) / 6,
        flashColor,
        negativeStrike: t < negUntil,
        barPct,
        showCard: Boolean(fired.card),
        fallbackSpritePhase,
        fallbackSpriteX,
        fallbackSpriteY,
        fallbackScaleX,
        fallbackScaleY,
      };
    },
  };
}
