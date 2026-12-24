// Is what was just published still more than an hour behind Wikipedia, and did this run bring it nearer: noticed later edits, or left fewer pages unread? Then the next run starts at once and does not wait for the clock.
// Without the second question a run that gets nowhere would start itself for ever.
export const goOn = (now, before, time = Date.now()) => time - Date.parse(now.at) > 75 * 60e3 && (!before || (now.seen || now.at) > (before.seen || before.at) || now.waiting < before.waiting);
if (process.env.SITE) {
  const { SITE, BEFORE, GITHUB_RUN_ID: run = '0' } = process.env, now = await (await fetch(`${SITE}/now.json?after=${run}`)).json(), say = x => (x ? `as of ${x.at}, noticed up to ${x.seen}, ${x.waiting} pages unread` : 'nothing'), before = BEFORE ? JSON.parse(BEFORE) : null;
  console.log(`now: ${say(now)}; before: ${say(before)}`); process.exit(goOn(now, before) ? 0 : 1);
}
