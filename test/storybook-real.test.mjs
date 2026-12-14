// A team's own Storybook, built with real Storybook, as the pages the browser checks run on: the oldest major the suite
// proves. The tests are test/storybook-real-suite.mjs's, one file per major so that no file takes longer than a sixth of
// the suite (13 December 2026).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { STORYBOOKS } from './helpers.mjs';
import { storybookReal } from './storybook-real-suite.mjs';

describe('Storybook 10', storybookReal('Storybook 10'));

// The describe call is each file's own, so the seconds test/shard.mjs measures are the file's and not the shared module's.
test('every Storybook major the suite proves has a test file of its own, and no file proves two', () => {
  const HERE = dirname(fileURLToPath(import.meta.url));
  const files = readdirSync(HERE).filter((f) => /^storybook-real.*\.test\.mjs$/.test(f));
  const proved = files.map((f) => [f, [...readFileSync(join(HERE, f), 'utf8').matchAll(/^describe\('([^']+)', storybookReal\('\1'\)\);$/gm)].map((m) => m[1])]);
  assert.deepEqual(proved.flatMap(([, names]) => names).sort(), STORYBOOKS.map((s) => s.name).sort(), 'each major once, in a file of its own');
  for (const [f, names] of proved) assert.equal(names.length, 1, `${f}: one major per file, so that no file takes two builds`);
});
