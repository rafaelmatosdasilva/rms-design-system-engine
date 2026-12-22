// A component on a stage is measured on the page colour its own mode paints, never on the control center's stage
// behind it: a dark mode's light text once read 1.5:1 because the stage stayed light (21 December 2026).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { findChrome, launchChrome, connectCDP, openPage, waitForTrue } from '../lib/cdp.mjs';

const CHROME = findChrome();
const part = readFileSync(new URL('../templates/control-center/js/20-the-contrast-of-its-text.js', import.meta.url), 'utf8');

const page = `<!doctype html><html><head>
<style data-system>
html { background: var(--surface-raised); }
:root { --surface-raised: #ffffff; --label: #111111; }
[data-mode="dark"] { --surface-raised: #121212; --label: #f0f0f0; }
.tag { color: var(--label); }
</style></head><body>
<div class="stage" style="background:#fafafa"><div class="pg-preview"><span class="tag">Warning</span></div></div>
<script>
var sigOf = function (t) { var h = 5381; for (var i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
var a11yRow = function () { return ''; }, esc = String, FROM_PAGE = '';
(function () {
${part}
window.measure = function (mode) { var p = document.querySelector('.pg-preview'); p.setAttribute('data-mode', mode); var lo = contrastLowest(p); return Math.round(lo.ratio * 100) / 100; };
window.sig = MEASURE_SIG;
})();
</script></body></html>`;

test('a stage\'s text is measured on the page colour its mode paints, not on the stage behind it', { skip: CHROME ? false : 'no Chrome available' }, async () => {
  const { wsUrl, kill } = await launchChrome(CHROME);
  try {
    const { send, close } = await connectCDP(wsUrl);
    const { sessionId } = await openPage(send, 'data:text/html;base64,' + Buffer.from(page).toString('base64'));
    await waitForTrue(send, sessionId, 'typeof window.measure === "function"');
    const ask = async (e) => (await send('Runtime.evaluate', { expression: e, returnByValue: true }, sessionId)).result.value;
    const light = await ask('measure("light")'), dark = await ask('measure("dark")');
    assert.ok(light > 15, `dark text on the white page: ${light}`);
    assert.ok(dark > 15, `light text on the dark page the dark mode paints, never on the light stage: ${dark}`);
    assert.match(await ask('window.sig'), /^[0-9a-z]+$/, 'the measure signs the results kept with it');
    close();
  } finally { kill(); }
});
