const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const url = require('url');

const PORT = 8081;
const CLIENT_DIST = path.join(__dirname, 'client', 'dist');

const MIME = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
};

// Only same-machine origins may drive the credential-forwarding proxy.
const ALLOWED_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

function cors(req, res) {
  const origin = req.headers.origin;
  if (origin && ALLOWED_ORIGIN.test(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Shopify-Access-Token, x-api-key, anthropic-version, Authorization, x-goog-api-key');
}

function proxyRequest(options, body, res) {
  const preq = https.request(options, pres => {
    let data = [];
    pres.on('data', d => data.push(d));
    pres.on('end', () => {
      const buf = Buffer.concat(data);
      res.writeHead(pres.statusCode, {
        'Content-Type': pres.headers['content-type'] || 'application/json',
      });
      res.end(buf);
    });
  });
  preq.on('error', e => {
    console.error('[proxy error]', e.message);
    res.writeHead(502);
    res.end(JSON.stringify({ error: e.message }));
  });
  if (body) preq.write(body);
  preq.end();
}

const MAX_BODY = 30 * 1024 * 1024; // 30 MB — generous for images, bounded for safety

function collectBody(req, limit = MAX_BODY) {
  return new Promise((resolve, reject) => {
    const declared = Number(req.headers['content-length'] || 0);
    if (declared && declared > limit) {
      req.destroy();
      return reject(Object.assign(new Error('Payload too large'), { code: 'TOO_LARGE' }));
    }
    let chunks = [];
    let size = 0;
    req.on('data', d => {
      size += d.length;
      if (size > limit) {
        req.destroy();
        reject(Object.assign(new Error('Payload too large'), { code: 'TOO_LARGE' }));
        return;
      }
      chunks.push(d);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

// ── Host allowlists (prevent the proxy being used against arbitrary hosts) ──
const STORE_RE = /^[a-z0-9][a-z0-9-]*\.myshopify\.com$/i;

function isAllowedUploadHost(hostname) {
  return (
    hostname === 'storage.googleapis.com' ||
    hostname.endsWith('.storage.googleapis.com') ||
    hostname.endsWith('.myshopify.com') ||
    hostname.endsWith('.shopify.com') ||
    hostname.endsWith('.shopifycloud.com')
  );
}

const server = http.createServer(async (req, res) => {
 try {
  cors(req, res);
  if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }

  // Reject oversized requests up front (defense-in-depth + clean error)
  if (Number(req.headers['content-length'] || 0) > MAX_BODY) {
    res.writeHead(413, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Request too large (max 30 MB).' }));
    return;
  }

  const parsed = url.parse(req.url, true);
  const pathname = parsed.pathname;

  // ── /proxy/shopify ─────────────────────────────────────────────────
  if (pathname === '/proxy/shopify') {
    const store = parsed.query.store;
    if (!store || !STORE_RE.test(store)) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Invalid store domain (expected your-store.myshopify.com).' }));
      return;
    }
    const token = req.headers['x-shopify-access-token'] || '';
    console.log(`[Shopify] ${store}`);
    const body = await collectBody(req);
    proxyRequest({
      hostname: store,
      path: '/admin/api/2024-04/graphql.json',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Shopify-Access-Token': token,
        'Content-Length': body.length,
      },
    }, body, res);
    return;
  }

  // ── /proxy/claude ──────────────────────────────────────────────────
  if (pathname === '/proxy/claude') {
    const apiKey = req.headers['x-api-key'] || '';
    const body = await collectBody(req);
    proxyRequest({
      hostname: 'api.anthropic.com',
      path: '/v1/messages',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': req.headers['anthropic-version'] || '2023-06-01',
        'Content-Length': body.length,
      },
    }, body, res);
    return;
  }

  // ── /proxy/gemini ──────────────────────────────────────────────────
  if (pathname === '/proxy/gemini') {
    const apiKey = req.headers['x-goog-api-key'] || '';
    const rawModel = parsed.query.model || 'gemini-2.5-flash';
    const model = /^[a-zA-Z0-9.\-]+$/.test(rawModel) ? rawModel : 'gemini-2.5-flash';
    const body = await collectBody(req);
    proxyRequest({
      hostname: 'generativelanguage.googleapis.com',
      path: `/v1beta/models/${model}:generateContent`,
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey, 'Content-Length': body.length },
    }, body, res);
    return;
  }

  // ── /proxy/groq ────────────────────────────────────────────────────
  if (pathname === '/proxy/groq') {
    const auth = req.headers['authorization'] || '';
    const body = await collectBody(req);
    proxyRequest({
      hostname: 'api.groq.com',
      path: '/openai/v1/chat/completions',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': auth,
        'Content-Length': body.length,
      },
    }, body, res);
    return;
  }

  // ── /proxy/upload (Shopify staged upload to GCS) ───────────────────
  if (pathname === '/proxy/upload') {
    const targetUrl = parsed.query.target;
    if (!targetUrl) { res.writeHead(400); res.end('Missing target'); return; }
    let t;
    try { t = new URL(targetUrl); } catch {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Invalid target URL' }));
      return;
    }
    if (t.protocol !== 'https:' || !isAllowedUploadHost(t.hostname)) {
      res.writeHead(403, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Upload target not allowed' }));
      return;
    }
    const body = await collectBody(req);
    proxyRequest({
      hostname: t.hostname,
      path: t.pathname + t.search,
      method: 'POST',
      headers: {
        'Content-Type': req.headers['content-type'] || 'multipart/form-data',
        'Content-Length': body.length,
      },
    }, body, res);
    return;
  }

  // ── Static files (serve React client dist) ─────────────────────────
  let filePath;
  if (pathname === '/' || !path.extname(pathname)) {
    filePath = path.join(CLIENT_DIST, 'index.html');
  } else {
    filePath = path.join(CLIENT_DIST, pathname);
  }

  if (!fs.existsSync(filePath)) {
    // SPA fallback
    const fallback = path.join(CLIENT_DIST, 'index.html');
    if (fs.existsSync(fallback)) {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      fs.createReadStream(fallback).pipe(res);
    } else {
      res.writeHead(404);
      res.end('Not found — run "cd client && npm run build" first, or use "npm run dev:client" for development');
    }
    return;
  }

  const ext = path.extname(filePath);
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'text/plain' });
  fs.createReadStream(filePath).pipe(res);
 } catch (e) {
  if (e && e.code === 'TOO_LARGE') {
    if (!res.headersSent) res.writeHead(413, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Request too large (max 30 MB).' }));
  } else {
    console.error('[server error]', e && e.message);
    if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Internal server error' }));
  }
 }
});

// Handle "Expect: 100-continue" so oversized uploads are refused before the body is sent
server.on('checkContinue', (req, res) => {
  if (Number(req.headers['content-length'] || 0) > MAX_BODY) {
    res.writeHead(413, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Request too large (max 30 MB).' }));
    return;
  }
  res.writeContinue();
  server.emit('request', req, res);
});

server.listen(PORT, '127.0.0.1', () => {
  console.log('\n  ╔══════════════════════════════════════╗');
  console.log('  ║   Vitrine v3  ✓  (localhost only)    ║');
  console.log(`  ║   http://localhost:${PORT}             ║`);
  console.log('  ╠══════════════════════════════════════╣');
  console.log('  ║  /proxy/shopify  → Shopify API       ║');
  console.log('  ║  /proxy/claude   → Anthropic API     ║');
  console.log('  ║  /proxy/gemini   → Google AI API     ║');
  console.log('  ║  /proxy/groq     → Groq API          ║');
  console.log('  ╚══════════════════════════════════════╝\n');
  console.log('  Run "cd client && npm run dev" for hot-reload dev mode\n');
});
