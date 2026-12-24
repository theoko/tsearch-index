#!/usr/bin/env node
// Works on the files in Cloudflare R2 with the AWS command line, which the machines of GitHub have.
// The secret R2 holds three lines in any order, as Cloudflare shows them when the key is made: the Access Key ID, the Secret Access Key and the address of the account.
// Usage: R2=… node src/r2.mjs <what "aws s3" takes, with r2: for the bucket>, as in: cp out/b r2:b --recursive
import { spawnSync } from 'node:child_process'; import { pathToFileURL } from 'node:url';
export const BUCKET = 'tsearch-index';
/** The three values by what they look like, so that their order does not matter. What is missing is named, and nothing of what is there. */
export function keys(text) {
  const l = String(text || '').split(/\s+/), one = x => l.map(s => s.match(x)?.[0]).find(Boolean), got = { 'the Access Key ID (32 signs)': one(/^[0-9a-f]{32}$/), 'the Secret Access Key (64 signs)': one(/^[0-9a-f]{64}$/), 'the address that ends in r2.cloudflarestorage.com': one(/^https:\/\/[0-9a-f]{32}(\.[a-z]+)?\.r2\.cloudflarestorage\.com/) }, none = Object.keys(got).filter(k => !got[k]);
  if (none.length) throw new Error(`the secret R2 lacks ${none.join(' and ')}`); const [id, secret, url] = Object.values(got); return { id, secret, url };
}
/** The command and its surroundings. R2 does not take the checksums that newer versions of the command line add on their own. */
export const command = (args, { id, secret, url }, env = {}) => ({ args: ['s3', ...args.map(a => a.replace(/^r2:\/?/, `s3://${BUCKET}/`)), '--endpoint-url', url], env: { ...env, R2: undefined, AWS_ACCESS_KEY_ID: id, AWS_SECRET_ACCESS_KEY: secret, AWS_DEFAULT_REGION: 'auto', AWS_REQUEST_CHECKSUM_CALCULATION: 'when_required', AWS_RESPONSE_CHECKSUM_VALIDATION: 'when_required', AWS_MAX_ATTEMPTS: '8', AWS_RETRY_MODE: 'standard' } });
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  let k; try { k = keys(process.env.R2); } catch (e) { console.error(`::error::${e.message}`); process.exit(1); }
  if (process.env.GITHUB_ACTIONS) for (const v of [...Object.values(k), new URL(k.url).host.split('.')[0]]) console.log(`::add-mask::${v}`);
  const { args, env } = command(process.argv.slice(2), k, process.env), r = spawnSync('aws', args, { env, stdio: 'inherit' }); if (r.error) console.error(`::error::${r.error.message}`); process.exit(r.status ?? 1);
}
