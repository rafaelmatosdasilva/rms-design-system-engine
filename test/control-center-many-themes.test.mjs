// A system with more themes than a switch has room for, and components whose options and words have no value of their
// own, read on the page the engine builds: the Theme choice is a dropdown, held on a phone by More, clear of the page's title, what is
// not set is said once, a word hidden by one of the show props can still be typed, and a story has the stage's ground.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { findChrome, launchChrome, connectCDP, openPage, waitForTrue } from '../lib/cdp.mjs';
import { budget, tempDir } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const CHROME = findChrome({ playwright: true });
const TOOLS = join(ENGINE, 'test', '.lit-tools', 'node_modules');
const THEMES = ['harbor', 'orchard', 'canyon', 'glacier', 'lantern', 'meadow'];

test('many themes are a dropdown clear of the title, not set is said once, and a word a show prop hides can be typed', { skip: CHROME && typeof WebSocket !== 'undefined' && existsSync(join(TOOLS, 'lit')) ? false : 'no Chrome, or no build tools (npm ci --prefix test/.lit-tools)', timeout: budget(300000) }, async () => {
  const dir = tempDir('many-themes-');
  cpSync(join(ENGINE, 'test', 'fixtures', 'acme-lit'), dir, { recursive: true });
  symlinkSync(TOOLS, join(dir, 'node_modules'), 'dir');
  writeFileSync(join(dir, 'src/styles/tokens.css'), ':root { --acme-accent: #1f5fd6; --acme-background: #faf9f5; --acme-radius: 6px; --acme-duration: 200ms; --acme-line: #e8f0fe; --acme-field: #e8f0fe; --acme-pad: 8px; --acme-edge: 1px; --acme-idle: 900ms; --acme-shadow: 0 4px 0 -2px #123456;' + ['e6f0ff', 'c2deff', '8fc3ff', '5a9ff5', '2d6fd9', '1545a8', '010a5b'].map((h, i) => ` --acme-color-blue-${i + 1}00: #${h};`).join('') + ' }\n' + THEMES.map((t, i) => `.${t} { --acme-accent: #${i + 1}0405${i + 1}; ${t === 'harbor' ? '--acme-dock: #203040; ' : t === 'lantern' ? '--acme-background: #120a04; ' : ''}}`).join('\n') + '\n');
  writeFileSync(join(dir, 'src/components/acme-flag.ts'), `import { LitElement, html, css } from 'lit';
import { customElement, property } from 'lit/decorators.js';
@customElement('acme-flag')
export class AcmeFlag extends LitElement {
  static styles = css\`.acmeFlag { color: var(--acme-accent); display: flex; padding-block: var(--acme-pad); padding-inline: var(--acme-pad); background: var(--acme-field); border-block-start: var(--acme-edge) solid var(--acme-line); transition: color var(--acme-duration) ease-out; } .acmeFlag--l { padding: 16px; } .acmeFlag--loud { font-weight: 700; }\`;
  @property() size?: 's' | 'l';
  @property() tone?: 'quiet' | 'loud';
  @property() text?: string;
  @property({ type: Boolean }) hideText = false;
  @property({ reflect: true, attribute: 'skip-words' }) skipWords = 'Skip';
  render() { return html\`<div class="acmeFlag \${this.size === 'l' ? 'acmeFlag--l' : ''} \${this.tone === 'loud' ? 'acmeFlag--loud' : ''}"><i></i>\${this.hideText ? '' : html\`<span class="acmeFlag__text">\${this.text}<slot></slot></span>\`}</div>\`; }
}
`);
  writeFileSync(join(dir, 'src/components/acme-remark.ts'), `import { LitElement, html, css } from 'lit';
import { customElement, property } from 'lit/decorators.js';
@customElement('acme-remark')
export class AcmeRemark extends LitElement {
  static styles = css\`:host { color: var(--acme-accent); } .acmeRemark { display: block; padding: 4px; }\`;
  @property() text = 'Read this first';
  render() { return html\`<p class="acmeRemark">\${this.text}</p>\`; }
}
`);
  writeFileSync(join(dir, 'ds-config.json'), JSON.stringify({ name: 'Acme', figmaFileKey: '', frames: [], figma: { colorCollection: 'Color', sizingCollection: null, modes: [{ name: 'Standard', snapshotKey: 'standard', cssSelector: 'root' }, ...THEMES.map((t) => ({ name: t, snapshotKey: t, cssSelector: `class:${t}` }))] }, paths: { themeCSS: 'src/styles/tokens.css' } }));
  spawnSync('git', ['init', '-q'], { cwd: dir });
  const out = await new Promise((done) => {
    const p = spawn(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center', '--no-a11y-bake', '--no-publish'], { cwd: dir, env: { ...process.env, NO_COLOR: '1', CHROME_PATH: CHROME } });
    let o = ''; for (const s of [p.stdout, p.stderr]) s.on('data', (d) => { o += d; });
    p.on('close', () => done(o));
  });
  const file = join(dir, '.design-system-engine-out', 'control-center', 'index.html');
  assert.ok(existsSync(file), out.slice(-2000));
  assert.doesNotMatch(out, /#c-acme-flag: as it opens/, 'a prop written back as an attribute with a hyphen is one value, not a difference');
  const c = await launchChrome(CHROME);
  try {
    const { send, close } = await connectCDP(c.wsUrl);
    const { sessionId } = await openPage(send, `file://${file}#c-acme-flag`);
    await send('Emulation.setDeviceMetricsOverride', { width: 375, height: 812, deviceScaleFactor: 1, mobile: true }, sessionId);
    assert.ok(await waitForTrue(send, sessionId, `!!(document.getElementById('c-acme-flag') || {})._play && document.documentElement.classList.contains('cc-top-theme')`, { attempts: 1200, intervalMs: 50, tolerateErrors: true }), 'the component opens');
    const r = await send('Runtime.evaluate', { returnByValue: true, expression: `(() => {
      const THEMES_IN = (e) => ${JSON.stringify(THEMES)}.filter((t) => e.classList.contains(t)).join();
      const sec = document.getElementById('c-acme-flag'), bar = document.getElementById('mode-controls'), box = (e) => { const b = e.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; };
      // The title's words as drawn: its box is as wide as the page, whatever it says.
      const words = (e) => { const g = document.createRange(); g.selectNodeContents(e); const all = [...g.getClientRects()].filter((b) => b.width > 1); return [Math.min(...all.map((b) => b.left)), Math.min(...all.map((b) => b.top)), Math.max(...all.map((b) => b.right)), Math.max(...all.map((b) => b.bottom))]; };
      const stage = sec.querySelector('.pg-preview-col'), story = document.createElement('div');
      story.className = 'pg-story'; stage.appendChild(story);
      const ground = getComputedStyle(story).backgroundColor, grows = getComputedStyle(story).flexGrow; story.remove();
      const field = [...sec.querySelectorAll('input[type="text"], input:not([type])')].find((i) => !i.closest('.cc-search'));
      const look = [...sec.querySelectorAll('.pg-panel td, .pg-panel th')].map((e) => e.textContent).join(' | ');
      const out = { look, motion: [...document.querySelectorAll('#motion tbody tr')].map((r) => [...r.cells].map((x) => x.textContent).join(' | ')), page: sec.innerText, todos: JSON.stringify((window.CC_DATA_OF || {}).systemTodo || []), words: bar.textContent, bar: box([...document.querySelectorAll('.cc-more-ctl, #mode-controls')].find((e) => e.offsetWidth) || bar), title: words(sec.querySelector('h2')), variant: [...sec.querySelectorAll('.cc-dd-value')].map((e) => e.textContent), field: field ? field.disabled : null, ground, grows };
      const more = document.querySelector('.cc-more-ctl > button'); more.click();
      document.querySelector('.cc-more-ctl [data-key="theme"]').click();
      const held = [...document.querySelectorAll('#cc-theme-menu .cc-tm-row')].filter((e) => e.getClientRects().length);
      out.more = held.map((e) => e.textContent.trim());
      const canyon = held.find((e) => /canyon/i.test(e.textContent)); if (canyon) canyon.click();
      out.now = THEMES_IN(document.documentElement);
      return out;
    })()` }, sessionId);
    await send('Runtime.evaluate', { expression: "location.hash = '#c-acme-remark'" }, sessionId);
    const REMARK = `[...document.querySelectorAll('#c-acme-remark .pg-tokens td')].map((e) => e.textContent).join(' | ')`;
    assert.ok(await waitForTrue(send, sessionId, `/color/.test(${REMARK})`, { attempts: 600, intervalMs: 50, tolerateErrors: true }), 'its look is read');
    const remark = (await send('Runtime.evaluate', { returnByValue: true, expression: REMARK }, sessionId)).result.value;
    await send('Runtime.evaluate', { expression: "location.hash = '#personality'" }, sessionId);
    const BRAND = `document.getElementById('personality').textContent`;
    assert.ok(await waitForTrue(send, sessionId, `/read from/.test(${BRAND})`, { attempts: 600, intervalMs: 50, tolerateErrors: true }), 'the personality is read');
    const brand = (await send('Runtime.evaluate', { returnByValue: true, expression: BRAND }, sessionId)).result.value;
    // The tokens of a system with more themes than a table has room for: the theme the page is in, and whether the others
    // differ, changing with the theme chosen. The map links each token to the component whose own styles name it.
    await send('Runtime.evaluate', { expression: "location.hash = '#tokens?view=table'" }, sessionId);
    const TOKENS = `[...document.querySelectorAll('.cc-tk-table table')].find((x) => x.offsetWidth)`;
    assert.ok(await waitForTrue(send, sessionId, `!!(${TOKENS} || { querySelector: () => 0 }).querySelector('tr[data-token]')`, { attempts: 600, intervalMs: 50, tolerateErrors: true }), 'the tokens are listed');
    const tokensSay = `(() => { const t = ${TOKENS}; return { words: t.innerText, row: ([...t.querySelectorAll('tr[data-token]')].find((r) => /accent/.test(r.textContent)) || {}).textContent, dock: ([...document.querySelectorAll('.cc-tk-table tr[data-token]')].find((r) => /acme-dock/.test(r.textContent)) || {}).textContent }; })()`;
    // On a phone each token is its name alone, and what it is in each theme is in its panel. A wide window has the columns.
    const COLS = `(() => { const t = ${TOKENS}; return t && t.tHead ? [...t.tHead.rows[0].cells].filter((c) => c.offsetWidth && !c.matches('.cc-tk-open-cell')).length : 0; })()`;
    assert.ok(await waitForTrue(send, sessionId, `${COLS} === 1`, { attempts: 600, intervalMs: 50, tolerateErrors: true }), 'on a phone, the name alone');
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 812, deviceScaleFactor: 1, mobile: false }, sessionId);
    assert.ok(await waitForTrue(send, sessionId, `${COLS} === 3`, { attempts: 600, intervalMs: 50, tolerateErrors: true }), 'on a wide window, the theme chosen and the others');
    const tokens = (await send('Runtime.evaluate', { returnByValue: true, expression: tokensSay }, sessionId)).result.value;
    await send('Emulation.setDeviceMetricsOverride', { width: 375, height: 812, deviceScaleFactor: 1, mobile: true }, sessionId);
    const uses = (await send('Runtime.evaluate', { returnByValue: true, expression: `(window.CC.components || []).filter((x) => x.name === 'acme-flag').map((x) => (x.allTokens || []).map((t) => t.var)).flat()` }, sessionId)).result.value;
    // The list of components on a phone: nothing a cell says runs into the next column.
    const LIST = `[...document.querySelectorAll('.cc-cards-table table')].find((x) => x.offsetWidth)`;
    await send('Runtime.evaluate', { expression: "location.hash = '#components'" }, sessionId);
    assert.ok(await waitForTrue(send, sessionId, `!!(${LIST} || {})._fitSig`, { attempts: 600, intervalMs: 50, tolerateErrors: true }), 'the list is fitted');
    const list = (await send('Runtime.evaluate', { returnByValue: true, expression: `(() => { const t = ${LIST};
      t.querySelectorAll('tbody tr').forEach((r) => { r.cells[1].innerHTML = '<span style="white-space:nowrap">A long word or two here</span>'; });
      window.dispatchEvent(new Event('resize')); const b = t.parentElement; b.style.width = '340px';
      return new Promise((done) => setTimeout(() => done([...t.rows].flatMap((r) => [...r.cells]).filter((c) => c.offsetWidth && [...c.children].some((k) => k.getBoundingClientRect().right > c.getBoundingClientRect().right + 1)).map((c) => c.textContent)), 600)); })()`, awaitPromise: true }, sessionId)).result.value;
    // Dark themes beside light ones: each one's picture stands on its own ground, its colour kept where it can be seen there.
    await send('Runtime.evaluate', { expression: `location.hash = '#themes'` }, sessionId);
    const cards = `[...document.querySelectorAll('#themes .cc-th-tile')].map((x) => { const f = x.querySelector('.cc-th-card.is-first'); return [x.textContent.trim().toLowerCase().replace(/^aa/, ''), getComputedStyle(f).backgroundColor, getComputedStyle(f.querySelector('b')).color]; })`;
    assert.ok(await waitForTrue(send, sessionId, `${cards}.length >= 7`, { attempts: 600, intervalMs: 50, tolerateErrors: true }), 'the themes are drawn');
    const drawn = (await send('Runtime.evaluate', { expression: `JSON.stringify(${cards})`, returnByValue: true }, sessionId)).result.value, card = (n) => JSON.parse(drawn).find((x) => x[0].includes(n)) ?? [];
    const [dark, light] = [card('lantern'), card('glacier')], srgb = (s) => (/^color\(srgb/.test(s ?? '') ? s.match(/[\d.]+/g).slice(0, 3).map((x) => Math.round(x * 255)) : (s ?? '').match(/\d+/g)?.slice(0, 3).map(Number));
    assert.deepEqual([srgb(dark[1]), srgb(dark[2])], [[18, 10, 4], [255, 255, 255]], drawn);
    assert.deepEqual([srgb(light[1]), srgb(light[2])], [[250, 249, 245], [28, 28, 30]], drawn);
    // The table and the menu are one structure: the system's themes side by side, and one made here under the one it came from,
    // told by its place and never by a name no theme of the list has.
    await send('Runtime.evaluate', { expression: `(() => { const of = JSON.parse(document.getElementById('cc-theme-editor-data').textContent).system || 'system', made = (id, name, from, fromKey) => ({ id, name, from, fromKey, base: '', css: '', sets: { light: {}, dark: {} } });
      localStorage.setItem('cc-ts-themes:' + of, JSON.stringify([made('m1', 'Harvest', 'Standard', ''), made('m2', 'Night shift', 'lantern', CC.brandChoice.one.list.find((x) => /lantern/i.test(x.name)).k)])); location.reload(); })()` }, sessionId);
    const TREE = `[...document.querySelectorAll('#themes [data-th-row]')].map((x) => getComputedStyle(x.querySelector('.cc-th-in')).getPropertyValue('--tm-d').trim() + ' ' + x.cells[0].textContent.trim().toLowerCase())`;
    assert.ok(await waitForTrue(send, sessionId, `${TREE}.length >= 9 && !!document.querySelector('.cc-theme-ctl .cc-select-trigger')`, { attempts: 600, intervalMs: 50, tolerateErrors: true }), 'the made themes are listed');
    await send('Runtime.evaluate', { expression: `document.querySelector('.cc-theme-ctl .cc-select-trigger').click()` }, sessionId);
    assert.ok(await waitForTrue(send, sessionId, `document.querySelectorAll('.cc-tm-row').length >= 9`, { attempts: 200, intervalMs: 50, tolerateErrors: true }), 'the menu lists them too');
    const tree = JSON.parse((await send('Runtime.evaluate', { returnByValue: true, expression: `JSON.stringify({ table: ${TREE}, menu: [...document.querySelectorAll('.cc-tm-row')].map((x) => (x.getAttribute('aria-level') - 1) + ' ' + x.textContent.trim().toLowerCase()), page: document.getElementById('themes').textContent })` }, sessionId)).result.value);
    assert.deepEqual([...tree.table].sort(), [...tree.menu].sort(), JSON.stringify(tree));
    assert.deepEqual(['harvest', 'night shift'].map((n) => tree.table[tree.table.findIndex((x) => x === `1 ${n}`) - 1]), ['0 standard', '0 lantern'], JSON.stringify(tree.table));
    assert.equal(tree.table.filter((x) => x.startsWith('0 ')).length, 7, 'every theme of the system extends none');
    assert.doesNotMatch(tree.page, /Every theme starts here/, 'said only where the others do extend it');
    close();
    assert.equal(r.exceptionDetails, undefined, r.exceptionDetails?.exception?.description);
    const v = r.result.value, said = JSON.stringify(v);
    assert.match(tokens.words, /canyon/i, tokens.words);
    assert.match(tokens.words, /other themes/i, tokens.words);
    assert.doesNotMatch(tokens.words, /glacier|lantern/i, 'one column for the theme chosen, never one each');
    assert.match(tokens.row, /304053.*Differs in 6/i, tokens.row);
    assert.match(tokens.dock, /Not set.*Set in 1/i, `a token only another theme has says so: ${tokens.dock}`);
    assert.ok(['--acme-field', '--acme-line', '--acme-pad', '--acme-duration'].every((x) => uses.includes(x)), `a component's own styles name its tokens: ${uses}`);
    assert.equal(v.more.length, 7, said);
    assert.equal(v.now, 'canyon', said);
    assert.ok(!/undefined/.test(v.words), said);
    assert.ok(THEMES.every((t) => v.more.some((x) => x.toLowerCase() === t)), `More holds every theme: ${v.more}`);
    assert.ok(v.bar[2] > v.bar[0] && v.bar[0] >= 0 && v.bar[2] <= 375, `inside the screen: ${said}`);
    assert.ok(v.bar[3] <= v.title[1] || v.bar[0] >= v.title[2] || v.bar[1] >= v.title[3], `clear of the title: ${said}`);
    assert.ok(v.variant.includes('Not set') && !v.variant.some((x) => /Not set · /.test(x)), said);
    assert.equal(v.field, false, said);
    assert.equal(v.grows, '1', said);
    // The look read is the one inside the shadow root, each value by the token its own rule names, never another of the same value.
    assert.match(brand, /shadow/i, brand);
    assert.doesNotMatch(brand, /no shadow/i, 'a shadow kept whole in one token is a shadow');
    // A token a component moves with inside its shadow root is one it uses, and one nothing reads is the only one to remove.
    const moves = (name) => v.motion.find((r) => r.includes(name)) ?? '';
    assert.match(moves('--acme-duration'), /acme-flag/, v.motion.join('\n'));
    assert.match(moves('--acme-idle'), /No component uses it/, v.motion.join('\n'));
    assert.match(v.look, /background \| [^|]*--acme-field[^|]*#e8f0fe/i, v.look);
    assert.match(v.look, /border \| [^|]*--acme-line/, v.look);
    assert.match(v.look, /padding \| [^|]*--acme-pad/, v.look);
    assert.match(remark, /color \| [^|]*--acme-accent/, `a colour the tag's own :host rule gives is named by its token: ${remark}`);
    assert.doesNotMatch(out, /#c-acme-flag: the Playground (lists|shows)/, 'and the page check finds every token listed read, and every one read listed');
    assert.doesNotMatch(v.page + v.todos, /Figma/, 'a system with no Figma file is asked nothing of Figma');
    assert.ok(Array.isArray(list), 'the list was read');
    assert.deepEqual(list, [], 'no cell runs into the next');
    assert.equal(v.ground, 'rgba(0, 0, 0, 0)', said);
  } finally { c.kill(); }
});
