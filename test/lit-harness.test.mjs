// A design system's Lit components drawn with the project's own Lit, in a real browser.
//
// The Lit tests use the build a Lit project has installed, laid in a gitignored folder as CI does:
//   npm ci --prefix test/.lit-tools
import { SLOT_CASE } from '../lib/component-harness.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startLitHarness, renderedLit, litBuild, harnessModule, registeredTag, kebab } from '../lib/lit-harness.mjs';
import { renderedInGroups } from '../lib/component-harness.mjs';
import { scanned } from '../lib/react-stories.mjs';
import { codeComponents } from '../lib/component-source.mjs';
import { findChrome, launchChrome, connectCDP, openPage, waitForTrue } from '../lib/cdp.mjs';
import { budget, tempDir } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const FIXTURE = join(ENGINE, 'test', 'fixtures', 'acme-lit');
const TOOLS = join(ENGINE, 'test', '.lit-tools', 'node_modules');
const CHROME = findChrome({ playwright: true });
const READY = CHROME && typeof WebSocket !== 'undefined' && existsSync(join(TOOLS, 'vite')) && existsSync(join(TOOLS, 'lit'))
  ? false : 'no Chrome, or no Lit build tools (npm ci --prefix test/.lit-tools)';

// Acme, an invented Lit system, with its packages installed.
const acme = (prefix) => {
  const dir = tempDir(prefix);
  cpSync(FIXTURE, dir, { recursive: true });
  symlinkSync(TOOLS, join(dir, 'node_modules'), 'dir');
  return dir;
};
const CFG = { name: 'Acme', paths: { themeCSS: 'src/styles/tokens.css' } };
const FILES = { 'acme-button': 'acme-button.ts', 'acme-chip': 'acme-chip.js', 'acme-switch': 'acme-switch.component.ts' };
const locate = (dir) => (n) => (FILES[n] ? join(dir, 'src', 'components', FILES[n]) : null);

test('a project with no Lit of its own is said so, and nothing is drawn by the engine', async () => {
  const r = await litBuild(tempDir('lit-none-'));
  assert.match(r.why, /no Lit installed|packages are not installed/);
  assert.equal(r.vite, undefined);
});

test('the page carries the markers every check already reads, and sets each value as a property', () => {
  const mod = harnessModule([{ name: 'chip', slug: 'chip', file: '/src/chip.ts', exportName: 'Chip', tag: 'acme-chip', cases: [{ label: 'default', props: { selected: true } }] }], ['/src/styles/tokens.css']);
  assert.doesNotThrow(() => new Function(mod.replace(/^import .*$/gm, '').replace(/\bawait\b/g, '')), 'the page module parses');
  for (const m of [/data-dse-component/, /data-dse-case/, /window\.__dseHarnessReady = true/, /window\.__dseHarnessFailed/, /import "\/src\/styles\/tokens\.css"/, /dsePut\(el, k, v\)/, /asWritten\(el, k, v\)/]) assert.match(mod, m);
  assert.equal(kebab('IconButton'), 'icon-button');
});

test('a tag another file registers is the one it is drawn as', () => {
  assert.equal(registeredTag(join(FIXTURE, 'src', 'components', 'acme-switch.component.ts'), 'acme-switch.component'), 'acme-switch');
  assert.equal(registeredTag(join(FIXTURE, 'src', 'components', 'acme-button.ts'), 'acme-button'), null);
});

test('every way a Lit library writes a component is drawn by its own Lit: decorators, static properties, a tag defined elsewhere', { skip: READY, timeout: budget(300000) }, async () => {
  const dir = acme('lit-real-');
  const names = codeComponents(dir, CFG).map((c) => c.name).sort();
  assert.deepEqual(names, ['acme-button', 'acme-chip', 'acme-switch']);
  const h = await startLitHarness(dir, CFG, names, { locate: locate(dir) });
  assert.ok(h.url, h.why);
  const browser = await launchChrome(CHROME, { tmpPrefix: 'dse-lit-' });
  try {
    const { send } = await connectCDP(browser.wsUrl);
    const { sessionId } = await openPage(send, h.url);
    assert.ok(await waitForTrue(send, sessionId, 'window.__dseHarnessReady === true', { attempts: 1200, intervalMs: 50, tolerateErrors: true }), 'the page settled');
    const inPage = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId)).result?.value;
    assert.deepEqual(JSON.parse(await inPage('JSON.stringify(window.__dseHarnessFailed)')), [], 'every component drew');
    assert.deepEqual(JSON.parse(await inPage(`JSON.stringify([...document.querySelectorAll('[data-dse-component]')].map((s) => s.getAttribute('data-dse-component')))`)), names);
    // Each case is the code's own options: tone loud and quiet, set as a property and reflected by Lit.
    const tones = JSON.parse(await inPage(`JSON.stringify([...document.querySelectorAll('[data-dse-component="acme-button"] acme-button')].map((b) => b.getAttribute('tone')))`));
    assert.ok(tones.includes('loud') && tones.includes('quiet'), `both tones drawn: ${tones}`);
    // The project's own token, through the shadow root, as the browser resolves it: what parity reads.
    assert.equal(await inPage(`getComputedStyle(document.querySelector('acme-button').shadowRoot.querySelector('.acmeButton')).height`), '36px');
    // What a person puts in it: the button says its name.
    assert.equal(await inPage(`document.querySelector('acme-button').textContent.trim()`), 'Acme Button');
    // The switch's tag was defined in another file, and the component behaves: a click switches it.
    assert.equal(await inPage(`(async () => { const s = document.querySelector('acme-switch'); const b = s.shadowRoot.querySelector('button'); b.click(); await s.updateComplete; return b.getAttribute('aria-checked'); })()`), 'true');
  } finally { browser.kill(); await h.close(); }
});

test('a control whose words come through a named slot is drawn with words in it, and a slot for a picture is left empty', { skip: READY, timeout: budget(300000) }, async () => {
  const dir = acme('lit-slots-');
  writeFileSync(join(dir, 'src', 'components', 'acme-fold.js'), `import { LitElement, html } from 'lit';
export class AcmeFold extends LitElement {
  static properties = { open: { type: Boolean } };
  render() { return html\`<button aria-expanded=\${this.open ? 'true' : 'false'}><slot name="icon"></slot><slot name="header"></slot></button><div><slot name="note"></slot></div>\`; }
}
customElements.define('acme-fold', AcmeFold);
`);
  const h = await startLitHarness(dir, CFG, ['acme-fold'], { locate: () => join(dir, 'src', 'components', 'acme-fold.js') });
  assert.ok(h.url, h.why);
  const browser = await launchChrome(CHROME, { tmpPrefix: 'dse-lit-' });
  try {
    const { send } = await connectCDP(browser.wsUrl);
    const { sessionId } = await openPage(send, h.url);
    assert.ok(await waitForTrue(send, sessionId, 'window.__dseHarnessReady === true', { attempts: 1200, intervalMs: 50, tolerateErrors: true }), 'the page settled');
    const got = (await send('Runtime.evaluate', { expression: `JSON.stringify([...document.querySelector('acme-fold').children].map((e) => [e.slot, e.textContent]))`, returnByValue: true }, sessionId)).result.value;
    assert.deepEqual(JSON.parse(got), [['header', 'Acme Fold']]);
  } finally { browser.kill(); await h.close(); }
});

test('the control center gets each case as Lit drew it: a declarative shadow root with its styles inside', { skip: READY, timeout: budget(300000) }, async () => {
  const dir = acme('lit-rendered-');
  const r = await renderedLit(dir, CFG, ['acme-button', 'acme-chip'], { locate: locate(dir), max: 4 });
  assert.equal(r.why, undefined, r.why);
  assert.deepEqual(r.failed, []);
  const button = r.markup['acme-button'];
  assert.match(button, /^<acme-button\b/);
  assert.match(button, /<template shadowrootmode="open">/, 'its shadow root kept, so a page draws it without running Lit');
  assert.match(button, /<style data-dse-adopted="">[^<]*\.acmeButton/, 'the styles Lit adopted are inside it');
  assert.ok((r.cases['acme-button'] ?? []).length >= 2, 'each case is kept');
});

test('the control center attaches a declarative shadow root wherever it puts one, which innerHTML alone leaves inert', { skip: CHROME && typeof WebSocket !== 'undefined' ? false : 'no Chrome', timeout: budget(120000) }, async () => {
  const start = readFileSync(join(ENGINE, 'templates', 'control-center', 'js', '00-start.js'), 'utf8');
  const fn = /function attachShadows\(root\) \{[\s\S]*?\n {2}\}\n/.exec(start)?.[0];
  assert.ok(fn, 'the page attaches them itself');
  const browser = await launchChrome(CHROME, { tmpPrefix: 'dse-lit-dsd-' });
  try {
    const { send } = await connectCDP(browser.wsUrl);
    const { sessionId } = await openPage(send, 'about:blank');
    const r = (await send('Runtime.evaluate', { returnByValue: true, expression: `(() => {
      ${fn}
      const box = document.createElement('div'); document.body.append(box);
      box.innerHTML = '<acme-chip><template shadowrootmode="open"><style>span{color:rgb(1, 2, 3)}</style><span>in</span></template>out</acme-chip>';
      const before = !!box.firstChild.shadowRoot;
      attachShadows(box);
      const host = box.firstChild;
      return JSON.stringify({ before, after: !!host.shadowRoot, color: host.shadowRoot && getComputedStyle(host.shadowRoot.querySelector('span')).color, light: host.textContent });
    })()` }, sessionId)).result.value;
    const v = JSON.parse(r);
    assert.equal(v.before, false, 'innerHTML leaves it inert');
    assert.equal(v.after, true);
    assert.equal(v.color, 'rgb(1, 2, 3)', 'its styles apply inside it');
    assert.equal(v.light, 'out', 'and what a person put in stays in its light');
  } finally { browser.kill(); }
});

// A Web Component written with no library: watched attributes set by their own name, a class found by its tag.
test('a plain Web Component\'s watched attributes are set as attributes, under their own names', () => {
  const mod = harnessModule([{ name: 'tag', slug: 'tag', kind: 'web component', file: '/src/tag.js', exportName: 'Tag', tag: 'acme-tag', attrs: { tone: 'tone', closeLabel: 'close-label' }, cases: [{ label: 'loud', props: { tone: 'loud', closeLabel: 'Close' } }] }]);
  assert.match(mod, /const k = \(g\.attrs && g\.attrs\[k0\]\) \|\| k0/);
  assert.match(mod, /customElements\.get\(g\.tag\)/, 'a class it exports nothing of is found by its tag');
});

test('a Web Component written with no library is drawn by the project\'s own Vite, with no Lit needed', { skip: READY, timeout: budget(300000) }, async () => {
  const { mkdirSync, writeFileSync } = await import('node:fs');
  const dir = tempDir('wc-real-');
  mkdirSync(join(dir, 'src', 'components'), { recursive: true });
  symlinkSync(TOOLS, join(dir, 'node_modules'), 'dir');
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'acme-wc', private: true, type: 'module' }));
  writeFileSync(join(dir, 'src', 'components', 'acme-tag.js'), `class AcmeTag extends HTMLElement {
  static get observedAttributes() { return ['tone']; }
  constructor() { super(); this.attachShadow({ mode: 'open' }); }
  connectedCallback() { this.render(); }
  attributeChangedCallback() { this.render(); }
  render() { this.shadowRoot.innerHTML = \`<style>:host { display: inline-block } .tag { padding: 4px 8px }</style><span class="tag" data-tone="\${this.getAttribute('tone') ?? 'quiet'}"><slot></slot></span>\`; }
}
customElements.define('acme-tag', AcmeTag);`);
  const names = codeComponents(dir, {}).map((c) => c.name);
  assert.deepEqual(names, ['acme-tag'], 'read as a component, though nothing imports a library');
  const h = await startLitHarness(dir, {}, names, { locate: (n) => (n === 'acme-tag' ? join(dir, 'src', 'components', 'acme-tag.js') : null) });
  assert.ok(h.url, h.why);
  const browser = await launchChrome(CHROME, { tmpPrefix: 'dse-wc-' });
  try {
    const { send } = await connectCDP(browser.wsUrl);
    const { sessionId } = await openPage(send, h.url);
    assert.ok(await waitForTrue(send, sessionId, 'window.__dseHarnessReady === true', { attempts: 1200, intervalMs: 50, tolerateErrors: true }), 'the page settled');
    const inPage = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId)).result?.value;
    assert.deepEqual(JSON.parse(await inPage('JSON.stringify(window.__dseHarnessFailed)')), [], 'it drew');
    assert.equal(await inPage(`document.querySelector('acme-tag').shadowRoot.querySelector('.tag') ? 'drawn' : 'empty'`), 'drawn');
  } finally { browser.kill(); await h.close(); }
});

test('a native popover that is open is kept as an open one, and its styles with it', { skip: READY, timeout: budget(300000) }, async () => {
  const { mkdirSync, readFileSync, writeFileSync } = await import('node:fs');
  const dir = tempDir('wc-popover-');
  mkdirSync(join(dir, 'src', 'components'), { recursive: true });
  symlinkSync(TOOLS, join(dir, 'node_modules'), 'dir');
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'acme-wc', private: true, type: 'module' }));
  writeFileSync(join(dir, 'src', 'components', 'acme-hint.js'), `class AcmeHint extends HTMLElement {
  static get observedAttributes() { return ['open']; }
  constructor() { super(); this.attachShadow({ mode: 'open' }); this.shadowRoot.innerHTML = '<style>.hint:popover-open { padding: 4px }</style><div class="hint" popover="auto"><slot>Words</slot></div>'; }
  get open() { return this.hasAttribute('open'); }
  set open(v) { this.toggleAttribute('open', v); }
  connectedCallback() { this.shadowRoot.querySelector('.hint').ontoggle = (e) => { if (e.newState === 'closed') this.open = false; }; this.sync(); }
  attributeChangedCallback() { this.sync(); }
  sync() { const p = this.shadowRoot.querySelector('.hint'); if (this.isConnected && p.matches(':popover-open') !== this.open) p.togglePopover(this.open); }
}
customElements.define('acme-hint', AcmeHint);`);
  // Another beside it: a popover of this kind closes the one open before it, on a page with both.
  writeFileSync(join(dir, 'src', 'components', 'acme-note.js'), readFileSync(join(dir, 'src', 'components', 'acme-hint.js'), 'utf8').replaceAll('AcmeHint', 'AcmeNote').replaceAll('acme-hint', 'acme-note'));
  const r = await renderedLit(dir, {}, ['acme-hint', 'acme-note'], { locate: (n) => join(dir, 'src', 'components', `${n}.js`), max: 4 });
  const panel = (label) => r.cases['acme-hint'].find((c) => c.label === label).markup.match(/<div class="hint"[^>]*>/)[0];
  assert.match(panel('default'), / popover="auto"/, 'a closed one stays closed');
  assert.match(panel('open=true'), /data-dse-popover-open/);
  assert.doesNotMatch(panel('open=true'), / popover="/, 'an open one shows where the markup is put');
  assert.match(r.markup['acme-hint'], /\.hint\[data-dse-popover-open\]/);
});

// A page for one component draws it and what it nests, followed in turn. The scope was worked out for Vue and React
// alone, and a class component's build read the name asked for by itself: a page for a component that holds another
// drew the one named and left the other to its source. Measured on a real build before the fix: 1 of 1 drawn, where
// the same page now draws 2 of 2.
test('a page for one Web Component draws what it nests too, as a Vue or a React page does', { skip: READY, timeout: budget(600000) }, async () => {
  const { mkdirSync, writeFileSync } = await import('node:fs');
  const { spawnSync } = await import('node:child_process');
  const dir = tempDir('wc-scope-');
  mkdirSync(join(dir, 'src', 'components'), { recursive: true });
  mkdirSync(join(dir, 'src', 'styles'), { recursive: true });
  symlinkSync(TOOLS, join(dir, 'node_modules'), 'dir');
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'acme-wc', private: true, type: 'module' }));
  writeFileSync(join(dir, 'ds-config.json'), JSON.stringify({ paths: { themeCSS: 'src/styles/tokens.css', plugins: [], pluginCSS: [] } }, null, 2));
  writeFileSync(join(dir, 'src', 'styles', 'tokens.css'), ':root { --acme-accent: #2563eb; }\n.acmeTag { padding: 4px; }\n.acmeIcon { width: 16px; }\n');
  writeFileSync(join(dir, 'src', 'components', 'acme-icon.js'), `/** A small icon. */
class AcmeIcon extends HTMLElement {
  constructor() { super(); this.attachShadow({ mode: 'open' }); }
  connectedCallback() { this.shadowRoot.innerHTML = \`<span class="acmeIcon"></span>\`; }
}
customElements.define('acme-icon', AcmeIcon);`);
  writeFileSync(join(dir, 'src', 'components', 'acme-tag.js'), `/** A small label for a status. */
class AcmeTag extends HTMLElement {
  constructor() { super(); this.attachShadow({ mode: 'open' }); }
  connectedCallback() { this.shadowRoot.innerHTML = \`<span class="acmeTag"><acme-icon></acme-icon><slot></slot></span>\`; }
}
customElements.define('acme-tag', AcmeTag);`);
  const r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center', '--no-a11y-bake', '--component', 'acme-tag'],
    { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1', CHROME_PATH: CHROME }, timeout: budget(540000) });
  const out = `${r.stdout}${r.stderr}`;
  assert.match(out, /2 of 2 Lit components drawn with the project's own Lit/, `the page draws the component and what it nests: ${out.slice(-700)}`);
});

test('one that holds other components is drawn with what its own story puts in it, and a button keeps its words', { skip: READY, timeout: budget(300000) }, async () => {
  const dir = acme('lit-stories-'), at = join(dir, 'src', 'components', 'shelf');
  mkdirSync(at);
  writeFileSync(join(at, 'shelf.ts'), `import { LitElement, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
@customElement('acme-shelf')
export class AcmeShelf extends LitElement {
  @property({ type: Boolean, reflect: true }) flush = false;
  @property({ reflect: true }) value = '';
  render() { return html\`<div role="list"><slot></slot></div>\`; }
}
`);
  writeFileSync(join(at, 'tile.ts'), `import { LitElement, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
@customElement('acme-tile')
export class AcmeTile extends LitElement {
  @property({ attribute: false }) heading = '';
  render() { return html\`<b>\${this.heading}</b><slot></slot>\`; }
}
`);
  // A package only the story asks for, built on Lit too.
  mkdirSync(join(dir, 'src', 'node_modules', 'acme-rows'), { recursive: true });
  writeFileSync(join(dir, 'src', 'node_modules', 'acme-rows', 'package.json'), JSON.stringify({ name: 'acme-rows', version: '1.0.0', type: 'module', main: 'index.js' }));
  writeFileSync(join(dir, 'src', 'node_modules', 'acme-rows', 'index.js'), "import { html } from 'lit';\nimport { directive, Directive } from 'lit/directive.js';\nconst say = directive(class extends Directive { render(x) { return x; } });\nexport const row = (x) => html`<acme-tile>${say(x)}</acme-tile>`;\n");
  // Its prefix filled in, an addon that is not installed, and an option the case has to say itself.
  writeFileSync(join(at, 'shelf.stories.ts'), `import { html } from 'lit';
import { action } from 'storybook/actions';
import { row } from 'acme-rows';
import styles from './gone.scss?lit';
import './shelf';
import './tile';
const prefix = 'acme';
export default { title: 'Shelf', args: { value: 'two' } };
export const Default = { args: { first: 1 }, argTypes: { first: { mapping: { 1: 'One' } } }, render: ({ first, value }) => html\`<style>\${styles}</style>
  <acme-shelf class="mine" flush value="\${value}" @change=\${action('change')}><acme-tile .heading=\${first}>first</acme-tile>\${row('second')}</acme-shelf>\` };
`);
  writeFileSync(join(dir, 'src', 'components', 'acme-button.stories.ts'), `import { html } from 'lit';
import './acme-button';
export default { title: 'Button' };
export const Default = { render: () => html\`<acme-button>Send</acme-button>\` };
`);
  const files = { 'acme-shelf': join(at, 'shelf.ts'), 'acme-button': join(dir, 'src', 'components', 'acme-button.ts') };
  const r = await renderedLit(dir, CFG, Object.keys(files), { locate: (n) => files[n], max: 4 });
  assert.equal(r.why, undefined, r.why);
  assert.deepEqual(r.failed, []);
  const first = r.cases['acme-shelf'][0].markup;
  assert.match(first, /^<acme-shelf value="two">/, 'what the story sets, but for a switch, which is the case\'s to say');
  assert.equal(first.match(/<acme-tile/g).length, 2);
  assert.match(first, /<b>One<\/b>/, 'a property the story sets on a part reaches it');
  assert.ok(r.cases['acme-shelf'].some((c) => /^<acme-shelf[^>]* flush/.test(c.markup) && /second/.test(c.markup)), 'and each case has the parts');
  assert.deepEqual(r.given['acme-shelf'][r.cases['acme-shelf'][0].label].left, ['children'], 'so the code beside it says there is more');
  assert.match(r.markup['acme-button'], />Acme Button<\/acme-button>$/);
});

test('one place filled keeps what its story puts in the others, and an attribute says the prop it is', { skip: READY, timeout: budget(120000) }, async () => {
  const dir = acme('lit-places-'), at = join(dir, 'src', 'components');
  writeFileSync(join(at, 'note.ts'), `import { LitElement, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
@customElement('acme-go')
export class AcmeGo extends LitElement { connectedCallback() { if (!this.hasAttribute('slot')) this.setAttribute('slot', 'action'); super.connectedCallback(); } render() { return html\`<b><slot></slot></b>\`; } }
@customElement('acme-note')
export class AcmeNote extends LitElement {
  @property({ attribute: 'go-label' }) goLabel = '';
  render() { return html\`<div title=\${this.goLabel}><slot name="heading"></slot><slot></slot><slot name="action"></slot></div>\`; }
}
`);
  writeFileSync(join(at, 'note.stories.ts'), "import { html } from 'lit';\nimport './note';\nexport default { title: 'Note' };\nexport const Default = { render: () => html`<acme-note go-label=\"Tools\">Words<acme-go>Go</acme-go></acme-note>` };\n");
  const r = await renderedLit(dir, CFG, ['acme-note'], { locate: () => join(at, 'note.ts'), max: 4, playground: { max: 4 }, cases: { 'acme-note': [{ label: 'heading filled', bare: true, props: {}, slots: { heading: 'Mine' }, holes: ['children'] }, { label: 'action filled', bare: true, props: {}, slots: { action: 'Mine' }, holes: ['children'] }] } });
  assert.equal(r.why, undefined, r.why);
  const all = Object.fromEntries([...r.cases['acme-note'], ...r.aside['acme-note']].map((c) => [c.label, c.markup]));
  assert.match(all['slot heading worded'], /slot="heading">Sample text[\s\S]*Words|Words[\s\S]*slot="heading">Sample text/);
  assert.match(all['slot heading worded'], /<acme-go/, 'the action stays');
  assert.doesNotMatch(all['slot action worded'], /<acme-go/, 'what is put in its place takes its place');
  assert.match(all['heading filled'], /<acme-go/); assert.doesNotMatch(all['action filled'], /<acme-go/);
  const given = r.given['acme-note'][r.cases['acme-note'][0].label].props;
  assert.equal(given.goLabel, 'Tools'); assert.ok(!('go-label' in given));
});

test("one Figma gives a text its code has no prop for is drawn with its story's content, never as an empty box", { skip: READY, timeout: budget(120000) }, async () => {
  const dir = acme('lit-worded-'), at = join(dir, 'src', 'components');
  writeFileSync(join(at, 'tray.ts'), `import { LitElement, html, css } from 'lit';
import { customElement, property } from 'lit/decorators.js';
@customElement('acme-tray')
export class AcmeTray extends LitElement {
  static styles = css\`div { padding: 8px; background: #eee; }\`;
  @property({ type: Boolean, reflect: true }) open = false;
  render() { return html\`<div><slot></slot></div>\`; }
}
@customElement('acme-tray-title')
export class AcmeTrayTitle extends LitElement { render() { return html\`<b><slot></slot></b>\`; } }
`);
  writeFileSync(join(at, 'tray.stories.ts'), `import { html } from 'lit';
import './tray';
export default { title: 'Tray' };
export const Default = { render: () => html\`<acme-tray aria-label="Shelf"><acme-tray-title>Books</acme-tray-title></acme-tray>\` };
`);
  const propsSnap = { Tray: { properties: { 'Label#1:2': { type: 'TEXT', defaultValue: 'Label' }, Open: { type: 'VARIANT', defaultValue: 'True', variantOptions: ['True', 'False'] } } } };
  const r = await renderedLit(dir, CFG, ['Tray'], { locate: () => join(at, 'tray.ts'), propsSnap, max: 4, playground: { max: 0 } });
  assert.equal(r.why, undefined, r.why);
  assert.ok(r.cases.Tray.length > 1);
  for (const c of r.cases.Tray) assert.match(c.markup, /Books/, c.label);
  const places = r.aside.Tray.find((c) => c.label === SLOT_CASE).markup;
  assert.match(places, /^<acme-tray[^>]*aria-label="Shelf"[\s\S]*data-dse-slot="default"/, 'its places marked with what its story puts on it');
  assert.doesNotMatch(places, /Books/);
});

test('a field filled in one place keeps the label it opens with, and is kept once what it does a moment later is done', { skip: READY, timeout: budget(120000) }, async () => {
  const dir = acme('lit-label-kept-'), at = join(dir, 'src', 'components');
  writeFileSync(join(at, 'field.ts'), `import { LitElement, html } from 'lit';
import { customElement } from 'lit/decorators.js';
@customElement('acme-field')
export class AcmeField extends LitElement {
  firstUpdated() { const mark = (n) => setTimeout(() => { this.shadowRoot.querySelector('p').classList.add('late-' + n); if (n < 4) mark(n + 1); }, 150); mark(1); }
  render() { return html\`<label><slot name="label"></slot></label><input><p><slot name="hint"></slot></p>\`; }
}
`);
  const r = await renderedLit(dir, CFG, ['acme-field'], { locate: () => join(at, 'field.ts'), max: 2, playground: { max: 0 } });
  assert.equal(r.why, undefined, r.why);
  assert.match(r.markup['acme-field'], /<span slot="label">Acme Field<\/span>/);
  const by = Object.fromEntries(r.aside['acme-field'].map((c) => [c.label, c.markup]));
  assert.match(by['slot hint worded'], /<span slot="label">Acme Field<\/span>/, 'the label stays');
  assert.match(by['slot hint marked'], /<span slot="label">Acme Field<\/span>/);
  assert.doesNotMatch(by['slot label worded'], /Acme Field/, 'what is put in its place takes its place');
  for (const m of [r.markup['acme-field'], ...Object.values(by)]) assert.match(m, /late-1 late-2 late-3 late-4/, 'nothing is kept half done');
});

test('a button that says what is put in it is given no second name in the slot beside it', { skip: READY, timeout: budget(120000) }, async () => {
  const dir = acme('lit-said-once-'), at = join(dir, 'src', 'components');
  writeFileSync(join(at, 'head.ts'), `import { LitElement, html } from 'lit';
import { customElement } from 'lit/decorators.js';
@customElement('acme-head')
export class AcmeHead extends LitElement { render() { return html\`<button><b><slot></slot></b><slot name="note"></slot></button>\`; } }
`);
  const r = await renderedLit(dir, CFG, ['acme-head'], { locate: () => join(at, 'head.ts'), max: 2 });
  assert.equal(r.why, undefined, r.why);
  assert.doesNotMatch(r.markup['acme-head'], /slot="note"/);
});

test('a property that reads what the component draws is set once it has drawn, and one that always stops is still a fault', { skip: READY, timeout: budget(120000) }, async () => {
  const dir = acme('lit-late-');
  writeFileSync(join(dir, 'src', 'components', 'acme-pick.js'), `import { LitElement, html } from 'lit';
export class AcmePick extends LitElement {
  static properties = { row: { type: Number }, wrong: { type: Number } };
  get row() { return this.renderRoot?.querySelector('select')?.selectedIndex; }
  set row(v) { this.renderRoot.querySelector('select').selectedIndex = v; this.setAttribute('data-row', String(v)); }
  set wrong(v) { throw new Error('never set'); }
  render() { return html\`<select><option>One</option><option>Two</option></select>\`; }
}
customElements.define('acme-pick', AcmePick);`);
  const r = await renderedLit(dir, CFG, ['acme-pick'], { propsSnap: {}, locate: () => join(dir, 'src', 'components', 'acme-pick.js'), cases: { 'acme-pick': [{ label: 'second', props: { row: 1 } }, { label: 'broken', props: { wrong: 1 } }] }, onlyCases: true });
  assert.match(r.cases['acme-pick'].find((c) => c.label === 'second')?.markup ?? JSON.stringify(r.failed), /data-row="1"/);
  assert.match(JSON.stringify(r.failed), /never set/);
  assert.doesNotMatch(JSON.stringify(r.failed), /second/);
});

test("one that only has places of its own names is drawn with what its story puts in each, closed or open", { skip: READY, timeout: budget(120000) }, async () => {
  const dir = acme('lit-places-'), at = (f) => join(dir, 'src', 'components', f);
  writeFileSync(at('acme-dock.js'), `import { LitElement, html, css } from 'lit';
export class AcmeDock extends LitElement {
  static properties = { open: { type: Boolean, reflect: true }, heading: {} };
  static styles = css\`:host(:not([open])) div { opacity: 0; } div { padding: 8px; background: #eee; }\`;
  render() { return html\`<div><h2>\${this.heading}</h2><slot name="early"></slot><slot name="late"></slot></div>\`; }
}
customElements.define('acme-dock', AcmeDock);`);
  writeFileSync(at('acme-dock.stories.js'), "import { html } from 'lit';\nimport './acme-dock.js';\nexport default { title: 'Dock', args: { heading: 'Arrivals', open: true } };\nexport const Default = { render: (args) => html`<acme-dock ?open=${args.open} heading=\"${args.heading}\"><acme-dock-item slot=\"early\">Ferry</acme-dock-item><acme-dock-item slot=\"late\">Barge</acme-dock-item></acme-dock>` };\n");
  const r = await renderedLit(dir, CFG, ['acme-dock'], { propsSnap: {}, locate: () => at('acme-dock.js'), cases: { 'acme-dock': [{ label: 'default', props: { open: false } }, { label: 'open=true', props: { open: true } }] } });
  const by = Object.fromEntries(r.cases['acme-dock'].map((c) => [c.label, c.markup]));
  for (const k of ['default', 'open=true']) { assert.match(by[k], /slot="early"[^>]*>Ferry[\s\S]*slot="late"[^>]*>Barge/, `${k} ${JSON.stringify(r.failed)}`); assert.match(by[k], /Arrivals/, k); }
  assert.doesNotMatch(by.default, /^<acme-dock[^>]* open/, 'whether it is open stays the case\'s to say');
  assert.match(by['open=true'], /^<acme-dock[^>]* open/);
});
test("a list of choices is drawn with its story's, though its component names no slot for them", { skip: READY, timeout: budget(120000) }, async () => {
  const dir = acme('lit-choices-'), at = (f) => join(dir, 'src', 'components', f);
  writeFileSync(at('acme-choice.js'), `import { LitElement, html } from 'lit';
export class AcmeChoice extends LitElement {
  static properties = { label: {}, value: {}, row: { type: Number } };
  get row() { return this.renderRoot?.querySelector('select')?.selectedIndex; }
  set row(v) { this.renderRoot.querySelector('select').selectedIndex = v; this.setAttribute('data-row', String(this.row)); }
  render() { return html\`<label>\${this.label}</label><select>\${[...this.children].map((x) => html\`<option>\${x.textContent}</option>\`)}</select>\`; }
}
customElements.define('acme-choice', AcmeChoice);`);
  writeFileSync(at('acme-choice.stories.js'), "import { html } from 'lit';\nimport './acme-choice.js';\nexport default { title: 'Choice' };\nexport const Default = { render: () => html`<acme-choice label=\"Size\" value=\"\" data-wide><acme-choice-item>Small</acme-choice-item><acme-choice-item>Large</acme-choice-item></acme-choice>` };\n");
  const r = await renderedLit(dir, CFG, ['acme-choice'], { propsSnap: {}, locate: () => at('acme-choice.js'), cases: { 'acme-choice': [{ label: 'default', props: { label: 'Label' } }, { label: 'second', props: { label: 'Label', row: 1 } }, { label: 'its code', props: { label: 'Label', row: 1 }, holes: ['children'], bare: true }] } });
  const by = Object.fromEntries(r.cases['acme-choice'].map((c) => [c.label, c.markup]));
  assert.match(by.default, /<option>[\s\S]*Small[\s\S]*<option>[\s\S]*Large/, JSON.stringify(r.failed)); assert.match(by.default, />\s*(?:<!--[^>]*-->)*Label/);
  assert.match(by.second, /data-row="1"/, 'chosen among them, once they are there');
  assert.match(by['its code'], /data-row="1"/, 'and so by its code, once what it leaves out is in');
  assert.equal(r.given['acme-choice'].default.props.value, '', 'an empty value is no words, never on'); assert.equal(r.given['acme-choice'].default.props['data-wide'], true);
});

test("words given as text stand for the link a story writes itself, and content of another kind stays beside them", { skip: READY, timeout: budget(120000) }, async () => {
  const dir = acme('lit-text-'), at = (f) => join(dir, 'src', 'components', f);
  for (const [tag, cls] of [['acme-line', 'AcmeLine'], ['acme-note', 'AcmeNote']]) writeFileSync(at(`${tag}.js`), `import { LitElement, html } from 'lit';\nexport class ${cls} extends LitElement {\n  static properties = { text: {} };\n  render() { return html\`<div>\${this.text ? html\`<button>\${this.text}</button>\` : ''}<slot></slot></div>\`; }\n}\ncustomElements.define('${tag}', ${cls});`);
  const story = (tag, inside) => writeFileSync(at(`${tag}.stories.js`), `import { html } from 'lit';\nimport './${tag}.js';\nexport default { title: '${tag}' };\nexport const Default = { render: () => html\`<${tag}>${inside}</${tag}>\` };\n`);
  story('acme-line', '<a href="#">The link <acme-dot></acme-dot></a>'); story('acme-note', '<p>The body <acme-dot></acme-dot></p>');
  const cases = [{ label: 'default', props: {} }, { label: 'text="text"', props: { text: 'Text' } }];
  const r = await renderedLit(dir, CFG, ['acme-line', 'acme-note'], { propsSnap: {}, locate: (n) => at(`${n}.js`), cases: { 'acme-line': cases, 'acme-note': cases } });
  const by = (n) => Object.fromEntries(r.cases[n].map((c) => [c.label, c.markup]));
  assert.match(by('acme-line').default, /The link/, JSON.stringify(r.failed));
  assert.match(by('acme-line')['text="text"'], /Text/); assert.doesNotMatch(by('acme-line')['text="text"'], /The link/);
  assert.match(by('acme-note')['text="text"'], /The body/);
});
test("a switch for content the code takes whole never writes the word true", { skip: READY, timeout: budget(120000) }, async () => {
  const dir = acme('lit-contents-'), at = join(dir, 'src', 'components', 'blank.ts');
  writeFileSync(at, `import { LitElement, html, type TemplateResult } from 'lit';
import { customElement, property } from 'lit/decorators.js';
@customElement('acme-blank')
export class AcmeBlank extends LitElement {
  @property({ attribute: false }) picture?: TemplateResult;
  @property({ type: Boolean }) wide = false;
  render() { return html\`<div class=\${this.wide ? 'wide' : ''}>\${this.picture}<p>Nothing yet</p></div>\`; }
}
`);
  const r = await renderedLit(dir, CFG, ['Blank'], { locate: () => at, cases: { Blank: [{ label: 'on', props: { picture: true, wide: true } }, { label: 'off', props: { picture: false } }] }, onlyCases: true });
  assert.deepEqual(r.failed, [], r.why);
  const by = Object.fromEntries(r.cases.Blank.map((c) => [c.label, c.markup]));
  assert.doesNotMatch(by.on.replace(/<[^>]*>/g, ' '), /true|false/); assert.doesNotMatch(by.off.replace(/<[^>]*>/g, ' '), /true|false/);
  assert.match(by.on, /class="wide"/, 'a switch the code has is still set');
});

test('one that moves itself to the page is read in its own box', { skip: READY, timeout: budget(120000) }, async () => {
  const dir = acme('lit-notice-'), at = join(dir, 'src', 'components');
  writeFileSync(join(at, 'notice.ts'), `import { LitElement, html } from 'lit';
import { customElement } from 'lit/decorators.js';
@customElement('acme-notice')
export class AcmeNotice extends LitElement {
  firstUpdated() { if (this.parentNode !== document.body) document.body.append(this); }
  render() { return html\`<p>Saved</p>\`; }
}
`);
  const r = await renderedLit(dir, CFG, ['Notice'], { locate: () => join(at, 'notice.ts'), max: 2, playground: { max: 0 } });
  assert.deepEqual(r.failed, [], r.why);
  assert.match(r.markup.Notice, /Saved/);
});

test('one whose tag another copy of its own file took first is drawn as that tag, and a class of another name never is', { skip: READY, timeout: budget(120000) }, async () => {
  const dir = acme('lit-copies-'), at = join(dir, 'src', 'components'), put = (n, t) => writeFileSync(join(at, n), t);
  const badge = (cls) => `import { LitElement, html } from 'lit';\nexport class ${cls} extends LitElement { render() { return html\`<b>New</b>\`; } }\nif (!customElements.get('acme-badge')) customElements.define('acme-badge', ${cls});\n`;
  put('badge-copy.ts', badge('AcmeBadge')); put('badge.ts', badge('AcmeBadge')); put('ribbon.ts', badge('AcmeRibbon'));
  put('shelf.ts', "import { LitElement, html } from 'lit';\nimport { customElement } from 'lit/decorators.js';\nimport './badge-copy';\n@customElement('acme-shelf')\nexport class AcmeShelf extends LitElement { render() { return html`<acme-badge></acme-badge>`; } }\n");
  const r = await renderedLit(dir, CFG, ['Shelf', 'Badge', 'Ribbon'], { locate: (n) => join(at, `${n.toLowerCase()}.ts`), max: 2, playground: { max: 0 } });
  assert.deepEqual(r.failed, [], r.why);
  assert.match(r.markup.Badge, /^<acme-badge[\s\S]*New/);
  assert.match(r.markup.Ribbon, /^<dse-ribbon-\d+[\s\S]*New/);
});

test('a part a component writes and never imports is drawn whole, whichever components share its page', { skip: READY, timeout: budget(120000) }, async () => {
  const dir = acme('lit-beside-'), at = join(dir, 'src', 'components'), put = (n, t) => writeFileSync(join(at, n), t);
  put('ribbon.ts', "import { LitElement, html } from 'lit';\nexport class AcmeRibbon extends LitElement { render() { return html`<i>Ribbon</i>`; } }\ncustomElements.define('acme-ribbon', AcmeRibbon);\n");
  put('banner.ts', "import { LitElement, html } from 'lit';\nexport class AcmeBanner extends LitElement { render() { return html`<p>Sale</p><acme-ribbon></acme-ribbon>`; } }\ncustomElements.define('acme-banner', AcmeBanner);\n");
  const locate = (n) => join(at, `${n.toLowerCase()}.ts`);
  const r = await renderedLit(dir, CFG, ['Banner'], { locate, max: 2, among: ['Banner', 'Ribbon'] });
  assert.match(r.markup.Banner, /<acme-ribbon[^>]*><template shadowrootmode="open">[\s\S]*Ribbon/, r.why);
  assert.deepEqual(Object.keys(r.markup), ['Banner'], 'the part is loaded, and is no component of this run');
});

test('a part that stops without its whole is drawn inside it, and a class others are built from is no component', { skip: READY, timeout: budget(120000) }, async () => {
  const dir = acme('lit-parts-'), at = join(dir, 'src', 'components'), put = (n, t) => writeFileSync(join(at, n), t);
  put('layer.ts', "import { LitElement } from 'lit';\nexport abstract class Layer extends LitElement { up = false; }\n");
  put('panel.ts', "import { LitElement } from 'lit';\nexport class Panel extends LitElement { wide = false; }\n");
  put('rail.ts', "import { html } from 'lit';\nimport { customElement } from 'lit/decorators.js';\nimport { Panel } from './panel';\n@customElement('acme-rail')\nexport class AcmeRail extends Panel { say() { return 'Rooms'; } render() { return html`<nav><slot></slot></nav>`; } }\n");
  put('stop.ts', "import { LitElement, html } from 'lit';\nimport { customElement } from 'lit/decorators.js';\n@customElement('acme-stop')\nexport class AcmeStop extends LitElement { render() { return html`<b>${(this.closest('acme-rail') as any).say()}</b>`; } }\n");
  put('rail.stories.ts', "import { html } from 'lit';\nimport './rail';\nimport './stop';\nexport default { title: 'Rail' };\nexport const Default = { render: () => html`<acme-rail><acme-stop></acme-stop></acme-rail>` };\n");
  // One that holds a page's content with nothing of its own to draw, and one that puts an attribute on itself as it is made.
  put('lane.ts', "import { LitElement } from 'lit';\nimport { customElement } from 'lit/decorators.js';\n@customElement('acme-lane')\nexport class AcmeLane extends LitElement { createRenderRoot() { return this; } }\n");
  put('crumb.ts', "import { LitElement, html } from 'lit';\nimport { customElement } from 'lit/decorators.js';\n@customElement('acme-crumb')\nexport class AcmeCrumb extends LitElement { constructor() { super(); this.setAttribute('role', 'listitem'); } render() { return html`<i>Home</i>`; } }\n");
  const names = codeComponents(dir, CFG).map((c) => c.name);
  for (const n of ['layer', 'panel']) assert.ok(!names.includes(n), n);
  for (const n of ['rail', 'stop', 'lane', 'crumb']) assert.ok(names.includes(n), n);
  const r = await renderedLit(dir, CFG, ['stop', 'lane', 'crumb'], { locate: (n) => join(at, `${n}.ts`), max: 2, playground: { max: 0 } });
  assert.deepEqual(r.failed, [], r.why);
  assert.match(r.markup.stop, /^<acme-stop[\s\S]*Rooms/, 'alone, with what its whole gave it');
  assert.match(r.markup.lane, /^<acme-lane[^>]*>Lane</);
  assert.match(r.markup.crumb, /^<acme-crumb[^>]*role="listitem"[\s\S]*Home/);
});

test("the build reads the components' and their stories' files before the page asks for any", () => {
  // In a large system a package found while a story loaded had every package built again under it, and the story was
  // refused: a dialog came out empty. A small project does not show it, so what the build is told is read here.
  assert.deepEqual(scanned(['/src/a/shelf.stories.ts', '/src/a/shelf.stories.ts', '/src/(b)/tile.ts']), ['src/a/shelf.stories.ts', 'src/\\(b\\)/tile.ts'], 'from the root, each once, never as a pattern');
  for (const f of ['lit-harness.mjs', 'react-harness.mjs']) assert.match(readFileSync(new URL(`../lib/${f}`, import.meta.url), 'utf8'), /optimizeDeps: \{[^\n]*entries: scanned\([^\n]*(?:stories|story)/, f);
});

// Asked for by name in a system only its code names, a component is found by the element it defines. It was looked for as
// a class of its own name, which nobody writes, so the page that had drawn it was said to show nothing.
test('one Web Component asked for by name is checked by the element it defines', { skip: READY, timeout: budget(300000) }, async () => {
  const { mkdirSync } = await import('node:fs'), { execFile } = await import('node:child_process');
  const dir = tempDir('wc-named-');
  mkdirSync(join(dir, 'src', 'components'), { recursive: true });
  symlinkSync(TOOLS, join(dir, 'node_modules'), 'dir');
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'acme-wc', private: true, type: 'module' }));
  writeFileSync(join(dir, 'ds-config.json'), JSON.stringify({ name: 'Acme' }));
  const part = (tag, cls) => `class ${cls} extends HTMLElement {
  constructor() { super(); this.attachShadow({ mode: 'open' }); }
  connectedCallback() { this.shadowRoot.innerHTML = '<button type="button" style="min-width:60px;min-height:48px">Go</button>'; }
}
customElements.define('${tag}', ${cls});`;
  writeFileSync(join(dir, 'src', 'components', 'acme-key.js'), part('acme-key', 'AcmeKey'));
  writeFileSync(join(dir, 'src', 'components', 'acme-pad.js'), part('acme-pad', 'AcmePad'));
  const said = await new Promise((done) => execFile(process.execPath, [join(ENGINE, 'lib', 'a11y-check.mjs'), '--component', 'acme-key', '--json', '--no-axe'],
    { cwd: dir, encoding: 'utf8', timeout: budget(240000), maxBuffer: 1 << 26, env: { ...process.env, CHROME_PATH: CHROME } }, (e, o, err) => done(o + err)));
  const at = said.indexOf('\n{');
  assert.ok(at > -1, said.slice(0, 1500));
  const result = JSON.parse(said.slice(at, said.lastIndexOf('}') + 1));
  assert.equal(result.notChecked, undefined, JSON.stringify(result.notChecked));
  assert.deepEqual(Object.keys(result.measured.instances), ['acme-key']);
});

test('a large library is drawn a group a page, and read back as one', async () => {
  const names = ['a', 'b', 'c', 'd', 'e'], asked = [];
  const draw = (some) => { asked.push(some); return some[0] === 'c' ? { none: true, why: 'none of this kind' } : { markup: Object.fromEntries(some.map((n) => [n, `<acme-${n}>`])), cases: {}, sheets: { same: 'x' }, notAside: some, failed: [{ name: some[0] }], styles: ['.all{}', `.${some[0]}{}`], css: 'its own', build: 'Vite' }; };
  const r = await renderedInGroups(names, draw, { most: 2 });
  assert.deepEqual(asked, [['a', 'b'], ['c', 'd'], ['e']]);
  assert.deepEqual([Object.keys(r.markup), r.notAside, r.failed.map((f) => f.name), r.css, r.sheets, r.build, r.why], [['a', 'b', 'e'], ['a', 'b', 'e'], ['a', 'e'], '.all{}\n.a{}\n.e{}', { same: 'x' }, 'Vite', undefined], 'a style every page has is kept once, and a group with none of its kind is passed over');
  assert.equal((await renderedInGroups(names, () => ({ why: 'broke', broke: true }), { most: 2 })).broke, true, 'a page that breaks is never a part missing in silence');
  assert.equal((await renderedInGroups(['a'], (some) => ({ css: some.join() }))).css, 'a', 'a small one on one page, as it was');
});

// Every drawing stands in one page. An open side rail that looks through the document as it draws took the links of another
// component's bar out of the tab order, so that one's preview said a link no key reaches.
test('a component that looks through the document as it draws changes its own drawing and no other', { skip: READY, timeout: budget(300000) }, async () => {
  const dir = acme('lit-apart-'), at = join(dir, 'src', 'components', 'dock'); mkdirSync(at, { recursive: true });
  const el = (tag, cls, body) => `import { LitElement, html } from 'lit';\nimport { customElement, property } from 'lit/decorators.js';\n@customElement('${tag}')\nexport class ${cls} extends LitElement {\n${body}\n}\n`;
  writeFileSync(join(at, 'bar.ts'), el('acme-bar', 'AcmeBar', "  @property({ type: Boolean }) wide = false;\n  render() { return html`<slot></slot>`; }"));
  writeFileSync(join(at, 'rail.ts'), el('acme-rail', 'AcmeRail', "  @property({ type: Boolean, reflect: true }) open = true;\n  updated() { for (const a of (this.getRootNode() as Document).querySelectorAll('acme-link')) { if (this.open) a.setAttribute('tabindex', '-1'); else a.removeAttribute('tabindex'); } const one = document.querySelector('acme-link'); if (one) one.setAttribute('data-first', 'yes'); const id = document.getElementById('acme-main'); if (id) id.setAttribute('title', 'found'); }\n  render() { return html`<slot></slot>`; }"));
  writeFileSync(join(at, 'link.ts'), el('acme-link', 'AcmeLink', '  render() { return html`<a href="#one"><slot></slot></a>`; }'));
  const story = (tag, file) => writeFileSync(join(at, `${file}.stories.ts`), `import { html } from 'lit';\nimport './${file}';\nimport './link';\nexport default { title: '${file}' };\nexport const Default = { render: () => html\`<${tag}><acme-link id="acme-main">One</acme-link></${tag}>\` };\n`);
  story('acme-bar', 'bar'); story('acme-rail', 'rail');
  const files = { 'acme-bar': 'bar.ts', 'acme-rail': 'rail.ts' }, draw = (names) => renderedLit(dir, CFG, names, { locate: (n) => join(at, files[n]), chromePath: CHROME, max: 4 });
  const r = await draw(['acme-bar', 'acme-rail']), link = (n) => /<acme-link[^>]*>/.exec(r.markup[n] ?? '')?.[0];
  assert.ok(link('acme-bar') && link('acme-rail'), JSON.stringify([r.why, r.failed, r.markup]));
  assert.doesNotMatch(link('acme-bar'), /tabindex|data-first|title=/, 'reached by the keyboard, as it is on a page of its own');
  assert.match(link('acme-rail'), /tabindex="-1"/, 'what the open rail does to its own is kept'); assert.match(link('acme-rail'), /data-first/); assert.match(link('acme-rail'), /title="found"/);
  for (const c of r.cases['acme-rail'] ?? []) assert.match(c.markup, /tabindex="-1"|<acme-rail(?! open)/, c.label);
});

test('a Web Component that measures its own place keeps none of the page it is drawn on', { skip: READY, timeout: budget(120000) }, async () => {
  const dir = acme('lit-place-'), at = (f) => join(dir, 'src', 'components', f);
  writeFileSync(at('acme-mast.js'), "import { LitElement, html, css } from 'lit';\nexport class AcmeMast extends LitElement {\n  static properties = { wide: { type: Boolean, reflect: true } };\n  static styles = css`:host { display: block; height: 1400px }`;\n  connectedCallback() { super.connectedCallback(); this.style.setProperty('--mast-own-top', '40px'); }\n  firstUpdated() { this.style.setProperty('--mast-top', this.getBoundingClientRect().top + 'px'); }\n  render() { return html`<b>Mast</b>`; }\n}\ncustomElements.define('acme-mast', AcmeMast);");
  const r = await renderedLit(dir, CFG, ['acme-mast'], { propsSnap: {}, locate: () => at('acme-mast.js'), cases: { 'acme-mast': [{ label: 'default', props: {} }, { label: 'wide', props: { wide: true } }] } });
  const wide = r.cases?.['acme-mast']?.find((c) => /<acme-mast[^>]*\swide/.test(c.markup))?.markup ?? JSON.stringify(r.failed ?? r.why);
  for (const c of r.cases['acme-mast'] ?? []) assert.ok(Math.abs(parseFloat(/--mast-top:\s*(-?[\d.]+)px/.exec(c.markup)?.[1])) < 60, c.markup.slice(0, 300));   // the first, near the top of the page, too
  assert.match(wide, /--mast-own-top:\s*40px/);
});

test('a part only its story brings is ready before the whole that looks for it, as on a page', { skip: READY, timeout: budget(180000) }, async () => {
  const dir = acme('lit-parts-'), at = join(dir, 'src', 'components');
  writeFileSync(join(at, 'acme-picker.ts'), "import { LitElement, html } from 'lit';\nexport class AcmePicker extends LitElement {\n  static properties = { value: {} };\n  declare value: string;\n  chosen = '';\n  shouldUpdate(c: Map<string, unknown>) { if (c.has('value')) this.chosen = [...this.querySelectorAll('acme-pick')].find((x: any) => x.named === this.value)?.textContent ?? ''; return true; }\n  render() { return html`<p>${this.chosen || 'Choose one'}</p><slot></slot>`; }\n}\ncustomElements.define('acme-picker', AcmePicker);\n");
  writeFileSync(join(at, 'acme-pick.ts'), "import { LitElement, html } from 'lit';\nexport class AcmePick extends LitElement {\n  get named() { return this.getAttribute('value'); }\n  render() { return html`<slot></slot>`; }\n}\ncustomElements.define('acme-pick', AcmePick);\n");
  writeFileSync(join(at, 'acme-picker.stories.ts'), "import { html } from 'lit';\nimport './acme-picker';\nimport './acme-pick';\nexport default { title: 'Picker', component: 'acme-picker' };\nexport const Default = { render: () => html`<acme-picker value=\"oak\"><acme-pick value=\"oak\">Oak shelf</acme-pick></acme-picker>` };\n");
  const r = await renderedLit(dir, CFG, ['acme-picker'], { locate: () => join(at, 'acme-picker.ts'), onlyCases: true, cases: { 'acme-picker': [{ label: 'as written', props: { value: 'oak' }, slots: { default: '<acme-pick value="oak">Oak shelf</acme-pick>' }, bare: true }] } });
  assert.match(r.cases?.['acme-picker']?.[0]?.markup ?? r.why ?? JSON.stringify(r.failed), /<p>(<!--.*?-->)?Oak shelf/);
});

test('a published component that carries a piece of Lit inside it is drawn by the Lit that ships', { skip: READY, timeout: budget(120000) }, async () => {
  // Its build put Lit's own directive base in the package, in the short private names only the Lit that ships has: beside
  // the development Lit it draws nothing.
  const dir = acme('lit-published-'), at = join(dir, 'src', 'components');
  const piece = readFileSync(join(TOOLS, 'lit-html', 'directive.js'), 'utf8').replace(/^\/\/# sourceMappingURL.*$/m, '');
  assert.match(piece, /_\$A[A-Z]/, 'the piece is the minified one');
  writeFileSync(join(at, 'acme-piece.js'), piece);
  writeFileSync(join(at, 'acme-tile.js'), "import { LitElement, html } from 'lit';\nimport { Directive, directive } from './acme-piece.js';\nconst said = directive(class extends Directive { render(x) { return x; } });\nexport class AcmeTile extends LitElement { render() { return html`<p>${said('Words of a tile')}</p>`; } }\ncustomElements.define('acme-tile', AcmeTile);\n");
  writeFileSync(join(at, 'acme-tile.d.ts'), "import { LitElement } from 'lit';\nexport declare class AcmeTile extends LitElement {}\n");
  const r = await renderedLit(dir, CFG, ['Tile'], { locate: () => join(at, 'acme-tile.js'), max: 2 });
  assert.deepEqual(r.failed, [], JSON.stringify(r.failed ?? r.why));
  assert.match(r.markup.Tile ?? '', /Words of a tile/);
});

test('an option the component keeps as a property alone is written as its attribute too, so the styles that read it apply', { skip: READY, timeout: budget(120000) }, async () => {
  const dir = acme('lit-attribute-'), at = join(dir, 'src', 'components');
  writeFileSync(join(at, 'acme-tag.js'), "import { LitElement, html, css } from 'lit';\nexport class AcmeTag extends LitElement {\n  static properties = { onDark: { type: Boolean }, tone: { type: String, attribute: 'tag-tone' } };\n  static styles = css`:host([ondark]) { color: white; } :host([tag-tone=\"loud\"]) { color: red; }`;\n  constructor() { super(); this.onDark = false; this.tone = 'calm'; }\n  render() { return html`<p>Tag</p>`; }\n}\ncustomElements.define('acme-tag', AcmeTag);\n");
  const cases = [{ label: 'default', props: {} }, { label: 'dark', props: { onDark: true } }, { label: 'loud', props: { tone: 'loud' } }];
  const r = await renderedLit(dir, CFG, ['Tag'], { locate: () => join(at, 'acme-tag.js'), onlyCases: true, cases: { Tag: [...cases, { label: 'dark alone', props: { onDark: true }, bare: true }] } });
  const host = Object.fromEntries((r.cases?.Tag ?? []).map((c) => [c.label, /^<acme-tag[^>]*>/.exec(c.markup)?.[0]]));
  assert.deepEqual(host, { default: '<acme-tag>', dark: '<acme-tag ondark="">', loud: '<acme-tag tag-tone="loud">', 'dark alone': '<acme-tag ondark="">' }, r.why ?? JSON.stringify(r.failed));
});

test('a value no attribute can hold is not written in the drawing as [object Object], inside the component too', { skip: READY, timeout: budget(120000) }, async () => {
  const dir = acme('lit-object-'), at = join(dir, 'src', 'components');
  writeFileSync(join(at, 'acme-shelf.js'), "import { LitElement, html } from 'lit';\nexport class AcmeShelf extends LitElement { render() { const look = { gap: 1 }; return html`<div class=\"shelf ${look}\" baselook=${look}>Shelf</div>`; } }\ncustomElements.define('acme-shelf', AcmeShelf);\n");
  const r = await renderedLit(dir, CFG, ['Shelf'], { locate: () => join(at, 'acme-shelf.js'), max: 2 });
  assert.match(r.markup?.Shelf ?? '', /<div class="shelf">Shelf<\/div>/, r.why ?? JSON.stringify(r.failed));
});
