// Where the pages of an index come from: the records of both wikis, joined where they are about the same thing.
import fs from 'node:fs'; import { lines } from './top.mjs'; import { EN, EL } from '../web/far.js'; import { T, B, ITEM, KNOWN, TO, ALSO, ID, TIME, MORE, SAYS, plain } from './record.mjs';
/** How much the readers of the Greek Wikipedia count beside those of the English one. Standing is measured inside each wiki, and the English one has far more readers. */
export const GREEK_SHARE = 1 / 8;
const few = (l, n) => (l.length > n ? Array.from({ length: n }, (_, i) => l[Math.floor(i * l.length / n)]) : l);
/** Other names as a list. Records of before 25 December 2026 have one already. */
export const names = r => (typeof r[ALSO] === 'string' ? r[ALSO].split('|').filter(Boolean) : r[ALSO] || []);
/** One page of the index from an English record, a Greek one, or both. */
export function join(en, el) {
  if (!el) return { wiki: EN, time: en[TIME], t: en[T], e: '', b: plain(en[B]), g: '', to: few(en[TO], 32), also: names(en), more: en[MORE], says: en[SAYS], pop: en[KNOWN], item: en[ITEM] }; if (!en) return { wiki: EL, time: el[TIME], t: el[T], e: '', b: plain(el[B]), g: '', toG: few(el[TO], 32), also: names(el), more: el[MORE], says: el[SAYS], pop: el[KNOWN] * GREEK_SHARE, item: el[ITEM] };
  return { wiki: EN + EL, time: Math.max(en[TIME], el[TIME]), t: en[T], e: el[T], b: plain(en[B]), g: plain(el[B]), to: few(en[TO], 24), toG: few(el[TO], 16), also: [...names(en), ...names(el)], more: [en[MORE], el[MORE]].filter(Boolean).join(' '), says: [en[SAYS], el[SAYS]].filter(Boolean).join(' | '), pop: Math.max(en[KNOWN], el[KNOWN] * GREEK_SHARE), item: en[ITEM] };
}
/** What the hourly run has to know about a page besides its texts: for each wiki [title, standing, other names, page number, last edit, words of the body, what it is], and the Wikidata number. */
const own = r => (r ? [r[T], r[KNOWN], r[ALSO], r[ID], r[TIME], r[MORE], r[SAYS]] : 0), kept = (en, el) => JSON.stringify([own(en), own(el), (en || el)[ITEM]]);
/** All pages from packed files of records. `least`: English pages that are less known stay out, unless a Greek page is about the same thing. */
export async function* ofRecords(english, greek, { least = 0 } = {}) {
  const el = new Map(), alone = []; for await (const l of lines(greek)) { const r = JSON.parse(l); if (r[ITEM] === 5296) continue; if (r[ITEM] && !el.has(r[ITEM])) el.set(r[ITEM], l); else alone.push(l); }
  for await (const l of lines(english)) { const r = JSON.parse(l), g = el.get(r[ITEM]); if ((r[KNOWN] < least && !g) || r[ITEM] === 5296) continue; if (g) el.delete(r[ITEM]); const x = g ? JSON.parse(g) : null; yield { ...join(r, x), keep: kept(r, x) }; }
  for (const l of [...el.values(), ...alone]) { const r = JSON.parse(l); yield { ...join(null, r), keep: kept(null, r) }; }
}
/** The pages that tSearch itself has today, for trying the machinery without reading Wikipedia. */
export function* ofSite(dir = new URL('../site/data/tsearch/', import.meta.url)) { const read = f => JSON.parse(fs.readFileSync(new URL(f, dir), 'utf8')), { docs } = read('docs.json'), ix = read('index.json'), nb = docs.map(() => []); for (let i = 0; i < ix.edges.length; i += 2) { nb[ix.edges[i]].push(ix.edges[i + 1]); nb[ix.edges[i + 1]].push(ix.edges[i]); } for (const [i, [t, b, e]] of docs.entries()) yield { wiki: e ? EN + EL : EN, time: 0, t, b, e: e || '', g: '', to: nb[i].map(j => docs[j][0]), also: ix.also[i] ? ix.also[i].split('|') : [], pop: ix.pr[i] }; }
