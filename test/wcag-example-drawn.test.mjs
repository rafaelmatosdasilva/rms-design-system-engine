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
const SHELF = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='9' height='9'/%3E";
const MOVES = 'display:block;width:90px;height:9px;animation:go 2s infinite';
const PAGE = `<!doctype html><title>p</title><style>@keyframes go { 50% { opacity: .4 } }</style><body>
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
<div id="standsPicture"><div class="acme-banner"><img src="${SHELF}" alt="A shelf" width="300" height="120"><h2 class="acme-banner__title">Autumn shelves</h2></div></div>
<div id="standsPage"><div class="acme-page-banner"><h2 class="acme-page-banner__title">Autumn shelves</h2></div></div>
<div id="standsRole"><div class="acme-banner" role="banner"><p>Autumn shelves</p></div></div>
<div id="comesWords"><div class="acme-banner"><img src="${SHELF}" alt="" width="20" height="20"><p>Your tile was saved</p></div></div>
<div id="comesRed"><div class="acme-alert-banner"><img src="${SHELF}" alt="A shelf" width="300" height="120"><p>Your tile was not saved</p></div></div>
<div id="skeleton"><div class="acme-skeleton" style="${MOVES}"></div></div>
<div id="skeletonLine"><div class="acme-skeleton"><div><span class="line" style="${MOVES}"></span></div></div></div>
<div id="skeletonTag"><acme-skeleton><span class="line" style="${MOVES}"></span></acme-skeleton></div>
<div id="skeletonName"><span class="line" style="${MOVES}"></span></div>
<div id="artMoves"><div class="acme-banner-art" style="${MOVES}"></div></div>
<div id="layout"><div class="skeleton-layout"><a href="#link">Shelves</a><div class="art" style="${MOVES}"></div></div></div>
<div id="copyA"><label for="x">First</label><input id="x" placeholder="Eg. 1"></div>
<div id="copyB"><label for="x">Second</label><input id="x" placeholder="Eg. 2"></div>
</body>`;
const NAMES = { loads: 'Tile downloader', aside: 'Tile callout message', steps: 'Tile progress steps', brief: 'Tile toast', skeletonName: 'Tile skeleton' };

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
    // A banner that is part of the page stands there; one with words alone, or an icon beside them, arrives.
    for (const id of ['standsPicture', 'standsPage', 'standsRole']) for (const read of [drawn, used]) assert.deepEqual(read[id], [], id);
    for (const id of ['comesWords', 'comesRed']) assert.deepEqual(drawn[id], ['status'], id);
    // What stands in for something loading may go on moving, whatever part of it moves; a picture that moves may not.
    for (const id of ['skeleton', 'skeletonLine', 'skeletonTag', 'skeletonName']) for (const read of [drawn, used]) assert.deepEqual(read[id], [], id);
    assert.deepEqual(drawn.artMoves, ['pause'], 'a banner\'s art is not loading anything');
    assert.deepEqual(drawn.layout, ['pause'], 'a page\'s layout named skeleton stands in for nothing');
    assert.deepEqual(used.open, ['aria'], 'open, what it controls is there');
    assert.deepEqual(drawn.open, [], 'drawn alone, what it opens is drawn where it is used');
    close();
  } finally { browser.kill(); }
});
