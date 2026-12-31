// A prototype is clicked before it is shown. The check drew the page at every width and never used it, so a menu
// toggle that did nothing and a chip whose close button did nothing reached the reviewer looking finished — found by
// hand, which is the time the check should have spent. These run the real expression in a real browser, because a
// check whose whole job is clicking is not proved by formatting its sentences.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { budget, tempDir } from './helpers.mjs';
import { findChrome, launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED } from '../lib/cdp.mjs';
import { INTERACT_EXPRESSION, interactionLines } from '../lib/prototype-render.mjs';

const CHROME = process.env.CHROME_PATH || findChrome({ playwright: true });
const NO_BROWSER = !CHROME || typeof WebSocket === 'undefined' ? 'no Chrome available' : false;

// One browser for the file, not one a test: each launch is a second of a suite that already fights itself for the
// machine, and the test next door measures a page against a 30-second clock.
let browser = null, send = null, close = null;
before(async () => {
  if (NO_BROWSER) return;
  browser = await launchChrome(CHROME, { tmpPrefix: 'page-driven-' });
  ({ send, close } = await connectCDP(browser.wsUrl));
});
after(() => { try { close?.(); } catch { /* closed */ } try { browser?.kill(); } catch { /* gone */ } });

// The page, driven: writes `html`, opens it in a tab of its own, runs the expression against `root`, closes the tab.
async function drive(html, root = '#page') {
  const dir = tempDir('page-driven-');
  const page = join(dir, 'p.html');
  writeFileSync(page, `<!doctype html><body>${html}</body>`);
  const { targetId, sessionId } = await openPage(send, pathToFileURL(page).href);
  try {
    await waitForTrue(send, sessionId, FILE_PAGE_LOADED);
    const r = await send('Runtime.evaluate', { expression: INTERACT_EXPRESSION(root), awaitPromise: true, returnByValue: true }, sessionId);
    return r.result?.value ?? [];
  } finally { try { await send('Target.closeTarget', { targetId }); } catch { /* gone */ } }
}

test('a control that changes nothing when clicked is named, and one that changes something is not', { skip: NO_BROWSER, timeout: budget(60000) }, async () => {
  const found = await drive(`
    <div id="page">
      <button id="dead">Sort by name</button>
      <button id="live" onclick="document.getElementById('rows').textContent = 'sorted'">Sort by date</button>
      <div id="rows">unsorted</div>
    </div>`);
  const acts = found.filter((i) => i.kind === 'acts');
  assert.equal(acts.length, 2, 'both buttons were clicked');
  assert.equal(acts.find((a) => /name/.test(a.by))?.changed, false, 'the one that does nothing');
  assert.equal(acts.find((a) => /date/.test(a.by))?.changed, true, 'the one that does something');
  assert.deepEqual(interactionLines(found), ['⚠️  "Sort by name" changes nothing on the page when it is clicked: show what the person meets next (a message, an error state, the details)']);
});

test('the option already chosen has nothing to do, and a button that empties a field did something', { skip: NO_BROWSER, timeout: budget(60000) }, async () => {
  const found = await drive(`
    <div id="page">
      <div><button class="option selected">All</button><button class="option" onclick="this.classList.add('selected')">Ready</button></div>
      <div><button class="option">North</button><button class="option">South</button></div>
      <p><input id="q" value="salt" aria-label="Search"><button onclick="document.getElementById('q').value = ''">Clear</button></p>
    </div>`);
  assert.deepEqual(interactionLines(found).map((l) => /^⚠️  ("\w+" changes nothing on the page when it is clicked)/.exec(l)?.[1]), ['"North" changes nothing on the page when it is clicked', '"South" changes nothing on the page when it is clicked']);
});

test('the checks that read what a control says about itself still run, and nothing is clicked twice', { skip: NO_BROWSER, timeout: budget(60000) }, async () => {
  const found = await drive(`
    <div id="page">
      <button id="t" aria-pressed="false" onclick="this.setAttribute('aria-pressed', this.getAttribute('aria-pressed') === 'true' ? 'false' : 'true')">Bold</button>
      <button id="stuck" aria-pressed="false">Italic</button>
    </div>`);
  assert.deepEqual(found.filter((i) => i.kind === 'toggle').map((i) => [i.by, i.flips]), [['Bold', true], ['Italic', false]]);
  // A toggle is judged by its own attribute and already clicked twice: clicking it again as an unknown control
  // would undo it and say nothing, so it is left out.
  assert.deepEqual(found.filter((i) => i.kind === 'acts'), [], 'a toggle is not clicked a third time');
  assert.deepEqual(interactionLines(found), ['⚠️  "Italic" does not turn on and off when clicked']);
});

test('a row and a list-wide checkbox are driven too, which say nothing about themselves in their markup', { skip: NO_BROWSER, timeout: budget(60000) }, async () => {
  const found = await drive(`
    <div id="page">
      <table>
        <thead><tr><th aria-sort="none" id="h">Name</th></tr></thead>
        <tbody><tr tabindex="0" id="r"><td>a row that opens nothing</td></tr></tbody>
      </table>
      <input type="checkbox" id="all" aria-label="Mark every line">
    </div>`);
  const by = Object.fromEntries(found.filter((i) => i.kind === 'acts').map((i) => [i.by, i.changed]));
  // A checkbox changes its own checked state, which is a change; a sortable header and a row that wire nothing do not.
  assert.equal(Object.keys(by).length, 3, `three controls driven, got ${Object.keys(by).join(', ')}`);
  assert.equal(by['Name'], false, 'a sortable header that sorts nothing');
  assert.ok('Mark every line' in by, 'a checkbox over the list is driven');
  assert.match(interactionLines(found).join('\n'), /"Name" changes nothing on the page when it is clicked/);
});

test('a step the component keeps off the keyboard\'s way is only shown, and a tab that does nothing is still said', { skip: NO_BROWSER, timeout: budget(60000) }, async () => {
  const found = await drive('<div id="page"><ul><li><button type="button" tabindex="-1">Packed</button></li><li><button type="button" class="step step--unpressed-only">Sorted</button></li></ul><button role="tab" tabindex="-1">Orders</button></div>');
  assert.deepEqual(found.filter((i) => i.kind === 'acts').map((i) => i.by), ['Orders']);
});

test('a page the root does not match is no findings, never a crash', { skip: NO_BROWSER, timeout: budget(60000) }, async () => {
  assert.deepEqual(await drive('<div id="somewhere-else"><button>Go</button></div>'), []);
});

test('the line for a control that does nothing', () => {
  assert.deepEqual(interactionLines([{ kind: 'acts', by: 'Load more', changed: false }, { kind: 'acts', by: 'Next', changed: true }]),
    ['⚠️  "Load more" changes nothing on the page when it is clicked: show what the person meets next (a message, an error state, the details)']);
});

test('a dialog\'s second way out is not called dead while the first one is still closing it; one that never closes it is', { skip: NO_BROWSER, timeout: budget(60000) }, async () => {
  const dialog = (cancel) => drive(`<style>#d{transition:visibility 0s linear .24s}#d.shut{visibility:hidden}</style>
    <div id="page"><div id="d" role="dialog"><button onclick="document.getElementById('d').classList.add('shut')">Close</button><button onclick="${cancel}">Cancel</button></div></div>`);
  assert.deepEqual((await dialog("const d = document.getElementById('d'); if (!d.classList.contains('shut')) d.classList.add('shut')")).map((i) => [i.by, i.changed]), [['Close', true]]);
  const dead = await drive('<div id="page"><div role="dialog"><button>Cancel</button></div></div>');
  assert.deepEqual(dead.map((i) => [i.by, i.changed]), [['Cancel', false]]);
});

test('the link of a message that leads nowhere is named; one that opens something, and a plain link of the page, are not', { skip: NO_BROWSER, timeout: budget(60000) }, async () => {
  const found = await drive(`<div id="page"><div role="status"><a href="#reading">Send your reading</a></div>
    <div role="alert"><a href="#pay" onclick="document.getElementById('form').textContent = 'How much?'">Pay now</a></div><p><a href="#history">See history</a></p><p id="form"></p></div>`);
  assert.deepEqual(found.map((i) => [i.by, i.changed]), [['Send your reading', false], ['Pay now', true]]);
});

test('one choice of several is held to giving way to another, and a control that sends the person to a field answered', { skip: NO_BROWSER, timeout: budget(60000) }, async () => {
  const day = (n, on = false) => `<button aria-pressed="${on}" onclick="for (const b of this.parentNode.children) b.setAttribute('aria-pressed', b === this)">${n} May</button>`;
  const found = await drive(`
    <div id="page">
      <div role="group">${day(4)}${day(5)}${day(6)}</div>
      <div><button aria-pressed="false" onclick="this.setAttribute('aria-pressed', 'true')">Bold</button><button aria-pressed="false" onclick="this.setAttribute('aria-pressed', 'true')">Italic</button></div>
      <button onclick="document.getElementById('f').focus()">Send it</button>
      <input id="f" aria-label="Name">
    </div>`);
  assert.deepEqual(found.filter((i) => i.kind === 'toggle').map((i) => [i.by, i.flips]), [['4 May', true], ['5 May', true], ['6 May', true], ['Bold', false], ['Italic', false]]);
  assert.equal(found.find((i) => i.by === 'Send it')?.changed, true);
});

test('the choice already made is no dead control: clicking it again rightly changes nothing', { skip: NO_BROWSER, timeout: budget(60000) }, async () => {
  const found = await drive('<div id="page"><label><input type="radio" name="s" checked>Standard</label><label><input type="radio" name="s">First</label></div>');
  assert.deepEqual(found.filter((i) => i.kind === 'acts' && !i.changed), []);
});
