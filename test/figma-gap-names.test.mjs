// A gap read in the Figma file about a component the page has no page for: a row of the system's in the Accessibility
// table, called what it is about (gapName, design-a11y.mjs), and advice is to review, never an issue. Every one of them
// was once called a colour contrast issue. And a title too long for its line ends where the theme begins.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { budget, tempDir, inPage } from './helpers.mjs';
import { adviceFindings, gapName, systemGapTodo } from '../lib/design-a11y.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const HARBOR = join(ENGINE, 'test', 'fixtures', 'harbor-ds');

test('a gap is called what it is about, and only a contrast one says contrast', () => {
  const advice = adviceFindings({ shelfButton: { properties: { State: { type: 'VARIANT', variantOptions: ['Enabled', 'Hover'] } } } }, {});
  assert.deepEqual(advice.map((f) => [f.kind, gapName(f)]), [['states', 'Figma, states not drawn'], ['a11ynote', 'Figma, accessibility notes']]);
  assert.equal(gapName({ kind: 'nofocus' }), '2.4.7 Focus Visible (AA), in Figma');
  assert.equal(gapName({ kind: 'nofocus', advice: true }), 'Figma, focus to check');
  assert.equal(gapName({ kind: 'contrast' }), '1.4.3 Contrast (Minimum) (AA), in Figma');
  for (const kind of ['nofocus', 'boundary', 'colouronly', 'readorder', 'small', 'noname', 'norole', 'states', 'a11ynote', 'imagenote', 'disablednote', 'smalltext', 'other'])
    for (const f of [{ kind }, { kind, advice: true }]) if (kind !== 'boundary') assert.doesNotMatch(gapName(f), /contrast/i, `${kind} is not a contrast gap`);
});

test('advice is to review, and a finding is an issue', () => {
  const said = { say: 'shelfButton has no pressed state in Figma.', todo: 'In Figma, add the pressed state.' };
  assert.deepEqual(systemGapTodo({ kind: 'states', advice: true }, said), { area: 'Accessibility', type: 'Figma, states not drawn', kind: 'Accessibility', who: 'figma', st: 'check', ...said });
  assert.equal(systemGapTodo({ kind: 'nofocus' }, said).st, 'todo');
});

test('in Chrome: the Accessibility table shows each under its name and status, and a long title never runs under the theme', { timeout: budget(300000) }, async (t) => {
  const { findChrome, launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED } = await import('../lib/cdp.mjs');
  if (!findChrome()) return t.skip('no Chrome on this computer');
  const dir = tempDir('cc-gap-names-');
  cpSync(HARBOR, dir, { recursive: true });
  const r = spawnSync(process.execPath, [join(ENGINE, 'audit.mjs'), '--control-center', '--no-a11y-bake'], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const page = join(dir, '.design-system-engine-out', 'control-center', 'index.html');
  const assets = join(dirname(page), 'assets'), dataFile = join(assets, readdirSync(assets).find((f) => /^index\.data\..*\.js$/.test(f)));
  const rows = [systemGapTodo({ kind: 'states', advice: true }, { say: 'shelfButton has no pressed state in Figma.', todo: 'In Figma, add the pressed state.' }),
    systemGapTodo({ kind: 'nofocus' }, { say: 'shelfButton has no focus state in Figma.', todo: 'In Figma, add a focus state.' }),
    { kind: 'Broken alias', who: 'code', say: '1 token in the code points at a token declared nowhere (--shelf-edge).', todo: 'Point each one at the token that replaced it.' }];
  writeFileSync(dataFile, readFileSync(dataFile, 'utf8') + `;(self.CC_DATA.systemTodo = self.CC_DATA.systemTodo || []).push(...${JSON.stringify(rows)});`);
  const { pathToFileURL } = await import('node:url');
  const chrome = await launchChrome(findChrome());
  try {
    const { send } = await connectCDP(chrome.wsUrl);
    const { sessionId } = await openPage(send, 'about:blank');
    const run = async (expression) => { const x = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId); assert.ok(!x.exceptionDetails, JSON.stringify(x.exceptionDetails)); return x.result.value; };
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 850, deviceScaleFactor: 1, mobile: false }, sessionId);
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] }, sessionId);   // measured where it rests, never on its way
    await send('Page.navigate', { url: pathToFileURL(page).href + '#accessibility' }, sessionId);
    await waitForTrue(send, sessionId, FILE_PAGE_LOADED);
    const find = (words) => `[...document.querySelectorAll('#accessibility tr[data-status]')].find((r) => r.textContent.includes('${words}'))`;
    assert.equal(await waitForTrue(send, sessionId, `!!(${find('Figma, states not drawn')}) && !!(${find('2.4.7 Focus Visible (AA), in Figma')})`, { attempts: 600 }), true, 'both rows are in the table');
    assert.equal(await run(`${find('Figma, states not drawn')}.dataset.status`), 'check');
    assert.equal(await run(`${find('2.4.7 Focus Visible (AA), in Figma')}.dataset.status`), 'todo');
    // A token's fault has a section of its own on Status, under the components, never on Rules nor on the Tokens page.
    await run(`location.hash = 'status'`);
    assert.equal(await waitForTrue(send, sessionId, `!!document.querySelector('#status .cc-mx-sys-head')?.offsetParent`, { attempts: 600 }), true, 'the Tokens section is on Status');
    assert.deepEqual(await run(`(() => { const s = document.querySelector('#status .cc-sys-moved'), m = document.querySelector('#status .cc-matrix'); return { head: s.querySelector('h3').textContent, says: s.textContent.includes('--shelf-edge') || s.textContent.includes('Tokens, broken alias'), under: !!(m.compareDocumentPosition(s) & Node.DOCUMENT_POSITION_FOLLOWING), elsewhere: document.querySelectorAll(':is(#rules, #tokens) .cc-sys-moved[data-kind="System"]').length }; })()`), { head: 'Tokens', says: true, under: true, elsewhere: 0 });
    // A component's title longer than its line, beside a theme choice as wide as four themes' names.
    await run(`location.hash = 'c-badge'`);
    const head = `document.querySelector('#c-badge .pg-head h2')`;
    assert.equal(await waitForTrue(send, sessionId, `!!(${head} && ${head}.offsetWidth && ${head}.querySelector('.cc-top-i'))`, { attempts: 600 }), true, 'the page is open');
    await run(`document.getElementById('mode-controls').insertAdjacentHTML('beforeend', '<div style="width:350px;height:40px"></div>')`);
    assert.equal(await waitForTrue(send, sessionId, `parseFloat(document.documentElement.style.getPropertyValue('--cc-top-w')) >= 350`, { attempts: 600 }), true, 'the page knows how wide the theme choice is');
    for (const words of ['Shelf picker', 'Shelf picker toolbar item', 'Shelf picker toolbar item with a longer name']) {
      const at = await run(`(() => { const h = ${head}; h.firstChild.textContent = ${inPage(words)}; const r = document.createRange(); r.selectNodeContents(h); const i = h.querySelector('.cc-top-i').getBoundingClientRect(); return { right: r.getBoundingClientRect().right, theme: document.getElementById('mode-controls').getBoundingClientRect().left, i: i.width }; })()`);
      assert.ok(at.i > 0, 'the i is shown');
      assert.ok(at.right <= at.theme, `"${words}" and its i end at ${at.right}, before the theme at ${at.theme}`);
    }
  } finally { chrome.kill(); }
});
