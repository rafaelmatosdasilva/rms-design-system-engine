// The tests a push runs (test/affected.mjs) and the shared tool installs (test/tools.mjs): what a change reaches is
// never left out, and a moved lockfile is a new install.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { affected, closureOf, relativeRefs, names, withoutBrowser, QUICK, ALWAYS } from './affected.mjs';
import { keyOf, GATE, allTools } from './tools.mjs';

const files = {
  'test/a.test.mjs': "import { x } from '../lib/a.mjs';\n",
  'test/b.test.mjs': "const page = readFileSync(join(ROOT, 'docs', 'features.md'), 'utf8');\n",
  'test/c.test.mjs': "import { y } from '../lib/c.mjs';\n",
  'test/slow.test.mjs': "import { z } from '../lib/z.mjs';\n",
  'test/lint.test.mjs': '',
  'test/skill-evals.test.mjs': '',
  'lib/a.mjs': "export { deep } from './deep.mjs';\n",
  'lib/deep.mjs': "const t = new URL('../templates/page.html', import.meta.url);\n",
  'lib/c.mjs': "for (const f of readdirSync(join(ROOT, 'cookbook'))) {}\n",
  'lib/z.mjs': '',
};
const tests = ['a.test.mjs', 'b.test.mjs', 'c.test.mjs', 'slow.test.mjs', 'lint.test.mjs', 'skill-evals.test.mjs'];
const weights = { 'a.test.mjs': 30, 'b.test.mjs': 30, 'c.test.mjs': 30, 'slow.test.mjs': 400, 'lint.test.mjs': 20, 'skill-evals.test.mjs': 4 };
const run = (changed, w = weights) => {
  const memo = new Map();
  const read = (p) => { if (!(p in files)) throw new Error('none'); return files[p]; };
  return affected({ changed, tests, weights: w, closures: (p) => closureOf(p, read, memo), texts: (p) => files[p] ?? '' });
};

test('a change runs the tests that import it, however deep, and the ones that name it', () => {
  const r = run(['lib/deep.mjs']);
  assert.equal(r.why['a.test.mjs'], 'imports lib/deep.mjs');
  assert.equal(r.full, false);
  assert.ok(!r.files.includes('slow.test.mjs'));
  // A file read by URL, by path, or by listing its folder.
  assert.equal(run(['templates/page.html']).why['a.test.mjs'], 'imports templates/page.html');
  assert.equal(run(['docs/features.md']).why['b.test.mjs'], 'names docs/features.md');
  assert.equal(run(['cookbook/new-recipe.md']).why['c.test.mjs'], 'names cookbook/new-recipe.md');
  // A changed test runs itself.
  assert.equal(run(['test/slow.test.mjs']).why['slow.test.mjs'], 'changed');
});

test('a name every project has counts only where the test names it itself', () => {
  files['lib/agent-files.mjs'] = "writeFileSync(join(dir, 'CLAUDE.md'), rules);\n";
  files['test/a.test.mjs'] = "import { x } from '../lib/a.mjs';\nimport { w } from '../lib/agent-files.mjs';\n";
  files['test/c.test.mjs'] = "import { y } from '../lib/c.mjs';\nconst rules = readFileSync(join(ROOT, 'CLAUDE.md'), 'utf8');\n";
  try {
    const r = run(['CLAUDE.md']);
    assert.equal(r.why['a.test.mjs'], undefined);
    assert.equal(r.why['c.test.mjs'], 'names CLAUDE.md');
    // A file of the repository's own .github or docs folder, likewise.
    files['lib/agent-files.mjs'] = "writeFileSync(join(dir, '.github', 'dependabot.yml'), yml);\n";
    assert.equal(run(['.github/dependabot.yml']).why['a.test.mjs'], undefined);
  } finally {
    delete files['lib/agent-files.mjs'];
    files['test/a.test.mjs'] = "import { x } from '../lib/a.mjs';\n";
    files['test/c.test.mjs'] = "import { y } from '../lib/c.mjs';\n";
  }
});

test('the quick files and the always ones run whatever changed', () => {
  const r = run(['lib/nothing-imports-this.mjs'], { ...weights, 'b.test.mjs': QUICK });
  assert.equal(r.why['b.test.mjs'], 'quick');
  for (const t of ALWAYS) assert.equal(r.why[t], 'always');
  assert.ok(!r.files.includes('a.test.mjs'));
});

test('a change that reaches most of the suite runs all of it', () => {
  const r = run(['lib/z.mjs']);
  assert.equal(r.full, true);
  assert.deepEqual(r.files, tests);
});

test('the run before a push leaves the browser tests to GitHub, but for one the change adds or edits', () => {
  const text = { 'test/a.test.mjs': 'const chrome = findChrome();', 'test/b.test.mjs': 'await launchChrome()', 'test/c.test.mjs': 'plain' };
  const texts = (p) => text[p] ?? '';
  assert.deepEqual(withoutBrowser(['a.test.mjs', 'b.test.mjs', 'c.test.mjs'], ['lib/x.mjs'], texts), ['c.test.mjs']);
  assert.deepEqual(withoutBrowser(['a.test.mjs', 'b.test.mjs', 'c.test.mjs'], ['test/b.test.mjs'], texts), ['b.test.mjs', 'c.test.mjs']);
});

test('a test that drives Chrome through a module of the test folder is left to GitHub too', () => {
  const text = {
    'test/one.test.mjs': "import './suite.mjs';", 'test/suite.mjs': 'const chrome = findChrome();',
    'test/two.test.mjs': "import '../lib/cdp.mjs';", 'lib/cdp.mjs': 'export function launchChrome() {}',
  };
  const texts = (p) => text[p] ?? '';
  const closures = (p) => new Set([p, ...(p === 'test/one.test.mjs' ? ['test/suite.mjs'] : ['lib/cdp.mjs'])]);
  // The engine's own code defines the browser calls, so reaching it is not driving Chrome.
  assert.deepEqual(withoutBrowser(['one.test.mjs', 'two.test.mjs'], [], texts, closures), ['two.test.mjs']);
  assert.deepEqual(withoutBrowser(['one.test.mjs', 'two.test.mjs'], ['test/one.test.mjs'], texts, closures), ['one.test.mjs', 'two.test.mjs']);
});

test('references and names are read as the code writes them', () => {
  assert.deepEqual(relativeRefs("import a from './a.mjs'; await import(\"../lib/b.mjs\"); const c = `./c.json`;"), ['./a.mjs', '../lib/b.mjs', './c.json']);
  assert.equal(names("join(ROOT, 'docs')", 'docs/setup.md'), true);
  assert.equal(names("'lib'", 'lib/x.mjs'), false);   // the code folders name nothing by folder
  assert.equal(names('CLAUDE.md says', 'CLAUDE.md'), true);
});

test('an install is keyed by its lockfile, its package.json, the Node and the system', () => {
  const k = keyOf('vue', 'lock', 'pkg', '22', 'darwin-arm64');
  assert.match(k, /^vue-[0-9a-f]{16}$/);
  assert.notEqual(k, keyOf('vue', 'lock2', 'pkg', '22', 'darwin-arm64'));
  assert.notEqual(k, keyOf('vue', 'lock', 'pkg', '24', 'darwin-arm64'));
  assert.notEqual(k, keyOf('vue', 'lock', 'pkg', '22', 'linux-x64'));
  assert.equal(k, keyOf('vue', 'lock', 'pkg', '22', 'darwin-arm64'));
});

test('the gate names only tool folders the repository has, and CI installs every one of them', async () => {
  const { readFileSync } = await import('node:fs');
  const have = allTools();
  for (const n of GATE) assert.ok(have.includes(n), `test/.${n}-tools has no lockfile`);
  const ci = readFileSync(new URL('../.github/workflows/tests.yml', import.meta.url), 'utf8');
  for (const n of GATE) assert.ok(ci.includes(`test/.${n}-tools`), `tests.yml does not install test/.${n}-tools`);
});
