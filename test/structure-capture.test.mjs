// Step 6 of the code capture: component APIs, icons, markup and nesting. Known-answer fixtures
// made up for these tests. The TypeScript case runs when a TypeScript compiler can be resolved
// (TS_FOR_TESTS=<dir with node_modules/typescript>, else the test tools' own in test/.ci-tools: typescriptRoot).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join, resolve } from 'node:path';
import { makeFixture, typescriptRoot } from './helpers.mjs';
import { resolveComponentFile, textComponentApi, componentSourceFiles, textReader } from '../lib/component-source.mjs';
import { cemComponents, docgenComponents, storybookFiles, codeConnectPairs, mergeApiReadings, createApiReader, loadTypeScript, typescriptComponentApi, callName, saysInText } from '../lib/component-api.mjs';
import { symbolsIn, iconRefs, iconUsage } from '../lib/icon-source.mjs';
import { fingerprint, markupClassSet, stripScripts, stripStyles } from '../lib/markup-source.mjs';
import { mergeNesting, captureIcons, captureMarkup, captureApis, apiReaderFor, sourceNesting } from '../lib/structure-capture.mjs';
import { captureCode } from '../lib/code-capture.mjs';
import { findChrome } from '../lib/cdp.mjs';
import { usableTypeScript } from '../lib/project-typescript.mjs';

const HAS_CHROME = !!findChrome({ playwright: true }) && typeof WebSocket !== 'undefined';
const TS = loadTypeScript(typescriptRoot());

// ── Component source ──────────────────────────────────────────────────────────
test('source: the file finder prefers componentFiles, then a declared file, then the shared pairing (name, class, selector…)', () => {
  const dir = makeFixture({
    'src/Chip.tsx': 'export function Chip({ label, tone = "neutral" }: ChipProps) { return <span className="chip">{label}</span>; }\n',
    'src/Other.tsx': 'export function Other() { return null; }\n',
    'src/Chip.figma.tsx': 'figma.connect(Chip, "https://figma.com/file/x?node-id=1-2", {})\n',
  });
  const files = componentSourceFiles(dir, {});
  assert.ok(!files.some((f) => f.endsWith('.figma.tsx')), 'Code Connect files are not components');
  const read = textReader();
  const found = resolveComponentFile('Chip', { ROOT: dir, files, read, classFor: () => '.chip' });
  assert.equal(found.file, join(dir, 'src/Chip.tsx'));
  assert.equal(found.how, 'name + declares + class + selector');   // every sign the pairing read, the only file with its selector among them
  assert.equal(resolveComponentFile('Chip', { ROOT: dir, cfg: { componentFiles: { Chip: 'src/Other.tsx' } }, files, read }).file, join(dir, 'src/Other.tsx'));
  assert.equal(resolveComponentFile('Chip', { ROOT: dir, files, read, declared: { Chip: { file: join(dir, 'src/Other.tsx'), how: 'storybook' } } }).how, 'storybook');
  assert.equal(resolveComponentFile('Nope', { ROOT: dir, files, read }).how, 'not found');
});

test('source: the text reading keeps props, defaults, union options and slots', () => {
  const text = `type ChipProps = { size?: 'sm' | 'md'; label: string; icon?: React.ReactNode };
export function Chip({ size = 'md', label, icon }: ChipProps) { return children; }`;
  const api = textComponentApi('Chip.tsx', text);
  assert.deepEqual(Object.keys(api.props).sort(), ['icon', 'label', 'size']);
  assert.equal(api.props.size.default, 'md');
  assert.deepEqual(api.props.size.options, ['sm', 'md']);
  assert.deepEqual(api.slots.named, ['icon']);
  assert.equal(api.slots.default, true);
});


test('api: Custom Elements Manifest attributes, fields, defaults, unions and slots', () => {
  const [c] = cemComponents({ modules: [{ path: 'src/ds-chip.ts', declarations: [{
    kind: 'class', name: 'DsChip', tagName: 'ds-chip', customElement: true,
    attributes: [{ name: 'size', fieldName: 'size', type: { text: "'sm' | 'md'" }, default: "'md'" }],
    members: [{ kind: 'field', name: 'disabled', type: { text: 'boolean' }, default: 'false' }, { kind: 'field', name: '_x', privacy: 'private' }],
    slots: [{ name: '' }, { name: 'icon' }],
  }] }] }, '/p');
  assert.deepEqual(c.names, ['DsChip', 'ds-chip']);
  assert.equal(c.file, resolve('/p/src/ds-chip.ts'));
  assert.deepEqual(c.props.size, { options: ['sm', 'md'], default: 'md' });
  assert.deepEqual(c.props.disabled, { type: 'boolean', default: 'false' });
  assert.ok(!c.props._x);
  assert.deepEqual(c.slots, { named: ['icon'], default: true });
});

test('api: what a slot and an event are for, from the file, a Vue template and a manifest', () => {
  const file = saysInText('/**\n * @slot footer - The buttons along the lower edge.\n * @slot - The body.\n * @fires {CustomEvent} closed - Once it is gone.\n * @event\n */\nclass X {}\n// an email@slot is no tag');
  assert.deepEqual(file, { slots: { footer: 'The buttons along the lower edge.', default: 'The body.' }, events: { closed: 'Once it is gone.' } });
  assert.deepEqual(saysInText('<template><!-- @slot Shown above the list --><slot name="top" /><slot name="plain" /></template>').slots, { top: 'Shown above the list' });
  const [c] = cemComponents({ modules: [{ declarations: [{ customElement: true, name: 'X', slots: [{ name: '', description: 'The body.' }, { name: 'icon' }], events: [{ name: 'opened', description: 'Once\n it shows.' }] }] }] });
  assert.deepEqual(c.says, { slots: { default: 'The body.' }, events: { opened: 'Once it shows.' } });
  assert.deepEqual(saysInText(''), { slots: {}, events: {} });
});

test('api: react-docgen (CLI shape) and vue-docgen-api output', () => {
  const [r] = docgenComponents({ 'src/Chip.tsx': [{ displayName: 'Chip', props: {
    size: { tsType: { name: 'union', elements: [{ name: 'literal', value: "'sm'" }, { name: 'literal', value: "'md'" }] }, defaultValue: { value: "'md'" } },
    onClick: { tsType: { name: 'signature' } },
  } }] }, '/p');
  assert.equal(r.file, resolve('/p/src/Chip.tsx'));
  assert.deepEqual(r.props.size, { options: ['sm', 'md'], default: 'md' });
  const [v] = docgenComponents([{ displayName: 'VChip', props: [{ name: 'tone', type: { name: 'string' }, values: ['info', 'warn'], defaultValue: { value: '"info"' } }], slots: [{ name: 'default' }, { name: 'icon' }] }]);
  assert.deepEqual(v.props.tone, { options: ['info', 'warn'], default: 'info' });
  assert.deepEqual(v.slots, { named: ['icon'], default: true });
  const [w] = docgenComponents([{ displayName: 'VField', props: [{ name: 'value', required: true }], events: [{ name: 'update:value' }] }]);
  assert.equal(w.props.value.required, true);
  assert.deepEqual(w.events, ['update:value']);
});

test('api: Storybook index pairs a component with its file (v7 index.json and v6 stories.json)', () => {
  assert.deepEqual(storybookFiles({ v: 4, entries: { 'c--a': { type: 'story', title: 'Components/Chip', componentPath: './src/Chip.tsx' } } }, '/p'), { Chip: resolve('/p/src/Chip.tsx') });
  assert.deepEqual(storybookFiles({ stories: { a: { kind: 'Chip', title: 'Chip' } } }, '/p'), {});   // no componentPath → no claim
});

test('api: Code Connect gives the component file and the Figma → code prop names (pairing only)', () => {
  const dir = makeFixture({ 'src/Chip.tsx': 'export function Chip() {}' });
  const text = `import { Chip } from './Chip';
figma.connect(Chip, 'https://figma.com/design/k?node-id=12-34', { props: { tone: figma.enum('Tone', { Info: 'info' }), label: figma.string('Label') } });`;
  const [p] = codeConnectPairs(text, join(dir, 'src/Chip.figma.tsx'));
  assert.equal(p.nodeId, '12:34');
  assert.equal(p.file, join(dir, 'src/Chip.tsx'));
  assert.deepEqual(p.propMap, { Tone: 'tone', Label: 'label' });
});

test('api: merge marks agreement verified, one source single-source, and keeps the code\'s value where a generated file says another', () => {
  const m = mergeApiReadings([
    { source: 'custom-elements', props: { size: { options: ['sm', 'md'], default: 'md' }, tone: { default: 'info' } } },
    { source: 'text', props: { size: { options: ['md', 'sm'] }, tone: { default: 'warn' }, extra: {} }, slots: { named: ['icon'], default: false } },
  ]);
  assert.equal(m.props.size.confidence, 'verified');
  assert.equal(m.props.tone.default, 'warn');
  assert.equal(m.props.tone.confidence, 'single-source');
  assert.deepEqual(m.differs.map((d) => [d.fact, d.name, d.code, d.said, d.sure]), [['default', 'tone', 'warn', 'info', true]]);
  // Two generated files that disagree, with no code to settle it, stay uncertain.
  const two = mergeApiReadings([{ source: 'custom-elements', props: { tone: { default: 'info' } } }, { source: 'docgen', props: { tone: { default: 'warn' } } }]);
  assert.equal(two.props.tone.confidence, 'uncertain');
  assert.deepEqual(two.props.tone.readings, { 'custom-elements': { default: 'info' }, docgen: { default: 'warn' } });
  assert.equal(m.props.extra.confidence, 'single-source');
  assert.deepEqual(m.slots.named, ['icon']);
});

test('api: a TypeScript that cannot read JSX or a Props type counts as none', () => {
  assert.equal(usableTypeScript(null), false);
  // TypeScript 7's shape: a version and nothing else.
  assert.equal(usableTypeScript({ version: '7.0.2', versionMajorMinor: '7.0' }), false);
  assert.equal(usableTypeScript({ transpileModule: () => {}, createSourceFile: () => {}, JsxEmit: {}, ScriptTarget: {}, ModuleKind: {}, ScriptKind: {} }), true);

  // A project that installed one is read as having none, so nothing downstream gets a module it cannot call.
  const dir = makeFixture({
    'package.json': { name: 'p', dependencies: { typescript: '7.0.2' } },
    'node_modules/typescript/package.json': { name: 'typescript', version: '7.0.2', main: 'index.js' },
    'node_modules/typescript/index.js': 'module.exports = { version: "7.0.2" };\n',
  });
  assert.equal(loadTypeScript(dir), null);
});

test('api: the reader joins Code Connect by Figma node id and falls back to text patterns', () => {
  const dir = makeFixture({
    'src/Pill.tsx': "type PillProps = { tone?: 'a' | 'b' };\nexport function Pill({ tone = 'a' }: PillProps) { return null; }\n",
    'src/Pill.figma.tsx': "import { Pill } from './Pill';\nfigma.connect(Pill, 'https://figma.com/design/k?node-id=5-6', { props: { tone: figma.enum('Tone', {}) } });\n",
  });
  // The fixture has no TypeScript of its own: one installed for the whole machine is not used, so the reading is the
  // text's alone wherever the test runs.
  const was = process.env.DESIGN_SYSTEM_ENGINE_TYPESCRIPT;
  process.env.DESIGN_SYSTEM_ENGINE_TYPESCRIPT = 'project';
  let a;
  try {
    const r = createApiReader(dir, {}, { classFor: () => '.pill', nodeIds: { 'Status pill': '5:6' } });
    a = r.apiFor('Status pill');
  } finally { if (was === undefined) delete process.env.DESIGN_SYSTEM_ENGINE_TYPESCRIPT; else process.env.DESIGN_SYSTEM_ENGINE_TYPESCRIPT = was; }
  assert.equal(a.how, 'code connect');
  assert.deepEqual(a.codeConnect, { Tone: 'tone' });
  assert.deepEqual(a.props.tone, { readBy: ['text'], default: 'a', options: ['a', 'b'], required: false, confidence: 'single-source' });
});

test('api: TypeScript reads the Props type by syntax (unions, booleans, defaults, Vue defineProps)', { skip: TS ? false : 'no TypeScript compiler available' }, () => {
  const tsx = `interface ChipProps { size?: 'sm' | 'md' | 'lg'; disabled?: boolean; label: string }
export const Chip = ({ size = 'md', disabled = false }: ChipProps) => null;`;
  const a = typescriptComponentApi(TS, 'Chip.tsx', tsx, 'Chip');
  assert.deepEqual(a.props.size, { options: ['sm', 'md', 'lg'], required: false, default: 'md' });
  assert.deepEqual(a.props.disabled, { type: 'boolean', required: false, default: 'false' });
  assert.deepEqual(a.props.label, { required: true, holds: { kind: 'words' } }, 'a string holds words');
  const vue = `<script setup lang="ts">
const props = withDefaults(defineProps<{ tone?: 'info' | 'warn'; dense?: boolean }>(), { tone: 'info' });
</script>`;
  const v = typescriptComponentApi(TS, 'Tag.vue', vue, 'Tag');
  assert.deepEqual(v.props.tone, { options: ['info', 'warn'], required: false, default: 'info' });
  assert.deepEqual(v.props.dense, { type: 'boolean', required: false });
  assert.equal(typescriptComponentApi(TS, 'X.tsx', 'export const a = 1;', 'X'), null);
});

test('api: which props must be given and which events a component sends, as each framework writes them', () => {
  const vue = `<script setup lang="ts">
const props = withDefaults(defineProps<{ label: string; size?: 'S' | 'M'; tone: 'a' | 'b' }>(), { tone: 'a' });
const emit = defineEmits<{ (e: 'change', v: string): void; (e: 'close'): void }>();
</script>`;
  const v = mergeApiReadings([{ source: 'text', ...textComponentApi('/x/Chip.vue', vue) }]);
  assert.equal(v.props.label.required, true);
  assert.equal(v.props.size.required, false);
  assert.equal(v.props.tone.required, false, 'a default fills it: not required of whoever uses it');
  assert.deepEqual(v.events, ['change', 'close']);
  // Options API: the props object's own keys only (type and required are a prop's options, not props), emits listed.
  const opt = textComponentApi('/x/Field.vue', "export default { props: { value: { type: String, required: true }, max: { type: Number, default: 5 } }, emits: ['update:value', 'blur'] }");
  assert.deepEqual(Object.keys(opt.props), ['value', 'max']);
  assert.equal(opt.props.value.required, true);
  assert.deepEqual(opt.events, ['update:value', 'blur']);
  // React: a member without ? is required, PropTypes .isRequired too; a callback prop (onX) is an event.
  const tsx = "export interface ButtonProps { label: string; size?: 'S' | 'M'; onClick?: () => void }\nexport function Button({ label, size = 'M', onClick }: ButtonProps) { return null; }";
  const r = textComponentApi('/x/Button.tsx', tsx);
  assert.equal(r.props.label.required, true);
  assert.equal(r.props.onClick.required, false);
  assert.deepEqual(r.events, ['onClick']);
  assert.equal(textComponentApi('/x/T.jsx', "export function T({ a }) { return null; }\nT.propTypes = { a: PropTypes.string.isRequired };").props.a.required, true);
  // Unstated stays unstated: the page never guesses a prop is required.
  assert.equal('required' in textComponentApi('/x/U.jsx', "export function U({ a }) { return null; }").props.a, false);
  // How a product writes it: the exported name, the file's own name for Vue, a custom element's tag.
  assert.deepEqual(callName('button', '/x/Button.tsx', tsx), { tag: 'Button', syntax: 'jsx' });
  assert.deepEqual(callName('chip', '/x/chip-item.vue', ''), { tag: 'ChipItem', syntax: 'vue' });
  assert.deepEqual(callName('pill', '/x/pill.js', '', { names: ['Pill', 'ds-pill'] }), { tag: 'ds-pill', syntax: 'html' });
  assert.deepEqual(callName('pill', '/x/pill.css', ''), {});
});

test('api: frameworkComponents false reads no props and says why', () => {
  const dir = makeFixture({ 'src/a.tsx': 'export function A({ x }) {}' });
  assert.equal(apiReaderFor(dir, { frameworkComponents: false }), null);
  assert.match(captureApis(dir, [{ name: 'A' }], null).note, /frameworkComponents is false/);
});

// ── Icons ─────────────────────────────────────────────────────────────────────
test('icons: symbols with line, viewBox, paths and flags; references with file:line; dynamic prefixes', () => {
  const html = '<svg>\n<symbol id="icon-a" viewBox="0 0 16 16" fill="none"><path d="M1" stroke="none"/></symbol>\n<symbol id="icon-b" viewBox="0 0 24 24"><g transform="rotate(45)"><path d="M2"/><path d="M3"/></g></symbol>\n</svg>\n<use href="#icon-a"/>\n';
  const [a, b] = symbolsIn(html);
  assert.deepEqual({ id: a.id, line: a.line, viewBox: a.viewBox, paths: a.paths, fillNone: a.fillNone, strokeNone: a.strokeNone }, { id: 'icon-a', line: 2, viewBox: '0 0 16 16', paths: ['M1'], fillNone: true, strokeNone: true });
  assert.deepEqual(b.transforms, ['rotate(45)']);
  const dir = makeFixture({ 'app.html': html, 'app.js': "const i = '#icon-arrow-' + dir;\n" });
  assert.deepEqual(iconRefs(dir, ['app.html'], ['icon-a', 'icon-b']), { 'icon-a': ['app.html:5'] });
  assert.deepEqual(iconUsage(dir, ['app.html', 'app.js']).dynamicPrefixes, ['icon-arrow-']);
  const icons = captureIcons(dir, { paths: { pluginCSS: ['app.html'] } });
  assert.deepEqual(icons['icon-b'].usedAt, []);
  assert.deepEqual(icons['icon-a'].definedAt, ['app.html:2']);
});

// ── Markup ────────────────────────────────────────────────────────────────────
test('markup: fingerprint ids, DS classes, icon context and button content (scripts ignored)', () => {
  const html = '<div id="bar" class="toolbar"><button id="go" class="btn x"><svg><use href="#icon-go"/></svg><span class="lbl">Go</span></button></div><script>const s = "<div id=\'fake\'>";</script>';
  const fp = fingerprint(html, new Set(['btn', 'toolbar']));
  assert.deepEqual(fp.ids, ['bar', 'go']);
  assert.deepEqual(fp.components, [{ id: 'bar', classes: ['toolbar'] }, { id: 'go', classes: ['btn'] }]);
  assert.deepEqual(fp.icons, [{ context: '#go', icon: 'icon-go' }]);
  assert.deepEqual(fp.buttonContent, [{ id: 'go', svg: true, spans: ['lbl'], text: 'Go' }]);
  // An end tag may carry whitespace, and even junk, before its bracket: a browser closes the script on all of these.
  // Left unmatched, the script's own code is read as markup and whatever it holds is measured as if the page held it.
  for (const close of ['</script>', '</script >', '</script\tfoo>', '</script\n bar>']) {
    const html = `<div id="real"></div><script> var a = "<div id='ghost'></div>"; ${close}<p>x</p>`;
    assert.deepEqual(fingerprint(html, new Set()).ids, ['real'], `nothing inside the script is read as markup (${JSON.stringify(close)})`);
  }
  // A script that is never closed runs to the end of the file, which is how a browser reads it: what follows is the
  // script's, not the page's. Asserted on the strip itself, which is what changes; the fingerprint happens not to
  // read an id out of this particular tail either way, so it is no witness for it.
  assert.equal(stripScripts('<p>a</p><script>var s = "<div id=\'g\'>";'), '<p>a</p>', 'an unterminated script takes the rest of the file with it');
  assert.equal(stripScripts('<p>a</p><script>one</script><p>b</p><script>two'), '<p>a</p><p>b</p>', 'a closed one, then one left open');
  assert.equal(stripScripts('<p>a</p><p>b</p>'), '<p>a</p><p>b</p>', 'nothing to strip');
});

// A component's own template carries the styles of its shadow root, and the control center shows that template as
// markup when the build cannot draw it. One pass over it is not enough: a tag written inside another, or one a pass
// cuts in two, leaves a `<style` behind that the page would then draw, which is a system's rules landing in the
// page's own. So the strip runs until the text stops changing, and the property to hold is that nothing opens a
// style any more - not that the leftovers read prettily.
test('markup: a style block is stripped until none opens one, however it is written', () => {
  assert.equal(stripStyles('<style>a{}</style><span>x</span>'), '<span>x</span>');
  assert.equal(stripStyles('<STYLE >a{}</STYLE ><b>y</b>'), '<b>y</b>', 'its case and its spaces are no escape');
  assert.equal(stripStyles('<style>unclosed'), '', 'an unclosed one runs to the end, as a browser reads it');
  assert.equal(stripStyles('<span>x</span>'), '<span>x</span>', 'nothing to strip');
  // The two a single pass lets through. Over-removal is the safe side of this and is accepted.
  for (const nasty of ['<style><style>a{}</style></style><span>x</span>', '<sty<style>a{}</style>le>x', '<style a="</style>">b{}</style>']) {
    assert.doesNotMatch(stripStyles(nasty), /<style/i, `nothing opens a style any more: ${nasty}`);
  }
  assert.equal(stripScripts('<script>x</script><p>k</p>'), '<p>k</p>', 'the scripts strip is the same one and still holds');
});

test('markup: DS classes come from config, else from the saved snapshot, else none', () => {
  const stored = { _updated: 'x', app: { components: [{ id: null, classes: ['btn'] }, { id: 'a', classes: ['chip', 'btn'] }] } };
  assert.deepEqual(markupClassSet({ htmlStructureClasses: ['z'] }, stored), { classes: new Set(['z']), from: 'config' });
  assert.deepEqual(markupClassSet({}, stored), { classes: new Set(['btn', 'chip']), from: 'snapshot' });
  assert.deepEqual(markupClassSet({}, {}), { classes: new Set(), from: 'none' });
  const dir = makeFixture({ 'src/theme.css': ':root{}', 'src/html-structure.snapshot.json': JSON.stringify(stored), 'a.html': '<button class="chip">x</button>' });
  const m = captureMarkup(dir, { paths: { themeCSS: 'src/theme.css', plugins: ['a'], pluginCSS: ['a.html'] } });
  assert.equal(m._classes.from, 'snapshot');
  assert.deepEqual(m.a.components, [{ id: null, classes: ['chip'] }]);
});

// ── Nesting ───────────────────────────────────────────────────────────────────
test('nesting: rendered and source readings merge with confidence', () => {
  const n = mergeNesting(
    { p1: { Card: { instances: 2, contains: { Badge: 2 } } }, p2: { Card: { instances: 1, contains: { Badge: 1, Icon: 1 } } } },
    { Card: new Set(['Badge', 'Avatar']) },
  );
  assert.equal(n.Card.instancesSeen, 3);
  assert.deepEqual(n.Card.contains.Badge, { renderedIn: ['p1', 'p2'], instances: 3, inSource: true, confidence: 'verified', readBy: 'rendered + source' });
  assert.equal(n.Card.contains.Icon.readBy, 'rendered');
  assert.equal(n.Card.contains.Avatar.readBy, 'source');
});

test('nesting: source reading uses the component file the API reader found', () => {
  const dir = makeFixture({ 'src/Card.tsx': "import { Badge } from './Badge';\nexport function Card() { return <div className=\"card\"><Badge /></div>; }\n", 'src/Badge.tsx': 'export function Badge() { return <i className="badge" />; }\n' });
  const reader = apiReaderFor(dir, {}, { classFor: (n) => '.' + n.toLowerCase() });
  const s = sourceNesting([{ name: 'Card' }, { name: 'Badge' }], reader, (n) => '.' + n.toLowerCase(), { ROOT: dir });
  assert.deepEqual([...s.Card], ['Badge']);
  assert.deepEqual([...s.Badge], []);
});

test('capture: nesting built by JavaScript is seen in the rendered page', { skip: HAS_CHROME ? false : 'no Chrome available' }, async () => {
  const dir = makeFixture({
    'ds-config.json': '{}',
    'src/theme.css': ':root { --gap: 4px; }\n.card { gap: var(--gap); }\n.badge { color: red; }\n',
    'apps/a/ui.src.html': '<div class="card" id="c"></div>',
    'apps/a/ui.html': '<!doctype html><link rel="stylesheet" href="../../src/theme.css"><div class="card" id="c"></div><script>document.getElementById("c").innerHTML = \'<span class="badge">x</span>\';</script>',
  });
  const cfg = { paths: { themeCSS: 'src/theme.css', plugins: ['a'], pluginCSS: ['apps/a/ui.src.html'] }, componentSelectors: { Card: '.card', Badge: '.badge' }, frameworkComponents: false };
  const { snapshot } = await captureCode(dir, cfg, { force: true });
  assert.deepEqual(snapshot.nesting.Card.contains.Badge.renderedIn, ['a']);
  assert.equal(snapshot._coverage.nesting.rendered, true);
  assert.match(snapshot._coverage.api.note, /frameworkComponents is false/);
});

test('controlCenter: the capture builds a private copy from the template, or names the template it found', async () => {
  const { controlCenterPlan } = await import('../lib/code-capture.mjs');
  const { generateControlCenter } = await import('../lib/control-center-gen.mjs');
  const dir = makeFixture({ 'apps/guide/gallery.template.html': '<html><head></head><body><style>/*{{THEME_CSS}}*/</style></body></html>', 'src/theme.css': ':root { --a: 1px; }' });
  const wrong = controlCenterPlan(dir, { controlCenter: { template: 'apps/control-center/control-center.template.html' } });
  assert.equal(wrong.generate, false);
  assert.match(wrong.note, /not found at apps\/control-center\/control-center\.template\.html \(found apps\/guide\/gallery\.template\.html/);
  const cfg = { paths: { themeCSS: 'src/theme.css' }, controlCenter: { template: 'apps/guide/gallery.template.html', out: 'apps/guide/index.html' } };
  const plan = controlCenterPlan(dir, cfg);
  assert.deepEqual(plan, { generate: true, template: 'apps/guide/gallery.template.html', out: '.design-system-engine-out/control-center.html' });
  await generateControlCenter(dir, cfg, { out: plan.out });
  const { readFileSync, existsSync } = await import('node:fs');
  const html = readFileSync(join(dir, plan.out), 'utf8');
  assert.match(html, /<head><base href="file:\/\/.*\/apps\/guide\/">/);
  assert.match(html, /--a: 1px/);
  assert.equal(existsSync(join(dir, 'apps/guide/index.html')), false, 'the project page is never written');
});

// Which TypeScript the engine may use: with DESIGN_SYSTEM_ENGINE_TYPESCRIPT=project only one inside the project (or a
// workspace above it), never one a machine-wide folder holds.
test('typescript: a package inside the project or a workspace above it is the project\'s; a machine-wide one is not', async () => {
  const { withinProject } = await import('../lib/project-typescript.mjs');
  assert.equal(withinProject('/w/app', '/w/app/node_modules/typescript/lib/typescript.js'), true);
  assert.equal(withinProject('/w/app', '/w/node_modules/typescript/lib/typescript.js'), true);
  assert.equal(withinProject('/w/app', '/usr/local/lib/node_modules_global/typescript/lib/typescript.js'), false);
  assert.equal(withinProject('/w/app', '/w/app-other/node_modules/typescript/lib/typescript.js'), false);
});
