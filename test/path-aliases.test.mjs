// A product's path aliases are read wherever its settings keep them (path-aliases.mjs): a file they extend, by a path,
// a list or a package, a project they reference, a shared bundler file, and imports written from baseUrl. A product
// whose aliases sat in a shared file was told to add the aliases it already had, and its uses were in no count.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { productFiles, usageMap } from '../lib/usage-map.mjs';
import { readingOf } from '../lib/files-read.mjs';
import { aliasesOf, aliasReader, parseSettings, resolveImport } from '../lib/path-aliases.mjs';
import { usesByDay } from '../lib/usage-days.mjs';
import { resolveAlias } from '../lib/shadcn.mjs';
import { slashed } from '../lib/shown-path.mjs';
import { tempDir } from './helpers.mjs';

const put = (dir, files) => { for (const [f, text] of Object.entries(files)) { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), typeof text === 'string' ? text : JSON.stringify(text)); } return dir; };

const SYSTEM = {
  'package.json': { name: '@acme/ds', source: 'src/index.ts' },
  'src/Button.tsx': 'export function Button(props) { return <button className="acme-btn" {...props} />; }',
  'src/components/AcmeTag.vue': '<template><span class="acme-tag"><slot/></span></template>',
  'src/menu.component.ts': "import { Component } from '@angular/core';\n@Component({ selector: 'acme-menu', standalone: true, template: '<ng-content></ng-content>' })\nexport class AcmeMenuComponent {}",
  'src/acme-switch.ts': "class AcmeSwitch extends HTMLElement {}\ncustomElements.define('acme-switch', AcmeSwitch);",
  'src/index.ts': "export { Button } from './Button';\nexport { default as Tag } from './components/AcmeTag.vue';\nexport { AcmeMenuComponent } from './menu.component';\n",
};
const DEFINED = { button: 'src/Button.tsx', tag: 'src/components/AcmeTag.vue', menu: 'src/menu.component.ts', switch: 'src/acme-switch.ts' };
const CFG = { paths: { plugins: ['shop'] } };
// The product's own list of parts, which its pages import by an alias.
const PRODUCT = { 'apps/shop/package.json': { name: 'shop' }, 'apps/shop/src/ui/parts.ts': "import '@acme/ds';\nexport { Button, Tag, AcmeMenuComponent } from '@acme/ds';\n" };

// A page in each framework that takes the system's component through `spec`: [file, its text, the component it uses].
const FRAMEWORKS = {
  React: ['apps/shop/src/Page.tsx', (spec) => `import { Button } from '${spec}';\nexport const Page = () => <Button>Buy</Button>;\n`, 'button'],
  Vue: ['apps/shop/src/Page.vue', (spec) => `<script setup>\nimport { Tag } from '${spec}';\n</script>\n<template><Tag>New</Tag></template>\n`, 'tag'],
  Angular: ['apps/shop/src/page.component.ts', (spec) => `import { Component } from '@angular/core';\nimport { AcmeMenuComponent } from '${spec}';\n@Component({ selector: 'app-page', standalone: true, imports: [AcmeMenuComponent], template: '<acme-menu></acme-menu><shop-panel></shop-panel>' })\nexport class PageComponent {}\n`, 'menu'],
  Lit: ['apps/shop/src/page.ts', (spec) => `import { LitElement, html } from 'lit';\nimport '${spec}';\nexport class ShopPage extends LitElement { render() { return html\`<shop-panel></shop-panel>\`; } }\n`, null],
  'plain custom elements': ['apps/shop/src/page-element.js', (spec) => `import '${spec}';\nclass ShopPage extends HTMLElement { connectedCallback() { this.innerHTML = \`<shop-panel></shop-panel>\`; } }\ncustomElements.define('shop-page', ShopPage);\n`, null],
};
const PATHS = { '@ui/*': ['apps/shop/src/ui/*'] };

// Where a product's settings keep the alias: each the files beside the page.
const KEPT = {
  'a file it extends by a path': { 'tsconfig.base.json': { compilerOptions: { baseUrl: '.', paths: PATHS } }, 'apps/shop/tsconfig.json': { extends: '../../tsconfig.base.json', compilerOptions: { strict: true } } },
  'a path written with no .json': { 'config/shared.json': { compilerOptions: { paths: { '@ui/*': ['../apps/shop/src/ui/*'] } } }, 'apps/shop/tsconfig.json': { extends: '../../config/shared' } },
  'the last of a list that gives them': { 'config/a.json': { compilerOptions: { paths: { '@ui/*': ['../nowhere/*'] } } }, 'config/b.json': { compilerOptions: { paths: { '@ui/*': ['../apps/shop/src/ui/*'] } } }, 'config/c.json': {}, 'apps/shop/tsconfig.json': { extends: ['../../config/a.json', '../../config/b.json', '../../config/c.json'] } },
  'a package it installs': { 'node_modules/@acme/settings/package.json': { name: '@acme/settings' }, 'node_modules/@acme/settings/app.json': { compilerOptions: { paths: { '@ui/*': ['${configDir}/src/ui/*'] } } }, 'apps/shop/tsconfig.json': { extends: '@acme/settings/app.json' } },
  'a package named alone': { 'node_modules/acme-settings/package.json': { name: 'acme-settings', tsconfig: 'base.json' }, 'node_modules/acme-settings/base.json': { compilerOptions: { paths: { '@ui/*': ['${configDir}/src/ui/*'] } } }, 'apps/shop/tsconfig.json': { extends: 'acme-settings' } },
  'a package of the workspace, before an install': { 'package.json': { ...SYSTEM['package.json'], workspaces: ['apps/*', 'tools/*'] }, 'tools/settings/package.json': { name: '@acme/settings' }, 'tools/settings/tsconfig.json': { compilerOptions: { paths: { '@ui/*': ['${configDir}/src/ui/*'] } } }, 'apps/shop/tsconfig.json': { extends: '@acme/settings' } },
  'a project it references': { 'apps/shop/tsconfig.json': { files: [], references: [{ path: './tsconfig.node.json' }, { path: './tsconfig.web.json' }] }, 'apps/shop/tsconfig.node.json': { compilerOptions: { paths: { '@ui/*': ['./tools/*'] } }, include: ['vite.config.ts'] }, 'apps/shop/tsconfig.web.json': { compilerOptions: { paths: { '@ui/*': ['./src/ui/*'] } }, include: ['src'] } },
  'the settings above the product': { 'tsconfig.json': { compilerOptions: { paths: PATHS } } },
  'a file with comments, trailing commas and a web address': { 'apps/shop/tsconfig.json': '\uFEFF{\n  "$schema": "https://example.com/tsconfig", // the editor\'s\n  /* where "@ui/*" leads */\n  "compilerOptions": {\n    "paths": { "@ui/*": ["./src/ui/*",], },\n  },\n}\n' },
  'files that extend each other': { 'apps/shop/tsconfig.json': { extends: './tsconfig.more.json' }, 'apps/shop/tsconfig.more.json': { extends: './tsconfig.json', compilerOptions: { paths: { '@ui/*': ['./src/ui/*'] } }, references: [{ path: './tsconfig.json' }] } },
  'a bundler file it shares': { 'vite.shared.ts': "import path from 'node:path';\nexport default { resolve: { alias: [{ find: '@ui', replacement: path.resolve(__dirname, 'apps', 'shop/src/ui') }] } };", 'apps/shop/vite.config.ts': "import { mergeConfig } from 'vite';\nimport shared from '../../vite.shared';\nexport default mergeConfig(shared, {});" },
};
const walk = (files) => productFiles(put(tempDir('aliases-'), { ...SYSTEM, ...PRODUCT, ...files }), CFG, { systemFiles: Object.values(DEFINED), definedIn: DEFINED });
const readingIn = (files) => readingOf(files).products.find((p) => p.name === 'Shop');

for (const [name, [file, of, component]] of Object.entries(FRAMEWORKS)) {
  test(`${name}: an alias is followed wherever the product's settings keep it`, () => {
    for (const [where, settings] of Object.entries(KEPT)) {
      const files = walk({ [file]: of('@ui/parts'), ...settings }), shop = readingIn(files);
      assert.equal(shop.unread, 0, `${where}: ${JSON.stringify(shop.causes)}`);
      if (component) assert.deepEqual(usageMap(Object.keys(DEFINED), { files, definedIn: DEFINED })[component].products.map((p) => [p.name, p.uses]), [['Shop', 1]], `${where}: its use is counted`);
    }
  });

  test(`${name}: an import written from baseUrl, with no alias, leads to its file`, () => {
    const settings = { 'tsconfig.base.json': { compilerOptions: { baseUrl: './apps/shop/src' } }, 'apps/shop/tsconfig.json': { extends: '../../tsconfig.base.json' } };
    const files = walk({ [file]: of('ui/parts'), ...settings });
    assert.equal(readingIn(files).unread, 0, JSON.stringify(readingIn(files).causes));
    if (component) assert.equal(usageMap(Object.keys(DEFINED), { files, definedIn: DEFINED })[component].products.length, 1);
    // One that leads to no file there is that, never an alias to add.
    assert.deepEqual(readingIn(walk({ [file]: of('ui/gone').replace('<acme-menu></acme-menu>', ''), ...settings })).causes.map((c) => c.fixes.map((x) => x.fix)), [['Correct the import, or make the file it names: `ui/gone`']]);
  });

  test(`${name}: an alias still missing is added where the settings keep theirs, and a shared file that is not here is said`, () => {
    const fixes = (settings) => readingIn(walk({ [file]: of('@parts/all'), ...settings })).causes.flatMap((c) => c.fixes.map((x) => x.fix));
    // paths in the product's own file would take the place of every one it extends.
    assert.deepEqual(fixes(KEPT['a file it extends by a path']), ['Add `@parts/all` to `paths` in `tsconfig.base.json`, or list it in `package.json` if it is a package']);
    assert.deepEqual(fixes({ 'apps/shop/tsconfig.json': { extends: '../../tsconfig.gone.json' } }), ['Make `../../tsconfig.gone.json`, which `apps/shop/tsconfig.json` extends, or name the right file there']);
    assert.deepEqual(fixes({ 'apps/shop/tsconfig.json': { extends: '@acme/settings/app.json' } }), ['Install `@acme/settings`, which `apps/shop/tsconfig.json` extends']);
  });
}

test('a settings file is read as TypeScript reads it', () => {
  assert.deepEqual(parseSettings('{ "a": "https://example.com/*x*/", // no\n "b": [1, 2, /* no */ ], "c": "\\"// kept,]\\"", }'), { a: 'https://example.com/*x*/', b: [1, 2], c: '"// kept,]"' });
  assert.equal(parseSettings('{ not settings'), null);
  const dir = put(tempDir('aliases-'), {
    'package.json': { name: 'x', imports: { '#parts/*': './src/parts/*.ts' } },
    'base.json': { compilerOptions: { baseUrl: './lib', paths: { '@old/*': ['old/*'] } } },
    'tsconfig.json': { extends: './base.json', compilerOptions: { paths: { '@one': ['one/main.ts'], '@one/*': ['one/*'], '@pkg/*': ['gone/*/src', 'pkg/*/src'], '~*': ['short/*'], '*': ['any/*'] } } },
    'lib/one/main.ts': '', 'lib/one/part.ts': '', 'lib/pkg/card/src/index.ts': '', 'lib/short/menu.ts': '', 'lib/any/thing.ts': '', 'lib/plain.ts': '', 'lib/old/x.ts': '', 'src/parts/row.ts': '', 'src/page.ts': '',
  });
  const aliases = aliasReader(dir), to = (spec) => { const f = resolveImport(spec, join(dir, 'src/page.ts'), { aliases }).file; return f ? slashed(relative(dir, f)) : null; };
  assert.deepEqual(['@one', '@one/part', '@pkg/card', '~menu', 'thing', 'plain', '#parts/row', '@/page'].map(to), ['lib/one/main.ts', 'lib/one/part.ts', 'lib/pkg/card/src/index.ts', 'lib/short/menu.ts', 'lib/any/thing.ts', 'lib/plain.ts', 'src/parts/row.ts', 'src/page.ts']);
  assert.equal(to('@old/x'), null, 'its own paths take the place of the ones it extends');
  assert.deepEqual(resolveImport('some-package', join(dir, 'src/page.ts'), { aliases }), { external: true });
});

test('settings above a project hold for it only where they take it in, and a project of another folder gives it nothing', () => {
  const files = (more) => put(tempDir('aliases-'), { 'apps/shop/package.json': { name: 'shop' }, 'apps/shop/src/x.ts': '', ...more });
  const has = (dir) => aliasesOf(join(dir, 'apps/shop')).some((a) => a.from === '@ui');
  const paths = { '@ui/*': ['./ui/*'] };
  assert.equal(has(files({ 'tsconfig.json': { compilerOptions: { paths } } })), true);
  assert.equal(has(files({ 'tsconfig.json': { compilerOptions: { paths }, include: ['src'] } })), false);
  assert.equal(has(files({ 'tsconfig.json': { compilerOptions: { paths } }, 'apps/shop/.git': 'gitdir: x' })), false, 'a repository of its own');
  assert.equal(has(files({ 'apps/shop/tsconfig.json': { references: [{ path: '../blog' }] }, 'apps/blog/tsconfig.json': { compilerOptions: { paths } } })), false);
});

test('the days before today and a shadcn project read the same settings', () => {
  const dir = put(tempDir('aliases-'), { ...SYSTEM, 'shop/package.json': { name: 'shop' }, 'shop/config/paths.json': '{ "compilerOptions": { "paths": { "@ui/*": ["../src/ui/*"], } } }', 'shop/tsconfig.json': { extends: './config/paths.json' }, 'shop/src/ui/parts.ts': "export { Button } from '@acme/ds';\n", 'shop/src/Page.tsx': FRAMEWORKS.React[1]('@ui/parts') });
  const shop = join(dir, 'shop'), git = (...a) => execFileSync('git', ['-c', 'user.name=QA', '-c', 'user.email=qa@example.com', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...a], { cwd: shop, stdio: 'ignore' });
  git('init', '-q'); git('add', '.'); git('commit', '-qm', 'first');
  const days = usesByDay(dir, CFG, [{ key: 'shop', dir: shop }], { names: Object.keys(DEFINED), definedIn: DEFINED, ends: [new Date(Date.now() + 86400000)] });
  assert.equal(days.shop?.[0]?.button, 1, JSON.stringify(days));
  assert.equal(resolveAlias(shop, '@ui/parts'), 'src/ui/parts');
});
