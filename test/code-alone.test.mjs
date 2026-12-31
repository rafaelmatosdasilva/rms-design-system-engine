// A prototype in code is made of what the codebase has: Figma is not read unless a screen of it is given (lib/code-alone.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { codeAlone, givenScreen, withoutFigma } from '../lib/code-alone.mjs';

test('a screen is given by its link, in the request or on the page', () => {
  assert.equal(givenScreen('Build this: https://www.figma.com/design/AbC123/Shop?node-id=1-2'), true);
  assert.equal(givenScreen('A booking page, as in our Figma'), false);
  assert.equal(givenScreen(null), false);
});

test('guidance keeps what it says of the code and loses what it says of Figma', () => {
  assert.equal(withoutFigma('An icon-only button. In Figma it closes the overlay; in code it does more. Use it once.'), 'An icon-only button. Use it once.');
  assert.equal(withoutFigma('`DataTable` (`tables/General.vue`, Figma `table`) lays records out in rows.'), '`DataTable` (`tables/General.vue`) lays records out in rows.');
  assert.equal(withoutFigma('Mark an active filter with `selected`.'), 'Mark an active filter with `selected`.');
  assert.equal(withoutFigma('Only shown in Figma.'), '');
});

test('the system a page is held to has no box the design drew and no rule about Figma, and the one given is untouched', () => {
  const page = { components: { button: { name: 'button', box: { width: 90 }, codeBox: { width: { code: 80 } } }, chip: { name: 'chip' } },
    context: { components: { button: { purpose: 'Starts an action.', notes: ['Hidden in Figma.', 'One per page.'] } }, rules: [{ title: 'Colours · Figma', text: 'Figma shows a border.' }, { title: 'Words', text: 'Verb first.' }] } };
  const alone = codeAlone(page);
  assert.equal(alone.components.button.box, null);
  assert.deepEqual(alone.components.button.codeBox, page.components.button.codeBox);
  assert.deepEqual(alone.context.components.button, { purpose: 'Starts an action.', notes: ['One per page.'] });
  assert.deepEqual(alone.context.rules, [{ title: 'Words', text: 'Verb first.' }]);
  assert.deepEqual(page.components.button.box, { width: 90 });
  assert.equal(page.context.rules.length, 2);
  assert.equal(codeAlone(null), null);
});
