#!/usr/bin/env node
// Keeps what was published before for a while. Each publication takes the place of everything that was there, but now.json stays on GitHub's servers for up to ten minutes, and a page that is open goes on with the one it has read. Both name folders that would be gone: on 2026-12-24 the changed pages were missing from every search for some minutes after each publication.
// Usage: node src/keep.mjs <folder to publish> <address of what is published now, without a slash at the end>   Large indexes come from the releases (GITHUB_REPOSITORY).
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process'; import { pathToFileURL } from 'node:url';
export const LONG = 30 * 60e3, ROOM = 950e6, LIST = 's/files.json';
const all = (dir, at = '') => fs.readdirSync(path.join(dir, at), { withFileTypes: true }).flatMap(f => (f.isDirectory() ? all(dir, at + f.name + '/') : [[at + f.name, fs.statSync(path.join(dir, at + f.name)).size]])), two = p => p.split('/').slice(0, 2).join('/') + '/', sum = l => l.reduce((s, [, n]) => s + n, 0);
/** The folders that one now.json names. */
export const named = now => [now.reader && two(now.reader), now.large?.path, now.small?.path].filter(Boolean);
/** Puts the folders of the publication before into `out`, and those of earlier ones that were replaced less than LONG ago, and writes down which files there are. `get(path)` gives a file that is published now, or null. `large(path)` puts a large index into `out`.
 *  What cannot be fetched is left out: a publication never fails for the one before it. */
export async function keep({ out, get, large, time = Date.now(), room = ROOM, say = console.log }) {
  const now = JSON.parse(fs.readFileSync(path.join(out, 'now.json'))), json = async p => { const b = await get(p).catch(() => null); return b && JSON.parse(Buffer.from(b)); }, old = await json('now.json'), list = await json(LIST), files = new Map(list?.files || []), mine = new Set(named(now)), was = [];
  const want = old ? [...named(old).map(p => [p, time]), ...(list?.was || []).filter(([p, until]) => time - until < LONG && !named(old).includes(p))] : [], fresh = all(out).filter(([f]) => !f.startsWith('s/') && f !== 'now.json'); let size = sum(all(out));
  for (const [p, until] of want) {
    if (mine.has(p)) continue; const dir = path.join(out, p), own = [...files].filter(([f]) => f.startsWith(p));
    try {
      if (!/^[bfr]\/[0-9A-Za-z]+\/$/.test(p)) throw new Error('not a folder of an index'); if (!own.length) throw new Error('nobody wrote down its files'); if (size + sum(own) > room) throw new Error('no room for it');
      if (p.startsWith('b/')) { await large(p); for (const [f, n] of own) if (fs.statSync(path.join(out, f)).size !== n) throw new Error(`${f} is not what was published`); }
      else { const left = [...own]; await Promise.all(Array.from({ length: 8 }, async () => { for (let x; (x = left.pop());) { const b = await get(x[0]); if (b?.byteLength !== x[1]) throw new Error(`${x[0]}: ${b?.byteLength ?? 'no'} bytes instead of ${x[1]}`); fs.mkdirSync(path.dirname(path.join(out, x[0])), { recursive: true }); fs.writeFileSync(path.join(out, x[0]), Buffer.from(b)); } })); }
      was.push([p, until]); fresh.push(...own); size += sum(own); say(`${p} stays, ${own.length} files, ${(sum(own) / 1e6).toFixed(1)} MB`);
    } catch (e) { fs.rmSync(dir, { recursive: true, force: true }); say(`::warning::${p} does not stay: ${e.message}`); }
  }
  fs.mkdirSync(path.join(out, 's'), { recursive: true }); fs.writeFileSync(path.join(out, LIST), JSON.stringify({ files: fresh, was })); return was;
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const [out, site] = process.argv.slice(2), { GITHUB_REPOSITORY: repo, GITHUB_RUN_ID: run = '0' } = process.env;
  const get = async p => { for (let k = 1; ; k++) { const r = await fetch(`${site}/${p}?keep=${run}-${k}`, { signal: AbortSignal.timeout(60e3) }).catch(e => ({ status: e.message })); if (r.status === 200) return new Uint8Array(await r.arrayBuffer()); if (r.status === 404 || k === 3) return null; await new Promise(x => setTimeout(x, k * 3000)); } };
  const large = async p => { const name = p.split('/')[1], tmp = fs.mkdtempSync('large-'); try { execFileSync('gh', ['release', 'download', 'base-' + name, '--repo', repo, '--dir', tmp, '--pattern', 'index.tar'], { stdio: 'inherit' }); execFileSync('tar', ['-xf', path.join(tmp, 'index.tar'), '-C', path.join(out, 'b')], { stdio: 'inherit' }); } finally { fs.rmSync(tmp, { recursive: true, force: true }); } };
  await keep({ out, get, large });
}
