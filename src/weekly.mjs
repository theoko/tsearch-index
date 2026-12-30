// Does the weekly index of all other pages have to be started? GitHub's own schedule forgets a run when it is busy, and one that comes once a week would then be a week late. So the hourly run looks after it.
/** `read`: the day of the files that the newest one was made of, as 20261220. `runs`: the newest runs, as GitHub lists them. Wikimedia makes the files on Sundays and needs some days for them, so there may be new ones ten days later. When there were none yet it is tried again after half a day, and after a failure in three days, because each run takes an hour. */
export function due(read, runs, time = Date.now()) {
  const H = 3600e3, day = Date.parse(String(read).replace(/^(\d{4})(\d\d)(\d\d)$/, '$1-$2-$3T00:00:00Z')); if (!(time - day >= 240 * H) || runs.some(r => r.status !== 'completed')) return false;
  const last = Math.max(0, ...runs.map(r => Date.parse(r.created_at))), failed = runs.some(r => Date.parse(r.created_at) === last && r.conclusion === 'failure'); return time - last >= (failed ? 72 : 12) * H;
}
if (process.env.RUNS) { const now = await fetch(`${process.env.SITE}/now.json?weekly=${process.env.GITHUB_RUN_ID || 0}`).then(r => r.json()).catch(() => null), go = !!now?.rest && due(now.rest.read, JSON.parse(process.env.RUNS)); console.error(`the files of ${now?.rest?.read} are in: ${go ? 'time to look for newer ones' : 'nothing to do yet'}`); console.log(go); }
