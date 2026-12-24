// When does the next run start? At once while what was just published is still more than an hour behind Wikipedia and this run brought it nearer: noticed later edits, or left fewer pages unread. Otherwise three quarters of an hour after the edits that are in now.
// Without the second question a run that gets nowhere would start itself again and again without a rest.
export const goOn = (now, before, time = Date.now()) => time - Date.parse(now.at) > 75 * 60e3 && (!before || (now.seen || now.at) > (before.seen || before.at) || now.waiting < before.waiting);
/** How many minutes to wait. A run that failed or got nowhere is tried again after a quarter of an hour. */
export const rest = (now, before, time = Date.now()) => (now && goOn(now, before, time) ? 0 : Math.min(45, Math.max(15, Math.ceil(45 - (now ? time - Date.parse(now.at) : Infinity) / 60e3))));
if (process.env.SITE) {
  const { SITE, BEFORE, GITHUB_RUN_ID: run = '0' } = process.env, now = await fetch(`${SITE}/now.json?after=${run}`).then(r => r.json()).catch(() => null), say = x => (x ? `as of ${x.at}, noticed up to ${x.seen}, ${x.waiting} pages unread` : 'nothing'), before = BEFORE ? JSON.parse(BEFORE) : null, m = rest(now, before);
  console.error(`now: ${say(now)}; before: ${say(before)}; the next run starts in ${m} minutes`); console.log(m);
}
