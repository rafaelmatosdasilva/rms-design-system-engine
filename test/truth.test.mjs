// Which source is right (truth.mjs): one choice for the whole system, the team's own when it wrote one, else worked out
// from what says which side was copied from which, else Figma by default. Nobody is asked. Every difference between
// Figma and the code then says which side changes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, rmSync, mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { fixtureProject, budget } from './helpers.mjs';
import { truthOf, rightSide, kindOf, truthLine, truthSaid, TRUTHS, fromEvidence, sideOf, TRUTH_FROM_EVIDENCE } from '../lib/truth.mjs';
import { plainAction, differencesMarkdown } from '../lib/run-diff.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));

test('the choice is figma, code, split or docs; with none written and nothing worked out, Figma by default, said so, and nothing asked', () => {
  const none = mkdtempSync(join(tmpdir(), 'truth-none-'));
  assert.deepEqual(TRUTHS, ['figma', 'code', 'split', 'docs']);
  assert.deepEqual(truthOf({}, { root: none }), { truth: 'figma', decided: false, why: null });
  assert.deepEqual(truthOf({ truth: 'Code' }, { root: none }), { truth: 'code', decided: true });
  assert.equal(truthOf({ truth: 'whatever' }, { root: none }).decided, false);
  assert.match(truthSaid(truthOf({}, { root: none })), /the engine's default/);
  const line = truthLine(truthOf({}, { root: none }));
  assert.match(line, /Which one is right: Figma, the engine's default/);
  assert.doesNotMatch(line, /\?|your team|say "/i, 'never a question');
  assert.equal(truthLine(truthOf({ truth: 'split' }, { root: none })), null);
  rmSync(none, { recursive: true, force: true });
});

test('worked out only from what says who copied whom: enough facts, most of them one way', () => {
  const fs = (code, figma) => ({ counts: { code, figma, unknown: 3, older: 40 } });
  const r = (n, copy) => Array.from({ length: n }, (_, i) => ({ token: `t${i}`, copy }));
  assert.equal(sideOf({ code: 4, figma: 0 }), null, 'too few facts');
  assert.equal(sideOf({ code: 6, figma: 2 }), 'code');
  assert.equal(sideOf({ code: 5, figma: 3 }), null, 'not three to one');
  assert.deepEqual([fromEvidence({ firstSeen: fs(9, 1) }).truth, fromEvidence({ firstSeen: fs(9, 1) }).clear], ['code', true]);
  assert.deepEqual([fromEvidence({ firstSeen: fs(1, 9) }).truth, fromEvidence({ firstSeen: fs(1, 9) }).clear], ['figma', true]);
  const split = fromEvidence({ firstSeen: fs(1, 9), rounded: r(30, 'figma') });
  assert.deepEqual([split.truth, split.clear], ['split', true], 'Figma had the components first, and rounded the code\'s values');
  assert.match(split.why, /1 of 10 components dated on both sides were in the code first, 9 in Figma first; 30 of 30 rounded token values are Figma's copies of the code's/);
  const mixed = fromEvidence({ firstSeen: fs(9, 1), rounded: r(30, 'code') });
  assert.deepEqual([mixed.truth, mixed.clear], ['figma', false], 'the code\'s names and Figma\'s values: no setting says that');
  const nothing = fromEvidence({});
  assert.deepEqual([nothing.truth, nothing.clear], ['figma', false]);
  assert.match(nothing.why, /nothing read yet says which side was copied from which/);
  assert.equal(fromEvidence({ firstSeen: fs(0, 0) }).clear, false, '"older than the record" and "cannot tell" say nothing');
});

test('what the audit worked out is read back for the whole run, and a team\'s own choice comes first', () => {
  const dir = mkdtempSync(join(tmpdir(), 'truth-kept-'));
  mkdirSync(dirname(join(dir, TRUTH_FROM_EVIDENCE)), { recursive: true });
  writeFileSync(join(dir, TRUTH_FROM_EVIDENCE), JSON.stringify({ truth: 'code', clear: true, why: '9 of 10 components dated on both sides were in the code first, 1 in Figma first' }));
  const t = truthOf({}, { root: dir });
  assert.deepEqual(t, { truth: 'code', decided: true, evidence: true, why: '9 of 10 components dated on both sides were in the code first, 1 in Figma first' });
  assert.match(truthLine(t), /^⚖️ Which one is right: the code is right; Figma follows, worked out from what the audit reads \(9 of 10/);
  assert.match(truthSaid(t), /worked out from what the audit reads/);
  assert.deepEqual(truthOf({ truth: 'figma' }, { root: dir }), { truth: 'figma', decided: true });
  const measured = 'chip › label padding (left/right): Figma 16, rendered 12 → set it to 16';
  assert.match(plainAction(measured, 'chip', { truth: t }).todo, /The code is right here, from what the audit reads\.$/);
  writeFileSync(join(dir, TRUTH_FROM_EVIDENCE), JSON.stringify({ truth: 'figma', clear: false, why: 'nothing read yet says which side was copied from which' }));
  assert.deepEqual(truthOf({}, { root: dir }), { truth: 'figma', decided: false, why: 'nothing read yet says which side was copied from which' });
  writeFileSync(join(dir, TRUTH_FROM_EVIDENCE), JSON.stringify({ truth: 'docs', clear: true }));
  assert.equal(truthOf({}, { root: dir }).decided, false, 'the docs are only ever the team\'s word');
  rmSync(dir, { recursive: true, force: true });
});

test('split: Figma for names and structure, the code for values and behaviour', () => {
  assert.equal(kindOf('chip/Size: the code names it "size"'), 'name');
  assert.equal(kindOf('cardTile › label padding (left/right): Figma 16, rendered 12'), 'value');
  assert.equal(kindOf('All states are built: chip has no pressed state'), 'behaviour');
  assert.equal(rightSide('split', 'name'), 'figma');
  assert.equal(rightSide('split', 'structure'), 'figma');
  assert.equal(rightSide('split', 'value'), 'code');
  assert.equal(rightSide('split', 'behaviour'), 'code');
  for (const k of ['name', 'value']) { assert.equal(rightSide('figma', k), 'figma'); assert.equal(rightSide('code', k), 'code'); assert.equal(rightSide('docs', k), 'docs'); }
});

test('once chosen, each difference goes to the side that is wrong, whatever moved, and accessibility still decides its own', () => {
  const measured = 'cardTile › label padding (left/right): Figma 16, rendered 12 → set it to 16';
  assert.equal(plainAction(measured, 'cardTile').who, 'code', 'unchosen: as always, Figma leads');
  const code = plainAction(measured, 'cardTile', { truth: { truth: 'code', decided: true } });
  assert.equal(code.who, 'figma');
  assert.match(code.todo, /^In Figma, set cardTile's label's padding on the left and right to 12, as the code has it\. The code is right here, as your team chose\.$/);
  assert.equal(plainAction(measured, 'cardTile', { truth: { truth: 'split', decided: true } }).who, 'figma');
  assert.equal(plainAction(`${measured} [code moved, Figma is behind]`, 'cardTile', { truth: { truth: 'figma', decided: true } }).who, 'code', 'Figma chosen: the code changes even though it moved');
  assert.equal(plainAction('chip/Size: the code names it "size"', 'chip', { truth: { truth: 'split', decided: true }, check: 'Component props match Figma' }).who, 'code');
  assert.match(plainAction(measured, 'cardTile', { truth: { truth: 'docs', decided: true } }).todo, /Check what the docs say/);
  const contrast = 'chip label: 3.1:1 (needs 4.5:1)';
  assert.deepEqual(plainAction(contrast, 'chip', { truth: { truth: 'code', decided: true } }), plainAction(contrast, 'chip'));
});

test('the differences list says which one is right and why, never asking', () => {
  const d = { total: 1, fresh: 0, groups: [{ component: 'chip', items: [{ check: 'Token values', what: 'radii/chip' }] }] };
  const md = differencesMarkdown(d, { truth: { truth: 'figma', decided: false, why: 'nothing read yet says which side was copied from which' } });
  assert.match(md, /Which one is right: Figma is right; the code follows \(the engine's default: what the audit reads does not point one way\) \(nothing read yet says which side was copied from which\)\./);
  assert.doesNotMatch(md, /Your team says|--truth/);
  assert.match(differencesMarkdown(d, { truth: { truth: 'split', decided: true } }), /Which one is right: Figma is right about names and structure, the code about values and behaviour\.\n/);
});

test('--truth saves the team\'s answer in ds-config.json, and refuses one that is not a choice', { timeout: budget(60000) }, () => {
  const dir = fixtureProject(join(ENGINE, 'test', 'fixtures', 'demo-ds'), 'truth-');
  const run = (...a) => spawnSync(process.execPath, [join(ENGINE, 'audit.mjs'), ...a], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1', DESIGN_SYSTEM_ENGINE_NO_AUTO_UPDATE: '1' } });
  const bad = run('--truth', 'design');
  assert.equal(bad.status, 2); assert.match(bad.stdout, /--truth is figma, code, split, docs/);
  const ok = run('--truth', 'split');
  assert.equal(ok.status, 0, ok.stdout + ok.stderr);
  assert.match(ok.stdout, /Saved: Figma is right about names and structure, the code about values and behaviour/);
  assert.equal(JSON.parse(readFileSync(join(dir, 'ds-config.json'), 'utf8')).truth, 'split');
  assert.match(run('--truth').stdout, /Which one is right: Figma is right about names and structure/);
});

test('a request reaches them in plain words: a first look needs no setup, and the team\'s answer is saved as said', async () => {
  const { route } = await import('../lib/route.mjs');
  const look = route('look at my design system without changing anything', { hasConfig: false });
  assert.equal(look.run[0], 'rms-design-system-engine --look', 'no setup first: the look sets up a copy of its own');
  assert.match(route('primeira análise sem mexer em nada', { hasConfig: false }).run[0], /--look$/);
  assert.match(route("first look, read only: https://www.figma.com/design/abc123/Acme", { hasConfig: false }).run[0], /--look --figma-url='https:\/\/www\.figma\.com\/design\/abc123\/Acme'$/);
  assert.equal(route('the code is right').run[0], 'rms-design-system-engine --truth code');
  assert.equal(route('Figma wins').run[0], 'rms-design-system-engine --truth figma');
  assert.equal(route('split').run[0], 'rms-design-system-engine --truth split');
  assert.equal(route('the docs are the source of truth').run[0], 'rms-design-system-engine --truth docs');
  const unsure = route('which one is the source of truth?');
  assert.match(unsure.run[0], /--truth$/, 'the side the engine took is said, and the person is never asked');
  assert.equal(unsure.ask, undefined);
  assert.match(route('keep the chip radius on purpose because brand').run[0], /--keep/);
});
