// The Depth drawing laid out as the products' own pages usually are (depth-scene.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { depthScene } from '../lib/depth-scene.mjs';
import { pageData } from '../lib/control-center-files.mjs';
import { connectCDP, FILE_PAGE_LOADED, findChrome, launchChrome, openPage, waitForTrue } from '../lib/cdp.mjs';
import { budget, tempDir } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));

const LAYERS = [{ role: 'card', name: 'card' }, { role: 'header', name: 'header' }, { role: 'modal', name: 'dialog' }];
const page = (boxes) => ({ w: 1000, h: 500, boxes });
const row = (n, y = 200) => Array.from({ length: n }, (_, i) => [50 + i * 300, y, 280, 150]);

test('the bar and the cards sit where most pages put them, as shares of the page', () => {
  const s = depthScene({ a: page({ Header: [[0, 0, 1000, 60]], Card: [...row(3), ...row(3, 380)] }), b: page({ Header: [[0, 0, 1000, 50]], Card: row(3) }), c: page({ Header: [[0, 0, 1000, 50]], Card: row(2) }) }, LAYERS);
  assert.deepEqual(s.bar, { at: 'top', size: 0.1 });
  assert.deepEqual([s.cards.columns, s.cards.left, s.cards.gap, s.cards.top, s.cards.height, s.pages], [3, 0.05, 0.02, 0.4, 0.3, 3]);
});

test('a bar most pages keep down the side stays there, and one inside something else says nothing', () => {
  assert.deepEqual(depthScene({ a: page({ Header: [[0, 0, 250, 500]] }) }, LAYERS).bar, { at: 'side', size: 0.25 });
  assert.equal(depthScene({ a: page({ Header: [[300, 200, 200, 40]] }) }, LAYERS), null);
  assert.equal(depthScene({ a: page({ Header: [[0, 10, 1000, 490]] }) }, LAYERS), null);
});

test('nothing to read keeps the usual drawing: no page, no picture, no surface on any', () => {
  assert.equal(depthScene(undefined, LAYERS), null);
  assert.equal(depthScene({ a: { shot: 'x', boxes: {} } }, LAYERS), null);
  assert.equal(depthScene({ a: page({ Button: [[10, 10, 80, 30]] }) }, LAYERS), null);
  assert.equal(depthScene({ a: page({ Card: row(2) }) }, LAYERS).bar, null, 'the part no page shows is left to the drawing');
});

const chrome = findChrome({ playwright: true });
test('on the page: the drawing takes the product\'s arrangement, a shadow token is named with its value, and a component inside a used one says so', { skip: chrome && typeof WebSocket !== 'undefined' ? false : 'no Chrome', timeout: budget(300000) }, async () => {
  const dir = tempDir('cc-depth-');
  const put = (f, t) => { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), t); };
  put('package.json', JSON.stringify({ name: 'acme-wc', private: true, type: 'module' }));
  put('ds-config.json', JSON.stringify({ paths: { themeCSS: 'src/styles/tokens.css', plugins: ['acme-lab'], pluginCSS: ['apps/acme-lab/ui.src.html'] } }));
  const css = ':root { --acme-accent: #2563eb; --acme-surface: #ffffff; --acme-shadow-md: 0 4px 8px #00000033; }\n.card { background: var(--acme-surface); box-shadow: var(--acme-shadow-md); }\n.header { background: var(--acme-accent); }\n.mark { color: var(--acme-accent); }\n';
  put('src/styles/tokens.css', css);
  const part = (name, inner) => put(`src/components/acme-${name}.js`, `class Acme${name} extends HTMLElement {\n  connectedCallback() { this.innerHTML = \`${inner}\`; }\n}\ncustomElements.define('acme-${name}', Acme${name});`);
  part('card', '<div class="card"><acme-mark></acme-mark><slot></slot></div>'); part('header', '<div class="header"><slot></slot></div>'); part('mark', '<i class="mark"></i>');
  put('apps/acme-lab/ui.src.html', `<!doctype html><html><head><style>body{margin:0}${css}.header{height:70px}.row{display:grid;grid-template-columns:repeat(3,1fr);gap:20px;padding:70px 50px}.card{height:140px}</style></head><body><div class="header">Lab</div><div class="row">${'<div class="card">One</div>'.repeat(3)}</div></body></html>\n`);
  const r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center', '--no-a11y-bake'], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const index = join(dir, '.design-system-engine-out', 'control-center', 'index.html'), held = pageData(index).depthLayers;
  assert.deepEqual(held.scene, { bar: { at: 'top', size: 0.1 }, cards: { columns: 3, left: 0.05, right: 0.05, gap: 0.02, top: 0.2, height: 0.2 }, pages: 1 });
  const c = await launchChrome(chrome);
  try {
    const { send, close } = await connectCDP(c.wsUrl);
    const { sessionId } = await openPage(send, `${pathToFileURL(index).href}#identity`);
    await waitForTrue(send, sessionId, FILE_PAGE_LOADED); await waitForTrue(send, sessionId, `!!document.querySelector('.cc-bk-dp-scene > i')`);
    const v = (await send('Runtime.evaluate', { returnByValue: true, expression: `(() => { const s = document.querySelector('.cc-bk-dp-scene'), b = s.getBoundingClientRect(), of = (n) => [...s.querySelectorAll(':scope > i[title="' + n + '"]')].map((e) => { const x = e.getBoundingClientRect(); return [(x.left - b.left) / b.width, x.width / b.width, x.height / b.height].map((k) => Math.round(k * 100) / 100); });
      const spec = [...document.querySelectorAll('.cc-bk-dp-spec')].find((t) => t.caption.textContent === 'Cards');
      return { cards: of('card'), bar: of('header'), token: [...spec.querySelectorAll('button.cc-btn--table .cc-link-words, code.cc-name')].map((e) => e.textContent), raw: /var\\(/.test(spec.textContent) }; })()` }, sessionId)).result.value;
    assert.equal(v.cards.length, 6, 'two rows of three');
    assert.deepEqual(v.cards.slice(0, 3).map((x) => Math.round(x[0] * 10) / 10), [0.1, 0.4, 0.7], "side by side, the columns apart");
    assert.equal(v.cards[0][2], 0.2); assert.equal(v.bar[0][2], 0.1);
    assert.deepEqual([v.token, v.raw], [['--acme-shadow-md'], false]);
    const mark = pageData(index).components.find((x) => /mark/.test(x.name));
    await send('Runtime.evaluate', { expression: `location.hash = '#c-${mark.name}'` }, sessionId);
    assert.ok(await waitForTrue(send, sessionId, `/No product uses it by itself. It comes inside/.test((document.getElementById('c-${mark.name}') || document.body).textContent)`), 'what holds it is named');
    close();
  } finally { c.kill(); }
});
