// The leak test. The engine keeps notes on how it behaved (run-notes.mjs), and the promise those notes rest on is
// that nothing of the project can reach them. A promise nobody tests is a wish, so this runs the engine over a
// project whose every name, path, token, id and word carries a marker found nowhere else, through the routes that
// write notes, and fails if a single marker appears in a single note.
//
// It is built the way the engine's other checks are: a planted fault proves the test fires. A note builder that does
// what a careless one would - carry through what it was handed - must be caught by the same assertion that passes
// the real one. A leak test that cannot fail proves nothing.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, mkdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { tempDir } from './helpers.mjs';
import { OUT_DIR } from '../lib/names.mjs';
import { note, writeNote, readNotes, crashNote, NOTES } from '../lib/run-notes.mjs';
import { recordHeld } from '../lib/sign-off.mjs';

// One marker per kind of thing a project has. Each is a word that appears nowhere in the engine, so a hit is a leak
// and never a coincidence.
const MARK = {
  component: 'Zqxwvu9Card',
  token: '--zqxwvu9-brand-ink',
  value: '#9f1d7e',
  path: 'src/zqxwvu9/Zqxwvu9Card.vue',
  person: 'zqxwvu9person',
  figma: 'ZQXWVU9FIGMAKEY',
  request: 'make the zqxwvu9 card darker please',
  product: 'zqxwvu9shop',
};
const MARKERS = Object.values(MARK);

// Notes are off on CI and wherever someone opted out (run-notes.mjs, wanted), and the routes under test read the
// process's own environment. This file runs in a process of its own, so it lifts both for its run, then puts them back:
// on CI the routes would write nothing, and a leak test over no notes passes whatever the notes would hold.
const LIFTED = ['CI', 'DESIGN_SYSTEM_ENGINE_NO_NOTES'], kept = {};
before(() => { for (const k of LIFTED) { kept[k] = process.env[k]; delete process.env[k]; } });
after(() => { for (const k of LIFTED) if (kept[k] !== undefined) process.env[k] = kept[k]; });

// A project marked in every name the engine reads.
function markedProject() {
  const dir = tempDir('leak-');
  mkdirSync(join(dir, 'src', 'zqxwvu9'), { recursive: true });
  writeFileSync(join(dir, 'ds-config.json'), JSON.stringify({
    name: MARK.product, figmaFileKey: MARK.figma, paths: { themeCSS: 'theme.css' }, owners: [MARK.person],
  }, null, 1));
  writeFileSync(join(dir, 'theme.css'), `:root {\n  ${MARK.token}: ${MARK.value};\n}\n`);
  writeFileSync(join(dir, MARK.path), `<template><div class="${MARK.component}">${MARK.request}</div></template>\n`);
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: MARK.product, dependencies: { vue: '^3.0.0' } }));
  return dir;
}

// Every marker, looked for in whatever the notes hold: the lines as written, and each value on its own, so a leak
// buried in a field rather than printed whole is caught too.
function leaks(dir) {
  const file = join(dir, OUT_DIR, NOTES);
  const raw = existsSync(file) ? readFileSync(file, 'utf8') : '';
  const text = raw + JSON.stringify(readNotes(dir));
  return MARKERS.filter((m) => text.toLowerCase().includes(m.toLowerCase()));
}

test('the routes that write notes, over a project marked in every name, leak nothing', () => {
  const dir = markedProject();

  // The guard holds an edit to a shared token: the note says a check blocked something, never what.
  recordHeld(dir, [{ what: `the value of ${MARK.token}, ${MARK.value}`, kind: 'value', component: MARK.component }], {
    file: MARK.path,
    edit: { tool: 'Write', input: { file_path: MARK.path, content: `:root { ${MARK.token}: ${MARK.value}; }` } },
    author: { kind: 'agent', session: MARK.person },
  });

  // A crash while reading the project: the error carries the project's own path in its message and its stack.
  const err = new Error(`could not read ${join(dir, MARK.path)} for ${MARK.component}`);
  err.stack = `Error: ${err.message}\n    at read (/home/${MARK.person}/.claude/skills/rms-design-system-engine/lib/code-capture.mjs:118:7)\n    at ${join(dir, MARK.path)}:3:1`;
  writeNote(dir, crashNote(err));

  // A note a caller builds carelessly, handing it everything it has.
  writeNote(dir, note('check', {
    check: `a11y-check.mjs:contrast`, outcome: 'overridden', times: 2, framework: 'vue',
    component: MARK.component, token: MARK.token, value: MARK.value, file: join(dir, MARK.path),
    request: MARK.request, product: MARK.product, owner: MARK.person, figma: MARK.figma,
  }));

  assert.ok(readNotes(dir).length >= 3, 'the routes wrote their notes');
  assert.deepEqual(leaks(dir), [], 'a marker of the project reached a note');
});

test('the planted fault: a note that carries through what it was handed is caught', () => {
  const dir = markedProject();
  // What a careless note builder looks like, and what this test exists to refuse. Written straight to the notes
  // file, so the assertion above is the only thing standing between it and a pass.
  mkdirSync(join(dir, OUT_DIR), { recursive: true });
  const careless = { at: '2026-12-08', kind: 'check', outcome: 'overridden', component: MARK.component, file: MARK.path };
  writeFileSync(join(dir, OUT_DIR, NOTES), JSON.stringify(careless) + '\n');
  const found = leaks(dir);
  assert.ok(found.length >= 2, 'the leak test fires on a leak, so its passing above means something');
  assert.ok(found.includes(MARK.component) && found.includes(MARK.path));
});

test('a real run over the marked project writes no note that names it', () => {
  const dir = markedProject();
  execFileSync('git', ['init', '-q'], { cwd: dir });
  execFileSync('git', ['config', 'user.email', 'qa@example.com'], { cwd: dir });
  execFileSync('git', ['config', 'user.name', 'QA'], { cwd: dir });
  execFileSync('git', ['add', '-A'], { cwd: dir });
  execFileSync('git', ['commit', '-qm', `the ${MARK.component} wants ${MARK.value}`], { cwd: dir });
  // The run itself may pass or fail; what is tested is what it left behind.
  try {
    execFileSync(process.execPath, [join(process.cwd(), 'audit.mjs'), '--query', MARK.component], {
      cwd: dir, encoding: 'utf8', timeout: 180000, stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, NO_COLOR: '1', CI: '', DESIGN_SYSTEM_ENGINE_NO_AUTO_UPDATE: '1' },
    });
  } catch { /* what it answered is another test's business */ }
  assert.deepEqual(leaks(dir), [], 'a real run leaked a marker into its notes');
});
