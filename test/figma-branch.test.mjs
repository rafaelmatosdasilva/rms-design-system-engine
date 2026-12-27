// What merging a Figma branch would change in each contract, said before it merges (figma-branch.mjs, --figma-branch):
// the branch read into a folder of its own, the contracts built on main's snapshots and on the branch's from the same
// code, compared as a merge request's are, and the project's own contracts and snapshots left as they were.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { budget, tempDir } from './helpers.mjs';
import { branchOf, snapshotPaths, folderConfig, builtConfig, branchConfig, withUsage, branchReport, placeOf } from '../lib/figma-branch.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const DEMO = join(ENGINE, 'test', 'fixtures', 'demo-ds');
const LINK = 'https://www.figma.com/design/AbC123main/branch/XyZ789br/Demo-DS?node-id=1-2';
const OUT = '.design-system-engine-out';

test('a branch link names its branch and its main file; any other link is not a branch', () => {
  assert.deepEqual(branchOf(LINK), { key: 'XyZ789br', main: 'AbC123main' });
  assert.equal(branchOf('https://www.figma.com/design/AbC123main/Demo-DS'), null);
  assert.equal(branchOf(''), null);
});

test('the branch\'s folder names the branch and no store; each build writes only where it is told, the branch\'s snapshots read from its folder', () => {
  const cfg = { figmaFileKey: 'AbC123main', stores: { snapshots: { project: 'x' } }, paths: { snapshotVars: 'src/v.json' }, contracts: { out: 'c', llmsOut: 'llms.txt', propTypesOut: 'p.d.ts', only: ['chip'] } };
  const paths = Object.fromEntries(snapshotPaths(cfg));
  assert.equal(paths.snapshotVars, 'src/v.json');
  assert.equal(paths.snapshotStructure, 'figma-structure.snapshot.json', 'the default the contract build reads');
  assert.equal(paths.snapshotSkeleton, 'figma-skeleton.snapshot.json');
  assert.equal(paths.snapshotExamples, join('src', 'figma-examples.snapshot.json'));
  const f = folderConfig(cfg, LINK);
  assert.equal(f.figmaFileKey, LINK);
  assert.equal(f.stores, undefined, 'nothing read from the branch reaches the team\'s store');
  const b = builtConfig(cfg);
  assert.deepEqual(b.contracts, { only: ['chip'] }, 'no output the project names elsewhere');
  const br = branchConfig(cfg, '/tmp/branch');
  assert.equal(br.paths.snapshotVars, resolve('/tmp/branch', 'src/v.json'));
  assert.equal(br.figmaFileKey, 'AbC123main', 'the code and the rest of the setup are the project\'s');
});

test('the report: each contract that moves, what breaks, who uses it; the products are main\'s', () => {
  const comp = (options, def = 'M') => ({ name: 'chip', version: null, props: [{ name: 'Size', type: 'VARIANT', default: def, options }], states: [], slots: [], codeOnly: [], events: [], tokens: [] });
  const base = { contracts: { chip: { ...comp(['M', 'L']), usedBy: [{ name: 'shop', files: 3 }] }, tag: { ...comp(['M']), name: 'tag' } } };
  const now = withUsage({ contracts: { chip: comp(['M', 'L', 'XL']), tag: { ...comp(['M']), name: 'tag' } } }, base);
  assert.deepEqual(now.contracts.chip.usedBy, [{ name: 'shop', files: 3 }]);
  const r = branchReport(base, now, { link: LINK, name: 'bigger chips', at: '2026-12-08T00:00:00Z' });
  assert.match(r.lines[0], /^ℹ️ Merged, the Figma branch bigger chips would change 1 contract, none of them breaking\.$/);
  assert.ok(r.lines.some((l) => /\+ prop Size options: XL/.test(l)));
  assert.match(r.markdown, /^### What merging the Figma branch bigger chips would change in the contracts/);
  assert.match(r.markdown, /used by: shop \(3 files\)/);
  assert.match(r.markdown, /Branch: https:\/\/www\.figma\.com\/design\/AbC123main\/branch\/XyZ789br/);
  assert.equal(r.record.key, 'XyZ789br');
  assert.deepEqual(r.record.changes.map((c) => [c.name, c.change]), [['chip', 'changed']]);
  const gone = branchReport(base, withUsage({ contracts: { chip: comp(['M'], 'L'), tag: { ...comp(['M']), name: 'tag' } } }, base), { link: LINK });
  assert.match(gone.lines[0], /^⚠️ Merged, the Figma branch would change 1 contract, 1 with a breaking change \(chip\)\.$/);
  assert.match(gone.markdown, /breaks the code that uses the component/);
  assert.equal(gone.code, 0, 'it says; the person decides');
  const same = branchReport(base, base, { link: LINK });
  assert.match(same.lines[0], /^✅ Merged, the Figma branch would change no contract\.$/);
});

test('--figma-branch: the branch read in its own folder, compared from the same code, the project left as it was, and Activity shows it', { timeout: budget(300000) }, async () => {
  const dir = tempDir('figma-branch-');
  cpSync(DEMO, dir, { recursive: true });
  const run = (...args) => spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), ...args], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1', FIGMA_TOKEN: '', DESIGN_SYSTEM_ENGINE_FIGMA_CLI: 'none' } });
  const props = join(dir, 'src', 'figma-component-props.snapshot.json');
  const before = readFileSync(props, 'utf8');
  // Not a branch's link: said, nothing made.
  const no = run('--figma-branch', 'https://www.figma.com/design/AbC123main/Demo-DS');
  assert.equal(no.status, 2); assert.match(no.stdout, /Give the Figma branch's link/);
  // No route reads Figma here: the folder is made, named for the branch, and the Figma tool of the session reads it.
  const first = run('--figma-branch', LINK);
  assert.equal(first.status, 0, first.stdout + first.stderr);
  assert.match(first.stdout, /NEXT: read the branch there with the Figma tool of this session .* --figma-branch ".*" --read/);
  const p = placeOf(dir, 'XyZ789br');
  const conf = JSON.parse(readFileSync(join(p.figma, 'ds-config.json'), 'utf8'));
  assert.equal(conf.figmaFileKey, LINK);
  // The branch, as its read would leave it: the chip takes an XL, and the button's Hover is gone.
  const bprops = join(p.figma, 'src', 'figma-component-props.snapshot.json');
  assert.equal(readFileSync(bprops, 'utf8'), before, 'seeded with main\'s snapshots');
  const j = JSON.parse(before);
  j.chip.properties.Size.variantOptions.push('XL');
  j.button.properties.State.variantOptions = ['Default'];
  writeFileSync(bprops, JSON.stringify(j, null, 2));
  const r = run('--figma-branch', LINK, '--read', '--name', 'bigger chips');
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /Merged, the Figma branch bigger chips would change 2 contracts, 1 with a breaking change \(button\)/);
  assert.match(r.stdout, /prop Size options: XL/);
  assert.match(r.stdout, /prop State options: Hover \(breaking\)/);
  assert.doesNotMatch(r.stdout, /nothing accounts for/, 'the headline says it, once');
  const md = readFileSync(join(dir, OUT, 'figma-branch-changes.md'), 'utf8');
  assert.match(md, /### What merging the Figma branch bigger chips would change in the contracts/);
  // The project's own snapshots and contracts are as they were: no contracts folder made, the props untouched.
  assert.equal(readFileSync(props, 'utf8'), before);
  assert.equal(existsSync(join(dir, 'contracts')), false, 'the project\'s contracts are not built by this');
  assert.ok(readdirSync(p.branch).length && readdirSync(p.main).length);
  // Activity: a row a contract, under Documentation, the branch named.
  const cc = run('--control-center', '--quick');
  assert.equal(cc.status, 0, cc.stdout + cc.stderr);
  const assets = join(dir, OUT, 'control-center', 'assets');
  const data = readdirSync(assets).filter((f) => /^index\.data\..*\.js$/.test(f)).map((f) => readFileSync(join(assets, f), 'utf8')).join('');
  assert.match(data, /"figmaBranchChanges":\{[^]*?"name":"bigger chips"/);
  // History draws a row a contract, the branch named, though nothing else has changed yet.
  const { findChrome, launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED } = await import('../lib/cdp.mjs');
  const chromePath = findChrome({ playwright: true });
  if (!chromePath || typeof WebSocket === 'undefined') return;
  const c = await launchChrome(chromePath);
  try {
    const { send, on, close } = await connectCDP(c.wsUrl);
    const errors = []; on('Runtime.exceptionThrown', (e) => errors.push(e.exceptionDetails?.exception?.description ?? e.exceptionDetails?.text));
    const { sessionId } = await openPage(send, `file://${join(dir, OUT, 'control-center', 'index.html')}#history`);
    await waitForTrue(send, sessionId, FILE_PAGE_LOADED);
    assert.equal(await waitForTrue(send, sessionId, `!!document.querySelector('#history table.cc-log tbody tr')`, { attempts: 300 }), true, 'History opens');
    const rows = (await send('Runtime.evaluate', { expression: `[...document.querySelectorAll('#history table.cc-log tbody tr')].map((tr) => { tr.querySelector('.tl-go').click(); const p = document.querySelector('#cc-tl-panel'), said = p.textContent; p._shut(); return (tr.textContent + ' ' + said).replace(/\\s+/g, ' '); })`, returnByValue: true }, sessionId)).result.value;
    assert.ok(rows.some((t) => /Would change this contract if the Figma branch bigger chips merges.*State options removed: Hover.*Breaks a product/.test(t)), rows.join('\n'));
    assert.ok(rows.every((t) => /Documentation/.test(t) && /Contract proposed/.test(t)), rows.join('\n'));
    assert.ok(rows.some((t) => /Would change this contract if the Figma branch bigger chips merges.*Size options added: XL/.test(t)), rows.join('\n'));
    assert.deepEqual(errors, []);
    close();
  } finally { c.kill(); }
});
