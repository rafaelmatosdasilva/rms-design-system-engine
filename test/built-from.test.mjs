// built-from.test.mjs - what a component is built from, read from its own code: the same answer in Vue, React, Angular,
// Lit and a plain custom element, nothing counted that places nothing, and a gap said where a file cannot be read whole.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { builtFromReader, builtFromAll, namesPlaced, classesDrawn, codeOf } from '../lib/built-from.mjs';
import { SYSTEMS, vue, lit, ng } from './fixtures/built-from.mjs';
import { tempDir } from './helpers.mjs';

const stem = (f) => f.split('/').pop().replace(/(\.component)?\.\w+$/, '');
// files: { path: text } · names: { path: name } where a file's name is not the component's, or null for one the system
// does not list. → (name) => { uses, unread }
const project = (files) => {
  const dir = tempDir('built-from-');
  for (const [f, t] of Object.entries({ 'package.json': '{"name":"acme-ds"}', ...files })) { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), t); }
  return dir;
};
function reader(files, { names = {}, extra = [] } = {}) {
  const dir = project(files);
  const components = Object.keys(files).filter((f) => /^src\/.*\.(vue|jsx|tsx|ts|js)$/.test(f) && names[f] !== null).flatMap((file) => [names[file] ?? stem(file)].flat().map((name) => ({ name, file })));
  const r = builtFromReader(dir, {}, { components: [...components, ...extra] });
  return (n) => r.of(n);
}
const uses = (of, n) => { const r = of(n); assert.equal(r.unread, null, `${n}: ${r.unread}`); return [...r.uses].sort(); };

// The same small system in each framework (fixtures/built-from.mjs).
const GONE = { Vue: ['badge'], React: ['badge'] };
for (const [fw, { files, names }] of Object.entries(SYSTEMS)) {
  test(`${fw}: what a component places is what it is built from, under any name it brings it in by`, () => {
    const of = reader(files, { names });
    assert.deepEqual(uses(of, 'card'), ['badge', 'button']);
    assert.deepEqual(uses(of, 'toolbar'), ['button']);
    assert.deepEqual(uses(of, 'list'), ['listRow']);
    assert.deepEqual(uses(of, 'listRow'), []);
  });
  test(`${fw}: one whose code cannot be read whole says why, beside what was read`, () => {
    const r = reader(files, { names })('gone');
    assert.deepEqual(r.uses, GONE[fw] ?? []);
    assert.ok(r.unread, 'why it may be short');
  });
  test(`${fw}: a browser's element, a comment, a string, an import nothing uses and a name that begins with another's are not parts of it`, () => {
    assert.deepEqual(uses(reader(files, { names }), 'menu'), []);
  });
}

test('a component handed on as a value is one it is built from; its type, a comparison and an export are not', () => {
  const B = 'export const Badge = () => <b />;\nexport type BadgeProps = { tone?: string };\nexport const BADGE_TONES = [1];\nexport const BadgeTones = { a: 1 };\n';
  const of = reader({
    'src/Badge.tsx': B, 'src/Button.tsx': 'export function Button() { return <button />; }\n',
    'src/Make.tsx': "import { createElement } from 'react';\nimport { Badge } from './Badge';\nexport const Make = () => createElement(Badge, null);\n",
    'src/As.tsx': "import { Badge } from './Badge';\nimport { Button } from './Button';\nexport const As = ({ as: Tag = Button }: { as?: any }) => <Tag icon={Badge} />;\n",
    'src/Map.tsx': "import { Badge } from './Badge';\nimport { Button } from './Button';\nconst KIND = { badge: Badge, button: Button };\nexport function Map({ kind }: { kind: 'badge' | 'button' }) { const Tag = KIND[kind]; return <Tag />; }\n",
    'src/Types.tsx': "import type { ComponentProps } from 'react';\nimport { Badge, BadgeProps, BADGE_TONES, BadgeTones } from './Badge';\nexport { Badge } from './Badge';\ntype Own = BadgeProps & { x: ComponentProps<typeof Badge> };\ninterface More { badge?: BadgeProps; }\nexport const Types = ({ x, tone = BadgeTones.a }: Own & More) => { const list: Array<Badge> = []; const r = useRef<Badge>(null); return <i title={BADGE_TONES}>{x < 3 ? list : r}</i>; };\nTypes.Badge = Badge;\n",
    'src/Lazy.tsx': "import { lazy } from 'react';\nconst Later = lazy(() => import('./Badge'));\nexport const Lazy = () => <Later />;\n",
  });
  assert.deepEqual(uses(of, 'Make'), ['Badge']);
  assert.deepEqual(uses(of, 'As'), ['Badge', 'Button']);
  assert.deepEqual(uses(of, 'Map'), ['Badge', 'Button']);
  assert.deepEqual(uses(of, 'Types'), []);
  assert.deepEqual(uses(of, 'Lazy'), ['Badge']);
});

test('Vue: a component drawn by :is, one registered for the whole app, and one only registered', () => {
  const of = reader({
    'src/XBadge.vue': vue('<b />'), 'src/XButton.vue': vue('<button />'),
    'src/XIs.vue': vue('<component :is="on ? XBadge : \'button\'" />', "import XBadge from './XBadge.vue';\ndefineProps({ on: Boolean });"),
    'src/XGlobal.vue': vue('<div><x-badge /><XButton /></div>'),
    'src/XMade.vue': "<script>\nimport { h } from 'vue';\nimport XBadge from './XBadge.vue';\nexport default { render() { return h(XBadge); } };\n</script>\n",
    'src/XOnly.vue': "<script>\nimport XBadge from './XBadge.vue';\nexport default { components: { XBadge } };\n</script>\n<template><i /></template>\n",
    'src/XApart.vue': '<template src="./apart.html"></template>\n<script src="./apart.js"></script>\n',
    'src/apart.html': '<div><Mark /></div>', 'src/apart.js': "import Mark from './XBadge.vue';\n",
  }, { names: { 'src/apart.js': null } });
  assert.deepEqual(uses(of, 'XIs'), ['XBadge']);
  assert.deepEqual(uses(of, 'XGlobal'), ['XBadge', 'XButton']);
  assert.deepEqual(uses(of, 'XMade'), ['XBadge']);
  assert.deepEqual(uses(of, 'XOnly'), []);
  assert.deepEqual(uses(of, 'XApart'), ['XBadge']);
});

test('Angular: an attribute selector counts only where the component is brought in, unless the list names another list', () => {
  const badge = ng('[xBadge], x-badge:not([plain])', 'XBadgeComponent', '<ng-content></ng-content>');
  const head = "import { XBadgeComponent } from './x-badge.component';";
  const of = reader({
    'src/x-badge.component.ts': badge,
    'src/a.component.ts': ng('x-a', 'A', '<i xBadge></i>', { head, imports: 'XBadgeComponent' }),
    'src/b.component.ts': ng('x-b', 'B', '<i xBadge></i>', { imports: '' }).replace("template:", 'imports: [], template:'),
    'src/c.component.ts': ng('x-c', 'C', '<i xBadge></i>', { head: "import { SHARED } from './shared';", imports: '...SHARED' }),
    'src/shared.ts': `${head}\nexport const SHARED = [XBadgeComponent];\n`,
  }, { names: { 'src/shared.ts': null } });
  assert.deepEqual(uses(of, 'a'), ['x-badge']);
  assert.deepEqual(uses(of, 'b'), []);
  assert.deepEqual(uses(of, 'c'), ['x-badge']);
});

test('Web Components: a tag registered in the file beside it, a registry of its own, and a template it inherits', () => {
  const of = reader({
    'src/badge.component.ts': "import { LitElement, html } from 'lit';\nexport class Badge extends LitElement { render() { return html`<b></b>`; } }\n",
    'src/badge.ts': "import { Badge } from './badge.component.js';\ncustomElements.define('x-badge', Badge);\n",
    'src/x-card.ts': lit('x-card', 'XCard', '<x-badge></x-badge>'),
    'src/x-tile.ts': "import { XCard } from './x-card.js';\nexport class XTile extends XCard {}\ncustomElements.define('x-tile', XTile);\n",
    'src/x-own.ts': lit('x-own', 'XOwn', '<my-mark></my-mark>', "import { Badge } from './badge.component.js';", "static scopedElements = { 'my-mark': Badge };"),
  }, { names: { 'src/badge.ts': null, 'src/badge.component.ts': 'badge' } });
  assert.deepEqual(uses(of, 'x-card'), ['badge']);
  assert.deepEqual(uses(of, 'x-tile'), ['badge']);
  assert.deepEqual(uses(of, 'x-own'), ['badge']);
});

test('a published Web Component is read as its source is: Lit\'s html brought in under a short name', () => {
  const packed = (tag, cls, body, head = '') => `import { css as c, html as l } from "lit";\n${head}\nclass ${cls} extends HTMLElement {\n  render() { return ${body}; }\n}\ncustomElements.get("${tag}") === void 0 && customElements.define("${tag}", ${cls});\nexport { ${cls} as X };\n`;
  const of = reader({
    'src/x-badge.js': packed('x-badge', 'b', 'l`<b></b>`'), 'src/x-button.js': packed('x-button', 'n', 'l`<button></button>`'),
    'src/x-card.js': packed('x-card', 'i', 'this.open ? l`<div><x-badge></x-badge></div>` : l`<p>${l`<x-button></x-button>`}</p>`', 'import "./x-badge.js";\nimport "./x-button.js";'),
    // A name of its own that ends in the same letter, and a string of another kind, are no template.
    'src/x-note.js': packed('x-note', 'o', 'l`<p>${this.label`<x-badge></x-badge>`}</p>`', 'import "./x-badge.js";'),
  });
  assert.deepEqual(uses(of, 'x-card'), ['x-badge', 'x-button']);
  assert.deepEqual(uses(of, 'x-note'), []);
});

test('several components in one file: each is built from what its own code places', () => {
  const of = reader({
    'src/Badge.jsx': 'export const Badge = () => <b />;\n', 'src/Button.jsx': 'export const Button = () => <button />;\n',
    'src/Card.jsx': "import { Badge } from './Badge';\nimport { Button } from './Button';\nconst Mark = () => <Badge />;\nexport function Card() { return <div><CardHeader /><Button /></div>; }\nexport function CardHeader() { return <header><Mark /></header>; }\n",
  }, { names: { 'src/Card.jsx': ['Card', 'CardHeader'] } });
  assert.deepEqual(uses(of, 'Card'), ['Button', 'CardHeader']);
  assert.deepEqual(uses(of, 'CardHeader'), ['Badge']);
});

test('a class of another component on an element inside it counts, unless its own file styles it or it is its own root', () => {
  const of = reader({
    'src/XBadge.vue': vue('<b class="x-badge" />'), 'src/XFlex.vue': vue('<b class="flex" />'),
    'src/XCard.vue': vue('<div class="flex"><i class="x-badge flex" /></div>'),
    'src/XOwn.vue': vue('<div><i class="x-badge" /></div>') + '<style scoped>.x-badge { color: red; }</style>\n',
    'src/XCount.vue': vue('<b class="x-badge x-badge--count" />'),
  }, { extra: [{ name: 'title', file: null, cls: '.title' }] });
  assert.deepEqual(uses(of, 'XCard'), ['XBadge']);
  assert.deepEqual(uses(of, 'XOwn'), []);
  assert.deepEqual(uses(of, 'XCount'), []);
  assert.equal(of('title'), null, 'one with no file is not read here');
});

test('a file or a template that cannot be read whole is said, beside what was read', () => {
  const of = reader({
    'src/XBadge.vue': vue('<b />'),
    'src/XGone.vue': vue('<div><XBadge /><XLost /></div>', "import XBadge from './XBadge.vue';\nimport XLost from './XLost.vue';\nimport Pic from './pic.svg';\nimport { Other } from 'some-package';"),
    'src/XPkg.vue': vue('<div><Other /><Pic /></div>', "import Pic from './pic.svg';\nimport { Other } from 'some-package';"),
    'src/XBy.vue': "<script setup>\nimport { resolveComponent } from 'vue';\nconst props = defineProps(['of']);\nconst C = resolveComponent(props.of);\n</script>\n<template><component :is=\"C\" /></template>\n",
    'src/XTpl.vue': '<template src="./none.html"></template>\n',
    'src/ng.component.ts': ng('x-ng', 'Ng', null, { url: './none.html' }),
    'src/x-far.ts': "import { Base } from 'far-elements';\nexport class XFar extends Base {}\ncustomElements.define('x-far', XFar);\n",
  }, { extra: [{ name: 'missing', file: 'src/Missing.vue' }] });
  assert.deepEqual(of('XGone').uses, ['XBadge']);
  assert.match(of('XGone').unread, /XLost.*leads to no file/);
  assert.equal(of('XPkg').unread, null, 'a package or a picture is not a gap');
  assert.match(of('XBy').unread, /only known when it runs/);
  assert.match(of('XTpl').unread, /its template file \(\.\/none\.html\) cannot be read/);
  assert.match(of('ng').unread, /its template file \(\.\/none\.html\) cannot be read/);
  assert.match(of('x-far').unread, /its template comes from Base/);
  assert.equal(of('missing').unread, 'its file cannot be read');
});

test('a text with no project at hand: its tags and imports, by name, a prefix aside', () => {
  const names = ['button', 'badge', 'iconButton', 'icon'];
  assert.deepEqual(namesPlaced('a.jsx', "import { Button as B, Badge } from '@acme/ds';\n// <Icon />\nexport const A = () => <B><button /></B>;", names), ['button']);
  assert.deepEqual(namesPlaced('a.vue', '<template><acme-icon-button label="x" /><acme-iconish /><button /></template>', names), ['iconButton']);
  assert.deepEqual(namesPlaced('a.ts', lit('x-a', 'XA', '<acme-badge></acme-badge>'), names), ['badge']);
});

test('drawn markup: the classes of the others in it, its own parts and itself left out', () => {
  const list = [{ name: 'card', cls: '.card' }, { name: 'cardHeader', cls: '.card-header' }, { name: 'badge', cls: '.badge' }];
  assert.deepEqual(classesDrawn('<div class="card"><div class="card-header"></div><b class="badge"></b><i class="badged"></i></div>', '.card', list, 'card'), ['badge']);
});

test('a script is read as code: words, comments and types open nothing', () => {
  const t = "const re = /[/'\"]<A>/; // <B />\nconst a = x <y && z; const f = <T,>(v: T) => v;\nexport const C = () => <p>It's <b>{/* <D /> */ '<E />'}</b> <F g={h<I>()} /></p>;";
  const out = codeOf(t, { jsx: true, strings: true });
  assert.equal(out.length, t.length);
  assert.deepEqual([...out.matchAll(/<([A-Za-z]\w*)/g)].map((m) => m[1]), ['p', 'b', 'F']);
});

test('a whole system: its code first, then the markup it is drawn with, then Figma for one the code does not have', () => {
  const dir = tempDir('built-all-');
  writeFileSync(join(dir, 'Card.jsx'), "import { Badge } from './Badge';\nexport const Card = () => <div><Badge /></div>;\n");
  writeFileSync(join(dir, 'Badge.jsx'), 'export const Badge = () => <b />;\n');
  const components = [{ name: 'card', file: 'Card.jsx', cls: 'card' }, { name: 'badge', file: 'Badge.jsx' }, { name: 'tile', cls: '.tile', markup: '<div class="tile"><b class="mark"></b></div>' }, { name: 'mark', cls: '.mark', markup: '<b class="mark"></b>' },
    { name: 'panel', cls: '.panel' }, { name: 'icon-button' }, { name: 'icon/close' }, { name: 'strip', kept: ['mark', 'left'] }];
  const all = builtFromAll(dir, {}, { components, figma: { card: ['mark'], tile: ['badge'], panel: ['badge', 'icon/close', 'panel'] } });
  assert.deepEqual(all.card, { uses: ['badge'], from: 'code', times: { badge: 1 } }, 'what only Figma nests is not in the code');
  assert.deepEqual(all.tile, { uses: ['mark'], from: 'drawn' });
  assert.deepEqual(all.panel, { uses: ['badge'], from: 'figma' });
  assert.deepEqual(all.strip, { uses: ['mark'], from: 'drawn' }, 'kept from the last drawn markup, less what the system no longer has');
});

// ── What only the code of a whole system shows ─────────────────────────────────────────────────────────────────────
const KIT = {
  Vue: { ext: 'vue', of: (body, script = '') => vue(body, script), lazy: "import { defineAsyncComponent } from 'vue';", wrap: 'defineAsyncComponent', put: (n) => `<component :is="${n}" />` },
  React: { ext: 'jsx', of: (body, script = '') => `${script}\nexport default function It() { return <div>${body}</div>; }\n`, lazy: "import { lazy, createElement } from 'react';", wrap: 'lazy', put: (n) => `{createElement(${n})}` },
};
for (const [fw, k] of Object.entries(KIT)) {
  const f = (n) => `src/${n}.${k.ext}`, names = (l) => Object.fromEntries(l.map((n) => [f(n), n]));
  const badge = k.of('<b />'), all = { [f('Badge')]: badge, [f('Chip')]: badge, [f('Tag')]: badge };
  test(`${fw}: a map of components brought in when they are needed holds each of them`, () => {
    const files = { ...all, [f('Cell')]: k.of(k.put('MAP.one'), `${k.lazy}\nconst MAP = { one: ${k.wrap}(() => import('./Badge.${k.ext}')), two: ${k.wrap}(() => import('./Chip.${k.ext}')) };`) };
    assert.deepEqual(reader(files, { names: names(['Badge', 'Chip', 'Tag', 'Cell']) })('Cell'), { uses: ['Badge', 'Chip'], picks: [], unread: null });
  });
  test(`${fw}: one picked by name when it runs is said, and only the ones drawn count`, () => {
    const files = { [`src/kinds/Badge.${k.ext}`]: badge, [`src/kinds/Chip.${k.ext}`]: badge, [f('Bar')]: k.of(k.put('Kind'), `${k.lazy}\nconst Kind = ${k.wrap}(() => import(\`./kinds/\${window.kind}.${k.ext}\`));`) };
    const dir = project(files), components = [{ name: 'Badge', file: `src/kinds/Badge.${k.ext}`, cls: 'badge' }, { name: 'Chip', file: `src/kinds/Chip.${k.ext}`, cls: 'chip' }, { name: 'Bar', file: f('Bar'), cls: 'bar' }];
    const why = 'which of src/kinds it places is only known when it runs';
    assert.deepEqual(builtFromReader(dir, {}, { components }).of('Bar'), { uses: [], picks: ['Badge', 'Chip'], unread: why });
    const drawn = '<div class="bar"><b class="chip"></b></div>';
    assert.deepEqual(builtFromAll(dir, {}, { components: components.map((c) => (c.name === 'Bar' ? { ...c, markup: drawn } : c)) }).Bar, { uses: ['Chip'], from: 'code', unread: why, drawn: ['Chip'] });
    assert.deepEqual(builtFromAll(dir, {}, { components: components.map((c) => (c.name === 'Bar' ? { ...c, kept: ['Chip'] } : c)) }).Bar.uses, ['Chip'], 'the same from what the last page kept');
  });
  test(`${fw}: a piece of its own hands on what it places, and a helper that draws nothing hands on nothing`, () => {
    const files = { ...all, [f('Field')]: k.of('<Badge />', `import Badge from './Badge.${k.ext}';`), 'src/words.js': "import Tag from './Tag';\nexport const WORDS = ['Tag'];\n",
      [f('Input')]: k.of('<Field />', `import Field from './Field.${k.ext}';\nimport { WORDS } from './words.js';`) };
    assert.deepEqual(reader(files, { names: { ...names(['Badge', 'Chip', 'Tag', 'Input']), [f('Field')]: null, 'src/words.js': null } })('Input'), { uses: ['Badge'], picks: [], unread: null });
  });
  test(`${fw}: a component a function returns, one way or the other`, () => {
    const files = { ...all, [f('Cell')]: k.of(k.put('pick(1)'), `${k.lazy}\nimport Badge from './Badge.${k.ext}';\nimport Chip from './Chip.${k.ext}';\nimport Tag from './Tag.${k.ext}';\nconst pick = (n) => (n ? Badge : Chip);\nconst same = (n) => n === Tag;`) };
    assert.deepEqual(reader(files, { names: names(['Badge', 'Chip', 'Tag', 'Cell']) })('Cell').uses, ['Badge', 'Chip'], 'one only compared is not placed');
  });
}

test('Angular and Web Components: a piece of its own hands on what it places', () => {
  const angular = { 'src/x-badge.component.ts': ng('x-badge', 'XBadge', '<b></b>'), 'src/x-field.component.ts': ng('x-field', 'XField', '<x-badge></x-badge>', { head: "import { XBadge } from './x-badge.component';", imports: 'XBadge' }),
    'src/x-input.component.ts': ng('x-input', 'XInput', '<x-field></x-field>', { head: "import { XField } from './x-field.component';", imports: 'XField' }) };
  assert.deepEqual(reader(angular, { names: { 'src/x-badge.component.ts': 'badge', 'src/x-input.component.ts': 'input', 'src/x-field.component.ts': null } })('input'), { uses: ['badge'], picks: [], unread: null });
  const web = { 'src/x-badge.ts': lit('x-badge', 'XBadge', '<b></b>'), 'src/x-field.ts': lit('x-field', 'XField', '<x-badge></x-badge>', "import './x-badge.js';"), 'src/x-input.ts': lit('x-input', 'XInput', '<x-field></x-field>', "import './x-field.js';") };
  assert.deepEqual(reader(web, { names: { 'src/x-badge.ts': 'badge', 'src/x-input.ts': 'input', 'src/x-field.ts': null } })('input'), { uses: ['badge'], picks: [], unread: null });
});

test('Vue: a whole folder taken in, a lowercase tag of an import, and one file that is two components in Figma', () => {
  const files = { 'src/icons/Up.vue': vue('<i />'), 'src/icons/Down.vue': vue('<i />'), 'src/icons/Old.vue': vue('<i />'), 'src/Tip.vue': vue('<i />'),
    'src/Icon.vue': vue('<component :is="all[name]" />', "const all = import.meta.glob(['./icons/*.vue', '!./icons/Old.vue']);"),
    'src/Calendar.vue': vue('<div><button /><picker /><Tip /></div>', "import Picker from './icons/Up.vue';\nimport Button from './icons/Down.vue';\nimport Tip from './Tip.vue';") };
  const components = [['up', 'src/icons/Up.vue'], ['down', 'src/icons/Down.vue'], ['old', 'src/icons/Old.vue'], ['tip/Open', 'src/Tip.vue'], ['tip/Closed', 'src/Tip.vue'], ['icon', 'src/Icon.vue'], ['calendar', 'src/Calendar.vue']].map(([name, file]) => ({ name, file }));
  const { of } = builtFromReader(project(files), {}, { components });
  assert.deepEqual(of('icon').picks, ['up', 'down'], 'the one left out is not there');
  assert.deepEqual(of('calendar').uses, ['up', 'tip/Open', 'tip/Closed'], "a browser's button is not the imported Button");
  assert.deepEqual(of('tip/Open').uses, []);
});

test('a product fetched whole: its copy of a file and the system\'s own are one component', () => {
  const at = '.design-system-engine-out/products/shop/src/';
  const files = { 'src/Badge.vue': vue('<b />'), [`${at}Badge.vue`]: vue('<b />'), 'src/Chip.vue': vue('<b />'), [`${at}Chip.vue`]: vue('<b />'),
    [`${at}Panel.vue`]: vue('<Badge />', "import Badge from './Badge.vue';"), 'src/Card.vue': vue('<Chip />', "import Chip from './Chip.vue';") };
  const { of } = builtFromReader(project(files), {}, { components: [['badge', 'src/Badge.vue'], ['chip', `${at}Chip.vue`], ['panel', `${at}Panel.vue`], ['card', 'src/Card.vue'], ['Badge2', `${at}Badge.vue`]].map(([name, file]) => ({ name, file })) });
  assert.deepEqual([of('panel').uses, of('card').uses], [['badge'], ['chip']], 'never the name the copy was listed under');
});
