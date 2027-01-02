// A product is answered by the release of the system it has installed (installed-release.mjs): its props, its tokens, its
// rules, out of its own node_modules, in every framework. What was read is always said, and a release that carries no
// files is never answered with today's rules in silence.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, rmSync, symlinkSync, readdirSync, cpSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { installedReleases, filesFor, readOf, todayLine } from '../lib/installed-release.mjs';
import { readLine } from '../lib/pinned-release.mjs';
import { readFirstVerdict } from '../lib/read-first.mjs';
import { packList } from '../lib/package-check.mjs';
import { KINDS, acmeSystem, engine, git, put, read, install, sources } from './acme-release.mjs';
import { makeFixture } from './helpers.mjs';

const DIFF = '.design-system-engine-out/handback/agent-files.diff';
// 1.0.0 (sizes M and L, --accent) is released and installed in a product; the system goes on to 2.0.0 (M, --brand).
function twoReleases(kind, { files = true } = {}) {
  const { top, dir } = acmeSystem(kind);
  const release = (v) => { if (files) { const r = engine(dir, '--agent-files'); assert.equal(r.code, 0, r.out); git(dir, 'apply', DIFF); } git(dir, 'add', '-A'); git(dir, 'commit', '--allow-empty', '-qm', v); };
  release('1.0.0');
  const shop = join(top, 'shop'), [page, write] = KINDS[kind].page;
  put(shop, { 'package.json': { name: 'shop', private: true, dependencies: { '@acme/ui': '1.0.0' } }, '.gitignore': 'node_modules/\n', [page]: write('M') });
  install(shop, dir, packList(dir));
  git(shop, 'init', '-q'); git(shop, 'add', '-A'); git(shop, 'commit', '-qm', 'start');
  put(dir, { ...sources(kind, { sizes: ['M', 'S'], accent: 'brand' }), 'package.json': read(dir, 'package.json').replace('1.0.0', '2.0.0') });
  release('2.0.0');
  return { top, dir, shop, page, write };
}

for (const kind of Object.keys(KINDS)) test(`${kind}: a product on an older release is checked against it, with the system beside it and without`, () => {
  const { top, dir, shop, page, write } = twoReleases(kind);
  const alone = join(makeFixture({}), 'shop'); cpSync(shop, alone, { recursive: true });
  for (const at of [shop, alone]) {
    const q = engine(at, '--query', 'button');
    assert.match(q.out, /Read against @acme\/ui 1\.0\.0, the release this product has installed\./, q.out);
    assert.match(q.out, /size: M \| L/);
    assert.match(engine(at, '--query', '--accent').out, /var\(--accent\)/);
    put(at, { [page]: write('L'), 'src/page.css': '.page { color: var(--accent); }\n' });
    const ok = engine(at, '--edit-check');
    assert.match(ok.out, /nothing the design system does not have/, ok.out);
    assert.match(ok.out, /Read against @acme\/ui 1\.0\.0/);
    put(at, { [page]: write('S'), 'src/page.css': '.page { color: var(--brand); }\n' });
    const bad = engine(at, '--edit-check', page, 'src/page.css');
    assert.match(bad.out, /size="S" is not a value this prop takes; (it takes M, L|write size="M")/, bad.out);
    assert.match(bad.out, /var\(--brand\) is not a declared CSS variable/);
    const json = JSON.parse(engine(at, '--edit-check', page, '--json').stdout);
    assert.deepEqual(json.files[0].release, { installed: [{ package: '@acme/ui', version: '1.0.0' }] });
  }
  // The same page on the newer release: today's answer, and only because that is what it has installed.
  rmSync(join(shop, 'node_modules'), { recursive: true }); install(shop, dir, packList(dir));
  const now = engine(shop, '--edit-check', page, 'src/page.css');
  assert.match(now.out, /Read against @acme\/ui 2\.0\.0/, now.out);
  assert.match(now.out, /nothing the design system does not have/);
  // Nothing was written in either product but what this test wrote.
  for (const at of [shop, alone]) assert.deepEqual(readdirSync(at).sort(), ['.git', '.gitignore', 'node_modules', 'package.json', 'src']);
  assert.ok(top);
});

test('npm itself packs two releases and installs the older one, whose files then answer', () => {
  const { top, dir } = twoReleases('React');
  const npm = (cwd, ...a) => execFileSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', a, { cwd, encoding: 'utf8', shell: process.platform === 'win32', stdio: ['ignore', 'pipe', 'pipe'] });
  const old = join(makeFixture({}), 'old'); git(dir, 'worktree', 'add', '-q', old, 'HEAD~1');
  npm(old, 'pack', '--silent', '--pack-destination', top); npm(dir, 'pack', '--silent', '--pack-destination', top);
  assert.ok(existsSync(join(top, 'acme-ui-1.0.0.tgz')) && existsSync(join(top, 'acme-ui-2.0.0.tgz')));
  const till = join(top, 'till'); put(till, { 'package.json': { name: 'till', private: true } });
  npm(till, 'install', '--offline', '--legacy-peer-deps', '--no-audit', '--no-fund', '../acme-ui-1.0.0.tgz');
  git(till, 'init', '-q');
  assert.match(engine(till, '--query', 'button').out, /Read against @acme\/ui 1\.0\.0[\s\S]*size: M \| L/);
  const b = engine(till, '--agent-files');
  assert.match(b.out, /till has @acme\/ui 1\.0\.0 installed[\s\S]*for AGENTS\.md and CLAUDE\.md/);
  assert.ok(!existsSync(join(till, 'AGENTS.md')));
  git(till, 'apply', join(dir, '.design-system-engine-out/handback/agent-files-till.diff'));
  assert.match(read(till, 'AGENTS.md'), /node_modules\/@acme\/ui\/agent-files\//);
});

test('a release with no files says so, and names what was read instead', () => {
  const { dir, shop, page, write } = twoReleases('React', { files: false });
  put(shop, { [page]: write('L'), 'src/page.css': '.page { color: var(--brand); }\n' });
  const none = /@acme\/ui 1\.0\.0, the release this product has installed, carries no files for agents\. Read instead: /;
  const today = engine(shop, '--edit-check', 'src/page.css');
  assert.match(today.out, none); assert.match(today.out, /the system as it is today \(2\.0\.0\), which may have names this product does not/);
  assert.match(engine(shop, '--query', 'button').out, none);
  // Its tag in the system's own repository is the next best thing.
  git(dir, 'tag', 'v1.0.0', 'HEAD~1');
  const tag = engine(shop, '--edit-check', 'src/page.css');
  assert.match(tag.out, /the system's own repository at v1\.0\.0/); assert.match(tag.out, /var\(--brand\) is not a declared CSS variable/);
  // No block that points at a folder that is not there.
  const b = engine(shop, '--agent-files');
  assert.equal(b.code, 0); assert.match(b.out, /No block to add yet/); assert.doesNotMatch(b.out, /Building or changing a screen/);
  assert.match(engine(dir, '--products').out, /shop: @acme\/ui 1\.0\.0, the release installed, carries no files for its agents/);
});

test('the system says what changed in them since the release each product has', () => {
  const { dir } = twoReleases('Vue');
  assert.match(engine(dir, '--products').out, /shop: its agents read the files of @acme\/ui 1\.0\.0\. In 2\.0\.0, changed: button's contract/);
  const catalog = engine(join(dir, '..', 'shop'), '--prototype', '--catalog').out;
  assert.match(catalog, /the system as it is today \(2\.0\.0\); this product has @acme\/ui 1\.0\.0 installed/);
});

const manifest = (version, format = 1) => ({ format, package: '@acme/ui', version, files: {} });
const pkgAt = (v, more = {}) => ({ 'node_modules/@acme/ui/package.json': { name: '@acme/ui', version: v }, 'node_modules/@acme/ui/agent-files/release.json': manifest(v), ...more });
const line = (dir) => readLine(readOf(installedReleases(dir, { names: ['@acme/ui'] }), { today: '3.0.0' }));
const asks = { name: 'shop', dependencies: { '@acme/ui': '^1.0.0' } };

test('however the package got there, it is found and said as it is', () => {
  // Not installed yet, or installed with no node_modules to open.
  assert.match(line(makeFixture({ 'package.json': asks })), /@acme\/ui 1\.0\.0 is not installed in this product yet/);
  assert.match(line(makeFixture({ 'package.json': asks, '.pnp.cjs': '' })), /installed without a node_modules folder here/);
  // Files of a newer engine, and files written for another version than the one installed.
  assert.match(line(makeFixture({ 'package.json': asks, ...pkgAt('1.2.0', { 'node_modules/@acme/ui/agent-files/release.json': manifest('1.2.0', 9) }) })), /written by a newer engine/);
  assert.match(line(makeFixture({ 'package.json': asks, ...pkgAt('1.2.0', { 'node_modules/@acme/ui/agent-files/release.json': manifest('1.1.0') }) })), /1\.2\.0.*were written for 1\.1\.0/);
  // A workspace's package, installed at its top.
  const work = makeFixture({ 'package.json': { name: 'top', private: true }, 'apps/shop/package.json': asks, 'apps/shop/src/a.css': '', ...pkgAt('1.2.0') });
  assert.equal(installedReleases(join(work, 'apps/shop/src'), { names: ['@acme/ui'] })[0].version, '1.2.0');
  // A product that does not use the system, and a package nobody said is a design system.
  assert.deepEqual(installedReleases(makeFixture({ 'package.json': { dependencies: { react: '19' } } }), { names: ['@acme/ui'] }), []);
  assert.deepEqual(installedReleases(makeFixture({ 'package.json': asks, 'node_modules/@acme/ui/package.json': { version: '1.0.0' } })), []);
});

test('a link is followed: into the store it is a release, into the system its own folder', () => {
  const link = (to, at) => { mkdirSync(join(at, '..'), { recursive: true }); symlinkSync(to, at, 'junction'); };
  const store = makeFixture({ 'package.json': asks, 'node_modules/.pnpm/ui@1.0.0/node_modules/@acme/ui/package.json': { version: '1.0.0' }, 'node_modules/.pnpm/ui@1.0.0/node_modules/@acme/ui/agent-files/release.json': manifest('1.0.0') });
  link(join(store, 'node_modules/.pnpm/ui@1.0.0/node_modules/@acme/ui'), join(store, 'node_modules/@acme/ui'));
  assert.match(line(store), /Read against @acme\/ui 1\.0\.0, the release this product has installed/);
  const top = makeFixture({ 'system/package.json': { name: '@acme/ui', version: '3.0.0' }, 'shop/package.json': asks });
  link(join(top, 'system'), join(top, 'shop/node_modules/@acme/ui'));
  assert.match(line(join(top, 'shop')), /links to its folder \(@acme\/ui\), so it has no release of its own/);
  assert.equal(todayLine(join(top, 'system'), {}, join(top, 'shop')), null);
});

test('two packages of the system in one product are read as one', () => {
  const one = (name, comp) => ({ [`node_modules/${name}/package.json`]: { name, version: '1.0.0' }, [`node_modules/${name}/agent-files/release.json`]: { ...manifest('1.0.0'), package: name }, [`node_modules/${name}/agent-files/catalog.json`]: { rules: [], components: { [comp]: { props: {} } } }, [`node_modules/${name}/agent-files/checks.json`]: { guards: [{ kind: 'max', component: comp, max: 1 }] }, [`node_modules/${name}/agent-files/tokens.css`]: `:root { --${comp}: 1px; }` });
  const dir = makeFixture({ 'package.json': { dependencies: { '@acme/a': '1', '@acme/b': '1' } }, ...one('@acme/a', 'button'), ...one('@acme/b', 'badge') });
  const f = filesFor(installedReleases(dir));
  try {
    assert.deepEqual(Object.keys(JSON.parse(read(f.dir, 'catalog.json')).components), ['button', 'badge']);
    assert.equal(JSON.parse(read(f.dir, 'checks.json')).guards.length, 2);
    assert.match(read(f.dir, 'tokens.css'), /--button[\s\S]*--badge/);
    assert.match(readLine(f.read), /@acme\/a 1\.0\.0 and @acme\/b 1\.0\.0/);
  } finally { f.done(); }
  assert.ok(!existsSync(f.dir));
});

test("the read-first rule asks for the installed release's components, and its own contract answers it", () => {
  const entry = { selector: '.ac-old', props: {} };
  const dir = makeFixture({ 'package.json': asks, ...pkgAt('1.0.0'), 'node_modules/@acme/ui/agent-files/catalog.json': { components: { AcOld: entry } } });
  const event = { tool_name: 'Write', tool_input: { file_path: join(dir, 'src/Page.jsx'), content: 'export const P = () => <AcOld />;' } };
  assert.ok(readFirstVerdict(event, { root: dir, reads: [] }));
  assert.equal(readFirstVerdict(event, { root: dir, reads: [{ kind: 'file', text: join(dir, 'node_modules/@acme/ui/agent-files/AcOld.contract.json') }] }), null);
});
