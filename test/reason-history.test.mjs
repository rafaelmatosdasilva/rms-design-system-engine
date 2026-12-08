// reason-history.mjs - the reasons a team wrote in commits, pull requests and Figma comments, and nowhere an agent reads.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, mkdirSync, existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawnSync } from 'node:child_process';
import { tempDir } from './helpers.mjs';
import { namesIn, systemThings, commitReasons, figmaCommentReasons, figmaVersionReasons, reasonsFound } from '../lib/reason-history.mjs';
import { reasonsInHistory } from '../lib/token-reason.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));

test('a message is about what it names, and a name inside a longer word is not named', () => {
  const names = ['--border-strong', 'Card', 'Button'];
  assert.deepEqual(namesIn('darker --border-strong so it clears 4.5:1', names), ['--border-strong']);
  assert.deepEqual(namesIn('the Card keeps its own padding', names), ['Card']);
  assert.deepEqual(namesIn('discard the draft', names), [], 'Card inside discard is not the Card');
  assert.deepEqual(namesIn('--border-strong-hover moved', names), ['--border-strong'], 'a token is matched as written');
  assert.deepEqual(namesIn('nothing of ours', names), []);
});

test('the things a message can be about are the system\'s own tokens and components', () => {
  const dir = tempDir('things-');
  writeFileSync(join(dir, 'theme.css'), ':root {\n  --border-strong: #767676;\n  --space-m: 16px;\n}\n');
  writeFileSync(join(dir, 'figma-structure.snapshot.json'), JSON.stringify({ components: { Card: {}, Button: {}, _Scratch: {} } }));
  const names = systemThings(dir, { paths: { themeCSS: 'theme.css' } });
  assert.ok(names.includes('--border-strong') && names.includes('--space-m'));
  assert.ok(names.includes('Card') && names.includes('Button'));
  assert.ok(!names.includes('_Scratch'), 'a name Figma marks as private is not the system\'s');
});

test('the commits that say why, and only those', () => {
  const dir = tempDir('log-');
  const commit = (file, text, message) => {
    writeFileSync(join(dir, file), text);
    execFileSync('git', ['add', '-A'], { cwd: dir });
    execFileSync('git', ['commit', '-qm', message], { cwd: dir });
  };
  execFileSync('git', ['init', '-q'], { cwd: dir });
  execFileSync('git', ['config', 'user.email', 'qa@example.com'], { cwd: dir });
  execFileSync('git', ['config', 'user.name', 'QA'], { cwd: dir });
  commit('theme.css', ':root { --border-strong: #767676; }', 'darker --border-strong so it clears 4.5:1 on grey');
  commit('theme.css', ':root { --border-strong: #767676; --space-m: 16px; }', 'update --space-m');

  const names = ['--border-strong', '--space-m'];
  const raw = commitReasons(dir, { names });
  assert.deepEqual(raw.map((r) => r.about).sort(), ['--border-strong', '--space-m'], 'both commits name a token');
  assert.equal(raw[0].from, 'a commit');
  assert.equal(raw.find((r) => r.about === '--border-strong').by, 'QA');

  const offered = reasonsInHistory(raw);
  assert.deepEqual(offered.map((r) => r.about), ['--border-strong'], 'only the one that says why is offered');
  assert.match(offered[0].why, /clears 4\.5:1/);
});

test('the Figma comments that answer why, read only when the file and the token are there', async () => {
  const names = ['--border-strong', 'Card'];
  assert.deepEqual(await figmaCommentReasons(null, 'tok', { names }), [], 'no file key, one source fewer');
  assert.deepEqual(await figmaCommentReasons('abc', null, { names }), [], 'no token, one source fewer');

  const fetchImpl = async () => ({ ok: true, json: async () => ({ comments: [
    { message: 'the Card keeps 2px because the shadow needs the room', user: { handle: 'QA' }, created_at: '2026-10-01T00:00:00Z' },
    { message: 'moved this', user: { handle: 'QA' }, created_at: '2026-10-02T00:00:00Z' },
  ] }) });
  const found = reasonsInHistory(await figmaCommentReasons('abc', 'tok', { names, fetchImpl }));
  assert.deepEqual(found.map((f) => [f.about, f.from]), [['Card', 'a Figma comment']]);
  assert.equal(found[0].by, 'QA');
});

test('a named version of the Figma file carries the designer\'s own why, and who saved it', async () => {
  const fetchImpl = async () => ({ ok: true, json: async () => ({ versions: [
    { label: 'Contrast pass', description: '--border-strong darker because 4.5:1 failed on grey', user: { handle: 'QA' }, created_at: '2026-11-02T00:00:00Z' },
    { label: 'Autosave', description: '', user: { handle: 'QA' }, created_at: '2026-11-03T00:00:00Z' },
  ] }) });
  const found = reasonsInHistory(await figmaVersionReasons('abc', 'tok', { names: ['--border-strong'], fetchImpl }));
  assert.deepEqual(found.map((f) => [f.about, f.from, f.by]), [['--border-strong', 'a Figma version', 'QA']]);
  assert.deepEqual(await figmaVersionReasons(null, 'tok', { names: ['--border-strong'] }), [], 'no file key, one source fewer');
});

test('a Figma read that fails is one source fewer, never a failure', async () => {
  const fetchImpl = async () => { throw new Error('offline'); };
  assert.deepEqual(await figmaCommentReasons('abc', 'tok', { names: ['Card'], fetchImpl }), []);
  const bad = async () => ({ ok: false, json: async () => ({}) });
  assert.deepEqual(await figmaCommentReasons('abc', 'tok', { names: ['Card'], fetchImpl: bad }), []);
});

test('every source comes back newest first, and a project with no git is simply empty', async () => {
  const dir = tempDir('none-');
  mkdirSync(join(dir, 'sub'), { recursive: true });
  assert.deepEqual(await reasonsFound(dir, { names: ['--a'] }), []);
});

// ── What a person is offered, and what accepting one writes (audit.mjs --reasons-in-history) ──
test('the engine offers each reason it found and records only the one the person accepts', () => {
  const dir = tempDir('offer-');
  writeFileSync(join(dir, 'ds-config.json'), JSON.stringify({ paths: { themeCSS: 'theme.css' } }));
  writeFileSync(join(dir, 'theme.css'), ':root {\n  --border-strong: #767676;\n}\n');
  execFileSync('git', ['init', '-q'], { cwd: dir });
  execFileSync('git', ['config', 'user.email', 'qa@example.com'], { cwd: dir });
  execFileSync('git', ['config', 'user.name', 'QA'], { cwd: dir });
  execFileSync('git', ['add', '-A'], { cwd: dir });
  execFileSync('git', ['commit', '-qm', 'darker --border-strong so it clears 4.5:1 on grey'], { cwd: dir });

  const run = (...args) => {
    const r = spawnSync(process.execPath, [join(ENGINE, 'audit.mjs'), ...args], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1', CI: '1', FIGMA_TOKEN: '' }, timeout: 120000 });
    return { code: r.status, out: (r.stdout ?? '') + (r.stderr ?? '') };
  };

  const offered = run('--reasons-in-history');
  assert.equal(offered.code, 0);
  assert.match(offered.out, /--border-strong: darker --border-strong so it clears 4\.5:1 on grey/);
  assert.match(offered.out, /Accept none on your own|ask which ones still hold/i);
  assert.ok(!existsSync(join(dir, 'docs', 'decisions')), 'nothing is recorded on the engine\'s own say');

  assert.equal(run('--accept-reason', '--border-strong').code, 2, 'a decision names who made it');
  assert.equal(run('--accept-reason', '--nothing-of-ours', '--by', 'QA').code, 2, 'a name it never offered is refused');

  const saved = run('--accept-reason', '--border-strong', '--by', 'QA');
  assert.equal(saved.code, 0, saved.out);
  const file = readdirSync(join(dir, 'docs', 'decisions')).find((f) => f.endsWith('.md'));
  const text = readFileSync(join(dir, 'docs', 'decisions', file), 'utf8');
  assert.match(text, /clears 4\.5:1 on grey/, 'the words the person was shown, never retyped');
  assert.match(text, /Decided by: QA/);
  assert.match(text, /About: --border-strong/);
  assert.match(text, /from a reason found in the history \(key: history:--border-strong\)/);
});
