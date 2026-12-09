// Findings picked together and sent as one plan: every findings table has Pick rows over it, a tick on each open row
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
    const CARD = `[...document.querySelectorAll('#accessibility [data-pick-start]')].map((b) => b.closest('.pg-par-card')).find((c) => c.querySelectorAll('table.cc-issues tbody tr[data-status="todo"], table.cc-issues tbody tr[data-status="check"]').length > 2)`;
    assert.equal(await waitForTrue(send, sessionId, `!!(${CARD})`, { attempts: 300 }), true, 'Pick rows over the Accessibility table');
    assert.equal(await run(`(${CARD}).querySelectorAll('input.cc-pick').length`), 0, 'no ticks until picking starts');
    // Every row tried in this browser first: a row still being tried has nothing to fix yet.
    assert.equal(await waitForTrue(send, sessionId, `!document.querySelector('#accessibility tr[data-status="pending"]')`, { attempts: 600 }), true, 'every row tried');
    await run(`(${CARD}).querySelector('[data-pick-start]').click()`);
    // A tick on every open row, none on a row with nothing to fix.
    assert.equal(await run(`(() => { const c = ${CARD}; const open = [...c.querySelectorAll('table.cc-issues tbody tr[data-row-detail]')].filter((tr) => /^(todo|check)$/.test(tr.dataset.status) && !tr.hasAttribute('data-extra')); return open.length > 0 && open.every((tr) => tr.querySelector('input.cc-pick')) && !c.querySelector('tbody tr[data-status="done"] input.cc-pick'); })()`), true);
    const send0 = await run(`(${CARD}).querySelector('[data-pick-send]').disabled`);
    assert.equal(send0, true, 'nothing to send before a row is picked');
    // A click on a row ticks it and opens no panel.
    // Rows still tried in this browser draw the table again, its ticks put back a frame later: each read waits for them.
    // A click that landed on a row as the table was drawn again is lost with that row, so the click is made again when
    // no tick came back within three seconds, never while one is there (a second click would take it off).
    assert.equal(await waitForTrue(send, sessionId, `(() => { const c = ${CARD}; if (c.querySelectorAll('input.cc-pick:checked').length === 1) return true; if (!window.__clickedAt || Date.now() - window.__clickedAt > 3000) { window.__clickedAt = Date.now(); c.querySelector('input.cc-pick').closest('tr').cells[1].click(); } return false; })()`, { attempts: 400 }), true, 'the row is ticked');
    assert.equal(await run(`!!document.querySelector('.cc-comp-panel.is-open')`), false, 'no panel opened');
    // Pick all like these: every open row whose kind of fix is the picked one's. One is taken off first, and a row is
    // picked whose kind (its WCAG criterion) another open row shares.
    await run(`(${CARD}).querySelector('input.cc-pick:checked').click()`);
    // Rows of one kind of fix as the page groups them (a row's area and kind), never by a column, whose order and
    // content differ by card: a column of row numbers never repeats.
    const KIND = `const kindOf = (tr) => { const d = CC.rowDetail(+tr.getAttribute('data-row-detail')); return d && d.r ? [d.area || d.r.area || '', d.r.kind || d.r.kindHTML || d.r.type || ''].join('|') : null; };`;
    await waitForTrue(send, sessionId, `(() => { ${KIND} return !(${CARD}).querySelector('input.cc-pick:checked') && [...(${CARD}).querySelectorAll('tbody tr')].filter((tr) => tr.querySelector('input.cc-pick')).some((tr, i, rows) => kindOf(tr) !== null && rows.filter((x) => kindOf(x) === kindOf(tr)).length > 1); })()`, { attempts: 400 });
    assert.equal(await run(`(() => { const rows = [...(${CARD}).querySelectorAll('tbody tr')].filter((tr) => tr.querySelector('input.cc-pick')); ${KIND} const twin = rows.find((tr) => kindOf(tr) !== null && rows.filter((x) => kindOf(x) === kindOf(tr)).length > 1); if (!twin) return false; window.__twinKind = kindOf(twin); twin.querySelector('input.cc-pick').click(); return true; })()`), true, 'two open rows share a kind of fix: ' + await run(`[...(${CARD}).querySelectorAll('tbody tr')].map((tr) => tr.dataset.status + ':' + !!tr.querySelector('input.cc-pick') + ':' + [...tr.cells].slice(0, 3).map((c) => c.textContent.trim().slice(0, 30)).join('/')).join(' | ')`));
    // The table drawn again just before the click, its ticks not back yet: what was picked still counts.
    await run(`(() => { const tb = (${CARD}).querySelector('table.cc-issues tbody'); tb.replaceChildren(...[...tb.children].map((tr) => { const c = tr.cloneNode(true); c.querySelectorAll('input.cc-pick').forEach((b) => b.remove()); return c; })); (${CARD}).querySelector('[data-pick-like]').click(); })()`);
    // Every open row of the picked row's kind, ticked: waited for whole, never read while the ticks are still coming back.
    const like = await run(`(() => { ${KIND} return [...(${CARD}).querySelectorAll('tbody tr[data-row-detail]')].filter((tr) => /^(todo|check)$/.test(tr.dataset.status) && !tr.hasAttribute('data-extra') && kindOf(tr) === window.__twinKind).length; })()`);
    assert.equal(await waitForTrue(send, sessionId, `(${CARD}).querySelectorAll('input.cc-pick:checked').length === ${like}`, { attempts: 400 }), true, `every row like it picked (${like})`);
    const n = await run(`(${CARD}).querySelectorAll('input.cc-pick:checked').length`);
    assert.ok(n >= 2, `every row like it picked (${n})`);
    // The table drawn again (a row tried, a sort): its new rows come back with the same ticks.
    await run(`(() => { const tb = (${CARD}).querySelector('table.cc-issues tbody'); tb.replaceChildren(...[...tb.children].map((tr) => { const c = tr.cloneNode(true); c.querySelectorAll('input.cc-pick').forEach((b) => b.remove()); return c; })); })()`);
    assert.equal(await waitForTrue(send, sessionId, `(${CARD}).querySelectorAll('input.cc-pick:checked').length === ${n}`, { attempts: 400 }), true, 'the same rows ticked after the table is drawn again');
    const plan = await run(`(${CARD}).querySelector('[data-pick-send]').getAttribute('data-copy')`);
    assert.match(plan, new RegExp(`^rms-design-system-engine fix these ${n} findings as one plan, one group per kind of fix`));
    assert.match(plan, /\n\n1\. Accessibility · [^\n]+ \(\d+\)\n {3}- \w+: /, 'a group: its kind of fix and how many, then each row where it is and what to do');
    assert.doesNotMatch(plan, /\n2\. /, 'one kind of fix, one group');
    assert.match(await run(`(${CARD}).querySelector('.cc-pick-n').textContent`), new RegExp(`^${n} picked, 1 kind of fix$`));
    // Done takes the ticks and the bar away.
    await run(`(${CARD}).querySelector('[data-pick-done]').click()`);
    assert.equal(await run(`(${CARD}).querySelectorAll('input.cc-pick').length + (${CARD}).querySelectorAll('.cc-pick-bar').length`), 0);
    assert.deepEqual(errors, []);
    close();
  } finally { c.kill(); }
});
