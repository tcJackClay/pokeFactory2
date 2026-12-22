/**
 * 320x180 GBA/DS Gen 4-5 style pixel-art Trainer Boss VS Cut-in Engine.
 * Strictly covers Elite Four, League Champion, and Evil Team Boss encounters:
 * - 5-band Bayer/checkerboard ordered-dithered horizontal gradient backdrop (18 types + Champion + Evil Boss)
 * - Dual-layer framing: Lead Pokemon (left-midground) + checkerboard cast-shadow + Trainer (right foreground)
 * - Top-right DS cream pixel nameplate with angled right drop-shadow tail (zero explanatory subtitles)
 * - Bottom-left white-haloed pixel Poke Ball party row with authentic canon ball palettes
 */

import {
  CW,
  CH,
  bay,
  clamp,
  easeOut,
  lerp,
  smooth,
  createPixelCanvas,
  px,
  rect,
  line,
  drawStarGlint,
  drawPixelBolt,
} from './legendaryIntroPixelCore';

export type TrainerBossTier = 'elite_four' | 'champion' | 'evil_boss';

/**
 * Authentic Pokemon Pokeball kinds with strict lore/mechanic eligibility:
 * - pokeball: Classic Red/White default whenever no special catch-ball reason applies
 * - dusk: Forest-green + black spots + orange-red equator (Ghost/Dark E4 & underground Evil Hideout bosses)
 * - net: Teal-cyan + black cross-net + white bottom (Water/Bug E4 & Team Aqua boss)
 * - premier: Pure white shell + crimson equator ring (Shiny slot)
 * - beast: Cobalt blue + yellow claw marks + silver-white bottom (Ultra Beast slot)
 * - master: Violet dome + pink twin bumps + white M + white bottom (Legendary/Mythical slot)
 */
export type BossBallKind = 'pokeball' | 'dusk' | 'net' | 'premier' | 'beast' | 'master';

export interface BossPartySlotMeta {
  speciesId: string;
  shiny?: boolean;
  isLegendary?: boolean;
}

export interface BossVsPalette {
  darkest: string;
  dark: string;
  mid: string;
  light: string;
  cream: string;
  hi: string;
  accent: string;
  stripe: string;
  plateBg: string;
  plateBevel: string;
  plateText: string;
  tierBg: string;
  tierText: string;
}

export interface BossSpriteLayer {
  w: number;
  h: number;
  color: HTMLCanvasElement;
  shadow: HTMLCanvasElement;
  white: HTMLCanvasElement;
  rim: HTMLCanvasElement;
}

export type BossAudioEvent = 'shutter' | 'slide' | 'impact' | 'ball' | 'cry';

export interface BossIntroConfig {
  tier: TrainerBossTier;
  specialtyType?: string;
  partyBalls: readonly BossBallKind[];
  trainerName: string;
  tierLabel: string;
}

export interface BossIntroFrameState {
  shakeX: number;
  shakeY: number;
  zoom: number;
  flashOpacity: number;
  flashColor: string;
  negativeStrike: boolean;
  barPct: number;
  /** Nameplate horizontal pixel offset in 320px coordinate space (0 = locked in place) */
  plateOffsetX: number;
  plateVisible: boolean;
  /** Fallback DOM positions when cross-origin prevents pixel canvas extraction */
  fallbackLeadVisible: boolean;
  fallbackLeadX: number;
  fallbackLeadY: number;
  fallbackTrainerVisible: boolean;
  fallbackTrainerX: number;
  fallbackTrainerY: number;
}

export interface BossIntroController {
  totalMs: number;
  palette: BossVsPalette;
  step(
    dtMs: number,
    bgCtx: CanvasRenderingContext2D,
    fgCtx: CanvasRenderingContext2D,
    leadSprite: BossSpriteLayer | null,
    trainerSprite: BossSpriteLayer | null,
    onAudio?: (ev: BossAudioEvent) => void
  ): BossIntroFrameState;
  reset(): void;
  isDone(): boolean;
}

const ULTRA_BEAST_IDS = new Set([
  'nihilego',
  'buzzwole',
  'pheromosa',
  'xurkitree',
  'celesteela',
  'kartana',
  'guzzlord',
  'poipole',
  'naganadel',
  'stakataka',
  'blacephalon',
]);

/**
 * Resolves the exact per-slot Pokeball types with valid Pokemon mechanic/lore reasons.
 * Defaults strictly to classic Red-and-White Pokeball whenever no concrete reason applies.
 */
export function resolveBossPartyBalls(
  tier: TrainerBossTier,
  specialtyType: string | undefined,
  enemyName: string,
  team: readonly BossPartySlotMeta[]
): BossBallKind[] {
  const isAqua = /水舰队|水梧桐/.test(enemyName);
  const isNetTrainer =
    isAqua || (tier === 'elite_four' && (specialtyType === 'Water' || specialtyType === 'Bug'));
  const isDuskTrainer =
    (!isAqua && tier === 'evil_boss') ||
    (tier === 'elite_four' && (specialtyType === 'Ghost' || specialtyType === 'Dark'));

  const baseBall: BossBallKind = isNetTrainer ? 'net' : isDuskTrainer ? 'dusk' : 'pokeball';
  const count = clamp(team.length || 1, 1, 6);

  return Array.from({ length: count }, (_, idx) => {
    const slot = team[idx];
    if (!slot) return baseBall;
    const baseId = slot.speciesId.toLowerCase().split('-')[0].replace(/[^a-z0-9]/g, '');
    if (ULTRA_BEAST_IDS.has(baseId)) return 'beast';
    if (slot.isLegendary) return 'master';
    if (slot.shiny) return 'premier';
    return baseBall;
  });
}

/** 18 Specialty Type 5-Band DS Ordered-Dither Palettes (cream/tinted center band for max sprite contrast) */
const TYPE_PALETTES: Record<string, BossVsPalette> = {
  Normal: {
    darkest: '#261d17',
    dark: '#634c3b',
    mid: '#b08660',
    light: '#dfb891',
    cream: '#f8e9d2',
    hi: '#fff7ea',
    accent: '#d99a54',
    stripe: '#fff4df',
    plateBg: '#fbf4e2',
    plateBevel: '#e5d4b4',
    plateText: '#1f1712',
    tierBg: '#634c3b',
    tierText: '#fff8ea',
  },
  Fire: {
    darkest: '#2b0f0c',
    dark: '#7c2116',
    mid: '#d44820',
    light: '#f58b42',
    cream: '#fde7c8',
    hi: '#fff6e4',
    accent: '#ff6624',
    stripe: '#ffd48a',
    plateBg: '#fdf3df',
    plateBevel: '#eccba0',
    plateText: '#260d0a',
    tierBg: '#b82c16',
    tierText: '#fff7e8',
  },
  Water: {
    darkest: '#0c1b30',
    dark: '#194578',
    mid: '#2d7ec4',
    light: '#6cb9ee',
    cream: '#def3fc',
    hi: '#f2fbff',
    accent: '#38a8ff',
    stripe: '#b8e8ff',
    plateBg: '#f4fafe',
    plateBevel: '#c8e0f0',
    plateText: '#0c1c30',
    tierBg: '#1b5da3',
    tierText: '#f0f9ff',
  },
  Grass: {
    darkest: '#0f2416',
    dark: '#225932',
    mid: '#3e964b',
    light: '#84cc72',
    cream: '#e6f5d5',
    hi: '#f6fce9',
    accent: '#4cd160',
    stripe: '#cbf2a2',
    plateBg: '#f6fae8',
    plateBevel: '#d4e4b8',
    plateText: '#112616',
    tierBg: '#277239',
    tierText: '#f3fce9',
  },
  Electric: {
    darkest: '#241a08',
    dark: '#6b4d0e',
    mid: '#c99316',
    light: '#f2cb46',
    cream: '#fcf4c5',
    hi: '#fffbe2',
    accent: '#ffd82b',
    stripe: '#fff08a',
    plateBg: '#fefae2',
    plateBevel: '#eadb9e',
    plateText: '#241906',
    tierBg: '#b37a0b',
    tierText: '#fffbe6',
  },
  Ice: {
    darkest: '#0d2230',
    dark: '#1f5a75',
    mid: '#42a3bf',
    light: '#8ed9eb',
    cream: '#e4f9fd',
    hi: '#f5feff',
    accent: '#64e3ff',
    stripe: '#ccf6ff',
    plateBg: '#f4fcfe',
    plateBevel: '#c4e6ee',
    plateText: '#0c2432',
    tierBg: '#247999',
    tierText: '#f2fdff',
  },
  Fighting: {
    darkest: '#2b0e12',
    dark: '#751c24',
    mid: '#bd3436',
    light: '#e87966',
    cream: '#fce3d4',
    hi: '#fff3ea',
    accent: '#e6423c',
    stripe: '#ffb8a4',
    plateBg: '#fcf2e8',
    plateBevel: '#e8c8b6',
    plateText: '#290d11',
    tierBg: '#992228',
    tierText: '#fff3ed',
  },
  Poison: {
    darkest: '#210c2b',
    dark: '#541e6b',
    mid: '#8e3bb0',
    light: '#c47ae0',
    cream: '#f3dff8',
    hi: '#fcf0ff',
    accent: '#b64ce6',
    stripe: '#e5b8fa',
    plateBg: '#faf0fc',
    plateBevel: '#dec0e8',
    plateText: '#200b29',
    tierBg: '#6d258c',
    tierText: '#fbf0ff',
  },
  Ground: {
    darkest: '#291a0d',
    dark: '#6e4520',
    mid: '#b87a3b',
    light: '#e0b372',
    cream: '#f9e9cb',
    hi: '#fff6e4',
    accent: '#d6903c',
    stripe: '#f7d89c',
    plateBg: '#fcf4e1',
    plateBevel: '#e5cfa6',
    plateText: '#26180b',
    tierBg: '#8c5522',
    tierText: '#fff6e5',
  },
  Flying: {
    darkest: '#161b33',
    dark: '#384885',
    mid: '#647fd1',
    light: '#a4b9f2',
    cream: '#e8effd',
    hi: '#f6f9ff',
    accent: '#7898ff',
    stripe: '#ccd9ff',
    plateBg: '#f4f7fe',
    plateBevel: '#ccd8f0',
    plateText: '#141a30',
    tierBg: '#465ca8',
    tierText: '#f4f7ff',
  },
  Psychic: {
    darkest: '#2b0d20',
    dark: '#781d52',
    mid: '#c93e86',
    light: '#f086ba',
    cream: '#fde2ef',
    hi: '#fff2f8',
    accent: '#ff52a8',
    stripe: '#ffc2df',
    plateBg: '#fef2f7',
    plateBevel: '#ecc2d6',
    plateText: '#290c1e',
    tierBg: '#a6266b',
    tierText: '#fff2f8',
  },
  Bug: {
    darkest: '#1d240b',
    dark: '#4c5e18',
    mid: '#87a327',
    light: '#bed462',
    cream: '#eef5cc',
    hi: '#f9fce6',
    accent: '#a4c72a',
    stripe: '#dcf08b',
    plateBg: '#f7fae6',
    plateBevel: '#dbe4ad',
    plateText: '#1b220a',
    tierBg: '#62781c',
    tierText: '#f7fce6',
  },
  Rock: {
    darkest: '#241d12',
    dark: '#5e4c2e',
    mid: '#9c8354',
    light: '#ccb789',
    cream: '#f2e9d2',
    hi: '#fbf6e8',
    accent: '#b59960',
    stripe: '#e8d8b0',
    plateBg: '#faf4e6',
    plateBevel: '#dfd0b0',
    plateText: '#211b10',
    tierBg: '#735e38',
    tierText: '#fbf6e8',
  },
  Ghost: {
    darkest: '#150d26',
    dark: '#392266',
    mid: '#6442a6',
    light: '#9e82d9',
    cream: '#e7dff8',
    hi: '#f5f0ff',
    accent: '#8a62e6',
    stripe: '#cbb8fa',
    plateBg: '#f5f0fc',
    plateBevel: '#d1c2e8',
    plateText: '#160d26',
    tierBg: '#4c2f87',
    tierText: '#f5f0ff',
  },
  Dragon: {
    darkest: '#131030',
    dark: '#2c257a',
    mid: '#4d46c4',
    light: '#8888eb',
    cream: '#e4e5fc',
    hi: '#f4f5ff',
    accent: '#6862ff',
    stripe: '#c0c2ff',
    plateBg: '#f4f4fe',
    plateBevel: '#c8c8ef',
    plateText: '#120f2e',
    tierBg: '#39329e',
    tierText: '#f2f2ff',
  },
  Dark: {
    darkest: '#141117',
    dark: '#382e3d',
    mid: '#69566e',
    light: '#a38fa6',
    cream: '#e8dfea',
    hi: '#f6f0f7',
    accent: '#8f6b99',
    stripe: '#cfc0d4',
    plateBg: '#f6f1f7',
    plateBevel: '#d4c6d8',
    plateText: '#16111a',
    tierBg: '#47394d',
    tierText: '#f6f0f7',
  },
  Steel: {
    darkest: '#171d26',
    dark: '#3c4a5e',
    mid: '#6f829c',
    light: '#a9bad1',
    cream: '#e6eef7',
    hi: '#f4f8fc',
    accent: '#89a5c9',
    stripe: '#cddbf0',
    plateBg: '#f4f7fb',
    plateBevel: '#cbd5e4',
    plateText: '#161c24',
    tierBg: '#4c5d75',
    tierText: '#f2f7fc',
  },
  Fairy: {
    darkest: '#2b1222',
    dark: '#752c58',
    mid: '#c7619c',
    light: '#f0a3ce',
    cream: '#fce6f2',
    hi: '#fff5fa',
    accent: '#f77ec2',
    stripe: '#ffcce8',
    plateBg: '#fef4f9',
    plateBevel: '#ecc8dc',
    plateText: '#291120',
    tierBg: '#9e3e76',
    tierText: '#fff4fa',
  },
};

/** Signature Imperial Obsidian-Gold Palette for League Champions */
const CHAMPION_PALETTE: BossVsPalette = {
  darkest: '#14111d',
  dark: '#463318',
  mid: '#a87822',
  light: '#e8be54',
  cream: '#fbf0cc',
  hi: '#fffbe6',
  accent: '#ffd84d',
  stripe: '#fff0a6',
  plateBg: '#fdf6df',
  plateBevel: '#e6ce8e',
  plateText: '#18121a',
  tierBg: '#9c6a12',
  tierText: '#fffbe6',
};

/** Signature Syndicate Crimson-Plum Palette for Evil Team Bosses */
const EVIL_BOSS_PALETTE: BossVsPalette = {
  darkest: '#150918',
  dark: '#4a1230',
  mid: '#991e42',
  light: '#d95c70',
  cream: '#f6d8dc',
  hi: '#ffedf0',
  accent: '#ff365e',
  stripe: '#ff94a8',
  plateBg: '#fceef0',
  plateBevel: '#e3b8c0',
  plateText: '#1d0818',
  tierBg: '#7d1432',
  tierText: '#ffeff2',
};

export function resolveBossPalette(tier: TrainerBossTier, specialtyType?: string): BossVsPalette {
  if (tier === 'champion') return CHAMPION_PALETTE;
  if (tier === 'evil_boss') return EVIL_BOSS_PALETTE;
  if (specialtyType && TYPE_PALETTES[specialtyType]) return TYPE_PALETTES[specialtyType];
  return TYPE_PALETTES.Normal;
}

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/**
 * Extracts auto-trimmed pixel-art sprite layers:
 * - color: crisp native sprite pixels (preserving authentic 1px GBA/DS outline)
 * - shadow: checkerboard-dithered dark cast-shadow for depth separation
 * - white: crisp impact-flash white silhouette
 * - rim: accent-outlined arrival afterimage
 */
export function buildBossSpriteLayer(
  img: HTMLImageElement,
  palette: BossVsPalette,
  addOutline = false
): BossSpriteLayer | null {
  try {
    const rawW = img.naturalWidth;
    const rawH = img.naturalHeight;
    if (!rawW || !rawH) return null;

    const tmpC = createPixelCanvas(rawW, rawH);
    const tmpX = tmpC.getContext('2d', { willReadFrequently: true });
    if (!tmpX) return null;
    tmpX.imageSmoothingEnabled = false;
    tmpX.drawImage(img, 0, 0);
    const raw = tmpX.getImageData(0, 0, rawW, rawH).data;

    let minX = rawW;
    let minY = rawH;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < rawH; y++) {
      for (let x = 0; x < rawW; x++) {
        if (raw[(y * rawW + x) * 4 + 3] > 32) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < minX || maxY < minY) return null;

    const pad = addOutline ? 1 : 0;
    const cw = maxX - minX + 1 + pad * 2;
    const ch = maxY - minY + 1 + pad * 2;

    const colC = createPixelCanvas(cw, ch);
    const shC = createPixelCanvas(cw, ch);
    const whC = createPixelCanvas(cw, ch);
    const rimC = createPixelCanvas(cw, ch);
    const colX = colC.getContext('2d');
    const shX = shC.getContext('2d');
    const whX = whC.getContext('2d');
    const rimX = rimC.getContext('2d');
    if (!colX || !shX || !whX || !rimX) return null;

    const colImg = colX.createImageData(cw, ch);
    const shImg = shX.createImageData(cw, ch);
    const whImg = whX.createImageData(cw, ch);
    const rimImg = rimX.createImageData(cw, ch);

    const [dr, dg, db] = hexToRgb(palette.darkest);
    const [ar, ag, ab] = hexToRgb(palette.accent);
    const [mr, mg, mb] = hexToRgb(palette.dark);

    const srcOp = (sx: number, sy: number) =>
      sx >= 0 && sy >= 0 && sx < rawW && sy < rawH && raw[(sy * rawW + sx) * 4 + 3] > 32;

    for (let y = 0; y < ch; y++) {
      const sy = minY + y - pad;
      for (let x = 0; x < cw; x++) {
        const sx = minX + x - pad;
        const dstI = (y * cw + x) * 4;
        const opaque = srcOp(sx, sy);

        if (opaque) {
          const srcI = (sy * rawW + sx) * 4;
          colImg.data[dstI] = raw[srcI];
          colImg.data[dstI + 1] = raw[srcI + 1];
          colImg.data[dstI + 2] = raw[srcI + 2];
          colImg.data[dstI + 3] = 255;

          const isEdge =
            !srcOp(sx - 1, sy) ||
            !srcOp(sx + 1, sy) ||
            !srcOp(sx, sy - 1) ||
            !srcOp(sx, sy + 1);

          const checker = ((x + y) & 1) === 0;
          if (isEdge || checker) {
            shImg.data[dstI] = dr;
            shImg.data[dstI + 1] = dg;
            shImg.data[dstI + 2] = db;
            shImg.data[dstI + 3] = 255;
          } else {
            shImg.data[dstI] = mr;
            shImg.data[dstI + 1] = mg;
            shImg.data[dstI + 2] = mb;
            shImg.data[dstI + 3] = 175;
          }

          whImg.data[dstI] = 255;
          whImg.data[dstI + 1] = 252;
          whImg.data[dstI + 2] = 240;
          whImg.data[dstI + 3] = 255;

          rimImg.data[dstI] = isEdge ? ar : mr;
          rimImg.data[dstI + 1] = isEdge ? ag : mg;
          rimImg.data[dstI + 2] = isEdge ? ab : mb;
          rimImg.data[dstI + 3] = isEdge ? 255 : 155;
        } else if (addOutline) {
          const nearOpaque =
            srcOp(sx - 1, sy) ||
            srcOp(sx + 1, sy) ||
            srcOp(sx, sy - 1) ||
            srcOp(sx, sy + 1);
          if (nearOpaque) {
            colImg.data[dstI] = dr;
            colImg.data[dstI + 1] = dg;
            colImg.data[dstI + 2] = db;
            colImg.data[dstI + 3] = 255;
          }
        }
      }
    }

    colX.putImageData(colImg, 0, 0);
    shX.putImageData(shImg, 0, 0);
    whX.putImageData(whImg, 0, 0);
    rimX.putImageData(rimImg, 0, 0);

    return { w: cw, h: ch, color: colC, shadow: shC, white: whC, rim: rimC };
  } catch {
    return null;
  }
}

/**
 * Draws the 5-band ordered-dithered DS VS horizontal gradient backdrop.
 */
function drawDsVsBackdrop(
  ctx: CanvasRenderingContext2D,
  pal: BossVsPalette,
  tier: TrainerBossTier,
  tMs: number
): void {
  const scrollX = Math.floor(tMs * 0.055);

  for (let y = 0; y < CH; y++) {
    let base = pal.darkest;
    let ditherCol: string | null = null;
    let ratio = 0;
    let useScroll = false;

    if (y < 22) {
      base = pal.darkest;
      if (y >= 10) {
        ditherCol = pal.dark;
        ratio = (y - 10) / 12;
      }
    } else if (y < 48) {
      base = pal.mid;
      if (y < 28) {
        ditherCol = pal.dark;
        ratio = 1 - (y - 22) / 6;
      } else if (y >= 34) {
        ditherCol = pal.light;
        ratio = (y - 34) / 14;
        useScroll = true;
      }
    } else if (y < 116) {
      base = y >= 62 && y < 102 ? pal.hi : pal.cream;
      if (y < 56) {
        ditherCol = pal.light;
        ratio = 1 - (y - 48) / 8;
        useScroll = true;
      } else if (y >= 106) {
        ditherCol = pal.light;
        ratio = (y - 106) / 10;
        useScroll = true;
      }
    } else if (y < 150) {
      base = pal.light;
      if (y >= 134) {
        ditherCol = pal.mid;
        ratio = (y - 134) / 16;
        useScroll = true;
      }
    } else {
      base = pal.dark;
      if (y < 156) {
        ditherCol = pal.mid;
        ratio = 1 - (y - 150) / 6;
      } else if (y >= 164) {
        ditherCol = pal.darkest;
        ratio = (y - 164) / 16;
      }
    }

    ctx.fillStyle = base;
    ctx.fillRect(0, y, CW, 1);

    if (ditherCol && ratio > 0.04) {
      ctx.fillStyle = ditherCol;
      const sxOff = useScroll ? (scrollX & 3) : 0;
      for (let x = 0; x < CW; x++) {
        if (bay((x + sxOff) & 255, y) < ratio) {
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
  }

  if (tier === 'elite_four') {
    const offset = Math.floor(tMs * 0.24) % 44;
    ctx.fillStyle = pal.stripe;
    for (let k = -2; k < 10; k++) {
      const baseX = k * 44 - offset;
      for (let y = 24; y < 154; y += 2) {
        const x = Math.round(baseX + (y - 24) * 0.36);
        if (x >= 0 && x < CW && (bay(x, y) > 0.35 || (y > 54 && y < 110))) {
          ctx.fillRect(x, y, 2, 1);
        }
      }
    }
    rect(ctx, 0, 50, CW, 1, pal.accent);
    rect(ctx, 0, 115, CW, 1, pal.accent);
  } else if (tier === 'champion') {
    const rayShift = Math.floor(tMs * 0.16) % 52;
    for (let k = -2; k < 9; k++) {
      const rx0 = k * 52 + rayShift;
      for (let y = 18; y < 162; y++) {
        const x = Math.round(rx0 - (y - 18) * 0.42);
        const w = (k & 1) === 0 ? 5 : 2;
        if (x + w < 0 || x >= CW) continue;
        ctx.fillStyle = y >= 54 && y < 114 ? '#ffffff' : pal.stripe;
        for (let dx = 0; dx < w; dx++) {
          const X = x + dx;
          if (X >= 0 && X < CW && bay(X, y) < (y >= 54 && y < 114 ? 0.52 : 0.32)) {
            ctx.fillRect(X, y, 1, 1);
          }
        }
      }
    }
    rect(ctx, 0, 49, CW, 1, pal.dark);
    rect(ctx, 0, 50, CW, 1, pal.accent);
    rect(ctx, 0, 114, CW, 1, pal.accent);
    rect(ctx, 0, 115, CW, 1, pal.dark);
  } else {
    // Evil Team Boss: scrolling syndicate hazard chevrons
    const chevOff = Math.floor(tMs * 0.12) % 16;
    for (const bandY of [26, 140]) {
      for (let x = -16; x < CW + 16; x += 16) {
        const bx = x - chevOff;
        for (let dy = 0; dy < 7; dy++) {
          const sx = bx + dy;
          ctx.fillStyle = pal.darkest;
          for (let w = 0; w < 5; w++) {
            const pxX = sx + w;
            if (pxX >= 0 && pxX < CW && ((pxX + bandY + dy) & 1) === 0) {
              ctx.fillRect(pxX, bandY + dy, 1, 1);
            }
          }
        }
      }
    }
    rect(ctx, 0, 50, CW, 1, pal.accent);
    rect(ctx, 0, 115, CW, 1, pal.accent);
  }

  const streakCount = tier === 'champion' ? 12 : tier === 'elite_four' ? 10 : 8;
  for (let i = 0; i < streakCount; i++) {
    const seed = i * 53 + 17;
    const speed = 0.28 + (i % 4) * 0.14;
    const len = 18 + (seed % 34);
    const sx = CW - (((Math.floor(tMs * speed) + seed * 19) % (CW + len + 40)) - 20);
    const sy = i % 2 === 0 ? 24 + (seed % 26) : 118 + (seed % 30);
    rect(ctx, sx, sy, len, 1, i % 3 === 0 ? pal.hi : pal.stripe);
  }
}

/**
 * Top-right DS pixel nameplate frame with cream body, black inner border,
 * crisp 1px white outer halo, and angled drop-shadow tail flush to right edge.
 */
function drawDsNameplateFrame(
  ctx: CanvasRenderingContext2D,
  pal: BossVsPalette,
  tier: TrainerBossTier,
  offsetX: number
): void {
  const x0 = Math.round(176 + offsetX);
  const y0 = 10;
  const w = 134;
  const h = 28;
  const x1 = x0 + w;
  const y1 = y0 + h;

  if (x0 >= CW + 4) return;

  for (let dy = 0; dy < 5; dy++) {
    const tabX = x0 + 6 + dy;
    rect(ctx, tabX, y1 + dy, Math.max(0, CW - tabX), 1, '#120e16');
  }
  line(ctx, x0 + 10, y1 + 5, CW - 1, y1 + 5, '#ffffff');

  // Outer 1px crisp white pixel halo
  rect(ctx, x0 + 2, y0 - 1, w - 4, 1, '#ffffff');
  rect(ctx, x0 + 2, y1, w - 4, 1, '#ffffff');
  rect(ctx, x0 - 1, y0 + 2, 1, h - 4, '#ffffff');
  rect(ctx, x1, y0 + 2, 1, h - 4, '#ffffff');
  px(ctx, x0, y0, '#ffffff');
  px(ctx, x0 + 1, y0 - 1, '#ffffff');
  px(ctx, x0 - 1, y0 + 1, '#ffffff');
  px(ctx, x1 - 1, y0, '#ffffff');
  px(ctx, x1, y0 + 1, '#ffffff');
  px(ctx, x0, y1 - 1, '#ffffff');
  px(ctx, x0 - 1, y1 - 2, '#ffffff');

  // Thick 2px black pixel border
  rect(ctx, x0 + 2, y0, w - 4, h, '#141018');
  rect(ctx, x0, y0 + 2, w, h - 4, '#141018');
  px(ctx, x0 + 1, y0 + 1, '#141018');
  px(ctx, x1 - 2, y0 + 1, '#141018');
  px(ctx, x0 + 1, y1 - 2, '#141018');
  px(ctx, x1 - 2, y1 - 2, '#141018');

  // Warm cream inner fill + bottom bevel
  rect(ctx, x0 + 3, y0 + 2, w - 6, h - 4, pal.plateBg);
  rect(ctx, x0 + 2, y0 + 3, w - 4, h - 6, pal.plateBg);
  rect(ctx, x0 + 3, y1 - 4, w - 6, 2, pal.plateBevel);

  // Left pixel tier crest emblem
  const cx = x0 + 9;
  const cy = y0 + 14;
  if (tier === 'champion') {
    const cr = '#d99a16';
    const hi = '#fff494';
    const bd = '#291a08';
    rect(ctx, cx - 4, cy + 2, 9, 2, bd);
    rect(ctx, cx - 3, cy + 1, 7, 2, cr);
    rect(ctx, cx - 4, cy - 2, 2, 4, cr);
    rect(ctx, cx - 1, cy - 3, 3, 5, cr);
    rect(ctx, cx + 3, cy - 2, 2, 4, cr);
    px(ctx, cx - 4, cy - 3, hi);
    px(ctx, cx, cy - 4, hi);
    px(ctx, cx + 4, cy - 3, hi);
    px(ctx, cx, cy, '#ff4d6d');
  } else if (tier === 'elite_four') {
    rect(ctx, cx - 1, cy - 3, 3, 7, pal.tierBg);
    rect(ctx, cx - 3, cy - 1, 7, 3, pal.tierBg);
    px(ctx, cx, cy - 4, pal.accent);
    px(ctx, cx, cy + 4, pal.accent);
    px(ctx, cx - 4, cy, pal.accent);
    px(ctx, cx + 4, cy, pal.accent);
    px(ctx, cx, cy, '#ffffff');
  } else {
    rect(ctx, cx - 3, cy - 3, 7, 7, '#1d0818');
    rect(ctx, cx - 2, cy - 2, 5, 5, pal.accent);
    px(ctx, cx - 1, cy - 1, '#ffffff');
    px(ctx, cx, cy, '#1d0818');
    px(ctx, cx + 1, cy + 1, '#ffffff');
  }
}

/**
 * Draws a single 15x15 pixel-art Pokeball with crisp 1px white halo, black outline,
 * and 100% authentic official Pokemon ball color schemes & markings.
 */
function drawPixelPokeball(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  ball: BossBallKind,
  shine = false
): void {
  const x0 = Math.round(cx);
  const y0 = Math.round(cy);

  for (let dy = -7; dy <= 7; dy++) {
    for (let dx = -7; dx <= 7; dx++) {
      const d2 = dx * dx + dy * dy;
      if (d2 > 54) continue;
      const X = x0 + dx;
      const Y = y0 + dy;
      if (X < 0 || X >= CW || Y < 0 || Y >= CH) continue;

      if (d2 > 41) {
        ctx.fillStyle = '#ffffff';
      } else if (d2 > 29) {
        ctx.fillStyle = '#141018';
      } else if (dy === 0 || (Math.abs(dy) === 1 && Math.abs(dx) <= 2)) {
        // Equator band: Dusk Ball = signature orange-red, Premier Ball = crimson red, others = black
        if (ball === 'dusk' && Math.abs(dx) > 1 && dy === 0) {
          ctx.fillStyle = '#f97316';
        } else if (ball === 'premier' && Math.abs(dx) > 1 && dy === 0) {
          ctx.fillStyle = '#dc2626';
        } else {
          ctx.fillStyle = '#141018';
        }
      } else if (dy < 0) {
        // Upper dome per authentic official Pokeball design
        if (ball === 'dusk') {
          // Dusk Ball: forest green dome with black twin patches + deep shade
          const isBlackSpot =
            (dx >= 2 && dx <= 4 && dy >= -4 && dy <= -2) ||
            (dx <= -2 && dx >= -4 && dy >= -4 && dy <= -2);
          ctx.fillStyle = isBlackSpot
            ? '#16181f'
            : dx <= -1 && dy <= -2
              ? '#36b85c'
              : dx >= 2
                ? '#0f592a'
                : '#1c8c42';
        } else if (ball === 'net') {
          // Net Ball: cyan-teal dome with crisp black cross-net lines
          const isNetLine = Math.abs(dx) === 2 || dy === -3;
          ctx.fillStyle = isNetLine
            ? '#161b24'
            : dx <= -1 && dy <= -2
              ? '#52d9e8'
              : dx >= 2
                ? '#0a7182'
                : '#0ea5b7';
        } else if (ball === 'premier') {
          // Premier Ball: pure gleaming white top dome
          ctx.fillStyle = dx >= 2 ? '#d6dde8' : '#ffffff';
        } else if (ball === 'beast') {
          // Beast Ball: cobalt blue dome with bright yellow claw prongs
          const isClaw =
            (Math.abs(dx) === 3 && dy >= -4 && dy <= -1) ||
            (Math.abs(dx) === 1 && dy === -4);
          ctx.fillStyle = isClaw
            ? '#facc15'
            : dx <= -1 && dy <= -2
              ? '#3b82f6'
              : dx >= 2
                ? '#1e3a8a'
                : '#1d4ed8';
        } else if (ball === 'master') {
          // Master Ball: violet dome with pink twin bumps & white M center highlight
          const isBump = Math.abs(dx) >= 3 && dy <= -2 && dy >= -4;
          ctx.fillStyle = isBump
            ? '#f472b6'
            : dx <= -1 && dy <= -2
              ? '#a855f7'
              : dx >= 2
                ? '#581c87'
                : '#7c3aed';
        } else {
          // Classic Red-and-White Pokeball
          ctx.fillStyle = dx <= -1 && dy <= -2 ? '#ff6464' : dx >= 2 ? '#a11616' : '#df2b2b';
        }
      } else {
        // Lower hemisphere
        if (ball === 'dusk') {
          // Dusk Ball lower shell is dark charcoal-black with subtle dark green edge
          ctx.fillStyle = dy >= 3 || dx >= 2 ? '#161922' : '#28303d';
        } else if (ball === 'beast') {
          // Beast Ball lower shell is cool metallic silver-blue with yellow side pips
          ctx.fillStyle =
            Math.abs(dx) === 3 && dy === 2
              ? '#facc15'
              : dy >= 3 || dx >= 2
                ? '#94a3b8'
                : '#e2e8f0';
        } else {
          ctx.fillStyle = dy >= 3 || dx >= 2 ? '#c4cbd9' : '#f8fafc';
        }
      }
      ctx.fillRect(X, Y, 1, 1);
    }
  }

  // Center button
  rect(ctx, x0 - 1, y0 - 1, 3, 3, ball === 'premier' ? '#dc2626' : '#141018');
  px(ctx, x0, y0, shine ? '#fff7a8' : ball === 'dusk' ? '#fb923c' : '#ffffff');

  // Specular glint + Master Ball white M mark
  px(ctx, x0 - 2, y0 - 3, '#ffffff');
  if (ball === 'master') {
    px(ctx, x0, y0 - 3, '#ffffff');
  }
}

/**
 * Draws the bottom-left Poke Ball row + horizontal black-bordered white pixel bar.
 */
function drawPixelPokeballRow(
  ctx: CanvasRenderingContext2D,
  partyBalls: readonly BossBallKind[],
  tMs: number,
  startMs: number
): { poppedCount: number } {
  const count = clamp(partyBalls.length || 1, 1, 6);
  const elapsed = tMs - startMs;
  if (elapsed < 0) return { poppedCount: 0 };

  const barProg = easeOut(clamp(elapsed / 210, 0, 1));
  const fullBarW = 14 + count * 18 + 16;
  const barW = Math.round(fullBarW * barProg);
  const barX = 6;
  const barY = 166;

  if (barW > 4) {
    rect(ctx, barX - 1, barY - 1, barW + 2, 6, '#ffffff');
    rect(ctx, barX, barY, barW, 4, '#141018');
    rect(ctx, barX + 1, barY + 1, Math.max(1, barW - 3), 2, '#f8fafc');
  }

  let poppedCount = 0;
  for (let i = 0; i < count; i++) {
    const ballT = elapsed - 65 - i * 70;
    if (ballT < 0) continue;
    poppedCount++;
    const p = clamp(ballT / 150, 0, 1);
    const bounceY = p < 1 ? -Math.round(Math.sin(p * Math.PI) * 5) : 0;
    const bx = 18 + i * 18;
    const by = 156 + bounceY;
    drawPixelPokeball(ctx, bx, by, partyBalls[i] ?? 'pokeball', ballT < 110);
    if (ballT >= 0 && ballT < 130) {
      drawStarGlint(ctx, bx, by - 4, 1 - ballT / 130, 0.35, ['#ffffff', '#fff6a8', '#ffd23f'], ['#ffffff', '#fff6a8']);
    }
  }
  return { poppedCount };
}

function drawSpriteBottomAnchored(
  ctx: CanvasRenderingContext2D,
  img: CanvasImageSource,
  cx: number,
  bottomY: number,
  drawW: number,
  drawH: number,
  flipX = false
): void {
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(Math.round(cx), Math.round(bottomY));
  if (flipX) ctx.scale(-1, 1);
  ctx.drawImage(img, Math.round(-drawW / 2), Math.round(-drawH), Math.round(drawW), Math.round(drawH));
  ctx.restore();
}

export function createBossIntroController(config: BossIntroConfig): BossIntroController {
  const palette = resolveBossPalette(config.tier, config.specialtyType);
  const preludeMs = config.tier === 'champion' ? 240 : 0;
  const totalMs = config.tier === 'champion' ? 2680 : 2420;

  const T_OPEN = preludeMs;
  const T_SLIDE = preludeMs + 280;
  const T_IMPACT = preludeMs + 820;
  const T_BALLS = preludeMs + 890;

  let elapsed = 0;
  let firedShutter = false;
  let firedSlide = false;
  let firedImpact = false;
  let firedCry = false;
  let lastPoppedBalls = 0;

  const reset = () => {
    elapsed = 0;
    firedShutter = false;
    firedSlide = false;
    firedImpact = false;
    firedCry = false;
    lastPoppedBalls = 0;
  };

  const step = (
    dtMs: number,
    bgCtx: CanvasRenderingContext2D,
    fgCtx: CanvasRenderingContext2D,
    leadSprite: BossSpriteLayer | null,
    trainerSprite: BossSpriteLayer | null,
    onAudio?: (ev: BossAudioEvent) => void
  ): BossIntroFrameState => {
    elapsed = Math.min(totalMs, elapsed + dtMs);
    const t = elapsed;

    bgCtx.imageSmoothingEnabled = false;
    fgCtx.imageSmoothingEnabled = false;
    bgCtx.clearRect(0, 0, CW, CH);
    fgCtx.clearRect(0, 0, CW, CH);

    if (t < T_OPEN) {
      rect(bgCtx, 0, 0, CW, CH, '#080f18');
      const p = t / Math.max(1, T_OPEN);
      const gx = lerp(52, 268, easeOut(p));
      const gy = 88;
      line(fgCtx, gx - 58, gy, gx + 58, gy, '#ffd84d');
      line(fgCtx, gx - 34, gy - 1, gx + 34, gy - 1, '#fffbe6');
      drawStarGlint(fgCtx, gx, gy, 1 - Math.abs(p - 0.5) * 1.4, 0.9, ['#ffffff', '#fff6b0', '#ffd84d'], ['#fff6b0', '#ffd84d', '#a87822']);
      return {
        shakeX: 0,
        shakeY: 0,
        zoom: 1,
        flashOpacity: 0,
        flashColor: '#ffffff',
        negativeStrike: false,
        barPct: 0,
        plateOffsetX: 160,
        plateVisible: false,
        fallbackLeadVisible: false,
        fallbackLeadX: 114,
        fallbackLeadY: 102,
        fallbackTrainerVisible: false,
        fallbackTrainerX: 216,
        fallbackTrainerY: 116,
      };
    }

    if (!firedShutter) {
      firedShutter = true;
      onAudio?.('shutter');
    }

    drawDsVsBackdrop(bgCtx, palette, config.tier, t - T_OPEN);

    const openProg = easeOut(clamp((t - T_OPEN) / 260, 0, 1));
    const barPct = lerp(48, 4.0, openProg);

    const slideProg = clamp((t - T_SLIDE) / 500, 0, 1);
    const leadEase = easeOut(clamp((t - T_SLIDE) / 440, 0, 1));
    const trainerEase = easeOut(clamp((t - (T_SLIDE + 90)) / 420, 0, 1));

    if (t >= T_SLIDE && !firedSlide) {
      firedSlide = true;
      onAudio?.('slide');
    }

    const postImpact = t >= T_IMPACT;
    const breathLeadY = postImpact ? Math.round(Math.sin((t - T_IMPACT) * 0.0055) * 1.5) : 0;

    const leadTargetX = 114;
    const leadTargetBottomY = 152 + breathLeadY;
    const trainerTargetX = 216;
    const trainerTargetBottomY = 178;

    const leadX = lerp(-68, leadTargetX, leadEase);
    const trainerX = lerp(CW + 72, trainerTargetX, trainerEase);

    let leadDrawW = 104;
    let leadDrawH = 104;
    if (leadSprite) {
      const maxDim = Math.max(leadSprite.w, leadSprite.h);
      const scale = clamp(118 / maxDim, 1.4, 2.3);
      leadDrawW = Math.round(leadSprite.w * scale);
      leadDrawH = Math.round(leadSprite.h * scale);
    }

    let trainerDrawW = 112;
    let trainerDrawH = 122;
    if (trainerSprite) {
      const scale = clamp(124 / trainerSprite.h, 1.45, 2.35);
      trainerDrawW = Math.round(trainerSprite.w * scale);
      trainerDrawH = Math.round(trainerSprite.h * scale);
    }

    const impactFlashSprite = t >= T_IMPACT && t < T_IMPACT + 95;

    if (t >= T_SLIDE) {
      if (leadSprite) {
        if (leadEase < 0.96) {
          drawSpriteBottomAnchored(
            bgCtx,
            leadSprite.rim,
            leadX - 24 * (1 - leadEase) - 10,
            leadTargetBottomY,
            leadDrawW,
            leadDrawH,
            true
          );
          drawSpriteBottomAnchored(
            bgCtx,
            leadSprite.shadow,
            leadX - 12 * (1 - leadEase) - 5,
            leadTargetBottomY,
            leadDrawW,
            leadDrawH,
            true
          );
        }

        drawSpriteBottomAnchored(
          bgCtx,
          leadSprite.shadow,
          leadX + 9,
          leadTargetBottomY + 4,
          leadDrawW,
          leadDrawH,
          true
        );

        drawSpriteBottomAnchored(
          bgCtx,
          impactFlashSprite ? leadSprite.white : leadSprite.color,
          leadX,
          leadTargetBottomY,
          leadDrawW,
          leadDrawH,
          true
        );
      }

      if (trainerSprite && t >= T_SLIDE + 90) {
        if (trainerEase < 0.94) {
          drawSpriteBottomAnchored(
            fgCtx,
            trainerSprite.rim,
            trainerX + 18 * (1 - trainerEase) + 6,
            trainerTargetBottomY,
            trainerDrawW,
            trainerDrawH,
            false
          );
        }
        drawSpriteBottomAnchored(
          fgCtx,
          trainerSprite.shadow,
          trainerX + 6,
          trainerTargetBottomY + 2,
          trainerDrawW,
          trainerDrawH,
          false
        );
        const trainerFlash = (trainerEase > 0.92 && trainerEase < 0.99) || impactFlashSprite;
        drawSpriteBottomAnchored(
          fgCtx,
          trainerFlash ? trainerSprite.white : trainerSprite.color,
          trainerX,
          trainerTargetBottomY,
          trainerDrawW,
          trainerDrawH,
          false
        );
      }
    }

    if (t >= T_IMPACT && !firedImpact) {
      firedImpact = true;
      onAudio?.('impact');
    }
    if (t >= T_IMPACT + 140 && !firedCry) {
      firedCry = true;
      onAudio?.('cry');
    }

    let shakeX = 0;
    let shakeY = 0;
    let flashOpacity = 0;
    let negativeStrike = false;

    if (t >= T_IMPACT) {
      const impT = t - T_IMPACT;
      if (impT < 220) {
        const mag = (1 - impT / 220) * (config.tier === 'champion' ? 5 : config.tier === 'evil_boss' ? 4.5 : 3.5);
        shakeX = Math.round(Math.sin(impT * 0.14) * mag);
        shakeY = Math.round(Math.cos(impT * 0.19) * mag * 0.65);
      }
      if (impT < 240) {
        const rawF = Math.max(0, 1 - impT / 240);
        flashOpacity = (Math.round(rawF * 6) / 6) * 0.72;
      }
      if ((config.tier === 'champion' || config.tier === 'evil_boss') && impT >= 0 && impT < 55) {
        negativeStrike = true;
      }
    }

    if (t >= T_IMPACT) {
      const postT = t - T_IMPACT;
      if (config.tier === 'champion') {
        const sparks: readonly [number, number, number][] = [
          [42, 34, 0],
          [148, 44, 180],
          [284, 62, 340],
          [164, 134, 520],
          [54, 114, 700],
          [272, 128, 920],
        ];
        for (const [sx, sy, delay] of sparks) {
          const st = (((postT - delay) % 900) + 900) % 900;
          if (postT >= delay && st < 420) {
            const b = 1 - Math.abs(st / 210 - 1);
            drawStarGlint(fgCtx, sx, sy, b, 0.58, ['#ffffff', '#fff7b0', '#ffd84d'], ['#fff7b0', '#ffd84d', '#a87822']);
          }
        }
      } else if (config.tier === 'evil_boss') {
        if ((postT >= 40 && postT < 190) || (postT >= 640 && postT < 780)) {
          const seed = Math.floor(postT / 45);
          drawPixelBolt(fgCtx, 12, 26, 94, 48, '#ffedf0', '#ff365e', 10, false, seed);
          drawPixelBolt(fgCtx, 274, 140, 314, 96, '#ffedf0', '#ff365e', 8, false, seed + 7);
        }
      } else {
        const eSparks: readonly [number, number, number][] = [
          [44, 40, 60],
          [154, 52, 280],
          [286, 74, 540],
        ];
        for (const [sx, sy, delay] of eSparks) {
          if (postT >= delay && postT - delay < 380) {
            const b = 1 - Math.abs((postT - delay) / 190 - 1);
            drawStarGlint(fgCtx, sx, sy, b, 0.48, ['#ffffff', palette.hi, palette.accent], [palette.hi, palette.accent]);
          }
        }
      }
    }

    const plateVisible = t >= T_IMPACT - 40;
    const plateProg = easeOut(clamp((t - (T_IMPACT - 40)) / 210, 0, 1));
    const plateOffsetX = plateVisible ? Math.round(lerp(156, 0, plateProg)) : 160;
    if (plateVisible) {
      drawDsNameplateFrame(fgCtx, palette, config.tier, plateOffsetX);
    }

    const { poppedCount } = drawPixelPokeballRow(fgCtx, config.partyBalls, t, T_BALLS);
    if (poppedCount > lastPoppedBalls) {
      lastPoppedBalls = poppedCount;
      onAudio?.('ball');
    }

    const zoom =
      t >= T_IMPACT
        ? lerp(1.035, 1.0, smooth(T_IMPACT, T_IMPACT + 340, t))
        : lerp(1.0, 1.015, slideProg);

    return {
      shakeX,
      shakeY,
      zoom,
      flashOpacity,
      flashColor: config.tier === 'champion' ? '#fff7d6' : config.tier === 'evil_boss' ? '#ffe0e8' : '#ffffff',
      negativeStrike,
      barPct,
      plateOffsetX,
      plateVisible,
      fallbackLeadVisible: t >= T_SLIDE,
      fallbackLeadX: leadX,
      fallbackLeadY: leadTargetBottomY - leadDrawH / 2,
      fallbackTrainerVisible: t >= T_SLIDE + 90,
      fallbackTrainerX: trainerX,
      fallbackTrainerY: trainerTargetBottomY - trainerDrawH / 2,
    };
  };

  return {
    totalMs,
    palette,
    step,
    reset,
    isDone: () => elapsed >= totalMs,
  };
}
