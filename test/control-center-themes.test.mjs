// Every theme keeps the page's own backgrounds. The page writes its colours again for a theme as it runs
// (cc-brand-chrome), so no reading of its CSS files shows what a theme draws, and every other drawn check opens the
// default theme. On 24 December 2026 a rule of the search panel's was taken for the page's own: in every theme the menu,
// the titles, the filters and the tables' heads turned see-through, with every check green.
//
// The page is served over http, as a team opens it. Opened from the disk, Chrome does not let it read its own
// stylesheets, so it writes other colours for a theme than the published page does, and the fault never shows.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { budget } from './helpers.mjs';
import { twoThemes } from './two-themes.mjs';
import { findChrome, launchChrome, connectCDP, openPage, waitForTrue } from '../lib/cdp.mjs';
import { serveStatic } from '../lib/storybook-stories.mjs';

const CHROME = findChrome({ playwright: true });

// What the page's words scroll under or sit on, each of which must be solid. Read by drawing the colour, so any way of
// writing it (rgb, color-mix, color()) gives its alpha.
const SEE_THROUGH = `(() => {
  const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const alpha = (c) => { ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = '#000'; ctx.fillStyle = c; ctx.fillRect(0, 0, 1, 1); return ctx.getImageData(0, 0, 1, 1).data[3]; };
  const must = { page: '.cc-main', menu: '.cc-sidebar', title: '#status > h2', filters: '#status .cc-todo-head', 'table head': '#status thead th' };
  const bad = [];
  for (const [name, sel] of Object.entries(must)) {
    const e = document.querySelector(sel);
    if (!e) { bad.push(name + ' not on the page (' + sel + ')'); continue; }
    if (alpha(getComputedStyle(e).backgroundColor) < 255) bad.push(name);
  }
  // The notice over the page while its tests run is there only then: drawn here as the page draws it.
  const n = document.createElement('div'); n.className = 'cc-running'; document.querySelector('.cc-layout').appendChild(n);
  if (alpha(getComputedStyle(n).backgroundColor) < 255) bad.push('notice');
  n.remove();
  return bad;
})()`;

test('in every theme, light and dark, on a phone and a laptop: the menu, the titles, the filters, the tables\' heads and the notice are solid', { skip: CHROME && typeof WebSocket !== 'undefined' ? false : 'no Chrome available', timeout: budget(300000) }, async () => {
  const dir = twoThemes('cc-themes-');
  const server = await serveStatic(join(dir, '.design-system-engine-out', 'control-center'));
  const url = `${server.url}/`;
  const browser = await launchChrome(CHROME, { tmpPrefix: 'cc-themes-' });
  const { send, close } = await connectCDP(browser.wsUrl);
  try {
    const { sessionId } = await openPage(send, 'about:blank');
    const evalv = async (expression) => { const x = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId); assert.ok(!x.exceptionDetails, JSON.stringify(x.exceptionDetails)); return x.result.value; };
    const bad = [];
    for (const theme of ['default', 'reef', 'dune']) for (const scheme of ['light', 'dark']) for (const width of [375, 1280]) {
      await send('Emulation.setDeviceMetricsOverride', { width, height: 800, deviceScaleFactor: 1, mobile: false }, sessionId);
      await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }] }, sessionId);
      await send('Page.navigate', { url: `${url}?brand=${theme}&at=${scheme}${width}#status` }, sessionId);
      assert.ok(await waitForTrue(send, sessionId, 'document.readyState === "complete" && !!document.querySelector("#status thead th")', { attempts: 400, intervalMs: 50, tolerateErrors: true }), 'the Status page is drawn');
      const on = await evalv('[document.documentElement.dataset.brand || "default", document.documentElement.dataset.ccScheme]');
      assert.deepEqual(on, [theme, scheme], 'the page is in the theme and scheme asked for');
      if (theme !== 'default') assert.match(await evalv('(document.getElementById("cc-brand-chrome") || {}).textContent || ""'), /--cc-line-solid:/, 'the page read its own stylesheets, as the published page does');
      const found = await evalv(SEE_THROUGH);
      if (found.length) bad.push(`${theme}, ${scheme}, ${width}px: ${found.join(', ')}`);
    }
    assert.deepEqual(bad, [], 'see-through where the page scrolls under it');
  } finally { close(); browser.kill(); await server.close(); }
});
