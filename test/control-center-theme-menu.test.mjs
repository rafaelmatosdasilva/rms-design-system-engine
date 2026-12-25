// A system whose colour modes are themes, on the page: one Theme menu, on the pages a theme changes and no other, never a
// row of buttons on all of them. Each theme is drawn on the page as light or as dark as its own background is, the page
// opens in one that suits the device, and a theme with a light and a dark has the sun and moon button too.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { fixtureProject, budget } from './helpers.mjs';
import { findChrome, launchChrome, connectCDP, openPage, waitForTrue } from '../lib/cdp.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const CHROME = findChrome({ playwright: true });
const skip = CHROME && typeof WebSocket !== 'undefined' ? false : 'no Chrome available';

// The demo system with other colour modes: [name, cssSelector, its page background, its CSS selector].
function themed(modes) {
  const dir = fixtureProject(join(ENGINE, 'test', 'fixtures', 'demo-ds'), 'cc-theme-menu-');
  const key = (n) => n.toLowerCase().replace(/ /g, '-'), at = (p) => join(dir, p), json = (p, fn) => writeFileSync(at(p), JSON.stringify(fn(JSON.parse(readFileSync(at(p), 'utf8')))));
  json('ds-config.json', (c) => ({ ...c, figma: { ...c.figma, modes: modes.map(([name, cssSelector]) => ({ name, snapshotKey: key(name), cssSelector })) } }));
  json('src/figma-vars.snapshot.json', (v) => { const { light } = v.color; delete v._modeOrder; delete v.figmaTokens; return { ...v, color: Object.fromEntries(modes.map(([n, , bg]) => [key(n), { ...light, 'app-background': bg }])) }; });
  appendFileSync(at('src/theme.css'), modes.map(([, , bg, sel]) => `\n${sel} { --app-background: ${bg}; }`).join('') + '\n');
  const r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center', '--no-a11y-bake'], { cwd: dir, encoding: 'utf8', timeout: budget(250000), env: { ...process.env, NO_COLOR: '1' } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  return pathToFileURL(join(dir, '.design-system-engine-out', 'control-center', 'index.html')).href;
}

async function withPage(url, scheme, fn) {
  const browser = await launchChrome(CHROME, { tmpPrefix: 'cc-theme-menu-' });
  const { send, close } = await connectCDP(browser.wsUrl);
  try {
    const { sessionId } = await openPage(send, 'about:blank');
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false }, sessionId);
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }] }, sessionId);
    await send('Page.navigate', { url: url + '#status' }, sessionId);
    const until = async (e) => assert.ok(await waitForTrue(send, sessionId, e, { attempts: 400, intervalMs: 50, tolerateErrors: true }), e);
    const run = async (expression) => { const a = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId); assert.ok(!a.exceptionDetails, JSON.stringify(a.exceptionDetails)); return a.result.value; };
    await until('document.readyState === "complete" && !!document.querySelector(".cc-theme-ctl") && !!document.querySelector("#status thead th")');
    await fn({ run, until, go: async (h) => { await run(`location.hash = ${JSON.stringify(h)}`); await until(`document.documentElement.classList.contains('cc-top-theme') === ${h !== 'status'}`); },
      pick: async (name) => { await run(`document.querySelector('.cc-theme-ctl .cc-select-trigger').click()`); await run(`[...document.querySelectorAll('.cc-theme-ctl [role="option"]')].find((o) => o.textContent === ${JSON.stringify(name)}).click()`); } });
  } finally { close(); browser.kill(); }
}
const SHOWN = `!!document.querySelector('.cc-theme-ctl').getClientRects().length`;
const NOW = `[document.querySelector('.cc-theme-ctl .cc-dd-value').textContent, document.documentElement.getAttribute('data-cc-scheme')]`;

test('themes named for colours are one Theme menu, only where a theme changes the page', { skip, timeout: budget(600000) }, async () => {
  const url = themed([['Paper', 'class:t-paper', '#ffffff', '.t-paper'], ['Sand', 'class:t-sand', '#eeeeee', '.t-sand'], ['Slate', 'class:t-slate', '#262626', '.t-slate'], ['Ink', 'class:t-ink', '#111111', '.t-ink']]);
  await withPage(url, 'light', async ({ run, go, pick }) => {
    assert.equal(await run(SHOWN), false, 'Status draws nothing of the system');
    assert.equal(await run(`document.querySelectorAll('#mode-controls [data-v]').length`), 4, 'the menu\'s four rows alone, no row of buttons beside it');
    await go('identity');
    assert.equal(await run(SHOWN), true);
    assert.equal(await run(`document.querySelector('.cc-theme-ctl .cc-dd-label').textContent`), 'Theme');
    assert.deepEqual(await run(NOW), ['Paper', 'light']);
    await pick('Slate');
    assert.deepEqual(await run(NOW), ['Slate', 'dark'], 'a dark theme is dark though its name does not say so');
    assert.deepEqual(await run(`[...document.documentElement.classList].filter((c) => /^t-/.test(c))`), ['t-slate']);
    await pick('Sand');
    assert.deepEqual(await run(NOW), ['Sand', 'light']);
  });
  await withPage(url, 'dark', async ({ run }) => assert.deepEqual(await run(NOW), ['Slate', 'dark'], 'a dark device opens in the first dark theme'));
});

test('themes each in light and dark are a Theme menu of the themes and one light and dark button', { skip, timeout: budget(600000) }, async () => {
  const url = themed([['Acme Light', 'root', '#ffffff', ':root'], ['Acme Dark', 'data:look=acme-dark', '#111111', ':root[data-look="acme-dark"]'], ['Retail Light', 'data:look=retail-light', '#fff7ed', ':root[data-look="retail-light"]'], ['Retail Dark', 'data:look=retail-dark', '#1c1207', ':root[data-look="retail-dark"]']]);
  await withPage(url, 'light', async ({ run, go, pick }) => {
    await go('identity');
    assert.deepEqual(await run(`[...document.querySelectorAll('.cc-theme-ctl [role="option"]')].map((o) => o.textContent)`), ['Acme', 'Retail']);
    const look = `document.documentElement.getAttribute('data-look')`;
    await run(`document.querySelector('[data-scheme-toggle]').click()`);
    assert.deepEqual([await run(look), await run(NOW)], ['acme-dark', ['Acme', 'dark']]);
    await pick('Retail');
    assert.deepEqual([await run(look), await run(NOW)], ['retail-dark', ['Retail', 'dark']], 'another theme, as dark as the page was');
    await run(`document.querySelector('[data-scheme-toggle]').click()`);
    assert.deepEqual([await run(look), await run(NOW)], ['retail-light', ['Retail', 'light']]);
  });
});
