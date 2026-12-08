// The control center's own pages pass what a product's pages are held to (control-center-render.mjs): the fixture
// system's control center built by the engine's template, each page its menu links to opened by its address and read at
// a phone's, a tablet's and a desktop's width, light and dark. Nothing cut, spilled, over other words, stood in for,
// trapped or reported as an error. A page the template draws that breaks one of these fails here, before a team sees it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, symlinkSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { checkPages, pageFaultLines } from '../lib/control-center-render.mjs';
import { faultLine } from '../lib/render-faults.mjs';
import { tempDir } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));

test('every page of the engine\'s own control center draws clean at each width, light and dark', { timeout: 900000 }, async () => {
  const dir = tempDir('cc-pages-');
  cpSync(join(ENGINE, 'test', 'fixtures', 'harbor-ds'), dir, { recursive: true });
  symlinkSync(join(ENGINE, 'test', '.vue-tools', 'node_modules'), join(dir, 'node_modules'), 'dir');
  const built = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center', '--quick', '--force'], { cwd: dir, encoding: 'utf8', timeout: 600000 });
  const page = join(dir, '.design-system-engine-out', 'control-center', 'index.html');
  assert.ok(existsSync(page), `the control center was built\n${built.stdout}\n${built.stderr}`);
  const r = await checkPages(page);
  assert.ok(!r.why, r.why);
  assert.deepEqual(r.missed, [], 'each check found its own planted fault, so what it read is trusted');
  assert.ok(r.pages.length >= 10, `the menu's pages were each opened: ${r.pages.map((p) => p.page).join(', ')}`);
  for (const id of ['status', 'rules', 'tokens']) assert.ok(r.pages.some((p) => p.page === id), `#${id} was read`);
  assert.ok(r.pages.some((p) => p.page.startsWith('c-')), 'a component\'s own page was read');
  const faults = r.pages.flatMap((p) => p.findings.map((f) => `#${p.page}: ${faultLine(f)}`));
  assert.deepEqual(faults, [], (await pageFaultLines(r)).join('\n'));
});
