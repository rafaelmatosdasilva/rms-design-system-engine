// Every brand through the checks the system's colours get, in every mode (brand-modes.mjs): each brand's colours, a
// component's token following the semantic token a brand changes, contrast measured in each brand × mode, and Figma's
// brands against the brands' stylesheets. Then the awkward library's four brands, in each of its modes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { modeKeys, brandColours, brandVars, offeredBrands, gapsByTheme, brandContrast, brandParity, brandContrastLines, brandParityLines } from '../lib/brand-modes.mjs';
import { tokenContrastFindings } from '../lib/contrast-check.mjs';
import { brandList, brandsFromCss } from '../lib/figma-brands.mjs';
import { resolveNamingSpec, tokenToVar } from '../lib/naming-convention.mjs';
import { tempDir } from './helpers.mjs';
import { awkwardTokens, BRANDS } from './awkward.mjs';
import { ENGINE } from './awkward-run.mjs';

const MODES = [{ name: 'Light', snapshotKey: 'light' }, { name: 'Dark', snapshotKey: 'dark' }];
const VARS = {
  color: {
    light: { 'text/default/color': '#1a1a1a', 'surface/default/color': '#ffffff', 'button/label/color': '#1a1a1a', 'action/color': '#0a6c74' },
    dark: { 'text/default/color': '#f5f5f5', 'surface/default/color': '#121212', 'button/label/color': '#f5f5f5', 'action/color': '#7fd3da' },
  },
  aliases: { light: { 'button/label/color': ['text/default/color'] }, dark: { 'button/label/color': ['text/default/color'] } },
};
// Coast sets the text grey in Light (it fails on white) and points the action at the text in Dark; North extends Coast.
const SNAP = { collections: [
  { name: 'Coast Theme', parent: 'Theme', root: 'Theme', modes: ['Light', 'Dark'], overrides: { 'text/default/color': { Light: '#9a9a9a' }, 'action/color': { Dark: { alias: 'text/default/color' } } } },
  { name: 'North Theme', parent: 'Coast Theme', root: 'Theme', modes: ['Light', 'Dark'], overrides: { 'surface/default/color': { Dark: '#333333' } } },
] };

test('a brand\'s colours in each mode: what it sets, what points at that, and the system\'s own for the rest', () => {
  assert.deepEqual(modeKeys(VARS, MODES), [{ key: 'light', name: 'Light' }, { key: 'dark', name: 'Dark' }]);
  const [coast, north] = brandList(SNAP);
  const c = brandColours(VARS, coast, { modes: MODES });
  assert.equal(c.light['text/default/color'], '#9a9a9a');
  assert.equal(c.light['button/label/color'], '#9a9a9a', 'a component\'s token follows the semantic token the brand changes');
  assert.equal(c.dark['text/default/color'], '#f5f5f5', 'set in Light only: Dark keeps the system\'s');
  assert.equal(c.dark['action/color'], '#f5f5f5', 'a value the brand points at another variable, read in the brand');
  assert.equal(c.light['surface/default/color'], '#ffffff');
  const n = brandColours(VARS, north, { modes: MODES });
  assert.equal(n.light['text/default/color'], '#9a9a9a', 'a brand under another inherits what it sets');
  assert.equal(n.dark['surface/default/color'], '#333333');
});

test('contrast in each brand × mode: a pair that fails only in a brand is said with the brand and the mode, the system\'s own failures once', () => {
  const pairs = [{ text: 'text/default', bg: 'surface/default' }, { text: 'button/label', bg: 'surface/default' }, { text: 'action', bg: 'surface/default' }];
  // The system's own: the action colour on white fails in Light (a failure the system's check says).
  const system = [];
  for (const { key } of modeKeys(VARS, MODES)) for (const f of tokenContrastFindings(pairs, (t) => VARS.color[key][t] ?? VARS.color[key][`${t}/color`]).findings) system.push({ ...f, mode: key });
  assert.deepEqual(system.map((f) => `${f.name}|${f.mode}`), []);
  const list = brandContrast({ pairs, vars: VARS, brands: brandList(SNAP), modes: MODES, findings: system, contrastFindings: tokenContrastFindings });
  const said = list.map((f) => `${f.brand}|${f.mode}|${f.name}`).sort();
  assert.deepEqual(said, ['Coast|Light|button/label on surface/default', 'Coast|Light|text/default on surface/default', 'North|Light|button/label on surface/default', 'North|Light|text/default on surface/default'].sort());
  // A failure the system has too is said once, by the system's check.
  const again = brandContrast({ pairs, vars: VARS, brands: brandList(SNAP), modes: MODES, findings: [{ name: 'text/default on surface/default', mode: 'light' }], contrastFindings: tokenContrastFindings });
  assert.ok(!again.some((f) => f.name === 'text/default on surface/default'));
  const lines = brandContrastLines(list, { brands: 2, modes: 2 });
  assert.match(lines[0], /4 pairs below WCAG AA only in a brand \(Coast, North\)/);
  assert.match(lines[1], /\[Coast · Light\] (text\/default|button\/label) on surface\/default: 2\.\d+:1 \(needs 4\.5:1\)/);
  assert.deepEqual(brandContrastLines([], { brands: 2, modes: 2 }), ['ℹ️  Token contrast in each brand: every pair holds in each of 2 brands, in all 2 modes.']);
  assert.deepEqual(brandContrastLines([], { brands: 0 }), []);
});

test('what the design check finds, theme by theme: said once when every theme has it, else with the themes that do', () => {
  const g = (text, more = {}) => ({ component: 'badge', kind: 'contrast', text, fix: 'use another', ...more });
  const { base, themed } = gapsByTheme([g('a'), g('b')], { coast: [g('a'), g('c')], north: [g('c'), g('b')] });
  assert.deepEqual(base, [g('a', { notIn: ['north'] }), g('b', { notIn: ['coast'] })]);
  assert.deepEqual(themed, [g('c', { themes: ['coast', 'north'] })], 'one finding two themes share is one row');
  assert.deepEqual(gapsByTheme([g('a')], {}), { base: [g('a')], themed: [] }, 'a system with no brand is said as it was');
  assert.deepEqual(gapsByTheme([g('a')], { coast: [] }).base, [g('a', { notIn: ['coast'] })], 'a theme that fixes it all');
  const brands = brandList(SNAP);
  assert.deepEqual(offeredBrands(brands).map((b) => b.name), ['North'], 'a brand another is built on is only its base');
  const v = brandVars({ ...VARS, sizing: { s: 4 } }, brands[0], { modes: MODES });
  assert.equal(v.color.light['text/default/color'], '#9a9a9a');
  assert.deepEqual(v.sizing, { s: 4 }, 'the rest of the snapshot as it was');
});

test('Figma\'s brands against the brands\' stylesheets: a brand the code lacks, a value it does not set, one it sets otherwise', () => {
  const spec = resolveNamingSpec({});
  const toVar = (t) => tokenToVar(t, spec);
  const css = [{ name: 'coast.css', css: `:root { ${toVar('text/default/color')}: #9A9A9A; }\n.dark { ${toVar('action/color')}: #ffffff; }` }];
  const code = brandList(brandsFromCss(css, { modes: [{ name: 'Light', cssSelector: 'root' }, { name: 'Dark', cssSelector: 'class:dark' }] }));
  const diffs = brandParity(brandList(SNAP), code, { toVar });
  const shown = diffs.map((d) => [d.brand, d.kind, d.variable ?? '', d.mode ?? ''].join('|')).sort();
  assert.deepEqual(shown, ['Coast|differs|action/color|Dark', 'North|brand||'].sort(), 'the grey written in capitals is the same colour');
  const lines = brandParityLines(diffs, { brands: 2 });
  assert.match(lines.join('\n'), /Coast · Dark: action\/color is var\(text\/default\/color\) in Figma, #ffffff in the stylesheet/);
  assert.match(lines.join('\n'), /North: in Figma, with no stylesheet in the code/);
  assert.deepEqual(brandParityLines([], { brands: 1 }), ['ℹ️  Brands, Figma against the code: each of 1 brand sets in its stylesheet every value Figma gives it, in every mode.']);
});

test('the awkward library: four brands over the system, each measured in each of its modes', () => {
  const dir = tempDir('aw-brand-modes-');
  cpSync(join(ENGINE, 'test', 'fixtures', 'harbor-ds'), dir, { recursive: true });
  awkwardTokens(dir, { components: 12 });
  const cfg = JSON.parse(readFileSync(join(dir, 'ds-config.json'), 'utf8'));
  const vars = JSON.parse(readFileSync(join(dir, cfg.paths.snapshotVars), 'utf8'));
  const brands = brandList(JSON.parse(readFileSync(join(dirname(join(dir, cfg.paths.snapshotVars)), 'figma-brands.snapshot.json'), 'utf8')));
  assert.deepEqual(brands.map((b) => b.name).sort(), BRANDS.map((b) => b.replace(/ (Theme|Colours|Tokens)$/, '')).sort());
  const modes = cfg.figma.modes;
  for (const b of brands) {
    const colours = brandColours(vars, b, { modes });
    assert.deepEqual(Object.keys(colours), modes.map((m) => m.snapshotKey), 'every mode');
    // Each value the brand sets is the colour of its token in that mode, and each component token that points at it follows.
    for (const [t, byMode] of Object.entries(b.overrides).slice(0, 25)) for (const m of modes) {
      const v = byMode[m.name];
      if (typeof v === 'string') assert.equal(colours[m.snapshotKey][t], v, `${b.name} ${m.name} ${t}`);
      for (const [ct, chain] of Object.entries(vars.aliases[m.snapshotKey])) if (chain[0] === t) assert.equal(colours[m.snapshotKey][ct], colours[m.snapshotKey][t], `${ct} follows ${t}`);
    }
    // A token no brand changes, and nothing it points at changes, keeps the system's colour.
    const untouched = Object.keys(vars.color[modes[0].snapshotKey]).find((t) => !(t in b.overrides) && !(vars.aliases[modes[0].snapshotKey][t] ?? []).some((x) => x in b.overrides));
    assert.equal(colours[modes[0].snapshotKey][untouched], vars.color[modes[0].snapshotKey][untouched]);
  }
  const pairs = [{ text: 'text/default/rest', bg: 'surface/default/rest' }, { text: 'text/strong/rest', bg: 'surface/subtle/rest' }, { text: 'action/inverse/hover', bg: 'surface/inverse/hover' }];
  const list = brandContrast({ pairs, vars, brands, modes, findings: [], contrastFindings: tokenContrastFindings });
  for (const f of list) { assert.ok(brands.some((b) => b.name === f.brand)); assert.ok(modes.some((m) => m.name === f.mode)); assert.ok(f.ratio < f.threshold); }
});
