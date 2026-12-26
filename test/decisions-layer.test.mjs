// Decisions written in the intent layer (decisions.mjs, doc-source-dsds.mjs, intent-changes.mjs decisionPlan).
import { test } from 'node:test';
import { templateText } from '../lib/control-center-template.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseDecision, decisionLine, layerDecisionsOf, decisionsFrom, decisionView, ruledOutLines } from '../lib/decisions.mjs';
import { entityView } from '../lib/doc-source-dsds.mjs';
import { decisionPlan } from '../lib/intent-changes.mjs';
import { buildLlms } from '../lib/contract-gen.mjs';

test('a decision is one line a person reads, and the engine reads back', () => {
  const line = 'Tile has no Large size. Ruled out: a Large size; a size picked per page. Why: no screen needs it. Decided by Pat on 27 Oct 2026.';
  const d = parseDecision(line);
  assert.deepEqual(d, { what: 'Tile has no Large size', ruledOut: ['a Large size', 'a size picked per page'], why: 'no screen needs it', by: 'Pat', at: '2026-10-27' });
  assert.equal(decisionLine(d), line);
  assert.deepEqual(parseDecision('Use Toast for confirmations. Why: it does not block. Ruled out: Modal or Snackbar.').ruledOut, ['Modal', 'Snackbar'], 'in any order');
  assert.deepEqual(parseDecision('Forms show errors after submit.'), { what: 'Forms show errors after submit', ruledOut: [], why: null, by: null, at: null });
});

test('a page\'s Decisions section is read as its decisions, on any page of the layer and on the system\'s own', () => {
  const page = entityView({ kind: 'component', name: 'Tile Card', sections: [{ kind: 'section', title: 'Decisions', freeform: [{ title: 'Decisions', body: '- Tile has no Large size. Ruled out: a Large size. Why: no screen needs it.\n- **Draft:** Tiles never nest.' }] }] }, 'specs/tile.dsds.json', 'components');
  assert.equal(page.decisions.length, 2);
  assert.equal(page.rules.length, 0, 'never read as rules');
  const pattern = { kind: 'entry', layer: 'patterns', name: 'Forms', file: 'specs/forms.dsds.json', decisions: ['Errors show after submit. Ruled out: errors while typing.'] };
  const snap = { entities: [{ ...page, layer: 'components' }, pattern], system: { sections: [{ title: 'Decisions', text: '- No Rating component this year. Ruled out: a Rating component.' }] }, _source: { entry: 'specs/system.dsds.json' } };
  const log = layerDecisionsOf(snap, (e) => (e.name === 'Tile Card' ? 'tileCard' : null));
  assert.deepEqual(log.map((d) => [d.page, d.about, d.component, d.what]), [['Tile Card', 'Components', 'tileCard', 'Tile has no Large size'], ['Forms', 'Patterns', null, 'Errors show after submit'], ['The system', 'System', null, 'No Rating component this year']], 'a draft is not a decision yet');
  const view = decisionView(decisionsFrom({ layer: log }));
  assert.deepEqual(ruledOutLines(view, 'tileCard'), ['decided against: a Large size - no screen needs it (written in the intent layer)']);
});

test('a decision is written on the page it is about: its spec\'s Decisions heading, else its DSDS file', () => {
  const snap = { entities: [{ kind: 'component', name: 'Tile Card', file: 'specs/dsds/tile.dsds.json', code: 'src/Tile.vue' }, { kind: 'entry', name: 'Forms', file: 'specs/dsds/forms.dsds.json' }] };
  const files = new Map([
    ['specs/tile-card.md', '# Tile Card\n\n## Purpose\n\nA tile.\n\n## API\n\n- size\n'],
    ['specs/dsds/tile.dsds.json', JSON.stringify({ kind: 'component', name: 'Tile Card' })],
    ['specs/dsds/forms.dsds.json', JSON.stringify({ kind: 'entry', name: 'Forms', sections: [] }, null, 2) + '\n'],
  ]);
  const md = decisionPlan(snap, 'tile card', 'Tile has no Large size.', files, { codes: ['src/Tile.vue'] });
  assert.equal(md.file, 'specs/tile-card.md', 'the Markdown spec a person edits');
  assert.match(md.files.get(md.file), /## Purpose\n\nA tile\.\n\n## Decisions\n\n- Tile has no Large size\.\n\n## API/, 'after what it documents, before the reference sections');
  const json = decisionPlan(snap, 'Forms', 'Errors show after submit.', files);
  assert.equal(json.file, 'specs/dsds/forms.dsds.json');
  assert.deepEqual(JSON.parse(json.files.get(json.file)).sections, [{ kind: 'section', for: 'all', title: 'Decisions', freeform: [{ title: 'Decisions', body: '- Errors show after submit.' }] }]);
  assert.match(decisionPlan(snap, 'Nowhere', 'x', files).error, /no page in the intent layer is about "Nowhere"/);
});

test('llms.txt says what was decided against, before the catalog', () => {
  const txt = buildLlms([], { color: {} }, 0, null, { decidedAgainst: ['- Tile Card: a Large size, because no screen needs it.'] });
  assert.match(txt, /## Decided against\n\nThe team looked at these and turned them down\. Do not propose them again:\n- Tile Card: a Large size, because no screen needs it\./);
  assert.doesNotMatch(buildLlms([], { color: {} }, 0, null, {}), /Decided against/);
});

test('a decision asked for in words goes to --decision with what was ruled out and why, never to keep', async () => {
  const { route } = await import('../lib/route.mjs');
  const r = route('we decided the chip has no large size, we ruled out a large chip because it breaks the row', { hasConfig: true, components: ['chip'] });
  assert.deepEqual(r.run, ['rms-design-system-engine --decision chip "<what was decided>" --ruled-out "a large chip" --why "it breaks the row"']);
  assert.match(route('keep the chip height on purpose because the product needs a larger tap target', { hasConfig: true, components: ['chip'] }).run[0], / --keep /);
});

test('History: one table of the code\'s changes, Figma\'s, the intent layer\'s and the decisions, each row tagged, a chip each type', async () => {
  const tpl = templateText();
  assert.match(tpl, /var kinds = Object\.keys\(LOG_SOURCE\)\.map\(/, 'a chip each source, from that one list');
  assert.match(tpl, /add\(d\.at, 'decisions', type,/, 'a decision, tagged as one');
  assert.match(tpl, /'<tr data-chip="' \+ x\.chip \+ '"'/, 'every row says its type for the chips');
  assert.match(tpl, /var LOG_SOURCE = \{ code: 'Code', figma: 'Figma', intent: 'Intent layer', contracts: 'Contracts', docs: 'Documentation', decisions: 'Decisions', requests: 'Requests', audit: 'Audit', products: 'Products', themes: 'Themes' \};/, 'every source and its name, said once');
  assert.doesNotMatch(tpl, /box\.innerHTML = order\.map/, 'one table, never a card per release');
});

test('a decision shows where it applies: a mark beside the prop, the token and the rule it names, opening its card', () => {
  const tpl = templateText();
  // One set of marks for every place, each opening the decision's card on the Decisions page.
  assert.match(tpl, /var DEC_MARK = \{/);
  assert.match(tpl, /forProp: function \(comp, p\)/);
  assert.match(tpl, /forToken: function \(t\)/);
  assert.match(tpl, /forRule: function \(r\)/);
  assert.match(tpl, /data-dec-open="' \+ esc\(decKey\(d\)\)/);
  assert.match(tpl, /if \(DEC_PAGE\) DEC_PAGE\.open\(m\.getAttribute\('data-dec-open'\)\)/);
  // Beside a prop in the Playground, in the decision's own words; on a rule's row, a question of its own.
  assert.match(tpl, /DEC_MARK\.html\(DEC_MARK\.forProp\(c\.name, p\)\)/);
  assert.match(tpl, /DEC_MARK\.html\(DEC_MARK\.forRule\(r\), 'Why this rule\?'\)/);
  // A token's decisions: in its details panel, never a mark on its row of the list (the owner's, 14 December 2026).
  assert.match(tpl, /panelCard\('Decisions', DEC_MARK\.panel\(DEC_MARK\.forToken\(r\.t\)\)\)/);
  // Only a decision about the token itself: an answer on a rule (ofRule) and a name inside quoted words never count.
  // Nor beside a prop: an answer on a rule is about its page's component, and only quotes the props the rule names.
  assert.match(tpl, /forProp: function \(comp, p\) \{ return DEC_ALL\.filter\(function \(d\) \{ return decHolds\(d\) && !d\.ofRule && /);
  assert.match(tpl, /forToken: function \(t\)[^\n]*d\.ofRule\) return false[^\n]*replace\(\/“\[\^”\]\*\(”\|\$\)\/g, ' '\)/);
  // An answer on a rule: its title whole in the table (never cut at its colon, where every row would read the same),
  // and its card says what was decided, the rule and what was proposed, each on a line of its own.
  assert.match(tpl, /if \(String\(t\)\.length <= 56 \|\| \(d\.ofRule && d\.rule\)\) return t;/);
  // What was decided, then what it affects, then the rule: the decision and what it touches read together.
  assert.match(tpl, /logLead\(esc\(onRule \? d\.decided \|\| decKind\(d\) : full\), onRule \? nothing : '', d\.why, d\.by \? \[d\.by\] : \[\], d\.at \? dayShort\(d\.at\) : ''\)/, 'what, why, who and when, on one card at the top');
  assert.match(tpl, /\+ \(onRule \? panelCard\('Affects', affectsHTML\(d\)\) \+ panelCard\(\(d\.also \|\| \[\]\)\.length \? 'The rules' : 'The rule', line\(d\.rule\) \+ ruleOnHTML\(d\) \+ alsoHTML\)/);
  // Affects names the components a check uses, each linked where the system has a page for it, on one text baseline.
  assert.match(tpl, /var affectsOf = function \(d\) \{ var p = d\.part; return p \? \(p\.type === 'component' \? \[p\.name, p\.component\] : \[p\.component\]\) : \[aboutOf\(d\)\]; \};/);
  assert.match(tpl, /if \(at\.page && at\.file\) return docLink\(n, at\.file\);/);
  // In the table, each name a link pill where the system has a page for it, else plain words, on one text baseline.
  assert.match(tpl, /var affectsCellHTML = function \(d\) \{ return '<span class="cc-dec-names">' \+ affectsOf\(d\)\.map\(function \(n\) \{ return nameHTML\(n, d\); \}\)\.join\(''\) \+ '<\/span>'; \};/);
  assert.match(readFileSync(new URL('../templates/control-center/css/09-component-playground.css', import.meta.url), 'utf8'), /\.cc-dec-names \{ display: inline-flex; flex-wrap: wrap; align-items: baseline;/);
  // The Outcome column only where rows differ.
  assert.match(tpl, /showKind = list\.some\(function \(d\) \{ return decKind\(d\) !== decKind\(list\[0\]\); \}\);/);
  assert.doesNotMatch(tpl, /panelCard\('Decided'/);
  // What each outcome means is said once, in the page's About.
  assert.match(tpl, /Outcome says what came of each: We do this, We don\\'t do this \(never proposed again\)/);
  assert.match(tpl, /var DEC_KIND = \{ choice: 'We do this', ruledOut: 'We don\\'t do this', exception: 'Exception', confirmed: 'Confirmed' \}/);
  // Its outcome in plain words, in the table, the card and the Outcome list alike, the column wide enough for one line.
  assert.match(tpl, /<th>Decision<\/th><th>Area<\/th><th>Affects<\/th>' \+ \(showKind \? '<th>Outcome<\/th>' : ''\)/);
  // the date is the last column, after who decided (the owner's, 15 December 2026)
  assert.match(tpl, /<th>Decided by<\/th><th>Date<\/th><th class="cc-row-go">/);
  assert.match(tpl, /'<col class="cc-dec-about"><col class="cc-dec-col"><col><\/colgroup>/);
  // Area: a column, and a filter shown even while every row says the same (the owner's, 15 December 2026)
  assert.match(tpl, /\+ '<td>' \+ esc\(d\.area \|\| 'Team records'\) \+ '<\/td>'/);
  assert.match(tpl, /\{ key: 'area', label: 'Area', multi: true, order: DEC_AREAS, always: true \}/);
  assert.match(tpl, /c\.words\.length > 1 \|\| \(c\.always && c\.words\.length\)/);
  assert.match(tpl, /\{ sel: '\.cc-dec-table', title: \['Decision'\], key: \['Date'\], order: \['Affects', 'Outcome', 'Decided by', 'Area'\] \}/);
  // on a smaller screen the title keeps room to be read, and the other columns give way, Area first
  assert.match(readFileSync(new URL('../templates/control-center/css/09-component-playground.css', import.meta.url), 'utf8'), /table\.cc-dec-table\.cc-fit:not\(\.cc-fit-tight\) \.cc-fit-title \{ min-width: min\(16rem, 45vw\); \}/);
  assert.match(tpl, /--cc-dec-area-w: 9rem; --cc-dec-affects-w: 16rem; --cc-dec-kind-w: 10\.5rem;/);   // the least each is
  assert.match(tpl, /\.cc-dec-table td:nth-child\(2\), \.cc-dec-table td:nth-child\(3\), \.cc-dec-table td:nth-child\(4\) \{ white-space: nowrap; \}/);
  // and each widens to its longest words, so a long name never runs under the next column
  assert.match(tpl, /<col class="cc-dec-what">' \+ fitCol\('cc-dec-area', list\.map\(function \(d\) \{ return d\.area \|\| 'Team records'; \}\)\) \+ fitCol\('cc-dec-affects'/);
  assert.match(tpl, /fitCol\('cc-dec-affects', list\.map\(affectsWords\)\) \+ \(showKind \? fitCol\('cc-dec-kind', list\.map\(decKind\)\) : ''\)/);
  assert.match(tpl, /calc\(' \+ n \+ 'ch \+ var\(--cc-space-m\) \* 2\)/);
  assert.match(tpl, /guard: \{ choice: 'Checked on every change', ruledOut: 'Not checked automatically' \}/);
  assert.match(tpl, /data-f-kind="' \+ esc\(decKind\(d\)\)/);
  assert.match(tpl, /\+ panelCard\('Status', '<p class="cc-il-line">' \+ decStateHTML\(d\.key\)/, 'its card says whether it still holds');
  // What was ruled out, cut short, still counts as the decision said: the card never says it twice.
  assert.match(tpl, /indexOf\(String\(withoutComp\(x, d\)\)\.replace\(\/\\u2026\$\/, ''\)\) >= 0/);
  // The mark reaches the page: the page's data keeps it.
  assert.match(readFileSync(new URL('../lib/control-center-gen.mjs', import.meta.url), 'utf8'), /d\.ofRule \? \{ ofRule: true, \.\.\.\(d\.rule \? \{ rule: d\.rule, proposed: d\.proposed, ruleKind: d\.ruleKind, decided: d\.decided, outcome: d\.outcome, \.\.\.\(d\.part \? \{ part: d\.part \} : \{\}\), \.\.\.\(d\.namesNothing \? \{ namesNothing: d\.namesNothing \} : \{\}\), \.\.\.\(d\.also \? \{ also: d\.also \} : \{\}\) \}/);
  // There its words are plain, and one small button opens its card: never the whole text as a link.
  assert.match(tpl, /panel: function \(list\)[^\n]*<p class="cc-dec-said-line">' \+ esc\(titleOf\(d\)\) \+ '<\/p>'[^\n]*class="cc-btn cc-btn--s" data-dec-open=/);
  assert.doesNotMatch(tpl, /Why this value\?/);
  // A replaced decision marks nothing.
  assert.match(tpl, /var decHolds = function \(d\) \{ return d\.status !== 'replaced'; \};/);
});

test('the Decisions page finds a name in its Affects list: a search in the list itself, the shared filter bar\'s', () => {
  const tpl = templateText();
  assert.match(tpl, /\{ key: 'affects', label: 'Affects', multi: true, order: \['The system'\], find: true \}/);
  // Who decided is a filter too, with its own search, and shown only when more than one person decided.
  assert.match(tpl, /\{ key: 'by', label: 'Decided by', multi: true, find: true \}/);
  assert.match(tpl, /data-f-by="' \+ esc\(d\.by \|\| 'Not known'\)/);
  // The field is the combobox and the values its listbox, so the list holds options only.
  assert.match(tpl, /' \+ ddFind\(id, c\.label\) \+ '<span class="cc-dd-found" id="' \+ id \+ '-list" role="listbox"/);
  assert.match(tpl, /function ddFind\(id, name\) \{ return searchField\(\{[^\n]*role="combobox" aria-expanded="true" aria-controls="' \+ esc\(id\) \+ '-list"[^\n]*data-dd-find/);
  // Its X is the one every search field has, shown once something is typed.
  assert.match(tpl, /class="cc-btn cc-search-clear" aria-label="Clear the search"' \+ \(o\.clear \? ' ' \+ o\.clear : ''\) \+ ' hidden>' \+ CLEAR_MARK/);
  assert.match(tpl, /if \(clr\) clr\.hidden = !w;/);
  // On a phone the list the page placed under its chip stays there while it is open, whatever is typed in it.
  assert.match(tpl, /scrolls = function \(r\) \{ return r && \/auto\|scroll\/\.test\(getComputedStyle\(r\)\.overflowX\); \}[\s\S]{0,600}?if \(open && scrolls\(row\)\) \{/, 'a list open in a row that scrolls is placed over the page, whether or not the row overflows');
  // The keys move through what the search leaves. All is no result: it goes while something is typed.
  assert.match(tpl, /if \(w && \(k === 0 \|\| !findsIn\(o\.firstElementChild\.textContent, w\)\)\) o\.setAttribute\('data-find-out', ''\)/);
  assert.match(tpl, /var move = function \(from, step\) \{ var i = from \+ step; while \(opts\[i\] && !shown\(opts\[i\]\)\) i \+= step;/);
});

test('the Decisions page holds only what a person comes for: the team’s decisions and the rules now checked', () => {
  const tpl = readFileSync(new URL('../templates/control-center/js/07-second-in-the-list.js', import.meta.url), 'utf8');
  // A rule the team chose not to check is left off the page and off a component's Decisions area.
  assert.match(tpl, /var listed = rows\.filter\(function \(d\) \{ return !quiet\(d\); \}\);/);
  assert.match(tpl, /return \(decComp\(d\) === name \|\| affectsOf\(d\)\.indexOf\(name\) >= 0\) && !\(d\.ofRule && d\.reads === 'ruledOut'\);/);
  // One empty state, the page's own: nothing listed (nothing decided, or only checks the team chose not to hold). A page
  // listing any decision carries no other note: an answer on a rule check is the team's decision too.
  assert.match(tpl, /if \(!DEC_ALL\.some\(function \(d\) \{ return !\(d\.ofRule && d\.reads === 'ruledOut'\); \}\)\) \{/);
  assert.doesNotMatch(tpl, /No decision of the team is recorded yet/);
  // The rule's own answer is said on its Documentation page, with who and when.
  assert.match(tpl, /' Not checked automatically: the team chose to keep it as written guidance' \+ \(who \? ' \(' \+ who \+ '\)' : ''\) \+ '\.'/);
  assert.doesNotMatch(tpl, /data-dec-sum|data-dec-group|label: 'Not checked'/);
});

test('a rule offered as a check is asked in plain words, never with the file a yes is written into', () => {
  const tpl = readFileSync(new URL('../templates/control-center/js/07-second-in-the-list.js', import.meta.url), 'utf8');
  assert.match(tpl, /\['If yes, on every change the engine checks that ' \+ x\.inWords \+ '\.', 'If no, it stays written guidance and is not asked again\.'\]/);
  assert.match(tpl, /filter\(function \(w\) \{ return !\/\^\(The edit check can hold it\|A yes writes it into\)\/\.test\(w\); \}\)/);
});
