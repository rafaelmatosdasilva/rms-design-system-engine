// Pictures of a built control center, the same every time the page is the same (lib/readme-shot.mjs). The README's
// pictures are the public demo's: taken and kept in its repository, never in this one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SHOT, DEFAULT_SHOTS, readShots } from '../lib/readme-shot.mjs';

const ENGINE = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => readFileSync(join(ENGINE, f), 'utf8');

test('a picture is the size the README has always shown: 2000 x 1125, 16:9', () => {
  assert.equal(Math.round(SHOT.width * SHOT.scale), 2000);
  assert.equal(Math.round(SHOT.height * SHOT.scale), 1125);
  // 328px in the pictures alone: the menu every control center opens with stays 304px (the owner's, 9 December 2026).
  assert.equal(SHOT.menuWidth, 328);
  assert.match(readFileSync(new URL('../templates/control-center/js/37-the-menu-in-areas.js', import.meta.url), 'utf8'), /BASE = 304\b/);
  assert.deepEqual(DEFAULT_SHOTS.map((s) => s.hash), ['#status']);
});

test('a list of pictures: each a .png of its own at an address on the page', () => {
  const ok = readShots(JSON.stringify([{ file: 'a.png', hash: '#status' }, { file: 'b.png', search: '?brand=x', hash: '#identity', lit: 't:a', center: 't:b', menu: 'folded' }]));
  assert.equal(ok.length, 2);
  for (const bad of ['[]', '{}', '[{"file":"a.jpg","hash":"#x"}]', '[{"file":"../a.png","hash":"#x"}]', '[{"file":"a.png","hash":"x"}]',
    '[{"file":"a.png","hash":"#x"},{"file":"a.png","hash":"#y"}]', '[{"file":"a.png","hash":"#x","search":"brand=x"}]', '[{"file":"a.png","hash":"#x","menu":"hidden"}]']) {
    assert.throws(() => readShots(bad), /readme-shot/, bad);
  }
});

test('the README shows the demo\'s pictures, from the demo\'s repository: this one keeps none', () => {
  const pics = [...read('README.md').matchAll(/src="(https:\/\/raw\.githubusercontent\.com\/[^"]+\/readme\/[\w.-]+\.png)"/g)].map((m) => m[1]);
  assert.ok(pics.length >= 1, 'the README shows a picture of the control center');
  for (const p of pics) assert.ok(p.startsWith('https://raw.githubusercontent.com/rafaelmatosdasilva/rms-design-system-engine-demo/main/readme/'), p);
});
