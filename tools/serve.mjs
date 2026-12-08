// 本地预览 dist/：正确的 MIME、无缓存。用法：node tools/serve.mjs [端口]
// HEADERS=1 时按 dist/vercel.json 发出全站安全头（含 CSP），用来在本地发现会被 CSP 拦下的脚本或样式。
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIST = fileURLToPath(new URL('../dist/', import.meta.url));
const PORT = Number(process.argv[2] || process.env.PORT || 4317);
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.avif': 'image/avif', '.webp': 'image/webp', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8', '.ico': 'image/x-icon',
};
// 本地是 http，去掉 upgrade-insecure-requests，免得子资源被升级成 https 而加载失败
const siteHeaders = () => {
  if (!process.env.HEADERS) return {};
  const v = JSON.parse(readFileSync(join(DIST, 'vercel.json'), 'utf8'));
  const out = {};
  for (const h of v.headers || []) if (h.source === '/(.*)') for (const { key, value } of h.headers) out[key] = value.replace(/;\s*upgrade-insecure-requests/, '');
  return out;
};
createServer(async (req, res) => {
  try {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    const file = normalize(join(DIST, p));
    if (!file.startsWith(DIST)) { res.writeHead(403).end(); return; }
    const s = await stat(file).catch(() => null);
    if (!s || !s.isFile()) { res.writeHead(404, { 'content-type': 'text/plain' }).end('404'); return; }
    res.writeHead(200, { ...siteHeaders(), 'content-type': TYPES[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(await readFile(file));
  } catch (e) {
    res.writeHead(500).end(String(e));
  }
}).listen(PORT, '127.0.0.1', () => console.log(`serving dist/ on http://127.0.0.1:${PORT}`));
