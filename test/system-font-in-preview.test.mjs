// What the page shows of a system is drawn in the system's own font, whatever that system resets, and a brand's own rule wins.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { findChrome, launchChrome, connectCDP, openPage, waitForTrue } from '../lib/cdp.mjs';
import { budget, tempDir } from './helpers.mjs';

const CHROME = findChrome({ playwright: true });
const css = readFileSync(new URL('../templates/control-center/css/01-reset.css', import.meta.url), 'utf8');

test("a preview's words are in the system's font over its own reset, the page's words in the page's", { skip: CHROME && typeof WebSocket !== 'undefined' ? false : 'no Chrome', timeout: budget(120000) }, async () => {
  const dir = tempDir('system-font-'), page = (brand) => `<!DOCTYPE html><html style="--cc-system-font: Georgia; --cc-font-text: Verdana"><style>html, body, div, p { font: inherit } body { font-family: Georgia } ${brand}</style><style>${css}</style>
    <body class="cc-page"><div class="cc-layout"><p id="page">Page</p><div class="pg-preview"><div><p id="shown">Shelf</p></div></div></div>`;
  const browser = await launchChrome(CHROME, { tmpPrefix: 'dse-font-' });
  try {
    const { send } = await connectCDP(browser.wsUrl);
    for (const [brand, shown] of [['', 'Georgia'], ['.pg-preview { font-family: Courier }', 'Courier']]) {
      const file = join(dir, `${shown}.html`);
      writeFileSync(file, page(brand));
      const { sessionId } = await openPage(send, pathToFileURL(file).href);
      assert.ok(await waitForTrue(send, sessionId, "location.protocol === 'file:' && document.readyState === 'complete'", { tolerateErrors: true }), 'the page is there to be read');
      const r = await send('Runtime.evaluate', { expression: "JSON.stringify(['page', 'shown'].map((id) => getComputedStyle(document.getElementById(id)).fontFamily))", returnByValue: true }, sessionId);
      assert.deepEqual(JSON.parse(r.result.value), ['Verdana', shown]);
    }
  } finally { browser.kill(); }
});
