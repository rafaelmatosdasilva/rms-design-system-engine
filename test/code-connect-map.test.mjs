// The project's own Code Connect files, read for which Figma property each code prop is: the template form
// (figma.selectedInstance.get…, an attribute of figma.html) and the classic one (figma.connect with props).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseConnectFile, codeConnectFor } from '../lib/code-connect-map.mjs';

test('the template form: each variable by the attribute it fills, a switch by the part it gives, a key of an object prop by its list', () => {
  const text = `// url=https://www.figma.com/file/AbC/buttonPrimary?node-id=3621-53438
// component=button-primary
import figma from 'figma'
const buttonSize = figma.selectedInstance.getEnum('size', { s: 's', m: 'm', l: 'l' })
const disabled = figma.selectedInstance.getBoolean('disabled')
const showLabel = figma.selectedInstance.getBoolean('showLabel')
const label = figma.selectedInstance.getString('labelContent')
const filled = figma.selectedInstance.getEnum('filled', { true: true, false: false })
const params = [filled ? 'x: 1' : ''].join(',')
export default {
  example: figma.html\`
<button-primary
  \${showLabel && label ? \`label="\${label}"\` : ''}
  \${buttonSize !== 'm' ? \`buttonSize="\${buttonSize}"\` : ''}
  \${disabled ? 'disabled' : ''}
  :params="{ \${params} }"
/>\`,
  imports: ["import ButtonPrimary from '@/components/library/buttons/Primary'"],
}`;
  const [m] = parseConnectFile(text, 'Primary.figma.js');
  assert.equal(m.nodeId, '3621:53438'); assert.equal(m.slug, 'buttonPrimary'); assert.equal(m.tag, 'button-primary');
  assert.deepEqual(m.props.map((p) => `${p.figma}→${p.code}`), ['size→buttonSize', 'disabled→disabled', 'showLabel→label', 'labelContent→label', 'filled→params.x']);
  assert.equal(m.props[4].role, 'condition', 'a key a list joined into :params writes only when filled is on');
  assert.deepEqual(m.props[0].values, { s: 's', m: 'm', l: 'l' });
  assert.equal(codeConnectFor([m], 'other', '3621-53438'), m, 'joined by node id');
  assert.equal(codeConnectFor([m], 'buttonPrimary', null), m, 'else by the name its link carries');
});

test('the classic form: each code prop beside the Figma property it reads', () => {
  const [m] = parseConnectFile(`figma.connect(Button, 'https://www.figma.com/design/AbC/Kit?node-id=1-2', { props: { label: figma.string('Label'), size: figma.enum('Size', { Small: 'sm', Large: 'lg' }), disabled: figma.boolean('Disabled') }, example: (p) => <Button {...p} /> })`, 'Button.figma.tsx');
  assert.equal(m.nodeId, '1:2');
  assert.deepEqual(m.props.map((p) => `${p.figma}→${p.code}`), ['Label→label', 'Size→size', 'Disabled→disabled']);
  assert.deepEqual(m.props[1].values, { Small: 'sm', Large: 'lg' });
});

test('the template form read as code: a value, a condition (negated, or a comparison), an event, a fixed value, a nested tag', () => {
  const text = `// url=https://www.figma.com/design/AbC/tileOne?node-id=10-20
// component=tile-one
import figma from 'figma'
import { iconOf } from './helpers'
const revealCaption = figma.selectedInstance.getBoolean('revealCaption')
const label = figma.selectedInstance.getString('captionWords')
const tone = figma.selectedInstance.getEnum('tone', { Calm: 'calm', Loud: 'loud' })
const outlined = figma.selectedInstance.getBoolean('outlined')
const showLink = figma.selectedInstance.getBoolean('showLink')
const icon = iconOf(figma.selectedInstance, 'iconContent')
const width = figma.selectedInstance.getEnum('width', { Wide: 'wide' })
const parts = [outlined ? 'a' : ''].join(',')
export default {
  example: figma.html\`
<tile-one
  \${revealCaption && label ? \`label="\${label}"\` : ''}
  \${!revealCaption ? \`icon="\${icon}"\` : ''}
  \${tone !== 'calm' ? \`tone="\${tone}"\` : ''}
  \${tone === 'loud' ? 'shout' : ''}
  \${outlined ? 'outlined' : ''}
  \${showLink ? 'href="#"' : ''}
  \${showLink ? '@opened="go"' : ''}
  :options="{ width: '\${width}', parts: '\${parts}' }"
>
  <tile-badge \${outlined ? 'framed' : ''} />
</tile-one>\`,
}`;
  const [m] = parseConnectFile(text, 'One.figma.js');
  const say = (p) => `${p.figma}→${p.code ?? '∅'}${p.role === 'condition' ? ` if${p.negated ? ' not' : ''}${p.equals != null ? ` =${p.equals}` : ''}` : ''}${p.event ? ' event' : ''}`;
  assert.equal(m.tag, 'tile-one');
  assert.deepEqual(m.props.map(say), [
    'revealCaption→label if', 'revealCaption→icon if not',
    'captionWords→label',
    'tone→tone', 'tone→shout if =Loud',
    'outlined→outlined',
    'showLink→href if', 'showLink→opened if event',
    'iconContent→icon',
    'width→options.width',
  ], 'its own attributes only: the badge\'s framed belongs to the badge');
  assert.deepEqual(m.props.find((p) => p.figma === 'tone').values, { Calm: 'calm', Loud: 'loud' });
  assert.ok(!m.props.some((p) => p.code === 'framed'), 'an attribute of another component inside the example is not this one\'s');
});

test('a template file that reads no property still connects its component', () => {
  const [m] = parseConnectFile(`// url=https://www.figma.com/design/AbC/tileTwo?node-id=3-4
import figma from 'figma'
export default { example: figma.html\`<tile-two :rows="rows" @clicked="go" />\` }`, 'Two.figma.js');
  assert.equal(m.nodeId, '3:4'); assert.equal(m.tag, 'tile-two'); assert.deepEqual(m.props, []);
});

test('a list joined into an object prop: each key by its own conditions; a fixed true or false is the property\'s own value', () => {
  const text = `// url=https://www.figma.com/design/AbC/tileOne?node-id=1204-30551
import figma from 'figma'
const showCaption = figma.selectedInstance.getBoolean('showCaption')
const caption = figma.selectedInstance.getString('captionWords')
const pinned = figma.selectedInstance.getBoolean('pinned')
const framed = figma.selectedInstance.getBoolean('framed')
const helper = figma.selectedInstance.getString('helperWords')
const tone = figma.selectedInstance.getEnum('tone', { calm: 'calm', loud: 'loud' })
const opts = [
  showCaption && caption ? \`caption: '\${caption}'\` : '',
  pinned ? 'pinned: true' : '',
].filter(Boolean).join(', ')
export default {
  example: figma.html\`
<tile-one
  :opts="{ \${opts} }"
  \${!framed ? ':framed="false"' : ''}
  \${tone === 'loud' && helper ? \`warning="\${helper}"\` : ''}
  \${tone === 'calm' && helper ? \`note="\${helper}"\` : ''}
/>\`,
}`;
  const [m] = parseConnectFile(text, 'Tile.figma.js');
  assert.equal(m.nodeId, '1204:30551', 'a node id whose second part starts with 3 is read whole');
  const say = (p) => `${p.figma}→${p.code}:${p.role}${p.negated ? '!' : ''}`;
  const read = m.props.map(say);
  for (const x of ['captionWords→opts.caption:value', 'showCaption→opts.caption:condition', 'pinned→opts.pinned:value', 'framed→framed:value', 'helperWords→warning:value', 'helperWords→note:value'])
    assert.ok(read.includes(x), `${x} in ${read.join(', ')}`);
  assert.ok(!read.includes('pinned→opts.caption:condition'), 'one item\'s condition never reaches another item');
});

test('a condition through a local, an attribute written either way, a key of an object the branch writes', () => {
  const text = `// url=https://www.figma.com/design/AbC/tileOne?node-id=12-34
import figma from 'figma'
const kind = figma.selectedInstance.getEnum('kind', { pickable: 'pickable', still: 'still' })
const pinned = figma.selectedInstance.getBoolean('pinned')
const filled = figma.selectedInstance.getBoolean('filled')
const owner = figma.selectedInstance.getString('ownerWords')
const pickable = kind === 'pickable'
const entry = [owner ? \`owner: '\${owner}'\` : ''].filter(Boolean).join(', ')
export default {
  example: figma.html\`
<tile-one
  \${pickable ? ':pickParams="{ on: true }"' : ''}
  \${pinned ? ':place="top"' : ':place="bottom"'}
  \${filled ? \`:entries="[{ \${entry} }]"\` : ':entries="entries"'}
/>\`,
}`;
  const [m] = parseConnectFile(text, 'Tile.figma.js');
  const read = m.props.map((p) => `${p.figma}→${p.code}:${p.role}${p.equals != null ? '=' + p.equals : ''}${p.negated ? '!' : ''}`);
  for (const x of ['kind→pickParams:condition=pickable', 'pinned→place:value', 'filled→entries:value', 'ownerWords→entries.owner:value'])
    assert.ok(read.includes(x), `${x} in ${read.join(', ')}`);
  assert.ok(!read.some((x) => /^pinned→place:condition/.test(x)), 'written either way: a value it picks, not a condition');
  assert.ok(!read.some((x) => /^ownerWords→entries:condition/.test(x)), 'a property never decides the attribute it fills');
});

test('a value computed from one property is that property\'s value, marked; a value map only where its own value is written', () => {
  const text = `// url=https://www.figma.com/design/AbC/tileOne?node-id=56-78
import figma from 'figma'
const count = figma.selectedInstance.getString('countWords')
const tone = figma.selectedInstance.getEnum('tone', { Calm: 'calm', Loud: 'loud' })
const framed = figma.selectedInstance.getEnum('framed', { true: true, false: false })
const most = count && count.includes('/') ? count.split('/')[1].trim() : ''
const opts = [framed ? 'framed: true' : '', most ? \`most: \${most}\` : ''].filter(Boolean).join(', ')
export default {
  example: figma.html\`<tile-one tone="\${tone}" :opts="{ \${opts} }" />\`,
}`;
  const [m] = parseConnectFile(text, 'Tile.figma.js');
  const by = (f, c) => m.props.find((p) => p.figma === f && p.code === c);
  assert.equal(by('countWords', 'opts.most')?.derived, true);
  assert.deepEqual(by('tone', 'tone')?.values, { Calm: 'calm', Loud: 'loud' });
  assert.equal(by('framed', 'opts.framed')?.values, undefined, 'framed: true is not framed\'s value map');
});

test('the classic form: a call inside another\'s values fills the prop, the outer one decides whether it is written', () => {
  const [m] = parseConnectFile(`figma.connect(CardTile, 'https://www.figma.com/design/AbC/Kit?node-id=5-6', {
  props: {
    caption: figma.boolean('Show caption', { true: figma.string('Caption'), false: undefined }),
    hint: figma.boolean('Hide hint', { true: undefined, false: figma.string('Hint words') }),
    note: figma.enum('Kind', { Plain: undefined, 'With note': figma.string('Note') }),
    hideClose: figma.boolean('Show close', { true: false, false: true }),
    badge: figma.nestedProps('Badge', { tone: figma.enum('Tone', { Calm: 'calm' }) }),
    label: figma.string('Label, with a comma'),
  },
  example: (p) => <CardTile {...p} />,
})`, 'CardTile.figma.tsx');
  const say = (p) => `${p.figma}→${p.code}:${p.role}${p.negated ? '!' : ''}${p.equals != null ? '=' + p.equals : ''}`;
  assert.deepEqual(m.props.map(say), [
    'Caption→caption:value', 'Show caption→caption:condition',
    'Hint words→hint:value', 'Hide hint→hint:condition!',
    'Note→note:value', 'Kind→note:condition=With note',
    'Show close→hideClose:value!',
    'Badge→badge:value',
    'Label, with a comma→label:value',
  ], 'never true or false read as a prop, nor a nested instance\'s props as this one\'s');
});

test('the template form: what is written between the tags fills the default slot or a named one; another component\'s content is its own', () => {
  const text = `// url=https://www.figma.com/design/AbC/tileOne?node-id=10-20
import figma from 'figma'
const label = figma.selectedInstance.getString('Label')
const icon = figma.selectedInstance.getInstanceSwap('Icon')
const showIcon = figma.selectedInstance.getBoolean('Show icon')
const showBadge = figma.selectedInstance.getBoolean('Show badge')
const note = figma.selectedInstance.getString('Note')
const hint = figma.selectedInstance.getString('Hint')
export default {
  example: figma.html\`<tile-one><b>\${label}</b>\${showIcon ? \`<span slot="icon">\${icon}</span>\` : ''}\${showBadge ? '<tile-badge slot="badge"></tile-badge>' : ''}<tile-note>\${note}</tile-note><img alt="\${hint}"></tile-one>\`,
}`;
  const [m] = parseConnectFile(text, 'One.figma.js');
  const say = (p) => `${p.figma}→${p.code ?? '∅'}:${p.role}${p.slot ? ' slot' : ''}`;
  assert.deepEqual(m.props.map(say), ['Label→default:value slot', 'Icon→icon:value slot', 'Show icon→icon:condition slot', 'Show badge→badge:condition slot', 'Note→∅:value', 'Hint→∅:value']);
  const vue = parseConnectFile(`// url=https://www.figma.com/design/AbC/tileOne?node-id=10-20
import figma from 'figma'
const icon = figma.selectedInstance.getInstanceSwap('Icon')
const label = figma.selectedInstance.getString('Label')
export default { example: figma.code\`<TileOne><template v-slot:icon>\${icon}</template><template #default>\${label}</template></TileOne>\` }`, 'One.figma.js')[0];
  assert.deepEqual(vue.props.map(say), ['Icon→icon:value slot', 'Label→default:value slot']);
});

test('the template form with a named instance, a value function, choices and several examples is read like the long one', () => {
  const [m] = parseConnectFile(`// url=https://www.figma.com/design/KEY/?node-id=12-34
// component=Tile
import figma from 'figma';

const instance = figma.selectedInstance;

function getSize() {
  return instance.getEnum('Size', {
    Large: 'lg',
    Small: 'sm',
  });
}

function createTemplate() {
  const isSkeleton = instance.getEnum('State', { Skeleton: true });
  if (isSkeleton) {
    const size = getSize();
    return { example: figma.code\`<TileSkeleton\${figma.helpers.react.renderProp('size', size)} />\` };
  }
  const text = instance.getString('Tile text');
  const helper = instance.getBoolean('Show helper')
    ? instance.getString('Helper text')
    : undefined;
  const size = getSize();
  const icon = instance
    .getInstanceSwap('Swap icon')
    ?.executeTemplate().example;
  return {
    example: figma.code\`<Tile\${figma.helpers.react.renderProp(
      'helperText',
      helper
    )}\${figma.helpers.react.renderProp('size', size)}\${figma.helpers.react.renderProp('icon', icon)}>\${figma.helpers.react.renderChildren(text)}</Tile>\`,
  };
}
export default createTemplate();
`, 'Tile.figma.ts');
  assert.equal(m.nodeId, '12:34');
  assert.equal(m.tag, 'Tile');
  const by = (figma) => m.props.filter((p) => p.figma === figma && p.code);
  assert.deepEqual(by('Size').map((p) => [p.code, p.role, p.values]), [['size', 'value', { Large: 'lg', Small: 'sm' }]]);
  assert.deepEqual(by('Helper text').map((p) => [p.code, p.role]), [['helperText', 'value']]);
  assert.deepEqual(by('Show helper').map((p) => [p.code, p.role]), [['helperText', 'condition']]);
  assert.deepEqual(by('Swap icon').map((p) => p.code), ['icon']);
  assert.deepEqual(by('Tile text').map((p) => [p.code, p.slot]), [['default', true]]);
});

test('a component is drawn with the props its Code Connect file gives Figma\'s, in the code\'s words', async () => {
  const { asCode } = await import('../lib/component-harness.mjs');
  const connect = [
    { figma: 'Style', code: 'kind', kind: 'enum', role: 'value', values: { Primary: 'primary', Quiet: 'quiet' } },
    { figma: 'Size', code: 'size', kind: 'enum', role: 'value', values: { Large: 'lg', Small: 'sm' } },
    { figma: 'State', code: 'invalid', kind: 'enum', role: 'value', values: { Error: 'true' } },
    { figma: 'State', code: 'invalidText', kind: 'enum', role: 'condition', values: { Error: 'true' } },
    { figma: 'Error text', code: 'invalidText', kind: 'string', role: 'value' },
    { figma: 'Tile text', code: 'default', kind: 'string', role: 'value', slot: true },
  ];
  const api = { props: { kind: { options: ['primary', 'quiet'] }, size: { options: ['sm', 'lg'] }, invalid: { type: 'boolean' }, invalidText: {}, renderIcon: { holds: { kind: 'component' } } } };
  const figma = { Style: 'Primary', style: 'Primary', Size: 'Large', size: 'Large', State: 'Enabled', state: 'Enabled', 'Error text': 'Wrong', errorText: 'Wrong', 'Tile text': 'Hello', tileText: 'Hello', Icon: true, icon: true };
  assert.deepEqual(asCode(figma, api, connect, { children: true }), { kind: 'primary', size: 'lg', children: 'Hello' });
  assert.deepEqual(asCode({ ...figma, State: 'Error', state: 'Error' }, api, connect), { kind: 'primary', size: 'lg', invalid: true, invalidText: 'Wrong' });
  assert.equal(asCode({ ...figma, size: 'sm' }, api, connect).size, 'sm', 'a case that says it in the code\'s own words is left so');
});

test('a component named as an HTML element is still one, and a part of the example written apart is read in it', () => {
  const [m] = parseConnectFile(`// url=https://www.figma.com/design/KEY/?node-id=5-6
// component=Link
import figma from 'figma';
const instance = figma.selectedInstance;
const words = instance.getString('Words');
const note = instance.getBoolean('Has note') ? instance.getString('Note') : undefined;
const body = figma.code\`\${figma.helpers.react.renderChildren(words)}\${note ? figma.code\` \${figma.helpers.react.renderChildren(note)}\` : ''}\`;
export default { example: figma.code\`<Link href="#">
  \${body}
</Link>\` };
`, 'Link.figma.ts');
  assert.equal(m.tag, 'Link');
  const of = (figma, role) => m.props.some((p) => p.figma === figma && p.code === 'default' && p.slot && p.role === role);
  assert.ok(of('Words', 'value') && of('Note', 'value') && of('Has note', 'condition'), JSON.stringify(m.props));
});

test('a helper by its own name, a tag chosen between two and an arrow in an attribute are read', () => {
  const [m] = parseConnectFile(`// url=https://www.figma.com/design/KEY/?node-id=7-8
// component=Tile
import figma from 'figma';
const instance = figma.selectedInstance;
const { renderProp } = figma.helpers.react;
const wide = instance.getEnum('Wide', { True: true });
const words = instance.getString('Words');
const size = instance.getEnum('Size', { Large: 'lg' });
const tag = wide ? 'WideTile' : 'Tile';
export default { example: figma.code\`<\${tag} items={[{ id: 'a' }]} name={(item) => (item ? item.text : '')}\${renderProp('words', words)}\${renderProp('size', size)} />\` };
`, 'Tile.figma.ts');
  assert.equal(m.tag, 'Tile');
  assert.deepEqual(m.props.filter((p) => p.role === 'value' && p.code).map((p) => [p.figma, p.code]), [['Words', 'words'], ['Size', 'size']]);
});

test('what an example writes the same for every case is given to the component drawn', async () => {
  const { literalProps } = await import('../lib/code-connect-map.mjs');
  const text = "example: figma.code`<Panel open label=\"Actions\" rows={3} items={[{ id: 'a', text: 'One' }]} onClose={() => {}} title={${title}} ${figma.helpers.react.renderProp('size', size)} wide>\n <Row dense />\n</Panel>`";
  assert.deepEqual(literalProps(text, 'Panel'), { open: true, label: 'Actions', rows: 3, items: [{ id: 'a', text: 'One' }], wide: true }, 'a handler and what Figma gives are left out, and so is what it holds');
  assert.deepEqual(literalProps(text, 'Pan'), {});
});

test('a condition that picks between two fixed texts gives each side its own words, never the on or off itself', () => {
  const prop = (name, value) => "${figma.helpers.react.renderProp('" + name + "', " + value + ')}';
  const text = ['// url=https://www.figma.com/design/AbC/tileMenu?node-id=1-2', "import figma from 'figma'", "const open = figma.selectedInstance.getBoolean('open')",
    'export default { example: figma.code`<TileMenu' + prop('label', "open ? 'Close menu' : 'Open menu'") + prop('isOpen', 'open') + ' />` }'].join('\n');
  const of = (code) => parseConnectFile(text, 'tileMenu.figma.ts').flatMap((m) => m.props).find((x) => x.code === code);
  assert.deepEqual(of('label').values, { true: 'Close menu', false: 'Open menu' });
  assert.equal(of('isOpen').values, undefined, 'the on or off itself, where the code takes it');
});

test('in a copy of the Figma file, whose ids are its own, a component is found by its words, and only when one alone has them', () => {
  const map = (id) => ({ id, tag: id, nodeId: '1:2', slug: null, props: [] });
  assert.equal(codeConnectFor([map('OpenShelf'), map('Shelf')], 'Shelf - Open', '9:9')?.id, 'OpenShelf');
  assert.equal(codeConnectFor([map('OpenShelf'), map('OpenShelf')], 'Shelf - Open', '9:9'), null);
  assert.equal(codeConnectFor([map('OpenShelf')], 'Shelf - Closed', '9:9'), null);
});

test('attributes written by functions of a file it imports are read as the attributes they write', () => {
  const helpers = `import figma from 'figma';
export function yes(name: string, value: unknown) {
  return value === true ? figma.code\` \${name}\` : null;
}

export function text(name: string, value: unknown) {
  if (typeof value !== 'string') {
    return null;
  }

  const safe = value.replaceAll('&', '&amp;').replaceAll('"', '&quot;');

  return figma.code\` \${name}="\${safe}"\`;
}
`;
  const file = `// url=https://www.figma.com/design/x/?node-id=1-2
// component=acme-tile
import figma from 'figma';
import {
  yes,
  text,
} from '../writers';

const instance = figma.selectedInstance;
const size = instance.getEnum('Size', { Large: 'lg', Small: 'sm' });
const off = instance.getEnum('State', {
  Disabled: true,
});
const wrong = instance.getEnum('State', { Error: true });
const wrongText = wrong ? instance.getString('Error text') : undefined;
const hideTitle = !instance.getBoolean('Show title');

export default {
  example: figma.code\`<acme-tile\${text(
    'size',
    size
  )}\${yes('disabled', off)}\${yes('hide-title', hideTitle)}\${text('error-text', wrongText)}></acme-tile>\`,
};
`;
  const asked = [];
  const [{ props }] = parseConnectFile(file, 'tile.figma.ts', { read: (p) => { asked.push(p); return helpers; } });
  assert.deepEqual(asked, ['../writers']);
  const at = (figma, code) => props.find((p) => p.figma === figma && p.code === code);
  assert.deepEqual(at('Size', 'size')?.values, { Large: 'lg', Small: 'sm' });
  assert.deepEqual([at('State', 'disabled')?.role, at('State', 'disabled')?.values], ['value', { Disabled: 'true' }]);
  assert.equal(at('Show title', 'hideTitle')?.negated, true);
  assert.equal(at('Error text', 'errorText')?.role, 'value');
  assert.equal(at('State', 'errorText')?.role, 'condition', 'the state decides whether the words are written, and is never the words');
  // With the imported file out of reach, the same file is read as before, and nothing fails.
  assert.equal(parseConnectFile(file, 'tile.figma.ts')[0].props.some((p) => p.code), false);
});

test('the template form: a yes or a no per option, written bare, and a condition that holds on its yeses alone', () => {
  const [m] = parseConnectFile(`// url=https://www.figma.com/design/AbC/tileOne?node-id=56-79
import figma from 'figma'
const inline = figma.selectedInstance.getEnum('Look', { Inline: true, Alone: false })
const starred = figma.selectedInstance.getEnum('Mark', { Star: true, Plain: false })
export default {
  example: figma.html\`<tile-one \${inline ? 'inline' : ''}>\${starred ? figma.html\`<b slot="mark"></b>\` : ''}</tile-one>\`,
}`, 'Tile.figma.js');
  assert.deepEqual(m.props.find((p) => p.code === 'inline')?.values, { Inline: 'true', Alone: 'false' });
  assert.deepEqual(m.props.find((p) => p.code === 'mark')?.values, { Star: 'true' });
});

test('a yes or no that gives words, or one of two examples, decides them: it is never the words itself', async () => {
  const { readTemplateForm } = await import('../lib/code-connect-template.mjs');
  const { props } = readTemplateForm([
    'const instance = figma.selectedInstance;',
    'const heading = instance.getBoolean(\'Heading\', { true: instance.getString(\'Heading text\'), false: \'\' });',
    'const bare = instance.getBoolean(\'Show label\', { true: false, false: true });',
    'const shown = instance.getEnum(\'Show state\', { True: true });',
    'const words = shown ? instance.getString(\'State text\') : undefined;',
    'const { renderProp } = figma.helpers.react;',
    'export default { example: figma.code`<Tile${renderProp(\'heading\', heading)}${renderProp(\'hideLabel\', bare)}${shown ? figma.code`${renderProp(\'onText\', words)}${renderProp(\'offText\', words)}` : figma.code` onText="" offText=""`} />` };',
  ].join('\n'), 'Tile');
  const of = (f) => props.filter((p) => p.figma === f).map((p) => [p.code, p.role, !!p.negated]);
  assert.deepEqual(of('Heading'), [['heading', 'condition', false]]);
  assert.deepEqual(of('Heading text'), [['heading', 'value', false]]);
  assert.deepEqual(of('Show label'), [['hideLabel', 'value', true]]);
  assert.deepEqual(of('Show state'), [['onText', 'condition', false], ['offText', 'condition', false]]);
  assert.deepEqual(of('State text'), [['onText', 'value', false], ['offText', 'value', false]]);
});

test('a property whose value another one chooses is read with both, in either form, and given to the code as the two say', async () => {
  const { asCode } = await import('../lib/component-harness.mjs');
  const files = { template: `// url=https://www.figma.com/design/x/?node-id=1-2
// component=Tip
import figma from 'figma';
const instance = figma.selectedInstance;
const align = instance.getEnum('Position', {
  Top: instance.getEnum('Alignment', { Start: 'top-start', Center: 'top', End: 'top-end' }),
  Left: 'left',
});
export default { id: 'Tip', example: figma.code\`<><TipLabel>Label</TipLabel><Tip align="\${align}"><b>Words</b></Tip></>\` };`,
  classic: `figma.connect(Tip, 'https://www.figma.com/design/x/?node-id=1-2', { props: { align: figma.enum('Position', { Top: figma.enum('Alignment', { Start: 'top-start', Center: 'top', End: 'top-end' }), Left: 'left' }) }, example: ({ align }) => <Tip align={align} /> })` };
  for (const [form, text] of Object.entries(files)) {
    const [m] = parseConnectFile(text, 'Tip.figma.ts');
    assert.equal(m.tag, 'Tip', `${form}: the component the file is for, never the label written before it`);
    const p = m.props.find((x) => x.code === 'align');
    assert.deepEqual([p.figma, p.values, p.by], ['Position', { Top: 'top', Left: 'left' }, { figma: 'Alignment', values: { Top: { Start: 'top-start', Center: 'top', End: 'top-end' } } }], form);
    const api = { props: { align: { options: ['top', 'top-start', 'top-end', 'left'] } } };
    assert.deepEqual(asCode({ Position: 'Top', Alignment: 'End' }, api, m.props), { align: 'top-end' });
    assert.deepEqual(asCode({ Position: 'Left', Alignment: 'End' }, api, m.props), { align: 'left' });
  }
});

test('two contents of one place keep the conditions apart: the words are not lost while what is swapped in is off', async () => {
  const { asCode } = await import('../lib/component-harness.mjs');
  const [m] = parseConnectFile(`// url=https://www.figma.com/design/KEY/?node-id=5-7
// component=Shelf
import figma from 'figma';
const inside = figma.selectedInstance.getBoolean('Slot', { true: figma.selectedInstance.getInstanceSwap('Swap slot')?.executeTemplate().example });
const text = figma.selectedInstance.getBoolean('Show text', { true: figma.selectedInstance.getString('Shelf text') });
export default { id: 'Shelf', example: figma.code\`<Shelf>\${figma.helpers.react.renderChildren(text)}\${figma.helpers.react.renderChildren(inside)}</Shelf>\` };
`, 'Shelf.figma.ts');
  const conds = m.props.filter((p) => p.role === 'condition');
  assert.deepEqual(conds.map((c) => [c.figma, c.of]).sort(), [['Show text', ['Shelf text']], ['Slot', ['Swap slot']]]);
  assert.equal(asCode({ Slot: false, 'Show text': true, 'Shelf text': 'Hello' }, { props: { children: {} } }, m.props, { children: true }).children, 'Hello');
  assert.equal(asCode({ Slot: true, 'Show text': false, 'Shelf text': 'Hello' }, { props: { children: {} } }, m.props, { children: true }).children, undefined);
});

test('words written while a property is on, or off, are read with the property, by a variable of their own too', () => {
  const [m] = parseConnectFile(`// url=https://www.figma.com/design/KEY/?node-id=9-1
// component=Shelf
import figma from 'figma';
const instance = figma.selectedInstance;
const layout = instance.getBoolean('Wide') ? 'row' : undefined;
const edge = instance.getBoolean('Framed', { false: 'none' });
export default { example: figma.code\`<Shelf\${figma.helpers.react.renderProp('layout', layout)}\${figma.helpers.react.renderProp('edge', edge)} />\` };
`, 'Shelf.figma.ts');
  assert.deepEqual(m.props, [
    { figma: 'Wide', kind: 'boolean', code: 'layout', role: 'condition', fixed: 'row' },
    { figma: 'Framed', kind: 'boolean', code: 'edge', role: 'condition', negated: true, fixed: 'none' },
  ]);
});

test('a comment after a value ends it, so its options are read whole', () => {
  const [m] = parseConnectFile(`// url=https://www.figma.com/design/KEY/?node-id=9-3
// component=shelf
import figma from 'figma'
const edge = figma.selectedInstance.getEnum('Side', {
  Up: 'top',
  Down: 'bottom',
})

/* A note about what follows, with (words) in it. */
const other = 1
export default { example: figma.html\`<acme-shelf \${edge !== 'top' ? \`edge="\${edge}"\` : ''} />\` }
`, 'Shelf.figma.js');
  assert.deepEqual(m.props, [{ figma: 'Side', kind: 'enum', values: { Up: 'top', Down: 'bottom' }, code: 'edge', role: 'value' }]);
});

test('a bound attribute names a variable of whoever writes it, never words to give the component', () => {
  const [m] = parseConnectFile(`// url=https://www.figma.com/design/KEY/?node-id=9-2
// component=shelf
import figma from 'figma'
const more = figma.selectedInstance.getBoolean('More')
export default { example: figma.html\`<acme-shelf \${more ? ':busy="busy"' : ''} \${more ? 'edge="none"' : ''} \${more ? ':side="\\'left\\'"' : ''} />\` }
`, 'Shelf.figma.js');
  const of = (code) => m.props.find((p) => p.code === code);
  assert.deepEqual([of('busy').bound, of('busy').fixed], [true, undefined]);
  assert.deepEqual([of('edge').bound, of('edge').fixed], [undefined, 'none']);
  assert.deepEqual([of('side')?.bound, of('side')?.fixed], [undefined, 'left']);
});

test('what an example writes on a component inside it is read apart, by that component, and never as the outer one\'s own', () => {
  const [m] = parseConnectFile(`// url=https://www.figma.com/design/abc/?node-id=1-2
// component=acme-date
import figma from 'figma';
const instance = figma.selectedInstance;
const size = instance.getEnum('Size', { Large: 'lg', Small: 'sm' });
const label = instance.getString('Field words');
const readonly = instance.getBoolean('Read-only');
export default { example: figma.code\`<acme-date \${readonly ? 'readonly' : ''}><acme-date-field size="\${size}" field-words="\${label}"></acme-date-field></acme-date>\` };
`, 'date.figma.ts');
  assert.deepEqual(m.parts.map((p) => [p.figma, p.part, p.code, p.role]), [['Size', 'acme-date-field', 'size', 'value'], ['Field words', 'acme-date-field', 'fieldWords', 'value']]);
  assert.deepEqual(m.parts[0].values, { Large: 'lg', Small: 'sm' });
  assert.deepEqual(m.props.filter((p) => p.code).map((p) => [p.figma, p.code]), [['Read-only', 'readonly']]);
});
