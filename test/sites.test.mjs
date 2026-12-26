// Websites: which address of a thing is kept, that its page has it in every kind of index, and that the page is found by the website's name.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import zlib from 'node:zlib'; import http from 'node:http'; import { once } from 'node:events'; import { spawn, spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
import { World, S } from './world.mjs'; import { record } from '../src/record.mjs'; import { top } from '../src/top.mjs'; import { tidy, called, best, query, sites } from '../src/sites.mjs'; import { makeBase } from '../src/base.mjs'; import { plan, sort, share, finish } from '../src/rest.mjs'; import { hour, fromDisk } from '../src/hour.mjs'; import { Wiki } from '../src/wiki.mjs'; import { open } from '../web/index.js'; import { RULES } from '../web/terms.js'; import { FORMAT } from '../web/far.js';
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
  const m = best([[Q(1), '<http://a.com/>', ''], [Q(1), '<https://a.com/>', ''], [Q(1), '<https://a.fr/>', Q(150)], [Q(1), '<https://a.com/en/start>', Q(1860)], [Q(2), '<https://b.fr/>', Q(150)], [Q(4), '<https://about.name/>', ''], [Q(4), '<https://www.name.com/>', ''], [Q(5), '<https://word.ca/>', ''], [Q(5), '<https://www.word.com/>', ''], [Q(3), '<ftp://c.com/>', ''], ['_:b0', '<https://d.com/>', '']]); assert.deepEqual([...m].map(([k, [a]]) => [k, a]), [[1, 'https://a.com'], [2, 'https://b.fr'], [4, 'https://www.name.com'], [5, 'https://www.word.com']]); assert.match(query('el'), /<https:\/\/el\.wikipedia\.org\/>/);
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
test('a page that only the rest has keeps its website when many people read it and the small index takes it in', async () => {
  const others = open({ large: { path: 'b/big/', head }, rest: made }, '', get, { rest: true }), only = []; for (const d of W.en.values()) if (of.has(item(d)) && await others.titled(d.title) >= head.pages) only.push(d); const d = only.at(-1), t = S + 40 * 3600; assert.ok(d);
  W.views.en = [{ ns: 0, title: d.title, count: 900000 }, ...[...W.en.values()].slice(0, 60).map((x, i) => ({ ns: 0, title: x.title, count: 5000 - i }))];
  const { result } = await hour({ large: f('out/b/big'), rows: f('out/b/rows.gz'), state: null, sites: await sites(f('sites.gz')), out: f('out'), name: 'big', since: S, now: t, say: () => {}, wiki: new Wiki({ budget: 100, gap: 0, get: W.get, sleep: async () => {} }) }), I = open({ ...result, rest: made }, '', get, { rest: true }), i = await I.titled(d.title), [p] = await I.pages([i]);
  assert.ok(i >= I.n && i < I.last, 'the small index has it'); assert.equal(p.site, of.get(item(d))); W.views.en = [];
});
/** Runs a program of this repository with programs of its own in the place of curl and gh. */
const bin = (o, k = fs.mkdtempSync(path.join(dir, 'bin-'))) => { for (const [n, s] of Object.entries(o)) fs.writeFileSync(path.join(k, n), `#!/bin/bash\n${s}\n`, { mode: 0o755 }); return `${k}:${process.env.PATH}`; }, script = n => fileURLToPath(new URL('../src/' + n, import.meta.url));
test('when Wikidata does not answer, in time or at all, the websites of the newest index are taken', () => {
  const gh = `if test "$1" = api; then echo base-7; else cp "${f('sites.gz')}" "\${@: -1}"; fi`, run = (curl, gh) => spawnSync(script('sites.sh'), [f('got.gz')], { env: { ...process.env, PATH: bin({ curl, gh }), LIMIT: '2', GITHUB_REPOSITORY: 'a/b' }, encoding: 'utf8' });
  for (const curl of ['exec sleep 30', 'exit 22']) { fs.rmSync(f('got.gz'), { force: true }); const t = Date.now(), r = run(curl, gh); assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /The websites are those of base-7/); assert.ok(Date.now() - t < 15000); assert.deepEqual(fs.readFileSync(f('got.gz')), fs.readFileSync(f('sites.gz'))); }
  const none = run('exit 22', 'exit 0'); assert.equal(none.status, 0); assert.match(none.stdout, /No websites/); assert.ok(!fs.existsSync(f('got.gz')));
});
test('a large index is made again after a week, also when the list of releases has grown long', async t => {
  const at = d => new Date(Date.now() - d * 864e5).toISOString().replace(/\D/g, '').slice(0, 12), files = ['index.tar', 'rows.gz', 'en.gz', 'el.gz', 'meta.json'].map(name => ({ name, state: 'uploaded', note: 'x'.repeat(3000) }));
  let newest; const now = () => ({ at: new Date().toISOString(), large: { path: `b/${newest}/`, head: { rules: RULES, format: FORMAT } } }), server = http.createServer((q, r) => (q.url.startsWith('/now.json') ? r.end(JSON.stringify(now())) : r.end(zlib.gzipSync('{}')))).listen(0, '127.0.0.1'); t.after(() => server.close()); await once(server, 'listening');
  for (const [days, week] of [[1, false], [8, true]]) {
    newest = at(days); fs.writeFileSync(f('releases'), JSON.stringify(Array.from({ length: 100 }, (_, k) => ({ tag_name: `base-${k ? at(days + 7 * k) : newest}`, assets: files })))); assert.ok(fs.statSync(f('releases')).size > 1 << 20); const cwd = fs.mkdtempSync(path.join(dir, 'due-'));
    const p = spawn(process.execPath, [script('due.mjs')], { cwd, env: { ...process.env, PATH: bin({ gh: `cat "${f('releases')}"` }), SITE: `http://127.0.0.1:${server.address().port}`, GITHUB_REPOSITORY: 'a/b', EVENT: 'workflow_dispatch', NO_PROXY: '127.0.0.1' }, stdio: ['ignore', 'pipe', 'inherit'] }); let s = ''; p.stdout.on('data', c => { s += c; }); const [code] = await once(p, 'close'); assert.equal(code, 0); assert.match(s, new RegExp(`^week=${week}$`, 'm')); assert.match(s, new RegExp(`^base=base-${newest}$`, 'm'));
  }
});
