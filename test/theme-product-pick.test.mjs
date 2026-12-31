// A component picked on a product's own page, in the theme editor: what a web component keeps in a root of its own is read like
// any other part, its tokens are the ones it draws with there, and a value changed shows on that page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { budget, fixtureProject, tempDir } from './helpers.mjs';
import { findChrome, launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED } from '../lib/cdp.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const asCode = (v) => JSON.stringify(v).replace(/[<>/\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
const noChrome = findChrome({ playwright: true }) && typeof WebSocket !== 'undefined' ? false : 'no Chrome';

// The component as the system's own screen draws it, quiet, and as the product uses it, loud: each names its own tokens.
const chip = (kind) => `<tide-chip><template shadowrootmode="open"><style>:host { display: inline-block; } .box { padding: var(--padding-s); line-height: 1.5; } .quiet { background-color: var(--chip-background); } .loud { background-color: var(--button-background); border-radius: var(--radii-button); }</style><span class="box ${kind}"><b>Tide</b><slot></slot></span></template></tide-chip>`;
const LOOK = readFileSync(join(ENGINE, 'test', 'skill-evals', 'build-reference', 'src', 'styles', 'tokens.css'), 'utf8');
// The product wears its theme on a part of its own, holds a film, and one of its rules is kept to one part of the page.
const PAGE = `<!doctype html><html><head><style>.worn { ${/:root\s*\{([^}]*)\}/.exec(LOOK)[1]} ${Array.from({ length: 40 }, (_, i) => `--worn-${i}: ${i}px;`).join(' ')} }
@scope (.strip) { :scope { border-color: var(--field-border); } } body { margin: 0; } iframe { width: 20px; height: 20px; }</style></head>
<body><div class="worn"><div style="padding: 40px">${chip('loud')}</div><div class="strip">Plain words</div><iframe title="A film" src="about:blank"></iframe></div>
<script>setInterval(() => { const x = document.querySelector('tide-chip'), r = x.getBoundingClientRect(); parent.postMessage({ seen: getComputedStyle(x.shadowRoot.querySelector('.box')).backgroundColor, at: [r.left + r.width / 2, r.top + r.height / 2] }, '*'); }, 60);</script></body></html>`;

function build() {
  const dir = fixtureProject(join(ENGINE, 'test', 'fixtures', 'tidepool-figma'), 'product-pick-'), ref = join(ENGINE, 'test', 'skill-evals', 'build-reference');
  for (const p of ['src/styles/tokens.css', 'src/components/chip.css', 'src/components/Chip.jsx']) { mkdirSync(dirname(join(dir, p)), { recursive: true }); writeFileSync(join(dir, p), readFileSync(join(ref, p), 'utf8')); }
  const cfg = JSON.parse(readFileSync(join(dir, 'ds-config.json'), 'utf8'));
  writeFileSync(join(dir, 'ds-config.json'), JSON.stringify({ ...cfg, controlCenter: { ...(cfg.controlCenter ?? {}), themes: tempDir('product-pick-own-') } }));
  const made = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center', '--no-a11y-bake'], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  assert.equal(made.status, 0, made.stdout + made.stderr);
  const page = join(dir, '.design-system-engine-out', 'control-center', 'index.html'), mark = '<script type="application/json" id="cc-theme-editor-data">', html = readFileSync(page, 'utf8');
  const from = html.indexOf(mark), to = html.indexOf('</script>', from), data = JSON.parse(html.slice(from + mark.length, to)); assert.ok(from > 0);
  Object.assign(data, { specimen: { ...data.specimen, sections: [{ components: ['chip'] }] } });
  const set = `Object.assign(CC.components[0], { cls: 'tide', api: { tag: 'tide-chip' }, renders: [Object.assign({ props: {} }, (CC.components[0].renders || [])[0], { markup: ${asCode(chip('quiet'))} })] }); CC.products = [{ key: 'harbour', name: 'Harbour', page: ${asCode(PAGE)} }];`;
  writeFileSync(page, `${html.slice(0, from)}<script>${set}</script>${mark}${JSON.stringify(data).replace(/<\//g, '<\\/')}${html.slice(to)}`);
  return page;
}

test('a web component is picked on a product\'s page, with the tokens it draws with there, and a change shows on it', { skip: noChrome, timeout: budget(300000) }, async () => {
  const page = build(), c = await launchChrome(findChrome({ playwright: true }), { tmpPrefix: 'product-pick-' });
  try {
    const { send, on, close } = await connectCDP(c.wsUrl), errors = []; on('Runtime.exceptionThrown', (p) => errors.push(p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text));
    const { sessionId } = await openPage(send, `file://${page}`); await waitForTrue(send, sessionId, FILE_PAGE_LOADED);
    await send('Emulation.setDeviceMetricsOverride', { width: 1500, height: 900, deviceScaleFactor: 1, mobile: false }, sessionId);
    const run = async (expression) => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId); assert.ok(!r.exceptionDetails, `${expression}: ${r.exceptionDetails?.exception?.description}`); return r.result.value; };
    const until = async (expr) => assert.ok(await waitForTrue(send, sessionId, expr, { attempts: budget(30000) / 50, intervalMs: 50, tolerateErrors: true }), `never ready: ${expr}`);
    const listed = `[...document.querySelectorAll('.cc-ts-pick [data-hit]')].map((x) => x.getAttribute('data-hit')).sort().join()`;
    await run(`window.addEventListener('message', (e) => { if (e.data && e.data.seen) window.seen = e.data; }); location.hash = '#themes'`);
    await until(`!!document.querySelector('#themes .cc-th-new [data-menu-open]')?.offsetParent`);
    await run(`(() => { document.querySelector('#themes .cc-th-new [data-menu-open]').click(); document.querySelector('#cc-th-start:not([hidden]) [data-key="scratch"]').click(); })()`);
    const D = `[...document.querySelectorAll('.cc-ts-frame')].pop().contentDocument`;
    await until(`!!${D}?.querySelector('#ts-screen tide-chip')?.shadowRoot && !!document.querySelector('[data-te-view="comp"]')`);

    // From the list: it is drawn whole on its own, and its tokens are the ones its own root names.
    await run(`document.querySelector('[data-te-view="comp"]').click()`); await until(`!!document.querySelector('[data-te-comp="chip"]')`);
    await run(`document.querySelector('[data-te-comp="chip"]').click()`);
    await until(`!!${D}.querySelector('.cc-te-solo-hold tide-chip')?.shadowRoot?.querySelector('.quiet')`);
    assert.equal(await run(listed), '--chip-background,--chip-text,--padding-s', 'its own, its text\'s colour with them');
    await run(`document.querySelector('.cc-ts-pick [data-tok-done]').click()`);

    // On the product: Inspect, a click where it stands, and it is the one there that is asked.
    await run(`(() => { const s = document.getElementById('cc-te-show'); s.value = 'harbour'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
    await until(`!!window.seen && document.querySelector('.cc-te-prod')?.style.visibility !== 'hidden'`);
    await run(`document.querySelector('[data-te-insp]').click()`); await until(`document.querySelector('[data-te-insp]').getAttribute('aria-pressed') === 'true'`);
    const click = async () => {
      const [x, y] = JSON.parse(await run(`JSON.stringify((() => { const f = document.querySelector('.cc-te-prod'), r = f.getBoundingClientRect(), k = r.width / f.offsetWidth; return [r.left + seen.at[0] * k, r.top + seen.at[1] * k]; })())`));
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }, sessionId);
      for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 }, sessionId);
    };
    let there = false; for (let i = 0; i < 20 && !there; i++) { await click(); there = await waitForTrue(send, sessionId, `/button-background/.test(${listed})`, { attempts: 20, intervalMs: 50, tolerateErrors: true }); }
    assert.ok(there, `picked where it stands: ${await run(`document.querySelector('.cc-ts-pick').textContent`)}`);
    assert.equal(await run(listed), '--button-background,--chip-background,--chip-text,--padding-s,--radii-button', 'its own, and what this one draws with, never a rule about another part of the page');
    assert.equal(await run(`document.querySelector('.cc-ts-pick .cc-ts-pick-trail').textContent.trim().toLowerCase()`), 'chip');

    // A value changed shows on the product, under the part that wears the theme.
    assert.equal(await run(`seen.seen`), 'rgb(31, 95, 214)');
    await run(`(() => { const f = document.querySelector('.cc-ts-pick input[type="color"][data-tok="--button-background"]'); f.value = '#aa00ff'; f.dispatchEvent(new Event('input', { bubbles: true })); f.dispatchEvent(new Event('change', { bubbles: true })); })()`);
    await until(`seen.seen === 'rgb(170, 0, 255)'`);
    assert.deepEqual(errors, []); close();
  } finally { c.kill(); }
});
