// The options a component's Code Connect file writes on another one it holds (the size of a shelf, on the book standing in
// it): drawn on that one in React, Vue, Lit and Angular alike, set in the Playground, and written in the code beside it.
//
// The systems are invented, each drawn with its own build laid in a gitignored folder as CI does (node test/tools.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { innerCases, innerOptions, harnessCases, pairCases } from '../lib/component-harness.mjs';
import { innerControls, stillControls } from '../lib/playground-controls.mjs';
import { fitConnect } from '../lib/code-connect-map.mjs';
import { codeCase, READERS } from '../lib/playground-drawn.mjs';
import { drawnAgain } from '../lib/control-center-render.mjs';
import { readPage } from '../lib/control-center-files.mjs';
import { findChrome } from '../lib/cdp.mjs';
import { ENTRY, SYSTEMS, layOut } from './fixtures/inner-options.mjs';
import { stripStyles } from '../lib/markup-source.mjs';
import { budget, inPage, tempDir } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const CHROME = findChrome({ playwright: true });
const T = 'AcmeBook';
const read = (figma, code, more = {}) => ({ figma, kind: 'string', code, role: 'value', part: T, ...more });
const PARTS = [read('Size', 'size', { kind: 'enum', values: { Large: 'l', Medium: 'm', Small: 's' } }), read('Style', 'boxed', { kind: 'enum', values: { Boxed: 'true' } }),
  read('Show title', 'hideTitle', { kind: 'boolean', negated: true }), read('Title text', 'title'), read('Show note', 'note', { kind: 'boolean', role: 'condition' }), read('Note text', 'note'), read('Tip text', 'tip')];

test('each option written on the component inside is a case of its own, both ways, and nothing is made up for one the file leaves out', () => {
  const inner = innerOptions(ENTRY, PARTS), by = Object.fromEntries(inner.choices.map((x) => [x.label, x.sets]));
  assert.deepEqual(by, { Size: { Large: { size: 'l' }, Medium: { size: 'm' }, Small: { size: 's' } }, Style: { Plain: { boxed: null }, Boxed: { boxed: true } },
    'Show title': { false: { hideTitle: true }, true: { hideTitle: false } }, 'Show note': { false: { note: null }, true: { note: 'A note' } } });
  assert.deepEqual(inner.words, { [T]: { title: 'Title', tip: 'A tip' } }, 'the note is off, so its words are not given');
  assert.deepEqual(inner.texts.find((x) => x.label === 'Note text').onlyWith, [{ label: 'Show note', on: true }]);
  const cases = innerCases(harnessCases(ENTRY, 96), inner), at = (l) => cases.find((c) => c.label === l);
  assert.deepEqual(at('Size=Small').inner, { [T]: { size: 's' } });
  assert.deepEqual(at('Size=Large').inner, { [T]: { size: 'l' } }, 'what Figma rests at too: a story can draw it at another');
  assert.equal(at('Size=Giant'), undefined, 'the file writes nothing for it');
  assert.equal(at('Look=Two').inner, undefined, 'one the file never speaks of is as it was');
  const pair = pairCases(cases, 99).cases.find((p) => p.label === 'Size=Small + Style=Boxed');
  assert.deepEqual(pair.inner, { [T]: { size: 's', boxed: true } }, 'two together, both on the one inside');
});

test('an option a prop of the component itself says is left to that prop', () => {
  assert.equal(innerOptions(ENTRY, PARTS, [{ figma: 'Size', code: 'size', role: 'value' }]).choices.some((x) => x.label === 'Size'), false);
  assert.equal(innerOptions(ENTRY, PARTS, [], { props: { size: {} } }).choices.some((x) => x.label === 'Size'), false);
  assert.equal(innerOptions(ENTRY, []), null);
});

test('each becomes a control that opens on what the example draws, and one its drawing does not hold says why', () => {
  const inner = innerOptions(ENTRY, PARTS), draw = (size, note = '') => `<div><span class="${size}" title="A tip"><b>Atlas</b>${note}</span></div>`;
  const at = (label, markup, props = {}) => ({ label, props: { Size: 'Large', 'Show note': false, tall: false, ...props }, markup });
  const c = { name: 'AcmeShelf', controls: [{ label: 'tall', prop: 'tall', type: 'BOOLEAN', default: false }], renders: [at('default', draw('s')), at('Size=Medium', draw('m'), { Size: 'Medium' }), at('Show note=true', draw('s', '<i>A note</i>'), { 'Show note': true }), at('tall=true', draw('s'), { tall: true })],
    pairs: [{ ...at('Size=Medium + tall=true', draw('m'), { Size: 'Medium', tall: true }), pair: ['Size=Medium', 'tall=true'] }, { ...at('Size=Small + tall=true', draw('s'), { Size: 'Small', tall: true }), pair: ['Size=Small', 'tall=true'] }] };
  const noControl = ['Size', 'Style', 'Show note', 'Note text', 'Title text', 'Look'].map((label, i) => ({ label, short: 'Only in Figma', why: 'x', at: i }));
  const r = innerControls(c, inner, { given: { inner: { [T]: { size: 's', title: 'Atlas' } } }, noControl }), by = Object.fromEntries(r.controls.map((k) => [k.label, k]));
  assert.equal(by.Size.default, 'Small', 'the example\'s, never Figma\'s'); assert.deepEqual(by.Size.options.map((o) => o.label), ['Medium', 'Small'], 'only what is drawn');
  assert.equal(by.Size.prop, undefined, 'no prop of the component itself'); assert.equal(by.Size.within.tag, T); assert.equal(by.Size.at, 0);
  assert.equal(by['Show note'].default, false); assert.equal(by['Title text'].default, 'Atlas');
  assert.equal(by['Note text'].default, 'A note'); assert.deepEqual(by['Note text'].onlyWith, [{ label: 'Show note', on: true }]);
  assert.deepEqual(r.renders.map((x) => x.props.Size), ['Small', 'Medium', 'Small', 'Small']); assert.equal(r.renders[3].props.tall, true); assert.deepEqual(r.pairs.map((x) => x.props.Size), ['Medium'], 'what it opens on, with another, is no mix');
  assert.deepEqual(r.noControl.map((n) => [n.label, n.short]), [['Style', 'Not drawn'], ['Look', 'Only in Figma']]);
  assert.deepEqual(r.codeInner[T].given, { size: 's', title: 'Atlas' });
  // Drawn with no such part at all.
  const bare = innerControls({ ...c, renders: [c.renders[0], c.renders[3]], pairs: [] }, inner, { given: {}, noControl });
  assert.deepEqual(bare.controls, c.controls); assert.ok(bare.noControl.slice(0, 5).every((n) => n.short === 'Not shown' && /AcmeBook/.test(n.why)), JSON.stringify(bare.noControl));
});

test('an option set on the one inside wins over a like name of the component itself', () => {
  const c = { controls: [], renders: [{ label: 'default', props: {}, markup: '<b></b>' }, { label: 'Size=Large', props: {}, markup: '<b class="l"></b>' }] };
  const r = innerControls(c, innerOptions(ENTRY, PARTS), { given: { inner: { [T]: { size: 's' } } }, noControl: [{ label: 'Size', short: 'Not paired', why: 'x' }] });
  assert.equal(r.controls[0]?.within.tag, T); assert.deepEqual(r.noControl, []);
});

test('of a choice the component itself says in part, the rest is set on the one inside, and the words one of them shows wait for it', () => {
  const entry = { properties: { State: { type: 'VARIANT', defaultValue: 'Rest', variantOptions: ['Rest', 'Error', 'Late', 'Locked'] }, 'Error text': { type: 'TEXT', defaultValue: 'Torn' } } };
  const parts = ['Error', 'Late'].map((o) => ({ figma: 'State', kind: 'enum', code: o.toLowerCase(), role: 'value', values: { [o]: 'true' }, part: T })).concat({ figma: 'Error text', kind: 'string', code: 'errorText', role: 'value', part: T });
  const inner = innerOptions(entry, parts, [{ figma: 'State', code: 'locked', role: 'value', values: { Locked: 'true' } }]);
  assert.deepEqual(Object.keys(inner.choices[0].sets), ['Rest', 'Error', 'Late']); assert.deepEqual(inner.choices[0].own, ['Locked']);
  const render = (label, markup, State) => ({ label, props: { State }, markup });
  const c = { name: 'AcmeShelf', controls: [{ label: 'locked', prop: 'locked', type: 'BOOLEAN', default: false }], renders: [render('default', '<p>A</p>', 'Rest'), render('State=Error', '<p>A<i>Torn</i></p>', 'Error'), render('State=Late', '<p>A</p>', 'Late')] };
  const noControl = [{ label: 'State', short: 'Set elsewhere', why: 'with locked' }, { label: 'Error text', short: 'Only in Figma', why: 'x' }], given = { inner: { [T]: { errorText: 'Torn' } } };
  const r = innerControls(c, inner, { given, noControl });
  assert.deepEqual(r.controls[1].options.map((o) => o.label), ['Rest', 'Error'], 'one drawn as it opens is no choice to add');
  assert.deepEqual(r.controls[2].onlyWith, [{ label: 'State', value: 'Error' }]); assert.deepEqual(r.noControl, []);
  // None of them drawn another way: what the row said stands, and words no choice here shows are not a field.
  const still = innerControls({ ...c, renders: [c.renders[0], c.renders[2]] }, inner, { given, noControl });
  assert.equal(still.controls.length, 1); assert.deepEqual(still.noControl.map((n) => n.short), ['Set elsewhere', 'Not shown']);
});

test('two set on the one inside are drawn together whatever the bound, and one that shows only beside the other waits for it', () => {
  const on = (label, props, inner) => ({ label, props: { Style: 'Line', Fill: 'Own', ...props }, inner: inner && { [T]: inner } });
  const cases = [on('default', {}), on('Style=Boxed', { Style: 'Boxed' }, { boxed: true }), on('Fill=Full', { Fill: 'Full' }, { full: true }), ...['a', 'b', 'c'].map((x) => on(`${x}=true`, { [x]: true }))];
  assert.ok(pairCases(cases, 2).cases.some((p) => p.label === 'Style=Boxed + Fill=Full'), 'past the bound');
  const at = (label, props, markup) => ({ label, props: { Style: 'Line', Fill: 'Own', ...props }, markup }), k = (label, options) => ({ label, type: 'VARIANT', default: options[0], options: options.map((o) => ({ label: o })), within: { tag: T, sets: {} } });
  const c = { controls: [k('Style', ['Line', 'Boxed']), k('Fill', ['Own', 'Full'])], renders: [at('default', {}, '<b>x</b>'), at('Style=Boxed', { Style: 'Boxed' }, '<b class="x">x</b>'), at('Fill=Full', { Fill: 'Full' }, '<b>x</b>')],
    pairs: [{ ...at('Style=Boxed + Fill=Full', { Style: 'Boxed', Fill: 'Full' }, '<b class="x full">x</b>'), pair: ['Style=Boxed', 'Fill=Full'] }] };
  const r = stillControls(c);
  assert.deepEqual(r.controls.map((x) => [x.label, x.onlyWith]), [['Style', undefined], ['Fill', [{ label: 'Style', value: 'Boxed' }]]]); assert.deepEqual(r.still, []);
  // Together they draw what the other draws alone: it changes nothing anywhere.
  const none = stillControls({ ...c, pairs: [{ ...c.pairs[0], markup: '<b class="x">x</b>' }] });
  assert.deepEqual(none.still.map((n) => [n.label, n.short]), [['Fill', 'No change']]);
});

test('a switch that takes away words the one inside then says by itself says so', () => {
  const at = (label, on) => ({ label, props: { Prefix: on }, markup: '<b>Acme</b>' });
  const r = stillControls({ controls: [{ label: 'Prefix', type: 'BOOLEAN', default: true, within: { tag: T, sets: { false: { prefix: null }, true: { prefix: 'Acme' } } } }], renders: [at('default', true), at('Prefix=false', false)] });
  assert.equal(r.still[0].why, 'Without it, AcmeBook still shows “Acme”, its own words for when none are given');
  // Drawn one way alone, so there are no cases to compare.
  const inner = innerOptions({ properties: { Prefix: { type: 'BOOLEAN', defaultValue: true }, 'Prefix text': { type: 'TEXT', defaultValue: 'Acme' } } }, [read('Prefix', 'prefix', { kind: 'boolean', role: 'condition' }), read('Prefix text', 'prefix')]);
  const alone = innerControls({ controls: [], markup: '<b>Acme</b>' }, inner, { given: { inner: { [T]: { prefix: 'Acme' } } }, noControl: [{ label: 'Prefix', short: 'Only in Figma', why: 'x' }] });
  assert.match(alone.noControl[0].why, /^Without it, AcmeBook still shows “Acme”/);
});

test('words the component takes itself and hands to the one inside are set by its own control, and the row names it', () => {
  const entry = { properties: { 'Error text': { type: 'TEXT', defaultValue: 'Torn' } } }, inner = innerOptions(entry, [read('Error text', 'errorText')]);
  const c = { controls: [{ label: 'errorText', prop: 'errorText', type: 'TEXT', default: 'Lost' }], renders: [{ label: 'default', props: {}, markup: '<p>A</p>' }] }, noControl = [{ label: 'Error text', short: 'Only in Figma', why: 'x' }];
  const [n] = innerControls(c, inner, { given: { props: { errorText: 'Lost' }, inner: { [T]: { errorText: 'Lost' } } }, noControl }).noControl;
  assert.deepEqual([n.short, n.why], ['Set elsewhere', 'The code says this with errorText, so it is set there']);
  assert.equal(innerControls(c, inner, { given: { props: { errorText: 'Other' }, inner: { [T]: { errorText: 'Lost' } } }, noControl }).noControl[0].short, 'Not shown', 'two words of their own');
});

test('a file that writes another component than the one drawn: what it writes on a part is the drawn one\'s own prop, by its name', () => {
  const file = () => ({ tag: 'AcmeBuiltShelf', props: [{ figma: 'Title text', code: null, role: 'value' }, { figma: 'Size', code: 'size', role: 'value' }], parts: [read('Title text', 'title'), read('Label', 'label', { kind: 'boolean', role: 'condition' }), read('Label text', 'label'), read('Tip text', 'tip')] });
  const api = { props: { size: {}, shelfHeading: {}, shelfLabel: {} } }, m = file(); fitConnect(m, 'Shelf', api, 'export const Shelf = () => null');
  assert.deepEqual(m.props.map((p) => [p.figma, p.code, p.role, p.part]), [['Size', 'size', 'value', undefined], ['Title text', 'shelfHeading', 'value', undefined], ['Label', 'shelfLabel', 'condition', undefined], ['Label text', 'shelfLabel', 'value', undefined]]);
  assert.deepEqual(m.parts.map((p) => p.figma), ['Tip text'], 'one it has no prop for stays on the part');
  const same = file(); fitConnect(same, 'Shelf', api, 'export const AcmeBuiltShelf = () => null'); assert.deepEqual(same, file(), 'the one it writes is the one drawn');
});

test('the code that sets one inside it is read as that, in each syntax, and a component put there whole is not', () => {
  assert.deepEqual(codeCase('<AcmeShelf tall>\n  <AcmeBook size="l" boxed note={undefined} />\n  {…}\n</AcmeShelf>', 'jsx', []), { tag: 'AcmeShelf', props: { tall: true }, attrs: {}, slots: {}, holes: ['children'], inner: { AcmeBook: { size: 'l', boxed: true, note: null } } });
  assert.deepEqual(codeCase('<AcmeShelf><acme-book size="l" :hideTitle="true" />…</AcmeShelf>', 'vue', ['children']).inner, { 'acme-book': { size: 'l', hideTitle: true } });
  assert.deepEqual(codeCase('<acme-shelf><acme-book hide-title .boxed=${false}></acme-book>…</acme-shelf>', 'lit', ['children']).inner, { 'acme-book': { hideTitle: true, boxed: false } });
  assert.deepEqual(codeCase('<acme-shelf><acme-book [boxed]="true"></acme-book>…</acme-shelf>', 'angular', ['children']).inner, { 'acme-book': { boxed: true } });
  const whole = codeCase('<AcmeShelf><AcmeBook size="l" /></AcmeShelf>', 'jsx', []); assert.equal(whole.inner, undefined); assert.ok(whole.slots.default);
});

// ── Drawn by each framework ─────────────────────────────────────────────────────────────────────────────────────────
const system = (s) => layOut(s, tempDir('inner-'));
const ready = (s) => (CHROME && typeof WebSocket !== 'undefined' && existsSync(join(ENGINE, 'test', s.tools, 'node_modules', s.pkg)) ? false : `no Chrome, or no build tools (npm ci --prefix test/${s.tools})`);
// What each framework writes round the same drawing (a mark it reads, its own comments) is no difference here.
const gone = (text, re) => { let out = text, was; do { was = out; out = out.replace(re, ''); } while (out !== was); return out; };
const plain = (m) => gone(gone(stripStyles(m), /<!--[\s\S]*?-->/g), / (?:_ng|ng-|data-v-)[\w-]+(?:="[^"]*")?/g).replace(/\s+/g, ' ');
const book = (m) => { const x = /<span class="book([^"]*)"(?: title="([^"]*)")?[^>]*>([\s\S]*?)<\/span>/.exec(plain(m)); return x && [x[1].trim().split(/\s+/).sort().join(' '), x[2], x[3].replace(/\s+(?=<|$)/g, '')]; };

for (const [kind, s] of Object.entries(SYSTEMS)) test(`${kind}: an option of the component inside is drawn on that one, the rest as its story has it`, { skip: ready(s), timeout: budget(300000) }, async () => {
  const dir = system(s), cfg = JSON.parse(readFileSync(join(dir, 'ds-config.json'), 'utf8')), { [s.fn]: drawn } = await import(`../lib/${s.lib}-harness.mjs`);
  const opts = { propsSnap: { [s.name]: ENTRY }, locate: () => join(dir, s.file), chromePath: CHROME, playground: { max: 24 } };
  const r = await drawn(dir, cfg, [s.name], opts);
  const of = (l) => r.cases?.[s.name]?.find((c) => c.label === l)?.markup, why = JSON.stringify([r.why, r.failed, (r.cases?.[s.name] ?? []).map((c) => c.label)]);
  assert.deepEqual(book(of('default')), ['s', 'A tip', '<b>Atlas</b>'], `the story's own, with the words it leaves out: ${why} ${of('default')}`);
  assert.deepEqual(book(of('Size=Large')), ['l', 'A tip', '<b>Atlas</b>'], why); assert.deepEqual(book(of('Size=Medium')), ['m', 'A tip', '<b>Atlas</b>']);
  assert.deepEqual(book(of('Style=Boxed')), ['boxed s', 'A tip', '<b>Atlas</b>']);
  assert.deepEqual(book(of('Show title=false')), ['s', 'A tip', '']);
  assert.deepEqual(book(of('Show note=true')), ['s', 'A tip', '<b>Atlas</b><i>A note</i>']);
  assert.match(plain(of('tall=true')), /class="shelf\s+tall\s*"/); assert.deepEqual(book(of('tall=true')), ['s', 'A tip', '<b>Atlas</b>'], 'the component\'s own option, what it holds the same');
  assert.deepEqual(r.failed ?? [], []);
  const pair = r.aside[s.name].find((c) => c.label === 'Size=Medium + Style=Boxed');
  assert.deepEqual(book(pair?.markup), ['boxed m', 'A tip', '<b>Atlas</b>'], 'two of them together');
  const was = r.given[s.name].default.inner?.[s.inner];
  assert.equal(was?.title, 'Atlas', 'what it opens on is kept'); assert.equal(was?.size, 's');
  // The code the page writes for it, drawn again: that one alone changes, in what the example holds.
  const asked = await drawn(dir, cfg, [s.name], { ...opts, playground: null, onlyCases: true, cases: { [s.name]: [
    { label: 'large', props: {}, inner: { [s.inner]: { size: 'l' } }, holes: ['children'], bare: true }, { label: 'none', props: {}, inner: { 'acme-lamp': { size: 'l' } }, holes: ['children'], bare: true }] } });
  assert.deepEqual(book(asked.cases?.[s.name]?.find((c) => c.label === 'large')?.markup), ['l', 'A tip', '<b>Atlas</b>'], JSON.stringify(asked.failed ?? asked.why));
  assert.equal(asked.cases[s.name].some((c) => c.label === 'none'), false, 'one its example does not hold is said, never drawn as if it did');
  // Its story without that part: no drawing of the option at all, and the component still there.
  if (kind !== 'react') return;
  writeFileSync(join(dir, 'src/components/AcmeShelf.stories.jsx'), "import { AcmeShelf } from './AcmeShelf';\nexport default { component: AcmeShelf };\nexport const Default = (args) => <AcmeShelf {...args}><p>Empty</p></AcmeShelf>;\n");
  const bare = await drawn(dir, cfg, [s.name], opts), labels = bare.cases[s.name].map((c) => c.label);
  assert.ok(labels.includes('default') && labels.includes('tall=true')); assert.ok(!labels.some((l) => /^(Size|Style|Show )/.test(l)), labels.join());
  assert.deepEqual(bare.failed ?? [], []);
});

// ── On the page, built whole ────────────────────────────────────────────────────────────────────────────────────────
const build = (dir) => new Promise((done) => {
  const p = spawn(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center', '--no-a11y-bake', '--no-publish'], { cwd: dir, env: { ...process.env, NO_COLOR: '1', CHROME_PATH: CHROME } });
  let out = ''; for (const s of [p.stdout, p.stderr]) s.on('data', (d) => { out += d; });
  p.on('close', () => done(out));
});
// A page whose code sets the one inside at another value than its preview: the check that draws the code again says so.
test('code that writes a wrong value on the one inside is reported, and the right one is not', { skip: ready(SYSTEMS.react), timeout: budget(300000) }, async () => {
  const s = SYSTEMS.react, dir = system(s), cfg = JSON.parse(readFileSync(join(dir, 'ds-config.json'), 'utf8')), { renderedReact } = await import('../lib/react-harness.mjs');
  const opts = { propsSnap: { [s.name]: ENTRY }, locate: () => join(dir, s.file), chromePath: CHROME }, r = await renderedReact(dir, cfg, [s.name], { ...opts, playground: { max: 24 } });
  const at = (l) => r.cases[s.name].find((c) => c.label === l).markup, code = (size) => `<${s.name}>\n  <${s.inner} size="${size}" />\n  {…}\n</${s.name}>`;
  const { launchChrome, connectCDP, openPage } = await import('../lib/cdp.mjs'), chrome = await launchChrome(CHROME);
  try {
    const { send } = await connectCDP(chrome.wsUrl), { sessionId } = await openPage(send, 'about:blank');
    const evalv = async (expression) => { const x = await send('Runtime.evaluate', { expression, returnByValue: true }, sessionId); assert.equal(x.exceptionDetails, undefined, x.exceptionDetails?.exception?.description); return x.result.value; };
    // The previews the page showed, as its own check keeps them.
    await evalv(`(() => {${READERS} window.__ccPlayKept = { ${inPage(s.name)}: Object.fromEntries(${inPage([['Size Large', at('Size=Large')], ['Size Medium', at('Size=Medium')]])}.map(([l, m]) => [l, words(parsed(m))])) }; return true; })()`);
    const out = [{ page: 'one', findings: [] }], played = { name: s.name, page: 'one', syntax: 'jsx', needs: ['children'], codes: [{ label: 'Size Large', code: code('m') }, { label: 'Size Medium', code: code('m') }] };
    const res = await drawnAgain([played], (cases) => renderedReact(dir, cfg, Object.keys(cases), { ...opts, cases, onlyCases: true }), () => evalv, out);
    assert.deepEqual([res.codes, res.unread, res.why], [2, [], null]);
    assert.deepEqual(out[0].findings.map((f) => [f.kind, f.control]), [['code-not-as-drawn', 'Size Large']], JSON.stringify(out[0].findings));
    assert.match(out[0].findings[0].says, /book l.*book m/);
  } finally { chrome.kill(); }
});
const WRITES = {
  react: { size: /<AcmeBook size="l" \/>\n\s*\{…\}/, title: /<AcmeBook title="Borealis" \/>/, off: /<AcmeBook hideTitle \/>/, two: /<AcmeBook size="l" boxed \/>/ },
  vue: { size: /<acme-book size="l" \/>\n\s*…/, title: /<acme-book title="Borealis" \/>/, off: /<acme-book hideTitle \/>/, two: /<acme-book size="l" boxed \/>/ },
  lit: { size: /<acme-book size="l"><\/acme-book>\n\s*…/, title: /<acme-book title="Borealis"><\/acme-book>/, off: /<acme-book hide-title><\/acme-book>/, two: /<acme-book size="l" boxed><\/acme-book>/ },
  angular: { size: /<acme-book size="l"><\/acme-book>\n\s*…/, title: /<acme-book title="Borealis"><\/acme-book>/, off: /<acme-book \[hideTitle\]="true"><\/acme-book>/, two: /<acme-book size="l" \[boxed\]="true"><\/acme-book>/ },
};
for (const [kind, s] of Object.entries(SYSTEMS)) test(`${kind}: the Playground sets it, draws it, writes it, and its code draws the preview again`, { skip: ready(s), timeout: budget(900000) }, async () => {
  const dir = system(s), cfg = JSON.parse(readFileSync(join(dir, 'ds-config.json'), 'utf8')), snap = join(dir, cfg.paths.compPropsSnapshot ?? 'src/figma-component-props.snapshot.json');
  writeFileSync(snap, JSON.stringify({ ...(existsSync(snap) ? JSON.parse(readFileSync(snap, 'utf8')) : {}), [s.name]: ENTRY }));
  spawnSync('git', ['init', '-q'], { cwd: dir });
  const out = await build(dir), file = join(dir, '.design-system-engine-out', 'control-center', 'index.html');
  assert.ok(existsSync(file), out.slice(-2000));
  const c = JSON.parse(readPage(file).match(/id="cc-data">([\s\S]*?)<\/script>/)[1]).components.find((x) => x.name === s.name), k = (l) => c.controls.find((x) => x.label === l), why = JSON.stringify([c.controls, c.noControl]);
  assert.equal(k('Size')?.default, 'Small', why); assert.equal(k('Style')?.default, 'Plain', why); assert.equal(k('Show title')?.default, true, why); assert.equal(k('Title text')?.default, 'Atlas', why); assert.ok(k('Note text') && k('Tip text'), why);
  assert.deepEqual(c.noControl.filter((n) => n.side === 'Figma').map((n) => n.label), ['Look'], 'only what the file never speaks of is left with no control');
  // The build drew the page's own code again and found it the same: it read every one of them, and planted none.
  assert.match(out, /Playground, the code beside the preview drawn again: .*by (its|their) own framework/);
  assert.doesNotMatch(out, new RegExp(`#c-${s.name}: `), out.split('\n').filter((l) => /#c-/.test(l)).join('\n'));
  assert.doesNotMatch(out, /could not be read|it needs what only the product has/, out);
  const { launchChrome, connectCDP, openPage, waitForTrue } = await import('../lib/cdp.mjs'), chrome = await launchChrome(CHROME);
  try {
    const { send, close } = await connectCDP(chrome.wsUrl), { sessionId } = await openPage(send, `file://${file}#c-${s.name}`);
    assert.ok(await waitForTrue(send, sessionId, `!!(document.getElementById('c-${s.name}') || {})._play`, { attempts: 1200, intervalMs: 50, tolerateErrors: true }));
    const r = await send('Runtime.evaluate', { returnByValue: true, expression: `(() => { const page = document.getElementById('c-${s.name}'), play = page._play;
      const deep = (n) => (n.shadowRoot ? [...n.shadowRoot.childNodes] : [...n.childNodes]).map((x) => (x.nodeType === 1 && !/^(STYLE|SCRIPT|SLOT)$/.test(x.tagName) ? x.outerHTML.replace(/>[\\s\\S]*/, '>') + deep(x) : x.nodeType === 3 ? x.textContent : x.tagName === 'SLOT' ? [...x.getRootNode().host.childNodes].map((y) => y.nodeType === 1 ? deep(y) : '').join('') : '')).join('');
      const at = (set) => { const x = play.at(set); return { html: deep(x.el), code: x.code }; };
      const out = { rest: at({}), size: at({ Size: 'Large' }), two: at({ Size: 'Large', Style: 'Boxed' }), off: at({ 'Show title': false }), title: at({ 'Title text': 'Borealis' }), tip: at({ 'Tip text': 'Hint' }), note: at({ 'Show note': true, 'Note text': 'Mine' }), hidden: at({ 'Note text': 'Mine' }) };
      play.back();
      out.fields = [...page.querySelectorAll('.pg-ctl')].filter((x) => x._prop && x._prop.type === 'TEXT').map((x) => [x._prop.label, x.querySelector('input').title]);
      return out; })()` }, sessionId);
    close();
    assert.equal(r.exceptionDetails, undefined, r.exceptionDetails?.exception?.description);
    const seen = r.result.value, w = WRITES[kind];
    assert.match(seen.rest.html, /class="book[^"]*\bs\b/); assert.doesNotMatch(seen.rest.code, /book/i, 'at rest what goes inside is left to the product');
    assert.match(seen.size.html, /class="book[^"]*\bl\b/); assert.match(seen.size.html, /Atlas/); assert.match(seen.size.code, w.size);
    assert.match(seen.two.html, /boxed/); assert.match(seen.two.code, w.two);
    assert.doesNotMatch(seen.off.html, /<b>/); assert.match(seen.off.code, w.off);
    assert.match(seen.title.html, /Borealis/); assert.doesNotMatch(seen.title.html, /<b>Atlas/); assert.match(seen.title.code, w.title);
    assert.match(seen.tip.html, /title="Hint"/); assert.match(seen.tip.code, /tip="Hint"/);
    assert.match(seen.note.html, /Mine/); assert.match(seen.note.code, /note="Mine"/);
    assert.doesNotMatch(seen.hidden.html, />Mine/); assert.doesNotMatch(seen.hidden.code, /Mine/, 'words not shown are not said');
    assert.deepEqual(seen.fields, [['Title text', ''], ['Note text', ''], ['Tip text', '']], 'each field can be typed in');
  } finally { chrome.kill(); }
});
