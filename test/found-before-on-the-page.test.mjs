// Faults once found on real systems, seen on the page as a person sees it: an icon left out for its name, a main colour
// that changed token with the mode, a small component under the stage's tools, an import line one letter wide on a
// phone, and a preview that kept its old size and place after a zoom. One project, one page, read once.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, appendFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { fixtureProject, bareEnv, budget } from './helpers.mjs';
import { findChrome, launchChrome, connectCDP, openPage, waitForTrue } from '../lib/cdp.mjs';
import { inCode } from '../lib/markup-blocks.mjs';

const ENGINE = join(fileURLToPath(new URL('.', import.meta.url)), '..');
const CHROME = findChrome({ playwright: true });

function shelfProject() {
  const dir = fixtureProject(join(ENGINE, 'test', 'fixtures', 'demo-ds'), 'cc-found-');
  const edit = (p, fn) => writeFileSync(join(dir, p), fn(readFileSync(join(dir, p), 'utf8')));
  const json = (p, fn) => edit(p, (s) => { const j = JSON.parse(s); fn(j); return JSON.stringify(j, null, 2); });
  // A dot 24px wide, and a tag that is its words and nothing else, so its width is theirs.
  json('src/figma-component-props.snapshot.json', (p) => {
    p.dot = { nodeId: '41:1', properties: {}, annotations: [] };
    p.tileTag = { nodeId: '41:2', properties: { 'label#41:0': { type: 'TEXT', defaultValue: 'New' }, roomy: { type: 'BOOLEAN', defaultValue: false } }, annotations: [] };
  });
  json('ds-config.json', (c) => {
    c.componentFiles.dot = 'src/components/Dot.jsx'; c.componentFiles.tileTag = 'src/components/TileTag.jsx';
    c.controlCenter = { ...c.controlCenter, iconSource: 'src/icons.svg', importFrom: '@acme/shelves-and-tiles-for-every-product-we-make/{path}' };
  });
  edit('structure-contract.mjs', (s) => s.replace("  field: { main: '.tp-field' },\n", "  field: { main: '.tp-field' },\n  dot: { main: '.tp-dot' },\n  tileTag: { main: '.tp-tile-tag' },\n"));
  writeFileSync(join(dir, 'src', 'components', 'Dot.jsx'), 'export function Dot() {\n  return <span className="tp-dot" />;\n}\n');
  writeFileSync(join(dir, 'src', 'components', 'TileTag.jsx'), "export function TileTag({ label = 'New', roomy = false }) {\n  const cls = ['tp-tile-tag', roomy && 'tp-tile-tag--roomy'].filter(Boolean).join(' ');\n  return <span className={cls}>{label}</span>;\n}\n");
  edit('apps/gallery/ui.html', (s) => s.replace('</main>', '  <span class="tp-dot"></span>\n  <span class="tp-tile-tag">New</span>\n</main>'));
  appendFileSync(join(dir, 'src', 'theme.css'), '\n.tp-dot { display: inline-block; width: 24px; height: 24px; border-radius: 12px; background: var(--button-background); }\n.tp-tile-tag { display: inline-block; white-space: nowrap; height: 24px; background: var(--chip-background); color: var(--chip-text); font-size: 12px; line-height: 24px; }\n.tp-tile-tag.tp-tile-tag--roomy { padding: 0 20px; }\n');
  // The components' own primary is a blue in Light and a neutral in Dark, where the tag's colours are louder.
  const colours = { 'dot/primary/background/color': ['#1f5fd6', '#e6e8ec'], 'tileTag/primary/background/color': ['#33363b', '#ff2d87'], 'tileTag/accent/color': ['#3a3d42', '#ff5a1f'] };
  json('src/figma-vars.snapshot.json', (v) => { for (const [name, [light, dark]] of Object.entries(colours)) { v.color.light[name] = light; v.color.dark[name] = dark; } });
  const rule = (i) => Object.entries(colours).map(([n, v]) => `--${n.replace(/\/color$/, '').replaceAll('/', '-')}: ${v[i]};`).join(' ');
  appendFileSync(join(dir, 'src', 'theme.css'), `\n:root { ${rule(0)} }\n:root[data-theme="dark"] { ${rule(1)} }\n.tp-dot { background: var(--dot-primary-background); }\n.tp-tile-tag { background: var(--tileTag-primary-background); outline-color: var(--tileTag-accent); }\n`);
  const symbol = (id, w, h) => `<symbol id="${id}" viewBox="0 0 ${w} ${h}"><path d="M2 2h${w - 4}v${h - 4}H2z"/></symbol>`;
  writeFileSync(join(dir, 'src', 'icons.svg'), `<svg xmlns="http://www.w3.org/2000/svg">${symbol('shelf-pin', 24, 24)}${symbol('tile-open', 24, 24)}${symbol('shelf-marker', 32, 40)}${symbol('logo-acme', 24, 24)}</svg>`);
  return dir;
}

test('the faults once found on the page stay gone', { skip: CHROME && typeof WebSocket !== 'undefined' ? false : 'no Chrome available', timeout: budget(300000) }, async (t) => {
  const dir = shelfProject();
  const r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center', '--no-a11y-bake'], { cwd: dir, encoding: 'utf8', timeout: budget(250000), env: { ...bareEnv(), NO_COLOR: '1' } });   // built without Chrome: only the page itself is drawn here
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const browser = await launchChrome(CHROME, { tmpPrefix: 'cc-found-' });
  const { send, close } = await connectCDP(browser.wsUrl);
  try {
    const { sessionId } = await openPage(send, pathToFileURL(join(dir, '.design-system-engine-out', 'control-center', 'index.html')).href + '#iconography');
    const run = async (expression) => { const a = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId); assert.ok(!a.exceptionDetails, JSON.stringify(a.exceptionDetails)); return a.result.value; };
    const until = async (e) => assert.equal(await waitForTrue(send, sessionId, e, { attempts: 400, intervalMs: 50 }), true, `never so: ${e}`);
    const size = (width, height = 900) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 600 }, sessionId);
    await size(1280);
    const box = (sel) => `(() => { const r = document.querySelector(${inCode(sel)}).getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }; })()`;
    // Once it is on the screen: the page puts a place back in the frame it draws, so read before that it is not there yet.
    const drawn = () => run('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))');
    const open = async (name) => { await run(`location.hash = '#c-${name}'`); await until(`(document.querySelector('#c-${name} .pg-preview > *') || { getBoundingClientRect: () => ({ width: 0 }) }).getBoundingClientRect().width > 0 && !!document.querySelector('#c-${name} .pg-stage-tools [data-zoom], #c-${name} [data-zoom="1"]')`); };

    await t.test('an icon named for a place on a map is an icon; a pin drawn taller than wide and a logo are not', async () => {
      await until(`document.querySelectorAll('#iconography use').length > 0`);
      assert.deepEqual(await run(`[...new Set([...document.querySelectorAll('#iconography use')].map((u) => u.getAttribute('href')))]`), ['#shelf-pin', '#tile-open']);
    });

    await t.test('the main colour is the same token in every mode, whichever colour is louder there', async () => {
      const hero = `((document.querySelector('.cc-bk-tile--hero .cc-bk-tile-foot') || {}).textContent || '')`;
      await run(`location.hash = '#identity'`);
      await until(`/#1F5FD6/.test(${hero})`);
      const light = await run('CC_TK.main()');
      // The page follows the device's own setting until a mode is picked by hand.
      const mode = (value) => send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value }] }, sessionId);
      await mode('dark');
      await until(`document.documentElement.getAttribute('data-theme') === 'dark' && /#(E6E8EC|FF2D87|FF5A1F)/.test(${hero})`);
      const dark = { main: await run('CC_TK.main()'), hero: await run(hero) };
      await mode('light');
      assert.equal(light, '--dot-primary-background');
      assert.equal(dark.main, light, 'the same token, only its value changes');
      assert.match(dark.hero, /#E6E8EC/);
    });

    await t.test('a component 24px wide stands clear of the stage\'s tools, drawn live or by its story', async () => {
      await open('dot');
      const at = async (sel, width) => {
        const k = await run(box(sel)), tools = await run(box('#c-dot .pg-stage-bar--tools'));
        assert.ok(tools.width > 0 && tools.height > 0, 'the tools are shown');
        assert.ok(Math.abs(k.width - 24) < 1, `24px wide: ${JSON.stringify(k)}`);
        assert.ok(k.left >= tools.right || k.top >= tools.bottom, `${sel} at ${width}px stands on the tools: ${JSON.stringify({ k, tools })}`);
      };
      for (const width of [1280, 1040, 375]) { await size(width); await drawn(); await at('#c-dot .pg-preview > *', width); }
      await size(1280);
      // As a story's stage holds it: what stands in the stage in the live one's place.
      await run(`(() => { const p = document.querySelector('#c-dot .pg-preview'), s = document.createElement('div'); s.className = 'pg-story'; s.appendChild(p.firstElementChild.cloneNode(true)); p.hidden = true; p.after(s); })()`);
      await at('#c-dot .pg-story > *', 1280);
      await run(`(() => { document.querySelector('#c-dot .pg-story').remove(); document.querySelector('#c-dot .pg-preview').hidden = false; })()`);
    });

    await t.test('after a zoom, new words give the component their own width, where it stood', async () => {
      // The list of every variant is drawn on the stage itself when the page is idle: held here, to come when it may do harm.
      await run(`(() => { const idle = window.requestIdleCallback.bind(window); window.__list = []; window.requestIdleCallback = (fn, o) => fn.name === 'vListIdle' ? window.__list.push(fn) : idle(fn, o); })()`);
      await open('tileTag');
      const kid = '#c-tileTag .pg-preview > *', zoom = (d) => run(`document.querySelector('#c-tileTag [data-zoom="${d}"]').click()`);
      const state = `(() => { const p = document.querySelector('#c-tileTag .pg-preview'), k = p.firstElementChild, r = k.getBoundingClientRect(), s = p.getBoundingClientRect(); return { words: k.textContent, width: r.width, kept: parseFloat(p.style.getPropertyValue('--pg-zoom-w')), left: r.left - s.left, top: r.top - s.top }; })()`;
      await zoom(1); await zoom(1);
      // Moved a little, as a person moves it to look closer.
      const move = () => run(`(() => { const p = document.querySelector('#c-tileTag .pg-preview'); p.scrollLeft = 20; p.scrollTop = 15; })()`);
      await move();
      const before = await run(state);
      assert.equal(await run('window.__list.length'), 1, 'the list is still to come');
      await run('window.__list.pop()()');
      await drawn();
      assert.deepEqual(await run(state), before, 'the list drawn meanwhile leaves the component where it was');
      assert.ok(before.kept > 0 && before.width > before.kept * 1.2, `zoomed in: ${JSON.stringify(before)}`);
      await run(`(() => { const i = document.querySelector('#c-tileTag input[aria-label="label"]'); i.value = 'New this week'; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); })()`);
      await until(`${state}.words === 'New this week'`);
      await drawn();
      const after = await run(state), scale = before.width / before.kept;
      assert.ok(Math.abs(after.width - after.kept * scale) < 1.5, `as large as before: ${JSON.stringify({ before, after })}`);
      assert.ok(Math.abs(after.left - before.left) < 2 && Math.abs(after.top - before.top) < 2, `in the same place: ${JSON.stringify({ before, after })}`);
      await zoom(-1); await zoom(-1);
      const own = (await run(state)).width;
      assert.ok(own > before.kept + 10 && Math.abs(after.kept - own) <= 1, `its own width: ${after.kept} while zoomed, ${own} at 100%`);
      // The same when a choice draws it again: this one gives it 20px more on each side.
      await zoom(1); await zoom(1); await move();
      const bare = await run(state);
      await run(`document.querySelector('#c-tileTag .pg-switch[aria-label="roomy"], #c-tileTag [role="switch"][aria-label="roomy"], #c-tileTag input[aria-label="roomy"]').click()`);
      await until(`!!document.querySelector('#c-tileTag .pg-preview .tp-tile-tag--roomy')`);
      await drawn();
      const roomy = await run(state);
      assert.ok(Math.abs(roomy.kept - bare.kept - 40) <= 1, `40px wider: ${JSON.stringify({ bare, roomy })}`);
      assert.ok(Math.abs(roomy.left - bare.left) < 2 && Math.abs(roomy.top - bare.top) < 2, `in the same place: ${JSON.stringify({ bare, roomy })}`);
      await zoom(-1); await zoom(-1);
    });

    await t.test('on a phone the line that brings a component in has whole words on each row', async () => {
      await open('tileTag');
      await size(375, 800);
      await run(`[...document.querySelectorAll('#c-tileTag .cc-tab')].find((b) => b.textContent.trim() === 'Build').click()`);
      await until(`[...document.querySelectorAll('[data-pick="api"]')].some((b) => b.getClientRects().length)`);
      await run(`[...document.querySelectorAll('[data-pick="api"]')].find((b) => b.getClientRects().length).click()`);
      const code = '#c-tileTag .pg-code-import .pg-import code';
      await until(`${box(code)}.width > 0`);
      const line = await run(`(() => { const c = document.querySelector(${inCode(code)}), g = document.createRange(); g.selectNodeContents(c); return { words: c.textContent, rows: new Set([...g.getClientRects()].map((r) => Math.round(r.top))).size, width: c.getBoundingClientRect().width }; })()`);
      assert.match(line.words, /@acme\/shelves-and-tiles-for-every-product-we-make/);
      assert.ok(line.rows <= 3 && line.width > 200, JSON.stringify(line));
    });
  } finally { close(); browser.kill(); }
});
