// Every token export held to its format's own rules and read back into the tokens it came from (export-check.mjs), and
// every theme.json the engine writes checked against WordPress's own published schema, fetched for the tests
// (wp-schema.mjs). A run's own lines say what was found, file by file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fromVariables, wordpressFiles, exportFiles, valueNames, WP_SCHEMA, WP_VERSION } from '../lib/token-exports.mjs';
import { filesFor, ALL } from '../lib/token-export-run.mjs';
import { exportFindings, dtcgFindings, findingLines, exportFaults, KINDS } from '../lib/export-check.mjs';
import { readSchema, FETCH_COMMAND } from '../lib/wp-schema.mjs';
import { validate } from '../lib/json-schema.mjs';
import { tempDir } from './helpers.mjs';

const FIXTURES = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');
// A system with aliases, a mode per look (Light, Dark), screen widths, spacing, radii, type, motion and numbers.
const VARS = [
  { figma: 'blue/500', var: '--blue-500', type: 'colour', collection: 'Primitives', modes: ['Value'], values: ['#2b5cff'] },
  { figma: 'blue/200', var: '--blue-200', type: 'colour', collection: 'Primitives', modes: ['Value'], values: ['#88a9ff'] },
  { figma: 'brand/fill', var: '--brand-fill', type: 'colour', collection: 'Theme', modes: ['Light', 'Dark'], values: ['#2b5cff', '#88a9ff'], aliases: ['blue/500', 'blue/200'] },
  { figma: 'surface/base', var: null, type: 'colour', collection: 'Theme', modes: ['Light', 'Dark'], values: ['#ffffff', '#101010'] },
  { figma: 'spacing/gap/s', var: '--spacing-gap-s', type: 'spacing', collection: 'Size', modes: ['Value'], values: ['4px'] },
  { figma: 'corner/radius/m', var: '--corner-radius-m', type: 'radius', collection: 'Size', modes: ['Value'], values: ['8px'] },
  { figma: 'type/body/size', var: '--type-body-size', type: 'typography', collection: 'Size', modes: ['Phone', 'Desktop'], values: ['14px', '16px'] },
  { figma: 'type/family/sans', var: null, type: 'typography', collection: 'Size', modes: ['Value'], values: ['Acme Sans'] },
  { figma: 'motion/fast/duration', var: null, type: 'motion', collection: 'Motion', modes: ['Value'], values: ['200ms'] },
  { figma: 'layer/modal', var: null, type: 'number', collection: 'Size', modes: ['Value'], values: ['40'] },
];
const system = () => fromVariables(VARS, { name: 'Acme DS' }).tokens;
const filesOf = (tokens = system()) => filesFor(ALL, tokens, { name: 'Acme DS' }).files;

test('every format the engine writes reads back into the tokens it came from, nothing lost, changed or broken', () => {
  const files = filesOf();
  assert.deepEqual(files.map((f) => f.file), ['tokens.css', '_tokens.scss', 'tokens.json', 'style-dictionary.json', 'tokens-studio.json', 'wordpress/theme.json', 'wordpress/styles/dark.json']);
  assert.deepEqual(exportFindings(system(), files), []);
});

test('DTCG 2025.10: a token is read as a type it has, a reference names a token, and a value has its type\'s shape', () => {
  const tokens = { color: { $type: 'color', brand: { $value: { colorSpace: 'srgb', components: [0, 0.4, 1] } }, link: { $value: '{color.brand}' } },
    space: { s: { $type: 'dimension', $value: { value: 4, unit: 'px' } } } };
  assert.deepEqual(dtcgFindings(tokens), [], 'a group\'s type and a reference both give a token its type');
  const bad = structuredClone(tokens);
  bad.color.brand.$value = '#0066ff';
  bad.color.link.$value = '{color.nope}';
  bad.space.s.$value = '4px';
  bad.flag = { $value: true };
  assert.deepEqual(dtcgFindings(bad).map((f) => [f.kind, f.token]), [
    ['export-format', 'color.brand'], ['export-broken-ref', 'color.link'], ['export-format', 'space.s'], ['export-format', 'flag']]);
});

test('a stylesheet that holds the words of a reference, in a rule or a map, is said, and so is a token left out for one', () => {
  const at = (v, modes) => ({ $type: 'color', $value: v, ...(modes ? { $extensions: { 'com.rms.design-system-engine': { collection: 'Theme', modes } } } : {}) });
  const tokens = { Color: { 'Text Default': at('#111111'), 'text-default': at('#ff0000', { Light: '#ff0000', Dark: '#ff8888' }), action: at('{Color.text-default}') } };
  const made = filesFor(['css', 'scss'], tokens).files, says = (files) => exportFindings(tokens, files).filter((f) => f.token !== 'Color.text-default').map((f) => [f.kind, f.file, f.token]);
  assert.deepEqual(says(made), []);
  // The files as they were once written: the reference's words where its value belongs.
  const words = made.map((f) => ({ ...f, text: f.text.replace(/color-action: #ff0000/g, 'color-action: "{Color.text-default}"') }));
  assert.deepEqual(says(words).filter(([kind]) => kind === 'export-broken-ref'), [['export-broken-ref', 'tokens.css', '--color-action'], ['export-broken-ref', '_tokens.scss', '$color-action'], ['export-broken-ref', '_tokens.scss', 'color-action']]);
  assert.ok(!says(words).some(([kind, file]) => kind === 'export-lost' && file === 'tokens.css'), 'the braces in the words hide no other token of the file');
  // A mode's value lost or changed, in the block and in the map.
  const other = made.map((f) => ({ ...f, text: f.text.replace(/#ff8888/g, '#123456') }));
  assert.deepEqual(says(other), [['export-changed', 'tokens.css', 'Color.action'], ['export-changed', '_tokens.scss', 'Color.action']]);
  tokens.Color.lost = at('{Color.gone}');
  const left = exportFindings(tokens, filesFor(['css', 'scss'], tokens).files).filter((f) => f.token === 'Color.lost');
  assert.deepEqual(left.map((f) => [f.kind, f.says]), Array(2).fill(['export-broken-ref', 'has no variable: it refers to {Color.gone}, which is no token of the file']));
});

test('a colour in a newer space is written as one a browser reads, and one that is not is said', () => {
  const tokens = { color: { $type: 'color', brand: { $value: { colorSpace: 'oklch', components: [0.6, 0.2, 40] } }, sky: { $value: { colorSpace: 'hsl', components: [210, 50, 'none'], alpha: 0.5 } } } };
  const files = filesFor(['css', 'scss'], tokens, { name: 'Acme DS' }).files;
  assert.match(files[0].text, /--color-brand: oklch\(0\.6 0\.2 40\);/);
  assert.match(files[0].text, /--color-sky: hsl\(210 50% none \/ 0\.5\);/);
  assert.deepEqual(exportFindings(tokens, files), []);
  tokens.color.brand.$value.colorSpace = 'made-up';
  const bad = exportFindings(tokens, filesFor(['css', 'scss'], tokens, { name: 'Acme DS' }).files);
  assert.deepEqual(bad.map((f) => [f.kind, f.token]), [['export-format', 'color.brand'], ['export-format', 'color.brand']]);
  assert.match(bad[0].says, /no browser reads as a colour/);
});

test(`every theme.json the engine writes is one WordPress ${WP_VERSION}'s own schema accepts`, async () => {
  const schema = readSchema();
  assert.ok(schema, `WordPress ${WP_VERSION}'s theme.json schema is not fetched: run ${FETCH_COMMAND}`);
  const docs = [];
  const wp = wordpressFiles(system(), { name: 'Acme DS' });
  docs.push(['the export', wp.theme], ...wp.variations.map((v) => [`the export's ${v.file}`, v.theme]));
  // The contracts' WordPress view, of the demo system and of a system built from Figma alone (its button styled).
  const { generateContracts } = await import('../lib/contract-gen.mjs');
  for (const fixture of ['demo-ds', 'tidepool-figma']) {
    const dir = tempDir('wp-schema-');
    cpSync(join(FIXTURES, fixture), dir, { recursive: true });
    const cfg = JSON.parse(readFileSync(join(dir, 'ds-config.json'), 'utf8'));
    await generateContracts(dir, cfg, {});
    const out = join(dir, 'contracts', 'wordpress');
    const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
    for (const f of walk(out).filter((f) => f.endsWith('.json'))) docs.push([`${fixture}'s ${relative(out, f)}`, JSON.parse(readFileSync(f, 'utf8'))]);
  }
  assert.ok(docs.length >= 4, `theme.json files checked: ${docs.map(([n]) => n).join(', ')}`);
  for (const [name, doc] of docs) {
    assert.equal(doc.$schema, WP_SCHEMA, `${name} names WordPress ${WP_VERSION}'s schema`);
    const r = validate(schema, doc);
    assert.deepEqual(r.unknown, [], 'the validator knows every keyword the schema uses');
    assert.ok(r.valid, `${name}: ${r.errors.slice(0, 4).map((e) => `${e.at} ${e.message}`).join(' | ')}`);
  }
  // And the schema refuses what WordPress would: the check is not passing everything.
  const bad = structuredClone(wp.theme);
  bad.settings.custom = { flag: true };
  assert.equal(validate(schema, bad).valid, false);
});

test('a Figma boolean, which DTCG 2025.10 has no type for, is kept under $extensions in tokens.json, and every other format still carries it', async () => {
  const { dtcgFile } = await import('../lib/token-exports.mjs');
  const vars = [...VARS, { figma: 'card/shadow/display', var: null, type: 'boolean', collection: 'Theme', modes: ['Light', 'Dark'], values: ['true', 'false'] }];
  const { tokens } = fromVariables(vars, { name: 'Acme DS' });
  const made = filesFor(ALL, tokens, { name: 'Acme DS' });
  const dtcg = JSON.parse(made.files.find((f) => f.file === 'tokens.json').text);
  assert.equal(dtcg.card, undefined, 'no group is left holding nothing');
  assert.deepEqual(dtcg.$extensions['com.rms.design-system-engine'].booleans, { 'card.shadow.display': { value: true, collection: 'Theme', modes: { Light: true, Dark: false } } });
  assert.deepEqual(exportFindings(tokens, made.files), [], 'the file stays one a strict DTCG tool reads, and nothing else lost it');
  assert.ok(made.lines.some((l) => /1 boolean variable is kept under \$extensions in tokens\.json, since DTCG 2025\.10 has no type for them: card\.shadow\.display/.test(l)));
  assert.equal(tokens.card.shadow.display.$value, true, 'the dictionary itself is not changed');
  assert.ok(made.files.find((f) => f.file === 'tokens.css').text.includes('--card-shadow-display: true;'));
  assert.deepEqual(dtcgFile({ a: { $type: 'number', $value: 1 } }).kept, [], 'a typed token stays where it is');
});

const row = (figma, values, o = {}) => ({ figma, var: null, type: 'colour', collection: 'Look', modes: values.length > 1 ? ['Light', 'Dark'] : ['Value'], values, ...o });
const kindsOf = (vars, spoil = () => {}) => { const out = exportFiles(vars, { name: 'Acme' }); spoil(out); const { faults, notes } = exportFaults(vars, out, { name: 'Acme' }); return { faults, notes, kinds: [...new Set(faults.map((f) => f.kind))] }; };

test('a group named value keeps its tokens in Style Dictionary and Tokens Studio, which read that word as a token\'s own value', () => {
  const vars = [row('input/value/filled', ['#2b5cff', '#88a9ff']), row('input/edge', ['#2b5cff', '#88a9ff'], { aliases: ['input/value/filled', 'input/value/filled'] }), row('input/label', ['#111111'])];
  const out = exportFiles(vars);
  assert.equal(out.styleDictionary.input.value, undefined);
  assert.equal(out.styleDictionary.input.Value.filled.value, '#2b5cff');
  assert.equal(out.styleDictionary.input.edge.value, '{input.Value.filled}', 'a reference to it follows');
  assert.equal(out.tokensStudio['Look/Dark'].input.Value.filled.value, '#88a9ff');
  assert.match(out.valueNote, /named value is written Value here/);
  assert.ok(out.dtcg.input.value.filled.$value, 'the other files keep the name');
  assert.match(out.css, /--input-value-filled: #2b5cff;/);
  assert.deepEqual(kindsOf(vars), { faults: [], notes: [], kinds: [] });
  assert.equal(valueNames(fromVariables(VARS).tokens), null, 'nothing is said where no name needs it');
  assert.equal(exportFiles(VARS).valueNote, undefined);
  const both = [...vars, row('input/Value/filled', ['#ff0000'])];
  assert.equal(valueNames(fromVariables(both).tokens).to, 'VALUE', 'never over a group of that name already there');
  assert.deepEqual(kindsOf(both).faults, []);
});

test('the control center\'s downloads: a value lost, changed or that is none is a fault, whatever the format', () => {
  assert.deepEqual(kindsOf(VARS), { faults: [], notes: [], kinds: [] });
  const first = (o) => Object.entries(o).find(([k]) => !k.startsWith('$'))[1];
  const planted = {
    css: (o) => { o.css = o.css.replace('--blue-500: #2b5cff', '--blue-500: #NaNNaNNaN'); },
    scss: (o) => { o.scss = o.scss.replace('$blue-500: #2b5cff', '$blue-500: undefinedpx'); },
    dtcg: (o) => { o.dtcg.spacing.gap.s.$value.value = NaN; },
    styleDictionary: (o) => { o.styleDictionary.spacing.gap.s.value = String({}); },
    tokensStudio: (o) => { first(o.tokensStudio).blue[500].value = 'rgb(NaN, 0, 0)'; },
    wordpress: (o) => { o.wordpress.settings.color.palette[0].color = '#NaNNaNNaN'; },
  };
  for (const [format, spoil] of Object.entries(planted)) {
    const r = kindsOf(VARS, spoil);
    assert.ok(r.kinds.includes('export-unread'), `${format}: ${JSON.stringify(r.faults)}`);
    assert.equal(new Set(r.faults.map((f) => f.file)).size, 1, `${format}: named for its own file only`);
  }
  assert.deepEqual(kindsOf(VARS, (o) => { o.css = o.css.replace('--blue-500: #2b5cff', '--blue-500: #2b5cfe'); }).kinds, ['export-changed']);
  assert.deepEqual(kindsOf(VARS, (o) => { delete o.styleDictionary.spacing; }).kinds, ['export-lost']);
  const odd = kindsOf([row('space/s', ['0 Infinitypx'], { type: 'spacing' })]);
  assert.equal(new Set(odd.faults.map((f) => f.file)).size, 6, 'one no reader of values knows is named in every file, quoted or not');
  // The list the page shows says one value, and the files were made from another.
  const other = structuredClone(VARS); other[0].values = ['#2b5cfe'];
  const stale = exportFaults(other, exportFiles(VARS), {});
  assert.ok(stale.faults.some((f) => f.kind === 'export-changed'), JSON.stringify(stale));
});

test('what a system\'s own names and values have no place for is a note, never a fault', () => {
  const cases = { 'references in a loop': [row('a/x', ['#fff'], { aliases: ['a/y'] }), row('a/y', ['#fff'], { aliases: ['a/x'] })],
    'a code variable no file holds': [row('c/far', ['var(--elsewhere)'])] };
  for (const [name, vars] of Object.entries(cases)) { const r = kindsOf(vars); assert.deepEqual(r.faults, [], name); assert.ok(r.notes.length, name); }
  // Two names that come out as one, a token no value was read for, and a text that only says the word: said elsewhere, or nothing to say.
  assert.deepEqual(kindsOf([row('Text Default', ['#ffffff']), row('text-default', ['#000000'])]).faults, []);
  assert.deepEqual(kindsOf([row('a/x', ['#NaNNaNNaN', '#ffffff']), row('a/y', ['undefined'])]).faults, []);
  assert.deepEqual(kindsOf([row('label/none', ['Nothing undefined here'], { type: 'text' })]).faults, []);
  // A value read as another writing of the same: a number with no unit, a percentage, an easing, a colour in capitals.
  assert.deepEqual(kindsOf([row('space/s', [8], { type: 'spacing' }), row('veil/opacity', ['88%'], { type: 'opacity' }), row('move/ease', ['cubic-bezier(0.2, 0, 0, 1)'], { type: 'motion' }), row('c/up', ['#FFF']), row('c/clear', ['transparent']), row('c/fn', ['rgba(0, 0, 0, 0.5)']), row('on', ['true'], { type: 'boolean' })]).faults, []);
  // A reference to a token whose modes are another collection's: which one applies is the page's choice, so nothing is held against it.
  assert.deepEqual(kindsOf([row('screen/gap', ['8px', '16px'], { type: 'spacing', modes: ['Phone', 'Desktop'], collection: 'Screen' }), row('card/gap', ['16px'], { type: 'spacing', aliases: ['screen/gap'] })]).faults, []);
});

test('a name, a unit and a colour a format has no place for as they are are written so that every file holds', () => {
  const clean = { faults: [], notes: [], kinds: [] };
  const vars = [row('space/1.5', ['6px'], { type: 'spacing' }), row('space/.5', ['2px'], { type: 'spacing' }), row('gap/s', ['6px'], { type: 'spacing', aliases: ['space/1.5'] }), row('$own/{x}', ['#ffffff']), row('q/y', ['#ffffff'], { aliases: ['$own/{x}'] })];
  const out = exportFiles(vars);
  assert.deepEqual(kindsOf(vars), clean);
  assert.equal(out.dtcg.gap.s.$value, '{space.1-5}', 'a dot in a name is a dash, as in every stylesheet');
  assert.match(out.css, /--space-1-5: 6px;/); assert.match(out.css, /--gap-s: var\(--space-1-5\);/); assert.match(out.css, /--space-0-5: 2px;/);
  assert.equal(out.dtcg.own.x.$value.hex, '#ffffff', 'a $ in front is no longer a token lost in silence');
  assert.deepEqual(out.dropped, []);

  // A size in another unit, a percentage and a text have no DTCG type: under $extensions, and a token that points at one holds the value.
  const odd = [row('line/body', ['150%', '160%'], { type: 'typography' }), row('line/alias', ['150%', '160%'], { type: 'typography', aliases: ['line/body', 'line/body'] }), row('space/em', ['1.5em'], { type: 'spacing' }), row('label/family', ['Acme Sans'], { type: 'text', aliases: ['label/x'] }), row('label/x', ['Acme Sans'], { type: 'text' })];
  const o = exportFiles(odd), held = o.dtcg.$extensions['com.rms.design-system-engine'].untyped;
  assert.deepEqual(kindsOf(odd), clean);
  assert.deepEqual(Object.keys(held).sort(), ['label.x', 'line.alias', 'line.body', 'space.em']);
  assert.deepEqual(held['line.alias'], { value: '150%', collection: 'Look', modes: { Light: '150%', Dark: '160%' } });
  assert.equal(o.dtcg.label.family.$value, 'Acme Sans', 'one with a type of its own takes the value');

  assert.match(o.css, /--line-body: "?150%"?;/, 'every other file carries it as it did');

  // A colour written in another space keeps its own numbers.
  const colours = [row('c/a', ['oklch(70% 0.1 200 / 50%)']), row('c/b', ['hsl(200, 50%, 40%)']), row('c/c', ['color(display-p3 1 0.2 0)']), row('c/d', ['rebeccapurple'])];
  const c = exportFiles(colours).dtcg.c;
  assert.deepEqual(kindsOf(colours), clean);
  assert.deepEqual(c.a.$value, { colorSpace: 'oklch', components: [0.7, 0.1, 200], alpha: 0.5 });
  assert.deepEqual(c.b.$value, { colorSpace: 'hsl', components: [200, 50, 40] });
  assert.deepEqual(c.c.$value, { colorSpace: 'display-p3', components: [1, 0.2, 0] });
  assert.equal(c.d.$value.hex, '#663399');
});
