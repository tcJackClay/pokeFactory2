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

export type Batch2Archetype =
  | 'burned_bell_tower'
  | 'braille_chamber'
  | 'magma_origin'
  | 'abyssal_sea';

export type Batch2AudioEvent = 'dash' | 'boom' | 'impact' | 'roar' | 'card';

export interface Batch2FrameOutput {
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

export interface Batch2Controller {
  step: (
    dtMs: number,
    bgCtx: CanvasRenderingContext2D,
    fgCtx: CanvasRenderingContext2D,
    sprites: SpriteVariants | null,
    onAudio: (ev: Batch2AudioEvent) => void
  ) => Batch2FrameOutput;
  isDone: () => boolean;
  drawInspectStill?: (ctx: CanvasRenderingContext2D, which: number) => void;
}

const SACRED_FX = ['#ffffff', '#fff6a8', '#ffb838', '#f97316', '#ef4444'];
const RAINBOW_BANDS = ['#ff5a5f', '#ff9f40', '#ffe45e', '#4be89a', '#56ccf2', '#7a7cff', '#d47cff'];
const BRAILLE_FX = ['#ffffff', '#fef08a', '#f59e0b', '#38bdf8', '#94a3b8'];
const MAGMA_FX = ['#ffffff', '#fff4a8', '#ffaa2c', '#f04818', '#7c1810'];
const ABYSS_FX = ['#ffffff', '#d8f8ff', '#58d4ff', '#1c88e0', '#0c3b82'];
const STORM_CLOUD = ['#8ea6c2', '#647ca0', '#405478', '#25324e', '#141c30'];
const DAWN_CLOUD = ['#fff8e0', '#ffd8a8', '#f29c78', '#b86472', '#6c3c5c'];

const RUIN_MASONRY = { hi: '#8c9ab0', lit: '#68768e', mid: '#4c5870', sh: '#323c52', dark: '#1c2234' };
const BASALT_MASONRY = { hi: '#5a4448', lit: '#423036', mid: '#2c2026', sh: '#1c1418', dark: '#100a0e' };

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
// 1. BURNED / BELL TOWER (Ecruteak City Pagoda — Twilight Ash -> Golden Sunrise)
// =============================================================================

function drawBellTowerScene(sc: CanvasRenderingContext2D, dawn: boolean): void {
  // Sky: smoky violet-crimson twilight vs radiant Johto golden sunrise
  drawGradientSky(
    sc,
    dawn
      ? ['#2c4a8c', '#6a70b2', '#cc746c', '#f6ac62', '#fff0a4']
      : ['#100c1a', '#221428', '#3c1c2c', '#5c2830', '#7c3a34'],
    0,
    124
  );

  // Soft horizon clouds
  const cPal = dawn ? DAWN_CLOUD : ['#5a3a48', '#422836', '#2e1a28', '#1e121e', '#120b16'];
  cloudPuff(sc, 76, 48, 22, 1.1, 0, cPal);
  cloudPuff(sc, 246, 42, 26, 2.3, 0, cPal);
  if (dawn) {
    // Rising Johto golden sun disc behind distant hills (cx = 236, cy = 86)
    disc(sc, 236, 86, 28, '#ffe078', 0.65);
    disc(sc, 236, 86, 17, '#fff6c4');
    disc(sc, 236, 86, 11, '#ffffff');
  }

  // Distant Johto mountains & autumn maple treeline along horizon (y = 88..122)
  const hillCol = dawn ? '#5e4668' : '#1e1624';
  const treeCol = dawn ? '#9e3e36' : '#2a1820';
  for (let x = 0; x < CW; x++) {
    const mh = Math.round(18 + Math.sin(x * 0.025) * 9 + Math.cos(x * 0.06) * 5);
    line(sc, x, 122 - mh, x, 122, hillCol);
    const th = Math.round(7 + Math.sin(x * 0.17) * 3 + Math.cos(x * 0.31) * 2);
    line(sc, x, 122 - th, x, 122, treeCol);
  }

  // Distant charred silhouette of the twin Burned Tower on the left horizon (x = 34..62)
  const btCol = dawn ? '#3a2434' : '#140c14';
  rect(sc, 40, 84, 18, 36, btCol);
  // Broken charred upper roof eaves on Burned Tower
  rect(sc, 34, 96, 30, 4, btCol);
  rect(sc, 38, 86, 14, 4, btCol);
  line(sc, 43, 84, 45, 76, btCol);
  line(sc, 52, 84, 54, 78, btCol);
  if (!dawn) {
    // Faint glowing orange embers still smoldering inside Burned Tower ruin
    px(sc, 46, 92, '#ff8828');
    px(sc, 50, 102, '#ff5820');
    px(sc, 44, 106, '#ffe066');
  }

  // Iconic Crimson-Lacquered Bell Tower (Tin Tower) Pagoda Rooftop Platform!
  // Upturned dark-teal ceramic pagoda roof eaves flanking behind the rooftop deck
  for (const [rx, rw, dir] of [[0, 68, -1], [252, 68, 1]] as const) {
    for (let i = 0; i < 16; i++) {
      const y = 114 + i;
      const curve = Math.round(((16 - i) * (16 - i)) / 24);
      const x0 = dir < 0 ? rx : rx + Math.max(0, 14 - i);
      const x1 = dir < 0 ? rx + rw - Math.max(0, 14 - i) : CW - 1;
      line(sc, x0, y - (dir < 0 ? Math.min(8, curve) : 0), x1, y - (dir > 0 ? Math.min(8, curve) : 0), i < 3 ? '#468488' : i < 10 ? '#244e56' : '#163038');
    }
    // Golden ridge cap & hanging wind-bell (风铃)
    const tipX = dir < 0 ? 12 : CW - 13;
    rect(sc, tipX - 2, 104, 5, 4, '#ffd84d');
    line(sc, tipX, 108, tipX, 114, '#e2a830');
    rect(sc, tipX - 2, 114, 5, 5, '#ffe878');
    px(sc, tipX, 119, '#ff5a5f');
  }

  // Crimson lacquered pagoda veranda railing & gold-capped corner posts (y = 116..126)
  rect(sc, 0, 117, CW, 2, dawn ? '#dc3c38' : '#782026');
  line(sc, 0, 117, CW - 1, 117, dawn ? '#ff8a66' : '#a83438');
  rect(sc, 0, 122, CW, 3, dawn ? '#b8282a' : '#58161c');
  for (let x = 24; x < CW; x += 34) {
    rect(sc, x - 2, 114, 5, 13, dawn ? '#c83030' : '#681a20');
    rect(sc, x - 2, 112, 5, 3, '#ffd84d');
    px(sc, x, 111, '#fff6b0');
  }

  // Polished cedarwood pagoda deck planks (y = 125..180)
  rect(sc, 0, 125, CW, 3, dawn ? '#c47c48' : '#523028');
  for (let y = 128; y < CH; y++) {
    const shade = dawn
      ? y < 144 ? '#8a4c2e' : y < 162 ? '#6e3a24' : '#52281a'
      : y < 144 ? '#361e1c' : y < 162 ? '#261416' : '#180c10';
    sc.fillStyle = shade;
    sc.fillRect(0, y, CW, 1);
    if (y % 5 === 0) line(sc, 0, y, CW - 1, y, dawn ? '#422014' : '#10080c');
  }
  for (let i = -4; i <= 5; i++) {
    line(sc, 160 + i * 38, 127, 160 + i * 74, CH - 1, dawn ? '#482216' : '#12080c');
  }
  // Golden sacred inlaid medallion right under Ho-Oh's perch (REST_X = 214)
  oval(sc, 214, 140, 48, 9, (q, b) =>
    q > 0.84 ? '#ffd84d' : q > 0.74 ? (dawn ? '#b8282a' : '#4a1218') : b < 0.2 ? '#f59e0b' : null
  );
}

function getBellTowerTwilight(): HTMLCanvasElement {
  return cached('bell_tower_twilight', (sc) => drawBellTowerScene(sc, false));
}

function getBellTowerDawn(): HTMLCanvasElement {
  return cached('bell_tower_dawn', (sc) => drawBellTowerScene(sc, true));
}

// =============================================================================
// 2. ANCIENT BRAILLE CHAMBER (Sealed Chamber / Snowpoint Temple Megaliths)
// =============================================================================

function drawBrailleGlyphs(
  sc: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  cols: number,
  rows: number,
  litCol: string,
  dimCol: string,
  litCount: number
): void {
  let idx = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      // Deterministic Braille 2x3 cell pattern
      const mask = 1 + ((r * 13 + c * 29 + 7) % 62);
      const bx = x0 + c * 9;
      const by = y0 + r * 11;
      const active = idx < litCount;
      for (let py = 0; py < 3; py++) {
        for (let px0 = 0; px0 < 2; px0++) {
          const bit = (mask >> (py * 2 + px0)) & 1;
          if (!bit) continue;
          const dx = bx + px0 * 3;
          const dy = by + py * 3;
          rect(sc, dx, dy, 2, 2, active ? litCol : dimCol);
          if (active) px(sc, dx, dy, '#ffffff');
        }
      }
      idx++;
    }
  }
}

function drawBrailleChamber(sc: CanvasRenderingContext2D, unsealed: boolean): void {
  // Deep ancient stone vault
  drawGradientSky(sc, unsealed ? ['#141c2c', '#1c283e', '#263450'] : ['#0a0e18', '#101624', '#161e30'], 0, 126);

  // Left & Right carved megalithic stone walls with ancient Braille tablets!
  fillMasonry(sc, 0, 0, 152, 126, RUIN_MASONRY, 16, 10);
  fillMasonry(sc, 276, 0, 44, 126, RUIN_MASONRY, 14, 10);

  // Recessed carved left Braille stone tablet (x = 18..128, y = 34..108)
  rect(sc, 18, 34, 110, 74, '#1a2030');
  rect(sc, 20, 36, 106, 70, '#2a344a');
  line(sc, 20, 36, 125, 36, '#68768e');
  drawGoldFrieze(sc, 18, 30, 110, '#141a28', '#fde047', '#d97706', '#38bdf8');
  // Base recessed dim Braille dots carved into stone tablet
  drawBrailleGlyphs(sc, 28, 44, 10, 5, '#fde047', '#182032', unsealed ? 50 : 0);

  // Flanking carved temple pillars around the central Sealed Gate (TX = 214)
  const TX = 214;
  for (const px0 of [TX - 62, TX + 46]) {
    fillMasonry(sc, px0, 16, 16, 110, RUIN_MASONRY, 8, 8);
    rect(sc, px0 - 2, 14, 20, 4, '#8c9ab0');
    drawGoldFrieze(sc, px0 - 1, 18, 18, '#141a28', '#fde047', '#d97706', '#38bdf8');
    rect(sc, px0 - 2, 120, 20, 6, '#68768e');
  }

  // Central Monumental Sealed Stone Gate (x = 168..260, y = 22..126)
  rect(sc, TX - 46, 18, 92, 8, '#68768e');
  line(sc, TX - 46, 18, TX + 45, 18, '#a0aec6');
  if (!unsealed) {
    // Intact heavy carved stone slab blocking the chamber
    fillMasonry(sc, TX - 44, 26, 88, 100, RUIN_MASONRY, 14, 10);
    // Central carved circular ancient crest on sealed door
    ringPx(sc, TX, 78, 28, 2, '#1c2234');
    ringPx(sc, TX, 78, 26, 1, '#68768e');
    line(sc, TX, 26, TX, 126, '#141a28');
  } else {
    // Unsealed dark inner sanctuary alcove glowing with ancient cyan-gold energy!
    rect(sc, TX - 44, 26, 88, 100, '#0a1020');
    oval(sc, TX, 78, 36, 42, (q, b) => (b < (1 - q) * 0.72 ? (q < 0.45 ? '#38bdf8' : '#1e3a6e') : null));
    // Jagged broken stone jamb edges along left & right sides of open gateway
    for (let y = 26; y < 126; y += 8) {
      const wL = 3 + ((y * 7) % 8);
      const wR = 3 + ((y * 11) % 8);
      rect(sc, TX - 44, y, wL, 8, '#323c52');
      px(sc, TX - 44 + wL, y, '#8c9ab0');
      rect(sc, TX + 44 - wR, y, wR, 8, '#323c52');
      px(sc, TX + 44 - wR - 1, y, '#8c9ab0');
    }
  }

  // Carved megalithic stone sanctuary floor (y = 126..180)
  rect(sc, 0, 126, CW, 4, '#8c9ab0');
  fillMasonry(sc, 0, 130, CW, CH - 130, RUIN_MASONRY, 22, 10);
  // Recessed ancient geometric floor circle under TX = 214
  oval(sc, TX, 140, 48, 9, (q) => (q > 0.84 ? (unsealed ? '#fde047' : '#68768e') : q > 0.74 ? '#1c2234' : null));
}

function getBrailleChamber(unsealed: boolean): HTMLCanvasElement {
  return cached(`braille_chamber_${unsealed ? 'open' : 'sealed'}`, (sc) => drawBrailleChamber(sc, unsealed));
}

// =============================================================================
// 3. CAVE OF ORIGIN MAGMA CHAMBER (Groudon / Heatran / Moltres / Volcanion)
// =============================================================================

function drawMagmaOrigin(sc: CanvasRenderingContext2D, drought: boolean): void {
  // Cavern upper vault: smoky volcanic crimson-black vs blazing golden Drought sunbeams!
  drawGradientSky(
    sc,
    drought
      ? ['#6a2210', '#b84218', '#e87a24', '#ffb840', '#fff098']
      : ['#0c060a', '#1c0c12', '#341418', '#541e18', '#782c18'],
    0,
    108
  );

  // Overhead skylight break in volcanic cavern ceiling (x = 136..256)
  if (drought) {
    // Blinding diagonal golden Drought sunbeams slicing down into the basalt cavern!
    for (let i = 0; i < 4; i++) {
      const sx = 128 + i * 32;
      for (let y = 0; y < 126; y++) {
        const xOff = Math.round(y * 0.22);
        const bw = 10 + Math.floor(y * 0.08);
        for (let x = sx - xOff; x < sx - xOff + bw; x++) {
          if (x >= 0 && x < CW && bay(x, y) < 0.42) px(sc, x, y, i % 2 === 0 ? '#fff6b8' : '#ffd258');
        }
      }
    }
  }

  // Natural jagged volcanic basalt cavern walls framing left & right edges (no square castle bricks!)
  for (let y = 0; y < 128; y++) {
    const edgeL = clamp(36 + Math.round(Math.sin(y * 0.09) * 7 + Math.cos(y * 0.23) * 4 + (y < 24 ? (24 - y) * 0.6 : 0)), 24, 56);
    const edgeR = clamp(CW - 36 - Math.round(Math.cos(y * 0.085 + 1.4) * 7 + Math.sin(y * 0.21) * 4 + (y < 24 ? (24 - y) * 0.6 : 0)), CW - 56, CW - 24);
    for (let x = 0; x < edgeL; x++) {
      const dist = edgeL - x;
      const vein = (x + y * 2) % 29 === 0 && dist > 3 && dist < 14;
      const col = dist <= 1 ? (drought ? '#ffaa44' : '#ff6824') : vein ? '#ff7018' : dist <= 5 ? (bay(x, y) < 0.5 ? '#5a3638' : '#321c22') : bay(x, y) < 0.35 ? '#201218' : '#120a0e';
      px(sc, x, y, col);
    }
    for (let x = edgeR; x < CW; x++) {
      const dist = x - edgeR;
      const vein = (x - y * 2 + 320) % 29 === 0 && dist > 3 && dist < 14;
      const col = dist <= 1 ? (drought ? '#ffaa44' : '#ff6824') : vein ? '#ff7018' : dist <= 5 ? (bay(x, y) < 0.5 ? '#5a3638' : '#321c22') : bay(x, y) < 0.35 ? '#201218' : '#120a0e';
      px(sc, x, y, col);
    }
  }
  for (let i = 0; i < 11; i++) {
    const sx = 34 + i * 25;
    if (drought && sx > 122 && sx < 252) continue;
    const sh = 14 + ((i * 19) % 24);
    for (let y = 0; y < sh; y++) {
      const hw = Math.max(1, Math.round((1 - y / sh) * 7));
      line(sc, sx - hw, y, sx + hw, y, '#1c1418');
      px(sc, sx - hw, y, drought ? '#ffaa44' : '#ff6824');
    }
  }

  // Irregular jagged volcanic basalt crags rising out of the incandescent magma lake
  for (const [rx, rw, rh, skew] of [[82, 40, 26, -5], [146, 30, 17, 4], [258, 42, 28, -4]] as const) {
    for (let y = 0; y < rh; y++) {
      const u = y / rh;
      const jag = Math.round(Math.sin(y * 0.55 + rx) * 2.5);
      const hw = Math.max(2, Math.round(u * (rw / 2)) + jag);
      const cx = rx + Math.round((1 - u) * skew);
      const Y = 108 - rh + y;
      line(sc, cx - hw, Y, cx + hw, Y, '#24161c');
      line(sc, cx - hw, Y, cx - Math.max(0, hw - 2), Y, drought ? '#ffb848' : '#ff6824');
    }
  }

  // Incandescent bubbling magma lake (y = 104..134)
  for (let y = 104; y < 134; y++) {
    const u = (y - 104) / 30;
    sc.fillStyle = u < 0.25 ? '#ffe058' : u < 0.6 ? '#ff7018' : '#c82810';
    sc.fillRect(0, y, CW, 1);
    for (let x = 0; x < CW; x++) {
      const ripple = Math.sin(x * 0.09 + y * 0.45);
      if (ripple > 0.62 && bay(x, y) < 0.55) px(sc, x, y, '#fff8b8');
      else if (ripple < -0.58 && bay(x, y) < 0.5) px(sc, x, y, '#7c1810');
    }
  }

  // Foreground dark jagged obsidian-basalt cliff terrace (y = 128..180)
  rect(sc, 0, 128, CW, 4, drought ? '#ffb848' : '#8a3824');
  fillMasonry(sc, 0, 132, CW, CH - 132, BASALT_MASONRY, 18, 9);
  // Glowing crimson lava veins pulsing through basalt ledge cracks
  for (const [x0, y0, x1, y1] of [[24, 142, 76, 158], [244, 150, 304, 166], [116, 156, 154, 174]]) {
    line(sc, x0, y0, x1, y1, '#ff6a1a');
    line(sc, x0, y0 - 1, x1, y1 - 1, '#ffe468');
  }
}

function getMagmaOrigin(drought: boolean): HTMLCanvasElement {
  return cached(`magma_origin_${drought ? 'drought' : 'dark'}`, (sc) => drawMagmaOrigin(sc, drought));
}

// =============================================================================
// 4. ABYSSAL SEA -> FULL-SCREEN PIXEL SURF WAVE -> STORM SEA (Kyogre / Lugia)
// =============================================================================

function getAbyssalDepths(): HTMLCanvasElement {
  return cached('abyssal_depths', (sc) => {
    // Deep oceanic trench gradient from moonlight surface far above down into abyssal midnight
    drawGradientSky(sc, ['#0f3460', '#0a2244', '#071732', '#051024', '#030a18'], 0, CH);
    // Faint undulating caustic moonlight shafts near the ocean surface (y = 0..48)
    for (let i = 0; i < 5; i++) {
      const sx = 44 + i * 62;
      for (let y = 0; y < 56; y++) {
        const hw = Math.max(1, Math.round((1 - y / 56) * 14));
        for (let x = sx - hw; x <= sx + hw; x++) {
          if (bay(x, y) < (1 - y / 56) * 0.32) px(sc, x, y, '#48a4e0');
        }
      }
    }
    // Silhouetted jagged abyssal sea-trench ridges framing left & right edges
    for (let y = 24; y < CH; y++) {
      const wL = Math.round(18 + ((y - 24) / CH) * 32 + Math.sin(y * 0.11) * 5);
      const wR = Math.round(18 + ((y - 24) / CH) * 32 + Math.cos(y * 0.1) * 5);
      line(sc, 0, y, wL, y, '#020712');
      px(sc, wL, y, '#143866');
      line(sc, CW - wR, y, CW - 1, y, '#020712');
      px(sc, CW - wR, y, '#143866');
    }
  });
}

function getStormSea(): HTMLCanvasElement {
  return cached('abyssal_storm_sea', (sc) => {
    // Tempestuous marine storm sky
    drawGradientSky(sc, ['#091224', '#10203e', '#1a325c', '#26467a', '#385c94'], 0, 108);
    // Layered boiling thunderheads across horizon
    cloudPuff(sc, 58, 34, 24, 0.7, 0, STORM_CLOUD);
    cloudPuff(sc, 152, 28, 28, 1.9, 0, STORM_CLOUD);
    cloudPuff(sc, 258, 36, 26, 3.1, 0, STORM_CLOUD);

    // Jagged dark basalt sea-stacks / Whirlpool Islands rocks on far left & right horizon
    for (const [rx, rw, rh] of [[24, 42, 34], [292, 46, 38], [88, 22, 16]]) {
      for (let y = 0; y < rh; y++) {
        const hw = Math.round((y / rh) * (rw / 2));
        const Y = 108 - rh + y;
        line(sc, rx - hw, Y, rx + hw, Y, '#121c30');
        px(sc, rx - hw, Y, '#4a6a98');
      }
    }

    // Raging stormy ocean waves with pixel whitecaps (y = 104..180)
    for (let y = 104; y < CH; y++) {
      const u = (y - 104) / (CH - 104);
      sc.fillStyle = u < 0.25 ? '#12366c' : u < 0.6 ? '#0c2856' : '#081b3e';
      sc.fillRect(0, y, CW, 1);
      for (let x = 0; x < CW; x++) {
        const wv = Math.sin(x * 0.08 + y * 0.35) + Math.cos(x * 0.03 - y * 0.2);
        if (wv > 1.38) px(sc, x, y, '#d8f8ff');
        else if (wv > 0.95 && bay(x, y) < 0.45) px(sc, x, y, '#4cb8f0');
      }
    }
    line(sc, 0, 104, CW - 1, 104, '#88d8ff');
  });
}

/** Full-screen layered pixel-art SURF tidal wave crest! */
function drawPixelSurfWave(ctx: CanvasRenderingContext2D, crestY: number, phase: number): void {
  const startY = Math.max(0, Math.floor(crestY) - 16);
  for (let x = 0; x < CW; x++) {
    const waveOffset = Math.round(
      Math.sin(x * 0.045 + phase * 0.012) * 8 + Math.cos(x * 0.11 - phase * 0.018) * 4
    );
    const topY = Math.round(crestY + waveOffset);
    if (topY >= CH) continue;
    const clampedTop = Math.max(0, topY);
    // White curling seafoam crest (top 8px)
    const foamEnd = Math.min(CH, topY + 9);
    if (foamEnd > clampedTop) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x, clampedTop, 1, foamEnd - clampedTop);
    }
    // Bright cyan aerated wave curl (9..22px)
    const cyanStart = Math.max(0, foamEnd);
    const cyanEnd = Math.min(CH, topY + 24);
    if (cyanEnd > cyanStart) {
      ctx.fillStyle = '#58d4ff';
      ctx.fillRect(x, cyanStart, 1, cyanEnd - cyanStart);
      for (let y = cyanStart; y < cyanEnd; y++) {
        if (bay(x, y) < (1 - (y - cyanStart) / 15) * 0.7) px(ctx, x, y, '#d8f8ff');
      }
    }
    // Deep surging ocean wall (24..CH)
    const bodyStart = Math.max(0, cyanEnd);
    if (bodyStart < CH) {
      ctx.fillStyle = '#0e3c82';
      ctx.fillRect(x, bodyStart, 1, CH - bodyStart);
      const midEnd = Math.min(CH, topY + 56);
      if (midEnd > bodyStart) {
        for (let y = bodyStart; y < midEnd; y++) {
          if (bay(x, y) < 0.35) px(ctx, x, y, '#1c6ec8');
        }
      }
    }
  }
  // Extra foam spray dots dancing just above the wave crest
  if (startY < CH && crestY > -8) {
    for (let i = 0; i < 24; i++) {
      const sx = (i * 37 + Math.floor(phase * 0.3)) % CW;
      const sy = crestY - 3 - ((i * 19 + Math.floor(phase * 0.2)) % 14);
      if (sy >= 0 && sy < CH) rect(ctx, sx, sy, 2, 2, i % 2 === 0 ? '#ffffff' : '#a8ecff');
    }
  }
}

// =============================================================================
// BATCH 2 PIXEL-ART CHOREOGRAPHY CONTROLLER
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

export function createBatch2Controller(archetype: Batch2Archetype): Batch2Controller {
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

  // Shared ambient motes (embers / dust / bubbles / rain)
  const motes = Array.from({ length: 42 }, (_, i) => ({
    x: (i * 67 + 19) % CW,
    y: (i * 41 + 11) % CH,
    spd: 0.65 + (i % 4) * 0.42,
    s: i % 5 === 0 ? 2 : 1,
  }));

  const emit = (o: Partial<Particle> & { x: number; y: number }) => {
    if (parts.length > 260) parts.shift();
    parts.push({
      vx: 0, vy: 0, life: 0, max: 440, size: 1, grav: 0, drag: 0.96,
      pal: SACRED_FX, kind: 'spark', front: false, ...o,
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

  // Classic Regi 7-dot Braille H-pattern eye coordinates centered at (REST_X, 76)
  const REGI_EYES: readonly [number, number][] = [
    [REST_X - 10, 68],
    [REST_X + 10, 68],
    [REST_X - 10, 76],
    [REST_X, 76],
    [REST_X + 10, 76],
    [REST_X - 10, 84],
    [REST_X + 10, 84],
  ];

  return {
    isDone: () => t >= totalMs,
    drawInspectStill(ctx, which) {
      ctx.clearRect(0, 0, CW, CH);
      if (archetype === 'burned_bell_tower') {
        ctx.drawImage(which === 0 ? getBellTowerTwilight() : getBellTowerDawn(), 0, 0);
      } else if (archetype === 'braille_chamber') {
        ctx.drawImage(getBrailleChamber(which === 1), 0, 0);
      } else if (archetype === 'magma_origin') {
        ctx.drawImage(getMagmaOrigin(which === 1), 0, 0);
      } else {
        ctx.drawImage(which === 0 ? getAbyssalDepths() : getStormSea(), 0, 0);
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
      // 1. BURNED / BELL TOWER (Ho-Oh / Legendary Beasts — Ash -> Rainbow Dawn)
      // =======================================================================
      if (archetype === 'burned_bell_tower') {
        if (t < 1150) targetBar = smooth(0, 240, t) * 13;
        else if (t < 2980) targetBar = 16;
        else targetBar = lerp(16, 11.5, smooth(2980, 3360, t));

        // ACT A (0..1150ms): Twilight embers over Bell Tower + drifting Rainbow Wing feather!
        if (t < 1150) {
          g.drawImage(getBellTowerTwilight(), 0, 0);
          // Rising smoldering embers & ash
          for (const m of motes) {
            m.y = (m.y - m.spd * 0.9 * k + CH) % CH;
            m.x = (m.x + Math.sin(t / 320 + m.y * 0.08) * 0.35 * k + CW) % CW;
            f.fillStyle = m.s > 1 ? '#ffaa38' : '#ff6830';
            f.fillRect(m.x | 0, m.y | 0, m.s, m.s);
          }
          // Glowing Rainbow Wing feather drifting diagonally across the twilight sky
          const fu = clamp(t / 1100, 0, 1);
          const fx = lerp(34, 244, fu);
          const fy = lerp(32, 74, fu) + Math.sin(fu * Math.PI * 3) * 6;
          line(f, fx - 5, fy - 2, fx + 5, fy + 2, '#fff6a8');
          line(f, fx - 4, fy - 1, fx + 4, fy + 3, '#ff5a5f');
          line(f, fx - 3, fy, fx + 3, fy + 4, '#56ccf2');
          if (Math.random() < 0.65 * k) {
            emit({
              x: fx, y: fy, vx: -0.4 + Math.random() * 0.8, vy: -0.3 - Math.random() * 0.5,
              size: 1.4, max: 420, pal: RAINBOW_BANDS, front: true,
            });
          }
        }
        // ACT B (1150..2150ms): 7-Color Rainbow sweeps across Bell Tower turning twilight into Golden Dawn!
        else if (t < 2150) {
          const u = clamp((t - 1150) / 1000, 0, 1);
          if (!fired.rainbow) {
            fired.rainbow = true;
            onAudio('dash');
            shake = 4;
          }
          g.drawImage(getBellTowerTwilight(), 0, 0);
          // Progressive dawn transformation swept cleanly left-to-right behind the rainbow arc!
          const dawnW = Math.round(easeOut(u) * CW);
          if (dawnW > 0) {
            g.drawImage(getBellTowerDawn(), 0, 0, dawnW, CH, 0, 0, dawnW, CH);
          }
          // Vibrant 7-color pixel Rainbow Arc arching over the pagoda sky
          const maxAng = lerp(0, Math.PI, easeOut(u));
          for (let b = 0; b < RAINBOW_BANDS.length; b++) {
            const rad = 112 - b * 3;
            const steps = 64;
            for (let s = 0; s <= steps; s++) {
              const ang = Math.PI - (s / steps) * maxAng;
              const rx = 160 + Math.cos(ang) * rad * 1.38;
              const ry = 122 - Math.sin(ang) * rad * 0.88;
              if (ry < 118 && rx >= 0 && rx < CW) {
                rect(g, rx, ry, 2, 2, RAINBOW_BANDS[b]);
              }
            }
          }
          if (Math.random() < 0.75 * k) {
            emit({
              x: dawnW, y: 30 + Math.random() * 78,
              vx: -1.0 + Math.random() * 0.6, vy: -0.5 + Math.random(),
              size: 1.6, max: 480, pal: RAINBOW_BANDS, front: true,
            });
          }
        }
        // ACT C (2150..2980ms): Ho-Oh descends smoothly from upper-right sunrise sky right onto (REST_X, REST_Y)!
        else if (t < 2980) {
          const u = clamp((t - 2150) / 830, 0, 1);
          const su = easeOut(u);
          g.drawImage(getBellTowerDawn(), 0, 0);
          if (!fired.descend) {
            fired.descend = true;
            onAudio('boom');
            shake = 5;
          }
          // Persistent subtle shimmering rainbow arc in golden sky
          for (let b = 0; b < RAINBOW_BANDS.length; b++) {
            const rad = 112 - b * 3;
            for (let s = 0; s <= 56; s++) {
              const ang = Math.PI - (s / 56) * Math.PI;
              const rx = 160 + Math.cos(ang) * rad * 1.38;
              const ry = 122 - Math.sin(ang) * rad * 0.88;
              if (ry < 118 && bay(rx | 0, ry | 0) < 0.55) px(g, rx, ry, RAINBOW_BANDS[b]);
            }
          }
          const hx = lerp(CW + 38, REST_X, su);
          const hy = lerp(-24, REST_Y, su);
          const dim = getDims(sprites, lerp(0.62, 1.0, su));
          if (su > 0.35) {
            oval(g, REST_X, FLOOR_Y, 32 * su, 6 * su, (q, b) => (b < (1 - q) * 0.65 ? '#422014' : null));
          }
          disc(g, hx, hy, 22 + su * 18, '#ffb838', 0.58);
          if (sprites) {
            if (u < 0.9) {
              g.globalAlpha = 0.45 * (1 - u);
              drawSpriteCentered(g, sprites.ghost, hx + 16 * (1 - u), hy - 14 * (1 - u), dim.w * 0.94, dim.h * 0.94);
              g.globalAlpha = 1;
            }
            drawSpriteCentered(g, sprites.sil, hx, hy, dim.w, dim.h);
          } else {
            fallbackSpritePhase = 'sil';
            fallbackSpriteX = hx;
            fallbackSpriteY = hy;
          }
          if (Math.random() < 0.8 * k) {
            emit({
              x: hx + (Math.random() - 0.5) * 28, y: hy + (Math.random() - 0.5) * 18,
              vx: 0.8 + Math.random() * 1.4, vy: -0.8 - Math.random() * 1.2,
              size: 1.6, max: 500, pal: RAINBOW_BANDS, front: true,
            });
          }
        }
        // ACT D–E (2980..4800ms): SACRED FIRE BURST & RAINBOW RADIANCE -> FULL COLOR HO-OH!
        else {
          g.drawImage(getBellTowerDawn(), 0, 0);
          // Shimmering sunrise rainbow behind the pagoda
          for (let b = 0; b < RAINBOW_BANDS.length; b++) {
            const rad = 112 - b * 3;
            for (let s = 0; s <= 56; s++) {
              const ang = Math.PI - (s / 56) * Math.PI;
              const rx = 160 + Math.cos(ang) * rad * 1.38;
              const ry = 122 - Math.sin(ang) * rad * 0.88;
              if (ry < 118 && bay(rx | 0, ry | 0) < 0.48) px(g, rx, ry, RAINBOW_BANDS[b]);
            }
          }
          if (!fired.impact) {
            fired.impact = true;
            shake = 13;
            zoom = 1.09;
            flash = 1.0;
            flashColor = '#fff8c8';
            negUntil = t + 120;
            onAudio('impact');
            addRing(REST_X, REST_Y, 96, 380, SACRED_FX, true);
            addRing(REST_X, REST_Y, 64, 300, RAINBOW_BANDS, true);
            for (let i = 0; i < 3; i++) gusts.push({ x: REST_X, y: FLOOR_Y, t0: t + i * 95, pal: SACRED_FX });
            burst(REST_X, REST_Y, 38, 3.8, { pal: RAINBOW_BANDS, kind: 'round', front: true });
          }
          // Gentle sacred embers & rainbow sparkles drifting
          for (const m of motes) {
            m.y = (m.y - m.spd * 0.65 * k + CH) % CH;
            f.fillStyle = m.s > 1 ? '#fff6a8' : '#ffb838';
            f.fillRect(m.x | 0, m.y | 0, 1, 1);
          }
          if (t >= 3560 && !fired.roar) {
            fired.roar = true;
            shake = 7;
            onAudio('roar');
            drawStarGlint(f, REST_X, REST_Y - 10, 1.0, 1.25, ['#ffffff', '#fff6a8', '#ffb838'], SACRED_FX);
            burst(REST_X, REST_Y, 24, 3.2, { pal: SACRED_FX, front: true });
          }
          if (t >= 3780 && !fired.card) {
            fired.card = true;
            onAudio('card');
            burst(66, 94, 14, 2.2, { pal: RAINBOW_BANDS, front: true });
          }
          const dim = getDims(sprites, 1);
          const bob = Math.sin((t - 2980) / 280) * 2.0;
          oval(g, REST_X, FLOOR_Y, 32, 6, (q, b) => (b < (1 - q) * 0.68 ? '#422014' : null));
          if (sprites) drawSpriteCentered(g, sprites.color, REST_X, REST_Y + bob, dim.w, dim.h);
          else {
            fallbackSpritePhase = 'color';
            fallbackSpriteY = REST_Y + bob;
          }
        }
      }

      // =======================================================================
      // 2. ANCIENT BRAILLE CHAMBER (Regirock / Regice / Registeel / Regigigas)
      // =======================================================================
      else if (archetype === 'braille_chamber') {
        if (t < 1350) targetBar = smooth(0, 240, t) * 13;
        else if (t < 3020) targetBar = 16;
        else targetBar = lerp(16, 11.5, smooth(3020, 3400, t));

        // ACT A (0..1350ms): Pitch-dark Sealed Chamber -> 7 Braille Regi eye lights ignite one by one!
        if (t < 1350) {
          g.drawImage(getBrailleChamber(false), 0, 0);
          // Heavy darkness veil over the unlit tomb
          for (let y = 0; y < CH; y++) {
            for (let x = 0; x < CW; x++) {
              if (bay(x, y) < 0.72) px(g, x, y, '#060810');
            }
          }
          const litEyes = Math.min(7, Math.floor(t / 165) + 1);
          for (let i = 0; i < litEyes; i++) {
            if (!fired['eye' + i]) {
              fired['eye' + i] = true;
              onAudio('dash');
              shake = 1.5;
            }
            const [ex, ey] = REGI_EYES[i];
            disc(f, ex, ey, 4, '#f59e0b', 0.45);
            rect(f, ex - 1, ey - 1, 3, 3, '#fef08a');
            px(f, ex, ey, '#ffffff');
          }
        }
        // ACT B (1350..2350ms): Wall Braille tablet answers sequentially + seismic tremor + gate cracks!
        else if (t < 2350) {
          const u = clamp((t - 1350) / 1000, 0, 1);
          g.drawImage(getBrailleChamber(false), 0, 0);
          shake = 1.8 + u * 4.5;
          // Sequentially illuminate all 50 ancient Braille glyphs on the left monolith tablet!
          const litGlyphs = Math.floor(u * 50);
          drawBrailleGlyphs(g, 28, 44, 10, 5, '#fde047', '#182032', litGlyphs);
          // 7 Regi eyes pulse intensely on the sealed stone slab
          const pulse = Math.floor(t / 100) % 2 === 0;
          for (const [ex, ey] of REGI_EYES) {
            disc(f, ex, ey, pulse ? 5 : 4, '#38bdf8', 0.4);
            rect(f, ex - 1, ey - 1, 3, 3, pulse ? '#ffffff' : '#fef08a');
          }
          // Glowing central vertical fissure splitting the sealed stone gate open
          if (t >= 1720) {
            if (!fired.gateCrack) {
              fired.gateCrack = true;
              onAudio('boom');
              shake = 8;
            }
            const cu = clamp((t - 1720) / 630, 0, 1);
            const crackH = Math.round(cu * 96);
            drawPixelBolt(f, REST_X, 26, REST_X, 26 + crackH, '#ffffff', '#38bdf8', 6, cu > 0.5, 42);
            // Falling stone dust from trembling ceiling
            if (Math.random() < 0.7 * k) {
              emit({
                x: REST_X + (Math.random() - 0.5) * 84, y: 20,
                vx: (Math.random() - 0.5) * 0.8, vy: 1.5 + Math.random() * 2,
                grav: 0.14, size: 1.5, max: 600, pal: ['#8c9ab0', '#4c5870', '#1c2234'], front: true,
              });
            }
          }
        }
        // ACT C (2350..3020ms): SEALED GATE SHATTERS! Titan silhouette steps forward out of alcove!
        else if (t < 3020) {
          const u = clamp((t - 2350) / 670, 0, 1);
          const su = easeOut(u);
          g.drawImage(getBrailleChamber(true), 0, 0);
          if (!fired.unseal) {
            fired.unseal = true;
            shake = 14;
            zoom = 1.08;
            flash = 0.92;
            flashColor = '#fef08a';
            onAudio('boom');
            for (let i = 0; i < 34; i++) {
              const a = Math.random() * 6.283;
              const sp = 2.0 + Math.random() * 4.5;
              emit({
                kind: 'chunk', x: REST_X + (Math.random() - 0.5) * 66, y: 78 + (Math.random() - 0.5) * 68,
                vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1.6,
                grav: 0.22, drag: 0.98, size: 1.8 + Math.random() * 2.8, max: 1050,
                floor: FLOOR_Y + 4 + Math.random() * 22, bounces: 0,
                pal: ['#a0aec6', '#68768e', '#323c52', '#1c2234'], front: true,
              });
            }
          }
          // Smooth forward emergence in place (x stays REST_X, y: 86 -> REST_Y, scale: 0.72 -> 1.0)
          const ry = lerp(86, REST_Y, su);
          const dim = getDims(sprites, lerp(0.72, 1.0, su));
          oval(g, REST_X, FLOOR_Y, 34 * su, 6 * su, (q, b) => (b < (1 - q) * 0.7 ? '#101624' : null));
          if (sprites) drawSpriteCentered(g, sprites.sil, REST_X, ry, dim.w, dim.h);
          else {
            fallbackSpritePhase = 'sil';
            fallbackSpriteY = ry;
          }
          // Ancient laser scan line sweeping vertically across titan silhouette
          const scanY = lerp(52, 128, u);
          line(f, REST_X - 38, scanY, REST_X + 38, scanY, '#38bdf8');
          line(f, REST_X - 34, scanY - 1, REST_X + 34, scanY - 1, '#ffffff');
        }
        // ACT D–E (3020..4800ms): SEISMIC GROUND SLAM -> FULL COLOR REGI TITAN!
        else {
          g.drawImage(getBrailleChamber(true), 0, 0);
          if (!fired.impact) {
            fired.impact = true;
            shake = 15;
            zoom = 1.1;
            flash = 1.0;
            flashColor = '#fef8d0';
            negUntil = t + 130;
            onAudio('impact');
            buildFloorCracks();
            addRing(REST_X, REST_Y, 92, 360, BRAILLE_FX, true);
            for (let i = 0; i < 3; i++) gusts.push({ x: REST_X, y: FLOOR_Y, t0: t + i * 95, pal: BRAILLE_FX });
            burst(REST_X, REST_Y, 34, 3.6, { pal: BRAILLE_FX, kind: 'round', front: true });
          }
          const ck = Math.min(1, (t - 3020) / 160);
          for (const pts of cracks) {
            const cnt = Math.floor((pts.length - 1) * ck);
            for (let i = 0; i < cnt; i++) {
              line(g, pts[i][0], pts[i][1] + 1, pts[i + 1][0], pts[i + 1][1] + 1, '#fde047');
              line(g, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], '#141a28');
            }
          }
          if (t >= 3560 && !fired.roar) {
            fired.roar = true;
            shake = 7;
            onAudio('roar');
            drawStarGlint(f, REST_X, REST_Y - 12, 1.0, 1.2, ['#ffffff', '#fef08a', '#f59e0b'], BRAILLE_FX);
            burst(REST_X, REST_Y, 22, 3.2, { pal: BRAILLE_FX, front: true });
          }
          if (t >= 3780 && !fired.card) {
            fired.card = true;
            onAudio('card');
            burst(66, 94, 14, 2.2, { pal: BRAILLE_FX, front: true });
          }
          const dim = getDims(sprites, 1);
          const bob = Math.sin((t - 3020) / 340) * 1.1;
          oval(g, REST_X, FLOOR_Y, 34, 6, (q, b) => (b < (1 - q) * 0.72 ? '#101624' : null));
          if (sprites) drawSpriteCentered(g, sprites.color, REST_X, REST_Y + bob, dim.w, dim.h);
          else {
            fallbackSpritePhase = 'color';
            fallbackSpriteY = REST_Y + bob;
          }
        }
      }

      // =======================================================================
      // 3. CAVE OF ORIGIN MAGMA CHAMBER (Groudon / Heatran / Moltres / Volcanion)
      // =======================================================================
      else if (archetype === 'magma_origin') {
        if (t < 1350) targetBar = smooth(0, 240, t) * 13;
        else if (t < 3020) targetBar = 16.5;
        else targetBar = lerp(16.5, 11.5, smooth(3020, 3400, t));

        // ACT A (0..1350ms): Basalt Magma Chamber -> 3 tectonic beats & glowing primal eye below lava!
        if (t < 1350) {
          g.drawImage(getMagmaOrigin(false), 0, 0);
          for (const [idx, bt] of [[1, 320], [2, 720], [3, 1080]] as const) {
            if (t >= bt && !fired['mb' + idx]) {
              fired['mb' + idx] = true;
              shake = 3.5 + idx * 2.2;
              onAudio('dash');
              addRing(REST_X, 116, 48 + idx * 14, 340, MAGMA_FX, false);
              burst(REST_X, 118, 12, 2.4, { pal: MAGMA_FX, front: true });
            }
          }
          // Glowing primal crimson-gold eye & lava runes pulsing inside magma lake!
          if (t >= 320) {
            const pulse = 0.55 + 0.45 * Math.sin(t / 110);
            oval(g, REST_X, 116, 26 + pulse * 10, 6 + pulse * 2, (q, b) =>
              b < (1 - q) * 0.75 ? (q < 0.35 ? '#fff8b8' : '#ff6818') : null
            );
            if (t >= 720) {
              // Glowing yellow primal eye slit staring up from molten lake
              rect(f, REST_X - 8, 114, 16, 3, '#fff4a8');
              rect(f, REST_X - 2, 114, 4, 3, '#dc2626');
            }
          }
          // Ambient volcanic embers drifting up
          for (const m of motes) {
            m.y = (m.y - m.spd * 1.1 * k + CH) % CH;
            f.fillStyle = m.s > 1 ? '#ffe468' : '#ff6a1a';
            f.fillRect(m.x | 0, m.y | 0, m.s, m.s);
          }
        }
        // ACT B (1350..2320ms): MAGMA GEYSER ERUPTION + OBSIDIAN PRECIPICE BLADES!
        else if (t < 2320) {
          const u = clamp((t - 1350) / 970, 0, 1);
          g.drawImage(getMagmaOrigin(false), 0, 0);
          if (!fired.erupt) {
            fired.erupt = true;
            shake = 13;
            zoom = 1.07;
            flash = 0.85;
            flashColor = '#ffcf70';
            onAudio('boom');
            for (let i = 0; i < 32; i++) {
              const a = -Math.PI * 0.15 - Math.random() * Math.PI * 0.7;
              const sp = 2.6 + Math.random() * 4.8;
              emit({
                kind: 'chunk', x: REST_X + (Math.random() - 0.5) * 32, y: 120,
                vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1.2,
                grav: 0.22, drag: 0.99, size: 1.8 + Math.random() * 2.4, max: 980,
                floor: FLOOR_Y + 6 + Math.random() * 18, bounces: 0,
                pal: MAGMA_FX, front: true,
              });
            }
          }
          // Towering incandescent pixel magma pillar erupting at REST_X
          const colH = Math.round(easeOut(clamp(u * 1.4, 0, 1)) * 124);
          const colW = Math.round(lerp(24, 34, Math.sin(u * Math.PI)));
          for (let y = 132 - colH; y < 132; y++) {
            const wobble = Math.round(Math.sin(y * 0.18 + t * 0.03) * 3);
            line(g, REST_X - colW + wobble, y, REST_X + colW + wobble, y, '#f04818');
            line(g, REST_X - Math.floor(colW * 0.65) + wobble, y, REST_X + Math.floor(colW * 0.65) + wobble, y, '#ffaa2c');
            line(g, REST_X - Math.floor(colW * 0.3) + wobble, y, REST_X + Math.floor(colW * 0.3) + wobble, y, '#fff8c8');
          }
          // Rising jagged obsidian Precipice Blades flanking REST_X!
          const bu = easeOut(clamp((u - 0.25) / 0.75, 0, 1));
          if (bu > 0) {
            for (const [bx, bh, tilt] of [[REST_X - 58, 42, -8], [REST_X + 58, 44, 8], [REST_X - 88, 28, -12]] as const) {
              const curH = Math.round(bh * bu);
              for (let y = 0; y < curH; y++) {
                const hw = Math.max(1, Math.round((y / Math.max(1, bh)) * 7));
                const py = 138 - curH + y;
                const pxC = bx + Math.round(((curH - y) / Math.max(1, bh)) * tilt);
                line(g, pxC - hw, py, pxC + hw, py, '#1c1418');
                px(g, pxC - hw, py, '#ff7a20');
              }
            }
          }
        }
        // ACT C (2320..3020ms): Colossus rises smoothly out of receding magma column onto (REST_X, REST_Y)!
        else if (t < 3020) {
          const u = clamp((t - 2320) / 700, 0, 1);
          const su = easeOut(u);
          g.drawImage(getMagmaOrigin(false), 0, 0);
          // Receding magma heat glow behind silhouette
          disc(g, REST_X, REST_Y + 6, 36 + (1 - u) * 18, '#f04818', 0.45 + u * 0.2);
          const gy = lerp(118, REST_Y, su);
          const dim = getDims(sprites, lerp(0.78, 1.0, su));
          oval(g, REST_X, FLOOR_Y, 34 * su, 6 * su, (q, b) => (b < (1 - q) * 0.7 ? '#100a0e' : null));
          if (sprites) drawSpriteCentered(g, sprites.sil, REST_X, gy, dim.w, dim.h);
          else {
            fallbackSpritePhase = 'sil';
            fallbackSpriteY = gy;
          }
          if (t >= 2660) {
            drawStarGlint(f, REST_X - 10, gy - 14, 1 - (t - 2660) / 360, 1.1, ['#ffffff', '#fff4a8', '#ffaa2c'], MAGMA_FX);
          }
        }
        // ACT D–E (3020..4800ms): DROUGHT SUNBURST + TECTONIC IMPACT -> FULL COLOR GROUDON!
        else {
          g.drawImage(getMagmaOrigin(true), 0, 0);
          if (!fired.impact) {
            fired.impact = true;
            shake = 16;
            zoom = 1.11;
            flash = 1.0;
            flashColor = '#fff4c0';
            negUntil = t + 130;
            onAudio('impact');
            buildFloorCracks();
            addRing(REST_X, REST_Y, 96, 360, MAGMA_FX, true);
            for (let i = 0; i < 4; i++) gusts.push({ x: REST_X, y: FLOOR_Y, t0: t + i * 90, pal: MAGMA_FX });
            burst(REST_X, REST_Y, 38, 4.0, { pal: MAGMA_FX, kind: 'round', front: true });
          }
          // Glowing lava-filled basalt floor fissures radiating from impact point
          const ck = Math.min(1, (t - 3020) / 160);
          for (const pts of cracks) {
            const cnt = Math.floor((pts.length - 1) * ck);
            for (let i = 0; i < cnt; i++) {
              line(g, pts[i][0], pts[i][1] + 1, pts[i + 1][0], pts[i + 1][1] + 1, '#fff4a8');
              line(g, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], '#f04818');
            }
          }
          for (const m of motes) {
            m.y = (m.y - m.spd * 1.2 * k + CH) % CH;
            f.fillStyle = m.s > 1 ? '#fff4a8' : '#ff8c28';
            f.fillRect(m.x | 0, m.y | 0, m.s, m.s);
          }
          if (t >= 3560 && !fired.roar) {
            fired.roar = true;
            shake = 8;
            onAudio('roar');
            burst(REST_X, REST_Y, 26, 3.4, { pal: MAGMA_FX, front: true });
          }
          if (t >= 3780 && !fired.card) {
            fired.card = true;
            onAudio('card');
            burst(66, 94, 14, 2.2, { pal: MAGMA_FX, front: true });
          }
          const dim = getDims(sprites, 1);
          const bob = Math.sin((t - 3020) / 340) * 1.2;
          oval(g, REST_X, FLOOR_Y, 36, 6, (q, b) => (b < (1 - q) * 0.72 ? '#100a0e' : null));
          if (sprites) drawSpriteCentered(g, sprites.color, REST_X, REST_Y + bob, dim.w, dim.h);
          else {
            fallbackSpritePhase = 'color';
            fallbackSpriteY = REST_Y + bob;
          }
        }
      }

      // =======================================================================
      // 4. ABYSSAL SEA -> FULL-SCREEN PIXEL SURF WAVE -> STORM SEA (Kyogre / Lugia)
      // =======================================================================
      else {
        if (t < 1350) targetBar = smooth(0, 240, t) * 13;
        else if (t < 3080) targetBar = 16.5;
        else targetBar = lerp(16.5, 11.5, smooth(3080, 3440, t));

        // ACT A (0..1350ms): Abyssal Trench -> glowing primal stripes & eye awaken in pitch dark water!
        if (t < 1350) {
          g.drawImage(getAbyssalDepths(), 0, 0);
          // Rising underwater bioluminescent bubbles
          for (const m of motes) {
            m.y = (m.y - m.spd * 0.75 * k + CH) % CH;
            f.fillStyle = m.s > 1 ? '#88e8ff' : '#38bdf8';
            f.fillRect(m.x | 0, m.y | 0, 1, 1);
          }
          // 3 deep sonar-like abyssal pulses lighting Kyogre's crimson/cyan primal stripes!
          for (const [idx, pt] of [[1, 300], [2, 660], [3, 1000]] as const) {
            if (t >= pt && !fired['ab' + idx]) {
              fired['ab' + idx] = true;
              onAudio('dash');
              shake = 2 + idx * 1.5;
              addRing(REST_X, 98, 42 + idx * 14, 340, ABYSS_FX, false);
            }
          }
          if (t >= 300) {
            const u = clamp((t - 300) / 1050, 0, 1);
            const ay = lerp(114, 92, easeOut(u));
            const dim = getDims(sprites, lerp(0.7, 0.9, easeOut(u)));
            // Glowing crimson-cyan primal line accents pulsing inside the deep water
            disc(g, REST_X, ay, 24 + u * 18, '#1c88e0', 0.55);
            if (sprites) {
              g.globalAlpha = 0.25 + u * 0.65;
              drawSpriteCentered(g, sprites.sil, REST_X, ay, dim.w, dim.h);
              g.globalAlpha = 1;
            }
            if (t >= 860) {
              drawStarGlint(f, REST_X - 16, ay - 6, 1 - (t - 860) / 480, 1.1, ['#ffffff', '#fff6a8', '#58d4ff'], ABYSS_FX);
            }
          }
        }
        // ACT B (1350..2480ms): BREACHING THE SURFACE! Full-screen pixel SURF wave surges up & uncovers Storm Sea!
        else if (t < 2480) {
          const u = clamp((t - 1350) / 1130, 0, 1);
          if (!fired.surfWave) {
            fired.surfWave = true;
            shake = 12;
            zoom = 1.07;
            onAudio('boom');
            burst(REST_X, 120, 32, 3.8, { pal: ABYSS_FX, front: true });
          }
          // First half (u < 0.48): Surf wave surges upward from bottom over Abyssal Depths;
          // At peak (u = 0.48..0.54): Wave completely covers the entire screen, switching smoothly to Storm Sea!
          // Second half (u >= 0.5): Wave crashes downward unveiling the raging Storm Sea!
          if (u < 0.5) {
            g.drawImage(getAbyssalDepths(), 0, 0);
            const upU = u / 0.5;
            const ay = lerp(92, 68, easeIn(upU));
            const dim = getDims(sprites, 0.9);
            disc(g, REST_X, ay, 42, '#1c88e0', 0.55);
            if (sprites) drawSpriteCentered(g, sprites.sil, REST_X, ay, dim.w, dim.h);
            const crestY = lerp(CH + 14, -22, easeIn(upU));
            drawPixelSurfWave(f, crestY, t);
          } else {
            g.drawImage(getStormSea(), 0, 0);
            // Diagonal storm rain
            for (const m of motes) {
              m.x = (m.x - m.spd * 2.2 * k + CW) % CW;
              m.y = (m.y + m.spd * 4.8 * k) % CH;
              line(g, m.x, m.y, m.x - 2, m.y + 5, '#78b4e8');
            }
            const ru = (u - 0.5) / 0.5;
            const crestY = lerp(-22, CH + 20, easeOut(ru));
            // Leviathan emerges cleanly behind the receding Surf crest!
            const ky = lerp(114, REST_Y + 6, easeOut(ru));
            const dim = getDims(sprites, lerp(0.84, 0.96, easeOut(ru)));
            if (sprites) drawSpriteCentered(g, sprites.sil, REST_X, ky, dim.w, dim.h);
            drawPixelSurfWave(f, crestY, t);
          }
        }
        // ACT C (2480..3080ms): Leviathan rises the final 6px to exact REST_Y amidst storm lightning!
        else if (t < 3080) {
          const u = clamp((t - 2480) / 600, 0, 1);
          const su = easeOut(u);
          g.drawImage(getStormSea(), 0, 0);
          for (const m of motes) {
            m.x = (m.x - m.spd * 2.5 * k + CW) % CW;
            m.y = (m.y + m.spd * 5.2 * k) % CH;
            line(g, m.x, m.y, m.x - 2, m.y + 6, '#8cc8f8');
          }
          if (t >= 2640 && !fired.stormBolt) {
            fired.stormBolt = true;
            shake = 6;
            flash = 0.5;
            flashColor = '#d8f8ff';
            onAudio('dash');
          }
          if (t >= 2640 && t < 2920) {
            drawPixelBolt(g, 92, 0, 74, 108, '#ffffff', '#58d4ff', 16, false, Math.floor(t / 35));
          }
          const ky = lerp(REST_Y + 6, REST_Y, su);
          const dim = getDims(sprites, lerp(0.96, 1.0, su));
          disc(g, REST_X, ky, 26 + su * 16, '#1c88e0', 0.58);
          oval(g, REST_X, FLOOR_Y, 34, 6, (q, b) => (b < (1 - q) * 0.65 ? '#06142e' : null));
          if (sprites) drawSpriteCentered(g, sprites.sil, REST_X, ky, dim.w, dim.h);
          else {
            fallbackSpritePhase = 'sil';
            fallbackSpriteY = ky;
          }
        }
        // ACT D–E (3080..4800ms): ORIGIN PULSE & DRIZZLE DELUGE -> FULL COLOR KYOGRE!
        else {
          g.drawImage(getStormSea(), 0, 0);
          for (const m of motes) {
            m.x = (m.x - m.spd * 2.6 * k + CW) % CW;
            m.y = (m.y + m.spd * 5.4 * k) % CH;
            line(f, m.x, m.y, m.x - 2, m.y + 6, '#9ce0ff');
          }
          if (!fired.impact) {
            fired.impact = true;
            shake = 15;
            zoom = 1.1;
            flash = 1.0;
            flashColor = '#e0f8ff';
            negUntil = t + 130;
            onAudio('impact');
            addRing(REST_X, REST_Y, 96, 360, ABYSS_FX, true);
            addRing(REST_X, REST_Y, 62, 280, ['#ffffff', '#58d4ff'], true);
            for (let i = 0; i < 4; i++) gusts.push({ x: REST_X, y: FLOOR_Y, t0: t + i * 90, pal: ABYSS_FX });
            burst(REST_X, REST_Y, 38, 3.8, { pal: ABYSS_FX, kind: 'round', front: true });
          }
          if (t < 3420) {
            drawPixelBolt(f, REST_X + 26, 0, REST_X + 10, 118, '#ffffff', '#58d4ff', 18, true, Math.floor(t / 35));
          }
          if (t >= 3580 && !fired.roar) {
            fired.roar = true;
            shake = 7;
            onAudio('roar');
            burst(REST_X, REST_Y, 26, 3.4, { pal: ABYSS_FX, front: true });
          }
          if (t >= 3800 && !fired.card) {
            fired.card = true;
            onAudio('card');
            burst(66, 94, 14, 2.2, { pal: ABYSS_FX, front: true });
          }
          const dim = getDims(sprites, 1);
          const bob = Math.sin((t - 3080) / 260) * 2.2;
          oval(g, REST_X, FLOOR_Y, 34, 6, (q, b) => (b < (1 - q) * 0.68 ? '#06142e' : null));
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
