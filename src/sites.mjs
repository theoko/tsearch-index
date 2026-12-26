#!/usr/bin/env node
// The official website of what a page is about, as Wikidata has it (CC0), for every item that the English or the Greek Wikipedia has a page about. A search for "nbg" then finds the National Bank of Greece, and the page can say where its website is.
// Usage: node src/sites.mjs <file.gz to write>    each line: number of the item in Wikidata, tab, address. The file stands beside the index that was made with it.
import { spawn } from 'node:child_process'; import { pathToFileURL, domainToUnicode } from 'node:url'; import { lines, writer } from './top.mjs';
/** Fewer than this is no answer but a piece of one: on 2026-12-25 there were 792,000. */
export const LEAST = 600000;
const ASK = 'https://qlever.cs.uni-freiburg.de/api/wikidata', AGENT = 'static-index/1.0', ENTITY = 'http://www.wikidata.org/entity/Q';
/** Statements that Wikidata's editors marked as old are left out, and of the others those that they prefer count. */
export const query = wiki => `PREFIX wd: <http://www.wikidata.org/entity/> PREFIX p: <http://www.wikidata.org/prop/> PREFIX ps: <http://www.wikidata.org/prop/statement/> PREFIX pq: <http://www.wikidata.org/prop/qualifier/> PREFIX wikibase: <http://wikiba.se/ontology#> PREFIX schema: <http://schema.org/>
SELECT ?item ?url ?language WHERE { ?page schema:about ?item ; schema:isPartOf <https://${wiki}.wikipedia.org/> . ?item p:P856 ?s . ?s ps:P856 ?url . ?s a wikibase:BestRank . OPTIONAL { ?s pq:P407 ?language } MINUS { ?s pq:P582 ?end } }`;
/** English, modern Greek and "several languages". */
const OURS = new Set(['1860', '36510', '9129', '20923490']), number = s => (s?.includes(ENTITY) ? s.slice(s.indexOf(ENTITY) + ENTITY.length).replace(/\D.*$/, '') : '');
/** An address as it is kept, or '' for what no browser should be sent to. */
export function tidy(s) { let u; try { u = new URL(s.replace(/^<|>$/g, '')); } catch { return ''; } if (!/^https?:$/.test(u.protocol) || u.username || u.password || u.port || !/\.[a-z][a-z0-9-]+$/.test(u.hostname) || u.href.length > 200) return ''; return u.href.replace(/^(https?:\/\/[^/]+)\/$/, '$1'); }
const steps = a => a.split('/').length - 3;
/** Of two addresses of one thing the one to show: in a language of this search, the front page before a page inside, the safe one of two that are the same, one for every country before that of a single one, the shorter: google.com and not google.ca or about.google. l: [address, language or ''] */
export const better = ([a, x], [b, y]) => { const own = l => (!l || OURS.has(l) ? 0 : 1), land = s => +/^https?:\/\/[^/]*\.[a-z]{2}(?:\/|$)/.test(s), bare = s => s.replace(/^https?:\/\/(?:www\.)?/, ''); return own(x) - own(y) || steps(a) - steps(b) || land(a) - land(b) || bare(a).length - bare(b).length || (bare(a) === bare(b) ? b.length - a.length : 0) || (a < b ? -1 : 1); };
/** What a front page is called: { name: "nbg.gr", word: "nbg" }. Null for a page inside a website, which has the name of the website and not of its subject. */
const FRONT = /^(?:\/(?:index\.\w+|home|[a-z]{2}(?:[-_][a-z]{2})?)?\/?)?$/i;
export function called(address) {
  const [, at, rest] = /^https?:\/\/(?:www\d?\.)?([^/?#]+)(.*)$/.exec(address) || []; if (!at || !FRONT.test(rest)) return null; const host = domainToUnicode(at) || at, p = host.split('.');
  // "co.uk", "com.gr", "gov.au": the name stands before both.
  const k = p.length > 2 && p.at(-1).length === 2 && /^(?:com?|org|net|gov|edu|ac|or|ne|go|gob|gouv|mil|nic|govt|edunet)$/.test(p.at(-2)) ? 3 : 2; return { name: host, word: p.slice(0, p.length - k + 1).join(' ') };
}
/** What was written, as a map from the number of an item to an address. */
export async function sites(file) { const m = new Map(); if (file) for await (const l of lines([file])) { const i = l.indexOf('\t'); m.set(+l.slice(0, i), l.slice(i + 1)); } return m; }
async function* answer(wiki) { const p = spawn('curl', ['-sSfL', '--retry', '3', '--retry-delay', '60', '--max-time', '180', '-A', AGENT, '--compressed', '-H', 'Accept: text/tab-separated-values', '--data-urlencode', `query=${query(wiki)}`, ASK], { stdio: ['ignore', 'pipe', 'inherit'] }), over = new Promise(r => p.on('close', r)); let rest = ''; p.stdout.setEncoding('utf8'); for await (const c of p.stdout) { const l = (rest + c).split('\n'); rest = l.pop(); yield* l; } if (rest) yield rest; const code = await over; if (code) throw new Error(`the question about the ${wiki} pages ended with ${code}`); }
/** Of rows [item, address, language] the best address of each item. */
export function best(rows, m = new Map()) { for (const [item, url, language] of rows) { const id = number(item), a = tidy(url || ''); if (!id || !a) continue; const x = [a, number(language)], had = m.get(+id); if (!had || better(x, had) < 0) m.set(+id, x); } return m; }
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const [, , out] = process.argv, m = new Map(), n = {}; for (const wiki of ['en', 'el']) { let first = true, k = 0; const l = []; for await (const s of answer(wiki)) { if (first) { first = false; if (!s.startsWith('?item')) throw new Error(`the answer begins with ${s.slice(0, 200)}`); continue; } k++; l.push(s.split('\t')); if (l.length === 1e4) best(l.splice(0), m); } best(l, m); n[wiki] = k; }
  const all = [...m].sort((a, b) => a[0] - b[0]), front = all.filter(([, [a]]) => called(a)).length; console.log(JSON.stringify({ rows: n, items: all.length, 'front pages': front })); for (const id of [312, 95, 483551, 380, 121194, 41, 7186, 3884]) if (m.has(id)) console.log(`Q${id} ${m.get(id)[0]}`);
  if (all.length < LEAST) throw new Error(`only ${all.length} items have a website, at least ${LEAST} should`); if (out) { const W = writer(out); for (const [id, [a]] of all) await W.put(`${id}\t${a}`); await W.end(); }
}
