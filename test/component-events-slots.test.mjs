// What a component's events carry and what its scoped slots hand their content, read from its source, so a contract
// can state both (component-source.mjs extractEventPayloads, extractSlotProps).
import { extractEventPayloads, extractSlotProps, textComponentApi } from '../lib/component-source.mjs';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tempDir } from './helpers.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

test('each event with what the code passes it, once each; one sent with nothing has no payload', () => {
  const text = `<script setup>
const emit = defineEmits(['picked', 'closed', 'moved'])
const pick = (row) => { emit('picked', row.id) }
const pickAgain = (row) => emit('picked', row.id)
const close = () => emit('closed')
const move = (i) => emit('moved', { index: i, item: items[i] })
const moveBack = () => emit('moved', previous)
</script>`;
  assert.deepEqual(extractEventPayloads(text), { picked: ['row.id'], moved: ['{ index: i, item: items[i] }', 'previous'] });
});

test('each scoped slot with the props it hands its content; a slot with none is left out', () => {
  const text = `<template>
  <div>
    <slot name="row" :item="row" :index="i" />
    <slot name="footer" />
    <slot :open="isOpen"></slot>
    <slot :name="'dyn-' + key" :x="1" />
  </div>
</template>`;
  assert.deepEqual(extractSlotProps(text), { row: ['item', 'index'], default: ['open'] });
});

test('a default slot beside named ones, a slot named by an expression, and props behind comments are all read', async () => {
  const { extractSlots, textComponentApi } = await import('../lib/component-source.mjs');
  const both = extractSlots('<template><div v-if="$slots.default"><slot/></div><slot name="trailing"/><slot :name="`row-${item.id}`"/></template>');
  assert.deepEqual([...both.named], ['trailing', 'row-${item.id}']);
  assert.equal(both.hasDefault, true);
  assert.equal(extractSlots('<template><slot name="top"/></template><script>const n = item.children</script>').hasDefault, false, 'item.children is data, not a slot');
  const vue = `<script setup>
defineProps({
  pinned: Boolean, /* stays open after a pick (or a second pick, when ranged) */
  tileName: String,
  // the label shown, can contain a } or a ,
  caption: { type: String, default: '}, x' },
  /* preview only */
  muted: Boolean
})
</script>`;
  assert.deepEqual(Object.keys(textComponentApi('Tile.vue', vue).props), ['pinned', 'tileName', 'caption', 'muted']);
});

test('a default the code builds is kept as its expression; a comment describing a shape gives no options', async () => {
  const { textComponentApi } = await import('../lib/component-source.mjs');
  const vue = `<script setup>
/** @ranges {Object} the ranges per kind; expects { kind: [min, max] }
@size {String} the size, can be [s, m(default)] */
defineProps({
  ranges: { type: Object, default: () => { return { calm: [0, 40] } } },
  size: { type: String, default: 'm' },
  count: { type: Number, default: 3 },
  wait: { type: [String, Number], default: 3000 },
})
</script>`;
  const p = textComponentApi('Tile.vue', vue).props;
  assert.equal(p.ranges.defaultExpression, '() => { return { calm: [0, 40] } }');
  assert.equal(p.ranges.options, undefined, '[min, max] describes the shape, it lists no values');
  assert.match(p.ranges.description, /\{ kind: \[min, max\] \}/);
  assert.deepEqual([p.size.default, p.size.options, p.size.defaultExpression], ['m', ['s', 'm'], undefined]);
  assert.equal(p.wait.default, 3000, 'a number written as a number stays one');
});

test('a component that hands another all it is given takes what that one takes, but for what it sets itself', () => {
  const dir = tempDir('hands-on-'), put = (f, t) => { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), t); return join(dir, f); };
  const api = (f) => textComponentApi(f, readFileSync(f, 'utf8')), names = (a) => Object.keys(a.props).sort();
  put('Tile/Tile.tsx', "import React from 'react';\nexport interface TileProps { kind?: 'plain' | 'danger'; wide?: boolean; onPick?: () => void; children?: React.ReactNode }\nconst Tile = ({ kind = 'plain', wide = false, onPick, children }: TileProps) => <button className={kind} onClick={onPick}>{children}</button>;\nexport default Tile;\n");
  put('Tile/index.ts', "import Tile from './Tile';\nexport default Tile;\nexport { Tile };\nexport * from './Tile';\n");
  // Set after all it is given: nobody can change it. Set before: it starts there.
  const danger = api(put('DangerTile.tsx', "import React from 'react';\nimport Tile, { TileProps } from './Tile';\nconst DangerTile = (props: TileProps) => <Tile {...props} kind=\"danger\" />;\nexport default DangerTile;\n"));
  assert.ok(!('kind' in danger.props)); assert.deepEqual(danger.props.wide.type, 'boolean'); assert.equal(danger.slots.default, true); assert.ok(danger.events.includes('onPick'));
  const loud = api(put('LoudTile.tsx', "import React from 'react';\nimport { Tile } from './Tile';\nexport const LoudTile = React.forwardRef((props, ref) => (\n  <Tile ref={ref} kind=\"danger\" {...props} />\n));\n"));
  assert.equal(loud.props.kind.default, 'danger'); assert.deepEqual(loud.props.kind.options, ['plain', 'danger']);
  // One of a package, one that draws more than that one, and one given only some of it, say what they say themselves.
  for (const t of ["import { Tile } from 'shelf';\nexport const Far = (props) => <Tile {...props} />;", "import { Tile } from './Tile';\nexport const More = (props) => props.a ? null : (<div><Tile {...props} /></div>);", "import { Tile } from './Tile';\nexport const Some = ({ a }) => { const own = { a }; return <Tile {...own} />; };"]) assert.ok(!api(put('Other.tsx', t)).slots.default, t);
  put('Shelf.vue', "<script setup>defineProps({ kind: { type: String, default: 'plain' }, wide: Boolean })</script>\n<template><div :class=\"kind\"><slot /></div></template>");
  const vue = api(put('DangerShelf.vue', "<script setup>\nimport Shelf from './Shelf.vue';\n</script>\n<template>\n  <Shelf v-bind=\"$attrs\" kind=\"danger\"><slot /></Shelf>\n</template>"));
  assert.deepEqual(names(vue), ['wide']); assert.equal(vue.slots.default, true);
  assert.deepEqual(names(api(put('NearShelf.vue', "<script setup>\nimport Shelf from './Shelf.vue';\n</script>\n<template><Shelf kind=\"danger\"><slot /></Shelf><p v-bind=\"$attrs\" /></template>"))), []);
  // Two that hand on to each other end.
  put('A.tsx', "import B from './B';\nexport default function A(props) { return <B {...props} />; }"); assert.deepEqual(api(put('B.tsx', "import A from './A';\nexport default function B(props) { return <A {...props} />; }")).props, {});
});
