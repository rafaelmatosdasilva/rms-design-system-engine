// A component whose file the project's build could not serve is said with what the build said (a stylesheet or a package
// that is not installed), never the browser's "Failed to fetch dynamically imported module", in each framework drawn
// with the project's own Vite.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findChrome } from '../lib/cdp.mjs';
import { buildSaid } from '../lib/build-said.mjs';
import { budget, tempDir } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const CHROME = findChrome({ playwright: true });
const DRAWN = [
  { name: 'Lit', tools: '.lit-tools', deps: ['lit', 'vite'], ext: 'js', draw: async (...a) => (await import('../lib/lit-harness.mjs')).renderedLit(...a),
    code: (tag, more) => `import { LitElement, html } from 'lit';\n${more}\nclass Part extends LitElement { render() { return html\`<p>${tag}</p>\`; } }\ncustomElements.define('acme-${tag}', Part);\n` },
  { name: 'React', tools: '.react-tools', deps: ['react', 'react-dom', 'vite'], ext: 'jsx', draw: async (...a) => (await import('../lib/react-harness.mjs')).renderedReact(...a),
    code: (tag, more) => `${more}\nexport default function Part() { return <p>${tag}</p>; }\n` },
  { name: 'Vue', tools: '.vue-tools', deps: ['vue', 'vite'], ext: 'vue', draw: async (...a) => (await import('../lib/vue-harness.mjs')).renderedVue(...a),
    code: (tag, more) => `<script setup>\n${more}\n</script>\n<template><p>${tag}</p></template>\n` },
];

for (const f of DRAWN) {
  const TOOLS = join(ENGINE, 'test', f.tools, 'node_modules');
  const ready = CHROME && typeof WebSocket !== 'undefined' && f.deps.every((d) => existsSync(join(TOOLS, d)));
  test(`${f.name}: a component the build could not serve is said with the build's own reason, and the rest is drawn`, { skip: ready ? false : `no Chrome, or no build tools (test/${f.tools})`, timeout: budget(120000) }, async () => {
    const dir = tempDir('build-said-'), at = join(dir, 'src', 'components');
    mkdirSync(at, { recursive: true });
    symlinkSync(TOOLS, join(dir, 'node_modules'), 'dir');
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'acme', type: 'module', dependencies: Object.fromEntries(f.deps.map((d) => [d, '*'])) }));
    writeFileSync(join(at, `tile.${f.ext}`), f.code('tile', ''));
    // The reason is in a file the component imports, not in its own.
    writeFileSync(join(at, 'shared.js'), "import 'acme-lost-package';\nexport const shared = 1;\n");
    writeFileSync(join(at, `shelf.${f.ext}`), f.code('shelf', "import './shared.js';"));
    const r = await f.draw(dir, {}, ['tile', 'shelf'], { locate: (n) => join(at, `${n}.${f.ext}`), chromePath: CHROME });
    assert.match(r.markup.tile ?? '', /tile/, JSON.stringify(r.failed));
    const why = r.failed.find((x) => x.component === 'shelf' || x.name === 'shelf')?.why ?? '';
    assert.match(why, /acme-lost-package/);
    assert.match(why, /src\/components\/shared\.js/);
    assert.doesNotMatch(why, /Failed to fetch/);
  });
}

test('a stylesheet that is not installed is named, and a failure the build said nothing of is left as it is', async () => {
  const told = buildSaid('/acme');
  const e = Object.assign(new Error("[sass] Can't find stylesheet to import.\n  ╷\n9 │ @use '@acme/styles/tile';\n  │ ^^^^\n  ╵"), { id: '/acme/src/tile.scss?inline' });
  told.logger.error('Pre-transform error', { error: e });
  assert.equal(told.logger.hasErrorLogged(e), true);
  const style = { id: '/acme/src/tile.scss?inline', importedModules: new Set() }, tile = { id: '/acme/src/tile.ts', importedModules: new Set([style]) };
  const vite = { moduleGraph: { getModuleByUrl: async (u) => ({ '/src/tile.ts': tile })[u] } };
  const failed = ['tile', 'shelf'].map((n) => ({ component: n, why: `Failed to fetch dynamically imported module: http://127.0.0.1:1/src/${n}.ts` }));
  const [a, b] = await told.explain(vite, [...failed]);
  assert.equal(a.why, "Can't find stylesheet to import: @use '@acme/styles/tile';, in src/tile.scss".replace(';,', ','));
  assert.equal(b.why, failed[1].why);
});
