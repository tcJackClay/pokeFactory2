/**
 * B01 — only fresh, isolated local visitors. --before expects the old regression.
 * All state-changing actions go through the UI except the two explicitly
 * documented SQLite fixtures and the controlled storage/network faults.
 * No traces, video, reusable identity data, transfer codes or raw save files
 * appear in reports. Sensitive scenarios also omit automatic screenshots.
 */
import assert from 'node:assert/strict';
import { matchesApi, responseFor, urlFor } from './observation.mjs';
import fs from 'node:fs';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { withMobileLab, runScenario, runSummary, tag, ROOT } from './harness.mjs';
import { adoptStarter, embark, enterRoute, startBattle, observe } from './baseline.mjs';

const btn = (p, name) => p.getByRole('button', { name, exact: typeof name === 'string' });
const current = 'runs/current';
const newGuest = 'auth/guest';
const retry = p => btn(p, '重试');
const profilePath = 'profile';
const map = p => btn(p, '放弃');
const settings = p => btn(p, '系统设置');
const adoption = p => btn(p, /领取搭档/);
const reload = p => p.reload({ waitUntil: 'domcontentloaded' });
const go = (p, origin) => p.goto(origin, { waitUntil: 'domcontentloaded' });
const short = { width: 360, height: 640 };
const normal = { width: 390, height: 844 };
async function checkNotice(s, name, role = null, hasText = null) {
  const page = s.page;
  if (role) await page.getByRole(role).filter({ hasText }).waitFor();
  const box = await page.locator('.wf-shell > header').evaluate(header => {
    const main = header.parentElement.querySelector(':scope > main');
    const next = header.nextElementSibling;
    const note = next !== main ? next.getBoundingClientRect() : null;
    return {
      role: next === main ? null : next.getAttribute('role'),
      headerBottom: header.getBoundingClientRect().bottom,
      noticeTop: note?.top, noticeBottom: note?.bottom, mainTop: main.getBoundingClientRect().top,
      mainHeight: main.clientHeight,
    };
  });
  safeEvent(s, name, box);
  assert.equal(box.role, role);
  assert(box.mainHeight > 0);
  if (role) {
    assert(box.headerBottom <= box.noticeTop && box.noticeTop < box.noticeBottom && box.noticeBottom <= box.mainTop);
  } else {
    assert.equal(box.headerBottom, box.mainTop);
    assert.equal(await page.getByText(/训练家档案已创建|训练家档案已恢复/).count(), 0);
  }
}

const corruptions = {
  'wrong-id': profile => { profile.id = 'guest_wrong_test_identity'; },
  'null-mon': profile => { profile.safariMons = [null]; },
  'missing-ivs': profile => {
    const mon = profile.safariMons?.[0] ?? { speciesId: 'mudkip' };
    delete mon.ivs;
    profile.safariMons = [mon];
  },
  'invalid-shiny-list': profile => { profile.shinySafariSpeciesIds = 'mudkip'; },
};
const readIssues = [
  ['503', '档案读取失败'], ['401', '身份凭证已失效'], ['404', '暂时找不到档案'],
  ['offline', '档案读取失败'], ['missing', '档案信息不完整'],
  ...Object.keys(corruptions).map(kind => [kind, '档案信息不完整']),
  ['timeout', '连接超时'],
];

async function expectGate(page, title, timeout = 7000) {
  await page.getByRole('heading', { name: title, exact: true }).waitFor({ timeout });
  await page.getByRole('alert').waitFor();
  await retry(page).waitFor();
  await btn(page, '引继与备份').waitFor();
  assert(await retry(page).isEnabled());
  assert(!await adoption(page).isVisible() && !await map(page).isVisible());
}

function safeEvent(s, name, values = {}) {
  (s.result.checks ??= []).push({ at: s.at(), name, ...values });
  s.save();
}

async function identity(page) {
  // Keep both values in process memory only for exact equality comparisons.
  return page.evaluate(() => ({
    id: localStorage.getItem('rogue_profile_id'),
    cred: localStorage.getItem('rogue_profile_token'),
  }));
}

const unchanged = (a, b) => a.id === b.id && a.cred === b.cred;
const authCount = s => s.result.api.filter(r => r.action === 'auth/guest').length;

async function fresh(s, { sensitive = false } = {}) {
  const ui = sensitive ? { ...s, shot: async () => {} } : s;
  await adoptStarter(ui);
  const start = await embark(ui);
  const visitor = await identity(s.page);
  assert(visitor.id && visitor.cred && start.run.profileId === visitor.id);
  assert.equal(authCount(s), 1);
  return { start, visitor, expected: runSummary(start) };
}

async function checkRestored(s, visitor, expected, action) {
  const data = await observe(s.page, current, action, { visitor:visitor.id });
  await map(s.page).waitFor();
  const after = await identity(s.page);
  assert(unchanged(visitor, after), 'Stored identity changed during recovery');
  assert(data.run?.profileId === visitor.id, 'Run belongs to another visitor');
  assert.deepEqual(runSummary(data), expected, 'Restored state differs from the confirmed run');
  return tag(data.run.id);
}

async function countRows(lab, callback, writable = false) {
  const { DatabaseSync } = await import('node:sqlite');
  const own = fs.realpathSync(lab.dbPath);
  assert(path.dirname(lab.cwd) === path.join(ROOT, '.mobile-lab.local'));
  assert(/^run-[A-Za-z0-9]+$/.test(path.basename(lab.cwd)));
  assert.equal(own, path.join(lab.cwd, 'data', 'rogue.sqlite'));
  const db = new DatabaseSync(own, { readOnly: !writable });
  try { return callback(db); } finally { db.close(); }
}

function deferred() {
  const gate = Promise.withResolvers();
  return { done: gate.promise, release: gate.resolve };
}

async function injectRead(page, visitor, kind, origin) {
  const pathName = urlFor({ page, origin, visitor: visitor.id }, profilePath);
  const pending = deferred();
  let hits = 0;
  async function inject(route) {
    assert.equal(route.request().method(), 'GET');
    hits++;
    if (kind === 'timeout' || kind === 'late') {
      await pending.done;
      return route.continue().catch(() => {}); // Request can be aborted by the product.
    }
    if (kind === 'offline') return route.abort('internetdisconnected');
    if (Object.hasOwn(corruptions, kind)) {
      const response = await route.fetch({ maxRedirects: 0 });
      assert.equal(response.status(), 200);
      const payload = await response.json();
      assert(payload.profile?.id === visitor.id);
      corruptions[kind](payload.profile);
      return route.fulfill({ status: 200, json: payload });
    }
    if (kind === 'missing') return route.fulfill({ status: 200, json: { profile: { id: visitor.id } } });
    return route.fulfill({ status: Number(kind), json: { error: '本机读档异常模拟' } });
  }
  await page.route(pathName, inject);
  return {
    hits: () => hits,
    async restore() { pending.release(); await page.unroute(pathName, inject); },
  };
}

async function baseline503(s) {
  const { page, result } = s;
  const { visitor, expected } = await fresh(s);
  const fault = await injectRead(page, visitor, '503', s.origin);
  let data;
  try {
    data = await observe(page, current, () => reload(page), { newVisitor:true });
    await adoption(page).waitFor();
  } finally { await fault.restore(); }
  const replaced = await identity(page);
  const oldStillPresent = await countRows(s.lab, db => {
    const row = db.prepare('SELECT payload FROM runs WHERE profile_id = ?').get(visitor.id);
    return Boolean(row && tag(JSON.parse(row.payload).id) === expected.run);
  });
  safeEvent(s, 'pre-fix-regression', {
    probeOnly: true, original: tag(visitor.id), newIdentity: tag(replaced.id),
    replacedLocalIdentity: replaced.id !== visitor.id, guestPosts: authCount(s), oldStillPresent,
    newVisitorHasNoRun: !data.run, faultHits: fault.hits(),
  });
  assert.equal(fault.hits(), 1);
  assert(result.api.some(r => r.action === 'profile' && r.status === 503));
  assert(replaced.id && replaced.cred && replaced.id !== visitor.id && replaced.cred !== visitor.cred);
  assert(!data.run && oldStillPresent && authCount(s) === 2);
  await s.shot('after-503-new-guest');
}

async function readErrors(s) {
  const { page } = s;
  const { visitor, expected } = await fresh(s);
  await checkRestored(s, visitor, expected, () => reload(page));
  await checkNotice(s, 'silent-revisit');
  for (const [kind, title] of readIssues) {
    const fault = await injectRead(page, visitor, kind, s.origin);
    const apiStart = s.result.api.length;
    const begin = s.at();
    try {
      await reload(page);
      await expectGate(page, title, kind === 'timeout' ? 24000 : 7000);
      const ready = s.at() - begin;
      assert.equal(fault.hits(), 1);
      assert(unchanged(visitor, await identity(page)));
      assert.equal(authCount(s), 1);
      const api = s.result.api.slice(apiStart);
      const status = api.filter(r => r.action === 'profile').map(r => r.status);
      if (kind !== 'offline' && kind !== 'timeout') assert.deepEqual(status, [Number(kind) || 200]);
      assert(!api.some(r => r.action === 'runs/current'));
      assert(!s.result.errors.some(e => e.type === 'pageerror' || e.type === 'crash'));
      await s.shot('error-' + kind);
      safeEvent(s, 'blocked-' + kind, { retained: true, title, status, errorReadyMs: ready, hitCount: fault.hits() });
    } finally { await fault.restore(); }
    const restored = await checkRestored(s, visitor, expected, () => s.tap(retry(page), 'retry-' + kind));
    await checkNotice(s, 'notice-' + kind, 'status', '训练家档案已恢复');
    assert.equal(authCount(s), 1);
    safeEvent(s, 'restored-' + kind, { restored, originalProfile: tag(visitor.id), match: true });
  }
  await s.shot('recovered-map');
  await s.tap(settings(page), 'open-settings-after-recovery');
  await beginReset(page).waitFor();
  await checkNotice(s, 'settings-after-recovery', 'status', '训练家档案已恢复');
  await s.shot('recovered-settings');
}

async function firstLaunch(s) {
  const { page, origin, context } = s;
  const peer = await context.newPage();
  await Promise.all([page, peer].map(p => observe(p, current, () => go(p, origin))));
  await Promise.all([page, peer].map(p => adoption(p).waitFor()));
  const [a, b] = await Promise.all([identity(page), identity(peer)]);
  assert(a.id && a.cred && unchanged(a, b));
  await checkNotice(s, 'silent-first-visit');
  assert.equal(authCount(s), 1);
  safeEvent(s, 'concurrent-first-load', { sameVisitor: true, guestPosts: authCount(s), locks: await page.evaluate(() => !!navigator.locks) });
  await peer.close();
  await s.shot('first-visitor');
}

async function legacy(s, fault = null) {
  // A synthetic pre-token fixture only. Never read or change any other profile.
  const { page } = s;
  const { visitor, expected } = await fresh(s);
  const legacyId = 'guest_' + randomBytes(6).toString('hex');
  await countRows(s.lab, db => {
    const profile = JSON.parse(db.prepare('SELECT payload FROM profiles WHERE id=?').get(visitor.id).payload);
    const run = JSON.parse(db.prepare('SELECT payload FROM runs WHERE profile_id=?').get(visitor.id).payload);
    assert(profile.id === visitor.id && run.profileId === visitor.id);
    const now = new Date().toISOString();
    db.prepare('INSERT INTO profiles (id,payload,updated_at) VALUES(?,?,?)')
      .run(legacyId, JSON.stringify({ ...profile, id: legacyId }), now);
    db.prepare('INSERT INTO runs (profile_id,payload,updated_at) VALUES(?,?,?)')
      .run(legacyId, JSON.stringify({ ...run, profileId: legacyId }), now);
  }, true);
  await page.evaluate(id => {
    localStorage.setItem('rogue_profile_id', id);
    localStorage.removeItem('rogue_profile_token');
  }, legacyId);
  const bindingCount = () => countRows(s.lab, db =>
    db.prepare('SELECT COUNT(*) AS n FROM profile_tokens WHERE profile_id=?').get(legacyId).n);
  assert.equal(await bindingCount(), 0);
  let reads = 0;
  page.on('request', request => {
    if (matchesApi(request, { ...s, visitor: legacyId }, profilePath)) reads++;
  });
  const apiStart = s.result.api.length;
  let issued;
  let data;
  if (fault) {
    const setMode = await installStorageFaults(page);
    await setMode(fault);
    if (fault === 'readonly') {
      await reload(page);
    } else {
      issued = await observe(page, profilePath, () => reload(page), { visitor:legacyId });
      assert(issued.profile.id === legacyId && issued.authToken);
    }
    await expectGate(page, '本机存储不可用');
    await page.getByRole('alert').filter({ hasText: /保留此页面/ }).waitFor();
    const before = await identity(page);
    assert(before.id === legacyId && !before.cred);
    const expectedReads = fault === 'readonly' ? 0 : 1;
    const bindings = await bindingCount();
    assert.equal(bindings, expectedReads);
    assert.equal(reads, expectedReads);
    assert.equal(authCount(s), 1);
    assert(!s.result.api.slice(apiStart).some(r => r.action === 'runs/current'));
    const writeBlocked = await page.evaluate(() => sessionStorage.getItem('blockedWrite') === 'yes');
    assert(writeBlocked);
    await s.shot('legacy-' + fault + '-blocked');
    safeEvent(s, 'legacy-' + fault + '-blocked', { reads, bindings, sameId: true, writeBlocked });
    await setMode('');
  }
  // A failed preflight should now perform one GET. After a failed write the
  // original response must still be usable in the same tab without a new GET.
  const resume = () => fault ? s.tap(retry(page), 'retry-legacy-' + fault) : reload(page);
  if (!issued) {
    data = await observe(page, current, async () => {
      issued = await observe(page,profilePath,resume,{ visitor:legacyId });
    }, { visitor:legacyId });
  } else {
    data = await observe(page, current, resume, { visitor:legacyId });
  }
  await map(page).waitFor();
  const next = await identity(page);
  assert(next.id === legacyId && next.cred && next.cred !== visitor.cred);
  if (fault) await checkNotice(s, 'legacy-notice', 'status', '训练家档案已恢复');
  assert(issued.profile.id === legacyId && next.cred === issued.authToken);
  assert(data.run.profileId === legacyId);
  assert.deepEqual(runSummary(data), expected);
  assert.equal(reads, 1);
  assert.equal(await bindingCount(), 1);
  safeEvent(s, 'legacy-bound', { fault, reads, bindings: 1, sameIssuedCredential: true, restoredRun: expected.run });
  await checkRestored(s, next, expected, () => reload(page));
  assert.equal(reads, 2);
  assert.equal(authCount(s), 1);
  safeEvent(s, 'legacy-bootstrap', { restored: true, newBindingStable: true, profile: tag(next.id), fixture: 'temporary pre-token visitor' });
  await s.shot('legacy-recovered');
}

const beginReset = p => btn(p, '新建档案');
const confirmReset = p => btn(p, '确认新档');

async function openReset(s, page) {
  await s.tap(settings(page), 'open-settings');
  await s.tap(beginReset(page), 'open-reset');
  await confirmReset(page).waitFor();
}

async function resetProfile(s) {
  const { page } = s;
  const { visitor, expected } = await fresh(s);
  await checkNotice(s, 'silent-map');
  await openReset(s, page);
  await checkNotice(s, 'silent-settings');
  await s.shot('new-guest-confirmation');
  await s.tap(btn(page, '取消'), 'cancel-reset');
  await beginReset(page).waitFor();
  assert(unchanged(visitor, await identity(page)));
  assert.equal(authCount(s), 1);
  safeEvent(s, 'cancel-reset', { sameVisitor: true, extraGuestPosts: 0 });

  await s.tap(beginReset(page), 'reopen-reset');
  const deny = route => route.fulfill({ status: 503, json: { error: '本机模拟新建失败' } });
  const guestPath = urlFor(s, newGuest);
  await page.route(guestPath, deny);
  try {
    const [reply] = await Promise.all([
      page.waitForResponse(responseFor(s, newGuest)),
      s.tap(confirmReset(page), 'confirm-reset-offline'),
    ]);
    assert.equal(reply.status(), 503);
    await checkNotice(s, 'create-failed', 'alert', /新建档案失败.*没有切换本机档案/);
    assert(unchanged(visitor, await identity(page)));
    await s.shot('reset-failed');
  } finally { await page.unroute(guestPath, deny); }
  await checkRestored(s, visitor, expected, () => reload(page));
  assert.equal(authCount(s), 2);
  safeEvent(s, 'failed-reset', { sameVisitor: true, originalRun: expected.run });

  await openReset(s, page);
  const data = await observe(page, current, () => s.tap(confirmReset(page), 'confirm-reset-online'), { newVisitor:true });
  await adoption(page).waitFor();
  await checkNotice(s, 'explicit-reset', 'status', '训练家档案已创建');
  await s.shot('explicit-reset-success');
  await s.tap(adoption(page), 'claim-after-reset');
  await btn(page, /精灵球\s*1/).waitFor();
  const next = await identity(page);
  assert(next.id && next.cred && next.id !== visitor.id && next.cred !== visitor.cred);
  assert(!data.run);
  const following = await observe(page, current, () => reload(page));
  await adoption(page).waitFor();
  assert(!following.run && unchanged(next, await identity(page)));
  assert.equal(authCount(s), 3);
  safeEvent(s, 'confirmed-reset', { switched: true, emptyRun: true, stableAfterReload: true });
  await s.shot('new-guest-ready');
}

async function denyBypass(s, stage) {
  const { page } = s;
  const entries = [];
  for (const name of ['冒险', '城镇', '原野', '训练家档案']) {
    const button = btn(page, name);
    const state = !await button.isVisible() ? 'hidden' : !await button.isEnabled() ? 'disabled'
      : await button.evaluate(el => {
          const box = el.getBoundingClientRect();
          return el.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2))
            ? 'reachable' : 'occluded';
        });
    if (state === 'reachable') {
      await s.tap(button, stage + '-entry-' + entries.length);
      assert(!await btn(page, /领取搭档|出发冒险|创建训练家档案/).first().isVisible());
    }
    entries.push({ name, state });
    assert.equal(authCount(s), 1);
  }
  safeEvent(s, stage + '-entry-guards', { entries, guestPosts: authCount(s) });
}

async function lateRead(s) {
  const { page, context, origin } = s;
  const { visitor } = await fresh(s);
  const peer = await context.newPage();
  const data = await observe(peer, current, () => go(peer, origin));
  assert(data.run?.profileId === visitor.id);
  await map(peer).waitFor();

  const denied = await injectRead(page, visitor, '503', origin);
  try {
    await reload(page);
    await expectGate(page, '档案读取失败');
    await denyBypass(s, 'error');
  } finally { await denied.restore(); }

  await openReset(s, peer);
  const pending = await injectRead(page, visitor, 'late', origin);
  try {
    await Promise.all([page.waitForRequest(req => matchesApi(req, { page, origin, visitor: visitor.id }, profilePath)), reload(page)]);
    await page.getByRole('status').filter({ hasText: /正在读取档案/ }).waitFor();
    assert.equal(pending.hits(), 1);
    await denyBypass(s, 'loading');
    await s.shot('pending-read');
    await observe(peer, current, () => s.tap(confirmReset(peer), 'peer-confirm-reset'), { newVisitor:true });
    await adoption(peer).waitFor();
  } finally { await pending.restore(); }
  const next = await identity(peer);
  assert(next.id && next.id !== visitor.id && next.cred && next.cred !== visitor.cred);
  await page.getByRole('heading', { name: '其他页面已切换档案', exact: true }).waitFor();
  await btn(page, '重新加载').waitFor();
  await s.shot('visitor-changed-elsewhere');
  assert(unchanged(next, await identity(page)));
  assert(!(await map(page).isVisible()));
  const back = await observe(page, current, () => s.tap(btn(page, '重新加载'), 'accept-peer-switch'), { visitor:next.id });
  await adoption(page).waitFor();
  assert(!back.run && unchanged(next, await identity(page)));
  const reloaded = await observe(page, current, () => reload(page));
  await adoption(page).waitFor();
  assert(!reloaded.run && unchanged(next, await identity(page)));
  assert.equal(authCount(s), 2);
  safeEvent(s, 'late-read-after-reset', { keptExplicitSwitch: true, unexpectedGuests: 0, oldReadHits: pending.hits() });
  await peer.close();
}

async function installStorageFaults(page) {
  // A full local quota blocks writes before first issuance. The targeted
  // failure instead allows preflight and fails only when saving the reply.
  await page.addInitScript(() => {
    const get = Storage.prototype.getItem;
    const set = Storage.prototype.setItem;
    Storage.prototype.getItem = function (key) {
      if (this === localStorage && key === 'rogue_profile_id' && get.call(sessionStorage, 'testFault') === 'read') {
        throw new DOMException('Isolated read failure', 'SecurityError');
      }
      return get.call(this, key);
    };
    Storage.prototype.setItem = function (key, value) {
      const mode = get.call(sessionStorage, 'testFault');
      if (this === localStorage && (mode === 'readonly' || (key === 'rogue_profile_token' && mode === 'write'))) {
        set.call(sessionStorage, 'blockedWrite', 'yes');
        throw new DOMException('Isolated write failure', 'QuotaExceededError');
      }
      return set.call(this, key, value);
    };
  });
  return mode => page.evaluate(mode => {
    sessionStorage.removeItem('blockedWrite');
    sessionStorage.setItem('testFault', mode);
  }, mode);
}

async function storageFaults(s) {
  const { page } = s;
  const { visitor, expected } = await fresh(s);
  const setMode = await installStorageFaults(page);
  await setMode('read');
  await reload(page);
  await expectGate(page, '本机存储不可用');
  await s.shot('storage-read-failed');
  await setMode('');
  assert(unchanged(visitor, await identity(page)));
  await checkRestored(s, visitor, expected, () => s.tap(retry(page), 'retry-storage-read'));
  assert.equal(authCount(s), 1);
  safeEvent(s, 'read-failure', { sameVisitor: true, restored: true });

  await page.evaluate(() => localStorage.removeItem('rogue_profile_id'));
  await reload(page);
  await expectGate(page, '档案信息不完整');
  const partial = await identity(page);
  assert(!partial.id && partial.cred === visitor.cred);
  assert.equal(authCount(s), 1);
  await s.shot('incomplete-identity');
  await page.evaluate(id => localStorage.setItem('rogue_profile_id', id), visitor.id);
  await checkRestored(s, visitor, expected, () => reload(page));
  safeEvent(s, 'incomplete-identity', { noSilentCreation: true });

  await openReset(s, page);
  await setMode('write');
  await observe(page, newGuest, () => s.tap(confirmReset(page), 'reset-storage-write-blocked'));
  await checkNotice(s, 'save-failed', 'alert', /新档案已创建.*本机存储不可用.*重试保存/);
  await s.shot('storage-write-failed');
  await setMode('');
  assert(unchanged(visitor, await identity(page)), 'Could not roll back partial identity write');
  await checkRestored(s, visitor, expected, () => reload(page));
  assert.equal(authCount(s), 2);
  safeEvent(s, 'write-failure', { sameVisitor: true, restored: true, serverGuestCreated: true });
}

async function backupTab(s) {
  await s.tap(btn(s.page, '训练家档案'), 'open-profile');
  await s.tap(s.page.getByRole('tab', { name: /引继与备份/ }), 'open-backup');
  await btn(s.page, '文件恢复').waitFor();
}

async function exportOriginal(s) {
  const { page } = s;
  await backupTab(s);
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    s.tap(btn(page, /导出\s*\.json/), 'export-backup'),
  ]);
  try {
    const bytes = [];
    for await (const chunk of await download.createReadStream()) bytes.push(chunk);
    return Buffer.concat(bytes);
  } finally {
    await download.delete();
  }
}

async function selectFile(s, buffer) {
  const { page } = s;
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    s.tap(btn(page, '文件恢复'), 'open-file-picker'),
  ]);
  await chooser.setFiles({ name: 'isolated-profile.json', mimeType: 'application/json', buffer });
  await page.getByText('确认恢复本地存档', { exact: true }).waitFor();
  await page.getByText('官方签名存档', { exact: true }).waitFor();
  await page.getByText(/包含局内冒险进度/).waitFor();
}

async function restoreFile(s, buffer, owner, expected, same) {
  const { page } = s;
  await selectFile(s, buffer);
  const before = await identity(page);
  const imported = await observe(page, 'profile/import', () => s.tap(btn(page, '确认恢复'), 'confirm-file'));
  assert(imported.ok && imported.verifiedSignature);
  assert((imported.profile.id === owner.id) === same);
  if (!same) assert(imported.profile.id !== before.id);
  await checkNotice(s, same ? 'file-restored' : 'file-copied', 'status', same ? '已成功恢复本地存档' : /已恢复为独立副本.*原榜单.*引继码/);
  const after = await identity(page);
  assert(after.id === imported.profile.id && after.cred && after.cred === imported.authToken);
  if (same) assert(unchanged(owner, after));
  await checkRestored(s, after, expected, () => reload(page));
  safeEvent(s, same ? 'same-visitor-file' : 'independent-file-copy', {
    serverVerified: true, originalProfile: tag(owner.id), restoredProfile: tag(after.id),
    originalIdRetained: after.id === owner.id, restoredRun: expected.run,
  });
  return after;
}

async function unboundRecovery(s, visitor) {
  // A real 401 from the isolated backend. Only the local copy of this
  // disposable visitor's credential is removed, never a server binding.
  const { page } = s;
  const count = authCount(s);
  await page.evaluate(() => localStorage.removeItem('rogue_profile_token'));
  const [reply] = await Promise.all([
    page.waitForResponse(responseFor({ ...s, visitor: visitor.id }, profilePath)),
    reload(page),
  ]);
  assert.equal(reply.status(), 401);
  await expectGate(page, '身份凭证已失效');
  const unbound = await identity(page);
  assert(unbound.id === visitor.id && !unbound.cred);
  await s.tap(btn(page, '引继与备份'), 'open-recovery-after-401');
  await page.getByRole('heading', { name: '引继与备份', exact: true }).waitFor();
  await btn(page, '文件恢复').waitFor();
  assert(!(await btn(page, '创建训练家档案').isVisible()));
  assert.equal(authCount(s), count);
  safeEvent(s, 'real-401', { retainedId: true, extraGuestPosts: 0, recoveryReachable: true });
}

async function backupRecovery(s) {
  const { page } = s;
  const { visitor, expected } = await fresh(s, { sensitive: true });
  const buffer = await exportOriginal(s);
  try {
    const file = JSON.parse(buffer.toString('utf8'));
    assert(file.profile.id === visitor.id && tag(file.activeRun.id) === expected.run);
    assert(file.signature && !file.authToken);
    await selectFile(s, buffer);
    await s.tap(btn(page, '取消'), 'cancel-file');
    await btn(page, '确认恢复').waitFor({ state: 'hidden' });
    assert(!s.result.api.some(r => r.action === 'profile/import'));
    assert(unchanged(visitor, await identity(page)));
    safeEvent(s, 'cancel-file', { noImportSubmitted: true, sameVisitor: true });
    await restoreFile(s, buffer, visitor, expected, true);

    await backupTab(s);
    const issued = await observe(page, 'profile/transfer-code', () => s.tap(btn(page, '生成引继码'), 'issue-transfer'));
    assert(issued.ok && issued.code);
    // Switch explicitly to a separate guest. Do not retain the original
    // credential in browser storage while testing the other-ID restore.
    await openReset(s, page);
    await observe(page, current, () => s.tap(confirmReset(page), 'confirm-new-visitor'), { newVisitor:true });
    await adoption(page).waitFor();
    const separate = await identity(page);
    assert(separate.id && separate.id !== visitor.id && separate.cred && separate.cred !== visitor.cred);
    await unboundRecovery(s, separate);
    const copy = await restoreFile(s, buffer, visitor, expected, false);

    await unboundRecovery(s, copy);
    await s.tap(btn(page, '输入引继码'), 'enter-transfer');
    await page.getByPlaceholder(/例如 ER/).fill(issued.code);
    const found = await observe(page, 'profile/transfer-preview', () => s.tap(btn(page, '核验'), 'preview-transfer'));
    assert(found.ok && found.preview.profileId === visitor.id && found.preview.hasActiveRun);
    assert((await identity(page)).id === copy.id);
    const restored = await observe(page, 'profile/transfer-redeem', () => s.tap(btn(page, /^确认继承/), 'confirm-transfer'));
    assert(restored.ok && restored.profile.id === visitor.id && restored.hasActiveRun);
    await checkNotice(s, 'transfer-success', 'status', '已继承原训练家档案');
    await checkRestored(s, visitor, expected, () => reload(page));
    assert.equal(authCount(s), 2);
    safeEvent(s, 'transfer', { previewOriginal: true, originalProfile: tag(visitor.id), restoredRun: expected.run, extraGuestPosts: 0 });
  } finally {
    buffer.fill(0);
  }
}

async function leaderboard(s, difficulty) {
  const { page, lab } = s;
  const { visitor, expected } = await fresh(s);
  const rows = () => countRows(lab, db =>
    db.prepare('SELECT difficulty FROM leaderboard WHERE profile_id=?').all(visitor.id).map(r => r.difficulty));
  const before = await rows();
  assert.deepEqual(before, []);
  // Force a short, repeatable loss without changing the settlement, score, or
  // board itself. Play the encounter and settle through the real client.
  await countRows(lab, db => {
    const run = JSON.parse(db.prepare('SELECT payload FROM runs WHERE profile_id=?').get(visitor.id).payload);
    assert(run.profileId === visitor.id && tag(run.id) === expected.run && !run.settlement);
    run.difficulty = difficulty;
    run.party = [{
      ...run.party[0], currentHp: 1,
      moves: [{ id: 'memento', name: 'Memento', type: 'Dark', category: 'Status', target: 'normal',
        basePower: 0, accuracy: 100, pp: 10, maxPp: 10 }],
    }];
    assert.equal(db.prepare('UPDATE runs SET payload=? WHERE profile_id=?').run(JSON.stringify(run), visitor.id).changes, 1);
  }, true);
  const data = await observe(page, current, () => reload(page));
  await map(page).waitFor();
  assert(data.run.difficulty === difficulty && data.run.party[0].moves[0].id === 'memento');
  safeEvent(s, 'controlled-party', { difficulty, hp: 1, partySize: 1, move: 'memento', before });
  await enterRoute(s, data);
  await startBattle(s);
  const move = page.locator('section button[aria-pressed]').filter({ hasText: /\d+\/\d+/ }).first();
  const finish = btn(page, /^结算冒险/);
  for (let i = 0; i < 4; i++) {
    await finish.or(move.and(page.locator(':enabled'))).first().waitFor();
    if (await finish.isVisible()) break;
    await s.tap(move, 'select-memento');
    await s.tap(btn(page, '出招'), 'confirm-memento');
    await btn(page, '出招').waitFor({ state: 'hidden' });
  }
  await finish.waitFor();
  await s.shot('controlled-outcome');
  const settled = await observe(page, 'runs/sync-route-step', () => s.tap(finish, 'settle-defeat'));
  assert(settled.run.status === 'DEFEAT' && settled.run.settlement && settled.run.difficulty === difficulty);
  await page.getByText('城镇奖励', { exact: true }).waitFor();
  await s.shot('settled');
  const after = await rows();
  assert.deepEqual(after, difficulty === 'EASY' ? [] : [difficulty]);
  const reloaded = await observe(page, current, () => reload(page));
  assert(reloaded.run?.status === 'DEFEAT' && reloaded.run.settlement);
  const afterReload = await rows();
  assert.deepEqual(afterReload, after);
  assert(unchanged(visitor, await identity(page)));
  assert.equal(authCount(s), 1);
  safeEvent(s, 'leaderboard-after-settlement', { difficulty, before, after, afterReload, result: 'DEFEAT' });
}

const before = [{ name: 'before-503', viewport: short, run: baseline503 }];
const after = [
  { name: 'read-360', viewport: short, run: readErrors },
  { name: 'read-390', viewport: normal, run: readErrors },
  { name: 'first-launch', viewport: short, run: firstLaunch, controlled: false },
  { name: 'legacy', viewport: normal, run: legacy },
  { name: 'legacy-readonly', viewport: short, run: s => legacy(s, 'readonly') },
  { name: 'legacy-write-retry', viewport: normal, run: s => legacy(s, 'write') },
  { name: 'reset', viewport: short, run: resetProfile },
  { name: 'late-read', viewport: normal, run: lateRead },
  { name: 'storage', viewport: short, run: storageFaults },
  { name: 'backup', viewport: normal, run: backupRecovery, sensitive: true },
  { name: 'rank-easy', viewport: short, run: s => leaderboard(s, 'EASY') },
  { name: 'rank-average', viewport: normal, run: s => leaderboard(s, 'AVERAGE') },
];

async function main(args) {
  assert(args.every(a => ['--before', '--smoke', '--list'].includes(a) || a.startsWith('--only=')));
  const smoke = args.includes('--smoke');
  const selected = args.find(a => a.startsWith('--only='))?.slice(7);
  const list = args.includes('--before') ? before : after;
  if (args.includes('--list')) {
    console.log('Pre-fix probe (--before):', before.map(row => row.name).join(', '));
    console.log('Post-fix suite:', after.map(row => row.name).join(', '));
    return;
  }
  assert(selected == null || list.some(row => row.name === selected));
  const failures = [];
  for (const row of list.filter(item => selected == null || selected === item.name)) {
    const { run, ...options } = row;
    try {
      await withMobileLab({ smoke }, async lab => {
        console.log(row.name, lab.build.id, smoke ? '(smoke)' : args.includes('--before') ? '(regression probe only)' : '(acceptance)');
        await runScenario(lab, { task: 'B01', video: false, controlled: true, ...options }, run);
      });
    } catch (error) {
      // Playwright errors may include URL paths, rendered profile IDs or file
      // contents. A source line plus the harness's last step are sufficient.
      const line = error.stack?.match(/profile-recovery\.mjs:(\d+):/)?.[1];
      console.error(row.name, error.name, 'at script line', line ?? '?');
      failures.push(row.name);
    }
  }
  if (failures.length) {
    console.error('Incomplete:', failures.join(', '));
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch(error => {
    console.error(error.name, 'Use --list for available scenarios.');
    process.exitCode = 1;
  });
}
