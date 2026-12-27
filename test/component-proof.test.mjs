// Which components have a test and which are drawn in a story, by the names the tests and stories write.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { componentIn, proofOf } from '../lib/component-proof.mjs';

const at = (names) => names.map((name) => ({ name, home: 'ui' }));

test('a name goes to the longest component it ends with, whatever its writing, and a word inside another is none', () => {
  const to = componentIn(['button', 'icon-button', 'Card', 'link']);
  assert.deepEqual(['ButtonTest', 'acme-icon-button', 'IconButton', 'card.spec', 'CardHeader', 'blinking', 'ButtonGroup'].map(to), ['button', 'icon-button', 'icon-button', 'Card', null, null, null]);
});

test('a test counts by its own name, what it brings in and the parts it draws, never by a word in its text', () => {
  const tests = [
    { file: '/p/ui/button.test.ts', home: 'ui', text: "it('goes', () => { page.getByRole('link') })" },
    { file: '/p/ui/all.test.ts', home: 'ui', text: "import { Card } from './card.js'; html`<acme-link></acme-link>`" },
  ];
  assert.deepEqual(proofOf({ components: at(['button', 'card', 'link', 'menu']), tests }), { components: 4, tested: 3, shown: 0, tests: 2, stories: 0 });
  assert.equal(proofOf({ components: at(['link']), tests: [tests[0]] }).tested, 0);
});

test('a test of another package counts only when it brings the component in', () => {
  const tokens = { file: '/p/tokens/shipped.test.js', home: 'tokens', text: "import { BUTTON_KEYS } from '../contract.js'; it('reads', () => read('acme-button', 'Button'))" };
  assert.deepEqual(proofOf({ components: at(['button']), tests: [tokens] }), { components: 1, tested: 0, shown: 0, tests: 0, stories: 0 });
  const apart = { file: '/p/e2e/keys.test.js', home: 'e2e', text: "import '@acme/ui/button.js'; html`<acme-button></acme-button>`" };
  assert.equal(proofOf({ components: at(['button']), tests: [apart] }).tested, 1);
});

test('stories are matched the same way, by the name each is filed under', () => {
  assert.equal(proofOf({ components: at(['text-field', 'button']), stories: ['Text field', 'Button.stories', 'Introduction'] }).shown, 2);
});
