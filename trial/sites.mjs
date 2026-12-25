#!/usr/bin/env node
// Can a search for a name find the website of that name? The names and their official websites are those of Wikidata (CC0), the domains and how well they are linked those of Common Crawl's web graph.
// For every name with an official website this looks for the best linked domain that is written like the name, and counts how often that is the official one, by how many domains there are to look through.
// Usage: node trial/sites.mjs <name of the web graph, as cc-main-2026-oct-nov-dec> [how many lines of the graph]
import { spawn } from 'node:child_process';
const [, , graph, most = Infinity] = process.argv, AGENT = 'static-index/1.0', SIZES = [1e5, 1e6, 3e6, 1e7, 3e7, 1e8, Infinity], log = o => console.log(JSON.stringify(o));
/** The lines of a program's output, without making a text of all of it. */
async function* lines(cmd, args) { const p = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'inherit'] }), over = new Promise(r => p.on('close', r)); let rest = ''; p.stdout.setEncoding('utf8'); for await (const c of p.stdout) { const l = (rest + c).split('\n'); rest = l.pop(); yield l; } if (rest) yield [rest]; const code = await over; if (code) throw new Error(`${cmd} ended with ${code}`); }
/** All rows of a question to the copy of Wikidata at the university of Freiburg, which answers large questions in one go. */
async function ask(query, row) { let n = -1, odd = 0; for await (const l of lines('curl', ['-sSfL', '-A', AGENT, '--compressed', '-H', 'Accept: text/tab-separated-values', '--data-urlencode', `query=${query}`, 'https://qlever.cs.uni-freiburg.de/api/wikidata'])) for (const s of l) if (++n > 0) { const c = s.split('\t'); if (c.length === 3) row(c); else if (odd++ < 3) log({ line: n, odd: s.slice(0, 300) }); } else log({ first: s.slice(0, 300) }); return n; }
const text = s => { const m = /^"((?:[^"\\]|\\.)*)"/.exec(s); return m ? m[1].replace(/\\(.)/g, '$1') : s; }, PRE = 'PREFIX wdt: <http://www.wikidata.org/prop/direct/> PREFIX schema: <http://schema.org/> PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#> ';
/** A name as a domain would have it: small letters without accents, only letters and digits. */
export const plain = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]/g, '');
export const label = domain => domain.slice(domain.lastIndexOf('.') + 1).replaceAll('-', '');
const host = u => { try { return new URL(u.replace(/^<|>$/g, '')).host.toLowerCase().replace(/^www\d?\./, ''); } catch { return ''; } }, back = h => h.split('.').reverse().join('.');

const items = new Map(); let rows = 0;
for (const [wiki, q] of [['en', 'SELECT ?item ?name ?url WHERE { ?item wdt:P856 ?url . ?page schema:about ?item ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?name }'], ['el', 'SELECT ?item ?name ?url WHERE { ?item wdt:P856 ?url . ?page schema:about ?item ; schema:isPartOf <https://el.wikipedia.org/> ; schema:name ?name }'], ['none', 'SELECT ?item ?name ?url WHERE { ?item wdt:P856 ?url . ?item rdfs:label ?name . FILTER(LANG(?name) = "en") }']]) {
  const t = Date.now(); let n = 0, fresh = 0;
  await ask(PRE + q, ([id, name, url]) => { n++; let x = items.get(id); if (!x) { items.set(id, x = { wiki, name: text(name).replace(/ \([^)]*\)$/, ''), at: new Set() }); fresh++; } if (x.wiki === wiki || wiki !== 'none') x.at.add(host(url)); });
  rows += n; log({ wiki, rows: n, items: fresh, seconds: Math.round((Date.now() - t) / 1000) });
}
const want = new Map(), gold = new Map(); for (const x of items.values()) { x.like = plain(x.name); if (x.like.length > 2 && !want.has(x.like)) want.set(x.like, []); for (const h of x.at) { const p = back(h).split('.'); for (const k of [2, 3]) if (p.length >= k) gold.set(p.slice(0, k).join('.'), 0); } }
if (!items.size) throw new Error('no names came');
log({ items: items.size, names: want.size, 'possible domains': gold.size });
let n = 0; const seen = [];
reading: for await (const l of lines('bash', ['-c', `set -o pipefail; curl -sSf -A ${AGENT} "https://data.commoncrawl.org/projects/hyperlinkgraph/${graph}/domain/${graph}-domain-ranks.txt.gz" | gzip -dc`])) for (const s of l) {
  if (s[0] === '#') { log({ columns: s.split('\t') }); continue; } const c = s.split('\t'), d = c[4]; n++; if (n <= 25 || [1e2, 1e3, 1e4, 1e5, 1e6, 3e6, 1e7, 3e7, 1e8].some(k => n >= k && n < k + 6)) seen.push([+c[0], +c[2], d, +c[5]]);
  if (gold.has(d)) gold.set(d, n); const w = want.get(label(d)); if (w && w.length < 12) w.push([n, d]); if (n >= most) break reading;
}
for (const x of seen) log({ x }); log({ domains: n });
for (const wiki of ['en', 'el', 'none']) {
  const l = [...items.values()].filter(x => x.wiki === wiki && x.like.length > 2); for (const x of l) x.own = new Set([...x.at].map(h => { const p = back(h).split('.'); return [3, 2].map(k => p.slice(0, k).join('.')).find((d, i) => p.length >= 3 - i && gold.get(d)); }).filter(Boolean));
  for (const size of SIZES) { let there = 0, any = 0, first = 0, three = 0; for (const x of l) { if ([...x.own].some(d => gold.get(d) <= size)) there++; const w = want.get(x.like).filter(([k]) => k <= size); if (!w.length) continue; any++; if (x.own.has(w[0][1])) first++; if (w.slice(0, 3).some(([, d]) => x.own.has(d))) three++; } log({ wiki, names: l.length, domains: size === Infinity ? 'all' : size, 'the official one is among them': there, 'a domain is written like the name': any, 'the first of them is the official one': first, 'one of three is': three }); }
  const pick = l.filter((_, i) => i % Math.ceil(l.length / 25) === 0); for (const x of pick) log({ name: x.name, official: [...x.at].slice(0, 2), written: want.get(x.like).slice(0, 4) });
}
