// A web component read from its published package: the script its build wrote and the types beside it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync, readFileSync, symlinkSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { asWritten, publishedStyles } from '../lib/published-class.mjs';
import { classComponentApi, classKind, classRootClass } from '../lib/class-components.mjs';
import { createApiReader } from '../lib/component-api.mjs';
import { codeHalf, codeSlots } from '../lib/contract-code.mjs';
import { apiView } from '../lib/control-center-data.mjs';
import { componentPage } from '../lib/control-center-machine.mjs';
import { codeComponents, textComponentApi, textReader } from '../lib/component-source.mjs';
import { classStyles } from '../lib/code-grammar.mjs';
import { scriptStyles } from '../lib/a11y-static.mjs';
import { tempDir } from './helpers.mjs';

const put = (dir, file, text) => { mkdirSync(dirname(join(dir, file)), { recursive: true }); writeFileSync(join(dir, file), text); return join(dir, file); };
const helper = `var v = Object.defineProperty, o = (b, e, d, i) => {
  for (var a = void 0, l = b.length - 1, u; l >= 0; l--)
    (u = b[l]) && (a = u(e, d, a) || a);
  return a && v(e, d, a), a;
};`;
// As a bundler writes it: one-letter names, the decorators called after the class, the styles a plain string.
const TILE = `import { AcmeElement as m } from "../AcmeElement.js";
import { unsafeCSS as p, html as c, nothing as n } from "lit";
import { property as r, state as g } from "lit/decorators.js";
const k = ':host{display:block}.acme-tile{color:var(--acme-text);content:"\\201C"}.acme-tile--wide{inline-size:100%}';
${helper}
const s = class s extends m {
  constructor() {
    super(...arguments), this.wide = !1, this.size = "m", this.note = void 0, this.steps = [1, 2];
  }
  static get styles() {
    return p(k.toString());
  }
  render() {
    const e = this.classNames("acme-tile", {
      "acme-tile--wide": this.wide === !0
    });
    return c\`<div class="\${e}"><slot name="media"></slot><slot></slot>\${this.note ? c\`<b>\${this.note}</b>\` : n}</div>\`;
  }
  open() {
    this.dispatchEvent(new CustomEvent("acme-open", { bubbles: !0 }));
  }
};
let t = s;
o([
  r({ type: Boolean, reflect: !0 })
], t.prototype, "wide");
o([
  r()
], t.prototype, "size");
o([
  r()
], t.prototype, "note");
o([
  r({ type: Array })
], t.prototype, "steps");
o([
  g()
], t.prototype, "busy");
customElements.get("acme-tile") === void 0 && customElements.define("acme-tile", t);
export {
  t as AcmeTile
};
`;
const TILE_TYPES = `import { AcmeElement } from '../AcmeElement';
/**
 * A surface that holds one thing.
 *
 * @slot media - what stands above the words
 */
export declare class AcmeTile extends AcmeElement {
    static get styles(): import('lit').CSSResult;
    /**
     * Fills the width it is given.
     */
    wide?: boolean;
    /** How big it is; the word stays the same. */
    size?: 's' | 'm' | 'l';
    note?: string;
    steps?: Array<number>;
    private busy;
    open(): void;
}
declare global { interface HTMLElementTagNameMap { 'acme-tile': AcmeTile; } }
`;
const BASE = `import { LitElement as p } from "lit";
import { property as c } from "lit/decorators.js";
${helper}
class l extends p {
}
o([
  c({ type: String })
], l.prototype, "styleModifier");
export {
  l as AcmeElement
};
`;
const system = () => {
  const dir = tempDir('published-class-');
  put(dir, 'packages/parts/components/AcmeElement.js', BASE);
  put(dir, 'packages/parts/components/AcmeElement.d.ts', "export declare class AcmeElement extends LitElement {\n    /** A class added to its own. */\n    styleModifier?: string;\n}\n");
  const tile = put(dir, 'packages/parts/components/tile/tile.js', TILE);
  put(dir, 'packages/parts/components/tile/tile.d.ts', TILE_TYPES);
  return { dir, tile };
};

test('its properties, their types, defaults and comments, its slots, events and element are read', () => {
  const { tile } = system(), text = readFileSync(tile, 'utf8');
  assert.equal(classKind(tile, text), 'lit');
  const api = textComponentApi(tile, text);
  assert.equal(api.tag, 'acme-tile');
  assert.equal(api.description, 'A surface that holds one thing.');
  assert.deepEqual(Object.keys(api.props).sort(), ['note', 'size', 'steps', 'styleModifier', 'wide'], 'its own and its base class\'s, never its state');
  assert.equal(api.props.wide.type, 'boolean');
  assert.equal(api.props.wide.default, false);
  assert.equal(api.props.wide.description, 'Fills the width it is given.');
  assert.deepEqual(api.props.size.options, ['s', 'm', 'l']);
  assert.equal(api.props.size.default, 'm');
  assert.equal('default' in api.props.note || 'defaultExpression' in api.props.note, false, 'one set to undefined has none');
  assert.deepEqual(api.slots, { named: ['media'], default: true });
  assert.deepEqual(api.events, ['acme-open']);
  assert.equal(classRootClass(tile, text), 'acme-tile');
});

test('its styles are read where they stand, and a string that is no stylesheet is none', () => {
  const { tile } = system(), text = readFileSync(tile, 'utf8');
  const css = classStyles(tile, text);
  assert.match(css.text, /\.acme-tile--wide\{inline-size:100%\}/);
  assert.equal(css.text.split('\n').findIndex((l) => l.includes('.acme-tile')) + 1, 4, 'on its own line of the file');
  assert.match(scriptStyles(text), /\.acme-tile\{color:var\(--acme-text\)/);
  assert.deepEqual(publishedStyles('import { html } from "lit";\nconst a = "a { b } is how a person writes a hole", b = "one: two, three and four";'), []);
});

test('a source file, and a script that is no component, are left exactly as they are', () => {
  const source = "import { LitElement, html } from 'lit';\nexport class AcmeTile extends LitElement {\n  @property() size = 'm';\n  render() { return html`<slot></slot>`; }\n}\ncustomElements.define('acme-tile', AcmeTile);\n";
  assert.equal(asWritten('/x/tile.ts', source), source);
  assert.equal(asWritten('/x/tile.js', source), source);
  assert.equal(asWritten('/x/sum.js', 'export const sum = (a, b) => a + b;'), 'export const sum = (a, b) => a + b;');
});

test('the whole package is listed: no bundle twice, no base class, and same-named components by their own elements', () => {
  const { dir } = system();
  put(dir, 'packages/parts/cdn/components/tile/tile.js', TILE);
  put(dir, 'packages/recipes/recipes/tile/tile.js', TILE.replaceAll('acme-tile', 'acme-r-tile').replace('AcmeTile', 'AcmeRTile'));
  put(dir, 'packages/recipes/recipes/tile/tile.d.ts', TILE_TYPES.replaceAll('acme-tile', 'acme-r-tile').replaceAll('AcmeTile', 'AcmeRTile'));
  put(dir, 'packages/parts/components/layout/layout.js', TILE.replaceAll('acme-tile', 'acme-layout').replace('AcmeTile', 'AcmeLayout'));
  put(dir, 'packages/parts/components/layout/layout.d.ts', TILE_TYPES.replaceAll('acme-tile', 'acme-layout').replaceAll('AcmeTile', 'AcmeLayout'));
  const list = codeComponents(dir, {}, textReader());
  assert.deepEqual(list.map((c) => [c.name, c.file]), [
    ['layout', 'packages/parts/components/layout/layout.js'],
    ['tile', 'packages/parts/components/tile/tile.js'],
    ['acme-r-tile', 'packages/recipes/recipes/tile/tile.js'],
  ]);
});

// A recipe in a package of its own, standing on a class another package of the project has.
const PIER = `import { AcmeElement as m } from "@acme/parts/components/AcmeElement.js";
import { html as c } from "lit";
import { property as r } from "lit/decorators.js";
${helper}
class t extends m {
  constructor() {
    super(...arguments), this.mood = "calm";
  }
  render() {
    return c\`<slot name="end"></slot><slot></slot>\`;
  }
}
o([
  r()
], t.prototype, "mood");
o([
  r()
], t.prototype, "edge");
o([
  r()
], t.prototype, "shadow");
o([
  r()
], t.prototype, "kind");
o([
  r({ type: Number })
], t.prototype, "columns");
o([
  r({ attribute: "aria-pressed" })
], t.prototype, "held");
o([
  r({ attribute: !1 })
], t.prototype, "format");
customElements.define("acme-pier", t);
export {
  t as AcmePier
};
`;
const PIER_TYPES = `import { AcmeElement } from '@acme/parts/components/AcmeElement.js';
import { EdgeValue } from './Edges';
import { PierSpec } from './Edges';
export type Mood = 'calm' | 'rough';
declare const SHADOWS: readonly ["none", "sm", "lg"];
/**
 * Where boats tie up.
 *
 * @slot - The boats, in the order they came in,
 *   the first one nearest.
 * @slot end - What closes it.
 * @fires acme-tied - when one ties up
 * @cssprop --acme-pier-gap - The room between two boats
 * @cssproperty [--acme-pier-edge=2px] - Its edge
 */
export declare class AcmePier extends AcmeElement {
    mood: Mood;
    edge?: EdgeValue;
    shadow?: typeof SHADOWS[number];
    kind?: PierSpec['kind'];
    columns?: 3 | 6;
    /** Whether it is held. */
    held?: boolean | 'true' | 'mixed';
    format?: (v: number) => string;
}
`;
const pier = (link = true) => {
  const { dir } = system();
  put(dir, 'packages/parts/package.json', '{"name":"@acme/parts","version":"1.0.0"}');
  if (link) { mkdirSync(join(dir, 'node_modules/@acme'), { recursive: true }); symlinkSync(join(dir, 'packages/parts'), join(dir, 'node_modules/@acme/parts'), 'junction'); }
  put(dir, 'packages/recipes/recipes/pier/Edges.d.ts', "export type Edge = 'wave' | 'saw';\nexport type EdgeValue = Edge | 'theme' | '';\nexport interface PierSpec {\n    /** Which it is. */\n    kind: 'wood' | 'stone';\n}\n");
  put(dir, 'packages/recipes/recipes/pier/pier.d.ts', PIER_TYPES);
  return { dir, file: put(dir, 'packages/recipes/recipes/pier/pier.js', PIER) };
};

test('what it takes from a class in another package of the project is its own too', () => {
  const { file } = pier(), props = textComponentApi(file, PIER).props;
  assert.equal(props.styleModifier.type, 'string');
  assert.equal(props.styleModifier.description, 'A class added to its own.');
  // Not installed: nothing is made up, and it says why it may take more.
  const alone = pier(false);
  assert.equal('styleModifier' in textComponentApi(alone.file, PIER).props, false);
  assert.match(classComponentApi(alone.file, PIER).unread.props, /it extends AcmeElement/);
});

test('a type its declarations name is read as the values it stands for, and any other is said as written', () => {
  const { file } = pier(), { props } = textComponentApi(file, PIER);
  assert.deepEqual([props.mood.options, props.mood.default], [['calm', 'rough'], 'calm']);
  assert.deepEqual(props.edge.options, ['wave', 'saw', 'theme'], 'a name of names, from the declarations it imports, the empty one left out');
  assert.deepEqual(props.shadow.options, ['none', 'sm', 'lg'], 'a list\'s members');
  assert.deepEqual(props.kind.options, ['wood', 'stone'], 'one member of a shape');
  assert.equal(props.columns.type, '3 | 6');
  assert.equal(props.held.type, "boolean | 'true' | 'mixed'");
  assert.equal(props.format.type, '(v: number) => string');
});

test('its slots, events and CSS properties keep the words of its declarations, and a prop the attribute a page writes', () => {
  const { dir, file } = pier();
  const api = createApiReader(dir, {}, { classFor: () => null, known: { pier: file } }).apiFor('pier');
  assert.deepEqual(api.says, { slots: { default: 'The boats, in the order they came in, the first one nearest.', end: 'What closes it.' }, events: { 'acme-tied': 'when one ties up' } });
  assert.deepEqual(api.cssProps, [{ name: '--acme-pier-gap', description: 'The room between two boats' }, { name: '--acme-pier-edge', description: 'Its edge', default: '2px' }]);
  assert.deepEqual(codeSlots(api), [{ name: 'default', description: api.says.slots.default }, { name: 'end', description: 'What closes it.' }]);
  const { codeOnly, events } = codeHalf([], {}, api, { component: 'pier' }), of = (n) => codeOnly.find((p) => p.name === n);
  assert.deepEqual([of('held').attribute, of('format').attribute, 'attribute' in of('mood')], ['aria-pressed', false, false]);
  assert.deepEqual(events, [{ name: 'acme-tied', description: 'when one ties up' }]);
  const view = apiView(api), page = componentPage({ name: 'pier', api: { ...view, props: view.props.map((p) => ({ ...p, description: api.props[p.name].description })) } }, {});
  assert.match(page, /- held \(in HTML: aria-pressed\): Whether it is held\./);
  assert.match(page, /- format \(set in a script, not in HTML\)/);
  assert.match(page, /\| mood \| {0,2}\| calm \| calm, rough \|/);
  assert.match(page, /- end: What closes it\./);
  assert.match(page, /- --acme-pier-edge \(2px\): Its edge/);
});

test('its class is its own, not one of its parts\' the file happens to write first', () => {
  const element = (tag, render) => `import { LitElement as L, html as i, nothing as d } from "lit";\nclass t extends L {\n  render() {\n${render}\n  }\n}\ncustomElements.define("${tag}", t);\nexport { t as AcmeElement };\n`;
  const root = (tag, render) => classRootClass(`${tag}.js`, element(tag, render));
  // A part drawn into a name of its own before the template that holds it.
  assert.equal(root('acme-entry', '    const a = this.join("acme-c-entry", { "acme-c-entry--big": this.big }), e = i`<time class="acme-c-entry__date">${this.date}</time>`;\n    return i`<div class="${a}">${e}<slot></slot></div>`;'), 'acme-c-entry');
  // Modifiers that say nothing of the class, and a link before the element.
  assert.equal(root('acme-sheet', '    const a = this.join("acme-c-sheet", { "acme-is-open": this.open });\n    return i`<a class="acme-c-sheet__skip" href="#main">Skip</a><div class="${a}"><slot></slot></div>`;'), 'acme-c-sheet');
  // One that is a part by name keeps the part's class, and one whose file names no class of its own keeps the first.
  assert.equal(root('acme-grid-cell', '    return i`<div class="acme-c-grid__cell"><slot></slot></div>`;'), 'acme-c-grid__cell');
  assert.equal(root('acme-plot', '    return i`<div class="acme-c-plot__error"></div>`;'), 'acme-c-plot__error');
});
