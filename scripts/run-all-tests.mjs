// Single entry for every test file: node --import tsx --test <files>.
// Runs the main suite, scripts/*.test.ts and scripts/mobile/*.test.mjs in one process tree.
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const pick = (dir, re) =>
  readdirSync(path.join(root, dir))
    .filter((f) => re.test(f))
    .sort()
    .map((f) => path.join(dir, f));

const files = [
  'scripts/test-suite.ts',
  ...pick('scripts', /\.test\.ts$/),
  ...pick('scripts/mobile', /\.test\.mjs$/),
];

const res = spawnSync(process.execPath, ['--import', 'tsx', '--test', '--test-concurrency=1', ...files], {
  cwd: root,
  stdio: 'inherit',
});
if ((res.status ?? 1) !== 0) {
  process.exit(res.status ?? 1);
}

const auditRes = spawnSync(process.execPath, ['--import', 'tsx', 'scripts/battle-audit/cli.ts'], {
  cwd: root,
  stdio: 'inherit',
});
process.exit(auditRes.status ?? 1);
