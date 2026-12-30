// What a system's colour modes are, read from what they draw: a light and a dark alone, or a set of
// themes, and which of them are dark.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { colourModeKinds, isDark, modeKindsFromCode } from '../lib/mode-kinds.mjs';
import { modeAxes } from '../lib/control-center-data.mjs';

const of = (names, vars) => colourModeKinds(names.map((n) => (typeof n === 'string' ? { name: n, snapshotKey: n } : n)), vars);
const said = (r) => [r.kind, ...r.modes.map((m) => (m.dark ? 'dark' : 'light'))];

test('a light and a dark are a scheme, whatever they are called, and any other set is themes', () => {
  assert.deepEqual(said(of(['Light', 'Dark'])), ['scheme', 'light', 'dark']);
  const paper = { color: { Paper: { 'app-background': '#ffffff' }, Ink: { 'app-background': '#101010' } } };
  assert.deepEqual(said(of(['Paper', 'Ink'], paper)), ['scheme', 'light', 'dark'], 'told by the page background');
  assert.deepEqual(said(of(['Paper', 'Sand'], { color: { Paper: { background: '#fff' }, Sand: { background: '#f3ead8' } } })), ['themes', 'light', 'light'], 'two light ones are two themes');
  assert.deepEqual(said(of(['Paper', 'Sand', 'Slate', 'Ink'], { color: { Paper: { 'Background/background': '#fff' }, Sand: { 'Background/background': '#eee' }, Slate: { 'Background/background': '#262626', 'Background/reverse-inverse': '#fff' }, Ink: { 'Background/background': '#161616' } } })),
    ['themes', 'light', 'light', 'dark', 'dark']);
});

test('themes in light and in dark are a set, each read as what it is, and a name the engine cannot read is said in ds-config.json', () => {
  assert.deepEqual(said(of(['Acme Light', 'Acme Dark', 'Retail Light', 'Retail Dark'])), ['themes', 'light', 'dark', 'light', 'dark']);
  assert.deepEqual(said(of(['Light', 'Dark', 'High contrast'])), ['themes', 'light', 'dark', 'light']);
  assert.deepEqual(said(of([{ name: 'A1', scheme: 'light' }, { name: 'A2', scheme: 'dark' }, { name: 'R1', scheme: 'light' }])), ['themes', 'light', 'dark', 'light']);
  assert.equal(isDark({ name: 'Dark', scheme: 'light' }), false, 'what the team says wins');
  assert.equal(isDark({ name: 'Highlight' }), null, 'a word inside another says nothing');
});

test('the page\'s axis says its kind, and each value whether it is dark', () => {
  const cfg = { figma: { modes: ['Paper', 'Sand', 'Ink'].map((name) => ({ name, snapshotKey: name.toLowerCase(), cssSelector: `class:t-${name.toLowerCase()}` })) } };
  const [ax] = modeAxes(cfg, { color: { paper: { background: '#fff' }, sand: { background: '#eee' }, ink: { background: '#111' } } }, '');
  assert.equal(ax.kind, 'themes');
  assert.deepEqual(ax.values.map((v) => [v.label, v.key, v.dark]), [['Paper', 'paper', false], ['Sand', 'sand', false], ['Ink', 'ink', true]]);
  assert.equal(modeAxes(cfg, { _collections: { color: 'Theme' } }, '')[0].label, 'Theme', 'named as the team names its collection');
  const [named] = modeAxes(cfg, { _collections: { color: 'Theme', colorModes: ['Paper', 'Mode 1', 'Ink Theme'] } }, '');
  assert.deepEqual(named.values.map((v) => v.label), ['Paper', 'Sand', 'Ink'], 'no mode of that name in Figma: the name the setup has');
  const long = { figma: { modes: [['Paper', 'paper-theme'], ['Ink', 'ink-theme']].map(([name, snapshotKey]) => ({ name, snapshotKey, cssSelector: `class:t-${name}` })) } };
  assert.deepEqual(modeAxes(long, { _collections: { colorModes: ['Paper Theme', 'Ink Theme'] } }, '')[0].values.map((v) => v.label), ['Paper Theme', 'Ink Theme'], 'one name for a mode everywhere: the one the team gives it in Figma');
  assert.equal(modeAxes({}, {}, '')[0].kind, 'scheme', 'a project that names none has light and dark');
});

test('a system read from its code alone: a dark theme is known by the page background its variables give it', () => {
  const names = ['Paper', 'Ink', 'Reef'], modes = names.map((name) => ({ name, snapshotKey: name.toLowerCase(), cssSelector: `class:t-${name.toLowerCase()}` }));
  const row = (v, values) => ({ var: v, figma: v, modes: names, values });
  const vars = [row('--acme-button-color-background-default', ['#111', '#fff', '#fff']), row('--acme-theme-color-background-default', ['#ffffff', '#110000', '#0a0a3a']), row('--acme-theme-color-background-default-hover', ['#000', '#fff', '#fff'])];
  const [ax] = modeAxes({ figma: { modes } }, {}, '');
  assert.deepEqual(ax.values.map((v) => v.dark), [false, false, false], 'no name says so');
  assert.deepEqual(modeKindsFromCode(ax, modes, vars).values.map((v) => v.dark), [false, true, true]);
  assert.equal(ax.kind, 'themes');
  const two = modes.slice(0, 2), [pair] = modeAxes({ figma: { modes: two } }, {}, '');
  assert.equal(modeKindsFromCode(pair, two, vars).kind, 'scheme', 'one light and one dark are a pair');
  assert.deepEqual(modeKindsFromCode(modeAxes({ figma: { modes } }, {}, '')[0], modes, []).values.map((v) => v.dark), [false, false, false], 'nothing to read says nothing');
  assert.equal(modeKindsFromCode(undefined, modes, vars), undefined);
});
