// A product in a repository of its own, checked out beside the system it installs: an agent working in the product's
// folder is checked against the system, with nothing listed in the system's setup and the hooks in the product too.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, cpSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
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
