// Run from the frozen tree root. No --acceptance = diagnostics in .mobile-lab.local.
// node scripts/mobile/longrun.mjs --attempts=3 [--growth] [--cavern] [--video] [--acceptance]
import assert from 'node:assert/strict';
import { withMobileLab, runScenario, tag } from './harness.mjs';
import { adoptStarter, embark } from './baseline.mjs';
import { advance, begin, configure, verifyResult } from './longrun-play.mjs';
import { progressTown } from './longrun-growth.mjs';
import { recruitFromCavern } from './longrun-safari.mjs';
import { checkVideoTools, reviewClips } from './longrun-video.mjs';
import { parseArgs } from 'node:util';

const { values } = parseArgs({ options: {
  attempts: { type:'string', default:'2' }, growth:{type:'boolean'}, cavern:{type:'boolean'},
  video: {type:'boolean'}, acceptance: {type:'boolean'},
}});
const limit = Number(values.attempts);
assert(Number.isInteger(limit) && limit >= 1 && limit <= 30);
assert(!values.cavern || values.growth, '--cavern requires --growth');
const smoke = !values.acceptance;
const video = Boolean(values.video || !smoke);
let session;

async function exercise(s) {
  const { result } = s;
  session = s;
  if (video) result.timings.videoStart=s.at();
  console.log('build', result.build.id, 'diagnostic', result.smoke, 'run', result.run);
  result.mode = { input:'touch', pace:'public-skip-animation', stageMode:'standard', strategy:'recruit-and-prepare',
    growth:Boolean(values.growth), cavern:Boolean(values.cavern) };
  await adoptStarter(s);
  for (let attempt=0; attempt<limit; attempt++) {
    const prev = result.attempts?.at(-1);
    let p = prev?.after;
    if (prev) {
      assert(prev.verified && prev.outcome==='DEFEAT', 'Only retry after a confirmed defeat');
      if (values.growth) p = await progressTown(s,prev);
      if (values.cavern) p = await recruitFromCavern(s,prev,p);
    }
    const overLevel = Boolean(p?.upgrades.includes('town_lab_dex_rules'));
    await configure(s,overLevel);
    let launch;
    const readRequest = prev?.cavern ? req => { launch = req.postDataJSON(); } : undefined;
    const data = await embark(s,{readRequest});
    const t = begin(s,data,launch);
    assert.equal(t.record.overLevel,overLevel);
    if (prev) {
      if (prev.cavern) assert.equal(t.record.initialStarter,prev.cavern.species);
      assert.notEqual(prev.run,t.record.run);
      assert.equal(p.money,t.record.before.money);
      assert.equal(p.buildingSupplies,t.record.before.buildingSupplies);
      assert.deepEqual(p.permanent,t.record.before.permanent);
      assert.equal(t.record.start.revives,p.permanent.revives);
      prev.retry = { run:t.record.run, stage:t.r.stage, at:s.at() };
      s.save();
    }
    await advance(t);
    await verifyResult(t);
    if (t.r.status === 'VICTORY') break;
  }
  result.naturalVictory = result.attempts.some(x => x.verified && x.town && x.badges===14);
  result.naturalRetry = result.attempts.some(x => x.verified && x.retry?.stage===0);
  result.coversDefeatAndVictory = result.naturalVictory && result.naturalRetry;
  assert(!result.errors.length, 'Unexpected console or browser errors');
  assert(!result.api.some(r => r.status >= 400), 'Game API request failed');
  assert(!result.apiRequests.some(r => r.failedAt != null || r.protocol === 'check'), 'Unknown long-run action');
  assert(result.api.every(r => r.protocol !== 'once' || r.receipt === 'APPLIED'), 'Unverified business reply');
  console.log('victory',result.naturalVictory,'defeat-and-retry',result.naturalRetry);
  if (!result.naturalVictory) {
    assert(result.attempts.every(x=>x.verified && x.outcome==='DEFEAT'),'Unverified attempt');
    const e = new Error('Natural attempts ended in defeat');
    e.name = 'NaturalRetry';
    throw e;
  }
}

try {
  if (video) checkVideoTools();
  try {
    await withMobileLab({ smoke }, lab => runScenario(lab, {
      task:smoke ? 'A03':'E02', name:'longrun', video, viewport:{width:390,height:844},
    }, exercise));
  } finally {
    if (video && session) {
      try {
        reviewClips(session);
      } catch (err) {
        session.result.clipFailure = { name:err.name, fingerprint:tag(err.message) };
        session.save();
        throw err;
      }
    }
  }
} catch(e) {
  // The failing selector or an assertion value may include an internal identifier.
  console.error(e.name,session?.result.steps.at(-1)?.action ?? 'setup',tag(e.message));
  process.exitCode=1;
}
