// How much of each product's code the usage counts were read from (files-read.mjs): the files read and not read, by
// product and by cause, each with what fixes it, in React, Vue, Angular, Lit and plain custom elements alike. A file
// left out used to be dropped in silence, so a count that missed half a product looked like one that saw it all.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { productFiles, usageMap, usageLines } from '../lib/usage-map.mjs';
import { CAUSES, readingOf, readingIn, readingLines, readingSummary, readingData, productReading } from '../lib/files-read.mjs';
import { answer, answerLines } from '../lib/query.mjs';
import { buildSummary } from '../lib/next-step.mjs';
import { bareEnv, budget, fixtureProject, tempDir } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const put = (dir, files) => { for (const [f, text] of Object.entries(files)) { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), text); } return dir; };

// One invented system, Acme, with a component in each framework.
const SYSTEM = {
  'package.json': JSON.stringify({ name: '@acme/ds', source: 'src/index.ts' }),
  'src/Button.tsx': 'export function Button(props) { return <button className="acme-btn" {...props} />; }',
  'src/components/AcmeTag.vue': '<template><span class="acme-tag"><slot/></span></template>',
  'src/menu.component.ts': "import { Component } from '@angular/core';\n@Component({ selector: 'acme-menu', standalone: true, template: '<ng-content></ng-content>' })\nexport class AcmeMenuComponent {}",
  'src/acme-switch.ts': "class AcmeSwitch extends HTMLElement {}\ncustomElements.define('acme-switch', AcmeSwitch);",
  'src/index.ts': "export { Button } from './Button';\nexport { default as Tag } from './components/AcmeTag.vue';\nexport { AcmeMenuComponent } from './menu.component';\n",
};
const DEFINED = { button: 'src/Button.tsx', tag: 'src/components/AcmeTag.vue', menu: 'src/menu.component.ts', switch: 'src/acme-switch.ts' };
const PKG = JSON.stringify({ name: 'shop', dependencies: { '@acme/ds': '^2.0.0', '@acme/kit': '^1.0.0' } });
const walk = (files, { cfg = {}, ...opts } = {}) => {
  const dir = put(tempDir('read-'), { ...SYSTEM, 'apps/shop/package.json': PKG, 'apps/shop/tsconfig.json': '{}', ...files });
  return productFiles(dir, { paths: { plugins: ['shop'] }, ...cfg }, { systemFiles: Object.values(DEFINED), definedIn: DEFINED, ...opts });
};
const shopOf = (files, opts) => readingOf(walk(files, opts)).products.find((p) => p.name === 'Shop');

// The same file in each framework, drawing the system's component it takes from `spec`.
const FRAMEWORKS = {
  React: { file: 'apps/shop/src/Page.tsx', of: (spec) => `import { Button } from '${spec}';\nexport const Page = () => <Button>Buy</Button>;\n` },
  Vue: { file: 'apps/shop/src/Page.vue', of: (spec) => `<script setup>\nimport { Tag } from '${spec}';\n</script>\n<template><Tag>New</Tag></template>\n` },
  Angular: { file: 'apps/shop/src/page.component.ts', of: (spec) => `import { Component } from '@angular/core';\nimport { AcmeMenuComponent } from '${spec}';\n@Component({ selector: 'app-page', standalone: true, imports: [AcmeMenuComponent], template: '<acme-menu>Main</acme-menu>' })\nexport class PageComponent {}\n` },
  // A tag no file here declares, brought in by an import: only that import could say whose it is.
  Lit: { file: 'apps/shop/src/page.ts', of: (spec) => `import { LitElement, html } from 'lit';\nimport '${spec}';\nexport class ShopPage extends LitElement { render() { return html\`<shop-panel></shop-panel>\`; } }\n` },
  'plain custom elements': { file: 'apps/shop/src/page.js', of: (spec) => `import '${spec}';\ndocument.body.innerHTML = '<shop-panel></shop-panel>';\n` },
  'a plain custom element class': { file: 'apps/shop/src/page-element.js', of: (spec) => `import '${spec}';\nclass ShopPage extends HTMLElement { connectedCallback() { this.innerHTML = \`<shop-panel></shop-panel>\`; } }\ncustomElements.define('shop-page', ShopPage);\n` },
};

for (const [name, { file, of }] of Object.entries(FRAMEWORKS)) {
  test(`${name}: a file whose imports lead somewhere is read, and one whose imports do not says why and what fixes it`, () => {
    const cause = (spec, more = {}) => {
      const p = shopOf({ [file]: of(spec), ...more });
      assert.equal(p.read + p.unread, 1, `${name} ${spec}: the file is counted once`);
      return p.unread ? p.causes.map((c) => [c.cause, c.files, c.fixes.map((x) => x.fix), c.fixes[0].where]) : 'read';
    };
    assert.equal(cause('@acme/ds'), 'read', 'the system\'s package');
    assert.deepEqual(cause('@ui/parts'), [['alias', 1, ['Add `@ui/parts` to `paths` in `apps/shop/tsconfig.json`, or list it in `package.json` if it is a package'], [file]]]);
    assert.deepEqual(cause('@/parts'), [['alias', 1, ['Add `@` to `paths` in `apps/shop/tsconfig.json`, or list it in `package.json` if it is a package'], [file]]], 'the alias taken for src when nothing says so');
    assert.deepEqual(cause('@acme/kit'), [['package', 1, ['Install the packages of `apps/shop/package.json`: `@acme/kit`'], [file]]]);
    assert.deepEqual(cause('./gone'), [['missing', 1, ['Correct the import, or make the file it names: `./gone`'], [file]]]);
    // The setting or the package put in place, as the fix says: the same file is read.
    const parts = { 'apps/shop/src/ui/parts.ts': "export { Button, Tag, AcmeMenuComponent } from '@acme/ds';\n" };
    assert.equal(cause('@ui/parts', { ...parts, 'apps/shop/tsconfig.json': JSON.stringify({ compilerOptions: { baseUrl: '.', paths: { '@ui/*': ['src/ui/*'] } } }) }), 'read', 'the alias added');
    assert.equal(cause('@acme/kit', { 'apps/shop/node_modules/@acme/kit/package.json': JSON.stringify({ name: '@acme/kit', version: '1.0.0', main: 'index.js' }), 'apps/shop/node_modules/@acme/kit/index.js': '' }), 'read', 'the package installed');
  });
}

test('a way of writing the engine does not read is said, with what to write instead, in each framework', () => {
  const NG = (meta, more = '') => `import { Component } from '@angular/core';\n${more}@Component({ selector: 'app-x', standalone: true, ${meta} })\nexport class XComponent {}\n`;
  const fixes = {
    'apps/shop/src/Old.js': ["import { Button } from '@acme/ds';\nexport const A = () => <Button>Go</Button>;\n", /Rename each `\.js` file/],
    'apps/shop/src/calls.js': ["import { createElement } from 'react';\nimport { Button } from '@acme/ds';\nexport const A = () => createElement(Button, null);\n", /Write the components as tags/],
    'apps/shop/src/calls.ts': ["import { h } from 'vue';\nimport { Tag } from '@acme/ds';\nexport const A = () => h(Tag);\n", /Write the components as tags/],
    'apps/shop/src/Pug.vue': ["<script setup>\nimport { Tag } from '@acme/ds';\n</script>\n<template lang=\"pug\">\nTag New\n</template>\n", /not in another template language/],
    'apps/shop/src/Apart.vue': ["<script setup>\nimport { Tag } from '@acme/ds';\n</script>\n<template src=\"./apart.html\"></template>\n", /inside the component's own file/],
    'apps/shop/src/named.component.ts': [NG('template: PAGE', "import { PAGE } from './page-text';\n"), /name its file in `templateUrl`/],
    'apps/shop/src/spread.component.ts': [NG("imports: [...SHARED], template: '<acme-menu></acme-menu>'", "import { SHARED } from './shared';\n"), /Name each component in `imports`/],
    'apps/shop/src/made.js': ["import '@acme/ds';\ndocument.body.append(document.createElement('acme-switch'));\n", /Write the tag as markup/],
    'apps/shop/src/quoted.js': ["import '@acme/ds';\nclass ShopPage extends HTMLElement { connectedCallback() { this.innerHTML = '<acme-switch label=\"On\"></acme-switch>'; } }\ncustomElements.define('shop-page', ShopPage);\n", /in a template string/],
    'apps/shop/views/page.hbs': ['<main><acme-switch></acme-switch></main>', /not in another template language/],
  };
  for (const [file, [text, says]] of Object.entries(fixes)) {
    const p = shopOf({ [file]: text });
    assert.deepEqual([p?.unread, p?.causes[0]?.cause, p?.causes[0]?.fixes[0].where], [1, 'syntax', [file]], file);
    assert.match(p.causes[0].fixes[0].fix, says, file);
  }
  // A tag the system never declared, made by a script or written in a template language, is nobody's use.
  assert.equal(readingOf(walk({ 'apps/shop/src/made.js': "document.createElement('shop-row');", 'apps/shop/views/page.hbs': '<shop-row></shop-row>' }))?.products.find((p) => p.name === 'Shop'), undefined);
});

test('a file that cannot be opened and one past what a run walks are counted, each with its setting', () => {
  const page = FRAMEWORKS.React.of('@acme/ds');
  const locked = shopOf({ 'apps/shop/src/Page.tsx': page, 'apps/shop/src/Locked.tsx': page }, { read: (p) => { if (/Locked/.test(p)) throw Object.assign(new Error('no'), { code: 'EACCES' }); return readFileSync(p, 'utf8'); } });
  assert.deepEqual([locked.read, locked.unread, locked.causes[0].cause], [1, 1, 'unopened']);
  assert.match(locked.causes[0].fixes[0].fix, /`apps\/shop\/src\/Locked\.tsx`/, 'the file is named');

  const deep = 'apps/shop/src/a/b/c/d/e/f/g/h/i/Deep.tsx';
  const limited = shopOf({ 'apps/shop/src/Page.tsx': page, [deep]: page });
  assert.deepEqual([limited.read, limited.unread, limited.causes[0].cause, limited.causes[0].fixes[0].where], [1, 1, 'limit', [deep]]);
  const need = Number(/`usage\.depth` to (\d+) in `ds-config\.json`/.exec(limited.causes[0].fixes[0].fix)?.[1]);
  assert.ok(need > 8, limited.causes[0].fixes[0].fix);
  assert.equal(shopOf({ 'apps/shop/src/Page.tsx': page, [deep]: page }, { cfg: { usage: { depth: need } } }).unread, 0, 'the setting it names takes the file in');

  const many = Object.fromEntries(Array.from({ length: 6 }, (_, i) => [`apps/shop/src/p${i}/Page.tsx`, page]));
  const few = readingOf(walk(many, { cfg: { usage: { files: 3 } } }));
  assert.ok(few.unread > 0, 'past the number of files');
  assert.match(JSON.stringify(few.products), /`usage\.files` to 1000 in `ds-config\.json`/);
  assert.equal(readingOf(walk(many, { cfg: { usage: { files: 1000 } } })).unread, 0);
});

test('one use that could not be followed in a file otherwise read stays a use not followed, never a file not read', () => {
  const files = walk({ 'apps/shop/src/Page.tsx': "import { Button } from '@acme/ds';\nimport { Chip } from '@ui/chip';\nexport const Page = () => <Button><Chip /></Button>;\n" });
  const reading = readingOf(files);
  assert.equal(reading.unread, 0);
  assert.deepEqual(files.find((f) => /Page/.test(f.file)).links.unfollowed.map((x) => x.local), ['Chip']);
});

test('what cannot use a component, a test, a prototype and a framework\'s own package are never counted as not read', () => {
  const page = FRAMEWORKS.React.of('@ui/x');
  const reading = readingOf(walk({
    'apps/shop/src/money.js': 'export const price = (n) => n.toFixed(2);',
    'apps/shop/src/Page.test.tsx': page, 'apps/shop/src/Page.stories.js': page, 'prototypes/pay/Page.tsx': page,
    'apps/shop/src/Route.tsx': "import { Link } from 'react-router-dom';\nexport const R = () => <Link to=\"/\">Home</Link>;\n",
  }));
  assert.equal(reading.unread, 0);
  assert.deepEqual(reading.products.filter((p) => !p.own).map((p) => [p.name, p.read]), [['Shop', 1]]);
  assert.equal(readingOf([]), null, 'nothing to count');
});

const mixed = () => walk({
  'apps/shop/src/Page.tsx': FRAMEWORKS.React.of('@acme/ds'),
  'apps/shop/src/Cart.tsx': FRAMEWORKS.React.of('@ui/button'), 'apps/shop/src/Pay.tsx': FRAMEWORKS.React.of('@ui/card'),
  'apps/shop/src/Kit.tsx': FRAMEWORKS.React.of('@acme/kit'),
  'apps/blog/package.json': JSON.stringify({ name: 'blog' }), 'apps/blog/src/Post.vue': FRAMEWORKS.Vue.of('@acme/ds'),
}, { cfg: { paths: { plugins: ['shop', 'blog'] } } });

test('the count is said by product and cause, most files first, in the terminal, the summary and beside each component', () => {
  const files = mixed(), reading = readingOf(files);
  const shop = reading.products.find((p) => p.name === 'Shop');
  assert.deepEqual(shop.causes.map((c) => [c.cause, c.says, c.files]), [['alias', CAUSES.alias, 2], ['package', CAUSES.package, 1]]);
  assert.match(shop.causes[0].fixes[0].fix, /^Add `@ui\/\*` to `paths`/, 'one alias, not one a file');
  assert.deepEqual([productReading(shop), productReading(reading.products.find((p) => p.name === 'Blog'))], ['1 of 4 files read', 'its 1 file read']);
  assert.deepEqual([readingIn(reading, 'apps/shop').unread, readingIn(reading, 'apps/blog/').unread, readingIn(reading, 'apps/none')], [3, 0, null]);

  const lines = readingLines(reading).join('\n');
  assert.match(lines, /⚠️ {2}Files read for the usage counts: \d+ of \d+\. 3 not read/);
  assert.match(lines, /`unreadFilesStrict: true`/, 'how to make it stop the run');
  assert.match(lines, /Shop: 1 of 4 files read\n {5}· A path alias the settings lack \(2 files\)\n {9}Add `@ui\/\*`.*\n {9}in apps\/shop\/src\/Cart\.tsx, apps\/shop\/src\/Pay\.tsx/);
  assert.match(readingLines(reading, { strict: true })[0], /^❌/);
  assert.deepEqual(readingLines(readingOf(walk({ 'apps/shop/src/Page.tsx': FRAMEWORKS.React.of('@acme/ds') }))).length, 1, 'one line when every file was read');

  const summary = readingSummary(reading).join('\n');
  assert.match(summary, /- Shop: 1 of 4 files read/);
  assert.match(summary, /Install the packages of `apps\/shop\/package\.json`: `@acme\/kit`/);
  assert.match(readingSummary(reading, { most: 1 }).at(-1), /more, in the full report/);

  const u = usageMap(Object.keys(DEFINED), { files, definedIn: DEFINED });
  assert.match(usageLines(u.button, { reading }).join('\n'), /files read: .*Shop 1 of 4.*3 not read, so this may miss a use/);
  const catalog = { filesRead: readingData(reading), components: { button: { selector: '.acme-btn', props: {}, livesIn: u.button } } };
  assert.equal(catalog.filesRead.items, undefined, 'the data holds no file by file list');
  assert.match(answerLines(answer('button', { catalog })).join('\n'), /lives in: Shop.*\n {2}files read: .*Shop 1 of 4/);
});

test('the summary says files went unread only when that alone fails the run', () => {
  const pass = [{ name: 'Tokens', pass: true }], fail = [{ name: 'Tokens', pass: false }];
  assert.match(buildSummary({ verdict: 'failed', gates: pass, next: 'NEXT: x', unread: 3 }), /\*\*Files went unread\.\*\* 3 of the files/);
  assert.match(buildSummary({ verdict: 'failed', gates: fail, next: 'NEXT: x', unread: 3 }), /\*\*Not in parity\.\*\*/);
  assert.doesNotMatch(buildSummary({ verdict: 'pass', gates: pass, next: 'NEXT: x' }), /unread/);
});

test('a run says what went unread and still passes, and fails on it only where the team set unreadFilesStrict', { timeout: budget(240000) }, () => {
  const dir = fixtureProject(join(ENGINE, 'test', 'fixtures', 'tidepool-figma'), 'read-run-');
  put(dir, { 'apps/shop/package.json': PKG, 'apps/shop/tsconfig.json': '{}', 'apps/shop/src/Page.tsx': FRAMEWORKS.React.of('@ui/button') });
  const cfgFile = join(dir, 'ds-config.json'), cfg = JSON.parse(readFileSync(cfgFile, 'utf8'));
  const set = (more) => writeFileSync(cfgFile, JSON.stringify({ ...cfg, pluginDirs: { shop: 'apps/shop' }, ...more }));
  const env = { ...bareEnv(), NO_COLOR: '1', FORCE_COLOR: '0', CI: '1' };
  const run = (...args) => { const r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), ...args], { cwd: dir, encoding: 'utf8', env, timeout: budget(120000) }); return { code: r.status, out: r.stdout + r.stderr }; };
  set({ unreadFilesStrict: true });
  // Everything else this project has is accepted first, so what is left to fail is the unread file alone.
  const wrote = run('--baseline');
  assert.equal(wrote.code, 0, `accepting debt is never failed by it\n${wrote.out.slice(-1500)}`);
  const strict = run();
  assert.equal(strict.code, 1, strict.out.slice(-1500));
  assert.match(strict.out, /❌ Files read for the usage counts: .* 1 not read/);
  assert.match(strict.out, /AUDIT FAILED - files went unread/);
  assert.match(strict.out, /NEXT: tell the user which files went unread/);
  set({});
  const plain = run();
  assert.equal(plain.code, 0, plain.out.slice(-1500));
  assert.match(plain.out, /⚠️ {2}Files read for the usage counts: .* 1 not read/);
  assert.match(plain.out, /Add `@ui\/button` to `paths` in `apps\/shop\/tsconfig\.json`/);
  const summary = join(dir, '.design-system-engine-out', 'SUMMARY.md');
  assert.ok(existsSync(summary) && /\*\*Files read for the usage counts\*\*/.test(readFileSync(summary, 'utf8')), 'the summary says it too');
});
