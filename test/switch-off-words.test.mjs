// What turning a switch off takes away in the Playground, when the part it shows is a guess by its name (wordsOff, in
// the control center's script): its words, never the control beside them nor another switch's words. Needs Chrome.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { findChrome, launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED } from '../lib/cdp.mjs';
import { tempDir } from './helpers.mjs';

const SCRIPT = readFileSync(join(dirname(dirname(fileURLToPath(import.meta.url))), 'templates', 'control-center', 'js', '33-a-component-the-build-went-through-with.js'), 'utf8');
const PART = SCRIPT.slice(SCRIPT.indexOf('function wordsOff('), SCRIPT.indexOf('function namedWhereUsed('));
const CHROME = findChrome({ playwright: true });
const PAGE = `<!doctype html><body>
<div id="track"><button></button><label class="x-label"><span class="x-label-words">Wifi</span><i class="x-switch"></i><span class="x-text">On</span></label></div>
<div id="box"><input type="checkbox"><label class="x-label"><span class="x-box"></span><span class="x-label-words">Agree</span></label></div>
<div id="note"><div class="x-text-around"><b class="x-title">Fees</b><span class="x-text">They change in May</span></div></div>
</body>`;

test('a switch turned off takes its own words away, and nothing beside them', { skip: !CHROME || typeof WebSocket === 'undefined' ? 'no Chrome available' : false }, async () => {
  const page = join(tempDir('words-off-'), 'p.html');
  writeFileSync(page, PAGE);
  const browser = await launchChrome(CHROME, { tmpPrefix: 'words-off-' });
  try {
    const { send, close } = await connectCDP(browser.wsUrl);
    const { sessionId } = await openPage(send, pathToFileURL(page).href);
    assert.equal(await waitForTrue(send, sessionId, FILE_PAGE_LOADED), true);
    const r = (await send('Runtime.evaluate', { returnByValue: true, expression: `(function () { var partsOf = function (e, s) { return Array.prototype.slice.call(e.querySelectorAll(s)); }; ${PART}
      var guess = function (n) { return { type: 'BOOLEAN', part: '[class*="' + n + '"], ' + (n === 'label' ? '' : '[class*="label"], ') + '[class*="text"], span' }; };
      var label = guess('label'), value = guess('value'), title = guess('title'), icon = { type: 'BOOLEAN', part: 'svg, [class*="icon"]' };
      var of = function (id, p, all) { var l = wordsOff(document.getElementById(id), p, all); return l && l.map(function (k) { return k.className; }); };
      return { label: of('track', label, [label, value]), value: of('track', value, [label, value]), box: of('box', value, [value]), title: of('note', title, [title]), icon: of('note', icon, [icon]) }; })()` }, sessionId)).result.value;
    assert.deepEqual(r.label, ['x-label-words'], 'the track stays');
    assert.deepEqual(r.value, ['x-text'], "the value's words, not the label's");
    assert.deepEqual(r.box, ['x-label-words'], 'the box stays');
    assert.deepEqual(r.title, ['x-title'], 'the message stays');
    assert.equal(r.icon, null, 'an icon is no words: as before');
    close();
  } finally { browser.kill(); }
});
