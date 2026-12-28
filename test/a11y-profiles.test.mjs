// Where each accessibility finding is fixed: a criterion is not a task. One finding can owe a step in two places (a
// colour pair is picked in Figma, then used in the code). The place belongs to the finding kind, is decided once
// (a11y-words.mjs), said in the one set of words (where.mjs), travels on every record in a11y.json, and the control
// center shows it as a column of its own with a filter.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WCAG22, WCAG_TASKS, tasksFor, placeForCriterion } from '../lib/wcag21.mjs';
import { PLACES } from '../lib/where.mjs';
import { A11Y_GUIDE, a11yFindingRecord } from '../lib/a11y-check.mjs';
import { templateText } from '../lib/control-center-template.mjs';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

test('every task is in one of the three places, never a person', () => {
  assert.deepEqual(PLACES, ['figma', 'code', 'person']);
  for (const steps of Object.values(WCAG_TASKS)) for (const t of steps) assert.ok(PLACES.includes(t.who), t.who);
});

test('every finding kind owes a task, and its words are never written twice', () => {
  for (const [kind, g] of Object.entries(A11Y_GUIDE)) {
    const steps = tasksFor(kind, g.fix);
    assert.ok(steps.length, `${kind} owes a task`);
    for (const t of steps) {
      assert.ok(PLACES.includes(t.who), `${kind}: ${t.who}`);
      assert.ok(t.todo && t.todo.length > 5, `${kind} says what to do`);
      assert.ok(t.steps >= t.step && t.step >= 1, `${kind}: step ${t.step} of ${t.steps}`);
    }
    // A kind the table does not name is the code's, in one step, and its words are the kind's own fix: the one
    // wording stays in one place.
    if (!WCAG_TASKS[kind]) assert.deepEqual(steps, [{ who: 'code', todo: g.fix.trim(), step: 1, steps: 1 }], kind);
  }
});

test('a finding that owes a step in two places says a different thing in each, in order', () => {
  const two = Object.entries(A11Y_GUIDE).map(([k, g]) => [k, tasksFor(k, g.fix)]).filter(([, t]) => t.length > 1);
  assert.ok(two.length > 10, 'colour and size take two steps');
  for (const [kind, steps] of two) {
    assert.deepEqual(steps.map((t) => t.step), steps.map((_, i) => i + 1), kind);
    assert.equal(new Set(steps.map((t) => t.todo)).size, steps.length, `${kind}: each step says its own thing`);
    assert.equal(new Set(steps.map((t) => t.who)).size, steps.length, `${kind}: a different place each step`);
  }
  // A colour pair is picked where the system's colours live, then used in the code.
  assert.deepEqual(tasksFor('contrast', A11Y_GUIDE.contrast.fix).map((t) => t.who), ['figma', 'code']);
  // Words are written, then put in the code: both in the code, so one task there, saying both in that order.
  const words = tasksFor('textalt', A11Y_GUIDE.textalt.fix);
  assert.deepEqual(words.map((t) => [t.who, t.step, t.steps]), [['code', 1, 1]]);
  assert.match(words[0].todo, /^Write what the image shows.*Put those words in alt/);
  // A target's size is the design's, then the code's.
  assert.deepEqual(tasksFor('target', A11Y_GUIDE.target.fix).map((t) => t.who), ['figma', 'code']);
});

test('a criterion with no finding of its own still has a place', () => {
  assert.equal(placeForCriterion('1.3.3'), 'person', 'only a person can judge it');
  assert.equal(placeForCriterion('3.3.3'), 'person');
  assert.equal(placeForCriterion('1.2.2'), 'code', "a recording's words are in the code");
  assert.equal(placeForCriterion('2.4.5'), 'code', "a page's own is in the code");
  assert.equal(placeForCriterion('2.1.1'), 'code');
  // Every criterion of the target is in one of the three, through its kinds or through this.
  for (const c of WCAG22) {
    const whos = [...(c.kinds ?? []), ...(c.pageKinds ?? [])].flatMap((k) => tasksFor(k, A11Y_GUIDE[k]?.fix).map((t) => t.who));
    const who = whos.length ? whos : [placeForCriterion(c.sc)];
    for (const w of who) assert.ok(PLACES.includes(w), `${c.sc}: ${w}`);
  }
});

test('every finding carries its tasks, so a11y.json says where it is fixed', () => {
  const r = a11yFindingRecord('contrast', { desc: '.card-title', ratio: 3.9, threshold: 4.5, theme: 'light' });
  assert.equal(r.wcag, '1.4.3');
  assert.deepEqual(r.tasks.map((t) => t.who), ['figma', 'code']);
  assert.match(r.tasks[0].todo, /4\.5:1/);
  // One step: the record still says where, so nothing has to guess from the words.
  assert.deepEqual(a11yFindingRecord('aria', { desc: 'div' }).tasks.map((t) => t.who), ['code']);
});

// The column was added to the table and nothing else was moved to meet it: the panel still wrote it inside what to
// do and left the new column saying "Nothing.", the eight columns shared the room evenly so the one sentence a person
// reads wrapped to five lines, and the tooltip that lists where a criterion was tried repeated one address thirty
// times. Each is checked here, against the template as it is written.
test('where it is fixed has a card of its own in the panel, and what to do says only what to do, at the top', () => {
  const page = templateText();
  // Its own card, from the row's own place, where the table has its column.
  // A criterion's level (the table's column) and its principle stand in front of it, each a card of its own.
  assert.match(page, /if \(k === 'whoCell'\) return \(r\.k && r\.k\.sc \? card\('Level', [^\n]*card\('Principle', [^\n]*\+ card\(col\[0\], r\.who \?/);
  // What to do never repeats where it is fixed (the owner's, 12 November 2026), and every panel opens with it.
  assert.match(page, /if \(k === 'todo'\) return card\(col\[0\], \(r\.todo \?/);
  // One order in every panel (panelCard): what to do (a contrast task's lines opening on their pairs), its number,
  // what it affects and whose it is, its status, then the rest.
  assert.match(page, /var body = pairsShown\(colsAt\(\['todo'\]\), [^\n]*\n\s*\+ \(nr \? card\('Task nr'[^\n]*\n\s*\+ affects \+ colsAt\(\['where'\]\) \+ \(A11Y_TOP \? card\('Component'[^\n]*\n\s*\+ colsAt\(\['status'\]\)/);
  assert.doesNotMatch(page, /if \(taskOpen\) order =/, 'whether the task is open or done');
  assert.match(page, /affects = card\('What it affects', kvList\(/, 'what it affects goes under it, a panel card as every other');
});

test('every issue table gives each column its share by what it holds, and the column it is read for the rest', () => {
  const css = readFileSync(join(ROOT, 'templates', 'control-center', 'css', '09-component-playground.css'), 'utf8');
  // A share for each kind of column, in percent, whatever its place: a column a table leaves out never shifts the rest.
  for (const k of ['no', 'kind', 'whoCell', 'source', 'status', 'updated']) assert.match(css, new RegExp(`\\.cc-issues \\.cc-col-${k} \\{ width: \\d+%; \\}`), `column ${k}`);
  assert.match(css, /\.cc-issues :is\(\.cc-col-figma, \.cc-col-code\) \{ width: \d+%; \}/);
  assert.match(css, /\.cc-issues \.cc-col-rest \{ width: auto; \}/, 'the column it is read for takes what is left');
  assert.doesNotMatch(css, /\.cc-cols-\d th:nth-child/, 'no width set by a column\'s place');
  assert.match(css, /\.cc-issues \[data-empty-col\] \{ display: none; \}/, 'a column with nothing in any row is left out');
  const page = templateText();
  // Accessibility's criterion is what it is read for; Motion's what to do, left out when nothing is to do.
  assert.match(page, /return read\.length \? read : has\('figma'\) && has\('code'\) \? \['figma', 'code'\] : \['kind'\];/);
});

test('the control center shows the task, its criterion and where it is fixed, in a column', () => {
  const page = templateText();
  // The table: the task, its criterion, then where it is fixed (the owner's order, 11 November 2026).
  assert.match(page, /Accessibility: \[\['Task nr', 'no'\], \['WCAG', 'kind'\], \['Where', 'whoCell'\], \['What to do', 'todo'\]/);
  // What to do is read in the row's panel, with what the Figma notes say and what was found.
  assert.match(page, /PANEL_ONLY = \{ Parity: \['todo'\], Accessibility: \['todo', 'figma', 'code'\]/);
  // One row a place, each with that place's steps alone, and the step said so a row read on its own still says it
  // follows another's.
  assert.match(page, /return places\.map\(function \(g\) \{/);
  assert.match(page, /r\.steps > 1 \? '<span class="cc-todo-step"/);
});
