// The control center's own pages pass what a product's pages are held to (control-center-render.mjs): the fixture
// system's control center built by the engine's template, each page its menu links to opened by its address and read at
// a phone's, a tablet's and a desktop's width, light and dark. Nothing cut, spilled, over other words, stood in for,
// trapped or reported as an error. A page the template draws that breaks one of these fails here, before a team sees it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, symlinkSync, existsSync, writeFileSync, readFileSync } from 'node:fs';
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
  assert.deepEqual(r.unread, [], 'every page read in the time the step has');
  // Out of time, the rest are named, never read on and on: a library of hundreds of components has as many pages.
  const late = await checkPages(page, { timeoutMs: 1 });
  assert.equal(late.pages.length, 0);
  assert.ok(late.unread.length >= r.pages.length, late.unread.join(', '));
  assert.ok(!late.unread[0].startsWith('c-') && late.unread.at(-1).startsWith('c-'), 'the page\'s own pages come before the components\'');
  assert.deepEqual(await pageFaultLines(late), [`⚠️  None of the control center's ${late.unread.length} pages read: the 0 minutes this step has ran out first. The next build starts with them.`], 'never a tick for pages not read');
  // A library too large for one build: the next starts with the component page read longest ago, so over a few
  // builds every page is read, and the line says since when.
  const comps = late.unread.filter((id) => id.startsWith('c-'));
  const memory = join(dir, 'pages-read.json');
  writeFileSync(memory, JSON.stringify({ read: Object.fromEntries(comps.map((id, k) => [id, k === comps.length - 1 ? '2026-01-01T00:00:00.000Z' : '2026-01-02T00:00:00.000Z'])) }));
  const next = await checkPages(page, { timeoutMs: 1, memory });
  assert.equal(next.unread.find((id) => id.startsWith('c-')), comps.at(-1), 'the one read longest ago comes first');
  assert.equal(next.roundSince, '2026-01-01T00:00:00.000Z');
  const said = await pageFaultLines({ ...next, pages: [{ page: 'status', findings: [] }], unread: next.unread.filter((id) => id !== 'status') });
  assert.match(said[0], /^✅ The control center's own 1 of \d+ pages, drawn at/);
  assert.match(said[1], /^ {3}Not read in the 0 minutes this step has: \d+ of the page's own \([^)]*\) and \d+ component pages?\. The next build starts with them\. Every component page has been read since 2026-01-01\.$/);
  assert.deepEqual(Object.keys(JSON.parse(readFileSync(memory, 'utf8')).read).sort(), [...comps].sort(), 'what was read is kept for the next build');
});
