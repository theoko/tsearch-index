#!/usr/bin/env node
// What the index brings for every question, packed into lines of a log, to work on the order of the pages elsewhere. Usage: node src/dump.mjs <folder of the site> <folder of an index> [how many pages for a question]
import { gzipSync } from 'node:zlib'; import { core, source, QUESTIONS } from './judge.mjs'; import { words } from '../web/terms.js';
const [site, where, many = 100] = process.argv.slice(2), { E, CASES, Wide } = await core(site), from = await source(where), index = from.open(from.now), same = (a, b) => words(a || '').join(' ') === words(b).join(' '); await index.large.start();
const wide = new Wide(E, { load: async () => from }), rows = []; await wide.start();
for (const c of [...CASES.map(c => ({ q: c.q, set: 'old', want: [String(c.want)] })), ...QUESTIONS]) {
  const { texts } = await wide.bring(c.q, false), got = [];
  for (const t of texts) {
    const r = await index.rank(t, { limit: 3000, whole: true }), at = c.set === 'old' ? null : new Set((await Promise.all(c.want.map(w => index.titled(w)))).filter(x => x !== null)), place = at ? 1 + r.hits.findIndex(h => at.has(h.page)) : null, list = r.hits.slice(0, +many); if (place > +many) list.push(r.hits[place - 1]);
    const d = await index.pages(list.map(h => h.page)); got.push({ t, found: r.found, seen: r.seen, place, hits: list.map((h, n) => [h.page, +h.score.toFixed(4), h.name, h.has, d[n].wiki, d[n].t, d[n].e, d[n].b, d[n].g]) });
  }
  rows.push({ ...c, got });
}
const s = gzipSync(JSON.stringify(rows), { level: 9 }).toString('base64'); for (let i = 0; i < s.length; i += 8000) console.log('D ' + s.slice(i, i + 8000)); console.log(`${rows.length} questions, ${s.length} letters`);
