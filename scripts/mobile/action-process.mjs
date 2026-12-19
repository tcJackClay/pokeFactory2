// Chromium-process boundary only. Keep its own temporary profile inside the
// current A03 lab. No storageState export and no copy of a credential.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { once } from 'node:events';
import { chromium } from 'playwright';
import * as harness from './harness.mjs';
import { watchApi } from './observation.mjs';

function observe(s) {
  // A persistent context is not the context created by runScenario. Bind
  // both browser processes to the real observer before their first page.
  watchApi(s.context, { origin: s.origin, result: s.result, at: s.at });
  s.context.on('page', page => {
    page.on('pageerror', e => s.result.errors.push({ at: s.at(), type: 'pageerror', name: e.name }));
    page.on('crash', () => s.result.errors.push({ at: s.at(), type: 'crash' }));
    page.on('console', m => {
      if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) {
        s.result.errors.push({ at: s.at(), type: 'console-error', fingerprint: harness.tag(m.text()) });
      }
    });
  });
}

export function withRestart(exercise) {
  return async raw => {
    const { cwd } = raw.lab, url = new URL(raw.origin);
    assert.equal(url.hostname, '127.0.0.1');
    assert.equal(fs.realpathSync(cwd), cwd);
    assert.equal(path.dirname(cwd), path.join(harness.ROOT, '.mobile-lab.local'));
    assert.match(path.basename(cwd), /^run-[a-zA-Z0-9]+$/);
    const dir = fs.mkdtempSync(path.join(cwd, 'once-process-'));
    assert.equal(path.dirname(fs.realpathSync(dir)), cwd);
    await raw.context.close();
    const s = { ...raw, page: null, context: null };
    s.shot = label => raw.shot(label, s.page);
    const processes = s.result.processes = [];
    const close = async () => {
      if (!s.context) return;
      const browser = s.context.browser();
      if (browser.isConnected()) {
        await Promise.all([once(browser, 'disconnected', { signal: AbortSignal.timeout(12000) }), s.context.close()]);
      }
      assert(!browser.isConnected());
      if (processes.length) processes.at(-1).closedAt = s.at();
      s.context = null;
    };
    const launch = async () => {
      s.context = await chromium.launchPersistentContext(dir, {
        headless: true, baseURL: s.origin, viewport: s.result.viewport, hasTouch: true,
        isMobile: true, deviceScaleFactor: 1, serviceWorkers: 'block', downloadsPath: cwd,
        env: { ...process.env, TEMP: cwd, TMP: cwd, TMPDIR: cwd },
        args: ['--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
          '--proxy-server=http://127.0.0.1:0', '--proxy-bypass-list=<-loopback>;127.0.0.1:' + url.port],
      });
      s.context.setDefaultTimeout(10000);
      assert.equal(s.context.browser().version(), s.result.environment.chromium);
      await s.context.route('**/*', route => {
        const u = new URL(route.request().url());
        return u.origin === s.origin || ['data:', 'blob:'].includes(u.protocol)
          ? route.continue() : route.abort('blockedbyclient');
      });
      const cdp = await s.context.browser().newBrowserCDPSession();
      const { processInfo } = await cdp.send('SystemInfo.getProcessInfo');
      await cdp.detach();
      const pid = processInfo.find(entry => entry.type === 'browser')?.id;
      assert(Number.isInteger(pid) && pid > 0 && pid !== processes.at(-1)?.pid);
      processes.push({ openedAt: s.at(), pid });
      observe(s);
      for (const page of s.context.pages()) assert.equal(page.url(), 'about:blank');
      s.page = await s.context.newPage();
    };
    s.reopen = async bind => {
      await close();
      await launch();
      await bind(s.page);
      await s.page.goto(s.origin, { waitUntil: 'domcontentloaded' });
    };
    try {
      await launch();
      await exercise(s);
      assert.equal(processes.length, 2);
    } catch (e) {
      if (s.page && !s.page.isClosed()) await s.shot('failure').catch(() => {});
      throw e;
    } finally { await close(); s.save(); }
  };
}
