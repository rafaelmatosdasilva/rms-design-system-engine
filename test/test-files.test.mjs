// test-files.mjs: one answer to whether a file is a test, asked by every module that lists components or reads their
// code. A test is neither a component nor a finding, and a component whose name says test stays one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync, readFileSync, readdirSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isTestFile, isTestFolder, isStoryFile } from '../lib/test-files.mjs';
import { tempDir } from './helpers.mjs';

const LIB = join(dirname(fileURLToPath(import.meta.url)), '..', 'lib');
const slash = (p) => p.replace(/\\/g, '/');
const project = (files) => {
  const dir = tempDir('test-files-');
  for (const [f, text] of Object.entries(files)) { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), text); }
  return dir;
};
const CASE = "describe('it', () => { it('opens', () => {}); });\n";

test('a test is known by its name in the usual namings, and by the folder it sits in', () => {
  for (const f of ['Card.test.tsx', 'card.spec.ts', 'card.component.spec.ts', 'Card.cy.tsx', 'card.e2e.ts', 'Card.test.browser.tsx', 'Card.spec.vue', 'Card-test.tsx', 'Card_test.ts', 'Card-spec.js', 'DataTable-tests.jsx',
    'src/card/__tests__/Card.tsx', 'src/__mocks__/card.ts', 'tests/card.js', 'packages/ui/test/setup.ts', 'e2e/card.ts', 'src\\card\\__tests__\\Card.tsx']) assert.equal(isTestFile(f), true, f);
  for (const f of ['Card.tsx', 'Contest.tsx', 'Latest.vue', 'testimonial.ts', 'Attestation.tsx', 'src/testimonials/Card.vue', 'src/contest/Card.tsx', 'Card.stories.tsx', 'inspect.ts', 'special-offer.ts', 'Speed-test.vue']) assert.equal(isTestFile(f), false, f);
  assert.equal(isTestFolder('__tests__'), true); assert.equal(isTestFolder('testimonials'), false);
});

test('a name that can be a component\'s own is a test only when the file holds one', () => {
  const element = "class SpeedTest extends HTMLElement {}\ncustomElements.define('speed-test', SpeedTest);\n";
  for (const f of ['speed-test.ts', 'speed_test.js', 'SpeedTest.tsx', 'test-card.js', 'Test.tsx', 'test.ts', 'product-specs.tsx']) {
    assert.equal(isTestFile(f, { text: element }), false, `${f} is a component`);
    assert.equal(isTestFile(f, { text: CASE }), true, `${f} is a test`);
    assert.equal(isTestFile(f), false, `${f} is not called a test on its name alone`);
  }
  assert.equal(isTestFile('SpeedTest.tsx', { text: "const ok = /a/.test('a'); submit('x');" }), false, 'a pattern tried is no test');
  assert.equal(isTestFile('card-test.ts', { text: "import { fixture } from '@open-wc/testing';" }), true);
  // Read from the disk where the path leads to the file.
  const dir = project({ 'a/card-test.js': CASE, 'a/speed-test.js': element });
  assert.equal(isTestFile(join(dir, 'a/card-test.js')), true);
  assert.equal(isTestFile('a/card-test.js', { root: dir }), true);
  assert.equal(isTestFile(join(dir, 'a/speed-test.js')), false);
});

test('a folder above the project says nothing about its files', () => {
  const root = join(tempDir('test-files-'), 'tests', 'acme');
  assert.equal(isTestFile(join(root, 'src/Card.tsx'), { root }), false);
  assert.equal(isTestFile(join(root, 'src/tests/Card.tsx'), { root }), true);
  assert.equal(isTestFile(join(root, 'src/Card.tsx')), false);
  assert.equal(isTestFile('src/routes/tests/index.tsx', { folders: false }), false);
});

test('a story is known the same way', () => {
  for (const f of ['Card.stories.tsx', 'Card.story.vue', 'Card.stories.mdx', 'Card-story.js', 'Card-stories.tsx']) assert.equal(isStoryFile(f), true, f);
  assert.equal(isStoryFile('success-story.tsx', { text: 'export const SuccessStory = () => <article />;' }), false);
  assert.equal(isStoryFile('card-story.js', { text: "import { storiesOf } from '@storybook/react';" }), true);
});

// One component, one named for a test it runs, and the tests of both, as each framework writes them. Each test holds a
// button with no name and a component of its own.
const BAD = '<button><svg></svg></button>';
const FRAMEWORKS = {
  React: {
    components: { 'src/components/Card/Card.tsx': `export function Card() { return <div className="card">Hi</div>; }`, 'src/components/SpeedTest/SpeedTest.tsx': `export function SpeedTest() { return <div className="speedTest">Hi</div>; }` },
    tests: { 'src/components/Card/Card-test.tsx': `${CASE}export function CardTest() { return <div className="cardTest">${BAD}</div>; }`, 'src/components/Card/__tests__/Holder.tsx': `export function Holder() { return <div className="holder">${BAD}</div>; }`, 'src/components/SpeedTest/SpeedTest.test.tsx': `${CASE}export function Wrap() { return <div className="wrap">${BAD}</div>; }` },
  },
  Vue: {
    components: { 'src/components/Card/Card.vue': '<template><div class="card">Hi</div></template>', 'src/components/SpeedTest/SpeedTest.vue': '<template><div class="speedTest">Hi</div></template>' },
    tests: { 'src/components/Card/__tests__/Holder.vue': `<template><div class="holder">${BAD}</div></template>`, 'src/components/Card/Card-test.js': `${CASE}const t = \`${BAD}\`;`, 'src/components/tests/Wrap.vue': `<template><div class="wrap">${BAD}</div></template>` },
  },
  Angular: {
    components: { 'src/app/card/card.component.ts': "import { Component } from '@angular/core';\n@Component({ selector: 'acme-card', template: `<div class=\"card\">Hi</div>` })\nexport class CardComponent {}", 'src/app/speed-test/speed-test.ts': "import { Component } from '@angular/core';\n@Component({ selector: 'acme-speed-test', template: `<div class=\"speed\">Hi</div>` })\nexport class SpeedTest {}" },
    tests: { 'src/app/card/card.component.spec.ts': `import { Component } from '@angular/core';\n@Component({ selector: 'host-a', template: \`<div class="a">${BAD}</div>\` })\nexport class HostA {}\n${CASE}`, 'src/app/card/card-test.ts': `import { Component } from '@angular/core';\n@Component({ selector: 'host-b', template: \`<div class="b">${BAD}</div>\` })\nexport class HostB {}\n${CASE}`, 'src/app/card/__tests__/host.ts': `import { Component } from '@angular/core';\n@Component({ selector: 'host-c', template: \`<div class="c">${BAD}</div>\` })\nexport class HostC {}` },
  },
  'Web Components': {
    components: { 'src/components/card.js': "import { LitElement, html } from 'lit';\nexport class AcmeCard extends LitElement { render() { return html`<div class=\"card\">Hi</div>`; } }\ncustomElements.define('acme-card', AcmeCard);", 'src/components/speed-test.js': "class SpeedTest extends HTMLElement { connectedCallback() { this.innerHTML = `<div class=\"speed\">Hi</div>`; } }\ncustomElements.define('speed-test', SpeedTest);" },
    tests: { 'src/components/card-test.js': `import { LitElement, html } from 'lit';\nclass HostA extends LitElement { render() { return html\`<div class="a">${BAD}</div>\`; } }\ncustomElements.define('host-a', HostA);\n${CASE}`, 'src/components/card_test.js': `class HostB extends HTMLElement { connectedCallback() { this.innerHTML = \`<div>${BAD}</div>\`; } }\ncustomElements.define('host-b', HostB);\n${CASE}`, 'src/components/__tests__/host.js': `class HostC extends HTMLElement { connectedCallback() { this.innerHTML = \`<div>${BAD}</div>\`; } }\ncustomElements.define('host-c', HostC);` },
  },
};

for (const [name, { components, tests }] of Object.entries(FRAMEWORKS)) {
  test(`${name}: no test is a component, a use, a new component or a finding, and the component named for a test stays`, async () => {
    const ROOT = project({ 'package.json': '{"name":"acme"}', ...components, ...tests });
    const { componentSourceFiles, codeComponents } = await import('../lib/component-source.mjs');
    const rel = (f) => slash(relative(ROOT, f));
    assert.deepEqual(componentSourceFiles(ROOT, {}).map(rel).sort(), Object.keys(components).sort(), 'the component files');
    assert.deepEqual(codeComponents(ROOT, {}).map((c) => slash(c.file)).sort(), Object.keys(components).sort(), 'the components');
    const { staticA11y, projectScriptFiles } = await import('../lib/a11y-static.mjs');
    assert.deepEqual(staticA11y(ROOT).findings.map((f) => f.file), [], 'no finding in a test');
    assert.deepEqual(projectScriptFiles(ROOT).map(rel).filter((f) => f in tests), []);
    const { sourceFiles } = await import('../lib/code-roots.mjs');
    assert.deepEqual(sourceFiles(ROOT, {}).map((f) => f.file).filter((f) => f in tests), []);
    const { productFiles } = await import('../lib/usage-map.mjs');
    const read = productFiles(ROOT, {});
    assert.deepEqual([...read, ...read.missed].map((f) => f.file).filter((f) => f in tests), [], 'no use counted in a test');
    const { definesComponent } = await import('../lib/new-component.mjs');
    for (const [f, text] of Object.entries(tests)) assert.equal(definesComponent(f, text), false, f);
    for (const [f, text] of Object.entries(components)) assert.equal(definesComponent(f, text), true, f);
  });
}

test('a finding planted in a component is still found beside the tests', async () => {
  const ROOT = project({ 'src/components/SpeedTest.tsx': `export const SpeedTest = () => ${BAD};`, 'src/components/SpeedTest-test.tsx': `${CASE}const x = ${BAD};` });
  const { staticA11y } = await import('../lib/a11y-static.mjs');
  assert.deepEqual(staticA11y(ROOT).findings.map((f) => f.file), ['src/components/SpeedTest.tsx']);
});

test('an edit to a test is not checked as the product\'s code, and an edit to a component is', async () => {
  const { editCheckRun } = await import('../lib/edit-check.mjs');
  const ROOT = project({ 'package.json': '{"name":"acme"}', 'src/Card.tsx': '', 'src/Card-test.tsx': '' });
  const run = (f) => editCheckRun({ tool_name: 'Write', tool_input: { file_path: join(ROOT, f), content: `export const X = () => ${BAD};` } }, { root: ROOT, headOf: () => null });
  assert.equal(run('src/Card-test.tsx'), null);
  assert.notEqual(run('src/Card.tsx'), null);
});

test('a commit that only touched a component\'s test says so, whichever way the test is named', async () => {
  const { whereOf, pathKey } = await import('../lib/change-where.mjs');
  const byKey = new Map([[pathKey('src/card/Card.tsx'), 'Card'], [pathKey('src/speed-test/speed-test.ts'), 'speed-test']]);
  for (const path of ['src/card/Card-test.tsx', 'src/card/__tests__/Card-test.tsx', 'src/card/Card.test.tsx']) {
    const [w] = whereOf([{ path, diff: '' }], { byKey });
    assert.equal(w.kind, 'tests', path); assert.deepEqual(w.names, ['Card'], path);
  }
  assert.equal(whereOf([{ path: 'src/speed-test/speed-test.ts', diff: '' }], { byKey })[0].kind, 'code');
});

test('no module keeps a pattern of its own for what a test is', () => {
  const own = [];
  for (const f of readdirSync(LIB).filter((n) => n.endsWith('.mjs') && n !== 'test-files.mjs')) {
    readFileSync(join(LIB, f), 'utf8').split('\n').forEach((l, i) => {
      if (/^\s*\/\//.test(l)) return;
      if (/\\\.\((?:\?:)?(?:[\w?]+\|)*(?:test|spec)(?:\|[\w?]+)*\)\\?[.$]|['"|(]__tests__['"|)]/.test(l) && !/hosts?\b|localhost/.test(l)) own.push(`${f}:${i + 1}`);
    });
  }
  // read-first.mjs takes the word off a file's name to say whose file it is, and asks nothing about tests.
  assert.deepEqual(own.filter((x) => !x.startsWith('read-first.mjs:')), [], 'ask lib/test-files.mjs instead');
});

test('what a story is made with is no component, and a product\'s own stories folder is', () => {
  const at = tempDir('story-helpers-'), put = (f) => { mkdirSync(join(at, f, '..'), { recursive: true }); writeFileSync(join(at, f), 'export {};\n'); return join(at, f); };
  put('tile/tile.stories.ts');
  assert.equal(isStoryFile(put('tile/stories/tile-wrapper.ts')), true);
  assert.equal(isStoryFile(put('app/stories/story-row.ts')), false);
});
