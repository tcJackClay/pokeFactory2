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
  drawSpriteCentered,
  type SpriteVariants,
} from './legendaryIntroPixelCore';

export type Batch1Archetype =
  | 'gene_lab'
  | 'power_plant'
  | 'seafoam_glacier'
  | 'spear_pillar_time'
  | 'spear_pillar_space';

export type Batch1AudioEvent = 'dash' | 'boom' | 'impact' | 'roar' | 'card';

export interface Batch1FrameOutput {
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

export interface Batch1Controller {
  step: (
    dtMs: number,
    bgCtx: CanvasRenderingContext2D,
    fgCtx: CanvasRenderingContext2D,
    sprites: SpriteVariants | null,
    onAudio: (ev: Batch1AudioEvent) => void
  ) => Batch1FrameOutput;
  isDone: () => boolean;
  drawInspectStill?: (ctx: CanvasRenderingContext2D, which: number) => void;
}

const PSY_FX = ['#fff2ff', '#f0b8ff', '#d074ff', '#9c3ee8', '#5c1ca8', '#2a0c58'];
const LAB_FLUID = ['#e8fff8', '#98ffe6', '#46d8bc', '#20988a', '#125a58'];
const ELEC_FX = ['#ffffff', '#fff8b8', '#ffe048', '#f59e0b', '#38bdf8'];
const ICE_FX = ['#ffffff', '#e6fbff', '#9ee8ff', '#58c4f4', '#2c84c8'];
const TIME_FX = ['#ffffff', '#d8f4ff', '#68ccff', '#2888e8', '#14449c'];
const SPACE_FX = ['#ffffff', '#ffe4f8', '#ff88d4', '#c848b8', '#6a1a7c'];
const STORM_CLOUD = ['#98aec8', '#6e84a6', '#485a7c', '#2b3854', '#182034'];

const MARBLE_MASONRY = { hi: '#ffffff', lit: '#eef2fa', mid: '#d0d8ec', sh: '#a4b2d0', dark: '#6d7c9e' };
const NIGHT_MARBLE = { hi: '#d6e2ff', lit: '#a6b8e0', mid: '#788ab8', sh: '#4f5f8c', dark: '#2d385c' };
const FACTORY_MASONRY = { hi: '#6a7894', lit: '#505e78', mid: '#3a465e', sh: '#283044', dark: '#181e2c' };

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
// 1. GENE LAB (Cinnabar Pokémon Mansion Cloning Lab — Intact -> Ruined Breakout)
// =============================================================================

function drawLabShell(sc: CanvasRenderingContext2D, broken: boolean): void {
  // Clinical tiled steel-teal laboratory walls
  drawGradientSky(sc, broken ? ['#161220', '#201a2e', '#262038', '#1a1828'] : ['#141d28', '#1c2a38', '#243646', '#1c2b38'], 0, 126);
  // Steel wall panel seams & rivets
  for (let x = 24; x < CW; x += 48) {
    line(sc, x, 16, x, 126, '#101820');
    line(sc, x + 1, 16, x + 1, 126, broken ? '#3b334f' : '#364b5e');
  }
  line(sc, 0, 48, CW - 1, 48, '#121b24');
  line(sc, 0, 49, CW - 1, 49, broken ? '#3a324e' : '#34485c');

  // Overhead lab pipes & industrial conduits
  rect(sc, 0, 14, CW, 7, '#2d3f52');
  line(sc, 0, 15, CW - 1, 15, '#526b84');
  line(sc, 0, 20, CW - 1, 20, '#101820');
  for (let x = 18; x < CW; x += 36) rect(sc, x, 13, 5, 9, '#465d74');

  // Red alarm beacons mounted on left & right upper walls
  for (const bx of [52, 290]) {
    rect(sc, bx - 6, 22, 12, 5, '#465d74');
    rect(sc, bx - 4, 27, 8, 6, broken ? '#ef4444' : '#581c24');
    px(sc, bx - 2, 28, broken ? '#fecaca' : '#991b1b');
  }

  // Left laboratory computer console bank (x = 12..126, clear of central stasis tank at x = 214)
  rect(sc, 14, 56, 110, 50, '#263648');
  rect(sc, 16, 58, 106, 46, '#141e28');
  // Monitor 1: green vital ECG waveform
  rect(sc, 20, 62, 32, 24, broken ? '#3a141c' : '#0c2c2a');
  if (!broken) {
    line(sc, 22, 75, 29, 75, '#4be89a');
    line(sc, 29, 75, 33, 66, '#98ffe6');
    line(sc, 33, 66, 37, 82, '#4be89a');
    line(sc, 37, 82, 41, 73, '#4be89a');
    line(sc, 41, 73, 50, 73, '#4be89a');
  } else {
    line(sc, 22, 64, 48, 84, '#ef4444');
    line(sc, 48, 64, 22, 84, '#ef4444');
  }
  // Monitor 2: cyan DNA double-helix readout
  rect(sc, 56, 62, 32, 24, broken ? '#2a1220' : '#0e2438');
  for (let i = 0; i < 18; i += 2) {
    const o = Math.round(Math.sin(i * 0.52) * 7);
    px(sc, 72 + o, 65 + i, broken ? '#f43f5e' : '#7ad8ff');
    px(sc, 72 - o, 65 + i, broken ? '#fb7185' : '#4be89a');
  }
  // Monitor 3: containment pressure bar graph
  rect(sc, 92, 62, 26, 24, broken ? '#2a101c' : '#102234');
  for (let i = 0; i < 4; i++) {
    const bh = broken ? 4 + (i % 2) * 3 : 8 + i * 3;
    rect(sc, 95 + i * 5, 84 - bh, 3, bh, broken ? '#ef4444' : i === 3 ? '#facc15' : '#4be89a');
  }
  // Slanted control desk + illuminated console keys
  rect(sc, 12, 102, 114, 24, '#36495c');
  line(sc, 12, 102, 125, 102, '#627d96');
  for (let x = 18; x < 118; x += 6) {
    rect(sc, x, 106, 4, 3, broken ? (x % 12 === 0 ? '#ef4444' : '#3a2234') : x % 12 === 0 ? '#4be89a' : '#facc15');
  }

  // Right data server rack (x = 272..312)
  rect(sc, 272, 54, 40, 72, '#223040');
  line(sc, 272, 54, 311, 54, '#506880');
  for (let y = 60; y < 118; y += 9) {
    rect(sc, 276, y, 32, 6, '#121a24');
    px(sc, 279, y + 2, broken ? '#ef4444' : '#4be89a');
    px(sc, 283, y + 2, y % 18 === 0 ? '#38bdf8' : '#facc15');
  }

  // Steel laboratory floor grating (y = 126..180)
  rect(sc, 0, 126, CW, 4, '#4e657c');
  line(sc, 0, 126, CW - 1, 126, '#84a0bc');
  for (let y = 130; y < CH; y++) {
    sc.fillStyle = y < 148 ? '#243242' : '#18222e';
    sc.fillRect(0, y, CW, 1);
    if (y % 4 === 0) line(sc, 0, y, CW - 1, y, '#101820');
  }
  for (let i = -4; i <= 5; i++) line(sc, 160 + i * 38, 128, 160 + i * 74, CH - 1, '#101820');

  // Heavy power cables feeding the cloning stasis tank aligned at REST_X (tx = 214)
  const tx = 214;
  for (const [cx0, cy0, cx1, cy1] of [[126, 94, tx - 34, 118], [126, 42, tx - 30, 32], [272, 92, tx + 34, 118], [272, 42, tx + 30, 32]]) {
    line(sc, cx0, cy0, cx1, cy1, '#10161e');
    line(sc, cx0, cy0 - 1, cx1, cy1 - 1, '#465d74');
  }

  // Towering cylindrical green-cyan cloning stasis tank (x = 176..252, y = 24..138)
  rect(sc, tx - 44, 22, 88, 12, '#3a4e64');
  rect(sc, tx - 42, 23, 84, 3, '#7290ad');
  rect(sc, tx - 44, 124, 88, 14, '#3a4e64');
  rect(sc, tx - 42, 125, 84, 3, '#7290ad');
  drawGoldFrieze(sc, tx - 40, 130, 80, '#141e28', '#fde047', '#f59e0b', '#141e28');

  if (!broken) {
    // Intact luminous emerald-cyan fluid cylinder
    for (let x = tx - 38; x <= tx + 38; x++) {
      const nx = (x - tx) / 38;
      const col = Math.abs(nx) < 0.45 ? '#36b8a6' : Math.abs(nx) < 0.78 ? '#208a80' : '#125656';
      line(sc, x, 34, x, 124, col);
    }
    line(sc, tx - 38, 34, tx - 38, 124, '#98ffe6');
    line(sc, tx + 38, 34, tx + 38, 124, '#10383a');
  } else {
    // Shattered empty tank with jagged glass shards along top/bottom rims & spilled nutrient puddle
    rect(sc, tx - 38, 34, 76, 90, '#101420');
    for (let x = tx - 38; x <= tx + 38; x += 6) {
      const h1 = 4 + ((x * 13) % 9);
      const h2 = 5 + ((x * 17) % 10);
      line(sc, x, 34, x + 3, 34 + h1, '#98ffe6');
      line(sc, x, 124, x + 2, 124 - h2, '#98ffe6');
    }
    oval(sc, tx, 146, 66, 12, (q, b) => (b < (1 - q) * 0.85 ? (q < 0.4 ? '#46d8bc' : '#1c7872') : null));
  }
}

function getLabIntact(): HTMLCanvasElement {
  return cached('lab_intact_v2', (sc) => drawLabShell(sc, false));
}

function getLabBroken(): HTMLCanvasElement {
  return cached('lab_broken_v2', (sc) => drawLabShell(sc, true));
}

// =============================================================================
// 2. KANTO POWER PLANT (Abandoned Industrial Turbine Hall -> Power Surge)
// =============================================================================

function drawPowerPlant(sc: CanvasRenderingContext2D, litLevel: number): void {
  // Weathered corrugated factory walls
  const dark = litLevel <= 0;
  drawGradientSky(sc, dark ? ['#0b0f1a', '#121828', '#1a2236'] : ['#1a243a', '#263452', '#344668'], 0, 126);

  // Tall arched industrial factory windows showing churning storm clouds outside!
  for (const wx of [44, 134, 224]) {
    rect(sc, wx, 24, 52, 66, dark ? '#10182a' : '#1c2c4a');
    cloudPuff(sc, wx + 26, 48, 18, wx * 0.1, 0, STORM_CLOUD);
    // Iron window mullions (3x3 industrial grid)
    line(sc, wx + 17, 24, wx + 17, 90, '#121824');
    line(sc, wx + 34, 24, wx + 34, 90, '#121824');
    line(sc, wx, 46, wx + 52, 46, '#121824');
    line(sc, wx, 68, wx + 52, 68, '#121824');
    rect(sc, wx - 2, 22, 56, 3, '#465470');
    rect(sc, wx - 2, 90, 56, 3, '#465470');
  }

  // Left & Right heavy industrial electrical turbines & copper transformer coils
  for (const [tx, side] of [[6, -1], [274, 1]] as const) {
    rect(sc, tx, 54, 40, 74, dark ? '#1c2434' : '#323e54');
    line(sc, tx, 54, tx + 39, 54, dark ? '#3a465e' : '#788ab0');
    // Copper dynamo coils
    for (let y = 62; y < 114; y += 8) {
      rect(sc, tx + 4, y, 32, 5, dark ? '#4c3024' : '#b86834');
      line(sc, tx + 4, y, tx + 35, y, dark ? '#6e4434' : '#f4a862');
    }
    // Rotor hub
    disc(sc, tx + (side < 0 ? 34 : 6), 88, 9, dark ? '#2a3448' : '#687898');
    disc(sc, tx + (side < 0 ? 34 : 6), 88, 4, litLevel > 0 ? '#ffe048' : '#181e2c');
  }

  // Overhead steel conduit pipe + 4 hanging industrial neon tube lamps!
  rect(sc, 0, 16, CW, 5, dark ? '#222a3a' : '#4a5a78');
  line(sc, 0, 16, CW - 1, 16, dark ? '#3a465e' : '#869cc4');
  const lamps = [68, 130, 192, 254];
  lamps.forEach((lx, idx) => {
    const on = idx < litLevel;
    line(sc, lx, 21, lx, 28, '#4a5a78');
    rect(sc, lx - 12, 28, 24, 4, '#323e54');
    rect(sc, lx - 10, 32, 20, 3, on ? '#ffffff' : '#242e40');
    if (on) {
      // Dithered bright neon cone of light hitting the factory floor
      oval(sc, lx, 62, 28, 36, (q, b) => (b < (1 - q) * 0.42 ? '#d8f4ff' : null));
      oval(sc, lx, 140, 30, 9, (q, b) => (b < (1 - q) * 0.48 ? '#94b8dc' : null));
    }
  });

  // Oil-stained concrete factory floor with yellow-black hazard stripes!
  rect(sc, 0, 124, CW, 5, '#181e2c');
  for (let x = 0; x < CW; x += 12) {
    rect(sc, x, 125, 6, 3, dark ? '#685820' : '#facc15');
  }
  fillMasonry(sc, 0, 129, CW, CH - 129, FACTORY_MASONRY, 20, 10);
  if (dark) {
    for (let y = 129; y < CH; y++) {
      for (let x = 0; x < CW; x++) if (bay(x, y) < 0.55) px(sc, x, y, '#0c101c');
    }
  }
}

function getPowerPlant(lit: number): HTMLCanvasElement {
  return cached(`power_plant_${lit}`, (sc) => drawPowerPlant(sc, lit));
}

// =============================================================================
// 3. SEAFOAM ISLANDS MOONLIT ICE SEA (Open Ice Floes -> Completely Frozen Sea)
// =============================================================================

function drawSeafoamScene(sc: CanvasRenderingContext2D, frozen: boolean): void {
  // Nocturnal arctic indigo sky
  drawGradientSky(sc, ['#081228', '#102248', '#1c3a6e', '#2c5894', '#467cb4'], 0, 108);
  // Twinkling winter stars
  for (let i = 0; i < 40; i++) {
    px(sc, (i * 83 + 17) % CW, 12 + ((i * 31 + 5) % 86), i % 4 === 0 ? '#ffffff' : '#a8d4fc');
  }
  // Luminous full moon over Seafoam horizon (cx = 104, cy = 44)
  disc(sc, 104, 44, 24, '#88c8f8', 0.72);
  disc(sc, 104, 44, 15, '#e6f8ff');
  disc(sc, 102, 42, 13, '#ffffff');
  oval(sc, 108, 46, 5, 4, (_q, b) => (b < 0.6 ? '#cde8fc' : null));

  // Horizon ocean vs completely frozen Seafoam glacier deck (y = 106..180)
  if (!frozen) {
    for (let y = 106; y < CH; y++) {
      const u = (y - 106) / (CH - 106);
      sc.fillStyle = u < 0.35 ? '#122c5a' : u < 0.7 ? '#0d2046' : '#081632';
      sc.fillRect(0, y, CW, 1);
      const mw = 14 + u * 26;
      if (y % 2 === 0) line(sc, 104 - mw * 0.5, y, 104 + mw * 0.5, y, '#88c8f8', true);
    }
    for (const [fx, fy, rx, ry] of [[66, 134, 26, 6], [176, 126, 30, 6], [248, 150, 34, 8], [118, 162, 28, 7]]) {
      oval(sc, fx, fy, rx, ry, (q, b, _nx, ny) => (ny < 0 ? (b < 0.5 ? '#ffffff' : '#d8f6ff') : '#58a8dc'));
    }
  } else {
    for (let y = 106; y < CH; y++) {
      const u = (y - 106) / (CH - 106);
      sc.fillStyle = u < 0.25 ? '#e6fbff' : u < 0.65 ? '#a4e4fc' : '#64b8ec';
      sc.fillRect(0, y, CW, 1);
      for (let x = 0; x < CW; x++) if (bay(x, y) < 0.22) px(sc, x, y, u < 0.45 ? '#ffffff' : '#82d4f8');
    }
    line(sc, 0, 106, CW - 1, 106, '#ffffff');
    for (let i = -3; i <= 5; i++) {
      line(sc, 150 + i * 38, 108, 150 + i * 74, CH - 1, '#3b8ac8');
      line(sc, 151 + i * 38, 108, 151 + i * 74, CH - 1, '#ffffff');
    }
    for (const [ix, ih] of [[56, 32], [264, 36], [148, 22]]) {
      for (let y = 0; y < ih; y++) {
        const hw = Math.max(1, Math.round((y / ih) * 7));
        line(sc, ix - hw, 114 - ih + y, ix, 114 - ih + y, '#ffffff');
        line(sc, ix, 114 - ih + y, ix + hw, 114 - ih + y, '#58c4f4');
      }
    }
  }
}

function getSeafoamCliffs(): HTMLCanvasElement {
  return cached('seafoam_cliffs_fg_v2', (sc) => {
    // Natural jagged glacial sea-cave rock walls framing left & right edges (occludes distant sky!)
    for (let y = 0; y < 134; y++) {
      const waveL = Math.round(Math.sin(y * 0.08) * 6 + Math.cos(y * 0.21) * 4 + (y < 24 ? (24 - y) * 0.45 : 0));
      const edgeL = clamp(38 + waveL, 26, 54);
      const waveR = Math.round(Math.cos(y * 0.075 + 1.2) * 6 + Math.sin(y * 0.19) * 4 + (y < 24 ? (24 - y) * 0.45 : 0));
      const edgeR = clamp(CW - 38 - waveR, CW - 54, CW - 26);

      // Left rocky cave wall with stratified ice-lit inner rim
      for (let x = 0; x < edgeL; x++) {
        const dist = edgeL - x;
        const strata = ((x * 3 + y * 5) % 19 < 4) ? 1 : 0;
        const col =
          dist <= 1
            ? '#8ec8f4'
            : dist <= 4
              ? (bay(x, y) < 0.45 ? '#486894' : '#2a4068')
              : dist <= 12
                ? (strata ? '#2c426a' : '#1c2b48')
                : (bay(x, y) < 0.35 ? '#16223a' : '#0f172a');
        px(sc, x, y, col);
      }

      // Right rocky cave wall with stratified ice-lit inner rim
      for (let x = edgeR; x < CW; x++) {
        const dist = x - edgeR;
        const strata = ((x * 3 + y * 5) % 19 < 4) ? 1 : 0;
        const col =
          dist <= 1
            ? '#8ec8f4'
            : dist <= 4
              ? (bay(x, y) < 0.45 ? '#486894' : '#2a4068')
              : dist <= 12
                ? (strata ? '#2c426a' : '#1c2b48')
                : (bay(x, y) < 0.35 ? '#16223a' : '#0f172a');
        px(sc, x, y, col);
      }
    }
    // Natural hanging icicle clusters along upper cave mouth ceiling corners
    for (const [startX, count] of [[4, 7], [CW - 48, 7]] as const) {
      for (let i = 0; i < count; i++) {
        const ix = startX + i * 6;
        const ih = 8 + ((i * 7) % 14);
        line(sc, ix, 0, ix, ih, '#e6fbff');
        line(sc, ix + 1, 0, ix + 1, Math.max(3, ih - 4), '#74ccf8');
      }
    }
  });
}

function getSeafoamOpen(): HTMLCanvasElement {
  return cached('seafoam_open_v2', (sc) => drawSeafoamScene(sc, false));
}

function getSeafoamFrozen(): HTMLCanvasElement {
  return cached('seafoam_frozen_v2', (sc) => drawSeafoamScene(sc, true));
}

// =============================================================================
// 4 & 5. MT. CORONET SPEAR PILLAR (Dialga Day/Time & Palkia Night/Space)
// =============================================================================

function drawSpearPillar(sc: CanvasRenderingContext2D, mode: 'day' | 'dusk' | 'night'): void {
  const sky =
    mode === 'day'
      ? ['#3674c8', '#5498e4', '#82c2f6', '#b8e0fc', '#e2f4ff']
      : mode === 'dusk'
        ? ['#241848', '#522868', '#963c68', '#d66858', '#f6b078']
        : ['#07091a', '#101634', '#1c2656', '#2c3a78', '#425090'];
  drawGradientSky(sc, sky, 0, 126);

  if (mode === 'night') {
    for (let i = 0; i < 48; i++) {
      px(sc, (i * 73 + 11) % CW, 10 + ((i * 29 + 7) % 102), i % 4 === 0 ? '#ffe4f8' : '#ffffff');
    }
  }

  // Distant snowy Mt. Coronet mountain peaks along horizon
  const mCol = mode === 'night' ? '#243054' : mode === 'dusk' ? '#5c4266' : '#6c8eb8';
  const mSnow = mode === 'night' ? '#a6bce0' : mode === 'dusk' ? '#f6d2c2' : '#ffffff';
  for (const [mx, mw, mh] of [[40, 96, 36], [134, 110, 44], [254, 104, 40]]) {
    for (let y = 0; y < mh; y++) {
      const hw = Math.round((y / mh) * (mw / 2));
      const Y = 124 - mh + y;
      line(sc, mx - hw, Y, mx + hw, Y, y < mh * 0.35 ? mSnow : mCol);
    }
  }

  const masonry = mode === 'night' ? NIGHT_MARBLE : MARBLE_MASONRY;

  // Iconic Greco-Sinnoh fluted marble columns of Spear Pillar (intact + snapped ruins!)
  const cols: readonly [number, number, number, boolean][] = [
    [22, 34, 16, true],
    [56, 52, 14, false],
    [94, 72, 12, false],
    [172, 38, 16, true],
    [244, 38, 16, true],
    [282, 54, 14, false],
  ];
  for (const [cx, cy, cw, intact] of cols) {
    fillMasonry(sc, cx, cy, cw, 124 - cy, masonry, 7, 7);
    // Vertical Greco fluting grooves
    line(sc, cx + 4, cy + 4, cx + 4, 122, masonry.dark);
    line(sc, cx + cw - 5, cy + 4, cx + cw - 5, 122, masonry.dark);
    if (intact) {
      rect(sc, cx - 3, cy - 4, cw + 6, 5, masonry.hi);
      drawGoldFrieze(sc, cx - 2, cy + 2, cw + 4, '#242c44', '#fff698', '#edc028', '#68ccff');
    } else {
      // Jagged broken pillar top
      rect(sc, cx + Math.floor(cw / 2), cy, Math.ceil(cw / 2), 6, sky[3]);
    }
    // Marble plinth base
    rect(sc, cx - 3, 118, cw + 6, 6, masonry.lit);
    line(sc, cx - 3, 118, cx + cw + 2, 118, masonry.hi);
  }

  // Broad ancient cracked Spear Pillar stone plaza deck (y = 122..180)
  rect(sc, 0, 122, CW, 4, masonry.hi);
  fillMasonry(sc, 0, 126, CW, CH - 126, masonry, 20, 9);
  // Central Sinnoh stepped altar dais under landing point (x = 214)
  oval(sc, 214, 140, 52, 11, (q) => (q > 0.82 ? masonry.hi : q > 0.72 ? masonry.dark : null));
}

function getSpearPillar(mode: 'day' | 'dusk' | 'night'): HTMLCanvasElement {
  return cached(`spear_${mode}`, (sc) => drawSpearPillar(sc, mode));
}

// =============================================================================
// BATCH 1 PIXEL-ART CHOREOGRAPHY CONTROLLER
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

export function createBatch1Controller(archetype: Batch1Archetype): Batch1Controller {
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

  // Shared pre-seeded snowflakes / bubbles / floating cave rocks
  const flakes = Array.from({ length: 44 }, (_, i) => ({
    x: (i * 71 + 13) % CW,
    y: (i * 43 + 7) % CH,
    spd: 0.7 + (i % 4) * 0.45,
    s: i % 5 === 0 ? 2 : 1,
  }));
  const floatRocks = Array.from({ length: 14 }, (_, i) => ({
    x: 24 + ((i * 23) % 276),
    y: 126 + (i % 4) * 10,
    vy: 0,
    sz: 2 + (i % 3),
    phase: i * 0.9,
  }));

  const emit = (o: Partial<Particle> & { x: number; y: number }) => {
    if (parts.length > 260) parts.shift();
    parts.push({
      vx: 0, vy: 0, life: 0, max: 440, size: 1, grav: 0, drag: 0.96,
      pal: PSY_FX, kind: 'spark', front: false, ...o,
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
      if (archetype === 'gene_lab') {
        ctx.drawImage(which === 0 ? getLabIntact() : getLabBroken(), 0, 0);
      } else if (archetype === 'power_plant') {
        ctx.drawImage(getPowerPlant(which === 0 ? 0 : 4), 0, 0);
      } else if (archetype === 'seafoam_glacier') {
        ctx.drawImage(which === 0 ? getSeafoamOpen() : getSeafoamFrozen(), 0, 0);
        ctx.drawImage(getSeafoamCliffs(), 0, 0);
      } else if (archetype === 'spear_pillar_time') {
        ctx.drawImage(getSpearPillar(which === 0 ? 'day' : 'dusk'), 0, 0);
      } else {
        ctx.drawImage(getSpearPillar('night'), 0, 0);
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
      // 1. GENE LAB (Cinnabar Cloning Lab Breakout — Continuous Single Stage!)
      // =======================================================================
      if (archetype === 'gene_lab') {
        if (t < 1880) targetBar = smooth(0, 240, t) * 13;
        else if (t < 3120) targetBar = 15.5;
        else targetBar = lerp(15.5, 11.5, smooth(3120, 3520, t));

        const TX = REST_X;
        const TY = 78;

        // ACT A–B (0..1880ms): Intact Cinnabar Lab -> Red Alarms -> 3 Glass Cracks -> Psychic Eyes Open
        if (t < 1880) {
          g.drawImage(getLabIntact(), 0, 0);
          // Rising emerald nutrient bubbles inside tank
          for (let i = 0; i < 16; i++) {
            const bx = TX - 24 + ((i * 19) % 48);
            const by = 120 - ((i * 17 + t * 0.03) % 82);
            px(g, bx, by, '#e8fff8');
            if (i % 3 === 0) px(g, bx + 1, by, '#98ffe6');
          }
          // Mewtwo floating calmly completely inside tank aligned at TX = REST_X
          const dim = getDims(sprites, 0.68);
          const floatY = TY + Math.sin(t / 280) * 2.5;
          if (sprites) {
            g.globalAlpha = 0.82;
            drawSpriteCentered(g, sprites.sil, TX, floatY, dim.w, dim.h);
            g.globalAlpha = 1;
          } else {
            fallbackSpritePhase = 'sil';
            fallbackSpriteX = TX;
            fallbackSpriteY = floatY;
          }
          // Glass reflections & nutrient tint drawn OVER Mewtwo so it truly sits behind curved tank glass!
          rect(g, TX - 30, 35, 3, 88, '#98ffe6');
          rect(g, TX - 24, 35, 1, 88, '#e8fff8');
          rect(g, TX + 27, 35, 2, 88, '#4be8c8');

          if (t >= 940) {
            const alarmOn = Math.floor((t - 940) / 140) % 2 === 0;
            if (alarmOn) {
              for (const bx of [52, 290]) disc(f, bx, 30, 22, '#ef4444', 0.62);
            }
            for (const [idx, ct] of [[1, 1020], [2, 1320], [3, 1600]] as const) {
              if (t >= ct && !fired['ck' + idx]) {
                fired['ck' + idx] = true;
                shake = 3.5 + idx * 2;
                onAudio('dash');
              }
            }
            const crackStage = t >= 1600 ? 3 : t >= 1320 ? 2 : t >= 1020 ? 1 : 0;
            if (crackStage >= 1) {
              line(f, TX - 6, 70, TX - 26, 52, '#ffffff');
              line(f, TX - 6, 70, TX + 18, 62, '#e8fff8');
            }
            if (crackStage >= 2) {
              line(f, TX - 6, 70, TX + 26, 94, '#ffffff');
              line(f, TX - 6, 70, TX - 28, 104, '#98ffe6');
            }
            if (crackStage >= 3) {
              line(f, TX + 8, 54, TX + 30, 40, '#ffffff');
              line(f, TX - 12, 86, TX + 12, 118, '#ffffff');
              drawStarGlint(f, TX - 4, floatY - 12, 0.75, 1.0, ['#ffffff', '#f0b8ff', '#d074ff'], PSY_FX);
            }
          }
        }
        // ACT C (1880..2980ms): TANK SHATTERS -> TELEKINESIS LIFTS LAB WRECKAGE -> AURA SURGE!
        else if (t < 2980) {
          g.drawImage(getLabBroken(), 0, 0);
          if (!fired.shatter) {
            fired.shatter = true;
            shake = 14;
            zoom = 1.08;
            flash = 0.95;
            flashColor = '#e8fff8';
            onAudio('boom');
            for (let i = 0; i < 36; i++) {
              const a = Math.random() * 6.283;
              const sp = 2.0 + Math.random() * 4.8;
              emit({
                kind: 'chunk', x: TX + (Math.random() - 0.5) * 44, y: TY + (Math.random() - 0.5) * 56,
                vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1.5,
                grav: 0.2, drag: 0.98, size: 1.4 + Math.random() * 2.4, max: 950,
                floor: 142 + Math.random() * 22, bounces: 0,
                pal: LAB_FLUID, front: true,
              });
            }
            burst(TX, TY, 24, 3.2, { pal: PSY_FX, front: true });
          }
          // Alarm beacons still blinking red in ruined lab
          if (Math.floor((t - 1880) / 180) % 2 === 0) {
            for (const bx of [52, 290]) disc(f, bx, 30, 20, '#ef4444', 0.68);
          }
          // Sparking severed lab cables
          if (Math.random() < 0.42 * k) {
            const sx = Math.random() < 0.5 ? TX - 34 : TX + 34;
            drawPixelBolt(f, sx, 34, sx + (Math.random() - 0.5) * 26, 62, '#ffffff', '#ffe048', 8, false, Math.floor(t / 30));
          }
          // Telekinesis lifts shattered steel & glass lab debris slowly upward ringed in violet!
          for (const r of floatRocks) {
            r.vy = lerp(r.vy, -0.58, 0.08 * k);
            r.y = Math.max(26, r.y + r.vy * k);
            disc(g, r.x, r.y, r.sz + 1, '#d074ff', 0.45);
            disc(g, r.x, r.y, r.sz, '#465d74');
            px(g, r.x - 1, r.y - 1, '#98ffe6');
          }
          // Continuous smooth emergence right in place (x stays 214, y: startY -> REST_Y, sc: 0.76 -> 1.0)
          const uOut = easeOut(clamp((t - 1880) / 860, 0, 1));
          const startY = TY + Math.sin(1880 / 280) * 2.5;
          const curY = lerp(startY, REST_Y, uOut);
          const curSc = lerp(0.68, 1.0, uOut);
          const dim = getDims(sprites, curSc);
          disc(g, TX, curY, 24 + uOut * 22, '#9c3ee8', 0.58);
          oval(g, TX, FLOOR_Y, 30 * uOut, 6 * uOut, (q, b) => (b < (1 - q) * 0.65 ? '#10182a' : null));
          if (sprites) drawSpriteCentered(g, sprites.sil, TX, curY, dim.w, dim.h);
          else {
            fallbackSpritePhase = 'sil';
            fallbackSpriteX = TX;
            fallbackSpriteY = curY;
          }
          if (t >= 2560) {
            drawStarGlint(f, TX - 6, curY - 16, 0.5 + 0.5 * Math.sin(t / 80), 1.0, ['#ffffff', '#f0b8ff', '#d074ff'], PSY_FX);
          }
        }
        // ACT D–E (2980..4800ms): PSYSTRIKE TELEKINETIC BLAST IN RUINED LAB -> FULL COLOR MEWTWO!
        else {
          g.drawImage(getLabBroken(), 0, 0);
          if (!fired.impact) {
            fired.impact = true;
            shake = 15;
            zoom = 1.1;
            flash = 1.0;
            flashColor = '#f4d8ff';
            negUntil = t + 130;
            onAudio('impact');
            buildFloorCracks();
            addRing(REST_X, REST_Y, 92, 360, PSY_FX, true);
            addRing(REST_X, REST_Y, 58, 280, ['#ffffff', '#f0b8ff'], true);
            for (let i = 0; i < 3; i++) gusts.push({ x: REST_X, y: FLOOR_Y, t0: t + i * 95, pal: PSY_FX });
            burst(REST_X, REST_Y, 36, 3.8, { pal: PSY_FX, kind: 'round', front: true });
          }
          // Levitated lab wreckage drops heavily back down after Psystrike blast
          for (const r of floatRocks) {
            r.y += 2.6 * k;
            if (r.y < CH) {
              disc(g, r.x, r.y, r.sz, '#465d74');
              px(g, r.x - 1, r.y - 1, '#f0b8ff');
            }
          }
          // Floor shockwave cracks under shattered tank pedestal
          const ck = Math.min(1, (t - 2980) / 160);
          for (const pts of cracks) {
            const cnt = Math.floor((pts.length - 1) * ck);
            for (let i = 0; i < cnt; i++) {
              line(g, pts[i][0], pts[i][1] + 1, pts[i + 1][0], pts[i + 1][1] + 1, '#d074ff');
              line(g, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], '#101420');
            }
          }
          // Occasional residual spark on severed cables
          if (Math.random() < 0.22 * k) {
            const sx = Math.random() < 0.5 ? TX - 34 : TX + 34;
            drawPixelBolt(f, sx, 34, sx + (Math.random() - 0.5) * 20, 56, '#ffffff', '#ffe048', 6, false, Math.floor(t / 40));
          }
          if (t >= 3620 && !fired.roar) {
            fired.roar = true;
            shake = 7;
            onAudio('roar');
            burst(REST_X, REST_Y, 24, 3.2, { pal: PSY_FX, front: true });
          }
          if (t >= 3840 && !fired.card) {
            fired.card = true;
            onAudio('card');
            burst(66, 94, 14, 2.2, { pal: PSY_FX, front: true });
          }
          const dim = getDims(sprites, 1);
          const bob = Math.sin((t - 2980) / 280) * 2.0;
          oval(g, REST_X, FLOOR_Y, 32, 6, (q, b) => (b < (1 - q) * 0.7 ? '#101420' : null));
          const showColor = t >= 3240;
          if (sprites) drawSpriteCentered(g, showColor ? sprites.color : sprites.sil, REST_X, REST_Y + bob, dim.w, dim.h);
          else {
            fallbackSpritePhase = showColor ? 'color' : 'sil';
            fallbackSpriteY = REST_Y + bob;
          }
        }
      }

      // =======================================================================
      // 2. KANTO POWER PLANT (Zapdos / Abandoned Generator Hall -> Power Surge)
      // =======================================================================
      else if (archetype === 'power_plant') {
        if (t < 1300) targetBar = smooth(0, 240, t) * 13;
        else if (t < 2900) targetBar = 15.5;
        else targetBar = lerp(15.5, 11.5, smooth(2900, 3250, t));

        // Progressive industrial neon lamp ignition (0 -> 1 -> 2 -> 3 -> 4 lamps lit!)
        const litLamps = t < 1350 ? 0 : t < 1580 ? 1 : t < 1800 ? 2 : t < 2020 ? 3 : 4;
        g.drawImage(getPowerPlant(litLamps), 0, 0);

        // Slanted rain visible through factory windows
        for (let i = 0; i < 18; i++) {
          const rx = 46 + ((i * 37 + t * 0.14) % 228);
          const ry = 26 + ((i * 23 + t * 0.34) % 62);
          if ((rx > 96 && rx < 134) || (rx > 186 && rx < 224)) continue;
          line(g, rx, ry, rx - 3, ry + 7, '#6e84a6');
        }

        // ACT A (0..1350ms): Dark factory -> 2 storm lightning flashes reveal Zapdos silhouette outside window!
        if (t < 1350) {
          for (const [idx, ft, wx, scMul] of [[1, 360, 160, 0.42], [2, 860, 250, 0.58]] as const) {
            if (t >= ft && t < ft + 210) {
              if (!fired['wf' + idx]) {
                fired['wf' + idx] = true;
                flash = 0.65;
                flashColor = '#fff8c8';
                shake = 5 + idx * 2;
                onAudio('dash');
              }
              drawPixelBolt(g, wx - 8, 24, wx + 6, 88, '#ffffff', '#ffe048', 10, false, Math.floor(t / 30));
              const dim = getDims(sprites, scMul);
              if (sprites) drawSpriteCentered(g, sprites.sil, wx, 58, dim.w, dim.h);
            }
          }
        }
        // ACT B (1350..2250ms): Turbine ignites -> electric arcs race along ceiling pipes lighting all 4 lamps!
        else if (t < 2250) {
          for (const [idx, lt, lx] of [[1, 1360, 68], [2, 1580, 130], [3, 1800, 192], [4, 2020, 254]] as const) {
            if (t >= lt && !fired['lp' + idx]) {
              fired['lp' + idx] = true;
              shake = 3.5;
              onAudio('dash');
              burst(lx, 32, 10, 2.2, { pal: ELEC_FX, front: true });
            }
          }
          const arcX = lerp(38, 258, clamp((t - 1350) / 820, 0, 1));
          drawPixelBolt(f, 38, 86, arcX, 22, '#ffffff', '#ffe048', 10, false, Math.floor(t / 30));
        }
        // ACT C (2250..2850ms): All turbines & lamps feed a charging plasma sphere at REST_X!
        else if (t < 2850) {
          const u = (t - 2250) / 600;
          shake = 2 + u * 4;
          disc(g, REST_X, REST_Y, 10 + u * 26, '#ffe048', 0.45);
          disc(g, REST_X, REST_Y, 5 + u * 13, '#ffffff', 0.25);
          for (const [sx, sy] of [[40, 88], [278, 88], [130, 34], [254, 34]]) {
            if (Math.random() < 0.55) {
              drawPixelBolt(f, sx, sy, REST_X, REST_Y, '#ffffff', '#38bdf8', 10, false, Math.floor(t / 30) + sx);
            }
          }
        }
        // ACT D–E (2850..4800ms): SUPERBOLT IMPACT -> SCORCHED CRATER -> FULL COLOR ZAPDOS!
        else {
          if (!fired.impact) {
            fired.impact = true;
            shake = 15;
            zoom = 1.1;
            flash = 1.0;
            flashColor = '#fffce0';
            negUntil = t + 140;
            onAudio('impact');
            buildFloorCracks();
            addRing(REST_X, REST_Y, 88, 340, ELEC_FX, true);
            for (let i = 0; i < 3; i++) gusts.push({ x: REST_X, y: FLOOR_Y, t0: t + i * 90, pal: ELEC_FX });
            burst(REST_X, REST_Y, 36, 3.8, { pal: ELEC_FX, front: true });
          }
          if (t < 3320) {
            drawPixelBolt(f, REST_X + 8, 0, REST_X, FLOOR_Y, '#ffffff', '#ffe048', 20, true, Math.floor(t / 35));
            drawPixelBolt(f, REST_X - 22, 0, REST_X + 4, FLOOR_Y - 10, '#e0f8ff', '#38bdf8', 22, false, Math.floor(t / 35) + 5);
          }
          const ck = Math.min(1, (t - 2850) / 160);
          oval(g, REST_X, FLOOR_Y, 42 * ck, 9 * ck, (q, b) => (q > 0.72 ? (b < 0.6 ? '#ffe048' : null) : '#121824'));
          for (const pts of cracks) {
            const cnt = Math.floor((pts.length - 1) * ck);
            for (let i = 0; i < cnt; i++) line(g, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], '#121824');
          }
          // Residual crackling arcs around Zapdos
          if (Math.random() < 0.28 * k) {
            const a = Math.random() * 6.283;
            drawPixelBolt(f, REST_X, REST_Y, REST_X + Math.cos(a) * 34, REST_Y + Math.sin(a) * 28, '#ffffff', '#ffe048', 6, false, Math.floor(t / 40));
          }
          if (t >= 3550 && !fired.roar) {
            fired.roar = true;
            shake = 7;
            onAudio('roar');
            burst(REST_X, REST_Y, 24, 3.4, { pal: ELEC_FX, front: true });
          }
          if (t >= 3760 && !fired.card) {
            fired.card = true;
            onAudio('card');
            burst(66, 94, 14, 2.2, { pal: ELEC_FX, front: true });
          }
          const dim = getDims(sprites, 1);
          const showColor = t >= 3160;
          const bob = Math.sin((t - 2850) / 240) * 2.0;
          oval(g, REST_X, FLOOR_Y, 30, 6, (q, b) => (b < (1 - q) * 0.65 ? '#121824' : null));
          if (sprites) drawSpriteCentered(g, showColor ? sprites.color : sprites.sil, REST_X, REST_Y + bob, dim.w, dim.h);
          else {
            fallbackSpritePhase = showColor ? 'color' : 'sil';
            fallbackSpriteY = REST_Y + bob;
          }
        }
      }

      // =======================================================================
      // 3. SEAFOAM ISLANDS MOONLIT ICE SEA (Articuno / Kyurem / Glastrier)
      // =======================================================================
      else if (archetype === 'seafoam_glacier') {
        if (t < 1120) targetBar = smooth(0, 240, t) * 12.5;
        else if (t < 3050) targetBar = 16;
        else targetBar = lerp(16, 11.5, smooth(3050, 3400, t));

        // ACT A (0..1120ms): Distant silhouette glides Left->Right BEHIND the foreground Seafoam cave cliffs!
        if (t < 1120) {
          g.drawImage(getSeafoamOpen(), 0, 0);
          if (t >= 140 && t < 1080) {
            const u = clamp((t - 140) / 940, 0, 1);
            if (!fired.moonPass) {
              fired.moonPass = true;
              onAudio('dash');
            }
            // Emerges from behind left cliff (x=14), crosses full moon (104,44), vanishes behind right cliff (x=306)!
            const mx = lerp(14, 306, u);
            const my = lerp(54, 32, u) + Math.sin(u * Math.PI) * -8;
            const dim = getDims(sprites, 0.34);
            if (sprites) drawSpriteCentered(g, sprites.sil, mx, my, dim.w, dim.h, 0, true);
            if (t >= 380 && t < 740) {
              drawStarGlint(f, 104, 44, 1 - (t - 380) / 360, 0.95, ICE_FX, ICE_FX);
            }
          }
          // Draw foreground rocky Seafoam cliffs ON TOP so distant bird is naturally occluded at both edges!
          g.drawImage(getSeafoamCliffs(), 0, 0);
          for (const fl of flakes) {
            fl.x = (fl.x - fl.spd * 1.4 * k + CW) % CW;
            fl.y = (fl.y + fl.spd * 0.6 * k) % CH;
            f.fillStyle = '#e6fbff';
            f.fillRect(fl.x | 0, fl.y | 0, fl.s, fl.s);
          }
        }
        // ACT B (1120..2220ms): Swoops back from the SAME RIGHT side low over sea, freezing ocean & braking at REST_X!
        else if (t < 2220) {
          const u = clamp((t - 1120) / 1100, 0, 1);
          g.drawImage(getSeafoamOpen(), 0, 0);
          if (!fired.skim) {
            fired.skim = true;
            onAudio('boom');
            shake = 6;
          }
          // Freezing gale wave shoots ahead of Articuno's dive across the entire ocean (320 -> 0)
          const freezeFrontX = Math.round(lerp(CW + 12, -16, easeIn(clamp(u * 1.06, 0, 1))));
          const frozenSrc = getSeafoamFrozen();
          const clipX = Math.max(0, freezeFrontX);
          const freezeW = Math.max(0, CW - clipX);
          if (freezeW > 0) {
            g.drawImage(frozenSrc, clipX, 104, freezeW, CH - 104, clipX, 104, freezeW, CH - 104);
            if (freezeFrontX > -4 && freezeFrontX < CW) {
              for (let y = 104; y < CH; y += 2) {
                const jx = clipX + (((y * 13) % 7) - 3);
                line(g, jx, y, jx + 5, y, '#ffffff');
              }
            }
          }
          // Foreground cave cliffs drawn behind the close-up swooping bird
          g.drawImage(getSeafoamCliffs(), 0, 0);

          // Continuous right-to-left swoop braking smoothly right into (REST_X, REST_Y) — zero screen-wrap!
          const su = easeOut(u);
          const ax = lerp(CW + 44, REST_X, su);
          const ay = lerp(110, REST_Y, su) + Math.sin(u * Math.PI) * 10;
          const dim = getDims(sprites, lerp(0.68, 1.0, su));
          if (su > 0.45) {
            oval(g, ax, FLOOR_Y, 32 * su, 6 * su, (q, b) => (b < (1 - q) * 0.65 ? '#2c84c8' : null));
          }
          if (sprites) {
            if (u < 0.88) {
              g.globalAlpha = 0.42 * (1 - u);
              drawSpriteCentered(g, sprites.ghost, ax + 22 * (1 - u), ay + 3, dim.w * 0.94, dim.h * 0.94);
              g.globalAlpha = 1;
            }
            drawSpriteCentered(g, sprites.sil, ax, ay, dim.w, dim.h);
          } else {
            fallbackSpritePhase = 'sil';
            fallbackSpriteX = ax;
            fallbackSpriteY = ay;
          }
          if (freezeFrontX > 0 && freezeFrontX < CW && Math.random() < 0.85 * k) {
            emit({
              x: freezeFrontX + 10, y: 112 + Math.random() * 24,
              vx: 1.5 + Math.random() * 2.5, vy: -(1.2 + Math.random() * 2.4),
              grav: 0.08, size: 2, max: 520, pal: ICE_FX, front: true,
            });
          }
        }
        // ACT C (2220..3080ms): Holds in place at (REST_X, REST_Y), whipping up blizzard & lens frost!
        else if (t < 3080) {
          g.drawImage(getSeafoamFrozen(), 0, 0);
          g.drawImage(getSeafoamCliffs(), 0, 0);
          const u = clamp((t - 2220) / 860, 0, 1);
          const dim = getDims(sprites, 1);
          // Gentle hover lift that returns to exact REST_Y at u = 1 (0px discontinuity!)
          const hy = REST_Y - Math.sin(u * Math.PI) * 2.5;
          oval(g, REST_X, FLOOR_Y, 32, 6, (q, b) => (b < (1 - q) * 0.65 ? '#2c84c8' : null));
          if (sprites) drawSpriteCentered(g, sprites.sil, REST_X, hy, dim.w, dim.h);
          else {
            fallbackSpritePhase = 'sil';
            fallbackSpriteY = hy;
          }

          // Heavy horizontal pixel blizzard streaks
          for (const fl of flakes) {
            fl.x = (fl.x - fl.spd * 7.5 * k + CW) % CW;
            fl.y = (fl.y + fl.spd * 1.1 * k) % CH;
            f.fillStyle = fl.s > 1 ? '#ffffff' : '#9ee8ff';
            f.fillRect(fl.x | 0, fl.y | 0, 6 + fl.s * 3, fl.s);
          }
          // Bayer-dithered frost feathers encroaching inward from all 4 cinema lens borders!
          const borderDepth = easeOut(u) * 58;
          for (let y = 0; y < CH; y += 2) {
            for (let x = 0; x < CW; x += 2) {
              const dEdge = Math.min(x, CW - 1 - x, y, CH - 1 - y);
              const wave = Math.sin(x * 0.14 + y * 0.11) * 10;
              if (dEdge < borderDepth + wave) {
                const fNorm = 1 - dEdge / Math.max(1, borderDepth + wave);
                if (bay(x, y) < fNorm * 0.95) {
                  f.fillStyle = fNorm > 0.6 ? '#ffffff' : '#9ee8ff';
                  f.fillRect(x, y, 2, 2);
                }
              }
            }
          }
          if (t >= 2740 && !fired.lensCrack) {
            fired.lensCrack = true;
            shake = 5;
            onAudio('dash');
          }
          if (t >= 2740) {
            drawStarGlint(f, REST_X, hy - 16, 1 - (t - 2740) / 340, 1.1, ICE_FX, ICE_FX);
          }
        }
        // ACT D–E (3080..4800ms): LENS FROST SHATTERS INTO 36 ICE SHARDS -> FROZEN SEAFOAM REVEAL!
        else {
          g.drawImage(getSeafoamFrozen(), 0, 0);
          g.drawImage(getSeafoamCliffs(), 0, 0);
          if (!fired.impact) {
            fired.impact = true;
            shake = 13;
            zoom = 1.09;
            flash = 0.95;
            flashColor = '#e6fbff';
            onAudio('impact');
            for (let i = 0; i < 3; i++) gusts.push({ x: REST_X, y: FLOOR_Y, t0: t + i * 95, pal: ICE_FX });
            for (let i = 0; i < 36; i++) {
              const a = Math.random() * 6.283;
              const sp = 2.4 + Math.random() * 4.8;
              emit({
                kind: 'chunk', x: REST_X + (Math.random() - 0.5) * 120, y: REST_Y + (Math.random() - 0.5) * 80,
                vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1.2,
                grav: 0.18, drag: 0.98, size: 1.8 + Math.random() * 2.8, max: 1050,
                floor: FLOOR_Y + 4 + Math.random() * 22, bounces: 0,
                pal: ICE_FX, front: true,
              });
            }
          }
          // Gentle diamond-dust glitter over frozen sea
          for (const fl of flakes) {
            fl.x = (fl.x - fl.spd * 0.9 * k + CW) % CW;
            fl.y = (fl.y + fl.spd * 0.45 * k) % CH;
            f.fillStyle = '#ffffff';
            f.fillRect(fl.x | 0, fl.y | 0, 1, 1);
          }
          if (t >= 3620 && !fired.roar) {
            fired.roar = true;
            shake = 6;
            onAudio('roar');
            burst(REST_X, REST_Y, 24, 3.2, { pal: ICE_FX, front: true });
          }
          if (t >= 3840 && !fired.card) {
            fired.card = true;
            onAudio('card');
            burst(66, 94, 14, 2.2, { pal: ICE_FX, front: true });
          }
          const dim = getDims(sprites, 1);
          const bob = Math.sin((t - 3080) / 280) * 1.8;
          oval(g, REST_X, FLOOR_Y, 32, 6, (q, b) => (b < (1 - q) * 0.65 ? '#2c84c8' : null));
          if (sprites) drawSpriteCentered(g, sprites.color, REST_X, REST_Y + bob, dim.w, dim.h);
          else {
            fallbackSpritePhase = 'color';
            fallbackSpriteY = REST_Y + bob;
          }
        }
      }

      // =======================================================================
      // 4. SPEAR PILLAR — TIME DISTORTION (Dialga / Sinnoh Time)
      // =======================================================================
      else if (archetype === 'spear_pillar_time') {
        if (t < 1100) targetBar = smooth(0, 240, t) * 12.5;
        else if (t < 2950) targetBar = 16;
        else targetBar = lerp(16, 11.5, smooth(2950, 3350, t));

        // Sky rewinds rapidly during Act B (day -> dusk -> night -> day!)
        const bgMode: 'day' | 'dusk' | 'night' =
          t < 1650 ? 'day' : t < 1950 ? 'dusk' : t < 2350 ? 'night' : t < 2650 ? 'dusk' : 'day';
        g.drawImage(getSpearPillar(bgMode), 0, 0);

        // Snow behavior: falls -> slows & freezes (1000..1550) -> STREAKS UPWARD in rewind (1550..2650) -> resumes!
        const snowVelY = t < 1000 ? 1.1 * (1 - t / 1100) : t < 1550 ? 0 : t < 2650 ? -3.4 : 0.9;
        for (const fl of flakes) {
          fl.y = (fl.y + snowVelY * fl.spd * k + CH) % CH;
          if (Math.abs(snowVelY) > 2) {
            line(f, fl.x, fl.y, fl.x, fl.y + 6, '#9ce4ff');
          } else {
            f.fillStyle = t >= 1000 && t < 1550 ? '#68ccff' : '#ffffff';
            f.fillRect(fl.x | 0, fl.y | 0, fl.s, fl.s);
          }
        }

        // ACT A–B (0..2650ms): 3 Giant Pixel Clockwork Rings tick slower -> freeze -> spin backwards!
        if (t < 2650) {
          const clockAng =
            t < 1050
              ? Math.floor(t / 180) * 0.24
              : t < 1550
                ? 5 * 0.24
                : 5 * 0.24 - ((t - 1550) / 1000) * 6.8;
          const openU = easeOut(clamp(t / 700, 0, 1));
          const cx = REST_X;
          const cy = 74;
          // 3 concentric pixel clock rings + 12 radial tick marks + clock hands!
          ringPx(f, cx, cy, 48 * openU, 2, '#68ccff', 0.2);
          ringPx(f, cx, cy, 34 * openU, 1.5, '#d8f4ff', 0.25);
          ringPx(f, cx, cy, 18 * openU, 1.5, '#2888e8', 0.2);
          for (let i = 0; i < 12; i++) {
            const a = (i / 12) * 6.283 + clockAng;
            line(f, cx + Math.cos(a) * 37 * openU, cy + Math.sin(a) * 37 * openU, cx + Math.cos(a) * 45 * openU, cy + Math.sin(a) * 45 * openU, i % 3 === 0 ? '#ffffff' : '#68ccff');
          }
          // Minute & hour pixel clock hands
          line(f, cx, cy, cx + Math.cos(clockAng * 2) * 34 * openU, cy + Math.sin(clockAng * 2) * 34 * openU, '#ffffff');
          line(f, cx, cy, cx + Math.cos(clockAng * 0.4) * 20 * openU, cy + Math.sin(clockAng * 0.4) * 20 * openU, '#68ccff');

          if (t >= 1050 && !fired.freeze) {
            fired.freeze = true;
            onAudio('dash');
            addRing(cx, cy, 62, 280, TIME_FX, true);
          }
          if (t >= 1580 && !fired.rewind) {
            fired.rewind = true;
            shake = 5;
            onAudio('boom');
          }
          // Glowing diamond-blue temporal rift expanding at center as rewind accelerates
          if (t >= 1950) {
            const ru = (t - 1950) / 700;
            disc(g, cx, cy, 8 + ru * 28, '#2888e8', 0.4);
            disc(g, cx, cy, 4 + ru * 14, '#ffffff', 0.2);
          }
        }
        // ACT C (2650..2950ms): Temporal Meteor Drop onto Spear Pillar Dais!
        else if (t < 2950) {
          const u = easeIn((t - 2650) / 300);
          const dy = lerp(-36, REST_Y, u);
          for (let y = Math.max(0, Math.round(dy - 60)); y < Math.round(dy + 12); y++) {
            const hw = Math.max(1, Math.round((1 - (dy - y) / 60) * 12));
            line(g, REST_X - hw, y, REST_X + hw, y, '#68ccff');
            line(g, REST_X - Math.floor(hw / 2), y, REST_X + Math.floor(hw / 2), y, '#ffffff');
          }
          const dim = getDims(sprites, 1);
          if (sprites) drawSpriteCentered(g, sprites.sil, REST_X, dy, dim.w * 0.85, dim.h * 1.15);
          else {
            fallbackSpritePhase = 'sil';
            fallbackSpriteY = dy;
          }
        }
        // ACT D–E (2950..4800ms): TIME IMPACT + CHEST DIAMOND PULSE -> FULL COLOR DIALGA!
        else {
          if (!fired.impact) {
            fired.impact = true;
            shake = 14;
            zoom = 1.1;
            flash = 1.0;
            flashColor = '#d8f4ff';
            negUntil = t + 120;
            onAudio('impact');
            buildFloorCracks();
            addRing(REST_X, REST_Y, 92, 360, TIME_FX, true);
            for (let i = 0; i < 4; i++) gusts.push({ x: REST_X, y: FLOOR_Y, t0: t + i * 90, pal: TIME_FX });
            burst(REST_X, REST_Y, 34, 3.6, { pal: TIME_FX, kind: 'round', front: true });
          }
          const ck = Math.min(1, (t - 2950) / 160);
          for (const pts of cracks) {
            const cnt = Math.floor((pts.length - 1) * ck);
            for (let i = 0; i < cnt; i++) {
              line(g, pts[i][0], pts[i][1] + 1, pts[i + 1][0], pts[i + 1][1] + 1, '#d8f4ff');
              line(g, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], '#2888e8');
            }
          }
          if (t >= 3520 && !fired.roar) {
            fired.roar = true;
            shake = 7;
            onAudio('roar');
            drawStarGlint(f, REST_X, REST_Y - 4, 1.0, 1.3, TIME_FX, TIME_FX);
            burst(REST_X, REST_Y, 24, 3.2, { pal: TIME_FX, front: true });
          }
          if (t >= 3760 && !fired.card) {
            fired.card = true;
            onAudio('card');
            burst(66, 94, 14, 2.2, { pal: TIME_FX, front: true });
          }
          const dim = getDims(sprites, 1);
          const bob = Math.sin((t - 2950) / 300) * 1.4;
          oval(g, REST_X, FLOOR_Y, 32, 6, (q, b) => (b < (1 - q) * 0.65 ? '#2d385c' : null));
          if (sprites) drawSpriteCentered(g, sprites.color, REST_X, REST_Y + bob, dim.w, dim.h);
          else {
            fallbackSpritePhase = 'color';
            fallbackSpriteY = REST_Y + bob;
          }
        }
      }

      // =======================================================================
      // 5. SPEAR PILLAR — SPACE FRACTURE (Palkia / Sinnoh Space)
      // =======================================================================
      else {
        if (t < 1100) targetBar = smooth(0, 240, t) * 13;
        else if (t < 2900) targetBar = 16.5;
        else targetBar = lerp(16.5, 11.5, smooth(2900, 3300, t));

        // ACT A (0..1850ms): Starry Spear Pillar -> 3 Space Glass Cracks spiderweb & displace pixel bands!
        if (t < 1850) {
          const nightBg = getSpearPillar('night');
          g.drawImage(nightBg, 0, 0);
          for (const [idx, ct] of [[1, 420], [2, 860], [3, 1280]] as const) {
            if (t >= ct && !fired['sp' + idx]) {
              fired['sp' + idx] = true;
              shake = 4 + idx * 2;
              onAudio('dash');
              burst(REST_X, 78, 12, 2.4, { pal: SPACE_FX, front: true });
            }
          }
          // Spatial glass displacement slices!
          if (t >= 860) {
            const shift = t >= 1280 ? 7 : 3;
            g.drawImage(nightBg, 0, 56, CW, 24, shift, 56, CW, 24);
            g.drawImage(nightBg, 0, 96, CW, 22, -shift, 96, CW, 22);
          }
          // Glowing pearl-pink spiderweb space fractures across entire screen
          const stg = t >= 1280 ? 3 : t >= 860 ? 2 : t >= 420 ? 1 : 0;
          const cx = REST_X;
          const cy = 78;
          if (stg >= 1) {
            line(f, cx, cy, 30, 18, '#ffe4f8');
            line(f, cx, cy, 314, 42, '#ff88d4');
          }
          if (stg >= 2) {
            line(f, cx, cy, 12, 132, '#ffe4f8');
            line(f, cx, cy, 298, 158, '#ff88d4');
            line(f, 112, 46, 84, 16, '#c848b8');
          }
          if (stg >= 3) {
            line(f, cx, cy, 168, 4, '#ffffff');
            line(f, cx, cy, 182, 176, '#ffffff');
            line(f, 124, 108, 64, 168, '#ff88d4');
            disc(f, cx, cy, 12, '#ff88d4', 0.35);
            disc(f, cx, cy, 6, '#ffffff');
          }
        }
        // ACT B (1850..2850ms): SPACE SHATTERS INTO PEARLESCENT VOID + TWIN SPACIAL REND SLASHES!
        else if (t < 2850) {
          // Deep swirling pearlescent space void!
          drawGradientSky(g, ['#120620', '#280e44', '#501872', '#8a2c8e', '#2c0e4c'], 0, CH);
          if (!fired.shatterSpace) {
            fired.shatterSpace = true;
            shake = 13;
            zoom = 1.09;
            flash = 0.9;
            flashColor = '#ffe4f8';
            onAudio('boom');
            // 34 tumbling shattered space glass fragments
            for (let i = 0; i < 34; i++) {
              const a = Math.random() * 6.283;
              const sp = 1.8 + Math.random() * 4.2;
              emit({
                kind: 'chunk', x: REST_X + (Math.random() - 0.5) * 140, y: 80 + (Math.random() - 0.5) * 90,
                vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
                grav: 0.14, drag: 0.99, size: 2 + Math.random() * 3.5, max: 950,
                floor: CH + 20, bounces: 0,
                pal: ['#ffffff', '#ffe4f8', '#788ab8', '#2c3a78', '#101634'], front: true,
              });
            }
          }
          const u = (t - 1850) / 1000;
          const dim = getDims(sprites, lerp(0.62, 1.0, easeOut(u)));
          // Swirling spatial vortex rings inside pearlescent void
          ringPx(g, REST_X, REST_Y, 54 - u * 16, 2, '#ff88d4', 0.35);
          disc(g, REST_X, REST_Y, 34 + u * 14, '#c848b8', 0.55);
          if (sprites) drawSpriteCentered(g, sprites.sil, REST_X, REST_Y, dim.w, dim.h);
          else fallbackSpritePhase = 'sil';

          // Twin Spacial Rend glowing pearl-pink crescent slashes across screen!
          if (t >= 2380) {
            if (!fired.rend1) {
              fired.rend1 = true;
              shake = 8;
              onAudio('dash');
            }
            const su = clamp((t - 2380) / 360, 0, 1);
            const x1 = lerp(296, 22, easeOut(su));
            const y1 = lerp(22, 154, easeOut(su));
            line(f, 296, 20, x1, y1 - 2, '#c848b8');
            line(f, 296, 21, x1, y1 - 1, '#ff88d4');
            line(f, 296, 22, x1, y1, '#ffffff');
            line(f, 296, 23, x1, y1 + 1, '#ff88d4');
            line(f, 296, 24, x1, y1 + 2, '#c848b8');
            if (t >= 2540) {
              if (!fired.rend2) {
                fired.rend2 = true;
                shake = 9;
                onAudio('dash');
              }
              const su2 = clamp((t - 2540) / 300, 0, 1);
              const x2 = lerp(30, 298, easeOut(su2));
              const y2 = lerp(32, 150, easeOut(su2));
              line(f, 30, 31, x2, y2 - 1, '#ff88d4');
              line(f, 30, 32, x2, y2, '#ffffff');
              line(f, 30, 33, x2, y2 + 1, '#ff88d4');
              line(f, 30, 34, x2, y2 + 2, '#c848b8');
            }
          }
        }
        // ACT C–E (2850..4800ms): SPEAR PILLAR SNAPS BACK WITH GLOWING SPACE PORTAL -> FULL COLOR PALKIA!
        else {
          g.drawImage(getSpearPillar('night'), 0, 0);
          if (!fired.impact) {
            fired.impact = true;
            shake = 14;
            zoom = 1.1;
            flash = 1.0;
            flashColor = '#ffe4f8';
            negUntil = t + 130;
            onAudio('impact');
            addRing(REST_X, REST_Y, 92, 360, SPACE_FX, true);
            for (let i = 0; i < 4; i++) gusts.push({ x: REST_X, y: FLOOR_Y, t0: t + i * 90, pal: SPACE_FX });
            burst(REST_X, REST_Y, 34, 3.6, { pal: SPACE_FX, kind: 'round', front: true });
          }
          // Glowing pearl-pink spatial rift hovering behind Spear Pillar columns
          ringPx(g, REST_X, 76, 36 + Math.sin(t / 140) * 3, 2, '#ff88d4', 0.3);
          disc(g, REST_X, 76, 22, '#c848b8', 0.65);

          if (t >= 3520 && !fired.roar) {
            fired.roar = true;
            shake = 7;
            onAudio('roar');
            burst(REST_X, REST_Y, 24, 3.2, { pal: SPACE_FX, front: true });
          }
          if (t >= 3760 && !fired.card) {
            fired.card = true;
            onAudio('card');
            burst(66, 94, 14, 2.2, { pal: SPACE_FX, front: true });
          }
          const dim = getDims(sprites, 1);
          const bob = Math.sin((t - 2850) / 290) * 1.6;
          oval(g, REST_X, FLOOR_Y, 32, 6, (q, b) => (b < (1 - q) * 0.65 ? '#2d385c' : null));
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
