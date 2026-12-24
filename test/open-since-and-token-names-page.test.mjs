// Parity says since when each open difference is there, in a column that sorts, and the Playground's side table keeps a
// token's name whole in a laptop's window.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { withOpenSince } from '../lib/control-center-bake.mjs';
import { budget, tempDir } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));

test('in Chrome: Parity\'s Open since column, and token names whole at 1280 pixels', { timeout: budget(240000) }, async (t) => {
  const dir = tempDir('cc-open-since-');
  cpSync(join(ENGINE, 'test', 'fixtures', 'harbor-ds'), dir, { recursive: true });
  const r = spawnSync(process.execPath, [join(ENGINE, 'audit.mjs'), '--control-center', '--no-a11y-bake'], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const page = join(dir, '.design-system-engine-out', 'control-center', 'index.html');
  const { findChrome, launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED } = await import('../lib/cdp.mjs');
  const chromePath = findChrome({ playwright: true });
  if (!chromePath || typeof WebSocket === 'undefined') { t.skip('no Chrome'); return; }
  const c = await launchChrome(chromePath);
  try {
    const { send, close } = await connectCDP(c.wsUrl);
    const { sessionId } = await openPage(send, 'about:blank');
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 860, deviceScaleFactor: 1, mobile: false }, sessionId);
    const run = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId)).result.value;
    const open = async (q, hash) => { await send('Page.navigate', { url: `file://${page}?${q}#${hash}` }, sessionId); assert.equal(await waitForTrue(send, sessionId, `location.search === '?${q}' && ${FILE_PAGE_LOADED}`), true); };
    const table = `document.querySelector('#c-badge .cc-issues--parity')`;

    // Nothing kept from a run yet: nothing is known of when, so no column says it.
    await open('n=1', 'c-badge/parity');
    assert.equal(await waitForTrue(send, sessionId, `!!${table}`), true);
    assert.equal(await run(`${table}.tHead.textContent.includes('Open since')`), false);

    // Every value of the tokens pane inside its column, and no name broken between its hyphens.
    await open('n=2', 'c-badge');
    assert.equal(await waitForTrue(send, sessionId, `!!document.querySelector('#c-badge .pg-tokens .cc-link-words')?.getClientRects().length`), true);
    const names = await run(`[...document.querySelectorAll('#c-badge .pg-tokens .cc-link-words')].map((w) => { const r = document.createRange(); r.selectNodeContents(w); const b = w.closest('td').getBoundingClientRect(); return { name: w.textContent, lines: new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size, inside: w.getBoundingClientRect().right <= b.right + 1 }; })`);
    assert.ok(names.length > 0);
    for (const n of names) assert.deepEqual(n, { name: n.name, lines: 1, inside: true }, `${n.name} reads on one line, inside its column`);

    assert.equal(await run(`[...document.querySelectorAll('#c-badge .pg-tokens tbody tr')].every((r) => [...r.querySelectorAll('td, .cc-btn')].every((d) => d.getBoundingClientRect().bottom <= r.getBoundingClientRect().bottom + 1))`), true, 'each value inside its own row');

    // The runs kept: the badge's first open difference dates from November.
    const keys = await run(`(() => { const d = window.__ccOpenKeys(); return d.filter((k) => k.startsWith('badge') && !/^badge\\u0000(a|doc):/.test(k)); })()`);
    assert.ok(keys.length > 0, 'the badge has an open difference');
    writeFileSync(page, withOpenSince(readFileSync(page, 'utf8'), { [keys[0]]: '2025-11-03T12:00:00.000Z' }));
    await open('n=3', 'c-badge/parity');
    assert.equal(await waitForTrue(send, sessionId, `!!${table}`), true);
    const seen = await run(`(() => { const t = ${table}, at = [...t.tHead.rows[0].cells].findIndex((h) => /Open since/.test(h.textContent)); return [...t.tBodies[0].rows].map((r) => ({ st: r.dataset.status, at: r.cells[at].getAttribute('data-at'), says: r.cells[at].textContent.trim(), title: r.cells[at].querySelector('span')?.title ?? '' })); })()`);
    const old = seen.find((x) => x.at === '2025-11-03T12:00:00.000Z');
    assert.match(old.says, /3 Nov/); assert.match(old.title, /^Open \d+ (days|weeks|months)$/);
    assert.ok(seen.filter((x) => x.st === 'done').every((x) => !x.says), 'what matches waits on no one');
    close();
  } finally { c.kill(); }
});
