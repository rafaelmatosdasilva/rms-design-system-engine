// Each change read from the intent layer is kept (the snapshot's changes, newest first, the last 50) and shown on the
// control center's History as an Intent layer card: the pages it changed, the commit that made it, and the components those
// pages document; each component's own History lists the changes to its page.
import { test } from 'node:test';
import { templateText } from '../lib/control-center-template.mjs';
import assert from 'node:assert/strict';
import { cpSync, writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readPage } from '../lib/control-center-files.mjs';
import { budget, tempDir } from './helpers.mjs';

// A day of another year is said with its year (dayShort, whenShort), so what is expected follows the day the test runs.
const YEAR = new Date().getFullYear() === 2026 ? '' : ' 2026';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const HARBOR = join(ENGINE, 'test', 'fixtures', 'harbor-ds');

test('the layer\'s changes on History: a row each in its one table, linked to the components their pages document, and on each component\'s own History', { timeout: budget(300000) }, async (t) => {
  const dir = tempDir('cc-intent-history-');
  cpSync(HARBOR, dir, { recursive: true });
  mkdirSync(join(dir, 'docs', 'components'), { recursive: true });
  writeFileSync(join(dir, 'docs', 'components', 'button.md'), '# button\n\nThe next step the person is expected to take.\n\n## When to use\n\n- To submit a form.\n');
  writeFileSync(join(dir, 'docs', 'components', 'saving.md'), '# Saving\n\nSave a long form as a draft.\n');
  const cfg = JSON.parse(readFileSync(join(dir, 'ds-config.json'), 'utf8'));
  cfg.intentLayer = 'docs';
  writeFileSync(join(dir, 'ds-config.json'), JSON.stringify(cfg, null, 2));
  const build = () => spawnSync(process.execPath, [join(ENGINE, 'audit.mjs'), '--control-center', '--no-a11y-bake'], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  let r = build();
  assert.equal(r.status, 0, r.stdout + r.stderr);
  // Two changes read before (newest first), as a layer read where it lives keeps them.
  const snapFile = join(dir, 'intent-layer.snapshot.json');
  const snap = JSON.parse(readFileSync(snapFile, 'utf8'));
  snap.changes = [
    { from: 'b0', to: 'c2d4e6f8a0b1', at: '2026-10-31T09:00:00Z', url: 'https://github.com/acme/guidelines/commit/c2d4e6f8a0b1', files: ['docs/components/button.md', 'docs/components/saving.md'], pages: ['button', 'Saving'], by: 'Done by Quokka · pushed by Wombat' },
    { from: 'a0', to: 'b0b1b2b3b4b5', at: '2026-10-20T09:00:00Z', files: ['docs/README.md'], pages: [] },
  ];
  writeFileSync(snapFile, JSON.stringify(snap, null, 2));
  r = build();
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const page = join(dir, '.design-system-engine-out', 'control-center', 'index.html');
  const data = JSON.parse(readPage(page).match(/<script type="application\/json" id="cc-data">([\s\S]*?)<\/script>/)[1]);
  assert.deepEqual(data.intentChanges.map((x) => [x.to, x.pages, x.components, x.files]), [['c2d4e6f8a0b1', ['button', 'Saving'], ['button'], 2], ['b0b1b2b3b4b5', [], [], 1]]);
  // Who did each, beside who answers a decision: a change whose commit names nobody says nothing rather than guessing.
  assert.deepEqual(data.intentChanges.map((x) => x.by ?? null), ['Done by Quokka · pushed by Wombat', null]);
  // The pages that document no component, known by the match and never by the name: only they are named in What.
  assert.deepEqual(data.intentChanges.map((x) => x.alone), [['Saving'], []]);
  assert.equal(JSON.parse(readFileSync(snapFile, 'utf8')).changes.length, 2, 'kept as they were while the layer did not move');

  const { findChrome, launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED } = await import('../lib/cdp.mjs');
  const chromePath = findChrome({ playwright: true });
  if (!chromePath || typeof WebSocket === 'undefined') { t.skip('no Chrome'); return; }
  const c = await launchChrome(chromePath);
  try {
    const { send, on, close } = await connectCDP(c.wsUrl);
    const errors = []; on('Runtime.exceptionThrown', (p) => errors.push(p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text));
    const { sessionId } = await openPage(send, `file://${page}#history`);
    await waitForTrue(send, sessionId, FILE_PAGE_LOADED);
    const run = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true }, sessionId)).result.value;
    assert.equal(await waitForTrue(send, sessionId, `!!document.querySelector('#history tr[data-chip="docs"]')`, { attempts: 200 }), true, 'History has its rows');
    // One table, a row each: its date and time, its source, what it did, what it affects, who did it.
    // What was done is said again above Affects only where its own column finds no room, which goes by the machine's fonts: left out here.
    await run(`document.head.insertAdjacentHTML('beforeend', '<style>.tl-both { display: none !important; }</style>')`);
    assert.deepEqual(await run(`[...document.querySelectorAll('#history table.cc-log thead th')].map((th) => th.textContent)`), ['Date', 'Source', 'Action', 'Affects', 'Author', 'Open']);
    const rows = await run(`[...document.querySelectorAll('#history tr[data-chip="docs"]')].map((tr) => [...tr.cells].map((c) => c.innerText.replace(/\\s+/g, ' ').trim()))`);
    assert.equal(rows.length, 2);
    assert.match(rows[0][0], new RegExp(`^3[01] Oct${YEAR}, \\d\\d:\\d\\d$`), 'its day and time, as the reader\'s clock says it, in the page\'s short form (whenShort)');
    assert.deepEqual(rows[0].slice(1), ['Documentation', 'Intent layer updated', 'button', 'Quokka · pushed by Wombat', '']);
    assert.deepEqual(rows[1].slice(1), ['Documentation', 'Intent layer updated', 'The whole system', '', '']);
    // What changed is said in the panel its row opens, with its commit.
    const opened = async (row) => { await run(`document.querySelector('${row} .tl-go').click()`); await waitForTrue(send, sessionId, `!!document.querySelector('#cc-tl-panel .pg-par-card, #cc-tl-panel .cc-lead-card, #cc-tl-panel .cc-il-line')`); const said = await run(`document.querySelector('#cc-tl-panel').innerText.replace(/\\s+/g, ' ')`); const commit = await run(`!!document.querySelector('#cc-tl-panel a[href^="https://github.com/acme/guidelines/commit/"]')`); await run(`document.querySelector('#cc-tl-panel')._shut()`); return [said, commit]; };
    const [said, commit] = await opened('#history tr[data-chip="docs"]');
    assert.match(said, /2 pages changed/); assert.match(said, /Saving/); assert.equal(commit, true, 'its commit linked');
    assert.equal(await run(`document.querySelectorAll('#history .pg-par-card').length`), 1, 'one table, never a card per change, in the card every table of the guide has');
    assert.equal(await run(`document.querySelector('#history tr[data-chip="docs"] a[href="#c-button/documentation"]') !== null`), true, 'the component its page documents');
    // A chip of its own when History has another kind beside it (one kind alone needs none).
    assert.match(templateText(), /var kinds = Object\.keys\(LOG_SOURCE\)\.map/, 'the one list of sources');
    assert.deepEqual(await run(`[...document.querySelectorAll('#history .cc-chip')].filter((c) => c.getClientRects().length).map((c) => c.querySelector('.cc-chip-label').textContent)`), [], 'one kind alone: no filter shows');
    // The button's own History: the change to its page.
    await run(`location.hash = '#c-button/history'`);
    // The History page's own table, its heads and its row, filtered to the button: the change to its page alone.
    assert.equal(await waitForTrue(send, sessionId, `!!document.querySelector('#c-button [data-area="log"] table.cc-log tr[data-chip="docs"]')`, { attempts: 200 }), true, 'the button\'s History has its row');
    assert.deepEqual(await run(`[...document.querySelectorAll('#c-button [data-area="log"] table.cc-log thead th')].map((th) => th.textContent)`), ['Date', 'Source', 'Action', 'Affects', 'Author', 'Open']);
    const own = await run(`[...document.querySelectorAll('#c-button [data-area="log"] tr[data-chip="docs"]')].map((tr) => [...tr.cells].map((c) => c.innerText.replace(/\\s+/g, ' ').trim()))`);
    assert.equal(own.length, 1, 'only the change that affects it');
    assert.deepEqual(own[0].slice(1), rows[0].slice(1), 'the same row as History\'s');
    assert.deepEqual(errors, []);
    close();
  } finally { c.kill(); }
});

test('the code on History: a row each commit, the issues it names, how many commits an issue has (and those alone), its release, its people by one name', { timeout: budget(300000) }, async (t) => {
  const dir = tempDir('cc-code-history-');
  cpSync(HARBOR, dir, { recursive: true });
  const cfg = JSON.parse(readFileSync(join(dir, 'ds-config.json'), 'utf8'));
  cfg.changelog = { ticket: '#\\d+|REV-\\d+' };
  writeFileSync(join(dir, 'ds-config.json'), JSON.stringify(cfg, null, 2));
  const git = (who, ...a) => spawnSync('git', a, { cwd: dir, encoding: 'utf8', env: { ...process.env, GIT_AUTHOR_NAME: who, GIT_COMMITTER_NAME: who, GIT_AUTHOR_EMAIL: 'a@example.test', GIT_COMMITTER_EMAIL: 'a@example.test' } });
  git('x', 'init', '-q', '-b', 'main');
  git('Setup', 'add', '-A'); git('Setup', 'commit', '-qm', 'The system as it was', '--date', '2026-10-01T09:00:00Z');   // its Figma snapshots: a read of Figma, not a row of the code
  writeFileSync(join(dir, 'notes.txt'), 'zero\n'); git('Quokka da Wombat', 'add', '-A'); git('Quokka da Wombat', 'commit', '-qm', '#11 - the tile, first', '--date', '2026-10-15T10:57:00Z');
  git('x', 'tag', 'v1.0.0');
  writeFileSync(join(dir, 'notes.txt'), 'one\n'); git('ACME\\wombat', 'add', '-A'); git('ACME\\wombat', 'commit', '-qm', '#11 - the tile, second', '--date', '2026-10-16T14:47:00Z');
  writeFileSync(join(dir, 'notes.txt'), 'two\n'); git('quokka.da.wombat', 'add', '-A'); git('quokka.da.wombat', 'commit', '-qm', '[#11 #12 - REV-1] Code review', '--date', '2026-10-17T10:06:00Z');
  const r = spawnSync(process.execPath, [join(ENGINE, 'audit.mjs'), '--control-center', '--no-a11y-bake'], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const page = join(dir, '.design-system-engine-out', 'control-center', 'index.html');
  const { findChrome, launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED } = await import('../lib/cdp.mjs');
  const chromePath = findChrome({ playwright: true });
  if (!chromePath || typeof WebSocket === 'undefined') { t.skip('no Chrome'); return; }
  const c = await launchChrome(chromePath);
  try {
    const { send, on, close } = await connectCDP(c.wsUrl);
    const errors = []; on('Runtime.exceptionThrown', (p) => errors.push(p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text));
    const { sessionId } = await openPage(send, `file://${page}#history`);
    await waitForTrue(send, sessionId, FILE_PAGE_LOADED);
    const run = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true }, sessionId)).result.value;
    assert.equal(await waitForTrue(send, sessionId, `!!document.querySelector('#history tr[data-chip="code"]')`, { attempts: 200 }), true, 'History has its rows');
    const rows = async () => run(`[...document.querySelectorAll('#history tr[data-chip="code"]:not([hidden])')].map((tr) => [...tr.cells].slice(1).map((c) => c.innerText.replace(/\\s+/g, ' ').trim()))`);
    const all = await rows();
    assert.equal(all.length, 3, 'a row each commit');
    assert.match(all[0][1], /^Updated$/, 'what was done');
    assert.deepEqual(all.map((x) => x[3]), ['Quokka da Wombat', 'wombat', 'Quokka da Wombat'], 'one person by the name they sign with; a Windows sign-in by its name alone');
    // The release it shipped in sits under the day it was made, in the page's own version tag, and nowhere else: a
    // commit no release holds yet carries none, and so does everything that ships in no release.
    const when = async () => run(`[...document.querySelectorAll('#history tr[data-chip="code"]:not([hidden])')].map((tr) => tr.cells[0].innerText.replace(/\\s+/g, ' ').trim())`);
    assert.match((await when())[2], new RegExp(`^15 Oct${YEAR}, \\d\\d:\\d\\d v1\\.0\\.0$`), 'its day, its time, then the release it shipped in');
    assert.equal(await run(`document.querySelectorAll('#history .cc-log-release').length`), 1, 'only the commit a release holds is tagged');
    assert.equal(await run(`!!document.querySelector('#history .cc-log-release .cc-status')`), true, 'the page\'s own version tag, as beside the system\'s name');
    // Sorted by Date, newest first, as the page opens; only the columns rows of one moment share can sort.
    assert.deepEqual(await run(`[...document.querySelectorAll('#history table.cc-log th[data-sort]')].map((th) => th.getAttribute('data-sort'))`), ['Date', 'Source', 'Action', 'Author'], 'never Affects, which is one row\'s own');
    assert.equal(await run(`document.querySelector('#history th[data-sort="Date"]').getAttribute('aria-sort')`), 'descending', 'newest first as it opens, and the head says so');
    await run(`document.querySelector('#history th[data-sort="Date"] .cc-mx-sort').click()`);
    assert.equal(await run(`document.querySelector('#history th[data-sort="Date"]').getAttribute('aria-sort')`), 'ascending');
    assert.deepEqual((await when()).map((d) => d.split(',')[0]), ['15 Oct', '16 Oct', '17 Oct'].map((d) => d + YEAR), 'oldest first, clicked once');
    await run(`document.querySelector('#history th[data-sort="Date"] .cc-mx-sort').click()`);
    assert.deepEqual((await when()).map((d) => d.split(',')[0]), ['17 Oct', '16 Oct', '15 Oct'].map((d) => d + YEAR), 'newest first again, clicked twice');
    // An issue's count shows its commits alone, and a way back to every change.
    await run(`document.querySelector('#history tr[data-chip="code"] .tl-go').click()`);
    assert.equal(await waitForTrue(send, sessionId, `!!document.querySelector('#cc-tl-panel [data-ticket="#11"]')`), true, 'the panel counts the commits of each issue');
    const code = await run(`document.querySelector('#cc-tl-panel').innerText.replace(/\\s+/g, ' ')`);
    for (const w of [/#11 · 3 commits/, /#12/, /REV-1/, /Code review/]) assert.match(code, w);
    await run(`document.querySelector('#cc-tl-panel [data-ticket="#11"]').click()`);
    assert.equal(await waitForTrue(send, sessionId, `!!document.querySelector('#history .cc-log-only-bar') && !document.querySelector('#history .cc-log-only-bar').hidden`), true, 'pressed, the table shows them alone');
    assert.equal((await rows()).length, 3);
    assert.match(await run(`document.querySelector('#history .cc-log-only-bar').innerText`), /The commits of #11/);
    await run(`document.querySelector('#history [data-ticket-all]').click()`);
    // Scrolled, the lowest bar paints the gap the table's head sticks under, as over every table: no row shows above the head.
    await run(`window.scrollTo(0, 400); window.dispatchEvent(new Event('scroll'))`);
    assert.equal(await waitForTrue(send, sessionId, `!!document.querySelector('#history .cc-sticky-band')`, { attempts: 50 }), true, 'the History table has the band over it');
    assert.equal(await run(`document.querySelector('#history .cc-log-only-bar').hidden`), true);
    assert.deepEqual(errors, []);
    close();
  } finally { c.kill(); }
});

// History filtered to one component: Affects lists the components its rows touch, with a search, and works with Source
// (the owner's, 16 December 2026).
test('History filters by what a change affects', { timeout: budget(300000) }, async (t) => {
  const dir = tempDir('cc-history-affects-');
  cpSync(HARBOR, dir, { recursive: true });
  const git = (...a) => spawnSync('git', a, { cwd: dir, encoding: 'utf8', env: { ...process.env, GIT_AUTHOR_NAME: 'Ada', GIT_COMMITTER_NAME: 'Ada', GIT_AUTHOR_EMAIL: 'a@example.test', GIT_COMMITTER_EMAIL: 'a@example.test' } });
  git('init', '-q', '-b', 'main'); git('add', '-A'); git('commit', '-qm', 'The system as it was', '--date', '2026-10-01T09:00:00Z');
  const touch = (f, m, d) => { writeFileSync(join(dir, f), readFileSync(join(dir, f), 'utf8') + '\n<!-- ' + m + ' -->\n'); git('add', '-A'); git('commit', '-qm', m, '--date', d); };
  touch('components/HbButton.vue', 'The button, tighter', '2026-10-15T10:00:00Z');
  touch('components/HbBadge.vue', 'The badge, rounder', '2026-10-16T10:00:00Z');
  touch('components/HbButton.vue', 'The button, again', '2026-10-17T10:00:00Z');
  const css = join(dir, 'styles/tokens.css'); writeFileSync(css, readFileSync(css, 'utf8').replace('--hb-text-default: #15202b', '--hb-text-default: #101820'));
  git('add', '-A'); git('commit', '-qm', 'The text, darker', '--date', '2026-10-18T10:00:00Z');
  const r = spawnSync(process.execPath, [join(ENGINE, 'audit.mjs'), '--control-center', '--no-a11y-bake'], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const page = join(dir, '.design-system-engine-out', 'control-center', 'index.html');
  const { findChrome, launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED } = await import('../lib/cdp.mjs');
  const chromePath = findChrome({ playwright: true });
  if (!chromePath || typeof WebSocket === 'undefined') { t.skip('no Chrome'); return; }
  const c = await launchChrome(chromePath);
  try {
    const { send, on, close } = await connectCDP(c.wsUrl);
    const errors = []; on('Runtime.exceptionThrown', (p) => errors.push(p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text));
    const { sessionId } = await openPage(send, `file://${page}#history`);
    await waitForTrue(send, sessionId, FILE_PAGE_LOADED);
    const run = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true }, sessionId)).result.value;
    assert.equal(await waitForTrue(send, sessionId, `!!document.querySelector('#history [data-aff-menu]')`, { attempts: 200 }), true, 'History has an Affects filter');
    const subjects = async () => run(`[...document.querySelectorAll('#history tr[data-chip="code"]:not([hidden])')].map((tr) => tr.querySelector('.cc-log-aff').innerText.replace(/\\s+/g, ' ').trim())`);
    const names = await run(`[...document.querySelectorAll('#history [data-aff-pick]')].map((o) => o.getAttribute('data-aff-pick')).filter(Boolean)`);
    assert.ok(names.length >= 2, 'the components the rows touch: ' + names);
    const badge = names.find((n) => /badge/i.test(n)), button = names.find((n) => /button/i.test(n) && !/icon/i.test(n));
    assert.ok(badge && button, names.join(', '));
    await run(`document.querySelector('#history [data-aff-menu]').click()`);
    assert.equal(await run(`!!document.querySelector('#history .cc-dd-finds [data-dd-find]')`), true, 'a search of its own');
    await run(`document.querySelector('#history [data-aff-pick="${badge}"]').click()`);
    const onlyBadge = await subjects();
    assert.ok(onlyBadge.length && onlyBadge.every((s) => s.includes(badge)), onlyBadge.join(' | '));
    assert.equal(await run(`document.querySelector('#history [data-aff-menu] .cc-chip-word').textContent`), badge);
    await run(`document.querySelector('#history [data-pb-clear]').click()`);
    const all = await subjects();
    assert.ok(all.some((s) => s.includes(button)) && all.some((s) => s.includes(badge)), 'Clear filters shows every change again: ' + all.join(' | '));
    assert.equal(await run(`document.querySelector('#history [data-aff-menu] .cc-chip-word').textContent`), 'All');
    // Both, Components or Tokens, and a token is chosen by its name as a component is: its changes alone, named in Affects.
    assert.deepEqual(await run(`[...document.querySelectorAll('#history [data-aff-kind]')].map((b) => [b.textContent, !!b.querySelector('svg')])`), [['Both', false], ['Components', true], ['Tokens', true]]);
    const token = await run(`[...document.querySelectorAll('#history [data-aff-pick]')].map((o) => o.getAttribute('data-aff-pick')).find((n) => /text-default/.test(n))`);
    assert.ok(token, 'the token the commit moved is in the list');
    await run(`document.querySelector('#history [data-aff-menu]').click()`);
    // The kind is chosen first and the search under it finds in that kind; the list keeps its width whatever is chosen or typed.
    const box = async () => run(`(() => { const l = document.querySelector('#history .cc-dd-finds'), y = (q) => l.querySelector(q).getBoundingClientRect(); return { w: l.getBoundingClientRect().width, under: y('.cc-dd-find').top >= y('.tl-kinds').bottom - 1, find: l.querySelector('[data-dd-find]').placeholder }; })()`);
    const both = await box();
    assert.ok(both.w > 0 && both.under, 'the search is under the kinds'); assert.equal(both.find, 'Find in Affects');
    await run(`document.querySelector('#history [data-aff-kind="Components"]').click()`);
    assert.equal(await waitForTrue(send, sessionId, `document.querySelector('#history .cc-dd-finds [data-dd-find]').placeholder === 'Find in Components'`), true);
    assert.equal((await box()).w, both.w);
    await run(`document.querySelector('#history [data-aff-kind="Tokens"]').click()`);
    assert.equal(await waitForTrue(send, sessionId, `document.querySelector('#history .cc-dd-finds [data-dd-find]').placeholder === 'Find in Tokens'`), true);
    assert.equal((await box()).w, both.w);
    await run(`(() => { const f = document.querySelector('#history .cc-dd-finds [data-dd-find]'); f.value = 'zzz'; f.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    assert.equal((await box()).w, both.w, 'nor when nothing is found');
    await run(`document.querySelector('#history .cc-dd-finds .cc-search-clear').click()`);
    const listed = await run(`[...document.querySelectorAll('#history [data-aff-pick]')].filter((o) => o.getClientRects().length).map((o) => o.getAttribute('data-aff-pick')).filter(Boolean)`);
    assert.ok(listed.includes(token) && !listed.includes(badge), listed.join(', '));
    await run(`document.querySelector('#history [data-aff-pick="${token}"]').click()`);
    const moved = await subjects();
    assert.ok(moved.length >= 1 && moved.every((s) => s.includes(token)), moved.join(' | '));
    // The timeline keeps the choice: the tokens' row, and no component's.
    await run(`document.querySelector('#history [data-tl-view="timeline"]').click()`);
    assert.equal(await waitForTrue(send, sessionId, `!!document.querySelector('#history .tl-row, #history .tl-empty')`), true);
    await run(`(document.querySelector('#history .tl-empty [data-tl-at]') || document.body).click()`);
    assert.equal(await waitForTrue(send, sessionId, `!!document.querySelector('#history .tl-row')`), true);
    assert.deepEqual(await run(`[...document.querySelectorAll('#history .tl-row')].map((r) => r.getAttribute('aria-label'))`), ['Tokens']);
    await run(`document.querySelector('#history [data-tl-view="table"]').click()`);
    // Info names every source, and says which have nothing yet.
    await run(`document.querySelector('#history .cc-about-btn').click()`);
    assert.equal(await waitForTrue(send, sessionId, `!!document.querySelector('.cc-about-list')`), true);
    const info = await run(`[...document.querySelectorAll('.cc-about-list > li')].map((l) => [l.querySelector('.cc-status').textContent, !!l.querySelector('.cc-about-none')])`);
    assert.deepEqual(info.map((x) => x[0]), ['Code', 'Figma', 'Documentation', 'Decisions', 'Requests', 'Products', 'Themes']);
    assert.equal(info[0][1], false, 'the code has changes'); assert.equal(info.at(-1)[1], true, 'no theme has');
    assert.deepEqual(errors, []);
    close();
  } finally { c.kill(); }
});
