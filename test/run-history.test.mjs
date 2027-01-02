// The run history: a check that did not run is never a pass, a run of some components is never held against a whole one,
// and a run that read less than the one before says so.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { historyEntry, withEntry, sinceLines, changedChecks, lastOfScope, auditRead, MAX } from '../lib/run-history.mjs';
import { sinceLast } from '../lib/chat-notify.mjs';
import { tempDir } from './helpers.mjs';

const gate = (label, pass, over = {}) => ({ label, pass, ...over });
const root = (figma, { broken = false } = {}) => {
  const dir = tempDir('acme-history-'); mkdirSync(join(dir, 'src'));
  writeFileSync(join(dir, 'src/figma-structure.snapshot.json'), broken ? '{' : JSON.stringify({ _updated: 'x', components: Object.fromEntries(figma.map((n) => [n, {}])) }));
  return dir;
};
const cfg = { figmaFileKey: 'acme', figma: { modes: [{ name: 'Light', snapshotKey: 'light', cssSelector: 'root' }] } };
const run = async (date, gates, { figma = ['acmeCard', 'acmeMenu'], scope = [], broken = false } = {}) => historyEntry({ date, at: `${date}T10:00:00.000Z`, gates, scope, read: await auditRead(root(figma, { broken }), cfg, { gates, scope }) });

test('a check that did not run is not a pass, nor fixed', async () => {
  const a = await run('2026-12-28', [gate('Token values  (Figma)', false), gate('Component code', true)]);
  const b = await run('2027-01-01', [gate('Token values  (Figma)', true, { planLimited: true, notRun: '[tokens] no Figma token (skipped)' }), gate('Component code', true)]);
  assert.deepEqual([b.pass, b.notRun, b.total], [1, 1, 2]);
  assert.deepEqual(changedChecks(a, b), { worse: [], better: [] });
  assert.deepEqual(sinceLast([a, b]), { worse: [], better: [] }, 'nor in the chat message');
  const hist = withEntry([a], b);
  assert.deepEqual(sinceLines(hist), ['This run read less than the run of 28 Dec.', 'Left out: Token values, because no Figma token.', 'On the 1 check both ran, 1 pass now and 1 did then.']);
});

test('a component Figma and the code no longer have is removed; one in a file that cannot be read is left out', async () => {
  const g = [gate('Component code', true)], a = await run('2026-12-28', g);
  const gone = withEntry([a], await run('2027-01-01', g, { figma: ['acmeCard'] }));
  assert.deepEqual(sinceLines(gone), ['No longer in the system, so not left out: acmeMenu.']);
  const unread = withEntry([a], await run('2027-01-01', g, { broken: true })).at(-1).since;
  assert.equal(unread.less, true);
  assert.deepEqual(unread.removed, []);
});

test('a run of some components is compared with the last of the same ones, never with a whole run', async () => {
  const whole = await run('2026-12-28', [gate('Component code', false)]), one = await run('2026-12-29', [gate('Component code', true)], { scope: ['acmeCard'] });
  const hist = withEntry([whole], one);
  assert.equal(lastOfScope(hist, hist[1]), null);
  assert.deepEqual(sinceLines(hist), []);
  const next = withEntry(hist, await run('2027-01-01', [gate('Component code', true)]));
  assert.equal(next[2].since.at, '2026-12-28T10:00:00.000Z');
  assert.deepEqual(changedChecks(lastOfScope(next, next[2]), next[2]).better, ['Component code']);
});

test('an older entry kept no record: said, never assumed; the names stay on the last entry alone', async () => {
  const g = [gate('Component code', true)], old = { date: '2026-12-20', timestamp: '2026-12-20T10:00:00.000Z', gates: g };
  const h1 = withEntry([old], await run('2026-12-28', g));
  assert.deepEqual(sinceLines(h1), ['This run cannot be compared with the run of 20 Dec, which did not keep what it was read from.']);
  const h2 = withEntry(h1, await run('2027-01-01', g));
  assert.equal(h2[1].read, undefined);
  assert.equal(h2[1].readCount.components, 2);
  assert.ok(h2[2].read.components.length === 2 && h2[2].since.known && !h2[2].since.less);
  let many = []; for (let i = 0; i < MAX + 5; i++) many = withEntry(many, { ...h2[2] });
  assert.equal(many.length, MAX);
});
