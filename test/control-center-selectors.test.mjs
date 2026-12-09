// The control center builds selectors from the system's own class names: a name with a bracket, a space or a date in it
// (an invented "card (2026)") must never become an invalid selector that stops the page's accessibility pass.
import { test } from 'node:test';
import { templateText } from '../lib/control-center-template.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = templateText();
const src = /function clsSel\(cls\) \{[^\n]*\}/.exec(html)[0];
const clsSel = new Function('window', `${src}; return clsSel;`)({});

test('a class with a bracket, a space or a date is escaped, one class at a time', () => {
  assert.equal(clsSel('chip'), '.chip');
  assert.equal(clsSel('card (2026)'), '.card.\\(2026\\)');
  assert.equal(clsSel('tile-one  tile--big'), '.tile-one.tile--big');
  assert.equal(clsSel(''), '');
});

test('a class the playground adds is only ever a valid class token, so one odd Figma name never stops the page', () => {
  const tsrc = /function clsTokens\(cls\) \{[^\n]*\}/.exec(html)[0];
  const clsTokens = new Function(`${tsrc}; return clsTokens;`)();
  assert.deepEqual(clsTokens('🟡 cardTile (deprecated, to be removed in 2030)'), [], 'a name that is no list of classes adds none');
  assert.deepEqual(clsTokens('chip chip--big'), ['chip', 'chip--big']);
  assert.deepEqual(clsTokens(''), []);
  assert.doesNotMatch(html, /classList\.add\(clsName\(c\)\)/, 'never the name added unchecked');
});
