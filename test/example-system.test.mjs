// An example written off the system (lib/example-system.mjs): what agents copy, held to what the invented Acme system
// has, on an intent-layer page's code blocks, in a story file and in an example file, in every framework's markup; and
// the usage line Ask shows (lib/ui-catalog.mjs realExample), never one written off the system.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tempDir } from './helpers.mjs';
import { exampleTruthFrom, offSystemLines, pageOffSystem, fileOffSystem, storiesOffSystem, systemClasses, usageProblems, usageTruth } from '../lib/example-system.mjs';
import { factsFrom, checkPage, examplesOf, KINDS } from '../lib/intent-truth.mjs';
import { realExample } from '../lib/ui-catalog.mjs';

const THEME = ':root { --acme-space-m: 12px; --acme-radius-s: 4px; --acme-text-size-s: 14px; --acme-ink-brand: #1a73e8; }';
const SHEET = `${THEME}\n.acme-card { padding: var(--acme-space-m); &__title { color: var(--acme-ink-brand); } }\n.acme-row { gap: var(--acme-space-m); }`;
const truth = (extra = {}) => exampleTruthFrom(THEME, { classes: systemClasses([SHEET]), ...extra });
const page = (sections, lines = {}) => ({ kind: 'component', layer: 'components', name: 'tileOne', id: 'component-tileOne', file: 'components/tileOne.md',
  purpose: [], whenToUse: [], whenNotToUse: [], mistakes: [], limitations: [], rules: [], sections, ...lines });
const block = (code, lang = 'html', title = 'Usage') => ({ title, text: `How it is used:\n\n\`\`\`${lang}\n${code}\n\`\`\`\n` });
const whats = (fs) => fs.flatMap((f) => f.whats);

test('the finding has its own kind and label, beside the page check\'s', () => {
  assert.equal(KINDS.offsystem, 'Off the system');
});

test('the classes the system defines are read from its sheets, nesting resolved, and none when they cannot be known', () => {
  const c = systemClasses([SHEET]);
  assert.ok(c.has('acme-card') && c.has('acme-card__title') && c.has('acme-row'));
  assert.equal(systemClasses(['.acme-#{$name} { color: red }']), null, 'a selector the preprocessor builds');
  assert.equal(systemClasses(['@import "vendor-grid";\n.acme-card {}']), null, 'another package\'s sheet');
  assert.equal(systemClasses(['@tailwind utilities;']), null, 'Tailwind\'s own classes');
  assert.ok(systemClasses(['@import "./tokens.css";\n.acme-card {}']).has('acme-card'), 'a sheet of its own is fine');
});

test('each kind of off-system value in a page\'s code block, with the token or the fix to write', () => {
  const found = pageOffSystem(page([block([
    '<tile-one class="acme-card" style="padding: 12px"></tile-one>',
    '<div class="acme-card promo-box">',
    '<p style="color: #1a73e8; border-radius: 4px; font-size: 14px">Hi</p>',
  ].join('\n'))]), truth(), { counted: false });
  // One finding a line, saying everything on it.
  assert.equal(found.length, 3);
  assert.ok(found.every((f) => f.kind === 'offsystem' && f.where === 'Usage, an example'));
  const [first, second, third] = found;
  assert.equal(first.line, '<tile-one class="acme-card" style="padding: 12px"></tile-one>');
  assert.equal(first.says, 'an inline style · `padding: 12px`');
  assert.equal(first.fix, 'Take the inline style out of the example and use the component\'s props or the system\'s classes, with `var(--acme-space-m)` for `12px`.');
  assert.match(first.truth, /The system has `--acme-space-m` for `12px`/);
  assert.equal(second.says, '`.promo-box`', 'the system\'s own class is never said');
  assert.equal(second.line, '<div class="acme-card promo-box">', 'the line it is on');
  assert.equal(third.says, 'an inline style · `#1a73e8` · `border-radius: 4px` · `font-size: 14px`');
  assert.equal(third.fix, 'Take the inline style out of the example and use the component\'s props or the system\'s classes, with `var(--acme-ink-brand)` for `#1a73e8`, `var(--acme-radius-s)` for `4px` and `var(--acme-text-size-s)` for `14px`.');
  // A line with one thing on it says its own fix.
  const one = pageOffSystem(page([block('.x { padding: 12px }', 'css')]), truth(), { counted: false });
  assert.equal(one[0].fix, 'Write `var(--acme-space-m)` in place of `12px` in the example.');
  // No semicolon in what the control center shows.
  for (const f of found) assert.ok(!/;/.test(`${f.truth} ${f.fix}`), f.fix);
});

test('a value in brackets in a Tailwind project, with the theme\'s utility when it has the value', () => {
  const tw = exampleTruthFrom('@theme { --radius-sm: 4px; --spacing-3: 12px; }', { tailwind: true, classes: ['ignored'] });
  const found = pageOffSystem(page([block('<div class="rounded-[4px] p-[13px] wobble">x</div>')]), tw, { counted: false });
  assert.deepEqual(found.map((f) => f.says), ['`rounded-[4px]` · `p-[13px]`'], 'never a class in a Tailwind project');
  assert.equal(found[0].fix, 'Write `rounded-sm` in place of `rounded-[4px]` in the example. Use one of the theme\'s utilities in place of `p-[13px]`, since `13px` is not a value of the system.');
});

test('an example the page shows as what not to do is left alone, and so is one in a shell or data block', () => {
  const dont = pageOffSystem(page([block('<div style="padding: 12px"></div>', 'html', 'Don\'t')]), truth(), { counted: false });
  const labelled = pageOffSystem(page([{ title: 'Usage', text: 'Incorrect:\n```html\n<div style="padding: 12px"></div>\n```' }]), truth(), { counted: false });
  const noted = pageOffSystem(page([block('<div style="padding: 12px"></div> <!-- Don\'t -->')]), truth(), { counted: false });
  const shell = pageOffSystem(page([block('echo "padding: 12px"', 'bash')]), truth(), { counted: false });
  assert.deepEqual([dont, labelled, noted, shell].map((x) => x.length), [0, 0, 0, 0]);
});

test('an example against a rule of its own page is said with that rule and comes first of all the page\'s findings', () => {
  const facts = factsFrom({ components: { tileOne: { props: { tone: { type: 'string', options: ['calm', 'loud'], from: 'the code' } } } }, exampleTruth: truth() });
  const e = page([block('<tile-one tone="shouty" class="promo-box"></tile-one>\n<tile-one style="padding: 12px"></tile-one>')], { rules: [{ text: 'Always use the spacing tokens for padding.' }] });
  const found = checkPage(e, facts, { component: 'tileOne' });
  assert.equal(found[0].kind, 'offsystem');
  assert.equal(found[0].says, 'an inline style · `padding: 12px`');
  assert.equal(found[0].against, 'Always use the spacing tokens for padding.');
  assert.match(found[0].truth, /The page itself says: "Always use the spacing tokens for padding\."/);
  assert.ok(found.some((f) => f.kind === 'stale' && /shouty/.test(f.says)), 'the page check\'s own findings stay');
  assert.ok(found.indexOf(found.find((f) => f.says === '`.promo-box`')) > found.indexOf(found.find((f) => f.kind === 'stale')), 'one with no rule against it comes after');
  // Read only when given: a reader with no example truth sees the page check alone.
  assert.ok(!checkPage(e, factsFrom({ components: {} }), { component: null }).some((f) => f.kind === 'offsystem'));
});

test('Vue, React, Angular and Lit markup are read alike', () => {
  const t = truth();
  const kinds = (code, opts) => whats(offSystemLines(code, t, opts));
  // Vue: a bound style and a static one.
  assert.deepEqual(kinds('<TileOne :style="{ padding: \'12px\' }" class="promo-box" />'), ['inline', 'spacing', 'class']);
  // React (JSX): style={{ }} with a bare number, and className.
  assert.deepEqual(kinds('<TileOne style={{ padding: 12 }} className="promo-box" />'), ['inline', 'spacing', 'class']);
  // Angular template: a style binding and [ngStyle], a static class; [ngClass] is an expression, never judged.
  assert.deepEqual(kinds('<acme-tile-one [style.padding.px]="12" class="promo-box" [ngClass]="x"></acme-tile-one>'), ['inline', 'class']);
  assert.deepEqual(kinds('<acme-tile-one [ngStyle]="{ padding: \'12px\' }"></acme-tile-one>'), ['inline', 'spacing']);
  // Lit: styleMap() and a static class; class=${classMap(…)} is an expression.
  assert.deepEqual(kinds('html`<acme-tile-one style=${styleMap({ padding: \'12px\' })} class="promo-box"></acme-tile-one>`'), ['inline', 'spacing', 'class']);
  assert.deepEqual(kinds('html`<acme-tile-one class=${classMap({ on: true })}></acme-tile-one>`'), []);
  // On the system: tokens, its own classes, props.
  for (const clean of ['<TileOne tone="calm" class="acme-card" />', '<TileOne className="acme-card__title" />', '<acme-tile-one tone="calm"></acme-tile-one>', '.x { padding: var(--acme-space-m) }']) assert.deepEqual(kinds(clean), [], clean);
});

test('an Angular or Lit binding is a prop bound to an expression, never a prop the component lacks', () => {
  const facts = factsFrom({ components: { tileOne: { props: { tone: { type: 'string', options: ['calm', 'loud'], from: 'the code' } } } } });
  const e = page([block('<tile-one [tone]="mood" (click)="open()" *ngIf="on"></tile-one>\n<tile-one .tone=${mood} ?disabled=${x} @click=${go}></tile-one>')]);
  assert.deepEqual(examplesOf(e, facts, 'tileOne', { counted: false }), []);
  const bad = examplesOf(page([block('<tile-one [glow]="x"></tile-one>')]), facts, 'tileOne', { counted: false });
  assert.deepEqual(bad.map((f) => f.says), ['`glow` on tileOne'], 'a bound prop it does not have is still said');
});

test('a story file and an example file are read the same way, each finding with its file and line', () => {
  const story = [
    'import { TileOne } from "./TileOne";',
    'export default { component: TileOne, decorators: [(Story) => <div style={{ padding: 40 }}><Story /></div>] };',
    'export const Promo = { render: () => <TileOne className="promo-box" style={{ padding: 12 }} /> };',
  ].join('\n');
  const s = fileOffSystem('src/tileOne/TileOne.stories.tsx', story, truth(), { counted: false });
  assert.deepEqual(s.map((f) => `${f.where} ${f.says}`), ['src/tileOne/TileOne.stories.tsx:3 an inline style · `padding: 12` · `.promo-box`'], 'the decorator\'s frame is the page around it, never copied');
  const vue = '<template>\n  <TileOne tone="calm" />\n  <TileOne style="border-radius: 4px" />\n</template>';
  const v = fileOffSystem('src/tileOne/TileOne.examples.vue', vue, truth(), { counted: false });
  assert.deepEqual(v.map((f) => `${f.at} ${f.says}`), ['3 an inline style · `border-radius: 4px`']);
});

test('the story and example files beside each component are found and checked', async () => {
  const root = tempDir('acme-examples-');
  try {
    mkdirSync(join(root, 'src', 'tileOne'), { recursive: true });
    writeFileSync(join(root, 'src', 'tileOne', 'TileOne.vue'), '<template><div class="acme-card"><slot /></div></template>');
    writeFileSync(join(root, 'src', 'tileOne', 'TileOne.stories.ts'), 'export const Promo = { render: () => ({ template: \'<TileOne style="padding: 12px" />\' }) };');
    writeFileSync(join(root, 'src', 'tileOne', 'TileOne.examples.vue'), '<template><TileOne class="acme-card" /></template>');
    const found = await storiesOffSystem(root, { tileOne: { file: 'src/tileOne/TileOne.vue' } }, truth());
    assert.deepEqual([...found.keys()], ['src/tileOne/TileOne.stories.ts']);
    assert.deepEqual(found.get('src/tileOne/TileOne.stories.ts').map((f) => f.says), ['an inline style · `padding: 12px`']);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('the usage line Ask shows is the first one on the system, and none when every one is off it', () => {
  const api = { tileOne: { file: 'src/tileOne/TileOne.vue', props: { tone: { type: 'string', options: ['calm', 'loud'] } } } };
  const { truth: t, facts } = usageTruth(exampleTruthFrom(THEME), api);
  const check = (line) => usageProblems(line, t, facts);
  const files = [
    { file: 'app/pages/Home.vue', product: true, text: '<main>\n  <TileOne style="padding: 12px" />\n  <TileOne tone="shouty" />\n  <TileOne tone="calm" class="promo-box" />\n</main>' },
  ];
  // The earlier two are off the system (an inline style, a value tone does not take); a product's own class is its own.
  assert.deepEqual(realExample('tileOne', null, files, { check }), { code: '<TileOne tone="calm" class="promo-box" />', file: 'app/pages/Home.vue', line: 4 });
  const off = [{ file: 'app/pages/Home.vue', product: true, text: '<TileOne style="padding: 12px" />\n<TileOne glow="on" />' }];
  assert.equal(realExample('tileOne', null, off, { check }), null);
  assert.deepEqual(check('<TileOne glow="on" />'), ['`glow` on tileOne']);
  // Unchecked, the first is taken, as before.
  assert.equal(realExample('tileOne', null, off).line, 1);
  // A custom element's tag, in an Angular template or a Lit one, as in a Vue or React file.
  const el = [{ file: 'app/home.component.html', product: true, text: '<acme-tile-one [style.padding.px]="12"></acme-tile-one>\n<acme-tile-one tone="calm"></acme-tile-one>' },
    { file: 'app/home-page.ts', product: true, text: 'render() { return html`<acme-tile-one tone="loud"></acme-tile-one>`; }' }];
  assert.deepEqual(realExample('tileOne', null, el, { check }), { code: '<acme-tile-one tone="calm"></acme-tile-one>', file: 'app/home.component.html', line: 2 });
  assert.deepEqual(realExample('tileOne', null, el.slice(1), { check }), { code: '<acme-tile-one tone="loud"></acme-tile-one>', file: 'app/home-page.ts', line: 1 });
});
