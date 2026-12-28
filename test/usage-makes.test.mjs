// What a product known by its repository makes without the system (usage-makes.mjs): hardcoded values, custom pieces and
// rebuilt components with their file and line, today and each day before, and the options it sets, in every framework.
// Invented names only (Acme, Shelf).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { classStyles, makesByDay, makesReader, makesToday, optionsSet } from '../lib/usage-makes.mjs';
import { countProducts } from '../lib/products-page.mjs';
import { nowOf, overWith } from '../lib/usage-products.mjs';
import { outsideIn } from '../lib/usage-details.mjs';
import { tempDir } from './helpers.mjs';

const write = (dir, files) => { for (const [f, t] of Object.entries(files)) { const p = join(dir, f); if (t == null) rmSync(p); else { mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, t); } } return dir; };
const git = (cwd, args, at) => { const r = spawnSync('git', ['-c', 'user.name=QA', '-c', 'user.email=qa@example.com', '-c', 'commit.gpgsign=false', '-c', 'core.autocrlf=false', ...args], { cwd, encoding: 'utf8', env: { ...process.env, ...(at ? { GIT_AUTHOR_DATE: at, GIT_COMMITTER_DATE: at } : {}) } }); assert.equal(r.status, 0, r.stderr); };
const CSS = ':root { --acme-text: #112233; --acme-popover-pad: 8px; --acme-spacing-2: 8px; --acme-surface: #f4f5f6; }\n.acme--button { color: var(--acme-text); }\n.acme--button--loud { color: red; }\n.acme--tile { padding: 8px; }\n.acme--tile--on { padding: 8px; }\n.acme--tile__head { margin: 0; }';
const COMPS = [{ name: 'Button', cls: '.acme--button' }, { name: 'Tile', cls: '.acme--tile' }];
const system = (css = CSS, components = COMPS) => { const root = write(tempDir('usage-makes-'), { 'package.json': '{"name":"@acme/ds"}', 'css/acme.css': css }); return { root, reader: makesReader(root, { paths: { themeCSS: 'css/acme.css' } }, { css, components }) }; };

// The same page in each framework: a panel of its own, a row that only places things, a dressed element the system also
// dresses, and a tile the product drew itself.
const STYLES = '.panel {\n  background: #f4f5f6;\n  border: 1px solid;\n  padding: 8px;\n}\n.row { display: flex; }\n.extra { background: red; border: 1px solid; }\n.bare { background: none; border: 0; }\n.tile { background: red; }\n';
const BODY = (c) => `<div ${c}="panel">A</div>\n<div ${c}="row">B</div>\n<div ${c}="acme--tile extra">C</div>\n<button ${c}="bare">D</button>\n<div ${c}="tile">E</div>`;
const PAGES = {
  React: { 'src/page.jsx': `import './page.css';\nexport const Page = () => <main>\n${BODY('className')}\n</main>;`, 'src/page.css': STYLES, at: ['src/page.jsx', 3, 'src/page.css', 2] },
  Vue: { 'src/page.vue': `<template><main>\n${BODY('class')}\n</main></template>\n<style scoped>\n${STYLES}</style>`, at: ['src/page.vue', 2, 'src/page.vue', 10] },
  Angular: { 'src/page.component.ts': "@Component({ selector: 'shelf-page', templateUrl: './page.component.html', styleUrls: ['./page.component.scss'] }) export class Page {}", 'src/page.component.html': BODY('class'), 'src/page.component.scss': STYLES, at: ['src/page.component.html', 1, 'src/page.component.scss', 2] },
  'Web Components': { 'src/page.js': `class Page extends LitElement {\n  static styles = css\`${STYLES}\`;\n  render() { return html\`${BODY('class')}\`; }\n}`, at: ['src/page.js', 12, 'src/page.js', 3] },
};
test('hardcoded values, custom pieces and rebuilt components are counted in every framework, with their file and line', () => {
  const { reader } = system();
  for (const [name, { at, ...files }] of Object.entries(PAGES)) {
    const got = makesToday(write(tempDir('usage-shelf-'), files), reader, { places: { Button: 1 }, product: 'Shelf' });
    assert.deepEqual(got.hardcoded, [{ file: at[2], line: at[3], kind: 'colour', value: '#f4f5f6', token: '--acme-surface' }, { file: at[2], line: at[3] + 2, kind: 'spacing', value: '8px', token: '--acme-spacing-2' }], `${name}: the token made for that property`);
    assert.deepEqual(got.outside, [{ name: 'panel', places: [{ file: at[0], line: at[1] }] }], `${name}: not what places things, what the system also dresses, or what takes a look off`);
    assert.deepEqual(got.own, [{ comp: 'Tile', classes: ['tile'], places: [{ file: at[0], line: at[1] + 4 }] }], name);
  }
});

test('a class is led to its own style: a module, a nested rule, a component of somebody\'s left out', () => {
  const { reader } = system(), of = (files) => makesToday(write(tempDir('usage-led-'), files), reader).outside;
  const dress = '{ background: red; border: 1px solid; }';
  assert.deepEqual(of({ 'a.jsx': "import s from './a.module.scss';\nexport const A = () => <p className={s.hint}><Card className={s.hint} /></p>;", 'a.module.scss': `.hint ${dress}`, 'b.jsx': 'export const B = () => <p className="hint" />;' }), [{ name: 'hint', places: [{ file: 'a.jsx', line: 2 }] }], 'a module reaches only the file that imports it, and a class on a component is not said there');
  assert.deepEqual(of({ 'a.vue': `<template><p :class="$style.hint">A</p></template>\n<style module>\n.hint ${dress}\n</style>` }), [{ name: 'hint', places: [{ file: 'a.vue', line: 1 }] }]);
  assert.deepEqual(of({ 'a.jsx': 'export const A = () => <p className="card__hint" />;', 'a.scss': `.card { &__hint ${dress} }` }), [{ name: 'card__hint', places: [{ file: 'a.jsx', line: 1 }] }]);
  assert.deepEqual(of({ 'a.jsx': 'export const A = () => <p className="hint" />;', 'a.scss': '.hint { border: 1px solid; }', 'b.scss': '.hint { background: red; }' }), [], 'two files each giving one look are not one piece');
  assert.deepEqual(classStyles('.a { .b { border: 1px solid; } }').c.b?.[0] > 0, true, 'a rule inside another is its own class\'s');
});

test('a piece whose look is taken off is no piece, in a page of one file either', () => {
  const at = (style) => outsideIn(`<style>.x { ${style} }</style><p class="x">A</p>`, { system: new Set() }).length;
  assert.deepEqual([at('background: none; border: 0;'), at('background: red; border: none;'), at('background: red; border: 1px solid;')], [0, 0, 1]);
});

test('what a product installs, builds, minifies, copies in, keeps by version or tests with is never read', () => {
  const { reader } = system(), text = STYLES;
  const files = Object.fromEntries(['node_modules/x/a.css', 'dist/a.css', 'vendor/a.css', 'docs/2026.11.02/a.css', 'src/a.min.css', '__tests__/a.css'].map((f) => [f, text]));
  const dir = write(tempDir('usage-others-'), { ...files, 'src/lib.css': `/*! lib v3.1.4 */\n${text}`, 'src/made.css': `/* @generated */\n${text}`, 'src/page.jsx': 'export const Page = () => <p style={{ padding: "8px" }} />;' });
  assert.deepEqual(makesToday(dir, reader), { hardcoded: [], own: [], outside: [] });
});

test('what the system gives nothing to look for by is not counted, never none', () => {
  const dir = write(tempDir('usage-none-'), { 'a.jsx': PAGES.React['src/page.jsx'], 'page.css': STYLES });
  const bare = makesToday(dir, system('.acme--button { color: red; }', COMPS).reader);
  assert.ok(!('hardcoded' in bare) && 'own' in bare, 'no token');
  assert.ok(!('hardcoded' in makesToday(dir, system(':root { --acme-font: serif; }\n.acme--button { color: red; }').reader)), 'a token, and none with a value to compare');
  const nameless = makesToday(dir, system(CSS, [{ name: 'Ribbon', cls: null }]).reader);
  assert.ok(!('own' in nameless) && 'hardcoded' in nameless, 'no component known by a class');
  assert.ok(!('hardcoded' in nowOf({ key: 'shelf', name: 'Shelf', components: [] }, { makes: bare })));
});

test('its past is read from its own history, kept by commit, and the page has each value once', () => {
  const { root, reader } = system(), dir = join(root, 'shelf'); mkdirSync(dir); git(dir, ['init', '-q', '-b', 'main']);
  const page = (c) => `export const Page = () => <p className="${c}" />;`;
  for (const [day, files] of [['2026-11-02', { 'a.css': '.a { padding: 8px; }' }], ['2026-11-04', { 'a.css': '.a { padding: 8px; }\n.b { margin: 8px; }\n.panel { background: red; border: 1px solid; }', 'a.jsx': page('panel') }], ['2026-11-06', { 'a.css': '.tile { background: #f4f5f6; }', 'a.jsx': page('tile') }]]) { write(dir, files); git(dir, ['add', '-A']); git(dir, ['commit', '-qm', 'x'], `${day}T10:00:00Z`); }
  const days = ['2026-11-01', '2026-11-03', '2026-11-05', '2026-11-07'], ends = days.map((d) => new Date(`${d}T23:59:59Z`)), keep = join(root, 'kept'), uses = { shelf: days.map(() => ({ Button: 1 })) };
  const read = (r = reader) => makesByDay([{ key: 'shelf', dir, name: 'Shelf' }], r, { ends, keep, uses }).shelf, past = read();
  assert.deepEqual(past, [null, { hardcoded: [['8px', '--acme-spacing-2', 1]], own: [], outside: [] }, { hardcoded: [['8px', '--acme-spacing-2', 2]], own: [], outside: [['panel', 1]] }, { hardcoded: [['#f4f5f6', '--acme-surface', 1]], own: ['Tile'], outside: [] }]);
  const file = join(keep, 'shelf.makes.json'), had = readFileSync(file, 'utf8'); assert.match(had, /8px/);
  writeFileSync(file, had.replaceAll('8px', '9px')); assert.equal(read()[1].hardcoded[0][0], '9px', 'kept by commit');
  assert.equal(read(system(CSS.replace('#112233', '#332211')).reader)[1].hardcoded[0][0], '8px', 'another system: counted again');
  const entry = nowOf({ key: 'shelf', name: 'Shelf', components: [] }, { places: { Button: 1 }, makes: makesToday(dir, reader, { places: { Button: 1 }, product: 'Shelf' }) });
  const over = (makes) => overWith(null, { products: [entry] }, { days, uses, makes, names: ['Button'] }).products[0], shelf = over({ shelf: past });
  assert.deepEqual([shelf.hardcoded, shelf.hardcodedList, shelf.hardcodedTimes], [[null, 1, 2, 1], [['8px', '--acme-spacing-2'], ['#f4f5f6', '--acme-surface']], [[1, { 0: 1 }], [2, { 0: 2 }], [3, { 0: 0, 1: 1 }]]]);
  assert.deepEqual([shelf.outside, shelf.outsideList, shelf.outsideTimes, shelf.own, shelf.ownNames], [[null, 0, 1, 0], ['panel'], [[1, {}], [2, { 0: 1 }], [3, { 0: 0 }]], [null, 0, 0, 1], [[1, []], [3, ['Tile']]]]);
  assert.deepEqual(over({}).hardcoded, [null, null, null, 1], 'a past nobody read is no zero');
});

const BUTTON = { name: 'Button', cls: '.acme--button', codeConnect: { props: [{ code: 'kind', values: { Main: 'primary', Quiet: 'ghost' } }] },
  controls: [{ label: 'Style', prop: 'kind', type: 'VARIANT', default: 'Main', fromCode: true, inFigma: true, options: [{ label: 'Main' }, { label: 'Quiet' }] }, { label: 'Wide', prop: 'wide', type: 'BOOLEAN', default: false, fromCode: true }] };
test('the options set on a component are read from its tag, in every framework', () => {
  const said = { React: ['a.jsx', ['<Button kind="ghost" wide>', '<Button wide={false}>', '<Button kind={tone} {...rest}>']],
    Vue: ['a.vue', ['<Button kind="ghost" :wide="true">', '<Button :wide="false">', '<Button :kind="tone" v-bind="rest">']],
    Angular: ['a.html', ['<acme-button kind="ghost" [wide]="true">', '<acme-button [wide]="false">', '<acme-button [kind]="tone" [wide]="isWide">']],
    'Web Components': ['a.js', ['<acme-button kind="ghost" wide>', '<acme-button>', '<acme-button kind="${tone}" ?wide=${isWide}>']] };
  for (const [name, [file, tags]] of Object.entries(said)) assert.deepEqual(optionsSet(tags.map((open) => ({ name: 'Button', open, file })), [BUTTON]), { Button: [{ option: 'Style: Quiet', on: 1, off: 1, unread: 1 }, { option: 'Wide', on: 1, off: 1, unread: 1 }] }, name);
});

test('a repository\'s options come with its count of components', async () => {
  const root = write(tempDir('usage-options-'), { 'package.json': JSON.stringify({ name: '@acme/ds', version: '2.0.0', source: 'src/index.js' }), 'src/index.js': "export { Button } from './Button.jsx';", 'src/Button.jsx': 'export const Button = () => <button className="acme--button" />;',
    'products.json': JSON.stringify({ products: [{ repo: 'acme/shelf', name: 'Shelf' }] }) });
  write(join(root, '.design-system-engine-out/products/shelf'), { 'package.json': '{"name":"shelf","dependencies":{"@acme/ds":"1.0.0"}}', 'a.jsx': "import { Button } from '@acme/ds';\nexport const A = () => <p><Button kind=\"ghost\">A</Button><Button>B</Button></p>;" });
  const got = await countProducts(root, {}, { components: [BUTTON], productList: [] }, { plugs: [], pairing: { pairOf: () => ({ file: 'src/Button.jsx' }) } });
  assert.deepEqual(got.options.shelf?.Button?.[0], { option: 'Style: Quiet', on: 1, off: 1, unread: 0 });
});
