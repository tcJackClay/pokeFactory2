import fs from 'node:fs';
import path from 'node:path';

const GBA_ROOT = 'D:/myw/pokeemerald-rogue_ToChinese';
const WEB_ROOT = 'D:/myw/emerald-rogue-web';
const FRONT_PIC_TABLES_H = path.join(GBA_ROOT, 'src/data/trainer_graphics/front_pic_tables.h');
const GRAPHICS_TRAINERS_H = path.join(GBA_ROOT, 'src/data/graphics/trainers.h');
const GBA_TRAINER_JSON_DIR = path.join(GBA_ROOT, 'src/data/rogue/trainers');
const WEB_TRAINERS_JSON = path.join(WEB_ROOT, 'packages/assets/data/trainers.json');
const OUT_PUBLIC_DIR = path.join(WEB_ROOT, 'apps/web/public/trainers');
const OUT_MAP_JSON = path.join(WEB_ROOT, 'packages/assets/data/trainer_sprites.json');

// Standard IEEE 802.3 CRC32 table for PNG chunks
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(typeStr, dataBuf) {
  const typeBuf = Buffer.from(typeStr, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(dataBuf.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, dataBuf])), 0);
  return Buffer.concat([lenBuf, typeBuf, dataBuf, crcBuf]);
}

/**
 * Losslessly adds a PNG tRNS chunk marking palette index 0 transparent
 * (GBA 4bpp/8bpp indexed sprites always use palette index 0 as transparent background).
 */
function makeIndex0TransparentPng(inputBuf) {
  const PNG_SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  if (!inputBuf.subarray(0, 8).equals(PNG_SIG)) {
    throw new Error('Not a valid PNG file');
  }
  const colorType = inputBuf[25];
  if (colorType !== 3) {
    // Already non-indexed; return as-is
    return inputBuf;
  }

  const outParts = [PNG_SIG];
  let offset = 8;
  let inserted = false;

  while (offset < inputBuf.length) {
    const length = inputBuf.readUInt32BE(offset);
    const type = inputBuf.subarray(offset + 4, offset + 8).toString('ascii');
    const chunkEnd = offset + 12 + length;
    const rawChunk = inputBuf.subarray(offset, chunkEnd);

    if (type !== 'tRNS') {
      outParts.push(rawChunk);
      if (type === 'PLTE' && !inserted) {
        outParts.push(makeChunk('tRNS', Buffer.from([0x00])));
        inserted = true;
      }
    }
    offset = chunkEnd;
  }

  return Buffer.concat(outParts);
}

// 1. Parse graphics/trainers.h: gTrainerFrontPic_<Sym> -> relative .png path
const graphicsSrc = fs.readFileSync(GRAPHICS_TRAINERS_H, 'utf8');
const symToPngRel = new Map();
for (const m of graphicsSrc.matchAll(/const\s+u32\s+(gTrainerFrontPic_\w+)\[\]\s*=\s*INCBIN_U32\("([^"]+)"\)/g)) {
  const sym = m[1];
  const rawRel = m[2].replace(/\.4bpp\.lz$/, '.png').replace(/\.4bpp$/, '.png');
  symToPngRel.set(sym, rawRel);
}

// 2. Parse front_pic_tables.h: TRAINER_PIC_<ENUM> (enum suffix) -> gTrainerFrontPic_<Sym>
const tableSrc = fs.readFileSync(FRONT_PIC_TABLES_H, 'utf8');
const picEnumToPngRel = new Map();
for (const m of tableSrc.matchAll(/TRAINER_SPRITE\(\s*([A-Z0-9_]+)\s*,\s*(gTrainerFrontPic_\w+)\s*\)/g)) {
  const enumSuffix = m[1]; // e.g. HIKER, ALOLA_HALA, RIVAL_NEMONA
  const sym = m[2];
  const pngRel = symToPngRel.get(sym);
  if (pngRel) {
    picEnumToPngRel.set(enumSuffix, pngRel);
    picEnumToPngRel.set(`TRAINER_PIC_${enumSuffix}`, pngRel);
  }
}

console.log(`Parsed ${symToPngRel.size} front pic symbols and ${picEnumToPngRel.size / 2} TRAINER_PIC enum mappings.`);

// 3. Extract ALL GBA trainer front_pics PNGs to apps/web/public/trainers/ with transparent index 0
fs.mkdirSync(OUT_PUBLIC_DIR, { recursive: true });
const pngRelToOutSlug = new Map();

function ensureExported(pngRel) {
  if (pngRelToOutSlug.has(pngRel)) return pngRelToOutSlug.get(pngRel);
  const absPath = path.join(GBA_ROOT, pngRel);
  if (!fs.existsSync(absPath)) return null;
  // Flatten relative path under front_pics/ into a safe deterministic slug
  const sub = pngRel
    .replace(/^graphics\/trainers\/front_pics\//, '')
    .replace(/\.png$/i, '')
    .replace(/_front_pic$/i, '')
    .replace(/[\\/]+/g, '_')
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '');
  const outPath = path.join(OUT_PUBLIC_DIR, `${sub}.png`);
  // Emerald Rogue's may_front_pic.png uses a dynamic RGB outfit-recolor mask; use authentic shaded ruby_sapphire_may_front_pic.png
  const sourcePath =
    sub === 'may'
      ? path.join(GBA_ROOT, 'graphics/trainers/front_pics/ruby_sapphire_may_front_pic.png')
      : absPath;
  const transparentBuf = makeIndex0TransparentPng(fs.readFileSync(sourcePath));
  fs.writeFileSync(outPath, transparentBuf);
  pngRelToOutSlug.set(pngRel, sub);
  return sub;
}

// Export every PNG referenced by front_pic_tables.h
for (const [, pngRel] of picEnumToPngRel.entries()) {
  ensureExported(pngRel);
}

// Also export any extra front_pics PNGs sitting in graphics/trainers/front_pics/**
function walkFrontPics(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, e.name);
    if (e.isDirectory()) walkFrontPics(abs);
    else if (e.name.endsWith('.png')) {
      const rel = path.relative(GBA_ROOT, abs).replace(/\\/g, '/');
      ensureExported(rel);
    }
  }
}
walkFrontPics(path.join(GBA_ROOT, 'graphics/trainers/front_pics'));

console.log(`Exported ${pngRelToOutSlug.size} lossless transparent GBA trainer PNGs to ${OUT_PUBLIC_DIR}`);

// 4. Parse original GBA rogue trainer JSONs to recover exact `trainer_pic` / `gfx_suffix` per (sourceFile, name, trainer_class)
const gbaTrainerLookup = new Map(); // `${file}|${name}|${cls}` -> array of pic enum strings
for (const fname of fs.readdirSync(GBA_TRAINER_JSON_DIR)) {
  if (!fname.endsWith('.json') || fname === 'debug.json' || fname === 'template.json') continue;
  const raw = JSON.parse(fs.readFileSync(path.join(GBA_TRAINER_JSON_DIR, fname), 'utf8'));
  const defaultCls = raw.defaults?.trainer_class ?? '';
  const groups = raw.trainers ?? {};
  for (const list of Object.values(groups)) {
    if (!Array.isArray(list)) continue;
    for (const tr of list) {
      const name = String(tr.name ?? '').toUpperCase();
      const cls = String(tr.trainer_class ?? defaultCls);
      const pic = tr.trainer_pic
        ? String(tr.trainer_pic)
        : tr.gfx_suffix
          ? `TRAINER_PIC_${String(tr.gfx_suffix)}`
          : '';
      if (!pic) continue;
      const key = `${fname}|${name}|${cls}`;
      const arr = gbaTrainerLookup.get(key) ?? [];
      arr.push(pic);
      gbaTrainerLookup.set(key, arr);
    }
  }
}

// Class fallback enum map for any trainer without direct pic match
const CLASS_TO_PIC_FALLBACK = {
  TRAINER_CLASS_PKMN_BREEDER: 'POKEMON_BREEDER_F',
  TRAINER_CLASS_COOLTRAINER: 'COOLTRAINER_M',
  TRAINER_CLASS_PSYCHIC: 'PSYCHIC_M',
  TRAINER_CLASS_TUBER_M: 'TUBER_M',
  TRAINER_CLASS_TUBER_F: 'TUBER_F',
  TRAINER_CLASS_EXPERT: 'EXPERT_M',
  TRAINER_CLASS_TRIATHLETE: 'CYCLING_TRIATHLETE_M',
  TRAINER_CLASS_SCHOOL_KID: 'SCHOOL_KID_M',
  TRAINER_CLASS_HIKER: 'HIKER',
  TRAINER_CLASS_BIRD_KEEPER: 'BIRD_KEEPER',
  TRAINER_CLASS_COLLECTOR: 'COLLECTOR',
  TRAINER_CLASS_BLACK_BELT: 'BLACK_BELT',
  TRAINER_CLASS_HEX_MANIAC: 'HEX_MANIAC',
  TRAINER_CLASS_RUIN_MANIAC: 'RUIN_MANIAC',
  TRAINER_CLASS_BEAUTY: 'BEAUTY',
  TRAINER_CLASS_RICH_BOY: 'RICH_BOY',
  TRAINER_CLASS_BUG_CATCHER: 'BUG_CATCHER',
  TRAINER_CLASS_GENTLEMAN: 'GENTLEMAN',
  TRAINER_CLASS_FISHERMAN: 'FISHERMAN',
  TRAINER_CLASS_DRAGON_TAMER: 'DRAGON_TAMER',
  TRAINER_CLASS_BIKER: 'BIKER',
  TRAINER_CLASS_KINDLER: 'KINDLER',
  TRAINER_CLASS_TEAM_ROCKET: 'ROCKET_GRUNT_M',
  TRAINER_CLASS_TEAM_AQUA: 'AQUA_GRUNT_M',
  TRAINER_CLASS_TEAM_MAGMA: 'MAGMA_GRUNT_M',
  TRAINER_CLASS_TEAM_GALACTIC: 'GALACTIC_GRUNT_M',
};

// 5. Map ALL 228 web trainers in packages/assets/data/trainers.json
const webTrainers = JSON.parse(fs.readFileSync(WEB_TRAINERS_JSON, 'utf8'));
const trainerIdToSlug = {};
const gbaCursor = new Map();
const unresolved = [];

const exportedSlugs = new Set(pngRelToOutSlug.values());

const EXPLICIT_ID_OVERRIDES = {
  hoenn_wallace: 'champion_wallace',
  alola_prof_kukui: 'alola_kukui',
  rogue_raven: 'glitch_tails',
  route_blair: 'cycling_triathlete_m',
  team_flare_lysandre: 'kalos_wikstrom',
  team_neoplasma_colress: 'team_galactic_cyrus',
  team_plasma_ghetsis: 'unova_grimsley',
};

function resolvePicEnumToSlug(picEnum) {
  if (!picEnum) return null;
  const clean = picEnum.replace(/^TRAINER_PIC_/, '');
  const lower = clean.toLowerCase();
  if (exportedSlugs.has(lower)) return lower;
  const candidates = [
    clean,
    `LEADER_${clean}`,
    `ELITE_FOUR_${clean}`,
    `CHAMPION_${clean}`,
    `RIVAL_${clean}`,
    clean.replace(/^HOENN_/, 'LEADER_'),
    clean.replace(/^HOENN_/, 'ELITE_FOUR_'),
    clean.replace(/^HOENN_/, 'CHAMPION_'),
    clean.replace(/^HOENN_/, ''),
    clean.replace(/^ROGUE_/, ''),
    clean.replace(/_/g, ''),
  ];
  for (const c of candidates) {
    const rel = picEnumToPngRel.get(c);
    if (rel && pngRelToOutSlug.has(rel)) {
      return pngRelToOutSlug.get(rel);
    }
    const cLower = c.toLowerCase();
    if (exportedSlugs.has(cLower)) {
      return cLower;
    }
  }
  return null;
}

for (const tr of webTrainers) {
  const key = `${tr.sourceFile}|${String(tr.name).toUpperCase()}|${tr.trainerClass}`;
  const cursor = gbaCursor.get(key) ?? 0;
  const picList = gbaTrainerLookup.get(key) ?? [];
  const exactPic = picList[cursor] ?? picList[0];
  gbaCursor.set(key, cursor + 1);

  let slug =
    EXPLICIT_ID_OVERRIDES[tr.id] ||
    resolvePicEnumToSlug(exactPic) ||
    resolvePicEnumToSlug(tr.gfxSuffix) ||
    resolvePicEnumToSlug(tr.id.toUpperCase()) ||
    resolvePicEnumToSlug(CLASS_TO_PIC_FALLBACK[tr.trainerClass]);

  if (!slug) {
    unresolved.push({ id: tr.id, name: tr.name, gfxSuffix: tr.gfxSuffix, exactPic, cls: tr.trainerClass });
  } else {
    trainerIdToSlug[tr.id] = slug;
  }
}

// 6. Common aliases for Character Cards, Evil Teams & fallbacks
const aliases = {};
const wantAliases = {
  // Character Cards (10)
  brendan: 'BRENDAN',
  may: 'MAY',
  wally: 'WALLY',
  steven: 'STEVEN',
  n: 'RIVAL_N',
  lillie: 'SELENE', // Alola protagonist local GBA fallback if no dedicated Lillie front_pic
  red: 'RED',
  'red-gen3': 'RED',
  nemona: 'RIVAL_NEMONA',
  leon: 'GALAR_LEON',
  cynthia: 'SINNOH_CYNTHIA',
  // Common heroes / rivals / gym / evil team aliases
  leaf: 'LEAF',
  'leaf-gen3': 'LEAF',
  blue: 'KANTO_BLUE',
  acetrainer: 'COOLTRAINER_M',
  rival: 'WALLY',
  teamrocket: 'ROCKET_GRUNT_M',
  giovanni: 'KANTO_GIOVANNI',
  aquagrunt: 'AQUA_GRUNT_M',
  archie: 'AQUA_LEADER_ARCHIE',
  magmagrunt: 'MAGMA_GRUNT_M',
  maxie: 'MAGMA_LEADER_MAXIE',
  galacticgrunt: 'team_galactic_grunt_m',
  cyrus: 'team_galactic_cyrus',
  plasmagrunt: 'COOLTRAINER_M',
  'plasmagrunt-gen5bw2': 'COOLTRAINER_F',
  ghetsis: 'UNOVA_GRIMSLEY',
  colress: 'team_galactic_cyrus',
  teamflare: 'COOLTRAINER_M',
  lysandre: 'KALOS_WIKSTROM',
  wallace: 'champion_wallace',
  'wallace-gen3': 'champion_wallace',
  lance: 'KANTO_LANCE',
  diantha: 'KALOS_DIANTHA',
  alder: 'UNOVA_ALDER',
  iris: 'UNOVA_IRIS',
  'iris-gen5bw2': 'UNOVA_IRIS',
  geeta: 'PALDEA_GEETA',
  oak: 'KANTO_PROFOAK',
  kukui: 'alola_kukui',
  tateandliza: 'LEADER_TATE_AND_LIZA',
  ltsurge: 'KANTO_LTSURGE',
  crasherwake: 'SINNOH_CRASHER_WAKE',
  'hiker-gen3': 'HIKER',
};

for (const [alias, enumName] of Object.entries(wantAliases)) {
  const s = resolvePicEnumToSlug(enumName);
  if (s) aliases[alias] = s;
  else console.warn(`WARN: Could not resolve alias ${alias} -> ${enumName}`);
}

// Also map every exported slug to itself + lowercase trainer name for direct lookups
for (const slug of pngRelToOutSlug.values()) {
  aliases[slug] = slug;
}

// Preserve dedicated local Showdown pixel sprites (e.g. Lillie & Evil Team leaders/grunts not in GBA front_pics)
const customLocalOverrides = {
  lillie: 'lillie',
  ghetsis: 'ghetsis',
  colress: 'colress',
  lysandre: 'lysandre',
  plasmagrunt: 'plasmagrunt',
  'plasmagrunt-gen5bw2': 'plasmagrunt_f',
  teamflare: 'teamflare',
};
for (const [alias, localSlug] of Object.entries(customLocalOverrides)) {
  if (fs.existsSync(path.join(OUT_PNG_DIR, `${localSlug}.png`))) {
    aliases[alias] = localSlug;
  }
}

fs.writeFileSync(
  OUT_MAP_JSON,
  JSON.stringify({ byTrainerId: trainerIdToSlug, aliases }, null, 2)
);

console.log(`Mapped ${Object.keys(trainerIdToSlug).length}/${webTrainers.length} trainers.`);
if (unresolved.length > 0) {
  console.log('UNRESOLVED:', JSON.stringify(unresolved, null, 2));
  process.exit(1);
}
console.log('ALL_228_TRAINERS_MAPPED_TO_LOCAL_GBA_SPRITES');
