// A list of values that ends in any text, and a list of props that goes on in a file the engine did not read: neither may
// refuse what the component takes, and a prop or a value that is really wrong is refused all the same. In Vue, React,
// Angular and Web Components alike, in the check of a page written in code and in the check of a planned screen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tempDir, typescriptRoot } from './helpers.mjs';
import { checkPage, pageSystem, usageCards } from '../lib/page-check.mjs';
import { apiEntry, apiReaderFor } from '../lib/structure-capture.mjs';
import { generateContracts } from '../lib/contract-gen.mjs';
import { buildCatalog, catalogTable, checkUi } from '../lib/ui-catalog.mjs';

const TS = join(typescriptRoot(), 'node_modules', 'typescript');
const SKIP = existsSync(TS) ? false : 'no TypeScript (npm ci --prefix test/.ci-tools)';

// A component as each framework writes it: list is the type of `tone`, on the library type it builds on, when it does.
const LIB = "import type { BaseProps } from '@acme/base';\n";
const KINDS = {
  React: {
    file: 'src/components/Tile/Tile.tsx',
    code: (list, on) => `${on ? LIB : ''}export interface TileProps ${on ? 'extends BaseProps ' : ''}{\n  tone?: ${list};\n  label?: string;\n}\nexport function Tile({ tone = 'primary', label${on ? ', ...rest' : ''} }: TileProps) {\n  return <section className={tone}${on ? ' {...rest}' : ''}>{label}</section>;\n}\n`,
    page: (attrs) => ['prototypes/P.jsx', `import { Tile } from '../src/components/Tile/Tile';\nexport default function P() { return <Tile ${attrs} />; }\n`],
  },
  Vue: {
    file: 'src/components/Tile/Tile.vue',
    code: (list, on) => `<template><section :class="tone">{{ label }}</section></template>\n<script setup lang="ts">\n${on ? LIB : ''}interface TileProps ${on ? 'extends BaseProps ' : ''}{\n  tone?: ${list};\n  label?: string;\n}\nwithDefaults(defineProps<TileProps>(), { tone: 'primary' });\n</script>\n`,
    page: (attrs) => ['prototypes/P.vue', `<template><Tile ${attrs} /></template>\n<script setup>\nimport Tile from '../src/components/Tile/Tile.vue';\n</script>\n`],
  },
  Angular: {
    file: 'src/components/tile/tile.component.ts',
    code: (list, on) => `import { Component, Input } from '@angular/core';\n${on ? "import { BaseTile } from '@acme/base';\n" : ''}@Component({ selector: 'acme-tile', template: '<section [class]="tone">{{ label }}</section>' })\nexport class Tile ${on ? 'extends BaseTile ' : ''}{\n  @Input() tone: ${list} = 'primary';\n  @Input() label = '';\n}\n`,
    page: (attrs) => ['prototypes/p.component.html', `<acme-tile ${attrs}></acme-tile>\n`],
  },
  'Web Components': {
    file: 'src/components/tile/tile.ts',
    code: (list, on) => `import { LitElement, html } from 'lit';\nimport { customElement, property } from 'lit/decorators.js';\n${on ? "import { BaseElement } from '@acme/base';\n" : ''}@customElement('acme-tile')\nexport class Tile extends ${on ? 'BaseElement' : 'LitElement'} {\n  @property() tone: ${list} = 'primary';\n  @property() label = '';\n  render() { return html\`<section class=\${this.tone}>\${this.label}</section>\`; }\n}\n`,
    page: (attrs) => ['prototypes/p.html', `<acme-tile ${attrs}></acme-tile>\n`],
  },
};
// What the library's own types say: the props its base adds, as each framework's package declares them.
const DECLARES = `import type { ɵɵDirectiveDeclaration } from '@angular/core';
import { LitElement } from 'lit';
export interface BaseProps { /** How big it is. */ size?: 's' | 'm' | 'l'; disabled?: boolean }
export declare class BaseTile { size: 's' | 'm' | 'l'; disabled: boolean; static ɵdir: ɵɵDirectiveDeclaration<BaseTile, never, never, { "size": { "alias": "size"; "required": false; }; "disabled": { "alias": "disabled"; "required": false; }; }, {}, never, never, true, never>; }
export declare class BaseElement extends LitElement { size: 's' | 'm' | 'l'; disabled: boolean; protected inner: string; focusIn(): void; }
`;
const PACKAGES = {
  '@acme/base': DECLARES,
  '@angular/core': 'export declare type ɵɵDirectiveDeclaration<T, S, E, I, O, Q, C, A, H> = unknown;\nexport declare const Component: any; export declare const Input: any;\n',
  lit: 'export declare class ReactiveElement extends HTMLElement { isUpdatePending: boolean; }\nexport declare class LitElement extends ReactiveElement { renderRoot: HTMLElement; }\nexport declare const html: any;\n',
  react: 'declare namespace React { interface AriaAttributes { "aria-label"?: string } interface DOMAttributes<T> { children?: any; onClick?: (e: T) => void } interface HTMLAttributes<T> extends AriaAttributes, DOMAttributes<T> { title?: string; id?: string } interface ButtonHTMLAttributes<T> extends HTMLAttributes<T> { disabled?: boolean; type?: "submit" | "reset" | "button" } }\nexport = React;\nexport as namespace React;\n',
};
const OPEN = "'primary' | 'danger' | (string & {})", CLOSED = "'primary' | 'danger'";

// The project on disk; types: whether the library is installed and its types can be asked about.
function project(files, { types = false } = {}) {
  const root = tempDir('open-props-'), put = (f, t) => { mkdirSync(dirname(join(root, f)), { recursive: true }); writeFileSync(join(root, f), t); };
  put('package.json', JSON.stringify({ name: '@acme/ds', version: '1.0.0' }));
  for (const [f, t] of Object.entries(files)) put(f, t);
  if (types) {
    for (const [n, t] of Object.entries(PACKAGES)) { put(`node_modules/${n}/package.json`, JSON.stringify({ name: n, version: '1.0.0', types: 'index.d.ts' })); put(`node_modules/${n}/index.d.ts`, t); }
    symlinkSync(TS, join(root, 'node_modules', 'typescript'), 'junction');
  }
  return root;
}
// Without the project's own TypeScript none is asked, whatever this computer has.
async function alone(types, run) {
  const had = process.env.DESIGN_SYSTEM_ENGINE_TYPESCRIPT;
  if (types) delete process.env.DESIGN_SYSTEM_ENGINE_TYPESCRIPT; else process.env.DESIGN_SYSTEM_ENGINE_TYPESCRIPT = 'project';
  try { return await run(); } finally { if (had === undefined) delete process.env.DESIGN_SYSTEM_ENGINE_TYPESCRIPT; else process.env.DESIGN_SYSTEM_ENGINE_TYPESCRIPT = had; }
}
// What both checks say of one component given these props: { page: [level: message], screen: [level: message] }
const system = (kind, code, { types = false, more = {} } = {}) => alone(types, async () => {
  const k = KINDS[kind], root = project({ [k.file]: code, ...more }, { types });
  const sys = await pageSystem(root, {}), name = Object.keys(sys.components).find((n) => /^tile$/i.test(n));
  assert.ok(name, `${kind}: the component is found (${Object.keys(sys.components)})`);
  const api = apiEntry(root, apiReaderFor(root, {}), name);
  const catalog = buildCatalog([{ name, contract: { props: [], propList: api.propList } }], { code: { api: { [name]: api } } });
  const say = (list) => list.map((f) => `${f.level}: ${f.message}`);
  return { sys, name, api, catalog, page: (attrs) => { const [f, t] = k.page(attrs); return say(checkPage(f, t, sys).findings.filter((x) => ['prop', 'value', 'event'].includes(x.kind))); },
    screen: (props) => say(checkUi({ component: name, props }, catalog).findings) };
});

for (const [kind, k] of Object.entries(KINDS)) {
  test(`${kind}: a list that ends in any text is open, and its names are offered`, async () => {
    const s = await system(kind, k.code(OPEN));
    assert.deepEqual(s.page('tone="festive"'), []);
    assert.deepEqual(s.screen({ tone: 'festive' }), []);
    assert.deepEqual([s.api.props.tone.options, s.api.props.tone.open], [['primary', 'danger'], ['text']]);
    assert.match(catalogTable(s.catalog), /tone=primary\|danger\|any other text/);
    assert.match(usageCards(s.sys, [s.name]).join('\n'), /tone primary\|danger\|any other text/);
  });

  test(`${kind}: a closed list still refuses a value it does not have, and a whole list a prop it does not have`, async () => {
    const s = await system(kind, k.code(CLOSED));
    assert.match(s.page('tone="festive"').join(), /^error: .*is not one of primary, danger/);
    assert.match(s.screen({ tone: 'festive' }).join(), /^error: .*is not one of primary, danger/);
    assert.match(s.page('colour="red"').join(), /^error: .*has no prop "colour"/);
    assert.match(s.screen({ colour: 'red' }).join(), /^error: .*has no prop "colour"/);
    assert.equal(s.api.propList.whole, true);
  });

  test(`${kind}: props from a library's type are read with the project's own compiler`, { skip: SKIP }, async () => {
    const s = await system(kind, k.code(CLOSED, true), { types: true });
    assert.deepEqual([s.page('size="m" disabled'), s.screen({ size: 'm', disabled: true })], [[], []]);
    assert.deepEqual(s.api.props.size?.options, ['s', 'm', 'l']);
    assert.equal(s.api.propList.whole, true, JSON.stringify(s.api.propList));
    assert.match(s.page('size="huge"').join(), /^error: .*is not one of s, m, l/);
    assert.match(s.page('colour="red"').join(), /^error: .*has no prop "colour"/);
    assert.match(s.screen({ colour: 'red' }).join(), /^error: .*has no prop "colour"/);
  });

  test(`${kind}: with no compiler to ask, the list is said to be not complete and the error is a note`, async () => {
    const s = await system(kind, k.code(CLOSED, true));
    assert.equal(s.api.propList.whole, false);
    assert.ok(s.api.propList.why);
    for (const said of [s.page('size="m"'), s.screen({ size: 'm' })]) { assert.equal(said.length, 1); assert.match(said[0], /^warning: .*has no prop "size" in what was read.*not complete/); }
    assert.match(usageCards(s.sys, [s.name]).join('\n'), /not complete/);
    assert.match(s.page('tone="festive"').join(), /^error: .*is not one of primary, danger/, 'what was read is still held to');
  });
}

// ── What a component takes beyond its file, one way of writing it at a time ───
// → the api of one component: its props, and its propList.
const read = (files, name = 'Tile', { types = false } = {}) => alone(types, () => { const root = project(files, { types }); return apiEntry(root, apiReaderFor(root, {}), name); });
const listOfProps = (a) => ({ props: Object.keys(a.props).sort(), ...a.propList });
const tile = (code) => ({ 'src/components/Tile/Tile.tsx': code });
const vue = (script, template = '<section>{{ label }}</section>', more = {}) => ({ 'src/components/Tile/Tile.vue': `<template>${template}</template>\n<script setup lang="ts">\n${script}\n</script>\n`, ...more });

test('a props type built on another of the project\'s is read whole, whatever file it is in, with no compiler', async () => {
  const base = { 'src/types/box.ts': "export interface BoxProps {\n  /** How big it is. */\n  size?: 's' | 'm';\n  hidden?: boolean;\n}\n" };
  const a = await read({ ...tile("import type { BoxProps } from '../../types/box';\nexport interface TileProps extends Omit<BoxProps, 'hidden'> {\n  label?: string;\n}\nexport function Tile({ label }: TileProps) { return <section>{label}</section>; }\n"), ...base });
  assert.deepEqual(listOfProps(a), { props: ['label', 'size'], whole: true });
  assert.deepEqual([a.props.size.options, a.props.size.description], [['s', 'm'], 'How big it is.']);
  const v = await read(vue("import type { BoxProps } from '../../types/box';\ndefineProps<BoxProps & { label?: string }>();", undefined, base));
  assert.deepEqual([listOfProps(v).props, v.propList.whole], [['hidden', 'label', 'size'], true]);
});

test('a button\'s own attributes are known without listing them, and one left out is not taken', async () => {
  const a = await read(tile("import * as React from 'react';\nexport type TileProps = Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'type'> & { label?: string };\nexport function Tile({ label, ...rest }: TileProps) { return <button {...rest}>{label}</button>; }\n"));
  assert.deepEqual(listOfProps(a), { props: ['label'], whole: true, elements: ['button'], without: ['type'] });
  const catalog = buildCatalog([{ name: 'Tile', contract: { props: [] } }], { code: { api: { Tile: a } } });
  const say = (props) => checkUi({ component: 'Tile', props }, catalog).findings.map((f) => `${f.level}: ${f.message}`).join();
  assert.equal(say({ disabled: true, 'aria-label': 'Close' }), '');
  assert.match(say({ type: 'submit' }), /^error: Tile has no prop "type"/);
  assert.match(say({ href: '/a' }), /^error: Tile has no prop "href"/, 'a link\'s attribute is not a button\'s');
});

test('with no type, what a component hands on goes to the element or the component it is spread on', async () => {
  const on = await read(tile('export function Tile({ label, ...rest }) { return <button {...rest}>{label}</button>; }\n'));
  assert.deepEqual(listOfProps(on), { props: ['label'], whole: true, elements: ['button'] });
  const other = await read({ ...tile("import { Panel } from '../Panel/Panel';\nexport function Tile({ label, ...rest }) { return <Panel {...rest}>{label}</Panel>; }\n"), 'src/components/Panel/Panel.tsx': "export function Panel({ size = 'm', children }: { size?: 's' | 'm'; children?: any }) { return <div className={size}>{children}</div>; }\n" });
  assert.deepEqual([other.propList.whole, other.propList.names?.includes('size')], [true, true]);
});

test('a Vue component takes what its root takes, and one whose root is a library\'s asks the compiler about it', { skip: SKIP }, async () => {
  // A tag in a comment is no root, in one that is never closed too.
  for (const end of ['', ' -->']) assert.deepEqual((await read(vue('defineProps<{ label?: string }>();', `<section>{{ label }}</section><!-- <button v-bind="$attrs">${end}`))).propList.elements, ['section']);
  const plain = await read(vue('defineProps<{ label?: string }>();', '<button>{{ label }}</button>'));
  assert.deepEqual(listOfProps(plain), { props: ['label'], whole: true, elements: ['button'] });
  const code = vue("import { LibPanel } from '@acme/panel';\ndefineProps<{ label?: string }>();", '<LibPanel>{{ label }}</LibPanel>');
  const none = await read(code);
  assert.equal(none.propList.whole, false);
  const panel = { 'node_modules/@acme/panel/package.json': '{"name":"@acme/panel","version":"1.0.0","types":"index.d.ts"}', 'node_modules/@acme/panel/index.d.ts': "export declare const LibPanel: new () => { $props: { size?: 's' | 'm' } };\n" };
  const asked = await read({ ...code, ...panel }, 'Tile', { types: true });
  assert.deepEqual([asked.propList.whole, asked.propList.names], [true, ['size']], JSON.stringify(asked.propList));
  const missing = await read(code, 'Tile', { types: true });
  assert.equal(missing.propList.whole, false, 'a package that is not installed says nothing');
});

test('the compiler reads a library type through Omit and a union, and says when a package is not there', { skip: SKIP }, async () => {
  const lib = { 'node_modules/@acme/form/package.json': '{"name":"@acme/form","version":"1.0.0","types":"index.d.ts"}', 'node_modules/@acme/form/index.d.ts': "interface A { kind: 'one'; size?: 's' | 'm' }\ninterface B { kind: 'two'; wide?: boolean }\nexport type FormProps = A | B;\n" };
  const code = (from) => tile(`import type { FormProps } from '${from}';\nexport type TileProps = FormProps & { label?: string };\nexport function Tile(props: TileProps) { return <section>{props.label}</section>; }\n`);
  const a = await read({ ...code('@acme/form'), ...lib }, 'Tile', { types: true });
  assert.deepEqual(listOfProps(a), { props: ['kind', 'label', 'size', 'wide'], whole: true, readBy: 'compiler' });
  assert.deepEqual([a.props.kind.options, a.props.kind.required, a.props.wide.required], [['one', 'two'], true, false]);
  const gone = await read(code('@acme/gone'), 'Tile', { types: true });
  assert.equal(gone.propList.whole, false);
  assert.match(gone.propList.why, /FormProps/);
});

test('Angular: an attribute of a real button takes what a button takes, and a host directive adds the inputs named beside it', async () => {
  const code = (host) => ({ 'src/components/tile/tile.component.ts': `import { Component, Input } from '@angular/core';\nimport { Press } from './press';\n@Component({ selector: 'button[acmeTile]', template: '<ng-content />', hostDirectives: ${host} })\nexport class Tile {\n  @Input() label = '';\n}\n` });
  const a = await read(code("[{ directive: Press, inputs: ['held', 'pace: speed'] }]"), 'tile');
  assert.deepEqual(listOfProps(a), { props: ['held', 'label', 'speed'], whole: true, elements: ['button'] });
  assert.equal((await read(code('SHARED'), 'tile')).propList.whole, false);
});

test('a component told which element to draw takes any element\'s attributes, and its list stays open', async () => {
  const a = await read(tile("export function Tile({ as: Tag = 'button', label, ...rest }) { return <Tag {...rest}>{label}</Tag>; }\n"));
  assert.equal(a.propList.whole, false);
  assert.match(a.propList.why, /told to/);
});

// ── What an agent reads ───────────────────────────────────────────────────────
const contractsOf = (files, { types = false } = {}) => alone(types, async () => {
  const root = project({ ...files, 'ds-config.json': JSON.stringify({ name: 'Acme', figmaFileKey: '' }) }, { types });
  await generateContracts(root, JSON.parse(readFileSync(join(root, 'ds-config.json'), 'utf8')));
  const at = (f) => readFileSync(join(root, 'contracts', f), 'utf8');
  return { tile: JSON.parse(at('Tile.contract.json')), llms: at('llms.txt'), catalog: JSON.parse(at('catalog.json')) };
});
test('the contract and llms.txt say whether a list of props is whole, and which values are suggestions', async () => {
  const whole = await contractsOf(tile(KINDS.React.code(OPEN)));
  assert.deepEqual(whole.tile.propList, { whole: true });
  const tone = whole.tile.codeOnly.find((p) => p.name === 'tone');
  assert.deepEqual([tone.options, tone.open], [['primary', 'danger'], ['text']]);
  assert.match(whole.llms, /every prop it takes, unless/);
  assert.match(whole.llms, /tone \(primary, danger, any other text\)/);
  assert.doesNotMatch(whole.llms, /not complete/);
  const part = await contractsOf(tile(KINDS.React.code(CLOSED, true)));
  assert.equal(part.tile.propList.whole, false);
  assert.match(part.tile.propList.why, /@acme\/base/);
  assert.match(part.llms, /- props: this list of props is not complete: .*@acme\/base/);
  assert.match(part.llms, /tone \(primary, danger\)/);
  // The catalog a planned screen is held to says the same.
  const say = (c, props) => checkUi({ component: 'Tile', props }, c.catalog).findings.map((f) => f.level);
  assert.deepEqual([say(whole, { tone: 'festive' }), say(whole, { size: 'm' }), say(part, { size: 'm' }), say(part, { tone: 'festive' })], [[], ['error'], ['warning'], ['error']]);
});
