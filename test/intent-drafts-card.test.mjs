// The drafts of an intent layer page, in the Documentation panel: under the task that asks for them, in groups, each
// group with one action that copies its decision (templates/control-center.template.html), and that decision on the command line.
import { test } from 'node:test';
import { templateText } from '../lib/control-center-template.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// A day of another year is said with its year (dayShort, whenShort), so what is expected follows the day the test runs.
const YEAR = new Date().getFullYear() === 2026 ? '' : ' 2026';

const tpl = templateText();

// The review's functions, from where a source line starts to the end of ilChanges, with what they use from the page.
const loadReview = () => {
  const src = /\n    (var ilPillText = function [\s\S]*?\n    var ilChanges = function \(p, write, notes, task, open\) \{[\s\S]*?\n    \};)\n/.exec(tpl)[1];
  const esc = (x) => String(x).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'), decideMark = (k) => `<mark-${k}>`;
  const sysButton = (tag, label, attrs) => `<button${attrs}>${label}</button>`;
  // The page's one copy button (copyAction, 00-start.js) and the line under it, as plain markup.
  const copyAction = (label, text) => `<button data-copy="${esc(text)}">${label}</button>`, SAID = '<span class="cc-decide-said"></span>';
  const capital = (x) => String(x).charAt(0).toUpperCase() + String(x).slice(1);
  const ilOn = new Function(`return (${/var ilOn = (function \(p\) \{[\s\S]*?\n  \});/.exec(tpl)[1]})`)();
  // The moment a date is read from (atOf, 00-start.js): a bare day is that day, a time is the reader's.
  const atOf = new Function(`return (${/var atOf = (function \(iso\) \{[^\n]*\});/.exec(tpl)[1]})`)();
  const dayShort = new Function('MONTHS', 'atOf', `return (${/var dayShort = (function \(iso\) \{[^\n]*\});/.exec(tpl)[1]})`)(['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], atOf);
  const ilTaskOf = new Function('dayShort', 'atOf', `return (${/var ilTaskOf = (function \(drafts\) \{[\s\S]*?\n  \});/.exec(tpl)[1]})`)(dayShort, atOf);
  const ilAnsweredBy = (x) => (x.decider ? `<waits>${x.decider.name}</waits>` : '');
  // A sentence's names in pills, shared by the Documentation and Rules pages, from where the page says it once.
  const pillNamesIn = new Function('esc', `return (${/var pillNamesIn = (function \(t, names\) \{[\s\S]*?\n  \});/.exec(tpl)[1]})`)(esc);
  // The guide's one list of names (00-start.js), as the page defines it.
  const namePills = new Function('esc', 'PILLS_SHOWN', 'pillsMore', `return (${/function namePills(\(names(?:, go, label)?\) \{[^\n]*\})/.exec(tpl)[1].replace(/^/, 'function ')})`)(esc, 5, (n) => `<button data-pills-more>${n} more</button>`);
  const isRuleChange = new Function(`return (${/var isRuleChange = (function \(x\) \{[^\n]*\});/.exec(tpl)[1]})`)();
  return new Function('esc', 'decideMark', 'sysButton', 'copyAction', 'SAID', 'capital', 'ENGINE', 'ilOn', 'ilTaskOf', 'ilAnsweredBy', 'isRuleChange', 'pillNamesIn', 'namePills', `${src}\nreturn { ilChanges: ilChanges, ilPartsIn: ilPartsIn, ilGroupDecision: ilGroupDecision, ilDraftFrom: ilDraftFrom, ilDraftSources: ilDraftSources };`)(esc, decideMark, sysButton, copyAction, SAID, capital, ENGINE, ilOn, ilTaskOf, ilAnsweredBy, isRuleChange, pillNamesIn, namePills);
};
const loadChanges = () => loadReview().ilChanges;
const ENGINE = 'rms-design-system-engine-acme';
const unq = (s) => String(s).replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&amp;/g, '&');
// Each group as the page draws it: its key, heading, its words for each action (all), the labels of its actions (under
// its items), and items, each with its heading, its body, whether the engine has no ground for it, and the words each answer adds.
// One decision a card (the owner's, 14 December 2026): each card is its own group.
const groupsOf = (html) => String(html).split('<!--cc-wtd-->').flatMap((one) => groupsIn(one));
const groupsIn = (html) => [...html.matchAll(/<div class="cc-il-group-decide" data-il-group="(\w+)"((?: data-il-all-\w+="[^"]*")*)>(?:<div class="cc-il-group-head"><strong>([^<]+)<\/strong><\/div>)?([\s\S]*?)(?=<div class="cc-il-group-decide"|<\/div><\/div>$)/g)].map((m) => ({
  key: m[1], head: m[3] ?? null, all: Object.fromEntries([...m[2].matchAll(/data-il-all-(\w+)="([^"]*)"/g)].map((a) => [a[1], unq(a[2])])),
  actions: [...m[4].matchAll(/<button data-il-all="\w+" data-il-do="(\w+)"[^>]*>([^<]+)<\/button>/g)].map((x) => `${x[1]}:${x[2]}`),
  actionsLast: /<div class="cc-il-group-actions"[^>]*>(?:<button[^>]*>[^<]+<\/button>)+<span class="cc-decide-said"><\/span><\/div><\/div>$/.test(m[4]) || /<div class="cc-il-group-actions"[^>]*>(?:<button[^>]*>[^<]+<\/button>)+<span class="cc-decide-said"><\/span><\/div>$/.test(m[4]),
  items: [...[...m[4].matchAll(/<li class="cc-il-line cc-il-change cc-il-item(?: cc-wtd)?" data-il-item((?: data-il-(?:approve|change|drop)="[^"]*")*)>(?:<strong>([^<]+)<\/strong>)?([\s\S]*?)<\/li>/g)], ...m[4].matchAll(/<div class="cc-il-line cc-il-change cc-il-item" data-il-item((?: data-il-(?:approve|change|drop)="[^"]*")*)><strong>([^<]+)<\/strong>([\s\S]*?)<\/div>(?=<div class="cc-il-line|<div class="cc-il-quiet"|<div class="cc-il-group-actions"|<\/div>|$)/g)].sort((a, b) => a.index - b.index).map((i) => ({
    head: i[2] ? unq(i[2]) : /^<span class="wtd-head">/.test(i[3]) ? unq(/^<span class="wtd-head">([\s\S]*?)<\/span>/.exec(i[3])[1].replace(/[<>]/g, ' ').replace(/\s+/g, ' ').trim()) : ((/<strong class="cc-il-say">([^<]+):<\/strong>/.exec(i[3]) || [])[1] ? unq(/<strong class="cc-il-say">([^<]+):<\/strong>/.exec(i[3])[1]) : null), body: i[3], quiet: m[4].slice(0, i.index).includes('<div class="cc-il-quiet"'),
    steps: Object.fromEntries([...i[1].matchAll(/data-il-(\w+)="([^"]*)"/g)].map((x) => [x[1], unq(x[2])])),
  })),
}));
// The decision a group's action copies (k: approve, change or drop), as the panel makes it: the group's own words, else
// each item it shows.
const decision = (html, gi, k = 'approve') => { const g = groupsOf(html)[gi]; return loadReview().ilGroupDecision(unq(/data-il-on="([^"]*)"/.exec(html)[1]), g.all[k], g.items.filter((x) => !x.quiet).map((x) => x.steps[k])); };
const approved = (html, gi) => decision(html, gi, 'approve');

test('the drafts are in the What to do card under New text for the page, each once, with the group\'s three actions under them', () => {
  assert.match(tpl, /todo \? todo\.split\(WTD_SPLIT\)\.map\(function \(t\) \{ return card\('What to do', t\); \}\)\.join\(''\) : card\('What to do', task\)/, 'a card for each decision');
  assert.doesNotMatch(tpl, /card\('(Drafts to review|Still to write|To remove)'/, 'no second card for any change');
  const html = loadChanges()({ name: 'tileBar', file: 'specs/tile-bar.dsds.json', drafts: [
    { where: 'Limitations', text: 'Does not show loading by itself.' },
    { where: 'Limitations', text: 'Takes at most two buttons.' },
    { where: 'Do and don\'t', text: 'Do: dock it to the bottom.' },
    { where: 'Limitations', text: 'Does not show loading by itself.' },   // the same draft again
  ] });
  assert.doesNotMatch(html, /Approve all, Change or Drop all under a group/, 'how the actions work is on each action, never a line of its own');
  const g = groupsOf(html);
  assert.deepEqual(g.map((x) => x.head), [null], 'the drafts alone: the card\'s own sentence is their heading');
  assert.match(html, /^<p class="cc-il-line"><strong>Review 3 new lines for this page\. Once approved, agents use them\.<\/strong><\/p>/);
  assert.deepEqual(g[0].items.map((x) => x.head), ['Limitations', 'Limitations', 'Do and don\'t'], 'drafts for different sections each say theirs');
  assert.equal((html.match(/<\/strong> Does not show loading/g) ?? []).length, 1, 'the same draft once');
  assert.deepEqual(g[0].actions, ['approve:Approve all 3', 'change:Change', 'drop:Drop all 3'], 'three actions for the group, its count on them');
  assert.ok(g[0].actionsLast, 'below its proposals');
  // Decided as a batch, never line by line (the owner's, 14 November 2026): no line has buttons of its own.
  assert.doesNotMatch(html, /data-il-one/);
  assert.deepEqual(g[0].items[1].steps, { approve: 'Approve the draft "Takes at most two buttons."', change: 'Change the draft "Takes at most two buttons.": ask me for my words', drop: 'Drop the draft "Takes at most two buttons."' });
  assert.doesNotMatch(html, /data-il-choose|data-il-edit|<textarea/, 'no action, and nothing to edit, on an item');
  assert.equal((html.match(/data-il-do="/g) ?? []).length, 3, 'three actions, once');
  assert.doesNotMatch(html, /data-il-copy-review|data-il-preview|Copy decisions|data-copy="/, 'no Copy: the group\'s action copies');
});

test('each of the group\'s actions copies its decision on every draft the group shows, in plain words', () => {
  const html = loadChanges()({ name: 'tileBar', file: 'specs/tile-bar.dsds.json', drafts: [{ where: 'Purpose', text: 'A.' }, { where: 'Purpose', text: 'B `x`.' }, { where: 'Limitations', text: 'C.' }] });
  assert.equal(approved(html, 0), 'rms-design-system-engine-acme on Component tileBar, Approve all 3 drafts.');
  assert.equal(decision(html, 0, 'change'), 'rms-design-system-engine-acme on Component tileBar, Change the drafts: ask me which, and for my words.');
  assert.equal(decision(html, 0, 'drop'), 'rms-design-system-engine-acme on Component tileBar, Drop all 3 drafts.');
  const one = loadChanges()({ name: 'error', file: 'e.json', drafts: [{ where: 'Limitations', text: 'Use an inline error.' }] });
  // One line: its own card, asked as a question, answered Yes, No or Edit (the owner's, 14 December 2026).
  assert.deepEqual(groupsOf(one)[0].actions, ['approve:Yes', 'drop:No', 'change:Edit'], 'one draft: a question');
  assert.equal(groupsOf(one)[0].items[0].head, 'Add this line to “Limitations”?');
  assert.equal(approved(one, 0), 'rms-design-system-engine-acme on Component error, Approve the draft "Use an inline error.".');
  assert.equal(decision(one, 0, 'change'), 'rms-design-system-engine-acme on Component error, Change the draft "Use an inline error.": ask me for my words.');
  assert.ok(!/\.json|\.md|--/.test(approved(html, 0)), 'no file, no flag');
});

test('each draft shows where it comes from: the code\'s prop, a name only Figma has, the line it says again', () => {
  const page = { name: 'Draft Saver', component: 'draftSaver', code: 'src/saver/DraftSaver.vue', file: 'specs/draft-saver.dsds.json', drafts: [
    { where: 'When to use', text: 'Use `draftSaver` with `state` moving from `idle` to `busy`.', from: { props: [{ name: 'state', from: 'the code', file: 'src/saver/DraftSaver.vue', options: ['idle', 'busy', 'done'] }], line: { from: 'The intent layer · When to use', text: 'Show progress with `state`.' } } },
    { where: 'Limitations', text: 'It shows the time only when `showClock` is set.', from: { props: [{ name: 'showClock', from: 'Figma' }], figmaOnly: ['showClock'] } },
    { where: 'Limitations', text: 'It does not submit.' },
  ] }, html = loadChanges()(page);
  // The one to fix comes first, in a group of its own: the others follow in theirs.
  const all = groupsOf(html).flatMap((g) => g.items), [a, b, c] = [all[1], all[0], all[2]];
  assert.deepEqual(groupsOf(html).map((g) => g.key), ['fix', 'drafts'], 'the draft that needs a fix first, apart');
  // Where its words come from is a card of its own under What to do, never a grey note on the line (the owner's, 14 November 2026).
  assert.doesNotMatch(html, /cc-il-source/);
  assert.match(loadReview().ilDraftSources(page), /<p class="cc-il-line"><strong>When to use:<\/strong> The code: <code class="cc-name">state<\/code>, a prop of DraftSaver\.vue, takes <code class="cc-name">idle<\/code>, <code class="cc-name">busy<\/code>, <code class="cc-name">done<\/code>\. Says again: “Show progress with <code class="cc-name">state<\/code>\.” \(The intent layer · When to use\)\.<\/p>/);
  assert.match(tpl, /card\('What to do', task\)\) \+ card\('What was found', under \? '<p class="cc-il-line">' \+ esc\(under\) \+ '<\/p>' : ''\) \+ card\('Where the new lines come from', ilDraftSources\(p\)\)/);
  // A problem is a box of its own: what is wrong, then what to do about it.
  assert.match(b.body, /<div class="cc-il-fix"><strong>This names something the code doesn't have\.<\/strong> <code class="cc-name">showClock<\/code> is a property of the Figma component, not a prop of DraftSaver\.vue\.<span class="cc-il-fix-use">Change the draft to say what the code does, or name it as Figma's\.<\/span><\/div>/);
  assert.doesNotMatch(c.body, /cc-il-source/, 'a draft found nowhere says nothing more: the card calls it a draft');
});

test('a draft that names a property only Figma has is offered a rewrite, beside what carries it in the code', () => {
  const text = 'It shows the time only when `showClock` is set.', rewrite = 'It shows the time only when Figma\'s `showClock` (in the code, the `time` field of `savedAt`) is set.';
  const html = loadChanges()({ name: 'Draft Saver', component: 'draftSaver', code: 'src/saver/DraftSaver.vue', file: 'specs/draft-saver.dsds.json', drafts: [
    { where: 'Limitations', text, from: { props: [{ name: 'showClock', from: 'Figma' }], figmaOnly: ['showClock'], rewrite, carriers: { showClock: { prop: 'savedAt', field: 'time' } } } },
  ] });
  const [b] = groupsOf(html)[0].items;
  assert.match(b.body, /not a prop of DraftSaver\.vue\. The code carries it in the <code class="cc-name">time<\/code> field of <code class="cc-name">savedAt<\/code>\./);
  assert.match(b.body, /<span class="cc-il-fix-use">Use instead: “It shows the time only when Figma's <code class="cc-name">showClock<\/code> \(in the code, the <code class="cc-name">time<\/code> field of <code class="cc-name">savedAt<\/code>\) is set\.”<\/span>/, 'the rewrite, word for word');
  // The fix has no button of its own: the group's first action takes it, said as what it does, never as Approve.
  assert.doesNotMatch(b.body, /<button|cc-il-fix-act/, 'no button on the line');
  assert.deepEqual(groupsOf(html)[0].actions, ['approve:Use the suggested wording', 'change:Change', 'drop:Drop']);
  assert.equal(approved(html, 0), `rms-design-system-engine-acme on Component draftSaver, Change the draft "${text}" to "${rewrite}".`);
  const none = loadChanges()({ name: 'Draft Saver', component: 'draftSaver', file: 'd.json', drafts: [{ where: 'Limitations', text: 'Give `savedAt`.', from: { props: [], line: null } }] });
  assert.doesNotMatch(none, /Use instead|cc-il-fix/, 'nothing to mend: no box');
});

test('the changes to rules are a group of their own, apart from the drafts; one with only the engine behind it says so and is left out of Approve all', () => {
  const rule = (proposal, more = {}) => ({ kind: 'guard', key: `guard:Tile:${proposal.length}`, rule: 'Only one Tile per screen.', proposal, candidates: [{ answer: 'yes', evidence: [{ from: "The team's pages", says: 'The page marks the rule must.' }] }], decider: { name: 'Tiles team' }, ...more });
  const html = loadChanges()({ name: 'Tile', file: 't.json', drafts: [{ where: 'Purpose', text: 'Groups content.' }] }, [], [], '', [
    rule('Hold the rule “Only one Tile per screen” as a check: At most 1 Tile on one screen.'),
    { kind: 'rewrite', key: 'rewrite:Tile:1', rule: 'Use it sparingly.', rewrite: 'Use at most one Tile per screen.', proposal: 'Rewrite the rule “Use it sparingly” as: Use at most one Tile per screen.', quiet: true, recommends: 'no', candidates: [{ answer: 'yes', evidence: [] }] },
  ]);
  const g = groupsOf(html);
  assert.deepEqual(g.map((x) => x.head), ['New text for the page (1)', 'Changes to rules (2)'], 'two groups, each with its own heading and count');
  const [hold, quiet] = g[1].items;
  // Asked as a question, the rule itself what it would check (the owner's, 14 December 2026).
  assert.equal(hold.head, 'Check this rule on every change?');
  assert.match(hold.body, /<span class="wtd-label">The rule<\/span><span class="wtd-text">Only one Tile per screen\.<\/span><\/span><waits>Tiles team<\/waits>/);
  assert.deepEqual([hold.quiet, quiet.head, quiet.quiet], [false, 'Also rewrite this rule (optional)', true]);
  // An option is said by its own head ("(optional)") and its own button: no note over it, since nothing changes without a yes anywhere.
  assert.match(html, /<div class="cc-il-quiet"><ul class="cc-il-points">/, 'nothing folded away');
  assert.doesNotMatch(html, /cc-il-quiet-head/);
  assert.doesNotMatch(html, /<details|<summary/, 'no expander in the panel');
  assert.doesNotMatch(quiet.body, /Only the engine's own reading/, 'its reason is the note above it, never said again on it');
  assert.deepEqual(g[1].actions, ['approve:Approve', 'change:Change', 'drop:Drop', 'approve:Turn it on'], 'its own buttons under what it shows, then the optional one and its own');
  assert.equal(decision(html, 1, 'drop'), 'rms-design-system-engine-acme on Component Tile, No to "Hold the rule “Only one Tile per screen” as a check: At most 1 Tile on one screen.".');
  assert.equal(approved(html, 1), 'rms-design-system-engine-acme on Component Tile, Yes to "Hold the rule “Only one Tile per screen” as a check: At most 1 Tile on one screen.".', 'what the engine has no ground for is left as it is');
  // A rule change is decided here only: never again under Proposal.
  assert.match(tpl, /var list = ilOwn\(p\)\.filter\(function \(x\) \{ return !isRuleChange\(x\); \}\);/);
  assert.match(tpl, /ilChanges\(p, c\.write, c\.notes, own \? ilTodo\(own, true\) : c\.todo, ilOpen\(p\)\)/);
});

test('the panel\'s actions send what their group shows to the person\'s agent, never what the engine has no ground for', () => {
  // A group's actions copy what it shows above the line; the optional ones have a button of their own, for them alone.
  assert.match(tpl, /q = all\.hasAttribute\('data-il-quiet'\), shown = Array\.prototype\.filter\.call\(g\.querySelectorAll\('\[data-il-item\]'\), function \(it\) \{ return !!it\.closest\('\.cc-il-quiet'\) === q; \}\);/);
  assert.match(tpl, /toAgent\(ilGroupDecision\(box\.getAttribute\('data-il-on'\), q \? null : g\.getAttribute\('data-il-all-' \+ k\), shown\.map\(function \(it\) \{ return it\.getAttribute\('data-il-' \+ k\); \}\)\), all, all\.parentNode\.querySelector\('\.cc-decide-said'\), e\);/);
  assert.doesNotMatch(tpl, /var ilGroupsOf = |var ilDecided = |data-il-copy-review|detail\.oninput = /, 'no per-item choice and no Copy decisions left');
});

test('every other proposal is approved with its group, in its own words, with no Copy of its own', () => {
  const recheck = { kind: 'recheck', subject: 'newThing', proposal: 'Does the answer no to "Write its page." still hold for newThing as it is now?', options: [{ answer: 'yes', label: 'It still holds', does: 'Recorded as confirmed.' }, { answer: 'no', label: 'Withdraw it', does: 'The decision is withdrawn and its question asked again.' }] };
  const fix = { kind: 'fix', subject: 'searchRow', proposal: 'Keep it: it names a part in the code.', yes: 'The sentence stays as it is.', no: 'The sentence is written again.', split: true };
  const html = loadChanges()({ recheckFor: 'newThing' }, [], [], '', [recheck, fix]);
  const g = groupsOf(html);
  // Each its own card (the owner's, 14 December 2026): a question is its heading, a statement keeps its own words.
  assert.equal(g.length, 2, 'a card each');
  const [a, b] = [g[0].items[0], g[1].items[0]];
  assert.equal(a.head, 'Does the answer no to "Write its page." still hold for newThing as it is now?');
  assert.match(b.body, /searchRow: Keep it: it names a part in the code\.<\/span><span class="cc-il-source">The evidence is split: a person decides\.<\/span>/);
  assert.equal(approved(html, 0), 'rms-design-system-engine-acme on Component newThing, Yes to "Does the answer no to "Write its page." still hold for newThing as it is now?".');
  assert.equal(approved(html, 1), 'rms-design-system-engine-acme on Component newThing, Yes to "Keep it: it names a part in the code.".');
  assert.doesNotMatch(html, /If yes|If no|data-copy="/, 'no block and no Copy per answer');
  assert.doesNotMatch(tpl, /var ilIfNot = |var ilAnswer = /, 'the answers with a Copy each are gone');
});

test('every other change a page asks for is in What to do too, under Other changes, each with its own decision', () => {
  const html = loadChanges()({ name: 'tileBar', file: 'specs/tile-bar.dsds.json', todo: [], drafts: [{ where: 'Limitations', text: 'Does not show loading by itself.' }] },
    [{ what: 'When to use it, not a sibling', where: 'specs/tile-bar.md, under ## When to use', html: '<span class="cc-il-text">One line.</span>' }],
    [{ what: 'Save flow pattern available here: a link', from: 'Figma annotation', why: 'The agent cannot open a link.', fix: 'Write in words what to take from it.', remove: 'No: keep the link and add the words.' },
     { what: 'A copy of its description', from: 'Code note', why: 'Figma says it already.', remove: 'Yes: the description already carries it.' }]);
  const g = groupsOf(html);
  // Each change its own card, asked as a question (the owner's, 14 December 2026).
  assert.deepEqual(g.map((x) => x.items[0].head), ['Add this line to “Limitations”?', 'Write its “When to use it, not a sibling”?', 'Remove this note from Code note?', 'Change this note in Figma annotation?']);
  assert.match(html, /Remove this note from Code note\?<\/span><span class="wtd-part"><span class="wtd-text">Figma says it already\.<\/span><\/span><span class="wtd-part"><span class="wtd-label">The note<\/span><span class="wtd-text">A copy of its description<\/span><\/span><\/li>/, 'a note and why, in one place');
  assert.match(html, /The agent cannot open a link\. Write in words what to take from it\./);
  assert.doesNotMatch(html, /Why remove it|What to change|>Where</, 'no file to find');
  g.forEach((x) => assert.deepEqual(x.actions, ['approve:Yes', 'drop:No', 'change:Edit']));
  assert.equal(decision(html, 2, 'drop'), 'rms-design-system-engine-acme on Component tileBar, Keep "A copy of its description" as it is.');
  assert.equal(approved(html, 1), 'rms-design-system-engine-acme on Component tileBar, Write "When to use it, not a sibling" under ## When to use as drafts I review.');
  // One line alone: the card is its question, nothing before it.
  assert.match(loadChanges()({ name: 'a', file: 'a.json', drafts: [{ where: 'Purpose', text: 'X.' }] }, [], [], '<p class="cc-il-line">Its task.</p>'), /^<div class="cc-il-draft"[^>]*><div class="cc-il-draft-text"><div class="cc-il-group-decide" data-il-group="drafts">/);
  // Nothing to change: no card.
  assert.equal(loadChanges()({ name: 'chip', file: 'c.json' }, [], []), '');
});

test('the engine\'s own line for the drafts is not said twice: the card says it for every change', () => {
  const re = new RegExp(/var REVIEW_LINE = \/(.+)\/;/.exec(tpl)[1]);
  assert.ok(re.test('Review these 5 drafts. Approve, change or drop each one, then copy your decisions and paste them into Claude Code.'));
  assert.ok(re.test('Review its draft below. Approve it, change it or drop it.'));
  assert.ok(!re.test('Check the page against the component as it is today.'));
});

test('a part\'s page: what moves to its root\'s page is shown as it will read there, and the decision copied says where', () => {
  const part = { name: 'tileListRow', root: 'tileList', file: 'specs/tile-list.md' };
  const html = loadChanges()({ name: 'tileListRow', file: 'specs/tile-list-row.md', drafts: [{ where: 'Purpose', text: 'One row of a tile list.' }] },
    [{ what: 'Add to tileList\'s page', part, html: '<span class="cc-il-text"><strong>tileListRow</strong>: One row of a tile list.</span>' }], []);
  assert.deepEqual(groupsOf(html).map((g) => g.items.map((x) => x.head)), [['Add this line to “Purpose”?'], ['Move this page into tileList’s page?']]);
  assert.doesNotMatch(html.replace(/ data-il-\w+="[^"]*"/g, ''), /Write it in|under Parts/, 'nothing for the person to do by hand, no file to find: the decision copied says it');
  assert.equal(approved(html, 1), 'rms-design-system-engine-acme on Component tileListRow, Copy what this page says into Component tileList\'s page, under Parts, as ### tileListRow, then delete this page.');
  assert.match(tpl, /if \(x\.part\) \{ var says = /, 'it opens with what this page says it is');
});

test('a part\'s page says what happens to it in plain words', () => {
  const gen = readFileSync(fileURLToPath(new URL('../lib/control-center-gen.mjs', import.meta.url)), 'utf8');
  assert.match(gen, /p\.todo = \[`Move \$\{p\.component\}'s guidance into \$\{root\}'s page, then remove this page\. \$\{p\.component\} only lives inside \$\{root\}\.`\]/);
});

test('a decision copied names the task that wrote the drafts, and the page by its kind: a template, a part, the System page', () => {
  const at = { task: 'What to do when no component fits', at: '2026-10-28' };
  const sys = loadChanges()({ action: 'review', absent: {}, system: true, drafts: [{ where: 'What to do when no component fits', text: 'Use only the system\'s components.', ...at }, { where: 'What to do when no component fits', text: 'Ask before building one.', ...at }] }, [], []);
  assert.equal(approved(sys, 0), `rms-design-system-engine-acme on the System page, Approve all 2 drafts from the task "What to do when no component fits" (28 Oct${YEAR}).`);
  assert.equal(approved(loadChanges()({ name: 'Checkout', layer: 'templates', file: 't.json', drafts: [{ where: 'Rules', text: 'One primary action.' }] }, [], []), 0), 'rms-design-system-engine-acme on Template Checkout, Approve the draft "One primary action.".');
  assert.equal(approved(loadChanges()({ name: 'Legend', about: { partOf: 'Pie chart' }, file: 'l.json', drafts: [{ where: 'Purpose', text: 'Names each slice.' }] }, [], []), 0), 'rms-design-system-engine-acme on Legend, part of Component Pie chart, Approve the draft "Names each slice.".');
  // Drafts from two tasks: none is named, so the decision is for all of them.
  assert.equal(approved(loadChanges()({ name: 'x', file: 'x.json', drafts: [{ where: 'Rules', text: 'A.', task: 'One' }, { where: 'Rules', text: 'B.', task: 'Two' }] }, [], []), 0), 'rms-design-system-engine-acme on Component x, Approve all 2 drafts.');
  // Nothing drafted yet on the System page: what to write, as the request it becomes.
  assert.equal(approved(loadChanges()({ action: 'write', absent: {} }, [{ what: 'What to do when no component fits', html: '' }], []), 0), 'rms-design-system-engine-acme on the System page, Write "What to do when no component fits" as drafts I review.');
});

test('the part questions are copied in words too', () => {
  assert.match(tpl, /var run = function \(to\) \{ return ENGINE \+ ' on Component ' \+ c\.name \+ ', ' \+ \(to === 'none' \? 'It is its own component' : 'It is a part of Component ' \+ to\); \};/);
  assert.doesNotMatch(tpl, /'rms-design-system-engine --(intent-decide|review-drafts|part) /, 'no copied decision names a flag');
});

test('a drafted example shows its code under its line', () => {
  const html = loadChanges()({ name: 'tileMedia', file: 'docs/tile-media.md', drafts: [{ where: 'Examples', text: 'The most common way the products use it (2 of the 4 uses read), from a.vue, line 3:', code: '<TileMedia size="small" />', lang: 'vue' }, { where: 'Limitations', text: 'One picture only.' }] });
  assert.match(html, /<span class="pg-par-val"><strong class="cc-il-say">Examples:<\/strong> The most common way[^<]*<\/span><pre class="cc-il-example"><code>&lt;TileMedia size=&quot;small&quot; \/><\/code><\/pre>/);
  assert.match(html, /<span class="pg-par-val"><strong class="cc-il-say">Limitations:<\/strong> One picture only\.<\/span><\/li>/, 'a draft with no code shows none');
  assert.doesNotMatch(html.split('Limitations:')[0], /Source: none found/, 'an example says where its code is from itself');
});

test('the pages to write are the Missing rows, most used first, each with its reach', () => {
  // The Documentation page: the rows with no page sorted by their rank, their reach in the panel.
  assert.match(tpl, /\.concat\(\(IL\.noPage \|\| \[\]\)\.slice\(\)\.sort\(function \(a, b\) \{ var r = IL\.pagesToWrite \|\| \{\}/);
  // A component with no page is Missing, never Review, and has no chip of its own beside the statuses.
  const fn = (name) => new RegExp('var ' + name + ' = (function \\(p\\) \\{[^\\n]*\\});').exec(tpl)[1];
  const docLeft = () => [{ st: 'check' }];
  const needsReview = new Function('docLeft', `return (${fn('needsReview')})`)(docLeft);
  const needsWrite = new Function('docLeft', `return (${fn('needsWrite')})`)(docLeft);
  assert.equal(needsReview({ action: 'missing', missingFor: 'tileMedia' }), false, 'no page is not a review');
  assert.equal(needsWrite({ action: 'missing', missingFor: 'tileMedia' }), true, 'no page is a page to write');
  assert.doesNotMatch(tpl, /key: 'pagesToWrite'/);
  const src = /var ilReachOf = (function \(n\) \{[\s\S]*?'<\/span><\/p>'; \});/.exec(tpl)[1];
  const esc = (x) => String(x).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const namePills = (ns) => '<span class="cc-il-codes">' + ns.map((n) => '<code class="cc-name">' + esc(n) + '</code>').join('') + '</span>';
  const reach = (IL) => new Function('IL', 'esc', 'namePills', `return (${src})`)(IL, esc, namePills);
  assert.equal(reach({ pagesToWrite: { tileMedia: { rank: 2, reach: { products: ['Shop', 'Admin'], files: 6, uses: 12 }, next: true } } })('tileMedia'), '<p class="cc-il-line"><strong>Number 2 of the pages to write, most used first</strong><span class="pg-par-val"><span class="cc-il-codes"><code class="cc-name">Shop</code><code class="cc-name">Admin</code></span> use it: 6 files, 12 uses. The next run that writes the layer starts its page, its lines drafts to review.</span></p>');
  assert.equal(reach({})('tileMedia'), '');
});

test('the drafts alone: one sentence says what and where, each draft a bullet, nothing repeated on each', () => {
  const html = loadChanges()({ name: 'tileBar', file: 'specs/tile-bar.dsds.json', drafts: [
    { where: 'Rules', text: 'Use only the components of the system.' },
    { where: 'Rules', text: 'Ask before building one.' },
  ] });
  assert.match(html, /^<p class="cc-il-line"><strong>Review 2 new lines for Rules\. Once approved, agents use them\.<\/strong><\/p>/);
  assert.match(html, /<ul class="cc-il-points"><li class="cc-il-line cc-il-change cc-il-item"[^>]*><span class="pg-par-val">Use only the components of the system\.<\/span><\/li>/);
  assert.doesNotMatch(html, /cc-il-group-head|<strong>Rules<\/strong>|Source: none found/, 'no heading the sentence already says, no section or source on each');
});

test('a page the layer holds counts on the Intent layer card while all it has is drafts, never left out as if the layer were done', () => {
  const ilSourceWords = loadSourceWords(() => [], () => null, () => []);
  assert.deepEqual(ilSourceWords({ file: 'intent/components/button.md', reads: {} }), ['Intent layer'], 'drafts only: still the layer\'s page');
  assert.deepEqual(ilSourceWords({ missingFor: 'button', reads: {} }), [], 'a page not written yet is not the layer\'s');
});

// ilSourceWords with the page's own docDoneWords before it, and the real docSrcNames (22-one-table-for-every-issue.js).
const loadSourceWords = (ilOthersOf, docComp, docIssueRows) => {
  const src = /var docDoneWords = function \(p\) \{[^\n]*\};\n    var ilSourceWords = function \(p\) \{[\s\S]*?\n    \};/.exec(tpl)?.[0] ?? '';
  const names = /function srcNames\(src\) \{[\s\S]*?\n  \}/.exec(tpl)[0] + '\n' + /var DOC_SOURCES = [^\n]*/.exec(tpl)[0] + '\n' + /function docSrcNames\(src\) \{[\s\S]*?\n  \}/.exec(tpl)[0];
  return new Function('NO_LAYER', 'IL_READ', 'ilOthersOf', 'docComp', 'docIssueRows', `${names}\n${src}; return ilSourceWords;`)(false, [['purpose', 'Intent']], ilOthersOf, docComp, docIssueRows);
};

test('a page counts the contract and the code where its component\'s documentation is written there, each with a card of its own', () => {
  const button = { name: 'button' };
  const rows = [
    { kind: 'When to use', st: 'done', src: ['contract.authored.json'] },
    { kind: 'Props', st: 'done', src: ['the code (a comment above the prop)'] },
    { kind: 'Role', st: 'done', src: ['its page in the intent layer'] },
    { kind: 'Limitations', st: 'todo', src: ['Figma'] },
    { kind: 'Example', st: 'done', src: ['Button.vue'] },
  ];
  const ilSourceWords = loadSourceWords((p) => p.others ?? [], (p) => (p.component || p.missingFor) === 'button' ? button : null, (c) => (c === button ? rows : []));
  assert.deepEqual(ilSourceWords({ component: 'button', file: 'intent/components/button.md', reads: { purpose: ['A button.'] }, others: [{ source: 'Figma annotation', lines: ['Role: button'] }] }), ['Intent layer', 'Figma', 'Contract', 'Code'], 'the layer, Figma, then the contract and the code its guidance comes from');
  assert.deepEqual(ilSourceWords({ missingFor: 'button', reads: {} }), ['Contract', 'Code'], 'a component with no page yet: its contract and code still document it, and the intent layer never comes from them');
  assert.deepEqual(ilSourceWords({ component: 'tile', file: 'intent/components/tile.md', reads: {} }), ['Intent layer'], 'nothing written elsewhere: the layer alone');
});

// One set of actions a panel: every decision a row could hold at once is a row of its own, and each row's panel asks
// for one answer. Counted on the markup, over every mix of what a page can ask for.
const setsIn = (html) => (html.match(/<div class="cc-il-group-actions"/g) ?? []).length + (html.match(/data-copy="/g) ?? []).length;
test('no panel ever holds two sets of actions, whatever its page asks for', () => {
  const { ilChanges, ilPartsIn } = loadReview();
  const fixable = { where: 'Limitations', text: 'Shows `showClock`.', from: { props: [{ name: 'showClock', from: 'Figma' }], figmaOnly: ['showClock'], rewrite: 'Shows Figma\'s `showClock`.' } };
  const unfixable = { where: 'Purpose', text: 'Takes `ghost`.', from: { props: [{ name: 'ghost', from: 'Figma' }], figmaOnly: ['ghost'] } };
  const ready = { where: 'Purpose', text: 'Groups content.' };
  const guard = { kind: 'guard', key: 'guard:Tile:1', rule: 'Only one Tile per screen.', proposal: 'Hold the rule as a check: At most 1 Tile.', candidates: [{ answer: 'yes', evidence: [] }] };
  const offered = { ...guard, key: 'guard:Tile:2', proposal: 'Hold the other rule as a check: No Tile in a Tile.', quiet: true };
  const ask = { kind: 'fix', subject: 'searchRow', proposal: 'Keep it: it names a part in the code.', yes: 'It stays.', no: 'It is written again.' };
  const write = [{ what: 'When to use it', where: 'specs/tile.md', html: '<span>One line.</span>' }], notes = [{ what: 'A copy of its description', from: 'Code note', remove: 'Yes: said already.' }];
  const offLine = (line) => ({ kind: 'offsystem', where: 'Usage, an example', line, says: 'an inline style', truth: 'It styles an element in its own markup.', fix: 'Take the inline style out of the example.' });
  const mixes = { drafts: [[], [ready], [fixable], [unfixable], [fixable, fixable, ready], [unfixable, ready, ready]], open: [[], [guard], [offered], [guard, offered, ask], [ask, ask]], write: [[], write], notes: [[], notes], move: [false, true], wrong: [[], [offLine('<div style="x">')], [offLine('<div style="x">'), offLine('<p style="y">')]] };
  let panels = 0;
  for (const drafts of mixes.drafts) for (const open of mixes.open) for (const w of mixes.write) for (const n of mixes.notes) for (const move of mixes.move) for (const wrong of mixes.wrong) {
    const p = { name: 'Tile', component: 'tile', file: 't.json', code: 'src/Tile.vue', drafts, wrong, ...(move ? { partOf: 'tileBar' } : {}) };
    const parts = ilPartsIn(p, w, n, open);
    for (const row of parts.length > 1 ? parts.map((k) => ({ ...p, _part: k, _parts: parts })) : [p]) {
      const html = ilChanges(row, w, n, '', open); panels += 1;
      // One decision a card (the owner's, 14 December 2026): never two sets of actions in one card.
      for (const card of String(html).split('<!--cc-wtd-->')) {
        assert.ok(setsIn(card) <= 1, `${row._part ?? 'the page'} of ${JSON.stringify(parts)}: ${setsIn(card)} sets of actions`);
        assert.ok(groupsOf(card).length <= 1, `${row._part ?? 'the page'}: one group a card`);
      }
    }
  }
  assert.ok(panels > 300, 'every mix was drawn');
  // The page draws a row for each part, for every kind of row: none is left out of the split.
  assert.match(tpl, /var ilPartsOf = function \(p\) \{ var c = ilCellsOf\(p\); return ilPartsIn\(p, c\.write, c\.notes, ilOpen\(p\)\); \};/);
  assert.match(tpl, /ks\.length > 1 \? ks\.map\(function \(k\) \{ return Object\.assign\(\{\}, p, \{ _part: k, _parts: ks \}\); \}\) : \[p\]/);
});

test('the examples written off the system are a row of their own: each line with its fix, and on no other row', () => {
  const { ilChanges, ilPartsIn } = loadReview();
  const off = (line, fix) => ({ kind: 'offsystem', where: 'Usage, an example', line, says: 'an inline style · `padding: 12px`', truth: 'The system has `--acme-space-m` for 12px.', fix });
  const wrong = [off('<div class="acme-card" style="padding: 12px">', 'Take the inline style out of the example and use the component\'s props or the system\'s classes, with `var(--acme-space-m)` for `12px`.'), off('<div class="promo-box">', 'Use a class the system defines in place of `promo-box` in the example.')];
  const p = { name: 'Tile', component: 'tile', file: 't.md', drafts: [{ where: 'Purpose', text: 'Groups content.' }], wrong };
  const parts = ilPartsIn(p, [], [], []);
  assert.deepEqual(parts, ['examples', 'drafts'], 'a row apart, first');
  const html = ilChanges({ ...p, _part: 'examples', _parts: parts }, [], [], '', []);
  assert.match(html, /Change 2 example lines on this page to what the system has\./);
  const [g] = groupsOf(html);
  assert.equal(g.key, 'examples');
  assert.equal(g.items.length, 2);
  assert.match(html, /<code class="cc-name">var\(--acme-space-m\)<\/code>/, 'each name or value a pill');
  assert.equal(g.items[0].steps.approve, 'in the example "<div class="acme-card" style="padding: 12px">", take the inline style out of the example and use the component\'s props or the system\'s classes, with `var(--acme-space-m)` for `12px`');
  // The drafts' row says nothing of them.
  assert.doesNotMatch(ilChanges({ ...p, _part: 'drafts', _parts: parts }, [], [], '', []), /example line/);
  // The page's Why, on each row, holds only that row's findings.
  assert.match(tpl, /var ilWrong = function \(p\) \{ return \(p\.wrong \|\| \[\]\)\.filter\(function \(f\) \{ return !p\._part \|\| \(f\.kind === 'offsystem'\) === \(p\._part === 'examples'\); \}\)/);
});

test('lines to fix are a row apart from those ready, and its first action takes the wordings offered', () => {
  const { ilChanges, ilPartsIn } = loadReview();
  const a = { where: 'Limitations', text: 'Shows `showClock`.', from: { props: [], figmaOnly: ['showClock'], rewrite: 'Shows Figma\'s `showClock`.' } }, b = { where: 'Limitations', text: 'Takes `ghost`.', from: { props: [], figmaOnly: ['ghost'] } }, c = { where: 'Purpose', text: 'Groups content.' };
  const p = { name: 'Tile', component: 'tile', file: 't.json', drafts: [a, b, c] };
  assert.deepEqual(ilPartsIn(p, [], [], []), ['fix', 'drafts']);
  const fix = ilChanges({ ...p, _part: 'fix' }, [], [], '', []), ok = ilChanges({ ...p, _part: 'drafts' }, [], [], '', []);
  assert.match(fix, /Fix 2 new lines for this page\. Once fixed, they are ready to approve\./);
  assert.deepEqual(groupsOf(fix)[0].actions, ['approve:Use the suggested wording', 'change:Change', 'drop:Drop all 2'], 'one wording is offered, and said as one');
  assert.equal(approved(fix, 0), 'rms-design-system-engine-acme on Component tile, Change the draft "Shows `showClock`." to "Shows Figma\'s `showClock`.".', 'the line with no wording offered is left for Change');
  assert.deepEqual(groupsOf(ok)[0].items.length, 1);
  assert.equal(approved(ok, 0), 'rms-design-system-engine-acme on Component tile, Approve the draft "Groups content.".');
  // Nothing offered for any line: there is nothing to take, so no first action.
  assert.deepEqual(groupsOf(ilChanges({ ...p, drafts: [b] }, [], [], '', []))[0].actions, ['change:Change', 'drop:Drop']);
});

test('the rule checks only offered are a row apart from those a person decides', () => {
  const { ilChanges, ilPartsIn } = loadReview();
  const guard = { kind: 'guard', key: 'guard:Tile:1', rule: 'Only one Tile per screen.', proposal: 'Hold the rule as a check: At most 1 Tile.', candidates: [{ answer: 'yes', evidence: [] }] }, offered = { ...guard, key: 'guard:Tile:2', proposal: 'Hold the other rule as a check: No Tile in a Tile.', quiet: true };
  const p = { name: 'Tile', component: 'tile', file: 't.json' };
  assert.deepEqual(ilPartsIn(p, [], [], [guard, offered]), ['rules', 'checks']);
  assert.deepEqual(groupsOf(ilChanges({ ...p, _part: 'rules' }, [], [], '', [guard, offered]))[0].actions, ['approve:Yes', 'drop:No', 'change:Edit'], 'a rule to decide is a question');
  const checks = ilChanges({ ...p, _part: 'checks' }, [], [], '', [guard, offered]);
  assert.deepEqual(groupsOf(checks)[0].actions, ['approve:Turn it on']);
  assert.match(checks, /The engine can check one of this page's rules for you\. Turn on the check you want\./);
});

test('a component with no page is asked first whether it gets one, alone: what its page would say waits for the answer', () => {
  const { ilChanges, ilPartsIn } = loadReview();
  const add = { kind: 'add', subject: 'tileHint', proposal: 'Its page is Tile: no page of its own.', yes: 'No page of its own: Tile documents it.', no: 'It gets a page of its own.', split: true };
  const write = [{ what: 'Example', html: '<span>Read the drafted example.</span>', check: true }, { what: 'Properties', html: '<span>Publish the contracts.</span>' }];
  const p = { action: 'missing', missingFor: 'tileHint' }, task = '<p class="cc-il-line"><strong>Write its page in the intent layer, titled as Figma names it.</strong></p>';
  assert.deepEqual(ilPartsIn(p, write, [], [add]), ['asks']);
  const asked = ilChanges(p, write, [], task, [add]);
  assert.match(asked, /Its page is Tile: no page of its own\./, 'asked alone, its own card');
  assert.doesNotMatch(asked, /Write its page in the intent layer|Other changes|Read the drafted example/, 'nothing of a page not decided yet');
  assert.equal(setsIn(asked), 1);
  assert.equal(approved(asked, 0), 'rms-design-system-engine-acme on Component tileHint, Yes to "Its page is Tile: no page of its own.".');
  // Answered, or never asked: each thing to write is its own card, asked as a question.
  const open = ilChanges(p, write, [], task, []);
  assert.deepEqual(groupsOf(open).map((g) => g.items[0].head), ['Add an example?', 'Publish its properties to the shared docs?']);
  open.split('<!--cc-wtd-->').forEach((card) => assert.equal(setsIn(card), 1));
});
