// Two Figma files for one system: the checks read the one ds-config.json names, and an agent may be told to build from
// another (its rules, a contract, the intent layer). Each run says so, with where each was named.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, mkdirSync, cpSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { tempDir } from './helpers.mjs';
import { linksIn, figmaFilesNamed, otherFigmaFiles, figmaFilesLines } from '../lib/figma-files.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const SYS = 'AAAAAAAAAAAAAAAAAAAAAA', OTHER = 'BBBBBBBBBBBBBBBBBBBBBB', PRODUCT = 'CCCCCCCCCCCCCCCCCCCCCC', BRANCH = 'DDDDDDDDDDDDDDDDDDDDDD', UP = 'EEEEEEEEEEEEEEEEEEEEEE';
const put = (root, rel, text) => { mkdirSync(dirname(join(root, rel)), { recursive: true }); writeFileSync(join(root, rel), text); };

test('a link names its file, a branch by the branch with the file it is of, and the node when one is named', () => {
  assert.deepEqual(linksIn(`See https://www.figma.com/design/${SYS}/Acme?node-id=1-2.\nand https://figma.com/file/${SYS}/branch/${BRANCH}/Acme`), [
    { key: SYS, main: null, node: '1-2', line: 1 },
    { key: BRANCH, main: SYS, node: null, line: 2 },
  ]);
});

test('the files named for the system that the checks do not read, each with where it was named', () => {
  const d = tempDir('figma-files-');
  put(d, 'AGENTS.md', `# Rules\nBuild from the system file: https://www.figma.com/design/${OTHER}/Acme-DS\n`);
  put(d, '.cursor/rules/ds.mdc', `Library: https://www.figma.com/design/${SYS}/Acme\n`);
  put(d, 'contracts/button.contract.json', JSON.stringify({ name: 'button', source: { figma: { file: OTHER, nodeId: '1:2' } } }));
  put(d, 'contracts/card.contract.json', JSON.stringify({ name: 'card', source: { figma: { file: SYS, nodeId: '3:4' } } }));
  const layer = { entities: [{ file: 'button.md', sections: [
    { title: 'Usage', text: `As on the checkout screen: https://www.figma.com/design/${PRODUCT}/Shop?node-id=9-9` },
    { title: 'Source', text: `https://www.figma.com/design/${SYS}/branch/${BRANCH}/Acme` },
  ] }] };
  const named = figmaFilesNamed(d, { figmaFileKey: SYS }, { layer });
  // A product's frame linked from a page is an example, never the system's file.
  assert.ok(!named.some((n) => n.key === PRODUCT));
  const r = otherFigmaFiles(named);
  assert.equal(r.reads, SYS);
  assert.deepEqual(r.others, [{ key: OTHER, main: null, where: ['AGENTS.md:2', 'contracts/button.contract.json'] }]);
  const lines = figmaFilesLines(r);
  assert.match(lines[0], new RegExp(`Another Figma file is named for this system: the checks read ${SYS}`));
  assert.match(lines[1], new RegExp(`${OTHER}: AGENTS.md:2, contracts/button.contract.json`));
  assert.match(lines.at(-1), /Settle which file is the system's/);
});

test('one file everywhere, its branch or its upstream source says nothing', () => {
  const d = tempDir('figma-files-');
  put(d, 'CLAUDE.md', `https://www.figma.com/design/${SYS}/branch/${BRANCH}/Acme\nhttps://www.figma.com/design/${UP}/Acme-core\n`);
  assert.deepEqual(figmaFilesLines(otherFigmaFiles(figmaFilesNamed(d, { figmaFileKey: SYS, figmaSourceKey: UP }))), []);
  // The checks reading a branch: a link to that branch is the same file.
  const b = tempDir('figma-files-');
  put(b, 'AGENTS.md', `https://www.figma.com/design/${SYS}/branch/${BRANCH}/Acme\n`);
  assert.deepEqual(figmaFilesLines(otherFigmaFiles(figmaFilesNamed(b, { figmaFileKey: BRANCH }))), []);
});

test('with no file in ds-config.json, two files named elsewhere are said, and one is not', () => {
  const d = tempDir('figma-files-');
  put(d, 'AGENTS.md', `https://www.figma.com/design/${SYS}/Acme\n`);
  assert.deepEqual(figmaFilesLines(otherFigmaFiles(figmaFilesNamed(d, { figmaFileKey: '' }))), []);
  put(d, '.github/copilot-instructions.md', `https://www.figma.com/design/${OTHER}/Acme-old\n`);
  const lines = figmaFilesLines(otherFigmaFiles(figmaFilesNamed(d, { figmaFileKey: '' })));
  assert.match(lines[0], new RegExp(`2 Figma files are named for this system, and ds-config.json names none: ${SYS} \\(AGENTS.md:1\\)`));
  assert.match(lines[1], new RegExp(`${OTHER}: .github/copilot-instructions.md:1`));
});

test('the full run says it before anything is compared', () => {
  const d = tempDir('figma-files-run-');
  cpSync(join(ENGINE, 'test', 'fixtures', 'demo-ds'), d, { recursive: true });
  const cfg = JSON.parse(readFileSync(join(d, 'ds-config.json'), 'utf8'));
  writeFileSync(join(d, 'ds-config.json'), JSON.stringify({ ...cfg, figmaFileKey: SYS }, null, 2));
  put(d, 'AGENTS.md', `Build from https://www.figma.com/design/${OTHER}/Acme-DS\n`);
  const r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--no-a11y-bake'], { cwd: d, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1', FIGMA_TOKEN: '' }, timeout: 300000 });
  assert.match(r.stdout, new RegExp(`Another Figma file is named for this system: the checks read ${SYS}[\\s\\S]*${OTHER}: AGENTS.md:1`), r.stdout.slice(0, 3000) + r.stderr.slice(0, 2000));
});
