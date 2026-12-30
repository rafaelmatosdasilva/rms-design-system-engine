// The tokens a Playground lists, held to what the drawing reads (playground-tokens.mjs): one nothing reads is named, and
// one the drawing reads at another width only (its rule for a phone sets another token) is not.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findChrome, launchChrome, connectCDP, openPage } from '../lib/cdp.mjs';
import { tokensExpression } from '../lib/playground-tokens.mjs';

const CHROME = findChrome({ playwright: true }), skip = CHROME && typeof WebSocket !== 'undefined' ? false : 'no Chrome available';
const row = (label, token) => `<tr><td>${label}</td><td><b data-tk-var="${token}">x</b></td></tr>`;
const page = (css, inside, rows) => `<!doctype html><style>:root{--wide-size:20px;--phone-size:14px;--dead:9px}${css}</style>
  <section id="c-nav"><div class="pg-preview">${inside}</div><table class="pg-tokens"><tbody>${rows}</tbody></table></section>`;

async function read(width, ...pages) {
  const { wsUrl, kill } = await launchChrome(CHROME, { tmpPrefix: 'cc-tokens-' }), { send, close } = await connectCDP(wsUrl);
  try {
    const { sessionId } = await openPage(send, 'about:blank'), out = [];
    await send('Emulation.setDeviceMetricsOverride', { width, height: 800, deviceScaleFactor: 1, mobile: false }, sessionId);
    const { frameTree } = await send('Page.getFrameTree', {}, sessionId);
    for (const html of pages) {
      await send('Page.setDocumentContent', { frameId: frameTree.frame.id, html }, sessionId);
      const r = await send('Runtime.evaluate', { expression: tokensExpression('c-nav'), returnByValue: true }, sessionId);
      assert.ok(!r.exceptionDetails, JSON.stringify(r.exceptionDetails));
      out.push(r.result.value.findings.filter((f) => f.kind === 'token-moves-nothing').map((f) => f.token));
    }
    return out;
  } finally { close(); kill(); }
}
const phoneFirst = '.link{font-size:var(--phone-size)}@media (min-width:768px){.link{font-size:var(--wide-size)}}';
const wideFirst = '.link{font-size:var(--wide-size)}@media (max-width:767px){.link{font-size:var(--phone-size)}}';
const rows = row('font size', '--wide-size') + row('gap', '--dead'), link = '<a class="link">Orders</a>';
const inShadow = `<div><template shadowrootmode="open"><style>${phoneFirst}</style>${link}</template></div>`;

test('a token read at another width only is no fault, one nothing reads is, in the page and in a shadow root', { skip, timeout: 120000 }, async () => {
  const pages = [page(phoneFirst, link, rows), page(wideFirst, link, rows), page('', inShadow, rows)];
  assert.deepEqual(await read(375, ...pages), [['--dead'], ['--dead'], ['--dead']]);
  assert.deepEqual(await read(1200, ...pages), [['--dead'], ['--dead'], ['--dead']]);
  // A width that decides something else is no excuse: the rule that reads it is not the drawing's.
  const other = page('.menu{gap:var(--dead)}@media (min-width:768px){.menu{gap:0}}@media (max-width:767px){.link{color:#123}}.link{font-size:var(--wide-size)}', link, rows);
  assert.deepEqual(await read(375, other), [['--dead']]);
});
