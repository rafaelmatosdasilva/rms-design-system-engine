// A component whose stories are not beside its code, drawn with what its built Storybook puts in it (built-stories.mjs):
// an invented library as a package publishes it, and a page that answers as a built Storybook does.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { builtStories } from '../lib/built-stories.mjs';
import { renderedLit } from '../lib/lit-harness.mjs';
import { findChrome } from '../lib/cdp.mjs';
import { budget, tempDir } from './helpers.mjs';

const TOOLS = join(dirname(fileURLToPath(import.meta.url)), '.lit-tools', 'node_modules');
const CHROME = findChrome({ playwright: true });
const NO_CHROME = CHROME && typeof WebSocket !== 'undefined' ? false : 'no Chrome';
const READY = !NO_CHROME && existsSync(join(TOOLS, 'vite')) && existsSync(join(TOOLS, 'lit')) ? false : 'no Chrome, or no Lit build tools (npm ci --prefix test/.lit-tools)';

const STORIES = {
  'shelf--default': '<acme-shelf label="New books" class="demo" onclick="x()"><acme-book name="One"></acme-book><!--lit--><acme-book name="Two"></acme-book></acme-shelf>',
  'panel--closed': '<acme-panel></acme-panel>',
  'panel--open': '<acme-panel open><p>Your order is on its way</p></acme-panel>',
};
const storybook = (root) => {
  const dir = join(root, 'storybook-static'); mkdirSync(dir, { recursive: true });
  const entry = (id, title, name) => [id, { id, title, name, type: 'story', importPath: './src/' + title + '.stories.js' }];
  writeFileSync(join(dir, 'index.json'), JSON.stringify({ v: 5, entries: Object.fromEntries([entry('shelf--default', 'Shelf', 'Default'), entry('panel--closed', 'Panel', 'Closed'), entry('panel--open', 'Panel', 'Open')]) }));
  writeFileSync(join(dir, 'iframe.html'), `<!doctype html><div id="storybook-root"></div><script>document.getElementById('storybook-root').innerHTML = (${JSON.stringify(STORIES)})[new URLSearchParams(location.search).get('id')] || ''</script>`);
};
const GROUPS = [{ name: 'shelf', tag: 'acme-shelf' }, { name: 'panel', tag: 'acme-panel' }, { name: 'book', tag: 'acme-book' }, { name: 'lamp', tag: 'acme-lamp' }];

test('each component gets what its story writes, the first that shows something, and one with no story is read in another’s', { skip: NO_CHROME, timeout: budget(120000) }, async () => {
  const root = tempDir('built-stories-'); storybook(root);
  const r = await builtStories(root, {}, GROUPS);
  assert.deepEqual(r.shelf.attrs, { label: 'New books' }, 'no class, and nothing that runs');
  assert.equal(r.shelf.html, '<acme-book name="One"></acme-book><acme-book name="Two"></acme-book>');
  assert.deepEqual([r.panel.attrs, r.panel.html], [{ open: '' }, '<p>Your order is on its way</p>']);
  assert.deepEqual([r.book.attrs, r.book.round], [{ name: 'One' }, [['acme-shelf', [['label', 'New books']]]]]);
  assert.equal(r.lamp, undefined, 'a component in no story is left as it is');
  assert.ok(existsSync(join(root, '.design-system-engine-out', 'built-stories.json')), 'kept, so the next check does not open every story again');
  assert.deepEqual(await builtStories(root, {}, GROUPS, { chromePath: '/nowhere' }), r);
  assert.deepEqual(await builtStories(tempDir('built-none-'), {}, GROUPS), {}, 'a project with no built Storybook');
});

test('a component that shows nothing until it is filled is drawn with its built story’s content', { skip: READY, timeout: budget(180000) }, async () => {
  const root = tempDir('built-drawn-'), at = join(root, 'components'); mkdirSync(at); storybook(root);
  writeFileSync(join(root, 'package.json'), '{"name":"acme","type":"module"}'); symlinkSync(TOOLS, join(root, 'node_modules'), 'dir');
  writeFileSync(join(at, 'book.js'), "import { LitElement, html } from 'lit';\nexport class AcmeBook extends LitElement { static properties = { name: {} }; render() { return html`<b>${this.name}</b>`; } }\ncustomElements.define('acme-book', AcmeBook);\n");
  writeFileSync(join(at, 'shelf.js'), "import { LitElement, html } from 'lit';\nimport './book.js';\nexport class AcmeShelf extends LitElement { static properties = { label: {} }; render() { return html`<ul aria-label=${this.label}><slot></slot></ul>`; } }\ncustomElements.define('acme-shelf', AcmeShelf);\n");
  const r = await renderedLit(root, {}, ['shelf'], { locate: (n) => join(at, n + '.js'), max: 1, playground: { max: 0 } });
  assert.deepEqual(r.failed, [], r.why);
  assert.match(r.markup.shelf, /<b>One<\/b>[\s\S]*<b>Two<\/b>/);
  assert.match(r.markup.shelf, /label="New books"/);
});
