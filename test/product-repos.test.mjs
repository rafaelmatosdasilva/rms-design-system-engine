// Products added by their repository (product-repos.mjs): the address read in any form people paste, products.json
// written, the code fetched read-only, and why a fetch failed said in words. Invented products only (Acme).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { addProduct, fetchFailures, fetchProducts, fetchedDir, fetchedProductDirs, listedProducts, repoOf } from '../lib/product-repos.mjs';
import { titleOf } from '../lib/product-list.mjs';
import { tempDir } from './helpers.mjs';

const put = (dir, rel, text = '') => { mkdirSync(join(dir, rel, '..'), { recursive: true }); writeFileSync(join(dir, rel), text); };
const list = (dir) => JSON.parse(readFileSync(join(dir, 'products.json'), 'utf8')).products;
// A git that clones by making the folder with a package.json, or fails as git says a missing repository. A node script,
// so it runs the same on Windows, where a shell script is not a command.
const fakeGit = (dir, fail = false) => {
  const f = join(dir, fail ? 'git-fails.mjs' : 'git-ok.mjs');
  writeFileSync(f, fail ? "process.stderr.write('remote: Repository not found.\\n'); process.exit(128);\n"
    : "import { mkdirSync, writeFileSync } from 'node:fs'; import { join } from 'node:path';\n"
      + "const last = process.argv.at(-1); mkdirSync(last, { recursive: true }); writeFileSync(join(last, 'package.json'), '{}');\n");
  return [process.execPath, f];
};

test('a repository read in every form people paste it', () => {
  const want = { repo: 'acme/gallery-app', host: 'github.com', url: 'https://github.com/acme/gallery-app.git', key: 'gallery-app' };
  for (const t of ['acme/gallery-app', 'github.com/acme/gallery-app', 'https://github.com/acme/gallery-app', 'https://github.com/acme/gallery-app.git',
    'git@github.com:acme/gallery-app.git', 'https://github.com/acme/gallery-app/tree/main/src', ' https://github.com/acme/gallery-app/ ']) {
    assert.deepEqual(repoOf(t), want, t);
  }
  assert.equal(repoOf('https://gitlab.com/acme/web/store/-/tree/main').repo, 'acme/web/store', 'a GitLab group\'s project');
  assert.equal(repoOf('https://gitlab.com/acme/web/store').host, 'gitlab.com');
  assert.equal(repoOf('acme/store', 'gitlab.acme.dev').url, 'https://gitlab.acme.dev/acme/store.git', 'owner/name on the system\'s own host');
  for (const bad of ['', 'gallery-app', 'not a link', 'https://example.com', null]) assert.equal(repoOf(bad), null, String(bad));
});

test('a product added to products.json: made when missing, never twice, renamed when a new name is given', () => {
  const d = tempDir('prod-add-');
  assert.deepEqual(addProduct(d, 'acme/gallery-app'), { added: true, entry: repoOf('acme/gallery-app'), name: undefined });
  assert.deepEqual(list(d), [{ repo: 'acme/gallery-app' }], 'its host only when not the system\'s');
  assert.equal(addProduct(d, 'https://github.com/acme/gallery-app').already, true, 'the same repository, written another way');
  assert.equal(addProduct(d, 'acme/gallery-app', { name: '  Gallery   App ' }).renamed, true);
  assert.deepEqual(list(d), [{ repo: 'acme/gallery-app', name: 'Gallery App' }]);
  assert.equal(addProduct(d, 'acme/gallery-app', { name: 'Gallery App' }).already, true, 'the same name: nothing changes');
  addProduct(d, 'https://gitlab.com/acme/store', { name: "O'Brien Store" });
  assert.deepEqual(list(d)[1], { repo: 'acme/store', host: 'gitlab.com', name: "O'Brien Store" });
  assert.match(addProduct(d, 'gallery').error, /not a repository address/);
  put(d, 'products.json', '{ broken');
  assert.match(addProduct(d, 'acme/x').error, /could not be read/, 'a broken file is said, never overwritten');
  const e = tempDir('prod-keep-');
  put(e, 'products.json', JSON.stringify({ note: 'kept', products: [{ repo: 'acme/a', extra: 1 }] }));
  addProduct(e, 'acme/b');
  assert.deepEqual(JSON.parse(readFileSync(join(e, 'products.json'), 'utf8')), { note: 'kept', products: [{ repo: 'acme/a', extra: 1 }, { repo: 'acme/b' }] }, 'the rest kept as it was');
  assert.deepEqual(listedProducts(e).map((p) => p.key), ['a', 'b']);
});

test('the code fetched read-only, and a failure said in words, the rest going on', () => {
  const d = tempDir('prod-fetch-');
  addProduct(d, 'acme/gallery-app-' + process.pid);
  addProduct(d, 'acme/missing-app-' + process.pid);
  const ok = fakeGit(d), bad = fakeGit(d, true);
  const gallery = 'gallery-app-' + process.pid;
  assert.deepEqual(fetchProducts(d, { offline: true }), { fetched: [], failed: [] }, 'offline: nothing fetched, nothing tried');
  const once = fetchProducts(d, { git: ok });
  assert.deepEqual(once.fetched.sort(), [gallery, 'missing-app-' + process.pid].sort());
  assert.ok(existsSync(join(fetchedDir(d, gallery), 'package.json')));
  assert.deepEqual(Object.keys(fetchedProductDirs(d)).sort(), once.fetched.sort(), 'the copies read for the Products page');
  const failing = tempDir('prod-fail-');
  addProduct(failing, 'acme/missing-app-' + process.pid);
  const f = fetchProducts(failing, { git: bad });
  assert.deepEqual(f.failed, [{ key: 'missing-app-' + process.pid, repo: 'acme/missing-app-' + process.pid, why: 'not found: check the address' }]);
  assert.deepEqual(fetchFailures(failing), f.failed, 'kept for the Products page to say');
});

test('a year of history fetched with the code, and its newest commit alone where there is none in the year', () => {
  const d = tempDir('prod-year-'), log = join(d, 'asked.txt'), f = join(d, 'git-year.mjs');
  writeFileSync(f, "import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs'; import { join } from 'node:path';\n"
    + `appendFileSync(${JSON.stringify(log)}, process.argv.slice(2, -1).join(' ') + '\\n');\n`
    + "if (process.argv.some((a) => a.startsWith('--shallow-since=')) && process.argv.at(-1).includes('old-app')) { process.stderr.write('fatal: error processing shallow info: 4\\n'); process.exit(128); }\n"
    + "const last = process.argv.at(-1); mkdirSync(last, { recursive: true }); writeFileSync(join(last, 'package.json'), '{}');\n");
  addProduct(d, 'acme/new-app-' + process.pid); addProduct(d, 'acme/old-app-' + process.pid);
  assert.equal(fetchProducts(d, { git: [process.execPath, f] }).fetched.length, 2);
  const asked = readFileSync(log, 'utf8').trim().split('\n');
  assert.equal(asked.length, 3);
  assert.match(asked[0], /^clone --shallow-since=\d{4}-\d\d-\d\d --quiet /);
  assert.match(asked[2], /^clone --depth 1 --quiet /, 'the older one again, its newest commit alone');
});

test('a product\'s name from its README: its first title, never a badge or a word every README has', () => {
  const d = tempDir('prod-title-');
  assert.equal(titleOf(d), null, 'no README');
  put(d, 'README.md', '[![build](https://x/badge.svg)](https://x)\n\n# Gallery App\n\nPhotos.\n');
  assert.equal(titleOf(d), 'Gallery App');
  put(d, 'README.md', '# README\n\nText.\n');
  assert.equal(titleOf(d), null, 'a word every README has is no name');
});
