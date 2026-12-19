// B02 process-restart tests use a fresh Chromium profile under the ephemeral
// Fastify directory. No browser state is copied out or imported from a person.
import assert from 'node:assert/strict';
import { watchApi } from './observation.mjs';
import fs from 'node:fs';
import { once } from 'node:events';
import path from 'node:path';
import { chromium } from 'playwright';
import { ROOT, tag } from './harness.mjs';
import { check, reload, stored } from './run-recovery-state.mjs';

function instrument(s) {
  const { result, at, context } = s;
  watchApi(context, s);
  context.on('page', p => {
    p.on('pageerror', e => result.errors.push({ at: at(), type: 'pageerror', name: e.name }));
    p.on('crash', () => result.errors.push({ at: at(), type: 'crash' }));
    p.on('console', m => {
      if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) {
        result.errors.push({ at: at(), type: 'console-error', fingerprint: tag(m.text()) });
      }
    });
  });
}

export function persistent(exercise) {
  return async raw => {
    const { cwd } = raw.lab;
    assert.equal(fs.realpathSync(cwd), cwd);
    assert.equal(path.dirname(cwd), path.join(ROOT, '.mobile-lab.local'));
    assert.match(path.basename(cwd), /^run-[A-Za-z0-9]+$/);
    const dir = fs.mkdtempSync(path.join(cwd, 'isolated-b02-'));
    assert.equal(path.dirname(fs.realpathSync(dir)), cwd);
    assert.equal(new URL(raw.origin).hostname, '127.0.0.1');
    // runScenario allocates an empty context. All actual navigation takes place
    // in the isolated, separately instrumented persistent processes below.
    await raw.context.close();
    const s = { ...raw, context: null, page: null };
    s.shot = label => raw.shot(label, s.page);
    let pid;
    let turn = 0;
    s.result.processes = [];
    const close = async () => {
      if (!s.context) return;
      const browser = s.context.browser();
      if (browser.isConnected()) {
        await Promise.all([
          once(browser, 'disconnected', { signal: AbortSignal.timeout(12000) }),
          s.context.close(),
        ]);
      }
      assert(!browser.isConnected(), 'Previous Chromium did not exit');
      const row = s.result.processes.at(-1);
      if (row) row.closedAt = s.at();
      s.context = null;
    };
    const launch = async () => {
      assert(!s.context);
      s.context = await chromium.launchPersistentContext(dir, {
        headless: true, baseURL: s.origin, viewport: s.result.viewport, hasTouch: true,
        isMobile: true, deviceScaleFactor: 1, serviceWorkers: 'block', downloadsPath: cwd,
        env: { ...process.env, TEMP: cwd, TMP: cwd, TMPDIR: cwd },
        args: ['--disable-background-networking',
          '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
          '--proxy-server=http://127.0.0.1:0',
          '--proxy-bypass-list=<-loopback>;127.0.0.1:' + new URL(s.origin).port],
      });
      assert.equal(s.context.browser().version(), s.result.environment.chromium);
      s.context.setDefaultTimeout(10_000);
      await s.context.route('**/*', route => {
        const url = new URL(route.request().url());
        return url.origin === s.origin || ['data:', 'blob:'].includes(url.protocol)
          ? route.continue() : route.abort('blockedbyclient');
      });
      const control = await s.context.browser().newBrowserCDPSession();
      const { processInfo } = await control.send('SystemInfo.getProcessInfo');
      await control.detach();
      const next = processInfo.find(item => item.type === 'browser')?.id;
      assert(Number.isInteger(next) && next > 0);
      assert.notEqual(next, pid, 'The same Chromium process was reused');
      pid = next;
      s.result.processes.push({ index: ++turn, pid: next, openedAt: s.at() });
      instrument(s);
      for (const page of s.context.pages()) assert.equal(page.url(), 'about:blank');
      s.page = await s.context.newPage();
    };
    s.restart = async label => {
      const before = stored(s);
      await close();
      await launch();
      assert.deepEqual(stored(s), before, 'Closing the browser changed the saved result');
      const current = await reload(s, label, () => s.page.goto(s.origin, { waitUntil: 'domcontentloaded' }));
      assert.equal(s.result.api.filter(r => r.action === 'auth/guest').length, 1, 'New identity after restart');
      check(s, label + '-process', { sameSavedGuest: true, index: turn });
      return current;
    };
    try {
      await launch();
      await exercise(s);
      assert(turn > 1, 'Process restart was not exercised');
      assert.equal(s.result.errors.length, 0);
      assert(s.result.api.every(r => r.status === 200), 'Unexpected request failure in reopen test');
      assert(s.result.apiRequests.every(r => r.failedAt == null), 'Interrupted API request after reopening');
    } catch (error) {
      if (s.page && !s.page.isClosed()) await s.shot('failure').catch(() => {});
      throw error;
    } finally {
      await close();
      s.save();
    }
  };
}
