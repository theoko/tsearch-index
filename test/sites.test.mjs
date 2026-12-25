// Websites: which address of a thing is kept, that its page has it in every kind of index, and that the page is found by the website's name.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import zlib from 'node:zlib';
import { World, S } from './world.mjs'; import { record } from '../src/record.mjs'; import { top } from '../src/top.mjs'; import { tidy, called, best, query, sites } from '../src/sites.mjs'; import { makeBase } from '../src/base.mjs'; import { plan, sort, share, finish } from '../src/rest.mjs'; import { hour, fromDisk } from '../src/hour.mjs'; import { Wiki } from '../src/wiki.mjs'; import { open } from '../web/index.js';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sites-')), f = n => path.join(dir, n), Q = n => `<http://www.wikidata.org/entity/Q${n}>`; test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
// The world of the tests, where the pages 7000 to 7599 of Wikidata have an English page. Every seventh has a website.
const W = new World(), of = new Map(Array.from({ length: 86 }, (_, k) => [7000 + k * 7, k === 3 ? 'https://www.shared.com/three' : `https://www.zq${k}house.gr`])), pack = (n, l) => fs.writeFileSync(f(n), zlib.gzipSync(l.join('\n') + '\n')), get = p => fromDisk(p.startsWith('https:') ? f('rest') : f('out/' + p));
pack('sites.gz', [...of].map(x => x.join('\t'))); pack('all.gz', [...W.en.values()].map(d => JSON.stringify(record(d)))); pack('el.gz', [...W.el.values()].map(d => JSON.stringify(record(d)))); await top(150, f('en.gz'), [f('all.gz')]);
const { head } = await makeBase({ out: f('out/b'), name: 'big', en: f('en.gz'), el: f('el.gz'), sites: f('sites.gz'), say: () => {} }); await plan(f('out/b/big'), f('out/b/rows.gz'), f('plan')); fs.copyFileSync(f('sites.gz'), f('plan/sites.gz')); fs.writeFileSync(f('plan/plan.json'), JSON.stringify({ ...JSON.parse(fs.readFileSync(f('plan/plan.json'))), edges: [record(W.en.get(1300))[3]] }));
await sort(f('plan'), f('sorted'), 'a', [...W.en.values()].map(d => JSON.stringify(d))); for (const k of [0, 1]) await share(f('plan'), f('sorted/known'), f('sorted/' + k), f('share' + k)); const made = await finish(f('plan'), f('sorted/known'), f('rest'), 'https://far/b/rest/', [f('share0'), f('share1')], { read: '20261220' });
test('only what a browser may be sent to is kept', () => {
  for (const [a, b] of [['<https://www.nbg.gr/>', 'https://www.nbg.gr'], ['http://x.com/a/', 'http://x.com/a/'], ['javascript:alert(1)', ''], ['ftp://x.com', ''], ['https://me:secret@x.com/', ''], ['https://localhost/', ''], ['http://192.168.1.1/', ''], ['nonsense', ''], ['https://x.com/' + 'a'.repeat(200), '']]) assert.equal(tidy(a), b, a);
});
test('the name of a website is that of its front page', () => {
  for (const [a, b] of [['https://www.nbg.gr', ['nbg.gr', 'nbg']], ['https://www.bbc.co.uk', ['bbc.co.uk', 'bbc']], ['https://en.uoa.gr/el/', ['en.uoa.gr', 'en uoa']], ['https://ab.cd', ['ab.cd', 'ab']], ['https://www.xn--mxaaic4aa.xn--qxam', ['ελλαδα.ελ', 'ελλαδα']], ['https://www.nba.com/lakers', null], ['https://x.com/?id=3', null]]) assert.deepEqual(called(a), b && { name: b[0], word: b[1] }, a);
});
test('of several addresses the front page in a language of this search is kept, and the safe one of two that are the same', () => {
  const m = best([[Q(1), '<http://a.com/>', ''], [Q(1), '<https://a.com/>', ''], [Q(1), '<https://a.fr/>', Q(150)], [Q(1), '<https://a.com/en/start>', Q(1860)], [Q(2), '<https://b.fr/>', Q(150)], [Q(4), '<https://about.name/>', ''], [Q(4), '<https://www.name.com/>', ''], [Q(3), '<ftp://c.com/>', ''], ['_:b0', '<https://d.com/>', '']]); assert.deepEqual([...m].map(([k, [a]]) => [k, a]), [[1, 'https://a.com'], [2, 'https://b.fr'], [4, 'https://www.name.com']]); assert.match(query('el'), /<https:\/\/el\.wikipedia\.org\/>/);
});
const item = d => +d.wikibase_item.slice(1), all = I => Promise.all([...W.en.values()].map(async d => { const [p] = await I.pages([await I.titled(d.title)]); assert.equal(p.t, d.title); assert.equal(p.site, of.get(item(d)) || '', d.title); }));
test('a page has its website in the large index and in the rest, and the others have none', async () => {
  assert.equal((await sites(f('sites.gz'))).size, 86); const own = (l, from) => l.filter((d, i) => i >= from && of.has(item(d))).length;
  // A Greek page whose English one is not among the best known stands alone in the large index, with the same website.
  assert.equal(made.head.websites, own([...W.en.values()], 150)); assert.ok(head.websites >= 86 - made.head.websites); await all(open({ large: { path: 'b/big/', head }, rest: made }, '', get, { rest: true }));
});
test('a page is found by the name of its website and by the address, but not by the name of a website that it only has a page in', async () => {
  const I = open({ large: { path: 'b/big/', head }, rest: made }, '', get, { rest: true }); for (const k of [0, 20, 60, 85]) for (const q of [`zq${k}house`, `www.zq${k}house.gr`, `zq${k}house.gr`]) { const { hits: [h] } = await I.search(q); assert.equal(h?.site, of.get(7000 + 7 * k), q); }
  assert.deepEqual((await I.search('shared')).hits, []);
});
test('a page that changed keeps its website', async () => {
  const d = [...W.en.values()].find(d => item(d) === 7007), t = S + 7200; W.edit('en', d.page_id, { opening_text: 'It says something else now, and it is long enough to be a page of this small world.' }, t - 3600);
  const { result } = await hour({ large: f('out/b/big'), rows: f('out/b/rows.gz'), state: null, out: f('out'), name: 'big', since: S, now: t, say: () => {}, wiki: new Wiki({ budget: 100, gap: 0, get: W.get, sleep: async () => {} }) }), I = open({ ...result, rest: made }, '', get, { rest: true }), i = await I.titled(d.title), [p] = await I.pages([i]);
  assert.ok(i >= I.n && i < I.last); assert.match(p.b, /something else/); assert.equal(p.site, 'https://www.zq1house.gr'); assert.equal((await I.search('zq1house')).hits[0].t, d.title);
});
