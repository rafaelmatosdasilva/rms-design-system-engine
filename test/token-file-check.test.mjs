// A team's own token files held to the W3C token format, DTCG 2025.10 (token-file-check.mjs): each finding with its
// file, its line and the section it breaks, the files read together, and the engine's own tokens.json run through the
// same check as a test of its writer.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { readJsonLines, tokenFileFindings, tokenFilesOf, tokenFileCheck, tokenFileLines, TOKEN_FILE_KINDS } from '../lib/token-file-check.mjs';
import { fromVariables } from '../lib/token-exports.mjs';
import { filesFor, ALL } from '../lib/token-export-run.mjs';
import { tempDir } from './helpers.mjs';

const kinds = (list) => list.map((f) => [f.kind, f.token, f.line]);

test('the JSON is read as JSON.parse reads it, with the line of every name and each name written twice', () => {
  const text = '{\n  "a": {\n    "b": 1,\n    "b": 2\n  },\n  "c": [1, {"d": "x\\"y"}]\n}\n';
  const r = readJsonLines(text);
  assert.deepEqual(r.value, JSON.parse(text));
  assert.equal(r.lineOf(['a']), 2);
  assert.equal(r.lineOf(['a', 'b']), 4);
  assert.equal(r.lineOf(['a', 'b', 'nothing']), 4, 'a path with no name of its own takes the nearest above it');
  assert.deepEqual(r.twice, [{ path: ['a', 'b'], line: 4 }]);
  assert.equal(readJsonLines('{\n"a": [1, }').line, 2);
  assert.ok(readJsonLines('{"a": 1} x').error);
});

test('a clean file gives nothing: a group\'s type, a reference, a deprecation that names its way across, $root and $extends', () => {
  const file = { file: 'core.tokens.json', text: JSON.stringify({
    color: { $type: 'color', $description: 'Colours',
      brand: { $value: { colorSpace: 'srgb', components: [0, 0.4, 1], hex: '#0066ff' } },
      link: { $value: '{color.brand}' },
      old: { $value: '{color.brand}', $deprecated: 'use {color.link}' },
      accent: { $root: { $value: { colorSpace: 'oklch', components: [0.7, 0.1, 'none'], alpha: 0.5 } } } },
    space: { $type: 'dimension', s: { $value: { value: 4, unit: 'px' } }, m: { $value: { value: 0.5, unit: 'rem' } } },
    weight: { $type: 'fontWeight', bold: { $value: 700 }, book: { $value: 'book' } },
    motion: { fast: { $type: 'duration', $value: { value: 120, unit: 'ms' } }, ease: { $type: 'cubicBezier', $value: [0.4, -1, 0.2, 2] } },
    border: { $type: 'border', thin: { $value: { color: '{color.brand}', width: '{space.s}', style: 'solid' } } },
    shadow: { $type: 'shadow', low: { $value: [{ color: '{color.brand}', offsetX: '{space.s}', offsetY: '{space.s}', blur: { value: 2, unit: 'px' }, spread: { value: 0, unit: 'px' } }] } },
    text: { $type: 'typography', body: { $value: { fontFamily: ['Acme Sans', 'sans-serif'], fontSize: '{space.m}', fontWeight: '{weight.book}', letterSpacing: { value: 0, unit: 'px' }, lineHeight: 1.5 } } },
    fade: { $type: 'gradient', a: { $value: [{ color: '{color.brand}', position: 0 }, { color: '{color.link}', position: 1 }] } },
    dashed: { $type: 'strokeStyle', a: { $value: { dashArray: [{ value: 2, unit: 'px' }], lineCap: 'round' } } },
    brand2: { $extends: '{color}' },
  }, null, 2) };
  assert.deepEqual(tokenFileFindings([file]), []);
});

// One file of tokens, and what is said about it: [kind, token, section without the version].
const px = (value) => ({ value, unit: 'px' });
const RED = { colorSpace: 'srgb', components: [1, 0, 0] };
const said = (tree) => tokenFileFindings([{ file: 'x.tokens.json', text: JSON.stringify(tree, null, 2) }]).map((f) => [f.kind, f.token, f.section.replace('DTCG 2025.10 ', '')]);

test('what a group inherits is resolved before anything is judged: tokens, types, chains, nested groups and every way to write it', () => {
  const base = { base: { $type: 'dimension', s: { $value: px(4) }, inner: { m: { $value: px(8) } } } };
  assert.deepEqual(said({ ...base, big: { $extends: '{base}', l: { $value: px(16) } }, use: { a: { $value: '{big.s}' }, b: { $value: '{big.inner.m}' }, c: { $value: '{big.l}' } } }), []);
  assert.deepEqual(said({ ...base, big: { $extends: '{base}' }, huge: { $extends: '{big}', xl: { $value: px(32) } }, use: { a: { $value: '{huge.inner.m}' } } }), [], 'a chain');
  assert.deepEqual(said({ ...base, part: { $extends: '{base.inner}', n: { $value: '{part.m}' } } }), [], 'a group inside another');
  for (const $extends of ['#/base', { $ref: '#/base' }]) assert.deepEqual(said({ ...base, big: { $extends }, use: { $value: '{big.s}' } }), [], JSON.stringify($extends));
  assert.deepEqual(said({ ...base, big: { $ref: '#/base', l: { $value: px(16) } }, use: { $value: '{big.s}' } }), [], '$ref on a group is the same as $extends');
  // A local token wins over the inherited one, and what is not there is still said.
  assert.deepEqual(said({ ...base, big: { $extends: '{base}', s: { $type: 'color', $value: RED } }, line: { $type: 'border', $value: { color: '{big.s}', width: '{base.s}', style: 'solid' } } }), []);
  assert.deepEqual(said({ ...base, big: { $extends: '{base}' }, use: { $value: '{big.nope}' } }), [['token-file-ref', 'use.$value', '7.4.5']]);
  // Across two files, each holding a part of the group.
  assert.deepEqual(tokenFileFindings([{ file: 'a.tokens.json', text: JSON.stringify({ big: { x: { $type: 'number', $value: 1 } } }) },
    { file: 'b.tokens.json', text: JSON.stringify({ ...base, big: { $extends: '{base}' }, use: { $value: '{big.s}' } }) }]), []);
});

test('groups that lead back to themselves are said, on the groups in the loop alone', () => {
  const t = { x: { $type: 'number', $value: 1 } };
  const loop = (token) => ['token-file-ref', `${token}.$extends`, '6.4.4'];
  assert.deepEqual(said({ a: { $extends: '{b}', ...t }, b: { $extends: '{a}' }, c: { $extends: '{a}' } }), [loop('a'), loop('b')]);
  assert.deepEqual(said({ a: { $extends: '{b}' }, b: { $extends: '{c}' }, c: { $extends: '{a}' } }), [loop('a'), loop('b'), loop('c')]);
  assert.deepEqual(said({ a: { ...t, inner: { $extends: '{a}' } } }), [loop('a.inner')], 'a group that extends the one around it');
  assert.deepEqual(said({ a: { $extends: '{a}', ...t } }), [loop('a')]);
  assert.deepEqual(said({ a: { $extends: '{a.inner}', inner: { ...t } }, use: { $value: '{a.x}' } }), [], 'one that extends its own part has an end');
  assert.deepEqual(said({ a: { $extends: '{gone}' } }), [['token-file-ref', 'a.$extends', '6.4']]);
});

test('a reference inside a composite value is followed: missing, of another type, looping or written wrongly', () => {
  const tokens = { red: { $type: 'color', $value: RED }, thin: { $type: 'dimension', $value: px(1) }, half: { $type: 'number', $value: 0.5 }, l1: { $type: 'color', $value: '{l2}' }, l2: { $type: 'color', $value: '{l1}' } };
  const border = (over) => said({ ...tokens, line: { $type: 'border', $value: { color: '{red}', width: '{thin}', style: 'solid', ...over } } }).filter(([, token]) => token.startsWith('line'));
  assert.deepEqual(border({}), []);
  assert.deepEqual(border({ color: '{gone}' }), [['token-file-ref', 'line.$value.color', '7.4.5']]);
  assert.deepEqual(border({ color: '{thin}' }), [['token-file-type', 'line.$value.color', '7.4.5']]);
  assert.deepEqual(border({ color: '{l1}' }), [['token-file-ref', 'line.$value.color', '7.2.3']]);
  assert.deepEqual(border({ width: { $ref: '#/red/$value' } }), [['token-file-type', 'line.$value.width', '7.4.5']]);
  const of = ($type, $value) => said({ ...tokens, one: { $type, $value } }).filter(([, token]) => token.startsWith('one'));
  const shade = { color: '{red}', offsetX: px(0), offsetY: '{thin}', blur: px(2), spread: px(0) };
  assert.deepEqual(of('shadow', [shade, { ...shade, blur: '{gone}' }]), [['token-file-ref', 'one.$value.1.blur', '7.4.5']]);
  assert.deepEqual(of('gradient', [{ color: '{red}', position: '{half}' }, { color: '{gone}', position: 1 }]), [['token-file-ref', 'one.$value.1.color', '7.4.5']]);
  assert.deepEqual(of('strokeStyle', { dashArray: ['{thin}', '{red}'], lineCap: 'round' }), [['token-file-type', 'one.$value.dashArray.1', '7.4.5']]);
  assert.deepEqual(of('fontFamily', '{font.body'), [['token-file-ref', 'one.$value', '7.4.5']], 'an unclosed brace is no font');
  assert.deepEqual(of('fontFamily', ['Acme Sans', '{font.body']), [['token-file-ref', 'one.$value.1', '7.4.5']]);
});

test('$ref as the format allows it: a token of its own, one number or word of a value, and a whole value held to its type', () => {
  const base = { blue: { $type: 'color', $value: { colorSpace: 'srgb', components: [0.2, 0.4, 0.9] } }, gap: { $type: 'dimension', $value: px(16) } };
  assert.deepEqual(said({ ...base, alias: { $ref: '#/blue' }, whole: { $ref: '#/blue/$value' }, red: { $ref: '#/blue/$value/components/0', $type: 'number' }, use: { $value: '{alias}' } }), []);
  assert.deepEqual(said({ ...base, mix: { $type: 'color', $value: { colorSpace: 'srgb', components: [{ $ref: '#/blue/$value/components/0' }, 0, 0.7] } },
    small: { $type: 'dimension', $value: { value: { $ref: '#/gap/$value/value' }, unit: 'rem' } } }), []);
  assert.deepEqual(said({ ...base, wrong: { $type: 'dimension', $value: { $ref: '#/blue/$value' } } }), [['token-file-type', 'wrong', '7.4.5']]);
  assert.deepEqual(said({ a: { $type: 'number', $value: { $ref: '#/b/$value' } }, b: { $type: 'number', $value: { $ref: '#/a/$value' } } }).map(([, , s]) => s), ['7.2.3', '7.2.3']);
  assert.deepEqual(said({ a: { $ref: '#/gone' } }), [['token-file-ref', 'a.$ref', '6.4']]);
  // A token takes the type of the one it refers to before its group's (5.2.2).
  assert.deepEqual(said({ ...base, size: { $type: 'dimension', tint: { $value: '{blue}' } }, line: { $type: 'border', $value: { color: '{size.tint}', width: '{gap}', style: 'solid' } } }), []);
});

test('advice, never a fault: two names that differ only by their capitals, and a colour outside sRGB with no fallback', () => {
  const files = [{ file: 'x.tokens.json', text: JSON.stringify({ size: { $type: 'number', big: { $value: 1 }, BIG: { $value: 2 } }, Size: { small: { $type: 'number', $value: 1 } },
    neon: { $type: 'color', a: { $value: { colorSpace: 'display-p3', components: [0, 1, 0] } }, b: { $value: { colorSpace: 'display-p3', components: [0, 1, 0], hex: '#00ff00' } }, c: { $value: { colorSpace: 'display-p3', components: [0.5, 0.5, 0.5] } } } }) }];
  assert.deepEqual(tokenFileFindings(files).map((f) => [f.kind, f.level, f.token]).sort(), [['token-file-name', 'warning', 'size.BIG'], ['token-file-shape', 'warning', 'neon.a.$value']]);
});

test('each rule of the format is found, with its file, its line and its section', () => {
  const a = { file: 'tokens/core.tokens.json', text: `{
  "color": {
    "$type": "color",
    "brand": { "$value": "#0a84ff" },
    "ok": { "$value": { "colorSpace": "srgb", "components": [0, 0.5, 1] } },
    "size": { "$value": "{color.ok}", "$type": "dimension" },
    "gone": { "$value": "{color.nope}" },
    "loopA": { "$value": "{color.loopB}" },
    "loopB": { "$value": "{color.loopA}" },
    "old": { "$value": "{color.ok}", "$deprecated": true },
    "both": { "$value": "{color.ok}", "child": { "$value": "{color.ok}" } },
    "ok": { "$value": { "colorSpace": "srgb", "components": [0, 0.5, 1] } },
    "far": { "$value": { "colorSpace": "srgb", "components": [0, 0, 0], "x": { "$ref": "#/nothing" } } }
  },
  "space": { "$bogus": 1, "m": { "$type": "dimension", "$value": { "value": 8, "unit": "em" } } },
  "a.b": { "$type": "number", "$value": 1 },
  "untyped": { "$value": 3 },
  "weird": { "$type": "colour", "$value": 1 },
  "g": { "$root": 4, "$extends": "{color.ok}" }
}` };
  const b = { file: 'tokens/more.tokens.json', text: '{\n  "space": {\n    "m": { "deep": { "$type": "number", "$value": 1 } }\n  }\n}' };
  const found = tokenFileFindings([a, b]);
  const at = (kind, token) => found.find((f) => f.kind === kind && f.token === token);
  assert.deepEqual(at('token-file-shape', 'color.brand.$value') && [at('token-file-shape', 'color.brand.$value').line, at('token-file-shape', 'color.brand.$value').section], [4, 'DTCG 2025.10 Color module 4.1']);
  assert.match(at('token-file-type', 'color.size').says, /says it is a dimension, but the token it refers to, \{color\.ok\}, is a color/);
  assert.equal(at('token-file-type', 'color.size').section, 'DTCG 2025.10 7.4.5');
  assert.equal(at('token-file-ref', 'color.gone.$value').line, 7);
  assert.equal(at('token-file-ref', 'color.loopA.$value').section, 'DTCG 2025.10 7.2.3');
  assert.equal(at('token-file-retired', 'color.old.$deprecated').level, 'warning');
  assert.equal(at('token-file-clash', 'color.both').section, 'DTCG 2025.10 6.1');
  assert.equal(at('token-file-clash', 'color.ok').section, 'RFC 8259 4');
  assert.equal(at('token-file-ref', 'color.far.$value.x').section, 'DTCG 2025.10 7.1.2');
  assert.equal(at('token-file-property', 'space.$bogus').section, 'DTCG 2025.10 6.3');
  assert.equal(at('token-file-shape', 'space.m.$value').section, 'DTCG 2025.10 8.2');
  assert.equal(at('token-file-name', 'a.b').section, 'DTCG 2025.10 5.1.1');
  assert.equal(at('token-file-type', 'untyped').section, 'DTCG 2025.10 5.2.2');
  assert.match(at('token-file-type', 'weird.$type').says, /"colour" is none the format defines/);
  assert.equal(at('token-file-property', 'g.$root').section, 'DTCG 2025.10 6.2');
  assert.match(at('token-file-property', 'g.$extends').says, /a token, where only a group can be extended/);
  // The same path a token in one file and a group in the other: said once, in the file read second.
  const clash = found.filter((f) => f.kind === 'token-file-clash' && f.token === 'space.m');
  assert.deepEqual(clash.map((f) => [f.file, f.line]), [['tokens/more.tokens.json', 3]]);
  assert.ok(found.every((f) => TOKEN_FILE_KINDS.includes(f.kind) && f.file && f.line >= 1 && !f.says.includes(';')));
  assert.ok(found.every((f) => f.level === (f.kind === 'token-file-retired' ? 'warning' : 'error')));
  // Every kind is found by this file.
  assert.deepEqual([...new Set(found.map((f) => f.kind))].sort(), [...TOKEN_FILE_KINDS].sort());
});

test('a file JSON cannot read is said with its line, and a reference into another file resolves', () => {
  assert.deepEqual(kinds(tokenFileFindings([{ file: 'x.tokens.json', text: '{\n  "a": 1,\n}' }])), [['token-file-clash', null, 3]]);
  const one = { file: 'a.tokens.json', text: '{ "base": { "$type": "color", "blue": { "$value": { "colorSpace": "srgb", "components": [0, 0, 1] } } } }' };
  const two = { file: 'b.tokens.json', text: '{ "brand": { "fill": { "$value": "{base.blue}" } } }' };
  assert.deepEqual(tokenFileFindings([one, two]), []);
  assert.deepEqual(kinds(tokenFileFindings([two])), [['token-file-ref', 'brand.fill.$value', 1]]);
});

test('the engine\'s own tokens.json passes the same check: a test of its writer', () => {
  const VARS = [
    { figma: 'blue/500', var: '--blue-500', type: 'colour', collection: 'Primitives', modes: ['Value'], values: ['#2b5cff'] },
    { figma: 'brand/fill', var: '--brand-fill', type: 'colour', collection: 'Theme', modes: ['Light', 'Dark'], values: ['#2b5cff', '#88a9ff80'], aliases: ['blue/500', null] },
    { figma: 'spacing/gap/s', var: '--spacing-gap-s', type: 'spacing', collection: 'Size', modes: ['Value'], values: ['4px'] },
    { figma: 'type/body/size', var: '--type-body-size', type: 'typography', collection: 'Size', modes: ['Phone', 'Desktop'], values: ['14px', '1rem'] },
    { figma: 'type/family/sans', var: null, type: 'typography', collection: 'Size', modes: ['Value'], values: ['Acme Sans'] },
    { figma: 'motion/fast/duration', var: null, type: 'motion', collection: 'Motion', modes: ['Value'], values: ['200ms'] },
    { figma: 'layer/modal', var: null, type: 'number', collection: 'Size', modes: ['Value'], values: ['40'] },
  ];
  const tokens = fromVariables(VARS, { name: 'Acme DS' }).tokens;
  const json = filesFor(ALL, tokens, { name: 'Acme DS' }).files.find((f) => f.file === 'tokens.json');
  assert.deepEqual(tokenFileFindings([json]), []);
});

test('the code side\'s token files are found by name and by folder, never the engine\'s own, and a run says them', () => {
  const root = tempDir('token-files-');
  mkdirSync(join(root, 'src', 'design-tokens'), { recursive: true });
  mkdirSync(join(root, 'contracts'), { recursive: true });
  mkdirSync(join(root, 'node_modules', 'x'), { recursive: true });
  writeFileSync(join(root, 'src', 'brand.tokens'), '{ "a": { "$type": "number", "$value": "1" } }');
  writeFileSync(join(root, 'src', 'design-tokens', 'core.json'), '{ "b": { "$type": "number", "$value": 2 } }');
  writeFileSync(join(root, 'src', 'design-tokens', 'notes.json'), '{ "title": "not tokens" }');
  writeFileSync(join(root, 'contracts', 'tokens.json'), '{ "c": { "$value": 1 } }');
  writeFileSync(join(root, 'node_modules', 'x', 'y.tokens.json'), '{}');
  assert.deepEqual(tokenFilesOf(root, {}).map((f) => f.file), ['src/brand.tokens', 'src/design-tokens/core.json']);
  assert.deepEqual(tokenFilesOf(root, { paths: { tokenFiles: ['src/design-tokens/core.json'] } }).map((f) => f.file), ['src/design-tokens/core.json']);
  const r = tokenFileCheck(root, {});
  assert.equal(r.errors, 1);
  const lines = tokenFileLines(r);
  assert.match(lines[0], /W3C token format \(DTCG 2025\.10\): 1 error, 0 warnings in 1 of 2 files/);
  assert.match(lines[2], /✗ line 1, a\.\$value a number token holds a JSON number \(it holds "1"\) \(DTCG 2025\.10 8\.7\)/);
  assert.match(tokenFileLines({ files: ['a.tokens'], findings: [], errors: 0, warnings: 0 })[0], /The token file follows/);
  assert.deepEqual(tokenFileLines({ files: [], findings: [] }), []);
});
