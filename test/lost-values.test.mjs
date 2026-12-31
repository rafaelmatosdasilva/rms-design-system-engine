// What a drawn page's stylesheets lack, filled from the design's own values and said (lib/lost-values.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lostLines, valuesInFigma, widthSwitch } from '../lib/lost-values.mjs';

const lost = [{ where: '.bar', property: 'padding', variable: '--bar-pad' }, { where: '.bar', property: 'color', variable: '--bar-ink' }, { where: '.dot', property: 'width', variable: '--dot-size' }];
const vars = {
  modeVariants: { Size: { modes: [{ name: 'Desktop', snapshotKey: 'desktop', cssSelector: 'root' }, { name: 'Phone', snapshotKey: 'phone', cssSelector: 'data:size=phone' }], vars: { 'viewport/minWidth': { values: { desktop: '1280px', phone: '320px' } } } } },
  figmaTokens: { tokens: [
    { name: 'bar/pad', collection: 'Size', values: { Phone: '8px', Desktop: '24px' } },
    { name: 'bar/ink', collection: 'Theme', values: { Light: '#111111', Dark: '#eeeeee' } },
    { name: 'bar/Pad', collection: 'Size', values: { Phone: '1px', Desktop: '1px' } },
    { name: 'other', collection: 'Size', values: { Phone: '1px', Desktop: '2px' } }] },
};
const modes = [{ name: 'Light', cssSelector: 'root' }, { name: 'Dark', cssSelector: 'class:dark' }];

test('a value the stylesheets lack is taken from the design by its exact name, each mode under its own switch, below what the system declares', () => {
  const { css, values } = valuesInFigma(lost, vars, { modes });
  assert.equal(css, '@layer dse-figma-values{:root{--bar-pad:24px;--bar-ink:#111111}:root[data-size="phone"]{--bar-pad:8px}:root.dark{--bar-ink:#eeeeee}}');
  assert.deepEqual([...values.keys()], ['--bar-pad', '--bar-ink']);
  assert.equal(valuesInFigma(lost, { figmaTokens: { tokens: [] } }).css, '');
  assert.equal(valuesInFigma(lost, null).css, '');
});

test('the line gives the value Figma has, how many it has, and never one nobody has', () => {
  const [l] = lostLines(lost, valuesInFigma(lost, vars, { modes }).values);
  assert.match(l, /--bar-pad: 24px/); assert.match(l, /Figma has 2 of them/); assert.match(l, /--dot-size\)/);
  assert.match(lostLines(lost)[0], /Nothing in the page can give them/);
  assert.match(lostLines(lost.slice(0, 1), valuesInFigma(lost, vars, { modes }).values)[0], /^1 value the system's own styles ask for is in none .*Figma has it/);
  assert.deepEqual(lostLines([]), []);
});

test('a system that switches its values by an attribute has it set from the width, and one that does not is left alone', () => {
  const run = (px) => { const on = {}; new Function('document', 'innerWidth', 'addEventListener', widthSwitch(vars))({ documentElement: { setAttribute: (a, v) => { on[a] = v; }, removeAttribute: (a) => { delete on[a]; } } }, px, () => {}); return on; };
  assert.deepEqual(run(375), { 'data-size': 'phone' });
  assert.deepEqual(run(1280), {});
  assert.deepEqual(run(200), { 'data-size': 'phone' });
  assert.equal(widthSwitch({ modeVariants: { Theme: { modes: [{ name: 'Light' }, { name: 'Dark' }], vars: {} } } }), null);
  assert.equal(widthSwitch(null), null);
});
