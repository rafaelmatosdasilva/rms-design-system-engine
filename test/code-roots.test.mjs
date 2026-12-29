// code-roots.mjs: a design system whose products live in sibling repositories names them in ds-config.json, and every
// source scan reads them as the project's own code; the engine's own output is never read as usage.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync, cpSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { codeRoots, inFetchedCopy } from '../lib/code-roots.mjs';
import { projectStyleText } from '../lib/a11y-static.mjs';
import { uiFiles } from '../lib/route.mjs';
import { tempDir } from './helpers.mjs';

const ENGINE = join(dirname(fileURLToPath(import.meta.url)), '..');

function workspace() {
  const ws = tempDir('code-roots-');
  const ds = join(ws, 'ds'), app = join(ws, 'app');
  mkdirSync(join(ds, 'src'), { recursive: true });
  mkdirSync(app, { recursive: true });
  writeFileSync(join(ds, 'src', 'theme.css'), ':root { --brand: #123456; }\n.card { color: var(--brand); }\n');
  writeFileSync(join(app, 'ui.src.html'), '<div class="card"></div>\n');
  writeFileSync(join(app, 'app.css'), '.local { outline: none; }\n');
  return { ws, ds, app };
}

test('the project, then the folders the config names outside it: pluginDirs and codeRoots; inside or missing ones add nothing', () => {
  const { ds, app } = workspace();
  writeFileSync(join(ds, 'ds-config.json'), JSON.stringify({ pluginDirs: { app: '../app', inner: 'src' }, codeRoots: ['../app', '../missing'] }));
  assert.deepEqual(codeRoots(ds), [ds, app]);
  assert.deepEqual(codeRoots(ds, {}), [ds]);
  // A product listed by its folder is read like one of pluginDirs, once however many times it is named.
  assert.deepEqual(codeRoots(ds, { products: { gallery: { dir: '../app' }, own: { dir: 'src' }, unread: { uses: '1.2.0' } }, pluginDirs: { app: '../app' } }), [ds, app]);
});

test('a scan reads the sibling folder: its styles and its UI files', () => {
  const { ds } = workspace();
  writeFileSync(join(ds, 'ds-config.json'), JSON.stringify({ pluginDirs: { app: '../app' } }));
  assert.match(projectStyleText(ds), /\.local \{ outline: none; \}/);
  assert.ok(uiFiles(ds).includes('../app/ui.src.html'), uiFiles(ds).join(', '));
});

test('audit: a variable only a sibling uses is not unused; a class named only in the engine\'s own findings is still dead', () => {
  const { ds } = workspace();
  cpSync(join(ENGINE, 'test', 'fixtures', 'demo-ds'), join(ds, 'demo'), { recursive: true, filter: (p) => !/expected-report/.test(p) });
  const cfg = { themeCSS: 'src/theme.css', paths: { themeCSS: 'src/theme.css', pluginCSS: ['../app/ui.src.html'], plugins: ['app'] }, pluginDirs: { app: '../app' } };
  writeFileSync(join(ds, 'ds-config.json'), JSON.stringify(cfg));
  writeFileSync(join(ds, 'src', 'theme.css'), ':root { --brand: #123456; }\n.card { color: red; }\n.orphan { color: blue; }\n');
  writeFileSync(join(ds, '..', 'app', 'ui.src.html'), '<div class="card" style="color: var(--brand)"></div>\n');
  mkdirSync(join(ds, '.design-system-engine-out'), { recursive: true });
  writeFileSync(join(ds, '.design-system-engine-out', 'last-findings.json'), JSON.stringify({ lines: ['.orphan defined but never applied'] }));
  const r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--only', '11'], { cwd: ds, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1', CHROME_PATH: join(ds, 'no-chrome') } });
  const out = r.stdout + r.stderr;
  assert.doesNotMatch(out, /unused \(scanned[^\n]*--brand/);
  assert.match(out, /\.orphan/);
});

test("a file of a product the engine fetched is told from the system's own, wherever its path is said from", () => {
  const { ds } = workspace(), at = '.design-system-engine-out/products/shop';
  writeFileSync(join(ds, 'products.json'), JSON.stringify({ products: [{ repo: 'acme/shop' }] }));
  mkdirSync(join(ds, at), { recursive: true });
  writeFileSync(join(ds, at, 'package.json'), '{"name":"shop"}');
  writeFileSync(join(ds, at, 'kit.css'), '.chip { color: #123456; }\n');
  const copied = inFetchedCopy(ds);
  assert.deepEqual([`${at}/kit.css`, join(ds, at, 'kit.css'), 'src/theme.css', '../app/app.css', `${at}-two/kit.css`, null].map(copied), [true, true, false, false, false, false]);
  assert.deepEqual(['src/theme.css'].map(inFetchedCopy(workspace().ds)), [false], 'a system with none fetched');
});
