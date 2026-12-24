#!/usr/bin/env node
// How many of the questions that people typed into Google the search of the site answers: its engine, its own pages and the large index together. The answer has to stand in the title or the opening text of a page that was found.
// Usage: node trial/wide.mjs <folder of the site> <folder of an index> [part=0/3] [show]   part: every third question from the first on, so that rules can be fitted on some and tried on others
import fs from 'node:fs'; import { pathToFileURL } from 'node:url'; import { core, source } from '../src/judge.mjs'; import { words } from '../web/terms.js';
export const ASKED = () => JSON.parse(fs.readFileSync(new URL('../test/asked.json', import.meta.url))).asked;
export const flat = s => words(s || '').join(' '), says = (text, a) => a.some(x => { const k = flat(x); return k && ` ${text} `.includes(` ${k} `); });
export const part = (l, p) => { const [k, n] = p.split('/').map(Number); return l.filter((_, i) => i % n === k); };
export const sum = (rows, by = 'says') => { const at = k => +(100 * rows.filter(r => r[by] && r[by] <= k).length / rows.length).toFixed(1); return { first: at(1), among3: at(3), among10: at(10) }; };
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const [site, where, p = '0/3', show = 0] = process.argv.slice(2), { E, Wide } = await core(site), from = await source(where), wide = new Wide(E, { load: async () => from }); await wide.start(); const rows = [], t = performance.now();
  for (const x of part(ASKED(), p)) { const r = await wide.search(x.q); rows.push({ ...x, says: 1 + r.hits.slice(0, 10).findIndex(h => says(flat([h.d.t, h.d.b].join(' ')), x.a)), top: r.hits.slice(0, 4).map(h => h.d.t) }); }
  console.log(rows.filter(r => r.says !== 1).slice(0, +show).map(r => `${r.q} | ${r.a[0]} | ${r.says || 'none'} | ${r.top.join(' | ')}`).join('\n')); console.log(JSON.stringify({ questions: rows.length, ...sum(rows), ms: Math.round((performance.now() - t) / rows.length) }));
}
