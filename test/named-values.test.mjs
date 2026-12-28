// A name the code writes in place of words is read where it is said: an option's default, a type, a tag's prefix.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { namedValues } from '../lib/named-values.mjs';
import { classComponentApi } from '../lib/class-components.mjs';
import { textComponentApi } from '../lib/component-source.mjs';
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
  const { rmSync } = await import('node:fs');
  const { extractOptions } = await import('../lib/component-source.mjs');
  const dir = tempDir('dse-keys-');
  try {
    writeFileSync(join(dir, 'Tile.tsx'), "export const WIDTHS = { narrow: 'n', wide: 'w' };\n");
    const text = "import { WIDTHS } from './Tile';\nexport interface ShelfProps {\n  width?: keyof typeof WIDTHS;\n}\n";
    assert.deepEqual([...extractOptions(text, join(dir, 'Shelf.tsx')).get('width')], ['narrow', 'wide']);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('a prop a component takes from the props it builds on, in another file, has the type and the values it is given there', () => {
  const d = project({
    'panel/index.tsx': "export type OldSide =\n  | 'top'\n  | 'bottom';\nexport type NewSide = 'top-start' | 'top-end';\nexport type Side = OldSide | NewSide;\nexport interface PanelBaseProps {\n  /** Where it stands. */\n  side?: Side;\n  follow?: boolean;\n  open?: boolean;\n}\n",
    'hint/index.tsx': "import { Panel, type PanelBaseProps } from '../panel';\nexport interface HintBaseProps extends Omit<PanelBaseProps, 'open'> {\n  late?: boolean;\n}\n",
  });
  const text = "import {\n  Hint,\n  type HintBaseProps,\n} from '../hint';\nexport interface MarkProps extends HintBaseProps {\n  'aria-label'?: string;\n  rail?: boolean | undefined;\n}\nexport const Mark = ({ side, follow = true, open, late, rail, 'aria-label': label, ...rest }: MarkProps) => <Hint side={side} {...rest} />;\n";
  const { props } = textComponentApi(join(d, 'mark/index.tsx'), text);
  assert.deepEqual(props.side.options, ['top', 'bottom', 'top-start', 'top-end']);
  assert.equal(props.follow.type, 'boolean');
  assert.equal(props.late.type, 'boolean');
  assert.equal(props.rail.type, 'boolean', 'left unset said beside it');
  assert.equal(props.open.type, undefined, 'one it leaves out is not taken from there');
});

test('a prop with no type written has the one React\'s propTypes give it', () => {
  const { props } = textComponentApi('Mark.jsx', "export const Mark = ({ note, wide, rows, tone }) => <b>{note}</b>;\nMark.propTypes = { note: PropTypes.string.isRequired, wide: PropTypes.bool, rows: PropTypes.number, tone: PropTypes.any };\n");
  assert.deepEqual(['note', 'wide', 'rows', 'tone'].map((k) => props[k].type), ['string', 'boolean', 'number', undefined]);
});

test('a switch a decorator declares is drawn on, with no default written', () => {
  assert.deepEqual(variantsFromCode({ props: { ruled: { type: 'boolean' } } }, '@property({ type: Boolean }) ruled;').map((c) => c.label), ['default', 'ruled=true']);
});

test('a prop with more options than are drawn never takes the room of the others', () => {
  const many = Array.from({ length: 40 }, (_, i) => `n${i}`);
  const cases = variantsFromCode({ props: { name: { type: 'string', options: many }, tone: { type: 'string', options: ['calm', 'warm'], default: 'calm' }, wide: { type: 'boolean', default: false } } }, '', 16);
  assert.equal(cases.length, 16);
  assert.equal(cases[0].label, 'default');
  assert.deepEqual(cases.slice(1, 3).map((c) => c.label), ['tone=warm', 'wide=true']);
  assert.equal(cases[3].label, 'name=n0');
});
