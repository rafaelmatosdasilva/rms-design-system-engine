// A product that carries a copy of the system's component files instead of installing it (product-copy.mjs), which
// release the copy is from, and a private product fetched with the person's token (product-repos.mjs).
// Fixtures built here, invented names only (Acme).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync, readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { detectCopies, recordedVersion, systemTags, systemComponentFiles } from '../lib/product-copy.mjs';
import { productList } from '../lib/product-list.mjs';
import { authEnv, fetchProducts, addProduct, tokenFor } from '../lib/product-repos.mjs';
import { tempDir } from './helpers.mjs';

const put = (dir, rel, text = '') => { mkdirSync(join(dir, rel, '..'), { recursive: true }); writeFileSync(join(dir, rel), text); };
let tick = 1767225600;   // each commit a day on from the last, so tags order by the commit they name
const git = (cwd, ...args) => execFileSync('git', ['-c', 'user.email=qa@example.com', '-c', 'user.name=QA', '-c', 'commit.gpgsign=false', '-c', 'tag.gpgsign=false', ...args], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, GIT_COMMITTER_DATE: `${tick += 86400} +0000`, GIT_AUTHOR_DATE: `${tick} +0000` } });

// One component per framework, each a file of its own kind. v is a revision of its text, so a file can differ.
const FLAVOURS = {
  vue: { ext: 'vue', file: (n, v) => `<template><button class="acme-${n}">${n} ${v}</button></template>\n<script>export default { name: '${n}' };</script>\n` },
  react: { ext: 'jsx', cap: true, file: (n, v) => `export function ${n[0].toUpperCase() + n.slice(1)}() { return <button className="acme-${n}">${n} ${v}</button>; }\n` },
  angular: { ext: 'component.ts', file: (n, v) => `import { Component } from '@angular/core';\n@Component({ selector: 'acme-${n}', template: '<button class="acme-${n}">${n} ${v}</button>' })\nexport class ${n[0].toUpperCase() + n.slice(1)}Component {}\n` },
  lit: { ext: 'ts', file: (n, v) => `import { LitElement, html } from 'lit';\nexport class Acme${n[0].toUpperCase() + n.slice(1)} extends LitElement { render() { return html\`<button class="acme-${n}">${n} ${v}</button>\`; } }\n` },
  'custom element': { ext: 'js', file: (n, v) => `class Acme${n[0].toUpperCase() + n.slice(1)} extends HTMLElement { connectedCallback() { this.innerHTML = '<button class="acme-${n}">${n} ${v}</button>'; } }\ncustomElements.define('acme-${n}', Acme${n[0].toUpperCase() + n.slice(1)});\n` },
};
const NAMES = ['button', 'card', 'badge', 'toggle', 'tabs'];
const FOLDER = 'src/components/library';
const write = (dir, flavour, folder, rev = {}) => {
  const f = FLAVOURS[flavour];
  for (const n of NAMES) put(dir, `${folder}/${n}/${f.cap ? n[0].toUpperCase() + n.slice(1) : n}.${f.ext}`, f.file(n, rev[n] ?? 1));
};

// A system: a git checkout holding its component files, with the releases tagged as the files stood at each.
function system(flavour) {
  const d = tempDir('copy-sys-');
  put(d, 'package.json', JSON.stringify({ name: '@acme/system', version: '1.0.0' }));
  put(d, 'ds-config.json', '{}');
  git(d, 'init', '-q'); git(d, 'checkout', '-q', '-b', 'main');
  write(d, flavour, FOLDER);
  git(d, 'add', '-A'); git(d, 'commit', '-q', '-m', 'one'); git(d, 'tag', 'v1.0.0');
  write(d, flavour, FOLDER, { card: 2 });
  git(d, 'add', '-A'); git(d, 'commit', '-q', '-m', 'two'); git(d, 'tag', 'CR-01012026');
  write(d, flavour, FOLDER, { card: 2, badge: 3, toggle: 3 });
  git(d, 'add', '-A'); git(d, 'commit', '-q', '-m', 'three'); git(d, 'tag', 'v1.1.0');
  write(d, flavour, FOLDER, { card: 2, badge: 3, toggle: 3, tabs: 4 });   // after the last tag: the system's own work since
  return d;
}
const product = (flavour, rev, { folder = 'app/shared/library', extra = {} } = {}) => {
  const p = tempDir('copy-prod-');
  put(p, 'package.json', JSON.stringify({ name: 'acme-app', ...extra }));
  write(p, flavour, folder, rev);
  put(p, `${folder}/../../views/Home.vue`, '<template><p>home</p></template>');
  return { name: 'acme-app', dir: p, uses: null };
};

for (const flavour of Object.keys(FLAVOURS)) {
  test(`${flavour}: a copy of the system's files is found by path and content, and its release is the closest tag`, () => {
    const sys = system(flavour);
    const sf = systemComponentFiles(sys, {});
    assert.equal(sf.files.length, NAMES.length, 'the system\'s component files');
    // The copy sits in a folder of its own name in the product, at the paths the system has inside its component folder.
    const same = product(flavour, { card: 2, badge: 3, toggle: 3 });                    // exactly v1.1.0
    let c = detectCopies(sys, {}, [same])['acme-app'];
    assert.equal(c.folder, 'app/shared/library');
    assert.equal(c.same, 4, 'the files unchanged since v1.1.0: all but the one the system changed after it');
    assert.equal(c.changed, 1);
    assert.deepEqual(c.release, { from: 'tags', tag: 'v1.1.0', differ: 0, behind: false, newest: 'v1.1.0' }, 'closest to the newest tag, so not behind');
    assert.ok(c.components.some((x) => x.name === 'tabs' || /tabs/i.test(x.name)), 'a changed component is named');
    assert.equal(c.components.filter((x) => x.changed).length, 1);

    const old = product(flavour, {});                                                  // exactly v1.0.0
    c = detectCopies(sys, {}, [old])['acme-app'];
    assert.deepEqual([c.release.tag, c.release.differ, c.release.behind], ['v1.0.0', 0, true], 'copied from an older release: behind');

    const edited = product(flavour, { card: 2, button: 9 });                           // CR-01012026 with one file edited by the product
    c = detectCopies(sys, {}, [edited])['acme-app'];
    assert.equal(c.release.tag, 'CR-01012026', 'a tag that is no version still names the release');
    assert.equal(c.release.differ, 1, 'one file differs from it');
  });
}

test('nothing found when a product holds none of the files, and a lone look-alike file is no copy', () => {
  const sys = system('vue');
  const other = tempDir('copy-none-');
  put(other, 'package.json', '{}'); put(other, 'src/button/button.vue', '<template><b/></template>');
  assert.deepEqual(detectCopies(sys, {}, [{ name: 'x', dir: other }]), {});
  assert.deepEqual(detectCopies(sys, {}, []), {});
});

test('a release the product records itself is read first, and a system with no tags says so', () => {
  const sys = system('vue');
  const p = product('vue', { card: 2 }, { extra: { designSystem: { version: 'v1.0.0' } } });
  assert.equal(recordedVersion(p.dir), '1.0.0');
  assert.deepEqual(detectCopies(sys, {}, [p])['acme-app'].release, { from: 'package.json', version: '1.0.0' }, 'the product\'s record wins over the tags');
  assert.equal(recordedVersion(product('vue', {}, { extra: { designSystem: '2.3.4' } }).dir), '2.3.4');
  assert.equal(recordedVersion(product('vue', {}, { extra: { designSystemVersion: '^5.0.0' } }).dir), '5.0.0');
  assert.equal(recordedVersion(product('vue', {}).dir), null);

  const bare = tempDir('copy-notags-');
  put(bare, 'package.json', '{}'); put(bare, 'ds-config.json', '{}'); write(bare, 'vue', FOLDER);
  git(bare, 'init', '-q'); git(bare, 'add', '-A'); git(bare, 'commit', '-q', '-m', 'one');
  assert.deepEqual(systemTags(bare), []);
  const c = detectCopies(bare, {}, [product('vue', { card: 5 })])['acme-app'];
  assert.equal(c.release, null);
  assert.equal(c.noTags, true, 'said, never guessed');
  const e = detectCopies(bare, {}, [product('vue', { card: 5 }, { extra: { designSystem: '3.1.0' } })])['acme-app'];
  assert.equal(e.release.version, '3.1.0', 'the record still reads with no tags');
});

test('a copy identical to the system\'s own files is its current release', () => {
  const sys = system('vue');
  const c = detectCopies(sys, {}, [product('vue', { card: 2, badge: 3, toggle: 3, tabs: 4 })])['acme-app'];
  assert.deepEqual(c.release, { from: 'system', current: true });
  assert.equal(c.changed, 0);
});

test('the Products page: a copy fills the product\'s components and release, a changed file is drawn instead, nothing is changed', () => {
  const sys = system('vue');
  const p = product('vue', { card: 2, badge: 3, toggle: 3 });
  const before = readdirSync(join(p.dir, 'app/shared/library'), { recursive: true }).sort();
  const text = (f) => readFileSync(join(p.dir, f), 'utf8');
  const was = text('app/shared/library/card/card.vue');
  const copies = detectCopies(sys, {}, [p]);
  const e = productListFor(sys, p, copies);
  assert.equal(e.uses, '1.1.0', 'the closest tag, read as a version');
  assert.equal(e.latest, '1.1.0');
  assert.equal(e.behind, false);
  assert.ok(e.components.length >= 4, 'components it carries');
  assert.ok(e.components.every((c) => c.copied));
  const changed = e.components.filter((c) => c.ownInstead);
  assert.equal(changed.length, 1);
  assert.match(changed[0].ownInstead, /^a changed copy: 1 of 1 file differs from the system's$/);
  assert.equal(e.copy.release.tag, 'v1.1.0');
  assert.deepEqual(readdirSync(join(p.dir, 'app/shared/library'), { recursive: true }).sort(), before, 'the product\'s files untouched');
  assert.equal(text('app/shared/library/card/card.vue'), was);
  // a release the product records, and a tag that is no version
  const old = productListFor(sys, product('vue', { card: 2 }), null);
  assert.equal(old.uses, 'CR-01012026', 'a tag that is no version is shown as it is');
  assert.equal(old.behind, true);
  assert.equal(old.latest, 'v1.1.0');
});

function productListFor(sys, p, copies) {
  const e = productList(sys, { pluginDirs: { 'acme-app': p.dir } }, { latest: '1.1.0', ...(copies ? { copies } : {}) });
  return e.find((x) => x.key === 'acme-app');
}

// ── the token ───────────────────────────────────────────────────────────────────────────────────────────────────
test('a private product is fetched with the token for its own host, from .env or the environment, and nowhere else', () => {
  const top = tempDir('tok-');
  const sys = join(top, 'system'); mkdirSync(sys, { recursive: true });
  put(top, '.env', 'GITLAB_HOST=gitlab.acme.test\nGITLAB_TOKEN=glpat-fixture-0000\nGITHUB_TOKEN=ghp-fixture-1111\n');
  const none = {};
  assert.equal(tokenFor(sys, 'gitlab.acme.test', none), 'glpat-fixture-0000', 'the host .env names');
  assert.equal(tokenFor(sys, 'gitlab.com', none), 'glpat-fixture-0000');
  assert.equal(tokenFor(sys, 'gitlab.other.test', none), '', 'never sent to a host it was not given for');
  assert.equal(tokenFor(sys, 'github.com', none), 'ghp-fixture-1111');
  assert.equal(tokenFor(sys, 'gitlab.acme.test', { GITLAB_TOKEN: 'from-env' }), 'from-env');
  assert.equal(tokenFor(tempDir('tok-none-'), 'gitlab.com', none), '');
  assert.deepEqual(authEnv('https://gitlab.acme.test/web/app.git', '', 'oauth2'), {});
  const a = authEnv('https://gitlab.acme.test/web/app.git', 'glpat-fixture-0000', 'oauth2');
  assert.equal(a.GIT_CONFIG_KEY_0, 'http.https://gitlab.acme.test/.extraheader', 'scoped to the product\'s host');
  assert.match(a.GIT_CONFIG_VALUE_0, /^Authorization: Basic /);
});

test('the token reaches git through its environment, never an argument, a file or the failure said', () => {
  const top = tempDir('tok-fetch-');
  const sys = join(top, 'system'); mkdirSync(sys, { recursive: true });
  put(top, '.env', 'GITLAB_HOST=gitlab.acme.test\nGITLAB_TOKEN=glpat-fixture-0000\n');
  put(sys, 'products.json', JSON.stringify({ products: [{ repo: 'web/private-app', host: 'gitlab.acme.test' }] }));
  const log = join(top, 'seen.json');
  const script = join(top, 'git-spy.mjs');
  writeFileSync(script, `import { writeFileSync, mkdirSync } from 'node:fs'; import { join } from 'node:path';
writeFileSync(${JSON.stringify(log)}, JSON.stringify({ args: process.argv.slice(2), header: process.env.GIT_CONFIG_VALUE_0 ?? null, key: process.env.GIT_CONFIG_KEY_0 ?? null }));
if (process.env.FAIL) { process.stderr.write('fatal: Authentication failed for ' + process.argv.at(-1) + '\\n'); process.exit(128); }
const last = process.argv.at(-1); mkdirSync(last, { recursive: true }); writeFileSync(join(last, 'package.json'), '{}');\n`);
  const r = fetchProducts(sys, { git: [process.execPath, script] });
  assert.deepEqual(r.fetched, ['private-app']);
  const seen = JSON.parse(readFileSync(log, 'utf8'));
  assert.ok(seen.header && Buffer.from(seen.header.replace('Authorization: Basic ', ''), 'base64').toString() === 'oauth2:glpat-fixture-0000', 'git was given the token');
  assert.equal(seen.key, 'http.https://gitlab.acme.test/.extraheader');
  assert.ok(!JSON.stringify(seen.args).includes('glpat-fixture-0000') && seen.args.every((x) => !/@|glpat/.test(x)), 'not in an argument, nor the address');
  // nothing written holds it: the product's folder and what the fetch recorded
  const written = readdirSync(join(sys, '.design-system-engine-out'), { recursive: true }).filter((f) => /\.\w+$/.test(f));
  for (const f of written) assert.ok(!readFileSync(join(sys, '.design-system-engine-out', f), 'utf8').includes('glpat-fixture'), f);
  // a refusal is said without the token, as a token that was not accepted
  process.env.FAIL = '1';
  try {
    const f = fetchProducts(sys, { git: [process.execPath, script] });
    assert.match(f.failed[0].why, /token in \.env was not accepted/);
    assert.ok(!JSON.stringify(f).includes('glpat-fixture'));
  } finally { delete process.env.FAIL; }
  // no token: asked as before, and said as private
  const bare = tempDir('tok-bare-'); addProduct(bare, 'acme/gone-app'); process.env.FAIL = '1';
  try { assert.match(fetchProducts(bare, { git: [process.execPath, script] }).failed[0].why, /private.*GITLAB_TOKEN or GITHUB_TOKEN/); } finally { delete process.env.FAIL; }
  assert.ok(existsSync(log));
});

// A project built from a plain folder (no .git) has no tags to read: the system's own remote is asked (system-releases.mjs).
// The remote here is a folder, git's own file protocol, so nothing is fetched from a network.
import { remoteTags, systemRemote, releasesDir } from '../lib/system-releases.mjs';

test('with no checkout and no tags in the folder, the closest release is read from the system\'s remote and cached', () => {
  const sys = system('vue');                                  // the remote: a checkout with v1.0.0, CR-01012026 and v1.1.0
  const plain = tempDir('copy-plain-');                       // the folder the project is built from: files only, no .git
  put(plain, 'ds-config.json', '{}'); write(plain, 'vue', FOLDER, { card: 2, badge: 3, toggle: 3, tabs: 4 });
  const p = product('vue', { card: 2, badge: 3, toggle: 3 });  // a copy of v1.1.0 exactly
  assert.deepEqual(systemTags(plain), [], 'the folder itself has no tags');
  const r = remoteTags(plain, { url: `file://${sys}` });
  assert.ok(!r.why, r.why);
  assert.deepEqual(r.tags.map((t) => t.tag).sort(), ['CR-01012026', 'v1.0.0', 'v1.1.0']);
  assert.ok(r.dir.startsWith(releasesDir(plain)), 'cached under the project\'s own output folder');
  assert.deepEqual(readdirSync(plain).filter((f) => f === '.git'), [], 'nothing is written into the system\'s folder as a checkout');
  const copies = detectCopies(plain, {}, [p], { remote: () => remoteTags(plain, { url: `file://${sys}` }) });
  assert.equal(copies['acme-app'].release.tag, 'v1.1.0');
  assert.equal(copies['acme-app'].release.differ, 0);
  assert.equal(copies['acme-app'].release.remote, true);
  assert.ok(!copies['acme-app'].noTags);
  // Offline, the earlier read is used and said to be an earlier one.
  const off = remoteTags(plain, { offline: true });
  assert.equal(off.tags.length, 3); assert.equal(off.stale, true);
});

test('a remote that cannot be reached is said plainly, never a release guessed; an earlier read still serves', () => {
  const plain = tempDir('copy-plain2-');
  put(plain, 'ds-config.json', '{}'); write(plain, 'vue', FOLDER);
  const p = product('vue', { card: 2 });
  const gone = remoteTags(plain, { url: `file://${plain}/nowhere.git` });
  assert.equal(gone.tags.length, 0); assert.ok(gone.why);
  const copies = detectCopies(plain, {}, [p], { remote: () => gone });
  assert.equal(copies['acme-app'].release, null);
  assert.equal(copies['acme-app'].noTags, true);
  assert.equal(copies['acme-app'].remoteWhy, gone.why);
  // The Products page carries why, for the panel to say it.
  const e = productList(plain, { pluginDirs: { 'acme-app': p.dir } }, { copies }).find((x) => x.copy);
  assert.ok(e, 'the product is listed with its copy');
  assert.equal(e.copy.remoteWhy, gone.why);
  const none = remoteTags(plain, { offline: true });
  assert.ok(none.why && !none.tags.length, 'offline with no earlier read says so');
});

test('where the system lives: its git remote, else the project its mirror state names; never credentials in the address', () => {
  const a = tempDir('copy-where-'); mkdirSync(join(a, '.git'));
  writeFileSync(join(a, '.git', 'config'), '[remote "origin"]\n\turl = https://user:secret@git.example.test/acme/system.git\n');
  assert.deepEqual(systemRemote(a), { url: 'https://git.example.test/acme/system.git', host: 'git.example.test', path: 'acme/system' });
  const b = tempDir('copy-where2-');
  writeFileSync(join(b, '.gitlab-source.json'), JSON.stringify({ origin: 'https://git.example.test', host: 'git.example.test', path: 'acme/system' }));
  assert.equal(systemRemote(b).url, 'https://git.example.test/acme/system.git');
  assert.equal(systemRemote(tempDir('copy-where3-')), null);
});
