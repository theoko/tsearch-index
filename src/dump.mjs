#!/usr/bin/env node
// What the index has for every question, packed into the lines of a log, to work on the order of the pages elsewhere. Usage: node src/dump.mjs <folder of the site> <folder of an index> [how many pages for a question] [new|all]
// For each text that is searched: the words with their counts, and for each page its number, the weight of each word in it, what it is called, and its texts. The pages that were wanted are always there, with their place.
import { gzipSync } from 'node:zlib'; import { core, source, QUESTIONS } from './judge.mjs'; import { words } from '../web/terms.js';
const [site, where, many = 100, what = 'all'] = process.argv.slice(2), { E, CASES, Wide } = await core(site), from = await source(where), index = from.open(from.now), F = index.large; await F.start();
const wide = new Wide(E, { load: async () => from }), rows = []; await wide.start();
for (const c of [...(what === 'new' ? [] : CASES.map(c => ({ q: c.q, set: 'old', want: [] }))), ...QUESTIONS]) {
  const { texts } = await wide.bring(c.q, false), got = []; const typed = words(c.q).join(' '); if (!texts.includes(typed)) texts.push(typed); const better = E.suggest(c.q); for (const t of better ? [words(E.read(better).text).join(' '), words(better).join(' ')] : []) if (t && !texts.includes(t)) texts.push(t); const plain = words(E.read(c.q).text).join(' '); if (plain && !texts.includes(plain)) texts.push(plain);
  for (const t of texts) {
    const look = await F.look(t), W = new Map(); for (const [n, w] of look.words.entries()) if (w?.df) { const l = { ...w }; F.open(l, await F.files.read('post', w.from, w.from + w.bytes), w.bytes); l.pages.subarray(0, l.size).forEach((p, j) => { let a = W.get(p); if (!a) W.set(p, a = {}); a[n] = l.weights[j]; }); }
    const r = await index.rank(t, { limit: 1e9, whole: true }), at = new Set((await Promise.all(c.want.map(w => index.titled(w)))).filter(x => x !== null)), place = 1 + r.hits.findIndex(h => at.has(h.page)), list = r.hits.slice(0, +many); if (place > +many) list.push(r.hits[place - 1]); if (!place) for (const p of at) list.push({ page: p, score: 0, name: 0 });
    const d = await index.pages(list.map(h => h.page)); got.push({ t, q: r.q, df: r.found.map(x => x.df), seen: r.seen, place, names: look.names, hits: list.map((h, n) => [h.page, +h.score.toFixed(4), W.get(h.page) || {}, d[n].wiki, d[n].t, d[n].e, d[n].b, d[n].g]) }); F.files.kept.clear();
  }
  rows.push({ ...c, got });
}
const s = gzipSync(JSON.stringify({ n: index.n, avg: index.avg, stand: null, rows }), { level: 9 }).toString('base64'); for (let i = 0; i < s.length; i += 8000) console.log('D ' + s.slice(i, i + 8000)); console.log(`${rows.length} questions, ${s.length} letters`);
