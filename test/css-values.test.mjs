// css-values.mjs: two spellings of the same value compare equal, and the gates that use it stop
// reporting spelling differences as design differences.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { colorHex, parseColor, parseColorWide, outsideSrgb, rgbToOklab, oklabToRgb, sameColor, sameHex, lengthPx, timeMs, sameValue, sameEasing } from '../lib/css-values.mjs';
import { runGate, EMPTY_ENGINE_MAP } from './helpers.mjs';

test('colours: every CSS spelling reads as the same hex', () => {
  assert.equal(colorHex('#FFF'), '#ffffff');
  assert.equal(colorHex('#ffffff80'), '#ffffff80');
  assert.equal(colorHex('rgb(255 0 0 / 50%)'), '#ff000080');
  assert.equal(colorHex('rgba(0, 0, 0, 0.5)'), '#00000080');
  assert.equal(colorHex('hsl(120, 100%, 25%)'), '#008000');
  assert.equal(colorHex('oklch(62.8% 0.2577 29.23)'), '#ff0000');
  assert.equal(colorHex('color(srgb 1 0 0 / 0.5)'), '#ff000080');
  assert.equal(colorHex('color(display-p3 1 0 0)'), null);   // not converted: the caller reports it
  assert.equal(sameColor('#0055ff', 'rgb(0, 85, 255)'), true);
  assert.equal(sameColor('#0055ff', '#0055fe'), true);          // within rounding
  assert.equal(sameColor('#0055ff', '#0055f0'), false);
});

test('colours: every form CSS Color 4 allows is read, and what a browser drops is not', () => {
  // The s and l of hsl(), the w and b of hwb(), with or without a percent sign; a hue in any of its units.
  for (const c of ['hsl(210 50% 40%)', 'hsl(210 50 40)', 'hsl(210deg 50 40 / 1)', 'hsl(210, 50%, 40%)']) assert.equal(colorHex(c), '#336699', c);
  for (const h of ['180', '180deg', '0.5turn', '200grad', '3.14159265rad', '-180deg']) assert.equal(colorHex(`hsl(${h} 50% 40%)`), '#339999', h);
  assert.equal(colorHex('hwb(194 0% 0%)'), '#00c3ff');
  assert.equal(colorHex('hwb(90 60 60)'), '#808080', 'more white and black than there is room for is a grey');
  // A channel left out is 0.
  assert.equal(colorHex('rgb(none 10 20)'), '#000a14');
  assert.equal(colorHex('oklch(1 none none)'), '#ffffff');
  // Lab and LCH, the examples of the specification.
  assert.equal(colorHex('lab(50% 40 59.5)'), '#bf5700');
  assert.equal(colorHex('lch(52.2345% 72.2 56.2)'), '#c65d06');
  // White is white in every space color() names.
  for (const s of ['srgb', 'srgb-linear', 'display-p3', 'a98-rgb', 'prophoto-rgb', 'rec2020']) assert.equal(colorHex(`color(${s} 1 1 1)`), '#ffffff', s);
  assert.equal(colorHex('color(xyz 0.9505 1 1.089)'), '#ffffff');
  assert.equal(colorHex('color(xyz-d50 0.9643 1 0.8251)'), '#ffffff');
  // The newer functions take no commas, need three channels, and color() needs a space it knows.
  for (const c of ['oklch(0.6, 0.2, 40)', 'lab(50, 40, 59)', 'rgb(1, 2)', 'oklch(0.6 0.2)', 'color(--own 1 1 1)', 'color(oklch 0.6 0.2 40)', 'oklch(from red l c h)']) assert.equal(parseColor(c), null, c);
});

test('colours outside sRGB: cut as an ordinary screen draws them, said to be outside, and kept whole on request', () => {
  assert.equal(outsideSrgb('oklch(0.7 0.4 150)'), true);
  assert.equal(outsideSrgb('oklch(62.8% 0.2577 29.23)'), false, 'rounding at the edge is not outside');
  assert.equal(outsideSrgb('#ff0000'), false);
  assert.equal(outsideSrgb('nothing'), null);
  assert.deepEqual(parseColor('oklch(0.7 0.4 150)').map(Math.round), [0, 214, 0, 1]);
  assert.ok(parseColorWide('oklch(0.7 0.4 150)')[0] < 0);
  assert.ok(parseColorWide('color(display-p3 1 0 0)')[0] > 255);
  const back = oklabToRgb(...rgbToOklab([10, 132, 255]));
  assert.deepEqual(back.map(Math.round), [10, 132, 255]);
});

test('two hex colours written alike: case and an opaque alpha byte aside; anything else is not theirs to say', () => {
  assert.equal(sameHex('#0037fa', '#0037FA'), true);
  assert.equal(sameHex('#0037fa', '#0037faff'), true);
  assert.equal(sameHex('#fff', '#FFFFFFFF'), true);
  assert.equal(sameHex('#0037fa', '#0037fa80'), false, 'a see-through one is another colour');
  assert.equal(sameHex('#0037fa', '#0037fb'), false);
  assert.equal(sameHex('#0037fa', 'rgb(0, 55, 250)'), null);
  assert.equal(sameHex('8px', '8px'), null);
});

test('lengths and times: rem, calc(), pt, unitless Figma floats; ms and s', () => {
  assert.equal(lengthPx('0.5rem'), 8);
  assert.equal(lengthPx('calc(1rem + 4px)'), 20);
  assert.equal(lengthPx('12pt'), 16);
  assert.equal(lengthPx('8'), null);
  assert.equal(lengthPx('8', { unitless: true }), 8);
  assert.equal(timeMs('0.2s'), 200);
  assert.equal(sameValue('0.5rem', '8px', 'length'), true);
  assert.equal(sameValue('8', '8px', 'length'), true);
  assert.equal(sameValue('1.5', '1.5px', 'any'), null);          // a unitless line height is not 1.5px
  assert.equal(sameValue('200ms', '0.2s', 'time'), true);
  assert.equal(sameEasing('ease-in-out', 'cubic-bezier(.42, 0, .58, 1)'), true);
  assert.equal(sameEasing('ease', 'linear'), false);
});

const paths = { themeCSS: 'theme.css', snapshotVars: 'figma-vars.snapshot.json' };
test('Gate 3: short hex and rgb() tokens match the Figma hex; a real difference still fails', () => {
  const ok = runGate('parity-check.mjs', {
    'ds-config.json': { paths, figma: { colorCollection: 'Color' } },
    'design-system-engine-map.mjs': EMPTY_ENGINE_MAP,
    'theme.css': ':root { --brand: #FFF; --ink: rgb(17 17 17); }\n@media (prefers-color-scheme: dark) { :root { --brand: #000; --ink: hsl(0 0% 93.3%); } }',
    'figma-vars.snapshot.json': { color: { light: { 'brand/color': '#ffffff', 'ink/color': '#111111' }, dark: { 'brand/color': '#000000', 'ink/color': '#eeeeee' } } },
  });
  assert.equal(ok.code, 0, ok.out);
  const bad = runGate('parity-check.mjs', {
    'ds-config.json': { paths, figma: { colorCollection: 'Color' } },
    'design-system-engine-map.mjs': EMPTY_ENGINE_MAP,
    'theme.css': ':root { --brand: rgb(250 250 250); }\n@media (prefers-color-scheme: dark) { :root { --brand: #000; } }',
    'figma-vars.snapshot.json': { color: { light: { 'brand/color': '#ffffff' }, dark: { 'brand/color': '#000000' } } },
  });
  assert.equal(bad.code, 1);
  assert.match(bad.out, /Figma: #ffffff\s+CSS: #fafafa/);
});

test('Gate 3: a sizing token written in rem matches the Figma px value', () => {
  const r = runGate('parity-check.mjs', {
    'ds-config.json': { paths, figma: { colorCollection: 'Color' } },
    'design-system-engine-map.mjs': EMPTY_ENGINE_MAP,
    'theme.css': ':root { --padding-s: 0.5rem; --radius-m: 8px; }',
    'figma-vars.snapshot.json': { color: { light: {} }, sizing: { 'padding/s': '8px', 'radius/m': '8' } },
  });
  assert.doesNotMatch(r.out, /\[sizing\/-\]/, r.out);
});

test('Motion: 0.2s matches 200ms, and a keyword easing matches its curve', () => {
  const r = runGate('motion-check.mjs', {
    'ds-config.json': { paths: { themeCSS: 'theme.css', snapshotVars: 'figma-vars.snapshot.json' }, figma: { motion: {} } },
    'theme.css': ':root { --duration-fast: 0.2s; --easing-default: ease-in-out; }',
    'figma-vars.snapshot.json': { motion: { 'duration/fast': '200ms', 'easing/default': 'cubic-bezier(0.42, 0, 0.58, 1)' } },
  });
  assert.match(r.out, /MATCH\s+2/, r.out);
  assert.equal(r.code, 0, r.out);
});
