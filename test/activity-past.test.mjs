// What happened before Activity began to record it, read from the stylesheets' and the snapshots' commits and
// each product's git (activity-past.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { tempDir } from './helpers.mjs';
import { templateText } from '../lib/control-center-template.mjs';
import { cssMoves, figmaPast, themesPast, productsPast, writtenIn, notSaidTwice } from '../lib/activity-past.mjs';

const repoOf = (prefix) => {
  const dir = tempDir(prefix);
  const git = (args, env = {}) => { const r = spawnSync('git', args, { cwd: dir, encoding: 'utf8', env: { ...process.env, ...env } }); assert.equal(r.status, 0, r.stderr); };
  git(['init', '-q']); git(['config', 'user.name', 'Quokka']); git(['config', 'user.email', 'quokka@example.com']); git(['config', 'commit.gpgsign', 'false']);
  return { dir, commit: (day, files, who = 'Quokka') => {
    for (const [f, t] of Object.entries(files)) { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), typeof t === 'string' ? t : JSON.stringify(t, null, 1) + '\n'); }
    const at = `${day}T10:00:00Z`; git(['add', '-A']); git(['commit', '-q', '-m', `work of ${day}`, `--author=${who} <x@example.com>`], { GIT_AUTHOR_DATE: at, GIT_COMMITTER_DATE: at, GIT_COMMITTER_NAME: who });
  } };
};

test('a commit says each token it moved, and a line only moved is no change', () => {
  const diff = '-  --ink: #111;\n+  --ink: #222;\n-  --gap: 4px;\n+    --gap: 4px;\n+  --fresh: 1px;\n-  --gone: 2px;\n-  --ink: #eee;\n+  --ink: #fff;';
  assert.deepEqual(cssMoves([{ path: 'src/theme.css', diff }]), { total: 4, items: [
    { name: '--fresh', change: 'added', to: '1px' }, { name: '--gone', change: 'removed', from: '2px' },
    { name: '--ink', change: 'changed', from: '#111', to: '#222' }, { name: '--ink', change: 'changed', from: '#eee', to: '#fff' }] });
  assert.equal(cssMoves([{ path: 'src/_theme.scss', diff }]).total, 4, 'a Sass stylesheet the same');
  assert.equal(cssMoves([{ path: 'src/chip.css', diff }], (p) => /theme/.test(p)), null, 'not a token stylesheet');
  assert.equal(cssMoves([{ path: 'src/theme.css', diff: '-  color: red;\n+  color: blue;' }]), null);
});

test('each read of Figma kept in git says what moved since the one before, the first one nothing', () => {
  const { dir, commit } = repoOf('activity-past-figma-'), vars = (v) => ({ color: { light: { 'text/color': v, 'chip/fill': v } } });
  commit('2026-03-01', { 'vars.json': vars('#111111') }); commit('2026-03-05', { 'vars.json': vars('#222222') }); commit('2026-03-06', { 'other.txt': 'x' });
  const l = figmaPast(dir, { vars: 'vars.json', skip: (n) => n.startsWith('chip/'), repo: 'https://github.com/example/system' });
  assert.deepEqual(l.map(({ sha, short, url, ...e }) => e), [{ at: '2026-03-05T10:00:00.000Z', source: 'figma', kind: 'tokens', total: 1, items: [{ name: 'text/color', change: 'changed', from: '#111111', to: '#222222' }] }]);
  assert.match(l[0].url, /^https:\/\/github\.com\/example\/system\/commit\/[0-9a-f]{40}$/);
  // Who made it comes from Figma's versions between the two reads, never from the commit.
  const asked = [], by = figmaPast(dir, { vars: 'vars.json', who: (before, at) => { asked.push([before.slice(0, 10), at.slice(0, 10)]); return 'Design'; } });
  assert.deepEqual([by.map((e) => e.by), asked], [['Design'], [['2026-03-01', '2026-03-05']]]);
});

test('a product says each version it took and each component the first time, and two that took one together are one', () => {
  const make = (p) => { const r = repoOf(p), pkg = (v) => ({ dependencies: { '@example/ds': v } });
    r.commit('2026-05-01', { 'package.json': pkg('^1.0.0'), 'src/page.html': '<div class="chip chip--on">a</div>\n<p>card</p>\n' });
    r.commit('2026-05-02', { 'package.json': pkg('^1.1.0') }, 'github-actions[bot]');
    r.commit('2026-05-03', { 'src/page.html': '<div class="chip">a</div>\n<div class="big card">b</div>\n' }); return r.dir; };
  const one = make('past-a-'), l = productsPast([{ name: 'Harbour', dir: one }, { name: 'The same folder', dir: join(one, '.') }, { name: 'Pier', dir: make('past-b-') }, { name: 'No git', dir: tempDir('past-c-') }], { name: '@example/ds', components: [{ name: 'chip', cls: 'chip' }, { name: 'card', cls: 'card' }] });
  assert.deepEqual(l.filter((e) => e.kind === 'adopted').map((e) => [e.names, e.from ?? null, e.to]), [[['Harbour', 'Pier'], null, 'v1.0.0'], [['Harbour', 'Pier'], 'v1.0.0', 'v1.1.0']]);
  assert.match(l.find((e) => e.to === 'v1.1.0').by, /Automation/, 'an account is never a person');
  assert.deepEqual(l.filter((e) => e.kind === 'using' && e.name === 'Pier').map((e) => [e.at.slice(0, 10), e.items]), [['2026-05-01', ['chip']], ['2026-05-03', ['card']]], 'a word in a text is no use');
});

test('the pages a commit wrote are told apart from its code, and a page is about the component it is named after', () => {
  const files = ['intent/components/action-bar.md', 'docs/setup.md', 'src/chip.js', 'CHANGELOG.md'].map((path) => ({ path }));
  assert.deepEqual(writtenIn(files, { folder: 'intent', components: ['actionBar'] }), { intent: { pages: ['action-bar'], components: ['actionBar'] }, docs: { pages: ['setup'], components: [] } });
  assert.deepEqual(writtenIn([{ path: 'src/a.js' }]), { intent: null, docs: null });
});

test('a value a commit already says is not said again by the build that found it', () => {
  const x = { name: '--ink', change: 'changed', from: '#111', to: '#222' }, y = { name: '--gap', change: 'added', to: '4px' };
  const found = { at: '1', source: 'code', kind: 'tokens', total: 2, items: [x, y] };
  assert.deepEqual(notSaidTwice([found], [{ kind: 'tokens', items: [x] }]), [{ ...found, total: 1, items: [y] }]);
  assert.deepEqual(notSaidTwice([found, { kind: 'fixed', items: ['a'] }], [{ kind: 'tokens', items: [x, y] }]), [{ kind: 'fixed', items: ['a'] }]);
});

test('the versions products took are one row a day, from the first to the last, each step kept', () => {
  const versionDays = new Function(/ {2}function versionDays\(list\) \{[^]*?\n {2}\}/.exec(templateText())[0] + '\nreturn versionDays;')();
  const at = (day, hour) => new Date(2026, 4, day, hour).toISOString();
  const took = (names, day, hour, from, to) => ({ at: at(day, hour), source: 'products', kind: 'adopted', names, ...(from ? { from } : {}), to, by: 'Automation' });
  const other = { at: at(2, 9), source: 'products', kind: 'using', name: 'Pier', items: ['chip'] };
  const l = versionDays([took(['Harbour', 'Pier'], 3, 9, 'v1.2.0', 'v1.3.0'), took(['Harbour', 'Pier'], 1, 9, null, 'v1.0.0'), took(['Harbour'], 2, 0, 'v1.0.0', 'v1.1.0'), other, took(['Harbour'], 2, 23, 'v1.1.0', 'v1.2.0'), took(['Pier'], 2, 12, 'v1.0.0', 'v1.2.0')]);
  const rows = l.filter((e) => e.kind === 'adopted').sort((a, b) => a.at.localeCompare(b.at));
  assert.deepEqual(rows.map((e) => [e.names, e.from ?? null, e.to, e.at]), [[['Harbour', 'Pier'], null, 'v1.0.0', at(1, 9)], [['Harbour', 'Pier'], 'v1.0.0', 'v1.2.0', at(2, 23)], [['Harbour', 'Pier'], 'v1.2.0', 'v1.3.0', at(3, 9)]]);
  assert.deepEqual(rows[1].steps.map((s) => [s.names, s.from, s.to]), [[['Harbour'], 'v1.0.0', 'v1.1.0'], [['Pier'], 'v1.0.0', 'v1.2.0'], [['Harbour'], 'v1.1.0', 'v1.2.0']], 'two ways there: each step names who took it');
  assert.ok(l.includes(other), 'every other entry as it was');
});

test('a theme kept as a stylesheet is said by the commits of its file, with who made each and its brand', () => {
  const { dir, commit } = repoOf('activity-past-themes-'), sheet = (v, above = '') => `${above ? `/* extends: ${above} */\n` : ''}:root {\n  --ink: ${v};\n}\n`;
  const modes = [{ name: 'Light', snapshotKey: 'light', cssSelector: 'root' }];
  commit('2026-06-01', { 'src/theme.css': ':root {\n  --ink: #111111;\n}\n' });
  commit('2026-06-02', { 'Harbor.css': sheet('#5b3df5') }, 'Wombat');
  commit('2026-06-03', { 'Summer.css': sheet('#c2410c', 'harbor') }, 'Wombat');
  commit('2026-06-04', { 'Summer.css': sheet('#d9480f', 'harbor') }, 'Numbat');
  spawnSync('git', ['mv', 'Summer.css', 'Warm.css'], { cwd: dir }); commit('2026-06-05', {}, 'Numbat');
  spawnSync('git', ['rm', '-q', 'Warm.css'], { cwd: dir }); commit('2026-06-06', {}, 'Wombat');
  const l = themesPast(dir, { files: ['Harbor.css', 'Warm.css'], system: ['src/theme.css'], modes });
  assert.deepEqual(l.filter((e) => e.name !== 'Harbor').map((e) => [e.at.slice(8, 10), e.name, e.brand?.name, e.change ?? 'values', e.from ?? null, e.by, e.items?.map((x) => `${x.name} ${x.from} ${x.to}`)]), [
    ['03', 'Summer', 'Harbor', 'added', null, 'Done by Wombat', ['--ink #5b3df5 #c2410c']],
    ['04', 'Summer', 'Harbor', 'values', null, 'Done by Numbat', ['--ink #c2410c #d9480f']],
    ['05', 'Warm', 'Harbor', 'renamed', 'Summer', 'Done by Numbat', undefined],
    ['06', 'Warm', 'Harbor', 'removed', null, 'Done by Wombat', undefined]]);
  assert.deepEqual(l.find((e) => e.name === 'Harbor').items.map((x) => [x.from, x.to]), [['#111111', '#5b3df5']], 'before it was made, the system\'s own value');
  // What the build that found it says too is said once, by the commit.
  const whole = { at: '2026-06-07T00:00:00.000Z', source: 'themes', kind: 'theme', key: 'warm', name: 'Warm', change: 'removed', total: 1 };
  assert.deepEqual(notSaidTwice([whole, { ...whole, key: 'other', name: 'Other' }], l).map((e) => e.name), ['Other']);
  assert.deepEqual(themesPast(tempDir('activity-past-none-'), { files: ['a.css'], modes }), [], 'no git, nothing said');
});
