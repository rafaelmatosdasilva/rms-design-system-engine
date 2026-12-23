// The package the system publishes, read as a product receives it (package-check.mjs): listed as npm would pack it,
// with nothing published or run, for Vue, React, Angular and Web Components alike.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { packageFindings, packageCheckOf, packageLines, publishedPackages, exportTargets } from '../lib/package-check.mjs';
import { tempDir } from './helpers.mjs';

const pack = (files, pkg = {}, more = {}) => packageFindings({ name: '@acme/ds', pkg, files: Object.keys(files), read: (f) => files[f], ...more });
const said = (list) => list.map((f) => [f.kind, f.path]);
const project = (files) => { const root = tempDir('package-check-'); for (const [f, t] of Object.entries(files)) { mkdirSync(dirname(join(root, f)), { recursive: true }); writeFileSync(join(root, f), typeof t === 'string' ? t : JSON.stringify(t)); } return root; };

test('every file an import opens, conditions, patterns and the older fields alike', () => {
  assert.deepEqual(exportTargets({ exports: { '.': { types: './d/i.d.ts', import: './d/i.js' }, './x': './d/x.js', './gone': null } }).map((t) => [t.sub, t.target]), [['.', 'd/i.d.ts'], ['.', 'd/i.js'], ['./x', 'd/x.js']]);
  assert.deepEqual(exportTargets({ exports: { '.': { source: './src/i.ts', default: './i.js' }, './': './' } }).map((t) => [t.sub, t.target]), [['.', 'i.js'], ['./*', '*']], 'a condition of its own opens nothing in a product, and a folder opens what it holds');
  assert.deepEqual(exportTargets({ exports: './i.js' }).map((t) => t.sub), ['.']);
  assert.deepEqual(exportTargets({ main: 'i.js', types: 'i.d.ts' }).map((t) => t.target), ['i.js', 'i.d.ts']);
});

test('a path that opens nothing: left out of the package, not written, or only in the docs', () => {
  const pkg = { exports: { '.': './dist/index.js', './css': './styles/all.css', './icons/*': './dist/icons/*.js' } };
  const out = pack({ 'dist/index.js': '' }, pkg, { onDisk: (f) => f === 'styles/all.css', docs: [{ file: 'README.md', text: "Use it:\nimport { Chip } from '@acme/ds/chip';\nimport '@acme/ds/icons/add';" }] });
  assert.deepEqual(said(out), [['pack-no-file', '@acme/ds/css'], ['pack-no-file', '@acme/ds/icons/*'], ['pack-no-file', '@acme/ds/chip']]);
  assert.match(out[0].fix, /add "styles" to "files"/);
  assert.match(out[2].says, /README\.md:2 tells people to import it/);
  assert.deepEqual(pack({ 'lib/index.js': '', 'lib/chip.js': '' }, { main: 'lib' }, { docs: [{ file: 'a.md', text: "import x from '@acme/ds/lib/chip'" }] }), [], 'with no exports, a file of the package is a path');
});

test('a pattern that names the same word twice opens the file where both are it', () => {
  const pkg = { exports: { './*': './dist/*/*.js' } };
  assert.deepEqual(pack({ 'dist/chip/chip.js': '' }, pkg), []);
  assert.deepEqual(said(pack({ 'dist/chip/icon.js': '' }, pkg)), [['pack-no-file', '@acme/ds/*']]);
});

test('types: beside the script, through a condition, and never read outside exports', () => {
  const files = { 'dist/index.mjs': 'export {};', 'dist/types.d.ts': '' };
  assert.deepEqual(pack(files, { exports: { '.': { types: './dist/types.d.ts', import: './dist/index.mjs' } } }), []);
  const [f] = pack(files, { types: './dist/types.d.ts', exports: { '.': './dist/index.mjs' } });
  assert.equal(f.kind, 'pack-no-types');
  assert.match(f.says, /"types" outside "exports" is not read/);
  assert.deepEqual(pack({ 'dist/index.mjs': 'export {};', 'dist/index.d.mts': '' }, { exports: './dist/index.mjs' }), []);
  assert.deepEqual(pack({ 'index.js': '' }, { exports: './index.js' }), [], 'a package in JavaScript is asked for none');
});

test('what a build drops: styles, a Vue file with styles, a custom element registered', () => {
  const files = { 'i.js': "import './a.css';\nexport { default as Chip } from './Chip.vue';\nimport './chip.js';", 'a.css': '', 'Chip.vue': '<template><b/></template><style>b{}</style>', 'chip.js': "customElements.define('acme-chip', class extends HTMLElement {});" };
  assert.deepEqual(said(pack(files, { exports: './i.js', sideEffects: false })), [['pack-dropped', 'a.css'], ['pack-dropped', 'Chip.vue'], ['pack-dropped', 'chip.js']]);
  assert.deepEqual(pack(files, { exports: './i.js', sideEffects: ['*.css', '**/*.vue', './chip.js'] }), []);
  assert.deepEqual(pack(files, { exports: './i.js' }), [], 'nothing said: a build keeps everything');
});

test('one framework: asked of the product for Vue, React and Angular, never of Lit', () => {
  const uses = (name, kind) => pack({ 'i.js': `import * as x from '${name}';` }, { exports: './i.js', [kind]: { [name]: '1' } });
  for (const name of ['vue', 'react', '@angular/core']) {
    assert.deepEqual(said(uses(name, 'dependencies')), [['pack-own-copy', name]], name);
    assert.deepEqual(uses(name, 'peerDependencies'), [], name);
  }
  assert.deepEqual(uses('lit', 'dependencies'), []);
  const built = pack({ 'i.js': '/**\n * @license React\n * react.production.js\n */\nvar a;' }, { exports: './i.js' });
  assert.deepEqual(said(built), [['pack-own-copy', 'i.js']], 'built in, with nothing listed');
  assert.deepEqual(packageFindings({ name: '@vue/server-renderer', pkg: { dependencies: { '@vue/runtime-dom': '3' } } }), [], 'the framework itself');
});

test('what only the repository has: a file, a short path, a development package, a folder, a private package', () => {
  const out = pack({ 'dist/i.js': "import a from './a.js';\nimport b from '@/b';\nimport c from 'clsx';\nimport d from 'node:path';\nimport e from '../../e.js';\nconst text = \"import f from 'f'\";" },
    { exports: './dist/i.js', devDependencies: { clsx: '2' }, dependencies: { '@acme/icons': 'file:../icons', '@acme/tokens': '1.0.0' } }, { siblings: { '@acme/tokens': true } });
  assert.deepEqual(said(out).map(([, p]) => p), ['dist/i.js', 'dist/i.js', 'clsx', 'dist/i.js', '@acme/icons', '@acme/tokens']);
  assert.ok(out.every((f) => f.kind === 'pack-repo-only'));
  const example = pack({ 'i.js': "throw new Error(\"write\\n  import x from './MyComponent'\");\nfunction pug() {\n  return require('pug');\n}\nconst lazy = () => import('maybe');\nconst r = /[`'\"]/;\nconst page = `\nimport a from './a.mjs';\n${lazy(`{`)}\nimport b from 'b';`;" }, { exports: './i.js', devDependencies: { pug: '3' } });
  assert.deepEqual(example, [], 'an example inside a text, and a package asked for only when it is there');
  assert.deepEqual(pack({ 'i.js': '', 'i.test.js': "import t from 'vitest';" }, { exports: './i.js' }), [], 'a file nothing opens is not followed');
});

test('which packages: never a private one, each a workspace publishes, and the folder an Angular build writes', () => {
  const root = project({ 'package.json': { name: 'acme', private: true, workspaces: ['packages/*'] }, 'packages/ds/package.json': { name: '@acme/ds', main: 'index.js' }, 'packages/docs/package.json': { name: '@acme/docs', private: true, main: 'x.js' },
    'packages/ng/package.json': { name: '@acme/ng' }, 'packages/ng/ng-package.json': { dest: '../../dist/ng' } });
  assert.deepEqual(publishedPackages(root).map((p) => [p.pkg.name, p.notBuilt ?? null]), [['@acme/ds', null], ['@acme/ng', 'dist/ng']]);
  assert.deepEqual(publishedPackages(project({ 'package.json': { name: 'site', scripts: {} } })), [], 'a project that publishes nothing');
});

test('packed by npm as a release would, and a build that is not there is said, never passed', () => {
  const root = project({ 'package.json': { name: '@acme/ds', version: '1.0.0', files: ['dist'], exports: { '.': './dist/index.js', './css': './src/all.css' } }, 'dist/index.js': 'export {};', 'src/all.css': 'a{}' });
  const r = packageCheckOf(root);
  assert.equal(r.packages[0].files, 2);
  assert.deepEqual(said(r.findings), [['pack-no-file', '@acme/ds/css']]);
  assert.match(packageLines(r)[1], /src\/all\.css is in the repository and left out of the package\. To fix it, add "src" to "files"/);
  const bare = packageCheckOf(project({ 'package.json': { name: '@acme/ds', exports: './dist/index.js' } }));
  assert.deepEqual(bare.findings, []);
  assert.match(packageLines(bare)[0], /Not checked: @acme\/ds, not built here \(no dist folder\)/);
  assert.match(packageLines(packageCheckOf(root, {}, { list: () => null }))[0], /npm could not list/);
});
