// The token the Playground names behind a value is the one the winning rule reads, as a browser weighs the rules.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { templateText } from '../lib/control-center-template.mjs';
import { findChrome, launchChrome, connectCDP, openPage } from '../lib/cdp.mjs';
import { budget, tempDir } from './helpers.mjs';

const CHROME = findChrome({ playwright: true });
const tpl = templateText();
const src = tpl.slice(tpl.indexOf('  var RULES = null;'), tpl.indexOf('  // Which of its properties the value is, for a value the inspector'));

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
    :root { --line: #111111; --blue: #0000ff; --words: #222222; --pad: 8px; --wide: 24px; --round: 4px; }
    .tile:not(.tile--on) { border: 0 }
    .tile--blue.tile--set { border: 1px solid var(--blue) }
    .edge { border-block: 1px solid }
    .edge { border-block-color: var(--blue) }
    .row { border-block-start: 1px solid var(--line); padding-block: var(--pad); padding-inline: var(--pad) var(--wide); border-start-start-radius: var(--round) }
    .cut { border: none; border-block-start: 1px solid var(--line) }
    .cut2 { border-block-start: 1px solid var(--line); border: 1px solid var(--blue) }
    .go { color: var(--go-own, var(--words)) }
    :is(.shelf, .tray) { color: var(--blue) }
  </style><div class="pg-preview"><i class="tile tile--blue tile--set" id="tile"></i><p class="row" id="row"></p><s class="edge" id="edge"></s><q class="cut" id="cut"></q><q class="cut2" id="cut2"></q><a class="go" id="go"></a><b class="go" id="own" style="--go-own: red"></b><u class="tray" id="tray"></u></div>`);
  const browser = await launchChrome(CHROME, { tmpPrefix: 'dse-token-' });
  try {
    const { send } = await connectCDP(browser.wsUrl);
    const { sessionId } = await openPage(send, pathToFileURL(file).href);
    const asked = [['tile', 'border-top-color'], ['edge', 'border-top-color'], ['row', 'border-top-color'], ['row', 'padding-top'], ['row', 'padding-bottom'], ['row', 'padding-left'], ['row', 'padding-right'], ['row', 'border-top-left-radius'], ['go', 'color'], ['own', 'color'], ['tray', 'color'], ['cut', 'border-top-color'], ['cut2', 'border-top-color']];
    const expression = `(() => { function resolvedVar(el, n) { return getComputedStyle(el).getPropertyValue(n).trim(); } ${src}
      return JSON.stringify(${JSON.stringify(asked)}.map(([id, p]) => declaredVar(document.getElementById(id), p))); })()`;
    const r = await send('Runtime.evaluate', { expression, returnByValue: true }, sessionId);
    assert.deepEqual(JSON.parse(r.result?.value ?? 'null'), ['--blue', '--blue', '--line', '--pad', '--pad', '--pad', '--wide', '--round', '--words', '--go-own', '--blue', '--line', '--blue'], r.exceptionDetails?.exception?.description ?? r.result?.value);
  } finally { browser.kill(); }
});
