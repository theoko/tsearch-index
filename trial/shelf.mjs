#!/usr/bin/env node
// One of several indexes ("shelves") that together hold all pages: the first has all Greek pages and the best known English ones, the others the rest in the order of their standing.
// Usage: node trial/shelf.mjs <out> <which, from 0> <of how many> <how many words of the body, or all> <folder of records: en*.gz, el*.gz>
import fs from 'node:fs'; import path from 'node:path'; import { lines } from '../src/top.mjs'; import { buildIndex, hash } from '../src/build.mjs'; import { join, GREEK_SHARE } from '../src/source.mjs'; import { T, ITEM, KNOWN, MORE, TO } from '../src/record.mjs';
const FIRST = +process.env.FIRST || 300000, EVERY = 256, [out, which, of, take, dir] = process.argv.slice(2), k = +which, n = +of, names = fs.readdirSync(dir), en = names.filter(f => /^en.*\.gz$/.test(f)).map(f => path.join(dir, f)), el = names.filter(f => /^el.*\.gz$/.test(f)).map(f => path.join(dir, f));
const t0 = Date.now(), say = s => console.log(`${Math.round((Date.now() - t0) / 1000)} s ${s}`);
const few = r => { const [often, once] = r[MORE].split('|'); r[MORE] = take === 'all' ? [often, once].filter(Boolean).join(' ') : often.split(' ').slice(0, +take).join(' '); r[TO] = []; return r; };
// How well known every page is, so that each shelf knows where its pages stand among all.
const greek = new Map(), alone = []; for await (const l of lines(el)) { const r = JSON.parse(l); if (r[ITEM] === 5296) continue; const x = k ? JSON.stringify([r[KNOWN]]) : JSON.stringify(few(r)); if (r[ITEM] && !greek.has(r[ITEM])) greek.set(r[ITEM], x); else alone.push(x); }
const known = x => { const r = JSON.parse(x); return r[k ? 0 : KNOWN] * GREEK_SHARE; };
let count = 0; const seen = new Set(), pops = [], own = []; for await (const l of lines(en)) { const r = JSON.parse(l), h = hash(r[T]); if (r[ITEM] === 5296) continue; count++; own.push(r[KNOWN]); const g = greek.get(r[ITEM]); if (g) seen.add(r[ITEM]); pops.push(g ? Math.max(r[KNOWN], known(g)) : r[KNOWN]); }
for (const [i, g] of greek) if (!seen.has(i)) pops.push(known(g)); for (const g of alone) pops.push(known(g)); seen.clear();
const best = Float64Array.from(own).sort().reverse(), all = Float64Array.from(pops).sort().reverse(), least = best[Math.min(FIRST, best.length) - 1], rest = best.length - FIRST, edge = i => (i <= 0 ? least : i >= n - 1 ? -1 : best[FIRST + Math.floor(rest * i / (n - 1))]), high = edge(k - 1), low = edge(k); own.length = pops.length = 0; say(`${count} English pages, ${all.length} in all; shelf ${k} of ${n}: standing below ${high} down to ${low}`);
async function* pages() {
  for await (const l of lines(en)) { const r = JSON.parse(l); if (r[ITEM] === 5296) continue; const g = greek.get(r[ITEM]); if (k) { if (!g && r[KNOWN] < high && r[KNOWN] >= low) yield join(few(r), null); } else if (g || r[KNOWN] >= least) { if (g) greek.delete(r[ITEM]); yield join(few(r), g ? JSON.parse(g) : null); } }
  if (!k) for (const g of [...greek.values(), ...alone]) yield join(null, JSON.parse(g));
}
const { head, order, seconds } = await buildIndex(pages(), out, { say, near: 0 }), rank = v => { let a = 0, b = all.length; while (a < b) { const m = (a + b) >> 1; if (all[m] > v) a = m + 1; else b = m; } return a; }, at = []; for (let i = 0; i < head.pages; i += EVERY) at.push(Math.max(i, rank(order.pr[order.old[i]])));
Object.assign(head, { stand: { every: EVERY, at }, of: all.length }); fs.writeFileSync(path.join(out, 'head.json'), JSON.stringify(head)); const size = fs.readdirSync(out).reduce((s, f) => s + fs.statSync(path.join(out, f)).size, 0); console.log(JSON.stringify({ ...head, stand: undefined, seconds: Math.round(seconds), MB: Math.round(size / 1e6), perPage: Math.round(size / head.pages), rssMB: Math.round(process.memoryUsage().rss / 1e6) }));
