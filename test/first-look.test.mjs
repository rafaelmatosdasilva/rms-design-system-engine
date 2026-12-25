// A first run that only reads (first-look.mjs): the engine runs on a copy of the project, outside it, and the project is
// left exactly as it was, byte for byte, even with no setup in it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, lstatSync, rmSync, existsSync, writeFileSync, mkdirSync, utimesSync } from 'node:fs';
import { join, dirname, basename, relative, sep } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { fixtureProject, bareEnv, tempDir, budget } from './helpers.mjs';
import { fingerprint, changedFiles, lookDir, lookReport, setupPlan, cssPrint, firstLook, codeAloneOf } from '../lib/first-look.mjs';
import { plainAction } from '../lib/run-diff.mjs';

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
  const r = lookReport(records, { project: 'acme', sources: { figma: true, code: true, docs: true }, truth: { truth: 'figma', decided: false, why: null } });
  const text = r.lines.join('\n');
  assert.match(text, /3 places where the sources already disagree/);
  assert.match(text, /Figma and the code: 2 · the docs and the others: 1/);
  assert.match(text, /with Figma right by the engine's default/);
  assert.match(text, /Which one is right: Figma, the engine's default/);
  assert.doesNotMatch(text, /Your team says|until your team/);
  assert.match(r.markdown, /Which one is right: Figma is right; the code follows \(the engine's default/);
  const split = lookReport(records, { project: 'acme', sources: { figma: true, code: true }, truth: { truth: 'split', decided: true } }).lines.join('\n');
  assert.doesNotMatch(split, /Which one is right/);
  const worked = lookReport(records, { project: 'acme', sources: { figma: true, code: true }, truth: { truth: 'code', decided: true, evidence: true, why: '9 of 10 components dated on both sides were in the code first, 1 in Figma first' } }).lines.join('\n');
  assert.match(worked, /Who changes, from what the audit reads: the code 0 · Figma 3/);
  assert.match(worked, /the code is right; Figma follows, worked out from what the audit reads \(9 of 10/);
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

test('a later look sets the copy up again when the token CSS is given, an option moved or a stylesheet changed', () => {
  const css = (t) => new Map([['src/theme.css', `10:${t}`]]);
  const last = { options: { '--figma-url': 'https://www.figma.com/design/abc/Acme' }, css: [...css(1)] };
  // First look: set up, with what was given.
  assert.deepEqual(setupPlan({ given: { '--theme-css': 'src/theme.css' } }).args, ['--init', '--project=.', '--no-hooks', '--theme-css=src/theme.css']);
  // Nothing moved: the copy's setup is used as it is.
  assert.equal(setupPlan({ last, copyHasConfig: true, cssNow: css(1) }).args, null);
  // --theme-css given: set up again, keeping the Figma link the last look had.
  const theme = setupPlan({ given: { '--theme-css': 'src/tokens.css' }, last, copyHasConfig: true, cssNow: css(1) });
  assert.deepEqual(theme.args, ['--init', '--project=.', '--no-hooks', '--figma-url=https://www.figma.com/design/abc/Acme', '--theme-css=src/tokens.css', '--reconfigure']);
  assert.equal(theme.why, '--theme-css was given');
  // An upstream Figma file new to this look, and a stylesheet changed since the last.
  const moved = setupPlan({ given: { '--figma-source-url': 'https://www.figma.com/design/up/Acme-Core' }, last, copyHasConfig: true, cssNow: css(2) });
  assert.ok(moved.args.includes('--figma-source-url=https://www.figma.com/design/up/Acme-Core') && moved.args.includes('--reconfigure'));
  assert.equal(moved.why, '--figma-source-url differs from the last look, and 1 stylesheet changed since the last look (src/theme.css)');
  // The same option again is no change.
  assert.equal(setupPlan({ given: { '--figma-url': last.options['--figma-url'] }, last, copyHasConfig: true, cssNow: css(1) }).args, null);
  // A project with its own setup is never set up over.
  assert.equal(setupPlan({ given: { '--theme-css': 'src/tokens.css' }, last, copyHasConfig: true, projectHasConfig: true, cssNow: css(2) }).args, null);
  // Only the project's own stylesheets count.
  assert.deepEqual([...cssPrint(new Map([['src/a.css', '1'], ['node_modules/x/b.css', '1'], ['src/a.ts', '1'], ['src/b.scss', '1']]))].map(([p]) => p), ['src/a.css', 'src/b.scss']);
});

test('the look passes --theme-css on to setup, and sets the copy up again when the project\'s stylesheet changes', async () => {
  const dir = tempDir('look-setup-');
  mkdirSync(join(dir, 'src'));
  writeFileSync(join(dir, 'src', 'theme.css'), ':root { --acme-primary: #123456; }\n');
  const looks = tempDir('looks-setup-');
  const asked = [];
  // A stand-in for the engine: setup writes the copy's ds-config.json, the audit writes nothing.
  const spawn = (args, opts) => { asked.push(args.slice(1)); if (args[1] === '--init') writeFileSync(join(opts.cwd, 'ds-config.json'), '{}'); return { status: 0, stdout: '', stderr: '' }; };
  const look = (...flags) => firstLook({ root: dir, argv: ['node', 'audit.mjs', '--look', ...flags], env: { DESIGN_SYSTEM_ENGINE_LOOK_DIR: looks }, log: () => {}, spawn });
  await look('--theme-css=src/theme.css');
  assert.deepEqual(asked.shift(), ['--init', '--project=.', '--no-hooks', '--theme-css=src/theme.css']);
  assert.deepEqual(asked.shift(), [], 'then the audit');
  await look();
  assert.deepEqual(asked, [[]], 'nothing moved: the audit only');
  asked.length = 0;
  writeFileSync(join(dir, 'src', 'theme.css'), ':root { --acme-primary: #654321; --acme-space: 4px; }\n');
  const later = new Date(Date.now() + 60000); utimesSync(join(dir, 'src', 'theme.css'), later, later);
  const said = [];
  await firstLook({ root: dir, argv: ['node', 'audit.mjs', '--look'], env: { DESIGN_SYSTEM_ENGINE_LOOK_DIR: looks }, log: (l) => said.push(l), spawn });
  assert.deepEqual(asked[0], ['--init', '--project=.', '--no-hooks', '--theme-css=src/theme.css', '--reconfigure'], 'the token CSS the last look was given is kept');
  assert.match(said.join('\n'), /Setting the copy up again, as 1 stylesheet changed since the last look \(src\/theme\.css\)/);
});

test('"change X to match Figma" names the component or the file, never a word of the evidence', () => {
  const as = { truth: { truth: 'figma' }, decided: true, assumed: true };
  const todo = (evidence, check = 'Structure') => plainAction(evidence, '', { truth: as, check }).todo;
  assert.match(todo('src/components/Chip.vue has a padding of its own'), /^In the code, change src\/components\/Chip\.vue to match Figma\./);
  assert.match(todo('and the code writes a border Figma has no stroke for'), /^In the code, change the component to match Figma\./);
  assert.match(todo('figma-structure snapshot holds a part the code does not draw'), /^In the code, change the component to match Figma\./);
  assert.match(todo('acmeChip: a part Figma has is not drawn'), /^In the code, change acmeChip to match Figma\./);
  const records = [{ check: 'Structure', component: null, evidence: 'src/Chip.vue draws a part Figma does not have', verdict: 'fails', difference: true }];
  assert.match(lookReport(records, { project: 'acme', sources: { figma: true, code: true } }).markdown, /change src\/Chip\.vue to match Figma/);
  assert.doesNotMatch(lookReport(records, { project: 'acme', sources: { figma: true, code: true } }).markdown, /change src to match/);
});

test('with nothing compared the look says so first, with what the code alone shows, never "no disagreement"', () => {
  const codeAlone = codeAloneOf({ files: { markup: 3, styles: 2 }, findings: [{ file: 'src/chip.css', line: 4, desc: '.chip removes the focus outline' }] }, null);
  const r = lookReport([], { project: 'acme', sources: { code: true }, compared: false, codeAlone });
  assert.match(r.lines[0], /nothing was compared yet, because no Figma file was given/);
  for (const text of [r.lines.join('\n'), r.markdown]) {
    assert.doesNotMatch(text, /[Nn]o disagreement/);
    assert.match(text, /1 accessibility finding in 3 markup and 2 style files, and no component was opened in a browser/);
    assert.match(text, /src\/chip\.css:4/);
  }
  const both = lookReport([], { project: 'acme', sources: { figma: true, code: true }, compared: true });
  assert.match(both.lines[0], /no disagreement found between the sources it compared/);
  const stopped = lookReport([], { project: 'acme', sources: { figma: true, code: true }, compared: false });
  assert.match(stopped.lines[0], /nothing was compared yet, because the audit stopped/);
});

test('what the code alone shows is only said of a check that ran', () => {
  assert.equal(codeAloneOf(null, null), null);
  const c = codeAloneOf(null, { pages: 1, issues: [{ component: 'chip', issue: 'contrast', selector: 'span.chip', fix: 'Darken it' }] });
  assert.deepEqual([c.styles, c.opened, c.findings.length], [null, 1, 1]);
  assert.match(c.findings[0].desc, /chip · contrast · span\.chip\. Darken it/);
});
