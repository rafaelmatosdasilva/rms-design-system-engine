// A stylesheet a component holds in its shadow root is read once, by a name every drawing of it gives, and the page puts
// it back in each: written whole in every drawing, a system of three hundred components ran the build out of memory.
import { packSheets, sheetText } from '../lib/shared-rules.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findChrome, launchChrome, connectCDP, openPage, waitForTrue } from '../lib/cdp.mjs';
import { renderedLit } from '../lib/lit-harness.mjs';
import { budget, tempDir } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const TOOLS = join(ENGINE, 'test', '.lit-tools', 'node_modules');
const CHROME = findChrome({ playwright: true });
const READY = CHROME && typeof WebSocket !== 'undefined' && existsSync(join(TOOLS, 'lit')) ? false : 'no Chrome, or no Lit build tools (npm ci --prefix test/.lit-tools)';

test('each drawing names the stylesheet it shares, and the page draws it with it, one inside another too', { skip: READY, timeout: budget(120000) }, async () => {
  const dir = tempDir('shared-sheets-'), at = join(dir, 'src', 'components');
  mkdirSync(at, { recursive: true });
  symlinkSync(TOOLS, join(dir, 'node_modules'), 'dir');
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'acme', type: 'module', dependencies: { lit: '*', vite: '*' } }));
  const more = Array.from({ length: 40 }, (_, i) => `.unused-${i} { color: red; }`).join(' ');
  writeFileSync(join(at, 'chip.js'), `import { LitElement, html, css } from 'lit';\nclass Chip extends LitElement { static styles = css\`p { color: rgb(1, 2, 3); } ${more}\`; render() { return html\`<p>Chip</p>\`; } }\ncustomElements.define('acme-chip', Chip);\n`);
  writeFileSync(join(at, 'shelf.js'), "import { LitElement, html, css } from 'lit';\nimport './chip.js';\nclass Shelf extends LitElement { static styles = css`div { padding: 7px; }`; render() { return html`<div><acme-chip></acme-chip><acme-chip></acme-chip></div>`; } }\ncustomElements.define('acme-shelf', Shelf);\n");
  const r = await renderedLit(dir, {}, ['chip', 'shelf'], { locate: (n) => join(at, `${n}.js`), chromePath: CHROME });
  const names = Object.keys(r.sheets);
  assert.equal(names.length, 1, JSON.stringify(r.failed));
  assert.match(r.sheets[names[0]], /rgb\(1, 2, 3\)/);
  const drawn = r.markup.chip + r.markup.shelf;
  assert.equal(drawn.split(`data-dse-adopted="${names[0]}"`).length - 1, 3, 'its own drawing, and the two in the shelf');
  assert.doesNotMatch(drawn, /unused-1/, 'never written in a drawing');
  assert.match(r.markup.shelf, /padding: 7px/, 'a short one stays where it is');

  // The page's own code, over the drawings as it puts them in.
  const start = readFileSync(join(ENGINE, 'templates', 'control-center', 'js', '00-start.js'), 'utf8');
  const code = start.slice(start.indexOf('  var SHEET_TEXT = {}'), start.indexOf('  // The page\'s data: set by its data file'));
  const page = `<!doctype html><body><div id="at"></div><script>self.CC_DATA = ${JSON.stringify({ sheets: packSheets(r.sheets) }).replace(/</g, '\\u003c')}; var DATA; ${code}\ndocument.getElementById('at').innerHTML = ${JSON.stringify(r.markup.shelf).replace(/</g, '\\u003c')};</script></body>`;
  const { wsUrl, kill } = await launchChrome(CHROME);
  try {
    const { send, close } = await connectCDP(wsUrl);
    const { sessionId } = await openPage(send, 'data:text/html;base64,' + Buffer.from(page).toString('base64'));
    const chips = "[...document.querySelector('acme-shelf').shadowRoot.querySelectorAll('acme-chip')]";
    await waitForTrue(send, sessionId, `!!document.querySelector('acme-shelf')?.shadowRoot && ${chips}.every((c) => c.shadowRoot)`);
    const { result } = await send('Runtime.evaluate', { expression: `JSON.stringify(${chips}.map((c) => getComputedStyle(c.shadowRoot.querySelector('p')).color))`, returnByValue: true }, sessionId);
    assert.deepEqual(JSON.parse(result.value), ['rgb(1, 2, 3)', 'rgb(1, 2, 3)']);
    // One whose own style fixes it to the window: the stage reads where it sits as soon as it is put there.
    const fixed = '<acme-tray><template shadowrootmode="open"><style>:host { position: fixed; inset: 0; }</style><slot></slot></template>Books</acme-tray>';
    const read = async (attach) => (await send('Runtime.evaluate', { expression: `(() => { const at = document.getElementById('at'); at.innerHTML = ${JSON.stringify(fixed)}; ${attach ? 'attachShadows(at);' : ''} return getComputedStyle(at.firstElementChild).position; })()`, returnByValue: true }, sessionId)).result.value;
    assert.equal(await read(false), 'static');
    assert.equal(await read(true), 'fixed');
    const stage = readFileSync(join(ENGINE, 'templates', 'control-center', 'js', '33-a-component-the-build-went-through-with.js'), 'utf8');
    assert.ok(stage.indexOf('attachShadows(preview)') > 0 && stage.indexOf('attachShadows(preview)') < stage.indexOf("ecs.position === 'fixed'"), 'before it is asked');
    close();
  } finally { kill(); }
});

test('a rule many sheets share is written once, and each sheet is what it was', () => {
  const reset = '*{margin:0}.tile{color:red}', sheets = { a: `${reset}@media (min-width: 40em){.a{top:0}}`, b: `${reset}.b::after{content:"}"}/* end */`, c: reset, none: '' };
  const packed = packSheets(sheets);
  for (const n of Object.keys(sheets)) assert.equal(sheetText(packed, n), sheets[n], n);
  assert.equal(new Set(packed.rules).size, packed.rules.length, 'no rule twice');
  assert.deepEqual(packed.of.c, [0, 2], 'the two they all have, as one run');
  assert.equal(sheetText(packed, 'not there'), '');
});
