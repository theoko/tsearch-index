// A small made-up Wikipedia for the tests: 400 Greek and 600 English pages, and an API that answers like the real one.
export const S = Math.floor(Date.parse('2026-12-20T00:00:00Z') / 1000); const iso = s => new Date(s * 1000).toISOString().replace('.000', '');
const WORDS = 'river stone engine garden violin planet copper sailor winter market bridge forest candle harbour village theorem circuit novel painter orchid falcon glacier pepper lantern mirror tunnel castle comet ribbon anchor'.split(' '), LEXEIS = 'ποτάμι πέτρα μηχανή κήπος βιολί πλανήτης χαλκός ναύτης χειμώνας αγορά γέφυρα δάσος κερί λιμάνι χωριό θεώρημα κύκλωμα μυθιστόρημα ζωγράφος ορχιδέα γεράκι παγετώνας πιπέρι φανάρι καθρέφτης σήραγγα κάστρο κομήτης κορδέλα άγκυρα'.split(' ');
const at = (l, i) => l[i % l.length], cap = s => s[0].toUpperCase() + s.slice(1);
export class World {
  constructor() {
    this.en = new Map(); this.el = new Map(); this.log = { en: [], el: [] }; this.views = { en: [], el: [] }; this.asked = [];
    for (let i = 0; i < 600; i++) this.put('en', 1000 + i, { title: `${cap(at(WORDS, i))} ${at(WORDS, i * 7 + 3)} ${i}`, opening_text: `The ${at(WORDS, i)} number ${i} is a ${at(WORDS, i * 7 + 3)} that people made near a ${at(WORDS, i * 11 + 5)}. It is known for its ${at(WORDS, i * 13 + 1)} and nothing else in particular.`, wikibase_item: 'Q' + (7000 + i), popularity_score: 1e-3 / (i + 1), incoming_links: 600 - i, outgoing_link: [1, 2, 3].map(k => { const j = Math.floor(i / (k + 1)); return `${cap(at(WORDS, j))}_${at(WORDS, j * 7 + 3)}_${j}`; }), redirect: [{ namespace: 0, title: `Alias${i}` }] });
    for (let i = 0; i < 400; i++) this.put('el', 9000 + i, { title: `${cap(at(LEXEIS, i))} ${at(LEXEIS, i * 7 + 3)} ${i}`, opening_text: `Το ${at(LEXEIS, i)} με αριθμό ${i} είναι ένα πράγμα που έφτιαξαν οι άνθρωποι δίπλα σε κάποιο ${at(LEXEIS, i * 11 + 5)} πριν από πολλά χρόνια.`, wikibase_item: i < 300 ? 'Q' + (7000 + i * 2) : '', popularity_score: 1e-3 / (i + 1), incoming_links: 400 - i, outgoing_link: [`${cap(at(LEXEIS, Math.floor(i / 2)))}_${at(LEXEIS, Math.floor(i / 2) * 7 + 3)}_${Math.floor(i / 2)}`] });
  }
  put(w, id, d, time = S - 86400) { this[w].set(id, { namespace: 0, page_id: id, timestamp: iso(time), ...this[w].get(id), ...d, ...(d.timestamp ? {} : { timestamp: iso(time) }) }); }
  edit(w, id, d, time) { this.put(w, id, d, time); this.log[w].push({ type: 'edit', ns: 0, pageid: id, timestamp: iso(time) }); }
  remove(w, id, time) { this[w].delete(id); this.log[w].push({ logtype: 'delete', pageid: 0, logpage: id, timestamp: iso(time) }); }
  /** What fetch() would give. */
  get = async u => {
    const w = u.hostname.slice(0, 2), p = Object.fromEntries(u.searchParams); this.asked.push(`${w} ${p.list || p.prop}`); const answer = query => ({ ok: true, status: 200, headers: new Headers(), json: async () => query });
    if (this.busy) { this.busy--; return { ok: false, status: 429, headers: new Headers({ 'retry-after': '7' }), json: async () => ({ error: { code: 'ratelimited' } }) }; }
    if (p.list === 'recentchanges') { const l = this.log[w].filter(x => x.type && x.timestamp >= p.rcstart), last = new Map(l.map(x => [x.pageid, x])), all = [...last.values()], from = +(p.rccontinue || 0), to = from + (this.rows || 2); return answer({ ...(to < all.length ? { continue: { rccontinue: String(to), continue: '-||' } } : {}), query: { recentchanges: all.slice(from, to) } }); }
    if (p.list === 'logevents') return answer({ query: { logevents: this.log[w].filter(x => x.logtype === p.letype && x.timestamp >= p.lestart && (!p.leend || x.timestamp <= p.leend)) } });
    if (p.list === 'mostviewed') return answer({ query: { mostviewed: this.views[w] } });
    const l = p.pageids ? p.pageids.split('|').map(i => [this[w].get(+i), +i]) : p.titles.split('|').map(t => [[...this[w].values()].find(d => d.title === t), 0]); return answer({ query: { pages: l.map(([d, id]) => (d ? { pageid: d.page_id, title: d.title, ...(d.moved ? { redirect: true } : { cirrusdoc: d.behind ? [] : [{ source: Object.fromEntries(Object.entries(d).filter(([k]) => p.cdincludes.split('|').includes(k))) }] }) } : { pageid: id, missing: true })) } });
  };
}
