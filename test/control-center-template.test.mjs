// The engine's default control center: only what Figma and the code agree on, controls labelled with Figma's names.
import { test } from 'node:test';
import { templateText } from '../lib/control-center-template.mjs';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync, renameSync, cpSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { agreedView, modeAxes, optionEffect, instanceMarkup, componentTokens, allComponentTokens, agreedTokens } from '../lib/control-center-data.mjs';
import { fixtureProject, budget, tempDir } from './helpers.mjs';
import { readPage } from '../lib/control-center-files.mjs';

// A day of another year is said with its year (dayShort, whenShort), so what is expected follows the day the test runs.
const YEAR = new Date().getFullYear() === 2026 ? '' : ' 2026';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));

// Waiting until the page is ready, for every test here that drives it in a browser. One implementation: each test
// had grown its own, and only this one had learned what the wait is really for.
const untilWith = (run, errors) => async (expr, ok, what = 'the page') => {
    let v, last;
    // It gives up when the page stops changing, not when a clock runs out. The ceiling was raised three times -
    // ninety seconds at 1659 tests, a hundred and eighty at 1742, three hundred and sixty after that - and each
    // time the suite grew past it again, because some of what this page writes it measures live in the browser
    // (the keyboard rows) and the full run starves that. A number picked on a quiet machine is a number that lies
    // on a busy one.
    //
    // What the wait is actually for is a hang, and a hang looks different from slowness: a slow page keeps
    // changing what it says, a hung one says the same thing for ever. So the window resets every time the read
    // changes, and only an unchanging page runs it out. A test that passes leaves the moment it is ready, and one
    // that hangs still fails - now with the thing the page got stuck on.
    const began = Date.now();
    let moved = Date.now();
    while (Date.now() - moved < budget(60000)) {
      v = await run(expr);
      if (ok(v)) return v;
      if (String(v) !== String(last)) { last = v; moved = Date.now(); }
      await new Promise((r) => setTimeout(r, 100));
    }
    // A page stuck mid-test is most often one a script error stopped (the router, before it shows the page asked for),
    // and the errors are otherwise only said at the test's end, which a hang never reaches: said here, with the address.
    const at = await run('location.hash').catch(() => '?');
    assert.fail(`${what} stopped changing ${Math.round((Date.now() - moved) / 1000)}s ago (${Math.round((Date.now() - began) / 1000)}s in all) without becoming ready; last read: ${String(v).slice(0, 300)}; the address: ${at}; script errors: ${errors.length ? errors.map((e) => String(e).split('\n').slice(0, 3).join(' ')).join(' | ').slice(0, 1500) : 'none'}`);
  };
// A width the page has really taken. The override returns as soon as it is asked for, and what follows it is work the
// page does afterwards (a table decides in the browser which columns a phone keeps), so the width is read back from
// the page itself before anything is measured. A fixed wait is the clock this file stopped trusting just above, and
// two of these four had no wait at all.
const atWidthWith = (send, run, until, sessionId) => async (width, { mobile = width < 700, height = 800 } = {}) => {
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile }, sessionId);
  await until('innerWidth', (v) => v === width, `the page at ${width}px`);
};

// Closing a panel, the way the page closes it (_shut) and then hidden at once. One implementation, because the two
// halves are each a fault on their own and each has already been one here. _shut is what takes the panel out of the
// address: closed by hand instead, "?panel=" is left behind for a panel no longer open and a redirect further down
// sometimes follows it. Hiding at once is what clears the scrim: _shut only hides on a 200ms timer, a busy runner
// throttles that timer, and until it fires the scrim lies over the page and takes the next click (a click on the
// anatomy view landed on it).
const SHUT = (id) => `(() => { const m = document.getElementById('${id}'); if (m) { if (m._shut) m._shut(); m._open = false; m.hidden = true; m.classList.remove('is-open'); document.documentElement.classList.remove('cc-panel-open'); } })()`;

// A row of a component's table read whole: what the table shows and what only its side panel holds (what was found,
// what to do), the panel closed again after. In the page, as a script expression.
const ROW_FULL = (trExpr) => `((tr) => { if (!tr) return ''; tr.click(); const d = document.querySelector('#cc-row-panel .cc-row-detail'); const t = tr.textContent + ' ' + (d ? d.textContent : ''); ${SHUT('cc-row-panel')}; return t; })(${trExpr})`;
const ROWS_FULL = (sel) => `[...document.querySelectorAll('${sel} tr.cc-row-open')].map((tr) => ${ROW_FULL('tr')}).join(' | ')`;
// Whether a table's rows hold a text yet, read from each row and what it carries (its finding), opening no panel. A wait
// polls this, then reads the rows in full once: polling ROWS_FULL opened every row's panel on each try, each a step in
// the browser's history, and past 200 steps in ten seconds Chrome stops honouring the address at all ("Throttling
// navigation"), so the next page a test asked for never opened (a busy machine polled more and crossed it).
const ROW_SAYS = `((tr) => { const out = [tr.textContent]; const walk = (v) => { if (typeof v === 'string') out.push(v); else if (v && typeof v === 'object') Object.values(v).forEach(walk); }; walk(tr._x && tr._x.r); return out.join(' '); })`;
const ROWS_HAVE = (sel, re) => `[...document.querySelectorAll('${sel} tr.cc-row-open')].some((tr) => ${re}.test(${ROW_SAYS}(tr)))`;
// The rows that match, each read in full (panel and all): a wait that tries again and again reads only these, never the
// whole table, for the same reason.
const ROWS_FULL_OF = (sel, re) => `[...document.querySelectorAll('${sel} tr.cc-row-open')].filter((tr) => ${re}.test(${ROW_SAYS}(tr))).map((tr) => ${ROW_FULL('tr')}).join(' | ')`;

const propsSnap = {
  chip: { properties: { Size: { type: 'VARIANT', defaultValue: 'M', variantOptions: ['M', 'L'] }, Icon: { type: 'VARIANT', defaultValue: 'False', variantOptions: ['False', 'True'] }, 'Label#3:4': { type: 'TEXT', defaultValue: 'Filter' } }, annotations: [{ label: 'Role: togglebutton' }], description: 'A filter.' },
  button: { properties: { Disabled: { type: 'BOOLEAN', defaultValue: false }, Tone: { type: 'VARIANT', defaultValue: 'Primary', variantOptions: ['Primary', 'Quiet'] } } },
  field: { properties: { State: { type: 'VARIANT', defaultValue: 'Default', variantOptions: ['Default', 'Error'] } } },
};
const row = (component, figmaProp, codeProp, status, codeValue = '') => ({ component, figmaProp, codeProp, status, codeValue });


// A component's area chosen as a person does: the tab that is it or holds it, then, for a tab with a list, the area in
// the list it opens (the owner's, 12 December 2026). And what an area says (its name, its state's word): its own tab's
// words, or its line in the list its tab opens, the list closed again after.
const areaTab = (sec, v) => `[...document.querySelectorAll('${sec} .pg-areas [data-v]')].find((b) => b.dataset.v === '${v}' || (b.dataset.list && JSON.parse(b.dataset.list).some((x) => x.v === '${v}')))`;
const areaGo = (sec, v) => `(() => { const t = ${areaTab(sec, v)}; t.click(); const m = document.querySelector('.cc-tab-menu [data-pick="${v}"]'); if (m) m.click(); return true; })()`;
const areaSays = (sec, v) => `(() => { const t = ${areaTab(sec, v)}; if (!t.dataset.list) return t.textContent; t.click(); const s = document.querySelector('.cc-tab-menu [data-pick="${v}"]').textContent; t.click(); return s; })()`;

test('a prop both sides agree on is a control with Figma\'s label and the code\'s prop; the rest is only counted', () => {
  const rows = [row('chip', 'Size', 'size', 'match'), row('chip', 'Icon', 'icon', 'match'), row('chip', 'Label', 'label', 'match'), row('chip', 'not in Figma', 'pressed', 'extra'),
    row('button', 'Disabled', 'disabled', 'match'), row('button', 'Tone', 'variant', 'value')];
  const v = agreedView({ propsSnap, rows, classFor: (n) => `.${n}`, cssText: '.chip.chip--l{} .button{}', unbuilt: ['field'] });
  const chip = v.components.find((c) => c.name === 'chip');
  assert.equal(chip.cls, 'chip');
  assert.equal(chip.role, 'togglebutton');
  assert.deepEqual(chip.controls.map((c) => [c.label, c.prop, c.type]), [['Size', 'size', 'VARIANT'], ['Icon', 'icon', 'BOOLEAN'], ['Label', 'label', 'TEXT']]);
  assert.deepEqual(chip.controls[0].options, [{ label: 'M' }, { label: 'L', add: ['chip--l'], attrs: {} }]);   // a class only where the CSS has it
  assert.equal(chip.controls[1].part, 'svg, [class*="icon"]', 'a switch with no class shows or hides the part it names');
  const button = v.components.find((c) => c.name === 'button');
  assert.deepEqual(button.controls, [{ label: 'Disabled', prop: 'disabled', type: 'BOOLEAN', default: false, on: { add: [], attrs: { disabled: '' } }, at: 1 }]);   // Tone differs: not shown; Tone, a variant, leads Figma's order
  assert.equal(v.components.some((c) => c.name === 'field'), false, 'a component not built yet is not shown');
  assert.equal(v.notAgreed.differences, 2);   // the chip prop only the code has, the button's other default
  assert.equal(v.notAgreed.line, 'Left off this page until Figma and the code agree: 2 values where Figma and the code differ and 1 component the code does not have yet (field). Each one is on the Status page, with where it is fixed and what to do.');
});

test('the values left off are said by kind: a token counted in each mode it differs in, apart from a component\'s', () => {
  const rows = [row('button', 'Disabled', 'disabled', 'match')];
  const v = agreedView({ propsSnap: { button: propsSnap.button }, rows, agreedRecord: { facts: { 'button/height': { figma: '32px', code: '36px' } } }, check: { passVars: [], fail: [{ token: 'a' }, { token: 'b' }], aliasFail: [] } });
  assert.match(v.notAgreed.line, /: 1 component value and 2 token values \(each mode counted\) where Figma and the code differ/);
});

test('a recorded value that moved on one side is not agreed; nothing left says so', () => {
  const rows = [row('button', 'Disabled', 'disabled', 'match')];
  const moved = agreedView({ propsSnap: { button: propsSnap.button }, rows, agreedRecord: { facts: { 'button/height': { figma: '32px', code: '36px' } } } });
  assert.equal(moved.notAgreed.differences, 1);
  const clean = agreedView({ propsSnap: { button: { properties: { Disabled: propsSnap.button.properties.Disabled } } }, rows, agreedRecord: { facts: { 'button/height': { figma: '32px', code: '32px' } } } });
  assert.equal(clean.notAgreed.line, 'Figma and the code agree on everything this page shows.');
});

test('--control-center with no template of the project\'s own builds the engine\'s, from the components that are built', { timeout: budget(300000) }, () => {
  const dir = fixtureProject(join(ENGINE, 'test', 'fixtures', 'tidepool-figma'), 'tp-sg-');
  const ref = join(ENGINE, 'test', 'skill-evals', 'build-reference');
  for (const p of ['src/styles/tokens.css', 'src/components/chip.css', 'src/components/Chip.jsx', 'src/components/tag.css', 'src/components/Tag.jsx']) { mkdirSync(dirname(join(dir, p)), { recursive: true }); writeFileSync(join(dir, p), readFileSync(join(ref, p), 'utf8')); }
  const r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center', '--no-a11y-bake'], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /Control center → \.design-system-engine-out\/control-center\/index\.html {2}\(2 components agreed · the engine's template\)/);
  assert.match(r.stdout, /components the code does not have yet \(button, field, disclosure and stepper\)/);
  assert.equal(existsSync(join(dir, 'component-prop-result.json')), false, 'the project is left as it was');
  const html = readPage(join(dir, '.design-system-engine-out/control-center/index.html'));
  assert.doesNotMatch(html, /\{\{[A-Z_]+\}\}/, 'every marker filled');
  assert.match(html, /\.chip\.chip--l/, 'the component\'s own stylesheet is on the page');
  assert.match(html, /--chip-background/, 'and the tokens');
  const data = JSON.parse(html.match(/id="cc-data">([\s\S]*?)<\/script>/)[1]);
  assert.deepEqual(data.components.map((c) => c.name).sort(), ['chip', 'tag']);
  const tag = data.components.find((c) => c.name === 'tag');
  assert.equal(tag.markupFrom, 'jsx', 'no page shows it: drawn from its own React source');
  assert.equal(tag.markup, '<span class="tag">New</span>');
  assert.deepEqual(data.components.find((c) => c.name === 'tag').controls.find((c) => c.label === 'Tone').options, [{ label: 'Neutral' }, { label: 'Positive', add: ['tag--positive'], attrs: {} }]);
  assert.deepEqual(data.tokens.radii.map((t) => t.var), ['--radii-button', '--radii-chip', '--radii-field']);
  // Its theme sets [data-theme] on the root: the blocks nest (attrModeCSS), so each preview can be in either mode.
  assert.deepEqual(data.modes, [{ label: 'Mode', colour: true, kind: 'scheme', values: [{ label: 'Light', value: 'light', key: 'light', dark: false }, { label: 'Dark', value: 'dark', key: 'dark', dark: true }], attr: 'data-theme', scoped: true }]);
  assert.match(html, /Living control center/);
});

test('what an option adds comes from the contract\'s selector: a class, an attribute, or a live state', () => {
  assert.deepEqual(optionEffect('.chip', '.chip.chip--l'), { add: ['chip--l'], attrs: {} });
  assert.deepEqual(optionEffect('.button', '.button:disabled'), { add: [], attrs: { disabled: '' } });
  assert.deepEqual(optionEffect('.tab', '.tab[aria-selected="true"]'), { add: [], attrs: { 'aria-selected': 'true' } });
  assert.deepEqual(optionEffect('.button', '.button:hover'), { live: true, state: 'hover' });
  assert.deepEqual(optionEffect('.field', '.field:not(.field--readonly):hover'), { live: true, state: 'hover' }, 'a class inside :not() is never added');
  assert.deepEqual(optionEffect('.button', '.button'), {});
  const v = agreedView({ propsSnap: { badge: { properties: { State: { type: 'VARIANT', defaultValue: 'neutral', variantOptions: ['neutral', 'positive'] } } } },
    rows: [row('badge', 'State', 'state', 'match')], classFor: () => '.badge', propertyMaps: { badge: { State: { neutral: '.badge.none', positive: '.badge.low' } } } });
  assert.deepEqual(v.components[0].controls[0].options, [{ label: 'neutral', add: ['none'], attrs: {} }, { label: 'positive', add: ['low'], attrs: {} }]);
});

test('the mode axes: colour from the config, size from the sizing collection, each named as Figma names its collection, nesting only where the CSS nests', () => {
  const vars = { modeVariants: { sizing: { modes: [{ name: 'Desktop', snapshotKey: 'desktop' }, { name: 'Phone', snapshotKey: 'phone' }], vars: { 'padding/m': { kind: 'scalar', values: { desktop: '12px', phone: '16px' } } } } } };
  assert.deepEqual(modeAxes({}, vars), [
    { label: 'Mode', colour: true, kind: 'scheme', values: [{ label: 'Light', value: 'light', dark: false }, { label: 'Dark', value: 'dark', dark: true }], attr: 'data-color', scoped: true, media: '(prefers-color-scheme: dark)', mediaValue: 'dark', restValue: 'light' },
    { label: 'sizing', attr: 'data-size', scoped: true, values: [{ label: 'Desktop', value: '' }, { label: 'Phone', value: 'phone', notInCode: true }] },
  ]);
  assert.deepEqual(modeAxes({ figma: { colorCollection: 'Styling' } }, { modeVariants: { Sizing: vars.modeVariants.sizing } }).map((a) => a.label), ['Styling', 'Sizing'], 'never Color or Size: the collections\' own names');
  // A mode the code has CSS for (a [data-…] block, or an @media that sets the collection's variables) is drawn.
  assert.equal(modeAxes({}, vars, ':root[data-size="phone"] { --padding-m: 16px; }')[1].values[1].notInCode, undefined);
  const media = modeAxes({}, vars, ':root { --padding-m: 12px; } @media (max-width: 480px) { :root { --padding-m: 16px; } }')[1];
  assert.equal(media.values[1].notInCode, undefined);
  assert.deepEqual(media.values[0], { label: 'Desktop', value: 'desktop' }, 'a breakpoint mode makes the base a choice of its own');
  assert.deepEqual(media.changes, { phone: [{ name: 'padding/m', from: '12px', to: '16px' }] }, 'the switch says what the mode changes, from the code');
  assert.equal(media.media, '(max-width: 480px)', 'the page starts in the mode its own device or window gets');
  assert.deepEqual(modeAxes({ figma: { modes: [{ name: 'Day', cssSelector: 'root' }, { name: 'Night', cssSelector: 'class:night' }] } }), [{ label: 'Mode', colour: true, kind: 'scheme', values: [{ label: 'Day', value: '', dark: false }, { label: 'Night', value: 'night', dark: true }], classes: true }]);
});

test('a component\'s real markup is the first instance in the project\'s own pages, without ids or handlers', () => {
  const page = '<script>var x = "<button class=\'cta\'>";</script><div id="app"><button id="go" class="cta big" onclick="go()"><svg></svg><span>Save</span></button><button class="cta">Two</button></div>';
  assert.equal(instanceMarkup(page, 'cta'), '<button class="cta big"><svg></svg><span>Save</span></button>');
  assert.equal(instanceMarkup('<label class="field">Name <input class="field__input"></label>', 'field'), '<label class="field">Name <input class="field__input"></label>');
  assert.equal(instanceMarkup('<div class="ctaX"></div>', 'cta'), null);
  assert.deepEqual(componentTokens('.cta { padding: var(--pad-m); color: var(--text) } .cta:hover { color: var(--text-hover) } .ctaX { color: var(--no) }', 'cta').map((t) => t.var), ['--pad-m', '--text', '--text-hover']);
  // Another component's variant that shares its name (.badge.overflow) is never this component's own rule.
  assert.deepEqual(componentTokens('.overflow { gap: var(--gap) } .badge.overflow { background: var(--badge-neg) } .list .overflow { color: var(--text) }', 'overflow').map((t) => t.var), ['--gap', '--text']);
  assert.deepEqual(allComponentTokens('.overflow { gap: var(--gap) } .badge.overflow { background: var(--badge-neg) } .overflow-label { color: var(--text) }', 'overflow').map((t) => t.var), ['--text', '--gap']);
});

test('every token a component is drawn with: its parts and states too, never another component\'s, colour first', async () => {
  const { allComponentTokens } = await import('../lib/control-center-data.mjs');
  const css = '.badge { padding: var(--p) var(--q); border-radius: var(--r); background: var(--b-bg); --own: var(--no) } .badge-label { color: var(--b-fg); font-size: var(--fs) } .badge__icon { box-shadow: var(--sh) } .badge:hover { border: var(--line) solid var(--b-line) } .badge-list { gap: var(--g) } .badgeX { color: var(--nope) }';
  const got = allComponentTokens(css, 'badge', ['badge-list']);
  assert.deepEqual(got.map((t) => t.var), ['--b-bg', '--b-fg', '--fs', '--p', '--q', '--r', '--line', '--b-line', '--sh']);
  assert.deepEqual(got.find((t) => t.var === '--b-line').props, ['border']);
});

test('tokens are shown only when equal to Figma in every mode, grouped like the system names them', () => {
  const check = { passVars: [
    { dimension: 'color', token: 'surface/page/color', cssVar: '--surface-page', mode: 'light', value: '#fff' },
    { dimension: 'color', token: 'surface/page/color', cssVar: '--surface-page', mode: 'dark', value: '#000' },
    { dimension: 'color', token: 'text/primary/color', cssVar: '--text-primary', mode: 'light', value: '#111' },
    { dimension: 'sizing', token: 'gap/s', cssVar: '--gap-s', value: '4px' }, { dimension: 'sizing', token: 'radii/card', cssVar: '--radii-card', value: '8px' },
    { dimension: 'sizing', token: 'stroke/default', cssVar: '--stroke-default', value: '1px' },
    // What a sizes collection holds that is not a length: never a space, a radius or a size.
    { dimension: 'sizing', token: 'base/gap/color', cssVar: '--base-gap-color', value: '#0037FA' }, { dimension: 'sizing', token: 'base/padding/fontFamily', cssVar: '--base-padding-fontFamily', value: 'inter' },
    { dimension: 'sizing', token: 'base/spacing/weight', cssVar: '--base-spacing-weight', value: '500' },
    { dimension: 'typography', token: 'm/size', cssVar: '--m-size', value: '14px' }], fail: [{ token: 'x' }] };
  const vars = { color: { light: { 'surface/page/color': '#fff', 'text/primary/color': '#111' }, dark: { 'surface/page/color': '#000', 'text/primary/color': '#eee' } } };
  const t = agreedTokens(check, vars);
  assert.deepEqual(t.colors, [{ group: 'surface', items: [{ figma: 'surface/page', var: '--surface-page', values: { light: '#fff', dark: '#000' } }] }], 'text/primary differs in dark: not shown');
  assert.deepEqual([t.spacing.length, t.radii.length, t.sizing.length], [1, 1, 1]);
  assert.deepEqual(t.typography, [{ scale: 'm', size: { var: '--m-size', value: '14px' } }]);
  assert.equal(t.differences, 1);
});

test('a token\'s description in Figma travels to the token panel; one with none says so', () => {
  const check = { passVars: [{ dimension: 'color', token: 'surface/page/color', cssVar: '--surface-page', mode: 'light', value: '#fff' }, { dimension: 'sizing', token: 'gap/s', cssVar: '--gap-s', value: '4px' }] };
  const vars = { color: { light: { 'surface/page/color': '#fff' } }, tokenMeta: { 'surface/page': { description: 'The page behind everything' }, 'gap/s': { description: 'Between small items' } } };
  const t = agreedTokens(check, vars);
  assert.equal(t.colors[0].items[0].description, 'The page behind everything');
  assert.equal(t.spacing[0].description, 'Between small items');
  assert.equal('description' in agreedTokens(check, { color: vars.color }).colors[0].items[0], false);
  const tpl = templateText();
  assert.match(tpl, /'<div><dt>What it is for<\/dt><dd><p>' \+ esc\(t\.description\)/);
  assert.match(tpl, /t\.figma && !t\.primitive \? '<div><dt>What it is for<\/dt><dd><p class="pg-missing">Not written yet\.<\/p>/);
});

test('--component with --control-center: that component audited first, then its own page beside the whole one, its address printed', { timeout: budget(600000) }, () => {
  const dir = fixtureProject(join(ENGINE, 'test', 'fixtures', 'demo-ds'), 'demo-sgc-');
  const r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--component', 'button', '--control-center', '--no-a11y-bake'], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const out = r.stdout + r.stderr;
  assert.match(out, /Auditing button, then building the control center\./);
  assert.match(out, /scope|button/i, 'the scoped audit ran');
  assert.ok(existsSync(join(dir, '.design-system-engine-out', 'census.json')), 'the audit wrote its results');
  assert.match(out, /button: \.design-system-engine-out\/control-center\/button\.html#c-button/);
});

test('the demo design system: its real markup from its page, and props named differently stay out', { timeout: budget(300000) }, () => {
  const dir = fixtureProject(join(ENGINE, 'test', 'fixtures', 'demo-ds'), 'demo-sg-');
  const r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center', '--no-a11y-bake'], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const data = JSON.parse(readPage(join(dir, '.design-system-engine-out/control-center/index.html')).match(/id="cc-data">([\s\S]*?)<\/script>/)[1]);
  const button = data.components.find((c) => c.name === 'button');
  assert.equal(button.markupFrom, 'page');
  assert.equal(button.markup, '<button class="tp-button" type="button">Save</button>');
  assert.deepEqual(button.controls, [], 'Disabled is "disabled" in the code: a difference to decide, not a control');
  assert.match(data.notAgreed.line, /where Figma and the code differ/);
});

test('in the browser: no script error, a control changes the real component, the tokens behind it are named', { timeout: budget(300000) }, async (t) => {
  const { findChrome, launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED } = await import('../lib/cdp.mjs');
  const chromePath = findChrome({ playwright: true });
  if (!chromePath || typeof WebSocket === 'undefined') { t.skip('no Chrome'); return; }
  const dir = fixtureProject(join(ENGINE, 'test', 'fixtures', 'tidepool-figma'), 'tp-sg-');
  const ref = join(ENGINE, 'test', 'skill-evals', 'build-reference');
  for (const p of ['src/styles/tokens.css', 'src/components/chip.css', 'src/components/Chip.jsx', 'src/components/button.css', 'src/components/Button.jsx']) { mkdirSync(dirname(join(dir, p)), { recursive: true }); writeFileSync(join(dir, p), readFileSync(join(ref, p), 'utf8')); }
  // A Figma note on the chip that no check reads: a row of its own on its Accessibility area, read by the To do page too.
  const propsSnap = join(dir, 'src', 'figma', 'figma-component-props.snapshot.json'), snap = JSON.parse(readFileSync(propsSnap, 'utf8'));
  snap.chip.annotations.push({ label: 'Screen readers announce the hint after the label' }); writeFileSync(propsSnap, JSON.stringify(snap));
  // The system's own script, as a product runs it: a moment after a button is drawn it gives it a fuller name. Its focus
  // ring is drawn on ::after. The page measures each variant once the script has answered, and reads the ring there.
  writeFileSync(join(dir, 'src', 'components', 'system.js'), "new MutationObserver(() => Promise.resolve().then(() => { for (const b of document.querySelectorAll('.button:not([aria-label])')) b.setAttribute('aria-label', 'Save now'); })).observe(document.body, { subtree: true, childList: true });");
  writeFileSync(join(dir, 'src', 'components', 'button.css'), readFileSync(join(dir, 'src', 'components', 'button.css'), 'utf8') + "\n.button { position: relative; }\n.button:focus-visible { outline: none; }\n.button::after { content: ''; position: absolute; inset: -3px; border-radius: inherit; }\n.button:focus-visible::after { outline: 2px solid var(--button-background); }\n");
  const cfg0 = JSON.parse(readFileSync(join(dir, 'ds-config.json'), 'utf8'));
  // A module of the team's own, kept outside the system (controlCenter.modules): a button beside the Theme choice that opens
  // a side panel, built with the page's own helpers (window.CC).
  mkdirSync(join(dir, 'tools', 'demo-module'), { recursive: true });
  writeFileSync(join(dir, 'tools', 'demo-module', 'module.js'), "var bar = CC.themeBar(); bar.insertAdjacentHTML('beforeend', CC.sysButton('button', 'Demo', ' data-demo')); bar.querySelector('[data-demo]').addEventListener('click', function (e) { CC.openPanel({ id: 'demo-panel', title: 'Demo', crumbs: ['Theme'], body: '<p class=\"demo-body\">' + CC.esc('<b>Hello</b>') + '</p>', from: e.currentTarget }); });");
  writeFileSync(join(dir, 'tools', 'demo-module', 'module.css'), '.demo-body { margin: 0; }');
  // Its data for this system, kept in a folder of its own ({ path, data }: <data>/<system>/*.json), apart from the module
  // and never in the system's project.
  const sysSlug = String(JSON.parse(readFileSync(join(dir, 'ds-config.json'), 'utf8')).name || 'system').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'system';
  mkdirSync(join(dir, 'tools', 'demo-data', sysSlug), { recursive: true });
  writeFileSync(join(dir, 'tools', 'demo-data', sysSlug, 'ocean.json'), JSON.stringify({ name: 'Ocean' }));
  writeFileSync(join(dir, 'ds-config.json'), JSON.stringify({ ...cfg0, systemScripts: ['src/components/system.js'], controlCenter: { ...(cfg0.controlCenter ?? {}), figmaCompare: true, modules: [{ path: 'tools/demo-module', data: 'tools/demo-data' }] } }));   // Figma beside the code is off unless asked
  // A Figma image of one variant, named as Figma names it, and a file that is not a variant name (left out).
  const shot = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  mkdirSync(join(dir, '.design-system-engine-refs', 'components', 'chip'), { recursive: true });
  writeFileSync(join(dir, '.design-system-engine-refs', 'components', 'chip', 'Size=L.png'), shot);
  writeFileSync(join(dir, '.design-system-engine-refs', 'components', 'chip', 'notes.png'), shot);
  // Do and Don't pictures, each named for its caption.
  for (const [kind, cap] of [['do', 'One filter per chip'], ['dont', 'A sentence in a chip']]) { mkdirSync(join(dir, '.design-system-engine-refs', 'components', 'chip', kind), { recursive: true }); writeFileSync(join(dir, '.design-system-engine-refs', 'components', 'chip', kind, `${cap}.png`), shot); }
  // What a person checked by hand: one as chip is now, one recorded before chip changed.
  spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--checked', 'chip', '1.3.3', '--by', 'QA'], { cwd: dir, encoding: 'utf8' });
  const ckFile = join(dir, 'design-system-engine-checked.json'), ck = JSON.parse(readFileSync(ckFile, 'utf8'));
  ck.checks.push({ component: 'chip', sc: '3.3.7', by: 'QA', at: '2026-09-01T10:00:00.000Z', signature: 'before' }); writeFileSync(ckFile, JSON.stringify(ck));
  // A component the team retired, still drawn in a page of the system, by its script and in its notes.
  writeFileSync(join(dir, 'contract.authored.json'), JSON.stringify({ components: { button: { status: 'deprecated', supersededBy: 'chip', since: '2.0' } } }));
  mkdirSync(join(dir, 'src', 'pages'), { recursive: true });
  writeFileSync(join(dir, 'src', 'pages', 'Home.jsx'), "import { Button } from '../components/Button';\nexport const Home = () => <Button Label=\"Save\" />;\n");
  // What the last audit found the chip drawing otherwise than Figma: an Effect row of its Parity. The page runs with
  // it as with any other row (a row built in the wrong place once stopped the page's script, and its build with it).
  mkdirSync(join(dir, '.design-system-engine-out'), { recursive: true });
  writeFileSync(join(dir, '.design-system-engine-out', 'effects.json'), JSON.stringify({ findings: [{ component: 'chip', part: null, what: 'shadow offset', figma: 'draws a shadow 0 4', code: 'draws a shadow 0 2', at: 'src/components/chip.css:1', side: 'code', message: 'chip shadow offset' }] }));
  const built = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center'], { cwd: dir, encoding: 'utf8' });
  assert.doesNotMatch(built.stdout + built.stderr, /script stopped|The page threw/, 'the page runs with an Effect row');
  const c = await launchChrome(chromePath);
  try {
    const { send, on, close } = await connectCDP(c.wsUrl);
    const errors = []; on('Runtime.exceptionThrown', (p) => errors.push(p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text));
    const { sessionId } = await openPage(send, `file://${join(dir, '.design-system-engine-out/control-center/index.html')}`);
    await waitForTrue(send, sessionId, FILE_PAGE_LOADED);
    const run = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true }, sessionId)).result.value;
    // Each state read once it is reached, never after a fixed time: the page keeps trying variants while it changes, and
    // a busy machine is slower than a quiet one.
    // Waiting for the page's own script to get there. Six seconds was enough on a quiet computer and not on one
    // running the rest of the suite, so the wait follows the machine (budget); and giving up now says so, because a
    // half-drawn page handed back makes the assertion after it read as wrong content when the page was never ready.
    // Thirty, not six: the accessibility table settles last, and six times this machine's scale still missed it
    // under a full run. A longer wait costs nothing until something is actually wrong.
    const until = untilWith(run, errors);
    const atWidth = atWidthWith(send, run, until, sessionId);
    const shownIs = (id) => until(`[...document.querySelectorAll('main > section')].filter((s) => !s.hidden).map((s) => s.id).join()`, (v) => v === id);
    // One view at a time: the page opens on Status (the index stays built, off the menu, each component's thumbnail in
    // it), and a component is drawn when it is opened.
    assert.equal(await run(`document.querySelectorAll('main > section[id^="c-"]').length`), 0, 'no component drawn before it is opened');
    assert.equal(await shownIs('status'), 'status', 'the page opens on Status');
    assert.equal(await run(`document.querySelector('.cc-nav a[href="#index"]').hidden`), true, 'the index is not in the menu');
    assert.equal(await run(`document.querySelector('a.cc-card[href="#c-chip"] .cc-thumb').childElementCount`), 0, 'the card waits for its page: its picture is drawn when the Components page opens (control-center-light-page.test.mjs)');
    // The module's button sits beside the Theme choice (made for it: this system has no brands), and opens its panel.
    assert.equal(await run(`!!document.querySelector('#mode-controls .cc-brand-ctl [data-demo]') && !!document.querySelector('style[data-cc-module="demo-module"]')`), true, 'a module\'s button and styles are in the page');
    assert.equal(await run(`(CC.moduleData['demo-module'].files || []).map((f) => f.file + ':' + f.name).join()`), 'ocean.json:Ocean', 'a module reads its own data for this system');
    await run(`document.querySelector('[data-demo]').click()`);
    assert.deepEqual(await until(`(() => { const p = document.getElementById('demo-panel'); return p && !p.hidden ? [p.querySelector('h1, h2, .cc-panel-title') && p.querySelector('h1, h2, .cc-panel-title').textContent.trim(), p.querySelector('.demo-body').textContent] : null; })()`, Boolean), ['Demo', '<b>Hello</b>'], 'the module\'s panel opens with its title and body, its words escaped');
    await run(`document.getElementById('demo-panel')._shut()`);
    assert.equal(await until(`document.getElementById('demo-panel').hidden`, (v) => v === true), true, 'and closes');
    // What only its page reads (its code) is in its part, loaded when its page opens: not in the data the Status page read.
    const chipCode = `(self.CC_DATA.components.find((c) => c.name === 'chip').source || { text: '' }).text.length`;
    assert.ok(/^assets\/index\.part\.[0-9a-f]{10}\.js$/.test(await run(`(self.CC_DATA.ccParts || {}).chip`)), 'the chip has a part');
    assert.equal(await run(chipCode), 0, 'its code is not in the first screen\'s data');
    await run(`location.hash = '#c-chip'`);
    assert.equal(await shownIs('c-chip'), 'c-chip');
    assert.ok(await run(chipCode) > 40, 'its code, whole, once its page opened');
    await until(`document.querySelectorAll('.pg-preview').length`, (v) => v === 1);
    // Each row of its tables (Parity, Accessibility, Documentation…) opens in full in a side panel, a card per column.
    const rowPanel = await until(`(() => { const tr = document.querySelector('#c-chip tr.cc-row-open[data-row-detail]'); if (!tr) return null; tr.cells[0].click(); const p = document.getElementById('cc-row-panel');
      return p && !p.hidden ? { title: p.querySelector('.cc-panel-head h2').textContent, cards: p.querySelectorAll('.cc-row-detail-body').length, sub: p.querySelector('.cc-panel-sub')?.textContent ?? '' } : null; })()`, (v) => !!v);
    assert.ok(rowPanel && rowPanel.title && rowPanel.cards >= 2, JSON.stringify(rowPanel));
    // Its cards' heads, and their tables' heads, stick under the panel's head as it scrolls, as the token panel's do: each
    // panel measures its head, and each card its own.
    const rowHeads = await until(`(() => { const d = document.querySelector('#cc-row-panel .cc-row-detail'), h = d.querySelector('.cc-panel-head'), c = d.querySelector('.cc-panel-body .pg-inspect'), ch = c && c.querySelector('.pg-inspect-head'); const ph = parseFloat(d.style.getPropertyValue('--cc-panel-head-h')), cardH = c ? parseFloat(c.style.getPropertyValue('--pg-card-head-h')) : 0; const first = ch && ch.nextElementSibling; return ph > 0 && cardH > 0 ? { ph: Math.round(ph), head: Math.round(h.getBoundingClientRect().height - 1), top: Math.round(parseFloat(getComputedStyle(ch).top)), covers: first ? Math.round(ch.getBoundingClientRect().bottom - first.getBoundingClientRect().top) : 0 } : null; })()`, (v) => !!v);
    assert.equal(rowHeads.ph, rowHeads.head, 'the panel head measured');
    assert.equal(rowHeads.top, rowHeads.ph, `a card's head sticks right under the panel's head (${JSON.stringify(rowHeads)})`);
    assert.ok(rowHeads.covers <= 0, `the first card's head, at rest, covers none of its own body (${JSON.stringify(rowHeads)})`);
    await run(`document.querySelector('#cc-row-panel [data-panel-close]').click()`);
    assert.equal(await until(`document.getElementById('cc-row-panel').hidden`, (v) => v === true), true, 'it closes');
    assert.equal(await run(`document.querySelectorAll('.pg-preview').length`), 1);
    assert.equal(await run(`document.querySelector('#c-chip .pg-preview .chip').getBoundingClientRect().height`), 24);
    // A prop with options is a dropdown (the owner's, 1 December 2026): its select, set as a person's choice sets it.
    await run(`(() => { const s = [...document.querySelectorAll('#c-chip .pg-ctl select')].find((x) => [...x.options].some((o) => o.value === 'L')); s.value = 'L'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
    assert.equal(await run(`document.querySelector('#c-chip .pg-preview .chip').classList.contains('chip--l')`), true);
    // The tokens behind what is drawn follow the control just set; every token it has is in Parity, not here.
    assert.match(await run(`document.querySelector('#c-chip .pg-tokens').textContent`), /--chip-background/);
    assert.equal(await run(`document.querySelectorAll('#c-chip [data-area="play"] .pg-own').length`), 0, 'no Its tokens table');
    // A border in currentColor is drawn in the element's text colour: its row names the token that colour reads, never
    // a bare value (a library's buttons drew their border so).
    await run(`(() => { const st = document.createElement('style'); st.id = 'cur-probe'; st.textContent = '#c-chip .pg-preview .chip { color: var(--chip-background) !important; border: 1px solid currentColor !important; }'; document.head.appendChild(st); const s = [...document.querySelectorAll('#c-chip .pg-ctl select')].find((x) => [...x.options].some((o) => o.value === 'L')); s.value = [...s.options].find((o) => o.value !== 'L').value; s.dispatchEvent(new Event('change', { bubbles: true })); s.value = 'L'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
    assert.match(await until(`[...document.querySelectorAll('#c-chip .pg-tokens tr')].map((tr) => tr.textContent).find((t) => /^border/.test(t)) || ''`, (v) => /--chip-background/.test(v), 'the border row in currentColor'), /--chip-background/, 'a border in currentColor names its text colour\'s token');
    await run(`document.getElementById('cur-probe').remove()`);
    // The code a product writes for what is shown: its own tag, the prop just set, a default left out; copied by the
    // system's own button.
    assert.equal(await run(`document.querySelector('#c-chip .pg-code code').textContent`), '<Chip Size="L" Icon={false} Label="Filter" />');
    assert.equal(await run(`document.querySelector('#c-chip .pg-code [data-copy]').tagName`), 'BUTTON');
    // Inspect sits with the stage's tools, a mark with its name said and on hover, not with the props.
    assert.equal(await run(`[...document.querySelectorAll('#c-chip .pg-actions button')].map((b) => b.textContent).filter((x) => /Inspect|specs/i.test(x)).join()`), '');
    assert.equal(await run(`[...document.querySelectorAll('#c-chip .pg-stage-bar--tools .pg-stage-tools button')].map((b) => b.textContent + ':' + b.title + ':' + !!b.querySelector('svg') + ':' + b.matches('.cc-btn.cc-btn--square:not(.cc-btn--icon)')).join()`), 'Resize:Resize:true:true,Inspect:Inspect:true:true,Figma beside the code:Figma beside the code:true:true', 'the tools plain square buttons down the stage\'s left, Figma beside the code one of them (the owner\'s, 8 December 2026)');
    assert.equal(await run(`!!document.querySelector('#c-chip .pg-all-variants, #c-chip .pg-vpick .cc-btn--square')`), false, 'no All variants side by side: Select variant alone (the owner\'s, 8 December 2026)');
    // On a phone Variant, a value's field, a switch and the stage's buttons all end on the page's right margin (the
    // owner's, 28 December 2026: the switch stood 3px past it and Variant 4px short).
    await send('Emulation.setDeviceMetricsOverride', { width: 360, height: 780, deviceScaleFactor: 1, mobile: false }, sessionId);
    const ends = await until(`(() => { const s = document.getElementById('c-chip'), on = [...s.querySelectorAll('.pg-panel-seg button')].find((b) => /Properties/.test(b.textContent)); if (on && on.getClientRects().length && on.getAttribute('aria-pressed') !== 'true') on.click(); const at = ['.pg-vpick-btn', '.pg-controls .cc-input', '.pg-controls .pg-switch', '.pg-zoom'].map((q) => { const e = [...s.querySelectorAll(q)].find((x) => x.getClientRects().length); return e ? Math.round(e.getBoundingClientRect().right) : 0; }); return JSON.stringify({ at, end: document.documentElement.clientWidth - parseFloat(getComputedStyle(document.getElementById('cc-main')).paddingRight) }); })()`, (v) => { const x = JSON.parse(v); return x.at.every((r) => r === x.end); }, 'one right edge on a phone');
    assert.deepEqual([...new Set(JSON.parse(ends).at)], [JSON.parse(ends).end], ends);
    await send('Emulation.clearDeviceMetricsOverride', {}, sessionId);
    // Select variant at the top of the properties (the owner's, 8 December 2026): it lists each group's choices by name,
    // the one in the Playground checked; a click sets it and closes the list, the properties under it showing it.
    assert.equal(await run(`(() => { const b = document.querySelector('#c-chip .pg-vpick-btn'); return b.querySelector('.cc-dd-label').textContent + '|' + b.querySelector('.cc-dd-value').textContent + '|' + b.getAttribute('aria-expanded') + '|' + document.querySelector('#c-chip .pg-vlist').hidden + '|' + !!document.querySelector('#c-chip [data-left-go]'); })()`), 'Variant|L · Off|false|true|false', 'the page\'s dropdown, saying the variant in the Playground');
    await run(`document.querySelector('#c-chip .pg-vpick-btn').click()`);
    assert.equal(await run(`[...document.querySelectorAll('#c-chip .pg-vgroup')].map((g) => g.getAttribute('aria-label') + ':' + [...g.querySelectorAll('.pg-vitem')].map((x) => x.textContent + (x.getAttribute('aria-checked') === 'true' ? '*' : '')).join('|')).join()`), 'Size:M|L*,Icon:Off*|On');
    assert.equal(await run(`[...document.querySelectorAll('#c-chip .pg-vitem')].every((x) => x.matches('.cc-dd-option') && x.lastElementChild.matches('.cc-flyout-on'))`), true, 'the page\'s list option, its check at the right');
    await run(`[...document.querySelectorAll('#c-chip .pg-vitem')].find((x) => x.textContent === 'M').click()`);
    assert.equal(await run(`document.querySelector('#c-chip .pg-preview .chip').classList.contains('chip--l') + '|' + document.querySelector('#c-chip .pg-vlist').hidden + '|' + [...document.querySelectorAll('#c-chip .pg-vitem[aria-checked="true"]')].map((x) => x.textContent).join() + '|' + document.querySelector('#c-chip .pg-vpick-btn .cc-dd-value').textContent`), 'false|true|M,Off|M · Off');
    await run(`document.querySelector('#c-chip .pg-vpick-btn').click()`);
    await run(`[...document.querySelectorAll('#c-chip .pg-vitem')].find((x) => x.textContent === 'L').click()`);
    assert.equal(await run(`!!document.querySelector('#c-chip .pg-stage-bar--bottom') + '|' + !!document.querySelector('#c-chip .pg-anat-line')`), 'false|false', 'one bar, no hint line (the owner\'s, 8 December 2026)');
    // The sizing by the system's own modes (the owner's, 8 December 2026): this system's Sizing has one mode, so no
    // control at all; with more, one square button showing the size now and its flyout of every size (checked below).
    assert.equal(await run(`document.querySelector('#c-chip .pg-stage-size').children.length + '|' + document.querySelector('#c-chip .pg-stage-bar--tools').hidden`), '0|false', 'one sizing mode: no control, the tools still shown');
    // Three columns (the owner's, 8 December 2026): the properties alone at the left, the stage, the layers, tokens and code at the right.
    assert.equal(await run(`(() => { const card = document.querySelector('#c-chip .pg-preview-card'); return [...card.children].filter((k) => k.offsetParent).map((k) => (k.className.match(/pg-panel--props|pg-preview-col|pg-panel--side/) || [''])[0]).filter(Boolean).join() + '|' + !!card.querySelector('.pg-panel--props .pg-controls > *') + '|' + [...card.querySelectorAll('.pg-panel--side [data-pane-go]')].map((b) => b.dataset.paneGo).join() + '|' + card.querySelectorAll('.pg-panel-grip').length; })()`), 'pg-panel--props,pg-preview-col,pg-panel--side|true|props,tokens,layers,code|2');
    // Wide, Properties is no pane of the switch (its own column); narrow it is one, open at first (the owner's, 8 December 2026).
    assert.equal(await run(`(() => { const card = document.querySelector('#c-chip .pg-preview-card'), one = getComputedStyle(card).gridTemplateColumns.trim().split(/\\s+/).length === 1, b = card.querySelector('[data-pane-go="props"]'); return [one === card.classList.contains('pg-pane-narrow'), (getComputedStyle(b).display === 'none') === !one, !one || (b.getAttribute('aria-pressed') === 'true' && [...card.querySelectorAll('.pg-panel--side .pg-panel-pane')].every((p) => !p.offsetParent))].join('|'); })()`), 'true|true|true', 'Properties a pane of the switch only on a narrow page, open at first there');
    // The tokens' names as wide as the longest too (the owner's, 8 December 2026): measured once their pane shows.
    assert.equal(await run(`(() => { document.querySelector('#c-chip [data-pane-go="tokens"]').click(); return 'ok'; })()`), 'ok');
    for (let i = 0; i < 40 && !(await run(`document.querySelector('#c-chip .pg-panel--side .pg-panel-pane[data-pane="tokens"]').style.getPropertyValue('--pg-name-fit')`)); i++) await new Promise((r) => setTimeout(r, 50));
    assert.equal(await run(`(() => { const p = document.querySelector('#c-chip .pg-panel--side .pg-panel-pane[data-pane="tokens"]'); const cells = [...p.querySelectorAll('.pg-tokens tr > :first-child')]; return !!p.style.getPropertyValue('--pg-name-fit') + '|' + cells.filter((t) => t.scrollWidth > t.clientWidth + 1).length; })()`), 'true|0');
    await run(`document.querySelector('#c-chip [data-pane-go="layers"]').click()`);
    // The properties' names as wide as the longest, none cut (the owner's, 8 December 2026).
    for (let i = 0; i < 40 && !(await run(`document.querySelector('#c-chip .pg-panel--props .pg-panel-pane[data-pane="props"]').style.getPropertyValue('--pg-name-fit')`)); i++) await new Promise((r) => setTimeout(r, 50));
    assert.equal(await run(`(() => { const p = document.querySelector('#c-chip .pg-panel--props .pg-panel-pane[data-pane="props"]'); return /^\\d+px$/.test(p.style.getPropertyValue('--pg-name-fit')) + '|' + [...p.querySelectorAll('.pg-ctl-label')].filter((l) => l.scrollWidth > l.clientWidth + 1).length; })()`), 'true|0');
    // Width lives on the component, not in the Properties column: a handle each side, shown only once the dock's Resize
    // is on, and Reset width under it only once the width is changed.
    const resizeBtn = `[...document.querySelectorAll('#c-chip .pg-stage-tools button')].find((b) => b.title === 'Resize')`;
    assert.equal(await run(`!!document.querySelector('#c-chip .pg-panel .pg-width') + '|' + document.querySelectorAll('#c-chip .pg-wsize > .pg-wgrip[role="separator"]').length + '|' + document.querySelector('#c-chip .pg-wsize').hidden + '|' + document.querySelector('#c-chip .pg-wreset').hidden`), 'false|2|true|true');
    await run(`${resizeBtn}.click()`);
    assert.equal(await run(`${resizeBtn}.getAttribute('aria-pressed') + '|' + document.querySelector('#c-chip .pg-wsize').hidden + '|' + [...document.querySelectorAll('#c-chip .pg-wgrip')].every((g) => !g.hidden) + '|' + document.querySelector('#c-chip .pg-wreset').hidden`), 'true|false|true|true');
    assert.equal(await run(`document.querySelectorAll('#c-chip .pg-preview [data-hit]').length`), 0);
    // No Full width button: the preview card keeps its layout.
    assert.equal(await run(`[...document.querySelectorAll('#c-chip .pg-actions button')].some((b) => b.textContent === 'Full width')`), false);
    // Width: a chosen width draws it in a frame of that width with the page's own stylesheets; Fit brings the live
    // preview back.
    await run(`(() => { const h = location.hash.replace(/([?&])width=[^&]*&?/, '$1').replace(/[?&]$/, ''); location.hash = h + (h.includes('?') ? '&' : '?') + 'width=phone'; })()`);
    await until(`document.querySelector('#c-chip .pg-preview').hidden`, (v) => v === true, 'the frame at the width the link names');
    assert.equal(await run(`document.querySelector('#c-chip .pg-frame iframe').style.width`), '375px');
    assert.equal(await run(`(() => { const d = document.querySelector('#c-chip .pg-frame iframe').contentDocument; const e = d.querySelector('.pg-frame-stage .chip'); return !!e && d.defaultView.getComputedStyle(e).height; })()`), '32px', 'styled by the system in the frame, at the size set (L)');
    assert.match(await run(`document.querySelector('#c-chip .pg-frame-label').textContent`), /Phone.*375px wide/);
    assert.equal(await run(`document.querySelector('#c-chip .pg-wreset').hidden`), false, 'Reset width once the width is changed');
    await run(`document.querySelector('#c-chip .pg-wreset').click()`);
    assert.equal(await run(`document.querySelector('#c-chip .pg-frame').hidden + '|' + document.querySelector('#c-chip .pg-preview').hidden + '|' + document.querySelector('#c-chip .pg-wreset').hidden`), 'true|false|true');
    // A handle moved with the keyboard: the component drawn in a frame that much wider about its middle, its pixels in
    // the chip and in the address; a width near a named one lands on it.
    await run(`(() => { const g = document.querySelector('#c-chip .pg-wgrip[data-side="r"]'); g.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); })()`);
    assert.match(await run(`document.querySelector('#c-chip .pg-frame iframe').style.width + '|' + document.querySelector('#c-chip .pg-wgrip[data-side="r"]').getAttribute('aria-valuenow') + 'px|' + location.hash`), /^(\d+)px\|\1px\|.*width=\1$/);
    // Resize turned off puts the width back to Fit, the handles away.
    await run(`${resizeBtn}.click()`);
    assert.equal(await run(`document.querySelector('#c-chip .pg-wsize').hidden + '|' + document.querySelector('#c-chip .pg-frame').hidden + '|' + /width=/.test(location.hash)`), 'true|true|false');
    // A link to the variant: the props set away from their defaults in the address, kept as they change, and a link
    // opened sets them, the controls following.
    assert.equal(await run(`location.hash`), '#c-chip?Size=L');
    assert.equal(await run(`[...document.querySelectorAll('#c-chip .pg-actions button')].some((b) => b.textContent === 'Copy link')`), false, 'no Copy link button: the address bar holds the link');
    await run(`location.hash = '#status'`); await shownIs('status');
    await run(`(() => { const s = [...document.querySelectorAll('#c-chip .pg-ctl select')].find((x) => [...x.options].some((o) => o.value === 'M')); s.value = 'M'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
    assert.equal(await run(`location.hash`), '#status', 'a view not shown leaves the address alone');
    await run(`location.hash = '#c-chip?Size=L&Nope=1'`); await shownIs('c-chip');
    await until(`!!document.querySelector('#c-chip .pg-preview .chip.chip--l')`, (v) => v === true);
    assert.equal(await run(`document.querySelector('#c-chip .pg-preview .chip').classList.contains('chip--l') + '|' + [...document.querySelectorAll('#c-chip .pg-ctl select')].find((x) => [...x.options].some((o) => o.value === 'L')).value`), 'true|L', 'the dropdown follows the address');
    // Figma beside the code: the image of the variant set (Size=L), beside a still copy of it, or over it with a slider;
    // a variant Figma has no image of says so.
    const figmaBtn = `[...document.querySelectorAll('#c-chip .pg-stage-tools button')].find((b) => b.title === 'Figma beside the code')`;
    await run(`${figmaBtn}.click()`);
    for (let i = 0; i < 40 && !(await run(`!!document.querySelector('#c-chip .pg-compare img')`)); i++) await new Promise((r) => setTimeout(r, 50));
    assert.equal(await run(`document.querySelector('#c-chip .pg-compare').hidden + '|' + document.querySelectorAll('#c-chip .pg-compare img').length + '|' + !!document.querySelector('#c-chip .pg-compare .chip[inert]')`), 'false|1|true');
    await run(`[...document.querySelectorAll('#c-chip .pg-compare-bar [data-v]')].find((b) => b.dataset.v === 'over').click()`);
    assert.equal(await run(`!document.querySelector('#c-chip .pg-compare-amount').hidden && /inset\\(0px? 50%/.test(document.querySelector('#c-chip .pg-compare-img').style.clipPath)`), true);
    await run(`(() => { const s = [...document.querySelectorAll('#c-chip .pg-ctl select')].find((x) => [...x.options].some((o) => o.value === 'M')); s.value = 'M'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
    for (let i = 0; i < 40 && !(await run(`/no image of this variant/.test(document.querySelector('#c-chip .pg-compare').textContent)`)); i++) await new Promise((r) => setTimeout(r, 50));
    assert.match(await run(`document.querySelector('#c-chip .pg-compare').textContent`), /Figma has no image of this variant yet \(it has 1 of others\)/);
    await run(`${figmaBtn}.click()`);
    await run(`(() => { const s = [...document.querySelectorAll('#c-chip .pg-ctl select')].find((x) => [...x.options].some((o) => o.value === 'L')); s.value = 'L'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
    // A token's name opens a panel in place: its value, the components that use it and a copy button; the page stays where
    // it is, and Escape closes it, the focus back on the name.
    await run(areaGo('#c-chip', 'parity'));
    // On a wide window, where the table shows every column (narrower, a column may be in the row's panel only).
    await atWidth(1200);
    // In the table a token is its name alone; the row's panel names it and has where it is used as a table (the owner's,
    // 8 December 2026), never a link to open.
    assert.equal(await run(`!!document.querySelector('#c-chip .pg-par table .cc-token-link')`), false, 'no token button inside a table row');
    await run(`[...document.querySelectorAll('#c-chip .pg-par table tbody tr')].find((tr) => /--chip-background/.test(tr.textContent)).click()`);
    await until(`!!document.querySelector('.cc-panel-body .cc-users-grid')`, (v) => v === true, 'the row panel has where the token is used');
    assert.match(await run(`document.querySelector('.cc-panel-body .cc-users-grid').closest('.cc-panel-body').textContent`), /Code--chip-background.*Where it is used.*Component.*chip/s);
    assert.equal(await run(`!!document.querySelector('.cc-panel-body .cc-users-grid').closest('.cc-panel-body').querySelector('.cc-token-link[data-token]')`), false, 'the panel names the token, no link');
    await run(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);   // the row panel closes
    // A token's name, where a page still links it (a token's own page, a chain of tokens), opens its panel in place.
    await run(`document.querySelector('#c-chip .pg-areas').insertAdjacentHTML('afterend', '<button type="button" class="cc-token-link" data-token="--chip-background" aria-expanded="false" aria-haspopup="dialog" id="tk-probe">--chip-background</button>')`);
    const tokenBtn = `document.getElementById('tk-probe')`;
    const hashBefore = await run(`location.hash`);
    await run(`${tokenBtn}.click()`);
    assert.equal(await run(`${tokenBtn}.getAttribute('aria-expanded') + '|' + document.querySelector('.cc-token-pop').hidden + '|' + location.hash`), 'true|false|' + hashBefore);
    assert.match(await run(`document.querySelector('.cc-token-pop').textContent`), /--chip-background.*Used by.*chip.*Copy --chip-background/s);
    assert.equal(await run(`document.activeElement === document.querySelector('.cc-token-pop')`), true);
    await run(`document.querySelector('.cc-token-pop').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
    assert.equal(await run(`document.querySelector('.cc-token-pop').hidden + '|' + (document.activeElement === ${tokenBtn})`), 'true|true');
    await run(`${tokenBtn}.remove()`);
    await send('Emulation.clearDeviceMetricsOverride', {}, sessionId);
    await new Promise((r) => setTimeout(r, 200));
    // The full view of what uses a token stays at its address.
    await run(`location.hash = '#uses?t=--chip-background'`); await shownIs('uses');
    await until(`document.getElementById('uses').textContent`, (v) => /Used by/.test(v));
    assert.match(await run(`document.getElementById('uses').textContent`), /--chip-background.*One component uses it.*Used by.*chip/s);
    await run(`location.hash = '#c-chip?Size=L'`); await shownIs('c-chip');
    // Its API read from Chip.jsx (its own API area), and its accessibility: the role's obligations with their WCAG criterion, the text
    // contrast measured as drawn, and no browser check yet.
    assert.match(await run(`document.querySelector('#c-chip [data-area="api"] .pg-footer').textContent`), /Props.*Label.*default Filter.*Read from src\/components\/Chip\.jsx/s, 'its API in an area of its own');
    // Every variant tried in the browser when the Accessibility area shows, whatever the Playground has set, as Parity
    // lists everything: the chip's Size, Icon and pressed sides, each check said once with the variants it holds in.
    await run(areaGo('#c-chip', 'a11y'));
    const a11y = await run(`document.querySelector('#c-chip .pg-a11y').textContent`);
    // One table by WCAG criterion, in the Playground's card, the same table as Parity's and the To do page's: the issue
    // number, the criterion, the status with when and where it was read, and the arrow that opens the row; what the
    // Figma notes say, what was found and what to do are read in the row's panel, so the table has room for the rest. A count above
    // it and when the audit last ran. Only what applies. No separate table of sources.
    assert.match(a11y, /Task nr.*WCAG.*Where.*Status.*Last checked/, 'the task, its criterion, where it is fixed, its status and when it was checked');
    // What the checks look at beyond WCAG 2.2 at A and AA (wcag21.mjs BEYOND_AA): a row of its own, in words, after
    // the criteria, and never read as a criterion that failed.
    assert.match(a11y, /Forced colours: icons, borders, states and the focus ring stay visible/, 'high contrast mode is a row of its own');
    assert.match(a11y, /Reduced motion: what moves stops for a person who asks for less/, 'reduced motion is a row of its own');
    assert.doesNotMatch(a11y, /WCAG Forced colours|WCAG Reduced motion/, 'neither is named as a criterion');
    assert.doesNotMatch(await run(`document.querySelector('#c-chip .pg-a11y thead').textContent`), /Figma|found|What to do/, 'what to do, what the Figma notes say and what was found: in the row\'s panel only');
    assert.equal(await run(`[...document.querySelectorAll('#c-chip .pg-a11y tbody tr.cc-row-open')].every((tr) => tr.lastElementChild.matches('td.cc-row-go') && !!tr.lastElementChild.querySelector('svg'))`), true, 'every row that opens ends with its arrow');
    assert.doesNotMatch(await run(`document.querySelector('#c-chip .pg-a11y thead').textContent`), /What it means|Where it is read from/, 'no column of its own: what a criterion means is in its tip');
    assert.ok(await run(`!!document.querySelector('#c-chip .pg-a11y .pg-par-card .pg-par-table')`), 'in a card table');
    // What a criterion means shows from its name, in the page's one tooltip (the same as the Status page's), on hover
    // and focus; Escape hides it.
    // ?. after find: the row is written by a measurement the page makes live, and a run where that has not finished
    // has no 2.1.1 row at all. Without this the expression throws, the wait reports "undefined", and the failure
    // reads as the tooltip being wrong rather than as the row never arriving.
    const tip = `[...document.querySelectorAll('#c-chip .pg-a11y .cc-mx-why')].find((w) => /^2\.1\.1/.test(w.textContent))?.querySelector('.cc-btn--info')`;
    // The tip is wired to its text as the table settles: waited for, not read before it is there.
    assert.match(await until(`document.getElementById(${tip}?.getAttribute('aria-describedby'))?.textContent ?? ''`, (v) => /How it is checked/.test(v ?? '')), /^WCAG 2\.1\.1 Keyboard \(A\)What it means.*How it is checked/);
    assert.equal(await run(`!document.querySelector('.cc-token-pop') || document.querySelector('.cc-token-pop').hidden`), true, 'no second kind of tip');
    assert.match(a11y, /2\.1\.1 Keyboard \(A\)/);
    // What was found and what to do: in each row's panel (a row and its panel read together).
    const a11yFull = () => run(ROWS_FULL('#c-chip .pg-a11y-rows'));
    const a11yRead = await a11yFull();
    assert.match(a11yRead, /a <button type="button"> with aria-pressed/);
    // Its filters are the Accessibility page's: the same chips, in the Status page's words, counting its rows.
    assert.match(await until(`[...document.querySelectorAll('#c-chip .pg-a11y .cc-todo-head .cc-chip[data-chip]')].map((b) => b.textContent).join('|')`, (v) => /Met/.test(v)), /Met \(\d+\)/, 'its chips count what is met, in the Status page\'s word');
    assert.equal(await run(`[...document.querySelectorAll('#c-chip .pg-a11y tbody tr')].every((r) => /^(done|todo|check|none|pending)$/.test(r.dataset.status) && r.querySelector('.pg-par-sign'))`), true);
    assert.equal(await run(`[...document.querySelectorAll('#c-chip .pg-a11y .cc-a11y-table thead th[data-sort]')].map((th) => th.textContent).join('|')`), 'Task nr|WCAG|Where|Status|Last checked', 'the Accessibility page\'s columns, the component left out');
    // The page tries the keyboard on every variant after it is drawn: wait for that result (its 2.1.1 row says what Tab
    // reached), never for a fixed time, so a busy machine reads it as a quiet one does.
    let live = '';
    // Each try reads the keyboard row alone (2.1.1), then the whole table once it is there.
    for (let i = 0; i < 240 && !(/Tab reaches it once: "Filter"\..*In all \d+ variants\./.test(live) && /Given by the browser: Space flips aria-pressed/.test(live)); i++) {
      if (i) await new Promise((r) => setTimeout(r, 250));
      live = await run(ROWS_FULL_OF('#c-chip .pg-a11y-rows', '/2\\.1\\.1|Tab reaches|Space flips/'));
    }
    live = await a11yFull();
    assert.match(live, /Tab reaches it once: "Filter"\..*In all \d+ variants\./);
    assert.match(live, /Given by the browser: Space flips aria-pressed/, 'a native button answers Space itself');
    assert.match(live, /Tested in this browser \(Chrome \d+\)/, 'each finding says where it comes from, in the reader\'s own browser named with its version, its date said once, in Last checked');
    // The text contrast is measured on the same pass, as each variant is drawn, and joins the table with these results:
    // read with them, never from the table as first drawn.
    assert.match(live, /1\.4\.3 Contrast \(Minimum\) \(AA\).*Text (at least )?\d+\.\d:1|\d+\.\d:1 on .* variants and colour modes/s);
    // What a person checks names the component and the part it is about.
    assert.match(live, /On chip, its (\w+ part|text)[^.]*, a person checks that/);
    // Each area has its own address, to send someone to it.
    assert.match(await run(`location.hash`), /^#c-chip\/accessibility/);
    // What it does when used is tried on a few variants after that, one at a time: then the Playground is drawn as set.
    for (let i = 0; i < 120 && await run(`!!document.querySelector('#c-chip .pg-offstage')`); i++) await new Promise((r) => setTimeout(r, 250));
    assert.equal(await run(`document.querySelector('#c-chip .pg-preview .chip').classList.contains('chip--l')`), true, 'the variant is as set after the tries');
    assert.equal(await run(`document.querySelector('#c-chip [data-area="play"]').hidden`), true, 'the Playground stays out of sight');
    // Another page mode: what was tried in every colour mode while the page was built stands, with its ratio.
    await run(`(() => { const s = document.querySelector('#cc-theme-select'); s.selectedIndex = [...s.options].findIndex((o) => o.textContent === 'Dark'); s.dispatchEvent(new Event('change', { bubbles: true })); })()`);   // the system's own mode menu
    assert.equal(await run(`document.documentElement.getAttribute('data-theme')`), 'dark');
    await run(areaGo('#c-chip', 'play'));
    await run(areaGo('#c-chip', 'a11y'));
    assert.match(await run(ROW_FULL(`[...document.querySelectorAll('#c-chip .pg-a11y-rows tr')].find((r) => r.querySelector('.cc-todo-area') && /1\.4\.3 Contrast/.test(r.querySelector('.cc-todo-area').textContent))`)), /\d+\.\d:1.*(Met|Issues)/s, 'measured again in the other mode');
    await run(areaGo('#c-chip', 'play'));
    // At the stage's right, one column: its layers, the tokens behind what is drawn or its code, chosen with the page's
    // own icon switch, the layers first; the properties have the left column to themselves (the owner's, 8 December 2026).
    assert.deepEqual(JSON.parse(await run(`JSON.stringify([...document.querySelectorAll('#c-chip .pg-panel-seg [data-pane-go]')].map((b) => b.getAttribute('data-pane-go') + ':' + b.getAttribute('aria-pressed')))`)), ['props:false', 'tokens:false', 'layers:true', 'code:false']);
    // Layers: the parts as a tree, on and off Inspect.
    assert.match(await run(`[...document.querySelectorAll('#c-chip .pg-layer')].map((r) => r.getAttribute('aria-level') + ':' + r.querySelector('.pg-layer-name').textContent).join()`), /^1:chip,2:/, 'the component, then its parts one level in');
    assert.equal(await run(`[...document.querySelectorAll('#c-chip .pg-panel-pane')].filter((p) => !p.hidden).map((p) => p.dataset.pane).join()`), 'props,layers');
    assert.equal(await run(`!!document.querySelector('#c-chip .pg-panel-pane[data-pane="tokens"] .pg-tokens') && !!document.querySelector('#c-chip .pg-panel-pane[data-pane="code"] .pg-code [data-copy]')`), true);
    await run(`document.querySelector('#c-chip [data-pane-go="tokens"]').click()`);
    assert.equal(await run(`[...document.querySelectorAll('#c-chip .pg-panel-pane')].filter((p) => !p.hidden).map((p) => p.dataset.pane).join()`), 'props,tokens');
    await run(`document.querySelector('#c-chip [data-pane-go="layers"]').click()`);
    // Variants is no area of the chip's (it has no option grid): Variant, above the properties, chooses one.
    assert.equal(await run(`!!document.querySelector('#c-chip .pg-areas [data-v="variants"]')`), false);
    assert.equal(await run(`!!document.querySelector('.pg-spread-box, .pg-spread-btn')`), false, 'no side-by-side view of a prop\'s options left');
    // The page in areas, one at a time, switched with the system's own control; the chosen one stays for the next view.
    // Built with only where the component is made of others (the chip is not); Used in only once products' pages are
    // read (this system names none). Decisions, since the difference this system kept on the chip is read at last.
    assert.equal(await run(`[...document.querySelectorAll('#c-chip .pg-areas [data-v]')].map((b) => b.textContent.split(',')[0]).join()`), 'Playground,Audit,Build,Activity', 'five tabs at most, each the areas of one kind (the owner\'s, 12 December 2026), Adoption left out with nothing in it');
    assert.equal(await run(`[...document.querySelectorAll('#c-chip .pg-areas [data-v]')].map((b) => b.dataset.list ? JSON.parse(b.dataset.list).map((x) => x.label).join('+') : b.textContent.split(',')[0]).join()`), 'Playground,Parity+Rules+Accessibility+Documentation,Dependencies+Motion+Code,Activity', 'Specs is part of the Playground, not an area of its own, and Rules there since a rule to fix or to decide changes the chip');
    assert.equal(await run(`[...document.querySelectorAll('#c-chip .pg-area')].filter((a) => !a.hidden).map((a) => a.dataset.area).join()`), 'play');
    // Audit's tab opens its list, the page's one menu, every area with its dot; choosing Parity shows it and the tab
    // says so as a filter chip does ("Audit Parity"), its dot Parity's own; the list closes.
    // Opened and read in one go: a scroll of the page closes the list, as any menu of the page.
    assert.equal(await run(`${areaTab('#c-chip', 'parity')}.click(), [...document.querySelectorAll('.cc-tab-menu [data-pick]')].map((m) => m.dataset.pick).join() + '|' + ${areaTab('#c-chip', 'parity')}.getAttribute('aria-expanded')`), 'parity,rules,a11y,docs|true');
    await run(`{ if (!document.querySelector('.cc-tab-menu')) ${areaTab('#c-chip', 'parity')}.click(); window.dispatchEvent(new Event('resize')); }`);
    assert.equal(await run(`!!document.querySelector('.cc-tab-menu')`), true, 'the page telling its scripts of a resize, with nothing resized, leaves the list open');
    await run(`{ if (!document.querySelector('.cc-tab-menu')) ${areaTab('#c-chip', 'parity')}.click(); document.querySelector('.cc-tab-menu [data-pick="parity"]').click(); }`);
    assert.equal(await run(`${areaTab('#c-chip', 'parity')}.textContent.split(',')[0] + '|' + !!document.querySelector('.cc-tab-menu')`), 'Audit Parity|false');
    assert.equal(await run(`[...document.querySelectorAll('#c-chip .pg-area')].filter((a) => !a.hidden).map((a) => a.dataset.area).join()`), 'parity');
    // Parity: one table of everything the chip has (props, variables, values), Figma beside code, what to do, a status and
    // when, the same table as the Accessibility area's and the To do page's.
    const parRows = await run(`[...document.querySelectorAll('#c-chip .pg-par-table tbody tr')].map((r) => r.dataset.type + ':' + r.dataset.status)`);
    assert.ok(parRows.some((r) => /^Prop:/.test(r)) && parRows.some((r) => /^Token:/.test(r)), 'props and tokens: ' + parRows);
    const parityText = await run(`document.querySelector('#c-chip [data-area="parity"]').textContent`);
    assert.match(parityText, /Task nr.*Type.*Figma.*Code.*Status.*Last checked/s);
    assert.doesNotMatch(await run(`document.querySelector('#c-chip [data-area="parity"] thead').textContent`), /What to do/, 'what to do: in the row\'s panel only');
    assert.doesNotMatch(parityText, /Of \d+, \d+ the same/, 'no line counting what is the same, what differs and what is on one side');
    assert.deepEqual(await run(`[...document.querySelectorAll('#c-chip [data-area="parity"] tr[data-status="done"]')].filter((tr) => /Same/.test(tr.lastElementChild.textContent)).length`), 0, 'a row that is done says nothing more under Done');
    // Its chips show one status at a time, on Parity's own table, never on the Accessibility tables beside it.
    await run(`document.querySelector('#c-chip [data-area="parity"] .cc-chip[data-st="done"]').click()`);
    assert.deepEqual(await run(`[...new Set([...document.querySelectorAll('#c-chip [data-area="parity"] .pg-par-table tbody tr')].filter((r) => getComputedStyle(r).display !== 'none').map((r) => r.dataset.status))]`), ['done']);
    assert.equal(await run(`[...document.querySelectorAll('#c-chip .pg-a11y tbody tr')].some((r) => r.classList.contains('cc-st-off'))`), false);
    assert.equal(await run(`!!document.querySelector('#c-chip .pg-par-filter')`), false, 'no type filter: the chips filter');
    // No All chip: Clear filters lets the chosen status go (the owner's, 3 December 2026).
    assert.equal(await run(`document.querySelector('#c-chip [data-area="parity"] [data-st-clear]').hidden`), false, 'Clear filters shows once a status is chosen');
    await run(`document.querySelector('#c-chip [data-area="parity"] [data-st-clear]').click()`);
    assert.equal(await run(`!!document.querySelector('#c-chip [data-area="parity"] .cc-chip[data-st="all"]')`), false, 'no All chip');
    // Inspect: the Playground turns into its anatomy (an inert copy at the Playground's size, as the controls set it, each part, padding
    // and gap outlined, never filled with a colour); a click on one says in one line what it is and its value; again
    // puts the live component back.
    await run(areaGo('#c-chip', 'play'));
    assert.equal(await run(`document.querySelector('#c-chip .pg-anatomy').hidden`), true, 'off until asked for');
    const liveH = await run(`document.querySelector('#c-chip .pg-preview .chip').getBoundingClientRect().height`);
    await run(`[...document.querySelectorAll('#c-chip .pg-stage-tools button')].find((b) => /nspect/.test(b.textContent)).click()`);
    // Drawn on the next frame: waited for, as a busy machine can take longer than a fixed pause.
    for (let i = 0; i < 60 && !(await run(`document.querySelectorAll('#c-chip .pg-anat-space').length`)); i++) await new Promise((r) => setTimeout(r, 50));
    assert.equal(await run(`[...document.querySelectorAll('#c-chip .pg-stage-tools button')].find((b) => /nspect/.test(b.textContent)).getAttribute('aria-pressed') + '|' + document.querySelector('#c-chip .pg-preview').hidden`), 'true|true', 'the inspector in the live component\'s place');
    assert.ok(await run(`document.querySelectorAll('#c-chip .pg-anat-space').length`) >= 2);
    assert.equal(await run(`[...document.querySelectorAll('#c-chip .pg-anat-marks > *')].every((m) => { const b = getComputedStyle(m).backgroundColor; return m.classList.contains('pg-anat-num') || b === 'rgba(0, 0, 0, 0)'; })`), true, 'no colour fills on the drawing');
    assert.equal(await run(`document.querySelector('#c-chip .pg-anatomy .chip').closest('[inert]') !== null`), true, 'the copy is inert and hidden from assistive technology');
    assert.equal(await run(`document.querySelector('#c-chip .pg-anatomy .chip').getBoundingClientRect().height`), liveH, 'drawn at the size the Playground draws it');
    // Clicked where a pointer would land, at the mark's centre, so the test also proves nothing covers it; what was hit
    // is said, so a miss names what lay on top rather than waiting for a line that never changes.
    const hitPad = await run(`(() => { const m = [...document.querySelectorAll('#c-chip .pg-anat-marks [data-hit]')].find((x) => /^chip padding/.test(x.dataset.hit)); m.scrollIntoView({ block: 'end' }); const r = m.getBoundingClientRect(); const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); const said = el ? el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\\s+/).join('.') : '') + (el.dataset && el.dataset.hit ? '[' + el.dataset.hit + ']' : '') : 'nothing'; const onIt = !!el && (el === m || m.contains(el)); if (el) el.click(); return (onIt ? 'mark|' : 'other|') + said + '|' + Math.round(r.top) + ',' + Math.round(r.height) + '|' + innerHeight; })()`);
    assert.match(hitPad, /^mark\|/, `the padding mark is what a pointer reaches at its centre (hit: ${hitPad})`);
    // Read once the click has been taken, not on the next line: a slow runner read the line before it, still saying
    // to click a part.
    assert.match(await until(`document.querySelector('#c-chip .pg-pick').textContent`, (v) => /chip padding/.test(v), 'the column after the click'), /chip padding \w+$/, 'what it is, in the column');
    assert.match(await run(`document.querySelector('#c-chip .pg-tokens').textContent`), /--padding-[a-z]+/, 'its value in Tokens, beside');
    assert.match(await run(`document.querySelector('#c-chip .pg-pick').hidden + '|' + document.querySelector('#c-chip .pg-pick').textContent`), /^false\|chipchip padding \w+$/, 'what is picked at the top of the column, in one line, the component\'s name first and a way back to the whole');
    assert.equal(await run(`document.querySelectorAll('#c-chip .pg-anat-marks .is-picked').length`), 1);
    await run(`[...document.querySelectorAll('#c-chip .pg-anat-marks [data-hit]')].find((x) => /^part 1/.test(x.dataset.hit)).dispatchEvent(new MouseEvent('click', { bubbles: true }))`);
    assert.match(await until(`document.querySelector('#c-chip .pg-tokens').textContent`, (v) => /--chip-text/.test(v), 'Tokens after the click on the label'), /color.*--chip-text/, 'the label: its colour, in Tokens');
    assert.equal(await run(`document.querySelector('#c-chip .pg-layer[aria-selected="true"]') !== null`), true, 'Layers follows what is picked');
    // Picked: it stands out, the other boxes faded around it.
    assert.equal(await run(`(() => { const ms = document.querySelector('#c-chip .pg-anat-marks'), other = [...ms.querySelectorAll('[data-hit]')].find((x) => !x.classList.contains('is-picked')); return ms.classList.contains('has-pick') + '|' + getComputedStyle(other).opacity; })()`), 'true|0.3');
    // Nested: the component itself picked, what sits inside it is drawn as parts too, one level down, and a click on
    // one names the path to it.
    await run(`document.querySelector('#c-chip .pg-anat-marks [data-hit^="part 0 "]').dispatchEvent(new MouseEvent('click', { bubbles: true }))`);
    const nested = await run(`[...document.querySelectorAll('#c-chip .pg-anat-marks .is-nested')].map((x) => x.dataset.hit)`);
    assert.ok(nested.length && nested.every((k) => /^part 0 chip > \d+ /.test(k)), 'the parts inside it: ' + nested);
    await run(`document.querySelector('#c-chip .pg-anat-marks .is-nested').dispatchEvent(new MouseEvent('click', { bubbles: true }))`);
    assert.match(await until(`document.querySelector('#c-chip .pg-pick .pg-pick-name') && document.querySelector('#c-chip .pg-pick .pg-pick-name').textContent`, (v) => v && !/padding/.test(v), 'the column after the click inside it'), /\w/, 'what is picked inside it, named in the column');
    // A click on the stage outside the component lets go of what is picked.
    await run(`document.querySelector('#c-chip .pg-anatomy').dispatchEvent(new MouseEvent('click', { bubbles: true }))`);
    assert.equal(await run(`document.querySelectorAll('#c-chip .pg-anat-marks .is-picked').length + '|' + document.querySelector('#c-chip .pg-anat-marks').classList.contains('has-pick')`), '0|false');
    assert.equal(await run(`document.querySelector('#c-chip .pg-pick').hidden`), true, 'nothing picked: the column shows the whole component again');
    // A mode switched while inspecting reaches the drawing: the inspector carries the Playground's modes.
    const tplSrc = templateText();
    assert.match(tplSrc, /SGModes\.controls\(preview, function \(axis\) \{.*? refresh\(\); if \(inspecting\) requestAnimationFrame\(drawAnatomy\); \}/);
    assert.match(tplSrc, /else if \(preview\.hasAttribute\(a\.attr\)\) anatBox\.setAttribute\(a\.attr, preview\.getAttribute\(a\.attr\)\)/);
    // A control changed in the Playground redraws the specs under it.
    const before = await run(`document.querySelector('#c-chip .pg-anatomy .chip').className`);
    await run(`(() => { const s = [...document.querySelectorAll('#c-chip .pg-ctl select')].find((x) => [...x.options].some((o) => o.value === 'M')); s.value = 'M'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
    for (let i = 0; i < 60 && (await run(`document.querySelector('#c-chip .pg-anatomy .chip').className`)) === before; i++) await new Promise((r) => setTimeout(r, 50));
    assert.notEqual(await run(`document.querySelector('#c-chip .pg-anatomy .chip').className`), before, 'the inspector follows the control');
    await run(`(() => { const s = [...document.querySelectorAll('#c-chip .pg-ctl select')].find((x) => [...x.options].some((o) => o.value === 'L')); s.value = 'L'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
    // A text typed in the Playground is in the specs too.
    await run(`(() => { const f = [...document.querySelectorAll('#c-chip .pg-ctl')].find((c) => c.querySelector('.pg-ctl-label').textContent.startsWith('Label')).querySelector('input'); f.value = 'Typed words'; f.dispatchEvent(new Event('input')); })()`);
    for (let i = 0; i < 60 && !/Typed words/.test(await run(`document.querySelector('#c-chip .pg-anatomy').textContent`)); i++) await new Promise((r) => setTimeout(r, 50));
    assert.match(await run(`document.querySelector('#c-chip .pg-anatomy').textContent`), /Typed words/, 'the inspector follows a text typed');
    // A Width chosen while inspecting: the anatomy is drawn at that width, never beside the width's frame.
    await run(`(() => { const h = location.hash.replace(/([?&])width=[^&]*&?/, '$1').replace(/[?&]$/, ''); location.hash = h + (h.includes('?') ? '&' : '?') + 'width=phone'; })()`);
    for (let i = 0; i < 60 && (await run(`(document.querySelector('#c-chip .pg-anat-wrap') || {}).style?.width || ''`)) !== '375px'; i++) await new Promise((r) => setTimeout(r, 50));
    assert.equal(await run(`['.pg-preview', '.pg-frame', '.pg-anatomy'].map((q) => getComputedStyle(document.querySelector('#c-chip ' + q)).display).join() + '|' + document.querySelector('#c-chip .pg-anat-wrap').style.width`), 'none,none,flex|375px');
    // Inspecting at a width: Reset width under the anatomy, its handles on it (Resize and Inspect together).
    assert.equal(await run(`!document.querySelector('#c-chip .pg-wsize').hidden && !document.querySelector('#c-chip .pg-wreset').hidden`), true);
    await run(`(() => { const h = location.hash.replace(/([?&])width=[^&]*&?/, '$1').replace(/[?&]$/, ''); location.hash = h + (h.includes('?') ? '&' : '?') + 'width=fit'; })()`);
    // Zoom while inspecting: the anatomy and its marks drawn larger, over the stage's own ground (no colour of its own).
    await run(`document.querySelector('#c-chip .pg-zoom [data-zoom="1"]').click()`);
    for (let i = 0; i < 60 && !/1\.5/.test(await run(`(document.querySelector('#c-chip .pg-anat-wrap') || {}).style?.transform || ''`)); i++) await new Promise((r) => setTimeout(r, 50));
    assert.equal(await run(`document.querySelector('#c-chip .pg-zoom-level').textContent + '|' + document.querySelector('#c-chip .pg-anat-wrap').style.transform + '|' + getComputedStyle(document.querySelector('#c-chip .pg-anatomy')).backgroundColor + '|' + document.querySelector('#c-chip .pg-zoom [data-zoom="1"]').title`), '150|scale(1.5)|rgba(0, 0, 0, 0)|Zoom in (150%)', 'two square buttons, the level in the tip (the owner\'s, 8 December 2026)');
    // Done inspecting: the live component back in its place.
    await run(`[...document.querySelectorAll('#c-chip .pg-stage-tools button')].find((b) => /nspect/.test(b.textContent)).click()`);
    assert.equal(await run(`document.querySelector('#c-chip .pg-preview').hidden + '|' + document.querySelector('#c-chip .pg-anatomy').hidden + '|' + [...document.querySelectorAll('#c-chip .pg-stage-tools button')].find((b) => /nspect/.test(b.textContent)).textContent`), 'false|true|Inspect');
    assert.equal(await run(`getComputedStyle(document.querySelector('#c-chip .pg-anatomy')).display + '|' + document.querySelector('#c-chip .pg-anatomy').childElementCount`), 'none|0', 'nothing of the anatomy left beside the Playground');
    assert.equal(await run(`document.querySelector('#c-chip .pg-zoom-level').textContent + '|' + document.querySelector('#c-chip .pg-zoom').hidden + '|' + getComputedStyle(document.querySelector('#c-chip .pg-preview > *')).scale + '|' + getComputedStyle(document.querySelector('#c-chip .pg-preview > *')).zoom`), '150|false|1.5|1', 'Done inspecting: the zoom kept, and on the live component, drawn larger by a scale, never laid out again (the owner\'s, 8 December 2026)');
    // Ctrl or Cmd with 0 on the stage: back to 100%, the smallest, its − then off (the owner's, 8 December 2026).
    await run(`(() => { const b = document.querySelector('#c-chip .pg-zoom [data-zoom="1"]'); b.focus(); b.dispatchEvent(new KeyboardEvent('keydown', { key: '0', ctrlKey: true, bubbles: true, cancelable: true })); })()`);
    assert.equal(await run(`document.querySelector('#c-chip .pg-zoom-level').textContent + '|' + document.querySelector('#c-chip .pg-zoom [data-zoom="-1"]').disabled + '|' + document.querySelector('#c-chip .pg-preview').classList.contains('pg-preview--zoomed')`), '100|true|false');
    // A pinch (Ctrl or Cmd with the wheel) zooms at the pointer: the point of the component under it stays under it, even
    // while the component is still smaller than the stage (the owner's, 8 December 2026). Under it to the pixel: the stage
    // can only scroll to a whole device pixel, and the page under it can stand at a fraction of one (on a loaded laptop
    // it did, every full run, 13 December 2026: 0.87 px off on a chip 58 px tall, which a share of its height, 0.58 px,
    // called wrong). One pixel is what the page promises, so one pixel is what is held.
    await run(`(() => { const pv = document.querySelector('#c-chip .pg-preview'), k = pv.firstElementChild.getBoundingClientRect(); window.__pinch = { x: k.left + k.width * 0.8, y: k.top + k.height * 0.7 }; pv.dispatchEvent(new WheelEvent('wheel', { deltaY: -60, ctrlKey: true, clientX: window.__pinch.x, clientY: window.__pinch.y, bubbles: true, cancelable: true })); })()`);
    for (let i = 0; i < 40 && (await run(`document.querySelector('#c-chip .pg-zoom-level').textContent`)) === '100'; i++) await new Promise((r) => setTimeout(r, 50));
    // To the pixel: the stage scrolls by whole pixels, so a stage that starts between two pixels keeps the point up to
    // one pixel off, and a share of the component's size (1% of a 58px chip is 0.6px) asked more than a scroll can give.
    // Read once the zoom has settled, never at the first frame its level changed: the component is placed under the
    // pointer a frame or two after the level is written, and a busy machine read it in between (1 run in 5 on main).
    assert.equal(await until(`(() => { const k = document.querySelector('#c-chip .pg-preview').firstElementChild.getBoundingClientRect(), p = window.__pinch; return [Math.abs(k.left + k.width * 0.8 - p.x) <= 1, Math.abs(k.top + k.height * 0.7 - p.y) <= 1, +document.querySelector('#c-chip .pg-zoom-level').textContent > 150].join('|'); })()`, (v) => v === 'true|true|true', 'the pinch zoom'), 'true|true|true', 'the point under the pointer kept to the pixel, the zoom past 150%');
    // Zoomed, the stage keeps its column's width (the zoom buttons never under the column beside) and the component its own size.
    assert.equal(await run(`(() => { document.querySelector('#c-chip .pg-zoom').scrollIntoView({ block: 'center' }); const col = document.querySelector('#c-chip .pg-preview-col'), pv = document.querySelector('#c-chip .pg-preview'), k = pv.firstElementChild; return [Math.abs(pv.getBoundingClientRect().width - col.clientWidth) < 2, [...document.querySelectorAll('#c-chip .pg-zoom button')].every((b) => { const r = b.getBoundingClientRect(); return b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); })].join('|'); })()`), 'true|true');
    // Picking a part in Inspect, zoomed, never moves the component: its copy is drawn again where it was (the owner's, 8 December 2026).
    const inspectBtn = `[...document.querySelectorAll('#c-chip .pg-stage-tools button')].find((b) => /nspect/.test(b.title))`;
    await run(`${inspectBtn}.click()`);
    for (let i = 0; i < 40 && !(await run(`!!document.querySelector('#c-chip .pg-anatomy .pg-anat-marks [data-hit]')`)); i++) await new Promise((r) => setTimeout(r, 50));
    assert.equal(await run(`(() => { const ab = document.querySelector('#c-chip .pg-anatomy'); ab.scrollLeft = 40; ab.scrollTop = 30; const before = ab.scrollLeft + ',' + ab.scrollTop; [...ab.querySelectorAll('.pg-anat-marks [data-hit]')].pop().dispatchEvent(new MouseEvent('click', { bubbles: true })); return before === ab.scrollLeft + ',' + ab.scrollTop && before !== '0,0'; })()`), true, 'the scroll kept as a part is picked');
    await run(`${inspectBtn}.click()`);
    await run(`(() => { const b = document.querySelector('#c-chip .pg-zoom [data-zoom="1"]'); b.focus(); b.dispatchEvent(new KeyboardEvent('keydown', { key: '0', ctrlKey: true, bubbles: true, cancelable: true })); })()`);
    await run(areaGo('#c-chip', 'docs'));
    assert.equal(await run(`!!document.querySelector('#c-chip [data-area="docs"] .pg-anatomy')`), false, 'Documentation draws nothing of its own');
    // Do and Don't from the references, each with its caption, the do first: in its row's panel (the table is its task,
    // kind, status and when it was checked).
    // The Documentation page's own row for it, its panel the page's.
    await run(`document.querySelector('#c-chip .pg-knowledge tbody tr[data-il-row]').cells[0].click()`);
    await until(`!!document.querySelector('#cc-il-panel .pg-examples .pg-example')`, (v) => v === true);
    assert.equal(await run(`[...document.querySelectorAll('#cc-il-panel .pg-examples .pg-example')].map((e) => e.querySelector('.pg-ctl-label').textContent + ':' + e.querySelector('.pg-example-caption').textContent).join('|')`), "Do:One filter per chip|Don't:A sentence in a chip");
    const docPanel = await run(`document.querySelector('#cc-il-panel .cc-row-detail').textContent`);
    await run(SHUT('cc-il-panel'));
    // Its Documentation first, in the table every task shares (as Parity and Accessibility are), then each section of
    // rows in the Playground's tables, its title the head (Details).
    assert.equal(await run(`document.querySelector('#c-chip [data-area="docs"] .pg-footer > .pg-doc').matches('.pg-knowledge') && !!document.querySelector('#c-chip [data-area="docs"] .pg-knowledge table.cc-il')`), true);
    assert.match(await run(`[...document.querySelectorAll('#c-chip .pg-doc-card > .pg-inspect-head > h3')].map((h) => h.textContent).join()`), /^Details/);
    assert.equal(await run(`!!document.querySelector('#c-chip [data-area="play"] .pg-anatomy-doc')`), false, 'no Anatomy card under the Playground');
    // Its header: only its version and when it last changed (with the time), its links at the top right, no issue link.
    assert.doesNotMatch(await run(`(document.querySelector('#c-chip .pg-facts') || {}).textContent || ''`), /Figma|Accessibility|Used in/);
    assert.doesNotMatch(await run(`document.querySelector('#c-chip .pg-header').textContent`), /Report an issue/);
    // Its card on the Components page (a page of Foundations since 9 December 2026): the name only, no line on Figma or accessibility.
    assert.equal(await run(`document.querySelector('#components .cc-card[href="#c-chip"] > .cc-cgrid-name').textContent.trim() + '|' + document.querySelector('#components .cc-card[href="#c-chip"]').querySelectorAll(':scope > :not(.cc-card-cell)').length`), 'chip|2', 'its picture and its name (the cells only the list table shows apart)');
    // The name stays beside the areas; each of Parity, Accessibility and Documentation carries its Status row's dot, its
    // word said to a screen reader (componentStates), and the page no line about it
    // (the one line that opens an area is how far a change to it reaches).
    assert.match(await run(`document.querySelector('#c-chip .pg-head > h2').textContent + '|' + ${areaSays('#c-chip', 'parity')} + '|' + ${areaSays('#c-chip', 'a11y')} + '|' + !!document.querySelector('#c-chip [data-area-go]:not(.cc-comp-reach > *)')`), /^chip\|Parity, (Match|Partial|Differs)\|Accessibility, (Untested|Met|Issues|Review)\|false$/, 'its tabs say their Status state');
    // Parity's table head stays in view under the areas as its rows scroll by.
    assert.equal(await run(`getComputedStyle(document.querySelector('#c-chip .pg-par-table th')).position`), 'sticky');
    // On a phone the areas scroll sideways in one row, never wrap; the one chosen scrolls into view.
    await atWidth(375);
    // On a phone the overview keeps two cards side by side, each shorter than on a wide screen.
    // (The overview is out of sight here, so its columns read as declared, repeat(2, …), rather than as two widths.)
    assert.match(await run(`(() => { const g = document.querySelector('#index .cc-card-grid'); const t = g.querySelector('.cc-thumb'); return getComputedStyle(g).gridTemplateColumns + '|' + getComputedStyle(t).height; })()`), /^(repeat\(2, [^|]+|\d+(\.\d+)?px \d+(\.\d+)?px)\|104px$/);
    assert.equal(await run(`(() => { const s = document.querySelector('#c-chip .pg-areas-scroll'), items = [...s.querySelectorAll('[data-v]')]; return s.scrollWidth > s.clientWidth && new Set(items.map((b) => Math.round(b.getBoundingClientRect().top))).size === 1 && document.documentElement.scrollWidth <= innerWidth; })()`), true, 'one row that scrolls, the page itself no wider than the screen');
    await run(areaGo('#c-chip', 'play'));
    assert.ok(await run(`(() => { const k = document.querySelector('#c-chip .pg-preview').firstElementChild.getBoundingClientRect(), t = document.querySelector('#c-chip .pg-stage-bar--tools').getBoundingClientRect(); return t.right <= k.left + 1 || t.bottom <= k.top + 1; })()`), 'the tools down the stage\'s side, never over the component');
    await run(areaGo('#c-chip', 'log'));
    await new Promise((r) => setTimeout(r, 800));   // the strip glides the chosen tab to its middle
    assert.equal(await run(`(() => { const s = document.querySelector('#c-chip .pg-areas-scroll'), b = [...s.querySelectorAll('[data-v]')].find((t) => t.dataset.v === 'log' || (t.dataset.list || '').includes('"log"')).getBoundingClientRect(), r = s.getBoundingClientRect(); return s.scrollLeft > 0 && b.right <= r.right + 1; })()`), true, 'History scrolled into view');
    // On a phone a table of several columns keeps its most important ones and drops the rest (35-every-table-sorts.js):
    // its head row kept, its rows still rows, nothing wider than its card, every value carrying its column's name for
    // the side panel its row opens, where every column is (the owner's, 29 November 2026).
    for (const area of ['parity', 'a11y']) {
      await run(areaGo('#c-chip', area));
      // Waited for, not slept on. The clause that fails is not knowable in advance - the fitting sets a class, the
      // rows take their widths and the card its box, and a read between any two of those is a read of a half-laid-out
      // table. So the whole of what is asked below is the thing waited for, and a layout that never arrives fails
      // with what it last said rather than with false !== true.
      const fitted = `(() => { const t = document.querySelector('#c-chip [data-area="${area}"] .pg-par-table'), rows = [...t.querySelectorAll('tbody tr')].filter((r) => r.cells.length > 1), card = t.closest('.pg-par-card').getBoundingClientRect();
        return t.classList.contains('cc-fit') && getComputedStyle(t.querySelector('thead')).position !== 'absolute' && rows.length > 0 && rows.every((r) => getComputedStyle(r).display === 'table-row' && [...r.cells].every((td) => td.classList.contains('cc-col-off') || td.getBoundingClientRect().right <= card.right + 1) && [...r.cells].filter((td) => td.textContent.trim() && !td.classList.contains('cc-row-go')).every((td) => td.getAttribute('data-label') || td.classList.contains('cc-fit-title'))) && t.getBoundingClientRect().width <= card.width + 1; })()`;
      await until(fitted, (v) => v === true, `${area}'s table fitted to the phone`);
      assert.equal(await run(fitted), true, `${area} keeps its important columns on a phone, within its card`);
    }
    await run(areaGo('#c-chip', 'docs'));
    await atWidth(1200);
    // Its Documentation is the table every task shares: each kind with what is written, what to do and its status, every
    // kind here, written or not, what is to write first; the Status page lists the same rows, only those not written yet.
    // Where it is used is its own area, never a kind of documentation.
    assert.equal(await run(`[...document.querySelectorAll('#c-chip .pg-knowledge thead th')].map((d) => d.textContent).join('|')`), await run(`[...document.querySelectorAll('#documentation table.cc-il thead th')].map((d) => d.textContent).join('|')`), 'the Documentation page\'s own columns, and the arrow that opens the row');
    // A link in a table to another page of the guide is a link pill, its words then its arrow (a template rule); one out of
    // the guide stays an underlined link.
    assert.equal(await run(`[...document.querySelectorAll('.cc-section:not([hidden]) table a[href^="#"]')].filter((a) => !a.closest('thead, .cc-tip, .pg-preview, .pg-frame, .pg-variants, .pg-anat-wrap, .cc-showroom, .cc-thumb') && !(a.classList.contains('cc-btn--s') && a.querySelector('svg'))).length`), 0, 'every link in a table is a link pill');
    // And everywhere else on the page too (the owner's, 15 December 2026): a link to a component, a token or a page of
    // the guide is a link pill in a panel, a card's words or a line of text; only the page's own way around is not.
    assert.equal(await run(`[...document.querySelectorAll('.cc-section:not([hidden]) a[href^="#"], .cc-section:not([hidden]) button.cc-token-link')].filter((a) => !a.closest('thead, .cc-tip, .pg-preview, .pg-frame, .pg-frame-stage, .pg-variants, .pg-offstage, .pg-anat-wrap, .cc-showroom, .cc-thumb, nav, .cc-nav, [role="tab"], [role="tablist"], .cc-crumb-link, .cc-cgrid-item, .cc-skip, h1, h2, h3, pre, .cc-card') && !a.classList.contains('cc-card') && !(a.classList.contains('cc-btn--s') && a.querySelector('svg'))).length`), 0, 'every link to a page of the guide is a link pill, wherever it stands');
    // What it is, when to use it, Do and don't, its role, an example and its stage (a task when the team has set none):
    // what is still to write, and how, in the row's panel.
    // Each asked as a question for who decides, with why: how to write it goes to the agent with the answer.
    assert.match(docPanel, /What to do[\s\S]*Mark this component as \w+\?/);
    assert.match(docPanel, /Say when to use it\?An agent picks it for the wrong job\./);
    assert.match(await run(areaSays('#c-chip', 'docs')), /^Documentation, (Review|Missing)$/, 'its tab says its Status state, as Parity and Accessibility do');
    assert.doesNotMatch(await run(`document.querySelector('#c-chip .pg-knowledge').textContent`), /Not written yet|In Figma/, 'what is written and what to do: in the panel only');
    // The menu: three lines named Menu, first in the page's top bar on a smaller screen, and a worded Close menu; on a
    // wide screen it is always there, with nothing to hide it.
    assert.equal(await run(`document.getElementById('cc-menu').getAttribute('aria-label') + '|' + !!document.querySelector('#cc-controlbar > #cc-menu svg') + '|' + document.getElementById('cc-nav-close').getAttribute('aria-label')`), 'Show the menu|true|Close menu');
    await atWidth(1200);
    assert.equal(await run(`!document.getElementById('cc-hide-nav') && getComputedStyle(document.getElementById('cc-sidebar')).display !== 'none' && getComputedStyle(document.getElementById('cc-topbar')).display === 'none'`), true);
    // The overview holds the cards, never notes on what is left off, usage counts, statuses or a To do button.
    assert.doesNotMatch(await run(`document.getElementById('index').textContent`), /Left off this page|Usage written|Status: |Open the To do list/);
    // Disabled set: the native control is disabled too, so Tab passes it by.
    await run(`location.hash = '#c-button?Disabled=true'`); await new Promise((r) => setTimeout(r, 400));
    assert.equal(await run(`document.querySelector('#c-button .pg-preview button').disabled`), true);
    await run(`location.hash = '#c-button?Disabled=false'`); await new Promise((r) => setTimeout(r, 400));
    // Its page says it is retired, what replaces it, and how much still moves.
    assert.match(await run(`document.querySelector('#c-button .pg-header').textContent`), /Use chip instead\. Still used in 3 places \(This system 3\), each on the Status page\./);
    assert.doesNotMatch(await run(`document.querySelector('#c-button .pg-header').textContent`), /Deprecated/, 'no stage in its header: its migration says it');
    assert.equal(await run(`document.querySelector('#c-button .pg-preview button').disabled`), false);
    // How a product brings it in: the import line, copied by the system's button.
    assert.equal(await run(`document.querySelector('#c-chip .pg-import code').textContent`), "import { Chip } from '@/components/Chip';");
    // Status: one table of the components: found in Figma and in the code, then a column for each area (Parity,
    // Accessibility, Documentation) with a dot and its state, and when it was last checked. A row opens a panel under it
    // with what is left, each area linking to that component's area; chips above it; what belongs to no one component under it.
    await run(`location.hash = '#status'`); await shownIs('status');
    await until(`(document.querySelector('#status .cc-matrix') || {}).textContent || ''`, (v) => v.length > 0);
    assert.equal(await run(`[...document.querySelectorAll('#status .cc-matrix thead th')].map((th) => th.textContent).join('|')`), 'Component|Figma|Code|Parity|Accessibility|Documentation|Last checked|Open');
    assert.equal(await run(`document.querySelectorAll('#status .cc-matrix tbody tr.cc-mx-row[data-name="chip"], #status .cc-matrix tbody tr.cc-mx-row[data-name="button"]').length`), 2, 'one row a component');
    assert.equal(await run(`!!document.querySelector('#status .cc-todo-filter, #status .cc-todo-kind')`), false, 'no tabs of kinds');
    // A row's arrow opens the component's own page in a panel over the table (?embed); a cell's arrow opens it on that
    // area, filtered; the X closes it.
    const panel = await run(`(() => { document.querySelector('#status tr.cc-mx-row[data-name="chip"] td.cc-mx-open-cell [data-open]').click(); const p = document.getElementById('cc-comp-panel'); return [!p.hidden, p.querySelector('.cc-comp-panel-box').getAttribute('aria-label'), p.querySelector('iframe').getAttribute('data-at'), location.hash]; })()`);
    assert.match(panel[3], /[?&]open=c-chip(&|$)/, 'the address says which component is open');
    assert.deepEqual(panel.slice(0, 2), [true, 'chip']);
    assert.match(panel[2], /[?&]embed#c-chip$/, 'the component\'s own page, alone');
    await run(`document.querySelector('#cc-comp-panel [data-panel-close]').click()`);
    assert.equal(await until(`document.getElementById('cc-comp-panel').classList.contains('is-parked')`, (v) => v === true), true, 'the X closes it, once it has slid out (its page kept, out of sight, for the next one)');
    const cellGo = await run(`(() => { const b = document.querySelector('#status .cc-mx-go--cell'); if (!b) return null; b.click(); const src = document.querySelector('#cc-comp-panel iframe').getAttribute('data-at'); document.querySelector('#cc-comp-panel [data-panel-close]').click(); return src; })()`);
    if (cellGo) assert.match(cellGo, /[?&]embed#c-[^/]+\/(parity|accessibility|documentation)\?st=(todo|check)$/, 'a cell opens its area, filtered');
    // Only the pill opens its area: the rest of its cell is the row's, and opens the component's own page.
    const cellRest = await run(`(() => { const b = document.querySelector('#status .cc-mx-go--cell'); if (!b) return null; const td = b.closest('td'); td.dispatchEvent(new MouseEvent('click', { bubbles: true })); const src = document.querySelector('#cc-comp-panel iframe').getAttribute('data-at'); document.querySelector('#cc-comp-panel [data-panel-close]').click(); return [src, getComputedStyle(td).cursor === 'pointer' && !td.closest('.is-link'), getComputedStyle(b).cursor]; })()`);
    if (cellRest) { assert.match(cellRest[0], /[?&]embed#c-[^/?]+$/, 'the cell around the pill opens the component, as its row does'); assert.deepEqual(cellRest.slice(1), [false, 'pointer'], 'the pointer is the pill\'s'); }
    assert.equal(await run(`!!document.querySelector('#status .cc-mx-side, #status .cc-mx-split')`), false, 'no side panel');
    assert.equal(await run(`[...document.querySelectorAll('#status tr.cc-mx-row')].every((tr) => ['stFigma', 'stCode', 'stPar', 'stAcc', 'stDoc'].every((k) => tr.dataset[k]))`), true, 'every row carries each column\'s state, for the filters to count');
    assert.match(await run(`[...document.querySelectorAll('#status .cc-matrix td .pg-par-status')].map((e) => e.textContent).join('|')`), /^Found\|Built\|(Match|Partial|Differs|N\/A)\|/);
    // The filters: one chip a column, named only until a state is chosen (no number on it: nothing looks applied); its
    // list has All and the column's states with their counts; no Clear filters while nothing is chosen.
    assert.match(await run(`[...document.querySelectorAll('#status .cc-chip--menu')].map((b) => b.innerText.replace(/\\s+/g, ' ').trim()).join('|')`), /^(Figma|Code|Parity|Accessibility|Documentation) All(\|(Figma|Code|Parity|Accessibility|Documentation) All)*$/, 'each says All until a state is chosen');
    assert.equal(await run(`document.querySelector('#status [data-mx-clear-all]').hidden`), true);
    // The worst first, by everything left; a column head sorts by its area (an arrow on it) and the address says so.
    assert.equal(await run(`document.querySelector('#status .cc-matrix th[data-sort="Parity"]').getAttribute('aria-sort')`), 'descending', 'sorted by Parity at first, its arrow showing');
    const order = await run(`[...document.querySelectorAll('#status .cc-matrix tbody tr.cc-mx-row')].map((tr) => [+tr.cells[3].dataset.fix, +tr.cells[3].dataset.dec])`);
    assert.ok(order[0][0] > order[1][0] || (order[0][0] === order[1][0] && order[0][1] >= order[1][1]), 'the worst first');
    await run(`document.querySelector('#status .cc-matrix th[data-sort="Documentation"] button').click()`);
    assert.equal(await run(`location.hash`), '#status/documentation');
    assert.equal(await run(`document.querySelector('#status .cc-matrix th[data-sort="Documentation"]').getAttribute('aria-sort')`), 'descending');
    assert.equal(await until(`getComputedStyle(document.querySelector('#status .cc-matrix th[data-sort="Documentation"] .cc-mx-tri')).opacity`, (v) => v === '1'), '1', 'the sorted column shows its arrow');
    // Every column sorts, and a second click turns it the other way.
    assert.equal(await run(`[...document.querySelectorAll('#status .cc-matrix th:not(.cc-mx-open-cell)')].every((th) => th.dataset.sort)`), true);
    await run(`document.querySelector('#status .cc-matrix th[data-sort="Component"] button').click()`);
    assert.equal(await run(`document.querySelector('#status .cc-matrix th[data-sort="Component"]').getAttribute('aria-sort')`), 'ascending');
    const names = await run(`[...document.querySelectorAll('#status tr.cc-mx-row')].map((tr) => tr.dataset.name)`);
    assert.deepEqual(names, [...names].sort((a, b) => a.toLowerCase() < b.toLowerCase() ? -1 : 1), 'A to Z');
    await run(`document.querySelector('#status .cc-matrix th[data-sort="Component"] button').click()`);
    assert.equal(await run(`document.querySelector('#status .cc-matrix th[data-sort="Component"]').getAttribute('aria-sort')`), 'descending');
    await run(`document.querySelector('#status .cc-matrix th[data-sort="Documentation"] button').click()`);
    // A column's chip shows only the rows in that state, and sorts the table by that column.
    // A group with several states is one chip that opens them as a list; one state is a plain chip.
    const docChip = await run(`(() => { const m = document.querySelector('#status .cc-chip--menu[data-mxg="doc"]'); if (!m) return null; m.click(); const b = [...document.querySelectorAll('#status .cc-dd-option[data-mx^="doc:"]')].find((o) => o.dataset.mx !== 'doc:' && !o.hidden); if (!b) return null; b.click(); return b.dataset.mx.slice(4); })()`);
    if (docChip) {
      assert.equal(await run(`[...document.querySelectorAll('#status .cc-matrix tbody tr.cc-mx-row')].filter((tr) => !tr.hidden).every((tr) => tr.cells[5].textContent.trim() === ${JSON.stringify('X')}.replace('X', '${docChip}'))`), true);
      assert.equal(await run(`document.querySelector('#status .cc-matrix th[data-sort="Documentation"]').getAttribute('aria-sort')`), 'descending');
    }
    assert.equal(await run(`document.querySelector('#status [data-mx-clear-all]').hidden`), !docChip, 'Clear filters once one is chosen');
    if (docChip) await run(`document.querySelector('#status [data-mx-clear-all]').click()`);
    // What belongs to no one component is not drawn on Status (the owner's, 14 December 2026), but for the tokens' own
    // faults, in a section named for them (the owner's, 28 December 2026).
    assert.equal(await run(`[...document.querySelectorAll('#status .cc-mx-sys-head')].every((h) => h.textContent === 'Tokens')`), true, 'only Tokens under the components\' table');
    assert.equal(await run(`document.querySelector('nav a[href="#status"]').textContent.trim()`), 'Status', 'no number in the menu: the page counts');
    // Every table's head stays in view as its rows scroll by: the card's head under what sticks at the top of the page,
    // the table's own head row under the card's head (or under the page's bars, for a card with no head of its own).
    // A card with no head of its own shown (the Tokens table, the owner's, 1 December 2026) has its table's head stick
    // right under the bars instead.
    const headsStick = async (sel) => {
      const pick = `[...document.querySelectorAll('${sel} .pg-par-card, ${sel} .pg-inspect')].filter((c) => c.getClientRects().length && c.querySelector('table')).sort((a, b) => b.offsetHeight - a.offsetHeight)[0]`;
      // The card's top just past the bars' bottom once they stick, so its head has the rest of the card to stick in,
      // however short the card is: the bars' bottom read where they stand, the page moved by the difference until it settles.
      const bars = `[...document.querySelectorAll('${sel} .pg-areas, ${sel} > h2, ${sel} .cc-size-switch, ${sel} .cc-todo-head, ${sel} .pg-par-sum')].filter((e) => e.getClientRects().length && getComputedStyle(e).position === 'sticky')`;
      await run(`(() => { document.body.style.paddingBottom = '3000px'; const card = ${pick}; window.scrollTo({ top: scrollY + card.getBoundingClientRect().top - 200, behavior: 'instant' }); })()`);
      for (let k = 0; k < 4; k++) {
        await new Promise((r) => setTimeout(r, 400));
        await run(`(() => { const card = ${pick}; const low = Math.max(0, ...${bars}.map((e) => e.getBoundingClientRect().bottom)); window.scrollBy({ top: card.getBoundingClientRect().top - low + 10, behavior: 'instant' }); })()`);
      }
      await new Promise((r) => setTimeout(r, 400));
      const at = await run(`(() => { const card = ${pick}; const bars = [...document.querySelectorAll('${sel} .pg-areas, ${sel} > h2, ${sel} .cc-size-switch, ${sel} .cc-todo-head, ${sel} .pg-par-sum')].filter((e) => e.getClientRects().length && getComputedStyle(e).position === 'sticky'); const low = Math.max(0, ...bars.map((e) => e.getBoundingClientRect().bottom)); const own = [card.querySelector(':scope > .pg-inspect-head')].filter((h) => h && h.getClientRects().length)[0], head = own ? own.getBoundingClientRect() : { top: low, bottom: low }, th = card.querySelector('thead th'); const probe = document.createElement('div'); probe.style.height = 'var(--cc-stick-gap)'; card.appendChild(probe); const gap = probe.getBoundingClientRect().height; probe.remove(); const r = { card: card.getBoundingClientRect().top < low, head: own ? Math.round(head.top - low - gap) : 0, th: th ? Math.round(th.getBoundingClientRect().top - (own ? head.bottom : low + gap)) : 0 }; document.body.style.paddingBottom = ''; window.scrollTo(0, 0); return r; })()`);
      // (every stuck head keeps the page's stick gap under what sticks above it, painted with the page; and each stuck
      // bar tucks one pixel under the one above it, so nothing scrolling shows between them, whatever the rounding)
      assert.equal(at.card, true, `${sel}: the card scrolled past the top`);
      assert.ok(at.head === 0 || at.head === -1, `${sel}: its head right under the page's bars, at most a pixel under their edge (${at.head})`);
      assert.equal(at.th, -1, `${sel}: the table's head tucked a pixel under the card's head`);
      // Its line is the head's last pixel: no border under it, not even a transparent one, for the rows to show through.
      assert.equal(await run(`(() => { const th = (${pick}).querySelector('thead th, tr > th'); return getComputedStyle(th).borderBottomWidth + '|' + /inset/.test(getComputedStyle(th).boxShadow); })()`), '0px|true', `${sel}: the head's line drawn inside it, with no border under it`);
    };
    await run(`location.hash = '#tokens'`); await shownIs('tokens'); await headsStick('#tokens');
    // Over tables the lowest stuck bar paints the page's gap under its line (where a table's head will stick); a page
    // with no table (Identity) never has its content cut short under the line.
    // (read from the template: the lowest stuck bar is marked on a scroll frame, which a headless page times freely)
    const ccTpl = templateText();
    assert.match(ccTpl, /if \(page && page\.querySelector\('\.pg-inspect-head, \.pg-par-table, table > thead'\)\) edge\.classList\.add\('cc-sticky-band'\)/, 'over any table with a head row, the gap under the line: no row shows between the bar and the head');
    // It stops a line short of the gap: a table's head sticks a pixel under the bars' bottom plus the gap (at.th, -1,
    // above), so its top line is two under; a band a line longer is drawn over that line (the bar is above the table).
    assert.match(ccTpl, /\.cc-sticky-edge\.cc-sticky-band \{ box-shadow: 0 calc\(var\(--cc-stick-gap\) - 2 \* var\(--cc-line-width, 1px\)\) 0 0 var\(--cc-bg\); \}/, 'the band ends where a stuck head\'s top line begins');
    await run(`location.hash = '#brand-kit'`); await shownIs('identity');
    await run(`window.scrollTo({ top: 1200, behavior: 'instant' })`); await new Promise((r) => setTimeout(r, 400));
    assert.equal(await run(`(() => { const e = document.querySelector('.cc-sticky-edge'); return !e || !e.classList.contains('cc-sticky-band'); })()`), true, 'no gap cut under the line on a page with no table');
    await run(`location.hash = '#c-chip/documentation'`); await shownIs('c-chip'); await headsStick('#c-chip');
    // The button as the system's script leaves it, a moment after it is drawn, and its focus ring drawn on ::after.
    await run(`location.hash = '#c-button/accessibility'`); await shownIs('c-button');
    await until(ROWS_HAVE('#c-button .pg-a11y-rows', '/Tab reaches/'), (v) => v === true, 'the button\'s keyboard row');
    const btn = await run(ROWS_FULL_OF('#c-button .pg-a11y-rows', '/2\\.1\\.1|2\\.4\\.7|Tab reaches|focus/i'));
    assert.match(btn, /Tab reaches it once: "Save now"/, 'measured once the system\'s script has named it');
    assert.doesNotMatch(btn, /shows no change when it takes the focus/, 'a ring drawn on ::after is a focus that shows');
    // Tried again while a person is in the page's search field: the check waits for them, then tries every variant (one
    // left untried while it waited once never showed its keyboard row).
    await run(`(() => { window.__tried = false; document.dispatchEvent(new KeyboardEvent('keydown', { key: '/', bubbles: true, cancelable: true })); document.getElementById('c-button')._a11yRun(() => { window.__tried = true; }); })()`);
    await new Promise((r) => setTimeout(r, 1500));
    assert.deepEqual(await run(`[window.__tried, document.activeElement === document.querySelector('#cc-search input')]`), [false, true], 'nothing is tried while they are there');
    await run(`document.querySelector('.cc-finder-x').click()`);
    await until(`window.__tried`, (v) => v === true, 'the check once they leave');
    assert.match(await run(ROWS_FULL_OF('#c-button .pg-a11y-rows', '/2\\.1\\.1|Tab reaches/')), /Tab reaches it once: "Save now"/, 'and every variant is tried');
    // A Figma note no check reads is a row of its own on the chip's Accessibility area, with what to do about it.
    await run(`location.hash = '#c-chip/accessibility'`); await shownIs('c-chip');
    await until(ROWS_HAVE('#c-chip .pg-a11y-rows', '/Screen readers/'), (v) => v === true, 'the chip\'s Figma note row');
    assert.match(await run(ROWS_FULL_OF('#c-chip .pg-a11y-rows', '/Screen readers/')), /What to do.*Write it on a layer as one of Role: button.*What the Figma notes say.*Screen readers announce the hint after the label/s, 'what to do first, then what Figma says');
    // A check a person made by hand is Done, by whom and when, while chip is as it was; one made before chip changed is
    // to check again, saying who checked it; one nobody checked says how to mark it.
    const rowOf = (sc) => run(`(() => { const tr = [...document.querySelectorAll('#c-chip .pg-a11y-rows tr')].find((r) => r.textContent.includes('${sc} ')); return tr ? tr.dataset.status + '|' + ${ROW_FULL('tr')} : ''; })()`);
    // Done on a person's word, and said to be theirs: who, when, that they did not say what they checked with, and
    // that the engine measured none of it.
    // The row is opened once: each opening writes its panel into the address, and a second one left the page
    // somewhere the address checks further down did not expect.
    const said = await rowOf('1.3.3');
    assert.match(said, /^done\|.*Said by QA on \d{1,2} [A-Z][a-z]{2}( \d{4})?, and they did not say what they checked with: their word, not a measurement the engine made\. No instruction relies only on shape/s);
    assert.match(said, /A person's word \(QA, \d{1,2} [A-Z][a-z]{2}( \d{4})?\)/, 'read from their word, where every other row names its measurement');
    assert.match(await rowOf('3.3.7'), /^check\|(?=.*Once someone has checked it, record it as checked and this row reads Done\..*Said by QA on 1 Sep( 2026)?, and they did not say what they checked with, before chip changed - and their word, not a measurement\.)/s, 'what to do first, then its status');
    assert.match(await rowOf('1.4.5'), /^check\|.*Once someone has checked it, record it as checked and this row reads Done\./s);
    // A system with no intent layer has a Documentation page too: one row a component, from Figma and the code, the File
    // column left out, a note no agent reads flagged Remove; an old link to Coverage, For agents or the Intent layer opens it.
    assert.equal(await run(`!!document.getElementById('documentation') && !!document.querySelector('nav a[href="#documentation"]') && !document.getElementById('for-agents')`), true);
    assert.equal(await run(`[...document.querySelectorAll('#documentation thead th')].some((t) => t.textContent.trim() === 'File')`), false, 'no File column without an intent layer');
    assert.ok(await run(`document.querySelectorAll('#documentation tbody tr').length`) > 1, 'one row a component');
    assert.equal(await run(`document.querySelectorAll('#documentation [data-il-export], #documentation .pg-head-links button').length`), 0, 'no downloads on the Documentation page');
    // Its sources at its top right, as the overview has them: the Figma file, then the code (and the intent layer, when it has one).
    const heads = (sel) => run(`[...document.querySelectorAll('${sel} .pg-head-links a')].map((a) => a.textContent.trim()).filter((t) => t === 'Figma' || t === 'Code').join()`);
    const own = await heads('#cc-hero-title');
    assert.ok(own, 'the fixture links its Figma file or its code');
    // A page's own links to the team's files sit in its Info, under Your sources, not on its title line (the owner's,
    // 1 December 2026: 38-about-a-page.js moves them there).
    await run(`location.hash = '#documentation'`); await shownIs('documentation');
    assert.equal(await heads('#documentation > h2'), '', 'its title line keeps no outside links');
    await run(`document.querySelector('#documentation .cc-about-btn').click()`);
    const SOURCES = `(() => { const p = document.querySelector('.cc-about-dock.is-open, #cc-about-panel:not([hidden])'); const part = p && [...p.querySelectorAll('.cc-about-part')].find((x) => /^Your sources$/.test((x.querySelector('.cc-about-label') || {}).textContent || '')); return part ? [...part.querySelectorAll('a')].map((a) => a.textContent.trim()).filter((t) => t === 'Figma' || t === 'Code').join() : ''; })()`;
    assert.equal(await until(SOURCES, (v) => v === own), own, 'the Documentation page links the sources it reads, in its Info');
    await run(`(document.querySelector('.cc-about-dock.is-open .cc-about-close') || document.querySelector('#cc-about-panel [data-panel-close]') || { click() {} }).click()`);
    // The System group of the menu ends with the History, after the pages about the system as it is.
    const sysMenu = await run(`(() => { const lab = document.querySelector('.cc-nav-label'), out = []; for (let e = lab.nextElementSibling; e && !e.classList.contains('cc-nav-label'); e = e.nextElementSibling) if (e.tagName === 'A' && !e.hidden) out.push(e.getAttribute('href')); return out.join(); })()`);
    if (/#history/.test(sysMenu)) assert.match(sysMenu, /#history$/, `the History last in the System group (${sysMenu})`);
    assert.equal(await run(`(() => { const n = document.querySelectorAll('#documentation thead th').length; return [...document.querySelectorAll('#documentation tbody tr')].every((tr) => tr.cells.length === n); })()`), true, 'each row has the header\'s cells: no column shifted under the wrong heading');
    assert.equal(await run(`[...document.querySelectorAll('#documentation tbody tr')].every((r) => /\\d{1,2} [A-Z][a-z]{2}/.test(r.cells[r.cells.length - 2].textContent))`), true, 'every row says when it was last updated');
    // Each old address is followed until the page has moved it on, not for a fixed time: a busy machine took longer
    // than 200ms to redirect, and the address read then was still the one the row opened above had left.
    for (const old of ['#coverage', '#for-agents', '#intent-layer']) {
      await run(`location.hash = '${old}'`);
      assert.equal(await until(`location.hash`, (v) => v === '#documentation', `the old ${old} link`), '#documentation', `an old ${old} link`);
    }
    await run(`location.hash = '#todo/accessibility'`);
    assert.equal(await until(`location.hash`, (v) => v === '#status/accessibility', 'the old #todo link'), '#status/accessibility', 'an old #todo link');
    assert.equal(await run(`document.querySelector('#status .cc-matrix th[data-sort="Accessibility"]').getAttribute('aria-sort')`), 'descending');
    assert.deepEqual(errors, []);
    // Served by a host that sends no cache header: the component panel (the page again, in a frame) takes the data the
    // page around it holds, and downloads it no second time; a component opened in it loads its part and draws.
    const { createServer } = await import('node:http');
    const root = join(dir, '.design-system-engine-out/control-center');
    const server = createServer((req, res) => {
      const p = join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
      if (!p.startsWith(root) || !existsSync(p) || !/\.\w+$/.test(p)) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { 'content-type': /\.html$/.test(p) ? 'text/html' : /\.css$/.test(p) ? 'text/css' : /\.js$/.test(p) ? 'text/javascript' : 'application/octet-stream' });
      res.end(req.method === 'HEAD' ? undefined : readFileSync(p));
    }).listen(0);
    try {
      const web = await openPage(send, 'about:blank');
      await send('Network.enable', {}, web.sessionId);
      const asked = [];
      on('Network.requestWillBeSent', (p, sid) => { if (sid === web.sessionId) asked.push({ url: p.request.url, frame: p.frameId, type: p.type }); });
      await send('Page.navigate', { url: `http://localhost:${server.address().port}/index.html#status` }, web.sessionId);
      const wrun = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true }, web.sessionId)).result.value;
      assert.ok(await waitForTrue(send, web.sessionId, `document.documentElement.classList.contains('cc-ready')`, { attempts: 1200, tolerateErrors: true }), 'the page drawn over http');
      const frameReady = `(() => { const f = document.querySelector('.cc-comp-panel-frame'); return !!f && !!f._loaded && f.contentWindow.document.documentElement.classList.contains('cc-ready'); })()`;
      // It is this whole page a second time, so it loads only once a person has touched the page.
      await new Promise((r) => setTimeout(r, 2500));
      assert.equal(await wrun(`!!document.querySelector('.cc-comp-panel-frame')`), false, 'a page nobody has touched holds itself once');
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 200, y: 200 }, web.sessionId);
      assert.ok(await waitForTrue(send, web.sessionId, frameReady, { attempts: 600, intervalMs: 100, tolerateErrors: true }), 'the panel\'s page loaded in the background');
      const top = (await send('Page.getFrameTree', {}, web.sessionId)).frameTree.frame.id;
      const dataFile = /\.data\.[0-9a-f]{10}\.js/;
      assert.equal(asked.filter((r) => dataFile.test(r.url) && r.frame === top).length, 1, 'the page downloads its data');
      assert.equal(asked.filter((r) => dataFile.test(r.url) && r.frame !== top).length, 0, 'the panel downloads it no second time');
      assert.equal(await wrun(`(() => { const w = document.querySelector('.cc-comp-panel-frame').contentWindow; return w.CC_DATA !== self.CC_DATA && Object.getPrototypeOf(w.CC_DATA) === w.Object.prototype && w.CC_DATA.components.length === self.CC_DATA.components.length; })()`), true, 'its own copy, made in its frame');
      await wrun(`location.hash = '#c-chip'`);
      assert.ok(await waitForTrue(send, web.sessionId, `!!document.getElementById('c-chip') && !document.getElementById('c-chip').hidden`, { attempts: 400, tolerateErrors: true }), 'a component opened on the page');
      const parts = asked.filter((r) => /\.part\./.test(r.url)).length;
      await wrun(`(() => { const w = document.querySelector('.cc-comp-panel-frame').contentWindow; w.location.replace(w.location.pathname + w.location.search + '#c-chip'); })()`);
      assert.ok(await waitForTrue(send, web.sessionId, `(() => { const w = document.querySelector('.cc-comp-panel-frame').contentWindow, s = w.document.getElementById('c-chip'); return !!s && !s.hidden && !!s.querySelector('.pg-preview'); })()`, { attempts: 400, tolerateErrors: true }), 'drawn in the panel');
      assert.equal(asked.filter((r) => /\.part\./.test(r.url)).length, parts, 'the panel takes the part the page already holds');
      // A part a build has taken since the page opened: the page opens again once, at the same address, and reads the
      // files there now. A part still missing after that is said on its page, and the page never opens again for it.
      const gone = await wrun(`Object.keys(self.CC_DATA.ccParts || {}).find((n) => n !== 'chip')`);
      assert.ok(gone, 'another component with a part');
      const goneFile = await wrun(`self.CC_DATA.ccParts[${JSON.stringify(gone)}]`), kept = join(root, goneFile + '.kept');
      const pageAsked = () => asked.filter((r) => r.frame === top && r.type === 'Document').length;
      const before = pageAsked();
      renameSync(join(root, goneFile), kept);
      try {
        await wrun(`window.__sameVisit = true; location.hash = '#c-' + ${JSON.stringify(gone)}.replace(/[^\\w-]+/g, '-')`);
        assert.ok(await waitForTrue(send, web.sessionId, `!window.__sameVisit && !!document.querySelector('#cc-part-wait .pg-missing')`, { attempts: 600, intervalMs: 100, tolerateErrors: true }), 'opened again, then the part said missing');
        assert.equal(await wrun(`location.hash.split('/')[0]`), '#c-' + gone.replace(/[^\w-]+/g, '-'), 'at the same address');
        assert.equal(pageAsked() - before, 1, 'opened again once, never again and again');
        assert.ok((await wrun(`document.querySelector('#cc-part-wait .pg-missing').textContent`)).includes(goneFile + ' is not beside the page'), 'it names the missing file');
      } finally { renameSync(kept, join(root, goneFile)); }
      assert.deepEqual(errors, []);
    } finally { server.close(); }
    // A component page let go takes what it listens to outside itself with it: opened and let go twice over, the
    // document and the window hold no more listeners after the second round than after the first (a large system's
    // accessibility sweep, which lets go of each page it tries, kept them all, and its page grew to some 6 GB).
    const globalListeners = async () => {
      // After the frames a page's opening keeps its brief listeners for (holdTop: two frames), so only what stays counts.
      await send('Runtime.evaluate', { expression: 'new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 100)))))', awaitPromise: true }, sessionId);
      let n = 0;
      for (const expr of ['document', 'window']) {
        const { result } = await send('Runtime.evaluate', { expression: expr }, sessionId);
        n += (await send('DOMDebugger.getEventListeners', { objectId: result.objectId }, sessionId)).listeners.length;
      }
      return n;
    };
    const comps = await run(`[...new Set([...document.querySelectorAll('a[href^="#c-"]')].map((a) => a.getAttribute('href').slice(1).split(/[/?]/)[0]))]`);
    assert.ok(comps.length >= 2, `components to open (${comps})`);
    const round = async () => {
      for (const id of comps) {
        await run(`location.hash = '#${id}'`);
        await until(`(() => { const s = document.getElementById('${id}'); return !!s && !s.hidden && s.getBoundingClientRect().height > 0; })()`, (v) => v === true, `${id} drawn`);
        await run(`location.hash = '#status'`); await shownIs('status');
        await run(`window.__ccLetGo('${id}')`);
        assert.equal(await run(`!document.getElementById('${id}')`), true, `${id} let go`);
      }
    };
    await round(); const after1 = await globalListeners();
    await round(); const after2 = await globalListeners();
    assert.ok(after2 <= after1, `no listener kept for a page let go: ${after1} after the first round, ${after2} after the second`);
    close();
  } finally { c.kill(); }
});

test('no page repeats another: Colors, Spacing, Radii and In use are gone, their old addresses open where it lives now', () => {
  // Typography is a page of Foundations again, coming soon (the owner's, 3 December 2026).
  assert.match(templateText(), /foundationLink\('typography'\)/);
  const tpl = templateText();
  assert.doesNotMatch(tpl, /foundationLink\('(colors|spacing|radii)'|sizeList\(|navLink\('in-use'/, 'Identity and Tokens show the foundations, a component\'s Used in where it is used');
  assert.match(tpl, /\^#\(colors\|spacing\|radii\)\(\[\\\/\?\]\|\$\)\/\.test\(location\.hash\)\) history\.replaceState\(null, '', location\.search \+ '#tokens'\)/);
  assert.match(tpl, /\^#in-use\(\[\\\/\?\]\|\$\)\/\.test\(location\.hash\)\) history\.replaceState\(null, '', location\.search \+ '#prototypes'\)/);
  assert.doesNotMatch(tpl, /'#(colors|spacing|radii)'/, 'the search opens a colour, a type style, a space or a radius on Tokens');
  assert.match(tpl, /id = 'cc-system-family'/, 'the system\'s own family still sets everything the page draws of it');
  assert.doesNotMatch(readFileSync(join(ENGINE, 'lib', 'control-center-gen.mjs'), 'utf8'), /view\.screens =/, 'no pictures of frames built for a page that is gone');
});

test('a page with nothing to show keeps its place in the menu and says so; Prototypes and Requests under Accessibility', () => {
  const tpl = templateText();
  assert.match(tpl, /function emptyPage\(id, label, badge, title, head, say, action, foundation\) \{\s*hr\(\); \(foundation \? foundationLink : navLink\)\(id, label\);/);
  for (const id of ['rules', 'history', 'documentation', 'accessibility', 'identity', 'tokens', 'motion', 'iconography']) assert.match(tpl, new RegExp(`if \\(!document\\.getElementById\\('${id}'\\)\\) emptyPage\\('${id}', `), id);
  assert.match(tpl, /emptyPage\('tokens'[^\n]*askHTML\(ENGINE \+ ' refresh the Figma data'/, 'a request only where the engine answers it');
  assert.doesNotMatch(tpl, /emptyPage\('(rules|documentation|accessibility|history)'[^\n]*askHTML/, 'a page that fills on its own has no request');
  // Templates with nothing is Coming soon (the owner's, 8 December 2026).
  assert.match(tpl, /soonPage\('templates', /, 'Templates with none is Coming soon');
  assert.match(tpl, /if \(\(DATA\.templates \|\| \[\]\)\.length\) \{[\s\S]*?hr\(\); navLink\(tid, t\.name\);/, 'Templates in the menu only when there are templates, a page each');
  // Each page's place is its area's (the owner's, 3 December 2026): Prototypes, Requests and Usage in Adoption.
  assert.match(tpl, /\{ id: 'prototypes', label: 'prototypes', area: 'adoption'[^\n]*\n\s*\{ id: 'requests', label: 'requests', area: 'adoption'[^\n]*\n\s*\{ id: 'usage', label: 'usage', area: 'adoption'/, 'in the table of pages (00-start.js), in that order');
});

test('the template\'s heading and paragraph rules reach only its own chrome, never a component in a preview', () => {
  const tpl = templateText();
  // The last <style> tag itself (a word that only starts like one, as a workbook's styleSheet the page writes, is not).
  const css = tpl.slice([...tpl.matchAll(/<style[\s>]/g)].pop().index, tpl.lastIndexOf('</style>')).replace(/\/\*[\s\S]*?\*\//g, '')
    // A scope whose boundary is the previews (@scope (…) to (.pg-preview > *, …)) cannot reach one: its rules are left out.
    .replace(/@scope\s*\([^{]*?\)\s*to\s*\(([^{]*)\)\s*\{((?:[^{}]|\{[^{}]*\})*)\}/g, (all, to, body) => (/\.pg-preview\b/.test(to) && /\.pg-frame\b/.test(to) ? '' : body));
  const top = (sel) => { const out = ['']; let depth = 0; for (const ch of sel) { if (ch === '(') depth++; if (ch === ')') depth--; if (ch === ',' && !depth) out.push(''); else out[out.length - 1] += ch; } return out.map((x) => x.trim()); };
  const selectors = (css.match(/[^{}]+\{/g) ?? []).flatMap((r) => top(r.slice(0, -1)));
  assert.ok(selectors.length > 50, 'the page\'s own stylesheet is read');
  // A rule that reaches a heading or paragraph through a descendant is a direct child (>), or guarded so it cannot
  // reach a preview (:not(.pg-preview *, .pg-frame *)).
  const guarded = (s) => s.includes(':not(.pg-preview *, .pg-frame *)');
  const reaching = selectors.filter((s) => /(^|[\s(,])(h[1-6]|p|figure)\b/.test(s) && !/>\s*(:where\(|:is\()?(h[1-6]|p|figure)\b/.test(s) && !guarded(s));
  assert.deepEqual(reaching, []);
});

test('the measuring page (?all) draws no card thumbnails; icons follow Figma, with no made-up size switch', () => {
  const tpl = templateText();
  assert.match(tpl, /function thumbOf\(c, src\) \{\n[^\n]*\|\| ALL\) return;/);
  assert.doesNotMatch(tpl, /Own size|iconSizes/);
  assert.match(tpl, /DATA\.iconFigma/);
});

test('a text part no text prop writes is drawn with its name, so its switch shows something', () => {
  const tpl = templateText();
  assert.match(tpl, /A text part no text prop writes \(Show Description alone\) gets its own name/);
  assert.match(tpl, /replace\(\/\^show\[\\s-\]\+\/i, ''\)/);
});

test('a state set on an earlier part is set there: the checkbox input is ticked, the box class is never added to the whole', async () => {
  const { optionEffect } = await import('../lib/control-center-data.mjs');
  assert.deepEqual(optionEffect('.checkbox', '.checkbox-input:checked + .checkbox-box'), { add: [], attrs: { checked: '' }, target: '.checkbox-input' });
  const tpl = templateText();
  assert.match(tpl, /if \(!effect\.target && e\.querySelector\(clsSel\(k\)\)\) return;/);
});

test('choosing the option already set does nothing, and a slot is documented with how Figma lets it be filled', () => {
  const tpl = templateText();
  assert.match(tpl, /if \(next === state\[p\.label\]\) return;/);
  assert.match(tpl, /if \(\/true\/\.test\(b\.getAttribute\('aria-pressed'\) \|\| b\.getAttribute\('aria-checked'\) \|\| b\.getAttribute\('aria-selected'\) \|\| ''\) \|\| b\.dataset\.on === '1'\) return;/);
  // A new selection tells the system's own script, so what follows the selection (a sliding pill) moves with it.
  assert.match(tpl.slice(tpl.indexOf('function segSelect'), tpl.indexOf('function segItems')), /if \(on\) nudge\(\);/);
  assert.match(tpl, /<dt>Slots<\/dt>/);
  assert.match(tpl, /<dt>From Figma<\/dt>/);
});

test('using the component in the playground sets its props: a box ticked, a switch flipped, a value typed', () => {
  const tpl = templateText();
  const src = tpl.slice(tpl.indexOf('function effectHolds'), tpl.indexOf('function partsOf'));
  const clsSel = /function clsSel\(cls\) \{[^\n]*\}/.exec(tpl)[0];
  const effectHolds = new Function('window', clsSel + src + 'return effectHolds;')({});
  const el = (cls = [], props = {}, attrs = {}) => ({ classList: { contains: (k) => cls.includes(k) }, getAttribute: (a) => attrs[a] ?? null, matches: () => false, querySelector: () => null, ...props });
  const input = el([], { checked: true });
  const root = { ...el(['switch']), querySelector: (s) => (s === '.switch-input' ? input : s === '.switch-track' ? {} : null) };
  assert.equal(effectHolds(root, { add: [], attrs: { checked: '' }, target: '.switch-input' }), true);
  input.checked = false;
  assert.equal(effectHolds(root, { add: [], attrs: { checked: '' }, target: '.switch-input' }), false);
  assert.equal(effectHolds(root, { add: ['switch-track'], attrs: {} }), null);          // a class that names a part: not readable
  assert.equal(effectHolds(root, { state: 'hover' }), null);                             // a live state: not readable
  assert.equal(effectHolds(el(['chip', 'chip--on']), { add: ['chip--on'] }), true);
  assert.match(tpl, /\['click', 'change', 'input'\]\.forEach\(function \(t\) \{ preview\.addEventListener\(t, function \(\) \{ setTimeout\(readBack, 0\); \}\); \}\);/);
  assert.match(tpl, /if \(next !== v\) \{ state\[p\.label\] = next; changed = true; if \(syncs\[p\.label\]\) syncs\[p\.label\]\(\); \}/);
});

test('on a phone the documentation is one column, each name above its text', () => {
  const tpl = templateText();
  const phone = tpl.slice(tpl.indexOf('@media (max-width: 720px)'));
  const block = phone.slice(0, phone.indexOf('</style>'));
  assert.match(block, /\.pg-updated > div \{ grid-template-columns: 1fr;/);
});

test('the controls follow Figma\'s panel: variants first, then the rest in Figma\'s order, a prop not built yet in its place', () => {
  const snap = { card: { properties: { 'Title#1:0': { type: 'TEXT', defaultValue: 'T' }, 'Show Icon#2:0': { type: 'BOOLEAN', defaultValue: true }, Size: { type: 'VARIANT', defaultValue: 'M', variantOptions: ['M', 'L'] } } } };
  const rows = [row('card', 'Title', 'title', 'match'), row('card', 'Show Icon', 'showIcon', 'match'), row('card', 'Size', 'size', 'match')];
  const v = agreedView({ propsSnap: snap, rows, classFor: () => '.card', cssText: '.card{}' });
  assert.deepEqual(v.components[0].controls.map((c) => [c.label, c.at]), [['Size', 0], ['Title', 1], ['Show Icon', 2]]);
  const tpl = templateText();
  assert.match(tpl, /noneRow\(u\.label, 'Not in code', '[^']+', u\.at\)/);   // a prop not built yet takes its Figma place too
});

test('a text goes to the part whose own words they are; a shape part stays empty and leads; an overlay opens over the whole window; the documentation sections stand apart', () => {
  const tpl = templateText();
  assert.match(tpl, /var named = parts\.find\(function \(k\) \{ return k\.tagName !== 'INPUT' && own\(k\); \}\)/);
  assert.match(tpl, /if \(box\.width > 0 && box\.height > 0\) \{/);
  assert.match(tpl, /wrap\.appendChild\(card\); document\.body\.appendChild\(wrap\);/);
  assert.doesNotMatch(tpl, /preview\.appendChild\(wrap\)/);
  assert.match(tpl, /\.pg-updated \{ display: grid; gap: var\(--cc-space-l\);/);
});

test('a title in the control center has no line under it', () => {
  const tpl = templateText();
  // A section's title (.cc-section > h2) and a component's (.pg-head > h2): every rule that draws one, wherever it is,
  // has no line under it.
  const css = tpl.replace(/\/\*[\s\S]*?\*\//g, '');
  const titles = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => m[1].split(',').some((sel) => /(^|\s)\.(cc-section|pg-head) > h2$/.test(sel.trim())));
  assert.ok(titles.length >= 1, 'the section titles\' rules are read');
  for (const [, sel, body] of titles) assert.doesNotMatch(body, /border(-bottom)?\s*:/, `${sel.trim()}: no line under it`);
});

test('the Playground has the tokens behind what is drawn, no Computed box and no Its tokens table: Parity lists every token', () => {
  const tpl = templateText();
  assert.doesNotMatch(tpl, /pg-computed|>Computed</);
  assert.match(tpl, /<div class="pg-inspect-head">Tokens<\/div><table class="pg-tokens">/);
  assert.doesNotMatch(tpl, /class="pg-own"|>Its tokens</);
});

test('typography follows Figma: its text styles in Figma\'s order, each value named by the Figma variable it binds', () => {
  const check = { passVars: [['m', '11px'], ['l', '13px']].flatMap(([k, v]) => [{ dimension: 'typography', token: `${k}/size`, cssVar: `--${k}-size`, value: v }]) };
  const vars = { typography: { l: { size: '13px' }, m: { size: '11px' } }, sizing: { 'typography/l/font-size': '13px', 'typography/m/font-size': '11px' }, strings: { 'font-family': 'inter' } };
  const t = agreedTokens(check, vars).typography;
  assert.deepEqual(t.map((x) => x.scale), ['l', 'm']);
  assert.equal(t[1].size.figma, 'typography/m/font-size');
  assert.deepEqual(t[0].family, { figma: 'font-family', value: 'inter' });
});

test('a text style named in full (s/regular) keeps its name: each value is after the last slash, named by the scale\'s variable it binds', () => {
  const pass = (style, prop, cssVar, value) => ({ dimension: 'typography', token: `${style}/${prop}`, cssVar, value });
  const check = { passVars: [pass('s/regular', 'size', '--s-size', '12px'), pass('s/regular', 'weight', '--s-weight', '400'), pass('s/strong', 'size', '--s-size', '12px'), pass('s/strong', 'weight', '--s-strong-weight', '700')] };
  const vars = { typography: { 's/regular': { size: '12px', weight: '400' }, 's/strong': { size: '12px', weight: '700' } }, sizing: { 'typography/s/font-size': '12px', 'typography/s/font-weight': '400' } };
  const t = agreedTokens(check, vars).typography;
  assert.deepEqual(t.map((x) => x.scale), ['s/regular', 's/strong'], 'two styles, not one "s" with a "regular" field');
  assert.deepEqual(t[0].size, { var: '--s-size', value: '12px', figma: 'typography/s/font-size' });
  assert.equal(t[0].weight.figma, 'typography/s/font-weight');
  assert.equal(t[1].weight.figma, 'text style s/strong', 'a value the scale\'s variable does not hold is named by its style');
});

test('the search covers every part of the page and, while it has words, shows what matches in a flyout under the field, by kind', () => {
  const tpl = templateText();
  for (const kind of ['Component', 'Type style', 'Icon']) assert.match(tpl, new RegExp("add\\('" + kind));
  assert.match(tpl, /colour: 'Colour'/, 'every token the Tokens page lists is found, a colour said as Colour');
  // Only components, tokens and icons are searched: no page, no prop, no task.
  for (const kind of ['Section', 'Prop of', 'Status']) assert.doesNotMatch(tpl, new RegExp("add\\('" + kind));
  assert.match(tpl, /fly\.hidden = !words\.length; results\.hidden = !words\.length;/);
  assert.match(tpl, /\['components', 'Components'\], \['tokens', 'Tokens'\]/);
  assert.match(tpl, /fly\.appendChild\(results\); sMount\.appendChild\(fly\);/);
});

test('a component\'s API: a * on each prop the code says must be given, callbacks listed as events, nothing guessed', async () => {
  const { apiView } = await import('../lib/control-center-data.mjs');
  const v = apiView({ file: '/p/src/B.tsx', tag: 'Button', syntax: 'jsx', props: { label: { required: true }, size: { options: ['S', 'M'], default: 'M', required: false }, onClick: {}, tone: {} },
    events: ['onClick'], slots: { named: ['icon'], default: true } }, 'src/B.tsx');
  assert.deepEqual(v, { file: 'src/B.tsx', tag: 'Button', syntax: 'jsx', props: [{ name: 'label', required: true }, { name: 'size', values: ['S', 'M'], default: 'M', required: false }, { name: 'tone' }],
    events: ['onClick'], slots: ['default', 'icon'] });
  assert.equal(apiView({ file: '/p/x.css', props: {}, events: [], slots: { named: [], default: false } }), null, 'nothing read: no API section');
  assert.equal(apiView({ file: null }), null);
});

test('the code shown: the tag with every prop the Playground sets, in its framework\'s syntax; a required prop never left out', () => {
  const tpl = templateText();
  const src = tpl.slice(tpl.indexOf('var low = function'), tpl.indexOf('// The classes and data attributes the system'));
  const callCode = new Function(src + 'return callCode;')();
  const props = [{ label: 'Size', prop: 'size', type: 'VARIANT', default: 'Medium' }, { label: 'Disabled', prop: 'disabled', type: 'BOOLEAN', default: false }, { label: 'Label', prop: 'label', type: 'TEXT', default: 'Save' }];
  const api = (syntax) => ({ tag: syntax === 'html' ? 'ds-button' : 'Button', syntax, props: [{ name: 'size', values: ['sm', 'md'], default: 'md' }, { name: 'label', required: true }, { name: 'icon', required: true }] });
  // the Figma option written as the code spells it (Small → sm); every prop the Playground sets, defaults too
  assert.equal(callCode({ api: api('jsx') }, props, { Size: 'SM', Disabled: true, Label: 'Send' }), '<Button size="sm" disabled label="Send" icon={…} />');
  assert.equal(callCode({ api: api('jsx') }, props, { Size: 'md', Disabled: false, Label: 'Save' }), '<Button size="md" disabled={false} label="Save" icon={…} />', 'the code draws what the preview shows, defaults included; a required prop never left out');
  assert.equal(callCode({ api: { tag: 'my-bar', framework: 'lit', syntax: 'html', props: [], slots: ['default', 'note'] }, codeLeft: ['children'] }, [], {}, [{ f: { slot: 'note' }, v: 'text', nodes: [{ nodeType: 3, textContent: 'Hello' }] }]), '<my-bar>\n  <span slot="note">Hello</span>\n  …\n</my-bar>', 'what the product puts inside is still said beside a filled place');
  assert.equal(callCode({ api: api('vue') }, [{ label: 'On', prop: 'on', type: 'BOOLEAN', default: true }], { On: false }), '<Button :on="false" label="…" icon="…" />');
  assert.equal(callCode({ api: { tag: 'ds-tag', syntax: 'html', props: [] } }, [{ label: 'Tone', prop: 'tone', type: 'VARIANT', default: 'a' }], { Tone: 'b' }), '<ds-tag tone="b"></ds-tag>');
  // A prop written as the code spells it, and a name only Figma has, that no tag can hold, left out.
  const one = { tag: 'Tile', syntax: 'jsx', props: [{ name: 'isOpen' }, { name: 'renderIcon' }] };
  assert.equal(callCode({ api: one }, [{ label: 'Is open', prop: 'Is open', type: 'BOOLEAN' }, { label: 'Show shelf', prop: 'Show shelf', type: 'BOOLEAN' }], { 'Is open': true, 'Show shelf': true }), '<Tile isOpen />');
  // Words are written as words, an empty one not at all, and what is no data (an icon, an element) is left to the product.
  assert.equal(callCode({ api: one, codeLists: { id: 'Tile', className: '' }, codeLeft: ['renderIcon', 'children'] }, [], {}), '<Tile renderIcon={…} id="Tile">{…}</Tile>');
  // One the preview was not given is written only once a person sets it.
  const hint = [{ label: 'hint', prop: 'hint', type: 'TEXT', default: 'Hint', fromCode: true }];
  assert.equal(callCode({ api: one, codeUnset: ['hint'] }, hint, { hint: 'Hint' }), '<Tile />');
  assert.equal(callCode({ api: one, codeUnset: ['hint'] }, hint, { hint: 'Soon' }), '<Tile hint="Soon" />');
  // What the project's Code Connect file says of each value: a size's short name, a yes, a no said the other way round.
  const shelf = { api: { tag: 'Tile', syntax: 'jsx', props: [{ name: 'size' }, { name: 'inline' }, { name: 'hideWords' }] }, codeConnect: { props: [
    { role: 'value', figma: 'Size', code: 'size', values: { Large: 'lg' } }, { role: 'value', figma: 'Type', code: 'inline', values: { Inline: 'true', Alone: 'false' } }, { role: 'value', figma: 'Words', code: 'hideWords', kind: 'boolean', negated: true }] } };
  const has = [{ label: 'Size', prop: 'size', type: 'VARIANT' }, { label: 'Type', prop: 'inline', type: 'VARIANT' }, { label: 'Words', prop: 'hideWords', type: 'BOOLEAN' }];
  assert.equal(callCode(shelf, has, { Size: 'Large', Type: 'Alone', Words: true }), '<Tile size="lg" inline={false} hideWords={false} />');
  assert.equal(callCode(shelf, has, { Size: 'Huge', Type: 'Inline', Words: false }), '<Tile inline hideWords />', 'a choice the file writes nothing for is left out');
  const body = { api: { tag: 'Tile', syntax: 'jsx', props: [{ name: 'value' }] }, codeConnect: { props: [{ role: 'condition', figma: 'Filled', code: 'value' }, { role: 'value', figma: 'Body', code: 'value', kind: 'string' }] } };
  const two = [{ label: 'Body', prop: 'value', type: 'TEXT' }, { label: 'Rows', prop: 'Rows', type: 'VARIANT' }];
  assert.equal(callCode(body, two, { Body: 'Books', Filled: true, Rows: '3' }), '<Tile value="Books" />', 'an option only Figma has is no prop of the code');
  assert.equal(callCode(body, two, { Body: 'Books', Filled: false, Rows: '3' }), '<Tile />', 'written only while what it depends on is on');
  for (const syntax of ['jsx', 'vue', 'angular', 'lit']) assert.doesNotMatch(callCode({ api: { tag: 'Tile', syntax, props: [{ name: 'title' }] }, codeConnect: { props: [{ role: 'condition', figma: 'withPlank', kind: 'boolean', code: 'title' }] } }, [{ label: 'title', prop: 'title', type: 'TEXT' }, { label: 'withPlank', prop: 'withPlank', type: 'BOOLEAN', default: true }], { title: 'Books', withPlank: false }), /withPlank/, `${syntax}: a switch only Figma has, read to say when another prop is written`);
  const said = { api: { tag: 'Tile', syntax: 'jsx', props: [{ name: 'bare' }] }, codeConnect: { props: [{ role: 'value', figma: 'Tile words', code: 'default', slot: true, kind: 'string' }, { role: 'condition', figma: 'Type', code: 'default', slot: true, negated: true, values: { Bare: 'true' } }] } };
  const own = [{ label: 'Tile words', prop: 'Tile words', type: 'TEXT' }];
  assert.equal(callCode(said, own, { 'Tile words': 'A < B', Type: 'Full' }), '<Tile>A &lt; B</Tile>', 'the words between its tags');
  assert.equal(callCode(said, own, { 'Tile words': 'Books', Type: 'Bare' }), '<Tile />', 'none where it says there are none');
  // What a choice gives the component besides its own value, as its case was drawn, each in its framework's syntax.
  const bar = (syntax) => ({ api: { tag: 'Tile', syntax, props: [{ name: 'value' }, { name: 'renderIcon' }, { name: 'size', values: ['sm', 'lg'] }] }, controls: [], renders: [{ label: 'default', props: { Progress: 'None', Icon: false } },
    { label: 'a', props: { Progress: '25%', Icon: false }, code: { props: { value: 25 } } }, { label: 'b', props: { Progress: 'None', Icon: true }, code: { left: ['renderIcon'] } }] });
  const does = [{ label: 'Progress', prop: 'Progress', type: 'VARIANT', default: 'None' }, { label: 'Icon', prop: 'Icon', type: 'BOOLEAN', default: false }];
  const at = (syntax, state) => callCode({ ...bar(syntax), controls: does }, does, state);
  assert.equal(at('jsx', { Progress: '25%', Icon: false }), '<Tile value={25} />');
  assert.equal(at('vue', { Progress: '25%', Icon: true }), '<Tile :value="25" renderIcon="…" />', 'two choices give both');
  assert.equal(at('angular', { Progress: '25%', Icon: false }), '<Tile [value]="25"></Tile>');
  assert.equal(at('lit', { Progress: '25%', Icon: false }), '<Tile .value=${25}></Tile>');
  assert.equal(at('jsx', { Progress: 'None', Icon: false }), '<Tile />');
  assert.equal(callCode(bar('jsx'), [{ label: 'Size', prop: 'size', type: 'VARIANT' }], { Size: 'Medium' }), '<Tile />', 'a value the code has no word for sets nothing');
});

test('accessibility per component: its role\'s obligations and behaviours with WCAG, part roles, and what the last browser check found on it', async () => {
  const { a11yView } = await import('../lib/control-center-data.mjs');
  const result = { checkedAt: '2026-10-05T10:00:00Z', issues: [
    { issue: 'contrast', selector: 'span in .chip', contrast: 3.2, needs: 4.5, theme: 'dark', text: 'Filter', fix: 'Use a darker colour.' },
    { issue: 'contrast', selector: 'span in .chip', contrast: 2.9, needs: 4.5, theme: 'light', text: 'Off', fix: 'Use a darker colour.' },
    { issue: 'behaviour', selector: 'chip: Space does not flip aria-pressed', component: 'chip', fix: 'Make it do it.' },
    { issue: 'focus', selector: '.chips-row', fix: 'x' },   // another class that starts with the same word: not the chip's
  ] };
  const v = a11yView({ name: 'chip', cls: 'chip', role: 'togglebutton', annotations: ['Escape closes it'], parts: [{ layer: 'Icon', part: 'indicator' }], result,
    guide: { contrast: { title: (n) => `Text is hard to read (${n})` } } });
  assert.equal(v.element, 'a <button type="button"> with aria-pressed="true" or "false" (on or off)');
  assert.deepEqual(v.expects.map((x) => x.wcag), ['WCAG 4.1.2 Name, Role, Value (A)', 'WCAG 4.1.2 Name, Role, Value (A)', 'WCAG 2.1.1 Keyboard (A)', 'WCAG 2.1.1 Keyboard (A)', 'WCAG 1.3.1 Info and Relationships (A)']);
  assert.match(v.expects[3].says, /^Escape closes it\.$/);
  // What the page tries on the live component: its role's behaviours and the annotation's, with how each is done.
  assert.deepEqual(v.behaviours.map((b) => [b.id, b.expect, b.act.keys ?? b.act]), [['keys-toggle', 'aria-pressed', [' ']], ['escape-closes', 'hidden', ['Escape']]]);
  assert.equal(v.key, 'togglebutton');
  assert.deepEqual(v.checked.issues.map((i) => [i.kind, i.title, i.wcag, i.details]), [
    ['contrast', 'Text is hard to read (2)', 'WCAG 1.4.3 Contrast (Minimum) (AA)', ['"Filter" 3.2:1, needs 4.5:1 (dark)', '"Off" 2.9:1, needs 4.5:1 (light)']],
    ['behaviour', 'behaviour', 'WCAG 2.1.1 Keyboard (A)', ['chip: Space does not flip aria-pressed']],
  ], 'one line per kind of problem, each place listed');
  // no role stated: nothing invented; no browser check yet: null, and the page says so
  const none = a11yView({ name: 'card', cls: 'card' });
  assert.deepEqual([none.role, none.expects, none.checked], [null, [], null]);
  assert.deepEqual(a11yView({ name: 'card', result: { checkedAt: 't', notRead: ['card (not rendered)'], issues: [] } }).checked, { at: 't', notRead: true, why: 'not rendered', issues: [] });
});

test('parity per component: what agrees (since when), its props and tokens, what differs, not built, not compared', async () => {
  const { parityView } = await import('../lib/control-center-data.mjs');
  const v = parityView({ name: 'chip',
    agreed: { facts: { 'chip · height': { figma: '24', code: '24', at: '2026-10-04T12:00:00Z', commit: 'a1b2c3d' }, 'chip · radius': { figma: '16px', code: '16px' }, 'chip · gap': { figma: '4', code: '6' }, 'chips · height': { figma: '1', code: '1' } } },
    differences: [{ what: '· chip · radius: Figma 16px, code 12px' }], controls: [{ label: 'Size', prop: 'size' }], unbuilt: [{ label: 'Badge' }],
    ownTokens: { colors: [{ figma: 'chip/background', var: '--chip-background' }], sizes: [] }, census: { notComparable: 0, reasons: {} } });
  // the record's radius is the last agreement, and an open difference names it now: not listed as agreeing
  assert.deepEqual(v.agreed, [{ what: 'height', value: '24', since: '2026-10-04T12:00:00Z', commit: 'a1b2c3d' }]);
  assert.deepEqual(v.counts, { agree: 3, differ: 1, notBuilt: 1, notCompared: 0 });
  assert.equal(v.notCompared, null);
});

test('To do: an accessibility row with no task of its own still says where it is fixed - in the code when the code fails it, in Figma when Figma has not stated it yet, by hand when only a person can judge', () => {
  const tpl = templateText();
  const src = tpl.slice(tpl.indexOf('var WHO = {'), tpl.indexOf('function doWhat('));
  const a11yWho = new Function(src + 'return a11yWho;')();
  const audit = { st: 'todo', from: 'Tested on 5 Oct' };
  // The rendered role differs from the note: the note is right, the code changes.
  assert.equal(a11yWho('4.1.2', 'audit', [audit, { st: 'todo', from: 'Figma annotation Role: button' }], ''), 'In the code');
  assert.equal(a11yWho('1.3.1', 'audit', [{ st: 'todo', from: 'Figma annotation on the "Label" layer' }], ''), 'In the code');
  // Nothing failed and what is missing is in Figma: its role is not stated yet.
  assert.equal(a11yWho('4.1.2', 'audit', [{ st: 'check', from: 'From Figma, once it is annotated' }], ''), 'In Figma');
  // What a Figma note's role asks, not tried yet: the audit tries it on the code, so nothing is to do in Figma.
  assert.equal(a11yWho('4.1.2', 'audit', [{ st: 'check', from: 'Figma annotation Role: toolbar', html: 'On actionBar, it carries role="toolbar". Tried once the audit runs it in a browser.' }], ''), 'In the code');
  // What only a person judges is checked by hand; the code's own finding is the code's. A colour pair is no longer
  // answered here: its finding owes a step in Figma and one in the code (wcag21.mjs), one row each.
  assert.equal(a11yWho('1.3.3', 'person', [], 'On chip, a person checks that the instructions do not rely on shape.'), 'By hand');
  assert.equal(a11yWho('2.1.1', 'static', [{ st: 'todo', from: 'Read from the code' }], ''), 'In the code');
  assert.equal(a11yWho('1.4.3', 'audit', [audit], ''), 'In the code');
  // A non-text contrast is the same: two steps, two rows, so the fallback answers for the code alone.
  assert.equal(a11yWho('1.4.11', 'audit', [audit], ''), 'In the code');
});

test('To do: AAA advice is to check and to decide, never a must-fix; a component the audit could not try says why', async () => {
  const tpl = templateText();
  // A comfortable 44px target or a 2px ring (AAA) found short is advice: checked, and yours to decide, as its size is the design's.
  assert.match(tpl, /if \(its\.some\(function \(it\) \{ return it\.st === 'todo'; \}\)\) st = k\.extra \? 'check' : 'todo';/);
  // Still to check and decide, but in a place like every accessibility task, never one still to decide.
  assert.match(tpl, /if \(!places\.length && r\.st !== 'done'\) give\(home, '', r\.st\);/);
  // The code has no markup for it: build it first; the audit stopped before it: run it again, never "run the audit" as if it had not.
  assert.match(tpl, /\/no markup\/\.test\(why\) \? 'Build ' \+ c\.name \+ ' in the code: the audit tries this once the page draws it from the code\.'/);
  assert.match(tpl, /'The last audit could not try ' \+ c\.name \+ ': ' \+ plainWhy\(why\) \+ '\. Run it again once that is fixed\.'/, 'why it was not tried, in plain words');
  assert.match(tpl, /if \(\/cannot\|undefined\|not a function/, 'a script error is said plainly, its text kept for a developer in a tip');
  const { a11yView } = await import('../lib/control-center-data.mjs');
  assert.equal(a11yView({ name: 'overflow', result: { notRead: ['overflow (the code has no markup for it: the control center draws a stand-in)'], issues: [] } }).checked.why, 'the code has no markup for it: the control center draws a stand-in');
});

test('a control with no name only where an on/off prop hides its words fails, with what the product does about it', () => {
  const tpl = templateText();
  const esc = (x) => String(x).replace(/&/g, '&amp;').replace(/</g, '&lt;'), namePill = (n) => `<code class="cc-name">${esc(n)}</code>`;
  const named = new Function('esc', 'namePill', tpl.slice(tpl.indexOf('function showsText('), tpl.indexOf('function showFirst(')) + 'return namedWhereUsed;')(esc, namePill);
  const props = [{ label: 'Show Label', type: 'BOOLEAN', default: true }, { label: 'Label Content', type: 'TEXT' }, { label: 'Show Icon', type: 'BOOLEAN', default: true }];
  // Unnamed only with its label off: what to do is said, naming the prop.
  assert.match(named([{ 'Show Label': false, 'Show Icon': true }, { 'Show Label': false, 'Show Icon': false }], props), /^With <code class="cc-name">Show Label<\/code> off it shows no words, so nothing names it\. Where a product uses it that way, give it a name there: an aria-label/);
  // Unnamed with its label shown too: the component's own fault, nothing more said.
  assert.equal(named([{ 'Show Label': false }, { 'Show Label': true }], props), '');
  // An on/off prop that shows no words (an icon) never counts.
  assert.equal(named([{ 'Show Icon': false }], [{ label: 'Show Icon', type: 'BOOLEAN', default: true }]), '');
});

test('an accessibility finding goes to Accessibility, a difference from Figma to Parity', async () => {
  const { splitFindings } = await import('../lib/control-center-data.mjs');
  const { parity, a11y } = splitFindings([{ check: 'State contrast', what: 'badge [Type=Warning · light]: 2.04:1 (needs 4.5:1)' }, { check: 'Structure', what: 'badge · height: Figma 20, code 22' }, { check: 'Token layering', what: 'x' }]);
  assert.deepEqual(parity.map((x) => x.check), ['Structure', 'Token layering']);
  assert.deepEqual(a11y.map((x) => x.check), ['State contrast']);
  const html = templateText();
  assert.match(html, /var label = x\.wcag \|\| \(contrast \? 'WCAG 1\.4\.3 Contrast \(Minimum\) \(AA\)' : ''\);\s*add\(label, 'todo'/, 'the Accessibility area lists what to fix, under its criterion');
  assert.match(html, /if \(AREA_STATE\[a\[0\]\]\) return \{ v: a\[0\], label: a\[1\], state: states\[AREA_STATE\[a\[0\]\]\] \};/, 'Parity, Accessibility and Documentation tabs carry their Status state, from componentStates');
  assert.match(html, /if \(o\.icon\) text = WARN_SVG \+ text;/, 'the page\'s own warning mark before the label');
  assert.match(html, /n \+= findingsOf\(c\)\.length/, 'counting what the audit found with what the browser check found');
});

test('parity, one table: every prop, variable and value, Figma beside code, with a status and when', async () => {
  const { parityRows } = await import('../lib/control-center-data.mjs');
  const rows = parityRows({ name: 'chip',
    propsSnap: { chip: { properties: { 'Size': { type: 'VARIANT', defaultValue: 'M', variantOptions: ['M', 'L'] }, 'Label#1:0': { type: 'TEXT', defaultValue: 'Hi' }, 'Badge#2:0': { type: 'BOOLEAN', defaultValue: false } } } },
    controls: [{ label: 'Size', prop: 'size' }, { label: 'Label', prop: 'label' }], unbuilt: [{ label: 'Badge' }],
    codeProps: { size: { default: 'M' }, label: {}, tone: { default: 'neutral' }, onClick: {} },
    allTokens: [{ var: '--chip-background', figma: 'chip/background' }, { var: '--chip-text', figma: 'chip/text' }, { var: '--chip-extra', figma: null }],
    check: { passVars: [{ cssVar: '--chip-background', token: 'chip/background/color', mode: 'light', value: '#fff' }, { cssVar: '--chip-background', token: 'chip/background/color', mode: 'dark', value: '#000' }],
      fail: [{ cssVar: '--chip-text', token: 'chip/text/color', mode: 'Light', figma: '#111111', css: '#222222' }],
      skip: [{ token: 'chip/border', mode: 'Light', reason: 'no dedicated CSS var' }, { token: 'chips/other', reason: 'x' }] },
    agreed: { facts: { 'chip · height': { figma: '24', code: '24', at: '2026-10-04T12:00:00Z' } }, seen: { 'chip · height': { figma: '24', code: '24', same: true }, 'chip · gap': { figma: '4', code: '6', same: false, moves: [{ at: '2026-10-05T08:00:00Z', side: 'code' }] } } },
    propsAt: '2026-10-06T06:00:00Z', checkedAt: '2026-10-06T07:00:00Z' });
  const brief = rows.map((r) => [r.type, r.figma?.name ?? '-', r.code?.name ?? '-', r.status, r.at]);
  assert.deepEqual(brief, [
    ['Prop', 'Size', 'size', 'match', '2026-10-06T06:00:00Z'],
    ['Prop', 'Label', 'label', 'match', '2026-10-06T06:00:00Z'],
    ['Prop', 'Badge', '-', 'figma', '2026-10-06T06:00:00Z'],
    ['Prop', '-', 'tone', 'code', '2026-10-06T06:00:00Z'],
    ['Token', 'chip/background', '--chip-background', 'match', '2026-10-06T07:00:00Z'],
    ['Token', 'chip/text', '--chip-text', 'differs', '2026-10-06T07:00:00Z'],
    ['Token', '-', '--chip-extra', 'code', '2026-10-06T07:00:00Z'],
    ['Token', 'chip/border', '-', 'figma', '2026-10-06T07:00:00Z'],
    ['Value', 'gap', 'gap', 'differs', '2026-10-05T08:00:00Z'],
    ['Value', 'height', 'height', 'match', '2026-10-04T12:00:00Z'],
  ]);
  assert.equal(rows[0].figma.value, 'M, L · default M');
  assert.equal(rows[4].figma.value, 'light #fff · dark #000', 'each mode');
  assert.deepEqual([rows[5].figma.value, rows[5].code.value], ['Light #111111', 'Light #222222']);
});

// a Figma variable the token check found under another heading is paired with its CSS variable, never listed twice.
test('parity: a variable the token check found but did not compare is one row with both names', async () => {
  const { parityRows } = await import('../lib/control-center-data.mjs');
  const rows = parityRows({ name: 'highlight',
    allTokens: [{ var: '--highlight-background', figma: null }, { var: '--highlight-text', figma: null }, { var: '--highlight-extra', figma: null }],
    check: { passVars: [], fail: [],
      skip: [{ token: 'highlight/background', cssVar: '--highlight-background', mode: 'Light', reason: 'declared outside :root (component-scoped) - not compared by this gate' }, { token: 'highlight/border', reason: 'no dedicated CSS var' }],
      pendingFigmaSync: [{ token: 'highlight/text/color', cssVar: '--highlight-text', mode: 'Light', consumerFigma: '#111111', css: '#222222' }] },
    checkedAt: '2026-10-06T07:00:00Z' });
  assert.deepEqual(rows.map((r) => [r.figma?.name ?? '-', r.code?.name ?? '-', r.status]), [
    ['highlight/background', '--highlight-background', 'paired'],
    ['highlight/text', '--highlight-text', 'differs'],
    ['-', '--highlight-extra', 'code'],
    ['highlight/border', '-', 'figma'],
  ]);
  assert.match(rows[0].why, /component-scoped/);
  assert.deepEqual([rows[1].figma.value, rows[1].code.value], ['Light #111111', 'Light #222222']);
});

test('parity, what goes inside: a slot or swap in an HTML and CSS system is the markup\'s content; the code\'s props as a list', async () => {
  const { parityRows } = await import('../lib/control-center-data.mjs');
  const props = { 'Main Content#1:0': { type: 'SLOT' }, 'Icon Content#2:0': { type: 'INSTANCE_SWAP' }, 'Badge#3:0': { type: 'BOOLEAN', defaultValue: false } };
  const html = parityRows({ name: 'panel', propsSnap: { panel: { properties: props } }, unbuilt: [{ label: 'Badge' }] });
  assert.deepEqual(html.map((r) => [r.figma?.name, r.code?.name ?? '-', r.status]), [['Main Content', 'its content', 'match'], ['Icon Content', 'its content', 'match'], ['Badge', '-', 'figma']], 'one not built stays only in Figma');
  // With code props (a list, as the API reader gives them): a slot is the children it takes, a swap needs a prop of its own.
  const jsx = parityRows({ name: 'panel', propsSnap: { panel: { properties: props } }, codeProps: [{ name: 'children' }, { name: 'Badge', default: 'false' }, { name: 'pressed', default: 'false' }] });
  assert.deepEqual(jsx.map((r) => [r.figma?.name ?? '-', r.code?.name ?? '-', r.status]), [['Main Content', 'children', 'match'], ['Icon Content', '-', 'figma'], ['Badge', 'Badge', 'match'], ['-', 'pressed', 'code']]);
});

test('a Figma slot the code holds in a part of its own is paired with that part, and Parity lists it', async () => {
  const { parityRows } = await import('../lib/control-center-data.mjs');
  const rows = parityRows({ name: 'modal', propsSnap: { modal: { properties: { 'Slot#1:0': { type: 'SLOT' } } } }, slotParts: [{ name: 'Slot', selector: '.modal-slot', slot: true }] });
  assert.deepEqual(rows.map((r) => [r.figma.name, r.code.name, r.status, r.slot]), [['Slot', '.modal-slot', 'match', true]]);
  const tpl = templateText();
  assert.doesNotMatch(tpl, /function slotsHTML\(c\)/, 'no line of slots under its name: Parity lists them');
});

test('import line and nesting: as a product writes the import, and the system\'s components it is built with', async () => {
  const { importOf, stylesheetImport, scriptUses } = await import('../lib/control-center-data.mjs');
  const { classesDrawn } = await import('../lib/built-from.mjs');
  // Its own functions in the system's script: named after it and naming its class, never one that only uses it inside
  // something else; exported when the script is a module.
  const script = "function showToast(msg) { const t = document.createElement('div'); t.className = 'toast'; }\nfunction showProgress() { el.classList.add('toast'); }\nfunction esc(s) { return s; }\nexport function createChip() { return '<span class=\"chip\"></span>'; }";
  assert.deepEqual(scriptUses({ text: script, cls: 'toast', name: 'toast' }), [{ name: 'showToast', args: 'msg', exported: false }]);
  assert.deepEqual(scriptUses({ text: script, cls: '.chip', name: 'chip' }), [{ name: 'createChip', args: '', exported: true }]);
  assert.deepEqual(scriptUses({ text: script, cls: 'badge', name: 'badge' }), []);
  // A system of CSS classes: a product imports its stylesheet, by the name the package's exports give it.
  assert.deepEqual(stylesheetImport({ file: 'packages/ui/src/theme.css', pkg: { name: '@acme/ds', dir: '.', exports: { './theme.css': './packages/ui/src/theme.css' } } }), { line: "@import '@acme/ds/theme.css';", from: '@acme/ds/theme.css', css: true });
  assert.equal(stylesheetImport({ file: 'src/theme.css', pkg: { name: '@acme/ds', dir: '.' } }).line, "@import '@acme/ds/src/theme.css';");
  assert.equal(stylesheetImport({ file: 'src/theme.css' }).line, "@import './src/theme.css';");
  assert.deepEqual(importOf({ tag: 'ModalBasic', syntax: 'vue', file: 'src/components/library/modals/Basic.vue' }), { line: "import ModalBasic from '@/components/library/modals/Basic.vue';", from: '@/components/library/modals/Basic.vue' });
  assert.equal(importOf({ tag: 'Chip', syntax: 'jsx', file: 'src/components/Chip.jsx', text: 'export function Chip() {}' }).line, "import { Chip } from '@/components/Chip';");
  assert.equal(importOf({ tag: 'Chip', syntax: 'jsx', file: 'packages/ui/src/Chip.tsx', text: 'export default function Chip() {}', pkg: { name: '@acme/ui', dir: 'packages/ui' } }).line, "import Chip from '@acme/ui/Chip';");
  assert.equal(importOf({ tag: 'Chip', syntax: 'jsx', file: 'lib/Chip.jsx', template: '~/ui/{path}' }).line, "import Chip from '~/ui/lib/Chip';");
  assert.equal(importOf({ tag: 'ds-chip', syntax: 'html', file: 'x.js' }), null, 'a custom element is used by its tag, not imported by name');
  const names = [{ name: 'buttonSecondary', cls: 'buttonSecondary' }, { name: 'buttonPrimary', cls: 'buttonPrimary' }, { name: 'modal', cls: 'modal-card' }, { name: 'modalHeader', cls: 'modal-card-header' }];
  assert.deepEqual(classesDrawn('<div class="modal-card"><div class="modal-card-header"></div><button class="buttonSecondary modal-close">x</button></div>', 'modal-card', names, 'modal'), ['buttonSecondary'], 'its own parts never count');
});

test('product pictures: a product\'s own picture first, its window from its code, a picture of the page otherwise', async () => {
  const { windowSize, productShots } = await import('../lib/product-shots.mjs');
  assert.deepEqual(windowSize('figma.showUI(__html__,{width:1e3,height:540,title:"Demo"})'), { w: 1000, h: 540 });
  assert.equal(windowSize('no window here'), null);
  const dir = tempDir('shots-');
  mkdirSync(join(dir, 'app', 'docs'), { recursive: true });
  writeFileSync(join(dir, 'app', 'ui.html'), '<!doctype html><button class="btn">Go</button>');
  writeFileSync(join(dir, 'app', 'docs', 'preview.png'), Buffer.from('89504e470d0a1a0a', 'hex'));
  const r = await productShots(dir, [{ key: 'A', page: 'app/ui.html' }], [{ name: 'button', cls: 'btn' }], { chromePath: '/nonexistent' });
  assert.equal(r.A.from, 'image');
  assert.match(r.A.shot, /^data:image\/png;base64,/);
});

test('a control the system lacks: the page draws its default (segmented control, tooltip, card), and says so on the overview and in the To do list', async () => {
  const { segmentedUi, fieldUi, standInGaps } = await import('../lib/control-center-data.mjs');
  const css = '.tabs{} .seg{} .radio{} .radio-input{} .radio-label{} .search{} .search-input{}';
  const tabs = { name: 'tabs', markup: '<div class="tabs"><button class="active">A</button><button>B</button></div>' };
  const seg = { name: 'segmentedControl', markup: '<div class="seg"><button class="selected">A</button><button>B</button></div>' };
  // The system's segmented control is the switch; its tabs only stand in, and give way to the page's default.
  assert.equal(segmentedUi([tabs, seg]).standIn, null);
  assert.equal(segmentedUi([tabs]).standIn, 'tabs');
  const gen = readFileSync(join(ENGINE, 'lib', 'control-center-gen.mjs'), 'utf8');
  assert.match(gen, /view\.ui = \{ segmented: null, tabs: null, field: null, button: null, card: null, iconButton: null, tip: null, overlay: null, gaps: \[\] \};/, 'the page\'s controls are the template\'s own, never the system\'s');
  assert.doesNotMatch(gen, /view\.ui = \{ segmented: seg && !seg\.standIn \? seg : null,/);
  assert.doesNotMatch(gen, /radioGroupUi|buttonsAsSegmentedUi/, 'no radio group or buttons stand in for a segmented control');
  assert.equal(fieldUi([{ name: 'search', markup: '<div class="search"><input type="search" class="search-input"></div>' }], css).standIn, 'search field');
  const gaps = standInGaps({ segmented: null, field: null, button: { cls: 'b' }, card: null, iconButton: { cls: 'x' }, tip: null });
  assert.deepEqual(gaps.map((g) => g.say), [
    'This system has no segmented control, so the page uses its default segmented control, drawn with its tokens.',
    'This system has no text field, so the page uses its default text field, drawn with its tokens.',
    'This system has no card, so the page uses its default card, with the tables\' border and corners.',
    'This system has no tooltip, so the page uses its default tooltip, drawn with its tokens.',
  ]);
  assert.deepEqual(standInGaps({ segmented: {}, field: {}, button: {}, card: {}, iconButton: {}, tip: {} }), [], 'a system with them all: no note');
  // In the page: the default switch, a named group of plain buttons in the page's own track.
  const tpl = templateText();
  const src = tpl.slice(tpl.indexOf('var SEG = DATA.ui'), tpl.indexOf('function segItems'));
  const esc = (x) => String(x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const doc = { addEventListener() {}, querySelectorAll: () => [] };
  const run = (ui) => new Function('DATA', 'esc', 'nudge', 'document', src + 'return { segHTML: segHTML, segSelect: segSelect, tipHTML: tipHTML };')({ ui }, esc, () => {}, doc);
  const d = run({});
  assert.equal(d.segHTML([{ v: 'a', label: 'A' }], 'Mode'), '<div aria-label="Mode" data-cc-seg class="cc-switch cc-switch--default" role="group"><button type="button" data-v="a">A</button></div>');   // marked, so its choice slides like every switch's
  // One segmented control on the page (the owner's, 7 December 2026): the choice outlined in the text colour, no fill.
  assert.match(tpl, /\.cc-switch--default > button:is\(\[aria-pressed="true"\], \.selected\)[^{]*\{ background: transparent; color: var\(--cc-text\); box-shadow: var\(--cc-chosen-ring\);/);
  assert.match(tpl, /--cc-chosen-ring: inset 0 0 0 var\(--cc-line-width, 1px\) var\(--cc-text\);/, 'the one outline every chosen thing wears: a segment, a tool on, a dropdown\'s option');
  assert.match(tpl, /\.cc-switch--default > button \{[^}]*height: calc\(var\(--cc-control-h\) - 2 \* var\(--cc-line-width, 1px\)\);/, 'each option as tall as a button inside its line, 40px in all, past 24px (WCAG 2.5.8)');
  assert.doesNotMatch(tpl, /segHTML\((?:[^;]*?)\)\s*\+\s*'<\/div>'\s*:\s*''|segHTML\(\[\{ v: '', label: 'Not in the code yet'[^;]*\]\);/, 'every switch on the page is named');
  const cls = new Set(), attrs = {};
  const el = { classList: { toggle: (k, on) => (on ? cls.add(k) : cls.delete(k)) }, getAttribute: (a) => attrs[a] ?? null, setAttribute: (a, v) => { attrs[a] = v; }, removeAttribute: (a) => { delete attrs[a]; }, querySelector: () => null, dataset: {} };
  d.segSelect(el, true);
  assert.deepEqual([[...cls], attrs['aria-pressed']], [['selected'], 'true']);
  // An option the system's script made a radio says checked, never pressed (WCAG 4.1.2: a radio cannot be pressed).
  attrs.role = 'radio';
  d.segSelect(el, false);
  assert.deepEqual([attrs['aria-pressed'], attrs['aria-checked']], [undefined, 'false']);
  attrs.role = 'tab';
  d.segSelect(el, true);
  assert.equal(attrs['aria-selected'], 'true');
  // The system's own control, when it has one: its markup and its selected look.
  const s = run({ segmented: segmentedUi([seg]) });
  assert.match(s.segHTML([{ v: 'a', label: 'A' }], 'Mode'), /^<div aria-label="Mode" data-cc-seg class="seg"><button type="button" data-v="a">A<\/button><\/div>$/);
  // The tip: the system's own trigger, else the page's default one, its words in a bubble the trigger describes.
  assert.equal(d.tipHTML('Counted so', 'How X is counted'), '<span class="cc-tip"><button type="button" class="cc-btn cc-btn--info" aria-label="How X is counted" aria-describedby="cc-tip-1">?</button><span class="cc-tip-bubble" role="tooltip" id="cc-tip-1">Counted so</span></span>');
  assert.equal(run({ tip: { markup: '<button class="info" data-tip="{tip}" aria-label="{name}"></button>' } }).tipHTML('A & B', 'N'), '<button class="info" data-tip="A &amp; B" aria-label="N"></button>');
  assert.match(tpl, /\.cc-tip:hover > \.cc-tip-bubble, \.cc-tip:focus-within > \.cc-tip-bubble \{ visibility: visible; \}/);
  assert.match(tpl, /if \(e\.key === 'Escape'\)[^\n]*is-dismissed/, 'Escape closes it (WCAG 1.4.13)');
  // The overview's cards: the tables' border, corners and shadow on the page's own cards, never taken away by a reset.
  assert.match(tpl, /\.cc-card\.cc-card--own \{ border: var\(--cc-line\); border-radius: var\(--cc-radius\); box-shadow: var\(--cc-shadow\); background: var\(--cc-bg\);/);
  assert.match(tpl, /\.pg-par-card \{ border: var\(--cc-line\); border-radius: var\(--cc-radius\); box-shadow: var\(--cc-shadow\);/);
  assert.doesNotMatch(tpl, /DATA\.ui\.gaps\) \|\| \[\]\)\.forEach\(function \(g\) \{ TODO\.push/, 'a control the page draws itself is the template\'s, never a task for the system');
  // A control the page draws itself is no task and no note on the overview.
  assert.doesNotMatch(tpl, /Stand-ins on this page/);
  assert.match(tpl, /area: t\.area \|\| \(comp \? 'Parity' : 'Control center'\)/);
  assert.match(tpl, /var TODO_KINDS = \[[^\]]*'Accessibility', 'Control center'\];/);
});

test('usage on every component, from Figma, the code or the authored contract', async () => {
  const { guidanceView } = await import('../lib/control-center-data.mjs');
  const g = guidanceView({ description: 'A filter.\nWhen to use: to narrow a list.\nWhen not to use:\n- for navigation\n- for one choice', annotations: ['Role: button', 'Limitations: no icon on the right'], authored: { mistakes: 'Using it as a tag' } });
  assert.deepEqual(g.sections.map((x) => [x.key, x.text, x.from]), [
    ['whenToUse', ['to narrow a list.'], 'Figma'], ['whenNotToUse', ['for navigation', 'for one choice'], 'Figma'],
    ['mistakes', ['Using it as a tag'], 'contract.authored.json'], ['limitations', ['no icon on the right'], 'Figma']]);
  assert.deepEqual(guidanceView({ description: 'A filter.' }).missing, ['whenToUse', 'whenNotToUse', 'mistakes', 'limitations']);
  // What the products get wrong with it fills Common mistakes when the team wrote none; the team's own words win.
  const seen = guidanceView({ description: 'A filter.', seen: ['In a product, .x is placed on top of it (app.css).'] }).sections.find((x) => x.key === 'mistakes');
  assert.deepEqual([seen.text, seen.from], [['In a product, .x is placed on top of it (app.css).'], "the products' code, as the last audit found it"]);
  assert.deepEqual(guidanceView({ authored: { mistakes: 'Using it as a tag' }, seen: ['x'] }).sections.find((x) => x.key === 'mistakes').text, ['Using it as a tag']);
  assert.deepEqual(guidanceView({ note: 'Avoid: two in one row' }).sections[1].from, 'the code');
  // The page's own colours are the template's, the same on every system (the owner's, 1 December 2026): nothing of the
  // system's tokens is measured as the page's text, so the build writes no contrast of its own for the check.
  assert.doesNotMatch(readFileSync(join(ENGINE, 'lib', 'control-center-gen.mjs'), 'utf8'), /cc-contrast/);
});

test('built with: said in its Parts, each component the overview\'s card with its preview, linked to its page', () => {
  const tpl = templateText();
  assert.match(tpl, /\['parts', 'Parts'\], \['used', 'Products'\], \['protos', 'Prototypes'\]/, 'its parts an area, what it is built with no area of its own');
  assert.match(tpl, /var AREA_MOVED = \{ decisions: 'log', built: 'parts', products: 'rules' \};/, 'an old address to Built with opens its Parts, one to Products its Rules, one to Decisions its Activity');
  assert.match(tpl, /'<h3 class="pg-usedin-title">Also uses<\/h3>' \+ builtWithHTML\(c\)/, 'what it is built with, under Also uses in its Parts');
  // Used in is the Products page's own grid (the owner's, 13 December 2026): a product a tile, never a card of its own.
  assert.match(tpl, /'<div class="cc-card-grid cc-cgrid cc-prod-grid pg-usedin-prods" aria-label="In the products">'/);
  assert.match(tpl, /return cgridItemHTML\(\{ href: href, cls: 'cc-prod-card'/);
  assert.match(tpl, /stage: shot \? shotHTML\(shot, ''\) : NO_PICTURE,/, 'a product with no picture has a mark, never an empty tile');
  assert.doesNotMatch(tpl, /No preview yet/, 'never a promise of a picture that may not come');
  assert.match(tpl, /function productsView\(sec, LIST, comp\) \{/, 'the Products page\'s view, one implementation');
  assert.match(tpl, /productsView\(ua, usedProducts\(c\), c\.name\)/, 'a component\'s Products area is that view, grid and table');
  // Each is a tile of the component grid (cgridItemHTML), plain tiles under one line, never cards (the owner, 11 December 2026).
  const src = tpl.slice(tpl.indexOf('function tileOf'), tpl.indexOf('function builtThumbs'));
  const tile = (o) => '<tile href="' + o.href + '" cls="' + o.cls + '" stage="' + o.stageCls + o.stageAttrs + '">' + o.name + '</tile>';
  const built = new Function('cgridItemHTML', 'esc', 'cid', 'COMPONENTS', src + 'return builtWithHTML;')(tile, (x) => String(x), (n) => 'c-' + n, [{ name: 'buttonPrimary' }, { name: 'buttonSecondary' }]);
  const html = built({ uses: ['buttonPrimary', 'buttonSecondary'] });
  assert.equal(html, '<div class="cc-card-grid cc-cgrid"><tile href="#c-buttonPrimary" cls="cc-card" stage="cc-thumb aria-hidden="true" data-thumb="buttonPrimary"">buttonPrimary</tile><tile href="#c-buttonSecondary" cls="cc-card" stage="cc-thumb aria-hidden="true" data-thumb="buttonSecondary"">buttonSecondary</tile></div>', 'the component grid\'s own tiles, each with its drawing and its name, linked to its page');
  // One with no page here is named, never a tile that opens nothing, and a list that may be short says so.
  assert.equal(built({ uses: ['far'], usesUnread: 'why' }), '<p class="pg-par-sum"><code class="cc-name">far</code>, which has no page here.</p><p class="pg-par-sum">This list may be short: why.</p>');
  assert.doesNotMatch(tpl.slice(tpl.indexOf('function importHTML'), tpl.indexOf('function builtWithHTML')), /pg-usage-label">Built with/, 'no longer a row of buttons under the import line');
  assert.match(tpl, /if \(!sec\.querySelector\('\.pg-area\[data-area="' \+ v \+ '"\]'\)\) v = 'play';/, 'a component without it opens on the playground');
});

test('the playground and the preview stay linked: a part\'s state set on the part, a product\'s selector ignored, a label edit changes only its words', async () => {
  const { optionEffect, ownSelector, realizedControls } = await import('../lib/control-center-data.mjs');
  assert.deepEqual(optionEffect('.radioButton', '.radioButton-input:checked'), { add: [], attrs: { checked: '' }, target: '.radioButton-input' });
  assert.deepEqual(optionEffect('.badge', '.badge.high'), { add: ['high'], attrs: {} });
  assert.equal(ownSelector('radioButton', '.step-item.done'), false);
  assert.equal(ownSelector('radioButton', '.radioButton-input:checked'), true);
  // A contract mapping State to a product's own markup (.step-item) is not the component's: Selected falls back to its
  // own :checked rule, and an option the code does not build is offered as not built, never drawn with another's look.
  const r = realizedControls({ name: 'radioButton', cls: 'radioButton',
    defs: { State: { type: 'VARIANT', defaultValue: 'Default', variantOptions: ['Default', 'Selected', 'Unselected'] } },
    propertyMap: { State: { Default: '.step-item', Selected: '.step-item.done', Unselected: '.step-item.unavailable' } },
    cssText: '.radioButton { display: flex } .radioButton-input:checked + .radioButton-circle { border-color: red }' });
  assert.deepEqual(r.controls[0].options, [{ label: 'Default' }, { label: 'Selected', add: [], attrs: { checked: '' }, target: '.radioButton-input' }, { label: 'Unselected', unbuilt: true }]);
  const tpl = templateText();
  assert.match(tpl, /if \(!field\.value \|\| !leaf \|\| !cur \|\| !cur\.isConnected \|\| !deepHolds\(cur, leaf\)\) \{ refresh\(\); return; \}/, 'a label edit writes into its part, the rest as it is');
  assert.match(tpl, /o\.unbuilt \? 'Figma has this option, but the code does not build it yet'/);
});

test('links and changelog: Figma, the code and the team\'s pages; each commit that changed the component, by its release and pull request', async () => {
  const { normalizeRepo, commitUrl, prUrl, fileUrl, changelogs } = await import('../lib/component-changelog.mjs');
  assert.equal(normalizeRepo('git+https://github.com/o/r.git'), 'https://github.com/o/r');
  assert.equal(normalizeRepo('git@gitlab.example.com:team/ds.git'), 'https://gitlab.example.com/team/ds');
  assert.equal(fileUrl('https://github.com/o/r', 'main', 'src/theme.css', 12), 'https://github.com/o/r/blob/main/src/theme.css#L12');
  assert.equal(commitUrl('https://gitlab.example.com/team/ds', 'abc'), 'https://gitlab.example.com/team/ds/-/commit/abc');
  assert.equal(prUrl('https://github.com/o/r', '7'), 'https://github.com/o/r/pull/7');
  // A small repository: a commit on the badge's rule, released as v1.0.0, then one on another rule, then a pull request
  // that changes the badge again; a commit that did not touch the badge is never in its changelog.
  const dir = tempDir('changelog-');
  const git = (...a) => spawnSync('git', a, { cwd: dir, encoding: 'utf8' });
  git('init', '-q', '-b', 'main'); git('config', 'user.email', 't@t'); git('config', 'user.name', 't');
  const css = (s) => writeFileSync(join(dir, 'theme.css'), s);
  css('.badge { color: red; }\n.chip { color: blue; }\n'); git('add', '.'); git('commit', '-qm', 'Badge and chip'); git('tag', 'v1.0.0');
  css('.badge { color: red; }\n.chip { color: green; }\n'); git('commit', '-qam', 'Chip colour');
  git('checkout', '-qb', 'feature'); css('.badge { color: maroon; }\n.chip { color: green; }\n'); git('commit', '-qam', 'Badge colour');
  git('checkout', '-q', 'main'); git('merge', '-q', '--no-ff', 'feature', '-m', 'Merge pull request #4 from o/feature');
  const logs = changelogs(dir, [{ name: 'badge', files: ['theme.css'], pattern: '\\.badge[^a-zA-Z0-9_-]' }]);
  assert.deepEqual(logs.badge.map((r) => [r.subject, r.release, r.pr]), [['Badge colour', null, '4'], ['Badge and chip', 'v1.0.0', null]]);
  const tpl = templateText();
  assert.match(tpl, /\['log', 'Activity'\]/, 'the area is called Activity, as the page is, its address history');
  assert.match(tpl, /'<div class="pg-head"><h2>' \+ esc\(c\.name\) \+ '<\/h2>' \+ headLinksHTML\(c\.links\)/, 'its links at the top right, beside its name');
  assert.doesNotMatch(tpl, /<dt>Code last changed<\/dt>/, 'the dates live in the changelog, not the documentation');
  // Changelog: every component's changes by release, newest version first, dated by its tag; one row per ticket (the
  // team's unit of work) with the components its commits touched, each commit a line; a commit for no ticket on its own.
  assert.match(tpl, /navLink\('history'\)/, 'called History again, at its address');
  assert.match(tpl, /\{ id: 'history', label: 'activity', area: 'audit'/, 'Activity, among the pages of Governance');
  assert.match(tpl, /\{ id: 'decisions', label: 'decisions', area: 'audit', menu: false/, 'its decisions are in it: no page of their own in the menu');
  assert.doesNotMatch(tpl, /Download for (Excel|Claude)|data-il-export/, 'the Documentation page has no downloads');
  assert.match(tpl, /var logHead = \['Date', 'Source', 'Action', 'Affects', 'Author'\]\.map/, 'when, where it comes from, what was done, what it affects, then who did it, each column named: what it says is in its panel');
  assert.match(tpl, /var LOG_SORT = \{ 'Date': [^}]+\}, 'Source': [^}]+\}, 'Action': [^}]+\}, 'Author': [^}]+\} \};/, 'the columns rows of one moment share are the ones that sort, never Affects');
  assert.match(tpl, /aria-sort="' \+ \(name === 'Date' \? 'descending' : 'none'\)/, 'newest first as the page opens, and the head says which column it is sorted by');
  assert.match(tpl, /var RLOG = DATA\.releaseLog \|\| \[\];/, 'everything the developers did, not only what changed a component');
  assert.match(tpl, /quiet\('The whole system'\)/, 'a change to no component is the whole system\'s');
  // A component's History is the History page's own table, filtered to the changes that affect it.
  assert.match(tpl, /function historyTable\(wn, only, before\) \{/, 'one builder for the page and a component\'s area');
  assert.match(tpl, /if \(!historyTable\(box, c\.name, box\.firstChild\)\)/, 'a component\'s own History is that table, filtered to it');
  assert.match(tpl, /var shippedIn = function \(rel\) \{ return rel && rel\.k \? line\(releaseTag\(/, 'each commit says the release it shipped in, as a tag under the day it was made, the one tag every page draws a release with');
  assert.match(tpl, /return '<td class="cc-log-when">' \+ line\(esc\(s\.slice\(0, 10\)\)\) \+ tag \+ '<\/td>';/, 'the tag sits in the Date cell, the column that already answers when');
  assert.doesNotMatch(tpl, /Not released yet/, 'a commit not released yet says nothing of it');
  // A Width frame runs the system's own scripts and lets a selection move, as the live preview does.
  assert.match(tpl, /querySelectorAll\('script\[data-system-script\]'\)/);
  assert.match(tpl, /selectionMoves\(st\);/);
});

test('status and coverage: only what the team said (Figma, the code, the authored contract), on the card and under the name; the overview counts them and says what each group holds', async () => {
  const { statusView, coverageOf } = await import('../lib/control-center-data.mjs');
  assert.deepEqual(statusView({ description: 'A chip.\nStatus: beta' }), { status: 'Beta', kind: 'beta', from: 'Figma' });
  assert.deepEqual(statusView({ annotations: ['Maturity: Stable'] }), { status: 'Stable', kind: 'stable', from: 'Figma' });
  assert.deepEqual(statusView({ text: '/** @deprecated use Tag */' }), { status: 'Deprecated', kind: 'deprecated', from: 'the code' });
  assert.deepEqual(statusView({ authored: 'experimental' }), { status: 'Experimental', kind: 'beta', from: 'contract.authored.json' });
  assert.equal(statusView({ description: 'A chip used for status pills.' }), null, 'never guessed from words that only mention it');
  assert.deepEqual(coverageOf({ total: {}, '/repo/src/components/Chip.jsx': { lines: { pct: 87.5 } } }, 'src/components/Chip.jsx'), { lines: 87.5 });
  assert.equal(coverageOf({ total: {} }, 'src/components/Chip.jsx'), null);
  const tpl = templateText();
  assert.match(tpl, /card\(cGrid, cid\(c\.name\), 'Components', c\.name, about\(c\), '', c\.status, '', rowCells\(c\)\)/);
  assert.match(tpl, /Tests cover ' \+ esc\(String\(Math\.round\(c\.coverage\.lines\)\)\) \+ '% of its lines/);
  assert.match(tpl, /group\('Foundations', GROUPS\.foundations \|\| /);
  assert.doesNotMatch(tpl, /'Status: ' \+ kinds|Usage written: |Open the To do list/, 'the overview counts nothing of its own');
  assert.match(tpl, /<div class="pg-stage-bar pg-stage-bar--tools" role="toolbar" aria-orientation="vertical"[^>]*><div class="pg-stage-mode pg-stage-size"><\/div><div class="pg-stage-tools"><\/div><\/div>' \+/, 'one column of tools down the stage\'s left: the size, then the tools');
  // A preview's sizing with two modes or more: the stage's flyout, a menu of radios (the owner's, 8 December 2026).
  assert.match(tpl, /if \(axis\.values\.length < 2\) \{[^\n]*none\.hidden = true;[^\n]*\n\s*return flyControl\(axis, scope, onChange\);/);
  assert.match(tpl, /role="menu"/); assert.match(tpl, /'menuitem' : 'menuitemradio'|menuitemradio/);
  assert.match(tpl, /<div class="pg-stage-corner pg-stage-corner--play"><div class="pg-actions"><\/div><\/div><div class="pg-stage-corner pg-stage-corner--mode"><div class="pg-stage-mode"><\/div><\/div>/, 'what only some components have in the corners: Play at the top right, the colour mode at the bottom left (the owner\'s, 8 December 2026)');
  assert.match(tpl, /<div class="pg-props-head"><span>Property<\/span><span>Value<\/span><\/div>/);
  assert.match(tpl, /<div class="pg-vpick"><button type="button" class="cc-select-trigger pg-vpick-btn" aria-haspopup="true" aria-expanded="false"><span class="cc-dd-label">Variant<\/span><span class="cc-dd-value"><\/span>' \+ listMark\(\) \+ '<\/button><div class="cc-select-list pg-vlist" role="group" aria-label="Variants" hidden><\/div><\/div>/, 'Select variant alone, its list under it');
  assert.match(tpl, /\.pg-preview-col > :is\(\.pg-wsize, \.pg-anat-dim, \.pg-stage-bar, \.pg-stage-corner, \.pg-zoom\)'\)/, 'every button on the stage takes the stage\'s own colour mode (the owner\'s, 8 December 2026)');
  assert.match(tpl, /\.pg-stage-corner\[data-cc-scheme="dark"\], \.pg-zoom\[data-cc-scheme="dark"\]/, 'and its dark values');
  assert.match(tpl, /\.pg-preview > \*, \.pg-frame-stage > \* \{ max-width: 100%; \}/, 'at a width chosen the component has the room the live stage gives it: a handle grabbed never narrows it (the owner\'s, 8 December 2026)');
  assert.match(tpl, /<body style="margin:0;padding:0">/, 'the system\'s own body padding takes no room in the frame');
  assert.match(tpl, /\.pg-stage-mode \.cc-mode-label \{ position: absolute; width: 1px/, 'no visible label on the switches inside the playground');
  assert.match(tpl, /'<div class="pg-areas-scroll">' \+ tabsHTML\(|<div class="pg-areas-scroll">' \+ tabsHTML\(/, 'the areas are tabs');
  // Five tabs, each the areas of one kind, named as the menu's areas, a tab with a list being the same tab (the owner's,
  // 12 December 2026): its list in the page's one menu, never a control of its own.
  assert.match(tpl, /var AREA_GROUPS = \[\['play', 'Playground', \['play', 'variants'\]\], \['audit', 'Audit', \['parity', 'rules', 'a11y', 'docs'\]\], \['build', 'Build', \['deps', 'parts', 'motion', 'api'\]\], \['activity', 'Activity', \['log'\]\], \['adoption', 'Adoption', \['used', 'protos', 'requests'\]\]\];/);
  assert.match(tpl, /tabsHTML\(areaTabs\(AREAS\.filter\(/, 'the row is the groups, drawn by the one tabs control');
  assert.match(tpl, /if \(list\.length === 1\) return \{ v: list\[0\]\.v, label: g\[1\]/, 'a list of one is a plain tab');
  assert.match(tpl, /one: list\[0\]\.label === g\[1\] \? '' : list\[0\]\.label/, 'its area said after its name once chosen ("Adoption Products")');
  assert.match(tpl, /if \(one\) one\.innerHTML = v \?/, 'only when chosen');
  assert.match(tpl, /m\.className = 'cc-select-list cc-menu cc-tab-menu'; m\.setAttribute\('role', 'menu'\)/, 'the list is the page\'s one menu');
  // One filled arrow on every control that opens a list to choose from, turned up while open; a filter keeps its own
  // mark (the owner's, 12 December 2026).
  assert.match(tpl, /var DD_MARK = '<svg class="cc-dd-mark cc-dd-arrow"/);
  assert.match(tpl, /if \(arrow\) arrow\.insertAdjacentHTML\('beforebegin', stateMark\(x\)\)/, 'the arrow last, after the dot');
  // No props to set shows the props' own controls, never the box an empty product list shows (the owner's, 12 December 2026).
  assert.match(tpl, /emptyHTML\('props', 'No props to set', /);
  assert.match(tpl, /emptyHTML\('props', 'No props to set yet', /);
  assert.match(tpl, /var FILTER_MARK = '<svg class="cc-dd-mark" [^']*M2\.5 4\.5h11M4\.5 8h7M6\.5 11\.5h3/, 'a filter is a filter');
  assert.match(tpl, /function listMark\(\) \{ return DD_MARK; \}/);
  assert.match(tpl, /<span class="cc-tab-pick"><\/span>' \+ DD_MARK;/);
  assert.match(tpl, /\[aria-expanded="true"\] > \.cc-dd-arrow \{ transform: rotate\(180deg\); \}/);
  assert.match(tpl, /pick\.innerHTML = on && on\.label !== tab\.getAttribute\('data-name'\)/, 'the area chosen after the tab\'s name, never its own name twice');
  assert.match(tpl, /\.cc-tab-name:has\(\+ \.cc-tab-pick:not\(:empty\)\) \{ color: var\(--cc-muted\); \}\n\.cc-tab-pick \{ margin-left: var\(--cc-space-s\); color: var\(--cc-text\); \}/, 'said as a filter chip says its choice');
  assert.match(tpl, /areaState\(tab, on \? on\.state : worstState\(l\)\);/, 'a tab\'s dot: the chosen area\'s own, else the worst of its areas');
  assert.match(tpl, /\.cc-tab\.is-on::after \{ content: ''; position: absolute; left: 0; right: 0; bottom: 0; height: 2px; border-radius: var\(--cc-radius-pill\); background: var\(--cc-text\);/, 'the page\'s own tabs mark the chosen one with a line, in the system\'s colour');
  assert.doesNotMatch(tpl, /if \(inspecting && WIDTH !== 'fit'\) showWidth\('fit'\);/, 'Inspect keeps the width set, so Resize and Inspect work together');
  assert.match(tpl, /function wTarget\(\) \{ if \(inspecting\) return/, 'inspecting, the width handles sit on the anatomy');
  assert.match(tpl, /function tokenCard\(head, rows, cols\)/, 'colours, spacing and radii are lists in cards, the group as the head');
  assert.doesNotMatch(tpl, /Each swatch is the CSS variable itself/, 'no line under the colours title');
  assert.match(tpl, /a\.scoped && a\.attr === 'data-size'; \}, function \(a\) \{ return a\.scoped && a\.attr !== 'data-size'/, 'the sizing mode top left, the colour mode bottom right, inside the playground');
  assert.match(tpl, /\.cc-thumb-live \{[^}]*align-self: center/, 'a card preview is centred whatever its own rule says');
  // A card's picture holds the whole component: what it draws is measured (a modal's buttons past its panel), a
  // component squeezed out of its own box is drawn as wide as its content, and its own animation never holds it.
  const fit = tpl.slice(tpl.indexOf('function fitThumb('), tpl.indexOf('// The To do page'));
  assert.match(fit, /k\.style\.animation = 'none'/);
  assert.match(fit, /var over = k\.scrollWidth - k\.clientWidth; if \(over > 1\)/);
  assert.match(fit, /for \(var i = 0; i < e\.children\.length; i\+\+\) drawn\(e\.children\[i\]\)/);
  assert.match(fit, /'translate\(' \+ tx\.toFixed\(1\) \+ 'px, ' \+ ty\.toFixed\(1\) \+ 'px\) scale\('/);
  // On a phone every grid of cards is two side by side: the overview, the icons, Used in.
  const phone = tpl.slice(tpl.indexOf('@media (max-width: 480px)'), tpl.indexOf('/* Each overview link is'));
  assert.match(phone, /\.cc-card-grid\.pg-usedin, \.cc-main \.cc-icon-grid \{ grid-template-columns: repeat\(2, minmax\(0, 1fr\)\); \}/);
  // A token's value is never cut or broken inside a word; narrow token cards size their columns by what they hold.
  assert.match(tpl, /\.pg-inspect\.cc-token-card td\.cc-token-value \{ overflow-wrap: normal; \}/);
  assert.match(tpl, /@container \(max-width: 560px\) \{\s*\.pg-inspect\.cc-token-card :is\(td, th\) \{ padding-left: var\(--cc-space-s\)/, 'narrow cards: tighter cells, never a sideways scroll');
  // On a phone a card's line under its name starts where the name does.
  assert.match(phone, /\.cc-card-grid \.cc-card > h3 \{[^}]*padding: var\(--cc-space-s\) var\(--cc-space-m\); \}\s*\.cc-card-grid \.cc-card > h3 \+ p \{ padding: 0 var\(--cc-space-m\)/);
  // The Status page keeps its title at the top as every page does, its filter and counts under it; the head rows under them.
  assert.doesNotMatch(tpl, /#status > h2 \{ position: static; \}/);
  assert.match(tpl, /\.pg-areas, \.cc-section:not\(\.pg-card-section\) > h2, \.cc-size-switch, \.cc-todo-head \{ position: sticky;/);
  assert.match(tpl, /function todoHeadHeight\(\) \{ if \(route\.last !== undefined\) underTitle\(document\.getElementById\('status'\)\); \}/, 'measured once the router runs, never while the pages are first built');
  // Every table's head sticks under what sticks at the top of its page, a card's head first: one measure for every page.
  assert.match(tpl, /function stickHeight\(sec\) \{[\s\S]*?setProperty\('--pg-areas-h'[\s\S]*?setProperty\('--pg-card-head-h'/);
  assert.match(tpl, /\.pg-inspect \{ border: var\(--cc-line\); border-radius: var\(--cc-radius\); overflow: clip;/, 'a card clips, so its head can stick');
  assert.match(tpl, /:is\(\.pg-inspect-head, \.pg-code-head\) \{ position: sticky; top: calc\(var\(--cc-sticky-top, 0px\) \+ var\(--pg-areas-h, 0px\)\);/, 'a card\'s head and the code\'s stay in view');
});

test('what uses each token: in a component\'s own rules, or through another token, nearest first', async () => {
  const { tokenUses, variantOf } = await import('../lib/control-center-data.mjs');
  const u = tokenUses(':root { --n100: #000; --btn-bg: var(--n100); --x: var(--btn-bg) } [data-theme="dark"] { --btn-bg: var(--n900) } .btn { background: var(--btn-bg); padding: var(--pad) } .chip { color: var(--n100) }', [{ name: 'button', cls: 'btn' }, { name: 'chip', cls: 'chip' }, { name: 'tip', cls: '#tt' }]);
  assert.deepEqual(u['--n100'], { direct: ['chip'], via: [{ name: 'button', through: '--btn-bg' }] });
  assert.deepEqual(u['--n900'], { direct: [], via: [{ name: 'button', through: '--btn-bg' }] }, 'a value in another mode counts too');
  assert.equal(u['--x'], undefined, 'a token nothing uses is not listed');
  assert.deepEqual([variantOf('Size=L, State=Default'), variantOf('notes'), variantOf(null)], [{ Size: 'L', State: 'Default' }, null, null]);
});

test('Figma images of each variant: the reference folder first, never the network without a token', async () => {
  const { figmaVariantImages } = await import('../lib/visual-diff.mjs');
  const dir = tempDir('figma-variants-');
  try {
    mkdirSync(join(dir, 'refs', 'components', 'chip'), { recursive: true });
    writeFileSync(join(dir, 'refs', 'components', 'chip', 'Size=L.png'), 'x');
    writeFileSync(join(dir, 'refs', 'components', 'chip.png'), 'x');
    const r = await figmaVariantImages(dir, { visualRefs: 'refs' }, 'chip', { token: null });
    assert.deepEqual(r.images.map((i) => i.variant), [null, 'Size=L'], 'its default first, then each variant');
    let called = false;
    const none = await figmaVariantImages(dir, { visualRefs: 'refs', figmaFileKey: 'K' }, 'tag', { nodeId: '1:2', token: null, fetchImpl: () => { called = true; } });
    assert.deepEqual([none.images, called, /FIGMA_TOKEN/.test(none.why)], [[], false, true]);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('a text prop comes right after the boolean that shows it; the rest keep Figma\'s order and nothing is dropped', () => {
  const tpl = templateText();
  const src = /  function showsText\(b, t\) \{[\s\S]*?\n  \}\n/.exec(tpl)[0] + /  function showFirst\(list, propOf\) \{[\s\S]*?\n  \}\n/.exec(tpl)[0];
  const showFirst = new Function(`${src}; return showFirst;`)();
  const order = (props) => showFirst(props, (p) => p).map((p) => p.label).join(' | ');
  assert.equal(order([{ label: 'State', type: 'VARIANT' }, { label: 'Text Content', type: 'TEXT', part: '.t' }, { label: 'Show Text', type: 'BOOLEAN', part: '.t' }, { label: 'Show Divider', type: 'BOOLEAN' }]), 'State | Show Text | Text Content | Show Divider');
  assert.equal(order([{ label: 'label-content', type: 'TEXT', part: 'span, [class*="label"]' }, { label: 'show-icon', type: 'BOOLEAN', part: 'svg' }, { label: 'show-label', type: 'BOOLEAN', part: 'span' }]), 'show-icon | show-label | label-content', 'matched by name when the parts are written differently');
  assert.equal(order([{ label: 'Value Content', type: 'TEXT' }, { label: 'Show Value', type: 'BOOLEAN' }, { label: 'Label', type: 'TEXT' }]), 'Show Value | Value Content | Label', 'a text no boolean shows stays where it is');
});

test('no box on the page takes the system\'s card look: its lines, corners and shadow are the template\'s own', async () => {
  const data = await import('../lib/control-center-data.mjs');
  const css = '.card-title { color: red } .card { display: flex; border: var(--general-thickness) solid var(--card-border); border-radius: var(--radii-card); box-shadow: var(--card-shadow); }';
  const r = data.chromeRoles({ themeCss: css, card: { cls: 'card' } }).roles;
  assert.deepEqual([r.border, r['line-width'], r.radius, r['radius-l'], r.shadow], [undefined, undefined, undefined, undefined, undefined], 'the system\'s card is never the page\'s look (the owner\'s, 1 December 2026)');
  assert.equal(data.cardLook, undefined, 'nothing reads the card\'s look any more');
});

test('Do and Don\'t: pictures in the references, each named for its caption, do\'s first; a variant image can say its scale', async () => {
  const { exampleImages, figmaVariantImages } = await import('../lib/visual-diff.mjs');
  const dir = tempDir('figma-examples-');
  try {
    for (const [kind, f] of [['dont', '2 Two buttons.png'], ['do', '1 One button.png'], ['do', 'notes.txt']]) { mkdirSync(join(dir, 'refs', 'components', 'button', kind), { recursive: true }); writeFileSync(join(dir, 'refs', 'components', 'button', kind, f), 'x'); }
    const ex = await exampleImages(dir, { visualRefs: 'refs' }, 'button', { token: null });
    assert.deepEqual(ex.map((e) => [e.kind, e.caption]), [['do', 'One button'], ['dont', 'Two buttons']]);
    writeFileSync(join(dir, 'refs', 'components', 'button', 'State=Hover@1x.png'), 'x');
    const r = await figmaVariantImages(dir, { visualRefs: 'refs' }, 'button', { token: null });
    assert.deepEqual(r.images.map((i) => [i.variant, i.scale]), [['State=Hover', 1]]);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('in the browser: with a width chosen, a link to another component opens it', { timeout: budget(300000) }, async (t) => {
  const { findChrome, launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED } = await import('../lib/cdp.mjs');
  const chromePath = findChrome({ playwright: true });
  if (!chromePath || typeof WebSocket === 'undefined') { t.skip('no Chrome'); return; }
  const dir = fixtureProject(join(ENGINE, 'test', 'fixtures', 'tidepool-figma'), 'tp-nav-');
  const ref = join(ENGINE, 'test', 'skill-evals', 'build-reference');
  for (const p of ['src/styles/tokens.css', 'src/components/chip.css', 'src/components/Chip.jsx', 'src/components/button.css', 'src/components/Button.jsx']) { mkdirSync(dirname(join(dir, p)), { recursive: true }); writeFileSync(join(dir, p), readFileSync(join(ref, p))); }
  spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center', '--no-a11y-bake'], { cwd: dir, encoding: 'utf8' });
  const c = await launchChrome(chromePath);
  try {
    const { send, on, close } = await connectCDP(c.wsUrl);
    const errors = []; on('Runtime.exceptionThrown', (p) => errors.push(p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text));
    const { sessionId } = await openPage(send, `file://${join(dir, '.design-system-engine-out/control-center/index.html')}#c-chip`);
    await waitForTrue(send, sessionId, FILE_PAGE_LOADED);
    const run = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true }, sessionId)).result.value;
    await new Promise((r) => setTimeout(r, 300));
    await run(`(() => { const h = location.hash.replace(/([?&])width=[^&]*&?/, '$1').replace(/[?&]$/, ''); location.hash = h + (h.includes('?') ? '&' : '?') + 'width=desktop'; })()`); await new Promise((r) => setTimeout(r, 300));
    await run(`document.querySelector('.cc-nav a[href="#c-button"]').click()`);
    // The component's own part is a file read on the click, and the page says it is loading until then: waited for, not timed.
    const shown = `[...document.querySelectorAll('main > section')].filter((s) => !s.hidden).map((s) => s.id).join()`;
    await waitForTrue(send, sessionId, `${shown} === 'c-button' && !!document.querySelector('#c-button .pg-frame iframe')?.contentDocument?.querySelector('.pg-frame-stage')`, { attempts: 400, intervalMs: 50, tolerateErrors: true });
    assert.equal(await run(shown), 'c-button', errors.join('\n'));
    assert.match(await run(`location.hash`), /^#c-button(\?width=desktop)?$/, 'no test text leaks into the address');
    assert.equal(await run(`!!document.querySelector('#c-button .pg-frame iframe') && document.querySelector('#c-button .pg-frame iframe').contentDocument.querySelector('.pg-frame-stage') !== null`), true, 'drawn at the width chosen');
    // The accessibility check's part of the measuring page draws only the components it names.
    const part = await openPage(send, `file://${join(dir, '.design-system-engine-out/control-center/index.html')}?all&only=chip`);
    await waitForTrue(send, part.sessionId, FILE_PAGE_LOADED);
    await new Promise((r) => setTimeout(r, 300));
    assert.equal((await send('Runtime.evaluate', { expression: `[...document.querySelectorAll('main > section.pg-card-section')].map((s) => s.id).join()`, returnByValue: true }, part.sessionId)).result.value, 'c-chip');
    assert.deepEqual(errors, []);
    close();
  } finally { c.kill(); }
});

test('a Tokens page as Figma keeps them: collections, a tree of groups, the collection\'s modes as columns; the foundations as a filter; all in one file', () => {
  const tpl = templateText();
  assert.match(tpl, /var tk = section\('tokens', 'Foundations', 'Tokens', null\);/);
  assert.match(tpl, /if \(\(DATA\.allVars \|\| \[\]\)\.length\) return DATA\.allVars\.map/, 'every token Figma has, when the snapshot is there');
  assert.match(tpl, /var tkCollOf = function \(t\) \{ return t\.collection \|\| ''; \};/, 'only the collections Figma has, never one made up');
  assert.match(tpl, /var TK_FILTER = \[\['', 'All'\], \['colour', 'Colors'\], \['typography', 'Typography'\], \['spacing', 'Spacing'\], \['radius', 'Radii'\], \['motion', 'Motion'\]\];/);
  // The brand kit: the system at a glance, first of the foundations, every value through its token's variable (the
  // brand and mode chosen show), its words on a colour the secondary hue or black or white, whichever reads.
  assert.match(tpl, /foundationLink\('identity'\)/, 'the Visuals page, in Brand, at the address it had as Identity (#brand-kit, its first one, opens it too)');
  assert.ok(tpl.indexOf("foundationLink('identity'") < tpl.indexOf("foundationLink('tokens'"), 'the brand first, before the tokens');
  // Every page's address is its name in the menu: rename one, and its address follows.
  // Activity keeps the address it had as History, so every link to it still opens it (the owner's, 1 December 2026).
  const KEPT = { activity: 'history' };
  for (const [, id, label] of tpl.matchAll(/(?:navLink|foundationLink)\('([^']+)', '([^']+)'\)/g)) assert.equal(id, KEPT[label] ?? label.replace(/\s+/g, '-'), `the ${label} page's address`);
  // A page that was renamed keeps its old address working, in the router and where a change names a page.
  assert.ok(tpl.includes("if (id === 'construction') id = 'rules';"), 'Rules was once Construction');
  assert.ok(tpl.includes("'#rules' + location.hash.replace(/^#construction/, '')"), '#construction opens Rules, as #brand-kit opens Identity');
  assert.match(tpl, /var bkCss = function \(t, unit\) \{[^\n]*var nm = t\.var \|\| [^\n]*'var\(' \+ nm/, 'a value drawn through its variable, Figma\'s value behind it');
  assert.match(tpl, /prefers-reduced-motion: reduce\) \{ \.cc-bk-bento \*/, 'still when the person asks for less motion');
  assert.match(tpl, /class="cc-btn cc-btn--s cc-tk-alias" data-alias="/, 'an alias as Figma shows it, opening the token it points at');
  // The tokens in the formats people's tools read, made at the build (token-exports.mjs) and only saved by the page, in one
  // Export menu: every format --export-tokens writes, each file named as the command names it, never a file of the engine's own.
  assert.match(tpl, /var TF = DATA\.tokenFiles;/);
  for (const [key, label, file, from] of [['dtcg', 'DTCG', 'tokens\\.json', 'tkJson\\(TF\\.dtcg\\)'], ['css', 'CSS', 'tokens\\.css', 'TF\\.css'], ['scss', 'SCSS', '_tokens\\.scss', 'TF\\.scss'],
    ['sd', 'Style Dictionary', 'style-dictionary\\.json', 'tkJson\\(TF\\.styleDictionary\\)'], ['studio', 'Tokens Studio', 'tokens-studio\\.json', 'tkJson\\(TF\\.tokensStudio\\)'], ['wordpress', 'WordPress', 'theme\\.json', 'tkJson\\(TF\\.wordpress\\)']])
    assert.match(tpl, new RegExp("\\['" + key + "', '" + label + "', [^\\n]*'" + file + "', " + from + ', '), label);
  assert.match(tpl, /title: f\[2\] \+ tkLeft \+ tkNotes\(f\[0\]\)/, 'what the files leave out is said on each format, and what CSS and SCSS alone leave out on those two');
  assert.match(tpl, /key === 'css' \|\| key === 'scss' \? \(TF\.sheetNotes \|\| \[\]\)/);
  assert.match(tpl, /menuButton\(\{ id: 'cc-tk-files', aria: theme \? 'Export the tokens of ' \+ theme\.name : 'Export the tokens', lead: DOWNLOAD_SVG/, 'Export is its icon alone, its name said on pointing (the owner\'s, 9 December 2026)');
  assert.match(tpl, /if \(!o\.label && !o\.btnCls\) btn\.classList\.add\('cc-icon-only'\)/, 'a menu button with no words is the shared square icon button');
  assert.match(tpl, /saveFile\(tkNamed\(f\[3\], now\), f\[5\], f\[4\]\)/);
  assert.doesNotMatch(tpl, /Download all tokens|collections: TK_COLLS\.map/, 'the engine\'s own token file is gone');
});

test('a foundation shows every mode at once: a column per mode, no switch, the columns lined up from table to table', () => {
  const tpl = templateText();
  assert.match(tpl, /function modesOf\(pick\)/);
  assert.doesNotMatch(tpl, /sizeSwitch\(|colourSwitch\(|modeSwitch\(/, 'no switch on a foundation');
  assert.match(tpl, /\.pg-inspect\.cc-token-card table \{ table-layout: fixed; \}/);
  assert.match(tpl, /\.pg-inspect\.cc-token-card \.cc-token-name-col \{ width: 34%; \}/);
  assert.doesNotMatch(tpl, /\.cc-token-scroll \{ overflow-x/, 'never a sideways scroll');
});

// A control center rule: every component with variants has the Variants list, and on/off props count as variants (a
// modal with Show Close Button and Show Actions has variants as much as a button with a Size).
test('Variants: a component with a variant prop or an on/off prop has the list; text, slots and swaps alone do not', () => {
  const tpl = templateText();
  const fn = (name) => tpl.slice(tpl.indexOf(`function ${name}(c)`), tpl.indexOf('\n  }', tpl.indexOf(`function ${name}(c)`)) + 4).replace(/^(function \w+\(c\) \{ return [^\n]*\})[\s\S]*$/, '$1');
  const variantRows = new Function(`${fn('variantProps')}\n${fn('variantRows')}\nreturn variantRows;`)();
  const rows = (controls) => variantRows({ controls }).map((r) => r.label);
  assert.deepEqual(rows([{ type: 'BOOLEAN', label: 'Show Close Button', part: '.modal-close' }, { type: 'BOOLEAN', label: 'Show Actions', part: '.modal-footer' }, { type: 'TEXT', label: 'Title' }]), ['Show Close Button', 'Show Actions'], 'on/off props are variants');
  assert.deepEqual(rows([{ type: 'VARIANT', label: 'Size', options: [{ label: 'S' }, { label: 'M' }] }]), ['Size']);
  assert.deepEqual(rows([{ type: 'TEXT', label: 'Label' }, { type: 'SLOT', label: 'Slot' }, { type: 'INSTANCE_SWAP', label: 'Icon' }]), [], 'nothing to vary');
  // An option whose value is an empty text is named in both menus.
  const optionName = new Function(`${/function optionName\(v\) \{[^\n]*\}/.exec(tpl)[0]}\nreturn optionName;`)();
  assert.deepEqual(['', ' ', 'contained'].map(optionName), ['Not set', 'Not set', 'contained']);
  assert.match(tpl, /name: optionName\(o\.v\)/);
  assert.match(tpl, /'Off' : optionName\(o\.label\)/);
  // Choosing a variant is the Playground's own list (the owner's, 8 December 2026); the Variants area holds only the grid of what each option changes.
  assert.match(tpl, /\(ALL \|\| !\(c\.optionParts && c\.optionParts\.cells\.length\) \? '' : '<div class="pg-area" data-area="variants">/);
  assert.match(tpl, /a\[0\] !== 'variants' \|\| \(!ALL && c\.optionParts && c\.optionParts\.cells\.length\)/);
  assert.match(tpl, /\.pg-preview-card:not\(\.pg-props-on\) > \.pg-panel--props[^{]*\{ display: none; \}/, 'narrow: the properties shown only as the switch\'s pane');
  assert.match(tpl, /\.pg-preview-card\.pg-props-on > \.pg-panel--side > \.pg-panel-pane[^{]*\{ display: none; \}/, 'narrow: the side\'s panes hidden while Properties is open');
  assert.match(tpl, /@media \(hover: hover\) and \(min-width: 721px\) \{\n[^}]*\}\n  \.cc-tab:not\(\.is-on[^\n]*\.pg-par-status:is\(\.pg-par--match, \.pg-par--done, \.pg-par--none, \.pg-par--paired\) \{ display: none; \}/, 'red and yellow on closed tabs, done only when open; every state on a phone or touch screen');
  assert.match(tpl, /if \(\/:not\\\(\[\^\)\]\*:\(hover\|focus\|active\)\/\.test\(r\.selectorText\)\) return;/, 'a state inside :not() never copied onto a class (it would hold under the pointer too)');
  assert.match(tpl, /\.pg-panel-pane:has\(> \.pg-controls > \.pg-empty--state\) > \.pg-props-head[^{]*\{ display: none; \}/, 'no Property and Value heads over an empty state');
  assert.match(tpl, /\.pg-pan-ready, \.pg-pan-ready \* \{ cursor: grab !important;/, 'Space held over the stage: a hand, and a drag pans');
  assert.match(tpl, /if \(e\.key !== ' ' \|\| e\.ctrlKey \|\| e\.metaKey \|\| e\.altKey \|\| typing\(document\.activeElement\)/, 'never while typing in a field');
  assert.match(tpl, /least = Math\.min\(k\.min, defaultW\(card, k\)\)/, 'the properties shrink to their least (240px), not only grow');
  assert.match(tpl, /prop: '--pg-panel-w', cls: 'cc-panel-sized', min: 240 \}/, 'the layers, tokens and code shrink to 240px too');
  assert.doesNotMatch(tpl, /pg-all-variants/, 'no All variants over the stage: Select variant chooses one');
});

test('Width: the modes Figma gives a viewport width, narrowest first; none, none', async () => {
  const { viewportWidths } = await import('../lib/control-center-data.mjs');
  const vars = { modeVariants: { Sizing: { modes: [{ name: 'Desktop', snapshotKey: 'desktop' }, { name: 'Phone', snapshotKey: 'phone' }], vars: { 'padding/m': { values: { desktop: '12px', phone: '14px' } }, 'viewport/min-width': { values: { desktop: '1680px', phone: '350px' } } } } } };
  assert.deepEqual(viewportWidths(vars), [{ value: 'phone', label: 'Phone', px: 350 }, { value: 'desktop', label: 'Desktop', px: 1680 }]);
  assert.deepEqual(viewportWidths({ modeVariants: { Sizing: { modes: [], vars: { 'padding/m': {} } } } }), []);
  // Its name in camel case (viewport/minWidth), as Figma files often write it.
  const camel = { modeVariants: { Breakpoint: { modes: [{ name: 'Desktop', snapshotKey: 'desktop' }, { name: 'Phone', snapshotKey: 'phone' }], vars: { 'viewport/minWidth': { kind: 'scalar', values: { desktop: '1680px', phone: '360px' } } } } } };
  assert.deepEqual(viewportWidths(camel), [{ value: 'phone', label: 'Phone', px: 360 }, { value: 'desktop', label: 'Desktop', px: 1680 }]);
});

test('a page title is the template\'s size, whatever heading the system has', async () => {
  const { chromeRoles } = await import('../lib/control-center-data.mjs');
  const type = (sizes) => ({ typography: sizes.map((px, i) => ({ scale: ['s', 'm', 'l', 'xl'][i], size: { var: `--t${i}`, value: `${px}px` } })) });
  assert.equal(chromeRoles({ tokens: type([10, 11, 13]) }).roles.title, undefined, 'no large heading: the template\'s size');
  assert.equal(chromeRoles({ tokens: type([12, 14, 16, 28]) }).roles.title, undefined, 'a large heading of its own: still the template\'s size');
  const tpl = templateText();
  assert.match(tpl, /--cc-title: calc\(var\(--cc-h1\) \* var\(--cc-title-scale\) \* var\(--cc-size-step\)\)/);
  assert.match(tpl, /\.cc-section > h2, \.pg-head > h2 \{ font-size: var\(--cc-display-m\);/, 'a section\'s title the page\'s title size, a dialog\'s the same');
  assert.match(tpl, /--cc-display-m: var\(--cc-title\);/);
  // The page's type scale: four text sizes the same on every screen, three display sizes scaled by the screen's step.
  assert.match(tpl, /--cc-xs: 0\.75rem; --cc-s: 0\.875rem;[^\n]*--cc-m: var\(--cc-s\);[^\n]*--cc-l: 1rem;[^\n]*--cc-xl: 1\.25rem;/, '12, 14, 16 and 20px');
  assert.match(tpl, /--cc-display-s: calc\(var\(--cc-h1\) \* 1\.875 \* var\(--cc-size-step\)\);[^\n]*--cc-display-l: calc\(var\(--cc-h1\) \* 3\.75 \* var\(--cc-size-step\)\);/, '30 and 60px on a laptop, scaled on smaller screens');
});

test('Status: four cards at the top (Parity, Implementation, Accessibility, Documentation), each a count of components with its next step, the tasks under them, second in the side panel; #health and #tasks open it', { timeout: budget(300000) }, async (t) => {
  const tpl = templateText();
  // What counts as an answer in a row: done and kept whole, to check, to fix. No weighted score is drawn anywhere.
  assert.match(tpl, /var HEALTH_PART = \{ done: 1, kept: 1, check: 0\.5, todo: 0 \};/);
  assert.doesNotMatch(tpl, /HEALTH_AREAS|healthStanding|healthWeights/);
  const { findChrome, launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED } = await import('../lib/cdp.mjs');
  const chromePath = findChrome({ playwright: true });
  if (!chromePath || typeof WebSocket === 'undefined') { t.skip('no Chrome'); return; }
  const dir = fixtureProject(join(ENGINE, 'test', 'fixtures', 'tidepool-figma'), 'tp-health-');
  const ref = join(ENGINE, 'test', 'skill-evals', 'build-reference');
  for (const p of ['src/styles/tokens.css', 'src/components/chip.css', 'src/components/Chip.jsx', 'src/components/button.css', 'src/components/Button.jsx']) { mkdirSync(dirname(join(dir, p)), { recursive: true }); writeFileSync(join(dir, p), readFileSync(join(ref, p))); }
  const cfgFile = join(dir, 'ds-config.json'), cfg = JSON.parse(readFileSync(cfgFile, 'utf8'));
  writeFileSync(cfgFile, JSON.stringify({ ...cfg, controlCenter: { ...(cfg.controlCenter ?? cfg.styleguide ?? {}), health: { weights: { Motion: 0 } } } }, null, 2));
  const r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center', '--no-a11y-bake'], { cwd: dir, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const c = await launchChrome(chromePath);
  try {
    const { send, on, close } = await connectCDP(c.wsUrl);
    const errors = []; on('Runtime.exceptionThrown', (p) => errors.push(p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text));
    const { sessionId } = await openPage(send, `file://${join(dir, '.design-system-engine-out/control-center/index.html')}#health`);
    await waitForTrue(send, sessionId, FILE_PAGE_LOADED);
    const run = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true }, sessionId)).result.value;
    const until = untilWith(run, errors);
    const atWidth = atWidthWith(send, run, until, sessionId);
    assert.equal(await run(`location.hash`), '#status', 'the old Health address opens Status');
    assert.deepEqual(await run(`[...document.querySelectorAll('.cc-nav > a')].slice(0, 2).map((a) => a.textContent.replace(/ \\(\\d+\\)$/, ''))`), ['Index', 'Status'], 'second in the side panel, under the index');
    assert.equal(await run(`!!document.querySelector('.cc-nav a[href="#health"], .cc-nav a[href="#tasks"]')`), false, 'one page, not two');
    // Accessibility waits until every component is tried in this browser; then each card is a count over a total.
    await waitForTrue(send, sessionId, `(() => { const t = document.querySelectorAll('#status .cc-health-tile')[3]; return !!t && !/tested so far/.test(t.textContent); })()`, { attempts: 400 });
    const tiles = await run(`[...document.querySelectorAll('#status .cc-health-tile')].map((t) => [t.querySelector('.cc-health-label').textContent, t.querySelector('.cc-health-num').textContent + '|' + ((t.querySelector('.cc-health-desc') || {}).textContent || ''), (t.querySelector('.cc-health-legend') || {}).textContent || ''])`);
    assert.deepEqual(tiles.map((x) => x[0]), ['Parity', 'Code', 'Documentation', 'Accessibility'], errors.join('\n'));
    // The big number is the share of the work done, in the table's word, nothing under it; the legend says only what is left.
    assert.match(tiles[0][1], /^\d+%Match\|$/, 'parity: the share matched, nothing under it');
    for (const k of [0, 2, 3]) assert.doesNotMatch(tiles[k][2], /not in the code yet/, 'it does not repeat what Code says');
    assert.match(tiles[1][1], /^\d+%Built\|$/);
    assert.match(tiles[3][1], /^(\d+%Met|–)\|$/);
    assert.match(tiles[2][1], /^\d+%Done\|$/);
    // Each card's foot counts what is done in full, the rows its filter shows for the done word, said as complete
    // (the big number counts the work).
    const table = await run(`(() => { const rows = [...document.querySelectorAll('#status .cc-matrix tr.cc-mx-row')]; const ths = [...document.querySelectorAll('#status .cc-matrix thead th')].map((t) => t.textContent.trim()); const col = (h) => { const i = ths.findIndex((t) => t.startsWith(h)); return rows.map((tr) => (tr.cells[i].innerText || '').trim().split('\\n')[0]); }; return { n: rows.length, code: col('Code'), par: col('Parity'), acc: col('Accessibility'), doc: col('Documentation'), done: [...document.querySelectorAll('#status .cc-health-done')].map((p) => p.textContent) }; })()`);
    const of = (col, w) => col.filter((x) => x === w).length;
    assert.deepEqual(table.done, [`${of(table.par, 'Match')} of ${table.n} complete`, `${of(table.code, 'Built')} of ${table.n} complete`, `${of(table.acc, 'Met')} of ${table.n} complete`, `${of(table.doc, 'Done')} of ${table.n} complete`], 'each count at the foot is what its filter shows for the done word');
    assert.equal(+/^(\d+)%/.exec(tiles[1][1])[1], Math.floor(of(table.code, 'Built') / table.n * 100), 'Code\'s share is what is built over everything');
    // The bold bar draws what the numbers say: its green is as wide as the big number, and the big number and the
    // words' shares under it add up to 100. No word says what is counted: the line above the cards does.
    const bars = await run(`[...document.querySelectorAll('#status .cc-health-tile')].map((t) => [(/^(\\d+)%/.exec(t.querySelector('.cc-health-num').textContent) || [])[1], (() => { const b = t.querySelector('.cc-bold-bar'); if (!b) return null; const segs = [...b.children]; const sum = segs.reduce((s, x) => s + parseFloat(x.style.flexGrow || 0), 0); const d = b.querySelector(':scope > .is-done'); return d && sum ? parseFloat(d.style.flexGrow) / sum * 100 : 0; })(), [...(t.querySelector('.cc-health-legend') || { textContent: '' }).textContent.matchAll(/(<?)(\\d+)%/g)].map((m) => m[1] ? 0.5 : +m[2]), !!t.querySelector('.cc-health-lead')])`);
    for (const [i, [pct, green, shares, lead]] of bars.entries()) {
      assert.equal(lead, false, `${tiles[i][0]}: no "Components" word`);
      if (pct == null) continue;
      if (+pct) assert.ok(Math.abs(green - +pct) <= 1.5, `${tiles[i][0]}: the green of the bold bar is the big number (${green} for ${pct}%)`);
      const sum = +pct + shares.reduce((t, x) => t + x, 0);
      assert.ok(sum >= 99.5 && sum <= 100.5, `${tiles[i][0]}: ${pct}% and the legend's ${shares.join(', ')} add up to 100`);
    }
    if (tiles[2][2]) assert.match(tiles[2][2], /^(<?\d+% (Review|Missing))+$/, 'the Documentation card\'s words for what is left, the Documentation page\'s: Review, Missing');
    // No tip on a card, and the Info panel does not say the cards' words again: the cards say them (the owner's,
    // 3 December 2026).
    assert.equal(await run(`document.querySelectorAll('#status .cc-health-tile .cc-tip, #status .cc-health-tile .cc-btn--info').length`), 0, 'no card holds a tip');
    await run(`document.querySelector('#status .cc-about-btn').click()`);
    const about = await until(`(() => { const p = document.querySelector('.cc-about-dock.is-open, #cc-about-panel:not([hidden])'); return p ? p.innerText : ''; })()`, (v) => /This is where your design system stands/.test(v));
    assert.doesNotMatch(about, /How closely the code matches Figma/, 'a card\'s words are not said again in the panel');
    await run(`(document.querySelector('.cc-about-dock.is-open .cc-about-close') || document.querySelector('#cc-about-panel [data-panel-close]') || { click() {} }).click()`);
    // One bold bar a card (the owner's, 1 December 2026, in place of the bar's "See …" link): only the three states, the
    // words under it naming each state the bar draws besides done, and the count at the card's foot. No card has a
    // button of its own any more: the table's own chips filter it.
    const cards = await run(`[...document.querySelectorAll('#status .cc-health-tile')].map((t) => ({ segs: [...t.querySelectorAll('.cc-bold-bar > span')].map((s) => s.className), words: [...t.querySelectorAll('.cc-bold-words > span')].map((s) => s.className), foot: !!t.querySelector('.cc-health-go > .cc-health-done'), go: t.querySelectorAll('[data-go-area], .cc-health-go a, .cc-health-go button').length }))`);
    for (const [i, c] of cards.entries()) {
      assert.ok(c.segs.every((x) => /^is-(done|check|fix)$/.test(x)), `${tiles[i][0]}: the bar holds only done, to check and to fix (${c.segs})`);
      assert.deepEqual(c.words.filter((x) => !/is-untested/.test(x)), c.segs.filter((x) => x !== 'is-done'), `${tiles[i][0]}: a line under the bar for each state it draws besides done`);
      assert.equal(c.foot, true, `${tiles[i][0]}: the count at its foot`);
      assert.equal(c.go, 0, `${tiles[i][0]}: no "See …" button`);
    }
    // Only the cards: no charts or lists of their own; the tasks follow, with their tabs.
    assert.equal(await run(`document.querySelectorAll('#status .cc-health-card, #status .cc-health-comps, #status .cc-health-list').length`), 0);
    assert.equal(await run(`document.querySelector('#status .cc-health-box').compareDocumentPosition(document.querySelector('#status .cc-matrix')) === Node.DOCUMENT_POSITION_FOLLOWING`), true, 'the cards above the table');
    // The guide's own keyboard: a key opens the search from any page, and never while somebody is typing in a field
    // of their own. Nothing on the field says the key (the owner's, 30 November 2026).
    // Each press is written out, never built from a value: a test that assembles the script it sends is a test that
    // can be made to send something else (CodeQL, on this file).
    assert.equal(await run(`(() => { document.dispatchEvent(new KeyboardEvent('keydown', { key: '/', bubbles: true, cancelable: true })); return document.activeElement === document.querySelector('#cc-search input'); })()`), true, '"/" opens the search from the page');
    assert.equal(await run(`(() => { document.querySelector('.cc-finder-x').click(); return document.activeElement === document.querySelector('#cc-search input'); })()`), false, 'its cross closes it');
    assert.equal(await run(`(() => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true, cancelable: true })); return document.activeElement === document.querySelector('#cc-search input'); })()`), true, 'Ctrl K opens it too');
    assert.equal(await run(`!!document.querySelector('#cc-search .cc-search-key, #cc-search kbd')`), false, 'the key is not written on the field: the owner\'s, 30 November 2026');
    assert.equal(await run(`(() => { const q = document.querySelector('#cc-search input'); q.focus(); const before = document.activeElement; document.dispatchEvent(new KeyboardEvent('keydown', { key: '/', bubbles: true, cancelable: true })); return document.activeElement === before && q.value === ''; })()`), true, 'a "/" typed in a field stays a "/"');
    await run(`(() => { document.querySelector('.cc-finder-x').click(); })()`);
    // Back lands where the person was reading, never at the top of a page they had scrolled down.
    // Waited on by what each step is actually for, never by a count of milliseconds: a page given 900ms to put the
    // scroll back had it on a quiet machine and not on a runner carrying six suites, where the same work takes longer
    // and nothing was wrong. The counts were 400, 200, 600 and 900.
    await run(`location.hash = '#status'`);
    await until(`location.hash`, (v) => v === '#status', 'Status opens');
    await until(`document.documentElement.scrollHeight - window.innerHeight`, (v) => v >= 400, 'Status grows tall enough to scroll down 400');
    await run(`window.scrollTo(0, 400)`);
    await until(`window.scrollY`, (v) => v > 0, 'the page scrolls');
    // What the person was reading, where it stood: the row or card at the middle of the window and its top. A title that
    // shrinks as the page scrolls makes the browser keep that content still by moving the scroll a little (its scroll
    // anchoring), so the content is what Back must put back, never the scroll's own number.
    const seen = `(() => { const el = document.elementFromPoint(Math.round(innerWidth * 0.6), Math.round(innerHeight / 2)); const box = el && el.closest('tr, .cc-health-tile, li, p, h2, h3') || el; return box ? box.textContent.replace(/\\s+/g, ' ').trim().slice(0, 60) + ' @ ' + Math.round(box.getBoundingClientRect().top) : ''; })()`;
    await new Promise((r) => setTimeout(r, 600));
    // Read once the page's tries have ended (data-cc-trying gone): a card still being filled (its dash, its count of
    // components not tried yet) changes a moment later on a slow computer (Windows), and the filled card read after Back
    // was taken for content that moved.
    // While it tries, how far it has come is what is read: each component it finishes is a change, so a slow machine keeps
    // the wait going and only a page stuck on one component runs it out. A plain "not yet" never changed, and a Windows
    // run that was working through them failed as if it had hung (9 December 2026).
    await until(`(() => { const r = document.documentElement; if (!r.hasAttribute('data-cc-trying')) return true; const p = window.__sgSweepProgress; return 'trying ' + r.getAttribute('data-cc-trying') + (p ? ', ' + p.done + ' of ' + p.total : ''); })()`, (v) => v === true, 'the page has tried every component');
    await new Promise((r) => setTimeout(r, 300));
    const left = await run(seen);
    await run(`location.hash = '#tokens'`);
    await until(`location.hash`, (v) => /^#tokens(\?|$)/.test(v), 'Tokens opens');   // it writes its modifier into the address
    const top = await until(`window.scrollY`, (v) => v === 0, 'the page it went to opens at its top');
    await run(`history.back()`);
    assert.equal(await until(`location.hash`, (v) => v === '#status', 'Back goes back to the page it came from'), '#status');
    assert.equal(top, 0, 'the page it went to opened at its top');
    const near = (v) => { const [a, at] = String(left).split(' @ '), [b, bt] = String(v).split(' @ '); return a === b && Math.abs(+at - +bt) <= 2; };
    const came = await until(seen, near, `Back keeps what was being read where it was (${left})`);
    assert.ok(near(came), `Back kept what was being read where it was: left ${left}, came back to ${came}`);
    assert.deepEqual(errors, []);
    close();
  } finally { c.kill(); }
});

test('room around the Playground\'s component, what follows each title as close on every page, no feedback link', () => {
  const tpl = templateText();
  // 100px above and below the component on a wide screen, 64px on a tablet or a narrow laptop, 40px on a phone.
  assert.match(tpl, /\.pg-preview-card \{ --pg-stage-room: 100px; \}/);
  assert.match(tpl, /@media \(max-width: 1100px\) \{ \.pg-preview-card \{ --pg-stage-room: 64px; \} \}/);
  assert.match(tpl, /@media \(max-width: 720px\) \{ \.pg-preview-card \{ --pg-stage-room: 40px; \} \}/);
  assert.match(tpl, /\.pg-preview-col > \.pg-preview, \.pg-preview-col > \.pg-anatomy, \.pg-preview-col > \.pg-frame \{ padding-top: var\(--pg-stage-room\); padding-bottom: var\(--pg-stage-room\); \}/);
  // What follows the overview's title as close as under every page's title (its title sticks, its links at its right),
  // a foundation's size switch too.
  assert.match(tpl, /\.cc-hero > :last-child \{ margin-bottom: var\(--cc-space-s\); \}/);
  assert.match(tpl, /ovActs\.className = 'cc-section-actions'/);
  assert.match(tpl, /\.cc-section > h2 ~ \.cc-size-switch \{ padding-top: 0; \}/);
  assert.doesNotMatch(readFileSync(join(ENGINE, 'lib', 'control-center-gen.mjs'), 'utf8'), /Send feedback/);
});

test("the guide's spacing is the template's own, whatever spacing tokens the system has", async () => {
  const { chromeRoles } = await import('../lib/control-center-data.mjs');
  // Two spaces only, as a small system has: once all seven steps fell on them and every chip and row came out wrong.
  const tokens = { spacing: [{ figma: 'spacing/gap/m', var: '--spacing-gap-m', value: '8px' }, { figma: 'spacing/gap/l', var: '--spacing-gap-l', value: '12px' }] };
  const r = chromeRoles({ tokens });
  for (const step of ['xxs', 'xs', 's', 'm', 'l', 'xl', 'xxl']) assert.equal(r.roles[`space-${step}`], undefined, step);
  assert.deepEqual(r.roles, {}, 'nothing of the page\'s look is owed by the system');
  assert.match(templateText(), /--cc-space-xxs: 0\.125rem; --cc-space-xs: 0\.25rem; --cc-space-s: 0\.5rem;/, 'the template\'s own steps');
});

test('a prototype from Figma opens on a page of its own (#prototypes/<Screen>), the Showroom gone from the menu', () => {
  const tpl = templateText();
  // Its card links to the screen's own address, its thumbnail the screen's own drawing kept out of reach.
  assert.match(tpl, /a\.href = '#prototypes\/' \+ encodeURIComponent\(s\.key\)/);
  assert.match(tpl, /small\.setAttribute\('inert', ''\)/);
  // No page or menu entry of its own: its section is the Prototypes page's, which puts it in its place.
  assert.doesNotMatch(tpl, /navLink\('showroom'/);
  assert.match(tpl, /var sr = section\('prototypes', 'Prototypes', 'Prototypes', ''\); sr\.remove\(\);/);
  assert.match(tpl, /var sec = PROTO_HOST \|\| section\('prototypes'/);
  // The address names the screen: the router opens it, and an old #showroom address goes to Prototypes.
  assert.match(tpl, /if \(target\._screen\) target\._screen\(at\.slug\)/);
  assert.match(tpl, /var page = target\.id \+ \(target\._screen \?/);
  assert.match(tpl, /\/\^#showroom\(\[\\\/\?\]\|\$\)\/\.test\(location\.hash\)\) history\.replaceState\(null, '', location\.search \+ '#prototypes'/);
  // A screen's page heads like a component's: Prototypes beside the group's tag, a back button (the system's own)
  // before the screen's name as the title, its actions at the section's right; the list hidden while it is open.
  assert.match(tpl, /srCrumb\.href = '#prototypes'; srCrumb\.textContent = 'Prototypes'/);
  assert.match(tpl, /sysButton\('a', '', ' href="#prototypes" aria-label="All prototypes"'/);
  assert.match(tpl, /srActions\.className = 'cc-section-actions'/);
  assert.match(tpl, /sr\.classList\.toggle\('cc-at-screen', !!s\)/);
  assert.match(tpl, /\.cc-at-screen > :not\(\[data-screen-part\]\) \{ display: none !important; \}/);
  const cmp = readFileSync(join(ENGINE, 'lib', 'showroom-compare.mjs'), 'utf8');
  assert.match(cmp, /location\.hash = '#prototypes\/' \+ encodeURIComponent\(key\)/);
});

test('a Showroom screen opens clean: its differences, pinned over it and listed beside it, only when asked for', () => {
  const tpl = templateText();
  // The button opens the panel and shows the pins; both start hidden.
  assert.match(tpl, /sysButton\('button', 'Differences', ' data-differences aria-pressed="false"/);
  assert.match(tpl, /<div class="cc-pins" aria-hidden="true" hidden><\/div>/);
  assert.match(tpl, /class="cc-showroom-notes" id="cc-notes-' \+ esc\(s\.key\) \+ '" hidden>/);
  // A note is pinned where its selector (at) or its name (data-figma, data-stand-in) points; its short line is said.
  assert.match(tpl, /if \(n\.at\) \{ try \{ var hit = screen\.querySelector\(n\.at\)/);
  assert.match(tpl, /esc\(x\.n\.say \|\| x\.sub\)/);
  // A pin clicked opens its note in a card on the screen, in the page's colours turned round.
  assert.match(tpl, /\.cc-pin-card \{[^}]*background: var\(--cc-text\); color: var\(--cc-bg\)/);
});

test('a Showroom screen is liquid: it fills the room it has (no breakpoint switch), full browser on request', () => {
  const tpl = templateText();
  // No switch of breakpoints: no segmented control or mode switch labelled Breakpoint (the Tokens page may still name a
  // collection Breakpoint in its words).
  assert.doesNotMatch(tpl, /(segHTML|switchHTML|sizeSwitch|modeSwitch|segmented)\w*\([^\n;]*'Breakpoints?'\)/, 'no breakpoint switch');
  assert.doesNotMatch(tpl, /aria-label="Breakpoints?"/, 'no control named Breakpoint');
  assert.match(tpl, /var frameChoice = function \(\) \{ return window\.__dseShowroomFrame \|\| 'auto'; \};/);
  // Auto takes the room there is (Desktop from 1440px, never under 1024px); the build's measurement asks for Laptop.
  assert.match(tpl, /Math\.max\(1024, Math\.round\(room\)\)/);
  assert.match(tpl, /w >= 1440 \? 'desktop' : 'laptop'/);
  assert.match(readFileSync(join(ENGINE, 'lib', 'showroom-compare.mjs'), 'utf8'), /window\.__dseShowroomFrame = 'laptop'/);
  assert.match(tpl, /sysButton\('button', 'Full browser', ' data-full', '', null, FULL_SVG\)/, 'with the full screen mark');
  // The harness draws a screen in a frame of Figma's size, so its components settle to that room.
  assert.match(readFileSync(join(ENGINE, 'lib', 'vue-harness.mjs'), 'utf8'), /if \(g\.frame\) \{ box\.style\.width = g\.frame\[0\] \+ 'px'/);
});

test('the page\'s switches hug their choices (a component\'s properties keep the panel\'s width); bars stick as they are', () => {
  const tpl = templateText();
  assert.match(tpl, /\.cc-switch \{ display: inline-flex; flex-wrap: nowrap; width: auto;/);
  assert.match(tpl, /\.pg-ctl \.cc-switch \{ display: flex; flex-wrap: wrap; width: 100%; \}/);
  // A component's title row sticks with its links, the areas under it; nothing is revealed (no bar grows) on scroll.
  assert.match(tpl, /\.pg-header > \.pg-head \{ position: sticky;/);
  assert.match(tpl, /\.pg-areas \{[^}]*top: calc\(var\(--cc-sticky-top, 0px\) \+ var\(--pg-head-h, 0px\)\)/);
  assert.doesNotMatch(tpl, /is-stuck/);
  // The line under the lowest stuck bar across the content's whole width.
  assert.match(tpl, /\.cc-sticky-edge::after \{[^}]*left: calc\(-1 \* var\(--cc-main-pad, 0px\)\)/);
  // The Showroom's buttons under the title, on a screen's page only.
  assert.match(tpl, /srSwitch\.className = 'cc-size-switch cc-showroom-frames'/);
});

test('a Showroom screen: Full browser and Differences under its title; Differences shows Figma\'s Laptop frame', () => {
  const tpl = templateText();
  assert.match(tpl, /srSwitch\.querySelector\('\.cc-showroom-tools'\)\.innerHTML = \(s\.markup \? sysButton\('button', 'Full browser'/);
  // While the differences show: Figma's Laptop frame, fitted to the room left.
  assert.match(tpl, /frameOf\(s, diffOn \? 'laptop' : choice, room\)/);
  // Full browser: the window sizes the screen, never its place on the page.
  assert.match(tpl, /if \(screen\.closest\('\.cc-showroom-full'\)\) return;/);
});

test('Variants open with a component\'s combinations: every mix of the parts it shows or hides, as its code draws them', () => {
  const tpl = templateText();
  // The props that show or hide a part (an icon, a label), the ones read from the code (showsPart) too.
  assert.match(tpl, /p\.type === 'BOOLEAN' && !!\(p\.on \|\| p\.off \|\| p\.part \|\| p\.showsPart\) && \/\^\(show\|has\)\/i\.test\(p\.label\)/);
  // A mix the code draws the same as another, or draws empty, is left out: the code's own logic decides.
  assert.match(tpl, /if \(!drawn \|\| seenMix\[mkey\]\) continue;/);
  assert.match(tpl, /title: 'Combinations', quiet: true/);   // its title said, not shown (the owner's, 8 December 2026)
  // Inspect finds a variable a brand writes with color-mix, by the colour the browser draws.
  assert.match(tpl, /var drawn = probeColor\(str\); return drawn && drawn !== str \? toRGBA\(drawn\) : null;/);
});

test('a property Figma and the code name differently is a difference to fix, not a match', async () => {
  const { parityRows } = await import('../lib/control-center-data.mjs');
  const rows = parityRows({ name: 'button',
    propsSnap: { button: { properties: { size: { type: 'VARIANT', variantOptions: ['s', 'm'], defaultValue: 's' }, disabled: { type: 'BOOLEAN', defaultValue: false } } } },
    controls: [{ label: 'size', prop: 'buttonSize' }, { label: 'disabled', prop: 'disabled' }],
    codeProps: { buttonSize: { default: 'm' }, disabled: { default: false } } });
  const size = rows.find((r) => r.figma?.name === 'size'), disabled = rows.find((r) => r.figma?.name === 'disabled');
  assert.equal(size.status, 'differs'); assert.equal(size.renamed, true); assert.equal(size.code.name, 'buttonSize');
  assert.equal(disabled.status, 'match', 'the same name in both is a match');
  const tpl = templateText();
  assert.match(tpl, /else if \(r\.renamed \|\| r\.defaultDiffers \|\| r\.holdsDiffers\) \{/);
  assert.deepEqual(size.defaultDiffers, { figma: 's', code: 'm' }, 'its default differs too');
  assert.equal(disabled.defaultDiffers, undefined);
});

test('a default Figma and the code set differently is a difference: on or off, a choice; never the sample words of a text', async () => {
  const { parityRows } = await import('../lib/control-center-data.mjs');
  const rows = parityRows({ name: 'proof',
    propsSnap: { proof: { properties: { showShare: { type: 'BOOLEAN', defaultValue: true }, display: { type: 'VARIANT', variantOptions: ['full', 'split'], defaultValue: 'full' }, label: { type: 'TEXT', defaultValue: 'Receipt' }, showIcon: { type: 'VARIANT', variantOptions: ['false', 'true'], defaultValue: 'false' } } } },
    controls: [{ label: 'showShare' }, { label: 'display' }, { label: 'label' }, { label: 'showIcon' }],
    codeProps: { showShare: { type: 'boolean' }, display: { default: "'split'" }, label: { type: 'string' }, showIcon: { type: 'boolean', default: 'false' } } });
  const by = (n) => rows.find((r) => r.figma?.name === n);
  assert.deepEqual(by('showShare').defaultDiffers, { figma: 'on', code: 'off' }, 'a boolean with no default is off in the code');
  assert.equal(by('showShare').code.value, 'default off', 'and its cell says so');
  assert.deepEqual(by('display').defaultDiffers, { figma: 'full', code: 'split' });
  assert.equal(by('label').status, 'match', 'a text\'s sample words are not compared');
  assert.equal(by('showIcon').status, 'match', 'the same default, Figma\'s written as a variant');
});

test('the Playground\'s controls are resized from the line beside them: a separator, by pointer or keys, hidden when stacked', () => {
  const tpl = templateText();
  assert.match(tpl, /<div class="pg-panel-grip" role="separator" aria-orientation="vertical" aria-label="Controls width" tabindex="0"/);
  assert.match(tpl, /:root\.cc-panel-sized \.pg-preview-card \{ grid-template-columns: [^}]*min\(var\(--pg-panel-w\), 100% - var\(--cc-stage-min\)\)/, 'never so wide the stage drops under its least');
  assert.match(tpl, /@container \(max-width: 720px\) \{[^\n]*\.pg-panel-grip \{ display: none; \}/, 'no handle when the controls sit under the stage');
  assert.match(tpl, /e\.key === 'ArrowLeft'[^\n]*e\.key === 'ArrowRight'/, 'the arrow keys resize it too');
});

test('a saved accessibility result holds wherever the page is built: a Vue scoped id (where the file sat) is no part of a signature', () => {
  const tpl = templateText();
  const fn = (name) => tpl.match(new RegExp(`function ${name}\\((?:text|css)\\) \\{[^\\n]*\\}`))[0];
  const { noScopeIds, cssSigText } = new Function(`${fn('noScopeIds')}\n${fn('cssSigText')}\nreturn { noScopeIds, cssSigText };`)();
  const here = '.cardTile[data-v-1a2b3c4d] { color: var(--text); }\n.cardTile .tip[data-v-1a2b3c4d] { opacity: .7; }';
  const there = here.replace(/1a2b3c4d/g, 'ff00ee11');
  assert.equal(cssSigText(here), cssSigText(there));
  assert.equal(noScopeIds('<div data-v-1a2b3c4d class="cardTile">'), noScopeIds('<div data-v-ff00ee11 class="cardTile">'));
  assert.match(tpl, /COMP_DATA\[c\.name\] = noScopeIds\(/, 'a component\'s own signature leaves it out too');
});

test('a page opens at its top, reloaded too: the browser never puts back an earlier scroll after the page opened', () => {
  const tpl = templateText();
  assert.match(tpl, /history\.scrollRestoration = 'manual'/);
  assert.ok(tpl.indexOf("history.scrollRestoration = 'manual'") < tpl.indexOf('function route(e)'), 'set before the page routes');
});

test('History: a row per change, newest first, whatever its type: a commit to the code with its issues and release, what a read of Figma changed in each component, a commit to the intent layer, a decision', () => {
  const tpl = templateText();
  // The guide's one list of names and its "N more" pill (00-start.js), then History's own functions.
  const shared = ['var dayOnly =', 'var atOf =', 'var when =', 'var MONTHS', 'var whenShort', 'var dayShort', 'var dayKey =', 'var PILLS_SHOWN', 'var PILLS_CHEV', 'function pillsMore(', 'function namePill(', 'function namePills('].map((k) => tpl.slice(tpl.indexOf('  ' + k), tpl.indexOf('\n', tpl.indexOf('  ' + k)) + 1)).join('');
  const src = shared + "var logMark = function () { return ''; }; var LOG_TOKENS = []; var tkCodeOf = function (n) { return n; }; var window = {};\n" + /  var LOG_SOURCE = [^\n]*\n/.exec(tpl)[0] + tpl.slice(tpl.indexOf('  function versionDays('), tpl.indexOf('  // Whether a decision still holds:')) + tpl.slice(tpl.indexOf('  function valuesMoved('), tpl.indexOf('  if (CHANGES.length || RLOG.length')) + tpl.slice(tpl.indexOf('  var LOG_CODE ='), tpl.indexOf('  function segHTML(')) + tpl.slice(tpl.indexOf('    // The rest of a list behind pillsMore, one for the whole guide'), tpl.indexOf("    // A component's Activity: only the rows of the changes that affect it"));
  const esc = (x) => String(x).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  // FCH and the three it reads: the changes made in Figma, which this run has none of (they have their own test).
  const run = (order, components = [], FCH = [], DATA = {}) => new Function('esc', 'cid', 'sysButton', 'order', 'COMPONENTS', 'requestLink', 'commitLine', 'whereHTML', 'plural', 'capital', 'DATA', 'FCH', 'fcKey', 'fcWhat', 'fcWho', 'DEC_PAGE', src + 'return { ROWS, figmaChange, pillsHTML, dateCell };')(
    esc, (n) => 'c-' + n, (tag, label, attrs) => `<button${attrs}>${label}</button>`, order, components, (q) => q.label, (r) => esc(r.says || r.subject), () => '', (n, a, b) => n + ' ' + (n === 1 ? a : b), (x) => x[0].toUpperCase() + x.slice(1), DATA,
    FCH, (x) => 'doc:fc:' + x.component + ':' + x.at, (x) => esc(x.asked || ''), (x) => [x.by].filter(Boolean), null);
  const text = (h) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  // The versions a product took: a row a day, Adopted the first time and Updated after it, the versions in view.
  const took = (day, hour, from, to) => ({ at: new Date(2026, 4, day, hour).toISOString(), source: 'products', kind: 'adopted', names: ['Harbour'], from, to, by: 'Automation' });
  assert.deepEqual(run([], [], [], { valueChanges: [took(1, 9, undefined, 'v1.0.0'), took(2, 9, 'v1.0.0', 'v1.1.0'), took(2, 12, 'v1.1.0', 'v1.2.0'), { at: new Date(2026, 4, 3).toISOString(), source: 'products', kind: 'using', name: 'Pier', items: ['chip'], by: 'QA' }] }).ROWS.map((x) => [x.act, text(x.affects), text(x.more)]).sort(), [
    ['Adopted', 'Harbour v1.0.0', ''], ['First used', 'In Pier', ''], ['Updated', 'Harbour v1.0.0 → v1.2.0', 'v1.0.0 → v1.1.0 v1.1.0 → v1.2.0']]);
  const read = { r: { date: '2026-10-27T10:00:00Z', short: '9878c3f', url: 'https://example.test/c/9878c3f', by: 'Done by QA' }, comps: [
    { name: 'navTab', changed: ['property tileSlot added'] }, { name: 'buttonFloat', changed: ['property showLabel added', 'property labelContent added'] },
    { name: 'cardRow', changed: ['read from Figma for the first time'] }, { name: 'chipRow', changed: ['read from Figma for the first time'] }] };
  const fns = run([
    { k: 'v2.0.0', on: '2026-10-21T09:00:00Z', commits: [{ r: { date: '2026-10-20T08:00:00Z', short: 'aa11bb2', url: 'https://example.test/x/-/commit/aa11bb2', says: 'the tile', ticket: '#11', tickets: [{ ticket: '#11', ticketUrl: 'https://example.test/i/11' }, { ticket: 'REV-1' }], by: 'Done by Quokka' }, comps: ['cardTile'] }] },
    { k: '', commits: [{ r: { date: '2026-10-28T08:00:00Z', short: 'cc33dd4', says: 'again', ticket: '#11', by: 'Done by quokka' }, comps: [] }] },
    { k: '', commits: [], read },
    { k: '', commits: [], layer: { at: '2026-10-26T12:00:00Z', to: 'eea0cd0ed189', says: 'Drafts reviewed', pages: ['Saving'], components: [], files: 1, by: 'Done by Wombat' } },
    { k: '', commits: [], day: '2026-10-25', decisions: [{ at: '2026-10-25', what: 'No large tile', said: 'answered', by: 'Design', kind: 'decision' }] },
  ]);
  assert.deepEqual(fns.ROWS.map((x) => [x.chip, x.type, text(x.what)]), [
    ['code', 'Code', '#11 · 2 commits again'],
    ['figma', 'Figma', 'Saved in 9878c3f showLabel added labelContent added'],
    ['figma', 'Figma', 'Saved in 9878c3f tileSlot added'],
    ['figma', 'Figma', 'Saved in 9878c3f Read for the first time'],
    ['docs', 'Intent layer', 'Committed in eea0cd0e Drafts reviewed 1 page changed Also changed: 1 page Saving'],
    ['decisions', 'Decision', 'No large tile'],
    ['code', 'Code', '#11 · 2 commits REV-1 the tile'],
  ], 'newest first, whatever the type: an issue a count of its commits; a read of Figma a row a component it changed, the new ones named once');
  // Made in Figma (figma-created.mjs): on the day it was made and by who made it, those of one save one row; the read that
  // first held it says nothing more of it, and one older than what Figma keeps says before which day.
  const made = run([{ k: '', commits: [], read }], [{ name: 'cardRow', figmaCreated: { at: '2026-04-28T10:00:00Z', by: 'Design' } }, { name: 'iconRow', figmaCreated: { at: '2026-04-28T10:00:00Z', by: 'Design' } }, { name: 'chipRow', figmaCreated: { before: '2026-04-11T10:00:00Z' } }]).ROWS;
  assert.deepEqual(made.filter((x) => /Created|first time/.test(x.what)).map((x) => [x.act, x.at, x.names, x.bys, /Made before/.test(x.what)]), [
    ['First read', '2026-10-27T10:00:00Z', ['chipRow'], [], true],
    ['Created', '2026-04-28T10:00:00Z', ['cardRow', 'iconRow'], ['Design'], false],
  ]);
  // With no day known, the read says why when the token is the reason, and nothing when it is not.
  const why = (data) => run([{ k: '', commits: [], read }], [], [], data).ROWS.filter((x) => /first time/.test(x.what)).map((x) => /not known\. (.*?)\.</.exec(x.what)?.[1] ?? null);
  assert.deepEqual([why({ figmaToken: { says: 'The Figma token has expired' } }), why({ noFigmaToken: true }), why({})], [['The Figma token has expired'], ['Figma gives it only with a FIGMA_TOKEN'], [null]]);
  // The release a commit shipped in is the row's own, shown under its date: never a line of its own in What, and never
  // on a row that ships in no release (a read of Figma, the intent layer, a decision, a commit no release holds yet).
  assert.deepEqual(fns.ROWS.map((x) => (x.release ? x.release.k : null)), [null, null, null, null, null, null, 'v2.0.0'], 'only the commit a release holds carries one');
  const released = fns.ROWS.at(-1).release;
  assert.match(text(fns.dateCell('2026-10-20T08:00:00Z', released)), new RegExp(`^2[01] Oct${YEAR}, \\d\\d:\\d\\d v2\\.0\\.0$`), 'its day, its time, then the release, said short (whenShort)');
  assert.match(fns.dateCell('2026-10-20T08:00:00Z', released), /href="https:\/\/example\.test\/x\/-\/tags\/v2\.0\.0"/, 'the release linked where the host keeps it');
  assert.match(fns.dateCell('2026-10-20T08:00:00Z', released), /title="Released on 21 Oct( 2026)?"/, 'the day it was released, which the tag alone does not say, said short (dayShort)');
  assert.equal(text(fns.dateCell('2026-10-25', null)), '2026-10-25', 'no release, no tag');
  // A page named unlike the component it documents (Table Body Cell Tooltip, table/Cell/tooltip) is under Affects only.
  const named = run([{ k: '', commits: [], layer: { at: '2026-10-26T12:00:00Z', to: 'eea0cd0ed189', pages: ['Table Body Cell Tooltip', 'Saving'], components: ['table/Cell/tooltip'], alone: ['Saving'], files: 2 } }]);
  assert.equal(text(named.ROWS[0].what), 'Committed in eea0cd0e 2 pages changed Also changed: 1 page Saving', 'only the page that documents no component is named in What');
  assert.deepEqual(fns.ROWS.filter((x) => x.chip === 'figma').map((x) => [...x.affects.matchAll(/href="#([^"]+)"/g)].map((m) => m[1])), [['c-buttonFloat/history'], ['c-navTab/history'], ['c-cardRow/history', 'c-chipRow/history']], 'the components only under Affects, as pills');
  assert.equal(fns.figmaChange('property showLabel added'), 'showLabel added');
  assert.equal(fns.figmaChange('property textContent TEXT · March 1, 2025 → TEXT · 1 Mar 2025'), 'textContent "March 1, 2025" → "1 Mar 2025"', 'a text\'s old and new words, quoted');
  assert.equal(text(fns.dateCell('2026-10-25')), '2026-10-25', 'a day alone has no time');
  assert.match(text(fns.dateCell('2026-10-20T08:00:00Z')), new RegExp(`^2[01] Oct${YEAR}, \\d\\d:\\d\\d$`), 'a moment: its day and its time, as the reader\'s clock says it, said short (whenShort)');
  const many = fns.pillsHTML(Array.from({ length: 14 }, (_, i) => 'c' + i));
  assert.equal((many.match(/ hidden>/g) ?? []).length, 9, 'the first five shown');
  assert.match(many, /<button type="button" class="cc-btn cc-btn--s cc-btn--table cc-pills-more" data-pills-more><svg [^>]*><path d="M8 3\.5v9M3\.5 8h9"\/><\/svg>9 more<\/button>$/, 'the rest one click away, a pill as the ones beside it, a plus before its count');
  assert.match(tpl, /\.cc-btn--s\[hidden\] \{ display: none; \}/, 'a pill kept back stays hidden, its pill style never showing it');
});

test('History: Done by names each person once, by the name they sign with, wherever on the page they used another', () => {
  const tpl = templateText();
  const src = tpl.slice(tpl.indexOf('    var nameKey = function (n)'), tpl.indexOf('    // Its day, and its time where it has one'));
  const { learn, whoCell } = new Function('esc', 'line', src + 'return { learn, whoCell };')((x) => String(x), (h) => '<p>' + h + '</p>');
  ['Done by quokka.da.wombat', 'Done by Quokka da Wombat · pushed by wombat', 'Done by QA'].forEach(learn);
  assert.equal(whoCell(['Done by quokka.da.wombat']), '<td class="cc-log-who"><p>Quokka da Wombat</p></td>');
  assert.equal(whoCell(['Done by QA, quokka.da.wombat', null]), '<td class="cc-log-who"><p>QA</p><p>Quokka da Wombat</p></td>');
  assert.equal(whoCell([null]), '<td class="cc-log-who"></td>', 'nobody known: empty, never guessed');
});

test('a table filtered by a chip closes on the card\'s own edge: the last row shown has no line under it', () => {
  const tpl = templateText();
  for (const box of ['.pg-inspect', '.pg-par-card .pg-par-table']) assert.ok(tpl.includes(`${box} tbody tr:not([hidden]):not(:has(~ tr:not([hidden])))`), box);
});

test('a component named with a note in brackets gives no part to draw, and the playground never throws on one', async () => {
  const { innerPart } = await import('../lib/control-center-data.mjs');
  // The convention made from such a name: no browser parses it, and its last word ("2030)") is no part.
  for (const name of ['🟡 .cardTile. (deprecated, to be removed in 2030)', '🟡  .acmeBadge (deprecated, to be removed in 2030)']) {
    assert.equal(innerPart(name, '.' + name, 'convention'), null, name);
    assert.equal(innerPart(name, '.' + name, 'code'), null, `${name}, even when a source other than the convention gave it`);
  }
  assert.equal(innerPart('.cardTile (deprecated, to be removed in 2030)', '.cardTile (deprecated, to be removed in 2030)', 'selector'), null);
  // A real one still draws its part; the parent itself stays whole.
  assert.equal(innerPart('segment', '.segmented-control button', 'contract'), 'button');
  assert.equal(innerPart('segment', '.segmented-control > button.is-on', 'contract'), 'button.is-on');
  assert.equal(innerPart('segmentedControl', '.segmented-control button', 'contract'), null);
  assert.equal(innerPart('chip', '.chip', 'convention'), null);
  // In the page, a part the browser cannot parse draws the whole rather than stopping the sweep.
  const tpl = templateText();
  const uses = tpl.split('\n').filter((l) => /querySelector(All)?\(c\.only\)/.test(l));
  assert.ok(uses.length >= 2, 'the playground and the anatomy read c.only');
  for (const l of uses) assert.match(l, /try \{[^}]*querySelector(All)?\(c\.only\)/, l.trim());
});

test('the Status matrix: only an area\'s pill opens that area; hovering a row lights its arrow, never while a pill is the one hovered', () => {
  const tpl = templateText();
  assert.doesNotMatch(tpl, /cc-mx-cell-go/, 'no cell of its own answers: the rest of it is the row\'s');
  // Its arrow is the page's shared cell action (the owner's, 8 December 2026), lit with the row, never while a pill is the one hovered.
  assert.match(tpl, /tr:hover:not\(:has\(\.cc-btn--s:hover, \.cc-tip:hover, \.cc-cell-acts > \.cc-btn--icon:hover\)\) > td > \.cc-cell-acts > \.cc-btn--icon:last-child \{ color: var\(--cc-text\); \}/);   // its arrow only brightens, no box of its own (the owner's, 9 December 2026)
  assert.doesNotMatch(tpl, /\.cc-mx-go[ :{>]/, 'no arrow button of its own');
  assert.match(tpl, /\.cc-matrix \.cc-mx-row \.cc-btn--s \{ cursor: pointer; \}/);
  assert.match(tpl, /\.cc-btn--s:focus-visible \{ outline: 2px solid var\(--cc-accent\)/, 'the pill keeps its focus ring');
  // No blue anywhere in the template (the owner's, 8 December 2026): its accent is the text's own colour in each mode.
  assert.match(tpl, /--cc-text: #1c1c1e;[^\n]*--cc-accent: #1c1c1e;/); assert.match(tpl, /--cc-text: #e6e6e8;[^\n]*--cc-accent: #e6e6e8;/);
});

test('the Status cards\' tips stay short and fixed: 25 words at most, nothing made from data', () => {
  const tpl = templateText();
  const tips = [...tpl.matchAll(/^\s*([pida])T\.how = '((?:[^'\\]|\\.)*)';$/gm)].map((m) => [m[1], m[2].replace(/\\'/g, "'")]);
  assert.deepEqual(tips.map((t) => t[0]), ['p', 'i', 'a', 'd'], 'each card\'s tip one fixed sentence or two');
  for (const [k, tip] of tips) {
    const words = tip.split(/\s+/).filter(Boolean).length;
    assert.ok(words <= 25, `${k}T's tip is ${words} words: "${tip}"`);
    assert.doesNotMatch(tip, /[—;]/, 'no dash or semicolon');
  }
  assert.doesNotMatch(tpl, /\b[pida]T\.how \+=/, 'nothing added to a tip from data');
  assert.doesNotMatch(tpl, /cc-health-total|cc-health-pages|Page criteria/, 'no count above the cards and no page-criteria line on one');
});

test('Figma beside the code is off unless the project asks for it (controlCenter.figmaCompare)', async () => {
  const { readFileSync } = await import('node:fs');
  const gen = readFileSync(new URL('../lib/control-center-gen.mjs', import.meta.url), 'utf8');
  assert.match(gen, /const variantImages = controlCenterOf\(cfg\)\?\.figmaCompare === true \? await inTurn\(/, 'no variant image is read without it, so the page has no Figma button');
});

test('no tab carries a stage badge: the stage of a part is the features page\'s to say, not the guide\'s (the owner\'s, 11 November 2026)', () => {
  const tpl = templateText();
  assert.doesNotMatch(tpl, /EARLY_AREAS|cc-early|o\.early/);
});

test('History says the other pages a change touched on one line, in counts by kind, their names pills as Tasks shows them', () => {
  const src = readFileSync(new URL('../templates/control-center/js/07-second-in-the-list.js', import.meta.url), 'utf8');
  const body = src.slice(src.indexOf('var pagesSaid'), src.indexOf('    layers.forEach(function (x) {'));
  const esc = (x) => String(x).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many);
  const pillsMore = (n) => `<button data-pills-more>${n} more</button>`;
  const pillList = (names) => '<span class="cc-il-codes">' + names.map((n, i) => `<code class="cc-name"${i >= 5 ? ' hidden' : ''}>${esc(n)}</code>`).join('') + (names.length > 5 ? pillsMore(names.length - 5) : '') + '</span>';
  const said = new Function('esc', 'plural', 'pillList', body + '\nreturn pagesSaid;')(esc, plural, pillList);
  const tokens = Array.from({ length: 1212 }, (_, i) => `--advanced-thing-${i}-color`);
  const many = said(['Spacing', 'Consult Template', 'Operation Template', ...tokens]);
  assert.match(many, /^<span class="cc-log-also">3 pages and 1212 token pages<\/span><span class="cc-il-codes"><code class="cc-name">Spacing<\/code>/);
  assert.equal((many.match(/<code class="cc-name">/g) ?? []).length, 5, 'five shown, the rest behind the plus pill');
  assert.match(many, /<button data-pills-more>1210 more<\/button><\/span>$/);
  assert.equal(said(['Spacing']), '<span class="cc-log-also">1 page</span><span class="cc-il-codes"><code class="cc-name">Spacing</code></span>');
  assert.doesNotMatch(src, /data-list-more|Show all/, 'one way to open a list, the pill Tasks uses');
  assert.match(src, /line\(quiet\('Also changed: '\) \+ pagesSaid\(others\)\)/, 'one line, its label first');
  assert.match(said(['cardTile', 'Spacing'], ['cardTile']), /1 component page and 1 page/);
  assert.match(src, /line\(quiet\('Added: '\) \+ pagesSaid\(made, comps\)\)/);
  assert.match(src, /line\(quiet\('Changed: '\) \+ pagesSaid\(edited, comps\)\)/);
  // A Figma change and a contract change name what changed as pills too, and never join them with ";".
  assert.match(src, /saved \+ figmaChangesHTML\(c\.changed\)/, 'the version it was saved in first, then what changed');
  // Its name and its values pills: the first four changes shown, the rest behind the plus pill every list uses.
  const fig = src.slice(src.indexOf('    var figmaChange = '), src.indexOf('    var pill = ', src.indexOf('    var figmaChange = '))) + src.slice(src.indexOf('    var figmaChangeHTML = '), src.indexOf('    var CHANGES_SHOWN'));
  const figBody = src.slice(src.indexOf('    var CHANGES_SHOWN'), src.indexOf('    var figmaChangesHTML')) + src.slice(src.indexOf('    var figmaChangesHTML'), src.indexOf('};', src.indexOf('    var figmaChangesHTML')) + 2);
  const pill = (n) => `<code class="cc-name">${esc(n)}</code>`, quiet = (t) => `<span>${t}</span>`;
  const changes = new Function('esc', 'pill', 'quiet', 'pillsMore', fig + figBody + '\nreturn figmaChangesHTML;')(esc, pill, quiet, pillsMore);
  const out = changes(['property showLabel added', 'property density VARIANT · compact, comfy · comfy → VARIANT · compact, comfy, roomy · comfy', 'property show-icon renamed Show Icon', 'property iconSlot removed', 'property tone added']);
  assert.match(out, /<p class="cc-il-line"><code class="cc-name">density<\/code> <code class="cc-name">compact, comfy · comfy<\/code> → <code class="cc-name">compact, comfy, roomy · comfy<\/code><\/p>/);
  assert.match(out, /<code class="cc-name">show-icon<\/code> renamed <code class="cc-name">Show Icon<\/code>/);
  // A name of several words is one name, never its first word alone
  assert.match(changes(['property show dividerLine Top renamed Show Divider Line Top']), /<code class="cc-name">show dividerLine Top<\/code> renamed <code class="cc-name">Show Divider Line Top<\/code>/);
  assert.match(changes(['property Show Icon added']), /<code class="cc-name">Show Icon<\/code> added/);
  assert.match(out, /<p class="cc-il-line" hidden><code class="cc-name">tone<\/code> added<\/p><button data-pills-more>1 more<\/button><\/div>$/);
  assert.doesNotMatch(changes(['property a added']), /data-pills-more/);
  assert.match(src, /line\(whatHTML\(x\.what\)/);
});

test('History: a contract change is done by the person who ran the build, under Documentation, as every row names a person', () => {
  const src = readFileSync(new URL('../templates/control-center/js/07-second-in-the-list.js', import.meta.url), 'utf8');
  assert.match(src, /b\.by \? \['Done by ' \+ b\.by\] : b\.run \? \['Done by the ' \+ b\.run\] : \[\], known/, 'the person, never the engine');
  assert.doesNotMatch(src, /Done by the engine/);
  assert.match(templateText(), /var LOG_SOURCE = \{[^\n]*docs: 'Documentation'/, 'its source as its filter says it');
});

// A smaller screen changes nothing on a wider one (the owner's, 29 November 2026): every rule of the small-screen
// sheet sits in a max-width media query, but for the swipe dots, hidden everywhere until a phone shows them. The menu
// slides in up to 1100px, the page's top bar wraps only on a phone, and every table that keeps its most important
// columns does so from the shared script (35-every-table-sorts.js), never with a width set for a wide window.
test('a smaller screen: its rules only ever under a max-width, the menu a panel up to 1100px, every table fitted by one script', () => {
  const here = dirname(fileURLToPath(import.meta.url)), part = (p) => readFileSync(join(here, '..', 'templates', 'control-center', p), 'utf8');
  const small = part('css/11-small-screens.css').replace(/\/\*[\s\S]*?\*\//g, '');
  let depth = 0, inMax = 0; const loose = [];
  for (const m of small.matchAll(/(@media[^{]*\{)|([^{}]+)\{([^{}]*)\}|(\})/g)) {
    if (m[1]) { depth++; if (/max-width/.test(m[1])) inMax = depth; }
    else if (m[2] && (!inMax || depth < inMax)) { if (m[2].trim() !== '.cc-swipe-dots' || !/^\s*display:\s*none;\s*$/.test(m[3])) loose.push(m[2].trim()); }
    else if (m[4]) { if (depth === inMax) inMax = 0; depth--; }
  }
  assert.deepEqual(loose, [], 'every small-screen rule under a max-width media query');
  assert.match(readFileSync(join(here, '..', 'templates', 'control-center.template.html'), 'utf8'), /\/\*@part control-center\/css\/11-small-screens\.css\*\//, 'the small-screen sheet is part of the page');
  const pg = part('css/09-component-playground.css');
  const at = (q) => pg.slice(pg.indexOf(q), pg.indexOf('\n}', pg.indexOf(q)));
  assert.match(at('@media (max-width: 1100px) {\n  .cc-layout'), /\.cc-sidebar \{ position: fixed;[^}]*transform: translateX\(-100%\)/, 'the menu a panel up to 1100px');
  assert.match(pg, /\.cc-panel-head > h2 \{[^}]*overflow-wrap: anywhere;/, 'a panel\'s title breaks inside a long name with no hyphen (a token\'s, a component\'s) rather than run past the panel');
  assert.match(pg, /\n\/\* A table its box is too narrow for, on any screen[^\n]*\n[^\n]*\n\s*table\.cc-fit \{ table-layout: auto/, 'a fitted table as wide as its box, on any screen');
  assert.doesNotMatch(at('@media (max-width: 1100px) {\n  .cc-layout'), /table\.cc-fit \{/, 'never only below 1100px: a laptop beside the menu is narrow too');
  assert.match(at('@media (max-width: 1100px) {\n  .cc-layout'), /#cc-menu \{ display: inline-flex;[^}]*order: -1/, 'the menu first in the page\'s top bar');
  assert.match(part('css/11-small-screens.css'), /@media \(max-width: 1100px\) \{ :root \{ --cc-size-step: 0\.8; \} \}[\s\S]*@media \(max-width: 720px\) \{ :root \{ --cc-size-step: 0\.6;/, 'a tablet a size step down, a phone two');
  assert.match(part('css/00-start.css'), /--cc-size-step: 1;/, 'a laptop and a desktop at the template\'s own sizes');
  const js = part('js/35-every-table-sorts.js');
  assert.match(js, /matchMedia\('\(max-width: 1100px\)'\)/, 'every table fitted on a smaller screen');
  assert.match(js, /var FIT_OWN = '\.cc-row-open, \[data-token\]';/, 'a token\'s row opens its token\'s panel, never a second one over it');
  assert.equal((js.match(/tr\.matches\(FIT_OWN\)/g) || []).length, 2, 'by click and by Enter alike');
  assert.match(js, /function fitName\(c\) \{[^\n]*createTextNode\(' '\)/, 'a cell\'s parts never run into one word in its panel\'s title');
  assert.match(js, /if \(wide\) \{ unfit\(t\); if \(!fitSpills\(t\) && !fitSampleCut\(t\)\) \{/, 'on a wide one, only a table whose cells spill over, or whose sample cannot say its first words: one that fits keeps its look');
  for (const sel of ['.cc-cx-table', '.cc-il', '.cc-dec-table', '.cc-proto-table', '.cc-req-table', '.cc-matrix', '.cc-a11y-table', '.cc-log', '.cc-issues']) assert.ok(js.includes(`sel: '${sel}'`), `${sel} says its important columns`);
});

test('every ? that opens a tip is one size, wherever it sits: only the shared rule sizes it (the owner\'s, 9 December 2026)', () => {
  const tpl = templateText();
  assert.match(tpl, /\.cc-btn--info:not\(#cc-none\) \{ width: calc\(var\(--cc-space-l\) \+ var\(--cc-space-xxs\)\); height: calc\(var\(--cc-space-l\) \+ var\(--cc-space-xxs\)\); font-size: var\(--cc-xs\);/, 'the shared ? has its own size');
  const own = [...tpl.matchAll(/([^{}]*\.cc-btn--info[^{}]*)\{([^}]*)\}/g)].filter(([, sel, body]) => !/^\s*\.cc-btn--info(:not\(#cc-none\))?\s*$/.test(sel.split('*/').pop()) && /(^|;)\s*(width|height|font-size|min-width|min-height)\s*:/.test(body) && !/::after/.test(sel));
  assert.deepEqual(own.map(([, sel]) => sel.split('*/').pop().trim()), [], 'no page, table or title sizes its ? its own way');
});

// A product's panel opens with no script error, with a copy of the system's files (the panel says so and which release) and
// without one. Both come from the Products page alone refreshed onto a built page (--control-center --only products), so
// the test needs no full build. Opened by a click on each row, as a person opens it.
test('in the browser: a product panel opens with no script error, with a copy of the system and without', { timeout: budget(300000) }, async (t) => {
  const { findChrome, launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED } = await import('../lib/cdp.mjs');
  const chromePath = findChrome({ playwright: true });
  if (!chromePath || typeof WebSocket === 'undefined') { t.skip('no Chrome'); return; }
  const top = tempDir('tp-prod-');
  const dir = join(top, 'system');
  mkdirSync(top, { recursive: true });
  cpSync(fixtureProject(join(ENGINE, 'test', 'fixtures', 'tidepool-figma'), 'tp-prod-src-'), dir, { recursive: true });
  const ref = join(ENGINE, 'test', 'skill-evals', 'build-reference');
  const files = ['src/styles/tokens.css', 'src/components/chip.css', 'src/components/Chip.jsx', 'src/components/button.css', 'src/components/Button.jsx'];
  for (const p of files) { mkdirSync(dirname(join(dir, p)), { recursive: true }); writeFileSync(join(dir, p), readFileSync(join(ref, p), 'utf8')); }
  // Two products: one carries a copy of the component files (one of them changed) and records its release, one carries none.
  const copy = join(top, 'acme-copy'), plain = join(top, 'acme-plain');
  for (const p of files.slice(1)) { mkdirSync(dirname(join(copy, 'app', 'ds', p.slice('src/components/'.length))), { recursive: true }); writeFileSync(join(copy, 'app', 'ds', p.slice('src/components/'.length)), readFileSync(join(dir, p), 'utf8') + (p.endsWith('Chip.jsx') ? '\n// changed in the product\n' : '')); }
  writeFileSync(join(copy, 'package.json'), JSON.stringify({ name: 'acme-copy', designSystem: '1.2.0' }));
  mkdirSync(plain, { recursive: true }); writeFileSync(join(plain, 'package.json'), JSON.stringify({ name: 'acme-plain' }));
  const cfg = JSON.parse(readFileSync(join(dir, 'ds-config.json'), 'utf8'));
  writeFileSync(join(dir, 'ds-config.json'), JSON.stringify({ ...cfg, pluginDirs: { 'acme-copy': '../acme-copy', 'acme-plain': '../acme-plain' } }));
  const audit = join(ENGINE, 'lib', 'audit.mjs');
  const built = spawnSync(process.execPath, [audit, '--control-center', '--quick', '--force'], { cwd: dir, encoding: 'utf8', timeout: 240000 });
  const page = join(dir, '.design-system-engine-out', 'control-center', 'index.html');
  assert.ok(existsSync(page), `the control center was built\n${built.stdout}\n${built.stderr}`);
  const refreshed = spawnSync(process.execPath, [audit, '--control-center', '--only', 'products', '--offline'], { cwd: dir, encoding: 'utf8', timeout: 120000 });
  assert.match(refreshed.stdout, /Products page/, refreshed.stdout + refreshed.stderr);
  const c = await launchChrome(chromePath);
  try {
    const { send, on, close } = await connectCDP(c.wsUrl);
    const errors = [];
    on('Runtime.exceptionThrown', (p) => errors.push(p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text));
    on('Runtime.consoleAPICalled', (p) => { if (p.type === 'error') errors.push((p.args ?? []).map((a) => a.value ?? a.description).join(' ')); });
    const { sessionId } = await openPage(send, `file://${page}#products`);
    await waitForTrue(send, sessionId, FILE_PAGE_LOADED);
    const run = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true }, sessionId)).result.value;
    const until = untilWith(run, errors);
    await until(`document.querySelectorAll('[data-prod-row]').length`, (n) => n === 2, 'the two products listed');
    // Each row opened by a script written out in full here, never one put together from a value.
    const OPEN = {
      'Acme Copy': `(function () { var r = [...document.querySelectorAll('[data-prod-row]')].find(function (x) { return x.textContent.indexOf('Acme Copy') >= 0; }); r.click(); })()`,
      'Acme Plain': `(function () { var r = [...document.querySelectorAll('[data-prod-row]')].find(function (x) { return x.textContent.indexOf('Acme Plain') >= 0; }); r.click(); })()`,
    };
    const panelOf = async (name) => {
      await run(OPEN[name]);
      const text = await until(`(function () { var p = document.querySelector('#cc-prod-panel .cc-row-detail'); return p ? p.textContent : ''; })()`, (v) => v.length > 20 || errors.length > 0, `the panel of ${name}`);
      assert.deepEqual(errors, [], `no script error opening the panel of ${name}`);
      await run(`(function () { var x = document.querySelector('#cc-prod-panel [data-panel-close]'); if (x) x.click(); })()`);
      return text;
    };
    const withCopy = await panelOf('Acme Copy');
    assert.match(withCopy, /Copy of the system/, 'a product that carries a copy says so');
    assert.match(withCopy, /1\.2\.0/, 'and the release it records');
    assert.match(withCopy, /changed cop/, 'and which of its files are changed');
    const without = await panelOf('Acme Plain');
    assert.doesNotMatch(without, /Copy of the system/, 'a product with none has no such card');
    assert.deepEqual(errors, [], 'no script error opening either panel');
    await close();
  } finally { c.kill?.(); }
});

test('a component whose styles are in its own file uses every token its rules name, its own variables followed for it alone', async () => {
  const { allComponentTokens, tokenUses } = await import('../lib/control-center-data.mjs');
  const styles = { flag: ':host { color: var(--ink) } @media (min-width: 60rem) { .flag--xl { font-family: var(--display) } } .flag { --_pad: var(--space); padding: var(--_pad) } .flag { --flag-slot: var(--line) }', chip: '.chip { padding: var(--_pad) }' };
  const comps = [{ name: 'flag', cls: 'flag' }, { name: 'chip', cls: null }], css = ':root { --display: var(--serif) }';
  assert.deepEqual(allComponentTokens(css, 'flag', [], styles.flag).map((t) => t.var).sort(), ['--_pad', '--display', '--ink']);
  const u = tokenUses(css, comps, styles);
  assert.deepEqual([u['--display'].direct, u['--ink'].direct], [['flag'], ['flag']]);
  assert.deepEqual([u['--serif'].via, u['--space'].via], [[{ name: 'flag', through: '--display' }], [{ name: 'flag', through: '--_pad' }]]);
  // Past a variable of its own, what the token it names points at came through that token, never as if bound to it.
  const past = tokenUses(':root { --quiet: var(--stone) }', [{ name: 'flag', cls: null }], { flag: '.flag { --flag-slot: var(--quiet) }' });
  assert.deepEqual([past['--quiet'].via, past['--stone'].via], [[{ name: 'flag', through: '--flag-slot' }], [{ name: 'flag', through: '--quiet' }]]);
  assert.deepEqual(u['--line'].via, [{ name: 'flag', through: '--flag-slot' }], 'a variable it sets for its slot is a use');
  assert.deepEqual(allComponentTokens('.flag { gap: var(--gap) }', 'flag', []).map((t) => t.var), ['--gap']);
  assert.deepEqual(allComponentTokens(css, null), []);
});

test('what the code says of a prop is drawn, not printed: its marks, its list, and the rest behind More', () => {
  const js = templateText(), at = js.indexOf('function apiSays(');
  assert.ok(at > 0);
  const apiSays = new Function('esc', `${js.slice(at, js.indexOf('function apiHTML(', at))}; return apiSays;`)((x) => String(x).replace(/&/g, '&amp;').replace(/</g, '&lt;'));
  assert.equal(apiSays(''), '');
  assert.match(apiSays('The `<tile>` it is, *never* two.'), /<code>&lt;tile><\/code> it is, <em>never<\/em> two\./);
  const listed = apiSays('How big it is - **small** the least room - **large** the most');
  assert.match(listed, /How big it is<ul hidden><li><b>small<\/b> the least room<\/li><li><b>large<\/b> the most<\/li><\/ul>/);
  assert.match(listed, /data-pills-more>More</);
  // A long one stops at a sentence, never inside a mark nor after an abbreviation.
  const long = apiSays(`What stands beside the words, e.g. a mark of the pier, or \`tile. small\` where there is none. ${'It keeps its own room and never moves the words. '.repeat(4)}`);
  assert.match(long, /<code>tile\. small<\/code> where there is none\.<span hidden>/);
  assert.doesNotMatch(apiSays('Short and whole.'), /More/);
});

test('picking findings into one plan is gone from every page (the owner\'s, 28 December 2026)', () => {
  assert.doesNotMatch(templateText(), /Pick rows|Pick all like these|Send one plan|cc-pick-(?:start|bar|n)\b|data-pick-(?:start|done|send|like)\b/);
});
