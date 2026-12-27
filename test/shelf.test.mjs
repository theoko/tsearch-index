// Pages that are not Wikipedia's, in an index of their own.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import zlib from 'node:zlib';
import { share, finish, edges } from '../src/shelf.mjs'; import { fromDisk, shelves } from '../src/hour.mjs'; import { shelf } from '../web/index.js';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shelf-')), f = n => path.join(dir, n); test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
const THINGS = 'eggs rice bread soup beans pasta cheese onions carrots apples'.split(' '), HOW = 'boil freeze peel store slice reheat'.split(' ');
const all = THINGS.flatMap((t, i) => HOW.map((h, j) => ({ t: `How do I ${h} ${t} safely?`, b: `The best way to ${h} ${t} is slowly, with care, and never in a hurry number ${i * 10 + j}.`, url: `https://food.example/q/${i * 10 + j}`, time: 1.7e9 + i, votes: j * 3, pop: 1000 - i * 10 - j, more: `My ${t} never turn out well.`, says: 'kitchen' }))), twice = { ...all[0], url: 'https://other.example/q/7', pop: 5, votes: 1 };
fs.mkdirSync(f('r')); fs.writeFileSync(f('r/a.gz'), zlib.gzipSync(all.slice(0, 30).map(x => JSON.stringify(x)).join('\n') + '\n')); fs.writeFileSync(f('r/b.gz'), zlib.gzipSync([...all.slice(30), twice].map(x => JSON.stringify(x)).join('\n') + '\n')); fs.writeFileSync(f('r/a.pairs.gz'), zlib.gzipSync('["x","y"]\n'));
const about = { name: 'questions', read: '20251231', speaks: ['en'], from: 'food.example' };
await share(f('r'), f('one')); const one = await finish(f('one'), 'b/one/', [f('one')], about); for (const k of [0, 1, 2]) await share(f('r'), f('s' + k), { k, n: 3 }); const many = await finish(f('many'), 'b/many/', [0, 1, 2].map(k => f('s' + k)), { ...about, part: 5000 });
const S = x => shelf({ shelves: [x] }, 'questions', '', p => fromDisk(f(p.split('/')[1])));
test('every page is on the shelf once, by its address and not by its title', async () => { assert.equal(one.head.pages, 61); assert.equal(many.head.pages, 61); const l = (await S(one).search('boil eggs safely', { limit: 2 })).map(x => x.url); assert.deepEqual(l, ['https://food.example/q/0', 'https://other.example/q/7']); });
test('shares that are joined answer like one', async () => { const a = S(one), b = S(many); for (const q of ['how to boil eggs', 'reheat rice', 'store cheese in the kitchen', 'peel onions', 'zebra']) assert.deepEqual(await b.search(q), await a.search(q), q); });
test('a page comes with its address, its votes, and how much of the question it has', async () => {
  const [x] = await S(one).search('slice bread zebra'); assert.equal(x.url, 'https://food.example/q/24'); assert.equal(x.votes, 12); assert.equal(x.time, 1.7e9 + 2); assert.equal(x.wiki, 1); assert.equal(x.site, ''); assert.ok(x.said > 0.3 && x.said < 0.8, String(x.said)); assert.equal(x.has, 2); assert.equal(x.of, 3);
  const [y] = await S(one).search('slice bread'); assert.equal(y.said, 1); assert.equal(y.title, 1); assert.ok(y.about > 0.5); assert.deepEqual(await S(one).search('zebra'), []);
});
test('the best known pages stay when there is no room for all', async () => { const h = await share(f('r'), f('few'), { most: 20 }); assert.equal(h.pages, 20); const e = await edges(f('r'), 1, 2, 20); assert.equal(e.pages, 10); assert.equal(e.all, 61); const few = await finish(f('few'), 'b/few/', [f('few')], about); assert.equal((await S(few).search('boil apples'))[0]?.title === 1, false); });
test('there is no shelf that nobody made', () => { assert.equal(shelf({}, 'questions'), null); assert.equal(shelf({ shelves: [one] }, 'public'), null); });
test('the hourly run names the shelves that the reader can read', () => {
  assert.deepEqual(shelves(undefined), []); assert.deepEqual(shelves(f('nowhere')), []); fs.mkdirSync(f('made')); fs.writeFileSync(f('made/shelf-questions-1.json'), JSON.stringify(one)); fs.writeFileSync(f('made/shelf-old-1.json'), JSON.stringify({ ...one, name: 'old', head: { ...one.head, rules: 0 } }));
  const said = [], l = shelves(f('made'), s => said.push(s)); assert.deepEqual(l, [one]); assert.match(said.join(), /index of old has format 2 and rules 0/); assert.deepEqual([one.name, one.path, one.read, one.speaks, one.from], ['questions', 'b/one/', '20251231', ['en'], 'food.example']);
});
