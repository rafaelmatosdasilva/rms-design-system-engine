// built-from.mjs - one small system written in each framework, for the tests of what a component is built from.
//   card: button and badge (it takes no props, sends nothing and has no slot; Angular's keeps its template in a file of
//   its own) · toolbar: button, brought in under another name · list: listRow · listRow: nothing (its comment names both)
//   menu: nothing (a browser's button, a comment, a string, a name that begins with another's) · gone: what cannot be
//   read whole.
export const vue = (tpl, script = '') => `<script setup>\n${script}\n</script>\n<template>${tpl}</template>\n`;
export const lit = (tag, cls, html, head = '', body = '') => `import { LitElement, html } from 'lit';\n${head}\nexport class ${cls} extends LitElement {\n  ${body}\n  render() { return html\`${html}\`; }\n}\ncustomElements.define('${tag}', ${cls});\n`;
export const plain = (tag, cls, html, head = '', body = '') => `${head}\nexport class ${cls} extends HTMLElement {\n  ${body}\n  connectedCallback() { this.innerHTML = \`${html}\`; }\n}\ncustomElements.define('${tag}', ${cls});\n`;
export const ng = (selector, cls, html, { head = '', imports = null, url = null, body = '' } = {}) => `import { Component } from '@angular/core';\n${head}\n@Component({ selector: '${selector}', standalone: true, ${imports ? `imports: [${imports}], ` : ''}${url ? `templateUrl: '${url}'` : `template: \`${html}\``} })\nexport class ${cls} { ${body} }\n`;

export const SYSTEMS = {
  Vue: {
    names: { 'src/XButton.vue': 'button', 'src/XBadge.vue': 'badge', 'src/XCard.vue': 'card', 'src/XMenu.vue': 'menu', 'src/XToolbar.vue': 'toolbar', 'src/XList.vue': 'list', 'src/XListRow.vue': 'listRow', 'src/XGone.vue': 'gone' },
    files: {
      'src/XButton.vue': vue('<button><slot /></button>'), 'src/XBadge.vue': vue('<span><slot /></span>'),
      'src/XCard.vue': vue('<div><x-badge>New</x-badge><XButton>Open</XButton></div>', "import XButton from './XButton.vue';\nimport XBadge from './XBadge.vue';"),
      'src/XMenu.vue': vue(`<div title="place <XBadge /> beside it"><button type="button">Open</button><!-- <XBadge /> -->{{ '<XBadge />' }}<x-badged /></div>`, "import XBadge from './XBadge.vue';\nconst hint = 'use <XBadge /> for a count'; // <XButton />"),
      'src/XList.vue': vue('<ul><XListRow v-for="i in 3" :key="i" /></ul>', "import XListRow from './XListRow.vue';"),
      'src/XListRow.vue': '<!-- A row of <XList />, with <XBadge /> beside it. -->\n' + vue('<li><slot /></li>'),
      'src/XGone.vue': vue('<div><XBadge /><XLost /></div>', "import XBadge from './XBadge.vue';\nimport XLost from './XLost.vue';"),
      'src/XToolbar.vue': vue('<div><Action>Save</Action></div>', "import Action from './XButton.vue';"),
    },
  },
  React: {
    names: { 'src/Button.jsx': 'button', 'src/Badge.jsx': 'badge', 'src/Card.jsx': 'card', 'src/Menu.jsx': 'menu', 'src/Toolbar.jsx': 'toolbar', 'src/List.jsx': 'list', 'src/ListRow.jsx': 'listRow', 'src/Gone.jsx': 'gone' },
    files: {
      'src/Button.jsx': 'export const Button = ({ children }) => <button>{children}</button>;\n', 'src/Badge.jsx': 'export const Badge = ({ children }) => <span>{children}</span>;\n',
      'src/Card.jsx': "import { Button } from './Button';\nimport { Badge } from './Badge';\nexport const Card = () => <div><Badge>It's new</Badge><Button>Open</Button></div>;\n",
      'src/Menu.jsx': "import { Badge } from './Badge';\n/* <Badge /> goes beside it */\nconst hint = 'use <Badge /> for a count'; // <Badge />\nexport const Menu = ({ child }) => <div title={hint}>{child.type === Badge ? null : \"<Badge />\"}<button>Don't</button>{/* <Badge /> */}<Badged /></div>;\nconst Badged = () => null;\n",
      'src/List.jsx': "import { ListRow } from './ListRow';\nexport const List = () => <ul>{[1, 2].map((i) => <ListRow key={i} />)}</ul>;\n",
      'src/ListRow.jsx': "/* A row of <List />, with <Badge /> beside it. */\nexport const ListRow = ({ children }) => <li>{children}</li>;\n",
      'src/Gone.jsx': "import { Badge } from './Badge';\nimport { Lost } from './Lost';\nexport const Gone = () => <div><Badge /><Lost /></div>;\n",
      'src/Toolbar.jsx': "import { Button as Action } from './Button';\nexport const Toolbar = () => <div><Action>Save</Action></div>;\n",
    },
  },
  Angular: {
    names: { 'src/x-button.component.ts': 'button', 'src/x-badge.component.ts': 'badge', 'src/x-card.component.ts': 'card', 'src/x-menu.component.ts': 'menu', 'src/x-toolbar.component.ts': 'toolbar', 'src/x-list.component.ts': 'list', 'src/x-list-row.component.ts': 'listRow', 'src/x-gone.component.ts': 'gone' },
    files: {
      'src/x-button.component.ts': ng('button[x-button]', 'XButtonComponent', '<ng-content></ng-content>'), 'src/x-badge.component.ts': ng('x-badge', 'XBadgeComponent', '<span><ng-content></ng-content></span>'),
      'src/x-card.component.ts': ng('x-card', 'XCardComponent', null, { url: './x-card.component.html', head: "import { XButtonComponent } from './x-button.component';\nimport { XBadgeComponent } from './x-badge.component';", imports: 'XButtonComponent, XBadgeComponent' }),
      'src/x-card.component.html': '<div><x-badge>New</x-badge><button x-button>Open</button></div>\n',
      'src/x-menu.component.ts': ng('x-menu', 'XMenuComponent', `<div title="place <x-badge></x-badge> beside it"><button type="button">Open</button><!-- <x-badge></x-badge> -->{{ '<x-badge>' }}<x-badged></x-badged></div>`, { head: "import { XBadgeComponent } from './x-badge.component';\n/** Place <x-badge></x-badge> beside it. */", body: "hint = 'use <x-badge> for a count'; constructor(private badge: XBadgeComponent) {}" }),
      'src/x-list.component.ts': ng('x-list', 'XListComponent', '<ul><x-list-row></x-list-row></ul>', { head: "import { XListRowComponent } from './x-list-row.component';", imports: 'XListRowComponent' }),
      'src/x-list-row.component.ts': ng('x-list-row', 'XListRowComponent', '<li><ng-content></ng-content></li>', { head: '/** A row of <x-list>, with <x-badge></x-badge> beside it. */' }),
      'src/x-gone.component.ts': ng('x-gone', 'XGoneComponent', null, { url: './x-gone.component.html' }),
      'src/x-toolbar.component.ts': ng('x-toolbar', 'XToolbarComponent', '<div><button x-button>Save</button></div>', { head: "import { XButtonComponent as Action } from './x-button.component';", imports: 'Action' }),
    },
  },
  Lit: {
    names: { 'src/x-button.ts': 'button', 'src/x-badge.ts': 'badge', 'src/x-card.ts': 'card', 'src/x-menu.ts': 'menu', 'src/x-toolbar.ts': 'toolbar', 'src/x-list.ts': 'list', 'src/x-list-row.ts': 'listRow', 'src/x-gone.ts': 'gone' },
    files: {
      'src/x-button.ts': lit('x-button', 'XButton', '<button><slot></slot></button>'), 'src/x-badge.ts': lit('x-badge', 'XBadge', '<span><slot></slot></span>'),
      'src/x-card.ts': lit('x-card', 'XCard', '<div .header=${html`<x-badge>New</x-badge>`}>${this.open ? html`<x-button @click=${() => this.go()}>Open</x-button>` : null}</div>', "import './x-button.js';\nimport './x-badge.js';"),
      'src/x-menu.ts': lit('x-menu', 'XMenu', '<div title="place <x-badge></x-badge> beside it"><button type="button">Open</button><!-- <x-badge></x-badge> --><x-badged></x-badged></div>', "import './x-badge.js';\n/** Place <x-badge></x-badge> beside it. */", "hint = 'use <x-badge> for a count';"),
      'src/x-list.ts': lit('x-list', 'XList', '<ul><x-list-row></x-list-row></ul>', "import './x-list-row.js';"),
      'src/x-list-row.ts': lit('x-list-row', 'XListRow', '<li><slot></slot></li>', '/** A row of <x-list>, with <x-badge></x-badge> beside it. */'),
      'src/x-gone.ts': "import { FarElement } from 'far-elements';\nexport class XGone extends FarElement {}\ncustomElements.define('x-gone', XGone);\n",
      'src/x-toolbar.ts': lit('x-toolbar', 'XToolbar', '<div><x-button>Save</x-button></div>', "import { XButton as Action } from './x-button.js';"),
    },
  },
  'a plain custom element': {
    names: { 'src/x-button.js': 'button', 'src/x-badge.js': 'badge', 'src/x-card.js': 'card', 'src/x-menu.js': 'menu', 'src/x-toolbar.js': 'toolbar', 'src/x-list.js': 'list', 'src/x-list-row.js': 'listRow', 'src/x-gone.js': 'gone' },
    files: {
      'src/x-button.js': plain('x-button', 'XButton', '<button></button>'), 'src/x-badge.js': plain('x-badge', 'XBadge', '<span></span>'),
      'src/x-card.js': `const template = \`<div><x-badge>New</x-badge></div>\`;\nexport class XCard extends HTMLElement {\n  connectedCallback() { this.innerHTML = template; this.append(document.createElement('x-button')); }\n}\ncustomElements.define('x-card', XCard);\n`,
      'src/x-menu.js': plain('x-menu', 'XMenu', '<div title="place <x-badge></x-badge> beside it"><button type="button">Open</button><!-- <x-badge></x-badge> --><x-badged></x-badged></div>', "import './x-badge.js';\n/** Place <x-badge></x-badge> beside it. */", "hint = 'use <x-badge> for a count';"),
      'src/x-list.js': plain('x-list', 'XList', '<ul><x-list-row></x-list-row></ul>', "import './x-list-row.js';"),
      'src/x-list-row.js': plain('x-list-row', 'XListRow', '<li></li>', '/** A row of <x-list>, with <x-badge></x-badge> beside it. */'),
      'src/x-gone.js': "import { FarElement } from 'far-elements';\nexport class XGone extends FarElement {}\ncustomElements.define('x-gone', XGone);\n",
      'src/x-toolbar.js': plain('x-toolbar', 'XToolbar', '<div></div>', "import { XButton as Action } from './x-button.js';", 'open() { this.append(new Action()); }'),
    },
  },
};
