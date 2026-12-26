// A web component read from its published package: the script its build wrote and the types beside it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { asWritten, publishedStyles } from '../lib/published-class.mjs';
import { classKind, classRootClass } from '../lib/class-components.mjs';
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
