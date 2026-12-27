#!/usr/bin/env node
// The procedures of the Greek state for citizens and businesses, from its own register: mitos.gov.gr, by the Ministry of Digital Governance, CC BY-SA 4.0. The register is a MediaWiki that answers programs. It is read page by page, one question at a time, and later only what changed.
// Usage: node src/mitos.mjs read <pages.gz, may exist from before> [how many=all]    reads what is new since into it, a line for a page: [title, day of the change, wikitext]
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
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const [what, file, more] = process.argv.slice(2); if (what === 'show') console.log(load(file).get(more)?.[1]);
  else if (what === 'read') { const m = await read(new Register(), load(file), { most: +more || Infinity }); save(file, m); console.log(`${m.size} procedures, ${fs.statSync(file).size} bytes`); }
  else { console.error('read or show'); process.exit(2); }
}
