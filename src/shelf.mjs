#!/usr/bin/env node
// Makes an index of pages that are not Wikipedia's: a shelf of their own, as questions with answers are, or the pages of public bodies. A shelf is searched by itself, beside the index of Wikipedia, and only for a search in its language.
// It is made when its source has something new and not every week, so it takes no room twice. Many machines can share the work: each makes the index of a share, from the best known pages down, and one joins them.
//   share   <records> <out> [k/n=0/1] [most]       records: a folder of <name>.gz with one page a line: { t, b, also: other names, g: more lines to show, url, el, time, votes, pop: how well known, more, says }. `most`: only so many pages, the best known ones
//   finish  <out> <address> <indexes, with commas>    joins them and writes <out>.json, which the hourly run puts into now.json. NAME is what the shelf is called, READ of when its pages are, SPEAKS its languages, FROM where they come from
import fs from 'node:fs'; import path from 'node:path'; import { pathToFileURL } from 'node:url';
import { lines } from './top.mjs'; import { buildIndex, hash, PART } from './build.mjs'; import { merge } from './merge.mjs'; import { EN, EL } from '../web/far.js';
/** How many words a page has on average, the same for every share, so that all weigh words the same way. */
export const MEAN = 120; const BIG = 64 << 20;
const files = dir => fs.readdirSync(dir).filter(f => f.endsWith('.gz') && !f.endsWith('.pairs.gz')).sort().map(f => path.join(dir, f));
/** How well known a page is, never the same for two of them. */
export const known = r => (r.pop || 0) + hash(r.url) / 2 ** 53;
/** The page as the builder takes it. */
export const paged = r => ({ wiki: r.el ? EL : EN, time: r.time || 0, t: r.t, e: (r.also || []).join(' | '), b: r.b, g: r.g || '', url: r.url, votes: r.votes || 0, more: r.more || '', says: r.says || '', pop: known(r) });
/** Where share k of n begins and ends, by how well known its pages are. */
export async function edges(dir, k, n, most = Infinity) { const l = []; for await (const s of lines(files(dir))) l.push(known(JSON.parse(s))); const all = Float64Array.from(l).sort().reverse(), have = Math.min(all.length, most), at = i => Math.floor(have * i / n); return { from: k ? all[at(k)] : Infinity, to: all[at(k + 1) - 1] ?? 0, pages: at(k + 1) - at(k), have, all: all.length }; }
export async function share(dir, out, { k = 0, n = 1, most = Infinity, part = n > 1 ? BIG : PART, say = () => {} } = {}) {
  const e = await edges(dir, k, n, most); say(JSON.stringify({ share: `${k}/${n}`, ...e })); async function* pages() { for await (const l of lines(files(dir))) { const r = JSON.parse(l), v = known(r); if (v >= e.to && (v <= e.from || !k)) yield paged(r); } }
  const { head } = await buildIndex(pages(), out, { say, near: 0, mean: MEAN, part, names: false }); return head;
}
/** What the hourly run has to know of a shelf. */
export async function finish(out, address, dirs, { name, read = '', speaks = ['en'], from = '', part = PART, say = () => {} } = {}) {
  let head; if (dirs.length > 1) head = await merge(dirs, out, { part, say }); else { if (path.resolve(dirs[0]) !== path.resolve(out)) fs.cpSync(dirs[0], out, { recursive: true }); head = JSON.parse(fs.readFileSync(path.join(out, 'head.json'))); }
  const result = { name, path: address, read, speaks, from, head }; fs.writeFileSync(out.replace(/\/$/, '') + '.json', JSON.stringify(result)); return result;
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const [what, ...a] = process.argv.slice(2), t = Date.now(), say = s => console.error(`${Math.round((Date.now() - t) / 1000)} s ${s}`), E = process.env;
  if (what === 'share') { const [k, n] = (a[2] || '0/1').split('/').map(Number); console.log(JSON.stringify(await share(a[0], a[1], { k, n, most: +a[3] || Infinity, say }))); }
  else if (what === 'finish') console.log(JSON.stringify(await finish(a[0], a[1], a[2].split(','), { name: E.NAME, read: E.READ, speaks: (E.SPEAKS || 'en').split(','), from: E.FROM, say })));
  else { console.error('share or finish'); process.exit(2); }
}
