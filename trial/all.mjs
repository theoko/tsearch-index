#!/usr/bin/env node
// Like src/extract.mjs, but with every word of a page: those that it says more than once, the most frequent first, then "|", then the others.
// Usage: curl … | lbzip2 -dc | node trial/all.mjs > part.ndjson
import readline from 'node:readline'; import { record, T, B, MORE } from '../src/record.mjs'; import { terms, words } from '../web/terms.js';
const stems = new Map(), stem = w => { let t = stems.get(w); if (t === undefined) { if (stems.size > 3e5) stems.clear(); stems.set(w, t = terms(w)[0] || ''); } return t; };
export function everyWord(text, opening) { const had = new Set(terms(opening)), n = new Map(); for (const w of words(text)) { if (w.length > 40) continue; const t = stem(w); if (!t || had.has(t)) continue; const x = n.get(t); if (x) x[1]++; else n.set(t, [w, 1]); } const l = [...n.values()].sort((a, b) => b[1] - a[1]), k = l.findIndex(x => x[1] < 2), say = l => l.map(x => x[0]).join(' '); return k < 0 ? say(l) + '|' : say(l.slice(0, k)) + '|' + say(l.slice(k)); }
if (process.argv[1]?.endsWith('all.mjs')) {
  const n = { lines: 0, pages: 0, words: 0 }; let out = []; const send = async () => { const l = out.join('\n') + '\n'; out = []; if (!process.stdout.write(l)) await new Promise(r => process.stdout.once('drain', r)); };
  for await (const line of readline.createInterface({ input: process.stdin, crlfDelay: Infinity })) {
    if (!line) continue; n.lines++; let d; try { d = JSON.parse(line); } catch { n.broken = (n.broken || 0) + 1; continue; } if (d.index && !d.title) continue; d = d._source || d.source || d;
    const r = record(d); if (typeof r === 'string') { n[r] = (n[r] || 0) + 1; continue; } r[MORE] = everyWord((d.text || '').slice(0, 200000), r[T] + ' ' + r[B]); n.pages++; n.words += r[MORE].split(/[ |]/).length; out.push(JSON.stringify(r)); if (out.length === 200) await send();
  }
  if (out.length) await send(); n.seconds = Math.round(process.uptime()); console.error(JSON.stringify(n));
}
