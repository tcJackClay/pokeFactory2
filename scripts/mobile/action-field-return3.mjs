// Offline reduction and one independently gated #40 follow-up. Never alters
// the primary trace, equal-duration measurement, input or game timer.
import assert from 'node:assert/strict';
import { layouts } from './action-field-geometry.mjs';
import { measureLanding, verifyLanding } from './action-field-measure.mjs';

const reason = 'Insufficient frames to identify a bounce return';
const match = ['edge-left', 'diamond', 'caught', 'master', 'excellent', 3];
const plain = x => JSON.parse(JSON.stringify(x));
const sizes = points => points.map(p => p.samples);
const adequate = p => p.samples >= 3 && p.verticalRange >= 1;
const elapsed = (f, i, a) => i ? f.at - a[i - 1].at : 0;
function point(f, target) {
  const { inner } = f.field, { icon, phase } = f.shot;
  const x = (icon.left + icon.right) / 2 - inner.left;
  const y = (icon.top + icon.bottom) / 2 - inner.top;
  const dx = x - target.x, dy = y - target.y;
  assert([f.at, x, y, dx, dy].every(Number.isFinite));
  return { frame: f.frame, at: f.at, phase, x, y, dx, dy,
    width: icon.right - icon.left, height: icon.bottom - icon.top };
}

// Require three unbroken rise/fall pairs. Pixel Y increases down the screen.
// A point counts solely by the measured change of direction, before any
// comparison to an intended destination. Reject reset steps and flat tops.
function actualTurns(shake) {
  const body = shake.slice(0, -1); // the final frame follows an unobserved gap
  const gaps = shake.map(elapsed);
  assert(gaps.at(-1) > 100 && gaps.slice(1, -1).every(g => g > 0 && g <= 50),
    'Expected only one long interval, immediately before the last shaking frame');
  assert(shake.at(-1).y <= body.at(-1).y, 'Unverified downward reset after the gap');
  const period = 850 / 3, tolerance = 34;
  assert(Math.abs(body.at(-1).at - body[0].at - 850) <= 50, 'End of measured cycles not observed');
  let i = 0;
  const turns = [];
  while (i < body.length - 1) {
    const left = i;
    while (i + 1 < body.length && body[i + 1].y > body[i].y) i++;
    const peak = i;
    while (i + 1 < body.length && body[i + 1].y < body[i].y) i++;
    const right = i;
    const p = body[peak], before = p.y - body[left].y, after = p.y - body[right].y;
    assert(peak - left >= 3 && right - peak >= 3, 'Incomplete, repeated or one-sided turn');
    assert(before >= 1 && after >= 1, 'Insufficient motion on one side');
    const previous = turns.at(-1), expected = period * (turns.length + 0.5);
    assert(Math.abs(p.at - body[0].at - expected) <= tolerance, 'Unexpected peak time');
    if (previous) assert(Math.abs(p.at - previous.at - period) <= tolerance, 'Unsteady turn cadence');
    turns.push({ ...p, n: turns.length + 1, samples: right - left + 1,
      verticalRange: Math.max(before, after), left: body[left].frame, right: body[right].frame,
      before, after, timeFromFirstShake: p.at - body[0].at });
  }
  assert.equal(turns.length, 3, 'Wrong number of measured turns');
  assert(shake.every(p => Math.abs(p.dx) <= 2), 'Horizontal drift during the shake');
  assert(shake.slice(1).every((p, j) => Math.abs(p.y - shake[j].y) <= 5), 'Discontinuous vertical step');
  return turns;
}

export function verifyReturns(trace, name, media, entry, original, report = {}) {
  assert.deepEqual([name, media], match.slice(0, 2), 'Supplement limited to the left-edge fallback');
  const measured = measureLanding(trace, layouts[name], entry);
  assert.deepEqual(plain(original), plain(measured), 'Recorded result must match the original reduction');
  const active = trace.frames.filter(f => f.shot);
  const shake = active.filter(f => f.shot.phase === 'shaking').map(f => point(f, measured.contact.target));
  const gaps = shake.map(elapsed), index = gaps.indexOf(Math.max(...gaps));
  Object.assign(report, { original: 'rejected', originalSamples: sizes(measured.returns),
    path: 'equal-time', issue47: 'separate', maxShakeGapMs: gaps[index],
    shakeGapFrames: index > 0 ? [shake[index - 1].frame, shake[index].frame] : [] });
  try {
    verifyLanding(trace, name, media, entry, measured);
    report.original = 'passed';
    return report;
  } catch (error) {
    if (error.name !== 'NaturalRetry' || error.message !== reason) throw error;
  }
  Object.assign(report, { originalReason: reason, path: 'turns', supplemental: 'rejected' });
  assert.deepEqual([name, media, entry.result, entry.item, entry.accuracy, entry.shakes], match);
  assert(measured.returns.length === 3 && measured.returns.slice(0, 2).every(adequate)
    && measured.returns[2].samples < 3, 'Only the last original window may lack samples');
  const order = active.map(f => f.shot.phase).filter((v, i, a) => !i || v !== a[i - 1]);
  assert.deepEqual(order, ['flying', 'shaking', 'caught']);
  assert(active.every((f, i) => !i || (f.frame === active[i - 1].frame + 1 && f.at > active[i - 1].at)),
    'Missing or unordered real frames');
  const returns = actualTurns(shake);
  const terminal = active.filter(f => f.shot.phase === 'caught').map(f => point(f, measured.contact.target));
  const checks = [measured.flightEnd, ...(measured.preRelease ?? []), ...returns, ...terminal];
  const maxAbsoluteError = { x: Math.max(...checks.map(p => Math.abs(p.dx))),
    y: Math.max(...checks.map(p => Math.abs(p.dy))) };
  Object.assign(report, { returns, maxAbsoluteError, terminalCount: terminal.length });
  // Same primary verifier, all its original tests, on a distinct measurement.
  verifyLanding(trace, name, media, entry, { ...measured, returns, maxAbsoluteError });
  report.supplemental = 'passed';
  return report;
}

export function verifyLeft3(s, name, media, entry) {
  const r = s.result;
  assert.equal(r.viewport.width, 390);
  assert(r.run.startsWith('field40-edge-left-diamond-390-'));
  const report = r.probe.return3 = { entry: 'action-field-left3.mjs', scene: 'field40-edge-left-diamond-390' };
  try { verifyReturns(r.landingTrace, name, media, entry, r.landing, report); }
  finally { s.save(); }
}
