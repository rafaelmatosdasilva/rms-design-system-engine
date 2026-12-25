// The Figma checks that wait on a fresh read of Figma (capture-waits.mjs): a check that finds nothing because the
// capture predates it is said, on the Rules page and in the summary, never left to read as a clean library.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { budget, tempDir } from './helpers.mjs';
import { captureWaits, waitLine, KEEPS } from '../lib/capture-waits.mjs';
import { grammarOf, grammarLines } from '../lib/construction-grammar.mjs';
import { componentFiles } from '../lib/figma-capture.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const HARBOR = join(ENGINE, 'test', 'fixtures', 'harbor-ds');
const comp = (more = {}) => ({ trees: [{ c: [] }], variants: [['x', 0]], ...more });

test('what a capture does not keep, its checks wait on', () => {
  // An old capture: no bindings, no looks, nothing that says what it keeps.
  const old = captureWaits({ a: comp(), b: comp() });
  assert.deepEqual(old.map((w) => w.field), ['binds', 'looks', 'exposed', 'notes', 'boxes', 'turns']);
  assert.ok(old[0].rules.includes('family-padding') && old[1].rules.includes('opacity-bound'));
  // One that kept bindings before _keeps was written: those checks run.
  assert.deepEqual(captureWaits({ a: comp({ binds: { x: {} } }) }).map((w) => w.field), ['looks', 'exposed', 'notes', 'boxes', 'turns']);
  // A capture that says what it keeps is taken at its word.
  assert.deepEqual(captureWaits({ _keeps: KEEPS, a: comp() }), []);
  // No skeleton at all is no capture to wait on.
  assert.deepEqual(captureWaits({}), []);
  assert.match(waitLine(old), /^18 Figma checks wait on a fresh read of Figma, which the last capture predates \(what each layer binds; .*\): ask "rms-design-system-engine refresh the Figma data"\.$/);
  assert.equal(waitLine([]), null);
});

test('in the grammar and its summary', () => {
  const g = grammarOf({ skeleton: { a: comp(), b: comp(), c: comp() } });
  assert.equal(g.figma.waiting.length, 6);
  assert.equal(grammarOf({ skeleton: { _keeps: KEEPS, a: comp() } }).figma.waiting, undefined);
});

test('the summary of the rules says it, last', () => {
  const lines = grammarLines({ figma: { components: 3, rules: [{ says: 'x', status: 'rule', follows: 3, of: 3, toFix: [] }], waiting: captureWaits({ a: comp() }) } });
  assert.match(lines.at(-1), /wait on a fresh read of Figma/);
});

test('in Chrome: the Figma card says it is out of date, with the request to send, and the checks that wait say Not run', { timeout: budget(300000) }, async (t) => {
  const dir = tempDir('cc-capture-waits-');
  cpSync(HARBOR, dir, { recursive: true });
  const cfg = JSON.parse(readFileSync(join(dir, 'ds-config.json'), 'utf8'));
  // A skeleton from before the bindings were kept: three components, no bindings, nothing said of what it keeps.
  const skel = join(dir, componentFiles(cfg).skeleton);
  mkdirSync(dirname(skel), { recursive: true });
  writeFileSync(skel, JSON.stringify({ _updated: '2026-11-01T00:00:00.000Z', button: comp(), badge: comp(), iconButton: comp() }));
  const r = spawnSync(process.execPath, [join(ENGINE, 'audit.mjs'), '--control-center', '--no-a11y-bake'], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const page = join(dir, '.design-system-engine-out', 'control-center', 'index.html');
  const { findChrome, launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED } = await import('../lib/cdp.mjs');
  const chromePath = findChrome({ playwright: true });
  if (!chromePath || typeof WebSocket === 'undefined') { t.skip('no Chrome'); return; }
  const c = await launchChrome(chromePath);
  try {
    const { send, on, close } = await connectCDP(c.wsUrl);
    const errors = []; on('Runtime.exceptionThrown', (p) => errors.push(p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text));
    const { sessionId } = await openPage(send, `file://${page}#rules`);
    await waitForTrue(send, sessionId, FILE_PAGE_LOADED);
    const run = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true }, sessionId)).result.value;
    // No bell and no banner over the table: the Figma card above it says Out of date, with the rescan beside it.
    assert.equal(await waitForTrue(send, sessionId, `!!document.querySelector('#rules .cc-cx-score.is-outdated')`, { attempts: 200 }), true, 'the Figma card is out of date');
    assert.equal(await run(`!!document.querySelector('.cc-cx-wait, .cc-bell')`), false, 'no bell, and no banner above the rules\' table');
    // Its top right: an Out of date tag beside a rescan button that sends the same request.
    const card = await run(`(() => { const c = [...document.querySelectorAll('#rules .cc-cx-score')].find((x) => x.querySelector('.cc-health-label').textContent === 'Figma'); return c && { outdated: c.classList.contains('is-outdated'), tag: c.querySelector('.cc-health-top .cc-outdated-tag').textContent, title: c.querySelector('.cc-health-top .cc-outdated-act').title, copy: c.querySelector('.cc-health-top [data-copy]').getAttribute('data-copy') }; })()`);
    assert.deepEqual(card, { outdated: true, tag: 'Out of date', title: 'Rescan with your agent', copy: 'rms-design-system-engine refresh the Figma data' });
    // Each waiting check in the table says Not run, and the Not run chip filters to them.
    const notRun = await run(`[...document.querySelectorAll('#rules tr[data-chip="notrun"]')].map((tr) => tr.textContent.includes('Not run') && tr.textContent.includes('Not checked yet') && !tr.textContent.includes('0 of 0') && !!tr.querySelector('.pg-par--none') && !tr.querySelector('.pg-par--figma'))`);
    assert.ok(notRun.length > 0 && notRun.every(Boolean), 'every waiting check reads Not run in grey, never Decide\'s amber, and counts nobody rather than 0 of 0');
    // A page with nothing yet (Prototypes, here) is coming soon: what it will hold, in three steps, nothing to copy and no
    // request shown.
    const none = await run(`(() => { const n = document.querySelector('#prototypes .cc-soon-page'); if (!n) return null; return { steps: n.querySelectorAll('.cc-soon-flow > li').length, head: n.querySelector('.cc-soon-head').textContent, soon: (n.querySelector('.cc-soon-name') || {}).textContent, copies: n.querySelectorAll('button, [data-copy], code').length, tinted: !!n.closest('.cc-decide') }; })()`);
    assert.deepEqual(none, { steps: 3, head: 'Prototypes your system stands behind', soon: 'Coming soon', copies: 0, tinted: false });
    // Requests too, always in the menu below Prototypes, with the same empty state.
    const req = await run(`(() => { const n = document.querySelector('#requests .cc-soon-page'); const nav = [...document.querySelectorAll('a[href^="#"]')].map((a) => a.getAttribute('href')); return n && { head: n.querySelector('.cc-soon-head').textContent, soon: (n.querySelector('.cc-soon-name') || {}).textContent, below: nav.indexOf('#requests') > nav.indexOf('#prototypes') }; })()`);
    assert.deepEqual(req, { head: 'What your prototypes ask for', soon: 'Coming soon', below: true });
    // The Refresh Figma request goes to the person's agent by the one button every page uses for it. The first click
    // asks where, at the button (Send to): the agents the engine supports in full, and Copy only. Copy only is picked
    // here; the button says it is copied, and the line under it says so from then on.
    // Opened, read and picked from in one go: a scroll closes the menu, and a page still settling on a slow computer moves
    // by itself between two questions put to it.
    const ways = await run(`(() => { document.querySelector('#rules .cc-outdated-act').click(); const w = [...document.querySelectorAll('.cc-agent-menu [data-way]')].map((x) => x.getAttribute('data-way')).sort(); document.querySelector('.cc-agent-menu [data-way="copy"]')?.click(); return w; })()`);
    assert.deepEqual(ways, ['claude', 'claude-terminal', 'copy'], 'Send to offers only the agents the engine supports, and Copy only');
    assert.equal(await run(`!!document.querySelector('.cc-agent-menu')`), false, 'the menu is gone once an agent is picked');
    assert.doesNotMatch(await run(`document.body.innerText`), /Claude Code/, 'no agent named anywhere on the page');
    assert.deepEqual(errors, []);
    close();
  } finally { c.kill(); }
});
