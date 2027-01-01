// The same tokens in the shape a team's own pipeline reads. One dictionary, several views of it: what is tested here
// is that nothing is invented on the way, and that what cannot cross is said rather than dropped quietly. Every name
// below is invented.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exportFindings, exportFaults } from '../lib/export-check.mjs';
import { exportFiles, styleDictionary, tokensStudio, studioType, leaves, withOtherModes, exportLines, fromVariables, wordpressTheme, wordpressFiles, mergeTheme, screenModes, resolveValue, modesOf, NS, cssVariables, scssVariables, stylesheetModel, sheetNotes, cssName, modeSelector, sourceOf, sourceLine, sourceOfTokens } from '../lib/token-exports.mjs';

const DICT = {
  $description: 'Design-system tokens (W3C DTCG). Auto-generated — do not edit by hand.',
  color: { brand: { primary: { $type: 'color', $value: '#2b5cff', $description: 'The brand blue.', $extensions: { [NS]: { modes: { light: '#2b5cff', dark: '#88a9ff' }, figmaId: 'VariableID:1:2' } } },
    muted: { $type: 'color', $value: '#6b7280', $deprecated: 'Use color.brand.primary instead.' } } },
  spacing: { s: { $type: 'dimension', $value: '8px' } },
  radius: { m: { $type: 'dimension', $value: '6px' } },
  sizing: { icon: { $type: 'dimension', $value: '16px' } },
  typography: { body: { $type: 'typography', $value: { fontFamily: 'Inter', fontSize: '14px' } } },
};

test('every token is found once, and what the format owns is not one', () => {
  const found = [...leaves(DICT)].map((l) => l.path.join('.'));
  assert.deepEqual(found, ['color.brand.primary', 'color.brand.muted', 'spacing.s', 'radius.m', 'sizing.icon', 'typography.body']);
  assert.ok(!found.some((p) => p.startsWith('$')), '$description is the dictionary\'s own, never a token');
  assert.deepEqual([...leaves({})], []);
});

test('Style Dictionary: the same tree, in the words it has always used', () => {
  const sd = styleDictionary(DICT);
  assert.deepEqual(sd.color.brand.primary, { value: '#2b5cff', type: 'color', comment: 'The brand blue.' });
  assert.deepEqual(sd.spacing.s, { value: '8px', type: 'dimension' });
  assert.deepEqual(sd.color.brand.muted.deprecated, 'Use color.brand.primary instead.', 'why it went, as the dictionary says it');
  assert.equal(sd.$description, undefined, 'the dictionary\'s own description is not a token');
  assert.deepEqual(sd.typography.body.value, { fontFamily: 'Inter', fontSize: '14px' }, 'a composite crosses whole');
});

// A pipeline given `sizing` for a radius builds the wrong thing, and nothing says so: the group a dimension sits in
// is what tells them apart, and Tokens Studio has a type for each.
test('Tokens Studio: a dimension is typed by the group it sits in, never all as one', () => {
  const ts = tokensStudio(DICT);
  assert.deepEqual(ts.global.spacing.s, { value: '8px', type: 'spacing' });
  assert.deepEqual(ts.global.radius.m, { value: '6px', type: 'borderRadius' });
  assert.deepEqual(ts.global.sizing.icon, { value: '16px', type: 'sizing' });
  assert.equal(ts.global.color.brand.primary.type, 'color');
  assert.equal(ts.global.typography.body.type, 'typography');
  assert.deepEqual(ts.$metadata.tokenSetOrder[0], 'global', 'a set has a name, or the format reads it as having lost one');
  assert.equal(tokensStudio(DICT, { set: 'acme' }).acme.spacing.s.value, '8px');
});

test('a type the engine does not emit keeps its own word rather than a guess at theirs', () => {
  assert.equal(studioType('color'), 'color');
  assert.equal(studioType('dimension', 'spacing.s'), 'spacing');
  assert.equal(studioType('dimension', 'anything.else'), 'sizing', 'a dimension with no group that says otherwise');
  assert.equal(studioType('duration', 'motion.fast'), 'duration', 'one this does not map stays as it is');
  assert.equal(studioType(undefined, 'x'), null);
});

// Neither format has a place for a second mode. Dropping them quietly would hand a team a dark theme that is light.
test('what cannot cross is counted and said, never dropped in silence', () => {
  assert.equal(withOtherModes(DICT), 1);
  assert.equal(withOtherModes({ a: { $type: 'color', $value: '#000', $extensions: { [NS]: { modes: {} } } } }), 0, 'an empty one carries nothing');
  // What the engine keeps beside a token (its Figma id, the surfaces it reads on) is no mode: once it was counted as one.
  assert.equal(withOtherModes({ a: { $type: 'color', $value: '#000', $extensions: { [NS]: { figmaId: 'VariableID:9:9', readableOn: ['surface'] } } } }), 0);

  const said = exportLines({ styleDictionaryFile: 'out/style-dictionary.tokens.json', tokensStudioFile: 'out/tokens-studio.json', count: 6, modes: 1 }).join('\n');
  assert.match(said, /6 tokens for Style Dictionary → out\/style-dictionary\.tokens\.json/);
  assert.match(said, /6 tokens for Tokens Studio → out\/tokens-studio\.json, every mode a set of its own/);
  assert.match(said, /1 of them have a value in another mode, which Style Dictionary's file does not carry/);
  assert.doesNotMatch(exportLines({ tokensStudioFile: 't.json', count: 6, modes: 1 }).join('\n'), /does not carry/, 'Tokens Studio carries them');
  assert.deepEqual(exportLines({}), [], 'asked for neither, it says nothing');
});

// Tokens Studio keeps Figma's modes as sets and themes: a collection's first mode in its own set, another mode's set
// holding only what differs in it, and a theme per mode choosing them, grouped by the collection.
test('Tokens Studio: every mode crosses, as a set over the collection\'s own and a theme that chooses it', () => {
  const ts = tokensStudio(DICT);
  assert.deepEqual(ts.global.color.brand.primary, { value: '#2b5cff', type: 'color', description: 'The brand blue.' });
  assert.deepEqual(ts['global/dark'], { color: { brand: { primary: { value: '#88a9ff', type: 'color', description: 'The brand blue.' } } } }, 'only what differs in the other mode');
  assert.deepEqual(ts.$metadata.tokenSetOrder, ['global', 'global/dark']);
  assert.deepEqual(ts.$themes, [
    { id: 'global-light', name: 'light', group: 'global', selectedTokenSets: { global: 'enabled' } },
    { id: 'global-dark', name: 'dark', group: 'global', selectedTokenSets: { global: 'enabled', 'global/dark': 'enabled' } },
  ]);
  const plain = tokensStudio({ spacing: { s: { $type: 'dimension', $value: { value: 8, unit: 'px' } } } });
  assert.equal(plain.$themes, undefined, 'no modes, no themes');
  assert.deepEqual(plain.global.spacing.s, { value: '8px', type: 'spacing' });
});

// The control center's list of Figma's variables, as control-center-data.mjs allVariables gives it.
const VARS = [
  { figma: 'blue/500', var: '--blue-500', type: 'colour', collection: 'Primitives', modes: ['Value'], values: ['#2b5cff'] },
  { figma: 'blue/200', var: '--blue-200', type: 'colour', collection: 'Primitives', modes: ['Value'], values: ['#88a9ff'] },
  { figma: 'brand/fill', var: '--brand-fill', type: 'colour', collection: 'Theme', modes: ['Light', 'Dark'], values: ['#2b5cff', '#88a9ff'], aliases: ['blue/500', 'blue/200'], description: 'The brand fill.' },
  { figma: 'surface/base', var: null, type: 'colour', collection: 'Theme', modes: ['Light', 'Dark'], values: ['#ffffff', '#ffffff'] },
  { figma: 'spacing/gap/s', var: '--spacing-gap-s', type: 'spacing', collection: 'Size', modes: ['Value'], values: ['4px'] },
  { figma: 'corner/radius/m', var: '--corner-radius-m', type: 'radius', collection: 'Size', modes: ['Value'], values: ['8px'] },
  { figma: 'type/body/size', var: '--type-body-size', type: 'typography', collection: 'Size', modes: ['Phone', 'Desktop'], values: ['14px', '16px'] },
  { figma: 'type/body/weight', var: null, type: 'typography', collection: 'Size', modes: ['Value'], values: ['600'] },
  { figma: 'type/family/sans', var: null, type: 'typography', collection: 'Size', modes: ['Value'], values: ['Acme Sans'] },
  { figma: 'motion/fast/duration', var: null, type: 'motion', collection: 'Motion', modes: ['Value'], values: ['200ms'] },
  { figma: 'motion/fast/easing', var: null, type: 'motion', collection: 'Motion', modes: ['Value'], values: ['cubic-bezier(0.4, 0, 0.2, 1)'] },
  { figma: 'card/shadow/display', var: null, type: 'boolean', collection: 'Theme', modes: ['Light', 'Dark'], values: ['true', 'false'] },
  { figma: 'layer/modal', var: null, type: 'number', collection: 'Size', modes: ['Value'], values: ['40'] },
  { figma: 'blue', var: null, type: 'colour', collection: 'Other', modes: ['Value'], values: ['#0000ff'] },
];

test('the dictionary from Figma\'s variables: DTCG\'s official shapes, an alias as its reference, every mode kept', () => {
  const { tokens, dropped } = fromVariables(VARS, { name: 'Acme DS' });
  assert.match(tokens.$description, /Acme DS tokens \(W3C DTCG 2025\.10\)/);
  assert.deepEqual(tokens.blue['500'].$value, { colorSpace: 'srgb', components: [0.1686, 0.3608, 1], hex: '#2b5cff' });
  const fill = tokens.brand.fill;
  assert.equal(fill.$type, 'color');
  assert.equal(fill.$value, '{blue.500}', 'an alias is the token it points at, as DTCG writes a reference');
  assert.equal(fill.$description, 'The brand fill.');
  assert.deepEqual(fill.$extensions[NS], { collection: 'Theme', styles: 'colour', code: '--brand-fill', modes: { Light: '{blue.500}', Dark: '{blue.200}' } });
  assert.equal(modesOf(tokens.surface.base), null, 'the same value in every mode is one value');
  assert.deepEqual(tokens.spacing.gap.s.$value, { value: 4, unit: 'px' });
  assert.equal(tokens.spacing.gap.s.$type, 'dimension');
  assert.deepEqual(tokens.type.body.size.$extensions[NS].modes, { Phone: { value: 14, unit: 'px' }, Desktop: { value: 16, unit: 'px' } });
  assert.deepEqual([tokens.type.body.weight.$type, tokens.type.body.weight.$value], ['fontWeight', 600]);
  assert.deepEqual([tokens.type.family.sans.$type, tokens.type.family.sans.$value], ['fontFamily', 'Acme Sans']);
  assert.deepEqual([tokens.motion.fast.duration.$type, tokens.motion.fast.duration.$value], ['duration', { value: 200, unit: 'ms' }]);
  assert.deepEqual([tokens.motion.fast.easing.$type, tokens.motion.fast.easing.$value], ['cubicBezier', [0.4, 0, 0.2, 1]]);
  assert.equal(tokens.card.shadow.display.$type, undefined, 'DTCG has no type for a yes or no: none is guessed');
  assert.deepEqual(tokens.card.shadow.display.$extensions[NS].modes, { Light: true, Dark: false });
  assert.deepEqual([tokens.layer.modal.$type, tokens.layer.modal.$value], ['number', 40]);
  assert.deepEqual(dropped, ['blue'], 'a token where a group already is cannot be written, and is named');
  assert.equal(resolveValue(tokens, fill.$value), tokens.blue['500'].$value);
  assert.equal(resolveValue(tokens, '{blue.200}'), tokens.blue['200'].$value);
});

test('Tokens Studio from Figma\'s variables: a set per collection, a theme per mode', () => {
  const ts = tokensStudio(fromVariables(VARS).tokens);
  assert.deepEqual(ts.$metadata.tokenSetOrder, ['Primitives', 'Theme', 'Theme/Dark', 'Size', 'Size/Desktop', 'Motion']);
  assert.deepEqual(ts.Theme.brand.fill, { value: '{blue.500}', type: 'color', description: 'The brand fill.' }, 'Tokens Studio reads the reference itself');
  assert.equal(ts['Theme/Dark'].brand.fill.value, '{blue.200}');
  assert.equal(ts['Theme/Dark'].surface, undefined, 'what is the same in both modes is not repeated');
  assert.deepEqual(ts.$themes.map((t) => `${t.group}:${t.name}`), ['Theme:Light', 'Theme:Dark', 'Size:Phone', 'Size:Desktop']);
  assert.deepEqual(ts.Size.type.body.weight, { value: 600, type: 'fontWeights' });
  assert.deepEqual(ts.Size.type.family.sans, { value: 'Acme Sans', type: 'fontFamilies' });
});

// WordPress's presets are closed lists: what has no home in them goes under settings.custom, never dropped.
test('WordPress theme.json: the presets it has, the rest under custom, the code\'s names as slugs, values resolved', () => {
  const { tokens } = fromVariables(VARS);
  const { theme, modes, fluid } = wordpressTheme(tokens, { name: 'Acme DS' });
  assert.equal(theme.$schema, 'https://schemas.wp.org/wp/7.1/theme.json');
  assert.equal(theme.version, 3);
  assert.equal(theme.title, 'Acme DS');
  const palette = theme.settings.color.palette;
  assert.deepEqual(palette.find((p) => p.slug === 'brand-fill'), { slug: 'brand-fill', color: '#2b5cff', name: 'brand fill' }, 'its reference read to the colour, the code\'s name its slug');
  assert.ok(palette.some((p) => p.slug === 'surface-base' && p.color === '#ffffff'), 'no code name: its path');
  assert.deepEqual(theme.settings.spacing.spacingSizes, [{ slug: 'spacing-gap-s', size: '4px', name: 'spacing gap s' }]);
  assert.deepEqual(theme.settings.border.radiusSizes, [{ slug: 'corner-radius-m', size: '8px', name: 'corner radius m' }], 'a radius is a preset the editor offers (WordPress 6.9)');
  assert.deepEqual(theme.settings.typography.fontFamilies, [{ slug: 'type-family-sans', fontFamily: 'Acme Sans', name: 'type family sans' }]);
  assert.equal(theme.settings.custom.corner, undefined, 'a radius is no longer under custom');
  assert.equal(theme.settings.custom.motion.fast.duration, '200ms');
  assert.equal(theme.settings.custom.type.body.weight, 600);
  assert.equal(fluid, 1);
  assert.equal(modes, 2, 'what this one file does not carry is said: the two tokens with a Dark value');
  assert.equal(theme.settings.color.defaultPalette, undefined, 'nothing the system does not say, such as turning WordPress\'s own palette off');
});

test('WordPress: a font size whose modes are screen widths is fluid, from the narrowest to the widest, and the rest say they are not', () => {
  const { tokens } = fromVariables([...VARS, { figma: 'type/caption/size', var: null, type: 'typography', collection: 'Size', modes: ['Value'], values: ['12px'] }]);
  const { theme } = wordpressTheme(tokens);
  assert.equal(theme.settings.typography.fluid, true);
  assert.deepEqual(theme.settings.typography.fontSizes, [
    { slug: 'type-body-size', size: '16px', name: 'type body size', fluid: { min: '14px', max: '16px' } },
    { slug: 'type-caption-size', size: '12px', name: 'type caption size', fluid: false },
  ], 'fluid on scales every size that does not say otherwise');
  assert.deepEqual(screenModes(tokens.type.body.size), ['Phone', 'Desktop']);
  assert.deepEqual(screenModes({ $value: 1, $extensions: { [NS]: { modes: { '1440': 2, '375': 1 } } } }), ['375', '1440'], 'pixels, narrowest first');
  assert.equal(screenModes(tokens.brand.fill), null, 'Light and Dark are looks, not screens');
});

test('WordPress: each other mode a site switches to is a style variation, holding what differs in it, whole lists', () => {
  const { tokens } = fromVariables([...VARS, { figma: 'brand/line', var: null, type: 'colour', collection: 'Brand', modes: ['Acme', 'Bolt'], values: ['#000000', '#ff0000'] }]);
  const { theme, variations, fluid, left } = wordpressFiles(tokens, { name: 'Acme DS' });
  assert.equal(theme.title, 'Acme DS');
  assert.deepEqual(variations.map((v) => [v.file, v.mode, v.theme.title]), [['styles/dark.json', 'Dark', 'Dark'], ['styles/bolt.json', 'Bolt', 'Bolt']], 'a variation per other mode, of every collection; screens are none');
  const dark = variations[0].theme;
  assert.equal(dark.version, 3);
  const palette = dark.settings.color.palette;
  assert.equal(palette.length, theme.settings.color.palette.length, 'the whole palette, since a variation\'s list replaces the theme\'s');
  assert.equal(palette.find((p) => p.slug === 'brand-fill').color, '#88a9ff', 'its reference read in that mode');
  assert.equal(palette.find((p) => p.slug === 'blue-500').color, '#2b5cff', 'a token with one value keeps it');
  assert.equal(dark.settings.spacing, undefined, 'what does not differ is not there');
  assert.deepEqual(dark.settings.custom, { card: { shadow: { display: 'false' } } }, 'custom holds only what differs, since it is merged key by key, a boolean as its word (WordPress takes text or a number)');
  assert.equal(variations[1].theme.settings.color.palette.find((p) => p.slug === 'brand-line').color, '#ff0000');
  assert.deepEqual([fluid, left], [1, 0]);
});

test('WordPress: a theme\'s own theme.json takes the system\'s presets and keeps everything else it has', () => {
  const { theme: ours } = wordpressTheme(fromVariables(VARS).tokens);
  const theirs = {
    $schema: 'https://schemas.wp.org/trunk/theme.json', version: 3, title: 'Their theme',
    settings: { appearanceTools: true, layout: { contentSize: '720px' },
      color: { palette: [{ slug: 'brand-fill', color: '#000000', name: 'Brand' }, { slug: 'only-ours', color: '#ff00ff', name: 'Only the theme' }] },
      typography: { fontFamilies: [{ slug: 'type-family-sans', fontFamily: 'Old Sans', name: 'Sans', fontFace: [{ fontFamily: 'Acme Sans', src: ['file:./fonts/acme.woff2'] }] }], fontSizes: [{ slug: 'huge', size: '48px', name: 'Huge' }] },
      custom: { theirs: 'kept', motion: { fast: { duration: '100ms' } } } },
    styles: { color: { background: 'var(--wp--preset--color--only-ours)' } },
  };
  const before = structuredClone(theirs);
  const m = mergeTheme(theirs, ours);
  assert.deepEqual(theirs, before, 'nothing is changed in place');
  const t = m.theme;
  assert.equal(t.title, 'Their theme');
  assert.deepEqual([t.settings.appearanceTools, t.settings.layout, t.styles], [true, { contentSize: '720px' }, theirs.styles], 'what the system does not own is left as it is');
  assert.deepEqual(t.settings.color.palette[0], { slug: 'brand-fill', color: '#2b5cff', name: 'Brand' }, 'the value is the system\'s, the name the theme gave it stays');
  assert.equal(t.settings.color.palette[1].slug, 'only-ours', 'a preset only the theme has stays where it was');
  assert.deepEqual(t.settings.typography.fontFamilies[0].fontFace, theirs.settings.typography.fontFamilies[0].fontFace, 'a font\'s files are kept');
  assert.equal(t.settings.typography.fontFamilies[0].fontFamily, 'Acme Sans');
  assert.deepEqual(t.settings.typography.fontSizes.find((f) => f.slug === 'huge'), { slug: 'huge', size: '48px', name: 'Huge', fluid: false }, 'with fluid turned on, the theme\'s own size keeps its size');
  assert.equal(t.settings.typography.fluid, true);
  assert.deepEqual([t.settings.custom.theirs, t.settings.custom.motion.fast.duration], ['kept', '200ms']);
  assert.ok(m.changed.includes('palette brand-fill') && m.changed.includes('custom motion.fast.duration'));
  assert.ok(m.added.includes('radiusSizes corner-radius-m'));
  assert.deepEqual(m.onlyTheirs, ['palette only-ours', 'fontSizes huge']);
  const fresh = mergeTheme(null, { ...ours, title: 'Acme DS' });
  assert.deepEqual([fresh.theme.$schema, fresh.theme.version, fresh.theme.title], ['https://schemas.wp.org/wp/7.1/theme.json', 3, 'Acme DS'], 'no theme.json yet: the system\'s whole');
});

test('WordPress: a key that would reach a prototype, from Figma or from the theme, is never written', () => {
  const ours = { settings: { custom: JSON.parse('{"__proto__": {"polluted": "yes"}, "constructor": {"prototype": {"x": 1}}, "ok": {"toString": "1px"}}') } };
  const theirs = JSON.parse('{"settings": {"custom": {"__proto__": {"polluted": "theirs"}}}}');
  const m = mergeTheme(theirs, ours);
  assert.equal(({}).polluted, undefined, 'Object.prototype is untouched');
  assert.equal(Object.getPrototypeOf(m.theme.settings.custom), Object.prototype, 'the custom object keeps its own prototype');
  assert.deepEqual(m.theme.settings.custom.ok, { toString: '1px' }, 'a key the prototype has is still a key of its own');
  assert.ok(m.added.includes('custom ok.toString'));
  const made = fromVariables([{ figma: '__proto__/polluted', var: null, type: 'number', collection: 'X', modes: ['Value'], values: ['1'] }, { figma: 'toString', var: null, type: 'number', collection: 'X', modes: ['Value'], values: ['2'] }]);
  assert.equal(({}).polluted, undefined, 'a Figma variable named __proto__/x reaches no prototype');
  assert.deepEqual(made.dropped, ['__proto__/polluted'], 'it is named, as every token that cannot be written is');
  assert.equal(made.tokens.toString.$value, 2, 'a name the prototype has is a token like any other');
  assert.equal(wordpressTheme(made.tokens).theme.settings.custom.toString, 2);
});

test('WordPress: a theme\'s own styles keep what the system does not write, and take what it does', () => {
  const theirs = { version: 3, styles: { color: { background: '#fff' }, elements: { button: { color: { background: '#000' }, shadow: 'none', ':hover': { color: { background: '#111' } } }, link: { typography: { textDecoration: 'none' } } } } };
  const ours = { styles: { elements: { button: { color: { background: 'var:preset|color|button-bg' }, border: { radius: 'var:preset|border-radius|radii-button' } } } } };
  const m = mergeTheme(theirs, ours);
  assert.deepEqual(m.theme.styles.elements.button, { color: { background: 'var:preset|color|button-bg' }, shadow: 'none', ':hover': { color: { background: '#111' } }, border: { radius: 'var:preset|border-radius|radii-button' } });
  assert.deepEqual([m.theme.styles.color, m.theme.styles.elements.link], [{ background: '#fff' }, { typography: { textDecoration: 'none' } }]);
  assert.deepEqual([m.changed, m.added], [['styles elements.button.color'], ['styles elements.button.border']]);
  const fresh = mergeTheme(null, { $schema: 'x', version: 3, title: 'Outline', slug: 'button-outline', blockTypes: ['core/button'], styles: { color: { text: 'red' } } });
  assert.deepEqual([fresh.theme.slug, fresh.theme.blockTypes, fresh.theme.styles], ['button-outline', ['core/button'], { color: { text: 'red' } }], 'a new block style keeps what makes it one');
});

// The stylesheets: one dictionary, the names alike in CSS and SCSS, a reference still a reference.
const SHEET = {
  $description: 'Acme tokens.',
  color: {
    neutral: { 900: { $type: 'color', $value: { colorSpace: 'srgb', components: [0.1, 0.1, 0.2], hex: '#1a1a33' } }, scrim: { $type: 'color', $value: { colorSpace: 'srgb', components: [0, 0, 0], alpha: 0.5, hex: '#000000' } } },
    text: { primary: { $type: 'color', $value: '{color.neutral.900}', $extensions: { [NS]: { collection: 'Theme', modes: { Light: '{color.neutral.900}', Dark: '#fafafa' } } } } },
  },
  font: { stack: { $type: 'fontFamily', $value: 'Inter, sans-serif' }, weight: { bold: { $type: 'fontWeight', $value: 700 } } },
  lineHeight: { body: { $type: 'number', $value: 1.5 } },
  type: { body: { $type: 'typography', $value: { fontFamily: 'Inter', fontSize: { value: 14, unit: 'px' } } } },
  motion: { ease: { $type: 'cubicBezier', $value: [0.2, 0, 0, 1] } },
  label: { cta: { $value: 'Buy now' } },
  'Brand Blue': { $type: 'color', $value: '#0000ff' },
  'brand-blue': { $type: 'color', $value: '#0000fe' },
};

test('CSS: :root holds the first mode, each other mode a block of what differs, and a dark one follows the reader\'s setting', () => {
  const r = cssVariables(SHEET);
  assert.match(r.css, /^\/\* Acme tokens\. Written by rms-design-system-engine --export-tokens/);
  assert.match(r.css, /--color-text-primary: var\(--color-neutral-900\);/, 'an alias stays a reference');
  assert.match(r.css, /--color-neutral-scrim: #00000080;/, 'a colour keeps its alpha');
  assert.match(r.css, /--font-stack: Inter, sans-serif;/);
  assert.match(r.css, /--font-weight-bold: 700;/);
  assert.match(r.css, /--line-height-body: 1\.5;/, 'a number with no size has no unit, and a camelCase name is kebab case');
  assert.match(r.css, /--type-body-font-family: Inter;\n {2}--type-body-font-size: 14px;/, 'a composite is a variable per part');
  assert.match(r.css, /--motion-ease: cubic-bezier\(0\.2, 0, 0, 1\);/);
  assert.match(r.css, /--label-cta: "Buy now";/, 'a word with no type is a string, not a keyword');
  assert.match(r.css, /\[data-theme="dark"\] \{\n {2}--color-text-primary: #fafafa;\n\}/);
  assert.match(r.css, /@media \(prefers-color-scheme: dark\) \{\n {2}:root:not\(\[data-theme\]\) \{\n {4}--color-text-primary: #fafafa;/);
  assert.deepEqual(r.modes, [{ collection: 'Theme', mode: 'Dark', selector: '[data-theme="dark"]' }]);
  assert.deepEqual(r.dropped, ['brand-blue'], 'two paths that come out as one name: the second is named, never written over the first');
  assert.match(r.css, /--brand-blue: #0000ff;/);
  assert.equal(modeSelector(null, 'High Contrast'), '[data-mode="high-contrast"]');
  assert.equal(cssName(['lineHeight', 'Body XL']), 'line-height-body-xl');
});

test('a token the code already has keeps the code\'s own name; one the code reaches through another token\'s variable is named from its path', () => {
  const vars = [
    { figma: 'brand/hue', var: '--brand-hue', values: ['#2b5cff'], type: 'colour' },
    { figma: 'tile/shelfItem/background', var: '--tile-shelfItem-background', values: ['#ffffff'], aliases: ['brand/hue'], type: 'colour' },
    { figma: 'login/backdrop', var: '--brand-hue', values: ['#2b5cff'], aliases: ['brand/hue'], type: 'colour' },
    { figma: 'tile/shelfItem/radius', values: ['8px'], type: 'radius' },
  ];
  const { tokens } = fromVariables(vars), css = cssVariables(tokens), scss = scssVariables(tokens);
  assert.match(css.css, /--tile-shelfItem-background: var\(--brand-hue\);/, 'the code\'s own name, never tile-shelf-item-background, and its alias by the name it points at');
  assert.doesNotMatch(css.css, /--tile-shelf-item-background:/);
  assert.match(css.css, /--login-backdrop: var\(--brand-hue\);/, 'another token\'s variable is no name of its own');
  assert.match(css.css, /--tile-shelf-item-radius: 8px;/, 'not in the code: its path in kebab case');
  assert.equal(css.dropped.length, 0);
  assert.match(scss.scss, /\$tile-shelfItem-background: \$brand-hue;/, 'SCSS the same names');
  assert.deepEqual(exportFindings(tokens, [{ format: 'css', file: 'tokens.css', text: css.css }, { format: 'scss', file: '_tokens.scss', text: scss.scss }]), [], 'the export check reads the same names back');
});

test('SCSS: a variable after the ones it refers to, a font stack still bare in the CSS, and every mode in a map', () => {
  const r = scssVariables(SHEET);
  assert.ok(r.scss.indexOf('$color-neutral-900:') < r.scss.indexOf('$color-text-primary: $color-neutral-900;'));
  assert.match(r.scss, /\$font-stack: unquote\("Inter, sans-serif"\);/);
  assert.match(r.scss, /\$label-cta: "Buy now";/);
  assert.match(r.scss, /\$theme-modes: \(\n {2}light: \(\n {4}color-text-primary: #1a1a33,\n {2}\),\n {2}dark: \(\n {4}color-text-primary: #fafafa,\n {2}\),\n\);/, 'a map holds each value read through its references in that mode');
  assert.deepEqual(r.maps, ['$theme-modes']);
  assert.equal(r.count, cssVariables(SHEET).count, 'the same variables in both');
});

// A reference is written as one only when the token it names is written too. Every stylesheet below is also read back by
// the export check, and none holds the words of a reference.
const colour = (value, modes, collection = 'Theme') => ({ $type: 'color', $value: value, ...(modes ? { $extensions: { [NS]: { collection, modes } } } : {}) });
const sheets = (tokens) => {
  const css = cssVariables(tokens), scss = scssVariables(tokens);
  for (const text of [css.css, scss.scss]) assert.doesNotMatch(text, /"\{/, 'no reference is ever written as its words');
  const other = exportFindings(tokens, [{ format: 'css', file: 'tokens.css', text: css.css }, { format: 'scss', file: '_tokens.scss', text: scss.scss }]).filter((f) => !/^has no variable/.test(f.says));
  assert.deepEqual(other, [], 'the files read back into the dictionary');
  assert.deepEqual([scss.dropped, scss.left, scss.valued], [css.dropped, css.left, css.valued], 'CSS and SCSS leave out the same tokens');
  return { ...css, scss: scss.scss };
};

test('a token that points at one left out takes what that one holds, a value or a reference, along a chain', () => {
  const r = sheets({ Color: { 'Text Default': colour('#111111'), 'text-default': colour('#ff0000'), action: colour('{Color.text-default}'), link: colour('{Color.action}'),
    'Edge': colour('#222222'), 'edge': colour('{Color.Text Default}'), line: colour('{Color.edge}') } });
  assert.match(r.css, /--color-action: #ff0000;/);
  assert.match(r.scss, /\$color-action: #ff0000;/);
  assert.match(r.css, /--color-link: var\(--color-action\);/, 'a token that points at a written one stays a reference');
  assert.match(r.css, /--color-line: var\(--color-text-default\);/, 'the one left out was a reference itself: the token takes that reference');
  assert.match(r.scss, /\$color-line: \$color-text-default;/);
  assert.deepEqual(r.dropped, ['Color.text-default', 'Color.edge']);
  assert.deepEqual(r.valued, [{ token: 'Color.action', target: 'Color.text-default' }, { token: 'Color.line', target: 'Color.edge' }]);
  assert.deepEqual(r.left, []);
});

test('a token that points at one left out follows its modes, whatever collection it is in', () => {
  const r = sheets({ Color: { 'Text Default': colour('#111111'), 'text-default': colour('#ff0000', { Light: '#ff0000', Dark: '#ff8888' }), action: colour('{Color.text-default}'),
    own: colour('{Color.text-default}', { Light: '{Color.text-default}', Dark: '#00ff00' }) } });
  assert.match(r.css, /:root \{[^}]*--color-action: #ff0000;/);
  assert.match(r.css, /\[data-theme="dark"\] \{\n {2}--color-action: #ff8888;\n {2}--color-own: #00ff00;\n\}/, 'a token with no modes of its own has a line in the other mode');
  assert.match(r.css, /:root:not\(\[data-theme\]\) \{\n {4}--color-action: #ff8888;/, 'the reader\'s own setting too');
  assert.match(r.scss, /light: \(\n {4}color-action: #ff0000,\n {4}color-own: #ff0000,\n {2}\),\n {2}dark: \(\n {4}color-action: #ff8888,\n {4}color-own: #00ff00,/);
});

test('a value two collections change at once has a block for both modes together', () => {
  const r = sheets({ Color: { 'Text Default': colour('#111111'), 'text-default': colour('#ff0000', { Light: '#ff0000', Dark: '#ff8888' }),
    action: colour('{Color.text-default}', { Acme: '{Color.text-default}', Beta: '#0000ff' }, 'Brand') } });
  assert.match(r.css, /\n\[data-theme="dark"\] \{\n {2}--color-action: #ff8888;/);
  assert.match(r.css, /\n\[data-brand="beta"\] \{\n {2}--color-action: #0000ff;/);
  assert.match(r.css, /\n\[data-theme="dark"\]\[data-brand="beta"\] \{\n {2}--color-action: #0000ff;/, 'Beta is blue in the dark too, whichever block comes last');
  assert.match(r.css, /:root\[data-brand="beta"\]:not\(\[data-theme\]\) \{\n {4}--color-action: #0000ff;|:root:not\(\[data-theme\]\)\[data-brand="beta"\] \{\n {4}--color-action: #0000ff;/);
  assert.deepEqual(r.modes.map((m) => m.selector), ['[data-theme="dark"]', '[data-brand="beta"]']);
});

test('a reference that ends nowhere leaves its token out, and every token that points at it, each with why', () => {
  const r = sheets({ Color: { ink: colour('#111111'), lost: colour('{Color.gone}'), next: colour('{Color.lost}'), a: colour('{Color.b}'), b: colour('{Color.a}'), group: colour('{Color}'),
    night: colour('#ffffff', { Light: '#ffffff', Dark: '{Color.gone}' }), 'Lost': colour('#333333') } });
  assert.deepEqual([...r.css.matchAll(/^ {2}(--[\w-]+):/gm)].map((m) => m[1]), ['--color-ink', '--color-lost'], 'a token left out takes no name from one that has a value');
  assert.match(r.css, /--color-lost: #333333;/);
  assert.deepEqual(r.left, [
    { token: 'Color.lost', why: 'it refers to {Color.gone}, which is no token of the file' },
    { token: 'Color.next', why: 'its references end at {Color.gone}, which is no token of the file' },
    { token: 'Color.a', why: 'its references go round in a loop through {Color.a}' },
    { token: 'Color.b', why: 'its references go round in a loop through {Color.b}' },
    { token: 'Color.group', why: 'it refers to {Color}, which is no token of the file' },
    { token: 'Color.night', why: 'in Dark, it refers to {Color.gone}, which is no token of the file' },
  ]);
  assert.deepEqual(r.dropped, []);
});

test('a reference to a whole composite is a variable per part, each a reference to that part', () => {
  const body = { fontFamily: 'Acme Sans', fontSize: { value: 14, unit: 'px' } };
  const r = sheets({ type: { body: { $type: 'typography', $value: body }, caption: { $type: 'typography', $value: '{type.body}' }, 'Small Print': { $type: 'typography', $value: body }, 'small-print': { $type: 'typography', $value: { ...body, fontSize: { value: 10, unit: 'px' } } },
    legal: { $type: 'typography', $value: '{type.small-print}' } }, size: { label: { $type: 'dimension', $value: '{type.caption.fontSize}' } } });
  assert.match(r.css, /--type-caption-font-family: var\(--type-body-font-family\);\n {2}--type-caption-font-size: var\(--type-body-font-size\);/);
  assert.match(r.scss, /\$type-caption-font-size: \$type-body-font-size;/);
  assert.match(r.css, /--type-legal-font-size: 10px;/, 'a composite left out: its parts\' values');
  assert.match(r.css, /--size-label: var\(--type-caption-font-size\);/);
  assert.deepEqual(r.left, []);
});

test('a name that holds a dot is found by a reference to it', () => {
  const tokens = { space: { 1.5: { $type: 'dimension', $value: '6px' }, gap: { $type: 'dimension', $value: '{space.1.5}' } } };
  assert.equal(resolveValue(tokens, '{space.1.5}'), '6px');
  assert.equal(resolveValue(tokens, '{space.2.5}'), '{space.2.5}', 'one no token has stays as it is');
  assert.match(sheets(tokens).css, /--space-gap: var\(--space-1-5\);/);
});

test('an alias of a Figma variable left out of the dictionary takes the value Figma gives, in each mode, in every format', () => {
  const { tokens, dropped, valued } = fromVariables([
    { figma: 'ink/soft', type: 'colour', values: ['#111111'] },
    { figma: 'ink', type: 'colour', collection: 'Theme', modes: ['Light', 'Dark'], values: ['#222222', '#eeeeee'] },
    { figma: 'text', type: 'colour', collection: 'Theme', modes: ['Light', 'Dark'], values: ['#222222', '#111111'], aliases: ['ink', 'ink/soft'] },
  ]);
  assert.deepEqual(dropped, ['ink']);
  assert.deepEqual(valued, [{ token: 'text', target: 'ink' }]);
  assert.equal(tokens.text.$value.hex, '#222222');
  assert.equal(modesOf(tokens.text).Dark, '{ink.soft}', 'its alias of a token that is there stays one');
  assert.match(sheets(tokens).css, /--text: #222222;[\s\S]*\[data-theme="dark"\] \{\n {2}--text: var\(--ink-soft\);/);
});

test('what the stylesheets leave out is said in plain words, a few names and no more', () => {
  const many = Object.fromEntries(['a', 'b', 'c', 'd', 'e', 'f'].map((k) => [k, colour('{Color.gone}')]));
  const notes = sheetNotes(stylesheetModel({ Color: { 'Text Default': colour('#111111'), 'text-default': colour('#ff0000'), action: colour('{Color.text-default}') }, many, '文字': colour('#000000') }));
  assert.equal(notes[0], '1 token left out: another token has the same name in the code (Color.text-default)');
  assert.equal(notes[1], '1 token left out: nothing in the name can be written in the code (文字)');
  assert.match(notes[2], /^6 tokens left out: many\.a \(it refers to \{Color\.gone\}, which is no token of the file\), .*many\.e \([^)]*\), …$/);
  assert.equal(notes[3], '1 token pointing at one left out takes what it holds instead: Color.action (pointed at Color.text-default)');
  assert.deepEqual(sheetNotes(stylesheetModel(DICT)), [], 'nothing left out, nothing said');
});

// Where the tokens came from: the Figma file and its version, said in every format, and never the day of the export,
// so an export of tokens that did not change is the same file.
test('the source: the Figma file and its version in every format, never a date of the export', () => {
  const vars = [{ figma: 'color/brand', type: 'colour', collection: 'Theme', modes: ['Light', 'Dark'], values: ['#2b5cff', '#88a9ff'] }];
  const source = { fileKey: 'AcmeKey0123456', name: 'Acme', version: '1234567890', saved: '2026-11-28T10:15:00Z' };
  const { tokens } = fromVariables(vars, { name: 'Acme', source });
  assert.deepEqual(sourceOfTokens(tokens), { fileKey: 'AcmeKey0123456', name: 'Acme', version: '1234567890', saved: '2026-11-28' });
  assert.equal(sourceLine(sourceOfTokens(tokens)), 'From Figma: Acme (AcmeKey0123456), version 1234567890, saved 2026-11-28.');
  assert.deepEqual([...leaves(tokens)].map((l) => l.path.join('.')), ['color.brand'], 'the stamp is no token');
  assert.match(cssVariables(tokens).css, /^\/\* Acme tokens [^\n]*From Figma: Acme \(AcmeKey0123456\), version 1234567890, saved 2026-11-28\. Written by/);
  assert.match(scssVariables(tokens).scss, /\n\/\/ From Figma: Acme \(AcmeKey0123456\), version 1234567890, saved 2026-11-28\.\n/);
  assert.deepEqual(styleDictionary(tokens).$metadata.source.version, '1234567890');
  assert.deepEqual(tokensStudio(tokens).$metadata.source.fileKey, 'AcmeKey0123456');
  assert.ok(tokensStudio(tokens).$metadata.tokenSetOrder.length, 'its own metadata is kept');
  // Two exports of the same tokens are the same text, whatever the day.
  assert.equal(cssVariables(fromVariables(vars, { name: 'Acme', source }).tokens).css, cssVariables(tokens).css);
  const today = new Date().toISOString().slice(0, 10);
  if (today !== '2026-11-28') for (const text of [cssVariables(tokens).css, scssVariables(tokens).scss, JSON.stringify(tokens)]) assert.ok(!text.includes(today), 'no date of the export');
  // What Figma did not say is left out, and a file read from the code alone says nothing of Figma.
  assert.equal(sourceLine(sourceOf({ fileKey: 'AcmeKey0123456' })), 'From Figma: AcmeKey0123456.');
  assert.equal(sourceOf({ name: 'no key' }), null);
  assert.equal(sourceOfTokens(fromVariables(vars, { from: 'code', source }).tokens), null);
  assert.doesNotMatch(cssVariables(fromVariables(vars, {}).tokens).css, /From Figma/);
});

// The Tokens page's files: a colour keeps its opacity in every format, and what could not be read is named, never written.
test('every format keeps a translucent colour\'s opacity, and none ever holds NaN, undefined or [object Object]', () => {
  const row = (figma, values, more = {}) => ({ figma, var: null, type: 'colour', collection: 'Look', modes: ['Dark', 'Light'], values, ...more });
  const f = exportFiles([row('veil/color', ['#101010e0', '#fafafae0']), row('half/color', ['#NaNNaNNaN', '#ffffff']), row('lost/color', ['#NaNNaNNaN', 'undefined']),
    row('odd/size', [{ a: 1 }, 'NaNpx'], { type: 'spacing' }), row('word', ['Banana', 'Nothing undefined here'], { type: 'text' })], { name: 'Acme' });
  const text = JSON.stringify(f).replaceAll('Nothing undefined here', '');
  assert.doesNotMatch(text, /NaN|undefined|\[object/);
  assert.deepEqual(f.unread, ['lost/color', 'odd/size'], 'named, so the menu says what is in no file');
  assert.match(f.css, /--veil-color: #101010e0;/);
  assert.match(f.scss, /\$veil-color: #101010e0;/);
  assert.equal(f.dtcg.veil.color.$value.alpha, 0.8784);
  assert.equal(f.styleDictionary.veil.color.value, '#101010e0');
  assert.equal(f.tokensStudio['Look/Light'].veil.color.value, '#fafafae0');
  assert.match(JSON.stringify(f.wordpress), /#101010e0/);
  assert.match(f.css, /--half-color: #ffffff;/, 'a mode with no value is left out, the token stays');
  assert.match(f.css, /Nothing undefined here/, 'a text that only says the word is a text');
});

test('a colour that points at another and is seen through keeps its transparency in every file', () => {
  const vars = [
    { figma: 'base/ink', type: 'colour', var: '--base-ink', collection: 'Color', modes: ['Light', 'Dark'], values: ['#112233', '#ddeeff'], aliases: [null, null] },
    { figma: 'row/hover', type: 'colour', var: '--row-hover', collection: 'Color', modes: ['Light', 'Dark'], values: ['#11223314', '#ddeeff14'], aliases: ['base/ink', 'base/ink'] },
    { figma: 'row/text', type: 'colour', var: '--row-text', collection: 'Color', modes: ['Light', 'Dark'], values: ['#112233', '#ddeeff'], aliases: ['base/ink', 'base/ink'] }];
  const { tokens } = fromVariables(vars);
  assert.equal(tokens.row.text.$value, '{base.ink}', 'the same colour stays a reference');
  assert.notEqual(tokens.row.hover.$value, '{base.ink}');
  assert.ok(Math.abs((resolveValue(tokens, tokens.row.hover.$value, 'Light').alpha ?? 1) - 0x14 / 255) < 0.01, JSON.stringify(tokens.row.hover));
  assert.deepEqual(exportFaults(vars, exportFiles(vars)).faults.filter((f) => f.kind === 'export-changed'), []);
});
