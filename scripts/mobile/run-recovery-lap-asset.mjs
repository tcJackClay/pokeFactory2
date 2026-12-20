// Extra V7 probe for the VS-card prefetch and the first use of its lazy view.
// Only the genuine BattleArena chunk request is refused. No code is injected.
import assert from 'node:assert/strict';
import { getBuildInfo, runScenario, tag, withMobileLab } from './harness.mjs';
import { button, check, nextFrame, reload, snapshot, start, stored } from './run-recovery-state.mjs';

async function test(s) {
  const pattern = url => url.origin === s.origin && /\/assets\/BattleArena-[\w-]+\.js$/.test(url.pathname);
  const allowed = new Set();
  const failures = [];
  const pageErrors = [];
  const documents = [];
  s.page.on('pageerror', e => pageErrors.push(e.name));
  s.page.on('request', r => { if (r.isNavigationRequest()) documents.push(s.at()); });
  s.page.on('console', m => {
    if (m.type() === 'error' && /冒险页面资源加载失败|BattleArena-|dynamically imported module|module script|preload/i.test(m.text()))
      allowed.add(tag(m.text()));
  });
  const block = async route => {
    const request = route.request();
    failures.push({ at: s.at(), resource: request.resourceType(), method: request.method() });
    await route.fulfill({ status: 404, contentType: 'text/plain', body: 'Resource unavailable' });
  };
  await s.page.route(pattern, block);
  try {
    await start(s, (run, _profile) => {
      // Only the opening state is controlled. No historical player is queried.
      const enemy = { ...structuredClone(run.party[0]), uid: 'controlled-lap-opponent' };
      Object.assign(run, { stage: 12, levelCap: 100, softLevelCap: 100, difficulty: 'AVERAGE',
        victoryLap: { active: true, streak: 0, cycle: 1, difficulty: 'AVERAGE', defeatedHistory: [],
          defeatedChampionIds: [], currentOpponent: { matchNumber: 1, score: 0, isSelfMirror: true,
            championId: 'controlled-local', nickname: '本机镜像', partySpeciesIds: [enemy.speciesId],
            enemyTeam: [enemy], equippedBadgeIds: [] } } });
      return ['controlled lap opener', 'one temporary mirror, no Hall of Fame player'];
    });
    const last = snapshot(s, 'before-prefetch-fallback');
    assert.equal(last.lap.match, 1);
    const atVsCard = s.at();
    const documentsAtCard = documents.length;
    const apiAtCard = s.result.api.length;
    await s.page.getByText('冒险页面资源加载失败', { exact: true }).waitFor({ timeout: 15000 });
    await button(s.page, '重新加载页面').waitFor();
    await button(s.page, '返回城镇').waitFor();
    const visible = await s.page.locator('body').innerText();
    assert.match(visible, /未保存|需要重打/);
    assert.doesNotMatch(visible, /档案损坏|同步存档|重新读取进度|还不能确定进度是否已保存|TypeError|BattleArena-|https?:\/\//);
    await s.shot('lap-resource-fallback');
    await nextFrame(s);
    check(s, 'lap-prefetch', { atVsCard, atFallback: s.at(), failures, pageErrors,
      documentsAtCard, documentsAfter: documents.length, observedConsoleCount: allowed.size });
    assert(failures.length >= 1 && failures.length <= 2);
    assert(failures[0].at <= atVsCard + 500, 'Did not block the prefetch during VS');
    assert(failures.every(r => r.method === 'GET' && r.resource === 'script'));
    assert.equal(documentsAtCard, documents.length);
    assert.deepEqual(pageErrors, []);
    assert(!s.result.api.slice(apiAtCard).some(r => r.method === 'POST'));
    assert.deepEqual(stored(s), last);
  } finally {
    await s.page.unroute(pattern, block);
  }
  const before = stored(s);
  const at = s.result.api.length;
  const [current, loaded] = await Promise.all([
    reload(s, 'manual-lap-refresh', () => s.tap(button(s.page, '重新加载页面'), 'manual-lap-refresh')),
    s.page.waitForResponse(r => pattern(new URL(r.url()))),
  ]);
  assert.equal(loaded.status(), 200);
  assert.equal(current.run.victoryLap.currentOpponent.matchNumber, before.lap.match);
  await button(s.page, '退出').waitFor({ timeout: 16000 });
  await button(s.page, '招式').waitFor();
  await s.shot('lap-restored');
  assert(!s.result.api.slice(at).some(r => r.method === 'POST'));
  assert.deepEqual(stored(s), before);
  assert.deepEqual(pageErrors, []);
  assert(s.result.errors.every(e => e.type === 'console-error' && allowed.has(e.fingerprint)));
  check(s, 'lap-resumed', { recoveredChunk: loaded.status(), sameOpponent: true, sameSavedState: true,
    automaticallySubmitted: false, pageErrors, expectedConsoleErrors: s.result.errors.length });
}

async function main() {
  const selected = process.argv.slice(2);
  assert.equal(selected.length, 1);
  const name = 'v3-lap-preload';
  if (selected[0] === '--list') return console.log(name);
  assert.match(selected[0], /^--build=[0-9a-f]{8}-[0-9a-f]{12}$/);
  const build = selected[0].slice(8);
  assert.equal(getBuildInfo().id, build);
  await withMobileLab({}, async lab => {
    assert.equal(lab.build.id, build);
    assert.equal(new URL(lab.origin).hostname, '127.0.0.1');
    await runScenario(lab, { task: 'B02', name, controlled: true,
      viewport: { width: 360, height: 640 } }, test);
  });
}
main().catch(e => {
  console.error(e.name, e.stack?.match(/(?:contest|run-recovery|observation|baseline)[\w-]*\.mjs:\d+:\d+/g));
  process.exitCode = 1;
});
