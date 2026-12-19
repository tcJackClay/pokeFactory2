// C02/B02. Only the actual hashed BattleArena asset is denied. No alternate
// JavaScript, saved responses, forced promise rejection or event cancellation.
import assert from 'node:assert/strict';
import { watchApi } from './observation.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { tag } from './harness.mjs';
import { button, check, nextFrame, reload, start, stored } from './run-recovery-state.mjs';
import { available, counters, dialog, pending, posts, submit } from './battle-entry-state.mjs';
import { lapStart } from './battle-entry-special.mjs';

const matchChunk = /\/assets\/BattleArena-[\w-]+\.js$/;
const expectedError = /BattleArena-[\w-]+\.js|冒险页面资源加载失败|Failed to fetch dynamically imported module/i;
const vs = s => s.page.getByText(/冠军连战 · 第\s*1\s*战/).first();
const fallback = s => s.page.getByText('冒险页面资源加载失败', { exact: true });
const manual = s => button(s.page, '重新加载页面');
const fingerprint = opp => ({
  number: opp.matchNumber, opponent: tag(opp.championId),
  team: tag(JSON.stringify(opp.enemyTeam.map(m => [m.uid, m.speciesId, m.level, m.currentHp]))),
});

async function lapChunk(initial) {
  // The first context provisions one isolated guest with a saved VS card.
  // Only this guest's browser state crosses contexts and never leaves RAM.
  const data = await start(initial, (run, profile, node) => {
    const note = lapStart(false)(run, profile, node);
    return { ...note, source: 'new context from saved synthetic VS, no restored page or module cache',
      diagnostic: 'local BattleArena chunk HTTP 404 until manual recovery' };
  });
  const checkpoint = fingerprint(data.run.victoryLap.currentOpponent);
  const prior = counters(initial, 'saved-vs', data.run);
  const viewport = initial.result.viewport;
  const recording = !!initial.page.video();
  const storageState = await initial.context.storageState();
  await initial.context.close();
  const context = await initial.lab.newContext({ storageState, viewport,
    ...(recording ? { recordVideo: { dir: initial.dir, size: viewport } } : {}) });
  try {
    const page = await context.newPage();
    const s = { ...initial, context, page, shot: label => initial.shot(label, page) };
    // The harness monitors the original context. This new one needs its
    // own passive observers and a narrow allowlist of anonymous route names.
    const record = (type, extra = {}) => s.result.errors.push({ at: s.at(), type, ...extra });
    page.on('pageerror', error => record('pageerror', { name: error.name }));
    page.on('crash', () => record('crash'));
    page.on('console', message => {
      if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) {
        record('console-error', { fingerprint: tag(message.text()) });
      }
    });
    watchApi(context, s);
    try {
      await exerciseColdPage(s, checkpoint, prior);
      // Return only the count of independently classified console entries.
      // The outer scenario still compares this with its complete error log.
      initial.confirmedControlledErrors = s.confirmedControlledErrors;
    } catch (error) {
      await s.shot('cold-failure').catch(() => {});
      throw error;
    } finally {
      await context.close();
      if (recording) check(s, 'cold-recording', { file: path.basename(await page.video().path()) });
    }
  } finally { await context.close(); }
}

async function exerciseColdPage(s, checkpoint, prior) {
  const page = s.page;
  assert.equal(s.result.environment.serviceWorkers, 'block');
  assert.equal(s.result.environment.cache, false);
  assert.equal(page.url(), 'about:blank');
  const pattern = url => url.origin === s.origin && matchChunk.test(url.pathname);
  const events = [], requests = [], denied = [], documents = [];
  const controlled = new Set();
  const postStart = s.result.api.length;
  let phase = 'warm', writes = 0;
  // Attach before navigation so even an immediate prefetch rejection is
  // observed. No event payload, reason, browser state or asset URL is logged.
  await page.addInitScript(() => {
    if (window.top !== window) return;
    const record = marker => console.debug('c02-lap-observed:' + marker);
    window.addEventListener('unhandledrejection', () => record('unhandled'), { passive: true });
    window.addEventListener('vite:preloadError', e => {
      setTimeout(() => record(e.defaultPrevented ? 'prevented' : 'preload'), 0);
    }, { passive: true });
    record('observer');
  });
  const consoleListener = message => {
    const key = /^c02-lap-observed:(observer|unhandled|prevented|preload)$/.exec(message.text())?.[1];
    if (key) events.push({ at: s.at(), phase, kind: key });
    if (message.type() === 'error' && phase === 'render' && expectedError.test(message.text())) {
      controlled.add(tag(message.text()));
    }
  };
  const onRequest = request => {
    if (request.method() === 'POST') writes++;
    if (request.isNavigationRequest() && request.frame() === page.mainFrame()) {
      documents.push({ at: s.at(), phase });
    }
  };
  const onResponse = response => {
    const url = new URL(response.url());
    if (!pattern(url)) return;
    const file = path.basename(url.pathname);
    requests.push({ at: s.at(), phase, file, status: response.status(),
      inBuild: fs.existsSync(path.join(s.lab.dist, 'assets', file)) });
  };
  const block = async route => {
    denied.push({ at: s.at(), phase });
    return route.fulfill({ status: 404, contentType: 'text/plain', body: 'Resource unavailable' });
  };
  const record = name => check(s, name, {
    events: [...events], documents: [...documents], requests: [...requests], denied: [...denied], writes,
    unhandled: events.filter(e => e.kind === 'unhandled').length,
    expectedConsole: s.result.errors.filter(e => e.type === 'console-error' && controlled.has(e.fingerprint)).length,
    otherErrors: s.result.errors.filter(e => e.type !== 'console-error' || !controlled.has(e.fingerprint)).length,
  });
  page.on('console', consoleListener);
  page.on('request', onRequest);
  page.on('response', onResponse);
  await page.route(pattern, block);
  try {
    const data = await reload(s, 'cold-read', () => page.goto(s.origin, { waitUntil: 'domcontentloaded' }));
    const saved = stored(s);
    const before = counters(s, 'cold-vs', data.run);
    assert.deepEqual(before, prior);
    const calls = posts(s);
    const current = fingerprint(data.run.victoryLap.currentOpponent);
    assert.deepEqual(checkpoint, current);
    assert.equal(before.lap.active, true);
    assert.equal(before.status, 'ACTIVE');
    await vs(s).waitFor();
    await page.getByText('本机测试队', { exact: true }).first().waitFor();
    await page.waitForTimeout(350);
    await s.shot('warmup-failed-still-vs');
    record('warmup');
    assert(await vs(s).isVisible());
    assert(!await fallback(s).isVisible());
    assert(requests.some(r => r.phase === 'warm' && r.status === 404 && r.inBuild));
    assert(events.some(e => e.phase === 'warm' && e.kind === 'observer'));
    assert(events.some(e => e.phase === 'warm' && e.kind === 'preload'));
    assert.deepEqual(stored(s), saved);
    phase = 'render';
    // The normal VS countdown runs. Chromium can cache the failed module
    // within one document, so two rejected imports may share one HTTP 404.
    await fallback(s).waitFor({ timeout: 12000 });
    await manual(s).waitFor();
    await button(page, '返回城镇').waitFor();
    const message = await page.getByRole('alert').filter({ hasText: '冒险页面资源加载失败' }).innerText();
    assert.match(message, /未保存|需要重打/);
    assert.doesNotMatch(message, /档案损坏|无法确认冒险记录|保存失败|TypeError|BattleArena-|https?:\/\//);
    assert(!await button(page, '重新读取进度').isVisible());
    assert(!await pending(s).isVisible());
    assert(!await submit(s).isVisible());
    assert(!await dialog(s).isVisible());
    await s.shot('render-load-failure');
    await page.waitForTimeout(550);
    record('failed-formal-load');
    assert(events.some(e => e.phase === 'render' && e.kind === 'preload'));
    assert(events.every(e => !['prevented', 'unhandled'].includes(e.kind)));
    assert.equal(documents.length, 1);
    assert.equal(requests.length, denied.length);
    assert(requests.every(r => r.inBuild && r.status === 404));
    assert.deepEqual(stored(s), saved);
    assert.deepEqual(counters(s), before);
    assert.equal(posts(s), calls);
    assert.equal(writes, 0);
    const reads = () => s.result.api.slice(postStart).filter(r => r.action === 'runs/current' && r.method === 'GET').length;
    assert.equal(reads(), 1);
    await page.unroute(pattern, block);
    phase = 'recovery';
    const recovered = await reload(s, 'manual-reload',
      () => s.tap(manual(s), 'restore-resources-and-reload'));
    const same = fingerprint(recovered.run.victoryLap.currentOpponent);
    assert.deepEqual(same, checkpoint);
    assert.deepEqual(counters(s, 'recovered-vs', recovered.run), before);
    assert.equal(reads(), 2);
    await vs(s).waitFor();
    await page.getByText('本机测试队', { exact: true }).first().waitFor();
    await available(s).waitFor({ timeout: 16000 });
    assert(!await fallback(s).isVisible());
    // The opening banner may still cover the upper field when moves become
    // interactive. Keep a second, unobstructed observation of the same fight.
    await button(page, '跳过首领出场动画').waitFor({ state: 'hidden', timeout: 12000 });
    const log = page.getByRole('tabpanel', { name: '战报' });
    assert.match(await log.innerText(), /本机测试队/);
    await s.shot('recovered-same-rival');
    await s.tap(available(s), 'select-after-recovery');
    await button(page, '出招').waitFor();
    await nextFrame(s);
    await s.shot('recovered-battle-input');
    assert(await button(page, '出招').isEnabled());
    assert(requests.some(r => r.phase === 'recovery' && r.status === 200 && r.inBuild));
    assert.equal(new Set(requests.map(r => r.file)).size, 1);
    assert.equal(documents.filter(d => d.phase === 'recovery').length, 1);
    assert(!s.result.api.slice(postStart).some(r => r.method === 'POST'));
    assert.equal(writes, 0);
    assert.deepEqual(stored(s), saved);
    assert.deepEqual(counters(s), before);
    check(s, 'asset-restored', { same, sameRun: true, automaticReload: false,
      reports: 0, automaticDefeat: false, canSelectMove: true, sameOpponent: true, reads: reads() });
  } finally {
    await page.unroute(pattern, block);
    page.off('console', consoleListener);
    page.off('request', onRequest);
    page.off('response', onResponse);
    if (s.result.checks) record('diagnostics-lap');
  }
  assert(events.some(e => e.phase === 'recovery' && e.kind === 'observer'));
  assert(!events.some(e => e.kind === 'prevented' || e.kind === 'unhandled'));
  assert(s.result.errors.every(e => e.type === 'console-error' && controlled.has(e.fingerprint)),
    'Unexpected rejection, page exception, crash or unrelated console error');
  s.confirmedControlledErrors = s.result.errors.length;
}

export const loadCases = { 'entry-lap-chunk': [390, lapChunk] };
