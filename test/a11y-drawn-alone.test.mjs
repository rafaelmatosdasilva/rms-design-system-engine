// What a component drawn alone, or in a corner of a page, was wrongly blamed for, each beside the same thing really
// broken: a set's own item without its set, an icon's shapes hiding the focus round them, a field given its purpose by
// the page that uses it, a switch drawn by its label, a dialog's scrolled body, a copyable line of code. And what nothing
// said: a field in error whose own input never says so, inside a shadow root or beside it. Every name is invented.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { findChrome, launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED } from '../lib/cdp.mjs';
import { takesAutocomplete } from '../lib/component-source.mjs';
import { WCAG21_GUIDE, WCAG21_KIND } from '../lib/wcag21.mjs';
import { tempDir } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const read = (...p) => readFileSync(join(ENGINE, ...p), 'utf8');
const CHROME = findChrome({ playwright: true });
const SKIP = !CHROME || typeof WebSocket === 'undefined' ? 'no Chrome available' : false;

async function inChrome(html, fn) {
  const file = join(tempDir('drawn-alone-'), 'p.html');
  writeFileSync(file, `<!doctype html><html lang="en"><title>p</title><body style="background:#fff;color:#111">${html}</body></html>`);
  const browser = await launchChrome(CHROME, { tmpPrefix: 'drawn-alone-' });
  try {
    const { send, close } = await connectCDP(browser.wsUrl);
    const { sessionId } = await openPage(send, pathToFileURL(file).href);
    assert.equal(await waitForTrue(send, sessionId, FILE_PAGE_LOADED), true);
    await fn(async (expression) => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId); assert.ok(!r.exceptionDetails, r.exceptionDetails?.exception?.description); return r.result.value; });
    close();
  } finally { browser.kill(); }
}

test('a component is given its autocomplete by who uses it in every framework, and one that fixes or omits it is not', () => {
  for (const [text, props] of [['<input {...rest} />'], ['<input id={id} {...inputProps({ ...rest })} />'], ['<input autoComplete={fill} />'], ['<input v-bind="$attrs">'], ['<input :autocomplete="fill">'], ['<input [attr.autocomplete]="fill">'], ['html`<input autocomplete="${this.fill}">`'], ['<input>', ['autocomplete']]]) assert.equal(takesAutocomplete(text, props), true, text);
  for (const text of ['<input type="password">', '<input autocomplete="off">', 'const all = { ...some }; if (a < 3) go();']) assert.equal(takesAutocomplete(text), false, text);
});

const HIDDEN = 'position:absolute;width:1px;height:1px;padding:0;border:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0)';
const TRACK = (c) => `<button role="switch" aria-checked="false" id="b${c.slice(1)}" aria-labelledby="l${c.slice(1)}" style="${HIDDEN}"></button><label for="b${c.slice(1)}"><span id="l${c.slice(1)}">Alerts</span><span style="display:block;width:48px;height:24px;background:${c}"></span></label>`;
const DIALOG = (order) => `<div role="dialog" aria-label="Edit" style="width:300px"><div tabindex="0" role="region" aria-label="Fields" style="height:60px;overflow-y:auto"><button style="display:block;height:50px">One</button><button style="display:block;height:400px">Two</button><button style="display:block;height:50px">Three</button></div><div style="display:flex;flex-direction:${order}"><button>Cancel</button><button>Save</button></div></div>`;
// A dialog whose body scrolls, with its buttons in a footer fixed at its foot: below the body, or over its end.
const FIXED = (over, foot = '<button>Cancel</button><button>Save</button>') => `<div role="dialog" aria-label="Edit" style="position:relative;width:300px;height:${over ? 180 : 220}px"><button>Close</button><div tabindex="0" role="region" aria-label="Fields" style="height:120px;overflow-y:auto">${[1, 2, 3, 4, 5, 6].map((i) => `<label style="display:block;height:30px">Shelf ${i} <input style="border:1px solid #111"></label>`).join('')}</div><div style="position:absolute;bottom:0;left:0;right:0;height:${over ? 90 : 50}px;background:#fff">${foot}</div></div>`;
const FIELD = (box, own) => `<label for="f${box.length}${own.length}">City</label><div style="width:200px;${box}"><input id="f${box.length}${own.length}" style="width:180px;height:30px;border:0;outline:0;background:#fff;${own}"><p style="margin:0">Say which city</p></div>`;
// The looks a field's edge takes: one line under it, a list in a pager's bar, a switch nobody can turn.
const LINE = (own, after = '') => `<div class="line" style="width:200px;background:#fff"><input aria-label="Shelf" style="box-sizing:border-box;display:block;width:200px;height:40px;outline:0;background:#fff;border:0;${own}">${after}</div>`;
const PAGER = (own, cell) => `<div style="display:flex;width:500px;background:#f4f4f4"><div style="${cell}"><select aria-label="Page" style="appearance:none;width:60px;height:40px;${own}"><option>1</option></select><svg width="16" height="16" aria-hidden="true"><path d="M4 6h8l-4 5z"/></svg></div><span>of 9 pages</span></div>`;
const SWITCH = (held, knob) => `<button role="switch" aria-checked="true" ${held} aria-label="Alerts" style="position:relative;width:48px;height:24px;padding:0;border:1px solid #ddd;border-radius:12px;background:#fff"><span style="position:absolute;right:3px;top:3px;width:16px;height:16px;border-radius:8px;background:${knob}"></span></button>`;
const WCAG = `
<style>.after .line { position: relative } .after .line::after { content: ""; position: absolute; left: 0; right: 0; bottom: 0; height: 1px; background: #767676 }</style>
<div id="switchSeen">${TRACK('#8d8d8d')}</div><div id="switchFaint">${TRACK('#eeeeee')}</div>
<div id="readOnly"><div role="textbox" tabindex="0" aria-readonly="true" style="border:1px solid #eee" aria-label="Command">npm run tile</div></div>
<div id="typed"><div role="textbox" tabindex="0" contenteditable="true" style="border:1px solid #eee" aria-label="Command">npm run tile</div></div>
<div id="tall">${FIELD('outline:2px solid #da1e28;height:700px', '')}</div>
<div id="below">${FIELD('outline:2px solid #da1e28;padding-top:200px', '')}</div>
<div id="outlined">${FIELD('outline:2px solid #da1e28', '')}</div><div id="edgeless">${FIELD('', '')}</div>
<div id="dialog">${DIALOG('row')}</div><div id="dialogBack">${DIALOG('row-reverse')}</div>
<div id="fixedFoot">${FIXED(false)}</div><div id="fixedOver">${FIXED(true)}</div><div id="fixedBack">${FIXED(true, '<div style="display:flex;flex-direction:row-reverse"><button>Cancel</button><button>Save</button></div>')}</div>
<div id="warnFaint">${LINE('border-bottom:2px solid #f1c21b')}</div><div id="warnClear">${LINE('border-bottom:2px solid #8a6d00')}</div>
<div id="lineBeside">${LINE('', '<hr style="margin:0;border:0;height:1px;background:#767676">')}</div><div id="lineFaint">${LINE('', '<hr style="margin:0;border:0;height:1px;background:#ddd">')}</div>
<div id="lineAfter" class="after">${LINE('')}</div>
<div id="pager">${PAGER('border:0;background:transparent', 'border-right:1px solid #ddd')}</div><div id="pagerFilled">${PAGER('border:0;background:#f4f4f4', '')}</div><div id="pagerOwn">${PAGER('border:0;border-right:1px solid #ddd;background:transparent', '')}</div>
<div id="pagerBare"><div style="display:flex;width:500px;background:#f4f4f4"><select aria-label="Page" style="appearance:none;border:0;background:transparent;width:60px;height:40px"><option>1</option></select><span>of 9 pages</span></div></div>
<div id="pagerFaint">${PAGER('border:1px solid #ddd;background:transparent', '')}</div>
<div id="heldClear">${SWITCH('aria-readonly="true"', '#161616')}</div><div id="heldFaint">${SWITCH('aria-readonly="true"', '#ddd')}</div><div id="turnable">${SWITCH('', '#161616')}</div>
<div id="password"><label for="p">Password</label><input id="p" type="password" autocomplete=""></div>
<ol id="steps" class="tile-progress"><li>One</li><li>Two</li></ol>
<section><div data-dse-case="a" id="caseA"><label for="same">A</label><input id="same" style="border:1px solid #111"></div><div data-dse-case="b"><label for="same">B</label><input id="same"></div></section>
<div data-dse-case="c" id="caseTwice"><p id="two">A</p><p id="two">B</p><button aria-describedby="two">Go</button></div>
<div id="wrapBad"><div class="tile-field" data-invalid="true"><label for="w1">Name</label><input id="w1" style="border:1px solid #111"></div></div>
<div id="wrapGood"><div class="tile-field" data-invalid="true"><label for="w2">Name</label><input id="w2" aria-invalid="true" style="border:1px solid #111"></div></div>
<div id="wrapFine"><div class="tile-field" data-invalid="false"><label for="w3">Name</label><input id="w3" style="border:1px solid #111"></div></div>
<div id="shadowBad"><acme-field invalid></acme-field></div><div id="shadowGood"><acme-field invalid says></acme-field></div><div id="shadowFine"><acme-field></acme-field></div>
<div id="shadowProp"><acme-field class="by-property"></acme-field></div>
<div id="nested"><acme-form><acme-field invalid></acme-field></acme-form></div>
<div id="tick"><acme-tick invalid></acme-tick></div>
<script>
customElements.define('acme-field', class extends HTMLElement { connectedCallback() { this.attachShadow({ mode: 'open' }).innerHTML = '<label>Date<input style="border:1px solid #111"' + (this.hasAttribute('says') ? ' aria-invalid="true"' : '') + '></label>'; } });
customElements.define('acme-form', class extends HTMLElement { connectedCallback() { this.attachShadow({ mode: 'open' }).innerHTML = '<slot></slot>'; } });
customElements.define('acme-tick', class extends HTMLElement { connectedCallback() { this.attachShadow({ mode: 'open' }).innerHTML = '<label><input type="checkbox">Agree</label>'; } });
document.querySelector('.by-property').invalid = true;
</script>`;

test('the checks on a drawn component tell what only looks wrong from what is', { skip: SKIP }, () => inChrome(WCAG, async (run) => {
  await run(read('lib', 'wcag-page.js') + '; true');
  const kinds = async (id, opts = '{ example: true }') => JSON.parse(await run(`JSON.stringify(window.__wcag21.check(document.getElementById('${id}'), Object.assign({ name: '${id}' }, ${opts})).findings.map(function (f) { return f.kind; }))`));
  const has = async (id, kind, opts) => (await kinds(id, opts)).includes(kind);
  assert.equal(await has('switchSeen', 'boundary'), false, 'a switch kept for the keyboard is read on the track its label draws');
  assert.equal(await has('switchFaint', 'boundary'), true, 'a faint track is still said');
  assert.equal(await has('readOnly', 'boundary'), false, 'words to copy are no box to find');
  assert.equal(await has('readOnly', 'labelname'), false, 'they are its value, never its label');
  assert.equal(await has('typed', 'boundary'), true, 'one a person types in is still held to its edge');
  assert.equal(await has('outlined', 'boundary'), false, 'the line round the field and its message is its edge');
  assert.equal(await has('below', 'boundary'), true, 'a box with more above the field is no edge of the field');
  assert.equal(await has('tall', 'boundary'), false, 'however long its message or its open list');
  assert.equal(await has('edgeless', 'boundary'), true);
  for (const k of ['readorder', 'focusorder']) assert.equal(await has('dialog', k), false, `${k}: scrolled out of the body is no place on the screen`);
  assert.ok((await kinds('dialogBack')).some((k) => /order/.test(k)), 'buttons shown the other way round are still said');
  for (const id of ['fixedFoot', 'fixedOver']) assert.deepEqual((await kinds(id)).filter((k) => /order/.test(k)), [], `${id}: a fixed footer comes after what scrolls above it or under it`);
  assert.ok((await kinds('fixedBack')).some((k) => /order/.test(k)), 'its own buttons the other way round are still said');
  assert.equal(await has('password', 'autocomplete'), true, 'a component that cannot be given one');
  assert.equal(await has('password', 'autocomplete', '{ example: true, takes: ["autocomplete"] }'), false, 'one that is given it by its page');
  assert.equal(await has('steps', 'status', '{ name: "Tile progress", example: true }'), false, 'a list of steps stands, itself the list');
  assert.equal(await has('caseA', 'dupid'), false, 'each case is a page of its own');
  assert.equal(await has('caseTwice', 'dupid'), true);
}));

test('a field known by one line, a list in a pager and a switch nobody can turn are held to the edge they really have', { skip: SKIP }, () => inChrome(WCAG, async (run) => {
  await run(read('lib', 'wcag-page.js') + '; true');
  const edge = async (id) => JSON.parse(await run(`JSON.stringify(window.__wcag21.check(document.getElementById('${id}'), { name: '${id}', example: true }).findings.filter(function (f) { return f.kind === 'boundary'; }).length)`));
  const said = {};
  for (const id of ['warnFaint', 'warnClear', 'lineBeside', 'lineAfter', 'lineFaint', 'pager', 'pagerFilled', 'pagerOwn', 'pagerBare', 'pagerFaint', 'heldClear', 'heldFaint', 'turnable']) said[id] = await edge(id);
  assert.deepEqual(said, {
    warnFaint: 1,   // its one line is a pale warning colour: a real fault
    warnClear: 0, lineBeside: 0, lineAfter: 0,   // the line under it is clear, whoever draws it
    lineFaint: 1,
    pager: 0, pagerFilled: 0, pagerOwn: 0, pagerBare: 0,   // a line between two parts, or the bar's own colour, is no edge
    pagerFaint: 1,
    heldClear: 0,   // its knob says whether it is on, which is all there is to read
    heldFaint: 1, turnable: 1,
  });
}));

test('a component set as invalid whose own field never says so is reported, in a shadow root and beside it', { skip: SKIP }, () => inChrome(WCAG, async (run) => {
  await run(read('lib', 'wcag-page.js') + '; true');
  const said = async (id) => JSON.parse(await run(`JSON.stringify(window.__wcag21.check(document.getElementById('${id}'), { name: 'x', example: true }).findings.map(function (f) { return Object.values(f).join(' '); }))`)).filter((words) => /set as invalid/.test(words));
  for (const id of ['wrapBad', 'shadowBad', 'shadowProp', 'nested']) assert.equal((await said(id)).length, 1, id);
  assert.match((await said('shadowBad'))[0], /in acme-field, which is set as invalid, but the field itself has no aria-invalid="true"/);
  assert.equal(WCAG21_KIND.invalidfield, '4.1.2'); assert.match(WCAG21_GUIDE.invalidfield.fix, /aria-invalid="true"/);
  for (const id of ['wrapGood', 'wrapFine', 'shadowGood', 'shadowFine', 'tick']) assert.deepEqual(await said(id), [], id);
}));

const LIVE = `
<div id="closed"><label for="find">Find a tile</label><input type="search" id="find" style="opacity:0;width:48px;height:48px"></div>
<div id="tickHidden"><label for="tickIt">Keep it</label><input type="checkbox" id="tickIt" style="opacity:0;width:20px;height:20px"></div>
<div id="openFlat"><label for="flat">Find a shelf</label><input type="search" id="flat" style="outline:none;width:148px;height:48px"></div>
<div id="radios"><input type="radio" name="see" id="r1" checked><label for="r1" style="cursor:pointer">All</label><input type="radio" name="see" id="r2"><label for="r2" style="cursor:pointer">Some</label></div>
<div id="unlinked"><input type="radio" name="hue" id="r3" checked><label for="r3" style="cursor:pointer">Red</label><span style="cursor:pointer">Blue</span></div>
<div id="around"><div role="button"><p>Up to 25 MB</p><button>Add files</button></div></div>
<style>#steps [role=button]:focus-visible { outline: none } #steps [role=button]:focus-visible .words { outline: 2px solid #0043ce } #dead [role=button]:focus { outline: none }</style>
<div id="item"><li role="treeitem" tabindex="-1">Node</li></div>
<div id="tree"><ul role="tree"><li role="treeitem" tabindex="-1">Node</li></ul></div>
<div id="clear"><div role="button" tabindex="-1" aria-label="Clear selected item">x</div><input role="combobox" aria-label="City" aria-expanded="false"></div>
<div id="lone"><div role="button" tabindex="-1">Open</div><input aria-label="City"></div>
<div id="steps"><div role="button" tabindex="0"><svg width="16" height="16">${'<path d="M0 0h1"></path>'.repeat(14)}</svg><span class="words">Third step</span></div></div>
<div id="dead"><div role="button" tabindex="0"><span>Third step</span></div></div>`;

test('in the control center: an item without its set, a cross for the pointer, a focus drawn beside an icon', { skip: SKIP }, () => inChrome(LIVE, async (run) => {
  const start = read('templates', 'control-center', 'js', '00-start.js').split('\n').filter((l) => /^ {2}function (esc|namePill|namePills)\(/.test(l)).join('\n');
  const row = read('templates', 'control-center', 'js', '30-its-accessibility.js').match(/ {2}var A11Y = [\s\S]*?\n {2}var FROM_PAGE = [^\n]*/)[0];
  const js = [start, 'function pillsMore() { return ""; } function sigOf() { return ""; }', row, read('templates', 'control-center', 'js', '20-the-contrast-of-its-text.js'), read('templates', 'control-center', 'js', '21-its-accessibility-on-the-variant-shown.js'), 'window.live = function (id) { var t = document.createElement("table"); t.innerHTML = liveA11yHTML(document.getElementById(id), {}); return JSON.stringify([].map.call(t.querySelectorAll("tr"), function (r) { return r.dataset.status + ": " + r.cells[1].textContent; })); };'].join('\n');
  await run(`(function () {\n${js}\n})(); true`);
  const rows = async (id) => JSON.parse(await run(`window.live('${id}')`));
  const item = await rows('item');
  assert.ok(!item.some((r) => r.startsWith('todo')) && item.some((r) => /^none: .*treeitem drawn without the set/.test(r)), item.join('\n'));
  assert.ok((await rows('tree')).some((r) => /^todo: Tab never reaches it/.test(r)), 'a whole tree with no way in');
  const clear = await rows('clear');
  assert.ok(!clear.some((r) => /^todo: .*Clear/.test(r)) && clear.some((r) => /^check: "Clear selected item" is for the pointer only/.test(r)), clear.join('\n'));
  assert.ok((await rows('lone')).some((r) => /^todo: "Open" acts as a button but Tab does not reach it/.test(r)), 'any other button out of reach');
  const closed = await rows('closed');
  assert.ok(!closed.some((r) => r.startsWith('todo')) && closed.some((r) => /^none: "Find a tile" is closed until its script opens it/.test(r)), closed.join('\n'));
  for (const id of ['tickHidden', 'openFlat']) assert.ok((await rows(id)).some((r) => /^todo: .*shows no change when it takes the focus/.test(r)), id);
  assert.ok(!(await rows('radios')).some((r) => /answers a click/.test(r)), 'the arrow keys reach every radio of a group');
  assert.ok((await rows('unlinked')).some((r) => /^todo: "Blue" answers a click but Tab does not reach it/.test(r)));
  const around = await rows('around');
  assert.ok(around.some((r) => /^todo: A box around "Add files" has the role button/.test(r)) && !around.some((r) => /does not reach it/.test(r)), around.join('\n'));
  assert.ok(!(await rows('steps')).some((r) => /shows no change/.test(r)), 'the ring is on the words after the icon');
  assert.ok((await rows('dead')).some((r) => /^todo: .*shows no change when it takes the focus/.test(r)));
}));
