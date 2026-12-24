// A gallery's tile stands in the mode its component is drawn in, never in the page's: a system that names no colour scheme
// was drawn dark on dark, its words gone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { findChrome, launchChrome, connectCDP, openPage, waitForTrue } from '../lib/cdp.mjs';

const CHROME = findChrome();
const start = readFileSync(new URL('../templates/control-center/js/00-start.js', import.meta.url), 'utf8');
const part = start.slice(start.indexOf('  function drawnScheme(el)'), start.indexOf('  function cgridFit(view, k)'));
const page = `<!doctype html><html style="color-scheme: light dark"><head><style>
body { color: var(--label); } :root { --label: #161616; } [data-look="night"] { --label: #f4f4f4; }
.tile { background: light-dark(rgb(255, 255, 255), rgb(22, 22, 24)); }
</style></head><body><div class="tile"><span>Words</span></div><script>
${part}
window.at = function (look, scheme) { document.body.setAttribute('data-look', look); document.body.style.colorScheme = scheme; var t = document.querySelector('.tile'); stageMode(t); return getComputedStyle(t).backgroundColor; };
</script></body></html>`;

test('a tile takes light or dark from the text its system draws, or from the scheme it names', { skip: CHROME ? false : 'no Chrome available' }, async () => {
  assert.ok(part.includes('function stageMode('), 'both are read from the page itself');
  const { wsUrl, kill } = await launchChrome(CHROME);
  try {
    const { send, close } = await connectCDP(wsUrl);
    const { sessionId } = await openPage(send, 'data:text/html;base64,' + Buffer.from(page).toString('base64'));
    await waitForTrue(send, sessionId, 'typeof window.at === "function"');
    const ask = async (e) => (await send('Runtime.evaluate', { expression: e, returnByValue: true }, sessionId)).result.value;
    const LIGHT = 'rgb(255, 255, 255)', DARK = 'rgb(22, 22, 24)';
    assert.equal(await ask('at("day", "")'), LIGHT, 'dark words, a light tile');
    assert.equal(await ask('at("night", "")'), DARK, 'light words, a dark one, as the mode is switched');
    assert.equal(await ask('at("day", "")'), LIGHT, 'and back');
    assert.equal(await ask('at("day", "dark")'), DARK, 'the scheme the system names comes first');
    close();
  } finally { kill(); }
});
