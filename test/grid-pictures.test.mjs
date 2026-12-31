// Every picture of the Components grid, measured by what it paints (grid-pictures.mjs), and the page's own fitting
// (cgridFit) that places them: each fault planted in a grid of its own is named, and the same drawings fitted by the page
// have their room and sit in the middle.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { findChrome, launchChrome, connectCDP, openPage, waitForTrue } from '../lib/cdp.mjs';
import { GRID_KINDS, MIDDLE, ROOM, gridLine, readGrid } from '../lib/grid-pictures.mjs';

const CHROME = findChrome({ playwright: true });
const skip = CHROME && typeof WebSocket !== 'undefined' ? false : 'no Chrome available';
const SHELF = 'width: 120px; height: 40px; background: #246';
const tile = (name, stage, drawing) => `<div class="cc-cgrid-item"><div class="cc-cgrid-stage" style="${stage}">${drawing}</div><span class="cc-cgrid-name">${name}</span></div>`;
const doc = (tiles, data, script) => `<!doctype html><style>.cc-cgrid{display:grid;grid-template-columns:repeat(3,300px)}.cc-cgrid-stage{height:240px;overflow:hidden;display:flex;align-items:center;justify-content:center}</style>
<section id="components"><button data-v="grid">Grid</button><div class="cc-cgrid">${tiles}</div></section><script>window.CC_DATA = ${JSON.stringify(data)};${script}</script>`;

async function read(html) {
  const { wsUrl, kill } = await launchChrome(CHROME, { tmpPrefix: 'cc-grid-pictures-' }), { send, close } = await connectCDP(wsUrl);
  try {
    const { sessionId } = await openPage(send, 'about:blank');
    await send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 900, deviceScaleFactor: 1, mobile: false }, sessionId);
    await send('Page.navigate', { url: 'data:text/html;charset=utf-8;base64,' + Buffer.from(html).toString('base64') }, sessionId);
    assert.ok(await waitForTrue(send, sessionId, 'document.readyState === "complete" && !!window.CC_DATA', { attempts: 200, intervalMs: 50, tolerateErrors: true }));
    return await readGrid(send, sessionId, { waitForTrue });
  } finally { close(); kill(); }
}

test('an empty, cut, tight, off-centre or bare picture is named, and a good one never', { skip, timeout: 120000 }, async () => {
  const live = (style, inside = '') => `<div class="cc-thumb-live" style="flex: none; ${style}">${inside}</div>`;
  const tiles = [
    tile('Good', '', live(SHELF)),
    tile('Empty', '', live('width: 80px; height: 20px')),
    tile('Hidden', '', live('width: 80px; height: 20px', '<span style="opacity: 0">Words</span>')),
    tile('Cut', '', live('width: 120px; height: 300px; background: #246')),
    tile('Tight', '', live('width: 120px; height: 236px; background: #246')),
    tile('Off', '', live(SHELF + '; transform: translateX(40px)')),
    tile('Bare', '', live('', '<button style="all: unset; display: grid; place-items: center; width: 40px; height: 40px"><i style="display: block; width: 8px; height: 8px; background: red"></i></button>')),
    tile('Wordless', '', live(SHELF)),
    tile('Lost', '', live(SHELF, '<img src="" alt="A cover">')),
    tile('Covered', '', live(SHELF + '; position: relative', '<b style="position: absolute; left: 20px; top: 8px">Kenning</b><i style="position: absolute; left: 0; top: 0; width: 40px; height: 40px; background: #a30"></i>')),
    tile('Menu', '', live(SHELF + '; position: relative', '<b style="position: absolute; left: 20px; top: 8px">Kenning</b><i role="menu" style="position: absolute; left: 0; top: 0; width: 40px; height: 40px; background: #a30"></i>')),
    // Nothing seen stands on these words: a bar kept closed over them, by its ink or by its shape, and words scrolled under a foot.
    tile('Closed bar', '', live(SHELF + '; position: relative', '<b style="position: absolute; left: 20px; top: 8px">Kenning</b><div style="opacity: 0"><i style="position: absolute; left: 0; top: 0; width: 40px; height: 40px; background: #a30"></i></div><div style="position: absolute; inset: 0; clip-path: polygon(0px 0px, 100% 0px, 100% 0px, 0px 0px)"><i style="position: absolute; left: 0; top: 0; width: 40px; height: 40px; background: #a30"></i></div>')),
    tile('Scrolled', '', live(SHELF + '; position: relative', '<div style="height: 20px; overflow: auto"><p style="margin: 0; height: 30px">Kenning</p><p style="margin: 0">Lower down</p></div><i style="position: absolute; left: 0; bottom: 0; width: 100%; height: 20px; background: #a30"></i>')),
    // A button in its own colour that nothing says the use of, beside a colour to pick, which has its name.
    tile('Blank', '', live('', '<button style="width: 80px; height: 48px; border: 0; background: #a30"></button>')),
    tile('Swatch', '', live('', '<button aria-label="Rust" style="width: 80px; height: 48px; border: 0; background: #a30"></button>')),
    tile('Alone', '', '<span class="cc-thumb-none">Nothing to see on its own</span>'),
  ].join('');
  const worded = { markup: '<div>Words</div>' }, plain = { markup: '<div><span role="tooltip">Tip</span></div>' };
  const r = await read(doc(tiles, { components: [{ name: 'Wordless', renders: [plain, worded, worded, worded] }, { name: 'Good', renders: [plain, plain, worded, plain] }] },
    `document.querySelectorAll('.cc-cgrid-stage').forEach(function (s) { s.__cgridK = s.querySelector('.cc-thumb-live'); s.__cgridSize = 'set'; });`));
  assert.equal(r.read, 16);
  assert.deepEqual(r.alone, ['Alone'], 'one that shows nothing and says so is no fault');
  assert.deepEqual(r.findings.map((f) => [f.where, f.kind]), [['Empty', 'pictureempty'], ['Hidden', 'pictureempty'], ['Cut', 'picturecut'], ['Tight', 'picturetight'], ['Off', 'pictureoff'], ['Bare', 'picturebare'], ['Wordless', 'picturebare'], ['Lost', 'picturelost'], ['Covered', 'picturecovered'], ['Blank', 'picturebare']], 'a menu open over the words is no fault');
  assert.deepEqual([...new Set(r.findings.map((f) => f.kind))].sort(), [...GRID_KINDS].sort(), 'every kind has its planted fault');
  assert.match(gridLine(r.findings[2]), /Cut's picture is cut by 30px at its (top|bottom)/);
  assert.match(gridLine(r.findings[4]), /by 40px to the right/);
  for (const f of r.findings) assert.doesNotMatch(gridLine(f), /undefined|;/);
});

test('a picture still arriving at the first look is no fault, and one that never comes still is', { skip, timeout: 120000 }, async () => {
  const live = (style) => `<div class="cc-thumb-live" style="flex: none; ${style}"></div>`;
  const r = await read(doc(tile('Late', '', live('width: 120px; height: 40px')) + tile('Empty', '', live('width: 80px; height: 20px')), { components: [] },
    `document.querySelectorAll('.cc-cgrid-stage').forEach(function (s) { s.__cgridK = s.querySelector('.cc-thumb-live'); s.__cgridSize = 'set'; });
     document.querySelector('[data-v=grid]').onclick = function () { setTimeout(function () { document.querySelector('.cc-thumb-live').style.background = '#246'; }, 700); };`));
  assert.deepEqual(r.findings.map((f) => [f.where, f.kind]), [['Empty', 'pictureempty']]);
});

test('the page places what a component paints in the middle, with room, whatever its own boxes do', { skip, timeout: 120000 }, async () => {
  const start = readFileSync(new URL('../templates/control-center/js/00-start.js', import.meta.url), 'utf8');
  const fns = start.slice(start.indexOf('  function cgridFit(view, k)'), start.indexOf("  // A slider's filled part"));
  assert.ok(fns.includes('function cgridFitNow('), 'read from the page itself');
  const live = (style, inside = '') => `<div class="cc-thumb-live" style="${style}">${inside}</div>`;
  const tiles = [
    tile('As tall as its stage', '', live('height: 100%', `<div style="${SHELF}"></div>`)),
    tile('Pinned top to bottom', '', live('', '<div style="position: fixed; top: 20px; bottom: 0; width: 120px; overflow: hidden; background: #246"><div style="height: 300px">Words</div></div>')),
    tile('A closed part beside it', '', live('display: flex', `<div style="${SHELF}"></div><div style="width: 200px; visibility: hidden">Menu</div>`)),
    tile('Taller than its stage', '', live('', '<div style="width: 120px; height: 500px; background: #246"></div>')),
    tile('Words for a screen reader', '', live('', `<div style="${SHELF}"></div><span style="position: absolute; width: 1px; height: 1px; overflow: hidden; white-space: nowrap; clip: rect(0, 0, 0, 0)">${'Words '.repeat(80)}</span>`)),
    tile('A page of words', '', live('', `<p style="margin: 0">${'Words '.repeat(400)}</p>`)),
    tile('Slides in', '', live('position: relative; width: 120px; height: 40px', '<style>@keyframes in { from { transform: translateY(150px) } }</style><div style="width: 120px; height: 40px; background: #246; animation: in 400ms"></div>')),
    tile('Pinned to its corner', '', live('width: 200px; height: 60px; background: #ddd', '<b style="position: absolute; right: 0; top: 0">x</b>')),
  ].join('');
  const r = await read(doc(tiles, { components: [] }, `var CGRID_RO = null;\n${fns}\ndocument.querySelectorAll('.cc-cgrid-stage').forEach(function (s) { s.__cgridK = s.querySelector('.cc-thumb-live'); cgridFit(s, s.__cgridK); });`));
  assert.equal(r.read, 8);
  assert.deepEqual(r.findings.map(gridLine), [], `at least ${ROOM}px round each, and within ${MIDDLE}px of the middle`);
});

test('what a page puts in a component is measured where its slot stands: its words, and what a part that scrolls cuts', { skip, timeout: 120000 }, async () => {
  const start = readFileSync(new URL('../templates/control-center/js/00-start.js', import.meta.url), 'utf8');
  const fns = start.slice(start.indexOf('  function cgridFit(view, k)'), start.indexOf("  // A slider's filled part"));
  const el = (style, root, inside) => `<div class="cc-thumb-live"><div style="${style}"><template shadowrootmode="open">${root}</template>${inside}</div></div>`;
  const tiles = [
    tile('A cell', '', el('display: contents', '<div style="padding: 8px"><slot></slot></div>', 'Total')),
    tile('A row that scrolls', '', el('width: 160px', '<div style="overflow: auto; display: flex"><slot></slot></div>', '<div style="flex: none; width: 900px; height: 40px; background: #246"></div>')),
    tile('Its colour comes later', '', '<div class="cc-thumb-live"><div style="width: 120px; height: 40px; background: #246"></div><div id="late" style="width: 120px; height: 60px"></div></div>'),
    tile('An icon button', '', '<div class="cc-thumb-live"><button style="all: unset; display: block; width: 40px; height: 40px"><span><template shadowrootmode="open"><svg width="40" height="40"><rect width="40" height="40"/></svg></template></span></button></div>'),
  ].join('');
  const html = doc(tiles, { components: [] }, `var CGRID_RO = null;\n${fns}\ndocument.querySelectorAll('.cc-cgrid-stage').forEach(function (s) { s.__cgridK = s.querySelector('.cc-thumb-live'); cgridFit(s, s.__cgridK); }); setTimeout(function () { document.getElementById('late').style.background = '#642'; }, 100);`);
  assert.deepEqual((await read(html)).findings.map(gridLine), []);
});

test('one that fades away inside its own shadow root gives its tile to the next of its cases, however long it takes', { skip, timeout: 120000 }, async () => {
  const start = readFileSync(new URL('../templates/control-center/js/00-start.js', import.meta.url), 'utf8');
  const fns = start.slice(start.indexOf('  function cgridFit(view, k)'), start.indexOf("  // A slider's filled part"));
  const fades = `<div class="cc-thumb-live"><div><template shadowrootmode="open"><style>@keyframes out { to { opacity: 0 } }</style><div style="${SHELF}; animation: out 1500ms forwards"></div></template></div></div>`;
  // The second tile only holds the look back until the first has faded.
  const html = doc(tile('A panel closing', '', fades) + tile('Held', '', ''), { components: [] }, `var CGRID_RO = null;\n${fns}
    var s = document.querySelector('.cc-cgrid-stage'), held = document.querySelectorAll('.cc-cgrid-stage')[1]; setTimeout(function () { held.innerHTML = '<span class="cc-thumb-none"></span>'; }, 3500);
    s.__cgridNext = function () { s.innerHTML = '<div class="cc-thumb-live" style="${SHELF}"></div>'; s.__cgridNext = null; s.__cgridK = s.firstChild; cgridFit(s, s.firstChild); }; s.__cgridK = s.firstElementChild; cgridFit(s, s.firstElementChild);`);
  assert.deepEqual((await read(html)).findings.map(gridLine), []);
});

test('one with nothing to see tries its other cases, then says so, whichever of them its data has', () => {
  const src = readFileSync(new URL('../templates/control-center/js/06-overview.js', import.meta.url), 'utf8');
  const at = src.indexOf('    var cases = (c.renders'), line = src.slice(at, src.indexOf('\n', at));
  const casesOf = new Function('c', `${line}\n return cases;`);
  assert.deepEqual(casesOf({ slotWords: { label: '<b>Label</b>' } }), ['<b>Label</b>'], 'a component with words for its places and no cases drawn');
  assert.deepEqual(casesOf({ renders: [{ markup: 'a' }, { markup: 'a' }, { markup: 'b' }, { markup: 'b' }], slotWords: { x: 'c' } }), ['b', 'c']);
  assert.deepEqual(casesOf({}), []);
});

test('a picture the page has still to draw is waited for, never read as an empty one', () => {
  const overview = readFileSync(new URL('../templates/control-center/js/06-overview.js', import.meta.url), 'utf8'), check = readFileSync(new URL('../lib/grid-pictures.mjs', import.meta.url), 'utf8');
  assert.match(overview, /function thumbsAll\(\)[\s\S]{0,700}toggleAttribute\('data-thumbs-due', more\)/, 'the page says while some are still due');
  assert.match(check, /#components\[data-thumbs-due\]/, 'and the check of the grid reads it');
});

test('a picture its own edge cuts is as wide as shows it whole, drawn smaller', { skip, timeout: 120000 }, async () => {
  const start = readFileSync(new URL('../templates/control-center/js/00-start.js', import.meta.url), 'utf8');
  const fns = start.slice(start.indexOf('  function cgridFit(view, k)'), start.indexOf("  // A slider's filled part"));
  const { wsUrl, kill } = await launchChrome(CHROME, { tmpPrefix: 'cc-grid-own-edge-' }), { send, close } = await connectCDP(wsUrl);
  try {
    const { sessionId } = await openPage(send, 'about:blank');
    // What it holds is out of the flow, so no width the browser gives it makes room for that; the second is cut at any width.
    const html = doc(tile('Bar', '', '<div class="cc-thumb-live" style="position: relative; box-sizing: border-box; min-width: 280px; height: 40px; overflow: clip; background: #246"><b style="position: absolute; left: 0; width: 310px; height: 20px; background: #a30"></b></div>') + tile('Sheet', '', '<div class="cc-thumb-live" style="position: relative; width: 280px; height: 40px; overflow: clip; background: #246"><b style="position: absolute; left: 0; width: 120%; height: 20px; background: #a30"></b></div>'), { components: [] },
      `var CGRID_RO = null;\n${fns}\ndocument.querySelectorAll('.cc-cgrid-stage').forEach(function (s) { s.__cgridK = s.querySelector('.cc-thumb-live'); cgridFit(s, s.__cgridK); });`);
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 900, deviceScaleFactor: 1, mobile: false }, sessionId);
    await send('Page.navigate', { url: 'data:text/html;charset=utf-8;base64,' + Buffer.from(html.replace('repeat(3,300px)', '300px')).toString('base64') }, sessionId);
    assert.ok(await waitForTrue(send, sessionId, 'document.readyState === "complete" && !!window.CC_DATA', { attempts: 200, intervalMs: 50, tolerateErrors: true }));
    const [bar, sheet] = (await send('Runtime.evaluate', { returnByValue: true, expression: `[...document.querySelectorAll('.cc-thumb-live')].map((k) => ({ past: k.scrollWidth - k.clientWidth, width: k.offsetWidth, drawn: Math.round(k.getBoundingClientRect().width) }))` }, sessionId)).result.value;
    assert.ok(bar.past <= 1, `cut by ${bar.past}px`);
    assert.ok(bar.drawn < 300, `drawn ${bar.drawn}px wide in a tile of 300`);
    assert.equal(sheet.width, 320, 'one no width shows whole keeps the 20rem a picture that fills its tile is given');
  } finally { close(); kill(); }
});
