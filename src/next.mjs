// Starts the next hourly run in so many minutes, without a machine that waits. GitHub holds a job back for as long as the wait timer of its environment says, and only then gives it a machine. The environments wait-5, wait-15 and wait-40 have a timer of so many minutes (Settings → Environments), and .github/workflows/next.yml uses one after the other.
// GitHub makes a missing environment by itself, but without a timer. Then the machine sleeps instead, so that the runs never follow each other without a rest.
// Usage: node src/next.mjs <minutes>   (in next.yml with FROM, UNTIL and TIMER)
import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const START = 'hour.yml', WAIT = 'next.yml'; export const TIMERS = [40, 15, 5];
/** One part of the wait: the longest timer that still fits, or the last minutes and then the run. `held` tells the timer that this job had, and since when.
 * While another run works, which somebody else started, it does not queue one more behind it: that run ends with a new wait, which takes the place of this one. Only when it ends without one does this one go on. */
export async function step(until, held, { time, sleep, start, busy }) {
  if (held && time() - held.from < held.timer * 60 - 90) { console.log(`::warning::The environment wait-${held.timer} has no wait timer of ${held.timer} minutes, so this machine sleeps instead.`); await sleep(until - time()); }
  const left = until - time(), timer = TIMERS.find(t => t * 60 <= left + 30); if (timer) return start(WAIT, { from: time(), until, timer }); if (left > 0) await sleep(left);
  if (held) for (let n = 0; n < 30 && busy(); n++) await sleep(60); return start(START);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { FROM, UNTIL, TIMER, GITHUB_REPOSITORY: repo, GITHUB_REF_NAME: ref } = process.env, m = process.argv[2], time = () => Math.round(Date.now() / 1000), sleep = s => new Promise(ok => setTimeout(ok, Math.max(0, s) * 1000));
  if (TIMER ? !(+FROM > 0 && +UNTIL > 0) : !/^\d+$/.test(m)) throw new Error('Say how many minutes, or FROM and UNTIL in seconds');
  const start = async (file, inputs = {}) => { const args = ['workflow', 'run', file, '--repo', repo, '--ref', ref, ...Object.entries(inputs).flatMap(([k, v]) => ['-f', `${k}=${v}`])]; console.log(args.join(' ')); for (let pause = 10; spawnSync('gh', args, { stdio: 'inherit' }).status !== 0; pause *= 2) { if (pause > 80) throw new Error(`${file} could not be started`); await sleep(pause); } };
  const busy = () => +spawnSync('gh', ['api', `repos/${repo}/actions/workflows/${START}/runs?per_page=20`, '--jq', '[.workflow_runs[]|select(.status!="completed")]|length'], { encoding: 'utf8' }).stdout > 0;
  await step(TIMER ? +UNTIL : time() + m * 60, TIMER && { from: +FROM, timer: +TIMER }, { time, sleep, start, busy });
}
