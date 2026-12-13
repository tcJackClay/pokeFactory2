import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const SRC_ROOT = 'D:/myw/pokeemerald-rogue_ToChinese/graphics/battle_terrain';
const OUT_DIR = 'D:/myw/emerald-rogue-web/apps/web/public/battle-bg';
fs.mkdirSync(OUT_DIR, { recursive: true });

function parseJascPal(filePath) {
  const lines = fs
    .readFileSync(filePath, 'utf8')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const count = Number(lines[2] || 0);
  const colors = [];
  for (let i = 3; i < 3 + count && i < lines.length; i++) {
    const [r, g, b] = lines[i].split(/\s+/).map(Number);
    colors.push([r ?? 0, g ?? 0, b ?? 0]);
  }
  return colors;
}

function decodeIndexedPng(filePath) {
  const buf = fs.readFileSync(filePath);
  let pos = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 8;
  let colorType = 3;
  const idats = [];
  const plte = [];

  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('ascii', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
    } else if (type === 'PLTE') {
      for (let i = 0; i < data.length; i += 3) {
        plte.push([data[i], data[i + 1], data[i + 2]]);
      }
    } else if (type === 'IDAT') {
      idats.push(data);
    }
    pos += 12 + len;
  }

  const raw = zlib.inflateSync(Buffer.concat(idats));
  const rowBytes = Math.ceil((width * bitDepth) / 8);
  const stride = rowBytes + 1;
  const pixels = new Uint8Array(width * height);
  const prev = new Uint8Array(rowBytes);
  const curr = new Uint8Array(rowBytes);

  for (let y = 0; y < height; y++) {
    const filter = raw[y * stride];
    for (let i = 0; i < rowBytes; i++) {
      const x = raw[y * stride + 1 + i];
      const a = i >= 1 ? curr[i - 1] : 0;
      const b = prev[i];
      const c = i >= 1 ? prev[i - 1] : 0;
      let val = x;
      if (filter === 1) val = (x + a) & 0xff;
      else if (filter === 2) val = (x + b) & 0xff;
      else if (filter === 3) val = (x + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        const pr = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
        val = (x + pr) & 0xff;
      }
      curr[i] = val;
    }
    prev.set(curr);

    for (let x = 0; x < width; x++) {
      if (bitDepth === 4) {
        const byte = curr[x >> 1];
        pixels[y * width + x] = x % 2 === 0 ? (byte >> 4) & 0xf : byte & 0xf;
      } else if (bitDepth === 8) {
        pixels[y * width + x] = curr[x];
      }
    }
  }

  return { width, height, bitDepth, colorType, pixels, plte };
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodeRgbPng(width, height, rgb) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const raw = Buffer.alloc(height * (1 + width * 3));
  for (let y = 0; y < height; y++) {
    const rowStart = y * (1 + width * 3);
    raw[rowStart] = 0;
    rgb.copy(raw, rowStart + 1, y * width * 3, (y + 1) * width * 3);
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function renderGbaBattleBg({ tilesPath, mapPath, palPath, outPath, widthTiles = 30, heightTiles = 14 }) {
  const tilesImg = decodeIndexedPng(tilesPath);
  const mapBuf = fs.readFileSync(mapPath);
  const pal = parseJascPal(palPath);
  const tilesPerRow = tilesImg.width / 8;

  const outW = widthTiles * 8;
  const outH = heightTiles * 8;
  const rgb = Buffer.alloc(outW * outH * 3);

  // GBA battle terrain map is 32x32 (screenblock 0, 2048 bytes) or 64x32 (4096 bytes)
  for (let ty = 0; ty < heightTiles; ty++) {
    for (let tx = 0; tx < widthTiles; tx++) {
      const entry = mapBuf.readUInt16LE((ty * 32 + tx) * 2);
      const tileIdx = entry & 0x03ff;
      const hFlip = Boolean(entry & 0x0400);
      const vFlip = Boolean(entry & 0x0800);
      const palBank = (entry >> 12) & 0xf;

      const srcTileX = (tileIdx % tilesPerRow) * 8;
      const srcTileY = Math.floor(tileIdx / tilesPerRow) * 8;

      for (let py = 0; py < 8; py++) {
        for (let px = 0; px < 8; px++) {
          const sx = srcTileX + (hFlip ? 7 - px : px);
          const sy = srcTileY + (vFlip ? 7 - py : py);
          const localIdx =
            sy < tilesImg.height && sx < tilesImg.width
              ? tilesImg.pixels[sy * tilesImg.width + sx]
              : 0;
          // In Emerald battle terrain palettes, palBank 2/3/4 maps to 0/1/2 inside the 48-color .pal file
          const palOffset = Math.max(0, palBank - 2) * 16;
          const color =
            pal[palOffset + localIdx] ??
            pal[localIdx] ??
            tilesImg.plte[localIdx] ??
            [20, 30, 45];
          const dst = ((ty * 8 + py) * outW + (tx * 8 + px)) * 3;
          rgb[dst] = color[0];
          rgb[dst + 1] = color[1];
          rgb[dst + 2] = color[2];
        }
      }
    }
  }

  fs.writeFileSync(outPath, encodeRgbPng(outW, outH, rgb));
  console.log(`Rendered ${path.basename(outPath)} (${outW}x${outH})`);
}

const TARGETS = [
  {
    name: 'meadow.png',
    tilesPath: `${SRC_ROOT}/tall_grass/tiles.png`,
    mapPath: `${SRC_ROOT}/tall_grass/map.bin`,
    palPath: `${SRC_ROOT}/tall_grass/palette.pal`,
  },
  {
    name: 'cavern.png',
    tilesPath: `${SRC_ROOT}/cave/tiles.png`,
    mapPath: `${SRC_ROOT}/cave/map.bin`,
    palPath: `${SRC_ROOT}/cave/palette.pal`,
  },
  {
    name: 'coastal.png',
    tilesPath: `${SRC_ROOT}/water/tiles.png`,
    mapPath: `${SRC_ROOT}/water/map.bin`,
    palPath: `${SRC_ROOT}/water/palette.pal`,
  },
  {
    name: 'hideout.png',
    tilesPath: `${SRC_ROOT}/building/tiles.png`,
    mapPath: `${SRC_ROOT}/building/map.bin`,
    palPath: `${SRC_ROOT}/building/leader.pal`,
  },
  {
    name: 'gym.png',
    tilesPath: `${SRC_ROOT}/stadium/tiles.png`,
    mapPath: `${SRC_ROOT}/stadium/map.bin`,
    palPath: `${SRC_ROOT}/stadium/palette_blue.pal`,
  },
];

for (const t of TARGETS) {
  renderGbaBattleBg({ ...t, outPath: `${OUT_DIR}/${t.name}` });
}

// Copy authentic GBA space sanctum raw.png directly
fs.copyFileSync(`${SRC_ROOT}/stadium/space/raw.png`, `${OUT_DIR}/sanctum.png`);
console.log('Copied sanctum.png');
