// The page frames a Figma link points at, kept as the system's templates (template-frames.mjs): a frame is its own
// template, a section or a page gives each frame in it that places a component, and the config keeps what it had.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { nodeIdOf, templateFrames, mergeTemplates } from '../lib/template-frames.mjs';
import { tempDir } from './helpers.mjs';

const ENGINE = join(dirname(fileURLToPath(import.meta.url)), '..');

const inst = (id, name = 'Button') => ({ id, type: 'INSTANCE', name });
const frame = (id, name, children = []) => ({ id, type: 'FRAME', name, children });

test('a link names its node as the API writes it, from either spelling, and nothing when it names none', () => {
  assert.equal(nodeIdOf('https://www.figma.com/design/AbC123/File?node-id=12-34&t=x'), '12:34');
  assert.equal(nodeIdOf('https://www.figma.com/file/AbC123/File?node-id=12%3A34'), '12:34', 'an older link writes the colon encoded');
  assert.equal(nodeIdOf('https://www.figma.com/file/AbC123/File?type=design&node-id=5:6'), '5:6');
  assert.equal(nodeIdOf('https://www.figma.com/design/AbC123/File'), null);
});

test('a frame that places a component is the template; a section or a page gives each such frame in it, and nothing else', () => {
  assert.deepEqual(templateFrames(frame('1:1', 'Settings', [frame('1:2', 'Body', [inst('1:3')])])), [{ name: 'Settings', nodeId: '1:1' }]);
  assert.deepEqual(templateFrames(frame('1:1', 'Cover', [{ id: '1:2', type: 'TEXT', name: 'Title' }])), [], 'a frame with no component is no template');
  const page = { id: '0:1', type: 'CANVAS', name: 'Pages', children: [
    frame('2:1', 'List', [inst('2:2', 'Table')]),
    { id: '3:0', type: 'SECTION', name: 'Detail', children: [frame('3:1', 'Detail', [inst('3:2')]), { id: '3:9', type: 'SECTION', name: 'More', children: [frame('3:3', 'Form', [frame('3:4', 'Row', [inst('3:5', 'Field')])])] }] },
    frame('4:1', 'Notes', [{ id: '4:2', type: 'TEXT', name: 'note' }]),
    { ...frame('5:1', 'Old', [inst('5:2')]), visible: false },
    { id: '6:1', type: 'COMPONENT', name: 'Card', children: [inst('6:2')] },
  ] };
  assert.deepEqual(templateFrames(page), [{ name: 'List', nodeId: '2:1' }, { name: 'Detail', nodeId: '3:1' }, { name: 'Form', nodeId: '3:3' }], 'a component the system defines on the page is not a template');
  assert.deepEqual(templateFrames({ id: '6:1', type: 'COMPONENT', name: 'Page shell', children: [inst('6:2')] }), [{ name: 'Page shell', nodeId: '6:1' }], 'unless the link names it');
  assert.deepEqual(templateFrames({ ...frame('7:1', 'Hidden', [{ ...inst('7:2'), visible: false }]) }), [], 'a component that is not shown places nothing');
});

test('the templates kept stay as they are; a new frame is added after them, under its own name or its name and a number', () => {
  const kept = [{ name: 'Settings', nodeId: '1:1', file: 'src/Settings.vue' }];
  const r = mergeTemplates(kept, [{ name: 'Anything', nodeId: '1-1' }, { name: 'Settings', nodeId: '2:1' }, { name: 'List', nodeId: '3:1' }]);
  assert.deepEqual(r.templates, [{ name: 'Settings', nodeId: '1:1', file: 'src/Settings.vue' }, { name: 'Settings 2', nodeId: '2:1' }, { name: 'List', nodeId: '3:1' }]);
  assert.deepEqual(r.added.map((t) => t.name), ['Settings 2', 'List']);
  assert.deepEqual(r.already, ['Settings'], 'a frame already kept is said by the name the team gave it');
  assert.deepEqual(kept, [{ name: 'Settings', nodeId: '1:1', file: 'src/Settings.vue' }], 'what was kept is not changed in place');
});

// The command end to end, with Figma's answer stood in: the frames in the linked section become templates in
// ds-config.json, the composition is read at once, a second run adds nothing, and with no token nothing changes.
test('--templates-from keeps the linked frames as templates and reads what each places', () => {
  const dir = tempDir('templates-from-');
  const section = { id: '9:1', type: 'SECTION', name: 'Pages', children: [
    frame('9:2', 'Settings', [inst('9:3', 'Button'), inst('9:4', 'Field')]),
    frame('9:5', 'Cover', [{ id: '9:6', type: 'TEXT', name: 'Title' }]),
  ] };
  writeFileSync(join(dir, 'stand-in.mjs'), `globalThis.fetch = async (url) => {
    const u = String(url); const id = decodeURIComponent(new URL(u).searchParams.get('ids') ?? '');
    const doc = id === '9:1' ? ${JSON.stringify(section)} : id === '9:2' ? ${JSON.stringify(section.children[0])} : null;
    const body = JSON.stringify(doc ? { nodes: { [id]: { document: doc } } } : { nodes: {} });
    return new Response(body, { status: doc ? 200 : 404, headers: { 'content-type': 'application/json' } });
  };`);
  writeFileSync(join(dir, 'ds-config.json'), JSON.stringify({ figmaFileKey: 'KEY1', templates: [] }, null, 2));
  const link = 'https://www.figma.com/design/KEY1/System?node-id=9-1';
  const run = (env, args = [link]) => spawnSync(process.execPath, ['--import', pathToFileURL(join(dir, 'stand-in.mjs')).href, join(ENGINE, 'lib', 'audit.mjs'), '--templates-from', ...args],
    { cwd: dir, encoding: 'utf8', env: { ...process.env, DESIGN_SYSTEM_ENGINE_NO_AUTO_UPDATE: '1', FIGMA_TOKEN: '', ...env } });

  const none = run({});
  assert.equal(none.status, 1, none.stdout + none.stderr);
  assert.match(none.stdout, /No Figma token/);
  assert.deepEqual(JSON.parse(readFileSync(join(dir, 'ds-config.json'), 'utf8')).templates, [], 'with no token nothing changes');

  const r = run({ FIGMA_TOKEN: 'stand-in' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /Added 1 template: Settings\./);
  assert.deepEqual(JSON.parse(readFileSync(join(dir, 'ds-config.json'), 'utf8')).templates, [{ name: 'Settings', nodeId: '9:2' }]);
  assert.ok(existsSync(join(dir, 'figma-templates.snapshot.json')), 'the composition is read at once');
  const snap = JSON.parse(readFileSync(join(dir, 'figma-templates.snapshot.json'), 'utf8'));
  assert.deepEqual(Object.keys(snap.templates), ['Settings']);
  assert.deepEqual(snap.templates.Settings.components.map((c) => c.name ?? c), ['Button', 'Field'], 'what the frame places, in order');

  const again = run({ FIGMA_TOKEN: 'stand-in' });
  assert.equal(again.status, 0);
  assert.match(again.stdout, /Already templates: Settings\./);
  assert.doesNotMatch(again.stdout, /Added/);

  const other = run({ FIGMA_TOKEN: 'stand-in' }, ['https://www.figma.com/design/OTHER/File?node-id=1-2']);
  assert.equal(other.status, 1);
  assert.match(other.stdout, /another Figma file/);
});
