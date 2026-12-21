// A variant axis that answers two questions, a component whose variants multiply (variant-axes.mjs), and a component
// token that borrows another role's token (token-layers.mjs roleRules), each read as the construction grammar reads it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as variantAxisRulesModule from '../lib/variant-axes.mjs';
import { variantAxisRules, questionsOf } from '../lib/variant-axes.mjs';
import { tokenRules, roleOf } from '../lib/token-layers.mjs';
import { grammarOf } from '../lib/construction-grammar.mjs';

const V = (options) => ({ type: 'VARIANT', variantOptions: options });
const rule = (rules, id) => rules.find((r) => r.id === id);

test('an axis asks one question: a size and a state in one axis is two', () => {
  assert.deepEqual(questionsOf(['Primary', 'Secondary', 'Small', 'Disabled']), { style: ['Primary', 'Secondary'], size: ['Small'], state: ['Disabled'] });
  const rules = variantAxisRules({ props: {
    buttonPrimary: { properties: { Type: V(['Primary', 'Secondary', 'Disabled']), Size: V(['sm', 'md', 'lg']) } },
    // A field's state with an error and a filled one: words two questions share, so one question still.
    inputText: { properties: { State: V(['Default', 'Hover', 'Focus', 'Error', 'Filled', 'Disabled']) } },
    tagStatus: { properties: { Tone: V(['Info', 'Danger']), 'showDot#1:0': { type: 'BOOLEAN' } } },
    toggleSwitch: { properties: { On: V(['false', 'true']) } },
  } });
  const r = rule(rules, 'axis-one-question');
  assert.equal(r.items.length, 4, 'a yes/no axis names no question and is left out');
  const off = r.items.filter((i) => !i.fits);
  assert.deepEqual(off.map((i) => [i.component, i.prop]), [['buttonPrimary', 'Type']]);
  assert.equal(off[0].value, 'Type (Primary, Secondary, Disabled) becomes Style (Primary, Secondary) and State (Disabled). Split, it would have 12 variants (2 styles × 2 states × 3 sizes), every combination among them, where it has 9 now', 'a question with one option is a choice of two once split');
});

test('an axis that asks how many can be picked and what the item shows is two questions', () => {
  assert.deepEqual(questionsOf(['Single', 'Multiple', 'Avatar', 'Icon']), { selection: ['Single', 'Multiple'], content: ['Avatar', 'Icon'] });
  const props = {
    listRow: { properties: { Type: V(['Single', 'Multiple', 'Avatar']), Size: V(['s', 'm']) } },
    // One question each: a content axis alone, and a layout that only runs one way or the other.
    tileQuokka: { properties: { Media: V(['Image', 'Icon', 'Avatar']), Layout: V(['Horizontal', 'Vertical']) } },
  };
  // Figma holds four of the six combinations the axes make: the count today is what it draws.
  const skeleton = { listRow: { trees: [{}], variants: ['Single', 'Multiple', 'Avatar'].slice(0, 2).flatMap((t) => ['s', 'm'].map((s) => [`Type=${t}, Size=${s}`, 0])) } };
  const r = rule(variantAxisRules({ props, skeleton }), 'axis-one-question');
  assert.deepEqual(r.items.map((i) => [i.component, i.prop, i.fits]), [['listRow', 'Type', false], ['listRow', 'Size', true], ['tileQuokka', 'Media', true], ['tileQuokka', 'Layout', true]]);
  assert.equal(r.items.find((i) => !i.fits).value, 'Type (Single, Multiple, Avatar) becomes Selection (Single, Multiple) and Content (Avatar). Split, it would have 8 variants (2 selections × 2 contents × 2 sizes), every combination among them, where it has 4 now');
});

test('variants stay few: three times a typical component\'s count, never below the floor', () => {
  const props = {
    badgeInfo: { properties: { Size: V(['s', 'm']) } },
    chipFilter: { properties: { Size: V(['s', 'm']), State: V(['rest', 'selected']) } },
    tagStatus: { properties: { Tone: V(['info', 'danger', 'caution']) } },
    buttonPrimary: { properties: { Size: V(['s', 'm', 'l']), State: V(['rest', 'hover', 'pressed', 'disabled']), Type: V(['primary', 'secondary', 'ghost']) } },
  };
  const r = rule(variantAxisRules({ props }), 'variants-few');
  assert.equal(r.says, 'At most 24 variants per component');
  assert.match(r.detail, /^Most components here have 3 variants\./);
  const tones = rule(variantAxisRules({ props: { ...props, chipFilter: { properties: { Size: V(['s', 'm', 'l']), Icon: V(['true', 'false']), State: V(['rest', 'hover', 'pressed', 'disabled']), Tone: V(['info', 'danger', 'caution']) } } } }), 'variants-few');
  assert.equal(tones.items.find((i) => i.component === 'chipFilter').value, 'The chipFilter component currently has 72 variants (3 sizes × 2 icons × 4 states × 3 tones). By turning Icon into a boolean property and Tone into a variable mode, we can reduce these to 12 variants.', 'the way down, with what it leaves');
  assert.deepEqual(r.items.filter((i) => !i.fits).map((i) => [i.component, i.value]), [['buttonPrimary', 'The buttonPrimary component currently has 36 variants (3 sizes × 4 states × 3 types). Removing the options it does not need, or splitting it into smaller components, reduces them.']]);
  // The count Figma holds wins over what the axes multiply to: a grid with combinations left out is fewer.
  const drawn = rule(variantAxisRules({ props, skeleton: { buttonPrimary: { variants: Array.from({ length: 20 }, (_, i) => [`v${i}`, 0]) } } }), 'variants-few');
  assert.ok(drawn.items.every((i) => i.fits));
});

test('a component with many variants: an axis that only swaps a nested component, or only sets one\'s own property', () => {
  // A row of ten: its Lead axis changes only which component the Lead layer is, its Count axis only what the nested
  // badgeInfo is set to, its Gap axis a nested component and the padding both, so no property alone carries that one.
  const row = ({ lead, count, gap }) => ({ t: 'FRAME', n: 'listRow', layout: { pad: gap === 'wide' ? [8, 8] : [4, 4] }, c: [
    { t: 'INSTANCE', n: lead, of: { name: `icon/${lead}` } },
    { t: 'TEXT', n: 'Label' },
    { t: 'INSTANCE', n: 'Badge', of: { name: 'badgeInfo' }, with: { Count: count } },
    { t: 'INSTANCE', n: 'Divider', of: { name: gap === 'wide' ? 'dividerWide' : 'dividerThin' } },
  ] });
  const trees = [], variants = [];
  const Lead = ['check', 'star', 'close', 'plus'], Count = ['one', 'many', 'none'], Gap = ['tight', 'wide'], State = ['rest', 'hover', 'pressed', 'disabled'];
  for (const lead of Lead) for (const count of Count) for (const gap of Gap) for (const state of State) {
    variants.push([`Lead=${lead}, Count=${count}, Gap=${gap}, State=${state}`, trees.length]);
    trees.push({ ...row({ lead, count, gap }), state });
  }
  const props = {
    badgeInfo: { properties: { Size: V(['s', 'm']) } },
    tagStatus: { properties: { Size: V(['s', 'm']) } },
    chipFilter: { properties: { Size: V(['s', 'm']) } },
    listRow: { properties: { Lead: V(Lead), Count: V(Count), Gap: V(Gap), State: V(State) } },
  };
  const { carrierOf } = variantAxisRulesModule;
  assert.deepEqual(carrierOf({ trees, variants }, 'Lead'), { by: 'swap', layer: 'the icon' }, 'a layer named after its component is found by its place');
  assert.equal(carrierOf({ trees, variants }, 'Count')?.by, 'nested');
  assert.equal(carrierOf({ trees, variants }, 'Count')?.layer, 'Badge');
  assert.equal(carrierOf({ trees, variants }, 'Gap'), null, 'the padding changes too');
  assert.equal(carrierOf({ trees, variants }, 'State'), null, 'a state changes the frame, never a nested choice');
  // A lead that also binds another fill in one variant changes more than which icon it is.
  const binds = { [variants[0][0]]: { '': { fills: 'color/surface/hover' } } };
  assert.equal(carrierOf({ trees, variants, binds }, 'Lead'), null, 'what a variant binds is read beside its tree');
  const r = rule(variantAxisRules({ props, skeleton: { listRow: { trees, variants } } }), 'variants-few');
  assert.equal(r.items.find((i) => i.component === 'listRow').value, "The listRow component currently has 96 variants (4 leads × 3 counts × 2 gaps × 4 states). By turning Lead into an instance swap property on the icon and Count into Badge's own property, shown in the panel, we can reduce these to 8 variants.");
});

test('the grammar judges both, with a fix in words for each', () => {
  const props = Object.fromEntries(['badgeInfo', 'chipFilter', 'listRow'].map((n) => [n, { properties: { Size: V(['s', 'm']) } }]));
  props.buttonPrimary = { properties: { Kind: V(['primary', 'secondary', 'small']) } };
  const g = grammarOf({ props });
  const r = g.figma.rules.find((x) => x.id === 'axis-one-question');
  assert.equal(r.area, 'architecture');
  assert.deepEqual(r.toFix.map((x) => x.component), ['buttonPrimary']);
});

test('a token\'s role, read from its name', () => {
  assert.equal(roleOf('color/text/primary'), 'text');
  assert.equal(roleOf('color/on-surface'), 'text');
  assert.equal(roleOf('color/onPrimary'), 'text');
  assert.equal(roleOf('color/surface/inverse'), 'surface');
  assert.equal(roleOf('color/surface/border'), 'border', 'the last role word decides');
  assert.equal(roleOf('blue/500'), null);
  assert.equal(roleOf('color/surface/elevationTop'), 'surface', 'a surface\'s level is a surface, not a shadow');
  assert.equal(roleOf('elevation/2'), 'shadow', 'elevation alone is a shadow');
  assert.equal(roleOf('chipFilter/bg/lockedOn'), 'surface', 'on at a word\'s end says when, not what sits on what');
  assert.equal(roleOf('color/on/primary'), 'text');
});

test('a component token borrows another role\'s token, in Dark only, and is said with its mode', () => {
  const tok = (name, aliases) => ({ name, collection: 'Tokens', ...(aliases ? { aliases } : {}) });
  const figmaTokens = { tokens: [
    tok('blue/500'), tok('gray/900'), tok('gray/50'),
    tok('color/text/primary', { Light: 'gray/900', Dark: 'gray/50' }), tok('color/surface/inverse', { Light: 'gray/900', Dark: 'gray/50' }),
    tok('color/border/default', { Light: 'gray/50', Dark: 'gray/900' }),
    tok('buttonPrimary/label', { Light: 'color/text/primary', Dark: 'color/surface/inverse' }),
    tok('buttonPrimary/icon', { Light: 'color/text/primary', Dark: 'color/text/primary' }),
    tok('panelQuokka/border', { Light: 'color/border/default', Dark: 'color/border/default' }),
    tok('panelQuokka/bg', { Light: 'blue/500' }),
  ] };
  const r = tokenRules(figmaTokens, { components: ['buttonPrimary', 'panelQuokka'] }).find((x) => x.id === 'token-role');
  assert.deepEqual(r.items.map((i) => i.where), ['buttonPrimary/label', 'buttonPrimary/icon', 'panelQuokka/border'], 'a token that points at a base value has no role to borrow');
  const off = r.items.filter((i) => !i.fits);
  assert.deepEqual(off.map((i) => [i.where, i.value]), [['buttonPrimary/label', 'Point it at a token of its own job, not a background colour: in Dark it uses color/surface/inverse.']]);
  assert.equal(tokenRules(figmaTokens, { components: [] }).find((x) => x.id === 'token-role'), undefined, 'no component names, no component token');
});

test('a borrowed token is said with the token of its own role that holds the same value in every mode, and only then', () => {
  const tok = (name, values, aliases, collection = 'Semantic', kind = 'COLOR') => ({ name, collection, kind, values, ...(aliases ? { aliases } : {}) });
  const dark = { Light: '#111111', Dark: '#fafafa' }, light = { Light: '#fafafa', Dark: '#111111' };
  const tokens = (extra = []) => ({ tokens: [
    tok('gray/900', { Light: '#111111', Dark: '#111111' }, null, 'Base'), tok('gray/50', { Light: '#fafafa', Dark: '#fafafa' }, null, 'Base'),
    tok('color/surface/inverse', dark, { Light: 'gray/900', Dark: 'gray/50' }),
    tok('color/text/primary', dark, { Light: 'gray/900', Dark: 'gray/50' }),
    tok('color/text/inverse', light, { Light: 'gray/50', Dark: 'gray/900' }),
    ...extra,
    // The label borrows the inverse surface in both modes, and so holds its colours.
    tok('panelQuokka/label', dark, { Light: 'color/surface/inverse', Dark: 'color/surface/inverse' }, 'Component'),
    tok('panelQuokka/title', dark, { Light: 'color/text/primary', Dark: 'color/text/primary' }, 'Component'),
  ] });
  const off = (t) => tokenRules(t, { components: ['panelQuokka', 'chipFilter'] }).find((x) => x.id === 'token-role').items.filter((i) => !i.fits);
  const [label] = off(tokens());
  assert.equal(label.where, 'panelQuokka/label');
  assert.equal(label.to, 'color/text/primary', 'the text colour that draws what it draws today, not color/text/inverse, which draws the other way round');
  assert.match(label.value, /^Point it at a token of its own job, not a background colour: it uses color\/surface\/inverse, and color\/text\/primary holds the same value\.$/, 'one borrowing in every mode is said once, with no mode');
  // Two that hold the same value: the one whose name shares the most with what it borrows.
  assert.equal(off(tokens([tok('color/text/on-inverse', dark, { Light: 'gray/900', Dark: 'gray/50' })]))[0].to, 'color/text/on-inverse');
  // Only a sibling of what it borrows: one in another collection or under another first word is another layer's.
  assert.equal(off(tokens([tok('brand/text/inverse', dark, null, 'Brand'), tok('theme/text/inverse', dark)]))[0].to, 'color/text/primary');
  // None of its own role holds the same colours in every mode: the item says the job and names no token.
  const none = { tokens: tokens().tokens.map((t) => (t.name === 'color/text/primary' ? { ...t, values: { Light: '#111111', Dark: '#eeeeee' } } : t)) };
  const [plain] = off(none);
  assert.equal(plain.to, undefined);
  assert.match(plain.value, /^Point it at a token of its own job, not a background colour: it uses color\/surface\/inverse\.$/);
  // Never another component's token, and never a token of another kind.
  const only = (extra) => ({ tokens: tokens(extra).tokens.filter((t) => t.name !== 'color/text/primary') });
  assert.equal(off(only([tok('chipFilter/text', dark, null, 'Component')]))[0].to, undefined, 'another component\'s token is that component\'s');
  assert.equal(off(only([tok('color/text/size', dark, null, 'Semantic', 'STRING')]))[0].to, undefined, 'a string is no colour');
  // A label that borrows its own component's background has no sibling of the right layer to name.
  const own = { tokens: [...tokens().tokens, tok('panelQuokka/bg', dark, { Light: 'color/surface/inverse', Dark: 'color/surface/inverse' }, 'Component'),
    tok('panelQuokka/hint-text', dark, { Light: 'panelQuokka/bg', Dark: 'panelQuokka/bg' }, 'Component')] };
  const hint = off(own).find((i) => i.where === 'panelQuokka/hint-text');
  assert.equal(hint.to, undefined);
  assert.match(hint.value, /^Point it at a token of its own job, not a background colour: it uses panelQuokka\/bg\.$/);
});
