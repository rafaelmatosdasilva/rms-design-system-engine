// Every number field of the theme editor and of Edit value is stepped by its own buttons: a real click in the middle of
// −, of + and of the reset arrow lands on that button and moves the value one step, then back. On 28 December 2026 a
// size set per breakpoint could go up and never down: its number, wider than its place, lay over the − and took its
// clicks. A button pressed by script hides that, so the pointer is moved here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { fixtureProject, budget } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const MARK = '<script type="application/json" id="cc-theme-editor-data">';

test('in every number field, a click on −, + and the reset arrow reaches that button', { timeout: budget(420000) }, async (t) => {
  const { findChrome, launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED } = await import('../lib/cdp.mjs');
  const chromePath = findChrome({ playwright: true });
  if (!chromePath || typeof WebSocket === 'undefined') { t.skip('no Chrome'); return; }
  const dir = fixtureProject(join(ENGINE, 'test', 'fixtures', 'demo-ds'), 'num-fields-');
  const built = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center', '--no-a11y-bake'], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  assert.equal(built.status, 0, built.stdout + built.stderr);
  const page = join(dir, '.design-system-engine-out', 'control-center', 'index.html'), html = readFileSync(page, 'utf8');
  // This system has one value a size: one of its gaps is given a value per breakpoint, as Figma and the code would say it.
  const sizes = ['Phone', 'Tablet', 'Laptop', 'Desktop'], px = ['4px', '6px', '8px', '10px'];
  const css = sizes.map((s, i) => `[data-size="${s.toLowerCase()}"] { --gap-s: ${px[i]}; }`).join(' ');
  const give = `CC.axes.push({ attr: 'data-size', label: 'Size', colour: false, values: ${JSON.stringify(sizes.map((label) => ({ label, value: label.toLowerCase() })))} }); CC.allVars.forEach((v) => { if (v.var === '--gap-s') { v.modes = ${JSON.stringify(sizes)}; v.values = ${JSON.stringify(px)}; } });`;
  writeFileSync(page, html.replace(MARK, () => `<style>${css}</style><script>${give}</script>` + MARK));

  const c = await launchChrome(chromePath);
  try {
    const { send, close } = await connectCDP(c.wsUrl);
    const { sessionId } = await openPage(send, `file://${page}#themes`);
    await waitForTrue(send, sessionId, FILE_PAGE_LOADED);
    const run = async (expression) => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId); assert.ok(!r.exceptionDetails, r.exceptionDetails?.exception?.description); return r.result.value; };
    const until = async (expr) => { const end = Date.now() + budget(30000); let x; while (Date.now() < end) { x = await run(expr); if (x) return x; await new Promise((r) => setTimeout(r, 100)); } assert.fail(`never ready: ${expr}`); };
    // The field at a place in the panel, found again each time: a step may draw its row again.
    const F = (p, i) => `[...document.querySelectorAll('${p} .cc-ts-num')].filter((b) => b.offsetWidth)[${i}]`;
    const BTN = { '-': '[data-step="-1"]', '+': '[data-step="1"]', reset: '.cc-ts-auto' };
    const look = (p, i, b) => run(`(() => { const f = ${F(p, i)}, n = f.querySelector('input[type="number"]'), b = f.querySelector('${BTN[b]}'); if (!b || !b.offsetWidth) return null; b.scrollIntoView({ block: 'center', behavior: 'instant' }); const r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, h = document.elementFromPoint(x, y), o = [...f.querySelectorAll('button')].filter((k) => k !== b && k.offsetWidth).some((k) => { const q = k.getBoundingClientRect(); return q.left < r.right - 0.5 && r.left < q.right - 0.5; }), box = f.getBoundingClientRect(); return { x, y, hit: b.contains(h) ? '' : (h && h.outerHTML.slice(0, 120)) || 'nothing at ' + [x, y, innerWidth, innerHeight].map(Math.round), over: o, out: r.left < box.left - 0.5 || r.right > box.right + 0.5, value: n.value, by: +(n.dataset.by || n.step || 1), min: n.min, name: n.getAttribute('aria-label') }; })()`);
    // A level slides in as it opens: a field is measured once nothing in the page is moving and it is where it was a frame ago.
    const still = (p, i) => until(`new Promise((done) => { const at = () => { const r = ${F(p, i)}?.getBoundingClientRect(); return r && [r.left, r.top, r.width].join(); }, was = at(); requestAnimationFrame(() => requestAnimationFrame(() => done(!!was && was === at() && document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity)))); })`);
    const press = async (p, i, b, where) => { await look(p, i, b); await still(p, i); const at = await look(p, i, b); assert.ok(at, `${where}: the ${b} button is in view`); assert.equal(at.hit, '', `${where}, ${at.name}: a click on ${b} lands on something else`); assert.ok(!at.over && !at.out, `${where}, ${at.name}: ${b} keeps a place of its own, inside the field`); for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: at.x, y: at.y, button: 'left', clickCount: 1 }, sessionId); return at; };
    const value = (p, i) => run(`+(${F(p, i)}).querySelector('input[type="number"]').value`);
    // A reset draws its row again a moment later: the value is read once it is the one asked for, or its last one after a wait.
    const comes = async (p, i, want) => { const end = Date.now() + budget(5000); let x = null; while (Date.now() < end) { x = await value(p, i).catch(() => null); if (x !== null && near(x, want)) return x; await new Promise((r) => setTimeout(r, 50)); } return x; };
    const near = (a, b) => Math.abs(a - b) < 0.0011;
    let seen = 0, resets = 0; const kinds = new Set();
    const every = async (p, where) => {
      await until(`document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity)`);
      const n = await run(`[...document.querySelectorAll('${p} .cc-ts-num')].filter((b) => b.offsetWidth).length`);
      for (let i = 0; i < n; i++) {
        seen++; kinds.add(await run(`${F(p, i)}.classList.contains('cc-ts-bp') ? 'per breakpoint' : 'one value'`));
        const from = await press(p, i, '+', where), was = +from.value; let now = await comes(p, i, was + from.by);
        assert.ok(near(now, was + from.by), `${where}, ${from.name}: + goes one step up, ${was} to ${now}`);
        if (await look(p, i, '-')) { await press(p, i, '-', where); now = await comes(p, i, was); assert.ok(near(now, was), `${where}, ${from.name}: − goes one step down, back to ${was}, not ${now}`); }
        await press(p, i, '+', where);
        const back = await look(p, i, 'reset'); if (back) { resets++; await press(p, i, 'reset', where); now = await comes(p, i, was); assert.ok(near(now, was), `${where}, ${from.name}: the arrow goes back to ${was}, not ${now}`); }
        else await press(p, i, '-', where);
      }
    };
    for (const width of [1600, 390]) {
      await send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false }, sessionId);
      const P = '#cc-theme-panel', W = `at ${width}px`;
      await until(`!!window.CC?.themes`); await run(`CC.themes.make('scratch', document.body)`);
      await until(`document.querySelector('${P}')?.classList.contains('is-open') && !!document.querySelector('${P} .cc-ts-num .cc-ts-step-btn')?.offsetWidth && document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity)`);
      await every(P, `${W}, Basics`);
      await run(`document.querySelector('${P} [data-te-view="all"]').click()`); await until(`!!document.querySelector('${P} .cc-te-tg')`);
      for (const g of await run(`[...document.querySelectorAll('${P} .cc-te-tg')].map((x) => x.dataset.g)`)) {
        await run(`document.querySelector('${P} .cc-te-tg[data-g=${JSON.stringify(g)}]').click()`); await until(`!!document.querySelector('${P} [data-tok-done]')`);
        await every(P, `${W}, Tokens, ${g}`);
        await run(`document.querySelector('${P} [data-tok-done]').click()`); await until(`!!document.querySelector('${P} .cc-te-tg')`);
      }
      await run(`document.querySelector('${P} [data-te-view="comp"]').click()`); await until(`document.querySelector('${P} [data-te-view="comp"]').getAttribute('aria-selected') === 'true' && !!document.querySelector('${P} [data-te-comp], ${P} [data-te-group], ${P} .cc-empty')`);
      for (const g of await run(`[...document.querySelectorAll('${P} [data-te-comp]')].map((x) => x.dataset.teComp)`)) {
        await run(`document.querySelector('${P} [data-te-comp=${JSON.stringify(g)}]').click()`); await until(`!!document.querySelector('${P} [data-tok-done]')`);
        await every(P, `${W}, Components, ${g}`);
        await run(`document.querySelector('${P} [data-tok-done]').click()`); await until(`!!document.querySelector('${P} [data-te-comp]')`);
      }
      await run(`document.querySelector('${P} .cc-ts-actions [data-ts="cancel"]').click()`); await until(`!document.querySelector('${P}').classList.contains('is-open')`);
      // Edit value, on a token with one value and on the one with a value per breakpoint.
      const E = '#cc-whatif-panel';
      for (const name of ['gap/s', 'radii/button']) {
        await run(`location.hash = '#tokens?panel=' + encodeURIComponent('tke:${name}')`);
        await until(`document.querySelector('${E}')?.classList.contains('is-open') && !!document.querySelector('${E} .cc-ts-num')?.offsetWidth && document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity)`);
        await every(E, `${W}, Edit value, ${name}`);
        await run(`document.querySelector('${E} .cc-panel-close, ${E} [data-panel-close], ${E} [aria-label^="Close"]').click()`); await until(`!document.querySelector('${E}')?.classList.contains('is-open')`);
      }
      await run(`location.hash = '#themes'`);
    }
    assert.deepEqual([...kinds].sort(), ['one value', 'per breakpoint'], 'both kinds of field were met');
    assert.ok(seen > 20 && resets > 4, `fields met: ${seen}, with a reset arrow: ${resets}`);
    close();
  } finally { c.kill(); }
});
