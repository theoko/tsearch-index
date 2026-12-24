#!/usr/bin/env node
// The site and an index on this machine, as GitHub Pages would show them. Usage: node src/serve.mjs <folder of the site> <folder of the index> [port]
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const [site, index, port = 8123] = process.argv.slice(2), TYPE = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json; charset=utf-8', svg: 'image/svg+xml', woff2: 'font/woff2', gz: 'application/gzip', png: 'image/png' };
http.createServer((q, r) => {
  const u = decodeURIComponent(new URL(q.url, 'http://x').pathname), far = u.startsWith('/tsearch-index/'), root = path.resolve(far ? index : site); let f = path.join(root, far ? u.slice(14) : u); if (!f.startsWith(root)) return r.writeHead(403).end(); if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); if (!fs.existsSync(f)) return r.writeHead(404).end('not found');
  const size = fs.statSync(f).size, head = { 'content-type': TYPE[f.split('.').pop()] || 'application/octet-stream', 'cache-control': 'max-age=600', 'accept-ranges': 'bytes' }, m = /^bytes=(\d+)-(\d+)$/.exec(q.headers.range || ''); if (!m) return r.writeHead(200, { ...head, 'content-length': size }), fs.createReadStream(f).pipe(r);
  const a = +m[1], b = Math.min(size - 1, +m[2]); if (a >= size) return r.writeHead(416).end(); r.writeHead(206, { ...head, 'content-length': b - a + 1, 'content-range': `bytes ${a}-${b}/${size}` }); fs.createReadStream(f, { start: a, end: b }).pipe(r);
}).listen(+port, '127.0.0.1', () => console.log(`http://127.0.0.1:${port}/tsearch/`));
