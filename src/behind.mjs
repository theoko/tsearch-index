// Is what was just published still more than an hour behind Wikipedia, and did this run bring it nearer? Then the next run starts at once and does not wait for the clock.
// Without the second question a run that gets nowhere would start itself for ever.
const { SITE, BEFORE, GITHUB_RUN_ID: run = '0' } = process.env, { at } = await (await fetch(`${SITE}/now.json?after=${run}`)).json(), late = Date.now() - Date.parse(at), nearer = !BEFORE || Date.parse(at) > Date.parse(BEFORE);
console.log(`as of ${at}, before ${BEFORE || 'nothing'}`); process.exit(late > 75 * 60e3 && nearer ? 0 : 1);
