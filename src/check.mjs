#!/usr/bin/env node
// Searches a large index for the titles of its own pages, so that nobody has to try searches by hand: a page must come first for its name, unless a better known page has the same name.
// Usage: node src/check.mjs <folder of an index> [every how many pages] [least share that must be right]
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads'; import { fromDisk } from './hour.mjs'; import { Index } from '../web/index.js'; import { words } from '../web/terms.js';
const bare = t => words(t.replace(/\s*\([^)]*\)$/, '')).join(' ');
/** Searches for page numbers from, from + step, …. Gives { asked, right, first ten: …, missed: [[title, what came first]] }. */
export async function titles(dir, from = 0, step = 1) {
  const head = JSON.parse(fs.readFileSync(path.join(dir, 'head.json'))), I = new Index({ large: { path: '', head } }, '', () => fromDisk(dir)), n = { asked: 0, right: 0, ten: 0, missed: [] };
  for (let i = from; i < head.pages; i += step) {
    const [d] = await I.pages([i]); for (const name of new Set([d.t, d.e].filter(Boolean))) { if (!words(name).length) continue; n.asked++; const r = await I.rank(name, { limit: 10 }), first = r.hits[0]?.page; if (first === i) { n.right++; n.ten++; continue; } if (r.hits.some(h => h.page === i)) n.ten++;
      const [x] = first === undefined ? [null] : await I.pages([first]), named = x && first < i && [x.t, x.e].some(t => t && (bare(t) === bare(name) || words(t).join(' ') === words(name).join(' '))); if (named) { n.right++; continue; } if (n.missed.length < 400) n.missed.push([name, x ? x.t : '', i]); }
    if (I.large.b?.size > 150) I.large.b.clear(); I.large.files.kept.clear();
  } return n;
}
export async function all(dir, every = 1, threads = os.availableParallelism()) { const l = await Promise.all(Array.from({ length: threads }, (_, k) => new Promise((done, no) => { const w = new Worker(new URL(import.meta.url), { workerData: { dir, from: k * every, step: threads * every } }); w.once('message', done); w.once('error', no); }))), sum = { asked: 0, right: 0, ten: 0, missed: [] }; for (const x of l) { sum.asked += x.asked; sum.right += x.right; sum.ten += x.ten; sum.missed.push(...x.missed); } sum.share = +(sum.right / sum.asked).toFixed(4); sum.missed.sort((a, b) => a[2] - b[2]); return sum; }
if (!isMainThread && workerData?.dir) parentPort.postMessage(await titles(workerData.dir, workerData.from, workerData.step));
else if (process.argv[1] && import.meta.url === new URL('file://' + path.resolve(process.argv[1])).href) { const [dir, every, least] = process.argv.slice(2), t = Date.now(), { missed, ...n } = await all(dir, +every || 1); console.log(JSON.stringify({ ...n, seconds: Math.round((Date.now() - t) / 1000) })); for (const [q, got, i] of missed.slice(0, 60)) console.log(`missed: ${q} → ${got || 'nothing'} (page ${i})`); if (least && n.share < +least) { console.error(`only ${n.share} of the titles bring their own page first, at least ${least} must`); process.exit(1); } }
