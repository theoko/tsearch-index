#!/usr/bin/env node
// How long a host takes for a piece of a file that nobody has asked for lately, and for the same piece once more; and whether it answers as web/far.js needs it: with the piece, and to a page of another address.
// Usage: node src/speed.mjs <how many pieces> <address of an index, with a slash at the end> …   All addresses must hold the same index: the pieces are compared.
import { createHash } from 'node:crypto'; import { pathToFileURL } from 'node:url';
const SIZE = 16 << 10, FROM = 'https://theoko.github.io';
/** Which pieces are asked for: spread over the largest files by a row of numbers that is the same each time for the same seed. */
export function pieces(head, n, seed = 1) { const files = ['post', 'docs'].filter(f => head.sizes[f] > SIZE), out = []; let x = seed >>> 0; const next = () => (x = Math.imul(x ^ (x >>> 15), 2246822519) + 0x9e3779b9 >>> 0) / 2 ** 32; for (let i = 0; i < n; i++) { const f = files[i % files.length], room = f === 'docs' ? head.docs.slots * 4096 : head.sizes[f], k = Math.floor(next() * Math.max(1, Math.floor(room / head.part))), end = Math.min(head.part, room - k * head.part), from = Math.floor(next() * Math.max(1, end - SIZE)); out.push([`${f}-${k}.gz`, from, Math.min(end, from + SIZE)]); } return out; }
export const at = (l, share) => { const s = [...l].sort((a, b) => a - b); return Math.round(s[Math.min(s.length - 1, Math.floor(s.length * share))]); };
/** One piece: { ms, hash, cors, cache }, or an error that says what the host did instead. */
export async function piece(base, [file, from, to], ask = fetch) {
  const t = performance.now(), r = await ask(base + file, { headers: { Range: `bytes=${from}-${to - 1}`, Origin: FROM } }), b = new Uint8Array(await r.arrayBuffer()), ms = performance.now() - t; if (r.status !== 206 || b.length !== to - from) throw new Error(`${file}: ${r.status} with ${b.length} bytes instead of ${to - from}`);
  return { ms, hash: createHash('sha256').update(b).digest('hex'), cors: r.headers.get('access-control-allow-origin'), cache: r.headers.get('cf-cache-status') || r.headers.get('x-cache') || '' };
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const [n, ...bases] = process.argv.slice(2), want = new Map(), seed = Math.floor(Date.now() / 1000); let list = null, bad = 0;
  for (const base of bases) {
    const r = await fetch(base + 'head.json', { headers: { Origin: FROM } }); if (!r.ok) { console.log(`::error::head.json: ${r.status}`); bad++; continue; } const head = await r.json(); list ||= pieces(head, +n, seed); const got = [[], []];
    for (const round of got) for (let i = 0; i < list.length; i += 6) await Promise.all(list.slice(i, i + 6).map(async p => { const x = await piece(base, p).catch(e => ({ error: e.message })); if (x.error) { bad++; console.log(`::error::${x.error}`); return; } const k = p.join(); if (!want.has(k)) want.set(k, x.hash); if (want.get(k) !== x.hash) { bad++; console.log(`::error::${k} differs from the first address`); } if (![FROM, '*'].includes(x.cors)) { bad++; console.log(`::error::${p[0]}: a page of ${FROM} may not read it (${x.cors})`); } round.push(x); }));
    const say = l => `half within ${at(l.map(x => x.ms), 0.5)} ms, nine of ten within ${at(l.map(x => x.ms), 0.9)} ms (${[...new Set(l.map(x => x.cache))].map(c => `${l.filter(x => x.cache === c).length} ${c || 'without a word on caches'}`).join(', ')})`; if (got[0].length && got[1].length) console.log(`${new URL(base).host}: ${got[0].length} pieces of ${SIZE >> 10} kB, six at a time. The first time ${say(got[0])}. Once more ${say(got[1])}.`);
  }
  if (bad) process.exitCode = 1;
}
