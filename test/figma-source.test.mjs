// The way to read Figma, chosen automatically: design.json, figma-cli, the session's Figma MCP, the API.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, readFileSync, utimesSync, existsSync, readdirSync, mkdirSync, chmodSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chooseFigmaSource, figmaCliPort, refreshFromFigmaCli, importLine, cliReadOk } from '../lib/figma-source.mjs';
import { fixtureProject, budget, tempDir } from './helpers.mjs';
import { tidepoolDesign } from './figma-cli-design.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const TP = join(ENGINE, 'test', 'fixtures', 'tidepool-figma');

test('the route, in order: a newer design.json, figma-cli connected, the API with a token, else the session\'s Figma tool', async () => {
  const at = (times) => (p) => times[Object.keys(times).find((k) => p.endsWith(k))] ?? null;
  const cfg = { paths: { snapshotVars: 'src/figma-vars.snapshot.json' }, figmaFileKey: 'abc' };
  const none = { which: () => null, answers: async () => false, safe: async () => false, env: {} };
  assert.equal((await chooseFigmaSource('/p', cfg, { ...none, mtime: at({ 'design.json': 2, 'figma-vars.snapshot.json': 1 }) })).route, 'design-json');
  assert.equal((await chooseFigmaSource('/p', cfg, { ...none, mtime: at({ 'design.json': 1, 'figma-vars.snapshot.json': 2 }) })).route, 'mcp', 'an older design.json is not read again');
  assert.equal((await chooseFigmaSource('/p', cfg, { ...none, mtime: at({}), which: () => '/bin/figma-cli', answers: async (port) => port === 9222 })).route, 'figma-cli');
  assert.equal((await chooseFigmaSource('/p', cfg, { ...none, mtime: at({}), which: () => '/bin/figma-cli' })).route, 'mcp', 'installed but Figma not connected');
  const safe = await chooseFigmaSource('/p', cfg, { ...none, mtime: at({}), which: () => '/bin/figma-cli', safe: async () => true });
  assert.deepEqual([safe.route, /Safe Mode/.test(safe.why)], ['figma-cli', true], 'Safe Mode: no debugging port, the FigCli plugin answers');
  assert.equal((await chooseFigmaSource('/p', cfg, { ...none, mtime: at({}), which: () => null, safe: async () => true })).route, 'mcp', 'not installed: never asked');
  assert.equal((await chooseFigmaSource('/p', cfg, { ...none, mtime: at({}), which: () => '/bin/figma-cli', answers: async () => true, safe: async () => true, env: { DESIGN_SYSTEM_ENGINE_FIGMA_CLI: 'none' } })).route, 'mcp', 'switched off: never asked, even when Figma answers');
  assert.equal((await chooseFigmaSource('/p', cfg, { ...none, mtime: at({}), env: { FIGMA_TOKEN: 't' } })).route, 'rest');
  assert.equal(figmaCliPort({ FIGMA_PORT: '9333' }), 9333);
  assert.equal(figmaCliPort({ FIGMA_PORT: 'x' }), 9222);
});

test('figma-cli is run to write design.json, then it is read; with no snapshot, its captures are read alone and the line says what is missing', async () => {
  const dir = fixtureProject(TP, 'fc-run-');
  const cfg = JSON.parse(readFileSync(join(dir, 'ds-config.json'), 'utf8'));
  const r = await refreshFromFigmaCli(dir, cfg, { run: () => { writeFileSync(join(dir, 'design.json'), JSON.stringify(tidepoolDesign())); return { status: 0 }; }, capture: async () => null });
  assert.equal(r.source, 'Tidepool');
  assert.equal(r.counts.components, 6);
  // No snapshot command (or one that fails): the captures still run, as Figma Console MCP's do.
  const asked = [];
  const ok = { vars: { ok: true, counts: { chunks: 3 }, path: 'src/figma-vars.snapshot.json' }, components: { ok: true, counts: { chunks: 2, components: 4, variants: 9 }, written: ['src/figma-components.snapshot.json'] } };
  const alone = await refreshFromFigmaCli(dir, cfg, { run: () => ({ status: 1, stderr: "error: unknown command 'snapshot'\n" }), capture: async (kind) => { asked.push(kind); return ok[kind]; } });
  assert.deepEqual(asked, ['vars', 'components']);
  assert.equal(alone.snapshot, false);
  assert.equal(cliReadOk(alone), true);
  const line = importLine(alone);
  assert.match(line, /^Figma read through figma-cli without its snapshot: `figma-cli snapshot` did not finish \(error: unknown command 'snapshot'\), so design\.json was not written and what only it gives \(the file's name\) is missing\./);
  assert.match(line, /read through figma-cli in 3 checked chunks → src\/figma-vars\.snapshot\.json/);
  assert.match(line, /4 components with 9 variants/);
  assert.doesNotMatch(line, /undefined/);
  // Neither capture read: not a read at all, and the line keeps what was saved rather than design.json's.
  const none = await refreshFromFigmaCli(dir, cfg, { run: () => ({ error: new Error('spawn figma-cli ENOENT') }), capture: async () => { throw new Error('Figma did not answer'); } });
  assert.equal(cliReadOk(none), false);
  assert.match(importLine(none), /\(spawn figma-cli ENOENT\)/);
  assert.match(importLine(none), /not read through figma-cli \(Figma did not answer\); the snapshots already saved are kept\./);
  assert.equal(cliReadOk(r), true);
  assert.match(importLine(r), /^Figma read from design\.json \(Tidepool\)/);
});

// The components as a chunked capture through the Plugin API read them (every variant, every prop), saved before this
// read: heights and default variants design.json would give otherwise.
function capturedBefore(dir, cfg) {
  const how = 'figma-cli, read in 77 checked chunks with the capture recipes\' functions';
  const built = { code: null, figma: null, figmaRead: '2026-11-30T10:00:00.000Z', engine: null, at: '2026-11-30T10:00:00.000Z' };
  const structure = { _updated: '2026-11-30T10:00:00.000Z', _source: how, _readBy: 'capture', components: { button: { h: 44, defaultVariant: 'Size=M, State=Default', variants: { 'Size=M, State=Default': { h: 44 }, 'Size=L, State=Default': { h: 52 } } } }, _built: built };
  const props = { _updated: '2026-11-30T10:00:00.000Z', _source: how, _readBy: 'capture', button: { nodeId: '1:2', properties: { Size: { type: 'VARIANT', defaultValue: 'M', variantOptions: ['M', 'L'] }, Label: { type: 'TEXT', defaultValue: 'Go' } } }, _built: built };
  for (const [p, snap] of [[cfg.paths.snapshotStructure, structure], [cfg.paths.compPropsSnapshot, props]]) { mkdirSync(join(dir, dirname(p)), { recursive: true }); writeFileSync(join(dir, p), JSON.stringify(snap, null, 2) + '\n'); }
  return () => [cfg.paths.snapshotStructure, cfg.paths.compPropsSnapshot].map((p) => readFileSync(join(dir, p), 'utf8'));
}
const designToday = () => ({ ...tidepoolDesign(), meta: { ...tidepoolDesign().meta, extractedAt: new Date().toISOString() } });

test('a read whose components fail keeps the fuller capture already saved, never design.json\'s, and says the read failed', async () => {
  const dir = fixtureProject(TP, 'fc-fuller-');
  const cfg = JSON.parse(readFileSync(join(dir, 'ds-config.json'), 'utf8'));
  const saved = capturedBefore(dir, cfg), before = saved();
  // The snapshot is written today, then the plugin is gone: the variables and the components are not read.
  const r = await refreshFromFigmaCli(dir, cfg, { run: () => { writeFileSync(join(dir, 'design.json'), JSON.stringify(designToday())); return { status: 0 }; },
    capture: async (kind) => { throw new Error(`figma-cli lost Figma and it did not come back in 300 s (9 tries for ${kind === 'vars' ? 'the checksums' : 'the components'}): ✗ fetch failed`); } });
  assert.deepEqual(saved(), before, 'the structure and the props are the capture\'s, byte for byte');
  assert.deepEqual(r.fullerKept.map((f) => f.path), [cfg.paths.snapshotStructure, cfg.paths.compPropsSnapshot]);
  assert.equal(cliReadOk(r), false, 'a read that failed');
  const line = importLine(r);
  assert.match(line, /\n❌ The components were not read through figma-cli \(figma-cli lost Figma and it did not come back in 300 s \(9 tries for the components\): ✗ fetch failed\): this read failed\. The fuller capture already saved is kept \(src\/figma\/figma-structure\.snapshot\.json and src\/figma\/figma-component-props\.snapshot\.json, read 2026-11-30\), and nothing is sent to the snapshots store\.$/);
  assert.doesNotMatch(line, /what design\.json holds is kept/);
  assert.match(line, /components → src\/figma\/figma-vars\.snapshot\.json\n/, 'only the variables are written from design.json');
  // Read again with the plugin back: the capture writes the components, and the read is a read.
  const back = await refreshFromFigmaCli(dir, cfg, { run: () => ({ status: 0 }), capture: async (kind) => (kind === 'components' ? { ok: true, counts: { chunks: 77, components: 1, variants: 2 }, written: [cfg.paths.snapshotStructure] } : null) });
  assert.equal(back.fullerKept, undefined);
  assert.equal(cliReadOk(back), true);
  // With no capture saved before, design.json's components are all there is, and they are written as before.
  const fresh = fixtureProject(TP, 'fc-nofuller-');
  const plain = await refreshFromFigmaCli(fresh, cfg, { run: () => { writeFileSync(join(fresh, 'design.json'), JSON.stringify(designToday())); return { status: 0 }; }, capture: async () => { throw new Error('✗ fetch failed'); } });
  assert.equal(plain.fullerKept, null);
  assert.equal(cliReadOk(plain), true);
  assert.equal(JSON.parse(readFileSync(join(fresh, cfg.paths.snapshotStructure), 'utf8'))._readBy, 'design.json');
  // A design.json read on its own (the person ran figma-cli snapshot) never replaces a capture's components either.
  const own = fixtureProject(TP, 'fc-own-');
  const ownSaved = capturedBefore(own, cfg), ownBefore = ownSaved();
  writeFileSync(join(own, 'design.json'), JSON.stringify(designToday()));
  const { importDesign } = await import('../lib/figma-source.mjs');
  const d = await importDesign(own, cfg);
  assert.deepEqual(ownSaved(), ownBefore);
  assert.match(importLine(d), /\nKept src\/figma\/figma-component-props\.snapshot\.json and src\/figma\/figma-structure\.snapshot\.json, read 2026-11-30: the components as a capture read them, every variant and every prop, which design\.json does not hold\./);
});

// The same through the command, figma-cli a stand-in on the PATH: its snapshot writes design.json, and every eval after
// it fails. Nothing reaches the team's snapshots store. A stand-in that is a script runs only where a script is a
// command, so Windows checks the line above alone.
test('--refresh-figma through figma-cli: a failed component read keeps the fuller capture and sends nothing to the store', { timeout: budget(300000) }, () => {
  if (process.platform === 'win32') return;
  const dir = fixtureProject(TP, 'fc-cli-fuller-');
  const cfgPath = join(dir, 'ds-config.json'), cfg = JSON.parse(readFileSync(cfgPath, 'utf8'));
  writeFileSync(cfgPath, JSON.stringify({ ...cfg, figmaRoute: 'figma-cli', stores: { snapshots: { read: 'shared', write: 'shared' } } }, null, 2));
  const saved = capturedBefore(dir, cfg), before = saved();
  const bin = tempDir('fc-bin-'), log = join(bin, 'calls.log'), design = join(bin, 'design.json');
  writeFileSync(design, JSON.stringify(designToday()));
  writeFileSync(join(bin, 'figma-cli'), `#!${process.execPath}
const { appendFileSync, copyFileSync } = require('node:fs');
const args = process.argv.slice(2);
appendFileSync(${JSON.stringify(log)}, args[0] + (args[1] === 'return 1' ? ' ping' : '') + '\\n');
if (args[0] === 'eval' && args[1] === 'return 1') { console.log('1'); process.exit(0); }
if (args[0] === 'snapshot') { copyFileSync(${JSON.stringify(design)}, 'design.json'); console.log('Snapshot written'); process.exit(0); }
console.error('Error: boom'); process.exit(1);
`);
  chmodSync(join(bin, 'figma-cli'), 0o755);
  const r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--refresh-figma'], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1', PATH: `${bin}:/usr/bin:/bin`, FIGMA_PORT: '1' } });
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /Figma source: figma-cli/);
  assert.match(r.stdout, /❌ The components were not read through figma-cli \(figma-cli eval did not finish, twice: Error: boom\): this read failed\. The fuller capture already saved is kept/);
  assert.deepEqual(saved(), before, 'the capture\'s structure and props untouched');
  assert.ok(!existsSync(join(dir, 'shared')) || !readdirSync(join(dir, 'shared'), { recursive: true }).some((f) => /\.snapshot\.json$/.test(f)), 'nothing sent to the snapshots store');
  assert.match(readFileSync(log, 'utf8'), /^eval ping\nsnapshot\neval\n/, 'figma-cli asked, its snapshot run, then its reads');
});

test('--from-figma-cli reads a design.json; a newer one is read by the audit on its own, and the summary says so', { timeout: budget(300000) }, () => {
  const dir = fixtureProject(TP, 'fc-audit-');
  writeFileSync(join(dir, 'design.json'), JSON.stringify(tidepoolDesign()));
  const run = (...args) => spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), ...args], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1', PATH: '/usr/bin:/bin', DESIGN_SYSTEM_ENGINE_FIGMA_CONSOLE: 'none' } });
  let r = run('--from-figma-cli');
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /✅ Figma read from design\.json \(Tidepool\): 18 colours in 2 modes, 8 sizes, 6 components/);
  // Older than the snapshots it wrote: the audit does not read it again.
  r = run('--refresh-figma');
  assert.match(r.stdout, /Figma source: mcp/);
  assert.match(r.stdout, /NEXT: rms-design-system-engine --recipe refresh-figma/);
  // The person runs figma-cli snapshot again: the audit reads it first and says so.
  const later = new Date(Date.now() + 60000);
  utimesSync(join(dir, 'design.json'), later, later);
  r = run();
  assert.match(r.stdout, /Figma read from design\.json \(Tidepool\)/);
  assert.match(readFileSync(join(dir, '.design-system-engine-out', 'summary.md'), 'utf8'), /read from design\.json \(Tidepool\), written by figma-cli, in this run/);
});

test('a Figma read is sent to the team\'s snapshots store at once, so it is everyone\'s; --keep-snapshots keeps it here', { timeout: budget(300000) }, () => {
  const dir = fixtureProject(TP, 'fc-send-');
  const cfgPath = join(dir, 'ds-config.json'), cfg = JSON.parse(readFileSync(cfgPath, 'utf8'));
  writeFileSync(cfgPath, JSON.stringify({ ...cfg, stores: { snapshots: { read: 'shared', write: 'shared' } } }, null, 2));
  writeFileSync(join(dir, 'design.json'), JSON.stringify(tidepoolDesign()));
  const run = (...args) => spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), ...args], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1', PATH: '/usr/bin:/bin' } });
  const kept = run('--from-figma-cli', '--keep-snapshots');
  assert.equal(kept.status, 0, kept.stderr);
  assert.ok(!existsSync(join(dir, 'shared')) || !readdirSync(join(dir, 'shared'), { recursive: true }).some((f) => /figma-vars/.test(f)), 'kept here');
  const r = run('--from-figma-cli');
  assert.equal(r.status, 0, r.stderr);
  assert.ok(readdirSync(join(dir, 'shared'), { recursive: true }).some((f) => /figma-vars\.snapshot\.json$/.test(f)), r.stdout);
});

test('a token named as Figma\'s own tools name it (FIGMA_ACCESS_TOKEN) is the engine\'s FIGMA_TOKEN; FIGMA_TOKEN set wins', async () => {
  const { figmaTokenAlias } = await import('../lib/figma-source.mjs');
  assert.equal(figmaTokenAlias({ FIGMA_ACCESS_TOKEN: 'a' }).FIGMA_TOKEN, 'a');
  assert.equal(figmaTokenAlias({ FIGMA_ACCESS_TOKEN: 'a', FIGMA_TOKEN: 'b' }).FIGMA_TOKEN, 'b');
  assert.equal(figmaTokenAlias({}).FIGMA_TOKEN, undefined);
});
