// control-center-gen.mjs reads from hosts that are not always reachable.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fixtureProject, bareEnv, budget, crashed } from './helpers.mjs';

// A host the engine reads from, unreachable. Found on a real project off its VPN: `--prototype --catalog` died
// with a raw Node stack trace, while six other reads of the same unreachable host printed a warning and carried
// on. The person had to pass --offline, which means knowing in advance the thing the engine had already found out
// six times on that same run.
test('a read that cannot reach its host is caught, like the ones beside it', () => {
  const src = readFileSync(new URL('../lib/control-center-gen.mjs', import.meta.url), 'utf8');
  // Every call that takes `offline` has to survive the host simply being unreachable: taking the option is not
  // the same as handling the failure, and these three took it and threw.
  for (const call of ['themeCssOnRun', 'inputsOnRun', 'tokenOwner']) {
    const at = src.indexOf(call);
    assert.ok(at > 0, `${call} is gone: this test has to move with it`);
    const stanza = src.slice(at, at + 220);
    assert.match(stanza, /\.catch\(/, `${call} takes offline and still throws when the host is unreachable`);
  }
  // And the two that feed `.lines` and `.stop` give back that shape rather than null, or the catch moves the
  // crash two lines down instead of removing it.
  for (const call of ['themeCssOnRun', 'inputsOnRun']) {
    const at = src.indexOf(call);
    assert.match(src.slice(at, at + 220), /catch\(\(\) => \(\{ lines: \[\], stop: false \}\)\)/, `${call} catches to the wrong shape`);
  }
});

// The same, run for real: a store at an address that refuses the connection. The page is still built, the run ends well,
// and one line says what it was built without.
test('a build whose store refuses the connection still makes the page, and says so in one line', { timeout: budget(120000) }, () => {
  const engine = join(fileURLToPath(new URL('.', import.meta.url)), '..');
  const dir = fixtureProject(join(engine, 'test', 'fixtures', 'demo-ds'), 'cc-no-host-');
  const file = join(dir, 'ds-config.json'), cfg = JSON.parse(readFileSync(file, 'utf8'));
  const gitlab = 'http://127.0.0.1:1/acme/kit';   // nothing listens there
  cfg.controlCenter = { ...cfg.controlCenter, logo: 'src/logo.svg' };
  cfg.stores = { controlCenter: { read: { gitlab } }, contracts: { read: { gitlab } }, themes: { read: { gitlab } } };
  writeFileSync(file, JSON.stringify(cfg));
  const r = spawnSync(process.execPath, [join(engine, 'lib', 'audit.mjs'), '--control-center', '--no-a11y-bake'], { cwd: dir, encoding: 'utf8', timeout: budget(110000), env: { ...bareEnv(), NO_COLOR: '1' } });
  const out = r.stdout + r.stderr;
  assert.equal(r.status, 0, out);
  assert.ok(!crashed(out), `a stack trace reached the person:\n${out}`);
  assert.match(out, /^⚠️  src\/logo\.svg and fonts not here, and the store that holds them could not be reached: the page is built without them\.$/m);
  assert.ok(existsSync(join(dir, '.design-system-engine-out', 'control-center', 'index.html')), 'the page is there');
});
