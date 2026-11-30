import { test } from 'node:test';
import assert from 'node:assert/strict';
import { partCache, keyOf } from '../lib/build-cache.mjs';
import { tempDir } from './helpers.mjs';
import { join, sep } from 'node:path';

// A part of the page's data is taken from the last build only when everything it reads is the same.
test('a kept part is given back for the same inputs, never for different ones', () => {
  const c = partCache(tempDir('build-cache-'));
  assert.equal(c.get('motion', { css: 'a' }), undefined, 'nothing kept yet');
  c.set('motion', { css: 'a', comps: [['chip', '.chip']] }, { motion: { durations: [1] } });
  assert.deepEqual(c.get('motion', { css: 'a', comps: [['chip', '.chip']] }), { motion: { durations: [1] } });
  assert.equal(c.get('motion', { css: 'b', comps: [['chip', '.chip']] }), undefined, 'a sheet changed');
  assert.equal(c.get('motion', { css: 'a', comps: [['chip', '.tag']] }), undefined, 'a component changed');
  assert.notEqual(keyOf({ a: 1 }), keyOf({ a: 2 }));
});

// The components' own build is kept while its sources are: a component's file moves it, what the engine writes never.
test('the sources key moves with a component file or the build setup, never with what the engine writes', async () => {
  const { writeFileSync, mkdirSync } = await import('node:fs');
  const { join } = await import('node:path');
  const { sourcesKey } = await import('../lib/build-cache.mjs');
  const { OUT_DIR } = await import('../lib/names.mjs');
  const root = tempDir('sources-key-');
  mkdirSync(join(root, 'src', 'components'), { recursive: true });
  writeFileSync(join(root, 'src', 'components', 'Chip.vue'), '<template><span/></template>');
  writeFileSync(join(root, 'package.json'), '{}');
  const one = sourcesKey(root);
  mkdirSync(join(root, OUT_DIR), { recursive: true });
  writeFileSync(join(root, OUT_DIR, 'a11y.json'), '{}');
  writeFileSync(join(root, 'src', 'figma-vars.snapshot.json'), '{}');
  writeFileSync(join(root, 'notes.md'), 'x');
  assert.equal(sourcesKey(root), one, 'what the engine writes, a snapshot, a note');
  writeFileSync(join(root, 'src', 'components', 'Chip.vue'), '<template><span class="chip"/></template>');
  assert.notEqual(sourcesKey(root), one, 'a component changed');
  const two = sourcesKey(root);
  writeFileSync(join(root, 'vite.config.js'), 'export default {}');
  assert.notEqual(sourcesKey(root), two, 'the build setup changed');
});

test('the sources key moves with a Showroom screen kept outside the project, as with one inside it', async () => {
  const { sourcesKey } = await import('../lib/build-cache.mjs');
  const { writeFileSync, mkdirSync, utimesSync } = await import('node:fs');
  const { join } = await import('node:path');
  const root = tempDir('bc-outside-'), screens = tempDir('bc-screens-');
  writeFileSync(join(root, 'App.vue'), '<template><div/></template>');
  mkdirSync(join(screens, 'stand-ins'), { recursive: true });
  writeFileSync(join(screens, 'Home.vue'), '<template><p class="a">x</p></template>');
  writeFileSync(join(screens, 'stand-ins', 'text.css'), '.a { color: red; }');
  const cfg = { paths: { showroom: screens } };
  const before = sourcesKey(root, cfg);
  assert.equal(sourcesKey(root, cfg), before, 'the same while nothing changed');
  writeFileSync(join(screens, 'Home.vue'), '<template><p class="a b">x</p></template>');
  const later = new Date(Date.now() + 5000); utimesSync(join(screens, 'Home.vue'), later, later);
  assert.notEqual(sourcesKey(root, cfg), before, 'a screen changed outside the project is drawn again');
  const mid = sourcesKey(root, cfg);
  writeFileSync(join(screens, 'stand-ins', 'text.css'), '.a { color: blue; font-size: 2em; }');
  assert.notEqual(sourcesKey(root, cfg), mid, 'and so is one whose stand-in or stylesheet changed');
  assert.equal(sourcesKey(root, {}), sourcesKey(root, {}), 'a project with its screens inside it keys as before');
});

// A part the engine draws (a component drawn by the project's own build) rests on the engine that drew it: drawn once,
// a fix in how the engine fills a component's props never reached the page until the project's own files changed.
// A comment reworded keeps what was kept.
test('a drawing kept between builds rests on the engine code that drew it, comments left out', async () => {
  const { codeSignature } = await import('../lib/build-cache.mjs');
  // Named as the engine names them (path.join), so Windows reads them by the same names.
  const E = join(sep, 'e'), H = join(E, 'harness.mjs'), F = join(E, 'fill.mjs');
  const files = { [H]: "import { fill } from './fill.mjs';\n// draws\nexport const draw = () => fill();", [F]: "export const fill = () => 'Text 1';" };
  const sign = (over = {}) => codeSignature('harness.mjs', { dir: E, read: (f) => { const t = { ...files, ...over }[f]; if (t == null) throw new Error('none'); return t; } });
  const was = await sign();
  assert.notEqual(await sign({ [F]: 'export const fill = () => undefined;' }), was, 'a change in a file it imports');
  assert.equal(await sign({ [H]: files[H].replace('// draws', '// draws each variant') }), was, 'a comment');
  assert.match(await codeSignature('vue-harness.mjs'), /^[0-9a-f]{32}$/, 'the engine\'s own harness');
});
