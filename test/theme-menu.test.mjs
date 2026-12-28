// The theme menu (templates/control-center/js/34-b-the-theme-menu.js): a system's themes and its modes in one panel, the
// themes as a tree of what extends what. The same page is given four themes, then thirty, as a system with several brands
// has: past ten of them it opens on the chosen one's branch alone, with a search. What is measured is what a person meets:
// what is in view, how large the arrow's press is, and that choosing, folding and searching never change the panel's width.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { fixtureProject, budget, inPage } from './helpers.mjs';
import { findChrome, launchChrome, connectCDP, openPage, waitForTrue } from '../lib/cdp.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const CHROME = findChrome({ playwright: true });
const FEW = [['harbor', 'Harbor'], ['summer', 'Harbor Summer', 'harbor'], ['reef', 'Reef']];
const MANY = [...FEW, ['winter', 'Harbor Winter', 'harbor'], ['sale', 'Big Sale', 'summer'], ['verao', 'Verão', 'summer'], ['final', 'Final Week', 'sale'], ['pro', 'Reef Pro', 'reef'], ['night', 'Reef Pro Night', 'pro'],
  ...Array.from({ length: 21 }, (_, i) => [`brand${i}`, `Brand ${i}`])];

test('the theme menu: a tree of themes beside the modes, a search past ten, and a panel that keeps its width', { skip: CHROME && typeof WebSocket !== 'undefined' ? false : 'no Chrome available', timeout: budget(400000) }, async () => {
  const dir = fixtureProject(join(ENGINE, 'test', 'fixtures', 'demo-ds'), 'theme-menu-');
  // A system whose colour collection is called Theme: its modes keep that name while they are alone, and are called Mode beside its themes, never a second Theme.
  const cfg = JSON.parse(readFileSync(join(dir, 'ds-config.json'), 'utf8'));
  writeFileSync(join(dir, 'ds-config.json'), JSON.stringify({ ...cfg, figma: { ...cfg.figma, colorCollection: 'Theme' } }));
  const r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center', '--no-a11y-bake'], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const c = await launchChrome(CHROME);
  try {
    const { send, on, close } = await connectCDP(c.wsUrl), errors = [];
    on('Runtime.exceptionThrown', (p) => errors.push(p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text));
    const { sessionId } = await openPage(send, 'about:blank');
    const size = (width) => send('Emulation.setDeviceMetricsOverride', { width, height: 800, deviceScaleFactor: 1, mobile: width < 720 }, sessionId);
    await size(1280);
    await send('Page.navigate', { url: pathToFileURL(join(dir, '.design-system-engine-out', 'control-center', 'index.html')).href + '#identity' }, sessionId);
    const run = async (expression) => { const a = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId); assert.ok(!a.exceptionDetails, a.exceptionDetails?.exception?.description); return a.result.value; };
    const until = async (e) => assert.ok(await waitForTrue(send, sessionId, e, { attempts: 600, intervalMs: 50, tolerateErrors: true }), e);
    await until(`!!(window.CC && CC.brandChoice) && document.documentElement.classList.contains('cc-top-theme')`);
    // What moves is over before it is read: folding is drawn over a moment.
    const still = `document.getAnimations().forEach((a) => { try { a.finish(); } catch { a.cancel(); } });`;
    const seen = () => run(`(() => { ${still} return [...document.querySelectorAll('.cc-tm-row')].filter((x) => x.checkVisibility({ visibilityProperty: true })).map((x) => x.textContent); })()`);
    const width = () => run(`document.querySelector('.cc-tm').getBoundingClientRect().width`);
    const press = (q) => run(`document.querySelector(${inPage(q)}).click()`);
    const type = (q) => run(`(() => { const i = document.querySelector('[data-tm-find]'); i.focus(); i.value = ${inPage(q)}; i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    const key = (k) => run(`document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: ${inPage(k)}, bubbles: true, cancelable: true }))`);
    const give = (themes, now) => run(`(() => { const s = CC.brandChoice.select; while (s.options.length > 1) s.lastChild.remove();
      for (const [k, name, up] of ${inPage(themes)}) { const o = document.createElement('option'); o.value = k; o.textContent = name; if (up) o.dataset.up = up; s.append(o); }
      s.value = ${inPage(now)}; CC.brandChoice.refresh(); })()`);
    const heads = () => run(`[...document.querySelectorAll('.cc-tm-head')].map((x) => x.textContent)`);
    // Every arrow in view: how far a press on it reaches, across and down, before something else takes it.
    const reach = () => run(`(() => { ${still} return [...document.querySelectorAll('.cc-tm-tog[data-tog]')].filter((x) => x.checkVisibility({ visibilityProperty: true })).map((t) => { t.scrollIntoView({ block: 'center' }); const b = t.getBoundingClientRect(), x = b.x + b.width / 2, y = b.y + b.height / 2;
      const far = (dx, dy) => { let i = 0; while (i < 60) { const e = document.elementFromPoint(x + dx * (i + 1), y + dy * (i + 1)); if (!e || e.closest('[data-tog]') !== t) break; i++; } return i; };
      return [far(-1, 0) + far(1, 0) + 1, far(0, -1) + far(0, 1) + 1]; }); })()`);

    // One theme: its modes alone, under the system's own name, and the way to the page that makes another.
    await press('#cc-theme-trigger');
    assert.deepEqual([await heads(), await run(`document.querySelector('.cc-tm-manage').getAttribute('href')`)], [['Theme'], '#themes']);
    await press('#cc-theme-trigger');

    // Four: all in view, no search.
    await give(FEW, 'summer'); await press('#cc-theme-trigger');
    assert.deepEqual([await heads(), await seen(), await run(`!!document.querySelector('.cc-tm-find')`)], [['Theme', 'Mode'], ['Standard', 'Harbor', 'Harbor Summer', 'Reef'], false]);
    assert.ok(!(await run(`document.querySelector('.cc-tm').textContent`)).match(/new|create/i), 'it only says what can be viewed');
    await press('#cc-theme-trigger');

    // Thirty, at two widths: the chosen one's branch alone, the rest a press away.
    for (const w of [1280, 375]) {
      await size(w); await give(MANY, 'sale');
      if (w < 720) { await press('.cc-more-ctl [data-menu-open]'); await press('.cc-more-ctl [data-key="theme"]'); } else await press('#cc-theme-trigger');
      const first = await seen(), wide = await width();
      assert.deepEqual(first.slice(0, 6), ['Standard', 'Harbor', 'Harbor Summer', 'Big Sale', 'Verão', 'Harbor Winter'], first.join());
      assert.ok(!first.includes('Final Week') && !first.includes('Reef Pro'), first.join());
      const box = await run(`(() => { const b = document.querySelector('.cc-tm').getBoundingClientRect(); return [b.left, b.right, innerWidth, document.documentElement.scrollWidth]; })()`);
      assert.ok(box[0] >= 0 && box[1] <= box[2] && box[3] <= box[2], `inside the screen: ${box}`);
      for (const [x, y] of await reach()) assert.ok(x >= 40 && y >= 40, `an arrow takes a press of ${x} by ${y}`);
      await press('[data-k="reef"] [data-tog]');
      assert.ok((await seen()).includes('Reef Pro')); assert.equal(await width(), wide, 'folding');
      assert.equal(await run('CC.brandChoice.select.value'), 'sale', 'its arrow chooses nothing');
      // The search: no accents needed, words in any order, and what a theme extends read with its name.
      for (const [q, found, over] of [['VERAO', ['Verão'], ['Standard', 'Harbor', 'Harbor Summer']], ['night reef', ['Reef Pro Night'], ['Standard', 'Reef', 'Reef Pro']], ['harbor', ['Harbor', 'Harbor Summer', 'Big Sale', 'Final Week', 'Verão', 'Harbor Winter'], ['Standard']]]) {
        await type(q);
        const got = await run(`['is-found', 'is-way'].map((k) => [...document.querySelectorAll('.cc-tm-row.' + k)].filter((x) => x.checkVisibility({ visibilityProperty: true })).map((x) => x.textContent))`);
        assert.deepEqual(got.map((l) => l.sort()), [found.sort(), over.sort()], q); assert.equal(await width(), wide, q);
      }
      const ink = await run(`['.is-found', '.is-way'].map((q) => getComputedStyle(document.querySelector('.cc-tm-row' + q + ' .cc-dd-name')).color)`);
      assert.notEqual(ink[0], ink[1], 'a theme there only to say where a result belongs is quieter than the result');
      await type('zzz'); assert.deepEqual([await seen(), await run(`document.querySelector('.cc-tm-none').textContent`)], [[], 'No theme found']);
      await type('night reef'); await key('Enter');
      assert.equal(await run('CC.brandChoice.select.value'), 'night', 'Enter takes the first one found');
      await press('[data-tm-clear]');
      assert.ok((await seen()).includes('Reef Pro Night'), 'and it is in view once the search is cleared'); assert.equal(await width(), wide, 'cleared');
      for (const k of ['', 'summer', 'brand9']) { await press(`[data-v="${k}"]`); assert.equal(await width(), wide, 'choosing ' + k); }
      await press('[data-m]:not([aria-selected="true"])');
      assert.deepEqual([await width(), await run(`document.querySelector('.cc-tm').hidden`)], [wide, false], 'a theme and a mode are picked in one go');
      await key('Escape'); assert.equal(await run(`document.querySelector('.cc-tm').hidden`), true);
    }

    // On the Themes page itself there is no menu to it.
    await size(1280); await run(`location.hash = '#themes'`);
    await until(`!document.querySelector('.cc-theme-ctl').getClientRects().length`);
    assert.deepEqual(errors, []);
    close();
  } finally { c.kill(); }
});
