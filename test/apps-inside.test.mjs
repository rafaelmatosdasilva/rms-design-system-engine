// An app inside the system's own repository that nobody listed is a product's, known by what it installs. A package of
// the system that installs another of its packages is not, nor is its docs site or its Storybook.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { appsInside } from '../lib/apps-inside.mjs';
import { ofAProduct } from '../lib/code-roots.mjs';
import { codeComponents } from '../lib/component-source.mjs';
import { productResolver } from '../lib/usage-map.mjs';
import { tempDir } from './helpers.mjs';

const CODE = {
  Vue: (n) => [`${n}.vue`, `<script setup lang="ts">\ndefineProps<{ tone?: 'a' | 'b' }>();\n</script>\n<template><div class="acme-${n.toLowerCase()}"><slot /></div></template>\n`],
  React: (n) => [`${n}.tsx`, `export interface ${n}Props { tone?: 'a' | 'b' }\nexport function ${n}({ tone }: ${n}Props) { return <div className="acme-${n.toLowerCase()}" />; }\n`],
  Angular: (n) => [`${n.toLowerCase()}.component.ts`, `import { Component, Input } from '@angular/core';\n@Component({ selector: 'acme-${n.toLowerCase()}', template: '<div class="acme-${n.toLowerCase()}"></div>' })\nexport class ${n}Component { @Input() tone: 'a' | 'b' = 'a'; }\n`],
  'Web Components': (n) => [`${n.toLowerCase()}.ts`, `import { LitElement, html } from 'lit';\nimport { customElement, property } from 'lit/decorators.js';\n@customElement('acme-${n.toLowerCase()}')\nexport class Acme${n} extends LitElement { @property() tone: 'a' | 'b' = 'a'; render() { return html\`<div class="acme-${n.toLowerCase()}"></div>\`; } }\n`],
};
const put = (files, name = 'kit') => {
  const root = join(tempDir('inside-'), name);
  for (const [f, t] of Object.entries(files)) { mkdirSync(dirname(join(root, f)), { recursive: true }); writeFileSync(join(root, f), typeof t === 'string' ? t : JSON.stringify(t)); }
  return root;
};
const at = (dir, [name, text]) => ({ [`${dir}/${name}`]: text });
const cfg = { name: 'Acme', figmaFileKey: '' };
const named = (root, c = cfg) => codeComponents(root, c).map((k) => k.name.toLowerCase().replace(/^acme/, '')).sort();
const app = (more = {}) => ({ name: 'gallery', private: true, scripts: { dev: 'vite', build: 'vite build' }, dependencies: { '@acme/kit': '^1.0.0' }, ...more });

for (const [framework, code] of Object.entries(CODE)) {
  test(`${framework}: an app inside the repository that installs the system is a product's, listed or not`, () => {
    for (const [dir, pkg] of [['apps/gallery', app()], ['gallery', app({ dependencies: {}, devDependencies: { '@acme/kit': 'workspace:*' } })], ['clients/web/gallery', app({ scripts: { start: 'ng serve' } })]]) {
      const root = put({ 'package.json': { name: '@acme/kit', version: '1.0.0' }, 'ds-config.json': cfg, ...at('ui', code('Tile')), ...at(`${dir}/src/components`, code('Basket')), [`${dir}/package.json`]: pkg });
      assert.deepEqual(named(root), ['tile'], dir);
      const file = join(root, dir, 'src/components', code('Basket')[0]);
      assert.ok(ofAProduct(root, cfg)(file), dir);
      assert.equal(productResolver(root, cfg)(file), 'Gallery', dir);
    }
  });

  test(`${framework}: a package of the system that installs another of its packages stays the system's`, () => {
    const lib = (name, more) => ({ name: `@acme/${name}`, version: '1.0.0', dependencies: { '@acme/core': 'workspace:*' }, ...more });
    const root = put({
      'package.json': { name: 'acme', private: true, workspaces: ['code/*', 'apps/*'] }, 'ds-config.json': cfg,
      'code/core/package.json': { name: '@acme/core', version: '1.0.0', main: 'dist/index.js' }, ...at('code/core/ui', code('Tile')),
      // Published, with a page to try it on.
      'code/field/package.json': lib('field', { exports: './dist/index.js', scripts: { dev: 'vite' } }), 'code/field/index.html': '<div></div>', ...at('code/field/ui', code('Field')),
      // Private, its entry its source alone.
      'code/menu/package.json': lib('menu', { private: true, scripts: { dev: 'vite' } }), 'code/menu/src/index.ts': `export * from '../ui/${code('Menu')[0].replace(/\.ts$/, '')}';\n`, ...at('code/menu/ui', code('Menu')),
      // As ng-packagr builds one: nothing in its package.json says what an import opens.
      'code/panel/package.json': lib('panel', { dependencies: undefined, peerDependencies: { '@acme/core': '^1.0.0' }, scripts: { start: 'ng serve' } }), 'code/panel/ng-package.json': {}, ...at('code/panel/ui', code('Panel')),
      // No entry at all, and another package installs it.
      'code/badge/package.json': lib('badge', { private: true, scripts: { dev: 'vite' } }), ...at('code/badge/ui', code('Badge')),
      // Nothing that runs: read by its path.
      'code/chip/package.json': lib('chip', { private: true, scripts: { build: 'tsc', dev: 'tsc --watch' } }), ...at('code/chip/ui', code('Chip')),
      'code/list/package.json': lib('list', { main: 'dist/index.js', dependencies: { '@acme/badge': 'workspace:*' } }), ...at('code/list/ui', code('List')),
      // The system's own pages about itself.
      'code/site/package.json': lib('site', { private: true, scripts: { dev: 'vitepress dev' }, devDependencies: { vitepress: '^1.0.0' } }), ...at('code/site/ui', code('Swatch')),
      'code/stories/package.json': lib('stories', { private: true, scripts: { dev: 'storybook dev -p 6006', build: 'storybook build' }, devDependencies: { storybook: '^8.0.0' } }), ...at('code/stories/ui', code('Frame')),
      'apps/docs/package.json': lib('docs', { private: true, scripts: { dev: 'next dev' } }), ...at('apps/docs/ui', code('Sample')),
      // And one real app, which has a Storybook of its own and installs a package of the system, not the root.
      'apps/gallery/package.json': app({ dependencies: { '@acme/field': 'workspace:*' }, devDependencies: { storybook: '^8.0.0' }, scripts: { dev: 'vite', storybook: 'storybook dev' } }), ...at('apps/gallery/ui', code('Basket')),
    });
    assert.deepEqual(named(root), ['badge', 'chip', 'field', 'frame', 'list', 'menu', 'panel', 'sample', 'swatch', 'tile']);
    assert.deepEqual(Object.keys(appsInside(root)), ['gallery']);
  });
}

test('an app that installs nothing of the system, or only its tools or its tokens, is not known by what it installs', () => {
  const root = put({ 'package.json': { name: 'acme', private: true }, 'code/core/package.json': { name: '@acme/core', main: 'dist/index.js' }, ...at('code/core/ui', CODE.React('Tile')),
    'code/lint/package.json': { name: '@acme/lint', main: 'index.js' }, 'code/lint/index.js': 'module.exports = {};', 'one/package.json': app({ dependencies: { '@acme/lint': '*' } }), 'two/package.json': app({ dependencies: { react: '^19.0.0' } }) });
  assert.deepEqual(appsInside(root), {});
});

test('what the team names as the system\'s stays the system\'s in an app nobody listed', () => {
  const files = { 'package.json': { name: '@acme/kit' }, ...at('ui', CODE.React('Tile')), 'apps/gallery/package.json': app(), ...at('apps/gallery/src/components', CODE.React('Basket')) };
  const file = 'apps/gallery/src/components/Basket.tsx', root = put(files), ofIts = (more) => ofAProduct(root, { ...cfg, ...more })(join(root, file));
  assert.ok(ofIts({}));
  assert.ok(!ofIts({ componentFiles: { basket: file } }));
  assert.ok(!ofIts({ componentSrcDirs: ['ui', 'apps/gallery/src/components'] }));
  assert.ok(!ofIts({ paths: { themeCSS: ['apps/gallery/theme.css'] } }));
});
