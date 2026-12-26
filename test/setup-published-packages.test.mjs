// A design system that is only its published packages: its tokens are in what the build wrote, one stylesheet a theme.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { builtTokenFiles } from '../lib/setup-facts.mjs';
import { budget, tempDir } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const put = (dir, file, text) => { mkdirSync(dirname(join(dir, file)), { recursive: true }); writeFileSync(join(dir, file), text); };
const PALETTE = Array.from({ length: 8 }, (_, i) => `--acme-grey-${i}: #${String(i).repeat(6)};`).join(' ');
const theme = (sel, [ink, page]) => `${sel} { ${PALETTE} --acme-text: var(--acme-grey-${ink}); --acme-page: var(--acme-grey-${page}); --acme-line: var(--acme-grey-${ink}); --acme-link: var(--acme-grey-${ink}); }`;
const THEMES = { day: [1, 7], night: [7, 0], sea: [2, 6] };
const packages = (dir, { named = true } = {}) => {
  put(dir, 'package.json', '{ "name": "acme", "workspaces": ["packages/*"] }');
  put(dir, 'packages/parts/parts/tile/tile.js', '// A url() here is resolved from the page: https://drafts.csswg.org/css-values-3/#urls\nexport const tile = 1;\n');
  for (const [name, steps] of Object.entries(THEMES)) {
    put(dir, `packages/tokens/${name}/build/css/tokens.css`, theme(':root', steps));
    if (named) put(dir, `packages/tokens/${name}/build/css/${name}.css`, theme(`:root.${name},\n.${name}`, steps));
  }
  put(dir, 'packages/tokens/core/css/base.css', 'body { margin: 0; color: red; } a { color: blue; }');
  return dir;
};

test('each theme of a published tokens package is taken under its own name', () => {
  const r = builtTokenFiles(packages(tempDir('published-')));
  assert.deepEqual(r, { take: ['day', 'night', 'sea'].map((n) => `packages/tokens/${n}/build/css/${n}.css`), asks: [] });
});

test('several files that each set the whole of :root are asked about, never guessed', () => {
  const r = builtTokenFiles(packages(tempDir('published-'), { named: false }));
  assert.deepEqual(r.take, []);
  assert.equal(r.asks.length, 3);
});

test('setup reads every theme of published packages, and a specification named in a comment is no stylesheet', { timeout: budget(120000) }, () => {
  const dir = packages(tempDir('published-'));
  const r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--init', '--no-hooks', '--project=.'], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1', DESIGN_SYSTEM_ENGINE_NO_AUTO_UPDATE: '1' } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.doesNotMatch(r.stdout, /csswg/);
  assert.deepEqual(JSON.parse(readFileSync(join(dir, 'ds-config.json'), 'utf8')).figma.modes.map((m) => m.name), ['Day', 'Night', 'Sea']);
});
