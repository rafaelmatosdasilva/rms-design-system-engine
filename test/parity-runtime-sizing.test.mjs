// Gate [3] sizing: a token whose CSS var is not in the STATIC token CSS must not
// be blindly failed as "not declared". A runtime-token DS (its stylesheet injected
// from a backend, e.g. index.html <link id="dynamic-stylesheet"> with no href)
// declares these at run time; the var is still USED in the component code. These
// tests pin: runtime-injected-and-used -> accurate skip (not a fail); truly absent
// -> still fails; a differing-case :root var -> matched and value-checked; a
// component-scoped var -> reported accurately, not as "not declared".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'fs';
import { join } from 'path';
import { runGate } from './helpers.mjs';

const BASE = {
  'ds-config.json': { paths: { themeCSS: 'theme.css', snapshotVars: 'snap.json' }, componentSrcDirs: ['src'],
    figma: { colorCollection: 'Color', modes: [{ name: 'Light', snapshotKey: 'light', cssSelector: 'root' }] } },
  'design-system-engine-map.mjs': 'export const EXPLICIT={};export const SKIP_TOKENS=new Set();export const SIZING_SKIP=new Map();export const EXPLICIT_SIZING={};',
};
const result = (dir) => JSON.parse(readFileSync(join(dir, 'design-system-engine-check-result.json'), 'utf8'));

test('[bugfix runtime] a sizing token used in code but absent from static CSS is runtime-injected, not a fail', () => {
  const { dir } = runGate('parity-check.mjs', {
    ...BASE,
    'theme.css': ':root { --x: 1px; }\n',
    'snap.json': { sizing: { 'advanced/toast/margin/bottom': '8px' } },
    'src/Toast.vue': '<style>.t{ margin-bottom: var(--advanced-toast-margin-bottom); }</style>\n',
  }, ['--json']);
  const r = result(dir);
  assert.equal(r.fail.length, 0, 'must not FAIL: ' + JSON.stringify(r.fail));
  const s = r.skip.find(x => x.token === 'advanced/toast/margin/bottom');
  assert.ok(s && /runtime-injected/i.test(s.reason), 'expected runtime-injected skip: ' + JSON.stringify(r.skip));
});

test('[regression] a sizing token neither declared nor used still fails as not declared', () => {
  const { dir } = runGate('parity-check.mjs', {
    ...BASE,
    'theme.css': ':root { --x: 1px; }\n',
    'snap.json': { sizing: { 'advanced/ghost/token': '8px' } },
    'src/Toast.vue': '<style>.t{ color: red; }</style>\n',   // does NOT reference the var
  }, ['--json']);
  const r = result(dir);
  const f = r.fail.find(x => x.token === 'advanced/ghost/token');
  assert.ok(f && /not declared/i.test(f.issue || ''), 'expected a not-declared FAIL: ' + JSON.stringify(r.fail));
});

test('[bugfix case] a :root var declared in a different case is matched and value-checked (was a false not-declared)', () => {
  const { dir } = runGate('parity-check.mjs', {
    ...BASE,
    'theme.css': ':root { --advanced-toast-margin-leftright: 12px; }\n',      // lowercase leaf
    'snap.json': { sizing: { 'advanced/toast/margin/leftRight': '12px' } },   // camelCase token
  }, ['--json']);
  const r = result(dir);
  assert.equal(r.fail.length, 0, 'case-insensitive match should not fail: ' + JSON.stringify(r.fail));
  assert.ok(r.passList.includes('sizing advanced/toast/margin/leftRight'), 'expected a PASS: ' + JSON.stringify(r.passList));
});

test('[regression case] a case-matched :root var with the WRONG value still fails', () => {
  const { dir } = runGate('parity-check.mjs', {
    ...BASE,
    'theme.css': ':root { --advanced-toast-margin-leftright: 99px; }\n',      // wrong value
    'snap.json': { sizing: { 'advanced/toast/margin/leftRight': '12px' } },
  }, ['--json']);
  const r = result(dir);
  const f = r.fail.find(x => x.token === 'advanced/toast/margin/leftRight');
  assert.ok(f && f.css === '99px' && String(f.figma) === '12px', 'value mismatch must still FAIL: ' + JSON.stringify(r.fail));
});

test('[bugfix scope] a var declared outside :root is reported accurately, not as not-declared', () => {
  const { dir } = runGate('parity-check.mjs', {
    ...BASE,
    'theme.css': ':root { --x: 1px; }\n.toast { --advanced-toast-margin-bottom: 8px; }\n',
    'snap.json': { sizing: { 'advanced/toast/margin/bottom': '8px' } },
  }, ['--json']);
  const r = result(dir);
  assert.equal(r.fail.length, 0, 'component-scoped var should not FAIL: ' + JSON.stringify(r.fail));
  const s = r.skip.find(x => x.token === 'advanced/toast/margin/bottom');
  assert.ok(s && /outside :root/i.test(s.reason), 'expected outside-:root skip: ' + JSON.stringify(r.skip));
});

// ── The same rescue must apply to COLOR / TYPOGRAPHY / STRINGS (not just sizing) ──
test('[bugfix color runtime] a color token used in code but absent from static CSS is runtime-injected, not a fail', () => {
  const { dir } = runGate('parity-check.mjs', {
    ...BASE,
    'theme.css': ':root { --x: #000; }\n',
    'snap.json': { color: { light: { 'advanced/toast/bg': '#ffffff' } } },
    'src/Toast.vue': '<style>.t{ background: var(--advanced-toast-bg); }</style>\n',
  }, ['--json']);
  const r = result(dir);
  assert.equal(r.fail.length, 0, 'runtime-injected color must not FAIL: ' + JSON.stringify(r.fail));
  const s = r.skip.find(x => /runtime-injected/i.test(x.reason || ''));
  assert.ok(s, 'expected a runtime-injected color skip: ' + JSON.stringify(r.skip));
});

test('[regression color] a color token absent AND unused still fails as not declared', () => {
  const { dir } = runGate('parity-check.mjs', {
    ...BASE,
    'theme.css': ':root { --x: #000; }\n',
    'snap.json': { color: { light: { 'advanced/ghost/bg': '#ffffff' } } },
    'src/Toast.vue': '<style>.t{ color: red; }</style>\n',
  }, ['--json']);
  const r = result(dir);
  assert.ok(r.fail.some(f => /not declared/i.test(f.issue || '')), 'absent+unused color must FAIL: ' + JSON.stringify(r.fail));
});

test('[regression color] a declared color var with the WRONG value still fails', () => {
  const { dir } = runGate('parity-check.mjs', {
    ...BASE,
    'theme.css': ':root { --advanced-toast-bg: #000000; }\n',
    'snap.json': { color: { light: { 'advanced/toast/bg': '#ffffff' } } },
  }, ['--json']);
  const r = result(dir);
  assert.ok(r.fail.some(f => (f.css || '').toLowerCase() === '#000000'), 'wrong color value must FAIL: ' + JSON.stringify(r.fail));
});

test('[bugfix color case] a color var declared in a different case is matched (was a false not-declared)', () => {
  const { dir } = runGate('parity-check.mjs', {
    ...BASE,
    'theme.css': ':root { --advanced-toast-bg: #ffffff; }\n',            // lowercase declaration
    'snap.json': { color: { light: { 'Advanced/Toast/bg': '#ffffff' } } }, // Title-case token -> --Advanced-Toast-bg
  }, ['--json']);
  const r = result(dir);
  assert.equal(r.fail.length, 0, 'case-insensitive color match should not FAIL: ' + JSON.stringify(r.fail));
  assert.ok(r.passList.some(p => /color /.test(p)), 'expected a color PASS: ' + JSON.stringify(r.passList));
});

const TYPO_MAP = 'export const EXPLICIT={};export const SKIP_TOKENS=new Set();export const SIZING_SKIP=new Map();export const EXPLICIT_SIZING={};export const TYPO={"--advanced-type-size":["m","size"]};';

test('[bugfix typography runtime] a type var used in code but absent from static CSS is runtime-injected, not a fail', () => {
  const { dir } = runGate('parity-check.mjs', {
    ...BASE,
    'design-system-engine-map.mjs': TYPO_MAP,
    'theme.css': ':root { --x: 1px; }\n',
    'snap.json': { typography: { m: { size: '11px' } } },
    'src/Text.vue': '<style>.t{ font-size: var(--advanced-type-size); }</style>\n',
  }, ['--json']);
  const r = result(dir);
  assert.equal(r.fail.length, 0, 'runtime-injected type var must not FAIL: ' + JSON.stringify(r.fail));
  assert.ok(r.skip.some(x => x.cssVar === '--advanced-type-size' && /runtime-injected/i.test(x.reason || '')), JSON.stringify(r.skip));
});

test('[regression typography] a type var absent AND unused still fails', () => {
  const { dir } = runGate('parity-check.mjs', {
    ...BASE,
    'design-system-engine-map.mjs': TYPO_MAP,
    'theme.css': ':root { --x: 1px; }\n',
    'snap.json': { typography: { m: { size: '11px' } } },
    'src/Text.vue': '<style>.t{ color: red; }</style>\n',
  }, ['--json']);
  const r = result(dir);
  assert.ok(r.fail.some(f => f.cssVar === '--advanced-type-size' && /not declared/i.test(f.issue || '')), JSON.stringify(r.fail));
});

test('[bugfix strings runtime] a string var used in code but absent from static CSS is runtime-injected, not a fail', () => {
  const { dir } = runGate('parity-check.mjs', {
    ...BASE,
    'theme.css': ':root { --x: 1px; }\n',
    'snap.json': { strings: { 'advanced/font/family': 'Inter' } },
    'src/App.vue': '<style>.t{ font-family: var(--advanced-font-family); }</style>\n',
  }, ['--json']);
  const r = result(dir);
  assert.equal(r.fail.length, 0, 'runtime-injected string var must not FAIL: ' + JSON.stringify(r.fail));
  assert.ok(r.skip.some(x => /runtime-injected/i.test(x.reason || '')), JSON.stringify(r.skip));
});

test('[bugfix colour] a colour in a collection of sizes matches its CSS whatever its case and alpha byte; another colour still fails', () => {
  const { dir } = runGate('parity-check.mjs', {
    ...BASE,
    'theme.css': ':root { --brand-accent: #0037FA; --brand-overlay: #0037fa; --brand-other: #0037fb; --brand-ink: #0037fa; }\n',
    'snap.json': { sizing: { 'brand/accent': '#0037fa', 'brand/overlay': '#0037FAFF', 'brand/other': '#0037FA' }, strings: { 'brand/ink': '#0037faff' } },
  }, ['--json']);
  const r = result(dir);
  assert.ok(r.passList.includes('sizing brand/accent'), 'case aside: ' + JSON.stringify(r.fail));
  assert.ok(r.passList.includes('sizing brand/overlay'), 'an opaque alpha byte aside: ' + JSON.stringify(r.fail));
  assert.ok(r.passList.includes('strings brand/ink'), JSON.stringify(r.fail));
  assert.deepEqual(r.fail.map((f) => f.token), ['brand/other'], 'a different colour still fails');
});

// A Sizing collection per breakpoint, declared in ds-config with Desktop as the base: snap.sizing holds Figma's first
// mode (Phone), which is not what :root carries. Each mode is compared where its selector applies.
const BREAKPOINTS = {
  ...BASE,
  'ds-config.json': { ...BASE['ds-config.json'], figma: { ...BASE['ds-config.json'].figma, collections: [{ name: 'Sizing', kind: 'scalar', modes: [
    { name: 'Desktop', snapshotKey: 'desktop', cssSelector: 'root' }, { name: 'Phone', snapshotKey: 'phone', cssSelector: 'data:breakpoint=phone' }] }] } },
  'snap.json': { sizing: { 'gap/m': '4px' }, modeVariants: { Sizing: { modes: [{ name: 'Phone', snapshotKey: 'phone' }, { name: 'Desktop', snapshotKey: 'desktop' }], vars: { 'gap/m': { values: { phone: '4px', desktop: '8px' } } } } } },
};

test('[bugfix] a sizing token of a declared breakpoint collection is compared in each mode, not with the first mode at :root', () => {
  const { dir } = runGate('parity-check.mjs', { ...BREAKPOINTS, 'theme.css': ':root { --gap-m: 8px; }\n:root[data-breakpoint="phone"] { --gap-m: 4px; }\n' }, ['--json']);
  const r = result(dir);
  assert.equal(r.fail.length, 0, 'Desktop at :root and Phone in its block both match: ' + JSON.stringify(r.fail));
  assert.ok(r.passList.includes('sizing gap/m'), JSON.stringify(r.passList));
});

test('[regression] a breakpoint mode with the wrong value still fails, named by its mode', () => {
  const { dir } = runGate('parity-check.mjs', { ...BREAKPOINTS, 'theme.css': ':root { --gap-m: 8px; }\n:root[data-breakpoint="phone"] { --gap-m: 6px; }\n' }, ['--json']);
  const f = result(dir).fail.find((x) => x.token === 'gap/m');
  assert.ok(f && f.mode === 'Phone' && f.css === '6px', JSON.stringify(result(dir).fail));
});
