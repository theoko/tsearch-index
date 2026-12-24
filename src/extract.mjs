#!/usr/bin/env node
// Lines of one of Wikimedia's weekly files on the way in, one record for each article on the way out.
// Usage: curl … | lbzip2 -dc | node src/extract.mjs > part.ndjson
import readline from 'node:readline'; import { record } from './record.mjs';
const n = { lines: 0, pages: 0 }; let out = []; const send = async () => { const l = out.join('\n') + '\n'; out = []; if (!process.stdout.write(l)) await new Promise(r => process.stdout.once('drain', r)); };
for await (const line of readline.createInterface({ input: process.stdin, crlfDelay: Infinity })) {
  if (!line) continue; n.lines++; let d; try { d = JSON.parse(line); } catch { n.broken = (n.broken || 0) + 1; continue; } if (d.index && !d.title) continue;
  const r = record(d._source || d.source || d); if (typeof r === 'string') { n[r] = (n[r] || 0) + 1; continue; } n.pages++; out.push(JSON.stringify(r)); if (out.length === 500) await send();
}
if (out.length) await send(); n.seconds = Math.round(process.uptime()); console.error(JSON.stringify(n));
