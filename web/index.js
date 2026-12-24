// The way into the index: the large one that is made every week, and a small one with what changed since, made every hour. To a visitor they are one.
// now.json says which two belong together. Every index is published with the copy of these files that made it.
import { Far, Files, overHttp, EN, EL } from './far.js'; import { In } from './bytes.js'; import { Tiles } from './tiles.js'; import { words } from './terms.js';
export { EN, EL };
/** The page numbers in a list of growing numbers, packed as steps. */
export const unpack = b => { const s = new Set(), r = new In(b); let p = -1; while (r.more) s.add(p += r.num() + 1); return s; };
export class Index {
  /** now: what now.json says. root: where it stands. get(path): the reader for the files of a folder. */
  constructor(now, root, get = path => overHttp(root + path)) {
    this.now = now; this.large = new Far(now.large.head, get(now.large.path)); this.n = now.large.head.pages; this.small = null; this.gone = null; this.pagesNow = now.pages ?? this.n; this.avg = now.large.head.avg;
    if (now.small?.head.pages) this.small = new Far(now.small.head, get(now.small.path)); if (now.small?.gone) { const g = get(now.small.path); this.ready = g('gone-0.gz', 0, now.small.gone).then(b => { this.gone = unpack(b); }); this.ready.catch(() => {}); }
    const files = this.large.files; if (now.large.head.map) { this.root = now.large.head.map; this.tiles = new Tiles((a, b) => files.read('tiles', a, b)); }
  }
  get at() { return this.now.at; }
  prior(i) { return i < this.n ? this.large.prior(i) : this.small.prior(i - this.n); }
  /** The best pages of both. `found` says how many pages have each word. */
  async rank(query, { limit = 24 } = {}) {
    const look = this.large.look(query); await this.ready;
    const [a, b] = await Promise.all([this.large.rank(query, { limit, look, gone: this.gone }), this.small?.rank(query, { limit, large: look, of: this.n })]);
    if (!b) return a; const all = [...a.hits, ...b.hits.map(h => ({ ...h, page: h.page + this.n }))];
    // Both may have a page that is called like the question. Only the better known of the two is meant.
    const [one, two] = all.filter(h => h.name === 1).sort((x, y) => this.prior(y.page) - this.prior(x.page)); if (two) { two.name = 0.45; two.score -= 0.55; } const hits = all.sort((x, y) => y.score - x.score || x.page - y.page).slice(0, limit); return { ...a, found: b.found, seen: a.seen + b.seen, hits };
  }
  async both(what, list) { const [a, b] = [list.filter(i => i < this.n), list.filter(i => i >= this.n).map(i => i - this.n)], [x, y] = await Promise.all([a.length ? this.large[what](a) : [], b.length ? this.small[what](b) : []]), at = new Map(); for (const d of x) at.set(d.page, d); for (const d of y) at.set(d.page + this.n, { ...d, page: d.page + this.n }); return list.map(i => at.get(i)); }
  pages(list) { return this.both('pages', list); }
  near(list) { return this.both('near', list); }
  /** The page that has exactly this title, or null. A page that was changed is found where it stands now. */
  async titled(title) { await this.ready; const k = ['=' + words(title).join(' ')], [x, y] = await Promise.all([this.large.find(k), this.small?.find(k)]), l = [...(y?.[0]?.pages || []).map(([i]) => i + this.n), ...(x[0]?.pages || []).map(([i]) => i).filter(i => !this.gone?.has(i))]; if (!l.length) return null; const d = await this.pages(l); return d.find(p => p.t === title || p.e === title)?.page ?? l[0]; }
  async search(query, o) { const r = await this.rank(query, { limit: 10, ...o }), d = await this.pages(r.hits.map(h => h.page)); return { ...r, hits: r.hits.map((h, n) => ({ ...h, ...d[n] })) }; }
  /** Where a page stands on the map, 0 to 1 from left and from top. A page that changed keeps its place until the next map. One that is newer than the map has none. */
  async spot(i) { if (i >= this.n) { const t = (await this.small.pages([i - this.n]))[0].t, old = (await this.large.find(['=' + words(t).join(' ')]))[0]?.pages.map(([k]) => k).filter(k => this.gone?.has(k)) || [], d = old.length ? await this.large.pages(old) : []; i = d.find(p => p.t === t)?.page; if (i === undefined) return null; } const b = await this.large.files.read('spot', i * 6, i * 6 + 6), v = k => (b[k] + b[k + 1] * 256 + b[k + 2] * 65536) / 2 ** 24; return [v(0), v(3)]; }
  /** The number that a page of the map has now. It differs when the page has changed since. */
  async newest(i) { await this.ready; if (i >= this.n || !this.gone?.has(i)) return i; const { t } = (await this.large.pages([i]))[0], k = await this.titled(t); return k !== null && (await this.pages([k]))[0].t === t ? k : i; }
  get cost() { const f = [this.large.files, this.small?.files].filter(Boolean); return { bytes: f.reduce((s, x) => s + x.bytes, 0), requests: f.reduce((s, x) => s + x.requests, 0) }; }
}
export const open = (now, root, get) => new Index(now, root, get);
