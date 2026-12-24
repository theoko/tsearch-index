#!/usr/bin/env node
// The pages that the index shows beside a page, to look at how pages are tied. Usage: node src/near.mjs <folder or address of an index> <how many pages by chance> <title, with + for spaces> …
import { source } from './judge.mjs';
const [where, chance, ...titles] = process.argv.slice(2), from = await source(where), index = from.open(from.now); await index.ready;
const show = async (i, how) => { const [d] = await index.pages([i]), [{ near }] = await index.near([i]); console.log(`${how} ${d.t || d.e}: ${near.map(x => x[1]).join(' | ')}`); };
for (const t of titles.map(x => x.replaceAll('+', ' '))) { const i = await index.titled(t); if (i === null) console.log(`asked ${t}: no such page`); else await show(i, 'asked'); }
// By chance, half among the known pages: page numbers go by standing.
const n = from.now.large.head.pages; for (let k = 0; k < +chance; k++) await show(Math.floor(k % 2 ? Math.random() * n : n ** (0.5 + Math.random() / 2)), 'chance');
