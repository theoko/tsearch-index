// The way into the index: the large one that is made every week, a small one with what changed since, made every hour, and one with the rest of the pages, which are less known and stand on another host. To a visitor they are one.
// now.json says which two belong together. Every index is published with the copy of these files that made it.
import { Far, Files, overHttp, EN, EL } from './far.js'; import { In } from './bytes.js'; import { Tiles } from './tiles.js'; import { words, terms } from './terms.js';
export { EN, EL };
/** Where the page stands among all that is number r of the large index. `first` has the places of some of its pages. */
export const among = ({ every, at }, r) => { const k = Math.floor(r / every), a = at[Math.min(k, at.length - 1)], b = at[k + 1] ?? a; return Math.round(a + (b - a) * (r / every - k)); };
/** How many milliseconds longer than the others the rest may take, in one search. After it was silent it gets less for a while, so that nobody waits as long again; then it gets as much as before, whatever it did in the meantime, so that one bad moment does not cost somebody the rest for as long as they search. */
export const PATIENCE = 4000, AGAIN = 1000, WHILE = 20000;
/** The page numbers in a list of growing numbers, packed as steps. */
export const unpack = b => { const s = new Set(), r = new In(b); let p = -1; while (r.more) s.add(p += r.num() + 1); return s; };
export class Index {
  /** now: what now.json says. root: where it stands. get(path): the reader for the files of a folder. A path may be a whole address. */
  constructor(now, root, get = path => overHttp(/^https:/.test(path) ? path : root + path), { patience = PATIENCE, again = AGAIN, during = WHILE, rest = false } = {}) {
    // Who does not say that it can count the pages of all three gets two: pages of the site that were opened before there was a rest take n for the number of all pages.
    if (!rest) now = { ...now, rest: undefined };
    Object.assign(this, { patience, again, during });
    this.now = now; this.large = new Far(now.large.head, get(now.large.path)); this.n = now.large.head.pages; this.small = null; this.gone = null; this.pagesNow = now.pages ?? this.n; this.avg = now.large.head.avg;
    this.m = now.small?.head?.pages || 0; if (now.small) this.aside = get(now.small.path); if (this.m) this.small = new Far(now.small.head, this.aside); if (now.small?.gone) { this.ready = this.aside('gone-0.gz', 0, now.small.gone).then(b => { this.gone = unpack(b); }); this.ready.catch(() => {}); }
    // The rest has a table that says where the pages of the large index stand among all. Page numbers: the large index, the small one, the rest.
    this.last = this.n + this.m; this.rest = now.rest ? new Far(now.rest.head, get(now.rest.path)) : null; this.of = now.rest ? now.rest.head.of : this.n; const first = now.rest?.head.first; if (first) this.large.h = { ...this.large.h, stand: first, of: this.of };
    // The small one says where its pages stand in the large index.
    if (first && this.small?.h.stand) { const { stand } = this.small.h; this.small.h = { ...this.small.h, stand: { ...stand, at: stand.at.map(r => among(first, r)) }, of: this.of }; }
    this.pagesNow += now.rest ? now.rest.head.pages : 0; /** Since when the rest gets less time. */ this.lost = -Infinity;
    const files = this.large.files; if (now.large.head.map) { this.root = now.large.head.map; this.tiles = new Tiles((a, b) => files.read('tiles', a, b)); }
  }
  get at() { return this.now.at; }
  /** Reads the tables that every search needs. What the rest does is no reason to wait or to fail. */
  start() { this.rest?.start().catch(() => {}); return Promise.all([this.large.start(), this.ready, this.small?.start()]); }
  /** Which index has page i, and its number there. */
  where(i) { return i < this.n ? [this.large, i, 0] : i < this.last ? [this.small, i - this.n, this.n] : [this.rest, i - this.last, this.last]; }
  prior(i) { const [far, k] = this.where(i); return far.prior(k); }
  /** What the rest says, or null when its host fails or takes too long once the `others` are there. Then `o.silent` says why. `o.left` is how long it may still take in this search, and `o.less` that this is a search that gives it less. */
  async ask(p, others, o) {
    let done = false, t, from = 0; const late = new Promise((_, no) => { others.then(() => { if (!done) { from = Date.now(); t = setTimeout(no, o.left, new Error(`the host of the rest did not answer within ${this.patience / 1000} s`)); } }, no); });
    try { return await Promise.race([p, late]); } catch (e) { o.silent = e; if (!o.less) this.lost = Date.now(); return null; } finally { done = true; clearTimeout(t); if (from) o.left = Math.max(0, o.left - (Date.now() - from)); }
  }
  /** The best pages of all. `found` says how many pages have each word. When the host of the rest does not answer, the others answer alone, and `silent` says why. */
  async rank(query, { limit = 24 } = {}) {
    const less = Date.now() - this.lost < this.during, time = { silent: null, less, left: less ? Math.min(this.again, this.patience) : this.patience }, look = this.large.look(query), far = this.rest && this.ask(this.rest.look(query), look, time), both = far ? Promise.all([look, far]).then(([a, b]) => (b ? { ...a, words: a.words.map((w, n) => ({ df: (w?.df || 0) + (b.words[n]?.df || 0) })) } : a)) : look; await this.ready;
    const o = { limit, large: both, of: this.of }, near = [this.large.rank(query, { ...o, look, gone: this.gone }), this.small?.rank(query, o)], l = await Promise.all([...near, far?.then(x => x && this.ask(this.rest.rank(query, { ...o, look: x }), Promise.all(near), time))]), from = [0, this.n, this.last], got = l.filter(Boolean); if (got.length === 1) return { ...got[0], silent: time.silent };
    const all = l.flatMap((x, n) => x?.hits.map(h => ({ ...h, page: h.page + from[n] })) || []);
    // More than one may have a page that is called like the question. Only the best known of them is meant. None is lost by it: two of them may be one page, as it was and as it is.
    const order = (x, y) => y.score - x.score || x.page - y.page, best = l => { const top = l.sort(order).slice(0, limit); top.filter(h => h.name === 1).sort((x, y) => y.worth - x.worth).slice(1).forEach(h => { h.name = 0.45; h.score -= 0.55; }); return top.sort(order); }; let hits = best(all.map(h => ({ ...h })));
    // The texts of what was found in the rest come now, so that nobody is shown a page that cannot be read. They are kept, and whoever asks for them next does not wait.
    if (l[2]) { const own = h => h.page < this.last, there = hits.filter(h => !own(h)), here = this.pages(hits.filter(own).map(h => h.page)); if (there.length && !(await this.ask(this.pages(there.map(h => h.page)), here, time))) hits = best(all.filter(own)); await here; }
    return { ...got[0], found: (l[1] || got[0]).found, seen: got.reduce((s, x) => s + x.seen, 0), hits, silent: time.silent };
  }
  async each(what, list) { const by = new Map(), at = new Map(); for (const i of list) { const [far, k, from] = this.where(i); if (!by.has(far)) by.set(far, [from, []]); by.get(far)[1].push(k); } await Promise.all([...by].map(async ([far, [from, l]]) => { for (const d of await far[what](l)) at.set(d.page + from, { ...d, page: d.page + from }); })); return list.map(i => at.get(i)); }
  pages(list) { return this.each('pages', list); }
  near(list) { return this.each('near', list); }
  /** The page that has exactly this title, or null. A page that was changed is found where it stands now. */
  async titled(title) { await this.ready; const k = ['=' + words(title).join(' ')], [x, y, z] = await Promise.all([this.large.find(k), this.small?.find(k), this.rest?.find(k).catch(() => null)]), l = [...(y?.[0]?.pages || []).map(([i]) => i + this.n), ...(x[0]?.pages || []).map(([i]) => i).filter(i => !this.gone?.has(i)), ...(z?.[0]?.pages || []).map(([i]) => i + this.last)]; if (!l.length) return null; const d = await this.pages(l); return d.find(p => p.t === title || p.e === title)?.page ?? l[0]; }
  /** A page of the rest that has changed since stands in the small index too, under the same title. The newer one counts. */
  async search(query, { limit = 10, ...o } = {}) { const r = await this.rank(query, { ...o, limit: limit + (this.rest ? 5 : 0) }), d = await this.pages(r.hits.map(h => h.page)), hits = r.hits.map((h, n) => ({ ...h, ...d[n] })), key = h => `${h.wiki === EL} ${h.t}`, newer = new Set(hits.filter(h => h.page < this.last).map(key)); return { ...r, hits: hits.filter(h => h.page < this.last || !newer.has(key(h))).slice(0, limit) }; }
  /** Of the pages that changed: the number that stands at this place in the list of what stands for what, or null. */
  async stands(k) { const b = await this.aside('stands-0.gz', 4 * k, 4 * k + 4), v = new DataView(b.buffer, b.byteOffset, 4).getInt32(0, true); return v < 0 ? null : v; }
  /** Where a page stands on the map, 0 to 1 from left and from top. A page that changed keeps its place until the next map, also under a new title. One that is newer than the map has none. */
  async spot(i) { if (i >= this.last) return null; if (i >= this.n) { i = await this.stands(i - this.n); if (i === null) return null; } const b = await this.large.files.read('spot', i * 6, i * 6 + 6), v = k => (b[k] + b[k + 1] * 256 + b[k + 2] * 65536) / 2 ** 24; return [v(0), v(3)]; }
  /** The number that a page of the map has now. It differs when the page has changed since. Null: Wikipedia does not have the page any more. */
  async newest(i) { await this.ready; if (i >= this.n || !this.gone?.has(i)) return i; const k = await this.stands(this.m + [...this.gone].indexOf(i)); return k === null ? null : k + this.n; }
  get cost() { const f = [this.large, this.small, this.rest].filter(Boolean).map(x => x.files); return { bytes: f.reduce((s, x) => s + x.bytes, 0), requests: f.reduce((s, x) => s + x.requests, 0) }; }
}
/** An index of pages that are not Wikipedia's, as questions with answers are. It is searched by itself and weighs words by its own pages. now.json says in `shelves` which there are, and in which languages. */
export class Shelf {
  constructor({ path, head, ...about }, root, get = p => overHttp(/^https:/.test(p) ? p : root + p)) { Object.assign(this, { about, pages: head.pages, far: new Far(head, get(path)) }); }
  start() { return this.far.start(); }
  /** The best pages, as [{ …page, score, said, title, about }]. `said`: how much of the question the page has, 0 to 1, where a rare word is more of it than a common one. `title`: how much of it stands in the title, or in another name of the page. `about`: how much of that name is about the question. `asks`: whether both ask in the same way, how or why or whether. `same`: whether the page is close enough to be an answer, by the rule of its shelf; those come first. */
  async search(query, { limit = 3, take = 16 } = {}) {
    const { q, found, hits } = await this.far.rank(query, { limit: take }), d = await this.far.pages(hits.map(h => h.page)), idf = new Map(found.map(({ w, df }) => [w, Math.log(1 + (this.pages - (df || 0.5) + 0.5) / ((df || 0.5) + 0.5))])), all = [...idf.values()].reduce((s, x) => s + x, 0) || 1, sum = l => l.reduce((s, w) => s + idf.get(w), 0) / all;
    // A page may have other names. The one that fits the question best counts.
    const close = name => { const t = new Set(terms(name)), own = q.filter(w => t.has(w)); return { title: sum(own), about: own.length / (t.size || 1) }; }, way = asking(query), near = x => CLOSE.title * x.title + CLOSE.about * x.about;
    return hits.map((h, n) => { const x = d[n], b = new Set(terms(`${x.t} ${x.e} ${x.b} ${x.g}`)), best = [x.t, ...x.e.split(' | ').filter(Boolean)].map(close).sort((a, b) => near(b) - near(a))[0]; return { ...x, score: h.score + near(best) + CLOSE.votes * Math.log2(1 + (x.votes || 0)), has: h.has, of: q.length, said: sum(q.filter(w => b.has(w))), asks: way !== '' && way === asking(x.t), ...best }; }).map(x => ({ ...x, same: (SAME[this.about.name] || SAME.questions)(x) })).sort((a, b) => b.same - a.same || b.score - a.score).slice(0, limit);
  }
}
/** What a title that asks the same counts for, beside the words, and what it counts that people found an answer good: so much each time their number doubles. */
export const CLOSE = { title: 0.5, about: 0.5, votes: 0.05 };
/** In which way something is asked: 'how', 'how much', 'why', 'where', 'whether', or '' when it is no question. "The best way to" asks how. */
export const asking = s => { const t = s.toLowerCase().replace(/[’']/g, ''); if (/\b(?:best|easiest|proper|right|correct|good|fastest|any|a) way (?:to|of)\b/.test(t)) return 'how'; const [, w = ''] = /\b(how (?:much|many|long|often|far|old|big|hot|fast|early|late)|how|why|whats?|which|whos?|whom|whose|when|wheres?|can|could|is|are|do|does|did|should|will|would|may)\b/.exec(t) || []; return /^(can|could|is|are|do|does|did|should|will|would|may)$/.test(w) ? 'whether' : w.startsWith('who') ? 'who' : /^(what|where)s$/.test(w) ? w.slice(0, -1) : w; };
/** When a page answers a search. Most of the search has to stand in its name, what is rare in it included. A question that is asked in the same way may be about something more, such as "how to unclog a grease clogged drain". One that is asked in another way is mostly about something else. */
export const SAME = { questions: x => x.title >= 0.75 && x.about >= (x.asks ? 0.5 : 0.75), public: x => x.title >= 0.75 && x.about >= 0.3 };
/** The shelf of that name, or null when there is none. */
export const shelf = (now, name, root, get) => { const s = now.shelves?.find(x => x.name === name); return s ? new Shelf(s, root, get) : null; };
export const open = (now, root, get, o) => new Index(now, root, get, o);
