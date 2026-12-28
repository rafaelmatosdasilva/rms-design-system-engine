// The tokens a product known by its repository types itself (usage-tokens.mjs): by custom property and by Sass name, in
// every framework's files, today and each day before. Invented names only (Acme, Shelf).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { tokenReader, tokensByDay, tokensToday } from '../lib/usage-tokens.mjs';
import { nowOf, overWith, withProducts } from '../lib/usage-products.mjs';
import { tempDir } from './helpers.mjs';

const write = (dir, files) => { for (const [f, t] of Object.entries(files)) { const p = join(dir, f); if (t == null) rmSync(p); else { mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, t); } } return dir; };
const git = (cwd, args, at) => { const r = spawnSync('git', ['-c', 'user.name=QA', '-c', 'user.email=qa@example.com', '-c', 'commit.gpgsign=false', '-c', 'core.autocrlf=false', ...args], { cwd, encoding: 'utf8', env: { ...process.env, ...(at ? { GIT_AUTHOR_DATE: at, GIT_COMMITTER_DATE: at } : {}) } }); assert.equal(r.status, 0, r.stderr); };
const CSS = ':root { --acme-ink: #111; --acme-paper: #fff; --acme-space-2: 8px; }\n.chip--on:hover { color: red; }';
const system = () => write(tempDir('usage-tokens-'), {
  'package.json': JSON.stringify({ name: '@acme/ds' }),
  'node_modules/@acme/layout/package.json': '{"name":"@acme/layout"}',
  'node_modules/@acme/layout/_index.scss': "$space-2: 8px !default;\n$space-9: 72px;\n$prefix: 'acme';\n$steps: (1, 2);\n$loud: true;\n@mixin pad {\n  $inner: 1px;\n}\n",
});

test('a token is counted by its custom property and by its Sass name, and a product\'s own variable never is', () => {
  const r = tokenReader(system(), { css: CSS });
  assert.deepEqual(r.names, ['--acme-ink', '--acme-paper', '--acme-space-2'], 'a class is no token');
  const used = (t, f = 'a.scss') => r.read(t, f).used;
  assert.deepEqual(used('.a { color: var(--acme-ink); background: var( --acme-paper, var(--acme-ink)); margin: var(--shelf-gap); }', 'a.css'), { '--acme-ink': 2, '--acme-paper': 1 });
  assert.deepEqual(used("@use '@acme/layout';\n.a { padding: layout.$space-2 layout.$space-9; }"), { '--acme-space-2': 1, '$space-9': 1 }, 'the same token under either name, and one only Sass has by its own');
  assert.deepEqual(used("@use '~@acme/layout/index' as l;\n.a { gap: l.$space-2; top: other.$space-2; }"), { '--acme-space-2': 1 });
  assert.deepEqual(used("@use '@acme/layout' as *;\n.a { gap: $space-2; }"), { '--acme-space-2': 1 });
  assert.deepEqual(used("@import '@acme/layout';\n$space-9: 4px;\n.a { gap: $space-2; top: $space-9; }"), { '--acme-space-2': 1 }, 'one the file declares is its own');
  assert.deepEqual(used("@use './mine' as layout;\n.a { gap: layout.$space-2; }"), {}, 'a file of its own');
  assert.deepEqual(used("@use '@acme/layout';\n.#{layout.$prefix} { a: layout.$steps; b: layout.$loud; c: layout.$inner; }"), {}, 'how the system is built is no token');
  assert.deepEqual(used("/* var(--acme-ink) */\n// layout.$space-2\n@use '@acme/layout';\n.a { background: url(https://example.com/a.png); gap: layout.$space-2; }"), { '--acme-space-2': 1 }, 'nothing said in a comment');
  const file = r.read('.a {\n  color: var(--acme-ink);\n  gap: var(--acme-ink);\n}\n:root { --acme-paper: #eee; --acme-ink: #111; }', 'a.css');
  assert.deepEqual([file.at, file.changed], [{ '--acme-ink': 2 }, { '--acme-paper': [{ line: 5, from: '#fff', to: '#eee' }] }], 'its first line, and only a value that differs is a change');
});

test('a system with no token in its code has nothing to count', () => {
  assert.equal(tokenReader(write(tempDir('usage-tokens-none-'), { 'package.json': '{"name":"ds"}' }), { css: '.a { color: red; }' }), null);
});

const PAGES = {
  React: ['tsx', "export const Page = () => <p style={{ color: 'var(--acme-ink)' }}>Hi</p>;"],
  Vue: ['vue', "<template><p>Hi</p></template>\n<style lang=\"scss\">\n@use '@acme/layout';\np { color: var(--acme-ink); gap: layout.$space-2; }\n</style>"],
  Angular: ['component.ts', "@Component({ selector: 'shelf-page', template: '<p>Hi</p>', styles: ['p { color: var(--acme-ink); }'] }) export class Page {}"],
  Lit: ['js', 'class Page extends LitElement { static styles = css`p { color: var(--acme-ink); }`; }'],
};
test('in every framework\'s files, never in what a product installs, builds or tests with', () => {
  const r = tokenReader(system(), { css: CSS });
  for (const [name, [ext, text]] of Object.entries(PAGES)) {
    const dir = write(tempDir('usage-shelf-'), { [`src/page.${ext}`]: text, [`src/page.test.${ext}`]: text, [`node_modules/x/page.${ext}`]: text, [`dist/page.${ext}`]: text, 'src/a.min.css': '.a{color:var(--acme-ink)}', 'src/a.css': 'p { color: var(--acme-ink); top: var(--acme-ink); }' });
    const got = tokensToday(dir, r);
    assert.deepEqual(got.tokens, { '--acme-ink': 3, ...(name === 'Vue' ? { '--acme-space-2': 1 } : {}) }, name);
    assert.deepEqual(got.tokenWhere['--acme-ink'], [{ file: 'src/a.css', line: 1, n: 2 }, { file: `src/page.${ext}`, line: name === 'Vue' ? 4 : 1, n: 1 }], `${name}: the file that types it most first`);
  }
});

test('its past is read from its own history, counted once, and the last day is today\'s number', () => {
  const sys = system(), r = tokenReader(sys, { css: CSS }), dir = write(join(sys, 'shelf'), {}); mkdirSync(dir, { recursive: true }); git(dir, ['init', '-q', '-b', 'main']);
  for (const [day, files] of [['2026-11-02', { 'a.css': 'p { color: var(--acme-ink); }' }], ['2026-11-04', { 'b.css': 'p { color: var(--acme-ink); top: var(--acme-paper); }\n:root { --acme-ink: red; }' }], ['2026-11-06', { 'a.css': null }]]) { write(dir, files); git(dir, ['add', '-A']); git(dir, ['commit', '-qm', 'x'], `${day}T10:00:00Z`); }
  const days = ['2026-11-01', '2026-11-03', '2026-11-05', '2026-11-07'], ends = days.map((d) => new Date(`${d}T23:59:59Z`)), keep = join(sys, 'kept'), read = (x = r) => tokensByDay([{ key: 'shelf', dir }], x, { ends, keep }).shelf;
  const past = read();
  assert.deepEqual(past, [null, { used: { '--acme-ink': 1 }, changed: [] }, { used: { '--acme-ink': 2, '--acme-paper': 1 }, changed: ['--acme-ink'] }, { used: { '--acme-ink': 1, '--acme-paper': 1 }, changed: ['--acme-ink'] }]);
  const file = join(keep, 'shelf.tokens.json'), had = JSON.parse(readFileSync(file, 'utf8'));
  for (const c of Object.keys(had.commits)) had.commits[c].used = { '--acme-ink': 40 };
  writeFileSync(file, JSON.stringify(had));
  assert.equal(read().at(-1).used['--acme-ink'], 40, 'kept by commit');
  assert.equal(read(tokenReader(sys, { css: CSS.replace('#111', '#222') })).at(-1).used['--acme-ink'], 1, 'another system: counted again');
  assert.deepEqual(tokensByDay([{ key: 'none', dir: join(sys, 'nowhere') }], r, { ends }), {});
  // On the page: today's numbers, and the same product day by day.
  const types = tokensToday(dir, r), entry = nowOf({ key: 'shelf', name: 'Shelf', components: [] }, { places: { button: 1 }, types });
  const now = withProducts({ tokens: ['--old'], products: [{ key: 'site', places: {} }] }, [entry], { tokens: r.names });
  assert.deepEqual(now.tokens, ['--old', '--acme-ink', '--acme-paper', '--acme-space-2'], 'the ones already counted by their place keep it');
  const [shelf] = overWith(null, { ...now, products: [entry] }, { days, uses: { shelf: days.map(() => ({ button: 1 })) }, types: { shelf: past }, names: ['button'] }).products;
  assert.deepEqual([shelf.tokens, shelf.usedTokens, shelf.tokenTimes, shelf.changedTokens], [[null, 1, 3, 2], [[1, [1]], [2, [1, 2]]], [[1, { 1: 1 }], [2, { 1: 2, 2: 1 }], [3, { 1: 1 }]], [[1, []], [2, ['--acme-ink']]]]);
});
