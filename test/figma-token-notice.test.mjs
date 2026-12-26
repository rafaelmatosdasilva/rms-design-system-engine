// A Figma token that is no longer accepted is said where a person sees it: once in the terminal, with nothing more asked
// of Figma, and on the control center's Status page. Figma is a stand-in here, answering as it does to an expired token.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { tempDir, budget } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const TOKEN = 'figd_stand_in_7777';

function project() {
  const base = tempDir('figma-token-notice-'), dir = join(base, 'ds'), calls = join(base, 'calls.txt'), stub = join(base, 'figma.mjs');
  cpSync(join(ENGINE, 'test', 'fixtures', 'harbor-ds'), dir, { recursive: true });
  const cfg = join(dir, 'ds-config.json');
  writeFileSync(cfg, JSON.stringify({ ...JSON.parse(readFileSync(cfg, 'utf8')), figmaFileKey: 'standInKey' }, null, 2));
  writeFileSync(join(dir, '.env'), `FIGMA_TOKEN=${TOKEN}\n`);
  writeFileSync(calls, '');
  writeFileSync(stub, `import { appendFileSync } from 'node:fs';
const real = globalThis.fetch;
globalThis.fetch = async (url, o) => { if (!String(url).startsWith('https://api.figma.com/')) return real(url, o); appendFileSync(${JSON.stringify(calls)}, url + '\\n'); return new Response(JSON.stringify({ status: 403, err: 'Token has expired' }), { status: 403 }); };
`);
  const { FIGMA_TOKEN, FIGMA_ACCESS_TOKEN, ...env } = process.env;
  const run = (args) => new Promise((done) => {
    const c = spawn(process.execPath, ['--import', pathToFileURL(stub).href, join(ENGINE, 'audit.mjs'), ...args], { cwd: dir, env: { ...env, NO_COLOR: '1' } });
    let out = ''; c.stdout.on('data', (x) => { out += x; }); c.stderr.on('data', (x) => { out += x; }); c.on('close', () => done(out));
  });
  return { dir, run, asked: () => readFileSync(calls, 'utf8').split('\n').filter(Boolean) };
}

test('the audit says an expired token once, and asks Figma nothing more', { timeout: budget(300000) }, async () => {
  const p = project(), out = await p.run(['--no-a11y-bake']);
  assert.equal(out.split('The Figma token has expired').length - 1, 1, out);
  assert.match(out, /Personal access tokens\) and put it in FIGMA_TOKEN in \.env\./);
  assert.ok(!out.includes(TOKEN), 'the token is never printed');
  assert.ok(!p.asked().some((u) => /\/(components|component_sets|versions|comments)\b/.test(u)), p.asked().join('\n'));
});

test('a build says it in the terminal and keeps it for the Status page, never the token', { timeout: budget(300000) }, async () => {
  const p = project(), out = await p.run(['--control-center', '--no-a11y-bake', '--no-publish']);
  assert.match(out, /The Figma token has expired\. Create a new one/);
  const page = join(p.dir, '.design-system-engine-out', 'control-center'), assets = join(page, 'assets');
  const all = [join(page, 'index.html'), ...(existsSync(assets) ? readdirSync(assets).filter((f) => /\.js$/.test(f)).map((f) => join(assets, f)) : [])].map((f) => readFileSync(f, 'utf8')).join('\n');
  assert.match(all, /"figmaToken":\{"why":"expired","says":"The Figma token has expired"/);
  assert.ok(!all.includes(TOKEN) && !all.includes('…7777'), 'no part of the token on the page');
});
