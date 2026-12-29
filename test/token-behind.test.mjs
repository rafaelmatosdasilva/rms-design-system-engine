// The token the Playground names behind a value is the one the winning rule reads, as a browser weighs the rules.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { templateText } from '../lib/control-center-template.mjs';
import { findChrome, launchChrome, connectCDP, openPage, waitForTrue } from '../lib/cdp.mjs';
import { budget, tempDir } from './helpers.mjs';

const CHROME = findChrome({ playwright: true });
const tpl = templateText();
const colours = tpl.slice(tpl.indexOf('  function toRGBA('), tpl.indexOf('  // A colour\'s key:'));
const src = colours + tpl.slice(tpl.indexOf('  var RULES = null'), tpl.indexOf('  // Which of its properties the value is, for a value the inspector'));

test('how much a selector weighs: what :not(), :is() and :has() hold, never themselves as well', () => {
  const weigh = new Function(`${src}; return specificity;`)();
  assert.equal(weigh('.tile:not(.tile--on)'), 200);
  assert.equal(weigh('.tile.tile--blue'), 200);
  assert.equal(weigh('.tile:not(span):hover'), 201);
  assert.equal(weigh('li.tile:nth-child(odd)'), 201);
  assert.equal(weigh(':where(.tile) a'), 1);
});

test('the token behind a value: the rule that wins, a side named by the way the text runs, the variable that holds something', { skip: CHROME && typeof WebSocket !== 'undefined' ? false : 'no Chrome', timeout: budget(120000) }, async () => {
  const dir = tempDir('token-behind-'), file = join(dir, 'index.html');
  writeFileSync(file, `<!DOCTYPE html><style>
    :root { --line: #111111; --blue: #0000ff; --words: #222222; --pad: 8px; --wide: 24px; --round: 4px; --thin: 1px; }
    .tile:not(.tile--on) { border: 0 }
    .tile--blue.tile--set { border: 1px solid var(--blue) }
    .edge { border-block: 1px solid }
    .edge { border-block-color: var(--blue) }
    .row { border-block-start: 1px solid var(--line); padding-block: var(--pad); padding-inline: var(--pad) var(--wide); border-start-start-radius: var(--round) }
    .cut { border: none; border-block-start: 1px solid var(--line) }
    .cut2 { border-block-start: 1px solid var(--line); border: 1px solid var(--blue) }
    .go { color: var(--go-own, var(--words)) }
    .thick { border: var(--thin) solid var(--blue) }
    .bare { border: var(--thin) solid }
    .tint { background: color-mix(in srgb, var(--blue) 8%, transparent) }
    :is(.shelf, .tray) { color: var(--blue) }
  </style><div class="pg-preview"><i class="tile tile--blue tile--set" id="tile"></i><p class="row" id="row"></p><s class="edge" id="edge"></s><q class="cut" id="cut"></q><q class="cut2" id="cut2"></q><a class="go" id="go"></a><b class="go" id="own" style="--go-own: red"></b><u class="tray" id="tray"></u><i class="thick" id="thick"></i><i class="bare" id="bare"></i><i class="tint" id="tint"></i></div>`);
  const browser = await launchChrome(CHROME, { tmpPrefix: 'dse-token-' });
  try {
    const { send } = await connectCDP(browser.wsUrl);
    const { sessionId } = await openPage(send, pathToFileURL(file).href);
    assert.ok(await waitForTrue(send, sessionId, "location.protocol === 'file:' && document.readyState === 'complete'", { tolerateErrors: true }), 'the page is there to be read');
    const asked = [['tile', 'border-top-color'], ['edge', 'border-top-color'], ['row', 'border-top-color'], ['row', 'padding-top'], ['row', 'padding-bottom'], ['row', 'padding-left'], ['row', 'padding-right'], ['row', 'border-top-left-radius'], ['go', 'color'], ['own', 'color'], ['tray', 'color'], ['cut', 'border-top-color'], ['cut2', 'border-top-color'], ['thick', 'border-top-color'], ['bare', 'border-top-color'], ['tint', 'background-color']];
    const expression = `(() => { function resolvedVar(el, n) { return getComputedStyle(el).getPropertyValue(n).trim(); } ${src}
      return JSON.stringify(${JSON.stringify(asked)}.map(([id, p]) => declaredVar(document.getElementById(id), p))); })()`;
    const r = await send('Runtime.evaluate', { expression, returnByValue: true }, sessionId);
    assert.deepEqual(JSON.parse(r.result?.value ?? 'null'), ['--blue', '--blue', '--line', '--pad', '--pad', '--pad', '--wide', '--round', '--words', '--go-own', '--blue', '--line', '--blue', '--blue', '', '--blue'], r.exceptionDetails?.exception?.description ?? r.result?.value);
  } finally { browser.kill(); }
});

test('the rows a Playground lists: a line by its colour, a tint by its token, a line height only where the text reads it', { skip: CHROME && typeof WebSocket !== 'undefined' ? false : 'no Chrome', timeout: budget(120000) }, async () => {
  const dir = tempDir('token-rows-'), file = join(dir, 'index.html');
  const lookup = tpl.slice(tpl.indexOf('  var VAR_NAMES = '), tpl.indexOf('  // Each part drawn inside the component, as it is now'));
  // Two texts of one style: the shelf's label only takes its size, the tile's takes its line height too, from the tile round it.
  writeFileSync(file, `<!DOCTYPE html><style>
    :root { --thin: 1px; --blue: #0000ff; --m-size: 12px; --m-lh: 17px; --m-weight: 600; }
    .tile, .shelf { font-size: var(--m-size); font-weight: var(--m-weight); border: var(--thin) solid var(--blue); background: color-mix(in srgb, var(--blue) 8%, transparent) }
    .tile { line-height: var(--m-lh) }
  </style><div class="pg-preview"><p class="tile" id="tile"><span id="read">Label</span></p><p class="shelf" id="shelf"><span id="unread">Label</span></p></div>`);
  const browser = await launchChrome(CHROME, { tmpPrefix: 'dse-rows-' });
  try {
    const { send } = await connectCDP(browser.wsUrl);
    const { sessionId } = await openPage(send, pathToFileURL(file).href);
    assert.ok(await waitForTrue(send, sessionId, "location.protocol === 'file:' && document.readyState === 'complete'", { tolerateErrors: true }), 'the page is there to be read');
    const expression = `(() => { const COMPONENTS = [], TYPE_FAMILY = null, TOKENS = { typography: [{ scale: 'm', size: { var: '--m-size' }, lh: { var: '--m-lh' }, weight: { var: '--m-weight' } }] };
      ${lookup}
      const at = (id) => document.getElementById(id), shelf = at('shelf'), cs = getComputedStyle(shelf);
      return JSON.stringify({ line: tokenName(shelf, cs.borderTopColor, 'color'), fill: tokenName(shelf, cs.backgroundColor, 'color'),
        read: fontTok(at('read'), getComputedStyle(at('read'))).includes('--m-lh'), unread: fontTok(at('unread'), getComputedStyle(at('unread'))).includes('--m-lh'),
        size: fontTok(at('unread'), getComputedStyle(at('unread'))).includes('--m-size'), left: document.querySelectorAll('[style]').length }); })()`;
    const r = await send('Runtime.evaluate', { expression, returnByValue: true }, sessionId);
    assert.deepEqual(JSON.parse(r.result?.value ?? 'null'), { line: '--blue', fill: '--blue', read: true, unread: false, size: true, left: 0 }, r.exceptionDetails?.exception?.description);
  } finally { browser.kill(); }
});

test('what a component draws past its own box keeps room after it on the stage, and a stage with room has none added', { skip: CHROME && typeof WebSocket !== 'undefined' ? false : 'no Chrome', timeout: budget(120000) }, async () => {
  const dir = tempDir('stage-room-'), file = join(dir, 'index.html');
  const own = tpl.slice(tpl.indexOf('    function roomPast() {'), tpl.indexOf('    if (window.ResizeObserver) { var seenRO = new ResizeObserver(function () { sayBare(); roomPast();'));
  const past = /\.pg-preview--past::after \{[^}]*\}/.exec(tpl)[0].replace('var(--cc-space-m)', '12px');
  // A row of 200 whose last control ends at 420, on stages of 300 and of 600.
  writeFileSync(file, `<!DOCTYPE html><style>.pg-preview { overflow: auto; position: relative; height: 60px } .row { width: 200px; display: flex } .cell { flex: none; width: 400px; height: 20px } button { flex: none; width: 20px; height: 20px; padding: 0; border: 0 } ${past}</style>
    ${[300, 600].map((w) => `<div class="pg-preview" id="s${w}" style="width:${w}px"><div class="row"><div class="cell"></div><button></button></div></div>`).join('')}`);
  const browser = await launchChrome(CHROME, { tmpPrefix: 'dse-room-' });
  try {
    const { send } = await connectCDP(browser.wsUrl);
    const { sessionId } = await openPage(send, pathToFileURL(file).href);
    assert.ok(await waitForTrue(send, sessionId, "location.protocol === 'file:' && document.readyState === 'complete'", { tolerateErrors: true }), 'the page is there to be read');
    const expression = `JSON.stringify([300, 600].map((w) => { const preview = document.getElementById('s' + w); ${own}
      roomPast(); roomPast(); return [preview.classList.contains('pg-preview--past'), preview.scrollWidth]; }))`;
    const r = await send('Runtime.evaluate', { expression, returnByValue: true }, sessionId);
    assert.deepEqual(JSON.parse(r.result?.value ?? 'null'), [[true, 432], [false, 600]], r.exceptionDetails?.exception?.description);
  } finally { browser.kill(); }
});
