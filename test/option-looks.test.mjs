// What each option of a component's prop changes in the code (option-looks.mjs): an option that draws as another of
// its prop, changes nothing where the option it starts on changes nothing, or was left with no styles where its siblings
// have theirs, in Vue, React, Angular, Lit and a plain Web Component alike, an option plain on purpose left alone, and a
// prop the code may use for something its styles do not show left out.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tempDir } from './helpers.mjs';
import { optionLooks, optionWords } from '../lib/option-looks.mjs';
import { codeGrammarOf, codeGrammarFor } from '../lib/code-grammar.mjs';

const SIZE = { size: { options: ['s', 'm', 'l', 'xl'], default: 'm' } };
const css = (extra = '') => [{ file: 'chip.css', text: `.chip { padding: var(--space-2); }
.chip--s { padding: var(--space-1); }
.chip--l { padding: var(--space-3); }
.chip--xl { padding: var(--space-3); }
${extra}` }];
const said = (text, styles = css(), props = SIZE, root = 'chip') => optionWords(optionLooks({ text, styles, props, root }));

test('Vue: a built class, an option alike another and one alike the option it starts on', () => {
  const vue = '<template><span :class="[\'chip\', `chip--${size}`]"><slot /></span></template>';
  assert.equal(said(vue), 'size xl draws like l');
  // m (the default) and s both set nothing: s changes nothing, as m.
  assert.equal(said(vue, [{ file: 'c.css', text: '.chip { padding: 8px; } .chip--l { padding: 12px; } .chip--xl { padding: 16px; }' }]), 'size s changes nothing, as m');
  // Every option its own: nothing to say.
  assert.equal(said(vue, css('.chip--xl { font-size: var(--text-l); }')), '');
});

test('React, Angular, Lit and a plain Web Component read their options the same way', () => {
  const react = 'export function Chip({ size = "m", children }) { return <span className={`chip chip--${size}`}>{children}</span>; }';
  assert.equal(said(react), 'size xl draws like l');
  const reactWhen = 'export function Chip({ size }) { return <span className={cx("chip", { "chip--s": size === "s", "chip--l": size === "l", "chip--xl": size === "xl" })} />; }';
  assert.equal(said(reactWhen), 'size xl draws like l');
  const angular = '@Component({ selector: "acme-chip", template: `<span class="chip" [class.chip--s]="size === \'s\'" [class.chip--l]="size === \'l\'" [class.chip--xl]="size === \'xl\'"><ng-content></ng-content></span>` }) export class ChipComponent { @Input() size = "m"; }';
  assert.equal(said(angular), 'size xl draws like l');
  // Angular's attribute on its own element is what its styles select, never a value passed on.
  const angularAttr = '@Component({ selector: "acme-chip", template: `<span class="chip" [attr.data-size]="size"><ng-content></ng-content></span>` }) export class ChipComponent { @Input() size = "m"; }';
  const data = [{ file: 'chip.css', text: '.chip { padding: 8px; } .chip[data-size="s"] { padding: 4px; } .chip[data-size="l"] { padding: 12px; } .chip[data-size="xl"] { padding: 12px; }' }];
  assert.equal(said(angularAttr, data), 'size xl draws like l');
  // Lit and a plain custom element: the attribute the styles select, through :host.
  const host = [{ file: 'chip.ts', text: ':host { padding: var(--space-2); } :host([size="l"]) { padding: var(--space-3); } :host([size="xl"]) { padding: var(--space-3); } :host([size="s"]) { padding: var(--space-1); }' }];
  const lit = 'class AcmeChip extends LitElement { @property({ reflect: true }) size = "m"; render() { return html`<slot></slot>`; } }';
  assert.equal(said(lit, host, SIZE, 'acme-chip'), 'size xl draws like l');
  const plain = 'class AcmeChip extends HTMLElement { static observedAttributes = ["size"]; }';
  assert.equal(said(plain, host, SIZE, 'acme-chip'), 'size xl draws like l');
});

test('a prop the code may use beyond its styles, or no option of which sets anything, is left out', () => {
  // Passed on to an icon, a part shown for one option, compared for something else, realised where this cannot read.
  assert.deepEqual(optionLooks({ text: '<template><span :class="`chip--${size}`"><Icon :size="size" /></span></template>', styles: css(), props: SIZE, root: 'chip' }), []);
  assert.deepEqual(optionLooks({ text: '<template><span :class="`chip--${size}`"><b v-if="size === \'xl\'">!</b></span></template>', styles: css(), props: SIZE, root: 'chip' }), []);
  assert.deepEqual(optionLooks({ text: 'const gap = size === "xl" ? 8 : 4; <span className={`chip--${size}`} />', styles: css(), props: SIZE, root: 'chip' }), []);
  assert.deepEqual(optionLooks({ text: '<span className={`chip--${size}`} />', styles: [{ file: 'c.css', text: '.chip { padding: 8px; }' }], props: SIZE, root: 'chip' }), []);
  // In another media query, the two are not alike.
  assert.equal(said('<span className={`chip chip--${size}`} />', css('@media (min-width: 600px) { .chip--xl { padding: var(--space-4); } }')), '');
});

test('the code grammar judges it with three components or more, a component it cannot read left out', () => {
  const comp = (name, xl) => ({ name, file: `src/${name}.vue`, root: name, text: `<template><span :class="['${name}', \`${name}--\${size}\`]"><slot /></span></template>`,
    styles: [{ file: `src/${name}.css`, text: `.${name} { padding: 8px; } .${name}--s { padding: 4px; } .${name}--l { padding: 12px; } .${name}--xl { padding: ${xl}; }` }],
    api: { props: { size: { type: "'s' | 'm' | 'l' | 'xl'", options: ['s', 'm', 'l', 'xl'], default: 'm' } } } });
  const g = codeGrammarOf({ components: [comp('chip', '16px'), comp('tag', '16px'), comp('badge', '12px')] });
  const r = g.code.rules.find((x) => x.id === 'code-option-changes-something');
  assert.deepEqual(r.toFix, [{ component: 'badge', value: 'size xl draws like l', prop: 'size' }]);
  assert.equal(r.of, 3);
});

// ── An option nothing answers ─────────────────────────────────────────────────

const VARIANTS = ['primary', 'secondary', 'quiet', 'danger'];
const START = { variant: { options: VARIANTS, default: 'primary' } }, NO_START = { variant: { options: VARIANTS } };
// The first three have styles, danger none. base: what the component sets with no option on.
const byClass = (base = 'padding: 8px;', extra = '') => [{ file: 'acme.css', text: `.acme { ${base} }
.acme--primary { background: var(--brand); color: white; }
.acme--secondary { background: var(--raised); color: var(--ink); }
.acme--quiet { background: transparent; color: var(--brand); }
.acme--primary:hover { opacity: 0.9; }
${extra}` }];
const byAttr = (sel) => [{ file: 'acme.css', text: `${sel('')} { padding: 8px; } ${sel('primary')} { background: var(--brand); } ${sel('secondary')} { background: var(--raised); } ${sel('quiet')} { background: transparent; }` }];
const dataVariant = byAttr((o) => (o ? `.acme[data-variant="${o}"]` : '.acme'));
const host = byAttr((o) => (o ? `:host([variant="${o}"])` : ':host'));
const each = (how) => VARIANTS.map(how).join(', ');
const lit = (body, before = '') => `class AcmeButton extends LitElement { @property({ reflect: true }) variant; render() { ${before} return html\`${body}\`; } }`;
const plain = (body) => `class AcmeButton extends HTMLElement { static observedAttributes = ["variant"]; draw() { const variant = this.getAttribute("variant"); ${body} } }`;
const ng = (tpl, meta = '') => `@Component({ selector: "acme-button", ${meta} template: \`${tpl}\` }) export class AcmeButton { @Input() variant; }`;

// Every way each framework writes the option: the class built from the name, listed one by one, an attribute selected.
const WAYS = {
  'Vue, built': ['<template><button :class="[\'acme\', `acme--${variant}`]"><slot /></button></template>', byClass()],
  'Vue, listed': [`<template><button :class="['acme', { ${each((o) => `'acme--${o}': variant === '${o}'`)} }]"><slot /></button></template>`, byClass()],
  'Vue, attribute': ['<template><button class="acme" :data-variant="variant"><slot /></button></template>', dataVariant],
  'React, built': ['export function Button({ variant, children }) { return <button className={`acme acme--${variant}`}>{children}</button>; }', byClass()],
  'React, listed': [`export function Button({ variant, children }) { return <button className={cx('acme', { ${each((o) => `'acme--${o}': variant === '${o}'`)} })}>{children}</button>; }`, byClass()],
  'React, listed but the one left out': [`export function Button({ variant }) { return <button className={cx('acme', { ${VARIANTS.slice(0, 3).map((o) => `'acme--${o}': variant === '${o}'`).join(', ')} })} />; }`, byClass()],
  'React, attribute': ['export function Button({ variant, children }) { return <button className="acme" data-variant={variant}>{children}</button>; }', dataVariant],
  'Angular, built': [ng('<button [class]="\'acme acme--\' + variant"><ng-content></ng-content></button>'), byClass()],
  'Angular, listed': [ng(`<button class="acme" ${VARIANTS.map((o) => `[class.acme--${o}]="variant === '${o}'"`).join(' ')}><ng-content></ng-content></button>`), byClass()],
  'Angular, listed on its own element': [ng('<ng-content></ng-content>', `host: { class: "acme", ${each((o) => `'[class.acme--${o}]': "variant === '${o}'"`)} },`), byClass()],
  'Angular, attribute': [ng('<button class="acme" [attr.data-variant]="variant"><ng-content></ng-content></button>'), dataVariant],
  'Lit, built': [lit('<button class="acme acme--${this.variant}"><slot></slot></button>'), byClass()],
  'Lit, listed': [lit('<button class=${classMap(classes)}><slot></slot></button>', `const classes = { acme: true, ${each((o) => `'acme--${o}': this.variant === '${o}'`)} };`), byClass()],
  'Lit, attribute': [lit('<slot></slot>'), host],
  'Web Component, built': [plain('this.innerHTML = `<button class="acme acme--${variant}"></button>`;'), byClass()],
  'Web Component, listed': [plain(VARIANTS.map((o) => `this.button.classList.toggle('acme--${o}', variant === '${o}');`).join(' ')), byClass()],
  'Web Component, attribute': [plain(''), host],
};

test('an option nothing answers is named in every framework, however its class is written, with what choosing it gives', () => {
  for (const [way, [text, styles]] of Object.entries(WAYS)) {
    const root = styles === host ? 'acme-button' : 'acme', lacks = styles === dataVariant || styles === host ? 'background' : 'background and color';
    assert.equal(said(text, styles, START, root), `variant danger has no styles of its own and draws the bare component, without the ${lacks} its siblings set`, `${way}, starting on primary`);
    assert.equal(said(text, styles, NO_START, root), `variant danger has no styles of its own and draws the same as choosing nothing, without the ${lacks} its siblings set`, `${way}, with no start`);
    // Given its styles, it is finished.
    const done = [{ file: 'more.css', text: styles === host ? ':host([variant="danger"]) { background: red; }' : styles === dataVariant ? '.acme[data-variant="danger"] { background: red; }' : '.acme--danger { background: red; }' }];
    assert.equal(said(text, [...styles, ...done], START, root), '', `${way}, finished`);
  }
});

const REACT = WAYS['React, built'][0];
const FULL = 'padding: 8px; background: var(--raised); color: var(--ink);';

test('where the component itself has all its siblings set, the words say it may be plain on purpose', () => {
  assert.equal(said(REACT, byClass(FULL), START, 'acme'), 'variant danger has no styles of its own and draws the bare component, a fault unless it is plain on purpose');
  // A prop that must be given has no choosing nothing.
  assert.match(said(REACT, byClass(FULL), { variant: { options: VARIANTS, required: true } }, 'acme'), /draws the bare component/);
  // A custom property the component reads with a fallback is a value it has.
  const vars = [{ file: 'a.css', text: '.acme { background: var(--fill, gray); } .acme--primary { --fill: blue; } .acme--secondary { --fill: gray; } .acme--quiet { --fill: none; }' }];
  assert.match(said(REACT, vars, START, 'acme'), /unless it is plain on purpose$/);
});

test('an option plain on purpose is left alone: its name, its description or Figma says so', () => {
  const quiet = (looks) => looks.flatMap((l) => l.bare);
  const look = (more = {}, props = START, styles = byClass(FULL)) => quiet(optionLooks({ text: REACT, styles, props, root: 'acme', ...more }));
  assert.equal(look().length, 1);
  for (const name of ['default', 'none', 'medium']) assert.deepEqual(look({}, { variant: { options: ['primary', 'secondary', 'quiet', name], default: 'primary' } }), [], name);
  // The option the prop lists first, where it starts on none, is the one the component is written as.
  assert.deepEqual(look({}, { variant: { options: ['danger', 'primary', 'secondary', 'quiet'] } }), []);
  const told = (description) => look({}, { variant: { ...START.variant, description } }).length;
  assert.equal(told('How loud it is: primary is filled, danger is the bare component.'), 0);
  assert.equal(told('quiet is the bare component, danger is red'), 1, 'said of another option');
  assert.equal(told('danger is not plain'), 1, 'said the other way');
  // Figma: the property starts on it, or draws it as the option it starts on, or with the variables the component uses.
  const properties = (defaultValue) => ({ Variant: { type: 'VARIANT', defaultValue, variantOptions: ['Primary', 'Secondary', 'Quiet', 'Danger'] } });
  const skeleton = (danger) => ({ variants: ['Primary', 'Secondary', 'Quiet', 'Danger'].map((o) => [`Variant=${o}`, 0]), trees: [{ n: 'Button', t: 'COMPONENT' }],
    binds: Object.fromEntries([['Primary', 'brand'], ['Secondary', 'soft'], ['Quiet', 'clear'], ['Danger', danger]].map(([o, v]) => [`Variant=${o}`, { '': { fills: v } }])) });
  const drawn = (start, danger) => look({ figma: { properties: properties(start), ...(danger ? { skeleton: skeleton(danger) } : {}) } }).length;
  assert.equal(drawn('Danger'), 0, 'Figma starts on it');
  assert.equal(drawn('Primary'), 1, 'Figma does not say how it draws it');
  assert.equal(drawn('Primary', 'brand'), 0, 'Figma draws it as the one it starts on');
  assert.equal(drawn('Primary', 'raised'), 0, 'Figma draws it with what the component itself uses');
  assert.equal(drawn('Primary', 'alarm'), 1, 'Figma draws it its own way');
});

test('an option the code or the styles may answer some other way is never named', () => {
  const quiet = (text, styles = byClass(), props = START) => assert.equal(said(text, styles, props, 'acme'), '', text);
  const react = (before, inside = '') => `export function Button({ variant, children }) { ${before} return <button className={\`acme acme--\${variant}\`}>${inside}{children}</button>; }`;
  assert.notEqual(said(react(''), byClass(), START, 'acme'), '');
  quiet(react('const icon = ICONS[variant];'));
  quiet(react('const icons = { danger: Alert };'));
  quiet(react('switch (variant) { case "danger": break; }'));
  quiet(react('const look = lookOf(variant);'));
  quiet(react('const look = styles({ variant });'));
  quiet(react('', '<Icon variant={variant} />'));
  quiet(react('', '{variant === "danger" && <Icon />}'));
  quiet(plain('const kind = this.getAttribute("variant"); if (kind === "danger") this.alarm(); this.innerHTML = `<button class="acme acme--${variant}"></button>`;'));
  // The styles name it another way, or style every option but one.
  quiet(react(''), byClass('padding: 8px;', '[class*="danger"] { background: red; }'));
  quiet(react(''), byClass('padding: 8px;', '.acme:not(.acme--primary) { border: 1px solid; }'));
  // A stylesheet that writes it with a loop or a mixin, and something else than a class chosen for it.
  quiet(react(''), byClass('padding: 8px;', '@each $v in (danger, info) { .acme--#{$v} { color: red; } }'));
  quiet(react(''), byClass('padding: 8px;', '@each $name, $look in $looks { .acme--#{$name} { color: $look; } }'));
  quiet(react(''), byClass('padding: 8px;', '@include look(danger);'));
  quiet(react(''), byClass('padding: 8px;', '.acme--@{name} { color: red; }'));
  quiet('export function Button({ variant }) { return <button className={`acme acme--${variant}`} role={variant === "danger" ? "alert" : undefined} />; }');
  // A comment that names it, or a token called after it, is no style of its own.
  assert.notEqual(said(react(''), byClass('padding: 8px; outline-color: var(--danger);', '/* .acme--danger is to do */'), START, 'acme'), '');
  // One sibling with styles, or as many without as with, is not a prop whose options each have theirs.
  quiet(react(''), [{ file: 'a.css', text: '.acme { padding: 8px; } .acme--primary { color: red; }' }]);
  quiet(react(''), [{ file: 'a.css', text: '.acme { padding: 8px; } .acme--primary { color: red; } .acme--quiet { color: blue; }' }]);
});

test('from a project: each framework\'s file read as the engine reads it, and the team\'s words leaving an option alone', async () => {
  const dir = tempDir('option-looks-');
  const write = (f, text) => { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), text); };
  const type = VARIANTS.map((o) => `'${o}'`).join(' | ');
  const css = byClass()[0].text;
  write('src/components/AcmeVue.vue', `<script setup lang="ts">\nwithDefaults(defineProps<{ variant?: ${type} }>(), { variant: 'primary' })\n</script>\n<template><button :class="['acme', \`acme--\${variant}\`]"><slot /></button></template>\n<style scoped>\n${css}\n</style>\n`);
  write('src/components/AcmeReact.tsx', `import './AcmeReact.css';\nexport function AcmeReact({ variant = 'primary', children }: { variant?: ${type}; children?: any }) { return <button className={\`acme acme--\${variant}\`}>{children}</button>; }\n`);
  write('src/components/AcmeReact.css', css);
  write('src/components/acme-lit.ts', `import { LitElement, html, css } from 'lit';\nimport { customElement, property } from 'lit/decorators.js';\n@customElement('acme-lit')\nexport class AcmeLit extends LitElement {\n  static styles = css\`${css}\`;\n  @property() variant: ${type} = 'primary';\n  render() { const classes = { acme: true, ${each((o) => `'acme--${o}': this.variant === '${o}'`)} }; return html\`<button class=\${classMap(classes)}><slot></slot></button>\`; }\n}\n`);
  write('src/components/acme-angular.component.ts', `import { Component, Input } from '@angular/core';\n@Component({ selector: 'acme-angular', template: \`<button class="acme" [ngClass]="'acme--' + variant"><ng-content></ng-content></button>\`, styles: [\`${css}\`] })\nexport class AcmeAngularComponent { @Input() variant: ${type} = 'primary'; }\n`);
  const run = async () => (await codeGrammarFor(dir, { paths: { components: 'src/components' } }, { reports: false })).code.rules.find((x) => x.id === 'code-option-changes-something');
  const r = await run();
  assert.equal(r.of, 4);
  assert.equal(r.toFix.length, 4, JSON.stringify(r.toFix));
  for (const f of r.toFix) assert.match(f.value, /^variant danger has no styles of its own and draws the bare component, without the background and color/);
  write('contract.authored.json', JSON.stringify({ components: { [r.toFix[0].component]: { propDescriptions: { Variant: 'danger is the bare component' } } } }));
  assert.equal((await run()).toFix.length, 3);
});
