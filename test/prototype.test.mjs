// Prototypes: only the design system's own components and options, the engine's neutral layout where the system has
// none, nothing invented, and every gap listed. Screens designed in Figma become starting points.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { checkPrototype, pieceCatalog, systemScales, systemFamily, mergeGaps, gapLine } from '../lib/prototype-pieces.mjs';
import { screenToPrototype, layoutHabits, screenCaptureScript } from '../lib/screen-layout.mjs';
import { styleBlocks } from '../lib/control-center-gen.mjs';
import { fixtureProject, budget, tempDir } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const TIDEPOOL = join(ENGINE, 'test', 'fixtures', 'tidepool-figma');

const catalog = { components: {
  chip: { props: { Size: { type: 'enum', values: ['M', 'L'] }, Label: { type: 'text' } } },
  button: { props: { Label: { type: 'text' }, Disabled: { type: 'enum', values: ['False', 'True'] } } },
  tag: { props: { Tone: { type: 'enum', values: ['Neutral', 'Positive'] }, Label: { type: 'text' } } },
} };
const view = { components: [
  { name: 'chip', controls: [{ label: 'Size', prop: 'Size' }, { label: 'Label', prop: 'Label' }] },
  { name: 'button', controls: [{ label: 'Label', prop: 'Label' }] },
  { name: 'tag', controls: [{ label: 'Tone', prop: 'Tone' }, { label: 'Label', prop: 'Label' }] },
] };
const scales = { spacing: [{ name: 'gap/s', var: '--gap-s', value: '4px' }, { name: 'padding/m', var: '--padding-m', value: '12px' }], text: [{ name: 'm', size: '14px', weight: '500', lh: '20px' }] };

test('a composition of the system\'s components with the engine\'s layout passes, and the engine\'s layout is a gap', () => {
  const ui = { component: 'Page', props: { padding: 'padding/m', width: 820 }, children: [
    { component: 'Text', props: { text: 'Settings', style: 'm', as: 'h1' } },
    { component: 'Row', props: { gap: 'gap/s', grow: true }, children: [{ component: 'chip', props: { Size: 'L', Label: 'Email' } }, { component: 'button', props: { Label: 'Save' } }] },
  ] };
  const r = checkPrototype(ui, { catalog, view, scales, name: 'settings' });
  assert.equal(r.ok, true, JSON.stringify(r.findings));
  assert.deepEqual(r.gaps.filter((g) => g.kind === 'layout').map((g) => g.need).sort(), ['a Page layout component', 'a Row layout component']);
});

test('an invented component, a wrong option, a typed size or a style the system lacks is an error, never drawn', () => {
  const ui = { component: 'Page', props: { padding: '16px' }, children: [
    { component: 'Toggle' }, { component: 'chip', props: { Size: 'large' } }, { component: 'Text', props: { text: 'x', style: 'xl' } },
  ] };
  const r = checkPrototype(ui, { catalog, view, scales });
  assert.equal(r.ok, false);
  const m = r.findings.filter((f) => f.level === 'error').map((f) => f.message).join('\n');
  assert.match(m, /"Toggle" is not in the catalog.*write a Missing box with the need instead/);
  assert.match(m, /chip\.Size = "large" is not one of M, L/);
  assert.match(m, /Page\.padding = "16px" is not one of none, gap\/s, padding\/m/);
  assert.match(m, /Text\.style = "xl"/);
});

test('a need nothing fits is a Missing box, a stand-in is listed, and both go on the gaps list', () => {
  const ui = { component: 'Stack', children: [
    { component: 'Missing', props: { need: 'a toggle switch', kind: 'component', closest: 'chip' } },
    { component: 'tag', props: { Tone: 'Positive', Label: 'Saved', standInFor: 'a success message' } },
  ] };
  const r = checkPrototype(ui, { catalog, view, scales, name: 'p1' });
  assert.equal(r.ok, true, JSON.stringify(r.findings));
  assert.ok(r.gaps.some((g) => g.need === 'a toggle switch' && g.closest === 'chip'));
  assert.ok(r.gaps.some((g) => g.need === 'a success message' && g.used === 'tag'));
  const missingNeed = checkPrototype({ component: 'Missing' }, { catalog, view, scales });
  assert.equal(missingNeed.ok, false, 'a Missing box must say what it stands for');
});

test('a system component with the same name as an engine piece always wins', () => {
  const pieces = pieceCatalog(scales, ['Stack', 'button']);
  assert.ok(!pieces.Stack, 'the system has its own Stack');
  assert.ok(pieces.Row && pieces.Page);
});

test('a prop Figma and the code do not agree on is drawn with its default, and said', () => {
  const r = checkPrototype({ component: 'button', props: { Label: 'Go', Disabled: 'True' } }, { catalog, view, scales });
  assert.equal(r.ok, true);
  assert.ok(r.findings.some((f) => f.level === 'warning' && /button\.Disabled=True: the system's CSS has no class for it: drawn without it/.test(f.message)));
});

test('gaps from every prototype merge by need, the most needed first', () => {
  const merged = mergeGaps({ a: [{ need: 'a toggle', kind: 'component' }, { need: 'a Row layout component', kind: 'layout' }], b: [{ need: 'A toggle', kind: 'component' }] });
  assert.equal(merged[0].need, 'a toggle');
  assert.deepEqual(merged[0].prototypes, ['a', 'b']);
  assert.match(gapLine(merged[0]), /needed in 2 prototypes: a, b/);
});

test('the page takes the system\'s own surface, text colour and font family, never a component\'s', () => {
  const v = { components: [{ name: 'buttonSecondary' }], tokens: { colors: [{ group: 'x', items: [
    { figma: 'buttonSecondary/background/default', var: '--buttonSecondary-background' },
    { figma: 'semantic/surface/elevationLow', var: '--semantic-surface-elevationLow' },
    { figma: 'semantic/content/primary', var: '--semantic-content-primary' },
  ] }] } };
  const sc = systemScales(v, {}, '.a { font: 500 12px/16px Inter, sans-serif } .b { font-family: Inter, sans-serif }');
  assert.equal(sc.surface, '--semantic-surface-elevationLow');
  assert.equal(sc.ink, '--semantic-content-primary');
  assert.equal(systemFamily('.a{font: 500 12px/16px Inter, sans-serif} .b{font: 500 14px/20px Inter, sans-serif} .c{font-family: Georgia}'), 'Inter, sans-serif');
});

test('an app page used as a stylesheet gives only its <style> blocks', () => {
  assert.equal(styleBlocks('<html><style>.a{color:red}</style><body><div>Loading…</div><script>x()</script><style>.b{}</style></body></html>'), '.a{color:red}\n.b{}');
});

// ── Screens to starting points ────────────────────────────────────────────────────────────────────────────────────
const capture = JSON.parse(readFileSync(join(TIDEPOOL, 'src', 'figma', 'figma-screen-layout.snapshot.json'), 'utf8'));
const tpScales = { spacing: [{ name: 'gap/s', var: '--gap-s', value: '4px' }, { name: 'padding/s', var: '--padding-s', value: '8px' }, { name: 'padding/m', var: '--padding-m', value: '12px' }], text: [{ name: 'm', size: '14px', weight: '500', lh: '20px' }, { name: 's', size: '12px', weight: '500', lh: '16px' }] };
const tpCatalog = { components: {
  field: { props: {} }, button: { props: { Label: { type: 'text' }, Disabled: { type: 'enum', values: ['False', 'True'] } } },
  chip: { props: { Size: { type: 'enum', values: ['M', 'L'] }, Icon: { type: 'enum', values: ['False', 'True'] }, Label: { type: 'text' } } },
  tag: { props: { Tone: { type: 'enum', values: ['Neutral', 'Positive'] }, Label: { type: 'text' } } },
} };

test('a designed screen becomes the same arrangement in the system\'s components and the engine\'s pieces', () => {
  const { prototype, gaps } = screenToPrototype(capture.screens[0], { catalog: tpCatalog, scales: tpScales });
  assert.equal(prototype.component, 'Page');
  assert.deepEqual(prototype.props, { gap: 'padding/m', padding: 'padding/m', width: '360' });
  assert.deepEqual(prototype.children.map((c) => c.component), ['Text', 'field', 'Row', 'button']);
  assert.equal(prototype.children[0].props.style, 'm');
  const row = prototype.children[2];
  assert.deepEqual(row.props, { gap: 'padding/s' });
  assert.deepEqual(row.children.map((c) => [c.component, c.props.Size ?? c.props.Tone]), [['chip', 'M'], ['chip', 'L'], ['tag', 'Positive']]);
  assert.deepEqual(prototype.children[3].props, { Label: 'Save', Disabled: 'False' }, 'State is an interaction state, not a prop the catalog lists');
  assert.deepEqual(gaps, []);
  assert.equal(checkPrototype(prototype, { catalog: tpCatalog, view: { components: [] }, scales: tpScales }).ok, true);
});

test('what a screen uses that the system does not own becomes a gap: a local component, a container look, a typed number', () => {
  const screen = { name: 'Home', tree: { kind: 'frame', name: 'Home', w: 800, layout: 'VERTICAL', children: [
    { kind: 'instance', name: 'Shell', component: '.Shell', w: 800, h: 600, layout: 'HORIZONTAL', gap: 13, children: [
      { kind: 'frame', name: 'Card', type: 'FRAME', layout: 'VERTICAL', fill: { var: 'surface/raised' }, radius: 8, fillW: true, children: [{ kind: 'instance', name: 'b', component: 'button', props: { Label: 'Go' } }] },
      { kind: 'instance', name: 'icon', component: 'Icon-search', props: {} },
    ] },
  ] } };
  const { prototype, gaps } = screenToPrototype(screen, { catalog: tpCatalog, scales: tpScales });
  const needs = gaps.map((g) => `${g.kind}: ${g.need}`).join('\n');
  assert.match(needs, /pattern: Shell as a system template/);
  assert.match(needs, /pattern: a container component like "Card" \(fill surface\/raised, corner 8px\)/);
  assert.match(needs, /token: a spacing token for 13px/);
  const shell = prototype.children[0];
  assert.equal(shell.component, 'Row');
  assert.equal(shell.children[0].props.grow, true, 'a Fill child grows along its parent');
  assert.equal(shell.children[1].component, 'Missing');
  assert.equal(shell.children[1].props.kind, 'icon');
});

test('a system component\'s slots keep what the screen put in them', () => {
  const cat = { components: { ...tpCatalog.components, panel: { props: {} } } };
  const screen = { name: 'S', tree: { kind: 'frame', name: 'S', layout: 'HORIZONTAL', children: [
    { kind: 'instance', name: 'panel', component: 'panel', layout: 'VERTICAL', children: [
      { kind: 'frame', name: 'Head', type: 'SLOT', layout: 'VERTICAL', gap: 4, gapVar: 'gap/s', children: [{ kind: 'instance', component: 'tag', props: { Label: 'New' } }] },
    ] },
  ] } };
  const { prototype } = screenToPrototype(screen, { catalog: cat, scales: tpScales });
  const panel = prototype.children[0];
  assert.equal(panel.component, 'panel');
  assert.equal(panel.children[0].component, 'Stack');
  assert.equal(panel.children[0].props.gap, 'gap/s');
  assert.equal(panel.children[0].children[0].component, 'tag');
});

test('across screens: the spacing habits and the structures that repeat', () => {
  const a = { name: 'A', prototype: { component: 'Page', props: { padding: 'padding/m' }, children: [{ component: 'Row', props: { gap: 'gap/s' }, children: [{ component: 'button' }] }] } };
  const b = { name: 'B', prototype: { component: 'Page', props: { padding: 'padding/m' }, children: [{ component: 'Row', props: { gap: 'gap/s' }, children: [{ component: 'button' }] }] } };
  const h = layoutHabits([a, b]);
  assert.deepEqual(h.pagePadding, ['padding/m']);
  assert.deepEqual(h.gaps, [{ name: 'gap/s', n: 2 }]);
  assert.deepEqual(h.repeated, [{ structure: 'Row(button)', screens: ['A', 'B'] }]);
});

test('the screen capture only reads: no create, set or remove call in it', () => {
  const js = screenCaptureScript(['1:2']);
  assert.match(js, /const SCREEN_IDS = \["1:2"\]/);
  assert.doesNotMatch(js, /\.create[A-Z]|\.remove\(|setBoundVariable|\b(n|node)\.set\(|appendChild|\.resize\(|\.characters *=[^=]|\.name *=[^=]|\.fills *=[^=]|setCurrentPage/);
});

// ── End to end on a built Tidepool ─────────────────────────────────────────────────────────────────────────────────
function builtTidepool(prefix) {
  const dir = fixtureProject(TIDEPOOL, prefix);
  const ref = join(ENGINE, 'test', 'skill-evals', 'build-reference');
  for (const p of ['src/styles/tokens.css', 'src/components/button.css', 'src/components/Button.jsx', 'src/components/chip.css', 'src/components/Chip.jsx', 'src/components/field.css', 'src/components/Field.jsx', 'src/components/tag.css', 'src/components/Tag.jsx']) {
    mkdirSync(dirname(join(dir, p)), { recursive: true }); writeFileSync(join(dir, p), readFileSync(join(ref, p), 'utf8'));
  }
  return dir;
}
const run = (dir, ...args) => spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), ...args], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' }, timeout: budget(300000) });

test('--prototype draws a valid composition with the components\' own markup and lists its gaps; an invalid one is not drawn', { timeout: budget(600000) }, () => {
  const dir = builtTidepool('tp-proto-');
  mkdirSync(join(dir, 'prototypes'), { recursive: true });
  writeFileSync(join(dir, 'prototypes', 'notify.json'), JSON.stringify({ component: 'Page', props: { padding: 'padding/m' }, children: [
    { component: 'chip', props: { Label: 'Email', Size: 'L' } },
    { component: 'tag', props: { Label: 'Saved', Tone: 'Positive', standInFor: 'a message confirming the save' } },
    { component: 'Missing', props: { need: 'a toggle switch' } },
  ] }));
  let r = run(dir, '--prototype', 'prototypes/notify.json');
  assert.equal(r.status, 0, r.stdout);
  assert.match(r.stdout, /✅ drawn: \.design-system-engine-out\/prototypes\/notify\.html/);
  assert.match(r.stdout, /component: a message confirming the save; the prototype uses tag meanwhile/);
  assert.match(r.stdout, /component: a toggle switch/);
  const page = readFileSync(join(dir, '.design-system-engine-out', 'prototypes', 'notify.html'), 'utf8');
  assert.match(page, /"markup":"\\u003cbutton class=\\"chip\\" type=\\"button\\" aria-pressed=\\"false\\">/, 'the chip is drawn from its own JSX');
  assert.match(page, /\.chip\.chip--l|\.chip--l/, 'its CSS is on the page');
  assert.match(page, /"add":\["chip--l"\]/, 'Size=L applies the class the code has');
  const gaps = JSON.parse(readFileSync(join(dir, '.design-system-engine-out', 'prototypes', 'gaps.json'), 'utf8'));
  assert.ok(gaps.merged.some((g) => g.need === 'a toggle switch'));

  writeFileSync(join(dir, 'prototypes', 'bad.json'), JSON.stringify({ component: 'Page', children: [{ component: 'Toggle' }] }));
  r = run(dir, '--prototype', 'prototypes/bad.json');
  assert.equal(r.status, 1);
  assert.match(r.stdout, /❌ 1 error\(s\): nothing drawn/);
  assert.ok(!existsSync(join(dir, '.design-system-engine-out', 'prototypes', 'bad.html')));
});

test('--prototype holds the copy to the content guidance the team wrote in its intent layer', { timeout: budget(600000) }, async () => {
  const dir = builtTidepool('tp-proto-copy-');
  const cfgPath = join(dir, 'ds-config.json');
  const cfg = JSON.parse(readFileSync(cfgPath, 'utf8'));
  writeFileSync(cfgPath, JSON.stringify({ ...cfg, intentLayer: 'docs/intent' }, null, 2));
  mkdirSync(join(dir, 'docs', 'intent'), { recursive: true });
  const { snapshotPath } = await import('../lib/doc-source-dsds.mjs');
  const snap = snapshotPath(dir, { ...cfg, intentLayer: 'docs/intent' });
  mkdirSync(dirname(snap), { recursive: true });
  writeFileSync(snap, JSON.stringify({ entities: [{ name: 'Content', kind: 'foundation', layer: 'foundations', rules: [{ text: 'Use "sign in", not "log in".' }, { text: 'Buttons start with a verb.' }] }] }));
  mkdirSync(join(dir, 'prototypes'), { recursive: true });
  writeFileSync(join(dir, 'prototypes', 'signin.json'), JSON.stringify({ component: 'Page', children: [{ component: 'button', props: { Label: 'Log in' } }] }));
  const r = run(dir, '--prototype', 'prototypes/signin.json');
  assert.match(r.stdout, /✍️ {2}COPY {2}held to 2 rules of the content guidance \(Content\): 1/, r.stdout);
  assert.match(r.stdout, /❌ "Log in" says "log in", which Content says to avoid: say "sign in"/);
  const rec = JSON.parse(readFileSync(join(dir, 'prototypes', 'signin.check.json'), 'utf8'));
  assert.ok(rec.items.some((i) => i.kind === 'copy'), 'the finding is in the check, so the prototype shows Fix');
  assert.equal(rec.ok, false);
});

test('--prototype --from-screens turns each designed screen into a drawn starting point', { timeout: budget(600000) }, () => {
  const dir = builtTidepool('tp-screens-');
  const r = run(dir, '--prototype', '--from-screens', 'src/figma/figma-screen-layout.snapshot.json');
  assert.equal(r.status, 0, r.stdout);
  assert.match(r.stdout, /✅ Settings → prototypes\/settings\.json · drawn/);
  assert.match(r.stdout, /page padding: padding\/m/);
  const start = JSON.parse(readFileSync(join(dir, 'prototypes', 'settings.json'), 'utf8'));
  assert.deepEqual(start.prototype.children.map((c) => c.component), ['Text', 'field', 'Row', 'button']);
  // A designer's edit is never overwritten without --force.
  writeFileSync(join(dir, 'prototypes', 'settings.json'), JSON.stringify({ prototype: { component: 'Page', children: [] } }));
  const again = run(dir, '--prototype', '--from-screens', 'src/figma/figma-screen-layout.snapshot.json');
  assert.match(again.stdout, /kept as it was; --force replaces it/);
});

test('a kept prototype file that is not valid JSON is named, never a stack trace', { timeout: budget(600000) }, () => {
  // Found by measuring the composition path on a system built only in Figma: every run of one task ended with a
  // raw SyntaxError from inside fromScreens, because the file it read is the person's own and nothing guarded it -
  // while the screen capture read two lines above says plainly "is not a screen capture". A trailing comma or a
  // note left in the file took the whole command down, and no command of the engine ever answers with a trace.
  const dir = builtTidepool('tp-screens-bad-');
  assert.equal(run(dir, '--prototype', '--from-screens', 'src/figma/figma-screen-layout.snapshot.json').status, 0);
  writeFileSync(join(dir, 'prototypes', 'settings.json'), '{\n  "prototype": {  // a note somebody left\n}\n');
  const r = run(dir, '--prototype', '--from-screens', 'src/figma/figma-screen-layout.snapshot.json');
  assert.doesNotMatch(r.stdout, /SyntaxError|at fromScreens|at JSON\.parse/, `a stack trace reached the person:\n${r.stdout}`);
  assert.match(r.stdout, /prototypes\/settings\.json is not valid JSON/, r.stdout);
  assert.match(r.stdout, /fix it, or --force to write it again from the screen/, 'and what to do about it');
  // The rest of the run still stands: the screens it could read are still reported on.
  assert.match(r.stdout, /HOW THESE SCREENS ARRANGE THINGS/, r.stdout);
});

// ── Asking for a prototype in words ──────────────────────────────────────────────────────────────────────────────
test('a prototype request routes to the prototype recipe and its catalog, in English and Portuguese', async () => {
  const { route } = await import('../lib/route.mjs');
  const s = { components: ['button', 'chip', 'field', 'tag'], build: true };
  for (const p of ['prototype a notification settings page with our components', 'mock up a checkout screen', 'faz um protótipo do ecrã de perfil', 'create a wireframe for the login']) {
    const r = route(p, s);
    assert.equal(r.recipe, 'prototype', p);
    assert.deepEqual(r.run, [`rms-design-system-engine --prototype --catalog --for '${p}'`], p);
  }
  assert.equal(route('how do I prototype with the engine?', s).run.length, 0, 'a how-to question runs nothing');
  assert.deepEqual(route('are our prototype pages consistent?', s).run, ['rms-design-system-engine --prototype --consistency']);
  assert.deepEqual(route('prototype a settings page that matches the others', s).run, ["rms-design-system-engine --prototype --catalog --for 'prototype a settings page that matches the others'"], 'making a page reads the catalog, which holds the product\'s arrangement');
  assert.notEqual(route('change the prototype frame in figma to 8px', s).recipe, 'prototype');
});

test('while prototyping, an edit outside prototypes/ asks first; the composition itself passes', async () => {
  const { judge } = await import('../lib/guard.mjs');
  const ask = (file) => judge({ tool_name: 'Write', tool_input: { file_path: file } }, { userText: 'prototype a settings page with our components' });
  assert.equal(ask('prototypes/settings.json'), null);
  assert.equal(ask('src/components/Toggle.jsx')?.decision, 'ask');
  assert.match(ask('src/styles/tokens.css').reason, /made only of the design system's components/);
});

test('the reply owes the gaps of the prototype just drawn, once', async () => {
  const { prototypeGapsOwed } = await import('../lib/guard.mjs');
  const root = tempDir('proto-owed-');
  mkdirSync(join(root, '.design-system-engine-out', 'prototypes'), { recursive: true });
  const write = () => writeFileSync(join(root, '.design-system-engine-out', 'prototypes', 'last.json'), JSON.stringify({ at: new Date().toISOString(), pending: true, gaps: [{ need: 'a toggle switch for each channel', kind: 'component', line: 'component: a toggle switch for each channel' }, { need: 'a Row layout component', kind: 'layout', line: 'layout: a Row layout component' }] }));
  write();
  const owed = prototypeGapsOwed(root, 'Here is your prototype. The system has no toggle switch for each channel.');
  assert.deepEqual(owed.map((g) => g.need), ['a Row layout component']);
  assert.deepEqual(prototypeGapsOwed(root, ''), [], 'checked once only');
  write();
  assert.deepEqual(prototypeGapsOwed(root, 'It needs a toggle switch per channel and a row layout component.'), []);
});

test('a page that differs from the product\'s other pages owes that too, named as a difference', async () => {
  const { stopCheck } = await import('../lib/guard.mjs');
  const root = tempDir('proto-differs-');
  mkdirSync(join(root, '.design-system-engine-out', 'prototypes'), { recursive: true });
  writeFileSync(join(root, '.design-system-engine-out', 'prototypes', 'last.json'), JSON.stringify({ at: new Date().toISOString(), pending: true, gaps: [{ need: 'page padding padding/m', kind: 'consistency', line: "page padding: padding/s here, padding/m on the product's other pages (settings)" }] }));
  const reason = stopCheck({ last_assistant_message: 'The prototype is drawn.' }, { root, cfg: {} });
  assert.match(reason, /where the prototype differs from the product's other pages/);
  assert.match(reason, /- page padding: padding\/s here, padding\/m on the product's other pages \(settings\)/);
});

test('--prototype --catalog lists the system\'s components, the engine\'s pieces with their tokens, and the format', { timeout: budget(600000) }, () => {
  const dir = builtTidepool('tp-catalog-');
  // Its components are code: a prototype is a page in that code, each component written as its card says.
  const r = run(dir, '--prototype', '--catalog');
  assert.equal(r.status, 0, r.stdout);
  // No intent layer here: the system is its code's own component files, each read from its file, Figma never read.
  assert.match(r.stdout, /Button {2}import \{ Button \} from '\.\.\/src\/components\/Button';\n\s+props: Label text = Save · Disabled boolean = false/);
  assert.doesNotMatch(r.stdout, /Figma/);
  assert.match(r.stdout, /NEXT: write prototypes\/<Name>\.jsx from the cards above/);
  // A system whose components are not code (frameworkComponents: false) composes its prototype from the engine's pieces.
  const cfgFile = join(dir, 'ds-config.json');
  writeFileSync(cfgFile, JSON.stringify({ ...JSON.parse(readFileSync(cfgFile, 'utf8')), frameworkComponents: false }, null, 2));
  const c = run(dir, '--prototype', '--catalog');
  assert.match(c.stdout, /chip\s+Size=M\|L/);
  assert.match(c.stdout, /Stack\s+gap=none\|gap\/s\|padding\/xs\|padding\/s\|padding\/m/);
  assert.match(c.stdout, /Text\s+text=<text>\s+style=m\|s/);
  assert.match(c.stdout, /NEXT: write prototypes\/<name>\.json with only the parts above/);
});

test('a part opens another part of the composition by its id; one that names no part, the page or itself is an error', () => {
  const ok = checkPrototype({ component: 'Page', props: { padding: 'padding/m' }, children: [
    { component: 'button', props: { Label: 'Filter', opens: 'filters' } },
    { id: 'filters', component: 'Stack', children: [{ component: 'chip', props: { Label: 'Open' } }] }] }, { catalog, view, scales });
  assert.equal(ok.ok, true, JSON.stringify(ok.findings));
  assert.ok(!ok.findings.some((f) => /opens/.test(f.message)), 'opens is no option of the button');
  const bad = checkPrototype({ id: 'page', component: 'Page', children: [
    { component: 'button', props: { Label: 'Filter', opens: 'nowhere' } },
    { id: 'b', component: 'button', props: { Label: 'Again', opens: 'b' } },
    { component: 'button', props: { Label: 'Home', opens: 'page' } }] }, { catalog, view, scales });
  assert.deepEqual(bad.findings.filter((f) => /opens/.test(f.message)).map((f) => f.message), [
    'button.opens names "nowhere", and no part has that id: give the part it opens an "id" and name it here',
    'button.opens names itself: it opens another part (a dialog, a menu), drawn closed until it is used',
    'button.opens names the page itself: it opens another part (a dialog, a menu), drawn closed until it is used',
  ]);
});

test('what a button opens, drawn with the engine\'s layout pieces, is a dialog or menu on the gaps list; a Missing box or stand-in says it already', () => {
  const ui = { component: 'Page', props: { padding: 'padding/m' }, children: [
    { component: 'button', props: { Label: 'Delete project', opens: 'confirm' } },
    { id: 'confirm', component: 'Stack', props: { gap: 'gap/s' }, children: [{ component: 'button', props: { Label: 'Delete' } }, { component: 'button', props: { Label: 'Cancel' } }] },
  ] };
  const r = checkPrototype(ui, { catalog, view, scales, name: 'project' });
  assert.equal(r.ok, true, JSON.stringify(r.findings));
  const g = r.gaps.find((x) => x.node === 'confirm');
  assert.equal(g?.need, 'a dialog or menu for what "Delete project" opens');
  assert.equal(g?.used, "the engine's Stack");
  const said = { component: 'Page', children: [
    { component: 'button', props: { Label: 'Delete project', opens: 'confirm' } },
    { id: 'confirm', component: 'Missing', props: { need: 'a confirmation dialog' } },
  ] };
  assert.ok(!checkPrototype(said, { catalog, view, scales, name: 'project' }).gaps.some((x) => /dialog or menu/.test(x.need)));
});

test('a Missing box carries what the guidelines say the system lacks, so the reply names it', () => {
  const context = { components: { button: { guidelines: 'One button per screen, for its main action. Any other action is a link. Tidepool has no link component yet.' } } };
  const ui = { component: 'Page', children: [{ component: 'button', props: { Label: 'Delete' } }, { component: 'Missing', props: { need: 'Cancel or dismiss action', closest: 'button' } }] };
  const g = checkPrototype(ui, { catalog, view, scales, name: 'confirm', context }).gaps.find((x) => x.need === 'Cancel or dismiss action');
  assert.equal(g.note, 'the guidelines: "Any other action is a link. Tidepool has no link component yet."');
  assert.match(gapLine(g), /component: Cancel or dismiss action; closest in the system: button \(the guidelines: "Any other action is a link\./);
  const named = { component: 'Page', children: [{ component: 'Missing', props: { need: 'a link for Cancel', closest: 'button' } }] };
  assert.equal(checkPrototype(named, { catalog, view, scales, name: 'confirm', context }).gaps[0].note, undefined);
});

// each component is sized in a prototype as the products' screens size it, over its Figma master's own sizing.
test('the products\' screens decide how a component fills its place in a prototype', async () => {
  const { screenSizing, screenFills } = await import('../lib/screen-layout.mjs');
  const { prototypePage } = await import('../lib/prototype.mjs');
  const bar = (fillW) => ({ kind: 'instance', component: 'Status Bar', fillW, fillH: false });
  const screens = [
    { tree: { kind: 'frame', children: [bar(true), { kind: 'instance', component: 'chip', fillW: false }, { kind: 'instance', component: 'chip', fillW: false }] } },
    { tree: { kind: 'frame', children: [{ kind: 'frame', children: [bar(true)] }, { kind: 'instance', component: 'panel', fillH: true }, { kind: 'instance', component: 'chip', fillW: true, absolute: true }] } },
    { tree: { kind: 'instance', component: 'statusBar', fillW: false } },   // the screen itself is not a placement
  ];
  const catalog = { components: { statusBar: {}, chip: {}, panel: {} } };
  const s = screenSizing(screens, catalog);
  assert.deepEqual(s, { statusBar: { n: 2, fillW: 2, fillH: 0 }, chip: { n: 2, fillW: 0, fillH: 0 }, panel: { n: 1, fillW: 0, fillH: 1 } });
  assert.equal(screenFills(s.statusBar, 'fillW'), true);
  assert.equal(screenFills(s.chip, 'fillW'), false);
  assert.equal(screenFills(undefined, 'fillW'), null, 'no screen shows it: the master decides');
  const html = prototypePage({ name: 'x', tree: { component: 'Page', props: {}, children: [] }, scales: { spacing: [], text: [] }, gaps: [],
    parts: { themeCSS: '', componentCSS: '.statusBar{} .chip{} .panel{} .tag{}', view: { components: ['statusBar', 'chip', 'panel', 'tag'].map((name) => ({ name, cls: name })) },
      sizing: { statusBar: { h: 'FIXED' }, chip: { h: 'FILL' }, tag: { h: 'FILL' } }, screenSizing: s } });
  const comps = JSON.parse(/"components":(\{.*?\}\}),"scales"/.exec(html)[1]);
  assert.equal(comps.statusBar.fills, true, 'fixed in its master, filling the window on the screens');
  assert.equal(comps.chip.fills, undefined, 'filling in its master, fixed on every screen');
  assert.equal(comps.panel.grows, true);
  assert.equal(comps.tag.fills, true, 'on no screen: its master decides');
});

test('a system not built in code yet takes its spacing from Figma: the catalog never says it has none', async () => {
  const { systemScales, pieceCatalog } = await import('../lib/prototype-pieces.mjs');
  const figma = { sizing: { 'gap/s': '4px', 'padding/s': '8px', 'padding/m': '12px', 'radii/button': '8px', 'stroke/default': '1px' } };
  const s = systemScales({ components: [] }, figma, '');
  assert.deepEqual(s.spacing.map((t) => `${t.name}=${t.value}`), ['gap/s=4px', 'padding/s=8px', 'padding/m=12px'], 'its spacing, never its radii or strokes');
  assert.equal(s.spacing.find((t) => t.name === 'padding/m').var, '--padding-m', 'drawn at its own value through a variable no code defines');
  assert.deepEqual(pieceCatalog(s).Page.props.padding.values, ['none', 'gap/s', 'padding/s', 'padding/m']);
  // Where the code has its own spacing tokens, those are the ones offered.
  const coded = systemScales({ components: [], tokens: { spacing: [{ figma: 'space/m', var: '--space-m', value: '12px' }] } }, figma, '');
  assert.deepEqual(coded.spacing.map((t) => t.name), ['space/m']);
});

// A command that cannot run: the flags that read the whole project rather than one composition, and a flag's own
// value never mistaken for the file to read.
test('every way of reading the whole project runs without a composition', async () => {
  const { NEEDS_NO_FILE } = await import('../lib/prototype.mjs');
  for (const f of ['--catalog', '--consistency', '--flow', '--judge', '--coverage', '--rules', '--loop', '--scenarios', '--sweep']) {
    assert.ok(NEEDS_NO_FILE.includes(f), `${f} would fall to the usage text, however right the rest of the command is`);
  }
});

test('a flag\'s own value is never read as the composition', async () => {
  const { wordsAfter } = await import('../lib/prototype.mjs');
  const only = (args) => wordsAfter(args).find((a) => !a.startsWith('--')) ?? null;
  assert.equal(only(['--judge', '--for', 'a way to approve an order']), null, 'the request is not a file');
  assert.equal(only(['--catalog', '--detail', 'button,chip']), null);
  assert.equal(only(['--sweep', '--model', 'claude-opus-5']), null);
  assert.equal(only(['--scenarios', '--requests', '12']), null);
  assert.equal(only(['prototypes/orders.json', '--offline']), 'prototypes/orders.json', 'a real file still is one');
  assert.equal(only(['--for', 'x', 'prototypes/orders.json']), 'prototypes/orders.json', 'even after a flag that took its value');
});

test('what the engine writes beside a composition is not one', async () => {
  const { isComposition } = await import('../lib/prototype.mjs');
  assert.ok(isComposition('orders.json'));
  assert.ok(!isComposition('orders.check.json'), 'a check\'s own record is not a page to judge');
  assert.ok(!isComposition('conventions.json'));
  assert.ok(!isComposition('orders.handoff.md'));
});

test('a page named that is not there is said as itself, and the usage names a page in the system\'s code first', () => {
  const dir = tempDir('proto-missing-');
  writeFileSync(join(dir, 'ds-config.json'), '{}');
  const r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--prototype', 'prototypes/Missing.jsx'], { cwd: dir, encoding: 'utf8', env: { ...process.env, CI: '1' } });
  assert.equal(r.status, 2);
  assert.match(r.stdout, /❌ No file at prototypes\/Missing\.jsx/);
  assert.match(r.stdout, /Usage: \S+ --prototype <page\.jsx \| page\.vue \| page\.html>/);
});
