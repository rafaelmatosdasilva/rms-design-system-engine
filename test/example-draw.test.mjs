// Each example on a guideline page drawn by the system's own build (example-draw.mjs), in every framework the engine
// reads alike: Vue, React, Lit and Angular. A component that throws for one value of a prop is planted beside each
// system's own; its example with that value does not draw, and its example with another does.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, writeFileSync, symlinkSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pageExamples, drawExamples, drawnFinding, writeDrawn, readDrawn } from '../lib/example-draw.mjs';
import { findChrome } from '../lib/cdp.mjs';
import { budget, tempDir } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const CHROME = findChrome({ playwright: true });
const tools = (name, ...need) => join(ENGINE, 'test', `.${name}-tools`, 'node_modules', ...need);
const skipFor = (name, pkg) => (CHROME && typeof WebSocket !== 'undefined' && existsSync(tools(name, pkg)) ? false : `no Chrome, or no ${name} build tools (node test/tools.mjs ${name})`);

test('an example is read as its component and what it writes literally, an expression left to the component', () => {
  const page = { name: 'acmeBadge', file: 'components/acme-badge.md', sections: [{ title: 'Examples', text: '```vue\n<AcmeBadge look="solid" :count="3" :open="true" :items="list" @close="go" label="New" />\n<acme-badge look="quiet" />\n<button type="submit">Go</button>\n```' }] };
  const ex = pageExamples([page], ['acmeBadge']);
  assert.deepEqual(ex.map((x) => [x.component, x.props]), [['acmeBadge', { look: 'solid', count: 3, open: true, label: 'New' }], ['acmeBadge', { look: 'quiet' }]]);
  assert.deepEqual(ex.map((x) => x.label), ['dse-example-1', 'dse-example-2']);
  assert.equal(ex[0].key, 'components/acme-badge.md|acmeBadge|<AcmeBadge look="solid" :count="3" :open="true" :items="list" @close="go" label="New" />');
});

test('what was drawn is kept, and an example that did not draw is a finding at its page and line', () => {
  const ROOT = tempDir('examples-drawn-');
  const x = { key: 'k1', component: 'acmeBoom', where: 'Examples', line: '<AcmeBoom mode="broken" />' };
  writeDrawn(ROOT, { checkedAt: 'x', examples: { k1: { drew: false, why: 'AcmeBoom cannot draw broken' }, k2: { drew: true, why: null } } });
  const f = drawnFinding(x, readDrawn(ROOT));
  assert.deepEqual([f.kind, f.where, f.line], ['drawn', 'Examples, an example', '<AcmeBoom mode="broken" />']);
  assert.match(f.truth, /acmeBoom does not draw as this example writes it: AcmeBoom cannot draw broken/);
  assert.equal(drawnFinding({ ...x, key: 'k2' }, readDrawn(ROOT)), null);
  assert.equal(drawnFinding({ ...x, key: 'never' }, readDrawn(ROOT)), null, 'not drawn is not known: no finding');
});

// Each framework's fixture system, a component that throws for mode="broken" written in its own way, and a page with
// one example that draws and one that does not.
const FRAMEWORKS = [
  { name: 'vue', pkg: 'vite', fixture: 'harbor-ds', file: 'components/HbBoom.vue', component: 'hbBoom', tag: 'HbBoom',
    code: `<script setup lang="ts">\nconst props = defineProps<{ mode?: 'fine' | 'broken' }>();\nif (props.mode === 'broken') throw new Error('it cannot draw broken');\n</script>\n<template><span class="hb-boom">Boom</span></template>\n` },
  { name: 'react', pkg: 'react', fixture: 'beacon-react', file: 'src/components/AcmeBoom.jsx', component: 'acmeBoom', tag: 'AcmeBoom',
    code: "export function AcmeBoom({ mode = 'fine' }) {\n  if (mode === 'broken') throw new Error('it cannot draw broken');\n  return <span className=\"acme-boom\">Boom</span>;\n}\nexport default AcmeBoom;\n" },
  { name: 'lit', pkg: 'lit', fixture: 'acme-lit', file: 'src/components/acme-boom.js', component: 'acmeBoom', tag: 'acme-boom',
    code: "import { LitElement, html } from 'lit';\nexport class AcmeBoom extends LitElement {\n  static properties = { mode: { type: String } };\n  render() {\n    if (this.mode === 'broken') throw new Error('it cannot draw broken');\n    return html`<span class=\"acmeBoom\">Boom</span>`;\n  }\n}\ncustomElements.define('acme-boom', AcmeBoom);\n" },
  { name: 'angular', pkg: '@angular/core', fixture: 'acme-angular', file: 'src/components/acme-boom.component.ts', component: 'acmeBoom', tag: 'acme-boom',
    code: "import { Component, Input } from '@angular/core';\n@Component({ selector: 'acme-boom', standalone: true, template: `<span class=\"acmeBoom__label\">Boom</span>` })\nexport class AcmeBoomComponent {\n  @Input() set mode(v: string) { if (v === 'broken') throw new Error('it cannot draw broken'); }\n}\n" },
];

for (const fw of FRAMEWORKS) {
  test(`${fw.name}: an example drawn by the project's own build draws, and one that throws is said, with why`, { skip: skipFor(fw.name, fw.pkg), timeout: budget(400000) }, async () => {
    const dir = tempDir(`examples-${fw.name}-`);
    cpSync(join(ENGINE, 'test', 'fixtures', fw.fixture), dir, { recursive: true });
    writeFileSync(join(dir, fw.file), fw.code);
    symlinkSync(tools(fw.name), join(dir, 'node_modules'), 'dir');
    let cfg = {};
    try { cfg = JSON.parse(readFileSync(join(dir, 'ds-config.json'), 'utf8')); } catch { /* a fixture with no settings */ }
    const page = { name: fw.component, file: 'components/boom.md', sections: [{ title: 'Examples', text: `\`\`\`html\n<${fw.tag} mode="fine"></${fw.tag}>\n<${fw.tag} mode="broken"></${fw.tag}>\n\`\`\`` }] };
    const ex = pageExamples([page], [fw.component]);
    assert.equal(ex.length, 2);
    const r = await drawExamples(dir, cfg, ex, { chromePath: CHROME });
    const got = ex.map((x) => r.examples[x.key]);
    assert.ok(got[0], `the fine example was drawn (${r.lines.join(' · ')})`);
    assert.equal(got[0].drew, true, `the fine example draws (${got[0].why})`);
    assert.equal(got[1]?.drew, false, 'the broken one does not');
    assert.match(String(got[1].why), /cannot draw broken|threw|nothing/);
  });
}
