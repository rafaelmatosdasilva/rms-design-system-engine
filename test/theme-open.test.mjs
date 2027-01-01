// A theme read from Figma opens the control center with what was read (lib/theme-open.mjs). No browser is opened here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { gunzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { exportTokens, nextLines, readWithRunner } from '../lib/token-export-run.mjs';
import { openTheme, pageAsked, pageWith } from '../lib/theme-open.mjs';
import { tempDir } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));

test('the address asked for is a page, without its own #', () => {
  assert.equal(pageAsked('https://example.com/cc/index.html#tokens'), 'https://example.com/cc/index.html');
  assert.equal(pageAsked('file:///a%20b/index.html'), 'file:///a%20b/index.html');
  for (const no of ['javascript:alert(1)', 'data:text/html,x', 'index.html', '', null]) assert.equal(pageAsked(no), null, String(no));
});

test('the values travel after the #, which no server is sent', () => {
  const at = pageWith('https://example.com/cc/', { name: 'Reef', text: '{ "a": 1 }' }), [before, after] = at.split('#');
  assert.equal(before, 'https://example.com/cc/');
  assert.deepEqual(JSON.parse(gunzipSync(Buffer.from(after.split('=')[1], 'base64url'))), { name: 'Reef', tokens: { a: 1 } });
});

test('each system opens the engine\'s own file, never the address, and a computer that cannot says why', () => {
  const dir = tempDir('theme-open-'), ran = [];
  for (const platform of ['darwin', 'win32', 'linux']) assert.equal(openTheme({ page: 'https://example.com/</script>', name: 'x', text: '{}', dir, platform, run: (c, a) => { ran.push([c, ...a]); return { status: 0 }; } }).ok, true);
  const file = join(dir, 'open-theme.html');
  assert.deepEqual(ran, [['open', file], ['explorer.exe', file], ['xdg-open', file]]);
  assert.equal(readFileSync(file, 'utf8').match(/<\/script>/g).length, 1, 'an address cannot end the script it is in');
  assert.deepEqual(openTheme({ page: 'https://example.com/', text: '{}', dir, platform: 'linux', run: () => ({ error: { code: 'ENOENT' } }) }), { ok: false, file, why: 'xdg-open is not on this computer' });
});

test('another file in front of figma-cli: Figma Console MCP reads the linked one, else the Figma tool of the session does', async () => {
  const cfg = { figmaFileKey: 'AcmeKey0123456' }, fc = { captureWithFigmaCli: async (_, __, o) => ({ ok: true, via: o.via }) };
  const runner = (via, key) => ({ via, close() {}, run: async () => key }), cli = runner('figma-cli', 'OtherKey0123456');
  const read = (next, route = 'auto') => readWithRunner('.', '.', cfg, { fc, src: { figmaRouteChoice: () => route, figmaRunner: async (_, __, o) => (o.cliAnswers ? next : cli) } });
  assert.deepEqual([(await read(runner('Figma Console MCP', 'AcmeKey0123456'))).via], ['Figma Console MCP']);
  for (const none of [null, { error: 'did not answer' }, runner('Figma Console MCP', 'OtherKey0123456')]) assert.deepEqual(await read(none), { other: 'OtherKey0123456' });
  assert.match((await read(null, 'figma-cli')).error, /another file open/, 'figma-cli alone was chosen');
  const r = await exportTokens({ link: 'https://www.figma.com/design/AcmeKey0123456/Acme', as: 'theme', cwd: tempDir('theme-open-next-'), env: {}, deps: { readWithRunner: async () => ({ other: 'OtherKey0123456' }) } });
  assert.ok(r.next.length); assert.match(nextLines(r, '.').join('\n'), /figma-cli has another file open\)[\s\S]*use_figma, file key AcmeKey0123456/);
});

test('--open is refused without a page, or with another format', () => {
  const run = (...a) => spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--export-tokens', 'https://www.figma.com/design/AcmeKey0123456/Acme', ...a], { cwd: tempDir('theme-open-run-'), encoding: 'utf8' });
  const a = run('--as', 'theme', '--open', 'javascript:x'), b = run('--as', 'css', '--open', 'https://example.com/');
  assert.deepEqual([a.status, b.status], [2, 2]); assert.match(a.stdout, /needs the address of the control center/); assert.match(b.stdout, /goes with --as theme alone/);
});
