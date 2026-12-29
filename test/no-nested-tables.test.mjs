// No table inside a table, anywhere in the control center (the owner's rule): a panel that opens from a table's row says
// what a table would as labelled values (kvOne, kvList), never as another table.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { budget, tempDir } from './helpers.mjs';
import { templateText } from '../lib/control-center-template.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const HARBOR = join(ENGINE, 'test', 'fixtures', 'harbor-ds');
const JS = (f) => readFileSync(join(ENGINE, 'templates', 'control-center', 'js', f), 'utf8');
const between = (src, from, to) => { const a = src.indexOf(from), b = src.indexOf(to, a + from.length); assert.ok(a >= 0 && b > a, `${from} is where it was`); return src.slice(a, b); };

test('what each panel opened from a row draws holds no table', () => {
  // The Rules panel, a change in Figma's diff, an issue's "What it affects", and the token panel with its users.
  assert.equal(/<table/.test(between(JS('07-second-in-the-list.js'), 'var panel = function', "m.querySelector('.cc-row-detail').innerHTML = sidePanelPage")), false, 'the Rules panel');
  assert.equal(/<table/.test(between(JS('07-second-in-the-list.js'), 'var diffTable = function', 'var panel = function (i, from)')), false, 'a change\'s parts');
  assert.equal(/<table/.test(between(JS('22-one-table-for-every-issue.js'), 'var COLS = [', 'What it affects')), false, 'what an issue affects');
  assert.equal(/<table/.test(between(JS('11-brand-kit.js'), "var m = document.getElementById('cc-tk-panel');", 'm._from = from || null;')), false, 'a token\'s panel');
  assert.equal(/<table/.test(between(JS('00-start.js'), 'function usersTable(names) {', '\n  }')), false, 'the components that use a token');
  assert.match(templateText(), /function kvList\(items, cls\)/, 'one helper for every list of labelled values');
  // Nor a box drawn as a table inside a panel's card: a border all round, a head, lines between rows. The tag is not
  // what makes a table; what it looks like does (the Rules panel drew one from plain boxes, 11 November 2026).
  const css = readFileSync(join(ENGINE, 'templates', 'control-center', 'css', '09-component-playground.css'), 'utf8');
  const boxes = css.split('\n').filter((l) => /^\.cc-row-detail-body [^{]*\{[^}]*\bborder:\s*var\(--cc-line\)/.test(l));
  assert.deepEqual(boxes, [], 'no box with a border all round inside a panel card');
});

test('in Chrome: a token\'s panel and an issue\'s panel hold labelled values and no table', { timeout: budget(300000) }, async (t) => {
  const dir = tempDir('cc-no-nested-');
  cpSync(HARBOR, dir, { recursive: true });
  const r = spawnSync(process.execPath, [join(ENGINE, 'audit.mjs'), '--control-center', '--no-a11y-bake'], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const page = join(dir, '.design-system-engine-out', 'control-center', 'index.html');
  const { findChrome, launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED } = await import('../lib/cdp.mjs');
  const chromePath = findChrome({ playwright: true });
  if (!chromePath || typeof WebSocket === 'undefined') { t.skip('no Chrome'); return; }
  const c = await launchChrome(chromePath);
  try {
    const { send, on, close } = await connectCDP(c.wsUrl);
    const errors = []; on('Runtime.exceptionThrown', (p) => errors.push(p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text));
    const { sessionId } = await openPage(send, `file://${page}#tokens`);
    await waitForTrue(send, sessionId, FILE_PAGE_LOADED);
    const run = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true }, sessionId)).result.value;
    // A token's panel, from its row's arrow.
    assert.equal(await waitForTrue(send, sessionId, `!!document.querySelector('#tokens [data-detail]')`, { attempts: 200 }), true, 'the Tokens table has its rows');
    await run(`document.querySelector('#tokens [data-detail]').click()`);
    assert.equal(await waitForTrue(send, sessionId, `!!document.querySelector('#cc-tk-panel .cc-tk-detail .pg-inspect-head')`, { attempts: 100 }), true, 'the token\'s panel opens');
    const tk = await run(`(() => { const d = document.querySelector('#cc-tk-panel .cc-tk-detail'); return { tables: d.querySelectorAll('table').length, labels: [...d.querySelectorAll('.pg-inspect-head')].map((x) => x.textContent).slice(0, 3), modes: d.querySelectorAll('.cc-tk-vals').length }; })()`);
    assert.equal(tk.tables, 0, 'no table in a token\'s panel');
    assert.equal(tk.labels[0], 'Type'); assert.ok(tk.labels.includes('Values'));   // each part a card under its own name, as a row's panel is
    // A token the code has is titled by the code's own name, so no card says it again (the owner's, 15 December 2026).
    const named = await run(`(() => { const d = document.querySelector('#cc-tk-panel .cc-tk-detail'), row = document.querySelector('#tokens [data-detail]').closest('tr'); return { title: d.querySelector('.cc-panel-head h2').textContent, row: row.querySelector('.cc-tk-export').textContent }; })()`);
    assert.equal(named.title, named.row, 'the panel names it as its row does');
    assert.ok(tk.modes >= 1, 'a card for each mode, as the table has a column for each');
    // Every issue table on a component's page: each row's panel holds no table.
    await run(`location.hash = '#c-button'`);
    assert.equal(await waitForTrue(send, sessionId, `!!document.querySelector('#c-button tr.cc-row-open')`, { attempts: 200 }), true, 'the button has rows that open');
    const issues = await run(`(() => { const out = []; for (const tr of [...document.querySelectorAll('#c-button tr.cc-row-open')].slice(0, 12)) { tr.cells[0].click(); const d = document.querySelector((tr.hasAttribute('data-il-row') ? '#cc-il-panel' : '#cc-row-panel') + ' .cc-row-detail'); out.push(d ? d.querySelectorAll('table').length : -1); } return out; })()`);
    assert.ok(issues.length > 0 && issues.every((n) => n === 0), `no table in any row's panel: ${issues.join(', ')}`);
    assert.deepEqual(errors, []);
    close();
  } finally { c.kill(); }
});

// A component's Figma review findings: a Rules area on its own page, from the Rules page's Figma rules to fix, with who
// acts and the link to its node in Figma said once above the rows, never on each.
test('a component\'s Rules area lists the Figma rules it breaks, with no line above the table', async () => {
  const { readFileSync } = await import('node:fs');
  const read = (f) => readFileSync(new URL(`../templates/control-center/js/${f}`, import.meta.url), 'utf8');
  const tasks = read('30-its-accessibility.js'), page = read('33-a-component-the-build-went-through-with.js'), table = read('22-one-table-for-every-issue.js'), areas = read('27-changelog.js');
  assert.match(areas, /\['parity', 'Parity'\], \['rules', 'Rules'\]/);
  // Only Figma's rules that are to fix; one still to decide stays the team's question on the Rules page.
  assert.match(tasks, /if \(\(r\.side \|\| 'figma'\) !== 'figma' \|\| r\.status !== 'fix'\) return;/);
  // Shown only when a rule changes the component, as Products is: the Rules page's own table, filtered to it.
  assert.match(page, /\(a\[0\] !== 'rules' \|\| compRules\.length\)/);
  assert.match(page, /var compRules = RULES_PAGE \? RULES_PAGE\.of\(c\.name\) : \[\];/);
  assert.match(page, /RULES_PAGE\.tableHTML\(compRules\)/);
  // Where it is fixed, and the link to Figma, once above the table: never a column, and never on each row.
  assert.match(table, /Rules: \[\['Task nr', 'no'\], \['Rule', 'kind'\], \['What to do', 'todo'\], \['Status', 'status'\], \['Last checked', 'updated'\]\]/);
  assert.doesNotMatch(table.match(/todo: function \(r\) \{[^\n]*/)[0], /cc-todo-who/, 'What to do never says where it is fixed');
  // No line above the table repeating where it is fixed (the owner's, 16 November 2026): each rule's panel has See in Figma.
  assert.doesNotMatch(tasks + page, /rulesLead|breaks in Figma, each fixed there/);
  assert.match(tasks, /area: 'Rules', kind: r\.says, ruleArea: RULE_AREA\[r\.area\] \|\| capital\(r\.area\), figma: '', code: ''/, 'each row says its kind of rule, for the Rules page\'s Area filter');
});
