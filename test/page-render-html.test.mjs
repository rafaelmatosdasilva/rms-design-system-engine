// A prototype written as an HTML page over a system of web components that arrives already built (a published package):
// drawn with the package's own code, its scripts run, and what sits inside a component's shadow root judged as a person
// meets it. An invented system (Acme).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findChrome } from '../lib/cdp.mjs';
import { htmlPageElement, stressPage } from '../lib/page-render.mjs';
import { checkPage, pageContext, pageSystem } from '../lib/page-check.mjs';
import { budget, tempDir } from './helpers.mjs';

const TOOLS = join(dirname(dirname(fileURLToPath(import.meta.url))), 'test', '.lit-tools', 'node_modules');
const CHROME = findChrome({ playwright: true });
const READY = CHROME && typeof WebSocket !== 'undefined' && existsSync(join(TOOLS, 'vite')) ? false : 'no Chrome, or no Lit build tools (npm ci --prefix test/.lit-tools)';

const HIDDEN = 'position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap';
const PARTS = {
  'acme-switch': `/**
 * Turns one setting on or off.
 * @useWhen A choice that applies at once
 * @dontUse For picking several rows of a table
 */
export class AcmeSwitch extends HTMLElement {
  connectedCallback() {
    this.attachShadow({ mode: 'open' }).innerHTML = '<style>input,.said{${HIDDEN}}label{display:block;width:48px;height:24px;background:#357}</style><input type="checkbox" id="f"><label for="f"><span class="said">' + this.getAttribute('label') + '</span></label>';
  }
}
customElements.define('acme-switch', AcmeSwitch);`,
  'acme-field': `/** One line of text. */
export class AcmeField extends HTMLElement {
  connectedCallback() { this.attachShadow({ mode: 'open' }).innerHTML = '<style>input{height:32px}</style><label>' + this.getAttribute('label') + ' <input type="text"></label>'; }
}
customElements.define('acme-field', AcmeField);`,
  'acme-button': `/** The action of a page. */
export class AcmeButton extends HTMLElement {
  connectedCallback() { this.attachShadow({ mode: 'open' }).innerHTML = '<style>button{height:32px;min-width:80px}</style><button type="button"><slot></slot></button>'; }
}
customElements.define('acme-button', AcmeButton);`,
};
const system = (page) => {
  const dir = tempDir('page-html-'), at = (n) => join(dir, 'packages', 'web', n);
  symlinkSync(TOOLS, join(dir, 'node_modules'), 'dir');
  for (const [n, code] of Object.entries(PARTS)) { mkdirSync(at(n), { recursive: true }); writeFileSync(join(at(n), `${n}.js`), code); writeFileSync(join(at(n), `${n}.d.ts`), 'export {};\n'); }
  mkdirSync(join(dir, 'prototypes'));
  writeFileSync(join(dir, 'prototypes', 'Settings.html'), page);
  return dir;
};
const FILES = Object.fromEntries(Object.keys(PARTS).map((n) => [n, `packages/web/${n}/${n}.js`]));
const PAGE = `<!doctype html>
<html lang="en" data-theme="acme">
<head><meta charset="utf-8"><title>Settings</title></head>
<body>
  <main>
    <h1>Settings</h1>
    <acme-field label="Name"></acme-field>
    <acme-switch label="Weekly summary of everything new"></acme-switch>
    <acme-button id="save">Save</acme-button>
    <acme-button>Cancel</acme-button>
    <p id="said"></p>
  </main>
  <script type="application/json">{ "not": "run" }</script>
  <script type="module">document.getElementById('save').addEventListener('click', () => { document.getElementById('said').textContent = 'Saved'; });</script>
</body>
</html>`;

test("an HTML page becomes one element: its body, its theme and the scripts a browser would run, never its data", () => {
  const code = htmlPageElement(PAGE);
  assert.match(code, /Weekly summary/);
  assert.match(code, /data-theme/);
  assert.match(code, /'Saved'/);
  assert.doesNotMatch(code, /not\\?": \\?"run/);
  assert.doesNotMatch(code, /<title>/);
});

test('an HTML page of published web components is drawn, its scripts run, and its parts judged inside their shadow roots', { skip: READY, timeout: budget(180000) }, async () => {
  const r = await stressPage(system(PAGE), {}, 'prototypes/Settings.html', { components: FILES });
  assert.ok(!r.why, r.why);
  assert.deepEqual(r.findings, [], 'words kept for a screen reader are not cut, and a switch is tapped on its label');
  const by = Object.fromEntries(r.interactions.map((i) => [i.by, i]));
  assert.equal(by.Name?.takes, true, JSON.stringify(r.interactions));
  assert.equal(by.Save?.changed, true, 'the page\'s own script ran');
  assert.equal(by['Weekly summary of everything new']?.changed, true, 'named by its label, and ticked');
  assert.equal(by.Cancel?.changed, false, 'a control nothing listens to is still found');
});

test('what the code says a component is for reaches the page\'s context, and a whole HTML document is no mistake', async () => {
  const root = system(PAGE), catalog = { components: Object.fromEntries(Object.keys(PARTS).map((n) => [n, { props: {} }])) };
  const page = await pageSystem(root, {}, catalog), ctx = await pageContext(root, {}, page);
  assert.ok(Object.values(page.components).every((c) => c.published), 'known as already built');
  const one = ctx.components['acme-switch'] ?? Object.values(ctx.components).find((c) => /one setting/.test(c.purpose ?? ''));
  assert.match(one.purpose, /Turns one setting on or off/);
  assert.match(one.notFor, /picking several rows of a table/);
  const found = checkPage('prototypes/Settings.html', PAGE, page, { context: ctx });
  assert.deepEqual(JSON.stringify(found.findings ?? found).match(/<(html|head|meta|title|body|script)>/g), null);
});
