// How far a change to the tokens reaches: the resolved sets it moves, and its kind (change-reach.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { variations, resolveSets, changeReach, reachLines, reachMarkdown, reachOf, recordReach, reachKey, TREND_FILE } from '../lib/change-reach.mjs';
import { tempDir } from './helpers.mjs';

const THEME = ':root {\n  --acme-blue: #00f;\n  --acme-action: var(--acme-blue);\n  --acme-ink: #111;\n}\n[data-theme="dark"] {\n  --acme-ink: #eee;\n}\n[data-brand="acme"] {\n  --acme-blue: #0af;\n}\n.button {\n  --button-bg: var(--acme-action);\n}\n';

test('each combination of the variations is resolved on its own, a component\'s block left out', () => {
  assert.deepEqual(variations(THEME).map((v) => v.conds.join(' ') || 'base'), ['base', 'data-theme=dark', 'data-brand=acme']);
  const r = resolveSets(THEME);
  assert.deepEqual(r.sets.map((s) => s.label), ['base', 'data-brand=acme', 'data-theme=dark', 'data-theme=dark data-brand=acme']);
  assert.equal(r.values['data-theme=dark data-brand=acme']['--acme-action'], '#0af');
  assert.equal(r.values['data-theme=dark']['--acme-ink'], '#eee');
  // A mode in a media query, and a mode class on the root, are variations too.
  const media = resolveSets(':root { --a: #fff; }\n@media (prefers-color-scheme: dark) { :root { --a: #000; } }\nhtml.hc { --a: #ff0; }');
  assert.deepEqual(media.sets.map((s) => s.label).sort(), ['.hc', '@media (prefers-color-scheme: dark)', '@media (prefers-color-scheme: dark) .hc', 'base'].sort());
  assert.equal(media.values['@media (prefers-color-scheme: dark)']['--a'], '#000');
});

test('a change is placed by how far it reaches', () => {
  const local = changeReach(THEME, THEME.replace('--acme-ink: #eee', '--acme-ink: #ddd'));
  assert.equal(local.kind, 'local');
  assert.deepEqual([local.moved, local.of], [2, 4]);
  assert.match(reachLines({ ...local, from: 'main' }).join('\n'), /only the values a variation sets for itself .* goes through as usual/);
  // The brand sets its own blue, so a base blue moves only the two sets that inherit it.
  const inherited = changeReach(THEME, THEME.replace('--acme-blue: #00f', '--acme-blue: #00e'));
  assert.equal(inherited.kind, 'inherited');
  assert.deepEqual(inherited.inherited, ['--acme-blue', '--acme-action'].filter((n) => inherited.inherited.includes(n)));
  assert.deepEqual([inherited.moved, inherited.of], [2, 4]);
  assert.match(reachLines({ ...inherited, from: 'main' })[1], /every variation inherits .* Test each combination it reaches, 2 of 4\./);
  const added = changeReach(THEME, THEME.replace('--acme-ink: #111;', '--acme-ink: #111;\n  --acme-focus: #f00;'));
  assert.equal(added.kind, 'names');
  assert.deepEqual(added.added, ['--acme-focus']);
  assert.match(reachLines({ ...added, from: 'main' })[1], /adds --acme-focus, a name every variation has to answer\. Announce it, and give it a version\./);
  const renamed = changeReach(THEME, THEME.replace('--acme-blue: #00f;', '--acme-sky: #00f;').replace('var(--acme-blue)', 'var(--acme-sky)'));
  assert.deepEqual(renamed.renamed, [['--acme-blue', '--acme-sky']]);
  const mode = changeReach(THEME, THEME + '[data-theme="dim"] { --acme-ink: #999; }\n');
  assert.equal(mode.kind, 'names');
  assert.ok(mode.newSets.includes('data-theme=dim'));
  assert.equal(changeReach(THEME, THEME).kind, null);
  assert.match(reachMarkdown({ ...added, from: 'main' }), /^\*\*How far the change reaches:\*\* values move in 4 of 4 resolved sets/);
  for (const r of [local, inherited, added, renamed, mode]) assert.ok(!reachLines({ ...r, from: 'main' }).join('\n').includes(';'), 'never a semicolon in its words');
});

test('the trend: most changes adding or renaming names says the alias layer is unfinished, each change counted once', () => {
  const dir = tempDir('reach-trend-');
  const names = changeReach(THEME, THEME.replace('--acme-ink: #111;', '--acme-ink: #111; --acme-x-1: #000;'));
  let t;
  for (let i = 0; i < 4; i++) t = recordReach(dir, { ...names, added: [`--acme-x-${i}`] }, `k${i}`);
  assert.equal(t.unfinished, false);   // too few to say
  t = recordReach(dir, names, 'k3');    // the same change read again is not counted twice
  assert.equal(t.changes.length, 4);
  t = recordReach(dir, changeReach(THEME, THEME.replace('#eee', '#ddd')), 'k9');
  assert.deepEqual([t.changes.length, t.names, t.unfinished], [5, 4, true]);
  assert.match(reachLines({ ...names, from: 'main' }, t).at(-1), /4 of the last 5 token changes added, renamed or removed a name\. The alias layer is unfinished/);
  assert.equal(JSON.parse(readFileSync(join(dir, TREND_FILE), 'utf8')).changes.length, 5);
  assert.equal(reachKey(names), reachKey({ ...names }));
});

test('the theme at its base, read from git, beside the theme as it is', () => {
  const dir = tempDir('reach-git-');
  const git = (...a) => spawnSync('git', a, { cwd: dir, encoding: 'utf8' });
  git('init', '-q'); git('config', 'user.email', 'a@example.com'); git('config', 'user.name', 'QA');
  mkdirSync(join(dir, 'src'));
  writeFileSync(join(dir, 'src/theme.css'), THEME);
  git('add', '.'); git('commit', '-qm', 'theme');
  writeFileSync(join(dir, 'src/theme.css'), THEME.replace('--acme-ink: #eee', '--acme-ink: #ddd'));
  const r = reachOf(dir, { paths: { themeCSS: 'src/theme.css' } }, { from: 'what is not committed' });
  assert.equal(r.from, 'HEAD');
  assert.equal(r.kind, 'local');
  assert.equal(reachOf(tempDir('reach-none-'), {}, {}), null);
});
