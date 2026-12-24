#!/usr/bin/env node
// Asks Wikipedia's own search the questions of test/questions.json, each in its language, so that ours has something to be measured against. "go" is the page that opens when the words are a title there, "list" are the first results of its list.
import { Wiki } from './wiki.mjs'; import fs from 'node:fs'; import { words } from '../web/terms.js';
const Q = JSON.parse(fs.readFileSync(new URL('../test/questions.json', import.meta.url), 'utf8')), W = new Wiki({ budget: 400, say: s => console.error(s) }), same = (a, b) => words(a).join(' ') === words(b).join(' '), up = s => s[0].toUpperCase() + s.slice(1), sum = {};
for (const c of Q) {
  const j = await W.ask(c.set.slice(0, 2), { list: 'search', srsearch: c.q, srlimit: '10', srinfo: 'suggestion', srprop: '', titles: [...new Set([up(c.q), c.q.split(' ').map(up).join(' '), c.q.toUpperCase()])].join('|'), redirects: '1', prop: 'pageprops', ppprop: 'disambiguation' }), list = (j?.query?.search || []).map(x => x.title), hit = (j?.query?.pages || []).find(p => !p.missing && !p.invalid), go = hit ? hit.title + (hit.pageprops?.disambiguation !== undefined ? ' [several meanings]' : '') : null;
  const right = t => c.want.some(w => same(t, w)), place = 1 + list.findIndex(right), s = (sum[c.set] ||= { of: 0, listFirst: 0, listAmong3: 0, listAmong10: 0, goOrFirst: 0 }); s.of++; if (place === 1) s.listFirst++; if (place && place < 4) s.listAmong3++; if (place) s.listAmong10++; if (go ? right(go) : place === 1) s.goOrFirst++;
  console.log('ROW ' + JSON.stringify({ q: c.q, set: c.set, go, place, list: list.slice(0, 3) }));
}
console.log('SUM ' + JSON.stringify(sum));
