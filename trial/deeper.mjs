#!/usr/bin/env node
// What more reading would bring: the questions that people typed into Google, asked of the published index with the present limits and with others. The answer has to stand in the title or the opening text of a page that was found.
// Usage: node trial/deeper.mjs <folder of the site> <address of the published index, ending in a slash> <part, as 0/8> <whole:list:more in kB, or "all"> …
import { core } from '../src/judge.mjs'; import { ASKED, part, sum, says, flat } from './wide.mjs'; import { open } from '../web/index.js';
const [site, root, p, ...ways] = process.argv.slice(2), { E, Wide } = await core(site), now = await (await fetch(`${root}now.json?deeper=${Date.now()}`)).json(), list = part(ASKED(), p);
for (const way of ways) {
  const wide = new Wide(E, { load: async () => { const I = open(now, root, undefined, { rest: true }); for (const f of [I.rest, I.large]) { const [whole, l, more] = way === 'all' ? [1e9, 1e9, 1e9] : way.split(':').map(x => x * 1024); f.whole = whole; f.list = l; f.more = more; } return { now, open: () => I }; } }); await wide.start(); const rows = [], I = wide.index, t = performance.now(), c = process.cpuUsage(), was = { ...I.cost }; let silent = 0;
  for (let i = 0; i < list.length; i += 4) await Promise.all(list.slice(i, i + 4).map(async x => { const r = await wide.search(x.q); if (r.silent) silent++; rows.push({ says: 1 + r.hits.slice(0, 10).findIndex(h => says(flat([h.d.t, h.d.b].join(' ')), x.a)) }); }));
  const u = process.cpuUsage(c), n = rows.length; console.log(JSON.stringify({ way, questions: n, silent, ...sum(rows), 'kB a question': Math.round((I.cost.bytes - was.bytes) / n / 1000), 'requests a question': Math.round((I.cost.requests - was.requests) / n), 'ms of processor time': Math.round((u.user + u.system) / 1000 / n), ms: Math.round(4 * (performance.now() - t) / n) }));
}
