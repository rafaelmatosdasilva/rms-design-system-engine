// Activity's Info names every source Activity lists, from the one list both read: a source added there without a line here fails.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { templateText } from '../lib/control-center-template.mjs';

const tpl = templateText();
const list = (name) => new Function('LOG_CODE', 'NAV_MARK', 'return ' + new RegExp(`var ${name} = (\\{[^]*?\\n?\\s*\\});`).exec(tpl)[1])('the code mark', { themes: 'the menu\'s mark' });

test('every source of Activity is in its Info, with what it brings and its own tag', () => {
  const sources = list('LOG_SOURCE'), brings = list('LOG_BRINGS'), marks = list('LOG_MARKS');
  assert.ok(Object.keys(sources).length >= 7, Object.keys(sources).join(', '));
  assert.deepEqual(Object.keys(brings).sort(), Object.keys(sources).sort(), 'a source with no line in the Info, or a line for a source that is gone');
  assert.deepEqual(Object.keys(marks).sort(), Object.keys(sources).sort());
  for (const [k, said] of Object.entries(brings)) assert.ok(said && !/;/.test(said), k);
});

test('the Info and Ask read that list, never a copy of it', () => {
  assert.match(tpl, /logSources: Object\.keys\(LOG_SOURCE\)\.map/);
  assert.match(tpl, /part\('What it lists', '<ul class="cc-about-list">' \+ window\.CC\.logSources\.map/);
  assert.match(tpl, /p\.id === 'history' && window\.CC\.logSources \? window\.CC\.logSources\.map/);
});

test('a part of Documentation says which it is, and a link to a source it took in opens on it', () => {
  const said = new Function(/var LOG_PART = [^\n]*\n\s*function logAct\([^\n]*/.exec(tpl)[0] + '\nreturn { logAct, LOG_WAS };')();
  assert.deepEqual([{ part: 'contract', act: 'Updated' }, { part: 'intent', act: 'Created' }, { part: 'page', act: 'Updated' }, { part: '', act: 'Released v2.0.0' }].map(said.logAct), ['Contract updated', 'Intent layer created', 'Page updated', 'Released v2.0.0']);
  const sources = list('LOG_SOURCE');
  for (const [was, now] of Object.entries(said.LOG_WAS)) { assert.equal(sources[was], undefined, was); assert.ok(sources[now], now); }
  assert.deepEqual(Object.keys(said.LOG_WAS), ['intent', 'contracts']);
});

test('each source has the colour chosen for it, and no other shares it', () => {
  const colour = (k) => new RegExp(`\\.tl-pt--${k} \\{ --cc-tl-k: ([^;]+);`).exec(tpl)?.[1];
  const own = ['figma', 'code', 'docs', 'requests', 'decisions', 'products'].map(colour);
  assert.ok(own.every(Boolean), own.join(', ')); assert.equal(new Set(own).size, own.length);
  assert.match(tpl, /\.tl-pt, \.tl-src \{ --cc-tl-k: var\(--cc-status-grey\); \}/); assert.equal(colour('themes'), undefined, 'Themes keeps the grey every other starts from');
});

test('what an audit finds is no source of Activity', () => {
  assert.ok(!('audit' in list('LOG_SOURCE')));
});
