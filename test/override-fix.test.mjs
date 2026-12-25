// An advisory under a parent that will never move is fixed where it sits. Nothing here reaches the registry: npm's
// answers are given in, and the folder is one the test writes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { folders, targets, installedMajors, candidates, scopeOf, withOverride, reportLines, fixFolder } from '../lib/override-fix.mjs';
import { tempDir } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const adv = (id, range = '<8.5.10') => ({ source: 1, name: 'x', url: `https://github.com/advisories/${id}`, severity: 'high', range });

test('only a test tool folder with a lockfile is one', () => {
  const dir = tempDir('ovr-');
  for (const f of ['.a-tools', '.b-tools', '.fixtures', 'c-tools']) mkdirSync(join(dir, 'test', f), { recursive: true });
  writeFileSync(join(dir, 'test', '.a-tools', 'package-lock.json'), '{}');
  writeFileSync(join(dir, 'test', 'c-tools', 'package-lock.json'), '{}');
  assert.deepEqual(folders(dir), ['test/.a-tools']);
  assert.ok(folders(ENGINE).includes('test/.cra-tools'), 'the repository\'s own are found');
});

test('an override is for a package that carries the advisory itself, is not a dependency, and is not answered', () => {
  const audit = { vulnerabilities: {
    postcss: { isDirect: false, severity: 'high', via: [adv('GHSA-aaaa-1111-aaaa'), adv('GHSA-bbbb-2222-bbbb'), adv('GHSA-bbbb-2222-bbbb')], nodes: ['node_modules/postcss'] },
    'resolve-url-loader': { isDirect: false, severity: 'high', via: ['postcss'] },
    'react-scripts': { isDirect: true, severity: 'high', via: [adv('GHSA-cccc-3333-cccc')] },
    svgo: { isDirect: false, severity: 'medium', via: [adv('GHSA-dddd-4444-dddd')] },
  } };
  assert.deepEqual(targets(audit), [
    { name: 'postcss', ids: ['GHSA-aaaa-1111-aaaa', 'GHSA-bbbb-2222-bbbb'], severity: 'high', nodes: ['node_modules/postcss'] },
    { name: 'svgo', ids: ['GHSA-dddd-4444-dddd'], severity: 'medium', nodes: [] },
  ], 'one only through a child is fixed by the child; a dependency is Dependabot\'s');
  assert.deepEqual(targets(audit, ['GHSA-dddd-4444-dddd', 'GHSA-aaaa-1111-aaaa']).map((t) => [t.name, t.ids]), [['postcss', ['GHSA-bbbb-2222-bbbb']]], 'an answered advisory is a person\'s decision that it stays');
  assert.deepEqual(targets({}), [], 'a clean audit is nothing');
});

test('every copy the lockfile installs, at any depth', () => {
  const lock = { packages: {
    '': { name: 'x' },
    'node_modules/postcss': { version: '8.4.31' },
    'node_modules/next/node_modules/postcss': { version: '8.4.31' },
    'node_modules/svgo': { version: '1.3.2' },
    'node_modules/@svgr/plugin-svgo/node_modules/svgo': { version: '2.8.0' },
    'node_modules/not-svgo': { version: '9.0.0' },
  } };
  assert.deepEqual(installedMajors(lock, 'postcss'), [8]);
  assert.deepEqual(installedMajors(lock, 'svgo'), [1, 2]);
  assert.deepEqual(installedMajors(lock, 'gone'), []);
  assert.deepEqual(installedMajors(lock, 'svgo', ['node_modules/@svgr/plugin-svgo/node_modules/svgo']), [2], 'only the copies named, when some are');
});

// The lint tools' parse5 on 22 December 2026: the advisory reached the 7 the a11y plugin asks for, and none of the
// three others (4 under dom5, 6 under a tree adapter, 8 already patched), but every copy was pinned down to 4.
const parse5Lock = { packages: {
  '': { dependencies: { 'eslint-plugin-lit-a11y': '5' } },
  'node_modules/eslint-plugin-lit-a11y': { version: '5.1.3', dependencies: { dom5: '^3.0.1', 'eslint-plugin-lit': '^2.0.0', parse5: '^7.1.2', 'parse5-htmlparser2-tree-adapter': '^6.0.1' } },
  'node_modules/parse5': { version: '7.3.0' },
  'node_modules/dom5': { version: '3.0.1', dependencies: { parse5: '^4.0.0' } },
  'node_modules/dom5/node_modules/parse5': { version: '4.0.0' },
  'node_modules/parse5-htmlparser2-tree-adapter': { version: '6.0.1', dependencies: { parse5: '^6.0.1' } },
  'node_modules/parse5-htmlparser2-tree-adapter/node_modules/parse5': { version: '6.0.1' },
  'node_modules/eslint-plugin-lit': { version: '2.3.1', dependencies: { parse5: '^8.0.1', 'parse5-htmlparser2-tree-adapter': '^8.0.1' } },
  'node_modules/eslint-plugin-lit/node_modules/parse5': { version: '8.1.1' },
  'node_modules/eslint-plugin-lit/node_modules/parse5-htmlparser2-tree-adapter': { version: '8.0.2', dependencies: { parse5: '^8.1.1' } },
} };

test('a copy the advisory does not reach sets no floor', () => {
  assert.deepEqual(installedMajors(parse5Lock, 'parse5'), [4, 6, 7, 8]);
  assert.deepEqual(installedMajors(parse5Lock, 'parse5', ['node_modules/parse5']), [7]);
  assert.deepEqual(candidates(['4.0.0', '6.0.1', '7.3.0', '8.1.1'], installedMajors(parse5Lock, 'parse5', ['node_modules/parse5'])), ['7.3.0', '8.1.1'], 'never below the copy the advisory is on');
});

test('the override reaches the affected copies alone, each other copy beneath held by its own chain', () => {
  assert.deepEqual(scopeOf(parse5Lock, 'parse5', ['node_modules/parse5']), {
    'eslint-plugin-lit-a11y': {
      dom5: { parse5: '^4.0.0' },
      'parse5-htmlparser2-tree-adapter': { parse5: '^6.0.1' },
      'eslint-plugin-lit': { parse5: '^8.0.1', 'parse5-htmlparser2-tree-adapter': { parse5: '^8.1.1' } },
    },
  }, 'two tree adapters of one name, each held to its own range');
  const every = ['node_modules/parse5', 'node_modules/dom5/node_modules/parse5', 'node_modules/parse5-htmlparser2-tree-adapter/node_modules/parse5', 'node_modules/eslint-plugin-lit/node_modules/parse5'];
  assert.equal(scopeOf(parse5Lock, 'parse5', every), null, 'every copy affected is the folder\'s override');
  assert.equal(scopeOf(parse5Lock, 'parse5', []), null, 'none named is the folder\'s override, as before');
});

test('a scoped override sits under its parent, the folder\'s others kept, and comes out whole', () => {
  const pkg = { private: true, overrides: { minimatch: '^11.0.10', 'eslint-plugin-lit-a11y': { 'lit-element': '^4.0.0' } } };
  const scope = { 'eslint-plugin-lit-a11y': { dom5: { parse5: '^4.0.0' } } };
  assert.deepEqual(withOverride(pkg, 'parse5', '^8.1.1', scope).overrides, {
    'eslint-plugin-lit-a11y': { 'lit-element': '^4.0.0', dom5: { parse5: '^4.0.0' }, parse5: '^8.1.1' },
    minimatch: '^11.0.10',
  });
  assert.deepEqual(withOverride(withOverride(pkg, 'parse5', '^8.1.1', scope), 'parse5', null, scope), pkg, 'taken out, the rest is as it was');
  assert.deepEqual(withOverride({ overrides: { dom5: '^3.0.1' } }, 'parse5', '^4.0.1', { dom5: {} }).overrides, { dom5: { '.': '^3.0.1', parse5: '^4.0.1' } }, 'a plain range already there is npm\'s "." for it');
});

test('the smallest move first: the newest of the major installed, then each newer major\'s newest', () => {
  const versions = ['1.3.2', '2.8.0', '2.8.4', '2.10.1', '3.0.0-rc.1', '3.3.2', '4.0.0', '4.0.1-beta.2'];
  assert.deepEqual(candidates(versions, [2]), ['2.10.1', '3.3.2', '4.0.0'], 'never an older major, never a prerelease');
  assert.deepEqual(candidates(versions, [1, 2]), ['1.3.2', '2.10.1', '3.3.2', '4.0.0'], 'from the lowest copy installed');
  assert.deepEqual(candidates([], [8]), []);
});

test('an override is added among the others, which are kept and sorted', () => {
  const pkg = { private: true, dependencies: { next: '15' }, overrides: { uuid: '^11.1.1' } };
  assert.deepEqual(withOverride(pkg, 'postcss', '^8.5.32'), { private: true, dependencies: { next: '15' }, overrides: { postcss: '^8.5.32', uuid: '^11.1.1' } });
  assert.deepEqual(withOverride(pkg, 'uuid', null), { private: true, dependencies: { next: '15' } }, 'none left is no overrides key');
  assert.deepEqual(pkg.overrides, { uuid: '^11.1.1' }, 'the package.json given is not changed');
});

test('what it says: what was overridden, then what no release fixes yet', () => {
  const lines = reportLines([
    { name: 'postcss', folder: 'test/.next-tools', severity: 'high', ids: ['GHSA-aaaa-1111-aaaa'], range: '^8.5.32' },
    { name: 'left-pad', folder: 'test/.cra-tools', severity: 'low', ids: ['GHSA-eeee-5555-eeee'], range: null },
  ]);
  assert.equal(lines[0], 'Overridden, each to a version npm audit then finds clean:');
  assert.match(lines[2], /^- \*\*postcss\*\* `\^8\.5\.32` in test\/\.next-tools \(high\): \[GHSA-aaaa-1111-aaaa\]\(https:\/\/github\.com\/advisories\/GHSA-aaaa-1111-aaaa\)$/);
  assert.ok(lines.includes('- **left-pad** in test/.cra-tools (low): GHSA-eeee-5555-eeee'));
  assert.deepEqual(reportLines([]), []);
});

// A folder and an npm that answers as the registry would: postcss is fixed in 8.5.32, and nothing fixes left-pad.
function fakeNpm(dir) {
  const calls = [];
  const run = (args) => {
    calls.push(args.join(' '));
    const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
    const o = pkg.overrides ?? {};
    if (args[0] === 'view') return JSON.stringify(args[1] === 'postcss' ? ['7.0.39', '8.4.31', '8.5.32', '9.0.0-alpha.1'] : ['1.3.0']);
    if (args[0] === 'install') return '';
    const v = {};
    if (o.postcss !== '^8.5.32') v.postcss = { isDirect: false, severity: 'high', via: [adv('GHSA-aaaa-1111-aaaa')] };
    v['left-pad'] = { isDirect: false, severity: 'low', via: [adv('GHSA-eeee-5555-eeee')] };
    return JSON.stringify({ vulnerabilities: v });
  };
  return { run, calls };
}

test('the version npm audit clears is kept; with none, package.json is as it was', () => {
  const dir = tempDir('ovr-');
  const folder = join(dir, 'test', '.x-tools');
  mkdirSync(folder, { recursive: true });
  const original = { private: true, dependencies: { next: '15' }, overrides: { uuid: '^11.1.1' } };
  writeFileSync(join(folder, 'package.json'), `${JSON.stringify(original, null, 2)}\n`);
  writeFileSync(join(folder, 'package-lock.json'), JSON.stringify({ packages: { 'node_modules/postcss': { version: '8.4.31' }, 'node_modules/left-pad': { version: '1.3.0' } } }));
  const npm = fakeNpm(folder);
  const results = fixFolder(dir, 'test/.x-tools', { run: npm.run });
  assert.deepEqual(results.map((r) => [r.name, r.range]), [['left-pad', null], ['postcss', '^8.5.32']]);
  assert.deepEqual(JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8')).overrides, { postcss: '^8.5.32', uuid: '^11.1.1' });
  assert.ok(npm.calls.every((c) => !/^install/.test(c) || /--package-lock-only/.test(c) && /--ignore-scripts/.test(c)), 'nothing installed, no script run');
  assert.ok(!npm.calls.some((c) => /postcss@?\^?7/.test(c)), 'an older major is never tried');
});

test('only some copies affected: tried from theirs, written under their parent, and said so', () => {
  const dir = tempDir('ovr-');
  const folder = join(dir, 'test', '.y-tools');
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, 'package.json'), `${JSON.stringify({ private: true, dependencies: { 'eslint-plugin-lit-a11y': '5' } }, null, 2)}\n`);
  writeFileSync(join(folder, 'package-lock.json'), JSON.stringify(parse5Lock));
  const tried = [];
  const run = (args) => {
    if (args[0] === 'view') return JSON.stringify(['4.0.0', '6.0.1', '7.3.0', '8.1.1']);
    if (args[0] === 'install') { tried.push(JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8')).overrides?.['eslint-plugin-lit-a11y']?.parse5 ?? null); return ''; }
    const o = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8')).overrides ?? {};
    if (o['eslint-plugin-lit-a11y']?.parse5 === '^8.1.1') return JSON.stringify({ vulnerabilities: {} });
    return JSON.stringify({ vulnerabilities: { parse5: { isDirect: false, severity: 'high', via: [adv('GHSA-wp8c-jm64-5g84', '>=7.0.0 <8.1.1')], nodes: ['node_modules/parse5'] } } });
  };
  const [r] = fixFolder(dir, 'test/.y-tools', { run });
  assert.deepEqual(tried, ['^7.3.0', '^8.1.1'], 'nothing below the affected copy\'s major is tried');
  assert.equal(r.range, '^8.1.1');
  assert.deepEqual(r.parents, ['eslint-plugin-lit-a11y']);
  const o = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8')).overrides;
  assert.equal(o.parse5, undefined, 'never the folder\'s own, which would move every copy');
  assert.deepEqual(o['eslint-plugin-lit-a11y'].dom5, { parse5: '^4.0.0' });
  assert.match(reportLines([{ ...r, folder: 'test/.y-tools' }])[2], /`\^8\.1\.1` under eslint-plugin-lit-a11y in test\/\.y-tools/);
});

test('every day, after Dependabot, with the checks main requires started on its branch', () => {
  const wf = readFileSync(join(ENGINE, '.github', 'workflows', 'overrides.yml'), 'utf8');
  assert.match(wf, /node lib\/override-fix\.mjs fix/);
  assert.match(wf, /cron: '\d+ (8|9|1\d) \* \* \*'/, 'daily, after the 07:00 Dependabot run');
  assert.match(wf, /private-check\.mjs --text/, 'its own words are checked before they are posted');
  assert.match(wf, /gh pr merge [^\n]*--auto/);
  // Opened with the default token, its own runs wait for an approval and dispatched runs are not counted (#881).
  assert.match(wf, /GH_TOKEN: \$\{\{ secrets\.UPDATE_BEHIND_TOKEN \|\| github\.token \}\}/, 'pushed and opened as the owner');
  assert.match(wf, /git push --force "https:\/\/x-access-token:\$\{GH_TOKEN\}@/, 'the push is the owner\'s too, not the checkout\'s');
  assert.match(wf, /persist-credentials: false/, 'no token sits in git while npm runs');
  for (const w of ['tests', 'privacy', 'codeql']) {
    assert.match(wf, new RegExp(`\\b${w}\\.yml\\b`), `${w} is started on its branch`);
    assert.match(readFileSync(join(ENGINE, '.github', 'workflows', `${w}.yml`), 'utf8'), /^\s+workflow_dispatch:/m, `${w}.yml can be started`);
  }
  assert.match(readFileSync(join(ENGINE, '.github', 'workflows', 'privacy.yml'), 'utf8'), /workflow_dispatch' && 'origin\/main'/, 'started by hand, it checks every commit since main');
});

// The step that asks whether one is open, run as the workflow runs it, with a gh that answers in its place.
test('an open one is left alone, one that conflicts with main is made again', () => {
  // On Windows the bash on the path can be WSL's: Git Bash is found up from the git that is on it.
  const gitBash = () => { for (let d = dirname(execFileSync('where', ['git'], { encoding: 'utf8' }).split(/\r?\n/)[0]); d !== dirname(d); d = dirname(d)) if (existsSync(join(d, 'bin', 'bash.exe'))) return join(d, 'bin', 'bash.exe'); return null; };
  const bash = process.platform === 'win32' ? gitBash() : 'bash';
  assert.ok(bash, 'Git Bash is found beside git');
  const wf = readFileSync(join(ENGINE, '.github', 'workflows', 'overrides.yml'), 'utf8');
  const lines = wf.split(/\r?\n/);
  const from = lines.indexOf('        run: |', lines.indexOf('        id: open')) + 1;
  const to = lines.findIndex((l, i) => i > from && /^ {6}- /.test(l));
  const script = lines.slice(from, to).map((l) => l.slice(10)).join('\n');
  const asked = (...answers) => {
    const dir = tempDir('overrides-').replaceAll('\\', '/');
    writeFileSync(join(dir, 'answers'), answers.join('\n') + '\n');
    const gh = `gh() { head -1 "${dir}/answers"; sed 1d "${dir}/answers" > "${dir}/rest"; mv "${dir}/rest" "${dir}/answers"; }; sleep() { :; }\n`;
    execFileSync(bash, ['-e', '-c', gh + script], { env: { ...process.env, GITHUB_REPOSITORY: 'acme/engine', GITHUB_OUTPUT: join(dir, 'out') } });
    return readFileSync(join(dir, 'out'), 'utf8').trim().split('\n');
  };
  assert.deepEqual(asked(''), ['open=false'], 'none open: one is made');
  assert.deepEqual(asked('12 MERGEABLE'), ['open=true'], 'one that can merge is waited for');
  assert.deepEqual(asked('12 CONFLICTING'), ['open=false', 'again=12'], 'one in conflict is made again, in the same pull request');
  assert.deepEqual(asked('12 UNKNOWN', '12 CONFLICTING'), ['open=false', 'again=12'], 'not worked out yet: asked again');
  assert.deepEqual(asked(...Array(6).fill('12 UNKNOWN')), ['open=true'], 'never worked out: left for the next run');
  assert.match(wf, /if \[ -n "\$AGAIN" \]; then\r?\n\s+gh pr edit "\$AGAIN"/, 'its description is written again, no second one opened');
});
