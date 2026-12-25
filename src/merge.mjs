#!/usr/bin/env node
// Makes one index of several that were made apart, so that many machines can share the work and a search still looks for a word in one place. Each holds a share of the pages, and every page of the first is better known than any of the second. What comes out is what one machine would have made of all pages.
// Memory holds the tables and one list at a time.
// Usage: node src/merge.mjs <folder that is made> <folder of an index>,<folder of the next>,…
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import { pathToFileURL } from 'node:url';
import { In, before } from '../web/bytes.js'; import { SLOT } from '../web/far.js'; import { Parts, partOf, Dict, listOf, slotsTable, chosen } from './build.mjs';
const unpack = b => zlib.inflateRawSync(b), WORD = 119;
/** A file in parts, read from front to back through a window. */
class Tape {
  constructor(dir, name, part, room = 4 << 20) { Object.assign(this, { dir, name, part, from: 0, buf: Buffer.allocUnsafe(room), n: 0 }); const last = fs.readdirSync(dir).filter(f => f.startsWith(name + '-') && /^\d+\.gz$/.test(f.slice(name.length + 1))).length - 1; this.size = last < 0 ? 0 : last * part + fs.statSync(path.join(dir, partOf(name, last))).size; }
  read(a, b) { if (b > this.size) throw new Error(`${this.dir}/${this.name} ends at ${this.size} and not at ${b}`); if (a < this.from || b > this.from + this.n) { if (b - a > this.buf.length) this.buf = Buffer.allocUnsafe(b - a); this.from = a; this.n = 0; while (this.n < this.buf.length && a + this.n < this.size) { const at = a + this.n, k = Math.floor(at / this.part), fd = fs.openSync(path.join(this.dir, partOf(this.name, k)), 'r'), want = Math.min(this.buf.length - this.n, this.part - (at - k * this.part)); let got = 0; try { got = fs.readSync(fd, this.buf, this.n, want, at - k * this.part); } finally { fs.closeSync(fd); } if (!got) throw new Error(`${partOf(this.name, k)} is too short`); this.n += got; } } return this.buf.subarray(a - this.from, b - this.from); }
}
/** One of the indexes, whose dictionary is gone through key by key. `from`: how many pages stand before its own. */
class Share {
  constructor(dir, from) {
    this.head = JSON.parse(fs.readFileSync(path.join(dir, 'head.json'))); this.dir = dir; this.from = from; const { part } = this.head; this.dict = new Tape(dir, 'dict', part, 1 << 20); this.post = new Tape(dir, 'post', part); this.sizes = this.leaves(); this.at = this.k = 0; this.key = Buffer.alloc(0); this.r = null; this.next();
  }
  file(name) { const t = new Tape(this.dir, name, this.head.part); return t.read(0, t.size); }
  /** The tables, whether they are in one piece or in several. */
  leaves() { const { top } = this.head, out = [], all = b => { const r = new In(unpack(b)); while (r.more) { r.raw(r.num()); out.push(r.num()); } }; if (!top.root) { all(this.file('top')); return out; } const r = new In(unpack(this.file('top-root'))), b = this.file('top'); let at = 0; while (r.more) { r.raw(r.num()); const n = r.num(); r.num(); all(b.subarray(at, at += n)); } return out; }
  slots(name) { const h = this.head[name], out = [], all = b => { const r = new In(unpack(b)); let p = 0; while (r.more) out.push(p += r.num()); }; if (!h.root) { all(this.file(name + '-at')); return out; } const r = new In(unpack(this.file(name + '-root'))), b = this.file(name + '-at'); let at = 0; while (r.more) { r.num(); all(b.subarray(at, at += r.num())); } return out; }
  /** Goes to the next key: `df` and where its list lies for a word, `pages` for a name. */
  next() {
    if (!this.r?.more) { if (this.k === this.sizes.length) { this.key = null; return; } const n = this.sizes[this.k++]; this.r = new In(unpack(this.dict.read(this.at, this.at + n))); this.at += n; this.list = this.r.num(); this.key = Buffer.alloc(0); }
    const { r } = this, same = r.num(); this.key = Buffer.concat([this.key.subarray(0, same), r.raw(r.num())]); if (this.key[0] === WORD) { this.df = r.num(); this.bytes = r.num(); const long = this.df > this.head.fancy; this.best = long ? r.num() : this.bytes; if (long) { this.skip = r.num(); r.num(); } this.begin = this.list; this.list += this.bytes; } else { this.pages = []; for (let n = r.num(); n; n--) this.pages.push(r.num() + this.from * 4); }
  }
  /** Puts the pages of the word where it stands into `out` from `n` on, as page * 16 + weight, in the order of the pages. */
  pour(out, n) {
    const b = this.post.read(this.begin, this.begin + this.bytes), base = this.from * 16, run = (r, to, page, put) => { while (r.at < to) { const v = r.num(); page += Math.floor(v / 16); put(page * 16 + v % 16 + base); } }; const r = new In(b); if (this.df <= this.head.fancy) { run(r, b.length, -1, v => { out[n++] = v; }); return n; }
    // The best pages and all others are two rows, each in the order of the pages.
    const best = []; run(r, this.best, -1, v => best.push(v)); const pieces = []; for (let k = r.num(); k; k--) pieces.push([r.num(), r.num()]); let i = 0, p = -1; for (const [d, len] of pieces) { run(r, r.at + len, p, v => { while (i < best.length && best[i] < v) out[n++] = best[i++]; out[n++] = v; }); p += d; } while (i < best.length) out[n++] = best[i++]; return n;
  }
}
/** Gives the head. The lists and the dictionary are to the byte what one machine would have made, when all indexes were made with the same `mean`. The neighbours of the pages are left out: an index knows only those among its own. */
export async function merge(dirs, out, { part = null, tables, extra = {}, say = () => {} } = {}) {
  fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true }); const l = []; let n = 0; for (const d of dirs) { const s = new Share(d, n); l.push(s); n += s.head.pages; } const [{ head: h }] = l, t0 = Date.now(), mark = s => say(`${Math.round((Date.now() - t0) / 1000)} s ${s}, ${Math.round(process.memoryUsage().rss / 1e6)} MB`); part ||= h.part;
  for (const { head, dir } of l) for (const k of ['format', 'rules', 'fancy']) if (head[k] !== h[k]) throw new Error(`${dir} has ${k} ${head[k]} and not ${h[k]}`);
  const sizes = {}, sum = f => l.reduce((s, x) => s + f(x.head), 0), head = { format: h.format, rules: h.rules, pages: n, wikis: Object.fromEntries(Object.keys(h.wikis).map(k => [k, sum(x => x.wikis[k])])), fancy: h.fancy, part, made: new Date().toISOString().slice(0, 16) + 'Z', ...extra };
  // The texts stay as they are packed. Only the table that says which page a slot begins with is new.
  { const P = new Parts(out, 'docs', part), firsts = []; for (const s of l) { const T = new Tape(s.dir, 'docs', s.head.part), own = s.slots('docs'); if (T.size !== own.length * SLOT) throw new Error(`${s.dir}: ${T.size} bytes for ${own.length} slots`); for (let a = 0; a < T.size; a += 1 << 20) P.write(T.read(a, Math.min(T.size, a + (1 << 20)))); for (const i of own) firsts.push(i + s.from); } const [said, more] = slotsTable(out, part, 'docs', firsts, tables); head.docs = said; sizes.docs = P.end() + more; mark('texts'); }
  const post = new Parts(out, 'post', part), dict = new Dict(out, part, tables); let row = new Float64Array(1 << 20), words = 0, names = 0, entries = 0, longest = 0;
  while (true) {
    let key = null; for (const s of l) if (s.key && (!key || before(s.key, key) < 0)) key = s.key; if (!key) break; const at = l.filter(s => s.key && s.key.length === key.length && !before(s.key, key));
    if (key[0] === WORD) { const df = at.reduce((s, x) => s + x.df, 0); if (df > row.length) row = new Float64Array(df * 2); let k = 0; for (const s of at) k = s.pour(row, k); if (k !== df) throw new Error(`${key}: ${k} pages and not ${df}`); const list = listOf(row.subarray(0, df)); dict.word(key, post.size, df, list); post.write(list.o.done); entries += df; longest = Math.max(longest, df); if (!(++words % 2e6)) mark(`${words / 1e6} million words`); }
    else { dict.name(key, post.size, chosen(at.flatMap(s => s.pages))); names++; }
    for (const s of at) s.next();
  }
  sizes.post = post.end(); [head.top, sizes.dict] = dict.done(); mark('lists and dictionary');
  // Where the pages stand among all, when the indexes say it: in as many steps as a head can carry.
  if (l.every(s => s.head.stand)) { const every = Math.ceil(n / 500), at = []; for (let i = 0; i < n; i += every) { const s = l.findLast(s => s.from <= i), { stand, of } = s.head, j = (i - s.from) / stand.every, a = stand.at[Math.floor(j)], b = stand.at[Math.floor(j) + 1] ?? (l[l.indexOf(s) + 1]?.head.stand.at[0] ?? of); at.push(Math.round(a + (b - a) * (j % 1))); } Object.assign(head, { stand: { every, at }, of: h.of }); }
  Object.assign(head, { names, avg: +(sum(x => x.avg * x.pages) / n).toFixed(2), words, entries, links: sum(x => x.links), sizes, longest, websites: sum(x => x.websites || 0) }); fs.writeFileSync(path.join(out, 'head.json'), JSON.stringify(head)); return head;
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) { const [out, dirs] = process.argv.slice(2), head = await merge(dirs.split(','), out, { say: console.log }); console.log(JSON.stringify({ ...head, stand: undefined })); }
