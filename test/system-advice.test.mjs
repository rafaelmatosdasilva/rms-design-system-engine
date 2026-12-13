// System health: advice the audit gives so the system stays healthy as it grows.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { modeAttributes, modesBelowRoot, productsWithTwoThemes, undescribedTokens, catalogueOnlyPatches, nearDuplicateComponents, namedByLook } from '../lib/system-advice.mjs';
import { tempDir } from './helpers.mjs';

test('a mode set on an element below the page root, in markup or a script', () => {
  const theme = ':root { --bg: #fff; }\n[data-theme="dark"] { --bg: #000; }\n:root[data-size=phone] { --pad: 4px; }\n.card[data-open] { display: block; }';
  assert.deepEqual(modeAttributes(theme), ['data-size', 'data-theme']);   // a rule with no custom property is not a mode
  const files = [
    { file: 'index.html', text: '<html data-theme="dark">\n<body data-size="phone">\n<div class="panel" data-theme="light">' },
    { file: 'app.js', text: "document.documentElement.setAttribute('data-theme', t);\npanel.setAttribute('data-theme', 'dark');\ndocument.body.dataset.size = 'phone';\ncard.dataset.theme = 'dark';" },
  ];
  assert.deepEqual(modesBelowRoot(files, ['data-size', 'data-theme']).map((f) => `${f.file}:${f.line} ${f.attr} on ${f.on}`), [
    'index.html:3 data-theme on <div>',
    'app.js:2 data-theme on panel',
    'app.js:4 data-theme on card',
  ]);
  assert.deepEqual(modesBelowRoot(files, []), []);
});

test('a product that brings in two of the system\'s themes', () => {
  const products = {
    shop: [{ file: 'shop/main.css', text: "@import '@acme/ds/theme.css';\n@import url('@acme/ds/brand-b.css');" }],
    admin: [{ file: 'admin/main.js', text: "import '@acme/ds/theme.css';" }, { file: 'admin/index.html', text: '<link rel="stylesheet" href="/ds/theme.css">' }],
  };
  assert.deepEqual(productsWithTwoThemes(products, ['packages/ui/theme.css', 'packages/ui/brand-b.css']), [{ product: 'shop', themes: ['brand-b.css', 'theme.css'], files: ['shop/main.css'] }]);
  assert.deepEqual(productsWithTwoThemes(products, ['packages/ui/theme.css']), []);   // one theme file: nothing to bring in twice
});

test('semantic tokens with no description; primitives are left out', () => {
  const vars = { color: { light: { 'text/primary': '#111', 'text/muted/color': '#666', 'primitives/gray/900': '#111' } }, sizing: { 'space/s': '4px' },
    tokenMeta: { 'text/primary': { description: 'Body text' }, 'text/muted': { description: 'Secondary text' } } };
  // It says what it read, not only what it found: a rule nothing breaks needs the denominator to show a share.
  assert.deepEqual(undescribedTokens(vars), { total: 3, semantic: ['space/s', 'text/muted/color', 'text/primary'], missing: ['space/s'] });
});

test('a Storybook preview rule that styles a component', () => {
  const files = [
    { file: '.storybook/preview.css', text: 'body { margin: 0; }\n.chip { padding: 8px; }\n.chip-row .chip:hover { color: red; }\n.chipset { gap: 2px; }' },
    { file: '.storybook/preview-head.html', text: '<link rel="preconnect">\n<style>\n  .button { min-width: 80px; }\n</style>' },
  ];
  assert.deepEqual(catalogueOnlyPatches(files, { chip: '.chip', button: '.button' }).map((f) => `${f.file}:${f.line} ${f.component} ${f.selector}`), [
    '.storybook/preview.css:2 chip .chip',
    '.storybook/preview.css:3 chip .chip-row .chip:hover',
    '.storybook/preview-head.html:3 button .button',
  ]);
});

test('two components whose own rules are nearly the same', () => {
  const base = 'display: inline-flex; align-items: center; gap: var(--gap-s); padding: 0 var(--padding-m); border-radius: var(--radius-pill); font: var(--label);';
  const css = `.tag { ${base} }\n.chip { ${base} background: var(--chip-bg); }\n.card { display: block; padding: var(--padding-l); border: 1px solid; border-radius: var(--radius-m); background: var(--surface); }`;
  assert.deepEqual(nearDuplicateComponents(css, { tag: '.tag', chip: '.chip', card: '.card' }), [{ a: 'chip', b: 'tag', same: 6, of: 7 }]);
  assert.deepEqual(nearDuplicateComponents(css, { tag: '.tag', card: '.card' }), []);
});

test('semantic tokens named by look, not by role', () => {
  assert.deepEqual(namedByLook(['text/primary', 'background/blue-500', 'border/gray', 'primitives/blue/500', 'icon/subtle', 'surface/50']), [
    { name: 'background/blue-500', word: 'blue' },
    { name: 'border/gray', word: 'gray' },
    { name: 'surface/50', word: '50' },
  ]);
});

test('the To do rows for the tokens: descriptions for Figma, then a decision, with its examples; shared primitives are no row; a token one component uses is no row', async () => {
  const { tokenTodos } = await import('../lib/system-advice.mjs');
  const { tokenUsers } = await import('../lib/contract-gen.mjs');
  const vars = { color: {
    light: { 'a/x/color': '#fff', 'b/y/color': '#fff', 'c/z/color': '#fff', 'd/w/color': '#fff', 'e/color': '#000', 'f/color': '#000', 'primitives/white': '#fff' },
    dark: { 'a/x/color': '#111', 'b/y/color': '#111', 'c/z/color': '#111', 'd/w/color': '#111', 'e/color': '#eee', 'f/color': '#eee', 'primitives/white': '#fff' } },
    tokenMeta: { 'e/color': { description: 'Body text' } } };
  const built = [{ name: 'input', contract: { anatomy: { root: { radiusToken: '{radii.input}', gapToken: '{gap.l}' } } } }, { name: 'card', contract: { anatomy: { root: { gapToken: '{gap.l}' } } } }];
  const rows = tokenTodos({ vars, users: tokenUsers(built) });
  assert.deepEqual(rows.map((r) => [r.kind, r.who]), [['Description', 'figma'], ['Same value', 'both']], 'radii/input, used by input only, is the system\'s choice');
  assert.match(rows[0].say, /^5 shared tokens \(no component holds them as its own\) have no description in Figma \(a\/x\/color, b\/y\/color, c\/z\/color, d\/w\/color, and 1 more\)\. Each component's own tokens are in its Documentation\.$/);
  assert.match(rows[1].say, /^2 groups of tokens hold the same value written by hand rather than pointing at one primitive \(a\/x\/color, b\/y\/color, and 2 more; e\/color and f\/color\)\.$/);
  // Tokens that point at the same primitive share its value by design: no row for them.
  const aliased = { ...vars, aliases: Object.fromEntries(['light', 'dark'].map((m) => [m, Object.fromEntries(Object.keys(vars.color[m]).filter((n) => !n.startsWith('primitives/')).map((n) => [n, ['primitives/white']]))])) };
  assert.deepEqual(tokenTodos({ vars: aliased }).map((r) => r.kind), ['Description']);
  // Nothing to do: no rows.
  assert.deepEqual(tokenTodos({ vars: { color: { light: { 'e/color': '#000' } }, tokenMeta: { 'e/color': { description: 'Body text' } } } }), []);
  assert.equal(tokenTodos({ vars }).length, 2);
});

test('a token no component uses yet is no fault (white label): no task, its description included, no rename guess', async () => {
  const { tokenTodos } = await import('../lib/system-advice.mjs');
  const vars = { color: { light: { 'a/x/color': '#123456', 'later/y/color': '#654321', 'later/z/color': '#222222', 'advanced/buttonSort/background/color': '#333333', 'primitives/white': '#ffffff' } },
    tokenMeta: { 'later/z/color': { description: 'For the retail brand' }, 'advanced/buttonSort/background/color': { description: 'Kept' } } };
  const rows = tokenTodos({ vars, usedTokens: new Set(['a/x']), components: ['buttonSortBar'] });
  assert.deepEqual(rows, [], 'kept for a brand or a component to come: no task, not even a guess at a rename');
});

test('aliases to a removed token: a Figma variable the capture found pointing nowhere, a code token showing only its fallback', async () => {
  const { brokenFigmaAliases, danglingCodeAliases, tokenTodos } = await import('../lib/system-advice.mjs');
  assert.deepEqual(brokenFigmaAliases({ brokenAliases: [{ name: 'chip/bg', mode: 'Light', target: 'VariableID:1:2' }, { mode: 'Dark' }] }), [{ name: 'chip/bg', mode: 'Light', target: 'VariableID:1:2' }]);
  assert.deepEqual(brokenFigmaAliases({}), []);
  const files = [
    { file: 'theme.css', text: ':root { --surface: #fff;\n  --chip-bg: var(--surface-raised, #fff);\n  --ok: var(--surface);\n  /* --gone: var(--nothing, red); */ }' },
    { file: 'app.css', text: '.x { color: var(--old-text, #333); background: var(--hook, red); border-color: var(--set-by-js, red); }' },
    { file: 'app.js', text: "el.style.setProperty('--set-by-js', '#000');" },
  ];
  const removed = (t) => (t === '--old-text' ? { sha: 'abc123', date: '2026-09-30' } : null);
  // A token's own definition always counts; a use elsewhere only when the history shows the token was declared once (a
  // theming hook nobody declares is left alone); one set from a script, a comment and a declared token are not listed.
  assert.deepEqual(danglingCodeAliases(files, { removed }), [
    { file: 'theme.css', line: 2, token: '--chip-bg', target: '--surface-raised', removed: null },
    { file: 'app.css', line: 1, token: null, target: '--old-text', removed: { sha: 'abc123', date: '2026-09-30' } },
  ]);
  const rows = tokenTodos({ vars: { brokenAliases: [{ name: 'chip/bg', mode: 'Light', target: 'surface/raised' }] }, dangling: danglingCodeAliases(files, { removed }) });
  assert.deepEqual(rows.map((r) => [r.kind, r.who]), [['Broken alias', 'figma'], ['Broken alias', 'code']]);
  assert.match(rows[0].say, /^1 Figma variable points at a variable that is no longer in the file \(chip\/bg to surface\/raised\)\.$/);
  assert.match(rows[1].say, /^2 tokens in the code point at a token declared nowhere, so they show only their fallback \(--chip-bg to --surface-raised; app\.css:1 to --old-text, removed in abc123\)\.$/);
});

test('a token named after a product or a brand, the components\' own tokens aside', async () => {
  const { brandNamedTokens, tokenTodos } = await import('../lib/system-advice.mjs');
  const { brandNames } = await import('../lib/code-roots.mjs');
  const { writeFileSync } = await import('node:fs');
  const { join } = await import('node:path');
  const dir = tempDir('brands-');
  writeFileSync(join(dir, 'products.json'), JSON.stringify({ products: [{ name: 'Harbor Notes', repo: 'acme/harbor-notes' }] }));
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: '@acme/ds' }));
  const brands = brandNames(dir, { pluginDirs: { 'tide-chart': '../tide' }, brands: ['Lab'] });
  assert.deepEqual(brands, ['Harbor Notes', 'harbor-notes', 'tide-chart', 'Lab', 'acme']);
  const names = ['harborNotes/accent/color', 'acme/primary', 'text/primary', 'label/color', 'lab/surface', 'badge/acme', 'tideChartHeader/color', 'primitives/blue'];
  // A short name matches a whole part only (lab, not label); a long one inside a part (tideChartHeader).
  assert.deepEqual(brandNamedTokens(names, { brands, components: ['badge'] }).map((x) => [x.name, x.brand]),
    [['harborNotes/accent/color', 'Harbor Notes'], ['acme/primary', 'acme'], ['lab/surface', 'Lab'], ['tideChartHeader/color', 'tide-chart']]);
  const row = tokenTodos({ vars: { color: { light: { 'acme/primary': '#000' } }, tokenMeta: { 'acme/primary': { description: 'x' } } }, brands }).find((r) => r.kind === 'Brand in the name');
  assert.equal(row.who, 'figma');
  assert.match(row.say, /^1 token is named after a product or brand \(acme\/primary for acme\)/);
});

test('a colour token the code mixes at 0% never shows: read through a stylesheet function, and one with its share kept is left alone', async () => {
  const { mixedAwayColours, tokenTodos } = await import('../lib/system-advice.mjs');
  const files = [
    { file: 'mixins.scss', text: '@function addAlpha($colorVar, $mixColor, $alpha) {\n\t@return color-mix(in srgb, var($colorVar, transparent), var($mixColor, transparent) calc(var($alpha) * 1%));\n}\n' },
    { file: 'Tag.vue', text: '.tag {\n\tbackground-color: addAlpha(\n\t\t--tag-bg-color,\n\t\t--white,\n\t\t--tag-bg-opacity);\n}\n.chip { background: addAlpha(--chip-bg-color, --white, --chip-bg-opacity); }\n.card { background: color-mix(in srgb, var(--card-bg) 0%, var(--surface)); }\n' }
  ];
  const vars = { sizing: { 'tag/bg/opacity': '100px', 'chip/bg/opacity': '40px' } };
  const away = mixedAwayColours(files, vars);
  assert.deepEqual(away.map((x) => [x.token, x.file, x.line, x.other, x.share, x.by]).sort(), [
    ['--card-bg', 'Tag.vue', 8, '--surface', 100, null],
    ['--tag-bg-color', 'Tag.vue', 2, '--white', 100, '--tag-bg-opacity']
  ]);
  const [row] = tokenTodos({ mixedAway: away });
  assert.equal(row.kind, 'Colour never shows');
  assert.equal(row.who, 'code');
  assert.doesNotMatch(row.say + row.todo, /;/, 'no semicolon in the control center\'s words');
});

test('a token that gives nothing: one that only repeats another everywhere, and one used once that names no role', async () => {
  const { idleTokens, idleTokenLines } = await import('../lib/system-advice.mjs');
  const theme = ':root {\n  --blue-500: #1d4ed8;\n  --acme-action: var(--blue-500);\n  --acme-button-bg: var(--acme-action);\n  --acme-card-bg: var(--acme-surface);\n  --acme-surface: #fff;\n  --acme-hero-special: 13px;\n  --acme-tile-x: 4px;\n  --acme-tile-gap: 2px;\n}\n[data-theme="dark"] {\n  --acme-action: #60a5fa;\n  --acme-button-bg: var(--acme-action);\n  --acme-card-bg: #111;\n}\n';
  const files = [
    { file: 'src/theme.css', text: theme },
    { file: 'src/Button.vue', text: '<template><button class="button" /></template>\n<style>.button { background: var(--acme-button-bg); padding: var(--acme-hero-special); }</style>' },
    { file: 'src/card.css', text: '.card { background: var(--acme-card-bg); margin: var(--acme-tile-x); gap: var(--acme-tile-gap); }\n.tile { margin: var(--acme-tile-x); }' },
  ];
  const idle = idleTokens(files, { components: ['Button', 'Card', 'Hero', 'Tile'] });
  // The button's token says var(--acme-action) in every block: a second name for it.
  assert.deepEqual(idle.echoes.map((x) => `${x.token} ${x.target} ${x.component}`), ['--acme-button-bg --acme-action Button']);
  // The card's differs in dark (a handle that is used), the tile's x is read twice, and its gap says its role.
  assert.deepEqual(idle.once.map((x) => `${x.token} ${x.component}`), ['--acme-hero-special Hero']);
  assert.deepEqual(idle.byComponent, [{ component: 'Button', echoes: 1, once: 0 }, { component: 'Hero', echoes: 0, once: 1 }]);
  const lines = idleTokenLines(idle);
  assert.match(lines[0], /^2 tokens give nothing a name should: 1 only repeats/);
  assert.equal(lines[1], '   • Button: 1 (--acme-button-bg repeats --acme-action)');
  assert.ok(!lines.join('\n').includes(';'), 'never a semicolon in its words');
  // A primitive used once (a step of a scale, a colour) is there to be pointed at.
  assert.deepEqual(idleTokens([{ file: 't.css', text: ':root { --blue-500: #00f; --space-7: 28px; --acme-link-color: var(--blue-500); }\n.x { color: var(--acme-link-color); padding: var(--space-7); }' }]).once, []);
  // A role said in the plural or as a status is a role: --radii-button and --status-success are named for what they do.
  assert.deepEqual(idleTokens([{ file: 't.css', text: ':root { --radii-button: 6px; --status-success: #0a0; }\n.x { border-radius: var(--radii-button); color: var(--status-success); }' }]).once, []);
  assert.deepEqual(idleTokenLines(idleTokens([])), []);
});

test('a token\'s words against the system\'s own lists: a mode, a short form, a word no list has', async () => {
  const { nameWords, nameWordLines } = await import('../lib/system-advice.mjs');
  const names = ['color/bg/primary', 'color/bg/secondary', 'color/text/primary', 'color/text/dark', 'color/brdr/primary', 'color/text/fancy', 'radius/m', 'radius/l', 'button/bg', 'button/text', 'blue/500'];
  const nw = nameWords(names, { components: ['Button'] });
  assert.deepEqual(nw.modes, [{ name: 'color/text/dark', word: 'dark' }]);
  assert.deepEqual(nw.short, [{ name: 'color/brdr/primary', word: 'brdr' }]);
  // With no list the team wrote down, no word is offered: one name's own word (fancy, a page, a control) is no fault.
  assert.deepEqual(nw.proposals, []);
  assert.equal(nw.stated, false);
  // A list the team wrote down is the list: a word outside it is a proposal even when two names share it.
  const own = nameWords([...names, 'color/text/fancy-2'], { lists: { purposes: ['bg', 'text'], categories: ['color', 'radius'], modifiers: ['primary', 'm', 'l'] }, components: ['Button'] });
  assert.deepEqual(own.proposals.map((p) => p.word), ['secondary', 'fancy']);
  const lines = nameWordLines(own);
  assert.equal(lines.length, 3);
  assert.match(lines[2], /in no list of the system's own \(tokenWords in ds-config\.json\)/);
  assert.match(lines[2], /Each is a proposal/);
  // CSS variables are read the same way.
  assert.deepEqual(nameWords(['--acme-clr-primary', '--acme-bg-primary', '--acme-bg-night']).short.map((x) => x.word), ['clr']);
});
