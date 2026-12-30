// What the control center's own pages list is held to what the system has (page-lists.mjs), and Activity says where its
// history begins when this copy of the repository is younger than the system (component-changelog.mjs historyStart).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { historyStart } from '../lib/component-changelog.mjs';
import { LIST_KINDS, listLine, listsExpression } from '../lib/page-lists.mjs';
import { tempDir } from './helpers.mjs';

const git = (dir, ...args) => { const r = spawnSync('git', ['-c', 'user.name=Kai', '-c', 'user.email=kai@acme.example', '-c', 'core.hooksPath=/dev/null', '-c', 'protocol.file.allow=always', ...args], { cwd: dir, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return r.stdout; };
const repo = (version) => {
  const dir = tempDir('history-start-'); git(dir, 'init', '-q');
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: '@acme/ui', version }));
  git(dir, 'add', '-A'); git(dir, 'commit', '-qm', 'First'); writeFileSync(join(dir, 'a.css'), ':root{}'); git(dir, 'add', '-A'); git(dir, 'commit', '-qm', 'Second');
  return dir;
};

test('a history that begins with a released package, or is cut short, is younger than the system', () => {
  assert.equal(historyStart(repo('0.1.0')), null, 'a project from its first commit');
  assert.equal(historyStart(repo('1.0.0')), null, 'as npm init starts one');
  assert.equal(historyStart(repo('11.4.0')).why, 'copied');
  const whole = repo('0.1.0'), cut = join(tempDir('history-cut-'), 'clone'); mkdirSync(cut);
  git(cut, 'clone', '-q', '--depth', '1', pathToFileURL(whole).href, '.');
  assert.equal(historyStart(cut).why, 'shallow');
  assert.ok(historyStart(cut).at);
  assert.equal(historyStart(tempDir('history-none-')), null, 'no repository');
});

test('each fault is said in words, and only the pages that list something are read', () => {
  for (const kind of LIST_KINDS) assert.match(listLine({ kind, where: 'Slate' }), /Slate/);
  assert.equal(new Set(LIST_KINDS.map((kind) => listLine({ kind, where: 'Slate' }))).size, LIST_KINDS.length);
  assert.ok(listsExpression('themes') && listsExpression('history'));
  assert.equal(listsExpression('rules'), null);
});

test('the editor knows a component by the part it stands in, and Text never opens an empty panel', () => {
  const src = readFileSync(new URL('../templates/control-center/js/36-theme-editor.js', import.meta.url), 'utf8');
  assert.match(src, /said \? '' : ' data-figma="'/, 'a part whose classes name no component says its own');
  assert.match(src, /TEXT_STYLES\.length && t && t\.nodeType === 1/, 'a text is picked only where there are styles to pick');
});
