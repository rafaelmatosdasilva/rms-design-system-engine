// The address says the theme on screen, always and only once: on 28 December 2026 an old link's ?brand=retro stayed beside
// the ?theme=classic chosen after it. Whatever address the page opens at, whichever theme is then chosen and in whichever
// mode, four things agree: the address, the choice at the top, the theme the page is drawn in and, after a reload, going
// back and another page, all of them again. Once in a system with no themes of its own, once in one with. Invented names only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { systemSlug } from '../lib/theme-editor.mjs';
import { fixtureProject, budget, tempDir, inPage } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const HASH = '#tokens?view=map&token=gap/s&modifier=all';   // the page's own part, which no choice of a theme touches

for (const own of [false, true]) test(`the address says the theme on screen, ${own ? 'beside the system\'s own themes' : 'in a system with none of its own'}`, { timeout: budget(420000) }, async (t) => {
  const { findChrome, launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED } = await import('../lib/cdp.mjs');
  const chromePath = findChrome({ playwright: true });
  if (!chromePath || typeof WebSocket === 'undefined') { t.skip('no Chrome'); return; }
  const dir = fixtureProject(join(ENGINE, 'test', 'fixtures', 'demo-ds'), 'address-'), at = join(dir, 'ds-config.json'), cfg = JSON.parse(readFileSync(at, 'utf8')), themes = tempDir('address-themes-');
  const made = (id, name, base = '') => writeFileSync(join(themes, systemSlug(cfg), `${name}.theme.json`), JSON.stringify({ id, v: 6, name, base, changed: '2026-11-01T00:00:00.000Z', css: `html[data-ts-theme="${id}"][data-ts-theme] { --gap-s: 5px; }` }));
  mkdirSync(join(themes, systemSlug(cfg)), { recursive: true });
  made('tsretro', 'Retro'); made('tsclassic', 'Classic'); if (own) made('tsdusk', 'Dusk', 'harbor');
  if (own) { writeFileSync(join(dir, 'Harbor.css'), ':root {\n  --gap-s: 6px;\n}\n'); writeFileSync(join(dir, 'Reef.css'), ':root {\n  --gap-s: 7px;\n}\n'); }
  writeFileSync(at, JSON.stringify({ ...cfg, controlCenter: { ...(cfg.controlCenter ?? {}), themes }, ...(own ? { brands: { css: ['Harbor.css', 'Reef.css'] } } : {}) }));
  for (const a of [...(own ? [['--brands-css']] : []), ['--control-center', '--no-a11y-bake']]) { const r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), ...a], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } }); assert.equal(r.status, 0, r.stdout + r.stderr); }
  const page = `file://${join(dir, '.design-system-engine-out', 'control-center', 'index.html')}`;
  // Each choice in the menu: its value there, what the address then says, the theme made here and the system's own drawn.
  const CHOICES = { Standard: ['', '', null, null], Retro: ['ts:tsretro', '?theme=retro', 'tsretro', null], Classic: ['ts:tsclassic', '?theme=classic', 'tsclassic', null],
    ...(own ? { Harbor: ['harbor', '?brand=harbor', null, 'harbor'], Reef: ['reef', '?brand=reef', null, 'reef'], Dusk: ['ts:tsdusk', '?brand=harbor&theme=dusk', 'tsdusk', 'harbor'] } : {}) };
  const c = await launchChrome(chromePath);
  try {
    const { send, close } = await connectCDP(c.wsUrl);
    const { sessionId } = await openPage(send, 'about:blank');
    const run = async (expression) => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId); assert.ok(!r.exceptionDetails, r.exceptionDetails?.exception?.description); return r.result.value; };
    const until = async (expr) => { const end = Date.now() + budget(30000); let x; while (Date.now() < end) { x = await run(expr).catch(() => null); if (x) return x; await new Promise((r) => setTimeout(r, 50)); } assert.fail(`never ready: ${expr}`); };
    const ready = `!!window.CC?.themes && !!document.querySelector('#cc-theme-trigger .cc-dd-value')?.textContent`;
    // A document of its own each time: only what the last one kept in this browser is shared, and it is taken out when asked.
    let n = 0;
    const open = async (search, { fresh = true } = {}) => { if (fresh) await run(`try { localStorage.clear(); } catch {}`).catch(() => {}); await run(`window._left = 1`); await send('Page.navigate', { url: `${page}${search}${HASH}` }, sessionId); if (await run(`!!window._left`).catch(() => false)) await send('Page.reload', {}, sessionId); await waitForTrue(send, sessionId, FILE_PAGE_LOADED, { tolerateErrors: true }); await until(`!window._left && ${ready}`); n++; };
    const says = () => run(`({ search: location.search, hash: location.hash, choice: document.querySelector('#cc-theme-trigger .cc-dd-value').textContent, picked: CC.brandChoice.select.value, made: document.documentElement.getAttribute('data-ts-theme'), own: document.documentElement.getAttribute('data-brand') })`);
    const agree = async (name, where, hash = HASH) => { const [picked, search, madeId, brand] = CHOICES[name], g = await says(); assert.deepEqual({ search: g.search, picked: g.picked, made: g.made, own: g.own }, { search, picked, made: madeId, own: brand }, `${where}: ${name}`); assert.equal(g.choice, await run(`[...CC.brandChoice.select.options].find((o) => o.value === ${inPage(picked)}).dataset.full || [...CC.brandChoice.select.options].find((o) => o.value === ${inPage(picked)}).textContent`), `${where}: the choice at the top`); if (hash !== null) assert.equal(decodeURIComponent(g.hash), hash, `${where}: the rest of the address stays`); };

    // What a link opens on, and what its address becomes, with no entry added to the history.
    await open(''); await agree('Standard', 'a clean address');
    const LINKS = [['?brand=retro', 'Retro'], ['?theme=retro', 'Retro'], ['?brand=Retro', 'Retro'], ['?brand=retro&theme=classic', 'Classic'], ['?brand=default', 'Standard'], ['?brand=default&theme=classic', 'Classic'], ['?brand=nothing', 'Standard'], ['?theme=nothing', 'Standard'], ['?brand=nothing&theme=nobody', 'Standard'],
      ...(own ? [['?brand=reef', 'Reef'], ['?theme=reef', 'Reef'], ['?brand=reef&theme=dusk', 'Dusk'], ['?brand=reef&theme=classic', 'Classic'], ['?brand=harbor&theme=nothing', 'Harbor'], ['?brand=harbor&theme=reef', 'Reef'], ['?theme=dusk', 'Dusk']] : [])];
    for (const [link, name] of LINKS) { const was = await run('history.length'); await open(link); await agree(name, `a link with ${link}`); assert.ok(await run('history.length') <= was + 1, `${link}: rewritten in place`); }
    // A name nobody has opens the system's own look, and a reload keeps it whatever was chosen here before.
    await open('?theme=classic'); await open('?theme=nothing', { fresh: false }); await agree('Standard', 'an unknown name after Classic');
    await send('Page.reload', {}, sessionId); await waitForTrue(send, sessionId, FILE_PAGE_LOADED, { tolerateErrors: true }); await until(ready); await agree('Standard', 'and reloaded');

    // Chosen from the menu, in each mode, from each start.
    const choose = async (picked, mode) => { await run(`document.getElementById('cc-theme-trigger').getAttribute('aria-expanded') === 'true' || document.getElementById('cc-theme-trigger').click()`); await until(`document.getElementById('cc-theme-trigger').getAttribute('aria-expanded') === 'true' && !document.getElementById('cc-theme-menu').hidden`);
      if (picked !== null) await run(`document.querySelector('#cc-tm-tree .cc-tm-row[data-v="${picked}"]').click()`);
      await run(`[...document.querySelectorAll('#cc-theme-menu [role="menuitemradio"], #cc-theme-menu [role="option"], #cc-theme-menu [role="radio"]')].find((x) => x.textContent.trim() === '${mode}').click()`);
      await until(`document.documentElement.getAttribute('data-theme') === '${mode.toLowerCase()}' || (${mode === 'Light'} && !document.documentElement.hasAttribute('data-theme'))`); };
    for (const start of ['', '?brand=retro', '?brand=retro&theme=classic']) for (const [name, [picked]] of Object.entries(CHOICES)) {
      await open(start);
      for (const mode of ['Dark', 'Light']) { await choose(picked, mode); await agree(name, `from "${start}", chosen in ${mode}`); }
      if (start !== '?brand=retro&theme=classic') continue;   // the way round the pages once for each theme, from the address two names were left in
      // Another page, back to where it was, forward again: the theme on screen stays, and each address says it.
      await run(`location.hash = '#themes'`); await until(`!!document.getElementById('themes').getClientRects().length`); await agree(name, 'on another page', '#themes');
      const other = name === 'Classic' ? 'Retro' : 'Classic';
      await choose(CHOICES[other][0], 'Light'); await agree(other, 'chosen there', '#themes');
      await run(`new Promise((r) => { addEventListener('popstate', () => setTimeout(r, 50), { once: true }); history.back(); })`); await agree(other, 'gone back');
      await run(`new Promise((r) => { addEventListener('popstate', () => setTimeout(r, 50), { once: true }); history.forward(); })`); await agree(other, 'and forward', '#themes');
      await choose(picked, 'Light'); await agree(name, 'chosen again', '#themes');
      await run(`window._left = 1`); await send('Page.reload', {}, sessionId); await waitForTrue(send, sessionId, FILE_PAGE_LOADED, { tolerateErrors: true }); await until(`!window._left && ${ready}`); await agree(name, `from "${start}", reloaded`, '#themes');
    }
    // A link copied from one browser to another, with another theme in use there.
    for (const [name, [, search]] of Object.entries(CHOICES)) if (search) { await open('?theme=classic'); await open(search, { fresh: false }); await agree(name, 'a copied link'); }
    close();
  } finally { c.kill(); }
});
