// A component made of named parts is read part by part (part-groups.mjs): each part's own props, the call as it is
// written (Foldout.Item), which part goes inside which from the team's own examples, and every part a product places
// counted for the component. The outer name alone was listed as a component that takes nothing, or with the props of
// all its parts mixed, so an agent wrote a tag that draws nothing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { generateContracts } from '../lib/contract-gen.mjs';
import { checkPage, fromCache, pageCache, pageSystem, usageCards } from '../lib/page-check.mjs';
import { callLine } from '../lib/control-center-machine.mjs';
import { checkUi } from '../lib/ui-catalog.mjs';
import { answer, answerLines } from '../lib/query.mjs';
import { tempDir } from './helpers.mjs';

const put = (files) => { const dir = tempDir('part-groups-'); for (const [f, t] of Object.entries(files)) { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), typeof t === 'string' ? t : JSON.stringify(t)); } return dir; };
// One system in each framework, its parts written the way that framework's libraries write them, and a shop using them.
const R = "import * as React from 'react';\n";
const shop = (src) => ({ 'apps/shop/package.json': { name: 'shop', dependencies: { '@acme/ds': '^1.0.0', react: '18' } }, ...src });
const SETS = {
  // one file, an object of parts
  'React, an object of parts': { 'package.json': { name: '@acme/ds', main: 'src/index.ts', dependencies: { react: '18' } }, 'src/index.ts': "export { Foldout } from './Foldout';\nexport { Button } from './Button';\n",
    'src/Button.tsx': "export interface ButtonProps { kind?: 'main' | 'quiet' }\nexport function Button({ kind = 'main' }: ButtonProps) { return <button className={kind} />; }\n",
    'src/Foldout.tsx': R + `
export interface FoldoutRootProps { type?: 'single' | 'multiple'; children?: React.ReactNode }
/** Holds the items. */
function FoldoutRoot({ type = 'single', children }: FoldoutRootProps) { return <div className="acme-foldout" data-type={type}>{children}</div>; }
export interface FoldoutItemProps { value: string; disabled?: boolean; children?: React.ReactNode }
const FoldoutItem = ({ value, disabled, children }: FoldoutItemProps) => <section data-value={value}>{children}</section>;
function FoldoutTrigger({ size = 'm', children }: { size?: 's' | 'm'; children?: React.ReactNode }) { return <button data-size={size}>{children}</button>; }
function FoldoutContent({ children }: { children?: React.ReactNode }) { return <div>{children}</div>; }
export const Foldout = { Root: FoldoutRoot, Item: FoldoutItem, Trigger: FoldoutTrigger, Content: FoldoutContent };
`,
    'src/Foldout.stories.tsx': "import { Foldout } from './Foldout';\nexport default { component: Foldout.Root };\nexport const Basic = () => (\n  <Foldout.Root type=\"single\">\n    <Foldout.Item value=\"a\">\n      <Foldout.Trigger>One</Foldout.Trigger>\n      <Foldout.Content>Text</Foldout.Content>\n    </Foldout.Item>\n  </Foldout.Root>\n);\n",
    ...shop({ 'apps/shop/src/Page.tsx': "import { Foldout } from '@acme/ds';\nexport const Page = () => <Foldout.Root><Foldout.Item value=\"x\"><Foldout.Trigger>Q</Foldout.Trigger></Foldout.Item><Foldout.Item value=\"y\" /></Foldout.Root>;\n" }) },
  // a folder of files, its index the namespace
  'React, a folder handed on as one name': { 'package.json': { name: '@acme/ds', main: 'src/index.ts', dependencies: { react: '18' } }, 'src/index.ts': "export * as Foldout from './foldout';\n",
    'src/foldout/index.ts': "export { FoldoutRoot as Root } from './FoldoutRoot';\nexport { FoldoutItem as Item } from './FoldoutItem';\nexport type { FoldoutItemProps as ItemProps } from './FoldoutItem';\n",
    'src/foldout/FoldoutRoot.tsx': "export interface FoldoutRootProps { type?: 'single' | 'multiple' }\nexport function FoldoutRoot({ type = 'single' }: FoldoutRootProps) { return <div className={type} />; }\n",
    'src/foldout/FoldoutItem.tsx': "export interface FoldoutItemProps { value: string }\nexport function FoldoutItem({ value }: FoldoutItemProps) { return <section data-v={value} />; }\n",
    ...shop({ 'apps/shop/src/Page.tsx': "import { Foldout } from '@acme/ds';\nexport const Page = () => <Foldout.Root><Foldout.Item value=\"x\" /></Foldout.Root>;\n" }) },
};
Object.assign(SETS, {
  'React, parts hung on the component': { 'package.json': { name: '@acme/ds', main: 'src/index.ts', dependencies: { react: '18' } }, 'src/index.ts': "export { Card } from './Card';\n",
    'src/Card.tsx': `import * as React from 'react';
import { CardFooter } from './CardFooter';
export interface CardProps { tone?: 'calm' | 'loud'; children?: React.ReactNode }
export function Card({ tone = 'calm', children }: CardProps) { return <div className="acme-card" data-tone={tone}>{children}</div>; }
function CardHeader({ sticky, children }: { sticky?: boolean; children?: React.ReactNode }) { return <header>{children}</header>; }
Card.displayName = 'Card';
Card.Header = CardHeader;
Card.Footer = CardFooter;
Card.Body = ({ padded }: { padded?: boolean }) => <div data-p={padded} />;
`, 'src/CardFooter.tsx': "export function CardFooter({ align = 'start' }: { align?: 'start' | 'end' }) { return <footer data-align={align} />; }\n",
    'docs/card.md': "# Card\n\n```jsx\n<Card tone=\"calm\">\n  <Card.Header>Hi</Card.Header>\n  <Card.Footer />\n</Card>\n```\n",
    ...shop({ 'apps/shop/src/Page.tsx': "import { Card as Box } from '@acme/ds';\nexport const Page = () => <Box><Box.Header>t</Box.Header></Box>;\n" }) },
  Vue: { 'package.json': { name: '@acme/ds', main: 'src/index.ts', dependencies: { vue: '3' } }, 'src/index.ts': "export { Foldout } from './foldout';\nexport { default as FoldoutRoot } from './foldout/FoldoutRoot.vue';\n",
    'src/foldout/index.ts': "import FoldoutRoot from './FoldoutRoot.vue';\nimport Item from './FoldoutItem.vue';\nexport const Foldout = { Root: FoldoutRoot, Item };\n",
    'src/foldout/FoldoutRoot.vue': "<script setup lang=\"ts\">\ndefineProps<{ type?: 'single' | 'multiple' }>();\n</script>\n<template><div class=\"acme-foldout\"><slot /></div></template>\n",
    'src/foldout/FoldoutItem.vue': "<script setup lang=\"ts\">\ndefineProps<{ value: string }>();\ndefineEmits<{ toggle: [open: boolean] }>();\n</script>\n<template><section class=\"acme-foldout-item\"><slot name=\"title\" /><slot /></section></template>\n",
    'examples/Faq.vue': "<script setup>\nimport { Foldout } from '@acme/ds';\n</script>\n<template>\n  <Foldout.Root type=\"single\">\n    <Foldout.Item value=\"a\">One</Foldout.Item>\n  </Foldout.Root>\n</template>\n",
    ...shop({ 'apps/shop/src/Page.vue': "<script setup>\nimport { Foldout } from '@acme/ds';\n</script>\n<template>\n  <Foldout.Root><Foldout.Item value=\"a\">One</Foldout.Item><Foldout.Item value=\"b\">Two</Foldout.Item></Foldout.Root>\n</template>\n" }) },
  Angular: { 'package.json': { name: '@acme/ds', main: 'src/index.ts', dependencies: { '@angular/core': '19' } }, 'src/index.ts': "export * from './foldout/foldout.component';\n",
    'src/foldout/foldout.component.ts': `import { Component, Directive, Input, Output, EventEmitter } from '@angular/core';
@Component({ selector: 'acme-foldout', standalone: true, template: '<div class="acme-foldout"><ng-content /></div>' })
export class AcmeFoldout { @Input() type: 'single' | 'multiple' = 'single'; }
@Component({ selector: 'acme-foldout-item', standalone: true, template: '<section><ng-content /></section>' })
export class AcmeFoldoutItem { @Input({ required: true }) value!: string; @Output() toggled = new EventEmitter<boolean>(); }
@Directive({ selector: 'button[acmeFoldoutTrigger]', standalone: true })
export class AcmeFoldoutTrigger { @Input() size: 's' | 'm' = 'm'; }
export const ACME_FOLDOUT = [AcmeFoldout, AcmeFoldoutItem, AcmeFoldoutTrigger] as const;
`,
    'src/foldout/foldout.stories.ts': "import { ACME_FOLDOUT } from './foldout.component';\nexport default { title: 'Foldout' };\nexport const Basic = { render: () => ({ template: `\n  <acme-foldout type=\"single\">\n    <acme-foldout-item value=\"a\">\n      <button acmeFoldoutTrigger>One</button>\n    </acme-foldout-item>\n  </acme-foldout>` }) };\n",
    ...shop({ 'apps/shop/src/page.component.ts': "import { Component } from '@angular/core';\nimport { ACME_FOLDOUT } from '@acme/ds';\n@Component({ selector: 'shop-page', standalone: true, imports: [ACME_FOLDOUT], template: `<acme-foldout><acme-foldout-item value=\"x\"><button acmeFoldoutTrigger size=\"s\">Q</button></acme-foldout-item></acme-foldout>` })\nexport class PageComponent {}\n" }) },
  Lit: { 'package.json': { name: '@acme/ds', main: 'src/index.ts', dependencies: { lit: '3' } }, 'src/index.ts': "export * from './acme-foldout.js';\nexport * from './acme-foldout-item.js';\nexport * from './acme-card.js';\nexport * from './acme-card-list.js';\n",
    'src/acme-foldout.ts': "import { LitElement, html } from 'lit';\nimport { customElement, property } from 'lit/decorators.js';\n@customElement('acme-foldout')\nexport class AcmeFoldout extends LitElement {\n  @property() type: 'single' | 'multiple' = 'single';\n  render() { return html`<div class=\"acme-foldout\"><slot></slot></div>`; }\n}\n",
    'src/acme-foldout-item.ts': "import { LitElement, html } from 'lit';\nimport { customElement, property } from 'lit/decorators.js';\n@customElement('acme-foldout-item')\nexport class AcmeFoldoutItem extends LitElement {\n  @property() value = '';\n  render() { return html`<section><slot name=\"title\"></slot><slot></slot></section>`; }\n}\n",
    'src/acme-card.ts': "import { LitElement, html } from 'lit';\nimport { customElement } from 'lit/decorators.js';\n@customElement('acme-card')\nexport class AcmeCard extends LitElement {\n  render() { return html`<div class=\"acme-card\"><slot></slot></div>`; }\n}\n",
    'src/acme-card-list.ts': "import { LitElement, html } from 'lit';\nimport { customElement } from 'lit/decorators.js';\n@customElement('acme-card-list')\nexport class AcmeCardList extends LitElement {\n  render() { return html`<div class=\"acme-card-list\"><slot></slot></div>`; }\n}\n",
    'src/acme-foldout.stories.ts': "import { html } from 'lit';\nexport default { title: 'Foldout' };\nexport const Basic = () => html`\n  <acme-foldout type=\"single\">\n    <acme-foldout-item value=\"a\">One</acme-foldout-item>\n  </acme-foldout>`;\nexport const Cards = () => html`<acme-card-list><acme-card>a</acme-card></acme-card-list>`;\n",
    ...shop({ 'apps/shop/index.html': "<main>\n  <acme-foldout><acme-foldout-item value=\"x\">Q</acme-foldout-item></acme-foldout>\n</main>\n" }) },
});

// The same two elements with no library at all: a class and its customElements.define.
SETS['plain custom elements'] = { ...SETS.Lit, 'package.json': { name: '@acme/ds', main: 'src/index.js' }, 'src/index.js': "import './acme-foldout.js';\nimport './acme-foldout-item.js';\n",
  'src/acme-foldout.js': "class AcmeFoldout extends HTMLElement {\n  static observedAttributes = ['type'];\n  connectedCallback() { this.attachShadow({ mode: 'open' }).innerHTML = `<div class=\"acme-foldout\"><slot></slot></div>`; }\n}\ncustomElements.define('acme-foldout', AcmeFoldout);\n",
  'src/acme-foldout-item.js': "class AcmeFoldoutItem extends HTMLElement {\n  static observedAttributes = ['value'];\n  connectedCallback() { this.attachShadow({ mode: 'open' }).innerHTML = `<section><slot></slot></section>`; }\n}\ncustomElements.define('acme-foldout-item', AcmeFoldoutItem);\n",
  'examples/faq.html': '<acme-foldout type="single">\n  <acme-foldout-item value="a">One</acme-foldout-item>\n</acme-foldout>\n' };
for (const f of Object.keys(SETS['plain custom elements'])) if (/\.ts$/.test(f)) delete SETS['plain custom elements'][f];

const CFG = { figmaFileKey: '', paths: { plugins: ['shop'] } };
const made = new Map();
// Each system generated once: its catalog, its llms.txt and the system as the page check reads it.
const read = async (name) => {
  if (!made.has(name)) made.set(name, (async () => {
    const dir = put(SETS[name]), r = await generateContracts(dir, CFG, { codeOnly: true, offline: true });
    assert.deepEqual(r.invalid, [], 'every contract keeps to its schema');
    return { catalog: JSON.parse(readFileSync(join(r.outDir, 'catalog.json'), 'utf8')), llms: readFileSync(join(r.outDir, 'llms.txt'), 'utf8'), system: await pageSystem(dir, CFG) };
  })());
  return made.get(name);
};

// What each system's parts are: the component, whether its name draws by itself, each part's call, its props, what it
// goes inside (null: no example shows it), and what the shop's page placed.
const WANT = {
  'React, an object of parts': ['Foldout', false, { 'Foldout.Root': [['type', 'children'], []], 'Foldout.Item': [['value', 'disabled', 'children'], ['Root']], 'Foldout.Trigger': [['size', 'children'], ['Item']], 'Foldout.Content': [['children'], ['Item']] }, { Root: 1, Item: 2, Trigger: 1 }],
  'React, a folder handed on as one name': ['Foldout', false, { 'Foldout.Root': [['type'], []], 'Foldout.Item': [['value'], null] }, { Root: 1, Item: 1 }],
  'React, parts hung on the component': ['Card', true, { 'Card.Header': [['sticky', 'children'], ['Card']], 'Card.Footer': [['align'], ['Card']], 'Card.Body': [['padded'], null] }, { Header: 1 }],
  Vue: ['Foldout', false, { 'Foldout.Root': [['type'], []], 'Foldout.Item': [['value'], ['Root']] }, { Root: 1, Item: 2 }],
  Angular: ['foldout', true, { 'acme-foldout': [['type'], []], 'acme-foldout-item': [['value'], ['Root']], 'button acmeFoldoutTrigger': [['size'], ['Item']] }, { Root: 1, Item: 1, Trigger: 1 }],
  Lit: ['acme-foldout', true, { 'acme-foldout': [['type'], []], 'acme-foldout-item': [['value'], ['Root']] }, { Root: 1, Item: 1 }],
  'plain custom elements': ['acme-foldout', true, { 'acme-foldout': [['type'], []], 'acme-foldout-item': [['value'], ['Root']] }, { Root: 1, Item: 1 }],
};
for (const [name, [component, draws, parts, placed]] of Object.entries(WANT)) {
  test(`${name}: each part with its own props and call, inside what the team's examples show, and its uses counted`, async () => {
    const { catalog, llms } = await read(name), c = catalog.components[component];
    assert.ok(c?.group, `${component} is listed as a group`);
    assert.equal(c.group.draws, draws);
    assert.deepEqual(Object.fromEntries(c.group.parts.map((p) => [p.call, [Object.keys(p.props), p.shown === false && p.name !== 'Root' ? null : p.inside.map((x) => x.part)]])), parts);
    if (!draws) assert.deepEqual(Object.keys(c.props), [], 'the name that only holds them takes nothing itself');
    const shop = c.livesIn.products.find((p) => p.name === 'Shop');
    assert.equal(shop.uses, 1, 'its parts inside one another are one use of it');
    assert.deepEqual(shop.parts, placed);
    for (const call of Object.keys(parts)) assert.ok(llms.includes(`<${call}>`), `llms.txt writes <${call}>`);
  });
}

// A page that gets each part wrong in one way: [its file, its text, what the check must say].
const PAGES = {
  'React, an object of parts': ['x.jsx', "import { Foldout } from '@acme/ds';\nexport default () => <main>\n<Foldout />\n<Foldout.Root type=\"lots\" value=\"1\">\n<Foldout.Item><Foldout.Trigger size=\"s\">a</Foldout.Trigger></Foldout.Item></Foldout.Root></main>;\n", [/<Foldout> draws nothing by itself: write its parts/, /Foldout\.Root type="lots" is not one of single, multiple/, /Foldout\.Root has no prop "value"/, /Foldout\.Item needs "value"/]],
  'React, a folder handed on as one name': ['x.jsx', "import { Foldout } from '@acme/ds';\nexport default () => <main>\n<Foldout />\n<Foldout.Root disabled>\n<Foldout.Item /></Foldout.Root></main>;\n", [/<Foldout> draws nothing by itself/, /Foldout\.Root has no prop "disabled"/, /Foldout\.Item needs "value"/]],
  'React, parts hung on the component': ['x.jsx', "import { Card } from '@acme/ds';\nexport default () => <main>\n<Card sticky>\n<Card.Header tone=\"x\">a</Card.Header><Card.Footer align=\"mid\" /></Card></main>;\n", [/^Card has no prop "sticky"/, /Card\.Header has no prop "tone"/, /Card\.Footer align="mid" is not one of start, end/]],
  Vue: ['x.vue', "<script setup>\nimport { Foldout } from '@acme/ds';\n</script>\n<template>\n<main>\n<Foldout />\n<Foldout.Root type=\"lots\"><Foldout.Item /></Foldout.Root>\n</main>\n</template>\n", [/<Foldout> draws nothing by itself/, /Foldout\.Root type="lots"/, /Foldout\.Item needs "value"/]],
  Angular: ['x.html', '<main>\n<acme-foldout type="lots"><acme-foldout-item><button acmeFoldoutTrigger size="s">a</button></acme-foldout-item></acme-foldout></main>\n', [/acme-foldout type="lots"/, /acme-foldout-item needs "value"/]],
  Lit: ['x.html', '<main>\n<acme-foldout type="lots"><acme-foldout-item vale="1">a</acme-foldout-item></acme-foldout></main>\n', [/acme-foldout type="lots"/, /acme-foldout-item has no prop "vale"/]],
};
for (const [name, [file, text, want]] of Object.entries(PAGES)) {
  test(`${name}: a page's parts are checked each against its own props, from the cache too`, async () => {
    const { system } = await read(name), whole = WANT[name][0], cards = usageCards(system, Object.keys(system.components)).join('\n');
    for (const call of Object.keys(WANT[name][2]).slice(1)) assert.match(cards, new RegExp(`a part of ${whole}, written <${call.replace('.', '\\.')}>`), `the card of <${call}> says whose part it is`);
    for (const s of [system, fromCache(JSON.parse(JSON.stringify(pageCache(system, null)))).page]) {
      const said = checkPage(`prototypes/${file}`, text, s).findings.filter((f) => f.level === 'error').map((f) => f.message);
      for (const w of want) assert.ok(said.some((m) => w.test(m)), `${w} in\n${said.join('\n')}`);
      assert.equal(said.length, want.length, said.join('\n'));
    }
  });
}

test('where no example shows a part, the card and llms.txt say so and never guess', async () => {
  const { system, llms } = await read('React, a folder handed on as one name');
  const card = usageCards(system, ['Foldout']).join('\n');
  assert.match(card, /<Foldout\.Item>.*no example shows where it goes: ask, never guess/);
  assert.match(llms, /<Foldout\.Item>.*no example shows where it goes: ask, never guess/);
});

test('the example is the team\'s own, named by its file and line', async () => {
  const { catalog, system } = await read('React, an object of parts'), g = catalog.components.Foldout.group;
  assert.equal(`${g.example.file}:${g.example.line}`, 'src/Foldout.stories.tsx:4');
  assert.match(usageCards(system, ['Foldout']).join('\n'), /as the team writes it \(src\/Foldout\.stories\.tsx:4\): <Foldout\.Root type="single">/);
});

test('two elements whose names only share a start are no group: an item beside its list is a component of its own', async () => {
  const { catalog } = await read('Lit');
  for (const n of ['acme-card', 'acme-card-list']) { assert.equal(catalog.components[n].group, undefined); assert.equal(catalog.components[n].partOf, undefined); }
});

test('a screen described to an agent cannot place the outer name alone, and can place a part by its call', async () => {
  const { catalog } = await read('React, an object of parts');
  const say = (component, props = {}) => JSON.stringify(checkUi({ version: '1.0', updateComponents: { surfaceId: 's', components: [{ id: 'root', component, ...props }] } }, catalog));
  assert.match(say('Foldout'), /draws nothing by itself: write its parts/);
  assert.doesNotMatch(say('Foldout.Item', { value: 'a' }), /is not in the catalog/);
});

test('asked about a part by its call, the query answers with the component it belongs to', async () => {
  const { catalog } = await read('React, an object of parts');
  assert.match(answerLines(answer('Foldout.Item', { catalog })).join('\n'), /<Foldout\.Item>\s+props: value\*/);
});

test('the component\'s page for agents writes a group as its parts, back at the margin', () => {
  const api = { tag: 'Foldout', syntax: 'jsx', props: [], group: { name: 'Foldout', draws: false, written: '<Foldout.Root />\n<Foldout.Item />' } };
  assert.equal(callLine(api), '<Foldout.Root />\n<Foldout.Item />');
  assert.equal(callLine({ ...api, group: undefined }), '<Foldout />');
});
