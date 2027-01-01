// The tokens straight out of a Figma file, with no project: a folder with no ds-config.json, no package.json and no
// git gets every format asked for, each a view of one dictionary, and nothing a person wrote is written over. Every
// name below is invented.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, existsSync, readdirSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { exportTokens, formatsAsked, fileNameOf, ALL, nextLines, figmaFile } from '../lib/token-export-run.mjs';
import { tempDir } from './helpers.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const AUDIT = join(HERE, '..', 'audit.mjs');
const DEMO = join(HERE, 'fixtures', 'demo-ds', 'src', 'figma-vars.snapshot.json');
const LINK = 'https://www.figma.com/design/AcmeKey0123456/Acme-Design-System?node-id=0-1';
const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor;
const cli = (cwd, ...args) => spawnSync(process.execPath, [AUDIT, ...args], { cwd, encoding: 'utf8', env: { ...process.env, DESIGN_SYSTEM_ENGINE_FIGMA_CLI: 'none', DESIGN_SYSTEM_ENGINE_FIGMA_CONSOLE: 'none', FIGMA_TOKEN: '' } });

test('the formats as people say them, one, several or all, and a word that is none of them named', () => {
  assert.deepEqual(formatsAsked('css').formats, ['css']);
  assert.deepEqual(formatsAsked('CSS, scss and json').formats, ['css', 'scss', 'json']);
  assert.deepEqual(formatsAsked('dtcg,sass,wp,studio,sd').formats, ['json', 'scss', 'wordpress', 'tokens-studio', 'style-dictionary']);
  assert.deepEqual(formatsAsked('all').formats, ALL);
  assert.deepEqual(formatsAsked('css,pdf'), { formats: ['css'], unknown: ['pdf'] });
  assert.equal(fileNameOf(LINK), 'Acme Design System');
  assert.equal(fileNameOf('https://www.figma.com/design/AcmeKey0123456/Acme---Mobile-App?node-id=1-5'), 'Acme Mobile App', 'a dash in its name is no gap of three spaces');
  assert.equal(fileNameOf('https://www.figma.com/design/AcmeKey0123456/branch/Br4nchKey01/Acme'), null);
});

test('in a folder with no project, every format is written from one snapshot and nothing asks for a config', () => {
  const dir = tempDir('export-');
  assert.ok(!existsSync(join(dir, 'ds-config.json')) && !existsSync(join(dir, 'package.json')) && !existsSync(join(dir, '.git')));
  const r = cli(dir, '--export-tokens', LINK, '--as', 'all', '--from', DEMO);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.doesNotMatch(r.stdout + r.stderr, /ds-config/);
  assert.match(r.stdout, /✅ 17 tokens from Acme Design System: 2 modes \(Light, Dark\)/);
  for (const f of ['tokens.css', '_tokens.scss', 'tokens.json', 'style-dictionary.json', 'tokens-studio.json', 'wordpress/theme.json', 'wordpress/styles/dark.json']) assert.ok(existsSync(join(dir, 'tokens', f)), f);
  assert.deepEqual(readdirSync(dir).sort(), ['tokens'], 'nothing is written outside the output folder');
  const css = readFileSync(join(dir, 'tokens', 'tokens.css'), 'utf8');
  assert.match(css, /:root \{\n {2}--surface-page-color: #ffffff;/);
  assert.match(css, /\[data-mode="dark"\] \{\n {2}--surface-page-color: #10151f;/);
  assert.match(readFileSync(join(dir, 'tokens', '_tokens.scss'), 'utf8'), /\$mode-modes: \(\n {2}light: \(/);
  assert.match(r.stdout, /The components' styles need the design system's code/, 'a WordPress theme with no project says what it leaves out');
  assert.match(r.stdout, /9 tokens have a value in another mode, which Style Dictionary's file has no place for: tokens\.json carries them/);
  // The same export again is the same files, and --out names another folder.
  assert.equal(cli(dir, '--export-tokens', LINK, '--as', 'all', '--from', DEMO).status, 0);
  assert.equal(cli(dir, '--export-tokens', LINK, '--as', 'scss', '--from', DEMO, '--out', 'styles/tokens').status, 0);
  assert.ok(existsSync(join(dir, 'styles', 'tokens', '_tokens.scss')));
});

// The SCSS compiles with the real Sass (the one test/.vue-tools pins), used as a team would: a variable, and a loop
// over the modes map. The CSS is the same tokens, so the light and dark values must agree with it.
const SASS = join(HERE, '.vue-tools', 'node_modules', 'sass', 'sass.node.mjs');
test('the SCSS compiles with Sass, and a loop over its modes gives each mode\'s value', { skip: existsSync(SASS) ? false : 'no Sass (npm ci --prefix test/.vue-tools)' }, async () => {
  const dir = tempDir('export-sass-');
  assert.equal(cli(dir, '--export-tokens', LINK, '--as', 'scss,css', '--from', DEMO).status, 0);
  const sass = await import(pathToFileURL(SASS).href);   // a path on Windows (D:\…) is no URL the loader takes
  const src = "@use 'sass:map';\n@use 'tokens' as t;\n.btn { color: t.$button-text-color; padding: t.$padding-s; }\n@each $mode, $vals in t.$mode-modes { [data-mode='#{$mode}'] .btn { background: map.get($vals, button-background-color); } }\n";
  const { css } = sass.compileString(src, { loadPaths: [join(dir, 'tokens')] });
  assert.match(css, /\.btn \{\n {2}color: #ffffff;\n {2}padding: 8px;\n\}/);
  assert.match(css, /\[data-mode=light\] \.btn \{\n {2}background: #1f5fd6;/);
  assert.match(css, /\[data-mode=dark\] \.btn \{\n {2}background: #5b8def;/);
  const plain = readFileSync(join(dir, 'tokens', 'tokens.css'), 'utf8');
  assert.match(plain, /--button-background-color: #1f5fd6;[\s\S]*\[data-mode="dark"\] \{[\s\S]*--button-background-color: #5b8def;/, 'the CSS says the same values');
});

test('a file the export did not write, or one changed by hand since, is never written over', () => {
  const dir = tempDir('export-theirs-');
  mkdirSync(join(dir, 'tokens'));
  writeFileSync(join(dir, 'tokens', 'tokens.css'), ':root { --mine: 1px; }\n');
  let r = cli(dir, '--export-tokens', LINK, '--as', 'css,json', '--from', DEMO);
  assert.equal(r.status, 1, r.stdout);
  assert.match(r.stdout, /nothing was written: tokens\/tokens\.css \(no export wrote it\)/);
  assert.equal(readFileSync(join(dir, 'tokens', 'tokens.css'), 'utf8'), ':root { --mine: 1px; }\n');
  assert.ok(!existsSync(join(dir, 'tokens', 'tokens.json')), 'not one file of the export is written when one is refused');
  const other = tempDir('export-edited-');
  assert.equal(cli(other, '--export-tokens', LINK, '--as', 'css', '--from', DEMO).status, 0);
  writeFileSync(join(other, 'tokens', 'tokens.css'), readFileSync(join(other, 'tokens', 'tokens.css'), 'utf8') + '/* a line of mine */\n');
  r = cli(other, '--export-tokens', LINK, '--as', 'css', '--from', DEMO);
  assert.match(r.stdout, /changed by hand after the last export/);
  // A value changed by hand is named with its line and the value this export writes there.
  const at = join(other, 'tokens', 'tokens.css');
  const text = readFileSync(at, 'utf8');
  const [, name, value] = /(--[\w-]+): (#[0-9a-f]{6});/.exec(text);
  writeFileSync(at, text.replace(`${name}: ${value};`, `${name}: #123456;`));
  const line = text.slice(0, text.indexOf(`${name}: ${value};`)).split('\n').length;
  r = cli(other, '--export-tokens', LINK, '--as', 'css', '--from', DEMO);
  assert.ok(r.stdout.includes(`line ${line}, ${name} is #123456 where this export writes ${value}`), r.stdout);
});

test('what the command needs is said, with the formats there are', () => {
  const dir = tempDir('export-asks-');
  let r = cli(dir, '--export-tokens', LINK, '--as', 'pdf');
  assert.equal(r.status, 2);
  assert.match(r.stdout, /pdf: not a format the engine writes\. It writes own, css, scss, json, style-dictionary, tokens-studio, wordpress or all/);
  r = cli(dir, '--export-tokens', LINK);
  assert.equal(r.status, 2);
  assert.match(r.stdout, /say which format/);
  r = cli(dir, '--export-tokens', 'not-a-link', '--as', 'css');
  assert.equal(r.status, 2);
  assert.match(r.stdout, /is not a link to a Figma file/);
  assert.deepEqual(readdirSync(dir), [], 'a command that was not right writes nothing');
});

// The Figma tool of the session reads Figma when figma-cli and Figma Console MCP do not answer: the run writes the
// scripts, each answer is saved as it came, and the same command again writes the files. Here a stand-in Figma file
// with two collections, two modes and an alias answers the very scripts the run wrote.
function standInFigma() {
  const rgb = (r, g, b) => ({ r, g, b, a: 1 });
  const vars = {
    n9: { id: 'n9', name: 'color/neutral/900', resolvedType: 'COLOR', variableCollectionId: 'prim', valuesByMode: { P: rgb(0.1, 0.1, 0.2) } },
    n0: { id: 'n0', name: 'color/neutral/50', resolvedType: 'COLOR', variableCollectionId: 'prim', valuesByMode: { P: rgb(0.98, 0.98, 0.98) } },
    tx: { id: 'tx', name: 'text/primary', resolvedType: 'COLOR', variableCollectionId: 'theme', valuesByMode: { L: { type: 'VARIABLE_ALIAS', id: 'n9' }, D: { type: 'VARIABLE_ALIAS', id: 'n0' } } },
    gp: { id: 'gp', name: 'space/4', resolvedType: 'FLOAT', variableCollectionId: 'prim', valuesByMode: { P: 16 }, scopes: ['GAP'] },
  };
  for (const v of Object.values(vars)) Object.assign(v, { scopes: v.scopes ?? ['ALL_SCOPES'], description: '', remote: false });
  const collections = [
    { id: 'prim', name: 'Primitives', modes: [{ modeId: 'P', name: 'Value' }], variableIds: ['n9', 'n0', 'gp'] },
    { id: 'theme', name: 'Theme', modes: [{ modeId: 'L', name: 'Light' }, { modeId: 'D', name: 'Dark' }], variableIds: ['tx'] },
  ];
  return {
    variables: { getLocalVariableCollectionsAsync: async () => collections, getVariableByIdAsync: async (id) => vars[id] ?? null, getLocalVariablesAsync: async () => Object.values(vars) },
    getLocalTextStylesAsync: async () => [], getLocalEffectStylesAsync: async () => [],
  };
}

test('through the Figma tool: the scripts to run, then the same command again writes the files, aliases kept', async () => {
  const dir = tempDir('export-tool-'), figma = standInFigma(), deps = { readWithRunner: async () => null };
  let r = await exportTokens({ link: LINK, as: 'css,scss', cwd: dir, deps });
  for (let round = 0; r.next && round < 5; round++) {
    assert.match(nextLines(r, dir).at(-1), /use_figma, file key AcmeKey0123456.*run the same command again/);
    for (const s of r.next) {
      const script = readFileSync(s.script, 'utf8');
      assert.doesNotMatch(script, /\.set[A-Z]\w*\(|\.remove\(|create[A-Z]\w*\(/, 'each script only reads');
      writeFileSync(s.save, JSON.stringify(await new AsyncFunction('figma', script)(figma)));
    }
    r = await exportTokens({ link: LINK, as: 'css,scss', cwd: dir, deps });
  }
  assert.ok(r.ok, JSON.stringify(r));
  assert.match(r.lines.join('\n'), /✅ 4 tokens from Acme Design System: 2 collections, 2 modes \(Light, Dark\), 1 alias kept as references/);
  const css = readFileSync(join(dir, 'tokens', 'tokens.css'), 'utf8');
  assert.match(css, /--text-primary: var\(--color-neutral-900\);/);
  assert.match(css, /\[data-theme="dark"\] \{\n {2}--text-primary: var\(--color-neutral-50\);/);
  assert.match(css, /--space-4: 16px;/);
  const scss = readFileSync(join(dir, 'tokens', '_tokens.scss'), 'utf8');
  assert.ok(scss.indexOf('$color-neutral-900:') < scss.indexOf('$text-primary: $color-neutral-900;'), 'a variable is set before one that refers to it');
  assert.match(scss, /\$theme-modes: \(\n {2}light: \(\n {4}text-primary: #1a1a33,\n {2}\),\n {2}dark: \(\n {4}text-primary: #fafafa,/);
  // Exported again later: the capture starts from Figma's checksums again, so a change in Figma is read.
  const again = await exportTokens({ link: LINK, as: 'css', cwd: dir, deps });
  assert.ok(again.next?.some((s) => /vars-sums\.js$/.test(s.script)), 'a second export asks Figma what changed');
});

// Two Figma names can come out as one in a stylesheet, or sit at one path in every format: the run says what was left
// out and which tokens hold a value because of it, once for the two stylesheets, and Sass compiles the result.
test('a token left out, and one that pointed at it, are named by the run, and the colour is in both stylesheets', async () => {
  const dir = tempDir('export-clash-'), colours = (light, dark) => ({ light, dark });
  writeFileSync(join(dir, 'vars.json'), JSON.stringify({ color: colours({ 'Text Default': '#111111', 'text-default': '#ff0000', action: '#ff0000', 'ink/soft': '#333333', ink: '#222222', label: '#222222' },
    { 'Text Default': '#eeeeee', 'text-default': '#ff8888', action: '#ff8888', 'ink/soft': '#cccccc', ink: '#dddddd', label: '#dddddd' }),
  aliases: colours({ action: 'text-default', label: 'ink' }, { action: 'text-default', label: 'ink' }) }));
  const r = await exportTokens({ as: 'css,scss,json', cwd: dir, from: 'vars.json' });
  assert.ok(r.ok, JSON.stringify(r));
  const said = r.lines.join('\n'), read = (f) => readFileSync(join(dir, 'tokens', f), 'utf8');
  assert.match(said, /⚠️ {2}1 token left out: two have one name \(ink\)/);
  assert.match(said, /⚠️ {2}1 token pointing at one left out, written with the value Figma gives instead: label \(pointed at ink\)/);
  assert.match(said, /⚠️ {2}tokens\.css and _tokens\.scss: 1 token left out: another token has the same name in the code \(text-default\)/);
  assert.match(said, /⚠️ {2}tokens\.css and _tokens\.scss: 1 token pointing at one left out takes what it holds instead: action \(pointed at text-default\)/);
  assert.match(read('tokens.css'), /:root \{[^}]*--action: #ff0000;[^}]*--label: #222222;[\s\S]*\[data-mode="dark"\] \{[^}]*--action: #ff8888;[^}]*--label: #dddddd;/);
  assert.match(read('tokens.json'), /"\{text-default\}"/, 'the DTCG file holds both names, so its reference stays');
  const json = await exportTokens({ as: 'json', cwd: dir, from: 'vars.json', out: 'json' });
  assert.doesNotMatch(json.lines.join('\n'), /same name in the code/, 'a format that keeps both names says nothing of it');
  if (!existsSync(SASS)) return;
  const sass = await import(pathToFileURL(SASS).href);
  const { css } = sass.compileString("@use 'sass:map';\n@use 'tokens' as t;\n.a { color: t.$action; background: map.get(t.$mode-modes, dark, action); }\n", { loadPaths: [join(dir, 'tokens')] });
  assert.match(css, /color: #ff0000;\n {2}background: #ff8888;/);
});

// The files say which Figma they are: the file, and its version and the day it was saved when Figma's API says them.
// An export of tokens that did not change is the same file, so it is no change in a team's history.
test('each file says which Figma it is from, and an export of the same tokens is the same file', async () => {
  const dir = tempDir('export-source-');
  const asked = [];
  const fetchImpl = async (url, o) => { asked.push([url, o.headers['X-Figma-Token']]); return { ok: true, json: async () => ({ name: 'Acme Design System', version: '2024681357', lastModified: '2026-11-28T10:15:00Z' }) }; };
  assert.deepEqual(await figmaFile('AcmeKey0123456', { FIGMA_TOKEN: 'test-token' }, fetchImpl), { name: 'Acme Design System', version: '2024681357', saved: '2026-11-28T10:15:00Z' });
  assert.deepEqual(asked, [['https://api.figma.com/v1/files/AcmeKey0123456?depth=1', 'test-token']], 'the one call every plan answers');
  assert.equal(await figmaFile('AcmeKey0123456', {}, fetchImpl), null, 'no token: the file alone');
  assert.equal(await figmaFile('AcmeKey0123456', { FIGMA_TOKEN: 'x' }, async () => ({ ok: false })), null, 'Figma refused: the file alone, never an error');
  const deps = { figmaFile: async () => ({ name: 'Acme Design System', version: '2024681357', saved: '2026-11-28T10:15:00Z' }) };
  const run = () => exportTokens({ link: LINK, as: 'all', cwd: dir, from: DEMO, deps });
  assert.ok((await run()).ok);
  const read = (f) => readFileSync(join(dir, 'tokens', f), 'utf8');
  const line = 'From Figma: Acme Design System (AcmeKey0123456), version 2024681357, saved 2026-11-28.';
  assert.ok(read('tokens.css').startsWith('/* ') && read('tokens.css').split('\n')[0].includes(line));
  assert.ok(read('_tokens.scss').includes(`// ${line}\n`));
  assert.equal(JSON.parse(read('tokens.json')).$extensions['com.rms.design-system-engine'].source.version, '2024681357');
  assert.equal(JSON.parse(read('style-dictionary.json')).$metadata.source.saved, '2026-11-28');
  assert.equal(JSON.parse(read('tokens-studio.json')).$metadata.source.name, 'Acme Design System');
  const first = ['tokens.css', '_tokens.scss', 'tokens.json', 'style-dictionary.json', 'tokens-studio.json'].map(read);
  assert.ok((await run()).ok);
  assert.deepEqual(['tokens.css', '_tokens.scss', 'tokens.json', 'style-dictionary.json', 'tokens-studio.json'].map(read), first, 'the same tokens, the same files');
});

test('own, in the project of that file: its own token files with Figma\'s values, and why not anywhere else', async () => {
  const dir = tempDir('export-own-'), fx = join(HERE, 'fixtures', 'demo-ds');
  mkdirSync(join(dir, 'src')); for (const f of ['ds-config.json', 'src/theme.css']) writeFileSync(join(dir, f), readFileSync(join(fx, f)));
  const was = readFileSync(join(dir, 'src', 'theme.css'), 'utf8'), as = (...a) => exportTokens({ link: LINK, as: a.join(','), from: DEMO, cwd: dir });
  const r = await as('own', 'css'); assert.equal(r.ok, true, r.error);
  assert.deepEqual(r.files.map((f) => f.slice(dir.length + 1).split('\\').join('/')), ['tokens/own/src/theme.css', 'tokens/tokens.css']);
  const now = readFileSync(join(dir, 'tokens', 'own', 'src', 'theme.css'), 'utf8');
  const { linesChanged } = await import('./own-format-proof.mjs'), d = linesChanged(was, now);
  assert.equal(d.out.length, d.put.length, 'each value stands where it stood'); assert.match(r.lines.join('\n'), /own\/: the project's own token files/);
  // Copies: no check of the project reads them as its tokens.
  const { madeIn } = await import('../lib/made-pages.mjs'); assert.ok(madeIn(join(dir, 'tokens'), readdirSync(join(dir, 'tokens'))).has('own'));
  const none = tempDir('export-own-none-'), no = await exportTokens({ link: LINK, as: 'own', from: DEMO, cwd: none });
  assert.equal(no.ok, false); assert.match(no.error, /no ds-config\.json/); assert.deepEqual(readdirSync(none), []);
  assert.deepEqual(formatsAsked('own format').formats, ['own']);
});

// New theme, From a Figma file: the variables with what each theme of the file sets itself, opened in the theme editor.
test('the theme format: the file New theme reads, with the themes of the Figma file, and only when it is asked for', async () => {
  const { themesOf, themesToRead } = await import('../lib/token-export-run.mjs'), { captureDir } = await import('../lib/figma-capture.mjs'), { readTheme } = await import('../lib/theme-from-file.mjs');
  assert.ok(!ALL.includes('theme'), 'all is what a team\'s own tools read');
  assert.deepEqual(formatsAsked('theme').formats, ['theme']);
  const snap = { collections: [
    { name: 'Harbour Styling', parent: 'stylesheet', root: 'stylesheet', modes: ['Light', 'Dark'], overrides: { 'button/background/color': { Light: '#0f766e', Dark: { alias: 'surface/page/color' } } } },
    { name: 'Harbour Sizing', parent: 'sizes', root: 'sizes', modes: ['Mode 1'], overrides: { 'padding/s': { 'Mode 1': 6 } } },
    { name: 'Reef Styling', parent: 'Harbour Styling', root: 'stylesheet', modes: ['Light', 'Dark'], overrides: { 'button/background/color': { Light: '#ff7f50', Dark: { alias: 'surface/page/color', opacity: 16 } } } }] };
  assert.deepEqual(themesOf(snap).map((t) => [t.key, t.parent, t.tokens]), [
    ['harbour', null, { 'button.background.color': { Light: '#0f766e', Dark: '{surface.page.color}' }, 'padding.s': { '': 6 } }],
    ['reef', 'harbour', { 'button.background.color': { Light: '#ff7f50', Dark: '{surface.page.color} at 16%' } }]], 'its own values, its parent\'s left to its parent');

  const dir = tempDir('export-theme-');
  const r = await exportTokens({ link: LINK, as: 'theme', cwd: dir, env: {}, deps: { figmaFile: async () => null, readWithRunner: async (cwd, out) => { mkdirSync(join(out, '.design-system-engine-out', 'export'), { recursive: true }); writeFileSync(join(out, '.design-system-engine-out', 'export', 'figma-vars.snapshot.json'), readFileSync(DEMO, 'utf8')); return { ok: true, via: 'a test', brands: snap }; } } });
  assert.ok(r.ok, r.error); assert.deepEqual(r.files, [join(dir, 'tokens', 'theme-tokens.json')]);
  assert.match(r.lines.join('\n'), /holds 2 themes of the file: Harbour, Reef[\s\S]*New theme, From a tokens file/);
  const sys = { vars: [{ var: '--button-background-color', figma: 'button/background/color', modes: ['Light', 'Dark'], values: ['#1f5fd6', '#5b8def'] }, { var: '--surface-page-color', figma: 'surface/page/color', modes: ['Light', 'Dark'], values: ['#fff', '#000'] }, { var: '--padding-s', figma: 'padding/s', modes: ['Value'], values: ['8px'] }], axes: [[{ name: 'Light', cssSelector: 'root' }, { name: 'Dark', cssSelector: 'data:mode=dark' }]], themes: [{ key: '', name: 'Standard' }, { key: 'harbour', name: 'Harbour' }] };
  const t = readTheme([{ path: 'theme-tokens.json', text: readFileSync(r.files[0], 'utf8') }], sys);
  assert.deepEqual([t.theme, t.name, t.parent, t.filled.map((f) => [f.var, f.modes])], ['reef', 'Reef', 'harbour', [['--button-background-color', { Light: '#ff7f50' }]]]);
  assert.equal(t.unread[0].value, '{surface.page.color} at 16%', 'a link seen through is said, never painted solid');

  // Read by the Figma tool of the session: the list first, then each theme's values, in parts.
  const at = captureDir(dir), first = await themesToRead(dir);
  assert.deepEqual(first.scripts.map((s) => s.save), [join(at, 'themes-list.json')]);
  writeFileSync(first.scripts[0].save, JSON.stringify({ collections: [{ name: 'Reef Styling', parent: 'stylesheet', root: 'stylesheet', modes: ['Light'], overridden: 81 }] }));
  const next = await themesToRead(dir); assert.equal(next.scripts.length, 2, 'a part for each 80');
  for (const [i, s] of next.scripts.entries()) writeFileSync(s.save, `The answer: ${JSON.stringify({ collection: 'Reef Styling', overrides: { [`color/${i}`]: { Light: '#abc' } }, next: null })}`);
  const done = await themesToRead(dir);
  assert.deepEqual([done.done, Object.keys(done.snap.collections[0].overrides)], [true, ['color/0', 'color/1']]);
});
