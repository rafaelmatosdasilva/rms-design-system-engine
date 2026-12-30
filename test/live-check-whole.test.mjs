// The accessibility try the control center makes in the reader's own browser gives one answer: the same whether the page
// is slow to show, is moved to another page meanwhile or changes mode half way, and the whole of it. One that could not
// finish says what was not tried, never reads as met, never leaves its row out and is never remembered.
//
// It once did neither: the first component was measured while the page was still held out of sight, opening a page hid
// the one being tried, and the count the check itself raises on the page read as a mode change, which ended what a
// component does when used at its first step, every time, with the half result kept as a whole one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { findChrome, launchChrome, connectCDP, openPage, waitForTrue } from '../lib/cdp.mjs';
import { budget, tempDir } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const CHROME = findChrome({ playwright: true });
const SKIP = !CHROME || typeof WebSocket === 'undefined' ? 'needs Chrome' : false;

let page = null;
function built() {
  if (page) return page;
  const dir = join(tempDir('live-whole-'), 'ds');
  cpSync(join(ENGINE, 'test', 'fixtures', 'harbor-ds'), dir, { recursive: true });
  const r = spawnSync(process.execPath, [join(ENGINE, 'audit.mjs'), '--control-center', '--quick', '--no-publish'], { cwd: dir, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout.slice(-2000) + r.stderr.slice(-2000));
  return (page = `${pathToFileURL(join(dir, '.design-system-engine-out', 'control-center', 'index.html')).href}#accessibility`);
}

// Each section laid out to be tried runs `then` once, as it is laid out.
const onTry = (then) => `addEventListener('DOMContentLoaded', () => { const seen = new WeakSet();
  new MutationObserver(() => document.querySelectorAll('main > section.pg-offstage').forEach((s) => { if (seen.has(s)) return; seen.add(s); window.__times = (window.__times || 0) + 1; (${then})(s); }))
    .observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] }); });`;

// The page opened with `before` run ahead of its own scripts, once it has tried every component: each one's result, its
// rows on the page, and what the browser remembers.
async function tried(before = '') {
  const url = built(), c = await launchChrome(CHROME);
  try {
    const { send, close } = await connectCDP(c.wsUrl);
    const { sessionId } = await openPage(send, 'about:blank');
    await send('Page.enable', {}, sessionId);
    if (before) await send('Page.addScriptToEvaluateOnNewDocument', { source: before }, sessionId);
    await send('Page.navigate', { url }, sessionId);
    assert.ok(await waitForTrue(send, sessionId, 'window.__ccSweepDone === true', { attempts: 3600 }), 'every component is tried');
    const said = await send('Runtime.evaluate', { returnByValue: true, expression: `(() => {
      const plain = (h) => { const d = document.createElement('div'); d.innerHTML = h || ''; return d.textContent.replace(/\\s+/g, ' ').trim(); };
      const tb = document.querySelector('#accessibility .cc-a11y-table tbody'), rows = {}, results = {}, all = window.__ccA11yResults();
      (tb._order || [...tb.rows]).forEach((tr) => { const r = tr._x.r; rows[tr.dataset.a11yComp + ' ' + (r.key || '').split('\\u0000').slice(1).join('|')] = [tr.dataset.status, plain(r.code), r.note || ''].join(' / '); });
      Object.keys(all).forEach((n) => { const l = all[n].live; results[n] = l && { ran: Object.keys(l.ran).sort(), tried: l.tried, usedN: l.usedN, facts: l.facts, items: all[n].items.map((i) => [i.sc, i.st, plain(i.html)]) }; });
      const k = Object.keys(localStorage).find((x) => x.startsWith('cc-a11y-kept'));
      return { rows, results, kept: Object.keys(JSON.parse(localStorage.getItem(k) || '{}')).sort(), missed: window.__ccSweepMissed(), times: window.__times || 0, focus: document.activeElement && document.activeElement.tagName };
    })()` }, sessionId);
    assert.ok(!said.exceptionDetails, JSON.stringify(said.exceptionDetails));
    close();
    return said.result.value;
  } finally { c.kill(); }
}

let whole = null;
const undisturbed = () => (whole ??= tried());

test('what a component does when used is tried, and every component is remembered whole', { skip: SKIP, timeout: budget(240000) }, async () => {
  const v = await undisturbed(), names = Object.keys(v.results).sort();
  assert.ok(names.length >= 3, names.join());
  for (const n of names) assert.ok(v.results[n].usedN >= 1, `${n}: tried as it is used, in ${v.results[n].usedN} variants`);
  assert.ok(v.results.button.usedN > 1, 'every variant of a button that can be used, not only the first');
  assert.deepEqual(v.kept, names);
  assert.deepEqual(v.missed, []);
});

const DISTURBED = {
  'the focus rests on the page\'s title, as after opening a page': onTry("() => { if (window.__put) return; window.__put = 1; const h = document.querySelector('#accessibility h2'); h.tabIndex = -1; h.focus(); }").replace('window.__times = (window.__times || 0) + 1; ', ''),
  'the page shows late, as on a busy computer': "const own = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (f) => performance.now() < 900 ? setTimeout(() => own(f), 700) : own(f);",
  'another page is opened while a component is tried': onTry("() => dispatchEvent(new HashChangeEvent('hashchange'))"),
  'the page is scrolled and measured again while a component is tried': onTry("() => { let n = 0; const t = setInterval(() => { document.documentElement.classList.toggle('cc-scrolled'); document.documentElement.setAttribute('data-size-read', ++n); if (n > 40) clearInterval(t); }, 20); }"),
};
// The list of variants is worked out while the page is idle, by drawing each one in the Playground. On a busy computer
// that moment can come between a press and its reading: here it comes there every time.
DISTURBED['the list of variants is worked out as a button is pressed'] = `(() => { const own = window.requestIdleCallback.bind(window), held = []; window.__times = 0;
  window.requestIdleCallback = (f, o) => f.name === 'vListIdle' ? held.push(f) : own(f, o);
  addEventListener('pointerdown', (e) => { if (e.isTrusted || !e.target.closest || !e.target.closest('.pg-preview')) return; window.__times++; held.splice(0).forEach((f) => setTimeout(f, 5)); }, true); })();`;
for (const [when, before] of Object.entries(DISTURBED)) {
  test(`the same result when ${when}`, { skip: SKIP, timeout: budget(240000) }, async () => {
    const a = await undisturbed(), b = await tried(before);
    if (before.includes('__times')) assert.ok(b.times >= 3, `it happened during each try (${b.times})`);
    assert.deepEqual(b.results, a.results);
    assert.deepEqual(b.rows, a.rows);
    assert.deepEqual(b.kept, a.kept);
    if (when.startsWith('the focus rests')) assert.equal(b.focus, 'H2', 'and the title has it back');
  });
}

test('a mode changed half way starts the try over, and its result is whole', { skip: SKIP, timeout: budget(240000) }, async () => {
  const b = await tried(onTry("() => setTimeout(() => document.documentElement.setAttribute('data-cc-scheme', document.documentElement.getAttribute('data-cc-scheme') === 'dark' ? 'light' : 'dark'), 150)"));
  assert.deepEqual(b.missed, []);
  assert.deepEqual(b.kept, Object.keys(b.results).sort());
  for (const [n, r] of Object.entries(b.results)) assert.ok(r.usedN >= 1, n);
});

// The page tries a component out of sight. The person who opens that one meanwhile sees its page at once, never an empty screen
// until the try ends; it is tried whole another time.
for (const area of ['', '&area=a11y']) test(`the page of a component being tried is in sight as soon as it is opened${area ? ', on its Accessibility too' : ''}`, { skip: SKIP, timeout: budget(240000) }, async () => {
  const a = await undisturbed(), b = await tried(onTry(`(s) => { if (window.__opened) return; window.__opened = 1; const was = location.hash; location.hash = '#' + s.id + (${JSON.stringify(area)} ? '?' + ${JSON.stringify(area.slice(1))} : '');
    const look = (n) => requestAnimationFrame(() => { const at = document.getElementById(s.id), h = at && at.querySelector('h2'), area = at && at.querySelector('.pg-area[data-area]:not([hidden]):not(.pg-offstage)'); const seen = !!h && h.getBoundingClientRect().right > 0 && !!area && area.getBoundingClientRect().right > 0 && !at.hidden; if (seen || n > 10) { window.__times = seen ? 'seen in ' + n : 'out of sight, at ' + (h && h.getBoundingClientRect().left); setTimeout(() => { location.hash = was; }, 300); } else look(n + 1); });
    look(0); }`));
  assert.match(String(b.times), /^seen in/);
  assert.deepEqual(b.missed, []); assert.deepEqual(b.kept, a.kept); assert.deepEqual(b.results, a.results);
});

// A tooltip's script tells a finger from a mouse by the pointer's kind, and takes no hover for a while after a tap.
test('every pointer the check moves says it is a mouse, so no press is taken for a tap', { skip: SKIP, timeout: budget(240000) }, async () => {
  const b = await tried("window.__kinds = {}; ['pointerover', 'pointerdown', 'pointerup'].forEach((t) => addEventListener(t, (e) => { if (!e.isTrusted) { window.__kinds[t + ' ' + e.pointerType] = 1; window.__times = Object.keys(window.__kinds).sort().join(); } }, true));");
  assert.equal(b.times, 'pointerdown mouse,pointerover mouse,pointerup mouse');
});

// A stand-in for what the page asks the browser of one component: `body` in place of the named check for iconButton.
const breaking = (check, body) => `addEventListener('DOMContentLoaded', () => { const own = window.__wcag21, was = own.${check};
  own.${check} = function (root) { if (root.closest('section').id === 'c-iconButton') { ${body} } return was.apply(this, arguments); }; });`;

test('one that could not be measured says so on each criterion, never met or left out, and is not remembered', { skip: SKIP, timeout: budget(240000) }, async () => {
  const a = await undisturbed(), b = await tried(breaking('check', "throw new Error('no answer');"));
  const of = (v) => Object.entries(v.rows).filter(([k]) => k.startsWith('iconButton '));
  const scs = (v) => new Set(of(v).map(([k]) => k.match(/\d+\.\d+\.\d+/)?.[0]).filter(Boolean));
  for (const sc of scs(a)) assert.ok(scs(b).has(sc), `${sc} keeps its row`);
  assert.ok(of(b).some(([, t]) => /^check .*could not (be tried|finish)/i.test(t)), JSON.stringify(of(b).slice(0, 4)));
  assert.ok(!of(b).some(([, t]) => /^done .*Passes in /.test(t)), 'nothing it did not try reads as passed');
  assert.ok(!b.kept.includes('iconButton'), 'tried again next time');
  assert.deepEqual(b.missed, ['iconButton'], 'and the build is told');
  assert.deepEqual(b.results.button, a.results.button, 'the others are as they were');
});

test('one that could not be tried as it is used says that of those criteria only, and is not remembered', { skip: SKIP, timeout: budget(240000) }, async () => {
  const b = await tried(breaking('interact', "return Promise.reject(new Error('no answer'));"));
  const mine = Object.entries(b.rows).filter(([k]) => k.startsWith('iconButton '));
  const short = mine.filter(([, t]) => /Could not be tried in this browser/.test(t));
  assert.ok(short.length, JSON.stringify(mine.slice(0, 4)));
  for (const [k, t] of short) { assert.match(k, /1\.4\.13|2\.5\.2|3\.2\.1|3\.2\.2/); assert.match(t, /^check /); }
  assert.ok(!b.kept.includes('iconButton'));
});
