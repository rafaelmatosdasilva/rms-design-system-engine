// A contrast failure answered with the system's own colour that passes in every mode (contrast-fix.mjs), named in the
// Figma findings and written as a patch at the declaration in the code (contrast-fix-code.mjs), or said as a gap.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { nearestPassing, fixWords, ratioOn } from '../lib/contrast-fix.mjs';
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
  assert.equal(scale.token, 'grey/700');
  assert.equal(scale.rank, 'step');
  assert.equal(scale.opacity, 0.8, 'the opacity that passes everywhere and looks closest to grey/400');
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

test("a background colour is never proposed for a text, borrowed or not: a raw colour of the system first, else a borrowed one", () => {
  const p = {
    Light: { 'text/subtle': '#999999', 'surface/inverse': '#111111', 'neutral/900': '#1a1a1a', 'chip/label': '#222222', 'surface/page': '#ffffff' },
    Dark: { 'text/subtle': '#555555', 'surface/inverse': '#eeeeee', 'neutral/900': '#eeeeee', 'chip/label': '#dddddd', 'surface/page': '#121212' },
  };
  const ask = (palette) => nearestPassing({ failing: 'text/subtle', colours: { Light: '#999999', Dark: '#555555' }, grounds, threshold: 4.5, palette, components: ['Chip'], component: 'Badge' });
  const fix = ask(p);
  assert.equal(fix.token, 'neutral/900');
  assert.equal(fix.rank, 'primitive');
  for (const m of ['Light', 'Dark']) delete p[m]['neutral/900'];
  const borrowed = ask(p);
  assert.equal(borrowed.token, 'chip/label');
  assert.equal(borrowed.borrowed, 'Chip');
  for (const m of ['Light', 'Dark']) delete p[m]['chip/label'];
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
  if (!f.gap) for (const m of ['Light', 'Dark']) assert.ok(f.useRatios[m] >= 4.5, `${m} is checked too`);
});
