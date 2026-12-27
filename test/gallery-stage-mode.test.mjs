// A gallery's tile stands in the mode its component is drawn in, never in the page's: a system that names no colour scheme
// was drawn dark on dark, its words gone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { findChrome, launchChrome, connectCDP, openPage, waitForTrue } from '../lib/cdp.mjs';

const CHROME = findChrome();
const start = readFileSync(new URL('../templates/control-center/js/00-start.js', import.meta.url), 'utf8');
const part = start.slice(start.indexOf('  function drawnScheme(el)'), start.indexOf('  function cgridFit(view, k)'));
const page = `<!doctype html><html style="color-scheme: light dark"><head><style>
body { color: var(--label); } :root { --label: #161616; } [data-look="night"] { --label: #f4f4f4; }
.tile { background: light-dark(rgb(255, 255, 255), rgb(22, 22, 24)); }
</style></head><body><div class="tile"><span>Words</span></div><script>
${part}
window.at = function (look, scheme) { document.body.setAttribute('data-look', look); document.body.style.colorScheme = scheme; var t = document.querySelector('.tile'); stageMode(t); return getComputedStyle(t).backgroundColor; };
</script></body></html>`;

test('a tile takes light or dark from the text its system draws, or from the scheme it names', { skip: CHROME ? false : 'no Chrome available' }, async () => {
  assert.ok(part.includes('function stageMode('), 'both are read from the page itself');
  const { wsUrl, kill } = await launchChrome(CHROME);
  try {
    const { send, close } = await connectCDP(wsUrl);
    const { sessionId } = await openPage(send, 'data:text/html;base64,' + Buffer.from(page).toString('base64'));
    await waitForTrue(send, sessionId, 'typeof window.at === "function"');
    const ask = async (e) => (await send('Runtime.evaluate', { expression: e, returnByValue: true }, sessionId)).result.value;
    const LIGHT = 'rgb(255, 255, 255)', DARK = 'rgb(22, 22, 24)';
    assert.equal(await ask('at("day", "")'), LIGHT, 'dark words, a light tile');
    assert.equal(await ask('at("night", "")'), DARK, 'light words, a dark one, as the mode is switched');
    assert.equal(await ask('at("day", "")'), LIGHT, 'and back');
    assert.equal(await ask('at("day", "dark")'), DARK, 'the scheme the system names comes first');
    close();
  } finally { kill(); }
});

test('a text prop is written where the build drew its words, never on another part', { skip: CHROME ? false : 'no Chrome available' }, async () => {
  const play = readFileSync(new URL('../templates/control-center/js/18-component-playground.js', import.meta.url), 'utf8');
  const fns = play.slice(play.indexOf('  function deepAll(root)'), play.indexOf('  function setText(el, v)'));
  const doc = `<!doctype html><body><div id="f"><label>Name</label><input placeholder="Type here"></div><div id="s"><acme-tag><template shadowrootmode="open"><style>b{}</style><b>Inside</b></template></acme-tag></div><script>${fns}
window.at = function (p, built, id) { var r = drawnText({ built: built }, document.getElementById(id || 'f'), p); return r && r.tagName ? r.tagName : String(r); };</script></body>`;
  const { wsUrl, kill } = await launchChrome(CHROME);
  try {
    const { send, close } = await connectCDP(wsUrl);
    const { sessionId } = await openPage(send, 'data:text/html;base64,' + Buffer.from(doc).toString('base64'));
    await waitForTrue(send, sessionId, 'typeof window.at === "function"');
    const ask = async (p, built = true) => (await send('Runtime.evaluate', { expression: `at(${JSON.stringify(p)}, ${built})`, returnByValue: true }, sessionId)).result.value;
    assert.equal(await ask({ label: 'Label text', prop: 'label', default: 'Name' }), 'LABEL');
    const inShadow = (await send('Runtime.evaluate', { expression: `at({ label: 'Text', prop: 'text', default: 'Inside' }, true, 's')`, returnByValue: true }, sessionId)).result.value;
    assert.equal(inShadow, 'B', 'and so are the words a component draws in its shadow root');
    assert.equal(await ask({ label: 'Hint', prop: 'placeholder', default: 'Type here' }), 'INPUT');
    assert.equal(await ask({ label: 'Input text', prop: 'value', default: 'Typed' }), 'false', 'what the drawing does not show is written nowhere');
    assert.equal(await ask({ label: 'Words', prop: 'Words', default: 'Typed' }), 'null', 'a prop the code does not name may still be guessed');
    assert.equal(await ask({ label: 'Label text', prop: 'label', default: 'Name' }, false), 'null', 'and so may a stand-in\'s');
    close();
  } finally { kill(); }
});

test('a page opened straight from its file shows its own drawing, never the empty frame of a Storybook beside it', () => {
  const play = readFileSync(new URL('../templates/control-center/js/18-component-playground.js', import.meta.url), 'utf8');
  const at = play.indexOf('  function storyCanRun(base, page)');
  const can = new Function(`${play.slice(at, play.indexOf('  function hasPart(c, sel)', at))}; return storyCanRun;`)();
  assert.equal(can('storybook/', 'file:///acme/index.html'), false);
  assert.equal(can('storybook/', 'https://acme.example/'), true);
  assert.equal(can('https://stories.acme.example/', 'file:///acme/index.html'), true, 'one at an address of its own still runs');
  assert.equal(can(undefined, 'https://acme.example/'), false);
});

test('a rule that sets nothing for the property asked about is never matched against the element, however many there are', () => {
  const src = readFileSync(new URL('../templates/control-center/js/17-token-reverse-lookup.js', import.meta.url), 'utf8');
  const code = src.slice(src.indexOf('  var SHEETS_OF ='), src.indexOf('  // The element a value is inherited from:')) + src.slice(src.indexOf('  function specificity(sel)'), src.indexOf('  // The names a property goes by in a rule'));
  let asked = 0, read = 0;
  const rule = (selectorText, color) => ({ selectorText, style: { get color() { read++; return color; } } });
  const rules = [...Array.from({ length: 500 }, (_, i) => rule(`.other-${i}, .more-${i}`)), rule('.tile, .card', 'var(--ink)')];
  const doc = {}, el = { getRootNode: () => doc, matches: (sel) => { asked++; return sel === '.tile'; } };
  const rulesOn = new Function('document', 'styleRules', `${code}; return rulesOn;`)(doc, () => rules);
  const hits = rulesOn(el, 'color', (r) => r.style.color);
  assert.deepEqual(hits.map((h) => h.value), ['var(--ink)']);
  assert.equal(asked, 2, 'only the two selectors of the rule that sets a colour');
  assert.equal(read, 501, 'each rule read once');
  assert.deepEqual(rulesOn({ ...el }, 'color', (r) => r.style.color).map((h) => h.value), ['var(--ink)'], 'another element finds the same');
  assert.equal(read, 501, 'and no rule is read again for it');
});
