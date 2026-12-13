// On a phone the Typography table shows only each style's name and its preview; a row opens its values in its panel.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('a phone hides every Typography column after Style and Preview', () => {
  const css = readFileSync(new URL('../templates/control-center/css/08-foundations.css', import.meta.url), 'utf8');
  assert.match(css, /@media \(max-width: 720px\) \{ \.cc-ty-table :is\(th, td\):nth-child\(n\+3\)[^{]*\{ display: none; \} \}/);
});
