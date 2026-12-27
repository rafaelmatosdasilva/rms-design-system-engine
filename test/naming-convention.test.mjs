// Tests for the shared Figma↔code naming convention (naming-convention.mjs).
// Covers: (a) the zero-config DEFAULT reproduces the historical inline behaviour that used to be
// duplicated across the gates, and (b) each per-DS declarable knob actually changes the mapping —
// including the `case: "kebab"` knob that resolves the selectedHover ⇄ selected-hover mismatch.
import { test } from 'node:test';
import assert from 'node:assert';
import { tokenToVar, varToToken, resolveNamingSpec, DEFAULT_NAMING, namesInCode } from '../lib/naming-convention.mjs';

// ── Default (zero-config) reproduces the old inline convention exactly ─────────────
test('[naming] default: slash→hyphen, drops trailing /color and /default', () => {
  assert.equal(tokenToVar('node/border/selected/color', DEFAULT_NAMING), '--node-border-selected');
  assert.equal(tokenToVar('node/border/default', DEFAULT_NAMING), '--node-border');
  assert.equal(tokenToVar('gap/m', DEFAULT_NAMING), '--gap-m');
});

test('[naming] default: iconText segment is aliased to text', () => {
  assert.equal(tokenToVar('icon/iconText/primary/color', DEFAULT_NAMING), '--icon-text-primary');
});

test('[naming] default: camelCase segments are preserved (no split)', () => {
  assert.equal(tokenToVar('node/border/selectedHover/color', DEFAULT_NAMING), '--node-border-selectedHover');
});

test('[naming] raw form skips drops + aliases + case (effect/motion style names)', () => {
  assert.equal(tokenToVar('shadow/card/default', DEFAULT_NAMING, { raw: true }), '--shadow-card-default');
  assert.equal(tokenToVar('icon/iconText/x', DEFAULT_NAMING, { raw: true }), '--icon-iconText-x');
});

// ── resolveNamingSpec: reads ds-config → figma.namingConvention ────────────────────
test('[naming] resolveNamingSpec: empty config yields the historical defaults', () => {
  const s = resolveNamingSpec({});
  assert.deepEqual(s.dropSegments, ['color', 'default']);
  assert.deepEqual(s.aliases, { iconText: 'text' });
  assert.equal(s.separator, '-');
  assert.equal(s.case, 'preserve');
});

test('[naming] iconTextAlias:false removes the alias (CSS keeps "iconText")', () => {
  const s = resolveNamingSpec({ figma: { namingConvention: { iconTextAlias: false } } });
  assert.equal(tokenToVar('icon/iconText/primary/color', s), '--icon-iconText-primary');
});

test('[naming] custom separator is honoured on both directions', () => {
  const s = resolveNamingSpec({ figma: { namingConvention: { separator: '_' } } });
  assert.equal(tokenToVar('node/border/selected/color', s), '--node_border_selected');
  assert.equal(varToToken('--node_border_selected', s), 'node/border/selected');
});

test('[naming] dropSegments:[] keeps every segment', () => {
  const s = resolveNamingSpec({ figma: { namingConvention: { dropSegments: [] } } });
  assert.equal(tokenToVar('node/border/selected/color', s), '--node-border-selected-color');
});

// ── The gate-7 case: a DS that flattens combined states in code declares case:"kebab" ──
test('[naming] case:"kebab" maps a camelCase Figma segment to a hyphenated CSS var', () => {
  const s = resolveNamingSpec({ figma: { namingConvention: { case: 'kebab' } } });
  // Figma token node/border/selectedHover/color  ⇄  CSS var --node-border-selected-hover
  assert.equal(tokenToVar('node/border/selectedHover/color', s), '--node-border-selected-hover');
  // single-word segments are unaffected
  assert.equal(tokenToVar('node/border/selected/color', s), '--node-border-selected');
});

// ── Reverse map ────────────────────────────────────────────────────────────────────
test('[naming] varToToken reverses the default hyphen convention', () => {
  assert.equal(varToToken('--node-border-selected', DEFAULT_NAMING), 'node/border/selected');
});

// ── A Figma name holding what a CSS name cannot (a space, a comma, brackets) still gives a valid custom property ──
test('[naming] each segment is cleaned to what a CSS custom property can hold, case kept, valid names unchanged', () => {
  assert.equal(tokenToVar('heading 1/font-size', DEFAULT_NAMING), '--heading-1-font-size');
  assert.equal(tokenToVar('out-of-scale/0,75', DEFAULT_NAMING), '--out-of-scale-0-75');
  assert.equal(tokenToVar('radius-lg (radius)', DEFAULT_NAMING), '--radius-lg-radius');
  assert.equal(tokenToVar('Brand Primary/On Surface', DEFAULT_NAMING), '--Brand-Primary-On-Surface');
  assert.equal(tokenToVar('shadow/card (raised)', DEFAULT_NAMING, { raw: true }), '--shadow-card-raised');
  // Already valid: unchanged, a leading hyphen and an underscore included.
  for (const n of ['node/border/selectedHover', 'space/-1', 'size/2_5', 'gap/m']) assert.equal(tokenToVar(n, DEFAULT_NAMING), `--${n.replace(/\//g, '-')}`);
  const kebab = resolveNamingSpec({ figma: { namingConvention: { case: 'kebab' } } });
  assert.equal(tokenToVar('Heading 1/lineHeight', kebab), '--heading-1-line-height');
  // Every name the convention gives is a valid custom property name.
  for (const n of ['a b/c', '✨/x', 'x/(y)', 'é/1.5']) assert.match(tokenToVar(n, DEFAULT_NAMING), /^--[A-Za-z0-9_-]+$/);
});

test('[naming] a token the code names otherwise is found by its words, only where it can be no other token', () => {
  const spec = resolveNamingSpec({ figma: { namingConvention: { prefix: '--ac-', case: 'kebab', dropRestatedFolders: true } } });
  const css = ['--ac-chip-ink-mint', '--ac-soft-glow', '--ac-background', '--ac-gap-04', '--ac-edge-calm', '--ac-lamp-dim'];
  const of = (...tokens) => Object.fromEntries(namesInCode(tokens, new Set(css), spec));
  assert.deepEqual(of('Chip/Mint/chip-ink'), { '--ac-mint-chip-ink': '--ac-chip-ink-mint', }, 'the same words in another order');
  assert.equal(Object.values(of('Extras/Glow/soft-glow'))[0], '--ac-soft-glow', 'without its folders');
  assert.deepEqual(of('dim/lamp'), {}, 'two words in another order say too little');
  assert.deepEqual(of('Knob/background'), {}, 'one word says too little');
  assert.equal(Object.values(of('12px (0_75rem) (gap-04)'))[0], '--ac-gap-04', 'the name in brackets beside a value');
  assert.deepEqual(of('Edge/edge-calm', 'Extras/edge-calm'), {}, 'one another token is named for is that token\'s');
  assert.deepEqual(of('Hall/lamp-dim', 'Attic/lamp-dim'), {}, 'two tokens pointing at one: neither');
});
