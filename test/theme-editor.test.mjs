// The theme editor: the control center's own editor for a new theme of the system (templates/control-center/js/36-theme-editor.js),
// with the themes it starts from read by the build (lib/theme-editor.mjs): the team's store first, then the person's own
// themes folder (controlCenter.themes: <folder>/<system>/), never the system's project.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { homedir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { systemSlug, themesFolder, ownThemeDirs, readThemes, editorData, THEMES_HOME } from '../lib/theme-editor.mjs';
import { templateText } from '../lib/control-center-template.mjs';
import { fixtureProject, budget, tempDir } from './helpers.mjs';
import { slashed } from '../lib/shown-path.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));

test('the themes folder is the person\'s own, one subfolder per system, and a theme is read once, the first folder winning', () => {
  assert.equal(systemSlug({ name: 'Acme DS' }), 'acme-ds');
  assert.equal(systemSlug({}), 'system');
  assert.equal(themesFolder({}), THEMES_HOME, 'without a setting, a folder of the engine\'s own beside its other files');
  assert.match(THEMES_HOME, /^~\/\.claude\//);
  assert.equal(themesFolder({ controlCenter: { themes: '~/themes' } }), '~/themes');
  const root = tempDir('editor-dirs-');
  const dirs = ownThemeDirs(root, { name: 'Acme DS', controlCenter: { themes: 'kept', modules: [{ path: 'tools/m', data: 'tools/m-data' }, 'tools/n'] } });
  assert.deepEqual(dirs, [join(root, 'kept', 'acme-ds'), join(root, 'tools', 'm-data', 'acme-ds'), join(root, 'tools', 'n', 'data', 'acme-ds')], 'the themes folder, then each module\'s data folder');
  const a = join(root, 'a'), b = join(root, 'b');
  mkdirSync(a, { recursive: true }); mkdirSync(b, { recursive: true });
  writeFileSync(join(a, 'ocean.theme.json'), JSON.stringify({ id: 'ts1', name: 'Ocean', changed: '2026-11-02' }));
  writeFileSync(join(b, 'ocean-old.theme.json'), JSON.stringify({ id: 'ts1', name: 'Ocean (old)', changed: '2026-11-01' }));
  writeFileSync(join(b, 'dusk.theme.json'), JSON.stringify({ id: 'ts2', name: 'Dusk' }));
  writeFileSync(join(b, 'broken.theme.json'), '{ not json');
  assert.deepEqual(readThemes([a, b, join(root, 'none')]).map((t) => `${t.file}:${t.name}`), ['ocean.theme.json:Ocean', 'dusk.theme.json:Dusk'], 'one by its id, a file that is not JSON left out, a folder not there read as empty');
});

test('the page is told the folder as the setup writes it, never this computer\'s full path', () => {
  const root = tempDir('editor-data-');
  const own = join(homedir(), '.claude-editor-test-never-there');
  const d = editorData(root, { name: 'Acme', controlCenter: { themes: own } });
  assert.equal(d.system, 'acme');
  assert.equal(d.folder, '~/.claude-editor-test-never-there');
  assert.deepEqual(d.files, []);
  const store = join(root, 'store');
  mkdirSync(store, { recursive: true }); writeFileSync(join(store, 'team.theme.json'), JSON.stringify({ id: 'ts9', name: 'Team' }));
  mkdirSync(join(root, 'kept', 'acme'), { recursive: true }); writeFileSync(join(root, 'kept', 'acme', 'mine.theme.json'), JSON.stringify({ id: 'ts8', name: 'Mine' }));
  assert.deepEqual(editorData(root, { name: 'Acme', controlCenter: { themes: 'kept' } }, { storeDir: store }).files.map((t) => t.name), ['Team', 'Mine'], 'the team\'s store first, then the person\'s own');
});

test('the editor is the page\'s own: its script after the page\'s, its themes in a data block of their own, and nothing it draws names one system', () => {
  const page = templateText();
  assert.ok(page.indexOf('id="cc-theme-editor-data"') > page.indexOf('route();'), 'after the page\'s script, which it builds on');
  assert.match(page, /<script type="application\/json" id="cc-theme-editor-data">\/\*\{\{THEME_EDITOR\}\}\*\/<\/script>/);
  const src = readFileSync(join(ENGINE, 'templates', 'control-center', 'js', '36-theme-editor.js'), 'utf8');
  assert.doesNotMatch(src, /moduleData|data-cc-module|brand-logo|menu\(primary\|secondary\)/, 'no module\'s wiring, no class or token name of one system');
  // What a page with Showroom screens relies on, read from the source (the fixture here has none): screens side by side
  // only when the page's data asks, a component found by the Figma name its screen marks it with, a shorthand's token
  // read from the rule's text, and the app's background never picked.
  assert.match(src, /EDITOR\.row && shown\.length > 1/);
  assert.match(src, /getAttribute\('data-figma'\)/);
  assert.match(src, /String\(r\.style\.cssText\)\.split/);
  assert.doesNotMatch(src, /appPick\(\)/);
});

test('the theme editor in the page: New theme opens its starts, From scratch its form, and a theme made is applied, kept and named in the link', { timeout: budget(300000) }, async (t) => {
  const { findChrome, launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED } = await import('../lib/cdp.mjs');
  const chromePath = findChrome({ playwright: true });
  if (!chromePath || typeof WebSocket === 'undefined') { t.skip('no Chrome'); return; }
  const dir = fixtureProject(join(ENGINE, 'test', 'fixtures', 'tidepool-figma'), 'tp-editor-');
  const ref = join(ENGINE, 'test', 'skill-evals', 'build-reference');
  for (const p of ['src/styles/tokens.css', 'src/components/chip.css', 'src/components/Chip.jsx']) { mkdirSync(dirname(join(dir, p)), { recursive: true }); writeFileSync(join(dir, p), readFileSync(join(ref, p), 'utf8')); }
  // A theme kept in the person's own themes folder, outside the project: the build puts it into the page.
  const cfg0 = JSON.parse(readFileSync(join(dir, 'ds-config.json'), 'utf8')), themes = tempDir('editor-themes-'), sys = systemSlug(cfg0);
  mkdirSync(join(themes, sys), { recursive: true });
  writeFileSync(join(themes, sys, 'harbour.theme.json'), JSON.stringify({ id: 'tsharbour', v: 6, name: 'Harbour', base: '', brief: { primary: '#0f766e' }, css: 'html[data-ts-theme="tsharbour"][data-ts-theme] .cc-layout { --editor-test: 1; }', changed: '2026-11-01T00:00:00.000Z' }));
  writeFileSync(join(dir, 'ds-config.json'), JSON.stringify({ ...cfg0, controlCenter: { ...(cfg0.controlCenter ?? {}), themes } }));
  const built = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center', '--no-a11y-bake'], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  assert.equal(built.status, 0, built.stdout + built.stderr);
  const page = join(dir, '.design-system-engine-out', 'control-center', 'index.html');
  // On in every page the engine builds, as built (the owner's, 27 December 2026).
  const c = await launchChrome(chromePath);
  try {
    const { send, on, close } = await connectCDP(c.wsUrl);
    const errors = []; on('Runtime.exceptionThrown', (p) => errors.push(p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text));
    const { sessionId } = await openPage(send, `file://${page}?theme=harbour`);
    await waitForTrue(send, sessionId, FILE_PAGE_LOADED);
    const run = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId)).result.value;
    const until = async (expr, ok = Boolean) => { const end = Date.now() + budget(30000); let v; while (Date.now() < end) { v = await run(expr); if (ok(v)) return v; await new Promise((r) => setTimeout(r, 100)); } assert.fail(`never ready: ${String(v).slice(0, 300)}`); };
    // The theme from the folder is in the page, and the link that names it opens with it applied.
    assert.equal(await until(`document.documentElement.getAttribute('data-ts-theme')`), 'tsharbour', 'the link\'s theme applied');
    assert.match(await run(`document.getElementById('cc-ts-applied').textContent`), /--editor-test: 1/, 'its CSS over the system');
    // A draft an older page kept with a start no longer offered: the page opens as any other, and so does its editor.
    await run(`localStorage.setItem('cc-theme-draft:' + '${sys}', JSON.stringify({ source: 'figma', name: 'Old draft', url: 'https://www.figma.com/design/abcdefghij1234', brief: null })); window.__before = true; location.reload()`);
    // Asked while the page reloads, Chrome can answer that it navigated: that is the reload, so it is asked again.
    assert.ok(await waitForTrue(send, sessionId, `!window.__before && document.readyState === 'complete' && !!window.CC?.themes`, { attempts: 600, tolerateErrors: true }), 'the page loaded again');
    // The top bar only says what is viewed, in a system with no brands too: a theme is made from the Themes page's +.
    assert.equal(await run(`[...document.querySelectorAll('#cc-controlbar button, #cc-controlbar [role="option"]')].filter((x) => /(new|create).*theme/i.test(x.textContent + ' ' + (x.getAttribute('aria-label') || ''))).length`), 0, 'no way to make a theme in the top bar');
    await run(`location.hash = '#themes'`); await until(`!!document.querySelector('#themes .cc-th-new [data-menu-open]')?.offsetParent`);   // the page shown, not only its button there
    // Opened and read in one step: a page that scrolls as it settles shuts a menu left open.
    assert.deepEqual(await run(`(() => { document.querySelector('#themes .cc-th-new [data-menu-open]').click(); const m = document.getElementById('cc-th-start'); return m.hidden ? null : [...m.querySelectorAll('[role="menuitem"]')].filter((x) => !x.hasAttribute('data-back')).map((x) => x.textContent.trim()); })()`), ['From another theme', 'Standard', 'Harbour', 'From scratch'], 'two starts and no other (the owner\'s, 28 December 2026)');
    // One asked for by the name of a start not offered opens From scratch, never an empty form.
    const formShown = `(() => { const p = document.getElementById('cc-theme-panel'); return p && !p.hidden && p.querySelector('#ts-name')?.offsetParent ? [...p.querySelectorAll('[data-pane]')].filter((x) => !x.hidden).map((x) => x.dataset.pane).filter((x, i, all) => all.indexOf(x) === i).join() : null; })()`;
    for (const kind of ['', 'figma', 'file', 'references']) {
      await run(`CC.themes.make('${kind}', document.querySelector('#themes .cc-th-new [data-menu-open]'))`);
      assert.equal(await until(formShown), 'scratch', `asked for "${kind}"${kind ? '' : ', the draft\'s own'}`);
      await run(`document.querySelector('#cc-theme-panel .cc-ts-actions [data-ts="cancel"]').click()`);
      await until(`(() => { const p = document.getElementById('cc-theme-panel'); return !p || p.hidden || !p.classList.contains('is-open') && !p.offsetParent; })()`);
    }
    await run(`document.querySelector('#themes .cc-th-new [data-menu-open]').click()`);
    await run(`document.querySelector('#cc-th-start [data-key="scratch"]').click()`);
    assert.equal(await until(`(() => { const p = document.getElementById('cc-theme-panel'); return p && !p.hidden && p.querySelector('#ts-name') ? [...p.querySelectorAll('.cc-ts-pick-head [data-te-view]')].map((x) => x.textContent.trim() + (x.getAttribute('aria-selected') === 'true' ? '*' : '')).join() : null; })()`), 'Basics*,Tokens,Components', 'From scratch opens its form, on the basics');
    // A name is asked for first.
    await run(`document.querySelector('#cc-theme-panel [data-ts="create"]').click()`);
    assert.equal(await run(`document.getElementById('ts-name-error').textContent`), 'Give the theme a name.');
    // Every number field: − before it, + after it, whole pixels; Reset changes puts the editor back as it opened.
    const radius = () => run(`document.getElementById('ts-btn-r-num').value`);
    const r0 = await radius();
    assert.equal(await run(`document.querySelector('#cc-theme-panel .cc-ts-actions [data-ts="reset"]').disabled`), true, 'Reset changes asleep until there is a change');
    assert.equal(await run(`(() => { const box = document.getElementById('ts-btn-r-num').closest('.cc-ts-num'); return [...box.querySelectorAll('.cc-ts-step-btn')].map((b) => b.dataset.step).join(); })()`), '-1,1', 'a − and a + in the field');
    await run(`document.getElementById('ts-btn-r-num').closest('.cc-ts-num').querySelector('[data-step="1"]').click()`);
    assert.equal(+(await radius()), +r0 + 1, 'the + adds one');
    await run(`(() => { const i = document.getElementById('ts-btn-r-num'); i.value = '11.6'; i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    assert.ok(await run(`!!document.querySelector('#cc-theme-panel .cc-ts-actions [data-ts="reset"]')`), 'Reset changes in the top bar');
    await until(`!document.querySelector('#cc-theme-panel .cc-ts-actions [data-ts="reset"]').disabled`);   // a change wakes Reset
    await run(`document.querySelector('#cc-theme-panel .cc-ts-actions [data-ts="reset"]').click()`);
    assert.equal(await until(`(() => { const d = document.querySelector('dialog.cc-dialog[open]'); return d ? d.querySelector('h2').textContent : null; })()`), 'Reset changes?', 'it asks first');
    await run(`document.querySelector('dialog.cc-dialog[open] [data-yes]').click()`);
    await until(`!document.querySelector('dialog.cc-dialog') || null`);
    assert.equal(await until(`document.getElementById('ts-btn-r-num') && document.getElementById('ts-btn-r-num').value`), r0, 'back as it opened');
    // Named and made: the folder is asked for (cancelled here, so no file is written: Download instead would put one in the
    // real Downloads folder on every run), and the theme is kept, applied and in the link.
    await run(`(() => { const n = document.getElementById('ts-name'); n.value = 'Coral Reef'; n.dispatchEvent(new Event('input', { bubbles: true })); const p = document.getElementById('ts-primary-hex'); p.value = '#e11d48'; p.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('#cc-theme-panel [data-ts="create"]').click(); })()`);
    const asked = await until(`(() => { const d = document.querySelector('dialog.cc-dialog[open]'); return d ? d.textContent : null; })()`);
    assert.ok(asked.includes(`${slashed(themes.replace(homedir(), '~'))}/${sys}`), 'the folder named as the setup writes it: ' + asked);
    await run(`document.querySelector('dialog.cc-dialog[open]').dispatchEvent(new Event('cancel', { cancelable: true }))`);
    const kept = JSON.parse(await until(`localStorage.getItem('cc-ts-themes:' + '${sys}')`, (v) => v && v.includes('Coral Reef')));
    const made = kept.find((x) => x.name === 'Coral Reef');
    assert.ok(made && made.brief.primary === '#e11d48' && /data-ts-theme="/.test(made.css), 'kept with what was chosen, and its CSS worked out');
    assert.deepEqual(kept.map((x) => x.name), ['Harbour', 'Coral Reef'], 'beside the one from the folder');
    // The editor never invents a rule: every declaration a theme makes is one of the system's tokens given a value.
    const decls = [...made.css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/\{([^{}]*)\}/g)].flatMap((m) => m[1].split(';').map((d) => d.trim()).filter(Boolean));
    assert.deepEqual(decls.filter((d) => !d.startsWith('--')), [], 'only tokens, never a property of the editor\'s own');
    assert.equal(await until(`document.documentElement.getAttribute('data-ts-theme')`, (v) => v === made.id), made.id, 'applied at once');
    assert.equal(await run(`new URL(location.href).searchParams.get('theme')`), 'coral-reef', 'and named in the link, so it opens the same page');
    assert.equal(await run(`document.getElementById('cc-theme-panel').hidden || !document.getElementById('cc-theme-panel').classList.contains('is-open')`), true, 'the panel closed');
    assert.deepEqual(errors, [], 'the page threw nothing');
    close();
  } finally { c.kill(); }
});

// A system may list a size first (its modes are breakpoints) and its colours Dark before Light: each colour is still read in
// its own mode, so a changed primitive reaches what follows it, in the mode it was changed in.
test('light and dark are read by name: sizes listed first, and colours Dark before Light', { timeout: budget(300000) }, async (t) => {
  const { findChrome, launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED } = await import('../lib/cdp.mjs');
  const chromePath = findChrome({ playwright: true });
  if (!chromePath || typeof WebSocket === 'undefined') { t.skip('no Chrome'); return; }
  const dir = fixtureProject(join(ENGINE, 'test', 'fixtures', 'tidepool-figma'), 'tp-modes-');
  const ref = join(ENGINE, 'test', 'skill-evals', 'build-reference');
  for (const p of ['src/components/chip.css', 'src/components/Chip.jsx']) { mkdirSync(dirname(join(dir, p)), { recursive: true }); writeFileSync(join(dir, p), readFileSync(join(ref, p), 'utf8')); }
  // The ramp runs the other way in dark; the chip follows one step in light and another in dark.
  const ramp = { 100: ['#1c1c1c', '#fafafa'], 300: ['#404040', '#bfbfbf'], 500: ['#828282', '#878787'], 700: ['#d6d6d6', '#303030'], 900: ['#ffffff', '#1c1c1c'] };
  const css = (i, chip) => Object.entries(ramp).map(([k, v]) => `  --neutral-${k}: ${v[i]};\n`).join('') + `  --chip-background: var(--neutral-${chip});\n  --ink-primary: var(--neutral-300);\n`;
  mkdirSync(join(dir, 'src', 'styles'), { recursive: true });
  writeFileSync(join(dir, 'src', 'styles', 'tokens.css'), `:root {\n${css(0, 900)}  --radii-button: 8px;\n}\n:root[data-theme="dark"] {\n${css(1, 700)}}\n`);
  const colour = (figma, name, values, aliases) => ({ figma, var: name, collection: 'Colours', type: 'colour', modes: ['Dark', 'Light'], values, ...(aliases ? { aliases } : {}) });
  const allVars = [
    { figma: 'radii/button', var: '--radii-button', collection: 'Sizing', type: 'radius', modes: ['Phone', 'Tablet', 'Laptop', 'Desktop'], values: ['8px', '8px', '8px', '8px'] },
    ...Object.entries(ramp).map(([k, [light, dark]]) => colour(`primitives/Neutral ${k}`, `--neutral-${k}`, [dark, light])),
    colour('chip/background/color', '--chip-background', ['#303030', '#ffffff'], ['primitives/Neutral 700', 'primitives/Neutral 900']),
    colour('ink/primary/color', '--ink-primary', ['#bfbfbf', '#404040'], ['primitives/Neutral 300', 'primitives/Neutral 300']),
  ];
  const built = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center', '--no-a11y-bake'], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  assert.equal(built.status, 0, built.stdout + built.stderr);
  const page = join(dir, '.design-system-engine-out', 'control-center', 'index.html');
  const mark = '<script type="application/json" id="cc-theme-editor-data">', html = readFileSync(page, 'utf8');
  assert.ok(html.includes(mark));
  const sys = systemSlug(JSON.parse(readFileSync(join(dir, 'ds-config.json'), 'utf8')));
  // A theme made before, with one step of the ramp changed in light: From scratch starts from the system's own values, so a
  // change is carried by a theme that is edited.
  const saved = [{ id: 'tsmint', v: 6, name: 'Mint', base: '', css: '', changed: '2026-11-01T00:00:00.000Z', brief: { name: 'Mint', tokens: { light: { '--neutral-900': '#cfe8dc' }, dark: {}, all: {}, text: {}, bp: {}, detached: {}, alias: {} } } }];
  // The chip placed in the preview, as the plan of a whole system places its components: a theme's values are read there.
  const plan = /"specimen":\{"sections":\[.*?\](?=,"composition")/.exec(html)?.[0]; assert.ok(plan, 'the page holds the preview\'s plan');
  writeFileSync(page, html.replace(mark, () => `<script>window.CC.allVars = ${JSON.stringify(allVars)}; window.CC.tokens.colors = ${JSON.stringify([{ items: [{ figma: 'ink/primary/color', var: '--ink-primary', values: { light: '#404040', dark: '#bfbfbf' } }] }])}; localStorage.setItem('cc-ts-themes:' + ${JSON.stringify(sys)}, ${JSON.stringify(JSON.stringify(saved))});</script>` + mark).replace(plan, '"specimen":{"sections":[{"components":["chip"]}]'));
  const c = await launchChrome(chromePath);
  try {
    const { send, on, close } = await connectCDP(c.wsUrl);
    const errors = []; on('Runtime.exceptionThrown', (p) => errors.push(p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text));
    const { sessionId } = await openPage(send, `file://${page}`);
    await waitForTrue(send, sessionId, FILE_PAGE_LOADED);
    const run = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId)).result.value;
    const until = async (expr) => { const end = Date.now() + budget(30000); let v; while (Date.now() < end) { v = await run(expr); if (v) return v; await new Promise((r) => setTimeout(r, 100)); } assert.fail(`never ready: ${expr}`); };
    await run(`location.hash = '#themes'`); await until(`!!document.querySelector('#themes .cc-th-new [data-menu-open]')?.offsetParent`);   // the page shown, not only its button there
    await run(`(() => { document.querySelector('#themes .cc-th-new [data-menu-open]').click(); document.querySelector('#cc-th-start:not([hidden]) [data-key="scratch"]').click(); })()`);
    await until(`!!document.getElementById('ts-primary-d-hex')?.value`);
    assert.deepEqual(await run(`['ts-primary-hex', 'ts-primary-d-hex'].map((id) => document.getElementById(id).value)`), ['#404040', '#bfbfbf'], 'an unchanged colour shows the system\'s own value in each mode');
    await run(`document.querySelector('#cc-theme-panel .cc-ts-actions [data-ts="cancel"]').click()`);
    await until(`!document.getElementById('cc-theme-panel').classList.contains('is-open')`);
    await run(`CC.themes.edit('tsmint', document.body)`);
    await until(`document.getElementById('ts-name')?.value === 'Mint' && document.getElementById('cc-theme-panel').classList.contains('is-open')`);
    await run(`(() => { const n = document.getElementById('ts-name'); n.value = 'Mint tea'; n.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    await until(`!document.querySelector('#cc-theme-panel [data-ts="create"]').disabled`);
    await run(`document.querySelector('#cc-theme-panel [data-ts="create"]').click()`);
    const kept = JSON.parse(await until(`(() => { const k = Object.keys(localStorage).find((x) => x.startsWith('cc-ts-themes:') && localStorage.getItem(x).includes('Mint tea')); return k ? localStorage.getItem(k) : null; })()`));
    // A theme's CSS says light first, then dark.
    const [light, dark] = [...kept.find((x) => x.name === 'Mint tea').css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/\{([^{}]*)\}/g)].map((m) => m[1]);
    assert.match(light, /--neutral-900: #cfe8dc/, 'the step changed, in light');
    assert.match(light, /--chip-background: var\(--neutral-900\)/, 'and what follows it in light goes with it');
    assert.match(dark, /--neutral-900: #1c1c1c/, 'in dark the step keeps the system\'s own value');
    assert.doesNotMatch(dark, /--chip-background/, 'and the chip, which follows another step there, is left alone');
    assert.deepEqual(errors, [], 'the page threw nothing');
    close();
  } finally { c.kill(); }
});

// A token linked to one of the system's colours keeps a link per mode: the Light chip and the Dark chip each point their own
// mode, and picking for one never moves the other (the owner's, 17 November 2026). A theme saved before, with one name for
// both modes, still reads as both.
test('a linked colour\'s Light and Dark are pointed apart: picking for one mode leaves the other', () => {
  const src = readFileSync(join(ENGINE, 'templates', 'control-center', 'js', '36-theme-editor.js'), 'utf8');
  const fn = (name) => /^ {2}(function [\s\S]*?\{[^\n]*\})$/m.exec(src.split('\n').find((l) => l.startsWith(`  function ${name}(`)))[1];
  const { linkIn, linkSet } = new Function(`${fn('linkIn')}\n${fn('linkSet')}\nreturn { linkIn, linkSet };`)();
  // An older theme: one name, both modes.
  assert.equal(linkIn('--blue-500', 'light'), '--blue-500');
  assert.equal(linkIn('--blue-500', 'dark'), '--blue-500');
  // Dark picked on its own: light keeps what it followed.
  const dark = linkSet('--blue-500', 'dark', '--blue-200');
  assert.deepEqual(dark, { light: '--blue-500', dark: '--blue-200' });
  // Then light: dark stays as picked.
  const both = linkSet(dark, 'light', '--blue-700');
  assert.deepEqual(both, { light: '--blue-700', dark: '--blue-200' });
  assert.deepEqual(dark, { light: '--blue-500', dark: '--blue-200' }, 'the link before is not changed in place');
  // A mode never picked follows the system's own link (nothing of the theme's).
  assert.equal(linkIn(linkSet(undefined, 'dark', '--blue-200'), 'light'), undefined);
  // No mode named (a colour with one mode only): one name for all, as before.
  assert.equal(linkSet({ light: '--a', dark: '--b' }, null, '--c'), '--c');
  // The page uses them: each chip says its mode, the theme writes each mode its own link, a pick changes its mode only.
  assert.match(src, /data-kind="colour" data-mode="' \+ md \+ '" data-linked="/, 'each chip names its mode');
  assert.match(src, /var to = linkIn\(tk\.alias\[k\], mode\); if \(to\)/, 'the theme writes the mode\'s own link');
  assert.match(src, /tokOver\.alias\[tv\] = linkSet\(tokOver\.alias\[tv\], pm, /, 'a pick moves its mode only');
  assert.match(src, /var aliasOf = function \(v, md\)/, 'a chip names what its own mode follows');
});

// One field for a size per breakpoint and one for a colour, in the theme editor and the token editor alike: wide enough for
// its number and its breakpoint's name, and both editors built on one frame.
test('the two editors share one frame and one field, and a breakpoint\'s field is never narrower than 136px', () => {
  const css = (f) => readFileSync(join(ENGINE, 'templates', 'control-center', 'css', f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const px = (v, u) => parseFloat(v) * (u === 'rem' ? 16 : 1), widths = [];
  for (const f of ['10-theme-editor.css', '19-editors.css']) for (const m of css(f).matchAll(/([^{}]*bps[^{}]*)\{([^{}]*)\}/g)) for (const w of m[2].matchAll(/grid-template-columns:[^;]*?minmax\(([\d.]+)(px|rem)/g)) widths.push([px(w[1], w[2]), m[1].trim()]);
  assert.ok(widths.length >= 2, 'the fields\' own rules are read');
  assert.deepEqual(widths.filter(([w]) => w < 136), [], 'no rule lets a breakpoint\'s field go under 136px');
  assert.doesNotMatch(css('08-foundations.css'), /\.cc-wi \.cc-ts-pair/, 'the token editor has no colour field of its own');
  const js = (f) => readFileSync(join(ENGINE, 'templates', 'control-center', 'js', f), 'utf8');
  assert.match(js('36-theme-editor.js'), /CC\.editorFrame\(panel\.el\)/);
  assert.match(js('12-dependencies.js'), /editorFrame\(panel\.el\)/);
});

test('a file of a build is never named in the page\'s own source: its name is what it holds, another in every build', () => {
  const dir = join(ENGINE, 'templates', 'control-center', 'js');
  for (const f of readdirSync(dir)) assert.doesNotMatch(readFileSync(join(dir, f), 'utf8'), /\.(?:later|part|data)\.[0-9a-f]{10}\.js/, f);
  const js = readFileSync(join(dir, '36-theme-editor.js'), 'utf8'), at = js.indexOf('var got = function (ok)'), src = js.slice(at, js.indexOf('\n    };', at));
  const run = (loads) => { const products = [{ key: 'shop', page: '' }], said = [], wait = { firstChild: { textContent: '' } };
    new Function('PROD', 'CC', 'key', 'wait', 'called', 'go', src)({ key: 'shop', pages: null }, { products, needLater: (k, done) => { said.push(k); if (loads) products[0].page = '<p>Shop</p>'; done(loads); return true; } }, 'shop', wait, 'Shop', () => said.push('opened'));
    return [...said, wait.firstChild.textContent]; };
  assert.deepEqual(run(true), ['productPages', 'opened', '']);
  assert.deepEqual(run(false), ['productPages', 'Shop could not be opened']);
});
