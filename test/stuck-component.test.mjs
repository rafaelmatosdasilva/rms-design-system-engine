// One component whose own code never ends with some value (a count of none it keeps correcting) stops the page every
// component is drawn in. The engine ends it, leaves that one drawing out and says why, and draws the rest, with each
// framework's own build. The tools are the ones each framework's harness test uses (test/tools.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findChrome } from '../lib/cdp.mjs';
import { budget, tempDir } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const CHROME = findChrome({ playwright: true });
// Three looks unanswered are enough here. A GitHub runner gets longer ones: Angular's page left 2.5 seconds ones unanswered while
// it was only busy, twice in a row, and was given up for a page that never ends (Windows, 31 December 2026).
process.env.DESIGN_SYSTEM_ENGINE_LOOK_MS = process.env.CI ? '10000' : '2500';

const KINDS = [
  { kind: 'React', fixture: null, tools: '.react-tools', needs: 'vite', file: 'src/components/Shelf.jsx', name: 'Shelf', draw: async (...a) => (await import('../lib/react-harness.mjs')).renderedReact(...a),
    code: 'export function Shelf({ count = 2 }) { while (count === 0); return <ul className="shelf"><li>{count} tiles</li></ul>; }' },
  { kind: 'Vue', fixture: 'harbor-ds', tools: '.vue-tools', needs: 'vite', file: 'components/Shelf.vue', name: 'Shelf', draw: async (...a) => (await import('../lib/vue-harness.mjs')).renderedVue(...a),
    code: '<script setup>\nconst props = defineProps({ count: { type: Number, default: 2 } });\nwhile (props.count === 0);\n</script>\n<template><ul class="shelf"><li>{{ count }} tiles</li></ul></template>\n' },
  { kind: 'Angular', fixture: 'acme-angular', tools: '.angular-tools', needs: '@angular/core', file: 'src/components/acme-shelf.component.ts', name: 'acme-shelf', draw: async (...a) => (await import('../lib/angular-harness.mjs')).renderedAngular(...a),
    code: "import { Component, Input } from '@angular/core';\n@Component({ selector: 'acme-shelf', template: '<ul class=\"shelf\"><li>{{ count }} tiles</li></ul>' })\nexport class AcmeShelfComponent { @Input() count = 2; ngOnInit() { while (this.count === 0); } }\n" },
  // As one was found: it corrects its own list after each drawing, which asks for another one, in turns that never let the page go.
  { kind: 'Lit', fixture: 'acme-lit', tools: '.lit-tools', needs: 'lit', file: 'src/components/acme-shelf.js', name: 'acme-shelf', draw: async (...a) => (await import('../lib/lit-harness.mjs')).renderedLit(...a),
    code: "import { LitElement, html } from 'lit';\nexport class AcmeShelf extends LitElement {\n  static properties = { count: { type: Number }, names: { type: Array } };\n  constructor() { super(); this.count = 2; this.names = ['a']; }\n  updated() { if (this.count === 0) this.names = []; }\n  render() { return html`<ul class=\"shelf\"><li>${this.count} tiles</li></ul>`; }\n}\ncustomElements.define('acme-shelf', AcmeShelf);\n" },
];

for (const k of KINDS) {
  const tools = join(ENGINE, 'test', k.tools, 'node_modules');
  const skip = CHROME && typeof WebSocket !== 'undefined' && existsSync(join(tools, k.needs)) ? false : `no Chrome, or no ${k.kind} build tools (npm ci --prefix test/${k.tools})`;
  test(`${k.kind}: a component that never ends with one value takes only that drawing, and the rest is drawn`, { skip, timeout: budget(300000) }, async () => {
    const dir = tempDir('stuck-');
    if (k.fixture) cpSync(join(ENGINE, 'test', 'fixtures', k.fixture), dir, { recursive: true });
    else { mkdirSync(join(dir, dirname(k.file)), { recursive: true }); writeFileSync(join(dir, 'package.json'), '{"name":"acme","private":true,"type":"module","dependencies":{"react":"^19.0.0","react-dom":"^19.0.0"}}'); }
    symlinkSync(tools, join(dir, 'node_modules'), 'dir');
    writeFileSync(join(dir, k.file), k.code);
    const r = await k.draw(dir, { name: 'Acme' }, [k.name], { locate: () => join(dir, k.file), chromePath: CHROME, onlyCases: true,
      cases: { [k.name]: [3, 0, 4].map((count) => ({ label: `count=${count}`, props: { count } })) } });
    const said = JSON.stringify({ why: r.why, failed: r.failed });
    const shown = JSON.stringify(r.cases?.[k.name] ?? []);
    assert.match(shown, /3 tiles|3(<!--.*?-->)* tiles/, said);
    assert.match(shown, /4 tiles|4(<!--.*?-->)* tiles/, said);
    assert.equal(r.failed.length, 1, said);
    assert.equal(r.failed[0].case, 'count=0');
    assert.match(r.failed[0].why, /never finished drawing/);
  });
}
