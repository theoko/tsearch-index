// What changed in Wikipedia since the large index was made: which pages, what they say now, and a small index of them.
// State, as it is published beside the index: { v, base, from: what day the files were of that it was made from, 0 when it holds more than they do, since: { el, en }: up to when the edits were noticed, log: { el, en }: the same for what was deleted and moved, bare: { "en:123": when a new page without a Wikidata number was read }, lost: numbers of English pages that were gone when the large index was made, wait: { "en:123": [edited, noticed, tries] }, got: { "en:123": record or 0 }, day, hot: { "en:123": standing } }. Pages go by their number, which a new title does not change.
import { record, T, B, ITEM, KNOWN, TO, ALSO, ID, TIME, MORE, SAYS, NAMES } from './record.mjs'; import { join, names } from './source.mjs'; import { EN, EL } from '../web/far.js';
export const SETTLE = 30 * 60, AT_MOST = 3 * 3600, LAG = 6 * 3600, DAY = 86400, WIKIS = ['el', 'en'], ASK = 50, NEWS = 4, AGAIN = 1; // AGAIN stands for the time of an edit when a page is read again without one
const num = iso => Math.floor(Date.parse(iso) / 1000), iso = s => new Date(s * 1000).toISOString().slice(0, 19) + 'Z';
export const FIELDS = 'title|opening_text|timestamp|wikibase_item|popularity_score|incoming_links|redirect|category|outgoing_link|page_id|namespace';
/** A state for an index that was made from what Wikipedia said at `since` (seconds). */
export const begin = (base, since) => ({ v: 2, base, from: since, since: { el: since, en: since }, log: { el: since, en: since }, wait: {}, got: {}, day: '', hot: {}, bare: {}, lost: [] });
/** A state from before 24 December 2026, 14:30, did not ask for everything that was deleted and moved, and took pages without a heading for gone. Both are looked at again. */
export const mend = (state, now) => { if (state.v >= 2) return state; for (const [key, r] of Object.entries(state.got)) if (!r) state.wait[key] ||= [AGAIN, now, 0]; return Object.assign(state, { v: 2, log: { el: state.from, en: state.from }, bare: {}, lost: [] }); };
/** Up to when everything is in: nothing that was edited before is still unread. A page that is being edited at the moment does not count. */
export const upTo = (state, base, now) => Math.min(...Object.values(state.since), ...Object.values(state.log), ...ready(state, base, now).map(k => state.wait[k][0]).filter(t => t > AGAIN));

/** The state for a large index that was read anew from Wikipedia's weekly files. What the last state had and those files did not have yet goes on. When the files are the same as before, nothing has to be noticed again.
 *  The other names that the files have stay: what an older run kept may be fewer. */
export const carry = (old, base, name, since) => {
  const more = (r, own) => { if (r && own) r[ALSO] = [...new Set([...names(r), ...names(Object.assign([], { [ALSO]: own[2] }))])].slice(0, NAMES).join('|'); return r; }, got = Object.fromEntries(Object.entries(old.got).filter(([key, r]) => (r ? !(base.own(key)?.[4] >= r[TIME]) : base.own(key))).map(([key, r]) => [key, more(r, base.own(key))]));
  return { ...begin(name, since), ...(old.from === since ? { since: old.since, log: old.log || old.since, wait: old.wait, bare: old.bare || {} } : {}), got, hot: old.hot || {}, day: old.day || '' };
};

/** What the large index knows. rows: for each of its pages what source.mjs keeps: [[title, standing, other names, number, last edit, words of the body, what it is] or 0 for English, the same for Greek, Wikidata number]. */
export class Base {
  constructor(rows) {
    this.rows = rows; this.n = rows.length; this.id = new Map(); this.title = new Map(); this.item = new Map(); this.pop = new Float64Array(this.n);
    rows.forEach(([en, el, item], i) => { if (en) { this.id.set('en:' + en[3], i); this.title.set('en:' + en[0], i); } if (el) { this.id.set('el:' + el[3], i); if (!this.title.has('el:' + el[0])) this.title.set('el:' + el[0], i); } if (item && !this.item.has(item)) this.item.set(item, i); this.pop[i] = Math.max(en ? en[1] : 0, el ? el[1] / 8 : 0); });
  }
  own(key) { const i = this.id.get(key); return i === undefined ? null : this.rows[i][key.startsWith('en') ? 0 : 1]; }
  /** Where a page of this standing would come among all pages. They lie in the order of their standing, the best known first. */
  rank(pop) { let a = 0, b = this.n; while (a < b) { const m = (a + b) >> 1; if (this.pop[m] > pop) a = m + 1; else b = m; } return a; }
}

/** Notes which pages were edited, made, moved or deleted since the last time. Of the English pages only those count that the index has. */
export async function notice(state, base, wiki, now, { share = 0.5 } = {}) {
  const most = Math.max(4, Math.floor(wiki.left * share)), told = {}, lost = new Set(state.lost.map(i => 'en:' + i));
  // The number of a new page in Wikidata often comes hours after the page. It says which page of the other wiki is about the same thing.
  for (const [key, at] of Object.entries(state.bare)) if (now - at >= DAY) { delete state.bare[key]; if (state.got[key]) state.wait[key] ||= [AGAIN, now, 0]; }
  for (const w of WIKIS) {
    const add = (id, at) => { const key = `${w}:${id}`; if (!id || (w === 'en' && !base.id.has(key) && !state.got[key] && !lost.has(key))) return; const says = state.got[key]?.[TIME] ?? base.own(key)?.[4] ?? 0; if (says >= at) return; const had = state.wait[key]; state.wait[key] = [Math.max(at, had?.[0] || 0), had?.[1] ?? now, 0]; n.pages++; }, n = told[w] = { rows: 0, pages: 0 }; let go = {}, last = state.since[w], end = false;
    for (let k = 0; k < (w === 'en' ? most : 4); k++) { const j = await wiki.ask(w, { list: 'recentchanges', rcnamespace: '0', rctype: 'edit|new', rctoponly: '1', rcprop: 'ids|timestamp', rcdir: 'newer', rclimit: 'max', rcstart: iso(state.since[w]), ...go }); if (!j) break; for (const r of j.query?.recentchanges || []) { n.rows++; last = Math.max(last, num(r.timestamp)); add(r.pageid, num(r.timestamp)); } if (!j.continue) { end = true; break; } go = j.continue; }
    // When the budget ends before the list does, the next run goes on where this one stopped.
    const till = end ? Math.max(last, now - 60) : last; state.since[w] = till;
    // A page that was deleted or moved has no edit of its own to tell of it. The two lists have a time of their own, which goes on only as far as both were read.
    let all = till; for (const type of ['delete', 'move']) { let go = {}, seen = state.log[w], done = false; for (let k = 0; k < 8; k++) { const j = await wiki.ask(w, { list: 'logevents', letype: type, leprop: 'ids|timestamp', lenamespace: '0', ledir: 'newer', lelimit: 'max', lestart: iso(state.log[w]), leend: iso(Math.max(till, state.log[w])), ...go }); if (!j) break; for (const r of j.query?.logevents || []) { seen = Math.max(seen, num(r.timestamp)); add(r.logpage || r.pageid, num(r.timestamp)); } if (!j.continue) { done = true; break; } go = j.continue; } if (!done) all = Math.min(all, seen); }
    state.log[w] = Math.max(state.log[w], all); n.until = iso(Math.min(state.since[w], state.log[w]));
  } return told;
}

/** The pages that wait and are ready, best known first. A page that is being edited right now gets half an hour to settle, so that vandalism is mostly gone again, but no page waits longer than three hours. */
export function ready(state, base, now) {
  const pop = key => state.hot[key] || base.own(key)?.[1] / (key.startsWith('el') ? 8 : 1) || state.got[key]?.[KNOWN] || 0; return Object.entries(state.wait).filter(([, [edited, noticed, tries]]) => (tries ? now - noticed >= tries * 1800 : now - edited >= SETTLE || now - noticed >= AT_MOST)).map(([key]) => [key, pop(key)]).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(x => x[0]);
}
/** What Wikipedia has about some pages, by their number, or null when it did not say everything. A page without a heading has no opening of its own there, so its whole text is asked for. */
async function docs(wiki, w, which) {
  const pages = new Map(), ask = async (what, cdincludes) => { let go = {}; for (let k = 0; k < 6; k++) { const j = await wiki.ask(w, { prop: 'cirrusdoc|info', cdincludes, ...what, ...go }); if (!j) return false; for (const p of j.query?.pages || []) { const id = p.pageid || p.title, had = pages.get(id), a = had?.cirrusdoc?.[0]?.source, b = p.cirrusdoc?.[0]?.source; pages.set(id, { ...had, ...p, cirrusdoc: a || b ? [{ source: { ...a, ...b } }] : p.cirrusdoc }); } if (!j.continue) return true; go = j.continue; } return false; };
  if (!await ask(which, FIELDS)) return null; const bare = [...pages.values()].filter(p => p.cirrusdoc?.length && !p.cirrusdoc[0].source.opening_text).map(p => p.pageid); return !bare.length || await ask({ pageids: bare.join('|') }, 'text') ? pages : null;
}
/** Reads what the pages say now. `text(key)`: { t, b } as the large index has it, or null. Only what a reader would see as different from that is kept. */
export async function read(state, base, wiki, now, text) {
  const n = { asked: 0, changed: 0, same: 0, gone: 0, late: 0 }, list = ready(state, base, now);
  while (list.length && wiki.left > 0) {
    const w = list[0].slice(0, 2), few = []; for (let i = 0; i < list.length && few.length < ASK;) if (list[i].startsWith(w)) few.push(list.splice(i, 1)[0]); else i++;
    const pages = await docs(wiki, w, { pageids: few.map(k => k.slice(3)).join('|') }); if (!pages) break;
    for (const key of few) { n.asked++; const p = pages.get(+key.slice(3)); take(state, base, key, p, now, await text(key), n); }
  } n.waiting = Object.keys(state.wait).length; return n;
}
function take(state, base, key, p, now, had, n) {
  const [edited, noticed, tries] = state.wait[key] || [0, now, 0], drop = () => { delete state.wait[key]; }, d = p?.cirrusdoc?.[0]?.source, own = base.own(key);
  if (!p || p.missing || p.redirect) { drop(); if (own) { state.got[key] = 0; n.gone++; } else delete state.got[key]; return; }
  const r = d ? record({ ...d, page_id: p.pageid }) : 'late', late = !d || num(d.timestamp) < edited - 60; if (late && now - noticed < LAG) { state.wait[key] = [edited, noticed, tries + 1]; n.late++; return; } drop();
  // A page that lost its text or became a list of meanings is no result any more.
  if (typeof r === 'string') { if (own && r !== 'late') { state.got[key] = 0; n.gone++; } else if (!own) delete state.got[key]; return; }
  if (own) { r[MORE] = own[5]; r[SAYS] = own[6]; } const same = x => x && x.t === r[T] && x.b === r[B], last = state.got[key]; if (same(had)) { delete state.got[key]; n.same++; return; } if (last && same({ t: last[T], b: last[B] })) n.same++; else n.changed++; if (!last && !own && !r[ITEM]) state.bare[key] = now; state.got[key] = r;
}
/** Once a day: the pages that most people read yesterday. One that the index does not have comes in, and one that is suddenly read much more stands higher for the day. */
export async function news(state, base, wiki, now, text) {
  const day = iso(now).slice(0, 10); if (state.day === day || wiki.left < 6) return null; const n = { read: 0, came: 0, higher: 0 }, hot = {};
  for (const w of WIKIS) {
    const j = await wiki.ask(w, { list: 'mostviewed', pvimlimit: 'max' }); if (!j) return null; const l = (j.query?.mostviewed || []).filter(x => x.ns === 0 && x.count), byTitle = new Map(Object.entries(state.got).filter(([k, r]) => r && k.startsWith(w)).map(([k, r]) => [r[T], k])), find = t => { const i = base.title.get(`${w}:${t}`); return i !== undefined ? `${w}:${base.rows[i][w === 'en' ? 0 : 1][3]}` : byTitle.get(t); }; n.read += l.length;
    // How many views stand behind one point of standing comes from the pages that the index has: the middle of all.
    const known = key => state.got[key]?.[KNOWN] || base.own(key)?.[1] || 0, have = l.map(x => [x, find(x.title)]), rate = have.filter(([, k]) => k && known(k)).map(([x, k]) => known(k) ** 2 / x.count).sort((a, b) => a - b), one = rate[rate.length >> 1] || 0;
    for (const [x, k] of have) if (k && one) { const p = Math.sqrt(one * x.count); if (p > NEWS * known(k)) { hot[k] = +(p * (w === 'el' ? 1 / 8 : 1)).toPrecision(4); n.higher++; } }
    const missing = have.filter(([, k]) => !k).map(([x]) => x); for (let i = 0; i < missing.length && wiki.left > 0; i += ASK) { const part = missing.slice(i, i + ASK), pages = [...(await docs(wiki, w, { titles: part.map(x => x.title).join('|') }) || new Map()).values()].filter(p => p.cirrusdoc?.length);
      for (const p of pages) { const r = record({ ...p.cirrusdoc[0].source, page_id: p.pageid }), key = `${w}:${p.pageid}`; if (typeof r === 'string' || base.id.has(key)) continue; if (!state.got[key]) n.came++; state.got[key] = r; const x = part.find(x => x.title === p.title); if (x && one) hot[key] = +(Math.sqrt(one * x.count) * (w === 'el' ? 1 / 8 : 1)).toPrecision(4); } }
  } state.hot = hot; state.day = day; return n;
}

/** The pages of the small index, in the order of their standing, and the pages of the large one that they stand for. `text(page)`: what the large index has: { t, e, b, g }. `near(page)`: its neighbours [[page, title], …]. `stands`: for every page of the small index the one of the large one that it stands for, and then for every page that is gone from the large one its place in the small one, or -1. */
export async function changed(state, base, text, near) {
  const things = new Map(), gone = new Set(), of = (key, r) => { const i = base.id.get(key); if (i !== undefined) return i; const j = r && r[ITEM] ? base.item.get(r[ITEM]) : undefined; return j !== undefined && !base.rows[j][key.startsWith('en') ? 0 : 1] ? j : r && r[ITEM] ? 'q' + r[ITEM] : key; };
  for (const [key, r] of Object.entries(state.got)) { const k = of(key, r); if (!things.has(k)) things.set(k, {}); things.get(k)[key.slice(0, 2)] = r; } const hot = new Map(); for (const [key, p] of Object.entries(state.hot || {})) { const k = of(key, state.got[key]); hot.set(k, Math.max(p, hot.get(k) || 0)); if (!things.has(k) && typeof k === 'number') things.set(k, {}); }
  const out = []; for (const [k, now] of things) {
    const at = typeof k === 'number' ? k : -1, had = at >= 0 ? await text(at) : null, row = at >= 0 ? base.rows[at] : [0, 0, 0]; if (at >= 0) gone.add(at);
    // The side that did not change is put together again from the large index. Its links are not needed: its neighbours are.
    const old = (own, t, b) => (own ? Object.assign([], { [T]: t, [B]: b, [ITEM]: row[2], [KNOWN]: own[1], [TO]: [], [ALSO]: own[2], [ID]: own[3], [TIME]: own[4], [MORE]: own[5], [SAYS]: own[6] }) : null), en = now.en === 0 ? null : now.en || old(row[0], had?.t, had?.b), el = now.el === 0 ? null : now.el || old(row[1], row[0] ? had?.e || had?.t : had?.t, row[0] ? had?.g : had?.b); if (!en && !el) continue;
    const d = join(en, el); if (had?.site) d.site = had.site; d.pop = Math.max(d.pop, hot.get(k) || 0); out.push({ d, at });
  }
  out.sort((a, b) => b.d.pop - a.d.pop || (a.d.t < b.d.t ? -1 : 1)); const place = new Map(); out.forEach(({ at, d }, i) => { if (at >= 0) place.set(at, i); }); const title = new Map(); out.forEach(({ d }, i) => { if (d.wiki & EN) title.set('en:' + d.t, i); if (d.wiki & EL) title.set('el:' + (d.wiki === EL ? d.t : d.e || d.t), i); });
  // A page keeps the neighbours it had, by the number that they have now. A new page gets those of its links that are best known.
  const pages = []; for (const { d, at } of out) { let l; if (at >= 0) l = (await near(at)).filter(([k]) => !gone.has(k) || place.has(k)).map(([k, t]) => (place.has(k) ? [base.n + place.get(k), out[place.get(k)].d.t] : [k, t])); else { const seen = new Set(), all = []; for (const [w, list] of [['en', d.to || []], ['el', d.toG || []]]) for (const t of list) { const s = title.get(`${w}:${t}`), i = s !== undefined ? base.n + s : base.title.get(`${w}:${t}`); if (i === undefined || seen.has(i) || (i < base.n && gone.has(i))) continue; seen.add(i); all.push([i, i < base.n ? (base.rows[i][0] || base.rows[i][1])[0] : out[i - base.n].d.t, i < base.n ? i : base.rank(out[i - base.n].d.pop)]); } l = all.sort((a, b) => a[2] - b[2]).slice(0, 12).map(x => x.slice(0, 2)); } pages.push({ ...d, near: l, rank: base.rank(d.pop), pop: out.length - pages.length }); }
  const list = [...gone].sort((a, b) => a - b); return { pages, gone: list, stands: [...out.map(o => o.at), ...list.map(i => place.get(i) ?? -1)] };
}
/** A few points that say where the pages of the small index would stand in the large one. */
export const stand = (pages, every = Math.max(1, Math.ceil(pages.length / 400))) => { const at = []; for (let i = 0; i < pages.length; i += every) at.push(pages[i].rank); return { every, at }; };
