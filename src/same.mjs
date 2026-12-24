#!/usr/bin/env node
// What the published index gives away for speed: how many of its ten best pages would still be there if every list of words were read to its end. And what a search costs the two hosts.
// Usage: node src/same.mjs <how many real questions> <address, ending in a slash>
import fs from 'node:fs'; import { pathToFileURL } from 'node:url'; import { open } from '../web/index.js'; import { Far, overHttp } from '../web/far.js';
/** The share of the pages in `want` that `got` has too, or null when nothing was to be found. */
export const shared = (got, want) => { const has = new Set(got.map(h => h.page)); return want.length ? want.filter(h => has.has(h.page)).length / want.length : null; };
export const middle = l => [...l].sort((a, b) => a - b)[l.length >> 1];
/** Every so many-th of a list, so that the same questions are asked each time. */
export const spread = (l, n) => { const step = Math.max(1, Math.floor(l.length / n)); return l.filter((_, i) => i % step === 0).slice(0, n); };
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const [n, root] = process.argv.slice(2), asked = JSON.parse(fs.readFileSync(new URL('../test/asked.json', import.meta.url))).asked, list = spread(asked, +n), now = await (await fetch(`${root}now.json?same=${Date.now()}`)).json(); if (!now.rest) throw new Error('nothing but the best known pages is published');
  const I = open(now, root, undefined, { rest: true }), whole = new Far({ ...now.rest.head }, overHttp(now.rest.path)); await I.start(); await whole.start(); const same = [], cost = { all: [], rest: [], kB: [], far: [] }; let silent = 0;
  for (const { q } of list) {
    const a = { ...I.cost }, f = I.rest.files, [r0, b0] = [f.requests, f.bytes], r = await I.rank(q); if (r.silent) silent++; cost.all.push(I.cost.requests - a.requests); cost.kB.push((I.cost.bytes - a.bytes) / 1000); cost.rest.push(f.requests - r0); cost.far.push((f.bytes - b0) / 1000);
    const x = shared((await I.rest.rank(q, { limit: 10 })).hits, (await whole.rank(q, { limit: 10, whole: true })).hits); if (x !== null) same.push([x, q]);
  }
  const mean = l => l.reduce((s, x) => s + x, 0) / l.length; console.log(JSON.stringify({ questions: list.length, silent, pages: now.rest.head.pages, 'of ten the same': +(100 * mean(same.map(x => x[0]))).toFixed(1), 'all ten the same': +(100 * same.filter(x => x[0] === 1).length / same.length).toFixed(1), requests: { middle: middle(cost.all), mean: Math.round(mean(cost.all)) }, 'requests to the rest': { middle: middle(cost.rest), mean: Math.round(mean(cost.rest)) }, kB: { middle: Math.round(middle(cost.kB)), mean: Math.round(mean(cost.kB)) }, 'kB of the rest': Math.round(middle(cost.far)) }));
  console.log(same.sort((a, b) => a[0] - b[0]).slice(0, 15).map(([x, q]) => `${Math.round(10 * x)} of 10 | ${q}`).join('\n'));
}
