// What each variation may change (variation-lists.mjs): the list read from the system or written by the team, each way
// of reaching past it, what is said as not known, and the order two variations on one token apply in.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { appendFileSync, cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tempDir, budget } from './helpers.mjs';
import { awkwardTokens } from './awkward.mjs';
import { cssSide, tokenFileSide, figmaSide, readVariations, variationsOf, variationLists, variationLines, mayChange, keptWhat, KEPT_CHECK } from '../lib/variation-lists.mjs';
import { variationRules, constructionView, CHOICES } from '../lib/construction-page.mjs';
import { specificity } from '../lib/css-source.mjs';
import { conditionsOf } from '../lib/change-reach.mjs';
import { recordKept } from '../lib/kept.mjs';
import { matchWords, unknownFlagLines } from '../lib/known-flags.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const BASE = `:root {
  --acme-grey-50: #f6f7f9; --acme-grey-900: #14161a; --acme-blue-500: #1155ff; --acme-blue-300: #88aaff;
  --acme-color-surface: var(--acme-grey-50); --acme-color-text: var(--acme-grey-900); --acme-color-action: var(--acme-blue-500);
  --acme-color-border: #dddddd; --acme-gap: 12px; --acme-shadow: 0 1px 2px #0003; --acme-duration: 200ms; --acme-font: Inter, sans-serif;
}
`;
const GOOD = '.dark { --acme-color-surface: var(--acme-grey-900); --acme-color-text: var(--acme-grey-50); --acme-color-action: var(--acme-blue-300); --acme-shadow: none; }\n';
const read = (css, stated = null) => readVariations([cssSide([{ file: 'theme.css', text: BASE + css }])], { stated });
const says = (r) => r.findings.map((f) => `${f.kind} ${f.variation}: ${f.token}`);

test('a system where each variation keeps to what it is for: every list is read, and nothing is asked', () => {
  const r = read(`${GOOD}[data-density="compact"] { --acme-gap: 8px; }
@media (prefers-reduced-motion: reduce) { :root { --acme-duration: 0ms; } }
:lang(ar) { --acme-font: "Noto Sans Arabic", sans-serif; }
[data-brand="harbor"] { --acme-color-action: #0a7f5a; --acme-gap: 16px; }`);
  assert.deepEqual([r.findings, r.unclear, r.wrong], [[], [], []]);
  assert.deepEqual(r.lists.map((l) => [l.name, l.purpose, l.from]), [['dark mode', 'mode', 'system'], ['compact density', 'density', 'system'], ['reduced motion', 'motion', 'system'], ['ar language', 'locale', 'system'], ['brand harbor', 'brand', 'system']]);
  assert.deepEqual(variationLines(r), [], 'a full run says nothing where there is nothing to settle');
  assert.match(variationLines(r, { all: true }).join('\n'), /Dark mode: may change colours, shadows, opacity and font weights \(read from \.dark\)/);
});

test('each way of reaching past a list is found with its line, and is a question', () => {
  const r = read(`.dark { --acme-color-surface: #14161a; --acme-color-text: var(--acme-grey-50); --acme-color-action: var(--acme-blue-300); --acme-gap: 10px; }
[data-density="compact"] { --acme-gap: 8px; --acme-color-border: #cccccc; }
[data-brand="harbor"] { --acme-color-text: var(--acme-color-surface); --acme-color-surfcae: #eeeeee; }`);
  assert.deepEqual(says(r).sort(), ['variation-outside compact density: --acme-color-border', 'variation-outside dark mode: --acme-gap', 'variation-raw dark mode: --acme-color-surface', 'variation-renames brand harbor: --acme-color-surfcae', 'variation-repoints brand harbor: --acme-color-text']);
  const text = variationLines(r).join('\n');
  assert.match(text, /--acme-gap is a size, set to 10px \(theme\.css:\d+\)\. May dark mode change it\?/);
  assert.match(text, /--acme-color-surface is #14161a, written by hand, .*--acme-grey-900 holds that value: point it there/);
  assert.match(text, /Each is a question for your team, and nothing was changed/);
  assert.ok(r.findings.every((f) => f.file === 'theme.css' && f.line > 0));
  assert.ok(!text.includes(';'), 'no semicolon in words people read');
});

test('a token that holds a value of its own has no job: a dark page on ink is right', () => {
  const r = readVariations([cssSide([{ file: 'theme.css', text: ':root { --acme-ink: #14161a; --acme-paper: #ffffff; --acme-surface-page: var(--acme-paper); --acme-text-body: var(--acme-ink); }\n.dark { --acme-surface-page: var(--acme-ink); --acme-text-body: var(--acme-paper); }' }])]);
  assert.deepEqual(r.findings, []);
});

test('a list the team wrote replaces the one read, by name or by purpose, and its mistakes are said', () => {
  const css = '.dark { --acme-color-surface: #14161a; --acme-color-text: var(--acme-grey-50); --acme-color-action: var(--acme-blue-300); --acme-gap: 10px; }\n[data-brand="harbor"] { --acme-color-border: #cccccc; }';
  const ok = read(css, { lists: { dark: { may: ['colours', '--acme-g*'], byHand: true } } });
  assert.deepEqual(ok.findings, []);
  assert.equal(ok.lists[0].from, 'team');
  assert.deepEqual(says(read(css, { lists: { mode: { may: ['anything'], byHand: true }, brand: { never: ['--acme-color-border'] } } })), ['variation-outside brand harbor: --acme-color-border']);
  const wrong = read(css, { lists: { dark: { may: ['colours', 'sizes', 'sparkle'], byHand: true }, midnight: { may: ['colours'] } } }).wrong.join('\n');
  assert.match(wrong, /"dark" may change "sparkle", which is no kind of token/);
  assert.match(wrong, /"midnight" names no variation this system has/);
});

test('where the evidence is thin it says so and guesses nothing', () => {
  const named = read(':root[data-x="y"] { --acme-gap: 9px; }');
  assert.deepEqual([named.findings, named.lists[0].from, named.lists[0].may], [[], 'unclear', null]);
  assert.match(variationLines(named).join('\n'), /Not known for .*data-x.* does not say what it is for/);
  // A density that sets mostly colours is not listed token by token: what it is for is the question.
  const mixed = read('[data-density="compact"] { --acme-gap: 8px; --acme-color-border: #ccc; --acme-color-surface: #eee; --acme-color-text: #222; }');
  assert.deepEqual(mixed.findings, []);
  assert.match(mixed.unclear.map((u) => u.why).join('\n'), /3 of the 4 tokens it sets again are something else/);
  // A dark mode written by hand throughout: nothing shows a token was meant.
  const hand = read('.dark { --acme-color-surface: #14161a; --acme-color-text: #f6f7f9; }');
  assert.deepEqual(hand.findings, []);
  assert.equal(hand.unclear.length, 1);
  assert.equal(hand.unclear[0].settle, 'byHand');
});

test('two variations on one token: which applies last, from the rules themselves, and a written order held', () => {
  const two = (a, b) => `${a} { --acme-color-border: #444444; }\n${b} { --acme-color-border: #0a7f5a; }`;
  const last = (css, stated) => read(css, stated).meets.map((m) => [m.pair, m.last, m.by]);
  const pair = ['dark mode', 'brand harbor'];
  assert.deepEqual(last(two('.dark', '[data-brand="harbor"]')), [[pair, 'brand harbor', 'stylesheet']], 'the later rule of the same weight');
  assert.deepEqual(last(two(':root.dark', '[data-brand="harbor"]')), [[pair, 'dark mode', 'stylesheet']], 'the heavier rule');
  assert.deepEqual(last(`${two('.dark', '[data-brand="harbor"]')}\n.dark[data-brand="harbor"] { --acme-color-border: #222222; }`), [[pair, null, 'both']], 'a rule for the two together');
  assert.deepEqual(says(read(two('.dark', '[data-brand="harbor"]'), { order: ['brand', 'mode'] })), ['variation-order dark mode with brand harbor: --acme-color-border']);
  assert.deepEqual(read(two('.dark', '[data-brand="harbor"]'), { order: ['mode', 'brand'] }).findings, []);
  // Two values of one switch are never on together.
  assert.deepEqual(last('[data-theme="dark"] { --acme-color-border: #444; }\n[data-theme="harvest"] { --acme-color-border: #a50; }'), []);
});

test('token files: a mode in a file of its own, and light and dark with no base are not held to each other twice', () => {
  const tok = (type, value) => ({ $type: type, $value: value });
  const file = (name, tree) => { const text = JSON.stringify(tree, null, 2); return { file: `tokens/${name}.tokens.json`, text, json: tree }; };
  const side = tokenFileSide([
    file('base', { blue: { 500: tok('color', '#1155ff'), 300: tok('color', '#88aaff') } }),
    file('semantic.light', { action: tok('color', '{blue.500}'), gap: tok('dimension', '12px') }),
    file('semantic.dark', { action: tok('color', '#88aaff'), gap: tok('dimension', '4px') }),
  ]);
  const r = readVariations([side]);
  assert.ok(r.lists.length >= 1, 'the dark file is read as a variation');
  assert.ok(!says(r).some((s) => /light/.test(s)), 'light stands for the base');
  assert.ok(says(r).includes('variation-outside dark mode: gap'));
});

const T = (name, collection, kind, values, aliases = {}) => ({ name, collection, kind, values, aliases });
const figma = () => figmaSide({ figmaTokens: { collections: [{ name: 'Theme', modes: ['Light', 'Dark'] }, { name: 'Density', modes: ['Comfortable', 'Compact'] }, { name: 'Base', modes: ['Value'] }], tokens: [
  T('ink', 'Base', 'COLOR', { Value: '#111111' }), T('paper', 'Base', 'COLOR', { Value: '#ffffff' }),
  T('text/body', 'Theme', 'COLOR', { Light: '#111111', Dark: '#ffffff' }, { Light: 'ink', Dark: 'paper' }),
  T('gap', 'Density', 'FLOAT', { Comfortable: '12px', Compact: '8px' }), T('edge', 'Density', 'COLOR', { Comfortable: '#cccccc', Compact: '#bbbbbb' }),
] } }, { brands: [{ key: 'harbor', ownOverrides: { 'text/body': { Light: '#222222', Dark: '#eeeeee' } } }] });

test('Figma: a mode of each collection and each brand, and a brand applies last', () => {
  const r = readVariations([figma()]);
  assert.deepEqual(says(r), ['variation-outside compact density: edge']);
  assert.deepEqual(r.meets.map((m) => [m.pair, m.last]), [[['dark mode', 'brand harbor'], 'brand harbor']]);
  assert.match(variationLines(r).join('\n'), /edge is a colour, set to #bbbbbb \(in Figma\)/);
});

test('Figma: a number is a size only when its scopes or its name say so', () => {
  const side = (token) => figmaSide({ figmaTokens: { collections: [{ name: 'Theme', modes: ['Light', 'Dark'] }], tokens: [token] } });
  const number = (name, scopes) => ({ ...T(name, 'Theme', 'FLOAT', { Light: '12px', Dark: '90px' }), ...(scopes ? { scopes } : {}) });
  assert.deepEqual(says(readVariations([side(number('pattern/appearance'))])), [], 'nothing says what it is');
  assert.deepEqual(says(readVariations([side(number('pattern/appearance', ['ALL_SCOPES']))])), []);
  assert.deepEqual(says(readVariations([side(number('pattern/appearance', ['OPACITY']))])), [], 'dark may change an opacity');
  assert.deepEqual(says(readVariations([side(number('card/shadow/blur'))])), [], 'and a shadow');
  assert.deepEqual(says(readVariations([side(number('pattern/appearance', ['GAP']))])), ['variation-outside dark mode: pattern/appearance']);
  assert.deepEqual(says(readVariations([side(number('card/padding'))])), ['variation-outside dark mode: card/padding']);
});

test('a brand read from its stylesheet is not read a second time as one of Figma', async () => {
  const dir = project(':root { --card-shadow-blur: 12px; }');
  const at = (name, value) => writeFileSync(join(dir, 'src', name), JSON.stringify(value));
  at('figma-vars.snapshot.json', { figmaTokens: { collections: [{ name: 'Theme', modes: ['Light', 'Dark'] }], tokens: [T('card/shadow/blur', 'Theme', 'FLOAT', { Light: '12px', Dark: '12px' })] } });
  const brand = (root) => ({ collections: [{ name: 'Harbor', parent: null, root, modes: ['Light'], overrides: { '--card-shadow-blur': { Light: '4px' } } }] });
  const asked = async (brands) => { at('figma-brands.snapshot.json', brands); return says(await variationsOf(dir, { paths: { themeCSS: 'src/theme.css' } })); };
  assert.deepEqual(await asked(brand('stylesheet')), []);
  assert.deepEqual(await asked({ ...brand(undefined), _source: 'stylesheets' }), []);
});

// The same fault in a system of each framework: a density that changes a colour, added to the theme as it is written.
const fixture = (name) => { const dir = tempDir(`variations-${name}-`); cpSync(join(ENGINE, 'test', 'fixtures', name), dir, { recursive: true }); return dir; };
const configOf = (dir) => JSON.parse(readFileSync(join(dir, 'ds-config.json'), 'utf8'));
for (const [framework, name] of [['Vue', 'harbor-ds'], ['React', 'demo-ds'], ['Angular', 'acme-angular-parity'], ['Web Components', 'acme-lit-parity']]) {
  test(`${framework}: nothing is asked of the system as it is, and a density that changes a colour is found`, async () => {
    const dir = fixture(name), cfg = configOf(dir);
    const clean = await variationsOf(dir, cfg);
    assert.deepEqual([clean.findings, clean.unclear, clean.wrong], [[], [], []]);
    const css = [cfg.paths?.themeCSS ?? 'src/theme.css'].flat()[0];
    const host = framework === 'Web Components' ? ':host([data-density="compact"])' : '[data-density="compact"]';
    appendFileSync(join(dir, css), `\n:root { --acme-edge-color: #dddddd; --acme-edge-gap: 12px; }\n${host} { --acme-edge-color: #cccccc; --acme-edge-gap: 8px; }\n`);
    assert.deepEqual(says(await variationsOf(dir, cfg)), ['variation-outside compact density: --acme-edge-color']);
  });
}

for (const name of ['harbor-ds', 'lagoon-tw', 'demo-ds', 'acme-lit-parity', 'acme-angular-parity']) {
  test(`${name}: a large system with four brands and fifteen hundred tokens is read with no false question`, async () => {
    const dir = fixture(name);
    awkwardTokens(dir);
    const r = await variationsOf(dir, configOf(dir));
    assert.deepEqual([r.findings, r.unclear], [[], []]);
    assert.equal(r.lists.filter((l) => l.purpose === 'brand').length, 4, 'each brand read');
  });
}

// A small project of its own, for what reads the files and the config.
const project = (css, cfg = {}) => {
  const dir = tempDir('variations-');
  mkdirSync(join(dir, 'src'), { recursive: true });
  writeFileSync(join(dir, 'src', 'theme.css'), BASE + css);
  writeFileSync(join(dir, 'ds-config.json'), JSON.stringify({ paths: { themeCSS: 'src/theme.css' }, ...cfg }));
  return dir;
};
const command = (dir, ...args) => spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), ...args], { cwd: dir, encoding: 'utf8', timeout: budget(120000), env: { ...process.env, NO_COLOR: '1' } });
const FAULT = '[data-density="compact"] { --acme-gap: 8px; --acme-color-border: #cccccc; }';

test('another module reads the lists and asks one token of one', async () => {
  const lists = await variationLists(project(GOOD + FAULT), { paths: { themeCSS: 'src/theme.css' } });
  const dark = lists.find((l) => l.purpose === 'mode'), density = lists.find((l) => l.purpose === 'density');
  assert.equal(mayChange(dark, '--acme-color-text', { kind: 'colour' }), true);
  assert.equal(mayChange(dark, '--acme-gap', { value: '4px' }), false);
  assert.equal(mayChange(density, '--acme-color-border', { value: '#ccc' }), false);
  assert.equal(mayChange({ may: null, names: [], never: [] }, '--acme-gap', { value: '4px' }), null, 'not known is never a yes or a no');
});

test('one kept on purpose is no longer asked about, and its reason is said', async () => {
  const dir = project(FAULT), cfg = configOf(dir), [f] = (await variationsOf(dir, cfg)).findings;
  recordKept(dir, [{ check: KEPT_CHECK, what: keptWhat(f), component: null }], { reason: 'a lighter line reads better when tight' });
  const r = await variationsOf(dir, cfg);
  assert.deepEqual([r.findings.length, r.kept.length], [0, 1]);
  assert.match(variationLines(r, { all: true }).join('\n'), /1 change kept on purpose: --acme-color-border \(a lighter line reads better when tight\)/);
});

test('--variations lists them, keeps one, and fails only on a list the team wrote', () => {
  const dir = project(FAULT), before = readFileSync(join(dir, 'src', 'theme.css'), 'utf8');
  const r = command(dir, '--variations');
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /--acme-color-border is a colour, set to #cccccc \(src\/theme\.css:\d+\)/);
  assert.match(r.stdout, /NEXT: /);
  const k = command(dir, '--keep', '--match', '--acme-color-border', '--reason', 'a lighter line reads better when tight');
  assert.equal(k.status, 0, k.stdout + k.stderr);
  assert.match(command(dir, '--variations').stdout, /nothing outside its list[\s\S]*kept on purpose/);
  assert.equal(readFileSync(join(dir, 'src', 'theme.css'), 'utf8'), before, 'no file of the project is edited');
  assert.equal(command(project(FAULT, { variations: { lists: { density: { may: ['sizes'] } } } }), '--variations').status, 1);
});

test('the Rules page: one rule a side, a decision while something is open, and its answer is kept', async () => {
  const read = (sides, stated) => readVariations(sides, { stated });
  const open = variationRules(read([cssSide([{ file: 'theme.css', text: BASE + FAULT }]), figma()]), () => 'May it');
  assert.deepEqual(open.map((r) => [r.id, r.side, r.status, r.toFix.length]), [['tokens-variation-list', 'figma', 'decide', 1], ['code-variation-list', 'code', 'decide', 1]]);
  assert.deepEqual(open[1].keep, [{ component: null, match: '--acme-color-border' }]);
  assert.deepEqual(variationRules(read([cssSide([{ file: 'theme.css', text: BASE + GOOD }])])).map((r) => r.status), ['rule']);
  assert.deepEqual(variationRules(read([cssSide([{ file: 'theme.css', text: BASE }])])), [], 'no variation, no rule');
  const shown = (answers) => constructionView({ tokens: [open[0]], code: [open[1]], answers }).rules.map((r) => [r.id, r.status]);
  assert.deepEqual(shown({ 'tokens-variation-list': true, 'code-variation-list': false }), [['tokens-variation-list', 'fix']]);
  const dir = project(FAULT, { writes: { engine: 'yes' } });   // said, as on CI there is nobody to ask
  for (const id of Object.keys(CHOICES)) assert.equal(command(dir, '--construction', id, 'no').status, 0, `${id} takes an answer`);
  assert.equal(JSON.parse(readFileSync(join(dir, 'contract.authored.json'), 'utf8')).construction['code-variation-list'], false);
});

test('a selector as it weighs and as it switches: :where() weighs nothing, :host(), :lang() and :not() are read', () => {
  assert.deepEqual(specificity(':where([data-theme="dark"])'), specificity(''));
  assert.deepEqual(specificity(':not(.a)'), specificity('.a'));
  assert.deepEqual(conditionsOf(':host([data-theme="dark"])'), conditionsOf('[data-theme="dark"]'));
  assert.deepEqual(conditionsOf(':lang(ar)'), conditionsOf('[lang="ar"]'));
});

test('--match takes a CSS variable by its own name, which starts with two dashes as an option does', () => {
  const known = new Set(['--keep', '--match', '--reason', '--component']);
  assert.deepEqual(matchWords(['--keep', '--match', '--acme-gap,--acme-ink', 'edge', '--reason', 'why'], known), ['--acme-gap', '--acme-ink', 'edge']);
  assert.deepEqual(matchWords(['--keep', '--component', 'chip'], known), []);
  assert.deepEqual(unknownFlagLines(['--keep', '--match', '--acme-gap', '--reason', 'why'], known), []);
  assert.equal(unknownFlagLines(['--keep', '--match', 'x', '--reson', 'why'], new Set([...known])).length, 1, 'a slip after the words is still said');
});
