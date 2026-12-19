// B03 diagnostic only. A fresh visitor catches two distinct Eevee in the
// same field, refreshing the real reserve between the two catches.
// node --import tsx scripts/mobile/action-field-audio3.mjs --smoke --build=<id>
// Never open an AudioContext or alter playback, clocks, animation or network
// timing here. phaseThrow retains its original held-reply test for both throws.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { getBuildInfo, runScenario, withMobileLab } from './harness.mjs';
import { assertTemporaryDatabase, ledger } from './action-state.mjs';
import { verifyBuild } from './action-commit.mjs';
import { button } from './run-recovery-state.mjs';
import { writesSince } from './observation.mjs';
import { masterSpec, prepareMaster, refreshName, target, throwName } from './action-field-fixture.mjs';
import { freeContact, lawn } from './action-field-point.mjs';
import { intentionalEntry, phaseThrow } from './action-field-phases.mjs';
import { layouts, trackLanding } from './action-field-geometry.mjs';
import { measureLanding, verifyLanding } from './action-field-measure.mjs';

const layout = 'edge-left';
const label = 'audio3-pair-390';
const round = n => Math.round(n * 10) / 10;

// CDP delivery times are sampled only on the Node side. Keep opaque protocol
// identifiers in memory. An ordinal records which context produced an event.
// Share each real WebAudio session opened by phaseThrow's watchNotes.
// Decorate this isolated Playwright context instance only. Do not replace
// the page, a protocol response, a prototype or a browser API.
function observeAudio(s, out) {
  const context = s.page.context();
  const previous = Object.getOwnPropertyDescriptor(context, 'newCDPSession');
  const original = context.newCDPSession;
  const ordinals = new Map();
  const ordinal = key => {
    if (!ordinals.has(key)) ordinals.set(key, ordinals.size + 1);
    return ordinals.get(key);
  };
  Object.defineProperty(context, 'newCDPSession', { configurable: true, async value(...args) {
    const cdp = await original.apply(context, args);
    if (args[0] !== s.page) return cdp;
    const session = ++out.sessions;
    const note = (kind, key, state) => out.cdp.push({
      receivedNodeMs: s.at(), session, kind, context: key ? ordinal(key) : null, state,
    });
    cdp.on('WebAudio.contextCreated', ({ context }) =>
      note('created', context.contextId, context.contextState));
    cdp.on('WebAudio.contextChanged', ({ context }) =>
      note('changed', context.contextId, context.contextState));
    cdp.on('WebAudio.contextWillBeDestroyed', ({ contextId }) => note('destroy', contextId));
    cdp.on('WebAudio.audioNodeCreated', ({ node }) => {
      if (/^Oscillator(?:Node)?$/.test(node.nodeType)) note('oscillator', node.contextId);
    });
    note('attached');
    return cdp;
  } });
  return () => {
    if (previous) Object.defineProperty(context, 'newCDPSession', previous);
    else delete context.newCDPSession;
    assert.equal(context.newCDPSession, original);
  };
}

async function sync(s, out, step) {
  // A browser performance.now reading lies within this Node round trip.
  // Do not assign the receiving side's timestamp to WebAudio construction.
  for (let i = 0; i < 3; i++) {
    const before = s.at(), inPage = await s.page.evaluate(() => performance.now()), after = s.at();
    out.sync.push({ step, before, browserMs: round(inPage), after });
  }
}

async function observePage(s) {
  const handle = await lawn(s).evaluateHandle(field => {
    const rounded = n => Math.round(n * 10) / 10;
    const tasks = [], longFrames = [], frames = [], clicks = [], states = [];
    const loafSupported = PerformanceObserver.supportedEntryTypes.includes('long-animation-frame');
    function acceptLongFrames(entries) {
      for (const e of entries) {
        const scripts = [];
        for (const item of e.scripts ?? []) {
          if (!item.sourceURL) continue;
          let source;
          try { source = new URL(item.sourceURL, location.href); } catch { continue; }
          if (source.origin !== location.origin || !/^\/assets\/[\w.-]+\.js$/.test(source.pathname)) continue;
          const fn = /^[A-Za-z_$][\w$]{0,49}$/.test(item.sourceFunctionName) ? item.sourceFunctionName : null;
          scripts.push({ file: source.pathname, fn, position: item.sourceCharPosition,
            line: item.sourceLine, column: item.sourceColumn, start: rounded(item.startTime),
            duration: rounded(item.duration), executionStart: rounded(item.executionStart),
            forcedLayout: rounded(item.forcedStyleAndLayoutDuration), pause: rounded(item.pauseDuration) });
        }
        longFrames.push({ start: rounded(e.startTime), duration: rounded(e.duration),
          renderStart: rounded(e.renderStart), blocking: rounded(e.blockingDuration), scripts });
      }
    }
    const loaf = new PerformanceObserver(list => acceptLongFrames(list.getEntries()));
    if (loafSupported) loaf.observe({ type: 'long-animation-frame', buffered: true });
    const longTasksSupported = PerformanceObserver.supportedEntryTypes.includes('longtask');
    function accept(entries) {
      for (const e of entries) tasks.push({
        start: rounded(e.startTime), duration: rounded(e.duration), observedAt: rounded(performance.now()),
      });
    }
    const observer = new PerformanceObserver(list => accept(list.getEntries()));
    if (longTasksSupported) observer.observe({ type: 'longtask', buffered: true });
    let raf, state;
    const sample = stamp => {
      const now = performance.now();
      const active = document.querySelector('[aria-current="page"]');
      const selected = active?.textContent?.trim() === '原野' ? 'field' : active ? 'other' : 'none';
      const tag = [document.visibilityState, selected, field.isConnected].join('/');
      if (tag !== state) {
        state = tag;
        states.push({ at: rounded(now), visibility: document.visibilityState, selected, fieldConnected: field.isConnected });
      }
      frames.push([rounded(now), rounded(stamp), states.length - 1]);
      raf = requestAnimationFrame(sample);
    };
    const clicked = e => {
      if (e.isTrusted && e.target === field) {
        clicks.push({ at: rounded(performance.now()), frame: frames.length, x: e.clientX, y: e.clientY });
      }
    };
    document.addEventListener('click', clicked, { capture: true, passive: true });
    raf = requestAnimationFrame(sample);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('click', clicked, true);
      accept(observer.takeRecords());
      observer.disconnect();
      acceptLongFrames(loaf.takeRecords());
      loaf.disconnect();
      return { tasks, frames, clicks, states, longTasksSupported, loafSupported, longFrames };
    };
  });
  return async () => {
    try { return await handle.evaluate(stop => stop()); }
    finally { await handle.dispose(); }
  };
}

async function capture(s, out, uid, name) {
  const data = { name, nodeStart: s.at() };
  out.throws.push(data);
  const track = await trackLanding(s, layout);
  let entry;
  try {
    entry = await phaseThrow(s, masterSpec(s, uid), { label: name, landing: track });
  } finally {
    data.trace = await track.stop();
    data.nodeEnd = s.at();
    s.save();
  }
  assert.equal(entry.result, 'caught');
  data.geometry = measureLanding(data.trace, layouts[layout], entry);
  // Leave failures intact and still gather the second audio sample. This
  // paired timing diagnostic cannot pass or replace a formal landing run.
  try {
    verifyLanding(data.trace, layout, 'diamond', entry, data.geometry);
    data.landingAssertion = 'passed';
  } catch (e) {
    data.landingAssertion = 'failed';
    data.failure = { type: e.name, reason: e.name === 'NaturalRetry' ? e.message : undefined,
      location: e.stack?.match(/action-field-measure\.mjs:\d+:\d+/)?.[0] };
  }
  await sync(s, out, name + '-finished');
  s.save();
}

function summarize(out, result) {
  const p = out.page;
  for (const [i,t] of out.throws.entries()) {
    const c = t.trace?.clicks?.[0];
    const marks = result.fieldTraces[i * 2];
    if (!c || !t.geometry || !marks) continue;
    const fieldClick = marks.events.find(e => e.type === 'click' && e.target === 'field' && e.trusted);
    const start = out.sync.findLast(s => s.step === t.name + '-start').browserMs;
    const finish = out.sync.find(s => s.step === t.name + '-finished')?.browserMs ?? Infinity;
    const candidates = p.clicks.filter(e => e.x === c.x && e.y === c.y && e.at >= start && e.at <= finish);
    assert.equal(candidates.length, 1);
    const browserClick = candidates[0];
    assert(browserClick && fieldClick);
    const zero = browserClick.at, rel = n => round(n - zero);
    const trace = t.trace.frames;
    const fire = trace.find(f => f.shot?.phase === 'shaking');
    const final = trace.find(f => f.shot?.phase === 'caught');
    const end = trace.find(f => f.frame > t.geometry.lastIcon.frame);
    assert(fire && final && end);
    const gaps = trace.slice(1).map((f,j) => ({
      from: round(trace[j].at - c.at), to: round(f.at - c.at), ms: round(f.at - trace[j].at),
      before: trace[j].shot?.phase ?? 'settled', after: f.shot?.phase ?? 'settled',
    }));
    const longest = gaps.toSorted((a,b) => b.ms-a.ms)[0];
    const interval = p.frames.filter(([at]) => rel(at) >= 0 && rel(at) < end.at - c.at + 40);
    const raf = interval.slice(1).map(([at,stamp],j) => ({
      from: rel(interval[j][0]), to: rel(at), callbackGap: round(at - interval[j][0]),
      browserTimestampGap: round(stamp - interval[j][1]),
    })).toSorted((a,b) => b.callbackGap-a.callbackGap)[0];
    const tasks = p.tasks.filter(e => e.start + e.duration >= zero && rel(e.start) < end.at - c.at + 40)
      .map(e => ({ start: rel(e.start), duration: e.duration, end: rel(e.start + e.duration) }));
    const longFrames = p.longFrames.filter(e => e.start + e.duration >= zero && rel(e.start) < end.at - c.at + 40)
      .map(e => ({ ...e, start: rel(e.start), renderStart: rel(e.renderStart),
        scripts: e.scripts.map(a => ({ ...a, start: rel(a.start), executionStart: rel(a.executionStart) })) }));
    const relevant = out.cdp.filter(e => e.receivedNodeMs >= t.nodeStart && e.receivedNodeMs <= t.nodeEnd);
    const samples = out.sync.toSorted((a,b) => a.after-a.before - (b.after-b.before));
    const best = samples[0];
    const delivery = relevant.map(e => ({
      event: e.kind, context: e.context, nodeMs: e.receivedNodeMs,
      relativeReceiptMin: round(e.receivedNodeMs - best.after + best.browserMs - zero),
      relativeReceiptMax: round(e.receivedNodeMs - best.before + best.browserMs - zero),
    }));
    t.observation = { browserClickMs: zero, shakingFrom: round(fire.at - c.at), caughtFrom: round(final.at - c.at),
      longest, raf, tasks, longFrames, contextBefore: out.cdp.filter(e => e.kind === 'created' && e.receivedNodeMs < t.nodeStart).length,
      delivery, marks: marks.marks.map(m => [m.label,round(m.at - fieldClick.at)]),
      returnSamples: t.geometry.returns.map(x => x.samples),
      contextCreated: relevant.filter(e => e.kind === 'created').length,
      oscillatorNotifications: relevant.filter(e => e.kind === 'oscillator').length };
  }
}

async function exercise(s) {
  const out = s.result.audioDiagnostic = { scope: 'controlled-smoke-only', sessions: 0, cdp: [], sync: [], throws: [] };
  await prepareMaster(s, { reserve: true });
  const closeAudio = observeAudio(s, out);
  let closePage;
  try {
    const initial = ledger(s), offset = s.result.apiRequests.length;
    assert.equal(initial.profile.safariBag.master, 2);
    assert.equal(initial.profile.wild.length, 2);
    closePage = await observePage(s);
    await sync(s, out, 'first-start');
    await capture(s, out, target, 'first');
    await intentionalEntry(s, 'refresh');
    await s.tap(button(s.page, /大师球/), 'select-master-again');
    await freeContact(s, 'aim-reserve', {}, /再点一次「伊布」确认投掷大师球/);
    await sync(s, out, 'second-start');
    await capture(s, out, 'swp_b03_fled', 'second');
    const final = ledger(s).profile;
    assert.equal(final.safariBag.master, 0);
    assert.equal(final.money, initial.profile.money - 300);
    assert.equal(final.wild.length, 0);
    assert.equal(final.pc.length, initial.profile.pc.length + 2);
    assert.notEqual(s.result.throws[0].target, s.result.throws[1].target);
    writesSince(s.result, offset, { business: [throwName, refreshName, throwName] });
    assert.deepEqual(s.result.errors, []);
  } finally {
    if (closePage) out.page = await closePage();
    await closeAudio();
    s.save();
    if (out.page) summarize(out, s.result);
    s.save();
  }
  assert(out.page.longTasksSupported && out.page.states.every(m => m.visibility === 'visible' && m.fieldConnected));
  assert.equal(out.throws.length,2);
  assert(out.throws.every(t => t.observation?.oscillatorNotifications === 4));
}

async function main(args) {
  if (args.length === 1 && args[0] === '--list') return console.log(label);
  assert(args.length === 2 && args.includes('--smoke') &&
    args.some(a => /^--build=[0-9a-f]{8}-[0-9a-f]{12}$/.test(a)));
  const build = getBuildInfo();
  verifyBuild(args, build);
  await withMobileLab({ smoke: true }, async lab => {
    assert.deepEqual(lab.build, build);
    assertTemporaryDatabase(lab);
    assert(/^http:\/\/127\.0\.0\.1:\d+$/.test(lab.origin));
    await runScenario(lab, { task: 'B03', name: label, viewport: { width:390,height:844 },
      controlled: true, video: false }, exercise);
  });
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  main(process.argv.slice(2)).catch(e => {
    console.error('audio3', e.name, e.stack?.match(/action-[a-z0-9-]+\.mjs:\d+:\d+/g));
    process.exitCode = 1;
  });
