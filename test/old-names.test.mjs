// A setup written before the page was called the control center keeps working, and nothing says the old names.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { currentFlags, controlCenterOf, ccKeyOf } from '../lib/old-names.mjs';
import { defaultPage } from '../lib/names.mjs';
import { storesOf } from '../lib/stores.mjs';
import { tempDir } from './helpers.mjs';

test('the old flags are read as today\'s, and only those', () => {
  assert.deepEqual(currentFlags(['node', 'audit.mjs', '--styleguide', '--quick']), ['node', 'audit.mjs', '--control-center', '--quick']);
  assert.deepEqual(currentFlags(['node', 'audit.mjs', '--publish-styleguide']), ['node', 'audit.mjs', '--publish-control-center']);
  assert.deepEqual(currentFlags(['node', 'audit.mjs', '--styleguide-check', 'page.html']), ['node', 'audit.mjs', '--control-center-check', 'page.html']);
  assert.deepEqual(currentFlags(['node', 'audit.mjs', '--styleguides']), ['node', 'audit.mjs', '--styleguides'], 'a word that only starts the same is left alone');
});

test('the settings are controlCenter, or styleguide in a setup written before, the new name winning', () => {
  assert.deepEqual(controlCenterOf({ controlCenter: { out: 'a.html' } }), { out: 'a.html' });
  assert.deepEqual(controlCenterOf({ styleguide: { out: 'b.html' } }), { out: 'b.html' });
  assert.deepEqual(controlCenterOf({ controlCenter: { out: 'a.html' }, styleguide: { out: 'b.html' } }), { out: 'a.html' });
  assert.equal(controlCenterOf({}), undefined);
  assert.equal(ccKeyOf({ styleguide: false }), false, 'an accessibility setting turned off the old way stays off');
  assert.ok(storesOf({ stores: { controlCenter: { write: { folder: '../public' } } } }).styleguide, 'a store named controlCenter is the control center\'s store');
});

test('the page is built in control-center/, unless the project built it in the old folder before', () => {
  const dir = tempDir('old-names');
  assert.equal(defaultPage(dir), '.design-system-engine-out/control-center/index.html');
  assert.equal(defaultPage(dir, { own: true }), 'apps/control-center/index.html');
  mkdirSync(join(dir, '.design-system-engine-out', 'styleguide'), { recursive: true });
  writeFileSync(join(dir, '.design-system-engine-out', 'styleguide', 'index.html'), '<!doctype html>');
  assert.equal(defaultPage(dir), '.design-system-engine-out/styleguide/index.html', 'a job that copies it from there still finds it');
});

test('no page for people says the old names', async () => {
  const { readFileSync } = await import('node:fs');
  for (const f of ['README.md', 'docs/features.md', 'docs/collaboration.md', 'docs/setup.md', 'reference/config.md', 'cookbook/publish-control-center.md']) {
    const text = readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
    assert.doesNotMatch(text, /--(publish-)?styleguide\b|\bstyle guide\b|`styleguide\.[a-z]/i, f);
  }
});
