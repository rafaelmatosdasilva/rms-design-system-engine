// The components people go around, ranked across the code and the design (gone-around.mjs): the signals the engine
// already reads joined per component, a wrapper that only changes a look read here, the trend against earlier runs,
// and the lines. Invented products and components only (Acme).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { lookWrappers, goneAround, goneAroundView, withHistory, goneAroundLines, writeGoneAround, readGoneAround, FILE } from '../lib/gone-around.mjs';
import { fillProducts } from '../lib/products-page.mjs';
import { OUT_DIR } from '../lib/names.mjs';
import { tempDir } from './helpers.mjs';

const classes = { button: '.btn', card: '.card', dialog: '.dialog' };
const names = ['button', 'card', 'dialog'];

test('a wrapper that only changes a look: one system component drawn, a class or style of its own, nothing it does itself', () => {
  const files = [
    // a wrapper: the system's Button, with a class of its own and a style block
    { file: '../shop/src/ShopButton.vue', text: `<template><Button class="shop-cta"><slot /></Button></template>\n<script>import { Button } from '@acme/kit'; export default { name: 'CtaButton' };</script>\n<style>.shop-cta { background: #c00; padding: 12px 20px; }</style>` },
    // a wrapper in React, an inline style on the tag
    { file: '../admin/src/WideCard.jsx', text: `import { Card } from '@acme/kit';\nexport const WideCard = (p) => <Card style={{ borderRadius: 0, boxShadow: 'none' }} {...p} />;` },
    // not a wrapper: it has state of its own
    { file: '../admin/src/CountButton.jsx', text: `import { useState } from 'react';\nimport { Button } from '@acme/kit';\nexport const CountButton = () => { const [n, set] = useState(0); return <Button className="count" onClick={() => set(n + 1)}>{n}</Button>; };` },
    // not a wrapper: it passes the component through unchanged
    { file: '../admin/src/PlainButton.jsx', text: `import { Button } from '@acme/kit';\nexport const PlainButton = (p) => <Button {...p} />;` },
    // not a wrapper: two system components composed
    { file: '../admin/src/CardWithButton.jsx', text: `import { Card, Button } from '@acme/kit';\nexport const CardWithButton = () => <Card className="x"><Button>Go</Button></Card>;` },
    // a story is never read
    { file: '../shop/src/ShopButton.stories.jsx', text: `import { Button } from '@acme/kit';\nexport const Red = () => <Button className="red">Go</Button>;` },
  ];
  const w = lookWrappers(files, names, { pkg: '@acme/kit', classes, product: 'shop' });
  assert.deepEqual(w.map((x) => [x.component, x.name, x.file, x.changed]), [
    ['button', 'CtaButton', '../shop/src/ShopButton.vue', ['background', 'padding', 'class']],
    ['card', 'WideCard', '../admin/src/WideCard.jsx', ['border-radius', 'box-shadow']],
  ]);
  assert.ok(w.every((x) => x.product === 'shop' && x.line >= 1));
});

const signals = () => ({
  overrides: [
    { component: 'button', property: 'padding', value: '4px 8px', product: 'shop', file: '../shop/a.css', line: 3 },
    { component: 'button', property: 'padding', value: '6px', product: 'admin', file: '../admin/b.vue', line: 9 },
    { component: 'button', property: 'color', value: 'red', product: 'shop', file: '../shop/a.css', line: 1 },
    { component: 'card', property: 'border-radius', value: '0', product: 'docs', file: '../docs/c.jsx', line: 1 },
  ],
  detaches: [{ component: 'card', product: 'shop', screen: 'Shop home' }],
  copies: [{ product: 'docs', like: 'dialog', file: '../docs/d.css', line: 4, cls: 'docs-modal', same: 8, of: 10, differ: ['padding', 'background'] }],
  parallels: { admin: [{ like: 'dialog', name: 'AdminModal', file: '../admin/Modal.jsx', line: 2 }] },
  wrappers: [{ component: 'button', product: 'docs', name: 'DocButton', file: '../docs/DocButton.jsx', line: 1, changed: ['border-radius', 'class'] }],
  reach: { button: ['admin', 'docs', 'shop', 'web'], card: ['docs', 'shop', 'web'], dialog: ['admin', 'docs'] },
});

test('one ranking per component: the products that go around it, by which signal, what each changed; most gone around first', () => {
  const r = goneAround(signals());
  assert.deepEqual(r.map((x) => x.component), ['button', 'dialog', 'card']);
  const b = r[0];
  assert.deepEqual(b.products, ['admin', 'docs', 'shop']);
  assert.equal(b.uses, 4);
  assert.deepEqual(b.signals, { overrides: 3, detaches: 0, wrappers: 1, copies: 0, own: 0 });
  assert.deepEqual(b.changed, [{ what: 'padding', products: 2, across: 2 }, { what: 'class', products: 1, across: 1 }, { what: 'color', products: 1, across: 1 }, { what: 'border-radius', products: 1, across: 2 }], 'border-radius, changed on card too, after what only button gets');
  assert.deepEqual(b.seen.map((s) => s.kind), ['override', 'override', 'override', 'wrapper']);
  const d = r[1];
  assert.deepEqual([d.products, d.uses, d.signals.copies, d.signals.own], [['admin', 'docs'], 2, 1, 1]);
  assert.deepEqual(d.changed.map((c) => c.what), ['background', 'padding'], 'what the copy differs in');
  assert.ok(d.score > r[2].score, 'every product that uses dialog goes around it: above card, gone around by two of three');
  assert.deepEqual(r[2].seen.find((s) => s.kind === 'detach'), { kind: 'detach', product: 'shop', at: 'Shop home' });
  assert.deepEqual(goneAround({}), []);
});

test('a style a product changes says what the system gives it: from its own rules, a part\'s, a shorthand\'s side, or not set', async () => {
  const { codeOverrides, withSystemValues } = await import('../lib/proposals.mjs');
  const classes = { tab: '.tab', divider: '.divider' };
  const system = '/* .tab { color: red } */ .tab { padding: 4px 8px; color: var(--ink); position: sticky; }\n.tab.tab-active { color: blue; }\n.tab:hover { color: green; }\n.tab .tab-title { width: 10px; }\n.tab:hover .tab-icon { opacity: 1; }\n@media (min-width: 1px) { .tab { color: pink; } }\n.divider { flex-shrink: 0; }';
  const css = '.bar .tab { color: var(--shop); padding-left: 2px; height: 4px; position: sticky; }\n.tab-active { color: gold; }\n.tab-title { width: 12px; }\n.tab-extra { width: 1px; }\n.tab-icon { width: 6px; }\n.row:not(.tab-active) { color: tan; }\n.row.tab-active::before { top: 0; }\n.tab ~ .divider { flex: 1; }\n@media print { .tab { color: black !important; } }';
  const read = withSystemValues(codeOverrides([{ file: 'shop.css', text: css, productName: 'Shop' }], classes), system, classes);
  assert.deepEqual(read.map((o) => [o.component, o.property, 'was' in o ? o.was : 'unknown', o.value, o.part ?? '', !!o.same]), [
    ['tab', 'color', 'var(--ink)', 'var(--shop)', '', false],
    ['tab', 'padding-left', '8px', '2px', '', false],
    ['tab', 'height', null, '4px', '', false],
    ['tab', 'position', 'sticky', 'sticky', '', true],
    ['tab', 'color', 'blue', 'gold', '', false],
    ['tab', 'width', '10px', '12px', 'tab-title', false],
    ['tab', 'width', 'unknown', '1px', '', false],
    ['tab', 'width', null, '6px', 'tab-icon', false],
    ['tab', 'color', 'var(--ink)', 'tan', '', false],
    ['tab', 'top', null, '0', '::before', false],
    ['divider', 'flex', 'flex-shrink: 0', '1', '', false],
    ['tab', 'color', 'var(--ink)', 'black !important', '', false],
  ]);
  const by = goneAroundView(goneAround({ overrides: read })).find((r) => r.component === 'tab').by.Shop;
  assert.deepEqual(by[0].set.slice(0, 3), [{ property: 'color', to: 'var(--shop)', from: 'var(--ink)' }, { property: 'padding-left', to: '2px', from: '8px' }, { property: 'height', to: '4px', from: null }]);
  assert.ok(!('from' in by.find((w) => w.what[0] === 'width: 1px').set[0]), 'an element of the product\'s own has no value to come from');
});

test('the trend against the runs before: first seen, then rising, falling or steady against the entry at least a week old; one entry a day', () => {
  const dir = tempDir('gone-around-'), file = join(dir, 'h.json');
  const r1 = withHistory(file, '2026-11-01T10:00:00Z', goneAround(signals()));
  assert.ok(r1.every((x) => x.trend === 'new' && x.before === undefined));
  // the same day again: no second entry
  withHistory(file, '2026-11-01T18:00:00Z', goneAround(signals()));
  assert.equal(JSON.parse(readFileSync(file, 'utf8')).log.length, 1);
  // two days on, against the only earlier entry (none a week old yet)
  const less = signals(); less.overrides = less.overrides.filter((o) => o.product !== 'admin'); less.parallels = {};
  const r2 = withHistory(file, '2026-11-03T10:00:00Z', goneAround(less));
  const by = Object.fromEntries(r2.map((x) => [x.component, x]));
  assert.deepEqual([by.button.trend, by.button.before, by.button.since], ['falling', 3, '2026-11-01']);
  assert.deepEqual([by.dialog.trend, by.dialog.before], ['falling', 2]);
  assert.equal(by.card.trend, 'steady');
  // a component no longer gone around is said once as falling to none
  const none = signals(); none.copies = []; none.parallels = {};
  const r3 = withHistory(file, '2026-11-12T10:00:00Z', goneAround(none));
  const gone = r3.find((x) => x.component === 'dialog');
  assert.deepEqual([gone.products, gone.trend, gone.before, gone.since], [[], 'falling', 1, '2026-11-03'], 'against the latest entry a week or more old (the 3rd, where one product was left), not the first');
  assert.equal(JSON.parse(readFileSync(file, 'utf8')).log.length, 3);
});

test('the lines rank components, say what the products change and the trend, and never rate a team', () => {
  const dir = tempDir('gone-around-lines-');
  const ranking = withHistory(join(dir, 'h.json'), '2026-11-01T10:00:00Z', goneAround(signals()));
  const lines = goneAroundLines(ranking);
  assert.equal(lines.length, 4);
  assert.match(lines[0], /^3 components are gone around in the products, ranked by how many go around each \(a component to give what the products reach for, never a figure about a team\):$/);
  assert.equal(lines[1], '   · button: 3 products of 4 go around it (3 overrides, 1 wrapper that only changes its look), first seen: they change padding (2), class, color, border-radius');
  assert.equal(lines[2], '   · dialog: 2 products of 2 go around it (1 copy, 1 component of their own in its place), first seen: they change background, padding');
  assert.equal(lines[3], '   · card: 2 products of 3 go around it (1 override, 1 detached instance), first seen: they change border-radius');
  assert.deepEqual(goneAroundLines([]), []);
  // kept beside the build for the Products page
  writeGoneAround(dir, '2026-11-01T10:00:00Z', ranking);
  assert.ok(existsSync(join(dir, OUT_DIR, FILE)));
  assert.equal(readGoneAround(dir).ranking[0].component, 'button');
  assert.equal(readGoneAround(tempDir('gone-around-none-')), null);
});

test('what a component\'s products change, what sets it apart first: a property changed on every component goes last', () => {
  // every product lays the same reset over every component it styles (align-items, background), and changes one thing of
  // each component's own: that one is what the line says first, though all are changed by all three
  const own = { button: 'cursor', card: 'box-shadow', dialog: 'max-width', toast: 'animation' };
  const overrides = [];
  for (const [component, prop] of Object.entries(own)) for (const product of ['admin', 'docs', 'shop']) for (const property of ['align-items', 'background', prop]) overrides.push({ component, property, value: 'x', product, file: `../${product}/a.css`, line: 1 });
  const r = goneAround({ overrides });
  for (const x of r) {
    assert.equal(x.changed[0].what, own[x.component], `${x.component}: its own property first`);
    assert.deepEqual(x.changed.slice(1).map((c) => [c.what, c.products, c.across]), [['align-items', 3, 4], ['background', 3, 4]]);
  }
  // alone in the ranking, nothing is common to the others: the products that change it, then the name
  assert.deepEqual(goneAround({ overrides: overrides.filter((o) => o.component === 'toast') })[0].changed.map((c) => c.what), ['align-items', 'animation', 'background']);
});

test('the ranking as the Usage page reads it: each product with its own ways and what it changes, none left out', () => {
  const v = goneAroundView(goneAround(signals()));
  const button = v.find((r) => r.component === 'button');
  assert.equal(button.products, 3);
  assert.deepEqual(Object.keys(button.by).sort(), ['admin', 'docs', 'shop']);
  assert.deepEqual(button.by.shop, [{ kind: 'override', file: 'a.css', line: 1, what: ['color: red'], set: [{ property: 'color', to: 'red' }] }, { kind: 'override', file: 'a.css', line: 3, what: ['padding: 4px 8px'], set: [{ property: 'padding', to: '4px 8px' }] }], 'which product changes what, and where');
  assert.deepEqual(button.by.docs, [{ kind: 'wrapper', file: 'DocButton.jsx', line: 1, what: ['DocButton sets border-radius, class'] }]);
  assert.deepEqual(v.find((r) => r.component === 'card').by.shop, [{ kind: 'detach', screen: 'Shop home', what: [] }]);
  assert.equal(v.find((r) => r.component === 'dialog').by.admin[0].kind, 'own', 'a product\'s own version is told apart');
  // twenty overrides by one product never push another product out
  const many = Array.from({ length: 20 }, (_, i) => ({ component: 'card', property: `p${i}`, value: '1', product: 'admin', file: 'a.css', line: i + 1 }));
  assert.ok(goneAroundView(goneAround({ overrides: [...many, { component: 'card', property: 'gap', value: '0', product: 'shop', file: 's.css', line: 1 }] }))[0].by.shop);
});

test('before any audit the page reads what the products change itself, and an audit that ran is taken at its word', async () => {
  const dir = tempDir('around-'), root = join(dir, 'system'), cfg = { paths: { themeCSS: 'theme.css' }, pluginDirs: { shop: '../shop' } };
  const files = { 'system/ds-config.json': JSON.stringify(cfg), 'system/figma-structure.snapshot.json': '{"components":{"button":{},"card":{}}}',
    'system/theme.css': '.button { color: #111111; }\n.card { padding: 8px; }', 'shop/package.json': '{"name":"shop"}',
    'shop/page.html': '<style>.button { color: #cc0000; }</style><p class="button">Buy</p><p class="card">Ours</p>' };
  for (const [f, text] of Object.entries(files)) { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), text); }
  const fill = async (over = {}) => { const view = { components: [{ name: 'button', usage: [] }, { name: 'card', usage: [] }] }; await fillProducts(root, { ...cfg, ...over }, view, { offline: true }); return view.goneAround; };
  const got = await fill();
  assert.deepEqual(got.ranking.map((r) => [r.component, r.products]), [['button', 1]], 'the one changed, and not the one used as it is');
  assert.deepEqual(Object.values(got.ranking[0].by)[0][0].set, [{ property: 'color', to: '#cc0000', from: '#111111' }], 'from what to what');
  assert.equal(await fill({ goneAround: false }), undefined, 'a project that turned it off');
  writeGoneAround(root, '2026-11-01T10:00:00Z', []);
  assert.equal(await fill(), undefined, 'an audit that found none');
});
