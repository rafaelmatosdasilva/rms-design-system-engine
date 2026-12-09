// A product in a repository of its own, checked out beside the system it installs: an agent working in the product's
// folder is checked against the system, with nothing listed in the system's setup and the hooks in the product too.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, cpSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawnSync } from 'node:child_process';
import { systemRootFor, productDirsBeside } from '../lib/system-beside.mjs';
import { productResolver } from '../lib/usage-map.mjs';
import { installHooks, hooksStatus, upgradeHooks } from '../lib/hooks-install.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const page = '<template>\n  <p style="color: #7a00ff">Hi</p>\n</template>\n';

function side() {
  const parent = mkdtempSync(join(tmpdir(), 'beside-'));
  const sys = join(parent, 'acme-ds');
  cpSync(join(ENGINE, 'test', 'fixtures', 'demo-ds'), sys, { recursive: true });
  writeFileSync(join(sys, 'package.json'), JSON.stringify({ name: '@acme/ds', version: '1.0.0' }));
  const proto = (name, deps = { '@acme/ds': '^1.0.0' }) => {
    const dir = join(parent, name);
    mkdirSync(join(dir, 'src'), { recursive: true });
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ name, dependencies: deps }));
    writeFileSync(join(dir, 'src', 'Page.vue'), '<template>\n  <p>Hi</p>\n</template>\n');
    return dir;
  };
  return { parent, sys, proto };
}
const guard = (cwd, file) => execFileSync(process.execPath, [join(ENGINE, 'guard.mjs')], {
  input: JSON.stringify({ hook_event_name: 'PostToolUse', session_id: 't', cwd, tool_name: 'Write', tool_input: { file_path: file, content: page } }), encoding: 'utf8',
});

test('an agent in a product\'s folder, or one below it, is checked against the system beside it; anything else is left alone', () => {
  const { parent, sys, proto } = side();
  const a = proto('proto-a'), other = proto('notes', { lodash: '^4.0.0' });
  assert.equal(systemRootFor(a), sys);
  assert.equal(systemRootFor(join(a, 'src')), sys);
  assert.equal(systemRootFor(sys), sys);
  assert.equal(systemRootFor(other), other, 'a folder that does not install the system is nobody\'s product');
  // Nobody listed it: it is a product all the same, by its folder's name.
  assert.deepEqual(Object.keys(productDirsBeside(sys)), ['proto-a']);
  assert.equal(productResolver(sys, JSON.parse(readFileSync(join(sys, 'ds-config.json'), 'utf8')))(join(a, 'src', 'Page.vue')), 'Proto A');
  rmSync(parent, { recursive: true, force: true });
});

test('the hook, run where the agent works in the product, checks the edit and keeps what it found with the system', () => {
  const { parent, sys, proto } = side();
  const a = proto('proto-a');
  writeFileSync(join(a, 'src', 'Page.vue'), page);
  const out = guard(join(a, 'src'), join(a, 'src', 'Page.vue'));
  assert.match(out, /"decision":"block"/);
  assert.match(out, /Page\.vue:2  #7a00ff is not a design-system colour/);
  const kept = JSON.parse(readFileSync(join(sys, '.design-system-engine-out', 'edit-findings.json'), 'utf8')).byFile;
  assert.deepEqual(Object.keys(kept), ['../proto-a/src/Page.vue']);
  assert.equal(existsSync(join(a, '.design-system-engine-out')), false, 'nothing is written in the product');
  rmSync(parent, { recursive: true, force: true });
});

test('the hooks go into each product beside the system, and into one cloned there later on the next run', () => {
  const { parent, sys, proto } = side();
  const a = proto('proto-a');
  const r = installHooks(sys, { git: false, tools: [] });
  assert.deepEqual(r.products.map((p) => p.name), ['proto-a']);
  assert.equal(hooksStatus(a).installed, true);
  const b = proto('proto-b');
  assert.equal(hooksStatus(b).installed, false);
  assert.equal(upgradeHooks(sys, {}, { env: {} }), true);
  assert.equal(hooksStatus(b).installed, true);
  assert.equal(upgradeHooks(sys, {}, { env: {} }), false, 'nothing left to do');
  installHooks(sys, { remove: true, git: false, tools: [] });
  assert.equal(hooksStatus(a).installed, false);
  rmSync(parent, { recursive: true, force: true });
});

test('the release a product beside the system installs is read from its lockfile, listed or not', async () => {
  const { productsOf } = await import('../lib/releases.mjs');
  const { parent, sys, proto } = side();
  const a = proto('proto-a', { '@acme/ds': '^1.2.0' });
  writeFileSync(join(a, 'package-lock.json'), JSON.stringify({ lockfileVersion: 3, packages: { 'node_modules/@acme/ds': { version: '1.2.3' } } }));
  assert.deepEqual(productsOf(sys, {}).map((p) => [p.name, p.uses]), [['proto-a', '1.2.3']]);
  rmSync(parent, { recursive: true, force: true });
});

test('run from a product beside the system, the engine works on the system, a file named from there means its own, and the product gets the hooks', () => {
  const { parent, sys, proto } = side();
  const a = proto('proto-a');
  installHooks(sys, { git: false, tools: [], beside: false });
  execFileSync('git', ['init', '-q'], { cwd: a });
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', 'commit', '-qam', 'start', '--allow-empty'], { cwd: a });
  execFileSync('git', ['add', '-A'], { cwd: a });
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', 'commit', '-qm', 'page'], { cwd: a });
  assert.equal(hooksStatus(a).installed, false);
  writeFileSync(join(a, 'src', 'Page.vue'), '<template>\n  <p>Hi</p>\n  <p style="color: #00ff7a">New</p>\n</template>\n');
  const r = spawnSync(process.execPath, [join(ENGINE, 'audit.mjs'), '--edit-check', 'src/Page.vue'], { cwd: a, encoding: 'utf8', env: { ...process.env, CI: '', NO_COLOR: '1' } });
  assert.match(r.stderr, /Project: .*acme-ds \(the design system this folder installs\)/);
  assert.match(r.stdout, /\.\.\/proto-a\/src\/Page\.vue:3  #00ff7a is not a design-system colour/);
  assert.equal(hooksStatus(a).installed, true, 'the product has the system\'s hooks now');
  // Setting up is never moved: a new system may install another one.
  const init = spawnSync(process.execPath, [join(ENGINE, 'audit.mjs'), '--init', '--project=.', '--no-hooks'], { cwd: a, encoding: 'utf8', env: { ...process.env, CI: '1', NO_COLOR: '1' }, timeout: 120000 });
  assert.doesNotMatch(init.stderr, /the design system this folder installs/);
  rmSync(parent, { recursive: true, force: true });
});

test('what a product beside the system uses counts as the system\'s usage, listed or not', async () => {
  const { codeRoots } = await import('../lib/code-roots.mjs');
  const { parent, sys, proto } = side();
  const a = proto('proto-a');
  assert.deepEqual(codeRoots(sys, {}), [sys, a]);
  rmSync(parent, { recursive: true, force: true });
});

test('a folder beside the system is a prototype when it holds the pin or the team\'s pattern names it, a product otherwise, never by its name alone', async () => {
  const { besideKinds } = await import('../lib/system-beside.mjs');
  const { productFiles, usageMap, usageLines } = await import('../lib/usage-map.mjs');
  const { parent, sys, proto } = side();
  const pinned = proto('checkout-flow'), named = proto('proto-search'), shop = proto('shop'), listed = proto('proto-admin');
  writeFileSync(join(pinned, 'design-system-pin.json'), JSON.stringify({ system: { ref: 'v1.0.0' } }));
  writeFileSync(join(listed, 'design-system-pin.json'), JSON.stringify({ system: { ref: 'v1.0.0' } }));
  const cfgFile = join(sys, 'ds-config.json'), cfg = JSON.parse(readFileSync(cfgFile, 'utf8'));
  writeFileSync(cfgFile, JSON.stringify({ ...cfg, prototype: { ...(cfg.prototype ?? {}), beside: 'proto-*' }, pluginDirs: { admin: '../proto-admin' } }));
  const k = besideKinds(sys);
  assert.deepEqual(Object.keys(k.prototypes).sort(), ['checkout-flow', 'proto-search']);
  assert.deepEqual(Object.keys(k.products).sort(), ['proto-admin', 'shop'], 'a listed product stays one, pin or name');
  // Every one gets the hooks; only products are products.
  const r = installHooks(sys, { git: false, tools: [] });
  assert.deepEqual(r.products.map((p) => p.name).sort(), ['checkout-flow', 'proto-admin', 'proto-search', 'shop']);
  // A prototype's use is its own, never a product's.
  for (const d of [pinned, shop]) writeFileSync(join(d, 'src', 'Page.vue'), '<template>\n  <Button>Go</Button>\n</template>\n');
  const files = productFiles(sys, JSON.parse(readFileSync(cfgFile, 'utf8')));
  const u = usageMap(['Button'], { files }).Button;
  assert.deepEqual(u.products.map((p) => p.name), ['Shop']);
  assert.deepEqual(u.prototypes.map((p) => p.name), ['checkout-flow']);
  assert.match(usageLines(u).join('\n'), /lives in: Shop \(1 file, 1 use\)\n  in prototypes: checkout-flow \(1 file, 1 use\)/);
  // And an agent working in a prototype beside the system is checked against it too.
  writeFileSync(join(pinned, 'src', 'Page.vue'), page);
  assert.match(guard(pinned, join(pinned, 'src', 'Page.vue')), /#7a00ff is not a design-system colour/);
  rmSync(parent, { recursive: true, force: true });
});
