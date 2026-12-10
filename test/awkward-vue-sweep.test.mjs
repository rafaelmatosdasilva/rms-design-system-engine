// A library built to be awkward (test/awkward.mjs). The test projects were small and tidy, the stand-ins polite and a
// failed drawing quiet, so a large library met problems no test had: an answer past the browser connection's limit,
// names Figma marks with a status and a note, a video player in every variant. This one has them all, in each
// framework the engine draws, and is built under the limit Node 24 has, whatever Node runs the tests.
//
// It uses the build tools CI lays in gitignored folders (npm ci --prefix test/.vue-tools, .react-tools, .lit-tools,
// .angular-tools).
//
// This file: the Vue sweep that lets each page go, and a drawing that breaks.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { launchChrome, connectCDP, openPage } from '../lib/cdp.mjs';
import { budget } from './helpers.mjs';
import { awkwardVue } from './awkward.mjs';
import { CHROME, copy, build, ready } from './awkward-run.mjs';

const VUE = ready('vue', 'vite');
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
