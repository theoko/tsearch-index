// Several indexes that are searched as one. Each weighs words by how many pages have them on all shelves together.
import fs from 'node:fs'; import path from 'node:path'; import { Far } from '../web/far.js'; import { fromDisk } from '../src/hour.mjs'; import { words } from '../web/terms.js';
export class Shelves {
  constructor(dirs) { this.l = dirs.map(d => new Far(JSON.parse(fs.readFileSync(path.join(d, 'head.json'))), fromDisk(d))); this.from = []; let n = 0; for (const f of this.l) { this.from.push(n); n += f.h.pages; } this.n = n; }
  /** `ask`: which shelves are searched. The counts of the words always come from all. */
  async rank(query, { limit = 10, ask = this.l.map((_, i) => i), whole = false } = {}) {
    const looks = await Promise.all(this.l.map(f => f.look(query))), sum = { words: looks[0].words.map((_, n) => ({ df: looks.reduce((s, x) => s + (x.words[n]?.df || 0), 0) })) }, got = await Promise.all(ask.map(i => this.l[i].rank(query, { limit, look: looks[i], large: sum, of: this.n, whole }))), all = got.flatMap((g, k) => g.hits.map(h => ({ ...h, page: h.page + this.from[ask[k]], shelf: ask[k] })));
    all.filter(h => h.name === 1).sort((a, b) => b.worth - a.worth).slice(1).forEach(h => { h.name = 0.45; h.score -= 0.55; }); return { q: got[0].q, found: got[0].q.map((w, n) => ({ w, df: sum.words[n].df })), hits: all.sort((a, b) => b.score - a.score || a.page - b.page).slice(0, limit) };
  }
  where(i) { let k = this.from.length - 1; while (this.from[k] > i) k--; return [k, i - this.from[k]]; }
  async pages(list) { return Promise.all(list.map(async i => { const [k, j] = this.where(i); return { ...(await this.l[k].pages([j]))[0], page: i }; })); }
  async find(title) { const key = ['=' + words(title).join(' ')], l = await Promise.all(this.l.map(f => f.find(key))); return l.flatMap(([x], k) => (x?.pages || []).map(([i, kind]) => [i + this.from[k], kind])); }
  get bytes() { return this.l.reduce((s, f) => s + f.files.bytes, 0); }
}
