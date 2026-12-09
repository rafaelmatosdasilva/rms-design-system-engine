// What the edit check finds on each file, kept as data: a team's tooling builds its list of what the system lacks, and
// decides a handoff, from records rather than from the words the hook printed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, rmSync, mkdtempSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { editCheckRun } from '../lib/edit-check.mjs';
import { EDIT_FINDINGS, noteEditFindings, editFindingsNow } from '../lib/edit-findings.mjs';
import { fixtureProject } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const cfgOf = (dir) => JSON.parse(readFileSync(join(dir, 'ds-config.json'), 'utf8'));

test('an edit check keeps each finding with its file, line, kind, words, and whether it is an error, a gap or unsure', () => {
  const dir = fixtureProject(join(ENGINE, 'test', 'fixtures', 'demo-ds'), 'editdata-');
  const file = join(dir, 'src', 'theme.css');
  const head = readFileSync(file, 'utf8');
  const event = { tool_name: 'Edit', tool_input: { file_path: file, old_string: ':root {', new_string: ':root {\n  --success-background: #4caf50;' } };
  writeFileSync(file, head.replace(':root {', ':root {\n  --success-background: #4caf50;'));
  const run = editCheckRun(event, { root: dir, cfg: cfgOf(dir), headOf: () => head });
  const kept = JSON.parse(readFileSync(join(dir, EDIT_FINDINGS), 'utf8')).byFile['src/theme.css'];
  assert.equal(kept.findings.length, run.found.length);
  const gap = kept.findings.find((f) => /--success-background is a new token/.test(f.text));
  assert.equal(gap.ds, 'gap');
  assert.deepEqual(gap.gap, { kind: 'token', need: '--success-background' });
  assert.equal(gap.source, '--success-background: #4caf50;');
  assert.ok(gap.id && gap.kind && gap.line && gap.at && kept.at);
  rmSync(dir, { recursive: true, force: true });
});

test('a file\'s list is what stands in it now: a fixed line leaves, a moved one follows, one found again keeps its first time', () => {
  const dir = mkdtempSync(join(tmpdir(), 'editdata-'));
  mkdirSync(join(dir, 'src'));
  writeFileSync(join(dir, 'src', 'Page.vue'), '');
  const page = ['<template>', '  <p style="color: #7a00ff">Hi</p>', '  <ul class="moves"></ul>', '</template>'];
  const f1 = { line: 2, kind: 'raw-value', text: '#7a00ff is not a design-system colour; use one of its colour tokens', ds: 'gap', gap: { kind: 'token', need: '#7a00ff' } };
  const f2 = { line: 3, kind: 'use-for', component: 'Table', text: '<ul> builds a list by hand, and the team\'s rule makes Table the component for a list', ds: 'error', use: 'Table' };
  noteEditFindings(dir, 'src/Page.vue', [f1, f2], page.join('\n'), { at: '2026-12-09T10:00:00Z' });
  let now = editFindingsNow(dir).byFile['src/Page.vue'].findings;
  assert.deepEqual(now.map((f) => [f.line, f.ds, f.use ?? f.gap?.need, f.component ?? null]), [[2, 'gap', '#7a00ff', null], [3, 'error', 'Table', 'Table']]);
  // A line added above: the next check reads only that line and finds nothing on it. Both findings stay, one line down.
  const moved = ['<template>', '  <h1>Balances</h1>', ...page.slice(1)];
  noteEditFindings(dir, 'src/Page.vue', [], moved.join('\n'), { at: '2026-12-09T11:00:00Z' });
  now = editFindingsNow(dir).byFile['src/Page.vue'].findings;
  assert.deepEqual(now.map((f) => [f.line, f.at]), [[3, '2026-12-09T10:00:00Z'], [4, '2026-12-09T10:00:00Z']]);
  // The colour fixed and the list found again on its line: one leaves, the other keeps when it was first found.
  const fixed = moved.map((l) => l.replace('#7a00ff', 'var(--text-accent)'));
  noteEditFindings(dir, 'src/Page.vue', [{ ...f2, line: 4 }], fixed.join('\n'), { at: '2026-12-09T12:00:00Z' });
  now = editFindingsNow(dir).byFile['src/Page.vue'].findings;
  assert.deepEqual(now.map((f) => [f.line, f.kind, f.at]), [[4, 'use-for', '2026-12-09T10:00:00Z']]);
  // Nothing left in it: the file leaves the list. A file that is gone is not read back.
  noteEditFindings(dir, 'src/Page.vue', [], fixed.join('\n').replace('<ul class="moves"></ul>', '<Table />'));
  assert.equal(editFindingsNow(dir).byFile['src/Page.vue'], undefined);
  noteEditFindings(dir, 'src/Gone.vue', [f1], page.join('\n'));
  assert.equal(editFindingsNow(dir).byFile['src/Gone.vue'], undefined);
  rmSync(dir, { recursive: true, force: true });
});
