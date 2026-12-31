// The control center's own pages pass what a product's pages are held to (control-center-render.mjs): the fixture
// system's control center built by the engine's template, each page its menu links to opened by its address and read at
// a phone's, a tablet's and a desktop's width, light and dark. Nothing cut, spilled, over other words, stood in for,
// trapped or reported as an error. A page the template draws that breaks one of these fails here, before a team sees it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, symlinkSync, existsSync, writeFileSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { drawnAgain, checkPages, pageFaultLines, SIZED } from '../lib/control-center-render.mjs';
import { faultLine } from '../lib/render-faults.mjs';
import { findChrome } from '../lib/cdp.mjs';
import { budget, tempDir } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));

// The site is built, and every page of it read, once for the three tests below: each has its own time, so a busy runner
// that is slow at one is not out of time for the others (28 December 2026: all in one test, it ran past fifteen minutes).
let read = null;
const whole = () => (read ??= (async () => {
  const dir = tempDir('cc-pages-');
  cpSync(join(ENGINE, 'test', 'fixtures', 'harbor-ds'), dir, { recursive: true });
  symlinkSync(join(ENGINE, 'test', '.vue-tools', 'node_modules'), join(dir, 'node_modules'), 'dir');
  // A theme of the system's own beside the default one, so the pages are read in both.
  writeFileSync(join(dir, 'Dune.css'), ':root { --hb-action-primary: #b45309; }\n');
  const cfg = JSON.parse(readFileSync(join(dir, 'ds-config.json'), 'utf8'));
  writeFileSync(join(dir, 'ds-config.json'), JSON.stringify({ ...cfg, brands: { css: ['Dune.css'] } }));
  spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--brands-css'], { cwd: dir, encoding: 'utf8', timeout: 600000 });
  const built = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center', '--quick', '--force'], { cwd: dir, encoding: 'utf8', timeout: 600000 });
  const page = join(dir, '.design-system-engine-out', 'control-center', 'index.html');
  assert.ok(existsSync(page), `the control center was built\n${built.stdout}\n${built.stderr}`);
  assert.match(built.stdout, /3 of 3 Vue components drawn as the project's own Vite renders them/, `its components were drawn by their own build, or the page's options are not what it draws\n${built.stdout}\n${built.stderr}`);
  return { dir, page, r: await checkPages(page) };
})());

test('every page of the engine\'s own control center draws clean at each width, light and dark', { timeout: 900000 }, async () => {
  const { r } = await whole();
  assert.ok(!r.why, r.why);
  assert.deepEqual(r.themes, { read: ['dune'], left: [] }, 'every page read in the other theme too');
  assert.deepEqual(r.missed, [], 'each check found its own planted fault, so what it read is trusted');
  assert.ok(r.pages.length >= 10, `the menu's pages were each opened: ${r.pages.map((p) => p.page).join(', ')}`);
  for (const id of ['status', 'rules', 'tokens']) assert.ok(r.pages.some((p) => p.page === id), `#${id} was read`);
  assert.ok(r.pages.some((p) => p.page.startsWith('c-')), 'a component\'s own page was read');
  const faults = r.pages.flatMap((p) => p.findings.map((f) => `#${p.page}: ${faultLine(f)}`));
  assert.deepEqual(faults, [], (await pageFaultLines(r)).join('\n'));
  assert.deepEqual(r.unread, [], 'every page read in the time the step has');
});

test('three windows read the control center\'s pages as one does, and a theme\'s own fault is said in that theme', { timeout: 900000 }, async () => {
  const { dir, page, r } = await whole();
  // The pages are read a few at a time, each in a window of its own. An error two pages report, planted here, is found
  // on those two and no other, and every page is said in the same order, whether one window reads them all or three do.
  const planted = join(dir, '.design-system-engine-out', 'control-center', 'planted.html');
  const html = readFileSync(page, 'utf8'), end = html.lastIndexOf('</body>');   // the last one: the page's code writes the word too
  writeFileSync(planted, `${html.slice(0, end)}<script>addEventListener('hashchange', function () { var id = location.hash.slice(1).split(/[/?]/)[0]; if (id === 'tokens' || id === 'rules') console.error('planted on ' + id); });</script>${html.slice(end)}`);
  const shape = (x) => x.pages.map((p) => [p.page, p.findings.map((f) => faultLine(f))]);
  // Every page was read above. Some of them say whether the windows agree: the two planted, a few more, two components'.
  const all = r.pages.map((p) => p.page), few = [...new Set(['rules', 'tokens', ...all.slice(0, 4), ...all.filter((id) => id.startsWith('c-')).slice(0, 2)])];
  assert.ok(few.filter((id) => id.startsWith('c-')).length === 2 && few.length >= 6, few.join(', '));
  // At one width: whether the windows agree is what is read here, every width was read above.
  const ONE = [{ name: 'Desktop', px: 1280 }];
  const one = await checkPages(planted, { tabs: 1, themes: [], pages: few, widths: ONE }), three = await checkPages(planted, { tabs: 3, themes: [], pages: few, widths: ONE });
  assert.ok(!one.why && !three.why, one.why ?? three.why);
  assert.deepEqual(shape(one).filter(([, f]) => f.length), [['rules', ['the page reported an error: planted on rules']], ['tokens', ['the page reported an error: planted on tokens']]], 'one window finds each page\'s own error');
  assert.deepEqual(shape(three), shape(one), 'three windows find what one does, said in the same order');
  assert.deepEqual(three.unread, []);
  // A page slow to open once (the browser had just started) is opened in one more window: quick there, the others follow;
  // slow again, that window is closed and the first reads them all.
  const windows = async (slow) => {
    const opened = new Set(), shut = [];
    const x = await checkPages(planted, { tabs: 3, themes: [], schemes: ['light'], pages: few, widths: ONE, quickly: (ms, nth) => !slow.includes(nth), sends: (send) => (method, params, sid) => { if (method === 'Page.navigate' && /planted/.test(params.url)) opened.add(sid); if (method === 'Target.closeTarget') shut.push(params.targetId); return send(method, params, sid); } });
    assert.ok(!x.why, x.why);
    return { read: x.pages.map((p) => p.page), opened: opened.size, shut: shut.length };
  };
  const oneSlow = await windows([1]), bothSlow = await windows([1, 2]);
  assert.deepEqual([oneSlow.opened, bothSlow.opened], [3, 2], 'one slow opening is tried again');
  assert.equal(bothSlow.shut, oneSlow.shut + 1, 'the second slow one is closed');
  assert.deepEqual([oneSlow.read, bothSlow.read], [one.pages.map((p) => p.page), one.pages.map((p) => p.page)], 'every page read either way');
  assert.deepEqual(three.played.map((p) => p.page), one.played.map((p) => p.page), 'each Playground tried once, in the same order');
  // The fault of 24 December 2026, planted: in the theme alone, the page's background read from a variable that exists
  // nowhere on it. It is said in that theme, by its variable and by what turned see-through, and never of the default.
  const head = html.indexOf('</head>');
  writeFileSync(planted, `${html.slice(0, head)}<style>[data-brand="dune"] .cc-layout.cc-layout { --cc-bg: var(--cc-planted-nowhere); }</style>${html.slice(head)}`);
  const lost = await checkPages(planted, { pages: ['status'], schemes: ['light'] }), found = lost.pages.flatMap((p) => p.findings);
  assert.ok(found.length && found.every((f) => f.theme === 'dune'), JSON.stringify(found));
  assert.ok(found.some((f) => f.kind === 'novalue' && f.variable === '--cc-planted-nowhere' && f.property === '--cc-bg'), 'the variable with no value is named');
  assert.ok(found.some((f) => f.kind === 'seenthrough'), 'and what the rows are read through');
  assert.match((await pageFaultLines(lost)).join('\n'), /#status, theme dune: .*--cc-planted-nowhere, which has no value there/);
});

test('out of time or with an answer lost, the control center\'s pages left are named and those read are kept', { timeout: 900000 }, async () => {
  const { dir, page, r } = await whole();
  // Out of time, the rest are named, never read on and on: a library of hundreds of components has as many pages.
  const late = await checkPages(page, { timeoutMs: 1 });
  assert.equal(late.pages.length, 0);
  assert.ok(late.unread.length >= r.pages.length, late.unread.join(', '));
  assert.ok(!late.unread[0].startsWith('c-') && late.unread.at(-1).startsWith('c-'), 'the page\'s own pages come before the components\'');
  assert.deepEqual(await pageFaultLines(late), [`⚠️  None of the control center's ${late.unread.length} pages read: the 0 minutes this step has ran out first. The next build starts with them.`], 'never a tick for pages not read');
  // Out of time part-way through a page: the page begun first is read on past it, the one cut is not said as read, and
  // nothing of it is reported. The step ends there, however long the rest of that page would have taken.
  let asked = 0;
  const cutAt = await checkPages(page, { tabs: 1, ended: () => ++asked > 2 });
  assert.equal(cutAt.pages.length, 1, 'the first page, whole');
  assert.equal(cutAt.pages[0].page, r.pages[0].page);
  assert.deepEqual(cutAt.pages[0].findings, r.pages[0].findings, 'read as it is with all the time');
  assert.equal(cutAt.unread[0], r.pages[1].page, 'the page cut is left for the next build');
  // What is left is named as the menu names it, and two links may lead to one page: every page but the first is among
  // them, the one cut first, in the menu's order.
  for (const p of r.pages.slice(1)) assert.ok(cutAt.unread.includes(p.page), `${p.page} is left for the next build`);
  assert.ok(!cutAt.unread.includes(r.pages[0].page), 'the page read is not left');
  assert.equal(cutAt.unread.find((id) => r.pages.some((p) => p.page === id)), r.pages[1].page, 'the page cut comes first');
  assert.deepEqual(cutAt.unread, late.unread.filter((id) => cutAt.unread.includes(id)), 'in the order they are read');
  assert.ok(asked <= 3 + cutAt.unread.length, `no width or scheme read once out of time (${asked} looks at the time)`);
  // The first page has a limit of its own past the step's time: over it, nothing more of it is read, and it is left and said.
  let more = 0;
  const over = await checkPages(page, { tabs: 1, themes: [], ended: () => more > 0, spent: () => ++more > 2 });
  assert.deepEqual([over.pages.length, over.unread], [0, late.unread], 'the first page is left with the others, in their order');
  assert.ok(more <= 4, `no width or scheme read once over its limit (${more} looks at the time)`);
  assert.match((await pageFaultLines(over)).join('\n'), /^⚠️  None of the control center's \d+ pages read/);
  // An answer a busy machine never gave loses no page already read. The first page is begun again, and read whole even
  // when the time ran out meanwhile. A later one is left for the next build, and the pages after it are read.
  const lose = (from, times) => (send) => { let n = 0; return (method, ...rest) => method === 'Emulation.setDeviceMetricsOverride' && ++n >= from && n < from + times ? Promise.reject(new Error(`${method}: no answer within 30s`)) : send(method, ...rest); };
  // A few pages say it as well as all of them, a component's the last: read whole twice more, the site took this test past
  // its fifteen minutes on a busy runner (25 December 2026).
  const several = [...r.pages.slice(0, 3), r.pages.at(-1)].map((p) => p.page);
  assert.ok(several.at(-1).startsWith('c-'), several.join(', '));
  let sized = 0;
  await checkPages(page, { tabs: 1, themes: [], pages: several, sends: (send) => (method, ...rest) => { if (method === 'Emulation.setDeviceMetricsOverride') sized++; return send(method, ...rest); } });
  let looks = 0;
  // One after the other: three browsers at once on a busy runner lost an answer of their own, and another page was left
  // than the one whose answer is lost here.
  const begun = await checkPages(page, { tabs: 1, sends: lose(2, 1), ended: () => ++looks > 1 });   // the first size is the planted page's, the second the first page's
  const back = await checkPages(page, { tabs: 1, themes: [], pages: several, sends: lose(sized - 1, 1) });
  const gone = await checkPages(page, { tabs: 1, sends: lose(2, 1e9) });
  assert.deepEqual(begun.pages, [{ page: r.pages[0].page, findings: r.pages[0].findings }], 'the first page, begun again');
  assert.ok(!back.why, back.why);
  assert.equal(back.unread.length, 1, `one page left: ${back.unread.join(', ')}`);
  assert.deepEqual([...back.pages.map((p) => p.page), ...back.unread], several, 'the last page is left, and every other page is read');
  assert.ok(!gone.why && !gone.pages.length && gone.unread.length >= r.pages.length, 'a browser that never answers reads nothing, and the step still ends');
  // Lost in the reading of a page scrolled, only that reading goes, and it is said; lost twice in another theme, the
  // page is said as not read in that theme. The page itself is read either way.
  let sizes = 0;
  const some = { tabs: 1, pages: ['status'], schemes: ['light'] };
  await checkPages(page, { ...some, themes: [], sends: (send) => (method, ...rest) => { if (method === 'Emulation.setDeviceMetricsOverride') sizes++; return send(method, ...rest); } });
  // The first is the planted page's, the second the page's own.
  const loseReading = (send) => { let n = 0; return (method, params, ...rest) => method === 'Runtime.evaluate' && /4242/.test(params.expression) && ++n === 2 ? Promise.reject(new Error(`${method}: no answer within 30s`)) : send(method, params, ...rest); };
  // One after the other here too: beside two more browsers, a busy runner lost an answer of its own in the page itself.
  const still = await checkPages(page, { ...some, themes: [], sends: loseReading });
  const once = await checkPages(page, { ...some, sends: lose(sizes + 1, 1) });
  const theme = await checkPages(page, { ...some, sends: lose(sizes + 1, 2) });
  assert.deepEqual([still.why, still.pages.length, still.unread, still.slow], [undefined, 1, [], ['status']]);
  assert.match((await pageFaultLines(still)).join('\n'), /Too slow to answer, so not read for what is see-through or has no value: #status\./);
  assert.deepEqual([once.why, once.themes], [undefined, { read: ['dune'], left: [] }], 'lost once in another theme, the page is read again');
  assert.deepEqual([theme.why, theme.pages.length, theme.unread, theme.themes], [undefined, 1, [], { read: [], left: [{ theme: 'dune', pages: 1 }] }]);
  assert.match((await pageFaultLines(theme)).join('\n'), /Not read in every theme: 1 page in dune\./);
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
  // The page fits its title 150ms after the last resize. The check changes the width and reads at once, so it asks the
  // page to fit it now (SIZED): read sooner, the title stood at the size the width before left it, a desktop's on a
  // phone, on two lines, which twice failed CI as words drawn over the card under them (13 and 15 December 2026).
  const { findChrome, launchChrome, connectCDP, openPage, waitForTrue } = await import('../lib/cdp.mjs');
  const browser = await launchChrome(findChrome({ playwright: true }), { tmpPrefix: 'cc-sized-' });
  try {
    const cdp = await connectCDP(browser.wsUrl);
    const { sessionId } = await openPage(cdp.send, 'about:blank');
    const ev = async (expression) => (await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId))?.result?.value;
    const width = (px) => cdp.send('Emulation.setDeviceMetricsOverride', { width: px, height: 900, deviceScaleFactor: 1, mobile: false }, sessionId);
    const font = "parseFloat(document.querySelector('#documentation > h2').style.fontSize) || 0";
    await width(1280);
    await cdp.send('Page.navigate', { url: pathToFileURL(page).href }, sessionId);
    assert.ok(await waitForTrue(cdp.send, sessionId, "document.readyState === 'complete'", { attempts: 600, intervalMs: 50, tolerateErrors: true }), 'the page loaded');
    await ev("location.hash = '#documentation'");
    assert.ok(await waitForTrue(cdp.send, sessionId, `(${font}) > 0`, { attempts: 200, intervalMs: 50, tolerateErrors: true }), 'the title was fitted at a desktop\'s width');
    const wide = await ev(font);
    await width(375);
    await ev('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))');
    await ev(SIZED);
    const narrow = await ev(font);
    assert.ok(narrow < wide, `fitted to the phone when asked: ${narrow}px, where a desktop's is ${wide}px`);
    await new Promise((r) => setTimeout(r, 500));
    assert.equal(await ev(font), narrow, 'the size the page itself settles on once its own wait has ended');
    cdp.close();
  } finally { browser.kill(); }
});

// A large library's names: tokens and a component named in one long word, aliases that point at them, a text style drawn
// large enough to run past its cell, and a header whose shadow reaches past the page's edge. Each is cut where the page
// cuts it (an ellipsis, a name cut at its start), broken where it must break, or runs past the edge with its shadow:
// none is drawn over its neighbour, and no shadow is cut alone.
test('a large library\'s long names, large type and lifted bars draw clean on the pages that show them', { timeout: 900000 }, async () => {
  const dir = tempDir('cc-pages-long-');
  cpSync(join(ENGINE, 'test', 'fixtures', 'harbor-ds'), dir, { recursive: true });
  symlinkSync(join(ENGINE, 'test', '.vue-tools', 'node_modules'), join(dir, 'node_modules'), 'dir');
  const edit = (f, fn) => { const p = join(dir, f); const j = JSON.parse(readFileSync(p, 'utf8')); fn(j); writeFileSync(p, JSON.stringify(j)); };
  const LONG = 'buttonCloseSearchBarBackgroundHoverStateLabelPressedAndHeld';
  const toks = [`advanced/${LONG}/color`, `advanced/${LONG}Secondary/color`, 'advanced/actionSaveLabelSavedColourOnTheLongestToolbarEver/color'];
  const COMP = 'table/GroupbyParameterWithAnUnbrokenNameRunningLong';
  edit('figma/vars.snapshot.json', (v) => {
    for (const [m, hex] of [['light', '#0a6c74'], ['dark', '#3fb3bc']]) {
      for (const t of toks) v.color[m][t] = hex;
      Object.assign(v.color[m], { 'header/background/color': m === 'light' ? '#ffffff' : '#0e141a', 'header/shadow/color': '#00000040' });
      v.aliases[m] = { [toks[1]]: [toks[0]], [toks[2]]: [toks[0]] };
    }
    Object.assign(v.sizing, { 'header/shadow/X': '0px', 'header/shadow/Y': '2px', 'header/shadow/blur': '12px', 'header/shadow/spread': '0px',
      'typography/display/font-size': '64px', 'typography/display/font-weight': '700', 'typography/display/line-height': '72px' });
    v.typography['display/strong'] = { size: '64px', weight: '700', lh: '72px', vars: { size: 'typography/display/font-size', weight: 'typography/display/font-weight', lh: 'typography/display/line-height' } };
  });
  const vars = (hex, more = '') => `${more}${toks.map((t) => `  --hb-${t.replace(/\/color$/, '').replace(/\//g, '-')}: ${hex};`).join('\n')}`;
  const css = readFileSync(join(dir, 'styles', 'tokens.css'), 'utf8')
    .replace(':root {', `:root {\n${vars('#0a6c74', '  --hb-typography-display-font-size: 64px;\n  --hb-typography-display-font-weight: 700;\n  --hb-typography-display-line-height: 72px;\n')}`)
    .replace(':root.theme-dark {', `:root.theme-dark {\n${vars('#3fb3bc')}`);
  writeFileSync(join(dir, 'styles', 'tokens.css'), css);
  writeFileSync(join(dir, 'components', 'HbGroupby.vue'), '<script setup lang="ts">\n</script>\n<template><div class="hb-groupby">Group by</div></template>\n');
  edit('figma/structure.snapshot.json', (s) => { s.components[COMP] = { h: 24, defaultVariant: '', variants: {} }; });
  edit('figma/props.snapshot.json', (p) => { p[COMP] = { nodeId: '4:1', properties: {}, annotations: [] }; });
  edit('ds-config.json', (c) => { c.componentFiles[COMP] = 'components/HbGroupby.vue'; });
  // A release, so the Components list shows each component's version beside its long name, as a real library's does.
  const git = (...a) => spawnSync('git', a, { cwd: dir, encoding: 'utf8', env: { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' } });
  git('init', '-q'); git('add', '-A'); git('commit', '-qm', 'the library'); git('tag', 'v2.11.01');
  const built = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center', '--quick', '--force'], { cwd: dir, encoding: 'utf8', timeout: 600000 });
  const page = join(dir, '.design-system-engine-out', 'control-center', 'index.html');
  assert.ok(existsSync(page), `the control center was built\n${built.stdout}\n${built.stderr}`);
  const comp = `c-${COMP.replace(/\//g, '-')}`;
  const r = await checkPages(page, { pages: ['tokens', 'identity', 'typography', 'documentation', 'components', comp] });
  assert.ok(!r.why, r.why);
  assert.deepEqual(r.missed, []);
  assert.deepEqual(r.pages.map((p) => p.page).sort(), ['components', 'documentation', 'identity', 'tokens', 'typography', comp].sort(), 'each page with a long name was read');
  const faults = r.pages.flatMap((p) => p.findings.map((f) => `#${p.page}: ${faultLine(f)}`));
  assert.deepEqual(faults, [], (await pageFaultLines(r)).join('\n'));
});

test('a link of a component\'s own, drawn in a preview, is no page of the control center', async () => {
  const { runInNewContext } = await import('node:vm');
  const { MENU_PAGES } = await import('../lib/control-center-render.mjs');
  // One link in the menu, one in the page's own top line, one in a header component a preview draws.
  const link = (href, inside) => ({ getAttribute: () => href, closest: (q) => q.split(',').some((x) => inside.includes(x.trim())) });
  const all = [link('#status', ['nav', 'aside']), link('#c-tile', ['header']), link('#main', ['header', 'nav', '.cc-main .pg-preview'])];
  assert.deepEqual([...runInNewContext(MENU_PAGES, { document: { querySelectorAll: () => all } })], ['#status', '#c-tile']);
});

test('a code drawn otherwise is drawn once more before it is said: only what differs both times is a fault', async () => {
  const code = (label) => ({ label, code: `<Tile size="${label}" />` }), asked = [];
  const played = [{ page: 'c-Tile', name: 'Tile', syntax: 'jsx', needs: [], codes: [code('s'), code('m'), code('l')] }];
  const draw = (stays) => async (by, o = {}) => { asked.push([by.Tile.map((c) => c.label), !!o.fresh]); return { cases: { Tile: by.Tile.map((c) => ({ label: c.label, markup: c.label === stays || (c.label === 'm' && !o.fresh) ? 'off' : 'ok' })) } }; };
  const evalFor = () => async (expression) => ['s', 'm', 'l'].filter((l) => expression.includes(`["${l}","off"]`)).map((control) => ({ kind: 'code-not-as-drawn', control, was: 'a', now: 'b' }));
  const out = [{ page: 'c-Tile', findings: [] }];
  await drawnAgain(played, draw('l'), evalFor, out);
  assert.deepEqual(out[0].findings.map((f) => f.control), ['l']);
  assert.deepEqual(asked, [[['s', 'm', 'l'], false], [['m', 'l'], true]], 'only those that differed, drawn anew');
  asked.length = 0; await drawnAgain(played, async (by) => { asked.push(1); return { cases: { Tile: by.Tile.map((c) => ({ label: c.label, markup: 'ok' })) } }; }, evalFor, out);
  assert.equal(asked.length, 1, 'nothing differed: drawn once');
});

test("the page is read at the system's own breakpoints, and at a phone, a tablet and a desktop when it names none", { skip: findChrome({ playwright: true }) ? false : 'no Chrome', timeout: budget(120000) }, async () => {
  const dir = tempDir('cc-widths-'), page = (widths) => { const f = join(dir, `w${widths.length}.html`); writeFileSync(f, `<!doctype html><title>Acme</title><script id="cc-data" type="application/json">${JSON.stringify({ widths })}</script><nav class="cc-menu"><a href="#status">Status</a></nav><main><section id="status"><h1>Status</h1></section></main>`); return f; };
  const own = await checkPages(page([{ value: 'sm', label: 'sm', px: 320 }, { value: '1056px', label: '1056px', px: 1056 }]), { schemes: ['light'] }), none = await checkPages(page([]), { schemes: ['light'] });
  assert.deepEqual(own.widths, ['sm (320px)', '1056px'], own.why); assert.deepEqual(none.widths, ['Phone (375px)', 'Tablet (768px)', 'Desktop (1280px)'], none.why);
});
