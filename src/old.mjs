#!/usr/bin/env node
// Which indexes in Cloudflare R2 may go, for .github/workflows/old.yml. The ones that the site reads now stay, and so does the newest release of each kind, even when somebody names them.
// Usage: node src/old.mjs "<names, with spaces>" <now.json of the site> <what "r2.mjs ls r2:b/" printed> <names of the releases, one in a line>      prints the names, one in a line, or says why not and ends with 1
import fs from 'node:fs'; import { pathToFileURL } from 'node:url';
/** The indexes that a now.json leads to, wherever in it they stand. */
export const reads = now => [...new Set([...JSON.stringify(now).matchAll(/(?<=\/|")b\/([^/"]+)/g)].map(m => m[1]))];
/** The names that may go. One name that may not stops all of them, because then the list was made for another day. */
export function old(names, now, there, releases) {
  const asked = [...new Set(names.split(/\s+/).filter(Boolean))], read = reads(now), has = [...there.matchAll(/(\d{12})\/\s*$/gm)].map(m => m[1]);
  const newest = ['base', 'rest'].map(k => releases.split(/\s+/).filter(r => r.startsWith(`${k}-`)).sort().at(-1)?.slice(5));
  if (!asked.length) throw new Error('no index is named'); if (!read.length || newest.some(x => !x)) throw new Error('it is not known which indexes are read now');
  for (const n of asked) {
    if (!/^\d{12}$/.test(n)) throw new Error(`"${n}" is not the name of an index`); if (read.includes(n)) throw new Error(`the site reads ${n} now`);
    if (newest.includes(n)) throw new Error(`${n} is the newest one`); if (!has.includes(n)) throw new Error(`${n} is not there`);
  }
  return asked;
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const [names, ...files] = process.argv.slice(2), [now, there, releases] = files.map(f => fs.readFileSync(f, 'utf8'));
  try { console.log(old(names, JSON.parse(now), there, releases).join('\n')); } catch (e) { console.error(`::error::Nothing was removed: ${e.message}`); process.exit(1); }
}
