// Resize's handles stand on what a component draws: two date fields with a width of their own, in a row as wide as the
// stage that paints nothing, once had their handles at the stage's sides, where a drag did nothing at first. And a
// system whose tokens have no mode a breakpoint, only their names in the code, has a menu of them in the stage's tools.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { fixtureProject, budget } from './helpers.mjs';
import { findChrome, launchChrome, connectCDP, openPage, waitForTrue } from '../lib/cdp.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const CHROME = findChrome({ playwright: true });

function datesProject() {
  const dir = fixtureProject(join(ENGINE, 'test', 'fixtures', 'demo-ds'), 'cc-width-');
  const edit = (p, fn) => writeFileSync(join(dir, p), fn(readFileSync(join(dir, p), 'utf8')));
  edit('src/figma-component-props.snapshot.json', (s) => JSON.stringify({ ...JSON.parse(s), dateRange: { nodeId: '41:1', properties: {}, annotations: [] }, noteBox: { nodeId: '41:2', properties: {}, annotations: [] }, sideRail: { nodeId: '41:3', properties: {}, annotations: [] }, dayPick: { nodeId: '41:4', properties: {}, annotations: [] }, cellCard: { nodeId: '41:5', properties: {}, annotations: [] } }));
  edit('ds-config.json', (s) => { const c = JSON.parse(s); c.componentFiles.dateRange = 'src/components/DateRange.jsx'; c.componentFiles.noteBox = 'src/components/NoteBox.jsx'; c.componentFiles.sideRail = 'src/components/SideRail.jsx'; c.componentFiles.dayPick = 'src/components/DayPick.jsx'; c.componentFiles.cellCard = 'src/components/CellCard.jsx'; return JSON.stringify(c); });
  edit('structure-contract.mjs', (s) => s.replace("  field: { main: '.tp-field' },\n", "  field: { main: '.tp-field' },\n  dateRange: { main: '.tp-date-range' },\n  noteBox: { main: '.tp-note-box' },\n  sideRail: { main: '.tp-side-rail' },\n  dayPick: { main: '.tp-day-pick' },\n  cellCard: { main: '.tp-cell-card' },\n"));
  const row = '<div class="tp-date-range"><div class="tp-date-range__day">Start</div><div class="tp-date-range__day">End</div></div>';
  writeFileSync(join(dir, 'src', 'components', 'DateRange.jsx'), `export function DateRange() {\n  return ${row.replace(/class=/g, 'className=')};\n}\n`);
  // A box over the window: on a phone, what is in it is fixed to the window too.
  const note = '<div class="tp-note-box"><div class="tp-note-box__words">A note</div></div>';
  writeFileSync(join(dir, 'src', 'components', 'NoteBox.jsx'), `export function NoteBox() {\n  return ${note.replace(/class=/g, 'className=')};\n}\n`);
  // One that is nothing in the page's flow, its menu fixed down the window's side.
  const rail = '<div class="tp-side-rail"><nav class="tp-side-rail__menu">Rooms</nav></div>';
  writeFileSync(join(dir, 'src', 'components', 'SideRail.jsx'), `export function SideRail() {\n  return ${rail.replace(/class=/g, 'className=')};\n}\n`);
  // A field that keeps its closed calendar in a wrapper fixed to the window.
  const field = '<div class="tp-day-pick"><div class="tp-day-pick__float"><div class="tp-day-pick__days">1 2 3</div></div><b>Day</b><i>mm/dd</i></div>';
  writeFileSync(join(dir, 'src', 'components', 'DayPick.jsx'), `export function DayPick() {\n  return ${field.replace(/class=/g, 'className=')};\n}\n`);
  // A card as tall as the cell it is put in, whose own box is drawn inside it.
  const card = '<div class="tp-cell-card"><div class="tp-cell-card__box">Template</div></div>';
  writeFileSync(join(dir, 'src', 'components', 'CellCard.jsx'), `export function CellCard() {\n  return ${card.replace(/class=/g, 'className=')};\n}\n`);
  edit('apps/gallery/ui.html', (s) => s.replace('</main>', `  ${row}\n  ${note}\n  ${rail}\n  ${field}\n  ${card}\n</main>`));
  appendFileSync(join(dir, 'src', 'theme.css'), '\n.tp-cell-card { height: 100%; }\n.tp-cell-card__box { height: 60px; background: #dddddd; color: #111111; }\n.tp-day-pick { display: flex; flex-direction: column; justify-content: space-between; align-items: flex-start; flex: 1 1 auto; }\n.tp-day-pick__float { position: fixed; top: 0; left: 0; }\n.tp-day-pick__days { visibility: hidden; }\n.tp-side-rail__menu { position: fixed; top: 0; bottom: 0; left: 0; width: 120px; background: #dddddd; color: #111111; }\n' + '\n:root { --breakpoint-small: 400px; --breakpoint-wide: 900px; }\n.tp-date-range { display: flex; width: 100%; min-width: 0; }\n.tp-date-range__day { width: 120px; flex: 0 1 auto; height: 40px; background: #dddddd; color: #111111; }\n@media (min-width: 900px) { .tp-date-range__day { width: 200px; } }\n.tp-note-box { position: fixed; inset: 0; width: 200px; height: 120px; color: #111111; }\n.tp-note-box__words { width: 180px; height: 40px; background: #dddddd; }\n@media (max-width: 600px) { .tp-note-box__words { position: fixed; top: 0; left: 0; } }\n');
  return dir;
}

test('the handles stand on what is drawn, a drag changes it at once, and the breakpoints the code names are a menu', { skip: CHROME && typeof WebSocket !== 'undefined' ? false : 'no Chrome available', timeout: budget(300000) }, async () => {
  const dir = datesProject();
  const r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center', '--no-a11y-bake'], { cwd: dir, encoding: 'utf8', timeout: budget(250000), env: { ...process.env, NO_COLOR: '1' } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const browser = await launchChrome(CHROME, { tmpPrefix: 'cc-width-' });
  const { send, close } = await connectCDP(browser.wsUrl);
  try {
    const { sessionId } = await openPage(send, pathToFileURL(join(dir, '.design-system-engine-out', 'control-center', 'index.html')).href + '#c-dateRange');
    const run = async (expression) => { const a = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId); assert.ok(!a.exceptionDetails, JSON.stringify(a.exceptionDetails)); return a.result.value; };
    const until = (e) => waitForTrue(send, sessionId, e, { attempts: 400, intervalMs: 50 });
    const at = '#c-dateRange';
    await until(`!!document.querySelector('${at} .pg-preview .tp-date-range') && !!document.querySelector('${at} .pg-stage-tools button[title="Resize"]')`);
    // The stage: a row wider than its two days, which paints nothing of its own.
    await run(`document.querySelector('${at} .pg-stage-tools button[title="Resize"]').click()`);
    const live = `(() => { const b = (n) => n.getBoundingClientRect(), w = b(document.querySelector('${at} .pg-wsize')), d = [...document.querySelectorAll('${at} .pg-preview .tp-date-range__day')].map(b); return { off: Math.max(Math.abs(w.left - d[0].left), Math.abs(w.right - d[1].right)), row: b(document.querySelector('${at} .pg-preview .tp-date-range')).width, drawn: d[1].right - d[0].left }; })()`;
    await until(`!document.querySelector('${at} .pg-wsize').hidden && ${live}.off < 1.5`);
    const v = await run(live);
    assert.ok(v.row > v.drawn + 50, `the row is wider than what it draws: ${JSON.stringify(v)}`);
    // A web component: what its shadow root draws, not only the words put in it.
    const inShadow = await run(`(async () => { const p = document.querySelector('${at} .pg-preview'), was = p.firstElementChild, h = document.createElement('wide-list'); h.style.display = 'block'; h.style.width = '300px'; h.innerHTML = '<span>Words</span>'; h.attachShadow({ mode: 'open' }).innerHTML = '<div style="border-bottom:1px solid #000">Title</div><slot></slot>'; p.replaceChild(h, was); p.dispatchEvent(new Event('scroll')); const w = document.querySelector('${at} .pg-wsize').getBoundingClientRect().width, z = h.getBoundingClientRect().width; p.replaceChild(was, h); p.dispatchEvent(new Event('scroll')); return { handles: w, host: z }; })()`);
    assert.ok(Math.abs(inShadow.handles - inShadow.host) < 1.5, `as wide as what the shadow root draws: ${JSON.stringify(inShadow)}`);
    // One step narrower with a key: what is drawn is narrower at once, with the handles on it.
    const frame = `(() => { const f = document.querySelector('${at} .pg-frame iframe'), d = f && f.contentDocument, k = d ? [...d.querySelectorAll('.tp-date-range__day')].map((n) => n.getBoundingClientRect()) : []; if (k.length < 2) return null; const w = document.querySelector('${at} .pg-wsize').getBoundingClientRect(), z = f.getBoundingClientRect(); return { drawn: k[1].right - k[0].left, days: k.map((x) => x.width), handles: w.width / (z.width / f.offsetWidth) }; })()`;
    await run(`document.querySelector('${at} .pg-wgrip[data-side="r"]').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }))`);
    await until(`(${frame} || { drawn: 999 }).drawn < 235`);
    await until(`Math.abs(${frame}.drawn - ${frame}.handles) < 1.5`);
    // Its breakpoints, named by the code: each draws the component that wide, its media queries applying.
    const menu = `document.querySelector('${at} .pg-stage-size .cc-flyout')`;
    assert.deepEqual(await run(`[...${menu}.querySelectorAll('.cc-flyout-item')].map((o) => o.querySelector('.cc-flyout-name').textContent + ' ' + ((o.querySelector('.cc-flyout-note') || {}).textContent || ''))`), ['Fit ', 'small 400px', 'wide 900px', 'Custom ']);
    assert.equal(await run(`${menu}.querySelector('.cc-flyout-btn').title`), 'Breakpoint: Custom', 'a width set with the handles is said');
    await run(`${menu}.querySelector('[data-v="wide"]').click()`);
    await until(`(${frame} || { days: [] }).days[0] === 200`);
    await run(`${menu}.querySelector('[data-v="small"]').click()`);
    await until(`(${frame} || { days: [] }).days[0] === 120`);
    await run(`${menu}.querySelector('[data-v="fit"]').click()`);
    await until(`document.querySelector('${at} .pg-frame').hidden`);
    // A card as tall as the place it is put in stands in the middle of the stage, never at the top of an empty one. One
    // whose parts take that height too (a page's shell) keeps it.
    await run(`location.hash = '#c-cellCard'`);
    await until(`!!document.querySelector('#c-cellCard .pg-preview .tp-cell-card__box') && document.querySelector('#c-cellCard .pg-preview').getBoundingClientRect().height > 200`);
    const stands = await run(`(() => { const p = document.querySelector('#c-cellCard .pg-preview').getBoundingClientRect(), k = document.querySelector('#c-cellCard .tp-cell-card__box').getBoundingClientRect(); return { above: k.top - p.top, below: p.bottom - k.bottom, tall: k.height }; })()`);
    assert.ok(Math.abs(stands.above - stands.below) < 4 && stands.tall === 60, `in the middle: ${JSON.stringify(stands)}`);
    await run(`location.hash = '${at}'`);
    await until(`document.querySelector('${at} .pg-preview').getBoundingClientRect().height > 0`);
    // A web component that draws itself a moment later is as wide, zoomed, as it draws itself: read at once, it kept the
    // width of its label, its buttons over one another.
    const late = await run(`(async () => { customElements.define('late-field', class extends HTMLElement { connectedCallback() { this.style.display = 'block'; this.attachShadow({ mode: 'open' }).innerHTML = '<b style="display:block;width:40px;height:20px">No.</b>'; setTimeout(() => { this.shadowRoot.innerHTML += '<div style="width:200px;height:40px">Field</div>'; }, 60); } });
      const p = document.querySelector('${at} .pg-preview'); p.replaceChildren(document.createElement('late-field')); document.querySelector('${at} [data-zoom="1"]').click();
      const first = p.style.getPropertyValue('--pg-zoom-w'); for (let i = 0; i < 60 && p.style.getPropertyValue('--pg-zoom-w') !== '200px'; i++) await new Promise((r) => setTimeout(r, 25)); return [first, p.style.getPropertyValue('--pg-zoom-w')]; })()`);
    assert.deepEqual(late, ['40px', '200px'], 'measured again once it has drawn');
    await run(`document.querySelector('${at} [data-zoom="-1"]').click()`);
    // On a phone, a part fixed to the window stays in the stage, never over the page's own heading.
    await send('Emulation.setDeviceMetricsOverride', { width: 375, height: 800, deviceScaleFactor: 1, mobile: true }, sessionId);
    await run(`location.hash = '#c-noteBox'`);
    const words = `document.querySelector('#c-noteBox .pg-preview .tp-note-box__words')`;
    await until(`!!${words} && ${words}.getBoundingClientRect().width > 0 && getComputedStyle(${words}).position === 'fixed'`);
    const out = await run(`(() => { const w = ${words}.getBoundingClientRect(), p = ${words}.closest('.pg-preview').getBoundingClientRect(); return { top: w.top - p.top, left: w.left - p.left }; })()`);
    assert.ok(out.top >= 0 && out.left >= 0, `in the stage: ${JSON.stringify(out)}`);
    await run(`location.hash = '#c-sideRail'`);
    const railMenu = `document.querySelector('#c-sideRail .pg-preview .tp-side-rail__menu')`;
    await until(`!!${railMenu} && ${railMenu}.getBoundingClientRect().height > 0`);
    const side = await run(`(() => { const w = ${railMenu}.getBoundingClientRect(), p = ${railMenu}.closest('.pg-preview').getBoundingClientRect(); return { top: w.top - p.top, left: w.left - p.left, height: w.height, stage: p.height }; })()`);
    assert.ok(side.top >= 0 && side.left >= 0 && side.height >= 100 && side.height <= side.stage, `the stage is its window: ${JSON.stringify(side)}`);
    // A layer still closed asks for no room: the field stays as tall as its words, its label by its box.
    await run(`location.hash = '#c-dayPick'`);
    const field = `(() => { const n = document.querySelector('#c-dayPick .pg-preview .tp-day-pick'); return n && n.style.contain === 'layout' ? n.getBoundingClientRect().height : 0; })()`;   // contain: the stage has placed it
    await until(`(window.__tall = ${field}) > 0`);   // kept as it is read: the stage draws it again as it settles
    const tall = await run('window.__tall');
    assert.ok(tall > 0 && tall < 80, `not stretched to the stage: ${tall}`);
    // It grows with the row it is placed in, and paints nothing there: as wide as its words, so they are centred.
    await until(`(() => { const n = document.querySelector('#c-dayPick .pg-preview .tp-day-pick'); return !!n && n.style.flexGrow === '0' && n.getBoundingClientRect().width < 120; })()`);
    // The three columns stay inside the window, whatever its width and with the sides dragged wide or not.
    await run(`location.hash = '#c-dateRange'`);
    for (const sized of [false, true]) for (const width of [1440, 1280, 1200, 1120, 1040]) {
      await send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false }, sessionId);
      const past = await run(`(() => { const r = document.documentElement; r.classList.toggle('cc-panel-sized', ${sized}); r.style.setProperty('--pg-panel-w', '700px'); const c = document.querySelector('${at} .pg-preview-card'), b = c.getBoundingClientRect(); return [...c.children].filter((k) => k.getClientRects().length && !k.matches('[class*="grip"]')).map((k) => [k.className, Math.round(k.getBoundingClientRect().right - b.right)]).filter((k) => k[1] > 1); })()`);
      assert.deepEqual(past, [], `at ${width}px${sized ? ', the side dragged wide' : ''}`);
    }
  } finally { close(); browser.kill(); }
});

test('a size chosen on the stage draws what the window lays out in a window that wide, and the rest live', { skip: CHROME && typeof WebSocket !== 'undefined' ? false : 'no Chrome available', timeout: budget(300000) }, async () => {
  const dir = datesProject(), vars = join(dir, 'src', 'figma-vars.snapshot.json'), was = JSON.parse(readFileSync(vars, 'utf8'));
  // As tall as its window at the wide size, as a dialog is: its frame must stop growing with it.
  appendFileSync(join(dir, 'src', 'theme.css'), '\n@media (min-width: 900px) { .tp-date-range { height: 100vh; } }\n');
  // Figma's sizes, which the code has only as breakpoints: no block of its CSS names a mode.
  writeFileSync(vars, JSON.stringify({ ...was, modeVariants: { ...was.modeVariants, Screen: { modes: [{ name: 'S (400px)', snapshotKey: 's' }, { name: 'L (900px)', snapshotKey: 'l' }], vars: { 'screen/gutter': { kind: 'scalar', values: { s: '8px', l: '16px' } } } } } }));
  const r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center', '--no-a11y-bake'], { cwd: dir, encoding: 'utf8', timeout: budget(250000), env: { ...process.env, NO_COLOR: '1' } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const browser = await launchChrome(CHROME, { tmpPrefix: 'cc-size-' });
  const { send, close } = await connectCDP(browser.wsUrl);
  try {
    const { sessionId } = await openPage(send, pathToFileURL(join(dir, '.design-system-engine-out', 'control-center', 'index.html')).href);
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false }, sessionId);
    const run = async (expression) => { const a = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId); assert.ok(!a.exceptionDetails, JSON.stringify(a.exceptionDetails)); return a.result.value; };
    const until = (e) => waitForTrue(send, sessionId, e, { attempts: 400, intervalMs: 50 });
    await until(`location.protocol === 'file:' && document.readyState === 'complete'`);
    await run(`location.hash = '#c-dateRange'`);
    const sec = `document.getElementById('c-dateRange')`, day = `(() => { const f = ${sec} && ${sec}.querySelector('.pg-frame iframe'), d = f && f.contentDocument && f.contentDocument.querySelector('.tp-date-range__day'); return d ? [f.clientWidth, d.clientWidth].join(' ') : ''; })()`;
    await until(`${day} === '400 120'`);   // it opens at the first size, as a window 400px wide draws it
    assert.equal(await run('location.hash'), '#c-dateRange', 'a width the size sets is not written in the address');
    await run(`${sec}.querySelector('.pg-stage-size [data-v="l"]').click()`);
    await until(`${day} === '900 200'`);
    const tall = `${sec}.querySelector('.pg-frame iframe').offsetHeight`, beat = () => run('new Promise((r) => setTimeout(r, 600))');
    // On a busy machine the frame may still be settling as its content first shows: it stands still once it has, and one that grows with its window never does.
    let first = await run(tall), still = false;
    for (let i = 0; i < 10 && !still; i++) { await beat(); const now = await run(tall); still = now === first; first = now; }
    assert.ok(still, `a drawing as tall as its window stands still: ${first}`);
    assert.ok(first <= 1000, `no taller than a window is: ${first}`);
    // The checks of the page read the live drawing, whatever the width shown, and give it back.
    assert.equal(await run(`(() => { const p = ${sec}._play, seen = p.at({}).el.getClientRects().length > 0; p.back(); return seen; })()`), true);
    await until(`${day} === '900 200' && ${sec}.querySelector('.pg-preview').hidden`);
    // One no width query reaches is drawn live, whatever the size.
    await run(`location.hash = '#c-button'`);
    await until(`!!document.querySelector('#c-button .pg-preview > *')`);
    assert.equal(await run(`document.querySelector('#c-button .pg-frame').hidden`), true);
  } finally { close(); browser.kill(); }
});
