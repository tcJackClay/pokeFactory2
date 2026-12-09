import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT_DIR } from './db.mjs';
import { handleAuth } from './auth.mjs';
import { handleRest } from './rpc.mjs';
import { handleUpgrade } from './ws.mjs';

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '127.0.0.1';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.bin': 'application/octet-stream',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
};

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', chunk => {
      size += chunk.length;
      if (size > 25 * 1024 * 1024) {
        reject(new Error('Body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      const raw = Buffer.concat(chunks).toString('utf8');
      try { resolve(JSON.parse(raw)); }
      catch { resolve({}); }
    });
    req.on('error', reject);
  });
}

function setCors(req, res) {
  const origin = req.headers.origin || '*';
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, DELETE, HEAD, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', req.headers['access-control-request-headers'] || 'authorization, apikey, content-type, x-client-info, prefer, range, accept');
  res.setHeader('Access-Control-Expose-Headers', 'Date, Content-Range, Content-Type');
}

function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname).replace(/^\/+/, '');
  if (!rel || rel === '/') rel = 'index.html';
  if (rel === 'intros/legend-intros') rel = 'intros/legend-intros.html';

  // Block access to server code & local database
  if (rel.startsWith('server/') || rel.startsWith('data/') || rel === 'package.json' || rel.endsWith('.bat')) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  const abs = path.resolve(ROOT_DIR, rel);
  if (!abs.startsWith(ROOT_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.stat(abs, (err, st) => {
    if (res.headersSent || res.writableEnded) return;
    if (err || !st.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }
    const ext = path.extname(abs).toLowerCase();
    const ct = MIME[ext] || 'application/octet-stream';
    const isImmutable = rel.startsWith('bundle/') || rel.startsWith('assets/');
    res.writeHead(200, {
      'Content-Type': ct,
      'Content-Length': st.size,
      'Cache-Control': isImmutable ? 'public, max-age=86400' : 'no-cache',
    });
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    fs.createReadStream(abs).pipe(res);
  });
}

const server = http.createServer(async (req, res) => {
  setCors(req, res);
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const urlObj = new URL(req.url, `http://${req.headers.host || `${HOST}:${PORT}`}`);
  const pathname = urlObj.pathname;

  try {
    if (pathname === '/api/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, time: new Date().toISOString() }));
      return;
    }
    if (pathname === '/cdn-cgi/access/get-identity') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end('{}');
      return;
    }
    if (pathname.startsWith('/auth/v1/')) {
      const handled = await handleAuth(req, res, urlObj, () => readJsonBody(req));
      if (handled) return;
    }
    if (pathname.startsWith('/rest/v1/')) {
      const handled = await handleRest(req, res, urlObj, () => readJsonBody(req));
      if (handled || res.headersSent || res.writableEnded) return;
    }
    if (res.headersSent || res.writableEnded) return;
    serveStatic(req, res, pathname);
  } catch (e) {
    console.error('[server] Error handling', req.method, pathname, e);
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: e.message }));
    }
  }
});

server.on('upgrade', (req, socket) => {
  if (req.url && req.url.startsWith('/realtime/v1/websocket')) {
    handleUpgrade(req, socket);
  } else {
    socket.destroy();
  }
});

server.listen(PORT, HOST, () => {
  console.log(`\n  Poke'Catch Local Server running at:`);
  console.log(`  -> http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}/\n`);
});
