// One way of writing names across the system: the style most property names and options follow, and each written otherwise.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wordsOf, stylesOf, inStyle, dominantStyle, namingFindings, namingLine } from '../lib/naming-consistency.mjs';
import { plainAction, plainDifference, componentOf } from '../lib/run-diff.mjs';

test('a name is read for its words and its style; a single word fits every style that writes it so', () => {
  assert.deepEqual(wordsOf('Show dividerLine Top'), ['show', 'divider', 'line', 'top']);
  assert.deepEqual(wordsOf('label-content#12:3'), ['label', 'content']);
  assert.deepEqual(stylesOf('Show Icon'), ['title']);
  assert.deepEqual(stylesOf('show-icon'), ['kebab']);
  assert.deepEqual(stylesOf('iconContent'), ['camel']);
  assert.deepEqual(stylesOf('LabelContent'), ['pascal']);
  assert.deepEqual(stylesOf('label content'), ['lowerWords']);
  assert.deepEqual(stylesOf('Label'), ['title', 'sentence', 'pascal']);
  assert.deepEqual(stylesOf('show-Icon'), [], 'mixed fits none');
  assert.equal(inStyle('show-Icon', 'title'), 'Show Icon');
  assert.equal(inStyle('Show CloseButton', 'kebab'), 'show-close-button');
  assert.deepEqual(dominantStyle(['Show Icon', 'Label Content', 'show-icon', 'State']), { style: 'title', count: 3, of: 4 });
});

test('every property and option written otherwise is named, with its rename into the style most of the system follows', () => {
  const snap = { components: {
    buttonPrimary: { properties: { 'label-content#1:2': { type: 'TEXT' }, 'Show Icon': { type: 'BOOLEAN' }, State: { type: 'VARIANT', variantOptions: ['Default', 'hover'] } } },
    badge: { properties: { 'Label Content': {}, 'Show Label': {}, Type: { type: 'VARIANT', variantOptions: ['Positive', 'Negative'] } } },
    toast: { properties: { 'Label Content': {}, Type: { type: 'VARIANT', variantOptions: ['Sucess', 'Error'] } } },
    alert: { properties: { Type: { type: 'VARIANT', variantOptions: ['Success', 'Warning'] } } },
  } };
  const r = namingFindings(snap);
  assert.equal(r.props.style, 'title');
  assert.deepEqual(r.findings.map((f) => [f.component, f.kind, f.name, f.want]), [
    ['buttonPrimary', 'property', 'label-content', 'Label Content'],
    ['buttonPrimary', 'option', 'hover', 'Hover'],
    ['toast', 'option', 'Sucess', 'Success'],
  ]);
  assert.match(namingLine(r.findings[0]), /^buttonPrimary property "label-content" is named differently from the rest of the system: rename it "Label Content" in Figma \(\d+ of the system's \d+ property names are Title Case words\)$/);
  assert.match(r.findings[2].why, /misspelling of "success"/);
  const of = (...words) => namingFindings({ components: Object.fromEntries(words.map((w, i) => [`tile${i}`, { properties: { Type: { type: 'VARIANT', variantOptions: [w] } } }])) }).findings.map((f) => [f.name, f.want]);
  assert.deepEqual(of('Line', 'Link', 'Arrow', 'Narrow', 'Outline', 'Outlined'), [], 'two words of their own, a letter apart');
  assert.deepEqual(of('Compact', 'Compact', 'Compact', 'Compct'), [['Compct', 'Compact']], 'a slip of a word many write');
  assert.deepEqual(namingFindings({ a: { properties: { x: {} } } }).findings, [], 'too few names to say what the system does');
});

test('a naming difference reads plainly, belongs to its component, and the Figma file owns it', () => {
  const what = 'buttonPrimary option "hover" of State is named differently from the rest of the system: rename it "Hover" in Figma (31 of the system\'s 52 options are Title Case words)';
  assert.equal(componentOf(`Component props match Figma :: ⚠️  ${what}`, ['buttonPrimary', 'badge']), 'buttonPrimary');
  assert.match(plainDifference(what), /^In Figma, the option "hover" of State is written differently from the rest of the system: 31 of/);
  assert.deepEqual(plainAction(what, 'buttonPrimary'), { who: 'figma', todo: 'In Figma, rename the option "hover" of buttonPrimary\'s State to "Hover". Then update the code\'s contract to the new name.' });
});

test('an opacity difference is said in percent, never in pixels', () => {
  assert.equal(plainDifference('badge background opacity: Figma 0.08, rendered 0.12'), 'The background opacity is 8% in Figma and 12% in the code.');
  assert.match(plainDifference('badge background opacity (Type=Warning): Figma 0.08, rendered 0.15 via --badge-background-warning  (.badge.medium · theme.css:12)'), /^When Type is Warning, the background opacity is 8% in Figma and 15% \(from --badge-background-warning\) in the code\./);
});

test('Sentence case is a convention of its own, and a style few names follow is none', () => {
  const comp = (names) => ({ components: { tile: { properties: Object.fromEntries(names.map((n) => [n, {}])) } } });
  const r = namingFindings(comp(['Show icon', 'Tile name', 'Size', 'Read-only text', 'AI label', 'Show Badge']));
  assert.equal(r.props.style, 'sentence');
  assert.deepEqual(r.findings.map((f) => [f.name, f.want]), [['Show Badge', 'Show badge']]);
  assert.equal(namingFindings(comp(['Show-Icon', 'Tile_Name', 'Row-Count', 'show icon'])).props, null);
});
