// Browser boundaries beyond a single mounted page. Every tab belongs to the
// same synthetic guest. The signed download used to restore the same profile
// is transient, immediately deleted, never included in a screenshot or report.
import assert from 'node:assert/strict';
import * as harness from './harness.mjs';
const { tag } = harness;
import { button, nav, nextFrame, start } from './run-recovery-state.mjs';
import { ledger } from './action-state.mjs';
import { revisionTag } from './action-protocol.mjs';
import { watchAction } from './action-network.mjs';
import { assertVisitor, perform, readPair, refresh, series } from './action-control.mjs';
import { fresh, safariBuy } from './action-economy.mjs';

const writes = s => s.result.api.filter(row => row.method === 'POST');
const ready = s => button(s.page, '重新读取进度');
const delivered = s => s.page.getByText(/已购入 原野球/).first();

async function noStorage(s) {
  await fresh(s);
  const spec = await safariBuy(s);
  const before = ledger(s);
  await s.page.evaluate(() => {
    const write = Storage.prototype.setItem;
    let blocked = 0;
    Storage.prototype.setItem = function (k, v) {
      if (this === localStorage) {
        blocked++;
        throw new DOMException('Isolated quota limit', 'QuotaExceededError');
      }
      return write.call(this, k, v);
    };
    window.restoreIsolatedWrites = () => {
      Storage.prototype.setItem = write;
      delete window.restoreIsolatedWrites;
      return blocked;
    };
  });
  const requests = [];
  const observePost = req => {
    if (req.method() === 'POST' && new URL(req.url()).origin === s.origin) requests.push(s.at());
  };
  s.page.on('request', observePost);
  try {
    await s.tap(spec.control, 'write-quota-full');
    await s.page.getByText(/存储|空间不足|本机.*无法保存|无法记录|不能保存/).first().waitFor();
    await s.page.getByText(/尚未提交/).first().waitFor();
    await s.shot('storage-unavailable');
    assert.deepEqual(ledger(s), before);
    await assertVisitor(s);
  } finally {
    s.page.off('request', observePost);
    const blocked = await s.page.evaluate(() => window.restoreIsolatedWrites());
    s.result.writeFault = { blocked, attemptedPosts: requests.length };
    assert(blocked > 0);
    assert.equal(requests.length, 0);
  }
  await refresh(s, 'restored-storage');
  await perform(s, await safariBuy(s), 'single');
  await refresh(s, 'after-storage-recovery');
}

async function openPeer(s, sensitive = false) {
  const page = await s.context.newPage();
  await Promise.all([
    page.waitForResponse(r => r.url() === s.origin + '/api/runs/current/' + encodeURIComponent(s.visitor)),
    page.goto(s.origin, { waitUntil: 'domcontentloaded' }),
  ]);
  await nextFrame({ page });
  if (sensitive) assert(s.result.privacy?.sensitive);
  const peer = { ...s, page, shot: label => s.shot(label, page) };
  await assertVisitor(peer);
  return peer;
}

async function backupConfirmation(peer) {
  const { page, tap } = peer;
  const { privacy } = peer.result;
  assert(privacy.sensitive && !privacy.video);
  await tap(button(page, '训练家档案'), 'open-profile');
  await tap(page.getByRole('tab', { name: /引继与备份/ }), 'backup-tab');
  const [download] = await Promise.all([
    page.waitForEvent('download'), tap(button(page, /导出\s*\.json/), 'download-before-sale'),
  ]);
  const parts = [];
  let bytes;
  try {
    try {
      for await (const part of await download.createReadStream()) parts.push(part);
      bytes = Buffer.concat(parts);
    } finally {
      for (const part of parts) part.fill(0);
      await download.delete();
      privacy.tempDownloadDeleted = true;
    }
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), tap(button(page, '文件恢复'), 'select-file')]);
    await chooser.setFiles({ name: 'isolated-b03.json', mimeType: 'application/json', buffer: bytes });
    await page.getByText('官方签名存档', { exact: true }).waitFor();
    await button(page, '确认恢复').waitFor();
  } finally {
    bytes?.fill(0);
    privacy.bufferCleared = !!bytes && bytes.every(n => n === 0) && parts.every(p => p.every(n => n === 0));
    peer.save();
  }
}
async function switchConfirmation(peer) {
  await peer.tap(button(peer.page, '系统设置'), 'open-settings');
  await peer.tap(button(peer.page, '新建档案'), 'new-guest-intent');
  await button(peer.page, '确认新档').waitFor();
}

// Prepare the second tab before the old operation. Change identity or import
// only through the page. A late successful HTTP reply is then released.
async function heldAcross(s, kind) {
  const restore = kind === 'restore-same', reset = kind === 'switch-guest';
  if (restore) await start(s);
  else await fresh(s);
  const spec = await safariBuy(s);
  const peer = kind === 'switch-page' ? null : await openPeer(s, restore);
  if (restore) await backupConfirmation(peer);
  if (reset) await switchConfirmation(peer);
  await s.page.bringToFront();
  const mark = writes(s).length;
  const watch = await watchAction(s, spec, 'held');
  const { t } = watch;
  t.boundary = kind;
  let expected, nextGuest;
  try {
    t.taps.push({ at: s.at(), target: 'safari-purchase' });
    await s.tap(spec.control, 'purchase-with-held-reply');
    await watch.started();
    await s.shot('held-after-commit');
    assert.equal(t.committed.profile.money - t.before.profile.money, -150);
    expected = t.committed;
    if (peer) await peer.page.bringToFront();
    if (restore) {
      const [res] = await Promise.all([
        peer.page.waitForResponse(s.origin + '/api/profile/import'),
        peer.tap(button(peer.page, '确认恢复'), 'restore-before-old-reply'),
      ]);
      const data = await res.json();
      assert(res.ok() && data.verifiedSignature && data.profile.id === s.visitor);
      assert.deepEqual(ledger(s), t.before);
      const restored = watch.inspect();
      assert.equal(restored.count, 0);
      assert.notEqual(restored.revision, t.posts[0].revision);
      assert.notEqual(restored.revision, t.prior.revision);
      assert.equal(restored.revision, revisionTag(res.headers()['x-action-revision']));
      t.afterRestore = restored;
      t.restoreVerified = true;
      expected = t.before;
      await assertVisitor(peer);
    } else if (reset) {
      await peer.tap(button(peer.page, '确认新档'), 'confirm-new-guest');
      await button(peer.page, /领取搭档/).waitFor();
      const id = await peer.page.evaluate(() => localStorage.getItem('rogue_profile_id'));
      assert(id && id !== s.visitor);
      nextGuest = tag(id);
      t.nextGuest = nextGuest;
      await peer.shot('new-guest-ready');
      await s.page.getByText('其他页面已切换档案', { exact: true }).waitFor();
    } else if (peer) {
      await ready(peer).waitFor();
      await peer.shot('peer-awaits-decision');
      assert.equal(writes(s).length, mark);
      assert.equal(t.posts.length, 1);
    } else {
      await s.tap(nav(s, '城镇'), 'leave-safari-before-delivery');
      await nav(s, '城镇').and(s.page.locator('[aria-current="page"]')).waitFor();
      await s.shot('away-before-delivery');
    }
    assert.deepEqual(ledger(s), expected);
    // route.fulfill resolves before Chromium's response event in some runs.
    // Wait for the original operation on this tab, not another tab's POST.
    t.beforeLateReply = s.at();
    const late = s.page.waitForResponse(r => r.request().method() === 'POST' &&
      harness.actionName(r.url()) === spec.action &&
      tag(r.request().headers()['x-action-id']) === t.posts[0].key);
    watch.release();
    const response = await late;
    assert.equal(response.status(), 200);
    assert.equal(revisionTag(response.headers()['x-action-revision']), t.posts[0].revision);
    assert.equal(await response.finished(), null);
    t.lateReceivedAt = s.at();
  } finally { await watch.close(); }
  await s.page.bringToFront();
  await nextFrame(s);
  assert.deepEqual(ledger(s), expected);
  if (restore || reset || !peer) assert(!await delivered(s).isVisible());
  await s.shot('after-late-reply');
  if (reset) {
    const actual = await s.page.evaluate(() => localStorage.getItem('rogue_profile_id'));
    assert.equal(tag(actual), nextGuest);
    assert.equal(s.result.api.filter(r => r.action === 'auth/guest').length, 2);
    await s.page.reload({ waitUntil: 'domcontentloaded' });
    await button(s.page, /领取搭档/).waitFor();
    assert.equal(tag(await s.page.evaluate(() => localStorage.getItem('rogue_profile_id'))), nextGuest);
    assert.equal(s.result.api.filter(r => r.action === 'auth/guest').length, 2);
    await s.shot('still-new-guest');
    await peer.page.close();
  } else {
    if (peer) await peer.page.close();
    await assertVisitor(s);
    const current = ready(s);
    if (await current.isVisible()) {
      await readPair(s, 'peer-rechecked', () => s.tap(current, 'read-current-progress'), expected);
    }
    await refresh(s, 'after-navigation');
    const next = await safariBuy(s);
    await next.ui(expected);
    await perform(s, next, 'single', 'new-action');
    await refresh(s, 'after-new-action');
  }
  assert.deepEqual(s.result.errors, []);
}

// Mount the unchanged root build at /rogue/ using an isolated reverse-proxy
// rewrite. Only the known deployment prefix is stripped upstream. Browser URLs
// must retain the prefix on all requests, including checks and retry GETs.
async function prefixed(s) {
  await fresh(s);
  const base = s.base = s.origin + '/rogue';
  const failures = [];
  const calls = s.result.prefixCalls = [];
  const start = s.result.api.length;
  const pattern = base + '/**';
  const handler = async route => {
    const req = route.request(), url = req.url();
    let reply;
    try {
      assert(url.startsWith(base + '/'));
      const upstream = s.origin + url.slice(base.length);
      assert.equal(new URL(upstream).origin, s.origin);
      reply = await route.fetch({ url: upstream, maxRedirects: 0, maxRetries: 0 });
      await route.fulfill({ response: reply });
    } catch (error) {
      failures.push(error);
      await route.abort().catch(() => {});
    } finally { await reply?.dispose().catch(() => {}); }
  };
  const record = r => {
    if (!r.url().startsWith(base + '/api/')) return;
    const canonical = s.origin + r.url().slice(base.length);
    const action = harness.actionName(canonical);
    const protocol = action === 'profile/action-check' ? 'check' :
      new URL(canonical).pathname.split('/').includes('once') ? 'once' : 'legacy';
    const row = { at: s.at(), action, method: r.request().method(), status: r.status(), protocol };
    // Compare our independent subpath counter to the shared observer. Never
    // append an extra copy of the same response to the browser report.
    assert.equal(harness.actionName(r.url()), action);
    calls.push(row);
  };
  await s.page.route(pattern, handler);
  s.page.on('response', record);
  try {
    await readPair(s, 'subpath-loaded', () => s.page.goto(base + '/', { waitUntil: 'domcontentloaded' }));
    await series(s, await safariBuy(s), 'auth-check');
    const events = rows => rows.map(({ action, protocol, method, status }) => ({ action, protocol, method, status }));
    assert.deepEqual(events(s.result.api.slice(start)), events(calls), 'API escaped deployment prefix');
    assert(calls.some(r => r.protocol === 'check' && r.status === 401));
    assert(calls.some(r => r.protocol === 'check' && r.status === 200));
    assert(calls.some(r => r.protocol === 'once' && r.status === 200));
    assert.equal(new URL(s.page.url()).pathname, '/rogue/');
    assert.equal(failures.length, 0);
  } finally {
    s.page.off('response', record);
    await s.page.unroute(pattern, handler);
  }
}

export async function boundary(s, kind) {
  if (kind === 'subpath') return prefixed(s);
  if (kind === 'storage') return noStorage(s);
  assert(['restore-same', 'switch-page', 'switch-guest', 'tabs'].includes(kind));
  return heldAcross(s, kind);
}

// Read-only helper exports for the §6.3 field peer scenarios.
export { openPeer, backupConfirmation, switchConfirmation };
