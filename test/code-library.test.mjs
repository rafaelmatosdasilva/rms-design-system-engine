// A system that lives only in code, planned as Figma variables and styles (code-library.mjs) and built by the same
// script a described library is (library-build.mjs), in a stand-in for Figma that keeps what is written on it. Acme is
// invented, and so is every value.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { codeLibrary, codeModes, describedByCode, fontParts } from '../lib/code-library.mjs';
import { libraryPlan, libraryScript, libraryScripts } from '../lib/library-build.mjs';
import { undoScript } from '../lib/figma-undo.mjs';
import { figmaWriteVerdict, noteFigmaRun } from '../lib/guard.mjs';
import { figmaWorld, run } from './figma-world.mjs';
import { tempDir } from './helpers.mjs';

const CSS = `:root {
  --blue-600: #1f5fd6; --white: #fff; --ink: 222 47% 11%;
  --color-primary: var(--blue-600); --color-surface: #ffffff; --color-border: #cccccc;
  --space-2: 8px; --space-4: 1rem; --space-6: calc(var(--space-4) * 1.5);
  --radius-md: 6px; --border-width: 1px; --opacity-muted: .6; --z-modal: 100;
  --font-body: "Acme Sans", sans-serif; --font-size-sm: 14px; --font-size-md: 16px; --font-weight-md: 600;
  --line-height-md: 1.5; --letter-spacing-md: 0.02em;
  --duration-fast: .15s; --ease-out: cubic-bezier(0, 0, .2, 1);
  --shadow-ink: rgb(0 0 0 / .2); --shadow-md: 0 2px 4px var(--shadow-ink), inset 0 0 0 1px #0003;
}
[data-theme="dark"] { --color-primary: #8ab4ff; --color-surface: #10151f; --shadow-ink: rgb(0 0 0 / .6); }`;
const FONTS = [['Inter', 'Regular'], ['Acme Sans', 'Regular'], ['Acme Sans', 'SemiBold']];
const read = (css, cfg = {}) => codeLibrary({ sources: [{ file: 'src/tokens.css', text: css }], axes: codeModes(cfg, css), naming: cfg.figma?.namingConvention });
const planOf = (css, cfg) => libraryPlan({ system: 'Acme', tokens: [], themes: [], components: [], code: read(css, cfg) });
const said = (x) => x.listed.map((l) => `${l.ask ? '? ' : ''}${l.what}: ${l.why}`).join('\n');
const inCollection = (x, name) => Object.fromEntries((x.collections.find((c) => c.name === name)?.variables ?? []).map((v) => [v.name, v]));

test('each token is a variable of its kind: a mode a theme, an alias kept, where it applies and the code\'s own name beside it', () => {
  const x = read(CSS);
  assert.deepEqual(x.collections.map((c) => [c.name, c.modes]), [['Color', ['Light', 'Dark']], ['Spacing', [null]], ['Radius', [null]], ['Border', [null]], ['Opacity', [null]], ['Number', [null]], ['Typography', [null]], ['Motion', [null]]], 'a collection that no theme changes keeps one mode');
  const color = inCollection(x, 'Color');
  assert.deepEqual(color['color/primary'].values, { Light: { alias: 'blue/600' }, Dark: { value: { r: 0.5412, g: 0.7059, b: 1, a: 1 } } });
  assert.equal(color['color/primary'].code, '--color-primary');
  assert.ok(Math.abs(color.ink.values.Light.value.b - 0.1617) < 0.001, 'a colour written as its channels alone');
  assert.equal(color['color/border'].type, 'COLOR', 'a border\'s colour is a colour');
  const space = inCollection(x, 'Spacing');
  assert.deepEqual(['space/2', 'space/4', 'space/6'].map((n) => space[n].values[''].value), [8, 16, 24], 'rem and a calc() of fixed sizes, in px');
  assert.deepEqual(space['space/2'].scopes, ['GAP', 'WIDTH_HEIGHT']);
  assert.deepEqual(inCollection(x, 'Radius')['radius/md'].scopes, ['CORNER_RADIUS']);
  assert.equal(inCollection(x, 'Opacity')['opacity/muted'].values[''].value, 60, 'Figma keeps an opacity as a percentage');
  assert.equal(inCollection(x, 'Motion')['duration/fast'].values[''].value, 150);
  assert.equal(inCollection(x, 'Typography')['font/body'].values[''].value, 'Acme Sans');
  assert.equal(x.listed.length, 1, said(x));
});

test('the type scale is text styles and a shadow an effect style, each bound to the variable it is written with', () => {
  const x = read(CSS);
  const md = x.textStyles.find((s) => s.name === 'text/md');
  assert.deepEqual([md.fontSize, md.lineHeight, md.letterSpacing, md.font], [16, { unit: 'PERCENT', value: 150 }, { unit: 'PERCENT', value: 2 }, { family: 'Acme Sans', weight: 600 }]);
  assert.deepEqual(md.binds, { fontSize: 'font/size-md', fontWeight: 'font/weight-md', fontFamily: 'font/body' });
  assert.deepEqual(x.effectStyles.map((e) => [e.name, e.effects.map((f) => [f.type, f.y, f.radius, f.spread, f.variable ?? null])]), [['shadow/md', [['DROP_SHADOW', 2, 4, 0, 'shadow/ink'], ['INNER_SHADOW', 0, 0, 1, null]]]]);
  // A class that sets nothing but type is a text style the code already has, and is taken before the scale.
  const own = read(`${CSS}\n.text-title { font: 700 24px/1.2 var(--font-body); }\n.card { font-size: 12px; color: red; }`);
  assert.deepEqual(own.textStyles.map((s) => [s.name, s.fontSize, s.font.weight, s.lineHeight.value]), [['text/title', 24, 700, 120]]);
  assert.deepEqual(fontParts('italic 600 14px/20px "Acme Sans", serif'), { size: '14px', lineHeight: '20px', weight: '600', family: '"Acme Sans", serif', italic: true });
  assert.equal(fontParts('16px'), null);
});

test('what the code does not settle is asked, and what Figma cannot hold is listed, never guessed', () => {
  const x = read(`:root { --font-ui: system-ui, sans-serif; --font-size-md: 16px; --space-fluid: clamp(1rem, 2vw, 2rem); --width-half: 50%; --hero: linear-gradient(red, blue); --gone: var(--nowhere); --shadow-a: 0 1px 2px #000; --color-page: #fff; --gap-a: 8px; }
    .dark { --color-page: #000; --shadow-a: 0 1px 2px #fff; --color-only: #123456; }
    @media (min-width: 800px) { :root { --gap-a: 16px; } }`);
  const words = said(x);
  assert.match(words, /\? --font-ui: the code leaves the font to the computer \(system-ui, sans-serif\): which font should Figma use/);
  assert.match(words, /\? --color-only: the code gives it no value in Light/);
  assert.match(words, /--space-fluid: .* depends on where it is used/);
  assert.match(words, /--width-half: 50% depends on where it is used/);
  assert.match(words, /--hero: a gradient/);
  assert.match(words, /--gone: it points at a custom property the stylesheets do not declare/);
  assert.match(words, /--shadow-a: it is written anew in Dark, and an effect style holds one shadow: Light's is drawn/);
  assert.match(words, /--gap-a: changes with the width of the screen/);
  const names = x.collections.flatMap((c) => c.variables.map((v) => v.name));
  for (const n of ['font/ui', 'space/fluid', 'width/half', 'hero', 'gone']) assert.ok(!names.includes(n), `${n} is not made`);
});

test('another axis the project names is a collection of its own, and a prefix every name carries is a folder above the others', () => {
  const cfg = { figma: { collections: [{ name: 'density', modes: [{ name: 'Cosy', snapshotKey: 'cosy', cssSelector: 'root' }, { name: 'Tight', snapshotKey: 'tight', cssSelector: 'data:density=tight' }] }] } };
  const x = read(':root { --ac-row-height: 40px; --ac-space-s: 8px; --ac-color-page: #fff; }\n[data-density="tight"] { --ac-row-height: 32px; }', cfg);
  assert.deepEqual(x.collections.find((c) => c.name === 'Size density'), { name: 'Size density', modes: ['Cosy', 'Tight'], variables: [{ name: 'ac/row/height', type: 'FLOAT', values: { Cosy: { value: 40 }, Tight: { value: 32 } }, description: null, code: '--ac-row-height', scopes: ['WIDTH_HEIGHT'] }] });
  assert.ok(inCollection(x, 'Spacing')['ac/space/s']);
  // A block that is no light or dark keeps its own word, never one made up for it.
  const tone = read(':root { --a: #fff; }\n[data-tone="soft"] { --a: #eee; }');
  assert.deepEqual(tone.collections[0].modes, ['Default', 'Soft']);
});

test('built twice, the second run changes nothing; a value or a theme changed in the code changes only that, and has its way back', async () => {
  const figma = figmaWorld({ fonts: FONTS });
  const first = await run(libraryScript(planOf(CSS)), figma);
  assert.deepEqual([first.missing, first.faults, first.changed], [[], [], []], JSON.stringify(first));
  const vars = await figma.variables.getLocalVariablesAsync(), by = (n) => vars.find((v) => v.name === n);
  assert.deepEqual([by('color/primary').codeSyntax.WEB, by('radius/md').scopes], ['var(--color-primary)', ['CORNER_RADIUS']]);
  const md = (await figma.getLocalTextStylesAsync()).find((s) => s.name === 'text/md');
  assert.deepEqual([md.fontName, md.fontSize, md.boundVariables.fontSize.id], [{ family: 'Acme Sans', style: 'SemiBold' }, 16, by('font/size-md').id]);
  const [shadow] = await figma.getLocalEffectStylesAsync();
  assert.equal(shadow.effects[0].boundVariables.color.id, by('shadow/ink').id);
  const again = await run(libraryScript(planOf(CSS)), figma);
  assert.deepEqual([again.made, again.changed, again.undo, again.missing], [[], [], [], []], JSON.stringify(again));

  const moved = CSS.replace('--radius-md: 6px', '--radius-md: 8px').replace('0 2px 4px', '0 3px 4px').replace('--line-height-md: 1.5', '--line-height-md: 1.4');
  const third = await run(libraryScript(planOf(moved)), figma);
  assert.deepEqual([third.made, third.changed], [[], ['variable radius/md', 'text style text/md', 'effect style shadow/md']]);
  assert.deepEqual([by('radius/md').valuesByMode[Object.keys(by('radius/md').valuesByMode)[0]], md.lineHeight.value, shadow.effects[0].offset.y], [8, 140, 3]);
  const back = await run(undoScript(third.undo, { what: 'build-library' }), figma);
  assert.deepEqual(back.failed, []);
  assert.deepEqual([md.lineHeight.value, shadow.effects[0].offset.y], [150, 2], 'a style is put back as a variable is');

  // All of it taken back: a style is found by its own call, since it is no node.
  const gone = await run(undoScript(first.undo, { what: 'build-library' }), figma);
  assert.deepEqual(gone.failed, []);
  assert.deepEqual([(await figma.getLocalTextStylesAsync()).length, (await figma.getLocalEffectStylesAsync()).length, vars.filter((v) => figma.all.has(v.id)).length], [0, 0, 0]);
});

test('a theme added to the code later names the one mode there was, and a font or a mode Figma does not have is said', async () => {
  const light = ':root { --color-page: #fff; --color-line: #eee; --font-body: "Acme Sans"; --font-size-md: 16px; }';
  const figma = figmaWorld({ fonts: [['Inter', 'Regular']] });
  const first = await run(libraryScript(planOf(light)), figma);
  assert.match(first.missing.join(), /text style text\/md: the font Acme Sans 400 is not in this Figma, so it keeps Inter Regular/);
  const then = await run(libraryScript(planOf(`${light}\n.dark { --color-page: #000; }`)), figma);
  const [color] = await figma.variables.getLocalVariableCollectionsAsync();
  assert.deepEqual(color.modes.map((m) => m.name), ['Light', 'Dark'], JSON.stringify(then));
  assert.ok(!then.changed.includes('variable font/body'));
  const small = await run(libraryScript(planOf(`${light}\n.dark { --color-page: #000; }`)), figmaWorld({ maxModes: 1 }));
  assert.match(small.faults.join(), /Color mode Dark: Figma does not take another mode here/);
});

test('a build too long for one script is several, each finding what those before it made', async () => {
  const many = `:root { ${Array.from({ length: 60 }, (_, i) => `--color-step${i}: ${i >= 10 ? `var(--color-step${i - 10})` : '#123456'};`).reverse().join(' ')} --font-size-md: 16px; --font-body: "Acme Sans"; --shadow-a: 0 1px 2px var(--color-step59); }`;
  const plan = planOf(many), bare = libraryScript({ ...plan, collections: [], textStyles: [], effectStyles: [] }).length, max = bare + 2500;
  assert.equal(libraryScripts(plan).length, 1);
  const parts = libraryScripts(plan, max);
  assert.ok(parts.length > 1 && parts.every((p) => p.length <= max), parts.map((p) => p.length).join());
  const figma = figmaWorld({ fonts: FONTS });
  for (const p of parts) { const r = await run(p, figma); assert.deepEqual([r.missing, r.faults], [[], []], JSON.stringify(r)); }
  assert.equal((await figma.variables.getLocalVariablesAsync()).length, 62);
  for (const p of parts) { const r = await run(p, figma); assert.deepEqual([r.made, r.changed], [[], []], JSON.stringify(r)); }
});

test('only a system with no Figma is filled from its code, with or without a description', () => {
  const dir = tempDir('code-library-');
  mkdirSync(join(dir, 'src'));
  writeFileSync(join(dir, 'src', 'tokens.css'), CSS);
  const desc = describedByCode(dir, { name: 'Acme', figmaFileKey: '' }, { why: 'no DSDS view' });
  assert.deepEqual([desc.system, desc.code.files, desc.why], ['Acme', ['src/tokens.css'], undefined]);
  assert.equal(describedByCode(dir, { figmaFileKey: 'abc' }, { why: 'no DSDS view' }).code, undefined);
  const held = { tokens: [{}] };
  assert.equal(describedByCode(dir, { figmaFileKey: '' }, held), held);
  const named = describedByCode(dir, { name: 'Acme', figmaFileKey: '', figma: { modes: [{ name: 'Light', snapshotKey: 'light', cssSelector: 'root' }] } }, {});
  assert.match(said(named.code), /the Dark theme: the stylesheets set it and ds-config\.json \(figma\.modes\) does not name it/);
});

test('--build-library on a project with only code: the plan first, one script, nothing written to the code, and the guard lets that script through', { timeout: 300000 }, async () => {
  const dir = tempDir('code-library-cli-');
  mkdirSync(join(dir, 'src'));
  writeFileSync(join(dir, 'src', 'tokens.css'), CSS);
  writeFileSync(join(dir, 'ds-config.json'), JSON.stringify({ name: 'Acme', figmaFileKey: '', framework: 'react' }));
  const env = { ...process.env, NO_COLOR: '1' }; delete env.CI;
  const r = spawnSync(process.execPath, [join(import.meta.dirname, '..', 'lib', 'audit.mjs'), '--build-library'], { cwd: dir, encoding: 'utf8', env });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /Acme, from its code \(src\/tokens\.css\): 20 variables in 8 collections \(Light, Dark\), 2 text styles, 1 effect style, 0 components/);
  assert.match(r.stdout, /• Color \(Light, Dark\): blue\/600, white, ink/);
  assert.match(r.stdout, /in an empty Figma file the person names/);
  const out = join(dir, '.design-system-engine-out', 'handback');
  assert.deepEqual(readdirSync(out).sort(), ['build-library.js', 'build-library.json'], 'no patch: the code is where it comes from');
  const script = readFileSync(join(out, 'build-library.js'), 'utf8');
  // The script the engine wrote is let through on a yes, asked about without one, and any other write is refused.
  assert.equal(figmaWriteVerdict(script, { root: dir, userText: 'yes' }), null);
  assert.equal(figmaWriteVerdict(script, { root: dir, userText: 'what is this?' })?.decision, 'ask');
  assert.equal(figmaWriteVerdict(script.replace('#', '##') + '\nfigma.createPage();', { root: dir, userText: 'yes' })?.decision, 'deny');
  const figma = figmaWorld({ fonts: FONTS }), answer = await run(script, figma);
  const lines = noteFigmaRun({ tool_name: 'mcp__figma__use_figma', tool_input: { code: script }, tool_response: answer }, { root: dir });
  assert.match(lines[0], /The way back from this change/);
  assert.equal(JSON.parse(readFileSync(join(out, 'figma-undo.json'), 'utf8')).what, '--build-library');
});
