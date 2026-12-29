// A project whose control center offers two themes beside its own, for the tests that open the page in each.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { fixtureProject, budget } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));

// The demo system's control center with two themes beside its own, Reef and Dune. → the project's folder
// The build leaves its own page check at one second: no test here reads what it says, each opens the pages itself, and
// left to its ten minutes it took most of the time a test has on a slow machine (29 December 2026).
export function twoThemes(prefix) {
  const dir = fixtureProject(join(ENGINE, 'test', 'fixtures', 'demo-ds'), prefix);
  const run = (...args) => spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), ...args], { cwd: dir, encoding: 'utf8', timeout: budget(250000), env: { ...process.env, NO_COLOR: '1', DESIGN_SYSTEM_ENGINE_PAGES_MS: '1000' } });
  // Two themes, each a stylesheet on the system's own variables.
  const name = readFileSync(join(dir, 'src', 'theme.css'), 'utf8').match(/(--[\w-]+)\s*:\s*#[0-9a-f]{6}/i)[1];
  writeFileSync(join(dir, 'Reef.css'), `:root { ${name}: #0f766e; }\n`);
  writeFileSync(join(dir, 'Dune.css'), `:root { ${name}: #b45309; }\n`);
  const cfg = JSON.parse(readFileSync(join(dir, 'ds-config.json'), 'utf8'));
  writeFileSync(join(dir, 'ds-config.json'), JSON.stringify({ ...cfg, brands: { css: ['Reef.css', 'Dune.css'] } }));
  const b = run('--brands-css');
  assert.equal(b.status, 0, b.stdout + b.stderr);
  const r = run('--control-center', '--no-a11y-bake');
  assert.equal(r.status, 0, r.stdout + r.stderr);
  return dir;
}
