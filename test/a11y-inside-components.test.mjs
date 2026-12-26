// A page given by its address is checked inside its components too: what a Web Component draws in its open shadow root is
// read as any other part is, and the component behaves as it does for a person while it is checked. And what is right is
// not reported: each page here holds a part that is as it should be beside one with a real fault, which is still found.
// Needs Chrome.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { makeFixture, budget } from './helpers.mjs';
import { findChrome } from '../lib/cdp.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const CHROME = findChrome({ playwright: true });
const skip = CHROME && typeof WebSocket !== 'undefined' ? false : 'no Chrome available';
const page = (body) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Parts</title><style>body{background:#fff;color:#111;font:16px sans-serif}button{min-width:48px;min-height:48px}</style></head><body><main><h1>Parts</h1>${body}</main></body></html>`;
// On a busy Windows runner a one-page check can pass the 150 s the check gives itself: it then keeps what it found, and
// the later checks (the dialog's focus among them) say nothing. So each fixture gives it longer, and a run cut short fails
// by that name.
const run = (dir, file) => new Promise((done) => {
  writeFileSync(join(dir, 'ds-config.json'), JSON.stringify({ a11y: { timeoutSec: 480 } }));
  execFile(process.execPath, [join(ENGINE, 'lib', 'a11y-check.mjs'), '--url', pathToFileURL(join(dir, file)).href, '--json', '--no-axe'], { cwd: dir, encoding: 'utf8', timeout: budget(540000), maxBuffer: 1 << 26, env: { ...process.env, CHROME_PATH: CHROME, NO_COLOR: '1' } },
    (e, out, err) => { const at = out.indexOf('{'); assert.ok(at > -1, out + err); assert.doesNotMatch(out + err, /stopped after \d+s/); done(JSON.parse(out.slice(at)).issues); });
});
const all = (issues) => JSON.stringify(issues.map((i) => [i.issue, i.selector, i.text, i.contrast]));
const of = (issues, kind) => issues.filter((i) => i.issue === kind).map((i) => i.selector);

// acme-field draws its input inside itself, with an error drawn by a class. The same ids are used inside each one.
const FIELDS = `
  <acme-field label="Name" placeholder="Your name"></acme-field>
  <acme-field label="Email" invalid></acme-field>
  <acme-field label="Town" invalid said></acme-field>
  <script>
    customElements.define('acme-field', class extends HTMLElement {
      connectedCallback() {
        const bad = this.hasAttribute('invalid');
        this.attachShadow({ mode: 'open' }).innerHTML = '<style>input{color:#111;background:#fff;border:2px solid #555;padding:12px}input::placeholder{color:#bbb;opacity:1}.field--invalid{border-color:#a00}</style>'
          + '<label for="input">' + this.getAttribute('label') + '</label> <input id="input" class="' + (bad ? 'field--invalid' : 'field') + '" placeholder="' + (this.getAttribute('placeholder') || '') + '"' + (this.hasAttribute('said') ? ' aria-invalid="true"' : '') + '>';
      }
    });
  </script>`;

test('a field drawn inside a component is read: its faint placeholder, and an error a screen reader is never told', { skip, timeout: budget(600000) }, async () => {
  const issues = await run(makeFixture({ 'p.html': page(FIELDS) }), 'p.html');
  assert.equal(of(issues, 'ariastate').filter((s) => /input#input \.invalid/.test(s)).length >= 1, true, all(issues));
  assert.ok(issues.some((i) => i.issue === 'contrast' && /::placeholder/.test(i.selector)), all(issues));
  assert.deepEqual(of(issues, 'dupid'), [], 'an id used once inside each component is no id used twice');
  assert.deepEqual(of(issues, 'name'), [], all(issues));
  const right = await run(makeFixture({ 'p.html': page(FIELDS.replace('label="Email" invalid', 'label="Email" invalid said').replace('#bbb', '#555')) }), 'p.html');
  assert.deepEqual([of(right, 'ariastate'), of(right, 'contrast')], [[], []], all(right));
});

// acme-dialog looks for its own buttons to keep the focus inside, as components do; its words are put in its slot, over a
// page it darkens.
const DIALOG = (words, traps = true) => `
  <button>Behind the dialog</button>
  <acme-dialog><p style="color:${words}">Are you sure?</p><button class="no">Cancel</button> <button class="yes">Export</button></acme-dialog>
  <script>
    customElements.define('acme-dialog', class extends HTMLElement {
      connectedCallback() {
        this.attachShadow({ mode: 'open' }).innerHTML = '<style>:host{position:fixed;inset:0;background:rgba(0,0,0,.6)}div{background:#fff;margin:40px;padding:16px}</style><div role="dialog" aria-modal="true" aria-label="Export"><slot></slot></div>';
        ${traps ? `this.addEventListener('keydown', (e) => {
          if (e.key !== 'Tab') return;
          // Two are its own, and only two: found as the browser finds them.
          const own = this.querySelectorAll('button'), to = e.shiftKey ? own[own.length - 1] : own[0], from = e.shiftKey ? own[0] : own[own.length - 1];
          if (this.shadowRoot.contains(own[0])) return;
          if (document.activeElement === from) { e.preventDefault(); to.focus(); }
        });` : ''}
        this.querySelector('button').focus();
      }
    });
  </script>`;

test('what is put in a dialog\'s slot is measured on the dialog, and its focus stays inside it', { skip, timeout: budget(600000) }, async () => {
  const dir = makeFixture({ 'good.html': page(DIALOG('#666')), 'bad.html': page(DIALOG('#aaa', false)) });
  const [good, bad] = await Promise.all([run(dir, 'good.html'), run(dir, 'bad.html')]);
  assert.deepEqual(['contrast', 'modalescape', 'tabtrap', 'obscured', 'order', 'readorder', 'pageorder', 'zoomhidden'].flatMap((k) => of(good, k).map((s) => `${k} ${s}`)), [], all(good));
  assert.ok(bad.some((i) => i.issue === 'contrast' && /Are you sure/.test(i.text)), all(bad));
  assert.equal(of(bad, 'modalescape').length, 1, all(bad));
});

// A dialog that keeps the focus with a guard at each end, which puts it back from a timer.
const GUARDED = (back) => `
  <button id="behind">Behind the dialog</button>
  <div style="position:fixed;inset:0;background:rgba(0,0,0,.4)">
    <span class="hidden" tabindex="0" role="link" id="g1">Focus guard</span>
    <div role="dialog" aria-modal="true" aria-label="Export" tabindex="-1" style="background:#fff;margin:40px;padding:16px"><button id="m1">Cancel</button> <button id="m2">Export</button></div>
    <span class="hidden" tabindex="0" role="link" id="g2">Focus guard</span>
  </div>
  <style>.hidden{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;color:#ccc}</style>
  <script>
    const at = (i) => document.getElementById(i);
    ${back ? "at('g1').addEventListener('focus', () => setTimeout(() => at('m2').focus(), 120)); at('g2').addEventListener('focus', () => setTimeout(() => at('m1').focus(), 120));" : ''}
    at('m1').focus();
  </script>`;

test('a dialog that puts the focus back from a timer keeps it; one whose guards do nothing lets it out', { skip, timeout: budget(600000) }, async () => {
  const dir = makeFixture({ 'good.html': page(GUARDED(true)), 'bad.html': page(GUARDED(false)) });
  const [good, bad] = await Promise.all([run(dir, 'good.html'), run(dir, 'bad.html')]);
  assert.deepEqual(['modalescape', 'contrast', 'target', 'keyboard', 'focushidden', 'order', 'readorder', 'activate'].flatMap((k) => of(good, k).map((s) => `${k} ${s}`)), [], all(good));
  assert.equal(of(bad, 'modalescape').length, 1, all(bad));
});

const POINTER = `
  <div role="tablist" aria-label="Files"><button role="tab" aria-selected="true" id="t1">One</button>
    <button class="close close--selected" id="shut" aria-hidden="true" tabindex="-1" style="min-width:0;min-height:0;width:12px;height:12px;padding:0"></button></div>
  <button class="lost" id="lost" tabindex="-1">Archive</button>
  <button class="chip chip--selected" id="chip">Drafts</button>
  <span style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0);color:#ddd">Only for screen readers</span>
  <span id="faint" style="color:#ccc">Faint words</span>`;

test('a shortcut for the pointer alone and words kept for screen readers are left alone; the same faults in the open are found', { skip, timeout: budget(600000) }, async () => {
  const issues = await run(makeFixture({ 'p.html': page(POINTER) }), 'p.html');
  assert.ok(!issues.some((i) => /#shut/.test(i.selector) && ['keyboard', 'target', 'ariastate'].includes(i.issue)), all(issues));
  assert.ok(of(issues, 'keyboard').some((s) => /#lost/.test(s)), all(issues));
  assert.ok(of(issues, 'ariastate').some((s) => /#chip \.selected/.test(s)), all(issues));
  assert.deepEqual(issues.filter((i) => i.issue === 'contrast').map((i) => i.text), ['Faint words'], all(issues));
});

test("one example's open dialog covers no other example, and the page's own boxes are no controls", { skip, timeout: budget(300000) }, async () => {
  const cover = '<div role="dialog" aria-label="Sheet" style="position:fixed;inset:0;background:#fff"></div>';
  const examples = (own) => page(`<main id="dse-harness"><section data-dse-component="AcmeField"><div class="dse-case" onclick="void 0"><label>Name <input></label>${own}</div></section><section data-dse-component="AcmeSheet"><div class="dse-case">${own ? '' : cover}</div></section></main>`);
  const dir = makeFixture({ 'apart.html': examples(''), 'own.html': examples('<div style="position:fixed;inset:0;background:#fff"></div>') });
  const [apart, own] = await Promise.all([run(dir, 'apart.html'), run(dir, 'own.html')]);
  assert.deepEqual([...of(apart, 'obscured'), ...of(apart, 'keyboard')], [], all(apart));
  assert.equal(of(own, 'obscured').length, 1, all(own));
});
