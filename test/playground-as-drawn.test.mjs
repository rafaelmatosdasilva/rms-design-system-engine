// What the Playground puts together stays what the component's own build drew: content where the slot is, the case drawn
// for one choice, words only where the component says them, and a part placed by the window read at the window's top.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findChrome, launchChrome, connectCDP, openPage } from '../lib/cdp.mjs';
import { AT_THE_TOP, asCode, codeCases } from '../lib/component-harness.mjs';
import { parseConnectFile } from '../lib/code-connect-map.mjs';
import { READERS, compareExpression, drawnExpression, drawnLine } from '../lib/playground-drawn.mjs';
import { propMapOf } from '../lib/component-api.mjs';
import { FAULTS_EXPRESSION } from '../lib/render-faults.mjs';
import { templateText } from '../lib/control-center-template.mjs';
import { budget } from './helpers.mjs';

const CHROME = findChrome({ playwright: true });
const chrome = { skip: CHROME && typeof WebSocket !== 'undefined' ? false : 'no Chrome', timeout: budget(120000) };
const inPage = async (expression) => {
  const browser = await launchChrome(CHROME, { tmpPrefix: 'dse-as-drawn-' });
  try {
    const { send } = await connectCDP(browser.wsUrl), { sessionId } = await openPage(send, 'about:blank');
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId);
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  } finally { browser.kill(); }
};
// The page's own functions, from one name to the next.
const between = (from, to) => { const t = templateText(), i = t.indexOf(from), j = t.indexOf(to, i); assert.ok(i >= 0 && j > i, from); return t.slice(i, j); };

test('content put in a slot lands where the component puts it, and what stands beside it stays', chrome, async () => {
  const src = between('  // What a page puts in an element: never', '  // The component one of the choices of a slot names');
  const got = await inPage(`(() => {
    const parse = (h) => { const t = document.createElement('template'); t.innerHTML = h; return t.content.firstElementChild; }, rootOf = (h) => (h ? parse(h) : null);
    ${src}
    const put = (opens, marked, ...names) => { const e = parse(opens); for (const n of names) fillSlot({ slotsDrawn: marked }, e, n, [document.createTextNode(n)]); return e.outerHTML; };
    const m = (n) => '<span data-dse-slot="' + n + '"></span>';
    return [
      put('<div><p>Own</p></div>', '<div>' + m('top') + '<p>Own</p>' + m('bottom') + '</div>', 'top'),
      put('<div><p>Own</p></div>', '<div>' + m('top') + '<p>Own</p>' + m('bottom') + '</div>', 'top', 'bottom'),
      put('<header><div class="end"><b></b></div><div class="find"><i></i></div></header>', '<header><div class="brand">' + m('brand') + '</div><div class="end"><b></b>' + m('end') + '</div><div class="find"><i></i></div></header>', 'end'),
      put('<div>Words</div>', '<div>' + m('default') + '</div>', 'default'),
    ];
  })()`);
  assert.deepEqual(got, [
    '<div>top<p>Own</p></div>', '<div>top<p>Own</p>bottom</div>',
    '<header><div class="end"><b></b>end</div><div class="find"><i></i></div></header>', '<div>default</div>',
  ]);
});

test('a part placed by where its header stands in the window is read at the window\'s top', chrome, async () => {
  const top = await inPage(`(async () => {
    document.body.innerHTML = '<div style="height:9000px"></div><div data-dse-case="default"><header style="height:40px">Shelf</header><i style="position:absolute"></i></div>';
    const box = document.querySelector('[data-dse-case]'), head = box.querySelector('header'), line = box.querySelector('i');
    await new Promise((r) => { new ResizeObserver(() => { const b = head.getBoundingClientRect(); line.style.top = b.top + b.height + 'px'; r(); }).observe(head); });
    const was = parseFloat(line.style.top) > 9000; await ${AT_THE_TOP}; return [was, line.style.top];
  })()`);
  assert.deepEqual(top, [true, '40px']);
});

test('a shadow a scroll away is not cut; one in a box that only clips is', chrome, async () => {
  const kinds = await inPage(`(() => {
    const page = (overflow) => { document.body.innerHTML = '<style>.shelf{width:200px;height:120px;overflow:' + overflow + '}.lifted{width:100px;height:115px;box-shadow:0 0 10px 4px rgb(0,0,0)}</style><div class="shelf" style="padding:20px"><div class="lifted">Tile</div><p style="height:200px">More</p></div>'; return ${FAULTS_EXPRESSION()}; };
    const cut = (r) => JSON.stringify(r).includes('clippedshadow');
    document.head.innerHTML = '';
    return ['hidden', 'auto'].map((o) => { document.body.innerHTML = '<div class="shelf" style="width:200px;height:120px;overflow:' + o + ';padding:20px 20px 0"><div class="lifted" style="width:100px;height:115px;box-shadow:0 0 10px 4px rgb(0,0,0)">Tile</div><p style="height:200px">More</p></div>'; return cut(${FAULTS_EXPRESSION()}); });
  })()`);
  assert.deepEqual(kinds, [true, false]);
  const across = await inPage(`(() => { document.body.innerHTML = '<div class="pg-preview" style="width:200px;height:200px;overflow:hidden"><div style="width:200px;height:40px;box-shadow:0 0 10px 0 rgb(0,0,0)">Head</div></div>'; return JSON.stringify(${FAULTS_EXPRESSION()}).includes('"left"'); })()`);
  const edge = await inPage(`(() => { const at = (w) => { document.body.innerHTML = '<div class="pg-preview" style="margin:0;width:' + w + ';height:200px;overflow:hidden"><div style="margin-left:auto;width:100px;height:40px;box-shadow:0 0 10px 0 rgb(0,0,0)">Tile</div></div>'; document.body.style.margin = 0; return JSON.stringify(${FAULTS_EXPRESSION()}).includes('"right"'); }; return [at('100%'), at('300px')]; })()`);
  assert.deepEqual(edge, [false, true], 'the window cuts it there, the stage does not');
  assert.equal(across, false, 'what fills the stage has the window at its sides');
});

test('a time a component shows, and the made-up address of a mask, are no difference', chrome, async () => {
  const alike = await inPage(`(() => {${READERS}
    const one = (a, b) => words(parsed(a)).join('') === words(parsed(b)).join('');
    return [one('<p>10:42</p>', '<p>10:43</p>'), one('<p><i style="mask: url(#a1)">x</i></p>', '<p><i style="mask: url(#b2)">x</i></p>'), one('<p class="shelf transition">Ten</p>', '<p class="shelf">Ten</p>'), one('<p>Ten</p>', '<p>Two</p>')]; })()`);
  assert.deepEqual(alike, [true, true, true, false]);
});

test('which day is today, and a name made anew in each drawing, are no difference', chrome, async () => {
  const alike = await inPage(`(() => {${READERS}
    const one = (a, b) => words(parsed(a)).join('') === words(parsed(b)).join('');
    return [one('<b class="day today" aria-current="date">26</b>', '<b class="day">26</b>'), one('<b class="acme-day acme-day--today">26</b>', '<b class="acme-day">26</b>'),
      one('<i value="__pick_njyxlg0y00g">x</i>', '<i value="__pick_wdw67465i4n">x</i>'), one('<i value="__pick_ljmdvpffajq">x</i>', '<i value="__pick_wdw67465i4n">x</i>'), one('<i value="room_one">x</i>', '<i value="room_two">x</i>'), one('<b aria-current="page">26</b>', '<b>26</b>'),
      one('<select><option selected="">1</option><option>2</option></select>', '<select><option>1</option><option>2</option></select>'), one('<select><option>1</option><option selected="">2</option></select>', '<select><option>1</option><option>2</option></select>'),
      one('<acme-select><acme-item selected="">1</acme-item></acme-select>', '<acme-select><acme-item>1</acme-item></acme-select>'),
      one('<div class="open arrowTop">x</div>', '<div class="open arrowBottom">x</div>'),
      one('<acme-row><template shadowrootmode="open"><slot></slot><acme-more aria-haspopup="true">x</acme-more></template><b data-hidden="">A</b><i data-offset=""></i><i data-offset=""></i></acme-row>', '<acme-row><template shadowrootmode="open"><slot></slot></template><b>A</b><i data-offset="" data-hidden=""></i></acme-row>'),
      one('<acme-row><template shadowrootmode="open"><slot></slot><acme-more aria-haspopup="true">x</acme-more></template><b>A</b></acme-row>', '<acme-row><template shadowrootmode="open"><slot></slot></template><b>A</b></acme-row>'),
      one('<i title="Tile\\n   header">x</i>', '<i title="Tile header">x</i>'), one('<div class="flatpickr-calendar open">x</div>', '<div class="flatpickr-calendar">x</div>'), one('<div class="acme-menu open">x</div>', '<div class="acme-menu">x</div>'),
      // How a part inside measured the room it stood in is no difference; what is said of the whole, or a prop with a value, still is.
      one('<div><acme-body no-fade="" is-scrollable="">x</acme-body></div>', '<div><acme-body>x</acme-body></div>'), one('<acme-body is-scrollable="">x</acme-body>', '<acme-body>x</acme-body>'), one('<div><acme-body fade-in="">x</acme-body></div>', '<div><acme-body>x</acme-body></div>'),
      one('<p><b class="flatpickr-calendar" style="top: 64px; left: 0px; right: auto;">x</b></p>', '<p><b class="flatpickr-calendar">x</b></p>'), one('<p><b class="acme-tip" style="top: 64px;">x</b></p>', '<p><b class="acme-tip">x</b></p>')]; })()`);
  assert.deepEqual(alike, [true, true, true, true, false, false, true, false, true, true, true, false, true, true, false, true, false, false, true, false]);
});

test('the code of one choice gives what its own case was given, and a mix drawn as set wins over it', () => {
  const src = between('var low = function', '// The classes and data attributes the system');
  const { callCode } = new Function(src + 'return { callCode };')();
  const controls = [{ label: 'kind', prop: 'kind', type: 'VARIANT', default: 'plain' }, { label: 'note', prop: 'note', type: 'BOOLEAN', default: false }];
  const api = { tag: 'Shelf', syntax: 'vue', props: [{ name: 'kind' }, { name: 'note', type: 'boolean' }, { name: 'count', type: 'number' }] };
  const c = { api, controls, renders: [
    { label: 'default', props: { kind: 'plain', note: false }, code: { props: { kind: 'plain', count: 1 } } },
    { label: 'kind=dense', props: { kind: 'dense', note: true, total: 4 }, code: { props: { kind: 'dense', count: 4 } } },
  ] };
  assert.match(callCode(c, controls, { kind: 'dense', note: false }), /:count="4"/, 'its own case, though it changed more than its name says');
  c.pairs = [{ label: 'note=false + kind=dense', props: { kind: 'dense', note: false }, code: { props: { kind: 'dense', count: 2 } } }];
  assert.match(callCode(c, controls, { kind: 'dense', note: false }), /:count="2"/, 'the mix drawn exactly as set');
  c.renders.push({ label: 'note=true', props: { kind: 'plain', note: true }, code: { props: { kind: 'plain', count: 1 } } });
  c.pairs = [{ label: 'note=true + kind=dense', props: { kind: 'dense', note: true }, code: { props: { kind: 'dense', count: 6 } } }];
  assert.match(callCode(c, controls, { kind: 'dense', note: true }), /:count="6"/, 'two choices, as their build drew them together');
});

test('a word its file writes for one choice alone is given for that one', () => {
  const [m] = parseConnectFile(`// url=https://www.figma.com/design/KEY/?node-id=9-5
// component=shelf
import figma from 'figma'
const state = figma.selectedInstance.getEnum('State', { Rest: 'rest', Raised: 'raised' })
export default { example: figma.html\`<acme-shelf \${state === 'raised' ? \`shelfStyle="\${state}"\` : ''} />\` }
`, 'Shelf.figma.js');
  assert.deepEqual(m.props.filter((p) => p.code === 'shelfStyle'), [{ figma: 'State', kind: 'enum', code: 'shelfStyle', role: 'condition', equals: 'Raised', fixed: 'raised' }]);
});

test('each choice the code alone spells out is drawn, a switch of Figma\'s beside it or not', () => {
  const figma = { properties: { 'withPlank#1:1': { type: 'BOOLEAN' } } }, api = { props: { plankKind: { options: ['Oak', 'Pine'], default: 'Oak' } } };
  const by = [{ figma: 'withPlank', code: 'plankKind', role: 'value', kind: 'boolean' }];
  assert.deepEqual(codeCases({ withPlank: true, plankKind: 'Pine' }, api, 9, figma, by).map((c) => c.label), ['plankKind=Oak']);
  assert.deepEqual(codeCases({ plankKind: 'Pine' }, api, 9, figma).map((c) => c.label), ['plankKind=Oak']);
});

test('one drawing read while its document was on its way is no difference, and a loader the code asks for is', chrome, async () => {
  const faults = await inPage(`(() => {${READERS}
    const kept = (h) => words(parsed(h));
    window.__ccPlayKept = { shelf: { rest: kept('<div><b>Tools</b></div>'), loading: kept('<div><b>Tools</b></div>') } };
    window.__ccPlayCodes = { shelf: { rest: '<Shelf />', loading: '<Shelf loading />' } };
    return ${compareExpression('shelf', [['rest', '<div><i class="loader-wrapper"></i></div>'], ['loading', '<div><i class="loader-wrapper"></i></div>']])}.map((f) => f.control); })()`);
  assert.deepEqual(faults, ['loading']);
});

test('one style written two ways, and the room Inspect gives its copy, are no difference', chrome, async () => {
  const got = await inPage(`(() => {${READERS}
    const one = (a, b, o) => words(parsed(a), o).join('') === words(parsed(b), o).join('');
    return [one('<p><i style="--shelf-length: 13">x</i></p>', '<p><i style="--shelf-length: 13;">x</i></p>'), one('<p><i style="--shelf-length: 13">x</i></p>', '<p><i style="--shelf-length: 14">x</i></p>'),
      one('<p>x</p>', '<p style="max-width: none; box-sizing: border-box;">x</p>', { placed: true }), one('<p>x</p>', '<p style="max-width: none;">x</p>')]; })()`);
  assert.deepEqual(got, [true, false, true, false]);
});

test('a code that leaves a web component’s content to its writer is drawn holding what the preview holds', chrome, async () => {
  const codes = await inPage(`(() => {
    const host = (inside, shadow) => { const e = document.createElement('acme-shelf'); if (shadow) e.attachShadow({ mode: 'open' }).innerHTML = '<slot></slot>'; e.innerHTML = inside; return e; };
    const holding = ${/const holding = (\(now\) => \{.*\});\n/.exec(drawnExpression('x'))[1]};
    return [holding({ el: host('<b slot="end">Now</b>Tools', true), code: '<acme-shelf wide>…</acme-shelf>' }), holding({ el: host('Tools', true), code: '<acme-shelf>Mine</acme-shelf>' }), holding({ el: host('Tools', false), code: '<acme-shelf>…</acme-shelf>' }), holding({ el: host('', true), code: '<acme-shelf>…</acme-shelf>' }), holding({ el: host('<b slot="end">Now</b>', true), code: '<acme-shelf><b slot="end">Now</b>…</acme-shelf>' })]; })()`);
  assert.deepEqual(codes, ['<acme-shelf wide><b slot="end">Now</b>Tools</acme-shelf>', '<acme-shelf>Mine</acme-shelf>', '<acme-shelf>Tools</acme-shelf>', '<acme-shelf>…</acme-shelf>', '<acme-shelf><b slot="end">Now</b>…</acme-shelf>'], 'and what the code writes itself is written once');
});

test('what goes inside a web component is no part of what its code is held to, what it draws around that is', chrome, async () => {
  const faults = await inPage(`(() => {${READERS}
    const sign = (around, inside) => '<acme-sign><template shadowrootmode="open"><p class="' + around + '"><slot></slot></p></template>' + inside + '</acme-sign>', was = words(parsed(sign('plain', '<acme-buoy>Moor</acme-buoy>')), { around: true });
    window.__ccPlayKept = { sign: { rest: was, wide: was, own: words(parsed(sign('plain', 'Moor'))) } }; window.__ccPlayHeld = { sign: { rest: true, wide: true } };
    return ${compareExpression('sign', [['rest', '<acme-sign><template shadowrootmode="open"><p class="plain"><slot></slot></p></template><acme-buoy role="listitem"><i>Moor</i></acme-buoy></acme-sign>'], ['wide', '<acme-sign><template shadowrootmode="open"><p class="wide"><slot></slot></p></template></acme-sign>'], ['own', '<acme-sign><template shadowrootmode="open"><p class="plain"><slot></slot></p></template></acme-sign>']])}.map((f) => f.control); })()`);
  assert.deepEqual(faults, ['wide', 'own']);
});

test('where an element told to find its own side opened, and where a layer landed on its page, are no difference', chrome, async () => {
  const alike = await inPage(`(() => {${READERS}
    const one = (a, b) => words(parsed(a)).join('') === words(parsed(b)).join('');
    const tip = (auto, side) => '<acme-tip' + (auto ? ' autoalign=""' : '') + '><div class="acme-tip--open acme-tip--' + side + '"><i align="' + side + '" style="' + side + ': -6px"></i>Shelf</div></acme-tip>';
    const slot = (cls, put) => '<acme-shelf><template shadowrootmode="open"><p><slot name="end" class="' + cls + '"></slot></p></template>' + put + '</acme-shelf>';
    const at = (top) => '<div><i class="shelf" style="top: ' + top + '; left: 0px">x</i></div>';
    return [one(tip(true, 'left'), tip(true, 'right')), one(tip(false, 'left'), tip(false, 'right')), one(at('-5346px'), at('-10547px')), one(at('8px'), at('16px')), one(slot('', ''), slot('on', '')), one(slot('', '<b slot="end">x</b>'), slot('on', '<b slot="end">x</b>'))]; })()`);
  assert.deepEqual(alike, [true, false, true, false, true, false], 'nor the class of a place nothing is put in');
});

test('words in one place never take out what stands in a place the drawing marks nowhere', chrome, async () => {
  const src = between('  // What a page puts in an element: never', '  // The component one of the choices of a slot names');
  const got = await inPage(`(() => {
    const parse = (h) => { const t = document.createElement('template'); t.innerHTML = h; return t.content.firstElementChild; }, rootOf = (h) => (h ? parse(h) : null);
    ${src}
    const e = parse('<acme-note><b slot="action">Go</b></acme-note>'); fillSlot({ slotsDrawn: '<acme-note><span data-dse-slot="heading" slot="heading"></span></acme-note>' }, e, 'heading', [document.createElement('i')]); return !!e.querySelector('b') && !!e.querySelector('i'); })()`);
  assert.equal(got, true);
});

test('a custom element is written with an attribute as one, and its example\'s own parts are left to the product', () => {
  const src = between('var low = function', '// The classes and data attributes the system');
  const { callCode } = new Function(src + 'return { callCode };')();
  const words = { label: 'Shelf words', type: 'TEXT', default: 'Shelf' }, api = { tag: 'acme-shelf', framework: 'lit', props: [{ name: 'kind' }] };
  const c = { api, controls: [words], codeLeft: ['children'], codeLists: { 'aria-label': 'Tools', 'rail-mode': true }, codeConnect: { props: [{ figma: 'Shelf words', code: 'default', role: 'value', slot: true, kind: 'string' }] } };
  assert.equal(callCode(c, [words], { 'Shelf words': 'Shelf' }).replace(/\s+/g, ' '), '<acme-shelf aria-label="Tools" rail-mode>…</acme-shelf>');
  assert.match(callCode(c, [words], { 'Shelf words': 'Mine' }), />Mine</, 'words a person sets are said');
});

test('a property its file only reads on the way to other props is still its own prop', () => {
  const at = (code, more) => ({ figma: 'Kind', code, kind: 'enum', role: 'value', ...more });
  assert.deepEqual(propMapOf([at('tagWords', { derived: true }), at('kind', { role: 'condition', equals: 'Boxed', fixed: 'boxed' })]), { Kind: 'kind' });
  assert.deepEqual(propMapOf([at('tagWords', { derived: true })]), { Kind: 'tagWords' }, 'the only one it reaches');
  assert.deepEqual(propMapOf([at('tagWords', { derived: true }), at('look')]), { Kind: 'look' });
});

test('Inspect over a story says when its marks sit elsewhere, and when Layers leaves parts out', () => {
  const f = { kind: 'inspect-not-as-drawn', control: 'Inspect', layers: 1, parts: 4 };
  assert.match(drawnLine({ ...f, off: 64 }), /marks sit 64px away/);
  assert.match(drawnLine({ ...f, off: 0 }), /lists 1 of the 4 parts/);
  for (const off of [0, 64]) assert.doesNotMatch(drawnLine({ ...f, off }), /undefined|;/);
});

test('a part laid over a story\'s page is given a screen as tall as what it holds, and a closed web component shows nothing', chrome, async () => {
  const src = between('  function deepAll(root) {', '  // A copy of a drawing with everything') + between('  function drawnKids(n) {', '  // Where a drawing is: its box') + between('    function overScreen(d) {', '    // Sized to its page') + between('    function drawsNothing(root) {', '    function sayBare(again)');
  const got = await inPage(`(() => {
    ${src}
    document.body.innerHTML = '<div id="storybook-root"></div>';
    const at = (css, inner) => { const h = document.createElement('acme-panel'); h.attachShadow({ mode: 'open' }).innerHTML = '<div style="' + css + '">' + inner + '</div>'; document.getElementById('storybook-root').replaceChildren(h); return [overScreen(document), drawsNothing(h)]; };
    return [at('position:fixed;inset:0', '<p>Words</p>'), at('position:fixed;inset:0;overflow:auto', '<div style="height:3000px">Long</div>'), at('position:fixed;inset:0;visibility:hidden', '<p>Words</p>'), at('height:40px', 'In the page')];
  })()`);
  assert.ok(got[0][0] >= 480 && !got[0][1]);
  assert.ok(got[1][0] >= 3000, 'as tall as what it holds');
  assert.deepEqual(got[2], [0, true], 'closed: no screen, and said');
  assert.deepEqual(got[3], [0, false]);
});

test('a component that places itself in a corner of its product is drawn in the middle of the stage', chrome, async () => {
  const src = between('  // One that places itself in a corner of what holds it', '  function unseen(el) {');
  const at = await inPage(`(() => {
    ${src}
    document.body.innerHTML = '<div style="position:relative;display:flex;align-items:center;justify-content:center;width:400px;height:600px"><i style="position:absolute;top:0;right:0;width:8px;height:8px"></i></div><div style="position:relative;display:flex;width:400px;height:600px"><b style="position:absolute;inset:0"></b></div>';
    const read = (e) => { const p = e.parentElement.getBoundingClientRect(), r = e.getBoundingClientRect(); return [r.left - p.left, r.top - p.top, r.width, r.height]; };
    return [...document.querySelectorAll('i, b')].map((e) => { outOfItsCorner(e); return read(e); });
  })()`);
  assert.deepEqual(at, [[196, 296, 8, 8], [0, 0, 400, 600]], 'the badge in the middle, a layer over its page as it was');
});

test('a prop that takes a number is given none of Figma\'s words, and keeps a number written as one', () => {
  const api = { props: { totalItems: { type: 'number' }, page: { type: 'number' }, title: { type: 'string' } } };
  assert.deepEqual(asCode({ 'Total items': '1–10 of 40 items', Page: '3', Title: 'Shelves' }, api), { page: '3', title: 'Shelves' });
  assert.deepEqual(asCode({ Items: '40 items', Page: '3' }, api, [{ figma: 'Items', code: 'totalItems', role: 'value', kind: 'string' }]), { page: '3' }, 'nor where its Code Connect file hands them over');
});
