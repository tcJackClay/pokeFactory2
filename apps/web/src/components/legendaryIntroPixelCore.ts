/**
 * Pure integer-grid 320x180 pixel-art rendering primitives (Bayer 4x4 dithering,
 * Bresenham lines, cel-shaded pixel clouds, masonry & rune helpers, sprite pixel extraction).
 * Zero anti-aliased vector strokes or smooth rgba blobs.
 */

export const CW = 320;
export const CH = 180;

export const BAY: readonly number[] = [
  0, 8, 2, 10,
  12, 4, 14, 6,
  3, 11, 1, 9,
  15, 7, 13, 5,
].map((v) => (v + 0.5) / 16);

export const bay = (x: number, y: number): number => BAY[((y & 3) << 2) | (x & 3)];
export const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const easeIn = (t: number): number => t * t * t;
export const easeOut = (t: number): number => 1 - (1 - t) ** 3;
export const smooth = (a: number, b: number, v: number): number => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

export function createPixelCanvas(w = CW, h = CH): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

export function px(c: CanvasRenderingContext2D, x: number, y: number, col: string): void {
  const xi = x | 0;
  const yi = y | 0;
  if (xi < 0 || xi >= CW || yi < 0 || yi >= CH) return;
  c.fillStyle = col;
  c.fillRect(xi, yi, 1, 1);
}

export function rect(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  col: string
): void {
  c.fillStyle = col;
  c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

export function disc(
  c: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  col: string,
  dith = 0
): void {
  c.fillStyle = col;
  const x0 = Math.round(cx);
  const y0 = Math.round(cy);
  const R = Math.ceil(r);
  const r2 = r * r;
  for (let y = -R; y <= R; y++) {
    const Y = y0 + y;
    if (Y < 0 || Y >= CH) continue;
    for (let x = -R; x <= R; x++) {
      const X = x0 + x;
      if (X < 0 || X >= CW) continue;
      if (x * x + y * y <= r2 && !(dith && bay(X, Y) < dith)) {
        c.fillRect(X, Y, 1, 1);
      }
    }
  }
}

export function ringPx(
  c: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  th: number,
  col: string,
  dith = 0
): void {
  c.fillStyle = col;
  const x0 = Math.round(cx);
  const y0 = Math.round(cy);
  const R = Math.ceil(r);
  const inR = Math.max(0, r - th);
  const r2 = r * r;
  const in2 = inR * inR;
  for (let y = -R; y <= R; y++) {
    const Y = y0 + y;
    if (Y < 0 || Y >= CH) continue;
    for (let x = -R; x <= R; x++) {
      const X = x0 + x;
      if (X < 0 || X >= CW) continue;
      const d2 = x * x + y * y;
      if (d2 <= r2 && d2 >= in2 && !(dith && bay(X, Y) < dith)) {
        c.fillRect(X, Y, 1, 1);
      }
    }
  }
}

export function oval(
  c: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  colFn: (q: number, bayer: number, nx: number, ny: number) => string | null
): void {
  if (rx < 0.5 || ry < 0.5) return;
  const x0 = Math.round(cx);
  const y0 = Math.round(cy);
  const Rx = Math.ceil(rx);
  const Ry = Math.ceil(ry);
  for (let y = -Ry; y <= Ry; y++) {
    const Y = y0 + y;
    if (Y < 0 || Y >= CH) continue;
    const ny = y / ry;
    const ny2 = ny * ny;
    for (let x = -Rx; x <= Rx; x++) {
      const X = x0 + x;
      if (X < 0 || X >= CW) continue;
      const nx = x / rx;
      const q = nx * nx + ny2;
      if (q > 1) continue;
      const k = colFn(q, bay(X, Y), nx, ny);
      if (k) {
        c.fillStyle = k;
        c.fillRect(X, Y, 1, 1);
      }
    }
  }
}

export function line(
  c: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  col: string,
  dotted = false
): void {
  let xi0 = Math.round(x0);
  let yi0 = Math.round(y0);
  const xi1 = Math.round(x1);
  const yi1 = Math.round(y1);
  c.fillStyle = col;
  const dx = Math.abs(xi1 - xi0);
  const dy = -Math.abs(yi1 - yi0);
  const sx = xi0 < xi1 ? 1 : -1;
  const sy = yi0 < yi1 ? 1 : -1;
  let err = dx + dy;
  let n = 0;
  for (;;) {
    if ((!dotted || (n & 1) === 0) && xi0 >= 0 && xi0 < CW && yi0 >= 0 && yi0 < CH) {
      c.fillRect(xi0, yi0, 1, 1);
    }
    if ((xi0 === xi1 && yi0 === yi1) || ++n > 520) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      xi0 += sx;
    }
    if (e2 <= dx) {
      err += dx;
      yi0 += sy;
    }
  }
}

/** Bayer-dithered multi-band sky gradient */
export function drawGradientSky(
  c: CanvasRenderingContext2D,
  bands: readonly string[],
  startY = 0,
  endY = CH
): void {
  const span = Math.max(1, endY - startY);
  for (let y = startY; y < endY; y++) {
    const v = ((y - startY) / span) * (bands.length - 1);
    const i = Math.min(bands.length - 2, Math.floor(v));
    const fr = v - i;
    c.fillStyle = bands[i];
    c.fillRect(0, y, CW, 1);
    if (fr > 0.04) {
      c.fillStyle = bands[i + 1];
      for (let x = 0; x < CW; x++) {
        if (bay(x, y) < fr) c.fillRect(x, y, 1, 1);
      }
    }
  }
}

/** Row-span cel-shaded pixel cloud puff with Bayer-dithered shade transitions & dissipation */
export function cloudPuff(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  seed: number,
  fade = 0,
  palette: readonly string[] = ['#ffffff', '#e8f7ff', '#b4e0fa', '#7ebae8', '#5694d0']
): void {
  const top = Math.max(-Math.ceil(r), -Math.round(y));
  const bot = Math.min(Math.ceil(r), CH - 1 - Math.round(y));
  const maxIdx = palette.length - 2;
  for (let j = top; j <= bot; j++) {
    const ratio = j / r;
    const sq = 1 - ratio * ratio;
    if (sq <= 0) continue;
    const hw = r * 1.42 * Math.sqrt(sq) * (1 + Math.sin(j * 0.45 + seed) * 0.14);
    if (hw < 1) continue;
    const Y = Math.round(y + j);
    const x0 = Math.max(0, Math.round(x - hw));
    const x1 = Math.min(CW, Math.round(x + hw));
    if (x1 <= x0) continue;
    const sv = clamp((ratio + 0.65) * 2.1 - 0.55, 0, maxIdx + 0.2);
    const si = Math.min(maxIdx, Math.floor(sv));
    const fr = sv - si;
    if (fade <= 0.02) {
      c.fillStyle = palette[si];
      c.fillRect(x0, Y, x1 - x0, 1);
      if (fr > 0.28 && si < maxIdx) {
        c.fillStyle = palette[si + 1];
        for (let xx = x0; xx < x1; xx++) {
          if (bay(xx, Y) < fr * 0.85) c.fillRect(xx, Y, 1, 1);
        }
      }
    } else {
      for (let xx = x0; xx < x1; xx++) {
        const b = bay(xx, Y);
        const edge = Math.min(xx - x0, x1 - 1 - xx) / Math.max(1, hw);
        if (b < fade * (1.25 - edge * 0.6)) continue;
        c.fillStyle = palette[fr > 0.28 && si < maxIdx && b < fr ? si + 1 : si];
        c.fillRect(xx, Y, 1, 1);
      }
    }
  }
}

/** 4-axis pixel star glint cross (eye gleam / sky gleam / rune flash) */
export function drawStarGlint(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  b: number,
  sizeScale = 1,
  corePal: readonly string[] = ['#ffffff', '#fff6b0', '#ffd23f'],
  auraPal: readonly string[] = ['#f4fff8', '#a8ffcf', '#4be89a', '#1eb874']
): void {
  if (b <= 0) return;
  const L = (10 + (1 - b) * 34) * sizeScale;
  disc(c, x, y, (4 + (1 - b) * 9) * sizeScale, auraPal[Math.min(3, auraPal.length - 1)], 0.35 + (1 - b) * 0.55);
  disc(c, x, y, (2.2 + (1 - b) * 3.5) * sizeScale, auraPal[1] ?? auraPal[0], 0.25);
  const axes: readonly [number, number, number][] = [
    [1, 0, 1],
    [0, 1, 0.68],
    [0.7, 0.7, 0.36],
    [0.7, -0.7, 0.36],
  ];
  for (const [dx, dy, kk] of axes) {
    line(
      c,
      x - dx * L * kk,
      y - dy * L * kk + 1,
      x + dx * L * kk,
      y + dy * L * kk + 1,
      auraPal[Math.min(3, auraPal.length - 1)],
      b < 0.32
    );
    line(
      c,
      x - dx * L * kk,
      y - dy * L * kk,
      x + dx * L * kk,
      y + dy * L * kk,
      b > 0.48 ? corePal[0] : (corePal[2] ?? corePal[1]),
      b < 0.32
    );
  }
  disc(c, x, y, 1.2 + b * 2.2, '#ffffff');
}

/** Jagged pixel lightning bolt using Bresenham segments (zero smooth canvas strokes) */
export function drawPixelBolt(
  c: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  coreCol: string,
  edgeCol: string,
  jitter = 18,
  thick = false,
  seed = 1
): void {
  const segs = 7;
  let px0 = x0;
  let py0 = y0;
  for (let i = 1; i <= segs; i++) {
    const t = i / segs;
    const h = Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453;
    const rnd = (h - Math.floor(h)) - 0.5;
    const px1 = i === segs ? x1 : x0 + (x1 - x0) * t + rnd * jitter * 2;
    const py1 = i === segs ? y1 : y0 + (y1 - y0) * t + rnd * jitter * 0.4;
    if (thick) {
      line(c, px0 - 2, py0, px1 - 2, py1, edgeCol);
      line(c, px0 + 2, py0, px1 + 2, py1, edgeCol);
      line(c, px0 - 1, py0, px1 - 1, py1, coreCol);
      line(c, px0 + 1, py0, px1 + 1, py1, coreCol);
    } else {
      line(c, px0 - 1, py0, px1 - 1, py1, edgeCol);
      line(c, px0 + 1, py0, px1 + 1, py1, edgeCol);
    }
    line(c, px0, py0, px1, py1, coreCol);
    px0 = px1;
    py0 = py1;
  }
}

export interface MasonryPalette {
  hi: string;
  lit: string;
  mid: string;
  sh: string;
  dark: string;
}

export function fillMasonry(
  c: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  w: number,
  h: number,
  pal: MasonryPalette,
  brickW = 10,
  brickH = 6
): void {
  rect(c, x0, y0, w, h, pal.mid);
  for (let by = y0; by < y0 + h; by += brickH) {
    const rowIdx = Math.floor((by - y0) / brickH);
    const offset = rowIdx & 1 ? Math.floor(brickW / 2) : 0;
    line(c, x0, by, x0 + w - 1, by, pal.dark);
    if (by + 1 < y0 + h) line(c, x0, by + 1, x0 + w - 1, by + 1, pal.lit);
    for (let bx = x0 - offset; bx < x0 + w; bx += brickW) {
      const sx = Math.max(x0, bx);
      const ex = Math.min(x0 + w, bx + brickW);
      const bw = ex - sx;
      if (bw < 2) continue;
      const hash = Math.abs((bx * 37 + by * 73) % 11);
      const shade = hash < 3 ? pal.lit : hash > 8 ? pal.sh : pal.mid;
      rect(c, sx + 1, by + 1, Math.max(1, bw - 1), Math.min(brickH - 1, y0 + h - by - 1), shade);
      if (by + 1 < y0 + h) rect(c, sx + 1, by + 1, Math.max(1, bw - 2), 1, pal.hi);
      if (bx >= x0 && bx < x0 + w) {
        line(c, bx, by, bx, Math.min(y0 + h - 1, by + brickH - 1), pal.dark);
      }
      if (hash === 5 && bw >= 6 && by + 3 < y0 + h) {
        px(c, sx + 3, by + 3, pal.sh);
        px(c, sx + 4, by + 3, pal.dark);
      }
    }
  }
  for (let y = y0; y < y0 + h; y++) {
    for (let x = x0 + Math.floor(w * 0.68); x < x0 + w; x++) {
      const t = (x - (x0 + w * 0.68)) / Math.max(1, w * 0.32);
      if (bay(x, y) < t * 0.65) px(c, x, y, t > 0.72 ? pal.dark : pal.sh);
    }
  }
}

export function drawGoldFrieze(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  obs = '#1a272a',
  goldHi = '#fff698',
  goldMid = '#edc028',
  accent = '#2f8a6e'
): void {
  rect(c, x, y, w, 4, obs);
  for (let xx = x + 1; xx < x + w - 1; xx++) {
    const mod = (xx - x) % 6;
    if (mod === 1 || mod === 2 || mod === 3) px(c, xx, y + 1, goldHi);
    if (mod === 2 || mod === 4) px(c, xx, y + 2, goldMid);
    if (mod === 0) px(c, xx, y + 2, accent);
  }
}

export function drawMossCluster(
  c: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  seed = 1
): void {
  oval(c, cx, cy, rx, ry, (q, b, nx, ny) => {
    const lump = Math.sin(nx * 5 + seed) * 0.14 + Math.cos(ny * 4 + seed * 1.7) * 0.14;
    if (q + lump > 0.96) return null;
    if (q + lump > 0.78) return '#1c5a40';
    if (ny < -0.15) return b < 0.45 ? '#8ee496' : '#54be74';
    if (ny < 0.35) return b < 0.35 ? '#54be74' : '#2e8c58';
    return '#2e8c58';
  });
}

export interface SpriteVariants {
  w: number;
  h: number;
  color: HTMLCanvasElement;
  sil: HTMLCanvasElement;
  ghost: HTMLCanvasElement;
}

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/**
 * Extracts crisp pixel-art color, glowing rim silhouette, and tinted ghost canvases
 * from a loaded sprite image. Returns null if cross-origin prevents pixel access.
 */
export function buildSpriteVariants(
  img: HTMLImageElement,
  rimHex: string,
  ghostHex: string
): SpriteVariants | null {
  try {
    const sw = img.naturalWidth;
    const sh = img.naturalHeight;
    if (!sw || !sh) return null;
    const colC = createPixelCanvas(sw, sh);
    const colX = colC.getContext('2d', { willReadFrequently: true });
    if (!colX) return null;
    colX.imageSmoothingEnabled = false;
    colX.drawImage(img, 0, 0);
    const data = colX.getImageData(0, 0, sw, sh).data;
    const op = (X: number, Y: number) =>
      X >= 0 && Y >= 0 && X < sw && Y < sh && data[(Y * sw + X) * 4 + 3] > 40;

    const silC = createPixelCanvas(sw, sh);
    const silX = silC.getContext('2d');
    const ghostC = createPixelCanvas(sw, sh);
    const ghostX = ghostC.getContext('2d');
    if (!silX || !ghostX) return null;

    const silImg = silX.createImageData(sw, sh);
    const sd = silImg.data;
    const ghostImg = ghostX.createImageData(sw, sh);
    const gd = ghostImg.data;
    const [rr, rg, rb] = hexToRgb(rimHex);
    const [gr, gg, gb] = hexToRgb(ghostHex);

    for (let y = 0; y < sh; y++) {
      for (let x = 0; x < sw; x++) {
        if (!op(x, y)) continue;
        const i = (y * sw + x) * 4;
        const r = data[i];
        const gv = data[i + 1];
        const b = data[i + 2];
        const isEdge = !op(x - 1, y) || !op(x + 1, y) || !op(x, y - 1) || !op(x, y + 1);
        const isBrightAccent = (r > 180 && gv > 135 && b < 115) || (r > 190 && gv < 90 && b < 90);
        if (isEdge) {
          sd[i] = rr;
          sd[i + 1] = rg;
          sd[i + 2] = rb;
          sd[i + 3] = 255;
        } else if (isBrightAccent) {
          sd[i] = Math.min(255, r + 36);
          sd[i + 1] = Math.min(255, gv + 30);
          sd[i + 2] = Math.min(255, b + 12);
          sd[i + 3] = 255;
        } else {
          sd[i] = 248;
          sd[i + 1] = 253;
          sd[i + 2] = 255;
          sd[i + 3] = 255;
        }
        gd[i] = isEdge ? rr : gr;
        gd[i + 1] = isEdge ? rg : gg;
        gd[i + 2] = isEdge ? rb : gb;
        gd[i + 3] = 205;
      }
    }
    silX.putImageData(silImg, 0, 0);
    ghostX.putImageData(ghostImg, 0, 0);
    return { w: sw, h: sh, color: colC, sil: silC, ghost: ghostC };
  } catch {
    return null;
  }
}

export function drawSpriteCentered(
  ctx: CanvasRenderingContext2D,
  im: CanvasImageSource,
  cx: number,
  cy: number,
  drawW: number,
  drawH: number,
  rot = 0,
  flipX = false
): void {
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(Math.round(cx), Math.round(cy));
  if (flipX) ctx.scale(-1, 1);
  if (rot) ctx.rotate(rot);
  ctx.drawImage(im, Math.round(-drawW / 2), Math.round(-drawH / 2), Math.round(drawW), Math.round(drawH));
  ctx.restore();
}
