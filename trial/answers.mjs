#!/usr/bin/env node
// How many real questions the shelves answer: is the page there, and how often does it come first, among three, among ten?
// Usage: node trial/answers.mjs <questions.json from trial/asked.mjs> <how many> <show> <folder of shelf 0> <folder of shelf 1> …
import fs from 'node:fs'; import { pathToFileURL } from 'node:url'; import { Shelves } from './shelves.mjs'; import { words } from '../web/terms.js';
const flat = s => words(s || '').join(' '), has = (text, a) => a.some(x => { const k = flat(x); return k && ` ${text} `.includes(` ${k} `); });
/** For each question the place of the page that has the answer, and of the first page whose title or opening says a short answer. 0: not among `limit`. */
export async function answers(list, index, { limit = 10, ask } = {}) {
  const rows = []; for (const x of list) {
    const own = new Set((await index.find(x.t)).map(([i]) => i)), r = await index.rank(x.q, { limit, ask }), d = await index.pages(r.hits.map(h => h.page)), is = d.map(p => own.has(p.page) || flat(p.t) === flat(x.t));
    rows.push({ ...x, there: own.size > 0, place: 1 + is.indexOf(true), says: x.a.length ? 1 + d.findIndex(p => has(flat(p.t + ' ' + p.b), x.a)) : null, top: d.slice(0, 3).map(p => p.t) });
  } return rows;
}
export const sum = rows => { const n = rows.length, short = rows.filter(r => r.says !== null), pct = (k, of = n) => +(100 * k / of).toFixed(1), at = (k, l = rows, by = 'place') => l.filter(r => r[by] && r[by] <= k).length; return { questions: n, there: pct(rows.filter(r => r.there).length), first: pct(at(1)), among3: pct(at(3)), among10: pct(at(10)), short: short.length, says1: pct(at(1, short, 'says'), short.length), says3: pct(at(3, short, 'says'), short.length), says10: pct(at(10, short, 'says'), short.length) }; };
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const [file, many, show, ...dirs] = process.argv.slice(2), all = JSON.parse(fs.readFileSync(file)), list = all.filter((_, i) => i % Math.max(1, Math.floor(all.length / many)) === 0).slice(0, many), n = new Shelves(dirs).l.map(f => f.h.pages);
  for (let k = 1; k <= dirs.length; k = k === dirs.length ? k + 1 : Math.min(dirs.length, k * 2)) { const index = new Shelves(dirs), ask = dirs.slice(0, k).map((_, i) => i), t = performance.now(), rows = await answers(list, index, { ask }); if (k === dirs.length) console.log(rows.filter(r => r.place !== 1).slice(0, show).map(r => `${r.q} | wanted ${r.t}${r.there ? '' : ' (not there)'} at ${r.place || 'none'} | ${r.top.join(' | ')}`).join('\n')); console.log(JSON.stringify({ shelves: k, pages: n.slice(0, k).reduce((s, x) => s + x, 0), ...sum(rows), ms: Math.round((performance.now() - t) / rows.length), kB: Math.round(index.bytes / rows.length / 1000) })); }
}
