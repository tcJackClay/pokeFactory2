// Offline only. No browser, server, credentials, or application database.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { isObservedAction } from './observation.mjs';
import { demoSamples, HOUR } from './metrics-demo.mjs';

const DAY = 24 * HOUR;
const ROOT = fs.realpathSync(fileURLToPath(new URL('../../', import.meta.url)));
const BUILD = /^[a-f0-9]{8}-[a-f0-9]{12}$/;
const SCENE = /^(natural-(?:360|390)|missing-trainer)-\d{13}-[a-f0-9]{6}$/;
const TAG = /^[a-f0-9]{12}$/;
const isCount = n => Number.isSafeInteger(n) && n >= 0;
const isObject = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const valid = (re, value) => typeof value === 'string' && re.test(value);
const success = a => a.status >= 200 && a.status < 300 &&
  (a.protocol !== 'once' || (a.receipt === 'APPLIED' && a.status === 200)) && a.protocol !== 'check';

class ReplayError extends Error {}
function check(ok, code = 'INVALID_RECORD') {
  if (!ok) throw new ReplayError(code);
}

function checkedPath(dir, name, file = false) {
  const target = path.join(dir, name);
  const stat = fs.lstatSync(target);
  check((file ? stat.isFile() : stat.isDirectory()) && fs.realpathSync(target) === target, 'UNSAFE_INPUT');
  return target;
}

function load(build, selection) {
  check(valid(BUILD, build) && selection.every(s => valid(SCENE, s)), 'BAD_SELECTION');
  let dir = ROOT;
  for (const part of ['docs', 'tasks', 'mobile-A03', 'evidence', build]) dir = checkedPath(dir, part);
  const names = selection.length ? selection : fs.readdirSync(dir);
  return names.sort().map(name => {
    check(valid(SCENE, name), 'BAD_SELECTION');
    const file = checkedPath(checkedPath(dir, name), 'result.json', true);
    const record = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
    check(record?.run === name && record.build?.id === build, 'INPUT_MISMATCH');
    return record;
  });
}

// Historical A03 files had only a response list. A new file must carry
// its entire request ledger, including attempts that never got a reply.
function validateProtocols(r) {
  if (r.apiRequests === undefined && r.apiObservation === undefined) {
    check(r.api.every(row => row.protocol === undefined && row.receipt === undefined &&
      row.action !== 'profile/action-check'), 'MIXED_PROTOCOL');
    return;
  }
  check(Array.isArray(r.apiRequests) && r.apiObservation?.unknown === 0, 'UNCLASSIFIED_API');
  for (const [index, req] of r.apiRequests.entries()) {
    check(req?.id === index + 1 && isCount(req.at) && isCount(req.tab) && req.tab > 0 &&
      req.classified === true && isObservedAction(req), 'INVALID_PROTOCOL');
    check(req.failedAt == null || (isCount(req.failedAt) && req.failedAt >= req.at));
  }
  const received = new Set();
  for (const reply of r.api) {
    const req = r.apiRequests[reply.id - 1];
    check(req && req.at <= reply.at && !received.has(req.id) && reply.classified === true &&
      ['id', 'tab', 'method', 'action', 'protocol'].every(k => reply[k] === req[k]), 'MIXED_PROTOCOL');
    check(reply.receipt === undefined || (reply.protocol === 'once' &&
      reply.status === 200 && reply.receipt === 'APPLIED'), 'INVALID_RECEIPT');
    received.add(req.id);
  }
}

// A03's input id covers the actual build, including uncommitted product changes.
function validate(r) {
  check(r?.task === 'A03' && r.smoke === false && r.environment?.host === '127.0.0.1');
  check(valid(SCENE, r.run) && r.controlled === r.run.startsWith('missing-trainer-'));
  check(['passed', 'failed'].includes(r.status) && isCount(r.elapsed));
  check(typeof r.started === 'string' && isCount(Date.parse(r.started)) && new Date(r.started).toISOString() === r.started);
  check([r.viewport?.width, r.viewport?.height].every(n => isCount(n) && n > 0));
  const b = r.build;
  check(valid(BUILD, b?.id) && valid(/^[a-f0-9]{40}$/, b.head) && b.webNewerThanDist === false);
  const hashes = [b.webHash, b.codeHash, b.distHash];
  check(hashes.every(h => valid(/^[a-f0-9]{64}$/, h)));
  const digest = createHash('sha256').update(hashes.join('')).digest('hex');
  check(b.id === b.head.slice(0, 8) + '-' + digest.slice(0, 12), 'BUILD_MISMATCH');
  check(r.guest == null || valid(TAG, r.guest));
  for (const list of [r.api, r.steps, r.screenshots, r.errors]) {
    check(Array.isArray(list) && list.every(e => isCount(e?.at)));
  }
  check(r.api.every(a => typeof a.action === 'string' && typeof a.method === 'string'
    && isCount(a.status) && a.status >= 100 && a.status <= 599));
  validateProtocols(r);
  check(r.steps.every(s => typeof s.action === 'string'));
  check(r.screenshots.every(s => typeof s.file === 'string' && s.at <= r.elapsed));
  check(isObject(r.resourceErrors) && Object.values(r.resourceErrors).every(isCount));
  check(r.blockedLocalImages == null || (Array.isArray(r.blockedLocalImages)
    && r.blockedLocalImages.every(value => typeof value === 'string' && value.length)));
  check(r.battles === undefined || Array.isArray(r.battles));
  for (const battle of r.battles ?? []) {
    check(['opening', 'rival'].includes(battle?.label) && Array.isArray(battle.actions));
    check(battle.actions.every(a => isCount(a?.submitted) && isCount(a.resolved) && a.resolved >= a.submitted
      && typeof a.ended === 'boolean'));
  }
  for (const state of [r.embark, r.recovered, ...(r.battles ?? []).map(b => b.synced)]) {
    if (state != null) check(valid(TAG, state.run) && ['ACTIVE', 'DEFEAT', 'VICTORY'].includes(state.status));
  }
}

const apiSteps = new Map([
  ['auth/guest', 'load'], ['profile', 'load'], ['runs/current', 'load'],
  ['profile/claim-starter', 'adopt'], ['runs/start', 'embark'], ['runs/enter-node', 'enter-route'],
  ['runs/sync-route-step', 'sync'], ['runs/complete-node', 'leave'],
]);
const safeSteps = new Set(['claim', 'reveal', 'adopt', 'embark', 'preview-route', 'enter-route',
  'meet-trainer', 'explore', 'preview-move', 'confirm-move', 'settle-battle', 'leave']);

function diagnose(r, steps, api, events, guestCreations) {
  const faults = [];
  for (const [i, a] of api.entries()) {
    if (a.status < 400) continue;
    const recovered = (!a.protocol || a.method === 'GET') &&
      api.slice(i + 1).some(b => b.method === a.method && b.action === a.action && b.tab === a.tab && success(b));
    faults.push({ kind: 'api', step: apiSteps.get(a.action) ?? 'other', at: a.at, status: a.status, recovered });
  }
  for (const req of r.apiRequests ?? []) {
    const reply = api.find(row => row.id === req.id);
    if (reply?.status >= 400) continue;
    if (reply && req.failedAt == null && (req.protocol !== 'once' || success(reply))) continue;
    faults.push({ kind: 'api', step: apiSteps.get(req.action) ?? 'other', at: req.failedAt ?? req.at,
      status: reply?.status ?? null, recovered: false });
  }
  for (const e of r.errors) {
    const action = steps.findLast(s => s.at <= e.at)?.action;
    const kind = ['pageerror', 'crash', 'console-error'].includes(e.type) ? e.type : 'unknown';
    faults.push({ kind, at: e.at, step: safeSteps.has(action) ? action : 'other' });
  }
  const counts = r.resourceErrors;
  const resources = {
    total: Object.values(counts).reduce((sum, n) => sum + n, 0),
    imageFailed: counts['image-failed'] ?? 0, cdnImage404: counts['cdn-image-404'] ?? 0,
    mediaFailed: counts['media-failed'] ?? 0, cdnMedia404: counts['cdn-media-404'] ?? 0,
  };
  faults.sort((a, b) => a.at - b.at);
  const result = {
    script: r.status, viewport: [r.viewport.width, r.viewport.height], faults, resources,
    guestCreations, identityWarning: guestCreations > 1,
  };
  if (r.controlled) {
    // Resource failures are totals. The screenshot dates the checkpoint, never an individual request.
    const shot = r.screenshots.find(s => valid(/^\d+-trainer-fallback\.png$/, s.file));
    const blockedAssets = new Set(r.blockedLocalImages).size;
    const confirmed = Boolean(shot && blockedAssets && resources.imageFailed);
    const start = events.find(e => e.kind === 'start' && e.at <= r.elapsed);
    const continued = !!shot && !!start && start.at >= shot.at && events.some(e => e.kind === 'read' && e.at <= start.at);
    result.probe = {
      kind: 'trainer-image', step: shot ? 'prep-fallback' : 'unknown', checkpointAt: shot?.at ?? null,
      blockedAssets, confirmed, continued,
    };
  }
  const defeat = events.some(e => e.kind === 'settle' && e.run === r.embark?.run && e.outcome === 'DEFEAT');
  const failure = faults.some(f => f.kind === 'crash' || f.kind === 'pageerror' || (f.kind === 'api' && !f.recovered));
  if (r.status === 'passed') result.end = 'script_end';
  else if (r.failure?.type === 'NaturalRetry' && defeat) result.end = 'natural_defeat';
  else if (failure) result.end = 'technical_failure';
  else result.end = 'unknown';
  return result;
}

function extract(r, input) {
  const byTime = (a, b) => a.at - b.at;
  const steps = r.steps.toSorted(byTime);
  const api = r.api.toSorted(byTime);
  const events = [{ kind: 'enter', at: 0 }];
  const primary = api.find(a => a.action === 'auth/guest' || a.action === 'profile')?.tab;
  const afterTap = (tap, request, after) => {
    const step = steps.find(s => s.action === tap && s.at >= after);
    if (!step) return;
    if (r.apiRequests) {
      // Attribute only the first associated request. A later independent
      // action or an action-check cannot supply this tap's missing receipt.
      const boundary = steps.find(next => next.action === tap && next.at > step.at)?.at ?? Infinity;
      const sent = r.apiRequests.find(a => a.method === 'POST' && a.tab === primary && a.action === request &&
        a.at >= step.at && a.at < boundary);
      if (!sent || sent.failedAt != null) return;
      return api.find(a => a.id === sent.id && a.at < boundary && success(a));
    }
    return api.find(a => a.method === 'POST' && a.action === request && success(a) && a.at >= step.at);
  };
  let authenticated = false;
  for (const a of api) {
    if (a.tab !== primary || r.apiRequests?.[a.id - 1]?.failedAt != null) continue;
    if ((a.method === 'POST' && a.action === 'auth/guest') || (a.method === 'GET' && a.action === 'profile')) {
      authenticated = success(a);
    } else if (authenticated && a.method === 'GET' && a.action === 'runs/current' && success(a)) {
      events.push({ kind: 'read', at: a.at });
      authenticated = false;
    }
  }

  // A second successful guest creation makes subsequent identity linkage ambiguous.
  const creations = api.filter(a => a.method === 'POST' && a.action === 'auth/guest' && success(a));
  const start = afterTap('embark', 'runs/start', 0);
  if (start && r.embark?.status === 'ACTIVE') {
    events.push({ kind: 'start', at: start.at, run: r.embark.run });
  }
  for (const battle of r.battles ?? []) {
    const first = battle.actions[0];
    const last = battle.actions.at(-1);
    const opening = battle.label === 'opening';
    if (opening && first && steps.some(s => s.action === 'confirm-move' && s.at >= first.submitted && s.at <= first.resolved)) {
      events.push({ kind: 'command', at: first.submitted, run: r.embark?.run });
    }
    if (!last?.ended || !battle.synced) continue;
    const sync = afterTap('settle-battle', 'runs/sync-route-step', last.resolved);
    if (!sync) continue;
    const { run, status } = battle.synced;
    if (opening) events.push({ kind: 'complete', at: sync.at, run });
    if (status !== 'ACTIVE') events.push({ kind: 'settle', at: sync.at, run, outcome: status });
  }
  if (r.recovered && start) {
    const reload = api.findLast(a => a.tab === primary && r.apiRequests?.[a.id - 1]?.failedAt == null && a.method === 'GET' && a.action === 'runs/current' && success(a) && a.at >= start.at);
    if (reload) events.push({ kind: 'restore', at: reload.at, run: r.recovered.run });
  }
  const linked = creations.length < 2 ? events : events.filter(e => e.kind === 'enter' || e.at < creations[1].at);
  return {
    source: r.controlled ? 'controlled' : 'natural', version: r.build.id, difficulty: 'unknown', channel: 'local',
    visitor: r.guest ?? r.run, session: r.run, started: Date.parse(r.started), elapsed: r.elapsed,
    events: linked, details: { input, ...diagnose(r, steps, api, linked, creations.length) },
  };
}

// Event timestamps are relative to the first entry, including later sessions.
function visit(sessions, conflicts) {
  const first = sessions[0];
  const offset = s => s.started - first.started;
  const elapsed = Math.max(...sessions.map(s => offset(s) + s.elapsed));
  const stream = sessions.flatMap(s => s.events.map(e => ({
    ...e, at: offset(s) + e.at, newSession: s.session !== first.session && offset(s) >= DAY,
    observed: isCount(e.at) && e.at <= s.elapsed,
  }))).sort((a, b) => a.at - b.at);
  const seen = {};
  const issues = { duplicates: 0, outOfOrder: 0, outsideWindow: 0, wrongRun: 0, identityConflict: 0,
    repeatedSettlement: 0, conflictingOutcome: 0 };
  const accept = (kind, at) => {
    if (Object.hasOwn(seen, kind)) issues.duplicates++;
    else seen[kind] = at;
  };
  const conflictingRuns = new Set();
  let run, outcome;
  for (const { kind, at, run: id, newSession, observed, outcome: state } of stream) {
    if (!observed || at >= 2 * DAY) { issues.outsideWindow++; continue; }
    if (at >= DAY) {
      if (kind === 'read' && newSession && seen.enter != null) accept('dayTwo', at);
      else if (kind !== 'enter') issues.outsideWindow++;
      continue;
    }
    if (kind === 'enter') { accept('enter', at); continue; }
    if (seen.enter == null) { issues.outOfOrder++; continue; }
    if (kind === 'read') { accept('read', at); continue; }
    if (id && conflicts.has(id)) { conflictingRuns.add(id); continue; }
    if (kind === 'start' && seen.read != null && id) {
      if (!run || id === run) {
        run = id;
        accept('start', at);
      } else if (seen.settle != null) accept('restart', at);
      else issues.wrongRun++;
      continue;
    }
    if (!run) { issues.outOfOrder++; continue; }
    if (run !== id) { issues.wrongRun++; continue; }
    if (kind === 'settle') {
      if (outcome) {
        issues.repeatedSettlement++;
        if (outcome !== state) issues.conflictingOutcome++;
      } else outcome = state;
      accept('settle', at);
    } else if (kind === 'restore') accept('restore', at);
    else if (kind === 'command' && !outcome) accept('command', at);
    else if (kind === 'complete' && !outcome && seen.command != null) accept('complete', at);
    else if (kind === 'recruit' && outcome && seen.restart == null) accept('recruit', at);
    else if (kind === 'exit' && outcome === 'DEFEAT' && seen.restart == null) accept('defeatExit', at);
    else issues.outOfOrder++;
  }
  issues.identityConflict = conflictingRuns.size;
  const inputs = sessions.flatMap(s => s.source === 'demo' ? [] : s.details);
  return { elapsed, seen, outcome: outcome ?? null, issues, inputs };
}

function fraction(visits, key, eligible, measured = true) {
  const windowMs = key === 'dayTwo' ? DAY * 2 : DAY;
  const base = visits.filter(eligible);
  const denominator = base.length;
  const numerator = measured ? base.filter(v => v.seen[key] != null).length : null;
  const incomplete = base.filter(v => v.elapsed < windowMs).length;
  const reason = !measured ? 'not_recorded' : !denominator ? 'empty_denominator' : incomplete ? 'short_window' : null;
  return { numerator, denominator, incomplete, rate: reason ? null : numerator / denominator, reason };
}

function measure(group) {
  const { source, version, channel, difficulty } = group[0];
  const owners = new Map();
  const conflicts = new Set();
  for (const s of group) for (const event of s.events) {
    if (event.kind !== 'start' || !event.run) continue;
    if (owners.has(event.run) && owners.get(event.run) !== s.visitor) conflicts.add(event.run);
    owners.set(event.run, s.visitor);
  }
  const visits = Array.from(Map.groupBy(group, s => s.visitor).values(), sessions => visit(sessions, conflicts));
  const reached = key => v => v.seen[key] != null;
  const demo = source === 'demo';
  const metrics = {
    enter: fraction(visits, 'enter', () => true),
    read: fraction(visits, 'read', reached('enter')),
    start: fraction(visits, 'start', reached('read')),
    command: fraction(visits, 'command', reached('start')),
    complete: fraction(visits, 'complete', reached('command')),
    settle: fraction(visits, 'settle', reached('start')),
    recruit: fraction(visits, 'recruit', reached('settle'), demo),
    restart: fraction(visits, 'restart', reached('settle'), demo),
    dayTwo: fraction(visits, 'dayTwo', reached('enter'), demo),
    defeatExit: fraction(visits, 'defeatExit', v => v.outcome === 'DEFEAT', demo),
  };
  return { source, version, channel, difficulty, sampleSize: visits.length, metrics, visits };
}

const windows = { firstHours: [0, 24], dayTwoHours: [24, 48], exclusiveEnd: true };

export function replay(records) {
  check(records.length, 'NO_INPUT');
  const unique = new Map();
  for (const r of records) {
    validate(r);
    check(r.build.id === records[0].build.id, 'BUILD_MISMATCH');
    check(!unique.has(r.run) || isDeepStrictEqual(unique.get(r.run), r), 'CONFLICTING_INPUT');
    unique.set(r.run, r);
  }
  const sessions = Array.from(unique.keys()).sort().map((name, i) => extract(unique.get(name), i + 1));
  const groups = Map.groupBy(sessions.sort((a, b) => a.started - b.started), s => s.source);
  return {
    mode: 'local_A03_replay', notice: '仅本机模拟访客，不能从脚本结束推断玩家主动退出。',
    windows, inputs: unique.size, duplicateInputs: records.length - unique.size,
    groups: Array.from(groups.values(), measure),
  };
}

// Within a channel and difficulty, all later sessions belong to the first visit's version.
// Do not infer which version came first from file order or from a version label.
function byFirstVersion(cohort) {
  const versions = new Map();
  for (const sessions of Map.groupBy(cohort, s => s.visitor).values()) {
    const first = sessions[0];
    const unique = new Map();
    for (const s of sessions) {
      check(s.started !== first.started || s.version === first.version, 'AMBIGUOUS_FIRST_VERSION');
      const key = s.started + '/' + s.session;
      check(!unique.has(key) || isDeepStrictEqual(unique.get(key), s), 'CONFLICTING_INPUT');
      unique.set(key, s);
    }
    if (!versions.has(first.version)) versions.set(first.version, []);
    const group = versions.get(first.version);
    for (const session of unique.values()) group.push(session);
  }
  return Array.from(versions.values(), measure);
}

export function demonstrate(samples = demoSamples()) {
  for (const s of samples) check(s.source === 'demo' && ['demo-base', 'demo-next'].includes(s.version)
    && ['demo-main', 'demo-alt'].includes(s.channel) && ['AVERAGE', 'EASY', 'BRUTAL'].includes(s.difficulty)
    && typeof s.visitor === 'string' && s.visitor.length && typeof s.session === 'string' && s.session.length
    && isCount(s.started) && isCount(s.elapsed)
    && s.events.every(e => isCount(e.at) && (e.kind !== 'settle' || ['VICTORY', 'DEFEAT'].includes(e.outcome))));
  const ordered = samples.toSorted((a, b) => a.started - b.started || a.visitor.localeCompare(b.visitor)
    || a.session.localeCompare(b.session) || a.channel.localeCompare(b.channel) || a.difficulty.localeCompare(b.difficulty));
  const cohorts = Map.groupBy(ordered, s => [s.channel, s.difficulty].join('/'));
  const comparisons = Array.from(cohorts.values(), cohort => {
    const groups = byFirstVersion(cohort);
    const base = groups.find(g => g.version === 'demo-base');
    const next = groups.find(g => g.version === 'demo-next');
    const changes = {};
    for (const key of ['complete', 'dayTwo', 'restart', 'defeatExit']) {
      const before = base?.metrics[key];
      const after = next?.metrics[key];
      const reason = !before || !after ? 'unpaired_group' : before.reason ?? after.reason;
      changes[key] = { percentagePoints: reason ? null : Number(((after.rate - before.rate) * 100).toFixed(2)), reason };
    }
    return { channel: cohort[0].channel, difficulty: cohort[0].difficulty, groups, changes };
  });
  return { mode: 'synthetic_demo_only', notice: '纯演示数据，不能推断真实留存或版本成效。', windows, comparisons };
}

export function main(args) {
  if (args.length === 1 && args[0] === '--demo') return demonstrate();
  check(args[0]?.startsWith('--build=') && args.slice(1).every(arg => arg.startsWith('--run=')), 'BAD_SELECTION');
  return replay(load(args[0].slice(8), args.slice(1).map(arg => arg.slice(6))));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    console.log(JSON.stringify(main(process.argv.slice(2)), null, 2));
  } catch (error) {
    console.error(error instanceof ReplayError ? error.message : 'UNREADABLE_INPUT');
    process.exitCode = 1;
  }
}
