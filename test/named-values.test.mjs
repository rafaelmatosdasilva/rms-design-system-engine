// A name the code writes in place of words is read where it is said: an option's default, a type, a tag's prefix.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { namedValues } from '../lib/named-values.mjs';
import { classComponentApi } from '../lib/class-components.mjs';
import { variantsFromCode } from '../lib/component-harness.mjs';
import { tempDir } from './helpers.mjs';

const project = (files) => { const d = tempDir('named-values-'); for (const [f, t] of Object.entries(files)) { mkdirSync(dirname(join(d, f)), { recursive: true }); writeFileSync(join(d, f), t); } return d; };
const DEFS = `export enum TILE_KIND {
  /** Plain, as it comes. */
  PLAIN = 'plain',
  LOUD = 'loud', // never twice
}
export const TILE_SIZE = { Small: 's', Large: 'l' } as const;
export type TileTone = 'calm' | 'warm';
export type TileSize = (typeof TILE_SIZE)[keyof typeof TILE_SIZE];
export enum STEP { UP = 1, DOWN = 2 }
`;

test('through an import, another name and a file that hands it on', () => {
  const d = project({ 'tile/defs.ts': DEFS, 'tile/index.ts': "export * from './defs';\nexport { TILE_KIND as KIND } from './defs';\n", 'settings.ts': "export const prefix = 'acme';\n" });
  const at = join(d, 'tile/tile.ts'), text = "import { KIND, TILE_SIZE as SIZES, TileTone, TileSize, STEP } from './index';\nimport { prefix } from '../settings';\n";
  assert.deepEqual(namedValues(at, text, 'KIND'), { values: { PLAIN: 'plain', LOUD: 'loud' } });
  assert.deepEqual(namedValues(at, text, 'SIZES'), { values: { Small: 's', Large: 'l' } });
  assert.deepEqual(namedValues(at, text, 'TileTone'), { options: ['calm', 'warm'] });
  assert.deepEqual(namedValues(at, text, 'TileSize'), { values: { Small: 's', Large: 'l' } });
  assert.deepEqual(namedValues(at, text, 'prefix'), { value: 'acme' });
  assert.equal(namedValues(at, text, 'STEP'), null, 'numbers are no words to choose from');
  assert.equal(namedValues(at, text, 'Gone'), null);
});

test('a component says its options, its default and its tag in words, Lit and Angular alike', () => {
  const d = project({ 'tile/defs.ts': DEFS, 'settings.ts': "export const prefix = 'acme';\n" });
  const lit = `import { LitElement, html } from 'lit';
import { TILE_KIND, TILE_SIZE, TileTone } from './defs';
import { prefix } from '../settings';
@customElement(\`\${prefix}-tile\`)
export class Tile extends LitElement {
  @property({ reflect: true }) kind = TILE_KIND.PLAIN;
  @property() size: string = TILE_SIZE.Large;
  @property() tone?: TileTone;
  @property({ attribute: false }) made = makeOne();
  render() { return html\`<slot></slot>\`; }
}`;
  const a = classComponentApi(join(d, 'tile/tile.ts'), lit);
  assert.equal(a.tag, 'acme-tile');
  assert.deepEqual([a.props.kind.options, a.props.kind.default, a.props.kind.defaultExpression], [['plain', 'loud'], 'plain', undefined]);
  assert.deepEqual([a.props.size.options, a.props.size.default], [['s', 'l'], 'l']);
  assert.deepEqual(a.props.tone.options, ['calm', 'warm']);
  assert.equal(a.props.made.defaultExpression, 'makeOne()', 'what is not words stays as the code writes it');
  const ng = `import { Component, Input } from '@angular/core';
import { TILE_KIND } from './defs';
@Component({ selector: 'acme-tile', template: '<ng-content></ng-content>' })
export class TileComponent { @Input() kind: TILE_KIND = TILE_KIND.LOUD; }`;
  const b = classComponentApi(join(d, 'tile/tile.component.ts'), ng);
  assert.deepEqual([b.props.kind.options, b.props.kind.default], [['plain', 'loud'], 'loud']);
});

test('words to choose from are never drawn as a switch, whatever else in the file has the same name', () => {
  const cases = variantsFromCode({ props: { type: { type: 'string', options: ['', 'framed'], default: '' } } }, 'const part = { type: Boolean }; interface Part { type: boolean }');
  assert.deepEqual(cases.map((c) => c.props.type), ['', 'framed']);
});

test('a prop typed by the keys of a map another file keeps takes those keys', async () => {
  const { mkdtempSync, writeFileSync, rmSync } = await import('node:fs'), { tmpdir } = await import('node:os'), { join } = await import('node:path');
  const { extractOptions } = await import('../lib/component-source.mjs');
  const dir = mkdtempSync(join(tmpdir(), 'dse-keys-'));
  try {
    writeFileSync(join(dir, 'Tile.tsx'), "export const WIDTHS = { narrow: 'n', wide: 'w' };\n");
    const text = "import { WIDTHS } from './Tile';\nexport interface ShelfProps {\n  width?: keyof typeof WIDTHS;\n}\n";
    assert.deepEqual([...extractOptions(text, join(dir, 'Shelf.tsx')).get('width')], ['narrow', 'wide']);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
