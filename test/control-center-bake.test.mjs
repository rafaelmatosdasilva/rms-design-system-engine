// The control center's accessibility, tried while the page is built and kept in it (control-center-bake.mjs): the results go
// in once, replace an earlier build's, and never close the page's own script early.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBaked, withoutBaked, BAKED_ID, ageOpen, withOpenSince, OPEN_ID, savedFor } from '../lib/control-center-bake.mjs';
import { budget, tempDir } from './helpers.mjs';

test('the results are kept in the page right after its data, before its script reads them; an earlier build\'s replaced', () => {
  const page = '<html><body><main></main><script type="application/json" id="cc-data">{}</script><script>var x = 1;</script></body></html>';
  const one = withBaked(page, { at: 't1', results: { chip: { sig: 'a', live: { tried: 4 }, items: [] } } });
  assert.match(one, new RegExp(`id="cc-data">\\{\\}</script><script id="${BAKED_ID}" type="application/json">\\{"at":"t1".*</script><script>var x = 1;</script></body></html>$`));
  // A page with no data of its own: before its first script.
  assert.match(withBaked('<body><script>go()</script></body>', { at: 't', results: {} }), new RegExp(`^<body><script id="${BAKED_ID}"[^>]*>.*</script><script>go\\(\\)</script></body>$`));
  const two = withBaked(one, { at: 't2', results: {} });
  assert.equal(two.split(BAKED_ID).length, 2, 'one set of results, never two');
  assert.match(two, /"at":"t2"/);
  assert.equal(withoutBaked(two), page, 'taken out, the page is as it was built');
});

test('what a component holds never closes the script it is kept in', () => {
  const out = withBaked('<body></body>', { at: 't', results: { x: { items: [{ html: '</script><img src=x onerror=alert(1)>' }] } } });
  assert.equal(out.match(/<\/script>/g).length, 1);
  assert.equal(JSON.parse(out.match(/<script[^>]*>([\s\S]*?)<\/script>/)[1]).results.x.items[0].html, '</script><img src=x onerror=alert(1)>');
});

test('a page whose script stops is said at once, never waited out for an hour', { timeout: budget(120000) }, async (t) => {
  const { findChrome } = await import('../lib/cdp.mjs');
  if (!findChrome({ playwright: true }) || typeof WebSocket === 'undefined') { t.skip('no Chrome'); return; }
  const { writeFileSync, rmSync } = await import('node:fs');
  const { join } = await import('node:path');
  const { bakeA11y } = await import('../lib/control-center-bake.mjs');
  const dir = tempDir('cc-dead-');
  try {
    const file = join(dir, 'index.html');
    writeFileSync(file, '<html><body><script type="application/json" id="cc-data">{"components":[{"name":"chip"}]}</script><script>rows.push(1); window.__ccA11yResults = function () { return {}; };</script></body></html>');
    const t0 = Date.now();
    const r = await bakeA11y(file, { jobs: 1, timeoutMs: 60 * 60 * 1000 });
    assert.equal(r.dead, true, JSON.stringify(r));
    assert.ok(Date.now() - t0 < 60000, 'said within a minute');
    assert.match(r.errors.join(), /rows is not defined/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('the time limit is a time: a page that stops answering ends the bake by the clock, never waited out a try at a time', { timeout: budget(120000) }, async (t) => {
  const { findChrome } = await import('../lib/cdp.mjs');
  if (!findChrome({ playwright: true }) || typeof WebSocket === 'undefined') { t.skip('no Chrome'); return; }
  const { writeFileSync, rmSync } = await import('node:fs');
  const { join } = await import('node:path');
  const { bakeA11y } = await import('../lib/control-center-bake.mjs');
  const dir = tempDir('cc-frozen-');
  try {
    const file = join(dir, 'index.html');
    // It starts its sweep, measures one component, then its script never gives the page back.
    writeFileSync(file, '<html><body><script type="application/json" id="cc-data">{"components":[{"name":"chip"},{"name":"tag"}]}</script><script>var r = { chip: { sig: "c", live: { tried: 1 }, items: [] } }; window.__ccA11yResults = function () { return r; }; setTimeout(function () { for (;;) {} }, 1500);</script></body></html>');
    const t0 = Date.now();
    const r = await bakeA11y(file, { jobs: 1, timeoutMs: 6000, askMs: 1500 });
    const took = Date.now() - t0;
    assert.ok(took < 40000, `ended by its deadline, not by the connection's two minutes a try (${took} ms)`);
    assert.equal(r.dead, false, JSON.stringify(r));
    assert.equal(r.unfinished, 1, 'said as not done');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('what a page measured is read as it goes, so a page that stops answering at the end keeps what it measured', { timeout: budget(120000) }, async (t) => {
  const { findChrome } = await import('../lib/cdp.mjs');
  if (!findChrome({ playwright: true }) || typeof WebSocket === 'undefined') { t.skip('no Chrome'); return; }
  const { writeFileSync, rmSync } = await import('node:fs');
  const { join } = await import('node:path');
  const { bakeA11y } = await import('../lib/control-center-bake.mjs');
  const dir = tempDir('cc-slowing-');
  try {
    const file = join(dir, 'index.html');
    // It measures one component, then, as a large system's page did an hour in, it stops answering: the read at the
    // end gets nothing back.
    writeFileSync(file, '<html><body><script type="application/json" id="cc-data">{"components":[{"name":"chip"},{"name":"tag"}]}</script><script>var r = { chip: { sig: "c", live: { tried: 1 }, items: [] } }; window.__ccA11yResults = function () { return r; }; setTimeout(function () { for (;;) {} }, 3500);</script></body></html>');
    const said = [];
    const r = await bakeA11y(file, { jobs: 1, timeoutMs: 7000, askMs: 1500, readEveryMs: 500, say: (l) => said.push(l), sayEveryMs: 1000 });
    assert.equal(r.unfinished, 1, 'said as not done');
    // Said as it went, never silent while it worked: the theme, what it had measured, and the time it had left.
    assert.ok(said.length >= 2, `a line a second while it worked (${said.length})`);
    assert.match(said[said.length - 1], /^ {3}♿ \d+ min: default (\d+ of \d+|done) \(at most \d+ min left\)$/, said.join('\n'));
    assert.deepEqual(Object.keys(r.results), ['chip'], 'what it measured before it stopped answering is kept');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('what a build measured goes over the saved results, never in place of them', async () => {
  const { overSaved } = await import('../lib/control-center-bake.mjs');
  const saved = { default: { chip: { sig: 'a' }, tag: { sig: 'b' } }, hub: { chip: { sig: 'a' } } };
  // A build out of time: one theme gave nothing, another one component, measured again.
  assert.deepEqual(overSaved(saved, { default: {}, hub: { chip: { sig: 'z' } }, id: { tag: { sig: 'c' } } }),
    { default: { chip: { sig: 'a' }, tag: { sig: 'b' } }, hub: { chip: { sig: 'z' } }, id: { tag: { sig: 'c' } } });
  assert.deepEqual(overSaved(null, { default: { chip: { sig: 'a' } } }), { default: { chip: { sig: 'a' } } });
});

test('video players are never loaded while the bake measures the page', async () => {
  const { BLOCKED_PLAYERS } = await import('../lib/control-center-bake.mjs');
  const glob = (p) => new RegExp('^' + p.split('*').map((x) => x.replace(/[.?+^${}()|[\]\\]/g, '\\$&')).join('.*') + '$');
  const blocked = (u) => BLOCKED_PLAYERS.some((p) => glob(p).test(u));
  for (const u of ['https://www.youtube.com/embed/abc?rel=0', 'https://www.youtube-nocookie.com/embed/abc', 'https://player.vimeo.com/video/1']) assert.ok(blocked(u), u);
  for (const u of ['https://www.youtube.com/watch?v=abc', 'file:///x/index.html', 'https://example.com/a.png']) assert.ok(!blocked(u), u);
});

test('saved results go into the page before it tries anything, so it tries only what changed; they come back with the new ones', { timeout: budget(120000) }, async (t) => {
  const { findChrome } = await import('../lib/cdp.mjs');
  if (!findChrome({ playwright: true }) || typeof WebSocket === 'undefined') { t.skip('no Chrome'); return; }
  const { writeFileSync, readFileSync, rmSync } = await import('node:fs');
  const { join } = await import('node:path');
  const { bakeA11y, readSaved, RESULTS_FILE } = await import('../lib/control-center-bake.mjs');
  const dir = tempDir('cc-saved-');
  try {
    const file = join(dir, 'index.html');
    // A page with three themes (the default one, a brand and a theme over it, Acme Retail) that keeps what it was given for the theme it is opened
    // in and tries only the component it has no result for there.
    writeFileSync(file, '<html><body><script type="application/json" id="cc-data">{"components":[{"name":"chip"},{"name":"tag"}],"brands":{"list":[{"key":"acme"},{"key":"retail","parent":"acme"}]}}</script><script>var th = new URLSearchParams(location.search).get("brand") || "default", b = JSON.parse((document.getElementById("cc-a11y-baked") || {}).textContent || "null"), r = (b && b.themes && b.themes[th]) || {}; r.tag = { sig: "t1-" + th, live: { tried: 1 }, items: [] }; window.__ccA11yResults = function () { return r; }; window.__ccSweepDone = true;</script></body></html>');
    const saved = { default: { chip: { sig: 'c1', live: { tried: 3 }, items: [] } } };
    const r = await bakeA11y(file, { jobs: 1, saved });
    assert.deepEqual(r.themeList, ['default', 'acme', 'retail'], 'the default theme, and every brand and theme the choice offers, one others are drawn over too');
    assert.equal(r.reused, 1, JSON.stringify(r));
    assert.deepEqual(Object.keys(r.themes.default).sort(), ['chip', 'tag']);
    assert.deepEqual(Object.keys(r.themes.retail), ['tag'], 'a theme with nothing saved tries everything there');
    assert.equal(r.themes.retail.tag.sig, 't1-retail', 'each theme tried in itself');
    assert.match(readFileSync(file, 'utf8'), /"themes":\{"default":\{"chip":\{"sig":"c1"/, 'the page keeps the saved result');
    writeFileSync(join(dir, RESULTS_FILE), JSON.stringify({ at: 't', themes: r.themes }));
    assert.deepEqual(Object.keys(readSaved(join(dir, RESULTS_FILE))).sort(), ['acme', 'default', 'retail']);
    writeFileSync(join(dir, 'old.json'), JSON.stringify({ at: 't', results: { chip: {} } }));
    assert.deepEqual(readSaved(join(dir, 'old.json')), { default: { chip: {} } }, 'an older file with one set is the default theme\'s');
    assert.deepEqual(readSaved(join(dir, 'none.json')), {});
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('each open task keeps the day it was first found; a new one starts now, a closed one leaves', () => {
  assert.deepEqual(ageOpen({ 'chip\u0000a': '2026-01-01', 'chip\u0000gone': '2026-01-02' }, ['chip\u0000a', 'chip\u0000b'], '2026-03-01'), { 'chip\u0000a': '2026-01-01', 'chip\u0000b': '2026-03-01' });
  const page = '<script id="cc-data" type="application/json">{}</script><script>run()</script>';
  const once = withOpenSince(page, { a: '2026-01-01' }), twice = withOpenSince(once, { b: '</script>' });
  assert.match(once, new RegExp(`id="cc-data"[^>]*>{}</script><script id="${OPEN_ID}"`));
  assert.equal((twice.match(new RegExp(OPEN_ID, 'g')) || []).length, 1, 'replaced, never added twice');
  assert.doesNotMatch(twice, /"<\/script>"/, 'a value never closes the tag');
});

test('the default theme saved by another name (an older build named it after the system) is read as default, never a guess', () => {
  assert.deepEqual(savedFor({ acme: { chip: {} }, retail: {} }, ['default', 'retail']), { default: { chip: {} }, retail: {} });
  assert.deepEqual(savedFor({ acme: {}, northwind: {} }, ['default']), { acme: {}, northwind: {} }, 'never a guess between two');
  assert.deepEqual(savedFor({ default: { chip: {} }, acme: {} }, ['default']), { default: { chip: {} }, acme: {} });
});

test('a page built without trying its accessibility carries the saved results: the browser tries only what changed', { timeout: budget(250000) }, async () => {
  const { spawnSync } = await import('node:child_process');
  const { join, dirname } = await import('node:path');
  const { writeFileSync } = await import('node:fs');
  const { fileURLToPath } = await import('node:url');
  const { fixtureProject } = await import('./helpers.mjs');
  const { readPage } = await import('../lib/control-center-files.mjs');
  const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
  const dir = fixtureProject(join(ENGINE, 'test', 'fixtures', 'demo-ds'), 'cc-saved-');
  writeFileSync(join(dir, 'a11y-results.snapshot.json'), JSON.stringify({ at: '2026-01-01T00:00:00.000Z', themes: { acme: { button: { sig: 'x.y', live: { ran: {} }, items: [] } } } }));
  const r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center', '--no-a11y-bake'], { cwd: dir, encoding: 'utf8', timeout: budget(240000), env: { ...process.env, NO_COLOR: '1' } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /Accessibility from the saved results/);
  const baked = JSON.parse(new RegExp(`<script id="${BAKED_ID}" type="application/json">([\\s\\S]*?)</script>`).exec(readPage(join(dir, '.design-system-engine-out', 'control-center', 'index.html')))[1]);
  assert.deepEqual(baked, { at: '2026-01-01T00:00:00.000Z', themes: { default: { button: { sig: 'x.y', live: { ran: {} }, items: [] } } } });
});

test('pages try at once only as many as the machine\'s memory holds', async () => {
  const { jobsFor } = await import('../lib/control-center-bake.mjs');
  const GB = 1024 ** 3;
  assert.equal(jobsFor({ cores: 8, memory: 8 * GB }), 1, 'an 8 GB laptop: one page at a time');
  assert.equal(jobsFor({ cores: 8, memory: 16 * GB }), 1, 'a 16 GB laptop: one, never four that swap');
  assert.equal(jobsFor({ cores: 12, memory: 32 * GB }), 3);
  assert.equal(jobsFor({ cores: 2, memory: 64 * GB }), 2, 'never more than its cores');
  assert.equal(jobsFor({ cores: 16, memory: 128 * GB }), 4, 'never more than four');
});
