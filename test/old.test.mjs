import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawnSync } from 'node:child_process';
import { old, reads } from '../src/old.mjs';
const now = { pages: 5, large: { path: 'b/202701010300/', head: { made: '2027-01-01T03:00Z' } }, fresh: { path: 'https://a.example/d/7/' }, rest: { path: 'https://index.example/b/202701010500/' } };
const there = '                           PRE 202612010100/\n                           PRE 202612080100/\n                           PRE 202612250100/\n                           PRE 202701010500/\n', releases = 'base-202612010100\nbase-202701010300\nrest-202612080100\nrest-202612250100\nrest-202701010500\n';
test('an index that nobody reads any more may go', () => { assert.deepEqual(reads(now), ['202701010300', '202701010500']); assert.deepEqual(old(' 202612010100  202612080100 202612010100', now, there, releases), ['202612010100', '202612080100']); });
test('what the site reads, the newest one, what is not there and what is no name stop the whole list', () => {
  const no = (names, why, n = now, r = releases, t = there) => assert.throws(() => old(names, n, t, r), why);
  no('202612010100 202701010500', /the site reads 202701010500 now/); no('202612250100', /is the newest one/, { large: { path: 'b/202701010300/' } }, 'base-202701010300\nrest-202612250100');
  no('202612020100', /is not there/); no('', /no index is named/); for (const x of ['b/202612010100', '2026*', '202612010100/', '..', '20261201010']) no(x, /is not the name of an index/);
  no('202612010100', /not known/, { pages: 5 }); no('202612010100', /not known/, now, 'base-202701010300'); no('202612010100', /is not there/, now, releases, '');
});
test('as a program it prints the names, or nothing but the reason', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'old-')), put = (n, s) => { fs.writeFileSync(path.join(dir, n), s); return path.join(dir, n); }, files = [put('now', JSON.stringify(now)), put('there', there), put('releases', releases)];
  const run = names => spawnSync(process.execPath, [new URL('../src/old.mjs', import.meta.url).pathname, names, ...files], { encoding: 'utf8' }), a = run('202612010100 202612080100'), b = run('202612010100 202701010500');
  assert.equal(a.status, 0); assert.equal(a.stdout, '202612010100\n202612080100\n'); assert.equal(b.status, 1); assert.equal(b.stdout, ''); assert.match(b.stderr, /Nothing was removed: the site reads/); fs.rmSync(dir, { recursive: true });
});
