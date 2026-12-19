// B03 §6.3. Run on a frozen build with isolated Fastify/Chromium/SQLite.
// node --import tsx scripts/mobile/action-field-matrix.mjs --list
// node --import tsx scripts/mobile/action-field-matrix.mjs --build=<id> --width=360 --only=pc,paid
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { getBuildInfo, runScenario, withMobileLab } from './harness.mjs';
import { verifyBuild, maskSensitive } from './action-commit.mjs';
import { assertTemporaryDatabase } from './action-state.mjs';
import { withRestart } from './action-process.mjs';
import { scenes, fieldScene } from './action-field-scenes.mjs';

export function selectField(args) {
  assert(args.every(a => ['--smoke', '--list'].includes(a) ||
    /^--build=[0-9a-f]{8}-[0-9a-f]{12}$/.test(a) || /^--width=(360|390)$/.test(a) ||
    /^--only=[a-z,-]+$/.test(a)));
  assert.equal(args.length, new Set(args.map(a => a.split('=')[0])).size);
  const width = Number(args.find(a => a.startsWith('--width='))?.slice(8));
  const widths = width ? [width] : [360, 390];
  const names = args.find(a => a.startsWith('--only='))?.slice(7).split(',') ?? scenes;
  assert(names.every(n => scenes.includes(n)) && new Set(names).size === names.length);
  return widths.flatMap(w => names.map(name => ({ name, sensitive: name === 'restore-same',
    viewport: { width: w, height: w === 360 ? 640 : 844 } })));
}

async function main(args) {
  const rows = selectField(args);
  if (args.includes('--list')) {
    for (const row of rows) console.log(row.name, row.viewport.width, row.viewport.height);
    return;
  }
  const build = getBuildInfo();
  const pinned = verifyBuild(args, build);
  await withMobileLab({ smoke: args.includes('--smoke') }, async lab => {
    assert.deepEqual(lab.build, build);
    assert(/^http:\/\/127\.0\.0\.1:\d+$/.test(lab.origin));
    for (const { name, viewport, sensitive } of rows) {
      assertTemporaryDatabase(lab);
      assert.deepEqual(getBuildInfo(), build);
      const run = async s => {
        const verify = sensitive ? maskSensitive(s) : null;
        s.result.probe = { group: 'V4', issue: 37, name, pinned, sensitive, simulatedOnly: true,
          controlledInitialState: true, controlledMovement: false, controlledRandom: false };
        s.save();
        await fieldScene(s, name);
        verify?.();
      };
      try {
        await runScenario(lab, { task: 'B03', name: 'field37-' + name + '-' + viewport.width,
          viewport, controlled: true, sensitive, video: false }, name === 'restart' ? withRestart(run) : run);
      } catch (e) {
        // Preserve the original failed attempt. No automatic retries, fake
        // pass or output of a Playwright locator/request containing a visitor.
        const source = e.stack?.match(/(?:action-[a-z-]+|observation)[.]mjs:\d+:\d+/)?.[0];
        console.error(name, viewport.width, e.name, source || 'scenario');
        process.exitCode = 1;
      }
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch(error => {
    console.error('B03 field matrix did not finish', error.name);
    process.exitCode = 1;
  });
}
