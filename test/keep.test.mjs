import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { keep, LONG } from '../src/keep.mjs';
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'keep-')); test.after(() => fs.rmSync(root, { recursive: true })); let n = 0;
/** A publication: its folders with one or two files each. */
const make = (small, large = 'one', reader = 'aa') => { const out = path.join(root, String(n++)); for (const [f, s] of [[`b/${large}/post-0.gz`, 'large ' + large], [`f/${small}/post-0.gz`, 'small ' + small], [`f/${small}/gone-0.gz`, 'gone'], [`r/${reader}/index.js`, 'reader ' + reader], ['s/state.gz', 'state']]) { fs.mkdirSync(path.dirname(path.join(out, f)), { recursive: true }); fs.writeFileSync(path.join(out, f), s); } fs.writeFileSync(path.join(out, 'now.json'), JSON.stringify({ reader: `r/${reader}/index.js`, large: { path: `b/${large}/` }, small: { path: `f/${small}/` } })); return out; };
const from = dir => async p => { const f = path.join(dir, p); return fs.existsSync(f) ? new Uint8Array(fs.readFileSync(f)) : null; }, there = (out, p) => fs.existsSync(path.join(out, p)), quiet = { say: () => {}, large: async () => { throw new Error('not asked for'); } }, T = Date.parse('2026-12-24T17:00Z');
test('the folders of the publication before stay, those of earlier ones only for a while', async () => {
  const a = make('A'), b = make('B'), c = make('C'), d = make('D'); assert.deepEqual(await keep({ out: a, get: async () => null, time: T, ...quiet }), []);
  assert.deepEqual(await keep({ out: b, get: from(a), time: T + 1, ...quiet }), [['f/A/', T + 1]]); assert.ok(there(b, 'f/A/gone-0.gz') && there(b, 'f/B/gone-0.gz'));
  await keep({ out: c, get: from(b), time: T + 2, ...quiet }); assert.ok(there(c, 'f/A/post-0.gz') && there(c, 'f/B/post-0.gz')); assert.equal(fs.readFileSync(path.join(c, 'f/A/post-0.gz'), 'utf8'), 'small A');
  await keep({ out: d, get: from(c), time: T + LONG + 1, ...quiet }); assert.ok(!there(d, 'f/A/')); assert.ok(there(d, 'f/B/post-0.gz') && there(d, 'f/C/post-0.gz')); assert.ok(!there(d, 's/files.json') || !fs.readFileSync(path.join(d, 's/files.json'), 'utf8').includes('state'));
});
test('a new large index and a new reader: the old ones stay beside them', async () => {
  const a = make('A'), b = make('B', 'two', 'bb'); await keep({ out: a, get: async () => null, time: T, ...quiet }); const big = async p => { fs.mkdirSync(path.join(b, p), { recursive: true }); fs.writeFileSync(path.join(b, p, 'post-0.gz'), 'large one'); };
  const was = await keep({ out: b, get: from(a), time: T, ...quiet, large: big }); assert.deepEqual(was.map(x => x[0]).sort(), ['b/one/', 'f/A/', 'r/aa/']); assert.ok(there(b, 'b/one/post-0.gz') && there(b, 'b/two/post-0.gz') && there(b, 'r/aa/index.js') && there(b, 'r/bb/index.js'));
});
test('what cannot be fetched whole, what has no room and what nobody wrote down is left out, and nothing fails', async () => {
  const a = make('A'), b = make('B'), c = make('C', 'two'), d = make('D'), e = make('E'); await keep({ out: a, get: async () => null, time: T, ...quiet }); const get = from(a);
  assert.deepEqual(await keep({ out: b, get: async p => (p.endsWith('gone-0.gz') ? new Uint8Array(1) : get(p)), time: T, ...quiet }), []); assert.ok(!there(b, 'f/A/')); assert.deepEqual((await keep({ out: c, get, time: T, ...quiet })).map(x => x[0]), ['f/A/']); assert.ok(!there(c, 'b/one/'));
  assert.deepEqual(await keep({ out: d, get, time: T, room: 60, ...quiet }), []); assert.deepEqual(await keep({ out: e, get: async p => (p === 's/files.json' ? null : get(p)), time: T, ...quiet }), []); assert.ok(there(e, 's/files.json'));
});
