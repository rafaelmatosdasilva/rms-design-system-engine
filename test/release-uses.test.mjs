// Which uses of a component a release really changes, use by use, in every framework (release-uses.mjs, releases.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tempDir } from './helpers.mjs';
import { outcomes, readTag, usesOfComponent, changedUses, unansweredOf, replacementsOf, changeDetail, codeBreaks, renamedBreaks, detailOf } from '../lib/release-uses.mjs';
import { useTask, projectImpacts, impactLines, upgradeView, changesOf, productImpact, lateTodos, plainChange } from '../lib/releases.mjs';
import { diffContract } from '../lib/contract-gen.mjs';

const write = (root, files) => { for (const [f, t] of Object.entries(files)) { mkdirSync(dirname(join(root, f)), { recursive: true }); writeFileSync(join(root, f), t); } };
const CHANGES = [
  { kind: 'component', name: 'button', says: 'button: prop "size" removed option(s) xl', detail: { what: 'options', prop: 'size', code: 'size', options: ['xl'] } },
  { kind: 'component', name: 'button', says: 'button: prop "tone" default changed ("calm" -> "loud")', detail: { what: 'default', prop: 'tone', code: 'tone', from: 'calm', to: 'loud' } },
  { kind: 'component', name: 'button', says: 'button: prop "iconStart" removed', detail: { what: 'prop', prop: 'iconStart', code: 'iconStart' } },
  { kind: 'component', name: 'button', says: 'button: look "quiet" with block "true" replaced as a pair', detail: { what: 'pair', together: { look: 'quiet', block: 'true' } } },
];
const project = (system, app, more = {}) => {
  const root = tempDir('release-uses-');
  write(root, {
    'package.json': JSON.stringify({ name: '@acme/kit', version: '2.0.0' }),
    'design-system-engine-releases.json': JSON.stringify({ version: 1, releases: [{ version: '2.0.0', moveBy: '2027-01-01', changes: CHANGES }] }),
    'apps/shop/package.json': JSON.stringify({ dependencies: { '@acme/kit': '1.0.0' } }),
    ...system, ...Object.fromEntries(Object.entries(app).map(([f, t]) => [`apps/shop/${f}`, t])), ...more,
  });
  return root;
};
const run = async (root) => (await projectImpacts(root, { pluginDirs: { shop: 'apps/shop' } }, { today: '2026-12-24' })).impacts[0];
const lines = (list) => list.map((u) => `${u.file}:${u.line}`);
const by = (impact, what) => { const b = impact.behind[0], of = (l) => lines(l.filter((t) => t.change.detail.what === what).flatMap((t) => t.uses)); return [of(b.touched), of(b.unsure)]; };

// The same nine uses in each framework, one a line from line 1 of the markup, so every framework is held to one answer.
const SAME = async (impact, file, first) => {
  const at = (...n) => n.map((x) => `${file}:${first + x}`);
  assert.deepEqual(by(impact, 'options'), [at(1), at(3, 4)], 'a value removed: the use that passes it; a value only known later and a spread are not told');
  assert.deepEqual(by(impact, 'default')[0], at(1, 3, 5, 6, 7), 'a changed default: the uses that leave the option out');
  assert.deepEqual(by(impact, 'default')[1], at(4), 'and one given an object is not told');
  assert.deepEqual(by(impact, 'prop'), [at(5), at(4)], 'an option removed: only the use that passes it');
  assert.deepEqual(by(impact, 'pair'), [at(6), at(4)], 'a pair: only the use that sets both, never the one that sets one of them');
};

test('Vue: only the uses a change touches, with their lines, under any name they are imported by', async () => {
  const root = project({ 'src/Button.vue': '<template><button><slot/></button></template>\n<script setup>\ndefineProps({ size: String, tone: String, iconStart: String, look: String, block: Boolean });\n</script>' }, { 'src/Cart.vue': `<script setup>
import Btn from '@acme/kit/src/Button.vue';
import Button from './Button.vue';
</script>
<template><main>
<Btn size="xl">a</Btn>
<Btn size="s" tone="calm">b</Btn>
<Btn :size="chosen">c</Btn>
<Btn v-bind="given">d</Btn>
<Btn icon-start="cart">e</Btn>
<Btn look="quiet" block>f</Btn>
<Btn look="quiet">g</Btn>
<!-- <Btn size="xl"/> -->
<Button size="xl">its own</Button>
</main></template>`, 'src/Button.vue': '<template><b><slot/></b></template>' });
  await SAME(await run(root), 'src/Cart.vue', 5);
});

test('React: only the uses a change touches, with their lines', async () => {
  const root = project({ 'src/Button.tsx': 'export function Button({ size, tone, iconStart, look, block }) { return <button>{size}</button>; }' }, { 'src/Cart.tsx': `import { Button as Btn } from '@acme/kit';
export const Cart = ({ chosen, given }) => (<main>
<Btn size="xl" onClick={() => go()}>a</Btn>
<Btn size={'s'} tone={chosen ? 'calm' : 'loud'}>b</Btn>
<Btn size={chosen}>c</Btn>
<Btn {...given}>d</Btn>
<Btn iconStart={<b/>}>e</Btn>
<Btn look="quiet" block>f</Btn>
<Btn look="quiet">g</Btn>
{/* <Btn size="xl"/> */}
</main>);` });
  await SAME(await run(root), 'src/Cart.tsx', 2);
});

test('Lit: only the uses a change touches, with their lines, its template values read as they are written', async () => {
  const root = project({ 'src/button.ts': "import { LitElement, html } from 'lit';\n@customElement('acme-button')\nexport class Button extends LitElement { @property() size; @property() tone; render() { return html`<button><slot></slot></button>`; } }" }, { 'src/cart.ts': `import { LitElement, html } from 'lit';
@customElement('shop-cart') class Cart extends LitElement { render() { return html\`<main>
<acme-button size="xl" @click=\${() => this.go(1 > 0)}>a</acme-button>
<acme-button size=\${'s'} tone="calm">b</acme-button>
<acme-button .size=\${this.chosen}>c</acme-button>
<acme-button \${spread(this.given)}>d</acme-button>
<acme-button icon-start="cart">e</acme-button>
<acme-button look="quiet" ?block=\${true}>f</acme-button>
<acme-button look="quiet">g</acme-button>
</main>\`; } }` });
  await SAME(await run(root), 'src/cart.ts', 2);
});

test('plain custom elements: in a page and in what a script writes', async () => {
  const root = project({ 'src/button.js': "class Button extends HTMLElement { connectedCallback() { this.innerHTML = `<button></button>`; } }\ncustomElements.define('acme-button', Button);" }, {
    'index.html': '<acme-button size="xl" tone="calm"></acme-button>\n<acme-button tone="calm"></acme-button>',
    'src/list.js': "class List extends HTMLElement { connectedCallback() { this.innerHTML = `\n<acme-button tone=\"calm\" size=\"${this.size}\"></acme-button>\n<acme-button tone=\"calm\" size=\"xl\"></acme-button>`; } }\ncustomElements.define('shop-list', List);\nconst made = document.createElement('acme-button');",
  });
  const i = await run(root);
  assert.deepEqual(by(i, 'options'), [['index.html:1', 'src/list.js:3'], ['src/list.js:2', 'src/list.js:5']], 'one made in code is not told');
  assert.deepEqual(by(i, 'default'), [[], ['src/list.js:5']]);
});

test('Angular: only the uses a change touches, by the selector its own file declares', async () => {
  const root = project({ 'src/button.component.ts': "import { Component, Input } from '@angular/core';\n@Component({ selector: 'button[acme-button]', standalone: true, template: '<ng-content/>' })\nexport class ButtonComponent { @Input() size; @Input() tone; @Input() iconStart; @Input() look; @Input() block; }" }, {
    'src/cart.component.ts': "import { Component } from '@angular/core';\nimport { ButtonComponent } from '@acme/kit';\n@Component({ selector: 'shop-cart', standalone: true, imports: [ButtonComponent], templateUrl: './cart.component.html' })\nexport class CartComponent {}",
    'src/cart.component.html': `<main>
<button acme-button size="xl">a</button><button size="xl">not it</button>
<button acme-button [size]="'s'" tone="calm">b</button>
<button acme-button [size]="chosen">c</button>
<button acme-button size="s" iconStart="cart">e</button>
<button acme-button look="quiet" [block]="true">f</button>
<button acme-button look="quiet">g</button>
</main>`,
  });
  const i = await run(root), at = (...n) => n.map((x) => `src/cart.component.html:${x}`);
  assert.deepEqual(by(i, 'options'), [at(2), at(4)]);
  assert.deepEqual(by(i, 'default'), [at(2, 4, 5, 6, 7), []]);
  assert.deepEqual(by(i, 'prop'), [at(5), []]);
  assert.deepEqual(by(i, 'pair'), [at(6), []]);
});

test('a release that touches nothing says so, and never when something was not read', async () => {
  const system = { 'src/Button.vue': '<template><button/></template>' };
  const root = project(system, { 'src/Cart.vue': '<script setup>\nimport Button from "@acme/kit/src/Button.vue";\n</script>\n<template><Button size="s" tone="calm"/></template>' });
  const i = await run(root);
  assert.deepEqual(impactLines([i]), ['shop: on 1.0.0, 1 release behind (latest 2.0.0). They change nothing here: move to 2.0.0 as it is.']);
  const gone = productImpact({ name: 'kiosk', dir: null, uses: '1.0.0' }, [{ version: '2.0.0', changes: CHANGES }]);
  assert.match(impactLines([gone])[0], /its code is not on this computer, so it could not tell\.$/);
  assert.doesNotMatch(impactLines([gone])[0], /change nothing/);
  assert.match(upgradeView(gone).unread, /not on this computer/);
});

test('a component handed on in code, drawn by its class, or not followed is said as one it could not tell', () => {
  const files = [
    { file: 'a.tsx', text: "import { Button } from '@acme/kit';\nexport const A = ({ on }) => {\n  const Tag = on ? Button : 'a';\n  return <Tag size=\"xl\" />;\n};" },
    { file: 'b.vue', text: '<template><div class="btn btn--s">x</div><div class="btn btn--xl">y</div></template>' },
    { file: 'c.vue', text: "<script setup>\nimport { Button } from '@acme/kit';\n</script>\n<template><component :is=\"pick\"/></template>" },
    { file: 'e.vue', text: '<template lang="pug">\nmain\n  Button(size="xl")\n</template>' },
    { file: 'f.vue', text: '<script lang="tsx">\nexport default { render: () => <Button size="xl" /> };\n</script>' },
    { file: 'g.html', text: '<x-button size="m"></x-button><button-x :size="s"></button-x>' },
    { file: 'd.vue', text: "<script>\nimport { Button } from '@acme/kit';\nexport default { components: { Button } };\n</script>\n<template><p/></template>" },
  ];
  const r = changedUses(CHANGES[0], usesOfComponent('button', files, { cls: '.btn' }));
  assert.deepEqual(lines(r.touched), ['b.vue:1', 'f.vue:2'], 'the class that names the value that went, and a tag drawn in JSX');
  assert.deepEqual(r.unsure.map((u) => [u.file, u.line]), [['a.tsx', 3], ['b.vue', 1], ['c.vue', 4], ['e.vue', 3]], 'one only registered is no use');
  assert.match(r.unsure[0].why, /handed on in code/);
});

test('a Vue wrapper that hands on what it is given: the option set from outside is not missed', () => {
  const files = [
    { file: 'src/AppButton.vue', text: '<template><Button tone="calm"><slot/></Button></template>' },
    { file: 'src/Page.vue', text: '<template><main><app-button size="xl"/></main></template>' },
  ];
  const r = changedUses(CHANGES[0], usesOfComponent('button', files));
  assert.deepEqual(r.touched, []);
  assert.match(r.unsure[0].why, /AppButton hands on what it is given, and src\/Page\.vue:1 sets size/);
  files[0] = { ...files[0], text: `${files[0].text}\n<script>export default { inheritAttrs: false }</script>` };
  assert.deepEqual(changedUses(CHANGES[0], usesOfComponent('button', files)).unsure, []);
});

test('the values an expression can come to, and an option written before or after a spread', () => {
  assert.deepEqual(outcomes("a ? 'x' : b ? 'y' : undefined"), { values: ['x', 'y'], open: false, unset: true });
  assert.deepEqual(outcomes("size ?? 'm'"), { values: ['m'], open: true, unset: false });
  assert.deepEqual(outcomes("on && 'xl'"), { values: ['xl'], open: true, unset: true });
  assert.deepEqual(outcomes("(('m'))"), { values: ['m'], open: false, unset: false });
  assert.equal(outcomes('`m-${x}`').open, true);
  assert.equal(outcomes('a?.b').open, true);
  assert.deepEqual(outcomes("a?.b ? 'x' : 'y'").values, ['x', 'y']);
  assert.equal(outcomes("(a) ? 'x' : (b)").open, true);
  const use = (raw) => [{ file: 'a.tsx', line: 1, ...readTag(raw, 'jsx') }];
  assert.equal(changedUses(CHANGES[1], use('<Button {...p} tone="calm">')).unsure.length, 0, 'written after the spread, it wins');
  assert.equal(changedUses(CHANGES[1], use('<Button tone="calm" {...p}>')).unsure.length, 1, 'written before it, the spread may win');
  assert.equal(changedUses(CHANGES[1], use('<Button tone={undefined}>')).touched.length, 1, 'given nothing is left out');
});

test('the combinations in use the migration has no answer for are named, with where', () => {
  const gone = ['look', 'weight'].map((p) => ({ kind: 'component', name: 'button', says: `button: prop "${p}" removed`, detail: { what: 'prop', prop: p, code: p } }));
  const uses = usesOfComponent('button', [{ file: 'a.vue', text: '<template><div>\n<Button look="quiet" weight="thin"/>\n<Button look="quiet" weight="bold"/>\n<Button look="quiet" weight="bold"/>\n<Button/>\n</div></template>' }]);
  const answers = replacementsOf({ replacements: [{ from: { look: 'quiet', weight: 'thin' }, to: { tone: 'soft' } }] });
  const left = unansweredOf(gone, uses, answers);
  assert.deepEqual(left.map((u) => [u.given, u.places.map((p) => p.line)]), [[{ look: 'quiet', weight: 'bold' }, [3, 4]]]);
  assert.deepEqual(unansweredOf(gone, uses, [...answers, { from: { look: '*', weight: 'bold' }, to: {} }]), []);
  gone[0].detail.becomes = { from: { look: '*' }, to: { style: '*' } }; gone[1].detail.becomes = { from: { weight: '*' }, to: { strength: '*' } };
  assert.deepEqual(unansweredOf(gone, uses, []), [], 'a rename is its own answer');
});

test('a contract change is kept in the code\'s own words, and a break only the code shows is one too', () => {
  const prop = (name, o) => ({ name, default: o.fd, options: o.fo, bindings: { figma: {}, code: { prop: o.code, options: o.co, default: o.cd, ...(o.map ? { valueMap: o.map } : {}) } } });
  const a = { version: '1.0.0', props: [prop('Kind', { code: 'variant', fd: 'Large', fo: ['Large', 'Tiny'], co: ['lg', 'xs'], cd: 'lg', map: { Large: 'lg', Tiny: 'xs' } }), prop('Old', { code: 'old' })], codeOnly: [{ name: 'href' }, { name: 'dense', default: false }] };
  const b = { version: '2.0.0', props: [prop('Kind', { code: 'variant', fd: 'Large', fo: ['Large'], co: ['lg'], cd: 'lg' })], codeOnly: [{ name: 'dense', default: true }] };
  const d = diffContract(a, b, 'chip').map((c) => changeDetail(c.detail, a, b));
  assert.deepEqual(d, [{ what: 'options', prop: 'Kind', options: ['xs'], code: 'variant' }, { what: 'prop', prop: 'Old', code: 'old' }]);
  assert.deepEqual(codeBreaks(a, b, 'chip').map((c) => c.msg), ['chip: code prop "href" removed', 'chip: code prop "dense" default changed (false -> true)']);
  assert.deepEqual(codeBreaks(a, { props: b.props.map((p) => ({ ...p, bindings: { figma: {} } })) }, 'chip'), [], 'a run that did not read the code removes nothing');
  assert.equal(changeDetail({ what: 'prop', prop: 'Old' }, a, a).codeKept, true, 'gone in Figma, still in the code: no use changes');
  const c = codeBreaks(a, { ...a, replacements: [{ from: { Kind: 'Tiny', dense: 'true' }, to: {} }] }, 'chip');
  assert.deepEqual(c.map((x) => x.detail), [{ what: 'pair', together: { variant: 'xs', dense: 'true' } }]);
  const [r] = renamedBreaks([{ detail: d[1] }], [{ kind: 'prop', from: 'Old', to: 'New', code: { from: 'old', to: 'fresh' } }]);
  assert.deepEqual(r.detail.becomes, { from: { old: '*' }, to: { fresh: '*' } });
  assert.equal(plainChange({ name: 'chip', detail: r.detail }), 'old is now called fresh');
});

test('a release recorded before the detail was kept is read from its sentence, and a name the code may not use is not told', () => {
  assert.deepEqual(detailOf({ says: 'chip: prop "Size" default changed ("M" -> null)' }), { what: 'default', prop: 'Size', from: 'M', to: null });
  const uses = usesOfComponent('chip', [{ file: 'a.vue', text: '<template><Chip variant="x"/></template>' }]);
  const r = changedUses({ kind: 'component', name: 'chip', says: 'chip: prop "Kind" removed' }, uses);
  assert.match(r.unsure[0].why, /does not say what Kind is called in the code/);
  assert.equal(changesOf([{ level: 'breaking', msg: 'chip: x', component: 'chip', detail: { what: 'prop' } }])[0].detail.what, 'prop');
});

test('a late product\'s task counts the uses to change and the ones not told', () => {
  const files = [{ file: 'a.vue', text: '<template><div>\n<Button size="xl" tone="calm"/>\n<Button :size="s" tone="calm"/></div></template>' }];
  const i = productImpact({ name: 'shop', uses: '1.0.0' }, [{ version: '2.0.0', moveBy: '2026-01-01', changes: CHANGES.slice(0, 1) }], { files, today: '2026-12-24' });
  assert.match(lateTodos([i], [])[0].say, /1 breaking change since touches 1 use in 1 of its files: .* It could not tell for 1 use\.$/);
  const v = upgradeView(i);
  assert.deepEqual([v.touched, v.unsure, v.releases[0].change[0].places, v.releases[0].check[0].places], [1, 1, [['a.vue', [2]]], [['a.vue', [3]]]]);
  assert.equal(v.releases[0].change[0].do, 'Replace `size="xl"` on `button`');
  assert.equal(v.releases[0].check[0].do, 'Check that `size` is not xl on `button`');
});

test('each place is told once what to write there: the team\'s answer, a rename, or that nothing says yet', () => {
  const gone = (prop, more = {}) => ({ kind: 'component', name: 'button', says: `button: prop "${prop}" removed`, detail: { what: 'prop', prop, code: prop, ...more } });
  const changes = [gone('look'), gone('weight'), gone('old', { becomes: { from: { old: '*' }, to: { fresh: '*' } } }), CHANGES.find((c) => c.detail?.what === 'default')];
  const text = '<template><div>\n<Button look="quiet" weight="thin" tone="calm"/>\n<Button look="quiet" tone="calm"/>\n<Button look="quiet" tone="calm"/>\n<Button old="1" tone="calm"/>\n<Button/>\n</div></template>';
  const answersOf = () => replacementsOf({ replacements: [{ from: { look: 'quiet', weight: 'thin' }, to: { tone: 'soft' }, why: 'one tone says both' }] });
  const [r] = upgradeView(productImpact({ name: 'shop', uses: '1.0.0' }, [{ version: '2.0.0', changes }], { files: [{ file: 'a.vue', text }], answersOf })).releases;
  assert.deepEqual(r.change.map((x) => [x.do, x.places]), [
    ['Write `tone="soft"` instead of `look="quiet" weight="thin"` on `button`', [['a.vue', [2]]]],
    ['Replace `look="quiet"` on `button`', [['a.vue', [3, 4]]]],
    ['Write `fresh` instead of `old` on `button`', [['a.vue', [5]]]],
    ['Write `tone="calm"` on `button` to keep it as it is', [['a.vue', [6]]]],
  ]);
  assert.match(r.change[0].why, /One tone says both\./);
  assert.match(r.change[1].why, /No replacement is decided yet\./);
  assert.equal(useTask({ kind: 'component', name: 'button', says: 'button: state "Hover" removed', detail: { what: 'state', state: 'Hover' } }, {}).do, 'Check how `button` looks now');
});

test('a product with files the usage counts could not read is never said to need no change', async () => {
  const root = project({ 'src/Button.vue': '<template><button/></template>' }, { 'src/Cart.vue': '<script setup>\nimport Panel from "@/nowhere/Panel.vue";\n</script>\n<template><Panel/></template>' });
  const i = await run(root), said = impactLines([i])[0];
  assert.match(said, /1 file was not read \(.*src\/Cart\.vue\), so it could not tell\.$/);
  assert.match(upgradeView(i).unread, /1 file was not read/);
});
