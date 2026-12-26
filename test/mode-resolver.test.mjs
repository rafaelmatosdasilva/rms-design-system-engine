import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadModes, loadCollections, allModes, buildResolver, detectModes, themeBlocks } from '../lib/mode-resolver.mjs';

// ── loadModes / loadCollections / allModes ───────────────────────────────────
test('loadModes falls back to light/dark when nothing configured', () => {
  assert.deepEqual(loadModes({}).map(m => m.snapshotKey), ['light', 'dark']);
});

test('loadCollections is empty unless declared, and normalises kind', () => {
  assert.deepEqual(loadCollections({}), []);
  const cfg = { figma: { collections: [
    { name: 'Breakpoint', modes: [{ name: 'Phone', snapshotKey: 'phone', cssSelector: 'root' }] },
    { name: 'Empty' }, // dropped: no modes
  ] } };
  const cols = loadCollections(cfg);
  assert.equal(cols.length, 1);
  assert.equal(cols[0].kind, 'scalar'); // default
});

test('allModes unions color axis + collections, deduped by snapshotKey', () => {
  const cfg = { figma: {
    modes: [{ name: 'Light', snapshotKey: 'light', cssSelector: 'root' },
            { name: 'Dark', snapshotKey: 'dark', cssSelector: 'dark-media' }],
    collections: [{ name: 'Breakpoint', kind: 'scalar', modes: [
      { name: 'Phone', snapshotKey: 'phone', cssSelector: 'root' },
      { name: 'Tablet', snapshotKey: 'tablet', cssSelector: 'media:(min-width: 768px)' },
    ] }],
  } };
  assert.deepEqual(allModes(cfg).map(m => m.snapshotKey), ['light', 'dark', 'phone', 'tablet']);
});

// ── resolve (hex) stays byte-identical to the 2-mode behaviour ────────────────
const COLOR_CSS = `
:root { --brand: #ff0000; --surface: var(--brand); }
@media (prefers-color-scheme: dark) { :root { --brand: #00ff00; } }
`;
const LD = [{ name: 'Light', snapshotKey: 'light', cssSelector: 'root' },
            { name: 'Dark', snapshotKey: 'dark', cssSelector: 'dark-media' }];

test('resolve() returns lowercased hex and follows var() + media override', () => {
  const { resolve } = buildResolver(COLOR_CSS, LD);
  assert.equal(resolve('--brand', 'light'), '#ff0000');
  assert.equal(resolve('--brand', 'dark'), '#00ff00');
  assert.equal(resolve('--surface', 'light'), '#ff0000'); // alias
  assert.equal(resolve('--surface', 'dark'), '#00ff00');  // alias inherits dark override
  assert.equal(resolve('--missing', 'light'), null);
});

// ── resolveRaw returns scalars/strings, and generic media: selector works ─────
const SIZE_CSS = `
:root { --gap-m: 8px; --pad: var(--gap-m); --font: Inter; }
@media (min-width: 768px) { :root { --gap-m: 12px; } }
@media (min-width:1200px) { :root { --gap-m: 16px; } }
`;
const BP = [
  { name: 'Phone', snapshotKey: 'phone', cssSelector: 'root' },
  { name: 'Tablet', snapshotKey: 'tablet', cssSelector: 'media:(min-width: 768px)' },
  { name: 'Desktop', snapshotKey: 'desktop', cssSelector: 'media:(min-width: 1200px)' },
];

test('resolveRaw resolves scalars per breakpoint mode (mobile-first cascade)', () => {
  const { resolveRaw } = buildResolver(SIZE_CSS, BP);
  assert.equal(resolveRaw('--gap-m', 'phone'), '8px');    // base :root
  assert.equal(resolveRaw('--gap-m', 'tablet'), '12px');  // media override (spaced condition)
  assert.equal(resolveRaw('--gap-m', 'desktop'), '16px'); // media override (unspaced condition)
  assert.equal(resolveRaw('--pad', 'tablet'), '12px');    // alias inherits the override
});

test('resolveRaw returns string literals, resolve() returns null for non-hex', () => {
  const { resolve, resolveRaw } = buildResolver(SIZE_CSS, BP);
  assert.equal(resolveRaw('--font', 'phone'), 'Inter');
  assert.equal(resolve('--gap-m', 'phone'), null); // scalar is not a hex
});

// ── detectModes: --init reads where the theme CSS puts each mode ─────────────
test('detectModes maps each Figma mode to the override block the theme CSS really has', () => {
  const sel = (css, keys) => detectModes(css, keys).modes.map((m) => m.cssSelector);
  assert.deepEqual(sel(':root{--a:1} :root[data-theme="dark"]{--a:2}'), ['root', 'data:theme=dark']);
  assert.deepEqual(sel(':root{--a:1} @media (prefers-color-scheme: dark){:root{--a:2}}'), ['root', 'dark-media']);
  assert.deepEqual(sel(':root{--a:1} .theme-dark{--a:2}'), ['root', 'class:theme-dark']);
  assert.deepEqual(sel(':root{--a:1} [data-mode=night]{--a:2}', ['day', 'night']), ['root', 'data:mode=night']);
  // Each mode to its own block, whatever the order in the file.
  assert.deepEqual(sel(':root{--a:1} [data-theme=contrast]{--a:3} [data-theme=dark]{--a:2}', ['light', 'dark', 'contrast']), ['root', 'data:theme=dark', 'data:theme=contrast']);
  // A block without custom properties is not a mode.
  assert.deepEqual(detectModes(':root{--a:1} [data-theme=dark] .x{color:red} .dark{color:red}').unsure, ['dark']);
  // Nothing found: the old default, and the setup says which mode to check.
  const none = detectModes(':root{--a:1}');
  assert.deepEqual(none.modes.map((m) => m.cssSelector), ['root', 'dark-media']);
  assert.deepEqual(none.unsure, ['dark']);
  assert.deepEqual(detectModes(':root{--a:1}', ['Light', 'Dark']).modes.map((m) => [m.name, m.snapshotKey]), [['Light', 'light'], ['Dark', 'dark']]);
});

// ── themes told by what they set, never by their name ────────────────────────
const themed = (sel, c) => `${sel} { --acme-text: ${c[0]}; --acme-page: ${c[1]}; --acme-line: ${c[2]}; --acme-link: ${c[3]}; --acme-fill: ${c[4]}; }`;
const SAND = ['#111111', '#fffdf5', '#dddddd', '#0044cc', '#eeeeee'], FOG = ['#111111', '#f0f2f4', '#cccccc', '#0044cc', '#e0e0e0'], INK = ['#ffffff', '#101014', '#444444', '#88aaff', '#222222'];
const GRID = '.acme--grid { --acme-columns: 4; --acme-gutter: 16px; } .acme--dark-text { --acme-weight: 600; }';

test('with no Figma snapshot yet, each theme the CSS holds is read under its own name, and no dark is made up', () => {
  const css = [themed('.acme--sand', SAND), themed('.acme--f10', FOG), themed('.acme--i90', INK), GRID, '.acme--sand { --acme-extra: #ffffff; }'].join('\n');
  const d = detectModes(css, ['light', 'dark'], { guessed: true });
  assert.deepEqual(d.modes.map((m) => [m.name, m.cssSelector]), [['Sand', 'class:acme--sand'], ['F10', 'class:acme--f10'], ['I90', 'class:acme--i90']]);
  assert.deepEqual(d.unsure, []);
  assert.ok(d.found.every((f) => d.modes.some((m) => m.cssSelector === f.selector)));
});

test('a layout class whose name holds an empty word is no dark theme, and a real dark still is', () => {
  const none = detectModes(`:root { --acme-text: #111; --acme-page: #fff; } ${GRID}`, ['light', 'dark'], { guessed: true });
  assert.equal(none.modes[1].cssSelector === 'class:acme--grid', false);
  assert.deepEqual(none.unsure, ['dark']);
  const dark = detectModes(`:root { --acme-text: #111; --acme-page: #fff; } .dark { --acme-text: #eee; --acme-page: #000; } ${GRID}`, ['light', 'dark'], { guessed: true });
  assert.deepEqual(dark.modes.map((m) => m.cssSelector), ['root', 'class:dark']);
});

test('the base holding the colours is the first theme, by its own name when a block says it again', () => {
  const css = [themed(':root', SAND), themed('.acme--sand', SAND), themed('.acme--fog', FOG), themed('.acme--ink', INK)].join('\n');
  assert.deepEqual(detectModes(css, ['light', 'dark'], { guessed: true }).modes.map((m) => [m.name, m.cssSelector]), [['Sand', 'root'], ['Fog', 'class:acme--fog'], ['Ink', 'class:acme--ink']]);
});

test('themes that share one palette and point their names at different steps of it are each a theme', () => {
  const palette = '--acme-ink-1: #111111; --acme-ink-2: #222222; --acme-sky-1: #ddeeff; --acme-sky-2: #0044cc; --acme-sand-1: #fffdf5; --acme-sand-2: #eee0c0;';
  const points = (sel, [text, page, line, link]) => `${sel} { ${palette} --acme-text: var(--acme-${text}); --acme-page: var(--acme-${page}); --acme-line: var(--acme-${line}); --acme-link: var(--acme-${link}); }`;
  const DAY = ['ink-1', 'sand-1', 'sand-2', 'sky-2'], NIGHT = ['sand-1', 'ink-1', 'ink-2', 'sky-1'], SEA = ['ink-1', 'sky-1', 'sky-2', 'ink-2'];
  const css = [points(':root', DAY), points(':root.day, .day', DAY), points(':root.night, .night', NIGHT), points(':root.sea, .sea', SEA)].join('\n');
  assert.deepEqual(detectModes(css, ['light', 'dark'], { guessed: true }).modes.map((m) => [m.name, m.cssSelector]), [['Day', 'root'], ['Night', 'class:night'], ['Sea', 'class:sea']]);
});

test('a component always drawn in one theme is no theme of its own', () => {
  const css = [themed('.acme--sand', SAND), themed('.acme--ink', INK), themed('.acme--banner', INK), '.acme--banner { --banner-gap: 8px; --banner-size: 40px; }'].join('\n');
  assert.deepEqual(themeBlocks(css).themes.map((t) => t.name), ['sand', 'ink']);
});

test('once Figma says the modes, a short name in the CSS is matched to the long one', () => {
  const css = [themed('.acme--white', SAND), themed('.acme--g10', FOG), themed('.acme--g90', INK)].join('\n');
  assert.deepEqual(detectModes(css, ['white', 'gray-10', 'gray-90']).modes.map((m) => m.cssSelector), ['class:acme--white', 'class:acme--g10', 'class:acme--g90']);
});
