// The components' map, used as a person uses it: on a component's page (Build, Dependencies) and as the Components
// page's Map view, each drawn from what was read and nothing else, by the links of the code or of Figma. One build
// of a small system whose components hold each other: a toolbar holds a button and a badge, a page header holds the
// toolbar, Figma alone places a chip in the header, and two hold each other.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join, dirname } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { fixtureProject, budget } from './helpers.mjs';
import { findChrome, launchChrome, connectCDP, openPage, waitForTrue } from '../lib/cdp.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const CHROME = findChrome({ playwright: true });
const wait = (ms) => new Promise((res) => setTimeout(res, ms));

// The fixture with more components, each a file that places the ones it holds.
function system() {
  const dir = fixtureProject(join(ENGINE, 'test', 'fixtures', 'demo-ds'), 'cc-comps-map-');
  const held = { toolbar: ['button', 'button', 'badge'], header: ['toolbar'], badge: [], menu: ['menuItem'], menuItem: ['menu'] };
  const cap = (n) => n[0].toUpperCase() + n.slice(1), json = (f, change) => { const at = join(dir, f), o = JSON.parse(readFileSync(at, 'utf8')); change(o); writeFileSync(at, JSON.stringify(o, null, 2)); };
  for (const [n, uses] of Object.entries(held)) writeFileSync(join(dir, 'src/components', `${cap(n)}.jsx`), `${[...new Set(uses)].map((u) => `import { ${cap(u)} } from './${cap(u)}';\n`).join('')}export function ${cap(n)}() {\n  return <div className="tp-${n}">${uses.map((u) => `<${cap(u)} />`).join('')}</div>;\n}\n`);
  json('ds-config.json', (c) => { for (const n of Object.keys(held)) c.componentFiles[n] = `src/components/${cap(n)}.jsx`; });
  json('src/figma-structure.snapshot.json', (s) => { for (const n of Object.keys(held)) s.components[n] = { h: 24 }; });
  json('src/figma-component-props.snapshot.json', (s) => { for (const n of Object.keys(held)) s[n] = { properties: {} }; });
  writeFileSync(join(dir, 'component-composition.snapshot.json'), JSON.stringify({ toolbar: ['button', 'badge'], header: ['toolbar', 'chip'], menu: ['menuItem'], menuItem: ['menu'] }));
  return dir;
}

test('the components hang together on a map: on each one’s page and on the Components page, by the links of the code or of Figma', { skip: CHROME && typeof WebSocket !== 'undefined' ? false : 'needs Chrome and Node 22' }, async () => {
  const dir = system();
  const r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center', '--no-a11y-bake'], { cwd: dir, encoding: 'utf8', timeout: budget(250000), env: { ...process.env, NO_COLOR: '1' } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const file = join(dir, '.design-system-engine-out', 'control-center', 'index.html');
  const browser = await launchChrome(CHROME, { tmpPrefix: 'cc-comps-map-' });
  const { send, close } = await connectCDP(browser.wsUrl);
  try {
    const { sessionId } = await openPage(send, 'about:blank');
    const size = (width, height) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }, sessionId);
    const run = async (expression) => { const x = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId); assert.ok(!x.exceptionDetails, x.exceptionDetails?.exception?.description); return x.result.value; };
    const go = async (hash) => {
      await send('Page.navigate', { url: 'about:blank' }, sessionId);
      await send('Page.navigate', { url: pathToFileURL(file).href + hash }, sessionId);
      await waitForTrue(send, sessionId, 'document.readyState === "complete"', { attempts: 200, intervalMs: 50 });
      await wait(1200);
    };
    // A fixed function run in the page with its values beside it, never written into its code.
    const call = async (fn, ...args) => {
      const page = await send('Runtime.evaluate', { expression: 'globalThis' }, sessionId);
      const x = await send('Runtime.callFunctionOn', { objectId: page.result.objectId, functionDeclaration: String(fn), arguments: args.map((value) => ({ value })), returnByValue: true }, sessionId);
      assert.ok(!x.exceptionDetails, x.exceptionDetails?.exception?.description); return x.result.value;
    };
    const click = async (selector) => { assert.ok(await call((at) => { const e = document.querySelector(at); if (!e) return false; e.click(); return true; }, selector), `nothing to press: ${selector}`); await wait(700); };
    // The columns of a map: each head's word and the names under it.
    const columns = (scope) => call((at) => {
      const m = document.querySelector(at), heads = [...m.querySelectorAll('.cc-dep-heads > .cc-dep-col-head')], cols = [...m.querySelectorAll('.cc-dep-cols > .cc-dep-col')];
      return Object.fromEntries(cols.map((c, i) => [(heads[i].firstChild || heads[i]).textContent.trim().toLowerCase(), [...c.querySelectorAll('.cc-dep-name')].map((x) => x.textContent)]));
    }, scope);
    await size(1440, 900);

    // On the component's page: the line under its name says the reach and opens Dependencies, the first area of Build.
    await go('#c-button');
    assert.match(await run(`document.querySelector('#c-button .cc-comp-reach').textContent`), /^Reaches 2 components/);
    await click('#c-button .cc-comp-reach button');
    assert.equal(await run('location.hash'), '#c-button/dependencies');
    const own = await columns('#c-button .cc-deps-map');
    assert.deepEqual([own['built from'], own['this component'], own['uses it'], own['through those']], [[], ['button'], ['toolbar'], ['header']]);
    assert.equal(await run(`document.querySelector('#c-button .cc-dep-node[data-node="c:toolbar"] .cc-dep-places').textContent.replace(/\\s/g, '')`), '(×2)', 'placed twice in the toolbar');
    assert.ok(await run(`document.querySelectorAll('#c-button .cc-deps-map .cc-dep-line').length`) >= 2, 'its lines are drawn');

    // A node chosen lights its path, and its arrow opens that component's own Dependencies.
    await click('#c-button .cc-dep-node[data-node="c:header"] .cc-dep-go');
    assert.deepEqual(await run(`[...document.querySelectorAll('#c-button .cc-dep-node:not(.is-dim)')].map((n) => n.dataset.node).sort()`), ['c:button', 'c:header', 'c:toolbar']);
    await click('#c-button .cc-dep-node[data-node="c:header"] [data-dep-open]');
    assert.equal(await run('location.hash'), '#c-header/dependencies');

    // What it holds only through another says so, in words that are seen.
    assert.deepEqual(await run(`[...document.querySelectorAll('#c-header .cc-dep-sub')].map((e) => [e.closest('.cc-dep-node').dataset.node, e.textContent, e.offsetHeight > 8])`), [['c:badge', 'through others', true], ['c:button', 'through others', true]]);

    // The Source filter: the links the code has, or the ones Figma has. Figma alone places a chip in the header.
    const choose = async (scope, chip, value) => { await click(`${scope} [data-map-chip^="${chip}"] > .cc-chip--menu`); await click(`${scope} [data-map-chip^="${chip}"] [data-map-option="${value}"]`); };
    const held = async () => (await columns('#c-header .cc-deps-map'))['built from'].sort();
    assert.deepEqual(await held(), ['badge', 'button', 'chip', 'toolbar']);
    await choose('#c-header', 'source', 'code');
    assert.deepEqual(await held(), ['badge', 'button', 'toolbar']);
    await choose('#c-header', 'source', 'figma');
    assert.deepEqual(await held(), ['badge', 'button', 'chip', 'toolbar']);
    assert.doesNotMatch(await run(`document.querySelector('#c-header .cc-deps-more').textContent`), /Figma/, 'a filter, never words beside the map');

    // A token it reads opens the token map on it, which still starts from a token or from a component.
    await click('#c-header .cc-dep-node[data-node="c:button"] .cc-dep-go');
    await click('#c-header .cc-dep-node[data-node="c:button"] [data-dep-open]');
    await click('#c-button [data-dep-token]');
    assert.match(await run('location.hash'), /^#tokens\?view=map&token=/);
    await go('#tokens?view=map&component=button');
    assert.match(await run('location.hash'), /^#tokens\?view=map&component=button/);
    const bound = await columns('#tokens');
    assert.ok(bound.component.includes('button') && 'bound token' in bound, JSON.stringify(bound));
    assert.ok(await run(`document.querySelectorAll('#tokens .cc-dep-node[data-node^="t:"]').length`) > 0, 'the tokens bound to it');

    // The whole system: every component, the one a change reaches furthest first; the filter keeps the ones that hold themselves.
    await go('#components?view=map');
    const all = (await columns('.cc-comps-map')).component;
    assert.equal(all.length, 8); assert.equal(all.indexOf('badge') < all.indexOf('header') && all.indexOf('button') < all.indexOf('toolbar'), true, all.join());
    await choose('#components', 'show', 'loops');
    assert.deepEqual((await columns('.cc-comps-map')).component.sort(), ['menu', 'menuItem']);
    assert.match(await run('location.hash'), /show=loops/);
    await click('#components [data-comps-clear]');
    await click('#components .cc-dep-col--all [data-dep="c:chip"]');
    assert.deepEqual((await columns('.cc-comps-map'))['uses it'], ['header']);
    await choose('#components', 'source', 'code');
    assert.deepEqual((await columns('.cc-comps-map'))['uses it'], [], 'its code places it nowhere');
    assert.match(await run('location.hash'), /component=chip.*source=code/);
    await click('#components .cc-view-switch [data-v="list"]');
    assert.ok(!/component=|show=|source=/.test(await run('location.hash')), 'the table keeps nothing of the map in its address');

    // Its address opens it on the same component, under the same filter.
    await go('#components?view=map&component=toolbar&source=code');
    assert.deepEqual((await columns('.cc-comps-map'))['built from'], ['badge', 'button']);

    // On a phone one column fills the map, opened on the component itself, and the page never scrolls sideways.
    await size(375, 812);
    await go('#c-toolbar/dependencies');
    const phone = await run(`(() => { const e = document.scrollingElement, n = document.querySelector('#c-toolbar .cc-dep-node.is-at').getBoundingClientRect(); return { wide: e.scrollWidth - e.clientWidth, left: n.left, right: n.right }; })()`);
    assert.ok(phone.wide <= 0 && phone.left >= 0 && phone.right <= 375, JSON.stringify(phone));
  } finally { close(); browser.kill(); }
});
