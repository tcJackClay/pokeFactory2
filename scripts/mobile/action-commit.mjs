// B03 browser acceptance, frozen local build only.
// node --import tsx scripts/mobile/action-commit.mjs --list
// node --import tsx scripts/mobile/action-commit.mjs --build=<frozen-id> --smoke --only=safari-lost
// node --import tsx scripts/mobile/action-commit.mjs --build=<frozen-id> --group=V4 --width=390
// Without selectors run the matrix in both phone viewports. The historic
// action-before.mjs remains independently pinned to its original build.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import * as harness from './harness.mjs';
import { ordinary } from './action-network.mjs';
import { assertTemporaryDatabase } from './action-state.mjs';
import { series } from './action-control.mjs';
import { economy } from './action-economy.mjs';
import { release } from './action-release.mjs';
import { safariAction } from './action-safari.mjs';
import { battleAction } from './action-battle.mjs';
import { service } from './action-services.mjs';

const rows = [];
function add(group, kind, prepare, modes = ordinary) {
  for (const mode of modes) rows.push({
    group, kind, mode, name: kind + '-' + mode,
    controlled: !['safari', 'start', 'abandon'].includes(kind),
    run: async s => series(s, await prepare(s, kind), mode),
  });
}
add('V0', 'safari', economy, ['auth', 'auth-check']);
add('V2', 'safari', economy, ['unforwarded', 'late-request', 'late-reply', 'lost-check', 'lost-read',
  'different-reads', 'different-check', 'lost-reload', 'malformed', 'unmarked409', 'server503', 'offline', 'restart',
  'slow-body', 'timeout-check', 'timeout-profile', 'timeout-current', 'wrong-id', 'missing-revision',
  'missing-state', 'already-applied']);
for (const kind of ['subpath', 'storage', 'switch-page', 'switch-guest', 'restore-same', 'tabs']) rows.push({
  group: kind === 'subpath' ? 'V0' : 'V2', kind, mode: 'boundary', name: kind, controlled: kind === 'restore-same',
  sensitive: kind === 'restore-same',
  run: async s => (await import('./action-boundaries.mjs')).boundary(s, kind),
});
for (const kind of ['safari', 'shop', 'mart', 'berry']) add('V3', kind, economy);
for (const kind of ['sold', 'broke']) add('V3', kind, economy, ['single', 'multi']);
add('V3', 'paid', safariAction);
add('V3', 'free', safariAction, ['single', 'multi']);
for (const kind of ['brew', 'pc-brew', 'pc-berry', 'bank', 'lab', 'coins', 'trade', 'redraw', 'courier',
  'phone', 'tutor', 'intel', 'heal', 'honey']) add('V3', kind, service, ['single', 'multi']);
for (const kind of ['passage', 'quiz']) add('V7', kind, service, ['single', 'multi', 'lost']);
for (const kind of ['throw', 'feed']) add('V4', kind, safariAction);
for (const kind of ['roll', 'roll-high', 'full-regular', 'full-legend', 'full-unique', 'full-exotic']) {
  add('V4', kind, safariAction, ['single', 'multi']);
}
add('V4', 'full-regular', safariAction, ['lost-reject']);
for (const kind of ['capture', 'score']) add('V4', kind, battleAction);
for (const kind of ['pc', 'cleanup', 'party']) add('V5', kind, release);
for (const kind of ['claim', 'all']) add('V6', kind, economy);
for (const kind of ['leave', 'award', 'loss', 'win', 'casual', 'lap', 'start', 'abandon']) add('V7', kind, battleAction);
assert.equal(new Set(rows.map(row => row.name)).size, rows.length);

export function select(args) {
  const flags = new Set();
  for (const arg of args) {
    const name = arg.split('=')[0];
    assert(!flags.has(name));
    flags.add(name);
    assert(['--smoke', '--list'].includes(arg) || /^--(only|group|width)=[a-zA-Z0-9,-]+$/.test(arg) ||
      /^--build=[0-9a-f]{8}-[0-9a-f]{12}$/.test(arg));
  }
  const list = k => args.find(arg => arg.startsWith('--' + k + '='))?.split('=')[1].split(',');
  const names = list('only'), groups = list('group'), widths = list('width') ?? ['360', '390'];
  assert(names?.every(name => rows.some(row => row.name === name)) ?? true);
  assert(groups?.every(group => rows.some(row => row.group === group)) ?? true);
  assert(widths.every(width => ['360', '390'].includes(width)));
  const selected = rows.filter(row => (!names || names.includes(row.name)) && (!groups || groups.includes(row.group)));
  assert(selected.length);
  return selected.flatMap(row => [...new Set(widths)].map(w => ({
    ...row, viewport: { width: Number(w), height: w === '360' ? 640 : 844 },
  })));
}

export function verifyBuild(args, actual) {
  const list = args.filter(x => x.startsWith('--build='));
  assert.equal(list.length, 1, 'Supply exactly one --build=<frozen-id>');
  assert(/^--build=[0-9a-f]{8}-[0-9a-f]{12}$/.test(list[0]));
  assert.equal(list[0].slice(8), actual.id, 'Unexpected product fingerprint');
  assert(/^[0-9a-f]{40}$/.test(actual.head) && actual.head.startsWith(actual.id.slice(0, 8)));
  assert.equal(actual.webNewerThanDist, false, 'Rebuild web before testing');
  assert.notEqual(actual.id, '5bb21ece-38b4485d0e51');
  return actual.id;
}

export function maskSensitive(s) {
  assert(!s.result.screenshots.length && !s.result.videos);
  const flags = s.result.privacy = { sensitive: true, screenshotsSuppressed: 0, video: false,
    tempDownloadDeleted: false, bufferCleared: false };
  s.shot = async () => { flags.screenshotsSuppressed++; };
  return () => {
    assert(flags.screenshotsSuppressed > 0);
    assert(flags.tempDownloadDeleted && flags.bufferCleared);
    assert.equal(s.result.screenshots.length, 0);
    assert(!s.result.videos);
  };
}

async function main() {
  const args = process.argv.slice(2);
  const selected = select(args);
  if (args.includes('--list')) {
    for (const row of selected) console.log([row.group, row.name, row.viewport.width].join(' '));
    return;
  }
  const build = harness.getBuildInfo();
  const pinned = verifyBuild(args, build);
  assert.equal(typeof harness.actionName, 'function', 'Missing A03 protocol classification');
  const smoke = args.includes('--smoke');
  await harness.withMobileLab({ smoke }, async lab => {
    assert.deepEqual(lab.build, build);
    assert(/^http:\/\/127\.0\.0\.1:\d+$/.test(lab.origin));
    for (const row of selected) {
      // Check before a fixture can run. Ledger reads repeat this validation.
      assertTemporaryDatabase(lab);
      assert.deepEqual(harness.getBuildInfo(), build, 'Build changed, stop the batch before the next scenario');
      const { group, kind, mode, name, viewport, controlled, sensitive } = row;
      try {
        const exercise = async s => {
          s.result.probe = { group, kind, mode, pinned, initialFixture: controlled,
            fault: !['single', 'multi'].includes(mode), sensitive: !!sensitive, simulatedOnly: true };
          const verifyPrivacy = sensitive ? maskSensitive(s) : null;
          s.save();
          await row.run(s);
          verifyPrivacy?.();
        };
        await harness.runScenario(lab, { task: 'B03', name: 'once-' + name + '-' + viewport.width,
          viewport, controlled, sensitive, video: false },
          mode === 'restart' ? (await import('./action-process.mjs')).withRestart(exercise) : exercise);
      } catch (error) {
        // Log only a source location, never Playwright's locator dump or URL.
        const source = error.stack?.match(/action-[a-z-]+\.mjs:\d+:\d+/)?.[0];
        console.error(name, viewport.width, error.name, source || 'scenario');
        process.exitCode = 1;
      }
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => { console.error(error.name, 'B03 batch did not finish'); process.exitCode = 1; });
}
