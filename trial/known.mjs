#!/usr/bin/env node
// A page that somebody remembers: a few words from its own text, and whether the page is found. The same with other limits of reading, and with every list read whole.
// The best known pages come from a folder, as in deeper.mjs. All others come from their host.
// A way that begins with a name and a slash is tried with the reader in the folder of that name beside this file.
// Usage: node trial/known.mjs <folder of the site> <folder of the large index> <address of the published index, ending in a slash> <how many pages> <whole:list:more in kB, or "all"> …
import { open } from '../web/index.js'; import { overHttp } from '../web/far.js'; import { fromDisk } from '../src/hour.mjs'; import { terms, words } from '../web/terms.js';
const [, dir, root, many, ...ways] = process.argv.slice(2), now = await (await fetch(`${root}now.json?known=${Date.now()}`)).json(), get = path => (/^https:/.test(path) ? overHttp(path) : fromDisk(dir)); now.small = undefined;
let seed = 7; const chance = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
const first = open(now, root, get, { rest: true }); await first.start(); const n = first.last + now.rest.head.pages, picks = Array.from({ length: +many }, () => Math.floor(chance() * n)), asked = [];
for (let i = 0; i < picks.length; i += 8) for (const [k, d] of (await first.pages(picks.slice(i, i + 8))).entries()) {
  // Words that a search looks for, each once, from the title and the first 48 words, in the order of the text.
  const seen = new Set(), l = words(`${d.t} ${d.b}`).slice(0, 48).filter(w => { const [t] = terms(w); return t && w.length > 2 && !seen.has(t) && seen.add(t); }), size = 2 + (asked.length % 3); if (l.length < size) continue;
  const at = new Set(); while (at.size < size) at.add(Math.floor(chance() * l.length)); asked.push({ page: picks[i + k], size, q: [...at].sort((a, b) => a - b).map(x => l[x]).join(' ') });
}
console.log(asked.slice(0, 9).map(x => x.q).join(' | '));
for (const name of ways) {
  const [way, v] = name.split('/').reverse(), I = (v ? await import(`./${v}/index.js`) : { open }).open(now, root, get, { rest: true }); for (const f of [I.rest, I.large]) { const [whole, l, more] = way === 'all' ? [1e9, 1e9, 1e9] : way.split(':').map(x => x * 1024); f.whole = whole; f.list = l; f.more = more; } await I.start(); const rows = [], was = { ...I.cost }; let silent = 0;
  for (let i = 0; i < asked.length; i += 4) await Promise.all(asked.slice(i, i + 4).map(async x => { const r = await I.rank(x.q, { limit: 24 }); if (r.silent) silent++; rows.push({ size: x.size, at: 1 + r.hits.findIndex(h => h.page === x.page) }); }));
  const share = (l, k) => +(100 * l.filter(r => r.at && r.at <= k).length / l.length).toFixed(1), of = l => [share(l, 1), share(l, 10), share(l, 24)], c = x => Math.round((I.cost[x] - was[x]) / rows.length);
  console.log(JSON.stringify({ way: name, pages: rows.length, silent, 'first, among 10, among 24': of(rows), ...Object.fromEntries([2, 3, 4].map(s => [`${s} words`, of(rows.filter(r => r.size === s))])), kB: Math.round(c('bytes') / 1000), requests: c('requests') }));
}
