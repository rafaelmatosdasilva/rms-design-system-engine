// cdp.mjs - the one shared headless-Chrome launcher + DevTools Protocol client.
//
// Every browser-backed check (Gate [16] rendered parity, the a11y check, the code capture)
// used to carry its own copy of: find Chrome, launch it headless, wait for the DevTools
// socket, a tiny JSON-RPC `send`, open a page, and poll until it has loaded. Two copies had
// already drifted (different load guards and timeouts). This module is that code once.
//
// No npm dependencies: Node >= 22's built-in WebSocket. Callers keep their own policy
// (timeouts, what "loaded" means, skip vs fail when Chrome is missing); this module only
// provides the mechanics, so adopting it changes no check's behaviour.

import { existsSync, mkdtempSync, rmSync, readdirSync, readlinkSync } from 'node:fs';
import { join, dirname, win32 } from 'node:path';
import { tmpdir, homedir } from 'node:os';
import { spawn, spawnSync } from 'node:child_process';
import { onPath } from './project-bin.mjs';

// Chromium builds Playwright installs, newest first. Only consulted when a caller opts in
// (`playwright: true`), so a machine that merely has Playwright installed does not suddenly
// start running browser gates that skipped before.
export function playwrightChromium({ env = process.env, exists = existsSync, list = readdirSync } = {}) {
  // Where Playwright keeps its browsers: the folder a setting names, then Linux's, macOS's and Windows' own.
  const roots = [env.PLAYWRIGHT_BROWSERS_PATH, join(homedir(), '.cache', 'ms-playwright'), join(homedir(), 'Library', 'Caches', 'ms-playwright'), env.LOCALAPPDATA && join(env.LOCALAPPDATA, 'ms-playwright')].filter(Boolean);
  const bins = ['chrome-linux/chrome', 'chrome-mac/Chromium.app/Contents/MacOS/Chromium', 'chrome-win/chrome.exe'];
  for (const root of roots) {
    let dirs;
    try { dirs = list(root).filter((d) => /^chromium-\d+$/.test(d)).sort((a, b) => +b.split('-')[1] - +a.split('-')[1]); } catch { continue; }
    for (const d of dirs) for (const b of bins) { const p = join(root, d, b); if (exists(p)) return p; }
  }
  return null;
}

// Find a Chrome/Chromium binary. Order: CHROME_PATH, the macOS bundles, the Windows installs, then binaries on
// PATH, then (opt-in) a Playwright Chromium.
export function findChrome({ env = process.env, exists = existsSync, which = whichBin, playwright = false } = {}) {
  // DESIGN_SYSTEM_ENGINE_CHROME=none: no Chrome, wherever one is installed (a Mac's /Applications is found without the
  // PATH, so hiding it from the PATH is not enough). A run meant to read the code without a browser sets it.
  if (env.DESIGN_SYSTEM_ENGINE_CHROME === 'none') return null;
  const absolute = [
    env.CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    // Windows puts Chrome under Program Files (for every user) or the person's own AppData, never on the PATH, so a
    // Windows computer found none and NVDA had no page to read (screen-reader.mjs).
    ...[env.PROGRAMFILES, env['ProgramFiles(x86)'], env.LOCALAPPDATA].filter(Boolean).map((d) => win32.join(d, 'Google', 'Chrome', 'Application', 'chrome.exe')),
  ].filter(Boolean);
  for (const p of absolute) if (exists(p)) return p;
  for (const name of ['google-chrome', 'google-chrome-stable', 'chromium-browser', 'chromium']) {
    const p = which(name);
    if (p) return p;
  }
  return playwright ? playwrightChromium({ env, exists }) : null;
}

// A browser on the PATH, found on every system (project-bin.mjs onPath: Windows has no which).
function whichBin(name) { return onPath(name); }

// A process and every process under it, read once from ps (Chrome's helpers: renderers, the network service, the crash
// reporter), and any process whose command names `marker` (on Linux the crash reporter leaves the tree). Without ps,
// the process alone.
// Every process as "pid ppid command" lines: ps on macOS and Linux, and on Windows, which has no ps, the same three
// read from Win32_Process through PowerShell. → the text, or null when neither answers.
export function processRows() {
  const r = process.platform === 'win32'
    ? spawnSync('powershell', ['-NoProfile', '-Command', 'Get-CimInstance Win32_Process | ForEach-Object { "$($_.ProcessId) $($_.ParentProcessId) $($_.CommandLine)" }'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 20000 })
    : spawnSync('ps', ['-A', '-o', 'pid=,ppid=,args='], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return r.error || r.status !== 0 ? null : r.stdout;
}
export function processTree(pid, marker = null) {
  const rows = processRows();
  if (rows == null) return [pid];
  const kids = new Map(), named = [];
  for (const line of rows.split(/\r?\n/)) {
    const m = /^\s*(\d+)\s+(\d+)\s(.*)$/.exec(line);
    if (!m) continue;
    kids.set(Number(m[2]), [...(kids.get(Number(m[2])) || []), Number(m[1])]);
    if (marker && m[3].includes(marker)) named.push(Number(m[1]));
  }
  // Windows keeps a process's parent id after that parent has ended, and gives the id to the next process that
  // starts: walked by parent there, a browser's tree could take in a process it never started, the CI runner's own
  // among them (two runners were lost so). On Windows only the browser and what names its profile are its own: every
  // Chrome helper carries --user-data-dir.
  const tree = [pid];
  if (process.platform !== 'win32') for (let i = 0; i < tree.length; i++) tree.push(...(kids.get(tree[i]) || []));
  return [...new Set([...tree, ...named])].filter((p) => p !== process.pid);
}

// Wait, synchronously (an exit handler may not wait any other way), until every process given has ended. Each is asked
// of ps rather than signalled, since a child Node has not reaped yet still answers a signal. Without ps, it does not wait.
export function waitGone(pids, ms = 3000) {
  const pause = new Int32Array(new SharedArrayBuffer(4));
  for (const end = Date.now() + ms; Date.now() < end; Atomics.wait(pause, 0, 0, 10)) {
    // Windows keeps no zombie to tell apart: a process there is gone once a signal 0 finds nothing.
    if (process.platform === 'win32') { if (pids.every((p) => !alive(p))) return true; continue; }
    const r = spawnSync('ps', ['-p', pids.join(','), '-o', 'stat='], { encoding: 'utf8' });
    if (r.error) return false;
    if (r.stdout.split('\n').every((l) => !l.trim() || l.trim().startsWith('Z'))) return true;
  }
  return false;
}

// A browser this run started and has not seen end. Its process id is its own only until then: Windows gives an ended
// process's id to the next one that starts, within seconds on a busy machine.
export const stillRunning = (proc) => !!proc?.pid && proc.exitCode === null && proc.signalCode === null;
// Windows has no signal that ends a browser holding files open: taskkill does. Only a browser still running is ended
// by its id. Chrome that had already ended (closed over its own protocol, or fallen over) was ended again by an id
// Windows had since given to another process, another test's check among them, which then stopped without a word:
// on CI, three accessibility tests at once failed so, each with nothing printed, on 13 and 14 December 2026.
export function forceEnd(proc, { platform = process.platform, run = spawnSync } = {}) {
  if (platform !== 'win32' || !stillRunning(proc)) return false;
  try { run('taskkill', ['/pid', String(proc.pid), '/F'], { stdio: 'ignore', timeout: 10000 }); } catch { /* already gone */ }
  return true;
}

// Every profile carries the pid of the run that made it (rms-chrome-<pid>-<prefix>), so one left by a run that was killed
// before it could delete it is known for garbage: the next browser any run starts deletes it, with the folder Chrome
// keeps its socket in, after ending a browser still running on it (orphaned when its run died).
const PROFILE_PREFIX = 'rms-chrome-';
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };

// Profiles from before they carried their run's pid (a11y-check-Ab12Cd, …): a browser on one whose parent is gone (it
// was adopted by the system, pid 1) is an orphan of a killed run. Forty of them, some a week old, once held eight
// gigabytes on one computer and made every run slow, since no sweep knew their names.
const LEGACY_PROFILE = /^(?:a11y-check|code-capture|design-system-engine-chrome|cc-measure|visual-diff|rendered-check|screen-parity|mode-combos|prototype-render|dse-[a-z]+)-[A-Za-z0-9]{6}$/;
// A browser whose run is gone. macOS and Linux hand an orphan to pid 1. Windows leaves it its dead parent's id, so there
// it is one whose parent is no longer running; a parent id already taken by another process is read as alive, which
// leaves the browser be rather than ending somebody's.
export const orphaned = (browser, rows) => browser.ppid === 1 || !rows.some((r) => r.pid === browser.ppid);
export function legacyOrphans(base = tmpdir(), { ps = () => processRows() ?? '', list = () => readdirSync(base) } = {}) {
  const dirs = list().filter((n) => LEGACY_PROFILE.test(n)).map((n) => join(base, n));
  if (!dirs.length) return [];
  const rows = String(ps()).split(/\r?\n/).map((l) => /^\s*(\d+)\s+(\d+)\s(.*)$/.exec(l)).filter(Boolean).map((m) => ({ pid: Number(m[1]), ppid: Number(m[2]), args: m[3] }));
  const out = [];
  for (const dir of dirs) {
    const using = rows.filter((r) => r.args.includes(`--user-data-dir=${dir}`));
    const browser = using.find((r) => /--headless/.test(r.args) && !/--type=/.test(r.args));
    if (!using.length) out.push({ dir, pids: [] });
    else if (browser && orphaned(browser, rows)) out.push({ dir, pids: using.map((r) => r.pid) });
  }
  return out;
}

export function sweepDeadProfiles(base = tmpdir()) {
  let swept = 0;
  try {
    for (const { dir, pids } of legacyOrphans(base)) {
      for (const pid of pids) try { process.kill(pid, 'SIGKILL'); } catch { /* already gone */ }
      if (pids.length) waitGone(pids, 1000);
      try { rmSync(dir, { recursive: true, force: true }); } catch { /* best effort */ }
      swept++;
    }
  } catch { /* never in the way of a launch */ }
  for (const n of readdirSync(base)) {
    const m = n.startsWith(PROFILE_PREFIX) && /^rms-chrome-(\d+)-/.exec(n);
    if (!m || Number(m[1]) === process.pid || alive(Number(m[1]))) continue;
    const dir = join(base, n);
    let socketDir = null;
    try { socketDir = dirname(readlinkSync(join(dir, 'SingletonSocket'))); } catch { /* never started */ }
    // Every process that names the profile, and what those started: a helper that does not name it writes there too.
    const named = processTree(-1, dir).filter((p) => p !== -1);
    const orphans = [...new Set(named.flatMap((p) => processTree(p, dir)))];
    if (orphans.length) {
      for (const pid of orphans) try { process.kill(pid, 'SIGKILL'); } catch { /* already gone */ }
      waitGone(orphans);
    }
    // As kill() does: the browser given its time to end, and a file still held or still being written a moment after it
    // ended retried, on every system. A browser still ending on a busy machine wrote into its profile as it was taken
    // away, and the one try there was left the profile behind.
    // Two runs that start at once sweep the same folder, and one finds it half taken away by the other: looked at again
    // until it is gone, for two seconds at most.
    const pause = new Int32Array(new SharedArrayBuffer(4));
    for (const d of [dir, socketDir]) if (d) for (let i = 0; i < 20; i++) {
      try { rmSync(d, { recursive: true, force: true, maxRetries: process.platform === 'win32' ? 20 : 3, retryDelay: 100 }); } catch { /* looked at again below */ }
      if (!existsSync(d)) break;
      Atomics.wait(pause, 0, 0, 100);
    }
    swept++;
  }
  return swept;
}

// Launch headless Chrome and resolve once its DevTools socket is listening.
// Returns { chrome, userDataDir, wsUrl, kill }. Rejects if Chrome exits first.
// Gives up after timeoutMs (default 30 s) so a Chrome that never starts cannot hang a run. A busy machine can fail
// to start one once, and that is not the same as not having one: a start that timed out, and one where Chrome began
// and then died, are both tried again after a pause that grows, as a Firefox step is (bidi.mjs). A machine with no Chrome at all
// (the spawn itself failed) is not: trying that again only makes the same answer slower.
// Chrome dying on a busy machine was read as a broken engine for a day: the suite began starting Firefox and Safari
// as well, and a run under that load lost one browser in three, each time in a different test.
const WORTH_ANOTHER_GO = /did not start within|exited before DevTools was ready/;
// Inside Codex's sandbox (it sets CODEX_SANDBOX on every command it runs there) a browser cannot register with the
// window server and aborts at startup: on a Mac each try left a crash report and could open a "quit unexpectedly"
// dialog, and an evaluation's runs left dozens in an hour. So none is started there: the launch is refused at once,
// with the reason every caller already reports as a browser that did not run.
export const SANDBOX_NO_BROWSER = 'not started: inside Codex\'s sandbox, where a browser cannot start (run the command outside the sandbox to measure in one)';
export function sandboxRefusal(env = process.env) { return env.CODEX_SANDBOX ? new Error(SANDBOX_NO_BROWSER) : null; }
// One more go was not enough. A machine carrying a whole suite is busy for minutes, not for seconds, so the second
// go met the same wall as the first and the step failed where nothing was wrong with the browser. A step gets TRIES
// goes, as a Firefox step does (bidi.mjs), with the pause and the wait both growing: a machine too busy to start
// Chrome in 30 seconds often starts it in 60, and a growing pause lets a spike pass instead of landing in it again.
// The last error says what it tried, so the next failure says more than the last.
export const TRIES = 3;
// Every browser the engine starts is started this way, so a busy machine is read the same whichever one it is:
// Chrome here, Firefox in bidi.mjs and Safari's driver in webdriver.mjs each had their own answer to it, and two of
// the three had the answer written for a machine busy for seconds.
//
//   once(timeoutMs)   one go, given that long to finish
//   again             the messages that mean a busy machine, not a browser this computer does not have
//
// Each go waits half as long again as the one before it, and is given half as long again to answer, so a spike is
// passed rather than landed in three times. The last error says what it tried, so the next failure says more than the
// last. A browser that cannot run at all (the spawn failed, the browser is not installed) is never tried again: that
// only gives the same answer later.
export async function tryLaunch(once, { again, tries = TRIES, timeoutMs, retryAfterMs = 2000 } = {}) {
  let last; const tried = [];
  for (let i = 0; i < tries; i++) {
    if (i) { const pause = Math.round(retryAfterMs * 1.5 ** (i - 1)); await new Promise((r) => setTimeout(r, pause)); tried.push(`waited ${pause / 1000}s`); }
    try { return await once(Math.round(timeoutMs * 1.5 ** i)); } catch (e) {
      if (!again.test(String(e?.message))) throw e;
      last = e;
    }
  }
  throw new Error(`${last.message} (${tries} goes on a busy machine: ${tried.join(', ')})`);
}
export async function launchChrome(chromePath, opts = {}) {
  const refused = sandboxRefusal(opts.env);
  if (refused) throw refused;
  return tryLaunch((timeoutMs) => launchOnce(chromePath, { ...opts, timeoutMs }),
    { again: WORTH_ANOTHER_GO, timeoutMs: opts.timeoutMs ?? 30000, retryAfterMs: opts.retryAfterMs ?? 2000 });
}
async function launchOnce(chromePath, { tmpPrefix = 'design-system-engine-chrome-', timeoutMs = 30000, headless = true } = {}) {
  try { sweepDeadProfiles(); } catch { /* never in the way of a launch */ }
  const userDataDir = mkdtempSync(join(tmpdir(), `${PROFILE_PREFIX}${process.pid}-${tmpPrefix}`));
  // --use-mock-keychain (macOS) and --password-store=basic (Linux): a throwaway profile never touches the person's
  // keychain, so no "Keychain Not Found" or keyring prompt appears while the engine or its tests read pages.
  // headless: false only for a screen reader, which hears only a window that is on screen (screen-reader.mjs).
  const chrome = spawn(chromePath, [
    ...(headless ? ['--headless=new'] : []), '--remote-debugging-port=0', '--no-first-run', '--no-sandbox',
    // No component updates: a throwaway profile never needs them, and each download left a folder in the temp folder.
    '--disable-gpu', '--disable-extensions', '--disable-component-update', '--use-mock-keychain', '--password-store=basic', `--user-data-dir=${userDataDir}`,
    // Every page the engine opens is one it is working in, though only one is in front: a page in a background tab keeps
    // its timers and its rendering at full speed (Chrome otherwise wakes it once a second, then once a minute).
    '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding',
    'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  // Chrome must not outlive the run that started it. kill() is the caller's to call, and a caller that throws, or a
  // test runner that ends while a page is still open, would otherwise leave a headless browser alive for ever: after
  // a day of runs on one computer there were forty of them holding three gigabytes, and every later run read as slow
  // because of it — which is exactly how a machine comes to look like a failing engine.
  // The handler is removed as soon as kill runs, so a long session that opens many browsers does not pile listeners
  // up, and everything it does is synchronous, which is all an exit handler may be.
  // Chrome writes its profile until it has shut down (a tenth of a second), so a profile deleted at once was written
  // again and left behind, a folder per browser: the profile goes only once Chrome is gone, with the folder Chrome
  // keeps its socket in, which it never deletes itself.
  const kill = () => {
    process.off('exit', kill);
    let socketDir = null;
    try { socketDir = dirname(readlinkSync(join(userDataDir, 'SingletonSocket'))); } catch { /* not started */ }
    // The helpers write to the profile too, and outlive the browser by a moment: all of them are waited for.
    const tree = stillRunning(chrome) ? processTree(chrome.pid, userDataDir) : [];
    // Windows has no ps to list the helpers by: taskkill ends the browser, and its helpers are the processes that name
    // its profile (processTree), never a tree read by parent ids Windows reuses.
    forceEnd(chrome);
    try { chrome.kill(); } catch { /* already dead */ }
    if (tree.length && !waitGone(tree)) {
      for (const pid of tree) try { process.kill(pid, 'SIGKILL'); } catch { /* already gone */ }
      waitGone(tree, 1000);
    }
    // A file Windows still holds open for a moment after its process ended is retried for up to two seconds.
    for (const d of [userDataDir, socketDir]) if (d) try { rmSync(d, { recursive: true, force: true, maxRetries: process.platform === 'win32' ? 20 : 3, retryDelay: 100 }); } catch { /* best effort */ }
  };
  process.on('exit', kill);
  try {
    const wsUrl = await new Promise((resolve, reject) => {
      let buf = '';
      chrome.stderr.on('data', (d) => {
        buf += d.toString();
        const m = buf.match(/DevTools listening on (ws:\/\/\S+)/);
        if (m) resolve(m[1]);
      });
      chrome.on('exit', () => reject(new Error(`Chrome exited before DevTools was ready:\n${buf.slice(-400)}`)));
      chrome.on('error', (e) => reject(new Error(`Chrome could not start: ${e.message}`)));
      // With what Chrome itself last said, as Firefox's start says it (bidi.mjs): a start that never came is otherwise
      // a timeout with no cause, and an evaluation on Windows lost every browser check to one nobody could read.
      const timer = setTimeout(() => { const said = buf.trim().split('\n').filter(Boolean).slice(-2).join(' | ').slice(0, 300); reject(new Error(`Chrome did not start within ${timeoutMs / 1000}s${said ? `: ${said}` : ''}`)); }, timeoutMs);
      timer.unref?.();
    });
    // Ready: from here it must not hold the run open either. A child with a pipe keeps Node's loop alive, so a run
    // whose last page was read would wait for a browser nobody is using - the suite sat for twenty minutes after its
    // final test for this. Only now, because until the socket is announced that same pipe is what the launch waits on.
    chrome.unref?.();
    chrome.stderr?.unref?.();
    return { chrome, userDataDir, wsUrl, kill };
  } catch (e) { kill(); throw e; }
}

// Connect to a DevTools socket. Returns { send, on, ws, close }.
// send(method, params, sessionId) resolves with the result or rejects with "<method>: <message>".
// Every call gives up after timeoutMs (default 30 s), and a socket that closes rejects every call
// still waiting, so a stuck page or a dead browser can never hang a run.
// on(method, fn) subscribes to a protocol event; fn(params, sessionId). Returns an unsubscribe.
// DESIGN_SYSTEM_ENGINE_CDP_MAX_MESSAGE (bytes): the connection closes on a message larger than that, as Node's own
// WebSocket does on some versions (about 4 MB on Node 24). Tests set it, so a build on any Node meets the limit a team's
// Node has.
export const TOO_BIG = 'a reply larger than this Node\'s connection takes';
export async function connectCDP(wsUrl, { timeoutMs = 30000, maxMessage = Number(process.env.DESIGN_SYSTEM_ENGINE_CDP_MAX_MESSAGE) || 0 } = {}) {
  const ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => {
    // As long as any other call: a busy computer opens it late, and that is no browser that cannot be opened.
    const timer = setTimeout(() => { rej(new Error(`DevTools socket did not open within ${Math.round(timeoutMs / 1000)}s`)); try { ws.close(); } catch { /* never opened */ } }, timeoutMs);
    timer.unref?.();
    ws.onopen = () => { clearTimeout(timer); res(); };
    ws.onerror = (e) => { clearTimeout(timer); rej(e?.error ?? new Error('DevTools socket error')); };
  });
  let msgId = 0, tooBig = false;
  const pending = new Map();
  const listeners = new Map();
  ws.onmessage = (e) => {
    if (maxMessage && Buffer.byteLength(e.data) > maxMessage) { tooBig = true; try { ws.close(); } catch { /* closing */ } return; }
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id).fn(m); pending.delete(m.id); return; }
    // A page that closed never answers what was running on it, and each of those calls waited out its whole timeout: a
    // check stopped by its time limit spent its last minute so, and lost everything it had found. They end at once, in
    // Chrome's own words for a call sent after.
    if (m.method === 'Target.detachedFromTarget') for (const [id, p] of pending) if (p.sessionId && p.sessionId === m.params?.sessionId) { pending.delete(id); p.fn({ error: { message: 'Session with given id not found.' } }); }
    if (m.method) for (const fn of listeners.get(m.method) ?? []) { try { fn(m.params, m.sessionId); } catch { /* listener error */ } }
  };
  const on = (method, fn) => {
    if (!listeners.has(method)) listeners.set(method, new Set());
    listeners.get(method).add(fn);
    return () => listeners.get(method)?.delete(fn);
  };
  // A reply past what this Node's connection takes (about 4 MB on Node 24) closes it with code 1009 while Chrome runs
  // on: said as that, so a closed connection is never taken for a browser the computer took back.
  let closed = false;
  ws.onclose = (ev) => {
    closed = true;
    const why = tooBig || ev?.code === 1009 ? `the browser connection closed: ${TOO_BIG}` : 'the browser connection closed';
    for (const [id, p] of pending) { pending.delete(id); p.fn({ error: { message: why } }); }
  };
  // A call on a closed socket fails at once: a send on it is silently dropped, so it would wait out its whole timeout.
  const send = (method, params = {}, sessionId) => new Promise((res, rej) => {
    if (closed) { rej(new Error(`${method}: the browser connection closed`)); return; }
    const id = ++msgId;
    const timer = setTimeout(() => { pending.delete(id); rej(new Error(`${method}: no answer within ${timeoutMs / 1000}s`)); }, timeoutMs);
    timer.unref?.();
    pending.set(id, { sessionId, fn: (m) => { clearTimeout(timer); return m.error ? rej(new Error(`${method}: ${m.error.message}`)) : res(m.result); } });
    try { ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) })); }
    catch (e) { clearTimeout(timer); pending.delete(id); rej(new Error(`${method}: ${e.message}`)); }
  });
  const close = () => { try { ws.close(); } catch { /* already closed */ } };
  // Nothing the engine opens is ever saved to the person's Downloads: a page's own download (a theme's Download instead,
  // say) is refused, so no run, and no test, leaves a file there.
  await send('Browser.setDownloadBehavior', { behavior: 'deny' }).catch(() => {});
  // A page of tens of thousands of elements takes longer to answer than one of a few hundred: whoever opens it says how long
  // a call may take from here on.
  const patience = (ms) => { timeoutMs = Math.max(timeoutMs, ms); };
  return { send, on, ws, close, patience };
}

// Open a page in a new target and attach a flat session with the Runtime domain enabled.
// The target opens blank so the page starts in light before its own script runs: headless Chrome takes
// prefers-color-scheme from the computer it runs on, so a page that reads it at load would come up dark on a
// dark-mode machine and light on a light one. A caller that wants dark asks for it itself, after this.
// A test run's CPU slowed for every page it opens (RMS_TEST_CPU_SLOWDOWN=3): a browser test that leans on the clock
// fails here as it would on a runner three times slower (Windows on GitHub), before the merge rather than after it.
// Unset, nothing changes. Never set by the engine itself.
export const SLOWDOWN = Math.max(1, Number(process.env.RMS_TEST_CPU_SLOWDOWN) || 1);
export const slowDown = (send, sessionId) => (SLOWDOWN > 1 ? send('Emulation.setCPUThrottlingRate', { rate: SLOWDOWN }, sessionId).catch(() => {}) : Promise.resolve());

// `before`: page code run ahead of the page's own.
// size: the window's, for a component that asks how wide the screen is as it draws. A headless window opens narrower than
// a laptop's, so one that changes from there on (tabs that fill their row) was only ever drawn as on a tablet.
export const LAPTOP = { width: 1280, height: 900 };
export async function openPage(send, url, { before = '', size = null } = {}) {
  // Each page in a window of its own: none is ever a background tab, which Chrome slows to a wake-up a second (the
  // control center's build tries its components in several pages at once).
  const { targetId } = await send('Target.createTarget', { url: 'about:blank', newWindow: true });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  await send('Runtime.enable', {}, sessionId);
  await slowDown(send, sessionId);
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] }, sessionId).catch(() => {});
  if (size) await send('Emulation.setDeviceMetricsOverride', { ...size, deviceScaleFactor: 1, mobile: false }, sessionId);
  if (before) { await send('Page.enable', {}, sessionId); await send('Page.addScriptToEvaluateOnNewDocument', { source: before }, sessionId); }
  if (url && url !== 'about:blank') await send('Page.navigate', { url }, sessionId);
  return { targetId, sessionId };
}

// Another site's page inside the one being read (a video, an animation that never ends) is shown and never judged, and
// forty of them playing leave no time to read the page around them. Each draws for a moment, then holds still: its next
// frame waits until its size changes, when it draws again. Only a frame of another site is a target of its own, so the
// page's own frames play on. on: the connection's own (connectCDP).
export const EMBED_PLAYS_MS = 1500;
const HOLD_STILL = `(() => {
  if (window.__dseHeld) return; const held = window.__dseHeld = [], ask = window.requestAnimationFrame.bind(window);
  let from = Date.now();
  const over = () => Date.now() - from > ${EMBED_PLAYS_MS};
  window.requestAnimationFrame = (fn) => (over() ? held.push(fn) && 0 : ask(fn));
  const still = () => { for (const a of document.getAnimations ? document.getAnimations() : []) try { a.pause(); } catch { /* it has none to pause */ } };
  setTimeout(still, ${EMBED_PLAYS_MS});
  addEventListener('resize', () => { from = Date.now(); for (const fn of held.splice(0)) ask(fn); });
})()`;
export async function holdEmbeds(send, on, sessionId) {
  const off = on('Target.attachedToTarget', async ({ sessionId: frame, targetInfo }, parent) => {
    if (parent !== sessionId) return;
    if (targetInfo.type === 'iframe') {
      // Not waited for: one stopped at its start answers only once it goes on, and takes them in the order they were sent.
      for (const [m, p] of [['Page.enable', {}], ['Page.addScriptToEvaluateOnNewDocument', { source: HOLD_STILL, runImmediately: true }]]) send(m, p, frame).catch(() => {});
    }
    await send('Runtime.runIfWaitingForDebugger', {}, frame).catch(() => {});
  });
  await send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: true, flatten: true, filter: [{ type: 'iframe' }] }, sessionId).catch(() => {});
  return off;
}

// A string the page makes, read back in slices. Node's own WebSocket closes the connection on a message over about
// 4 MB, so an answer one Runtime.evaluate returns whole (a large library's cases and CSS, a page's accessibility
// results) is lost on a large system. The page keeps the string, says its length, and gives it back a slice at a time:
// 256K characters stay under 2 MB even if every one is sent escaped, and a slice never ends between the two halves of
// a character outside the BMP. `expression` evaluates to a string (or a promise of one); anything else is sent as JSON.
// Resolves to null when the expression throws, as a whole answer that came back with no value did.
export const SLICE_CHARS = 256 * 1024;
let bigSeq = 0;
// Nothing is written into code here: fixed functions run in the page, the expression and the bounds handed to them as
// values (the caller's expression is run by the page as Runtime.evaluate would run it, as an expression in its global
// scope).
const KEEP = `async function (key, expression) { const v = await (0, eval)(expression); const s = typeof v === 'string' ? v : JSON.stringify(v === undefined ? null : v); globalThis[key] = s; return s.length; }`;
const SLICE = `function (key, at, step) { const s = globalThis[key]; let e = Math.min(s.length, at + step); if (e < s.length && e > at + 1) { const c = s.charCodeAt(e - 1); if (c >= 0xD800 && c <= 0xDBFF) e--; } return [e, s.slice(at, e)]; }`;
const LET_GO = 'function (key) { delete globalThis[key]; }';
export async function evaluateLarge(send, sessionId, expression, { slice = SLICE_CHARS } = {}) {
  const key = `__dseLarge${process.pid}_${++bigSeq}`, step = Math.max(2, Math.trunc(Number(slice)) || SLICE_CHARS);
  const page = await send('Runtime.evaluate', { expression: 'globalThis' }, sessionId).catch(() => null);
  const objectId = page?.result?.objectId;
  if (!objectId) return null;
  const call = (functionDeclaration, args, extra = {}) => send('Runtime.callFunctionOn', { objectId, functionDeclaration, arguments: args.map((value) => ({ value })), returnByValue: true, ...extra }, sessionId);
  const first = await call(KEEP, [key, String(expression)], { awaitPromise: true }).catch(() => null);
  if (!first || first.exceptionDetails || typeof first.result?.value !== 'number') return null;
  const n = first.result.value;
  const parts = [];
  try {
    for (let at = 0; at < n;) {
      const r = await call(SLICE, [key, at, step]);
      const [end, part] = r?.result?.value ?? [];
      if (typeof end !== 'number' || end <= at || typeof part !== 'string') throw new Error(`the page's answer could not be read back past character ${at} of ${n}`);
      parts.push(part); at = end;
    }
  } finally { await call(LET_GO, [key]).catch(() => {}); }
  return parts.join('');
}

// How long one look at a page may take to be answered.
const LOOK_MS = () => Number(process.env.DESIGN_SYSTEM_ENGINE_LOOK_MS) || 30000;

// Poll `expression` in the page until it evaluates to true. Returns true when it did.
// tolerateErrors: treat a failed evaluation (a page mid-navigation) as "not yet".
export async function waitForTrue(send, sessionId, expression, { attempts = 100, intervalMs = 50, tolerateErrors = false, misses = 3, lookMs = LOOK_MS() } = {}) {
  const harness = tolerateErrors && expression.includes('__dseHarnessReady');
  for (let i = 0, missed = 0; i < attempts; i++) {
    const call = send('Runtime.evaluate', { expression, returnByValue: true }, sessionId);
    const r = harness ? await answered(call, lookMs) : tolerateErrors ? await call.catch(goneOr) : await call;
    if (r === GONE) return false;
    if (r?.result?.value === true) return true;
    // A page of components one of them has stopped goes on without it, as waitForDrawn's does.
    missed = r === NO_ANSWER ? missed + 1 : 0;
    if (missed >= misses) { if (!(await unstick(send, sessionId, { lookMs }))) return false; missed = 0; }
    await new Promise((res) => setTimeout(res, intervalMs));
  }
  return false;
}

// What a call answers within ms, NO_ANSWER when the page is too busy to, GONE when the page has closed (nothing asked of
// it again is ever answered, so a wait on it ends there), and null when it answers with another error.
const NO_ANSWER = Symbol('no answer'), GONE = Symbol('page closed');
const goneOr = (e) => (/session with given id not found|browser connection closed/i.test(e?.message ?? '') ? GONE : null);
const answered = (call, ms) => {
  let t; const late = new Promise((r) => { t = setTimeout(() => r(NO_ANSWER), ms); });
  return Promise.race([call.catch((e) => (/no answer within/.test(e?.message ?? '') ? NO_ANSWER : goneOr(e))), late]).finally(() => clearTimeout(t));
};
// A page of components one of them has stopped: what runs is ended, the case that took longest
// (window.__dseSteps: once ended, the page may be at the next one before it is asked) is written down for it to leave
// out (STUCK in component-harness.mjs), and the page is opened again. → the case, or null when the
// page says none, or the one it says was already left out: another turn would end the same way.
export async function unstick(send, sessionId, { lookMs = LOOK_MS() } = {}) {
  await answered(send('Runtime.terminateExecution', {}, sessionId), lookMs);
  const r = await answered(send('Runtime.evaluate', { returnByValue: true, expression: `(() => {
    const steps = window.__dseSteps || [], ends = [...steps.slice(1).map((x) => x[2]), performance.now()]; if (!steps.length) return null;
    const at = steps.map((x, i) => [x[0], x[1], ends[i] - x[2]]).reduce((a, b) => (b[2] > a[2] ? b : a)).slice(0, 2);
    let l = []; try { l = JSON.parse(sessionStorage.getItem('dse-stuck')) || []; } catch { /* none yet */ }
    if (l.some((x) => x[0] === at[0] && x[1] === at[1])) return null;
    sessionStorage.setItem('dse-stuck', JSON.stringify([...l, at])); window.__dseHarnessReady = false; location.reload(); return at;
  })()` }, sessionId), lookMs);
  return r?.result?.value ?? null;
}

// A harness's page waited for as long as it goes on drawing: it is given up only once nothing in it has moved for
// `quiet` looks in a row (a minute), never for taking long. Three hundred components on a busy computer take minutes,
// and a fixed wait lost every one of them. `ceiling` ends a page that would move for ever. → true, or false.
// A component that never ends (a loop in its own code, with a value it was given) stops the page for good: no look is
// answered, so `misses` of them in a row, each given `lookMs`, say so, and the page goes on without it (unstick).
export async function waitForDrawn(send, sessionId, { quiet = 1200, ceiling = 24000, intervalMs = 50, misses = 3, lookMs = LOOK_MS() } = {}) {
  const expression = 'window.__dseHarnessReady === true || [document.getElementsByTagName("*").length, window.__dseHarnessStep || 0, performance.getEntriesByType("resource").length].join()';
  let was = null, still = 0, missed = 0;
  for (let i = 0; i < ceiling && still < quiet; i++) {
    const r = await answered(send('Runtime.evaluate', { expression, returnByValue: true }, sessionId), lookMs), now = r?.result?.value;
    if (r === GONE) return false;
    if (now === true) return true;
    missed = r === NO_ANSWER ? missed + 1 : 0;
    if (missed >= misses) { if (!(await unstick(send, sessionId, { lookMs }))) return false; missed = still = 0; was = null; continue; }
    if (now !== undefined && now !== was) { was = now; still = 0; } else still++;
    await new Promise((res) => setTimeout(res, intervalMs));
  }
  return false;
}

// A development server that finds more packages to prepare once its page is open asks the page to load again. The
// harness keeps that channel closed, so the page stands still for good: it is loaded once more, and waited for again.
export async function drawnOrReloaded(send, sessionId, opts = {}) {
  if (await waitForDrawn(send, sessionId, opts)) return true;
  await answered(send('Page.reload', {}, sessionId), opts.lookMs ?? LOOK_MS());
  return waitForDrawn(send, sessionId, opts);
}

// The load guard for a file:// page. The target's initial about:blank already reports
// readyState "complete", so readyState alone races the navigation.
// A control center page is loaded once it has drawn itself (it marks <html> cc-ready), not only once the file is read.
export const FILE_PAGE_LOADED = 'location.protocol === "file:" && document.readyState === "complete" && (!document.body.classList.contains("cc-page") || document.documentElement.classList.contains("cc-ready"))';
