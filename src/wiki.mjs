// Asks Wikipedia, slowly: one question at a time, ten in a minute, which is what it allows a program that does not say who runs it. When it says "wait", this waits.
const wait = ms => new Promise(r => setTimeout(r, ms));
export const AGENT = 'static-index/1.0', GAP = 6200;
/** `budget`: how many questions one run may ask. Past it `left` is 0 and ask() gives null, and what is open waits for the next run. */
export class Wiki {
  constructor({ budget = 60, gap = GAP, get = fetch, say = () => {}, sleep = wait } = {}) { Object.assign(this, { left: budget, gap, get, say, sleep, asked: 0, last: 0 }); }
  async ask(wiki, params) {
    if (this.left <= 0) return null; const u = new URL(`https://${wiki}.wikipedia.org/w/api.php`); u.search = new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', maxlag: '5', ...params });
    for (let turn = 0; turn < 5; turn++) {
      const due = this.last + this.gap - Date.now(); if (due > 0) await this.sleep(due); this.last = Date.now(); this.asked++; this.left--; let r = null, j = null; try { r = await this.get(u, { headers: { 'User-Agent': AGENT, 'Accept-Encoding': 'gzip' }, signal: AbortSignal.timeout(60e3) }); j = await r.json(); } catch (e) { this.say(`${wiki}: ${r ? r.status : e.message}`); }
      if (r?.ok && j && !j.error) return j; if (j?.error && !['maxlag', 'ratelimited', 'readonly'].includes(j.error.code) && r.status < 500 && r.status !== 429) throw new Error(`${wiki} ${params.list || params.prop || params.generator}: ${j.error.code}`);
      const s = Math.min(300, Math.max(5, Number(r?.headers.get('retry-after')) || 5 * 2 ** turn)); this.say(`${wiki} asks to wait ${s} s`); await this.sleep(s * 1000);
    } throw new Error(`${wiki}: no answer after five tries`);
  }
}
