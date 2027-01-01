// cdp.mjs — the shared headless-Chrome plumbing. Pins the browser lookup order (so adopting the
// module changes no gate's behaviour) and, when a browser is available, that a page opens, loads
// and evaluates end to end.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { budget, tempDir, standIn } from './helpers.mjs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { findChrome, playwrightChromium, launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED, sweepDeadProfiles, evaluateLarge, SLICE_CHARS, stillRunning, forceEnd, holdEmbeds, EMBED_PLAYS_MS } from '../lib/cdp.mjs';
import { patienceFor } from '../lib/a11y-check.mjs';

const none = () => null;

test('findChrome: CHROME_PATH wins, then PATH binaries; Playwright only when opted in', () => {
  const exists = (p) => p === '/x/chrome' || p === '/pw/chromium-1200/chrome-linux/chrome';
  assert.equal(findChrome({ env: { CHROME_PATH: '/x/chrome' }, exists, which: none }), '/x/chrome');
  assert.equal(findChrome({ env: {}, exists: () => false, which: (n) => (n === 'chromium' ? '/usr/bin/chromium' : null) }), '/usr/bin/chromium');
  // A Playwright install is ignored by default, so no gate starts running where it skipped before.
  const env = { PLAYWRIGHT_BROWSERS_PATH: '/pw' };
  assert.equal(findChrome({ env, exists, which: none }), null);
});

test('findChrome: DESIGN_SYSTEM_ENGINE_CHROME=none finds none, even a Mac\'s Chrome in /Applications', () => {
  const mac = (p) => p === '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  assert.equal(findChrome({ env: {}, exists: mac, which: none }), '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', 'found without the PATH');
  assert.equal(findChrome({ env: { DESIGN_SYSTEM_ENGINE_CHROME: 'none' }, exists: mac, which: () => '/usr/bin/chromium', playwright: true }), null);
});

test('findChrome: a Windows Chrome under Program Files or AppData is found without the PATH', () => {
  const at = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
  assert.equal(findChrome({ env: { PROGRAMFILES: 'C:\\Program Files' }, exists: (p) => p === at, which: none }), at);
  const own = 'D:\\Profiles\\AppData\\Local\\Google\\Chrome\\Application\\chrome.exe';
  assert.equal(findChrome({ env: { PROGRAMFILES: 'C:\\Program Files', LOCALAPPDATA: 'D:\\Profiles\\AppData\\Local' }, exists: (p) => p === own, which: none }), own);
  assert.equal(findChrome({ env: {}, exists: () => false, which: none }), null, 'no Windows folders named, none looked for');
});

test('playwrightChromium: picks the newest chromium-N build that has a binary', () => {
  const list = () => ['chromium-1100', 'chromium_headless_shell-1200', 'chromium-1200', 'ffmpeg-1'];
  const exists = (p) => p.endsWith(join('chrome-linux', 'chrome'));
  assert.equal(playwrightChromium({ env: { PLAYWRIGHT_BROWSERS_PATH: '/pw' }, exists, list }), join('/pw', 'chromium-1200', 'chrome-linux', 'chrome'));
  // On Windows, where Playwright keeps them under LOCALAPPDATA.
  const win = (p) => p.endsWith(join('chrome-win', 'chrome.exe')) && p.startsWith(join('/local', 'ms-playwright'));
  assert.equal(playwrightChromium({ env: { LOCALAPPDATA: '/local' }, exists: win, list }), join('/local', 'ms-playwright', 'chromium-1200', 'chrome-win', 'chrome.exe'));
  assert.equal(playwrightChromium({ env: {}, exists: () => false, list: () => { throw new Error('none'); } }), null);
});

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const CHROME = findChrome({ playwright: true });
test('launch, open a file:// page, wait for load and evaluate', { skip: !CHROME || typeof WebSocket === 'undefined' ? 'no Chrome available' : false, timeout: budget(60000) }, async () => {
  const dir = tempDir('cdp-test-');
  const page = join(dir, 'p.html');
  writeFileSync(page, '<!doctype html><style>:root{--gap-s:8px}</style><div id="x" style="padding:var(--gap-s)"></div>');
  const browser = await launchChrome(CHROME, { tmpPrefix: 'cdp-test-' });
  try {
    const { send, close } = await connectCDP(browser.wsUrl);
    const { targetId, sessionId } = await openPage(send, pathToFileURL(page).href);
    assert.equal(await waitForTrue(send, sessionId, FILE_PAGE_LOADED), true);
    const r = await send('Runtime.evaluate', { expression: 'getComputedStyle(document.getElementById("x")).paddingTop', returnByValue: true }, sessionId);
    assert.equal(r.result.value, '8px');
    await assert.rejects(() => send('No.suchMethod'), /No\.suchMethod/);
    await send('Target.closeTarget', { targetId });
    close();
    // A call on a closed socket fails at once, never waits out its timeout (a huge answer closes the socket).
    await new Promise((r) => setTimeout(r, 200));
    const t0 = Date.now();
    await assert.rejects(() => send('Runtime.evaluate', { expression: '1' }, sessionId), /connection closed/);
    assert.ok(Date.now() - t0 < 1000);
  } finally { browser.kill(); }
});

// A browser that outlives its run is how a machine comes to look like a failing engine: after a day of runs there
// were forty headless Chromes holding three gigabytes, and every later run read as slow for it. Two halves: the run
// A browser that outlives its run is how a machine comes to look like a failing engine: after a day of runs there
// were forty headless Chromes holding three gigabytes, and every later run read as slow for it. Two halves: the run
// must be able to end while a browser is open, and the browser must not survive the run that opened it.
//
// Watched by the one process this test started, never by counting the machine's browsers: the suite runs many files
// at once, each with browsers of its own, and a global count would read theirs as this one's leak. A test that
// asserts on what it does not control is the very fault this one exists to catch.
// Each call on a page that closed waited out its own thirty seconds: a check stopped by its time limit lost its report.
test('a call still running on a page that closes ends then, and one on another page goes on', { skip: !CHROME || typeof WebSocket === 'undefined' ? 'no Chrome available' : false, timeout: budget(120000) }, async () => {
  const browser = await launchChrome(CHROME);
  try {
    // A timeout longer than the test's own: only the page closing can end the call.
    const { send, close } = await connectCDP(browser.wsUrl, { timeoutMs: budget(600000) });
    const [a, b] = [await openPage(send, 'about:blank'), await openPage(send, 'about:blank')];
    const never = send('Runtime.evaluate', { expression: 'new Promise(() => {})', awaitPromise: true }, a.sessionId).then(() => 'answered', (e) => e.message);
    const later = send('Runtime.evaluate', { expression: 'new Promise((r) => { window.go = r; })', awaitPromise: true, returnByValue: true }, b.sessionId);
    await send('Target.closeTarget', { targetId: a.targetId });
    assert.match(await never, /^Runtime\.evaluate: (Session with given id not found|Inspected target navigated or closed)/);
    await send('Runtime.evaluate', { expression: 'window.go(7)' }, b.sessionId);
    assert.equal((await later).result.value, 7);
    close();
  } finally { browser.kill(); }
});

test('a browser never outlives the run that opened it, and never holds it open', { skip: CHROME ? false : 'no Chrome available', timeout: budget(120000) }, async () => {
  const { execFileSync } = await import('node:child_process');
  const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };

  const began = Date.now();
  // A run that opens a browser and ends without closing it: the forgetful caller this guards against. It prints the
  // browser's own process id, which is what this test then follows.
  const out = execFileSync(process.execPath, ['--input-type=module', '-e', `
    import { launchChrome } from ${JSON.stringify(pathToFileURL(join(ENGINE, 'lib', 'cdp.mjs')).href)};
    const r = await launchChrome(${JSON.stringify(CHROME)});
    if (!r.wsUrl.startsWith('ws://')) throw new Error('no socket');
    console.log(r.chrome.pid);
  `], { encoding: 'utf8', timeout: 90000 });
  const took = Date.now() - began;
  const pid = Number(String(out).trim().split('\n').pop());
  assert.ok(Number.isInteger(pid) && pid > 0, `no browser process id printed: ${out}`);

  // It ended on its own: before this, a child with a pipe kept Node's loop alive and the run waited for a browser
  // nobody was using. Generous, because the launch itself is a real Chrome start.
  assert.ok(took < 60000, `the run took ${Math.round(took / 1000)}s to end while a browser was open`);

  // And it took that browser with it. Given time, and scaled: the kill is sent as the run exits, and a browser on a
  // machine running the rest of the suite takes longer to go than one on a quiet machine. Five fixed seconds was
  // enough alone and not under a full run — the same wrong assumption this suite keeps being taught out of.
  const gone = Date.now() + budget(15000);
  while (alive(pid) && Date.now() < gone) await new Promise((r) => setTimeout(r, 100));
  assert.equal(alive(pid), false, `the browser this run opened (pid ${pid}) outlived it`);
});

// Chrome writes its profile until it has shut down, so a profile deleted at once was written again: a folder left per
// browser, and the folder Chrome keeps its socket in, until a disk filled with them.
test('a browser killed leaves neither its profile nor its socket folder behind', { skip: !CHROME || typeof WebSocket === 'undefined' ? 'no Chrome available' : false, timeout: budget(60000) }, async () => {
  const { readlinkSync, existsSync } = await import('node:fs');
  const browser = await launchChrome(CHROME, { tmpPrefix: 'cdp-kill-' });
  // Chrome on Windows keeps no socket link, so there no socket folder can be left behind (existsSync(null) is false).
  const socketDir = (() => { try { return dirname(readlinkSync(join(browser.userDataDir, 'SingletonSocket'))); } catch { return process.platform === 'win32' ? null : assert.fail('no SingletonSocket link'); } })();
  browser.kill();
  // Gone once Chrome and its helpers have exited: a busy machine takes longer than an idle one.
  for (let i = 0; i < 50 && (existsSync(browser.userDataDir) || existsSync(socketDir)); i++) await new Promise((r) => setTimeout(r, 100));
  assert.equal(existsSync(browser.userDataDir), false, 'the profile was left behind');
  assert.equal(existsSync(socketDir), false, 'the socket folder was left behind');
});

// A run killed outright never reaches its exit handler: its browser lives on, orphaned, on a profile nobody deletes.
// The next browser any run starts ends it and deletes its profile and socket folder.
test('a run killed before it cleaned up has its browser ended and its folders swept by the next', { skip: !CHROME || typeof WebSocket === 'undefined' ? 'no Chrome available' : false, timeout: budget(60000) }, async () => {
  const { spawn } = await import('node:child_process');
  const { readlinkSync, existsSync } = await import('node:fs');
  const cdp = pathToFileURL(join(ENGINE, 'lib', 'cdp.mjs')).href;
  const run = spawn(process.execPath, ['--input-type=module', '-e',
    `import { launchChrome } from ${JSON.stringify(cdp)}; const b = await launchChrome(${JSON.stringify(CHROME)}, { tmpPrefix: 'cdp-orphan-' }); console.log(b.userDataDir + '\\t' + b.chrome.pid); setInterval(() => {}, 1000);`]);
  const [dir, chromePid] = await new Promise((resolve, reject) => {
    let out = '';
    run.stdout.on('data', (d) => { out += d; if (out.includes('\n')) resolve(out.trim().split('\t')); });
    run.on('exit', () => reject(new Error('the run ended before its browser started')));
  });
  const socketDir = (() => { try { return dirname(readlinkSync(join(dir, 'SingletonSocket'))); } catch { return process.platform === 'win32' ? null : assert.fail('no SingletonSocket link'); } })();   // none on Windows
  run.kill('SIGKILL');
  await new Promise((r) => run.on('exit', r));
  // Swept by this call, or already by another run's start on the same machine (every launch sweeps first): either way
  // the folders are gone, which is what is asked.
  assert.ok(sweepDeadProfiles() >= 1 || !existsSync(dir), 'the dead run\'s profile was swept');
  assert.equal(existsSync(dir), false, 'the profile was left behind');
  assert.equal(existsSync(socketDir), false, 'the socket folder was left behind');
  // Ended, not yet gone: a browser takes a moment to exit once it is told to, longer on a busy machine.
  let gone = false;
  for (let i = 0; i < 50 && !gone; i++) { try { process.kill(Number(chromePid), 0); await new Promise((r) => setTimeout(r, 100)); } catch { gone = true; } }
  assert.ok(gone, 'the orphaned browser was left running');
});

// A busy machine can take longer than the limit to start a browser once: a start that timed out is tried once more,
// and one that cannot work (no browser there) fails at once.
test('a browser start that timed out is tried once more; one that cannot start is not', { timeout: budget(30000) }, async () => {
  const dir = tempDir('cdp-retry-');
  const count = join(dir, 'count');
  // The first start says nothing (it times out); the second announces its socket. Three seconds to announce it, scaled
  // as every timed test is (budget): a machine running several suites at once took more than three only to start Node,
  // and the first start still times out, since it says nothing for longer than that.
  const fake = standIn(dir, 'chrome', `const fs = require('node:fs');
if (fs.existsSync(${JSON.stringify(count)})) process.stderr.write('DevTools listening on ws://127.0.0.1:1/devtools/browser/x\\n');
else fs.writeFileSync(${JSON.stringify(count)}, '');
setTimeout(() => {}, ${budget(5000)});
`);
  const b = await launchChrome(fake, { timeoutMs: budget(3000), retryAfterMs: 10 });
  assert.match(b.wsUrl, /^ws:\/\/127\.0\.0\.1:1\//);
  b.kill();
  await assert.rejects(launchChrome(join(dir, 'no-such-browser'), { timeoutMs: 500, retryAfterMs: 10 }), /could not start|exited/);
});

// A large answer read back in slices (evaluateLarge). Node's own WebSocket closes on a message over about 4 MB, and a
// large library's cases and CSS came to more, so every component fell back to its template's markup, unsaid.
// The same text, made in the page and here: quotes, backslashes, control characters, accents, and characters outside
// the BMP placed so some slice would end between their two halves.
const BIG_TEXT = `(() => { const bits = ['"', '\\\\', '\\n', '\\u0001', 'é', 'ção', '日本', '😀', 'a'.repeat(997)]; let s = ''; for (let i = 0; s.length < 6 * 1024 * 1024; i++) s += bits[i % bits.length] + (i % 7 === 0 ? '🟡' : ''); return s; })()`;
const bigHere = () => (0, eval)(BIG_TEXT);

test('a large answer comes back whole and unchanged, in slices under the connection\'s limit', { skip: !CHROME || typeof WebSocket === 'undefined' ? 'no Chrome available' : false, timeout: budget(120000) }, async () => {
  const browser = await launchChrome(CHROME, { tmpPrefix: 'cdp-test-' });
  try {
    const { send, close } = await connectCDP(browser.wsUrl);
    const { sessionId } = await openPage(send, 'about:blank');
    let most = 0;
    const watched = async (m, p, sid) => { const r = await send(m, p, sid); most = Math.max(most, Buffer.byteLength(JSON.stringify(r ?? null))); return r; };
    const out = await evaluateLarge(watched, sessionId, BIG_TEXT);
    const want = bigHere();
    assert.ok(want.length > 6 * 1024 * 1024);
    assert.equal(out.length, want.length);
    assert.ok(out === want, 'every character as the page made it');
    assert.ok(most < 2 * 1024 * 1024, `each message under 2 MB (largest ${most})`);
    // A promise, a value that is not a string, and an expression that throws.
    assert.equal(await evaluateLarge(send, sessionId, 'Promise.resolve("ok")'), 'ok');
    assert.equal(await evaluateLarge(send, sessionId, '({ a: [1, "é"] })'), '{"a":[1,"é"]}');
    assert.equal(await evaluateLarge(send, sessionId, '(() => { throw new Error("no") })()'), null);
    // Nothing left behind in the page.
    const left = await send('Runtime.evaluate', { expression: 'Object.keys(globalThis).filter((k) => k.startsWith("__dseLarge")).length', returnByValue: true }, sessionId);
    assert.equal(left.result.value, 0);
    close();
  } finally { browser.kill(); }
});

test('a call is given longer on a long page: what was too slow before is answered, and never less than it had', { skip: !CHROME || typeof WebSocket === 'undefined' ? 'no Chrome available' : false, timeout: budget(60000) }, async () => {
  assert.deepEqual([undefined, 800, 5000, 25000, 59000, 1e6].map(patienceFor), [30000, 30000, 30000, 110000, 240000, 240000]);
  const browser = await launchChrome(CHROME, { tmpPrefix: 'cdp-patience-' });
  try {
    const { send, close, patience } = await connectCDP(browser.wsUrl, { timeoutMs: 3000 });
    const { sessionId } = await openPage(send, 'about:blank');
    const slow = () => send('Runtime.evaluate', { expression: 'new Promise((r) => setTimeout(() => r(7), 4000))', awaitPromise: true, returnByValue: true }, sessionId);
    await assert.rejects(slow(), /no answer within 3s/);
    patience(60000); patience(10);
    assert.equal((await slow()).result.value, 7);
    close();
  } finally { browser.kill(); }
});

test('a slice never ends between the two halves of a character, and a page that stops answering ends the read', async () => {
  // A stand-in page: keeps the string, answers each slice as the page would.
  const page = (text, { failAt = Infinity } = {}) => {
    let calls = 0;
    return async (method, { expression, functionDeclaration, arguments: args = [] }) => {
      if (++calls > failAt) throw new Error(`${method}: no answer`);
      if (method === 'Runtime.evaluate') return { result: { type: 'object', objectId: 'page' } };
      // Runtime.callFunctionOn: the fixed function, run with its values, as the page runs it.
      const fn = new Function(`return (${functionDeclaration});`)();
      return { result: { value: await fn(...args.map((a) => a.value)) } };
    };
  };
  const text = 'a' + '😀'.repeat(5);   // a high surrogate at every even index after the first
  for (const slice of [2, 3, 4]) assert.equal(await evaluateLarge(page(text), 's', JSON.stringify(text), { slice }), text, `slice ${slice}`);
  await assert.rejects(() => evaluateLarge(page('x'.repeat(10), { failAt: 3 }), 's', JSON.stringify('x'.repeat(10)), { slice: 3 }), /no answer/);
  assert.ok(SLICE_CHARS * 6 < 4 * 1024 * 1024, 'a slice stays under the limit even with every character escaped');
});

// Windows gives an ended process's id to the next process that starts. Chrome that had already ended was force-ended
// again by its old id, which by then was another test's check: three accessibility tests failed at once on CI with
// nothing printed (13 and 14 December 2026). Firefox was already ended only while running; Chrome now is too.
test('on Windows a browser is force-ended by its id only while it is still running', () => {
  const calls = [], run = (cmd, args) => { calls.push([cmd, ...args]); };
  const running = { pid: 4321, exitCode: null, signalCode: null };
  assert.equal(stillRunning(running), true);
  assert.equal(forceEnd(running, { platform: 'win32', run }), true);
  assert.deepEqual(calls, [['taskkill', '/pid', '4321', '/F']]);
  for (const ended of [{ pid: 4321, exitCode: 0, signalCode: null }, { pid: 4321, exitCode: null, signalCode: 'SIGTERM' }, { pid: undefined, exitCode: null, signalCode: null }, null]) {
    assert.equal(stillRunning(ended), false);
    assert.equal(forceEnd(ended, { platform: 'win32', run }), false);
  }
  assert.equal(forceEnd(running, { platform: 'linux', run }), false, 'a signal ends it elsewhere');
  assert.equal(calls.length, 1, 'an id no longer the browser\'s is never ended');
  // Both browsers go through it: no taskkill of their own.
  for (const f of ['cdp.mjs', 'bidi.mjs']) assert.equal(readFileSync(new URL(`../lib/${f}`, import.meta.url), 'utf8').split("'taskkill'").length - 1, f === 'cdp.mjs' ? 1 : 0, f);
});

test("another site's page inside the one read draws, then holds still until its size changes, and the page's own frames play on", { skip: !CHROME, timeout: budget(60000) }, async () => {
  const { createServer } = await import('node:http');
  const plays = (who) => `<script>let n = 0; const f = () => { n++; parent.postMessage(['${who}', n], '*'); requestAnimationFrame(f); }; requestAnimationFrame(f)</script>`;
  let port; const server = createServer((q, a) => { a.setHeader('content-type', 'text/html'); a.end(q.url === '/' ? `<script>const seen = {}; onmessage = (e) => { seen[e.data[0]] = e.data[1]; }</script><iframe id="away" src="http://localhost:${port}/away"></iframe><iframe src="/near"></iframe>` : plays(q.url.slice(1))); });
  await new Promise((r) => server.listen(0, r)); port = server.address().port;
  const chrome = await launchChrome(CHROME, { tmpPrefix: 'dse-embeds-' });
  try {
    const { send, on } = await connectCDP(chrome.wsUrl), { sessionId } = await openPage(send, 'about:blank');
    await holdEmbeds(send, on, sessionId); await send('Page.navigate', { url: `http://127.0.0.1:${port}/` }, sessionId);
    const read = async () => JSON.parse((await send('Runtime.evaluate', { expression: 'JSON.stringify(seen)', returnByValue: true }, sessionId)).result.value);
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    assert.ok(await waitForTrue(send, sessionId, 'typeof seen === "object" && seen.away > 0 && seen.near > 0', { attempts: 400 }), 'both draw');
    await wait(EMBED_PLAYS_MS + 700); const held = await read(); await wait(500); const later = await read();
    assert.equal(later.away, held.away, 'held still'); assert.ok(later.near > held.near, 'the page\'s own plays on');
    await send('Runtime.evaluate', { expression: "document.getElementById('away').style.width = '400px'" }, sessionId); await wait(400);
    assert.ok((await read()).away > later.away, 'drawn again at its new size');
  } finally { chrome.kill(); server.close(); }
});

test('a browser that answers late is waited for, as long as any other call', async () => {
  const { createServer } = await import('node:net');
  const { connectCDP: connect } = await import('../lib/cdp.mjs');
  const held = [], server = createServer((s) => held.push(s));   // takes the connection and never answers
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  try {
    const t0 = Date.now();
    await assert.rejects(connect(`ws://127.0.0.1:${server.address().port}/`, { timeoutMs: 1500 }), /did not open within 2s/);
    assert.ok(Date.now() - t0 >= 1400, 'it waited the time it was given');
  } finally {
    for (const s of held) s.destroy();
    server.close();
  }
});
