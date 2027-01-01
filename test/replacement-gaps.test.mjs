// What a retired component's replacement cannot do yet, and a patch for each use that can move, in every framework
// (replacement-gaps.mjs, replacement-patch.mjs). Every patch here is applied with git and read back.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { budget, tempDir } from './helpers.mjs';
import { generateContracts } from '../lib/contract-gen.mjs';
import { replacementGaps, compareContracts, partsOf, writeGaps, gapsMarkdown, gapsLines, answersStub, retiredPairs } from '../lib/replacement-gaps.mjs';
import { applySplices } from '../lib/replacement-patch.mjs';
import { linesDiff } from '../lib/rename-sweep.mjs';
import { authoredShape } from '../lib/authored-shape.mjs';

const write = (root, files) => { for (const [f, t] of Object.entries(files)) { mkdirSync(dirname(join(root, f)), { recursive: true }); writeFileSync(join(root, f), t); } };
const ANSWERS = { options: { kind: { to: 'tone', values: { ghost: 'quiet' } } }, slots: { header: 'top' }, events: { close: 'dismiss' } };
const CFG = { figmaFileKey: '', products: { shop: { dir: 'apps/shop' } } };
async function project(system, app, { equivalents = ANSWERS, old = 'OldCard', next = 'Card' } = {}) {
  const root = tempDir('replacement-');
  write(root, { 'package.json': JSON.stringify({ name: '@acme/kit', version: '2.0.0' }), 'ds-config.json': JSON.stringify(CFG),
    'contract.authored.json': JSON.stringify({ components: { [old]: { status: 'deprecated', supersededBy: next, equivalents } } }),
    ...system, ...Object.fromEntries(Object.entries(app).map(([f, t]) => [`apps/shop/${f}`, t])) });
  await generateContracts(root, CFG, { force: true });
  return root;
}
const gaps = (root, opts) => replacementGaps(root, CFG, opts);
const at = (l) => l.map((u) => u.line);
// The patches applied where git applies them, and a file as it is after.
function applied(root, r, file) {
  for (const p of r.patches) { writeFileSync(join(root, 'p.diff'), p.diff); const g = spawnSync('git', ['apply', '--whitespace=nowarn', 'p.diff'], { cwd: join(root, p.root), encoding: 'utf8' }); assert.equal(g.status, 0, g.stderr + p.diff); }
  return readFileSync(join(root, 'apps/shop', file), 'utf8');
}

// The same uses in each framework, so every one is held to one answer: the first and the last can move, one is held back
// by an option nothing there does, and two cannot be read for certain.
async function same(root, file, first) {
  const r = await gaps(root), [p] = r.pairs, line = (...n) => n.map((x) => first + x);
  assert.deepEqual(at(p.uses.ready), line(0, 4), JSON.stringify(p.uses, null, 1));
  assert.deepEqual(at(p.uses.held), line(1));
  assert.deepEqual(p.uses.held[0].by.map((h) => `${h.kind} ${h.name}`), ['option dense']);
  assert.deepEqual(at(p.uses.person), line(2, 3), 'a use whose options are spread in, and one whose value is worked out later, are never patched');
  assert.match(p.uses.person[0].why, /come from an object/);
  assert.match(p.uses.person[1].why, /only known when the page runs/);
  assert.equal(p.uses.ready[0].product.toLowerCase(), 'shop');
  assert.deepEqual((await gaps(root)).patches, r.patches, 'the same code gives the same patch');
  return applied(root, r, file);
}

test('Vue: each use that can move is rewritten, the others are listed', async () => {
  const root = await project({
    'src/OldCard.vue': `<script setup lang="ts">\nwithDefaults(defineProps<{ kind?: 'plain' | 'ghost'; dense?: boolean; title?: string }>(), { kind: 'plain' });\ndefineEmits(['close']);\n</script>\n<template><section><slot name="header"/><slot/></section></template>`,
    'src/Card.vue': `<script setup lang="ts">\nwithDefaults(defineProps<{ tone?: 'plain' | 'quiet'; title?: string }>(), { tone: 'plain' });\ndefineEmits(['dismiss']);\n</script>\n<template><section><slot name="top"/><slot/></section></template>`,
  }, { 'src/Page.vue': `<script setup>
import OldCard from '@acme/kit/src/OldCard.vue';
</script>
<template><main>
<OldCard v-if="on" kind="ghost" title="A" @close="shut"><template #header>H</template>Body</OldCard>
<OldCard dense title="B">b</OldCard>
<old-card v-bind="given"/>
<OldCard :kind="chosen"/>
<old-card :title="name" class="wide"/>
</main></template>
` });
  assert.equal(await same(root, 'src/Page.vue', 5), `<script setup>
import OldCard from '@acme/kit/src/OldCard.vue';
import Card from '@acme/kit/src/Card.vue';
</script>
<template><main>
<Card v-if="on" tone="quiet" title="A" @dismiss="shut"><template #top>H</template>Body</Card>
<OldCard dense title="B">b</OldCard>
<old-card v-bind="given"/>
<OldCard :kind="chosen"/>
<card :title="name" class="wide"/>
</main></template>
`);
});

test('React: the same, with its import and what it is given to draw', async () => {
  const root = await project({
    'src/OldCard.tsx': `export interface OldCardProps { kind?: 'plain' | 'ghost'; dense?: boolean; title?: string; onClose?: () => void; header?: React.ReactNode; children?: React.ReactNode }\nexport function OldCard({ kind = 'plain', dense = false, title, onClose, header, children }: OldCardProps) { return <section className={kind} onClick={onClose}>{header}{title}{children}</section>; }`,
    'src/Card.tsx': `export interface CardProps { tone?: 'plain' | 'quiet'; title?: string; onDismiss?: () => void; top?: React.ReactNode; children?: React.ReactNode }\nexport function Card({ tone = 'plain', title, onDismiss, top, children }: CardProps) { return <section className={tone} onClick={onDismiss}>{top}{title}{children}</section>; }`,
    'src/index.ts': `export { OldCard } from './OldCard';\nexport { Card } from './Card';`,
  }, { 'src/Page.tsx': `import { OldCard as Panel } from '@acme/kit';
export const Page = ({ on, given, chosen, name }) => (<main>
{on && <Panel key="a" kind={'ghost'} title="A" onClose={() => shut(1 > 0)} header={<b>H</b>}>Body</Panel>}
<Panel dense title="B">b</Panel>
<Panel {...given}/>
<Panel kind={chosen}/>
<Panel title={name}/>
</main>);
` }, { equivalents: { ...ANSWERS, events: { onClose: 'onDismiss' } } });
  assert.equal(await same(root, 'src/Page.tsx', 3), `import { OldCard as Panel, Card } from '@acme/kit';
export const Page = ({ on, given, chosen, name }) => (<main>
{on && <Card key="a" tone="quiet" title="A" onDismiss={() => shut(1 > 0)} top={<b>H</b>}>Body</Card>}
<Panel dense title="B">b</Panel>
<Panel {...given}/>
<Panel kind={chosen}/>
<Card title={name}/>
</main>);
`);
});

const ngCard = (cls, tag, opt, values, extra, out, slot) => `import { Component, Input, Output, EventEmitter } from '@angular/core';
@Component({ selector: '${tag}', standalone: true, template: \`<section><ng-content select="[${slot}]"></ng-content><ng-content></ng-content></section>\` })
export class ${cls} { @Input() ${opt}: ${values} = 'plain'; ${extra} @Input() title: string = ''; @Output() ${out} = new EventEmitter<void>(); }`;
const NG = { 'src/old-card.component.ts': ngCard('OldCardComponent', 'acme-old-card', 'kind', "'plain' | 'ghost'", '@Input() dense: boolean = false;', 'close', 'header'), 'src/card.component.ts': ngCard('CardComponent', 'acme-card', 'tone', "'plain' | 'quiet'", '', 'dismiss', 'top'),
  'src/index.ts': `export * from './old-card.component';\nexport * from './card.component';` };
test('Angular: a template of its own, and the imports of its component beside it', async () => {
  const root = await project(NG, { 'src/page.component.ts': `import { Component } from '@angular/core';
import { OldCardComponent } from '@acme/kit';
@Component({ selector: 'shop-page', standalone: true, imports: [OldCardComponent], templateUrl: './page.component.html' })
export class PageComponent { chosen: any; }
`, 'src/page.component.html': `<main>
<acme-old-card *ngIf="on" kind="ghost" title="A" (close)="shut()"><b header>H</b>Body</acme-old-card>
<acme-old-card dense title="B">b</acme-old-card>
<acme-old-card [kind]="chosen" [title]="name"></acme-old-card>
<acme-old-card #held></acme-old-card>
<acme-old-card [title]="name" class="wide"></acme-old-card>
</main>
` }, { old: 'old-card', next: 'card' });
  const r = await gaps(root), [p] = r.pairs;
  assert.deepEqual([at(p.uses.ready), at(p.uses.held), at(p.uses.person)], [[2, 6], [3], [4, 5]], JSON.stringify(p.uses, null, 1));
  assert.match(p.uses.person[0].why, /only known when the page runs/);
  assert.match(p.uses.person[1].why, /by a reference/);
  assert.equal(applied(root, r, 'src/page.component.html'), `<main>
<acme-card *ngIf="on" tone="quiet" title="A" (dismiss)="shut()"><b top>H</b>Body</acme-card>
<acme-old-card dense title="B">b</acme-old-card>
<acme-old-card [kind]="chosen" [title]="name"></acme-old-card>
<acme-old-card #held></acme-old-card>
<acme-card [title]="name" class="wide"></acme-card>
</main>
`);
  const ts = readFileSync(join(root, 'apps/shop/src/page.component.ts'), 'utf8');
  assert.match(ts, /import \{ OldCardComponent, CardComponent \} from '@acme\/kit';/);
  assert.match(ts, /imports: \[OldCardComponent, CardComponent\]/);
});

test('Angular: a template written in the component, and a class it asks for elsewhere', async () => {
  const page = (body) => `import { Component${body ? ', ViewChild' : ''} } from '@angular/core';
import { OldCardComponent } from '@acme/kit';
@Component({ selector: 'shop-page', standalone: true, imports: [OldCardComponent], template: \`
<acme-old-card kind="ghost">Body</acme-old-card>
\` })
export class PageComponent {${body} }
`;
  const root = await project(NG, { 'src/page.component.ts': page(''), 'src/asks.component.ts': page(' @ViewChild(OldCardComponent) card;') }, { old: 'old-card', next: 'card' });
  const r = await gaps(root), { ready, person } = r.pairs[0].uses;
  assert.deepEqual([ready.map((u) => u.file), person.map((u) => u.file)], [['apps/shop/src/page.component.ts'], ['apps/shop/src/asks.component.ts']], JSON.stringify(r.pairs[0].uses));
  assert.match(person[0].why, /by its class/);
  const now = applied(root, r, 'src/page.component.ts');
  assert.match(now, /import \{ CardComponent \} from '@acme\/kit';/);
  assert.match(now, /imports: \[CardComponent\]/);
  assert.match(now, /<acme-card tone="quiet">Body<\/acme-card>/);
});

const lit = (cls, tag, props, out, slot) => `import { LitElement, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
@customElement('${tag}')
export class ${cls} extends LitElement { ${props} @property({ attribute: 'card-title' }) cardTitle: string = '';
  render() { return html\`<section><slot name="${slot}"></slot><slot></slot><button @click=\${() => this.dispatchEvent(new CustomEvent('${out}'))}></button></section>\`; } }`;
const LIT = { 'src/old-card.ts': lit('OldCard', 'acme-old-card', "@property() kind: 'plain' | 'ghost' = 'plain'; @property({ type: Boolean }) dense: boolean = false;", 'close', 'header'), 'src/card.ts': lit('Card', 'acme-card', "@property() tone: 'plain' | 'quiet' = 'plain';", 'dismiss', 'top') };
test('Lit: the same, its import with it', async () => {
  const root = await project(LIT, { 'src/page.ts': `import { LitElement, html } from 'lit';
import '@acme/kit/src/old-card.js';
@customElement('shop-page') class Page extends LitElement { render() { return html\`<main>
<acme-old-card kind=\${'ghost'} card-title="A" @close=\${() => this.shut(1 > 0)}><b slot="header">H</b>Body</acme-old-card>
<acme-old-card dense card-title="B">b</acme-old-card>
<acme-old-card \${spread(this.given)}></acme-old-card>
<acme-old-card .kind=\${this.chosen}></acme-old-card>
<acme-old-card .cardTitle=\${this.name}>\${this.body}</acme-old-card>
</main>\`; } }
` }, { old: 'old-card', next: 'card' });
  assert.equal(await same(root, 'src/page.ts', 4), `import { LitElement, html } from 'lit';
import '@acme/kit/src/old-card.js';
import '@acme/kit/src/card.js';
@customElement('shop-page') class Page extends LitElement { render() { return html\`<main>
<acme-card tone="quiet" card-title="A" @dismiss=\${() => this.shut(1 > 0)}><b slot="top">H</b>Body</acme-card>
<acme-old-card dense card-title="B">b</acme-old-card>
<acme-old-card \${spread(this.given)}></acme-old-card>
<acme-old-card .kind=\${this.chosen}></acme-old-card>
<acme-card .cardTitle=\${this.name}>\${this.body}</acme-card>
</main>\`; } }
`);
});

test('plain custom elements: a page, with what loads the new one said', async () => {
  const el = (cls, tag, opt, values, slot) => `class ${cls} extends HTMLElement { static observedAttributes = ['${opt}'${tag === 'acme-old-card' ? ", 'dense'" : ''}];
  /** @type {${values}} */ get ${opt}() { return this.getAttribute('${opt}') ?? 'plain'; } set ${opt}(v) { this.setAttribute('${opt}', v); }
  ${tag === 'acme-old-card' ? "get dense() { return this.hasAttribute('dense'); } set dense(v) { this.toggleAttribute('dense', v); }" : ''}
  connectedCallback() { this.attachShadow({ mode: 'open' }).innerHTML = \`<section><slot name="${slot}"></slot><slot></slot></section>\`; } }
customElements.define('${tag}', ${cls});
export { ${cls} };`;
  const root = await project({ 'src/old-card.js': el('OldCard', 'acme-old-card', 'kind', "'plain'|'ghost'", 'header'), 'src/card.js': el('Card', 'acme-card', 'tone', "'plain'|'quiet'", 'top') }, { 'index.html': `<main>
<acme-old-card kind="ghost" id="one"><b slot="header">H</b>Body</acme-old-card>
<acme-old-card dense>b</acme-old-card>
</main>` }, { old: 'old-card', next: 'card', equivalents: { options: ANSWERS.options, slots: ANSWERS.slots } });
  const r = await gaps(root), [p] = r.pairs;
  assert.deepEqual([at(p.uses.ready), at(p.uses.held), at(p.uses.person)], [[2], [3], []], JSON.stringify([p.uses, p.parts], null, 1));
  assert.match(p.uses.ready[0].note, /load it where <acme-old-card> is loaded/);
  assert.equal(applied(root, r, 'index.html'), `<main>
<acme-card tone="quiet" id="one"><b slot="top">H</b>Body</acme-card>
<acme-old-card dense>b</acme-old-card>
</main>`);
});

// ── The two contracts ───────────────────────────────────────────────────────────
const c = (options = [], more = {}) => partsOf({ codeOnly: options, ...more });
const part = (r, name) => r.parts.find((p) => p.name === name);
const words = (name, more = {}) => ({ name, type: 'string', ...more }), one = (name, options, more = {}) => ({ name, options, ...more });

test('two parts that sound alike are a question, and only the team pairs them', () => {
  const old = c([one('variant', ['a', 'b'])], { events: [{ name: 'close' }] }), next = c([one('variation', ['a', 'b'])], { events: [{ name: 'closed' }] });
  const r = compareContracts(old, next);
  assert.deepEqual(r.parts.map((p) => [p.name, p.state, p.free]), [['variant', 'question', ['variation']], ['close', 'question', ['closed']]]);
  const said = compareContracts(old, next, { options: { variant: 'variation' }, events: { close: null } });
  assert.deepEqual(said.parts.map((p) => [p.name, p.state, p.to]), [['variant', 'renamed', 'variation'], ['close', 'none', undefined]]);
  assert.equal(part(compareContracts(old, next, { options: { variant: '?' } }), 'variant').state, 'question', 'a question mark is no answer');
  const gone = compareContracts(old, next, { options: { variant: 'look', size: 'x' } });
  assert.match(part(gone, 'variant').why, /the answer says look/);
  assert.deepEqual(gone.wrong, ['options.size: the old one has no such option']);
});

test('the same name is the same thing only when it takes the same', () => {
  const r = compareContracts(c([one('size', ['s', 'm', 'xl']), words('label'), { name: 'open', type: 'boolean' }, words('icon'), one('mode', ['x', 'y'])]), c([one('size', ['s', 'm', 'l']), words('label'), { name: 'open', type: 'string' }, one('icon', ['a', 'b']), one('mode', ['x'])]));
  assert.deepEqual(r.parts.map((p) => [p.name, p.state]), [['size', 'same'], ['label', 'same'], ['open', 'question'], ['icon', 'question'], ['mode', 'same']]);
  assert.deepEqual(part(r, 'size').values.map((v) => [v.value, v.state]), [['xl', 'question']], 'l may be what xl is: a question');
  assert.deepEqual(part(r, 'mode').values.map((v) => [v.value, v.state]), [['y', 'none']], 'nothing is left over there for y to be');
});

test('left out is held to its default too', () => {
  const r = compareContracts(c([one('size', ['s', 'm'], { default: 'm' }), one('tone', ['a', 'b']), { name: 'flat', type: 'boolean', default: false }]), c([one('size', ['s', 'm'], { default: 's' }), one('tone', ['a', 'b'], { default: 'a' }), { name: 'flat', type: 'boolean' }]));
  assert.deepEqual(part(r, 'size').leftOut, { write: { size: 'm' } });
  assert.match(part(r, 'tone').leftOut.ask, /the old one had no default/);
  assert.deepEqual(part(r, 'flat').leftOut, {});
});

test('states follow the option that turns them on, and slots say what they hand their content', () => {
  const r = compareContracts(c([{ name: 'disabled', type: 'boolean' }], { states: [{ name: 'disabled=true' }, { name: 'hover' }, { name: 'busy' }], codeSlots: [{ name: 'item', props: ['row', 'index'] }] }), c([{ name: 'disabled', type: 'boolean' }], { states: [{ name: 'hover' }], codeSlots: [{ name: 'item', props: ['row'] }] }));
  assert.deepEqual(r.parts.filter((p) => p.kind === 'state').map((p) => [p.name, p.state, p.follows]), [['disabled=true', 'same', 'disabled'], ['hover', 'same', undefined], ['busy', 'none', undefined]]);
  assert.deepEqual(part(r, 'item').notHanded, ['index']);
});

test('a status written by hand names the replacement, by any way of writing its name', () => {
  assert.deepEqual(retiredPairs({ 'old-card': {}, card: {}, tile: { status: { state: 'deprecated' } } }, { OldCard: { status: 'deprecated', supersededBy: 'Card' } }), [{ from: 'old-card', named: 'Card', to: 'card' }, { from: 'tile', named: null, to: null }]);
});

// ── A use, part by part ─────────────────────────────────────────────────────────
const vue = (props, more = '') => `<script setup lang="ts">\nwithDefaults(defineProps<{ ${props} }>(), {${more.startsWith('{') ? more.slice(1, -1) : ''}});\n${more.startsWith('{') ? '' : more}\n</script>\n<template><section><slot/></section></template>`;
const vuePage = (body, script = "import OldCard from '@acme/kit/src/OldCard.vue';") => `<script setup>\n${script}\n</script>\n<template><main>\n${body}\n</main></template>\n`;
const oneFile = async (oldProps, newProps, body, equivalents, { script, oldMore, newMore } = {}) => {
  const root = await project({ 'src/OldCard.vue': vue(oldProps, oldMore), 'src/Card.vue': vue(newProps, newMore) }, { 'src/Page.vue': vuePage(body, script) }, { equivalents });
  const r = await gaps(root);
  return { root, r, uses: r.pairs[0].uses, now: () => applied(root, r, 'src/Page.vue') };
};

test('a value that is another option there, an option that goes, one the new one asks for', async () => {
  const x = await oneFile('primary?: boolean; legacy?: string; note?: string', "tone?: 'strong' | 'calm'; label: string; note?: string", `<OldCard primary legacy="x" note="n"/>\n<OldCard\n  primary\n  legacy="x"\n  note="n"\n/>\n<OldCard :primary="on"/>`,
    { options: { primary: { values: { true: { tone: 'strong' } } }, legacy: { drop: true } }, needs: { label: 'Details' } });
  assert.deepEqual([at(x.uses.ready), at(x.uses.person)], [[5, 6], [11]], JSON.stringify(x.r.pairs[0], null, 1));
  const now = x.now();
  assert.match(now, /<Card label="Details" tone="strong" note="n"\/>/);
  assert.match(now, /<Card label="Details"\n {2}tone="strong"\n {2}note="n"\n\/>/, 'a line whose option goes, goes with it');
});

test('what the new one asks for and nobody gives holds a use back, the most used first', async () => {
  const x = await oneFile("size?: 's' | 'xl'; wide?: boolean; note?: string", "size?: 's' | 'l'; label: string; note?: string", '<OldCard size="xl"/>\n<OldCard wide/>\n<OldCard size="s"/>', {});
  assert.deepEqual(x.r.pairs[0].holds.map((h) => [h.kind, h.name, h.value, h.uses.length]), [['needs', 'label', undefined, 3], ['option', 'size', 'xl', 1], ['option', 'wide', undefined, 1]]);
  assert.deepEqual(x.r.patches, []);
  assert.deepEqual(answersStub(x.r.pairs[0]).components.OldCard.equivalents, { options: { size: { to: 'size', values: { xl: '?' } }, wide: '?' }, needs: { label: '?' } });
  const md = gapsMarkdown(x.r);
  assert.match(md, /- \*\*Label, which the new one asks for\*\*: 3 uses \(1 held back by this alone\)/);
  assert.match(md, /3 uses: 0 can move with the patch, 3 held back, 0 for a person to look at\./);
  assert.ok(!md.includes(';'), 'no semicolon in its own words');
});

test('a default that differs is written out, so the use stays as it was', async () => {
  const x = await oneFile("size?: 's' | 'm'; note?: string", "size?: 's' | 'm'; note?: string", '<OldCard note="n"/>\n<OldCard size="s"/>\n<OldCard :size="on ? \'s\' : undefined"/>', {}, { oldMore: "{ size: 'm' }", newMore: "{ size: 's' }" });
  assert.deepEqual([at(x.uses.ready), at(x.uses.person)], [[5, 6], [7]]);
  assert.match(x.now(), /<Card size="m" note="n"\/>\n<Card size="s"\/>/);
});

test('bound both ways: the option and what hands it back move together', async () => {
  const x = await oneFile('open?: boolean', 'shown?: boolean', '<OldCard v-model:open="on"/>\n<OldCard v-model:open.lazy="on"/>', { options: { open: 'shown' } }, { oldMore: "defineEmits(['update:open']);", newMore: "defineEmits(['update:shown']);" });
  assert.deepEqual(at(x.uses.ready), [5, 6], JSON.stringify(x.r.pairs[0]));
  assert.match(x.now(), /<Card v-model:shown="on"\/>\n<Card v-model:shown.lazy="on"\/>/);
});

test('what is not in the contract is never carried across by a guess', async () => {
  const x = await oneFile('note?: string', 'note?: string; title?: string', '<OldCard ref="card"/>\n<OldCard title="a tooltip"/>\n<OldCard @saved="go"/>\n<OldCard @click="go" data-id="1" :key="k"/>\n<OldCard v-html="x"/>\n<component :is="which"/>', {});
  assert.deepEqual([at(x.uses.ready), at(x.uses.person)], [[8], [5, 6, 7, 9, 10]], JSON.stringify(x.uses, null, 1));
});

test('the import goes once nothing else names it, and a taken name is given another', async () => {
  const x = await oneFile('note?: string', 'note?: string', '<OldCard note="n"/>', {});
  assert.match(x.now(), /import Card from '@acme\/kit\/src\/Card\.vue';\n<\/script>/);
  const y = await oneFile('note?: string', 'note?: string', '<OldCard note="n"/>\n<Card/>', {}, { script: "import OldCard from '@acme/kit/src/OldCard.vue';\nimport Card from './Card.vue';" });
  assert.match(y.now(), /import SystemCard from '@acme\/kit\/src\/Card\.vue';\nimport Card from '\.\/Card\.vue';[\s\S]*<SystemCard note="n"\/>\n<Card\/>/);
  const z = await oneFile('note?: string', 'note?: string', '<OldCard note="n"/>', {}, { script: "import { OldCard, other } from './kit';" });
  assert.equal(z.uses.ready.length, 0, 'an import nobody can follow is never rewritten');
});

test('React: a component handed on in code, one passed by its class name, and a class name', async () => {
  const comp = (n) => `export interface ${n}Props { note?: string }\nexport function ${n}({ note }: ${n}Props) { return <section>{note}</section>; }`;
  const root = await project({ 'src/OldCard.tsx': comp('OldCard'), 'src/Card.tsx': comp('Card') }, {
    'src/A.tsx': "import { OldCard } from '@acme/kit/src/OldCard';\nexport const A = () => <OldCard note=\"n\" />;\n",
    'src/B.tsx': "import { OldCard } from '@acme/kit/src/OldCard';\nexport const B = () => <Row as={OldCard} />;\n",
    'src/C.tsx': "import { OldCard } from '@acme/kit/src/OldCard';\nexport const C = () => <OldCard className=\"wide\" />;\n",
  }, { equivalents: {} });
  const r = await gaps(root), { ready, person } = r.pairs[0].uses;
  assert.deepEqual([ready.map((u) => u.file), person.map((u) => u.file)], [['apps/shop/src/A.tsx'], ['apps/shop/src/B.tsx', 'apps/shop/src/C.tsx']], JSON.stringify(r.pairs[0].uses));
  assert.equal(applied(root, r, 'src/A.tsx'), "import { Card } from '@acme/kit/src/Card';\nexport const A = () => <Card note=\"n\" />;\n");
});

test('Vue: a list of components, content that reads what it is handed, a file of Windows lines, one no file imports', async () => {
  const comp = (cls, item) => `<script setup lang="ts">\ndefineProps<{ note?: string }>();\n</script>\n<template><section class="${cls}"><slot name="item" ${item}/><slot/></section></template>`;
  const root = await project({ 'src/OldCard.vue': comp('old-card', ':row="1" :at="2"'), 'src/Card.vue': comp('card', ':row="1"'),
    'src/index.ts': "export { default as OldCard } from './OldCard.vue';\nexport { default as Card } from './Card.vue';" }, {
    'A.vue': `<template>
<OldCard><template #item="{ row }">{{ row }}</template></OldCard>
<OldCard><template #item="{ row, at: n }">{{ row }}{{ n }}</template></OldCard>
<OldCard><template #item="all">{{ all.row }}</template></OldCard>
</template>
<script>
import { OldCard } from '@acme/kit';
export default {
  components: { OldCard, Other },
};
</script>
`,
    'B.vue': '<template><p>\n<old-card>b</old-card>\n</p></template>\n',
    'C.vue': "<template><p>\r\n<OldCard note=\"c\" />\r\n</p></template>\r\n<script setup>\r\nimport { OldCard } from '@acme/kit';\r\n</script>\r\n",
  }, { equivalents: {} });
  const r = await gaps(root), { ready, held, person } = r.pairs[0].uses;
  assert.deepEqual([ready.map((u) => `${u.file.split('/').pop()}:${u.line}`), held.map((u) => u.line), person], [['A.vue:2', 'B.vue:2', 'C.vue:2'], [3, 4], []], JSON.stringify(r.pairs[0].uses, null, 1));
  assert.match(held[0].by[0].why, /does not hand its content at/);
  assert.match(ready[1].note, /nothing in this file imports Card/);
  const a = applied(root, r, 'A.vue');
  assert.match(a, /<Card><template #item="\{ row \}">/);
  assert.match(a, /import \{ OldCard, Card \} from '@acme\/kit';\nexport default \{\n {2}components: \{ OldCard, Card, Other \}/);
  assert.equal(readFileSync(join(root, 'apps/shop/C.vue'), 'utf8'), "<template><p>\r\n<Card note=\"c\" />\r\n</p></template>\r\n<script setup>\r\nimport { Card } from '@acme/kit';\r\n</script>\r\n");
});

test('React: one inside another, two retired in one import, one given as an option', async () => {
  const comp = (n) => `import type { ReactNode } from 'react';\nexport interface ${n}Props { note?: string; aside?: ReactNode; children?: ReactNode }\nexport function ${n}({ note, aside, children }: ${n}Props) { return <section title={note}>{aside}{children}</section>; }`;
  const root = await project({ ...Object.fromEntries(['OldCard', 'Card', 'OldTag', 'Tag'].map((n) => [`src/${n}.tsx`, comp(n)])),
    'src/index.ts': ['OldCard', 'Card', 'OldTag', 'Tag'].map((n) => `export { ${n} } from './${n}';`).join('\n') }, {
    'P.tsx': `import {
  OldCard,
  OldTag,
} from '@acme/kit';
export const P = ({ on }) => (
  <OldCard note="don't > stop" aside={<OldTag note="x">a</OldTag>}>
    {on ? <OldCard note="in">x</OldCard> : <OldTag>y</OldTag>}
  </OldCard>
);
` }, { equivalents: {} });
  const said = JSON.parse(readFileSync(join(root, 'contract.authored.json'), 'utf8'));
  said.components.OldTag = { status: 'deprecated', supersededBy: 'Tag' };
  writeFileSync(join(root, 'contract.authored.json'), JSON.stringify(said));
  await generateContracts(root, CFG, { force: true });
  assert.equal(applied(root, await gaps(root), 'P.tsx'), `import {
  Card,
  Tag,
} from '@acme/kit';
export const P = ({ on }) => (
  <Card note="don't > stop" aside={<Tag note="x">a</Tag>}>
    {on ? <Card note="in">x</Card> : <Tag>y</Tag>}
  </Card>
);
`);
});

test('Angular: one chosen by an attribute stays the element it was, and its file is imported beside the old one', async () => {
  const comp = (c, s) => `import { Component, Input } from '@angular/core';\n@Component({ selector: 'button[${s}]', standalone: true, template: \`<ng-content></ng-content>\` })\nexport class ${c} { @Input() note: string; }`;
  const root = await project({ 'src/old-button.component.ts': comp('OldButtonComponent', 'acmeOldButton'), 'src/button.component.ts': comp('ButtonComponent', 'acmeButton') }, {
    'a.component.ts': `import { Component } from '@angular/core';
import { OldButtonComponent } from '../../src/old-button.component';
import { Z } from './z';
@Component({ selector: 'x-a', standalone: true, imports: [
  OldButtonComponent,
  Z,
], template: '<button acmeOldButton note="a" type="button" (click)="go()">x</button>' })
export class A {}
` }, { old: 'old-button', next: 'button', equivalents: {} });
  const r = await gaps(root);
  assert.equal(r.pairs[0].uses.ready.length, 1, JSON.stringify(r.pairs[0].uses));
  const now = applied(root, r, 'a.component.ts');
  assert.match(now, /import \{ ButtonComponent \} from '\.\.\/\.\.\/src\/button\.component';/);
  assert.match(now, /imports: \[\n {2}ButtonComponent,\n {2}Z,\n\], template: '<button acmeButton note="a" type="button" \(click\)="go\(\)">x<\/button>'/);
});

test('a replacement that is being retired too gets no patch', async () => {
  const x = await oneFile('note?: string', 'note?: string', '<OldCard note="n"/>', {});
  const a = JSON.parse(readFileSync(join(x.root, 'contract.authored.json'), 'utf8'));
  a.components.Card = { status: 'deprecated' };
  writeFileSync(join(x.root, 'contract.authored.json'), JSON.stringify(a));
  const r = await gaps(x.root);
  assert.deepEqual(r.patches, []);
  assert.match(gapsLines(r).join('\n'), /Card is being retired too/);
});

test('a patch line that goes, and a file whose last line ends in none', () => {
  const root = tempDir('splices-');
  write(root, { 'a.txt': 'one\n  two\nthree' });
  spawnSync('git', ['init', '-q'], { cwd: root });
  writeFileSync(join(root, 'p'), linesDiff(new Map([['a.txt', applySplices('one\n  two\nthree', [{ at: 6, end: 9, text: '' }, { at: 10, end: 15, text: '3' }])]])));
  const g = spawnSync('git', ['apply', 'p'], { cwd: root, encoding: 'utf8' });
  assert.equal(g.status, 0, g.stderr);
  assert.equal(readFileSync(join(root, 'a.txt'), 'utf8'), 'one\n3');
});

test('the answers are part of the file a team writes, and a slip in them is said', () => {
  const shape = (equivalents) => authoredShape({ components: { OldCard: { equivalents } } }).map((f) => f.kind);
  assert.deepEqual(shape({ ...ANSWERS, options: { kind: { to: 'tone', values: { ghost: 'quiet', big: null, on: { tone: 'x' } }, leftOut: null }, dense: null, old: { drop: true, instead: 'x' }, open: '?' }, needs: { label: 'x' } }), []);
  assert.deepEqual(shape({ option: {} }), ['authored-unknown-key']);
  assert.deepEqual(shape({ options: { kind: { too: 'tone' } } }), ['authored-unknown-key']);
});

test('--replacement-gaps writes the list and the patch in the hand-back folder, and changes nothing else', async () => {
  const x = await oneFile("kind?: 'plain' | 'ghost'; dense?: boolean", "tone?: 'plain' | 'quiet'", '<OldCard kind="ghost"/>\n<OldCard dense/>', { options: ANSWERS.options });
  const page = join(x.root, 'apps/shop/src/Page.vue'), before = readFileSync(page, 'utf8');
  const run = (...a) => spawnSync(process.execPath, [join(dirname(fileURLToPath(import.meta.url)), '..', 'audit.mjs'), '--replacement-gaps', ...a], { cwd: x.root, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' }, timeout: budget(60000) });
  const r = run();
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.match(r.stdout, /OldCard → Card\n {3}2 uses: 1 can move, 1 held back, 0 for a person to look at\n {3}• the option dense: 1 use/);
  const out = join(x.root, '.design-system-engine-out/handback');
  assert.match(readFileSync(join(out, 'replacements.diff'), 'utf8'), /\+<Card tone="quiet"\/>/);
  assert.match(readFileSync(join(out, 'replacements.md'), 'utf8'), /# What each replacement cannot do yet/);
  assert.equal(readFileSync(page, 'utf8'), before);
  assert.equal(JSON.parse(run('OldCard', '--json').stdout).pairs[0].holds[0].name, 'dense');
  const none = run('Nope');
  assert.equal(none.status, 2);
  assert.match(none.stdout, /No contract has that name/);
  // Once it is no longer retired, what was handed back goes.
  await writeGaps(x.root, { pairs: [], patches: [], noReplacement: [] }, '.design-system-engine-out/handback');
  assert.ok(!existsSync(join(out, 'replacements.md')));
});
