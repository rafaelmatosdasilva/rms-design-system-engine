// The engine run twice on the same project, nothing changed between, writes the same files: a deterministic check that
// wrote different files from the same input would not be one, and a team would see a change in its history that
// nothing caused. Only the times a run stamps may differ, and they are evened out before the files are compared.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { tempDir } from './helpers.mjs';

const FIXTURES = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');
// A time a run stamps (an ISO date-time, a date, a time of day), and how long a step took, said the same on both runs.
const TIMES = [
  [/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?/g, '<time>'],
  [/\b\d{1,2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]* \d{4}(,? \d{1,2}:\d{2})?/g, '<day>'],
  [/\b\d+(\.\d+)?\s?(ms|s)\b(?= (to|in|for)\b)/g, '<took>'],
];
const even = (text) => TIMES.reduce((t, [re, to]) => t.replace(re, to), text);
const tree = (root, skip = () => false) => {
  const out = new Map();
  const walk = (d) => {
    for (const f of readdirSync(d)) {
      const p = join(d, f), rel = relative(root, p);
      if (skip(rel)) continue;
      if (statSync(p).isDirectory()) walk(p);
      else {
        const buf = readFileSync(p);
        out.set(rel, /\.(json|md|css|scss|html|js|mjs|txt|diff|svg|ya?ml)$/i.test(f) ? even(buf.toString('utf8')) : createHash('sha256').update(buf).digest('hex'));
      }
    }
  };
  walk(root);
  return out;
};
// Each file that differs, with where it first does, so a failure says what changed and not only that something did.
const differing = (a, b) => [...new Set([...a.keys(), ...b.keys()])].filter((k) => a.get(k) !== b.get(k)).sort().map((k) => {
  const x = a.get(k) ?? '', y = b.get(k) ?? '';
  let i = 0; while (i < x.length && x[i] === y[i]) i++;
  return `${k} at ${i}: ${JSON.stringify(x.slice(Math.max(0, i - 60), i + 60))} → ${JSON.stringify(y.slice(Math.max(0, i - 60), i + 60))}`;
});

test('every token format, made twice from one dictionary, is the same text', async () => {
  const { fromVariables } = await import('../lib/token-exports.mjs');
  const { filesFor, ALL } = await import('../lib/token-export-run.mjs');
  const vars = [
    { figma: 'blue/500', var: '--blue-500', type: 'colour', collection: 'Primitives', modes: ['Value'], values: ['#2b5cff'] },
    { figma: 'brand/fill', var: '--brand-fill', type: 'colour', collection: 'Theme', modes: ['Light', 'Dark'], values: ['#2b5cff', '#88a9ff'], aliases: ['blue/500', null] },
    { figma: 'type/body/size', var: '--type-body-size', type: 'typography', collection: 'Size', modes: ['Phone', 'Desktop'], values: ['14px', '16px'] },
    { figma: 'card/shadow/display', var: null, type: 'boolean', collection: 'Theme', modes: ['Light', 'Dark'], values: ['true', 'false'] },
  ];
  const once = () => filesFor(ALL, fromVariables(vars, { name: 'Acme DS' }).tokens, { name: 'Acme DS' }).files.map((f) => [f.file, f.text]);
  assert.deepEqual(once(), once());
});

for (const fixture of ['demo-ds', 'tidepool-figma']) {
  test(`${fixture}: the contracts and every view written beside them are the same files on a second run`, async () => {
    const { generateContracts } = await import('../lib/contract-gen.mjs');
    const dir = tempDir('twice-contracts-');
    cpSync(join(FIXTURES, fixture), dir, { recursive: true });
    const cfg = JSON.parse(readFileSync(join(dir, 'ds-config.json'), 'utf8'));
    await generateContracts(dir, cfg, {});
    const first = tree(join(dir, 'contracts'));
    assert.ok(first.size > 0, 'the run wrote contracts');
    await generateContracts(dir, cfg, {});
    assert.deepEqual(differing(first, tree(join(dir, 'contracts'))), []);
  });
}

// The font services answered here, the same each time: a network that fails for one of the two builds leaves that page
// its link in place of the font, and that is the network's difference, not the engine's.
const fontService = async (url) => /fonts\.googleapis\.com/.test(String(url))
  ? new Response('/* latin */\n@font-face { font-family: "Sample"; src: url(https://fonts.gstatic.com/s/sample.woff2) format("woff2"); }')
  : /\.woff2(\?|$)/.test(String(url)) ? new Response(new Uint8Array([119, 79, 70, 50])) : new Response('', { status: 404 });

test('demo-ds: the control center, built twice, is the same files', async (t) => {
  t.mock.method(globalThis, 'fetch', fontService);
  const { generateControlCenter } = await import('../lib/control-center-gen.mjs');
  const dir = tempDir('twice-cc-');
  cpSync(join(FIXTURES, 'demo-ds'), dir, { recursive: true });
  // Built inside the project, as a project with its own template has it (beside its apps), and named in its settings.
  const cfg = { ...JSON.parse(readFileSync(join(dir, 'ds-config.json'), 'utf8')), controlCenter: { out: 'apps/control-center/index.html' } };
  // The page is a file, and what is published beside it (its parts, its data) is in its folder.
  const folder = join(dir, 'apps', 'control-center'), out = join(folder, 'index.html');
  await generateControlCenter(dir, cfg, { out });
  assert.ok(existsSync(out), 'the page was built');
  const first = tree(folder);
  assert.match(readFileSync(out, 'utf8'), /data-font-from="https:\/\/fonts\.googleapis\.com/, 'its font was written in');
  await generateControlCenter(dir, cfg, { out });
  assert.deepEqual(differing(first, tree(folder)), []);
});
