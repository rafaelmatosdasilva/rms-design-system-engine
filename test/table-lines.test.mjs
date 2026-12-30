// Every table of the control center reads the same way on a phone and on a computer: its rows' arrows end on one line,
// whichever way they are drawn; a heading over numbers ends where they end; a long name has the free room first and no
// gap when it wraps; a head that sticks has one line under it as the page scrolls; and Documentation has one row for each
// component, with everything it asks for in it. The page is read as it is on screen, never its rules.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { fixtureProject, budget, inPage } from './helpers.mjs';
import { findChrome, launchChrome, connectCDP, openPage, waitForTrue } from '../lib/cdp.mjs';
import { serveStatic } from '../lib/storybook-stories.mjs';
import { MENU_PAGES } from '../lib/control-center-render.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const CHROME = findChrome({ playwright: true });
const FITS = '--action-surface-elevation-high', WRAPS = '--action-surface-elevation-highest-hover-background-color';

// What the fixture has none of: two long token names, and components whose pages ask for several things.
function more(D) {
  D.usageNow.tokens = (D.usageNow.tokens || []).concat(FITS, WRAPS);
  for (const v of [FITS, WRAPS]) D.allVars.push({ figma: v.slice(2).replaceAll('-', '/'), var: v, type: 'colour', collection: null, modes: ['Light', 'Dark'], values: ['#ffffff', '#10151f'] });
  const page = (component, name, action, rest) => ({ name, kind: 'component', layer: 'components', file: `guides/${name.toLowerCase().replace(/ /g, '-')}.md`, source: 'the intent layer', component, verdict: 'used', gets: [], notUsed: [], wrong: [], drafts: [], todo: [], proposals: [], updatedAt: '2026-12-01T10:00:00Z', action, ...rest });
  const drafts = [{ where: 'Purpose', text: 'It starts an action.' }], rule = { kind: 'guard', subject: 'button', proposal: 'Never two in a row?', evidence: ['One page says so.'], effect: 'rule', options: [{ answer: 'yes', label: 'Yes' }, { answer: 'no', label: 'No' }] };
  D.intentLayer.noPage = (D.intentLayer.noPage || []).filter((n) => !['button', 'chip', 'field'].includes(n));
  D.intentLayer.pages.push(
    page('button', 'Button', 'review', { drafts, proposals: [rule], todo: ['Review this draft.'], updatedAt: '2026-12-02T10:00:00Z' }),
    page('button', 'Button in forms', 'keep', { layer: 'patterns' }),
    page('chip', 'Chip', 'keep', { _left: [] }), page('chip', 'Chip rows', 'review', { drafts, todo: ['Review this draft.'], updatedAt: '2026-12-03T10:00:00Z' }), page('field', 'Field', 'keep', { _left: [] }));
}

// The tables on screen: their row arrow's right edge, their numbers' and their heading's, and their long names.
const READ = `(() => {
  const up = (e) => !!e && e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && e.getClientRects().length > 0, W = document.documentElement.clientWidth, out = { arrows: [], numbers: [], names: [], wide: document.documentElement.scrollWidth - W };
  // Where the words that can be seen end: a sort mark kept out of sight is no word.
  const ends = (e) => { let m = -1; for (const w = document.createTreeWalker(e, 4); w.nextNode();) { const n = w.currentNode; if (!n.data.trim() || !up(n.parentElement)) continue; const r = document.createRange(); r.selectNodeContents(n); for (const b of r.getClientRects()) m = Math.max(m, b.right); } return m; };
  for (const t of document.querySelectorAll('#cc-main > section:not([hidden]) table')) {
    if (!up(t) || !t.tHead || t.closest('.pg-preview')) continue;
    const name = (t.getAttribute('class') || 'table').split(' ').filter((c) => !/^cc-fit|^pg-par/.test(c)).join('.'), rows = [...t.tBodies].flatMap((b) => [...b.rows]).filter((r) => up(r) && r.cells.length > 1);
    out.wide = Math.max(out.wide, Math.round(t.getBoundingClientRect().right) - W);
    for (const r of rows.slice(0, 12)) {
      const last = [...r.cells].filter(up).pop(), drawn = getComputedStyle(last, '::after'), go = last.querySelector('.cc-cell-acts > .cc-btn--icon:last-child svg');
      if (go) out.arrows.push([name, 'column', Math.round(W - go.getBoundingClientRect().right), getComputedStyle(go).color]);
      else if (drawn.content !== 'none' && drawn.maskImage !== 'none') out.arrows.push([name, 'drawn', Math.round(W - last.getBoundingClientRect().right + parseFloat(drawn.right)), drawn.backgroundColor]);
    }
    [...t.tHead.rows[t.tHead.rows.length - 1].cells].forEach((h, i) => {
      const cells = rows.filter((r) => r.cells.length > i).map((r) => r.cells[i]); if (!up(h) || !cells.length || !h.textContent.trim() || getComputedStyle(cells[0]).textAlign !== 'right') return;
      const at = cells.map(ends).filter((x) => x > 0); if (at.length) out.numbers.push([name + ': ' + h.textContent.trim(), ends(h), Math.min(...at), Math.max(...at)]);
    });
    for (const w of t.querySelectorAll('tbody .cc-btn--s > .cc-link-words')) { if (!up(w)) continue;
      const r = document.createRange(); r.selectNodeContents(w); const lines = [...r.getClientRects()];
      out.names.push([w.textContent, new Set(lines.map((l) => Math.round(l.top))).size, w.getBoundingClientRect().right - Math.max(...lines.map((l) => l.right)), w.scrollWidth - w.clientWidth]); }
  }
  return out; })()`;

// The page moved 2px at a time under a head that sticks: every line seen in the 12px under the head's own.
const UNDER_HEAD = `(async () => { const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const t = [...document.querySelectorAll('#cc-main > section:not([hidden]) table')].find((x) => x.getClientRects().length && x.tHead && getComputedStyle(x.tHead.rows[0].cells[0]).position === 'sticky' && x.tBodies[0].rows.length > 3); if (!t) return null;
  document.getElementById('cc-main').style.paddingBottom = '100vh'; const th = t.tHead.rows[0].cells[0], stuck = parseFloat(getComputedStyle(th).top), from = Math.round(th.getBoundingClientRect().top + scrollY - stuck) + 4, out = { stuck: 0, passed: 0, two: [] };
  for (let y = 0; y < 120; y += 2) { scrollTo(0, from + y); await frame(); const foot = th.getBoundingClientRect().bottom; if (Math.abs(th.getBoundingClientRect().top - stuck) < 2) out.stuck++;
    for (const r of [...t.tBodies[0].rows].slice(0, 8)) for (const c of r.cells) { if (!c.getClientRects().length) continue; const by = c.getBoundingClientRect().bottom - foot; if (by < 2 || by > 11) continue; out.passed++; const s = getComputedStyle(c); if (parseFloat(s.borderBottomWidth) && !/, 0\\)$|\\/ 0\\)$|^transparent$/.test(s.borderBottomColor)) out.two.push(y + ': ' + by.toFixed(1)); } }
  document.getElementById('cc-main').style.paddingBottom = ''; scrollTo(0, 0); return out; })()`;

test('every table lines up, at every width, and Documentation has one row for each component', { skip: CHROME && typeof WebSocket !== 'undefined' ? false : 'no Chrome available', timeout: budget(400000) }, async () => {
  const dir = fixtureProject(join(ENGINE, 'test', 'fixtures', 'demo-ds'), 'table-lines-'), shop = join(dir, 'apps', 'shop'), cfg = JSON.parse(readFileSync(join(dir, 'ds-config.json'), 'utf8'));
  mkdirSync(shop, { recursive: true }); writeFileSync(join(shop, 'package.json'), '{"name":"x"}');
  writeFileSync(join(shop, 'ui.html'), `<!doctype html><html lang="en"><body>${'<button class="tp-button" type="button">Save</button>'.repeat(12)}</body></html>\n`);
  mkdirSync(join(dir, 'guides', 'start'), { recursive: true }); writeFileSync(join(dir, 'guides', 'start', 'overview.md'), '# Overview\n\nWhere to start.\n');
  writeFileSync(join(dir, 'ds-config.json'), JSON.stringify({ ...cfg, intentLayer: 'guides', paths: { ...cfg.paths, plugins: ['shop'] }, pluginDirs: { shop: 'apps/shop' } }));
  const r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center', '--no-a11y-bake'], { cwd: dir, encoding: 'utf8', timeout: budget(300000), env: { ...process.env, NO_COLOR: '1' } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const served = await serveStatic(join(dir, '.design-system-engine-out', 'control-center'));
  const browser = await launchChrome(CHROME, { tmpPrefix: 'table-lines-' }), { send, close } = await connectCDP(browser.wsUrl);
  try {
    const { sessionId } = await openPage(send, 'about:blank');
    const run = async (expression) => { const x = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId); assert.ok(!x.exceptionDetails, x.exceptionDetails?.exception?.description); return x.result.value; };
    const until = async (expression, said) => assert.equal(await waitForTrue(send, sessionId, expression, { attempts: 300, intervalMs: 50, tolerateErrors: true }), true, said);
    const size = (width) => send('Emulation.setDeviceMetricsOverride', { width, height: 780, deviceScaleFactor: 1, mobile: false }, sessionId);
    const STILL = '(async () => { let was = "", same = 0; for (let n = 0; n < 60 && same < 4; n++) { await new Promise((r) => requestAnimationFrame(r)); const now = [...document.querySelectorAll("#cc-main > section:not([hidden]) table")].map((t) => t.offsetWidth + "," + t.offsetHeight + t.className).join("|"); same = now === was ? same + 1 : 0; was = now; } })()';
    const on = async (hash) => { await run(`location.hash = ${inPage(hash)}`); await until("(() => { const s = document.querySelector('#cc-main > section:not([hidden])'); return !!s && s.id === (location.hash || '#').slice(1).split(/[/?]/)[0] && !!s.querySelector('h2'); })()", hash); await run(STILL); };
    await send('Page.enable', {}, sessionId);
    await send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { let data; Object.defineProperty(self, 'CC_DATA', { configurable: true, get: () => data, set: (D) => { const FITS = ${inPage(FITS)}, WRAPS = ${inPage(WRAPS)}; if (D && D.intentLayer) (${more})(D); data = D; } }); })()` }, sessionId);
    await size(390);
    await send('Page.navigate', { url: served.url + '/index.html' }, sessionId);
    await until("document.readyState === 'complete' && !!document.querySelector('#cc-main > section:not([hidden]) h2')", 'the page opens');
    const pages = (await run(MENU_PAGES)).filter((h) => !h.startsWith('#c-'));

    const ways = new Set();
    for (const width of [320, 360, 390, 412, 1440]) {
      await size(width); const arrows = [];
      for (const hash of pages) {
        await on(hash); const at = `${hash} at ${width}px`, is = await run(READ);
        assert.ok(is.wide <= 0, `${at}: nothing is past the screen's edge (${is.wide}px)`);
        arrows.push(...is.arrows.map((a) => { ways.add(a[1]); return { at: `${at} ${a[0]} ${a[1]}`, end: a[2], colour: a[3] }; }));
        for (const [says, head, least, most] of is.numbers) assert.ok(Math.max(head, most) - Math.min(head, least) <= 1.5, `${at}, ${says}: the heading ends at ${head}px, its numbers from ${least} to ${most}`);
        for (const [name, lines, gap, cut] of is.names) {
          if (lines > 1) assert.ok(gap <= 2, `${at}: ${name} wraps and leaves ${gap}px before its arrow`);
          if (width < 720) assert.ok(cut <= 1, `${at}: ${name} is cut`);
        }
        if (hash === '#usage') {
          assert.ok(is.numbers.length, 'Usage has its column of numbers');
          const lines = Object.fromEntries(is.names.map((n) => [n[0], n[1]]));
          assert.ok(lines[FITS] && lines[WRAPS], `Usage lists the long names: ${Object.keys(lines)}`);
          if (width >= 360) assert.equal(lines[FITS], 1, `${at}: a name the screen has room for stays on one line`);
          if (width <= 390) assert.ok(lines[WRAPS] > 1, `${at}: a name longer than the screen wraps`);
        }
      }
      assert.ok(new Set(arrows.map((a) => a.at)).size > 4, 'several tables have arrows');
      for (const a of arrows) assert.deepEqual([a.end, a.colour], [arrows[0].end, arrows[0].colour], `${a.at}: the arrow ends where ${arrows[0].at} has it`);
    }
    assert.deepEqual([...ways].sort(), ['column', 'drawn'], 'both ways an arrow is drawn were compared');

    for (const width of [390, 1440]) { await size(width); for (const hash of ['#usage', '#rules', '#documentation']) {
      await on(hash); const is = await run(UNDER_HEAD);
      assert.ok(is && is.stuck > 50 && is.passed > 0, `${hash} at ${width}px: rows pass under a head that sticks: ${JSON.stringify(is)}`);
      assert.deepEqual(is.two, [], `${hash} at ${width}px: one line under the head`);
    } }

    // Documentation: a row for each component, nothing it asks for left out.
    await size(1440); await on('#documentation');
    const ROWS = `[...document.querySelectorAll('#documentation .cc-il tbody tr')].filter((r) => r.getClientRects().length).map((r) => ({ name: (r.cells[0].querySelector('.cc-link-words') || r.cells[0]).textContent.trim(), under: [...r.querySelectorAll('.cc-il-under')].map((e) => e.textContent.trim()), says: [...r.querySelectorAll('.cc-il-status > .pg-par-status, .cc-il-why')].map((e) => e.textContent.trim()), area: r.cells[1].textContent.trim(), when: r.querySelector('.cc-il-when').dataset.at }))`;
    const rows = await run(ROWS), named = rows.map((x) => x.name), of = (n) => rows.find((x) => x.name === n);
    assert.deepEqual(named, [...new Set(named)], 'one row for each');
    assert.deepEqual(of('button').says, ['Missing', 'In the intent layer', 'Review', 'New text', 'Rule checks', 'Other changes'], 'the most urgent status first, what it asks for under each');
    assert.deepEqual(of('chip').says, ['Review', 'New text', 'Other changes'], 'Done is not said while something is open');
    assert.deepEqual(of('field').says, ['Done']);
    assert.deepEqual([of('button').area, of('button').when, of('chip').when], ['Components · Patterns', '2026-12-02T10:00:00Z', '2026-12-03T10:00:00Z'], 'every area, and the latest of its pages');
    // The page's name under the component's only when it says more: Button under button is the same word again.
    assert.deepEqual([of('button').under, of('chip').under, of('field').under], [['Button in forms'], ['Chip rows'], []]);

    // Every filter's count is the rows it leaves, and a component with two statuses is found by either.
    const shown = `[...document.querySelectorAll('#documentation .cc-il tbody tr')].filter((r) => r.getClientRects().length).map((r) => r.cells[0].querySelector('.cc-link-words')?.textContent)`;
    for (const [chip, has] of [['write', ['button']], ['review', ['button', 'chip']], ['keep', ['field']]]) {
      const count = await run(`(() => { const b = document.querySelector('#documentation .cc-todo-head [data-chip="${chip}"]'); b.click(); return Number(b.querySelector('.cc-count').textContent.replace(/\\D/g, '')); })()`);
      const left = await run(shown);
      assert.equal(left.length, count, `${chip}: its count is the rows it leaves`); for (const n of has) assert.ok(left.includes(n), `${chip} finds ${n} in ${left}`);
      await run(`document.querySelector('#documentation .cc-todo-head [data-chip="${chip}"]').click()`);
    }
    for (const list of ['source', 'area']) for (const [value, count] of await run(`[...document.querySelectorAll('#documentation [data-f^="${list}:"]')].map((o) => [o.dataset.f, Number(o.querySelector('.cc-count').textContent.replace(/\\D/g, ''))])`)) {
      await run(`document.querySelector('#documentation [data-f="${value}"]').click()`); assert.equal((await run(shown)).length, count, `${value}: its count is the rows it leaves`);
      await run(`document.querySelector('#documentation [data-f="${list}:"]').click()`);
    }
    // Last updated sorts by the day itself.
    const sorted = `[...document.querySelectorAll('#documentation .cc-il-when')].filter((c) => c.getClientRects().length).map((c) => c.dataset.at)`;
    await run("document.querySelector('#documentation .cc-il th:nth-child(6) .cc-mx-sort').click()"); const once = await run(sorted), up = [...once].sort();
    assert.ok([JSON.stringify(up), JSON.stringify(up.reverse())].includes(JSON.stringify(once)), `by date: ${once}`);

    // The row's panel: a tab for each thing it asks for, one on screen at a time, each with an address of its own.
    await run("[...document.querySelectorAll('#documentation .cc-il tbody tr')].find((r) => r.cells[0].querySelector('.cc-link-words')?.textContent === 'button').click()");
    const PANEL = `(() => { const p = document.querySelector('.cc-comp-panel.is-open'); return !p ? null : { tabs: [...p.querySelectorAll('.cc-il-tabs [role="tab"]')].map((b) => b.firstChild.textContent), on: [...p.querySelectorAll('.cc-il-tabs [aria-selected="true"]')].map((b) => b.firstChild.textContent), hash: location.hash, body: p.querySelector('.cc-row-detail').textContent }; })()`;
    await until(`!!(${PANEL})`, 'the panel opens'); const first = await run(PANEL);
    assert.deepEqual([first.tabs, first.on], [['In the intent layer', 'New text', 'Rule checks', 'Other changes'], ['In the intent layer']]);
    assert.ok(!first.body.includes('It starts an action.'), 'the draft is in its own tab');
    await run("document.querySelector('.cc-comp-panel.is-open .cc-il-tabs [role=\"tab\"]:nth-child(2)').click()"); const second = await run(PANEL);
    assert.deepEqual([second.on, second.body.includes('It starts an action.')], [['New text'], true]); assert.notEqual(second.hash, first.hash, 'with its own address');
    await send('Page.navigate', { url: 'about:blank' }, sessionId); await send('Page.navigate', { url: served.url + '/index.html' + second.hash }, sessionId);
    await until(`(${PANEL})?.on[0] === 'New text'`, 'the address opens that tab');
  } finally { close(); browser.kill(); await served.close(); }
});
