// The style-dictionary.json the tokens export writes, built by Style Dictionary itself (test/.style-dictionary-tools,
// pinned): it takes the file, resolves every reference, and gives each token the value the engine's dictionary holds.
// The engine's own rules for the format (export-check.mjs) are a reading of it; only the tool says what it accepts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { fromVariables, styleDictionary, leaves, resolveValue } from '../lib/token-exports.mjs';
import { tokenText } from '../lib/dtcg.mjs';
import { slashed } from '../lib/shown-path.mjs';
import { tempDir } from './helpers.mjs';

const TOOL = join(dirname(fileURLToPath(import.meta.url)), '.style-dictionary-tools', 'node_modules', 'style-dictionary', 'package.json');
const skip = !existsSync(TOOL) && 'no Style Dictionary (node test/tools.mjs style-dictionary)';

const VARS = [
  { figma: 'blue/500', var: '--blue-500', type: 'colour', collection: 'Primitives', modes: ['Value'], values: ['#2b5cff'] },
  { figma: 'brand/fill', var: '--brand-fill', type: 'colour', collection: 'Theme', modes: ['Light', 'Dark'], values: ['#2b5cff', '#88a9ff'], aliases: ['blue/500', null] },
  { figma: 'surface/base', var: null, type: 'colour', collection: 'Theme', modes: ['Light', 'Dark'], values: ['#ffffff', '#101010'] },
  { figma: 'spacing/gap/s', var: '--spacing-gap-s', type: 'spacing', collection: 'Size', modes: ['Value'], values: ['4px'] },
  { figma: 'corner/radius/m', var: '--corner-radius-m', type: 'radius', collection: 'Size', modes: ['Value'], values: ['8px'] },
  { figma: 'type/family/sans', var: null, type: 'typography', collection: 'Size', modes: ['Value'], values: ['Acme Sans'] },
  { figma: 'motion/fast/duration', var: null, type: 'motion', collection: 'Motion', modes: ['Value'], values: ['200ms'] },
  { figma: 'input/value/filled', var: null, type: 'colour', collection: 'Theme', modes: ['Light', 'Dark'], values: ['#2b5cff', '#88a9ff'], aliases: ['brand/fill', 'brand/fill'] },
  { figma: 'input/edge', var: null, type: 'colour', collection: 'Theme', modes: ['Light', 'Dark'], values: ['#2b5cff', '#88a9ff'], aliases: ['input/value/filled', 'input/value/filled'] },
  { figma: 'layer/modal', var: null, type: 'number', collection: 'Size', modes: ['Value'], values: ['40'] },
];

// Style Dictionary's own build of a file, to CSS variables: its kebab names, every value as the file gives it, each
// reference resolved by the tool. Its `source` is a glob, where a backslash escapes the character after it, so a Windows
// path goes in with forward slashes. With backslashes it finds no file since minimatch 11.0.23, and the build comes out
// empty with no error. → Map(--name → value)
async function build(file) {
  const { default: StyleDictionary } = await import(pathToFileURL(join(dirname(TOOL), 'lib', 'StyleDictionary.js')).href);
  const out = tempDir('sd-build-');
  const sd = new StyleDictionary({ source: [slashed(file)], log: { verbosity: 'silent', warnings: 'error' },
    platforms: { css: { transforms: ['name/kebab'], buildPath: `${out}/`, files: [{ destination: 'tokens.css', format: 'css/variables' }] } } });
  await sd.buildAllPlatforms();
  const css = readFileSync(join(out, 'tokens.css'), 'utf8');
  return new Map([...css.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
}

test('Style Dictionary builds the export, and every token comes out with the value the dictionary holds', { skip }, async () => {
  const { tokens } = fromVariables(VARS, { name: 'Acme DS' });
  const dir = tempDir('sd-real-'), file = join(dir, 'style-dictionary.json');
  writeFileSync(file, JSON.stringify(styleDictionary(tokens), null, 2));
  const built = await build(file);
  let n = 0;
  for (const { path, leaf } of leaves(tokens)) {
    const name = `--${path.join('-').replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase()}`;
    assert.ok(built.has(name), `${path.join('.')} is built as ${name}`);
    const want = String(tokenText(resolveValue(tokens, leaf.$value)));
    assert.equal(built.get(name).replace(/^"|"$/g, ''), want.replace(/^"|"$/g, ''), `${name}: Style Dictionary gives the dictionary's value`);
    n++;
  }
  assert.equal(n, VARS.length);
});

test('a reference the file does not hold is refused by Style Dictionary itself, so the check above can fail', { skip }, async () => {
  const { tokens } = fromVariables(VARS, { name: 'Acme DS' });
  const sd = styleDictionary(tokens);
  sd.brand.fill.value = '{blue.nowhere}';
  const dir = tempDir('sd-real-'), file = join(dir, 'style-dictionary.json');
  writeFileSync(file, JSON.stringify(sd, null, 2));
  await assert.rejects(() => build(file), /blue\.nowhere|reference/i);
});
