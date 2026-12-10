// The component a team names for a purpose, written under it in the authored contract and held on every edit: lists on
// one kind of page are a table, a value nobody can edit is text. The cases are the kinds a team's review of generated
// pages wrote down.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useForRules, useForFindings, appliesHere, PURPOSE_WORDS } from '../lib/use-for.mjs';
import { editFindings } from '../lib/edit-check.mjs';
import { steeringTruth } from '../lib/steering-check.mjs';
import { errorOrGap } from '../lib/error-or-gap.mjs';

const authored = { components: {
  Table: { useFor: [{ purpose: 'lists', on: 'Report', instead: ['List'] }] },
  StaticText: { useFor: ['a read-only value'] },
  Card: { useFor: [{ purpose: 'a carousel' }] },   // not a purpose the engine reads: left out, never guessed
} };
const lines = (t) => new Set(t.split('\n').map((_, i) => i + 1));

test('the rules a team wrote, each purpose as people say it, and an unknown one left out', () => {
  assert.deepEqual(useForRules(authored), [
    { component: 'Table', purpose: 'list', on: 'Report', instead: ['List'] },
    { component: 'StaticText', purpose: 'read-only value', on: null, instead: [] },
  ]);
  assert.ok(PURPOSE_WORDS.includes('table') && PURPOSE_WORDS.includes('list') && PURPOSE_WORDS.includes('read-only value'));
});

test('a rule for one kind of page holds where the path or a component the page uses says that kind', () => {
  const [table] = useForRules(authored);
  assert.equal(appliesHere(table, '<div />', 'prototypes/report/Balances.vue'), true);
  assert.equal(appliesHere(table, '<ReportTemplate>\n</ReportTemplate>', 'prototypes/Balances.vue'), true);
  assert.equal(appliesHere(table, '<report-page></report-page>', 'x.html'), true);
  assert.equal(appliesHere(table, '<EditTemplate>\n<div class="report"></div>', 'prototypes/Edit.vue'), false, 'a class is not a kind of page');
});

test('a list on a Report page, built by hand or with the component the rule replaces, and a read-only value in a field', () => {
  const page = [
    '<ReportTemplate>',
    '<ul class="moves">',
    '<List :items="moves" />',
    '<TextField label="IBAN" readonly value="PT50" />',
    '<TextField label="Name" disabled />',
    '<Table :rows="moves" />',
    '<StaticText label="Holder" value="Acme" />',
    '<TextField :readonly="locked" />',
    '</ReportTemplate>',
  ].join('\n');
  const found = useForFindings(page, lines(page), useForRules(authored), { file: 'prototypes/Balances.vue' });
  assert.deepEqual(found.map((f) => [f.line, f.component]), [[2, 'Table'], [3, 'Table'], [4, 'StaticText']]);
  assert.match(found[0].text, /^<ul> builds a list by hand, and the team's rule makes Table the component for a list on Report pages; use Table/);
  assert.match(found[1].text, /^<List> is used for a list, and the team's rule makes Table/);
  assert.match(found[2].text, /^<TextField> shows a read-only value in a field \(read from readonly\), and the team's rule makes StaticText the component for a read-only value; use StaticText/);
  // Each is the page's error, with what to use.
  assert.deepEqual(errorOrGap(found[0].text, 'use-for'), { ds: 'error', use: 'Table' });
  // Only the lines an edit added, and nothing in the system's own component file.
  assert.deepEqual(useForFindings(page, new Set([5, 6]), useForRules(authored), { file: 'prototypes/Balances.vue' }), []);
  assert.deepEqual(useForFindings(page, lines(page), useForRules(authored), { file: 'src/List.vue', ownFile: true }), []);
  // Off a Report page, the list rule does not hold, and the read-only one still does.
  const edit = page.replace(/Report/g, 'Edit');
  assert.deepEqual(useForFindings(edit, lines(edit), useForRules(authored), { file: 'prototypes/Form.vue' }).map((f) => f.component), ['StaticText']);
});

test('read-only as each framework writes it', () => {
  const rules = useForRules({ components: { StaticText: { useFor: ['read-only value'] } } });
  for (const tag of ['<input value="x" readonly>', '<TextField :readonly="true" />', '<app-field [readonly]="true"></app-field>', '<TextField readOnly={true} />', '<acme-field readonly></acme-field>', '<div role="textbox" aria-readonly="true"></div>']) {
    assert.equal(useForFindings(tag, new Set([1]), rules).length, 1, tag);
  }
  for (const tag of ['<TextField :readonly="locked" />', '<input disabled value="x">', '<StaticText readonly />']) assert.equal(useForFindings(tag, new Set([1]), rules).length, 0, tag);
});

test('in the edit check, the team\'s rule answers its purpose, and the guess by name does not', () => {
  const truth = steeringTruth({ catalog: { components: { DataTable: { props: {} }, Table: { props: {} }, List: { props: {} } } }, cssVars: [] });
  const page = '<ReportTemplate>\n<table class="moves">\n</table>\n</ReportTemplate>';
  const ctx = { truth, tokenByValue: new Map() };
  const guess = editFindings([page.split('\n')[1]], page, ctx, { file: 'prototypes/Balances.vue' }).filter((f) => f.kind === 'scratch' || f.kind === 'use-for');
  assert.deepEqual(guess.map((f) => [f.kind, f.component]), [['scratch', 'Table']]);
  // A team that keeps tables for Report pages names Table, and the purpose is theirs.
  const rules = useForRules({ components: { DataTable: { useFor: [{ purpose: 'table', on: 'Report' }] } } });
  const ruled = editFindings([page.split('\n')[1]], page, { ...ctx, useFor: rules }, { file: 'prototypes/Balances.vue' }).filter((f) => f.kind === 'scratch' || f.kind === 'use-for');
  assert.deepEqual(ruled.map((f) => [f.kind, f.component]), [['use-for', 'DataTable']]);
});
