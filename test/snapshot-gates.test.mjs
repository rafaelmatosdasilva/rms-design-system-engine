// Step 8: gates that read the code snapshot. A fresh snapshot (same inputs as now) is used; a stale
// one is ignored. Snapshots here are made by the real capture with the browser off, then edited
// to hold the fact under test, keeping their input hash.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { makeFixture, EMPTY_ENGINE_MAP, runGate } from './helpers.mjs';
import { captureCode, readFreshSnapshot } from '../lib/code-capture.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const run = (dir, gate) => {
  try { return { code: 0, out: execFileSync('node', [join(ENGINE, 'lib', gate)], { cwd: dir, encoding: 'utf8' }) }; }
  catch (e) { return { code: e.status ?? 1, out: (e.stdout || '') + (e.stderr || '') }; }
};
async function withSnapshot(files, edit) {
  const dir = makeFixture(files);
  const cfg = JSON.parse(files['ds-config.json']);
  const { outPath } = await captureCode(dir, cfg, { force: true, browser: false });
  const snap = JSON.parse(readFileSync(outPath, 'utf8'));
  edit?.(snap);
  writeFileSync(outPath, JSON.stringify(snap));
  return { dir, cfg, outPath };
}

test('freshness: a snapshot is used while the code is unchanged, and ignored once it changes', async () => {
  const { dir, cfg } = await withSnapshot({ 'ds-config.json': JSON.stringify({ paths: { themeCSS: 'theme.css' } }), 'theme.css': ':root { --a: #111111; }' });
  assert.ok(await readFreshSnapshot(dir, cfg));
  appendFileSync(join(dir, 'theme.css'), '\n:root { --b: 1px; }');
  assert.equal(await readFreshSnapshot(dir, cfg), null);
});

test('token gate: a mismatch on a token the capture could not read reliably is not verified, never a design failure', async () => {
  const files = {
    'ds-config.json': JSON.stringify({ paths: { themeCSS: 'theme.css', snapshotVars: 'figma-vars.snapshot.json' }, figma: { colorCollection: 'Color' } }),
    'design-system-engine-map.mjs': EMPTY_ENGINE_MAP,
    'theme.css': ':root { --brand: #123456; }\n@media (prefers-color-scheme: dark) { :root { --brand: #000000; } }',
    'figma-vars.snapshot.json': JSON.stringify({ color: { light: { 'brand/color': '#ffffff' }, dark: { 'brand/color': '#000000' } } }),
  };
  const plain = run(makeFixture(files), 'parity-check.mjs');
  assert.match(plain.out, /❌ \[color\/Light\] brand/);   // no snapshot: an ordinary failure
  const { dir } = await withSnapshot(files, (s) => {
    s.tokens['--brand'].modes.light = { value: '#ffffff', confidence: 'uncertain', readings: { browser: '#ffffff', static: '#123456' } };
  });
  const r = run(dir, 'parity-check.mjs');
  assert.doesNotMatch(r.out, /❌ \[color\/Light\] brand/, r.out);
  assert.match(r.out, /could not read reliably - light: browser #ffffff · CSS #123456/, r.out);
  assert.equal(r.code, 1, 'not verified is never a pass');
});

test('nesting gate: a sub-component the rendered page shows inside the parent counts as used', async () => {
  const files = {
    'ds-config.json': JSON.stringify({ paths: { themeCSS: 'theme.css' }, componentSelectors: { Card: '.card', Badge: '.badge' } }),
    'theme.css': ':root { --a: 1px; }',
    'component-composition.snapshot.json': JSON.stringify({ Card: ['Badge'] }),
    'src/Card.jsx': "export function Card() { return <div className='card' ref={fill} />; }\n",
  };
  const before = run(makeFixture(files), 'component-composition-check.mjs');
  assert.equal(before.code, 1, before.out);   // the source alone never mentions Badge
  const { dir } = await withSnapshot(files, (s) => { s.nesting = { Card: { instancesSeen: 1, contains: { Badge: { renderedIn: ['app'], instances: 1, confidence: 'single-source', readBy: 'rendered' } } } }; });
  const after = run(dir, 'component-composition-check.mjs');
  assert.equal(after.code, 0, after.out);
});

test('composition gate: what Figma lists through a nested component is that component’s, in code too', () => {
  const files = (button) => ({
    'ds-config.json': JSON.stringify({ paths: {}, componentSrcDirs: ['src'] }),
    'component-composition.snapshot.json': JSON.stringify({ Card: ['Button', 'Badge'], Button: ['Badge'] }),
    'src/Card.jsx': "import { Button } from './Button';\nexport function Card() { return <div><Button /></div>; }\n",
    'src/Button.jsx': button, 'src/Badge.jsx': 'export function Badge() { return <b />; }\n',
  });
  const held = run(makeFixture(files("import { Badge } from './Badge';\nexport function Button() { return <button><Badge /></button>; }\n")), 'component-composition-check.mjs');
  assert.equal(held.code, 0, held.out);
  const gone = run(makeFixture(files('export function Button() { return <button />; }\n')), 'component-composition-check.mjs');
  assert.equal(gone.code, 1, gone.out);
  assert.match(gone.out, /Card: Figma nests "Badge"/);
});

test('coverage gate: reports what the code capture read, or that it is missing or out of date', async () => {
  const files = {
    'ds-config.json': JSON.stringify({ paths: { themeCSS: 'theme.css', snapshotStructure: 'figma-structure.snapshot.json' } }),
    'theme.css': ':root { --a: 1px; --b: #fff; }',
    'figma-structure.snapshot.json': JSON.stringify({ components: {} }),
  };
  assert.match(run(makeFixture(files), 'coverage-check.mjs').out, /CODE CAPTURE not run/);
  const { dir } = await withSnapshot(files);
  assert.match(run(dir, 'coverage-check.mjs').out, /CODE CAPTURE tokens 2 \(0 verified · 0 uncertain\).*read by static CSS only/);
  appendFileSync(join(dir, 'theme.css'), '\n:root { --c: 2px; }');
  assert.match(run(dir, 'coverage-check.mjs').out, /CODE CAPTURE out of date/);
});

test('structure gate: a rendered value that differs from Figma is listed as measured, and never changes the result', async () => {
  const files = {
    'ds-config.json': JSON.stringify({ paths: { themeCSS: 'theme.css', snapshotStructure: 'figma-structure.snapshot.json', pluginCSS: ['app.css'] } }),
    'theme.css': ':root { --h: 32px; }\n.chip { height: var(--h); }',
    'app.css': '.chip.big { height: 48px; }',
    'figma-structure.snapshot.json': JSON.stringify({ components: { chip: { h: 32 } } }),
    'structure-contract.mjs': "export const CONTRACT = { chip: { h: 32 } }; export const COMPONENT_CSS_SELECTORS = { chip: { main: '.chip' } };",
  };
  const plain = run(makeFixture(files), 'structure-check.mjs');
  const { dir } = await withSnapshot(files, (s) => {
    s._sources.browser = 'chrome';
    s.components = { chip: { selector: '.chip', size: { height: 48 }, props: { height: { value: '48px', rule: '.chip.big', at: 'app.css:1', confidence: 'verified' } } } };
  });
  const r = run(dir, 'structure-check.mjs');
  assert.match(r.out, /⚠️  MEASURED 1/, r.out);
  assert.match(r.out, /chip height: Figma 32, rendered 48\s+\(\.chip\.big · app\.css:1\)/);
  assert.equal(r.code, plain.code, 'advisory only');
});

test('structure gate: renderedParityStrict makes a measured difference fail the gate', async () => {
  const files = {
    'ds-config.json': JSON.stringify({ paths: { themeCSS: 'theme.css', snapshotStructure: 'figma-structure.snapshot.json', pluginCSS: ['app.css'] }, renderedParityStrict: true }),
    'theme.css': ':root { --h: 32px; }\n.chip { height: var(--h); }',
    'app.css': '.chip.big { height: 48px; }',
    'figma-structure.snapshot.json': JSON.stringify({ components: { chip: { h: 32 } } }),
    'structure-contract.mjs': "export const CONTRACT = { chip: { h: 32 } }; export const COMPONENT_CSS_SELECTORS = { chip: { main: '.chip' } };",
  };
  const { dir } = await withSnapshot(files, (s) => {
    s._sources.browser = 'chrome';
    s.components = { chip: { selector: '.chip', size: { height: 48 }, props: { height: { value: '48px', rule: '.chip.big', at: 'app.css:1', confidence: 'verified' } } } };
  });
  const r = run(dir, 'structure-check.mjs');
  assert.match(r.out, /❌ MEASURED 1/, r.out);
  assert.equal(r.code, 1);
});

test('structure gate: tokens, icons and nesting as the capture read them, against Figma', async () => {
  const files = {
    'ds-config.json': JSON.stringify({ paths: { themeCSS: 'theme.css', snapshotStructure: 'figma-structure.snapshot.json', snapshotVars: 'figma-vars.snapshot.json', snapshotIcons: 'figma-icons.snapshot.json' } }),
    'theme.css': ':root { --brand: #ff0000; --ink: #111111; --accent: #00ff00; }\n.chip { height: 32px; }',
    'figma-structure.snapshot.json': JSON.stringify({ components: { chip: { h: 32 } } }),
    'figma-vars.snapshot.json': JSON.stringify({ color: { light: { brand: '#0000ff', ink: '#111111', accent: '#00ff00' } } }),
    'figma-icons.snapshot.json': JSON.stringify({ _updated: 'x', star: { viewBox: '0 0 24 24', paths: ['M1 1'] }, bell: { viewBox: '0 0 24 24', paths: ['M2 2'] } }),
    'component-composition.snapshot.json': JSON.stringify({ Card: ['Badge', 'Button'] }),
    'structure-contract.mjs': "export const CONTRACT = { chip: { h: 32 } }; export const COMPONENT_CSS_SELECTORS = { chip: { main: '.chip' } };",
  };
  // The accent the stylesheet declares as Figma's, the page sets otherwise at run time: only the browser reads it.
  const { dir } = await withSnapshot(files, (s) => {
    s.tokens['--accent'].modes.light = { value: '#ff00ff', confidence: 'single-source', readBy: 'browser' };
    s.icons = { star: { viewBox: '0 0 16 16', pathHash: 'x', paths: 1, definedAt: ['icons.svg:3'] } };
    s.nesting = { Card: { instancesSeen: 2, contains: { Badge: { instances: 2 } } } };
  });
  const r = run(dir, 'structure-check.mjs');
  assert.match(r.out, /⚠️  MEASURED TOKENS 1 .*read only in the browser - advisory/, r.out);
  assert.match(r.out, /accent \[light\] → --accent: Figma #00ff00, rendered #ff00ff/);
  assert.doesNotMatch(r.out, /brand \[light\] → --brand/, 'the token check lists what the stylesheet says, not again here');
  assert.match(r.out, /📋 measured too: tokens 1 match, 1 differ \(listed by the token check\) · icons 0 match, 2 differ \(listed by the icon check\) · nesting 1 match, 1 differ \(listed by the sub-component check\)/);
  assert.equal(r.code, 0, 'advisory only');
  // ds-config.json → renderedParityStrict: true makes a listed difference fail the gate.
  const cfg = JSON.parse(readFileSync(join(dir, 'ds-config.json'), 'utf8'));
  writeFileSync(join(dir, 'ds-config.json'), JSON.stringify({ ...cfg, renderedParityStrict: true }));
  const strict = run(dir, 'structure-check.mjs');
  assert.match(strict.out, /❌ MEASURED TOKENS 1/, strict.out);
  assert.equal(strict.code, 1);
});

test('docs truth: a documentation surface that is not there is not a pass, and a moved control center is named', () => {
  const cfg = { paths: { themeCSS: 'theme.css' }, docs: { surfaces: ['apps/control-center/index.html'] }, styleguide: { out: 'apps/style-guide/index.html' } };
  const r = runGate('docs-truth-check.mjs', { 'ds-config.json': cfg, 'theme.css': ':root { --a: 1px; }', 'apps/style-guide/index.html': '<p>doc</p>' });
  assert.equal(r.code, 2, r.out);
  assert.match(r.out, /the control center is now apps\/style-guide\/index\.html/);
  assert.doesNotMatch(r.out, /every DS reference resolves/);
  const ok = runGate('docs-truth-check.mjs', { 'ds-config.json': { ...cfg, docs: { surfaces: ['apps/style-guide/index.html'] } }, 'theme.css': ':root { --a: 1px; }', 'apps/style-guide/index.html': '<p style="color: var(--a)">doc</p>' });
  assert.equal(ok.code, 0, ok.out);
  assert.match(ok.out, /every DS reference resolves \(1 surface\)/);
});
