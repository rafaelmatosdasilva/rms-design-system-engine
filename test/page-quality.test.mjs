// page-quality.mjs: the habits agents fall into and the states a page owes, read the same from a page in any framework
// (Vue, React, Svelte) and from the engine's own compositions. An invented system (Acme).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseMarkup, splitSource } from '../lib/page-check.mjs';
import { habitFindings, habitReview, owedStates, fromPageTree, fromComposition } from '../lib/page-quality.mjs';

const read = (file, text) => {
  const src = splitSource(file, text);
  const tree = parseMarkup(src.markup, { syntax: src.syntax, line: src.line });
  const mark = (n) => { for (const c of n.children ?? []) { c.system = /^Acme/.test(c.tag) ? c.tag : null; mark(c); } };
  mark(tree);
  return { shape: fromPageTree(tree, src.markup), markup: src.markup, script: src.script };
};
const kinds = (r) => r.findings.map((f) => f.kind).sort();
const SYSTEM = ['AcmeEmpty', 'AcmeFieldError', 'AcmeSkeleton'];

const messy = {
  vue: ['Messy.vue', `<template><AcmePage><h1>Orders</h1><h3>Open</h3><AcmeCard><AcmeCard>Inner</AcmeCard></AcmeCard>
  <AcmeButton variant="primary">Save</AcmeButton><AcmeButton variant="primary">Delete</AcmeButton>
  <input placeholder="Search orders" /><AcmeAlert /><AcmeBanner /><AcmeTable :rows="rows" /></AcmePage></template>
  <script setup>const rows = await fetch('/orders')</script>`],
  react: ['Messy.jsx', `export default function Messy() { const rows = useQuery('orders'); return (<AcmePage><h1>Orders</h1><h3>Open</h3><AcmeCard><AcmeCard>Inner</AcmeCard></AcmeCard>
  <AcmeButton variant="primary">Save</AcmeButton><AcmeButton variant="primary">Delete</AcmeButton>
  <input placeholder="Search orders" /><AcmeAlert /><AcmeBanner />{rows.map((r) => <AcmeRow key={r.id} />)}</AcmePage>); }`],
  svelte: ['Messy.svelte', `<script>const rows = await fetch('/orders');</script><AcmePage><h1>Orders</h1><h3>Open</h3><AcmeCard><AcmeCard>Inner</AcmeCard></AcmeCard>
  <AcmeButton variant="primary">Save</AcmeButton><AcmeButton variant="primary">Delete</AcmeButton>
  <input placeholder="Search orders" /><AcmeAlert /><AcmeBanner /><AcmeTable rows={rows} /></AcmePage>`],
};
for (const [fw, [file, text]] of Object.entries(messy)) {
  test(`${fw}: every habit found, with its line, and the score falls`, () => {
    const { shape, markup, script } = read(file, text);
    const r = habitReview(shape, { templates: ['AcmePage'] });
    assert.deepEqual(kinds(r), ['alerts', 'destructive', 'heading', 'nested', 'placeholder', 'primary']);
    assert.ok(r.findings.every((f) => Number.isInteger(f.line)), 'each at its line');
    assert.ok(r.score <= 2, `scored ${r.score}`);
    assert.deepEqual(owedStates(shape, { markup, script, components: SYSTEM, templates: ['AcmePage'] }).map((s) => s.kind), ['empty', 'error', 'loading']);
  });
}

test('a clean page: 10, and owes nothing it already shows', () => {
  const { shape, markup, script } = read('Clean.jsx', `export default function Clean() { const { rows, loading, error } = useQuery('orders'); return (<AcmePage><h1>Orders</h1><h2>Open</h2>
  <label>Name<input placeholder="Ada" /></label>{error && <AcmeFieldError>{error}</AcmeFieldError>}
  {loading ? <AcmeSkeleton /> : rows.length ? <AcmeTable rows={rows} /> : <AcmeEmpty />}
  <AcmeButton variant="primary">Save</AcmeButton><AcmeButton variant="secondary">Delete</AcmeButton></AcmePage>); }`);
  const r = habitReview(shape, { templates: ['AcmePage'] });
  assert.deepEqual(r.findings, []);
  assert.equal(r.score, 10);
  assert.deepEqual(owedStates(shape, { markup, script, components: SYSTEM, templates: ['AcmePage'] }), []);
});

test('the empty state names the system\'s own component; a template named like a list is not a list', () => {
  const { shape, markup, script } = read('List.vue', '<template><AcmeListPage><AcmeTable :rows="rows" /></AcmeListPage></template>');
  const s = owedStates(shape, { markup, script, components: SYSTEM, templates: ['AcmeListPage'] });
  assert.deepEqual(s.map((x) => x.kind), ['empty']);
  assert.match(s[0].message, /AcmeEmpty/);
  assert.deepEqual(owedStates(read('Page.vue', '<template><AcmeListPage><h1>Hi</h1></AcmeListPage></template>').shape, { components: SYSTEM, templates: ['AcmeListPage'] }), []);
});

test('an action inside a dialog is that layer\'s own; a labelled field is not flagged', () => {
  const { shape } = read('D.vue', `<template><AcmePage><AcmeButton variant="primary">Save</AcmeButton>
  <AcmeDialog><AcmeButton variant="primary">Confirm</AcmeButton></AcmeDialog><input placeholder="Email" aria-label="Email" /></AcmePage></template>`);
  assert.deepEqual(habitReview(shape).findings, []);
});

test('the JSX reader sees a tag right after text inside an element', () => {
  const { shape } = read('L.jsx', 'export default () => (<label>Name<input placeholder="Ada" /></label>);');
  assert.equal(shape.children[0].children[0].tag, 'input');
  assert.equal(parseMarkup('a < b && c', { syntax: 'jsx' }).children.length, 0, 'a comparison is still no tag');
});

test('a composition gets the same habits', () => {
  const tree = { component: 'Page', props: {}, children: [
    { component: 'AcmeCard', props: {}, children: [{ component: 'AcmeCard', props: {} }] },
    { component: 'Text', props: { as: 'h1', text: 'Orders' } }, { component: 'Text', props: { as: 'h4', text: 'Open' } },
    { component: 'AcmeButton', props: { Variant: 'Primary', Label: 'Delete order' } },
  ] };
  assert.deepEqual(kinds(habitReview(fromComposition(tree))), ['destructive', 'heading', 'nested']);
});

test('a list of data made on the way to the page is not a list the page shows', () => {
  const owed = (markup) => owedStates({ kids: [] }, { markup, script: '' }).map((s) => s.kind);
  assert.deepEqual(owed("const rows = ['A', 'B'].map((name) => ({ name, late: false })); export default () => <Orders rows={rows} />;"), []);
  assert.deepEqual(owed("const rows = ['A'].map(({ name, late }) => ({ name })); export default () => <Orders rows={rows} />;"), []);
  assert.deepEqual(owed('<AcmePage>{rows.map((r) => <AcmeRow key={r.id} />)}</AcmePage>'), ['empty']);
});

test('a search, a filter and what pages a list owe no error; a field in a form does', () => {
  const owed = (inside) => { const { shape, markup, script } = read('List.jsx', `export default function List() { return (<AcmePage><h1>Orders</h1>${inside}</AcmePage>); }`); return owedStates(shape, { markup, script, components: SYSTEM, templates: ['AcmePage'] }).map((s) => s.kind); };
  assert.deepEqual(owed('<input type="search" aria-label="Orders" /><select aria-label="Status" />'), []);
  assert.deepEqual(owed('<form><select aria-label="Status" /></form>'), ['error']);
  assert.deepEqual(owed('<label>Name<input /></label>'), ['error']);
});

test('an action that is off with nothing to turn it on is said; one that waits for something is not', () => {
  const said = (d) => { const { shape, markup, script } = read('Send.jsx', `export default function Send() { const [all] = useState(false); return (<AcmePage><h1>Send</h1><AcmeButton ${d}>Send all</AcmeButton></AcmePage>); }`); return habitReview(shape, { markup, script }).findings.map((f) => f.kind); };
  assert.deepEqual([said('disabled'), said('disabled={true}'), said('disabled={!all}'), said('')], [['off'], ['off'], [], []]);
});

test('a heading level said in an option of a web component counts, whatever the option is called', () => {
  const src = (opt) => { const tree = parseMarkup(`<acme-text ${opt}="h1">Orders</acme-text><acme-text ${opt}="h3">Open</acme-text>`, { syntax: 'html' }); for (const c of tree.children) c.system = 'AcmeText'; return habitReview(fromPageTree(tree, '')).findings.map((f) => f.kind); };
  const said = src('level');
  assert.ok(said.length, 'a level skipped is found');
  for (const opt of ['tagName', 'tag-name', 'headingTagName', 'headingTag']) assert.deepEqual(src(opt), said, opt);
});

test('links in a row and a laid out grid owe no empty state, a table still does', () => {
  const page = (...children) => ({ children });
  const item = { name: 'Item', attrs: {}, children: [] };
  const kinds = (root, o) => owedStates(root, { markup: '<x>', ...o }).map((x) => x.kind);
  assert.deepEqual(kinds(page({ name: 'AcmeLinksList', attrs: {}, children: [item] })), []);
  assert.deepEqual(kinds(page({ name: 'Grid', attrs: {}, children: [item] })), []);
  assert.deepEqual(kinds(page({ name: 'Grid', attrs: { rows: 'orders' }, children: [] })), ['empty']);
  assert.deepEqual(kinds(page({ name: 'DataGrid', attrs: {}, children: [item] })), ['empty']);
  assert.deepEqual(kinds(page({ name: 'Table', attrs: {}, children: [item] })), ['empty']);
});

test('an error the page\'s script puts on the field counts, and a box to tick owes none', () => {
  const kinds = (n, script = '') => owedStates({ children: [n] }, { markup: '<x>', script }).map((x) => x.kind);
  const field = { name: 'TextField', attrs: {}, children: [] };
  assert.deepEqual(kinds(field), ['error']);
  assert.deepEqual(kinds(field, 'at("a").isError = !!said'), []);
  assert.deepEqual(kinds(field, 'el.setAttribute("aria-invalid", "true")'), []);
  assert.deepEqual(kinds(field, 'if (a.isError === true) go()'), ['error']);
  const seen = (markup) => owedStates({ children: [field] }, { markup }).map((x) => x.kind);
  assert.deepEqual(seen('<ac-card accent="error">'), ['error']);
  assert.deepEqual(seen('<ac-alert variant="error">'), []);
  assert.deepEqual(kinds({ name: 'AcmeCheckboxInput', attrs: {}, children: [] }), []);
  assert.deepEqual(kinds({ name: 'AcmeCheckboxInput', attrs: { required: true }, children: [] }), ['error']);
});

test('an alert the page starts with hidden waits for its moment, and two that show at once are still said', () => {
  const of = (markup) => { const { shape } = read('Hold.html', markup); return habitReview(shape, { templates: [] }).findings.filter((f) => f.kind === 'alerts').length; };
  assert.equal(of('<main><h1>Orders</h1><AcmeAlert></AcmeAlert><AcmeAlert hidden></AcmeAlert><AcmePageBanner></AcmePageBanner><AcmeAlert dismissed></AcmeAlert><div hidden><AcmeAlert></AcmeAlert></div></main>'), 0);
  assert.equal(of('<main><h1>Orders</h1><AcmeAlert></AcmeAlert><AcmeAlert></AcmeAlert></main>'), 1);
});

test('the main action of one tab is not beside the one of another, and two in one tab are', () => {
  const of = (a, b) => { const { shape } = read('Tabs.html', `<main><h1>Orders</h1><AcmeTabs><AcmeTab>${a}</AcmeTab><AcmeTab>${b}</AcmeTab></AcmeTabs></main>`); return habitReview(shape, { templates: [] }).findings.filter((f) => f.kind === 'primary').length; };
  const one = '<AcmeButton variant="primary">Save</AcmeButton>';
  assert.equal(of(one, one), 0);
  assert.equal(of(one + one, ''), 1);
});

test('words a script puts together are never quoted as its code', () => {
  const { shape } = read('Plans.jsx', 'export default function Plans({ n }) { return (<main><h1>Plans</h1><AcmeCard><AcmeCard>{n ? `Saves ${n} a year` : `Pay ${n}`}</AcmeCard></AcmeCard></main>); }');
  const said = habitReview(shape, { templates: [] }).findings.map((f) => f.message ?? f.text ?? '').join(' ');
  assert.match(said, /inside a card/); assert.doesNotMatch(said, /[`$]/);
});

test('a main action the page keeps hidden or in a template is not in view, and waiting for the page itself loads nothing', () => {
  const of = (inside) => { const { shape } = read('Pay.html', `<main><h1>Orders</h1><AcmeButton variant="primary">Pay</AcmeButton>${inside}</main>`); return habitReview(shape, { templates: [] }).findings.filter((f) => f.kind === 'primary').length; };
  assert.equal(of('<div hidden><AcmeButton variant="primary">Print</AcmeButton></div>'), 0);
  assert.equal(of('<AcmeButton variant="primary" hidden>Print</AcmeButton>'), 0);
  assert.equal(of('<AcmeButton variant="primary">Print</AcmeButton>'), 1);
  const loads = (script) => owedStates({ children: [] }, { markup: '<x>', script }).some((x) => x.kind === 'loading');
  assert.equal(loads('await customElements.whenDefined("acme-list")'), false);
  assert.equal(loads('await new Promise((r) => setTimeout(r, 200))'), false);
  assert.equal(loads('const rows = await orders.list()'), true);
});

test('a page whose template is given its title in the header has a main heading', () => {
  const page = (header) => ({ children: [{ name: 'ListPage', attrs: header, children: ['a', 'b', 'c'].map(() => ({ name: 'GroupBlock', attrs: {}, children: [] })) }] });
  const flat = (r) => habitFindings(r).filter((f) => /no heading/.test(f.message)).length;
  assert.equal(flat(page({})), 1);
  assert.equal(flat(page({ headerParams: '{header}' })), 0);
});
