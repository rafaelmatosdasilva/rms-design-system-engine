// The Accessibility page: every criterion of every component in one table, as Rules and Documentation gather theirs.
// Each row is the row the component's own Accessibility area shows, under the same task number, opening the same panel,
// filtered by status, component, level, principle, where it is fixed and what the criterion depends on. It is drawn at once with
// every result already known, a component still being tried saying so on its rows, each drawn again in place when its
// try ends, never a row moved under the reader. A component's Accessibility area is this table, limited to it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { budget, tempDir } from './helpers.mjs';
import { templateText } from '../lib/control-center-template.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const HARBOR = join(ENGINE, 'test', 'fixtures', 'harbor-ds');
const tpl = templateText();

test('the page is made of the rows a component\'s own area shows, and the try fills it as it fills the Status page', () => {
  assert.match(tpl, /a11yIssueRows\(c, t \? t\.items : c\.a11y \? a11yStaticItems\(c\) : \[\], t \? t\.live : null\)\.forEach\(function \(r\) \{\n\s+if \(!\(A11Y_ST\[r\.st\] && !r\.extra && r\.k && \(r\.k\.level === 'A' \|\| r\.k\.level === 'AA'\)\)\) return;/, 'the same rows, one way to work them out, those AA asks for');
  assert.match(tpl, /pending: \['…', 'Being tried in this browser…', 'none'\]/, 'a row still being tried says so, with a neutral dot');
  assert.match(tpl, /a11yTable\(box, c\.name\);/, 'a component\'s area is the page\'s own table, limited to it');
  assert.match(tpl, /ROW_DETAIL\.push\(\{ r: r, area: 'Accessibility' \}\)/, 'each opens the same panel as on the component');
  assert.match(tpl, /if \(target\.id === 'accessibility'\) \{ fillA11yPage\(\); setTimeout\(a11ySweep, 300\); \}/, 'opening the page tries every component, as the Status page does');
  assert.match(tpl, /if \(sweepAt >= list\.length\) \{ sweeping = false; pageTrying\(false\);/, 'and the try goes on whichever page is opened, until every component is tried');
  assert.match(tpl, /fillTodoNos\(document\);\n    fillA11yPage\(\);/, 'drawn with the task numbers it shares');
  assert.doesNotMatch(tpl, /href="#accessibility\?show=differs"/, 'the Status page links to no count of what differs by browser: the page\'s own filter says it (the owner\'s, 8 December 2026)');
  // The component panel loaded ahead and parked out of sight is no person reading: counted as one, it held the try
  // forever after the second component, and the table never filled.
  assert.match(tpl, /\.cc-comp-panel:not\(\[hidden\]\):not\(\.is-parked\)'\)\); \};/);
});

test('in Chrome: one table for every component, filtered as Rules is, each row opening its panel', { timeout: budget(300000) }, async (t) => {
  const dir = tempDir('cc-a11y-page-');
  cpSync(HARBOR, dir, { recursive: true });
  const cfgPath = join(dir, 'ds-config.json');
  writeFileSync(cfgPath, JSON.stringify({ ...JSON.parse(readFileSync(cfgPath, 'utf8')), figmaFileKey: 'AbCd1234' }, null, 2));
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
    const { sessionId } = await openPage(send, `file://${page}#accessibility`);
    await waitForTrue(send, sessionId, FILE_PAGE_LOADED);
    const run = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId)).result.value;
    assert.equal(await run(`!!document.querySelector('nav a[href="#accessibility"]')`), true, 'in the menu');
    // Drawn at once, before every component is tried: the rows still being tried say so, and each ends in place.
    assert.equal(await waitForTrue(send, sessionId, `!!document.querySelector('#accessibility .cc-a11y-table tbody tr')`, { attempts: 40 }), true, 'the table shows at once');
    const order0 = await run(`[...document.querySelectorAll('#accessibility .cc-a11y-table tbody tr')].map((tr) => tr.dataset.rowDetail ? tr.cells[2].textContent + tr.cells[1].textContent.split(' ')[0] : '').join('|')`);
    assert.equal(await waitForTrue(send, sessionId, `(() => { const t = [...document.querySelectorAll('#accessibility .cc-a11y-table tbody tr')]; return t.length > 0 && !t.some((tr) => tr.dataset.status === 'pending'); })()`, { attempts: 600 }), true, 'every row ends with its result');
    const order1 = await run(`[...document.querySelectorAll('#accessibility .cc-a11y-table tbody tr')].map((tr) => tr.cells[2].textContent + tr.cells[1].textContent.split(' ')[0]).join('|')`);
    // A criterion fixed in two places is a row a place, side by side: they count as the one place in the order.
    const inOrder = (a, b) => a.split('|').filter((x) => b.split('|').includes(x)).filter((x, i, l) => x !== l[i - 1]).join('|');
    assert.equal(inOrder(order1, order0), inOrder(order0, order1), 'no row moved while the tries ended');
    const seen = await run(`(() => {
      const sec = document.getElementById('accessibility'), trs = [...sec.querySelectorAll('.cc-a11y-table tbody tr')];
      return { rows: trs.length, comps: [...new Set(trs.map((tr) => tr.cells[2].textContent.trim()))].length,
        heads: [...sec.querySelectorAll('.cc-a11y-table thead th[data-sort]')].map((th) => th.textContent.trim()).filter(Boolean),
        filters: [...sec.querySelectorAll('.cc-todo-head .cc-chip--menu .cc-chip-label')].map((x) => x.textContent),
        chips: [...sec.querySelectorAll('.cc-todo-head .cc-chip[data-chip]')].map((x) => x.getAttribute('data-chip')),
        cards: [...sec.querySelectorAll('.cc-cx-score .cc-health-label')].map((x) => x.textContent),
        statuses: [...new Set(trs.map((tr) => tr.dataset.status))].sort(),
        comp: (() => { const a = trs[0].querySelector('a.cc-uses-link'); return a && a.getAttribute('href'); })() };
    })()`);
    assert.ok(seen.rows > 10 && seen.comps > 1, JSON.stringify(seen));
    // What a row affects (a component, or the whole system), no Level column: the level is a filter (the owner's, 1 December 2026).
    assert.deepEqual(seen.heads, ['Task nr', 'WCAG', 'Affects', 'Where', 'Status', 'Last checked']);
    assert.deepEqual(seen.filters, ['Level', 'Where'], 'the level and where it is fixed, nothing else: the component, the principle and what it depends on are in each row and its panel');
    // The criteria AA asks for, and, as rows of the same table, what goes beyond WCAG at A and AA (the owner's, 1 December 2026).
    const levels = await run(`[...new Set([...document.querySelectorAll('#accessibility .cc-a11y-table tbody tr')].map((t) => t.dataset.fLevel))].sort()`);
    assert.ok(levels.includes('A') && levels.includes('AA'), levels.join())
    assert.ok(!levels.includes('AAA'), 'never AAA')
    assert.ok(seen.chips.includes('todo') || seen.chips.includes('check'), seen.chips.join());
    assert.deepEqual(seen.cards, ['Level A', 'Level AA'], 'a card a level')
    // How a card is counted is said in the page's Info panel, a part per card, never a tip on the card (the owner's, 1 December 2026: a calmer page).
    assert.equal(await run(`[...document.querySelectorAll('#accessibility .cc-cx-score')].some((c) => c.querySelector('.cc-health-top .cc-tip'))`), false, 'no tip left on a card')
    // Each card counts criteria across the system, never rows: a criterion is met only when no component fails it and
    // none waits on a review. Levels build on each other: Level AA is A and AA together, the Status page's number.
    const counted = await run(`(() => {
      const trs = [...document.querySelectorAll('#accessibility .cc-a11y-table tbody tr')], rank = { done: 0, check: 1, todo: 2 }, all = {};
      const out = ['A', 'AA'].map((lv) => {
        const by = {};
        trs.filter((t) => (lv === 'AA' ? /^(A|AA)$/ : /^A$/).test(t.dataset.fLevel || '') && t.dataset.fPrinciple).forEach((t) => { const sc = t.cells[1].textContent.trim().split(' ')[0]; by[sc] = Math.max(by[sc] ?? 0, rank[t.dataset.status]); all[sc] = by[sc]; });
        const v = Object.values(by), card = [...document.querySelectorAll('#accessibility .cc-cx-score')].find((c) => c.querySelector('.cc-health-label').textContent === 'Level ' + lv);
        return { want: v.filter((x) => x === 0).length + ' of ' + v.length, got: card.querySelector('.cc-health-go > .cc-health-done').textContent };   // the count at the card's foot (12 of 22 met)
      });
      const v = Object.values(all);
      return { levels: out, both: Math.floor(v.filter((x) => x === 0).length / v.length * 100) };
    })()`);
    for (const c of counted.levels) assert.equal(c.got, c.want + ' met');
    const statusN = await run(`(() => { const t = [...document.querySelectorAll('#status .cc-health-tile')].find((x) => /^Accessibility$/.test(x.querySelector('.cc-health-label').textContent)); return t ? t.querySelector('.cc-health-pct').textContent.replace(/\\D/g, '') : null; })()`);
    assert.equal(statusN, String(counted.both), 'the Status page says both levels together');
    const aaN = await run(`[...document.querySelectorAll('#accessibility .cc-cx-score')].find((c) => c.querySelector('.cc-health-label').textContent === 'Level AA').querySelector('.cc-health-num').textContent.replace(/\\D/g, '')`);
    assert.equal(aaN, statusN, 'Level AA here is the Status page\'s number');
    // Every task says where it is fixed, in one of three places (where.mjs): never a person, nor one still to decide.
    const who = await run(`[...new Set([...document.querySelectorAll('#accessibility .cc-a11y-table tbody tr')].map((t) => t.dataset.fWho).filter(Boolean))]`);
    for (const w of who) assert.match(w, /^(In Figma|In the code|By hand)$/, w);
    assert.match(seen.comp, /^#c-/, 'a row names its component, a link to its page');
    // The rows are the component's own: the same criteria its Accessibility area lists.
    // Read and counted in the page, so nothing read from it is written back into the code that runs there.
    const here = await run(`(() => { const rows = [...document.querySelectorAll('#accessibility .cc-a11y-table tbody tr')]; const name = rows[0].cells[2].textContent.trim(); return rows.filter((tr) => tr.cells[2].textContent.trim() === name).length; })()`);
    assert.ok(here > 0);
    // A status chip leaves only its rows; Clear filters brings them all back.
    const chip = seen.chips.includes('todo') ? 'todo' : 'check';
    const filtered = await run(`(() => { const sec = document.getElementById('accessibility'); sec.querySelector('.cc-chip[data-chip="${chip}"]').click(); const vis = [...sec.querySelectorAll('.cc-a11y-table tbody tr')].filter((tr) => !tr.hidden); const ok = vis.length > 0 && vis.every((tr) => tr.dataset.status === '${chip}'); sec.querySelector('[data-f-clear]').click(); return { ok, back: [...sec.querySelectorAll('.cc-a11y-table tbody tr')].filter((tr) => !tr.hidden).length }; })()`);
    assert.equal(filtered.ok, true);
    assert.equal(filtered.back, seen.rows);
    // A row opens its panel, the one the component's own row opens: What to do first when there is something to do.
    const panel = await run(`(async () => { const tr = [...document.querySelectorAll('#accessibility .cc-a11y-table tbody tr')].find((x) => x.dataset.status === '${chip}'); tr.cells[2].click(); await new Promise((r) => setTimeout(r, 400)); const m = document.querySelector('#cc-row-panel:not([hidden])'); return m ? [...m.querySelectorAll('.pg-inspect-head')].map((h) => h.textContent) : null; })()`);
    assert.ok(panel && panel.length, 'the panel opened');
    assert.ok(panel.includes('What to do'), panel.join());
    assert.ok(panel.includes('Level') && panel.includes('Principle'), 'the panel says the level, the table\'s column, and the principle, each a card of its own');
    assert.deepEqual(panel.slice(0, 4), ['What to do', 'Task nr', 'Component', 'Status'], 'the task\'s number and whose it is right under what to do, then its status: where it was read is with the rest, after it');
    assert.ok(panel.indexOf('Where it was read') > panel.indexOf('Status'), 'where it was read comes after its status');
    // A task in Figma links to the component in Figma in What to do, in a tab of its own with Figma's mark. A
    // task in the code never links to Figma.
    const figma = await run(`(async () => {
      const out = {};
      for (const who of ['In Figma', 'In the code']) {
        const tr = [...document.querySelectorAll('#accessibility .cc-a11y-table tbody tr')].find((x) => (x.dataset.fWho || '').startsWith(who) && x.dataset.status !== 'done');
        if (!tr) continue;
        tr.cells[2].click(); await new Promise((r) => setTimeout(r, 400));
        // See in Figma sits in the card that says where it was read, the place it opens (the owner's, 22 December 2026).
        const a = document.querySelector('#cc-row-panel a[data-see="cc-cx-figma"]');
        const head = a && a.closest('.pg-inspect') && a.closest('.pg-inspect').querySelector('.pg-inspect-head');
        if (a && !/^(Where it was read|Source)$/.test(head ? head.textContent.trim() : '')) { out[who] = 'in ' + (head ? head.textContent.trim() : 'no card'); continue; }
        out[who] = a ? [a.getAttribute('target'), !!a.querySelector('svg'), /figma\\.com/.test(a.href), a.textContent.trim(), a.className.includes('cc-uses-link')] : null;
      }
      return out;
    })()`);
    if ('In Figma' in figma) assert.deepEqual(figma['In Figma'], ['_blank', true, true, 'See in Figma', false], 'a Figma task opens the component in Figma, from the system\'s own button');
    if ('In the code' in figma) assert.equal(figma['In the code'], null, 'a task of the code never links to Figma');
    assert.ok(Object.keys(figma).length, 'both kinds of task were looked at');
    assert.deepEqual(errors, []);
    close();
  } finally { c.kill(); }

  // The try once stopped as soon as the person left the page that started it, and its notice slid away and came back at
  // every page opened. Held as the page's own Pause holds it, so it is sure to be under way when another page opens. In a
  // browser of its own, where nothing tried above is kept.
  await t.test('opening other pages never stops the try, and its notice stays until every component is tried', async () => {
    const own = await launchChrome(chromePath);
    try {
      const { send, close } = await connectCDP(own.wsUrl);
      const { sessionId } = await openPage(send, `file://${page}#accessibility`, { before: `window.__sgSweepPaused = true; window.__left = [];
        document.addEventListener('DOMContentLoaded', () => new MutationObserver((l) => { for (const m of l) if (m.target.matches('.cc-running') && !window.__ccSweepDone && (m.target.classList.contains('is-leaving') || m.target.hidden && m.oldValue === null && m.attributeName === 'hidden')) window.__left.push(location.hash); }).observe(document.documentElement, { subtree: true, attributes: true, attributeOldValue: true, attributeFilter: ['hidden', 'class'] }));` });
      await waitForTrue(send, sessionId, FILE_PAGE_LOADED);
      const run = async (expression) => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId); assert.ok(!r.exceptionDetails, r.exceptionDetails?.exception?.description); return r.result.value; };
      const until = async (expression, attempts = 1200) => assert.equal(await waitForTrue(send, sessionId, expression, { attempts }), true, expression);
      const shown = `(() => { const n = document.querySelector('.cc-running'); return !!n && !n.hidden && !n.classList.contains('is-leaving') && n.getClientRects().length > 0; })()`;
      await until(shown);
      const tried = `Object.keys(window.__ccA11yResults()).length`;
      const all = await run(`window.__sgSweepProgress.total`), before = await run(tried);
      assert.ok(all > 1 && before < all && !await run(`window.__ccSweepDone`), `${before} of ${all} tried when another page is opened`);
      for (const id of ['components', 'rules']) {
        await run(`location.hash = '#${id}'`); await until(`!document.getElementById('${id}')?.hidden`);
        assert.equal(await run(shown), true, `the notice is still there on ${id}`);
      }
      await run(`window.__sgSweepPaused = false`);
      await until(`window.__ccSweepDone === true`, 3000);
      assert.equal(await run(`location.hash`), '#rules', 'the person never went back');
      assert.equal(await run(tried), all, 'every component tried');
      assert.deepEqual(await run(`window.__left`), [], 'the notice never left before the end');
      await until(`document.querySelector('.cc-running').hidden`);
      close();
    } finally { own.kill(); }
  });
});
