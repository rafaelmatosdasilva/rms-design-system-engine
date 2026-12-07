// exemption-check: a mapped CSS var (EXPLICIT / EXPLICIT_SIZING) that is absent from
// the static token CSS but USED in component code is runtime-injected (backend
// stylesheet), not a BROKEN allowlist entry. A genuinely-absent, unused mapped var
// is still BROKEN. Mirrors the parity-check runtime-token fix.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runGate } from './helpers.mjs';

const CFG = { paths: { themeCSS: 'theme.css', snapshotVars: 'snap.json' }, componentSrcDirs: ['src'],
  figma: { modes: [{ name: 'Light', snapshotKey: 'light', cssSelector: 'root' }] } };
const MAP = 'export const EXPLICIT={};export const SKIP_TOKENS=new Set();export const EXPLICIT_SIZING={"advanced/toast/margin/bottom":"--advanced-toast-margin-bottom"};';

test('[bugfix exemption runtime] a runtime-injected mapped sizing var is OK, not BROKEN', () => {
  const { code, out } = runGate('exemption-check.mjs', {
    'ds-config.json': CFG, 'design-system-engine-map.mjs': MAP,
    'theme.css': ':root { --x: 1px; }\n',
    'snap.json': { sizing: { 'advanced/toast/margin/bottom': '8px' } },
    'src/Toast.vue': '<style>.t{ margin-bottom: var(--advanced-toast-margin-bottom); }</style>\n',
  });
  assert.equal(code, 0, out);                      // runtime-injected mapped var -> valid, not broken
  assert.match(out, /VALID\s+1/, out);
  assert.doesNotMatch(out, /BROKEN\s+[1-9]/, out);
});

test('[regression exemption] a genuinely-absent, unused mapped var is still BROKEN', () => {
  const { code, out } = runGate('exemption-check.mjs', {
    'ds-config.json': CFG, 'design-system-engine-map.mjs': MAP,
    'theme.css': ':root { --x: 1px; }\n',
    'snap.json': { sizing: { 'advanced/toast/margin/bottom': '8px' } },
    'src/Toast.vue': '<style>.t{ color: red; }</style>\n',   // does NOT reference the var
  });
  assert.equal(code, 1, out);
  assert.match(out, /not declared/i, out);
});

test('[regression exemption] a declared mapped var with the WRONG value is still BROKEN', () => {
  const { code, out } = runGate('exemption-check.mjs', {
    'ds-config.json': CFG, 'design-system-engine-map.mjs': MAP,
    'theme.css': ':root { --advanced-toast-margin-bottom: 99px; }\n',   // declared, wrong value
    'snap.json': { sizing: { 'advanced/toast/margin/bottom': '8px' } },
  });
  assert.equal(code, 1, out);
  assert.match(out, /value mismatch/i, out);
});

test('a mapped var declared in a @theme block of a theme file pulled in by @import is declared, its value checked', () => {
  const files = (value) => ({
    'ds-config.json': CFG, 'design-system-engine-map.mjs': MAP,
    'theme.css': '@import "tailwindcss";\n@import "./tokens.css";\n:root { --x: 1px; }\n',
    'tokens.css': `@theme inline {\n  --advanced-toast-margin-bottom: ${value};\n}\n`,
    'snap.json': { sizing: { 'advanced/toast/margin/bottom': '8px' } },
  });
  const ok = runGate('exemption-check.mjs', files('8px'));
  assert.equal(ok.code, 0, ok.out);
  assert.match(ok.out, /VALID\s+1/, ok.out);
  const wrong = runGate('exemption-check.mjs', files('99px'));
  assert.equal(wrong.code, 1, wrong.out);
  assert.match(wrong.out, /value mismatch/i, wrong.out);
});

test('a mapped var used only through a utility class\'s shorthand, mb-(--x), is runtime-injected, not BROKEN', () => {
  const { code, out } = runGate('exemption-check.mjs', {
    'ds-config.json': CFG, 'design-system-engine-map.mjs': MAP,
    'theme.css': ':root { --x: 1px; }\n',
    'snap.json': { sizing: { 'advanced/toast/margin/bottom': '8px' } },
    'src/Toast.jsx': 'export const Toast = () => <div className="mb-(--advanced-toast-margin-bottom)" />;\n',
  });
  assert.equal(code, 0, out);
  assert.match(out, /VALID\s+1/, out);
});

// parity-check maps each string token (a font family) through EXPLICIT_SIZING, so the exception check reads the same
// entry as live: no project could pass both while one called it stale.
const FONT_MAP = 'export const EXPLICIT={};export const SKIP_TOKENS=new Set();export const EXPLICIT_SIZING={"font/family/body":"--font-body"};';
test('an EXPLICIT_SIZING entry for a string token is valid, compared as parity-check compares strings', () => {
  const ok = runGate('exemption-check.mjs', {
    'ds-config.json': CFG, 'design-system-engine-map.mjs': FONT_MAP,
    'theme.css': ':root { --font-body: "inter"; }\n',
    'snap.json': { strings: { 'font/family/body': 'Inter' } },
  });
  assert.equal(ok.code, 0, ok.out);
  assert.match(ok.out, /STALE\s+0/, ok.out);
  assert.match(ok.out, /VALID\s+1/, ok.out);
  const wrong = runGate('exemption-check.mjs', {
    'ds-config.json': CFG, 'design-system-engine-map.mjs': FONT_MAP,
    'theme.css': ':root { --font-body: Georgia; }\n',
    'snap.json': { strings: { 'font/family/body': 'Inter' } },
  });
  assert.equal(wrong.code, 1, wrong.out);
  assert.match(wrong.out, /value mismatch - Figma: Inter, CSS: Georgia/);
  const gone = runGate('exemption-check.mjs', {
    'ds-config.json': CFG, 'design-system-engine-map.mjs': FONT_MAP,
    'theme.css': ':root { --font-body: Inter; }\n',
    'snap.json': { strings: { 'font/family/other': 'Inter' } },
  });
  assert.equal(gone.code, 1, gone.out);
  assert.match(gone.out, /STALE\s+1/, gone.out);
});
