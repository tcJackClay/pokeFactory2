// B03 §6.4. Two distinct same-origin image paths. No external requests.
// node --import tsx scripts/mobile/action-field-landing.mjs --list
// node --import tsx scripts/mobile/action-field-landing.mjs --build=<id> --width=360 --media=diamond --only=edge,hop
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';
import { getBuildInfo, runScenario, withMobileLab } from './harness.mjs';
import { assertTemporaryDatabase } from './action-state.mjs';
import { verifyBuild } from './action-commit.mjs';
import { refresh } from './action-control.mjs';
import { writesSince } from './observation.mjs';
import { safariAction } from './action-safari.mjs';
import { throwName } from './action-field-fixture.mjs';
import { phaseThrow, intentionalEntry } from './action-field-phases.mjs';
import { layouts, trackLanding } from './action-field-geometry.mjs';
import { assets, measureLanding, verifyLanding } from './action-field-measure.mjs';

// Deliberately artificial calibration target. A magenta/cyan checker and
// centered cross, never an imitation or replacement of game artwork.
export function calibrationPNG() {
  const u32 = n => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b; };
  const chunk = (name, bytes) => {
    const data = Buffer.concat([Buffer.from(name), bytes]);
    return Buffer.concat([u32(bytes.length), data, u32(crc32(data))]);
  };
  const raw = Buffer.alloc(32 * (1 + 32 * 3));
  for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
    const cross = [15, 16].includes(x) || [15, 16].includes(y);
    const fill = cross ? [12, 12, 12] : ((x >> 3) + (y >> 3)) % 2 ? [255, 0, 255] : [0, 255, 255];
    raw.set(fill, y * 97 + 1 + x * 3);
  }
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([u32(32), u32(32), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

export function selectLanding(args) {
  for (const a of args) assert(['--list', '--smoke'].includes(a) ||
    /^--build=[0-9a-f]{8}-[0-9a-f]{12}$/.test(a) || /^--width=(360|390)$/.test(a) ||
    /^--media=(img|diamond)$/.test(a) || /^--only=[a-z,-]+$/.test(a));
  assert.equal(new Set(args.map(a => a.split('=')[0])).size, args.length);
  const width = Number(args.find(a => a.startsWith('--width='))?.slice(8));
  const media = args.find(a => a.startsWith('--media='))?.slice(8);
  const names = args.find(a => a.startsWith('--only='))?.slice(7).split(',') ?? Object.keys(layouts);
  assert(names.every(n => Object.hasOwn(layouts, n)) && names.length === new Set(names).size);
  return (width ? [width] : [360, 390]).flatMap(w =>
    (media ? [media] : ['diamond', 'img']).flatMap(kind => names.map(name => ({
      name, media: kind, viewport: { width: w, height: w === 360 ? 640 : 844 },
    }))));
}

async function isolatedMedia(s, row) {
  const [, path] = assets[layouts[row.name].item];
  assert(/^http:\/\/127\.0\.0\.1:\d+$/.test(s.origin));
  const exact = s.origin + path, artificial = row.media === 'img';
  const record = s.result.assetSample = { path, sameOrigin: true, synthetic: artificial,
    description: artificial ? 'geometric calibration PNG' : 'unmodified offline diamond fallback',
    dimensions: artificial ? [32, 32] : null, intercepted: 0, requested: 0, responses: [] };
  const countRequest = req => { if (req.url() === exact) record.requested++; };
  const countResponse = res => { if (res.url() === exact) record.responses.push(res.status()); };
  s.page.on('request', countRequest);
  s.page.on('response', countResponse);
  const marker = calibrationPNG();
  const serve = route => {
    const req = route.request();
    if (req.url() !== exact || req.method() !== 'GET' || req.resourceType() !== 'image')
      return route.fallback();
    record.intercepted++;
    return route.fulfill({ status: 200, contentType: 'image/png', body: marker });
  };
  if (artificial) await s.page.route(exact, serve);
  return async () => {
    if (artificial) await s.page.unroute(exact, serve);
    s.page.off('request', countRequest);
    s.page.off('response', countResponse);
    s.save();
  };
}

async function exercise(s, row, pinned) {
  const { name, media } = row, layout = layouts[name];
  s.result.probe = { group: 'V4', issue: 40, name, media, pinned, simulatedOnly: true,
    controlledInitialState: true, controlledMovement: false, controlledRandom: false,
    controlledImage: media === 'img', controlledDelay: !layout.live, originalCDN: false };
  const close = await isolatedMedia(s, row);
  let entry;
  try {
    const spec = await safariAction(s, layout.kind);
    const mark = s.result.apiRequests.length;
    const track = await trackLanding(s, name);
    try {
      entry = await phaseThrow(s, spec, { label: 'landing', landing: track });
    } finally {
      // Preserve geometry even when testing the known-bad historical build:
      // failing the independent controls/timeline must not erase the offset.
      const trace = s.result.landingTrace = await track.stop();
      s.save();
      const actual = s.result.throws?.at(-1);
      if (actual?.result && trace.frames.some(f => f.shot)) {
        s.result.landing = measureLanding(trace, layout, actual);
        s.save();
      }
    }
    const sample = s.result.assetSample;
    assert(sample.requested > 0 && sample.responses.length > 0);
    assert.equal(sample.intercepted, media === 'img' ? sample.requested : 0);
    assert(sample.responses.every(status => status === (media === 'img' ? 200 : 404)));
    verifyLanding(s.result.landingTrace, name, media, entry, s.result.landing);
    assert.deepEqual(s.result.errors, []);
    const [t] = s.result.actions;
    assert.equal(t.counts.uiContacts, 1);
    assert.equal(t.counts.businessPosts, 1);
    assert.equal(t.counts.applied, 1);
    assert.equal(t.counts.checks, 0);
    assert.equal(t.counts.intentionallyReplayed, 0);
    assert.equal(t.after.profile.money, t.before.profile.money);
    assert.deepEqual(entry.inventory, [layout.item === 'safari' ? 3 : 2, layout.item === 'safari' ? 2 : 1]);
    const business = [throwName];
    writesSince(s.result, mark, { business });
    if (entry.result === 'caught') {
      assert.deepEqual(entry.remaining, [1, 0]);
      await intentionalEntry(s, name === 'edge' ? 'adventure' : 'pc');
    } else if (entry.result === 'fled') {
      assert.deepEqual(entry.remaining, [1, 0]);
      await intentionalEntry(s, 'refresh');
      business.push('profile/safari/refresh-field');
    } else {
      assert.deepEqual(entry.remaining, [1, 1]);
      if (entry.result === 'miss') assert.deepEqual(t.before.profile.overworld, t.after.profile.overworld);
    }
    writesSince(s.result, mark, { business });
    await refresh(s, 'reopen-final');
    writesSince(s.result, mark, { business });
    assert.deepEqual(s.result.errors, []);
  } finally { await close(); }
}

async function main(args) {
  const rows = selectLanding(args);
  if (args.includes('--list')) {
    for (const r of rows) console.log(r.name, r.media, r.viewport.width, r.viewport.height);
    return;
  }
  const build = getBuildInfo(), pinned = verifyBuild(args, build);
  await withMobileLab({ smoke: args.includes('--smoke') }, async lab => {
    assert.deepEqual(lab.build, build);
    assert(/^http:\/\/127\.0\.0\.1:\d+$/.test(lab.origin));
    for (const row of rows) {
      assertTemporaryDatabase(lab);
      assert.deepEqual(getBuildInfo(), build);
      const name = ['field40', row.name, row.media, row.viewport.width].join('-');
      try {
        await runScenario(lab, { task: 'B03', name, viewport: row.viewport, controlled: true, video: false },
          s => exercise(s, row, pinned));
      } catch (error) {
        const source = error.stack?.match(/(?:action-[a-z-]+|observation)[.]mjs:\d+:\d+/)?.[0];
        console.error(name, error.name, source || 'scenario');
        process.exitCode = 1;
      }
    }
  });
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  main(process.argv.slice(2)).catch(e => { console.error('B03 landing', e.name); process.exitCode = 1; });
