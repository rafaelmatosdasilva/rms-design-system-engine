// Which side had each component first (first-seen.mjs): the team's record of its Figma reads and git, with no token;
// Figma's own history narrows the close calls when a token is there. Never a guessed date, never a coin toss.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { tempDir } from './helpers.mjs';
import { verdictOf, firstSeen, figmaReads, codeAdded, sharpen, oldestHolding } from '../lib/first-seen.mjs';
import { cluesOf, clueLines } from '../lib/truth-clues.mjs';

const READ_A = '2026-10-01T00:00:00Z', READ_B = '2026-10-10T00:00:00Z', READ_C = '2026-10-20T00:00:00Z';

test('the verdict: before the read that lacked it, after the read that held it, between them, or older than the record', () => {
  assert.equal(verdictOf({ before: READ_A, first: READ_B, code: '2026-09-30T00:00:00Z' }), 'code');
  assert.equal(verdictOf({ before: READ_A, first: READ_B, code: READ_A }), 'code');
  assert.equal(verdictOf({ before: READ_A, first: READ_B, code: '2026-10-05T00:00:00Z' }), 'unknown');
  assert.equal(verdictOf({ before: READ_A, first: READ_B, code: '2026-10-11T00:00:00Z' }), 'figma');
  assert.equal(verdictOf({ before: null, first: READ_A, code: '2026-09-01T00:00:00Z' }), 'older');
  assert.equal(verdictOf({ before: null, first: READ_A, code: '2026-10-02T00:00:00Z' }), 'figma');
  assert.equal(verdictOf({ before: READ_A, first: READ_B, code: '2026-10-05T00:00:00Z', exact: '2026-10-03T00:00:00Z' }), 'figma');
  assert.equal(verdictOf({ before: READ_A, first: READ_B, code: '2026-10-05T00:00:00Z', exact: '2026-10-07T00:00:00Z' }), 'code');
  assert.equal(verdictOf({ first: READ_A, code: null }), null);
});

test('each paired component is placed by the first read that holds it; one never read, or with no file in git, is left out', () => {
  const reads = [{ date: READ_A, names: new Set(['chip']) }, { date: READ_B, names: new Set(['chip', 'card']) }, { date: READ_C, names: new Set(['chip', 'card', 'tile', 'tag']) }];
  const added = new Map([['src/Chip.vue', '2026-09-01T00:00:00Z'], ['src/Card.vue', '2026-09-15T00:00:00Z'], ['src/Tile.vue', '2026-10-15T00:00:00Z'], ['src/Tag.vue', '2026-10-25T00:00:00Z']]);
  const pairs = [['chip', 'Chip'], ['card', 'Card'], ['tile', 'Tile'], ['tag', 'Tag'], ['menu', 'Menu']].map(([name, f]) => ({ name, file: `src/${f}.vue` }));
  const r = firstSeen({ reads, added, pairs });
  assert.deepEqual(Object.fromEntries(r.items.map((i) => [i.name, i.verdict])), { chip: 'older', card: 'code', tile: 'unknown', tag: 'figma' });
  assert.equal(r.since, READ_A);
});

test('the record is read from the snapshots\' own git history, and the code\'s files from git, both in a real repository', () => {
  const dir = tempDir('first-seen-');
  const git = (args, date) => execFileSync('git', args, { cwd: dir, env: { ...process.env, GIT_AUTHOR_NAME: 'demo', GIT_AUTHOR_EMAIL: 'demo@example.com', GIT_COMMITTER_NAME: 'demo', GIT_COMMITTER_EMAIL: 'demo@example.com', GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date }, encoding: 'utf8' });
  git(['init', '-q'], READ_A);
  mkdirSync(join(dir, 'src/components'), { recursive: true });
  const snap = 'src/figma-component-props.snapshot.json';
  writeFileSync(join(dir, 'src/components/Chip.vue'), '<template/>');
  git(['add', '-A'], '2026-09-01T00:00:00Z'); git(['commit', '-qm', 'chip'], '2026-09-01T00:00:00Z');
  writeFileSync(join(dir, snap), JSON.stringify({ _updated: READ_A, chip: { nodeId: '1:1' } }));
  git(['add', '-A'], READ_A); git(['commit', '-qm', 'read 1'], READ_A);
  writeFileSync(join(dir, snap), JSON.stringify({ _updated: READ_B, chip: { nodeId: '1:1' }, card: { nodeId: '2:2' } }));
  git(['add', '-A'], READ_B); git(['commit', '-qm', 'read 2'], READ_B);
  writeFileSync(join(dir, 'src/components/Card.vue'), '<template/>');
  git(['add', '-A'], '2026-10-12T00:00:00Z'); git(['commit', '-qm', 'card'], '2026-10-12T00:00:00Z');
  const reads = figmaReads(dir, {});
  assert.deepEqual(reads.map((r) => [r.date.slice(0, 10), [...r.names].sort()]), [['2026-10-01', ['chip']], ['2026-10-10', ['card', 'chip']]]);
  const added = codeAdded(dir, 'src/components');
  assert.equal(added.get('src/components/Card.vue').slice(0, 10), '2026-10-12');
  const r = firstSeen({ reads, added, pairs: [{ name: 'chip', file: 'src/components/Chip.vue' }, { name: 'card', file: 'src/components/Card.vue' }] });
  assert.deepEqual(r.counts, { code: 0, figma: 1, unknown: 0, older: 1, exact: 0, pending: 0 });
  assert.equal(figmaReads(tempDir('no-record-'), {}), null);
  assert.equal(codeAdded(tempDir('no-git-'), 'src'), null);
});

test('with a token, a close call is narrowed to the version that brought the component in, looked up once and kept', async () => {
  const ROOT = tempDir('first-seen-token-');
  const versions = [
    { id: 'v1', at: '2026-10-02T00:00:00Z' }, { id: 'v2', at: '2026-10-04T00:00:00Z' }, { id: 'v3', at: '2026-10-08T00:00:00Z' }, { id: 'v4', at: '2026-10-09T00:00:00Z' },
  ];
  let calls = 0;
  const deps = {
    versionsSince: async () => [...versions].reverse(),
    componentAt: async (_k, _t, id, v) => { calls++; return ['v3', 'v4'].includes(v) ? { id } : null; },
  };
  const base = () => ({ counts: {}, since: READ_A, items: [{ name: 'tile', nodeId: '3:3', before: READ_A, first: READ_B, code: '2026-10-05T00:00:00Z', verdict: 'unknown' }] });
  const r = await sharpen(base(), { ROOT, fileKey: 'KEY', token: 'x', ...deps });
  assert.equal(r.items[0].exact, '2026-10-08T00:00:00Z');
  assert.equal(r.items[0].verdict, 'code');
  assert.equal(r.counts.exact, 1);
  const before = calls;
  const again = await sharpen(base(), { ROOT, fileKey: 'KEY', token: 'x', ...deps });
  assert.equal(again.items[0].verdict, 'code');
  assert.equal(calls, before, 'kept: Figma is not asked again');
  const none = await sharpen(base(), { ROOT, fileKey: 'KEY', token: null, ...deps });
  assert.equal(none.items[0].verdict, 'unknown', 'no token: the record alone');
  const capped = await sharpen(base(), { ROOT: tempDir('first-seen-cap-'), fileKey: 'KEY', token: 'x', budget: 0, ...deps });
  assert.equal(capped.counts.pending, 1);
  assert.equal(await oldestHolding([], async () => true), null);
});

test('the line says each count, the record\'s start, and what a token added; with no record it says why it was not read', () => {
  const c = cluesOf({ firstSeen: { since: READ_A, counts: { code: 12, figma: 30, unknown: 8, older: 100, exact: 3, pending: 2 } } });
  const t = clueLines(c).join('\n');
  assert.match(t, /Which side had it first, of 150 paired components: the code 12, Figma 30, cannot tell 8 \(both arrived between two Figma reads\), older than the record \(2026-10-01\) 100\. 3 dates from Figma's own history\. 2 more to look up in Figma's history on the next run\./);
  assert.match(clueLines(cluesOf({ firstSeenWhy: 'no git history of the code' })).join('\n'), /Not read: which side had each component first \(no git history of the code\)/);
  assert.doesNotMatch(t, /first appeared in Figma/);
});
