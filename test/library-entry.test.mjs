// What a library's entry exports is what it publishes, and with Figma beside it a component whose class is put together
// while it runs is still one of its components (library-entry.mjs, component-source.mjs codeComponents).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { publicFiles } from '../lib/library-entry.mjs';
import { codeComponents } from '../lib/component-source.mjs';
import { createApiReader } from '../lib/component-api.mjs';

const FILES = {
  'package.json': '{"name":"acme"}',
  'src/index.ts': "export { default as Tile } from './components/Tile';\nexport * from './components/Shelf';\nexport * as preview__Badge from './components/Badge';\nexport type { DrawerProps } from './components/Drawer/Drawer';\n// export { Later } from './components/Later';\n/* export * from './components/Older'; */\n",
  'src/components/Tile/index.ts': "import Tile from './Tile';\nimport helper from './helper';\nexport default Tile;\n",
  'src/components/Tile/Tile.tsx': 'const TileBase = React.forwardRef((p, r) => <div ref={r} className={`${prefix}--tile`} />);\nconst Tile = TileBase as TileComponent;\nexport default Tile;\n',
  'src/components/Tile/helper.ts': 'export default 1;\n',
  'src/components/Shelf/index.tsx': 'export const Shelf = React.forwardRef((p, r) => <ul className={`${prefix}--shelf`} />);\n',
  'src/components/Badge/index.ts': "export { Badge } from './Badge';\n",
  'src/components/Badge/Badge.tsx': 'export const Badge: BadgeComponent = React.forwardRef(() => <i className={cls} />);\n',
  'src/components/Drawer/Drawer.tsx': 'export const Drawer = () => <div className={cls} />;\n',
  'src/components/Later/index.ts': "export { Later } from './Later';\n",
  'src/components/Later/Later.tsx': 'export const Later = () => <div className={cls} />;\n',
  'src/examples/components/Demo.tsx': 'export const Demo = () => <div className="demo" />;\n',
  'props.json': '{"Tile":{}}',
};
const CFG = { paths: { compPropsSnapshot: 'props.json' } };
function project(files, run) {
  const root = mkdtempSync(join(tmpdir(), 'dse-entry-'));
  try { for (const [f, t] of Object.entries(files)) { mkdirSync(dirname(join(root, f)), { recursive: true }); writeFileSync(join(root, f), t); } return run(root); }
  finally { rmSync(root, { recursive: true, force: true }); }
}

test('the entry says what is published: index files followed, a type and a commented export left out', () => project(FILES, (root) => {
  const files = [...publicFiles(root)].map((f) => relative(root, f).replace(/\\/g, '/').replace('src/components/', '')).sort();
  assert.deepEqual(files, ['Badge/Badge.tsx', 'Badge/index.ts', 'Shelf/index.tsx', 'Tile/Tile.tsx', 'Tile/index.ts']);
}));

test('with Figma beside it, a published component counts with no class of its own to read, and an example never does', () => project(FILES, (root) => {
  assert.deepEqual(codeComponents(root, CFG).map((k) => k.name).sort(), ['Badge', 'Shelf', 'Tile']);
}));

test('no entry: nothing is published, and the class still says it', () => {
  const { 'src/index.ts': _, ...rest } = FILES;
  project(rest, (root) => {
    assert.equal(publicFiles(root).size, 0);
    assert.deepEqual(codeComponents(root, CFG).map((k) => k.name), ['Demo']);
  });
});

test('two files of one name: a component only the code has is read from the file it was found in', () => project({
  'package.json': '{"name":"acme"}',
  'src/components/tile/tile-input.ts': "import { LitElement, html } from 'lit';\nimport { customElement, property } from 'lit/decorators.js';\n@customElement('acme-tile-input')\nexport class TileInput extends LitElement {\n  @property({ type: Boolean }) quiet = false;\n  render() { return html`<i></i>`; }\n}\n",
  'src/components/tile/old/tile-input.ts': "import { LitElement, html } from 'lit';\nimport { customElement } from 'lit/decorators.js';\n@customElement('acme-tile-input')\nexport class TileInput extends LitElement {\n  render() { return html`<b></b>`; }\n}\n",
}, (root) => {
  const at = (known) => createApiReader(root, {}, { classFor: () => null, known }).apiFor('tile-input');
  assert.equal(at({}).file, null);
  const api = at({ 'tile-input': 'src/components/tile/tile-input.ts' });
  assert.equal(relative(root, api.file).replace(/\\/g, '/'), 'src/components/tile/tile-input.ts');
  assert.deepEqual(Object.keys(api.props), ['quiet']);
}));
