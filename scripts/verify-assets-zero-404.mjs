import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const WEB_ROOT = fileURLToPath(new URL('../', import.meta.url));
const PUBLIC_DIR = path.join(WEB_ROOT, 'apps/web/public');
const trainers = JSON.parse(fs.readFileSync(path.join(WEB_ROOT, 'packages/assets/data/trainers.json'), 'utf8'));
const spriteMap = JSON.parse(fs.readFileSync(path.join(WEB_ROOT, 'packages/assets/data/trainer_sprites.json'), 'utf8'));

function assertPublicFile(relPath, label) {
  const full = path.join(PUBLIC_DIR, relPath);
  assert.ok(fs.existsSync(full), `Missing static asset [${label}]: ${relPath}`);
  const stat = fs.statSync(full);
  assert.ok(stat.size > 0, `Empty static asset [${label}]: ${relPath}`);
  if (relPath.endsWith('.png')) {
    const buf = fs.readFileSync(full);
    assert.equal(buf.readUInt32BE(0), 0x89504e47, `Invalid PNG header [${label}]: ${relPath}`);
    // Guard against unmapped GBA dynamic outfit RGB mask palettes
    if (relPath.startsWith('trainers/')) {
      let pos = 8;
      while (pos < buf.length) {
        const len = buf.readUInt32BE(pos);
        const type = buf.toString('ascii', pos + 4, pos + 8);
        if (type === 'PLTE') {
          let hasRed = false;
          let hasGreen = false;
          let hasBlue = false;
          for (let i = 0; i < len; i += 3) {
            const r = buf[pos + 8 + i];
            const g = buf[pos + 8 + i + 1];
            const b = buf[pos + 8 + i + 2];
            if (r >= 240 && g <= 15 && b <= 15) hasRed = true;
            if (r <= 15 && g >= 240 && b <= 15) hasGreen = true;
            if (r <= 15 && g <= 15 && b >= 240) hasBlue = true;
          }
          assert.ok(!(hasRed && hasGreen && hasBlue), `Unmapped RGB mask palette detected in ${relPath}`);
          break;
        }
        pos += 12 + len;
      }
    }
  }
}

// 1. Verify ALL 228 Trainers map to real local PNGs
for (const tr of trainers) {
  const slug = spriteMap.byTrainerId[tr.id];
  assert.ok(slug, `Trainer ${tr.id} (${tr.nameZh}) missing from trainer_sprites.json`);
  assertPublicFile(`trainers/${slug}.png`, `trainer:${tr.id}`);
}
console.log(`PASS 6.1a: All ${trainers.length}/${trainers.length} GBA trainers resolve to valid local transparent PNGs`);

// 2. Verify ALL 17 Character Cards + Evil Team + Fallbacks
const requiredAliases = [
  'brendan', 'may', 'wally', 'steven', 'n', 'lillie', 'red', 'nemona', 'leon', 'cynthia',
  'blue', 'rival_silver', 'dawn', 'diantha', 'rival_marnie', 'paldea_iono', 'lance',
  'teamrocket', 'giovanni', 'aquagrunt', 'archie', 'magmagrunt', 'maxie',
  'galacticgrunt', 'cyrus', 'plasmagrunt', 'ghetsis', 'colress', 'teamflare', 'lysandre',
  'acetrainer', 'rival',
];
for (const alias of requiredAliases) {
  const slug = spriteMap.aliases[alias] ?? alias;
  assertPublicFile(`trainers/${slug}.png`, `alias:${alias}`);
}
console.log(`PASS 6.1b: All ${requiredAliases.length} character card / evil team / fallback aliases resolve to local PNGs`);

// 3. Verify Town Buildings (8), Type Icons (18), Battle BGs (6), Hazards (4)
const buildings = ['town_square', 'prof_lab', 'safari_zone', 'challenge_frontier', 'marts', 'berry_field', 'daycare', 'market'];
for (const b of buildings) assertPublicFile(`town-buildings/${b}.png`, `building:${b}`);

const types = [
  'normal', 'fire', 'water', 'grass', 'electric', 'ice', 'fighting', 'poison', 'ground',
  'flying', 'psychic', 'bug', 'rock', 'ghost', 'dragon', 'dark', 'steel', 'fairy',
];
for (const t of types) assertPublicFile(`type-icons/${t}.svg`, `type:${t}`);

const battlebacks = ['field', 'cave1', 'water', 'indoor3', 'distortion', 'champion1'];
for (const bb of battlebacks) {
  assertPublicFile(`sky-ui/battlebacks/${bb}_bg.png`, `battleback:${bb}_bg`);
  assertPublicFile(`sky-ui/battlebacks/${bb}_base0.png`, `battleback:${bb}_base0`);
  assertPublicFile(`sky-ui/battlebacks/${bb}_base1.png`, `battleback:${bb}_base1`);
}

const hazards = ['spikes', 'stealth_rock', 'sticky_web', 'toxic_spikes'];
for (const h of hazards) assertPublicFile(`sky-ui/hazards/${h}.png`, `hazard:${h}`);

console.log('PASS 6.3: All 8 town buildings, 18 type icons, 18 battleback sprites, and 4 hazard sprites verified locally');

// 3b. Verify ALL item icons, trainer looks catalog sprites, and PWA root assets
const itemsDir = path.join(PUBLIC_DIR, 'items');
const itemPngs = fs.readdirSync(itemsDir).filter((f) => f.endsWith('.png'));
assert.ok(itemPngs.length > 0, 'Expected item PNG assets under apps/web/public/items');
for (const file of itemPngs) {
  assertPublicFile(`items/${file}`, `item:${file}`);
}

const trainerLooksSrc = fs.readFileSync(path.join(WEB_ROOT, 'packages/rogue-core/src/trainerLooks.ts'), 'utf8');
const lookSprites = Array.from(
  new Set(Array.from(trainerLooksSrc.matchAll(/trainerSprite:\s*'([^']+)'/g), (m) => m[1]))
);
assert.ok(lookSprites.length > 0, 'Expected trainerSprite entries in trainerLooks.ts');
for (const sp of lookSprites) {
  const slug = spriteMap.aliases[sp] ?? sp;
  assertPublicFile(`trainers/${slug}.png`, `look:${sp}`);
}

for (const pwaAsset of ['icon.svg', 'manifest.webmanifest', 'sw.js']) {
  assertPublicFile(pwaAsset, `pwa:${pwaAsset}`);
}
console.log(
  `PASS 6.3b: Verified ${itemPngs.length} item PNGs, ${lookSprites.length} trainer look sprites, and 3 PWA root assets`
);

const staticOnly = process.argv.includes('--static-only');
if (staticOnly) {
  console.log('ALL_PHASE_6_STATIC_ASSET_CHECKS_PASSED');
  process.exit(0);
}

// 4. Check actual bytes so a preview server's HTML fallback cannot masquerade as an image.
async function verifyHttp() {
  const base = new URL(process.env.ASSET_BASE_URL ?? 'http://127.0.0.1:15173/');
  assert.ok(
    ['http:', 'https:'].includes(base.protocol) &&
      (['localhost', '[::1]'].includes(base.hostname) || /^127\.\d+\.\d+\.\d+$/.test(base.hostname)) &&
      !base.username && !base.password && !base.search && !base.hash,
    'ASSET_BASE_URL must be a loopback HTTP(S) URL without credentials, query, or fragment'
  );
  if (!base.pathname.endsWith('/')) base.pathname += '/';

  for (const rel of ['trainers/rival_nemona.png', 'trainers/bug_catcher.png', 'trainers/leader_roxanne.png']) {
    const res = await fetch(new URL(rel, base), { redirect: 'error', signal: AbortSignal.timeout(10_000) });
    assert.equal(res.status, 200, `Expected 200 for /${rel}, got ${res.status}`);
    const expected = fs.readFileSync(path.join(PUBLIC_DIR, rel));
    assert.ok(expected.equals(Buffer.from(await res.arrayBuffer())), `Unexpected content for /${rel}`);
  }
  console.log(`PASS 6.3-HTTP: 3 trainer images at ${base.href} returned 200 and matched local files`);
  console.log('ALL_PHASE_6_ASSET_CHECKS_PASSED');
}

verifyHttp().catch((err) => {
  console.error(err);
  process.exit(1);
});
