// Each pattern the control center draws has one implementation, used everywhere (the owner's rule, 16 November 2026): a
// component's Rules, Accessibility, Documentation and History areas are the very table and panel of the page of the same
// name, a list of names is shown as pills with one "N more", a date is said by one of the shared helpers, and a side
// panel's cards come from one helper. These tests keep a second way from coming back.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'templates', 'control-center', 'js');
const PARTS = readdirSync(DIR).filter((f) => f.endsWith('.js')).sort();
const part = (prefix) => readFileSync(join(DIR, PARTS.find((f) => f.startsWith(prefix))), 'utf8');
// Each line of code with its file and number, comments left out.
const lines = () => PARTS.flatMap((f) => readFileSync(join(DIR, f), 'utf8').split('\n').map((text, i) => ({ f, n: i + 1, text })))
  .filter((l) => !/^\s*(\/\/|\/?\*)/.test(l.text));

test('a date is said only by the shared helpers (when, whenShort, dayShort)', () => {
  const HELPERS = /var (when|whenShort|dayShort|dayKey|monthNo) = function/;
  const found = lines().filter((l) => /toLocaleDateString|toLocaleString\('en-GB'|\.getMonth\(\)/.test(l.text) && !HELPERS.test(l.text));
  assert.deepEqual(found.map((l) => `${l.f}:${l.n}`), [], 'format the date with when, whenShort or dayShort (00-start.js)');
});

test('"N more" is only the shared pills chevron', () => {
  // Words in a sentence, not a list of names: a card's one-line summary of its props, the words a screen reader says, and
  // the sentences and requests a long Ask answer leaves to its page (42-ask.js: a list of names there is never cut).
  const PROSE = [/ps\.slice\(0, 3\)\.join/, /spokenOrder\.slice\(0, 8\)/, /\(li\.length - max\)/, /\(p\.asks\.length - 4\)/];
  const found = lines().filter((l) => /' more'|more<\/|and ' \+ \(/.test(l.text) && !/function pillsMore/.test(l.text) && !PROSE.some((p) => p.test(l.text)));
  assert.deepEqual(found.map((l) => `${l.f}:${l.n}`), [], 'show a list of names with namePills, its "N more" with pillsMore (00-start.js)');
});

test('a side panel builds its cards with panelCard', () => {
  // The row panel, the Rules, Documentation and History panels, and Accessibility's: no card opened by hand.
  const PANELS = ['07-', '22-', '27-', '30-'];
  const found = lines().filter((l) => PANELS.some((p) => l.f.startsWith(p)) && /<div class="pg-inspect[" ]/.test(l.text));
  assert.deepEqual(found.map((l) => `${l.f}:${l.n}`), [], 'use panelCard (00-start.js)');
});

test("a component's areas are the pages' own tables and panels", () => {
  const comp = part('33-');
  assert.match(comp, /RULES_PAGE\.of\(c\.name\)/, 'Rules area from the Rules page');
  assert.match(comp, /RULES_PAGE\.wire\(/, 'Rules area wired as the Rules page');
  assert.match(comp, /DOC_PAGE\.of\(c\.name\)/, 'Documentation area from the Documentation page');
  assert.match(comp, /DOC_PAGE\.wire\(/, 'Documentation area wired as the Documentation page');
  assert.match(comp, /a11yArea\(/, 'Accessibility area from the Accessibility page');
  assert.match(comp, /fillHistoryArea\(/, 'History area from the History page');
  assert.match(part('27-'), /historyTable\(/, 'History area draws the History page table');
  assert.doesNotMatch(comp, /issueTableHTML\(\s*ruleRows/, 'no second Rules table');
});

test('one list of names: pillList and namesShown are the shared helpers', () => {
  const h = part('07-');
  assert.match(h, /pillList = namePills/);
  assert.doesNotMatch(h, /function pillsMore|PILLS_SHOWN = /, 'the pills helpers live once, in 00-start.js');
});

test('no look of the whole page goes by a state deep inside it', () => {
  // A :has() on the page that reads a button's open state made every change anywhere restyle the whole page: a table was
  // fitted to its width twenty times slower, and resizing took seconds. Such a state is a class on <html>, set as it changes.
  const CSS = join(DIR, '..', 'css');
  const found = readdirSync(CSS).filter((f) => f.endsWith('.css')).flatMap((f) => readFileSync(join(CSS, f), 'utf8').split('\n')
    .map((text, i) => ({ at: `${f}:${i + 1}`, text }))
    .filter((l) => /(^|[\s,}])(html|body|:root|\.cc-main|\.cc-layout|#cc-main)[^\s{,]*:has\([^{]*(\[aria-|\.is-open)/.test(l.text)));
  assert.deepEqual(found.map((l) => l.at), [], 'set a class as the state changes (38-b-the-top-line.js)');
});

// The page's script is one scope across most of its files: a second function of a name silently takes the first one's
// place. A file wrapped in a scope of its own (the Ask panel's) counts apart.
test('no two functions of one scope of the page\'s script share a name, whichever file each is in', () => {
  const twice = []; let seen = new Map();
  for (const f of readdirSync(DIR).filter((x) => x.endsWith('.js')).sort()) for (const line of readFileSync(join(DIR, f), 'utf8').split('\n')) {
    if (/^\(function\b/.test(line)) seen = new Map();
    const name = /^ {2}function ([\w$]+)\(/.exec(line)?.[1]; if (!name) continue;
    if (seen.has(name)) twice.push(`${name}: ${seen.get(name)} and ${f}`);
    seen.set(name, f);
  }
  assert.deepEqual(twice, []);
});

// A search written by hand: its box, its mark or its clear button drawn anywhere but in the shared field.
const SEARCH = /type=\\?["']search|\.type = ["']search|['"](?:[^'"]* )?cc-search-(?:field|mark|clear)[ '"\\]|class="[^"]*\bcc-search-(?:field|mark|clear)\b/;
const SEARCH_READ = /(?:querySelector(?:All)?|closest|matches|replace)\([^)]*cc-search-(?:field|mark|clear)[^)]*\)/g;
const ownSearch = (text) => SEARCH.test(text.replace(SEARCH_READ, ''));

test('every search is the one search field, its mark and its clear button with it', () => {
  // The shared field and the two marks it draws (06-overview.js) are the only places that write them.
  const HELPERS = /^\s*var SEARCH_MARK = |^\s*return '<span class="cc-search-field' \+ \(o\.cls|^\s*return SEARCH_MARK \+ '<input type="search"|^\s*\+ '<button type="button" class="cc-btn cc-search-clear" aria-label="Clear the search"' \+ \(o\.clear/;
  const helpers = lines().filter((l) => HELPERS.test(l.text));
  assert.deepEqual(helpers.map((l) => l.f), Array(4).fill('06-overview.js'), 'the one field is where this test looks for it');
  const found = lines().filter((l) => ownSearch(l.text) && !HELPERS.test(l.text));
  assert.deepEqual(found.map((l) => `${l.f}:${l.n}`), [], 'draw a search with searchField (06-overview.js), or CC.searchField from a script of its own');
  // Proved on searches written by hand, and quiet on code that only finds one.
  for (const bad of [`'<input type="search" class="cc-input">'`, `q.type = 'search';`, `b.className = 'cc-btn cc-search-clear';`, `'<span class="cc-search-field cc-x">'`]) assert.ok(ownSearch(bad), bad);
  for (const ok of [`box.querySelector('.cc-search-clear').hidden = true;`, `searchField({ say: 'Find a group' })`, `document.getElementById('cc-search')`]) assert.ok(!ownSearch(ok), ok);
});

// Tabs written by hand, and a look or a move of the tabs that only one page has.
const TABS_OWN = /class="cc-tabs?[ "']|role="tab(?:list)?"(?!\])|['"]cc-tabs?['"]|'role', 'tab(?:list)?'/;
const pageTabMove = (css) => [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)]
  .filter(([, sel, body]) => /(?:^|;)\s*(?:animation|transition)(?:-[a-z]+)?\s*:/.test(body) && sel.split(/,(?![^(]*\))/).some((x) => /\S.*[\s>+~]\.cc-tabs?(?![\w-])[^\s>+~]*$/.test(x.trim())))
  .map(([, sel]) => sel.trim());
// A rule of one page's own on a row of tabs or on a tab in it (not on what a tab holds, nor on whether it shows).
const pageTabLook = (css) => [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)]
  .filter(([, sel, body]) => /(?:^|;)\s*(?:padding|margin|gap|font|letter-spacing|text-transform|height|min-height|flex|background|border|box-shadow|color)(?:-[a-z]+)*\s*:/.test(body)
    && sel.split(/,(?![^(]*\))/).some((x) => { const parts = x.replace(/:[a-z-]+\([^()]*(?:\([^()]*\)[^()]*)*\)|::?[a-z-]+/g, '').trim().split(/[\s>+~]+/); return /\.cc-tabs?(?![\w-])/.test(parts.at(-1)) && parts.some((q) => !/\.cc-tabs?(?![\w-])/.test(q)); }))
  .map(([, sel]) => sel.trim());

test('every row of tabs is the one tabs, moving the same wherever it is', () => {
  // The menu's rail is the page's navigation, not a row of tabs in it (37-the-menu-in-areas.js).
  const own = lines().filter((l) => TABS_OWN.test(l.text) && !l.f.startsWith('04-') && !(l.f.startsWith('37-') && /cc-rail/.test(l.text)) && !/\.matches\(|querySelector/.test(l.text));
  assert.deepEqual(own.map((l) => `${l.f}:${l.n}`), [], 'draw tabs with tabsHTML (04-the-switch-between-a-component-s-areas-i.js)');
  const CSS = join(DIR, '..', 'css'), css = readdirSync(CSS).filter((f) => f.endsWith('.css')).map((f) => readFileSync(join(CSS, f), 'utf8')).join('\n');
  assert.match(css, /(?:^|\n)\.cc-tab\.is-on::after \{ animation: cc-tab-line/, "the chosen tab's line is drawn in on every row of tabs");
  assert.deepEqual(pageTabMove(css), [], "a tab's move is set on .cc-tab itself, never under one page's class");
  // Its padding, its gap and its line are its own too: a page that sets them makes a second look of the same tabs.
  assert.deepEqual(pageTabLook(css), [], "a tab's look is set on .cc-tab and .cc-tabs themselves, never under one page's class");
  assert.deepEqual(pageTabLook('.pg-areas .cc-tabs > .cc-tab:not(#x) { padding-inline: 20px; } .cc-tabs > .cc-tab { height: 48px; }'), ['.pg-areas .cc-tabs > .cc-tab:not(#x)']);
  assert.ok(TABS_OWN.test(`'<div class="cc-tabs" role="tablist">'`));
  assert.deepEqual(pageTabMove('.pg-areas .cc-tab.is-on::after { animation: x 1s; } .cc-tab { transition: none; }'), ['.pg-areas .cc-tab.is-on::after']);
});

test('every dialog shows what its main action does: a mark before its words', () => {
  // The page's own question (askDialog) and any dialog drawn by hand: the button that goes on is the one with data-yes.
  const bare = lines().filter((l) => (/\bCC\.ask\(\{/.test(l.text) && !/\bicon:/.test(l.text)) || (/sysButton\([^\n]*data-yes data-tone="primary"'\)/.test(l.text)));
  assert.deepEqual(bare.map((l) => `${l.f}:${l.n}`), [], 'give the dialog an icon: CC.ask({ icon, … })');
});

test('a file is saved into a folder one way: the picker, the folder kept and the writing are in one part', () => {
  const found = lines().filter((l) => /showDirectoryPicker|createWritable|indexedDB/.test(l.text) && !l.f.startsWith('27-what-'));
  assert.deepEqual(found.map((l) => `${l.f}:${l.n}`), [], 'use savedFolder (27-what-a-person-writes.js)');
});
