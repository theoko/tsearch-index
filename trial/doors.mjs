#!/usr/bin/env node
// Does a search for the website of something lead to the right one? Pages of an index are asked for by their name with "website" after it: some that have a website and some that have none. A website that is shown for a page without one is wrong.
// Usage: node trial/doors.mjs <folder of the site> <folder of an index> [how many of each] [show]
import { pathToFileURL } from 'node:url'; import path from 'node:path'; import { core, source } from '../src/judge.mjs';
const [site, where, many = 500, show = 0] = process.argv.slice(2), at = f => import(pathToFileURL(path.resolve(site, f)).href), { E, Wide } = await core(site), { Large } = await at('tsearch/far-page.js'), { door } = await at('tsearch/website.js'), from = await source(where); from.now.at ||= new Date().toISOString(); from.now.pages ||= from.now.large.head.pages; const wide = new Wide(E, { load: async () => from }), L = new Large(E, wide); await wide.start();
const index = wide.index || (await wide.search('water')).index, n = index.now.large.head.pages, sets = { 'with a website': [], 'without one': [] };
// The known pages are asked for more often: of the 60,000 best known every so many-th, then on.
for (let i = 0; Object.values(sets).some(l => l.length < many) && i < n; i += 37) { const [d] = await index.pages([i]); if (!d || /\(|,|^(?:List of|\d)/.test(d.t)) continue; const l = sets[d.site ? 'with a website' : 'without one']; if (l.length < many) l.push(d); }
for (const [name, l] of Object.entries(sets)) {
  const c = { asked: 0, 'not read as a website': 0, right: 0, 'none shown': 0, another: 0 }, odd = [];
  for (const d of l) { const el = !d.g && /[α-ω]/i.test(d.t), q = el ? `${d.t} ιστοσελίδα` : `${d.t} website`, to = door(q); c.asked++; if (!to) { c['not read as a website']++; continue; } const r = await L.search(q, { name: to.name }); if (!r.door) c['none shown']++; else if (d.site && r.door.site === d.site) c.right++; else { c.another++; odd.push(`${q} | ${d.site || 'none'} | ${r.door.t} | ${r.door.site}`); } }
  console.log(name, JSON.stringify(c)); console.log(odd.slice(0, +show).join('\n'));
}
