// A system's text styles read from its CSS variables, when Figma holds none.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { codeType } from '../lib/code-type.mjs';

test('each style is its size with the weight, line height and spacing of the same name, without the library’s prefix', () => {
  const css = `:root { --ac-heading-07-font-size: 3.375rem; --ac-heading-07-font-weight: 300; --ac-heading-07-line-height: 1.19; --ac-body-01-font-size: 14px; --ac-body-01-font-weight: 400; --ac-body-01-letter-spacing: 0.16px }
    body { margin: 0; font-family: 'Acme Sans', sans-serif }`;
  assert.deepEqual(codeType(css), { family: "'Acme Sans', sans-serif", styles: [
    { scale: 'heading 07', size: { var: '--ac-heading-07-font-size', value: '3.375rem' }, weight: { var: '--ac-heading-07-font-weight', value: '300' }, lh: { var: '--ac-heading-07-line-height', value: '1.19' } },
    { scale: 'body 01', size: { var: '--ac-body-01-font-size', value: '14px' }, weight: { var: '--ac-body-01-font-weight', value: '400' }, ls: { var: '--ac-body-01-letter-spacing', value: '0.16px' } },
  ] });
});

test('a component’s own size setting is no text style, and a system that names none has none', () => {
  assert.equal(codeType(':root { --tile-font-size: 14px; --chip-font-size: 12px }'), null);
  assert.equal(codeType('body { font-size: 14px }'), null);
});

test('a text style whose parts point at other tokens is read through to its values, and one that is a component’s is not', () => {
  const css = `:root { --ac-size-40: 2.5rem; --ac-size-64: 4rem; --ac-size-16: 1rem; --ac-face: 'Acme Sans', sans-serif;
    --ac-theme-typography-headline-lg-font-family: var(--ac-face); --ac-theme-typography-headline-lg-font-size: var(--ac-size-64); --ac-theme-typography-headline-lg-line-height: 1.1; --ac-theme-typography-headline-lg-text-transform: uppercase;
    --ac-theme-typography-headline-lg-mobile-font-size: var(--ac-size-40); --ac-theme-typography-headline-lg-mobile-line-height: 1.2;
    --ac-theme-typography-body-font-size: var(--ac-size-16); --ac-theme-typography-body-font-weight: 400;
    --ac-chip-font-size: var(--ac-theme-typography-body-font-size); --ac-chip-line-height: 1;
    --ac-theme-typography-loop-font-size: var(--ac-theme-typography-loop-font-size); --ac-theme-typography-loop-line-height: 1 }
    .dark { --ac-size-16: 2rem }`;
  const r = codeType(css);
  assert.deepEqual(r.styles.map((s) => s.scale), ['headline lg', 'body'], 'the library’s prefix and its group are left out of the name, and the phone’s style is the same style');
  const [h, b] = r.styles;
  assert.deepEqual([h.size, h.family.value, h.textTransform.value, b.size.value], [{ var: '--ac-theme-typography-headline-lg-font-size', value: '4rem' }, "'Acme Sans', sans-serif", 'uppercase', '1rem']);
  assert.deepEqual([h.at.mobile.size, h.at.desktop.size, h.vars.mobile.size, r.widths.map((w) => w.value)], ['2.5rem', '4rem', '--ac-theme-typography-headline-lg-mobile-font-size', ['mobile', 'desktop']]);
});

test('a size that grows with the screen is a text style’s size', () => {
  const r = codeType(':root { --display-font-size: clamp(2rem, 5vw, 4rem); --display-line-height: 1; --body-font-size: 1rem; --body-line-height: 1.5 }');
  assert.deepEqual(r.styles.map((s) => [s.scale, s.size.value]), [['display', 'clamp(2rem, 5vw, 4rem)'], ['body', '1rem']]);
});
