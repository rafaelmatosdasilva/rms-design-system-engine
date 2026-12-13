// For each part of a component, which option changes which of its values (option-parts.mjs): every option held against
// the resting variant, layer by layer, a binding lost in one variant said as lost, an option drawn nowhere said so.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { budget, tempDir } from './helpers.mjs';
import { optionParts, changeWords } from '../lib/option-parts.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));

// A chip: Size M/L, Tone Soft/Bold, State Default/Disabled. Its frame binds a fill and a padding; its label a fill.
const tree = (labelHidden = false, gap = 4) => ({ t: 'COMPONENT', layout: { dir: 'HORIZONTAL', pad: [4, 8, 4, 8], gap }, c: [
  { t: 'INSTANCE', n: 'Icon', with: { Size: 'S' } },
  { t: 'TEXT', n: 'Label', ...(labelHidden ? { hidden: true } : {}), styles: { text: 'Label/M' } },
] });
const SK = {
  variants: [
    ['Size=M, Tone=Soft, State=Default', 0], ['Size=L, Tone=Soft, State=Default', 1],
    ['Size=M, Tone=Bold, State=Default', 0], ['Size=M, Tone=Soft, State=Disabled', 0],
  ],
  trees: [tree(), { ...tree(false, 8), c: [{ t: 'INSTANCE', n: 'Icon', with: { Size: 'M' } }, { t: 'TEXT', n: 'Label', styles: { text: 'Label/L' } }] }],
  binds: {
    'Size=M, Tone=Soft, State=Default': { '': { fills: 'chip/soft/bg', paddingLeft: 'space/s' }, 1: { fills: 'chip/soft/text' } },
    'Size=L, Tone=Soft, State=Default': { '': { fills: 'chip/soft/bg', paddingLeft: 'space/m' }, 1: { fills: 'chip/soft/text' } },
    'Size=M, Tone=Bold, State=Default': { '': { fills: 'chip/bold/bg', paddingLeft: 'space/s' }, 1: { fills: 'chip/bold/text' } },
    // Disabled: its label's fill bound to nothing, a binding lost.
    'Size=M, Tone=Soft, State=Disabled': { '': { fills: 'chip/soft/bg', paddingLeft: 'space/s' } },
  },
  looks: { 'Size=M, Tone=Soft, State=Disabled': { '': { opacity: 0.5 } } },
};
const PROPS = {
  'Size#1:0': { type: 'VARIANT', defaultValue: 'M', variantOptions: ['M', 'L', 'XL'] },
  Tone: { type: 'VARIANT', defaultValue: 'Soft', variantOptions: ['Soft', 'Bold'] },
  State: { type: 'VARIANT', defaultValue: 'Default', variantOptions: ['Default', 'Disabled'] },
  'Label#2:0': { type: 'TEXT', defaultValue: 'Filter' },
};

test('each option held against the resting variant, part by part: what changes, from what to what', () => {
  const g = optionParts(SK, PROPS);
  assert.deepEqual(g.rest, { Size: 'M', Tone: 'Soft', State: 'Default' });
  assert.deepEqual(g.parts.map((p) => p.name), ['the component', 'Icon', 'Label']);
  const at = (axis, option, name) => g.cells.find((c) => c.axis === axis && c.option === option && g.parts.find((p) => p.place === c.place)?.name === name)?.changes ?? [];
  const words = (axis, option, name) => at(axis, option, name).map(changeWords);
  assert.deepEqual(words('Size', 'L', 'the component'), ['padding left {space/s} → {space/m}', 'gap 4 → 8']);
  assert.deepEqual(words('Size', 'L', 'Icon'), ['Size S → M']);
  assert.deepEqual(words('Size', 'L', 'Label'), ['text style Label/M → Label/L']);
  assert.deepEqual(words('Tone', 'Bold', 'the component'), ['fill {chip/soft/bg} → {chip/bold/bg}']);
  assert.deepEqual(words('Tone', 'Bold', 'Label'), ['fill {chip/soft/text} → {chip/bold/text}']);
  assert.deepEqual(words('Tone', 'Bold', 'Icon'), [], 'a part the option leaves alone has no change');
});

test('a binding lost in a variant nobody opened, and an option no variant draws, are said', () => {
  const g = optionParts(SK, PROPS);
  const label = g.cells.find((c) => c.axis === 'State' && c.option === 'Disabled' && c.place === '1');
  assert.deepEqual(label.changes, [{ field: 'fills', from: '{chip/soft/text}', to: null, lost: true }]);
  assert.equal(changeWords(label.changes[0]), 'fill {chip/soft/text} → none (binding lost)');
  assert.deepEqual(g.cells.find((c) => c.option === 'Disabled' && c.place === '').changes.map(changeWords), ['opacity none → 0.5']);
  assert.deepEqual(g.options.find((o) => o.option === 'XL'), { axis: 'Size', option: 'XL', variant: null });
});

test('nothing to grid: no variants, or no axis with two options', () => {
  assert.equal(optionParts({}, PROPS), null);
  assert.equal(optionParts(SK, { Label: { type: 'TEXT' } }), null);
});

// On the page: the Vue system's button and badge, with what Figma draws in each variant. The badge's tone changes its
// text colour in both; the button's size changes its padding in Figma alone, which the code draws the same.
test('in the browser: the grid of what each option changes, the code measured beside Figma, a cell drawn both ways', { timeout: budget(300000) }, async (t) => {
  const { findChrome, launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED } = await import('../lib/cdp.mjs');
  const chromePath = findChrome({ playwright: true });
  if (!chromePath || typeof WebSocket === 'undefined') { t.skip('no Chrome'); return; }
  const dir = tempDir('cc-option-grid-');
  cpSync(join(ENGINE, 'test', 'fixtures', 'harbor-ds'), dir, { recursive: true });
  const frame = (pad) => ({ t: 'COMPONENT', layout: { dir: 'HORIZONTAL', pad, gap: 8 }, c: [{ t: 'TEXT', n: 'Label' }] });
  writeFileSync(join(dir, 'figma', 'figma-skeleton.snapshot.json'), JSON.stringify({
    button: { variants: [['variant=Primary, size=Small', 0], ['variant=Primary, size=Large', 1], ['variant=Secondary, size=Small', 0]], trees: [frame([8, 12, 8, 12]), frame([12, 16, 12, 16])],
      binds: { 'variant=Primary, size=Small': { '': { fills: 'action/primary' } }, 'variant=Primary, size=Large': { '': { fills: 'action/primary' } }, 'variant=Secondary, size=Small': { '': { strokes: 'action/primary' } } } },
    badge: { variants: [['Tone=Neutral', 0], ['Tone=Success', 0], ['Tone=Danger', 0]], trees: [frame([4, 4, 4, 4])],
      binds: { 'Tone=Neutral': { '': { fills: 'status/neutral' } }, 'Tone=Success': { '': { fills: 'status/success' } }, 'Tone=Danger': { '': { fills: 'status/danger' } } } },
  }));
  const r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center', '--no-a11y-bake'], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1', FIGMA_TOKEN: '' } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const c = await launchChrome(chromePath);
  try {
    const { send, on, close } = await connectCDP(c.wsUrl);
    const errors = []; on('Runtime.exceptionThrown', (p) => errors.push(p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text));
    const { sessionId } = await openPage(send, `file://${join(dir, '.design-system-engine-out/control-center/index.html')}#c-button`);
    await waitForTrue(send, sessionId, FILE_PAGE_LOADED);
    const run = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true }, sessionId)).result.value;
    const SEC = (n) => `[...document.querySelectorAll('section')].find((x) => x.querySelector('.pg-head h2')?.textContent.trim() === '${n}')`;
    const grid = async (n) => {
      assert.equal(await waitForTrue(send, sessionId, `!!(${SEC(n)})?.querySelector('[role=tab]')`, { attempts: 300 }), true, `${n}'s page`);
      // Variants is in the Playground's list (the owner's, 12 December 2026): its tab opens the list, and Variants is chosen there.
      await run(`[...(${SEC(n)}).querySelectorAll('[role=tab]')].find((t) => (t.dataset.list || '').includes('"variants"')).click(); document.querySelector('.cc-tab-menu [data-pick="variants"]').click()`);
      assert.equal(await waitForTrue(send, sessionId, `!!(${SEC(n)}).querySelector('.cc-optgrid')`, { attempts: 300 }), true, `${n}'s grid`);
      return run(`[...(${SEC(n)}).querySelectorAll('.cc-optgrid tr')].map((tr) => [...tr.cells].map((x) => x.textContent.replace(/\\s+/g, ' ').trim()).join(' | '))`);
    };
    const button = await grid('button');
    assert.deepEqual(button[0], 'Part | variant Secondary | size Large');
    // Secondary binds a border and no fill: its fill's binding is lost. Large pads more in Figma, the same in the code.
    assert.equal(button[1], 'the component | fill, border colour Binding lost | padding Code differs');
    await run(`location.hash = '#c-badge'`);
    const badge = await grid('badge');
    assert.match(badge.join('\n'), /^the component \| fill \| fill$/m, 'the code paints each tone too: nothing marked');
    // A cell chosen: the part drawn as it starts and with the option, outlined, each value with what the code does.
    await run(`location.hash = '#c-button'`);
    await waitForTrue(send, sessionId, `!!(${SEC('button')}).querySelector('.cc-optgrid [data-og]')`, { attempts: 100 });
    await run(`[...(${SEC('button')}).querySelectorAll('.cc-optgrid [data-og]')].find((b) => /padding/.test(b.textContent)).click()`);
    const detail = await run(`(() => { const d = (${SEC('button')}).querySelector('.pg-optgrid-detail'); return { hidden: d.hidden, text: d.innerText.replace(/\\s+/g, ' '), outlined: d.querySelectorAll('.pg-optgrid-part').length, stages: d.querySelectorAll('.pg-variant-stage').length }; })()`);
    assert.equal(detail.hidden, false);
    assert.equal(detail.stages, 2); assert.equal(detail.outlined, 2);
    assert.match(detail.text, /the component with size Large.*padding ?8 12 8 12 → 12 16 12 16 ?The code draws it the same\./);
    assert.deepEqual(errors, []);
    close();
  } finally { c.kill(); }
});

test('the contract carries it: the resting variant, the parts that change, each cell, and the options not drawn', async () => {
  const { generateContracts } = await import('../lib/contract-gen.mjs');
  const { readdirSync, readFileSync } = await import('node:fs');
  const dir = tempDir('option-parts-contract-');
  const put = (f, v) => writeFileSync(join(dir, f), typeof v === 'string' ? v : JSON.stringify(v));
  put('theme.css', ':root{}\n');
  put('vars.json', { color: { light: {} }, sizing: {}, typography: {} });
  put('struct.json', { components: { chip: { nodeId: '1:1', h: 24, variants: Object.fromEntries(SK.variants.map(([v]) => [v, {}])) } } });
  put('props.json', { chip: { nodeId: '1:1', properties: PROPS, annotations: [] } });
  put('figma-skeleton.snapshot.json', { chip: SK });
  const cfg = { paths: { themeCSS: 'theme.css', snapshotVars: 'vars.json', snapshotStructure: 'struct.json', compPropsSnapshot: 'props.json' }, figma: { modes: [{ name: 'Light', snapshotKey: 'light' }] } };
  const r = await generateContracts(dir, cfg, {});
  const file = readdirSync(r.outDir, { recursive: true }).find((f) => /chip\.contract\.json$/i.test(String(f)));
  const op = JSON.parse(readFileSync(join(r.outDir, String(file)), 'utf8')).optionParts;
  assert.deepEqual(op.rest, { Size: 'M', Tone: 'Soft', State: 'Default' });
  assert.deepEqual(op.notDrawn, [{ axis: 'Size', option: 'XL' }]);
  assert.ok(op.cells.some((c) => c.option === 'Disabled' && c.changes.some((x) => x.lost)));
  const schema = JSON.parse(readFileSync(r.schemaOut, 'utf8'));
  assert.ok(schema.properties.optionParts, 'the schema says it');
});
