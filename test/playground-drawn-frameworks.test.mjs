// The Playground of a Vue, a React, a Lit and an Angular system, each drawn by its own build: a slot filled where the
// component puts it and written as its framework takes it, two options set together as the component draws them, and the
// code the page shows drawn again by that framework, the same as the preview.
//
// The systems are invented (the fixtures, and a React one written here), a note added to each with two slots, two options and an on/off prop. Their
// builds are laid in gitignored folders as CI does (node test/tools.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readPage } from '../lib/control-center-files.mjs';
import { findChrome } from '../lib/cdp.mjs';
import { checkPages } from '../lib/control-center-render.mjs';
import { budget, tempDir } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const CHROME = findChrome({ playwright: true });
const CSS = '.acmeNote { display: flex; gap: 8px; padding: 8px; } .acmeNote--l { padding: 16px; } .acmeNote--quiet { opacity: 0.8; } .acmeNote--on { outline: 2px solid; }';

const SYSTEMS = {
  vue: { fixture: 'harbor-ds', tools: '.vue-tools', pkg: 'vue', name: 'AcmeNote', file: 'components/AcmeNote.vue', source: `<script setup>
defineProps({ size: { type: String, default: 'm', validator: (v) => ['m', 'l'].includes(v) }, on: { type: Boolean, default: false } });
</script>
<template><div class="acmeNote" :class="{ 'acmeNote--l': size === 'l', 'acmeNote--on': on }"><span class="acmeNote__mark"><slot name="mark" /></span><p class="acmeNote__body"><slot /></p></div></template>
<style>${CSS}</style>
`, named: /<template #mark>\s*<span>Sample text<\/span>|<template #mark>\s*Sample text/ },
  react: { tools: '.react-tools', pkg: 'react', name: 'AcmeNote', file: 'src/components/AcmeNote.jsx', source: `import './note.css';
/** @param {{ size?: 'm' | 'l', on?: boolean, mark?: import('react').ReactNode, children?: import('react').ReactNode }} props */
export function AcmeNote({ size = 'm', on = false, mark, children }) {
  return <div className={\`acmeNote \${size === 'l' ? 'acmeNote--l' : ''} \${on ? 'acmeNote--on' : ''}\`}><p className="acmeNote__body">{children}</p></div>;
}
`, extra: { 'src/components/note.css': CSS, 'src/styles/tokens.css': ':root { --acme-space: 8px; }\n', 'vite.config.js': "import react from '@vitejs/plugin-react';\nexport default { plugins: [react()] };\n",
    'package.json': JSON.stringify({ name: 'acme-react', private: true, type: 'module', dependencies: { react: '19', 'react-dom': '19' }, devDependencies: { vite: '8', '@vitejs/plugin-react': '5' } }) } },
  lit: { fixture: 'acme-lit', tools: '.lit-tools', pkg: 'lit', name: 'acme-note', file: 'src/components/acme-note.ts', source: `import { LitElement, html, css } from 'lit';
import { customElement, property } from 'lit/decorators.js';
@customElement('acme-note')
export class AcmeNote extends LitElement {
  static styles = css\`:host { color: var(--acme-ink, #336699); } ${CSS}\`;
  @property() size: 'm' | 'l' = 'm';
  @property({ type: Boolean, attribute: 'is-on' }) on = false;
  render() { return html\`<div class="acmeNote \${this.size === 'l' ? 'acmeNote--l' : ''} \${this.on ? 'acmeNote--on' : ''}"><span class="acmeNote__mark"><slot name="mark"></slot></span><p class="acmeNote__body"><slot></slot></p></div>\`; }
}
`, named: /<span slot="mark">Sample text<\/span>/ },
  angular: { fixture: 'acme-angular', tools: '.angular-tools', pkg: '@angular/core', name: 'acme-note', file: 'src/components/acme-note.component.ts', source: `import { Component, Input } from '@angular/core';
@Component({
  selector: 'acme-note',
  standalone: true,
  template: \`<div class="acmeNote" [class.acmeNote--l]="size === 'l'" [class.acmeNote--on]="on"><span class="acmeNote__mark"><ng-content select="[mark]" /></span><p class="acmeNote__body"><ng-content /></p></div>\`,
  styles: [\`${CSS}\`],
})
export class AcmeNoteComponent {
  @Input() size: 'm' | 'l' = 'm';
  @Input() on = false;
}
`, named: /<span mark>Sample text<\/span>/ },
};

const system = (s) => {
  const dir = tempDir('pg-drawn-');
  if (s.fixture) cpSync(join(ENGINE, 'test', 'fixtures', s.fixture), dir, { recursive: true });
  symlinkSync(join(ENGINE, 'test', s.tools, 'node_modules'), join(dir, 'node_modules'), 'dir');
  for (const [f, t] of Object.entries({ [s.file]: s.source, ...(s.extra ?? {}) })) { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), t); }
  if (!existsSync(join(dir, 'ds-config.json'))) writeFileSync(join(dir, 'ds-config.json'), JSON.stringify({ name: 'Acme', paths: { themeCSS: 'src/styles/tokens.css' } }, null, 2));
  spawnSync('git', ['init', '-q'], { cwd: dir });
  return dir;
};
const build = (dir) => new Promise((done) => {
  const p = spawn(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center', '--no-a11y-bake', '--no-publish'], { cwd: dir, env: { ...process.env, NO_COLOR: '1', CHROME_PATH: CHROME } });
  let out = ''; for (const s of [p.stdout, p.stderr]) s.on('data', (d) => { out += d; });
  p.on('close', () => done(out));
});
// One page opened at one component, its Playground asked for a drawing and its code.
const asked = async (file, name, ask, ready) => {
  const { launchChrome, connectCDP, openPage, waitForTrue } = await import('../lib/cdp.mjs');
  const c = await launchChrome(CHROME);
  try {
    const { send, close } = await connectCDP(c.wsUrl);
    const { sessionId } = await openPage(send, `file://${file}#c-${name}`);
    assert.ok(await waitForTrue(send, sessionId, `!!(document.getElementById('c-${name}') || {})._play`, { attempts: 1200, intervalMs: 50, tolerateErrors: true }), `${name} opens`);
    if (ready) assert.ok(await waitForTrue(send, sessionId, ready, { attempts: 400, intervalMs: 50, tolerateErrors: true }), `${name}: ${ready}`);
    const r = await send('Runtime.evaluate', { expression: `(() => { const play = document.getElementById('c-${name}')._play; const out = (${ask})(play); play.back(); return out; })()`, returnByValue: true }, sessionId);
    close();
    assert.equal(r.exceptionDetails, undefined, r.exceptionDetails?.exception?.description);
    return r.result.value;
  } finally { c.kill(); }
};

for (const [kind, s] of Object.entries(SYSTEMS)) {
  const ready = CHROME && typeof WebSocket !== 'undefined' && existsSync(join(ENGINE, 'test', s.tools, 'node_modules', s.pkg)) ? false : `no Chrome, or no build tools (npm ci --prefix test/${s.tools})`;
  test(`${kind}: every prop answered, a slot filled where the component puts it, two options together as it draws them, and the code draws the preview`, { skip: ready, timeout: budget(600000) }, async () => {
    const dir = system(s), out = await build(dir), file = join(dir, '.design-system-engine-out', 'control-center', 'index.html');
    assert.ok(existsSync(file), out.slice(-2000));
    const data = JSON.parse(readPage(file).match(/id="cc-data">([\s\S]*?)<\/script>/)[1]), c = data.components.find((x) => x.name === s.name);
    assert.ok(c, `${s.name} is on the page: ${data.components.map((x) => x.name)}`);
    assert.deepEqual(c.controls.map((k) => k.prop).sort(), ['on', 'size'], JSON.stringify(c.controls));
    assert.ok(c.fills?.some((f) => f.slot === 'default'), `its content is a slot to fill: ${JSON.stringify([c.fills, c.noControl])}`);
    if (kind === 'react') assert.ok(c.noControl.some((n) => n.label === 'mark'), 'a prop the drawing never shows says why it has no control');
    assert.equal(c.pairs.length, 1, 'large and on, drawn together by the component');
    // What the build read, and that it found nothing wrong in it.
    assert.match(out, /Playground, two options together: \d+ pairs? held to what the component drew/);
    assert.match(out, /Playground, the code beside the preview drawn again: .*by (its|their) own framework/);
    assert.doesNotMatch(out, new RegExp(`#c-${s.name}: `), out.split('\n').filter((l) => /#c-/.test(l)).join('\n'));
    const mark = c.fills.find((f) => f.slot === 'mark');
    const seen = await asked(file, s.name, `(play) => {
      const root = (r) => r.el.shadowRoot || r.el, at = (r) => ({ html: root(r).innerHTML, light: r.el.innerHTML, code: r.code });
      const filled = (slot) => { const f = play.fills.find((x) => x.slot === slot); return f ? at(play.at({}, { [f.label]: 'text' })) : null; };
      return { both: at(play.at({ size: 'l', on: true })), text: filled('default'), named: filled('mark') };
    }`);
    assert.match(`${seen.both.html}${JSON.stringify(c.pairs[0].markup)}`, /acmeNote--l/); assert.match(c.pairs[0].markup, /acmeNote--on/);
    assert.match(seen.text.light, /Sample text/); assert.match(seen.text.code, />\s*Sample text\s*</);
    if (kind !== 'lit') assert.match(seen.text.html, /acmeNote__body[^>]*>\s*Sample text/, 'in the part the component puts its content in');
    if (s.named) { assert.ok(mark, JSON.stringify(c.fills)); assert.match(seen.named.code, s.named); }
    if (kind === 'lit') {
      assert.match(seen.both.code, /\sis-on[\s>]/, 'written by the attribute it reads');
      assert.equal(seen.text.light.trim(), 'Sample text', 'in the place of what was there, never after it');
      const ink = await asked(file, s.name, "() => [...document.querySelectorAll('#c-acme-note .pg-tokens tbody tr')].map((x) => x.textContent)", "[...document.querySelectorAll('#c-acme-note .pg-tokens tbody tr')].some((x) => /^color/.test(x.textContent.trim()))");
      assert.ok(ink.some((r) => /^color.*--acme-ink/.test(r.trim())), `the token its own :host rule names: ${ink}`);
    }
    if (kind === 'angular') assert.match(seen.both.code, /\[on\]="true"/, 'a bare name would give Angular an empty string');
    // A framework that draws something else from the same code is a fault, said on the component's page.
    const planted = await checkPages(file, { widths: [{ name: 'Desktop', px: 1024 }], schemes: ['light'], pages: [`c-${s.name}`], drawCodes: async (by) => ({ cases: Object.fromEntries(Object.entries(by).map(([n, l]) => [n, l.map((x) => ({ label: x.label, markup: '<b>Other</b>' }))])) }) });
    assert.ok(planted.pages[0].findings.some((f) => f.kind === 'code-not-as-drawn'), JSON.stringify(planted.why ?? planted.pages));
  });
}

// A code that leaves what goes inside it to the product (<AcmeNote size="l">…</AcmeNote>), drawn with what the team's own
// story puts there: its own props are still checked, in each framework.
const EXAMPLES = {
  vue: ['components/AcmeNote.stories.js', "import AcmeNote from './AcmeNote.vue';\nexport default { component: AcmeNote };\nexport const Default = { render: (args) => ({ components: { AcmeNote }, setup: () => ({ args }), template: '<AcmeNote v-bind=\"args\"><b>From the story</b></AcmeNote>' }) };\n", '../lib/vue-harness.mjs', 'renderedVue'],
  react: ['src/components/AcmeNote.stories.jsx', "import { AcmeNote } from './AcmeNote';\nexport default { component: AcmeNote };\nexport const Default = (args) => <AcmeNote {...args}><b>From the story</b></AcmeNote>;\n", '../lib/react-harness.mjs', 'renderedReact'],
  lit: ['src/components/acme-note.stories.ts', "import { html } from 'lit';\nimport './acme-note';\nexport default { title: 'Note' };\nexport const Default = { render: () => html`<acme-note><b>From the story</b></acme-note>` };\n", '../lib/lit-harness.mjs', 'renderedLit'],
  angular: ['src/components/acme-note.stories.ts', "import { AcmeNoteComponent } from './acme-note.component';\nexport default { component: AcmeNoteComponent };\nexport const Default = { render: (args) => ({ props: args, template: '<acme-note [size]=\"size\" [on]=\"on\"><b>From the story</b></acme-note>' }) };\n", '../lib/angular-harness.mjs', 'renderedAngular'],
};
for (const [kind, s] of Object.entries(SYSTEMS)) {
  test(`${kind}: a code that leaves its content to the product is drawn with its story's`, { skip: !CHROME ? 'no Chrome' : !existsSync(join(ENGINE, 'test', s.tools, 'node_modules')) ? `no build tools (node test/tools.mjs)` : false, timeout: budget(300000) }, async () => {
    const dir = system(s), [file, text, lib, fn] = EXAMPLES[kind]; writeFileSync(join(dir, file), text);
    const cfg = JSON.parse(readFileSync(join(dir, 'ds-config.json'), 'utf8'));
    const holed = { label: 'size l', props: { size: 'l' }, holes: ['children'], bare: true }, alone = { label: 'alone', props: { size: 'l' }, bare: true };
    const r = await (await import(lib))[fn](dir, cfg, [s.name], { propsSnap: {}, locate: () => join(dir, s.file), cases: { [s.name]: [holed, alone] }, onlyCases: true });
    const got = Object.fromEntries((r.cases?.[s.name] ?? []).map((c) => [c.label, c.markup]));
    assert.deepEqual(Object.keys(got), ['size l', 'alone'], JSON.stringify(r.why ?? r.failed));
    assert.match(got['size l'], /From the story/); assert.match(got['size l'], /acmeNote--l/);
    assert.doesNotMatch(got.alone, /From the story/, 'one that leaves nothing out is given nothing');
  });
}
