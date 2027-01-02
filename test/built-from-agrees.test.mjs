// built-from-agrees.test.mjs - what a component is built from is one answer: the control center's data, the text it
// publishes, the contracts, the catalog, --query and the MCP server say the same of the same component, in every
// framework, and each says so when its code could not be read whole. Ask answers from the page's data (ask.test.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, writeFileSync, readFileSync, readdirSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SYSTEMS } from './fixtures/built-from.mjs';
import { readPage } from '../lib/control-center-files.mjs';
import { usageMap } from '../lib/usage-map.mjs';
import { budget, tempDir } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const NAMES = ['button', 'badge', 'card', 'menu', 'toolbar', 'list', 'listRow', 'gone'];
const node = (dir, args, input = null) => new Promise((done, fail) => {
  const p = spawn(process.execPath, args, { cwd: dir, env: { ...process.env, CHROME_PATH: '/nonexistent', NO_COLOR: '1', DESIGN_SYSTEM_ENGINE_QUERY_NO_AUDIT: '1' } });
  let out = ''; p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; });
  p.on('error', fail); p.on('close', () => done(out)); p.stdin.end(input ?? '');
});
// The contracts, then the page, as an audit writes them (without a browser). twice: the contracts once more, after a
// page has drawn the components that have no file.
const BUILD = `const [lib, twice] = process.argv.slice(1); const L = (m) => import(new URL(m, lib));
const cfg = JSON.parse((await import('node:fs')).readFileSync('ds-config.json', 'utf8')), dir = process.cwd();
const { generateContracts } = await L('contract-gen.mjs');
await (await L('code-capture.mjs')).captureCode(dir, cfg, { browser: false });
await generateContracts(dir, cfg, {});
await (await L('control-center-gen.mjs')).generateControlCenter(dir, cfg, {});
if (twice) await generateContracts(dir, cfg, {});
process.exit(0);`;

async function answers(files, cfg, { twice = false, names = NAMES } = {}) {
  const dir = tempDir('built-agrees-');
  const all = { 'package.json': JSON.stringify({ name: 'acme-ds', version: '1.0.0' }), 'src/theme.css': ':root { --ink: #111; }\n', ...files,
    'ds-config.json': JSON.stringify({ name: 'Acme', paths: { themeCSS: 'src/theme.css', compPropsSnapshot: 'figma/props.json', snapshotVars: 'figma/vars.json' }, ...cfg }),
    'figma/props.json': JSON.stringify(Object.fromEntries(names.map((n, i) => [n, { nodeId: `${i}:1`, properties: {}, annotations: [] }]))),
    'figma/vars.json': JSON.stringify({ color: { light: { 'ink/color': '#111111' } } }) };
  for (const [f, t] of Object.entries(all)) { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), t); }
  const git = (...a) => execFileSync('git', ['-c', 'user.name=QA', '-c', 'user.email=qa@example.com', ...a], { cwd: dir, stdio: 'ignore' });
  git('init', '-q'); git('add', '-A'); git('commit', '-qm', 'x');
  const said = await node(dir, ['--input-type=module', '-e', BUILD, pathToFileURL(join(ENGINE, 'lib', '/')).href, twice ? 'twice' : '']);   // an address: Windows imports no path that opens with a drive
  const cc = join(dir, '.design-system-engine-out', 'control-center');
  assert.ok(existsSync(join(cc, 'index.html')), `no page was built: ${said}`);
  const data = JSON.parse(readPage(join(cc, 'index.html')).match(/<script type="application\/json" id="cc-data">([\s\S]*?)<\/script>/)?.[1] ?? 'null');
  assert.ok(data, said);
  const catalog = JSON.parse(readFileSync(join(dir, 'contracts', 'catalog.json'), 'utf8')).components;
  const query = (text) => { const out = {}; let at = null; for (const l of text.split('\n')) { const h = names.find((n) => new RegExp(`^(?:component\\s+)?${n}\\b`).test(l)); if (h) at = h; const m = /^\s+holds: (.*?)(?: \(may be short: (.*)\))?$/.exec(l); if (at && m) out[at] = { uses: m[1] === 'not known' ? [] : m[1].split(', ').sort(), unread: m[2] ?? null }; } return out; };
  const [asked, mcp] = await Promise.all([
    node(dir, [join(ENGINE, 'lib', 'query.mjs'), ...names]),
    node(dir, [join(ENGINE, 'mcp.mjs')], JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'query', arguments: { terms: names } } }) + '\n'),
  ]);
  const byQuery = query(asked), byMcp = query(JSON.parse(mcp.split('\n').find(Boolean)).result.content.map((c) => c.text).join('\n'));
  const files2 = readdirSync(join(cc, 'c'));
  const contracts = {}; const walk = (d) => { for (const e of readdirSync(d, { withFileTypes: true })) { const p = join(d, e.name); if (e.isDirectory()) walk(p); else if (e.name.endsWith('.contract.json')) { const c = JSON.parse(readFileSync(p, 'utf8')); contracts[c.name] = c; } } };
  walk(join(dir, 'contracts'));
  const out = {};
  for (const n of names) {
    const page = data.components.find((c) => c.name === n);
    const text = readFileSync(join(cc, 'c', files2.find((f) => basename(f, '.md').toLowerCase() === n.toLowerCase())), 'utf8');
    const part = /\n## What it is built from\n([\s\S]*?)(?=\n## |$)/.exec(text)?.[1] ?? '';
    const lives = (l) => ({ uses: [...(l?.holds ?? [])].sort(), unread: l?.holdsUnread ?? null });
    out[n] = {
      page: { uses: [...(page?.uses ?? [])].sort(), unread: page?.usesUnread ?? null },
      published: { uses: [...part.matchAll(/^- (.+)$/gm)].map((m) => m[1]).sort(), unread: /This list may be short: (.*)\.$/m.exec(part)?.[1] ?? null },
      contract: lives(contracts[n]?.livesIn), catalog: lives(catalog[n]?.livesIn),
      query: byQuery[n] ?? { uses: [], unread: null }, mcp: byMcp[n] ?? { uses: [], unread: null },
    };
  }
  return { out, data, catalog };
}
const agree = (out) => { for (const [n, by] of Object.entries(out)) for (const [who, a] of Object.entries(by)) assert.deepEqual(a, by.page, `${n}: ${who} says otherwise than the page`); };

for (const [fw, { files, names }] of Object.entries(SYSTEMS)) {
  test(`${fw}: the page, its published text, the contracts, the catalog, --query and the MCP server agree`, { timeout: budget(120000) }, async () => {
    // Figma's drawing nests a badge in the menu that the code never places: it is said of Figma, never of the code.
    const { out, data, catalog } = await answers({ ...files, 'component-composition.snapshot.json': JSON.stringify({ menu: ['badge'] }) }, { componentFiles: Object.fromEntries(Object.entries(names).map(([f, n]) => [n, f])) });
    agree(out);
    const holding = Object.entries(out).filter(([n, by]) => n !== 'gone' && by.page.uses.length).map(([n, by]) => `${n} > ${by.page.uses.join(' + ')}`).sort();
    assert.equal(holding.shift(), 'card > badge + button');
    assert.equal(holding.pop(), 'toolbar > button');
    assert.deepEqual(holding, ['list > listRow'], 'and nothing else holds anything');
    assert.ok(out.gone.page.unread, 'what could not be read whole is said');
    assert.deepEqual(catalog.button.livesIn.reach.steps, [['card', 'toolbar']], 'the catalog says how far a change reaches');
    assert.ok(catalog.badge.livesIn.usedBy.some((l) => l.name === 'menu' && l.only === 'figma'));
    assert.equal(data.components.find((c) => c.name === 'listRow').partOf?.root, 'list', 'a part is found by its name and by what holds it');
    assert.deepEqual(catalog.badge.livesIn.insideInFigma, ['menu']);
    assert.deepEqual(catalog.card.livesIn.holds, ['badge', 'button']);
    assert.deepEqual([...catalog.card.children].sort(), ['badge', 'button'], 'the catalog lets in what the code places');
  });
}

test('a system of CSS classes: what its drawn markup holds, in the contracts too once a page has drawn it', { timeout: budget(120000) }, async () => {
  const { out } = await answers({ 'src/theme.css': ':root { --ink: #111; }\n.card { color: var(--ink); }\n.badge { color: var(--ink); }\n', 'apps/shop.html': '<div class="card"><b class="badge">New</b></div>\n' },
    { frameworkComponents: false, componentSelectors: { card: '.card', badge: '.badge' }, codeReading: { pages: ['apps/shop.html'] } }, { twice: true, names: ['card', 'badge'] });
  agree(out);
  assert.deepEqual(out.card.page.uses, ['badge']);
});

test('Figma alone nests it: a component the code does not have holds what Figma puts in it, one the code has does not', () => {
  const u = usageMap(['card', 'badge', 'panel'], { composition: { card: ['badge'], panel: ['badge'] }, builtFrom: { card: { uses: [], unread: 'why' }, panel: { uses: ['badge'] } } });
  assert.deepEqual([u.card.holds, u.card.holdsUnread, u.panel.holds], [[], 'why', ['badge']]);
  assert.deepEqual([u.badge.inside, u.badge.insideInFigma], [['panel'], ['card']]);
});
