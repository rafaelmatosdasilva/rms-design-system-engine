// repeats.mjs - what keeps coming back, ranked, and whether the guard put on it holds.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { returning, guardProof, repeatLines, sightings } from '../lib/repeats.mjs';

const NOW = '2026-12-01T00:00:00Z';
const on = (d, where = null) => ({ at: `2026-${d}T00:00:00Z`, ...(where ? { where } : {}) });
const view = { lessons: [
  // Twice in the window before, three times in it: rising, and its guard was written in the middle of the run.
  { id: 'L-1', what: 'A chip used as a button', evidence: [on('10-10'), on('11-20', 'Orders'), on('11-25', 'Billing')],
    back: [{ ...on('11-28', 'Search'), how: 'the edit check found it again' }], became: { form: 'check', place: 'contract.authored.json', at: '2026-11-22T00:00:00Z' } },
  // Three times before the window, twice in it: falling.
  { id: 'L-2', what: 'A hard-coded grey', evidence: [on('10-05'), on('10-09'), on('10-20')], back: [on('11-02'), on('11-03')],
    became: { form: 'agent', place: 'AGENTS.md', at: '2026-10-25T00:00:00Z' } },
  // First seen inside the window: new, never "up".
  { id: 'L-3', what: 'A spacing off the scale', evidence: [on('11-26'), on('11-27')], back: [], became: null },
  // Its fault stopped the day its guard was written.
  { id: 'L-4', what: 'A guard that held', evidence: [on('09-01'), on('09-02')], back: [], became: { form: 'check', place: 'x', at: '2026-09-10T00:00:00Z' } },
  // Seen once in the window: not something that keeps coming back.
  { id: 'L-5', what: 'Seen once', evidence: [on('11-15')], back: [], became: null },
] };

test('what keeps coming back, ranked, with the window before it for a trend', () => {
  const rows = returning(view, { now: NOW });
  assert.deepEqual(rows.map((r) => [r.id, r.times, r.before, r.trend]), [
    ['L-1', 3, 1, 'up'], ['L-2', 2, 3, 'down'], ['L-3', 2, 0, 'new'],
  ], 'most first, and one seen once in the window is not coming back');
  assert.equal(rows[0].last, '2026-11-28');
  assert.deepEqual(rows[0].places, ['Orders', 'Billing', 'Search']);
  // A fault whose first sighting is inside the window has nothing to compare with: it never reads as a rise.
  assert.equal(rows.find((r) => r.id === 'L-3').trend, 'new');
  // A shorter window asks the same question of a shorter span, and the window before it moves with it: in the last
  // seven days L-2's sightings are all older, and L-1 is held against the seven days before, not the thirty.
  assert.deepEqual(returning(view, { now: NOW, days: 7 }).map((r) => [r.id, r.times, r.before, r.trend]),
    [['L-1', 2, 1, 'up'], ['L-3', 2, 0, 'new']]);
  // A sighting with no date cannot be put in a window and is left out rather than counted as today.
  assert.deepEqual(sightings({ evidence: [{ where: 'nowhere' }, on('11-01')], back: [] }).map((s) => s.at), ['2026-11-01T00:00:00Z']);
});

test('a guard that never stopped its fault is told apart from one that did', () => {
  const rows = guardProof(view, { now: NOW });
  assert.deepEqual(rows.map((r) => [r.id, r.before, r.after, r.holds]), [
    ['L-1', 2, 2, false], ['L-2', 3, 2, false], ['L-4', 2, 0, true],
  ], 'the ones that did not hold first, and a lesson nobody guarded is not counted at all');
  assert.equal(rows[0].last, '2026-11-28');
  assert.equal(rows.find((r) => r.id === 'L-4').last, null);
});

test('the run says it once: what returns, and which guard let it through', () => {
  const lines = repeatLines(view, { now: NOW }).join('\n');
  assert.match(lines, /KEEPS COMING BACK {2}3 in the last 30 days/);
  assert.match(lines, /A chip used as a button — 3×, last 2026-11-28 \(more than the month before: 1\)/);
  assert.match(lines, /A spacing off the scale — 2×, last 2026-11-27 \(first seen this month\)$/m, 'nothing to compare, so no count after it');
  assert.match(lines, /A GUARD THAT DID NOT HOLD {2}2/);
  assert.match(lines, /A hard-coded grey — 3× before the guard of 2026-10-25, 2× since, last 2026-11-03/);
  // Nothing coming back and every guard holding: the run says nothing at all.
  assert.deepEqual(repeatLines({ lessons: [view.lessons[3]] }, { now: NOW }), []);
  assert.deepEqual(repeatLines({}, { now: NOW }), []);
});
