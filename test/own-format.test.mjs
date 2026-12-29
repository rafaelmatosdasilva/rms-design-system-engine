// A theme's tokens handed back in the files the system keeps them in (lib/own-format.mjs, own-format-files.mjs): nothing
// edited is the same file byte for byte, one value changed is that value's lines alone, a new theme reads as that theme.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ownEdit, ownNew, readFiles, systemOf } from '../lib/own-format.mjs';
import { menuOf, ownData, ownFormat } from '../lib/own-format-files.mjs';
import { makerSource } from '../lib/token-maker.mjs';
import { brandsFromCss, brandList, valueFaults } from '../lib/figma-brands.mjs';
import { tokenFileFindings } from '../lib/token-file-check.mjs';
import { tempDir } from './helpers.mjs';
import { proveOwn, linesChanged } from './own-format-proof.mjs';

const FIXTURES = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');
const L = { name: 'Light', cssSelector: 'root' }, D = { name: 'Dark', cssSelector: 'data:theme=dark' };
const SIZE = [{ name: 'Desktop', cssSelector: 'root' }, { name: 'Phone', cssSelector: 'data:size=phone' }];
const sys = systemOf({ axes: [[L, D], SIZE], themes: [{ key: 'harbor', name: 'Harbor' }, { key: 'reef', name: 'Reef' }] });
const modes = [L, D, ...SIZE];
const clean = (r) => { assert.deepEqual(r.left, []); assert.deepEqual(r.faults, []); return r.files; };
const changed = (r) => clean(r).map((f) => linesChanged(f.was, f.text));

const THEME = `@charset "utf-8";
/* Harbor theme. */

:root {
  /* Brand */
  --brand:   #0A5FFF;  /* main */
  --accent: var(--brand);

  --gap: .5rem;
  --pad: calc(var(--gap) * 2)
}

[data-theme='dark'] { --brand: #88AAFF; --accent: var(--brand) }
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) {
    --brand: #88AAFF;
  }
}
:root[data-size="phone"] { --gap: .25rem; }
.btn { color: red }
`;
const own = [{ path: 'src/tokens.css', theme: '', text: THEME }];

test('every fixture system: nothing edited is the same file, and one value is its own lines', () => {
  let systems = 0;
  for (const d of readdirSync(FIXTURES)) {
    const cfg = join(FIXTURES, d, 'ds-config.json'); if (!existsSync(cfg)) continue;
    const o = ownFormat(join(FIXTURES, d), JSON.parse(readFileSync(cfg, 'utf8')), []); if (!o.themes['']?.files) continue;
    const p = proveOwn(o); assert.deepEqual(p.faults, [], d); assert.ok(p.tried > 0, d); systems++;
  }
  assert.ok(systems >= 7, `${systems} systems read`);
});

test('every fixture system: a new theme, read by the engine, says what it was given and nothing else', () => {
  for (const d of readdirSync(FIXTURES)) {
    const at = join(FIXTURES, d, 'ds-config.json'); if (!existsSync(at)) continue;
    const cfg = JSON.parse(readFileSync(at, 'utf8')), o = ownFormat(join(FIXTURES, d), cfg, []), files = o.themes['']?.files; if (!files) continue;
    const slot = readFiles(files, o.sys)[0].slots.find((s) => /^#/.test(s.raw) && s.places.some((p) => p.base)); if (!slot) continue;
    const root = o.sys.modes[0].name, made = clean(ownNew(files, { [root]: { [slot.name]: '#0a7b3c' } }, { sys: o.sys, theme: 'reef', name: 'Reef', system: files }));
    assert.equal(made.length, 1, d);
    const snap = brandsFromCss([{ name: made[0].path.split('/').pop(), css: made[0].text, source: made[0].path }], { modes: o.sys.modes });
    assert.deepEqual(valueFaults(snap), [], d); assert.deepEqual(brandList(snap).map((b) => b.name), ['reef'], d);
    assert.deepEqual(Object.keys(snap.collections[0].overrides), [slot.name], d); assert.equal(snap.collections[0].overrides[slot.name][root].toLowerCase(), '#0a7b3c', d);
  }
});

test('comments, odd spaces and notations stay', () => {
  const [c] = changed(ownEdit(own, { Light: { '--brand': '#ff0000', '--gap': '12px' }, Dark: { '--gap': '12px' } }, { sys }));
  assert.deepEqual(c, { out: ['  --brand:   #0A5FFF;  /* main */', '  --gap: .5rem;'], put: ['  --brand:   #FF0000;  /* main */', '  --gap: .75rem;'] });
});
test('a value every mode shared, changed in one, is said for the others as it was', () => {
  const [c] = changed(ownEdit(own, { Light: { '--gap': '12px' } }, { sys }));
  assert.ok(c.put.includes('  --gap: .75rem;')); assert.equal(c.put.filter((l) => l.includes('--gap: .5rem;')).length, 2);
});
test('a mode written in two places is changed in both', () => {
  const [c] = changed(ownEdit(own, { Dark: { '--brand': '#ff0000' } }, { sys }));
  assert.equal(c.put.filter((l) => l.includes('--brand: #FF0000')).length, 2); assert.equal(c.out.length, 2);
});
test('an alias stays an alias, and one given a value takes the notation of what it pointed at', () => {
  const [a] = changed(ownEdit(own, { Light: { '--brand': 'var(--accent)' } }, { sys: systemOf({ axes: [[L]] }) }));
  assert.deepEqual(a.put, ['  --brand:   var(--accent);  /* main */']);
  const [b] = changed(ownEdit(own, { Dark: { '--accent': '#00ff00' } }, { sys }));
  assert.ok(b.put.some((l) => l.includes('--accent: #00FF00')), JSON.stringify(b));
});
test('a new theme holds only what it changes, with a mode it says nothing of kept as the system has it', () => {
  const [f] = clean(ownNew(own, { Light: { '--brand': '#ff0000' } }, { sys, theme: 'acme', name: 'Acme', system: own }));
  assert.equal(f.path, 'src/acme.css'); assert.doesNotMatch(f.text, /--gap|--pad|--accent|btn/);
  const snap = brandsFromCss([{ name: 'acme.css', css: f.text }], { modes }); assert.deepEqual(snap.collections[0].overrides['--brand'], { Light: '#FF0000', Desktop: '#FF0000', Dark: '#88AAFF' });
});

const MANY = [{ path: 'src/themes.css', theme: 'harbor', only: 'harbor', text: `.theme-harbor { --brand: #111; --gap: 4px; }
.theme-harbor[data-theme="dark"] { --brand: #222; }
.theme-reef { --brand: #333;
  --gap: 6px; }
.theme-harbor, .theme-reef { --both: 1px; }
` }];
test('several themes in one file: the other themes keep their values', () => {
  const [f] = clean(ownEdit(MANY, { Light: { '--brand': '#ff0000', '--both': '3px' } }, { sys, theme: 'harbor', system: own }));
  assert.match(f.text, /\.theme-reef \{ --brand: #333;/); assert.match(f.text, /\.theme-harbor, \.theme-reef \{ --both: 1px; \}/);
  const snap = brandsFromCss([{ name: 'themes.css', css: f.text }], { modes }), by = Object.fromEntries(snap.collections.map((c) => [c.name, c.overrides]));
  assert.equal(by.harbor['--both'].Light, '3px'); assert.equal(by.reef['--both'].Light, '1px'); assert.equal(by.harbor['--brand'].Dark, '#222');
});
test('a theme across several files: each value goes to the file of its mode', () => {
  const files = [{ path: 't/harbor/light.css', theme: 'harbor', mode: 'Light', text: ':root {\n  --brand: #111;\n}\n' }, { path: 't/harbor/dark.css', theme: 'harbor', mode: 'Dark', text: ':root {\n  --brand: #222;\n}\n' }];
  const [light, dark] = changed(ownEdit(files, { Dark: { '--brand': '#00ff00' } }, { sys, theme: 'harbor', system: own }));
  assert.deepEqual(light, { out: [], put: [] }); assert.deepEqual(dark.put, ['  --brand: #0f0;']);
  const made = clean(ownNew(files, { Light: { '--brand': '#ff0000' }, Dark: { '--brand': '#00ff00' } }, { sys, theme: 'acme', name: 'Acme', from: { key: 'harbor', name: 'Harbor' }, system: own }));
  assert.deepEqual(made.map((f) => f.path), ['t/acme/light.css', 't/acme/dark.css']);
});
test('a theme made from another keeps its selectors, under the new name', () => {
  const [f] = clean(ownNew(MANY, { Light: { '--brand': '#ff0000' }, Dark: { '--brand': '#0f0' } }, { sys, theme: 'acme', name: 'Acme', from: { key: 'harbor', name: 'Harbor' }, system: own }));
  assert.equal(f.path, 'src/acme.css'); assert.match(f.text, /\.theme-acme \{/); assert.match(f.text, /\.theme-acme\[data-theme="dark"\]/); assert.doesNotMatch(f.text, /harbor|reef/);
});

const SCSS = [{ path: 's/_tokens.scss', theme: '', text: `$blue: #0a5fff; // main
$gap: 4px !default;
@mixin dark { --brand: #88aaff; }
:root {
  // Brand's
  --brand: #{$blue};
  --gap: #{$gap}; // keep
  --gap2: #{$gap};
  @each $k, $v in $map { --space-#{$k}: #{$v}; }
  &[data-size="phone"] { --gap: 2px; }
}
[data-theme="dark"] { @include dark; }
` }];
test('SCSS: a variable of one token is changed where it is set, nesting is followed, one of two is written in its place', () => {
  const [c] = changed(ownEdit(SCSS, { Light: { '--brand': '#ff0000', '--gap': '6px' }, Phone: { '--gap': '3px' }, Dark: { '--brand': '#00ff00', '--gap': '6px' } }, { sys: systemOf({ axes: [[L, D], SIZE] }) }));
  assert.ok(c.put.includes('$blue: #ff0000; // main')); assert.ok(c.put.includes('  --gap: 6px; // keep')); assert.ok(c.put.includes('  &[data-size="phone"] { --gap: 3px; }')); assert.ok(c.put.includes('@mixin dark { --brand: #00ff00; }'));
  assert.equal(c.put.length, 4);
});
test('a value a script works out is left, and said', () => {
  assert.deepEqual(ownEdit(SCSS, { Light: { '--space-x': '6px' } }, { sys }).left, [{ name: '--space-x', why: 'script' }]);
  assert.deepEqual(ownEdit(own, { Light: { '--nowhere': '6px' } }, { sys }).left, [{ name: '--nowhere', why: 'none' }]);
});

const DTCG = [{ path: 'tokens/color.json', theme: '', text: `{
  "color": {
    "$type": "color",
    "blue": { "$value": { "colorSpace": "srgb", "components": [0.039, 0.373, 1], "hex": "#0a5fff" }, "$description": "Main" },
    "sky": { "$value": "#88aaff" },
    "brand": {
      "$value": "{color.blue}",
      "$extensions": { "com.acme": { "mode": { "Dark": "{color.sky}" } } }
    }
  },
  "gap": { "s": { "$type": "dimension", "$value": { "value": 0.5, "unit": "rem" } } }
}
` }], vars = ['--acme-color-blue', '--acme-color-sky', '--acme-color-brand', '--acme-gap-s'];
test('DTCG: a value keeps its shape, a reference stays one, each mode stays where the file keeps modes', () => {
  const one = systemOf({ axes: [[L, D]] }), [f] = clean(ownEdit(DTCG, { Light: { '--acme-color-blue': '#ff0000', '--acme-gap-s': '12px' }, Dark: { '--acme-color-brand': 'var(--acme-color-blue)' } }, { sys: one, vars }));
  const j = JSON.parse(f.text);
  assert.deepEqual(j.color.blue.$value, { colorSpace: 'srgb', components: [1, 0, 0], hex: '#ff0000' }); assert.equal(j.color.blue.$description, 'Main');
  assert.deepEqual(j.gap.s.$value, { value: 0.75, unit: 'rem' }); assert.deepEqual(j.gap.s.$extensions['com.acme'].mode.Dark, { value: 0.5, unit: 'rem' });
  assert.equal(j.color.brand.$value, '{color.blue}'); assert.equal(j.color.brand.$extensions['com.acme'].mode.Dark, '{color.blue}');
});
test('DTCG: a new theme is the tokens it changes, and holds to the format', () => {
  const [f] = clean(ownNew(DTCG, { Light: { '--acme-color-brand': '#ff0000' }, Dark: { '--acme-color-brand': '#00ff00' } }, { sys: systemOf({ axes: [[L, D]] }), vars, theme: 'reef', name: 'Reef', system: DTCG }));
  assert.equal(f.path, 'tokens/reef.json'); assert.deepEqual(Object.keys(JSON.parse(f.text).color).filter((k) => k[0] !== '$'), ['brand']);
  const wrong = (files) => JSON.stringify(tokenFileFindings(files.map((x) => ({ file: x.path, text: x.text }))) ?? []);
  assert.equal(wrong([f]), wrong([{ path: f.path, text: '{}' }]));
});
test('the Style Dictionary shape: two new values of one group share it, in a mode file made beside the others', () => {
  const sd = [{ path: 'src/base.json', theme: '', text: '{"size":{"gap":{"value":"16px"},"pad":{"value":"8px"}}}' }, { path: 'src/dark.json', theme: '', text: '{ "color": { "bg": { "value": "#111" } } }\n' }];
  const files = clean(ownEdit([{ path: 'src/harbor/base.json', theme: 'harbor', text: '{ "size": { "gap": { "value": "12px" } } }' }], { Dark: { '--size-gap': '1px', '--size-pad': '2px' } }, { sys: systemOf({ axes: [[L, D]], themes: [{ key: 'harbor', name: 'Harbor' }] }), theme: 'harbor', system: sd, vars: ['--size-gap', '--size-pad'] }));
  assert.equal(files[1].path, 'src/harbor/dark.json'); assert.equal(files[1].was, undefined); assert.deepEqual(JSON.parse(files[1].text), { size: { gap: { value: '1px' }, pad: { value: '2px' } } });
});

const project = (files) => { const root = tempDir('own-format-'); for (const [p, t] of Object.entries(files)) { mkdirSync(dirname(join(root, p)), { recursive: true }); writeFileSync(join(root, p), t); } return root; };
const CFG = { figma: { modes: [L, D] }, paths: { themeCSS: 'dist/tokens.css' }, brands: { css: ['dist/reef.css'] } }, REEF = [{ key: 'reef', name: 'Reef' }];
test('files a build writes: the source is handed back, never what it wrote', () => {
  const root = project({ 'dist/tokens.css': '/* Do not edit directly */\n:root { --a-color-bg: #fff; --a-gap: 1rem; --a-worked: 7px; }\n[data-theme="dark"] { --a-color-bg: #000; }\n', 'dist/reef.css': ':root { --a-color-bg: #eee; }\n',
    'src/base.json': '{ "color": { "bg": { "value": "#ffffff" } }, "gap": { "value": 16 }, "worked": { "value": 5 } }', 'src/dark.json': '{ "color": { "bg": { "value": "#000" } } }', 'src/reef.json': '{ "color": { "bg": { "value": "#eee" } } }' });
  const o = ownFormat(root, CFG, REEF);
  assert.deepEqual(o.themes[''].files.map((f) => f.path), ['src/base.json', 'src/dark.json']); assert.deepEqual(o.themes.reef.files.map((f) => f.path), ['src/reef.json']); assert.deepEqual(o.script[''], ['--a-worked']);
  assert.deepEqual(proveOwn(o).faults, []);
  assert.deepEqual(ownEdit(o.themes[''].files, { Light: { '--a-worked': '8px' } }, { sys: o.sys, script: o.script[''] }).left, [{ name: '--a-worked', why: 'script' }]);
});
test('no file to hand back is said with why, and a path outside the project is never named', () => {
  const root = project({ 'dist/tokens.css': ':root { --a: 1px; }\n', 'dist/reef.css': ':root { --a: 2px; }\n', 'in/tokens.hosted.css': '/* Written by rms-design-system-engine setup from the hosted token stylesheets */\n:root { --a: 1px; }\n' });
  const why = (cfg) => { const o = ownFormat(root, cfg, REEF); return [o.themes[''].why, o.themes.reef.why, /\.\.\//.test(JSON.stringify(o))]; };
  assert.deepEqual(why(CFG), ['built', 'built', false]);
  assert.deepEqual(why({ ...CFG, paths: { themeCSS: 'in/tokens.hosted.css' }, brands: { css: ['https://acme.example/reef.css'] } }), ['hosted', 'hosted', false]);
  assert.deepEqual(why({ ...CFG, paths: { themeCSS: '../elsewhere/tokens.css' }, brands: {} }), ['none', 'none', false]);
});

test('in the page: the engine\'s own code gives a theme back as it is, changed, new, and says why when it cannot', () => {
  const text = ':root {\n  --bg: #fff;\n  --fg: #111;\n  --link: var(--fg);\n}\n[data-theme="dark"] {\n  --bg: #000;\n}\n', reef = '/* Reef */\n:root { --bg: #eee; }\n';
  const root = project({ 'src/theme.css': text, 'src/reef.css': reef });
  const cfg = { figma: { modes: [L, D] }, paths: { themeCSS: 'src/theme.css' }, brands: { css: ['src/reef.css'] } }, brands = [...REEF, { key: 'moss', name: 'Moss' }, { key: 'fern', name: 'Fern' }], names = { '--bg': 'bg', '--fg': 'fg', '--link': 'link' };
  const sheets = { '': [{ path: 'src/theme.css', text }] }, data = ownData(root, cfg, brands, { sheets, names, made: { moss: { Light: { '--bg': '#0a7b3c' } } } });
  assert.deepEqual(data.themes[''].files, [{ path: 'src/theme.css', theme: '', at: ['', 0] }], 'a stylesheet the page has is not carried twice');
  const make = new Function(makerSource(data))(), get = (ask) => make.own({ names, ...ask }, sheets);
  assert.deepEqual(get({ key: '' }).files, [{ path: 'src/theme.css', text }]); assert.deepEqual(get({ key: 'reef' }).files, [{ path: 'src/reef.css', text: reef }]);
  assert.deepEqual(get({ key: 'moss' }).files.map((f) => f.path), ['src/moss.css']); assert.deepEqual(get({ key: 'fern' }), { why: 'none' });
  // light and dark as the page says them; what only follows, or is what it was, is no change.
  const e = get({ key: '', changes: { light: { '--fg': '#222', '--link': 'var(--fg)', '--bg': '#ffffff' }, dark: { '--fg': '#222' } } }).files[0];
  assert.deepEqual(linesChanged(text, e.text), { out: ['  --fg: #111;'], put: ['  --fg: #222;'] });
  // One told to stay as it was while what it points at moves is written, not lost.
  assert.match(get({ key: '', changes: { light: { '--fg': '#222', '--link': '#111' }, dark: { '--fg': '#222', '--link': '#111' } } }).files[0].text, /--link: #111;/);
  // Pointed by the page at another name for the same value: the file's own link stays, unless a person pointed it there.
  const at = (o) => get({ key: '', changes: { light: { '--fg': '#222', '--link': 'var(--fg2)', '--fg2': '#222' }, dark: { '--fg': '#222' } }, ...o });
  assert.doesNotMatch(at({}).files[0].text, /fg2/); assert.deepEqual(at({}).absent, ['--fg2'], 'one the files do not say is left out, and said');
  const n = get({ name: 'My sea', slug: 'my-sea', from: 'reef', changes: { light: { '--bg': '#0a7b3c' } } }).files;
  assert.equal(n[0].path, 'src/my-sea.css'); assert.match(n[0].text, /extends: reef/); assert.match(n[0].text, /--bg: #0a7b3c/);
  assert.deepEqual(get({ name: 'Same', slug: 'same', from: '', changes: { light: { '--bg': '#fff' } } }), { why: 'same' });
});

test('a mode that is a media query is written in that query, and made where the file has none', () => {
  const q = systemOf({ axes: [[L, { name: 'More', cssSelector: 'media:(prefers-contrast: more)' }]] }), files = [{ path: 'a.css', theme: '', text: ':root {\n  --line: #ccc;\n}\n' }];
  const [f] = clean(ownEdit(files, { More: { '--line': '#000000' } }, { sys: q }));
  assert.match(f.text, /@media \(prefers-contrast: more\) \{\n {2}:root \{\n {4}--line: #000;\n {2}\}\n\}/);
  const [g] = changed(ownEdit([{ path: 'a.css', theme: '', text: f.text }], { More: { '--line': '#111111' } }, { sys: q })); assert.deepEqual(g.put, ['    --line: #111;']);
});

test('a new theme takes no comment that says another theme\'s values, and starts at the margin', () => {
  const q = systemOf({ axes: [[L, D]] }), mould = `  /* All of it */
  :root {
    /* The brand */
    --brand: #111111;  /* brand, 7:1 on #fff */
    --edge: #222222;  /* every outline */
    --gap: 4px;
  }
  @media (prefers-color-scheme: dark) {
    :root {
      /* --gap: one size in both */
      --brand: #eeeeee;  /* D=N100 */
    }
  }
`;
  const [f] = clean(ownNew([{ path: 'a.css', theme: '', text: mould }], { Light: { '--brand': '#0000ff', '--edge': '#00ff00' }, Dark: { '--brand': '#aaaaff', '--edge': '#00ff00' } }, { sys: q, theme: 'sea', name: 'Sea' }));
  assert.equal(f.text, `:root {
  /* The brand */
  --brand: #0000ff;
  --edge: #00ff00;  /* every outline */
}
@media (prefers-color-scheme: dark) {
  :root {
    --brand: #aaaaff;
  }
}
`);
});

test('the menu says each theme\'s own file by name, how many it has, or why there is none', () => {
  const data = { list: [{ key: '', name: '' }, { key: 'reef', name: 'Reef' }, { key: 'dune', name: 'Dune' }], themes: { '': { files: [{ path: 'src/a.css' }, { path: 'src/b.css' }] }, reef: { files: [{ path: 'src/reef.css' }] }, dune: { why: 'built' } } };
  const said = menuOf(data, [{ key: 'Reef' }, { key: 'dune' }, { key: 'gone' }]);
  assert.deepEqual([said[''], said.Reef], [{ many: 2, fresh: '' }, { path: 'src/reef.css', fresh: '{slug}.css' }]);
  assert.match(said.dune.why, /^A build makes it/); assert.match(said.gone.why, /^The project has no token file/);
});

// A system published as one whole stylesheet a mode is handed back as those very files (own-cells.mjs).
const { keptOf, mergeHosted } = await import('../lib/hosted-tokens.mjs'), { ownFiles } = await import('../lib/own-offer.mjs'), { ownOfFigma } = await import('../lib/own-format-files.mjs');
const P = { name: 'Phone', cssSelector: 'data:size=phone' }, SET = { light_desktop: ['#FFFFFF', '#0A5FFF', 16], dark_desktop: ['#000000', '#88AAFF', 16], light_phone: ['#FFFFFF', '#0A5FFF', 8], dark_phone: ['#000000', '#88AAFF', 8] };
const whole = ([bg, brand, pad]) => `/* Acme. Do not edit */\n:root{\n\t--bg: ${bg};\n\t--brand: ${brand}; /* main */\n\t--link: ${brand};\n\t--pad: ${pad}px\n}`;
const published = Object.entries(SET).map(([n, v]) => ({ url: `https://files.acme.test/kit/${n}.css?v=3`, css: whole(v) }));
const CELLS = { figma: { modes: [L, D], collections: [{ modes: [{ name: 'Desktop', cssSelector: 'root' }, P] }] }, paths: { themeCSS: 'src/tokens.hosted.css' } };
const hostedProject = (files = published, o) => project({ 'src/tokens.hosted.css': mergeHosted(files).css, 'src/tokens.hosted.snapshot.json': keptOf(files, o) });
const diffOf = (files) => Object.fromEntries(files.map((f) => [f.path, linesChanged(whole(SET[f.path.split('/').pop().replace('.css', '')]), f.text).put.map((l) => l.trim())]).filter(([, l]) => l.length));

test('published as one file a mode: every file comes back by its name, and a change goes to the files of its mode alone', () => {
  const root = hostedProject(), data = ownData(root, CELLS, []), get = (ask) => ownFiles(data, { names: {}, ...ask });
  assert.deepEqual(menuOf(data, []), { '': { many: 4, fresh: '' } });
  assert.deepEqual(get({ key: '' }).files, Object.entries(SET).map(([n, v]) => ({ path: `${n}.css`, text: whole(v) })), 'nothing changed: byte for byte');
  assert.deepEqual(diffOf(get({ key: '', changes: { light: { '--brand': '#ff0000' } } }).files), { 'light_desktop.css': ['--brand: #FF0000; /* main */'], 'light_phone.css': ['--brand: #FF0000; /* main */'] });
  assert.deepEqual(diffOf(get({ key: '', changes: { Phone: { '--pad': '4px' } } }).files), { 'light_phone.css': ['--pad: 4px'], 'dark_phone.css': ['--pad: 4px'] });
  assert.deepEqual(diffOf(get({ key: '', changes: { light: { '--pad': '20px' } } }).files), { 'light_desktop.css': ['--pad: 20px'] }, 'a phone has a size of its own, and keeps it');
  // No file points at a token, so none starts to: the value is written, at its opacity.
  assert.deepEqual(diffOf(get({ key: '', changes: { dark: { '--brand': '#00ff00', '--link': 'color-mix(in srgb, var(--brand) 50%, transparent)' } } }).files)['dark_phone.css'], ['--brand: #00FF00; /* main */', '--link: #00FF0080;']);
  assert.deepEqual(get({ key: '', changes: { light: { '--none': '1px' } } }).absent, ['--none']); assert.equal(get({ key: '', changes: { Watch: { '--pad': '1px' } } }).why, 'mode');
});
test('published as one file a mode: a new theme is a whole set in its own folder, and so is one only Figma has', () => {
  const data = ownData(hostedProject(), CELLS, [{ key: 'moss', name: 'Moss' }], { whole: () => ({ Light: { '--brand': '#0a7b3c' }, Dark: { '--gone': '1px' } }) }), get = (ask) => ownFiles(data, { names: {}, ...ask });
  assert.deepEqual(menuOf(data, [{ key: 'moss' }]).moss, { many: 4, fresh: '' }); assert.ok(JSON.stringify(data.themes.moss).length < 200, 'its files are made when asked for, never carried');
  assert.deepEqual(diffOf(get({ key: 'moss' }).files), { 'moss/light_desktop.css': ['--brand: #0A7B3C; /* main */'], 'moss/light_phone.css': ['--brand: #0A7B3C; /* main */'] });
  const sea = get({ name: 'Sea', slug: 'sea', from: 'moss', changes: { dark: { '--bg': '#010203' } } }).files; assert.deepEqual(sea.map((f) => f.path), Object.keys(SET).map((n) => `sea/${n}.css`)); assert.match(sea[0].text, /#0A7B3C/);
  assert.deepEqual(get({ name: 'Same', slug: 'same', from: '', changes: { light: { '--bg': '#fff' } } }), { why: 'same' });
  const make = new Function(makerSource(data))(); assert.deepEqual(make.own({ key: 'moss', names: {} }, {}), get({ key: 'moss' }), 'the page runs the same code');
});
test('published files: Figma\'s values go into them, and a copy that is not theirs any more is never handed back', () => {
  const r = ownOfFigma(hostedProject(), CELLS, [{ figma: 'brand', var: '--brand', modes: ['Light', 'Dark'], values: ['#ff0000', '#88aaff'] }]); assert.deepEqual(diffOf(r.files), { 'light_desktop.css': ['--brand: #FF0000; /* main */'], 'light_phone.css': ['--brand: #FF0000; /* main */'] });
  const why = (root) => ownFormat(root, CELLS).themes[''].why;
  assert.equal(why(project({ 'src/tokens.hosted.css': mergeHosted(published).css.replace('#0A5FFF', '#0A5FFE'), 'src/tokens.hosted.snapshot.json': keptOf(published) })), 'hosted');
  // One stylesheet, or two, is handed back as one, or as two.
  assert.deepEqual(ownFormat(hostedProject(published.slice(0, 1)), CELLS).themes[''].files.map((f) => f.path), ['light_desktop.css']); assert.deepEqual(ownFormat(hostedProject(published.slice(0, 2)), CELLS).themes[''].files.map((f) => f.path), ['light_desktop.css', 'dark_desktop.css']);
});

test('published with modes inside the files: a change goes into the block of its mode, and a split by content stays split', () => {
  const inner = [{ on: 'media:(max-width: 600px)', size: 'phone' }], at = (bg, brand) => `:root {\n  --bg: ${bg};\n  --brand: ${brand};\n  --pad: 16px;\n}\n@media (max-width: 600px) {\n  :root {\n    --pad: 8px;\n  }\n}\n`;
  const two = [['light', at('#ffffff', '#0a5fff')], ['dark', at('#000000', '#88aaff')]].map(([n, css]) => ({ url: `https://files.acme.test/kit/${n}.css`, css }));
  const inProject = (files, o) => ownData(project({ 'src/tokens.hosted.css': mergeHosted(files, o).css, 'src/tokens.hosted.snapshot.json': keptOf(files, o) }), CELLS, []), data = inProject(two, { inner }), get = (d, changes) => { const r = ownFiles(d, { key: '', names: {}, changes }); assert.ok(r.files, JSON.stringify(r)); return r.files; };
  assert.deepEqual(get(data).map((f) => [f.path, f.text]), two.map((f) => [f.url.split('/').pop(), f.css]));
  const put = (files, was) => Object.fromEntries(files.map((f, i) => [f.path, linesChanged(was[i].css, f.text).put.map((l) => l.trim())]));
  assert.deepEqual(put(get(data, { Phone: { '--pad': '4px' } }), two), { 'light.css': ['--pad: 4px;'], 'dark.css': ['--pad: 4px;'] }); assert.match(get(data, { Phone: { '--pad': '4px' } })[0].text, /--pad: 16px;[\s\S]*@media[\s\S]*--pad: 4px;/);
  assert.deepEqual(put(get(data, { light: { '--brand': '#ff0000' } }), two), { 'light.css': ['--brand: #ff0000;'], 'dark.css': [] });
  assert.deepEqual(put(get(data, { Phone: { '--brand': '#ff0000' }, light: { '--brand': '#ff0000' } }), two), { 'light.css': ['--brand: #ff0000;'], 'dark.css': [] }, 'dark had its own, and the phone follows');
  const parts = [['colours_light', ':root { --bg: #fff; --brand: #00f; }'], ['colours_dark', ':root { --bg: #000; --brand: #88f; }'], ['spacing', ':root { --pad: 16px; }']].map(([n, css]) => ({ url: `https://files.acme.test/kit/${n}.css`, css: css.replace(/([{;]) /g, '$1\n  ') })), split = inProject(parts);
  assert.match(mergeHosted(parts).css, /:root \{\n {2}--bg: #fff;\n {2}--brand: #00f;\n {2}--pad: 16px;\n\}\n:root\[data-theme="dark"\] \{\n {2}--bg: #000;\n {2}--brand: #88f;\n\}/);
  assert.deepEqual(put(get(split, { dark: { '--bg': '#111' } }), parts), { 'colours_light.css': [], 'colours_dark.css': ['--bg: #111;'], 'spacing.css': [] }); assert.deepEqual(put(get(split, { light: { '--pad': '20px' } }), parts)['spacing.css'], ['--pad: 20px;']);
});
