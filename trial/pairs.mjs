// How often the shelf of questions finds the question that people said is the same. Each pair is a title that somebody typed and the address of the older question, which other people chose. The title itself is not in the index, because its question was closed.
// Usage: node trial/pairs.mjs <shelf.json> <folder of the index> <folder of records> [how many=1000] [show=30]
import fs from 'node:fs'; import path from 'node:path'; import { lines } from '../src/top.mjs'; import { hash } from '../src/build.mjs'; import { fromDisk } from '../src/hour.mjs'; import { CLOSE, Shelf } from '../web/index.js';
const [json, dir, records, many = 1000, show = 30] = process.argv.slice(2), s = JSON.parse(fs.readFileSync(json)), S = new Shelf(s, '', () => fromDisk(dir)); await S.start();
// Only pairs whose question is on the shelf: the least read ones may have found no room.
const pairs = []; for await (const l of lines(fs.readdirSync(records).filter(f => f.endsWith('.pairs.gz')).map(f => path.join(records, f)))) pairs.push(JSON.parse(l)); const all = pairs.length; pairs.sort((a, b) => hash(a[0]) - hash(b[0]));
const n = { asked: 0, first: 0, three: 0, ten: 0 }, rows = [], T = Date.now(); let bytes = S.far.files.bytes, requests = S.far.files.requests;
for (const [t, url] of pairs.slice(0, +many)) { const l = await S.search(t, { limit: 10, take: 24 }), k = l.findIndex(x => x.url === url); n.asked++; if (k === 0) n.first++; if (k >= 0 && k < 3) n.three++; if (k >= 0) n.ten++; rows.push([t, k, l[0]]); }
const share = x => +(x / n.asked).toFixed(3); console.log(JSON.stringify({ pairs: all, ...n, first: share(n.first), three: share(n.three), ten: share(n.ten), 'KB a search': Math.round((S.far.files.bytes - bytes) / n.asked / 1000), 'requests a search': +((S.far.files.requests - requests) / n.asked).toFixed(1), 'ms a search': Math.round((Date.now() - T) / n.asked) }));
for (const [t, k, x] of rows.slice(0, +show)) console.log(`${k < 0 ? '-' : k + 1} | ${t} | ${x ? `${x.t} | said ${x.said.toFixed(2)} title ${x.title.toFixed(2)} about ${x.about.toFixed(2)} score ${x.score.toFixed(2)} votes ${x.votes}` : 'nothing'}`);
// How sure one can be of the first one by how much it has of the question: the share of right ones among all with at least so much.
for (const at of [0.5, 0.6, 0.7, 0.8, 0.9, 1]) { const l = rows.filter(([, , x]) => x && x.title >= at); console.log(`title >= ${at}: ${l.length} of ${n.asked}, right ${(l.filter(r => r[1] === 0).length / (l.length || 1)).toFixed(2)}`); }
{ const l = rows.filter(([, , x]) => x?.same); console.log(`shown: ${l.length} of ${n.asked}, right ${(l.filter(r => r[1] === 0).length / (l.length || 1)).toFixed(2)}`); }
// What the votes should count for: the same questions again, with other weights.
if (process.env.SWEEP) for (const [votes, title, about] of [[0, 0.5, 0.5], [0.03, 0.5, 0.5], [0.06, 0.5, 0.5], [0.1, 0.5, 0.5], [0.15, 0.5, 0.5], [0.06, 1, 0.5], [0.06, 0.5, 1], [0.06, 1, 1], [0.1, 1, 1], [0.15, 1, 1]]) {
  Object.assign(CLOSE, { votes, title, about }); let first = 0, three = 0, shown = 0, right = 0; for (const [t, url] of pairs.slice(0, 600)) { const l = await S.search(t, { limit: 3, take: 24 }); first += l[0]?.url === url; three += l.some(x => x.url === url); if (l[0]?.same) { shown++; right += l[0].url === url; } }
  console.log(`SWEEP votes ${votes} title ${title} about ${about}: first ${first} among three ${three} of 600, shown ${shown}, right ${right}`);
}
