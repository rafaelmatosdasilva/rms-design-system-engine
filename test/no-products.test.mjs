// A system with no product to copy from: what the catalog says there is, and what it offers for a request.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nativeEvents, pageContext, pageConventions, pageSystem, productPagesRead, usageCards } from '../lib/page-check.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tempDir } from './helpers.mjs';
import { impliedParts, kindsLacking } from '../lib/prototype-context.mjs';
import { thrownBy } from '../lib/page-render.mjs';

test('pages are counted only where a product has them, and a system with none says so', () => {
  assert.match(productPagesRead([{ file: 'shop/Cart.vue', productName: 'shop' }, { file: 'src/Tile.vue', productName: null }]).detail, /^1 pages and screens/);
  const none = productPagesRead([{ file: 'src/Tile.stories.js', productName: null }]);
  assert.equal(none.what, 'no product');
  assert.match(none.detail, /No product's page was found/);
});

test('a build\'s own chunk is no helper to reuse, a file someone wrote is', () => {
  const page = { ROOT: '/x', components: { a: { file: 'a.js', syntax: 'html' } }, firstUse: { a: { imports: [{ local: 'c', from: '../../chunks/base-Ab12Cd34.js' }, { local: 'ne', from: './sync.js' }, { local: 'formatDay', from: '../lib/days.js' }] } } };
  const said = pageConventions(page).join('\n');
  assert.doesNotMatch(said, /chunks|sync/);
  assert.match(said, /days\.js already has formatDay/);
});

test('what a request needs without naming it leads to the components for it', () => {
  const ctx = { components: Object.fromEntries(['acmeTextField', 'AcmeTextareaField', 'acme-radio-group', 'acme-calendar', 'acme-progress', 'acme-hero'].map((n) => [n, {}])) };
  const by = Object.fromEntries(impliedParts(ctx, 'a patient books a visit: choose the treatment and the day, leave a name and a note').map((x) => [x.why, x.names]));
  assert.deepEqual(by['someone types in it'].sort(), ['AcmeTextareaField', 'acmeTextField'].sort());
  assert.deepEqual(by['one of a few is chosen'], ['acme-radio-group']);
  assert.deepEqual(by['a day is chosen'], ['acme-calendar']);
  assert.deepEqual(impliedParts(ctx, 'the use of a home and a monthly goal').map((x) => x.names), [['acme-progress']]);
  assert.deepEqual(impliedParts(ctx, 'a welcome page'), []);
});

test('a map the system has none of is said, one it has is not', () => {
  assert.ok(kindsLacking({ components: { 'acme-diagram': {} } }, 'where the parcel is on a map').includes('map'));
  assert.ok(!kindsLacking({ components: { 'acme-map': {} } }, 'where the parcel is on a map').includes('map'));
  assert.ok(!kindsLacking({ components: {} }, 'map out the steps').includes('map'));
});

test('an error is put to the component whose file threw it, first of all', () => {
  const files = { tile: 'src/tile.js', page: 'src/page.js' };
  assert.deepEqual(thrownBy({ exception: { description: "TypeError: no 'map'\n    at draw (http://x/src/tile.js:4:2)\n    at http://x/src/page.js:9:1" } }, files), { said: "TypeError: no 'map'", component: 'tile' });
  assert.equal(thrownBy({ text: 'Uncaught' }, files).component, null);
});

test('a package of the system\'s own components is no product, one beside it that uses them is', async () => {
  const root = tempDir('no-products-');
  const put = (f, text) => { mkdirSync(dirname(join(root, f)), { recursive: true }); writeFileSync(join(root, f), text); };
  put('packages/web/components/acme-tile/acme-tile.js', "/** A tile. */\nexport class AcmeTile extends HTMLElement {}\ncustomElements.define('acme-tile', AcmeTile);");
  put('packages/web/components/acme-tile/acme-tile.d.ts', 'export declare class AcmeTile extends HTMLElement {}');
  put('packages/web/demo/page.html', '<acme-tile></acme-tile>');
  const said = async () => { const page = await pageSystem(root, {}); return (await pageContext(root, {}, page)).sources.find((s) => /product/.test(s.what))?.what; };
  assert.equal(await said(), 'no product');
  put('apps/shop/src/cart.html', '<acme-tile></acme-tile>');
  assert.equal(await said(), 'the product');
});

test('a web component with no event of its own says what the browser lets through, and one sent by a helper is its own', async () => {
  assert.deepEqual(nativeEvents('render(){return html`<input>`}'), ['click', 'input']);
  assert.deepEqual(nativeEvents('render(){return html`<button><slot></slot></button>`}'), ['click']);
  assert.deepEqual(nativeEvents('createRenderRoot() { return this; } render(){return html`<input>`}'), ['click', 'input', 'change']);
  assert.deepEqual(nativeEvents('render(){return html`<p><slot></slot></p>`}'), []);
  const root = tempDir('no-products-events-');
  const put = (n, body) => { const d = join(root, 'packages/web/components', n); mkdirSync(d, { recursive: true }); const cls = n.replace(/(^|-)(\w)/g, (_, a, b) => b.toUpperCase()); writeFileSync(join(d, `${n}.js`), `import { LitElement, html } from 'lit';\n/** A part. */\nexport class ${cls} extends LitElement {\n  ${body}\n}\ncustomElements.define('${n}', ${cls});`); writeFileSync(join(d, `${n}.d.ts`), `export declare class ${cls} extends HTMLElement {}`); };
  put('acme-push', 'render() { return html`<button><slot></slot></button>`; }');
  put('acme-search', 'send() { this.dispatch({ detailObj: { value: this.value }, eventName: "acme-find" }); } render() { return html`<input><acme-push @click=${this.send}></acme-push>`; }');
  put('acme-frame', 'render() { return html`<div><slot></slot></div>`; }');
  put('acme-bar', 'render() { return html`<acme-push></acme-push>`; }');
  const page = await pageSystem(root, {}), of = (n) => usageCards(page, [n]).join('\n');
  assert.match(of('acme-push'), /sends no event of its own, heard on it: \S*click/);
  assert.match(of('acme-search'), /events: \S*acme-find/);
  assert.match(of('acme-search'), /also heard on it: \S*click · \S*input/);
  assert.match(of('acme-frame'), /sends no event: listen to what is put inside it/);
  assert.match(of('acme-bar'), /heard on it: \S*click/, 'made of another of the system');
});
