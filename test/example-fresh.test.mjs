// The public example control center is rebuilt when the engine moves, and a page that stopped being rebuilt is
// noticed from here (example-fresh.mjs). The failure this holds is the quiet one: the page keeps answering 200 with
// last week's engine, so nothing short of asking can see it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { publishedStamp, behindMain, stale, EXAMPLE, STALE_DAYS } from '../lib/example-fresh.mjs';
import { META } from '../lib/stamp.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const REPO = 'owner/engine';
const ago = (d) => new Date(Date.now() - d * 86400000).toISOString();
// A page as the engine publishes one: the stamp in its head, its quotes written as entities.
const page = (stamp) => `<!doctype html><html><head><meta name="${META}" content="${JSON.stringify(stamp).replace(/"/g, '&quot;')}">`
  + '</head><body>a control center</body></html>';
const serving = (body, { ok = true, status = 200 } = {}) => async () => ({ ok, status, text: async () => body });
// gh's answer for a comparison: ahead_by counts what main has and the page does not.
const comparing = (aheadBy, since) => () => (aheadBy === null ? null : {
  ahead_by: aheadBy, behind_by: 0,
  commits: aheadBy ? [{ sha: 'a'.repeat(40), commit: { committer: { date: since } } }] : [],
});

test('the stamp is read from the published page, and every way of not finding one is said', async () => {
  const got = await publishedStamp('x', serving(page({ engine: 'c'.repeat(40), at: ago(0), code: 'd'.repeat(40) })));
  assert.equal(got.engine, 'c'.repeat(40));
  assert.equal(got.why, undefined);

  assert.match((await publishedStamp('x', serving('gone', { ok: false, status: 404 }))).why, /answered 404/);
  assert.match((await publishedStamp('x', serving('<html><head></head></html>'))).why, /no build stamp/);
  assert.match((await publishedStamp('x', serving(`<meta name="${META}" content="not json">`))).why, /not readable/);
  assert.match((await publishedStamp('x', serving(`<meta name="${META}" content="{&quot;at&quot;:&quot;now&quot;}">`))).why, /names no engine commit/);
  assert.match((await publishedStamp('x', async () => { throw new Error('offline'); })).why, /could not be read: offline/);
});

test('behind main is counted by what main has that the page does not, from the first commit it missed', () => {
  assert.equal(behindMain(REPO, 'c'.repeat(40), comparing(0)), null, 'current is nothing to say');
  const missedFirst = ago(6), missedLast = ago(1);
  const lag = behindMain(REPO, 'c'.repeat(40), () => ({ ahead_by: 7, behind_by: 0, commits: [
    { sha: 'a'.repeat(40), commit: { committer: { date: missedFirst } } },
    { sha: 'b'.repeat(40), commit: { committer: { date: missedLast } } },
  ] }));
  assert.equal(lag.behind, 7);
  assert.equal(lag.since, missedFirst, 'the oldest commit it missed, not the newest, is when the lag began');
  assert.match(behindMain(REPO, 'c'.repeat(40), comparing(null)).why, /does not know/, 'a commit this repository never had');
});

test('the stall this was written for: six days behind, the page still answering 200', async () => {
  const wrong = await stale(REPO, {
    get: serving(page({ engine: 'c'.repeat(40), at: ago(6) })),
    compare: comparing(9, ago(6)),
  });
  assert.equal(wrong.length, 1);
  assert.match(wrong[0], /^the example was built from an engine 9 commits behind main, and has been for 6 days$/);
});

test('a merge that has only just landed is not a fault, and one commit is said as one', async () => {
  assert.deepEqual(await stale(REPO, { get: serving(page({ engine: 'c'.repeat(40), at: ago(0) })), compare: comparing(1, ago(0)) }),
    [], 'the example has not had time to rebuild yet');
  const wrong = await stale(REPO, { get: serving(page({ engine: 'c'.repeat(40), at: ago(3) })), compare: comparing(1, ago(STALE_DAYS + 1)) });
  assert.match(wrong[0], /an engine 1 commit behind main, and has been for 3 days/);
});

test('current with main says nothing, until the page itself has not been rebuilt in a long time', async () => {
  assert.deepEqual(await stale(REPO, { get: serving(page({ engine: 'c'.repeat(40), at: ago(1) })), compare: comparing(0) }), []);
  const old = await stale(REPO, { get: serving(page({ engine: 'c'.repeat(40), at: ago(STALE_DAYS * 7 + 1) })), compare: comparing(0) });
  assert.match(old[0], /last rebuilt \d+ days ago, though it is current with main/);
});

test('a page that cannot be read at all is the one answer, and the comparison is never reached', async () => {
  const wrong = await stale(REPO, {
    get: serving('gone', { ok: false, status: 404 }),
    compare: () => assert.fail('nothing is compared when the page could not be read'),
  });
  assert.deepEqual(wrong, ['the example answered 404']);
});

test('the address is the one the privacy check allows, spelled once', () => {
  const hook = readFileSync(join(ENGINE, '.githooks', 'private-check.mjs'), 'utf8');
  const allowed = /export const PUBLIC_EXAMPLE = '([^']+)'/.exec(hook)?.[1];
  assert.equal(EXAMPLE, allowed, 'the watch reads the page the privacy check names, and the two never drift');
});
