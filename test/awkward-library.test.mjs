// A library built to be awkward (test/awkward.mjs). The test projects were small and tidy, the stand-ins polite and a
// failed drawing quiet, so a large library met problems no test had: an answer past the browser connection's limit,
// names Figma marks with a status and a note, a video player in every variant. This one has them all, in each
// framework the engine draws, and is built under the limit Node 24 has, whatever Node runs the tests.
//
// It uses the build tools CI lays in gitignored folders (npm ci --prefix test/.vue-tools, .react-tools, .lit-tools,
// .angular-tools).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, symlinkSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { findChrome, launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED } from '../lib/cdp.mjs';
import { readPage } from '../lib/control-center-files.mjs';
import { budget, tempDir } from './helpers.mjs';
import { NODE24_LIMIT, awkwardVue, awkwardReact, awkwardLit, awkwardAngular } from './awkward.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const CHROME = findChrome({ playwright: true });
const tools = (kind) => join(ENGINE, 'test', `.${kind}-tools`, 'node_modules');
const ready = (kind, ...pkgs) => (CHROME && typeof WebSocket !== 'undefined' && pkgs.every((p) => existsSync(join(tools(kind), p))) ? false
  : `no Chrome, or no ${kind} build tools (npm ci --prefix test/.${kind}-tools)`);
// A copy of a framework's fixture with its packages installed.
const copy = (fixture, kind, prefix) => {
  const dir = tempDir(prefix);
  cpSync(join(ENGINE, 'test', 'fixtures', fixture), dir, { recursive: true });
  symlinkSync(tools(kind), join(dir, 'node_modules'), 'dir');
  return dir;
};
// Run under the limit Node 24 has: the connection closes on a larger message.
const underLimit = async (limit, fn) => {
  const was = process.env.DESIGN_SYSTEM_ENGINE_CDP_MAX_MESSAGE;
  process.env.DESIGN_SYSTEM_ENGINE_CDP_MAX_MESSAGE = String(limit);
  try { return await fn(); } finally { if (was === undefined) delete process.env.DESIGN_SYSTEM_ENGINE_CDP_MAX_MESSAGE; else process.env.DESIGN_SYSTEM_ENGINE_CDP_MAX_MESSAGE = was; }
};
const build = (dir, env = {}) => spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center', '--no-publish', '--no-a11y-bake'],
  { cwd: dir, encoding: 'utf8', timeout: budget(900000), maxBuffer: 64 * 1024 * 1024, env: { ...process.env, NO_COLOR: '1', CHROME_PATH: CHROME, ...env } });
// What a harness answered: every component drawn, nothing broke, and more than the limit carried.
const drawnWhole = (r, names) => {
  assert.equal(r.broke, undefined, r.why);
  assert.equal(r.why, undefined, r.why);
  assert.deepEqual(Object.keys(r.markup).sort(), [...names].sort(), 'every component drawn from its code');
  const size = Buffer.byteLength(JSON.stringify({ cases: r.cases, css: r.css }));
  assert.ok(size > NODE24_LIMIT, `the answer passes the limit (${size} bytes), so it came in slices`);
};

const VUE = ready('vue', 'vite');
test('Vue: a large, untidy library is drawn whole from its code under the limit Node 24 has, and its page works', { skip: VUE, timeout: budget(1200000) }, async () => {
  const dir = copy('harbor-ds', 'vue', 'aw-vue-');
  const { names } = awkwardVue(dir);
  // Its pages read for a minute, not ten: the build ends on time, and says what it left.
  const r = build(dir, { DESIGN_SYSTEM_ENGINE_CDP_MAX_MESSAGE: String(NODE24_LIMIT), DESIGN_SYSTEM_ENGINE_PAGES_MS: '60000' });
  assert.match(r.stdout, /Not read in the 1 minute this step has: .*component pages/);
  assert.equal(r.status, 0, r.stdout.slice(-4000) + r.stderr.slice(-4000));
  const drawn = /(\d+) of (\d+) Vue components drawn as the project's own Vite renders them/.exec(r.stdout);
  assert.ok(drawn, r.stdout.slice(-4000));
  assert.equal(drawn[1], drawn[2], 'every component from its code, none from its template');
  assert.ok(+drawn[2] >= names.length, `the whole library (${drawn[2]})`);
  assert.doesNotMatch(r.stdout + r.stderr, /drawing them broke|from their templates, not from the code/);
  const file = join(dir, '.design-system-engine-out', 'control-center', 'index.html');
  // A name with a status mark and a note is found in the code by its bare name, and drawn from it.
  const marked = /\{"name":"🟡 awTile57 \(deprecated, to be removed in 2030\)","cls":"awTile57",[^{}]*/.exec(readPage(file))?.[0];
  assert.ok(marked, 'found by its bare name, its class clean');
  assert.match(marked, /class=\\"aw-tile57 aw-tile57--quiet\\"/, 'drawn from its own code');
  // The page's script runs whole: one odd name stops no playground.
  const c = await launchChrome(CHROME);
  try {
    const { send, on, close } = await connectCDP(c.wsUrl);
    const errors = []; on('Runtime.exceptionThrown', (p) => errors.push(p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text));
    const { sessionId } = await openPage(send, `${pathToFileURL(file).href}#components`);
    assert.equal(await waitForTrue(send, sessionId, FILE_PAGE_LOADED, { attempts: 1200 }), true);
    assert.deepEqual(errors, [], 'no script error on the page');
    close();
  } finally { c.kill(); }
  // Its accessibility tried as a build tries it: ended by its deadline, whatever the video players.
  const { bakeA11y } = await import('../lib/control-center-bake.mjs');
  const t0 = Date.now();
  const b = await bakeA11y(file, { jobs: 2, timeoutMs: 90000 });
  assert.equal(b.dead, false, JSON.stringify(b.errors));
  assert.ok(Date.now() - t0 < 90000 + 60000, `ended by its deadline (${Date.now() - t0} ms)`);
});

test('Vue: the sweep that tries every component lets go of each page it built to try it, so the hundredth costs what the first did', { skip: VUE, timeout: budget(900000) }, async () => {
  const dir = copy('harbor-ds', 'vue', 'aw-vue-sweep-');
  const { names } = awkwardVue(dir, 40);
  const r = build(dir, { DESIGN_SYSTEM_ENGINE_PAGES_MS: '1000' });
  assert.equal(r.status, 0, r.stdout.slice(-3000) + r.stderr.slice(-3000));
  const file = join(dir, '.design-system-engine-out', 'control-center', 'index.html');
  const c = await launchChrome(CHROME);
  try {
    const { send, close } = await connectCDP(c.wsUrl, { timeoutMs: 120000 });
    const { sessionId } = await openPage(send, `${pathToFileURL(file).href}#status?bake=0/1`);
    const sections = async () => (await send('Runtime.evaluate', { expression: "document.querySelectorAll('main > section').length", returnByValue: true }, sessionId)).result.value;
    let most = 0;
    for (let t0 = Date.now(); Date.now() - t0 < 600000;) {
      most = Math.max(most, await sections());
      if ((await send('Runtime.evaluate', { expression: 'window.__ccSweepDone === true', returnByValue: true }, sessionId)).result.value === true) break;
      await new Promise((res) => setTimeout(res, 2000));
    }
    const tried = (await send('Runtime.evaluate', { expression: 'Object.keys(window.__ccA11yResults()).length', returnByValue: true }, sessionId)).result.value;
    assert.ok(tried >= names.length, `every component tried (${tried})`);
    // The page's own pages and the one or two being tried, never a page for every component tried.
    assert.ok(most < 30, `the page stays its size while it tries ${tried} components (at most ${most} pages in it)`);
    close();
  } finally { c.kill(); }
});

test('Vue: a drawing that breaks once the build has started fails the build and is never published, in a line of its own', { skip: VUE, timeout: budget(600000) }, () => {
  const dir = copy('harbor-ds', 'vue', 'aw-vue-broke-');
  awkwardVue(dir, 6);
  // A connection that closes on any message past a few kilobytes: the answer that carries the styles never arrives.
  const r = build(dir, { DESIGN_SYSTEM_ENGINE_CDP_MAX_MESSAGE: '4096' });
  assert.equal(r.status, 1, r.stdout.slice(-3000));
  assert.match(r.stderr, /❌ Vue components: the project's own build started, then drawing them broke \(.+\)\. All \d+ are drawn from their templates on this page, so it is not published\./);
});

test('React: a large, untidy library is drawn whole from its code under the limit Node 24 has; a break is said as one', { skip: ready('react', 'vite', 'react'), timeout: budget(900000) }, async () => {
  const { renderedReact } = await import('../lib/react-harness.mjs');
  const dir = copy('beacon-react', 'react', 'aw-react-');
  const { names, locate } = awkwardReact(dir);
  const cfg = { name: 'Beacon', paths: { themeCSS: 'src/styles/tokens.css' } };
  drawnWhole(await underLimit(NODE24_LIMIT, () => renderedReact(dir, cfg, names, { locate, chromePath: CHROME, max: 2 })), names);
  const small = await underLimit(4096, () => renderedReact(dir, cfg, names.slice(0, 6), { locate, chromePath: CHROME, max: 2 }));
  assert.equal(small.broke, true, 'a drawing lost once started is a break, not a project with nothing to draw with');
});

test('Lit: a large, untidy library is drawn whole from its code under the limit Node 24 has; a break is said as one', { skip: ready('lit', 'vite', 'lit'), timeout: budget(900000) }, async () => {
  const { renderedLit } = await import('../lib/lit-harness.mjs');
  const dir = copy('acme-lit', 'lit', 'aw-lit-');
  const { names, locate } = awkwardLit(dir);
  const cfg = { name: 'Acme', paths: { themeCSS: 'src/styles/tokens.css' } };
  drawnWhole(await underLimit(NODE24_LIMIT, () => renderedLit(dir, cfg, names, { locate, max: 2 })), names);
  const small = await underLimit(4096, () => renderedLit(dir, cfg, names.slice(0, 6), { locate, max: 2 }));
  assert.equal(small.broke, true, 'a drawing lost once started is a break, not a project with nothing to draw with');
});

test('Angular: a large, untidy library is drawn whole from its code under the limit Node 24 has; a break is said as one', { skip: ready('angular', '@angular/core', '@angular/compiler-cli', '@angular/platform-browser', '@angular/build'), timeout: budget(900000) }, async () => {
  const { renderedAngular } = await import('../lib/angular-harness.mjs');
  const dir = copy('acme-angular', 'angular', 'aw-angular-');
  const { names, locate } = awkwardAngular(dir);
  const cfg = { name: 'Acme', paths: { themeCSS: 'src/styles/tokens.css' } };
  drawnWhole(await underLimit(NODE24_LIMIT, () => renderedAngular(dir, cfg, names, { locate, max: 2 })), names);
  const small = await underLimit(4096, () => renderedAngular(dir, cfg, names.slice(0, 6), { locate, max: 2 }));
  assert.equal(small.broke, true, 'a drawing lost once started is a break, not a project with nothing to draw with');
});
