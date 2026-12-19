/**
 * Local-only mobile acceptance harness. Each lab owns its server process, DB and
 * browser. Scenario callbacks decide what to assert, never dump a raw response.
 */
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { assertClassified, watchApi } from './observation.mjs';
export { actionName } from './observation.mjs';

export const ROOT = fs.realpathSync(fileURLToPath(new URL('../../', import.meta.url)));
const HOST = '127.0.0.1';
const DEFAULT_VIEWPORT = { width: 390, height: 844 };
const TEMP = path.join(ROOT, '.mobile-lab.local');
const WEB = path.join(ROOT, 'apps/web');
const packages = ['shared', 'assets', 'rogue-core', 'battle-adapter'].map(name => 'packages/' + name);
const mime = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript',
  '.webmanifest': 'application/manifest+json', '.json': 'application/json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.gif': 'image/gif', '.webp': 'image/webp', '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wasm': 'application/wasm',
};

function localPath(p) {
  const full = path.resolve(ROOT, p);
  const rel = path.relative(ROOT, full);
  assert(rel && !rel.startsWith('..') && !path.isAbsolute(rel), 'Expected a worktree-local path');
  let ancestor = full;
  while (!fs.existsSync(ancestor)) ancestor = path.dirname(ancestor);
  assert.equal(fs.realpathSync(ancestor), ancestor, 'Unexpected junction or symlink in lab path');
  return full;
}

function fingerprint(base, inputs) {
  const sha = createHash('sha256');
  let mtimeMs = 0;
  function visit(name) {
    const file = path.join(base, name);
    const st = fs.lstatSync(file);
    if (st.isDirectory()) {
      for (const child of fs.readdirSync(file).sort()) visit(path.posix.join(name, child));
      return;
    }
    assert(st.isFile(), 'Only regular build inputs are allowed');
    sha.update(name + '\0' + st.size + '\0').update(fs.readFileSync(file));
    mtimeMs = Math.max(mtimeMs, st.mtimeMs);
  }
  inputs.forEach(visit);
  return { hash: sha.digest('hex'), mtimeMs };
}

export function getBuildInfo({ dist = path.join(WEB, 'dist') } = {}) {
  dist = localPath(dist);
  const head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8', windowsHide: true }).trim();
  const web = fingerprint(WEB, ['src', 'index.html', 'vite.config.ts', 'public']);
  const code = fingerprint(ROOT, [
    'package.json', 'pnpm-lock.yaml', 'pnpm-workspace.yaml', 'tsconfig.base.json',
    'apps/server/src', 'apps/server/package.json', 'apps/web/package.json', 'packages/assets/data',
    ...packages.flatMap(pkg => [pkg + '/src', pkg + '/package.json']),
  ]);
  const outputs = fingerprint(dist, ['.']);
  const combined = createHash('sha256').update(web.hash + code.hash + outputs.hash).digest('hex');
  return {
    id: head.slice(0, 8) + '-' + combined.slice(0, 12), head,
    webHash: web.hash, codeHash: code.hash, distHash: outputs.hash,
    version: JSON.parse(fs.readFileSync(path.join(dist, 'version.json'), 'utf8')).version,
    webNewerThanDist: web.mtimeMs > fs.statSync(path.join(dist, 'index.html')).mtimeMs,
  };
}

function startApi(cwd) {
  // Let the OS choose the port. Never discover or reuse a pre-existing server.
  const child = spawn(process.execPath, ['--import', 'tsx', path.join(ROOT, 'apps/server/src/index.ts')], {
    cwd, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      ...process.env, PORT: '0', HOST, NODE_ENV: 'development', SAVE_SIGNING_SECRET: '',
      TEMP: cwd, TMP: cwd, TMPDIR: cwd, TSX_DISABLE_CACHE: '1',
    },
  });
  child.stderr.resume();
  const lines = createInterface({ input: child.stdout });
  const ready = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Fastify startup timed out')), 30_000);
    const fail = () => { clearTimeout(timer); reject(new Error('Local Fastify startup failed')); };
    child.once('error', fail);
    child.once('exit', fail);
    lines.on('line', line => {
      const found = line.match(/Server listening at http:\/\/127\.0\.0\.1:(\d+)/);
      if (!found) return;
      clearTimeout(timer);
      resolve(Number(found[1]));
    });
  });
  return { child, ready };
}

async function startPreview(dist, child, port) {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://' + HOST);
    if (url.pathname.startsWith('/api/')) {
      if (child.exitCode !== null || child.signalCode !== null) return res.writeHead(503).end();
      const toApi = http.request({
        hostname: HOST, port, path: url.pathname + url.search, method: req.method,
        headers: { ...req.headers, host: HOST + ':' + port },
      }, upstream => {
        res.writeHead(upstream.statusCode, upstream.headers);
        upstream.pipe(res);
      });
      toApi.on('error', () => res.headersSent ? res.destroy() : res.writeHead(502).end());
      req.pipe(toApi);
      return;
    }
    if (!['GET', 'HEAD'].includes(req.method)) return res.writeHead(405).end();
    try {
      const relative = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname.slice(1));
      const file = fs.realpathSync(path.resolve(dist, relative));
      if (!file.startsWith(dist + path.sep) || !fs.statSync(file).isFile()) return res.writeHead(404).end();
      const type = mime[path.extname(file)] || 'application/octet-stream';
      const stream = fs.createReadStream(file);
      stream.on('error', () => res.destroy());
      res.writeHead(200, { 'content-type': type, 'cache-control': relative.startsWith('assets/') ? 'public, max-age=3600' : 'no-cache' });
      stream.pipe(res);
    } catch {
      // Missing CDN assets must fail, never fall back to index.html.
      res.writeHead(404).end();
    }
  });
  server.listen(0, HOST);
  await once(server, 'listening');
  return server;
}

export async function withMobileLab(options, callback) {
  const dist = localPath(options.dist ?? path.join(WEB, 'dist'));
  const build = getBuildInfo({ dist });
  assert(options.allowHistoricalBuild || !build.webNewerThanDist, 'Rebuild web before taking evidence');
  fs.mkdirSync(localPath(TEMP), { recursive: true });
  const cwd = fs.mkdtempSync(path.join(TEMP, 'run-'));
  const dbPath = path.join(cwd, 'data', 'rogue.sqlite');
  let api, server, browser;
  try {
    api = startApi(cwd);
    const port = await api.ready;
    assert(fs.existsSync(dbPath), 'Missing isolated SQLite file');
    server = await startPreview(dist, api.child, port);
    const origin = 'http://' + HOST + ':' + server.address().port;
    const health = await fetch(origin + '/api/health', { signal: AbortSignal.timeout(8_000) });
    assert.equal(health.status, 200);
    assert.equal((await health.json()).status, 'ok');
    const browserEnv = { ...process.env, TEMP: cwd, TMP: cwd, TMPDIR: cwd };
    browser = await chromium.launch({
      headless: true, env: browserEnv, downloadsPath: cwd,
      args: [
        '--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
        '--proxy-server=http://127.0.0.1:0', '--proxy-bypass-list=<-loopback>;' + HOST + ':' + server.address().port,
      ],
    });
    async function newContext(config = {}) {
      const { serviceWorkers = 'block', cache = false, ...contextOptions } = config;
      const context = await browser.newContext({
        isMobile: true, hasTouch: true, viewport: DEFAULT_VIEWPORT, deviceScaleFactor: 1,
        baseURL: origin, ...contextOptions, serviceWorkers,
      });
      context.setDefaultTimeout(10_000);
      // Route interception disables HTTP caching. An explicit cache scenario
      // uses an offline proxy for non-loopback traffic instead (see README).
      if (!cache) await context.route('**/*', route => {
        const { origin: requested, protocol } = new URL(route.request().url());
        return requested === origin || protocol === 'data:' || protocol === 'blob:'
          ? route.continue() : route.abort('blockedbyclient');
      });
      return context;
    }
    const value = await callback({ browser, origin, cwd, dbPath, dist, build, newContext, port, smoke: !!options.smoke });
    assert.deepEqual(getBuildInfo({ dist }), build, 'Build or source changed during the run');
    return value;
  } finally {
    await browser?.close().catch(() => {});
    if (server) {
      const closed = once(server, 'close');
      server.close();
      server.closeAllConnections();
      await closed;
    }
    if (api?.child.pid && api.child.exitCode === null && api.child.signalCode === null) {
      const exited = once(api.child, 'exit');
      api.child.kill();
      await exited;
    }
    if (path.dirname(localPath(cwd)) === TEMP && /^run-[A-Za-z0-9]+$/.test(path.basename(cwd))) {
      fs.rmSync(cwd, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }
  }
}


export function tag(value) {
  return value ? createHash('sha256').update(String(value)).digest('hex').slice(0, 12) : null;
}

export function runSummary({ run, selectableNodeIds }) {
  if (!run) return null;
  return {
    run: tag(run.id), status: run.status, stage: run.stage, badges: run.badges,
    current: run.currentNodeId, active: run.activeNodeId ?? null,
    completed: run.completedNodeIds, selectable: selectableNodeIds?.toSorted(),
    party: run.party.map(mon => ({
      uid: tag(mon.uid), speciesId: mon.speciesId, level: mon.level, hp: mon.currentHp,
      status: mon.status, moves: mon.moves.map(m => [m.id, m.pp]),
    })),
    money: run.money, bag: run.bag,
  };
}

function safeLabel(value) {
  assert(typeof value === 'string' && /^[a-z0-9][a-z0-9_-]{0,90}$/i.test(value), 'Expected a short scenario or screenshot label');
  return value;
}

export async function runScenario(lab, options, exercise) {
  const { task = 'A03', name, viewport = DEFAULT_VIEWPORT, video = false, controlled = false,
    serviceWorkers = 'block', sensitive = false, cache = false } = options;
  assert.match(task, /^[A-F]\d\d$/);
  assert(!video || !sensitive, 'Disable video for sensitive scenarios');
  const root = lab.smoke
    ? path.join(TEMP, 'smoke')
    : path.join(ROOT, 'docs/tasks/mobile-' + task, 'evidence', lab.build.id);
  const run = safeLabel(name) + '-' + Date.now() + '-' + randomUUID().slice(0, 6);
  const dir = localPath(path.join(root, run));
  fs.mkdirSync(dir, { recursive: true });
  const started = performance.now();
  const at = () => Math.round(performance.now() - started);
  const result = {
    task, run, build: lab.build, started: new Date().toISOString(), viewport,
    environment: {
      node: process.version, chromium: lab.browser.version(), serviceWorkers, cache,
      db: path.relative(ROOT, lab.dbPath).replaceAll('\\', '/'), host: HOST, headless: true, health: 200,
      previewPort: Number(new URL(lab.origin).port), apiPort: lab.port,
    },
    controlled, smoke: lab.smoke, status: 'running', screenshots: [], steps: [], api: [],
    errors: [], resourceErrors: {}, timings: {},
  };
  const out = path.join(dir, 'result.json');
  const save = () => fs.writeFileSync(out, JSON.stringify(result, null, 2) + '\n');
  const context = await lab.newContext({
    viewport, serviceWorkers, cache,
    ...(video ? { recordVideo: { dir, size: viewport } } : {}),
  });
  watchApi(context, { origin: lab.origin, result, at });
  context.on('page', p => {
    p.on('pageerror', e => result.errors.push({ at: at(), type: 'pageerror', name: e.name }));
    p.on('crash', () => result.errors.push({ at: at(), type: 'crash' }));
    p.on('console', message => {
      if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) {
        result.errors.push({ at: at(), type: 'console-error', fingerprint: tag(message.text()) });
      }
    });
  });
  const page = await context.newPage();
  async function tap(locator, label, { animated = false } = {}) {
    const step = { at: at(), action: safeLabel(label) };
    result.steps.push(step);
    if (animated) {
      // An indefinitely floating button never becomes "stable" to Playwright.
      // Hit-test the real screen coordinate; never force a hidden target.
      await locator.waitFor();
      const point = await locator.evaluate(el => {
        const rect = el.getBoundingClientRect();
        const x = Math.round(rect.left + rect.width / 2);
        const y = Math.round(rect.top + rect.height / 2);
        return el.matches(':enabled') && el.contains(document.elementFromPoint(x, y)) ? { x, y } : null;
      });
      assert(point, 'Animated target disabled or occluded');
      await locator.page().touchscreen.tap(point.x, point.y);
    } else {
      await locator.tap();
    }
    step.duration = at() - step.at;
  }
  async function shot(label, target = page) {
    assert(!sensitive, 'Screenshots disabled in sensitive mode');
    const file = String(result.screenshots.length + 1).padStart(2, '0') + '-' + safeLabel(label) + '.png';
    await target.screenshot({
      path: path.join(dir, file), timeout: 8_000,
      mask: [target.locator('input,textarea,[contenteditable=true],[data-sensitive]')],
    });
    result.screenshots.push({ at: at(), file });
    save();
  }
  save();
  try {
    await exercise({ lab, page, context, origin: lab.origin, dir, at, tap, shot, result, save });
    assert.deepEqual(getBuildInfo({ dist: lab.dist }), lab.build, 'Build or source changed during the scenario');
    assertClassified(result);
    result.status = 'passed';
  } catch (error) {
    result.status = 'failed';
    result.failure = {
      type: error.name, lastAction: result.steps.at(-1)?.action,
      ...(error.name === 'NaturalRetry' ? { reason: error.message } : {}),
    };
    if (!sensitive && !page.isClosed()) await shot('failure').catch(() => {});
    throw error;
  } finally {
    result.elapsed = at();
    await context.close();
    if (video) result.videos = fs.readdirSync(dir).filter(n => n.endsWith('.webm'));
    if (result.status === 'passed' && result.apiObservation.unknown) {
      result.status = 'failed';
      result.failure = { type: 'UnclassifiedRequest' };
      save();
      assertClassified(result);
    }
    save();
    console.log(result.status + ' ' + path.relative(ROOT, out));
  }
  return result;
}
