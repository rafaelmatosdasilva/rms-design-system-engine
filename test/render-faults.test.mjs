// What only a drawn page shows (render-faults.mjs), read in a real Chrome: each check finds its own planted fault, a
// clean page has none, and a check that misses its planted fault is said as not proved, its findings left out.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KINDS, PLANTED, prove, renderFaults, faultLines, faultLine } from '../lib/render-faults.mjs';
import { findChrome, launchChrome, connectCDP } from '../lib/cdp.mjs';

const chrome = findChrome({ playwright: true });
const skip = !chrome || typeof WebSocket === 'undefined' ? 'no Chrome (set CHROME_PATH)' : false;

async function withPage(html, fn) {
  const browser = await launchChrome(chrome, { tmpPrefix: 'dse-faults-' });
  const cdp = await connectCDP(browser.wsUrl);
  try {
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank', newWindow: true });
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
    await cdp.send('Runtime.enable', {}, sessionId);
    await cdp.send('Page.enable', {}, sessionId);
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 800, height: 600, deviceScaleFactor: 1, mobile: false }, sessionId);
    const { frameTree } = await cdp.send('Page.getFrameTree', {}, sessionId);
    await cdp.send('Page.setDocumentContent', { frameId: frameTree.frame.id, html }, sessionId);
    return await fn(cdp.send, sessionId);
  } finally { cdp.close(); browser.kill(); }
}

test('every check finds its own planted fault', { skip, timeout: 120000 }, async () => {
  await withPage('<p>x</p>', async (send) => {
    const { proved, missed } = await prove(send);
    assert.deepEqual(missed, [], `missed: ${missed.join(', ')}`);
    for (const k of KINDS) assert.ok(proved.has(k), k);
  });
});

test('the planted page names each fault where it is', { skip, timeout: 120000 }, async () => {
  await withPage(PLANTED, async (send, sessionId) => {
    const r = await renderFaults(send, sessionId, { widths: [{ name: 'Desktop', px: 800 }], schemes: ['light'], errors: ['TypeError: x is undefined'] });
    const by = (k) => r.findings.filter((f) => f.kind === k);
    assert.equal(by('clippedshadow')[0]?.where, '.lifted');
    assert.equal(by('clippedring')[0]?.where, '.ringed');
    assert.equal(by('cornerspill')[0]?.in, '.rounded');
    assert.ok(by('textovertext').some((f) => /First|Second/.test(f.text)));
    assert.equal(by('fallbackfont')[0]?.family, 'Dse Planted Absent Face');
    assert.equal(by('scrolltrap')[0]?.where, '.list');
    assert.equal(by('scrollsqueezed')[0]?.where, '.thin');
    assert.equal(by('endhidden')[0]?.bar, '.bar');
    assert.match(faultLines(r).join('\n'), /the page reported an error: TypeError/);
  });
});

test('a tab flush with the edge of the row it scrolls in has its ring cut; a row that keeps room for the ring does not', { skip, timeout: 120000 }, async () => {
  // The row scrolled so its last tab ends flush with the row's edge: focus finds it in view and moves nothing.
  const page = (pad) => `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}
    .row{display:flex;gap:8px;width:300px;overflow-x:auto;padding:4px;${pad ? 'scroll-padding-inline:4px;' : ''}}
    .tab{flex:none;width:90px;height:32px}.tab:focus{outline:2px solid #06c;outline-offset:2px}</style></head><body>
    <div class="row">${'<button class="tab">Tab</button>'.repeat(5)}</div>
    <script>const r = document.querySelector('.row'), t = r.lastElementChild; r.scrollLeft = t.offsetLeft + t.offsetWidth - r.clientWidth - r.offsetLeft;</script></body></html>`;
  for (const [pad, cut] of [[false, true], [true, false]]) {
    await withPage(page(pad), async (send, sessionId) => {
      const r = await renderFaults(send, sessionId, { widths: [{ name: 'Desktop', px: 800 }], schemes: ['light'] });
      const rings = r.findings.filter((f) => f.kind === 'clippedring');
      assert.equal(rings.length > 0, cut, `${pad ? 'with' : 'without'} scroll-padding: ${r.findings.map(faultLine).join('; ')}`);
    });
  }
});

test('a field flush with the foot of a panel that scrolls has its ring cut; a panel that keeps room for the ring does not', { skip, timeout: 120000 }, async () => {
  // The panel scrolled so its last field ends flush with the panel's foot, as tabbing down to it leaves it.
  const page = (pad) => `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}
    .pane{height:200px;overflow-y:auto;padding:4px;${pad ? 'scroll-padding:4px;' : ''}}
    .field{display:block;width:200px;height:40px;margin:0 0 8px}.field:focus{outline:2px solid #06c;outline-offset:2px}</style></head><body>
    <div class="pane">${'<input class="field">'.repeat(8)}</div>
    <script>const p = document.querySelector('.pane'), f = p.lastElementChild; p.scrollTop = f.offsetTop + f.offsetHeight - p.clientHeight - p.offsetTop;</script></body></html>`;
  for (const [pad, cut] of [[false, true], [true, false]]) {
    await withPage(page(pad), async (send, sessionId) => {
      const r = await renderFaults(send, sessionId, { widths: [{ name: 'Desktop', px: 800 }], schemes: ['light'] });
      const rings = r.findings.filter((f) => f.kind === 'clippedring');
      assert.equal(rings.length > 0, cut, `${pad ? 'with' : 'without'} scroll-padding: ${r.findings.map(faultLine).join('; ')}`);
    });
  }
});

test('a clean page has nothing to say', { skip, timeout: 120000 }, async () => {
  const clean = '<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}.card{border-radius:12px;overflow:hidden;box-shadow:0 2px 6px rgba(0,0,0,.3);margin:24px;padding:16px}.card img{display:block;width:100%;height:40px;background:#ccc}button:focus-visible{outline:2px solid #06c}</style></head><body><main><div class="card"><div class="photo" style="height:40px;background:#ccc"></div><p>Words</p><button>Go</button></div><p>More words</p></main></body></html>';
  await withPage(clean, async (send, sessionId) => {
    const r = await renderFaults(send, sessionId, { widths: [{ name: 'Phone', px: 360 }, { name: 'Desktop', px: 1024 }], schemes: ['light', 'dark'] });
    assert.deepEqual(r.findings.map(faultLine), []);
  });
});

test("a marquee's content is cut at the edges of the box it moves through by design, wherever the moment finds it", { skip, timeout: 120000 }, async () => {
  const row = (anim) => `<div class="ticker"><div class="row"${anim ? ' style="animation:slide 9s linear infinite"' : ''}><span class="dot"></span>${'<span class="pill">Word</span>'.repeat(12)}<span class="dot"></span></div></div>`;
  const page = (anim) => `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}@keyframes slide{to{transform:translateX(-50%)}}
.ticker{overflow:clip;width:300px;margin:20px}.row{display:flex;gap:12px;width:max-content}.pill{padding:4px 8px}
.dot{flex:none;width:12px;height:12px;border-radius:50%;box-shadow:0 0 0 3px #333}</style></head><body><main>${row(anim)}</main></body></html>`;
  await withPage(page(true), async (send, sessionId) => {
    const r = await renderFaults(send, sessionId, { widths: [{ name: 'Desktop', px: 800 }], schemes: ['light'] });
    assert.deepEqual(r.findings.filter((f) => f.kind === 'clippedshadow').map(faultLine), [], 'an endless animation carries it');
  });
  await withPage(page(false), async (send, sessionId) => {
    const r = await renderFaults(send, sessionId, { widths: [{ name: 'Desktop', px: 800 }], schemes: ['light'] });
    assert.ok(r.findings.some((f) => f.kind === 'clippedshadow' && f.where === '.dot'), 'the same row standing still is still read');
  });
});

test('a page is read from its top, so a header that sticks is never read over the rows scrolled under it', { skip, timeout: 120000 }, async () => {
  const rows = Array.from({ length: 6 }, (_, g) => `<tr class="group"><th>Group ${g}</th></tr>` + Array.from({ length: 8 }, (_, i) => `<tr><td>Row ${g}.${i}</td></tr>`).join('')).join('');
  const page = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}table{border-collapse:collapse;width:300px}
td,th{padding:8px;text-align:left}.group th{position:sticky;top:0;background:#fff}</style></head><body><main><table>${rows}</table></main></body></html>`;
  await withPage(page, async (send, sessionId) => {
    await send('Runtime.evaluate', { expression: 'window.scrollTo(0, 900)' }, sessionId);
    const r = await renderFaults(send, sessionId, { widths: [{ name: 'Phone', px: 360 }, { name: 'Desktop', px: 800 }], schemes: ['light'] });
    assert.deepEqual(r.findings.filter((f) => f.kind === 'textovertext').map(faultLine), []);
  });
});

test('words cut short by the box they are in are read only where they are drawn: an ellipsis is never over the next cell', { skip, timeout: 120000 }, async () => {
  const name = 'table/GroupbyParameterWithAnUnbrokenNameRunningLong';
  const page = (cut) => `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}table{table-layout:fixed;width:400px;border-collapse:collapse}td{padding:4px}
.cut{display:block;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}.start{direction:rtl;text-align:left}.whole{display:block;white-space:nowrap}
.lifted{position:relative;overflow:hidden;height:24px}.lifted b{position:absolute;left:0;top:0;white-space:nowrap}</style></head><body><main><table>
<tr><td><span class="${cut ? 'cut' : 'whole'}">${name}</span></td><td>Components</td></tr>
<tr><td><span class="${cut ? 'cut start' : 'whole'}"><bdi>--${name}</bdi></span></td><td>Foundations</td></tr>
<tr><td><div class="${cut ? 'lifted' : ''}"><b>${name}</b></div></td><td>Placed</td></tr>
</table></main></body></html>`;
  await withPage(page(true), async (send, sessionId) => {
    const r = await renderFaults(send, sessionId, { widths: [{ name: 'Desktop', px: 800 }], schemes: ['light'] });
    assert.deepEqual(r.findings.filter((f) => f.kind === 'textovertext').map(faultLine), [], 'cut at its end, at its start, or by the box it is placed in');
  });
  await withPage(page(false), async (send, sessionId) => {
    const r = await renderFaults(send, sessionId, { widths: [{ name: 'Desktop', px: 800 }], schemes: ['light'] });
    const over = r.findings.filter((f) => f.kind === 'textovertext').map((f) => f.withText);
    for (const t of ['Components', 'Placed']) assert.ok(over.includes(t), `the same words left whole run over the next cell, and are read there: ${over.join(', ')}`);
  });
});

test('a check that misses its planted fault is said, and what it found is left out', { skip, timeout: 120000 }, async () => {
  await withPage(PLANTED, async (send, sessionId) => {
    const proof = { proved: new Set(KINDS.filter((k) => k !== 'textovertext')), missed: ['textovertext'] };
    const r = await renderFaults(send, sessionId, { widths: [{ name: 'Desktop', px: 800 }], schemes: ['light'], proof });
    assert.ok(!r.findings.some((f) => f.kind === 'textovertext'));
    assert.match(faultLines(r).at(-1), /not proved on this run, so left out: textovertext/);
  });
});

test("a product's health says whether its pages draw whole, from what the drawn pages showed", async () => {
  const { productHealth } = await import('../lib/product-health.mjs');
  const page = (file, findings, missed = []) => ({ file, normal: { requests: [], timings: {}, bytes: 0, drawn: { findings, missed } }, slow: { requests: [], timings: {}, bytes: 0 } });
  const row = (measured) => productHealth({ product: { name: 'shop' }, measured }).find((r) => r.id === 'drawn');
  assert.equal(row({ pages: [page('shop/index.html', [])] }).rating, 'good');
  const mixed = row({ pages: [page('shop/index.html', []), page('shop/cart.html', [{ kind: 'scrolltrap', where: '.list' }], ['fallbackfont'])] });
  assert.equal(mixed.rating, 'mixed');
  assert.ok(mixed.evidence.some((e) => e === 'shop/cart.html: scrolltrap, .list'));
  assert.ok(mixed.unseen.some((u) => /not proved on this run: fallbackfont/.test(u)));
  assert.equal(row({ pages: [], why: 'no Chrome' }).rating, null);
});
