// Every contrast failure as a swap to review before a colour fix runs (contrast-swaps.mjs): its pair named by the
// system's tokens, read in the browser or from Figma, and a proposal that is always a colour the system already has:
// for the same job, at the opacity that keeps its look, another component's own only when nothing else passes,
// marked as borrowed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nearestPassing, fixWords, componentOfToken } from '../lib/contrast-fix.mjs';
import { nameColour, modeOf, swapRows, browserFindings, figmaFindings, paletteFrom, nameRecords } from '../lib/contrast-swaps.mjs';
import { contrastFindings, iconContrastFindings, a11yFindingRecord, accountFor } from '../lib/a11y-check.mjs';
import { designContrastFindings } from '../lib/design-a11y.mjs';

const palette = {
  Light: {
    'text/primary': '#111111', 'text/secondary': '#8a8a8a', 'text/strong': '#333333', 'grey/400': '#9a9a9a', 'grey/700': '#4a4a4a',
    'surface/page': '#ffffff', 'border/strong': '#222222', 'icon/subtle': '#a0a0a0', 'chip/icon/color': '#202020', 'card/background': '#ffffff',
  },
  Dark: {
    'text/primary': '#f5f5f5', 'text/secondary': '#6b6b6b', 'text/strong': '#dddddd', 'grey/400': '#5a5a5a', 'grey/700': '#bbbbbb',
    'surface/page': '#121212', 'border/strong': '#eeeeee', 'icon/subtle': '#555555', 'chip/icon/color': '#e0e0e0', 'card/background': '#121212',
  },
};
const grounds = [{ mode: 'Light', colour: '#ffffff' }, { mode: 'Dark', colour: '#121212' }];
const components = ['Badge', 'Chip', 'Card', 'Text field'];

test("a token made for another component is offered after the system's own, before a raw colour, and marked as borrowed", () => {
  assert.equal(componentOfToken('chip/icon/color', components), 'Chip');
  assert.equal(componentOfToken('text-field-label', components), 'Text field');
  assert.equal(componentOfToken('components/tag/fg', components), 'tag');
  assert.equal(componentOfToken('text/primary', components), null);
  // An icon colour nothing of the system passes for but the chip's own icon colour.
  const only = { Light: { 'icon/subtle': '#a0a0a0', 'chip/icon/color': '#202020', 'surface/page': '#ffffff' }, Dark: { 'icon/subtle': '#555555', 'chip/icon/color': '#e0e0e0', 'surface/page': '#121212' } };
  const fix = nearestPassing({ failing: 'icon/subtle', colours: { Light: '#a0a0a0', Dark: '#555555' }, grounds, threshold: 3, palette: only, kind: 'icon', components, component: 'Badge' });
  assert.equal(fix.token, 'chip/icon/color');
  assert.equal(fix.rank, 'borrowed');
  assert.equal(fix.borrowed, 'Chip');
  assert.match(fixWords(fix, { failing: 'icon/subtle' }), /\. Borrowed from `Chip`, so it changes when `Chip` is restyled$/);
  // With only raw colours of the system beside it (grey/700), the chip's still comes first: a raw colour is last.
  assert.equal(nearestPassing({ failing: 'icon/subtle', colours: { Light: '#a0a0a0', Dark: '#555555' }, grounds, threshold: 3, palette, kind: 'icon', components, component: 'Badge' }).borrowed, 'Chip');
  // A raw colour comes after a borrowed one, and is used, through the token, only when nothing else passes.
  const alpha = { Light: { 'icon/subtle': '#a0a0a0', 'surface/page': '#ffffff', 'black/alpha-40': 'rgba(0, 0, 0, 0.4)' }, Dark: { 'icon/subtle': '#555555', 'surface/page': '#121212', 'black/alpha-40': 'rgba(255, 255, 255, 0.4)' } };
  assert.equal(nearestPassing({ failing: 'icon/subtle', colours: { Light: '#a0a0a0', Dark: '#555555' }, grounds, threshold: 3, palette: { Light: { ...only.Light, ...alpha.Light }, Dark: { ...only.Dark, ...alpha.Dark } }, kind: 'icon', components, component: 'Badge' }).borrowed, 'Chip');
  const raised = nearestPassing({ failing: 'icon/subtle', colours: { Light: '#a0a0a0', Dark: '#555555' }, grounds, threshold: 3, palette: alpha, kind: 'icon', components, component: 'Badge' });
  assert.equal(raised.perMode.Light.token, 'black/alpha-40');
  assert.ok(raised.perMode.Light.opacity > 0.4);
  // The chip's own token is not borrowed for the chip itself.
  assert.equal(nearestPassing({ failing: 'icon/subtle', colours: { Light: '#a0a0a0', Dark: '#555555' }, grounds, threshold: 3, palette, kind: 'icon', components, component: 'Chip' }).borrowed, undefined);
});

test("with none of its role passing, a raw colour of the system is proposed, and another job's token never is", () => {
  const p = { Light: { 'text/secondary': '#999999', 'border/strong': '#111111', 'grey/900': '#1a1a1a', 'surface/page': '#ffffff' } };
  const fix = nearestPassing({ failing: 'text/secondary', colours: { Light: '#999999' }, grounds: [{ mode: 'Light', colour: '#ffffff' }], threshold: 4.5, palette: p });
  // Last, and never swapped to straight while the team's rule is on: the failing token is pointed at it.
  assert.equal(fix.token, undefined);
  assert.equal(fix.perMode.Light.token, 'grey/900');
  assert.equal(fix.perMode.Light.rank, 'primitive');
  const words = fixWords(fix, { failing: 'text/secondary' });
  assert.match(words, /^point `text\/secondary` at `grey\/900` at \d+% \(/);
  assert.doesNotMatch(words, /#[0-9a-f]{3,6}/i, 'never a new value');
  // With no raw colour, a border's token is not a text colour: nothing passes, and it is said.
  delete p.Light['grey/900'];
  assert.equal(nearestPassing({ failing: 'text/secondary', colours: { Light: '#999999' }, grounds: [{ mode: 'Light', colour: '#ffffff' }], threshold: 4.5, palette: p }).gap, true);
});

test('a colour read in the browser is named by the token that holds it in that theme, one named for the job first', () => {
  assert.equal(nameColour('rgb(138, 138, 138)', palette.Light, 'text').token, 'text/secondary');
  // Two tokens hold white: the background is named by a background's name.
  assert.equal(nameColour('rgb(255, 255, 255)', palette.Light, 'ground').token, 'surface/page');
  assert.equal(nameColour('rgb(1, 2, 3)', palette.Light, 'text'), null, 'a value no token holds stays a value');
  assert.equal(modeOf('dark', palette), 'Dark');
  assert.equal(modeOf('high contrast', palette), null);
});

test('the browser keeps the colours of each pair it measured, and its record names them', () => {
  const [f] = contrastFindings([{ desc: 'span.badge__label', text: 'New', color: 'rgb(138, 138, 138)', bgLayers: ['rgb(255, 255, 255)'], fontSize: 14, fontWeight: '400' }], 'Light');
  assert.equal(f.fg, 'rgb(138, 138, 138)');
  assert.equal(f.bg, 'rgb(255, 255, 255)');
  const [i] = iconContrastFindings([{ desc: 'svg', color: 'rgb(160, 160, 160)', bgLayers: ['rgb(255, 255, 255)'] }], 'Light');
  assert.equal(i.fg, 'rgb(160, 160, 160)');
  const rec = a11yFindingRecord('contrast', f);
  assert.equal(rec.fg, 'rgb(138, 138, 138)');
  nameRecords([rec], palette);
  assert.equal(rec.fgToken, 'text/secondary');
  assert.equal(rec.bgToken, 'surface/page');
});

test('findings that share a pair are one swap, with the contrast now and after in every mode and the components it reaches', () => {
  const rec = (component, theme, fg, bg, ratio) => ({ ...a11yFindingRecord('contrast', { theme, desc: 'span', text: 'x', ratio, threshold: 4.5, fg, bg }), component });
  const issues = [
    rec('Badge', 'Light', 'rgb(138, 138, 138)', 'rgb(255, 255, 255)', 3.45),
    rec('Card', 'Light', 'rgb(138, 138, 138)', 'rgb(255, 255, 255)', 3.45),
    rec('Badge', 'Dark', 'rgb(107, 107, 107)', 'rgb(18, 18, 18)', 3.3),
  ];
  nameRecords(issues, palette);
  const rows = swapRows(browserFindings(issues), { palette, components });
  assert.equal(rows.length, 1);
  const [r] = rows;
  assert.deepEqual(r.now, { token: 'text/secondary', value: null });
  assert.deepEqual(r.on, { token: 'surface/page', value: null });
  assert.equal(r.named, true);
  assert.equal(r.wcag, '1.4.3');
  assert.deepEqual(Object.keys(r.contrast), ['Light', 'Dark']);
  assert.ok(r.contrast.Light < 4.5 && r.contrast.Dark < 4.5);
  assert.deepEqual(r.proposed, { token: 'text/primary', rank: 'role', opacity: 0.6 });
  assert.ok(r.after.Light >= 4.5 && r.after.Dark >= 4.5);
  assert.deepEqual(r.reaches, ['Badge', 'Card']);
  assert.equal(r.count, 3);
  assert.equal(r.ticked, true);
  // What each mode draws, so the page shows the pair before and after: the colour now, its background, and the
  // proposed token's own colour at its opacity.
  assert.deepEqual(r.colours.Light, { now: '#8a8a8a', on: '#ffffff', to: 'rgba(17, 17, 17, 0.6)' });
  assert.deepEqual(r.colours.Dark, { now: '#6b6b6b', on: '#121212', to: 'rgba(245, 245, 245, 0.6)' });
});

test('a colour no token holds is kept as its value, and still answered with a token of the job it does', () => {
  const issues = [{ ...a11yFindingRecord('contrast', { theme: 'Light', desc: 'p', text: 'x', ratio: 2.9, threshold: 4.5, fg: 'rgb(150, 150, 150)', bg: 'rgb(255, 255, 255)' }), component: 'Card' }];
  const [r] = swapRows(browserFindings(nameRecords(issues, palette)), { palette, components });
  assert.deepEqual(r.now, { token: null, value: 'rgb(150, 150, 150)' });
  assert.equal(r.on.token, 'surface/page');
  assert.equal(r.named, false);
  assert.equal(r.proposed.rank, 'role');
  assert.match(r.proposed.token, /^text\//);
});

test("an edge or icon is held at 3:1 under WCAG 1.4.11, and a row no colour passes for is said plainly, unticked", () => {
  const p = { Light: { 'border/subtle': '#dddddd', 'border/faint': '#eeeeee', 'surface/page': '#ffffff' } };
  const issues = [{ issue: 'focuscontrast', modes: ['Light'], contrast: 1.3, needs: 3, fg: 'rgb(221, 221, 221)', bg: 'rgb(255, 255, 255)', component: 'Chip' }];
  const [r] = swapRows(browserFindings(nameRecords(issues, p)), { palette: p, components });
  assert.equal(r.kind, 'edge');
  assert.equal(r.wcag, '1.4.11');
  assert.equal(r.now.token, 'border/subtle');
  assert.equal(r.proposed, null);
  assert.equal(r.gap, true);
  assert.equal(r.ticked, false);
  assert.equal(r.choices, undefined, 'nothing to pick or have made');
  assert.deepEqual(r.colours, { Light: { now: '#dddddd', on: '#ffffff' } }, 'drawn as it is now, with no colour after');
  assert.match(r.words, /^no colour the system has passes here in every mode, at any opacity/);
});

test('the Figma colour pairs come as swaps too, named by their variables', () => {
  const vars = { color: palette };
  const found = designContrastFindings(vars, { Badge: { drawnOn: [{ fg: 'text/secondary', on: 'surface/page' }] } }, { derive: false });
  const f = found.find((x) => x.textToken === 'text/secondary');
  assert.equal(f.fgToken, 'text/secondary');
  assert.equal(f.bgToken, 'surface/page');
  assert.equal(f.useRank, 'role');
  const [r] = swapRows(figmaFindings(found), { palette, components });
  assert.equal(r.now.token, 'text/secondary');
  assert.equal(r.proposed.token, 'text/primary');
  assert.deepEqual(r.reaches, ['Badge']);
});

test('a see-through fill is shown as Figma draws it, and its pair is measured there, never on its solid colour', () => {
  // A badge's tint: a bright yellow drawn at 8% over the page, an icon of that same yellow on it.
  const vars = { color: { light: { 'badge/icon': '#cf9e00', 'badge/tint': '#cf9e00', 'text/primary': '#0a0a0a', 'surface/page': '#e8e8e8' } } };
  const structure = { Badge: { fillOpacity: 0.08, drawnOn: [{ fg: 'badge/icon', on: 'badge/tint', icon: true }] } };
  const surfaces = { light: [{ token: 'surface/page', value: '#e8e8e8' }] };
  const found = designContrastFindings(vars, structure, { derive: false, surfaces });
  const f = found.find((x) => x.textToken === 'badge/icon');
  assert.ok(f, 'the icon on the tint fails');
  assert.ok(f.ratio > 1.5, `measured on the tint as drawn, not on the solid yellow (${f.ratio}:1)`);
  const [r] = swapRows(figmaFindings(found), { palette: vars.color, components });
  // What the page draws behind it is the tint over the page, never the solid yellow, and Now is that measure.
  assert.notEqual(r.colours.light.on, '#cf9e00');
  assert.equal(r.contrast.light, f.ratio);
  assert.equal(r.after.light, f.useRatios?.light ?? r.after.light);
});

test("with no Figma variables, the code's own tokens are the palette, in every mode the capture read", () => {
  const code = { tokens: { '--text-muted': { modes: { light: { value: '#8a8a8a' }, dark: { value: '#6b6b6b' } } }, '--space-2': { modes: { light: { value: '8px' } } } } };
  assert.deepEqual(paletteFrom({ code }), { light: { '--text-muted': '#8a8a8a' }, dark: { '--text-muted': '#6b6b6b' } });
  assert.deepEqual(paletteFrom({ vars: { color: palette }, code }), palette);
});

// A dark theme's text read on a white page that the dark theme never shows: a background no token holds, in a mode whose
// surfaces are tokens, is the measurement's fault. It is said apart and no swap is proposed from it.
test('a background the system does not have proposes no swap: it is said apart', async () => {
  const { offGround, offGroundRows } = await import('../lib/contrast-swaps.mjs');
  const onWhite = { kind: 'text', component: 'Card', theme: 'Dark', ratio: 1.1, threshold: 4.5, fg: '#f5f5f5', bg: 'rgb(255, 255, 255)' };
  const onDark = { kind: 'text', component: 'Badge', theme: 'Dark', ratio: 2.1, threshold: 4.5, fg: '#6b6b6b', bg: 'rgb(18, 18, 18)' };
  // White is the light page's colour: in Dark no token holds it.
  assert.equal(offGround(onWhite, palette), true);
  assert.equal(offGround(onDark, palette), false);
  // In Light it is the page: a real finding.
  assert.equal(offGround({ ...onWhite, theme: 'Light' }, palette), false);
  // A mode whose surfaces are not tokens, or a palette not read, cannot tell: left to the swap as before.
  assert.equal(offGround(onWhite, { Dark: { 'text/primary': '#f5f5f5' } }), false);
  assert.equal(offGround(onWhite, {}), false);
  const rows = swapRows([onWhite, onDark], { palette, components });
  assert.deepEqual(rows.map((r) => r.reaches), [['Badge']]);
  const apart = offGroundRows([onWhite, onDark, { ...onWhite, component: 'Chip' }], { palette });
  assert.equal(apart.length, 1);
  assert.deepEqual(apart[0].reaches, ['Card', 'Chip']);
  assert.equal(apart[0].fg, '#f5f5f5');
  assert.match(apart[0].words, /background the system has no token for in Dark/);
  assert.match(apart[0].words, /No swap is proposed/);
});

// A badge's number drawn on the badge's own colour, in a dark theme. Its colour (black) is the value of many tokens, so
// a black text elsewhere, on the dark page, is named by the badge's token: the colour proposed for it is drawn on the badge
// too, and must pass there.
const darkPalette = { Dark: { 'badge/text/color': '#000000', 'badge/background/color': '#d67275', 'surface/page': '#0d0d0d', 'badge/text/muted': '#cccccc', 'text/primary': '#ffffff' } };
const onPage = { kind: 'text', component: null, theme: 'Dark', ratio: 1.08, threshold: 4.5, fg: 'rgb(0, 0, 0)', bg: 'rgb(13, 13, 13)' };

test('a text is measured on the fill it sits on: a black number on a pink badge in a dark page is no finding, and keeps that fill', () => {
  const badge = { desc: 'span.text in .badge', text: '21', color: 'rgb(0, 0, 0)', bgLayers: ['rgba(0, 0, 0, 0)', 'rgb(214, 114, 117)'], fontSize: 10, fontWeight: '700' };
  assert.deepEqual(contrastFindings([badge], 'Dark'), []);
  const [row] = accountFor([badge], [], 'Dark');
  assert.equal(row.verdict, 'passes');
  assert.equal(row.bg, 'rgb(214, 114, 117)', 'the badge\'s own fill, not the page');
  assert.equal(row.fg, 'rgb(0, 0, 0)');
});

test('a colour proposed is checked on every fill that colour is drawn on: none that breaks the badge is offered', () => {
  // Without the fills it is drawn on, a light text colour is proposed: it passes on the page and fails on the badge.
  const [blind] = swapRows([onPage], { palette: darkPalette });
  assert.ok(blind.proposed, 'the old way proposes a colour');
  assert.equal(blind.now.token, 'badge/text/color');
  // With them, nothing of the system passes on both: no proposal is ticked, and the badge's fill is said.
  const fills = [{ what: 'text', theme: 'Dark', fg: 'rgb(0, 0, 0)', bg: 'rgb(214, 114, 117)', verdict: 'passes' }, { what: 'text', theme: 'Dark', fg: 'rgb(0, 0, 0)', bg: 'rgb(13, 13, 13)', verdict: 'fails' }];
  const [row] = swapRows([onPage], { palette: darkPalette, fills });
  assert.equal(row.proposed, null);
  assert.equal(row.ticked, false);
  assert.deepEqual(row.alsoOn, [{ mode: 'Dark', token: 'badge/background/color', value: 'rgb(214, 114, 117)' }]);
});

test('a finding that passes on its own fill is no swap', () => {
  assert.deepEqual(swapRows([{ ...onPage, bg: 'rgb(214, 114, 117)', ratio: 6.5 }], { palette: darkPalette }), []);
});

test('a swap pointed per mode keeps its token and names the colour each mode takes, with the ratio after in each', () => {
  const palette = {
    Light: { 'tag/label': '#555555', 'tag/fill': '#cf9e00', 'ink/100': '#0a0a0a', 'ink/900': '#ffffff' },
    Dark: { 'tag/label': '#f7c522', 'tag/fill': '#f7c522', 'ink/100': '#f5f5f5', 'ink/900': '#1c1c1c' },
  };
  const findings = [
    { theme: 'Light', kind: 'text', fg: '#555555', bg: '#cf9e00', ratio: 3.1, threshold: 4.5, component: 'tag', fgToken: 'tag/label', bgToken: 'tag/fill' },
    { theme: 'Dark', kind: 'text', fg: '#f7c522', bg: '#f7c522', ratio: 1, threshold: 4.5, component: 'tag', fgToken: 'tag/label', bgToken: 'tag/fill' },
  ];
  const [row] = swapRows(findings, { palette, components: ['tag'] });
  assert.equal(row.proposed.perMode.Light.token, 'ink/100');
  assert.equal(row.proposed.perMode.Dark.token, 'ink/900');
  assert.ok(row.after.Light >= 4.5 && row.after.Dark >= 4.5);
  assert.equal(row.ticked, true);
  assert.match(row.words, /^no one colour passes in every mode\. Point `tag\/label`/);
});

test('a colour two tokens hold is said by the one the component\'s own styles use', async () => {
  const { nameRecords } = await import('../lib/contrast-swaps.mjs');
  const palette = { day: { '--chart-label': '#111111', '--color-content-default': '#111111', '--tag-content-ink': '#111111', '--color-background-default': '#111111' } };
  const row = () => ({ issue: 'contrast', theme: 'day', component: 'tag', fg: 'rgb(17, 17, 17)', bg: 'rgb(17, 17, 17)' });
  assert.equal(nameRecords([row()], palette, () => '.tag{color:var(--tag-content-ink)}')[0].fgToken, '--tag-content-ink');
  assert.equal(nameRecords([row()], palette)[0].fgToken, nameRecords([row()], palette, () => '')[0].fgToken);
});
