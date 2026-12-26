// The control center held to what a page owes its readers, beside the system's own rules: every file it links to is there
// (a missing one fails the check, so a page with a hole is never published), its weight is said, with a warning past the
// budget, and a build with the browser pictures its own pages and says which changed since the build before (the
// build that pictures them is in test/control-center-own-checks-pictures.test.mjs: one file of 15 minutes was the floor of a
// CI machine's time, 13 December 2026).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, writeFileSync, readFileSync, mkdirSync, existsSync, readdirSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { exportFiles } from '../lib/token-exports.mjs';
import { localFiles, pageWeight, pageFindings, checkLines, failures, downloadFindings } from '../lib/control-center-check.mjs';
import { guideShots, shotLines, changedShare } from '../lib/control-center-shots.mjs';
import { budget, tempDir } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const HARBOR = join(ENGINE, 'test', 'fixtures', 'harbor-ds');

test('the files a page names: its scripts, styles and pictures, never an anchor, a data URL, a web address or the code inside a script', () => {
  const html = '<link rel="stylesheet" href="assets/page.1a.css?v=2"><script src="assets/page.2b.js"></script><script>var a = \'<img src="assets/not-a-file.png">\';</script>' +
    '<a href="#status">Status</a><a href="https://example.com/x">x</a><a href="mailto:qa@example.com">QA</a><img src="data:image/png;base64,AA"><img src="assets/logo%20mark.svg">';
  assert.deepEqual(localFiles(html), ['assets/page.1a.css', 'assets/page.2b.js', 'assets/logo mark.svg']);
  // The page's data, named by its loader (a component's part is loaded when its page opens: not the page's weight).
  assert.deepEqual(localFiles('<script id="cc-data" data-src="assets/index.data.0123456789.js">(function(){})();</script><img data-src="assets/lazy.png">'), ['assets/index.data.0123456789.js']);
});

test('the token files a built page gives are held to the tokens it lists: a wrong value fails the check, and what a format has no place for is only said', () => {
  const allVars = [{ figma: 'veil/color', var: '--veil-color', type: 'colour', collection: 'Look', modes: ['Light', 'Dark'], values: ['#101010e0', '#fafafae0'] },
    { figma: 'type/line', var: null, type: 'typography', collection: 'Size', modes: ['Value'], values: ['1.5em'] },
    { figma: 'c/far', var: '--c-far', type: 'colour', collection: 'Look', modes: ['Value'], values: ['var(--elsewhere)'] }];
  const data = { allVars, tokenFiles: exportFiles(allVars, { name: 'Acme' }), tokenMaker: { opts: { name: 'Acme' } } };
  const fine = downloadFindings(data);
  assert.deepEqual(failures(fine), []);
  assert.match(checkLines(fine).join('\n'), /^✅[^]*⚠️ {2}1 thing in the token files the page gives that their format has no place for as the system has it:\n {6}tokens\.css: --c-far uses --elsewhere/);
  data.tokenFiles.css = data.tokenFiles.css.replace('#101010e0', '#NaNNaNNaN');
  const bad = downloadFindings(data), lines = checkLines(bad).join('\n');
  assert.ok(failures(bad).length);
  assert.match(lines, /^❌ Control center check: 2 values wrong in the tokens the page gives\n/);
  assert.match(lines, /• tokens\.css: --veil-color holds "#NaNNaNNaN", which is no value/);
  const theme = checkLines(downloadFindings({ brandFaults: [{ brand: 'Reef', variable: '--veil', mode: 'Dark', value: '#12345' }] })).join('\n');
  assert.match(theme, /^❌[^]*• the theme Reef: --veil is #12345 in Dark, which is no value: put it right where the theme is kept/, 'a theme is held to it before anyone exports it');
  assert.deepEqual(downloadFindings({}), [], 'a page with no downloads');
  assert.deepEqual(downloadFindings(null), []);
});

test('a file the page links to that is not there fails the check; the weight is said, and warned past the budget', () => {
  const dir = tempDir('cc-own-');
  mkdirSync(join(dir, 'assets'));
  writeFileSync(join(dir, 'assets', 'page.js'), 'x'.repeat(3000));
  writeFileSync(join(dir, 'index.html'), '<html><head><script src="assets/page.js"></script><link rel="stylesheet" href="assets/gone.css"></head><body></body></html>');
  const page = join(dir, 'index.html');
  const w = pageWeight(page);
  assert.deepEqual(w.files.map((f) => f.file), ['assets/page.js', 'index.html'], 'the largest first, only files that are there');
  const found = pageFindings(page);
  assert.deepEqual(failures(found).map((f) => [f.property, f.value]), [['file', 'assets/gone.css']]);
  const lines = checkLines(found);
  assert.match(lines[0], /^❌ Control center check: 1 file the page links to not there$/);
  assert.match(lines.join('\n'), /a file the page links to is not there \(assets\/gone\.css\): publish the page with the files beside it, or build it again/);
  assert.match(lines.join('\n'), /ℹ️ {2}The page and its files weigh 0\.0 MB \(the largest: assets\/page\.js 0\.0 MB, index\.html 0\.0 MB\)\./);
  // Past the budget: a warning, never a failure.
  const heavy = pageFindings(page, { warnMB: 0.001 });
  const weight = heavy.find((f) => f.property === 'weight');
  assert.equal(weight.info, false);
  assert.equal(failures(heavy).length, 1, 'only the missing file fails');
  assert.match(checkLines(heavy).join('\n'), /⚠️ {2}The page and its files weigh 0\.0 MB, past 0\.001 MB, slow to open on a phone or a slow connection; the largest: assets\/page\.js/);
  // Every file there: the check passes, its weight said.
  writeFileSync(join(dir, 'assets', 'gone.css'), 'a{}');
  assert.match(checkLines(pageFindings(page))[0], /^✅ Control center check/);
});

test('what a build says of its own pages: pictured the first time, unchanged, or which changed and by how much', () => {
  const dir = '/p/.design-system-engine-out/control-center-shots';
  assert.equal(changedShare({ diff: 50, total: 1000 }), 0.05);
  assert.deepEqual(shotLines({ skipped: 'no Chrome' }, dir, '/p'), ['   The control center\'s own pages not pictured (no Chrome).']);
  assert.deepEqual(shotLines({ pages: 9, compared: 0, changed: [], fresh: 9, left: 0 }, dir, '/p'), ['📸 The control center\'s own pages pictured (9), for the next build to compare with: .design-system-engine-out/control-center-shots/last.']);
  assert.deepEqual(shotLines({ pages: 9, compared: 9, changed: [], fresh: 0, left: 2 }, dir, '/p'), ['📸 The control center\'s own pages: none of 9 changed since the last build; the other 2 pages are not pictured.']);
  const changed = shotLines({ pages: 9, compared: 8, changed: [{ id: 'status', title: 'Status', share: 0.031 }, { id: 'templates', title: 'Templates', share: 0.004 }], fresh: 1, left: 0 }, dir, '/p');
  assert.equal(changed[0], '📸 The control center\'s own pages: 2 of 8 changed since the last build (Status 3%, Templates 0.4%), 1 new.');
  assert.match(changed[1], /What changed is marked in \.design-system-engine-out\/control-center-shots\/diff\. A change nobody meant is a fault in the page/);
});

test('in the browser: the same page twice is unchanged; a page whose layout moved is said, with a picture of what changed', { timeout: budget(300000) }, async (t) => {
  const { findChrome } = await import('../lib/cdp.mjs');
  if (!findChrome({ playwright: true }) || typeof WebSocket === 'undefined') { t.skip('no Chrome'); return; }
  const dir = tempDir('cc-shots-');
  cpSync(HARBOR, dir, { recursive: true });
  const r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center', '--no-a11y-bake'], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.doesNotMatch(r.stdout, /📸/, 'a build without the browser pictures nothing');
  const page = join(dir, '.design-system-engine-out', 'control-center', 'index.html'), shots = join(dir, 'shots');
  const first = await guideShots(page, shots);
  assert.equal(first.skipped, undefined, JSON.stringify(first));
  assert.ok(first.pages >= 5, `the menu's pages and each component's: ${first.pages}`);
  assert.deepEqual([first.compared, first.fresh], [0, first.pages]);
  assert.ok(existsSync(join(shots, 'last', 'status.png')) && existsSync(join(shots, 'last', 'c-button.png')));
  const again = await guideShots(page, shots);
  assert.deepEqual([again.compared + again.kept, again.changed], [first.pages, []], 'nothing moved, nothing said');
  // A component page drawn from the same as before keeps its picture; the other pages are pictured every build.
  assert.ok(again.kept > 0 && existsSync(join(shots, 'last', 'c-button.png')), JSON.stringify(again));
  assert.ok(again.compared > 0, 'the Status page and the foundations, every build');
  // The page's own layout moved: every page is pushed down.
  writeFileSync(page, readFileSync(page, 'utf8').replace('</head>', '<style>.cc-section > h2 { margin-top: 240px !important; }</style></head>'));
  const moved = await guideShots(page, shots);
  assert.ok(moved.changed.some((c) => c.id === 'status'), JSON.stringify(moved.changed.map((c) => c.id)));
  assert.ok(moved.changed.every((c) => c.share > 0.002 && existsSync(c.diff)));
  assert.deepEqual(readdirSync(join(shots, 'diff')).sort(), moved.changed.map((c) => basename(c.diff)).sort());
});

// A picture of the same build must not depend on the clock. The same page shot twice a minute apart differed by 2%
// of its pixels - ten times what counts as changed - because a cell reading "Just now" became "1 min ago", widened,
// and reflowed the table around it. The words were already invisible under QUIET; the box they sat in was not.
test('a time that ticks over between two pictures moves nothing', { timeout: budget(120000) }, async (t) => {
  const { findChrome, launchChrome, connectCDP, openPage } = await import('../lib/cdp.mjs');
  const { QUIET } = await import('../lib/control-center-shots.mjs');
  const chrome = findChrome({ playwright: true });
  if (!chrome || typeof WebSocket === 'undefined') { t.skip('no Chrome'); return; }
  const b = await launchChrome(chrome, { tmpPrefix: 'cc-clock-' });
  try {
    const { send } = await connectCDP(b.wsUrl);
    // The shape the control center uses: a cell whose text is a time carries data-at, with something after it.
    const where = async (words, css) => {
      const { sessionId } = await openPage(send, 'about:blank');
      await send('Page.navigate', { url: `data:text/html,<table style="width:600px"><tr><td data-at="x">${words}</td><td id="after">after</td></tr></table>` }, sessionId);
      await new Promise((r) => setTimeout(r, 300));
      // The stylesheet is handed to the browser as an argument, never written into the code it runs (control-center-shots.mjs).
      const global = (await send('Runtime.evaluate', { expression: 'globalThis' }, sessionId)).result.objectId;
      const fn = function (css) { const s = document.createElement('style'); s.textContent = css; document.head.appendChild(s); return Math.round(document.getElementById('after').getBoundingClientRect().left); };
      return (await send('Runtime.callFunctionOn', { objectId: global, functionDeclaration: String(fn), arguments: [{ value: css }], returnByValue: true }, sessionId)).result.value;
    };
    assert.notEqual(await where('Just now', ''), await where('1 min ago', ''), 'the clock does move the page, with nothing holding it');
    assert.equal(await where('Just now', QUIET), await where('1 min ago', QUIET), 'and QUIET holds it still');
  } finally { b.kill(); }
});

// A round builds the page twice: once for its audit to measure on, and once after the audit for the team. The page's
// own pages were read in both, ten minutes each on a large library (twenty of its 37), and the first read went with
// its page. Only the round's own build reads them now.
test('the page a round builds for its audit does not read the page\'s own pages; the round\'s build does', { timeout: budget(600000) }, async (t) => {
  const { findChrome } = await import('../lib/cdp.mjs');
  if (!findChrome({ playwright: true }) || typeof WebSocket === 'undefined') { t.skip('no Chrome'); return; }
  const dir = tempDir('cc-round-pages-');
  cpSync(HARBOR, dir, { recursive: true });
  const run = (args, env = {}) => spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center', '--no-publish', ...args], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1', CI: '', ...env } });
  const OWN = /The control center's own (\d+ of )?\d+ pages|None of the control center's/;
  const forAudit = run(['--no-a11y-bake'], { DESIGN_SYSTEM_ENGINE_ROUND: '1' });
  assert.equal(forAudit.status, 0, forAudit.stdout + forAudit.stderr);
  assert.doesNotMatch(forAudit.stdout, OWN, 'the page for the audit reads none of its own pages');
  const alone = run(['--no-a11y-bake']);
  assert.equal(alone.status, 0, alone.stdout + alone.stderr);
  assert.match(alone.stdout, OWN, 'the same build outside a round reads them');
});
