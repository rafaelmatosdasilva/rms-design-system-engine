// A component outside the system that matches one of its own and that nothing records (unrecorded.mjs): found in every
// framework, with its age from git and its copies counted, and never said of one the team recorded, of a wrapper, of a
// new one or of a component that only shares a name.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync, readFileSync, rmSync, renameSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { projectUnrecorded, unrecordedLines, keepable, sameBuild, shapeOf, linesOf, recordOf, groupCopies, addedAt, ageSaid } from '../lib/unrecorded.mjs';
import { ownComponents, parallelComponents } from '../lib/product-departures.mjs';
import { recordKept } from '../lib/kept.mjs';
import { tempDir } from './helpers.mjs';

const AUDIT = join(dirname(fileURLToPath(import.meta.url)), '..', 'audit.mjs');
const TODAY = '2026-12-01';
const put = (dir, files) => { for (const [f, t] of Object.entries(files)) { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), typeof t === 'string' ? t : JSON.stringify(t, null, 2)); } };
const git = (dir, args, at = '2026-01-01T00:00:00Z') => { const r = spawnSync('git', ['-c', 'user.email=ci@example.com', '-c', 'user.name=CI', '-c', 'commit.gpgsign=false', ...args], { cwd: dir, encoding: 'utf8', env: { ...process.env, GIT_AUTHOR_DATE: at, GIT_COMMITTER_DATE: at } }); assert.equal(r.status, 0, r.stderr); return r.stdout; };
const commit = (dir, at, msg = 'work') => { git(dir, ['add', '-A'], at); git(dir, ['commit', '-q', '-m', msg], at); };

// The same card and the same date picker written in each framework, for a system (acme) and for a product (shop).
const KIT = {
  vue: { ext: 'vue', card: (n) => `<script setup>\ndefineProps({ tone: String, heading: String, raised: Boolean });\n</script>\n<template><div class="${n}-box"><slot/></div></template>\n` },
  react: { ext: 'tsx', card: (n, N) => `type Props = { tone?: 'plain' | 'loud'; heading?: string; raised?: boolean };\nexport function ${N}({ tone = 'plain', heading, raised }: Props) {\n  return <div className="${n}-box">{heading}</div>;\n}\n` },
  angular: { ext: 'component.ts', card: (n, N) => `import { Component, Input } from '@angular/core';\n@Component({ selector: '${n}', templateUrl: './${n}.html' })\nexport class ${N}Component {\n  @Input() tone = 'plain';\n  @Input() heading = '';\n  @Input() raised = false;\n}\n` },
  lit: { ext: 'ts', card: (n, N) => `import { LitElement, html } from 'lit';\nimport { customElement, property } from 'lit/decorators.js';\n@customElement('${n}')\nexport class ${N} extends LitElement {\n  @property() tone = 'plain';\n  @property() heading = '';\n  @property({ type: Boolean }) raised = false;\n  render() { return html\`<div><slot></slot></div>\`; }\n}\n` },
  'custom element': { ext: 'js', card: (n, N) => `export class ${N} extends HTMLElement {\n  static observedAttributes = ['tone', 'heading', 'raised'];\n  connectedCallback() { this.innerHTML = \`<div class="${n}-box"></div>\`; }\n}\ncustomElements.define('${n}', ${N});\n` },
};
const fileName = (fw, pascal, kebab) => ({ vue: `${pascal}.vue`, react: `${pascal}.tsx`, angular: `${kebab}.component.ts`, lit: `${kebab}.ts`, 'custom element': `${kebab}.js` })[fw];

// A system with four releases and a product beside it in its own repository, whose files were added before them.
function project(fw, product, { at = '2026-01-10T00:00:00Z', system = {}, config = {} } = {}) {
  const base = tempDir('unrecorded-'), sys = join(base, 'acme'), shop = join(base, 'shop');
  const k = KIT[fw];
  put(sys, { 'package.json': { name: '@acme/kit', version: '1.4.0' }, 'ds-config.json': { products: { shop: { dir: '../shop' } }, ...config },
    'design-system-engine-releases.json': { releases: [['1.1.0', '02'], ['1.2.0', '04'], ['1.3.0', '06'], ['1.4.0', '08']].map(([version, m]) => ({ version, at: `2026-${m}-01T00:00:00Z`, changes: [] })) },
    [`src/components/${fileName(fw, 'Card', 'acme-card')}`]: k.card('acme-card', fw === 'vue' || fw === 'react' ? 'Card' : 'AcmeCard'), ...system });
  put(shop, { 'package.json': { name: 'shop' }, ...product });
  git(shop, ['init', '-q']); commit(shop, at);
  return { sys, shop, cfg: JSON.parse(readFileSync(join(sys, 'ds-config.json'), 'utf8')) };
}
const read = (p) => projectUnrecorded(p.sys, p.cfg, { today: TODAY });
const nameOf = (r) => r.rows.map((x) => x.component);

for (const [fw, k] of Object.entries(KIT)) {
  const inShop = (name = 'shop-card', N = 'ShopCard') => ({ [`src/${fileName(fw, N, name)}`]: k.card(name, N) });
  test(`${fw}: a product's own card nothing records is listed, with its age and its copies counted`, async () => {
    const p = project(fw, inShop());
    const r = await read(p);
    assert.equal(r.rows.length, 1, JSON.stringify(r));
    const [row] = r.rows;
    assert.match(row.component, /card/i);
    assert.equal(row.copies.length, 1, 'one component, however many names its file gives it');
    assert.deepEqual([row.since, row.releases, row.products], ['2026-01-10', 4, ['shop']]);
    assert.match(row.copies[0].file, /^\.\.\/shop\/src\//);
    assert.match(row.copies[0].why.join(' '), /tone/, 'it says what the two share');
  });
  test(`${fw}: one kept on purpose, or one a decision names, is never listed`, async () => {
    const p = project(fw, inShop());
    recordKept(p.sys, keepable(await read(p)), { reason: 'The checkout needs its own card until the payment provider supports slots', by: 'QA' });
    const kept = await read(p);
    assert.deepEqual([kept.rows.length, kept.recorded.map((x) => x.by)], [0, ['kept']]);
    const q = project(fw, inShop(), { system: { 'DECISIONS.md': '# Decisions\n\n## Shop keeps its own card\n\nWhy: its checkout is certified as it is.\n' } });
    const decided = await read(q);
    assert.deepEqual([decided.rows.length, decided.recorded.map((x) => x.by)], [0, ['decision']]);
  });
  test(`${fw}: a card that only shares the name is not listed`, async () => {
    const other = k.card('shop-card', 'ShopCard').replace(/tone/g, 'number').replace(/heading/g, 'expiry').replace(/raised/g, 'holder').replaceAll('plain', 'visa');
    const r = await read(project(fw, { [`src/${fileName(fw, 'ShopCard', 'shop-card')}`]: other }));
    assert.deepEqual([r.rows.length, r.nameOnly], [0, 1], JSON.stringify(r.rows));
  });
}

test('one that draws the system\'s own component is a wrapper, and never listed', async () => {
  const p = project('react', { 'package.json': { name: 'shop', dependencies: { '@acme/kit': '^1.0.0' } }, 'src/ShopCard.tsx': "import { Card } from '@acme/kit';\ntype Props = { tone?: string; heading?: string; raised?: boolean };\nexport function ShopCard({ tone, heading, raised }: Props) { return <Card tone={tone} heading={heading} raised={raised} />; }\n" });
  assert.deepEqual((await read(p)).rows, []);
});

test('one that draws a component by the system\'s name whose import leads nowhere is not said to be a copy', async () => {
  const p = project('react', { 'package.json': { name: 'shop' }, 'src/ShopCard.tsx': "import { Card } from '@ui/card';\ntype Props = { tone?: string; heading?: string; raised?: boolean };\nexport function ShopCard({ tone, heading, raised }: Props) { return <Card tone={tone} heading={heading} raised={raised} />; }\n" });
  assert.deepEqual((await read(p)).rows, []);
});

test('a test or a story of a product is never a copy, whatever folder it sits in', async () => {
  const k = KIT.react, own = k.card('shop-card', 'ShopCard');
  assert.deepEqual((await read(project('react', { 'src/ShopCard.test.tsx': own, 'src/ShopCard.stories.tsx': own, 'tests/ShopCard.tsx': own, 'src/__mocks__/ShopCard.tsx': own }))).rows, []);
});

test('a file copied under another name is found by its lines, and one with the system\'s own class too', async () => {
  const body = (n) => `<script setup>\ndefineProps({ tone: String, heading: String, raised: Boolean });\nconst shown = ref(true);\nconst close = () => { shown.value = false; };\nwatch(shown, (v) => emit('shown', v));\nonMounted(() => root.value.focus());\n</script>\n<template>\n  <div class="${n}" v-if="shown" ref="root">\n    <h2 class="${n}__title">{{ heading }}</h2>\n    <button @click="close">Close</button>\n    <slot name="footer" />\n  </div>\n</template>\n`;
  const p = project('vue', { 'src/PromoBox.vue': body('promo-box'), 'src/Card.vue': body('card') }, { system: { 'src/components/Card.vue': body('card') } });
  const r = await read(p);
  assert.deepEqual(r.rows[0]?.copies.map((c) => c.name).sort(), ['Card', 'PromoBox']);
  assert.match(r.rows[0].copies.find((c) => c.name === 'PromoBox').why[0], /of its lines/);
});

test('a new copy waits, and is counted once an old one is listed', async () => {
  const p = project('vue', { 'src/ShopCard.vue': KIT.vue.card('shop-card') }, { at: '2026-07-01T00:00:00Z' });
  const young = await read(p);
  assert.deepEqual([young.rows.length, young.recent], [0, 1], 'one release since: too new to say');
  const q = project('vue', { 'src/ShopCard.vue': KIT.vue.card('shop-card') });
  put(q.shop, { 'src/checkout/Card.vue': KIT.vue.card('checkout-card') });
  const r = await read(q);
  assert.equal(r.rows[0].copies.length, 2);
  assert.equal(r.rows[0].copies[1].fresh, true, 'written and not committed yet');
  assert.equal(r.rows[0].since, '2026-01-10', 'the oldest one says the age');
});

test('a copy of a copy has its own age, never the age of the one it was copied from', async () => {
  const p = project('vue', { 'src/ShopCard.vue': KIT.vue.card('shop-card') });
  put(p.shop, { 'src/promo/Card.vue': KIT.vue.card('shop-card') });
  commit(p.shop, '2026-11-20T00:00:00Z', 'one more');
  assert.deepEqual((await read(p)).rows[0].copies.map((c) => [c.name, c.since]), [['ShopCard', '2026-01-10'], ['Card', '2026-11-20']]);
});

test('a name of the system\'s whose only code is a product\'s file is never a copy of itself', async () => {
  const tile = '<script setup>\ndefineProps({ item: Object, readOnly: Boolean, isLast: Boolean });\n</script>\n<template><li class="step"><h4 class="step-title">{{ item.title }}</h4><p class="step-text">{{ item.text }}</p><button v-if="!readOnly" class="step-go">Go</button></li></template>\n';
  const p = project('vue', { 'src/Step.vue': tile }, { system: { 'src/figma-structure.snapshot.json': { components: { Tile: {}, Card: {} } } }, config: { componentFiles: { Tile: '../shop/src/Step.vue' } } });
  assert.deepEqual((await read(p)).rows, []);
});

test('a row listed for a copy of unknown age never gives the age of a younger copy beside it', () => {
  const copy = (o) => ({ like: 'Card', product: 'shop', line: 1, name: 'Card', why: ['x'], ...o });
  const { rows } = groupCopies([copy({ file: 'a.vue', at: '2026-12-01' }), copy({ file: 'b.vue', unknown: 'no git history' })], { versions: ['2026-01-01', '2026-02-01', '2026-03-01'].map((at) => ({ at })), today: '2026-12-24' });
  assert.deepEqual([rows[0].days, rows[0].since, rows[0].copies.length], [null, null, 2]);
  assert.match(unrecordedLines({ rows }).join('\n'), /Card: 2 copies in 1 product, age not known/);
});

test('a renamed file keeps its age, and with no history the age is said to be not known', async () => {
  const p = project('vue', { 'src/OldCard.vue': KIT.vue.card('shop-card') });
  renameSync(join(p.shop, 'src/OldCard.vue'), join(p.shop, 'src/ShopCard.vue'));
  commit(p.shop, '2026-11-01T00:00:00Z', 'renamed');
  assert.equal((await read(p)).rows[0].since, '2026-01-10');

  const q = project('vue', { 'src/ShopCard.vue': KIT.vue.card('shop-card') });
  renameSync(join(q.shop, '.git'), join(q.shop, '..', 'set-aside-git'));
  const r = await read(q);
  assert.deepEqual([r.rows[0].since, r.rows[0].days, r.rows[0].copies[0].unknown], [null, null, 'no git history']);
  assert.match(unrecordedLines(r).join('\n'), /age not known/);
});

test('a shallow copy of a product cannot say when a file was added, so it does not', () => {
  const d = tempDir('unrecorded-shallow-'), from = join(d, 'from'), to = join(d, 'to');
  put(from, { 'a.vue': 'one' }); git(from, ['init', '-q']); commit(from, '2026-01-01T00:00:00Z'); put(from, { 'b.vue': 'two' }); commit(from, '2026-05-01T00:00:00Z');
  git(d, ['clone', '-q', '--depth', '1', `file://${from}`, to]);
  assert.deepEqual(addedAt(to, 'a.vue'), { why: 'only the latest history was fetched' });
  assert.deepEqual(addedAt(from, 'a.vue'), { at: '2026-01-01' });
});

test('a system with no dated releases is counted in days', () => {
  const copy = (at) => ({ product: 'shop', file: 'a.vue', line: 1, name: 'ShopCard', like: 'card', why: ['x'], at });
  assert.equal(groupCopies([copy('2026-10-20')], { today: TODAY }).rows.length, 0);
  const [row] = groupCopies([copy('2026-06-01')], { today: TODAY }).rows;
  assert.deepEqual([row.days, row.releases], [183, null]);
  assert.deepEqual([ageSaid(1), ageSaid(59), ageSaid(183), ageSaid(800)], ['1 day', '59 days', '6 months', '2 years']);
});

test('what records a copy: its file, its own name, the product beside the component, or a request for it', () => {
  const copy = { product: 'shop', file: '../shop/src/ShopCard.vue', name: 'ShopCard', names: ['ShopCard'], like: 'card' };
  const by = (d) => recordOf(copy, { decisions: [{ kind: 'written', ruledOut: [], ...d }] })?.by ?? null;
  assert.equal(by({ what: 'ShopCard stays as it is' }), 'decision');
  assert.equal(by({ component: 'card', what: 'the shop has one of its own' }), 'decision');
  assert.equal(by({ component: 'card', what: 'a product may have its own version' }), 'decision');
  assert.equal(by({ component: 'card', what: 'Keeps its own padding' }), null, 'a decision about the system\'s card says nothing of the copy');
  assert.equal(by({ component: 'badge', what: 'the shop keeps its badge' }), null);
  assert.equal(by({ what: 'ShopCard stays as it is', replaced: true }), null, 'one replaced since records nothing');
  assert.equal(by({ kind: 'proposed', what: 'ShopCard stays as it is' }), null, 'nor does what nobody answered');
  assert.equal(recordOf(copy, { requests: [{ need: 'a card with a footer', kind: 'component' }] })?.by, 'request');
  assert.equal(recordOf(copy, { requests: [{ need: 'a date picker', kind: 'component' }] }), null);
  assert.equal(recordOf({ ...copy, file: '../shop/src/Modal.vue', name: 'Modal', names: ['Modal'], like: 'dialog' }, { decisions: [{ kind: 'written', what: 'Every modal traps the focus', ruledOut: [] }] }), null, 'a word everybody uses is no name of the copy');
});

test('two components of one name are the same only when they are built alike', () => {
  const b = (props, element) => ({ props, element });
  assert.deepEqual(sameBuild(b(['title'], 'div'), b(['title', 'tone', 'raised'], 'div')), [], 'one common prop on a div says nothing');
  assert.equal(sameBuild(b(['tone'], 'button'), b(['tone', 'size'], 'button')).length, 2);
  assert.equal(sameBuild(b([], 'hr'), b([], 'hr')).length, 1);
  assert.deepEqual(sameBuild(b(['a', 'b'], 'button'), b(['c', 'd'], 'button')), []);
  assert.equal(shapeOf('X.tsx', 'const all: Array<string> = [];\nexport const X = () => <nav role="tablist"/>;').element, 'tablist');
  assert.deepEqual([...linesOf('<div class="shop-card__title">', ['ShopCard'])], [...linesOf('<div class="acme-card__title">', ['AcmeCard'])]);
});

test('a component written as a class is one component, matched by its class and by its whole tag', () => {
  const names = (f, t) => ownComponents(f, t).map((c) => [c.name, c.names]);
  assert.deepEqual(names('a.component.ts', KIT.angular.card('shop-card', 'ShopCard')), [['shop-card', ['ShopCard', 'card']]]);
  assert.deepEqual(names('a.js', KIT['custom element'].card('shop-card', 'ShopCard')), [['shop-card', ['ShopCard', 'card']]]);
  const like = (tag, N) => parallelComponents([{ file: 'a.js', text: KIT['custom element'].card(tag, N) }], ['card', 'date-picker'], { product: 'shop' }).map((x) => x.like);
  assert.deepEqual(like('shop-date-picker', 'ShopDatePicker'), ['date-picker']);
  assert.deepEqual(like('shop-id-card', 'ShopIdCard'), [], 'an id card is not a card');
});

test('the lines say what to do, the age and the count, and never who wrote it', async () => {
  const p = project('vue', { 'src/ShopCard.vue': KIT.vue.card('shop-card') });
  const said = unrecordedLines(await read(p)).join('\n');
  assert.match(said, /record it or to remove it/);
  assert.match(said, /Card: 1 copy in 1 product, 10 months old, 4 releases since/);
  assert.match(said, /--keep --component Card --match "\.\.\/shop\/src\/ShopCard\.vue"/);
  assert.doesNotMatch(said, /CI|example\.com/);
  assert.deepEqual(unrecordedLines({ rows: [] }), []);
  assert.deepEqual((await projectUnrecorded(p.sys, { ...p.cfg, unrecorded: false })).rows, []);
});

test('keeping one copy leaves the other copies of the component listed, also from the decision page it wrote', async () => {
  const p = project('vue', { 'src/ShopCard.vue': KIT.vue.card('shop-card'), 'src/promo/Card.vue': KIT.vue.card('shop-card') });
  const r = spawnSync(process.execPath, [AUDIT, '--keep', '--component', 'Card', '--match', '../shop/src/ShopCard.vue', '--reason', 'The checkout keeps its own card until the payment provider takes slots', '--by', 'QA'], { cwd: p.sys, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const files = async () => (await read(p)).rows.flatMap((x) => x.copies.map((c) => c.file));
  assert.deepEqual(await files(), ['../shop/src/promo/Card.vue']);
  rmSync(join(p.sys, 'design-system-engine-kept.json'));
  assert.deepEqual(await files(), ['../shop/src/promo/Card.vue'], 'the page alone records the same copy');
});

test('the audit says the copies apart from its findings, and a kept one leaves the next run', () => {
  const p = project('vue', { 'src/ShopCard.vue': KIT.vue.card('shop-card') });
  const run = (...args) => { const r = spawnSync(process.execPath, [AUDIT, ...args], { cwd: p.sys, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } }); return { status: r.status, out: r.stdout + r.stderr }; };
  const wrote = () => JSON.parse(readFileSync(join(p.sys, '.design-system-engine-out', 'unrecorded.json'), 'utf8')).rows.length;
  const plain = run('--no-bake');
  assert.match(plain.out, /🗂 +Not recorded, and not a finding: 1 system component has a copy outside the system/);
  assert.match(plain.out, /ShopCard\.vue:1/);
  assert.equal(wrote(), 1);
  const last = readFileSync(join(p.sys, '.design-system-engine-out', 'last-findings.json'), 'utf8');
  assert.doesNotMatch(last, /ShopCard|Not recorded/, 'never among the findings');
  const kept = run('--keep', '--component', 'Card', '--match', '../shop/src/ShopCard.vue', '--reason', 'The checkout keeps its own card until the payment provider takes slots', '--by', 'QA');
  assert.equal(kept.status, 0, kept.out);
  const after = run('--no-bake');
  assert.doesNotMatch(after.out, /Not recorded, and not a finding/);
  assert.doesNotMatch(after.out, /no longer found/, 'what is kept is still there');
  assert.equal(after.status, plain.status, 'it never decides how a run ends');
  assert.equal(wrote(), 0);
});
