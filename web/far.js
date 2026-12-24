// One index. A search reads small pieces of a few large files, from any host that answers requests for a part of a file.
// Page numbers follow standing: page 0 is the best known, so the beginning of every list holds the pages that matter most. No DOM here.
import { In, UTF, before } from './bytes.js'; import { terms, words, RULES } from './terms.js';
export const FORMAT = 2, TOP = 15, LIST = 24 << 10, CHUNKS = 8, DEEP = 384 << 10, WHOLE = 640 << 10, SLOT = 4096;
/** What a key of the dictionary says about a name: it is the title, the title in the Greek Wikipedia, another name that leads there, or a title without its word in brackets. A page that has a name twice keeps the first of these. */
export const TITLE = 0, GREEK = 1, OTHER = 2, BARE = 3;
/** Which wiki a page comes from. */
export const EN = 1, EL = 2;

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
  /** head: what head.json says. */
  constructor(head, get, { whole = WHOLE } = {}) { if (head.format !== FORMAT || head.rules !== RULES) throw new Error(`index of format ${head.format}.${head.rules}, reader of format ${FORMAT}.${RULES}`); this.h = head; this.whole = whole; this.files = new Files(get, head.part); this.rounds = 0; }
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
  entry(b, k) {
    const r = new In(b); let post = r.num(), last = new Uint8Array(0);
    while (r.more) {
      const same = r.num(), rest = r.raw(r.num()), key = new Uint8Array(same + rest.length); key.set(last.subarray(0, same)); key.set(rest, same); last = key; const c = before(key, k), word = key[0] === 119;
      if (word) { const df = r.num(), bytes = r.num(), long = df > this.h.fancy, best = long ? r.num() : bytes, skip = long ? r.num() : 0, least = long ? r.num() : 0; if (!c) return { df, from: post, bytes, best, skip, least }; post += bytes; } else { const pages = []; for (let n = r.num(); n; n--) { const v = r.num(); pages.push([Math.floor(v / 4), v % 4]); } if (!c) return { pages }; }
      if (c > 0) return null;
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
    await Promise.all(l.map(async t => { t.idf = idf(all[t.n]) / sum; const end = whole ? t.bytes : Math.min(t.bytes, t.best + t.skip + LIST); this.open(t, await this.files.read('post', t.from, t.from + end), end); }));
    const at = new Map(), count = (t, from) => { for (let j = from; j < t.pages.length; j++) { const i = t.pages[j]; let c = at.get(i); if (!c) at.set(i, c = { i, s: 0, has: 0 }); c.s += t.idf * t.weights[j] / TOP; c.has |= bit(t.n); } }; for (const t of l) count(t, 0);
    // Few pages with all the words: there may be more behind the beginnings that were read. All lists are read on, down to the same standing, as far as DEEP allows.
    const ends = l.filter(t => t.horizon < Infinity), every = l.reduce((x, t) => x | bit(t.n), 0); this.deep = false;
    if (l.length > 1 && ends.length) { let both = 0; for (const c of at.values()) if (c.has === every) both++; if (both < 10) { this.deep = true; this.rounds++; let a = Math.min(...ends.map(t => t.horizon)), b = this.h.pages; const cost = i => ends.reduce((x, t) => x + t.reach(i)[1], 0); if (cost(b) > DEEP) while (b - a > 256) { const m = Math.floor((a + b) / 2); if (cost(m) > DEEP) b = m; else a = m; } else a = b; await Promise.all(ends.map(async t => { const [k, n] = t.reach(a), was = t.pages.length; if (n) { t.more(await this.files.read('post', t.from + t.seen, t.from + t.seen + n), k); count(t, was); } })); } }
    const name = this.named(names, query), inner = new Map(), rare = new Map(q.map((w, n) => [w, idf(all[n] || 0.5) / sum])); for (const g of inside) { const x = (g.long > 2 ? W.inside : W.two) * g.q.reduce((s, w) => s + (rare.get(w) || 0), 0) + (g.long > 2 ? W.long : 0); for (const [i, v] of this.named(g.pages, query)) inner.set(i, Math.max(inner.get(i) || 0, x * v.name)); }
    for (const i of [...name.keys(), ...inner.keys()]) if (!at.has(i)) at.set(i, { i, s: 0, has: 0 });
    const part = has => l.reduce((x, t) => x + (has & bit(t.n) ? t.idf : 0), 0), score = (s, has, i) => W.often * s + W.has * part(has) + W.known * this.prior(i) + (name.get(i)?.name || 0) + (name.has(i) ? 0 : inner.get(i) || 0), pages = gone ? [...at.values()].filter(c => !gone.has(c.i)) : [...at.values()], open = l.filter(t => t.horizon < Infinity);
    // What a page may still gain from the part of a list that was not read: no more than the least of the list's best pages.
    for (const c of pages) { c.low = score(c.s, c.has, c.i); c.miss = open.filter(t => !(c.has & bit(t.n)) && c.i > t.horizon); c.high = c.miss.length ? score(c.s + c.miss.reduce((s, t) => s + t.idf * t.least / TOP, 0), c.miss.reduce((x, t) => x | bit(t.n), c.has), c.i) : c.low; }
    if (open.length) {
      const bar = pages.map(c => c.low).sort((a, b) => b - a)[limit - 1] ?? 0, ask = pages.filter(c => c.miss.length && c.high > bar).sort((a, b) => b.high - a.high), jobs = new Map();
      for (const c of ask) for (const t of c.miss) { const n = t.chunk(c.i); if (n < 0) continue; const k = t.n + ':' + n; if (!jobs.has(k)) { if (jobs.size >= CHUNKS) continue; jobs.set(k, { t, n, c: [] }); } jobs.get(k).c.push(c); }
      if (jobs.size) { this.rounds++; await Promise.all([...jobs.values()].map(async ({ t, n, c }) => { const [from, to, first] = t.where(n), m = new Map(), b = await this.files.read('post', t.from + from, t.from + to); run(b, 0, b.length, first, (i, w) => m.set(i, w)); for (const x of c) if (m.has(x.i)) { x.s += t.idf * m.get(x.i) / TOP; x.has |= bit(t.n); } })); for (const c of pages) c.low = score(c.s, c.has, c.i); }
    }
    return { q, found: q.map((w, n) => ({ w, df: all[n] })), seen: pages.length, hits: pages.sort((a, b) => b.low - a.low || a.i - b.i).slice(0, limit).map(c => ({ page: c.i, score: c.low, name: name.get(c.i)?.name || 0, worth: name.get(c.i)?.worth || 0, has: bits(c.has) })) };
  }
  /** Opens a list: first its best pages, then all others from the best known page on, in pieces with a table of where each begins. */
  open(t, b, end) {
    t.pages = []; t.weights = []; const add = (i, w) => { t.pages.push(i); t.weights.push(w); }; run(b, 0, Math.min(t.best, end), -1, add); t.horizon = Infinity; if (!t.skip) return;
    const r = new In(b, t.best), n = r.num(), first = [], from = [t.best + t.skip]; let p = -1; for (let i = 0; i < n; i++) { first.push(p); p += r.num(); from.push(from[i] + r.num()); }
    // first[n]: the page before the piece. The last piece that is there in full says how far the list is known.
    let k = 0; while (k < n && from[k + 1] <= end) { run(b, from[k], from[k + 1], first[k], add); k++; } const known = () => { t.seen = from[k]; t.horizon = k < n ? first[k] : Infinity; }; known();
    // reach(i): which piece ends the list for pages up to i, and how many bytes lie between here and there.
    t.reach = i => { let a = k, z = n; while (a < z) { const m = (a + z) >> 1; if (first[m] < i) a = m + 1; else z = m; } return [a, from[a] - from[k]]; }; t.more = (b, to) => { const base = from[k]; for (; k < to; k++) run(b, from[k] - base, from[k + 1] - base, first[k], add); known(); };
    t.chunk = i => { let a = k, z = n - 1; if (i > p) return -1; while (a < z) { const m = (a + z + 1) >> 1; if (first[m] < i) a = m; else z = m - 1; } return a; }; t.where = i => [from[i], from[i + 1], first[i]];
  }
  /** Records of pages from a file of slots, by page number. */
  async records(name, list, open) {
    const need = new Map(await Promise.all(list.map(i => this.slot(name, i)))), out = new Map(); this.rounds++;
    await Promise.all([...need].map(async ([n, first]) => { const b = await this.files.read(name, n * SLOT, (n + 1) * SLOT), r = new In(await inflate(b.subarray(2, 2 + b[0] + b[1] * 256))); for (let i = first; r.more; i++) out.set(i, { page: i, ...open(r) }); })); return list.map(i => out.get(i));
  }
  /** { page, wiki, time: last edit in seconds, t: title, e: Greek title, b: text, g: Greek text } */
  pages(list) { return this.records('docs', list, r => ({ wiki: r.num(), time: r.num(), t: r.text(), e: r.text(), b: r.text(), g: r.text() })); }
  /** The pages that a page is tied to, with their titles, so that one can go on from any of them. */
  near(list) { return !this.h.near ? Promise.resolve(list.map(page => ({ page, near: [] }))) : this.records('near', list, r => { const l = []; for (let n = r.num(); n; n--) l.push([r.num(), r.text()]); return { near: l }; }); }
}
/** Steps from page to page with the weight in the last four bits. */
function run(b, from, to, page, put) { const r = new In(b, from); while (r.at < to) { const v = r.num(); page += Math.floor(v / 16); put(page, v % 16); } }
export async function inflate(b) { return new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()); }
