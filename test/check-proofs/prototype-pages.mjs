// Planted-fault proofs for the checks of a prototype's pages (Prototype with your real components): pages held to each
// other (product-conventions.mjs), the flow they make (prototype-flows.mjs), the states a page owes (prototype-states.mjs,
// page-quality.mjs), what a rebuilt page was wired to (page-wiring.mjs), a page in the system's own code
// (page-check.mjs), A2UI's messages against the declared version (a2ui-catalog.mjs), the drawn page's design review
// (prototype-visual.mjs), and the drawn page against its designed screen, at every width and as it is used
// (prototype-render.mjs: the fit and interaction checks run in Chrome). An invented Acme system.
import { LOST_VALUES_EXPRESSION, lostFired } from '../../lib/lost-values.mjs';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { STRESS_EXPRESSION, thrownBy, threwFired } from '../../lib/page-render.mjs';
import { habitFindings, fromComposition } from '../../lib/page-quality.mjs';
import { visualFindings, pageVisualFindings, sameStateFindings } from '../../lib/prototype-visual.mjs';
import { compareWithScreen, interactionLines, interactionKind, fitFindings, FIT_EXPRESSION, INTERACT_EXPRESSION } from '../../lib/prototype-render.mjs';
import { findChrome, launchChrome, connectCDP, openPage } from '../../lib/cdp.mjs';
import { pageFacts, deriveConventions, consistencyFindings, CONVENTION_SAID, conventionKind } from '../../lib/product-conventions.mjs';
import { flowFindings } from '../../lib/prototype-flows.mjs';
import { statesOwed, stateFindings } from '../../lib/prototype-states.mjs';
import { owedStates, fromPageTree } from '../../lib/page-quality.mjs';
import { wiringFindings } from '../../lib/page-wiring.mjs';
import { parseMarkup, splitSource, pageSystem, checkPage } from '../../lib/page-check.mjs';
import { unfitNames, a2uiVersion, versionMismatch } from '../../lib/a2ui-catalog.mjs';
import { tempDir } from '../helpers.mjs';

const F = 'prototype-with-your-real-components';

// ── product-conventions.mjs: one earlier page sets the convention, the page held to it differs in one thing ─────────
const A = ['button', 'chip'];
const page = ({ padding = 'padding/m', heading = 'm', body = 's', section = 'm', save = 'Save', saveWith = 'button', end = true, bar = true, need = 'a Missing box' } = {}) => ({
  component: 'Page', props: { padding },
  children: [
    ...(bar ? [{ component: 'AcmeTopBar', children: [{ component: 'Text', props: { as: 'p', text: 'Acme' } }] }] : []),
    { component: 'Text', props: { as: 'h1', text: 'Title', style: heading } },
    { component: 'Text', props: { as: 'h2', text: 'Part', style: section } },
    { component: 'Text', props: { as: 'p', text: 'Body', style: body } },
    need === 'a Missing box' ? { component: 'Missing', props: { need: 'on/off switch' } } : { component: 'chip', props: { Label: 'Push', standInFor: 'on/off switch' } },
    ...(end ? [] : [{ component: 'Text', props: { as: 'p', text: 'Footnote', style: body } }]),
    { component: 'Row', children: [{ component: saveWith, props: { Label: save } }, { component: 'button', props: { Label: 'Cancel' } }] },
    ...(end ? [] : [{ component: 'Text', props: { as: 'p', text: 'Last', style: body } }]),
  ],
});
const WHAT = CONVENTION_SAID;
const conventions = (here) => {
  const conv = deriveConventions({ account: { ...pageFacts(page(), { actionNames: A }), made: 1 }, billing: { ...pageFacts(page(), { actionNames: A }), made: 2 } });
  return consistencyFindings({ ...pageFacts(here, { actionNames: A }), made: 3 }, conv).map((d) => conventionKind(d) ?? d.what);
};
const planted = {
  'page-layout': { padding: 'padding/s' },
  'heading-style': { heading: 'l' },
  'text-style': { body: 'm' },
  'action-placement': { end: false },
  'page-frame': { bar: false },
  'action-words': { save: 'Submit' },
  'action-component': { saveWith: 'chip' },
  'need-answer': { need: 'chip as a stand-in' },
};

// A React component handed on by name alone, and a page that asks its file for a name.
const importing = async (names) => {
  const root = tempDir('proof-acme-import-');
  const put = (rel, text) => { const p = join(root, rel); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, text); };
  put('package.json', JSON.stringify({ name: '@acme/ds', version: '1.0.0', dependencies: { react: '19' } }));
  put('src/components/Shelf/Shelf.tsx', "import React from 'react';\nexport function Shelf({ label }: { label?: string }) { return <section>{label}</section>; }\n");
  const page = `import ${names} from '../src/components/Shelf/Shelf';\nexport default function P() { return (<main>${'<' + names.replace(/[{} ]/g, '')} /></main>); }`;
  return checkPage('prototypes/P.jsx', page, await pageSystem(root, {}), {}).findings.filter((f) => f.kind === 'import');
};
// ── page-check.mjs: a small Acme system in Vue, read once ────────────────────────────────────────────────────────
let acme = null;
const acmeSystem = () => (acme ??= (async () => {
  const root = tempDir('proof-acme-page-');
  const put = (rel, text) => { const p = join(root, rel); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, text); };
  put('ds-config.json', '{}');
  put('src/components/library/toolbars/Toolbar.vue', `<template><div class="toolbar"><slot name="start"/><slot/></div></template>
<script setup>
const props = defineProps({ divided: { type: Boolean, default: false } })
</script>`);
  put('src/components/library/search/SearchField.vue', `<template><input class="search-field" :placeholder="placeholder" @keyup.enter="emit('enter')"/></template>
<script setup>
const emit = defineEmits(['enter'])
const props = defineProps({ placeholder: { type: String, default: '' } })
</script>`);
  put('src/components/library/tabs/TabStrip.vue', `<template><div class="tab-strip"><button v-for="t in tabs" :key="t.id" @click="emit('picked', t.id)">{{ t.label }}</button></div></template>
<script setup>
const emit = defineEmits(['picked'])
/** Props received:
@tabs {Array} the tabs to show
	- id {String, Number} what picked sends back
	- label {String} the words on the tab
@look {String} how it looks [main (default), quiet]
*/
const props = defineProps({ tabs: { type: Array, required: true }, look: { type: String, default: 'main' } })
</script>`);
  put('src/components/library/disclosure/Disclosure.vue', `<template><details class="disclosure" :open="open" @toggle="emit('update:open', !open)"><slot/></details></template>
<script setup>
const emit = defineEmits(['update:open'])
const props = defineProps({ open: { type: Boolean, default: false } })
</script>`);
  const catalog = { components: { toolbar: { props: {} }, searchField: { props: {} }, tabStrip: { props: {} }, disclosure: { props: {} } } };
  return pageSystem(root, {}, catalog);
})());
const vuePage = (inner) => `<template>
  <toolbar>${inner}</toolbar>
</template>
<script setup>
import Toolbar from '@/components/library/toolbars/Toolbar'
import SearchField from '@/components/library/search/SearchField'
import TabStrip from '@/components/library/tabs/TabStrip'
import Disclosure from '@/components/library/disclosure/Disclosure'
import FancyGrid from './FancyGrid.vue'
const go = () => {}
const o = null
</script>`;
// The system as read, with what one check needs of it beside (a design box, the code's icons).
const checked = async (inner, file = 'prototypes/Orders.vue', { context = null, system = (s) => s } = {}) => checkPage(file, vuePage(inner), system(await acmeSystem()), { context }).findings;
const withWidth = (code) => (s) => ({ ...s, components: { ...s.components, SearchField: { ...s.components.SearchField, box: { minWidth: 200 }, codeBox: { minWidth: { field: 'min-width', code, value: `${code}px` } } } } });
const withIcons = (s) => ({ ...s, icons: ['search', 'close'], iconRenames: new Map() });
const oneSearch = { limits: [{ component: 'SearchField', max: 1, per: 'page', sentence: 'One search per page.', from: 'guidelines.md' }], components: {}, rules: [], inside: [] };
const said = (purpose) => ({ components: { SearchField: { purpose } }, rules: [], limits: [], inside: [] });

// ── page-quality.mjs habits, on a composition ────────────────────────────────────────────────────────────────────
const habits = (...children) => habitFindings(fromComposition({ component: 'Page', children }), { templates: [] });
const sits = (...children) => habitFindings(fromComposition({ component: 'Page', children }), { placements: [{ kind: 'placement', place: 'last', component: 'AcmeButton', props: { variant: 'primary' } }] });
const btn = (Label, variant = 'secondary', more = {}) => ({ component: 'AcmeButton', props: { Label, variant, ...more } });
const h = (as, text) => ({ component: 'Text', props: { as, text } });

// ── prototype-visual.mjs: what the browser read of the drawn page, judged ────────────────────────────────────────
const vbox = (path, name, left, top, w = 100, hh = 20) => ({ path, name, left, right: left + w, top, bottom: top + hh });
const reviewed = (change = () => {}) => {
  const facts = {
    containers: [{ path: '0', name: 'Page', engine: true, row: false, grid: false, align: 'flex-start', kids: [vbox('0.0', 'Text', 16, 16), vbox('0.1', 'field', 16, 48), vbox('0.2', 'Row', 16, 80)], gaps: [12, 12] },
      { path: '0.2', name: 'Row', engine: true, row: true, grid: false, align: 'flex-start', kids: [vbox('0.2.0', 'buttonPrimary', 16, 80), vbox('0.2.1', 'buttonSecondary', 124, 80)], gaps: [8] }],
    texts: [{ text: 'Billing', chars: 7, size: 20, weight: 700, level: 1, lines: 1, path: '0.0' }, { text: 'Card number', chars: 11, size: 13, weight: 400, level: 0, lines: 1, path: '0.1' }],
    primaries: [{ path: '0.2.0', name: 'buttonPrimary', text: 'Save' }],
  };
  change(facts);
  return visualFindings(facts).findings;
};

// ── prototype-render.mjs: the drawn page against its designed screen (an invented capture in the test fixtures) ──
const HERE = dirname(fileURLToPath(import.meta.url));
const screen = () => JSON.parse(readFileSync(join(HERE, '..', 'fixtures', 'tidepool-figma', 'src', 'figma', 'figma-screen-layout.snapshot.json'), 'utf8')).screens[0];
const screenCatalog = { components: { button: {}, chip: {}, field: {}, tag: {} } };
const redraw = { component: 'Page', props: {}, children: [
  { component: 'Text', props: { text: 'Settings' } },
  { component: 'field', props: {} },
  { component: 'Row', props: {}, children: [{ component: 'chip', props: { Label: 'Filter' } }, { component: 'chip', props: { Label: 'Filter' } }, { component: 'tag', props: { Label: 'New' } }] },
  { component: 'button', props: { Label: 'Save' } },
] };
const drawnAs = (change = () => {}) => {
  const r = [
    { path: '0', x: 0, y: 0, w: 360, h: 180, pad: [12, 12, 12, 12], gaps: [12, 12, 12] },
    { path: '0.0', x: 12, y: 12, w: 56, h: 20, fontSize: 14 },
    { path: '0.1', x: 12, y: 44, w: 200, h: 36 },
    { path: '0.2', x: 12, y: 92, w: 256, h: 32, gaps: [8, 8] },
    { path: '0.2.0', x: 12, y: 92, w: 80, h: 24 }, { path: '0.2.1', x: 100, y: 92, w: 80, h: 32 }, { path: '0.2.2', x: 188, y: 92, w: 80, h: 20 },
    { path: '0.3', x: 12, y: 136, w: 80, h: 32 },
  ];
  change((p) => r.find((x) => x.path === p));
  return compareWithScreen(redraw, r, screen(), { mode: 'redraw', catalog: screenCatalog });
};

// ── prototype-render.mjs in Chrome: a page shaped as the engine draws one (#pt-canvas, data-pt-path) ────────────
// One browser a run, closed before it returns: a proof leaves nothing open behind it.
async function inChrome(html, expression, { width = null } = {}) {
  const chrome = findChrome({ playwright: true });
  if (!chrome) throw new Error('these proofs run in Chrome: set CHROME_PATH');
  const b = await launchChrome(chrome, { tmpPrefix: 'proof-render-' });
  try {
    const { send } = await connectCDP(b.wsUrl);
    const { sessionId } = await openPage(send, 'about:blank');
    if (width) await send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false }, sessionId);
    await send('Page.navigate', { url: `data:text/html,${encodeURIComponent(html)}` }, sessionId);
    await new Promise((r) => setTimeout(r, 300));
    const got = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessionId);
    if (got.exceptionDetails) throw new Error(got.exceptionDetails.exception?.description ?? 'the page threw');
    return got.result?.value ?? [];
  } finally { b.kill(); }
}
const fitPage = (inner) => `<!doctype html><html><body style="margin:0"><script>window.__ptShow = () => {}</script><div id="pt-canvas"><div data-pt-path="0">${inner}</div></div></body></html>`;
// Read as a run reads it: what the page measured, gathered by fitFindings.
const fit = async (inner, { phone = false } = {}) => fitFindings([{ state: 'default', width: 'Desktop', longer: false, issues: await inChrome(fitPage(inner), FIT_EXPRESSION('default', false, phone)) }]);
const asPage = async (inner) => fitFindings([{ state: 'default', width: 'Desktop', longer: false, issues: (await inChrome(`<!doctype html><html><body><div data-dse-component="page"><div data-dse-case>${inner}</div></div></body></html>`, STRESS_EXPRESSION('page', false, false), { width: 1280 })).issues }]);
const threwOf = (...details) => threwFired(details.map((d) => ({ kind: 'threw', ...thrownBy(d) })));
const lostOf = async (css) => lostFired(await inChrome(`<!doctype html><html><head><style>${css}</style></head><body><div class="bar">Words</div></body></html>`, LOST_VALUES_EXPRESSION()));
const choices = (name) => `<section style="min-height:140px"><h2>${name}</h2>${'<label style="display:block"><input type="radio"> One</label>'.repeat(3)}</section>`;
const tried = async (inner, script = '') => interactionLines(await inChrome(`<!doctype html><html><body><div id="pt-canvas">${inner}</div><script>${script}</script></body></html>`, INTERACT_EXPRESSION()))
  .map((l) => interactionKind(l) ?? l);
// An opener and its overlay, each part of how it should behave switched on or off.
const opener = ({ opens = true, focus = true, escape = true, back = true } = {}) => tried('<button data-pt-opens="menu" onclick="openMenu()">Menu</button>', `
  function openMenu() { ${opens ? `const l = document.createElement('div'); l.setAttribute('data-pt-layer', 'menu'); l.innerHTML = '<div data-pt-overlay="menu"><button>Close</button></div>'; document.body.appendChild(l); ${focus ? "l.querySelector('button').focus();" : ''}` : ''} }
  document.addEventListener('keydown', (e) => { if (e.key !== 'Escape' || ${escape ? 'false' : 'true'}) return; const l = document.querySelector('[data-pt-layer]'); if (l) { l.remove(); ${back ? "document.querySelector('[data-pt-opens]').focus();" : ''} } });`);

// ── page-quality.mjs: a page in code, read as the prototype check reads it ───────────────────────────────────────
const owed = (file, text) => {
  const src = splitSource(file, text);
  const tree = parseMarkup(src.markup, { syntax: src.syntax, line: src.line });
  const mark = (n) => { for (const c of n.children ?? []) { c.system = /^Acme/.test(c.tag) ? c.tag : null; mark(c); } };
  mark(tree);
  return owedStates(fromPageTree(tree, src.markup), { markup: src.markup, script: src.script, components: ['AcmeEmpty', 'AcmeFieldError', 'AcmeSkeleton'], templates: ['AcmePage'] });
};

// ── prototype-states.mjs ─────────────────────────────────────────────────────────────────────────────────────────
const stateCatalog = { components: { card: { props: {} }, emptyState: { props: {} } } };
const listPage = { component: 'Page', children: [{ id: 'list', component: 'Stack', children: [{ component: 'card' }, { component: 'card' }] }] };
const owedOf = (states) => stateFindings(statesOwed(listPage, { context: { components: {}, rules: [] }, catalog: stateCatalog }), states);

// ── prototype-flows.mjs ──────────────────────────────────────────────────────────────────────────────────────────
const flowPage = (h, to) => ({ component: 'Page', children: [{ component: 'Text', props: { as: 'h1', text: h } }, ...(to ? [{ id: 'next', component: 'button', props: { Label: 'Continue', goesTo: to } }] : [])] });
const flowOf = (pages) => flowFindings(Object.fromEntries(Object.entries(pages).map(([n, [h, to]]) => [n, { ui: flowPage(h, to), heading: h }])));

// ── page-wiring.mjs ──────────────────────────────────────────────────────────────────────────────────────────────
const wiring = { wires: [{ kind: 'link', value: '/docs', element: 'a' }], said: [] };
const rebuilt = (wired) => ({ component: 'Page', children: [{ component: 'Link', props: { text: 'Docs' }, ...(wired ? { wiring: { href: '/docs' } } : {}) }] });

// ── a2ui-catalog.mjs: each finding as the module says it, labelled ───────────────────────────────────────────────
const a2ui = ({ cfg = { a2ui: { version: '1.0' } }, said = ['1.0'], catalog = { components: { Button: { props: { label: { type: 'text' } } } } } } = {}) => {
  const out = [];
  const v = a2uiVersion(cfg, 'Acme');
  if (v?.error) out.push(/names no version/.test(v.error) ? 'version-missing' : 'version-not-written');
  if (v?.version && versionMismatch(said, v.version)) out.push('version-mismatch');
  if (unfitNames(catalog).length) out.push('unfit-name');
  return out;
};

export const proofs = {
  ...Object.fromEntries(WHAT.map(([kind]) => [`product-conventions.mjs:${kind}`, {
    planted: async () => conventions(page(planted[kind])),
    clean: async () => conventions(page()),
  }])),
  'prototype-flows.mjs:flow': {
    planted: async () => flowOf({ cart: ['Cart', 'shipping'], payment: ['Payment'] }),
    clean: async () => flowOf({ cart: ['Cart', 'shipping'], shipping: ['Shipping'] }),
  },
  'prototype-states.mjs:state': {
    planted: async () => owedOf([]),
    clean: async () => owedOf([{ name: 'empty' }]),
  },
  'page-quality.mjs:empty': {
    planted: async () => owed('List.vue', '<template><AcmePage><h1>Orders</h1><AcmeTable :rows="rows" /></AcmePage></template>'),
    clean: async () => owed('List.vue', '<template><AcmePage><h1>Orders</h1><AcmeTable v-if="rows.length" :rows="rows" /><AcmeEmpty v-else /></AcmePage></template>'),
  },
  'page-quality.mjs:error': {
    planted: async () => owed('Form.vue', '<template><AcmePage><h1>Name</h1><label>Name<input /></label></AcmePage></template>'),
    clean: async () => owed('Form.vue', '<template><AcmePage><h1>Name</h1><label>Name<input /></label><AcmeFieldError /></AcmePage></template>'),
  },
  'page-quality.mjs:loading': {
    planted: async () => owed('Load.vue', "<template><AcmePage><h1>Plan</h1></AcmePage></template>\n<script setup>const plan = await fetch('/plan')</script>"),
    clean: async () => owed('Load.vue', "<template><AcmePage><h1>Plan</h1><AcmeSkeleton /></AcmePage></template>\n<script setup>const plan = await fetch('/plan')</script>"),
  },
  'page-wiring.mjs:wiring': {
    planted: async () => wiringFindings(rebuilt(false), wiring),
    clean: async () => wiringFindings(rebuilt(true), wiring),
  },
  'page-check.mjs:import': {
    planted: async () => importing('{ Shelves }'),
    clean: async () => importing('{ Shelf }'),
  },
  'page-check.mjs:prop': {
    planted: async () => checked('<search-field plaecholder="Find"/>'),
    clean: async () => checked('<search-field placeholder="Find"/>'),
  },
  'page-check.mjs:event': {
    planted: async () => checked('<search-field @entr="go"/>'),
    clean: async () => checked('<search-field @enter="go"/>'),
  },
  'page-check.mjs:model': {
    planted: async () => checked('<search-field v-model:open="o"/>'),
    clean: async () => checked('<search-field/>'),
  },
  'page-check.mjs:slot': {
    planted: async () => checked('<template #end><search-field/></template>'),
    clean: async () => checked('<template #start><search-field/></template>'),
  },
  'page-check.mjs:file': {
    planted: async () => checked('<search-field/>', 'prototypes/Orders.txt'),
    clean: async () => checked('<search-field/>', 'prototypes/Orders.vue'),
  },
  'a2ui-catalog.mjs:version-mismatch': {
    planted: async () => a2ui({ said: ['0.9'] }),
    clean: async () => a2ui(),
  },
  'a2ui-catalog.mjs:version-not-written': {
    planted: async () => a2ui({ cfg: { a2ui: { version: '0.8' } } }),
    clean: async () => a2ui(),
  },
  'a2ui-catalog.mjs:version-missing': {
    planted: async () => a2ui({ cfg: { a2ui: {} } }),
    clean: async () => a2ui(),
  },
  'a2ui-catalog.mjs:unfit-name': {
    planted: async () => a2ui({ catalog: { components: { Button: { props: { 'aria-label': { type: 'text' } } } } } }),
    clean: async () => a2ui(),
  },

  // page-quality.mjs habits
  'page-quality.mjs:nested': {
    planted: async () => habits({ component: 'AcmeCard', children: [{ component: 'AcmeCard', children: [h('p', 'Inner')] }] }),
    clean: async () => habits({ component: 'AcmeCard', children: [h('p', 'Inner')] }),
  },
  'page-quality.mjs:off': {
    planted: async () => habitFindings(fromComposition({ component: 'Page', children: [btn('Send', 'primary', { disabled: true })] }), { script: 'const all = [];' }),
    clean: async () => habitFindings(fromComposition({ component: 'Page', children: [btn('Send', 'primary', { disabled: '{!all}' })] }), { script: 'const [all, setAll] = useState(false);' }),
  },
  'page-quality.mjs:deaf': {
    planted: async () => habitFindings(fromComposition({ component: 'Page', children: [{ component: 'AcmeUpload', props: {} }] }), { script: 'const all = [];' }),
    clean: async () => habitFindings(fromComposition({ component: 'Page', children: [{ component: 'AcmeUpload', props: { onChange: '{take}' } }] }), { script: 'const all = [];' }),
  },
  'page-quality.mjs:primary': {
    planted: async () => habits(btn('Save', 'primary'), btn('Send', 'primary')),
    clean: async () => habits(btn('Save', 'primary'), btn('Send')),
  },
  'page-quality.mjs:destructive': {
    planted: async () => habits(btn('Delete', 'primary')),
    clean: async () => habits(btn('Delete')),
  },
  'page-quality.mjs:stacked': {
    planted: async () => habits({ component: 'AcmeDialog', children: [{ component: 'AcmeDialog', children: [h('p', 'Sure?')] }] }),
    clean: async () => habits({ component: 'AcmeDialog', children: [h('p', 'Sure?')] }),
  },
  'page-quality.mjs:dialog-primary': {
    planted: async () => habits({ component: 'AcmeDialog', children: [btn('Save', 'primary'), btn('Done', 'primary')] }),
    clean: async () => habits({ component: 'AcmeDialog', children: [btn('Save', 'primary'), btn('Done')] }),
  },
  'page-quality.mjs:dialog-destructive': {
    planted: async () => habits({ component: 'AcmeDialog', children: [btn('Delete', 'primary')] }),
    clean: async () => habits({ component: 'AcmeDialog', children: [btn('Delete', 'primary', { danger: true })] }),
  },
  'page-quality.mjs:heading': {
    planted: async () => habits(h('h1', 'Orders'), h('h3', 'Open')),
    clean: async () => habits(h('h1', 'Orders'), h('h2', 'Open')),
  },
  'page-quality.mjs:placeholder': {
    planted: async () => habits({ component: 'AcmeField', props: { placeholder: 'Name' } }),
    clean: async () => habits({ component: 'AcmeField', props: { placeholder: 'Ada', label: 'Name' } }),
  },
  'page-quality.mjs:alerts': {
    planted: async () => habits({ component: 'AcmeAlert' }, { component: 'AcmeBanner' }),
    clean: async () => habits({ component: 'AcmeAlert' }),
  },
  'page-quality.mjs:placement': {
    planted: async () => sits(btn('Save', 'primary'), btn('Cancel')),
    clean: async () => sits(btn('Cancel'), btn('Save', 'primary')),
  },
  'page-quality.mjs:flat': {
    planted: async () => habits({ component: 'AcmeSection' }, { component: 'AcmeSection' }, { component: 'AcmeSection' }),
    clean: async () => habits(h('h1', 'Account'), { component: 'AcmeSection' }, { component: 'AcmeSection' }, { component: 'AcmeSection' }),
  },

  // page-check.mjs, the checks a page in code is held to beyond its props, events and slots
  'page-check.mjs:component': {
    planted: async () => checked('<fancy-grid/>'),
    clean: async () => checked('<search-field/>'),
  },
  'page-check.mjs:value': {
    planted: async () => checked('<tab-strip look="loud" :tabs="[{ id: 1, label: \'Open\' }]"/>'),
    clean: async () => checked('<tab-strip look="quiet" :tabs="[{ id: 1, label: \'Open\' }]"/>'),
  },
  'page-check.mjs:gap': {
    planted: async () => checked('<div data-missing=""></div>'),
    clean: async () => checked('<div data-missing="order timeline"></div>'),
  },
  'page-check.mjs:style': {
    planted: async () => checked('<search-field style="color: red"/>'),
    clean: async () => checked('<search-field/>'),
  },
  'page-check.mjs:shape': {
    planted: async () => checked('<tab-strip :tabs="[{ id: 1, lable: \'Open\' }]"/>'),
    clean: async () => checked('<tab-strip :tabs="[{ id: 1, label: \'Open\' }]"/>'),
  },
  'page-check.mjs:controlled': {
    planted: async () => checked('<disclosure>More</disclosure>'),
    clean: async () => checked('<disclosure v-model:open="o">More</disclosure>'),
  },
  'page-check.mjs:rule': {
    planted: async () => checked('<search-field/><search-field/>', undefined, { context: oneSearch }),
    clean: async () => checked('<search-field/>', undefined, { context: oneSearch }),
  },
  'page-check.mjs:icon': {
    planted: async () => checked('<search-field icon="serch"/>', undefined, { system: withIcons }),
    clean: async () => checked('<search-field icon="search"/>', undefined, { system: withIcons }),
  },
  'page-check.mjs:width': {
    planted: async () => checked('<search-field/>', undefined, { system: withWidth(120) }),
    clean: async () => checked('<search-field/>', undefined, { system: withWidth(200) }),
  },
  'page-check.mjs:behaviour': {
    planted: async () => checked('<search-field @filter="go"/>', undefined, { context: said('Finds a record by its name.') }),
    clean: async () => checked('<search-field @filter="go"/>', undefined, { context: said('Finds and filters the records of a list.') }),
  },

  // prototype-visual.mjs
  'prototype-visual.mjs:align': {
    planted: async () => reviewed((f) => { f.containers[0].kids[1].left = 22; f.containers[0].kids[1].right = 122; }),
    clean: async () => reviewed(),
  },
  'prototype-visual.mjs:rhythm': {
    planted: async () => reviewed((f) => { f.containers[0].gaps = [12, 20]; }),
    clean: async () => reviewed(),
  },
  'prototype-visual.mjs:touching': {
    planted: async () => reviewed((f) => { f.containers[1].gaps = [0]; }),
    clean: async () => reviewed(),
  },
  'prototype-visual.mjs:edge': {
    planted: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 1440, edge: [{ text: 'Sign in', room: 0 }] }),
    clean: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 1440, edge: [] }),
  },
  'prototype-visual.mjs:stretched': {
    planted: async () => pageVisualFindings({ titled: true, near: [], texts: [], stretched: [{ text: 'Email', width: 1312 }] }),
    clean: async () => pageVisualFindings({ titled: true, near: [], texts: [], stretched: [] }),
  },
  'prototype-visual.mjs:uneven': {
    planted: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 1280, uneven: [{ a: 'Next order', b: 'This month', off: 75 }] }),
    clean: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 1280, uneven: [] }),
  },
  'prototype-visual.mjs:figures': {
    planted: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 1280, figures: ['Total'] }),
    clean: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 1280, figures: [] }),
  },
  'prototype-visual.mjs:flat': {
    planted: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 1280, flat: { pairs: 5, like: 'Order one' } }),
    clean: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 1280, flat: null }),
  },
  'prototype-visual.mjs:short': {
    planted: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 1280, short: [{ of: 'Order late', off: 190 }] }),
    clean: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 1280, short: [] }),
  },
  'prototype-visual.mjs:joined': {
    planted: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 1280, joined: [{ a: 'Order one', b: 'Done' }] }),
    clean: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 1280, joined: [] }),
  },
  'prototype-visual.mjs:heavy': {
    planted: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 1280, heavy: ['Choose file', 'Replace file'] }),
    clean: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 1280, heavy: [] }),
  },
  'prototype-visual.mjs:hollow': {
    planted: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 1280, hollow: [{ room: 280, columns: 2 }] }),
    clean: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 1280, hollow: [] }),
  },
  'prototype-visual.mjs:against': {
    planted: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 1280, against: [{ text: 'This month', gap: 0 }] }),
    clean: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 1280, against: [] }),
  },
  'prototype-visual.mjs:blunt': {
    planted: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 1280, blunt: ['Too big'] }),
    clean: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 1280, blunt: [] }),
  },
  'prototype-visual.mjs:twice': {
    planted: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 1280, twice: ['Too big'] }),
    clean: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 1280, twice: [] }),
  },
  'prototype-visual.mjs:muted': {
    planted: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 1280, muted: [{ title: 'Usage', figure: '312 kWh' }] }),
    clean: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 1280, muted: [] }),
  },
  'prototype-visual.mjs:shell': {
    planted: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 1280, shell: { bar: true, icons: false } }),
    clean: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 1280, shell: { bar: false, icons: false } }),
  },
  'prototype-visual.mjs:vague': {
    planted: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 1280, vague: [{ word: 'Add', times: 3 }] }),
    clean: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 1280, vague: [] }),
  },
  'prototype-visual.mjs:half': {
    planted: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 1280, half: ['View bill'] }),
    clean: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 1280, half: [] }),
  },
  'prototype-visual.mjs:headless': {
    planted: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 1280, headless: [['Order', 'Total']] }),
    clean: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 1280, headless: [] }),
  },
  'prototype-visual.mjs:tall': {
    planted: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 1280, tall: [96] }),
    clean: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 1280, tall: [] }),
  },
  'prototype-visual.mjs:raw': {
    planted: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 1280, raw: ['Remove'] }),
    clean: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 1280, raw: [] }),
  },
  'prototype-visual.mjs:echo': {
    planted: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 1280, echo: ['Replace one', 'Replace two', 'Replace three'] }),
    clean: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 1280, echo: [] }),
  },
  'prototype-visual.mjs:ragged': {
    planted: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 1280, ragged: [{ text: 'Reading overdue', short: 120 }] }),
    clean: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 1280, ragged: [] }),
  },
  'prototype-visual.mjs:samestate': {
    planted: async () => sameStateFindings('Orders'),
    clean: async () => sameStateFindings(null),
  },
  'prototype-visual.mjs:crammed': {
    planted: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 1280, crammed: [{ text: 'One', room: 0 }, { text: 'Two', room: 8 }] }),
    clean: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 1280, crammed: [] }),
  },
  'prototype-visual.mjs:stepped': {
    planted: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 1280, stepped: { step: 16 } }),
    clean: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 1280, stepped: null }),
  },
  'prototype-visual.mjs:slim': {
    planted: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 1280, slim: { width: 290, long: 900 } }),
    clean: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 1280, slim: null }),
  },
  'prototype-visual.mjs:between': {
    planted: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 1280, between: [{ text: 'One', above: 8, below: 8 }, { text: 'Two', above: 8, below: 8 }] }),
    clean: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 1280, between: [] }),
  },
  'prototype-visual.mjs:halfway': {
    planted: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 1280, halfway: [{ text: 'One', short: 300 }, { text: 'Two', short: 300 }] }),
    clean: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 1280, halfway: [] }),
  },
  'prototype-visual.mjs:packed': {
    planted: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 1280, packed: ['Order 12'] }),
    clean: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 1280, packed: [] }),
  },
  'prototype-visual.mjs:adrift': {
    planted: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 1280, adrift: [48] }),
    clean: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 1280, adrift: [] }),
  },
  'prototype-visual.mjs:pulled': {
    planted: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 1280, pulled: ['Done'] }),
    clean: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 1280, pulled: [] }),
  },
  'prototype-visual.mjs:tight': {
    planted: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 1280, tight: [{ text: 'What the order holds' }] }),
    clean: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 1280, tight: [] }),
  },
  'prototype-visual.mjs:unset': {
    planted: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 1280, unset: ['--acme-interactive'] }),
    clean: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 1280, unset: [] }),
  },
  'prototype-visual.mjs:late': {
    planted: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 375, late: { at: 790 } }),
    clean: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 375, late: null }),
  },
  'prototype-visual.mjs:shout': {
    planted: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 1280, shout: { of: 4, like: 'Order one', title: 'Orders' } }),
    clean: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 1280, shout: null }),
  },
  'prototype-visual.mjs:aslant': {
    planted: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 1584, aslant: { left: 40, right: 1000 } }),
    clean: async () => pageVisualFindings({ titled: true, near: [], texts: [], wide: 1584, aslant: null }),
  },
  'prototype-visual.mjs:aside': {
    planted: async () => pageVisualFindings({ titled: true, near: [], texts: [], aside: [{ gone: ['Amount', 'Status'], of: 5 }] }),
    clean: async () => pageVisualFindings({ titled: true, near: [], texts: [], aside: [] }),
  },
  'prototype-visual.mjs:untitled': {
    planted: async () => pageVisualFindings({ titled: false, near: [], texts: [] }),
    clean: async () => pageVisualFindings({ titled: true, near: [], texts: [] }),
  },
  'prototype-visual.mjs:spacings': {
    planted: async () => reviewed((f) => { for (const [i, g] of [4, 6, 10, 14, 18].entries()) f.containers.push({ path: `0.${i + 3}`, name: 'Stack', engine: true, row: false, grid: false, align: 'flex-start', kids: [], gaps: [g] }); }),
    clean: async () => reviewed(),
  },
  'prototype-visual.mjs:primary': {
    planted: async () => reviewed((f) => { f.primaries.push({ path: '0.2.1', name: 'buttonPrimary', text: 'Cancel' }); }),
    clean: async () => reviewed(),
  },
  'prototype-visual.mjs:hierarchy': {
    planted: async () => reviewed((f) => { f.texts[0].size = 12; }),
    clean: async () => reviewed(),
  },
  'prototype-visual.mjs:reading': {
    planted: async () => reviewed((f) => { f.texts.push({ text: 'x'.repeat(240), chars: 240, size: 13, weight: 400, level: 0, lines: 2, path: '0.3' }); }),
    clean: async () => reviewed((f) => { f.texts.push({ text: 'x'.repeat(240), chars: 240, size: 13, weight: 400, level: 0, lines: 4, path: '0.3' }); }),
  },

  // prototype-render.mjs: against the designed screen
  'prototype-render.mjs:page': {
    planted: async () => drawnAs((at) => { at('0').pad = [8, 8, 8, 8]; }),
    clean: async () => drawnAs(),
  },
  'prototype-render.mjs:place': {
    planted: async () => drawnAs((at) => { at('0.3').y = 144; }),
    clean: async () => drawnAs(),
  },
  'prototype-render.mjs:text': {
    planted: async () => drawnAs((at) => { at('0.0').fontSize = 16; }),
    clean: async () => drawnAs(),
  },
  'prototype-render.mjs:size': {
    planted: async () => drawnAs((at) => { at('0.3').h = 40; }),
    clean: async () => drawnAs(),
  },

  // prototype-render.mjs in Chrome: every width, the words as they fit
  'prototype-render.mjs:wide': {
    planted: async () => fit('<div data-pt-path="0.0" style="width:3000px">Wide</div>'),
    clean: async () => fit('<div data-pt-path="0.0" style="width:100px">Wide</div>'),
  },
  'prototype-render.mjs:cut': {
    planted: async () => fit('<div data-pt-path="0.0" data-pt-component="tag" style="width:40px;overflow:hidden;white-space:nowrap">A long label here</div>'),
    clean: async () => fit('<div data-pt-path="0.0" data-pt-component="tag" style="width:400px;overflow:hidden;white-space:nowrap">A long label here</div>'),
  },
  'prototype-render.mjs:spill': {
    planted: async () => fit('<div data-pt-path="0.0" data-pt-component="tag" style="width:40px"><span style="white-space:nowrap">A long label here</span></div>'),
    clean: async () => fit('<div data-pt-path="0.0" data-pt-component="tag" style="width:400px"><span style="white-space:nowrap">A long label here</span></div>'),
  },
  'prototype-render.mjs:wraps': {
    planted: async () => fit('<button data-pt-path="0.0" data-pt-component="button" style="width:40px">Save all changes</button>'),
    clean: async () => fit('<button data-pt-path="0.0" data-pt-component="button" style="width:300px">Save all changes</button>'),
  },
  // page-render.mjs, a page written in the product's own code: a word whole, groups side by side, nothing thrown
  'prototype-render.mjs:split': {
    planted: async () => asPage('<p style="width:40px;overflow-wrap:anywhere">Treatment</p>'),
    clean: async () => asPage('<p style="width:400px;overflow-wrap:anywhere">Treatment</p>'),
  },
  'prototype-render.mjs:empty': {
    planted: async () => asPage(`<div style="width:1000px">${choices('Size')}${choices('Colour')}</div>`),
    clean: async () => asPage(`<div style="width:1000px;display:grid;grid-template-columns:1fr 1fr">${choices('Size')}${choices('Colour')}</div>`),
  },
  'prototype-render.mjs:lostvalue': {
    planted: async () => lostOf('.bar{padding:var(--bar-pad)}'),
    clean: async () => lostOf(':root{--bar-pad:8px}.bar{padding:var(--bar-pad);margin:var(--bar-gap, 4px)}'),
  },
  'prototype-render.mjs:threw': {
    planted: async () => threwOf({ exception: { description: 'TypeError: no rows' } }),
    clean: async () => threwOf(),
  },
  'prototype-render.mjs:target': {
    planted: async () => fit('<button data-pt-path="0.0" style="width:16px;height:16px;padding:0">x</button><button data-pt-path="0.1" style="width:16px;height:16px;padding:0">y</button>', { phone: true }),
    clean: async () => fit('<button data-pt-path="0.0" style="width:44px;height:44px;padding:0">x</button><p style="padding:40px"><button data-pt-path="0.1" style="width:16px;height:16px;padding:0">y</button></p>', { phone: true }),
  },

  // prototype-render.mjs in Chrome: how the drawn page works when it is used
  'prototype-render.mjs:opens-nothing': { planted: async () => opener({ opens: false }), clean: async () => opener() },
  'prototype-render.mjs:focus-outside': { planted: async () => opener({ focus: false }), clean: async () => opener() },
  'prototype-render.mjs:no-escape': { planted: async () => opener({ escape: false }), clean: async () => opener() },
  'prototype-render.mjs:focus-not-back': { planted: async () => opener({ back: false }), clean: async () => opener() },
  'prototype-render.mjs:panel-broken': {
    planted: async () => tried('<input readonly aria-label="Day" onclick="months.length">'),
    clean: async () => tried('<input readonly aria-label="Day" onclick="days.hidden = false"><div id="days" hidden><b>1</b><b>2</b></div>'),
  },
  'prototype-render.mjs:field-no-typing': {
    planted: async () => tried('<input readonly value="Ada">'),
    clean: async () => tried('<input value="Ada">'),
  },
  'prototype-render.mjs:toggle-stuck': {
    planted: async () => tried('<button aria-pressed="false">Bold</button>'),
    clean: async () => tried('<button aria-pressed="false" onclick="this.setAttribute(\'aria-pressed\', String(this.getAttribute(\'aria-pressed\') !== \'true\'))">Bold</button>'),
  },
  'prototype-render.mjs:shows-nothing': {
    planted: async () => tried('<button aria-expanded="false" aria-controls="more">More</button><div id="more" hidden>Details</div>'),
    clean: async () => tried('<button aria-expanded="false" aria-controls="more" onclick="const p = document.getElementById(\'more\'); p.hidden = !p.hidden; this.setAttribute(\'aria-expanded\', String(!p.hidden))">More</button><div id="more" hidden>Details</div>'),
  },
  'prototype-render.mjs:acts-nothing': {
    planted: async () => tried('<button>Refresh</button>'),
    clean: async () => tried('<button onclick="this.textContent = \'Refreshed\'">Refresh</button>'),
  },
};
