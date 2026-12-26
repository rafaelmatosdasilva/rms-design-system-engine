// allVariables (control-center-data.mjs): every token Figma has, for the Tokens page. Every name below is invented.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { allVariables } from '../lib/control-center-data.mjs';

const snap = {
  _collections: { color: 'Theme', colorModes: ['Light', 'Dark'], sizing: ['Theme'] },
  color: { light: { 'brand/fill': '#112233', 'card/border/color': '#cccccc' }, dark: { 'brand/fill': '#445566', 'card/border/color': '#333333' } },
  sizing: { 'spacing/gap/s': '4px', 'card/shadow/blur': '8px', 'type/body/size': '14px', 'corner/radius/m': '8px', 'viewport/min': '360px' },
  booleans: { 'card/shadow/display': 'true' },
  motion: { 'modal/enter/duration': '200ms' },
  modeVariants: {
    Theme: { modes: [{ name: 'Light', snapshotKey: 'light' }, { name: 'Dark', snapshotKey: 'dark' }], vars: { 'card/shadow/display': { kind: 'boolean', values: { light: 'true', dark: 'false' } } } },
    Breakpoint: { modes: [{ name: 'Desktop', snapshotKey: 'desktop' }, { name: 'Phone', snapshotKey: 'phone' }], vars: { 'viewport/min': { kind: 'scalar', values: { desktop: '1280px', phone: '360px' } } } },
  },
};

test('every token Figma has, its type by its name first, its modes and values, the code\'s name when the code declares it', () => {
  const all = allVariables(snap, ':root { --brand-fill: #112233; }');
  const of = (n) => all.find((x) => x.figma === n);
  assert.deepEqual(of('brand/fill'), { figma: 'brand/fill', var: '--brand-fill', type: 'colour', collection: 'Theme', modes: ['Light', 'Dark'], values: ['#112233', '#445566'] });
  assert.equal(of('card/border/color').type, 'border', 'a border by its name, whatever its value');
  assert.equal(of('card/shadow/blur').type, 'shadow');
  assert.equal(of('type/body/size').type, 'typography');
  assert.equal(of('corner/radius/m').type, 'radius');
  assert.deepEqual([of('card/shadow/display').modes, of('card/shadow/display').values], [['Light', 'Dark'], ['true', 'false']], 'a boolean in each mode');
  assert.deepEqual([of('viewport/min').collection, of('viewport/min').values], ['Breakpoint', ['1280px', '360px']]);
  assert.deepEqual([of('spacing/gap/s').collection, of('spacing/gap/s').modes], [null, ['Value']], 'a collection only when Figma\'s data names it, never guessed');
  const kept = allVariables({ ...snap, _collections: { ...snap._collections, of: { 'spacing/gap/s': 'Theme' } } }, '');
  assert.deepEqual([kept.find((x) => x.figma === 'spacing/gap/s').modes, kept.find((x) => x.figma === 'spacing/gap/s').values], [['Light', 'Dark'], ['4px', '4px']], 'its collection kept: its modes, the same value in each');
  assert.equal(of('modal/enter/duration').type, 'motion');
  assert.equal(of('spacing/gap/s').var, null, 'the code does not declare it');
});

test('Figma\'s tokens from the capture: each in its own collection, every mode, its alias, nothing guessed', async () => {
  const { tokensFromItems } = await import('../lib/figma-capture.mjs');
  const items = [
    { k: 'collection', id: 'c1', v: { id: 'c1', name: 'Theme', modes: [{ modeId: 'l', name: 'Light' }, { modeId: 'd', name: 'Dark' }] } },
    { k: 'collection', id: 'c2', v: { id: 'c2', name: 'Breakpoint', modes: [{ modeId: 'p', name: 'Phone' }, { modeId: 'w', name: 'Desktop' }] } },
    { k: 'var', id: 'v1', v: { id: 'v1', name: 'edge/left', resolvedType: 'FLOAT', variableCollectionId: 'c1', valuesByMode: { l: 1, d: 1 }, scopes: ['STROKE_FLOAT'] } },
    { k: 'var', id: 'v2', v: { id: 'v2', name: 'edge/top', resolvedType: 'FLOAT', variableCollectionId: 'c1', valuesByMode: { l: { type: 'VARIABLE_ALIAS', id: 'v1' }, d: { type: 'VARIABLE_ALIAS', id: 'v1' } } } },
    { k: 'var', id: 'v3', v: { id: 'v3', name: 'tile/minHeight', resolvedType: 'FLOAT', variableCollectionId: 'c2', valuesByMode: { p: 168, w: 168 } } },
  ];
  const t = tokensFromItems(items);
  assert.deepEqual(t.collections, [{ name: 'Theme', modes: ['Light', 'Dark'] }, { name: 'Breakpoint', modes: ['Phone', 'Desktop'] }]);
  const of = (n) => t.tokens.find((x) => x.name === n);
  assert.deepEqual(of('edge/top'), { name: 'edge/top', collection: 'Theme', kind: 'FLOAT', values: { Light: '1px', Dark: '1px' }, aliases: { Light: 'edge/left', Dark: 'edge/left' } });
  assert.deepEqual([of('tile/minHeight').collection, of('tile/minHeight').values], ['Breakpoint', { Phone: '168px', Desktop: '168px' }], 'in the collection Figma keeps it in');
  const page = allVariables({ figmaTokens: t }, '');
  assert.deepEqual(page.find((x) => x.figma === 'edge/top').aliases, ['edge/left', 'edge/left']);
  assert.equal(page.find((x) => x.figma === 'edge/left').type, 'border', 'what it styles: Figma\'s scope first');
});

test('a colour with an opacity of its own is read drawn at it, its colour an alias or not, its opacity a number or a variable', async () => {
  const { tokensFromItems, primitivesFromItems } = await import('../lib/figma-capture.mjs');
  const items = [
    { k: 'collection', id: 'c1', v: { id: 'c1', name: 'Theme', modes: [{ modeId: 'l', name: 'Light' }, { modeId: 'd', name: 'Dark' }] } },
    { k: 'var', id: 'p1', v: { id: 'p1', name: 'primitives/grey', resolvedType: 'COLOR', variableCollectionId: 'c1', valuesByMode: { l: { r: 0, g: 0, b: 0, a: 1 }, d: { r: 1, g: 1, b: 1, a: 1 } } } },
    { k: 'var', id: 'o1', v: { id: 'o1', name: 'opacity/medium', resolvedType: 'FLOAT', variableCollectionId: 'c1', valuesByMode: { l: 50, d: 50 }, scopes: ['COLOR_OPACITY'] } },
    // Pointed at a primitive at 24%, as Figma's variables show it, and at the same with its opacity a variable.
    { k: 'var', id: 'v1', v: { id: 'v1', name: 'card/border', resolvedType: 'COLOR', variableCollectionId: 'c1', valuesByMode: { l: { color: { type: 'VARIABLE_ALIAS', id: 'p1' }, opacity: 24 }, d: { color: { type: 'VARIABLE_ALIAS', id: 'p1' }, opacity: { type: 'VARIABLE_ALIAS', id: 'o1' } } } } },
    { k: 'var', id: 'v2', v: { id: 'v2', name: 'primitives/veil', resolvedType: 'COLOR', variableCollectionId: 'c1', valuesByMode: { l: { color: { r: 1, g: 0, b: 0, a: 1 }, opacity: { type: 'VARIABLE_ALIAS', id: 'o1' } }, d: { color: { type: 'VARIABLE_ALIAS', id: 'p1' }, opacity: 10 } } } },
  ];
  const of = (n) => tokensFromItems(items).tokens.find((x) => x.name === n);
  assert.deepEqual(of('card/border').values, { Light: '#0000003d', Dark: '#ffffff80' }, 'the colour drawn at its opacity, never its colour alone');
  assert.deepEqual(of('card/border').aliases, { Light: 'primitives/grey', Dark: 'primitives/grey' });
  assert.deepEqual(primitivesFromItems(items).theme ?? Object.values(primitivesFromItems(items))[0], { 'primitives/grey': '#000000', 'primitives/veil': '#ff000080' });
});

// A token linked to its code variable, the way the page reads a theme's value through it: by the capture's own name
// with dashes, else by the system's naming convention, else, a token of fixed colours, by the variable with its colours
// whose name says the same, and a token that points at another through that one.
test('each token linked to the code variable a theme changes it through', async () => {
  const { linkCodeVars } = await import('../lib/control-center-data.mjs');
  const { modeDeclsOf } = await import('../lib/figma-brands.mjs');
  const css = ':root { --neutral-100: #0a0a0a; --chrome-bg: #0a0a0a; --node-border-selected: var(--neutral-100); --surface-medium: #f7f7f7; }\n'
    + '@media (prefers-color-scheme: dark) { :root { --neutral-100: #f5f5f5; --chrome-bg: #2c2c2c; --surface-medium: #212121; } }';
  const modes = [{ name: 'Light', cssSelector: 'root' }, { name: 'Dark', cssSelector: 'dark-media' }];
  const list = [
    { figma: 'node/border/selected/color', var: null, modes: ['Light', 'Dark'], values: ['#0a0a0a', '#f5f5f5'] },
    { figma: 'primitives/Neutral 100', var: null, modes: ['Light', 'Dark'], values: ['#0a0a0a', '#f5f5f5'] },
    { figma: 'panel/background/color', var: null, modes: ['Light', 'Dark'], values: ['#f7f7f7', '#212121'], aliases: ['surface/medium/color', 'surface/medium/color'] },
    { figma: 'surface/medium/color', var: null, modes: ['Light', 'Dark'], values: ['#f7f7f7', '#212121'] },
    { figma: 'title/color', var: null, modes: ['Light', 'Dark'], values: ['#0a0a0a', '#f5f5f5'], aliases: ['primitives/Neutral 100', 'primitives/Neutral 100'] },
    { figma: 'odd/color', var: null, modes: ['Light', 'Dark'], values: ['#0a0a0a', '#f5f5f5'] },
  ];
  const toVar = (n) => '--' + String(n).replace(/\/color$/, '').replace(/[/\s]+/g, '-').replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase();
  linkCodeVars(list, css, { toVar, decls: (m) => modeDeclsOf(css, m, modes) });
  const at = (n) => list.find((t) => t.figma === n).var;
  assert.equal(at('node/border/selected/color'), '--node-border-selected', 'the system\'s naming convention');
  assert.equal(at('surface/medium/color'), '--surface-medium');
  assert.equal(at('primitives/Neutral 100'), '--neutral-100', 'its colours in every mode and its name: never --chrome-bg, which only shares a colour');
  assert.equal(at('panel/background/color'), '--surface-medium', 'a token that points at another, through that one');
  assert.equal(at('title/color'), '--neutral-100', 'pointing at a primitive the list does not hold: the variable with its colours named for it');
  assert.equal(at('odd/color'), null, 'the same colours and no name in common: left unlinked rather than guessed');
});

// A snapshot saved before a colour with an opacity of its own was read keeps #NaNNaNNaN for it, beside the colour itself in
// the colour map, which was read apart. Until Figma is read again, that one is the token's value.
test('a translucent colour an earlier capture could not write is read from the colours it kept, never as #NaNNaNNaN', async () => {
  const { tokensFromItems } = await import('../lib/figma-capture.mjs');
  const { figmaValues } = await import('../lib/code-led-tokens.mjs');
  const vars = { color: { dark: { 'veil/color': '#101010e0' }, light: { 'veil/color': '#fafafae0' } },
    figmaTokens: { collections: [{ name: 'Look', modes: ['Dark', 'Light'] }], tokens: [
      { name: 'veil/color', collection: 'Look', kind: 'COLOR', values: { Dark: '#NaNNaNNaN', Light: '#NaNNaNNaN' } },
      { name: 'lost/color', collection: 'Look', kind: 'COLOR', values: { Dark: '#NaNNaNNaN', Light: '#ffffff' } }] } };
  const [veil, lost] = allVariables(vars, '');
  assert.deepEqual(veil.values, ['#101010e0', '#fafafae0'], 'its colour with its opacity, in each mode');
  assert.deepEqual(lost.values, [null, '#ffffff'], 'kept nowhere: no value, never one that is none');
  assert.deepEqual(figmaValues(vars, [{ name: 'Dark', snapshotKey: 'dark' }, { name: 'Light', snapshotKey: 'light' }]).get('veil/color').values, { dark: '#101010e0', light: '#fafafae0' });
  // The same colour with no opacity said, and a shape the reader does not know.
  const read = (value) => tokensFromItems([{ k: 'collection', id: 'c', v: { id: 'c', name: 'Look', modes: [{ modeId: 'm', name: 'Dark' }] } },
    { k: 'var', id: 'v', v: { id: 'v', name: 'veil/color', resolvedType: 'COLOR', variableCollectionId: 'c', valuesByMode: { m: value } } }]).tokens[0].values.Dark;
  assert.equal(read({ color: { r: 1, g: 0, b: 0, a: 1 } }), '#ff0000');
  assert.equal(read({ color: { r: 1, g: 0, b: 0, a: 1 }, opacity: 88 }), '#ff0000e0');
  assert.equal(read({ hue: 20 }), null);
});
