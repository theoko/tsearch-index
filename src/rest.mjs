#!/usr/bin/env node
// Makes the index of all English pages that the large index does not have. Many machines share the work: each reads a part of Wikimedia's weekly files and sorts its pages into shares by how well known they are, each makes the index of one share, and one joins them.
//   plan    <folder of a large index> <rows.gz> <out> [rest.json of the time before]     what the others have to know: which pages the large index has, and where a share ends
//   sort    <plan> <out> <name of the file>  < lines of one weekly file                    records into <out>/<share>/<name>.gz, how well known they are into <out>/known/<name>.bin
//   share   <plan> <known> <folder of records> <out>                                       the index of one share, with the websites of <plan>/sites.gz when it is there
//   finish  <plan> <known> <out> <address> <indexes, with commas>                          joins them and writes <out>.json, which the hourly run puts into now.json
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import readline from 'node:readline'; import { pathToFileURL } from 'node:url';
import { record, KNOWN, TO } from './record.mjs'; import { join, GREEK_SHARE } from './source.mjs'; import { lines, writer } from './top.mjs'; import { buildIndex, PART } from './build.mjs'; import { merge } from './merge.mjs'; import { sites } from './sites.mjs';
/** How well known the last page of each share is, but for the last share: what makes six of the same size with the files of 20 December 2026. The next time the numbers come from the index before. */
export const EDGES = [0.0022639, 0.0011505, 0.0006454, 0.00036683, 0.00018985], STEPS = 500, BIG = 64 << 20;
const json = f => JSON.parse(fs.readFileSync(f)), floats = f => { const b = fs.readFileSync(f); return new Float64Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
/** From the rows that the hourly run has of the large index: [English, Greek, …] with [title, how well known, …, number of the page]. */
export async function plan(large, rows, out, before = null) {
  const head = json(path.join(large, 'head.json')), ids = [], pops = []; for await (const l of lines([rows])) { const [en, el] = JSON.parse(l); if (en) ids.push(en[3]); pops.push(Math.max(en?.[1] || 0, (el?.[1] || 0) * GREEK_SHARE)); } if (pops.length !== head.pages) throw new Error(`${pops.length} rows for ${head.pages} pages`);
  fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(path.join(out, 'has.gz'), zlib.gzipSync(ids.sort((a, b) => a - b).join('\n'))); fs.writeFileSync(path.join(out, 'large.bin'), Buffer.from(Float64Array.from(pops).buffer)); const p = { large: path.basename(path.resolve(large)), mean: head.avg, edges: before?.edges || EDGES }; fs.writeFileSync(path.join(out, 'plan.json'), JSON.stringify(p)); return { ...p, english: ids.length, pages: pops.length };
}
/** In which share a page belongs. Each share ends before the next begins. */
export const shareOf = (known, edges) => { let k = 0; while (k < edges.length && known < edges[k]) k++; return k; };
export async function sort(planned, out, name, input) {
  const { edges } = json(path.join(planned, 'plan.json')), has = new Set(zlib.gunzipSync(fs.readFileSync(path.join(planned, 'has.gz'))).toString().split('\n').map(Number)), n = { lines: 0, pages: 0, had: 0 }, known = [], W = []; for (let k = 0; k <= edges.length; k++) { fs.mkdirSync(path.join(out, String(k)), { recursive: true }); W.push(writer(path.join(out, String(k), name + '.gz'), 4)); } fs.mkdirSync(path.join(out, 'known'), { recursive: true });
  for await (const line of input) {
    if (!line) continue; n.lines++; let d; try { d = JSON.parse(line); } catch { n.broken = (n.broken || 0) + 1; continue; } if (d.index && !d.title) continue; d = d._source || d.source || d; if (has.has(d.page_id)) { n.had++; continue; } const r = record(d); if (typeof r === 'string') { n[r] = (n[r] || 0) + 1; continue; }
    r[TO] = []; n.pages++; known.push(r[KNOWN]); await W[shareOf(r[KNOWN], edges)].put(JSON.stringify(r));
  }
  await Promise.all(W.map(w => w.end())); fs.writeFileSync(path.join(out, 'known', name + '.bin'), Buffer.from(Float64Array.from(known).buffer)); return n;
}
const joined = l => { const x = new Float64Array(l.reduce((s, x) => s + x.length, 0)); let n = 0; for (const y of l) { x.set(y, n); n += y.length; } return x; }, down = x => x.sort().reverse();
/** How well known the pages are: those of the large index in their order there, and those of the rest and all together from the best known on. */
export function standing(planned, known) { const large = floats(path.join(planned, 'large.bin')), rest = joined(fs.readdirSync(known).filter(f => f.endsWith('.bin')).sort().map(f => floats(path.join(known, f)))); return { large, rest: down(rest), all: down(joined([large, rest])) }; }
/** How many pages are better known than `v`. */
export const rank = (all, v) => { let a = 0, b = all.length; while (a < b) { const m = (a + b) >> 1; if (all[m] > v) a = m + 1; else b = m; } return a; };
/** Where the pages of an index stand among all, in as many steps as a head can carry. `known(i)`: how well known its page i is. */
export const steps = (all, n, known) => { const every = Math.ceil(n / STEPS) || 1, at = []; for (let i = 0; i < n; i += every) at.push(rank(all, known(i))); return { every, at }; };
export async function share(planned, known, records, out, { say = () => {} } = {}) {
  const { mean } = json(path.join(planned, 'plan.json')), { all } = standing(planned, known), files = fs.readdirSync(records).filter(f => f.endsWith('.gz')).sort().map(f => path.join(records, f)); async function* pages() { for await (const l of lines(files)) yield join(JSON.parse(l), null); }
  const { head, order } = await buildIndex(pages(), out, { say, near: 0, mean, part: BIG, sites: fs.existsSync(path.join(planned, 'sites.gz')) ? await sites(path.join(planned, 'sites.gz')) : null }); Object.assign(head, { stand: steps(all, head.pages, i => order.pr[order.old[i]]), of: all.length }); fs.writeFileSync(path.join(out, 'head.json'), JSON.stringify(head)); return head;
}
export async function finish(planned, known, out, address, dirs, { read = '', say = () => {}, part = PART } = {}) {
  const { large } = json(path.join(planned, 'plan.json')), S = standing(planned, known), n = S.rest.length, first = steps(S.all, S.large.length, i => S.large[i]), head = await merge(dirs, out, { part, say, extra: { first } }); if (head.of !== S.all.length) throw new Error(`the shares count ${head.of} pages in all and not ${S.all.length}`);
  // A share may lack some pages: of two with the same title it has one.
  if (head.pages > n || head.pages < n * 0.99) throw new Error(`${head.pages} pages of ${n}`);
  // Next time the shares are as large as each other.
  const edges = Array.from({ length: dirs.length - 1 }, (_, k) => S.rest[Math.floor(n * (k + 1) / dirs.length)]), result = { path: address, large, read, edges, head }; fs.writeFileSync(out.replace(/\/$/, '') + '.json', JSON.stringify(result)); return result;
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const [what, ...a] = process.argv.slice(2), t = Date.now(), say = s => console.error(`${Math.round((Date.now() - t) / 1000)} s ${s}`), show = x => console.log(JSON.stringify(x, (k, v) => (k === 'stand' || k === 'first' ? undefined : v)));
  if (what === 'plan') show(await plan(a[0], a[1], a[2], a[3] && fs.existsSync(a[3]) ? json(a[3]) : null));
  else if (what === 'sort') show({ ...await sort(a[0], a[1], a[2], readline.createInterface({ input: process.stdin, crlfDelay: Infinity })), seconds: Math.round(process.uptime()) });
  else if (what === 'share') show(await share(a[0], a[1], a[2], a[3], { say }));
  else if (what === 'finish') show(await finish(a[0], a[1], a[2], a[3], a[4].split(','), { read: process.env.READ, say }));
  else { console.error('plan, sort, share or finish'); process.exit(2); }
}
