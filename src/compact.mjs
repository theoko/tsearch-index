#!/usr/bin/env node
// Once a week: puts what changed into the records of all pages, so that the next large index holds it and the small one begins empty again. Nothing is read from Wikipedia for this.
// Usage: node src/compact.mjs <en.gz> <el.gz> <state.gz> <out folder> <name of the new index>
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import { pathToFileURL } from 'node:url'; import { lines, writer } from './top.mjs'; import { ID } from './record.mjs';
export async function compact(files, state, out, name) {
  const n = {}; for (const w of ['en', 'el']) { const W = writer(path.join(out, w + '.gz')), left = new Map(Object.entries(state.got).filter(([k]) => k.startsWith(w)).map(([k, r]) => [+k.slice(3), r])), c = n[w] = { kept: 0, changed: 0, gone: 0, came: 0 }; for await (const l of lines([files[w]])) { const id = JSON.parse(l)[ID]; if (!left.has(id)) { c.kept++; await W.put(l); continue; } const r = left.get(id); left.delete(id); if (r) { c.changed++; await W.put(JSON.stringify(r)); } else c.gone++; } for (const r of left.values()) if (r) { c.came++; await W.put(JSON.stringify(r)); } await W.end(); }
  // The new index holds more than the files that the old one was made from. If those files are read once more, everything since then has to be noticed again. An English page that is gone now may be restored.
  return { n, state: { ...state, base: name, from: 0, got: {}, lost: [...new Set([...(state.lost || []), ...Object.entries(state.got).filter(([k, r]) => !r && k.startsWith('en')).map(([k]) => +k.slice(3))])] } };
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) { const [en, el, state, out, name] = process.argv.slice(2), r = await compact({ en, el }, JSON.parse(zlib.gunzipSync(fs.readFileSync(state))), out, name); fs.writeFileSync(path.join(out, 'state.gz'), zlib.gzipSync(JSON.stringify(r.state))); console.log(JSON.stringify(r.n)); }
