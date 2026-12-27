// What moved from one build to the next, with its value before and after (value-history.mjs): the tokens in Figma and in
// the code, each theme, the differences fixed and the requests built.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { tempDir } from './helpers.mjs';
import { figmaTokens, codeTokens, themeTokens, compareTokens, fixedSince, withValueHistory } from '../lib/value-history.mjs';

const vars = (over = {}) => ({ color: { light: { 'text/color': '#111111', 'chip/fill': '#eeeeee', ...over }, dark: { 'text/color': '#ffffff' } }, sizing: { 'space/s': '4px' }, typography: { body: { size: '14px', lh: '20px' } } });

test('each token is read in each mode, a text style by its parts, and the ones told apart are left out', () => {
  assert.deepEqual(figmaTokens(vars(), { skip: (n) => n.startsWith('chip/') }), { 'text/color': { light: '#111111', dark: '#ffffff' }, 'space/s': { '': '4px' }, 'body size': { '': '14px' }, 'body line height': { '': '20px' } });
  assert.deepEqual(codeTokens(['Light', 'Dark'], (m) => ({ '--ink': m === 'Dark' ? '#fff' : '#111', '--text': 'var(--ink)' }))['--text'], { Light: '#111', Dark: '#fff' }, 'a variable that points at another comes to its value');
});

test('a value moved is said with what it was, in the mode it moved in, and one written another way is not', () => {
  const was = { a: { light: '#111111', dark: '#ffffff' }, b: { light: '#222', dark: '#222' }, gone: { light: '#333' }, c: { light: '#ABCDEF' } };
  const is = { a: { light: '#111111', dark: '#eeeeee' }, b: { light: '#444', dark: '#444' }, fresh: { light: '#555' }, c: { light: '#abcdef' } };
  assert.deepEqual(compareTokens(was, is), [
    { name: 'a', change: 'changed', mode: 'dark', from: '#ffffff', to: '#eeeeee' },
    { name: 'b', change: 'changed', from: '#222', to: '#444' },
    { name: 'fresh', change: 'added', to: '#555' },
    { name: 'gone', change: 'removed', from: '#333' },
  ]);
  assert.deepEqual(compareTokens({ a: { light: '#111' } }, { a: { light: '#111', contrast: '#000' } }), [], 'a mode added is no change of every token');
});

test('the first build says nothing, a change is dated by the read that brought it, and a side not read is not forgotten', () => {
  const file = join(tempDir('value-history-'), 'values-history.json');
  const build = (at, read, over, more = {}) => withValueHistory(file, at, { figma: read ? { at: read, tokens: figmaTokens(vars(over)) } : null, ...more });
  assert.deepEqual(build('2026-11-02T10:00:00Z', '2026-11-01T09:00:00Z', {}), []);
  assert.deepEqual(build('2026-11-03T10:00:00Z', '2026-11-01T09:00:00Z', {}), [], 'nothing moved');
  assert.deepEqual(build('2026-11-04T10:00:00Z', null, {}), [], 'no snapshot this time: nothing removed');
  const log = build('2026-11-06T10:00:00Z', '2026-11-05T09:00:00Z', { 'text/color': '#000000' });
  assert.deepEqual(log, [{ at: '2026-11-05T09:00:00Z', source: 'figma', kind: 'tokens', total: 1, items: [{ name: 'text/color', change: 'changed', mode: 'light', from: '#111111', to: '#000000' }] }]);
});

test('a theme made, changed and removed is said by its name, under Themes', () => {
  const file = join(tempDir('value-history-themes-'), 'values-history.json');
  const theme = (key, v, css) => ({ key, name: key.toUpperCase(), css, own: 1, ownOverrides: { 'text/color': { Light: v } } });
  const build = (at, l) => withValueHistory(file, at, { themes: themeTokens(l) });
  build('2026-11-01T10:00:00Z', [theme('coast', '#111'), theme('north', { alias: 'ink/strong' }, true)]);
  const log = build('2026-11-02T10:00:00Z', [theme('coast', '#222'), theme('reef', '#333')]);
  assert.deepEqual(log.map((e) => [e.name, e.source, e.change ?? e.items.map((x) => `${x.from} → ${x.to}`).join()]), [['COAST', 'themes', '#111 → #222'], ['NORTH', 'themes', 'removed'], ['REEF', 'themes', 'added']]);
});

test('a difference gone is fixed only where the same engine looked again with every check it had', () => {
  const d = (what) => ({ component: 'chip', check: 'Sizes', what, plain: 'Plain ' + what });
  const was = { at: '1', engine: 'a', notChecked: [], open: [d('radius 4px, Figma 6px'), d('gap 2px, Figma 4px')] };
  assert.deepEqual(fixedSince(was, { at: '2', engine: 'a', notChecked: [], open: [d('radius 5px, Figma 6px')] }), [{ component: 'chip', plain: 'Plain gap 2px, Figma 4px' }], 'one whose number moved is still open');
  assert.deepEqual(fixedSince(was, { at: '2', engine: 'b', notChecked: [], open: [] }), [], 'another engine reads differently');
  assert.deepEqual(fixedSince(was, { at: '2', engine: 'a', notChecked: ['Sizes'], open: [] }), [], 'the check did not run');
  assert.deepEqual(fixedSince(was, { at: '1', engine: 'a', notChecked: [], open: [] }), [], 'the same audit');
  assert.deepEqual(fixedSince(was, { at: '2', engine: 'a', notChecked: [], open: [], kept: was.open }), [], 'kept is not fixed');
});

test('a request says when it was built, once', () => {
  const file = join(tempDir('value-history-requests-'), 'values-history.json');
  const build = (at, built) => withValueHistory(file, at, { requests: [{ key: 'component|date picker', need: 'A date picker', built }] });
  assert.deepEqual(build('2026-11-01T10:00:00Z', false), []);
  assert.deepEqual(build('2026-11-02T10:00:00Z', true), [{ at: '2026-11-02T10:00:00Z', source: 'requests', kind: 'built', name: 'A date picker' }]);
  assert.equal(build('2026-11-03T10:00:00Z', true).length, 1);
});

test('a theme given another name or another brand, and a brand made or taken out, are each said as what they are', () => {
  const file = join(tempDir('value-history-brands-'), 'values-history.json');
  const theme = (key, v) => ({ key, name: key.toUpperCase(), own: 1, ownOverrides: { 'text/color': { Light: v } } });
  const build = (at, l, brands) => withValueHistory(file, at, { code: { tokens: { 'text/color': { Light: '#000' } } }, themes: themeTokens(l, { tree: { brands: brands.map(([key, ...themes]) => ({ key, name: key.toUpperCase(), from: 'declared', themes: themes.map((k) => ({ key: k })) })) } }), brands: Object.fromEntries(brands.map(([key, ...themes]) => [key, { name: key.toUpperCase(), themes }])) });
  build('2026-11-01T10:00:00Z', [theme('coast', '#111'), theme('north', '#222')], [['sea', 'coast'], ['land', 'north']]);
  const log = build('2026-11-02T10:00:00Z', [theme('shore', '#111'), theme('north', '#222'), theme('reef', '#333')], [['sea', 'north', 'reef', 'shore']]);
  assert.deepEqual(log.map((e) => [e.kind, e.name, e.brand?.name, e.change, e.from ?? null, e.to ?? null]), [
    ['theme', 'NORTH', 'SEA', 'moved', 'LAND', 'SEA'], ['theme', 'REEF', 'SEA', 'added', null, null], ['theme', 'SHORE', 'SEA', 'renamed', 'COAST', null], ['brand', 'LAND', 'LAND', 'removed', null, null]]);
  assert.deepEqual(log[1].items.map((x) => [x.name, x.from, x.to]), [['text/color', '#000', '#333']], 'what it draws a token with, over the system\'s own value');
});

test('a theme made on the page whose file is gone leaves what happened to it', () => {
  const file = join(tempDir('value-history-made-'), 'values-history.json'), build = (at, made) => withValueHistory(file, at, { made });
  build('2026-11-01T10:00:00Z', { ts1: { name: 'Dune', base: '', log: [{ at: '2026-10-30T10:00:00Z', by: 'Quokka', change: 'added' }] } });
  build('2026-11-02T10:00:00Z', null);   // a computer without the folder says nothing is gone
  assert.deepEqual(build('2026-11-03T10:00:00Z', {}).map((e) => [e.at.slice(0, 10), e.name, e.made, e.change, e.by ?? null]), [['2026-10-30', 'Dune', 'ts1', 'added', 'Quokka'], ['2026-11-03', 'Dune', 'ts1', 'removed', null]]);
});
