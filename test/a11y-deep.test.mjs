// Stage 4: the deeper accessibility checks. One small page breaks each rule once; the check must
// name each problem, and leave the parts that are fine alone. Browser cases need Chrome.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { makeFixture, runGate, budget, standIn, jsonFrom } from './helpers.mjs';
import { contractSemantics, sameRole, A11Y_GUIDE, groupSame, a11yItemLine, makeStep, pageLoadedExpression, pageShare, stoppedOn, PER_COMPONENT_SEC } from '../lib/a11y-check.mjs';
import { stateContrastFindings, tokenContrastFindings, tintedVars } from '../lib/contrast-check.mjs';
import { deriveContrastPairs } from '../lib/pair-derive.mjs';
import { findChrome } from '../lib/cdp.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const CHROME = findChrome({ playwright: true });
const HAS_CHROME = !!CHROME && typeof WebSocket !== 'undefined';

test('semantics: the contract names a role by element or aria, and Chrome role names are matched', () => {
  const dir = makeFixture({ 'contract.authored.json': { components: { Chip: { semantics: { element: 'button' } }, Menu: { semantics: { element: 'div', aria: { role: 'menu' } } }, Pic: { semantics: { element: 'img' } } } } });
  assert.deepEqual(contractSemantics(dir), { Chip: 'button', Menu: 'menu', Pic: 'img' });
  assert.equal(sameRole('image', 'img'), true);
  assert.equal(sameRole('generic', 'button'), false);
  for (const k of ['target', 'tabtrap', 'tabindex', 'escape', 'focusreturn', 'heading', 'motion', 'forcedfocus', 'spacing', 'reflow', 'semantics']) assert.ok(A11Y_GUIDE[k]?.fix, k);
});

test('token contrast: see-through text is blended, disabled pairs and see-through backgrounds are left out', () => {
  const r = tokenContrastFindings([{ text: 't', bg: 'b' }, { text: 'x', bg: 'glass' }], (n) => ({ t: '#00000040', b: '#ffffff', x: '#000000', glass: '#ffffff80' }[n]));
  assert.equal(r.checked, 1);
  assert.equal(r.findings[0].ratio < 4.5, true);            // 25% black on white is faint, not 21:1
  const names = ['card/text/disabled/color', 'card/background/disabled/color', 'card/border/color', 'card/divider/color', 'card/background/color'];
  assert.deepEqual(deriveContrastPairs(names), []);                                  // borders are opt-in
  const pairs = deriveContrastPairs(names, { boundaries: true });
  assert.deepEqual(pairs.map((p) => p.name), ['card/border/color on card/background/color']);   // never the divider
  assert.equal(pairs[0].large, true);                      // a border needs 3:1
});

test('state contrast: every mode and every produced state, disabled and pageless cases exempt', () => {
  const code = { components: {
    chip: { instance: { hasText: true }, props: { fontSize: { value: '12px' } }, colors: { light: { color: 'rgb(0, 0, 0)', backgroundColor: 'rgb(255, 255, 255)' }, dark: { color: 'rgb(90, 90, 90)', backgroundColor: 'rgb(60, 60, 60)' } },
      states: { 'State=Hover': { produced: 'forced :hover', changed: { color: { value: 'rgb(200, 200, 200)' } } }, 'State=Disabled': { produced: 'class .disabled', changed: { color: { value: 'rgb(230, 230, 230)' } } }, 'State=Selected': { produced: 'found an element already in this state (app)', changed: { color: { value: 'rgb(250, 250, 250)' } } } } },
    swatch: { instance: { hasText: false }, colors: { light: { color: 'rgb(0, 0, 0)', backgroundColor: 'rgb(0, 0, 0)' } } },
  } };
  const r = stateContrastFindings(code);
  assert.deepEqual(r.findings.map((f) => `${f.component}|${f.state}|${f.mode}`), ['chip|default|dark', 'chip|State=Hover|light']);
});

// The --json result of a page check; a page that was not checked fails with the reason, never as a JSON error.
// Each check below is given the five minutes the rest of the suite gives a browser run, scaled by the machine
// (budget), not the two it had: a page check on a runner carrying six suites reached two minutes and was killed, and
// the run then said a11y-check had printed nothing, with nothing wrong. A longer limit only delays a real hang.
const pageResult = (out) => {
  const at = out.indexOf('{');
  // Nothing at all is this test's own time limit stopping the check, not the check printing badly: say so, or the
  // next person reads a busy machine as a broken engine and goes looking in a11y-check for a fault that is not there.
  assert.ok(at > -1, out.trim()
    ? `a11y-check printed no JSON:\n${out}`
    : 'a11y-check printed nothing: this test stopped it at its own time limit, which a loaded machine reaches without anything being wrong (TIME_SCALE in helpers.mjs)');
  const d = JSON.parse(out.slice(at));
  assert.equal(d.notChecked, undefined, `a11y-check did not check the page: ${d.notChecked}`);
  return d;
};

test('page: target size, a positive tabindex, Escape, reduced motion, forced colours, text spacing, semantics', { skip: HAS_CHROME ? false : 'no Chrome available' }, () => {
  const page = `<!doctype html><html><head><style>
    body { font: 14px sans-serif; }
    .tiny { width: 16px; height: 16px; padding: 0; margin: 0; border: 0; }
    .big { width: 40px; height: 40px; }
    .spin { transition: transform 300ms; }
    .shadow:focus { outline: none; box-shadow: 0 0 0 3px #0055ff; }
    .box { height: 18px; overflow: hidden; width: 120px; line-height: 18px; }
    .chip { display: inline-block; }
  </style></head><body>
    <button class="tiny" aria-label="a">a</button><button class="tiny" aria-label="b">b</button>
    <button class="big" tabindex="3">Jump</button>
    <button class="spin">Spin</button>
    <button class="shadow">Shadow focus</button>
    <div class="box">Fits now</div>
    <div class="chip">Chip that is not a button</div>
    <div role="dialog" aria-label="d" style="position: fixed; bottom: 8px; right: 8px; background: #fff"><button>Inside</button></div>
    <div role="dialog" aria-label="specimen" id="specimen"><button>A dialog drawn in the page</button></div>
  </body></html>`;
  const dir = makeFixture({ 'page.html': page, 'contract.authored.json': { components: { Chip: { semantics: { element: 'button' } } } }, 'ds-config.json': { componentSelectors: { Chip: '.chip' } } });
  let out = '';
  try { out = execFileSync(process.execPath, [join(ENGINE, 'lib', 'a11y-check.mjs'), '--url', pathToFileURL(join(dir, 'page.html')).href, '--json'], { cwd: dir, encoding: 'utf8', timeout: budget(300000), env: { ...process.env, CHROME_PATH: CHROME } }); }
  catch (e) { out = e.stdout ?? ''; }
  const d = pageResult(out);
  const kinds = (k) => d.issues.filter((i) => i.issue === k).map((i) => i.selector);
  assert.equal(kinds('target').length, 2, out);                               // both 16×16 buttons, 16px apart
  assert.ok(kinds('tabindex').some((s) => s.startsWith('button')), out);
  assert.ok(kinds('escape').length === 1, out);                               // the dialog over the page
  assert.ok(!kinds('escape').some((x) => /specimen/.test(x)), out);
  assert.ok((d.notJudged ?? []).some((n) => /^Escape on div#specimen .*drawn open in the page with nothing that opened it/.test(n)), out);   // a picture of a dialog: said, never judged
  assert.ok(kinds('motion').some((s) => /spin/.test(s)), out);
  assert.ok(kinds('forcedfocus').some((s) => /button/.test(s)), out);           // a shadow-only focus ring
  assert.ok(kinds('spacing').some((s) => /box/.test(s)), out);
  assert.deepEqual(d.issues.filter((i) => i.issue === 'semantics').map((i) => [i.rendered, i.contract]), [['generic', 'button']], out);
});

test('page: target size on a 320px screen too: a control that shrinks on a phone is measured there', { skip: HAS_CHROME ? false : 'no Chrome available' }, () => {
  const page = `<!doctype html><html lang="en"><head><style>
    body { font: 14px sans-serif; margin: 0; }
    .shrink { width: 40px; height: 40px; padding: 0; margin: 0; border: 0; }
    @media (max-width: 400px) { .shrink { width: 16px; height: 16px; } }
    .tiny { width: 16px; height: 16px; padding: 0; margin: 0 0 0 40px; border: 0; }
  </style></head><body><main>
    <button class="shrink" aria-label="first">1</button><button class="shrink" aria-label="second">2</button>
    <p><button class="tiny" aria-label="x">x</button><button class="tiny" aria-label="y">y</button></p>
  </main></body></html>`;
  const dir = makeFixture({ 'page.html': page });
  let out = '';
  try { out = execFileSync(process.execPath, [join(ENGINE, 'lib', 'a11y-check.mjs'), '--url', pathToFileURL(join(dir, 'page.html')).href, '--json'], { cwd: dir, encoding: 'utf8', timeout: budget(300000), env: { ...process.env, CHROME_PATH: CHROME } }); }
  catch (e) { out = e.stdout ?? ''; }
  const d = pageResult(out);
  const targets = d.issues.filter((i) => i.issue === 'target');
  const narrow = targets.filter((i) => (i.modes ?? []).includes('320px wide'));
  assert.equal(narrow.length, 2, out);                                         // the two that shrink on a phone, side by side
  assert.ok(narrow.every((i) => /shrink/.test(i.selector) && i.size === '16×16'), out);
  assert.ok(targets.filter((i) => /tiny/.test(i.selector)).every((i) => !i.modes), out);   // small at any width: said once, at the page's own width
});

test('page: contrast against what is painted behind the text, a sibling laid under it or a covering ::before included', { skip: HAS_CHROME ? false : 'no Chrome available' }, () => {
  const page = `<!doctype html><html lang="en"><head><style>
    body { font: 16px sans-serif; margin: 0; background: #fff; }
    .hero, .banner, .pale-hero { position: relative; width: 320px; padding: 12px; }
    .hero { background: #fff; } .shade { position: absolute; inset: 0; background: #111; } .on-shade { position: relative; color: #fff; margin: 0; }
    .banner { background: #fff; } .banner::before { content: ''; position: absolute; inset: 0; background: #123456; } .on-before { position: relative; color: #fff; }
    .pale-hero { background: #000; } .pale { position: absolute; inset: 0; background: #eee; } .faint { position: relative; color: #999; margin: 0; }
  </style></head><body><main><h1>Backdrops</h1>
    <div class="hero"><div class="shade"></div><p class="on-shade">White on the shade beside it</p></div>
    <div class="banner"><span class="on-before">White over the banner's ::before</span></div>
    <div class="pale-hero"><div class="pale"></div><p class="faint">Grey on a pale sibling</p></div>
  </main></body></html>`;
  const dir = makeFixture({ 'page.html': page });
  let out = '';
  try { out = execFileSync(process.execPath, [join(ENGINE, 'lib', 'a11y-check.mjs'), '--url', pathToFileURL(join(dir, 'page.html')).href, '--json'], { cwd: dir, encoding: 'utf8', timeout: budget(300000), env: { ...process.env, CHROME_PATH: CHROME } }); }
  catch (e) { out = e.stdout ?? ''; }
  const d = pageResult(out);
  const low = d.issues.filter((i) => i.issue === 'contrast').map((i) => i.selector);
  assert.ok(!low.some((s) => /on-shade|on-before/.test(s)), out);           // white over the dark layer under it, never white on the white ancestor
  assert.ok(low.some((s) => /faint/.test(s)), out);                         // grey on the pale layer under it, never on the black ancestor
});

test('page: Escape closes what a trigger opened and gives the focus back to it; an app page has one main heading', { skip: HAS_CHROME ? false : 'no Chrome available' }, () => {
  const page = `<!doctype html><html lang="en"><head><style>[hidden] { display: none; } body { font: 14px sans-serif; }</style></head><body><main>
    <button id="good" aria-haspopup="dialog" aria-controls="dlg-good">Details</button>
    <div role="dialog" id="dlg-good" aria-label="Details" hidden><button id="good-close">Close</button></div>
    <button id="menu-btn" aria-haspopup="menu" aria-expanded="false" aria-controls="menu">Sort</button>
    <ul role="menu" id="menu" hidden><li role="menuitem" tabindex="-1">Newest</li></ul>
    <button id="stuck" aria-haspopup="dialog">Filters</button>
    <div role="dialog" id="dlg-stuck" aria-label="Filters" hidden><button>Apply</button></div>
  </main><script>
    const $ = (id) => document.getElementById(id);
    $('good').onclick = () => { $('dlg-good').hidden = false; $('good-close').focus(); };
    $('dlg-good').addEventListener('keydown', (e) => { if (e.key === 'Escape') { $('dlg-good').hidden = true; $('good').focus(); } });
    $('menu-btn').onclick = () => { $('menu').hidden = false; $('menu-btn').setAttribute('aria-expanded', 'true'); $('menu').querySelector('li').focus(); };
    $('menu').addEventListener('keydown', (e) => { if (e.key === 'Escape') { $('menu').hidden = true; $('menu-btn').setAttribute('aria-expanded', 'false'); document.activeElement.blur(); } });
    $('stuck').onclick = () => { $('dlg-stuck').hidden = false; $('dlg-stuck').querySelector('button').focus(); };
  </script></body></html>`;
  const dir = makeFixture({ 'page.html': page });
  let out = '';
  try { out = execFileSync(process.execPath, [join(ENGINE, 'lib', 'a11y-check.mjs'), '--url', pathToFileURL(join(dir, 'page.html')).href, '--json'], { cwd: dir, encoding: 'utf8', timeout: budget(300000), env: { ...process.env, CHROME_PATH: CHROME } }); }
  catch (e) { out = e.stdout ?? ''; }
  const d = pageResult(out);
  const kinds = (k) => d.issues.filter((i) => i.issue === k).map((i) => i.selector);
  assert.deepEqual(kinds('focusreturn'), ['button#menu-btn: the focus goes to the page'], out);
  assert.deepEqual(kinds('escape'), ['dialog div#dlg-stuck (opened by button#stuck)'], out);
  assert.deepEqual(kinds('heading'), [`${pathToFileURL(join(dir, 'page.html')).href}: no main heading (h1)`], out);
  assert.match(d.issues.find((i) => i.issue === 'focusreturn').fix, /back to the control that opened it/);
});

test('tints: same-colour token pairs are not comparable; a see-through background is blended over its backdrop', async () => {
  const { backdropOf } = await import('../lib/component-capture.mjs');
  const t = tokenContrastFindings([{ text: 'l', bg: 'b', name: 'tag label on tag bg' }], (n) => ({ l: '#c20000', b: '#c20000' }[n]));
  assert.deepEqual([t.checked, t.findings.length, t.sameColour.map((x) => x.name)], [0, 0, ['tag label on tag bg']]);
  assert.equal(backdropOf(['rgba(0, 0, 0, 0.5)', 'rgb(255, 255, 255)']), 'rgb(128, 128, 128)');
  assert.equal(backdropOf([]), null);
  const code = { components: { tag: { instance: { hasText: true }, props: { fontSize: { value: '12px' } },
    colors: { light: { color: 'rgb(194, 0, 0)', backgroundColor: 'color(srgb 0.76 0 0 / 0.12)', backdrop: 'rgb(255, 255, 255)' }, dark: { color: 'rgb(194, 0, 0)', backgroundColor: 'rgba(194, 0, 0, 0.12)' } } } } };
  const r = stateContrastFindings(code);
  assert.equal(r.checked, 1);                                   // dark has no backdrop: skipped, not guessed
  assert.equal(r.findings.length, 0);                           // red text on a 12% red tint over white passes
});

test('tints: a background the code paints see-through is measured as rendered, not as the solid token', () => {
  const code = { components: { tag: { props: { backgroundColor: { value: 'color(srgb 0.76 0 0 / 0.12)', var: '--tag-bg-red' } },
    states: { 'Type=Amber': { changed: { backgroundColor: { value: 'color(srgb 0.81 0.62 0 / 0.15)', var: '--tag-bg-amber' } } } } },
    card: { props: { backgroundColor: { value: 'rgb(255, 255, 255)', var: '--card-bg' } } } } };
  assert.deepEqual([...tintedVars(code)].sort(), ['--tag-bg-amber', '--tag-bg-red']);
  const pairs = [{ text: 'tag/label/amber', bg: 'tag/bg/amber' }, { text: 'card/text', bg: 'card/bg' }];
  const hex = { 'tag/label/amber': '#404040', 'tag/bg/amber': '#cf9e00', 'card/text': '#adadad', 'card/bg': '#ffffff' };
  const r = tokenContrastFindings(pairs, (n) => hex[n], { tinted: (t) => t === 'tag/bg/amber' });
  assert.deepEqual(r.sameColour.map((x) => [x.name, x.tinted]), [['tag/label/amber on tag/bg/amber', true]]);
  assert.deepEqual(r.findings.map((f) => f.name), ['card/text on card/bg']);   // a solid background is still measured
});

test('tints: a see-through background is measured over every surface of its mode, the worst one reported', () => {
  const code = { components: { tag: { instance: { hasText: true }, props: { fontSize: { value: '12px' } },
    colors: { dark: { color: 'rgb(254, 103, 103)', backgroundColor: 'rgba(254, 103, 103, 0.08)', backdrop: 'rgb(28, 28, 28)' } } } } };
  assert.equal(stateContrastFindings(code).findings.length, 0);                       // over the captured backdrop it passes
  const r = stateContrastFindings(code, {}, { surfaces: { dark: ['#1c1c1c', '#2c2c2c'] } });
  assert.equal(r.checked, 1);
  assert.deepEqual(r.findings.map((f) => [f.mode, f.onSurface, f.ratio < 4.5]), [['dark', '#2c2c2c', true]]);   // the lighter surface fails
});

test('the same element failing the same way in many places is one finding with a count', () => {
  const f = (text) => ({ kind: 'contrast', desc: 'button in .seg', theme: 'Dark', ratio: 2.02, threshold: 4.5, text });
  const g = groupSame([f('a'), f('b'), f('c'), f('d'), { ...f('e'), ratio: 3 }]);
  assert.equal(g.length, 2);
  assert.equal(g[0].places, 4);
  assert.match(a11yItemLine('contrast', g[0]), /"a", "b", "c".*in 4 places/);
  assert.equal(g[1].places, 1);
  // Over a picture the number differs with each example's place on it: one finding, said at its worst.
  const p = (ratio, more = {}) => ({ ...f('Welcome'), ratio, from: 'pixels', fg: 'rgb(255, 255, 255)', bg: `on ${ratio}`, ...more });
  const two = groupSame([{ ...f('put in'), severity: 'advisory' }, f('its own'), { ...f('put in too'), severity: 'advisory' }]);
  assert.deepEqual(two.map((x) => [x.severity ?? 'fault', x.places]), [['advisory', 2], ['fault', 1]], 'advice never takes in a fault that looks the same');
  const o = groupSame([p(3.1), p(1.4), p(2.2), p(1.9, { fg: 'rgb(0, 0, 0)' })]);
  assert.deepEqual(o.map((x) => [x.ratio, x.bg, x.places]), [[1.4, 'on 1.4', 3], [1.9, 'on 1.9', 1]]);
});

test('keyboard, zoom, focus hidden or thin, and Figma annotations', { skip: HAS_CHROME ? false : 'no Chrome available' }, () => {
  const page = `<!doctype html><html><head><style>
    body { font: 14px sans-serif; margin: 0; }
    header { position: fixed; top: 0; left: 0; right: 0; height: 120px; background: #fff; z-index: 9; }
    .under { position: absolute; top: 20px; left: 10px; }
    main { margin-top: 140px; }
    .zbox { width: 50vw; height: 18px; overflow: hidden; line-height: 18px; }
    .thin:focus { outline: 1px solid #000; }
    .fake, .good { display: inline-block; padding: 8px; }
  </style></head><body>
    <header>Sticky</header><button class="under">Under the header</button>
    <main>
      <div role="button" tabindex="0" class="fake">Fake</div>
      <div role="button" tabindex="0" class="good" onkeydown="if (event.key === 'Enter' || event.key === ' ') this.click()">Good</div>
      <div role="radiogroup" class="rg" aria-label="r"><div role="radio" tabindex="0" aria-checked="true">A</div><div role="radio" tabindex="-1" aria-checked="false">B</div></div>
      <div class="zbox">A sentence long enough to fit on one line at full width but not at double zoom</div>
      <button class="thin">Thin ring</button>
      <div class="chip">Chip</div>
    </main>
  </body></html>`;
  const dir = makeFixture({ 'page.html': page, 'figma-component-props.snapshot.json': { chip: { nodeId: '1:2', annotations: [{ label: 'Role: button' }] } }, 'ds-config.json': { componentSelectors: { chip: '.chip' } } });
  let out = '';
  try { out = execFileSync(process.execPath, [join(ENGINE, 'lib', 'a11y-check.mjs'), '--url', pathToFileURL(join(dir, 'page.html')).href, '--json'], { cwd: dir, encoding: 'utf8', timeout: budget(300000), env: { ...process.env, CHROME_PATH: CHROME } }); }
  catch (e) { out = e.stdout ?? ''; }
  const d = pageResult(out);
  const kinds = (k) => d.issues.filter((i) => i.issue === k).map((i) => i.selector);
  assert.ok(kinds('activate').includes('div.fake [role=button] (Enter)'), out);
  assert.ok(!kinds('activate').some((x) => /good/.test(x)), out);            // handles the keys
  assert.equal(kinds('arrows').length, 1, out);
  assert.ok(kinds('obscured').some((s) => /under/.test(s)), out);
  assert.ok(kinds('zoom').some((s) => /zbox/.test(s)), out);
  assert.deepEqual(kinds('focusthin'), ['button'], out);                     // not the browser's own ring
  assert.deepEqual(kinds('annotation'), ['chip: Figma says role "button", it renders as "generic"'], out);
});

test('annotations: role, name, heading level and alt text are read from the note; other notes stay notes', async () => {
  const { annotationFacts, annotationMismatches, axeIntact, fileFromTgz } = await import('../lib/a11y-check.mjs');
  assert.deepEqual(annotationFacts([{ label: 'Role: button. aria-label: Close dialog' }]), { role: 'button', name: 'Close dialog' });
  assert.deepEqual(annotationFacts([{ label: 'Heading level 2' }]), { level: 2, role: 'heading' });
  assert.deepEqual(annotationFacts([{ label: 'Alt text: Sales chart' }]), { name: 'Sales chart', role: 'img' });
  assert.deepEqual(annotationFacts([{ label: 'Icon can change depending on the feature' }]), {});
  assert.deepEqual(annotationMismatches({ level: 2, role: 'heading' }, { role: 'heading', level: 3 }), ['Figma says heading level 2, it renders as level 3']);
  // axe is only ever run when it matches the pinned hash.
  assert.equal(axeIntact('axe.run = () => {}'), false);
  const { gzipSync } = await import('node:zlib');
  const header = Buffer.alloc(512); header.write('package/axe.min.js'); header.write('00000000005\0', 124);
  const tgz = gzipSync(Buffer.concat([header, Buffer.from('hello'.padEnd(512, '\0')), Buffer.alloc(1024)]));
  assert.equal(fileFromTgz(tgz, 'package/axe.min.js'), 'hello');
});

test('annotations: composite roles, notes on inner layers; values in any language', async () => {
  const { annotationFacts, annotationMismatches, annotationFactsFor } = await import('../lib/a11y-check.mjs');
  assert.deepEqual(annotationFacts([{ label: 'Role: button. aria-label: Fechar diálogo' }]), { role: 'button', name: 'Fechar diálogo' });
  assert.deepEqual(annotationFacts([{ label: 'role:togglebutton' }]), { role: 'button', pressed: true });
  assert.deepEqual(annotationFacts([{ label: 'role: textinput' }]), { role: 'textbox' });
  assert.deepEqual(annotationFacts([{ label: 'Papel: botão' }]), {});                  // keywords are English only
  assert.deepEqual(annotationMismatches({ role: 'button', pressed: true }, { role: 'button' }), ['Figma says it is a toggle button, it has no aria-pressed']);
  assert.deepEqual(annotationMismatches({ role: 'button', pressed: true }, { role: 'button', pressed: 'false' }), []);
  const dir = makeFixture({ 'figma-component-props.snapshot.json': { chip: { nodeId: '1:2', annotations: [{ label: 'O ícone muda conforme a funcionalidade' }], layerAnnotations: [{ layer: 'Label', annotations: [{ label: 'aria-label: Remover filtro' }] }] } } });
  assert.deepEqual(annotationFactsFor(dir), { chip: { facts: {}, layers: [{ layer: 'Label', facts: { name: 'Remover filtro' } }] } });
});

test('Gate 10g: a note the accessibility check verifies passes without a contract entry; prose still needs one', () => {
  const r = runGate('structure-check.mjs', {
    'ds-config.json': { paths: { themeCSS: 'theme.css', snapshotStructure: 's.json', pluginCSS: ['app.css'], compPropsSnapshot: 'props.json' } },
    's.json': { components: { chip: {} } },
    'app.css': '.chip {}',
    'theme.css': ':root {}',
    'structure-contract.mjs': "export const CONTRACT = { chip: {} };\nexport const COMPONENT_CSS_SELECTORS = { chip: { main: '.chip' } };\nexport const FIGMA_LAYOUT_TO_CSS = {};",
    'props.json': { chip: { nodeId: '1:2', properties: {}, annotations: [{ label: 'Role: button' }, { label: 'Only on wide screens' }] } },
  });
  assert.match(r.out, /"Role: button" is checked by the accessibility check|1\/2 Figma annotation/, r.out);
  assert.match(r.out, /annotation "Only on wide screens" not acknowledged/, r.out);
});

test('Gate 10g and the accessibility facts: a note in a design-intent category asks nothing; an uncategorised one still does', async () => {
  const { noteKey } = await import('../lib/annotation-categories.mjs');
  const { annotationFactsFor, annotationUses } = await import('../lib/a11y-check.mjs');
  const props = { chip: { nodeId: '1:2', properties: {}, annotations: [{ label: 'Role: button' }, { label: 'Only on wide screens' }, { label: 'Use h1 only on page title' }] } };
  const cats = { _updated: '2026-10-08T10:00:00Z', categories: { i: { label: 'Intent' } }, notes: { '1:2': { [noteKey('Only on wide screens')]: 'i', [noteKey('Use h1 only on page title')]: 'i' } } };
  const files = {
    'ds-config.json': { paths: { themeCSS: 'theme.css', snapshotStructure: 's.json', pluginCSS: ['app.css'], compPropsSnapshot: 'props.json' } },
    's.json': { components: { chip: {} } },
    'app.css': '.chip {}',
    'theme.css': ':root {}',
    'structure-contract.mjs': "export const CONTRACT = { chip: {} };\nexport const COMPONENT_CSS_SELECTORS = { chip: { main: '.chip' } };\nexport const FIGMA_LAYOUT_TO_CSS = {};",
    'props.json': props,
  };
  // The intent notes need no acknowledgement in the contract; the role note is still checked.
  const r = runGate('structure-check.mjs', { ...files, 'figma-annotation-categories.snapshot.json': cats });
  assert.doesNotMatch(r.out, /not acknowledged/, r.out);
  assert.match(r.out, /1\/1 Figma annotation acknowledgments/, r.out);   // the role note only: the intent notes are not counted
  // The facts the browser check verifies: the intent note's "h1" is no heading level. Without categories it still is.
  const cfg = { paths: { compPropsSnapshot: 'props.json' } };
  const withCats = annotationFactsFor(makeFixture({ 'props.json': props, 'figma-annotation-categories.snapshot.json': cats }), cfg).chip.facts;
  assert.deepEqual([withCats.role, withCats.level], ['button', undefined]);
  assert.equal(annotationFactsFor(makeFixture({ 'props.json': props }), cfg).chip.facts.level, 1);
  // Every note is still listed for the agents, an intent one with its kind and no check's use.
  assert.deepEqual(annotationUses(props.chip, { cats }).map((u) => [u.text, u.kind ?? null, u.uses.length > 0]),
    [['Role: button', null, true], ['Only on wide screens', 'intent', false], ['Use h1 only on page title', 'intent', false]]);
});

test('annotations in the browser: a toggle button without aria-pressed, and a note on an inner layer', { skip: HAS_CHROME ? false : 'no Chrome available' }, () => {
  const page = `<!doctype html><html><body>
    <button class="fav" aria-label="Favorito"><span class="lbl" aria-label="Salvar">★</span></button>
  </body></html>`;
  const dir = makeFixture({
    'page.html': page,
    'figma-component-props.snapshot.json': { fav: { nodeId: '1:2', annotations: [{ label: 'role:togglebutton' }], layerAnnotations: [{ layer: 'Icon', annotations: [{ label: 'aria-label: Favoritar' }] }, { layer: 'Badge', annotations: [{ label: 'Role: status' }] }] } },
    'structure-contract.mjs': "export const CONTRACT = { fav: { children: [{ name: 'Icon', cssSelector: '.fav .lbl' }] } };",
    'ds-config.json': { componentSelectors: { fav: '.fav' } },
  });
  let out = '';
  try { out = execFileSync(process.execPath, [join(ENGINE, 'lib', 'a11y-check.mjs'), '--url', pathToFileURL(join(dir, 'page.html')).href, '--json'], { cwd: dir, encoding: 'utf8', timeout: budget(300000), env: { ...process.env, CHROME_PATH: CHROME } }); }
  catch (e) { out = e.stdout ?? ''; }
  const d = pageResult(out);
  const got = d.issues.filter((i) => i.issue === 'annotation').map((i) => i.selector);
  assert.ok(got.includes('fav: Figma says it is a toggle button, it has no aria-pressed'), out);
  assert.ok(got.some((x) => /^fav › Icon: Figma says its name is "Favoritar", it is announced as "Salvar"/.test(x)), out);
  assert.ok(got.some((x) => /^fav › Badge: not checked, the contract has no part named "Badge"/.test(x)), out);
});

test('annotations in the browser: a role is read on the component, never on a control inside it', { skip: HAS_CHROME ? false : 'no Chrome available' }, () => {
  // tile: a plain container holding a link and a button, its note says article. Its first control is not the component.
  // sheet: a native <dialog> inside a wrapper, found by the role the browser gives it (no role attribute written).
  // act: a wrapper around its one button reads as that button, as before.
  const page = `<!doctype html><html><body>
    <div class="tile"><a href="#a">Open</a><button>Like</button></div>
    <div class="sheet"><dialog open><p>Hello</p><button>Close</button></dialog></div>
    <div class="act"><button>Go</button></div>
    <div class="duo"><button>Yes</button><button>No</button></div>
    <div class="solo"><button aria-label="Save"><svg role="img" aria-label="disk" width="8" height="8"></svg></button></div>
  </body></html>`;
  // duo and solo name no role: a container of two buttons is read as itself; a wrapper around one button (an icon's
  // role inside it does not count) reads as that button.
  const dir = makeFixture({
    'page.html': page,
    'figma-component-props.snapshot.json': {
      tile: { nodeId: '1:1', annotations: [{ label: 'Role: article' }] },
      sheet: { nodeId: '1:2', annotations: [{ label: 'Role: dialog' }] },
      act: { nodeId: '1:3', annotations: [{ label: 'Role: button' }] },
      duo: { nodeId: '1:4', annotations: [{ label: 'aria-label: Choice' }] },
      solo: { nodeId: '1:5', annotations: [{ label: 'aria-label: Save' }] },
    },
    'ds-config.json': { componentSelectors: { tile: '.tile', sheet: '.sheet', act: '.act', duo: '.duo', solo: '.solo' } },
  });
  let out = '';
  try { out = execFileSync(process.execPath, [join(ENGINE, 'lib', 'a11y-check.mjs'), '--url', pathToFileURL(join(dir, 'page.html')).href, '--json'], { cwd: dir, encoding: 'utf8', timeout: budget(300000), env: { ...process.env, CHROME_PATH: CHROME } }); }
  catch (e) { out = e.stdout ?? ''; }
  const d = pageResult(out);
  const got = d.issues.filter((i) => i.issue === 'annotation').map((i) => i.selector);
  // The tile's own role is reported, not the link inside it.
  assert.ok(got.some((x) => /^tile: Figma says role "article", it renders as "generic"/.test(x)), out);
  assert.ok(!got.some((x) => /^tile: .*renders as "(link|button)"/.test(x)), out);
  // The dialog is found by its computed role, and the wrapper around one button still reads as that button.
  assert.ok(!got.some((x) => /^sheet: /.test(x)), out);
  assert.ok(!got.some((x) => /^act: /.test(x)), out);
  // The container's name is its own (none), not its first button's.
  assert.ok(got.some((x) => /^duo: Figma says its name is "Choice", it is announced as ""/.test(x)), out);
  assert.ok(!got.some((x) => /^duo: .*announced as "Yes"/.test(x)), out);
  assert.ok(!got.some((x) => /^solo: /.test(x)), out);
});

test('role contracts: what each role requires, on the rendered component', { skip: HAS_CHROME ? false : 'no Chrome available' }, () => {
  const page = `<!doctype html><html><body>
    <button class="fav" aria-label="Favorite" aria-pressed="false" onclick="this.setAttribute('aria-pressed', this.getAttribute('aria-pressed') === 'true' ? 'false' : 'true')">★</button>
    <button class="pin" aria-label="Pin" aria-pressed="false">📌</button>
    <button class="star" aria-label="Star">☆</button>
    <div class="fake-check">Remember me</div>
    <label class="good-check"><input type="checkbox"> Keep me signed in</label>
    <div class="field error"><input type="text" aria-label="Email"></div>
    <div class="field-ok error"><input type="text" aria-label="Name" aria-invalid="true" aria-describedby="nm"><span id="nm">Required</span></div>
    <div role="tablist"><button role="tab" class="tab selected">One</button><button role="tab" class="tab" aria-selected="false">Two</button></div>
    <button class="go disabled">Go</button>
  </body></html>`;
  const dir = makeFixture({
    'page.html': page,
    'contract.authored.json': { components: {
      pin: { semantics: { element: 'button' } }, fakeCheck: { semantics: { element: 'input[type=checkbox]' } }, goodCheck: { semantics: { element: 'input[type=checkbox]' } },
      field: { semantics: { aria: { role: 'textbox' } } }, fieldOk: { semantics: { aria: { role: 'textbox' } } }, tab: { semantics: { aria: { role: 'tab' } } }, go: { semantics: { element: 'button' } } } },
    'figma-component-props.snapshot.json': { fav: { annotations: [{ label: 'role: togglebutton' }] }, pin: { annotations: [{ label: 'role: togglebutton' }] }, star: { annotations: [{ label: 'role: togglebutton' }] } },
    'ds-config.json': { componentSelectors: { fav: '.fav', pin: '.pin', star: '.star', fakeCheck: '.fake-check', goodCheck: '.good-check', field: '.field', fieldOk: '.field-ok', tab: '.tab', go: '.go' } },
  });
  let out = '';
  try { out = execFileSync(process.execPath, [join(ENGINE, 'lib', 'a11y-check.mjs'), '--url', pathToFileURL(join(dir, 'page.html')).href, '--json'], { cwd: dir, encoding: 'utf8', timeout: budget(300000), env: { ...process.env, CHROME_PATH: CHROME } }); }
  catch (e) { out = e.stdout ?? ''; }
  const d = pageResult(out);
  const got = d.issues.filter((i) => i.issue === 'rolecontract').map((i) => i.selector).sort();
  assert.deepEqual(got, [
    'fakeCheck (checkbox): has no checkbox control (a native input, or role="checkbox" with aria-checked)',
    'field (textbox): in its error state the error is shown only by its look: there is no message to read (WCAG 3.3.1). The design needs an error message part, linked to the field with aria-describedby (send it back to Figma)',
    'field (textbox): in its error state the field has no aria-invalid="true"',
    'go (button): looks disabled but is not disabled or aria-disabled',
    'pin (toggle button): aria-pressed does not change when clicked',
    'star (toggle button): is a toggle button without aria-pressed',
    'tab (tab): the selected tab has no aria-selected="true"',
  ], out);
});

test('a deeper check that fails is tried again, and reported as not checked when it fails twice (never silently clean)', async () => {
  const findings = [], unfinished = [];
  const step = makeStep(findings, unfinished, 'demo');
  let calls = 0;
  await step(async () => { calls++; findings.push({ kind: 'target' }); if (calls === 1) throw new Error('Runtime.evaluate: no answer within 30s'); });
  assert.deepEqual([calls, findings.length, unfinished], [2, 1, []]);   // a slow browser once: retried, no duplicate
  await step(async () => { findings.push({ kind: 'role' }); throw new Error('Runtime.evaluate: no answer within 30s'); });
  assert.equal(findings.length, 1);                                     // the partial finding is not kept
  assert.deepEqual(unfinished, ['demo: deeper check 2 (Runtime.evaluate: no answer within 30s)']);
  await step(async () => { findings.push({ kind: 'keys' }); });
  assert.equal(findings.length, 2);
});

test('a page counts as loaded only once it is no longer the about:blank a new tab starts on', () => {
  const loaded = (href, readyState, found = true) => new Function('location', 'document', `return ${pageLoadedExpression('.tp-chip')}`)({ href }, { readyState, querySelector: () => (found ? {} : null) });
  assert.equal(loaded('about:blank', 'complete'), false);   // the race: blank already says "complete"
  assert.equal(loaded('file:///p/ui.html', 'loading'), false);
  assert.equal(loaded('file:///p/ui.html', 'complete', false), false);
  assert.equal(loaded('file:///p/ui.html', 'complete'), true);
  assert.equal(new Function('location', 'document', `return ${pageLoadedExpression()}`)({ href: 'http://localhost:6006/' }, { readyState: 'complete' }), true);
});

test('a page that was not checked says so in --json, with the reason, never as a clean result', {}, () => {
  const dir = makeFixture({ 'page.html': '<!doctype html><html><body><button>x</button></body></html>' });
  // A browser that exits at once.
  const out = execFileSync(process.execPath, [join(ENGINE, 'lib', 'a11y-check.mjs'), '--url', pathToFileURL(join(dir, 'page.html')).href, '--json'], { cwd: dir, encoding: 'utf8', timeout: budget(300000), env: { ...process.env, CHROME_PATH: standIn(dir, 'chrome', 'process.exit(1);\n') } });
  const d = jsonFrom(out, 'the check');
  assert.match(d.notChecked, /^Chrome failed to start/);
  assert.equal(d.issues, undefined);
});

test('page: a component whose selector is not valid CSS is said not checked; the rest of the page is still read, each finding with its component', { skip: HAS_CHROME ? false : 'no Chrome available' }, () => {
  const page = `<!doctype html><html lang="en"><head><style>body { font: 14px sans-serif; background: #fff; } .chip { color: #bbb; }</style></head><body><main><h1>T</h1>
    <span class="chip">Faint chip</span></main></body></html>`;
  const dir = makeFixture({ 'page.html': page, 'ds-config.json': { componentSelectors: { Chip: '.chip', 'table/row': '.table/row' } } });
  let out = '';
  try { out = execFileSync(process.execPath, [join(ENGINE, 'lib', 'a11y-check.mjs'), '--url', pathToFileURL(join(dir, 'page.html')).href, '--component', 'Chip', '--component', 'table/row', '--json'], { cwd: dir, encoding: 'utf8', timeout: budget(300000), env: { ...process.env, CHROME_PATH: CHROME } }); }
  catch (e) { out = e.stdout ?? ''; }
  const d = pageResult(out);
  assert.deepEqual(d.notRead, ['table/row (its selector .table/row is not valid CSS, so it was not checked)'], out);
  const contrast = d.issues.filter((i) => i.issue === 'contrast');
  assert.ok(contrast.length, 'the page was still read: ' + out);
  assert.ok(contrast.every((i) => i.component === 'Chip'), out);
  assert.match(d.checkedAt, /^\d{4}-\d\d-\d\dT/);
});

test('icons: one that carries meaning and fades into its background, and a control said only in a tooltip, are named; words and a clear icon are left alone', { skip: HAS_CHROME ? false : 'no Chrome available' }, () => {
  const page = `<!doctype html><html lang="en"><head><style>body { font: 14px sans-serif; background: #1e1e1e; color: #f0f0f0; } button { background: #1e1e1e; color: inherit; border: 1px solid #888; width: 40px; height: 40px; }
    .faint svg { fill: #2a2a2a; } .clear svg { fill: currentColor; } .mask { display: inline-block; width: 16px; height: 16px; background: #2b2b2b; -webkit-mask-image: linear-gradient(#000, #000); mask-image: linear-gradient(#000, #000); }</style></head><body><main><h1>Icons</h1>
    <button class="faint" aria-label="Upload tokens"><svg width="16" height="16" aria-hidden="true"><path d="M0 0h16v16H0z"/></svg></button>
    <button class="clear" aria-label="Close"><svg width="16" height="16" aria-hidden="true"><path d="M0 0h16v16H0z"/></svg></button>
    <button class="masked" aria-label="Feedback"><span class="mask"></span></button>
    <button class="tip clear" title="Dark mode"><svg width="16" height="16"><path d="M0 0h16v16H0z"/></svg></button>
    <button class="worded faint" style="width:auto"><svg width="16" height="16" aria-hidden="true"><path d="M0 0h16v16H0z"/></svg> Save</button>
  </main></body></html>`;
  const dir = makeFixture({ 'page.html': page });
  let out = '';
  try { out = execFileSync(process.execPath, [join(ENGINE, 'lib', 'a11y-check.mjs'), '--url', pathToFileURL(join(dir, 'page.html')).href, '--json'], { cwd: dir, encoding: 'utf8', timeout: budget(300000), env: { ...process.env, CHROME_PATH: CHROME } }); }
  catch (e) { out = e.stdout ?? ''; }
  const d = pageResult(out);
  const kinds = (k) => d.issues.filter((i) => i.issue === k).map((i) => i.selector);
  assert.deepEqual(kinds('iconcontrast').sort(), ['button.faint', 'button.masked'], out);   // a word beside the icon makes it decoration
  assert.deepEqual(kinds('tooltipname'), ['<button> "Dark mode", named only by its title'], out);
  assert.equal(kinds('name').length, 0, out);
});

// the focus the check gives a field (its Tab walk) is taken away with a transition: an edge is read once the
// field is back at rest, so a faint edge fails every run, never only when the read comes before the transition ends.
test('page: a field edge is read at rest, never halfway back from its focus look', { skip: HAS_CHROME ? false : 'no Chrome available' }, () => {
  const page = `<!doctype html><html lang="en"><head><style>
    body { font: 14px sans-serif; background: #fff; }
    input { border: 1px solid #bbbbbb; transition: border-color 60s; }
    input:focus { border-color: #222222; outline: 2px solid #222222; }
  </style></head><body><main><h1>Form</h1><label>Name <input id="a"></label> <label>Town <input id="b"></label> <label>Code <input id="c"></label></main></body></html>`;
  const dir = makeFixture({ 'page.html': page });
  let out = '';
  try { out = execFileSync(process.execPath, [join(ENGINE, 'lib', 'a11y-check.mjs'), '--url', pathToFileURL(join(dir, 'page.html')).href, '--json'], { cwd: dir, encoding: 'utf8', timeout: budget(300000), env: { ...process.env, CHROME_PATH: CHROME } }); }
  catch (e) { out = e.stdout ?? ''; }
  const d = pageResult(out);
  assert.deepEqual(d.issues.filter((i) => i.issue === 'boundary').map((i) => i.selector.split(' ')[0]).sort(), ['input#a', 'input#b', 'input#c'], out);
});

// Text contrast in the browser: a colour Chrome reports as oklch() is read, see-through text is measured as drawn,
// and text inside a disabled control is exempt (WCAG 1.4.3), wherever in the control it sits.
test('page: oklch and see-through text are measured as drawn; text inside a disabled control is left alone', { skip: HAS_CHROME ? false : 'no Chrome available' }, () => {
  const page = `<!doctype html><html lang="en"><head><style>body { font: 16px sans-serif; background: #fff; color: #000; }
    .ok-l { color: oklch(0.75 0 0); } .ghost { color: rgba(0, 0, 0, 0.3); } button { color: #ccc; background: #fff; border: 1px solid #000; }</style></head><body><main><h1>Text</h1>
    <p class="ok-l">Grey in oklch</p>
    <p class="ghost">Faded black</p>
    <p class="fine">Plain black</p>
    <button disabled><span class="inner">Save</span></button>
    <input class="hint" aria-label="Search" placeholder="Faint hint"><input class="clear" aria-label="Name" placeholder="Clear hint"><input class="typed" aria-label="City" placeholder="Hidden once typed" value="Lisbon">
  </main></body></html>`.replace('</style>', '.hint::placeholder { color: #cccccc; } .clear::placeholder, .typed::placeholder { color: #595959; } input { border: 1px solid #000; background: #fff; }</style>');
  const dir = makeFixture({ 'page.html': page });
  let out = '';
  try { out = execFileSync(process.execPath, [join(ENGINE, 'lib', 'a11y-check.mjs'), '--url', pathToFileURL(join(dir, 'page.html')).href, '--json'], { cwd: dir, encoding: 'utf8', timeout: budget(300000), env: { ...process.env, CHROME_PATH: CHROME } }); }
  catch (e) { out = e.stdout ?? ''; }
  const d = pageResult(out);
  const contrast = d.issues.filter((i) => i.issue === 'contrast').map((i) => i.selector).sort();
  assert.deepEqual(contrast, ['input.hint::placeholder', 'p.ghost', 'p.ok-l'], out);   // a placeholder shown is text too (1.4.3)
});

// Text over a gradient in the browser: the colours between two stops count, stops in a newer form are read, a gradient
// on the section around the text is what the text sits on, and one drawn as a line or a pattern is read from its pixels.
test('page: text over a gradient is measured on every colour it crosses, its own or that of the section around it', { skip: HAS_CHROME ? false : 'no Chrome available' }, () => {
  const page = `<!doctype html><html lang="en"><head><style>body { font: 16px sans-serif; background: #fff; color: #000; margin: 0; } p, div { padding: 8px; margin: 8px; }
    .mid { width: 300px; color: #767676; background: linear-gradient(to right, #fff, #000); white-space: nowrap; overflow: hidden; }
    .newer { color: #000; background: linear-gradient(oklch(0.2 0 0), oklch(0.25 0 0)); }
    .hero { background: linear-gradient(#fff, #fff 40%, #111 60%, #111); height: 400px; position: relative; } .hero p { margin: 0; }
    .top { color: #000; } .low { color: #222; position: absolute; bottom: 0; } .lit { color: #fff; position: absolute; bottom: 40px; }
    .line { color: #000; background: linear-gradient(#000, #000) no-repeat 0 100% / 100% 1px; }
    .veil { background: oklch(1 0 0 / 0.95); position: absolute; bottom: 90px; }
  </style></head><body><main><h1>Text</h1>
    <p class="mid">Grey words all the way across the bar, end to end</p>
    <p class="newer">Black on nearly black</p>
    <div class="hero"><p class="top">Black at the light end</p><p class="low">Dark at the dark end</p><p class="lit">White at the dark end</p><div class="veil"><span class="on">Black on a white veil</span></div></div>
    <p class="line">Underlined by a gradient</p>
  </main></body></html>`;
  const dir = makeFixture({ 'page.html': page });
  let out = '';
  try { out = execFileSync(process.execPath, [join(ENGINE, 'lib', 'a11y-check.mjs'), '--url', pathToFileURL(join(dir, 'page.html')).href, '--json'], { cwd: dir, encoding: 'utf8', timeout: budget(300000), env: { ...process.env, CHROME_PATH: CHROME } }); }
  catch (e) { out = e.stdout ?? ''; }
  const d = pageResult(out);
  assert.deepEqual(d.issues.filter((i) => i.issue === 'contrast').map((i) => i.selector).sort(), ['p.low', 'p.mid', 'p.newer'], out);
});

// Text over a picture that another element paints: the section around it, its ::before, an <img> under the text, one a
// click passes through, a scrim over it. On an opaque card over the picture, or beside a small icon, it is measured on
// the colour it sits on, as any other text. Hovered, focused or pressed, a text is read again only when it is drawn anew.
test('page: text over a photo of the element around it is read from the pixels, and on a card over the photo from the card', { skip: HAS_CHROME ? false : 'no Chrome available' }, () => {
  const plain = (c) => `data:image/svg+xml;base64,${Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="${c}"/></svg>`).toString('base64')}`;
  const pale = plain('#eeeeee'), dark = plain('#111111');
  const page = `<!doctype html><html lang="en"><head><title>Photos</title><style>body { font: 16px sans-serif; background: #fff; color: #000; margin: 0; } p, div { padding: 8px; margin: 8px; } section { position: relative; margin: 8px; padding: 8px; }
    .hero { background: #111 url(${pale}); } .hero p { color: #fff; } .hero .ok { color: #000; } .card { background: #111; color: #fff; }
    .scrim { background: linear-gradient(rgba(0, 0, 0, 0.05), rgba(0, 0, 0, 0.05)); } .scrim p { color: #ddd; }
    .pseudo { isolation: isolate; background: #111; } .pseudo::before { content: ""; position: absolute; inset: 0; z-index: -1; background: url(${pale}); } .pseudo p { color: #fff; }
    .pic { background: #111; height: 60px; } .pic img { position: absolute; inset: 0; width: 100%; height: 100%; } .pic p { position: relative; color: #fff; } .through img { pointer-events: none; }
    .icon { background: url(${dark}) no-repeat 100% 0 / 10px 10px; } .icon .faint { color: #999; }
    button { background: transparent; border: 0; color: #fff; font: inherit; padding: 8px; } .night { background: #fff url(${dark}); } .turns:hover { color: #222; }
  </style></head><body><main><h1>Photos</h1>
    <section class="hero"><p class="photo">White on a pale photo</p><p class="ok">Black on a pale photo</p><div class="card"><span class="oncard">White on an opaque card</span></div><div class="scrim"><p class="veiled">Grey on a scrim over the photo</p></div></section>
    <section class="pseudo"><p class="before">White on a photo in ::before</p></section>
    <section class="pic"><img src="${pale}" alt=""><p class="under">White on an image element</p></section>
    <section class="pic through"><img src="${pale}" alt=""><p class="passed">White on an image a click passes through</p></section>
    <section class="icon"><p class="beside">Black beside a small icon</p><p class="faint">Grey beside a small icon</p></section>
    <section class="night"><button class="go">White on a dark photo</button><button class="turns">Dark on hover, on a dark photo</button></section>
  </main></body></html>`;
  const dir = makeFixture({ 'page.html': page });
  let out = '';
  try { out = execFileSync(process.execPath, [join(ENGINE, 'lib', 'a11y-check.mjs'), '--url', pathToFileURL(join(dir, 'page.html')).href, '--json'], { cwd: dir, encoding: 'utf8', timeout: budget(300000), env: { ...process.env, CHROME_PATH: CHROME } }); }
  catch (e) { out = e.stdout ?? ''; }
  const said = pageResult(out).issues.filter((i) => /contrast/i.test(i.issue)).map((i) => [i.selector, i.from ?? 'colours']).sort();
  assert.deepEqual(said, [['button.turns', 'pixels'], ['p.before', 'pixels'], ['p.faint', 'colours'], ['p.passed', 'pixels'], ['p.photo', 'pixels'], ['p.under', 'pixels'], ['p.veiled', 'pixels']], out);
});

// A component often puts its picture above its words in a narrow window and under them in a wide one: read at both. And
// words in a component's slot far down the page, whose slot has no box to scroll to, are read like any other.
test('page: words a wide window lays over a picture are read there, and words in a slot far down the page too', { skip: HAS_CHROME ? false : 'no Chrome available' }, () => {
  const pale = `data:image/svg+xml;base64,${Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="#eeeeee"/></svg>').toString('base64')}`;
  const page = `<!doctype html><html lang="en"><head><title>Banners</title><style>body { font: 16px sans-serif; background: #fff; color: #000; margin: 0; } p { margin: 8px; }
    .far { height: 2400px; } .banner { position: relative; margin: 8px; } .banner img { display: block; width: 100%; height: 80px; } .banner p { color: #fff; background: #111; } .banner .ok { color: #000; background: #fff; }
    @media (min-width: 1100px) { .banner img { position: absolute; inset: 0; height: 100%; } .banner p { position: relative; background: transparent; } }
  </style></head><body><main><h1>Banners</h1>
    <section class="banner"><img src="${pale}" alt=""><p class="laid">White over a pale picture</p><p class="ok">Black over a pale picture</p></section>
    <div class="far"></div>
    <acme-banner>Faint words in a slot</acme-banner>
    <div class="far"></div>
  </main><script>customElements.define('acme-banner', class extends HTMLElement { constructor() { super(); this.attachShadow({ mode: 'open' }).innerHTML = '<style>.root { position: relative; height: 80px; color: #fff; } img { position: absolute; inset: 0; width: 100%; height: 100%; } .words { position: relative; }</style><div class="root"><img src="${pale}" alt=""><div class="words"><slot></slot></div></div>'; } });</script></body></html>`;
  const dir = makeFixture({ 'page.html': page });
  let out = '';
  try { out = execFileSync(process.execPath, [join(ENGINE, 'lib', 'a11y-check.mjs'), '--url', pathToFileURL(join(dir, 'page.html')).href, '--json'], { cwd: dir, encoding: 'utf8', timeout: budget(300000), env: { ...process.env, CHROME_PATH: CHROME } }); }
  catch (e) { out = e.stdout ?? ''; }
  const d = pageResult(out), said = d.issues.filter((i) => i.issue === 'contrast').map((i) => [i.selector.split(' in ')[0], i.from ?? 'colours']).sort();
  assert.deepEqual(said, [['acme-banner', 'pixels'], ['p.laid', 'pixels']], out);
  assert.ok(!d.cannotMeasure, 'nothing is left unread');
});

// Focus (WCAG 2.4.7, 1.4.11): a ring kept transparent at rest that only takes a colour on focus is a focus style (the
// advice the check itself gives); a ring drawn on ::after is measured; a two-tone ring passes when one of its tones shows.
test('page: focus by outline colour alone, a faint ring on ::after, and a two-tone shadow ring', { skip: HAS_CHROME ? false : 'no Chrome available' }, () => {
  const page = `<!doctype html><html lang="en"><head><style>body { font: 16px sans-serif; background: #fff; color: #000; }
    button { background: #fff; color: #000; border: 1px solid #000; margin: 8px; outline: none; position: relative; }
    .tint { outline: 2px solid transparent; outline-offset: 2px; } .tint:focus { outline-color: #0050c8; }
    .pseudo::after { content: ''; position: absolute; inset: -4px; border: 2px solid transparent; } .pseudo:focus::after { border-color: #eeeeee; }
    .duo:focus { box-shadow: 0 0 0 2px #ffffff, 0 0 0 4px #0050c8; }</style></head><body><main><h1>Focus</h1>
    <button id="tint">Tint</button><button id="pseudo">Pseudo</button><button id="duo">Duo</button>
  </main></body></html>`.replace('id="tint"', 'id="tint" class="tint"').replace('id="pseudo"', 'id="pseudo" class="pseudo"').replace('id="duo"', 'id="duo" class="duo"');
  const dir = makeFixture({ 'page.html': page });
  let out = '';
  try { out = execFileSync(process.execPath, [join(ENGINE, 'lib', 'a11y-check.mjs'), '--url', pathToFileURL(join(dir, 'page.html')).href, '--json'], { cwd: dir, encoding: 'utf8', timeout: budget(300000), env: { ...process.env, CHROME_PATH: CHROME } }); }
  catch (e) { out = e.stdout ?? ''; }
  const d = pageResult(out);
  const kinds = (k) => d.issues.filter((i) => i.issue === k).map((i) => i.selector).sort();
  assert.deepEqual(kinds('focus'), [], out);
  assert.deepEqual(kinds('focuscontrast'), ['button#pseudo'], out);
});

// a field whose frame shows its focus (WCAG 2.4.7 takes an indicator around the control), even when the frame's
// border eases in, passes; the frame's ring is measured like a ring on the control (1.4.11, its thickness for 2.4.13); a
// radio whose circle beside it shows the focus passes too; a control inside an inert thumbnail takes no focus to judge;
// a field with no focus style anywhere is still found. A frame that also holds a part the Tab key never reaches (a clear
// button with tabindex="-1", hidden until there is a value) still shows the field's focus.
test('page: a field whose frame shows its focus with an easing border passes, and its ring is measured', { skip: HAS_CHROME ? false : 'no Chrome available' }, () => {
  const page = `<!doctype html><html lang="en"><head><style>body { font: 16px sans-serif; background: #fff; color: #000; }
    .wrap { display: inline-flex; border: 2px solid #8a8a8a; padding: 4px; margin: 8px; transition: border-color 0.15s ease; }
    .wrap input { border: none; outline: none; background: transparent; font: inherit; }
    .wrap.good:focus-within { border-color: #0050c8; } .wrap.faint:focus-within { border-color: #e6e6e6; }
    .wrap.thin { border-width: 1px; } .bare { border: 1px solid #555; outline: none; margin: 8px; font: inherit; }
    .pick { position: relative; display: inline-flex; gap: 6px; margin: 8px; } .pick input { position: absolute; opacity: 0; width: 1px; height: 1px; margin: 0; }
    .dot { width: 14px; height: 14px; border: 2px solid #333; border-radius: 50%; } .pick input:focus-visible + .dot { outline: 2px solid #0050c8; outline-offset: 2px; }</style></head><body><main><h1>Fields</h1>
    <label class="wrap good">Name <input id="good"></label><label class="wrap faint">Code <input id="faint"></label>
    <label class="wrap good thin">City <input id="thin"></label><label>Note <input id="bare" class="bare"></label>
    <label class="wrap good">Find <input id="cleared"><button type="button" tabindex="-1" aria-label="Clear" style="display:none">x</button></label>
    <label class="pick"><input type="radio" name="f" id="dotted"><span class="dot"></span>PDF</label>
    <label class="pick plain"><input type="checkbox" id="plain"><span class="dot"></span>Bleed</label>
    <label class="pick"><input type="checkbox" id="tipped"><span class="dot"></span>Crop <button type="button" aria-label="About crop">?</button></label>
    <div inert><label class="wrap">Thumb <input id="thumb"></label></div>
  </main></body></html>`.replace('.pick input:focus-visible + .dot', '.pick:not(.plain) input:focus-visible + .dot');
  const dir = makeFixture({ 'page.html': page });
  let out = '';
  try { out = execFileSync(process.execPath, [join(ENGINE, 'lib', 'a11y-check.mjs'), '--url', pathToFileURL(join(dir, 'page.html')).href, '--json'], { cwd: dir, encoding: 'utf8', timeout: budget(300000), env: { ...process.env, CHROME_PATH: CHROME } }); }
  catch (e) { out = e.stdout ?? ''; }
  const d = pageResult(out);
  const kinds = (k) => d.issues.filter((i) => i.issue === k).map((i) => i.selector).sort();
  // The radio's circle shows its focus, and so does the box's circle beside a label that holds a tip button too; the
  // inert thumbnail takes none to judge.
  assert.deepEqual(kinds('focus'), ['input#bare', 'input#plain'], out);
  assert.deepEqual(kinds('focuscontrast'), ['input#faint'], out);
  assert.deepEqual(kinds('focusthin'), ['input#thin'], out);
});

// a control edge is read in every colour mode: a field whose border holds in light but fades into the dark
// background is found in Dark, and named with that mode; one that holds in both is left alone.
test('page: a control edge too faint only in the dark mode is found, with its mode', { skip: HAS_CHROME ? false : 'no Chrome available' }, () => {
  const page = `<!doctype html><html lang="en"><head><style>body { font: 16px sans-serif; background: #fff; color: #000; }
    input { border: 1px solid #555; background: #fff; color: #000; padding: 4px; margin: 4px; }
    @media (prefers-color-scheme: dark) { body { background: #111; color: #eee; } input { background: #111; color: #eee; } .fades { border-color: #222; } .holds { border-color: #aaa; } }</style></head>
    <body><main><h1>Fields</h1><label>Name <input class="fades"></label><label>City <input class="holds"></label></main></body></html>`;
  const LIGHT_DARK = [{ name: 'Light', snapshotKey: 'light', cssSelector: 'root' }, { name: 'Dark', snapshotKey: 'dark', cssSelector: 'dark-media' }];
  const dir = makeFixture({ 'page.html': page, 'ds-config.json': { figma: { modes: LIGHT_DARK } } });
  let out = '';
  try { out = execFileSync(process.execPath, [join(ENGINE, 'lib', 'a11y-check.mjs'), '--url', pathToFileURL(join(dir, 'page.html')).href, '--json'], { cwd: dir, encoding: 'utf8', timeout: budget(300000), env: { ...process.env, CHROME_PATH: CHROME } }); }
  catch (e) { out = e.stdout ?? ''; }
  const d = pageResult(out);
  const edges = d.issues.filter((i) => i.issue === 'boundary');
  assert.equal(edges.length, 1, out);
  assert.match(edges[0].selector, /input\.fades/, out);
  assert.deepEqual(edges[0].modes, ['Dark'], out);
});

// On the control center, a component's role is read on the component drawn in its own section, never on the page's own
// chrome that shares its class (a navigation card, a hidden menu button). A role Figma names "presentation" is the
// role the browser calls "none".
test('annotations on the control center: read in the component\'s own section; presentation is none', { skip: HAS_CHROME ? false : 'no Chrome available' }, () => {
  const page = `<!doctype html><html lang="en"><body><main><h1>Control center</h1>
    <nav><a class="tile" href="#c-tile">tile</a><button class="act" hidden>Menu</button></nav>
    <section id="c-tile"><div class="pg-preview"><div class="tile" role="article"><p>Story</p></div></div></section>
    <section id="c-act"><div class="pg-preview"><div class="act"><button>Go</button></div></div></section>
    <section id="c-veil"><div class="pg-preview"><div class="veil" role="presentation"></div></div></section>
    <section id="c-scrim"><div class="pg-preview"><div class="scrim"></div></div></section>
    <section id="c-ghost"><div class="pg-preview"><span class="ghost" data-cc-standin="">Ghost</span></div></section>
  </main></body></html>`;
  const dir = makeFixture({
    'cc/index.html': page,
    'figma-component-props.snapshot.json': {
      tile: { nodeId: '1:1', annotations: [{ label: 'Role: article' }] },
      act: { nodeId: '1:2', annotations: [{ label: 'Role: button' }] },
      veil: { nodeId: '1:3', annotations: [{ label: 'Role: presentation' }] },
      scrim: { nodeId: '1:4', annotations: [{ label: 'Role: presentation' }] },
      ghost: { nodeId: '1:5', annotations: [{ label: 'Role: group' }] },
    },
    'ds-config.json': { controlCenter: { out: 'cc/index.html' }, componentSelectors: { tile: '.tile', act: '.act', veil: '.veil', scrim: '.scrim', ghost: '.ghost' } },
  });
  let out = '';
  try { out = execFileSync(process.execPath, [join(ENGINE, 'lib', 'a11y-check.mjs'), '--json'], { cwd: dir, encoding: 'utf8', timeout: budget(300000), env: { ...process.env, CHROME_PATH: CHROME } }); }
  catch (e) { out = e.stdout ?? ''; }
  const d = pageResult(out);
  assert.equal(d.usedControlCenter, true, out);
  // A plain element with no role (generic) holds no meaning, as presentation asks; a component the code has no markup
  // for is drawn as a stand-in, and it is said not checked, never read on the stand-in nor counted as a mismatch.
  assert.deepEqual(d.issues.filter((i) => i.issue === 'annotation').map((i) => i.selector), [], out);
  assert.ok((d.notRead ?? []).includes('ghost (the code has no markup for it: the control center draws a stand-in)'), out);
});

// The role the team wrote in its contract is asked of the component in its own section too. The page's own menu came first
// and has the same class, so a chip that is a button was said to be a link.
test('the contract\'s role on the control center: read in the component\'s own section, never on the page\'s own menu', { skip: HAS_CHROME ? false : 'no Chrome available' }, () => {
  const page = `<!doctype html><html lang="en"><body><main><h1>Control center</h1>
    <nav><a class="chip" href="#c-chip">chip</a><button class="shelf">Shelves</button><button class="tile">Tiles</button></nav>
    <section id="c-chip"><div class="pg-preview"><button class="chip">Drafts</button></div></section>
    <section id="c-shelf"><div class="pg-preview"><div class="shelf">Books</div></div></section>
    <section id="c-tile"><div class="pg-preview"><span class="tile" data-cc-standin="">Tile</span></div></section>
  </main></body></html>`;
  const button = { semantics: { element: 'button' } };
  const dir = makeFixture({ 'cc/index.html': page, 'contract.authored.json': { components: { chip: button, shelf: button, tile: button } },
    'ds-config.json': { controlCenter: { out: 'cc/index.html' }, componentSelectors: { chip: '.chip', shelf: '.shelf', tile: '.tile' } } });
  let out = '';
  try { out = execFileSync(process.execPath, [join(ENGINE, 'lib', 'a11y-check.mjs'), '--json'], { cwd: dir, encoding: 'utf8', timeout: budget(300000), env: { ...process.env, CHROME_PATH: CHROME } }); }
  catch (e) { out = e.stdout ?? ''; }
  const d = pageResult(out);
  assert.equal(d.usedControlCenter, true, out);
  // The chip is the button it should be. The shelf is not, though the menu's button of the same class is. The tile is a stand-in.
  assert.deepEqual(d.issues.filter((i) => i.issue === 'semantics').map((i) => [i.selector.split(' ')[0], i.rendered, i.contract]), [['shelf', 'generic', 'button']], out);
  assert.deepEqual(d.heard, { chip: ['button, Drafts'], shelf: ['"Books"'] }, 'what a screen reader says is read there too');
});

// A composite widget has one Tab stop and the arrow keys for the rest (a radio group, a tab list, a menu): an option
// left out of the Tab order there is reached, while one in no such group, or a group with no stop at all, is not.
test('keyboard: an option a composite reaches by its arrow keys is reachable; a group with no Tab stop is not', { skip: HAS_CHROME ? false : 'no Chrome available' }, () => {
  const page = `<!doctype html><html lang="en"><body><main><h1>Keys</h1>
    <div role="radiogroup" aria-label="View" class="rg"><button role="radio" aria-checked="true">A</button><button role="radio" aria-checked="false" tabindex="-1">B</button></div>
    <div role="tablist" aria-label="Tabs" class="tl"><div role="tab" aria-selected="true" tabindex="0">One</div><div role="tab" aria-selected="false" tabindex="-1">Two</div></div>
    <div role="radiogroup" aria-label="Dead" class="dead"><span role="radio" aria-checked="false" tabindex="-1">X</span><span role="radio" aria-checked="false" tabindex="-1">Y</span></div>
    <span role="button" class="lone" tabindex="-1">Lone</span>
  </main></body></html>`;
  const dir = makeFixture({ 'page.html': page });
  let out = '';
  try { out = execFileSync(process.execPath, [join(ENGINE, 'lib', 'a11y-check.mjs'), '--url', pathToFileURL(join(dir, 'page.html')).href, '--json'], { cwd: dir, encoding: 'utf8', timeout: budget(300000), env: { ...process.env, CHROME_PATH: CHROME } }); }
  catch (e) { out = e.stdout ?? ''; }
  const d = pageResult(out);
  assert.deepEqual(d.issues.filter((i) => i.issue === 'keyboard').map((i) => i.selector).sort(), ['span[role=button]', 'span[role=radio]', 'span[role=radio]'], out);   // each option of the group with no stop
});

// On the control center the page's own controls are built from the system's components (a Playground switch is the
// system's segmented control). The checks that press keys or click act only on a component drawn in a preview: an arrow
// key on the page's own switch would change the component it shows (its words turned off), and every check after it,
// axe-core's last, would judge that changed one.
test('control center: the checks that act (arrow keys, Enter, an opener) act only on components drawn in a preview', { skip: HAS_CHROME ? false : 'no Chrome available', timeout: budget(60000) }, async () => {
  const { deepSweepExpression } = await import('../lib/a11y-check.mjs');
  const { launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED } = await import('../lib/cdp.mjs');
  const dir = makeFixture({ 'cc.html': `<!doctype html><html lang="en"><body><main><h1>Guide</h1>
    <section id="c-seg"><div class="pg-ctl"><div class="seg" role="radiogroup" aria-label="Show label" id="own"><span role="radio" aria-checked="true" tabindex="0">On</span><span role="radio" aria-checked="false" tabindex="-1">Off</span></div>
      <span class="seg" role="button" tabindex="0" aria-haspopup="menu" id="ownOpener">More</span></div>
    <div class="pg-preview"><div class="seg" role="radiogroup" aria-label="View" id="drawn"><span role="radio" aria-checked="true" tabindex="0">List</span><span role="radio" aria-checked="false" tabindex="-1">Grid</span></div>
      <span class="seg" role="button" tabindex="0" aria-haspopup="menu" id="drawnOpener">Open</span></div></section>
  </main></body></html>` });
  const c = await launchChrome(CHROME);
  try {
    const { send, close } = await connectCDP(c.wsUrl);
    const { sessionId } = await openPage(send, pathToFileURL(join(dir, 'cc.html')).href);
    await waitForTrue(send, sessionId, FILE_PAGE_LOADED);
    const run = async (what, stage) => (await send('Runtime.evaluate', { expression: deepSweepExpression(['.seg'], what, stage), returnByValue: true }, sessionId)).result.value;
    const ids = async (attr) => (await send('Runtime.evaluate', { expression: `[...document.querySelectorAll('[${attr}]')].map((e) => e.id || e.parentElement.id)`, returnByValue: true }, sessionId)).result.value;
    assert.equal((await run('composites', '.pg-preview')).length, 1);
    assert.deepEqual(await ids('data-design-system-engine-group'), ['drawn'], 'the page\'s own switch is never pressed');
    await send('Runtime.evaluate', { expression: `document.querySelectorAll('[data-design-system-engine-kbd],[data-design-system-engine-opener]').forEach((e) => { e.removeAttribute('data-design-system-engine-kbd'); e.removeAttribute('data-design-system-engine-opener'); })` }, sessionId);
    await run('widgets', '.pg-preview');
    assert.ok((await ids('data-design-system-engine-kbd')).every((id) => id === 'drawn' || id === 'drawnOpener'), 'only drawn widgets are pressed');
    await run('openers', '.pg-preview');
    assert.deepEqual(await ids('data-design-system-engine-opener'), ['drawnOpener']);
    // Any other page is checked as before: every one counts.
    assert.equal((await run('composites', null)).length, 2);
    close();
  } finally { c.kill(); }
});

// A page that draws many components is given time for each: the page a system's own build draws (every component in
// each variant) was given one page's share, so a check of a large system, and even of one component, stopped halfway.
test('a page is given time for each component it draws, the build\'s page as a control center part is', () => {
  const one = pageShare({ url: 'x' }, { modes: 2 });
  assert.equal(pageShare({ controlCenter: true, components: 1 }, { modes: 2 }), one);
  assert.equal(pageShare({ harness: true, components: 1 }, { modes: 2 }), one);
  assert.equal(pageShare({ harness: true, components: 40 }, { modes: 2 }), one + 39 * 2 * PER_COMPONENT_SEC);
  assert.equal(pageShare({ harness: true, components: 40 }, { modes: 2 }), pageShare({ controlCenter: true, components: 40 }, { modes: 2 }));
  assert.equal(pageShare({ harness: true, components: 40, kept: {} }), 0);
  // A product page is checked whole: one page's share, whatever it shows.
  assert.equal(pageShare({ url: 'x', components: 40 }, { modes: 2 }), one);
});

test('a stopped run says the page it was on and how far into its checks it got', () => {
  const step = [];
  const run = makeStep([], [], 'demo', (no) => step.push(no));
  return (async () => {
    await run(async () => {}); await run(async () => {});
    assert.deepEqual(step, [1, 2]);
    assert.equal(stoppedOn({ where: 'the Vue components', check: 3 }), ', on the Vue components with 2 of its checks done');
    assert.equal(stoppedOn({ where: 'part 4 (cardTile)', check: 0 }), ', on part 4 (cardTile), before its checks began');
    assert.equal(stoppedOn(null), '');
  })();
});
