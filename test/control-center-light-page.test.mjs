// The page opened for one component holds what that page shows. Each part below was once drawn on every page, out of sight,
// so a large system's page held several times what it showed, and each change of an option or a width paid for all of it:
//   the Components page's thumbnails  →  drawn when that page is opened
//   a list of every icon or component →  written when it is opened, holding only what is chosen until then
//   the panel's own copy of the page  →  loaded once a person has touched the page (control-center-template.test.mjs)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { fixtureProject, budget } from './helpers.mjs';
import { findChrome, launchChrome, connectCDP, openPage, waitForTrue } from '../lib/cdp.mjs';
import { readPage, dataIn, withData, writeControlCenter } from '../lib/control-center-files.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const CHROME = findChrome({ playwright: true });

test('a component\'s page draws no thumbnail and no long list until each is opened', { skip: CHROME && typeof WebSocket !== 'undefined' ? false : 'no Chrome available', timeout: budget(300000) }, async () => {
  const dir = fixtureProject(join(ENGINE, 'test', 'fixtures', 'demo-ds'), 'cc-light-');
  const r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center', '--no-a11y-bake'], { cwd: dir, encoding: 'utf8', timeout: budget(250000), env: { ...process.env, NO_COLOR: '1' } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  // Sixty icons to choose from, for the chip.
  const file = join(dir, '.design-system-engine-out', 'control-center', 'index.html'), html = readPage(file), data = dataIn(html);
  data.icons = Array.from({ length: 60 }, (_, i) => `mark-${i}`);
  data.components.find((c) => c.name === 'chip').fills = [{ kind: 'icon', label: 'Mark', at: 99 }];
  writeControlCenter(file, withData(html, data));
  const browser = await launchChrome(CHROME, { tmpPrefix: 'cc-light-' });
  const { send, close } = await connectCDP(browser.wsUrl);
  try {
    const { sessionId } = await openPage(send, pathToFileURL(file).href + '#c-chip');
    const run = async (expression) => { const x = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId); assert.ok(!x.exceptionDetails, x.exceptionDetails?.exception?.description); return x.result.value; };
    const until = (expression, what) => waitForTrue(send, sessionId, expression, { attempts: 600, intervalMs: 50, tolerateErrors: true }).then((ok) => assert.ok(ok, what));
    const ROW = `[...document.querySelectorAll('#c-chip .pg-ctl')].find((x) => /^Mark/.test(x.textContent.trim()))`;
    await until(`!!${ROW}?.querySelector('.cc-select-trigger')`, 'the list\'s button');
    const list = () => run(`(() => { const r = ${ROW}; return { select: r.querySelectorAll('select option').length, drawn: r.querySelectorAll('.cc-dd-option').length, says: r.querySelector('.cc-dd-value').textContent }; })()`);
    assert.deepEqual(await list(), { select: 1, drawn: 1, says: 'As drawn' }, 'closed: what is chosen, alone');
    const drawn = `[...document.querySelectorAll('#components .cc-thumb')].filter((t) => t.childElementCount).length`;
    assert.equal(await run(`document.querySelector('#components a[href="#c-field"] .cc-thumb').childElementCount`), 0, 'no other component\'s thumbnail on a component\'s page');

    await run(`${ROW}.querySelector('.cc-select-trigger').click()`);
    assert.deepEqual(await list(), { select: 61, drawn: 61, says: 'As drawn' }, 'opened: every icon');
    await run(`[...${ROW}.querySelectorAll('.cc-dd-option')].find((x) => x.dataset.v === 'mark-41').click()`);
    assert.equal((await list()).says, 'mark-41', 'one chosen');
    assert.equal(await run(`!!document.querySelector('#c-chip .pg-preview use[href="#mark-41"]')`), true, 'and drawn');

    await run(`location.hash = '#components'`);
    await until(`${drawn} > 0 && ${drawn} === document.querySelectorAll('#components .cc-thumb').length`, 'every thumbnail, once its page is open');
  } finally { close(); browser.kill(); }
});
