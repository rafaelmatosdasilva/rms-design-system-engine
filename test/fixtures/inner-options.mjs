// The invented system the options of an inner component are tried on (test/inner-options.test.mjs): a shelf that holds a book,
// in React, Vue, Lit and Angular, its Figma properties and the Code Connect file that writes them on the book.
import { cpSync, existsSync, mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';

const TEST = dirname(import.meta.dirname);
export const ENTRY = { nodeId: '1:2', properties: {
  Size: { type: 'VARIANT', defaultValue: 'Large', variantOptions: ['Large', 'Medium', 'Small', 'Giant'] },
  Style: { type: 'VARIANT', defaultValue: 'Plain', variantOptions: ['Plain', 'Boxed'] },
  'Show title': { type: 'BOOLEAN', defaultValue: true }, 'Title text': { type: 'TEXT', defaultValue: 'Title' },
  'Show note': { type: 'BOOLEAN', defaultValue: false }, 'Note text': { type: 'TEXT', defaultValue: 'A note' },
  'Tip text': { type: 'TEXT', defaultValue: 'A tip' }, Look: { type: 'VARIANT', defaultValue: 'One', variantOptions: ['One', 'Two'] },
} };
const FIGMA = (outer, inner, attrs, html) => `// url=https://www.figma.com/design/AbC/Kit?node-id=1-2
// component=${outer}
import figma from 'figma';
const instance = figma.selectedInstance;
const size = instance.getEnum('Size', { Large: 'l', Medium: 'm', Small: 's' });
const boxed = instance.getEnum('Style', { Boxed: 'true' });
const headed = instance.getBoolean('Show title');
const title = instance.getString('Title text');
const noted = instance.getBoolean('Show note');
const note = instance.getString('Note text');
const tip = instance.getString('Tip text');
export default { example: figma.${html ? 'html' : 'code'}\`<${outer}><${inner} ${attrs}></${inner}></${outer}>\` };
`;
const JSX = "size=\"${size}\" ${boxed === 'true' ? 'boxed' : ''} ${!headed ? 'hideTitle' : ''} title=\"${title}\" ${noted ? `note=\"${note}\"` : ''} tip=\"${tip}\"";
const HTML = JSX.replace('hideTitle', 'hide-title');
const CSS = '.shelf { padding: 4px; } .shelf.tall { padding: 12px; } .book { display: block; } .book.l { padding: 8px; } .book.s { padding: 2px; } .book.boxed { outline: 1px solid; }';
export const SYSTEMS = {
  react: { tools: '.react-tools', pkg: 'react', name: 'AcmeShelf', inner: 'AcmeBook', lib: 'react', fn: 'renderedReact', file: 'src/components/AcmeShelf.jsx', files: {
    'src/components/AcmeBook.jsx': "import { forwardRef } from 'react';\n// Wrapped, so it says no name of its own: known by the file its story takes it from.\nexport const AcmeBook = forwardRef(({ size = 'm', boxed = false, hideTitle = false, title, note, tip }, ref) => {\n  return <span ref={ref} className={`book ${size}${boxed ? ' boxed' : ''}`} title={tip}>{hideTitle ? null : <b>{title}</b>}{note ? <i>{note}</i> : null}</span>;\n});\n",
    'src/components/AcmeShelf.jsx': "/** @param {{ tall?: boolean, children?: import('react').ReactNode }} props */\nexport function AcmeShelf({ tall = false, children }) { return <div className={`shelf${tall ? ' tall' : ''}`}><em>Shelf</em>{children}</div>; }\n",
    'src/components/AcmeShelf.stories.jsx': "import { AcmeShelf } from './AcmeShelf';\nimport { AcmeBook } from './AcmeBook';\nexport default { component: AcmeShelf };\nexport const Default = (args) => <AcmeShelf {...args}><section><AcmeBook title=\"Atlas\" size=\"s\" /></section></AcmeShelf>;\n",
    'src/components/AcmeShelf.figma.ts': FIGMA('AcmeShelf', 'AcmeBook', JSX),
    'src/styles/tokens.css': `:root { --acme-space: 8px; } ${CSS}\n`, 'vite.config.js': "import react from '@vitejs/plugin-react';\nexport default { plugins: [react()] };\n",
    'package.json': JSON.stringify({ name: 'acme-react', private: true, type: 'module', dependencies: { react: '19', 'react-dom': '19' }, devDependencies: { vite: '8', '@vitejs/plugin-react': '5' } }) } },
  vue: { fixture: 'harbor-ds', tools: '.vue-tools', pkg: 'vue', name: 'AcmeShelf', inner: 'acme-book', lib: 'vue', fn: 'renderedVue', file: 'components/AcmeShelf.vue', files: {
    'components/AcmeBook.vue': "<script setup>\ndefineProps({ size: { type: String, default: 'm' }, boxed: Boolean, hideTitle: Boolean, title: String, note: String, tip: String });\n</script>\n<template><span class=\"book\" :class=\"[size, { boxed }]\" :title=\"tip\"><b v-if=\"!hideTitle\">{{ title }}</b><i v-if=\"note\">{{ note }}</i></span></template>\n",
    'components/AcmeShelf.vue': `<script setup>\ndefineProps({ tall: { type: Boolean, default: false } });\n</script>\n<template><div class="shelf" :class="{ tall }"><em>Shelf</em><slot /></div></template>\n<style>${CSS}</style>\n`,
    'components/AcmeShelf.stories.js': "import AcmeShelf from './AcmeShelf.vue';\nimport AcmeBook from './AcmeBook.vue';\nexport default { component: AcmeShelf };\nexport const Default = { render: (args) => ({ components: { AcmeShelf, AcmeBook }, setup: () => ({ args }), template: '<AcmeShelf v-bind=\"args\"><section><AcmeBook title=\"Atlas\" size=\"s\" /></section></AcmeShelf>' }) };\n",
    'components/AcmeShelf.figma.js': FIGMA('acme-shelf', 'acme-book', HTML, true) } },
  lit: { fixture: 'acme-lit', tools: '.lit-tools', pkg: 'lit', name: 'acme-shelf', inner: 'acme-book', lib: 'lit', fn: 'renderedLit', file: 'src/components/acme-shelf.ts', files: {
    'src/components/acme-book.ts': `import { LitElement, html, css } from 'lit';\nimport { customElement, property } from 'lit/decorators.js';\n@customElement('acme-book')\nexport class AcmeBook extends LitElement {\n  static styles = css\`${CSS}\`;\n  @property({ reflect: true }) size: 's' | 'm' | 'l' = 'm';\n  @property({ type: Boolean }) boxed = false;\n  @property({ type: Boolean, attribute: 'hide-title' }) hideTitle = false;\n  @property() title = '';\n  @property() note = '';\n  @property() tip = '';\n  render() { return html\`<span class="book \${this.size} \${this.boxed ? 'boxed' : ''}" title=\${this.tip}>\${this.hideTitle ? '' : html\`<b>\${this.title}</b>\`}\${this.note ? html\`<i>\${this.note}</i>\` : ''}</span>\`; }\n}\n`,
    'src/components/acme-shelf.ts': `import { LitElement, html, css } from 'lit';\nimport { customElement, property } from 'lit/decorators.js';\n@customElement('acme-shelf')\nexport class AcmeShelf extends LitElement {\n  static styles = css\`${CSS}\`;\n  @property({ type: Boolean }) tall = false;\n  render() { return html\`<div class="shelf \${this.tall ? 'tall' : ''}"><em>Shelf</em><slot></slot></div>\`; }\n}\n`,
    'src/components/acme-shelf.stories.ts': "import { html } from 'lit';\nimport './acme-shelf';\nimport './acme-book';\nexport default { title: 'Shelf' };\nexport const Default = { render: () => html`<acme-shelf><section><acme-book title=\"Atlas\" size=\"s\"></acme-book></section></acme-shelf>` };\n",
    'src/components/acme-shelf.figma.ts': FIGMA('acme-shelf', 'acme-book', HTML, true) } },
  angular: { fixture: 'acme-angular', tools: '.angular-tools', pkg: '@angular/core', name: 'acme-shelf', inner: 'acme-book', lib: 'angular', fn: 'renderedAngular', file: 'src/components/acme-shelf.component.ts', files: {
    'src/components/acme-book.component.ts': "import { Component, Input, input } from '@angular/core';\n@Component({ selector: 'acme-book', template: '<span class=\"book {{ size() }}\" [class.boxed]=\"boxed\" [title]=\"tip()\">@if (!hideTitle()) {<b>{{ title() }}</b>}@if (note()) {<i>{{ note() }}</i>}</span>' })\nexport class AcmeBookComponent { size = input('m'); @Input() boxed = false; hideTitle = input(false); title = input(''); note = input<string | undefined>(undefined); tip = input(''); }\n",
    'src/components/acme-shelf.component.ts': "import { Component, Input } from '@angular/core';\n@Component({ selector: 'acme-shelf', template: '<div class=\"shelf\" [class.tall]=\"tall\"><em>Shelf</em><ng-content /></div>' })\nexport class AcmeShelfComponent {\n  @Input() tall = false;\n}\n",
    'src/components/acme-shelf.stories.ts': "import type { Meta, StoryObj } from '@storybook/angular';\nimport { argsToTemplate, moduleMetadata } from '@storybook/angular';\nimport { AcmeShelfComponent } from './acme-shelf.component';\nimport { AcmeBookComponent } from './acme-book.component';\nconst meta: Meta<AcmeShelfComponent> = { component: AcmeShelfComponent, decorators: [moduleMetadata({ imports: [AcmeBookComponent] })] };\nexport default meta;\nexport const Default: StoryObj<any> = { args: {}, render: (args: any) => ({ props: args, template: `<acme-shelf ${argsToTemplate(args)}><section><acme-book title=\"Atlas\" size=\"s\" /></section></acme-shelf>` }) };\n",
    'src/components/acme-shelf.figma.ts': FIGMA('acme-shelf', 'acme-book', HTML.replace('hide-title', '[hideTitle]="true"').replace("'boxed'", "'[boxed]=\"true\"'"), true) } },
};
// The system laid in a folder, its build beside it.
export const layOut = (s, dir) => {
  if (s.fixture) cpSync(join(TEST, 'fixtures', s.fixture), dir, { recursive: true });
  symlinkSync(join(TEST, s.tools, 'node_modules'), join(dir, 'node_modules'), 'dir');
  for (const [f, t] of Object.entries(s.files)) { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), t); }
  if (!existsSync(join(dir, 'ds-config.json'))) writeFileSync(join(dir, 'ds-config.json'), JSON.stringify({ name: 'Acme', paths: { themeCSS: 'src/styles/tokens.css' } }, null, 2));
  return dir;
};
