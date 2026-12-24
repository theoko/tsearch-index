#!/usr/bin/env node
// Keeps the best known records of some files. Usage: node src/top.mjs <how many> <out.gz> <in.gz> …
// It prints how well known the last one that it kept is, and the first one that it left out, so that a later step can see whether anything was lost.
import fs from 'node:fs'; import zlib from 'node:zlib'; import readline from 'node:readline'; import { pathToFileURL } from 'node:url'; import { KNOWN, T } from './record.mjs';
export async function* lines(files) { for (const f of files) for await (const l of readline.createInterface({ input: fs.createReadStream(f).pipe(zlib.createGunzip()), crlfDelay: Infinity })) if (l) yield l; }
/** Writes lines to a packed file and waits when the disk is slower. */
export function writer(file, level = 6) { const z = zlib.createGzip({ level }), f = fs.createWriteStream(file); z.pipe(f); let buf = []; const push = async () => { if (buf.length && !z.write(buf.join('\n') + '\n')) await new Promise(r => z.once('drain', r)); buf = []; }; return { async put(l) { buf.push(l); if (buf.length === 1000) await push(); }, async end() { await push(); await new Promise((r, no) => { f.once('finish', r); f.once('error', no); z.end(); }); return fs.statSync(file).size; } }; }
/** The standing of the n-th best known page. Of two pages with the same title only the first counts. */
export async function top(n, out, files) {
  const all = [], seen = new Set(); for await (const l of lines(files)) { const r = JSON.parse(l); if (!seen.has(r[T])) { seen.add(r[T]); all.push(r[KNOWN]); } } seen.clear(); const s = Float64Array.from(all).sort().reverse(), least = s[Math.min(n, s.length) - 1] ?? 0, next = s[n] ?? 0, W = writer(out); let kept = 0;
  for await (const l of lines(files)) { const r = JSON.parse(l); if (r[KNOWN] < least || seen.has(r[T]) || kept >= n) continue; seen.add(r[T]); kept++; await W.put(l); } return { read: all.length, kept, least, next, bytes: await W.end() };
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) { const [n, out, ...files] = process.argv.slice(2); console.log(JSON.stringify(await top(+n, out, files))); }
