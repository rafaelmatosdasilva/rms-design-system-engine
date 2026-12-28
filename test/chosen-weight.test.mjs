// The one chosen in a list or a menu is a little heavier than the rest, everywhere in the control center, and choosing never
// changes the width of the list (the owner's, 27 December 2026). One rule thickens it by its outline, which takes no room, on
// the one shared option (cc-dd-option). These tests hold three things: no other rule weighs an option, every list and menu is
// made of that option, and the page's own stylesheets, read by a browser, draw it heavier at the very same width.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findChrome, launchChrome, connectCDP, openPage } from '../lib/cdp.mjs';
import { budget, inPage } from './helpers.mjs';

const CC = join(dirname(fileURLToPath(import.meta.url)), '..', 'templates', 'control-center');
const read = (kind) => readdirSync(join(CC, kind)).filter((f) => f.endsWith(`.${kind}`)).sort().map((f) => ({ f, text: readFileSync(join(CC, kind, f), 'utf8') }));
const CSS = read('css'), JS = read('js');

// Every rule of a stylesheet that gives an option of a list or a menu a weight.
const OPTION = /\.cc-dd-option|\.cc-flyout-item|\.cc-menu-item|\.pg-vitem|\[role="?(?:option|menuitemradio|menuitemcheckbox)|\.cc-(?:select-list|menu|agent-menu|flyout-list)\b[^,]*\[aria-(?:selected|checked|current)/;
const weighs = (css) => [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)]
  .filter(([, sel, body]) => OPTION.test(sel) && /(?:^|;)\s*(?:font(?:-weight)?|-webkit-text-stroke(?:-width)?)\s*:/.test(body) && !/(?:^|;)\s*font\s*:\s*inherit/.test(body)).map(([, sel, body]) => ({ sel: sel.trim(), body: body.trim() }));

// An option written without the shared class. Two lists choose nothing: the page's own search, whose aria-selected is
// where the keys are, and the colours a token can be pointed at.
const LINE = /role="(?:option|menuitemradio|menuitemcheckbox)"(?!\])|'role', ?'(?:option|menuitemradio|menuitemcheckbox)'/;
const NOTHING_CHOSEN = [/cc-ts-lib-item/, /^42-ask\.js:/];
const ownOption = (text) => !/^\s*(?:\/\/|\/?\*)/.test(text) && LINE.test(text) && !/querySelector|\.matches\(|\.closest\(/.test(text.slice(Math.max(0, text.search(LINE) - 60), text.search(LINE))) && !text.includes('cc-dd-option');

test('one rule makes the option chosen heavier, by its outline and never by a weight, which would widen the list', () => {
  const all = CSS.flatMap(({ f, text }) => weighs(text).map((r) => ({ f, ...r })));
  assert.deepEqual(all.map((r) => [r.f, r.body]), [['10-the-page-s-type.css', '-webkit-text-stroke: var(--cc-chosen-stroke) currentColor;'], ['10-the-page-s-type.css', '-webkit-text-stroke: 0;']], 'a list or a menu sets no weight of its own');
  assert.equal(CSS.map((c) => c.text).join('\n').match(/--cc-chosen-stroke: ?0\.\d+em;/g)?.length, 1, 'its strength is set once');
  assert.equal(weighs('.cc-agent-menu [aria-checked="true"] { font-weight: 560; } .cc-dd-option { font: 700 1em x; } .pg-vitem { -webkit-text-stroke: 1px; }').length, 3);
  assert.equal(weighs('.cc-dd-option { color: red; } .cc-title { font-weight: 560; } .cc-menu-item { font: inherit; }').length, 0);
});

test('every list and menu is made of the one shared option', () => {
  const own = JS.flatMap(({ f, text }) => text.split('\n').map((t, i) => ({ at: `${f}:${i + 1}`, t }))).filter(({ at, t }) => ownOption(t) && !NOTHING_CHOSEN.some((r) => r.test(at) || r.test(t)));
  assert.deepEqual(own.map((o) => o.at), [], 'give the option the class cc-dd-option');
  assert.ok(ownOption(`'<div class="my-item" role="menuitemradio" aria-checked="true">'`));
  assert.ok(!ownOption(`'<span class="cc-dd-option" role="option">'`) && !ownOption(`list.querySelectorAll('[role="option"]')`));
});

const CHROME = findChrome({ playwright: true });
test('drawn by the page\'s own stylesheets, the one chosen is heavier in every kind of list, and the list as wide whichever is chosen', { skip: CHROME && typeof WebSocket !== 'undefined' ? false : 'no Chrome available', timeout: budget(120000) }, async () => {
  const item = (state, value) => `<span class="cc-dd-option" ${state}="${value}"><span class="n">${value === 'true' ? 'A name' : 'The longest name of the list'}</span><span class="cc-count">3</span><span class="cc-dd-note">Note</span></span>`;
  const lists = ['cc-select-list', 'cc-select-list cc-flyout-list', 'cc-flyout', 'cc-menu', 'cc-menu cc-agent-menu', 'pg-vlist'];
  const html = ['cc-layout', 'cc-comp-panel', 'cc-dialog'].flatMap((where) => lists.flatMap((list) => ['aria-selected', 'aria-checked', 'aria-current'].map((s) => `<div class="${where}"><div class="cc-main"><div class="${list}" data-at="${where} ${list} ${s}">${item(s, 'true')}${item(s, 'false')}</div></div></div>`))).join('');
  const browser = await launchChrome(CHROME, { tmpPrefix: 'cc-chosen-weight-' });
  const { send, close } = await connectCDP(browser.wsUrl);
  try {
    const { sessionId } = await openPage(send, 'about:blank');
    const r = await send('Runtime.evaluate', { returnByValue: true, expression: `(() => { const st = document.createElement('style'); st.textContent = ${inPage(CSS.map((c) => c.text).join('\n'))}; document.head.append(st); document.body.innerHTML = ${inPage(html)};
      const k = (o, q) => parseFloat(getComputedStyle(q ? o.querySelector(q) : o).webkitTextStrokeWidth) > 0, wide = (l) => { l.style.cssText += ';display:inline-block;width:max-content;min-width:0'; return l.getBoundingClientRect().width; };
      return [...document.querySelectorAll('[data-at]')].map((l) => { const [a, b] = l.children, s = l.dataset.at.split(' ').pop(), first = wide(l), drawn = [a, b].map((o) => [k(o), k(o, '.n'), k(o, '.cc-count'), k(o, '.cc-dd-note'), getComputedStyle(o.querySelector('.n')).fontWeight].join(' '));
        a.setAttribute(s, 'false'); b.setAttribute(s, 'true'); const second = wide(l); b.setAttribute(s, 'false'); return [l.dataset.at, ...drawn, first > 0 && first === second && second === wide(l)]; }); })()` }, sessionId);
    assert.ok(!r.exceptionDetails, JSON.stringify(r.exceptionDetails));
    assert.equal(r.result.value.length, 54);
    for (const [at, chosen, rest, same] of r.result.value) { assert.equal(chosen, 'true true false false 400', at); assert.equal(rest, 'false false false false 400', at); assert.equal(same, true, `${at}: choosing changes no width`); }
  } finally { close(); browser.kill(); }
});
