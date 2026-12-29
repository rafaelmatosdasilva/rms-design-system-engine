// The Tokens page's Export gives the theme chosen in the page. It once gave the system's own values whatever the theme, so a
// person looking at one theme saved another, with nothing to say so. Every format is saved here in the system's own
// values, in a theme of the system's and in one saved in the browser, and each value is held to what the page draws.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { budget } from './helpers.mjs';
import { twoThemes } from './two-themes.mjs';
import { makerSource } from '../lib/token-maker.mjs';
import { exportFiles } from '../lib/token-exports.mjs';
import { allVariables } from '../lib/control-center-data.mjs';
import { findChrome, launchChrome, connectCDP, openPage, waitForTrue } from '../lib/cdp.mjs';
import { serveStatic } from '../lib/storybook-stories.mjs';

const CHROME = findChrome({ playwright: true });

test('the page makes a theme\'s files with the engine\'s own code: carried there, it writes the very same files', () => {
  const make = new Function(makerSource())();
  const vars = JSON.parse(readFileSync(new URL('./fixtures/demo-ds/src/figma-vars.snapshot.json', import.meta.url), 'utf8')), all = allVariables(vars, '', null);
  assert.ok(all.length > 5);
  const opts = { name: 'Acme Reef', from: 'figma', source: { fileKey: 'AbC123', version: '7' } };
  assert.deepEqual(make(all, opts), { ...exportFiles(all, opts), faults: [] }, 'and finds nothing wrong in them');
  const odd = structuredClone(all), size = odd.find((v) => v.type === 'spacing'); size.values = size.values.map(() => '0 NaNpx');
  assert.deepEqual([...new Set(make(odd, opts, all).faults.map((f) => f.kind))], ['export-unread'], 'the check goes with it');
  assert.deepEqual(make(odd, opts, odd).faults, [], 'one the system has none for either is the system\'s own, named in the menu');
});

// Every file the menu saves, taken as it is handed to the browser: { name: text }.
const CATCH = `(() => { window.saved = []; let last; const url = URL.createObjectURL; URL.createObjectURL = (b) => { last = b; return url.call(URL, b); };
  const click = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { if (this.download) window.saved.push([this.download, last]); else click.call(this); }; return true; })()`;
const names = 'Array.from(document.querySelectorAll("#cc-tk-files .cc-menu-item")).map((x) => x.querySelector(".cc-menu-text").lastElementChild.textContent)';
const press = (i) => `(() => { document.querySelector(".cc-tk-dl [data-menu-open]").click(); document.querySelectorAll("#cc-tk-files .cc-menu-item")[${i}].click(); return true; })()`;

test('Export saves the theme chosen, in every format, each file named for it: a theme of the system, one saved in the browser, and the system\'s own', { skip: CHROME && typeof WebSocket !== 'undefined' ? false : 'no Chrome available', timeout: budget(300000) }, async () => {
  const dir = twoThemes('cc-theme-export-'), changed = readFileSync(join(dir, 'Reef.css'), 'utf8').match(/--[\w-]+/)[0];
  // The theme editor starts with the themes the page's data holds.
  const page = join(dir, '.design-system-engine-out', 'control-center', 'index.html');
  const own = { id: 'mine', v: 6, name: 'Maré Alta', base: '', brief: {}, css: `html[data-ts-theme="mine"][data-ts-theme] :is(.cc-layout, .cc-layout *) { ${changed}: #7c3aed80; }` };
  // One whose spacing is no value at all, of a kind no reader of values knows.
  // The system's own theme changed here, one value of it: its file comes back with that line alone different.
  const edited = { ...own, id: 'edited', name: 'Edited', of: '', sets: { light: { [changed]: '#123456' }, dark: { [changed]: '#123456' } }, css: `html[data-ts-theme="edited"][data-ts-theme] :is(.cc-layout, .cc-layout *) { ${changed}: #123456; }` };
  const broken = { ...own, id: 'broken', name: 'Broken', css: 'html[data-ts-theme="broken"][data-ts-theme] :is(.cc-layout, .cc-layout *) { --padding-s: 0 NaNpx; }' };
  writeFileSync(page, readFileSync(page, 'utf8').replace(/(id="cc-theme-editor-data">)([\s\S]*?)(<\/script>)/, (all, open, data, end) => open + JSON.stringify({ ...JSON.parse(data), files: [own, broken, edited] }) + end));
  const server = await serveStatic(join(dir, '.design-system-engine-out', 'control-center')), browser = await launchChrome(CHROME, { tmpPrefix: 'cc-theme-export-' });
  const { send, close } = await connectCDP(browser.wsUrl);
  try {
    const { sessionId } = await openPage(send, 'about:blank');
    const evalv = async (expression) => { const x = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId); assert.ok(!x.exceptionDetails, JSON.stringify(x.exceptionDetails)); return x.result.value; };
    const until = async (e, what) => assert.ok(await waitForTrue(send, sessionId, e, { attempts: 400, intervalMs: 50, tolerateErrors: true }), what);
    await send('Page.navigate', { url: `${server.url}/?brand=default#tokens` }, sessionId);
    await until('document.readyState === "complete" && !!document.querySelector("#cc-tk-files .cc-menu-item") && !!window.CC', 'the Tokens page is drawn');
    await evalv(CATCH);
    const saveAll = async () => {
      await evalv('window.saved.length = 0, true');
      const n = (await evalv(names)).length;
      for (let i = 0; i < n; i++) { await evalv(press(i)); await until(`window.saved.length === ${i + 1}`, `file ${i + 1} is saved`); }
      return Object.fromEntries(await evalv('Promise.all(window.saved.map(async ([name, b]) => [name, await b.text()]))'));
    };
    const token = (await evalv('CC.allVars.map((v) => [v.var, v.figma])')).find(([v]) => v === changed)?.[1];
    assert.ok(token, `the variable the themes change (${changed}) is a token of the list`);
    const valueIn = (files, file) => token.split('/').reduce((o, k) => o[k], JSON.parse(files[file])).$value.hex;
    const base = await saveAll();
    assert.deepEqual(Object.keys(base).sort(), ['_tokens.scss', 'style-dictionary.json', 'theme.css', 'theme.json', 'tokens-studio.json', 'tokens.css', 'tokens.json']);
    assert.equal((await evalv(names))[0], 'theme.css', 'the system\'s own file first, by its real name');
    assert.equal(base['theme.css'], readFileSync(join(dir, 'src', 'theme.css'), 'utf8'), 'byte for byte as the project has it');

    const themed = { css: 'tokens-reef.css', others: ['_tokens-reef.scss', 'style-dictionary-reef.json', 'theme-reef.json', 'tokens-studio-reef.json', 'tokens-reef.json'] };
    await evalv('CC.brandChoice.set("reef"), true');
    await until(`${names}.includes("tokens-reef.css")`, 'the menu names the theme\'s files');
    const reef = await saveAll();
    assert.deepEqual(Object.keys(reef).sort(), ['Reef.css', themed.css, ...themed.others].sort());
    assert.equal(reef['Reef.css'], readFileSync(join(dir, 'Reef.css'), 'utf8'), 'the theme\'s own file, as it is');
    assert.notEqual(valueIn(base, 'tokens.json'), '#0f766e');
    assert.equal(valueIn(reef, 'tokens-reef.json'), '#0f766e', 'the theme\'s value');
    for (const [file, text] of Object.entries(reef)) { assert.match(text, /#0f766e/, `${file} holds the theme's value`); assert.doesNotMatch(text, /NaN|undefined|\[object/, file); }
    // Only what the theme changes differs from the system's own file: a value it leaves alone is never written another way.
    const lines = (t) => t.split('\n').filter((l) => /^\s*--/.test(l)), own = new Set(lines(base['tokens.css']));
    assert.ok(lines(reef[themed.css]).filter((l) => !own.has(l)).every((l) => /#0f766e/.test(l)), lines(reef[themed.css]).filter((l) => !own.has(l)).join('\n'));

    // One a person saved in this browser, over the system's own, as its editor puts it on the page.
    await send('Page.navigate', { url: `${server.url}/?theme=mare-alta&at=own#tokens` }, sessionId);
    await until(`document.readyState === "complete" && ${names}.includes("tokens-mare-alta.css")`, 'the menu names the saved theme\'s files');
    await evalv(CATCH);
    const mine = await saveAll();
    assert.match(mine['tokens-mare-alta.css'], /#7c3aed80/, 'its value, its opacity with it');
    assert.equal(valueIn(mine, 'tokens-mare-alta.json'), '#7c3aed');
    // A new theme is a file of its own, holding only what it sets.
    const ownFile = Object.keys(mine).find((n) => /^mare-alta\.css$/.test(n)); assert.ok(ownFile, Object.keys(mine).join(' '));
    assert.deepEqual([...mine[ownFile].matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((m) => m[1]).filter((x) => x !== changed), [], mine[ownFile]);
    assert.match(mine[ownFile], new RegExp(`${changed}:\\s*#7c3aed80;`));

    await evalv('window.saved.length = 0, CC_TK.exports.save("own", "Edited", null, CC.themes.asks(CC.themes.saved().find((t) => t.id === "edited"))), true');
    await until('window.saved.length === 1', 'the changed theme\'s file is saved');
    const [name, text] = await evalv('window.saved[0][1].text().then((t) => [window.saved[0][0], t])'), was = base['theme.css'].split('\n'), now = text.split('\n');
    assert.equal(name, 'theme.css'); assert.equal(now.length, was.length);
    const moved = now.filter((l, i) => l !== was[i]); assert.ok(moved.length >= 1 && moved.every((l) => l.trim().startsWith(`${changed}: #123456;`)), moved.join('\n'));

    // A token the project's files do not have is left out, and the page names it. A mode they do not have saves nothing.
    const asked = (ask) => evalv(`CC_TK.exports.save("own", "Edited", null, ${JSON.stringify(ask)}), true`), note = 'document.querySelector(".cc-save-note")?.textContent ?? ""';
    await asked({ key: '', changes: { light: { [changed]: '#123456', '--not-there': '1px' } } });
    await until(`/^Saved without what your files do not have: --not-there/.test(${note})`, 'the one left out is named');
    assert.equal(await evalv('window.saved.length'), 2);
    await asked({ key: '', changes: { Sepia: { [changed]: '#123456' } } });
    await until(`/was not saved.*no Sepia mode/.test(${note})`, 'the mode is named');
    assert.equal(await evalv('window.saved.length'), 2, 'nothing more was saved');

    // A file with a value wrong in it is never saved: the page says which token, and what it holds.
    await send('Page.navigate', { url: `${server.url}/?theme=broken&at=own#tokens` }, sessionId);
    await until(`document.readyState === "complete" && ${names}.includes("tokens-broken.css")`, 'the menu names the broken theme\'s files');
    await evalv(CATCH);
    for (const i of [0, 1, 2]) {
      await evalv('(document.querySelector(".cc-save-note") || document.createElement("i")).remove(), true');
      await evalv(press(i));
      await until('!!document.querySelector(".cc-save-note")', 'the note is shown');
      assert.match(await evalv('document.querySelector(".cc-save-note").textContent'), /^(broken\.css|tokens-broken\.json|tokens-broken\.css) was not saved: .*NaNpx/s);
    }
    assert.equal(await evalv('window.saved.length'), 0, 'nothing was saved');

    await send('Page.navigate', { url: `${server.url}/?theme=mare-alta&at=own#tokens` }, sessionId);
    await until(`document.readyState === "complete" && ${names}.includes("tokens-mare-alta.css")`, 'back on the saved theme');
    await evalv(CATCH);
    await evalv('(() => { const s = CC.brandChoice.select; s.value = ""; s.dispatchEvent(new Event("change")); return true; })()');
    await until(`${names}.includes("tokens.css")`, 'back to the system\'s own files');
    assert.deepEqual(await saveAll(), base, 'the system\'s own, as they were');
  } finally { close(); browser.kill(); await server.close(); }
});
