// The in-page WCAG checks (lib/wcag-page.js) on a component drawn alone as an example: what belongs to the page that
// uses it (where its links go, what holds a part) is not held against it, and what only looks like a problem is not one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { findChrome, launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED } from '../lib/cdp.mjs';
import { tempDir } from './helpers.mjs';

const SOURCE = readFileSync(join(dirname(dirname(fileURLToPath(import.meta.url))), 'lib', 'wcag-page.js'), 'utf8');
const CHROME = findChrome({ playwright: true });
const PAGE = `<!doctype html><title>p</title><body>
<div id="link"><a href="#">Link</a></div>
<div id="part"><li class="row">Payments</li></div>
<div id="inside"><p>Rows</p><div><li>Loose</li></div></div>
<div id="loads"><p>Add files</p></div>
<div id="aside"><p>Fees change in May</p></div>
<div id="steps"><ul><li>One</li><li>Two</li></ul></div>
<div id="brief"><p>Saved</p></div>
<div id="value"><span id="l">City</span><button aria-haspopup="listbox" aria-labelledby="l">Lisbon</button></div>
<div id="scrolls"><div tabindex="0" role="region" aria-label="Details">Long words</div></div>
<div id="wrong"><button aria-label="Submit form">Save</button></div>
<div id="closed"><button aria-expanded="false" aria-controls="gone">More</button></div>
<div id="open"><button aria-expanded="true" aria-controls="gone">More</button></div>
<div id="copyA"><label for="x">First</label><input id="x" placeholder="Eg. 1"></div>
<div id="copyB"><label for="x">Second</label><input id="x" placeholder="Eg. 2"></div>
</body>`;
const NAMES = { loads: 'Tile downloader', aside: 'Tile callout message', steps: 'Tile progress steps', brief: 'Tile toast' };

test('a component drawn as an example is not blamed for its sample links, for standing alone, or for what only looks wrong', { skip: !CHROME || typeof WebSocket === 'undefined' ? 'no Chrome available' : false }, async () => {
  const page = join(tempDir('example-drawn-'), 'p.html');
  writeFileSync(page, PAGE);
  const browser = await launchChrome(CHROME, { tmpPrefix: 'example-drawn-' });
  try {
    const { send, close } = await connectCDP(browser.wsUrl);
    const { sessionId } = await openPage(send, pathToFileURL(page).href);
    assert.equal(await waitForTrue(send, sessionId, FILE_PAGE_LOADED), true);
    await send('Runtime.evaluate', { expression: SOURCE }, sessionId);
    const run = async (example) => (await send('Runtime.evaluate', { returnByValue: true, expression: `(function () { var names = ${JSON.stringify(NAMES).replace(/</g, '\\u003c')}, o = {}; document.querySelectorAll('body > div').forEach(function (r) { o[r.id] = window.__wcag21.check(r, { name: names[r.id] || r.id, example: ${example} }).findings.map(function (f) { return f.kind; }).filter(function (k) { return k !== 'dupid'; }); }); return o; })()` }, sessionId)).result.value;
    const drawn = await run(true), used = await run(false);
    assert.deepEqual(drawn.link, []); assert.deepEqual(used.link.sort(), ['fakelink', 'link'], 'on a page, both are said');
    assert.deepEqual(drawn.part, []); assert.deepEqual(used.part, ['context']);
    assert.deepEqual(drawn.inside, ['context'], 'loose inside the component itself');
    for (const id of ['loads', 'aside', 'steps', 'value', 'scrolls', 'closed', 'copyA', 'copyB']) assert.deepEqual(drawn[id], [], id);
    assert.deepEqual(drawn.brief, ['status'], 'a message that comes and goes is announced');
    assert.deepEqual(drawn.wrong, ['labelname']);
    assert.deepEqual(used.open, ['aria'], 'open, what it controls is there');
    assert.deepEqual(drawn.open, [], 'drawn alone, what it opens is drawn where it is used');
    close();
  } finally { browser.kill(); }
});
