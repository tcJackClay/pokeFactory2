import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { demoSamples, HOUR } from './metrics-demo.mjs';
import { demonstrate, replay } from './metrics.mjs';

const execFileAsync = promisify(execFile);

// In-memory fixtures use the same keys as runScenario. No browser or data store.
function fixture({ scene = 'natural-390', suffix = '000001', status = 'ACTIVE' } = {}) {
  const hash = 'c'.repeat(64);
  const digest = createHash('sha256').update(hash.repeat(3)).digest('hex');
  const run = 'd'.repeat(12);
  return {
    task: 'A03', environment: { host: '127.0.0.1' }, controlled: scene === 'missing-trainer', smoke: false,
    run: scene + '-1797687456789-' + suffix, started: '2026-12-19T00:00:00.000Z', elapsed: 500,
    viewport: { width: 390, height: 844 }, guest: 'f'.repeat(12), status: 'passed',
    build: { id: 'cccccccc-' + digest.slice(0, 12), head: 'c'.repeat(40),
      webHash: hash, codeHash: hash, distHash: hash, webNewerThanDist: false },
    steps: [{ action: 'embark', at: 30 }, { action: 'confirm-move', at: 61 }, { action: 'settle-battle', at: 90 }],
    api: [
      { action: 'auth/guest', method: 'POST', at: 10, status: 200 },
      { action: 'runs/current', method: 'GET', at: 20, status: 200 },
      { action: 'runs/start', method: 'POST', at: 40, status: 200 },
      { action: 'runs/sync-route-step', method: 'POST', at: 100, status: 200 },
    ],
    embark: { run, status: 'ACTIVE' },
    battles: [{ label: 'opening', actions: [{ submitted: 60, resolved: 80, ended: true }], synced: { run, status } }],
    resourceErrors: {}, errors: [], screenshots: [],
  };
}

const local = (...records) => replay(records).groups[0];
const details = record => local(record).visits[0].inputs[0];
const demo = (...samples) => demonstrate(samples).comparisons[0].groups[0];

test('first instruction requires a confirmed action and completion requires a successful sync', () => {
  const r = fixture();
  r.steps[1].action = 'preview-move';
  const preview = local(r);
  assert.equal(preview.metrics.command.numerator, 0);
  assert.equal(preview.metrics.complete.denominator, 0);
  assert.equal(preview.visits[0].issues.outOfOrder, 1);
  r.steps[1].action = 'confirm-move';
  r.api.at(-1).status = 503;
  const failed = local(r);
  assert.equal(failed.metrics.command.numerator, 1);
  assert.equal(failed.metrics.complete.numerator, 0);
  assert.equal(failed.metrics.settle.numerator, 0);
  assert.equal(failed.metrics.restart.numerator, null);
  assert.equal(failed.metrics.complete.reason, 'short_window');
});

test('later successful old-profile read retains both the error and the recovery', () => {
  const r = fixture();
  const profile = { method: 'GET', action: 'profile' };
  r.api[0] = { ...profile, status: 503, at: 5 };
  r.api.push({ ...profile, status: 200, at: 10 }, { ...profile, status: 200, at: 120 },
    { ...r.api[1], at: 130 });
  r.recovered = r.embark;
  const visit = local(r).visits[0];
  assert.deepEqual(visit.seen, { enter: 0, read: 20, start: 40, command: 60, complete: 100, restore: 130 });
  assert.equal(visit.issues.duplicates, 1);
  assert.deepEqual(visit.inputs[0].faults, [{ kind: 'api', step: 'load', at: 5, status: 503, recovered: true }]);
});

test('a failing read cannot lead to an inferred departure or an inferred exit', () => {
  const r = fixture();
  r.api[1].status = 500;
  r.status = 'failed';
  const g = local(r);
  assert.equal(g.metrics.read.numerator, 0);
  assert.equal(g.metrics.start.numerator, 0);
  assert.equal(g.metrics.defeatExit.reason, 'not_recorded');
  assert.equal(details(r).end, 'technical_failure');
  r.api[1].status = 200;
  assert.equal(details(r).end, 'unknown');
  r.errors = [{ type: 'crash', at: 300 }];
  assert.equal(details(r).end, 'technical_failure');
});

test('duplicate files are idempotent, contradictory copies fail and new guests count separately', () => {
  const a = fixture();
  const b = fixture({ suffix: '000002' });
  assert.equal(replay([a, structuredClone(a)]).duplicateInputs, 1);
  assert.equal(local(a, a, b).sampleSize, 1);
  assert.equal(local(a, a, b).metrics.start.numerator, 1);
  assert.throws(() => replay([a, { ...a, elapsed: 400 }]), /CONFLICTING_INPUT/);
  b.guest = 'b'.repeat(12);
  assert.equal(local(a, b).visits[0].issues.identityConflict, 1);
  assert.equal(local(a, b).metrics.start.numerator, 0);
  b.embark.run = b.battles[0].synced.run = 'e'.repeat(12);
  assert.equal(local(a, b).metrics.start.numerator, 2);
  delete a.guest;
  delete b.guest;
  assert.equal(local(a, b).sampleSize, 2);
});

test('a terminal state counts once, ACTIVE is not a settlement, mismatched sessions are rejected', () => {
  const r = fixture();
  assert.equal(local(r).metrics.settle.numerator, 0);
  r.battles[0].synced = { run: 'b'.repeat(12), status: 'DEFEAT' };
  const wrong = local(r).visits[0];
  assert.equal(wrong.outcome, null);
  assert.equal(wrong.issues.wrongRun, 2);
  r.battles[0].synced.run = r.embark.run;
  r.failure = { type: 'NaturalRetry' };
  r.status = 'failed';
  assert.equal(details(r).end, 'natural_defeat');
  assert.equal(details(r).script, 'failed');
  const rival = structuredClone(r.battles[0]);
  rival.label = 'rival';
  rival.synced.status = 'VICTORY';
  r.battles.push(rival);
  const g = local(r);
  assert.equal(g.metrics.settle.numerator, 1);
  assert.equal(g.visits[0].outcome, 'DEFEAT');
  assert.equal(g.visits[0].issues.conflictingOutcome, 1);
  assert.equal(g.visits[0].issues.repeatedSettlement, 1);
});

test('a gatekeeper defeat settles the same run without adding a second opening battle', () => {
  const r = fixture();
  r.battles.push({ label: 'rival', actions: [{ submitted: 160, resolved: 180, ended: true }],
    synced: { run: r.embark.run, status: 'DEFEAT' } });
  r.steps.push({ action: 'settle-battle', at: 200 });
  r.api.push({ ...r.api.at(-1), at: 230 });
  const v = local(r).visits[0];
  assert.equal(v.seen.complete, 100);
  assert.equal(v.seen.settle, 230);
  assert.equal(v.issues.duplicates, 0);
});

test('controlled resource diagnosis depends on observed checkpoint and failures, not a fixed count', () => {
  const r = fixture({ scene: 'missing-trainer' });
  r.battles = [];
  r.viewport = { width: 430, height: 932 };
  r.screenshots = [{ at: 23, file: '08-trainer-fallback.png' }];
  r.blockedLocalImages = ['trainers/one.png', 'trainers/two.png'];
  r.resourceErrors = { 'image-failed': 7, 'cdn-image-404': 2 };
  assert.equal(replay([r, fixture()]).groups.length, 2);
  const d = details(r);
  assert.equal(d.resources.total, 9);
  assert.equal(d.resources.imageFailed, 7);
  assert.deepEqual(d.viewport, [430, 932]);
  assert.deepEqual(d.probe, { kind: 'trainer-image', step: 'prep-fallback', checkpointAt: 23,
    blockedAssets: 2, confirmed: true, continued: true });
  r.api[2].status = 500;
  assert.equal(details(r).probe.continued, false);
  delete r.resourceErrors['image-failed'];
  assert.equal(details(r).probe.confirmed, false);
  r.screenshots = [];
  assert.equal(details(r).probe.checkpointAt, null);
});

test('only fixed diagnostic fields are published, including API and browser errors', () => {
  const r = fixture();
  const marker = 'UNSAFE_TEST_VALUE';
  r.raw = { profile: marker, authToken: marker };
  r.build.version = marker;
  r.resourceErrors[marker] = 4;
  r.failure = { type: marker, reason: marker };
  r.steps.push({ action: marker, at: 240 });
  r.api.push({ action: marker, method: marker, status: 404, at: 245 });
  r.errors.push({ type: 'pageerror', name: marker, at: 250 }, { type: marker, at: 260 });
  const output = JSON.stringify(replay([r]));
  for (const val of [marker, r.run, r.guest, r.embark.run, 'authToken', 'profile']) {
    assert.equal(output.includes(val), false);
  }
  assert.equal(details(r).faults.length, 3);
  r.guest = marker;
  assert.throws(() => replay([r]), /^Error: INVALID_RECORD$/);
});

test('reject unsafe selectors, invalid builds, smoke and incomplete logs without echoing data', async () => {
  const r = fixture();
  assert.throws(() => replay([]), /NO_INPUT/);
  for (const overrides of [{ status: 'running' }, { smoke: true }, { task: 'B01' },
    { environment: { host: 'external' } }, { build: { ...r.build, distHash: 'd'.repeat(64) } },
    { api: [{ at: -1 }] }, { run: '../outside' }, { controlled: true }]) {
    assert.throws(() => replay([{ ...r, ...overrides }]));
  }
  const scriptPath = fileURLToPath(new URL('./metrics.mjs', import.meta.url));
  const cleanEnv = { ...process.env, NODE_OPTIONS: '', NODE_NO_WARNINGS: '1' };
  const results = await Promise.all(
    [['--build=../../UNSAFE_TEST_VALUE'], ['--demo', '--run=UNSAFE_TEST_VALUE'],
      ['--build=' + r.build.id, '--run=..'], ['--build=12345678-000000000000']].map((args) =>
      execFileAsync(process.execPath, [scriptPath, ...args], {
        encoding: 'utf8',
        windowsHide: true,
        timeout: 15_000,
        env: cleanEnv,
      }).then(
        (ok) => ({ status: 0, stdout: ok.stdout, stderr: ok.stderr }),
        (err) => ({ status: err.code ?? 1, stdout: err.stdout ?? '', stderr: err.stderr ?? '' })
      )
    )
  );
  for (const result of results) {
    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    const lastLine = result.stderr.trim().split(/\r?\n/).filter(Boolean).at(-1) ?? '';
    assert.match(lastLine, /^(BAD_SELECTION|UNREADABLE_INPUT)$/);
  }
});

test('synthetic comparison is explicit, separates unrelated channels and shows the arithmetic', () => {
  const output = demonstrate();
  assert.equal(output.mode, 'synthetic_demo_only');
  assert.match(output.notice, /演示数据/);
  const normal = output.comparisons.find(c => c.difficulty === 'AVERAGE');
  assert.deepEqual(normal.groups.map(g => g.sampleSize), [4, 4]);
  assert.deepEqual(normal.groups.map(g => Object.keys(normal.changes).map(key =>
    [g.metrics[key].numerator, g.metrics[key].denominator])), [
    [[2, 3], [1, 4], [1, 2], [1, 2]], [[3, 4], [2, 4], [2, 3], [1, 2]],
  ]);
  assert.deepEqual(Object.values(normal.changes).map(x => x.percentagePoints), [8.33, 25, 16.67, 0]);
  const easy = output.comparisons.find(c => c.difficulty === 'EASY');
  assert.equal(easy.changes.complete.reason, 'empty_denominator');
  assert.equal(easy.changes.dayTwo.reason, 'short_window');
  assert.equal(easy.changes.dayTwo.percentagePoints, null);
  const mismatched = output.comparisons.filter(c => c.difficulty === 'BRUTAL');
  assert.equal(mismatched.length, 2);
  for (const c of mismatched) assert.equal(c.changes.restart.reason, 'unpaired_group');
});

test('the first 24 hours exclude the boundary, day two requires another session before 48 hours', () => {
  const [a, b] = demoSamples();
  const day = 24 * HOUR;
  a.events = [{ kind: 'enter', at: 0 }, { kind: 'read', at: 2 },
    { kind: 'start', run: 'first', at: day }, { kind: 'read', at: day + 1 }];
  b.started = day;
  b.events = [{ kind: 'read', at: 0 }];
  assert.equal(demo(a).metrics.start.numerator, 0);
  assert.equal(demo(a).metrics.dayTwo.numerator, 0);
  assert.equal(demo(a, b).metrics.dayTwo.numerator, 1);
  assert.equal(demo(a, { ...b, session: a.session }).metrics.dayTwo.numerator, 0);
  assert.equal(demo(a, { ...b, started: 2 * day }).metrics.dayTwo.numerator, 0);
  assert.equal(demo(a, { ...b, started: 2 * day - 1 }).metrics.dayTwo.numerator, 1);
  assert.equal(demo({ ...a, elapsed: day }).metrics.dayTwo.reason, 'short_window');
  assert.equal(demo({ ...a, elapsed: day }).metrics.start.reason, null);
});

test('first confirmation wins despite reordering, duplicate retries and partial evidence', () => {
  const [a] = demoSamples();
  const first = a.events.find(e => e.kind === 'start').run;
  a.events.push({ kind: 'command', at: 1, run: first }, { kind: 'start', at: 240, run: first },
    { kind: 'start', at: 250, run: 'another' }, { kind: 'settle', at: 510, run: first, outcome: 'DEFEAT' });
  a.events.reverse();
  const g = demo(a);
  assert.equal(g.metrics.restart.numerator, 1);
  assert.equal(g.visits[0].seen.start, 200);
  assert.equal(g.visits[0].seen.command, 300);
  assert.equal(g.visits[0].issues.duplicates, 2);
  assert.equal(g.visits[0].issues.outOfOrder, 1);
  assert.equal(g.visits[0].issues.wrongRun, 1);
  assert.equal(g.visits[0].issues.repeatedSettlement, 1);
});

test('recruitment is optional, same-run recovery is not a restart, only explicit exit counts', () => {
  const [a] = demoSamples();
  const first = a.events.find(e => e.kind === 'start').run;
  a.events = a.events.filter(e => e.kind !== 'recruit');
  a.events.push({ kind: 'recruit', run: first, at: 880 }, { kind: 'exit', run: first, at: 900 });
  const restarted = demo(a);
  assert.equal(restarted.metrics.recruit.denominator, 1);
  assert.equal(restarted.metrics.recruit.numerator, 0);
  assert.equal(restarted.metrics.restart.numerator, 1);
  assert.equal(restarted.metrics.defeatExit.numerator, 0);
  a.events = a.events.filter(e => e.at < 700);
  a.events.push({ kind: 'restore', run: first, at: 800 }, { kind: 'start', run: first, at: 890 });
  const recovered = demo(a);
  assert.equal(recovered.metrics.restart.numerator, 0);
  assert.equal(recovered.metrics.defeatExit.numerator, 0);
  a.events.push({ kind: 'exit', run: first, at: 920 });
  assert.equal(demo(a).metrics.defeatExit.numerator, 1);
});

test('a repeated guest creation signals identity risk and stops cross-profile linkage', () => {
  const r = fixture();
  r.api.push({ ...r.api[0], at: 24 }, { ...r.api[1], at: 28 });
  const visit = local(r).visits[0];
  assert.equal(visit.inputs[0].identityWarning, true);
  assert.equal(visit.inputs[0].guestCreations, 2);
  assert.deepEqual(visit.seen, { enter: 0, read: 20 });
});

test('demo cannot mix in local samples or publish unrelated record content', () => {
  const [a] = demoSamples();
  assert.throws(() => demonstrate([{ ...a, source: 'natural' }]), /INVALID_RECORD/);
  const result = demonstrate([{ ...a, details: { text: 'UNSAFE_TEST_VALUE' } }]);
  assert.equal(JSON.stringify(result).includes('UNSAFE_TEST_VALUE'), false);
});

test('a return after an update stays in the original cohort, even out of order or duplicated', () => {
  const [first, second] = demoSamples();
  const update = { ...second, version: 'demo-next' };
  const expected = demonstrate([first, update]);
  const [cohort] = expected.comparisons;
  assert.equal(cohort.groups.length, 1);
  const [group] = cohort.groups;
  assert.equal(group.version, 'demo-base');
  assert.equal(group.sampleSize, 1);
  assert.deepEqual(group.metrics.dayTwo, { numerator: 1, denominator: 1, incomplete: 0, rate: 1, reason: null });
  assert.deepEqual(demonstrate([update, first]), expected);
  assert.deepEqual(demonstrate([structuredClone(update), first, update, structuredClone(first)]), expected);
  assert.equal(update.version, 'demo-next');
});

test('an earlier first visit on the newer version also owns a restart after rollback', () => {
  const [initial, later] = demoSamples();
  const first = { ...initial, version: 'demo-next', events: initial.events.filter(e => e.at < 700) };
  const restart = { ...later, session: 'rollback', started: HOUR,
    events: [...later.events, { kind: 'start', at: 150, run: 'new-run' }] };
  const [cohort] = demonstrate([later, restart, first]).comparisons;
  assert.equal(cohort.groups.length, 1);
  const [group] = cohort.groups;
  assert.equal(group.version, 'demo-next');
  assert.equal(group.metrics.restart.rate, 1);
  assert.equal(group.metrics.dayTwo.rate, 1);
  assert.equal(group.visits[0].seen.restart, HOUR + 150);
});

test('first versions are isolated by channel and difficulty, preserving genuinely new visitors', () => {
  const [first, later] = demoSamples();
  const update = { ...later, version: 'demo-next' };
  const extra = { ...update, visitor: 'separate', elapsed: 48 * HOUR };
  const records = [first, update, extra, { ...update, channel: 'demo-alt' }, { ...update, difficulty: 'EASY' }];
  const groups = demonstrate(records.toReversed()).comparisons;
  assert.equal(groups.length, 3);
  const normal = groups.find(c => c.channel === 'demo-main' && c.difficulty === 'AVERAGE');
  assert.deepEqual(normal.groups.map(g => [g.version, g.sampleSize, g.metrics.dayTwo.numerator]),
    [['demo-base', 1, 1], ['demo-next', 1, 0]]);
  for (const other of groups.filter(c => c !== normal)) {
    assert.equal(other.groups.length, 1);
    assert.equal(other.groups[0].version, 'demo-next');
    assert.equal(other.groups[0].sampleSize, 1);
  }
});

test('conflicting versions at the same first entry cannot be decided by input order', () => {
  const [first] = demoSamples();
  const conflict = { ...first, session: 'simultaneous', version: 'demo-next' };
  for (const input of [[first, conflict], [conflict, first]]) {
    assert.throws(() => demonstrate(input), /AMBIGUOUS_FIRST_VERSION/);
  }
});

test('a full comparison is reproducible after reordering and rejects a contradictory session copy', () => {
  const samples = demoSamples();
  const [first, later] = samples;
  later.version = 'demo-next';
  const result = demonstrate(samples);
  assert.deepEqual(demonstrate(samples.toReversed()), result);
  assert.deepEqual(demonstrate([...samples, ...structuredClone(samples)]), result);
  assert.throws(() => demonstrate([first, later, { ...later, events: [] }]), /CONFLICTING_INPUT/);
});

// New-protocol evidence is generated independently of the observer. Preserve
// historical fixtures above so their original denominators remain tested.
function modern() {
  const r = fixture();
  r.apiObservation = { lastTab: 1, unknown: 0 };
  r.apiRequests = r.api.map((a, i) => ({
    id: i + 1, tab: 1, classified: true, method: a.method, action: a.action,
    at: a.at - 1, protocol: i >= 2 ? 'once' : 'legacy',
  }));
  r.api = r.api.map((a, i) => ({ ...r.apiRequests[i], ...a, ...(i >= 2 ? { receipt: 'APPLIED' } : {}) }));
  return r;
}

function append(r, action, protocol, at, tab = 1) {
  const row = { id: r.apiRequests.length + 1, method: 'POST', tab, action, at, protocol, classified: true };
  r.apiRequests.push(row);
  r.api.push({ ...row, status: 200, at: at + 1, ...(protocol === 'once' ? { receipt: 'APPLIED' } : {}) });
  r.apiObservation.lastTab = Math.max(r.apiObservation.lastTab, tab);
}

test('new A03 metrics require the original receipt, even if a later lookup and separate input succeed', () => {
  const r = modern();
  assert.equal(local(r).metrics.complete.numerator, 1);
  delete r.api.at(-1).receipt;
  assert.equal(local(r).metrics.complete.numerator, 0);
  assert.equal(details(r).faults[0].status, 200);
  r.api.pop();
  r.apiRequests.at(-1).failedAt = 100;
  append(r, 'profile/action-check', 'check', 120);
  append(r, 'runs/sync-route-step', 'once', 150, 2);
  r.steps.push({ action: 'settle-battle', at: 185 });
  append(r, 'runs/sync-route-step', 'once', 190);
  assert.equal(local(r).metrics.complete.numerator, 0);
  assert.deepEqual(details(r).faults, [{ kind: 'api', step: 'sync', at: 100, status: null, recovered: false }]);
});

test('a 409 is not a fresh success and a delayed answer from a peer is not the player response', () => {
  const r = modern();
  delete r.api.at(-1).receipt;
  r.api.at(-1).status = 409;
  append(r, 'runs/sync-route-step', 'once', 115);
  assert.equal(local(r).metrics.complete.numerator, 0);
  assert.equal(details(r).faults[0].recovered, false);
  const peer = modern();
  peer.api.at(-1).tab = peer.apiRequests.at(-1).tab = peer.apiObservation.lastTab = 2;
  assert.equal(local(peer).metrics.complete.numerator, 0);
});

test('mixed protocol, old aliases, unknown writes and forged approvals fail offline replay', () => {
  const broken = modern();
  delete broken.api[0].protocol;
  assert.throws(() => replay([broken]), /MIXED_PROTOCOL/);
  const old = modern();
  old.api[2].protocol = old.apiRequests[2].protocol = 'legacy';
  assert.throws(() => replay([old]), /INVALID_PROTOCOL/);
  const forged = modern();
  forged.api.at(-1).status = 409;
  assert.throws(() => replay([forged]), /INVALID_RECEIPT/);
  const unclassified = modern();
  unclassified.apiObservation.unknown = 1;
  assert.throws(() => replay([unclassified]), /UNCLASSIFIED_API/);
  const missing = fixture();
  missing.api[0].protocol = 'legacy';
  assert.throws(() => replay([missing]), /MIXED_PROTOCOL/);
});
