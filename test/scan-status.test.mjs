// When each source was last scanned and whether it changed since (scan-status.mjs): what the control center's cards say.
// Each source says it the surest way it has, and never by age when it has something better.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scanStatus, compareFingerprint, namesOfSnapshot, STALE_DAYS } from '../lib/scan-status.mjs';
import { REFRESH } from '../lib/capture-waits.mjs';

const NOW = '2026-12-22T10:00:00.000Z';
const at = (s) => scanStatus({ now: NOW, ...s });
const one = (s, id) => at(s).sources.find((x) => x.id === id);

test('Figma with a token: its own last edit against the scan, never the age', () => {
  const after = one({ figma: { scanned: '2026-12-10T00:00:00Z', modified: '2026-12-21T09:00:00Z' } }, 'figma');
  assert.equal(after.old, true);
  assert.equal(after.how, 'figma');
  assert.equal(after.says, 'Figma changed on 21 Dec, after the last scan (10 Dec)');
  assert.equal(after.ask, REFRESH);
  // Scanned long ago, but nothing edited since: up to date, whatever its age.
  const quiet = one({ figma: { scanned: '2026-09-01T00:00:00Z', modified: '2026-08-30T00:00:00Z' } }, 'figma');
  assert.equal(quiet.old, false);
  assert.equal(quiet.says, 'Figma scanned 1 Sept, unchanged since');
  assert.equal(quiet.ask, null);
});

test('Figma with no token: a comparison through the agent\'s connection, for the scan it was made against only', () => {
  const changed = one({ figma: { scanned: '2026-12-10T00:00:00Z', compared: { scanned: '2026-12-10T00:00:00Z', at: '2026-12-20T00:00:00Z', changed: true } } }, 'figma');
  assert.equal(changed.how, 'compare');
  assert.equal(changed.old, true);
  assert.equal(changed.says, 'Figma changed on 20 Dec, after the last scan (10 Dec)');
  const same = one({ figma: { scanned: '2026-12-10T00:00:00Z', compared: { scanned: '2026-12-10T00:00:00Z', changed: false } } }, 'figma');
  assert.equal(same.old, false);
  assert.match(same.says, /unchanged when last compared/);
  // A comparison made against an older scan says nothing of this one: the age decides.
  const stale = one({ figma: { scanned: '2026-12-10T00:00:00Z', compared: { scanned: '2026-11-01T00:00:00Z', changed: true } } }, 'figma');
  assert.equal(stale.how, 'age');
  assert.equal(stale.old, false);
});

test('Figma with neither: the scan\'s day, old only past the days a scan stays fresh', () => {
  const fresh = one({ figma: { scanned: '2026-12-15T00:00:00Z' } }, 'figma');
  assert.equal(fresh.old, false);
  assert.equal(fresh.says, 'Figma scanned 15 Dec');
  const aged = one({ figma: { scanned: '2026-11-01T00:00:00Z' } }, 'figma');
  assert.equal(aged.old, true);
  assert.equal(aged.says, `Figma was last scanned 1 Nov, more than ${STALE_DAYS} days ago`);
  assert.equal(aged.ask, 'rms-design-system-engine check whether Figma changed since the last scan', 'with no token, ask first whether it changed at all');
  assert.equal(one({ figma: { scanned: '2026-11-01T00:00:00Z', token: true } }, 'figma').ask, REFRESH);
});

test('a check that needs what the scan did not keep makes Figma old, and says how many', () => {
  const s = one({ figma: { scanned: '2026-12-20T00:00:00Z', waits: [{ what: 'rotated layers', rules: ['a', 'b'] }, { what: 'notes', rules: ['c'] }] } }, 'figma');
  assert.equal(s.old, true);
  assert.equal(s.says, '3 checks need a fresh scan of Figma (last scanned 20 Dec)');
  assert.deepEqual(s.waits.map((w) => w.what), ['rotated layers', 'notes']);
});

test('the intent layer by its commit, the contracts by their stamp, the code always current', () => {
  const s = at({
    intent: { scanned: '2026-12-03T00:00:00Z', sha: 'aaa', remoteSha: 'bbb' },
    contracts: { written: '2026-12-01T00:00:00Z', older: 'figma' },
  });
  assert.deepEqual(s.sources.map((x) => [x.id, x.old]), [['intent', true], ['contracts', true], ['code', false]]);
  assert.equal(s.old, 2);
  assert.equal(s.sources[0].says, 'The intent layer changed since it was read (3 Dec)');
  assert.equal(s.sources[1].says, 'The contracts were written 1 Dec, before the latest Figma scan');
  const same = one({ intent: { scanned: '2026-09-03T00:00:00Z', sha: 'aaa', remoteSha: 'aaa' } }, 'intent');
  assert.equal(same.old, false, 'the same commit is current, however long ago it was read');
});

test('the comparison: a component or a variable added or gone is a change, a list read differently is nothing', () => {
  const was = namesOfSnapshot(
    { _updated: 'x', color: { light: { 'brand/blue': '#00f', 'brand/red': '#f00' } }, sizing: { 'space/s': 4 }, aliases: { light: { 'brand/blue': ['p'] } } },
    { components: { button: {}, badge: {} } },
  );
  assert.deepEqual(was, { components: ['badge', 'button'], variables: ['brand/blue', 'brand/red', 'space/s'] });
  assert.deepEqual(compareFingerprint(was, was), { changed: false, comparable: true, added: [], removed: [] });
  const r = compareFingerprint({ components: ['button', 'badge', 'promoBox'], variables: ['brand/blue', 'space/s'] }, was);
  assert.equal(r.changed, true);
  assert.deepEqual(r.added, [{ kind: 'components', name: 'promoBox' }]);
  assert.deepEqual(r.removed, [{ kind: 'variables', name: 'brand/red' }]);
  const other = compareFingerprint({ components: ['Button', 'Badge', 'Card'] }, was);
  assert.equal(other.comparable, false);
  assert.equal(other.changed, false);
});

test('what the cards say of each: Out of date or Up to date, the day it was read, the edit day when known, and the button named for what it does', () => {
  const s = at({
    figma: { scanned: '2026-12-10T00:00:00Z', modified: '2026-12-21T09:00:00Z' },
    intent: { scanned: '2026-12-03T00:00:00Z', sha: 'aaa', remoteSha: 'bbb' },
    contracts: { written: '2026-12-01T00:00:00Z', older: 'figma' },
  });
  const by = Object.fromEntries(s.sources.map((x) => [x.id, x]));
  assert.deepEqual([by.figma.status, by.figma.last, by.figma.edited, by.figma.act], ['Out of date', '10 Dec', '21 Dec', 'Rescan with your agent']);
  assert.deepEqual([by.intent.status, by.intent.edited, by.intent.act], ['Out of date', null, 'Read again with your agent'], 'a commit has no day to give');
  assert.equal(by.contracts.act, 'Update with your agent');
  assert.deepEqual([by.code.status, by.code.act, by.code.edited], ['Up to date', null, null]);
  assert.equal(one({ figma: { scanned: '2026-11-01T00:00:00Z' } }, 'figma').act, 'Check with your agent', 'asked first whether it changed');
  assert.ok(s.sources.every((x) => ['Out of date', 'Up to date'].includes(x.status)), 'one word for a source a new read would change, whatever the reason');
});

test('a scan that kept only its day: an edit made that same day is never called a change, the file\'s version answers where it is known', () => {
  const day = { scanned: '2026-12-20', modified: '2026-12-20T08:00:00Z' };
  const unsure = one({ figma: day }, 'figma');
  assert.equal(unsure.old, false, 'before the scan or after it, nobody knows');
  assert.equal(unsure.says, 'Figma scanned 20 Dec', 'and never said to be unchanged');
  assert.equal(one({ figma: { ...day, version: '7', versionNow: '7' } }, 'figma').says, 'Figma scanned 20 Dec, unchanged since');
  assert.equal(one({ figma: { ...day, version: '7', versionNow: '8' } }, 'figma').old, true);
  assert.equal(one({ figma: { ...day, modified: '2026-12-21T08:00:00Z' } }, 'figma').old, true, 'an edit on a later day is a change');
  assert.equal(one({ figma: { scanned: '2026-12-20T07:00:00Z', modified: '2026-12-20T08:00:00Z' } }, 'figma').old, true, 'a scan with its time is compared by it');
});

test('a comparison that found nothing holds for as long as a scan does, then asks again', () => {
  const s = (at) => one({ figma: { scanned: '2026-09-01T00:00:00Z', compared: { scanned: '2026-09-01T00:00:00Z', at, changed: false, comparable: true } } }, 'figma');
  assert.equal(s('2026-12-20T00:00:00Z').old, false);
  const old = s('2026-10-01T00:00:00Z');
  assert.equal(old.old, true);
  assert.equal(old.says, `Figma was last compared 1 Oct, more than ${STALE_DAYS} days ago (last scanned 1 Sept)`);
  assert.equal(old.act, 'Check with your agent');
});

test('a comparison that could not match the names says nothing: the scan\'s day decides, and only a scan can tell', () => {
  const s = (scanned) => one({ figma: { scanned, compared: { scanned, at: '2026-12-21T00:00:00Z', changed: false, comparable: false } } }, 'figma');
  assert.equal(s('2026-12-20T00:00:00Z').says, 'Figma scanned 20 Dec');
  const old = s('2026-09-01T00:00:00Z');
  assert.equal(old.old, true);
  assert.equal(old.ask, REFRESH);
});

test('checks that wait on a fresh scan make Figma old for the rules alone', () => {
  const waits = [{ what: 'notes', rules: ['c'] }];
  assert.equal(one({ figma: { scanned: '2026-12-20T00:00:00Z', waits } }, 'figma').rulesOnly, true);
  assert.equal(one({ figma: { scanned: '2026-12-20T00:00:00Z', modified: '2026-12-21T00:00:00Z', waits } }, 'figma').rulesOnly, undefined, 'a real change is every card\'s');
  assert.equal(one({ figma: { scanned: '2026-11-01T00:00:00Z', waits } }, 'figma').rulesOnly, undefined, 'and so is its age');
});
