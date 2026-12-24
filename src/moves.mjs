#!/usr/bin/env node
// Where the readers of Wikipedia go on from a page. Wikimedia counts it each month, without saying who: how often a link on one page led to another, from ten times on (dumps.wikimedia.org/other/clickstream).
// Usage: curl …/clickstream-enwiki-2026-11.tsv.gz | gzip -dc | node src/moves.mjs <en.gz> <out.gz> [what stands before the titles, "el:" for the Greek ones]   Lines of the output: [title, next title, times, next title, times, …], the most used first.
import { pathToFileURL } from 'node:url'; import { lines, writer } from './top.mjs'; import { T } from './record.mjs';
export const MOST = 24;
/** A title with quotation marks in it stands between two more, and each of its own has a sign before it. */
const QUOTED = /^".+"$/;
/** From pieces of the file (from, to, type, times, with tabs between) to a map: page → [[page, times], …]. `titles`: title → number of the pages that count. */
export async function moves(pieces, titles) {
  const all = new Map(), dec = new TextDecoder(), best = l => l.sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, MOST); let rest = '', read = 0; const id = s => { const t = s.includes('_') ? s.replaceAll('_', ' ') : s; return titles.get(t) ?? (QUOTED.test(t) ? titles.get(t.slice(1, -1).replace(/[\\"]"/g, '"')) : undefined); };
  const take = l => { read++; const a = l.indexOf('\t'), b = l.indexOf('\t', a + 1), c = l.indexOf('\t', b + 1); if (c < 0 || l.slice(b + 1, c) !== 'link') return; const i = id(l.slice(0, a)); if (i === undefined) return; const j = id(l.slice(a + 1, b)), n = +l.slice(c + 1); if (j === undefined || j === i || !(n > 0)) return; let m = all.get(i); if (!m) all.set(i, m = []); m.push([j, n]); if (m.length > MOST * 8) all.set(i, best(m)); };
  for await (const p of pieces) { const l = (rest + dec.decode(p, { stream: true })).split('\n'); rest = l.pop(); for (const x of l) take(x); } if (rest) take(rest); for (const [i, m] of all) all.set(i, best(m)); return { all, read };
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const [en, out, pre = ''] = process.argv.slice(2), titles = new Map(), name = []; for await (const l of lines([en])) { const t = JSON.parse(l)[T]; if (!titles.has(t)) { titles.set(t, name.length); name.push(t); } }
  const { all, read } = await moves(process.stdin, titles), W = writer(out); let ties = 0; for (const [i, m] of all) { ties += m.length; await W.put(JSON.stringify([pre + name[i], ...m.flatMap(([j, n]) => [pre + name[j], n])])); } const bytes = await W.end();
  console.log(JSON.stringify({ rows: read, titles: name.length, pages: all.size, moves: ties, bytes })); if (all.size < titles.size / 50) { console.error('hardly a page has a next page'); process.exit(1); }
}
