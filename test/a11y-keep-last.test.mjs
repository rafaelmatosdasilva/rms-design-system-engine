// A browser accessibility check that could not run never throws away the last good result: the control center would say
// "the audit has not run in a browser yet" on every component (a11y-check.mjs → keepA11yResult, audit.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { keepA11yResult } from '../lib/a11y-check.mjs';
import { tempDir } from './helpers.mjs';

const last = { total: 172, ran: ['keyboard trap'], checkedAt: '2026-10-26T22:10:49.406Z', issues: [] };

test('a run that measured nothing, or wrote nothing, leaves the last result where it was', () => {
  const dir = tempDir('a11y-keep-');
  const run = join(dir, 'a11y.run.json'), kept = join(dir, 'a11y.json');
  writeFileSync(kept, JSON.stringify(last));
  writeFileSync(run, JSON.stringify({ total: 0, ran: [], checkedAt: '2026-10-27T19:13:00.000Z', issues: [] }));
  assert.deepEqual(keepA11yResult(run, kept), { replaced: false, keptFrom: last.checkedAt });
  assert.equal(JSON.parse(readFileSync(kept, 'utf8')).total, 172, 'the last good result, unchanged');
  assert.equal(existsSync(run), false, 'this run\'s empty result is not left behind');
  assert.deepEqual(keepA11yResult(run, kept), { replaced: false, keptFrom: last.checkedAt }, 'a check stopped before it wrote anything');
});

test('a run that measured something takes the last one\'s place', () => {
  const dir = tempDir('a11y-keep-');
  const run = join(dir, 'a11y.run.json'), kept = join(dir, 'a11y.json');
  writeFileSync(kept, JSON.stringify(last));
  writeFileSync(run, JSON.stringify({ total: 12, ran: [], checkedAt: '2026-10-27T20:00:00.000Z', issues: [] }));
  assert.deepEqual(keepA11yResult(run, kept), { replaced: true, keptFrom: null });
  assert.equal(JSON.parse(readFileSync(kept, 'utf8')).total, 12);
  assert.equal(existsSync(run), false);
  // No earlier result and nothing measured: nothing kept, nothing invented.
  const fresh = tempDir('a11y-keep-');
  assert.deepEqual(keepA11yResult(join(fresh, 'a11y.run.json'), join(fresh, 'a11y.json')), { replaced: false, keptFrom: null });
});

test('the audit never deletes the last result before the check runs, and reports only this run\'s', () => {
  const src = readFileSync(fileURLToPath(new URL('../lib/audit.mjs', import.meta.url)), 'utf8');
  assert.doesNotMatch(src, /unlinkSync\(A11Y_JSON\)/, 'the last result is never removed up front');
  assert.match(src, /'--json-out', A11Y_RUN/, 'the check writes beside it');
  assert.doesNotMatch(src, /readFileSync\(A11Y_JSON, 'utf8'\)/, 'this run\'s report reads this run\'s result (A11Y_NOW), never the kept one');
});

const readFrom = (components, over = {}) => ({ components, has: { components: ['acmeCard', 'acmeMenu'] }, ...over });
const keeping = (was, now) => {
  const dir = tempDir('a11y-keep-'), run = join(dir, 'a11y.run.json'), kept = join(dir, 'a11y.json');
  writeFileSync(kept, JSON.stringify({ ...last, ...was })); writeFileSync(run, JSON.stringify({ total: 40, ran: [], checkedAt: '2026-12-28T20:00:00.000Z', issues: [], ...now }));
  const r = keepA11yResult(run, kept);
  return { r, kept: JSON.parse(readFileSync(kept, 'utf8')), run: existsSync(run) ? JSON.parse(readFileSync(run, 'utf8')) : null };
};

test('a run that stopped halfway, or was for some components only, never takes a whole one\'s place', () => {
  const both = { readFrom: readFrom(['acmeCard', 'acmeMenu']) };
  const stopped = keeping(both, { readFrom: readFrom(['acmeCard'], { stopped: 'the browser closed' }) });
  assert.deepEqual(stopped.r, { replaced: false, keptFrom: last.checkedAt, aside: 'stopped' });
  assert.equal(stopped.kept.total, 172);
  assert.equal(stopped.run.since.less, true, 'its own report still says what it left out');
  assert.equal(keeping(both, { readFrom: readFrom(['acmeCard'], { scope: ['acmeCard'] }) }).r.aside, 'scoped');
  assert.equal(keeping({}, { readFrom: readFrom(['acmeCard'], { stopped: 'x' }) }).r.aside, 'stopped', 'nor one kept before this was recorded');
  assert.equal(keeping({ readFrom: readFrom(['acmeCard'], { stopped: 'x' }) }, both).r.replaced, true, 'a whole one takes the place of a stopped one');
});

test('a whole run keeps what it read less of than the one it replaces', () => {
  const k = keeping({ readFrom: readFrom(['acmeCard', 'acmeMenu']) }, { readFrom: readFrom(['acmeCard'], { why: { components: { acmeMenu: 'it did not show' } } }) });
  assert.equal(k.r.replaced, true);
  assert.deepEqual(k.kept.since.left, [{ dim: 'components', names: ['acmeMenu'], why: 'it did not show' }]);
  assert.equal(keeping({}, { readFrom: readFrom(['acmeCard']) }).kept.since.known, false, 'an older result: the comparison could not be made');
});
