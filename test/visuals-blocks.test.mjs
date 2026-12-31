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
// The words the control center writes about the system: in its own type, never the system's.
const LABELS = '.cc-bk-tick-pill, .cc-bk-rl-t, .cc-bk-rl-cap > b, .cc-bk-cr-cap > b, .cc-bk-dur-title, .cc-bk-col-head > b, .cc-bk-tm-note, .cc-bk-dp-name';
const ORDER = ['colours', 'greys', 'status', 'values', 'corners', 'type', 'motion', 'depth', 'icon'];

// The demo system, its colour package beside it holding the ramps given.
async function visuals(ramps, css = '', { typeInFigma = true, tag = 0, type = null, wide = 0, night = null } = {}) {
  const dir = fixtureProject(join(ENGINE, 'test', 'fixtures', 'demo-ds'), 'cc-visuals-'), pkg = join(dir, 'node_modules', '@acme', 'colors');
  mkdirSync(pkg, { recursive: true });
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: '@acme/react' }));
  writeFileSync(join(pkg, 'package.json'), JSON.stringify({ name: '@acme/colors', main: 'index.js' }));
  writeFileSync(join(pkg, 'index.js'), `module.exports = ${JSON.stringify(ramps)};`);
  if (type) for (const [n, code] of Object.entries(type)) {
    const at = join(dir, 'node_modules', '@acme', n); mkdirSync(at, { recursive: true });
    writeFileSync(join(at, 'package.json'), JSON.stringify({ name: `@acme/${n}`, main: 'index.js' })); writeFileSync(join(at, 'index.js'), code);
  }
  appendFileSync(join(dir, 'src', 'theme.css'), css);
  const structure = join(dir, 'src', 'figma-structure.snapshot.json'), held = JSON.parse(readFileSync(structure, 'utf8')), inIt = held.components ?? held;
  inIt['Tag - Quiet'] = { h: 32, radiusPx: [tag], strokeOnDefault: false };
  writeFileSync(structure, JSON.stringify(held));
  if (night) {
    const vars = join(dir, 'src', 'figma-vars.snapshot.json'), all = JSON.parse(readFileSync(vars, 'utf8'));
    Object.assign(all.color.dark, night); writeFileSync(vars, JSON.stringify(all));
  }
  if (!typeInFigma) {
    const snapshot = join(dir, 'src', 'figma-vars.snapshot.json');
    writeFileSync(snapshot, JSON.stringify({ ...JSON.parse(readFileSync(snapshot, 'utf8')), typography: {} }));
  }
  const r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center', '--no-a11y-bake'], { cwd: dir, encoding: 'utf8', timeout: budget(250000), env: { ...process.env, NO_COLOR: '1' } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const browser = await launchChrome(CHROME, { tmpPrefix: 'cc-visuals-' }), { send, close } = await connectCDP(browser.wsUrl);
  try {
    const url = pathToFileURL(join(dir, '.design-system-engine-out', 'control-center', 'index.html')).href + '#identity';
    // Its width set before it opens: widened after, a busy computer read what was fitted to the narrower window.
    const { sessionId } = await openPage(send, wide ? 'about:blank' : url);
    const ready = `!!document.querySelector('#identity [data-bk-block]')`;
    if (wide) await send('Emulation.setDeviceMetricsOverride', { width: wide, height: 900, deviceScaleFactor: 1, mobile: false }, sessionId), await send('Page.navigate', { url }, sessionId);
    assert.ok(await waitForTrue(send, sessionId, ready, { attempts: 400, intervalMs: 50, tolerateErrors: true }), ready);
    const a = await send('Runtime.evaluate', { returnByValue: true, awaitPromise: true, expression: `(async () => {
      const kit = document.querySelector('#identity [data-bk-block]').parentElement, hex = /#[0-9a-f]{6}/gi;
      const pill = kit.querySelector('.cc-bk-tick-pill');
      const px = () => [...kit.querySelectorAll('.cc-tm-px')].map((e) => Number(e.textContent));
      // The scale walks through the sizes by itself: choosing one holds it, so a slow computer reads the first and not the next.
      const bps = [...kit.querySelectorAll('.cc-bk-tm-bps i')]; if (bps[0]) bps[0].click();
      const sizes = px(), last = bps[bps.length - 1]; if (last) last.click();
      const wide = px();
      await new Promise((ok) => setTimeout(ok, 900));   // the sizes eased to where they stand
      const scale = [...kit.querySelectorAll('.cc-bk-tm-row')].map((r) => { const e = r.querySelector('.cc-bk-tm-say'); return { say: e.textContent, at: parseFloat(getComputedStyle(e).fontSize), css: e.style.fontSize, font: getComputedStyle(e).fontFamily.split(',')[0].replace(/["']/g, ''), cut: e.scrollWidth > e.clientWidth + 1, shown: (r.querySelector('.cc-tm-shown:not([hidden])') || {}).textContent || '' }; });
      const tall = !!kit.querySelector('.cc-bk-tm.is-tall'), fluid = [...kit.querySelectorAll('.cc-bk-tm-fluid')].map((e) => e.innerText.replace(/\\s+/g, ' ').trim()), how = (kit.querySelector('.cc-tm-how') || {}).textContent;
      const ty = [...document.querySelectorAll('#typography tr[data-ty-row]')].map((e) => e.innerText || e.textContent);
      const lines = [...document.querySelectorAll('#typography tr[data-ty-row] .cc-ty-sample span')].map((e) => e.style.lineHeight);
      const fams = [...document.querySelectorAll('#typography .cc-ty-family')].map((e) => [e.querySelector('.cc-ty-fam-name').textContent, (e.querySelector('.cc-ty-var') || {}).textContent, getComputedStyle(e.querySelector('.cc-ty-aa')).fontFamily.split(',')[0].replace(/"/g, '')]);
      location.hash = '#typography'; await new Promise((ok) => setTimeout(ok, 300));
      const tops = [...document.querySelectorAll('#typography .cc-ty-family')].map((e) => Math.round(e.getBoundingClientRect().top));
      const tail = (e) => { const c = getComputedStyle(e); return c.overflowY; }, row = document.querySelector('#typography tr[data-ty-row]'), cut = [row && tail(row.querySelector('.cc-ty-sample span'))];
      if (row) { row.click(); await new Promise((ok) => setTimeout(ok, 300)); const s = document.querySelector('#cc-ty-panel .cc-ty-sample > span'); cut.push(s && tail(s)); }
      const first = (e) => getComputedStyle(e).fontFamily, own = first(document.querySelector('.cc-layout'));
      const labels = [...kit.querySelectorAll(${JSON.stringify(LABELS)})].map((e) => [e.className || e.parentElement.className, first(e) === own]);
      return { labels, scale, tall, fluid, how, fams, tops, cut, bps: bps.map((e) => e.textContent), wide, ty, lines, pill: pill && getComputedStyle(pill).borderTopLeftRadius, blocks: [...kit.children].map((e) => e.getAttribute('data-bk-block')), greys: [...kit.querySelectorAll('.cc-bk-wall > span')].map((e) => e.textContent),
        sizes, durations: kit.querySelectorAll('.cc-bk-durs > i').length, curves: kit.querySelectorAll('.cc-bk-curve').length, layers: [...kit.querySelectorAll('.cc-bk-dp-call')].map((e) => e.textContent.slice(2)).reverse(),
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
  assert.ok(v.labels.length > 6, String(v.labels.length));
  assert.deepEqual(v.labels.filter(([, own]) => !own), [], 'what the control center writes is in its own type, a sample of the system’s in the system’s');
  assert.deepEqual(v.bps, [], 'no breakpoint to choose where none changes a size');
  assert.deepEqual(v.sizes, [54, 14], 'text styles Figma does not hold, at the sizes the CSS gives them, even set inside one component');
  assert.ok(v.blocks.length > 0 && !v.blocks.includes('greys'), v.blocks.join());
  assert.deepEqual(v.blocks, ORDER.filter((b) => v.blocks.includes(b)));
});

test('a ramp only another theme sets is never taken for this one’s greys', { skip, timeout: budget(300000) }, async () => {
  const v = await visuals({ blue: BLUE }, '', { night: { 'base/dusk/100': '#aabbee', 'base/dusk/200': '#7788cc', 'base/dusk/300': '#334499' } });
  assert.deepEqual([v.greys, v.blocks.includes('greys')], [[], false]);
  assert.ok(v.blocks.includes('colours'));
});

test('every typeface of the system is named and drawn as its own, side by side, and no letter of a sample is cut', { skip, timeout: budget(300000) }, async () => {
  // Two faces only a component's own rule names: the page has no such variable at its root.
  const css = `\n:root { --ac-heading-07-font-size: 4rem; --ac-heading-07-line-height: 1.05; --ac-body-01-font-size: 14px; --ac-body-01-line-height: 1.4; }
.snippet { --ac-code-01-font-size: 12px; --ac-code-01-line-height: 1.3; --ac-code-01-font-family: 'Acme Mono', monospace; }
.quote { --ac-quotation-01-font-size: 20px; --ac-quotation-01-line-height: 1.3; --ac-quotation-01-font-family: 'Acme Serif', serif; }\n`;
  const v = await visuals({ blue: BLUE }, css, { typeInFigma: false });
  assert.equal(v.fams.length, 3, JSON.stringify(v.fams));
  assert.deepEqual(v.fams.slice(1).map((f) => f[0]).sort(), ['Acme Mono', 'Acme Serif']);
  assert.equal(v.fams[0][1], '2 text styles', 'the styles that name none are in the system’s own family');
  for (const f of v.fams) { assert.equal(f[2], f[0], 'drawn in the face it names'); assert.notEqual(f[0], 'Schibsted Grotesk', 'never the page’s own typeface'); }
  assert.equal(v.tops[0], v.tops[1], `side by side, as many as fit: ${v.tops}`);
  assert.deepEqual(v.cut, ['visible', 'visible'], 'nothing cut above or below, in the table and in the panel');
});

test('text styles that change by breakpoint in the system’s own type package do so in Visuals and on the Typography page', { skip, timeout: budget(300000) }, async () => {
  const css = '\n:root { --ac-heading-07-font-size: 2rem; --ac-heading-07-line-height: 1.25; --ac-body-01-font-size: 14px; --ac-body-01-line-height: 1.4; }\n';
  const v = await visuals({ blue: BLUE }, css, { typeInFigma: false, type: { layout: "exports.breakpoints = { sm: { width: '20rem' }, md: { width: '42rem' }, max: { width: '99rem' } };",
    type: "exports.heading07 = { fontSize: '2rem', lineHeight: 1.25, breakpoints: { md: { fontSize: '3rem' }, max: { fontSize: '4rem', lineHeight: 1.1 } } }; exports.body01 = { fontSize: '14px', lineHeight: 1.4 };" } });
  assert.deepEqual(v.bps, ['SM', 'MD', 'MAX']);
  assert.deepEqual([v.sizes, v.wide], [[32, 14], [64, 14]], 'the largest grows, the body stays');
  assert.equal(v.ty.length, 2);
  assert.deepEqual(v.lines, ['1.1', '1.4'], 'so many times the letters, never as many pixels');
  assert.match(v.ty[0].replace(/\s+/g, ' '), /heading 07.*4rem → 2rem.*1\.1 → 1\.25/);
});

// Its faces are on no computer, so the words are measured in whatever the page draws them in.
test('a scale too large for its words keeps every size, whole and in its own font, and a size that follows its box stands apart', { skip, timeout: budget(300000) }, async () => {
  const st = (name, size, family) => ` --ac-${name}-font-size: ${size}; --ac-${name}-line-height: 1; --ac-${name}-font-family: ${family};`;
  const css = `\n:root {${st('display-01', '11rem', 'NoSuchFace')}${st('display-02', '7rem', 'NoSuchFace')}${['80', '72', '64', '56', '48', '40', '32', '24'].map((n, i) => st(`heading-0${i + 1}`, `${n}px`, 'NoSuchFace')).join('')}${st('body-01', '1rem', 'OtherNoFace')}${st('display-03', 'clamp(2.5rem, 15cqi, 20rem)', 'NoSuchFace')}${st('label-09', 'clamp(10cqi, calc(130cqi / 6), 24cqi)', 'NoSuchFace')} }\n`;
  const v = await visuals({ blue: BLUE }, css, { typeInFigma: false });
  assert.deepEqual([v.sizes[0], v.sizes.at(-1), v.sizes.length], [176, 16, 8], 'eight at most, the body size always one');
  assert.equal(v.tall, true);
  assert.deepEqual(v.scale.filter((r) => r.cut), [], 'no word cut');
  for (const [i, r] of v.scale.entries()) assert.ok(parseFloat(r.css) === v.sizes[i] || /^shown at \d+%$/.test(r.shown), `${v.sizes[i]}: ${JSON.stringify(r)}`);
  for (let i = 1; i < v.scale.length; i++) assert.ok(parseFloat(v.scale[i].css) <= parseFloat(v.scale[i - 1].css), 'a larger size never reads smaller');
  assert.equal(v.scale[0].font, 'NoSuchFace'); assert.equal(v.scale.at(-1).font, 'OtherNoFace');
  assert.ok(v.fluid.some((s) => /40–320px, 15% of its container/.test(s)) && v.fluid.some((s) => /10–24% of its container/.test(s)), JSON.stringify(v.fluid));
  assert.match(v.how, /^11× the size/);
});
test('a scale whose words fit stands as it always has', { skip, timeout: budget(300000) }, async () => {
  const v = await visuals({ blue: BLUE }, '\n:root { --ac-heading-07-font-size: 28px; --ac-heading-07-line-height: 1.25; --ac-body-01-font-size: 14px; --ac-body-01-line-height: 1.4; }\n', { typeInFigma: false, wide: 1600 });
  assert.equal(v.tall, false, JSON.stringify(v.scale)); assert.deepEqual(v.fluid, []);
  assert.deepEqual(v.scale.map((r) => [r.css, r.shown]), [['28px', ''], ['14px', '']]);
  assert.match(v.scale[0].say, /%|system/, 'its own words');
});
