// A browser that starts and does not take the connection: tried again with a new one, and when none does, the check
// still writes its result file, saying why and counting nothing as checked.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { openedBrowser, writeNotChecked } from '../lib/a11y-check.mjs';
import { budget, makeFixture } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));

test('a browser that does not take the connection is let go and a new one is tried', async () => {
  const killed = [];
  let n = 0;
  const launch = async () => { const id = ++n; return { wsUrl: `ws://${id}`, kill: () => killed.push(id) }; };
  const connect = async (url) => { if (url === 'ws://1') throw new Error('DevTools socket did not open within 10s'); return { send: 'send', close: 'close' }; };
  const got = await openedBrowser('chrome', { launch, connect });
  assert.equal(got.browser.wsUrl, 'ws://2');
  assert.deepEqual(got.cdp, { send: 'send', close: 'close' });
  assert.deepEqual(killed, [1], 'the first is not left running');
});

test('when no browser takes the connection, none is left running and the last reason is given', async () => {
  const killed = [];
  let n = 0;
  const launch = async () => { const id = ++n; return { wsUrl: `ws://${id}`, kill: () => killed.push(id) }; };
  const got = await openedBrowser('chrome', { launch, connect: async () => { throw new Error('refused'); } });
  assert.equal(got.browser, null);
  assert.equal(got.error.message, 'refused');
  assert.deepEqual(killed, [1, 2]);
});

test('a stopped run writes its file only when one was asked for', () => {
  const dir = makeFixture({});
  writeNotChecked('why', { notRead: ['a'] }, ['--json-out', join(dir, 'out', 'a.json')]);
  assert.deepEqual(JSON.parse(readFileSync(join(dir, 'out', 'a.json'), 'utf8')), { notChecked: 'why', total: 0, issues: [], notRead: ['a'] });
  writeNotChecked('why', {}, []);
});

// The stand-in browser is Node, started in the browser's place: Windows starts no script by its path, and Node does not take
// Chrome's own arguments. It notes each start, so the test knows it ran and the check did not stop for another reason.
test('the check itself, with a browser that says it is ready and takes no connection, writes why', { timeout: budget(120000) }, () => {
  const dir = makeFixture({ 'page.html': '<!doctype html><html lang="en"><title>T</title><body><main><h1>Page</h1></main></body></html>', 'chrome-stand-in': '' });
  const chrome = join(dir, 'chrome-stand-in'), out = join(dir, 'a11y.json'), started = join(dir, 'started.txt'), swap = join(dir, 'swap.mjs');
  const browser = `require('node:fs').appendFileSync(${JSON.stringify(started)}, 'started\\n'); console.error('DevTools listening on ws://127.0.0.1:1/devtools/browser/none'); setTimeout(() => {}, 60000);`;
  writeFileSync(swap, [
    "import cp from 'node:child_process';",
    "import { syncBuiltinESMExports } from 'node:module';",
    'const spawn = cp.spawn;',
    `cp.spawn = (file, args, opts) => file === ${JSON.stringify(chrome)} ? spawn(process.execPath, ['-e', ${JSON.stringify(browser)}], opts) : spawn(file, args, opts);`,
    'syncBuiltinESMExports();',
  ].join('\n'));
  const r = spawnSync(process.execPath, ['--import', pathToFileURL(swap).href, join(ENGINE, 'lib', 'a11y-check.mjs'), '--url', pathToFileURL(join(dir, 'page.html')).href, '--json-out', out], { cwd: dir, encoding: 'utf8', env: { ...process.env, CHROME_PATH: chrome }, timeout: budget(100000) });
  assert.ok(existsSync(out), `${r.stdout}\n${r.stderr}`);
  assert.ok(existsSync(started), 'the stand-in browser ran');
  const said = JSON.parse(readFileSync(out, 'utf8'));
  assert.match(said.notChecked, /Chrome failed to start/);
  assert.equal(said.total, 0);
});
