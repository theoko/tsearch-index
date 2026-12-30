// When the hourly run starts the weekly one.
import test from 'node:test'; import assert from 'node:assert/strict'; import { due } from '../src/weekly.mjs';
const at = s => Date.parse(s + 'Z'), run = (created_at, conclusion = 'success', status = 'completed') => ({ created_at: created_at + 'Z', conclusion, status });
test('ten days after the day of the files it is time for newer ones, also when the schedule forgot it', () => { const l = [run('2026-12-27T11:06:40')]; assert.equal(due('20261220', l, at('2026-12-29T23:59:00')), false); assert.equal(due('20261220', l, at('2026-12-30T00:00:00')), true); assert.equal(due('20261220', [], at('2026-12-30T06:00:00')), true); });
test('one that runs or waits is not started twice', () => { for (const s of ['in_progress', 'queued', 'pending']) assert.equal(due('20261220', [run('2026-12-30T01:00:00', null, s), run('2026-12-20T01:00:00')], at('2026-12-31T06:00:00')), false, s); });
test('when there was nothing new it is tried again after half a day, and after a failure in three days', () => {
  const none = [run('2026-12-30T03:00:00'), run('2026-12-23T03:00:00', 'failure')], bad = [run('2026-12-30T03:00:00', 'failure'), run('2026-12-23T03:00:00')];
  assert.equal(due('20261220', none, at('2026-12-30T14:00:00')), false); assert.equal(due('20261220', none, at('2026-12-30T15:00:00')), true); assert.equal(due('20261220', bad, at('2026-12-31T15:00:00')), false); assert.equal(due('20261220', bad, at('2027-01-02T03:00:00')), true);
});
test('without a day nothing is started', () => { for (const d of [undefined, null, '', 'soon']) assert.equal(due(d, [], at('2026-12-30T06:00:00')), false); });
