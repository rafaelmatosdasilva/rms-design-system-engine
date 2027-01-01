// A prop, or one value of a prop, the code marks as on its way out is a fact of its own: kept in the contract, left out of
// what an agent is offered, and answered with what replaces it where it is used. The same in every framework.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { generateContracts, diffContract } from '../lib/contract-gen.mjs';
import { validate } from '../lib/json-schema.mjs';
import { checkUi } from '../lib/ui-catalog.mjs';
import { a2uiCatalog } from '../lib/a2ui-catalog.mjs';
import { answer, answerLines } from '../lib/query.mjs';
import { checkPage, pageSystem, usageCards } from '../lib/page-check.mjs';
import { editFindings, editTruth } from '../lib/edit-check.mjs';
import { mergeApiReadings, cemComponents, docgenComponents, loadTypeScript, typescriptComponentApi } from '../lib/component-api.mjs';
import { textComponentApi } from '../lib/component-source.mjs';
import { offered, retiredLine, retiredValuesOf, retirementIn, settleRetired } from '../lib/retired-props.mjs';
import { tempDir } from './helpers.mjs';

const put = (files) => { const d = tempDir('retired-'); for (const [f, t] of Object.entries({ 'package.json': '{"name":"@acme/kit","version":"1.0.0"}', ...files })) { mkdirSync(dirname(join(d, f)), { recursive: true }); writeFileSync(join(d, f), t); } return d; };
const MARK = '/** @deprecated since 3.2, use `tone` instead. */', OLD = "/** @deprecated Use 'small'. */";
const SIZE = `'small' | 'large' | ${OLD} 'tiny'`;
const SETS = {
  Vue: { file: 'src/components/Tile.vue', text: `<script setup lang="ts">\ndefineProps<{\n  /** How loud it is. */\n  tone?: 'quiet' | 'loud';\n  ${MARK}\n  kind?: 'plain' | 'strong';\n  size?: ${SIZE};\n}>();\n</script>\n<template><div class="acme-tile"><slot /></div></template>\n`,
    page: 'src/Page.vue', write: (a) => `<script setup>\nimport Tile from './components/Tile.vue';\n</script>\n<template><Tile ${a}>Hi</Tile></template>\n` },
  React: { file: 'src/components/Tile.tsx', text: `export interface TileProps {\n  /** How loud it is. */\n  tone?: 'quiet' | 'loud';\n  ${MARK}\n  kind?: 'plain' | 'strong';\n  size?: ${SIZE};\n  children?: React.ReactNode;\n}\nexport function Tile({ tone = 'quiet', kind, size, children }: TileProps) { return <div className={\`acme-tile \${kind} \${size} \${tone}\`}>{children}</div>; }\n`,
    page: 'src/Page.tsx', write: (a) => `import { Tile } from './components/Tile';\nexport const Page = () => <Tile ${a}>Hi</Tile>;\n` },
  Angular: { file: 'src/components/tile.component.ts', text: `import { Component, Input } from '@angular/core';\n@Component({ selector: 'acme-tile', template: '<div class="acme-tile {{kind}} {{size}} {{tone}}"><ng-content></ng-content></div>' })\nexport class TileComponent {\n  /** How loud it is. */\n  @Input() tone: 'quiet' | 'loud' = 'quiet';\n  ${MARK}\n  @Input() kind: 'plain' | 'strong' = 'plain';\n  @Input() size: ${SIZE} = 'small';\n}\n`,
    page: 'src/page.component.html', write: (a) => `<acme-tile ${a}>Hi</acme-tile>\n` },
  'Web Components': { file: 'src/components/tile.ts', text: `import { LitElement, html } from 'lit';\nimport { customElement, property } from 'lit/decorators.js';\n@customElement('acme-tile')\nexport class AcmeTile extends LitElement {\n  /** How loud it is. */\n  @property() tone: 'quiet' | 'loud' = 'quiet';\n  ${MARK}\n  @property() kind: 'plain' | 'strong' = 'plain';\n  @property() size: ${SIZE} = 'small';\n  render() { return html\`<div class="acme-tile \${this.kind} \${this.size} \${this.tone}"><slot></slot></div>\`; }\n}\n`,
    page: 'src/page.html', write: (a) => `<acme-tile ${a}>Hi</acme-tile>\n` },
};
const figma = { 'src/figma-vars.snapshot.json': '{}', 'src/figma-structure.snapshot.json': JSON.stringify({ components: { tile: { nodeId: '1:1' } } }),
  'src/figma-component-props.snapshot.json': JSON.stringify({ tile: { nodeId: '1:1', properties: { Tone: { type: 'VARIANT', variantOptions: ['Quiet', 'Loud'], defaultValue: 'Quiet' }, Kind: { type: 'VARIANT', variantOptions: ['Plain', 'Strong'], defaultValue: 'Plain' }, Size: { type: 'VARIANT', variantOptions: ['Small', 'Large', 'Tiny'], defaultValue: 'Small' } } } }) };
const json = (d, f) => JSON.parse(readFileSync(join(d, f), 'utf8'));
const contractsOf = async (d, cfg) => { await generateContracts(d, { name: 'Acme', ...cfg }, { force: true }); const catalog = json(d, 'contracts/catalog.json'), name = Object.keys(catalog.components)[0]; return { catalog, name, entry: catalog.components[name], contract: json(d, `contracts/${name}.contract.json`), llms: readFileSync(join(d, 'contracts/llms.txt'), 'utf8') }; };

for (const [framework, s] of Object.entries(SETS)) {
  test(`${framework}: a retired prop and a retired value are facts in the contract and are not offered`, async () => {
    const d = put({ [s.file]: s.text }), { catalog, name, entry, contract, llms } = await contractsOf(d, { figmaFileKey: '' });
    const kind = contract.codeOnly.find((p) => p.name === 'kind'), size = contract.codeOnly.find((p) => p.name === 'size');
    assert.deepEqual(kind.retired, { since: '3.2', useInstead: 'tone' });
    assert.deepEqual(size.options, ['small', 'large', 'tiny']); assert.deepEqual(size.retiredValues, { tiny: { useInstead: 'small' } });
    assert.ok(!contract.codeOnly.find((p) => p.name === 'tone').retired);
    assert.equal(validate(json(d, 'contracts/contract.schema.json'), contract).valid, true);
    assert.deepEqual(Object.keys(entry.props).filter((p) => p !== 'children').sort(), ['size', 'tone']); assert.deepEqual(entry.props.size.values, ['small', 'large']);
    const line = llms.split('\n').find((l) => l.includes('props:')); assert.doesNotMatch(line, /kind|tiny/);
    assert.match(llms, /retired \(never write it\): kind since 3\.2 → tone, size="tiny" → small/);
    assert.doesNotMatch(JSON.stringify(a2uiCatalog(catalog)), /"kind"|"tiny"/);
    // Used all the same: answered with what replaces it, and never refused, since it still works.
    const said = checkUi({ component: name, props: { kind: 'plain', size: 'tiny', tone: 'loud' } }, catalog);
    assert.deepEqual(said.findings.map((f) => [f.level, f.message]), [['warning', `${name}.kind is retired since 3.2: use "tone" instead`], ['warning', `${name}.size = "tiny" is retired: use "small"`]]);
    assert.match(answerLines(answer('kind', { catalog })).join('\n'), /on its way out[\s\S]*use "tone" instead/);
    assert.match(answerLines(answer(name, { catalog })).join('\n'), /retired, never write: kind \(since 3\.2\) → tone · size="tiny" → small/);
  });

  test(`${framework}: a retired prop the design still draws is not offered, under either name`, async () => {
    const { catalog, entry, contract, llms } = await contractsOf(put({ [s.file]: s.text, ...figma }), { paths: { snapshotVars: 'src/figma-vars.snapshot.json', snapshotStructure: 'src/figma-structure.snapshot.json', compPropsSnapshot: 'src/figma-component-props.snapshot.json' } });
    assert.equal(contract.props.find((p) => p.name === 'Kind').bindings.code.retired.useInstead, 'tone');
    assert.deepEqual(Object.keys(entry.props).filter((p) => p !== 'children'), ['Tone', 'Size']); assert.deepEqual(entry.props.Size.values, ['Small', 'Large']);
    assert.doesNotMatch(llms.split('\n').find((l) => l.includes('props:')), /kind|tiny/i);
    for (const props of [{ Kind: 'Plain' }, { kind: 'plain' }]) assert.match(checkUi({ component: 'tile', props }, catalog).findings[0].message, /kind is retired since 3\.2: use "tone" instead/i);
    assert.match(checkUi({ component: 'tile', props: { Size: 'Tiny' } }, catalog).findings[0].message, /"Tiny" is retired: use "Small"/);
    assert.match(checkUi({ component: 'tile', props: { size: 'tiny' } }, catalog).findings[0].message, /"tiny" is retired: use "[Ss]mall"/);
  });

  test(`${framework}: a page or an edit that writes one is told what to write`, async () => {
    const d = put({ [s.file]: s.text, [s.page]: s.write('tone="loud"') });
    await contractsOf(d, { figmaFileKey: '' });
    const system = await pageSystem(d, { figmaFileKey: '' }), name = Object.keys(system.components).find((n) => /tile/i.test(n));
    const found = checkPage(join(d, s.page), s.write('kind="plain" size="tiny"'), system).findings.filter((f) => /retired/.test(f.message));
    assert.deepEqual(found.map((f) => f.level), ['warning', 'warning']);
    assert.match(found[0].message, /"kind" is retired since 3\.2: use "tone" instead/); assert.match(found[1].message, /size="tiny" is retired: use "small"/);
    assert.deepEqual(checkPage(join(d, s.page), s.write('tone="loud" size="small"'), system).findings.filter((f) => /retired/.test(f.message)), []);
    const card = usageCards(system, [name]).join('\n');
    assert.doesNotMatch(/props: (.*)/.exec(card)[1], /kind|tiny/); assert.match(card, /retired, never write: kind → tone · size="tiny" → small/);
    const ctx = editTruth(d, { figmaFileKey: '' }), edit = (t) => editFindings(t.split('\n'), t, { ...ctx, file: join(d, s.page) }).filter((f) => f.kind === 'retired-prop');
    assert.deepEqual(edit(s.write('kind="plain" size="tiny"')).map((f) => /use "(\w+)"/.exec(f.text)[1]), ['tone', 'small']);
    assert.deepEqual(edit(s.write('tone="loud"')), []);
  });
}

test('a retired value is read from a list, a map, an enum and a type of another file, and only for the prop that takes it', () => {
  const at = (text, options, name, file = null) => Object.keys(retiredValuesOf(options, { name, text, file }) ?? {});
  const all = ['small', 'large', 'tiny'];
  assert.deepEqual(at(`const SIZES = [\n  'small',\n  'large',\n  'tiny', // @deprecated use small\n] as const;\ntype Size = (typeof SIZES)[number];\ninterface P { size?: Size; gap?: Gap }\ntype Gap = 'small' | 'large' | 'tiny';`, all, 'size'), ['tiny']);
  assert.deepEqual(at(`const SIZES = ['small', 'large', /** @deprecated */ 'tiny'];\ninterface P { size?: (typeof SIZES)[number]; gap?: Gap }\ntype Gap = 'small' | 'large' | 'tiny';`, all, 'gap'), []);
  assert.deepEqual(at(`const SIZES = {\n  small: 1,\n  /** @deprecated */\n  tiny: 2,\n};\ninterface P { size?: keyof typeof SIZES }`, all, 'size'), ['tiny']);
  assert.deepEqual(at(`enum Size { Small = 'small', /** @deprecated */ Tiny = 'tiny' }\nclass T { size: Size = Size.Small; }`, all, 'size'), ['tiny']);
  assert.deepEqual(at(`const v = cva('', { variants: { size: { small: 'a', /** @deprecated */ tiny: 'b' }, gap: { small: 'a', tiny: 'b' } } });`, all, 'size'), ['tiny']);
  assert.deepEqual(at(`const v = cva('', { variants: { size: { small: 'a', /** @deprecated */ tiny: 'b' }, gap: { small: 'a', tiny: 'b' } } });`, all, 'gap'), []);
  const d = put({ 'src/sizes.ts': "export type Size =\n  | 'small'\n  | 'large'\n  /** @deprecated use 'small' */\n  | 'tiny';\n", 'src/index.ts': "export * from './sizes';\n", 'src/Tile.tsx': "import type { Size } from './index';\nexport interface TileProps {\n  size?: Size;\n}\nexport function Tile({ size }: TileProps) { return <div className={size} />; }\n" });
  const file = join(d, 'src/Tile.tsx'), size = textComponentApi(file, readFileSync(file, 'utf8')).props.size;
  assert.deepEqual(size.options, all); assert.deepEqual(size.retiredValues, { tiny: { useInstead: 'small' } });
});

test('a mark in the middle of a list never cuts the list short', () => {
  for (const union of ["/** @deprecated use 'small' */ 'tiny' | 'small' | 'large'", "'small' | /** @deprecated use 'small' */ 'tiny' | 'large'", "\n    | 'small'\n    // @deprecated use 'small'\n    | 'tiny'\n    | 'large'"]) {
    const { size } = textComponentApi('Tile.tsx', `export interface TileProps {\n  size?: ${union};\n  label?: string;\n}\nexport function Tile({ size }: TileProps) { return <div />; }\n`).props;
    assert.deepEqual([...size.options].sort(), ['large', 'small', 'tiny'], union); assert.deepEqual(size.retiredValues, { tiny: { useInstead: 'small' } }, union);
  }
});

test('what replaces it is only a prop or a value the component has, its own words otherwise', () => {
  const props = (words, more = {}) => settleRetired({ kind: { retired: retirementIn(`/** ${words} */`) }, tone: {}, 'aria-label': {}, ...more }).kind.retired;
  assert.deepEqual(props('@deprecated'), {});
  assert.deepEqual(props('@deprecated in v4.0.0 in favour of {@link tone}'), { since: '4.0.0', useInstead: 'tone' });
  assert.deepEqual(props('@deprecated use tone="loud" instead'), { useInstead: 'tone="loud"' });
  assert.deepEqual(props('@deprecated Use the `aria-label` attribute instead.'), { useInstead: 'aria-label' });
  assert.deepEqual(props('@deprecated Draw a Panel around it.'), { why: 'Draw a Panel around it.' });
  assert.deepEqual(props('@deprecated It fails contrast. Use tone.'), { why: 'It fails contrast. Use tone.', useInstead: 'tone' });
  assert.deepEqual(props('@deprecated use look', { look: { retired: { why: 'use tone' } } }), { useInstead: 'tone' });
  assert.equal(retirementIn('/** Never deprecated. */'), null);
  assert.equal(retiredLine('Tile "kind"', {}), 'Tile "kind" is retired, and its code does not say what replaces it');
  assert.deepEqual(offered({ a: { retired: {} }, b: { options: ['x', 'y'], retiredValues: { y: {} } } }), { b: { options: ['x'], retiredValues: { y: {} } } });
});

test('a generated description and the compiler say it too, and a merge keeps it', () => {
  const [c] = cemComponents({ modules: [{ declarations: [{ customElement: true, name: 'Tile', members: [{ kind: 'field', name: 'kind', deprecated: 'use tone' }, { kind: 'field', name: 'tone' }, { kind: 'field', name: 'old', deprecated: true }] }] }] });
  const m = mergeApiReadings([{ source: 'custom-elements', props: c.props, slots: c.slots, events: [] }]);
  assert.deepEqual(m.props.kind.retired, { useInstead: 'tone' }); assert.deepEqual(m.props.old.retired, {}); assert.ok(!m.props.tone.retired);
  const [r] = docgenComponents([{ displayName: 'Tile', props: { kind: { description: 'Its look.\n@deprecated use tone' }, tone: {} } }]), [v] = docgenComponents([{ displayName: 'Tile', props: [{ name: 'kind', tags: { deprecated: [{ description: 'use tone', title: 'deprecated' }] } }, { name: 'tone' }] }]);
  assert.equal(r.props.kind.retired.why, 'use tone'); assert.equal(v.props.kind.retired.why, 'use tone');
  const ts = loadTypeScript(process.cwd());
  if (ts) assert.equal(typescriptComponentApi(ts, 'Tile.tsx', SETS.React.text, 'Tile').props.kind.retired.since, '3.2');
});

test('a prop newly retired is a heads-up, never a break', () => {
  const of = (retired) => ({ name: 'tile', version: '1.0.0', props: [], codeOnly: [{ name: 'kind', ...(retired ? { retired: { useInstead: 'tone' } } : {}) }] });
  assert.deepEqual(diffContract(of(false), of(true), 'tile').map((x) => [x.level, x.msg]), [['deprecation', 'tile: prop "kind" retired (use tone)']]);
  assert.deepEqual(diffContract(of(true), of(true), 'tile'), []);
});
