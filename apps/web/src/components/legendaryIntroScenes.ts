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

import {
  createBatch1Controller,
  type Batch1Archetype,
} from './legendaryIntroBatch1';
import {
  createBatch2Controller,
  type Batch2Archetype,
} from './legendaryIntroBatch2';
import {
  createBatch3Controller,
  type Batch3Archetype,
} from './legendaryIntroBatch3';
import {
  createBatch4Controller,
  type Batch4Archetype,
} from './legendaryIntroBatch4';

export type LegendCinematicArchetype =
  | 'dragon'
  | 'fire'
  | 'water'
  | 'elec'
  | 'ice'
  | 'shadow'
  | 'cosmic'
  | 'sacred'
  | Batch1Archetype
  | Batch2Archetype
  | Batch3Archetype
  | Batch4Archetype;

export interface ArchetypeTheme {
  accent: string;
  rimHex: string;
  ghostHex: string;
  barEdge: string;
  titleOutline: string;
  useThunder?: boolean;
  totalMs: number;
}

export const ARCHETYPE_THEMES: Record<LegendCinematicArchetype, ArchetypeTheme> = {
  dragon: {
    accent: '#52e6a0',
    rimHex: '#98ffcc',
    ghostHex: '#4be89a',
    barEdge: 'rgba(82,230,160,0.78)',
    titleOutline: '#102028',
    totalMs: 4700,
  },
  fire: {
    accent: '#ff9438',
    rimHex: '#fff0a0',
    ghostHex: '#f97316',
    barEdge: 'rgba(255,148,56,0.82)',
    titleOutline: '#220b06',
    totalMs: 4500,
  },
  water: {
    accent: '#58d4ff',
    rimHex: '#d8f8ff',
    ghostHex: '#38bdf8',
    barEdge: 'rgba(88,212,255,0.8)',
    titleOutline: '#071b30',
    useThunder: true,
    totalMs: 4500,
  },
  elec: {
    accent: '#ffe048',
    rimHex: '#fff8b8',
    ghostHex: '#facc15',
    barEdge: 'rgba(255,224,72,0.82)',
    titleOutline: '#101428',
    useThunder: true,
    totalMs: 4500,
  },
  ice: {
    accent: '#8ceeff',
    rimHex: '#ffffff',
    ghostHex: '#67e8f9',
    barEdge: 'rgba(140,238,255,0.8)',
    titleOutline: '#0c243c',
    totalMs: 4500,
  },
  shadow: {
    accent: '#d084ff',
    rimHex: '#ff90b8',
    ghostHex: '#a855f7',
    barEdge: 'rgba(208,132,255,0.8)',
    titleOutline: '#180826',
    useThunder: true,
    totalMs: 4500,
  },
  cosmic: {
    accent: '#ff82c4',
    rimHex: '#ffe0f2',
    ghostHex: '#c084fc',
    barEdge: 'rgba(255,130,196,0.8)',
    titleOutline: '#120828',
    totalMs: 4500,
  },
  sacred: {
    accent: '#ffe868',
    rimHex: '#fffce0',
    ghostHex: '#fde047',
    barEdge: 'rgba(255,232,104,0.82)',
    titleOutline: '#241a08',
    totalMs: 4500,
  },
  gene_lab: {
    accent: '#d084ff',
    rimHex: '#f0c0ff',
    ghostHex: '#a855f7',
    barEdge: 'rgba(208,132,255,0.82)',
    titleOutline: '#140c24',
    totalMs: 4800,
  },
  power_plant: {
    accent: '#ffe048',
    rimHex: '#fff8b8',
    ghostHex: '#facc15',
    barEdge: 'rgba(255,224,72,0.82)',
    titleOutline: '#101424',
    useThunder: true,
    totalMs: 4800,
  },
  seafoam_glacier: {
    accent: '#8ceeff',
    rimHex: '#ffffff',
    ghostHex: '#67e8f9',
    barEdge: 'rgba(140,238,255,0.82)',
    titleOutline: '#0a2038',
    totalMs: 4800,
  },
  spear_pillar_time: {
    accent: '#68ccff',
    rimHex: '#d8f4ff',
    ghostHex: '#38bdf8',
    barEdge: 'rgba(104,204,255,0.82)',
    titleOutline: '#0c1c38',
    totalMs: 4800,
  },
  spear_pillar_space: {
    accent: '#ff88d4',
    rimHex: '#ffe4f8',
    ghostHex: '#f472b6',
    barEdge: 'rgba(255,136,212,0.82)',
    titleOutline: '#1e0a2c',
    totalMs: 4800,
  },
  burned_bell_tower: {
    accent: '#ffb838',
    rimHex: '#fff6a8',
    ghostHex: '#f97316',
    barEdge: 'rgba(255,184,56,0.84)',
    titleOutline: '#2a0e10',
    totalMs: 4800,
  },
  braille_chamber: {
    accent: '#fde047',
    rimHex: '#fef08a',
    ghostHex: '#38bdf8',
    barEdge: 'rgba(253,224,71,0.82)',
    titleOutline: '#141a28',
    totalMs: 4800,
  },
  magma_origin: {
    accent: '#ff7a20',
    rimHex: '#fff4a8',
    ghostHex: '#f04818',
    barEdge: 'rgba(255,122,32,0.84)',
    titleOutline: '#260a08',
    totalMs: 4800,
  },
  abyssal_sea: {
    accent: '#58d4ff',
    rimHex: '#d8f8ff',
    ghostHex: '#1c88e0',
    barEdge: 'rgba(88,212,255,0.82)',
    titleOutline: '#061830',
    useThunder: true,
    totalMs: 4800,
  },
  distortion_world: {
    accent: '#ff6494',
    rimHex: '#ffd0e4',
    ghostHex: '#e83868',
    barEdge: 'rgba(255,100,148,0.82)',
    titleOutline: '#160824',
    useThunder: true,
    totalMs: 4800,
  },
  dragonspiral_tower: {
    accent: '#58ccff',
    rimHex: '#dff8ff',
    ghostHex: '#2878f0',
    barEdge: 'rgba(88,204,255,0.84)',
    titleOutline: '#0e182e',
    useThunder: true,
    totalMs: 4800,
  },
  hall_of_origin: {
    accent: '#ffe878',
    rimHex: '#fffce0',
    ghostHex: '#f5b828',
    barEdge: 'rgba(255,232,120,0.84)',
    titleOutline: '#2a1e08',
    totalMs: 4800,
  },
  ancient_forest: {
    accent: '#68f0a8',
    rimHex: '#eafff2',
    ghostHex: '#38b472',
    barEdge: 'rgba(104,240,168,0.82)',
    titleOutline: '#0c261c',
    totalMs: 4800,
  },
  outer_space_ultra: {
    accent: '#ff64c4',
    rimHex: '#ffe4fa',
    ghostHex: '#48e0ff',
    barEdge: 'rgba(255,100,196,0.84)',
    titleOutline: '#100824',
    totalMs: 4800,
  },
  ruin_shrine: {
    accent: '#a855f7',
    rimHex: '#f0e4ff',
    ghostHex: '#68d8ff',
    barEdge: 'rgba(168,85,247,0.84)',
    titleOutline: '#160a24',
    useThunder: true,
    totalMs: 4800,
  },
  area_zero_crystal: {
    accent: '#68e8ff',
    rimHex: '#f0fcff',
    ghostHex: '#ff88d8',
    barEdge: 'rgba(104,232,255,0.84)',
    titleOutline: '#0c1c3c',
    totalMs: 4800,
  },
};

export type IntroAudioEvent = 'dash' | 'boom' | 'impact' | 'roar' | 'card';

export interface IntroFrameOutput {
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
  kind: 'spark' | 'round' | 'chunk' | 'smoke' | 'shard';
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

interface CloudItem {
  x: number;
  y: number;
  r: number;
  seed: number;
  vx: number;
  vy: number;
  fade: number;
  blown: boolean;
  front: boolean;
  life: number;
  layer: number;
}

// =============================================================================
// CACHED PRE-BAKED 320x180 CONCRETE PIXEL-ART LANDMARK BACKDROPS
// =============================================================================

const SAND_MASONRY = {
  hi: '#f4ecd4',
  lit: '#e4d8b6',
  mid: '#ccbc96',
  sh: '#a69672',
  dark: '#74654b',
};
const BASALT_MASONRY = {
  hi: '#6a5458',
  lit: '#4e3c44',
  mid: '#382a34',
  sh: '#261c26',
  dark: '#160f18',
};
const STORM_MASONRY = {
  hi: '#9eb0d0',
  lit: '#788ab0',
  mid: '#56668c',
  sh: '#3b486b',
  dark: '#222b44',
};
const MARBLE_MASONRY = {
  hi: '#ffffff',
  lit: '#eef0f8',
  mid: '#d4daf0',
  sh: '#aeb8d8',
  dark: '#7b87ad',
};
const VOID_MASONRY = {
  hi: '#9e88b8',
  lit: '#766094',
  mid: '#544070',
  sh: '#382850',
  dark: '#201434',
};

const DAY_SKY = ['#4ca2e8', '#68bef6', '#8cd8fc', '#b4ecff', '#d8f8ff', '#eefcff'];
const CLOUD_DAY = ['#ffffff', '#e8f7ff', '#b4e0fa', '#7ebae8', '#5694d0'];
const CLOUD_STORM = ['#b6c8e4', '#869cc4', '#586c96', '#364468', '#202842'];
const CLOUD_GOLD = ['#ffffff', '#fff6d8', '#f2d8a8', '#c8a888', '#967c74'];

const JADE_FX = ['#f4fff8', '#a8ffcf', '#4be89a', '#1eb874', '#0f7450', '#07382c'];
const GOLD_FX = ['#ffffff', '#fff6b0', '#ffd23f', '#e09a1e', '#9e5c0c'];
const FIRE_FX = ['#ffffff', '#fff4a0', '#ffbe3b', '#f97316', '#dc2626', '#7f1d1d'];
const WATER_FX = ['#ffffff', '#d8f8ff', '#7ad8ff', '#38bdf8', '#1d6fb8', '#0e3468'];
const ICE_FX = ['#ffffff', '#e0f8ff', '#9ee8ff', '#58c4f4', '#2c84c8'];
const SHADOW_FX = ['#fff0f8', '#f4a8ff', '#c060f4', '#f43f5e', '#6a1a8a', '#260a3c'];
const COSMIC_FX = ['#ffffff', '#ffe0f4', '#f472b6', '#a78bfa', '#5830a8', '#221054'];

const backdropCache: Partial<Record<string, HTMLCanvasElement>> = {};

function cachedCanvas(key: string, paint: (c: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const existing = backdropCache[key];
  if (existing) return existing;
  const cv = createPixelCanvas(CW, CH);
  const ctx = cv.getContext('2d');
  if (ctx) paint(ctx);
  backdropCache[key] = cv;
  return cv;
}

function drawTowerRuneEmblem(c: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  disc(c, cx, cy, r + 2, '#1d5e4e');
  ringPx(c, cx, cy, r + 1, 2, '#7ee0b4');
  ringPx(c, cx, cy, r - 1, 1.5, '#fff698');
  disc(c, cx, cy, Math.max(2, r - 3), '#1a272a');
  disc(c, cx, cy, Math.max(1, r - 4.5), '#edc028');
  px(c, cx, cy, '#ffffff');
  rect(c, cx - 2, cy - r - 8, 5, 7, '#1d5e4e');
  rect(c, cx - 1, cy - r - 8, 3, 7, '#edc028');
  px(c, cx, cy - r - 6, '#fff698');
  rect(c, cx - 2, cy + r + 2, 5, 8, '#1d5e4e');
  rect(c, cx - 1, cy + r + 2, 3, 8, '#edc028');
  px(c, cx, cy + r + 5, '#fff698');
}

/** 1A. Sky Pillar Panorama over Cerulean Hoenn Sea */
function getDragonPanorama(): HTMLCanvasElement {
  return cachedCanvas('dragon_pan', (sc) => {
    drawGradientSky(sc, DAY_SKY, 0, 126);
    for (let y = 114; y < CH; y++) {
      const t = (y - 114) / (CH - 114);
      sc.fillStyle = t < 0.3 ? '#5a82de' : t < 0.72 ? '#466bc6' : '#3656a8';
      sc.fillRect(0, y, CW, 1);
      for (let x = 0; x < CW; x++) if (bay(x, y) < 0.22) px(sc, x, y, t < 0.4 ? '#6e96ec' : '#5a82de');
    }
    for (const [wx, wy, len] of [
      [18, 134, 34], [54, 152, 42], [238, 138, 38], [268, 158, 32],
    ]) {
      line(sc, wx, wy, wx + len, wy + 7, '#bfe4ff');
      line(sc, wx + 2, wy - 1, wx + len - 4, wy + 5, '#ffffff');
    }
    oval(sc, 26, 174, 34, 14, (_q, _b, _nx, ny) => (ny < -0.2 ? '#c89e82' : ny < 0.3 ? '#9c725e' : '#684a42'));
    oval(sc, 294, 174, 36, 13, (_q, _b, _nx, ny) => (ny < -0.2 ? '#c89e82' : ny < 0.3 ? '#9c725e' : '#684a42'));
    for (const [cx, cy, r, s] of [[42, 44, 18, 1], [86, 56, 22, 2], [246, 48, 20, 3], [286, 62, 24, 4]]) {
      cloudPuff(sc, cx, cy, r, s, 0, CLOUD_DAY);
    }
    const cx = 160;
    for (let tier = 0; tier < 4; tier++) {
      const tw = 122 - tier * 12;
      const tx = cx - Math.floor(tw / 2);
      const ty = 158 - tier * 8;
      rect(sc, tx, ty, tw, 10, '#1d5e4e');
      rect(sc, tx + 1, ty, tw - 2, 3, '#7ee0b4');
      rect(sc, tx + 2, ty + 3, tw - 4, 5, '#2f8a6e');
      line(sc, tx, ty, tx + tw - 1, ty, '#123a34');
      if (tier === 1 || tier === 3) drawGoldFrieze(sc, tx + 4, ty + 2, tw - 8);
    }
    rect(sc, cx - 38, 122, 76, 22, '#e4d8b6');
    fillMasonry(sc, cx - 36, 124, 72, 18, SAND_MASONRY, 8, 5);
    drawMossCluster(sc, cx - 24, 132, 10, 5, 1.2);
    drawMossCluster(sc, cx + 22, 134, 12, 6, 2.5);
    for (let s = 0; s < 6; s++) {
      rect(sc, cx - 9, 144 + s * 4, 18, 3, s % 2 === 0 ? '#f4ecd4' : '#ccbc96');
      line(sc, cx - 9, 147 + s * 4, cx + 8, 147 + s * 4, '#74654b');
    }
    rect(sc, cx - 18, 114, 36, 14, '#2f8a6e');
    drawGoldFrieze(sc, cx - 18, 112, 36);
    rect(sc, cx - 6, 119, 12, 9, '#1a272a');
    fillMasonry(sc, cx - 20, 38, 40, 76, SAND_MASONRY, 8, 5);
    rect(sc, cx - 21, 38, 3, 76, '#2f8a6e');
    rect(sc, cx - 20, 38, 1, 76, '#7ee0b4');
    rect(sc, cx + 18, 38, 3, 76, '#1d5e4e');
    drawTowerRuneEmblem(sc, cx, 94, 7);
    drawTowerRuneEmblem(sc, cx, 64, 7);
    rect(sc, cx - 23, 44, 46, 5, '#2f8a6e');
    drawGoldFrieze(sc, cx - 22, 45, 44);
    fillMasonry(sc, cx - 13, 25, 26, 18, SAND_MASONRY, 6, 4);
    for (let i = 0; i < 8; i++) rect(sc, cx - 12 + i, 24 - i, 24 - i * 2, 1, i < 3 ? '#e4d8b6' : '#f4ecd4');
    rect(sc, cx - 5, 22, 10, 16, '#123a34');
    disc(sc, cx, 28, 4.2, '#ffffff');
    rect(sc, cx - 1, 31, 2, 7, '#d8fff4');
    for (const [bx, by, r, s] of [
      [20, 96, 22, 1.1], [62, 92, 24, 2.3], [104, 86, 20, 3.4], [136, 78, 16, 4.5],
      [188, 79, 17, 5.1], [224, 88, 22, 6.2], [268, 94, 24, 7.3], [306, 98, 20, 8.1],
    ]) {
      cloudPuff(sc, bx, by, r, s, 0, CLOUD_DAY);
    }
  });
}

function getDragonChaseSky(): HTMLCanvasElement {
  return cachedCanvas('dragon_sky', (sc) => drawGradientSky(sc, DAY_SKY, 0, CH));
}

/** 1B. Concrete Sky Pillar Summit Altar Terrace */
function getDragonSummit(): HTMLCanvasElement {
  return cachedCanvas('dragon_summit', (sc) => {
    drawGradientSky(sc, DAY_SKY, 0, 128);
    for (const [cx, cy, r, s] of [
      [10, 118, 26, 1.1], [44, 122, 22, 2.2], [78, 126, 18, 3.3],
      [268, 120, 22, 4.4], [304, 114, 26, 5.5], [148, 122, 16, 6.1],
      [24, 46, 16, 7.2], [286, 42, 18, 9.2],
    ]) {
      cloudPuff(sc, cx, cy, r, s, 0, CLOUD_DAY);
    }
    rect(sc, 16, 98, 70, 26, '#1d5e4e');
    rect(sc, 18, 96, 66, 4, '#7ee0b4');
    rect(sc, 18, 100, 66, 18, '#2f8a6e');
    drawGoldFrieze(sc, 20, 102, 62);
    fillMasonry(sc, 20, 68, 20, 34, SAND_MASONRY, 7, 5);
    rect(sc, 20, 66, 14, 3, '#f4ecd4');
    rect(sc, 34, 68, 6, 5, DAY_SKY[3]);
    drawMossCluster(sc, 26, 70, 7, 4, 2.1);
    drawMossCluster(sc, 58, 100, 10, 5, 4.4);

    const ax = 214;
    rect(sc, ax - 48, 108, 96, 16, '#1d5e4e');
    rect(sc, ax - 46, 106, 92, 3, '#7ee0b4');
    rect(sc, ax - 44, 109, 88, 12, '#2f8a6e');
    drawGoldFrieze(sc, ax - 44, 111, 88);
    fillMasonry(sc, ax - 38, 98, 76, 12, SAND_MASONRY, 8, 4);
    for (let y = 24; y <= 100; y++) {
      const u = (y - 24) / 76;
      const hw = Math.round(12 + u * 24);
      const chipL = y >= 34 && y <= 40 ? 2 : y >= 62 && y <= 66 ? 1 : 0;
      const chipR = y >= 28 && y <= 34 ? 3 : y >= 54 && y <= 60 ? 2 : 0;
      const lx = ax - hw + chipL;
      const rx = ax + hw - chipR;
      line(sc, lx, y, rx, y, '#ccbc96');
      px(sc, lx, y, '#483e30');
      px(sc, lx + 1, y, '#f4ecd4');
      px(sc, lx + 2, y, '#e4d8b6');
      px(sc, rx, y, '#483e30');
      px(sc, rx - 1, y, '#74654b');
      px(sc, rx - 2, y, '#a69672');
    }
    for (let y = 32; y < 98; y += 7) {
      const u = (y - 24) / 76;
      const hw = Math.round(11 + u * 23);
      line(sc, ax - hw + 2, y, ax + hw - 3, y, '#74654b');
      line(sc, ax - hw + 2, y + 1, ax + hw - 3, y + 1, '#e4d8b6');
    }
    rect(sc, ax - 38, 74, 8, 30, '#2f8a6e');
    rect(sc, ax - 37, 74, 2, 30, '#7ee0b4');
    rect(sc, ax + 30, 74, 8, 30, '#1d5e4e');
    rect(sc, ax + 30, 74, 2, 30, '#2f8a6e');
    for (let y = 36; y <= 98; y++) {
      const hw = y < 52 ? Math.round(4 + ((y - 36) / 16) * 10) : 14;
      line(sc, ax - hw, y, ax + hw, y, '#1a272a');
      px(sc, ax - hw - 1, y, '#4eb892');
      px(sc, ax + hw + 1, y, '#1d5e4e');
    }
    ringPx(sc, ax, 60, 11, 2, '#edc028');
    ringPx(sc, ax, 60, 9.5, 1, '#fff698');
    rect(sc, ax - 2, 42, 4, 54, '#a6f4de');
    rect(sc, ax - 1, 44, 2, 52, '#ffffff');
    disc(sc, ax, 60, 8.5, '#c2faea', 0.45);
    disc(sc, ax, 60, 6.2, '#ffffff');
    disc(sc, ax, 60, 18, '#e6fff8', 0.8);
    drawMossCluster(sc, ax - 24, 96, 10, 5, 1.8);
    drawMossCluster(sc, ax + 24, 98, 9, 5, 3.6);
    drawMossCluster(sc, ax + 14, 42, 6, 4, 5.2);

    rect(sc, 0, 118, CW, 5, '#2f8a6e');
    line(sc, 0, 118, CW - 1, 118, '#7ee0b4');
    line(sc, 0, 122, CW - 1, 122, '#123a34');
    drawGoldFrieze(sc, 8, 119, 130);
    drawGoldFrieze(sc, 272, 119, 44);
    for (let y = 123; y < CH; y++) {
      const d = (y - 123) / (CH - 123);
      sc.fillStyle = d < 0.25 ? '#e4d8b6' : d < 0.65 ? '#ccbc96' : '#a69672';
      sc.fillRect(0, y, CW, 1);
      for (let x = 0; x < CW; x++) if (bay(x, y) < 0.22) px(sc, x, y, d < 0.35 ? '#f4ecd4' : '#e4d8b6');
    }
    for (const fy of [131, 143, 157, 173]) {
      line(sc, 0, fy, CW - 1, fy, '#74654b');
      line(sc, 0, fy + 1, CW - 1, fy + 1, '#f4ecd4');
    }
    for (let i = -4; i <= 6; i++) {
      line(sc, 160 + i * 36, 123, 160 + i * 70, CH - 1, '#74654b');
    }
    drawMossCluster(sc, 28, 132, 22, 8, 1.3);
    drawMossCluster(sc, 66, 128, 16, 6, 2.7);
    drawMossCluster(sc, 14, 158, 24, 11, 3.9);
    drawMossCluster(sc, 294, 136, 22, 9, 6.2);
  });
}

/** 2. Origin Magma Cavern (Fire / Ground Legendaries) */
function getFireCavern(): HTMLCanvasElement {
  return cachedCanvas('fire_cavern', (sc) => {
    drawGradientSky(sc, ['#16080c', '#2a0f14', '#4a1816', '#7a2416', '#b83c18'], 0, 122);
    // Volcanic basalt cave ribs & glowing magma cracks on cavern walls
    for (const [bx, by, bw] of [[0, 16, 48], [44, 34, 34], [254, 24, 36], [282, 10, 40], [110, 48, 28]]) {
      fillMasonry(sc, bx, by, bw, 124 - by, BASALT_MASONRY, 10, 7);
      // Glowing magma vein running down basalt cliff
      line(sc, bx + Math.floor(bw * 0.5), by + 12, bx + Math.floor(bw * 0.5) + 4, 120, '#f97316');
      line(sc, bx + Math.floor(bw * 0.5) + 1, by + 16, bx + Math.floor(bw * 0.5) + 4, 118, '#fff4a0', true);
    }
    // Hanging jagged volcanic stalactites across ceiling
    for (let i = 0; i < 14; i++) {
      const sx = i * 24 + 6;
      const sh = 14 + ((i * 19) % 24);
      for (let y = 0; y < sh; y++) {
        const hw = Math.max(1, Math.round((1 - y / sh) * 7));
        line(sc, sx - hw, y, sx + hw, y, '#261c26');
        px(sc, sx + hw, y, '#6a5458');
      }
    }
    // Glowing molten magma lake behind terrace (y = 110..136)
    for (let y = 110; y < 138; y++) {
      const u = (y - 110) / 28;
      sc.fillStyle = u < 0.25 ? '#fff4a0' : u < 0.55 ? '#ff9422' : '#dc2626';
      sc.fillRect(0, y, CW, 1);
      for (let x = 0; x < CW; x++) {
        if (bay(x, y) < 0.28) px(sc, x, y, u < 0.4 ? '#ffbe3b' : '#9c1c1c');
      }
    }
    // Raised cracked basalt altar ledge in foreground (y = 128..180)
    rect(sc, 0, 128, CW, 4, '#6a5458');
    line(sc, 0, 128, CW - 1, 128, '#ffbe3b');
    fillMasonry(sc, 0, 132, CW, CH - 132, BASALT_MASONRY, 18, 9);
    // Glowing Omega-inspired lava fissures across stone deck
    for (const [x0, y0, x1, y1] of [[156, 132, 188, 152], [248, 134, 276, 160], [64, 144, 108, 166]]) {
      line(sc, x0, y0, x1, y1, '#f97316');
      line(sc, x0, y0 + 1, x1, y1 + 1, '#fff4a0', true);
    }
  });
}

/** 3. Abyssal Storm Sea Sanctuary (Water Legendaries) */
function getWaterSanctuary(): HTMLCanvasElement {
  return cachedCanvas('water_sea', (sc) => {
    drawGradientSky(sc, ['#0c1c38', '#163460', '#24528a', '#3b74b0', '#62a4d8'], 0, 104);
    for (const [cx, cy, r, s] of [[34, 34, 22, 1], [96, 28, 26, 2], [174, 32, 24, 3], [248, 26, 28, 4], [302, 38, 22, 5]]) {
      cloudPuff(sc, cx, cy, r, s, 0, CLOUD_STORM);
    }
    // Towering sea-carved dark coastal rock arches in background
    for (const [rx, ry, rw] of [[12, 52, 42], [254, 46, 54]]) {
      fillMasonry(sc, rx, ry, rw, 108 - ry, STORM_MASONRY, 12, 8);
      line(sc, rx, ry, rx + rw - 1, ry, '#b6d8f8');
    }
    // Churning multi-band cerulean ocean (y = 98..140)
    for (let y = 98; y < 142; y++) {
      const u = (y - 98) / 44;
      sc.fillStyle = u < 0.3 ? '#1c4c88' : u < 0.7 ? '#14386c' : '#0b244c';
      sc.fillRect(0, y, CW, 1);
      for (let x = 0; x < CW; x++) {
        if ((x + y * 5) % 29 === 0) px(sc, x, y, '#7ad8ff');
        if (bay(x, y) < 0.16 && u < 0.5) px(sc, x, y, '#2c6cb0');
      }
    }
    // Whitecap surf lines
    for (const [wx, wy, wl] of [[24, 110, 48], [108, 118, 62], [210, 112, 54], [60, 128, 44]]) {
      line(sc, wx, wy, wx + wl, wy, '#d8f8ff');
      line(sc, wx + 4, wy + 1, wx + wl - 6, wy + 1, '#7ad8ff', true);
    }
    // Wet ancient coral-stone reef sanctuary deck (y = 132..180)
    rect(sc, 0, 130, CW, 4, '#7ad8ff');
    fillMasonry(sc, 0, 134, CW, CH - 134, STORM_MASONRY, 16, 8);
    // Glistening water puddles on stone deck
    oval(sc, 214, 146, 48, 8, (q, b) => (b < (1 - q) * 0.7 ? (q < 0.4 ? '#d8f8ff' : '#38bdf8') : null));
    oval(sc, 78, 156, 30, 6, (q, b) => (b < (1 - q) * 0.6 ? '#38bdf8' : null));
  });
}

/** 4. Thunder Spire Ruin Colonnade (Electric Legendaries) */
function getElecSpire(): HTMLCanvasElement {
  return cachedCanvas('elec_spire', (sc) => {
    drawGradientSky(sc, ['#0d1228', '#182246', '#28386a', '#40548c', '#6278b0'], 0, 124);
    for (const [cx, cy, r, s] of [[28, 36, 24, 1], [102, 28, 28, 2], [186, 32, 26, 3], [272, 30, 28, 4]]) {
      cloudPuff(sc, cx, cy, r, s, 0, CLOUD_STORM);
    }
    // Ancient thunder-temple colonnade & central broken obelisk behind landing spot (x=214)
    const pillars = [[28, 58, 18], [76, 72, 16], [164, 62, 16], [258, 56, 18], [292, 68, 16]];
    for (const [px0, py0, pw] of pillars) {
      fillMasonry(sc, px0, py0, pw, 124 - py0, STORM_MASONRY, 8, 6);
      rect(sc, px0 - 2, py0 - 3, pw + 4, 4, '#9eb0d0');
      drawGoldFrieze(sc, px0, py0 + 12, pw, '#141a30', '#fff8b8', '#facc15', '#38bdf8');
    }
    // Central lightning conductor obelisk
    const ox = 214;
    fillMasonry(sc, ox - 14, 38, 28, 86, STORM_MASONRY, 8, 6);
    for (let i = 0; i < 12; i++) line(sc, ox - 12 + i, 38 - i, ox + 12 - i, 38 - i, i < 4 ? '#9eb0d0' : '#ffe048');
    rect(sc, ox - 2, 46, 4, 66, '#141a30');
    rect(sc, ox - 1, 48, 2, 62, '#ffe048');
    // Storm-swept stone plaza floor
    rect(sc, 0, 122, CW, 4, '#9eb0d0');
    drawGoldFrieze(sc, 10, 124, CW - 20, '#141a30', '#fff8b8', '#facc15', '#38bdf8');
    fillMasonry(sc, 0, 128, CW, CH - 128, STORM_MASONRY, 18, 9);
  });
}

/** 5. Glacial Crystal Sanctuary (Ice Legendaries) */
function getIceSanctuary(): HTMLCanvasElement {
  return cachedCanvas('ice_sanctuary', (sc) => {
    drawGradientSky(sc, ['#163a68', '#2a629c', '#4c94cc', '#88cef0', '#ccf4ff'], 0, 126);
    // Faceted pixel ice crystal spires!
    const drawCrystal = (cx: number, baseY: number, w: number, h: number) => {
      for (let y = 0; y < h; y++) {
        const u = y / h;
        const hw = Math.max(1, Math.round((u < 0.25 ? u / 0.25 : 1 - (u - 0.25) * 0.18) * (w / 2)));
        const Y = baseY - h + y;
        line(sc, cx - hw, Y, cx, Y, '#c8f4ff');
        line(sc, cx, Y, cx + hw, Y, '#58c4f4');
        px(sc, cx - hw, Y, '#ffffff');
        px(sc, cx + hw, Y, '#1d508e');
        if (y % 6 === 0 && hw > 3) px(sc, cx - Math.floor(hw / 2), Y, '#ffffff');
      }
    };
    drawCrystal(36, 126, 28, 74);
    drawCrystal(66, 126, 20, 52);
    drawCrystal(178, 124, 24, 66);
    drawCrystal(214, 124, 38, 92);
    drawCrystal(252, 124, 24, 62);
    drawCrystal(292, 126, 26, 70);
    // Frozen glistening ice-and-snow terrace floor
    for (let y = 122; y < CH; y++) {
      const d = (y - 122) / (CH - 122);
      sc.fillStyle = d < 0.25 ? '#e8fbff' : d < 0.65 ? '#b4e8fc' : '#78c4ec';
      sc.fillRect(0, y, CW, 1);
      for (let x = 0; x < CW; x++) if (bay(x, y) < 0.24) px(sc, x, y, d < 0.4 ? '#ffffff' : '#94d8f8');
    }
    line(sc, 0, 122, CW - 1, 122, '#ffffff');
    for (let i = -3; i <= 5; i++) line(sc, 160 + i * 42, 123, 160 + i * 76, CH - 1, '#58a8dc');
  });
}

/** 6. Distortion World Floating Ruins (Ghost / Dark Legendaries) */
function getShadowDistortion(): HTMLCanvasElement {
  return cachedCanvas('shadow_void', (sc) => {
    drawGradientSky(sc, ['#0b0416', '#1a0a2e', '#32104e', '#581668', '#8a1e5c'], 0, CH);
    // Floating surreal inverted stone ruin slabs & broken pillars suspended in void
    for (const [fx, fy, fw, fh] of [[18, 28, 52, 14], [250, 22, 56, 14], [92, 56, 36, 10], [268, 72, 34, 12]]) {
      fillMasonry(sc, fx, fy, fw, fh, VOID_MASONRY, 8, 5);
      line(sc, fx, fy, fx + fw - 1, fy, '#f4a8ff');
      // Hanging upside-down column stub
      fillMasonry(sc, fx + 8, fy + fh, 10, 16, VOID_MASONRY, 6, 4);
    }
    // Floating central Distortion Island terrace (y = 122..180)
    rect(sc, 14, 122, CW - 28, 5, '#c060f4');
    line(sc, 14, 122, CW - 15, 122, '#fff0f8');
    fillMasonry(sc, 18, 127, CW - 36, 44, VOID_MASONRY, 16, 8);
    // Jagged floating underside of island
    for (let x = 24; x < CW - 24; x += 12) {
      const h = 4 + ((x * 13) % 10);
      rect(sc, x, 170, 9, h, '#201434');
    }
    // Ancient broken portal stones behind landing spot
    fillMasonry(sc, 176, 62, 14, 62, VOID_MASONRY, 7, 5);
    fillMasonry(sc, 238, 66, 14, 58, VOID_MASONRY, 7, 5);
  });
}

/** 7. Starfall Observatory & Deep Space Planet (Psychic / Cosmic Legendaries) */
function getCosmicSpace(): HTMLCanvasElement {
  return cachedCanvas('cosmic_space', (sc) => {
    drawGradientSky(sc, ['#05040e', '#0d0924', '#1a1242', '#281858', '#141034'], 0, CH);
    // Bayer-dithered purple & cyan space nebula clouds
    oval(sc, 90, 62, 84, 38, (q, b) => (b < (1 - q) * 0.55 ? '#361a6c' : null));
    oval(sc, 238, 48, 76, 32, (q, b) => (b < (1 - q) * 0.5 ? '#163c5e' : null));
    // Crisp pixel planet on lower right horizon with atmosphere rim
    const pcx = 248;
    const pcy = 148;
    const pr = 56;
    disc(sc, pcx, pcy, pr + 3, '#7ad8ff', 0.45);
    disc(sc, pcx, pcy, pr, '#2458b8');
    oval(sc, pcx - 14, pcy - 18, 22, 12, (q, b) => (b < (1 - q) * 0.85 ? '#48a464' : null));
    oval(sc, pcx + 16, pcy - 6, 18, 10, (q, b) => (b < (1 - q) * 0.8 ? '#e8f4ff' : null));
    for (let i = 0; i < 65; i++) {
      px(sc, (i * 79 + 13) % CW, (i * 43 + 7) % 130, i % 5 === 0 ? '#ffe0f4' : i % 3 === 0 ? '#ffffff' : '#8c94cc');
    }
  });
}

function getCosmicObservatory(): HTMLCanvasElement {
  return cachedCanvas('cosmic_obs', (sc) => {
    drawGradientSky(sc, ['#060512', '#100c2c', '#201650', '#382274', '#5c3298'], 0, 124);
    for (let i = 0; i < 55; i++) {
      px(sc, (i * 67 + 11) % CW, (i * 37 + 9) % 116, i % 4 === 0 ? '#ffe0f4' : '#ffffff');
    }
    // Starlight marble colonnade overlooking cosmos
    for (const [px0, py0] of [[24, 62], [68, 70], [168, 58], [254, 58], [290, 68]]) {
      fillMasonry(sc, px0, py0, 14, 122 - py0, MARBLE_MASONRY, 7, 6);
      rect(sc, px0 - 2, py0 - 3, 18, 3, '#ffffff');
    }
    // Floating astrolabe rings behind landing spot
    ringPx(sc, 214, 76, 34, 2, '#f472b6', 0.25);
    ringPx(sc, 214, 76, 24, 1.5, '#ffe0f4', 0.2);
    // Moonlit marble astrolabe floor
    rect(sc, 0, 122, CW, 4, '#ffffff');
    fillMasonry(sc, 0, 126, CW, CH - 126, MARBLE_MASONRY, 18, 9);
    oval(sc, 214, 140, 56, 12, (q) => (q > 0.82 && q < 0.94 ? '#f472b6' : null));
  });
}

/** 8. Hall of Origin / Spear Pillar Sanctuary (Sacred Legendaries) */
function getSacredHall(): HTMLCanvasElement {
  return cachedCanvas('sacred_hall', (sc) => {
    drawGradientSky(sc, ['#5c92e0', '#84b4f0', '#b8d6fc', '#e8ecff', '#fff8dc'], 0, 126);
    for (const [cx, cy, r, s] of [[24, 118, 26, 1], [68, 124, 22, 2], [260, 122, 24, 3], [302, 114, 26, 4]]) {
      cloudPuff(sc, cx, cy, r, s, 0, CLOUD_GOLD);
    }
    // Grand Hall of Origin ivory-and-gold columns flanking altar
    for (const [px0, py0, pw] of [[20, 40, 18], [58, 52, 16], [164, 34, 16], [248, 34, 16], [284, 48, 18]]) {
      fillMasonry(sc, px0, py0, pw, 124 - py0, MARBLE_MASONRY, 8, 6);
      rect(sc, px0 - 2, py0 - 3, pw + 4, 4, '#ffffff');
      drawGoldFrieze(sc, px0, py0 + 8, pw, '#2a2218', '#fffce0', '#fde047', '#f59e0b');
    }
    // Radiant golden arch crest behind landing spot (x=214)
    ringPx(sc, 214, 68, 28, 3, '#fde047');
    ringPx(sc, 214, 68, 25, 1.5, '#ffffff');
    disc(sc, 214, 68, 14, '#fffce0', 0.45);
    // Gleaming marble & gold sanctuary terrace
    rect(sc, 0, 120, CW, 4, '#ffffff');
    drawGoldFrieze(sc, 0, 124, CW, '#2a2218', '#fffce0', '#fde047', '#f59e0b');
    fillMasonry(sc, 0, 128, CW, CH - 128, MARBLE_MASONRY, 18, 9);
  });
}

// =============================================================================
// UNIFIED 8-ARCHETYPE PIXEL-ART CINEMATIC ENGINE
// =============================================================================

export interface IntroController {
  step: (
    dtMs: number,
    bgCtx: CanvasRenderingContext2D,
    fgCtx: CanvasRenderingContext2D,
    sprites: SpriteVariants | null,
    onAudio: (ev: IntroAudioEvent) => void
  ) => IntroFrameOutput;
  isDone: () => boolean;
}

const REST_X = 214;
const REST_Y = 92;
const FLOOR_Y = 138;

export function createIntroController(archetype: LegendCinematicArchetype): IntroController {
  if (
    archetype === 'gene_lab' ||
    archetype === 'power_plant' ||
    archetype === 'seafoam_glacier' ||
    archetype === 'spear_pillar_time' ||
    archetype === 'spear_pillar_space'
  ) {
    return createBatch1Controller(archetype);
  }
  if (
    archetype === 'burned_bell_tower' ||
    archetype === 'braille_chamber' ||
    archetype === 'magma_origin' ||
    archetype === 'abyssal_sea'
  ) {
    return createBatch2Controller(archetype);
  }
  if (
    archetype === 'distortion_world' ||
    archetype === 'dragonspiral_tower' ||
    archetype === 'hall_of_origin' ||
    archetype === 'ancient_forest'
  ) {
    return createBatch3Controller(archetype);
  }
  if (
    archetype === 'outer_space_ultra' ||
    archetype === 'ruin_shrine' ||
    archetype === 'area_zero_crystal'
  ) {
    return createBatch4Controller(archetype);
  }
  const theme = ARCHETYPE_THEMES[archetype];
  const totalMs = theme.totalMs;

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
  const dashes: { x0: number; y0: number; x1: number; y1: number; s: number; t0: number }[] = [];
  const trail: { x: number; y: number; a: number }[] = [];
  const windLines: { x: number; y: number; len: number; v: number; near: boolean }[] = [];
  const fgClouds: CloudItem[] = [];
  const billows: { x: number; y: number; vx: number; vy: number; r0: number; r1: number; a: number; max: number; seed: number; front: boolean }[] = [];

  const seaClouds: CloudItem[] = Array.from({ length: 22 }, (_, i) => ({
    x: ((i * 20 + 7) % (CW + 60)) - 30,
    y: 120 + (i % 5) * 9,
    r: 15 + (i % 4) * 5,
    seed: i * 1.9,
    vx: 0,
    vy: 0,
    fade: 0,
    blown: false,
    front: false,
    life: 600,
    layer: i % 3 === 0 ? 1.35 : 0.78,
  }));

  const arenaClouds: CloudItem[] = Array.from({ length: 28 }, (_, i) => {
    const y = i < 16 ? 102 + (i % 6) * 8 : 66 + (i % 5) * 9;
    return {
      x: -10 + ((i * 31) % (CW + 30)),
      y,
      r: (y > 116 ? 15 : 11) + (i % 4) * 3.5,
      seed: i * 2.3,
      vx: 0,
      vy: 0,
      fade: 0,
      blown: false,
      front: y > 120 && i % 2 === 0,
      life: 580,
      layer: 1,
    };
  });

  const emit = (o: Partial<Particle> & { x: number; y: number }) => {
    if (parts.length > 240) parts.shift();
    parts.push({
      vx: 0,
      vy: 0,
      life: 0,
      max: 420,
      size: 1,
      grav: 0,
      drag: 0.96,
      pal: JADE_FX,
      kind: 'spark',
      front: false,
      ...o,
    });
  };

  const burst = (x: number, y: number, n: number, spd: number, o: Partial<Particle> = {}) => {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283;
      const sp = spd * (0.35 + Math.random() * 0.85);
      emit({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        max: 300 + Math.random() * 340,
        size: 1 + ((Math.random() * 2.2) | 0),
        ...o,
      });
    }
  };

  const addRing = (x: number, y: number, R: number, max: number, pal: readonly string[], front = true) => {
    rings.push({ x, y, R, max, pal, life: 0, front });
  };

  const buildCracks = () => {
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

  const getScaledDims = (sprites: SpriteVariants | null, scaleMul = 1) => {
    if (!sprites) return { w: 88 * scaleMul, h: 88 * scaleMul };
    const norm = Math.min(106 / sprites.w, 92 / sprites.h);
    return { w: sprites.w * norm * scaleMul, h: sprites.h * norm * scaleMul };
  };

  return {
    isDone: () => t >= totalMs,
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

      // -----------------------------------------------------------------------
      // ARCHETYPE 1: DRAGON — SKY PILLAR V2 (Approved 5-act pixel masterpiece)
      // -----------------------------------------------------------------------
      if (archetype === 'dragon') {
        if (t < 1200) targetBar = smooth(0, 240, t) * 12;
        else if (t < 2800) targetBar = 12 + smooth(1450, 1750, t) * 4.5;
        else targetBar = lerp(16.5, 11.5, smooth(3250, 3550, t));

        const WP = [
          { t0: 140, x: 244, y: 42, s: 0.2 },
          { t0: 480, x: 84, y: 52, s: 0.28 },
          { t0: 760, x: 226, y: 72, s: 0.38 },
          { t0: 1000, x: 160, y: 44, s: 0.5 },
        ];

        if (t < 1750) {
          g.drawImage(getDragonPanorama(), 0, 0);
          if (t < 1200) {
            if (t >= WP[0].t0 && !fired.w0) {
              fired.w0 = true;
              addRing(WP[0].x, WP[0].y, 12, 240, JADE_FX, false);
              onAudio('dash');
            }
            let rx = WP[0].x;
            let ry = WP[0].y;
            let rs = WP[0].s;
            const showRay = t >= WP[0].t0;
            for (let i = 1; i < WP.length; i++) {
              const prev = WP[i - 1];
              const cur = WP[i];
              const dashDur = 85 - i * 10;
              if (t >= cur.t0 - dashDur && t < cur.t0) {
                const u = easeIn((t - (cur.t0 - dashDur)) / dashDur);
                rx = lerp(prev.x, cur.x, u);
                ry = lerp(prev.y, cur.y, u);
                rs = lerp(prev.s, cur.s, u);
                if (!fired['d' + i]) {
                  fired['d' + i] = true;
                  dashes.push({ x0: prev.x, y0: prev.y, x1: cur.x, y1: cur.y, s: prev.s, t0: t });
                  onAudio('dash');
                }
              } else if (t >= cur.t0) {
                rx = cur.x;
                ry = cur.y + Math.sin(t / 130) * 1.6;
                rs = cur.s;
                if (!fired['a' + i]) {
                  fired['a' + i] = true;
                  shake = 2.5 + i * 1.2;
                  addRing(cur.x, cur.y, 10 + i * 4, 260, JADE_FX, false);
                  burst(cur.x, cur.y, 10 + i * 3, 1.8, { pal: JADE_FX, drag: 0.9, max: 240 });
                }
              }
            }
            for (let i = dashes.length - 1; i >= 0; i--) {
              const D = dashes[i];
              const a = (t - D.t0) / 340;
              if (a >= 1) {
                dashes.splice(i, 1);
                continue;
              }
              line(g, D.x0, D.y0, D.x1, D.y1, JADE_FX[Math.min(4, 1 + Math.floor(a * 4))], a > 0.55);
              line(g, D.x0, D.y0 - 1, D.x1, D.y1 - 1, JADE_FX[0], a > 0.35);
              if (sprites && a < 0.65) {
                const dim = getScaledDims(sprites, D.s);
                for (const u of [0.28, 0.55, 0.8]) {
                  g.globalAlpha = (0.65 - a) * u * 0.95;
                  drawSpriteCentered(g, sprites.ghost, lerp(D.x0, D.x1, u), lerp(D.y0, D.y1, u), dim.w, dim.h);
                }
                g.globalAlpha = 1;
              }
            }
            if (showRay) {
              const dim = getScaledDims(sprites, rs);
              disc(g, rx, ry, dim.w * 0.35, JADE_FX[2], 0.55);
              if (sprites) drawSpriteCentered(g, sprites.sil, rx, ry, dim.w, dim.h);
              if (t < WP[0].t0 + 240) drawStarGlint(f, rx, ry, 1 - (t - WP[0].t0) / 240, 0.72, GOLD_FX, JADE_FX);
            }
          } else {
            const chargeT = clamp((t - 1200) / 260, 0, 1);
            const lungeT = clamp((t - 1460) / 130, 0, 1);
            if (t < 1590) {
              const rx = t < 1460 ? 160 + 6 * easeOut(chargeT) : lerp(166, 128, easeIn(lungeT));
              const ry = t < 1460 ? 44 - 2 * chargeT : lerp(42, 92, easeIn(lungeT));
              const rs = t < 1460 ? 0.5 * (1 - 0.1 * chargeT) : lerp(0.45, 1.5, easeIn(lungeT));
              const dim = getScaledDims(sprites, rs);
              disc(g, rx, ry, dim.w * 0.4, JADE_FX[2], 0.45);
              if (sprites) drawSpriteCentered(g, sprites.sil, rx, ry, dim.w, dim.h);
              if (t < 1490) drawStarGlint(f, rx - dim.w * 0.14, ry - dim.h * 0.12, 1 - (t - 1200) / 290, 1.15, GOLD_FX, JADE_FX);
            } else {
              if (!fired.boom) {
                fired.boom = true;
                shake = 12;
                zoom = 1.09;
                flash = 0.9;
                flashColor = '#e8fff2';
                negUntil = t + 110;
                onAudio('boom');
                addRing(126, 94, 72, 320, JADE_FX, true);
                addRing(126, 94, 46, 250, GOLD_FX, true);
                burst(126, 94, 24, 3.2, { pal: JADE_FX, drag: 0.93, max: 340, front: true });
              }
              g.drawImage(getDragonChaseSky(), 0, 0);
              for (const c of seaClouds) {
                c.x += 5.4 * c.layer * k;
                if (c.x - c.r * 1.6 > CW) c.x = -c.r * 1.6;
                cloudPuff(g, c.x, c.y, c.r, c.seed, 0, CLOUD_DAY);
              }
              const dim = getScaledDims(sprites, 0.86);
              if (sprites) drawSpriteCentered(g, sprites.sil, 118, 92, dim.w, dim.h);
            }
          }
        } else if (t < 2800) {
          g.drawImage(getDragonChaseSky(), 0, 0);
          const speedPx = t < 2480 ? 5.6 : lerp(5.6, 0.9, smooth(2480, 2800, t));
          for (const c of seaClouds) {
            c.x += speedPx * c.layer * k;
            if (c.x - c.r * 1.6 > CW) c.x = -c.r * 1.6;
            cloudPuff(g, c.x, c.y, c.r, c.seed, 0, CLOUD_DAY);
          }
          const exitU = smooth(2480, 2760, t);
          const rx = lerp(118 + Math.sin(t / 220) * 7, -65, easeIn(exitU));
          const ry = lerp(94 + Math.sin(t / 115) * 4, 60, easeIn(exitU));
          const dim = getScaledDims(sprites, 0.86);
          if (exitU < 0.6) {
            const near = 1 - exitU * 1.5;
            oval(g, rx, 127, 34, 5, (q, b) => (b < (1 - q) * 0.72 * near ? '#6ea6dc' : null));
            for (let i = 0; i < 160 * near; i += 2) {
              const fx = Math.round(rx + 18 + i);
              if (fx >= CW) break;
              const u = i / (160 * near);
              if (bay(fx, 126) < u * 1.1) continue;
              px(g, fx, 126, u < 0.35 ? '#ffffff' : '#e6f7ff');
            }
            if (Math.random() < 0.45 * k) {
              billows.push({
                x: rx + 12 + Math.random() * 14,
                y: 126,
                vx: 1.5 + Math.random() * 1.6,
                vy: -(0.5 + Math.random() * 1.2),
                r0: 4 + Math.random() * 3,
                r1: 11 + Math.random() * 8,
                a: 0,
                max: 500,
                seed: Math.random() * 9,
                front: Math.random() < 0.4,
              });
            }
          }
          if (exitU < 0.85) trail.push({ x: rx + 26, y: ry + 8, a: 0 });
          for (let i = trail.length - 1; i >= 0; i--) {
            trail[i].x += speedPx * 1.05 * k;
            trail[i].a += dt;
            if (trail[i].a >= 520 || trail[i].x > CW + 40) trail.splice(i, 1);
          }
          let sl = 0;
          for (let i = trail.length - 1; i > 0; i--) {
            const q = trail[i];
            const p = trail[i - 1];
            const dx = p.x - q.x;
            const dy = p.y - q.y;
            const L2 = Math.hypot(dx, dy);
            const steps = Math.max(1, Math.ceil(L2 / 1.5));
            for (let j = 0; j < steps; j++) {
              const u = j / steps;
              const x = q.x + dx * u;
              const y = q.y + dy * u;
              const age = (q.a + (p.a - q.a) * u) / 520;
              const s2 = sl + L2 * u;
              if (x < -2 || x > CW + 2) continue;
              const amp = 2 + 7 * Math.min(1, s2 / 140);
              const ph = s2 / 10 - (t / 1000) * 14;
              for (const sign of [1, -1]) {
                const oy = Math.sin(ph) * amp * sign;
                const isFront = Math.cos(ph) * sign > 0;
                const X = Math.round(x);
                const Y = Math.round(y + oy);
                if (bay(X, Y) < age * age * 1.35) continue;
                const tc = isFront ? f : g;
                tc.fillStyle = isFront ? JADE_FX[age < 0.35 ? 1 : 2] : JADE_FX[age < 0.35 ? 3 : 4];
                tc.fillRect(X, Y, 1, age < 0.45 && isFront ? 2 : 1);
              }
            }
            sl += L2;
          }
          if (exitU < 0.98) {
            disc(g, rx, ry, 34, JADE_FX[2], 0.62);
            if (sprites) drawSpriteCentered(g, sprites.sil, rx, ry, dim.w * (1 + exitU * 0.25), dim.h, Math.cos(t / 150) * 0.07);
          }
          for (let i = billows.length - 1; i >= 0; i--) {
            const B = billows[i];
            B.a += dt;
            B.x += (speedPx * 0.9 + B.vx) * k;
            B.y += B.vy * k;
            B.vy *= 0.96 ** k;
            const u = B.a / B.max;
            if (u >= 1 || B.x - B.r1 * 2 > CW) {
              billows.splice(i, 1);
              continue;
            }
            cloudPuff(B.front ? f : g, B.x, B.y, lerp(B.r0, B.r1, easeOut(Math.min(1, u * 1.6))), B.seed, smooth(0.35, 1, u), CLOUD_DAY);
          }
          if (Math.random() < 0.7 * k) {
            const wy = 24 + Math.random() * (CH - 48);
            windLines.push({ x: -60, y: wy, len: wy > 110 ? 55 : 28, v: wy > 110 ? 12 : 7, near: wy > 110 });
          }
          for (let i = windLines.length - 1; i >= 0; i--) {
            const wl = windLines[i];
            wl.x += wl.v * k;
            if (wl.x > CW + 20) {
              windLines.splice(i, 1);
              continue;
            }
            const tc = wl.near ? f : g;
            tc.fillStyle = wl.near ? '#ffffff' : '#d6f4ff';
            tc.fillRect(Math.round(wl.x), Math.round(wl.y), Math.round(wl.len), wl.near ? 2 : 1);
          }
          if (Math.random() < 0.1 * k && exitU < 0.7) {
            fgClouds.push({
              x: -70, y: CH - 6 + Math.random() * 14, r: 22 + Math.random() * 16, seed: Math.random() * 9,
              vx: 9.5 + Math.random() * 4, vy: 0, fade: 0, blown: false, front: true, life: 1, layer: 1,
            });
          }
          for (let i = fgClouds.length - 1; i >= 0; i--) {
            const c = fgClouds[i];
            c.x += c.vx * k;
            if (c.x - c.r * 1.6 > CW) {
              fgClouds.splice(i, 1);
              continue;
            }
            cloudPuff(f, c.x, c.y, c.r, c.seed, 0, CLOUD_DAY);
          }
        } else {
          g.drawImage(getDragonSummit(), 0, 0);
          for (const c of arenaClouds) {
            if (c.blown) {
              c.x += c.vx * k;
              c.y += c.vy * k;
              c.vx *= 0.92 ** k;
              c.vy *= 0.92 ** k;
              c.r += 0.42 * k;
              c.fade += dt / c.life;
            }
            if (!c.front && c.fade < 1) {
              cloudPuff(g, c.x, c.y, c.r, c.seed, c.blown ? smooth(0.1, 1, c.fade) : 0, CLOUD_DAY);
            }
          }
          if (t >= 2840 && t < 3120) drawStarGlint(f, REST_X - 4, 38, 1 - (t - 2840) / 280, 1.05, GOLD_FX, JADE_FX);
          if (t >= 3060 && t < 3240) {
            const u = easeIn((t - 3060) / 180);
            const dy = lerp(-40, REST_Y, u);
            for (let y = Math.max(0, Math.round(dy - 65)); y < Math.round(dy + 12); y++) {
              const dist = (dy - y) / 65;
              const hw = Math.max(1, Math.round((1 - dist) * 10));
              for (let x = REST_X - hw; x <= REST_X + hw; x++) {
                if (bay(x, y) < dist * 0.9) continue;
                g.fillStyle = Math.abs(x - REST_X) < hw * 0.4 ? JADE_FX[0] : JADE_FX[2];
                g.fillRect(x, y, 1, 1);
              }
            }
            const dim = getScaledDims(sprites, 1);
            if (sprites) drawSpriteCentered(g, sprites.sil, REST_X, dy, dim.w * 0.78, dim.h * 1.18);
            else {
              fallbackSpritePhase = 'sil';
              fallbackSpriteY = dy;
              fallbackScaleX = 0.78;
              fallbackScaleY = 1.18;
            }
          }
          if (t >= 3240) {
            if (!fired.impact) {
              fired.impact = true;
              shake = 14;
              zoom = 1.1;
              flash = 1;
              flashColor = '#ffffff';
              onAudio('impact');
              for (const c of arenaClouds) {
                const dx = c.x - REST_X;
                const dy = (c.y - (FLOOR_Y - 12)) * 1.8;
                const dist = Math.hypot(dx, dy) || 1;
                const sp = (6.5 + Math.random() * 5) * (1.2 - Math.min(1, dist / 340));
                c.blown = true;
                c.vx = (dx / dist) * sp * 1.45;
                c.vy = (dy / dist) * sp * 0.5 - 0.5;
              }
              buildCracks();
              for (let i = 0; i < 4; i++) gusts.push({ x: REST_X, y: FLOOR_Y, t0: t + i * 85, pal: JADE_FX });
              for (let i = 0; i < 30; i++) {
                const side = Math.random() < 0.5 ? -1 : 1;
                emit({
                  kind: 'chunk', x: REST_X + side * Math.random() * 22, y: FLOOR_Y - 2,
                  vx: side * (1.8 + Math.random() * 4.2), vy: -(2.8 + Math.random() * 5),
                  grav: 0.22, drag: 0.99, size: 1.5 + Math.random() * 2.6, max: 1200,
                  floor: FLOOR_Y + 3 + Math.random() * 20, bounces: 0,
                  pal: ['#f2ead0', '#d8ca9f', '#b2a178', '#7d6e50', '#4d4132'], front: Math.random() < 0.55,
                });
              }
              for (let i = 0; i < 30; i++) {
                const side = Math.random() < 0.5 ? -1 : 1;
                emit({
                  kind: 'smoke', x: REST_X + side * Math.random() * 20, y: FLOOR_Y - Math.random() * 8,
                  vx: side * (2.6 + Math.random() * 4.5), vy: -(0.3 + Math.random() * 1),
                  drag: 0.94, size: 3.5 + Math.random() * 5.5, max: 850,
                  pal: ['#f4ecd6', '#d8caa6', '#b0a07c'], front: true,
                });
              }
              burst(REST_X, REST_Y, 26, 3.2, { pal: JADE_FX, kind: 'round', grav: 0.03, front: true });
            }
            const ck = Math.min(1, (t - 3240) / 160);
            oval(g, REST_X, FLOOR_Y, 44 * ck, 10 * ck, (q, b) => (q > 0.85 ? (b < 0.65 ? '#f4ecd4' : null) : q > 0.56 ? '#74654b' : '#483e30'));
            for (const pts of cracks) {
              const count = Math.floor((pts.length - 1) * ck);
              for (let i = 0; i < count; i++) {
                line(g, pts[i][0], pts[i][1] + 1, pts[i + 1][0], pts[i + 1][1] + 1, '#f4ecd4');
                line(g, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], '#483e30');
              }
            }
            if (t >= 3640 && !fired.roar) {
              fired.roar = true;
              shake = 8;
              flash = 0.45;
              flashColor = '#e8fff0';
              onAudio('roar');
              for (let i = 0; i < 3; i++) gusts.push({ x: REST_X, y: FLOOR_Y - 2, t0: t + i * 115, pal: JADE_FX });
              burst(REST_X, REST_Y - 8, 24, 3.4, { pal: JADE_FX, drag: 0.95, max: 480, front: true });
            }
            if (t >= 3840 && !fired.card) {
              fired.card = true;
              onAudio('card');
              burst(66, 94, 14, 2.1, { pal: JADE_FX, grav: 0.02, drag: 0.93, max: 520, front: true });
            }
            const landAge = t - 3240;
            let sx = 1;
            let sy = 1;
            let offY = Math.sin(t / 320) * 1.5;
            if (landAge < 360) {
              const u = landAge / 360;
              sx = u < 0.35 ? lerp(1.26, 0.93, u / 0.35) : lerp(0.93, 1, easeOut((u - 0.35) / 0.65));
              sy = u < 0.35 ? lerp(0.72, 1.08, u / 0.35) : lerp(1.08, 1, easeOut((u - 0.35) / 0.65));
              offY = u < 0.35 ? lerp(8, -3, u / 0.35) : lerp(-3, 0, easeOut((u - 0.35) / 0.65));
            }
            oval(g, REST_X, FLOOR_Y, 30, 6, (q, b) => (b < (1 - q) * 0.65 ? '#483e30' : null));
            const dim = getScaledDims(sprites, 1);
            if (sprites) drawSpriteCentered(g, sprites.color, REST_X, REST_Y + offY, dim.w * sx, dim.h * sy);
            else {
              fallbackSpritePhase = 'color';
              fallbackSpriteY = REST_Y + offY;
              fallbackScaleX = sx;
              fallbackScaleY = sy;
            }
          }
          for (const c of arenaClouds) {
            if (c.front && c.fade < 1) {
              cloudPuff(f, c.x, c.y, c.r, c.seed, c.blown ? smooth(0.1, 1, c.fade) : 0, CLOUD_DAY);
            }
          }
        }
      }

      // -----------------------------------------------------------------------
      // ARCHETYPE 2: FIRE — ORIGIN MAGMA CAVERN (Groudon / Fire Legendaries)
      // -----------------------------------------------------------------------
      else if (archetype === 'fire') {
        targetBar = t < 1800 ? smooth(0, 260, t) * 14 : lerp(15.5, 11.5, smooth(2500, 2900, t));
        g.drawImage(getFireCavern(), 0, 0);

        // Rising bubbling lava embers
        if (Math.random() < 0.65 * k) {
          emit({
            x: 20 + Math.random() * 280, y: 122 + Math.random() * 14,
            vx: (Math.random() - 0.5) * 0.6, vy: -(1.2 + Math.random() * 2.2),
            size: Math.random() > 0.5 ? 2 : 1, max: 620, pal: FIRE_FX, kind: 'spark', front: Math.random() < 0.4,
          });
        }
        // Act A (0..1600ms): Tremor + eye gleam under lava + 3 heavy magma beats
        if (t < 1700) {
          shake = Math.max(shake, 1.4 + (t / 1700) * 2.2);
          if (t >= 380 && !fired.eye) {
            fired.eye = true;
            onAudio('dash');
          }
          if (t >= 380) {
            const pulse = 0.5 + 0.5 * Math.sin((t - 380) / 140);
            drawStarGlint(f, REST_X, 118, 0.55 + pulse * 0.45, 0.9, GOLD_FX, FIRE_FX);
          }
          for (const [idx, bt] of [[1, 680], [2, 1080], [3, 1420]] as const) {
            if (t >= bt && !fired['b' + idx]) {
              fired['b' + idx] = true;
              shake = 4 + idx * 1.8;
              onAudio('dash');
              gusts.push({ x: REST_X, y: 120, t0: t, pal: FIRE_FX });
              burst(REST_X, 120, 14, 2.4, { pal: FIRE_FX, grav: 0.14, front: true });
            }
          }
        }
        // Act B (1700..2400ms): Blinding Magma Pillar Eruption + silhouette rises
        else if (t < 2450) {
          if (!fired.erupt) {
            fired.erupt = true;
            shake = 12;
            zoom = 1.08;
            flash = 0.85;
            flashColor = '#fff0a0';
            onAudio('boom');
            burst(REST_X, 116, 30, 3.6, { pal: FIRE_FX, kind: 'round', grav: 0.12, front: true });
          }
          const u = easeOut((t - 1700) / 750);
          const colW = Math.round(28 + Math.sin(t / 35) * 6);
          for (let y = 0; y < 138; y++) {
            for (let x = REST_X - colW; x <= REST_X + colW; x++) {
              const dist = Math.abs(x - REST_X) / colW;
              if (bay(x, y) < dist * 1.05) continue;
              g.fillStyle = dist < 0.35 ? '#fff4a0' : dist < 0.7 ? '#f97316' : '#dc2626';
              g.fillRect(x, y, 1, 1);
            }
          }
          const ry = lerp(146, REST_Y, u);
          const dim = getScaledDims(sprites, 1);
          if (sprites) drawSpriteCentered(g, sprites.sil, REST_X, ry, dim.w, dim.h);
          else {
            fallbackSpritePhase = 'sil';
            fallbackSpriteY = ry;
          }
        }
        // Act C–D (2450..end): Drought Sunburst + Precipice Obsidian Blades + Full Color Reveal
        else {
          if (!fired.impact) {
            fired.impact = true;
            shake = 14;
            zoom = 1.1;
            flash = 1;
            flashColor = '#fff8c8';
            onAudio('impact');
            buildCracks();
            for (let i = 0; i < 4; i++) gusts.push({ x: REST_X, y: FLOOR_Y, t0: t + i * 90, pal: FIRE_FX });
            for (let i = 0; i < 30; i++) {
              const side = Math.random() < 0.5 ? -1 : 1;
              emit({
                kind: 'chunk', x: REST_X + side * Math.random() * 24, y: FLOOR_Y - 2,
                vx: side * (2 + Math.random() * 4.2), vy: -(3 + Math.random() * 5),
                grav: 0.22, drag: 0.99, size: 1.6 + Math.random() * 2.6, max: 1200,
                floor: FLOOR_Y + 4 + Math.random() * 20, bounces: 0,
                pal: ['#f97316', '#6a5458', '#4e3c44', '#261c26', '#160f18'], front: Math.random() < 0.55,
              });
            }
            burst(REST_X, REST_Y, 28, 3.5, { pal: FIRE_FX, kind: 'round', grav: 0.04, front: true });
          }
          const ck = Math.min(1, (t - 2450) / 180);
          for (const pts of cracks) {
            const cnt = Math.floor((pts.length - 1) * ck);
            for (let i = 0; i < cnt; i++) {
              line(g, pts[i][0], pts[i][1] + 1, pts[i + 1][0], pts[i + 1][1] + 1, '#fff4a0');
              line(g, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], '#f97316');
            }
          }
          // Jagged obsidian basalt blades rising on flanks
          for (const [bx, bh] of [[REST_X - 54, 34], [REST_X + 52, 30]]) {
            const h = Math.round(bh * easeOut(ck));
            for (let y = 0; y < h; y++) {
              const hw = Math.max(1, Math.round((y / Math.max(1, bh)) * 9));
              line(g, bx - hw, FLOOR_Y - h + y, bx + hw, FLOOR_Y - h + y, '#261c26');
              px(g, bx - hw, FLOOR_Y - h + y, '#ffbe3b');
            }
          }
          if (t >= 3100 && !fired.roar) {
            fired.roar = true;
            shake = 7;
            onAudio('roar');
            burst(REST_X, REST_Y, 22, 3.2, { pal: FIRE_FX, front: true });
          }
          if (t >= 3300 && !fired.card) {
            fired.card = true;
            onAudio('card');
            burst(66, 94, 14, 2.2, { pal: FIRE_FX, front: true });
          }
          const dim = getScaledDims(sprites, 1);
          const bob = Math.sin(t / 300) * 1.5;
          oval(g, REST_X, FLOOR_Y, 32, 6, (q, b) => (b < (1 - q) * 0.7 ? '#160f18' : null));
          if (sprites) drawSpriteCentered(g, sprites.color, REST_X, REST_Y + bob, dim.w, dim.h);
          else {
            fallbackSpritePhase = 'color';
            fallbackSpriteY = REST_Y + bob;
          }
        }
      }

      // -----------------------------------------------------------------------
      // ARCHETYPE 3: WATER — ABYSSAL STORM SEA & TIDAL WAVE (Kyogre / Water)
      // -----------------------------------------------------------------------
      else if (archetype === 'water') {
        targetBar = t < 1900 ? smooth(0, 260, t) * 14 : lerp(16, 11.5, smooth(2500, 2900, t));
        g.drawImage(getWaterSanctuary(), 0, 0);

        // Slanted pixel rain across storm sea
        for (let i = 0; i < 32; i++) {
          const rx = ((i * 39 + t * 0.24) % (CW + 40)) - 20;
          const ry = ((i * 57 + t * 0.46) % (CH + 20)) - 10;
          line(f, rx, ry, rx - 5, ry + 11, i % 3 === 0 ? '#d8f8ff' : '#7ad8ff');
        }

        if (t < 1550) {
          // Rising underwater light & glowing cyan silhouette beneath the storm waves
          if (t >= 320 && !fired.eye) {
            fired.eye = true;
            onAudio('dash');
          }
          const u = clamp(t / 1550, 0, 1);
          oval(g, REST_X, 126, 22 + u * 46, 5 + u * 8, (q, b) => (b < (1 - q) * 0.85 ? (q < 0.4 ? '#ffffff' : '#38bdf8') : null));
          if (t >= 320) drawStarGlint(f, REST_X, 122, 0.5 + 0.5 * Math.sin(t / 120), 0.9, WATER_FX, WATER_FX);
          if (t >= 980 && !fired.bolt1) {
            fired.bolt1 = true;
            flash = 0.65;
            flashColor = '#d8f8ff';
            shake = 5;
            onAudio('boom');
          }
          if (t >= 980 && t < 1180) {
            drawPixelBolt(g, 90, 0, 112, 108, '#ffffff', '#7ad8ff', 16, false, Math.floor(t / 40));
          }
        } else if (t < 2400) {
          // Colossal layered pixel Surf Tidal Wave sweeping across screen!
          if (!fired.wave) {
            fired.wave = true;
            shake = 11;
            onAudio('boom');
          }
          const u = (t - 1550) / 850;
          const crestY = u < 0.5 ? lerp(CH + 10, 26, easeOut(u * 2)) : lerp(26, CH + 24, easeIn((u - 0.5) * 2));
          for (let y = Math.max(0, Math.round(crestY)); y < CH; y++) {
            const waveX = Math.sin(y * 0.08 + t * 0.015) * 6;
            const depth = (y - crestY) / 140;
            const col = depth < 0.08 ? '#ffffff' : depth < 0.22 ? '#7ad8ff' : depth < 0.5 ? '#2c72b0' : '#103468';
            f.fillStyle = col;
            f.fillRect(0, y, CW, 1);
            if (depth < 0.16) {
              for (let x = 0; x < CW; x += 3) {
                if (bay(x + (waveX | 0), y) < 0.55) px(f, x, y, '#ffffff');
              }
            }
          }
          if (u > 0.35) {
            const dim = getScaledDims(sprites, 1);
            if (sprites) drawSpriteCentered(g, sprites.sil, REST_X, lerp(136, REST_Y, (u - 0.35) / 0.65), dim.w, dim.h);
          }
        } else {
          if (!fired.impact) {
            fired.impact = true;
            shake = 13;
            zoom = 1.09;
            flash = 0.95;
            flashColor = '#e0f8ff';
            onAudio('impact');
            for (let i = 0; i < 4; i++) gusts.push({ x: REST_X, y: FLOOR_Y, t0: t + i * 90, pal: WATER_FX });
            burst(REST_X, FLOOR_Y - 12, 34, 3.6, { pal: WATER_FX, kind: 'round', grav: 0.14, front: true });
          }
          if (t < 2680) drawPixelBolt(g, REST_X + 14, 0, REST_X + 6, 118, '#ffffff', '#7ad8ff', 18, true, Math.floor(t / 45));
          if (t >= 3100 && !fired.roar) {
            fired.roar = true;
            shake = 7;
            onAudio('roar');
            burst(REST_X, REST_Y, 24, 3.2, { pal: WATER_FX, front: true });
          }
          if (t >= 3320 && !fired.card) {
            fired.card = true;
            onAudio('card');
            burst(66, 94, 14, 2.2, { pal: WATER_FX, front: true });
          }
          const dim = getScaledDims(sprites, 1);
          const bob = Math.sin(t / 300) * 1.8;
          oval(g, REST_X, FLOOR_Y, 34, 7, (q, b) => (b < (1 - q) * 0.72 ? '#0b244c' : null));
          if (sprites) drawSpriteCentered(g, sprites.color, REST_X, REST_Y + bob, dim.w, dim.h);
          else {
            fallbackSpritePhase = 'color';
            fallbackSpriteY = REST_Y + bob;
          }
        }
      }

      // -----------------------------------------------------------------------
      // ARCHETYPE 4: ELEC — THUNDER SPIRE COLONNADE (Zapdos / Electric)
      // -----------------------------------------------------------------------
      else if (archetype === 'elec') {
        targetBar = t < 2000 ? smooth(0, 240, t) * 14 : lerp(16, 11.5, smooth(2450, 2850, t));
        g.drawImage(getElecSpire(), 0, 0);

        const strikes = [
          { t0: 280, x: 78, y: 76 },
          { t0: 760, x: 266, y: 66 },
          { t0: 1220, x: 164, y: 70 },
        ];
        if (t < 2050) {
          for (let i = 0; i < strikes.length; i++) {
            const st = strikes[i];
            if (t >= st.t0 && t < st.t0 + 260) {
              if (!fired['s' + i]) {
                fired['s' + i] = true;
                shake = 5 + i * 1.5;
                flash = 0.55;
                flashColor = '#fff8c8';
                onAudio('dash');
                burst(st.x, st.y, 14, 2.6, { pal: GOLD_FX, front: true });
              }
              drawPixelBolt(f, st.x + (i % 2 === 0 ? -24 : 24), 0, st.x, st.y + 38, '#ffffff', '#facc15', 16, false, Math.floor(t / 35));
              const dim = getScaledDims(sprites, 0.55 + i * 0.12);
              if (sprites) drawSpriteCentered(g, sprites.sil, st.x, st.y, dim.w, dim.h);
            }
          }
          // Gathering charge at central obelisk (1550..2050ms)
          if (t >= 1550) {
            const u = (t - 1550) / 500;
            disc(g, REST_X, REST_Y, 8 + u * 24, '#facc15', 0.45);
            disc(g, REST_X, REST_Y, 4 + u * 12, '#ffffff', 0.3);
            if (Math.random() < 0.7) {
              const a = Math.random() * 6.283;
              drawPixelBolt(f, REST_X + Math.cos(a) * 56, REST_Y + Math.sin(a) * 42, REST_X, REST_Y, '#ffffff', '#38bdf8', 8, false, Math.floor(t / 30));
            }
          }
        } else {
          if (!fired.impact) {
            fired.impact = true;
            shake = 15;
            zoom = 1.1;
            flash = 1;
            flashColor = '#fffbe0';
            negUntil = t + 130;
            onAudio('impact');
            buildCracks();
            for (let i = 0; i < 3; i++) gusts.push({ x: REST_X, y: FLOOR_Y, t0: t + i * 90, pal: GOLD_FX });
            addRing(REST_X, REST_Y, 82, 340, GOLD_FX, true);
            burst(REST_X, REST_Y, 34, 3.8, { pal: GOLD_FX, front: true });
          }
          if (t < 2480) {
            drawPixelBolt(f, REST_X + 6, 0, REST_X, FLOOR_Y, '#ffffff', '#facc15', 20, true, Math.floor(t / 35));
            drawPixelBolt(f, REST_X - 18, 0, REST_X + 4, FLOOR_Y - 12, '#e0f8ff', '#38bdf8', 24, false, Math.floor(t / 35) + 7);
          }
          const ck = Math.min(1, (t - 2050) / 160);
          oval(g, REST_X, FLOOR_Y, 40 * ck, 9 * ck, (q, b) => (q > 0.72 ? (b < 0.6 ? '#ffe048' : null) : '#141a30'));
          for (const pts of cracks) {
            const cnt = Math.floor((pts.length - 1) * ck);
            for (let i = 0; i < cnt; i++) line(g, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], '#141a30');
          }
          if (t >= 3050 && !fired.roar) {
            fired.roar = true;
            shake = 7;
            onAudio('roar');
            burst(REST_X, REST_Y, 22, 3.4, { pal: GOLD_FX, front: true });
          }
          if (t >= 3280 && !fired.card) {
            fired.card = true;
            onAudio('card');
            burst(66, 94, 14, 2.2, { pal: GOLD_FX, front: true });
          }
          const dim = getScaledDims(sprites, 1);
          const showColor = t >= 2320;
          const bob = Math.sin(t / 280) * 1.6;
          oval(g, REST_X, FLOOR_Y, 30, 6, (q, b) => (b < (1 - q) * 0.65 ? '#141a30' : null));
          if (sprites) drawSpriteCentered(g, showColor ? sprites.color : sprites.sil, REST_X, REST_Y + bob, dim.w, dim.h);
          else {
            fallbackSpritePhase = showColor ? 'color' : 'sil';
            fallbackSpriteY = REST_Y + bob;
          }
        }
      }

      // -----------------------------------------------------------------------
      // ARCHETYPE 5: ICE — GLACIAL CRYSTAL SANCTUARY (Articuno / Ice)
      // -----------------------------------------------------------------------
      else if (archetype === 'ice') {
        targetBar = t < 2000 ? smooth(0, 260, t) * 14 : lerp(15.5, 11.5, smooth(2450, 2850, t));
        g.drawImage(getIceSanctuary(), 0, 0);

        // 3-depth pixel blizzard snowflakes
        if (Math.random() < 0.85 * k) {
          emit({
            x: CW + 4, y: Math.random() * CH,
            vx: -(3.2 + Math.random() * 3.4), vy: 0.4 + Math.random() * 0.9,
            size: Math.random() > 0.65 ? 2 : 1, max: 1100, pal: ICE_FX, front: Math.random() < 0.5,
          });
        }

        if (t < 2100) {
          // Rotating pixel hexagonal frost lattice locking onto the altar + ice prism forming
          const u = clamp(t / 2100, 0, 1);
          for (let ring = 1; ring <= 2; ring++) {
            const rad = (ring * 24 + 8) * easeOut(u);
            for (let s = 0; s < 6; s++) {
              const a0 = (Math.PI / 3) * s + t * 0.0018 * (ring === 1 ? 1 : -1);
              const a1 = (Math.PI / 3) * (s + 1) + t * 0.0018 * (ring === 1 ? 1 : -1);
              line(
                f,
                REST_X + Math.cos(a0) * rad, REST_Y + Math.sin(a0) * rad,
                REST_X + Math.cos(a1) * rad, REST_Y + Math.sin(a1) * rad,
                ring === 1 ? '#ffffff' : '#9ee8ff'
              );
            }
          }
          // Glowing silhouette frozen inside crystal prism
          const dim = getScaledDims(sprites, 0.92);
          if (sprites && u > 0.35) drawSpriteCentered(g, sprites.sil, REST_X, REST_Y, dim.w, dim.h);
          else if (u > 0.35) fallbackSpritePhase = 'sil';
          if (t >= 1450 && !fired.glint) {
            fired.glint = true;
            onAudio('dash');
          }
          if (t >= 1450) drawStarGlint(f, REST_X, REST_Y - 12, 1 - (t - 1450) / 650, 1.1, ICE_FX, ICE_FX);
        } else {
          if (!fired.impact) {
            fired.impact = true;
            shake = 12;
            zoom = 1.08;
            flash = 0.95;
            flashColor = '#e8fbff';
            onAudio('impact');
            for (let i = 0; i < 3; i++) gusts.push({ x: REST_X, y: FLOOR_Y, t0: t + i * 95, pal: ICE_FX });
            // 34 tumbling faceted crystal shards!
            for (let i = 0; i < 34; i++) {
              const a = Math.random() * 6.283;
              const sp = 2.2 + Math.random() * 4.4;
              emit({
                kind: 'chunk', x: REST_X + (Math.random() - 0.5) * 26, y: REST_Y + (Math.random() - 0.5) * 34,
                vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1.4,
                grav: 0.16, drag: 0.98, size: 1.5 + Math.random() * 2.5, max: 1100,
                floor: FLOOR_Y + 2 + Math.random() * 20, bounces: 0,
                pal: ['#ffffff', '#e0f8ff', '#9ee8ff', '#58c4f4', '#2c84c8'], front: true,
              });
            }
          }
          if (t >= 3050 && !fired.roar) {
            fired.roar = true;
            shake = 6;
            onAudio('roar');
            burst(REST_X, REST_Y, 24, 3.0, { pal: ICE_FX, front: true });
          }
          if (t >= 3260 && !fired.card) {
            fired.card = true;
            onAudio('card');
            burst(66, 94, 14, 2.2, { pal: ICE_FX, front: true });
          }
          const dim = getScaledDims(sprites, 1);
          const bob = Math.sin(t / 300) * 1.6;
          oval(g, REST_X, FLOOR_Y, 30, 6, (q, b) => (b < (1 - q) * 0.65 ? '#2c84c8' : null));
          if (sprites) drawSpriteCentered(g, sprites.color, REST_X, REST_Y + bob, dim.w, dim.h);
          else {
            fallbackSpritePhase = 'color';
            fallbackSpriteY = REST_Y + bob;
          }
        }
      }

      // -----------------------------------------------------------------------
      // ARCHETYPE 6: SHADOW — DISTORTION WORLD RIFT (Giratina / Dark / Ghost)
      // -----------------------------------------------------------------------
      else if (archetype === 'shadow') {
        targetBar = t < 2100 ? smooth(0, 260, t) * 15 : lerp(16, 11.5, smooth(2500, 2900, t));
        g.drawImage(getShadowDistortion(), 0, 0);

        if (t < 2150) {
          const openU = easeOut(clamp(t / 1500, 0, 1));
          // Jagged Bayer-dithered pixel dimensional rift tearing vertically open!
          const rh = Math.round(62 * openU);
          const rw = Math.round(24 * openU);
          for (let y = REST_Y - rh; y <= REST_Y + rh; y++) {
            const ny = (y - REST_Y) / Math.max(1, rh);
            const hw = Math.round((1 - Math.abs(ny)) * rw * (1 + Math.sin(y * 0.25 + t * 0.01) * 0.22));
            if (hw < 1) continue;
            line(g, REST_X - hw, y, REST_X + hw, y, '#090310');
            px(g, REST_X - hw, y, '#f43f5e');
            px(g, REST_X + hw, y, '#c060f4');
            if (hw > 2) {
              px(g, REST_X - hw + 1, y, '#fff0f8');
              px(g, REST_X + hw - 1, y, '#f4a8ff');
            }
          }
          // Inward-pulled void motes sucked into rift
          if (Math.random() < 0.75 * k) {
            const a = Math.random() * 6.283;
            const d = 56 + Math.random() * 44;
            emit({
              x: REST_X + Math.cos(a) * d, y: REST_Y + Math.sin(a) * d,
              vx: -Math.cos(a) * 2.1, vy: -Math.sin(a) * 2.1,
              size: 2, max: 460, pal: SHADOW_FX, front: true,
            });
          }
          // Crimson eyes ignite inside rift at 1100ms!
          if (t >= 1100) {
            if (!fired.eyes) {
              fired.eyes = true;
              onAudio('dash');
            }
            const eb = 0.5 + 0.5 * Math.sin((t - 1100) / 110);
            disc(f, REST_X - 7, REST_Y - 12, 2.2, '#f43f5e');
            disc(f, REST_X + 7, REST_Y - 12, 2.2, '#f43f5e');
            px(f, REST_X - 7, REST_Y - 12, '#ffffff');
            px(f, REST_X + 7, REST_Y - 12, '#ffffff');
            if (t >= 1550) drawStarGlint(f, REST_X, REST_Y - 12, eb, 1.0, ['#ffffff', '#fda4af', '#f43f5e'], SHADOW_FX);
          }
        } else {
          if (!fired.impact) {
            fired.impact = true;
            shake = 15;
            zoom = 1.1;
            flash = 1;
            flashColor = '#f8d8ff';
            negUntil = t + 140;
            onAudio('impact');
            addRing(REST_X, REST_Y, 88, 360, SHADOW_FX, true);
            for (let i = 0; i < 4; i++) gusts.push({ x: REST_X, y: FLOOR_Y, t0: t + i * 90, pal: SHADOW_FX });
            burst(REST_X, REST_Y, 34, 3.6, { pal: SHADOW_FX, kind: 'round', front: true });
          }
          if (t < 2520) {
            drawPixelBolt(f, REST_X - 38, 12, REST_X, REST_Y, '#ffffff', '#f43f5e', 18, false, Math.floor(t / 35));
            drawPixelBolt(f, REST_X + 38, 12, REST_X, REST_Y, '#ffffff', '#c060f4', 18, false, Math.floor(t / 35) + 4);
          }
          if (t >= 3100 && !fired.roar) {
            fired.roar = true;
            shake = 8;
            onAudio('roar');
            burst(REST_X, REST_Y, 24, 3.3, { pal: SHADOW_FX, front: true });
          }
          if (t >= 3320 && !fired.card) {
            fired.card = true;
            onAudio('card');
            burst(66, 94, 14, 2.2, { pal: SHADOW_FX, front: true });
          }
          const dim = getScaledDims(sprites, 1);
          const showColor = t >= 2420;
          const bob = Math.sin(t / 290) * 1.8;
          oval(g, REST_X, FLOOR_Y, 32, 7, (q, b) => (b < (1 - q) * 0.72 ? '#0b0416' : null));
          if (sprites) drawSpriteCentered(g, showColor ? sprites.color : sprites.sil, REST_X, REST_Y + bob, dim.w, dim.h);
          else {
            fallbackSpritePhase = showColor ? 'color' : 'sil';
            fallbackSpriteY = REST_Y + bob;
          }
        }
      }

      // -----------------------------------------------------------------------
      // ARCHETYPE 7: COSMIC — STARFALL METEOR & OBSERVATORY (Mewtwo / Deoxys)
      // -----------------------------------------------------------------------
      else if (archetype === 'cosmic') {
        targetBar = t < 2050 ? smooth(0, 240, t) * 15 : lerp(16, 11.5, smooth(2450, 2850, t));
        if (t < 2050) {
          g.drawImage(getCosmicSpace(), 0, 0);
          // Pixel meteor streaking across deep space into the planet!
          const u = easeIn(clamp(t / 2050, 0, 1));
          const mx = lerp(34, 236, u);
          const my = lerp(18, 124, u);
          const mr = 4 + u * 8;
          if (!fired.launch && t > 120) {
            fired.launch = true;
            onAudio('dash');
          }
          // Plasma tail & bow shock
          for (let i = 5; i >= 1; i--) {
            disc(g, mx - i * 8, my - i * 4.2, mr * (1.1 - i * 0.14), COSMIC_FX[Math.min(4, i)], 0.25 + i * 0.12);
          }
          disc(g, mx, my, mr + 2, '#f472b6', 0.35);
          disc(g, mx, my, mr, '#ffffff');
          if (Math.random() < 0.8 * k) {
            emit({
              x: mx, y: my, vx: -(1.5 + Math.random() * 2), vy: -(0.6 + Math.random() * 1.4),
              size: 2, max: 380, pal: COSMIC_FX, front: true,
            });
          }
        } else {
          g.drawImage(getCosmicObservatory(), 0, 0);
          if (!fired.impact) {
            fired.impact = true;
            shake = 14;
            zoom = 1.1;
            flash = 1;
            flashColor = '#ffe8f8';
            negUntil = t + 130;
            onAudio('impact');
            buildCracks();
            addRing(REST_X, REST_Y, 84, 340, COSMIC_FX, true);
            for (let i = 0; i < 4; i++) gusts.push({ x: REST_X, y: FLOOR_Y, t0: t + i * 90, pal: COSMIC_FX });
            burst(REST_X, REST_Y, 32, 3.6, { pal: COSMIC_FX, kind: 'round', front: true });
          }
          // Rising DNA / Starlight double-helix sparkles around sprite!
          if (t >= 2300) {
            const ph = (t - 2300) * 0.008;
            for (let i = 0; i < 12; i++) {
              const yy = FLOOR_Y - ((i * 11 + (t - 2300) * 0.04) % 108);
              const ang = ph + i * 0.55;
              const x1 = REST_X + Math.cos(ang) * 32;
              const x2 = REST_X - Math.cos(ang) * 32;
              disc(Math.sin(ang) > 0 ? f : g, x1, yy, 1.4, '#ffe0f4');
              disc(Math.sin(ang) < 0 ? f : g, x2, yy, 1.4, '#a78bfa');
            }
          }
          if (t >= 3100 && !fired.roar) {
            fired.roar = true;
            shake = 7;
            onAudio('roar');
            burst(REST_X, REST_Y, 22, 3.2, { pal: COSMIC_FX, front: true });
          }
          if (t >= 3320 && !fired.card) {
            fired.card = true;
            onAudio('card');
            burst(66, 94, 14, 2.2, { pal: COSMIC_FX, front: true });
          }
          const dim = getScaledDims(sprites, 1);
          const showColor = t >= 2380;
          const bob = Math.sin(t / 300) * 2.0;
          oval(g, REST_X, FLOOR_Y, 30, 6, (q, b) => (b < (1 - q) * 0.65 ? '#201650' : null));
          if (sprites) drawSpriteCentered(g, showColor ? sprites.color : sprites.sil, REST_X, REST_Y + bob, dim.w, dim.h);
          else {
            fallbackSpritePhase = showColor ? 'color' : 'sil';
            fallbackSpriteY = REST_Y + bob;
          }
        }
      }

      // -----------------------------------------------------------------------
      // ARCHETYPE 8: SACRED — HALL OF ORIGIN (Arceus / Sacred Legendaries)
      // -----------------------------------------------------------------------
      else {
        targetBar = t < 2000 ? smooth(0, 260, t) * 13.5 : lerp(14.5, 11.5, smooth(2450, 2850, t));
        g.drawImage(getSacredHall(), 0, 0);

        if (t < 2100) {
          const u = easeOut(clamp(t / 1900, 0, 1));
          // Descending Bayer-dithered heavenly golden light pillar
          const pw = Math.round(32 * u);
          for (let y = 0; y < FLOOR_Y; y++) {
            for (let x = REST_X - pw; x <= REST_X + pw; x++) {
              const dist = Math.abs(x - REST_X) / Math.max(1, pw);
              if (bay(x, y) < dist * 1.15) continue;
              g.fillStyle = dist < 0.35 ? '#ffffff' : '#fff6b0';
              g.fillRect(x, y, 1, 1);
            }
          }
          // 8 orbiting sacred plates converging into center!
          const orbitR = lerp(68, 12, easeIn(clamp(t / 2050, 0, 1)));
          for (let i = 0; i < 8; i++) {
            const a = (i / 8) * 6.283 + t * 0.004;
            const px0 = REST_X + Math.cos(a) * orbitR;
            const py0 = REST_Y + Math.sin(a) * orbitR * 0.48;
            const tc = Math.sin(a) > 0 ? f : g;
            rect(tc, px0 - 3, py0 - 2, 6, 4, '#fde047');
            rect(tc, px0 - 2, py0 - 1, 4, 2, '#ffffff');
          }
          if (t >= 1350 && !fired.chime) {
            fired.chime = true;
            onAudio('dash');
          }
          if (u > 0.3) {
            const dim = getScaledDims(sprites, 1);
            if (sprites) drawSpriteCentered(g, sprites.sil, REST_X, REST_Y, dim.w, dim.h);
            else fallbackSpritePhase = 'sil';
          }
        } else {
          if (!fired.impact) {
            fired.impact = true;
            shake = 10;
            zoom = 1.07;
            flash = 1;
            flashColor = '#fffce0';
            onAudio('impact');
            addRing(REST_X, REST_Y, 88, 380, GOLD_FX, true);
            addRing(REST_X, REST_Y, 54, 300, ['#ffffff', '#fff6b0'], true);
            for (let i = 0; i < 3; i++) gusts.push({ x: REST_X, y: FLOOR_Y, t0: t + i * 100, pal: GOLD_FX });
            burst(REST_X, REST_Y, 32, 3.2, { pal: GOLD_FX, front: true });
          }
          if (t < 2700) drawStarGlint(f, REST_X, REST_Y - 10, 1 - (t - 2100) / 600, 1.35, GOLD_FX, GOLD_FX);
          if (t >= 3050 && !fired.roar) {
            fired.roar = true;
            shake = 6;
            onAudio('roar');
            burst(REST_X, REST_Y, 22, 2.8, { pal: GOLD_FX, front: true });
          }
          if (t >= 3260 && !fired.card) {
            fired.card = true;
            onAudio('card');
            burst(66, 94, 14, 2.0, { pal: GOLD_FX, front: true });
          }
          const dim = getScaledDims(sprites, 1);
          const bob = Math.sin(t / 320) * 1.6;
          oval(g, REST_X, FLOOR_Y, 30, 6, (q, b) => (b < (1 - q) * 0.6 ? '#7b87ad' : null));
          if (sprites) drawSpriteCentered(g, sprites.color, REST_X, REST_Y + bob, dim.w, dim.h);
          else {
            fallbackSpritePhase = 'color';
            fallbackSpriteY = REST_Y + bob;
          }
        }
      }

      // =======================================================================
      // SHARED PIXEL RINGS, PERSPECTIVE GUSTS & PARTICLES
      // =======================================================================
      for (let i = gusts.length - 1; i >= 0; i--) {
        const gu = gusts[i];
        const age = t - gu.t0;
        if (age < 0) continue;
        const u = age / 420;
        if (u >= 1) {
          gusts.splice(i, 1);
          continue;
        }
        const rx = 18 + easeOut(u) * 145;
        const ry = 4 + easeOut(u) * 26;
        oval(f, gu.x, gu.y, rx, ry, (q, b) => (q < 0.76 || b < u * 0.95 ? null : u < 0.35 ? '#ffffff' : gu.pal[1] ?? '#ffffff'));
      }

      for (let i = rings.length - 1; i >= 0; i--) {
        const R = rings[i];
        R.life += dt;
        if (R.life > R.max) {
          rings.splice(i, 1);
          continue;
        }
        const u = R.life / R.max;
        const rad = Math.max(2, easeOut(u) * R.R);
        const th = Math.max(1, (1 - u) * 3.5);
        const col = R.pal[Math.min(R.pal.length - 1, Math.floor(u * (R.pal.length - 1)))];
        ringPx(R.front ? f : g, R.x, R.y, rad, th, col, u * 0.7);
      }

      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        p.life += dt;
        if (p.life > p.max) {
          parts.splice(i, 1);
          continue;
        }
        const u = p.life / p.max;
        p.vx *= p.drag ** k;
        p.vy = p.vy * p.drag ** k + p.grav * k;
        p.x += p.vx * k;
        p.y += p.vy * k;
        const tc = p.front ? f : g;

        if (p.kind === 'chunk') {
          if (p.floor !== undefined && p.y > p.floor && p.vy > 0) {
            if (!p.bounces) {
              p.bounces = 1;
              p.vy *= -0.36;
              p.vx *= 0.55;
            } else {
              p.vy = 0;
              p.vx = 0;
              p.grav = 0;
              p.y = p.floor;
            }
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
        if (p.kind === 'round') {
          disc(tc, p.x, p.y, Math.max(0.8, p.size * (1 - u * 0.5)), col, u * 0.5);
        } else {
          tc.fillStyle = col;
          tc.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
        }
      }

      // Smooth dynamic camera, stepped 6-level flash & letterbox bar easing
      shake *= 0.84 ** k;
      zoom = lerp(zoom, 1, Math.min(1, k * 0.16));
      flash = Math.max(0, flash - dt / 380);
      barPct = lerp(barPct, targetBar, Math.min(1, k * 0.24));

      const shakeX = shake > 0.4 ? Math.round((Math.random() - 0.5) * shake * 2) : 0;
      const shakeY = shake > 0.4 ? Math.round((Math.random() - 0.5) * shake * 2) : 0;

      return {
        shakeX,
        shakeY,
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
