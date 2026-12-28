// The Themes page's table is a tree (templates/control-center/js/36-b-themes-page.js), the theme menu's own: each theme
// under the one it extends at any depth, folded by the same arrow, and sorted without leaving its place. And every page's
// view switch (Grid or Table) starts the row under the title, at the left, before every filter (the owner's, 28 December
// 2026). Invented names only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync, cpSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { systemSlug } from '../lib/theme-editor.mjs';
import { fixtureProject, budget, tempDir } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));

test('the Themes table nests, folds and sorts as the theme menu does, and every view switch starts at the left', { timeout: budget(300000) }, async (t) => {
  const { findChrome, launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED } = await import('../lib/cdp.mjs');
  const chromePath = findChrome({ playwright: true });
  if (!chromePath || typeof WebSocket === 'undefined') { t.skip('no Chrome'); return; }
  const top = tempDir('tp-tree-'), dir = join(top, 'system');
  cpSync(fixtureProject(join(ENGINE, 'test', 'fixtures', 'tidepool-figma'), 'tp-tree-src-'), dir, { recursive: true });
  const ref = join(ENGINE, 'test', 'skill-evals', 'build-reference');
  for (const p of ['src/styles/tokens.css', 'src/components/chip.css', 'src/components/Chip.jsx', 'src/components/button.css', 'src/components/Button.jsx']) { mkdirSync(dirname(join(dir, p)), { recursive: true }); writeFileSync(join(dir, p), readFileSync(join(ref, p), 'utf8')); }
  // Two products, so their page has its switch and its filters.
  for (const [name, version] of [['acme-shop', '1.2.0'], ['acme-desk', '1.0.0']]) { mkdirSync(join(top, name, 'src'), { recursive: true }); writeFileSync(join(top, name, 'package.json'), JSON.stringify({ name, designSystem: version })); writeFileSync(join(top, name, 'src', 'a.css'), '.a { color: var(--button-background); }\n'); }
  const cfg = JSON.parse(readFileSync(join(dir, 'ds-config.json'), 'utf8')), themes = tempDir('themes-tree-'), sys = systemSlug(cfg);
  mkdirSync(join(themes, sys), { recursive: true });
  const theme = (id, name, from, fromKey) => writeFileSync(join(themes, sys, `${id}.theme.json`), JSON.stringify({ id, v: 6, name, from, ...(fromKey ? { fromKey } : {}), base: '', changed: '2026-11-01T00:00:00.000Z', css: `:is(html[data-ts-theme="${id}"][data-ts-theme], html[data-ts-theme="${id}"][data-ts-theme] [data-theme]) { --button-background: #0f766e; }` }));
  theme('tsharbour', 'Harbour', 'Standard'); theme('tsarbor', 'Arbor', 'Standard');
  theme('tsquay', 'Quay', 'Harbour', 'ts:tsharbour'); theme('tsdock', 'Dock', 'Harbour', 'ts:tsharbour'); theme('tsbuoy', 'Buoy', 'Quay', 'ts:tsquay');
  writeFileSync(join(dir, 'ds-config.json'), JSON.stringify({ ...cfg, controlCenter: { ...(cfg.controlCenter ?? {}), themes }, pluginDirs: { 'acme-shop': '../acme-shop', 'acme-desk': '../acme-desk' } }));
  const built = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center', '--no-a11y-bake'], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  assert.equal(built.status, 0, built.stdout + built.stderr);
  const page = join(dir, '.design-system-engine-out', 'control-center', 'index.html');
  const c = await launchChrome(chromePath);
  try {
    const { send, on, close } = await connectCDP(c.wsUrl);
    const errors = []; on('Runtime.exceptionThrown', (p) => errors.push(p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text));
    const visit = async (hash, width) => {
      const { sessionId } = await openPage(send, 'about:blank');
      await send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false }, sessionId);
      const lessMotion = (on) => send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: on ? 'reduce' : 'no-preference' }] }, sessionId);
      await lessMotion(false);   // the move is read here, and a computer can ask for less of it itself (GitHub's Windows does)
      await send('Page.navigate', { url: `file://${page}${hash}` }, sessionId);
      await waitForTrue(send, sessionId, FILE_PAGE_LOADED);
      const run = async (expression) => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId); assert.ok(!r.exceptionDetails, r.exceptionDetails?.exception?.description); return r.result.value; };
      const until = async (expr) => { const end = Date.now() + budget(30000); let v; while (Date.now() < end) { v = await run(expr); if (v) return v; await new Promise((r) => setTimeout(r, 100)); } assert.fail(`never ready: ${expr}`); };
      return { run, until, lessMotion };
    };

    await t.test('the tree', async () => {
      const { run, until, lessMotion } = await visit('#themes?view=table', 1440);
      await until(`document.querySelectorAll('#themes [data-th-row]').length === 6 && !document.querySelector('#themes .cc-th-tablecard').hidden`);
      // Each row in view, stepped in by its depth, with its arrow's state (none: nothing extends it).
      const rows = () => run(`[...document.querySelectorAll('#themes [data-th-row]')].filter((x) => x.getClientRects().length).map((x) => { const b = x.querySelector('[data-tog]'), n = x.querySelector('.cc-th-in'); return '>'.repeat(+n.style.getPropertyValue('--tm-d')) + x.querySelector('strong').textContent.trim() + (b ? (b.getAttribute('aria-expanded') === 'true' ? ' open' : ' shut') : ''); })`);
      const still = `![...document.querySelectorAll('#themes [data-th-row]')].some((x) => x.style.opacity)`;
      const tog = async (name) => { const said = await run(`(() => { const b = [...document.querySelectorAll('#themes [data-th-row]')].find((x) => x.querySelector('strong').textContent.trim() === '${name}').querySelector('[data-tog]'); b.click(); return b.getAttribute('aria-expanded'); })()`); await until(still); return said; };   // once its branch has moved
      const sort = () => run(`document.querySelector('#themes .cc-th-table th .cc-mx-sort').click()`);
      const names = async () => (await rows()).map((x) => x.replace(/^>+| (open|shut)$/g, ''));
      assert.deepEqual((await rows()).slice().sort(), ['>>>Buoy', '>>Dock', '>>Quay open', '>Arbor', '>Harbour open', 'Standard open'].sort(), 'each under the one it extends, two levels and more');
      await sort(); if ((await names())[1] !== 'Arbor') await sort();
      assert.deepEqual(await rows(), ['Standard open', '>Arbor', '>Harbour open', '>>Dock', '>>Quay open', '>>>Buoy'], 'by name: a theme stays under its own, its siblings in order');
      await sort();
      assert.deepEqual(await names(), ['Standard', 'Harbour', 'Quay', 'Buoy', 'Dock', 'Arbor'], 'and the other way');
      const at = await run('location.hash');
      assert.equal(await tog('Harbour'), 'false');
      assert.deepEqual(await rows(), ['Standard open', '>Harbour shut', '>Arbor'], 'folded: everything under it is put away');
      assert.equal(await run('location.hash'), at, 'the arrow only folds, it never opens the theme');
      await sort();
      assert.deepEqual(await names(), ['Standard', 'Arbor', 'Harbour'], 'sorted, it stays folded');
      assert.equal(await tog('Harbour'), 'true');
      assert.equal((await rows()).length, 6);
      // It opens and closes as the theme menu's branches do, the same move both ways, what is under it moving with it.
      const half = (shut) => run(`(async () => {
        const row = (n) => [...document.querySelectorAll('#themes [data-th-row]')].find((x) => x.querySelector('strong').textContent.trim() === n), b = row('Harbour').querySelector('[data-tog]');
        b.click(); const a = b.closest('table').getAnimations()[0]; if (!a) return 'nothing moves'; const tm = a.effect.getTiming(); a.pause(); a.currentTime = tm.duration / 6; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const k = row('Quay'), last = [...document.querySelectorAll('#themes [data-th-row]')].filter((x) => x.offsetHeight).pop(), now = +k.style.opacity, out = { says: b.getAttribute('aria-expanded'), part: now > 0 && now < 1, cut: /inset/.test(k.style.clipPath + row('Dock').style.clipPath + row('Buoy').style.clipPath), ms: tm.duration, ease: tm.easing, back: last.style.opacity !== '' || /translateY\\(-/.test(last.style.transform) };
        a.play(); return out; })()`);
      const shutting = await half(); await until(still); const opening = await half(); await until(still);
      assert.deepEqual([shutting.says, shutting.part, shutting.cut, shutting.back], ['false', true, true, true], 'closing: ' + JSON.stringify(shutting));
      assert.deepEqual([opening.says, opening.part, opening.cut, opening.back], ['true', true, true, true], 'opening: ' + JSON.stringify(opening));
      // Every frame of it, at its own speed: what stays never moves, changes width or goes, the header least of all, and
      // what comes, goes or is moved along does so one way only (the owner saw it flicker, 28 December 2026).
      const frames = (presses) => run(`(async () => {
        const q = (s) => [...document.querySelectorAll('#themes ' + s)], row = (n) => q('[data-th-row]').find((x) => x.querySelector('strong').textContent.trim() === n), b = row('Harbour').querySelector('[data-tog]'), t = b.closest('table');
        const at = (x) => { const r = x.getBoundingClientRect(); return [r.left, r.top, r.width].map((v) => Math.round(v * 10) / 10).join(); };
        const stay = [...t.tHead.rows[0].cells, ...['Standard', 'Harbour'].flatMap((n) => [row(n), ...row(n).cells]), document.querySelector('#themes .cc-view-switch, #themes .cc-view-icons')].filter(Boolean), after = q('[data-th-row]').filter((x) => x.offsetHeight && x.rowIndex > row('Buoy').rowIndex && x.rowIndex > row('Dock').rowIndex);
        const was = stay.map(at), out = { moved: [], kids: [], under: [], size: [], n: 0 };
        const read = () => { out.n++; stay.forEach((x, i) => { if (at(x) !== was[i]) out.moved.push((x.textContent || x.className).trim().slice(0, 24) + ' ' + was[i] + ' to ' + at(x)); });
          out.kids.push(row('Quay').offsetHeight ? +getComputedStyle(row('Quay')).opacity : 0); if (after[0]) out.under.push(after[0].getBoundingClientRect().top); out.size.push(t.parentElement.getBoundingClientRect().height); };
        for (let i = 0; i < ${presses}; i++) { b.click(); if (i < ${presses} - 1) for (let k = 0; k < 3; k++) { await new Promise(requestAnimationFrame); read(); } }
        do { await new Promise(requestAnimationFrame); read(); } while (t.getAnimations().length || out.n < 3); read();
        return { ...out, moved: [...new Set(out.moved)], says: b.getAttribute('aria-expanded'), shown: row('Quay').offsetHeight > 0, left: q('[data-th-row]').concat(t, t.parentElement).filter((x) => /opacity|clip|transform|overflow|margin/.test(x.style.cssText)).length }; })()`);
      const oneWay = (l, up) => l.every((v, i) => !i || (up ? v >= l[i - 1] - 0.5 : v <= l[i - 1] + 0.5)), steady = (l, up) => l.every((v, i) => !i || (up ? v >= l[i - 1] : v <= l[i - 1]));
      for (const up of [false, true]) {
        const f = await frames(1);
        assert.deepEqual(f.moved, [], `${up ? 'opening' : 'closing'}: what stays never moves`); assert.ok(steady(f.kids, up), 'its rows fade one way: ' + f.kids.join(' '));
        assert.ok(oneWay(f.size, up) && oneWay(f.under, up), 'the table and what is under it go one way: ' + f.size.join(' ') + ' / ' + f.under.join(' ')); assert.deepEqual([f.says, f.shown, f.left], [String(up), up, 0]);
      }
      for (const [n, up] of [[5, false], [5, true], [4, true]]) { const f = await frames(n); assert.deepEqual([f.moved, f.says, f.shown, f.left], [[], String(up), up, 0], `${n} quick presses end where the last one says`); }
      // Asked for less motion, it is there or it is not.
      await lessMotion(true); for (const up of [false, true]) { const f = await frames(1); assert.deepEqual([f.moved, [...new Set(f.kids)], f.says], [[], [up ? 1 : 0], String(up)], 'no move with reduced motion'); } await lessMotion(false);
      // A row's own line starts at its colour while its branch goes on past it, so nothing crosses the lines that join them.
      // The last of a group closes it, starting where the group's branch is, and the last of all has the whole width (the
      // owner's, 28 December 2026).
      const lineUnder = async () => { const under = await run(`[...document.querySelectorAll('#themes [data-th-row]')].filter((r) => r.offsetHeight).map((r) => { const c = r.cells[0], x0 = c.getBoundingClientRect().left, a = getComputedStyle(r.querySelector('.cc-th-in'), '::after'), foot = r.getBoundingClientRect().bottom, x = (l) => Math.round(l.getBoundingClientRect().left - x0);
        const lines = [...r.querySelectorAll('.cc-th-line')], on = lines.filter((l) => l.getBoundingClientRect().bottom > foot - 2).map(x), elbow = lines.filter((l) => l.classList.contains('is-elbow')).map(x)[0], cut = getComputedStyle(c).borderBottomColor === 'rgba(0, 0, 0, 0)';
        return { name: r.querySelector('strong').textContent.trim(), on, elbow, colour: Math.round(r.querySelector('.cc-token-swatch').getBoundingClientRect().left - x0), from: cut && a.borderBottomStyle === 'solid' ? Math.round(parseFloat(a.left)) : 0, starts: !!r.querySelector('.is-start') }; })`);
      for (const x of under) assert.equal(x.from, !x.on.length ? 0 : x.starts || x.on.includes(x.elbow) ? x.colour : Math.max(...x.on) + 20, `the line under ${x.name}: ${JSON.stringify(x)}`);
      assert.ok(under[0].from > 0 && under.at(-1).from === 0, 'cut under the first, whole under the last');
        return under.filter((x) => x.on.length && !x.starts && !x.on.includes(x.elbow)).map((x) => x.name); };
      assert.deepEqual(await lineUnder(), [], 'by name, one group closes: the last');
      await sort(); assert.deepEqual(await lineUnder(), ['Buoy', 'Dock'], 'the other way, each group closed inside another'); await sort();
      // A theme's name stands level with the rest of its row.
      const level = await run(`[...document.querySelectorAll('#themes [data-th-row]')].map((r) => { const mid = (x) => { const w = document.createTreeWalker(x, 4); let n; while ((n = w.nextNode()) && !n.data.trim()); const g = document.createRange(); g.selectNodeContents(n); const b = g.getBoundingClientRect(); return b.top + b.height / 2; }; return Math.abs(mid(r.querySelector('strong')) - mid(r.cells[2])); })`);
      assert.ok(Math.max(...level) <= 0.5, 'names level with their row: ' + level.map((x) => x.toFixed(2)).join(' '));
      await run(`location.hash = '#components'`); await until(`!!document.getElementById('cc-theme-trigger')?.offsetParent`);   // the theme menu is on the pages that draw the system
      const menu = await run(`(async () => { document.getElementById('cc-theme-trigger').click(); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); const node = [...document.querySelectorAll('.cc-tm-node')].find((x) => x.querySelector('.cc-dd-name').textContent === 'Harbour'), turn = () => { node.querySelector('[data-tog]').click(); return [...node.querySelector('.cc-tm-kids').getAnimations(), ...node.querySelector('.cc-tm-in').getAnimations()].map((a) => a.transitionProperty + ' ' + a.effect.getTiming().duration + ' ' + a.effect.getTiming().easing); }; const shut = turn(); node.getAnimations({ subtree: true }).forEach((a) => a.finish()); const open = turn(); document.getElementById('cc-theme-trigger').click(); return { shut, open }; })()`);
      for (const way of ['shut', 'open']) for (const what of ['grid-template-rows', 'opacity']) assert.ok(menu[way].includes(`${what} ${opening.ms} ${opening.ease}`), `the menu's branch, ${way}: ${JSON.stringify(menu[way])} as the table's ${opening.ms} ${opening.ease}`);
      await run(`location.hash = '#themes?view=table'`); await until(`document.querySelectorAll('#themes [data-th-row]').length === 6 && !!document.querySelector('#themes [data-th-row]').offsetParent`);
      // At least 40 px each way takes the press, and the names of one depth line up, with an arrow or with none.
      assert.ok(await run(`(() => { const m = document.querySelector('#themes [data-tog] .cc-tm-tog').getBoundingClientRect(), x = m.left + m.width / 2, y = m.top + m.height / 2; return [[-19, 0], [19, 0], [0, -19], [0, 19]].every(([a, b]) => document.elementFromPoint(x + a, y + b)?.closest('[data-tog]')); })()`), 'an arrow of 40 by 40 px');
      const left = await run(`Object.fromEntries([...document.querySelectorAll('#themes [data-th-row]')].map((x) => [x.querySelector('strong').textContent.trim(), Math.round(x.querySelector('strong').getBoundingClientRect().left)]))`);
      assert.equal(left.Arbor, left.Harbour); assert.equal(left.Dock, left.Quay); assert.ok(left.Standard < left.Harbour && left.Harbour < left.Quay && left.Quay < left.Buoy);
      assert.doesNotMatch(await run(`document.querySelector('#themes .cc-th-table').textContent`), /from (Standard|Harbour|Quay)/, 'what is over it is not said again');
      // Something filtered out: what a match extends is shown over it, whatever was folded.
      await tog('Harbour');
      await run(`document.querySelectorAll('#themes [data-th-row]').forEach((x) => { x.hidden = x.querySelector('strong').textContent.trim() !== 'Buoy'; })`);
      await until(`document.querySelectorAll('#themes [data-th-row].is-way').length === 3`);
      assert.deepEqual(await names(), ['Standard', 'Harbour', 'Quay', 'Buoy']);
      await run(`document.querySelectorAll('#themes [data-th-row]').forEach((x) => { x.hidden = false; })`);
      await until(`!document.querySelector('#themes [data-th-row].is-way')`);
      assert.deepEqual(await names(), ['Standard', 'Arbor', 'Harbour'], 'and folded again as it was');
      // The rest of the row still opens its theme.
      await run(`[...document.querySelectorAll('#themes [data-th-row]')].find((x) => x.querySelector('strong').textContent.trim() === 'Arbor').cells[2].click()`);
      assert.equal(await until(`location.hash.startsWith('#identity') && document.documentElement.getAttribute('data-ts-theme')`), 'tsarbor');
    });

    // Found by the page itself, so a page made later is held to it too. A component's Playground has its own, in its panel.
    const switches = `(() => { const out = []; for (const s of document.querySelectorAll('.cc-view-switch, .cc-view-icons')) {
      const r = s.getBoundingClientRect(), sec = s.closest('section'); if (!r.width || r.left < -1000 || !sec || s.closest('.pg-panel-seg, [role="tabpanel"], .cc-panel')) continue;
      const h = sec.querySelector(':scope > h2, .cc-top-title') , pad = sec.getBoundingClientRect().left + parseFloat(getComputedStyle(sec).paddingLeft);
      const before = [...sec.querySelectorAll('.cc-chip, .cc-chip-dd, .cc-search, .cc-mx-clear, input, select')].filter((x) => { const b = x.getBoundingClientRect(); return b.width && !x.closest('table') && b.top < r.bottom && ((s.compareDocumentPosition(x) & Node.DOCUMENT_POSITION_PRECEDING) || (b.bottom > r.top && b.left < r.left)); }).map((x) => x.className || x.tagName);
      out.push({ page: sec.id, off: Math.round(r.left - (h && h.getClientRects().length ? h.getBoundingClientRect().left : pad)), before }); } return out; })()`;
    for (const width of [1440, 1024, 390]) {
      await t.test(`every view switch at ${width}px`, async () => {
        const { run, until } = await visit('#components', width);
        const ids = await run(`[...new Set([...document.querySelectorAll('nav a[href^="#"]')].map((a) => a.getAttribute('href').slice(1).split('?')[0]))].filter((x) => x && !/^c-/.test(x))`), seen = new Set(), wrong = [];
        for (const id of ids) {
          await run(`new Promise((done) => { if (location.hash === '#${id}') return done(); addEventListener('hashchange', () => setTimeout(done), { once: true }); location.hash = '#${id}'; })`);   // the page is shown once its own listeners have run
          for (let v = 0; v < 2; v++) {   // as it opens, and in its other view
            for (const x of await run(switches)) { seen.add(x.page); if (Math.abs(x.off) > 1 || x.before.length) wrong.push(`${x.page}: ${x.off}px from the left, after ${x.before.join(', ') || 'nothing'}`); }
            await run(`[...document.querySelectorAll('.cc-view-switch [aria-pressed="false"], .cc-view-icons [aria-pressed="false"]')].find((b) => b.getClientRects().length && b.getBoundingClientRect().left > -1000 && !b.closest('.pg-panel-seg'))?.click()`);
          }
        }
        assert.deepEqual([...new Set(wrong)], [], 'a view switch comes first, at the left');
        for (const id of ['components', 'tokens', 'products', 'themes']) assert.ok(seen.has(id), `${id} has its switch, and it was looked at: ${[...seen]}`);
      });
    }
    assert.deepEqual(errors, [], 'the page threw nothing');
    close();
  } finally { c.kill(); }
});
