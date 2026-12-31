// Whose each file is that uses the system's components, and what an agent is told where there is no product at all.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import { pageFileKinds, ownExamples, examplesFor } from '../lib/page-files.mjs';
import { checkPage, pageSystem, pageContext, pageConventions } from '../lib/page-check.mjs';
import { notShownBeside, pagesToFix } from '../lib/prototype.mjs';
import { tempDir } from './helpers.mjs';

const comp = (n) => `import React from 'react';\nexport function ${n}({ label }: { label?: string }) { return <section>{label}</section>; }\n`;
const use = (n, from, attrs = 'label="A"') => `import React from 'react';\nimport { useSpot } from '../tools/spot';\nimport { ${n} } from '${from}';\nexport default function V() { return <${n} ${attrs} />; }\n`;
function project(more = {}) {
  const root = tempDir('page-files-');
  const files = { 'package.json': JSON.stringify({ name: '@acme/ds', version: '1.0.0', dependencies: { react: '19' } }),
    ...Object.fromEntries(['Shelf', 'Tile', 'Chip'].map((n) => [`src/components/${n}/${n}.tsx`, comp(n)])),
    'src/components/Shelf/Shelf.stories.tsx': use('Shelf', './Shelf', 'label="Story" data-a="1"'),
    'src/components/Tray/parts/Bit.tsx': use('Shelf', '../../Shelf/Shelf', 'label="Inside" data-a="1" data-b="2"'),
    'src/examples/EmptyShelf/preview/Default.tsx': use('Shelf', '../../../components/Shelf/Shelf', 'label="Example"'), ...more };
  for (const [f, t] of Object.entries(files)) { mkdirSync(dirname(join(root, f)), { recursive: true }); writeFileSync(join(root, f), t); }
  return root;
}

test('a file is a product\'s page, the system\'s example, a story or its own inside', () => {
  const at = ['src/components/Shelf/Shelf.tsx', 'src/components/Tile/Tile.tsx', 'src/components/Chip/Chip.tsx'];
  const files = [...at, 'src/components/Shelf/Shelf.stories.tsx', 'src/components/Shelf/Row.tsx', 'src/components/Tray/Tray.tsx', 'src/internal/Box.tsx', 'src/examples/Empty/A.tsx', 'src/examples/Empty/A.stories.tsx', 'docs/shelf.mdx', 'src/views/Home.tsx', '../shop/src/App.tsx'].map((file) => ({ file }));
  const kinds = pageFileKinds(files, at.map((f) => join('/acme', f)), { ROOT: '/acme' });
  assert.deepEqual(files.map((f) => kinds.get(f)), ['system', 'system', 'system', 'story', 'system', 'system', 'system', 'example', 'example', 'story', 'product', 'product']);
  assert.deepEqual(ownExamples(files, kinds), [{ name: 'Empty', files: ['src/examples/Empty/A.tsx', 'src/examples/Empty/A.stories.tsx'] }]);
  // Components at the top of the source, with no folder of their own: a page beside them is still a page.
  const flat = [{ file: 'src/Shelf.tsx' }, { file: 'src/views/Home.tsx' }];
  assert.deepEqual([...pageFileKinds(flat, ['/acme/src/Shelf.tsx'], { ROOT: '/acme' }).values()], ['system', 'product']);
});

test('an example is near a request that says its name, in any number', () => {
  const all = [{ name: 'EmptyState', files: [] }, { name: 'DeleteAndRemove', files: [] }];
  assert.deepEqual(examplesFor(all, ['a list of shelves', 'Empty states (patterns)']).map((e) => e.name), ['EmptyState']);
  assert.deepEqual(examplesFor(all, ['a list']), []);
});

test('with no product the engine says so, and shows each component as the system\'s own example writes it', async () => {
  const root = project(), page = await pageSystem(root, {}), ctx = await pageContext(root, {}, page);
  assert.equal(page.seen.product, 0);
  assert.match(page.firstUse[Object.keys(page.firstUse).find((n) => /shelf/i.test(n))].code, /Example/);
  const said = ctx.sources.map((s) => s.what);
  assert.ok(said.includes('no product') && !said.includes('the product'), said.join());
  const how = pageConventions(page, { cmd: 'x' }).join('\n');
  assert.match(how, /there is no product here to follow/); assert.doesNotMatch(how, /useSpot/, 'the inside of the system is not what a page imports');
});

test('with a product its pages come first', async () => {
  const root = project({ 'src/views/Home.tsx': use('Shelf', '../components/Shelf/Shelf', 'label="Page"') }), page = await pageSystem(root, {}), ctx = await pageContext(root, {}, page);
  assert.equal(page.seen.product, 1);
  assert.match(Object.values(page.firstUse)[0].code, /Page/);
  assert.match(ctx.sources.find((s) => s.what === 'the product').detail, /^1 page/);
  assert.match(pageConventions(page, { cmd: 'x' }).join('\n'), /as the product's own pages are[\s\S]*useSpot/);
});

test('an app\'s shell and the code that ties a component to its design are no page', async () => {
  const root = project({ 'src/App.tsx': "export default function App() { return <div id=\"app\" />; }\n", 'src/links/Shelf.figma.tsx': use('Shelf', '../components/Shelf/Shelf') });
  assert.equal((await pageSystem(root, {})).seen.product, 0);
});

test('a system with nothing but its code answers a request at once, without waiting for the whole audit', () => {
  const root = project({ 'ds-config.json': '{}' }), CLI = join(dirname(fileURLToPath(import.meta.url)), '..', 'lib', 'prototype.mjs');
  const said = execFileSync(process.execPath, [CLI, '--prototype', '--catalog', '--for', 'a page that shows a shelf'], { cwd: root, encoding: 'utf8', timeout: 60000 });
  assert.match(said, /no product: nothing here makes a page/); assert.match(said, /comes from the cards alone/); assert.match(said, /EmptyShelf/);
  assert.ok(!existsSync(join(root, 'contracts', 'catalog.json')));
});

test('components of one name in two folders are each on offer, by the folder that tells them apart', async () => {
  const vue = (t) => `<template>${t}</template>\n<script setup>\ndefineProps({ label: String });\n</script>\n`;
  const root = tempDir('page-same-name-');
  for (const [f, t] of Object.entries({ 'package.json': JSON.stringify({ name: '@acme/ds', dependencies: { vue: '3' } }), 'src/components/buttons/Primary.vue': vue('<button class="b">{{ label }}</button>'),
    'src/components/tabs/Primary.vue': vue('<div class="t">{{ label }}</div>'), 'src/site/components/buttons/Primary.vue': vue('<button class="s">{{ label }}</button>'), 'src/components/tiles/Tile.vue': vue('<div class="tile">{{ label }}</div>'),
    'src/components/fields/TextArea.vue': vue('<component :is="base">{{ label }}</component>') })) { mkdirSync(dirname(join(root, f)), { recursive: true }); writeFileSync(join(root, f), t); }
  const page = await pageSystem(root, {});
  assert.deepEqual(Object.fromEntries(Object.entries(page.components).map(([n, c]) => [n, c.file])), { ButtonsPrimary: 'src/components/buttons/Primary.vue', SiteButtonsPrimary: 'src/site/components/buttons/Primary.vue',
    TabsPrimary: 'src/components/tabs/Primary.vue', TextArea: 'src/components/fields/TextArea.vue', Tile: 'src/components/tiles/Tile.vue' });
  assert.equal(page.components.TabsPrimary.tag, 'TabsPrimary');
  // React's own folder index, which hands the component on, is not a second one; another version in a folder of its own is.
  const { apartByFolder, codeComponents } = await import('../lib/component-source.mjs');
  const react = project({ 'src/components/Tile/index.tsx': comp('Tile'), 'src/components/Tile/next/Tile.tsx': comp('Tile') });
  assert.deepEqual(apartByFolder(codeComponents(react)).map((k) => [k.name, k.file]).filter(([n]) => /Tile/.test(n)), [['Tile', 'src/components/Tile/Tile.tsx'], ['NextTile', 'src/components/Tile/next/Tile.tsx']]);
});

test('widths of one name are told apart by their size, so no picture is saved over another', async () => {
  const { screenWidths, widthSaid } = await import('../lib/prototype-render.mjs');
  const w = screenWidths([{ name: 'minWidth', px: 360 }, { name: 'minWidth', px: 768 }, { name: 'Wide', px: 1280 }]);
  assert.deepEqual(w.map((x) => x.name), ['360px', '768px', 'Wide']);
  assert.deepEqual(w.map(widthSaid), ['360px', '768px', 'Wide (1280px)']);
});

test('a page led by the title in its header\'s own object is not told it has no heading', async () => {
  const { habitFindings } = await import('../lib/page-quality.mjs');
  const sections = Array.from({ length: 3 }, () => ({ name: 'Section', attrs: {}, children: [] }));
  const flat = (attrs) => habitFindings({ name: null, tag: 'main', attrs: {}, children: [{ name: 'Template', attrs, children: sections }] }).some((f) => /no heading/.test(f.message));
  assert.equal(flat({}), true); assert.equal(flat({ headerParams: 'headerParams' }), false);
});

test('a required event given is given, a link inside takes its address, and what a component sets itself is not asked for', async () => {
  const root = project({
    'src/components/Tick/Tick.tsx': `import React from 'react';\nexport interface TickProps { label: string; onSelect: () => void }\nexport function Tick({ label, onSelect }: TickProps) { return <button onClick={onSelect}>{label}</button>; }\n`,
    'src/components/Way/Way.tsx': `import React from 'react';\nimport Link, { LinkProps } from './Link';\nexport type WayProps = LinkProps & { large?: boolean; tabIndex?: number };\nexport function Way({ large = false, tabIndex, ...rest }: WayProps) { const linkProps = rest as LinkProps; return <Link {...linkProps} tabIndex={tabIndex} />; }\n`,
    'src/components/Way/Link.tsx': `import React from 'react';\nexport type LinkProps = { href?: string };\nexport default function Link(props: LinkProps) { return <a {...props} />; }\n`,
    'src/components/Entry/Entry.tsx': `import React from 'react';\nconst inputProps = ({ shared }) => ({ ...shared });\nexport interface EntryProps extends React.InputHTMLAttributes<HTMLInputElement> { label: string }\nexport function Entry({ label, ...rest }: EntryProps) { const shared = { title: label, ...rest }; return <input {...inputProps({\n  shared,\n})} />; }\n`,
    'src/components/Hold/Hold.tsx': `import React from 'react';\nexport interface HoldProps { open?: boolean; onToggle: () => void }\nexport function Hold({ open = false, ...rest }: HoldProps) { const flip = () => {}; return <Inner {...rest} onToggle={flip} />; }\n`,
  });
  const { checkPage } = await import('../lib/page-check.mjs');
  const sys = await pageSystem(root, {}, { components: {} });
  const said = (tag, dir = tag.match(/\w+/)[0]) => checkPage('prototypes/P.jsx', `import { ${dir} } from '../src/components/${dir}/${dir}';\nexport default function P() { const all = {}; return ${tag}; }\n`, sys, {}).findings.filter((f) => f.level === 'error').map((f) => f.message);
  assert.deepEqual(said('<Tick label="Pick" onSelect={() => {}} />'), []);
  assert.deepEqual(said('<Tick label="Pick" />'), ['Tick needs "onSelect" (required)']);
  assert.deepEqual(said('<Tick label="Pick" {...all} />'), [], 'what a spread holds is not known');
  assert.deepEqual(said('<Way href="#bills" large tabIndex={0} />'), []);
  assert.match(said('<Way hrf="#bills" />')[0], /has no prop "hrf"/);
  assert.match(said('<Tick label="Pick" onSelect={() => {}} href="#x" />')[0], /has no prop "href"/, 'only where the rest is handed on');
  assert.deepEqual(said('<Entry label="Email" autoComplete="username" />'), [], 'the rest gathered into an object first');
  assert.deepEqual(said('<Hold open />'), [], 'it gives its own onToggle to what it draws');
});

test('a page may show another one in a state, and what that one writes of its own is still said', async () => {
  const root = project();
  const { checkPage } = await import('../lib/page-check.mjs');
  mkdirSync(join(root, 'prototypes'), { recursive: true });
  const write = (body) => writeFileSync(join(root, 'prototypes', 'Orders.jsx'), `import { Tile } from '../src/components/Tile/Tile';\nexport default function Orders({ empty }) { return ${body}; }\n`);
  const sys = await pageSystem(root, {}, { components: {} });
  const run = () => checkPage('prototypes/OrdersEmpty.jsx', "import Orders from './Orders';\nexport default function OrdersEmpty() { return <Orders empty />; }\n", sys, {});
  write('<Tile label="None yet" />');
  assert.deepEqual(run().findings.filter((f) => f.level === 'error'), []);
  assert.deepEqual(run().used, { Tile: 1 });
  write('<Tile colour="red" />');
  assert.match(run().findings.filter((f) => f.level === 'error')[0].message, /prototypes\/Orders\.jsx:2 {2}Tile has no prop "colour"/);
  assert.equal(pagesToFix('prototypes/OrdersEmpty.jsx', run().findings), 'prototypes/Orders.jsx', 'the page with the error is the one to fix');
  assert.equal(pagesToFix('prototypes/OrdersEmpty.jsx', [{ level: 'error', message: 'Tile has no prop "colour"' }]), 'prototypes/OrdersEmpty.jsx');
});

test('what a prop is given to draw is read like the rest of the page, and the system\'s own icons are its own', async () => {
  const root = project(), page = await pageSystem(root, {});
  const text = `import { Shelf } from '../src/components/Shelf/Shelf';
import { Search } from '@acme/icons-react';
import { Search as Lens } from 'other-icons';
export default function Orders() { return (
  <main><Shelf label="Orders" render={({ rows }) => (
    <div data-gap="an empty state" data-gap-part="p" data-searched="the catalog" data-why="none fits">
      <Search />
      <h1 style={{ color: 'red' }}>None</h1><Lens />
    </div>)} /></main>); }`;
  const r = checkPage('prototypes/Orders.jsx', text, page, {});
  assert.deepEqual(r.gaps.map((g) => g.need), ['an empty state']);
  const said = r.findings.filter((f) => f.level === 'error').map((f) => `${f.line} ${f.message}`);
  assert.ok(said.some((m) => /^8 <h1> is the page's own element/.test(m)) && said.some((m) => /^8 <Lens> is a component of its own/.test(m)), said.join('\n'));
  assert.ok(!said.some((m) => /<Search>/.test(m)), said.join('\n'));
});

test('a page shown in another state is its own, in its file or beside it, and that state is not owed again', async () => {
  const root = project(), page = await pageSystem(root, {});
  const text = `import { Shelf } from '../src/components/Shelf/Shelf';
export default function Orders({ empty = false }) { return (<main><Shelf label={empty ? 'None' : 'Orders'} /></main>); }
export const Empty = () => <Orders empty />;
export const Other = () => <Invoices empty />;`;
  const said = checkPage('prototypes/Orders.jsx', text, page, {}).findings.filter((f) => f.level === 'error').map((f) => f.message);
  assert.equal(said.length, 1, said.join('\n')); assert.match(said[0], /<Invoices>/);
  mkdirSync(join(root, 'prototypes'), { recursive: true });
  const at = join(root, 'prototypes', 'SignIn.jsx'), owed = [{ kind: 'error' }, { kind: 'loading' }];
  assert.equal(notShownBeside(at, owed).length, 2);
  writeFileSync(join(root, 'prototypes', 'SignInWrongPassword.jsx'), 'export default () => null;');
  assert.deepEqual(notShownBeside(at, owed).map((o) => o.kind), ['loading']);
  writeFileSync(join(root, 'prototypes', 'Waiting.jsx'), "import SignIn from './SignIn'; export default () => <SignIn loading />;");
  assert.deepEqual(notShownBeside(at, owed), []);
});
