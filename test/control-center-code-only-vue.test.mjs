// The control center of a whole Vue system, with Figma's data and before it: a component only the code has is a task
// with its file, or has its page marked Only in the code, and with no Figma data every component is the code's.
// Split from test/control-center-code-only.test.mjs on 13 December 2026: its 15 minutes were the floor of a CI machine's time.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { budget, tempDir } from './helpers.mjs';
import { readPage } from '../lib/control-center-files.mjs';
import { chipVue } from './code-only-chip.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const HARBOR = join(ENGINE, 'test', 'fixtures', 'harbor-ds');

test('the control center of a Vue system: Figma\'s components with Figma\'s data, the code\'s before it', { timeout: budget(300000) }, () => {
  const run = (dir, ...args) => spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center', '--no-a11y-bake', ...args], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  // With Figma's data and controlCenter.showCodeOnly: false: its three components; a chip only the code has is a task,
  // with its file.
  const withFigma = tempDir('cc-code-only-');
  cpSync(HARBOR, withFigma, { recursive: true });
  writeFileSync(join(withFigma, 'components', 'HbChip.vue'), chipVue);
  const off = JSON.parse(readFileSync(join(withFigma, 'ds-config.json'), 'utf8')); off.controlCenter = { showCodeOnly: false };
  writeFileSync(join(withFigma, 'ds-config.json'), JSON.stringify(off, null, 2));
  const a = run(withFigma);
  assert.equal(a.status, 0, a.stdout + a.stderr);
  assert.match(a.stdout, /\(3 components agreed, 1 in the code and not in Figma, on the Status page · the engine's template\)/);
  assert.match(a.stdout, /1 component the code has and Figma does not\. Each one is on the Status page/);
  const page = readPage(join(withFigma, '.design-system-engine-out', 'control-center', 'index.html'));
  assert.doesNotMatch(page, /"name":"HbChip","cls"/, 'not one of the page\'s components');
  assert.doesNotMatch(page, /"codeOnly":\{/);
  assert.match(page, /"notInFigma":\[\{"name":"HbChip","file":"components\/HbChip.vue","scope":\{"scope":"shared","reason":"Shared: HbChip is the system's: [^"]*"/, 'a task, with whether it is local or shared');
  // A page for it alone says where it is instead.
  const one = run(withFigma, '--component', 'HbChip');
  assert.match(one.stdout, /HbChip: in the code and not in Figma, so not on the page; a task on the whole system's Status page\./, one.stdout + one.stderr);
  assert.doesNotMatch(one.stdout, /HbChip: not a component of this system/);
  // By default it has its page, marked Only in the code.
  const shown = tempDir('cc-show-code-only-');
  cpSync(HARBOR, shown, { recursive: true });
  writeFileSync(join(shown, 'components', 'HbChip.vue'), chipVue);
  const s = run(shown);
  assert.equal(s.status, 0, s.stdout + s.stderr);
  assert.match(s.stdout, /\(3 components agreed, 1 only in the code · the engine's template\)/);
  const shownPage = readPage(join(shown, '.design-system-engine-out', 'control-center', 'index.html'));
  assert.match(shownPage, /"name":"HbChip","cls":"hb-chip"[^}]*"markup":"\\u003cbutton class=\\"hb-chip\\" type=\\"button\\">Filter\\u003c\/button>","markupFrom":"vue"/);
  assert.match(shownPage, /"codeOnly":\{"file":"components\/HbChip.vue","props":\[\{"name":"tone","default":"quiet","options":\["quiet","loud"\]\},\{"name":"label","default":"Filter"\}\],"figma":true\}/);
  // Before Figma's data: the code's three components, said so.
  const noFigma = tempDir('cc-no-figma-');
  cpSync(HARBOR, noFigma, { recursive: true });
  rmSync(join(noFigma, 'figma'), { recursive: true });
  const cfg = JSON.parse(readFileSync(join(noFigma, 'ds-config.json'), 'utf8')); delete cfg.componentFiles;
  writeFileSync(join(noFigma, 'ds-config.json'), JSON.stringify(cfg, null, 2));
  const b = run(noFigma);
  assert.equal(b.status, 0, b.stdout + b.stderr);
  assert.match(b.stdout, /\(3 only in the code · the engine's template\)\n\s+No Figma data yet: these are the 3 components the code has/);
});
