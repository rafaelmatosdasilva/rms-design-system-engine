// A score that rises because less was checked says so: what each run read, what it left out and why, and only what both
// read compared. A component taken out of the system on purpose is not one left out.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { readRecord, compareReads, inBoth, sinceResult, readLine, lessLines, removedLines, asideLine, infoWords, wholeOf, writeWhole } from '../lib/read-from.mjs';
import { criteriaRead, pageName, a11ySummaryLines } from '../lib/a11y-check.mjs';
import { a11yView } from '../lib/control-center-data.mjs';
import { notReadNow } from '../lib/run-diff.mjs';
import { tempDir } from './helpers.mjs';

const ALL = ['acmeButton', 'acmeCard', 'acmeMenu'];
const rec = (o = {}) => readRecord({ read: { components: ALL, states: ['at rest', 'hovered'], themes: ['Light', 'Dark'], pages: ['the components, drawn from their code'], criteria: ['1.4.3', '4.1.2'], ...o.read },
  has: { components: ALL, states: ['at rest', 'hovered'], themes: ['Light', 'Dark'], criteria: ['1.4.3', '4.1.2'], ...o.has }, why: o.why, scope: o.scope, stopped: o.stopped });
const bad = (component, over = {}) => ({ issue: 'contrast', severity: 'blocker', component, theme: 'Light', wcag: '1.4.3', ...over });
const was = { checkedAt: '2026-12-28T10:00:00.000Z', readFrom: rec(), issues: [bad('acmeButton'), bad('acmeMenu'), bad('acmeCard', { theme: 'Dark' })] };

test('a run says what it was read from, each thing counted once', () => {
  assert.equal(readLine(rec()), 'Read from 3 components, 2 states, 2 themes, 1 page and 2 criteria.');
  assert.equal(readLine(readRecord({ read: { components: ['a', 'a'] } })), 'Read from 1 component.');
  assert.equal(readLine(null), null);
});

test('a run that read less names what was left out and why, and compares only what both read', () => {
  const now = { checkedAt: '2027-01-01T10:00:00.000Z', readFrom: rec({ read: { components: ['acmeButton', 'acmeCard'], themes: ['Light'] }, why: { components: { acmeMenu: 'it did not show' }, themes: { Dark: 'the page could not be read in it' } } }), issues: [bad('acmeButton')] };
  const since = sinceResult(was, now);
  assert.equal(since.less, true);
  assert.deepEqual(since.blockers, { before: 1, now: 1 }, 'three blockers fell to one, and not one was fixed');
  assert.deepEqual(lessLines(since), ['It read less than the run of 28 Dec.', 'Left out: acmeMenu, because it did not show.', 'Left out: Dark, because the page could not be read in it.', 'On what both read: 1 blocker now, 1 then.']);
  assert.deepEqual(a11ySummaryLines({ ...now, since, verdict: { line: '1 blocker' } }).slice(0, 2), ['**Accessibility.** 1 blocker. Read from 2 components, 2 states, 1 theme, 1 page and 2 criteria.', '- It read less than the run of 28 Dec.']);
});

test('a component taken out of the system is said apart, never as left out; with no whole list, it is left out', () => {
  const gone = readRecord({ read: { components: ['acmeButton', 'acmeCard'] }, has: { components: ['acmeButton', 'acmeCard'] } });
  const c = compareReads(rec(), { ...rec(), components: gone.components, has: { ...rec().has, components: gone.has.components } });
  assert.equal(c.less, false);
  assert.deepEqual(c.removed, [{ dim: 'components', names: ['acmeMenu'] }]);
  assert.deepEqual(removedLines(c), ['No longer in the system, so not left out: acmeMenu.']);
  assert.deepEqual(compareReads({ components: ['acmeMenu'] }, { components: [], has: { components: ['AcmeMenu'] } }).removed, [], 'the code still has it, under its own way of writing it');
  const { components, ...has } = rec().has;
  const unknown = compareReads(rec(), { ...rec(), components: ['acmeButton', 'acmeCard'], has });
  assert.equal(unknown.less, true, 'a list that could not be read whole never says a component was removed');
  assert.deepEqual(unknown.removed, []);
});

test('reading more is no warning, and a run with no record is said not to compare', () => {
  assert.deepEqual(lessLines(sinceResult({ ...was, readFrom: rec({ read: { components: ['acmeButton'] } }) }, was)), []);
  const since = sinceResult({ checkedAt: '2026-12-20T10:00:00.000Z', issues: [] }, was);
  assert.equal(since.known, false);
  assert.equal(since.blockers, undefined);
  assert.deepEqual(lessLines(since), ['It cannot be compared with the run of 20 Dec, which did not keep what it was read from.']);
});

test('a finding with no component is in neither count where a component was missed', () => {
  const less = rec({ read: { components: ['acmeButton'] } });
  assert.equal(inBoth(rec(), less)({ issue: 'page' }), false);
  assert.equal(inBoth(rec(), rec())({ issue: 'page' }), true);
  assert.equal(inBoth(rec(), less)(bad('acmeMenu')), false);
  assert.equal(inBoth(rec(), less)(bad('acmeButton')), true);
});

test('the Info panel of the control center: what it was read from, what was left out and why, and a later run set aside', () => {
  const now = { readFrom: rec({ read: { components: ['acmeButton'] }, stopped: null }), issues: [] };
  const w = infoWords({ at: '2027-01-01T10:00:00.000Z', did: 'tried', readFrom: now.readFrom, since: sinceResult(was, { ...now, checkedAt: 'x' }), aside: { checkedAt: '2027-01-01T10:00:00.000Z', readFrom: rec({ stopped: 'the browser closed' }) } });
  assert.equal(w.line, 'On 1 Jan it tried 1 component in 2 themes, against 2 WCAG criteria.');
  assert.equal(w.less, 'It read less than the run of 28 Dec. Left out: 2 components (acmeCard and acmeMenu), because nothing this run opened shows them. On what both read: 0 blockers now, 1 then. The run of 1 Jan stopped halfway, so it is not counted here.');
  assert.equal(infoWords({ readFrom: rec({ stopped: 'the browser closed' }) }).less, 'It stopped halfway, because the browser closed.', 'the first result there is, kept though it was not whole');
  const part = infoWords({ at: '2027-01-01', deeper: [...ALL, 'acmeTag'], readFrom: rec({ read: { components: ['acmeCard'] }, stopped: 'the check ran out of time', why: { components: { acmeButton: "not finished in this run's time: the next run goes on from here", acmeMenu: 'the control center it opened did not show it', acmeTag: 'the control center it opened did not show it' } } }) });
  assert.equal(part.line, 'The deeper check (keyboard, focus and zoom), on 1 Jan, reached 1 of them.');
  assert.equal(part.less, 'Still to check: 1 component, because the check ran out of time. Still to check: 2 components, because the control center it opened did not show them.');
  assert.equal(infoWords({ deeper: ALL, readFrom: rec() }).line, 'The deeper check (keyboard, focus and zoom) reached all of them.');
  assert.equal(infoWords({}), null, 'nothing known, nothing said');
  assert.ok(!JSON.stringify(w).includes(';'));
  assert.equal(asideLine({ checkedAt: '2027-01-01', readFrom: rec({ scope: ['acmeCard'] }) }), 'The run of 1 Jan was for acmeCard only, so it is not counted here.');
});

test('a run of some components, or one stopped halfway, never shows the rest as clean', () => {
  const view = (readFrom) => a11yView({ name: 'acmeMenu', result: { checkedAt: 'x', readFrom, issues: [] } }).checked;
  assert.equal(view(rec({ read: { components: ['acmeCard'] }, scope: ['acmeCard'] })).notRead, true);
  assert.equal(view(rec({ read: { components: ['acmeCard'] }, stopped: 'the browser closed' })).why, 'the last run stopped halfway');
  assert.equal(view(rec({ read: { components: ['acmeCard'] }, why: { components: { acmeMenu: 'not there yet' } } })).why, 'not there yet', 'a run that ended, and did not have it to try');
  assert.equal(view(rec()).notRead, undefined);
  assert.deepEqual([wholeOf(rec()), wholeOf(rec({ stopped: 'x' })), wholeOf(rec({ scope: ['a'] })), wholeOf(undefined)], [2, 1, 0, 2]);
});

test('a criterion with its own check is read only where that check ran; a page keeps its name on another port', () => {
  assert.ok(!criteriaRead({ ran: [] }).read.includes('1.4.10') && criteriaRead({ ran: [] }).has.includes('1.4.10'));
  assert.ok(criteriaRead({ ran: ['reflow'] }).read.includes('1.4.10'));
  assert.equal(pageName('http://127.0.0.1:5173/cart'), pageName('http://localhost:6006/cart'));
});

test('a finding where this run did not look is kept for the next one, never said to be gone', () => {
  const prev = ['Token values :: acmeCard: gap 8, Figma 12', 'Component code :: acmeMenu: no radius', 'Accessibility :: name acmeMenu', 'Accessibility :: contrast acmeCard'];
  const s = notReadNow(prev, [], ALL, { notRun: ['Token values  (Figma)'], a11y: ['acmeMenu'] });
  assert.deepEqual(s.held, [prev[0], prev[2]]);
  assert.deepEqual(s.rest, [prev[1], prev[3]]);
  const two = ['Accessibility :: rolecontract acmeMenu (acmeButton): no state', 'Accessibility :: contrast h1 (Dark) 3:1', 'Accessibility :: • Blocker: 2 texts are hard to read', 'Accessibility :: contrast h1 (Light) 3:1'];
  assert.deepEqual(notReadNow(two, [], ALL, { a11y: ['acmeMenu', 'Dark'] }).held, two.slice(0, 3), 'a line that names two parts, a theme left out, and the count that fell with them');
  assert.equal(notReadNow(prev, [], ALL, { a11y: null }).held.length, 2, 'no accessibility run: none of its findings is gone');
  assert.equal(notReadNow(prev, ['Accessibility :: name acmeMenu'], ALL, { a11y: null }).held.length, 1, 'one found again is not held');
});

test('a file is put in place whole, and nothing is left beside it', () => {
  const dir = tempDir('acme-read-from-'), f = join(dir, 'kept', 'h.json');
  writeWhole(f, '1'); writeWhole(f, '2');
  assert.equal(readFileSync(f, 'utf8'), '2');
  assert.deepEqual(readdirSync(join(dir, 'kept')), ['h.json']);
});
