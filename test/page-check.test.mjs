// A prototype written in the system's own code is held to the system: only its components, each given only what it
// takes, where the documentation puts it. An invented Acme system, in Vue and in JSX.
import { test } from 'node:test';
import { docCoverage } from '../lib/doc-coverage.mjs';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { docFields, readLiteral, literalBindings, shapeFindings, requiredKeys, UNKNOWN } from '../lib/prop-shapes.mjs';
import { parseMarkup, splitSource, pageSystem, checkPage, partOf, usageCards, boxLine, pageConventions, pageCache, pageHookCheck, importedComponents, importsOf, exportsOf, recordInventions } from '../lib/page-check.mjs';
import { tempDir } from './helpers.mjs';

const put = (root, rel, text) => { const p = join(root, rel); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, text); };

function acme() {
  const root = tempDir('acme-page-');
  put(root, 'ds-config.json', '{}');
  put(root, 'src/components/library/tabs/TabStrip.vue', `<template><div class="tab-strip"><button v-for="t in tabs" :key="t.id" @click="emit('picked', t.id)">{{ t.label }}</button></div></template>
<script setup>
const emit = defineEmits(['picked'])
/** Props received:
@tabs {Array} the tabs to show
	- id {String, Number} what picked sends back
	- label {String} the words on the tab
	- selected {Boolean} the tab shown
@look {String} how it looks [main (default), quiet]
*/
const props = defineProps({ tabs: { type: Array, required: true }, look: { type: String, default: 'main' }, compact: { type: Boolean, default: false } })
</script>`);
  put(root, 'src/components/library/toolbars/Toolbar.vue', `<template><div class="toolbar"><slot name="start"/><slot/></div></template>
<script setup>
const props = defineProps({ divided: { type: Boolean, default: false } })
</script>`);
  put(root, 'src/components/library/search/SearchField.vue', `<template><input class="search-field" :placeholder="placeholder" @keyup.enter="emit('enter')"/></template>
<script setup>
const emit = defineEmits(['enter'])
const props = defineProps({ placeholder: { type: String, default: '' } })
</script>`);
  put(root, 'src/components/templates/ListPage.vue', `<template><main class="list-page"><header><slot name="header"/></header><slot/></main></template>
<script setup>
const props = defineProps({ title: { type: String, default: '' } })
</script>`);
  put(root, 'src/components/library/badges/Badge.jsx', `export function Badge({ tone = 'info', label, onDismiss }) {
  return <span className="badge">{label}</span>
}
Badge.propTypes = {}
/** @tone {String} its colour [info (default), warn] */
`);
  put(root, 'src/views/Orders.vue', `<template><list-page title="Orders"><template #header><tab-strip :tabs="tabs" @picked="pick"/></template></list-page></template>
<script setup>
import { ref } from 'vue'
import ListPage from '@/components/templates/ListPage'
import TabStrip from '@/components/library/tabs/TabStrip'
const tabs = ref([{ id: 'a', label: 'Open' }, { id: 'b', label: 'Closed' }, { id: 'c', label: 'All', selected: true }])
const pick = () => {}
</script>`);
  const catalog = { components: { tabStrip: { props: {} }, toolbar: { props: {} }, searchField: { props: {} }, listPage: { props: {} }, badge: { props: {} } } };
  const context = {
    inside: [{ component: 'SearchField', within: ['Toolbar'], sentence: '`searchField` only inside the toolbar.', from: 'Orders page', owned: false }],
    limits: [], components: {},
    rules: [{ title: 'List Page Template (templates, intent layer)', text: 'A list of records starts here.' }],
  };
  return { root, catalog, context };
}

test('a doc comment\'s fields, a literal as written, and the data a component is given against what it takes', () => {
  const f = docFields('/** @tabs {Array} the tabs\n\t- id {String, Number} x\n\t- badge {Object} with:\n\t\t-tone {String} y\n@look {String} z */');
  assert.deepEqual(Object.keys(f.tabs), ['id', 'badge']);
  assert.deepEqual(Object.keys(f.tabs.badge.fields), ['tone']);
  const v = readLiteral("ref([{ id: 1, label: 'A', ...rest }, { id, label: `B` }])");
  assert.equal(v[0].label, 'A');
  assert.equal(v[1].id, UNKNOWN, 'a shorthand key is there, its value unknown');
  assert.deepEqual(Object.keys(literalBindings('const tabs = ref([{ id: 1 }])\nlet n = 2\nconst [items, setItems] = useState([])')), ['tabs', 'n', 'items']);
  assert.deepEqual(shapeFindings([{ id: 1, lable: 'x' }], f.tabs, { required: ['id'] }).map((x) => `${x.kind}:${x.key}`), ['unknown:lable']);
  assert.deepEqual(requiredKeys([[{ id: 1, label: 'a' }, { id: 2, label: 'b', x: 1 }, { id: 3, label: 'c' }], [{ id: 4, label: 'd' }]]), ['id', 'label']);
  // Only what an item says: a flag or a picture every use turns on is how those uses look.
  assert.deepEqual(requiredKeys([[{ id: 1, label: 'a', text: 'x', clickable: true, avatar: null }, { id: 2, label: 'b', text: 'y', clickable: true, avatar: null }, { id: 3, label: 'c', text: 'z', clickable: true, avatar: null }]]), ['id', 'label', 'text']);
});

test('the markup reader sees multi-line tags, each framework\'s props, events, two-way bindings and slots', () => {
  const vue = parseMarkup('<tab-strip\n  look="quiet"\n  :tabs="tabs"\n  @picked="pick"\n  v-model:open="o"/>\n<template #header>x</template>', { syntax: 'vue' });
  const a = vue.children[0].attrs.map((x) => `${x.kind}:${x.name}`);
  assert.deepEqual(a, ['prop:look', 'prop:tabs', 'event:picked', 'model:open']);
  assert.equal(vue.children[1].attrs[0].kind, 'slot');
  const svelte = parseMarkup('<TabStrip {tabs} on:picked={pick} bind:open slot="header"/>', { syntax: 'svelte' });
  assert.deepEqual(svelte.children[0].attrs.map((x) => `${x.kind}:${x.name}`), ['prop:tabs', 'event:picked', 'model:open', 'slotTarget:header']);
  const jsx = parseMarkup('const x = a < b; return (<Badge tone="warn" onDismiss={() => close(1)}>{items.map((i) => <Badge key={i} />)}</Badge>)', { syntax: 'jsx' });
  assert.equal(jsx.children[0].tag, 'Badge');
  assert.equal(jsx.children[0].children[0].tag, 'Badge', 'a tag inside an expression is a child');
  assert.equal(splitSource('P.vue', '<template><div><template v-if="x"><b/></template></div></template>\n<script>let y</script>').markup, '<div><template v-if="x"><b/></template></div>');
});

test('the import reader takes the default, every name in the braces, a name given another, and a part loaded late', () => {
  const m = importsOf(`import TabStrip from '@acme/ui/tab-strip';
import { Badge, CardTile as Tile } from '@acme/ui';
import Dialog, { DialogTitle } from '@acme/ui/dialog';
import type Theme from '@acme/ui/theme';
const LatePanel = defineAsyncComponent(() => import('@acme/ui/late-panel'));
const LazyChip = lazy(() => import('@acme/ui/chip'));`);
  assert.equal(m.get('TabStrip'), '@acme/ui/tab-strip');
  assert.equal(m.get('Badge'), '@acme/ui');
  assert.equal(m.get('Tile'), '@acme/ui', 'a name given another is kept under the name the page uses');
  assert.equal(m.has('CardTile'), false, 'and not under the one it was given');
  assert.equal(m.get('Dialog'), '@acme/ui/dialog', 'a default beside names in braces is taken too');
  assert.equal(m.get('DialogTitle'), '@acme/ui/dialog');
  assert.equal(m.has('Theme'), false, 'a type leads to no component');
  assert.equal(m.get('LatePanel'), '@acme/ui/late-panel');
  assert.equal(m.get('LazyChip'), '@acme/ui/chip');
});

test('a Vue page with invented parts, wrong data and a misplaced part is refused line by line; one written right passes', async () => {
  const { root, catalog, context } = acme();
  const page = await pageSystem(root, {}, catalog);
  // No intent layer: the system is its code's own component files, Figma never read.
  assert.deepEqual(Object.keys(page.components).sort(), ['Badge', 'ListPage', 'SearchField', 'TabStrip', 'Toolbar']);
  const bad = `<template>
  <list-page :titel="'Orders'">
    <template #footer>x</template>
    <tab-strip look="loud" compact="false" :tabs="[{ id: 1, lable: 'Open' }, { label: 'Closed' }]" @pick="go"/>
    <search-field placeholder="Find"/>
    <fancy-grid/>
    <home-pill/>
  </list-page>
  <div data-missing="order timeline" data-searched="tabStrip, listPage" data-why="nothing shows events in time"/>
</template>
<script setup>
import ListPage from '@/components/templates/ListPage'
import TabStrip from '@/components/library/tabs/TabStrip'
import SearchField from '@/components/library/search/SearchField'
import FancyGrid from '@/components/library/grids/FancyGrid'
import HomePill from './HomePill.vue'
</script>`;
  const r = checkPage('prototypes/Orders.vue', bad, page, { context });
  const msgs = r.findings.filter((f) => f.level === 'error').map((f) => `${f.line} ${f.message}`);
  const has = (re) => assert.ok(msgs.some((m) => re.test(m)), `${re} in:\n${msgs.join('\n')}`);
  has(/^2 list-page has no prop "titel" \(did you mean title\?\)/);
  has(/^3 list-page has no slot "footer" \(its slots: default, header\)/);
  has(/^4 tab-strip look="loud" is not one of main, quiet/);
  has(/^4 tab-strip compact="false" is the text "false", which turns it on: write :compact="false"/);
  has(/^4 tab-strip tabs: "lable" is not a field it takes \(did you mean label\?\)/);
  has(/^4 tab-strip tabs: item 2 has no "id", which every use in the code gives \(src\/views\/Orders\.vue:1\)/);
  has(/^4 tab-strip emits no "pick" \(did you mean picked\?\)/);
  has(/^5 SearchField is not inside Toolbar/);
  has(/^6 <fancy-grid> is imported from @\/components\/library\/grids\/FancyGrid, which is not a file of the system/);
  has(/^7 <home-pill> is a component of its own \(from \.\/HomePill\.vue\), not the system's/);
  assert.deepEqual(r.gaps.map((g) => g.need), ['order timeline']);

  const good = `<template>
  <list-page title="Orders">
    <template #header><tab-strip look="quiet" :compact="false" :tabs="tabs" @picked="pick"/></template>
    <toolbar><template #start><search-field placeholder="Find" @enter="find"/></template></toolbar>
  </list-page>
</template>
<script setup>
import { ref } from 'vue'
import ListPage from '@/components/templates/ListPage'
import TabStrip from '@/components/library/tabs/TabStrip'
import Toolbar from '@/components/library/toolbars/Toolbar'
import SearchField from '@/components/library/search/SearchField'
const tabs = ref([{ id: 'o', label: 'Open', selected: true }, { id: 'c', label: 'Closed' }])
const pick = () => {}
const find = () => {}
</script>`;
  const ok = checkPage('prototypes/Orders.vue', good, page, { context });
  assert.deepEqual(ok.findings, []);

  const noTemplate = checkPage('prototypes/Bare.vue', '<template><toolbar/></template>\n<script setup>\nimport Toolbar from \'@/components/library/toolbars/Toolbar\'\n</script>', page, { context });
  assert.ok(noTemplate.findings.some((f) => /starts from no template: the documentation chooses a template first \(ListPage\)/.test(f.message)));
});

test('a JSX page is held to the same checks, as JSX writes a prop and a listener', async () => {
  const { root, catalog, context } = acme();
  const page = await pageSystem(root, {}, catalog);
  const r = checkPage('prototypes/Alerts.jsx', `import { Badge } from '@/components/library/badges/Badge'
import ListPage from '@/components/templates/ListPage'
export default function Alerts() {
  return (<ListPage title="Alerts"><Badge tone="loud" label="New" onDismiss={() => {}} onClose={() => {}} /></ListPage>)
}`, page, { context });
  const msgs = r.findings.map((f) => f.message);
  assert.ok(msgs.some((m) => /Badge tone="loud" is not one of info, warn/.test(m)), msgs.join('\n'));
  assert.ok(msgs.some((m) => /Badge has no "onClose"/.test(m)), msgs.join('\n'));
  assert.ok(!msgs.some((m) => /onDismiss/.test(m)), 'a prop the component takes');
});

test('each component\'s card says how to import it, what it takes and emits, and its use in the code', async () => {
  const { root, catalog } = acme();
  const page = await pageSystem(root, {}, catalog);
  const lines = usageCards(page, ['TabStrip'], { importLine: (c) => page.importSeen[c.name] }).join('\n');
  assert.match(lines, /TabStrip {2}import TabStrip from '@\/components\/library\/tabs\/TabStrip'/);
  assert.match(lines, /props: tabs\* list of \{id, label, selected\} · look main\|quiet = main · compact boolean/);
  assert.match(lines, /events: @picked/);
  assert.match(lines, /slots: none: nothing goes inside it/);
  assert.match(lines, /in the code \(src\/views\/Orders\.vue:1\): <tab-strip :tabs="tabs" @picked="pick"\/>/);
  assert.match(lines, /tabs = ref\(\[\{ id: 'a', label: 'Open' \}/);
  assert.match(pageConventions(page).join('\n'), /no component takes a two-way binding/);
  assert.deepEqual(importedComponents(page, "```vue\nimport TabStrip from '@/components/library/tabs/TabStrip'\n```"), ['TabStrip']);
});

test('the edit hook holds a page in prototypes/ to the same check, from the system the last run kept', async () => {
  const { root, catalog, context } = acme();
  const page = await pageSystem(root, {}, catalog);
  put(root, '.design-system-engine-out/prototypes/page-system.json', JSON.stringify(pageCache(page, context)));
  put(root, 'prototypes/Orders.vue', '<template><list-page><search-field/></list-page></template>\n<script setup>\nimport ListPage from \'@/components/templates/ListPage\'\nimport SearchField from \'@/components/library/search/SearchField\'\n</script>');
  const out = pageHookCheck({ tool_input: { file_path: join(root, 'prototypes/Orders.vue') } }, { root });
  assert.match(out, /prototypes\/Orders\.vue:1 {2}SearchField is not inside Toolbar/);
  put(root, 'src/views/Other.vue', '<template><search-field/></template>');
  assert.equal(pageHookCheck({ tool_input: { file_path: join(root, 'src/views/Other.vue') } }, { root }), null, 'only a page in prototypes/');
});

test('each mistake is kept with why: a gap in the documentation, or written and not followed', async () => {
  const { root, catalog, context } = acme();
  const page = await pageSystem(root, {}, catalog);
  const ctx = { ...context, components: { TabStrip: { intentLayer: { examples: [] } }, ListPage: { intentLayer: { examples: ['<ListPage title="A" />'] } } } };
  const r = checkPage('prototypes/P.vue', `<template><list-page :titel="'x'"><tab-strip :tabs="[{ lable: 'A' }]" @pick="go"/><search-field/></list-page></template>
<script setup>
import ListPage from '@/components/templates/ListPage'
import TabStrip from '@/components/library/tabs/TabStrip'
import SearchField from '@/components/library/search/SearchField'
</script>`, page, { context: ctx });
  const { rec, items } = recordInventions(root, '.design-system-engine-out', 'prototypes/P.vue', r, { page, context: ctx });
  const why = (c, k) => items.find((x) => x.component === c && x.kind === k);
  assert.deepEqual([why('TabStrip', 'event').gap, why('TabStrip', 'event').need], [true, 'example'], 'its page shows no example');
  assert.deepEqual([why('ListPage', 'prop').gap, why('ListPage', 'prop').why], [false, 'its page has an example; the agent wrote it otherwise']);
  assert.deepEqual([why('SearchField', 'rule').gap, why('SearchField', 'rule').why], [false, 'the rule is written; the agent did not follow it']);
  assert.equal(why('SearchField', 'rule').component, 'SearchField');
  assert.equal(rec.byComponent.TabStrip.needs.example.n >= 1, true);
  assert.equal(rec.runs.length, 1);
});

test('an example the intent layer gets is the product\'s own use of the component, its product attributes left out', async () => {
  const { withRealUses, briefOf, exampleOf } = await import('../lib/intent-changes.mjs');
  const { root, catalog, context } = acme();
  const page = await pageSystem(root, {}, catalog);
  put(root, '.design-system-engine-out/prototypes/page-system.json', JSON.stringify(pageCache(page, context)));
  const facts = withRealUses(root, { components: { TabStrip: { file: 'src/components/library/tabs/TabStrip.vue', props: {} } } });
  assert.equal(exampleOf(briefOf('TabStrip', facts)), '`<tab-strip :tabs="tabs" @picked="pick"/>`');
});

test('what an agent cannot learn from the documentation: props, events, slots and lists no comment and no page explains', async () => {
  const { docCoverage, coverageLines } = await import('../lib/doc-coverage.mjs');
  const { root, catalog } = acme();
  const page = await pageSystem(root, {}, catalog);
  const ctx = { components: { TabStrip: { purpose: 'Switches views.', intentLayer: { whenToUse: [], whenNotToUse: [], mistakes: [], limitations: [], rules: ['Send picked with the id of the tab.'], examples: [] } } } };
  const cov = docCoverage(page, ctx);
  const tab = cov.components.TabStrip.missing.map((m) => `${m.kind}:${m.what}`);
  assert.ok(tab.includes('example:TabStrip'), tab.join(' '));
  assert.ok(tab.includes('prop:compact'), 'a prop no comment names');
  assert.ok(!tab.includes('prop:tabs') && !tab.includes('fields:tabs'), 'its comment says what tabs holds');
  assert.ok(!tab.includes('event:picked'), 'its page names the event');
  assert.ok(cov.components.Toolbar.missing.some((m) => m.kind === 'page'));
  assert.ok(cov.components.Toolbar.missing.some((m) => m.kind === 'slot' && m.what === 'start'));
  assert.match(coverageLines(cov).join('\n'), /^What an agent cannot learn from the documentation: \d+ of \d+ things unsaid/);
});

test('the documentation under load: needs turned into "which component?" scenarios, graded; requests from its own pages', async () => {
  const { scenariosFrom, runChoices, gradeChoices, sweepRequests, menuOf, codeOf } = await import('../lib/doc-stress.mjs');
  const { root, catalog } = acme();
  const page = await pageSystem(root, {}, catalog);
  const ctx = {
    components: {
      TabStrip: { purpose: 'Switches between views of one page.', intentLayer: { whenToUse: ['Use TabStrip when people switch between sibling views of the same record.', 'Use it with `Toolbar` above.'] } },
      SearchField: { purpose: 'Finds records by their words.', intentLayer: { whenToUse: ['Use it when people look for a record by typing part of its name.'] } },
    },
    rules: [{ title: 'Orders page (pages, intent layer)', text: 'The orders page lists every order a customer made, newest first.' }, { title: 'Orders page · Rules (pages, intent layer)', text: 'x' }],
  };
  const sc = scenariosFrom(ctx, page);
  assert.deepEqual(sc.map((s) => [s.component, s.text]).sort(), [['SearchField', 'Use it when people look for a record by typing part of its name.'], ['TabStrip', 'Use it when people switch between sibling views of the same record.']], 'its own name taken out; a need that names another component left out');
  const byName = Object.fromEntries(sc.map((s) => [s.component, s.id]));
  assert.match(menuOf(ctx, page), /TabStrip: Switches between views of one page\./);
  const answers = runChoices(sc, 'menu', () => JSON.stringify({ [byName.TabStrip]: 'TabStrip', [byName.SearchField]: 'tab-strip' }));
  const g = gradeChoices(sc, answers, page);
  assert.equal(g.right, 1);
  assert.deepEqual(g.confusions, { SearchField: [{ chose: 'TabStrip', text: 'Use it when people look for a record by typing part of its name.' }] }, 'a tag answers for its component');
  assert.deepEqual(sweepRequests(ctx).map((r) => r.from), ['Orders page'], 'a whole page, not one of its sections');
  assert.equal(codeOf('Here:\n```vue\n<template/>\n```'), '<template/>\n');
  const { sharedLines, withoutOwnUse } = await import('../lib/doc-stress.mjs');
  const twins = { components: { TabStrip: { intentLayer: { whenToUse: ['People pick one of several.'] } }, Toolbar: { intentLayer: { whenToUse: ['People pick one of several.', 'Actions sit above a list.'] } } } };
  assert.deepEqual(sharedLines(twins, page).map((x) => x.components), [['TabStrip', 'Toolbar']]);
  assert.deepEqual(withoutOwnUse(twins, page), ['TabStrip'], 'a line of its own sets Toolbar apart');
});

test('a need the system has a component for is not a gap, unless the page says it looked at it and why it does not fit', async () => {
  const { systemFor } = await import('../lib/page-check.mjs');
  const comps = { secretField: {}, rateGrid: {}, drawerPanel: {}, tickBoxPrimary: {} };
  assert.deepEqual(systemFor('a secret field for the login', comps), ['secretField']);
  assert.deepEqual(systemFor('a grid of rates', comps), ['rateGrid']);
  assert.deepEqual(systemFor('fields for the filter panel', comps), [], 'a word every name shares says nothing');
  const { root, catalog } = acme();
  const page = await pageSystem(root, {}, catalog);
  const r = checkPage('prototypes/P.vue', '<template><list-page><div data-missing="tab strip for the views"/><div data-missing="tab strip again" data-searched="TabStrip" data-why="it cannot hold icons"/></list-page></template>\n<script setup>\nimport ListPage from \'@/components/templates/ListPage\'\n</script>', page, {});
  assert.ok(r.findings.some((f) => f.level === 'error' && /"tab strip for the views" is not missing: the system has TabStrip/.test(f.message)));
  assert.ok(!r.findings.some((f) => f.level === 'error' && /tab strip again/.test(f.message)), 'looked at and said why');
});

test('coverage asks the questions an agent actually gets stuck on: which value, what the keyboard does, which of two alike', () => {
  const page = { components: {
    // Documented in every old way, and still silent on which size to pick and on the keyboard.
    menu: { props: { size: { description: 'how big', options: ['s', 'm', 'l'] } }, commentWords: ['size'] },
    // The pair an agent confuses, with purposes made of the same words.
    card: { props: {} }, cards: { props: {} },
    // Its keyboard is the browser's own: never asked for.
    icon: { props: {} },
  } };
  const il = (purpose, extra = {}) => ({ intentLayer: { purpose, whenToUse: [], whenNotToUse: [], mistakes: [], limitations: [], rules: [], examples: ['<x/>'], ...extra }, purpose });
  const context = { components: {
    menu: il('a list of actions'),
    card: il('a box that holds content'),
    cards: il('a box that holds content'),
    icon: il('a small picture'),
  } };
  const kinds = (cov, n) => cov.components[n].missing.map((m) => m.kind);

  const cov = docCoverage(page, context);
  assert.ok(kinds(cov, 'menu').includes('values'), JSON.stringify(kinds(cov, 'menu')));
  assert.ok(kinds(cov, 'menu').includes('keyboard'));
  assert.ok(kinds(cov, 'card').includes('apart') && kinds(cov, 'cards').includes('apart'), 'the pair is a gap for both');
  assert.equal(kinds(cov, 'icon').includes('keyboard'), false, 'an icon has no keyboard of its own to describe');

  // Said, and the questions stop being asked of it.
  const better = { components: {
    menu: il('a list of actions. Use s inside a toolbar, m everywhere, l only on a touch screen. Tab moves between items and Escape closes it'),
    card: il('a box that holds one thing'), cards: il('a grid of several boxes'), icon: il('a small picture'),
  } };
  const cov2 = docCoverage(page, { components: better.components });
  assert.equal(kinds(cov2, 'menu').includes('values'), false, JSON.stringify(cov2.components.menu.missing));
  assert.equal(kinds(cov2, 'menu').includes('keyboard'), false);
  assert.equal(kinds(cov2, 'card').includes('apart'), false, 'two purposes with words of their own tell them apart');

  // A component is never counted as fully said while a question about it is unanswered.
  assert.ok(cov.components.menu.total >= cov.components.menu.said + 2);
});

test('coverage asks the edges a screen meets first: content that does not fit, and one action where there are two', async () => {
  const { docCoverage, coverageLines } = await import('../lib/doc-coverage.mjs');
  const page = { components: {
    // A dialog with two actions and a place for content.
    sheet: { props: { primaryButtonLabel: {}, secondaryButtonLabel: {}, description: {} }, slots: { named: ['body'] } },
    // Nothing it holds can overflow, and it has one action: neither question is asked.
    dot: { props: { tone: {} } },
  } };
  const il = (purpose, rules = []) => ({ intentLayer: { purpose, whenToUse: [], whenNotToUse: [], mistakes: [], limitations: [], rules, examples: ['<x/>'] }, purpose });
  const kinds = (cov, n) => cov.components[n].missing.map((m) => m.kind);
  const silent = docCoverage(page, { components: { sheet: il('asks the person to confirm'), dot: il('a status mark') } });
  assert.ok(kinds(silent, 'sheet').includes('overflow') && kinds(silent, 'sheet').includes('oneAction'), JSON.stringify(kinds(silent, 'sheet')));
  assert.deepEqual(kinds(silent, 'dot').filter((k) => k === 'overflow' || k === 'oneAction'), []);
  assert.match(coverageLines(silent).join('\n'), /sheet: .*nothing on content that does not fit · nothing on one action only/);
  // Said on its page, and asked no more.
  const said = docCoverage(page, { components: { sheet: il('asks the person to confirm', ['Its body scrolls past 60% of the window; the title and buttons stay.', 'With one button only, the primary one stays, full width.']), dot: il('a status mark') } });
  assert.deepEqual(kinds(said, 'sheet').filter((k) => k === 'overflow' || k === 'oneAction'), []);
});

test('a page has nothing of its own: no stylesheet, no style attribute, no element that draws', async () => {
  const { root, catalog } = acme();
  const page = await pageSystem(root, {}, catalog);
  const own = `<template>
  <div class="app">
    <list-page :style="{ width: '312px' }">
      <h1>Orders</h1>
      <section><div data-missing="the app shell beside the page"/></section>
    </list-page>
  </div>
</template>
<script setup>
import ListPage from '@/components/templates/ListPage'
</script>
<style scoped>
.app { display: flex; }
</style>`;
  const r = checkPage('prototypes/Own.vue', own, page, {});
  const msgs = r.findings.filter((f) => f.level === 'error').map((f) => `${f.line} ${f.message}`);
  const has = (re) => assert.ok(msgs.some((m) => re.test(m)), `${re} in:\n${msgs.join('\n')}`);
  has(/^3 <list-page> :style: a style of the page's own/);
  has(/^4 <h1> is the page's own element, not the system's/);
  has(/^12 a <style> of the page's own/);
  assert.ok(!msgs.some((m) => /^(2|5) /.test(m)), `grouping elements and gaps stay:\n${msgs.join('\n')}`);
});

test('a gap marked on a component the page uses is kept, and the component stays', async () => {
  const { root, catalog } = acme();
  const page = await pageSystem(root, {}, catalog);
  const r = checkPage('prototypes/Marked.vue', `<template><list-page title="Orders"><div data-gap="its button reads another language: it needs a label prop" data-gap-part=".more" data-why="words are content"><tab-strip :tabs="[{ id: 'a', label: 'Open' }]" @picked="pick"/></div><div data-gap=""/></list-page></template>
<script setup>
import ListPage from '@/components/templates/ListPage'
import TabStrip from '@/components/library/tabs/TabStrip'
const pick = () => {}
</script>`, page, {});
  assert.deepEqual(r.gaps.map((g) => [g.kind, g.need, g.part]), [['part', 'its button reads another language: it needs a label prop', '.more']]);
  assert.ok(r.used.TabStrip, 'the component is still used');
  assert.ok(r.findings.some((f) => f.level === 'error' && /data-gap names no need/.test(f.message)));
});

test('a list the page builds with .map is read for its item, as a written one is', async () => {
  const { mappedItems } = await import('../lib/prop-shapes.mjs');
  assert.deepEqual(Object.keys(mappedItems("computed(() => Object.entries(on).filter(([, v]) => v).map(([id, v]) => ({ id, label: `${id}: ${v}`, icon: 'x' })))")[0]), ['id', 'label', 'icon']);
  assert.deepEqual(Object.keys(mappedItems('rows.map((r) => { const n = r.n; return { id: n } })')[0]), ['id']);
  assert.equal(String(mappedItems('rows.map(toRow)')), String(mappedItems('no list here')));
  const { root, catalog } = acme();
  const page = await pageSystem(root, {}, catalog);
  const r = checkPage('prototypes/Mapped.vue', `<template><list-page title="Orders"><template #header><tab-strip :tabs="tabs" @picked="pick"/></template></list-page></template>
<script setup>
import { computed } from 'vue'
import ListPage from '@/components/templates/ListPage'
import TabStrip from '@/components/library/tabs/TabStrip'
const names = ['Open', 'Closed']
const tabs = computed(() => names.map((n) => ({ label: \`Status: \${n}\` })))
const pick = () => {}
</script>`, page, {});
  assert.ok(r.findings.some((f) => f.level === 'error' && /tabs: item 1 has no "id", which every use in the code gives/.test(f.message)), r.findings.map((f) => f.message).join('\n'));
});

test('a component that gives its own value back is bound on both sides, or neither side is an error', async () => {
  const root = tempDir('acme-controlled-');
  put(root, 'ds-config.json', '{}');
  // It holds no state of its own: it takes the value and emits the new one, so the page is what keeps it.
  put(root, 'src/components/library/menus/MenuPanel.vue', `<template><div class="menu-panel"><button @click="emit('update:collapsed', !collapsed)">x</button><slot/></div></template>
<script setup>
const emit = defineEmits(['update:collapsed'])
const props = defineProps({ collapsed: { type: Boolean, default: false } })
</script>`);
  const system = await pageSystem(root, {}, { components: { menuPanel: { props: {} } } });
  const page = (inner) => `<template><MenuPanel ${inner}/></template>\n<script setup>\nimport { ref } from 'vue'\nimport MenuPanel from '@/components/library/menus/MenuPanel'\nconst shut = ref(false)\nconst fold = () => {}\n</script>`;
  const msgs = (inner) => checkPage('src/views/Try.vue', page(inner), system).findings.filter((f) => f.level === 'error').map((f) => f.message);
  // Neither side: whatever its button folds cannot move, and a review sees a control that does nothing.
  const neither = msgs('');
  assert.equal(neither.length, 1, neither.join(' | '));
  assert.match(neither[0], /holds no "collapsed" of its own: it emits update:collapsed/);
  assert.match(neither[0], /Give :collapsed and listen to update:collapsed, or v-model:collapsed/);
  // Either side bound is the page keeping that state, which is the point.
  assert.deepEqual(msgs(':collapsed="shut" @update:collapsed="fold"'), []);
  assert.deepEqual(msgs('v-model:collapsed="shut"'), []);
  assert.deepEqual(msgs('@update:collapsed="fold"'), [], 'listening alone is a page that keeps it elsewhere');
  assert.deepEqual(msgs(':collapsed="shut"'), [], 'giving it alone is a page that sets it once');
  // The card says it too, since it is what an agent reads before writing the page.
  const card = [usageCards(system, ['MenuPanel'])].flat().join('\n');
  assert.match(card, /holds none of collapsed: the page keeps it\. Give the value and listen to its update, or v-model it/);
});

test('item fields written on the prop\'s own line are read, and a page is held to them', async () => {
  const root = tempDir('acme-inline-fields-');
  put(root, 'ds-config.json', '{}');
  // A team that says the shape in passing, on the prop's own line, rather than under it.
  put(root, 'src/components/library/dropdowns/Criteria.vue', `<template><ul class="criteria"><li v-for="o in options" :key="o.id">{{ o.text }}</li></ul></template>
<script setup>
/** Props
@options {Array} of objects [{ id, text }]
@params {Object} with label, iconDown for the dropdown
*/
const props = defineProps({ options: { type: Array, default: () => [] }, params: { type: Object, default: () => ({}) } })
</script>`);
  const system = await pageSystem(root, {}, { components: { criteria: { props: {} } } });
  assert.deepEqual(Object.keys(system.components.Criteria.fields.options ?? {}), ['id', 'text'], 'read from "[{ id, text }]"');
  assert.equal(system.components.Criteria.fields.params, undefined, 'a sentence names no field: nothing is guessed');
  const page = (items) => `<template><Criteria :options="rows"/></template>\n<script setup>\nimport { ref } from 'vue'\nimport Criteria from '@/components/library/dropdowns/Criteria'\nconst rows = ref(${items})\n</script>`;
  const msgs = (items) => checkPage('src/views/Try.vue', page(items), system).findings.filter((f) => f.level === 'error').map((f) => f.message);
  assert.deepEqual(msgs("[{ id: 'a', text: 'All' }]"), []);
  const wrong = msgs("[{ id: 'a', label: 'All' }]");
  assert.equal(wrong.length, 1, wrong.join(' | '));
  assert.match(wrong[0], /options: "label" is not a field it takes \(its fields: id, text\)/);
});

test('a card carries the width the design gives a component, and says how it takes it', async () => {
  // What a card could not say before: an agent told only "fixed" laid three buttons beside something that fills the
  // row, and every label was cut to a letter. The width is what it was missing.
  assert.equal(boxLine({ width: 90, sizing: { h: 'FIXED', v: 'HUG' }, minWidth: null, maxWidth: null }), 'fixed at 90px');
  assert.equal(boxLine({ width: 40, sizing: { h: 'FILL', v: 'HUG' }, minWidth: 40, maxWidth: 500 }), 'fills what holds it, never under 40px and never over 500px, 40px in the design');
  assert.equal(boxLine({ width: 100, sizing: { h: 'HUG', v: 'FIXED' }, minWidth: 280, maxWidth: 500 }), 'hugs its content, never under 280px and never over 500px, 100px in the design');
  assert.equal(boxLine(null), null, 'no capture yet: the card says nothing of it');
  assert.equal(boxLine({}), null, 'a box with nothing in it says nothing');

  const root = tempDir('acme-box-');
  put(root, 'ds-config.json', '{}');
  put(root, 'src/components/library/chips/FilterChip.vue', `<template><button class="filter-chip">{{ label }}</button></template>
<script setup>
const props = defineProps({ label: { type: String, default: '' } })
</script>`);
  // The design's box, as the Figma capture writes it per component.
  put(root, 'src/figma-structure.snapshot.json', JSON.stringify({ components: { FilterChip: { box: { width: 90, sizing: { h: 'FIXED', v: 'HUG' }, minWidth: null, maxWidth: null } } } }));
  const system = await pageSystem(root, {}, { components: { filterChip: { props: {} } } });
  assert.deepEqual(system.components.FilterChip.box, { width: 90, sizing: { h: 'FIXED', v: 'HUG' }, minWidth: null, maxWidth: null }, 'read from the capture');
  const card = [usageCards(system, ['FilterChip'])].flat().join('\n');
  assert.match(card, /width: fixed at 90px/);

  // A project with no capture: the card is as it was, and nothing is invented.
  const bare = tempDir('acme-no-box-');
  put(bare, 'ds-config.json', '{}');
  put(bare, 'src/components/library/chips/FilterChip.vue', `<template><button class="filter-chip">{{ label }}</button></template>
<script setup>
const props = defineProps({ label: { type: String, default: '' } })
</script>`);
  const noBox = await pageSystem(bare, {}, { components: { filterChip: { props: {} } } });
  assert.equal(noBox.components.FilterChip.box, null);
  assert.ok(!/width:/.test([usageCards(noBox, ['FilterChip'])].flat().join('\n')));
});

test('words given where a component reads an object are an error, what it cannot know is not', async () => {
  const { shapeFindings, docFields, UNKNOWN } = await import('../lib/prop-shapes.mjs');
  const fields = docFields(`/** Props\n@params {Object}\n\t- label {String} words\n\t- language {Object} the names of the months\n*/`).params;
  assert.deepEqual(shapeFindings({ label: 'Day', language: 'en' }, fields).map((f) => [f.kind, f.key, f.takes]), [['type', 'language', 'object']]);
  assert.deepEqual(shapeFindings({ label: 'Day', language: UNKNOWN }, fields), []);
  assert.deepEqual(shapeFindings({ label: 'Day', language: { months: [] } }, fields), []);
});

test('what a file gives by name is read apart from its types, and a file handing on another whole says its names are not all known', () => {
  const e = exportsOf(`// export const Ghost = 1
export type TileProps = {};
export const kinds = ['a'];
const Shown = Tile as Typed;
export { Shown as Tile, type TileKind };
`);
  assert.deepEqual([...e.values].sort(), ['Tile', 'kinds']);
  assert.deepEqual([...e.types].sort(), ['TileKind', 'TileProps']);
  assert.equal(e.open, false);
  assert.ok(exportsOf('export default Tile;').values.has('default') && exportsOf("export { default } from './Tile';").values.has('default'));
  assert.equal(exportsOf("export * from './Tile';").open, true);
});

test('a card gives the import the file really has, never the type beside it, and a page importing what a file does not give is refused', async () => {
  const { root } = acme();
  // Named only at its end, under another name than it is declared with; and a default export with its types beside it.
  put(root, 'src/components/library/shelf/Shelf.tsx', `const Shelf = ({ label }) => <div className="shelf">{label}</div>;
const TypedShelf = Shelf as ShelfComponent;
export { TypedShelf as Shelf };
`);
  put(root, 'src/components/library/tile/Tile.tsx', `export type TileProps = { label?: string };
const Tile = ({ label = '' }: TileProps) => <div className="tile">{label}</div>;
export default Tile;
`);
  put(root, 'src/views/Stock.tsx', `import { type TileProps } from '../components/library/tile/Tile';
import { TileProps as Given } from '../components/library/tile/Tile';
export default function Stock(p: TileProps) { return <main />; }
`);
  const page = await pageSystem(root, {});
  const name = (tag) => Object.values(page.components).find((c) => c.tag === tag)?.name;
  assert.ok(name('Shelf') && name('Tile'), Object.keys(page.components).join(', '));
  assert.equal(page.importSeen[name('Tile')], undefined, 'the import of a type is not the component\'s');
  const { importOf } = await import('../lib/control-center-data.mjs');
  const { readFileSync } = await import('node:fs');
  const line = (tag) => { const c = page.components[name(tag)]; return importOf({ tag, syntax: c.syntax, file: c.file, text: readFileSync(join(root, c.file), 'utf8') }).line; };
  assert.equal(line('Shelf'), "import { Shelf } from '@/components/library/shelf/Shelf';");
  assert.equal(line('Tile'), "import Tile from '@/components/library/tile/Tile';");
  const check = (imports) => checkPage('prototypes/Stock.tsx', `${imports}\nexport default function P() {\n  return (<Shelf label="A" />)\n}`, page, {}).findings.filter((f) => f.kind === 'import');
  const bad = check("import React from 'react'\nimport Shelf from '@/components/library/shelf/Shelf'");
  assert.equal(bad.length, 1);
  assert.equal(bad[0].level, 'error');
  assert.equal(bad[0].line, 2);
  assert.match(bad[0].message, /does not give it, so the page would not draw; write import \{ Shelf \} from '@\/components\/library\/shelf\/Shelf'/);
  assert.match(check("import { Tile } from '@/components/library/tile/Tile'")[0].message, /write import Tile from/);
  assert.deepEqual(check("import { Shelf } from '@/components/library/shelf/Shelf'\nimport { type TileProps } from '@/components/library/tile/Tile'"), []);
});

test('a page in code is checked, and its catalog given, without building the control center', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../lib/prototype.mjs', import.meta.url), 'utf8');
  const sys = src.slice(src.indexOf('async function systemFor('), src.indexOf('export const prototypeSystem'));
  assert.match(sys, /inCode \? \{ view/, 'what a composition is drawn with is not built for a page in code');
  assert.match(src, /inCode: codeSystem && \(ofCode \|\| args\.includes\('--catalog'\)\)/);
});

test('a comment between two attributes of a tag is no attribute', () => {
  const [tag] = parseMarkup(`<Shelf\n  // the shelf's own amounts, on the right\n  label="Orders" /* said > once */ open\n/>`, { syntax: 'jsx' }).children;
  assert.deepEqual(tag.attrs.map((a) => a.raw), ['label', 'open']);
});

test('a card points to the stories where the system itself puts the component together, the fullest first', async () => {
  const ROOT = tempDir('acme-whole-'), put = (f, t) => { mkdirSync(dirname(join(ROOT, f)), { recursive: true }); writeFileSync(join(ROOT, f), t); };
  put('package.json', '{"name":"@acme/ds"}');
  for (const n of ['Shelf', 'Tile', 'Label', 'Search', 'Pager']) put(`src/components/${n}/${n}.jsx`, `export default function ${n}({ children }) { return <div>{children}</div>; }`);
  const imp = (n) => `import ${n} from '../${n}/${n}';`;
  put('src/components/Shelf/Shelf-basic.stories.jsx', `import Shelf from './Shelf';\nexport const Basic = () => (<Shelf>One</Shelf>);`);
  put('src/components/Shelf/Shelf-paged.stories.jsx', `import Shelf from './Shelf';${['Tile', 'Label', 'Search', 'Pager'].map(imp).join('')}\nexport const Paged = () => (<Shelf><Search /><Tile><Label /></Tile><Pager /></Shelf>);`);
  put('src/components/Shelf/stories/Shelf-search.stories.js', `import Shelf from '..';${['Tile', 'Label', 'Search', 'Pager'].map((n) => imp(n).replace("from '../", "from '../../")).join('')}\nexport const Found = () => (<Shelf title="a"><Search /><b>x</b><Tile><Label /></Tile><Pager /><Label /></Shelf>);`);
  put('src/components/Shelf/index.js', `export { default } from './Shelf';`);
  const page = await pageSystem(ROOT, {}, { components: Object.fromEntries(['Shelf', 'Tile', 'Label', 'Search', 'Pager'].map((n) => [n, { name: n, file: `src/components/${n}/${n}.jsx` }])) }).catch(() => null) ?? await pageSystem(ROOT, {});
  const card = usageCards(page, [Object.keys(page.components).find((n) => /^shelf$/i.test(n))]).join('\n');
  assert.match(card, /put together by the system itself[^\n]*Shelf-paged\.stories\.jsx/);
  assert.match(card, /put together[^\n]*src\/components\/Shelf\/stories\/Shelf-search\.stories\.js/);
  assert.doesNotMatch(card, /put together[^\n]*Shelf-basic/);
});

test('a part the whole ones beside it draw is said as a part; a piece named after its whole is not', async () => {
  const ROOT = tempDir('acme-part-'), put = (f, t) => { mkdirSync(dirname(join(ROOT, f)), { recursive: true }); writeFileSync(join(ROOT, f), t); };
  put('package.json', '{"name":"@acme/ds"}');
  const made = (n, uses) => put(`src/components/Shelf/${n}.jsx`, `${uses.map((u) => `import ${u} from './${u}';`).join('\n')}\nexport default function ${n}({ label }) { return <div>${uses.map((u) => `<${u} />`).join('')}{label}</div>; }`);
  made('Label', []); made('ShelfRow', []); made('Shelf', ['Label', 'ShelfRow']); made('ShelfItem', ['Label', 'ShelfRow']);
  const page = await pageSystem(ROOT, {});
  assert.deepEqual([partOf(page, 'Label'), partOf(page, 'ShelfRow'), partOf(page, 'Shelf')], [['ShelfItem', 'Shelf'], [], []]);
  assert.match(usageCards(page, ['Label']).join('\n'), /a part ShelfItem and Shelf are made of: use the whole one/);
});
