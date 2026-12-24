// A release recorded by the engine itself, and what the Products page then says each product has to change: the uses
// it touches, with file and line, the one to check by hand, and a product it changes nothing for.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { budget, tempDir } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const button = (props) => `<template><button class="acme-button" :class="[\`acme-button--\${size}\`, \`acme-button--\${tone}\`]"><slot/></button></template>
<script setup>
defineProps({ ${props} });
</script>
`;
const page = (tags) => `<script setup>\nimport Btn from "@acme/kit/src/Button.vue";\n</script>\n<template><main>\n${tags.join('\n')}\n</main></template>\n`;

test('in the browser: a product\'s panel lists the uses a recorded release changes, and says when it changes none', { timeout: budget(300000) }, async (t) => {
  const { findChrome, launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED } = await import('../lib/cdp.mjs');
  const chromePath = findChrome({ playwright: true });
  if (!chromePath || typeof WebSocket === 'undefined') { t.skip('no Chrome'); return; }
  const top = tempDir('release-panel-'), kit = join(top, 'kit');
  const put = (rel, text) => { mkdirSync(dirname(join(top, rel)), { recursive: true }); writeFileSync(join(top, rel), text); };
  const engine = (...args) => { const r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), ...args], { cwd: kit, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } }); assert.equal(r.status, 0, r.stdout + r.stderr); return r.stdout; };
  put('kit/ds-config.json', JSON.stringify({ name: 'Acme', figmaFileKey: '', paths: { themeCSS: 'src/theme.css' }, pluginDirs: { shop: '../shop', desk: '../desk' } }));
  put('kit/src/theme.css', ':root { --acme-color-text: #111111; }\n.acme-button { color: var(--acme-color-text); }\n.acme-button--s { padding: 2px; }\n.acme-button--m { padding: 4px; }\n.acme-button--xl { padding: 8px; }\n');
  const uses = { dependencies: { '@acme/kit': '1.0.0' } };
  put('shop/package.json', JSON.stringify({ name: 'shop', ...uses }));
  put('shop/src/Cart.vue', page(['<Btn size="xl" tone="calm">Pay</Btn>', '<Btn size="s">Back</Btn>', '<Btn :size="chosen" tone="calm">Later</Btn>', '<Btn dense tone="loud">Help</Btn>']));
  put('desk/package.json', JSON.stringify({ name: 'desk', ...uses }));
  put('desk/src/Home.vue', page(['<Btn size="s" tone="calm">Go</Btn>']));

  put('kit/package.json', JSON.stringify({ name: '@acme/kit', version: '1.0.0' }));
  put('kit/src/Button.vue', button(`size: { type: String, default: 'm', validator: (v) => ['s','m','xl'].includes(v) }, tone: { type: String, default: 'calm' }, dense: Boolean`));
  engine('--contracts-out', '../pub');
  put('kit/package.json', JSON.stringify({ name: '@acme/kit', version: '2.0.0' }));
  put('kit/src/Button.vue', button(`size: { type: String, default: 'm', validator: (v) => ['s','m'].includes(v) }, tone: { type: String, default: 'loud' }`));
  engine('--contracts-out', '../pub');

  const said = engine('--products');
  for (const [what, line] of [['removed option\\(s\\) xl', 5], ['default changed', 6], ['"dense" removed', 8]]) assert.match(said, new RegExp(`${what}.* - src/Cart\\.vue:${line}\\n`));
  assert.match(said, /desk: .*They change nothing here/);

  engine('--control-center', '--no-a11y-bake');
  const c = await launchChrome(chromePath);
  try {
    const { send, on, close } = await connectCDP(c.wsUrl);
    const errors = []; on('Runtime.exceptionThrown', (p) => errors.push(p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text));
    const { sessionId } = await openPage(send, `file://${join(kit, '.design-system-engine-out/control-center/index.html')}#products?panel=prod%3Ashop`);
    await waitForTrue(send, sessionId, FILE_PAGE_LOADED);
    const run = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true }, sessionId)).result.value;
    const panel = `(document.querySelector('.cc-row-detail')?.innerText ?? '').replace(/\\s+/g, ' ')`;
    await waitForTrue(send, sessionId, `/What the upgrade changes/i.test(${panel})`);
    const shop = await run(panel);
    assert.match(shop, /3 uses to change, and 1 use to check by hand/);
    assert.match(shop, /Button size no longer takes xl\. src\/Cart\.vue line 5/);
    assert.match(shop, /Button tone left out now means loud, and meant calm\. src\/Cart\.vue line 6/);
    assert.match(shop, /Button dense was removed\. src\/Cart\.vue line 8/);
    assert.match(shop, /Could not tell whether this one matters: .* src\/Cart\.vue line 7/);
    assert.doesNotMatch(shop, /uses none of the system/, 'never beside the uses it has to change');
    await run(`location.hash = '#products?panel=prod%3Adesk'`);
    await waitForTrue(send, sessionId, `/it can move to 2\\.0\\.0 as it is/.test(${panel})`);
    assert.deepEqual(errors, []);
    close();
  } finally { c.kill(); }
});
