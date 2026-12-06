// An advisory under a parent that will never move is fixed where it sits. Nothing here reaches the registry: npm's
// answers are given in, and the folder is one the test writes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { folders, targets, installedMajors, candidates, withOverride, reportLines, fixFolder } from '../lib/override-fix.mjs';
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
    postcss: { isDirect: false, severity: 'high', via: [adv('GHSA-aaaa-1111-aaaa'), adv('GHSA-bbbb-2222-bbbb'), adv('GHSA-bbbb-2222-bbbb')] },
    'resolve-url-loader': { isDirect: false, severity: 'high', via: ['postcss'] },
    'react-scripts': { isDirect: true, severity: 'high', via: [adv('GHSA-cccc-3333-cccc')] },
    svgo: { isDirect: false, severity: 'medium', via: [adv('GHSA-dddd-4444-dddd')] },
  } };
  assert.deepEqual(targets(audit), [
    { name: 'postcss', ids: ['GHSA-aaaa-1111-aaaa', 'GHSA-bbbb-2222-bbbb'], severity: 'high' },
    { name: 'svgo', ids: ['GHSA-dddd-4444-dddd'], severity: 'medium' },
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
