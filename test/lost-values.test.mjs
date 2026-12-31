// What a drawn page's stylesheets lack: said, with whether the design has it, and never added (lib/lost-values.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { alsoInFigma, lostLines } from '../lib/lost-values.mjs';

const lost = [{ where: '.bar', property: 'padding', variable: '--bar-pad' }, { where: '.bar', property: 'color', variable: '--bar-ink' }, { where: '.dot', property: 'width', variable: '--dot-size' }];
const vars = { figmaTokens: { tokens: [{ name: 'bar/pad', values: { Desktop: '24px' } }, { name: 'bar/ink', values: { Light: '#111111' } }, { name: 'bar/Pad' }, { name: 'other' }] } };

test('what the design has is found by its exact name', () => {
  assert.deepEqual([...alsoInFigma(lost, vars)], [['--bar-pad', 'bar/pad'], ['--bar-ink', 'bar/ink']]);
  assert.equal(alsoInFigma(lost, null).size, 0);
});

test('the line says it exists in Figma and not in the code, and that nothing was added', () => {
  const [l] = lostLines(lost, alsoInFigma(lost, vars));
  assert.match(l, /2 of them exist in Figma and not in the code\. Nothing was added in their place: ask the system's team for them/);
  assert.doesNotMatch(l, /24px|#111111/, 'no value of the design is offered');
  assert.match(lostLines(lost.slice(0, 1), alsoInFigma(lost, vars))[0], /^1 value .* is in none .* It exists in Figma/);
  assert.doesNotMatch(lostLines(lost)[0], /Figma/);
  assert.deepEqual(lostLines([]), []);
});
