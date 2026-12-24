#!/usr/bin/env node
// Why does a search bring what it brings? For each question: the texts that are searched for, the best pages of the large index with their points and what they are called by, and the order in the end.
// Usage: node src/why.mjs <folder of the site> <folder of an index> <question, with + for spaces> …
import { core, source } from './judge.mjs';
const [site, where, ...all] = process.argv.slice(2), { E, Wide } = await core(site), from = await source(where), wide = new Wide(E, { load: async () => from }); await wide.start();
for (const q of all.map(x => x.replaceAll('+', ' '))) {
  const b = await wide.bring(q, false), r = await wide.search(q); console.log(`\n${q}: searched as ${b.texts.join(' / ')}, ${b.found.map(f => `${f.w} ${f.df}`).join(', ')}, kept ${b.kept.toFixed(2)}`);
  b.list.map((x, n) => [x, b.pages[n]]).sort((a, b) => b[0].score - a[0].score).slice(0, 8).forEach(([x, d]) => console.log(`  ${x.score.toFixed(2)} ${d.t}${d.e ? ` (${d.e})` : ''} #${x.page} name ${x.name}${x.first ? ' first' : ''} worth ${x.worth.toFixed(2)}`)); console.log('  => ' + r.hits.slice(0, 6).map(h => `${h.d.t} ${h.score.toFixed(2)}`).join(' | '));
}
