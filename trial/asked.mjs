#!/usr/bin/env node
// Questions that people typed into Google, each with the Wikipedia page that answers it: Google's Natural Questions, https://ai.google.com/research/NaturalQuestions, CC BY-SA 3.0.
// Usage: node trial/asked.mjs <out.json> <nq-dev-….jsonl.gz> …   A question is kept when at least two of the five people who looked found the answer on the page.
import fs from 'node:fs'; import { pathToFileURL } from 'node:url'; import { lines } from '../src/top.mjs';
/** One line of their files: { q, t: title, a: [short answers] }, or null when the page has no answer. */
export function question(d) {
  if (d.annotations.filter(a => a.long_answer.candidate_index >= 0).length < 2) return null;
  const a = new Set(); for (const x of d.annotations) for (const s of x.short_answers || []) { const t = d.document_tokens.slice(s.start_token, s.end_token).filter(k => !k.html_token).map(k => k.token).join(' ').replace(/ ([,.;:)'’])/g, '$1').replace(/\( /g, '(').trim(); if (t) a.add(t); }
  return { q: d.question_text, t: d.document_title, a: [...a] };
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) { const [out, ...files] = process.argv.slice(2), l = []; let all = 0; for await (const x of lines(files)) { all++; const q = question(JSON.parse(x)); if (q) l.push(q); } fs.writeFileSync(out, JSON.stringify(l)); console.log(`${l.length} of ${all} questions have their answer on the page, ${l.filter(q => q.a.length).length} a short one`); console.log(l.slice(0, 5).map(q => JSON.stringify(q)).join('\n')); }
