// A contrast failure answered with the system's own colour that passes in every mode (contrast-fix.mjs), named in the
// Figma findings and written as a patch at the declaration in the code (contrast-fix-code.mjs), or said as a gap.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { nearestPassing, fixWords, ratioOn } from '../lib/contrast-fix.mjs';
import { groundsOf, codePalette, contrastFixes } from '../lib/contrast-fix-code.mjs';
import { designContrastFindings } from '../lib/design-a11y.mjs';

const palette = {
  Light: { 'text/primary': '#111111', 'text/secondary': '#8a8a8a', 'text/strong': '#333333', 'grey/400': '#9a9a9a', 'grey/700': '#4a4a4a', 'surface/page': '#ffffff', 'text/disabled': '#000000' },
  Dark: { 'text/primary': '#f5f5f5', 'text/secondary': '#6b6b6b', 'text/strong': '#dddddd', 'grey/400': '#5a5a5a', 'grey/700': '#bbbbbb', 'surface/page': '#121212', 'text/disabled': '#ffffff' },
};
const grounds = [{ mode: 'Light', colour: '#ffffff' }, { mode: 'Dark', colour: '#121212' }];

test('the nearest colour that passes in every mode, its own scale first, then its own role', () => {
  const scale = nearestPassing({ failing: 'grey/400', colours: { Light: '#9a9a9a', Dark: '#5a5a5a' }, grounds, threshold: 4.5, palette });
  assert.equal(scale.token, 'grey/700');
  assert.equal(scale.rank, 'scale');
  const role = nearestPassing({ failing: 'text/secondary', colours: { Light: '#8a8a8a', Dark: '#6b6b6b' }, grounds, threshold: 4.5, palette });
  assert.equal(role.token, 'text/strong');
  for (const g of grounds) assert.ok(ratioOn(palette[g.mode][role.token], g.colour) >= 4.5);
  assert.match(fixWords(role, { failing: 'text/secondary' }), /^use text\/strong in place of text\/secondary in Figma's variables \(\d+(\.\d+)?:1 Light, \d+(\.\d+)?:1 Dark\)$/);
});

test('a disabled colour is never offered, and none that passes everywhere is a gap for the design team', () => {
  const p = { Light: { a: '#888888', 'x/disabled': '#000000' } };
  const fix = nearestPassing({ failing: 'b', colours: { Light: '#777777' }, grounds: [{ mode: 'Light', colour: '#777777' }], threshold: 4.5, palette: p });
  assert.equal(fix.gap, true);
  assert.match(fixWords(fix, { threshold: 4.5 }), /no colour the system has reaches 4.5:1 .* a new colour goes on the design team's list/);
});

test('a Figma contrast finding names the colour to bind instead', () => {
  const vars = { color: palette };
  const found = designContrastFindings(vars, { badge: { drawnOn: [{ fg: 'text/secondary', on: 'surface/page' }] } }, { derive: false });
  const f = found.find((x) => x.textToken === 'text/secondary');
  assert.ok(f, 'the pair fails');
  assert.equal(f.useToken, 'text/strong');
  assert.match(f.fix, /^use text\/strong in place of text\/secondary in Figma's variables, on badge's layers bound to text\/secondary/);
});

test('a rendered state under its contrast comes back as a patch at the declaration, in every mode', async () => {
  const root = mkdtempSync(join(tmpdir(), 'dse-contrast-fix-'));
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
  assert.match(r.lines[0], /^badge \[default\]: use var\(--text-strong\) in place of var\(--text-secondary\) in the code .*, at src\/badge.css:2$/);
  assert.equal(r.patched, 1);
  const diff = readFileSync(join(root, r.file), 'utf8');
  assert.match(diff, /^-  color: var\(--text-secondary\);$/m);
  assert.match(diff, /^\+  color: var\(--text-strong\);$/m);
});
