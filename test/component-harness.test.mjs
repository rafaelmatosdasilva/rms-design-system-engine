// component-harness.mjs: a React design system's components rendered from their own code, so the accessibility check
// tries them in the browser without a dev server (build mode, or no page to open).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { asCode, leftOut, optionCases, harnessCases, propsOf, pageColours, loadTypeScript, variantsFromCode, PAGE_CASES } from '../lib/component-harness.mjs';
import { findChrome } from '../lib/cdp.mjs';
import { extractOptions } from '../lib/component-source.mjs';
import { budget, tempDir, jsonFrom } from './helpers.mjs';

const ENGINE = join(dirname(fileURLToPath(import.meta.url)), '..');
const TIDEPOOL = join(ENGINE, 'test', 'fixtures', 'tidepool-figma');
const REF = join(ENGINE, 'test', 'skill-evals', 'build-reference');
const CHROME = findChrome({ playwright: true });

test('each component in its Figma variants: the default, each other value, each switch flipped; interaction states are left to the browser', () => {
  const entry = { properties: { 'Label#1:0': { type: 'TEXT', defaultValue: 'Save' }, State: { type: 'VARIANT', defaultValue: 'Default', variantOptions: ['Default', 'Hover', 'Error'] }, Disabled: { type: 'VARIANT', defaultValue: 'False', variantOptions: ['False', 'True'] }, 'Icon#1:2': { type: 'BOOLEAN', defaultValue: false } } };
  const cases = harnessCases(entry);
  assert.deepEqual(cases.map((c) => c.label), ['default', 'State=Error', 'Disabled=True', 'Icon=true']);
  assert.deepEqual(cases[0].props, { Label: 'Save', label: 'Save', State: 'Default', state: 'Default', Disabled: false, disabled: false, Icon: false, icon: false });
  assert.deepEqual(propsOf({ 'Show Icon': 'True' }), { 'Show Icon': true, showIcon: true });
});

test('a state axis whose Figma default is a state it is brought into starts at rest, and that state is a case of its own', () => {
  // The set lists disabled first, so Figma's default is disabled: drawn only there, Tab would pass it by and nothing
  // else of it would ever be tried.
  const entry = { properties: { 'labelContent#1:0': { type: 'TEXT', defaultValue: 'Label' }, state: { type: 'VARIANT', defaultValue: 'disabled', variantOptions: ['disabled', 'default', 'error', 'loading'] } } };
  const cases = harnessCases(entry);
  assert.equal(cases[0].props.state, 'default', 'the default case is the field a person meets');
  assert.deepEqual(cases.map((c) => c.label), ['default', 'state=disabled', 'state=error', 'state=loading']);
  // With no resting word among the options, the first that is no such state.
  const kinds = harnessCases({ properties: { status: { type: 'VARIANT', defaultValue: 'error', variantOptions: ['error', 'info', 'success'] } } });
  assert.equal(kinds[0].props.status, 'info');
});

test('the page sits on the system\'s own surface and text colour when its CSS names them', () => {
  assert.deepEqual(pageColours(':root { --surface-page: #fff; --text-primary: #111; --chip-background: #eee; }'), { surface: '--surface-page', ink: '--text-primary' });
  assert.deepEqual(pageColours(':root { --bg: #fff; --fg: #000; }'), { surface: '--bg', ink: '--fg' });
  assert.deepEqual(pageColours(':root { --chip-background: #eee; }'), { surface: null, ink: null });
  // A page background named by neither word (an elevation): the variable the system's own CSS paints its page with.
  assert.equal(pageColours(':root { --sys-surface-elevation-mid: #fff; } html { background: var(--sys-surface-elevation-mid); }').surface, '--sys-surface-elevation-mid');
  assert.equal(pageColours('body, html { margin: 0; background-color: var(--app-layer-1) }').surface, '--app-layer-1');
});

const tidepool = (stepper = null) => {
  const dir = tempDir('harness-');
  cpSync(TIDEPOOL, dir, { recursive: true });
  cpSync(join(REF, 'src'), join(dir, 'src'), { recursive: true });
  if (stepper) writeFileSync(join(dir, 'src/components/Stepper.jsx'), stepper);
  return dir;
};
const check = (dir) => {
  let out = '';
  try { out = execFileSync(process.execPath, [join(ENGINE, 'lib', 'a11y-check.mjs'), '--json'], { cwd: dir, encoding: 'utf8', timeout: budget(200000), env: { ...process.env, CHROME_PATH: CHROME } }); } catch (e) { out = e.stdout ?? ''; }
  return jsonFrom(out, 'the check');
};
const ready = CHROME && loadTypeScript(ENGINE) ? false : 'no Chrome or no TypeScript available';

test('build mode: the reference components, rendered from their code, show only what the design itself lacks (an error shown by colour alone)', { skip: ready, timeout: budget(300000) }, () => {
  const d = check(tidepool());
  assert.match(String(d.target), /rendered from their code/);
  // Advice beyond AA (a control under the comfortable 44px touch size) is not something the design lacks.
  assert.deepEqual(d.issues.filter((i) => i.severity !== 'advisory').map((i) => `${i.issue} ${i.selector}`), ['rolecontract field (textbox): in its error state the error is shown only by its look: there is no message to read (WCAG 3.3.1). The design needs an error message part, linked to the field with aria-describedby (send it back to Figma)'], JSON.stringify({ issues: d.issues, notRead: d.notRead }));
});

test('build mode: a stepper with nameless step buttons and no keys is caught on its own code', { skip: ready, timeout: budget(300000) }, () => {
  const bad = `import { useState } from 'react';
import './stepper.css';
export function Stepper({ Value = '1' }) {
  const [v, setV] = useState(Number(Value));
  return (<div className="stepper"><button type="button" className="stepper__step" onClick={() => setV(v - 1)}><svg width="12" height="12"><rect x="1" y="5" width="10" height="2" /></svg></button><span className="stepper__value" role="spinbutton" aria-valuenow={v}>{v}</span><button type="button" className="stepper__step" onClick={() => setV(v + 1)}><svg width="12" height="12"><rect x="5" y="1" width="2" height="10" /></svg></button></div>);
}`;
  const d = check(tidepool(bad));
  const says = d.issues.map((i) => `${i.issue} ${i.selector}`).join('\n');
  assert.match(says, /partrole stepper: its "Decrement" part \(decrement\) has no spoken name/);
  assert.match(says, /partrole stepper: its "Increment" part \(increment\) has no spoken name/);
  assert.match(says, /behaviour stepper: ArrowUp steps it up \(role spinbutton\), but aria-valuenow stayed 1/);
  assert.match(says, /name .*spinbutton/i);
});

test('build mode: a stepper whose Decrement goes below its minimum is caught, and the check after it starts from the same value', { skip: ready, timeout: budget(300000) }, () => {
  const below = `import { useState } from 'react';
import './stepper.css';
export function Stepper({ Value = '1', ...rest }) {
  const [v, setV] = useState(Number(Value));
  return (<div className="stepper"><button type="button" aria-label="Decrease" className="stepper__step" onClick={() => setV(v - 1)}><svg aria-hidden="true" width="12" height="12"><rect x="1" y="5" width="10" height="2" fill="currentColor" /></svg></button><span className="stepper__value" role="spinbutton" tabIndex={0} aria-label={rest['aria-label']} aria-valuenow={v} aria-valuemin={0} aria-valuemax={10} onKeyDown={(e) => { if (e.key === 'ArrowUp') setV(Math.min(10, v + 1)); }}>{v}</span><button type="button" aria-label="Increase" className="stepper__step" onClick={() => setV(Math.min(10, v + 1))}><svg aria-hidden="true" width="12" height="12"><rect x="5" y="1" width="2" height="10" fill="currentColor" /></svg></button></div>);
}`;
  const says = check(tidepool(below)).issues.filter((i) => /stepper/.test(i.selector)).map((i) => `${i.issue} ${i.selector}`);
  assert.deepEqual(says, ['partrole stepper: its "Decrement" part (decrement) goes past the minimum: pressed from 1, the value reached -3 (aria-valuemin 0). Stop at it, or disable the button there']);
});

test('a value written only while another prop is on is drawn with that prop on too, each of its values', async () => {
  const { decidedCases, harnessCases } = await import('../lib/component-harness.mjs');
  const entry = { properties: { 'tone#1:2': { type: 'VARIANT', defaultValue: 'calm', variantOptions: ['calm', 'loud'] }, framed: { type: 'VARIANT', defaultValue: 'false', variantOptions: ['false', 'true'] } } };
  const base = harnessCases(entry)[0].props;
  const connect = [{ figma: 'tone', code: 'tone', role: 'value' }, { figma: 'framed', code: 'tone', role: 'condition' }, { figma: 'framed', code: 'framed', role: 'value' }];
  const cases = decidedCases(entry, base, connect);
  assert.deepEqual(cases.map((c) => c.label), ['tone=calm, framed=true', 'tone=loud, framed=true']);
  assert.equal(cases[1].props.tone, 'loud'); assert.equal(cases[1].props.framed, 'true');
  assert.deepEqual(decidedCases(entry, { ...base, framed: 'true' }, connect), [], 'already on in every case: nothing to add');
  assert.deepEqual(decidedCases(entry, base, [{ figma: 'tone', code: 'tone', role: 'value' }]), [], 'nothing decides it');
});

test('what the Code Connect file reads is never replaced by another name that only looks like it; an option named undefined is drawn', () => {
  const connect = [{ figma: 'Value', code: 'hideWords', kind: 'boolean', role: 'value', negated: true }], api = { props: { hideWords: { type: 'boolean' }, words: { type: 'string' } } };
  assert.equal(asCode({ Words: true, Value: true }, api, connect).hideWords, false);
  assert.equal(asCode({ Words: true, Value: false }, api, connect).hideWords, true);
  assert.equal(asCode({ Value: true, hideWords: true }, api, connect).hideWords, true, 'the code\'s own word for it, set by the case');
  assert.deepEqual(optionCases([{ label: 'default', props: {}, give: {} }], { props: { kind: { options: ['draft', 'undefined'] } } }).map((c) => c.give.kind), ['draft', 'undefined']);
});

test('a switch turned on is given the words it has beside it, so they show and can be edited', () => {
  const api = { props: { wrong: { type: 'boolean' }, wrongText: { holds: { kind: 'anything' } }, wide: { type: 'boolean' } } };
  const base = { label: 'default', props: {}, give: {} }, said = { label: 'Look=Wrong', props: {}, give: { wrong: true, wrongText: 'As it says' } };
  const more = optionCases([base, said], api);
  assert.equal(said.give.wrongText, 'As it says');
  assert.deepEqual(base.give, {}, 'nothing while it is off');
  const own = { label: 'Look=Wrong', props: {}, give: { wrong: true } };
  optionCases([{ ...base }, own], api);
  assert.equal(own.give.wrongText, 'Wrong text');
  assert.ok(more.some((c) => c.give.wide === true));
});

test('a switch that needs a number, as the number\'s own comment says, is given one', () => {
  const api = { props: { counter: { type: 'boolean' }, most: { type: 'number', description: 'Needed for counter to show' }, rows: { type: 'number', description: 'How many rows' } } };
  const on = { label: 'Count=true', props: {}, give: { counter: true } };
  optionCases([{ label: 'default', props: {}, give: {} }, on], api);
  assert.deepEqual(on.give, { counter: true, most: 100 });
});

test('two properties that each turn one switch on: it is on when either says so', () => {
  const api = { props: { hideLabel: { type: 'boolean' } } }, connect = [{ figma: 'Bare', code: 'hideLabel', kind: 'enum', values: { True: 'true' }, role: 'value' }, { figma: 'Show label', code: 'hideLabel', kind: 'boolean', role: 'value', negated: true }];
  assert.equal(asCode({ Bare: 'True', 'Show label': true }, api, connect).hideLabel, true);
  assert.equal(asCode({ Bare: 'False', 'Show label': true }, api, connect).hideLabel, false);
});

test("a prop the Code Connect file reads from one property is never taken by another whose name is spelt like it", () => {
  const connect = [{ figma: 'Shelf words', code: 'tileWords', kind: 'string', role: 'value' }], api = { props: { tileWords: { type: 'string' } } };
  const drawn = { 'Tile words': 'Label', tileWords: 'Label', 'Shelf words': 'Choice', shelfWords: 'Choice' };
  assert.equal(asCode(drawn, api, connect).tileWords, 'Choice');
  assert.equal(asCode({ ...drawn, tileWords: 'Mine' }, api, connect).tileWords, 'Mine', 'one a case sets in the code\'s own words stays');
});

test('a value the first case is given and never names gets a case of its own, last, so choosing it shows its drawing', () => {
  const api = { props: { pace: { options: ['slow', 'fast'], default: 'slow' }, open: { type: 'boolean' } } };
  const base = { label: 'default', props: {}, give: { pace: 'fast' } };
  assert.deepEqual(optionCases([base], api).map((c) => c.label), ['pace=slow', 'open=true', 'pace=fast']);
  assert.deepEqual(optionCases([{ ...base, props: { pace: 'fast' } }], api).map((c) => c.label), ['pace=slow', 'open=true']);
  const plain = { label: 'default', props: {}, give: {} };
  assert.deepEqual(optionCases([plain], api, [], 96, { told: (p) => p === 'pace' }).map((c) => c.label), ['pace=fast', 'open=true', 'pace=slow'], 'a story writes it, so it can start elsewhere');
});

test('a number is drawn with a few of different lengths, after every other option, never with its own again', () => {
  const api = { props: { count: { type: 'number', default: '1' }, open: { type: 'boolean' }, step: { type: 'number', options: ['4', '8'] } } };
  const out = optionCases([{ label: 'default', props: {}, give: {} }], api);
  assert.deepEqual(out.map((c) => c.label), ['open=true', 'step=4', 'step=8', 'count=0', 'count=10', 'count=100']);
  assert.equal(out.at(-1).give.count, 100, 'as a number');
});

test('stories refused for a moment are read again, and one that never loads is named', async () => {
  const { drawnWithStories } = await import('../lib/component-harness.mjs');
  const page = (answers) => { let n = 0, reloads = 0; return { get reloads() { return reloads; }, send: async (_, { expression }) => { if (/reload/.test(expression)) { reloads++; n++; return { result: { value: 1 } }; } return { result: { value: JSON.stringify(answers[Math.min(n, answers.length - 1)]) } }; } }; };
  const refused = { '/src/Tile.stories.js': 'Failed to fetch dynamically imported module: http://127.0.0.1/src/Tile.stories.js' };
  const once = page([refused, {}]);
  assert.deepEqual(await drawnWithStories(once.send, 's', async () => true), { ok: true, unread: {} });
  assert.equal(once.reloads, 1);
  const never = page([refused]);
  assert.deepEqual(await drawnWithStories(never.send, 's', async () => true), { ok: true, unread: refused });
  assert.equal(never.reloads, 2, 'twice at most');
  const own = page([{ '/src/Tile.stories.js': 'shelf is not defined' }]);
  await drawnWithStories(own.send, 's', async () => true);
  assert.equal(own.reloads, 0, 'a story whose own code stops is not tried again');
});

test('a case is given the words its Code Connect file writes itself, a size by the code\'s own word, and says what it leaves out', () => {
  const api = { props: { layout: { options: ['row', 'column'] }, hint: { type: 'string' }, size: { options: ['xs', 'sm', 'md'] }, words: { type: 'string' } } };
  const connect = [
    { figma: 'Wide', kind: 'boolean', code: 'layout', role: 'condition', fixed: 'row' },
    { figma: 'Show hint', kind: 'boolean', code: 'hint', role: 'condition' }, { figma: 'Hint words', kind: 'string', code: 'hint', role: 'value' },
    { figma: 'Size', kind: 'enum', code: 'size', role: 'value', values: { Small: 'sm', Medium: 'md' } },
    { figma: 'Words', kind: 'string', code: 'words', role: 'value' },
  ];
  const off = { Wide: false, 'Show hint': false, 'Hint words': 'Up to ten', Size: 'Extra small', Words: 'Shelf' }, on = { ...off, Wide: true, 'Show hint': true };
  const given = asCode(off, api, connect);
  assert.deepEqual(given, { size: 'xs', words: 'Shelf' });
  assert.deepEqual(asCode(on, api, connect), { layout: 'row', hint: 'Up to ten', size: 'xs', words: 'Shelf' });
  assert.deepEqual(leftOut(off, api, connect, given), ['layout', 'hint'], 'a story\'s own hint never comes back in a case with it off');
  assert.deepEqual(leftOut(on, api, connect, asCode(on, api, connect)), []);
});

test('a progress opens at work, not at how it can end, and a control brought into a state opens at rest', () => {
  const at = (o, d) => harnessCases({ properties: { Status: { type: 'VARIANT', defaultValue: d, variantOptions: o } } })[0].props.Status;
  assert.equal(at(['Active', 'Success', 'Error'], 'Active'), 'Active');
  assert.equal(at(['Active', 'Inactive'], 'Active'), 'Inactive');
  assert.equal(at(['Disabled', 'Filled'], 'Disabled'), 'Filled');
});

test('the sizes a component takes are read where its folder\'s index hands them on from', () => {
  const dir = tempDir('sizes-behind-');
  writeFileSync(join(dir, 'sizes.ts'), "const shelfSizes = ['xs', 'sm', 'lg'] as const;\nexport type ShelfSize = (typeof shelfSizes)[number];\n");
  writeFileSync(join(dir, 'index.ts'), "export * from './words';\nexport * from './sizes';\n");
  writeFileSync(join(dir, 'words.ts'), "export const words = 1;\n");
  const text = "import Shelf, { type ShelfSize } from '.';\nexport interface PickerProps {\n  size?: ShelfSize;\n}\nexport function Picker({ size }: PickerProps) { return null; }\n";
  assert.deepEqual([...extractOptions(text, join(dir, 'Picker.tsx')).get('size')], ['xs', 'sm', 'lg']);
});

test('a size Figma says in words is the code\'s own word for it, with no file to say so', () => {
  const api = { props: { size: { options: ['xs', 'sm', 'lg'] }, tone: { options: ['large-print'] } } };
  assert.deepEqual(asCode({ Size: 'Large', size: 'Large', Tone: 'Loud' }, api), { size: 'lg', tone: 'Loud' });
  assert.deepEqual(asCode({ Size: 'Extra small' }, api), { size: 'xs' });
});

test('a word of Figma\'s that is none of the code\'s own sets nothing, and one the code spells its own way is that', () => {
  const api = { props: { align: { options: ['top-start', 'bottom-start', 'end'] }, name: { type: 'string', options: ['a', 'b'] } } };
  assert.deepEqual(asCode({ Align: 'Start', Name: 'Other' }, api), { name: 'Other' });
  assert.deepEqual(asCode({ Align: 'End' }, api), { align: 'end' });
  assert.deepEqual(asCode({ Align: 'Start' }, api, [{ figma: 'Align', code: 'align', role: 'value', kind: 'enum', values: { Start: 'start', End: 'end' } }]), {}, 'nor one its file writes');
  assert.deepEqual(asCode({ Align: 'End' }, api, [{ figma: 'Align', code: 'align', role: 'value', kind: 'enum', values: { Start: 'start', End: 'end' } }]), { align: 'end' });
  assert.deepEqual(asCode({ align: 'odd' }, api), { align: 'odd' }, 'a case in the code\'s own words is left as asked');
});

test('a yes/no prop with no default is drawn on, and one named type is read as what it says it is', async () => {
  const { variantsFromCode } = await import('../lib/component-harness.mjs');
  const api = { props: { isActive: { type: 'boolean' }, type: { type: 'string', options: ['text', 'email'], default: 'text' }, note: { type: 'string' } } };
  const text = 'static properties = { isActive: { type: Boolean }, type: { type: String }, note: { type: String } }';
  const cases = variantsFromCode(api, text);
  assert.ok(cases.some((c) => c.label === 'isActive=true' && c.props.isActive === true), JSON.stringify(cases));
  assert.equal(cases[0].props.type, 'text');
  assert.ok(cases.some((c) => c.label === 'type=email'), JSON.stringify(cases));
});

test('a name the documentation says is required, empty until a page gives it, is given one', () => {
  const api = (description) => ({ props: { chartLabel: { type: 'string', default: '', description } } });
  assert.equal(variantsFromCode(api('What the chart is called (required).'))[0].props.chartLabel, 'ChartLabel');
  assert.equal(variantsFromCode(api('What the chart is called.'))[0].props.chartLabel, '');
  assert.equal(variantsFromCode(api('What it is called, not required.'))[0].props.chartLabel, '');
});

test('a prop that names one of two hundred is drawn with each of them on its page', () => {
  const options = Array.from({ length: 200 }, (_, i) => `scene${i}`);
  const cases = variantsFromCode({ props: { scene: { type: 'string', options } } }, '', PAGE_CASES);
  for (const o of options) assert.ok(cases.some((c) => c.props.scene === o), o);
});

// An option that takes a picture's address was given its own name, which never loads: the words over it were read on the page.
test('a component that takes a picture is drawn with a light one and a dark one, and never with a made-up address', async () => {
  const { withPictures, takesPicture, SAMPLE_PICTURES } = await import('../lib/component-harness.mjs');
  const text = 'class Banner { heroSrc?: string; heroAlt?: string; label?: string; }';
  for (const [p, d, source] of [['imgSrc', { type: 'string' }], ['imageUrl', {}], ['poster-src', {}], ['srcImage', {}], ['cover', { type: 'string' }], ['backgroundImage', { type: 'string' }], ['src', {}, '<img src={src}>'], ['photo', {}, '<img :src="photo">']]) assert.equal(takesPicture(p, d, source), true, p);
  for (const [p, d, source] of [['iconSrc', {}], ['image', { type: 'boolean' }], ['image', {}, 'image: ReactNode'], ['cover', { options: ['top', 'full'] }], ['src', {}, '<iframe src={src}>'], ['showImage', { default: false }], ['label', { type: 'string' }], ['imgAlt', { type: 'string' }]]) assert.equal(takesPicture(p, d, source), false, p);
  const api = { props: { imgSrc: { type: 'string' }, imgAlt: { type: 'string' }, tone: { options: ['a', 'b'], default: 'a' } } };
  const cases = withPictures(variantsFromCode(api, 'imgSrc?: string; imgAlt?: string'), api, text);
  assert.ok(!cases.some((c) => c.props.imgSrc === 'ImgSrc'), 'no address that loads nothing');
  assert.deepEqual(cases.slice(-2).map((c) => [c.label, c.props]), [
    ['imgSrc=a light picture', { tone: 'a', imgSrc: SAMPLE_PICTURES.light, imgAlt: 'Hills under a pale sky' }],
    ['imgSrc=a dark picture', { tone: 'a', imgSrc: SAMPLE_PICTURES.dark, imgAlt: 'Hills under a pale sky' }]]);
  // One it cannot do without has a picture in every case. One that takes none is as it was.
  const must = { props: { avatarUrl: { type: 'string', required: true }, big: { type: 'boolean', default: false } } };
  assert.ok(withPictures(variantsFromCode(must, ''), must).every((c) => String(c.props.avatarUrl).startsWith('data:image/svg+xml,')));
  const none = [{ label: 'default', props: {} }];
  assert.equal(withPictures(none, { props: { label: { type: 'string' } } }), none);
  // Every framework's drawing asks for them, for a check to look at and never for the Playground.
  const { readFileSync } = await import('node:fs');
  for (const f of ['lit', 'react', 'vue', 'angular']) assert.match(readFileSync(new URL(`../lib/${f}-harness.mjs`, import.meta.url), 'utf8'), /if \(!playground && !onlyCases\) cases\.splice\(0, cases\.length, \.\.\.withPictures\(cases, api, text\)\)/, f);
  assert.match(readFileSync(new URL('../lib/svelte-harness.mjs', import.meta.url), 'utf8'), /withPictures\(/);
});

test('a file of the build that did not arrive is asked for once more, and an error of the component is said at once', async () => {
  const { LOADED } = await import('../lib/component-harness.mjs'), load = new Function(`${LOADED} return dseLoad;`)();
  const says = (...answers) => { const f = () => { f.n = (f.n ?? 0) + 1; const a = answers.shift(); return a instanceof Error ? Promise.reject(a) : Promise.resolve(a); }; return f; };
  const late = says(new Error('Loading chunk src_components_Tile_jsx failed.\n(error: /static/js/tile.js)'), 'the tile'); assert.equal(await load(late), 'the tile'); assert.equal(late.n, 2);
  const gone = says(new Error('Loading chunk 7 failed.'), new Error('Loading chunk 7 failed.'), 'never'); await assert.rejects(load(gone), /chunk 7/); assert.equal(gone.n, 2);
  const own = says(new Error('theme is not defined'), 'never'); await assert.rejects(load(own), /theme is not defined/); assert.equal(own.n, 1);
});

test('a drawing whose browser was lost is made once more, and one with a reason of its own is not', async () => {
  const { drawnOr } = await import('../lib/component-harness.mjs'), good = { markup: { tile: '<b>' }, cases: {}, css: '', failed: [] };
  const says = (...answers) => { const f = async () => { f.n = (f.n ?? 0) + 1; const a = answers.shift(); if (a instanceof Error) throw a; return a; }; return f; };
  const drawn = async (f) => { const r = await drawnOr(f); return [r.markup.tile ?? r.why, f.n]; };
  assert.deepEqual(await drawn(says(good)), ['<b>', 1]);
  assert.deepEqual(await drawn(says(new Error('the browser connection closed'), good)), ['<b>', 2]);
  assert.deepEqual(await drawn(says({ markup: {}, why: 'it did not finish', late: true }, good)), ['<b>', 2]);
  assert.deepEqual(await drawn(says({ markup: {}, why: 'no Vite here' }, good)), ['no Vite here', 1]);
  assert.deepEqual(await drawn(says(new Error('first'), new Error('second'), good)), ['first', 2]);
});
