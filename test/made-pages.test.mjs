// made-pages.mjs: a control center or a Storybook build kept in the project is told by what is in it, in any folder, and
// no reader of the team's code counts it. The team's own files beside it are still read.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { madeIn } from '../lib/made-pages.mjs';
import { splitPage } from '../lib/control-center-files.mjs';
import { projectStyleText, staticA11y } from '../lib/a11y-static.mjs';
import { componentSourceFiles } from '../lib/component-source.mjs';
import { tokenFilesOf } from '../lib/token-file-check.mjs';
import { tempDir } from './helpers.mjs';

const put = (root, files) => { for (const [f, text] of Object.entries(files)) { mkdirSync(dirname(join(root, f)), { recursive: true }); writeFileSync(join(root, f), text); } };
const made = (dir) => [...madeIn(dir, readdirSync(dir))].sort();
const INDEX = JSON.stringify({ v: 5, entries: { 'a--b': { type: 'story', id: 'a--b' } } });
const DATA = '<script type="application/json" id="cc-data">{"components":[]}</script>';
const PAGE = `<!doctype html><style>.x { color: #ff0000; outline: none; }</style>${DATA}<img src="a.png">`;

test('a control center is told by the data it carries, whatever its file and folder are called', () => {
  const dir = tempDir('made-');
  const split = splitPage(`<!doctype html><head></head><body>${DATA}</body>`, 'index');
  put(dir, { 'site/guide.html': PAGE, 'split/index.html': split.html, 'old/index.html': PAGE.replace('cc-data', 'sg-data'), 'own/index.html': '<!doctype html><p>cc-data</p>' });
  assert.deepEqual(made(join(dir, 'site')), ['guide.html']);
  assert.deepEqual(made(join(dir, 'split')), ['index.html'], 'the page that loads its data from a file');
  assert.deepEqual(made(join(dir, 'old')), ['index.html'], 'the page under the name its data had before');
  assert.deepEqual(made(join(dir, 'own')), [], 'a page of the team that only says the words');
});

test('its files go with it, and the team\'s own beside it stay', () => {
  const dir = tempDir('made-');
  put(dir, { 'public/index.html': PAGE, 'public/llms.txt': 'x', 'public/site.css': 'a {}', 'public/assets/control-center.0123456789.css': 'a {}', 'public/assets/logo.css': 'a {}', 'public/c/button.md': 'x', 'public/c/app.js': 'x',
    'other/llms.txt': 'x', 'other/assets/control-center.0123456789.css': 'a {}', 'other/c/button.md': 'x' });
  assert.deepEqual(made(join(dir, 'public')), ['index.html', 'llms.txt']);
  assert.deepEqual(made(join(dir, 'public/assets')), ['control-center.0123456789.css']);
  assert.deepEqual(made(join(dir, 'public/c')), ['button.md']);
  for (const d of ['other', 'other/assets', 'other/c']) assert.deepEqual(made(join(dir, d)), [], `${d}: no control center there`);
});

test('a page written again is asked again', () => {
  const dir = tempDir('made-');
  put(dir, { 'index.html': PAGE });
  assert.deepEqual(made(dir), ['index.html']);
  put(dir, { 'index.html': '<!doctype html><p>the team\'s own page now</p>' });
  assert.deepEqual(made(dir), []);
});

test('a Storybook build is its frame beside its index of stories: the whole folder, and neither one alone', () => {
  const dir = tempDir('made-');
  put(dir, { 'sb/iframe.html': 'x', 'sb/index.json': INDEX, 'sb/assets/a.css': 'a {}', 'six/iframe.html': 'x', 'six/stories.json': '{"v":3,"stories":{}}',
    'frame/iframe.html': 'x', 'frame/index.json': '{"name":"ours"}', 'broken/iframe.html': 'x', 'broken/index.json': '{', 'list/index.json': INDEX });
  assert.deepEqual(made(join(dir, 'sb')), ['assets', 'iframe.html', 'index.json']);
  assert.deepEqual(made(join(dir, 'six')), ['iframe.html', 'stories.json']);
  for (const d of ['frame', 'broken', 'list']) assert.deepEqual(made(join(dir, d)), [], d);
});

test('no reader of the team\'s code counts a copy, and each still reads the team\'s own files', () => {
  const dir = tempDir('made-');
  put(dir, { 'ds-config.json': '{}', 'styles/theme.css': '.own { color: #00ff00; }', 'components/Button.jsx': 'export const Button = () => <button>Go</button>;' });
  const read = () => ({ styles: projectStyleText(dir), a11y: staticA11y(dir), components: componentSourceFiles(dir, { componentSrcDirs: ['.'] }), tokens: tokenFilesOf(dir) });
  const before = read();
  put(dir, { 'published/index.html': PAGE, 'published/assets/control-center.0123456789.css': '.y { outline: none; }', 'published/assets/control-center.0123456789.js': 'x',
    'published/storybook/iframe.html': '<style>.z { color: #123123; }</style>', 'published/storybook/index.json': INDEX, 'published/storybook/assets/Button.js': 'export const Button = 1;', 'published/storybook/tokens/a.json': '{"a":{"$value":"#fff","$type":"color"}}' });
  assert.deepEqual(read(), before, 'the copy changes nothing');
  put(dir, { 'published/ours.css': '.beside { color: #0000ff; }' });
  assert.match(JSON.stringify(read().styles), /beside/, 'a file of the team beside the copy is read');
});
