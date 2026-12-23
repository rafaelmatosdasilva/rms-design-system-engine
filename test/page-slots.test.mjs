// A slot a component does not have is the same error in every framework a page is written in: held to the component
// directly around the element, never one further out, and said of no component whose slots could not be read. An
// invented Acme card and badge in Vue, Lit, a plain custom element and Angular.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { pageSystem, checkPage, pageCache, fromCache, splitSource } from '../lib/page-check.mjs';
import { tempDir } from './helpers.mjs';

const put = (root, rel, text) => { const p = join(root, rel); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, text); };

// Each component the page below uses, in one framework. Badge has the default slot alone.
const LIT = {
  'src/components/acme-card.ts': `import { LitElement, html } from 'lit';
import { customElement } from 'lit/decorators.js';
@customElement('acme-card') export class AcmeCard extends LitElement {
  head() { return html\`<slot name="header" @slotchange=\${(e) => this.fill(e)}></slot>\`; }
  render() { return html\`<div>\${this.head()}<slot></slot></div>\`; }
}`,
  'src/components/acme-badge.ts': `import { LitElement, html } from 'lit';
@customElement('acme-badge') export class AcmeBadge extends LitElement { render() { return html\`<b><slot></slot></b>\`; } }`,
};
const PLAIN = {
  'src/components/acme-card.js': `class AcmeCard extends HTMLElement { connectedCallback() { this.attachShadow({ mode: 'open' }).innerHTML = \`<slot name="header"></slot><slot></slot>\`; } }
customElements.define('acme-card', AcmeCard);`,
  'src/components/acme-badge.js': `class AcmeBadge extends HTMLElement { connectedCallback() { this.attachShadow({ mode: 'open' }).innerHTML = \`<b><slot></slot></b>\`; } }
customElements.define('acme-badge', AcmeBadge);`,
};
const ng = (tag, name, template, more = '') => `import { Component } from '@angular/core'; @Component({ selector: '${tag}', template: \`${template}\` }) export class ${name} { ${more} }`;
const ANGULAR = {
  'src/components/card/acme-card.component.ts': ng('acme-card', 'AcmeCardComponent', '<ng-content select="[slot=header]"></ng-content><ng-content></ng-content>'),
  'src/components/badge/acme-badge.component.ts': ng('acme-badge', 'AcmeBadgeComponent', '<b><ng-content></ng-content></b>'),
};

async function system(files) {
  const root = tempDir('page-slots-');
  put(root, 'ds-config.json', '{}');
  for (const [f, t] of Object.entries(files)) put(root, f, t);
  return pageSystem(root, {});
}
const slots = (sys, page, text) => checkPage(page, text, sys).findings.filter((f) => f.kind === 'slot').map((f) => `${f.level} ${f.line} ${f.message}`);

// The page's file and how it writes the markup, for a page in each syntax a web component is used from.
const HTML = ['pages/a.html', (m) => m];
const LIT_PAGE = ['pages/orders-page.ts', (m) => `import { LitElement, html } from 'lit'; export class OrdersPage extends LitElement { render() { return html\`${m}\`; } }`];
const PLAIN_PAGE = ['pages/orders-page.js', (m) => `class OrdersPage extends HTMLElement { connectedCallback() { this.innerHTML = \`${m}\`; } } customElements.define('orders-page', OrdersPage);`];
const JSX_PAGE = ['pages/Orders.jsx', (m) => `export function Orders() { return (<>${m}</>); }`];
const VUE_PAGE = ['pages/Orders.vue', (m) => `<template>${m}</template>`];
const NG_PAGE = ['pages/orders.component.ts', (m) => ng('orders-page', 'OrdersComponent', m)];

const CASES = [
  ['a Lit component', LIT, [HTML, LIT_PAGE, PLAIN_PAGE, JSX_PAGE, VUE_PAGE, NG_PAGE]],
  ['a plain custom element', PLAIN, [HTML, LIT_PAGE, PLAIN_PAGE, JSX_PAGE, VUE_PAGE, NG_PAGE]],
  ['an Angular component', ANGULAR, [NG_PAGE, ['pages/orders.component.html', null]]],
];

for (const [what, files, pages] of CASES) {
  test(`${what}: a slot it does not have is an error on every page that uses it, and what it has passes`, async () => {
    const sys = await system(files);
    assert.deepEqual([sys.components.AcmeCard ?? sys.components['acme-card'] ?? Object.values(sys.components)[0]].map((c) => c.slots.unread), [undefined]);
    for (const [page, write] of pages) {
      if (!write) continue;
      const at = (m) => slots(sys, page, write(m));
      const says = 'acme-card has no slot "nope" (its slots: default, header)';
      assert.deepEqual(at('<acme-card><b slot="nope">x</b></acme-card>'), [`error 1 ${says}`], page);
      assert.deepEqual(at('<acme-card>\n<acme-badge slot="nope">x</acme-badge></acme-card>').map((x) => x.replace(/ \d+ /, ' ')), [`error ${says}`], `${page}: one of the system's own, held to the card and not to itself`);
      // What is right, or not this component's to say.
      for (const ok of [
        '<acme-card><b slot="header">x</b><p>words</p></acme-card>',
        '<acme-card><acme-badge slot="header">x</acme-badge></acme-card>',
        '<acme-card><div><b slot="nope">x</b></div></acme-card>',
        '<div slot="nope">x</div>',
        '<other-shell><acme-card slot="nope">x</acme-card></other-shell>',
      ]) assert.deepEqual(at(ok), [], `${page}: ${ok}`);
      // Nested: the component right around it answers, whatever the one further out has.
      assert.deepEqual(at('<acme-card><acme-badge><b slot="header">x</b></acme-badge></acme-card>'), ['error 1 acme-badge has no slot "header"'], page);
      assert.deepEqual(at('<acme-badge><acme-card><b slot="header">x</b></acme-card></acme-badge>'), [], page);
    }
  });
}

test('the finding names the component around the element, never the element', async () => {
  const sys = await system(LIT);
  const [f] = checkPage('pages/a.html', '<acme-card><acme-badge slot="nope">x</acme-badge></acme-card>', sys).findings.filter((x) => x.kind === 'slot');
  assert.equal(sys.components[f.component].tag, 'acme-card');
});

test('a slot passed on through another component is held by the slot it fills, never by its own name', async () => {
  const sys = await system(LIT);
  const page = (m) => slots(sys, ...[LIT_PAGE[0], LIT_PAGE[1](m)]);
  assert.deepEqual(page('<acme-card><slot name="nope" slot="header"></slot></acme-card>'), []);
  assert.deepEqual(page('<acme-card><slot name="nope"></slot></acme-card>'), []);
  assert.deepEqual(page('<acme-card><slot name="header" slot="nope"></slot></acme-card>'), ['error 1 acme-card has no slot "nope" (its slots: default, header)']);
});

test('a name only known when the page runs is said nothing of, in every way a page writes one', async () => {
  const sys = await system(LIT);
  for (const [page, m] of [
    [LIT_PAGE, '<acme-card><b slot=${this.where}>x</b><b slot="${this.where}">x</b><b slot="a-${this.n}">x</b></acme-card>'],
    [JSX_PAGE, '<acme-card><b slot={where}>x</b><b slot={`a-${n}`}>x</b></acme-card>'],
    [VUE_PAGE, '<acme-card><b :slot="where">x</b></acme-card>'],
    [NG_PAGE, '<acme-card><b [slot]="where">x</b><b [attr.slot]="where">x</b><b slot="{{where}}">x</b></acme-card>'],
    [HTML, '<acme-card><b slot="{{where}}">x</b></acme-card>'],
  ]) assert.deepEqual(slots(sys, page[0], page[1](m)), [], page[0]);
  assert.deepEqual(slots(sys, JSX_PAGE[0], JSX_PAGE[1](`<acme-card><b slot={'nope'}>x</b></acme-card>`)), ['error 1 acme-card has no slot "nope" (its slots: default, header)'], 'a plain word in braces is known');
});

test('slot="" is the unnamed slot, and slot="default" is a name it does not have', async () => {
  const sys = await system(PLAIN);
  assert.deepEqual(slots(sys, 'pages/a.html', '<acme-card><b slot="">x</b><b slot>x</b></acme-card>'), []);
  assert.deepEqual(slots(sys, 'pages/a.html', '<acme-card><b slot="default">x</b></acme-card>'), ['error 1 acme-card has no slot named "default": its own is the one with no name, so take slot="default" off']);
  assert.deepEqual(slots(sys, 'pages/a.html', '<acme-card><b slot="Header">x</b></acme-card>'), ['error 1 acme-card has no slot "Header" (its slots: default, header)'], 'the browser tells Header from header');
});

test('a condition or a list around the element is not a parent', async () => {
  const sys = await system(LIT);
  const says = ['error 1 acme-card has no slot "nope" (its slots: default, header)'];
  assert.deepEqual(slots(sys, VUE_PAGE[0], VUE_PAGE[1]('<acme-card><template v-if="on"><b slot="nope">x</b></template></acme-card>')), says);
  assert.deepEqual(slots(sys, JSX_PAGE[0], JSX_PAGE[1]('<acme-card>{on && <><b slot="nope">x</b></>}</acme-card>')), says);
  assert.deepEqual(slots(sys, NG_PAGE[0], NG_PAGE[1]('<acme-card><ng-container *ngIf="on"><b slot="nope">x</b></ng-container></acme-card>')), says);
  // A template inside another's ${…}: what it holds is the outer one's, and what comes after it is not.
  const lit = (m) => slots(sys, LIT_PAGE[0], LIT_PAGE[1](m));
  assert.deepEqual(lit('<acme-card>${on ? html`<b slot="nope">x</b>` : ""}</acme-card>'), says);
  assert.deepEqual(lit('<acme-card>${rows.map((r) => html`<b slot="header">${r.name}</b>`)}</acme-card><p slot="nope">x</p>'), []);
});

test('a template inside another keeps its lines and its place, and code between them is no markup', () => {
  const src = splitSource('pages/p.ts', "import { LitElement, html } from 'lit';\nexport class P extends LitElement {\n render() { return html`<a>\n ${on ? html`<i class=${c}>x</i>` : `<u>plain</u>`}\n</a>`; }\n more() { return html`<s title=\"a ${b} c\"></s>`; }\n}");
  assert.equal(src.markup.split('\n').length, 7);
  assert.match(src.markup.split('\n')[3], /<i class="_*">x<\/i>/);
  assert.doesNotMatch(src.markup, /plain|on \?|return/);
  assert.match(src.markup, /<\/a>\s*<s title="a\s+c"><\/s>/);
});

test('Angular: content goes where a selector picks it, by its element, its class or its attribute', async () => {
  const sys = await system({ 'src/components/tile/acme-tile.component.ts': ng('acme-tile', 'AcmeTileComponent', '<ng-content select="[icon]"></ng-content><ng-content select=".lead, h2"></ng-content><ng-content select="[slot=foot]"></ng-content>') });
  const at = (m) => slots(sys, NG_PAGE[0], NG_PAGE[1](`<acme-tile>${m}</acme-tile>`)).map((x) => x.replace(/ \d+ /, ' '));
  for (const ok of ['<i icon></i>', '<i [icon]="x"></i>', '<p class="big lead"></p>', '<h2>x</h2>', '<p slot="foot"></p>', '<b icon slot="nope"></b>', '<p [class.lead]="on"></p>',
    '<b ngProjectAs="[icon]"></b>', '<ng-container ngProjectAs="[icon]"><b></b></ng-container>', '<ng-container><b></b></ng-container>', '<ng-template><b></b></ng-template>']) assert.deepEqual(at(ok), [], ok);
  assert.deepEqual(at('<b slot="nope"></b>'), ['error acme-tile has no slot "nope" (its slots: icon, lead, foot)']);
  assert.deepEqual(at('<b slot="icon"></b>'), ['error acme-tile takes its "icon" by [icon], which slot="icon" is not']);
  assert.deepEqual(at('<b></b>'), ['error <b> is not shown in acme-tile, which takes only [icon], .lead, h2, [slot=foot]']);
});

test('Angular: nothing is said where its content goes on to a custom element, or it finds its content itself', async () => {
  const wraps = await system({ 'src/components/tile/acme-tile.component.ts': ng('acme-tile', 'AcmeTileComponent', '<x-tile><ng-content></ng-content></x-tile>') });
  assert.deepEqual(slots(wraps, NG_PAGE[0], NG_PAGE[1]('<acme-tile><b slot="nope"></b></acme-tile>')), [], 'the slot is the inner element\'s');
  const finds = await system({ 'src/components/tile/acme-tile.component.ts': ng('acme-tile', 'AcmeTileComponent', '<ng-content select="[icon]"></ng-content>', "@ContentChild('row') row;") });
  assert.deepEqual(slots(finds, NG_PAGE[0], NG_PAGE[1]('<acme-tile><b #row></b></acme-tile>')), []);
});

test('nothing is said of a component whose slots could not be read, in every framework', async () => {
  const lit = (body, ext = 'LitElement', head = '') => ({ 'src/components/acme-card.ts': `import { LitElement, html } from 'lit';${head}\n@customElement('acme-card') export class AcmeCard extends ${ext} { ${body} }` });
  const nope = '<acme-card><b slot="nope">x</b></acme-card>';
  for (const [why, files, page, m] of [
    ['a slot named as it runs', lit('render() { return html`<slot name=${this.at}></slot><slot></slot>`; }'), HTML, nope],
    ['a piece of its template from another file', lit('render() { return html`<slot></slot>${head(this)}`; }', 'LitElement', "import { head } from './head.js';"), HTML, nope],
    ['drawn by a base class from a package', lit('', 'Base', "import { Base } from '@acme/base';"), HTML, nope],
    ['a slot made by hand', { 'src/components/acme-card.js': "class AcmeCard extends HTMLElement { connectedCallback() { this.shadowRoot.innerHTML = `<slot></slot>`; const s = document.createElement('slot'); } } customElements.define('acme-card', AcmeCard);" }, HTML, nope],
    ['a template file that is not there', { 'src/components/card/acme-card.component.ts': "import { Component } from '@angular/core';\n@Component({ selector: 'acme-card', templateUrl: './gone.html' }) export class AcmeCardComponent {}" }, NG_PAGE, nope],
    ['Vue slots named as they run', { 'src/components/AcmeCard.vue': '<template><div class="acme-card"><slot v-for="n in names" :name="n"/><slot/></div></template>\n<script setup>defineProps({ names: Array })</script>' }, VUE_PAGE, '<acme-card><template #nope>x</template></acme-card>'],
  ]) {
    const sys = await system(files);
    const c = Object.values(sys.components)[0];
    assert.ok(c.slots.unread, `${why}: ${JSON.stringify(c.slots)}`);
    const text = page === VUE_PAGE ? `${page[1](m)}<script setup>import AcmeCard from '../src/components/AcmeCard.vue'</script>` : page[1](m);
    assert.deepEqual(slots(sys, page[0], text), [], why);
  }
});

test('Vue keeps its own words for a slot, and a Svelte page is read as it was', async () => {
  const vue = await system({ 'src/components/AcmeCard.vue': '<template><div class="acme-card"><slot name="header"/><slot/></div></template>\n<script setup>defineProps({ title: String })</script>' });
  const page = (m) => `<template>${m}</template><script setup>import AcmeCard from '../src/components/AcmeCard.vue'</script>`;
  assert.deepEqual(slots(vue, 'pages/Orders.vue', page('<AcmeCard><template #nope>x</template></AcmeCard>')), ['error 1 AcmeCard has no slot "nope" (its slots: default, header)']);
  assert.deepEqual(slots(vue, 'pages/Orders.vue', page('<AcmeCard><template #header>x</template><p>y</p></AcmeCard>')), []);
  const lit = await system(LIT);
  assert.deepEqual(slots(lit, 'pages/Orders.svelte', '<acme-card><b slot="nope">x</b></acme-card>'), []);
});

test('the check the edit hook runs, from the system kept on disk, says the same', async () => {
  const sys = await system(ANGULAR);
  const kept = fromCache(JSON.parse(JSON.stringify(pageCache(sys, null)))).page;
  const text = NG_PAGE[1]('<acme-card><b slot="nope">x</b></acme-card>');
  assert.deepEqual(slots(kept, NG_PAGE[0], text), slots(sys, NG_PAGE[0], text));
  assert.equal(slots(kept, NG_PAGE[0], text).length, 1);
});
