// Every token export held to its format's own rules and read back into the tokens it came from (export-check.mjs), and
// every theme.json the engine writes checked against WordPress's own published schema, fetched for the tests
// (wp-schema.mjs). A run's own lines say what was found, file by file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fromVariables, wordpressFiles, WP_SCHEMA, WP_VERSION } from '../lib/token-exports.mjs';
import { filesFor, ALL } from '../lib/token-export-run.mjs';
import { exportFindings, dtcgFindings, findingLines, KINDS } from '../lib/export-check.mjs';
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
