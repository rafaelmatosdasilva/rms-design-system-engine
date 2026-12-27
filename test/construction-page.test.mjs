// The Construction page's two sides: how the system is built in Figma and in the code, and every place that breaks
// it, each with who fixes it (construction-page.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { templateText } from '../lib/control-center-template.mjs';
import { figmaRules, familyRules, tokenRules, codeRules, constructionView } from '../lib/construction-page.mjs';

const byId = (rules, id) => rules.find((r) => r.id === id);

test('in Figma: the file\'s hygiene as rules, each with how many follow it and who fixes it', () => {
  const values = {
    cardTile: { hygiene: { raw: [], rawCount: 0, description: true } },
    chipFilter: { hygiene: { raw: [{ field: 'fill', value: '#ff0000', at: 'chipFilter/Label' }], rawCount: 1, detached: ['chipFilter/Icon'] } },
    listRow: { hygiene: { renamed: [{ at: 'listRow/Action', component: 'buttonTertiary', layer: 'Button Tertiary' }] } },
  };
  const scopes = { 'V:1': { name: 'spacing/gap/s', scopes: ['GAP'] }, 'V:2': { name: 'primitives/blue/500', scopes: ['ALL_SCOPES'] } };
  const rules = figmaRules(values, scopes);
  const bound = byId(rules, 'figma-values-bound');
  assert.equal(bound.status, 'fix');
  assert.deepEqual([bound.follows, bound.of], [2, 3]);
  assert.equal(bound.toFix[0].component, 'chipFilter');
  assert.equal(bound.side, 'figma');
  assert.equal(bound.who, 'figma');
  assert.equal(byId(rules, 'figma-not-detached').toFix[0].value, 'chipFilter/Icon is detached from its instance');
  assert.equal(byId(rules, 'figma-instance-named').toFix[0].component, 'listRow');
  assert.equal(byId(rules, 'figma-variable-scope').status, 'rule', 'nothing bound outside its scope: a rule every one follows');
  const all = byId(rules, 'figma-scoped-variables');
  assert.deepEqual([all.follows, all.of, all.toFix[0].where], [1, 2, 'primitives/blue/500']);
  assert.ok(!rules.some((r) => /auto layout|description/i.test(r.says)), 'auto layout and descriptions are the grammar\'s own rules, never twice');
  assert.deepEqual(figmaRules({}), [], 'no sweep record: nothing said');
});

test('the components of one type compared with each other: a state set two ways, one thing two names, what most have', () => {
  const v = (props) => ({ properties: props });
  const props = {
    buttonPrimary: v({ disabled: { type: 'VARIANT', variantOptions: ['false', 'true'] }, 'labelContent#1:0': { type: 'TEXT' }, 'showIcon#1:1': { type: 'BOOLEAN' } }),
    buttonSecondary: v({ disabled: { type: 'VARIANT', variantOptions: ['false', 'true'] }, 'labelContent#2:0': { type: 'TEXT' }, 'showIcon#2:1': { type: 'BOOLEAN' } }),
    buttonGhost: v({ disabled: { type: 'VARIANT', variantOptions: ['false', 'true'] }, 'labelContent#3:0': { type: 'TEXT' }, 'showIcon#3:1': { type: 'BOOLEAN' } }),
    buttonDanger: v({ state: { type: 'VARIANT', variantOptions: ['default', 'disabled'] }, 'Label#4:0': { type: 'TEXT' } }),
  };
  const rules = familyRules(props);
  assert.equal(byId(rules, 'family-states').toFix[0].component, 'buttonDanger');
  assert.equal(byId(rules, 'family-states').status, 'fix');
  assert.equal(byId(rules, 'family-names').toFix[0].component, 'buttonDanger');
  const has = byId(rules, 'family-has');
  assert.equal(has.status, 'decide', 'a component may leave out what its family has on purpose: to decide, never to fix');
  assert.equal(has.who, 'both');
  assert.deepEqual(familyRules({ chip: v({}) }), [], 'no type of three or more: nothing compared');
});

test('the tokens: named by role, layered where their value changes, brands that pin what they inherit', () => {
  const vars = {
    color: { light: { 'surface/base/color': '#fff', 'text/blue/color': '#00f', 'border/subtle/color': '#ccc' }, dark: { 'surface/base/color': '#000', 'text/blue/color': '#00f', 'border/subtle/color': '#333' } },
    aliases: {},
  };
  const todos = [{ kind: 'Same value', who: 'both', say: '2 groups of tokens hold the same value.', todo: 'Decide for each group.' }, { kind: 'Broken alias', who: 'code', say: 'in the code', todo: 'x' }];
  const brands = { brands: [] };
  const jobs = [{ var: '--border-subtle', controls: [], others: ['card'], low: [{ name: 'input' }] }];
  const rules = tokenRules({ vars, todos, brands, jobs });
  const look = byId(rules, 'tokens-named-by-role');
  assert.equal(look.toFix[0].where, 'text/blue/color');
  assert.equal(byId(rules, 'tokens-one-primitive').status, 'decide');
  assert.equal(byId(rules, 'tokens-aliases').status, 'rule', 'the code\'s broken alias is the code side\'s, never said as Figma\'s');
  const layer = byId(rules, 'tokens-first-layer');
  assert.equal(layer.status, 'decide');
  assert.match(layer.toFix[0].value, /1 token is defined the same in every mode \(text\/blue\/color\)/);
  assert.equal(byId(rules, 'tokens-control-border').toFix[0].where, '--border-subtle');
  assert.equal(byId(rules, 'tokens-one-job').status, 'decide');
  assert.ok(!byId(rules, 'tokens-unused'), 'a token no component uses yet is not said here: it is no fault, and the page is for what is to fix or to decide');
});

test('in the code: values written by hand, broken aliases, the gates that lint the code and near copies, each a developer\'s or a decision', () => {
  const census = { files: [{ file: 'src/chip.css', errors: 1, findings: [{ line: 4, level: 'error', text: 'color: #b42318 is written by hand; use --color-danger' }, { line: 9, level: 'warning', text: 'z-index: 50' }] }] };
  const records = [{ check: 'No invented CSS variables', rule: null, component: null, evidence: '--brand-glow is declared and traces to no Figma token' }, { check: 'Clean CSS', rule: 'No unused variable', component: 'chipFilter', evidence: '--chip-old is never used' }, { check: 'Token values', component: null, evidence: 'not a lint' }];
  const todos = [{ kind: 'Broken alias', who: 'code', say: '1 token in the code points at a token declared nowhere.', todo: 'Point each one at the token that replaced it.' }, { kind: 'Broken alias', who: 'figma', say: 'Figma', todo: 'y' }];
  const copies = [{ component: 'chipFilter', product: 'acme-app', file: 'src/tag.css', line: 3, cls: 'tag', same: 7, of: 8 }];
  const rules = codeRules({ census, records, todos, copies });
  assert.ok(rules.every((r) => r.side === 'code'));
  const vals = byId(rules, 'code-values-tokens');
  assert.deepEqual(vals.toFix.map((t) => t.where), ['src/chip.css:4'], 'errors only: a warning is the census\'s to say');
  assert.equal(vals.of, undefined, 'only the breaks are known: no share is said');
  assert.equal(byId(rules, 'code-aliases').toFix.length, 1, 'Figma\'s broken alias is Figma\'s side');
  assert.equal(byId(rules, 'code-variables-traced').toFix[0].value, '--brand-glow is declared and traces to no Figma token');
  assert.equal(byId(rules, 'code-clean-css').says, 'No unused variable', 'the gate\'s own rule in plain words, when its record has one');
  assert.equal(byId(rules, 'code-text-casing').status, 'rule', 'a gate whose records say nothing: a rule kept');
  assert.ok(!rules.some((r) => r.toFix.some((t) => t.value === 'not a lint')), 'a gate that compares values is not linting the code');
  const near = byId(rules, 'code-near-copies');
  assert.deepEqual([near.status, near.who], ['decide', 'both']);
  assert.match(near.toFix[0].value, /acme-app's \.tag is nearly chipFilter/);
  assert.deepEqual(codeRules(), [], 'nothing read: nothing said');
});

test('in the code: behaviour a component writes by hand that an installed library gives, a change for the code', () => {
  const behaviour = [{ kind: 'own-outside-click', component: 'menuButton', file: 'src/MenuButton.vue', line: 7, lines: [5, 7], library: '@vueuse/core', name: 'onClickOutside', keepMatch: 'closes itself on a click outside', says: 'menuButton closes itself on a click outside (lines 5 to 7), and the project installs @vueuse/core, whose onClickOutside does it: use it and drop those lines, or keep its own and say why' }];
  const r = byId(codeRules({ behaviour }), 'code-behaviour-installed');
  assert.deepEqual([r.side, r.who, r.status, r.area], ['code', 'code', 'fix', 'interactions']);
  assert.deepEqual(r.toFix.map((t) => [t.component, t.where]), [['menuButton', 'src/MenuButton.vue:7']]);
  assert.equal(r.todo, 'In `menuButton`, use `onClickOutside` from `@vueuse/core` and drop lines 5 to 7 of `src/MenuButton.vue`, where it closes itself on a click outside by hand.', 'one component: the whole task in one sentence');
  assert.equal(r.saidWhole, true, 'and no list under it saying it again');
  assert.match(r.says, /^The code /, 'named as the code\'s rule');
  assert.deepEqual(r.keep, [{ component: 'menuButton', match: 'closes itself on a click outside' }], 'Keep its own finds it by its words');
  assert.ok(!byId(codeRules({ behaviour: [] }), 'code-behaviour-installed'), 'nothing found: nothing said');
});

test('in the code: the team\'s own token files against the W3C token format, each break with its line and section', () => {
  const tokenFiles = { files: ['src/acme.tokens.json'], findings: [{ kind: 'token-file-shape', level: 'error', file: 'src/acme.tokens.json', line: 4, token: 'color.brand.$value', section: 'DTCG 2025.10 Color module 4.1', says: 'a colour is an object of its colour space and components' }] };
  const r = byId(codeRules({ tokenFiles }), 'code-token-format');
  assert.deepEqual([r.side, r.who, r.status, r.area], ['code', 'code', 'fix', 'variables']);
  assert.deepEqual(r.toFix, [{ component: null, where: 'src/acme.tokens.json:4', value: 'color.brand.$value a colour is an object of its colour space and components (DTCG 2025.10 Color module 4.1)' }]);
  assert.equal(byId(codeRules({ tokenFiles: { files: ['a.tokens'], findings: [] } }), 'code-token-format').status, 'rule', 'files that follow the format: a rule kept');
  assert.ok(!byId(codeRules({ tokenFiles: { files: [], findings: [] } }), 'code-token-format'), 'no token file: nothing said');
});

test('both sides in one view, the grammar\'s first; nothing on either side, no page', () => {
  const grammar = [{ id: 'auto-layout', area: 'layout', says: 'Every component lays out with auto layout', status: 'fix', follows: 3, of: 4, toFix: [{ component: 'x', value: 'y' }] }, { id: 'case', area: 'naming', says: 'c', status: 'decide', follows: 1, of: 2, toFix: [] }];
  const v = constructionView({ grammar, code: codeRules({ todos: [{ kind: 'Font written by hand', who: 'code', say: 's', todo: 't' }] }), listed: true });
  assert.deepEqual(v.rules.map((r) => r.id), ['auto-layout', 'case', 'code-font-family']);
  assert.deepEqual(v.rules.map((r) => [r.side, r.who]), [['figma', 'figma'], ['figma', 'both'], ['code', 'code']]);
  assert.equal(v.listed, true);
  assert.equal(constructionView({}), null);
});

test('the page: in the menu by default, one table whose heads sort, chips for what is left to do', () => {
  const tpl = templateText();
  const page = tpl.slice(tpl.indexOf('if (DATA.construction)'), tpl.indexOf('// The changes made in Figma: each change made'));
  assert.deepEqual([...page.matchAll(/\n      \['([^']+)', function \(r\)/g)].map((m) => m[1]), ['Rule', 'Area', 'Source', 'Follow it', 'Owned by', 'Status'], 'one head a column, each sorting by it; no To do column');
  assert.match(page, /'<th data-sort="' \+ esc\(c\[0\]\) \+ '" aria-sort="none"><button type="button" class="cc-mx-sort">' \+ esc\(c\[0\]\) \+ MX_TRI/, 'every head a button, with the mark of the column sorted by');
  assert.match(page, /table\._sortDir = table\._sortKey === key \? -table\._sortDir : 1;/, 'the same head again sorts the other way round, each table its own order');
  assert.ok(!/data-chip-group=/.test(page), 'which side a rule is on is a column, never a chip');
  assert.ok(!/label: 'In Figma'|label: 'In the code'|label: 'Notes'/.test(page), 'which side a rule is on is a filter of its own, never a chip beside the statuses');
  assert.deepEqual([...page.matchAll(/\{ key: '(\w+)', label: '([^']+)'/g)].map((m) => [m[1], m[2]]), [['source', 'Source'], ['area', 'Area']], 'where it was read from, then the area: lists');
  assert.match(page, /var cxStatusChips = \['fix', 'decide', 'notrun', 'rule'\]\.filter\(function \(k\) \{ return k !== 'notrun' \|\| RULES\.some\(function \(r\) \{ return r\.status === 'notrun'; \}\); \}\)\.map\(function \(k\) \{ return \{ key: k, label: ST\[k\]\[1\], dot: ST\[k\]\[0\]/, 'each status a chip of its own, with its dot, read without opening a list: Not run only when a check has not run');
  assert.match(page, /data-f data-f-area="' \+ esc\(AREA\[r\.area\] \|\| capital\(r\.area\)\)/, 'every row says its values to the filter');
  // One What to do at the top: what is asked, why, every component it changes with its change, then the buttons (the
  // owner's, 15 December 2026). Then each of the table's columns, a card by its name (the owner's rule, 29 November 2026).
  assert.match(page, /var body = card\('What to do', lead \+ \(r\.detail \? '<p class="cc-cx-why-line">' \+ pillNamesIn\('Why\? ' \+ r\.detail\) \+ '<\/p>' : ''\) \+ \(r\.status === 'rule' \|\| r\.saidWhole \? '' : list\) \+ actions\) \+ placesCard\s*\+ card\('Area'[^\n]*card\('Source', [^\n]*see \? \{ see: see \} : null\)[^\n]*card\('Follow it'[^\n]*\n\s*\+ card\('Owned by'[^\n]*card\('Status'/, 'What to do first, its why under it, holding what it changes, then each column of the table');
  assert.ok(!/card\('Description'|'Components it changes \('/.test(page), 'never a Description or a list of components apart from What to do');
  assert.match(page, /Hand each change back as a patch for a person to apply, and change no code yourself\./, 'the code\'s change is handed back, never written over the code people wrote');
  const gen = readFileSync(new URL('../lib/control-center-gen.mjs', import.meta.url), 'utf8');
  assert.match(gen, /const constructionShow = controlCenterOf\(cfg\)\?\.construction \?\? 'listed';/, 'in the menu unless the team leaves it out');
});

test('a Figma check that waits on a fresh scan is Not run, with what it waits for, never Done on nothing', () => {
  const v = constructionView({
    figma: [{ id: 'opacity-bound', side: 'figma', status: 'rule', says: 'Opacity is bound', toFix: [] }, { id: 'own-tokens', side: 'figma', status: 'fix', says: 'Own tokens', toFix: [{ component: 'button' }] }],
    code: [{ id: 'opacity-bound', side: 'code', status: 'rule', says: 'Same id on the code side', toFix: [] }],
    waiting: [{ field: 'looks', what: 'each layer\'s opacity and border', rules: ['opacity-bound'] }],
  });
  const [fig, own, code] = v.rules;
  assert.deepEqual([fig.status, fig.waits, fig.toFix], ['notrun', 'each layer\'s opacity and border', []]);
  assert.equal(own.status, 'fix', 'a check that does not wait keeps its status');
  assert.equal(code.status, 'rule', 'the code side never waits on Figma');
  // A waiting check that found nothing, so no rule stands for it, gets a row of its own, said as the check says itself.
  const only = constructionView({ waiting: [{ field: 'looks', what: 'each layer\'s opacity and border', rules: ['opacity-bound', 'border-bound'] }] });
  assert.deepEqual(only.rules.map((r) => [r.id, r.side, r.status, r.waits]), [['opacity-bound', 'figma', 'notrun', 'each layer\'s opacity and border'], ['border-bound', 'figma', 'notrun', 'each layer\'s opacity and border']]);
  assert.ok(only.rules.every((r) => r.says && r.area && r.of === 0));
  assert.equal(v.rules.filter((r) => r.id === 'opacity-bound' && r.side === 'figma').length, 1, 'never a second row beside the rule that stands for it');
});

test('in the code: the published package and the options typed wider than the code, each line with what to write', () => {
  const packages = { packages: [{ name: '@acme/ds', files: 3 }], findings: [{ kind: 'pack-own-copy', package: '@acme/ds', path: 'vue', says: 'Vue is one of its "dependencies"', fix: 'move vue to "peerDependencies"' }] };
  const p = byId(codeRules({ packages }), 'code-package-whole');
  assert.deepEqual([p.status, p.toFix[0].where], ['fix', 'vue']);
  assert.match(p.toFix[0].value, /To fix it, move vue to "peerDependencies"/);
  assert.equal(byId(codeRules({ packages: { ...packages, findings: [] } }), 'code-package-whole').status, 'rule', 'nothing broken: a rule kept');
  assert.ok(!byId(codeRules({ packages: { packages: [{ name: '@acme/ds', notBuilt: ['dist'] }], findings: [] } }), 'code-package-whole'), 'not built here: never said as passed');
  const o = byId(codeRules({ openOptions: [{ component: 'chip', file: 'src/Chip.tsx', line: 4, says: 'size takes any text', fix: "size: 's' | 'm'" }] }), 'code-options-closed');
  assert.deepEqual([o.toFix[0].component, o.toFix[0].where], ['chip', 'src/Chip.tsx:4']);
  assert.ok(!byId(codeRules({}), 'code-options-closed'), 'not read: nothing said');
});
