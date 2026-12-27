#!/usr/bin/env node
// The procedures of the Greek state for citizens and businesses, from its own register: mitos.gov.gr, by the Ministry of Digital Governance, CC BY-SA 4.0. The register is a MediaWiki that answers programs. It is read page by page, one question at a time, and later only what changed.
// Usage: node src/mitos.mjs read <pages.gz, may exist from before> [how many=all]    reads what is new since into it, a line for a page: [title, day of the change, wikitext]
//        node src/mitos.mjs make <pages.gz> <folder>                                 the records that src/shelf.mjs takes
//        node src/mitos.mjs show <pages.gz> <title>                                  the wikitext of one page
import fs from 'node:fs'; import zlib from 'node:zlib'; import { pathToFileURL } from 'node:url';
export const HOST = 'https://mitos.gov.gr', SPACE = 9002, AGENT = 'static-index/1.0';
const wait = ms => new Promise(r => setTimeout(r, ms));
export class Register {
  constructor({ ask = fetch, pause = 700 } = {}) { this.ask = ask; this.pause = pause; this.asked = 0; }
  /** One question. A busy host is asked again after a while, and one that says no is not. */
  async get(p) {
    for (let k = 0; ; k++) {
      await wait(this.pause); this.asked++; let r = null, why = ''; try { r = await this.ask(`${HOST}/api.php?${new URLSearchParams({ format: 'json', formatversion: 2, ...p })}`, { headers: { 'User-Agent': AGENT }, signal: AbortSignal.timeout(30000) }); } catch (e) { why = e.message; }
      if (r?.ok) return r.json(); if (r && r.status < 500 && r.status !== 429) throw new Error(`${HOST} answered ${r.status}`); if (k >= 5) throw new Error(`${HOST} does not answer: ${why || r.status}`); await wait(Math.max(this.pause, this.pause * 20 * 2 ** k));
    }
  }
  /** The titles of all procedures. */
  async titles() { const out = []; let more = {}; do { const r = await this.get({ action: 'query', list: 'allpages', apnamespace: SPACE, aplimit: 500, apfilterredir: 'nonredirects', ...more }); out.push(...r.query.allpages.map(x => x.title)); more = r.continue; } while (more); return out; }
  /** Titles that changed since a day, with the time of the last change. The list goes back thirty days or more. */
  async changed(since) { const out = new Map(); let more = {}; do { const r = await this.get({ action: 'query', list: 'recentchanges', rcnamespace: SPACE, rclimit: 500, rcprop: 'title|timestamp', rcdir: 'older', rcend: since, ...more }); for (const x of r.query.recentchanges) if (!out.has(x.title)) out.set(x.title, x.timestamp.slice(0, 10)); more = r.continue; } while (more); return out; }
  /** The text of a page, or null when it is not there any more. */
  async text(title) { const r = await this.get({ action: 'parse', page: title, prop: 'wikitext' }); if (r.error) { if (r.error.code === 'missingtitle') return null; throw new Error(r.error.info); } return r.parse.wikitext; }
}
export const load = f => (f && fs.existsSync(f) ? new Map(zlib.gunzipSync(fs.readFileSync(f)).toString().split('\n').filter(Boolean).map(l => { const [t, ...x] = JSON.parse(l); return [t, x]; })) : new Map());
export const save = (f, m) => fs.writeFileSync(f, zlib.gzipSync([...m].map(([t, x]) => JSON.stringify([t, ...x])).join('\n') + '\n'));
/** Brings the pages up to date. `today`: the day that new ones are written down with. */
export async function read(R, had, { most = Infinity, today = new Date().toISOString().slice(0, 10), say = console.log } = {}) {
  const titles = await R.titles(), days = [...had.values()].map(x => x[0]).sort(), last = days.at(-1), changed = last ? await R.changed(new Date(Date.parse(last) - 864e5).toISOString()) : new Map(), out = new Map(), need = []; if (titles.length < had.size * 0.9) throw new Error(`${titles.length} procedures and ${had.size} before`);
  for (const t of titles) { const x = had.get(t); if (x && !(changed.has(t) && changed.get(t) >= x[0])) out.set(t, x); else need.push(t); } say(`${titles.length} procedures, ${need.length} to read`);
  let n = 0; for (const t of need.slice(0, most)) { const w = await R.text(t); if (w) out.set(t, [today, w]); if (!(++n % 200)) say(`${n} read`); } return out;
}
/** The blocks of a page: [{ name, field: value, … }]. Each begins with {{name on a line, has |field=value lines, and ends with }} on a line of its own. A value may go on over several lines. */
export function blocks(w) {
  const out = []; let b = null, k = ''; for (const l of w.split('\n')) { const m = /^\{\{(process[^|}]*)/.exec(l), f = /^\|(\w+)=(.*)$/.exec(l); if (m) { b = { name: m[1].trim() }; k = ''; out.push(b); } else if (/^\}\}/.test(l)) b = null; else if (b && f) { k = f[1]; b[k] = f[2].trim(); } else if (b && k) b[k] += '\n' + l; } return out;
}
/** The words of a value: no tags, no signs of the wiki, and of a link what it is called. */
export const clean = t => (t || '').replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '').replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1').replace(/\[https?:\S+\s+([^\]]+)\]/g, '$1').replace(/'{2,}/g, '').replace(/^[*#:;]+\s*/gm, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
const UNIT = { Y: ['χρόνος', 'χρόνια'], M: ['μήνας', 'μήνες'], W: ['εβδομάδα', 'εβδομάδες'], D: ['ημέρα', 'ημέρες'], H: ['ώρα', 'ώρες'], m: ['λεπτό', 'λεπτά'] };
/** "P1M" as "1 μήνας", "PT30M" as "30 λεπτά". '' for what says nothing. */
export function lasts(iso) { const m = /^P(?:(\d+)Y)?(?:(\d+)M)?(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:\d+S)?)?$/.exec(iso || ''); if (!m) return ''; return ['Y', 'M', 'W', 'D', 'H', 'm'].map((u, i) => (+m[i + 1] ? `${+m[i + 1]} ${UNIT[u][+m[i + 1] === 1 ? 0 : 1]}` : '')).filter(Boolean).join(' και '); }
const span = (a, b) => (a && b && a !== b ? `${a} έως ${b}` : a || b), euro = v => (Number.isFinite(+v) && v !== '' && v !== undefined ? (+v).toLocaleString('el-GR', { maximumFractionDigits: 2 }) + ' €' : ''), cut = (t, n) => { if (t.length <= n) return t; const s = t.slice(0, n), i = Math.max(s.lastIndexOf('. '), s.lastIndexOf('; ')); return i > n * 0.4 ? s.slice(0, i + 1) : s.slice(0, s.lastIndexOf(' ')) + '…'; }, own = x => !/Ναι/.test(Object.entries(x).find(([k]) => /_alternative$/.test(k))?.[1] || '');
/** What somebody wants to know first, a line for each: what it costs, how long it takes, how one applies, what one needs, where it is done online. Only what the register says. */
export function facts(l) {
  const p = l[0], of = n => l.filter(b => b.name === n), cost = of('process evidences cost').map(c => [span(euro(c.process_evidence_cost_min), euro(c.process_evidence_cost_max)), clean(c.process_evidence_cost_description)]).filter(([v]) => v && v !== '0 €'), need = of('process evidences'), always = x => own(x) && !/Ναι/.test(x.process_evidence_is_under_prerequisite || ''), papers = [...new Set(need.filter(always).map(x => cut(clean(x.process_evidence_description), 90).replace(/[.,;]$/, '')).filter(Boolean))], some = need.filter(x => !always(x)).length, online = of('process provision digital locations').map(x => x.process_provision_digital_location_url).find(u => /^https:\/\//.test(u || ''));
  const time = span(lasts(p.process_deadline_duration), '') || span(lasts(p.process_estimated_implementation_duration_min), lasts(p.process_estimated_implementation_duration_max)), how = clean(p.process_application_submission_type).split(/,(?![^(]*\))/).map(x => x.trim()).filter(Boolean).slice(0, 3).join(', ');
  return [cost.length && ['Κόστος', cost.slice(0, 3).map(([v, d]) => (d ? `${v} (${cut(d, 90)})` : v)).join(', ') + (cost.length > 3 ? ' και άλλα' : '')], time && ['Χρόνος', time], how && ['Αίτηση', how], papers.length && ['Χρειάζονται', papers.slice(0, 6).join(', ') + (papers.length > 6 ? ` και ${papers.length - 6} ακόμα` : '') + (some ? ', και άλλα κατά περίπτωση' : '')], online && ['Ηλεκτρονικά', online]].filter(Boolean).map(([k, v]) => `${k}: ${v}`);
}
export const address = title => `${HOST}/index.php/${encodeURIComponent(title.replace(/ /g, '_')).replace(/%3A/g, ':')}`;
/** The record of a page for the shelf, or why it has none. What only offices do among themselves is left out. */
export function record(title, day, w) {
  const l = blocks(w), p = l[0]; if (p?.name !== 'process') return 'no procedure'; if (/Εσωστρεφής/.test(p.process_type) && !/Εξωστρεφής/.test(p.process_type)) return 'inside'; const t = clean(p.process_official_title) || title.replace(/^ΔΔ:/, ''), b = cut(clean(p.process_description), 480); if (!b) return 'no description';
  const rest = [p.process_remarks, p.process_application_note, p.process_life_events, p.process_provided_to, ...l.filter(x => x.name === 'process conditions').map(x => x.process_conditions_name), ...l.filter(x => x.name === 'process evidences').map(x => x.process_evidence_description)].map(clean).filter(Boolean).join(' ');
  return { t, b, g: facts(l).join('\n'), url: address(title), el: 1, time: Math.floor(Date.parse(day) / 1000), also: [...new Set(clean(p.process_alternative_titles).split(/\s*[,;|]\s*/).filter(x => x && x !== t))].slice(0, 8), more: cut(rest, 2500), names: l.flatMap(x => [x.process_evidence_related_process, x.process_see_also]).filter(Boolean).flatMap(x => x.split(';')).map(x => clean(x)).filter(Boolean) };
}
/** All records. How well known a procedure is: how many others need what it gives, and citizens before companies. */
export function make(pages) {
  const out = [], n = {}, ties = new Map(); for (const [title, [day, w]] of pages) { const r = record(title, day, w); if (typeof r === 'string') { n[r] = (n[r] || 0) + 1; continue; } for (const x of new Set(r.names)) ties.set(x, (ties.get(x) || 0) + 1); out.push(r); }
  for (const r of out) { r.pop = (ties.get(r.t) || 0) + (/Έλληνες|Πολίτες|Φυσικά|Φοιτητ|Γονείς|Οικογέν/.test(r.more) ? 0.5 : 0); delete r.names; } return { out, n: { ...n, kept: out.length } };
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const [what, file, more] = process.argv.slice(2); if (what === 'show') console.log(load(file).get(more)?.[1]);
  else if (what === 'read') { const m = await read(new Register(), load(file), { most: +more || Infinity }); save(file, m); console.log(`${m.size} procedures, ${fs.statSync(file).size} bytes`); }
  else if (what === 'make') { const { out, n } = make(load(file)); fs.mkdirSync(more, { recursive: true }); fs.writeFileSync(`${more}/mitos.gz`, zlib.gzipSync(out.map(x => JSON.stringify(x)).join('\n') + '\n')); console.log(JSON.stringify(n)); }
  else { console.error('read, make or show'); process.exit(2); }
}
