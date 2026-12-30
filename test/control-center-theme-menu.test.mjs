// The control center's own light and dark, and the colour modes of the system it shows: two things that never touch each
// other. The control center has its button on every page whatever modes the system has, and pressing it leaves what is drawn
// from the system as it was. The system's modes are in the theme menu, on the pages that draw the system, and picking one leaves every
// colour of the control center as it was.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { fixtureProject, budget, inPage } from './helpers.mjs';
import { findChrome, launchChrome, connectCDP, openPage, waitForTrue } from '../lib/cdp.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const CHROME = findChrome({ playwright: true });
const skip = CHROME && typeof WebSocket !== 'undefined' ? false : 'no Chrome available';

// The demo system with other colour modes: [name, cssSelector, its page background, its CSS selector].
function themed(modes, collection, extra = '') {
  const dir = fixtureProject(join(ENGINE, 'test', 'fixtures', 'demo-ds'), 'cc-theme-menu-');
  const key = (n) => n.toLowerCase().replace(/ /g, '-'), at = (p) => join(dir, p), json = (p, fn) => writeFileSync(at(p), JSON.stringify(fn(JSON.parse(readFileSync(at(p), 'utf8')))));
  json('ds-config.json', (c) => ({ ...c, figma: { ...c.figma, colorCollection: collection, modes: modes.map(([name, cssSelector]) => ({ name, snapshotKey: key(name), cssSelector })) } }));
  json('src/figma-vars.snapshot.json', (v) => { const { light } = v.color; delete v._modeOrder; delete v.figmaTokens; return { ...v, color: Object.fromEntries(modes.map(([n, , bg]) => [key(n), { ...light, 'app-background': bg }])) }; });
  appendFileSync(at('src/theme.css'), modes.map(([, , bg, sel]) => `\n${sel} { --app-background: ${bg}; }`).join('') + '\n' + extra);
  const r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center', '--no-a11y-bake'], { cwd: dir, encoding: 'utf8', timeout: budget(250000), env: { ...process.env, NO_COLOR: '1' } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  return pathToFileURL(join(dir, '.design-system-engine-out', 'control-center', 'index.html')).href;
}

async function withPage(url, scheme, fn) {
  const browser = await launchChrome(CHROME, { tmpPrefix: 'cc-theme-menu-' });
  const { send, close } = await connectCDP(browser.wsUrl);
  try {
    const { sessionId } = await openPage(send, 'about:blank');
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false }, sessionId);
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }] }, sessionId);
    await send('Page.navigate', { url: url + '#status' }, sessionId);
    const until = async (e, attempts = 400) => assert.ok(await waitForTrue(send, sessionId, e, { attempts, intervalMs: 50, tolerateErrors: true }), e);
    const run = async (expression) => { const a = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId); assert.ok(!a.exceptionDetails, JSON.stringify(a.exceptionDetails)); return a.result.value; };
    await until('document.readyState === "complete" && !!document.querySelector(".cc-theme-ctl") && !!document.querySelector("#status thead th") && !!document.querySelector(".cc-rail-mode")');
    await fn({ run, until, go: async (h) => { await run(`location.hash = ${inPage(h)}`); await until(`document.documentElement.classList.contains('cc-top-theme') === ${h !== 'status'}`); },
      pick: async (name) => { await run(`document.querySelector('.cc-theme-ctl .cc-select-trigger').click()`); await run(`[...document.querySelectorAll('.cc-theme-ctl :is([role="option"], [role="treeitem"])')].find((o) => o.textContent === ${inPage(name)}).click()`);
        // Closed by its button, unless it has closed already: pressed again then, it would open.
        await run(`(() => { const b = document.querySelector('.cc-theme-ctl .cc-select-trigger'); if (b.getAttribute('aria-expanded') === 'true') b.click(); })()`); assert.equal(await run(`document.querySelector('.cc-theme-ctl .cc-select-trigger').getAttribute('aria-expanded')`), 'false', `the menu is closed after ${name}`); } });
  } finally { close(); browser.kill(); }
}
const SHOWN = `!!document.querySelector('.cc-theme-ctl').getClientRects().length`;
// The system's mode: its name in the menu, and whether its stages are drawn light or dark. The control center: its scheme and
// the colours of its menu, its page and its words, each as its transition ends: one that ends can start another, so they
// are read once none is left (a slow machine read the button in the colour it has while its menu is open).
const SYSTEM = `[document.querySelector('.cc-theme-ctl .cc-dd-value').textContent, document.documentElement.getAttribute('data-cc-content')]`;
const CHROME_LOOK = `(async () => { for (let n = 0, still = 0; n < 100 && still < 2; n++) { const all = document.getAnimations(); for (const t of all) { try { t.finish(); } catch { t.cancel(); } } still = all.length ? 0 : still + 1; await new Promise((r) => setTimeout(r, 20)); } const c = (s, p) => getComputedStyle(document.querySelector(s))[p]; return [document.documentElement.getAttribute('data-cc-scheme'), c('.cc-sidebar', 'backgroundColor'), c('body', 'backgroundColor'), c('#cc-main', 'backgroundColor'), c('.cc-rail-btn', 'color'), c('.cc-theme-ctl .cc-select-trigger', 'color'), c('.cc-theme-ctl .cc-select-trigger', 'backgroundColor')]; })()`;
const press = `document.querySelector('.cc-rail-mode').click()`, RAIL = `!!(document.querySelector('.cc-rail-mode') || { getClientRects: () => [] }).getClientRects().length`;
const stage = `(() => { const p = document.querySelector('#c-chip .pg-preview'), cs = getComputedStyle(p); return [cs.colorScheme, cs.getPropertyValue('--app-background').trim()]; })()`;

test('a system\'s themes change what is drawn from it and nothing of the control center, whose own light and dark changes nothing of theirs', { skip, timeout: budget(600000) }, async () => {
  const url = themed([['Paper', 'class:t-paper', '#ffffff', '.t-paper'], ['Sand', 'class:t-sand', '#eeeeee', '.t-sand'], ['Slate', 'class:t-slate', '#262626', '.t-slate'], ['Ink', 'class:t-ink', '#111111', '.t-ink']], 'Paper stock',
    'body { color: #161616; }\n.t-ink body, .t-slate body { color: #f4f4f4; }\n');   // the system's own text colour, as its page sets it
  await withPage(url, 'light', async ({ run, until, go, pick }) => {
    assert.equal(await run(SHOWN), false, 'Status draws nothing of the system');
    assert.equal(await run(RAIL), true, 'the control center\'s own light and dark is on every page');
    await go('c-chip'); await until(`!!document.querySelector('#c-chip .pg-preview > *')`);
    assert.equal(await run(SHOWN), true); assert.equal(await run(RAIL), true);
    assert.equal(await run(`document.querySelector('.cc-theme-ctl .cc-dd-label').textContent`), 'Paper stock', 'the team\'s own word for them');
    assert.deepEqual(await run(SYSTEM), ['Paper', 'light']);
    const light = await run(CHROME_LOOK); assert.equal(light[0], 'light');
    for (const [name, scheme, bg] of [['Slate', 'dark', '#262626'], ['Ink', 'dark', '#111111'], ['Sand', 'light', '#eeeeee'], ['Slate', 'dark', '#262626']]) {
      await pick(name);
      assert.deepEqual(await run(SYSTEM), [name, scheme]);
      assert.deepEqual(await run(stage), [scheme, bg], `${name} on its stage`);
      assert.deepEqual(await run(CHROME_LOOK), light, `${name} changes no colour of the control center`);
    }
    // The check in the browser takes the focus to a component as it tries it, and gives it back: the menu a person has open stays.
    await run(`document.querySelector('.cc-theme-ctl .cc-select-trigger').click()`);
    assert.deepEqual(await run(`(() => { const at = document.activeElement, b = document.createElement('button'); document.querySelector('#c-chip .pg-preview').append(b); b.focus(); const away = document.activeElement === b; b.remove(); at.focus(); return [away, document.querySelector('.cc-theme-ctl .cc-select-trigger').getAttribute('aria-expanded')]; })()`), [true, 'true'], 'only a person closes it');
    await run(`document.querySelector('.cc-theme-ctl .cc-select-trigger').click()`);
    await run(press);
    const dark = await run(CHROME_LOOK); assert.equal(dark[0], 'dark'); assert.notEqual(dark[2], light[2]);
    assert.deepEqual([await run(SYSTEM), await run(stage)], [['Slate', 'dark'], ['dark', '#262626']]);
    await pick('Paper');
    assert.deepEqual([await run(SYSTEM), await run(stage), await run(CHROME_LOOK)], [['Paper', 'light'], ['light', '#ffffff'], dark], 'a light theme in a dark control center');
    const inks = `[getComputedStyle(document.querySelector('.cc-layout')).color, getComputedStyle(document.querySelector('.cc-layout')).getPropertyValue('--cc-text').trim(), getComputedStyle(document.querySelector('#c-chip .pg-preview')).color]`;
    const [own, , drawn] = await run(inks);
    assert.equal(drawn, 'rgb(22, 22, 22)', 'what is drawn from the system keeps the system\'s text colour');
    assert.ok(own.match(/[\d.]+/g).slice(0, 3).every((n) => Number(n) > 180 || (/^color/.test(own) && Number(n) > 0.7)), `the page's own words stay light on dark, whatever the system's theme says: ${own}`);
    await pick('Ink'); assert.equal((await run(inks))[2], 'rgb(244, 244, 244)', 'and it follows the theme');
    // The Tokens table is in the theme chosen, not in all of them.
    await go('tokens?view=table'); await until(`!!document.querySelector('.cc-tk-table tr[data-token="app-background"]')`);
    const table = `(() => { const r = document.querySelector('.cc-tk-table tr[data-token="app-background"]'); return [[...r.closest('table').querySelectorAll('thead th')].slice(1, 3).map((e) => e.textContent), [...r.cells].slice(1, 3).map((e) => e.textContent.trim())]; })()`;
    assert.deepEqual(await run(table), [['Ink', 'Other themes'], ['#111111', 'Differs in 3']]);
    await pick('Sand'); assert.deepEqual(await run(table), [['Sand', 'Other themes'], ['#eeeeee', 'Differs in 3']], 'and follows the choice');
    // Modes that are themes are no second choice beside the themes: one list, here and on the Themes page, and a theme made
    // here stands under the one it starts from and is drawn over it.
    const list = `[...document.querySelectorAll('.cc-tm-row')].map((r) => [r.textContent, Number(r.getAttribute('aria-level'))])`, open = `document.querySelector('.cc-theme-ctl .cc-select-trigger').click()`;
    await run(open);
    assert.deepEqual([await run(list), await run(`document.querySelectorAll('.cc-tm-col').length`)], [[['Paper', 1], ['Sand', 1], ['Slate', 1], ['Ink', 1]], 1]);
    await run(open);
    await run(`location.hash = 'themes'`); await until(`document.querySelectorAll('[data-th-row]').length === 4`);
    assert.deepEqual(await run(`CC.brandChoice.one.list.map((v) => v.name)`), ['Paper', 'Sand', 'Slate', 'Ink']);
    await run(`CC.themes.like({ name: 'Ink', key: 'mode:t-ink', base: '' })`); await until(`!!document.querySelector('#ts-name')`);
    await run(`(() => { const i = document.querySelector('#ts-name'); i.value = 'Night ink'; i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    await run(`[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Create theme').click()`);
    await until(`CC.themes.saved().length === 1`);
    assert.equal(await run(`CC.themes.saved()[0].fromKey`), 'mode:t-ink');
    await go('tokens?view=table'); await pick('Night ink');
    assert.deepEqual(await run(list), [['Paper', 1], ['Sand', 1], ['Slate', 1], ['Ink', 1], ['Night ink', 2]], 'under the theme it starts from');
    assert.deepEqual([await run(SYSTEM), await run(`document.documentElement.classList.contains('t-ink')`)], [['Night ink', 'dark'], true], 'and drawn over it');
    await pick('Sand'); assert.deepEqual([await run(SYSTEM), await run(`document.documentElement.hasAttribute('data-ts-theme')`)], [['Sand', 'light'], false], 'another takes it off');
  });
  await withPage(url, 'dark', async ({ run }) => assert.deepEqual([await run(SYSTEM), (await run(CHROME_LOOK))[0]], [['Slate', 'dark'], 'dark'], 'each opens as this device asks'));
});

test('the theme menu a person opened stays open while the page tries the component by itself, and the try goes on once it is closed', { skip, timeout: budget(600000) }, async () => {
  const url = themed([['Paper', 'class:t-paper', '#ffffff', '.t-paper'], ['Sand', 'class:t-sand', '#eeeeee', '.t-sand'], ['Slate', 'class:t-slate', '#262626', '.t-slate'], ['Ink', 'class:t-ink', '#111111', '.t-ink']], 'Paper stock');
  await withPage(url, 'light', async ({ run, until, go }) => {
    // The first try of a variant held until the menu is open: the next one is due under it, and waits for the person.
    await run(`(() => { const real = window.__wcag21.interact; window.__under = 0; window.__held = new Promise((r) => { window.__free = r; });
      window.__wcag21.interact = async (...a) => { window.__tries = (window.__tries || 0) + 1; if (document.querySelector('.cc-theme-ctl').classList.contains('is-open')) window.__under++; const r = await real(...a); await window.__held; return r; }; })()`);
    await go('c-chip'); await until('window.__tries >= 1', 2400);   // the try starts once the page is idle, which a busy machine is late to be
    await run(`document.querySelector('.cc-theme-ctl .cc-select-trigger').click(); window.__before = window.__tries; window.__free()`);
    await run('new Promise((r) => setTimeout(r, 2500))');
    assert.deepEqual(await run(`[document.querySelector('.cc-theme-ctl').classList.contains('is-open'), document.activeElement.closest('.cc-theme-ctl') !== null, window.__under]`), [true, true, 0], 'open, with the focus, and nothing tried under it');
    await run(`document.querySelector('.cc-theme-ctl .cc-select-trigger').click(); document.activeElement.blur()`);
    await until('window.__tries > window.__before', 2400);
  });
});

test('a system with a light and a dark has them in a menu of its own, apart from the control center\'s', { skip, timeout: budget(600000) }, async () => {
  const url = themed([['Light', 'root', '#ffffff', ':root'], ['Dark', 'data:theme=dark', '#111111', ':root[data-theme="dark"]']]);
  await withPage(url, 'light', async ({ run, until, go, pick }) => {
    await go('c-chip'); await until(`!!document.querySelector('#c-chip .pg-preview > *')`);
    assert.deepEqual(await run(`[document.querySelector('.cc-theme-ctl .cc-dd-label').textContent, ...(document.querySelector('.cc-theme-ctl .cc-select-trigger').click(), [...document.querySelectorAll('.cc-theme-ctl :is([role="option"], [role="treeitem"])')]).map((o) => o.textContent), document.querySelector('.cc-tm-themes')]`), ['Mode', 'Light', 'Dark', null], 'one theme: its modes alone');
    await run(`document.querySelector('.cc-theme-ctl .cc-select-trigger').click()`);
    const light = await run(CHROME_LOOK);
    await pick('Dark');
    assert.deepEqual([await run(SYSTEM), await run(stage), await run(CHROME_LOOK)], [['Dark', 'dark'], ['dark', '#111111'], light]);
    await pick('Light'); await run(press);
    assert.deepEqual([await run(SYSTEM), await run(stage), (await run(CHROME_LOOK))[0]], [['Light', 'light'], ['light', '#ffffff'], 'dark']);
    // Two modes alike: the table is in the one chosen, and says whether the other differs.
    await go('tokens?view=table'); await until(`!!document.querySelector('.cc-tk-table tr[data-token="app-background"]')`);
    const table = `(() => { const r = document.querySelector('.cc-tk-table tr[data-token="app-background"]'); return [[...r.closest('table').querySelectorAll('thead th')].slice(1, 3).map((e) => e.textContent), [...r.cells].slice(1, 3).map((e) => e.textContent.trim())]; })()`;
    assert.deepEqual(await run(table), [['Light', 'Other mode'], ['#ffffff', 'Differs']]);
    await pick('Dark'); assert.deepEqual(await run(table), [['Dark', 'Other mode'], ['#111111', 'Differs']]);
  });
});

test('a page written long after it was asked for has its i beside its title, never under the theme', { skip, timeout: budget(300000) }, async () => {
  const url = themed([['Paper', 'class:t-paper', '#ffffff', '.t-paper'], ['Ink', 'class:t-ink', '#111111', '.t-ink']], 'Paper stock');
  await withPage(url, 'light', async ({ run, until }) => {
    // Every wait the page set is over, then its i is made again, as on a page that took longer to draw than those waits.
    const id = await run(`(() => { const s = [...document.querySelectorAll('#cc-main > section')].find((e) => e.id !== 'status' && e.querySelector('.cc-about-btn')); return s && s.id; })()`);
    await run(`location.hash = ${JSON.stringify(id)}`);
    await until(`!document.getElementById(${JSON.stringify(id)}).hidden`);
    await run(`new Promise((r) => setTimeout(r, 1600))`);
    await run(`document.querySelector('#' + CSS.escape(${JSON.stringify(id)}) + ' .cc-about-btn').remove(); window.dispatchEvent(new Event('cc-drawn')); document.getElementById('cc-main').appendChild(document.createElement('i')).remove()`);
    await until(`!!document.querySelector('#' + CSS.escape(${JSON.stringify(id)}) + ' .cc-about-btn')`);
    assert.ok(await run(`document.querySelector('#' + CSS.escape(${JSON.stringify(id)}) + ' .cc-about-btn').classList.contains('cc-top-i')`), 'put beside the title as it is made');
  });
});

test('the theme editor draws the theme the system starts from on that theme\'s own ground, whatever the control center is in', { skip, timeout: budget(600000) }, async () => {
  const url = themed([['Paper', 'class:t-paper', '#ffffff', '.t-paper'], ['Ink', 'class:t-ink', '#111111', '.t-ink']], 'Paper stock');
  // The build places the system's own chip in the preview by itself, with no audit run before it.
  const plan = JSON.parse(/<script type="application\/json" id="cc-theme-editor-data">([\s\S]*?)<\/script>/.exec(readFileSync(fileURLToPath(url), 'utf8'))[1]).specimen;
  assert.ok(plan.sections.some((x) => x.components.includes('chip')), 'the chip is in the preview: ' + JSON.stringify(plan.sections));
  await withPage(url, 'dark', async ({ run, until }) => {
    await run(`location.hash = 'themes'`);
    const click = (sel, words) => `(() => { const e = [...document.querySelectorAll('${sel}')].find((x) => x.getClientRects().length && ${words}.test(x.getAttribute('aria-label') || x.textContent.trim())); if (e) e.click(); return !!e; })()`;
    // Greys only the system's colour package holds, as the build reads them.
    await run(`window.CC.coloursFromPackage = [{ name: 'Sand', steps: [['1', '#ffeecc'], ['2', '#ccbb99'], ['3', '#665533']] }, { name: 'Gray', steps: [['1', '#eeeeee'], ['2', '#999999'], ['3', '#222222']] }]`);
    await until(click('button', '/^More for/'));
    await until(click('button, [role="menuitem"]', '/^Edit$/'));
    const frame = `document.querySelector('iframe.cc-ts-frame').contentDocument`;
    await until(`!!${frame}.querySelector('#ts-screen') && !document.querySelector('#ts-bg').closest('.pg-ctl').hidden`);
    await until(`getComputedStyle(document.querySelector('.cc-ts-stage')).backgroundColor === 'rgb(255, 255, 255)'`);
    assert.equal(await run(`document.documentElement.getAttribute('data-cc-scheme')`), 'dark', 'the control center stays in its own dark');
    assert.deepEqual(await run(`(() => { const h = ${frame}.documentElement; return [h.classList.contains('t-paper'), h.getAttribute('data-cc-scheme')]; })()`), [true, 'light']);
    assert.equal(await run(`document.querySelector('#ts-bg').closest('.pg-ctl').querySelector('.cc-ts-mode-tag').textContent`), 'Paper', 'a colour is named by the theme it is of');
    assert.deepEqual(await run(`[...${frame}.querySelectorAll('.cc-te-s-ramp i')].map((i) => i.style.background)`), ['rgb(34, 34, 34)', 'rgb(153, 153, 153)', 'rgb(238, 238, 238)'], 'the greys, darkest first');
    const alone = (doc, stage) => run(`(() => { const d = ${doc}, box = d.createElement('div'), li = d.createElement('li'); box.className = '${stage}'; box.append(li); d.body.append(box); const says = d.defaultView.getComputedStyle(li).listStyleType; box.remove(); return says; })()`);
    assert.deepEqual([await alone(frame, 'cc-spec-stage'), await alone('document', 'pg-preview')], ['none', 'none'], 'a list item drawn without its list has no bullet, in the editor and on its page');
    const hidden = await run(`['ts-font', 'ts-btn-r', 'ts-space'].filter((id) => { const r = document.getElementById(id); return !r || r.closest('.pg-ctl').hidden; }).length`);
    assert.equal(await run(`document.getElementById('ts-not-here').hidden`), hidden === 0 && await run(`!document.querySelector('[data-sw="shadows"]').closest('.pg-ctl').hidden`), 'what a theme cannot change is said');
  });
});
