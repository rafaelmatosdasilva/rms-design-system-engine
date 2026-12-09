// Each finding on a product's page says whether the system has the answer (an error, and what to use) or has nothing
// for it (a gap, kept as a request). A team that decides a handoff from the findings, and never runs the prototype
// check, had to guess which was which, and its gaps never reached Requests.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { errorOrGap } from '../lib/error-or-gap.mjs';
import { editCheck, editCheckRun } from '../lib/edit-check.mjs';
import { gapsNow, PAGE_GAPS, notePageGaps } from '../lib/requests.mjs';
import { findingRecords } from '../lib/run-diff.mjs';
import { fixtureProject } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const demo = () => fixtureProject(join(ENGINE, 'test', 'fixtures', 'demo-ds'), 'errgap-');
const cfgOf = (dir) => JSON.parse(readFileSync(join(dir, 'ds-config.json'), 'utf8'));

test('the word each finding takes, from the words the checks write', () => {
  // The system's answer, named: an error, with what to use.
  assert.deepEqual(errorOrGap('#1B2433 is written by hand; use var(--text-primary) (or var(--chip-text))'), { ds: 'error', use: 'var(--text-primary)' });
  assert.deepEqual(errorOrGap('var(--brand) was renamed to var(--brand-primary) in the system: write var(--brand-primary)'), { ds: 'error', use: 'var(--brand-primary)' });
  assert.deepEqual(errorOrGap('var(--brnd) is not a declared CSS variable; the system has --brand'), { ds: 'error', use: '--brand' });
  assert.deepEqual(errorOrGap('ghost is not a value this prop takes; write tertiary'), { ds: 'error', use: 'tertiary' });
  assert.deepEqual(errorOrGap('<button> styled by hand is the system\'s Button; use the component'), { ds: 'error', use: 'Button' });
  assert.equal(errorOrGap('.my-card nearly copies the system\'s Card (9 of 11 declarations alike); a new component is a decision').use, 'Card');
  assert.deepEqual(errorOrGap('@media (min-width: 900px) is not a breakpoint of the design system; use md (768px) if it is the one meant, or ask the person', 'breakpoint'), { ds: 'error', use: 'md' });
  // The page's own fault, whatever the system holds.
  assert.equal(errorOrGap('eslint-disable switches a check off; fix what the check reports, or ask the person first', 'silencer').ds, 'error');
  // Near, not the same: said as such, never forced into one.
  assert.deepEqual(errorOrGap('ghost is not a value this prop takes; it takes primary, secondary'), { ds: 'unsure', use: 'one of primary, secondary' });
  assert.deepEqual(errorOrGap('#4caf51 is not a design-system colour; the nearest is var(--success) (#4caf50, ΔE 0.3): use it if it is the one meant, or ask the person'), { ds: 'unsure', use: 'var(--success)' });
  assert.deepEqual(errorOrGap('var(--mystery) is not a declared CSS variable'), { ds: 'unsure' });
  // Nothing in the system for it: a gap, and the need it is asked as.
  assert.deepEqual(errorOrGap('--success-background is a new token Figma has no variable for; use one of the system\'s tokens, or tell the person'), { ds: 'gap', gap: { kind: 'token', need: '--success-background' } });
  assert.deepEqual(errorOrGap('#7a00ff is not a design-system colour; use one of its colour tokens'), { ds: 'gap', gap: { kind: 'token', need: '#7a00ff' } });
  assert.deepEqual(errorOrGap('p-[13px] is outside the theme; 13px is not a design-system value'), { ds: 'gap', gap: { kind: 'token', need: '13px' } });
  // A finding the rules do not know is unsure, never guessed.
  assert.deepEqual(errorOrGap('something nobody wrote a rule for'), { ds: 'unsure' });
});

test('an edit check on a page: each finding with its word, the hook says which are gaps, and a gap is kept for Requests', async () => {
  const dir = demo();
  const file = join(dir, 'src', 'theme.css');
  const head = readFileSync(file, 'utf8');
  const event = { tool_name: 'Edit', tool_input: { file_path: file, old_string: ':root {', new_string: ':root {\n  --success-background: #4caf50;' } };
  writeFileSync(file, head.replace(':root {', ':root {\n  --success-background: #4caf50;'));
  const run = editCheckRun(event, { root: dir, cfg: cfgOf(dir), headOf: () => head });
  const gap = run.found.find((f) => /--success-background is a new token/.test(f.text));
  assert.deepEqual([gap.ds, gap.gap], ['gap', { kind: 'token', need: '--success-background' }]);
  const said = editCheck(event, { root: dir, cfg: cfgOf(dir), run });
  assert.match(said, /--success-background is a new token Figma has no variable for.* \(gap: the system has nothing for it\)/);
  assert.match(said, /kept as a request for the system's team \(rms-design-system-engine --requests\)\. Do not invent a value for a gap: tell the person\./);
  // Kept by page, and read with the prototypes' gaps, so Requests fills from it.
  assert.ok(existsSync(join(dir, PAGE_GAPS)));
  const now = await gapsNow(dir, cfgOf(dir));
  assert.deepEqual(now['src/theme.css'].map((g) => [g.kind, g.need]), [['token', '--success-background']]);
  // The value leaves the page: its gap leaves with it.
  notePageGaps(dir, 'src/theme.css', [], head);
  assert.equal((await gapsNow(dir, cfgOf(dir)))['src/theme.css'], undefined);
  // A page that is gone asks for nothing.
  notePageGaps(dir, 'src/gone.vue', [{ ds: 'gap', gap: { kind: 'token', need: '#123456' }, text: 'x' }], '');
  assert.equal((await gapsNow(dir, cfgOf(dir)))['src/gone.vue'], undefined);
  rmSync(dir, { recursive: true, force: true });
});

test('findings.json: a product\'s finding says its word; the system\'s own finding says none', () => {
  const [product, system] = findingRecords([
    '[7] No invented CSS variables :: ❌ apps/shop/Cart.vue:12 #1B2433 is written by hand; use var(--text-primary)',
    '[3] Token values :: ❌ --radius-md is 8px in Figma and 6px in the code',
  ], [], { productOf: (f) => (/apps\/shop/.test(f) ? 'shop' : null) });
  assert.deepEqual([product.product, product.ds, product.use], ['shop', 'error', 'var(--text-primary)']);
  assert.equal(system.ds, undefined);
});

// A component built from scratch copies none of the system's styles, so the near-copy check never sees it. Read from
// what the markup says it is for. The cases are the ones a team's review of generated pages turned up.
import { scratchFindings, systemFor, PURPOSES } from '../lib/scratch-built.mjs';

test('a component built from scratch is found by what it is for, and names the system\'s component and what it read', () => {
  const comps = ['Button', 'DataTable', 'TableCell', 'TableRow', 'SearchBar', 'Tabs', 'Tab', 'Switch', 'Accordion', 'Pagination', 'Modal'];
  const page = [
    '<div role="table" class="balances">',
    '  <div role="row"><span role="cell">12</span></div>',
    '</div>',
    '<input type="search" class="find">',
    '<div class="tabs" role="tablist"><button role="tab">A</button></div>',
    '<span role="switch" aria-checked="true"></span>',
    '<nav aria-label="Pagination">',
    '<details><summary>More</summary></details>',
    '<div role="dialog" aria-modal="true">',
    '<DataTable :rows="rows" />',
    '<ds-tabs></ds-tabs>',
    '<div class="card">plain</div>',
  ].join('\n');
  const all = new Set(page.split('\n').map((_, i) => i + 1));
  const got = scratchFindings(page, all, { components: comps }).map((f) => [f.line, f.component]);
  assert.deepEqual(got, [[1, 'DataTable'], [4, 'SearchBar'], [5, 'Tabs'], [6, 'Switch'], [7, 'Pagination'], [8, 'Accordion'], [9, 'Modal']]);
  const [table] = scratchFindings(page, new Set([1]), { components: comps });
  assert.match(table.text, /^<div> builds a table by hand \(read from role="table"\), and the system's DataTable is for that/);
  assert.deepEqual(errorOrGap(table.text), { ds: 'error', use: 'DataTable' });
  // Only the lines an edit added; nothing when the system has no component for it, or in the system's own file.
  assert.deepEqual(scratchFindings(page, new Set([2, 3]), { components: comps }), []);
  assert.deepEqual(scratchFindings(page, all, { components: ['Button'] }), []);
  assert.deepEqual(scratchFindings(page, all, { components: comps, ownFile: true }), []);
  // The whole, never one of its parts.
  assert.equal(systemFor(PURPOSES[0], ['TableCell', 'TableRow', 'DataTable']), 'DataTable');
  assert.equal(systemFor(PURPOSES[2], ['Tab', 'Tabs']), 'Tabs');
});

// A team that decides each handoff from the full run's findings.json found nothing there about its prototypes.
import { prototypeFindings, PROTOTYPE_CHECK } from '../lib/prototype-findings.mjs';
import { mkdirSync } from 'node:fs';

test('the full run\'s findings.json holds each prototype page\'s findings, under its product, each with its word', () => {
  const dir = demo();
  mkdirSync(join(dir, 'prototypes', 'Shop'), { recursive: true });
  writeFileSync(join(dir, 'prototypes', 'Shop', 'Cart.vue'), '<template>\n  <p style="color: #7a00ff">Hi</p>\n  <p style="color: #1b2433">x</p>\n</template>\n');
  const { pageLines, productOf } = prototypeFindings(dir, cfgOf(dir));
  const recs = findingRecords(pageLines.map((l) => l.line), [], { productOf });
  assert.deepEqual(recs.map((r) => [r.check, r.product, r.ds, r.use ?? r.gap?.need]), [
    [PROTOTYPE_CHECK, 'Shop', 'gap', '#7a00ff'],
    [PROTOTYPE_CHECK, 'Shop', 'error', 'var(--text-primary)'],
  ]);
  assert.deepEqual(prototypeFindings(dir, { ...cfgOf(dir), editCheck: false }).pageLines, []);
  rmSync(dir, { recursive: true, force: true });
});

// A team's composition rule written the other way round from neverCombineWith: a component that goes only inside others.
import { nestingFindings } from '../lib/edit-check.mjs';

test('a component the team places only inside others, put anywhere else, is found on the edit with where it is', () => {
  const comps = { Toolbar: {}, Card: {}, SearchBar: { onlyInside: ['Toolbar'] } };
  const page = '<div>\n  <SearchBar />\n  <Toolbar>\n    <div><SearchBar /></div>\n  </Toolbar>\n  <Card><SearchBar /></Card>\n</div>';
  assert.deepEqual(nestingFindings(page, comps).map((f) => [f.line, /on the page itself|inside Card/.exec(f.text)?.[0]]), [[2, 'on the page itself'], [6, 'inside Card']]);
  // Read from the authored contract on a real edit.
  const dir = demo();
  writeFileSync(join(dir, 'contract.authored.json'), JSON.stringify({ components: { Chip: { onlyInside: ['Button'] } } }));
  const file = join(dir, 'src', 'Page.jsx');
  const said = editCheck({ tool_name: 'Write', tool_input: { file_path: file, content: '<main>\n  <Chip label="a" />\n</main>\n' } }, { root: dir, cfg: cfgOf(dir), headOf: () => null });
  assert.match(said ?? '', /Chip goes only inside Button, by the team's rule, and here it is on the page itself/);
  rmSync(dir, { recursive: true, force: true });
});
