import { test } from 'node:test';
import assert from 'node:assert/strict';
import { brandsCaptureScript, brandsSnapshot, readBrandsWith, brandList, brandDeclarations, brandCss, brandOf } from '../lib/figma-brands.mjs';

const LIST = { _read: '2026-10-15T00:00:00Z', _file: 'Themes', collections: [
  { name: 'Acme', parent: 'Theme', root: 'Theme', modes: ['Light', 'Dark'], overridden: 2 },
  { name: 'Retail Styling', parent: 'Acme', root: 'Theme', modes: ['Light', 'Dark'], overridden: 1 },
  { name: 'Acme Sizing', parent: 'Breakpoint', root: 'Breakpoint', modes: ['Desktop', 'Phone'], overridden: 1 },
] };
const PARTS = [
  { collection: 'Acme', overrides: { 'primitives/green': { Light: '#00aa66', Dark: '#00ff99' }, 'base/brandHue/color': { Light: { alias: 'primitives/green' }, Dark: { alias: 'primitives/green' } } }, next: null },
  { collection: 'Retail Styling', overrides: { 'primitives/green': { Light: '#cc5500' } }, next: null },
  { collection: 'Acme Sizing', overrides: { 'bannerMain/minHeight': { Desktop: 88 } }, next: null },
];

test('the capture script only reads: it names no setter, and asks for one collection part by part', () => {
  for (const s of [brandsCaptureScript(), brandsCaptureScript({ collection: 'Acme', from: 150 })]) {
    assert.doesNotMatch(s, /\.(setValueForMode|remove|extend|createVariable|setPluginData)\(/);
    assert.match(s, /Read-only/);
  }
  assert.match(brandsCaptureScript({ collection: 'Acme', from: 150 }), /const WANT = "Acme";[\s\S]*FROM = 150/);
});

test('a brand is its collections by their first word, under the brand its colour collection extends', () => {
  assert.equal(brandOf('Retail Styling'), 'Retail');
  assert.equal(brandOf('Acme Sizing'), 'Acme');
  const list = brandList(brandsSnapshot([JSON.stringify(LIST), ...PARTS.map((p) => JSON.stringify(p))]));
  assert.deepEqual(list.map((b) => [b.key, b.parent]), [['acme', null], ['retail', 'acme']]);
  const retail = list.find((b) => b.key === 'retail');
  // Retail inherits Acme's values, its own winning, and Acme's sizes.
  assert.equal(retail.overrides['primitives/green'].Light, '#cc5500');
  assert.equal(retail.overrides['primitives/green'].Dark, '#00ff99');
  assert.equal(retail.overrides['bannerMain/minHeight'].Desktop, 88);
  assert.deepEqual(list[0].family, ['acme', 'retail']);
});

test('a variable that points at an overridden one is written again, all the way up its chain', () => {
  const decl = brandDeclarations({ 'primitives/green': { Light: '#0a6' } }, 'Light', { 'base/accent': ['primitives/green'], 'button/background': ['base/accent', 'primitives/green'], 'other': ['primitives/red'] });
  assert.deepEqual([...decl.keys()].sort(), ['base/accent', 'button/background', 'primitives/green']);
  assert.deepEqual(decl.get('button/background'), { alias: 'base/accent' });
});

test('the CSS puts a brand on the previews only, each mode where it applies, a brand under another writing only what it changes', () => {
  const list = brandList(brandsSnapshot([LIST, ...PARTS]));
  const css = brandCss(list, {
    axes: [{ attr: 'data-theme', baseValue: 'light', modes: [{ name: 'Light', key: 'light', attr: null, value: 'light' }, { name: 'Dark', key: 'dark', attr: 'data-theme', value: 'dark' }] }],
    aliases: { light: {}, dark: {} }, toVar: (n) => '--' + n.replace(/\//g, '-'), scope: '.pg-preview',
  });
  // Acme's block reaches Retail; Retail's writes its own light value only.
  assert.match(css, /:is\(\[data-brand="acme"\], \[data-brand="retail"\]\) :is\(\.pg-preview\):not\(\[data-theme="dark"\], \[data-theme="dark"\] \*\)/);
  assert.match(css, /\[data-brand="retail"\] :is\(\.pg-preview\):not[^{]*\{\n  --primitives-green: #cc5500;\n/);
  assert.doesNotMatch(css.split('[data-brand="retail"] :is')[1] ?? '', /--primitives-green: #00ff99/);
  assert.match(css, /--base-brandHue-color: var\(--primitives-green\)/);
  // Dark where the page or the preview is dark, never in a preview set back to light.
  assert.match(css, /\[data-theme="dark"\] :is\(\.pg-preview\):not\(\[data-theme="light"\]\)/);
  assert.doesNotMatch(css, /:root|body/);
});

test('read through a runner: the list, then each collection in parts, a part cut read in smaller ones', async () => {
  const seen = [];
  const run = async (script) => {
    const want = /const WANT = ("[^"]*"|null)/.exec(script)[1], from = Number(/FROM = (\d+)/.exec(script)[1]), count = Number(/COUNT = (\d+)/.exec(script)[1]);
    seen.push([want, from, count]);
    if (want === 'null') return JSON.stringify(LIST);
    const name = JSON.parse(want);
    if (name === 'Acme' && count > 50) return 'output cut at 20000 characters';
    return JSON.stringify(PARTS.find((p) => p.collection === name));
  };
  const snap = await readBrandsWith(run, { wait: 0 });
  assert.equal(snap.collections.length, 3);
  assert.equal(snap.collections[0].overrides['primitives/green'].Dark, '#00ff99');
  assert.ok(seen.some(([w, , c]) => w === '"Acme"' && c === 50));
});

test('a layer a brand switches off draws nothing: its colours transparent, its offsets and widths 0', async () => {
  const { hiddenLayers } = await import('../lib/figma-brands.mjs');
  const names = ['bannerMain/shadow/display', 'bannerMain/shadow/color', 'bannerMain/shadow/Y', 'bannerMain/shadow/blur', 'bannerMain/radius', 'button/border/default/display', 'button/border/default/color'];
  const baseValue = (v) => ({ 'bannerMain/shadow/display': true, 'button/border/default/display': 'false' })[v] ?? null;
  const off = hiddenLayers({ 'bannerMain/shadow/display': { Dark: false }, 'button/border/default/display': { Dark: false } }, 'Dark', { names, baseValue });
  // Off wherever it is off (the code has no switch for it, so it draws the layer whatever the system says).
  assert.deepEqual(Object.fromEntries(off), { 'bannerMain/shadow/color': 'transparent', 'bannerMain/shadow/Y': 0, 'bannerMain/shadow/blur': 0, 'button/border/default/color': 'transparent' });
  // In another mode: nothing to write.
  assert.equal(hiddenLayers({ 'bannerMain/shadow/display': { Dark: false } }, 'Light', { names, baseValue }).size, 0);
});

test('brands kept as stylesheets give the same snapshot: a file a brand, each block in the mode its selector names', async () => {
  const { brandsFromCss } = await import('../lib/figma-brands.mjs');
  const snap = brandsFromCss([
    { name: 'acme.css', css: ':root { --primitives-green: #0a6; --base-accent: var(--primitives-green); }\n[data-theme="dark"] { --primitives-green: #0f9; }' },
    { name: 'retail.css', css: '/* extends: acme */\n:root { --primitives-green: #c50; }' },
  ], { modes: [{ name: 'Light', cssSelector: 'root' }, { name: 'Dark', cssSelector: 'data:theme=dark' }] });
  const list = brandList(snap);
  assert.deepEqual(list.map((b) => [b.key, b.parent]), [['acme', null], ['retail', 'acme']]);
  assert.deepEqual(list[1].overrides['--primitives-green'], { Light: '#c50', Dark: '#0f9' });
  assert.deepEqual(list[0].overrides['--base-accent'], { Light: { alias: '--primitives-green' } });
});

test('a brand under another follows the links of the one above it, not the system\'s', () => {
  const baseValue = { 'menu/selected': ['base/primary'], 'base/primary': [] };
  // Acme points the selected background at the app's background; Retail changes the primary hue only.
  const acme = { 'menu/selected': { Light: { alias: 'base/pageBackground' } } };
  const retail = { 'base/primary': { Light: '#e05200' } };
  const decl = brandDeclarations(retail, 'Light', baseValue, { names: [] }, { ...acme, ...retail });
  assert.deepEqual([...decl.keys()], ['base/primary']);
  // On its own (the system's links), Retail would repaint the selected background too.
  assert.deepEqual([...brandDeclarations(retail, 'Light', baseValue).keys()].sort(), ['base/primary', 'menu/selected']);
});

test('a colour with an opacity of its own is mixed with transparent at that share; an unread shape is left out', () => {
  const list = brandList(brandsSnapshot([{ collections: [{ name: 'Acme', parent: 'Theme', modes: ['Light'] }] }, { collection: 'Acme', overrides: { 'check/bg': { Light: { alias: 'base/primary', opacity: 16 } }, 'odd': { Light: { color: {}, opacity: 3 } } } }]));
  const css = brandCss(list, { axes: [{ attr: 'data-theme', baseValue: null, modes: [{ name: 'Light', key: 'light', attr: null }] }], toVar: (n) => '--' + n.replace(/\//g, '-') });
  assert.match(css, /--check-bg: color-mix\(in srgb, var\(--base-primary\) 16%, transparent\);/);
  assert.doesNotMatch(css, /\[object Object\]|--odd:/);
});

test('a link written again keeps the opacity the brand above gave it', () => {
  const acme = { 'line/color': { Light: { alias: 'neutral/1000', opacity: 3 } } };
  const retail = { 'neutral/1000': { Light: '#0f0d0a' } };
  const decl = brandDeclarations(retail, 'Light', {}, { names: [] }, { ...acme, ...retail });
  assert.deepEqual(decl.get('line/color'), { alias: 'neutral/1000', opacity: 3 });
});

test('a link with an opacity to a colour that has one already keeps the inner one, as Figma draws it', () => {
  const list = brandList(brandsSnapshot([{ collections: [{ name: 'Acme', parent: 'Theme', modes: ['Light'] }] }, { collection: 'Acme', overrides: { 'stepper/active': { Light: { alias: 'base/primary', opacity: 6 } }, 'row/selected': { Light: { alias: 'stepper/active', opacity: 16 } } } }]));
  const css = brandCss(list, { axes: [{ attr: 'data-theme', baseValue: null, modes: [{ name: 'Light', key: 'light', attr: null }] }], toVar: (n) => '--' + n.replace(/\//g, '-') });
  assert.match(css, /--row-selected: var\(--stepper-active\);/);
  assert.match(css, /--stepper-active: color-mix\(in srgb, var\(--base-primary\) 6%, transparent\);/);
});

test('fontFaces: one file per weight and style, the smallest format the folder has', async () => {
  const { fontFaces } = await import('../lib/figma-brands.mjs');
  const f = (name) => ({ name, data: Buffer.from(name) });
  const faces = fontFaces('Acme Sans', [f('AcmeSans-Bold.otf'), f('AcmeSans-Bold.woff2'), f('AcmeSans-Bold.ttf'), f('AcmeSans-BoldItalic.otf'), f('AcmeSans-Regular.ttf'), f('AcmeSans-Regular.woff'), f('Other-Bold.woff2')]);
  assert.equal(faces.length, 3);
  assert.match(faces[0], /font\/woff2;.*font-weight: 700; font-style: normal/);
  assert.match(faces[1], /font\/otf;.*font-weight: 700; font-style: italic/);
  assert.match(faces[2], /font\/woff;.*font-weight: 400; font-style: normal/);
});

test('fontFaces: a family in one file for each set of letters keeps both, the extended one for its own letters alone', async () => {
  const { fontFaces } = await import('../lib/figma-brands.mjs');
  const f = (name) => ({ name, data: Buffer.from(name) });
  const faces = fontFaces('Acme Sans', [f('acme-sans-normal-variable-latin-ext.woff2'), f('acme-sans-normal-variable-latin.woff2'), f('acme-sans-italic-700-latin.woff2')]);
  assert.equal(faces.length, 3);
  assert.match(faces[0], /font-weight: 100 900;.*unicode-range: U\+0100/);
  assert.match(faces[1], /font-weight: 100 900; font-style: normal; font-display: swap; }$/);
  assert.match(faces[2], /font-weight: 700; font-style: italic; font-display: swap; }$/);
});

// A system that writes its dark mode as a media query (dark-media): its brands are read as it writes them, each mode on
// its own, never the dark values folded into the light ones.
const ACME_THEME = ':root { --neutral-100: #0a0a0a; --neutral-900: #f7f7f7; --surface: var(--neutral-900); --text: var(--neutral-100); --chrome: #ffffff; }\n'
  + '@media (max-width: 480px) { :root { --gap: 4px; } }\n'
  + '@media (prefers-color-scheme: dark) { :root { --neutral-100: #f5f5f5; --neutral-900: #212121; } }';
const ACME_MODES = [{ name: 'Light', cssSelector: 'root' }, { name: 'Dark', cssSelector: 'dark-media' }];
test('a stylesheet read block by block, each with the media query it sits in', async () => {
  const { cssBlocks, modeDeclsOf } = await import('../lib/figma-brands.mjs');
  const blocks = cssBlocks(ACME_THEME);
  assert.deepEqual(blocks.map((b) => [b.media, b.sel]), [[null, ':root'], ['(max-width: 480px)', ':root'], ['(prefers-color-scheme: dark)', ':root']]);
  assert.equal(modeDeclsOf(ACME_THEME, 'Light', ACME_MODES)['--neutral-900'], '#f7f7f7', 'the base mode is the top level alone');
  assert.equal(modeDeclsOf(ACME_THEME, 'Light', ACME_MODES)['--gap'], undefined, 'a media query of no mode is no mode\'s');
  assert.equal(modeDeclsOf(ACME_THEME, 'Dark', ACME_MODES)['--neutral-900'], '#212121', 'dark-media: the base, then the dark query over it');
  assert.equal(modeDeclsOf(ACME_THEME, 'Dark', ACME_MODES)['--surface'], 'var(--neutral-900)');
});
test('a brand stylesheet of a dark-media system: its dark block (as the system writes it, or under data-color) is Dark', async () => {
  const { brandsFromCss } = await import('../lib/figma-brands.mjs');
  for (const dark of ['@media (prefers-color-scheme: dark) { :root { --neutral-100: #eeeff1; } }', '[data-color="dark"] { --neutral-100: #eeeff1; }']) {
    const snap = brandsFromCss([{ name: 'blue.css', css: `:root { --neutral-100: #0a0b0f; --surface: var(--neutral-900); }\n${dark}` }], { modes: ACME_MODES });
    const c = snap.collections[0];
    assert.deepEqual(c.modes, ['Light', 'Dark']);
    assert.deepEqual(c.overrides['--neutral-100'], { Light: '#0a0b0f', Dark: '#eeeff1' }, dark);
    assert.deepEqual(c.overrides['--surface'], { Light: { alias: '--neutral-900' } }, 'an alias kept as one');
  }
});
test('a brand that names the code\'s variables gives each Figma token the value it comes to inside the brand', async () => {
  const { tokensThrough, modeDeclsOf } = await import('../lib/figma-brands.mjs');
  const toVar = (n) => ({ 'surface/color': '--surface', 'text/color': '--text', 'chrome/color': '--chrome', 'gone/color': '--gone' })[n] ?? `--${n}`;
  const overrides = { '--neutral-900': { Light: '#f0f1f5', Dark: '#101217' }, '--neutral-100': { Light: '#0a0b0f' } };
  const via = tokensThrough(overrides, { names: ['surface/color', 'text/color', 'chrome/color', 'gone/color'], toVar, decls: (m) => modeDeclsOf(ACME_THEME, m, ACME_MODES) });
  assert.deepEqual(via['surface/color'], { Light: '#f0f1f5', Dark: '#101217' }, 'through its alias, in each mode');
  assert.deepEqual(via['text/color'], { Light: '#0a0b0f' }, 'only where it differs from the system');
  assert.equal(via['chrome/color'], undefined, 'a token the brand does not reach keeps the system\'s value');
  assert.equal(via['gone/color'], undefined, 'nor one the code has no variable for');
});

test('a brand stylesheet of a system whose dark mode is a class: the class block is that mode, the root block the base', async () => {
  const { brandsFromCss } = await import('../lib/figma-brands.mjs');
  const css = ':root { --hb-text: #222; }\n:root.theme-dark { --hb-text: #eee; }\n:root.theme-dark-ish { --hb-line: #f00; }';
  const snap = brandsFromCss([{ name: 'coast.css', css }], { modes: [{ name: 'Light', cssSelector: 'root' }, { name: 'Dark', cssSelector: 'class:theme-dark' }] });
  assert.deepEqual(snap.collections[0].overrides['--hb-text'], { Light: '#222', Dark: '#eee' });
  assert.equal(snap.collections[0].overrides['--hb-line']?.Dark, undefined, 'a class that only starts the same is not the mode');
});

test('a brand\'s value that is none is found where the brand is read, before anything is made of it', async () => {
  const { brandsFromCss, valueFaults, valueFaultLines } = await import('../lib/figma-brands.mjs');
  const read = (css) => valueFaults(brandsFromCss([{ name: 'reef.css', css: `:root { ${css} }` }], { modes: [{ name: 'Light', cssSelector: 'root' }] }));
  for (const bad of ['#NaNNaNNaN', '#12345', '#zzzzzz', 'undefined', 'NaNpx', '0 NaNpx', 'rgb(NaN, 0, 0)', '[object Object]', 'null']) assert.equal(read(`--x: ${bad};`).length, 1, bad);
  for (const fine of ['#0f766e', '#0f766e80', 'var(--y)', 'var(--y, #fff)', 'oklch(0.7 0.1 200)', 'rgb(from var(--y) r g b / 0.5)', 'rgb(var(--y))', 'color-mix(in srgb, #fff 20%, transparent)', 'red', '8px', '0 1px 2px #0003', '"Acme Sans", serif', 'none', 'calc(1px + 2px)', '1.5', 'transparent', 'inherit']) assert.deepEqual(read(`--x: ${fine};`), [], fine);
  assert.deepEqual(valueFaultLines(read('--x: #12345;')), ['   • reef: --x is #12345 in Light, which is no value']);
  assert.deepEqual(valueFaults(null), []);
});

test('a brand\'s colour whose opacity is a variable is read at that opacity, in its mode', async () => {
  const alias = (id) => ({ type: 'VARIABLE_ALIAS', id }), black = { r: 0, g: 0, b: 0, a: 1 };
  const vars = { op: { name: 'state/opacity', valuesByMode: { L: 50, D: 25 } }, own: { name: 'brand/opacity', valuesByMode: { L: 50, D: 50 } }, ink: { name: 'ink', valuesByMode: { L: black } }, a: { name: 'card/border' }, b: { name: 'card/text' }, e: { name: 'card/fill' } };
  const figma = { root: { name: 'Themes' }, variables: {
    getLocalVariableCollectionsAsync: async () => [{ name: 'Acme', isExtension: true, modes: [{ modeId: 'l', name: 'Light', parentModeId: 'L' }, { modeId: 'd', name: 'Dark', parentModeId: 'D' }], variableOverrides: { own: { d: 10 }, e: { l: { color: alias('ink'), opacity: alias('own') }, d: { color: alias('ink'), opacity: alias('own') } }, a: { l: { color: alias('ink'), opacity: alias('op') }, d: { color: alias('ink'), opacity: alias('op') } }, b: { l: { color: black, opacity: alias('op') }, d: { color: black, opacity: alias('gone') } } } }],
    getVariableByIdAsync: async (id) => vars[id] ?? null,
  } };
  const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor;
  const { overrides } = JSON.parse(await new AsyncFunction('figma', brandsCaptureScript({ collection: 'Acme' }))(figma));
  assert.deepEqual(overrides['card/border'], { Light: { alias: 'ink', opacity: 50 }, Dark: { alias: 'ink', opacity: 25 } });
  assert.deepEqual(overrides['card/fill'], { Light: { alias: 'ink', opacity: 50 }, Dark: { alias: 'ink', opacity: 10 } }, 'the brand\'s own opacity where it sets one');
  assert.deepEqual(overrides['card/text'], { Light: '#00000080', Dark: null }, 'one that cannot be read is no value');
});
