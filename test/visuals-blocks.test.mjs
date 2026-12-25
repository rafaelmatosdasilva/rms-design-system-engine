// Visuals shows the same blocks for every system and nothing else: a block whose values a system does not have is left
// out, its greys are the only ramp, and every colour written on the page is one the system's Figma or code holds.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { fixtureProject, budget } from './helpers.mjs';
import { findChrome, launchChrome, connectCDP, openPage, waitForTrue } from '../lib/cdp.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const CHROME = findChrome({ playwright: true });
const skip = CHROME && typeof WebSocket !== 'undefined' ? false : 'no Chrome available';
const ORDER = ['colours', 'greys', 'status', 'values', 'corners', 'type', 'motion', 'depth', 'icon'];

// The demo system, its colour package beside it holding the ramps given.
async function visuals(ramps, css = '', { typeInFigma = true, tag = 0 } = {}) {
  const dir = fixtureProject(join(ENGINE, 'test', 'fixtures', 'demo-ds'), 'cc-visuals-'), pkg = join(dir, 'node_modules', '@acme', 'colors');
  mkdirSync(pkg, { recursive: true });
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: '@acme/react' }));
  writeFileSync(join(pkg, 'package.json'), JSON.stringify({ name: '@acme/colors', main: 'index.js' }));
  writeFileSync(join(pkg, 'index.js'), `module.exports = ${JSON.stringify(ramps)};`);
  appendFileSync(join(dir, 'src', 'theme.css'), css);
  const structure = join(dir, 'src', 'figma-structure.snapshot.json'), held = JSON.parse(readFileSync(structure, 'utf8')), inIt = held.components ?? held;
  inIt['Tag - Quiet'] = { h: 32, radiusPx: [tag], strokeOnDefault: false };
  writeFileSync(structure, JSON.stringify(held));
  if (!typeInFigma) {
    const snapshot = join(dir, 'src', 'figma-vars.snapshot.json');
    writeFileSync(snapshot, JSON.stringify({ ...JSON.parse(readFileSync(snapshot, 'utf8')), typography: {} }));
  }
  const r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center', '--no-a11y-bake'], { cwd: dir, encoding: 'utf8', timeout: budget(250000), env: { ...process.env, NO_COLOR: '1' } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const browser = await launchChrome(CHROME, { tmpPrefix: 'cc-visuals-' }), { send, close } = await connectCDP(browser.wsUrl);
  try {
    const { sessionId } = await openPage(send, pathToFileURL(join(dir, '.design-system-engine-out', 'control-center', 'index.html')).href + '#identity');
    const ready = `!!document.querySelector('#identity [data-bk-block]')`;
    assert.ok(await waitForTrue(send, sessionId, ready, { attempts: 400, intervalMs: 50, tolerateErrors: true }), ready);
    const a = await send('Runtime.evaluate', { returnByValue: true, expression: `(() => {
      const kit = document.querySelector('#identity [data-bk-block]').parentElement, hex = /#[0-9a-f]{6}/gi;
      const pill = kit.querySelector('.cc-bk-tick-pill');
      return { pill: pill && getComputedStyle(pill).borderTopLeftRadius, blocks: [...kit.children].map((e) => e.getAttribute('data-bk-block')), greys: [...kit.querySelectorAll('.cc-bk-wall > span')].map((e) => e.textContent),
        sizes: [...kit.querySelectorAll('.cc-tm-px')].map((e) => Number(e.textContent)), durations: kit.querySelectorAll('.cc-bk-durs > i').length, curves: kit.querySelectorAll('.cc-bk-curve').length, layers: [...kit.querySelectorAll('.cc-bk-dp-call')].map((e) => e.textContent.slice(2)).reverse(),
        shown: [...new Set((kit.textContent.match(hex) || []).map((h) => h.toLowerCase()))],
        held: [...new Set((JSON.stringify([window.CC_DATA.allVars, window.CC_DATA.coloursFromPackage || []]).match(hex) || []).map((h) => h.toLowerCase()))] };
    })()` }, sessionId);
    assert.ok(!a.exceptionDetails, JSON.stringify(a.exceptionDetails));
    return a.result.value;
  } finally { close(); browser.kill(); }
}
const STONE = Object.fromEntries(Array.from({ length: 24 }, (_, i) => { const h = (250 - i * 10).toString(16).padStart(2, '0'); return [(i + 1) * 10, `#${h}${h}${h}`]; }));
const BLUE = { 10: '#eef4ff', 50: '#3366ff', 90: '#001144' };

test('a colour package gives Visuals its greys and none of its other ramps, and every colour shown is one the system holds', { skip, timeout: budget(300000) }, async () => {
  const v = await visuals({ blue: BLUE, stone: STONE, green: { 10: '#dffbe6', 50: '#24a249', 90: '#022d0e' } }, '', { tag: 3 });
  assert.equal(v.pill, '3px', 'the corners of the system’s own tag');
  assert.deepEqual(v.blocks, ORDER.filter((b) => v.blocks.includes(b)), 'only the page’s own blocks, each once, in their order');
  assert.deepEqual(v.greys, Object.entries(STONE).map(([k, h]) => `Stone ${k}${h.toUpperCase()}`), 'its greys whole, however many');
  assert.ok(v.shown.length > 0);
  assert.deepEqual(v.shown.filter((h) => !v.held.includes(h)), [], 'no colour from nowhere');
});

test('a system with more than the page shows gets the page’s own share of it, and one with no greys no ramp at all', { skip, timeout: budget(300000) }, async () => {
  const many = Array.from({ length: 9 }, (_, i) => `--duration-${i + 1}: ${(i + 1) * 70}ms; --easing-${i + 1}: cubic-bezier(0.${i + 1}, 0, 0.2, 1);`).join(' ');
  const v = await visuals({ blue: BLUE }, `\n:root { ${many} }\n.banner { --ac-heading-07-font-size: 3.375rem; --ac-heading-07-line-height: 1.19; --ac-productive-heading-07-font-size: 54px; --ac-productive-heading-07-line-height: 1.2; --ac-body-01-font-size: 0.875rem; --ac-body-01-font-weight: 400; }\n`, { typeInFigma: false, tag: 16 });
  assert.ok(parseFloat(v.pill) > 100, `a tag round at its own height is a pill: ${v.pill}`);
  assert.deepEqual([v.durations, v.curves], [6, 4]);
  assert.deepEqual(v.sizes, [54, 14], 'text styles Figma does not hold, at the sizes the CSS gives them, even set inside one component');
  assert.ok(v.blocks.length > 0 && !v.blocks.includes('greys'), v.blocks.join());
  assert.deepEqual(v.blocks, ORDER.filter((b) => v.blocks.includes(b)));
});
