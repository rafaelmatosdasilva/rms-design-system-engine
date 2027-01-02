// side-by-side.mjs - how two components sit together: the sentence a team writes, read into a rule, and the rule held on
// an edit and on a page, in the order the page is read. An invented system (Acme): Button, SearchField, FilterButton…
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ruleContext, classifyRule, layerRules, pageRules, placementOf, ruleProposals, ruleKey, markedRules } from '../lib/rule-checks.mjs';
import { placementSaid, placementsInFile, placementFindings, plainNodes, samePlacement, placementsOf } from '../lib/side-by-side.mjs';
import { placementTexts, storyWords } from '../lib/placement-sources.mjs';
import { guardsOf, guardFindings, tryGuard, withGuard, withoutGuard } from '../lib/lessons.mjs';
import { habitReview, fromPageTree, fromComposition } from '../lib/page-quality.mjs';
import { splitSource, parseMarkup } from '../lib/page-check.mjs';
import { editCheck } from '../lib/edit-check.mjs';
import { patternContracts } from '../lib/pattern-contract.mjs';
import { sureCheck } from '../lib/intent-proposals.mjs';
import { plainCheck } from '../lib/check-words.mjs';
import { authoredShape } from '../lib/authored-shape.mjs';
import { entityView } from '../lib/intent-layer.mjs';
import { makeFixture, tempDir } from './helpers.mjs';

const ENGINE = fileURLToPath(new URL('..', import.meta.url));
const BUTTON = { props: { variant: { type: 'enum', options: ['primary', 'secondary', 'danger'] }, loading: { type: 'boolean' } } };
const COMPONENTS = { Button: BUTTON, ...Object.fromEntries(['Divider', 'SearchField', 'FilterButton', 'Toolbar', 'Toast', 'Banner', 'Row'].map((n) => [n, { props: {} }])) };
const CTX = (more = {}) => ruleContext({ components: COMPONENTS, ...more });
const read = (t, own = 'Button', ctx = CTX()) => placementOf(t, own, ctx);
const PRIMARY = { kind: 'placement', place: 'last', component: 'Button', props: { variant: 'primary' } };
const DIVIDED = { kind: 'placement', place: 'between', component: 'SearchField', other: 'FilterButton', between: 'Divider' };
const APART = { kind: 'placement', place: 'apart', component: 'Toast', other: 'Banner' };
const ORDER = { kind: 'placement', place: 'before', component: 'SearchField', other: 'FilterButton' };

test('order, what goes between and which are never neighbours, the same in English and in Portuguese', () => {
  for (const [guard, ...says] of [
    [PRIMARY, 'In a row of actions the main one comes last.', 'The primary button goes at the end of the row.', '`Button` with `variant="primary"` always comes last, so people find it.', 'The primary Button comes after all the others.', 'Numa linha de ações, o botão principal fica em último.'],
    [{ ...PRIMARY, inside: 'Toolbar' }, 'The primary Button always comes last in the Toolbar.', 'Inside a Toolbar, the primary Button comes last.'],
    [DIVIDED, 'A Divider goes between a SearchField and a FilterButton.', 'Always put a divider between a search field and a filter button.', 'Separate the SearchField from the FilterButton with a Divider.', 'SearchField is never next to a FilterButton without a Divider between them.', 'O Divider fica entre o SearchField e o FilterButton.'],
    [APART, 'Never place a Toast next to a Banner.', "Don't: put a Toast beside a Banner.", 'Toast and Banner never sit side by side.', 'Nunca coloques um Toast ao lado de um Banner.', 'O Toast nunca está ao lado do Banner.'],
    [ORDER, 'SearchField comes before FilterButton.', 'A FilterButton follows the SearchField.', 'Never put a FilterButton before a SearchField.', 'O SearchField vem antes do FilterButton.'],
    [{ kind: 'placement', place: 'apart', component: 'Button', props: { variant: 'primary' }, other: 'Button', otherProps: { variant: 'primary' } }, 'Never place two primary buttons side by side.', 'Two primary Buttons are never next to each other.'],
    [{ kind: 'placement', place: 'apart', component: 'Button', props: { variant: 'danger' }, other: 'Button', otherProps: { variant: 'primary' }, oneWay: true }, 'Button with `variant="danger"` is never followed by Button with `variant="primary"`.'],
  ]) for (const t of says) assert.deepEqual(read(t)?.guard, guard, t);
});

test('a sentence with a case, an exception or a word it cannot place is never made into a rule', () => {
  for (const t of ['The primary Button usually comes last.', 'On phones the primary Button comes last.', 'When space is short, the primary Button comes first.', 'Keep the primary Button last, unless the Toolbar is full.',
    'The fancy Button comes last in its row.', 'Put the Button on the left of the Toolbar.', 'Show the Toast before the page closes.', 'The Toast is the last resort.', 'The Toast comes last in its row.', 'Save changes before leaving.',
    'Use a Banner between releases and a Toast after.', 'Put Secondary, Cancel, Clear, or Back before Primary.', 'The Cancel comes before the Save.', 'Put `Cancel` before `Save`.', 'The Button comes before the Button.']) assert.equal(read(t), null, t);
  assert.notEqual(classifyRule('Never put a Button inside a Toolbar.', { component: 'Button' }, CTX()).guard.kind, 'placement', 'one inside another is the pairing it was');
});

test('a prop is written as the code names it, where the catalog knows it by Figma\'s name', () => {
  const ctx = ruleContext({ components: { Button: { props: { Type: { options: ['Primary', 'Ghost'] } } } }, catalog: { components: { Button: { props: { Type: { values: ['Primary', 'Ghost'], codeName: 'variant', codeValues: ['primary', 'ghost'] } } } } } });
  assert.deepEqual(read('The primary Button comes last in its row.', 'Button', ctx).guard, PRIMARY);
});

test('the rule is said back as one sentence, which reads back as the same rule, and in plain words', () => {
  for (const g of [PRIMARY, { ...PRIMARY, inside: 'Toolbar' }, DIVIDED, APART, ORDER, { ...APART, oneWay: true }, { ...DIVIDED, oneWay: true }, { ...DIVIDED, inside: 'Toolbar' }]) assert.ok(samePlacement(read(placementSaid(g)).guard, g), placementSaid(g));
  assert.equal(plainCheck(placementSaid(PRIMARY)), 'a button with the primary variant comes last in its row');
  assert.equal(plainCheck(placementSaid(DIVIDED)), 'a divider always goes between a search field and a filter button');
  assert.equal(plainCheck(placementSaid(APART)), 'a toast never sits beside a banner');
  assert.ok(samePlacement(APART, { ...APART, component: 'Banner', other: 'Toast' }), 'two that are never neighbours are, whichever is said first');
  assert.ok(!samePlacement(ORDER, { ...ORDER, component: 'FilterButton', other: 'SearchField' }), 'an order is not');
});

// One page, written as each framework writes it.
const AS = {
  Vue: ['a.vue', (x) => `<template>\n${x}\n</template>\n`, (n) => n, (c, a, b) => `<template v-if="${c}">${a}</template><template v-else>${b}</template>`, (p, v) => `:${p}="${v}"`],
  React: ['a.tsx', (x) => `import { Button } from '@acme/ui'\nexport const Page = ({ v, a }) => (\n${x}\n)\n`, (n) => n, (c, a, b) => `{${c} ? ${a} : ${b}}`, (p, v) => `${p}={${v}}`],
  Angular: ['a.ts', (x) => `import { Component } from '@angular/core';\n@Component({ selector: 'p', template: \`\n${x}\n\` })\nexport class Page {}\n`, (n) => `acme-${n.replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase()}`, (c, a, b) => `@if (${c}) { ${a} } @else { ${b} }`, (p, v) => `[${p}]="${v}"`],
  'Web Components': ['a.js', (x) => `import { LitElement, html } from 'lit';\nclass Page extends LitElement { render() { return html\`\n${x}\n\`; } }\ncustomElements.define('acme-page', Page);\n`, (n) => `acme-${n.replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase()}`, (c, a, b) => `\${this.${c} ? html\`${a}\` : html\`${b}\`}`, (p, v) => `.${p}=\${this.${v}}`],
};
const ALL = [PRIMARY, DIVIDED, APART];
const lines = (t) => new Set(t.split('\n').map((_, i) => i + 1));
const review = (file, text, placements, entryOf) => {
  const src = splitSource(file, text), tree = parseMarkup(src.markup, { syntax: src.syntax, line: src.line });
  const mark = (n) => { for (const c of [...(n.children ?? []), ...(n.given ?? [])]) { c.system = Object.keys(COMPONENTS).find((k) => c.tag.replace(/^acme-/, '').replace(/-/g, '').toLowerCase() === k.toLowerCase()) ?? null; mark(c); } };
  mark(tree);
  return habitReview(fromPageTree(tree, src.markup, { script: src.script, syntax: src.syntax }), { placements, entryOf }).findings.filter((f) => f.kind === 'placement');
};

for (const [framework, [file, wrap, tag, either, bound]] of Object.entries(AS)) {
  const el = (n, attrs = '', text = '') => `<${tag(n)}${attrs ? ` ${attrs}` : ''}>${text}</${tag(n)}>`;
  const save = el('Button', 'variant="primary"', 'Save'), cancel = el('Button', 'variant="secondary"', 'Cancel');
  // What both say, each in its own place: the edit check and the review of the page.
  const both = (body, guards = ALL) => { const t = wrap(body), a = guardFindings(t, lines(t), guards, { file }), b = review(file, t, guards); assert.deepEqual(a.map((f) => f.text).sort(), b.map((f) => f.message).sort(), `${framework}: ${body}`); return a; };

  test(`${framework}: the order, what goes between and the neighbours are held on an edit and on a page`, () => {
    assert.match(both(`<div>\n${save}\n${cancel}\n</div>`)[0].text, /^Button with variant="primary" is not last in its row: Button is read after it/);
    assert.deepEqual(both(`<div>\n${cancel}\n${save}\n</div>`), []);
    assert.match(both(`<div>${el('SearchField')}\n${el('FilterButton')}</div>`)[0].text, /^SearchField and FilterButton have no Divider between them/);
    assert.deepEqual(both(`<div>${el('SearchField')}${el('Divider')}${el('FilterButton')}</div>`), []);
    assert.match(both(`<div>${el('Toast')}${el('Banner')}</div>`)[0].text, /^Toast and Banner sit side by side/);
    assert.deepEqual(both(`<div>${el('Toast')}<p>Words</p>${el('Banner')}</div>`), []);
    assert.equal(both(`<div>${el('FilterButton')}${el('SearchField')}</div>`, [ORDER]).length, 1);
    assert.deepEqual(both(`<div>${el('SearchField')}${el('FilterButton')}</div>`, [ORDER]), []);
  });

  test(`${framework}: a row that turns around or stacks is judged by the order it is read in`, () => {
    for (const around of [`<div dir="rtl">`, `<div style="flex-direction:row-reverse">`, `<div data-look="flex flex-col-reverse sm:flex-row">`]) {
      assert.deepEqual(both(`${around}${cancel}${save}</div>`), [], `${around} the main one is read last`);
      assert.equal(both(`${around}${save}${cancel}</div>`).length, 1, `${around} the main one is read first`);
    }
  });

  test(`${framework}: two sides of a condition, a value not known and another place are never called broken`, () => {
    assert.deepEqual(both(`<div>${either('a', save, cancel)}</div>`), []);
    assert.deepEqual(both(`<div>${either('a', el('Toast'), el('Banner'))}</div>`), []);
    assert.deepEqual(both(`<div>${el('Button', bound('variant', 'v'), 'Save')}${cancel}</div>`), []);
    assert.deepEqual(both(`<div><div>${save}<p>One</p></div><div>${cancel}<p>Two</p></div></div>`), []);
    assert.equal(both(`<ul><li>${save}</li><li>${cancel}</li></ul>`).length, 1, 'one in each item of a list is one row');
  });

  test(`${framework}: a rule said of one place holds only inside it, and an edit answers only for what it touched`, () => {
    const inside = [{ ...PRIMARY, inside: 'Toolbar' }];
    assert.deepEqual(both(`<div>${save}${cancel}</div>`, inside), []);
    assert.equal(both(`<${tag('Toolbar')}><div>${save}${cancel}</div></${tag('Toolbar')}>`, inside).length, 1);
    const t = wrap(`<div>\n${save}\n${cancel}\n<p>Words</p>\n</div>`), at = t.split('\n').findIndex((l) => l.includes('Words')) + 1;
    assert.deepEqual(guardFindings(t, new Set([at]), ALL, { file }), []);
    assert.equal(guardFindings(t, new Set([at - 1]), ALL, { file })[0].line, at - 1);
  });
}

test('each framework\'s own ways: slots, a spread, a fragment, a render prop, a name imported as another', () => {
  const n = (file, text, guards = ALL) => placementsInFile(file, text, guards).length;
  const vue = (x) => `<template>${x}</template>`, jsx = (x) => `export const P = () => (${x})`;
  assert.equal(n('a.vue', vue('<Dialog><template #footer><Button variant="primary" /><Button /></template></Dialog>')), 1);
  assert.equal(n('a.vue', vue('<Dialog><template #a><Button variant="primary" /></template><template #b><Button /></template></Dialog>')), 0);
  assert.equal(n('a.vue', vue('<div><Toast v-if="a" /><Banner v-if="b" /></div>')), 0, 'two conditions may never meet');
  assert.equal(n('a.vue', vue('<div><Toast v-if="a" /><Banner /></div>')), 1, 'when it shows, they are neighbours');
  assert.equal(n('a.vue', vue('<div><Button variant="primary" v-bind="p" /><Button v-bind="q" /></div>')), 0, 'what a spread sets is not known');
  assert.equal(n('a.tsx', jsx('<Dialog actions={<><Button variant="primary" /><Button /></>} />')), 1);
  assert.equal(n('a.tsx', jsx('<Dialog a={<Button variant={"primary"} />} b={<Button />} />')), 0);
  assert.equal(n('a.tsx', jsx('<div>{a && <Toast />}{!a && <Banner />}</div>')), 0);
  assert.equal(n('a.tsx', jsx('<div>{a ? <Toast /> : null}<Banner /></div>')), 1);
  assert.equal(n('a.tsx', jsx('<div><Toast />{children}<Banner /></div>')), 0, 'what stands there is not known');
  assert.equal(n('a.tsx', `import { Toast as Note } from '@acme/ui'\n${jsx('<div><Note /><Banner /></div>')}`), 1);
  assert.equal(n('a.tsx', 'const A = () => <Toast />\nconst B = () => <Banner />'), 0, 'two components of one file are never neighbours');
  assert.equal(n('a.component.html', '<div><acme-button [variant]="\'primary\'"></acme-button><acme-button></acme-button></div>'), 1);
  assert.equal(n('a.component.html', '<div><acme-toast *ngIf="a"></acme-toast><acme-banner *ngIf="!a"></acme-banner></div>'), 0);
  assert.equal(n('a.component.html', '<div><button acme-button variant="primary"></button><button acme-button></button></div>'), 1);
  assert.equal(n('a.html', '<acme-dialog><acme-button slot="a" variant="primary"></acme-button><acme-button slot="b"></acme-button></acme-dialog>'), 0);
  assert.equal(n('a.css', '.toast + .banner { margin: 0 }'), 0);
});

test('a default counts, by either name of its prop, and a composition is held the same', () => {
  const entryOf = (n) => (n === 'Button' ? { props: { Type: { values: ['Primary', 'Ghost'], codeName: 'variant', codeValues: ['primary', 'ghost'], default: 'Primary' } } } : null);
  const row = (...c) => plainNodes(fromComposition({ component: 'Row', children: c }));
  const b = (props) => ({ component: 'Button', props });
  assert.equal(placementFindings(row(b({}), b({ Type: 'Ghost' })), [PRIMARY], { entryOf }).length, 1, 'left out, it is the primary one');
  assert.equal(placementFindings(row(b({ Type: 'Ghost' }), b({ Type: 'Primary' })), [PRIMARY], { entryOf }).length, 0);
  const r = habitReview(fromComposition({ component: 'Page', children: [{ component: 'Toast' }, { component: 'Banner' }] }), { placements: [APART] });
  assert.equal(r.findings.find((f) => f.kind === 'placement').path, '0.1');
});

const page = (name, rules, more = {}) => ({ kind: 'component', layer: 'components', name, file: `components/${name}.dsds.json`, purpose: [], whenToUse: [], whenNotToUse: [], mistakes: [], limitations: [], rules: rules.map((text) => ({ text, level: null })), sections: [], ...more });

test('a rule is drafted with the place it was read from, holds nothing until a yes, and stops with a no', () => {
  const rule = 'The primary Button comes last in its row.', e = page('Button', [rule]);
  const x = pageRules(e, 'Button', CTX()).rules[0];
  assert.equal(x.status, 'checkable');
  assert.equal(x.guard.readFrom, 'the page Button, Rules');
  const [[key, p]] = [...ruleProposals(new Map([[e, { rules: [x] }]]))];
  assert.equal(key, ruleKey('guard', 'Button', rule));
  assert.ok(p.evidence.includes('Read from the page Button, Rules.'));
  const text = '<template><div><Button variant="primary" /><Button /></div></template>';
  assert.deepEqual(guardFindings(text, lines(text), guardsOf({}), { file: 'a.vue' }), [], 'drafted only');
  assert.ok(!sureCheck({ kind: 'guard', level: 'must', rule: 'Never place a Toast next to a Banner.', guard: APART }, undefined), 'never turned on by the engine itself, whatever its level');
  const { authored } = withGuard({ ...p.guard, page: 'Button' }, { authored: {}, id: key, rule });
  const found = guardFindings(text, lines(text), guardsOf(authored), { file: 'a.vue' });
  assert.equal(found[0].rule, key);
  assert.match(found[0].text, /\(the team's rule: "The primary Button comes last in its row"\)$/);
  assert.equal(tryGuard(p.guard, [{ file: 'a.vue', text }]).hits.length, 1, 'tried on what is built before anyone says yes');
  assert.equal(classifyRule(rule, { component: 'Button' }, CTX({ authored })).status, 'checked');
  assert.equal(markedRules([rule], 'Button', CTX({ authored }))[0].checkedBy, 'automated');
  assert.deepEqual(guardsOf(withoutGuard(p.guard, { authored, id: key }).authored), []);
});

test('the same is read from a page\'s other lines, a decision and a story, each once and with its place', () => {
  const dir = makeFixture({
    'DECISIONS.md': '# Decisions\n\n## Toast and Banner never sit side by side.\n\nWhy: two messages at once.\n',
    'docs/adr/0001-search.md': '# SearchField comes before FilterButton\n\nStatus: Accepted\n\n## Decision\n\nSearchField comes before FilterButton.\n',
    'src/FilterButton.tsx': 'export const FilterButton = () => null\n',
    'src/FilterButton.stories.tsx': "// A Divider goes between a SearchField and a FilterButton.\nexport default { component: FilterButton }\n",
  });
  const button = page('Button', [], { sections: [{ title: 'Placement', text: 'In a row of actions the main one comes last. It is easy to reach.' }] }), toast = page('Toast', ['Never place a Toast next to a Banner.']), filter = page('FilterButton', []);
  const snap = { entities: [button, toast, filter] }, matched = new Map([['Button', button], ['Toast', toast], ['FilterButton', filter]]);
  const texts = placementTexts(dir, {}, snap, { codeFiles: { FilterButton: 'src/FilterButton.tsx' } });
  const rules = layerRules(snap, matched, CTX(), { placements: texts });
  const from = (e) => (rules.get(e)?.rules ?? []).filter((r) => r.guard?.kind === 'placement').map((r) => [placementSaid(r.guard), r.guard.readFrom]);
  assert.deepEqual(from(button), [['Button with variant="primary" comes last in its row.', 'the page Button, Placement']]);
  assert.deepEqual(from(toast), [['Toast never sits beside Banner.', 'the page Toast, Rules']], 'the decision says what its page says already');
  assert.deepEqual(from(filter).sort(), [['Divider always goes between SearchField and FilterButton.', 'src/FilterButton.stories.tsx:1'], ['SearchField comes before FilterButton.', 'docs/adr/0001-search.md']].sort());
  assert.equal(layerRules(snap, matched, CTX(), {}).get(button), undefined, 'a page with no rule has none without them');
  assert.deepEqual(storyWords("/** Shown alone. */\nconst a = { description: 'Never beside a Banner.' }").map((w) => [w.text, w.line]), [['Shown alone.', 1], ['Never beside a Banner.', 2]]);
});

test('what a page shows as the mistake is never drafted as the rule', () => {
  const wrong = (e) => { const m = new Map([['Button', e]]), texts = placementTexts(null, {}, { entities: [e] }); return (layerRules({ entities: [e] }, m, CTX(), { placements: texts }).get(e)?.rules ?? []).filter((r) => r.guard).map((r) => placementSaid(r.guard)); };
  const first = 'The primary Button comes first in its row.';
  assert.deepEqual(wrong(page('Button', [], { mistakes: [first] })), []);
  assert.deepEqual(wrong(page('Button', [], { sections: [{ title: 'Placement', text: `Do\n- The secondary Button comes before the primary Button.\n\n**Don't**\n- ${first}\n- Never place a Toast next to a Banner.` }] })), ['Button with variant="secondary" comes before Button with variant="primary".', 'Toast never sits beside Banner.']);
  assert.deepEqual(wrong(page('Button', [], { mistakes: ['Never place a Toast next to a Banner.'] })), ['Toast never sits beside Banner.']);
  for (const t of [`Wrong: ${first}`, `❌ ${first}`, 'Should the primary Button come first in its row?']) assert.equal(read(t), null, t);
  assert.equal(classifyRule(first, { component: 'Button', level: 'must-not' }, CTX()).guard, undefined, 'a rule marked as never to do');
});

test('a rule that names a component the system does not have is said, never drafted', async () => {
  const { checkPage } = await import('../lib/intent-truth.mjs');
  const r = classifyRule('Never put a `Ribbon` beside a Toast.', { component: 'Toast' }, CTX());
  assert.deepEqual([r.status, r.guard, r.unknown], ['judgment', undefined, ['Ribbon']]);
  const facts = { components: COMPONENTS, comps: new Map(Object.keys(COMPONENTS).map((n) => [n.toLowerCase(), n])), allProps: new Set(['variant']), words: new Set(), tokens: new Set(), text: '', hasFile: () => false, a11y: {}, changed: {} };
  const found = checkPage(page('Toast', ['Never put a `Ribbon` beside a Toast.', 'Never put a Banner beside a Toast.']), facts, { component: 'Toast' });
  assert.deepEqual(found.filter((f) => f.kind === 'name').map((f) => f.says), ['`Ribbon`']);
  const doc = { guards: [{ key: 'k', rule: 'r', ...APART, component: 'Tost' }, { key: 'l', rule: 'r', ...DIVIDED }] };
  const said = authoredShape(doc, { components: Object.keys(COMPONENTS) });
  assert.deepEqual(said.map((p) => [p.kind, p.at]), [['authored-unknown-name', 'guards[0].component']]);
});

test('agents read it before they place anything: the contract, the catalog, --query, llms.txt and a pattern\'s contract', async () => {
  const { generateContracts } = await import('../lib/contract-gen.mjs');
  const comp = { nodeId: '1:1', properties: {}, annotations: [] };
  const dir = makeFixture({
    'theme.css': ':root{}\n', 'vars.json': { color: { light: {} }, sizing: {}, typography: {} },
    'struct.json': { components: { toast: { nodeId: '1:1', h: 24, variants: {} }, banner: { nodeId: '1:2', h: 24, variants: {} } } },
    'props.json': { toast: comp, banner: { ...comp, nodeId: '1:2' } },
    'contract.authored.json': { guards: [{ key: 'guard:toast:1', rule: 'Never place a toast next to a banner.', kind: 'placement', place: 'apart', component: 'toast', other: 'banner', readFrom: 'the page Toast, Rules' }] },
  });
  const cfg = { paths: { themeCSS: 'theme.css', snapshotVars: 'vars.json', snapshotStructure: 'struct.json', compPropsSnapshot: 'props.json' }, figma: { modes: [{ name: 'Light', snapshotKey: 'light' }] } };
  const r = await generateContracts(dir, cfg, {});
  const json = (re) => JSON.parse(readFileSync(join(r.outDir, String(readdirSync(r.outDir, { recursive: true }).find((f) => re.test(String(f))))), 'utf8'));
  assert.deepEqual(json(/banner\.contract\.json$/i).placement, [{ says: 'toast never sits beside banner.', place: 'apart', with: ['toast'], rule: 'Never place a toast next to a banner.', from: 'the page Toast, Rules' }]);
  assert.equal(json(/catalog\.json$/).components.toast.placement[0].says, 'toast never sits beside banner.');
  assert.match(readFileSync(join(r.outDir, 'llms.txt'), 'utf8'), /\n {4}- beside others: toast never sits beside banner\.\n/);
  const { answer, answerLines } = await import('../lib/query.mjs');
  assert.match([answerLines(answer('toast', { catalog: json(/catalog\.json$/) }))].flat().join('\n'), /\n {2}beside other components:\n {4}toast never sits beside banner\. \(from the page Toast, Rules\)/);
  const e = { layer: 'patterns', name: 'Alerts', file: 'p/alerts.dsds.json', rules: [{ text: 'Never place a toast next to a banner.', level: 'must' }] };
  assert.equal(patternContracts([e], ['toast', 'banner'], { heldAs: () => 'toast never sits beside banner.' })[0].contract.rules[0].held, 'toast never sits beside banner.');
  assert.deepEqual(placementsOf('toast', [{ ...APART, retired: '2027-01-01' }]), [], 'a retired one is not said');
});

test('from the terminal: the rule is asked, a yes writes it and the hook holds it; a name not there is a finding', () => {
  const dir = tempDir('side-by-side-');
  const put = (f, x) => { mkdirSync(join(dir, f, '..'), { recursive: true }); writeFileSync(join(dir, f), typeof x === 'string' ? x : JSON.stringify(x)); };
  const layer = (rules) => put('intent-layer.snapshot.json', { _source: { id: 'dsds', label: 'the intent layer', url: 'docs', sha: 'abc' }, entities: [entityView({ kind: 'component', id: 'component-button', name: 'Button', sections: [{ kind: 'guidelines', title: 'Rules', items: rules.map((statement) => ({ statement })) }] }, 'docs/components/button.dsds.json', 'components')] });
  put('ds-config.json', { name: 'Acme', intentLayer: './docs/' });
  put('.design-system-engine-out/code.snapshot.json', { api: { Button: { file: 'src/Button.vue', props: { variant: { type: 'string', options: ['primary', 'secondary'] } } } } });
  put('src/Button.vue', '<template><button><slot /></button></template>\n');
  const rule = 'The primary Button comes last in its row.';
  layer([rule]);
  // As a person runs it: on CI the engine never writes its own files (writes.mjs), so the run is not a CI one.
  const run = (...a) => spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), ...a], { cwd: dir, encoding: 'utf8', env: { ...process.env, CI: '', DESIGN_SYSTEM_ENGINE_NO_AUTO_UPDATE: '1' } });
  const first = run('--check-intent');
  assert.match(first.stdout, /comes last in its row\.(?: {2}\[guard:Button:\w+\])/, first.stdout + first.stderr);
  const yes = run('--intent-decide', ruleKey('guard', 'Button', rule), 'yes');
  assert.match(yes.stdout, /written into contract\.authored\.json → guards/, yes.stdout + yes.stderr);
  const content = '<template>\n  <div>\n    <Button variant="primary">Save</Button>\n    <Button variant="secondary">Cancel</Button>\n  </div>\n</template>\n';
  const said = editCheck({ tool_name: 'Write', tool_input: { file_path: join(dir, 'src', 'Page.vue'), content } }, { root: dir, cfg: {}, headOf: () => null });
  assert.match(said, /Button with variant="primary" is not last in its row/);
  put('DECISIONS.md', '# Decisions\n\n## Never put a `Ribbon` beside a Button.\n');
  const noted = run('--check-intent');
  assert.equal(noted.status, 1, noted.stdout);
  assert.match(noted.stdout, /DECISIONS\.md\n.*Never put a `Ribbon` beside a Button/);
  put('DECISIONS.md', '# Decisions\n');
  layer([rule, 'Never put a `Ribbon` beside a Button.']);
  const wrong = run('--check-intent');
  assert.equal(wrong.status, 1, wrong.stdout);
  assert.match(wrong.stdout, /The rule says where `Ribbon` sits, and no component is called that|No component, prop or name in the code or Figma is called that/);
});

test('no part that reads a page\'s rules loads in a loop: each loads first, on its own', () => {
  for (const m of ['doc-source-dsds', 'intent-layer', 'rule-checks', 'lessons', 'page-check', 'contract-dsds', 'side-by-side']) {
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', `await import(${JSON.stringify(new URL(`../lib/${m}.mjs`, import.meta.url).href)})`], { encoding: 'utf8' });
    assert.equal(r.status, 0, `${m}.mjs: ${r.stderr}`);
  }
});
