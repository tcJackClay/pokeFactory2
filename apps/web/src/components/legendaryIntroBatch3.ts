import {
  CW,
  CH,
  bay,
  clamp,
  lerp,
  easeIn,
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
  cloudPuff,
  drawStarGlint,
  drawPixelBolt,
  fillMasonry,
  drawGoldFrieze,
  drawMossCluster,
  drawSpriteCentered,
  type SpriteVariants,
} from './legendaryIntroPixelCore';

export type Batch3Archetype =
  | 'distortion_world'
  | 'dragonspiral_tower'
  | 'hall_of_origin'
  | 'ancient_forest';

export type Batch3AudioEvent = 'dash' | 'boom' | 'impact' | 'roar' | 'card';

export interface Batch3FrameOutput {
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

export interface Batch3Controller {
  step: (
    dtMs: number,
    bgCtx: CanvasRenderingContext2D,
    fgCtx: CanvasRenderingContext2D,
    sprites: SpriteVariants | null,
    onAudio: (ev: Batch3AudioEvent) => void
  ) => Batch3FrameOutput;
  isDone: () => boolean;
  drawInspectStill?: (ctx: CanvasRenderingContext2D, which: number) => void;
}

const DISTORT_FX = ['#ffffff', '#ff94b8', '#e83868', '#9828b8', '#3a1058'];
const DRAGON_FX = ['#ffffff', '#d8f8ff', '#58ccff', '#2878f0', '#ffe066'];
const ORIGIN_FX = ['#ffffff', '#fffce0', '#ffe878', '#f5b828', '#d48418'];
const FOREST_FX = ['#ffffff', '#d8ffe8', '#68f0a8', '#ff94d0', '#68d4ff'];
const STORM_CLOUD = ['#88a0c0', '#5e769c', '#3c4e74', '#222e4a', '#12182c'];
const HEAVEN_CLOUD = ['#ffffff', '#f0f8ff', '#cce6fc', '#9ac4f0', '#6e9cd8'];

const DISTORT_MASONRY = { hi: '#6a5284', lit: '#4c3a66', mid: '#34264a', sh: '#221834', dark: '#120c1e' };
const UNOVA_MASONRY = { hi: '#a4b2c8', lit: '#7c8ba6', mid: '#5a6884', sh: '#3c4862', dark: '#222a3e' };
const CELESTIAL_MARBLE = { hi: '#ffffff', lit: '#f4f6fc', mid: '#dce4f4', sh: '#b4c2dc', dark: '#7e8eae' };

// All 18 Pokémon Type Plate colors for Arceus's Hall of Origin creation ring!
const PLATE_COLORS = [
  '#f05030', '#4890f0', '#58c850', '#f8d030', '#70d8f0', '#c85830',
  '#a848b8', '#d8b058', '#88b8f8', '#f86898', '#a0c830', '#b89850',
  '#685098', '#6848f0', '#484048', '#a8b4c8', '#f898c8', '#ffe066',
];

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
// 1. DISTORTION WORLD (Platinum Non-Euclidean Void & Upside-Down Floating Ruins)
// =============================================================================

function getDistortionWorld(): HTMLCanvasElement {
  return cached('distortion_world_v1', (sc) => {
    // Eerie violet-indigo-crimson swirling abyss
    drawGradientSky(sc, ['#090616', '#160d2e', '#261448', '#3c1854', '#201038', '#0d071c'], 0, CH);

    // Distant hazy dimensional nebula bands
    for (let y = 18; y < 126; y += 2) {
      const wave = Math.sin(y * 0.08) * 32;
      for (let x = 0; x < CW; x += 2) {
        const d = Math.abs(Math.sin((x + wave) * 0.028 + y * 0.02));
        if (d > 0.88 && bay(x, y) < 0.4) px(sc, x, y, y < 74 ? '#5c2478' : '#782058');
      }
    }

    // Escher-like UPSIDE-DOWN floating mossy stone island in upper-left sky!
    rect(sc, 26, 22, 68, 12, '#34264a');
    fillMasonry(sc, 26, 22, 68, 12, DISTORT_MASONRY, 12, 6);
    // Hanging crooked dead tree growing UPSIDE-DOWN from beneath the floating slab!
    line(sc, 58, 34, 56, 56, '#1a1026');
    line(sc, 59, 34, 57, 56, '#4c3a66');
    line(sc, 56, 48, 46, 58, '#2c1e40');
    line(sc, 57, 46, 68, 56, '#2c1e40');
    // Jagged rock spire pointing UPWARD on top of inverted island
    for (let y = 0; y < 14; y++) {
      const hw = Math.round((y / 14) * 26);
      line(sc, 60 - hw, 8 + y, 60 + hw, 8 + y, '#221834');
    }

    // Sideways / tilted floating monolith block on far right sky
    fillMasonry(sc, 266, 36, 42, 18, DISTORT_MASONRY, 10, 6);
    rect(sc, 266, 34, 42, 3, '#9828b8');
    // Inverted upward-flowing glowing spectral waterfall ribbon from right island!
    for (let y = 0; y < 34; y++) {
      for (let x = 282; x < 292; x++) {
        if (bay(x, y) < 0.55) px(sc, x, y, x % 3 === 0 ? '#d8b4ff' : '#7c48c8');
      }
    }

    // Distant floating stepping stones hovering over abyss
    for (const [sx, sy, sw] of [[104, 78, 28], [144, 62, 22], [254, 88, 26]] as const) {
      fillMasonry(sc, sx, sy, sw, 8, DISTORT_MASONRY, 8, 4);
      line(sc, sx, sy, sx + sw - 1, sy, '#b874e8');
    }

    // Foreground suspended dark obsidian ruin platform hovering over bottomless abyss (y = 128..172)
    rect(sc, 16, 126, 288, 4, '#8c6ab4');
    fillMasonry(sc, 18, 130, 284, 34, DISTORT_MASONRY, 18, 9);
    // Jagged suspended underside floating over void
    for (let x = 24; x < 296; x += 6) {
      const d = 4 + ((x * 13) % 10);
      rect(sc, x, 164, 5, d, '#120c1e');
    }
    // Glowing crimson-magenta dimensional cracks pulsing across the ruin platform
    for (const [x0, y0, x1, y1] of [[44, 138, 92, 152], [248, 140, 284, 154]]) {
      line(sc, x0, y0, x1, y1, '#e83868');
      line(sc, x0, y0 - 1, x1, y1 - 1, '#ff94b8');
    }
  });
}

// =============================================================================
// 2. DRAGONSPIRAL TOWER (Unova Summit Sanctum — Dormant -> Overdrive Awakening)
// =============================================================================

function drawDragonspiralTower(sc: CanvasRenderingContext2D, energized: boolean): void {
  // Open sky bays behind ancient Unova stone tower
  drawGradientSky(
    sc,
    energized
      ? ['#102044', '#1c3c76', '#2e62a8', '#5298dc', '#8ad2ff']
      : ['#0a101e', '#141e34', '#1e2c4c', '#2a3c64', '#384c78'],
    0,
    124
  );
  cloudPuff(sc, 64, 42, 22, 0.8, 0, STORM_CLOUD);
  cloudPuff(sc, 214, 34, 28, 2.2, 0, STORM_CLOUD);
  cloudPuff(sc, 288, 48, 20, 3.4, 0, STORM_CLOUD);

  // Ancient Unova pale-slate crenellated parapet wall across back horizon (y = 92..124)
  fillMasonry(sc, 0, 96, CW, 28, UNOVA_MASONRY, 16, 8);
  for (let x = 0; x < CW; x += 24) {
    rect(sc, x, 88, 14, 8, '#7c8ba6');
    line(sc, x, 88, x + 13, 88, '#b8c8dc');
  }

  // Twin towering carved Dragon-Circuit Stone Obelisk Pillars (x = 126 & x = 270)
  for (const px0 of [124, 270]) {
    fillMasonry(sc, px0, 14, 22, 110, UNOVA_MASONRY, 11, 9);
    rect(sc, px0 - 3, 10, 28, 5, '#a4b2c8');
    drawGoldFrieze(sc, px0 - 2, 15, 26, '#1c2438', '#d8f8ff', '#58ccff', '#ffe066');
    // Recessed vertical Unova Tao circuit groove running down pillar center
    rect(sc, px0 + 9, 22, 4, 96, energized ? '#58ccff' : '#1e283c');
    if (energized) {
      line(sc, px0 + 10, 22, px0 + 10, 118, '#ffffff');
      for (let y = 30; y < 110; y += 16) {
        line(sc, px0 + 4, y, px0 + 17, y, '#58ccff');
        px(sc, px0 + 10, y, '#ffffff');
      }
    }
    rect(sc, px0 - 3, 118, 28, 6, '#7c8ba6');
  }

  // Twin ancient carved stone fire braziers on pedestals (x = 58 & x = 302)
  for (const bx of [58, 298]) {
    fillMasonry(sc, bx - 10, 86, 20, 38, UNOVA_MASONRY, 10, 8);
    rect(sc, bx - 14, 78, 28, 8, '#5a6884');
    line(sc, bx - 14, 78, bx + 13, 78, '#b8c8dc');
    rect(sc, bx - 11, 76, 22, 3, energized ? '#ffe066' : '#1e283c');
  }

  // Stepped ancient granite summit floor (y = 124..180)
  rect(sc, 0, 124, CW, 4, '#b8c8dc');
  fillMasonry(sc, 0, 128, CW, CH - 128, UNOVA_MASONRY, 22, 10);

  // Carved Tao Yin-Yang Dragon Crest inlaid on floor under REST_X = 214
  oval(sc, 214, 140, 50, 10, (q) =>
    q > 0.84 ? (energized ? '#58ccff' : '#a4b2c8') : q > 0.74 ? '#222a3e' : null
  );
  // Floor circuit conduits connecting both obelisk pillars into the central Tao Crest!
  line(sc, 135, 124, 174, 138, energized ? '#58ccff' : '#222a3e');
  line(sc, 281, 124, 254, 138, energized ? '#58ccff' : '#222a3e');
  if (energized) {
    line(sc, 135, 123, 174, 137, '#ffffff');
    line(sc, 281, 123, 254, 137, '#ffffff');
  }
}

function getDragonspiralTower(energized: boolean): HTMLCanvasElement {
  return cached(`dragonspiral_${energized ? 'on' : 'off'}`, (sc) => drawDragonspiralTower(sc, energized));
}

// =============================================================================
// 3. HALL OF ORIGIN (Pure White Creation Void -> Celestial Marble Sanctuary)
// =============================================================================

function getOriginVoid(): HTMLCanvasElement {
  return cached('origin_void_v1', (sc) => {
    drawGradientSky(sc, ['#ffffff', '#fdfbf4', '#f6f0de', '#ede3c6'], 0, CH);
    for (let i = 0; i < 36; i++) {
      const sx = (i * 83 + 21) % CW;
      const sy = (i * 47 + 13) % CH;
      px(sc, sx, sy, i % 3 === 0 ? '#ffe878' : '#e4d4a4');
    }
  });
}

function getHallOfOrigin(): HTMLCanvasElement {
  return cached('hall_of_origin_v1', (sc) => {
    // Radiant celestial sky above the clouds of Mt. Coronet!
    drawGradientSky(sc, ['#3c72c8', '#68a2ec', '#a2d2fc', '#daf0ff', '#fffbe4'], 0, 124);
    // Sunlit cloud sea along horizon
    for (let x = -12; x < CW + 20; x += 40) {
      cloudPuff(sc, x, 104 + ((x * 7) % 10), 22, x * 0.1, 0, HEAVEN_CLOUD);
    }

    // Gleaming celestial marble colonnade & golden arches high in the heavens
    const cols = [24, 72, 166, 260, 298];
    for (const cx of cols) {
      fillMasonry(sc, cx, 24, 14, 98, CELESTIAL_MARBLE, 7, 8);
      line(sc, cx + 4, 28, cx + 4, 120, '#96a8c8');
      rect(sc, cx - 3, 20, 20, 5, '#ffffff');
      drawGoldFrieze(sc, cx - 2, 25, 18, '#382a10', '#fffce0', '#ffe048', '#f59e0b');
      rect(sc, cx - 3, 116, 20, 6, '#eef2fa');
    }
    // Luminous golden architrave connecting the celestial pillars
    rect(sc, 16, 16, CW - 32, 4, '#ffffff');
    drawGoldFrieze(sc, 16, 20, CW - 32, '#4a3610', '#fffce0', '#ffe048', '#f59e0b');

    // Iconic crystalline Azure Flute staircase ascending from bottom-left!
    for (let i = 0; i < 6; i++) {
      const sy = 158 - i * 6;
      const sx = 8 + i * 11;
      rect(sc, sx, sy, 48 - i * 3, 4, '#d8f4ff');
      line(sc, sx, sy, sx + 48 - i * 3 - 1, sy, '#ffffff');
      line(sc, sx, sy + 4, sx + 48 - i * 3 - 1, sy + 4, '#70b8f0');
    }

    // Gleaming white marble Hall of Origin floor with golden Arceus Wheel Dais!
    rect(sc, 0, 122, CW, 4, '#ffffff');
    drawGoldFrieze(sc, 0, 126, CW, '#4a3610', '#fffce0', '#ffe048', '#f59e0b');
    fillMasonry(sc, 0, 130, CW, CH - 130, CELESTIAL_MARBLE, 22, 9);
    // Golden Wheel Dais right under REST_X = 214
    oval(sc, 214, 140, 52, 10, (q, b) =>
      q > 0.84 ? '#ffe048' : q > 0.72 ? '#f59e0b' : b < 0.16 ? '#fffce0' : null
    );
  });
}

// =============================================================================
// 4. ANCIENT SACRED FOREST (Dormant Twilight Glade -> Sunlit Blooming Sanctuary)
// =============================================================================

function drawAncientForest(sc: CanvasRenderingContext2D, bloom: boolean): void {
  // Forest canopy backdrop: hushed twilight emerald vs sunlit radiant sanctuary!
  drawGradientSky(
    sc,
    bloom
      ? ['#1c5244', '#2c765a', '#44a072', '#76cc8a', '#c6f2b4']
      : ['#09161c', '#10262c', '#183a3e', '#224e4c', '#2c6058'],
    0,
    124
  );

  // Distant layered forest tree trunks
  for (const [tx, tw] of [[52, 12], [116, 10], [168, 12], [268, 14]] as const) {
    rect(sc, tx, 22, tw, 102, bloom ? '#3e5440' : '#122428');
    line(sc, tx, 22, tx, 124, bloom ? '#78a870' : '#244648');
  }

  // Monumental gnarled Tree of Life rising right behind REST_X = 214!
  rect(sc, 194, 34, 38, 92, bloom ? '#5a3e2e' : '#1e282e');
  line(sc, 194, 34, 194, 124, bloom ? '#9e7454' : '#3a4e54');
  // Gnarled roots & upper branches
  line(sc, 196, 56, 168, 36, bloom ? '#5a3e2e' : '#1e282e');
  line(sc, 230, 54, 258, 34, bloom ? '#5a3e2e' : '#1e282e');
  // Lush canopy leaf clusters crowning the Tree of Life!
  for (const [cx, cy, rx, ry] of [[214, 30, 58, 22], [174, 36, 32, 16], [254, 36, 34, 16]] as const) {
    oval(sc, cx, cy, rx, ry, (q, b, _nx, ny) => {
      if (q > 0.92) return null;
      if (bloom) return ny < -0.1 ? (b < 0.5 ? '#a8ffbc' : '#58dc88') : b < 0.4 ? '#38b472' : '#1e7852';
      return ny < -0.1 ? (b < 0.45 ? '#2c685e' : '#1c4644') : '#102a2e';
    });
  }
  if (bloom) {
    // Luminous rainbow-gold blossoms glowing throughout the awakened Tree of Life canopy!
    for (let i = 0; i < 22; i++) {
      const fx = 152 + ((i * 23) % 126);
      const fy = 18 + ((i * 13) % 28);
      rect(sc, fx, fy, 2, 2, FOREST_FX[1 + (i % 4)]);
    }
    // Dappled golden forest sunbeams slanting diagonally down into the clearing!
    for (let i = 0; i < 3; i++) {
      const sx = 124 + i * 44;
      for (let y = 0; y < 142; y++) {
        const xo = Math.round(y * 0.25);
        for (let x = sx - xo; x < sx - xo + 14; x++) {
          if (x >= 0 && x < CW && bay(x, y) < 0.28) px(sc, x, y, '#f4ffd8');
        }
      }
    }
  }

  // Iconic Mossy Wooden Ilex Forest Shrine nestled on the left clearing (x = 58..92)!
  rect(sc, 64, 94, 22, 28, bloom ? '#6e4c36' : '#2a2224');
  rect(sc, 58, 86, 34, 8, bloom ? '#466844' : '#1a2e2e');
  line(sc, 58, 86, 91, 86, bloom ? '#8ee496' : '#3a625e');
  rect(sc, 70, 102, 10, 14, '#181418');
  if (bloom) {
    // Soft emerald-pink shrine offering glow
    disc(sc, 75, 108, 4, '#ff94d0', 0.35);
    px(sc, 75, 108, '#ffffff');
  }

  // Lush mossy forest clearing floor (y = 122..180)
  rect(sc, 0, 122, CW, 4, bloom ? '#8ee496' : '#2c5850');
  for (let y = 126; y < CH; y++) {
    const u = (y - 126) / (CH - 126);
    sc.fillStyle = bloom
      ? u < 0.4 ? '#389c62' : u < 0.75 ? '#26784c' : '#185438'
      : u < 0.4 ? '#163836' : u < 0.75 ? '#102828' : '#0a1a1c';
    sc.fillRect(0, y, CW, 1);
    for (let x = 0; x < CW; x++) {
      if (bay(x, y) < 0.18) px(sc, x, y, bloom ? '#58c47a' : '#204a46');
    }
  }
  drawMossCluster(sc, 122, 134, 22, 6, 1.3);
  drawMossCluster(sc, 274, 146, 26, 7, 2.5);

  if (bloom) {
    // Carpet of blooming pink Gracidea, golden & sky wildflowers across the sunlit meadow!
    const flCols = ['#ff94d0', '#fff088', '#88e4ff', '#ffffff'];
    for (let i = 0; i < 34; i++) {
      const fx = 28 + ((i * 37) % 268);
      const fy = 128 + ((i * 19) % 44);
      rect(sc, fx, fy, 2, 2, flCols[i % flCols.length]);
    }
  }
}

function getAncientForest(bloom: boolean): HTMLCanvasElement {
  return cached(`ancient_forest_${bloom ? 'bloom' : 'dormant'}`, (sc) => drawAncientForest(sc, bloom));
}

function getForestForeground(): HTMLCanvasElement {
  return cached('ancient_forest_fg', (sc) => {
    // Organic framing gnarled tree trunks & overhanging foliage silhouettes on far left & right edges
    for (let y = 0; y < CH; y++) {
      const wL = clamp(20 + Math.round(Math.sin(y * 0.06) * 4 + (y < 30 ? (30 - y) * 0.5 : 0)), 14, 36);
      const wR = clamp(18 + Math.round(Math.cos(y * 0.07) * 4 + (y < 30 ? (30 - y) * 0.5 : 0)), 12, 34);
      line(sc, 0, y, wL, y, '#0e1d1c');
      px(sc, wL, y, '#2e6854');
      line(sc, CW - wR, y, CW - 1, y, '#0e1d1c');
      px(sc, CW - wR, y, '#2e6854');
    }
  });
}

// =============================================================================
// BATCH 3 PIXEL-ART CHOREOGRAPHY CONTROLLER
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

export function createBatch3Controller(archetype: Batch3Archetype): Batch3Controller {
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
    x: (i * 73 + 17) % CW,
    y: (i * 43 + 9) % CH,
    spd: 0.6 + (i % 4) * 0.4,
    s: i % 5 === 0 ? 2 : 1,
  }));

  const emit = (o: Partial<Particle> & { x: number; y: number }) => {
    if (parts.length > 260) parts.shift();
    parts.push({
      vx: 0, vy: 0, life: 0, max: 440, size: 1, grav: 0, drag: 0.96,
      pal: DISTORT_FX, kind: 'spark', front: false, ...o,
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

  return {
    isDone: () => t >= totalMs,
    drawInspectStill(ctx, which) {
      ctx.clearRect(0, 0, CW, CH);
      if (archetype === 'distortion_world') {
        ctx.drawImage(getDistortionWorld(), 0, 0);
      } else if (archetype === 'dragonspiral_tower') {
        ctx.drawImage(getDragonspiralTower(which === 1), 0, 0);
      } else if (archetype === 'hall_of_origin') {
        ctx.drawImage(which === 0 ? getOriginVoid() : getHallOfOrigin(), 0, 0);
      } else {
        ctx.drawImage(getAncientForest(which === 1), 0, 0);
        ctx.drawImage(getForestForeground(), 0, 0);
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
      // 1. DISTORTION WORLD (Giratina / Darkrai / Yveltal / Shadow Legendaries)
      // =======================================================================
      if (archetype === 'distortion_world') {
        if (t < 1150) targetBar = smooth(0, 240, t) * 13;
        else if (t < 3020) targetBar = 16.5;
        else targetBar = lerp(16.5, 11.5, smooth(3020, 3400, t));

        g.drawImage(getDistortionWorld(), 0, 0);
        // Upward-falling gravity-reversed motes
        for (const m of motes) {
          m.y = (m.y - m.spd * 1.15 * k + CH) % CH;
          f.fillStyle = m.s > 1 ? '#ff94b8' : '#b874e8';
          f.fillRect(m.x | 0, m.y | 0, m.s, m.s);
        }

        // ACT A (0..1150ms): Eerie floating Distortion World -> nascent dark rift crack forms
        if (t < 1150) {
          const u = clamp((t - 380) / 770, 0, 1);
          if (t >= 380) {
            if (!fired.riftSeed) {
              fired.riftSeed = true;
              onAudio('dash');
            }
            const h = Math.round(u * 44);
            line(f, REST_X, 84 - h, REST_X, 84 + h, '#e83868');
            line(f, REST_X + 1, 84 - h, REST_X + 1, 84 + h, '#06030c');
          }
        }
        // ACT B (1150..2280ms): DIMENSIONAL TEAR RIPS OPEN + GLOWING CRIMSON EYES FLARE!
        else if (t < 2280) {
          const u = clamp((t - 1150) / 1130, 0, 1);
          if (!fired.tearOpen) {
            fired.tearOpen = true;
            shake = 9;
            onAudio('boom');
            burst(REST_X, 84, 24, 3.2, { pal: DISTORT_FX, front: true });
          }
          // Jagged widening vertical pitch-black chasm with glowing crimson-magenta rim
          const maxW = Math.round(lerp(4, 34, easeOut(u)));
          const maxH = Math.round(lerp(44, 64, easeOut(u)));
          for (let dy = -maxH; dy <= maxH; dy++) {
            const v = 1 - Math.abs(dy) / maxH;
            const jag = Math.round(Math.sin(dy * 0.35 + t * 0.02) * 3);
            const hw = Math.max(1, Math.round(v * maxW) + jag);
            const Y = 84 + dy;
            line(g, REST_X - hw - 2, Y, REST_X + hw + 2, Y, '#e83868');
            line(g, REST_X - hw - 1, Y, REST_X + hw + 1, Y, '#ff94b8');
            line(g, REST_X - hw, Y, REST_X + hw, Y, '#06030c');
          }
          // Horizontal dimensional glitch bands flickering across rift
          if (Math.random() < 0.4 * k) {
            const gy = 34 + Math.floor(Math.random() * 100);
            line(f, REST_X - 58, gy, REST_X + 58, gy, '#e83868', true);
          }
          // Piercing glowing crimson eyes flare open inside pitch-black chasm!
          if (t >= 1660) {
            if (!fired.eyes) {
              fired.eyes = true;
              onAudio('dash');
              shake = 5;
            }
            rect(f, REST_X - 11, 76, 6, 3, '#ff2850');
            px(f, REST_X - 9, 77, '#ffffff');
            rect(f, REST_X + 5, 76, 6, 3, '#ff2850');
            px(f, REST_X + 7, 77, '#ffffff');
            if (t >= 1860) {
              drawStarGlint(f, REST_X, 77, 1 - (t - 1860) / 420, 1.05, ['#ffffff', '#ff94b8', '#e83868'], DISTORT_FX);
            }
          }
        }
        // ACT C (2280..3020ms): SHADOW FORCE EMERGENCE OUT OF THE TEAR (ZERO JUMP!)
        else if (t < 3020) {
          const u = clamp((t - 2280) / 740, 0, 1);
          const su = easeOut(u);
          if (!fired.emerge) {
            fired.emerge = true;
            shake = 12;
            zoom = 1.07;
            flash = 0.72;
            flashColor = '#ff94b8';
            onAudio('boom');
            for (let i = 0; i < 28; i++) {
              const a = Math.random() * 6.283;
              const sp = 2.0 + Math.random() * 4.4;
              emit({
                kind: 'chunk', x: REST_X + (Math.random() - 0.5) * 44, y: 84 + (Math.random() - 0.5) * 60,
                vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
                grav: -0.04, drag: 0.98, size: 1.6 + Math.random() * 2.4, max: 920,
                pal: ['#ff94b8', '#6a5284', '#34264a', '#120c1e'], front: true,
              });
            }
          }
          // Glowing chasm open behind Giratina
          for (let dy = -60; dy <= 60; dy++) {
            const v = 1 - Math.abs(dy) / 60;
            const hw = Math.max(1, Math.round(v * 34));
            line(g, REST_X - hw - 1, 84 + dy, REST_X + hw + 1, 84 + dy, '#e83868');
            line(g, REST_X - hw, 84 + dy, REST_X + hw, 84 + dy, '#06030c');
          }
          const gy = lerp(84, REST_Y, su);
          const dim = getDims(sprites, lerp(0.56, 1.0, su));
          oval(g, REST_X, FLOOR_Y, 34 * su, 6 * su, (q, b) => (b < (1 - q) * 0.7 ? '#090616' : null));
          if (sprites) drawSpriteCentered(g, sprites.sil, REST_X, gy, dim.w, dim.h);
          else {
            fallbackSpritePhase = 'sil';
            fallbackSpriteY = gy;
          }
        }
        // ACT D–E (3020..4800ms): SHADOW FORCE IMPACT -> FULL COLOR GIRATINA!
        else {
          // Pulsing dimensional chasm lingering behind Giratina
          for (let dy = -52; dy <= 52; dy++) {
            const v = 1 - Math.abs(dy) / 52;
            const hw = Math.max(1, Math.round(v * (24 + Math.sin(t / 140) * 3)));
            line(g, REST_X - hw - 1, 84 + dy, REST_X + hw + 1, 84 + dy, '#9828b8');
            line(g, REST_X - hw, 84 + dy, REST_X + hw, 84 + dy, '#080412');
          }
          if (!fired.impact) {
            fired.impact = true;
            shake = 15;
            zoom = 1.1;
            flash = 1.0;
            flashColor = '#ffd0e4';
            negUntil = t + 140;
            onAudio('impact');
            buildFloorCracks();
            addRing(REST_X, REST_Y, 96, 360, DISTORT_FX, true);
            addRing(REST_X, REST_Y, 62, 280, ['#ffffff', '#ff94b8'], true);
            for (let i = 0; i < 4; i++) gusts.push({ x: REST_X, y: FLOOR_Y, t0: t + i * 90, pal: DISTORT_FX });
            burst(REST_X, REST_Y, 36, 3.8, { pal: DISTORT_FX, kind: 'round', front: true });
          }
          const ck = Math.min(1, (t - 3020) / 160);
          for (const pts of cracks) {
            const cnt = Math.floor((pts.length - 1) * ck);
            for (let i = 0; i < cnt; i++) {
              line(g, pts[i][0], pts[i][1] + 1, pts[i + 1][0], pts[i + 1][1] + 1, '#e83868');
              line(g, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], '#06030c');
            }
          }
          if (t >= 3560 && !fired.roar) {
            fired.roar = true;
            shake = 7;
            onAudio('roar');
            burst(REST_X, REST_Y, 24, 3.4, { pal: DISTORT_FX, front: true });
          }
          if (t >= 3780 && !fired.card) {
            fired.card = true;
            onAudio('card');
            burst(66, 94, 14, 2.2, { pal: DISTORT_FX, front: true });
          }
          const dim = getDims(sprites, 1);
          const bob = Math.sin((t - 3020) / 290) * 2.0;
          oval(g, REST_X, FLOOR_Y, 34, 6, (q, b) => (b < (1 - q) * 0.72 ? '#06030c' : null));
          if (sprites) drawSpriteCentered(g, sprites.color, REST_X, REST_Y + bob, dim.w, dim.h);
          else {
            fallbackSpritePhase = 'color';
            fallbackSpriteY = REST_Y + bob;
          }
        }
      }

      // =======================================================================
      // 2. DRAGONSPIRAL TOWER (Zekrom / Reshiram — Braziers -> Overdrive Bolt)
      // =======================================================================
      else if (archetype === 'dragonspiral_tower') {
        if (t < 1180) targetBar = smooth(0, 240, t) * 13;
        else if (t < 3000) targetBar = 16;
        else targetBar = lerp(16, 11.5, smooth(3000, 3380, t));

        const energized = t >= 1180;
        g.drawImage(getDragonspiralTower(energized), 0, 0);

        // Twin glowing blue-white turbine braziers once lit (t >= 280ms)
        if (t >= 280) {
          if (!fired.braziers) {
            fired.braziers = true;
            shake = 4;
            onAudio('dash');
            for (const bx of [58, 298]) burst(bx, 72, 12, 2.2, { pal: DRAGON_FX, front: true });
          }
          for (const bx of [58, 298]) {
            const fh = 12 + Math.round(Math.sin(t / 70 + bx) * 4);
            disc(f, bx, 72 - fh * 0.3, 8, '#58ccff', 0.45);
            for (let y = 0; y < fh; y++) {
              const hw = Math.max(1, Math.round((1 - y / fh) * 6));
              line(f, bx - hw, 76 - y, bx + hw, 76 - y, y < fh * 0.45 ? '#ffffff' : '#58ccff');
            }
          }
        }

        // ACT A (0..1180ms): Braziers ignite -> azure dragon circuits climb both pillars!
        if (t < 1180) {
          if (t >= 640) {
            if (!fired.circuit) {
              fired.circuit = true;
              onAudio('dash');
            }
            const cu = clamp((t - 640) / 540, 0, 1);
            const cy = Math.round(lerp(118, 22, easeOut(cu)));
            for (const px0 of [134, 280]) {
              line(f, px0, 118, px0, cy, '#58ccff');
              line(f, px0 + 1, 118, px0 + 1, cy, '#ffffff');
            }
          }
        }
        // ACT B (1180..2280ms): OVERDRIVE TURBINE RING CHARGES ABOVE TAO CREST!
        else if (t < 2280) {
          const u = clamp((t - 1180) / 1100, 0, 1);
          if (!fired.overdrive) {
            fired.overdrive = true;
            shake = 6;
            onAudio('boom');
          }
          shake = Math.max(shake, 2 + u * 4.5);
          // Spinning Overdrive plasma core + converging arcs from both pillars & braziers!
          const rCore = 12 + easeOut(u) * 26;
          ringPx(f, REST_X, 76, rCore + 8, 2, '#58ccff', 0.25);
          disc(g, REST_X, 76, rCore * 0.72, '#2878f0', 0.42);
          disc(g, REST_X, 76, rCore * 0.38, '#ffffff', 0.2);
          for (const [sx, sy] of [[134, 52], [280, 52], [58, 72], [298, 72]] as const) {
            if (Math.random() < 0.5) {
              drawPixelBolt(f, sx, sy, REST_X, 76, '#ffffff', '#58ccff', 10, false, Math.floor(t / 30) + sx);
            }
          }
        }
        // ACT C (2280..3000ms): OVERDRIVE DESCENT FROM SKY APEX DIRECTLY ONTO TAO CREST!
        else if (t < 3000) {
          const u = clamp((t - 2280) / 720, 0, 1);
          const su = easeOut(u);
          if (!fired.drop) {
            fired.drop = true;
            shake = 8;
            onAudio('dash');
          }
          const dy = lerp(-28, REST_Y, su);
          // Vertical cyan-white aura pillar enveloping the descent
          for (let y = 0; y < Math.min(CH, Math.round(dy + 20)); y++) {
            const hw = Math.round(lerp(8, 22, su));
            line(g, REST_X - hw, y, REST_X + hw, y, '#2878f0', true);
            line(g, REST_X - Math.floor(hw * 0.5), y, REST_X + Math.floor(hw * 0.5), y, '#d8f8ff', true);
          }
          const dim = getDims(sprites, lerp(0.78, 1.0, su));
          if (su > 0.35) {
            oval(g, REST_X, FLOOR_Y, 34 * su, 6 * su, (q, b) => (b < (1 - q) * 0.68 ? '#182234' : null));
          }
          if (sprites) drawSpriteCentered(g, sprites.sil, REST_X, dy, dim.w, dim.h);
          else {
            fallbackSpritePhase = 'sil';
            fallbackSpriteY = dy;
          }
        }
        // ACT D–E (3000..4800ms): FUSION BOLT / FUSION FLARE IMPACT -> FULL COLOR DRAGON!
        else {
          if (!fired.impact) {
            fired.impact = true;
            shake = 16;
            zoom = 1.1;
            flash = 1.0;
            flashColor = '#dff8ff';
            negUntil = t + 130;
            onAudio('impact');
            buildFloorCracks();
            addRing(REST_X, REST_Y, 96, 360, DRAGON_FX, true);
            for (let i = 0; i < 4; i++) gusts.push({ x: REST_X, y: FLOOR_Y, t0: t + i * 90, pal: DRAGON_FX });
            burst(REST_X, REST_Y, 38, 3.8, { pal: DRAGON_FX, kind: 'round', front: true });
          }
          if (t < 3380) {
            drawPixelBolt(f, REST_X, 0, REST_X, FLOOR_Y, '#ffffff', '#58ccff', 20, true, Math.floor(t / 35));
          }
          const ck = Math.min(1, (t - 3000) / 160);
          for (const pts of cracks) {
            const cnt = Math.floor((pts.length - 1) * ck);
            for (let i = 0; i < cnt; i++) {
              line(g, pts[i][0], pts[i][1] + 1, pts[i + 1][0], pts[i + 1][1] + 1, '#58ccff');
              line(g, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], '#182234');
            }
          }
          if (t >= 3560 && !fired.roar) {
            fired.roar = true;
            shake = 7;
            onAudio('roar');
            burst(REST_X, REST_Y, 26, 3.4, { pal: DRAGON_FX, front: true });
          }
          if (t >= 3780 && !fired.card) {
            fired.card = true;
            onAudio('card');
            burst(66, 94, 14, 2.2, { pal: DRAGON_FX, front: true });
          }
          const dim = getDims(sprites, 1);
          const bob = Math.sin((t - 3000) / 280) * 1.6;
          oval(g, REST_X, FLOOR_Y, 34, 6, (q, b) => (b < (1 - q) * 0.7 ? '#182234' : null));
          if (sprites) drawSpriteCentered(g, sprites.color, REST_X, REST_Y + bob, dim.w, dim.h);
          else {
            fallbackSpritePhase = 'color';
            fallbackSpriteY = REST_Y + bob;
          }
        }
      }

      // =======================================================================
      // 3. HALL OF ORIGIN (Arceus / Royal Guardians — White Void & 18 Type Plates)
      // =======================================================================
      else if (archetype === 'hall_of_origin') {
        if (t < 1280) targetBar = smooth(0, 240, t) * 12.5;
        else if (t < 3040) targetBar = 16;
        else targetBar = lerp(16, 11.5, smooth(3040, 3400, t));

        // ACT A (0..1280ms): Pure White Astral Void -> Primordial Golden Singularity pulses 3 times!
        if (t < 1280) {
          g.drawImage(getOriginVoid(), 0, 0);
          for (const [idx, pt] of [[1, 240], [2, 600], [3, 960]] as const) {
            if (t >= pt && !fired['op' + idx]) {
              fired['op' + idx] = true;
              onAudio('dash');
              addRing(REST_X, 84, 34 + idx * 18, 340, ORIGIN_FX, true);
            }
          }
          const pulse = 0.65 + 0.35 * Math.sin(t / 120);
          drawStarGlint(f, REST_X, 84, pulse, 0.75 + (t / 1280) * 0.55, ['#ffffff', '#fffce0', '#ffe878'], ORIGIN_FX);
        }
        // ACT B (1280..2360ms): ALL 18 TYPE PLATES ORBIT IN 3D HALO & CONVERGE INTO CREATION FLASH!
        else if (t < 2360) {
          const u = clamp((t - 1280) / 1080, 0, 1);
          g.drawImage(getOriginVoid(), 0, 0);
          if (!fired.plates) {
            fired.plates = true;
            onAudio('boom');
            shake = 4;
          }
          // Orbiting radius expands gracefully, then spirals rapidly inward after u = 0.72!
          const radMul = u < 0.72 ? easeOut(u / 0.72) : 1 - easeIn((u - 0.72) / 0.28);
          const rx = 74 * radMul;
          const ry = 26 * radMul;
          const spin = u * u * 9.5;
          for (let i = 0; i < 18; i++) {
            const ang = (i / 18) * 6.283 + spin;
            const pxC = Math.round(REST_X + Math.cos(ang) * rx);
            const pyC = Math.round(84 + Math.sin(ang) * ry);
            const isFront = Math.sin(ang) >= 0;
            const tc = isFront ? f : g;
            rect(tc, pxC - 4, pyC - 3, 8, 6, '#382a10');
            rect(tc, pxC - 3, pyC - 2, 6, 4, PLATE_COLORS[i]);
            px(tc, pxC - 2, pyC - 1, '#ffffff');
          }
          drawStarGlint(f, REST_X, 84, 0.85, 0.9 + u * 0.7, ['#ffffff', '#fffce0', '#ffe878'], ORIGIN_FX);
          // Creation flash ramps smoothly to 1.0 right at t = 2360ms to manifest Hall of Origin!
          if (t >= 2100) {
            const fu = clamp((t - 2100) / 260, 0, 1);
            flash = Math.max(flash, fu);
            flashColor = '#fffce8';
          }
        }
        // ACT C (2360..3040ms): HALL OF ORIGIN MANIFESTS -> DIVINE PILLAR OF LIGHT DESCENT!
        else if (t < 3040) {
          const u = clamp((t - 2360) / 680, 0, 1);
          const su = easeOut(u);
          g.drawImage(getHallOfOrigin(), 0, 0);
          if (!fired.hallBorn) {
            fired.hallBorn = true;
            flash = 1.0;
            flashColor = '#fffce8';
            shake = 6;
            onAudio('dash');
          }
          // Heavenly Pillar of Creation Light shining straight down onto golden dais
          const bw = Math.round(lerp(42, 22, su));
          for (let y = 0; y < 140; y++) {
            for (let x = REST_X - bw; x <= REST_X + bw; x++) {
              const nx = Math.abs(x - REST_X) / Math.max(1, bw);
              if (bay(x, y) < (1 - nx) * 0.65) px(g, x, y, nx < 0.35 ? '#ffffff' : '#ffe878');
            }
          }
          const ay = lerp(46, REST_Y, su);
          const dim = getDims(sprites, lerp(0.76, 1.0, su));
          oval(g, REST_X, FLOOR_Y, 34 * su, 6 * su, (q, b) => (b < (1 - q) * 0.55 ? '#96a8c8' : null));
          if (sprites) drawSpriteCentered(g, sprites.sil, REST_X, ay, dim.w, dim.h);
          else {
            fallbackSpritePhase = 'sil';
            fallbackSpriteY = ay;
          }
        }
        // ACT D–E (3040..4800ms): JUDGMENT RADIANCE -> FULL COLOR ARCEUS IN HALL OF ORIGIN!
        else {
          g.drawImage(getHallOfOrigin(), 0, 0);
          if (!fired.impact) {
            fired.impact = true;
            shake = 13;
            zoom = 1.09;
            flash = 1.0;
            flashColor = '#fffce8';
            negUntil = t + 110;
            onAudio('impact');
            addRing(REST_X, REST_Y, 102, 380, ORIGIN_FX, true);
            addRing(REST_X, REST_Y, 64, 300, ['#ffffff', '#fffce0'], true);
            for (let i = 0; i < 4; i++) gusts.push({ x: REST_X, y: FLOOR_Y, t0: t + i * 90, pal: ORIGIN_FX });
            burst(REST_X, REST_Y, 38, 3.8, { pal: PLATE_COLORS, kind: 'round', front: true });
          }
          // Gentle celestial motes rising in Hall of Origin
          for (const m of motes) {
            m.y = (m.y - m.spd * 0.65 * k + CH) % CH;
            f.fillStyle = m.s > 1 ? '#ffffff' : '#ffe878';
            f.fillRect(m.x | 0, m.y | 0, 1, 1);
          }
          if (t >= 3560 && !fired.roar) {
            fired.roar = true;
            shake = 6;
            onAudio('roar');
            drawStarGlint(f, REST_X, REST_Y - 6, 1.0, 1.3, ['#ffffff', '#fffce0', '#ffe878'], ORIGIN_FX);
            burst(REST_X, REST_Y, 24, 3.2, { pal: ORIGIN_FX, front: true });
          }
          if (t >= 3780 && !fired.card) {
            fired.card = true;
            onAudio('card');
            burst(66, 94, 14, 2.2, { pal: ORIGIN_FX, front: true });
          }
          const dim = getDims(sprites, 1);
          const bob = Math.sin((t - 3040) / 320) * 1.8;
          oval(g, REST_X, FLOOR_Y, 34, 6, (q, b) => (b < (1 - q) * 0.58 ? '#8a9cc0' : null));
          if (sprites) drawSpriteCentered(g, sprites.color, REST_X, REST_Y + bob, dim.w, dim.h);
          else {
            fallbackSpritePhase = 'color';
            fallbackSpriteY = REST_Y + bob;
          }
        }
      }

      // =======================================================================
      // 4. ANCIENT SACRED FOREST (Xerneas / Mew / Celebi / Shaymin — Bloom Wave!)
      // =======================================================================
      else {
        if (t < 1180) targetBar = smooth(0, 240, t) * 12.5;
        else if (t < 3000) targetBar = 15.5;
        else targetBar = lerp(15.5, 11.5, smooth(3000, 3380, t));

        // ACT A (0..1180ms): Hushed Twilight Glade -> Luminous Spirit Orb dances across forest into Tree of Life!
        if (t < 1180) {
          g.drawImage(getAncientForest(false), 0, 0);
          const u = clamp(t / 1140, 0, 1);
          if (!fired.spirit) {
            fired.spirit = true;
            onAudio('dash');
          }
          // Playful figure-8 spirit light emerging from behind left tree -> dancing to Tree of Life roots!
          const ox = lerp(14, REST_X, easeOut(u));
          const oy = lerp(64, 102, u) + Math.sin(u * Math.PI * 3) * -18;
          disc(g, ox, oy, 7, '#ff94d0', 0.45);
          disc(g, ox, oy, 3, '#ffffff');
          if (Math.random() < 0.75 * k) {
            emit({
              x: ox, y: oy, vx: (Math.random() - 0.5) * 0.9, vy: -0.4 - Math.random() * 0.6,
              size: 1.5, max: 460, pal: FOREST_FX, front: true,
            });
          }
          // Framing foreground forest trunks drawn ON TOP so spirit orb naturally emerges from behind left tree!
          g.drawImage(getForestForeground(), 0, 0);
          for (const m of motes) {
            m.y = (m.y - m.spd * 0.45 * k + CH) % CH;
            f.fillStyle = m.s > 1 ? '#d8ffe8' : '#68f0a8';
            f.fillRect(m.x | 0, m.y | 0, 1, 1);
          }
        }
        // ACT B (1180..2250ms): RADIAL LIFE-BLOOM WAVE TRANSFORMS DORMANT GLADE INTO SUNLIT SANCTUARY!
        else if (t < 2250) {
          const u = clamp((t - 1180) / 1070, 0, 1);
          if (!fired.bloom) {
            fired.bloom = true;
            onAudio('boom');
            shake = 5;
            addRing(REST_X, 102, 160, 720, FOREST_FX, true);
          }
          g.drawImage(getAncientForest(false), 0, 0);
          // Expanding circular reveal mask transforming twilight forest into blooming sunlit meadow!
          const rad = easeOut(u) * 265;
          if (rad > 2) {
            g.save();
            g.beginPath();
            g.arc(REST_X, 102, rad, 0, Math.PI * 2);
            g.clip();
            g.drawImage(getAncientForest(true), 0, 0);
            g.restore();
            ringPx(f, REST_X, 102, rad, 2.5, '#d8ffe8', 0.2);
          }
          g.drawImage(getForestForeground(), 0, 0);
          if (Math.random() < 0.85 * k) {
            const ang = Math.random() * 6.283;
            emit({
              x: REST_X + Math.cos(ang) * Math.min(rad, 130),
              y: 102 + Math.sin(ang) * Math.min(rad, 70),
              vx: (Math.random() - 0.5) * 1.4, vy: -0.6 - Math.random() * 1.1,
              size: 1.6, max: 540, pal: FOREST_FX, front: true,
            });
          }
        }
        // ACT C (2250..3000ms): Forest Guardian rises serenely inside blooming rainbow sunbeams!
        else if (t < 3000) {
          const u = clamp((t - 2250) / 750, 0, 1);
          const su = easeOut(u);
          g.drawImage(getAncientForest(true), 0, 0);
          g.drawImage(getForestForeground(), 0, 0);
          const fy = lerp(104, REST_Y, su);
          const dim = getDims(sprites, lerp(0.78, 1.0, su));
          disc(g, REST_X, fy, 24 + su * 18, '#68f0a8', 0.56);
          oval(g, REST_X, FLOOR_Y, 32 * su, 6 * su, (q, b) => (b < (1 - q) * 0.6 ? '#185438' : null));
          if (sprites) drawSpriteCentered(g, sprites.sil, REST_X, fy, dim.w, dim.h);
          else {
            fallbackSpritePhase = 'sil';
            fallbackSpriteY = fy;
          }
          // Orbiting pink & emerald Gracidea petals around rising guardian
          for (let i = 0; i < 6; i++) {
            const ang = (i / 6) * 6.283 + u * 5.2;
            const px0 = REST_X + Math.cos(ang) * (40 - su * 12);
            const py0 = fy + Math.sin(ang) * 14;
            rect(f, px0, py0, 2, 2, i % 2 === 0 ? '#ff94d0' : '#d8ffe8');
          }
        }
        // ACT D–E (3000..4800ms): GEOMANCY / LIFE BLOOM RADIANCE -> FULL COLOR FOREST GUARDIAN!
        else {
          g.drawImage(getAncientForest(true), 0, 0);
          g.drawImage(getForestForeground(), 0, 0);
          if (!fired.impact) {
            fired.impact = true;
            shake = 11;
            zoom = 1.08;
            flash = 0.95;
            flashColor = '#eafff2';
            negUntil = t + 100;
            onAudio('impact');
            addRing(REST_X, REST_Y, 96, 380, FOREST_FX, true);
            addRing(REST_X, REST_Y, 60, 290, ['#ffffff', '#ff94d0', '#68d4ff'], true);
            for (let i = 0; i < 3; i++) gusts.push({ x: REST_X, y: FLOOR_Y, t0: t + i * 95, pal: FOREST_FX });
            burst(REST_X, REST_Y, 36, 3.6, { pal: FOREST_FX, kind: 'round', front: true });
          }
          // Floating sunlit pollen & pink petals across glade
          for (const m of motes) {
            m.x = (m.x + Math.sin(t / 300 + m.y * 0.1) * 0.4 * k + CW) % CW;
            m.y = (m.y - m.spd * 0.55 * k + CH) % CH;
            f.fillStyle = m.s > 1 ? '#ff94d0' : '#f4ffd8';
            f.fillRect(m.x | 0, m.y | 0, m.s, 1);
          }
          if (t >= 3540 && !fired.roar) {
            fired.roar = true;
            shake = 6;
            onAudio('roar');
            drawStarGlint(f, REST_X, REST_Y - 12, 1.0, 1.2, ['#ffffff', '#d8ffe8', '#ff94d0'], FOREST_FX);
            burst(REST_X, REST_Y, 22, 3.0, { pal: FOREST_FX, front: true });
          }
          if (t >= 3760 && !fired.card) {
            fired.card = true;
            onAudio('card');
            burst(66, 94, 14, 2.2, { pal: FOREST_FX, front: true });
          }
          const dim = getDims(sprites, 1);
          const bob = Math.sin((t - 3000) / 300) * 1.6;
          oval(g, REST_X, FLOOR_Y, 32, 6, (q, b) => (b < (1 - q) * 0.62 ? '#185438' : null));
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
