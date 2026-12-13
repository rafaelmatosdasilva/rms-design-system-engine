// A text style's preview draws a size Figma gives as a bare number (33, 37) in pixels: without a unit CSS drops the
// font size and reads the line height as that many lines, so each row of Typography stood 500px tall.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../templates/control-center/js/11-brand-kit.js', import.meta.url), 'utf8');
const line = (name) => src.split('\n').find((l) => l.includes('var ' + name + ' = '));

test('a bare-number size, line height or letter spacing is drawn in px; weight keeps no unit', () => {
  const UNIT = new Function('return ' + line('UNIT').replace(/^\s*var UNIT = /, '').replace(/;\s*$/, ''))();
  const cssOf = new Function('UNIT', 'return ' + line('cssOf').replace(/^\s*var cssOf = /, '').replace(/;\s*$/, ''))(UNIT);
  assert.equal(cssOf('font-size', '33'), '33px');
  assert.equal(cssOf('line-height', 37), '37px');
  assert.equal(cssOf('letter-spacing', '-0.5'), '-0.5px');
  assert.equal(cssOf('font-size', '2rem'), '2rem');
  assert.equal(cssOf('line-height', '120%'), '120%');
  assert.equal(cssOf('font-weight', '700'), '700');
});

test('both previews, the table and the style\'s panel, are drawn through it', () => {
  assert.match(line('styleOf'), /cssOf\(p\[2\], at\(o, bp\)\.v\)/);
  assert.ok(src.split('styleOf(st, bp)').length > 1 && src.split('styleOf(st, m)').length > 1);
});
