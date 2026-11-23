// Zero-dependency server: static UI + /api/analyze. `node server.js`
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, normalize, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyze } from './engine/pipeline.js';
import { llmFromEnv } from './llm.js';

const ROOT = dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 5180);
const llm = llmFromEnv();
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.md': 'text/markdown; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png' };
// Only these folders are served.
const MOUNTS = { '/engine/': 'engine', '/data/': 'data', '/': 'public' };

function send(res, code, body, type = 'application/json; charset=utf-8') {
  res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

async function readBody(req, limit = 2_000_000) {
  let size = 0;
  const chunks = [];
  for await (const c of req) {
    size += c.length;
    if (size > limit) throw new Error('request too large');
    chunks.push(c);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    if (url.pathname === '/api/config') {
      return send(res, 200, { mode: llm ? 'model' : 'rules', model: llm ? llm.model : null, provider: llm ? llm.provider : null });
    }
    if (url.pathname === '/api/analyze' && req.method === 'POST') {
      const input = await readBody(req);
      const report = await analyze(input, llm ? { complete: llm.complete, model: `${llm.model} (${llm.provider})` } : {});
      return send(res, 200, report);
    }
    const mount = Object.keys(MOUNTS).find((m) => url.pathname.startsWith(m));
    let rel = decodeURIComponent(url.pathname.slice(mount.length)) || 'index.html';
    const base = join(ROOT, MOUNTS[mount]);
    const file = normalize(join(base, rel));
    if (!file.startsWith(base)) return send(res, 403, { error: 'forbidden' });
    const data = await readFile(file);
    return send(res, 200, data, TYPES[extname(file)] || 'application/octet-stream');
  } catch (err) {
    if (err.code === 'ENOENT' || err.code === 'EISDIR') return send(res, 404, { error: 'not found' });
    return send(res, 400, { error: String(err.message || err) });
  }
});

server.listen(PORT, () => {
  console.log(`Counterpoint on http://localhost:${PORT}  ·  mode: ${llm ? 'model ' + llm.model + ' via ' + llm.provider : 'rules (no model configured)'}`);
});
