// What a system's colour modes are, read from what they draw: a light and a dark alone, a set of themes, or themes each
// in light and in dark. And how the page offers them: a sun and moon button, or its one Theme menu on the pages a theme changes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { colourModeKinds, isDark } from '../lib/mode-kinds.mjs';
import { modeAxes } from '../lib/control-center-data.mjs';

const of = (names, vars) => colourModeKinds(names.map((n) => (typeof n === 'string' ? { name: n, snapshotKey: n } : n)), vars);
const said = (r) => [r.kind, ...r.modes.map((m) => `${m.family ?? '-'} ${m.dark ? 'dark' : 'light'}`)];

test('a light and a dark are a scheme, whatever they are called, and any other set is themes', () => {
  assert.deepEqual(said(of(['Light', 'Dark'])), ['scheme', '- light', '- dark']);
  const paper = { color: { Paper: { 'app-background': '#ffffff' }, Ink: { 'app-background': '#101010' } } };
  assert.deepEqual(said(of(['Paper', 'Ink'], paper)), ['scheme', '- light', '- dark'], 'told by the page background');
  assert.deepEqual(said(of(['Paper', 'Sand'], { color: { Paper: { background: '#fff' }, Sand: { background: '#f3ead8' } } })), ['themes', '- light', '- light'], 'two light ones are two themes');
  assert.deepEqual(said(of(['Paper', 'Sand', 'Slate', 'Ink'], { color: { Paper: { 'Background/background': '#fff' }, Sand: { 'Background/background': '#eee' }, Slate: { 'Background/background': '#262626', 'Background/reverse-inverse': '#fff' }, Ink: { 'Background/background': '#161616' } } })),
    ['themes', '- light', '- light', '- dark', '- dark']);
});

test('themes each in light and dark are read apart, and a name the engine cannot read is said in ds-config.json', () => {
  assert.deepEqual(said(of(['Acme Light', 'Acme Dark', 'Retail Light', 'Retail Dark'])), ['themes', 'Acme light', 'Acme dark', 'Retail light', 'Retail dark']);
  assert.deepEqual(said(of(['Light', 'Dark', 'High contrast'])), ['themes', 'Standard light', 'Standard dark', 'High contrast light']);
  assert.deepEqual(said(of([{ name: 'A1', theme: 'Acme', scheme: 'light' }, { name: 'A2', theme: 'Acme', scheme: 'dark' }, { name: 'R1', theme: 'Retail', scheme: 'light' }])), ['themes', 'Acme light', 'Acme dark', 'Retail light']);
  assert.equal(isDark({ name: 'Dark', scheme: 'light' }), false, 'what the team says wins');
  assert.equal(isDark({ name: 'Highlight' }), null, 'a word inside another says nothing');
});

test('the page\'s axis says its kind, and each value whether it is dark and whose it is', () => {
  const cfg = { figma: { modes: ['Paper', 'Sand', 'Ink'].map((name) => ({ name, snapshotKey: name.toLowerCase(), cssSelector: `class:t-${name.toLowerCase()}` })) } };
  const [ax] = modeAxes(cfg, { color: { paper: { background: '#fff' }, sand: { background: '#eee' }, ink: { background: '#111' } } }, '');
  assert.equal(ax.kind, 'themes');
  assert.deepEqual(ax.values.map((v) => [v.label, v.key, v.dark, v.family]), [['Paper', 'paper', false, undefined], ['Sand', 'sand', false, undefined], ['Ink', 'ink', true, undefined]]);
  assert.equal(modeAxes({}, {}, '')[0].kind, 'scheme', 'a project that names none has light and dark');
});
