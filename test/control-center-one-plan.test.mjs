// Findings picked together and sent as one plan: every findings table but an Accessibility one has Pick rows over it, a tick on each open row
// while picking, Pick all like these for every row that needs the same kind of fix, and one plan for the agent with
// its rows grouped by the fix each needs, in place of one request per row.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { budget, tempDir } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const HARBOR = join(ENGINE, 'test', 'fixtures', 'harbor-ds');
const JS = join(ENGINE, 'templates', 'control-center', 'js');

test('the plan is built over the tables as drawn: no table, column or address of its own, and the page\'s own buttons', () => {
  const src = readFileSync(join(JS, '39-findings-one-plan.js'), 'utf8');
  assert.match(readFileSync(join(ENGINE, 'templates', 'control-center.template.html'), 'utf8'), /\/\/@part control-center\/js\/39-findings-one-plan\.js/);
  assert.match(readFileSync(join(JS, '34-a-component-the-system-defines-by-its-id.js'), 'utf8'), /rowDetail: function \(i\) \{ return ROW_DETAIL\[i\] \|\| null; \}/);
  assert.doesNotMatch(src, /<button/, 'every button is the page\'s own (CC.sysButton)');
  assert.match(src, /data-copy=""/, 'the plan goes to the agent as every request does');
});

test('in the browser: rows picked, every row like them added, and one plan grouped by the fix each needs', { timeout: budget(300000) }, async (t) => {
  const { findChrome, launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED } = await import('../lib/cdp.mjs');
  const chromePath = findChrome({ playwright: true });
  if (!chromePath || typeof WebSocket === 'undefined') { t.skip('no Chrome'); return; }
  const dir = tempDir('cc-one-plan-');
  cpSync(HARBOR, dir, { recursive: true });
  const r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center', '--no-a11y-bake'], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1', FIGMA_TOKEN: '' } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const c = await launchChrome(chromePath);
  try {
    const { send, on, close } = await connectCDP(c.wsUrl);
    const errors = []; on('Runtime.exceptionThrown', (p) => errors.push(p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text));
    const { sessionId } = await openPage(send, `file://${join(dir, '.design-system-engine-out/control-center/index.html')}#accessibility`);
    await waitForTrue(send, sessionId, FILE_PAGE_LOADED);
    const run = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true }, sessionId)).result.value;
    // Never on an Accessibility screen (the owner, 10 December 2026): its page and a component's area, every row tried
    // and open rows there, and still no Pick rows, no tick and no bar.
    const NONE = (sel) => `!document.querySelector('${sel} [data-pick-start], ${sel} input.cc-pick, ${sel} .cc-pick-bar')`;
    assert.equal(await waitForTrue(send, sessionId, `!document.querySelector('#accessibility tr[data-status="pending"]') && document.querySelectorAll('#accessibility table.cc-issues tbody tr[data-status="todo"]').length > 2`, { attempts: 600 }), true, 'open rows on the Accessibility page');
    assert.equal(await run(NONE('#accessibility')), true, 'no Pick rows on the Accessibility page');
    await run(`location.hash = '#c-button/accessibility'`);
    assert.equal(await waitForTrue(send, sessionId, `[...document.querySelectorAll('#c-button table.cc-a11y-table, #c-button table.cc-issues--a11y')].some((t) => t.offsetParent && t.querySelector('tbody tr[data-status="todo"]'))`, { attempts: 600 }), true, 'open rows in a component\'s Accessibility area');
    assert.equal(await run(`![...document.querySelectorAll('table.cc-a11y-table, table.cc-issues--a11y')].some((t) => t.closest('.pg-par-card').querySelector('[data-pick-start], input.cc-pick, .cc-pick-bar'))`), true, 'no Pick rows in a component\'s Accessibility area');
    await run(`location.hash = '#rules'`);
    assert.equal(await waitForTrue(send, sessionId, `!!document.querySelector('#rules [data-pick-start]') && [...document.querySelectorAll('#rules [data-pick-start]')].some((b) => b.closest('.pg-par-card').querySelector('table.cc-issues tbody tr[data-status="todo"][data-row-detail], table.cc-issues tbody tr[data-status="check"][data-row-detail]'))`, { attempts: 300 }), true, 'an open Rules row');
    // And the table still before its rows are copied: a result that comes late draws the rows again, which takes the
    // copies with it (on a slow Windows runner it came between the copy and the next read), and it came between the clicks.
    await run(`(() => { window.__ccQuiet = Date.now(); new MutationObserver(() => { window.__ccQuiet = Date.now(); }).observe(document.getElementById('cc-main'), { childList: true, subtree: true, characterData: true }); })()`);
    assert.equal(await waitForTrue(send, sessionId, `Date.now() - window.__ccQuiet > 1000`, { attempts: 600 }), true, 'the table still');
    const CARD = `[...document.querySelectorAll('#rules [data-pick-start]')].map((b) => b.closest('.pg-par-card')).find((c) => c.querySelectorAll('table.cc-issues tbody tr[data-status="todo"], table.cc-issues tbody tr[data-status="check"]').length > 2)`;
    // The fixture has one open Rules row: two more like it, as a fault shared by three components would draw. The page
    // draws the table again whenever a row's text changes (a time that ticks over, a late result), at any point in the
    // test: the two are put back each time, before the page puts its ticks back a frame later.
    assert.equal(await waitForTrue(send, sessionId, `(() => { const keep = () => { const c = [...document.querySelectorAll('#rules [data-pick-start]')].map((b) => b.closest('.pg-par-card'))[0]; const open = c ? c.querySelectorAll('table.cc-issues tbody tr[data-status="todo"][data-row-detail], table.cc-issues tbody tr[data-status="check"][data-row-detail]') : []; if (open.length === 1) open[0].after(open[0].cloneNode(true), open[0].cloneNode(true)); return open.length > 0; }; if (!keep()) return false; if (!window.__ccKeep3) { window.__ccKeep3 = true; new MutationObserver(keep).observe(document.getElementById('cc-main'), { childList: true, subtree: true }); } return true; })()`, { attempts: 300 }), true, 'an open Rules row');
    assert.equal(await waitForTrue(send, sessionId, `!!(${CARD})`, { attempts: 300 }), true, 'Pick rows over a Rules table');
    assert.equal(await run(`(${CARD}).querySelectorAll('input.cc-pick').length`), 0, 'no ticks until picking starts');
    await run(`(${CARD}).querySelector('[data-pick-start]').click()`);
    // A tick on every open row, none on a row with nothing to fix.
    assert.equal(await waitForTrue(send, sessionId, `(() => { const c = ${CARD}; const open = [...c.querySelectorAll('table.cc-issues tbody tr[data-row-detail]')].filter((tr) => /^(todo|check)$/.test(tr.dataset.status) && !tr.hasAttribute('data-extra')); return open.length > 0 && open.every((tr) => tr.querySelector('input.cc-pick')) && !c.querySelector('tbody tr[data-status="done"] input.cc-pick'); })()`, { attempts: 200 }), true, 'a tick on every open row');
    const send0 = await run(`(${CARD}).querySelector('[data-pick-send]').disabled`);
    assert.equal(send0, true, 'nothing to send before a row is picked');
    // A click on a row ticks it and opens no panel.
    await run(`(${CARD}).querySelector('input.cc-pick').closest('tr').cells[1].click()`);
    // Rows still tried in this browser draw the table again, its ticks put back a frame later: each read waits for them.
    assert.equal(await waitForTrue(send, sessionId, `(${CARD}).querySelectorAll('input.cc-pick:checked').length === 1`, { attempts: 200 }), true, 'the row is ticked');
    assert.equal(await run(`!!document.querySelector('.cc-comp-panel.is-open')`), false, 'no panel opened');
    // Pick all like these: every open row whose kind of fix is the picked one's. One is taken off first, and a row is
    // picked whose kind (its WCAG criterion) another open row shares.
    await run(`(${CARD}).querySelector('input.cc-pick:checked').click()`);
    await waitForTrue(send, sessionId, `!(${CARD}).querySelector('input.cc-pick:checked') && [...(${CARD}).querySelectorAll('tbody tr')].filter((tr) => tr.querySelector('input.cc-pick')).some((tr, i, rows) => rows.filter((x) => x.cells[1].textContent.trim() === tr.cells[1].textContent.trim()).length > 1)`, { attempts: 200 });
    assert.equal(await run(`(() => { const rows = [...(${CARD}).querySelectorAll('tbody tr')].filter((tr) => tr.querySelector('input.cc-pick')); const k = (tr) => tr.cells[1].textContent.trim(); const twin = rows.find((tr) => rows.filter((x) => k(x) === k(tr)).length > 1); if (!twin) return false; twin.querySelector('input.cc-pick').click(); return true; })()`), true, 'two open rows share a kind of fix: ' + await run(`[...(${CARD}).querySelectorAll('tbody tr')].map((tr) => tr.dataset.status + ':' + !!tr.querySelector('input.cc-pick') + ':' + [...tr.cells].slice(0, 3).map((c) => c.textContent.trim().slice(0, 30)).join('/')).join(' | ')`));
    // The table drawn again just before the click, its ticks not back yet: what was picked still counts.
    await run(`(() => { const tb = (${CARD}).querySelector('table.cc-issues tbody'); tb.replaceChildren(...[...tb.children].map((tr) => { const c = tr.cloneNode(true); c.querySelectorAll('input.cc-pick').forEach((b) => b.remove()); return c; })); (${CARD}).querySelector('[data-pick-like]').click(); })()`);
    await waitForTrue(send, sessionId, `(${CARD}).querySelectorAll('input.cc-pick:checked').length >= 2`, { attempts: 200 });
    const n = await run(`(${CARD}).querySelectorAll('input.cc-pick:checked').length`);
    assert.ok(n >= 2, `every row like it picked (${n})`);
    // The table drawn again as a row tried draws it: each row's cells new, in the same row (swap in 30-its-accessibility),
    // its ticks gone with them; they come back the same. Rows cloned instead lost what the table keeps on each, and a
    // result still arriving then added every row a second time: a plan of 6 for 3 ticks on a busy machine.
    await run(`(${CARD}).querySelectorAll('table.cc-issues tbody tr').forEach((tr) => { const c = tr.cloneNode(true); c.querySelectorAll('input.cc-pick').forEach((b) => b.remove()); tr.innerHTML = c.innerHTML; })`);
    assert.equal(await waitForTrue(send, sessionId, `(${CARD}).querySelectorAll('input.cc-pick:checked').length === ${n}`, { attempts: 200 }), true, 'the same rows ticked after the table is drawn again');
    const plan = await run(`(${CARD}).querySelector('[data-pick-send]').getAttribute('data-copy')`);
    assert.match(plan, new RegExp(`^rms-design-system-engine fix these ${n} findings as one plan, one group per kind of fix`));
    assert.match(plan, /\n\n1\. [^\n·]+ · [^\n]+ \(\d+\)\n {3}- [^\n:]+: /, 'a group: its kind of fix and how many, then each row where it is and what to do');
    assert.doesNotMatch(plan, /\n2\. /, 'one kind of fix, one group');
    assert.match(await run(`(${CARD}).querySelector('.cc-pick-n').textContent`), new RegExp(`^${n} picked, 1 kind of fix$`));
    // Done takes the ticks and the bar away.
    await run(`(${CARD}).querySelector('[data-pick-done]').click()`);
    assert.equal(await run(`(${CARD}).querySelectorAll('input.cc-pick').length + (${CARD}).querySelectorAll('.cc-pick-bar').length`), 0);
    assert.deepEqual(errors, []);
    close();
  } finally { c.kill(); }
});
