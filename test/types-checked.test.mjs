// The modules marked `// @ts-check` are checked by TypeScript, file by file, as plain JavaScript: no build step and
// nothing converted. The shapes they pass around (a capture's pages, the components capture's saved answers) are
// said in JSDoc comments, so a field read under the wrong name is a failure here rather than a value that is quietly
// undefined in a person's run. It starts with the modules that read and write the captures.
//
// TypeScript and Node's types are the suite's own (test/.ci-tools), never the engine's: nothing is added to what a
// person installs. Strict mode stays off: what this checks is names and shapes, not that every parameter is typed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { tempDir } from './helpers.mjs';

const ENGINE = join(dirname(fileURLToPath(import.meta.url)), '..');
const TOOLS = join(ENGINE, 'test', '.ci-tools', 'node_modules');
const TSC = join(TOOLS, 'typescript', 'bin', 'tsc');
const READY = existsSync(TSC) && existsSync(join(TOOLS, '@types', 'node'));
const SKIP = READY ? false : 'no TypeScript or Node types (npm ci --prefix test/.ci-tools)';

// The modules that read and write the captures: where the check starts, and none of them may lose its mark.
export const CAPTURE_MODULES = ['capture-chunks', 'capture-compare', 'capture-waits', 'code-capture', 'component-capture', 'figma-capture', 'snapshot-history', 'structure-capture'];

const marked = () => readdirSync(join(ENGINE, 'lib')).filter((f) => f.endsWith('.mjs') && readFileSync(join(ENGINE, 'lib', f), 'utf8').startsWith('// @ts-check\n')).map((f) => `lib/${f}`);
const tsc = (files, cwd = ENGINE) => spawnSync(process.execPath, [TSC, '--noEmit', '--allowJs', '--strict', 'false', '--module', 'nodenext', '--moduleResolution', 'nodenext', '--target', 'es2024', '--skipLibCheck', '--typeRoots', join(TOOLS, '@types'), '--types', 'node', ...files], { cwd, encoding: 'utf8', timeout: 300000 });

test('every module that reads or writes the captures is marked for the type check', () => {
  const m = marked();
  for (const f of CAPTURE_MODULES) assert.ok(m.includes(`lib/${f}.mjs`), `lib/${f}.mjs starts with // @ts-check`);
});

test('the marked modules pass TypeScript\'s check, each as the JavaScript it is', { skip: SKIP }, () => {
  const r = tsc(marked());
  const said = (r.stdout + r.stderr).split('\n'), errors = said.filter((l) => /error TS/.test(l));
  assert.equal(r.status, 0, `TypeScript found:\n${(errors.length ? errors.slice(0, 20) : said.slice(-20)).join('\n')}${r.error ? `\n${r.error.message}` : ''}`);
});

// What the check is for, shown on a module of its own: a field read under a name the shape does not have fails.
test('a field read under the wrong name fails the check, and the right one passes', { skip: SKIP }, () => {
  const dir = tempDir('ts-check-');
  const src = (field) => `// @ts-check\n/** @typedef {{ label: string, path?: string }} Page */\n/** @type {Page[]} */\nconst pages = [];\npages.push({ label: 'controlCenter', path: 'index.html' });\nexport const first = pages[0]?.${field};\n`;
  writeFileSync(join(dir, 'wrong.mjs'), src('lable'));
  writeFileSync(join(dir, 'right.mjs'), src('label'));
  const wrong = tsc(['wrong.mjs'], dir);
  assert.notEqual(wrong.status, 0);
  assert.match(wrong.stdout, /Property 'lable' does not exist on type 'Page'/);
  assert.equal(tsc(['right.mjs'], dir).status, 0);
});
