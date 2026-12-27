// A theme changed on the Themes page, handed back as a patch of its own stylesheet (lib/theme-sheets.mjs): Git takes the
// patch as it is, and the file then says the new values, in each mode, with nothing else moved.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { themeSheets, themePatch } from '../lib/theme-sheets.mjs';
import { modeDeclsOf } from '../lib/figma-brands.mjs';
import { tempDir } from './helpers.mjs';

const modes = [{ name: 'Light' }, { name: 'Dark', cssSelector: 'data:theme=dark' }];
const project = (files) => { const d = tempDir('theme-sheets-'); for (const [f, t] of Object.entries(files)) { mkdirSync(dirname(join(d, f)), { recursive: true }); writeFileSync(join(d, f), t); } return d; };
const applied = (dir, patch) => { const r = spawnSync('git', ['apply', '-'], { cwd: dir, input: patch, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr + patch); };
const cfg = { figma: { modes }, paths: { themeCSS: 'src/theme.css' }, brands: { css: ['src/Harbor.css', 'https://example.com/x.css'] } };

test('each changed value lands on its own line, in its own mode, and one the file lacks goes into that mode\'s block', () => {
  const css = '/* --a: #000; */\n:root {\n  --a: #111;\n  --b: 4px; --c: var(--a);\n}\n\n.x { color: red; }\n\n[data-theme="dark"] {\n  --a: #eee;\n}\n';
  const dir = project({ 'src/Harbor.css': css, 'src/theme.css': ':root { --a: #000; }\n' });
  const sheets = themeSheets(dir, cfg, [{ key: 'harbor', name: 'Harbor' }]);
  assert.deepEqual(Object.keys(sheets).sort(), ['', 'harbor'], 'the system\'s own and the theme\'s, never an address');
  const got = themePatch(sheets.harbor, { Light: { '--a': '#222', '--b': '8px' }, Dark: { '--a': '#ddd', '--c': '#fff' } });
  assert.deepEqual([got.count, got.left], [4, []]);
  applied(dir, got.patch);
  const now = readFileSync(join(dir, 'src/Harbor.css'), 'utf8');
  assert.deepEqual(modeDeclsOf(now, 'Light', modes), { '--a': '#222', '--b': '8px', '--c': 'var(--a)' });
  assert.deepEqual(modeDeclsOf(now, 'Dark', modes), { '--a': '#ddd', '--b': '8px', '--c': '#fff' });
  assert.ok(now.startsWith('/* --a: #000; */\n') && now.includes('.x { color: red; }'), 'the rest is as it was');
});

test('a file with no block of the mode, no new line at its end, or changes far apart still takes the patch', () => {
  const many = Array.from({ length: 30 }, (_, i) => `  --t${i}: ${i}px;`).join('\n');
  const dir = project({ 'src/Harbor.css': `:root {\n${many}\n}`, 'src/theme.css': ':root{--a:#000}\n' });
  const sheets = themeSheets(dir, cfg, [{ key: 'harbor', name: 'Harbor' }]);
  const got = themePatch(sheets.harbor, { Light: { '--t1': '100px', '--t28': '200px' }, Dark: { '--t5': '9px' } });
  assert.equal(got.patch.match(/^@@/gm).length, 2, 'a part for each place');
  applied(dir, got.patch);
  const now = readFileSync(join(dir, 'src/Harbor.css'), 'utf8'), light = modeDeclsOf(now, 'Light', modes);
  assert.deepEqual([light['--t1'], light['--t28'], light['--t5'], modeDeclsOf(now, 'Dark', modes)['--t5']], ['100px', '200px', '5px', '9px']);
  // A block written on one line is changed in place.
  applied(dir, themePatch(sheets[''], { Light: { '--a': '#abc' } }).patch);
  assert.equal(modeDeclsOf(readFileSync(join(dir, 'src/theme.css'), 'utf8'), 'Light', modes)['--a'], '#abc');
});
