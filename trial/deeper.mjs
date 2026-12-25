#!/usr/bin/env node
// What more reading would bring: the questions that people typed into Google, asked of the published index with the present limits and with others. The answer has to stand in the title or the opening text of a page that was found.
// The best known pages come from a folder, because GitHub Pages stops answering a machine that asks a hundred times a second. All others come from their host.
// A way that begins with a name and a slash is tried with the reader in the folder of that name beside this file.
// Usage: node trial/deeper.mjs <folder of the site> <folder of the large index> <address of the published index, ending in a slash> <part, as 0/8> <whole:list:more in kB, or "all"> …
import { core } from '../src/judge.mjs'; import { ASKED, part, sum, says, flat } from './wide.mjs'; import { open } from '../web/index.js'; import { overHttp } from '../web/far.js'; import { fromDisk } from '../src/hour.mjs';
const [site, dir, root, p, ...ways] = process.argv.slice(2), { E, Wide } = await core(site), now = await (await fetch(`${root}now.json?deeper=${Date.now()}`)).json(), list = part(ASKED(), p), get = path => (/^https:/.test(path) ? overHttp(path) : fromDisk(dir)); now.small = undefined;
for (const name of ways) {
  const [way, v] = name.split('/').reverse(), from = v ? await import(`./${v}/index.js`) : { open };
  const wide = new Wide(E, { load: async () => { const I = from.open(now, root, get, { rest: true }); for (const f of [I.rest, I.large]) { const [whole, l, more] = way === 'all' ? [1e9, 1e9, 1e9] : way.split(':').map(x => x * 1024); f.whole = whole; f.list = l; f.more = more; } return { now, open: () => I }; } }); await wide.start(); const rows = [], I = wide.index, t = performance.now(), c = process.cpuUsage(), was = { ...I.cost }; let silent = 0;
  for (let i = 0; i < list.length; i += 4) await Promise.all(list.slice(i, i + 4).map(async x => { const r = await wide.search(x.q); if (r.silent) silent++; rows.push({ says: 1 + r.hits.slice(0, 10).findIndex(h => says(flat([h.d.t, h.d.b].join(' ')), x.a)) }); }));
  const u = process.cpuUsage(c), n = rows.length; console.log(JSON.stringify({ way: name, questions: n, silent, ...sum(rows), 'kB a question': Math.round((I.cost.bytes - was.bytes) / n / 1000), 'requests a question': Math.round((I.cost.requests - was.requests) / n), 'ms of processor time': Math.round((u.user + u.system) / 1000 / n), ms: Math.round(4 * (performance.now() - t) / n) }));
}
