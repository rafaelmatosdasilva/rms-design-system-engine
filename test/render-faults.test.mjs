// What only a drawn page shows (render-faults.mjs), read in a real Chrome: each check finds its own planted fault, a
// clean page has none, and a check that misses its planted fault is said as not proved, its findings left out.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KINDS, DETAIL_KINDS, PLANTED, drawnFonts, unreachedFonts, prove, readScroll, renderFaults, faultLines, faultLine, faultsOf, detailsOf } from '../lib/render-faults.mjs';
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

test('a row that sticks to the top is no bar at the bottom, wherever it stands; one fixed there is', { skip, timeout: 120000 }, async () => {
  const rows = (n) => Array.from({ length: n }, (_, i) => `<p class="row">Row ${i}</p>`).join('');
  // A filter row that sticks to the top, standing at the window's bottom edge with rows under it: nothing holds it there.
  const top = `<style>html,body{margin:0;height:100vh;overflow:hidden}.head{position:sticky;top:0;height:40px;background:#fff}.row{height:60px;margin:0}</style><div style="height:560px"></div><div class="head">Filters</div>${rows(6)}`;
  await withPage(top, async (send, sessionId) => assert.deepEqual((await readScroll(send, sessionId)).filter((f) => f.kind === 'endhidden'), []));
  const fixed = `<style>body{margin:0}.bar{position:fixed;left:0;right:0;bottom:0;height:80px;background:#fff}.row{height:60px;margin:0}</style>${rows(30)}<div class="bar">Bar</div>`;
  await withPage(fixed, async (send, sessionId) => {
    const end = (await readScroll(send, sessionId)).filter((f) => f.kind === 'endhidden');
    assert.deepEqual(end.map((f) => [f.bar, f.text]), [['.bar', 'Row 29']]);
  });
});

test('words handed to a web component are in the font of the slot they land in, not the one their own tag names', { skip, timeout: 120000 }, async () => {
  const page = `<style>acme-sign{font-family:"Dse Planted Absent Face"}</style><acme-sign><template shadowrootmode="open"><style>b{font-family:Georgia}</style><b><slot></slot></b></template>Harbor</acme-sign>`;
  await withPage(page, async (send, sessionId) => {
    const r = await renderFaults(send, sessionId, { widths: [{ name: 'Desktop', px: 800 }], schemes: ['light'] });
    assert.deepEqual(r.findings.filter((f) => f.kind === 'fallbackfont'), []);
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
    assert.deepEqual(by('controlcover').map((f) => [f.text, f.withText]), [['Under', 'Cover']]);
    assert.equal(by('fallbackfont')[0]?.family, 'Dse Planted Absent Face');
    assert.equal(by('scrolltrap')[0]?.where, '.list');
    assert.equal(by('scrollsqueezed')[0]?.where, '.thin');
    assert.equal(by('endhidden')[0]?.bar, '.bar');
    assert.match(faultLines(r).join('\n'), /the page reported an error: TypeError/);
    // The details that make a screen feel unfinished, each where it was planted, advisory.
    assert.deepEqual(by('nestedcorner').map((f) => [f.where, f.in, f.outer, f.gap, f.inner, f.want]), [['.inner', '.nest', 16, 12, 12, 4]]);
    assert.equal(by('stickyhover')[0]?.selector, '.hov:hover');
    assert.equal(by('stickyhover')[0]?.property, 'background-color');
    assert.equal(by('shiftingfigures')[0]?.where, '.figures');
    assert.ok(by('shiftingfigures')[0]?.by > 1, 'digit 1 is drawn wider than 0 on the planted page');
    assert.equal(by('transitionall')[0]?.where, '.moving');
    assert.equal(by('twothemes')[0]?.by, '[data-theme="dark"]');
    assert.deepEqual(by('rootmargin').map((f) => f.where), ['.tile'], 'only the planted class, not the page\'s own layout margins');
    for (const k of DETAIL_KINDS) assert.ok(by(k).every((f) => f.detail), `${k} is a detail`);
    assert.equal(faultsOf(r).length + detailsOf(r).length, r.findings.length);
    const lines = faultLines(r);
    const at = lines.findIndex((l) => /^9 details that make a screen feel unfinished \(advisory\):$/.test(l));
    assert.ok(at > 0, lines.join('\n'));
    assert.ok(lines.slice(at + 1, at + 10).every((l) => l.startsWith('   ')), 'the details are indented under their line, after the faults');
    assert.match(lines.slice(at + 1, at + 10).find((l) => /\.inner rounds/.test(l)) ?? '', /\.inner rounds its top left corner 12px inside \.nest, whose 16px corner is 12px away: a corner inside a corner follows the outer one less the gap, 4px here/);
  });
});

// The control center's menu slides off a narrow screen as its page is read: picked while it was still there, it was gone
// at the first turn of the wheel, and every turn left went to the page behind it. Counted, never timed.
test('a scroller that leaves from under the pointer is no trap, and the wheel stops at the first turn the page takes', { skip, timeout: 120000 }, async () => {
  const html = `<style>body{margin:0;height:3000px}.menu{position:fixed;left:0;top:0;width:300px;height:400px;overflow-y:auto}.menu.gone{left:-400px}</style>
    <div class="menu"><p style="height:9000px;margin:0">Menu</p></div>`;
  await withPage(html, async (send, sessionId) => {
    await send('Runtime.evaluate', { expression: "addEventListener('mousemove', () => document.querySelector('.menu').classList.add('gone'))" }, sessionId);
    let turns = 0;
    const counted = (method, params, session) => { if (params?.type === 'mouseWheel') turns++; return send(method, params, session); };
    const found = await readScroll(counted, sessionId);
    assert.deepEqual(found.filter((f) => f.kind === 'scrolltrap'), []);
    assert.ok(turns >= 1 && turns <= 5, `${turns} turns of the wheel: one the page takes is the answer, and it was tried 43 times`);
  });
});

test('the details are left out where asked, findings and proof alike', { skip, timeout: 120000 }, async () => {
  await withPage(PLANTED, async (send, sessionId) => {
    const r = await renderFaults(send, sessionId, { widths: [{ name: 'Desktop', px: 800 }], schemes: ['light'], details: false });
    assert.deepEqual(r.findings.filter((f) => DETAIL_KINDS.includes(f.kind)), []);
    assert.deepEqual(r.proved.filter((k) => DETAIL_KINDS.includes(k)), []);
    assert.ok(r.findings.some((f) => f.kind === 'clippedshadow'), 'the faults are still read');
  });
});

test('a detail is read only where it holds: a hover inside its media query, tabular figures, a corner that follows, one theme switch, a margin on a parent', { skip, timeout: 120000 }, async () => {
  const page = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}
@font-face{font-family:"Dse Test Wide One";src:local("Arial"),local("Helvetica"),local("Helvetica Neue"),local("Liberation Sans"),local("DejaVu Sans"),local("Roboto"),local("Noto Sans"),local("Ubuntu"),local("Segoe UI");unicode-range:U+0031;size-adjust:160%}
main{display:grid;gap:16px;padding:20px}
.nest{border-radius:16px;padding:12px;background:#ddd;width:200px}.nest .inner{border-radius:4px;background:#999;height:40px}
.far{border-radius:16px;padding:24px;background:#ddd;width:200px}.far .inner{border-radius:0;background:#999;height:40px}
@media (hover:hover){.hov:hover{background:#036;color:#fff}}
.moving{transition:background-color .3s,color .3s}
:root:not([data-theme]) .themed{background:#eee}@media (prefers-color-scheme:dark){:root:not([data-theme]) .themed{background:#111}}
[data-theme="dark"] .themed{background:#000}
.figures{font-family:"Dse Test Wide One",sans-serif;font-variant-numeric:tabular-nums}
.card{margin:0;padding:8px}
</style></head><body><main>
<div class="nest"><div class="inner">Nested</div></div>
<div class="far"><div class="inner">Far inside</div></div>
<button class="hov">Hover</button>
<div class="moving">Moving</div>
<div class="themed">Themed</div>
<div class="card">Card</div>
<table><tr><td class="figures">1,234.50</td><td>Plain words</td></tr></table>
</main></body></html>`;
  await withPage(page, async (send, sessionId) => {
    const r = await renderFaults(send, sessionId, { widths: [{ name: 'Phone', px: 360 }, { name: 'Desktop', px: 1024 }], schemes: ['light', 'dark'] });
    assert.deepEqual(detailsOf(r).map(faultLine), []);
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

test('a box that clips a little past its edge shows a ring that near, and cuts one further out', { skip, timeout: 120000 }, async () => {
  const page = `<!doctype html><html><head><style>body{margin:40px;font:16px sans-serif}.box{overflow:clip;width:200px;height:40px;margin:20px}.room{overflow-clip-margin:4px}
    button{width:200px;height:40px}button:focus{outline:2px solid #06c;outline-offset:1px}.box .far:focus{outline-offset:6px}</style></head><body>
    <div class="box room"><button>Seen</button></div><div class="box"><button>Cut</button></div><div class="box room"><button class="far">Far</button></div></body></html>`;
  await withPage(page, async (send, sessionId) => {
    const r = await renderFaults(send, sessionId, { widths: [{ name: 'Desktop', px: 800 }], schemes: ['light'] });
    assert.deepEqual(r.findings.filter((f) => f.kind === 'clippedring').map((f) => f.text), ['Cut', 'Far']);
  });
});

test('a ring drawn mostly over its control, and a control kept to a pixel, have no ring cut', { skip, timeout: 120000 }, async () => {
  const page = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}.box{overflow:hidden;width:200px;height:40px}
    .in{width:200px;height:40px}.in:focus{outline:3px solid #06c;outline-offset:-2px}.out:focus{outline:3px solid #06c}.dot{width:1px;height:1px;padding:0;border:0;overflow:hidden}</style></head><body>
    <div class="box"><button class="in">Inside</button></div><div class="box"><button class="in out">Outside</button></div><div class="box"><button class="in out dot">Unseen</button></div></body></html>`.replace('.out:focus{', '.in.out:focus{outline-offset:0;').replace('.dot{', '.in.dot{');
  await withPage(page, async (send, sessionId) => {
    const r = await renderFaults(send, sessionId, { widths: [{ name: 'Desktop', px: 800 }], schemes: ['light'] });
    assert.deepEqual(r.findings.filter((f) => f.kind === 'clippedring').map((f) => f.text), ['Outside']);
  });
});

test('a clean page has nothing to say', { skip, timeout: 120000 }, async () => {
  const clean = '<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}main{padding:24px}.card{border-radius:12px;overflow:hidden;box-shadow:0 2px 6px rgba(0,0,0,.3);padding:16px}.card img{display:block;width:100%;height:40px;background:#ccc}button:focus-visible{outline:2px solid #06c}</style></head><body><main><div class="card"><div class="photo" style="height:40px;background:#ccc"></div><p>Words</p><button>Go</button></div><p>More words</p></main></body></html>';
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

test('an open tooltip covers what is under it: its words are over none, unless it has no ground of its own', { skip, timeout: 120000 }, async () => {
  const page = (ground) => `<p style="margin:20px;width:200px">Words of the page</p><span role="tooltip" style="position:absolute;left:16px;top:16px;width:220px;${ground}"><b>What it says</b></span>`;
  const over = async (ground) => { let n; await withPage(page(ground), async (send, sessionId) => { n = (await renderFaults(send, sessionId, { widths: [{ name: 'Desktop', px: 800 }], schemes: ['light'] })).findings.filter((f) => f.kind === 'textovertext').length; }); return n; };
  assert.deepEqual(await Promise.all([over('background:#111;color:#fff'), over(''), over('background:rgba(0,0,0,.3)')]), [0, 1, 1]);
});

test('an open dialog on its own ground covers the page, and a menu that slides away as the screen narrows is read once it is away', { skip, timeout: 120000 }, async () => {
  const over = async (html, widths) => { let n; await withPage(html, async (send, sessionId) => { n = (await renderFaults(send, sessionId, { widths, schemes: ['light'] })).findings.filter((f) => f.kind === 'textovertext').length; }); return n; };
  const words = '<p style="margin:20px;width:200px">Words of the page</p>', one = [{ name: 'Desktop', px: 800 }];
  const dialog = (ground) => `${words}<div role="dialog" style="position:fixed;left:16px;top:16px;width:220px;${ground}"><b>Pay the bill</b></div>`;
  const menu = (away) => `<style>.menu{position:fixed;left:16px;top:16px;width:220px;transition:transform 2s}@media (max-width:600px){.menu{${away}}}</style><p style="margin:20px 20px 20px 300px;width:200px" class="page">Words of the page</p><style>@media (max-width:600px){.page{margin-left:20px!important}}</style><nav class="menu"><b>Orders list</b></nav>`;
  const both = [{ name: 'Desktop', px: 800 }, { name: 'Phone', px: 375 }];
  assert.deepEqual(await Promise.all([over(dialog('background:#fff'), one), over(dialog(''), one), over(menu('transform:translateX(-400px)'), both), over(menu(''), both)]), [0, 1, 0, 1]);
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

test('alignment on the planted page: the block off the grid, the uneven cards and the panel\'s content are each named', { skip, timeout: 120000 }, async () => {
  await withPage(PLANTED, async (send, sessionId) => {
    const r = await renderFaults(send, sessionId, { widths: [{ name: 'Desktop', px: 800 }], schemes: ['light'] });
    const by = (k) => r.findings.filter((f) => f.kind === k);
    assert.deepEqual(by('offgrid').map((f) => [f.where, f.side, f.off]), [['.grid-b', 'left', 3]]);
    assert.deepEqual(by('cardsuneven').map((f) => [f.where, f.parts.map((x) => x.part)]), [['.card', ['.card-action']]]);
    assert.deepEqual(by('panelinset').map((f) => [f.where, f.side, f.off, f.against]), [['.sheet-body', 'left', 4, '.sheet-title']]);
    const words = faultLines(r).join('\n');
    assert.match(words, /\.grid-b "Three pixels off": its left edge is 3px off the layout grid \(12 columns, 24px gutters\)/);
    assert.match(words, /\.sheet-body "Body words" in \.sheet misses the left edge of its title \(\.sheet-title\) by 4px/);
    assert.ok(!words.includes(';'));
  });
});

test('alignment has a tolerance: a sub-pixel, a block placed far from the grid, a page with no grid, cards alike and a panel on its edges say nothing', { skip, timeout: 120000 }, async () => {
  const page = ({ grid = true, nudge = 0.8, far = false }) => `<!doctype html><html><head><style>${grid ? ':root{--layout-columns:12;--layout-gutter:24px}' : ''}
    body{margin:0;font:16px sans-serif}</style></head><body><div class="frame" style="max-width:600px">
    <div class="row" style="display:flex"><div class="a" style="flex:none;width:80px">A</div><div class="b" style="flex:none;margin-left:${far ? 38 : 24 + nudge}px;width:184px">B</div></div>
    <div class="cards" style="display:flex;gap:16px"><div class="card" style="width:150px;display:grid;grid-template-rows:4em auto"><p class="card-title" style="margin:0">Short</p><button class="card-action">Go</button></div>
    <div class="card" style="width:150px;display:grid;grid-template-rows:4em auto"><p class="card-title" style="margin:0">A longer title over two lines</p><button class="card-action">Go</button></div></div>
    <div role="dialog" class="sheet" style="position:relative;width:300px"><h2 style="margin:0 0 0 24px">Title</h2><button aria-label="Close" style="position:absolute;right:24px;top:0">×</button><p class="body" style="margin:0 24px">Body</p></div>
    </div></body></html>`;
  for (const opts of [{}, { far: true }, { grid: false, nudge: 3 }]) {
    await withPage(page(opts), async (send, sessionId) => {
      const r = await renderFaults(send, sessionId, { widths: [{ name: 'Desktop', px: 800 }], schemes: ['light'], scroll: false });
      assert.deepEqual(r.findings.filter((f) => ['offgrid', 'cardsuneven', 'panelinset'].includes(f.kind)), [], JSON.stringify(opts));
    });
  }
  // The same page with the block 3px off and the grid named: it is said. With details: false (the control center's own pages), it is not.
  await withPage(page({ nudge: 3 }), async (send, sessionId) => {
    const on = await renderFaults(send, sessionId, { widths: [{ name: 'Desktop', px: 800 }], schemes: ['light'], scroll: false });
    assert.deepEqual(on.findings.filter((f) => f.kind === 'offgrid').map((f) => f.where), ['.b']);
    const off = await renderFaults(send, sessionId, { widths: [{ name: 'Desktop', px: 800 }], schemes: ['light'], scroll: false, details: false, proof: { proved: new Set(KINDS), missed: [] } });
    assert.deepEqual(off.findings.filter((f) => f.kind === 'offgrid'), []);
  });
});

test('a hard edge in the element\'s own colour, or a clear one, is no shadow cut; a line of another colour is', { skip, timeout: 120000 }, async () => {
  const page = (shadow) => `<style>body{margin:0}.box{width:200px;overflow:hidden;background:#fff}.head{width:200px;height:30px;background:rgb(250, 250, 250);box-shadow:${shadow}}</style><div class="box"><div class="head">Head</div><p>Row</p></div>`;
  const cut = async (shadow) => { let n; await withPage(page(shadow), async (send, sessionId) => { n = (await renderFaults(send, sessionId, { widths: [{ name: 'Desktop', px: 800 }], schemes: ['light'] })).findings.filter((f) => f.kind === 'clippedshadow').length; }); return n; };
  assert.equal(await cut('rgb(250, 250, 250) 3px 0 0 0, rgba(0, 0, 0, 0) 4px 0 6px 0'), 0);
  assert.equal(await cut('rgb(200, 0, 0) 3px 0 0 0'), 1);
});

test('a fixed box inside a contained one is cut by what cuts that one, so its words are drawn over nothing; one held by the window is not', { skip, timeout: 120000 }, async () => {
  const page = (contain) => `<style>body{margin:0}.stage{height:60px;overflow:auto}.held{position:relative;height:300px;contain:${contain}}.dialog{position:fixed;top:100px;left:0;width:200px;height:40px}</style><div class="stage"><div class="held"><div class="dialog">Shelf name</div></div></div><p style="position:absolute;top:100px;left:0;margin:0">Words below</p>`;
  const over = async (contain) => { let n; await withPage(page(contain), async (send, sessionId) => { n = (await renderFaults(send, sessionId, { widths: [{ name: 'Desktop', px: 800 }], schemes: ['light'] })).findings.filter((f) => f.kind === 'textovertext').length; }); return n; };
  assert.equal(await over('layout'), 0);
  assert.equal(await over('none'), 1);
});

test('a menu short only in the window the browser was left with is no fault: the scroll is read at the width asked for', { skip, timeout: 120000 }, async () => {
  const page = '<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}.menu{height:max(20px, calc(100vh - 500px));overflow-y:auto}.menu p{margin:0;height:300px}</style></head><body><div class="menu"><p>Shelf</p></div></body></html>';
  await withPage(page, async (send, sessionId) => {
    const r = await renderFaults(send, sessionId, { widths: [{ name: 'Desktop', px: 800 }], schemes: ['light'] });
    assert.deepEqual(r.findings.map(faultLine), []);
  });
});

test('a menu beside the page that keeps its own scroll traps nothing: a box in the page that does is still found', { skip, timeout: 120000 }, async () => {
  const page = (css) => `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}main{height:3000px;margin-left:240px}.col{overflow-y:auto;overscroll-behavior:contain;height:300px;${css}}.col p{margin:0;height:900px}</style></head><body><main><div class="col"><p>Shelf</p></div></main></body></html>`;
  for (const [css, found] of [['position:fixed;top:0;left:0;width:200px', 0], ['width:200px', 1]]) await withPage(page(css), async (send, sessionId) => {
    const r = await renderFaults(send, sessionId, { widths: [{ name: 'Desktop', px: 800 }], schemes: ['light'] });
    assert.equal(r.findings.filter((f) => f.kind === 'scrolltrap').length, found, css);
  });
});

test('a font is said not to have loaded only while the element still names it: one given another font in between is no fault', async () => {
  const read = [{ family: 'Acme Sans', where: '.tile', text: 'Size' }];
  const page = (named) => async (method) => ({
    'DOM.getDocument': { root: { nodeId: 1 } },
    'DOM.querySelector': { nodeId: 2 },
    'CSS.getPlatformFontsForNode': { fonts: [{ familyName: 'Shelf Grotesk', glyphCount: 4 }] },
    'Runtime.evaluate': { result: { value: named } },
  })[method] ?? {};
  assert.equal((await drawnFonts(page('"Acme Sans"'), 's', read)).length, 1, 'it still names the font it is not drawn in');
  assert.deepEqual(await drawnFonts(page('"Shelf Grotesk"'), 's', read), [], 'it was given the font it is drawn in');
  assert.deepEqual(await drawnFonts(page(null), 's', read), [], 'it is gone');
});

test('a font from a service this computer cannot reach is not judged and the service is named once; one the service refuses is a fault', async () => {
  const { createServer } = await import('node:http');
  const refuses = createServer((q, r) => { r.statusCode = 400; r.end(); });
  await new Promise((r) => refuses.listen(0, '127.0.0.1', r));
  const open = `http://127.0.0.1:${refuses.address().port}/css2?family=Acme+Sans:wght@400`, shut = 'http://127.0.0.1:1/css2?family=Acme+Sans:wght@400';
  const page = (href, named = 'Acme Sans') => async (method, params) => ({
    'DOM.getDocument': { root: { nodeId: 1 } },
    'DOM.querySelector': { nodeId: 2 },
    'CSS.getPlatformFontsForNode': { fonts: [{ familyName: 'Shelf Grotesk', glyphCount: 4 }] },
    'Runtime.evaluate': { result: { value: /stylesheet/.test(params?.expression ?? '') ? [href] : `"${named}"` } },
  })[method] ?? {};
  const read = [{ family: 'Acme Sans', where: '.tile', text: 'Size' }, { family: 'Acme Sans', where: '.shelf', text: 'Row' }];
  try {
    assert.equal((await drawnFonts(page(open), 's', read)).length, 2, 'the service answers: the fault is the page\'s');
    assert.equal(unreachedFonts.size, 0);
    assert.deepEqual(await drawnFonts(page(shut), 's', read), []);
    assert.deepEqual([...unreachedFonts].map(([h, f]) => [h, [...f]]), [['127.0.0.1:1', ['Acme Sans']]]);
    assert.equal((await drawnFonts(page(shut, 'Harbor Text'), 's', [{ family: 'Harbor Text', where: '.tile', text: 'Size' }])).length, 1, 'a font no link names is still a fault');
  } finally { refuses.close(); unreachedFonts.clear(); }
});

test('a control that belongs in a field, a menu over the page and a fixed bar cover nothing', { skip, timeout: 120000 }, async () => {
  const at = (s) => `position:absolute;${s}`;
  const html = `<!doctype html><body style="margin:0"><div style="position:relative;width:240px;height:40px"><input aria-label="Search" style="width:240px;height:40px;box-sizing:border-box"><button aria-label="Clear" style="${at('right:4px;top:4px;width:32px;height:32px')}">x</button></div>
    <div style="position:relative;height:200px"><button style="width:200px;height:32px">Below</button><div role="menu" style="${at('left:0;top:0;background:#fff')}"><button style="width:200px;height:32px">Rename</button></div></div>
    <button style="${at('left:0;bottom:4px;width:200px;height:32px')}">Last</button><div style="position:fixed;left:0;right:0;bottom:0;height:48px;background:#fff"><button style="width:200px;height:32px">Pay</button></div></body>`;
  await withPage(html, async (send, sessionId) => {
    const r = await renderFaults(send, sessionId, { widths: [{ name: 'Desktop', px: 800 }], schemes: ['light'] });
    assert.deepEqual(r.findings.filter((f) => f.kind === 'controlcover').map(faultLine), []);
  });
});

test('a chip that scrolls clear of the button over its row is not covered, and one no scroll brings clear is', { skip, timeout: 120000 }, async () => {
  const row = (pad, own = '') => `<div style="position:relative;width:320px;height:32px"><div style="display:flex;gap:8px;overflow-x:auto;box-sizing:border-box;height:32px;width:320px"><button class="first" style="flex:none;width:200px;height:32px">First</button><button class="chip" style="flex:none;width:${pad ? 200 : 130}px;height:32px">Chip</button>${pad ? '<span style="flex:none;width:60px"></span>' : ''}</div><button class="more" ${own} aria-label="More" style="position:absolute;right:0;top:0;width:44px;height:32px"></button></div>`;
  const read = (html) => new Promise((done, fail) => { withPage(`<!doctype html><body style="margin:0">${html}</body>`, async (send, sessionId) => {
    const r = await renderFaults(send, sessionId, { widths: [{ name: 'Desktop', px: 800 }], schemes: ['light'] });
    done(r.findings.filter((f) => f.kind === 'controlcover').map((f) => f.text));
  }).catch(fail); });
  assert.deepEqual(await read(row(true)), []);
  assert.deepEqual(await read(row(false)), ['Chip']);
  assert.deepEqual(await read(row(false, 'aria-hidden="true" tabindex="-1"')), [], 'the arrow that moves the row leaves at its end');
});
