// The icons as the Iconography page and Visuals draw them, on a system whose icons are lines, some with no colour of
// their own and one on a canvas far larger than an icon (foundation-pictures.mjs reads what is painted), and the copy
// Inspect draws of a component that lives in its shadow root.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { findChrome, launchChrome, connectCDP, openPage, waitForTrue } from '../lib/cdp.mjs';
import { templateText } from '../lib/control-center-template.mjs';
import { FOUNDATION_KINDS, foundationExpression, foundationLine } from '../lib/foundation-pictures.mjs';
import { budget, tempDir } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const CHROME = findChrome({ playwright: true });
const skip = CHROME && typeof WebSocket !== 'undefined' ? false : 'no Chrome available';
async function inPage(url, fn) {
  const browser = await launchChrome(CHROME, { tmpPrefix: 'cc-foundations-' }), { send, close } = await connectCDP(browser.wsUrl);
  try {
    const { sessionId } = await openPage(send, url);
    await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false }, sessionId);
    const run = async (expression) => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId); assert.ok(!r.exceptionDetails, JSON.stringify(r.exceptionDetails)); return r.result.value; };
    return await fn(run, (expression) => waitForTrue(send, sessionId, expression, { attempts: 400, intervalMs: 50, tolerateErrors: true }), (width) => send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false }, sessionId));
  } finally { close(); browser.kill(); }
}

test('icons drawn with lines are seen, in the words’ colour and at an icon’s size', { skip, timeout: budget(300000) }, async () => {
  const dir = tempDir('cc-foundations-');
  cpSync(join(ENGINE, 'test', 'fixtures', 'harbor-ds'), dir, { recursive: true });
  mkdirSync(join(dir, 'src', 'icons'), { recursive: true });
  const icon = (name, body, box = 24, more = '') => writeFileSync(join(dir, 'src', 'icons', `${name}.svg`), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${box} ${box}"${more}>${body}</svg>`);
  const lined = ' fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
  for (const [n, d] of Object.entries({ hatch: 'M5 5h14v14H5z', oar: 'M4 20 20 4M14 4h6v6', knot: 'M4 12h6M14 12h6M12 4v16', sail: 'M12 3v18M12 5l7 11h-7' })) icon(n, `<g${lined}><path d="${d}"/></g>`);
  icon('gull', '<path d="M3 3h18v18H3z"/>');
  icon('kraken', '<path d="M40 40h432v432H40z"/>', 512);
  const r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center', '--no-a11y-bake'], { cwd: dir, encoding: 'utf8', timeout: budget(250000), env: { ...process.env, NO_COLOR: '1', FIGMA_TOKEN: '' } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  await inPage(pathToFileURL(join(dir, '.design-system-engine-out', 'control-center', 'index.html')).href + '#iconography', async (run, until) => {
    assert.ok(await until(`document.querySelectorAll('#iconography .icon-chip svg').length >= 6`), 'the icons');
    const seen = await run(`Object.fromEntries([...document.querySelectorAll('#iconography .icon-chip')].map((c) => { const s = c.querySelector('svg'), cs = getComputedStyle(s); return [c.querySelector('.color-chip-value').textContent.trim(), [Math.round(s.getBoundingClientRect().height), cs.fill === cs.color]]; }))`);
    for (const n of ['gull', 'kraken']) { const k = Object.keys(seen).find((x) => x.includes(n)); assert.deepEqual(seen[k], [24, true], `${n}: ${JSON.stringify(seen)}`); }
    assert.deepEqual(await run(foundationExpression('iconography')), []);
    // On Visuals, its lines as thick as drawn in the squares, and the large one there to see.
    await run(`location.hash = '#identity'`);
    assert.ok(await until(`!!document.querySelector('.cc-bk-lens-icon')`), 'the icon drawn large');
    assert.deepEqual(await run(foundationExpression('identity')), []);
    assert.equal(await run(`[...document.querySelectorAll('.cc-bk-lens-sw path')].every((p) => getComputedStyle(p).strokeWidth === '2px' && getComputedStyle(p).vectorEffect === 'none')`), true, 'its own line, never the page’s hairline');
    // The fault this page had: every line of it the page's hairline, the rest masked away.
    await run(`document.head.insertAdjacentHTML('beforeend', '<style>.cc-bk-lens-icon * { stroke-width: 0 !important; }</style>')`);
    assert.deepEqual((await run(foundationExpression('identity'))).map((f) => f.kind), ['iconunseen']);
  });
});

test('each finding is said in words', () => {
  const each = { iconcolour: { drawn: 'black', words: 'white' }, iconsize: { width: 512, height: 540 }, samplecrowded: { need: 600, room: 200, beside: 4 }, iconunseen: {} };
  assert.deepEqual(Object.keys(each).sort(), [...FOUNDATION_KINDS].sort());
  for (const [kind, f] of Object.entries(each)) { const s = foundationLine({ kind, where: 'gull', ...f }); assert.match(s, /gull/); assert.doesNotMatch(s, /undefined|;/); }
  assert.equal(foundationExpression('tokens'), null);
});

test('a copy of a component keeps what its shadow roots draw, and its parts are read through its slots', { skip, timeout: budget(120000) }, async () => {
  const t = templateText(), i = t.indexOf('  // A copy of a drawing with everything it draws'), j = t.indexOf('  function deepHolds(', i);
  assert.ok(i >= 0 && j > i);
  const got = await inPage('about:blank', (run) => run(`(() => {
    ${t.slice(i, j)}
    document.body.innerHTML = '<div id="live"></div><div id="copy"></div>';
    const host = document.createElement('acme-dock'); host.innerHTML = 'Moor<b slot="end">Now</b>';
    host.attachShadow({ mode: 'open' }).innerHTML = '<style>.rail{padding:9px}</style><div class="rail"><p><slot></slot></p><acme-buoy style="display:contents"><slot name="end"></slot></acme-buoy></div>';
    const buoy = host.shadowRoot.querySelector('acme-buoy'); buoy.attachShadow({ mode: 'open' }).innerHTML = '<i class="ring"><slot></slot></i>';
    const sheet = new CSSStyleSheet(); sheet.replaceSync('.ring{color:rgb(1, 2, 3)}'); buoy.shadowRoot.adoptedStyleSheets = [sheet];
    live.append(host); const c = deepCopy(host); copy.append(c);
    const rail = drawnKids(c)[0], ring = drawnParts(rail)[1], b = c.querySelector('b');
    return { rail: rail.className, pad: getComputedStyle(rail).paddingTop, parts: drawnParts(rail).map((x) => x.localName), ring: getComputedStyle(ring).color, same: c.getBoundingClientRect().height === host.getBoundingClientRect().height,
      inRing: drawnKids(ring)[0] === b, up: drawnUp(b) === ring, holds: drawnHolds(c, b), words: shownWords(rail), box: drawnBox(drawnKids(rail)[1]).width > 0, live: host.shadowRoot.querySelector('.rail') !== rail };
  })()`));
  assert.deepEqual(got, { rail: 'rail', pad: '9px', parts: ['p', 'i'], ring: 'rgb(1, 2, 3)', same: true, inRing: true, up: true, holds: true, words: 'MoorNow', box: true, live: true });
});

test('on a phone a text style\u2019s sample wraps to all its words, and on a wide screen it is one line', { skip, timeout: budget(120000) }, async () => {
  const css = readFileSync(join(ENGINE, 'templates', 'control-center', 'css', '08-foundations.css'), 'utf8'), f = join(tempDir('cc-type-phone-'), 'page.html');
  writeFileSync(f, `<!doctype html><meta charset="utf-8"><style>body{margin:0}table{width:100%}${css}</style><div class="cc-ty-table"><table><thead><tr><th>Style</th><th>Preview</th></tr></thead><tbody><tr><td>Tide</td><td class="cc-ty-sample"><div class="cc-ty-room"><span style="font-size:60px">The tide comes in twice a day at the harbour, and the boats wait for it</span></div></td></tr></tbody></table></div>`);
  await inPage(pathToFileURL(f).href, async (run, until, size) => {
    const read = `(() => { const e = document.querySelector('.cc-ty-room > span'); return [getComputedStyle(e).whiteSpace, e.scrollWidth > e.clientWidth + 1].join(); })()`;
    await size(1280); assert.equal(await run(read), 'nowrap,true');
    await size(360); assert.ok(await until(`${read} === 'normal,false'`), `every word of it: ${await run(read)}`);
  });
});

test('a large sample with only its size and the row’s arrow beside it is no fault, and one with a column of values still there is', { skip, timeout: budget(60000) }, async () => {
  const page = (more) => `data:text/html,${encodeURIComponent(`<!doctype html><section id="typography"><div class="cc-ty-table"><table><thead><tr><th>Style</th><th>Preview</th><th>Size</th>${more ? '<th>Weight</th>' : ''}<th class="cc-row-go"><span>Open</span></th></tr></thead><tbody><tr><td>display</td><td class="cc-ty-sample"><span style="display:block;width:200px;overflow:hidden;white-space:nowrap;font-size:90px">The quick brown fox jumps</span></td><td>90px</td>${more ? '<td>700</td>' : ''}<td></td></tr></tbody></table></div></section>`)}`;
  for (const [more, want] of [[false, []], [true, [['samplecrowded', 1]]]]) await inPage(page(more), async (run, until) => {
    assert.ok(await until(`!!document.querySelector('.cc-ty-sample span')`));
    assert.deepEqual((await run(foundationExpression('typography'))).map((f) => [f.kind, f.beside]), want);
  });
});
