// The two faults of a page read on its ground (page-grounds.mjs): words in the colour of what is behind them, the page's
// own and a preview's together, and a preview with a tall band where nothing is drawn.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findChrome, launchChrome, connectCDP, openPage } from '../lib/cdp.mjs';
import { groundsReader } from '../lib/page-grounds.mjs';

const CHROME = findChrome({ playwright: true }), skip = CHROME && typeof WebSocket !== 'undefined' ? false : 'no Chrome available';

async function read(body) {
  const { wsUrl, kill } = await launchChrome(CHROME, { tmpPrefix: 'cc-grounds-' }), { send, close } = await connectCDP(wsUrl);
  try {
    const { sessionId } = await openPage(send, 'about:blank');
    await send('Emulation.setDeviceMetricsOverride', { width: 1000, height: 900, deviceScaleFactor: 1, mobile: false }, sessionId);
    const { frameTree } = await send('Page.getFrameTree', {}, sessionId);
    await send('Page.setDocumentContent', { frameId: frameTree.frame.id, html: `<!doctype html><style>body{margin:0;background:#111;color:#eee}.pg-preview{background:#fff;color:#111}</style>${body}` }, sessionId);
    const r = groundsReader(send, sessionId); await r.at({ name: 'Desktop' }, 'dark'); return r.found();
  } finally { close(); kill(); }
}
const preview = (id, inside, style = '') => `<div class="pg-preview" id="${id}" style="${style}">${inside}</div>`;

test('words in the colour of their ground are named, and what is dimmed, over a picture, changing colour or a system\'s own is not', { skip, timeout: 120000 }, async () => {
  const found = await read(`<p id="gone" style="color:#161616">Affected products</p><p id="fine">Read me</p><p id="dim" style="color:#161616;opacity:.4">Dimmed</p>
    <p id="art" style="color:#161616;background-image:linear-gradient(#fff,#fff)">On a picture</p><button disabled style="background:#111;color:#161616">Off</button>
    <style>@keyframes swap{from,to{color:#161616}}@keyframes spin{to{rotate:1turn}}</style><p id="turning" style="animation:swap 9s infinite">2</p><p id="spun" style="color:#161616;animation:spin 9s infinite">Turned</p>
    ${preview('own', '<b>One</b><b>Two</b><b>Three</b><i style="color:#fefefe">Faint</i>')}
    ${preview('wrong', '<div><template shadowrootmode="open"><b>One</b><b>Two</b><b>Three</b></template></div>', 'color:#fafafa')}`);
  assert.deepEqual(found.filter((f) => f.kind === 'unread').map((f) => [f.where, !!f.preview]), [['#gone', false], ['#spun', false], ['#wrong', true]]);
  assert.match(found.find((f) => f.where === '#gone').says, /"Affected products" in #gone is the colour of what is behind it \(1\.\d+:1\), so it cannot be read \(Desktop, dark only\)/);
  assert.match(found.find((f) => f.where === '#wrong').says, /stands on the ground of another theme: 3 of its 3 words/);
});

test('a preview with a tall band where nothing is drawn is named, and one filled, or only roomy, is not', { skip, timeout: 120000 }, async () => {
  const bar = '<div style="height:40px;background:#246"></div>';
  const found = await read(preview('hollow', `${bar}<div style="height:600px"></div>${bar}`) + preview('filled', '<div style="height:700px;border:1px solid #888">Dialog</div>') + preview('roomy', bar, 'height:380px') + preview('under', bar, 'height:900px'));
  assert.deepEqual(found.filter((f) => f.kind === 'emptystage').map((f) => [f.where, f.gap]), [['#hollow', 600], ['#under', 860]]);
});
