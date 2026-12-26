// The construction rules on a system read from its published packages, or written with a class helper of its own: what
// each was wrongly told, beside the same thing really broken. Every name is invented.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { codeGrammarOf, anatomyOf, classesSpelled } from '../lib/code-grammar.mjs';
import { templateOf } from '../lib/class-components.mjs';
import { commentWords, componentComment, textComponentApi } from '../lib/component-source.mjs';
import { optionLooks, optionWords } from '../lib/option-looks.mjs';
import { stateTokenBreaks } from '../lib/state-token-use.mjs';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tempDir } from './helpers.mjs';

const TILE = `import { LitElement, html } from 'lit';
export class AcmeTile extends LitElement {
  render() {
    const e = this.names("acme-c-tile", { "acme-c-tile--wide": this.wide === true, "acme-is-open": this.open });
    return this.href ? this.asLink(e) : this.asButton(e);
  }
  asLink(e) { return html\`<a class="\${e}"><span class="acme-c-tile__text \${this.kind === 'calm' ? 'acme-c-tile__text--calm' : ''}"></span></a>\`; }
  asButton(e) { return html\`<button class="\${e}"></button>\`; }
}
customElements.define('acme-tile', AcmeTile);`;

test('what render() leaves to its own methods is template too, and a class worked out above it is read where it is put on', () => {
  const tpl = templateOf('tile.js', TILE);
  assert.match(tpl, /<a class/); assert.match(tpl, /<button class/);
  const css = ':root,:host{--unit: 8px} :host{display:block} .acme-c-tile{gap:var(--space-s)} .acme-c-tile--wide{width:100%} .acme-c-tile:hover{opacity:.5} .acme-c-tile__text{padding:4px}';
  const a = anatomyOf({ file: 'tile.js', text: TILE, template: classesSpelled(tpl, TILE), host: 'acme-tile', root: 'acme-c-tile', styles: [{ file: 'tile.js', text: css }], props: ['wide', 'open', 'kind'] });
  assert.equal(a.root, '.acme-c-tile');
  assert.deepEqual(a.parts.map((p) => p.class), ['acme-c-tile__text']);
  assert.ok(a.states.some((s) => s.state === 'hover'));
  assert.ok(a.changes.some((c) => c.prop === 'wide'));
  assert.deepEqual(a.exposes, []);
  assert.equal(a.modWays.includes('own name'), false);
});

test('packages side by side each keep their components in their own place; one misplaced is still said', () => {
  const at = (name, file) => ({ name, file, text: '', api: { props: {} }, styles: [] });
  const many = (p, n) => Array.from({ length: n }, (_, i) => at(`${p}${i}`, `packages/${p}/components/${p}${i}/${p}${i}.js`));
  const rule = (list) => codeGrammarOf({ components: list }).code.rules.find((r) => r.id === 'code-file-folder');
  assert.equal(rule([...many('core', 8), ...many('charts', 4)]).toFix?.length ?? 0, 0);
  assert.deepEqual(rule([...many('core', 12), ...many('charts', 4), at('lost', 'packages/core/lost.js')]).toFix.map((x) => x.component), ['lost']);
});

test('HTML\'s own target names are no option of the system\'s, and a border with no colour or a see-through one has none to name', () => {
  const c = (i, css, options = ['one-two', 'three-four']) => ({ name: `part${i}`, file: `c/part${i}/part${i}.vue`, text: `<template><div class="part${i}"></div></template>`, api: { props: { target: { options } } }, styles: [{ file: 's.css', text: css.replaceAll('X', `part${i}`) }] });
  const list = [0, 1, 2, 3, 4].map((i) => c(i, '.X{border:1px solid var(--line)}'));
  const g = codeGrammarOf({ components: [...list, c(5, '.X{border-top:6px solid transparent;border-left:2px solid}', ['_blank', '_self', 'one-two']), c(6, '.X{border:1px solid #ccc}')] }).code.rules;
  assert.equal(g.find((r) => r.id === 'code-option-case').toFix?.length ?? 0, 0);
  assert.deepEqual(g.find((r) => r.id === 'code-border-token').toFix.map((x) => x.component), ['part6']);
});

test('a component\'s own state token is a state token; one with no state in it is still said', () => {
  const declared = new Set(['--ink', '--ink-hover', '--tile-ink-hover', '--ink-loud']);
  const of = (v) => stateTokenBreaks([{ file: 'a.css', text: `.a{color:var(--ink)} .a:hover{color:var(${v})}` }], declared).breaks.length;
  assert.equal(of('--tile-ink-hover'), 0);
  assert.equal(of('--ink-loud'), 1);
  assert.equal(of('--gone-hover'), 1, 'a name nothing declares is no token');
});

test('an option handed on to the components inside, or said to be the default, is no fault; one left with no styles is', () => {
  const styles = [{ file: 'a.css', text: '.a--big{gap:4px}.a--small{gap:2px}.a--wide{gap:9px}' }];
  const text = (extra = '') => `const c = { 'a--big': this.look === 'big', 'a--small': this.look === 'small', 'a--wide': this.look === 'wide', 'a--odd': this.look === 'odd' }; ${extra}`;
  const said = (extra, description) => optionWords(optionLooks({ text: text(extra), styles, props: { look: { options: ['big', 'small', 'wide', 'odd'], description } }, root: 'a' }));
  assert.match(said('', ''), /look odd has no styles of its own/);
  assert.ok(!said('html`<acme-card look="${this.look ?? "big"}"></acme-card>`', ''));
  assert.ok(!said('const t = this.look ?? "big"; child.setAttribute("look", t);', ''));
  assert.ok(!said('', 'How it looks.\n- `odd` (default) - as most are'));
});

test('a comment that opens with Global, speaks of a copyright line, or only says it is retired, is a comment; a licence is not', () => {
  assert.equal(commentWords('/** Global header of the page. */'), 'Global header of the page.');
  assert.equal(commentWords('/** A footer with links and a copyright line. */'), 'A footer with links and a copyright line.');
  assert.equal(commentWords('/**\n * @deprecated Use `dark` instead.\n */'), 'Deprecated: Use `dark` instead.');
  assert.equal(commentWords('/* global window */'), '');
  assert.equal(commentWords('/** Copyright (c) 2020 Acme. */'), '');
  assert.equal(commentWords('/** Released under the MIT license. */'), '');
  assert.equal(componentComment('a.js', '/** Global bar. */\nexport class AcmeBar extends LitElement {}'), 'Global bar.');
});

test('a prop taken from the class a component extends is explained by that class\'s comment', () => {
  const dir = tempDir('up-comment-');
  writeFileSync(join(dir, 'base.ts'), "import { LitElement } from 'lit';\nimport { property } from 'lit/decorators.js';\nexport class AcmeBase extends LitElement {\n  /** Classes put on it. */\n  @property() extra: string;\n}\n");
  const own = "import { AcmeBase } from './base.js';\nimport { property } from 'lit/decorators.js';\nimport { html } from 'lit';\nexport class AcmeChip extends AcmeBase {\n  /** Its words. */\n  @property() text: string;\n  render() { return html`<span class=\"chip\">${this.text}</span>`; }\n}\ncustomElements.define('acme-chip', AcmeChip);\n";
  writeFileSync(join(dir, 'chip.ts'), own);
  const { props } = textComponentApi(join(dir, 'chip.ts'), own);
  assert.equal(props.text.description, 'Its words.');
  assert.equal(props.extra.description, 'Classes put on it.');
});

test('a part of a family is named by its parent\'s class, a shared utility and a state are no part or variant; a stray name is still said', () => {
  const comp = (name, tpl, css = '') => ({ name, file: `c/${name}/${name}.js`, text: `customElements.define('acme-${name}', X)`, template: tpl, api: { tag: `acme-${name}`, props: {} }, styles: [{ file: 's.css', text: `:host{display:block}${css}` }] });
  const list = [comp('list', '<ul class="acme-c-list acme-c-list--big"><li class="acme-c-list__item"></li></ul>'),
    comp('list-item', '<li class="acme-c-list__item acme-c-list__item--big"><span class="acme-u-hidden"></span></li>'),
    comp('panel', '<acme-band class="acme-c-band"><div class="acme-c-panel"><p class="acme-c-panel__text"></p></div></acme-band>'),
    comp('stray', '<div class="acme-c-stray"><p class="loose"></p><p class="acme-c-stray__text"></p></div>')];
  const rule = codeGrammarOf({ components: list }).code.rules.find((r) => r.id === 'code-part-class');
  const off = (rule.toFix ?? []).map((x) => [x.component, x.value]);
  assert.ok(off.some(([c, v]) => c === 'stray' && /loose/.test(v)), JSON.stringify(off));
  assert.ok(!off.some(([c]) => c === 'list' || c === 'list-item'), JSON.stringify(off));
});

test('how to use a component, written in tags of its own comment, is read whole, and an example or a prop\'s tag is not', async () => {
  const { usageTags } = await import('../lib/component-source.mjs');
  const { guidanceView } = await import('../lib/control-center-data.mjs');
  const text = `import { LitElement } from 'lit';
/**
 * A tile.
 *
 * @useWhen a list has pictures
 *   and few words
 * @dontUse For long text
 * @usage <acme-tile></acme-tile>
 * @a11y The picture needs words.
 *
 * Not a part of the tag above.
 */
export class AcmeTile extends LitElement {
  /** Its size. @use never */
  size = 'big';
}
customElements.define('acme-tile', AcmeTile);`;
  const said = usageTags('tile.js', text, ['tile', 'acme-tile', 'AcmeTile']);
  assert.deepEqual(said, { whenToUse: ['a list has pictures and few words'], whenNotToUse: ['For long text'], accessibility: ['The picture needs words.'] });
  const g = guidanceView({ written: said });
  assert.deepEqual(g.missing, ['mistakes', 'limitations']);
  assert.equal(g.sections[0].from, 'the code');
});

test('two components in files of one name are each read from their own', async () => {
  const { createApiReader } = await import('../lib/component-api.mjs');
  const { mkdirSync } = await import('node:fs');
  const dir = tempDir('same-name-');
  const at = (folder, tag, prop) => { mkdirSync(join(dir, folder, 'find-box'), { recursive: true });
    writeFileSync(join(dir, folder, 'find-box', 'find-box.js'), `import { LitElement, html } from 'lit';\n/** A ${prop} box. */\nexport class X${prop} extends LitElement {\n  static properties = { ${prop}: { type: String } };\n  render() { return html\`<p></p>\`; }\n}\ncustomElements.define('${tag}', X${prop});\n`); };
  at('packages/core/components', 'acme-find-box', 'plain'); at('packages/recipes/recipes', 'acme-r-find-box', 'rich');
  writeFileSync(join(dir, 'package.json'), '{"name":"acme"}');
  const { codeComponents } = await import('../lib/component-source.mjs');
  const cfg = { componentSource: ['packages'] }, list = codeComponents(dir, cfg), reader = createApiReader(dir, cfg);
  assert.equal(list.length, 2);
  for (const k of list) assert.equal(reader.fileFor(k.name).file, join(dir, k.file), k.name);
});

test('a contract written with no Figma file never says it was read from one, and holds what its comment says of use', async () => {
  const { generateContracts } = await import('../lib/contract-gen.mjs');
  const { mkdirSync, readFileSync, readdirSync } = await import('node:fs');
  const dir = tempDir('no-figma-contract-');
  mkdirSync(join(dir, 'src', 'components'), { recursive: true });
  writeFileSync(join(dir, 'package.json'), '{"name":"acme"}');
  writeFileSync(join(dir, 'src', 'theme.css'), ':root { --acme-space-m: 12px; }\n');
  writeFileSync(join(dir, 'src', 'components', 'acme-tile.js'), "import { LitElement, html } from 'lit';\n/**\n * A tile.\n * @useWhen a list has pictures\n * @dontUse for long text\n */\nexport class AcmeTile extends LitElement {\n  static properties = { size: { type: String } };\n  render() { return html`<p></p>`; }\n}\ncustomElements.define('acme-tile', AcmeTile);\n");
  await generateContracts(dir, { name: 'Acme', figmaFileKey: '', componentSource: ['src/components'], paths: { themeCSS: 'src/theme.css' } }, {});
  const files = readdirSync(join(dir, 'contracts'), { recursive: true }).map(String).filter((f) => f.endsWith('.contract.json'));
  assert.equal(files.length, 1, files.join(' '));
  const c = JSON.parse(readFileSync(join(dir, 'contracts', files[0]), 'utf8'));
  assert.doesNotMatch(JSON.stringify(c['x-design-system-engine']), /figma/i);
  assert.deepEqual(c.codeGuidance, { whenToUse: ['a list has pictures'], whenNotToUse: ['for long text'] });
});
