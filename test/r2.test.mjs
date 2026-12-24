import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawnSync } from 'node:child_process';
import { keys, command, BUCKET } from '../src/r2.mjs';
const id = '0a'.repeat(16), secret = '1b'.repeat(32), url = `https://${'2c'.repeat(16)}.r2.cloudflarestorage.com`;
test('the three values of the secret are known by what they look like, in any order', () => {
  for (const l of [[id, secret, url], [url, id, secret], [secret, url + '/tsearch-index', id]]) assert.deepEqual(keys(l.join('\n')), { id, secret, url });
  assert.deepEqual(keys(` ${id}\r\n\r\n${secret}  \r\n${url}/\r\n`), { id, secret, url });
});
test('what is missing in the secret is named, and nothing of what is there', () => {
  assert.throws(() => keys(''), /Access Key ID .* and the Secret Access Key .* and the address/); assert.throws(() => keys(`${id}\n${url}`), e => /lacks the Secret Access Key/.test(e.message) && !e.message.includes(id) && !e.message.includes('2c2c'));
});
test('the command names the bucket and the address, and the keys stand only in its surroundings', () => {
  const c = command(['cp', 'out/b', 'r2:b', '--recursive'], { id, secret, url }, { R2: 'x', HOME: '/h' }); assert.deepEqual(c.args, ['s3', 'cp', 'out/b', `s3://${BUCKET}/b`, '--recursive', '--endpoint-url', url]);
  assert.equal(c.env.R2, undefined); assert.equal(c.env.HOME, '/h'); assert.equal(c.env.AWS_SECRET_ACCESS_KEY, secret); assert.ok(!c.args.some(a => a.includes(id) || a.includes(secret)));
});
test('run as a program it gives the command line what it needs, and ends as that ends', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'r2-')), run = (R2, code = 0) => { fs.writeFileSync(path.join(dir, 'aws'), `#!/bin/sh\necho "$@ $AWS_ACCESS_KEY_ID [$R2]" > ${dir}/said\nexit ${code}\n`, { mode: 0o755 }); return spawnSync(process.execPath, [new URL('../src/r2.mjs', import.meta.url).pathname, 'ls', 'r2:'], { env: { PATH: `${dir}:${process.env.PATH}`, HOME: dir, R2 }, encoding: 'utf8' }); };
  const all = [id, secret, url].join('\n'), a = run(all); assert.equal(a.status, 0); assert.equal(fs.readFileSync(path.join(dir, 'said'), 'utf8').trim(), `s3 ls s3://${BUCKET}/ --endpoint-url ${url} ${id} []`); assert.ok(!(a.stdout + a.stderr).includes(secret)); assert.equal(run(all, 3).status, 3);
  const b = run('nothing'); assert.equal(b.status, 1); assert.match(b.stderr, /lacks the Access Key ID/); fs.rmSync(dir, { recursive: true });
});
