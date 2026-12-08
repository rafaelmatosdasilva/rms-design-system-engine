// Regression tests for naming-check.mjs (Gate: no invented CSS variables) and its fix:
// color tokens are now read across ALL configured modes, not just hardcoded light/dark.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runGate, EMPTY_ENGINE_MAP } from './helpers.mjs';

const GATE = 'naming-check.mjs';
const paths = { themeCSS: 'theme.css', snapshotVars: 'figma-vars.snapshot.json' };

test('[bugfix] a color token in a NON-light/dark mode traces back (not "invented")', () => {
  const { code, out } = runGate(GATE, {
    'ds-config.json': { paths, figma: { modes: [
      { name: 'Day',   snapshotKey: 'day',   cssSelector: 'root' },
      { name: 'Night', snapshotKey: 'night', cssSelector: 'dark-media' },
    ] } },
    'design-system-engine-map.mjs': EMPTY_ENGINE_MAP,
    'theme.css': ':root { --brand: #ffffff; }',
    'figma-vars.snapshot.json': { color: { day: { 'brand/color': '#ffffff' }, night: { 'brand/color': '#000000' } } },
  });
  // Old code read only snap.color.light/dark, so with day/night modes --brand looked invented → exit 1.
  assert.equal(code, 0, out);
});

test('[regression] the default light/dark axis still traces color vars back', () => {
  const { code, out } = runGate(GATE, {
    'ds-config.json': { paths },
    'design-system-engine-map.mjs': EMPTY_ENGINE_MAP,
    'theme.css': ':root { --brand: #ffffff; }',
    'figma-vars.snapshot.json': { color: { light: { 'brand/color': '#ffffff' }, dark: { 'brand/color': '#000000' } } },
  });
  assert.equal(code, 0, out);
});

test('[regression] a genuinely invented CSS var is still flagged', () => {
  const { code, out } = runGate(GATE, {
    'ds-config.json': { paths },
    'design-system-engine-map.mjs': EMPTY_ENGINE_MAP,
    'theme.css': ':root { --totally-invented: #ff0000; }',
    'figma-vars.snapshot.json': { color: { light: { 'brand/color': '#ffffff' }, dark: {} } },
  });
  assert.equal(code, 1, out);
  assert.match(out, /totally-invented/);
});

test('[bugfix reverse-exact] an invented SUB-VARIANT var is flagged even though a shorter token exists', () => {
  // --button-primary-bogus reverses to button/primary/bogus. The old prefix match accepted it
  // because button/primary is a real token; the exact-match fix must now flag it as invented.
  const { code, out } = runGate(GATE, {
    'ds-config.json': { paths },
    'design-system-engine-map.mjs': EMPTY_ENGINE_MAP,
    'theme.css': ':root { --button-primary-bogus: #ff0000; }',
    'figma-vars.snapshot.json': { color: { light: { 'button/primary/color': '#ffffff' }, dark: {} } },
  });
  assert.equal(code, 1, out);
  assert.match(out, /button-primary-bogus/);
});

test('[regression reverse-exact] a var that maps to a real token exactly still traces back', () => {
  // --button-primary reverses to button/primary, which is a real token → not invented.
  const { code, out } = runGate(GATE, {
    'ds-config.json': { paths },
    'design-system-engine-map.mjs': EMPTY_ENGINE_MAP,
    'theme.css': ':root { --button-primary: #ffffff; }',
    'figma-vars.snapshot.json': { color: { light: { 'button/primary/color': '#ffffff' }, dark: {} } },
  });
  assert.equal(code, 0, out);
});

test('a token the map points at a variable of another name is listed with Figma\'s name, and fails under figmaNames strict', () => {
  const files = (strict) => ({
    'ds-config.json': { paths, ...(strict ? { figmaNames: 'strict' } : {}) },
    'design-system-engine-map.mjs': "export const EXPLICIT = { 'semantic/content/primary': '--text' }; export const EXPLICIT_SIZING = {}; export const SKIP_TOKENS = new Set(); export const SIZING_SKIP = new Map(); export const SYSTEM_VARS = new Set();",
    'theme.css': ':root { --text: #0a0a0a; }',
    'figma-vars.snapshot.json': { color: { light: { 'semantic/content/primary/color': '#0a0a0a' }, dark: {} } },
  });
  const soft = runGate(GATE, files(false));
  assert.equal(soft.code, 0, soft.out);
  assert.match(soft.out, /NOT FIGMA'S NAME \(1\)/);
  assert.match(soft.out, /semantic\/content\/primary {2}→ {2}--text {3}\(Figma's name: --semantic-content-primary\)/);
  const hard = runGate(GATE, files(true));
  assert.equal(hard.code, 1, hard.out);
});

test('a variable whose name starts with a digit is read: an invented --2xs is flagged, one that traces back passes', () => {
  const run = (css) => runGate(GATE, {
    'ds-config.json': { paths },
    'design-system-engine-map.mjs': EMPTY_ENGINE_MAP,
    'theme.css': css,
    'figma-vars.snapshot.json': { color: { light: { 'brand/color': '#ffffff' }, dark: {} } },
  });
  const invented = run(':root { --brand: #ffffff; --2xs: 2px; }');
  assert.equal(invented.code, 1, invented.out);
  assert.match(invented.out, /--2xs\b/, invented.out);
  // The same, in a file the theme pulls in by @import, inside a @theme block.
  const imported = runGate(GATE, {
    'ds-config.json': { paths },
    'design-system-engine-map.mjs': EMPTY_ENGINE_MAP,
    'theme.css': '@import "./more.css";\n:root { --brand: #ffffff; }',
    'more.css': '@theme { --3xl-gap: 48px; }',
    'figma-vars.snapshot.json': { color: { light: { 'brand/color': '#ffffff' }, dark: {} } },
  });
  assert.equal(imported.code, 1, imported.out);
  assert.match(imported.out, /--3xl-gap\b/, imported.out);
  assert.equal(run(':root { --brand: #ffffff; }').code, 0);
});

// Every local collection is the system's own: a primitives collection, a theme collection, a second colour
// collection. The capture keeps them all in figmaTokens; a variable of one of them is never "invented".
test('a variable of any local collection (figmaTokens, modeVariants) traces back, and an invented one is still flagged', () => {
  const snapshot = {
    color: { light: { 'brand/color': '#ffffff' }, dark: {} },
    figmaTokens: {
      collections: [{ name: 'Primitives', modes: ['Value'] }, { name: 'Accent', modes: ['Light'] }],
      tokens: [
        { name: 'blue/500', collection: 'Primitives', kind: 'COLOR', values: { Value: '#0055ff' } },
        { name: 'space/4', collection: 'Primitives', kind: 'FLOAT', values: { Value: 16 } },
        { name: 'accent/surface', collection: 'Accent', kind: 'COLOR', values: { Light: '#eef' } },
      ],
    },
    modeVariants: { Density: { modes: [{ name: 'Compact', snapshotKey: 'compact' }, { name: 'Comfy', snapshotKey: 'comfy' }],
      vars: { 'row/height': { kind: 'scalar', values: { compact: '32px', comfy: '40px' } } } } },
  };
  const ok = runGate(GATE, {
    'ds-config.json': { paths },
    'design-system-engine-map.mjs': EMPTY_ENGINE_MAP,
    'theme.css': ':root { --brand: #fff; --blue-500: #0055ff; --space-4: 16px; --accent-surface: #eef; --row-height: 32px; }',
    'figma-vars.snapshot.json': snapshot,
  });
  assert.equal(ok.code, 0, ok.out);
  assert.match(ok.out, /UNINVENTED\s+0/, ok.out);
  const bad = runGate(GATE, {
    'ds-config.json': { paths },
    'design-system-engine-map.mjs': EMPTY_ENGINE_MAP,
    'theme.css': ':root { --blue-500: #0055ff; --blue-501: #0055ff; }',
    'figma-vars.snapshot.json': snapshot,
  });
  assert.equal(bad.code, 1, bad.out);
  assert.match(bad.out, /❌ --blue-501/);
  assert.doesNotMatch(bad.out, /❌ --blue-500/);
});

test('under a colour namespace a non-colour variable of another collection is known in its raw form, a colour in its colour form', () => {
  const { code, out } = runGate(GATE, {
    'ds-config.json': { paths, figma: { namingConvention: { preset: 'tailwind' } } },
    'design-system-engine-map.mjs': EMPTY_ENGINE_MAP,
    'theme.css': ':root { --color-blue-500: #0055ff; --gap-4: 16px; }',
    'figma-vars.snapshot.json': { color: { light: {}, dark: {} }, figmaTokens: { collections: [], tokens: [
      { name: 'blue/500', collection: 'Primitives', kind: 'COLOR', values: {} },
      { name: 'gap/4', collection: 'Primitives', kind: 'FLOAT', values: {} },
    ] } },
  });
  assert.equal(code, 0, out);
});

// A gate with no Figma snapshot to compare with did not run: exit 2 ("not run"), never a fail.
test('no vars snapshot: the naming gate is not run (exit 2), never failed', async () => {
  const { parseGateOutput } = await import('../lib/audit-parse.mjs');
  const r = runGate(GATE, { 'ds-config.json': { paths }, 'design-system-engine-map.mjs': EMPTY_ENGINE_MAP, 'theme.css': ':root { --brand: #fff; }' });
  assert.equal(r.code, 2, r.out);
  assert.match(r.out, /figma-vars\.snapshot\.json not found/);
  const parsed = parseGateOutput({ status: 2, stdout: r.out, stderr: '' }, /UNINVENTED/);
  assert.equal(parsed.pass, true);
  assert.match(parsed.notRun, /not found/);
});

test('[bugfix] a number in the colour collection (a shadow\'s offset and blur) traces back to its Figma token', () => {
  // Figma keeps modal/shadow/x and blur beside modal/shadow/color in the colour collection: the snapshot lists them in
  // figmaTokens only, not in sizing, so the gate took --modal-shadow-x for invented.
  const { code, out } = runGate(GATE, {
    'ds-config.json': { paths },
    'design-system-engine-map.mjs': EMPTY_ENGINE_MAP,
    'theme.css': ':root { --modal-shadow-x: 0px; --modal-shadow-blur: 12px; --modal-shadow: #d6d6d6; }',
    'figma-vars.snapshot.json': {
      color: { light: { 'modal/shadow/color': '#d6d6d6' }, dark: { 'modal/shadow/color': '#212121' } },
      figmaTokens: { collections: [{ name: 'Styling', modes: ['Dark', 'Light'] }], tokens: [
        { name: 'modal/shadow/x', collection: 'Styling', kind: 'FLOAT', values: { Dark: '0px', Light: '0px' } },
        { name: 'modal/shadow/blur', collection: 'Styling', kind: 'FLOAT', values: { Dark: '12px', Light: '12px' } },
      ] },
    },
  });
  assert.equal(code, 0, out);
});

test('[regression] a var with no token in figmaTokens either is still invented', () => {
  const { code, out } = runGate(GATE, {
    'ds-config.json': { paths },
    'design-system-engine-map.mjs': EMPTY_ENGINE_MAP,
    'theme.css': ':root { --modal-shadow-wobble: 3px; }',
    'figma-vars.snapshot.json': { color: { light: {}, dark: {} }, figmaTokens: { tokens: [{ name: 'modal/shadow/x', kind: 'FLOAT', values: {} }] } },
  });
  assert.equal(code, 1, out);
  assert.match(out, /modal-shadow-wobble/);
});
