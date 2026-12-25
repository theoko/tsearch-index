#!/usr/bin/env node
// How many real questions the shelves answer. Two counts: the answer stands in the title or the opening text of a page that was found ("says"), or somewhere on the page, as far as its words show ("has").
// Usage: node trial/answers.mjs <questions.json from trial/asked.mjs> <how many> <show> <folders of shelves, with commas> [the same shelves with every word, for "has"]
import fs from 'node:fs'; import { pathToFileURL } from 'node:url'; import { Shelves } from './shelves.mjs'; import { words, terms } from '../web/terms.js';
const flat = s => words(s || '').join(' '), says = (text, a) => a.some(x => { const k = flat(x); return k && ` ${text} `.includes(` ${k} `); });
/** Asks an index with every word of its pages whether a page has all words of an answer. */
class Have { constructor(shelves) { this.s = shelves; this.kept = new Map(); }
  async pages(k, w) { const key = k + w; if (!this.kept.has(key)) { const f = this.s.l[k], [x] = await f.find(['w' + w]); let set = new Set(); if (x) { const t = { ...x }; f.open(t, await f.files.read('post', t.from, t.from + t.bytes), t.bytes); set = new Set(t.pages.subarray(0, t.size)); } this.kept.set(key, set); if (this.kept.size > 400) this.kept.delete(this.kept.keys().next().value); } return this.kept.get(key); }
  async has(i, a) { const [k, j] = this.s.where(i); for (const x of a) { const l = terms(x); if (!l.length) continue; let ok = true; for (const w of l) if (!(await this.pages(k, w)).has(j)) { ok = false; break; } if (ok) return true; } return false; } }
export async function answers(list, index, { limit = 10, ask, have } = {}) {
  const rows = []; for (const x of list) { const r = await index.rank(x.q, { limit, ask }), d = await index.pages(r.hits.map(h => h.page)); let n = 0; if (have) for (const [k, p] of d.entries()) if (says(flat(p.t + ' ' + p.b), x.a) || await have.has(p.page, x.a)) { n = k + 1; break; }
    rows.push({ ...x, says: 1 + d.findIndex(p => says(flat(p.t + ' ' + p.b), x.a)), has: n, top: d.slice(0, 3).map(p => p.t) }); } return rows;
}
export const sum = (rows, by) => { const at = k => +(100 * rows.filter(r => r[by] && r[by] <= k).length / rows.length).toFixed(1); return { first: at(1), among3: at(3), among10: at(10) }; };
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const [file, many, show, a, b] = process.argv.slice(2), dirs = a.split(','), all = JSON.parse(fs.readFileSync(file)), list = all.filter((_, i) => i % Math.max(1, Math.floor(all.length / many)) === 0).slice(0, many), have = b ? new Have(new Shelves(b.split(','))) : null;
  for (let k = 1; k <= dirs.length; k = k === dirs.length ? k + 1 : Math.min(dirs.length, k * 2)) { const index = new Shelves(dirs), ask = dirs.slice(0, k).map((_, i) => i), t = performance.now(), rows = await answers(list, index, { ask, have }); if (k === dirs.length) console.log(rows.filter(r => r.says !== 1).slice(0, show).map(r => `${r.q} | ${r.a[0]} | says ${r.says || 'none'}${have ? `, has ${r.has || 'none'}` : ''} | ${r.top.join(' | ')}`).join('\n')); console.log(JSON.stringify({ shelves: k, pages: index.l.slice(0, k).reduce((s, f) => s + f.h.pages, 0), questions: rows.length, says: sum(rows, 'says'), has: have ? sum(rows, 'has') : undefined, ms: Math.round((performance.now() - t) / rows.length), kB: Math.round(index.bytes / rows.length / 1000) })); }
}
