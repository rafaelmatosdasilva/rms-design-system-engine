// A file generated from the code (a Custom Elements Manifest, a docgen report) goes out of date the moment the code
// changes. Where the code can be read it is believed on what a component takes, and each place the file says otherwise
// is named; what the code could not settle is kept and said. An invented Acme card, in every framework.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { makeFixture, runGate, typescriptRoot } from './helpers.mjs';
import { createApiReader, generatedLines, loadTypeScript } from '../lib/component-api.mjs';
import { generateContracts } from '../lib/contract-gen.mjs';

const TS = typescriptRoot();
const HAS_TS = !!loadTypeScript(TS);

// Read with no TypeScript, or with the tests' own linked in.
const read = (files, name, cfg = {}, { typescript = false } = {}) => {
  const dir = makeFixture(files);
  if (typescript) { delete process.env.DESIGN_SYSTEM_ENGINE_TYPESCRIPT; symlinkSync(join(TS, 'node_modules'), join(dir, 'node_modules'), 'dir'); } else process.env.DESIGN_SYSTEM_ENGINE_TYPESCRIPT = 'project';
  const a = createApiReader(dir, cfg, {}).apiFor(name);
  return { ...a, ...generatedLines([{ component: name, differs: a.differs }]) };
};
const facts = (e) => e && { ...(e.default != null ? { default: e.default } : {}), ...(e.options ? { options: e.options } : {}), ...(e.required != null ? { required: e.required } : {}) };

// ── A manifest, for the frameworks that write one ───────────────────────────────
const field = (name, text, def, more = {}) => ({ kind: 'field', name, type: { text }, default: def, ...more });
const manifest = (declaration, path = 'src/acme-card.ts') => ({ modules: [{ path, declarations: [{ name: 'AcmeCard', tagName: 'acme-card', customElement: true, ...declaration }] }] });
const STALE = {
  description: 'A card.',
  members: [field('size', "'xs' | 'm'", "'xs'", { description: 'How big.' }), field('kind', 'Boolean', "'plain'"), field('gone', 'string')],
  slots: [{ name: '' }, { name: 'header' }, { name: 'prefix' }],
  events: [{ name: 'acme-open' }],
};
const SAYS = [
  'card/size: its default is "m" in the code and "xs" in custom-elements.json. Generate custom-elements.json again',
  "card/size: its values in the code: 's' | 'm' | 'l', in custom-elements.json: 'xs' | 'm'. Generate custom-elements.json again",
  /^card\/kind: its type in the code: 'plain' ?\| ?'loud', in custom-elements\.json: Boolean\. Generate custom-elements\.json again$/,
  'card/gone: a prop only custom-elements.json has, and the code does not. Generate custom-elements.json again',
  'card/prefix: a slot only custom-elements.json has, and the code does not. Generate custom-elements.json again',
];
const lit = ({ base = 'LitElement', head = '', body = '', name = 'AcmeCard' } = {}) => `import { LitElement, html } from 'lit';${head}
@customElement('acme-card') export class ${name} extends ${base} {
  @property() size: 's' | 'm' | 'l' = 'm';
  @property() kind: 'plain' | 'loud' = 'plain';
  ${body}
  render() { return html\`<slot></slot><slot name="header"></slot>\`; }
}`;
const angular = (body = '') => `import { Component, Input } from '@angular/core';
@Component({ selector: 'acme-card', template: '<ng-content></ng-content><ng-content select="[slot=header]"></ng-content>' })
export class AcmeCard { @Input() size: 's' | 'm' | 'l' = 'm'; kind = input<'plain' | 'loud'>('plain'); ${body} }`;

const same = (got, want) => { assert.equal(got.length, want.length, got.join('\n')); want.forEach((w, i) => (w instanceof RegExp ? assert.match(got[i], w) : assert.equal(got[i], w))); };

for (const [what, code] of [['Lit', lit()], ['Angular', angular()]]) {
  test(`${what}: the code wins over an old manifest on defaults, values, types, props and slots, and each difference is named`, () => {
    const a = read({ 'custom-elements.json': manifest(STALE), 'src/acme-card.ts': code }, 'card');
    assert.deepEqual([facts(a.props.size), facts(a.props.kind), a.props.gone], [{ default: 'm', options: ['s', 'm', 'l'] }, { default: 'plain', options: ['plain', 'loud'] }, undefined]);
    assert.deepEqual(a.slots, { named: ['header'], default: true });
    same(a.sure, SAYS);
    assert.deepEqual(a.unsure, []);
    // What the code does not say still comes from the manifest.
    assert.equal(a.props.size.description, 'How big.');
    assert.ok(a.events.includes('acme-open'));
    assert.equal(a.description, 'A card.');
  });
}

test('a plain custom element: its accessors and its shadow root win over an old manifest', () => {
  const a = read({
    'custom-elements.json': manifest({ members: [field('size', 'string', "'xs'"), field('open', 'string'), field('gone', 'string')], slots: [{ name: 'prefix' }] }, 'src/acme-card.js'),
    'src/acme-card.js': `class AcmeCard extends HTMLElement {
  static observedAttributes = ['size', 'open'];
  get size() { return this.getAttribute('size') ?? 'm'; } set size(v) { this.setAttribute('size', v); }
  get open() { return this.hasAttribute('open'); }
  connectedCallback() { this.shadowRoot.innerHTML = \`<slot></slot><slot name="header"></slot>\`; }
}
customElements.define('acme-card', AcmeCard);`,
  }, 'card');
  assert.equal(a.props.size.default, 'm');
  assert.equal(a.props.gone, undefined);
  assert.deepEqual(a.slots, { named: ['header'], default: true });
  same(a.sure, [
    'card/size: its default is "m" in the code and "xs" in custom-elements.json. Generate custom-elements.json again',
    'card/open: its type in the code: boolean, in custom-elements.json: string. Generate custom-elements.json again',
    'card/gone: a prop only custom-elements.json has, and the code does not. Generate custom-elements.json again',
    'card/prefix: a slot only custom-elements.json has, and the code does not. Generate custom-elements.json again',
  ]);
});

test('a prop the code reader could have missed is kept, and the run says why: a mixin, a base class from a package', () => {
  for (const base of ['Focusable(LitElement)', 'Base']) {
    const a = read({ 'custom-elements.json': manifest(STALE), 'src/acme-card.ts': lit({ base, head: "import { Focusable, Base } from '@acme/base';" }) }, 'card');
    assert.ok(a.props.gone, `${base}: kept`);
    assert.equal(a.props.size.default, 'm', 'what the class writes itself still wins');
    same(a.unsure, [`card: prop "gone" read only in custom-elements.json, kept because the code could not be read whole (it extends ${base})`]);
  }
});

test('a prop of the project\'s own base class is read from it, so nothing is said of it', () => {
  const a = read({ 'custom-elements.json': manifest({ members: [field('gone', 'string', "'a'")], slots: [{ name: '' }, { name: 'header' }] }), 'src/acme-card.ts': lit({ base: 'Base', head: "import { Base } from './base.js';" }), 'src/base.ts': "import { LitElement } from 'lit';\nexport class Base extends LitElement { @property() gone = 'a'; }" }, 'card');
  assert.equal(a.props.gone.default, 'a');
  assert.deepEqual([a.sure, a.unsure], [[], []]);
});

test('a field the class declares and does not mark as a prop is never called missing', () => {
  const a = read({ 'custom-elements.json': manifest({ members: [field('wide', 'boolean', 'false')], slots: [{ name: '' }, { name: 'header' }] }), 'src/acme-card.ts': lit({ body: 'wide = false;' }) }, 'card');
  assert.ok(a.props.wide);
  assert.deepEqual([a.sure, a.unsure], [[], []]);
});

test('a type written in another file: its values come from the manifest, and nothing is said to disagree', () => {
  const a = read({
    'custom-elements.json': manifest({ members: [field('size', "'s' | 'm'", "'s'")], slots: [{ name: '' }] }),
    'src/acme-card.ts': "import { LitElement, html } from 'lit';\nimport type { CardSize } from './types.js';\n@customElement('acme-card') export class AcmeCard extends LitElement { @property() size: CardSize = 's'; render() { return html`<slot></slot>`; } }",
  }, 'card');
  assert.deepEqual(facts(a.props.size), { default: 's', options: ['s', 'm'] });
  assert.deepEqual([a.sure, a.unsure], [[], []]);
});

test('a manifest that says what the code says is agreement, whatever way it writes it', () => {
  const a = read({ 'custom-elements.json': manifest({ members: [field('size', "'l' | 'm' | 's' | undefined", '"m"'), field('kind', "'plain' | 'loud'", "'plain'")], slots: [{ name: '' }, { name: 'header' }] }), 'src/acme-card.ts': lit() }, 'card');
  assert.deepEqual([a.sure, a.unsure], [[], []]);
  assert.equal(a.props.size.confidence, 'verified');
});

test('with no code to read, the generated file still describes the component, and a default its own type cannot hold is said', () => {
  const a = read({ 'custom-elements.json': manifest(STALE) }, 'card');
  assert.deepEqual(facts(a.props.size), { default: 'xs', options: ['xs', 'm'] });
  assert.deepEqual(a.slots.named, ['header', 'prefix']);
  same(a.unsure, ['card/kind: custom-elements.json says Boolean with the default "plain", which that type cannot hold']);
  assert.equal(a.props.kind.confidence, 'uncertain');
});

// ── A docgen report, for React and Vue ──────────────────────────────────────────
const union = (...v) => ({ name: 'union', raw: v.map((x) => `'${x}'`).join(' | '), elements: v.map((x) => ({ name: 'literal', value: `'${x}'` })) });
const docgen = (file, slots) => ({ [file]: [{ displayName: 'Card', description: 'A card.', ...(slots ? { slots } : {}), props: {
  size: { tsType: union('xs', 'm'), defaultValue: { value: "'xs'" }, required: false, description: 'How big.' },
  kind: { tsType: { name: 'boolean' }, defaultValue: { value: "'plain'" } },
  label: { tsType: { name: 'string' }, required: false },
  gone: { tsType: { name: 'string' } },
} }] });
const CFG = { codeReading: { docgen: 'docgen.json' } };
const DOC_SAYS = [
  'Card/size: its default is "m" in the code and "xs" in docgen.json. Generate docgen.json again',
  "Card/size: its values in the code: 's' | 'm' | 'l', in docgen.json: 'xs' | 'm'. Generate docgen.json again",
  /^Card\/kind: its type in the code: .+, in docgen\.json: boolean\. Generate docgen\.json again$/,
  'Card/label: required in the code, not required in docgen.json. Generate docgen.json again',
  'Card/gone: a prop only docgen.json has, and the code does not. Generate docgen.json again',
];
const SLOT_SAYS = 'Card/prefix: a slot only docgen.json has, and the code does not. Generate docgen.json again';
const TEMPLATE = '<template><div class="card">{{ label }}<slot/><slot name="header"/></div></template>';
const DOCGEN_CASES = [
  ['React', 'src/Card.tsx', `interface CardProps { size?: 's' | 'm' | 'l'; kind?: 'plain' | 'loud'; label: string }
export function Card({ size = 'm', kind = 'plain', label }: CardProps) { return <div className="card">{label}</div>; }`, false],
  ['Vue with its props typed', 'src/Card.vue', `<script setup lang="ts">
withDefaults(defineProps<{ size?: 's' | 'm' | 'l'; kind?: 'plain' | 'loud'; label: string }>(), { size: 'm', kind: 'plain' });
</script>${TEMPLATE}`, true],
  ['Vue with a named props type', 'src/Card.vue', `<script setup lang="ts">
interface Props { size?: 's' | 'm' | 'l'; kind?: 'plain' | 'loud'; label: string }
const { size = 'm', kind = 'plain' } = defineProps<Props>();
</script>${TEMPLATE}`, true],
  ['Vue with a props object', 'src/Card.vue', `<script>export default { props: { size: { type: String, default: 'm', validator: (v) => ['s', 'm', 'l'].includes(v) }, kind: { type: String, default: 'plain' }, label: { type: String, required: true } } }
</script>${TEMPLATE}`, true],
];
for (const [what, file, code, slots] of DOCGEN_CASES) for (const typescript of [false, true]) {
  test(`${what}: the code wins over an old docgen report${typescript ? ', read with TypeScript too' : ''}`, { skip: typescript && !HAS_TS ? 'no TypeScript compiler available' : false }, () => {
    const a = read({ 'docgen.json': docgen(file, slots ? [{ name: 'default' }, { name: 'prefix' }] : null), [file]: code }, 'Card', CFG, { typescript });
    assert.equal(a.readBy.includes('typescript'), typescript && /tsx|lang="ts"/.test(file + code));
    assert.deepEqual(facts(a.props.size), { default: 'm', options: ['s', 'm', 'l'], required: false });
    assert.equal(a.props.kind.default, 'plain');
    assert.equal(a.props.label.required, true);
    assert.equal(a.props.gone, undefined);
    assert.equal(a.props.size.description, 'How big.', 'its words still come from the report');
    if (slots) assert.deepEqual(a.slots, { named: ['header'], default: true });
    same(a.sure, slots ? [...DOC_SAYS, SLOT_SAYS] : DOC_SAYS);
    assert.deepEqual(a.unsure, []);
  });
}

test('React and Vue: props that join from elsewhere are kept from the report, and the run says so', () => {
  for (const [file, code, why] of [
    ['src/Card.tsx', "interface CardProps extends BaseProps { size?: 's' | 'm' | 'l' }\nexport function Card({ size = 'm', ...rest }: CardProps) { return <div className=\"card\" {...rest} />; }", 'its props type CardProps takes in others'],
    ['src/Card.tsx', "import type { CardProps } from './types';\nexport function Card({ size = 'm', ...rest }: CardProps) { return <div className=\"card\" {...rest} />; }", 'its props type CardProps is not written in its file'],
    ['src/Card.vue', `<script>import shared from './shared'; export default { mixins: [shared], props: { size: { type: String, default: 'm' } } }</script>${TEMPLATE}`, 'it takes in a mixin or another component'],
    ['src/Card.vue', `<script setup lang="ts">import type { Props } from './types'; const { size = 'm' } = defineProps<Props>();</script>${TEMPLATE}`, 'its props type Props is not written in its file'],
  ]) {
    const a = read({ 'docgen.json': docgen(file), [file]: code }, 'Card', CFG);
    assert.ok(a.props.gone && a.props.label, `${file}: kept`);
    assert.ok(!a.sure.some((l) => /gone|label/.test(l)), a.sure.join('\n'));
    assert.ok(a.unsure.some((l) => l.includes('"gone"') && l.endsWith(`kept because the code could not be read whole (${why})`)), a.unsure.join('\n'));
  }
});

// ── Where a run says it ─────────────────────────────────────────────────────────
const PROJECT = {
  'ds-config.json': { paths: { snapshotVars: 'figma-vars.snapshot.json' }, componentSrcDirs: ['src'], ...CFG },
  'figma-component-props.snapshot.json': { Card: { properties: { size: { type: 'VARIANT', defaultValue: 'm', variantOptions: ['s', 'm', 'l'] }, label: { type: 'TEXT', defaultValue: 'Card' } } } },
  'docgen.json': docgen('src/Card.tsx'),
  'src/Card.tsx': DOCGEN_CASES[0][2],
};

test('the prop check compares Figma with the code, lists every difference and keeps it in its result', () => {
  const { out, dir } = runGate('component-prop-check.mjs', PROJECT);
  const r = JSON.parse(readFileSync(join(dir, 'component-prop-result.json'), 'utf8'));
  assert.equal(r.rows.find((x) => x.figmaProp === 'size').status, 'match', out);
  same(r.generated.sure, DOC_SAYS);
  assert.match(out, /GENERATED 5 /);
  for (const line of r.generated.sure) assert.ok(out.includes(line), `${line}\nin\n${out}`);
  const clean = runGate('component-prop-check.mjs', { ...PROJECT, 'docgen.json': {} });
  assert.doesNotMatch(clean.out, /GENERATED/);
  assert.equal(JSON.parse(readFileSync(join(clean.dir, 'component-prop-result.json'), 'utf8')).generated, undefined);
});

test('a contract never repeats an old report over the code, and the run that writes it names the difference', async () => {
  const dir = makeFixture({ ...PROJECT, 'figma-vars.snapshot.json': {} });
  const cfg = JSON.parse(readFileSync(join(dir, 'ds-config.json'), 'utf8'));
  cfg.paths.compPropsSnapshot = 'figma-component-props.snapshot.json';
  const r = await generateContracts(dir, cfg, {});
  const contract = readFileSync(join(r.outDir, 'Card.contract.json'), 'utf8');
  assert.doesNotMatch(contract, /"xs"|"gone"/);
  assert.match(contract, /"plain"/);
  assert.ok(r.generated.sure.some((l) => l.startsWith('Card/size: its default is "m" in the code')), JSON.stringify(r.generated));
});
