// The Iconography page's Export: one SVG per icon in a .zip, or the sheet, which shows its icons when it is opened.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { crc32 } from 'node:zlib';
import { budget, tempDir } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));

// A stored (uncompressed) .zip read back: each entry's name and text, its checksum checked.
function unzip(buf) {
  const out = [];
  let p = 0;
  while (buf.readUInt32LE(p) === 0x04034b50) {
    const method = buf.readUInt16LE(p + 8), crc = buf.readUInt32LE(p + 14), size = buf.readUInt32LE(p + 18), nameLen = buf.readUInt16LE(p + 26), extra = buf.readUInt16LE(p + 28);
    const name = buf.subarray(p + 30, p + 30 + nameLen).toString('utf8'), data = buf.subarray(p + 30 + nameLen + extra, p + 30 + nameLen + extra + size);
    assert.equal(method, 0, `${name} is stored`);
    assert.equal(crc32(data), crc, `${name}'s checksum`);
    out.push({ name, text: data.toString('utf8') });
    p += 30 + nameLen + extra + size;
  }
  assert.equal(buf.readUInt32LE(p), 0x02014b50, 'the central directory follows the files');
  const end = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  assert.equal(buf.readUInt16LE(end + 10), out.length, 'the directory counts every file');
  return out;
}

test('Iconography: Export gives one SVG per icon (a .zip) or a sheet that shows its icons when opened', { timeout: budget(300000) }, async (t) => {
  const { findChrome, launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED } = await import('../lib/cdp.mjs');
  const chromePath = findChrome({ playwright: true });
  if (!chromePath || typeof WebSocket === 'undefined') { t.skip('no Chrome'); return; }
  const dir = tempDir('cc-icon-export-');
  cpSync(join(ENGINE, 'test', 'fixtures', 'harbor-ds'), dir, { recursive: true });
  mkdirSync(join(dir, 'src', 'icons'), { recursive: true });
  const ICONS = { close: '<path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2"/>', plus: '<path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2"/>', dot: '<circle cx="12" cy="12" r="4" fill="currentColor"/>', minus: '<path d="M5 12h14" stroke="currentColor" stroke-width="2"/>', box: '<rect x="5" y="5" width="14" height="14" fill="currentColor"/>' };
  for (const [n, body] of Object.entries(ICONS)) writeFileSync(join(dir, 'src', 'icons', `${n}.svg`), `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none">${body}</svg>`);
  // Its pictograms, in a package of its own scope: 103 of them, more than the page shows at first.
  writeFileSync(join(dir, 'package.json'), '{"name":"@harbor/react"}');
  mkdirSync(join(dir, 'node_modules', '@harbor', 'pictograms', 'svg'), { recursive: true });
  writeFileSync(join(dir, 'node_modules', '@harbor', 'pictograms', 'package.json'), '{"name":"@harbor/pictograms"}');
  for (let i = 0; i < 103; i++) writeFileSync(join(dir, 'node_modules', '@harbor', 'pictograms', 'svg', `boat-${100 + i}.svg`), '<svg viewBox="0 0 32 32"><path d="M2 2h28v28H2z"/></svg>');
  const r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center', '--no-a11y-bake'], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1', FIGMA_TOKEN: '' } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const c = await launchChrome(chromePath);
  try {
    const { send, on, close } = await connectCDP(c.wsUrl);
    const errors = []; on('Runtime.exceptionThrown', (p) => errors.push(p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text));
    const { sessionId } = await openPage(send, `file://${join(dir, '.design-system-engine-out/control-center/index.html')}#iconography`);
    await waitForTrue(send, sessionId, FILE_PAGE_LOADED);
    const run = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId)).result.value;
    assert.equal(await waitForTrue(send, sessionId, `!!document.querySelector('#iconography .cc-icon-dl [data-menu-open]')`, { attempts: 300 }), true, 'the Export menu');
    // The pictograms after the icons, drawn larger, the first hundred and the rest at once.
    assert.equal(await waitForTrue(send, sessionId, `document.querySelectorAll('#iconography .cc-picto svg').length === 100`, { attempts: 300 }), true, 'the first hundred pictograms');
    assert.equal(await run(`Math.round(document.querySelector('#iconography .cc-picto svg').getBoundingClientRect().width)`), 64);
    await run(`document.querySelector('#iconography [data-pictos-more]').click()`);
    assert.deepEqual(await run(`[document.querySelectorAll('#iconography .cc-picto svg').length, !!document.querySelector('#iconography [data-pictos-more]')]`), [103, false]);
    // Every file the page saves, caught as it goes: its name and its bytes.
    await run(`(() => { window.__saved = []; const make = URL.createObjectURL; URL.createObjectURL = (b) => { const url = make.call(URL, b); window.__saved.push({ url, blob: b }); return url; };
      HTMLAnchorElement.prototype.click = function () { const s = window.__saved.find((x) => x.url === this.href); if (s) s.name = this.download; }; })()`);
    const save = async (key) => {
      await run(`document.querySelector('#iconography .cc-icon-dl [data-menu-open]').click()`);
      await run(`document.querySelector('#cc-icon-files [data-key="${key}"]').click()`);
      return run(`(async () => { const s = window.__saved.at(-1); const b = new Uint8Array(await s.blob.arrayBuffer()); let bin = ''; b.forEach((x) => { bin += String.fromCharCode(x); }); return { name: s.name, type: s.blob.type, b64: btoa(bin) }; })()`);
    };
    const items = await run(`[...document.querySelectorAll('#cc-icon-files [role=menuitem]')].map((x) => x.textContent)`);
    assert.equal(items.length, 2);
    const zip = await save('each');
    assert.match(zip.name, /-icons\.zip$/); assert.equal(zip.type, 'application/zip');
    const files = unzip(Buffer.from(zip.b64, 'base64'));
    assert.deepEqual(files.map((f) => f.name).sort(), ['box.svg', 'close.svg', 'dot.svg', 'minus.svg', 'plus.svg']);
    for (const f of files) {
      // Each file draws on its own: an <svg> with its size and viewBox, the icon's drawing in it, no <symbol> or <use>.
      assert.match(f.text, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="24" height="24" viewBox="0 0 24 24"/, f.name);
      assert.doesNotMatch(f.text, /<symbol|<use/, f.name);
      assert.ok(f.text.includes(ICONS[f.name.replace('.svg', '')].slice(0, 12)), `${f.name} holds its drawing`);
    }
    const sheet = await save('sheet');
    assert.match(sheet.name, /-icons\.svg$/);
    const text = Buffer.from(sheet.b64, 'base64').toString('utf8');
    assert.equal((text.match(/<symbol /g) || []).length, 5, 'every icon a symbol');
    assert.equal((text.match(/<use /g) || []).length, 5, 'and each shown on the grid');
    assert.match(text, /^<svg [^>]*width="\d+" height="\d+" viewBox="0 0 \d+ \d+"/, 'the sheet has a size, so it opens showing them');
    // Opened on its own, the sheet draws: Chrome paints the file's icons.
    const drawn = await run(`(async () => { const img = new Image(); img.src = 'data:image/svg+xml;base64,${sheet.b64}'; await img.decode(); const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height; const g = cv.getContext('2d'); g.drawImage(img, 0, 0); const d = g.getImageData(0, 0, cv.width, cv.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n; })()`);
    assert.ok(drawn > 50, `the opened sheet paints its icons (${drawn} pixels)`);
    assert.deepEqual(errors, []);
    close();
  } finally { c.kill(); }
});
