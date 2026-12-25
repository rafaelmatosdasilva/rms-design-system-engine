// Where a focus shows, as the control center's page reads it on the variant shown (focusLook and liveA11yHTML, in the
// accessibility part of its script): a ring drawn on a wordless label, inside the control, or as the second of two
// shadows is a focus. One missing is still said. Needs Chrome.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { findChrome, launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED } from '../lib/cdp.mjs';
import { tempDir } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const PART = readFileSync(join(ENGINE, 'templates', 'control-center', 'js', '21-its-accessibility-on-the-variant-shown.js'), 'utf8');
const CHROME = findChrome({ playwright: true });

const PAGE = `<!doctype html><style>
*{outline:none} body{background:#fff}
.hide{position:absolute;opacity:0;width:16px;height:16px}
#box label{position:absolute;width:0;height:0} #box label::before{content:"";position:absolute;width:18px;height:18px;border:1px solid #000}
#box input:focus + label::before{outline:2px solid #00f}
#inner button:focus span{outline:2px solid #00f}
#track button{background:none;border:0} #track button::before{content:"";display:block;width:100%;height:20px;background:#24a148} #track button{width:48px;height:20px;padding:0;background:#24a148}
#track button:focus::before{box-shadow:0 0 0 1px #fff, 0 0 0 3px #0f62fe}
#two button:focus{box-shadow:0 0 0 1px #fff, 0 0 0 3px #00f}
#faint button:focus{box-shadow:0 0 0 1px #fff, 0 0 0 3px #eee}
#skip a{position:absolute;width:1px;height:1px;overflow:hidden} #skip a:focus{width:120px;height:30px}
.ring:focus{outline:2px solid #00f}
.pick--focused{outline:2px solid #00f}
</style><body>
<div id="box"><input class="hide" type="checkbox" aria-label="Agree"><label></label></div>
<div id="inner"><button><span>Next</span></button></div>
<div id="two"><button>Save</button></div>
<div id="track"><button aria-label="Wifi"></button></div>
<div id="faint"><button>Save</button></div>
<div id="none"><button>Save</button></div>
<div id="skip"><a href="#x">Skip</a></div>
<div id="scripted"><div class="pick"><button>Choose</button></div></div>
<div id="guard"><span class="hide" tabindex="0" style="width:1px;height:1px">Focus sentinel</span><button class="ring">Close</button></div>
<div id="tabs"><div role="tablist"><button role="tab" tabindex="0">One</button><button role="tab" tabindex="-1">Two</button></div></div>
<div id="lost"><div role="tablist"><button role="tab" tabindex="-1">One</button><button role="tab" tabindex="-1">Two</button></div><button>Other</button></div>
<div id="copy1"><label for="f">First</label><input class="ring" id="f"></div>
<div id="copy2"><label for="f">Second</label><input class="ring" id="f"></div>
<div id="copy3"><input class="ring" id="g" aria-labelledby="g-name"><span id="g-name">Third</span></div>
<div id="nameless"><input class="ring"></div>
<div id="labelled"><label for="sw"><span onclick="void 0">Wifi</span></label><button id="sw">On</button></div>
</body>`;

const FILL = 'position:absolute;inset:0;background:#000;content:"";z-index:-1';
const WORDS = `<style>.f{position:relative;color:#000;width:90px}.f::after{${FILL}}#shrunk .f::after{transform:scaleY(0)}</style>
<div id="shrunk" class="pg-preview"><span class="f" style="display:block">Second</span></div>
<div id="filled" class="pg-preview"><span class="f" style="display:block">Second</span></div>
<div id="svg" class="pg-preview" style="background:#777"><svg width="20" height="20"><title>loading</title></svg></div>
<div id="clipped" class="pg-preview" style="background:#fff;color:#ccc"><span style="position:absolute;width:1px;height:1px;overflow:hidden">Name</span></div>
<div id="scrolled" class="pg-preview" style="position:relative;color:#000"><div style="height:40px;overflow:auto"><div style="height:50px"></div><label>Size</label></div><button style="position:absolute;top:40px;left:0;width:200px;height:60px;background:#000;color:#fff">Go</button></div>`;

test('a focus is found where it is drawn, and one that is missing is still said', { skip: !CHROME || typeof WebSocket === 'undefined' ? 'no Chrome available' : false }, async () => {
  const dir = tempDir('focus-shows-');
  const page = join(dir, 'p.html');
  writeFileSync(page, PAGE);
  const browser = await launchChrome(CHROME, { tmpPrefix: 'focus-shows-' });
  try {
    const { send, close } = await connectCDP(browser.wsUrl);
    const { sessionId } = await openPage(send, pathToFileURL(page).href);
    assert.equal(await waitForTrue(send, sessionId, FILE_PAGE_LOADED), true);
    await send('Emulation.setFocusEmulationEnabled', { enabled: true }, sessionId);
    const contrast = readFileSync(join(ENGINE, 'templates', 'control-center', 'js', '20-the-contrast-of-its-text.js'), 'utf8');
    const expression = `(function () { var esc = String, FROM_PAGE = '', namePill = String, namePills = function (l) { return l.join(', '); };
      var sigOf = String, a11yRow = function (st, what, html, wcag) { return st + '|' + wcag + '|' + html + '\\n'; };
      ${contrast}
      ${PART}
      var out = {}; document.querySelectorAll('body > div').forEach(function (r) { out[r.id] = liveA11yHTML(r, null); }); return out; })()`;
    const res = await send('Runtime.evaluate', { expression, returnByValue: true }, sessionId);
    const r = res.result.value;
    assert.ok(r, res.exceptionDetails?.exception?.description);
    const none = /shows no change/;
    for (const id of ['box', 'inner', 'two', 'skip', 'scripted', 'guard']) assert.doesNotMatch(r[id], none, id + ': ' + r[id]);
    assert.doesNotMatch(r.two, /stands out/, 'the ring outside the gap is the focus');
    assert.doesNotMatch(r.track, /stands out|no change/, 'a ring round a coloured track is seen against the page: ' + r.track);
    assert.match(r.faint, /stands out 1\.\d:1/, 'two faint shadows are still faint');
    assert.match(r.none, none, 'no focus at all is said');
    assert.match(r.scripted, /drawn by its script/, 'left to a person, neither passed nor failed');
    assert.doesNotMatch(r.scripted, /Each stop shows|It shows its focus/);
    assert.doesNotMatch(r.tabs, /does not reach it/, 'the arrow keys move in a set Tab reaches');
    assert.match(r.lost, /acts as a tab but Tab does not reach it/, 'a set Tab never enters');
    for (const [id, says] of [['copy1', 'First'], ['copy2', 'Second'], ['copy3', 'Third']]) { assert.doesNotMatch(r[id], /has no name/); assert.match(r[id], new RegExp(says), 'each copy of an id is named by its own label'); }
    assert.match(r.nameless, /has no name a screen reader can read/);
    assert.doesNotMatch(r.labelled, /answers a click/, 'a click on a label is its field');
    // The words' contrast, against what is really behind them.
    const low = (await send('Runtime.evaluate', { returnByValue: true, expression: `(function () { var sigOf = String; ${contrast}
      document.body.innerHTML = ${JSON.stringify(WORDS).replace(/</g, '\\u003c')};
      var o = {}; document.querySelectorAll('body > div').forEach(function (r) { var l = contrastLowest(r); o[r.id] = l && Math.round(l.ratio); }); return o; })()` }, sessionId)).result.value;
    assert.equal(low.shrunk, 21, 'a fill scaled to nothing is not behind the words');
    assert.equal(low.filled, 1, 'one that is drawn is');
    assert.equal(low.svg, null, 'the title of an image is not drawn');
    assert.equal(low.clipped, null, 'words kept for a screen reader are not seen');
    assert.equal(low.scrolled, 21, 'a button outside the scrolled box is not behind them');
    close();
  } finally { browser.kill(); }
});
