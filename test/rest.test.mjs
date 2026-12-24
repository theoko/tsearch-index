// The index of all pages that the large index lacks, made the way the machines of GitHub make it: plan, sort, share, finish.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import zlib from 'node:zlib';
import { World } from './world.mjs'; import { record, T, KNOWN } from '../src/record.mjs'; import { top } from '../src/top.mjs'; import { makeBase } from '../src/base.mjs'; import { plan, sort, share, finish, shareOf, steps } from '../src/rest.mjs'; import { fromDisk, others } from '../src/hour.mjs'; import { open } from '../web/index.js';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rest-')), f = n => path.join(dir, n); test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
const W = new World(), docs = [...W.en.values()], pack = (n, l) => fs.writeFileSync(f(n), zlib.gzipSync(l.map(d => JSON.stringify(record(d))).join('\n') + '\n')); pack('all.gz', docs); pack('el.gz', [...W.el.values()]); await top(150, f('en.gz'), [f('all.gz')]);
const { head } = await makeBase({ out: f('host/b'), name: 'big', en: f('en.gz'), el: f('el.gz'), say: () => {} }), byKnown = docs.map(record).sort((a, b) => b[KNOWN] - a[KNOWN]), edges = [byKnown[300][KNOWN], byKnown[400][KNOWN]];
fs.writeFileSync(f('before.json'), JSON.stringify({ edges })); const planned = await plan(f('host/b/big'), f('host/b/rows.gz'), f('plan'), JSON.parse(fs.readFileSync(f('before.json'))));
// Wikimedia's files have a line about each document before it, broken lines, redirects and pages of other kinds.
const weekly = l => l.flatMap(d => [JSON.stringify({ index: { _id: d.page_id } }), JSON.stringify(d)]), one = await sort(f('plan'), f('sorted'), 'a', weekly(docs.filter((_, i) => i % 2))), two = await sort(f('plan'), f('sorted'), 'b', ['{broken', ...weekly([...docs.filter((_, i) => !(i % 2)), { ...docs[0], page_id: 1, title: 'Talk', namespace: 1 }])]);
for (let k = 0; k < 3; k++) await share(f('plan'), f('sorted/known'), f('sorted/' + k), f('share' + k)); const made = await finish(f('plan'), f('sorted/known'), f('rest'), 'https://far/b/rest/', [0, 1, 2].map(k => f('share' + k)), { read: '20261220', part: 30000 });
test('the shares hold every English page that the large index lacks, and none that it has', () => {
  assert.equal(planned.english, 150); assert.equal(planned.mean, head.avg); assert.equal(one.had + two.had, 150); assert.equal(one.pages + two.pages, 450); assert.equal(two.broken, 1); assert.equal(two.other, 1); assert.deepEqual([0, 1, 2].map(k => JSON.parse(fs.readFileSync(f(`share${k}/head.json`))).pages), [151, 100, 199]); assert.equal(made.head.pages, 450); assert.equal(made.head.of, head.pages + 450); assert.equal(made.large, 'big');
  assert.deepEqual(made.edges, [byKnown[300][KNOWN], byKnown[450][KNOWN]]); assert.deepEqual(JSON.parse(fs.readFileSync(f('rest.json'))), made);
});
test('a share ends where the next begins', () => { assert.deepEqual([9, 5, 4.9, 3, 1, 0].map(v => shareOf(v, [5, 3])), [0, 0, 1, 1, 2, 2]); assert.deepEqual(steps(Float64Array.from([9, 8, 7, 5, 5, 1]), 2, i => (i ? 1 : 5)), { every: 1, at: [3, 5] }); });
test('a reader finds pages of both, and knows how well known each is among all', async () => {
  const now = { pages: head.pages, large: { path: 'b/big/', head }, rest: made }, I = open(now, '', p => fromDisk(p.startsWith('https:') ? f('rest') : f('host/' + p)), { rest: true }); await I.start(); assert.equal(I.pagesNow, head.pages + 450);
  for (const k of [0, 149, 150, 300, 599]) { const [t] = byKnown[k], r = await I.search(t); assert.equal(r.hits[0].t, t); assert.equal(r.hits[0].page >= I.last, k >= 150, t); } assert.equal(I.silent, null);
  const p = async k => I.prior(await I.titled(byKnown[k][T])), l = []; for (const k of [0, 100, 200, 400, 599]) l.push(await p(k)); assert.deepEqual([...l].sort((a, b) => b - a), l); assert.ok(l[0] > l[4]);
});
test('shares that do not fit the plan are no index', async () => { await assert.rejects(finish(f('plan'), f('sorted/known'), f('bad'), 'https://far/b/bad/', [f('share0'), f('share1')], { part: 30000 }), /251 pages of 450/); });
test('the hourly run names the index only when the reader has its rules', () => {
  assert.equal(others(f('nothing.json')), null); const { path: p, head: h, read } = others(f('rest.json')); assert.equal(p, 'https://far/b/rest/'); assert.equal(read, '20261220'); assert.deepEqual(h, made.head);
  fs.writeFileSync(f('old.json'), JSON.stringify({ ...made, head: { ...made.head, rules: 0 } })); const said = []; assert.equal(others(f('old.json'), s => said.push(s)), null); assert.match(said[0], /rules 0/);
});
