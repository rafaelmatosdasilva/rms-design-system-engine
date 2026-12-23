// Each colour mode measured on its own page background (theme-page.mjs): a dark theme switched by an attribute on the
// root is read on the system's dark page, on the control center's stage and on a live page that paints no background.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { pageSurface, paintThemePage, withThemePage } from '../lib/theme-page.mjs';
import { findChrome } from '../lib/cdp.mjs';
import { makeFixture, budget, jsonFrom } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const CHROME = findChrome({ playwright: true });
const HAS_CHROME = !!CHROME && typeof WebSocket !== 'undefined';

test('the system\'s page background is found by its name, never the page\'s own chrome', () => {
  assert.equal(pageSurface(['--text-primary', '--surface-page', '--surface-raised']), '--surface-page');
  assert.equal(pageSurface(['--color-background-page', '--color-text']), '--color-background-page');
  assert.equal(pageSurface(['--app-background', '--surface']), '--app-background');
  assert.equal(pageSurface(['--bg', '--bg-hover']), '--bg');
  assert.equal(pageSurface(['--cc-bg', '--cc-surface', '--cc-bg-page', '--text']), null);
  assert.equal(pageSurface([]), null);
});

test('the paint follows the mode switch: on after the mode, off before it is undone', () => {
  const sw = withThemePage({ media: [], apply: 'A()', undo: 'U()' }, { stage: '.pg-preview' });
  assert.match(sw.apply, /^A\(\); /);
  assert.match(sw.undo, /; U\(\)$/);
  assert.match(sw.apply, /"\.pg-preview"/);
  assert.equal(withThemePage({ unsupported: 'x' }).unsupported, 'x');
  assert.ok(paintThemePage().undo.includes('remove()'));
});

const THEME = `:root { --surface-page: #ffffff; --text-primary: #1a1a1a; }
  [data-theme="dark"] { --surface-page: #121212; --text-primary: #e5e5e5; }
  body { color: var(--text-primary); font: 16px sans-serif; } .card { color: var(--text-primary); padding: 8px; }`;
const MODES = [{ name: 'Light', snapshotKey: 'light', cssSelector: 'root' }, { name: 'Dark', snapshotKey: 'dark', cssSelector: 'data:theme=dark' }];
const run = (dir, args) => { try { return execFileSync(process.execPath, [join(ENGINE, 'lib', 'a11y-check.mjs'), ...args, '--json'], { cwd: dir, encoding: 'utf8', timeout: budget(300000), env: { ...process.env, CHROME_PATH: CHROME } }); } catch (e) { return e.stdout ?? ''; } };
const contrastIn = (out, theme) => (jsonFrom(out)?.issues ?? []).filter((i) => i.issue === 'contrast' && i.theme === theme);

test('control center: a dark theme\'s text is read on the dark page, not on the stage\'s own white', { skip: HAS_CHROME ? false : 'no Chrome available' }, () => {
  // The stage paints the page's own light colour whatever the system's mode, as the control center's does.
  const page = `<!doctype html><html lang="en"><head><style>${THEME} .pg-preview { background: #ffffff; padding: 16px; }</style></head>
    <body><main><h1>Control center</h1><section id="c-card"><div class="pg-preview"><div class="card">Readable in both themes</div></div></section></main></body></html>`;
  const dir = makeFixture({ 'cc/index.html': page, 'ds-config.json': { figma: { modes: MODES }, controlCenter: { out: 'cc/index.html' }, componentSelectors: { card: '.card' } } });
  const out = run(dir, []);
  assert.equal(jsonFrom(out)?.usedControlCenter, true, out);
  assert.deepEqual(contrastIn(out, 'Dark'), [], out);
  assert.deepEqual(contrastIn(out, 'Light'), [], out);
});

test('live page: a page that paints no background is read on the theme\'s own in each mode', { skip: HAS_CHROME ? false : 'no Chrome available' }, () => {
  const page = `<!doctype html><html lang="en"><head><style>${THEME}</style></head><body><main><h1>Cards</h1><div class="card">Readable in both themes</div></main></body></html>`;
  const dir = makeFixture({ 'page.html': page, 'ds-config.json': { figma: { modes: MODES } } });
  const out = run(dir, ['--url', pathToFileURL(join(dir, 'page.html')).href]);
  assert.deepEqual(contrastIn(out, 'Dark'), [], out);
  // A page that paints its own background keeps it: a real failure is still found.
  const own = `<!doctype html><html lang="en"><head><style>${THEME} body { background: #ffffff; }</style></head><body><main><h1>Cards</h1><div class="card">Light text on a white body</div></main></body></html>`;
  const dir2 = makeFixture({ 'page.html': own, 'ds-config.json': { figma: { modes: MODES } } });
  const out2 = run(dir2, ['--url', pathToFileURL(join(dir2, 'page.html')).href]);
  assert.ok(contrastIn(out2, 'Dark').length >= 1, out2);
});

test('control center: a page background named by no page word is found by what the system paints its page with', { skip: HAS_CHROME ? false : 'no Chrome available' }, () => {
  // An elevation names the page here, and the system's own html rule paints it: the stage takes it in each mode.
  const theme = `:root { --elevation-mid: #ffffff; --ink-main: #1a1a1a; }
    [data-theme="dark"] { --elevation-mid: #121212; --ink-main: #e5e5e5; }
    html { background: var(--elevation-mid); } .card { color: var(--ink-main); padding: 8px; }`;
  const page = `<!doctype html><html lang="en"><head><style>${theme} .pg-preview { background: #ffffff; padding: 16px; }</style></head>
    <body><main><h1>Control center</h1><section id="c-card"><div class="pg-preview"><div class="card">Readable in both themes</div></div></section></main></body></html>`;
  const dir = makeFixture({ 'cc/index.html': page, 'ds-config.json': { figma: { modes: MODES }, controlCenter: { out: 'cc/index.html' }, componentSelectors: { card: '.card' } } });
  const out = run(dir, []);
  assert.deepEqual(contrastIn(out, 'Dark'), [], out);
  assert.deepEqual(contrastIn(out, 'Light'), [], out);
});
