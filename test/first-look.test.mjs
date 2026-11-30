// A first run that only reads (first-look.mjs): the engine runs on a copy of the project, outside it, and the project is
// left exactly as it was, byte for byte, even with no setup in it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, lstatSync, rmSync, existsSync, writeFileSync } from 'node:fs';
import { join, dirname, basename, relative, sep } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { fixtureProject, bareEnv, tempDir, budget } from './helpers.mjs';
import { fingerprint, changedFiles, lookDir, lookReport } from '../lib/first-look.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const FIXTURE = join(ENGINE, 'test', 'fixtures', 'demo-ds');

const bytes = (root) => {
  const out = new Map();
  const walk = (d) => { for (const n of readdirSync(d)) { const p = join(d, n), s = lstatSync(p); if (s.isDirectory()) walk(p); else out.set(relative(root, p).split(sep).join('/'), readFileSync(p).toString('base64')); } };
  walk(root);
  return out;
};

test('a fingerprint says which files changed, came or went', () => {
  const dir = tempDir('look-fp-');
  writeFileSync(join(dir, 'a.txt'), 'a'); writeFileSync(join(dir, 'b.txt'), 'b');
  const before = fingerprint(dir);
  writeFileSync(join(dir, 'a.txt'), 'changed'); rmSync(join(dir, 'b.txt')); writeFileSync(join(dir, 'c.txt'), 'c');
  assert.deepEqual(changedFiles(before, fingerprint(dir)), ['a.txt', 'b.txt', 'c.txt']);
  assert.deepEqual(changedFiles(before, before), []);
});

// Named as the engine names them (path.join), never with forward slashes written in: lookDir returns a path the engine
// opens rather than one it prints, so on Windows it is `\tmp\looks\acme-...` and a pattern of slashes never matched it.
test("the look's folder is outside the project, one per project", () => {
  const looks = join(sep, 'tmp', 'looks');
  const env = { DESIGN_SYSTEM_ENGINE_LOOK_DIR: looks };
  const mine = lookDir(join(sep, 'work', 'acme'), env);
  assert.equal(dirname(mine), looks, 'under the folder it was given, and so outside the project');
  assert.match(basename(mine), /^acme-[0-9a-f]{8}$/, 'the project folder, with a fingerprint of where it is');
  assert.notEqual(mine, lookDir(join(sep, 'other', 'acme'), env), 'two projects of the same name are two folders');
});

test('the report counts the disagreements by source and says who changes, Figma assumed until the team chooses', () => {
  const records = [
    { check: 'Component props match Figma', component: 'chip', evidence: 'chip/Size: the code names it "size" (letter case S → s) (src/Chip.jsx)', verdict: 'fails', difference: true },
    { check: 'Token values', component: null, evidence: '[sizing/-] radii/chip → --radii-chip', verdict: 'fails', difference: true },
    { check: 'Docs tell the truth', component: 'chip', evidence: 'chip page names --chip-old, which no token is', verdict: 'advisory', difference: true },
    { check: 'Data is up to date', component: null, evidence: 'figma snapshot is 40 days old', verdict: 'fails', difference: false },
  ];
  const r = lookReport(records, { project: 'acme', sources: { figma: true, code: true, docs: true } });
  const text = r.lines.join('\n');
  assert.match(text, /3 places where the sources already disagree/);
  assert.match(text, /Figma and the code: 2 · the docs and the others: 1/);
  assert.match(text, /with Figma assumed right until your team chooses/);
  assert.match(text, /Your team says which one is right once/);
  assert.match(r.markdown, /Which one is right: Figma is right; the code follows \(assumed/);
  const split = lookReport(records, { project: 'acme', sources: { figma: true, code: true }, truth: { truth: 'split', decided: true } }).lines.join('\n');
  assert.doesNotMatch(split, /Your team says which one is right once/);
  assert.match(split, /Not read: the docs/);
});

test('a project with no setup is looked at on a copy, and every file in it is left byte for byte as it was', { timeout: budget(600000) }, () => {
  const dir = fixtureProject(FIXTURE, 'look-');
  rmSync(join(dir, 'ds-config.json'));
  const before = bytes(dir);
  const looks = tempDir('looks-');
  const r = spawnSync(process.execPath, [join(ENGINE, 'audit.mjs'), '--look'], { cwd: dir, encoding: 'utf8', env: { ...bareEnv(), NO_COLOR: '1', CI: '1', DESIGN_SYSTEM_ENGINE_LOOK_DIR: looks }, timeout: 600000 });
  const out = (r.stdout ?? '') + (r.stderr ?? '');
  assert.equal(r.status, 0, out.slice(-3000));
  assert.match(out, /Setting the copy up from what the project holds \(no questions\)/);
  assert.match(out, /places where the sources already disagree/);
  assert.match(out, /Token values: 1/);
  assert.match(out, /✅ Nothing in .+ was written or changed/);
  assert.deepEqual(bytes(dir), before, 'the project is exactly as it was');
  assert.ok(!existsSync(join(dir, 'ds-config.json')), 'no setup is left behind');
  const report = readFileSync(join(lookDir(dir, { DESIGN_SYSTEM_ENGINE_LOOK_DIR: looks }), 'first-look.md'), 'utf8');
  assert.match(report, /^# First look/);
  assert.match(report, /## Token values \(1\)/);
});
