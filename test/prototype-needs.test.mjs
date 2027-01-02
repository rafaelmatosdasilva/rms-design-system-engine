// What a prototype uses, held to the release the product it is for has installed (prototype-needs.mjs): there already,
// only in a newer release (and the first that has it), or in none. In every framework, read from the files a release
// carries or from the system's own tag, and never answered with the system as it is today.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { pageSystem, checkPage } from '../lib/page-check.mjs';
import { prototypeNeeds, productFor, sortNeeds, needsLines, needsSummary, has } from '../lib/prototype-needs.mjs';
import { handoffPackage, handoffLines } from '../lib/handoff.mjs';
import { KINDS, acmeSystem, engine, git, put, read, sources, install } from './acme-release.mjs';

// 1.0.0 has sizes M and L. 1.1.0 adds S. 2.0.0 adds the chip and --brand. After it, XL is written and not released.
const swap = (kind) => Object.fromEntries(Object.entries(KINDS[kind].files(['M'])).filter(([f]) => /badge/i.test(f)).map(([f, t]) => [f.replace(/badge/g, 'chip').replace(/Badge/g, 'Chip'), t.replace(/badge/g, 'chip').replace(/Badge/g, 'Chip')]));
const PAGE = {
  Vue: ['Orders.vue', `<script setup>\nimport { AcButton, AcChip } from '@acme/ui';\n</script>\n<template><div style="gap: var(--gap-s); color: var(--brand)"><AcButton size="M" label="Go" /><AcButton size="S" /><AcButton size="XL" /><AcChip label="New" /></div></template>\n`],
  React: ['Orders.jsx', `import { AcButton, AcChip } from '@acme/ui';\nexport const Orders = () => <div style={{ gap: 'var(--gap-s)', color: 'var(--brand)' }}><AcButton size="M" label="Go" /><AcButton size={'S'} /><AcButton size="XL" /><AcChip label="New" /></div>;\n`],
  Angular: ['Orders.component.ts', `import { Component } from '@angular/core';\nimport { AcButtonComponent, AcChipComponent } from '@acme/ui';\n\n@Component({ selector: 'orders-page', imports: [AcButtonComponent, AcChipComponent], template: \`<div style="gap: var(--gap-s); color: var(--brand)"><ac-button size="M" label="Go" /><ac-button [size]="'S'" /><ac-button size="XL" /><ac-chip label="New" /></div>\` })\nexport class OrdersPage {}\n`],
  'Web Components': ['Orders.html', `<div style="gap: var(--gap-s); color: var(--brand)"><ac-button size="M" label="Go"></ac-button><ac-button size="S"></ac-button><ac-button size="XL"></ac-button><ac-chip label="New"></ac-chip></div>\n`],
};
function threeReleases(kind, { files = false } = {}) {
  const { top, dir } = acmeSystem(kind, { config: { products: { Shop: { dir: '../shop' } } } });
  const cut = (v, src) => {
    if (src) put(dir, { ...src, 'package.json': read(dir, 'package.json').replace(/"version": "[^"]+"/, `"version": "${v}"`) });
    if (files) { const r = engine(dir, '--agent-files'); assert.equal(r.code, 0, r.out); git(dir, 'apply', '.design-system-engine-out/handback/agent-files.diff'); }
    git(dir, 'add', '-A'); git(dir, 'commit', '--allow-empty', '-qm', v); git(dir, 'tag', `v${v}`);
  };
  cut('1.0.0');
  const shop = join(top, 'shop');
  put(shop, { 'package.json': { name: 'shop', private: true, dependencies: { '@acme/ui': '1.0.0' } } });
  if (files) install(shop, dir, git(dir, 'ls-files', 'src', 'agent-files', 'package.json').trim().split('\n'));
  const css = (t) => t.replace(':root {\n', ':root {\n  --brand: #7a1fd6;\n');
  cut('1.1.0', sources(kind, { sizes: ['M', 'L', 'S'] }));
  const two = { ...sources(kind, { sizes: ['M', 'L', 'S'] }), ...swap(kind) };
  cut('2.0.0', { ...two, 'src/theme.css': css(two['src/theme.css']) });
  put(dir, KINDS[kind].files(['M', 'L', 'S', 'XL']));
  const [name, text] = PAGE[kind], file = `prototypes/Shop/${name}`;
  put(dir, { [file]: text });
  return { dir, shop, file, text };
}
async function ask(s, more = {}) {
  const cfg = JSON.parse(readFileSync(join(s.dir, 'ds-config.json'), 'utf8')), page = await pageSystem(s.dir, cfg);
  return prototypeNeeds({ ROOT: s.dir, cfg, file: s.file, result: checkPage(s.file, s.text, page), page, text: s.text, ...more });
}
const names = (n, where) => n.needs.filter((x) => x.where === where).map((x) => `${x.kind} ${x.name}${x.from ? ` ${x.from}` : ''}`);

for (const kind of Object.keys(KINDS)) test(`${kind}: each thing a page uses is there, only in a newer release, or in none`, async () => {
  const s = threeReleases(kind), n = await ask(s);
  assert.deepEqual(n.read, { package: '@acme/ui', version: '1.0.0', asked: true, tag: 'v1.0.0' });
  const button = n.needs.find((x) => x.kind === 'component').name, chip = n.needs.filter((x) => x.kind === 'component')[1].name;
  assert.deepEqual(names(n, 'installed'), [`component ${button}`, `option ${button} label`, `option ${button} size="M"`, 'token --gap-s'], JSON.stringify(n.needs));
  assert.deepEqual(names(n, 'newer'), [`component ${chip} v2.0.0`, `option ${button} size="S" v1.1.0`, `option ${chip} label v2.0.0`, 'token --brand v2.0.0']);
  assert.deepEqual(names(n, 'none'), [`option ${button} size="XL"`]);
  assert.equal(n.needs.find((x) => x.where === 'none').unreleased, true);
  assert.deepEqual(n.moveTo, { release: 'v2.0.0' });
  assert.deepEqual(readdirSync(s.shop), ['package.json'], 'nothing is written in the product');
});

test('the files a release carries answer where the system has no tag for it', async () => {
  const s = threeReleases('React', { files: true });
  git(s.dir, 'tag', '-d', 'v1.0.0');
  const n = await ask(s);
  assert.deepEqual(n.read, { package: '@acme/ui', version: '1.0.0', files: true });
  assert.match(needsLines(n).join('\n'), /Shop has @acme\/ui 1\.0\.0 installed\. Read from the files that release carries\./);
  assert.ok(names(n, 'installed').some((x) => / size="M"$/.test(x)), JSON.stringify(n.needs));
  assert.ok(names(n, 'newer').includes('token --brand v2.0.0'));
  assert.equal(n.moveTo?.release, 'v2.0.0');
});

test('a release nothing can be read of is said, never answered with the system as it is today', async () => {
  const s = threeReleases('React');
  for (const t of ['v1.0.0', 'v1.1.0', 'v2.0.0']) git(s.dir, 'tag', '-d', t);
  const n = await ask(s), said = needsLines(n).join('\n');
  assert.deepEqual(n.needs, []);
  assert.match(said, /Shop asks for @acme\/ui 1\.0\.0\. That release carries no files to read, and the system's repository here has no tag for it, so nothing on this page was looked for there\./);
  assert.doesNotMatch(said, /ready to build with|move to/);
  // A product that names no release, and one that links to the system's folder.
  put(s.shop, { 'package.json': { name: 'shop' } });
  assert.match(needsSummary(await ask(s)), /does not say which release of the system it uses/);
  put(s.shop, { 'package.json': { name: 'shop', dependencies: { '@acme/ui': 'file:../system' } } });
  // A folder that is not the system's is no answer either.
  const linked = await ask(s);
  put(s.shop, { 'package.json': { name: 'shop', dependencies: { '@acme/ui': 'file:../elsewhere' } } });
  assert.deepEqual((await ask(s)).read, { unknown: true });
  assert.match(needsLines(linked).join('\n'), /links to the system's own folder[\s\S]*Everything this page uses is there/);
  assert.equal(linked.needs.every((x) => x.where === 'installed'), true);
});

test('the product is the one the prototype names, by its folder or the product that holds it', () => {
  const products = [{ name: 'Shop', dir: '/w/shop' }, { name: 'Till', dir: '/w/shop/till' }, { name: 'all', dir: '/w' }];
  const at = (f) => productFor('/w/system', {}, f, products)?.name ?? null;
  assert.equal(at('prototypes/shop/Orders.vue'), 'Shop');
  assert.equal(at('prototypes/Orders.vue'), null);
  assert.equal(at('prototypes/Archive/Orders.vue'), null);
  assert.equal(at('../shop/prototypes/Orders.vue'), 'Shop');
  assert.equal(at('../shop/till/Orders.vue'), 'Till');
});

test('a handoff that names no product is the page it was', async () => {
  const s = threeReleases('React');
  assert.equal(await ask({ ...s, file: 'prototypes/Orders.jsx' }), null);
  const pkg = handoffPackage({ name: 'Orders', file: 'prototypes/Orders.jsx', at: '2026-01-01T00:00:00.000Z' });
  assert.ok(!('needs' in pkg));
  assert.doesNotMatch(handoffLines(pkg).join('\n'), /can install|move to/);
});

test('an icon is told only where a release\'s icons were read, and a release that drops something says so', async () => {
  const facts = (icons, props = ['size']) => ({ components: [{ names: ['tile'], props: Object.fromEntries(props.map((p) => [p, {}])) }], tokens: new Set(['--a']), icons: icons && new Set(icons) });
  const icon = { kind: 'icon', name: 'icon-chevron-down' }, size = { kind: 'option', name: 'tile size', names: ['Tile'], option: 'size' };
  assert.equal(has(facts(['chevrondown']), icon), true);
  assert.equal(has(facts(null), icon), null);
  const r = await sortNeeds([icon, size], { installed: [facts(['bag'])], newer: [{ name: 'v2', facts: async () => facts(['chevrondown'], []) }] });
  assert.deepEqual(r.needs.map((n) => [n.where, n.from ?? null]), [['newer', 'v2'], ['installed', null]]);
  assert.deepEqual(r.moveTo, { release: 'v2', lost: ['tile size'] });
  assert.equal((await sortNeeds([icon], { installed: [facts(null)] })).needs[0].where, 'unsure');
});

test('the handoff lists them in order, with the release to move to', () => {
  const s = threeReleases('Vue'), r = engine(s.dir, '--prototype', s.file, '--handoff', '--no-browser');
  const at = join(s.dir, 'prototypes/Shop/Orders.handoff.md');
  assert.ok(existsSync(at), r.out);
  assert.match(r.out, /🚚 Shop \(@acme\/ui 1\.0\.0\): 4 of the 9 things this page uses are there, 4 only in a newer release, 1 in none\. Release to move to: v2\.0\.0\./);
  assert.match(readFileSync(at, 'utf8'), /## What Shop can install[\s\S]*Release to move to: v2\.0\.0[\s\S]*In 1\.0\.0, ready to build with[\s\S]*Only in a newer release[\s\S]*size="S"` \(option\): from v1\.1\.0[\s\S]*In no release[\s\S]*size="XL"` \(option\): in the system here, and not released yet/);
});
