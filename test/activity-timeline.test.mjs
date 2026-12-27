// Activity's timeline: a source has one line in a row, its changes that would cover each other are one mark that opens,
// day by day each is on its own, and what is beside the page pushes the timeline rather than covers it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appendFileSync, cpSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { budget, tempDir } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));

test('in Chrome: the timeline gathers a source\'s changes, opens them, and moves with the Info panel', { timeout: budget(300000) }, async (t) => {
  const dir = tempDir('cc-activity-timeline-');
  cpSync(join(ENGINE, 'test', 'fixtures', 'harbor-ds'), dir, { recursive: true });
  const git = (args, at) => { const env = { ...process.env, GIT_AUTHOR_NAME: 'QA', GIT_AUTHOR_EMAIL: 'qa@example.com', GIT_COMMITTER_NAME: 'QA', GIT_COMMITTER_EMAIL: 'qa@example.com', ...(at ? { GIT_AUTHOR_DATE: at, GIT_COMMITTER_DATE: at } : {}) }; const r = spawnSync('git', args, { cwd: dir, encoding: 'utf8', env }); assert.equal(r.status, 0, r.stderr); };
  const ago = (days, hour) => { const d = new Date(); d.setDate(d.getDate() - days); d.setHours(hour, 0, 0, 0); return d.toISOString(); };
  // When each component was made in Figma, as a read with a token keeps it (figma-created.mjs)
  const first = Object.keys(JSON.parse(readFileSync(join(dir, 'figma', 'props.snapshot.json'), 'utf8'))).find((n) => !n.startsWith('_'));
  writeFileSync(join(dir, 'figma', 'figma-created.snapshot.json'), JSON.stringify({ since: ago(90, 9), components: { [first]: { id: '1:1', at: ago(50, 9), by: 'Design' } }, saves: [] }));
  git(['init', '-q']); git(['add', '-A']); git(['commit', '-qm', 'The library'], ago(60, 9));
  // Two on one day, then one a day: they stand closer than their words are wide
  [[20, 9], [20, 11], [19, 9], [18, 9], [17, 9]].forEach(([d, h], i) => { appendFileSync(join(dir, 'components', 'HbBadge.vue'), `\n<!-- ${i} -->\n`); git(['commit', '-qam', `badge: change ${i}`], ago(d, h)); });
  const r = spawnSync(process.execPath, [join(ENGINE, 'audit.mjs'), '--control-center', '--no-a11y-bake', '--no-publish'], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  assert.equal(r.status, 0, r.stdout + r.stderr);

  const { findChrome, launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED } = await import('../lib/cdp.mjs');
  const chromePath = findChrome({ playwright: true });
  if (!chromePath || typeof WebSocket === 'undefined') { t.skip('no Chrome'); return; }
  const c = await launchChrome(chromePath);
  try {
    const { send, on, close } = await connectCDP(c.wsUrl);
    const errors = []; on('Runtime.exceptionThrown', (p) => errors.push(p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text));
    const { sessionId } = await openPage(send, 'about:blank');
    await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false }, sessionId);
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] }, sessionId);
    await send('Page.navigate', { url: `file://${join(dir, '.design-system-engine-out', 'control-center', 'index.html')}#history?view=timeline` }, sessionId);
    const ROW = `document.querySelector('.tl-row[aria-label="badge"]')`;
    const run = async (expression) => { const x = await send('Runtime.evaluate', { returnByValue: true, awaitPromise: true, expression }, sessionId); assert.equal(x.exceptionDetails, undefined, x.exceptionDetails?.exception?.description); return x.result.value; };
    await waitForTrue(send, sessionId, `!!${ROW} && !!${ROW}.querySelector('[data-tl-sum]')`);
    const words = () => run(`[...${ROW}.querySelectorAll('.tl-pt')].map((b) => b.textContent)`);

    // Together: one mark, how many in words, and no bare ×
    const sum = (await words()).find((w) => /Code · 5 updates$/.test(w));
    assert.ok(sum, JSON.stringify(await words()));
    assert.equal(await run(`/×/.test(document.querySelector('.tl').textContent)`), false);
    assert.equal(await run(`document.querySelectorAll('.tl svg.tl-ties, .tl [data-l][d]').length`), 0, 'no lines between changes');
    // A row opens and closes by degrees: it starts at the height it had, and only then grows or shrinks
    const media = (v) => send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: v }] }, sessionId);
    const H = `${ROW}.lastChild.offsetHeight`, still = `!document.querySelector('.tl-chart').classList.contains('is-scaling')`;
    await media('no-preference');
    const closed = await run(H);
    assert.deepEqual(await run(`(() => { ${ROW}.querySelector('[data-tl-sum]').click(); return [!(${still}), Math.abs(${H} - ${closed}) <= 2]; })()`), [true, true], 'opens from the height it had');
    await waitForTrue(send, sessionId, `${still} && ${H} > ${closed}`);
    const opened = await run(H);
    // Moved sideways until its marks are out of sight, the row closes the same way
    await run(`(() => { const c = document.querySelector('.tl-chart'); window.first = null; new MutationObserver((_, o) => { if (c.classList.contains('is-scaling')) { window.first = ${H}; o.disconnect(); } }).observe(c, { attributes: true, attributeFilter: ['class'] }); c.dispatchEvent(new WheelEvent('wheel', { deltaX: -650, bubbles: true, cancelable: true })); })()`);
    await waitForTrue(send, sessionId, `window.first != null && ${still} && !!${ROW} && ${H} < ${opened}`);
    assert.ok(Math.abs(await run('window.first') - opened) <= 2, 'closes from the height it had');
    await media('reduce');
    await run(`document.querySelector('[data-tl-go="0"]').click()`);
    await waitForTrue(send, sessionId, `${H} === ${opened}`);
    await run(`${ROW}.querySelector('[data-tl-sum]').click()`);
    await waitForTrue(send, sessionId, `${H} === ${closed}`);
    // Opened: each day's own mark under it, none over another, and the mark keeps the focus
    await run(`${ROW}.querySelector('[data-tl-sum]').click()`);
    await waitForTrue(send, sessionId, `${ROW}.querySelector('[data-tl-sum]').getAttribute('aria-expanded') === 'true'`);
    assert.equal(await run(`document.activeElement.hasAttribute('data-tl-sum')`), true);
    const over = `(() => { const b = [...${ROW}.querySelectorAll('.tl-pt')].map((x) => [+x.dataset.a, +x.dataset.e, x.style.top]); return b.some((p, i) => b.slice(i + 1).some((q) => p[2] === q[2] && p[0] < q[1] && q[0] < p[1])); })()`;
    assert.equal(await run(over), false);
    assert.equal((await words()).filter((w) => /^Code · (Updated|2 updates)$/.test(w)).length >= 4, true, JSON.stringify(await words()));
    // The panel of a day with two: the person and the day once, an hour each
    await run(`[...${ROW}.querySelectorAll('.tl-pt')].find((b) => /Code · 2 updates$/.test(b.textContent)).click()`);
    await waitForTrue(send, sessionId, `!!document.querySelector('#cc-tl-panel .tl-many')`);
    const panel = await run(`document.querySelector('#cc-tl-panel').innerText`);
    // The hour leads each change
    assert.deepEqual(await run(`[...document.querySelectorAll('#cc-tl-panel .tl-many > li')].map((x) => x.firstElementChild.classList.contains('tl-many-at'))`), [true, true]);
    assert.equal(panel.split('QA').length - 1, 1, panel);
    assert.deepEqual(await run(`[...document.querySelectorAll('#cc-tl-panel .tl-many-at')].map((x) => /^\\d\\d:\\d\\d$/.test(x.textContent))`), [true, true]);
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }, sessionId);

    // Info beside the page pushes the timeline: today stays as far from its edge
    const gap = `(() => { const h = document.querySelector('.tl-head').getBoundingClientRect(), n = document.querySelector('.tl-today').getBoundingClientRect(); return Math.round(h.right - n.right); })()`;
    const before = await run(gap), wide = await run(`Math.round(document.querySelector('.tl-head').getBoundingClientRect().right)`);
    // As the page leaves it once its title has come in: shown by its own style, which the open panel still wins over
    await run(`document.querySelector('#history .cc-about-btn').style.cssText = 'transition: none; opacity: 1; visibility: visible'`);
    await run(`document.querySelector('#history .cc-about-btn').click()`);
    await waitForTrue(send, sessionId, `(() => { const r = Math.round(document.querySelector('.tl-head').getBoundingClientRect().right), d = document.querySelector('.cc-about-dock').getBoundingClientRect(); return r < ${wide} - 300 && Math.abs(d.left - r) <= 2 && Math.abs(${gap} - ${before}) <= 1; })()`);
    // The button is gone while its panel is open, the keyboard on the panel's X, and both come back as it closes
    const infoSeen = `getComputedStyle(document.querySelector('#history .cc-about-btn')).visibility`;
    await waitForTrue(send, sessionId, `${infoSeen} === 'hidden'`);
    assert.equal(await run(`document.activeElement.classList.contains('cc-about-close')`), true);
    await run(`document.querySelector('.cc-about-close').click()`);
    await waitForTrue(send, sessionId, `${infoSeen} === 'visible' && document.activeElement === document.querySelector('#history .cc-about-btn') && Math.abs(${gap} - ${before}) <= 1 && Math.round(document.querySelector('.tl-head').getBoundingClientRect().right) === ${wide}`);

    // A row's name stays under the dates while its row scrolls past
    assert.equal(await run(`getComputedStyle(document.querySelector('.tl-row > .tl-name')).position`), 'sticky');
    // The head reads as a table's: its label style, and Affects sorts the rows both ways and back
    assert.match(await run(`['.tl-sort', '.tl-grp', '.tl-col', '.tl-today'].map((q) => getComputedStyle(document.querySelector('.tl-head ' + q)).fontFamily).join('|')`), /^([^|]*JetBrains Mono[^|]*\|?){4}$/);
    // Every row back in its place as the panel closes, before their order is read
    await waitForTrue(send, sessionId, `${still} && document.querySelectorAll('.tl-row').length === 3`);
    const order = () => run(`[...document.querySelectorAll('.tl-row')].map((r) => r.getAttribute('aria-label'))`), latest = await order(), byName = [...latest].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }));
    for (const want of [byName, [...byName].reverse(), latest]) { await run(`document.querySelector('.tl-sort').click()`); assert.deepEqual(await order(), want); }
    // Closer or further moves by degrees: Today starts from where it stood, on its line, and what a group held fades out rather than going at once
    await media('no-preference');
    const today = `(() => { const n = document.querySelector('.tl-today').getBoundingClientRect(), l = document.querySelector('.tl-line--today').getBoundingClientRect(); return [n.left + n.width / 2, l.left]; })()`;
    const [t0] = await run(today), [t1, line1, kept] = await run(`(() => { const g = [...document.querySelectorAll('.tl-pt')].map((b) => b.textContent); document.querySelector('[data-tl-zoom="1"]').click(); const now = [...document.querySelectorAll('.tl-pt')].map((b) => b.textContent); return [...${today}, g.every((x) => now.includes(x))]; })()`);
    assert.ok(Math.abs(t1 - t0) <= 1 && Math.abs(t1 - line1) <= 1, JSON.stringify([t0, t1, line1]));
    assert.equal(kept, true);
    await waitForTrue(send, sessionId, still);
    await run(`document.querySelector('[data-tl-zoom="-1"]').click()`); await waitForTrue(send, sessionId, still);
    // The table and the timeline change places at once: neither is ever seen through, so nothing flashes
    const seenThrough = (v) => run(`(async () => { document.querySelector('[data-tl-view="${v}"]').click(); let least = 1; for (let i = 0; i < 25; i++) { await new Promise(requestAnimationFrame); for (const q of ['.tl', '.cc-log']) { let e = document.querySelector('#history ' + q); if (!e || !e.offsetHeight) continue; for (; e; e = e.parentElement) least = Math.min(least, +getComputedStyle(e).opacity); } } return least; })()`);
    assert.deepEqual([await seenThrough('table'), await seenThrough('timeline')], [1, 1]);
    await media('reduce');
    // Day by day, nothing is gathered: each day has its own mark, none over another
    for (let i = 0; i < 2; i++) await run(`document.querySelector('[data-tl-zoom="-1"]').click()`);
    await waitForTrue(send, sessionId, `document.querySelector('.tl-ctl-say').textContent === 'Days'`);
    await run(`document.querySelector('.tl [data-tl-at]')?.click()`);
    await waitForTrue(send, sessionId, `!!${ROW} && ${ROW}.querySelectorAll('.tl-pt').length >= 4`);
    assert.equal(await run(`document.querySelectorAll('.tl [data-tl-sum]').length`), 0);
    assert.equal(await run(over), false);
    // The table: every cell of a row starts on one line, and what stays in sight as the row scrolls past keeps off the head
    await run(`document.querySelector('[data-tl-view="table"]').click()`);
    await waitForTrue(send, sessionId, `[...document.querySelectorAll('#history .cc-log tbody tr')].some((r) => r.offsetHeight)`);
    const starts = await run(`[...document.querySelectorAll('#history .cc-log tbody tr')].filter((r) => r.offsetHeight).map((r) => { const at = [...r.cells].filter((c) => c.offsetWidth).map((c) => {
      const w = document.createTreeWalker(c, 4); let n, b = null; while (!b && (n = w.nextNode())) if (n.data.trim() && n.parentElement.offsetParent) { const q = document.createRange(); q.selectNodeContents(n); b = q.getClientRects()[0]; }
      b = b || c.querySelector('svg')?.getBoundingClientRect(); return b ? b.top + b.height / 2 : null; }).filter((x) => x != null); return Math.round(Math.max(...at) - Math.min(...at)); })`);
    assert.ok(starts.length && starts.every((d) => d <= 1), JSON.stringify(starts));
    const stuck = await run(`(() => { const s = document.querySelector('#history .cc-log-stick'), head = document.querySelector('#history .cc-log thead'); return Math.round(parseFloat(getComputedStyle(s).top) - parseFloat(getComputedStyle(head.querySelector('th')).top) - head.offsetHeight); })()`);
    assert.equal(stuck, 12, 'a cell\'s own padding under the head');
    // A component made in Figma is a row on the day it was made, by who made it
    assert.deepEqual(await run(`[...document.querySelectorAll('#history .cc-log tbody tr')].filter((r) => r.querySelector('.cc-log-act')?.textContent.trim() === 'Created').map((r) => [r.querySelector('.cc-log-act').textContent.trim(), r.querySelector('.cc-log-who').textContent.trim(), r.dataset.aff])`), [['Created', 'Design', `|${first}|`]]);
    // Pointed at, a row is one band from the date to the arrow at its own height, over the cells several rows share too
    const band = await run(`(() => { const lead = [...document.querySelectorAll('#history .cc-log tbody tr')].find((r) => r.querySelector('td[rowspan]') && r.offsetWidth) || document.querySelector('#history .cc-log tbody tr.cc-row-open');
      const row = lead.querySelector('td[rowspan]') ? lead.nextElementSibling : lead; row.scrollIntoView({ block: 'center' });
      const b = row.getBoundingClientRect(), t = lead.closest('table').getBoundingClientRect(), f = getComputedStyle(row.querySelector('.tl-go'), '::before');
      return { shared: row !== lead, wide: Math.abs(parseFloat(f.width) - t.width) <= 1, tall: Math.abs(parseFloat(f.height) - b.height) <= 1,
        points: [...lead.cells].filter((c) => c.offsetWidth).every((c) => { const q = c.getBoundingClientRect(); const e = document.elementFromPoint(q.left + q.width / 2, b.bottom - 4); return !!e && e.closest('tr') === row; }) }; })()`);
    assert.deepEqual({ wide: band.wide, tall: band.tall, points: band.points }, { wide: true, tall: true, points: true }, JSON.stringify(band));
    assert.deepEqual(errors, []);
    close();
  } finally { c.kill(); }
});
