// One index. A search reads small pieces of a few large files, from any host that answers requests for a part of a file.
// Page numbers follow standing: page 0 is the best known, so the beginning of every list holds the pages that matter most. No DOM here.
import { In, UTF, before } from './bytes.js'; import { terms, words, RULES } from './terms.js';
export const FORMAT = 2, TOP = 15, LIST = 24 << 10, CHUNKS = 8, DEEP = 1024 << 10, WHOLE = 256 << 10, CHEAP = 64 << 10, GAP = 8 << 10, ENOUGH = 10, SLOT = 4096;
/** What a key of the dictionary says about a name: it is the title, the title in the Greek Wikipedia, another name that leads there, or a title without its word in brackets. A page that has a name twice keeps the first of these. */
export const TITLE = 0, GREEK = 1, OTHER = 2, BARE = 3;
/** Which wiki a page comes from. The same number says with SITE that the address of a website stands behind the texts. */
export const EN = 1, EL = 2, SITE = 4;
/** With PAGE it says that the page is not Wikipedia's: its own address stands behind, and how many votes it has. Its language is that of the wiki in the same number. */
export const PAGE = 8;
/** A page as it stands in the file, for the builder too. */
export const page = r => { const w = r.num(); return { wiki: w & 3, time: r.num(), t: r.text(), e: r.text(), b: r.text(), g: r.text(), site: w & SITE ? r.text() : '', url: w & PAGE ? r.text() : '', votes: w & PAGE ? r.num() : 0 }; };

/** Reads bytes [from, to) of a file that is stored in parts of the same size, and counts what it cost. */
export class Files {
  constructor(get, part) { this.get = get; this.part = part; this.bytes = 0; this.requests = 0; this.kept = new Map(); }
  async read(name, from, to) {
    if (to <= from) return new Uint8Array(0); const key = `${name}:${from}:${to}`, had = this.kept.get(key); if (had) return had;
    const p = (async () => { const got = []; for (let a = from; a < to;) { const n = Math.floor(a / this.part), end = Math.min(to, (n + 1) * this.part); got.push(this.get(`${name}-${n}.gz`, a - n * this.part, end - n * this.part)); this.requests++; this.bytes += end - a; a = end; } const l = await Promise.all(got); if (l.length === 1) return l[0]; const b = new Uint8Array(to - from); let at = 0; for (const x of l) { b.set(x, at); at += x.length; } return b; })();
    // What failed is asked again the next time, and what was read long ago makes room.
    this.kept.set(key, p); p.catch(() => this.kept.delete(key)); if (this.kept.size > 600) this.kept.delete(this.kept.keys().next().value); return p;
  }
}
/** `get(file, from, to)` for a page: one HTTP request for a part. Without "no-store" Chromium lets requests for the same address wait for one another, and a search takes several times as long. */
export const overHttp = (base, ask = fetch) => { const once = async (file, from, to) => {
  const r = await ask(base + file, { headers: { Range: `bytes=${from}-${to - 1}` }, cache: 'no-store' }); if (r.status !== 206) throw Object.assign(new Error(`${file}: the host answered ${r.status} and not with a part`), { status: r.status }); const b = new Uint8Array(await r.arrayBuffer()); if (b.length !== to - from) throw new Error(`${file}: ${b.length} bytes instead of ${to - from}`); return b;
};
// A connection that broke, or a server that was busy, gets a second try.
return (...x) => once(...x).catch(e => { if (e.status < 500) throw e; return new Promise(r => setTimeout(r, 200)).then(() => once(...x)); }); };
/** The last of n things in their order that is still so, or -1. */
const last = (n, so) => { let a = -1, b = n - 1; while (a < b) { const m = (a + b + 1) >> 1; if (so(m)) a = m; else b = m - 1; } return a; };
const bits = x => { let c = 0; for (; x; x &= x - 1) c++; return c; }, bit = n => 1 << Math.min(n, 30);

const set = s => new Set(s.split(' ')), ARTICLE = set('the a an ο η το οι τα του τησ των τον την τη τουσ τισ'), JOINT = set('of to in on at by for and from with στο στη στην στον στουσ στισ στα σε με για απο και');

/** What counts for a page: how much of it is about the question's words, how many of them it has, how well known it is, and when its name stands inside the question, how much of the question that is, with something more for a name of three words and up.
 *  Fitted on half of 6,620 questions that people typed into Google and tried on the other half: trial/fit.mjs. */
export const W = { often: 0.7, has: 0.9, known: 0.6, two: 0.25, inside: 0.5, long: 0.25 };
/** Runs of two to six words of a question, that may be the name of a page: "who sang take me to church". */
const inner = (l, most = 6) => { const out = new Set(); for (let a = 0; a < l.length; a++) for (let b = a + 2; b <= Math.min(l.length, a + most); b++) if (b - a < l.length) { const t = l.slice(a, b).join(' '); if (terms(t).length) out.add(t); } return [...out]; };

export class Far {
  /** head: what head.json says. How many bytes a search may read: all lists to their end when they have no more than `whole` together, otherwise the first `list` of each behind its best pages, and once more up to `more` of all. */
  constructor(head, get, { whole = WHOLE, list = LIST, more = DEEP } = {}) { if (head.format !== FORMAT || head.rules !== RULES) throw new Error(`index of format ${head.format}.${head.rules}, reader of format ${FORMAT}.${RULES}`); this.h = head; this.whole = whole; this.list = list; this.more = more; this.files = new Files(get, head.part); this.rounds = 0; }
  /** The two tables that every search needs: where the dictionary's blocks and the pages' slots begin. Those of a very large index are tables of tables, and a search reads the piece that it needs. */
  start() { this.began ||= Promise.all([this.table(), this.slots('docs')]).catch(e => { this.began = null; throw e; }); return this.began; }
  async table() { if (this.t) return this.t; const { top } = this.h, r = new In(await inflate(await this.files.read(top.root ? 'top-root' : 'top', 0, top.root || top))), keys = [], from = [0], at = [0]; while (r.more) { keys.push(r.raw(r.num())); if (top.root) at.push(at.at(-1) + r.num()); from.push(from.at(-1) + r.num()); } return (this.t = { keys, from, at }); }
  async slots(name) { const kept = (this.s ||= {}), h = this.h[name]; if (kept[name]) return kept[name]; const r = new In(await inflate(await this.files.read(name + (h.root ? '-root' : '-at'), 0, h.root || h.at))), l = [], at = [0]; let p = 0; while (r.more) { l.push(p += r.num()); if (h.root) at.push(at.at(-1) + r.num()); } return (kept[name] = { l, at }); }
  /** Where the block of the dictionary lies that has a key, if any has it: [from, to]. */
  async leaf(k) { const t = await this.table(), a = last(t.keys.length, i => before(t.keys[i], k) <= 0); if (a < 0) return null; if (!this.h.top.root) return [t.from[a], t.from[a + 1]]; const r = new In(await this.block('top', t.at[a], t.at[a + 1])); let from = t.from[a], size = 0; while (r.more) { const key = r.raw(r.num()), n = r.num(); if (before(key, k) > 0) break; from += size; size = n; } return [from, from + size]; }
  /** In which slot of a file page i is, and with which page that slot begins. */
  async slot(name, i) { const { l, at } = await this.slots(name), a = last(l.length, n => l[n] <= i); if (!this.h[name].root) return [a, l[a]]; const r = new In(await this.block(name + '-at', at[a], at[a + 1])); let n = a * this.h[name].each - 1, first = 0; for (let p = 0; r.more; n++) { p += r.num(); if (p > i) break; first = p; } return [n, first]; }
  /** What stands in the dictionary under each key: { df, from, bytes, … } for a word, { pages: [[page, kind], …] } for a name. */
  async find(keys) {
    this.rounds++; return Promise.all(keys.map(async s => { const k = UTF.encode(s), at = await this.leaf(k); return at && this.entry(await this.block('dict', ...at), k); }));
  }
  /** A packed piece of a file, unpacked once. */
  block(name, from, to) { const k = name + from, kept = (this.b ||= new Map()); if (kept.has(k)) return kept.get(k); const p = this.files.read(name, from, to).then(inflate); kept.set(k, p); p.catch(() => kept.delete(k)); if (kept.size > 200) kept.delete(kept.keys().next().value); return p; }
  /** The keys of a block stand in order, and each says only what differs from the one before. `like`: how many of its first bytes the last key has in common with the one that is looked for. A key that keeps more of the last one than that is still too small, so most need no look at their letters. */
  entry(b, k) {
    const r = new In(b); let post = r.num(), like = 0, word = false;
    while (r.more) {
      const same = r.num(), n = r.num(), from = r.at; r.at += n; if (!same) word = b[from] === 119; let c = -1;
      if (same <= like) { let j = 0; like = same; while (j < n && like < k.length && b[from + j] === k[like]) { j++; like++; } c = j < n ? (like < k.length ? b[from + j] - k[like] : 1) : like - k.length; }
      if (c > 0) return null;
      if (word) { const df = r.num(), bytes = r.num(), long = df > this.h.fancy, best = long ? r.num() : bytes, skip = long ? r.num() : 0, least = long ? r.num() : 0; if (!c) return { df, from: post, bytes, best, skip, least }; post += bytes; }
      else if (c) for (let n = r.num(); n; n--) r.skip(); else { const pages = []; for (let n = r.num(); n; n--) { const v = r.num(); pages.push([Math.floor(v / 4), v % 4]); } return { pages }; }
    } return null;
  }
  /** Reads a question: its words, how many pages have each, and the pages that carry it as a name: [page, kind, 0 when they are called so, 1 when only the stems are the same].
   *  A name may lack an article. By its stems it may lack the other small words too: "ringing ears" is Ringing in the ears. But "why is the sky blue" is not Sky blue. */
  async look(query) {
    const l = terms(query), q = [...new Set(l)], all = words(query), bare = all.filter(w => !ARTICLE.has(w)), form = bare.filter(w => !JOINT.has(w)).length === l.length ? l.join(' ') : '', names = [...new Set([all.join(' '), bare.join(' ')])].filter(Boolean), keys = [...names.map(t => '=' + t), ...(form ? ['~' + form] : []), ...(form && !names.includes(form) ? ['=' + form] : [])], runs = inner(all), found = await this.find([...q.map(w => 'w' + w), ...keys, ...runs.map(t => '=' + t)]), at = new Map(), own = q.length + keys.length;
    found.slice(q.length, own).forEach((x, n) => { for (const [i, kind] of x?.pages || []) if (!at.has(i)) at.set(i, [i, kind, n < names.length ? 0 : 1]); }); return { q, words: found.slice(0, q.length), names: [...at.values()], inside: runs.map((t, n) => ({ q: [...new Set(terms(t))], long: words(t).length, pages: found[own + n]?.pages || [] })).filter(x => x.pages.length) };
  }
  /** What a name is worth: 1 for the page that is meant when somebody says it, less for the others that are called so. Meant is the best known one, and a title goes before another name of a page that is about as well known.
   *  A title that needs a word in brackets, as "Mercury (planet)" does, is not the first thing that its Wikipedia understands by the name. For a name in Latin letters the English Wikipedia is asked before the Greek one. */
  named(names, query) { const latin = !/\p{Script=Greek}/u.test(query), more = { [TITLE]: 0.25, [BARE]: 0, [GREEK]: latin ? 0.1 : 0.25, [OTHER]: 0.2 }, out = new Map(), l = names.map(([i, kind, far = 0]) => [i, far, this.prior(i) + more[kind]]).sort((a, b) => a[1] - b[1] || b[2] - a[2]); l.forEach(([i, far, worth], n) => out.set(i, { name: far ? (n ? 0.3 : 0.8) : n ? 0.45 : 1, worth })); return out; }
  /** Where page i stands among all pages: 1 for the best known, 0 for the last. An index of changes knows where its pages would stand in the large one. The table may be from a time when the index had fewer pages: the rest is made less often. */
  prior(i) { const { stand, of } = this.h; if (!stand) return 1 - Math.log(1 + i) / Math.log(1 + this.h.pages); const k = Math.min(Math.floor(i / stand.every), stand.at.length - 1), a = stand.at[k], b = stand.at[k + 1] ?? of; return 1 - Math.log(1 + Math.min(of, a + (b - a) * (i / stand.every - k))) / Math.log(1 + of); }
  /** The best pages for a question: { q, found, seen, hits: [{ page, score, name, worth }] }, from the beginnings of the lists.
   *  `look`: what look() gave. `large`: what look() of the large index gives, so that a small index weighs words as the large one does, and `of`: how many pages that has.
   *  `gone`: has(page) for pages that are not to be shown. `whole` reads every list to its end, to compare with. */
  async rank(query, { limit = 10, whole = false, look = this.look(query), large = null, of = this.h.pages, gone = null } = {}) {
    const { q, words: own, names, inside = [] } = await look, all = large ? (await large).words.map((w, n) => Math.max(w?.df || 0, own[n]?.df || 0)) : own.map(w => w?.df || 0), idf = df => Math.log(1 + (of - df + 0.5) / (df + 0.5)), sum = all.reduce((s, df) => s + idf(df || 0.5), 0) || 1, l = q.map((w, n) => ({ w, n, ...own[n] })).filter(t => t.df); if (l.length) this.rounds++; whole ||= l.reduce((s, t) => s + t.bytes, 0) <= this.whole;
    await Promise.all(l.map(async t => { t.idf = idf(all[t.n]) / sum; const end = whole ? t.bytes : Math.min(t.bytes, t.best + t.skip + this.list); this.open(t, await this.files.read('post', t.from, t.from + end), end); }));
    // What is known of each page so far, by columns and not by objects: a common word brings half a million of them. `slot` finds the row of a page.
    const room = l.reduce((x, t) => x + t.size, 0) + names.length + inside.reduce((x, g) => x + g.pages.length, 0), c = new Rows(room), count = (t, from) => { const unit = t.idf, b = bit(t.n), { pages, weights } = t; for (let j = from; j < t.size; j++) { const k = c.slot(pages[j]); c.s[k] += unit * weights[j] / TOP; c.has[k] |= b; } }; for (const t of l) count(t, 0);
    // Few pages with all the words: there may be more behind the beginnings that were read.
    const every = l.reduce((x, t) => x | bit(t.n), 0); this.deep = false; if (l.length > 1) await this.deepen(l, c, every, count);
    const name = this.named(names, query), inner = new Map(), rare = new Map(q.map((w, n) => [w, idf(all[n] || 0.5) / sum])); for (const g of inside) { const x = (g.long > 2 ? W.inside : W.two) * g.q.reduce((s, w) => s + (rare.get(w) || 0), 0) + (g.long > 2 ? W.long : 0); for (const [i, v] of this.named(g.pages, query)) inner.set(i, Math.max(inner.get(i) || 0, x * v.name)); }
    for (const [i, x] of inner) c.plus[c.slot(i)] = x; for (const [i, x] of name) c.plus[c.slot(i)] = x.name;
    const parts = new Map(), part = has => { let x = parts.get(has); if (x === undefined) parts.set(has, x = l.reduce((x, t) => x + (has & bit(t.n) ? t.idf : 0), 0)); return x; }, score = (s, has, k) => W.often * s + W.has * part(has) + W.known * c.prior[k] + c.plus[k], open = l.filter(t => t.horizon < Infinity), low = new Float64Array(c.n); let seen = 0;
    for (let k = 0; k < c.n; k++) { if (gone?.has(c.page[k])) { low[k] = -Infinity; continue; } seen++; c.prior[k] = this.prior(c.page[k]); low[k] = score(c.s[k], c.has[k], k); }
    /** The rows of the best pages, best first, and of two that are as good the better known one. */
    const best = () => { const top = []; let bar = -Infinity; for (let k = 0; k < c.n; k++) { const x = low[k]; if (x < bar || x === -Infinity) continue; let n = top.length; while (n && (low[top[n - 1]] < x || (low[top[n - 1]] === x && c.page[top[n - 1]] > c.page[k]))) n--; if (n >= limit) continue; top.splice(n, 0, k); if (top.length > limit) top.pop(); if (top.length === limit) bar = low[top[limit - 1]]; } return top; };
    if (open.length) {
      // What a page may still gain from the part of a list that was not read: no more than the least of the list's best pages.
      const top = best(), bar = top.length === limit ? low[top[limit - 1]] : 0, most = open.reduce((x, t) => x + W.often * t.idf * t.least / TOP + W.has * t.idf, 1e-9), ask = [], jobs = new Map();
      for (let k = 0; k < c.n; k++) { if (low[k] + most <= bar || low[k] === -Infinity) continue; const miss = open.filter(t => !((c.has[k] | c.lacks[k]) & bit(t.n)) && c.page[k] > t.horizon); if (!miss.length) continue; const high = score(c.s[k] + miss.reduce((s, t) => s + t.idf * t.least / TOP, 0), miss.reduce((x, t) => x | bit(t.n), c.has[k]), k); if (high > bar) ask.push({ k, miss, high }); }
      for (const { k, miss } of ask.sort((a, b) => b.high - a.high)) for (const t of miss) { const n = t.chunk(c.page[k]); if (n < 0) continue; const id = t.n + ':' + n; if (!jobs.has(id)) { if (jobs.size >= CHUNKS) continue; jobs.set(id, { t, n, rows: [] }); } jobs.get(id).rows.push(k); }
      if (jobs.size) { this.rounds++; await Promise.all([...jobs.values()].map(async ({ t, n, rows }) => { const [from, to, first] = t.where(n), b = await this.files.read('post', t.from + from, t.from + to), x = { pages: new Int32Array(b.length), weights: new Uint8Array(b.length), size: 0 }; run(b, 0, b.length, first, x); const m = new Map(rows.map(k => [c.page[k], k])); for (let j = 0; j < x.size; j++) { const k = m.get(x.pages[j]); if (k !== undefined) { c.s[k] += t.idf * x.weights[j] / TOP; c.has[k] |= bit(t.n); low[k] = score(c.s[k], c.has[k], k); } } })); }
    }
    return { q, found: q.map((w, n) => ({ w, df: all[n] })), seen, hits: best().map(k => { const i = c.page[k], x = name.get(i); return { page: i, score: low[k], name: x?.name || 0, worth: x?.worth || 0, has: bits(c.has[k]) }; }) };
  }
  /** Looks for more pages that have all the words. Such a page is on every list, so it is on the lists that are known to their end, and of the others only the pieces are read where one of those pages would stand. When no list is known to its end, the shortest is read first.
   *  What is cheapest comes first, because each word that a page lacks leaves fewer to look for. `more` is the most that all this may read. */
  async deepen(l, c, every, count) {
    const all = () => { let n = 0; for (let k = 0; k < c.n; k++) if (c.has[k] === every) n++; return n; }; let todo = l.filter(t => t.horizon < Infinity), left = this.more, rows = null; if (!todo.length || all() >= ENOUGH) return;
    while (todo.length) {
      const shut = l.reduce((x, t) => (todo.includes(t) ? x : x | bit(t.n)), 0); if (shut && !rows) { rows = []; for (let k = 0; k < c.n; k++) if ((c.has[k] & shut) === shut) rows.push(k); }
      if (rows && !rows.some(k => c.has[k] !== every)) return;
      const plan = todo.map(t => { if (!rows) { const [to, bytes] = t.reach(this.h.pages); return { t, to, cost: bytes }; } const ranges = t.ranges(rows.filter(k => !(c.has[k] & bit(t.n))).map(k => c.page[k])); return { t, ranges, cost: ranges.reduce((x, [a, b]) => x + t.where(b)[1] - t.where(a)[0], 0) }; }).sort((a, b) => a.cost - b.cost), now = plan.filter((x, n) => (n ? rows && x.cost <= CHEAP : true) && (left -= x.cost) >= 0); if (!now.length) return;
      this.deep = true; this.rounds++; await Promise.all(now.map(async ({ t, to, ranges }) => {
        if (!ranges) { const was = t.size, from = t.from + t.seen; t.more(await this.files.read('post', from, from + t.reach(this.h.pages)[1]), to); count(t, was); return; }
        const b = bit(t.n), want = new Map(rows.filter(k => !(c.has[k] & b)).map(k => [c.page[k], k])); await Promise.all(ranges.map(async ([a, z]) => { const from = t.where(a)[0], got = await this.files.read('post', t.from + from, t.from + t.where(z)[1]); for (let n = a; n <= z; n++) { const [x, y, first] = t.where(n), p = { pages: new Int32Array(y - x), weights: new Uint8Array(y - x), size: 0 }; run(got, x - from, y - from, first, p); for (let j = 0; j < p.size; j++) { const k = want.get(p.pages[j]); if (k !== undefined) { c.s[k] += t.idf * p.weights[j] / TOP; c.has[k] |= b; } } } })); for (const k of want.values()) if (!(c.has[k] & b)) c.lacks[k] |= b; rows = rows.filter(k => c.has[k] & b);
      })); const done = new Set(now.map(x => x.t)); todo = todo.filter(t => !done.has(t)); if (all() >= ENOUGH) return;
    }
  }
  /** Opens a list: first its best pages, then all others from the best known page on, in pieces with a table of where each begins. */
  open(t, b, end) {
    t.pages = new Int32Array(b.length); t.weights = new Uint8Array(b.length); t.size = 0; run(b, 0, Math.min(t.best, end), -1, t); t.horizon = Infinity; if (!t.skip) return;
    const r = new In(b, t.best), n = r.num(), first = [], from = [t.best + t.skip]; let p = -1; for (let i = 0; i < n; i++) { first.push(p); p += r.num(); from.push(from[i] + r.num()); }
    // first[n]: the page before the piece. The last piece that is there in full says how far the list is known.
    let k = 0; while (k < n && from[k + 1] <= end) { run(b, from[k], from[k + 1], first[k], t); k++; } const known = () => { t.seen = from[k]; t.horizon = k < n ? first[k] : Infinity; }; known();
    // reach(i): which piece ends the list for pages up to i, and how many bytes lie between here and there.
    t.reach = i => { let a = k, z = n; while (a < z) { const m = (a + z) >> 1; if (first[m] < i) a = m + 1; else z = m; } return [a, from[a] - from[k]]; }; t.more = (b, to) => { const base = from[k]; t.pages = grown(t.pages, t.size, t.size + b.length); t.weights = grown(t.weights, t.size, t.size + b.length); for (; k < to; k++) run(b, from[k] - base, from[k + 1] - base, first[k], t); known(); };
    t.chunk = i => { let a = k, z = n - 1; if (i > p) return -1; while (a < z) { const m = (a + z + 1) >> 1; if (first[m] < i) a = m; else z = m - 1; } return a; }; t.where = i => [from[i], from[i + 1], first[i]];
    // ranges(pages): the pieces after those that are there in which these pages would stand, as [first piece, last piece]. What lies between two of them is read too when it is short.
    t.ranges = l => { const need = [...new Set(l.filter(i => i > t.horizon).map(t.chunk))].filter(n => n >= k).sort((a, b) => a - b), out = []; for (const n of need) { const o = out.at(-1); if (o && from[n] - from[o[1] + 1] <= GAP) o[1] = n; else out.push([n, n]); } return out; };
  }
  /** Records of pages from a file of slots, by page number. */
  async records(name, list, open) {
    const need = new Map(await Promise.all(list.map(i => this.slot(name, i)))), out = new Map(); this.rounds++;
    await Promise.all([...need].map(async ([n, first]) => { const b = await this.files.read(name, n * SLOT, (n + 1) * SLOT), r = new In(await inflate(b.subarray(2, 2 + b[0] + b[1] * 256))); for (let i = first; r.more; i++) out.set(i, { page: i, ...open(r) }); })); return list.map(i => out.get(i));
  }
  /** { page, wiki, time: last edit in seconds, t: title, e: Greek title, b: text, g: Greek text, site: the address of the official website or '' } */
  pages(list) { return this.records('docs', list, page); }
  /** The pages that a page is tied to, with their titles, so that one can go on from any of them. */
  near(list) { return !this.h.near ? Promise.resolve(list.map(page => ({ page, near: [] }))) : this.records('near', list, r => { const l = []; for (let n = r.num(); n; n--) l.push([r.num(), r.text()]); return { near: l }; }); }
}
/** Steps from page to page with the weight in the last four bits, added to the columns of a list. A step takes a byte or more, so a list has no more pages than bytes. */
function run(b, from, to, page, list) { const { pages, weights } = list; let n = list.size; for (let at = from; at < to;) { let x = b[at++], v = x & 127, by = 128; while (x > 127) { x = b[at++]; v += (x & 127) * by; by *= 128; } page += Math.floor(v / 16); pages[n] = page; weights[n++] = v % 16; } list.size = n; }
/** The first `had` numbers of a column in one that has room for n. */
const grown = (l, had, n) => { const x = new l.constructor(n); x.set(l.subarray(0, had)); return x; };
/** A table of pages that grows by itself: what is known of the page in row k stands at k in every column. */
class Rows {
  constructor(room) { this.n = 0; this.make(Math.max(64, room)); }
  make(room) { const old = this.n; for (const [k, T] of [['page', Int32Array], ['s', Float64Array], ['has', Int32Array], ['lacks', Int32Array], ['plus', Float64Array], ['prior', Float64Array]]) this[k] = old ? grown(this[k], old, room) : new T(room); this.room = room; this.mask = (2 << (31 - Math.clz32(room * 2 - 1))) - 1; this.at = new Int32Array(this.mask + 1); for (let k = 0; k < old; k++) { let h = this.hash(this.page[k]); while (this.at[h]) h = (h + 1) & this.mask; this.at[h] = k + 1; } }
  hash(i) { return (Math.imul(i, 0x9e3779b1) >>> 7) & this.mask; }
  /** The row of page i, a new one if it has none. */
  slot(i) { let h = this.hash(i); for (let k; (k = this.at[h]); h = (h + 1) & this.mask) if (this.page[k - 1] === i) return k - 1; if (this.n === this.room) { this.make(this.room * 2); return this.slot(i); } this.page[this.n] = i; this.at[h] = ++this.n; return this.n - 1; }
}
export async function inflate(b) { return new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()); }
