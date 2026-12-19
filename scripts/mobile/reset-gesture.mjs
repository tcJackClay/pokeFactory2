// D02 pre-fix probe. Isolated visitors with a newly started adventure.
// node --import tsx scripts/mobile/reset-gesture.mjs --list
// node --import tsx scripts/mobile/reset-gesture.mjs --build=<id> --width=360 --only=cancel,confirm,touch,enter
import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { withMobileLab, runScenario, runSummary, tag, getBuildInfo } from './harness.mjs';
import { adoptStarter, embark } from './baseline.mjs';
import { assertTemporaryDatabase, localDatabase } from './action-state.mjs';
import { center, inside, intersection, listen, reduceGesture, verifyInput, verifyOutcome } from './reset-gesture-core.mjs';

const allowed = ['cancel','confirm','touch','enter','overlap'];
const btn = (s, name) => s.page.getByRole('button', { name, exact: typeof name === 'string' });
const open = s => btn(s,'新建档案'), confirm = s => btn(s,'确认新档');
const active = s => btn(s,'放弃'), empty = s => btn(s,/领取搭档/);
const identity = page => page.evaluate(() => ({
  id: localStorage.getItem('rogue_profile_id'), credential: localStorage.getItem('rogue_profile_token'),
}));
const guest = r => r.method === 'POST' && r.action === 'auth/guest';
const posts = s => s.result.apiRequests.filter(r => r.method === 'POST');
const afterPaint = page => page.evaluate(() => new Promise(done =>
  requestAnimationFrame(() => requestAnimationFrame(() => done()))));

export function selectReset(args) {
  for (const a of args) assert(a === '--list' || /^--build=[a-f0-9]{8}-[a-f0-9]{12}$/.test(a)
    || /^--only=[a-z,]+$/.test(a) || /^--width=(360|390)$/.test(a));
  assert.equal(new Set(args.map(a => a.split('=')[0])).size, args.length);
  const modes = args.find(a => a.startsWith('--only='))?.slice(7).split(',') ?? allowed.slice(0,4);
  assert(modes.every(m => allowed.includes(m)) && modes.length === new Set(modes).size);
  const width = Number(args.find(a => a.startsWith('--width='))?.slice(8));
  return (width ? [width] : [360,390]).flatMap(w => modes.map(mode => ({
    name: 'reset-gesture-' + mode + '-' + w, viewport: { width: w, height: w === 360 ? 640 : 844 }, mode,
  })));
}

function readOriginal(s) {
  // Values of the original records are compared in memory only.
  return localDatabase(s, (db, id) => {
    const count = db.prepare('SELECT COUNT(*) AS n FROM profiles').get().n;
    const run = db.prepare('SELECT payload FROM runs WHERE profile_id=?').get(id)?.payload;
    const owner = db.prepare('SELECT id FROM profiles WHERE id=?').get(id)?.id === id;
    return { count, run, owner };
  });
}
async function bottom(s) {
  // Swipe the scroll host with real Chromium touch input, without moving
  // hidden elements or calling an automatic locator scroll.
  await s.tap(btn(s,'系统设置'),'open-settings');
  await open(s).waitFor({ state:'attached' });
  const state = () => open(s).evaluate(el => {
    let parent = el.parentElement;
    while (parent && !(/auto|scroll/.test(getComputedStyle(parent).overflowY)
      && parent.scrollHeight > parent.clientHeight)) parent = parent.parentElement;
    const host = parent || document.scrollingElement;
    return { top: host.scrollTop, height: host.clientHeight, extent: host.scrollHeight,
      remaining: host.scrollHeight - host.clientHeight - host.scrollTop };
  });
  const path = s.result.resetGesture.scroll = [await state()];
  const { width, height } = s.result.viewport;
  const cdp = await s.context.newCDPSession(s.page);
  try {
    for (let i = 0; i < 6 && path.at(-1).remaining > 1; i++) {
      for (let n = 0; n <= 12; n++) {
        const type = n === 0 ? 'touchStart' : n === 12 ? 'touchEnd' : 'touchMove';
        const touchPoints = n === 12 ? [] : [{ x: Math.floor(width * 0.47), y: Math.round(height * (0.78 - n * 0.04)) }];
        await cdp.send('Input.dispatchTouchEvent',{ type, touchPoints });
        await wait(18);
      }
      await wait(420);
      path.push(await state());
    }
  } finally { await cdp.detach(); }
  await afterPaint(s.page);
  path.push(await state());
  assert(Math.abs(path.at(-1).remaining) <= 1);
}
async function geometry(locator) {
  return locator.evaluate(el => {
    const { left, right, top, bottom } = el.getBoundingClientRect();
    const x = Math.round((left + right) / 2), y = Math.round((top + bottom) / 2);
    return { left, top, right, bottom, hit: el.contains(document.elementFromPoint(x,y)),
      enabled: el.matches(':enabled'), focused: el === document.activeElement };
  });
}
async function safeCrop(s, locator, label) {
  // Crop only the original settings control or its pair of confirmation
  // buttons. Explicitly whitelist the visible strings and the hit stack.
  const clip = await locator.evaluate(el => {
    const root = el.innerText.trim() === '确认新档' ? el.parentElement : el;
    const content = root.innerText.replace(/\s/g,'');
    if (!['新建档案','取消确认新档'].includes(content) ||
        root.querySelector('input,textarea,[contenteditable],[data-sensitive]')) return null;
    const box = root.getBoundingClientRect();
    if (box.left < 0 || box.top < 0 || box.right > innerWidth || box.bottom > innerHeight ||
        box.width > 190 || box.height > 80) return null;
    for (const x of [0.1,0.5,0.9]) for (const y of [0.4,0.6])
      if (!root.contains(document.elementFromPoint(box.x + box.width*x, box.y + box.height*y))) return null;
    return { x: Math.ceil(box.left), y: Math.ceil(box.top),
      width: Math.floor(box.right)-Math.ceil(box.left), height: Math.floor(box.bottom)-Math.ceil(box.top) };
  });
  if (!clip) return;
  const file = String(s.result.screenshots.length + 1).padStart(2,'0') + '-' + label + '.png';
  await s.page.screenshot({ path:path.join(s.dir,file), clip, timeout:8000 });
  s.result.screenshots.push({ at:s.at(), file, clip, scope:'settings-buttons-only' });
  s.save();
}
async function tap(s, locator, label) {
  const rect = await geometry(locator);
  assert(rect.hit && rect.enabled);
  const point = center(rect);
  s.result.steps.push({ at:s.at(), action:label, point });
  await s.page.touchscreen.tap(point.x,point.y);
  return point;
}
async function trial(s, mode, point) {
  const keyboard = mode === 'enter';
  if (keyboard) {
    // Initial focus only. No second focus call or synthetic DOM events.
    await open(s).focus();
    assert((await geometry(open(s))).focused);
  }
  const handle = await s.page.evaluateHandle(listen, point);
  const input = () => keyboard ? s.page.keyboard.press('Enter') : s.page.touchscreen.tap(point.x,point.y);
  let raw;
  try {
    s.result.steps.push({ at:s.at(), action:'press-'+mode, point:keyboard ? undefined : point });
    const start = performance.now();
    await input();
    if (['enter','touch','overlap'].includes(mode)) {
      await wait(Math.max(0, 65 - (performance.now()-start)));
      await input();
    }
    await wait(300);
    await afterPaint(s.page);
    raw = await handle.evaluate(recorder => recorder.stop());
  } finally { await handle.dispose(); }
  const summary = reduceGesture(raw,mode);
  s.result.resetGesture.traces.push({ mode, raw, summary });
  s.save();
  return { raw, summary };
}
async function scenario(s, mode) {
  const log = s.result.resetGesture = { mode, traces:[], start:'new visitor with active run', video:false,
    privacy:'No full-page image, storage values, original saves, request bodies or clipboard access' };
  const ui = { ...s, result: { ...s.result }, shot:async () => {} };
  await adoptStarter(ui);
  const start = await embark(ui), original = await identity(s.page);
  assert(original.id && original.credential && original.id === start.run.profileId);
  s.visitor = original.id;
  s.result.guest = tag(original.id);
  log.active = { tag:tag(start.run.id), status:start.run.status, stage:start.run.stage, size:start.run.party.length };
  const base = readOriginal(s);
  assert(base.owner && JSON.parse(base.run).id === start.run.id);
  const count = posts(s).length;
  assert.equal(posts(s).filter(guest).length,1);
  await bottom(s);
  const entry = log.entry = await geometry(open(s));
  assert(entry.hit && entry.enabled);
  const issued = [];
  const listenReply = res => {
    if (res.url() === s.origin+'/api/auth/guest' && res.request().method() === 'POST' && res.status() === 200)
      issued.push(res.json().then(data => ({ id:data.profile.id, credential:data.authToken })));
  };
  s.page.on('response', listenReply);
  try {
    let point = center(entry);
    if (mode === 'overlap') {
      const calibration = await trial(s,'cancel',point);
      verifyInput(calibration.raw,calibration.summary);
      const both = intersection(entry, await geometry(confirm(s)));
      assert(both, 'No common touch point');
      await tap(s,btn(s,'取消'),'cancel-overlap-calibration');
      await open(s).waitFor();
      await afterPaint(s.page);
      assert.equal(posts(s).length,count);
      const again = await geometry(open(s));
      assert(inside(again,both.point));
      point = both.point;
    }
    await safeCrop(s,open(s),'entry');
    const { raw,summary } = await trial(s,mode,point);
    if (!summary.paired) {
      await confirm(s).waitFor();
      log.warning = await geometry(confirm(s));
      await safeCrop(s,confirm(s),'confirmation');
      assert.equal(posts(s).length,count);
      const interim = await identity(s.page);
      assert(interim.id === original.id && interim.credential === original.credential);
      await wait(650);
      const intentional = mode === 'confirm';
      log.next = await tap(s,intentional ? confirm(s) : btn(s,'取消'),intentional ? 'confirm-independently' : 'cancel-reset');
      if (!intentional) await open(s).waitFor();
    }
    await wait(650);
    const changed = posts(s).slice(count).some(guest);
    if (changed) await empty(s).waitFor();
    else if (await confirm(s).isVisible()) await safeCrop(s,confirm(s),'remaining-confirmation');
    const binding = await identity(s.page), replies = await Promise.all(issued);
    const beforeRead = readOriginal(s);
    const sameGuest = original.id === binding.id;
    const outcome = log.outcome = { sameGuest, sameCredential:original.credential === binding.credential,
      newBindingMatchesIssued:replies.length === 1 && replies[0].id === binding.id && replies[0].credential === binding.credential,
      guestPosts:posts(s).slice(count).filter(guest).length, guestReplies:replies.length,
      originalBeforeRead:beforeRead.owner && beforeRead.run === base.run,
      confirmationStillOpen:await confirm(s).isVisible() };
    s.save();
    assert(binding.id && binding.credential);
    const reloadOffset = s.result.apiRequests.length;
    const [current] = await Promise.all([
      s.page.waitForResponse(r => r.request().method() === 'GET' &&
        r.url() === s.origin + '/api/runs/current/' + encodeURIComponent(binding.id)),
      s.page.reload({ waitUntil:'domcontentloaded' }),
    ]);
    assert.equal(current.status(),200);
    const data = await current.json();
    await (data.run ? active(s) : empty(s)).waitFor();
    const reread = await identity(s.page);
    const disk = readOriginal(s);
    Object.assign(outcome, { activeAtReload:data.run?.status === 'ACTIVE',
      originalAtReload:!!data.run && data.run.profileId === original.id &&
        isDeepStrictEqual(runSummary(data),runSummary(start)),
      bindingStable:binding.id === reread.id && binding.credential === reread.credential,
      originalRunTag:tag(start.run.id), priorRunRetained:disk.run === base.run,
      priorOwnerRetained:disk.owner, createdProfiles:disk.count-base.count,
      otherPosts:posts(s).slice(count).filter(r=>!guest(r)).length,
      guestPosts:posts(s).slice(count).filter(guest).length,
      totalGuestPosts:posts(s).filter(guest).length,
      unexpectedSwitch:mode !== 'confirm' && !sameGuest });
    const gets = s.result.apiRequests.slice(reloadOffset).filter(r => r.method === 'GET');
    log.reload = { at:s.at(), returnedRun:!!data.run, oldRunPresent:!!disk.run,
      currentReads:gets.filter(r => r.action === 'runs/current').length,
      profileReads:gets.filter(r => r.action === 'profile').length };
    s.save();
    verifyInput(raw,summary);
    assert.deepEqual([log.reload.currentReads,log.reload.profileReads],[1,1]);
    if (!sameGuest && mode !== 'confirm') {
      const error = new Error('Unexpected visitor replacement');
      error.name = 'UnexpectedNewGuest';
      throw error;
    }
    verifyOutcome(mode,outcome);
    assert.deepEqual(s.result.errors,[]);
  } finally { s.page.off('response',listenReply); }
}

async function main(args) {
  const rows = selectReset(args);
  if (args.includes('--list')) {
    for (const row of rows) console.log(row.name,row.viewport.width,row.viewport.height);
    return;
  }
  const build = getBuildInfo();
  assert(args.includes('--build='+build.id) && !build.webNewerThanDist);
  await withMobileLab({}, async lab => {
    assert(/^http:\/\/127\.0\.0\.1:\d+$/.test(lab.origin));
    assert.deepEqual(build,lab.build);
    for (const { name,viewport,mode } of rows) {
      assertTemporaryDatabase(lab);
      assert.deepEqual(getBuildInfo(),build);
      try {
        await runScenario(lab,{ task:'D02',name,viewport,controlled:false,sensitive:true,video:false },
          s => scenario(s,mode));
      } catch (error) {
        const source = error.stack?.match(/(?:reset-gesture[-a-z]*|baseline|harness|action-state)\.mjs:\d+:\d+/)?.[0];
        console.error('D02 reset',name,error.name,source || 'scenario');
        process.exitCode = 1;
      }
    }
  });
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  main(process.argv.slice(2)).catch(e => { console.error('D02 reset',e.name); process.exitCode = 1; });
