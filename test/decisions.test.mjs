// decisions.mjs - one log of what the team decided, gathered from where each decision was made. Nothing here is
// written by the engine, so every test is about reading and about what an agent is told before it proposes again.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decisionsFrom, decisionView, ruledOutLines, decisionsMarkdown, writtenDecisions, gatherDecisions, KINDS, pageOf, pageSaid, layerPagesOf, namePlaces, saysOtherAnswer, AREAS } from '../lib/decisions.mjs';
import { makeFixture } from './helpers.mjs';
import { writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const sources = () => ({
  kept: [{ key: 'k1', check: 'Structure', what: 'chip height: Figma 36px, code 32px', component: 'chip', reason: 'the product needs the denser row', by: 'QA', at: '2026-10-02T09:00:00Z', truth: 'code' }],
  answered: { 'chip:purpose': { answer: 'no', proposal: 'A chip stands in for a tag', by: 'QA', at: '2026-10-05T09:00:00Z' }, 'field:purpose': { answer: 'yes', proposal: 'A field takes one value', at: '2026-10-06T09:00:00Z' } },
  gaps: [{ need: 'a split button', searched: 'button, menu', why: 'neither opens a list from the main action', at: '2026-10-07T09:00:00Z' }],
  debt: [{ component: 'field', label: 'focus ring differs', reason: 'fixed with the next theme', at: '2026-10-01T09:00:00Z' }],
  checked: [{ name: 'badge', what: 'badge checked against its design', by: 'QA', at: '2026-09-30T09:00:00Z' }],
});

test('every decision in one shape, whatever file it came from, the newest first', () => {
  const all = decisionsFrom(sources());
  assert.equal(all.length, 6);
  assert.deepEqual(all.map((d) => d.kind), ['gap', 'answered', 'answered', 'kept', 'debt', 'checked']);
  assert.equal(all[0].at.startsWith('2026-10-07'), true, 'the newest first');
  // A difference kept on purpose rules out the side the team did not take.
  const kept = all.find((d) => d.kind === 'kept');
  assert.deepEqual(kept.ruledOut, ["Figma's value"]);
  assert.equal(kept.component, 'chip');
  assert.equal(kept.why, 'the product needs the denser row');
  // A proposal answered no is the sharpest: an option somebody looked at and did not want.
  const no = all.find((d) => d.kind === 'answered' && /^No/.test(d.what));
  assert.deepEqual(no.ruledOut, ['A chip stands in for a tag']);
  assert.equal(no.component, 'chip');
  // A yes rules nothing out: it is a decision, not a rejection.
  assert.deepEqual(all.find((d) => /^Yes/.test(d.what)).ruledOut, []);
  // A need nothing fitted: what was looked at is what was ruled out.
  assert.deepEqual(all.find((d) => d.kind === 'gap').ruledOut, ['button', 'menu']);
  assert.equal(decisionsFrom({}).length, 0);
});

test('ruledOutLines: what an agent is told before it proposes the same thing again', () => {
  const view = decisionView(decisionsFrom(sources()));
  const lines = ruledOutLines(view, 'chip');
  assert.equal(lines.length, 2, JSON.stringify(lines));
  assert.match(lines.join('\n'), /decided against: A chip stands in for a tag \(answered, QA, 2026-10-05\)/);
  assert.match(lines.join('\n'), /decided against: Figma's value - the product needs the denser row \(kept on purpose, QA, 2026-10-02\)/);
  // A general decision that names the component reaches it too: a gap rules out what was looked at, everywhere.
  assert.match(ruledOutLines(view, 'menu').join('\n'), /decided against: button, menu/);
  // Accepted debt and a check by hand are decisions, but they rule nothing out: an agent is not told them here.
  assert.deepEqual(ruledOutLines(view, 'field'), []);
  assert.deepEqual(ruledOutLines(view, 'badge'), []);
  assert.deepEqual(ruledOutLines(decisionView([]), 'chip'), []);
  assert.equal(ruledOutLines(view, 'chip', { most: 1 }).length, 1);
});

test('a DECISIONS.md the team wrote is read as one more source, never rewritten', () => {
  const written = writtenDecisions('# Decisions\n\n## chip: one size only\n\nWhy: two sizes made every list look different.\nRuled out: a small chip, a dense chip\n\n## No modal inside a modal\n\nIt traps the keyboard focus twice.\n');
  assert.equal(written.length, 2);
  assert.equal(written[0].component, 'chip');
  assert.deepEqual(written[0].ruledOut, ['a small chip', 'a dense chip']);
  assert.equal(written[0].why, 'two sizes made every list look different.');
  assert.equal(written[1].component, null, 'a heading that names no component is about the system');
  assert.equal(written[1].why, 'It traps the keyboard focus twice.');
  assert.equal(KINDS.written.rules, true);
});

test('the log a person reads: one section per component, then the system as a whole', () => {
  const md = decisionsMarkdown(decisionView(decisionsFrom(sources())));
  assert.match(md, /^# Decisions/);
  assert.match(md, /6 decisions, 3 of them ruling an option out\./);
  assert.match(md, /## chip\n/);
  assert.match(md, /ruled out: button, menu/);
  assert.match(md, /## The system as a whole/);
  assert.match(md, /Why: the product needs the denser row/);
  assert.match(decisionsMarkdown(decisionView([])), /Nothing decided yet\./);
});

test('gathered from where each decision is kept, and a project with none says so', () => {
  const dir = makeFixture('decisions');
  assert.equal(gatherDecisions(dir).total, 0);
  // As kept.mjs writes it: the list under `decisions` (a bare list here once hid that the log never read the real file).
  writeFileSync(join(dir, 'design-system-engine-kept.json'), JSON.stringify({ version: 1, decisions: sources().kept }));
  writeFileSync(join(dir, 'design-system-engine-intent-decisions.json'), JSON.stringify(sources().answered));
  writeFileSync(join(dir, 'DECISIONS.md'), '## chip: one size only\n\nRuled out: a small chip\n');
  const view = gatherDecisions(dir);
  assert.equal(view.total, 4);
  assert.deepEqual(Object.keys(view.byComponent).sort(), ['chip', 'field']);
  assert.equal(view.byComponent.chip.length, 3);
  assert.match(ruledOutLines(view, 'chip').join('\n'), /a small chip/);
});

test('the intent layer\'s own answers: an Add is its component\'s, and a page reviewed again is never an option ruled out', () => {
  const all = decisionsFrom({ answered: {
    'add:tileTwo': { answer: 'no', proposal: 'Its page is Tile One: no page of its own.', by: 'QA', at: '2026-03-01' },
    'review:Tile One': { answer: 'yes', proposal: 'Does Tile One\'s page still hold for tileOne as it is now?', by: 'QA', at: '2026-03-02' },
    'move:Picker': { answer: 'yes', proposal: 'Keep its page.', at: '2026-03-03' },
  } });
  const by = (k) => all.find((d) => d.at === k);
  assert.equal(by('2026-03-01').component, 'tileTwo');
  assert.equal(by('2026-03-03').component, null, 'a page\'s name, not a component\'s');
  assert.deepEqual([by('2026-03-02').what, by('2026-03-02').ruledOut], ['Tile One\'s page confirmed: it still holds after its component changed', []]);
});

test('an answer whose component changed since is to review again: it still stands, with the note for agents and people; one withdrawn rules nothing out', () => {
  const answered = {
    'add:cardTile': { answer: 'no', proposal: 'Write its page.', by: 'QA', at: '2026-03-01' },
    'add:tileTwo': { answer: 'no', proposal: 'Its page is Tile One.', by: 'QA', at: '2026-03-01' },
    'recheck:add:tileTwo': { answer: 'no', proposal: 'Does it still hold?', by: 'QA lead', at: '2026-03-06' },
    'recheck:add:cardTile': { answer: 'yes', proposal: 'Does it still hold?', by: 'QA lead', at: '2026-02-20' },
  };
  const note = 'To review again: cardTile changed on 5 Mar 2026: new props `glow`, after this decision was recorded. Where it disagrees with the component\'s contract, follow the contract.';
  const all = decisionsFrom({ answered, stale: { 'add:cardTile': { note } } });
  const card = all.find((d) => d.what === 'No: Write its page.');
  assert.deepEqual([card.component, card.review, card.ruledOut], ['cardTile', note, ['Write its page.']]);
  const two = all.find((d) => /^No: Its page is Tile One\./.test(d.what));
  assert.deepEqual([two.what, two.ruledOut], ['No: Its page is Tile One. (withdrawn since)', []]);
  assert.ok(all.some((d) => d.what === 'Withdrawn once its component changed: Its page is Tile One.' && d.component === 'tileTwo' && d.by === 'QA lead'));
  assert.ok(all.some((d) => d.what === 'Confirmed after its component changed: Write its page.'));
  const view = decisionView(all);
  assert.match(ruledOutLines(view, 'cardTile')[0], /^decided against: Write its page\. \(answered, QA, 2026-03-01\) To review again: cardTile changed on 5 Mar 2026/);
  assert.deepEqual(ruledOutLines(view, 'tileTwo'), [], 'withdrawn: nothing ruled out');
  assert.match(decisionsMarkdown(view), /\*\*No: Write its page\.\*\* — ruled out: Write its page\.  \n  To review again: cardTile changed/);
});

test('an answer about a page of the intent layer names the page, in its words and as what it affects', async () => {
  const { decisionsFrom, pageOf } = await import('../lib/decisions.mjs');
  assert.equal(pageOf('move:tileFooter'), 'tileFooter');
  assert.equal(pageOf('fix:cardTile:primaryAction'), 'cardTile');
  assert.equal(pageOf('review:Saving'), 'Saving');
  assert.equal(pageOf('recheck:move:tileFooter'), 'tileFooter');
  assert.equal(pageOf('add:chip'), null);
  const [d] = decisionsFrom({ answered: { 'move:tileFooter': { answer: 'yes', proposal: 'Keep its page: it documents an internal part, and the layer writes the page from its own code file.', at: '2026-10-25T10:00:00Z', by: 'QA' } } });
  assert.equal(d.page, 'tileFooter');
  assert.equal(d.component, null);
  assert.equal(d.what, "Yes: Keep tileFooter's page: it documents an internal part, and the layer writes the page from its own code file.");
  const [r] = decisionsFrom({ answered: { 'review:Saving': { answer: 'yes', at: '2026-10-25T10:00:00Z' } } });
  assert.equal(r.page, 'Saving');
});

test('each decision is one of four kinds a person reads, with one plain title, and a replaced one names what replaced it', () => {
  const all = decisionsFrom({
    kept: [{ component: 'chip', check: 'radius', what: 'corner radius', truth: 'code', reason: 'rounder on small screens', at: '2026-11-20' }],
    answered: { 'chip:size-large': { proposal: 'Add a Large size to chip', answer: 'no', why: 'no screen needs it', at: '2026-11-18' }, 'card:elevation': { proposal: 'Card uses one elevation token', answer: 'yes', at: '2026-11-10' } },
    requests: { 'component|Rating stars': { decision: 'out', why: 'not our products', at: '2026-11-12' }, 'option|Loader on dark': { decision: 'for-now', lookAgain: '2027-01-15', at: '2026-11-22' } },
    checked: [{ name: 'tag', at: '2026-11-25' }],
    records: [{ what: 'tooltip: opens after 300 ms', at: '2026-10-02', from: 'docs/decisions/0001.md', status: 'superseded', overruledBy: ['tooltip: opens after 500 ms'] }, { what: 'tooltip: opens after 500 ms', at: '2026-11-05', from: 'docs/decisions/0002.md', status: 'accepted', ruledOut: ['opening on click'] }],
  });
  const by = (re) => all.find((d) => re.test(d.what));
  assert.deepEqual([by(/radius/), by(/Large size/), by(/elevation/), by(/Rating/), by(/Loader/), by(/tag checked/)].map((d) => [d.reads, d.title]), [
    ['exception', "Keeps the code's corner radius"],
    ['ruledOut', "Don't add a Large size to chip"],
    ['choice', 'Card uses one elevation token'],
    ['ruledOut', 'Rating stars stays out of the system'],
    ['exception', 'Loader on dark is accepted for now'],
    ['confirmed', 'Matches its design, checked by hand'],
  ]);
  assert.equal(by(/Loader/).until, '2027-01-15', 'an exception for now says when to look again');
  const old = by(/300 ms/), now = by(/500 ms/);
  assert.equal(old.status, 'replaced');
  assert.equal(old.replacedBy, now.key, 'the record that overruled it');
  assert.equal(now.status, 'holds');
  assert.equal(new Set(all.map((d) => d.key)).size, all.length, 'every decision has a key of its own');
});

test('an answer about the documentation itself is not listed as a decision, and still reaches History and agents', () => {
  const all = decisionsFrom({ answered: {
    'add:tile': { proposal: 'Write its page.', answer: 'yes', at: '2026-11-20' },
    'move:Tile Row': { proposal: 'Keep its page: it documents an internal part.', answer: 'yes', at: '2026-11-20' },
    'chip:size-large': { proposal: 'Add a Large size to chip', answer: 'no', at: '2026-11-18' },
  } });
  assert.deepEqual(all.filter((d) => d.reads).map((d) => d.title), ["Don't add a Large size to chip"], 'only the decision about the system');
  assert.equal(all.length, 3, 'the others are kept, for History and for agents');
});

test('an answer on a rule of the intent layer says so (ofRule): it quotes the rule, and is about nothing the rule names', () => {
  const list = decisionsFrom({ answered: {
    'guard:Chip:abc': { answer: 'no', proposal: 'Hold the rule “Buttons use `--space-gap-m`” as a check: Component never contains chip', by: 'ana', at: '2026-12-07T10:00:00.000Z' },
    'rewrite:Colors:def': { answer: 'yes', proposal: 'Say the rule “Use the brand colour” as “Use `--brand-color`”', by: 'ana', at: '2026-12-07T10:00:00.000Z' },
    'add:chip': { answer: 'no', proposal: 'Add a Large size', by: 'ana', at: '2026-12-07T10:00:00.000Z' },
  } });
  const by = (re) => list.find((d) => re.test(d.what));
  assert.equal(by(/Hold the rule/).ofRule, true);
  assert.equal(by(/Say the rule/).ofRule, true);
  assert.equal(by(/Large size/).ofRule, undefined);
});

test('an answer on a rule says what holds, subject first, the part it affects, and what a yes flags', () => {
  const at = '2026-12-07T10:00:00.000Z';
  const list = decisionsFrom({ answered: {
    'guard:Chip:a1': { answer: 'no', proposal: 'Hold the rule “Use an inline error, not a toast. It keeps the message beside the field” as a check: toast never takes status="negative".', at },
    'guard:Field:a2': { answer: 'no', proposal: 'Hold the rule “Use an inline error, not a toast. It keeps the message beside the field” as a check: toast never takes status="negative".', at },
    'guard:Field:a3': { answer: 'yes', proposal: 'Hold the rule “One field a row” as a check: At most 1 field in a row.', at },
    'guard:Field:a5': { answer: 'no', proposal: 'Hold the rule “Token descriptions: `--field-gap`: the space between a label and its field; never set by hand” as a check: --field-gap is never written on field.', at },
    'guard:Field:a6': { answer: 'yes', proposal: 'Hold the rule “Do and don\'t: Don\'t: Open it without a label” as a check: field always has `label`.', at },
    'guard:Field:a8': { answer: 'no', proposal: 'Hold the rule “Keep one label. It sits above” as a check: Labels stay short and plain.', at },
    'guard:Field:a9': { answer: 'no', proposal: 'Hold the rule “Keep one label. It never wraps” as a check: Labels stay short and plain.', at },
    'guard:Field:b1': { answer: 'no', proposal: 'Hold the rule “The colour of the time (`lastSavedAt.timestamp`), under `cardTitle` in Viewer.vue when `state="alert"`” as a check: Times read in the alert colour.', at },
    'guard:Panel:c1': { answer: 'yes', proposal: 'Hold the rule “No toolbar in a panel” as a check: panel never contains toolbar.', at },
    'rewrite:Field:a4': { answer: 'no', proposal: 'Rewrite the rule “Keep it tidy” as: A field has one label', at },
  } });
  const of = (re) => list.find((d) => re.test(d.what));
  // A known check is said as what holds, by the names the system gives its components, so the row says what it is about.
  assert.equal(of(/as a check: field always/).title, 'field always has its label set');
  assert.equal(of(/field-gap/).title, 'field never sets its gap token by hand');
  assert.equal(of(/panel never contains/).title, 'toolbar is never put inside panel');
  assert.equal(of(/One field a row/).title, 'One field a row', 'a check it cannot say keeps the rule\'s first words');
  assert.equal(of(/Keep it tidy/).title, 'Keep it tidy');
  // The exact part it affects, for the card's Affects.
  assert.deepEqual(of(/as a check: field always/).part, { component: 'field', type: 'prop', name: 'label' });
  assert.deepEqual(of(/field-gap/).part, { component: 'field', type: 'token', name: '--field-gap' });
  assert.deepEqual(of(/panel never contains/).part, { component: 'panel', type: 'component', name: 'toolbar' });
  assert.deepEqual(list.find((d) => /inline error/.test(d.what)).part, { component: 'toast', type: 'prop', name: 'status', value: 'negative' });
  // What was decided: what a yes flags in practice, or that nothing checks it.
  assert.equal(of(/as a check: field always/).decided, 'The engine checks this on every change: any code or prototype that uses field without its label is flagged.');
  assert.equal(of(/panel never contains/).decided, 'The engine checks this on every change: any code or prototype that puts toolbar inside panel is flagged.');
  assert.equal(of(/field-gap/).decided, 'Nobody checks this automatically: the rule is left to the people and agents who follow it.');
  assert.equal(of(/One field a row/).decided, 'Checked on every change from now on: At most 1 field in a row. A change that breaks it is flagged.');
  assert.equal(of(/Keep it tidy/).decided, 'The rule stays as it was written. The team turned down a clearer wording: “A field has one label”.');
  // The outcome is a field of its own, in the Outcome column's words.
  assert.equal(of(/as a check: field always/).outcome, 'Checked on every change');
  assert.equal(of(/field-gap/).outcome, 'Not checked automatically');
  assert.equal(of(/Keep it tidy/).outcome, 'Not rewritten');
  // A rule the engine cannot say as a check keeps its first words, code said as words, and two alike are told apart.
  assert.equal(of(/lastSavedAt/).title, 'The colour of the time');
  // Two rules turned into the same check and answered alike are one decision, so they need no telling apart.
  assert.equal(of(/sits above/).title, 'Keep one label');
  assert.deepEqual(of(/sits above/).also.map((x) => x.rule), ['Keep one label. It never wraps']);
  assert.equal(of(/never wraps/), undefined);
  // The same check answered the same way on two pages is one decision, with the other rule it came from.
  const twice = list.filter((d) => /inline error/.test(d.what));
  assert.equal(twice.length, 1);
  assert.equal(twice[0].title, 'toast is never given the negative status');
  assert.deepEqual([twice[0].page, ...twice[0].also.map((x) => x.page)].sort(), ['Chip', 'Field']);
  // What agents are told stays the proposal's own words.
  assert.match(of(/One field a row/).what, /^Yes: Hold the rule “One field a row/);
  for (const d of list) assert.doesNotMatch(d.title, /:|--|`/);
  for (const d of list) assert.doesNotMatch(d.title, /…/, 'a title is never cut short');
});

test('a name a check uses is found where the system\'s own data has it, and one it has nowhere is said', () => {
  const place = namePlaces({
    components: ['tileCard', 'toolbar'],
    entities: [
      { name: 'Drawer Template', kind: 'template', file: 'specs/drawer.json' },
      { name: 'Stamp Main', kind: 'component', file: 'specs/stamp-main.json', code: 'src/stamps/Main.vue' },
      { name: 'Steps General', kind: 'component', file: 'specs/steps.json', code: 'src/steps/General.vue' },
    ],
    codeFiles: { steps: 'src/steps/General.vue' },
    tokens: ['--advanced-tileShell-fill-color'],
  });
  assert.deepEqual(place('tileCard'), { component: 'tileCard' });
  assert.deepEqual(place('Drawer'), { page: 'Drawer Template', file: 'specs/drawer.json' }, 'a page by its name without its kind');
  assert.deepEqual(place('stampMain'), { page: 'Stamp Main', file: 'specs/stamp-main.json' });
  assert.deepEqual(place('steps'), { page: 'Steps General', file: 'specs/steps.json' }, 'by the code file the project names it with');
  assert.deepEqual(place('tileShell'), { tokens: true });
  assert.deepEqual(place('toolbar/Search'), { component: 'toolbar' }, 'a part, by its component');
  assert.deepEqual(place('Widget'), { none: true });
  const at = '2026-12-07T10:00:00.000Z';
  const [d] = decisionsFrom({ place, answered: { 'guard:Tile:x': { answer: 'yes', proposal: 'Hold the rule “Keep it calm” as a check: Widget never contains tileCard.', at } } });
  assert.deepEqual(d.part.places, { tileCard: { component: 'tileCard' }, Widget: { none: true } });
  assert.deepEqual(d.namesNothing, ['Widget'], 'a check naming nothing in the system can never flag anything');
});

test('an answer on a page of the layer is about the component that page documents, else what the page is', () => {
  const at = '2026-12-07T10:00:00.000Z';
  const pages = { 'Stamp Round': { component: 'stampRound', about: 'Components' }, 'Empty States': { component: null, about: 'Patterns' } };
  const list = decisionsFrom({ pages, answered: {
    'guard:Stamp Round:a1': { answer: 'no', proposal: 'Hold the rule “Token descriptions: `--advanced-stampRound-edge-press-color`: the edge while pressed” as a check: --advanced-stampRound-edge-press-color is never written on stampRound.', at },
    'rewrite:Empty States:a2': { answer: 'yes', proposal: 'Rewrite the rule “Say why it is empty” as: An empty list says why, and what to do next', at },
    'fix:Stamp Round:stampRim': { answer: 'yes', proposal: 'Keep it: it names src/stamp/Rim.vue, a part in the code.', at },
    'review:Stamp Round': { answer: 'yes', proposal: 'It still holds', at },
    'guard:Nowhere:a3': { answer: 'no', proposal: 'Hold the rule “Keep it calm” as a check: chip always has `label`.', at },
  } });
  const of = (re) => list.find((d) => re.test(d.what));
  // Never "System" for a rule written on one component's page: its Affects column and its component's Decisions area name it.
  assert.equal(of(/edge-press/).component, 'stampRound');
  assert.equal(of(/Rim\.vue/).component, 'stampRound');
  assert.equal(of(/page confirmed/).component, 'stampRound');
  // A page that documents no component says what it is.
  assert.equal(of(/empty list/).component, null);
  assert.equal(of(/empty list/).about, 'Patterns');
  // A page the layer no longer has keeps its name and no subject the engine cannot tell.
  assert.equal(of(/Keep it calm/).component, null);
  assert.equal(of(/Keep it calm/).page, 'Nowhere');
  assert.equal(of(/Keep it calm/).about, undefined);
  // What became of the rule is a field of its own, for every reader of the data: the title alone lost the no.
  assert.equal(of(/edge-press/).title, 'stampRound never sets its edge press color token by hand');
  assert.equal(of(/edge-press/).outcome, 'Not checked automatically');
  assert.equal(of(/empty list/).title, 'Say why it is empty');
  assert.equal(of(/empty list/).outcome, 'Rewritten');
  // A kept name says which one: "Keep it" said nothing of what was kept.
  assert.equal(of(/Rim\.vue/).title, 'Keep stampRim: it names src/stamp/Rim.vue, a part in the code.');
});

test('a page\'s name says a last word twice once, and a name with a colon of its own is read whole', () => {
  assert.equal(pageSaid('Select Plain Plain'), 'Select Plain');
  assert.equal(pageSaid('Field Search search'), 'Field Search');
  assert.equal(pageSaid('Tab Tab'), 'Tab Tab', 'a name of two words is the team\'s own');
  assert.equal(pageSaid('Stamp Round'), 'Stamp Round');
  assert.equal(pageOf('fix:Product Page: Garden:tabRowOld'), 'Product Page: Garden');
  assert.equal(pageOf('guard:Product Page: Garden:1a2b3c4d'), 'Product Page: Garden');
  assert.equal(pageOf('recheck:fix:Product Page: Garden:tabRowOld'), 'Product Page: Garden');
  assert.equal(pageOf('move:Product Page: Garden'), 'Product Page: Garden');
  const at = '2026-12-07T10:00:00.000Z';
  const pages = { 'Select Plain Plain': { component: 'selectPlain', about: 'Components' } };
  const list = decisionsFrom({ pages, answered: {
    'guard:Select Plain Plain:a1': { answer: 'yes', proposal: 'Hold the rule “Keep it calm” as a check: selectPlain always has `label`.', at },
    'review:Select Plain Plain': { answer: 'no', proposal: 'Edit it', at },
  } });
  assert.deepEqual(list.map((d) => d.page), ['Select Plain', 'Select Plain'], 'said once, and still matched to its component');
  assert.deepEqual(list.map((d) => d.component), ['selectPlain', 'selectPlain']);
  assert.match(list.find((d) => /edited/.test(d.what)).title, /^Select Plain's page/);
});

test('the layer\'s pages, each with the component it documents and what it is about', () => {
  const snap = { entities: [
    { name: 'Stamp Round', layer: 'components', kind: 'component' },
    { name: 'Empty States', layer: 'patterns', kind: 'pattern' },
    { name: 'stamp-edge', layer: 'foundations', kind: 'token' },
  ] };
  assert.deepEqual(layerPagesOf(snap, (e) => (e.name === 'Stamp Round' ? 'stampRound' : null)), {
    'Stamp Round': { component: 'stampRound', about: 'Components' },
    'Empty States': { component: null, about: 'Patterns' },
  });
});

test('a rule answer\'s outcome is said in the Decisions page\'s own words', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../templates/control-center/js/07-second-in-the-list.js', import.meta.url), 'utf8');
  const m = /var DEC_RULE_KIND = (\{[^\n]*\});/.exec(src);
  const page = Function(`return ${m[1]}`)();
  const { RULE_OUTCOME } = await import('../lib/decisions.mjs');
  assert.deepEqual([RULE_OUTCOME.guard.yes, RULE_OUTCOME.guard.no, RULE_OUTCOME.rewrite.yes, RULE_OUTCOME.rewrite.no], [page.guard.choice, page.guard.ruledOut, page.rewrite.choice, page.rewrite.ruledOut]);
});

test('words kept with an answer that are only the other answer are never shown, and the answer command refuses them', () => {
  assert.equal(saysOtherAnswer('Yes, as proposed', 'no'), true);
  assert.equal(saysOtherAnswer('No.', 'yes'), true);
  assert.equal(saysOtherAnswer('Yes, as proposed', 'yes'), false);
  assert.equal(saysOtherAnswer('Yes to the page; then, told it was renamed: no to both', 'no'), false, 'more than a bare yes is the person\'s own words');
  const at = '2026-12-07T10:00:00.000Z';
  const [d] = decisionsFrom({ answered: { 'guard:Tile:x': { answer: 'no', said: 'Yes, as proposed', proposal: 'Hold the rule “Keep it calm” as a check: tile always has `label`.', at } } });
  assert.equal(d.reads, 'ruledOut');
  assert.equal(d.said, null);
  const audit = readFileSync(new URL('../lib/audit.mjs', import.meta.url), 'utf8');
  assert.match(audit, /\.saysOtherAnswer\(_argValue\('--said'\), ans\)\) \{ console\.log\(/);
});

test('one check answered the same way on several pages is one decision; answered otherwise, each stays its own', () => {
  const p = (rule) => `Hold the rule “${rule}” as a check: tile never contains toolbar.`;
  const list = decisionsFrom({ answered: {
    'guard:Tile:a': { answer: 'yes', proposal: p('No toolbar in a tile'), by: 'sam', at: '2026-12-07T10:00:00.000Z' },
    'guard:Panels:b': { answer: 'yes', proposal: p('Panels keep tiles plain'), by: 'kim', at: '2026-12-09T10:00:00.000Z' },
    'guard:Grid:c': { answer: 'no', proposal: p('Grids decide their own tiles'), by: 'kim', at: '2026-12-10T10:00:00.000Z' },
  } });
  const yes = list.filter((d) => d.reads === 'choice');
  assert.equal(yes.length, 1, 'the same check and the same answer: one decision');
  assert.equal(yes[0].by, 'sam', 'the first answer leads');
  assert.equal(yes[0].rule, 'No toolbar in a tile');
  assert.deepEqual(yes[0].also, [{ rule: 'Panels keep tiles plain', page: 'Panels', by: 'kim', at: '2026-12-09T10:00:00.000Z', what: `Yes: ${p('Panels keep tiles plain')}` }]);
  assert.equal(list.filter((d) => d.reads === 'ruledOut').length, 1, 'answered no: its own decision');
  // Agents are told every rule it came from.
  assert.match(decisionsMarkdown(decisionView(list)), /Also answered on the Panels page: Yes: Hold the rule “Panels keep tiles plain”/);
});

test('each decision says the area its question came from, so every one about an area can be found', () => {
  const at = '2026-12-07T10:00:00.000Z';
  const list = decisionsFrom({
    answered: {
      'guard:Tile:a': { answer: 'yes', proposal: 'Hold the rule “Keep it calm” as a check: tile never contains toolbar.', at },
      'add:tile': { answer: 'yes', proposal: 'Write its page.', at },
      'review:Tile Card': { answer: 'yes', proposal: 'Does its page still hold?', at },
      'recheck:guard:Tile:a': { answer: 'yes', proposal: 'Does it still hold?', at },
      'tile:purpose': { answer: 'yes', proposal: 'Tiles show one thing.', at },
    },
    checked: [{ component: 'tile', sc: '1.4.3', at }, { component: 'tile', at }],
    gaps: [{ need: 'a date range', searched: 'picker', why: 'none fits', at }],
    written: [{ what: 'We ship weekly', at }],
  });
  const area = (re) => list.find((d) => re.test(`${d.title} ${d.what}`))?.area;
  assert.equal(area(/never contains toolbar/), 'Rules');
  assert.equal(area(/Write its page/), 'Documentation');
  assert.equal(area(/page still holds|page confirmed/), 'Documentation');
  assert.equal(area(/Tiles show one thing/), 'Components');
  assert.equal(area(/Meets 1\.4\.3/), 'Accessibility');
  assert.equal(area(/Matches its design/), 'Components');
  assert.equal(area(/date range/), 'Prototypes');
  assert.equal(area(/ship weekly/), 'Team records');
  for (const d of list) assert.ok(AREAS.includes(d.area), d.title);
  // The page's own list of areas is the engine's.
  const tpl = readFileSync(new URL('../templates/control-center/js/07-second-in-the-list.js', import.meta.url), 'utf8');
  assert.match(tpl, new RegExp(`var DEC_AREAS = ${JSON.stringify(AREAS).replace(/"/g, "'").replace(/[[\]]/g, '\\$&').replace(/,/g, ', ')};`));
});
