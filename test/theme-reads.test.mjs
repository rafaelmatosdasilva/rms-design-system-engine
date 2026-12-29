// The tokens a system's own CSS reads that its list does not hold (lib/read-tokens.mjs): a text size, a button's corners, a
// height. A theme sets each under the name the CSS has already, as it sets any other token, and nothing else.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { budget, fixtureProject, tempDir } from './helpers.mjs';
import { readTokens, drawnCss } from '../lib/read-tokens.mjs';
import { editorSettings, sassFontSetting } from '../lib/sass-settings.mjs';
import { findChrome, launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED } from '../lib/cdp.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const STACK = "'Shelf Sans', system-ui, sans-serif";
// A value put into the page's code, with nothing in it that could end a string or a script.
const asCode = (v) => JSON.stringify(v).replace(/[<>/\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
const named = (rows) => Object.fromEntries(rows.map((r) => [r.var, r]));

test('what the CSS reads from outside is a token: its name, what it sets, and the value the CSS gives it', () => {
  const by = named(readTokens(`/* .old { font-size: var(--old-size, 1px); } */
:root { --tile-height-m: 40px; }
.tile { --tile-height-local: clamp(24px, var(--tile-height, var(--tile-height-m)), 64px); height: var(--tile-height-local); font-size: var(--body-size, 0.875rem); font-weight: var(--body-weight, 400); letter-spacing: var(--body-letter, 0); padding-inline: calc(var(--tile-pad, 16px) - 1px); }
.button { border-radius: var(--button-corner-start, var(--button-corner, 0)); }`));
  assert.deepEqual(Object.keys(by), ['--body-size', '--body-weight', '--body-letter', '--button-corner', '--button-corner-start', '--tile-height', '--tile-height-m', '--tile-pad']);
  const of = (v) => [by[v].group, by[v].type, by[v].values[0]];
  assert.deepEqual(of('--body-size'), ['Text size', 'typography', '0.875rem']);
  assert.deepEqual(of('--tile-height-m'), ['Heights', 'size', '40px'], 'what feeds one a component sets on itself, never that one');
  assert.deepEqual(of('--body-letter'), ['Letter spacing', 'typography', '0px'], 'a length written 0 is one still');
  assert.deepEqual(of('--tile-pad'), ['Inner padding', 'spacing', '16px']);
  assert.deepEqual([by['--button-corner-start'].aliases, by['--button-corner-start'].values[0]], [['button-corner'], '0px'], 'one that falls back to another follows it');
  assert.equal(by['--body-size'].fallback, true, 'given by the CSS as a fallback alone'); assert.equal(by['--tile-height-m'].fallback, undefined);
});

test('one the page knows, one with no value of its own and one a theme could not reach are left out', () => {
  const css = ['.a { font-size: var(--known, 14px); } .a { font-size: var(--two-ways, 14px); } .b { font-size: var(--two-ways, 16px); } .c { font-size: var(--no-value); }',
    '.d { height: var(--limit-max, 80px); width: var(--wide, 10px); height: var(--caret-width, 8px); } .e { color: var(--ink, #111111); }',
    ':root { --by-size: 14px; } @media (min-width: 600px) { :root { --by-size: 16px; } } .f { font-size: var(--by-size); }',
    '.g { --step: var(--known); font-size: var(--step, 14px); }'];
  assert.deepEqual(readTokens(css, { known: ['--known'] }), []);
  // The styles components keep in their shadow roots are read with the page's, a minified number among them.
  const both = named(readTokens(['.a { font-size: var(--body, 0.875rem); }', ':host { font-size: var(--body,.875rem); } .in { font-size: var(--inside, 12px); }']));
  assert.deepEqual([both['--body'].values[0], both['--inside'].values[0]], ['0.875rem', '12px']);
});

test('the sheets components share are read whole, a rule inside a media query with it', () => {
  const lit = '@media (min-width: 40em) { .a { color: red } .b { font-size: var(--shelf-small-size, 12px) } }', two = '.a { color: red } .c { border-radius: var(--shelf-corner, 2px) }';
  const view = { sheets: { lit, two }, components: [{ renders: [{ markup: '<style data-dse-adopted="lit"></style><style>.d{height:var(--shelf-row, 40px)}</style>' }, {}] }, {}] };
  assert.deepEqual(drawnCss(view), [lit, two, '.d{height:var(--shelf-row, 40px)}']);
  assert.deepEqual(readTokens(drawnCss(view)).map((r) => r.var).sort(), ['--shelf-corner', '--shelf-row', '--shelf-small-size']);
  assert.deepEqual(drawnCss({}), []);
});

test('the Sass setting a font family comes from is named only when it is certain', () => {
  const root = tempDir('sass-font-'), put = (f, text) => { mkdirSync(dirname(join(root, f)), { recursive: true }); writeFileSync(join(root, f), text); };
  put('package.json', '{ "name": "@shelf/react" }');
  assert.equal(sassFontSetting(root, STACK), null, 'none: nothing is named');
  put('node_modules/@shelf/type/scss/_family.scss', `// $old: ${STACK} !default;\n$families: (\n  'mono': unquote("'Shelf Mono', monospace"),\n  'sans':\n    string.unquote(\n      "${STACK}"\n    ),\n) !default;\n$fixed: ${STACK};\n@mixin x { $inner: ${STACK} !default; }\n`);
  assert.deepEqual(sassFontSetting(root, '"Shelf Sans", system-ui, sans-serif'), { name: '$families', key: 'sans', from: '@shelf/type', stack: '"Shelf Sans", system-ui, sans-serif' }, 'an entry of a map that can be set, never a comment, a value nobody can set or one inside a mixin');
  assert.equal(sassFontSetting(root, "'Shelf Sans'"), null, 'one name alone is not enough to be sure');
  assert.equal(editorSettings(root, { typeFromCode: { family: STACK } }).settings.font.key, 'sans', 'the editor is told it');
  assert.deepEqual(editorSettings(root, { typeFromCode: { family: STACK }, tokens: { typeFamily: { var: '--face' } } }), {}, 'never where a token holds the family');
  put('node_modules/@other/type/_family.scss', `$sans: ${STACK} !default;`);
  put('node_modules/@shelf/grid/scss/vendor/type/_family.scss', `$sans: ${STACK} !default;`);
  assert.equal(sassFontSetting(root, STACK).name, '$families', 'another system\'s package and a copy kept in one are not read');
  put('src/_type.scss', `$font-family: ${STACK} !default;`);
  assert.equal(sassFontSetting(root, STACK), null, 'two that could be it: neither is named');
});

const SHEET = `
:root { --shelf-height-m: 40px; --shelf-pad: 16px; }
.shelf-tile { font-family: ${STACK}; font-size: var(--shelf-body-size, 1rem); font-weight: var(--shelf-body-weight, 400); --shelf-tile-height-local: clamp(20px, var(--shelf-height-m), 64px); height: var(--shelf-tile-height-local); padding: 0 var(--shelf-pad); }
.shelf-button { border-radius: var(--shelf-button-corner, 0); font-size: calc(var(--shelf-label-size, 10px) * 2); }
.shelf-lost { font-size: var(--shelf-lost-size, 10px); min-height: var(--shelf-held, 20px); }
p.shelf-lost { font-size: 12px; }
.shelf-scoped[data-v-1a2b3c4d], .shelf-scoped[_ngcontent-abc-c12] { font-size: var(--shelf-body-size, 1rem); }
.shelf-undrawn { line-height: var(--shelf-inside-line, 20px); }
`;
const MARKUP = ['<div class="shelf-tile">Tile</div><button class="shelf-button">Button</button><p class="shelf-lost">Lost</p>',
  '<div class="shelf-scoped" data-v-1a2b3c4d>Vue</div><div class="shelf-scoped" _ngcontent-abc-c12>Angular</div>',
  '<shelf-card><template shadowrootmode="open"><style>:host { --shelf-held: 20px; } .in { font-size: var(--shelf-body-size, 1rem); line-height: var(--shelf-inside-line, 20px); }</style><div class="in">Inside</div></template></shelf-card>'];

// A page of the fixture system, its CSS reading tokens its list does not hold.
function build() {
  const dir = fixtureProject(join(ENGINE, 'test', 'fixtures', 'tidepool-figma'), 'theme-reads-'), ref = join(ENGINE, 'test', 'skill-evals', 'build-reference');
  for (const p of ['src/styles/tokens.css', 'src/components/chip.css', 'src/components/Chip.jsx']) { mkdirSync(dirname(join(dir, p)), { recursive: true }); writeFileSync(join(dir, p), readFileSync(join(ref, p), 'utf8') + (/tokens/.test(p) ? SHEET : '')); }
  const cfg = JSON.parse(readFileSync(join(dir, 'ds-config.json'), 'utf8'));
  writeFileSync(join(dir, 'ds-config.json'), JSON.stringify({ ...cfg, controlCenter: { ...(cfg.controlCenter ?? {}), themes: tempDir('theme-reads-own-') } }));
  const made = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center', '--no-a11y-bake'], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  assert.equal(made.status, 0, made.stdout + made.stderr);
  const page = join(dir, '.design-system-engine-out', 'control-center', 'index.html'), mark = '<script type="application/json" id="cc-theme-editor-data">', html = readFileSync(page, 'utf8');
  assert.ok(html.includes(mark));
  const from = html.indexOf(mark), to = html.indexOf('</script>', from), data = JSON.parse(html.slice(from + mark.length, to)), reads = data.reads;
  Object.assign(data, { settings: { font: { name: '$family', key: null, from: '@shelf/type' } }, specimen: { ...data.specimen, sections: [{ components: ['chip'] }] } });
  const set = `CC.allVars = CC.allVars.filter((v) => v.type === 'colour'); CC.tokens = Object.assign({}, CC.tokens, { radii: [], typeFamily: undefined }); CC.typeFromCode = ${asCode({ family: STACK })}; CC.components[0].renders = ${asCode(MARKUP)}.map((markup) => Object.assign({ props: {} }, (CC.components[0].renders || [])[0], { markup }));`;
  writeFileSync(page, `${html.slice(0, from)}<script>${set.replace(/<\//g, '<\\/')}</script>${mark}${JSON.stringify(data).replace(/<\//g, '<\\/')}${html.slice(to)}`);
  return { page, reads };
}

async function onPage(page, fn) {
  const c = await launchChrome(findChrome({ playwright: true }), { tmpPrefix: 'theme-reads-' });
  try {
    const { send, on, close } = await connectCDP(c.wsUrl), errors = []; on('Runtime.exceptionThrown', (p) => errors.push(p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text));
    const { sessionId } = await openPage(send, `file://${page}`); await waitForTrue(send, sessionId, FILE_PAGE_LOADED);
    const run = async (expression) => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId); assert.ok(!r.exceptionDetails, `${expression}: ${r.exceptionDetails?.exception?.description}`); return r.result.value; };
    const until = async (expr) => assert.ok(await waitForTrue(send, sessionId, expr, { attempts: budget(30000) / 50, intervalMs: 50, tolerateErrors: true }), `never ready: ${expr}`);
    await fn({ run, until }); assert.deepEqual(errors, []); close();
  } finally { c.kill(); }
}
const noChrome = findChrome({ playwright: true }) && typeof WebSocket !== 'undefined' ? false : 'no Chrome';

test('the tokens the CSS reads are settings like any other, in every framework and inside a shadow root, and go in the same files', { skip: noChrome, timeout: budget(300000) }, async () => {
  const { page, reads } = build();
  const mine = reads.filter((r) => /^--shelf/.test(r.var)).map((r) => r.var);
  assert.deepEqual(mine, ['--shelf-body-size', '--shelf-label-size', '--shelf-lost-size', '--shelf-body-weight', '--shelf-inside-line', '--shelf-button-corner', '--shelf-height-m', '--shelf-held', '--shelf-pad'], 'the build reads them from the system\'s own CSS');
  await onPage(page, async ({ run, until }) => {
    await run(`location.hash = '#themes'`); await until(`!!document.querySelector('#themes .cc-th-new [data-menu-open]')?.offsetParent`);
    await run(`(() => { document.querySelector('#themes .cc-th-new [data-menu-open]').click(); document.querySelector('#cc-th-start:not([hidden]) [data-key="scratch"]').click(); })()`);
    const D = `document.querySelector('.cc-ts-frame').contentDocument`;
    await until(`!!${D}?.querySelector('#ts-screen .shelf-tile') && !document.getElementById('ts-not-here').hidden && !!document.querySelector('#ts-text-affects summary').textContent`);
    const shows = (id) => run(`!document.getElementById('${id}').closest('.pg-ctl').hidden`);
    assert.deepEqual([await shows('ts-btn-r'), await shows('ts-card-r'), await shows('ts-text'), await shows('ts-density'), await shows('ts-font')], [true, false, true, true, false]);
    assert.equal(await run(`document.getElementById('ts-not-here').textContent`), 'Font family, other corners, other spacing and shadows are fixed in this system’s CSS. Change them in its code. The font family is $family of @shelf/type, in Sass.');

    await run(`window.put = (id, v) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }; put('ts-text-num', '300')`);
    assert.equal(await run(`document.getElementById('ts-text-num').value`), '115', 'kept where components still hold');
    await run(`put('ts-text-num', '110'); put('ts-density-num', '90'); put('ts-btn-r-num', '6')`);
    const look = (q, p) => run(`(() => { const d = ${D}, e = ${q}; return d.defaultView.getComputedStyle(e)[${asCode(p)}]; })()`), at = (q) => `d.querySelector('.cc-spec-grid ${q}')`;
    await until(`${D}.defaultView.getComputedStyle(${D}.querySelector('.cc-spec-grid .shelf-button')).borderTopLeftRadius === '6px'`);
    for (const q of [at('.shelf-tile'), at('[data-v-1a2b3c4d]'), at('[_ngcontent-abc-c12]'), `${at('shelf-card')}.shadowRoot.querySelector('.in')`]) assert.equal(await look(q, 'fontSize'), '17.6px', q);
    assert.equal(await look(at('.shelf-tile'), 'height'), '36px', 'through what the component sets on itself'); assert.equal(await look(at('.shelf-tile'), 'paddingLeft'), '14.4px');
    assert.equal(await look(`${at('shelf-card')}.shadowRoot.querySelector('.in')`, 'lineHeight'), '22px', 'a line height written as a length goes with the text');
    const affects = await run(`[...document.querySelectorAll('#ts-text-affects .cc-ts-affects-list > li')].map((x) => x.innerText || x.textContent).filter((x) => /shelf/.test(x)).map((x) => x.replace(/\\s+/g, ' '))`);
    assert.deepEqual(affects.map((x) => x.replace(/^(shelf-[a-z-]+) ?/, '$1 ')), ['shelf-body-size 1rem → 1.1rem', 'shelf-label-size 10px → 11px', 'shelf-lost-size 10px → 11px', 'shelf-inside-line 20px → 22px'], 'every token it moves is named');

    // The Tokens tab lists each that something drawn takes, and the theme keeps custom properties alone.
    await run(`document.querySelector('#cc-theme-panel [data-te-view="all"]').click()`); await until(`!!document.querySelector('.cc-ts-pick [data-hit="--shelf-body-size"]')`);
    const listed = await run(`[...document.querySelectorAll('.cc-ts-pick [data-hit^="--shelf"]')].map((x) => x.getAttribute('data-hit'))`);
    assert.deepEqual(listed.sort(), mine.filter((v) => !['--shelf-lost-size', '--shelf-held'].includes(v)).sort(), 'never one whose rule another wins over, nor one a web component gives itself again');
    await run(`(() => { const f = document.querySelector('.cc-ts-pick input[data-tok="--shelf-body-weight"]'); f.value = '500'; f.dispatchEvent(new Event('input', { bubbles: true })); f.dispatchEvent(new Event('change', { bubbles: true })); })()`);
    await until(`${D}.defaultView.getComputedStyle(${D}.querySelector('.cc-spec-grid .shelf-tile')).fontWeight === '500'`);
    await run(`document.querySelector('.cc-ts-pick [data-te-view="base"], #cc-theme-panel [data-te-view="base"]').click(); put('ts-name', 'Reef')`);
    await until(`!document.querySelector('#cc-theme-panel .cc-ts-actions [data-ts="create"]').disabled`); await run(`document.querySelector('#cc-theme-panel .cc-ts-actions [data-ts="create"]').click()`);
    await until(`CC.themes.saved().some((x) => x.name === 'Reef')`);
    const kept = await run(`JSON.stringify(CC.themes.saved().find((x) => x.name === 'Reef'))`).then(JSON.parse);
    for (const block of kept.css.matchAll(/\{([^{}]*)\}/g)) for (const d of block[1].split(';').map((x) => x.trim()).filter(Boolean)) assert.match(d, /^--[\w-]+\s*:/);
    assert.match(kept.css, /--shelf-body-size: 1\.1rem; /); assert.match(kept.css, /--shelf-body-weight: 500/); assert.match(kept.css, /--shelf-button-corner: 6px/);

    // The files: the same formats, each token under the CSS's own name; the system's own files do not gain any.
    await run(`window.files = []; const make = URL.createObjectURL; URL.createObjectURL = (b) => { b.text().then((t) => files.push(t)); return make.call(URL, b); }; CC.themes.use(${asCode(kept.id)}); CC_TK.exports.save('css', 'Reef')`);
    await until(`files.length === 1`); const css = await run(`files[0]`);
    for (const l of ['--shelf-body-size: 1.1rem;', '--shelf-body-weight: 500;', '--shelf-button-corner: 6px;', '--shelf-height-m: 36px;', '--shelf-pad: 14.4px;']) assert.ok(css.includes(l), l);
    await run(`CC_TK.exports.save('dtcg', 'Reef')`); await until(`files.length === 2`);
    const leaf = JSON.parse(await run(`files[1]`))['shelf-body-size']; assert.deepEqual([leaf.$type, leaf.$value], ['dimension', { value: 1.1, unit: 'rem' }]);
    await run(`document.documentElement.removeAttribute('data-ts-theme'); CC_TK.exports.save('css')`); await until(`files.length === 3`); assert.doesNotMatch(await run(`files[2]`), /shelf-/);
    await run(`location.hash = '#themes'`); await until(`[...document.querySelectorAll('#themes [data-th-changes]')].some((b) => /^\\d+ of \\d+$/.test(b.textContent.trim()))`);
  });
});

test('a theme that is one of the system\'s modes downloads the system\'s own files, which hold every mode', () => {
  const page = readFileSync(new URL('../templates/control-center/js/36-b-themes-page.js', import.meta.url), 'utf8');
  const bodyOf = (name) => new RegExp(`var ${name} = (function \\(t\\) \\{ return [^\\n]*\\});`).exec(page)[1];
  const isMode = new Function(`return ${bodyOf('isMode')}`)(), ask = new Function('isMode', 'CC', `return ${bodyOf('fileAsk')}`)(isMode, { themes: { asks: (m) => ({ made: m.id }) } });
  assert.deepEqual(ask({ k: 'mode:dusk', mode: 'dusk' }), { key: '' }, 'never asked for by a theme key the files do not have');
  assert.deepEqual([ask({ k: 'reef' }), ask({ k: '', own: true, mode: 'day' }), ask({ k: 'x', made: { id: 'x' } })], [{ key: 'reef' }, { key: '' }, { made: 'x' }]);
});

test('a theme\'s picture takes the colour of a button named whole (button-primary), never a text that is called primary', () => {
  const page = readFileSync(new URL('../templates/control-center/js/36-b-themes-page.js', import.meta.url), 'utf8');
  const find = new Function('VARS', /var find = (function \(\) \{[^\n]*\});/.exec(page)[1].replace(/^/, 'return '))([
    { figma: 'Text/text-primary', var: '--text' }, { figma: 'Icon/icon-primary', var: '--icon' }, { figma: 'Button/button-primary-hover', var: '--hover' },
    { figma: 'Button/button-primary', var: '--button' }, { figma: 'Button/button-secondary', var: '--second' }, { figma: 'Text/text-on-color', var: '--on' }]);
  const asks = (role) => new Function('find', `return find(${new RegExp(`${role}: (?:shownMain\\(\\) \\|\\| )?find\\(([\\s\\S]*?)\\),(?: +//[^\\n]*)?\\n`).exec(page)[1]}\n)`)(find);
  assert.equal(asks('main'), '--button');
  assert.equal(asks('second'), '--second');
  assert.equal(asks('on'), '--on', 'never an icon, whose name ends in "on"');
});
