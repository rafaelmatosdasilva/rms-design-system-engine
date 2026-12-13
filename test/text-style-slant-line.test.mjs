// A text style that is italic or underlined in Figma stays so all the way to the page: the capture keeps the line, the
// recipe reads the slant from the font's style name (its weight read without it), the rendered check expects both, and
// the Typography table and panel draw them. Every name here is invented.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { varsFromItems, standInFigma, varsScript, runRecipe, varsItems } from '../lib/figma-capture.mjs';
import { textStyleExpectations } from '../lib/rendered-expect.mjs';

const style = (id, name, weight, textDecoration = 'NONE', description = '') => ({ k: 'text', id, v: { id, name, fontSize: 12, fontName: { family: 'Lumen Sans', style: weight }, lineHeight: { unit: 'PIXELS', value: 16 }, letterSpacing: { unit: 'PIXELS', value: 0 }, paragraphSpacing: 0, textCase: 'ORIGINAL', textDecoration, boundVariables: {}, description } });
const items = () => [
  { k: 'collection', id: 'c1', v: { id: 'c1', name: 'Look', modes: [{ modeId: 'D', name: 'Day' }] } },
  { k: 'var', id: 'ink', v: { id: 'ink', name: 'text/ink', resolvedType: 'COLOR', variableCollectionId: 'c1', valuesByMode: { D: { r: 0, g: 0, b: 0, a: 1 } }, scopes: ['ALL_SCOPES'], description: '', remote: false } },
  style('a', 'Note/Plain', 'Bold'),
  style('b', 'Note/Linked', 'Bold', 'UNDERLINE', 'Selected links.'),
  style('c', 'Note/Struck', 'Regular', 'STRIKETHROUGH'),
  style('d', 'Note/Quote', 'Semi Bold Italic'),
  style('e', 'Note/Aside', 'Italic'),
];
const CFG = { figma: { colorCollection: 'Look', modes: [{ name: 'Day', snapshotKey: 'day', cssSelector: 'root' }] } };

test('the recipe: underline and line-through as their line, italic from the font\'s style name with its weight kept', async () => {
  const { typography: t } = await varsFromItems(items(), CFG);
  assert.deepEqual(t['note/plain'], { size: '12px', weight: '700', lh: '16px', family: 'Lumen Sans' }, 'a plain style gains nothing');
  assert.equal(t['note/linked'].textDecoration, 'underline');
  assert.equal(t['note/linked'].weight, '700');
  assert.equal(t['note/struck'].textDecoration, 'line-through');
  assert.equal(t['note/quote'].fontStyle, 'italic');
  assert.equal(t['note/quote'].weight, '600', 'Semi Bold Italic is a 600');
  assert.equal(t['note/aside'].fontStyle, 'italic');
  assert.equal(t['note/aside'].weight, '400', 'Italic alone is a Regular');
});

test('the capture: the line travels through the checked chunks, the description beside it; a capture saved before still reads', async () => {
  const figma = standInFigma(items());
  const sums = await runRecipe(varsScript('sums'), figma);
  const ds = [];
  for (let n = 0; n < sums.of; n++) ds.push((await runRecipe(varsScript(n), figma)).d);
  const back = Object.fromEntries(varsItems(ds).filter((i) => i.k === 'text').map((i) => [i.v.name, i.v]));
  assert.equal(back['Note/Linked'].textDecoration, 'UNDERLINE');
  assert.equal(back['Note/Linked'].description, 'Selected links.');
  assert.equal(back['Note/Struck'].textDecoration, 'STRIKETHROUGH');
  assert.equal(back['Note/Struck'].description, '');
  assert.equal(back['Note/Plain'].textDecoration, undefined, 'none is left out');
  assert.equal(back['Note/Quote'].fontName.style, 'Semi Bold Italic');
  const t = (await varsFromItems(varsItems(ds), CFG)).typography;
  assert.equal(t['note/linked'].textDecoration, 'underline');
  // A record saved before the line was kept: [id, name, size, font, lh, ls, ps, case, bound, description].
  const old = varsItems([{ t: [['x', 'Old', 12, { family: 'Lumen Sans', style: 'Bold' }, { unit: 'AUTO' }, { unit: 'PIXELS', value: 0 }, 0, 'ORIGINAL', {}, 'kept']] }]).find((i) => i.k === 'text').v;
  assert.equal(old.description, 'kept');
  assert.equal(old.textDecoration, undefined);
});

test('the rendered check expects the slant and the line a style has, and nothing of the kind for one without', () => {
  assert.equal(textStyleExpectations({ size: '12px', weight: '700', textDecoration: 'underline' }).textDecorationLine, 'underline');
  assert.equal(textStyleExpectations({ size: '12px', weight: '400', fontStyle: 'italic' }).fontStyle, 'italic');
  const plain = textStyleExpectations({ size: '12px', weight: '400' });
  assert.equal('fontStyle' in plain || 'textDecorationLine' in plain, false);
});

test('the page draws them: the data carries them, the preview and the panel\'s line under the name use them', () => {
  const data = readFileSync(new URL('../lib/control-center-data.mjs', import.meta.url), 'utf8');
  assert.match(data, /for \(const k of \['fontStyle', 'textDecoration'\]\) if \(entry\?\.\[k\]\) t\[k\] = \{ value: entry\[k\] \}/);
  const js = readFileSync(new URL('../templates/control-center/js/11-brand-kit.js', import.meta.url), 'utf8');
  assert.match(js, /'font-style:' \+ st\.fontStyle\.value/);
  assert.match(js, /'text-decoration-line:' \+ st\.textDecoration\.value/);
  assert.match(js, /st\.fontStyle && st\.fontStyle\.value, st\.textDecoration && st\.textDecoration\.value\]\.filter\(Boolean\)\.join\(' · '\)/);
});
