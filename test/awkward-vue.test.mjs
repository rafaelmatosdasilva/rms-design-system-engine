// A library built to be awkward (test/awkward.mjs). The test projects were small and tidy, the stand-ins polite and a
// failed drawing quiet, so a large library met problems no test had: an answer past the browser connection's limit,
// names Figma marks with a status and a note, a video player in every variant. This one has them all, in each
// framework the engine draws, and is built under the limit Node 24 has, whatever Node runs the tests.
//
// It uses the build tools CI lays in gitignored folders (npm ci --prefix test/.vue-tools, .react-tools, .lit-tools,
// .angular-tools).
//
// This file: the Vue library drawn whole, and its page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED } from '../lib/cdp.mjs';
import { readPage } from '../lib/control-center-files.mjs';
import { budget } from './helpers.mjs';
import { NODE24_LIMIT, awkwardVue } from './awkward.mjs';
import { CHROME, copy, build, ready } from './awkward-run.mjs';

const VUE = ready('vue', 'vite');
test('Vue: a large, untidy library is drawn whole from its code under the limit Node 24 has, and its page works', { skip: VUE, timeout: budget(1200000) }, async () => {
  const dir = copy('harbor-ds', 'vue', 'aw-vue-');
  const { names } = awkwardVue(dir);
  // Its pages read for a minute, not ten: the build ends on time, and says what it left.
  const r = build(dir, { DESIGN_SYSTEM_ENGINE_CDP_MAX_MESSAGE: String(NODE24_LIMIT), DESIGN_SYSTEM_ENGINE_PAGES_MS: '60000' });
  // On a slow computer the minute can end before the first page, and it says that instead.
  assert.match(r.stdout, /Not read in the 1 minute this step has: .*component pages|None of the control center's \d+ pages read: the 1 minute this step has ran out first/);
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
    // How many pictures of components each of the page's own steps draws. All of them in one step kept the page from
    // answering anything for half a minute on a slow computer.
    const inSteps = `window.__steps = []; new MutationObserver((ms) => { const n = ms.reduce((t, m) => t + (m.target.matches?.('.cc-thumb') ? [...m.addedNodes].filter((x) => x.classList?.contains('cc-thumb-live')).length : 0), 0); if (n) window.__steps.push(n); }).observe(document, { subtree: true, childList: true });`;
    // Each time a picture is put in the page after one was measured, the whole page is laid out again.
    const inTurns = `window.__turns = 0; window.__drawn = 0; (() => {
      let measured = false; const pic = '.cc-thumb, .cc-row-thumb', wide = Object.getOwnPropertyDescriptor(Element.prototype, 'clientWidth');
      Node.prototype.appendChild = ((own) => function (e) { if (this.matches?.(pic)) { __drawn++; if (measured) __turns++; measured = false; } return own.call(this, e); })(Node.prototype.appendChild);
      Object.defineProperty(Element.prototype, 'clientWidth', { ...wide, get() { if (this.matches(pic)) measured = true; return wide.get.call(this); } });
    })();`;
    const { sessionId } = await openPage(send, `${pathToFileURL(file).href}#components`, { before: inSteps + inTurns });
    assert.equal(await waitForTrue(send, sessionId, FILE_PAGE_LOADED, { attempts: 1200 }), true);
    assert.equal(await waitForTrue(send, sessionId, "[...document.querySelectorAll('#components .cc-thumb')].every((x) => x.firstElementChild)", { attempts: 1200 }), true, 'every component has its picture');
    const steps = (await send('Runtime.evaluate', { expression: 'window.__steps', returnByValue: true }, sessionId)).result.value;
    assert.ok(Math.max(...steps) < names.length / 2, `drawn a few at a time, the page free in between (${steps.join()})`);
    assert.deepEqual(errors, [], 'no script error on the page');
    const { result: { value: [pictures, turns] } } = await send('Runtime.evaluate', { expression: '[__drawn, __turns]', returnByValue: true }, sessionId);
    assert.ok(pictures >= names.length, `the pictures of the whole library (${pictures})`);
    assert.ok(turns < pictures / 4, `drawn together, then measured: ${turns} of ${pictures} drawn after one was measured`);
    close();
  } finally { c.kill(); }
  // Its accessibility tried as a build tries it: ended by its deadline, whatever the video players.
  const { bakeA11y, ASK_MS } = await import('../lib/control-center-bake.mjs');
  const t0 = Date.now();
  const b = await bakeA11y(file, { jobs: 2, timeoutMs: 90000 });
  assert.equal(b.dead, false, JSON.stringify(b.errors));
  // After the deadline it still reads what the page measured: four questions, each given askMs when the page answers
  // none. Starting and closing Chrome come on top, so a bound of those reads alone failed by a second on a busy runner.
  assert.ok(Date.now() - t0 < 90000 + 4 * ASK_MS + 30000, `ended by its deadline (${Date.now() - t0} ms)`);
});
