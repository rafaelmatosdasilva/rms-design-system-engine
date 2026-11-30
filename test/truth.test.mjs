// Which source is right (truth.mjs): one choice for the whole system, Figma assumed until the team makes it, and every
// difference between Figma and the code then says which side changes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, rmSync, mkdtempSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { fixtureProject, budget } from './helpers.mjs';
import { truthOf, rightSide, kindOf, truthLine, truthSaid, TRUTHS } from '../lib/truth.mjs';
import { plainAction, differencesMarkdown } from '../lib/run-diff.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));

test('the choice is figma, code, split or docs, and Figma is assumed, said as assumed, until the team makes it', () => {
  assert.deepEqual(TRUTHS, ['figma', 'code', 'split', 'docs']);
  assert.deepEqual(truthOf({}), { truth: 'figma', decided: false });
  assert.deepEqual(truthOf({ truth: 'Code' }), { truth: 'code', decided: true });
  assert.deepEqual(truthOf({ truth: 'whatever' }), { truth: 'figma', decided: false });
  assert.match(truthSaid(truthOf({})), /assumed/);
  assert.match(truthLine(truthOf({})), /Which one is right when Figma, the code and the docs disagree/);
  assert.equal(truthLine(truthOf({ truth: 'split' })), null);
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

test('the differences list says which one is right, and asks while nobody has said', () => {
  const d = { total: 1, fresh: 0, groups: [{ component: 'chip', items: [{ check: 'Token values', what: 'radii/chip' }] }] };
  assert.match(differencesMarkdown(d, { truth: truthOf({}) }), /Which one is right: Figma is right; the code follows \(assumed: the team has not chosen yet\)\. Your team says which/);
  assert.match(differencesMarkdown(d, { truth: truthOf({ truth: 'split' }) }), /Which one is right: Figma is right about names and structure, the code about values and behaviour\.\n/);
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
  assert.match(unsure.run[0], /--truth <figma\|code\|split\|docs>$/);
  assert.ok(unsure.ask);
  assert.match(route('keep the chip radius on purpose because brand').run[0], /--keep/);
});
