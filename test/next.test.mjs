// The rest between two hourly runs. GitHub's timer holds it, and no machine is awake meanwhile.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawnSync } from 'node:child_process';
import { step, TIMERS } from '../src/next.mjs';
/** The whole rest as GitHub would do it. `timers` says whether the environments have their timer; a job starts 20 seconds late. `works` says how many minutes another run still works when the rest is over. */
async function row(minutes, timers = true, works = 0) {
  let now = 1.8e9, awake = 0, held = null; const until = now + minutes * 60, seen = [], calls = { time: () => now, sleep: async s => { assert.ok(s >= 0); now += s; awake += s; }, start: async (file, inputs) => { seen.push([file, inputs]); }, busy: () => now < until + works * 60 };
  for (;;) { await step(until, held, calls); const [file, inputs] = seen.at(-1); if (file === 'hour.yml') return { late: now - until, awake, hops: seen.length }; assert.equal(file, 'next.yml'); assert.ok(TIMERS.includes(inputs.timer)); assert.equal(inputs.until, until); held = inputs; now += 20 + (timers ? inputs.timer * 60 : 0); assert.ok(seen.length < 20); }
}
test('every rest between 0 and 45 minutes ends on time, with a machine awake for less than five of them', async () => {
  for (let m = 0; m <= 45; m++) { const r = await row(m); assert.ok(r.late >= 0 && r.late <= 60, `${m}: ${r.late}`); assert.ok(r.awake < 300, `${m}: ${r.awake}`); assert.ok(r.hops <= 6, `${m}: ${r.hops}`); }
  assert.deepEqual(await row(0), { late: 0, awake: 0, hops: 1 }); assert.equal((await row(15)).awake, 0); assert.equal((await row(40)).awake, 0);
});
test('without the timers the machine sleeps instead, so that runs never follow each other without a rest', async t => {
  const said = []; t.mock.method(console, 'log', s => said.push(s)); for (const m of [5, 15, 33, 40, 45]) assert.deepEqual(await row(m, false), { late: 0, awake: m * 60 - 20, hops: 2 }); assert.equal(said.length, 5); assert.ok(said.every(s => /^::warning::/.test(s)));
});
test('a rest that ends while another run works starts nothing behind it, and goes on when that run ended without a new rest', async () => {
  const r = await row(40, true, 4); assert.ok(r.late >= 240 && r.late < 360, String(r.late)); assert.equal(r.hops, 2); assert.ok((await row(40, true, 1e4)).late <= 1900);
  let asked = 0; await step(0, null, { time: () => 0, sleep: async () => {}, start: async () => {}, busy: () => { asked++; return true; } }); assert.equal(asked, 0, 'a run that starts the next one at once is itself still at work');
});
test('the hourly run leaves the rest to next.yml, which knows the same timers', () => {
  const read = f => fs.readFileSync(new URL('../.github/workflows/' + f, import.meta.url), 'utf8'), hour = read('hour.yml'), next = hour.slice(hour.indexOf('\n  next:')), hold = read('next.yml');
  assert.match(next, /run: M=\$\(node src\/behind\.mjs\) && node src\/next\.mjs "\$M"\n/); assert.doesNotMatch(next, /\bsleep\b/); assert.match(hold, /name: wait-\$\{\{ inputs\.timer \}\}\n      deployment: false/); assert.match(hold, /cancel-in-progress: true/); assert.match(hold, /actions: write/); assert.match(hold, /run: node src\/next\.mjs\n/);
  assert.deepEqual(JSON.parse(hold.match(/options: (\[.*\])/)[1]).map(Number).sort((a, b) => b - a), TIMERS);
});
test('the command asks for a timer, starts the run at once when there is nothing to wait for, and says when it was called wrongly', () => {
  /** The command itself, with a `gh` that writes down how it was called. */
  const command = (args, env = {}) => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'next-')), log = path.join(dir, 'log'); fs.writeFileSync(path.join(dir, 'gh'), `#!/bin/sh\ntest "$1" = api && { echo 0; exit; }\necho "$@" >> ${log}\n`, { mode: 0o755 }); const r = spawnSync(process.execPath, ['src/next.mjs', ...args], { encoding: 'utf8', timeout: 8000, env: { PATH: `${dir}:${process.env.PATH}`, GITHUB_REPOSITORY: 'a/b', GITHUB_REF_NAME: 'main', ...env } }), said = fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : ''; fs.rmSync(dir, { recursive: true }); return { ok: r.status === 0, said }; }, now = Math.floor(Date.now() / 1000), run = 'workflow run hour.yml --repo a/b --ref main\n';
  const a = command(['43']); assert.ok(a.ok); assert.match(a.said, /^workflow run next\.yml --repo a\/b --ref main -f from=\d{10} -f until=\d{10} -f timer=40\n$/); assert.deepEqual(command(['0']), { ok: true, said: run });
  assert.deepEqual(command([], { FROM: String(now - 905), UNTIL: String(now - 5), TIMER: '15' }), { ok: true, said: run }); assert.deepEqual(command(['']), { ok: false, said: '' }); assert.deepEqual(command([], { TIMER: '15' }), { ok: false, said: '' });
});
