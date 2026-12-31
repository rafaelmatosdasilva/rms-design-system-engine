// What the control center draws in a component's place, when its own code did not draw, is never judged as the
// component: no accessibility finding of it, in the page or in the audit, and the page says why it was not tested. One
// that draws but shows nothing as it is set (a closed panel) says that too. The system is invented.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { findChrome, launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED } from '../lib/cdp.mjs';
import { STAND_INS_AWAY } from '../lib/a11y-check.mjs';
import { budget, tempDir } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const TOOLS = join(ENGINE, 'test', '.react-tools', 'node_modules');
const CHROME = findChrome({ playwright: true });
const NO_CHROME = !CHROME || typeof WebSocket === 'undefined' ? 'no Chrome available' : false;
const SKIP = NO_CHROME || (existsSync(join(TOOLS, 'vite')) ? false : 'no React build tools (npm ci --prefix test/.react-tools)');

const open = async (file, fn) => {
  const browser = await launchChrome(CHROME, { tmpPrefix: 'stand-in-' });
  try {
    const { send, close } = await connectCDP(browser.wsUrl);
    const { sessionId } = await openPage(send, file);
    assert.equal(await waitForTrue(send, sessionId, FILE_PAGE_LOADED), true);
    await fn(async (expression) => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId); assert.ok(!r.exceptionDetails, r.exceptionDetails?.exception?.description); return r.result.value; },
      (expression) => waitForTrue(send, sessionId, expression, { attempts: 1200, intervalMs: 50, tolerateErrors: true }));
    close();
  } finally { browser.kill(); }
};

test('the audit takes each stand-in off the page before it checks, and keeps which and why', { skip: NO_CHROME }, async () => {
  const file = join(tempDir('stand-ins-'), 'p.html');
  writeFileSync(file, `<!doctype html><title>p</title><body><main>
    <section id="c-tile"><h2>Tile</h2><div class="pg-preview"><div class="tile"><button></button></div></div></section>
    <section id="c-shelf"><h2>Shelf</h2><div class="pg-preview"><div class="shelf" data-cc-standin="Cannot read low"><button></button></div></div></section></main></body>`);
  await open(pathToFileURL(file).href, async (run) => {
    const said = await run(STAND_INS_AWAY);
    assert.equal(said.length, 1);
    assert.match(said[0][0], /shelf/i); assert.equal(said[0][1], 'Cannot read low');
    assert.equal(await run(`document.querySelectorAll('.shelf button').length`), 0);
    assert.equal(await run(`document.querySelectorAll('.tile button').length`), 1, 'what was drawn from its code stays');
  });
});

test('in the page: a component its code could not draw has no finding and says why, a closed one opens as it is first seen', { skip: SKIP, timeout: budget(300000) }, async () => {
  const dir = tempDir('stand-in-page-');
  symlinkSync(TOOLS, join(dir, 'node_modules'), 'dir');
  const files = {
    'src/components/AcmeTile.jsx': "import './acme.css';\nexport function AcmeTile({ size = 'm' }) { return <div className={'acmeTile acmeTile--' + size}><button type=\"button\"></button></div>; }",
    'src/components/AcmeShelf.jsx': "import './acme.css';\nimport { far } from 'acme-not-installed';\nexport function AcmeShelf({ size = 'm' }) { return <div className={'acmeShelf acmeShelf--' + size}><button type=\"button\"></button><b>{far}</b></div>; }",
    'src/components/AcmeDrawer.jsx': "import './acme.css';\nexport function AcmeDrawer({ open = false }) { return <div className={'acmeDrawer' + (open ? ' acmeDrawer--open' : '')}><p>Words</p></div>; }",
    'src/components/AcmeRule.jsx': "import './acme.css';\nexport function AcmeRule({ wide = false }) { return <div className={'acmeRule' + (wide ? ' acmeRule--wide' : '')} />; }",
    'src/components/AcmeSheet.jsx': "import './acme.css';\nexport function AcmeSheet({ open = false }) { return <div className={'acmeSheet' + (open ? ' acmeSheet--open' : '')}><div className=\"acmeSheetIn\"><p>Words</p></div></div>; }",
    // Closed, it fades away as its page opens. The menu's own tag has no size: its list is a layer that starts there.
    'src/components/AcmeNotice.jsx': "import './acme.css';\nexport function AcmeNotice({ open = false }) { return <div className={'acmeNotice' + (open ? ' acmeNotice--open' : '')}><p>Words</p></div>; }",
    'src/components/AcmeMenu.jsx': "import './acme.css';\nexport function AcmeMenu({ dense = false }) { return <div className={'acmeMenu' + (dense ? ' acmeMenu--dense' : '')}><ul><li>First</li><li>Second</li></ul></div>; }",
    'src/components/acme.css': '.acmeNotice { width: 200px; height: 80px; background: #eee; opacity: 0; animation: acmeAway 600ms; } .acmeNotice--open { opacity: 1; animation: none; } @keyframes acmeAway { from { opacity: 1; } to { opacity: 0; } } .acmeMenu { position: relative; width: 0; height: 0; } .acmeMenu ul { position: absolute; top: 0; left: 0; margin: 0; padding: 0; width: 160px; height: 120px; background: #eee; } .acmeRule { height: 1px; width: 200px; background: #888; } .acmeSheet { width: 200px; height: 120px; } .acmeSheetIn { width: 0; overflow: hidden; } .acmeSheet--open .acmeSheetIn { width: auto; } .acmeTile, .acmeShelf { padding: 8px; } .acmeDrawer { height: 0; overflow: hidden; } .acmeDrawer--open { height: 80px; }',
    'src/styles/tokens.css': ':root { --acme-space: 8px; }\n',
    'vite.config.js': "import react from '@vitejs/plugin-react';\nexport default { plugins: [react()] };\n",
    'package.json': JSON.stringify({ name: 'acme-react', private: true, type: 'module', dependencies: { react: '19', 'react-dom': '19' }, devDependencies: { vite: '8', '@vitejs/plugin-react': '5' } }),
    'ds-config.json': JSON.stringify({ name: 'Acme', paths: { themeCSS: 'src/styles/tokens.css' } }),
  };
  for (const [f, t] of Object.entries(files)) { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), t); }
  spawnSync('git', ['init', '-q'], { cwd: dir });
  const r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center', '--no-a11y-bake', '--no-publish'], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1', CHROME_PATH: CHROME } });
  const page = join(dir, '.design-system-engine-out', 'control-center', 'index.html');
  assert.ok(existsSync(page), r.stdout + r.stderr);
  const seen = {};
  for (const n of ['AcmeTile', 'AcmeShelf', 'AcmeDrawer', 'AcmeRule', 'AcmeSheet', 'AcmeNotice', 'AcmeMenu']) await open(`${pathToFileURL(page).href}#c-${n}`, async (run, wait) => {
    assert.equal(await wait(`!!(document.getElementById('c-${n}') || {})._play`), true, n);
    if (n === 'AcmeDrawer' || n === 'AcmeSheet') {
      const sw = `document.querySelector('#c-${n} .pg-switch[aria-label="open"]')`, said = `!!document.querySelector('#c-${n} .pg-bare:not([hidden])')`;
      // Closed it shows nothing, so its Playground starts with it open, and its address stays its own.
      assert.equal(await wait(`${sw} && ${sw}.getAttribute('aria-checked') === 'true'`), true, 'a closed panel opens the first time it is seen');
      assert.equal(await run(said), false, 'and nothing is said of an empty stage');
      assert.equal(await run('location.hash'), `#c-${n}`);
      await run(`${sw}.click()`);
      assert.equal(await wait(said), true, 'closed by hand, it stays closed and says so');
      assert.equal(await run(`${sw}.getAttribute('aria-checked')`), 'false');
      assert.equal(await run('location.hash'), `#c-${n}?open=false`, 'and its address opens it closed');
    }
    if (n === 'AcmeNotice') assert.equal(await wait(`(document.querySelector('#c-AcmeNotice .pg-switch[aria-label="open"]') || document.body).getAttribute('aria-checked') === 'true'`), true, 'one still fading away as its page opens is opened too');
    if (n === 'AcmeMenu') {
      // The room it has is what a scrollbar leaves: one that takes a place of its own (Linux, Windows) is not the stage's.
      await run("document.head.appendChild(document.createElement('style')).textContent = '.pg-preview::-webkit-scrollbar { width: 16px; }'; new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(true))))");
      const [off, tall] = await run(`(() => { const v = document.querySelector('#c-AcmeMenu .pg-preview'), g = getComputedStyle(v), n = (k) => parseFloat(g[k]) || 0, p = v.getBoundingClientRect(), m = v.querySelector('ul').getBoundingClientRect(); return [Math.round(Math.abs(m.left + m.width / 2 - (p.left + v.clientLeft + (n('paddingLeft') + v.clientWidth - n('paddingRight')) / 2))), Math.round(v.firstElementChild.getBoundingClientRect().height)]; })()`);
      assert.ok(off <= 2, `a layer whose own tag has no size stands in the middle, not ${off}px from it`);
      assert.equal(tall, 120, 'and the stage keeps room for all of it');
    }
    await run(`new Promise((done) => { const s = document.getElementById('c-${n}'); const go = () => (s._a11yRun ? s._a11yRun(() => done(true)) : setTimeout(go, 50)); go(); })`);
    seen[n] = await run(`document.querySelector('#c-${n}').textContent`);
  });
  const issues = /Issues \([1-9]/;   // the button with no name, in both
  assert.match(seen.AcmeTile, issues, 'the same fault in one its code drew is said');
  assert.doesNotMatch(seen.AcmeShelf, issues, 'never the stand-in\'s');
  assert.match(seen.AcmeShelf, /Not drawn/);
  assert.match(seen.AcmeShelf, /acme-not-installed/);
  assert.match(seen.AcmeDrawer, /Nothing shows as it is set now\. AcmeDrawer is closed, or empty, until something opens or fills it\./);
  assert.doesNotMatch(seen.AcmeTile, /Nothing shows as it is set now/);
  assert.match(seen.AcmeSheet, /Nothing shows as it is set now/, 'a closed one that keeps its room shows nothing either');
  assert.doesNotMatch(seen.AcmeRule, /Nothing shows as it is set now/, 'a line one pixel thin is seen');
});
