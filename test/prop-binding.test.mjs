// Which code prop a Figma property is, decided once for the prop check and the contract (prop-binding.mjs): a binding
// the project wrote, then a documented alias, then its Code Connect file, then the same name; a near name only suggests.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bindingSources, bindFigmaProp, suggestionFor, besideFor, conventionFor, otherEnd, readingsOf } from '../lib/prop-binding.mjs';

const codeProps = { tileSize: {}, label: {}, disabled: {}, icon: {} };

test('the strongest record wins: authored over alias over Code Connect; a recorded name before the same name', () => {
  const recorded = bindingSources({ codeConnect: { size: 'label' }, aliases: { size: 'disabled' }, authored: { size: 'tileSize' } });
  assert.deepEqual(recorded.size, { name: 'tileSize', source: 'authored' });
  assert.deepEqual(bindFigmaProp('size', { type: 'VARIANT' }, { codeProps, recorded }), { code: 'tileSize', as: 'prop', source: 'authored', exactName: true });
  const cc = bindingSources({ codeConnect: { captionWords: 'label' } });
  assert.deepEqual(bindFigmaProp('captionWords', { type: 'TEXT' }, { codeProps, recorded: cc }), { code: 'label', as: 'prop', source: 'codeConnect', exactName: true });
});

test('the same name, letter case aside, is a binding that says its name differs; a near name is never one', () => {
  assert.deepEqual(bindFigmaProp('Disabled', { type: 'VARIANT' }, { codeProps }), { code: 'disabled', as: 'prop', source: 'name', exactName: false });
  assert.equal(bindFigmaProp('size', { type: 'VARIANT' }, { codeProps }), null);
  assert.equal(suggestionFor('size', ['tileSize', 'label']), 'tileSize', 'tileSize contains size: a suggestion to record, not a binding');
  assert.equal(suggestionFor('on', ['button']), null, 'too short to suggest');
});

test('an instance swap is a prop, a named slot, or the default slot', () => {
  assert.deepEqual(bindFigmaProp('icon', { type: 'INSTANCE_SWAP' }, { codeProps }), { code: 'icon', as: 'prop', source: 'name', exactName: true });
  assert.deepEqual(bindFigmaProp('trailing', { type: 'INSTANCE_SWAP' }, { codeProps, slots: { named: ['Trailing'], default: false } }), { code: 'Trailing', as: 'slot', source: 'name', exactName: false });
  assert.deepEqual(bindFigmaProp('content', { type: 'INSTANCE_SWAP' }, { codeProps, slots: { named: [], default: true } }), { code: 'default', as: 'defaultSlot', source: 'name', exactName: true });
  assert.equal(bindFigmaProp('content', { type: 'INSTANCE_SWAP' }, { codeProps, slots: { named: [], default: false } }), null);
});

test('what a Code Connect file decides beyond a value: each attribute a property switches, negated or compared', () => {
  const cc = [
    { figma: 'revealCaption', code: 'label', role: 'condition' },
    { figma: 'revealCaption', code: 'icon', role: 'condition', negated: true },
    { figma: 'tone', code: 'shout', role: 'condition', equals: 'loud' },
    { figma: 'showLink', code: 'opened', role: 'condition', event: true },
    { figma: 'captionWords', code: 'label', role: 'value' },
  ];
  assert.deepEqual(readingsOf('revealCaption', cc), [{ code: 'label', role: 'condition' }, { code: 'icon', role: 'condition', negated: true }]);
  assert.deepEqual(readingsOf('tone', cc), [{ code: 'shout', role: 'condition', equals: 'loud' }]);
  assert.deepEqual(readingsOf('showLink', cc), [], 'an event listener is not a prop');
});

test('a key of an object prop is that prop at that key; every attribute a property fills is listed', async () => {
  const { valuesOf } = await import('../lib/prop-binding.mjs');
  const recorded = bindingSources({ codeConnect: { captionWords: 'opts.caption' } });
  assert.deepEqual(bindFigmaProp('captionWords', { type: 'TEXT' }, { codeProps: { opts: {} }, recorded }), { code: 'opts', as: 'prop', source: 'codeConnect', exactName: true, key: 'caption' });
  assert.equal(bindFigmaProp('captionWords', { type: 'TEXT' }, { codeProps: { other: {} }, recorded }), null, 'no such object prop: no binding');
  const cc = [{ figma: 'helperWords', code: 'warning', role: 'value' }, { figma: 'helperWords', code: 'note', role: 'value' }, { figma: 'helperWords', code: 'warning', role: 'condition' }];
  assert.deepEqual(valuesOf('helperWords', cc), ['warning', 'note']);
});

test('the naming conventions pair only where the types agree; a near name is never one', async () => {
  const { conventionFor } = await import('../lib/prop-binding.mjs');
  const cp = { caption: { type: 'string' }, heading: { type: 'string' }, tileSize: { type: 'string', options: ['s', 'm'] }, otherSize: { type: 'string', options: ['s', 'm', 'l'] }, isPinned: { type: 'boolean' }, alert: { type: 'boolean' } };
  assert.deepEqual(conventionFor('captionContent', { type: 'TEXT' }, cp), { code: 'caption', role: 'value', source: 'convention' });
  assert.deepEqual(conventionFor('showCaption', { type: 'BOOLEAN' }, cp), { code: 'caption', role: 'condition', source: 'convention' });
  assert.deepEqual(conventionFor('pinned', { type: 'VARIANT', variantOptions: ['true', 'false'] }, cp), { code: 'isPinned', role: 'value', source: 'convention' });
  assert.deepEqual(conventionFor('size', { type: 'VARIANT', variantOptions: ['m', 's'] }, cp), { code: 'tileSize', role: 'value', source: 'convention' }, 'the one prop ending in Size with the same options');
  assert.equal(conventionFor('subheadingContent', { type: 'TEXT' }, cp), null, 'subheading is not heading');
  assert.equal(conventionFor('alertContent', { type: 'TEXT' }, cp), null, 'a text is not an on/off prop');
  assert.equal(conventionFor('showAlert', { type: 'BOOLEAN' }, cp), null, 'an on/off prop is not shown by another');
});

test('a convention never says showX decides an x its Code Connect file always writes; a plural on/off pairs', async () => {
  const { conventionFor } = await import('../lib/prop-binding.mjs');
  const cp = { badge: { type: 'string' }, showBadgeCounts: { type: 'boolean' } };
  assert.equal(conventionFor('showBadge', { type: 'BOOLEAN' }, cp, { codeConnectProps: [{ figma: 'Badge', code: 'badge', role: 'value' }] }), null);
  assert.deepEqual(conventionFor('showBadge', { type: 'BOOLEAN' }, cp, { codeConnectProps: [{ figma: 'Badge', code: 'badge', role: 'value' }, { figma: 'other', code: 'badge', role: 'condition' }] }), { code: 'badge', role: 'condition', source: 'convention' });
  assert.deepEqual(conventionFor('showBadgeCount', { type: 'VARIANT', variantOptions: ['false', 'true'] }, cp), { code: 'showBadgeCounts', role: 'value', source: 'convention' });
});

test('a Figma slot is the code\'s slot of its name, of the same word, or the only one each side has; an on/off that shows it is the slot filled', () => {
  const dialog = { slots: { named: ['sheet-body'], default: false }, figmaSlots: ['slotBody'] };
  assert.deepEqual(bindFigmaProp('slotBody', { type: 'SLOT' }, dialog), { code: 'sheet-body', as: 'slot', source: 'word', exactName: true });
  assert.deepEqual(bindFigmaProp('showBody', { type: 'BOOLEAN' }, dialog), { code: 'sheet-body', as: 'slotShown', source: 'slot', exactName: true });
  // The markup's case is the same name; an on/off for one slot of several finds its own.
  const card = { slots: { named: ['lead-slot', 'tail-slot'] }, figmaSlots: ['leadSlot', 'tailSlot'] };
  assert.equal(bindFigmaProp('tailSlot', { type: 'SLOT' }, card).code, 'tail-slot');
  assert.equal(bindFigmaProp('tailSlot', { type: 'SLOT' }, card).exactName, true);
  assert.equal(bindFigmaProp('showLeadSlot', { type: 'BOOLEAN' }, card).code, 'lead-slot');
  // The only slot each side has, named otherwise: paired, as a name the two write differently.
  assert.deepEqual(bindFigmaProp('slotBody', { type: 'SLOT' }, { slots: { named: ['mainAction'] }, figmaSlots: ['slotBody'] }), { code: 'mainAction', as: 'slot', source: 'only', exactName: false });
  assert.equal(bindFigmaProp('Slot', { type: 'SLOT' }, { slots: { named: [], default: true }, figmaSlots: ['Slot'] }).as, 'defaultSlot');
  // A slot the code fills through a prop is that prop; an on/off with a prop of its own name stays the prop.
  assert.deepEqual(bindFigmaProp('bars', { type: 'SLOT' }, { codeProps: { bars: {} }, slots: { named: ['legend', 'axis'] }, figmaSlots: ['bars', 'legend'] }), { code: 'bars', as: 'prop', source: 'name', exactName: true });
  assert.equal(bindFigmaProp('showBody', { type: 'BOOLEAN' }, { ...dialog, codeProps: { showBody: {} } }).as, 'prop');
  // With no Figma slot, an on/off is never read as one.
  assert.equal(bindFigmaProp('showFooter', { type: 'BOOLEAN' }, { slots: { named: ['footer'] } }), null);
});

test('a property the code says in other words is suggested, when what each holds agrees', async () => {
  const text = { type: 'TEXT', defaultValue: 'Words' }, onOff = { type: 'BOOLEAN', defaultValue: true };
  const codeProps = { invalid: { type: 'boolean' }, invalidText: { type: 'ReactNode' }, warnText: { type: 'ReactNode' }, dialogHeading: { type: 'string' }, isPassword: { type: 'boolean' }, kind: { type: 'string', options: ['primary', 'ghost'] } };
  const may = (fp, def, component = 'Dialog') => suggestionFor(fp, Object.keys(codeProps), { def, codeProps, component });
  assert.equal(may('Error text', text), 'invalidText', 'an error is what the code calls invalid');
  assert.equal(may('Warning message', text), 'warnText');
  assert.equal(may('Title text', text), 'dialogHeading', 'the component\'s own name says nothing in its prop');
  assert.equal(may('Password', text), null, 'a text is never offered an on or off');
  assert.equal(may('Error text', onOff), null, 'nor an on or off a text');
  assert.equal(may('Style', { type: 'VARIANT', variantOptions: ['Primary', 'Ghost'] }), 'kind', 'its options are the code\'s');
  assert.equal(may('Style', { type: 'VARIANT', variantOptions: ['Line', 'Contained'] }), null, 'other options: another thing');
  assert.equal(suggestionFor('Error text', ['invalidText', 'errorMessage'], { def: text }), null, 'two could be it: neither is chosen');
  const parts = [{ name: 'DialogField', named: true, props: { captionText: { type: 'string' }, disabled: { type: 'boolean' } } }];
  assert.deepEqual(besideFor('Caption text', text, parts, { component: 'Dialog' }), { component: 'DialogField', prop: 'captionText' });
  assert.equal(besideFor('Ornament', text, parts), null);
});

// A header menu's Open was once paired with isActive: one says its list is showing, the other that its page is the one
// being read.
test('an on/off is never paired with one that means something else: Open is not isActive, whatever is left over', () => {
  const codeProps = { isActive: { type: 'boolean' }, label: { type: 'string' } };
  const yesNo = (a, b) => ({ type: 'VARIANT', variantOptions: [a, b], defaultValue: a });
  for (const def of [{ type: 'BOOLEAN', defaultValue: false }, yesNo('False', 'True'), yesNo('false', 'true')]) {
    const said = JSON.stringify(def);
    assert.equal(suggestionFor('Open', Object.keys(codeProps), { def, codeProps, component: 'shelfMenu' }), null, said);
    assert.equal(bindFigmaProp('Open', def, { codeProps }), null, said);
    assert.equal(conventionFor('Open', def, codeProps), null, said);
    assert.equal(besideFor('Open', def, [{ name: 'ShelfMenuItem', named: true, props: codeProps }], { component: 'shelfMenu' }), null, said);
  }
  // The prop that does say it is still found, with the other one beside it.
  const both = { ...codeProps, isExpanded: { type: 'boolean' } };
  assert.equal(suggestionFor('Open', Object.keys(both), { def: { type: 'BOOLEAN' }, codeProps: both, component: 'shelfMenu' }), 'isExpanded');
});

// Figma's Position=Left puts the control on the left, and the code's labelPosition="right" puts its label on the right.
// It is one drawing, and was said to be two different defaults.
test('opposite sides of two different things are no different default, in the contract and on the parity table', async () => {
  assert.equal(otherEnd('Position', 'labelPosition', 'Left', 'right', { component: 'pick' }), true);
  assert.equal(otherEnd('Placement', 'captionAlign', 'Start', 'end'), true);
  assert.equal(otherEnd('Label position', 'labelPosition', 'Left', 'right'), false, 'the same thing on both sides: another default');
  assert.equal(otherEnd('Position', 'pickPosition', 'Left', 'right', { component: 'pick' }), false, 'its own name says nothing more');
  assert.equal(otherEnd('Position', 'labelPosition', 'Left', 'top'), false, 'not the opposite side');
  assert.equal(otherEnd('Position', 'labelPosition', 'Left', 'left'), false);
  assert.equal(otherEnd('Size', 'labelSize', 'Left', 'right'), false, 'neither says where it stands');

  const { parityRows } = await import('../lib/control-center-data.mjs'), { codeHalf } = await import('../lib/contract-code.mjs');
  for (const [figma, prop, apart] of [['Position', 'labelPosition', true], ['Label position', 'labelPosition', false]]) {
    const properties = { [figma]: { type: 'VARIANT', variantOptions: ['Left', 'Right'], defaultValue: 'Left' } };
    const codeProps = { [prop]: { type: 'string', options: ['left', 'right'], default: 'right' } };
    const row = parityRows({ name: 'pick', propsSnap: { pick: { properties } }, controls: [{ label: figma, prop }], codeProps }).find((r) => r.figma?.name === figma);
    assert.deepEqual([row.defaultDiffers, row.otherPart], apart ? [undefined, { figma: 'Left', code: 'right' }] : [{ figma: 'Left', code: 'right' }, undefined], figma);
    const half = codeHalf([{ name: figma, bindings: { figma: {} } }], properties, { props: codeProps, slots: { named: [], default: false } }, { aliases: { [figma]: prop }, component: 'pick' });
    assert.equal((half.props[0].differences ?? []).some((d) => d.kind === 'default'), !apart, `${figma}: ${JSON.stringify(half.props[0].differences)}`);
  }
});
