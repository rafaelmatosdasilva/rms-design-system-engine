// What a system keeps in packages of its own: the icons its code imports, and its motion (system-packages.mjs), and a
// structure snapshot whose components are where nothing reads them (structure-file.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { typeByWidth } from '../lib/code-type.mjs';
import { existsSync, mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { iconImports, iconId, packageIcons, packagePictograms, packageColours, packageMotion, motionPackages, packageBreakpoints, packageRadii, packageType, sourceBreakpoints, mediaBreakpoints, codeBreakpoints, systemBreakpoints, ownSources, packageTitle, systemTitle } from '../lib/system-packages.mjs';
import { looseStructure, looseStructureLine } from '../lib/structure-file.mjs';
import { allVariables } from '../lib/control-center-data.mjs';
import { sourceFiles } from '../lib/code-roots.mjs';
import { tempDir } from './helpers.mjs';

const TEST = fileURLToPath(new URL('.', import.meta.url));
const project = (files, link = {}) => {
  const root = tempDir('system-packages-');
  for (const [p, text] of Object.entries(files)) { mkdirSync(join(root, p, '..'), { recursive: true }); writeFileSync(join(root, p), typeof text === 'string' ? text : JSON.stringify(text)); }
  for (const [name, from] of Object.entries(link)) { mkdirSync(join(root, 'node_modules', name, '..'), { recursive: true }); symlinkSync(from, join(root, 'node_modules', name), 'junction'); }
  return root;
};
const code = (text) => [{ file: 'src/Tile.js', text }];
const PATH = 'M4 4h16v16H4z';

test('the icons a file imports are read by name, once, never a type, a local file or another package', () => {
  const found = iconImports([
    { file: 'a.tsx', text: "import { Add, WarningAltFilled as Warn, type IconProps } from '@acme/icons-react';\nimport type { Size } from '@acme/icons-react';\nimport { Add } from '@acme/icons-react';\nimport { Tile } from '@acme/react';" },
    { file: 'b.ts', text: "import Close from '@acme/icons/es/close/16.js';\nimport Own from './icons/own';\n/* import { Gone } from '@acme/icons-react'; */" },
  ]);
  assert.deepEqual(found.map((x) => [x.from, x.name]), [['@acme/icons-react', 'Add'], ['@acme/icons-react', 'WarningAltFilled'], ['@acme/icons/es/close/16.js', 'default']]);
  assert.equal(iconId('WarningAltFilled'), 'warning-alt-filled');
});

test('only the icons imported are drawn, from any form a package keeps them in', () => {
  const root = project({
    'package.json': { name: '@acme/ui' },
    'node_modules/@acme/icons/package.json': { name: '@acme/icons', main: 'index.js' },
    'node_modules/@acme/icons/index.js': `
      console.log('READ nothing: a package that speaks as it loads');
      exports.Markup = '<svg viewBox="0 0 24 24"><path d="${PATH}"/></svg>';
      exports.Described = { elem: 'svg', attrs: { viewBox: '0 0 32 32' }, content: [{ elem: 'path', attrs: { d: '${PATH}' } }] };
      exports.Listed = [['path', { d: '${PATH}', key: 'a1' }]];
      exports.Boxed = { icon: [512, 256, [], 'f000', '${PATH}'] };
      exports.Template = (options) => ({ _$litType$: 2, strings: ['<svg viewBox="0 0 20 20" class="', '"><path d="${PATH}"/></svg>'], values: [options.class] });
      exports.Unused = exports.Markup;
      exports.NoIcon = { some: 'thing' };`,
  });
  const icons = packageIcons(root, code("import { Markup, Described, Listed, Boxed, Template, NoIcon, Missing } from '@acme/icons';"));
  assert.deepEqual(icons.map((x) => x.id), ['boxed', 'described', 'listed', 'markup', 'template']);
  for (const x of icons) assert.match(x.symbol, /<symbol id="[\w-]+" viewBox="0 0 \d+ \d+"[^>]*>[\s\S]*M4 4h16v16H4z/, x.id);
  assert.deepEqual(packageIcons(root, code("import { Add } from '@acme/other-icons';")), [], 'a package that is not installed');
});

for (const [name, dir, link, body] of [
  ['React', '.react-tools', ['react', 'react-dom', 'scheduler'], `const R = require('react'); exports.Add = R.forwardRef((p, ref) => R.createElement('svg', { ref, viewBox: '0 0 32 32' }, R.createElement('path', { d: '${PATH}' })));`],
  ['Vue', '.vue-tools', ['vue'], `const V = require('vue'); exports.Add = { name: 'Add', render: () => V.h('svg', { viewBox: '0 0 32 32' }, [V.h('path', { d: '${PATH}' })]) };`],
]) {
  const from = join(TEST, dir, 'node_modules');
  test(`${name}: an icon that is a component is drawn by the project's own ${name}`, { skip: existsSync(join(from, link[0])) ? false : `no ${name} build tools (node test/tools.mjs)` }, () => {
    const root = project({ 'package.json': { name: '@acme/ui' }, 'node_modules/@acme/icons/package.json': { name: '@acme/icons', main: 'index.js' }, 'node_modules/@acme/icons/index.js': body },
      Object.fromEntries(link.filter((n) => existsSync(join(from, n))).map((n) => [n, join(from, n)])));
    const [icon] = packageIcons(root, code("import { Add } from '@acme/icons';"));
    assert.equal(icon?.id, 'add'); assert.match(icon.symbol, /viewBox="0 0 32 32"[\s\S]*M4 4h16v16H4z/);
  });
}

test('the motion package of the system’s own scope gives each duration and curve once, under its fullest name', () => {
  const root = project({
    'package.json': { name: '@acme/react' },
    'node_modules/@acme/motion/package.json': { name: '@acme/motion', main: 'index.js' },
    'node_modules/@acme/motion/index.js': "exports.fast01 = '80ms'; exports.durationFast01 = '80ms'; exports.durationSlow01 = '0.4s'; exports.easings = { exit: { calm: 'cubic-bezier(0.2, 0, 1, 0.9)' } }; exports.names = ['fast01']; exports.version = '2';",
    'node_modules/@other/motion/package.json': { name: '@other/motion' },
  });
  assert.deepEqual(motionPackages(root), ['@acme/motion']);
  const m = packageMotion(root);
  assert.deepEqual(m.durations.map((d) => [d.name, d.ms]), [['duration-fast-01', 80], ['duration-slow-01', 400]]);
  assert.deepEqual(m.easings, [{ name: 'easings-exit-calm', value: 'cubic-bezier(0.2, 0, 1, 0.9)' }]);
  assert.equal(m.from, '@acme/motion');
  assert.equal(packageMotion(project({ 'package.json': { name: 'acme' } })), null, 'no scope, no guess');
});

test('the breakpoints a package of the system’s own scope exports are read in pixels, narrowest first', () => {
  const root = project({ 'package.json': { name: '@acme/react' }, 'node_modules/@acme/layout/package.json': { name: '@acme/layout', main: 'index.js' },
    'node_modules/@acme/layout/index.js': "exports.breakpoints = { wide: { width: '66rem', columns: 16 }, small: { width: '20rem' }, mid: '672px', huge: 1600 };" });
  assert.deepEqual(packageBreakpoints(root), [{ value: 'small', label: 'small', px: 320 }, { value: 'mid', label: 'mid', px: 672 }, { value: 'wide', label: 'wide', px: 1056 }, { value: 'huge', label: 'huge', px: 1600 }]);
  assert.deepEqual(packageBreakpoints(project({ 'package.json': { name: '@acme/react' } })), []);
});

test('a system that is code alone gives its breakpoints from its tokens, its own source, or its media queries', () => {
  const of = (text) => sourceBreakpoints([{ file: 'src/theme.ts', text }]).map((w) => `${w.label} ${w.px}`);
  assert.deepEqual(of("export const breakpoints: Record<string, number> = { sm: 640, md: 768 };"), ['sm 640', 'md 768']);
  assert.deepEqual(of("export const theme = { color: { ink: '#111' }, breakpoints: { small: '30rem', // phones\n wide: { width: '64rem', columns: 12 } } };"), ['small 480', 'wide 1024']);
  assert.deepEqual(of('$breakpoints: (\n  narrow: 480px,\n  wide: 1200px\n);'), ['narrow 480', 'wide 1200']);
  assert.deepEqual(of('const breakpoints = useBreakpoints(); const screens = { a: 1 };'), [], 'nothing that is no width');
  const css = '@media (min-width: 42rem) { .a {} } @media screen and (width >= 672px) { .b {} } @media (min-width: 1056px) { .c {} } @media (min-width: 1056px) { .d {} } @media (min-width: 777px) { .e {} } @media (max-width: 500px) { .f {} } @media (max-width: 500px) { .g {} }';
  assert.deepEqual(mediaBreakpoints(css).map((w) => w.label), ['672px', '1056px']);
  const root = project({ 'package.json': { name: 'acme' } }), files = [{ file: 'a.ts', text: 'const breakpoints = { sm: 640, md: 768 }' }];
  assert.deepEqual(codeBreakpoints(root, { css: ':root { --breakpoint-md: 700px; --breakpoint-lg: 60em; }' + css, files }).map((w) => w.label), ['md', 'lg'], 'its tokens first');
  assert.deepEqual(codeBreakpoints(root, { css, files }).map((w) => w.label), ['sm', 'md'], 'then the names in its source');
  assert.deepEqual(codeBreakpoints(root, { css }).map((w) => w.px), [672, 1056], 'then what its media queries say');
});

test("the system's breakpoints are its own, never those a product beside it names", () => {
  const root = project({ 'package.json': { name: '@acme/react' }, 'ds-config.json': {}, 'src/Tile.jsx': 'export const Tile = () => <p />;', 'src/Tile.test.jsx': 'const breakpoints = { a: 500, b: 700 };',
    'node_modules/@acme/layout/package.json': { name: '@acme/layout', main: 'index.js' }, 'node_modules/@acme/layout/index.js': "exports.breakpoints = { sm: { width: '20rem' }, lg: { width: '66rem' } };",
    '.design-system-engine-out/products/shop/package.json': { name: 'shop' }, '.design-system-engine-out/products/shop/src/theme.js': 'export const breakpoints = { PHONE_MAX: 600, TABLET_MIN: 601 };',
    'products.json': { products: [{ repo: 'acme/shop' }] } });
  assert.ok(sourceFiles(root, {}).some((f) => /products\/shop/.test(f.file)), 'the product is read as code');
  assert.deepEqual(ownSources(root, {}).map((f) => f.file).filter((f) => /shop|test/.test(f)), []);
  assert.deepEqual(systemBreakpoints(root, {}).map((b) => `${b.label} ${b.px}`), ['sm 320', 'lg 1056']);
});

test('a package that throws as it loads leaves its motion out and stops nothing', () => {
  assert.equal(packageMotion(project({ 'package.json': { name: '@acme/react' }, 'node_modules/@acme/motion/package.json': { name: '@acme/motion', main: 'index.js' }, 'node_modules/@acme/motion/index.js': "throw new Error('no');" })), null);
});

test('a structure snapshot with its components at the top is named, one as it should be is not', () => {
  assert.deepEqual(looseStructure({ _meta: {}, Tile: { h: 40 }, Shelf: { h: 80 } }), ['Tile', 'Shelf']);
  assert.deepEqual(looseStructure({ _meta: {}, components: { Tile: {} } }), []);
  assert.deepEqual(looseStructure(null), []);
  assert.match(looseStructureLine(['Tile'], 'css/figma-structure.snapshot.json'), /its 1 component is at the top of the file/);
});

test('a colour that points at a library read elsewhere takes the colour read for each mode', () => {
  const [t] = allVariables({ color: { 'day-theme': { 'Tile/tile-brand': '#1155ee' }, 'night-theme': { 'Tile/tile-brand': '#77aaff' } },
    figmaTokens: { collections: [{ name: 'Theme', modes: ['Day Theme', 'Night Theme'] }], tokens: [{ name: 'Tile/tile-brand', collection: 'Theme', kind: 'COLOR', values: { 'Day Theme': null, 'Night Theme': null }, aliases: { 'Day Theme': 'Palette/Blue', 'Night Theme': 'Palette/Sky' } }] } });
  assert.deepEqual(t.values, ['#1155ee', '#77aaff']);
  assert.deepEqual(t.aliases, ['Palette/Blue', 'Palette/Sky']);
});

test('a system whose settings give no name is called by its scope, never by its package address', () => {
  assert.deepEqual(['@acme/react', '@acme/web-components', '@acme/design-system', '@north-shore/ui', 'acme-ui', undefined].map(packageTitle), ['Acme', 'Acme', 'Acme design system', 'North shore', 'acme-ui', '']);
});

test('the name the team writes for its system comes before its package name, another system it names never', () => {
  const of = (pkg, readme, figmaFile) => systemTitle(project({ 'package.json': pkg, ...(readme ? { 'README.md': readme } : {}) }), { figmaFile });
  assert.equal(of({ name: '@acme/react', description: 'React components for the Acme Design System' }), 'Acme Design System');
  assert.equal(of({ name: '@acme/react' }, '# React Acme One Design System\n\nWords'), 'Acme One Design System');
  assert.equal(of({ name: '@acme/react' }, '# acme', 'Acme Design System (v2)'), 'Acme Design System');
  assert.equal(of({ name: '@acme/react', description: 'Built on the Northwind Design System' }), 'Acme');
  assert.equal(systemTitle(project({})), '');
});

test('the base palette a package of the system’s own scope exports is read ramp by ramp, never a hover shade or a single colour', () => {
  const root = project({ 'package.json': { name: '@acme/react' }, 'node_modules/@acme/colors/package.json': { name: '@acme/colors', main: 'index.js' },
    'node_modules/@acme/colors/index.js': "exports.blue = { 10: '#eef4ff', 50: '#3366ff', 90: '#001144' }; exports.paleStone = { 10: '#f2f4f8', 50: '#878d96', 90: '#21272a' }; exports.blueHover = { 10: '#dde8ff', 50: '#2255ee', 90: '#112255' }; exports.white = { 0: '#ffffff' }; exports.blue50 = '#3366ff'; exports.colors = { blue: exports.blue };" });
  assert.deepEqual(packageColours(root), [{ name: 'Blue', steps: [['10', '#eef4ff'], ['50', '#3366ff'], ['90', '#001144']] }, { name: 'Pale stone', steps: [['10', '#f2f4f8'], ['50', '#878d96'], ['90', '#21272a']] }]);
  assert.deepEqual(packageColours(project({ 'package.json': { name: 'acme' } })), []);
});

test('the radii a package of the system’s own scope exports are read in pixels', () => {
  const root = project({ 'package.json': { name: '@acme/react' }, 'node_modules/@acme/layout/package.json': { name: '@acme/layout', main: 'index.js' },
    'node_modules/@acme/layout/index.js': "exports.borderRadius = { 'radius-large': '1rem', 'radius-none': '0px', 'radius-small': 4, 'radius-odd': '50%' }; exports.borderRadius16 = '1rem';" });
  assert.deepEqual(packageRadii(root), [{ name: 'radius-none', px: 0 }, { name: 'radius-small', px: 4 }, { name: 'radius-large', px: 16 }]);
  assert.deepEqual(packageRadii(project({ 'package.json': { name: 'acme' } })), []);
});

test('the text styles a package of the system’s own scope exports, each with what it changes from a breakpoint up', () => {
  const root = project({ 'package.json': { name: '@acme/react' }, 'node_modules/@acme/type/package.json': { name: '@acme/type', main: 'index.js' },
    'node_modules/@acme/type/index.js': "exports.body01 = { fontSize: '14px', fontWeight: 400, lineHeight: 1.4 }; exports.show01 = { fontSize: '2rem', lineHeight: 1.25, breakpoints: { md: { fontSize: '3rem' }, lg: { lineHeight: 1.1 } } }; exports.styles = { body01: exports.body01 }; exports.weights = { light: 300 };" });
  const styles = packageType(root);
  assert.deepEqual(styles, { body01: { size: '14px', weight: '400', lh: '1.4' }, show01: { size: '2rem', lh: '1.25', at: { md: { size: '3rem' }, lg: { lh: '1.1' } } } });
  assert.deepEqual(packageType(project({ 'package.json': { name: 'acme' } })), {});
  const type = { family: null, styles: [{ scale: 'show 01', size: { var: '--a', value: '2rem' }, lh: { var: '--b', value: '1.25' } }, { scale: 'body 01', size: { var: '--c', value: '14px' } }] };
  const widths = [{ value: 'sm', label: 'sm', px: 320 }, { value: 'md', label: 'md', px: 672 }, { value: 'lg', label: 'lg', px: 1056 }], by = typeByWidth(type, widths, styles);
  assert.deepEqual(by.styles[0].at, { sm: { size: '2rem', lh: '1.25' }, md: { size: '3rem', lh: '1.25' }, lg: { size: '3rem', lh: '1.1' } }, 'what one does not say stays as the one under it left it');
  assert.equal(by.styles[1].at, undefined);
  assert.equal(typeByWidth(type, widths, {}).widths, undefined, 'no style that changes: no breakpoints to choose');
});

test('the pictograms a package of the system’s own scope keeps as files are all read, each with ids of its own', () => {
  const root = project({ 'package.json': { name: '@acme/react' }, 'node_modules/@acme/pictograms/package.json': { name: '@acme/pictograms' },
    'node_modules/@acme/pictograms/svg/harbor.svg': '<svg viewBox="0 0 32 32"><g id="a"/><use href="#a"/></svg>', 'node_modules/@acme/pictograms/svg/anchor.svg': '<svg width="48" height="48"><path d="M0,0\t1,1"/></svg>',
    'node_modules/@acme/pictograms/art/harbor.svg': '<svg viewBox="0 0 1 1"/>', 'node_modules/@other/pictograms/svg/no.svg': '<svg viewBox="0 0 1 1"></svg>' });
  assert.deepEqual(packagePictograms(root), [
    { id: 'anchor', svg: '<svg viewBox="0 0 48 48"><path d="M0,0 1,1"/></svg>' },
    { id: 'harbor', svg: '<svg viewBox="0 0 32 32"><g id="pictogram-harbor__a"/><use href="#pictogram-harbor__a"/></svg>' }]);
  assert.deepEqual(packagePictograms(project({ 'package.json': { name: 'acme' } })), []);
});
