// A contrast failure answered with the system's own colour that passes in every mode (contrast-fix.mjs), named in the
// Figma findings and written as a patch at the declaration in the code (contrast-fix-code.mjs), or said as a gap.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { nearestPassing, fixWords, ratioOn, opacityTokens } from '../lib/contrast-fix.mjs';
import { groundsOf, codePalette, contrastFixes } from '../lib/contrast-fix-code.mjs';
import { designContrastFindings } from '../lib/design-a11y.mjs';
import { tempDir } from './helpers.mjs';

const palette = {
  Light: { 'text/primary': '#111111', 'text/secondary': '#8a8a8a', 'text/strong': '#333333', 'grey/400': '#9a9a9a', 'grey/700': '#4a4a4a', 'surface/page': '#ffffff', 'text/disabled': '#000000' },
  Dark: { 'text/primary': '#f5f5f5', 'text/secondary': '#6b6b6b', 'text/strong': '#dddddd', 'grey/400': '#5a5a5a', 'grey/700': '#bbbbbb', 'surface/page': '#121212', 'text/disabled': '#ffffff' },
};
const grounds = [{ mode: 'Light', colour: '#ffffff' }, { mode: 'Dark', colour: '#121212' }];

test('the nearest colour that passes in every mode, of its own role, else the next step of its own scale, at the opacity that keeps its look', () => {
  const scale = nearestPassing({ failing: 'grey/400', colours: { Light: '#9a9a9a', Dark: '#5a5a5a' }, grounds, threshold: 4.5, palette });
  // A failing raw colour is never pointed at another: a semantic colour takes its place (the owner's, 21 December 2026).
  assert.equal(scale.token, 'text/primary');
  assert.equal(scale.perMode, undefined);
  const role = nearestPassing({ failing: 'text/secondary', colours: { Light: '#8a8a8a', Dark: '#6b6b6b' }, grounds, threshold: 4.5, palette });
  assert.equal(role.token, 'text/primary');
  assert.equal(role.opacity, 0.6);
  const at = (c, a) => c.replace(/^#(..)(..)(..)$/, (_, r, g, b) => `rgba(${parseInt(r, 16)}, ${parseInt(g, 16)}, ${parseInt(b, 16)}, ${a})`);
  for (const g of grounds) assert.ok(ratioOn(at(palette[g.mode][role.token], role.opacity), g.colour) >= 4.5);
  assert.match(fixWords(role, { failing: 'text/secondary' }), /^use `text\/primary` at 60% instead of `text\/secondary` \(\d+(\.\d+)?:1 in Light, \d+(\.\d+)?:1 in Dark\)$/);
});

test('a disabled colour is never offered, and when no colour passes at any opacity it says so plainly, never made up', () => {
  const p = { Light: { a: '#888888', 'x/disabled': '#000000' } };
  const fix = nearestPassing({ failing: 'b', colours: { Light: '#777777' }, grounds: [{ mode: 'Light', colour: '#777777' }], threshold: 4.5, palette: p });
  assert.equal(fix.gap, true);
  assert.equal(fix.choices, undefined, 'nothing to pick from');
  const words = fixWords(fix, { threshold: 4.5 });
  assert.match(words, /^no colour the system has passes here in every mode, at any opacity(\. The closest is `.+`, at [\d.]+:1)?$/);
  assert.doesNotMatch(words, /made|add|new|#[0-9a-f]{3,6}/i, 'never a colour to add');
});

test('when no token passes as it is, one the system holds see-through is proposed at the opacity that passes in every mode', () => {
  const p = {
    Light: { 'text/muted': 'rgba(0, 0, 0, 0.4)', 'text/subtle': 'rgba(0, 0, 0, 0.3)', 'surface/page': '#ffffff' },
    Dark: { 'text/muted': 'rgba(255, 255, 255, 0.4)', 'text/subtle': 'rgba(255, 255, 255, 0.3)', 'surface/page': '#121212' },
  };
  const fix = nearestPassing({ failing: 'text/subtle', colours: { Light: p.Light['text/subtle'], Dark: p.Dark['text/subtle'] }, grounds, threshold: 4.5, palette: p });
  assert.equal(fix.token, 'text/muted');
  assert.equal(fix.rank, 'role');
  assert.ok(fix.opacity > 0.4 && fix.opacity < 1, `raised from 40%, got ${fix.opacity}`);
  assert.equal(Math.round(fix.opacity * 100) % 5, 0, 'in steps of 5%');
  for (const g of grounds) {
    const c = p[g.mode]['text/muted'].replace(/[\d.]+\)$/, `${fix.opacity})`);
    assert.ok(ratioOn(c, g.colour) >= 4.5, `${g.mode} passes at ${fix.opacity}`);
  }
  const lower = fix.opacity - 0.05;
  assert.ok(grounds.some((g) => ratioOn(p[g.mode]['text/muted'].replace(/[\d.]+\)$/, `${lower})`), g.colour) < 4.5), 'the lowest that passes in every mode');
  assert.match(fixWords(fix, { failing: 'text/subtle' }), /^use `text\/muted` at \d+% instead of `text\/subtle` \(/);
});

test("a background colour is never proposed for a text, borrowed or not, and a raw colour comes last", () => {
  const p = {
    Light: { 'text/subtle': '#999999', 'surface/inverse': '#111111', 'neutral/900': '#1a1a1a', 'chip/label': '#222222', 'surface/page': '#ffffff' },
    Dark: { 'text/subtle': '#555555', 'surface/inverse': '#eeeeee', 'neutral/900': '#eeeeee', 'chip/label': '#dddddd', 'surface/page': '#121212' },
  };
  const ask = (palette, primitives = false) => nearestPassing({ failing: 'text/subtle', colours: { Light: '#999999', Dark: '#555555' }, grounds, threshold: 4.5, palette, components: ['Chip'], component: 'Badge', primitives });
  // Another component's before a raw colour, and a raw colour only once the team turned its rule off.
  const borrowed = ask(p);
  assert.equal(borrowed.token, 'chip/label');
  assert.equal(borrowed.borrowed, 'Chip');
  for (const m of ['Light', 'Dark']) delete p[m]['chip/label'];
  // Last, a raw colour: pointed at while the team's rule is on, used straight once it is off.
  for (const m of ['Light', 'Dark']) assert.equal(ask(p).perMode[m].token, 'neutral/900');
  assert.equal(ask(p, true).token, 'neutral/900');
  assert.equal(ask(p, true).rank, 'primitive');
  for (const m of ['Light', 'Dark']) delete p[m]['neutral/900'];
  assert.equal(ask(p).gap, true, 'surface/inverse passes, and is still never a text colour');
});

test('a Figma contrast finding names the colour to bind instead', () => {
  const vars = { color: palette };
  const found = designContrastFindings(vars, { badge: { drawnOn: [{ fg: 'text/secondary', on: 'surface/page' }] } }, { derive: false });
  const f = found.find((x) => x.textToken === 'text/secondary');
  assert.ok(f, 'the pair fails');
  assert.equal(f.useToken, 'text/primary');
  assert.equal(f.useOpacity, 0.6);
  assert.match(f.fix, /^use `text\/primary` at 60% instead of `text\/secondary` \(/);
});

test('a rendered state under its contrast comes back as a patch at the declaration, in every mode', async () => {
  const root = tempDir('dse-contrast-fix-');
  mkdirSync(join(root, 'src'));
  writeFileSync(join(root, 'src', 'badge.css'), '.badge {\n  color: var(--text-secondary);\n  background: var(--surface-page);\n}\n');
  writeFileSync(join(root, 'figma-vars.snapshot.json'), JSON.stringify({ color: palette }));
  const cap = {
    tokens: { '--text-primary': {}, '--text-secondary': {}, '--text-strong': {}, '--grey-400': {}, '--grey-700': {}, '--surface-page': {} },
    components: { badge: { colors: { Light: { color: '#8a8a8a', backgroundColor: '#ffffff' }, Dark: { color: '#6b6b6b', backgroundColor: '#121212' } } } },
  };
  assert.deepEqual(groundsOf(cap, 'badge', 'default').map((g) => g.mode), ['Light', 'Dark']);
  const { palette: cp, toVar } = codePalette({ color: palette }, cap, (t) => `--${t.replace(/\//g, '-')}`);
  assert.equal(toVar['text/strong'], '--text-strong');
  assert.ok(cp.Light['text/strong'] && !cp.Light['text/disabled'], 'only colours the code has a variable for');
  const findings = [{ component: 'badge', state: 'default', mode: 'Light', ratio: 3.4, threshold: 4.5, fg: '#8a8a8a', bg: '#ffffff', fgVar: '--text-secondary', fgAt: 'src/badge.css:2', at: 'src/badge.css:2' }];
  const cfg = { naming: { css: { prefix: '--', separator: '-' } } };
  const r = await contrastFixes(root, cfg, cap, findings);
  assert.equal(r.lines.length, 1);
  assert.match(r.lines[0], /^badge \[default\]: use `var\(--text-primary\)` at 60% instead of `var\(--text-secondary\)` .*, at src\/badge.css:2$/);
  assert.equal(r.patched, 1);
  const diff = readFileSync(join(root, r.file), 'utf8');
  assert.match(diff, /^-  color: var\(--text-secondary\);$/m);
  assert.match(diff, /^\+  color: rgb\(from var\(--text-primary\) r g b \/ 60%\);$/m);
});

test('a token at an opacity comes back in the code as the colour drawn at it, a patch at the declaration', async () => {
  const root = tempDir('dse-contrast-opacity-');
  mkdirSync(join(root, 'src'));
  writeFileSync(join(root, 'src', 'tag.css'), '.tag {\n  color: var(--text-subtle);\n}\n');
  const p = { Light: { 'text/muted': 'rgba(0, 0, 0, 0.4)', 'text/subtle': 'rgba(0, 0, 0, 0.3)', 'surface/page': '#ffffff' } };
  writeFileSync(join(root, 'figma-vars.snapshot.json'), JSON.stringify({ color: p }));
  const cap = { tokens: { '--text-muted': {}, '--text-subtle': {}, '--surface-page': {} }, components: { tag: { colors: { Light: { color: 'rgba(0, 0, 0, 0.3)', backgroundColor: '#ffffff' } } } } };
  const findings = [{ component: 'tag', state: 'default', mode: 'Light', ratio: 2.1, threshold: 4.5, fg: 'rgba(0, 0, 0, 0.3)', bg: '#ffffff', fgVar: '--text-subtle', fgAt: 'src/tag.css:2', at: 'src/tag.css:2' }];
  const r = await contrastFixes(root, { naming: { css: { prefix: '--', separator: '-' } } }, cap, findings);
  assert.match(r.lines[0], /use `var\(--text-muted\)` at \d+% instead of `var\(--text-subtle\)`/);
  assert.equal(r.patched, 1);
  assert.match(readFileSync(join(root, r.file), 'utf8'), /^\+  color: rgb\(from var\(--text-muted\) r g b \/ \d+%\);$/m);
});

test('a proposal passes in every mode, even one where the colour is its background\'s own and so is not measured', () => {
  const vars = { color: {
    Light: { 'tag/label': '#ffffff', 'tag/fill': '#ffffff', 'text/strong': '#111111', 'surface/page': '#ffffff' },
    Dark: { 'tag/label': '#777777', 'tag/fill': '#6a6a6a', 'text/strong': '#ffffff', 'surface/page': '#121212' },
  } };
  const f = designContrastFindings(vars, { tag: { drawnOn: [{ fg: 'tag/label', on: 'tag/fill' }] } }, { derive: false }).find((x) => x.textToken === 'tag/label');
  assert.ok(f, 'the pair fails in Dark');
  // text/strong passes on the Dark fill alone, and is white on white in Light: never proposed.
  assert.notEqual(f.useToken, 'text/strong');
  if (f.useToken) for (const m of ['Light', 'Dark']) assert.ok(f.useRatios[m] >= 4.5, `${m} is checked too`);
  // Pointed per mode, each mode's colour passes in its own mode, the one it shares with its background included.
  if (f.usePerMode) for (const m of ['Light', 'Dark']) assert.ok(f.usePerMode[m].ratio >= 4.5, m);
});

test('a primitive named with a space or in a primitives group is one, and the palette holds the primitives', async () => {
  const { primitive } = await import('../lib/token-match.mjs');
  const { paletteFrom } = await import('../lib/contrast-swaps.mjs');
  for (const n of ['primitives/Neutral 100', 'primitives/green', 'grey/900', 'blue-500']) assert.equal(primitive(n), true, n);
  for (const n of ['text/primary', 'surface/page', 'semantic/content/primary/color']) assert.equal(primitive(n), false, n);
  const p = paletteFrom({ vars: { color: { Light: { 'text/primary': '#111111' } }, primitives: { Light: { 'primitives/Ink 100': '#000000' } } } });
  assert.equal(p.Light['primitives/Ink 100'], '#000000');
  assert.equal(p.Light['text/primary'], '#111111');
});

test('no one colour passing in every mode, each mode is pointed at one that passes there', () => {
  // A label on a yellow that is yellow in both modes, and inks that flip with the mode: dark in one, light in the other.
  const p = {
    Light: { 'tag/label': '#555555', 'ink/100': '#0a0a0a', 'ink/900': '#ffffff' },
    Dark: { 'tag/label': '#f7c522', 'ink/100': '#f5f5f5', 'ink/900': '#1c1c1c' },
  };
  const ground = [{ mode: 'Light', colour: '#cf9e00' }, { mode: 'Dark', colour: '#f7c522' }];
  const fix = nearestPassing({ failing: 'tag/label', colours: { Light: '#555555', Dark: '#f7c522' }, grounds: ground, palette: p, primitives: true });
  assert.ok(fix.perMode, JSON.stringify(fix));
  assert.equal(fix.perMode.Light.token, 'ink/100');
  assert.equal(fix.perMode.Dark.token, 'ink/900');
  for (const m of ['Light', 'Dark']) assert.ok(fix.perMode[m].ratio >= 4.5);
  const words = fixWords(fix, { failing: 'tag/label' });
  assert.match(words, /Point `tag\/label` at `ink\/100`.* in Light .* at `ink\/900`.* in Dark/);
  // A colour no token holds has no value per mode to point: said as a gap.
  assert.equal(nearestPassing({ colours: { Light: '#555555', Dark: '#f7c522' }, grounds: ground, palette: p, primitives: true }).gap, true);
});

test('a fill drawn see-through on a Background layer is measured as drawn, over the page, never as solid', () => {
  // Yellow on yellow when the fill is solid, but the fill is drawn at 8% over a dark page: the label reads well.
  const vars = { color: {
    Light: { 'tag/label': '#7a5c00', 'tag/fill': '#cf9e00', 'surface/page': '#ffffff' },
    Dark: { 'tag/label': '#f7c522', 'tag/fill': '#f7c522', 'surface/page': '#121212' },
  } };
  const structure = { tag: { fillOpacity: 0.08, colors: { fill: null }, drawnOn: [{ fg: 'tag/label', on: 'tag/fill' }] } };
  const passes = [];
  const found = designContrastFindings(vars, structure, { derive: false, passes });
  assert.equal(found.filter((x) => x.textToken === 'tag/label').length, 0, JSON.stringify(found));
  assert.ok(passes.some((x) => x.textToken === 'tag/label'), 'measured, and passed, not left out');
  // The same fill drawn solid fails in Dark.
  const solid = designContrastFindings(vars, { tag: { drawnOn: [{ fg: 'tag/label', on: 'tag/fill' }] } }, { derive: false });
  assert.ok(solid.some((x) => x.textToken === 'tag/label'));
});

test('the component\'s own first, then a semantic colour, then another component\'s, then a raw colour', () => {
  const p = { Light: { 'tag/icon/warning': '#d0d0d0', 'tag/icon/danger': '#202020', 'semantic/content/primary': '#111111', 'grey/900': '#151515', 'chip/icon': '#121212' } };
  const ask = (palette, primitives = false) => nearestPassing({ failing: 'tag/icon/warning', colours: { Light: '#d0d0d0' }, grounds: [{ mode: 'Light', colour: '#ffffff' }], threshold: 3, palette, kind: 'icon', components: ['tag', 'chip'], component: 'tag', primitives });
  const q = { Light: { ...p.Light } };
  assert.equal(ask(q).token, 'tag/icon/danger', 'its own first');
  assert.equal(ask(q).rank, 'own');
  delete q.Light['tag/icon/danger'];
  assert.equal(ask(q).token, 'semantic/content/primary');
  delete q.Light['semantic/content/primary'];
  assert.equal(ask(q).borrowed, 'chip', 'another component\'s before a raw colour');
  delete q.Light['chip/icon'];
  // A raw colour last: while the team's rule is on, the failing token is pointed at it, never swapped for it.
  assert.equal(ask(q).token, undefined);
  assert.equal(ask(q).perMode.Light.token, 'grey/900');
  assert.equal(ask(q, true).token, 'grey/900', 'the team turned the rule off: used straight');
});

test('only the modes that fail change: a mode that already passes keeps its colour', () => {
  // An icon on a tint: it fails in light and passes in dark. The fix points it in light only.
  const pal = { light: { 'badge/icon': '#cf9e00', 'content/primary': '#0a0a0a' }, dark: { 'badge/icon': '#f7c522', 'content/primary': '#f5f5f5' } };
  const fix = nearestPassing({ failing: 'badge/icon', colours: { light: '#cf9e00', dark: '#f7c522' }, grounds: [{ mode: 'light', colour: 'rgb(230, 226, 213)' }, { mode: 'dark', colour: 'rgb(60, 56, 43)' }], threshold: 3, palette: pal, kind: 'icon' });
  assert.deepEqual(Object.keys(fix.perMode), ['light']);
  assert.deepEqual(fix.kept, ['dark']);
  assert.ok(fix.perMode.light.ratio >= 3);
  assert.match(fixWords(fix, { failing: 'badge/icon' }), /^point `badge\/icon` at `content\/primary` at \d+% \([\d.]+:1 in light\)\. It stays as it is in dark, where it already passes$/);
});

test("a system with opacity tokens is offered only those, each named by its token", () => {

  const vars = { figmaTokens: { tokens: [
    { name: 'opacity/subtle', kind: 'FLOAT', scopes: ['OPACITY'], values: { Light: '40%' } },
    { name: 'opacity/strong', kind: 'FLOAT', scopes: ['COLOR_OPACITY'], values: { Light: '70%' } },
    { name: 'alpha/full', kind: 'FLOAT', values: { Light: '100px' } },
    { name: 'gap/s', kind: 'FLOAT', values: { Light: '4px' } },
  ] } };
  assert.deepEqual(opacityTokens(vars), [{ token: 'opacity/subtle', value: 0.4 }, { token: 'opacity/strong', value: 0.7 }], 'opacities only, a whole one and a spacing left out');
  // A grey that fails on white: with no opacity tokens it is offered at a 5% step, with them only at one of theirs.
  const pal = { Light: { 'text/secondary': '#999999', 'text/primary': '#000000' } };
  const ask = (opacities) => nearestPassing({ failing: 'text/secondary', colours: { Light: '#999999' }, grounds: [{ mode: 'Light', colour: '#ffffff' }], threshold: 4.5, palette: pal, opacities });
  const free = ask([]);
  assert.equal(free.token, 'text/primary');
  assert.equal(free.opacityToken, undefined);
  const own = ask(opacityTokens(vars));
  assert.equal(own.token, 'text/primary');
  assert.equal(own.opacity, 0.7);
  assert.equal(own.opacityToken, 'opacity/strong');
  assert.match(fixWords(own, { failing: 'text/secondary' }), /^use `text\/primary` at `opacity\/strong` \(70%\) instead of `text\/secondary`/);
});
