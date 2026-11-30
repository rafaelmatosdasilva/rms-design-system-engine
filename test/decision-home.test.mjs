// Each decision made through the engine is saved as a decision record in the team's intent layer: one file each,
// never edited, superseded by a newer record when it changes, read back as a chain, and read once by the decisions log.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync, existsSync } from 'node:fs';
import { tempDir } from './helpers.mjs';
import { join } from 'node:path';
import { recordsHome, saveDecision, savedRecords } from '../lib/decision-home.mjs';
import { readRecords, recordChains } from '../lib/decision-records.mjs';
import { recordKept, dropKept } from '../lib/kept.mjs';
import { decideRequest } from '../lib/requests.mjs';
import { decide } from '../lib/intent-proposals.mjs';
import { recordSignOff } from '../lib/sign-off.mjs';
import { recordCheck, removeCheck } from '../lib/checked.mjs';
import { gatherDecisions } from '../lib/decisions.mjs';
import { projectPath } from '../lib/names.mjs';

const project = (cfg = {}) => { const d = tempDir('dse-home-'); writeFileSync(join(d, 'ds-config.json'), JSON.stringify(cfg)); return d; };
const files = (d, dir = 'docs/decisions') => { try { return readdirSync(join(d, dir)).sort(); } catch { return []; } };

test('the records go where the team keeps them: the folder it named, one that has records, its intent layer, else docs/decisions', () => {
  const a = project({ decisionRecords: { dir: 'notes/adr' } });
  assert.equal(recordsHome(a), 'notes/adr');
  const b = project(); mkdirSync(join(b, 'docs', 'adr'), { recursive: true });
  assert.equal(recordsHome(b), 'docs/adr');
  const c = project({ intentLayer: 'guidance' }); mkdirSync(join(c, 'guidance'), { recursive: true });
  assert.equal(recordsHome(c), 'guidance/decisions', 'with forward slashes on every system, as it is committed');
  assert.equal(recordsHome(project({ intentLayer: 'https://gitlab.example.com/acme/guidance' })), 'docs/decisions', 'an intent layer kept elsewhere is never written from here');
  for (const d of [a, b, c]) rmSync(d, { recursive: true, force: true });
});

test('a kept difference is a record in the intent layer, pointed at from the engine\'s file, and read once', () => {
  const d = project();
  const [e] = recordKept(d, [{ check: 'Token values', what: 'chip radius 8 vs 6', component: 'acmeChip' }], { reason: 'the rounder chip tested better with people on small screens', by: 'Design lead', truth: 'code', at: '2026-11-29T10:00:00Z' });
  assert.equal(e.record, 'docs/decisions/0001-acmechip-keeps-the-code-s-chip-radius-8-vs-6.md');
  const text = readFileSync(join(d, e.record), 'utf8');
  assert.match(text, /^# acmeChip keeps the code's chip radius 8 vs 6\n\nStatus: accepted\nDate: 2026-11-29\nDecided by: Design lead\nKind: Exception\nAbout: acmeChip\n/);
  assert.match(text, /## Decision\n\nToken values: chip radius 8 vs 6\n\nRuled out: Figma's value\n\n## Context\n\nthe rounder chip tested better/);
  assert.match(text, /Saved by rms-design-system-engine from the kept differences \(key: kept:/);
  const view = gatherDecisions(d);
  const kept = view.all.filter((x) => x.kind === 'kept');
  assert.equal(kept.length, 1);
  assert.equal(kept[0].savedIn, e.record);
  assert.equal(view.all.filter((x) => x.kind === 'record').length, 0, 'the record is the same decision, never read a second time');
  rmSync(d, { recursive: true, force: true });
});

test('a decision changed is a new record that supersedes the last, never an edit, and one taken back says so', () => {
  const d = project();
  const f = [{ check: 'Token values', what: 'chip radius 8 vs 6', component: 'acmeChip' }];
  const [first] = recordKept(d, f, { reason: 'the rounder chip tested better on small screens', by: 'Design lead', truth: 'code' });
  const was = readFileSync(join(d, first.record), 'utf8');
  const [second] = recordKept(d, f, { reason: 'the brand moved to rounder corners for every control', by: 'Design lead', truth: 'code' });
  assert.notEqual(second.record, first.record);
  assert.equal(readFileSync(join(d, first.record), 'utf8'), was, 'the first record is as it was');
  assert.match(readFileSync(join(d, second.record), 'utf8'), /^Supersedes: \[0001-acmechip-keeps-the-code-s-chip-radius-8-vs-6\]\(0001-acmechip-keeps-the-code-s-chip-radius-8-vs-6\.md\)$/m);
  dropKept(d, () => true);
  const all = files(d);
  assert.equal(all.length, 3);
  assert.match(readFileSync(join(d, 'docs/decisions', all[2]), 'utf8'), /^# Taken back: acmeChip keeps chip radius 8 vs 6\n\nStatus: deprecated/);
  const read = readRecords(d, {}, { home: 'docs/decisions' });
  assert.deepEqual(recordChains(read.records).map((c) => `${c.from.slice(0, 4)}>${c.to.slice(0, 4)}`), ['0001>0002', '0002>0003'], 'read back as a chain');
  rmSync(d, { recursive: true, force: true });
});

test('an answered proposal, a decided request, a sign-off and a check by hand are each a record too', () => {
  const d = project();
  decide(d, ['acmeChip:size-large'], 'no', { 'acmeChip:size-large': { proposal: 'Add a Large size' } }, { by: 'Design lead', said: 'no screen needs it' });
  decideRequest(d, 'token|a success colour', 'out', { why: 'status colours come from the brand team', by: 'Design lead' });
  recordSignOff(d, { what: 'acmeTile', by: 'QA', author: { kind: 'person', name: 'A developer' }, reviewer: { kind: 'person', name: 'QA' }, component: 'acmeTile' });
  recordCheck(d, { component: 'acmeChip', sc: '1.3.3', by: 'QA', using: 'Chrome · VoiceOver', signature: 'x' });
  const titles = files(d).map((f) => readFileSync(join(d, 'docs/decisions', f), 'utf8').split('\n')[0]);
  assert.deepEqual(titles, ['# Declined: Add a Large size', '# a success colour stays out of the system', '# AcmeTile added to the system', '# acmeChip meets 1.3.3, checked by hand']);
  assert.match(readFileSync(join(d, 'docs/decisions', files(d)[0]), 'utf8'), /Kind: Ruled out[\s\S]*Ruled out: Add a Large size/);
  const view = gatherDecisions(d);
  for (const kind of ['answered', 'request', 'signed', 'checked']) assert.ok(view.all.find((x) => x.kind === kind)?.savedIn?.startsWith('docs/decisions/'), `${kind} says where it is saved`);
  assert.ok(view.all.some((x) => x.kind === 'checked' && /1\.3\.3/.test(x.what)), 'a check made by hand reaches the decisions, as it never did before');
  removeCheck(d, 'acmeChip', '1.3.3');
  assert.match(readFileSync(join(d, 'docs/decisions', files(d).at(-1)), 'utf8'), /^# Taken back: acmeChip meets 1\.3\.3, checked by hand/);
  rmSync(d, { recursive: true, force: true });
});

test('once the engine\'s file is gone, the records are the decisions, each with its kind', () => {
  const d = project();
  recordKept(d, [{ check: 'Token values', what: 'chip radius 8 vs 6', component: 'acmeChip' }], { reason: 'the rounder chip tested better on small screens', by: 'Design lead', truth: 'code' });
  rmSync(join(d, projectPath(d, 'kept')));
  assert.ok(!existsSync(join(d, projectPath(d, 'kept'))));
  const view = gatherDecisions(d);
  const r = view.all.filter((x) => x.kind === 'record');
  assert.equal(r.length, 1);
  assert.equal(r[0].reads, 'exception');
  assert.equal(r[0].by, 'Design lead');
  assert.equal(savedRecords(d).length, 1);
  rmSync(d, { recursive: true, force: true });
});

test('a record the team wrote is never taken for one the engine saved', () => {
  const d = project();
  mkdirSync(join(d, 'docs', 'decisions'), { recursive: true });
  writeFileSync(join(d, 'docs', 'decisions', '0001-use-tokens.md'), '# Use tokens for every colour\n\nStatus: accepted\n\n## Decision\n\nEvery colour is a token.\n');
  const r = saveDecision(d, { source: 'request', key: 'token|x', title: 'x stays out of the system', chosen: 'x' });
  assert.equal(r.file, 'docs/decisions/0002-x-stays-out-of-the-system.md', 'numbered after the team\'s own');
  assert.equal(savedRecords(d).length, 1);
  assert.ok(gatherDecisions(d).all.some((x) => x.kind === 'record' && x.what === 'Use tokens for every colour'));
  rmSync(d, { recursive: true, force: true });
});
