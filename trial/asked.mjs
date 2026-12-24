#!/usr/bin/env node
// Questions that people typed into Google, with their answers in English: MKQA by Apple, made from Google's Natural Questions, https://github.com/apple/ml-mkqa, CC BY-SA 3.0.
// Usage: node trial/asked.mjs <out.json> <mkqa.jsonl.gz>   Questions without a short answer are left out, and so are those for yes or no.
import fs from 'node:fs'; import { pathToFileURL } from 'node:url'; import { lines } from '../src/top.mjs';
const SHORT = new Set(['entity', 'date', 'number', 'number_with_unit', 'short_phrase']);
/** One line of the file: { q, kind, a: [the answer in all its spellings] }, or null. */
export function question(d) { const l = (d.answers?.en || []).filter(x => SHORT.has(x.type)); if (!l.length) return null; return { q: d.query, kind: l[0].type, a: [...new Set(l.flatMap(x => [x.text, ...(x.aliases || [])]).filter(Boolean))] }; }
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) { const [out, file] = process.argv.slice(2), l = [], n = {}; let all = 0; for await (const x of lines([file])) { all++; const q = question(JSON.parse(x)); if (q) { l.push(q); n[q.kind] = (n[q.kind] || 0) + 1; } } fs.writeFileSync(out, JSON.stringify(l)); console.log(`${l.length} of ${all} questions have a short answer`, JSON.stringify(n)); console.log(l.slice(0, 8).map(q => JSON.stringify(q)).join('\n')); }
