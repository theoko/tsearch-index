// What a review of the hourly run found on 24 December 2026: changes that were lost for good. Each of these failed before.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import zlib from 'node:zlib';
import { World, S } from './world.mjs'; import { record } from '../src/record.mjs'; import { hour, fromDisk } from '../src/hour.mjs'; import { compact } from '../src/compact.mjs'; import { makeBase } from '../src/base.mjs'; import { Wiki } from '../src/wiki.mjs'; import { Index } from '../web/index.js'; import { goOn, rest } from '../src/behind.mjs';
const H = 3600, root = fs.mkdtempSync(path.join(os.tmpdir(), 'late-')); let no = 0; test.after(() => fs.rmSync(root, { recursive: true }));
/** A Wikipedia of its own with a large index of it, and the hourly run on them. */
async function start() {
  const W = new World(), dir = path.join(root, String(no++)), f = n => path.join(dir, n); fs.mkdirSync(f('out/b'), { recursive: true });
  const files = () => { for (const w of ['en', 'el']) fs.writeFileSync(f(w + '.gz'), zlib.gzipSync([...W[w].values()].map(record).filter(Array.isArray).map(r => JSON.stringify(r)).join('\n') + '\n')); }; files();
  let name = 'one', got = 0; const base = async (n, en = f('en.gz'), el = f('el.gz')) => { name = n; got = 0; await makeBase({ out: f('out/b'), name, en, el, say: () => {} }); }; await base('one'); const state = f('out/s/state.gz'), read = () => JSON.parse(zlib.gunzipSync(fs.readFileSync(state)));
  const run = async (now, budget = 100) => { const r = await hour({ large: f('out/b/' + name), rows: f('out/b/rows.gz'), state, out: f('out'), name, since: S, now, say: () => {}, wiki: new Wiki({ budget, gap: 0, get: W.get, sleep: async () => {} }) }), I = new Index(r.result, '', p => fromDisk(f('out/' + p))); return { ...r, I, find: async q => (await I.search(q)).hits.map(h => h.t) }; };
  const week = async n => { fs.mkdirSync(f(n)); const r = await compact({ en: f('en.gz'), el: f('el.gz') }, read(), f(n), n); fs.writeFileSync(state, zlib.gzipSync(JSON.stringify(r.state))); await base(n, f(n + '/en.gz'), f(n + '/el.gz')); }; return { W, run, week, base, read, state };
}
const many = (W, w, from, n, t) => { for (let i = 0; i < n; i++) W.edit(w, from + i, { opening_text: `${w === 'en' ? 'The tourmaline' : 'Ο τουρμαλίνης'} number ${i} is told here again in many new words, so that a reader sees that it is another text.` }, t + i * 60); };

test('what was deleted or moved is noticed also when the list of edits is too long for one run', async () => {
  const { W, run } = await start(), gone = W.en.get(1011).title, el = W.el.get(9031).title; many(W, 'en', 1100, 30, S + H); many(W, 'el', 9100, 30, S + H); W.remove('en', 1011, S + H + 90); W.remove('el', 9031, S + H + 90); W.put('en', 1012, { title: 'Obsidian lantern' }, S + H + 90); W.log.en.push({ logtype: 'move', pageid: 1012, timestamp: new Date((S + H + 90) * 1000).toISOString() });
  let r; for (let i = 0; i < 14; i++) r = await run(S + 30 * H + i * 60, 16); assert.equal(r.result.waiting, 0); assert.ok(!(await r.find(gone)).includes(gone)); assert.equal((await r.I.search(el)).hits.some(h => h.t === el || h.e === el), false); assert.equal((await r.find('obsidian lantern'))[0], 'Obsidian lantern');
});
test('a page without a heading has no opening of its own, and stays when it is edited', async () => {
  const { W, run } = await start(), text = 'Ο γρανίτης της δοκιμής είναι ένα πολύ μικρό λήμμα χωρίς καμία επικεφαλίδα, όπως έχουν πολλά στα ελληνικά.', t = W.el.get(9390).title; W.edit('el', 9390, { opening_text: null, text }, S + H); W.edit('el', 9391, { opening_text: null, text: 'Κοντό.' }, S + H);
  const r = await run(S + 5 * H); assert.equal(r.done.gone, 1); const [h] = (await r.I.search('γρανίτης')).hits; assert.equal(h?.t, t); assert.equal(h.b, text);
});
test('the time that is shown is that of the oldest edit that is still unread, and a page that is being edited now does not count', async () => {
  const { W, run } = await start(), now = S + 100 * H; many(W, 'en', 1100, 140, S + H); W.edit('en', 1000, { opening_text: 'Somebody is writing about this river stone right now, and nobody knows what will be left of it in the end.' }, now - 60);
  W.rows = 500; const a = await run(now, 7); assert.ok(a.result.waiting > 1); assert.ok(Date.parse(a.result.at) < (S + 5 * H) * 1000, a.result.at); assert.ok(Date.parse(a.result.seen) > (now - H) * 1000); assert.equal(goOn(a.result, null, now * 1000), true);
  const b = await run(now + 60, 100); assert.equal(b.result.waiting, 1); assert.ok(Date.parse(b.result.at) > (now - H) * 1000); assert.equal(goOn(b.result, a.result, now * 1000), false);
});
test('a run that is behind and got nowhere does not start the next one', () => { const now = { at: '2026-12-20T00:00Z', seen: '2026-12-21T00:00Z', waiting: 9 }, time = Date.parse('2026-12-24T00:00Z'); assert.equal(goOn(now, now, time), false); assert.equal(goOn({ ...now, waiting: 8 }, now, time), true); assert.equal(goOn({ ...now, seen: '2026-12-21T01:00Z' }, now, time), true); assert.equal(goOn({ ...now, at: '2026-12-23T23:30Z' }, now, time), false); });
test('the next run comes at once while it is behind, an hour later when it is not, and soon again after a failure', () => { const at = '2026-12-24T10:00Z', m = n => Date.parse(at) + n * 60e3, now = { at, seen: at, waiting: 5 }, old = { at: '2026-12-24T07:00Z', seen: '2026-12-24T07:00Z', waiting: 5 }; assert.equal(rest(now, old, m(120)), 0); assert.equal(rest(now, old, m(12)), 33); assert.equal(rest(now, old, m(44)), 15); assert.equal(rest(now, now, m(500)), 15); assert.equal(rest(null, now, m(5)), 15); });
test('an index that is made again of the old files, after the changes went into a weekly one, reads the changes again', async () => {
  const { W, run, week, base } = await start(), gone = W.en.get(1011).title; W.edit('en', 1010, { opening_text: 'The quartzite number ten was rewritten from the ground up by somebody who knows a lot about quartzite and little else.' }, S + H); W.remove('en', 1011, S + H);
  assert.equal((await (await run(S + 5 * H)).find('quartzite'))[0], W.en.get(1010).title); await week('two'); assert.equal((await (await run(S + 6 * H)).find('quartzite'))[0], W.en.get(1010).title); await base('three'); const r = await run(S + 7 * H); assert.equal((await r.find('quartzite'))[0], W.en.get(1010).title); assert.ok(!(await r.find(gone)).includes(gone));
});
test('an English page that was gone when the weekly index was made comes back when it is restored', async () => {
  const { W, run, week } = await start(), was = { ...W.en.get(1011) }; W.remove('en', 1011, S + H); let r = await run(S + 5 * H); assert.ok(!(await r.find(was.title)).includes(was.title)); await week('two'); W.edit('en', 1011, { ...was, timestamp: '' }, S + 6 * H); r = await run(S + 9 * H); assert.equal((await r.find(was.title))[0], was.title);
});
test('a new page that gets its Wikidata number later is joined with the page of the other wiki', async () => {
  const { W, run } = await start(), en = W.en.get(1001), t = 'Αμέθυστος της δοκιμής'; W.edit('el', 9999, { title: t, opening_text: 'Ο αμέθυστος της δοκιμής είναι μια νέα σελίδα που δεν υπήρχε όταν φτιάχτηκε το μεγάλο ευρετήριο.', popularity_score: 1e-6, incoming_links: 1, outgoing_link: [] }, S + H);
  let r = await run(S + 5 * H); assert.equal(r.result.pages, 701); W.put('el', 9999, { wikibase_item: en.wikibase_item }, S + H); r = await run(S + 6 * H); assert.equal(r.result.pages, 701); r = await run(S + 40 * H); assert.equal(r.result.pages, 700); const [h] = (await r.I.search(t)).hits; assert.deepEqual([h.t, h.e], [en.title, t]); assert.deepEqual(r.state.bare, {});
});
test('the map knows which page stands for which: a new title keeps its place, and a page that is gone is said to be gone', async () => {
  const { W, run } = await start(), first = await run(S + 60, 100), a = await first.I.titled(W.en.get(1011).title), b = await first.I.titled(W.en.get(1012).title), spot = await first.I.spot(b); W.remove('en', 1011, S + H); W.edit('en', 1012, { title: 'Obsidian lantern' }, S + H); W.edit('en', 1013, { opening_text: 'The quartzite number ten was rewritten from the ground up by somebody who knows a lot about it.' }, S + H);
  const { I } = await run(S + 5 * H), i = await I.titled('Obsidian lantern'); assert.ok(i >= I.n); assert.equal(await I.newest(a), null); assert.equal(await I.newest(b), i); assert.deepEqual(await I.spot(i), spot); assert.equal(await I.newest(b + 40), b + 40);
});
test('a state from before looks again at the pages that it took for gone, and at what was deleted', async () => {
  const { W, run, read, state } = await start(), t = W.en.get(1011).title, x = W.en.get(1040).title; await run(S + 5 * H); const s = read(); for (const k of ['v', 'log', 'bare', 'lost']) delete s[k]; s.got['en:1011'] = 0; W.en.delete(1040); W.log.en.push({ logtype: 'delete', logpage: 1040, timestamp: new Date((S + H) * 1000).toISOString() }); fs.writeFileSync(state, zlib.gzipSync(JSON.stringify(s)));
  const r = await run(S + 6 * H); assert.equal((await r.find(t))[0], t); assert.ok(!(await r.find(x)).includes(x)); assert.equal(r.state.v, 2);
});
