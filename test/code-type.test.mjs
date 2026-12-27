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
