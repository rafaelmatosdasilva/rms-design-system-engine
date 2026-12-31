// A prototype written as an HTML page over a system of web components that arrives already built (a published package):
// drawn with the package's own code, its scripts run, and what sits inside a component's shadow root judged as a person
// meets it. An invented system (Acme).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findChrome } from '../lib/cdp.mjs';
import { htmlPageElement, stressPage } from '../lib/page-render.mjs';
import { checkPage, pageContext, pageSystem } from '../lib/page-check.mjs';
import { dressedElements } from '../lib/dressed-elements.mjs';
import { decodePng } from '../lib/code-pictures.mjs';
import { budget, tempDir } from './helpers.mjs';

const TOOLS = join(dirname(dirname(fileURLToPath(import.meta.url))), 'test', '.lit-tools', 'node_modules');
const CHROME = findChrome({ playwright: true });
const READY = CHROME && typeof WebSocket !== 'undefined' && existsSync(join(TOOLS, 'vite')) ? false : 'no Chrome, or no Lit build tools (npm ci --prefix test/.lit-tools)';

const HIDDEN = 'position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap';
const PARTS = {
  'acme-cell': `/** Holds one term. */
export class AcmeCell extends HTMLElement { connectedCallback() { this.attachShadow({ mode: 'open' }).innerHTML = '<div style="overflow-wrap:anywhere;width:' + this.getAttribute('size') + '"><slot name="term">Treatment</slot></div>'; } }
customElements.define('acme-cell', AcmeCell);`,
  'acme-switch': `/**
 * Turns one setting on or off.
 * @useWhen A choice that applies at once
 * @dontUse For picking several rows of a table
 */
export class AcmeSwitch extends HTMLElement {
  connectedCallback() {
    this.attachShadow({ mode: 'open' }).innerHTML = '<style>input,.said{${HIDDEN}}label{display:block;width:48px;height:24px;background:#357}</style><input type="checkbox" id="f"><label for="f"><span class="said">' + this.getAttribute('label') + '</span></label>';
  }
}
customElements.define('acme-switch', AcmeSwitch);`,
  'acme-field': `/** One line of text. */
export class AcmeField extends HTMLElement {
  connectedCallback() { this.attachShadow({ mode: 'open' }).innerHTML = '<style>input{height:32px}</style><label>' + this.getAttribute('label') + ' <input type="text"></label>'; }
}
customElements.define('acme-field', AcmeField);`,
  'acme-button': `/** The action of a page. */
export class AcmeButton extends HTMLElement {
  connectedCallback() { this.attachShadow({ mode: 'open' }).innerHTML = '<style>button{height:32px;min-width:80px}</style><button type="button"><slot></slot></button>'; }
}
customElements.define('acme-button', AcmeButton);`,
};
const system = (page) => {
  const dir = tempDir('page-html-'), at = (n) => join(dir, 'packages', 'web', n);
  symlinkSync(TOOLS, join(dir, 'node_modules'), 'dir');
  for (const [n, code] of Object.entries(PARTS)) { mkdirSync(at(n), { recursive: true }); writeFileSync(join(at(n), `${n}.js`), code); writeFileSync(join(at(n), `${n}.d.ts`), 'export {};\n'); }
  mkdirSync(join(dir, 'prototypes'));
  writeFileSync(join(dir, 'prototypes', 'Settings.html'), page);
  return dir;
};
const FILES = Object.fromEntries(Object.keys(PARTS).map((n) => [n, `packages/web/${n}/${n}.js`]));
const PAGE = `<!doctype html>
<html lang="en" data-theme="acme">
<head><meta charset="utf-8"><title>Settings</title></head>
<body>
  <main>
    <h1>Settings</h1>
    <acme-field label="Name"></acme-field>
    <acme-switch label="Weekly summary of everything new"></acme-switch>
    <acme-button id="save">Save</acme-button>
    <acme-button>Cancel</acme-button>
    <p id="said"></p>
  </main>
  <script type="application/json">{ "not": "run" }</script>
  <script type="module">document.getElementById('save').addEventListener('click', () => { document.getElementById('said').textContent = 'Saved'; });</script>
</body>
</html>`;

test("an HTML page becomes one element: its body, its theme and the scripts a browser would run, never its data", () => {
  const code = htmlPageElement(PAGE);
  assert.match(code, /Weekly summary/);
  assert.match(code, /data-theme/);
  assert.match(code, /'Saved'/);
  assert.doesNotMatch(code, /not\\?": \\?"run/);
  assert.doesNotMatch(code, /<title>/);
});

test('an HTML page of published web components is drawn, its scripts run, and its parts judged inside their shadow roots', { skip: READY, timeout: budget(180000) }, async () => {
  const r = await stressPage(system(PAGE), {}, 'prototypes/Settings.html', { components: FILES });
  assert.ok(!r.why, r.why);
  assert.deepEqual(r.findings, [], 'words kept for a screen reader are not cut, and a switch is tapped on its label');
  const by = Object.fromEntries(r.interactions.map((i) => [i.by, i]));
  assert.equal(by.Name?.takes, true, JSON.stringify(r.interactions));
  assert.equal(by.Save?.changed, true, 'the page\'s own script ran');
  assert.equal(by['Weekly summary of everything new']?.changed, true, 'named by its label, and ticked');
  assert.equal(by.Cancel?.changed, false, 'a control nothing listens to is still found');
});

test('what the code says a component is for reaches the page\'s context, and a whole HTML document is no mistake', async () => {
  const root = system(PAGE), catalog = { components: Object.fromEntries(Object.keys(PARTS).map((n) => [n, { props: {} }])) };
  const page = await pageSystem(root, {}, catalog), ctx = await pageContext(root, {}, page);
  assert.ok(Object.values(page.components).every((c) => c.published), 'known as already built');
  const one = ctx.components['acme-switch'] ?? Object.values(ctx.components).find((c) => /one setting/.test(c.purpose ?? ''));
  assert.match(one.purpose, /Turns one setting on or off/);
  assert.match(one.notFor, /picking several rows of a table/);
  const found = checkPage('prototypes/Settings.html', PAGE, page, { context: ctx });
  assert.deepEqual(JSON.stringify(found.findings ?? found).match(/<(html|head|meta|title|body|script)>/gi), null);
});

// A system whose parts fold, scroll, load a picture from elsewhere and name a font, each inside its own shadow root.
const MORE = {
  'acme-fold': `/** Shows more when asked. */
export class AcmeFold extends HTMLElement {
  connectedCallback() {
    this.attachShadow({ mode: 'open' }).innerHTML = '<style>#more{height:0;overflow:hidden;transition:height .3s}#more.on{height:60px}button{height:32px;min-width:80px}</style><button type="button" aria-expanded="false" aria-controls="more">' + this.getAttribute('label') + '</button><div id="more"><slot></slot></div>';
    const b = this.shadowRoot.querySelector('button'), m = this.shadowRoot.getElementById('more');
    b.addEventListener('click', () => { const on = m.classList.toggle('on'); b.setAttribute('aria-expanded', String(on)); });
  }
}
customElements.define('acme-fold', AcmeFold);`,
  'acme-row': `/** Cards side by side, moved along. */
export class AcmeRow extends HTMLElement {
  connectedCallback() { this.attachShadow({ mode: 'open' }).innerHTML = '<style>div{display:flex;overflow-x:auto}::slotted(*){flex:0 0 700px}</style><div tabindex="0" role="group" aria-label="Cards"><slot></slot></div>'; }
}
customElements.define('acme-row', AcmeRow);`,
  'acme-prose': `/** Running text. */
const looks = "::slotted(p){font-family:'Harbor Test',serif}::slotted(a){color:#024}";
export class AcmeProse extends HTMLElement {
  connectedCallback() { this.attachShadow({ mode: 'open' }).innerHTML = '<style>' + looks + '</style><slot></slot>'; }
}
customElements.define('acme-prose', AcmeProse);`,
  'acme-scene': `/** A moving picture from elsewhere. */
export class AcmeScene extends HTMLElement {
  connectedCallback() { this.attachShadow({ mode: 'open' }).innerHTML = '<style>iframe{width:300px;height:200px;border:0;display:block}</style><iframe title="Scene" srcdoc="<body style=background:rgb(10,200,30)>"></iframe>'; }
}
customElements.define('acme-scene', AcmeScene);`,
};
const LONG = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Home</title></head><body><main>
  <acme-fold label="Which one first?"><acme-prose><p>The first one.</p></acme-prose></acme-fold>
  <acme-row><acme-prose><p>One</p></acme-prose><acme-prose><p>Two</p></acme-prose><acme-prose><p>Three, far past the edge</p></acme-prose></acme-row>
  <acme-prose><p>Words of the page, with <strong>weight</strong> and <a href="#x">a link</a>.</p></acme-prose>
  ${'<acme-prose><p>A line.</p></acme-prose>'.repeat(40)}
  <acme-scene></acme-scene>
</main></body></html>`;
const long = () => {
  const dir = system(LONG);
  for (const [n, code] of Object.entries(MORE)) { const at = join(dir, 'packages', 'web', n); mkdirSync(at, { recursive: true }); writeFileSync(join(at, `${n}.js`), code); writeFileSync(join(at, `${n}.d.ts`), 'export {};\n'); }
  return dir;
};

test('a part that folds with an animation is seen to open, and cards in a row that scrolls are not past the edge, inside shadow roots', { skip: READY, timeout: budget(180000) }, async () => {
  const r = await stressPage(long(), {}, 'prototypes/Settings.html', { components: Object.fromEntries(Object.keys(MORE).map((n) => [n, `packages/web/${n}/${n}.js`])) });
  assert.ok(!r.why, r.why);
  assert.deepEqual(r.interactions.filter((i) => i.kind === 'shows').map((i) => [i.by, i.shows]), [['Which one first?', true]]);
  assert.deepEqual(r.findings.filter((f) => /over|past|edge/.test(f.kind)), []);
});

test('the picture of a whole page shows what a frame from elsewhere draws, however far down it sits, and a font no file here has is named', { skip: READY, timeout: budget(180000) }, async () => {
  const r = await stressPage(long(), {}, 'prototypes/Settings.html', { components: Object.fromEntries(Object.keys(MORE).map((n) => [n, `packages/web/${n}/${n}.js`])) });
  assert.ok(!r.why, r.why);
  assert.ok(r.pictures.length, 'a picture was kept');
  for (const file of r.pictures) {
    const { width, height, rgba } = decodePng(readFileSync(file));
    let green = 0;
    for (let k = 0; k < width * height * 4; k += 4) if (Math.abs(rgba[k] - 10) < 4 && Math.abs(rgba[k + 1] - 200) < 4 && Math.abs(rgba[k + 2] - 30) < 4) green++;
    assert.ok(green > 300 * 200 * 0.9, `${file}: ${green} of the frame's pixels`);
  }
  assert.match(JSON.stringify(r.faults), /Harbor Test/, 'found inside a shadow root too');
});

test('a paragraph or a link inside a component whose styles dress it is that component\'s own content; anywhere else it is the page\'s', async () => {
  const root = long(), page = await pageSystem(root, {}, { components: Object.fromEntries(Object.keys(MORE).map((n) => [n, { props: {} }])) });
  const said = (html) => checkPage('prototypes/Settings.html', `<!doctype html><html lang="en"><head><title>x</title></head><body><main>${html}</main></body></html>`, page).findings.filter((f) => /page's own element/.test(f.message)).map((f) => f.message.match(/<(\w+)>/)[1]);
  assert.deepEqual(said('<acme-prose><p>Words with <strong>weight</strong> and <a href="#x">a link</a>.</p></acme-prose>'), []);
  assert.deepEqual(said('<p>Words</p>'), ['p']);
  assert.deepEqual(said('<acme-row><p>Words</p></acme-row>'), ['p']);
  assert.deepEqual(said('<acme-prose><h2>Title</h2></acme-prose>'), ['h2']);
});

test('what a component dresses is read from its own styles: what its slot is given, and an element its markup never writes', () => {
  assert.deepEqual(dressedElements(MORE['acme-prose']), ['a', 'p']);
  assert.deepEqual(dressedElements('<template><div class="acme"><slot/></div></template><style scoped>.acme :deep(ul){margin:0} .acme ol li{margin:0} .acme > div{margin:0}</style>'), ['li', 'ul']);
  assert.deepEqual(dressedElements('<template><div class="acme"><p>{{ text }}</p></div></template><style scoped>.acme p{margin:0}</style>'), [], 'its own paragraph is not one it is given');
  assert.deepEqual(dressedElements(''), []);
});

test('what a component threw as the page drew is said with the component, and numbers are not made longer', { skip: READY, timeout: budget(180000) }, async () => {
  const plot = `export class AcmePlot extends HTMLElement {
  set data(d) { this.d = d; Promise.resolve().then(() => { this.textContent = d.days.map((x) => x).join(' '); }); }
}
customElements.define('acme-plot', AcmePlot);`;
  const page = (data) => `<!doctype html><html lang="en"><body><main><h1>Use</h1><acme-plot id="p"></acme-plot><p style="width:3ch;white-space:nowrap">128</p></main>
<script type="module">document.getElementById('p').data = ${data};</script></body></html>`;
  const draw = async (data) => {
    const dir = system(page(data)), at = join(dir, 'packages', 'web', 'acme-plot');
    mkdirSync(at); writeFileSync(join(at, 'acme-plot.js'), plot); writeFileSync(join(at, 'acme-plot.d.ts'), 'export {};\n');
    return stressPage(dir, {}, 'prototypes/Settings.html', { components: { ...FILES, 'acme-plot': 'packages/web/acme-plot/acme-plot.js' } });
  };
  const [wrong, right] = await Promise.all([draw('{ labels: ["Mon"] }'), draw('{ days: ["Mon"] }')]);
  assert.equal(wrong.thrown.length, 1, JSON.stringify(wrong.thrown));
  assert.equal(wrong.thrown[0].kind, 'threw');
  assert.equal(wrong.thrown[0].component, 'acme-plot');
  assert.match(wrong.thrown[0].said, /TypeError/);
  assert.deepEqual(right.thrown, []);
  assert.deepEqual(right.findings.filter((f) => /128/.test(JSON.stringify(f))), []);
});

test('a word broken in its middle and two groups that would fit on one row are said, the same page put right is not', { skip: READY, timeout: budget(180000) }, async () => {
  const group = (name, n = 4) => `<section style="min-height:140px"><h2>${name}</h2>${Array.from({ length: n }, (_, i) => `<label style="display:block"><input type="checkbox"> Choice ${i}</label>`).join('')}</section>`;
  const page = (row, cell) => `<!doctype html><html lang="en"><body><main><h1>Book</h1><div style="${row}">${group('Treatment')}${group('Dentist')}<section style="min-height:140px"><h2>Words</h2><p>Only words here.</p></section></div><p style="width:${cell};overflow-wrap:anywhere">Treatment</p></main></body></html>`;
  const draw = (p) => stressPage(system(p), {}, 'prototypes/Settings.html', { components: FILES });
  const [bad, good] = await Promise.all([draw(page('', '60px')), draw(page('display:grid;grid-template-columns:1fr 1fr 1fr', '12em'))]);
  const kinds = (r) => r.findings.filter((f) => /^(split|empty)$/.test(f.kind)).map((f) => [f.kind, f.text]).sort();
  assert.deepEqual(kinds(bad), [['empty', 'Dentist'], ['split', 'Treatment']], JSON.stringify(bad.findings));
  assert.match(bad.lines.join('\n'), /"Dentist" is under "Treatment" and both would fit on one row/);
  assert.deepEqual(kinds(good), []);
});

test('what breaks only once the page is used is said, and said as that', { skip: READY, timeout: budget(180000) }, async () => {
  const page = (words) => `<!doctype html><html lang="en"><body><main><h1>Book</h1><button type="button" id="b" style="min-height:32px">Choose it</button><button type="button" id="c" style="min-height:32px">Confirm it</button><p id="p" style="width:80px;overflow-wrap:anywhere">None</p></main>
<script type="module">document.getElementById('b').addEventListener('click', () => { document.getElementById('p').textContent = '${words}'; });
document.getElementById('c').addEventListener('click', () => { document.getElementById('p').remove(); });</script></body></html>`;
  const draw = (w) => stressPage(system(page(w)), {}, 'prototypes/Settings.html', { components: FILES });
  const [long, short] = await Promise.all([draw('Appointmentsarranged'), draw('Check-up')]);
  assert.match(long.lines.join('\n'), /"Appointmentsarranged".* is broken in the middle of the word.*, once the page is used/, JSON.stringify(long.findings));
  assert.deepEqual(short.lines, []);
});

test('words a web component writes as its slot\u2019s own are measured like any other', { skip: READY, timeout: budget(180000) }, async () => {
  const page = (w) => `<!doctype html><html lang="en"><body><main><h1>Book</h1><acme-cell size="${w}"></acme-cell></main></body></html>`;
  const draw = (w) => stressPage(system(page(w)), {}, 'prototypes/Settings.html', { components: FILES });
  const [narrow, wide] = await Promise.all([draw('50px'), draw('300px')]);
  assert.deepEqual(narrow.findings.map((f) => [f.kind, f.text]), [['split', 'Treatment']], JSON.stringify(narrow));
  assert.deepEqual(wide.findings, []);
});

test('a component that crops what sits in its slot is made to be given a picture', () => {
  assert.deepEqual(dressedElements('class A { static styles = css`.pic ::slotted(*) { width: 100%; object-fit: cover }`; }'), ['img']);
  assert.deepEqual(dressedElements('class A { static styles = css`.box ::slotted(*) { width: 100% }`; }'), []);
});

test('a page is drawn from the code alone: what it lacks is asked for and never added, and each width has the values the code gives it', { skip: READY, timeout: budget(180000) }, async () => {
  const dir = system(PAGE.replace('<h1>', '<div class="bar" style="height:20px"></div><div class="lane" style="height:20px"></div><style>:root{--viewport-width:1280px;--lane-wide:100px}:root[data-size="phone"]{--viewport-width:320px;--lane-wide:900px}.bar{width:var(--bar-wide)}.lane{width:var(--lane-wide)}</style><h1>'));
  mkdirSync(join(dir, 'src'), { recursive: true });
  writeFileSync(join(dir, 'src', 'figma-vars.snapshot.json'), JSON.stringify({ figmaTokens: { tokens: [{ name: 'bar/wide', values: { Desktop: '5000px' } }] } }));
  const r = await stressPage(dir, {}, 'prototypes/Settings.html', { components: FILES });
  assert.ok(!r.why, r.why);
  assert.match(r.lostLines.join('\n'), /--bar-wide\).*ask the system's team for it/);
  assert.doesNotMatch(r.lostLines.join('\n'), /Figma/, 'no screen was given, so Figma is not read');
  assert.match((await stressPage(dir, {}, 'prototypes/Settings.html', { components: FILES, fromScreen: true })).lostLines.join('\n'), /It exists in Figma and not in the code/);
  const wide = r.findings.filter((f) => f.kind === 'wide');
  assert.ok(wide.length, `a phone has the phone's own value: ${JSON.stringify(r.findings)}`);
  assert.ok(wide.every((f) => !f.widths.some((w) => /1280/.test(w))), `the design's 5000px is nowhere on the page: ${JSON.stringify(wide)}`);
});

test('a placeholder kept hidden for its room is not words that are cut', { skip: READY, timeout: budget(180000) }, async () => {
  const box = (more) => `<p style="width:12px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis${more}">Placeholder</p>`;
  const draw = (more) => stressPage(system(PAGE.replace('<h1>', `${box(more)}<h1>`)), {}, 'prototypes/Settings.html', { components: FILES });
  const [seen, hidden] = await Promise.all([draw(''), draw(';visibility:hidden')]);
  assert.ok(seen.findings.some((f) => f.kind === 'cut' && f.text === 'Placeholder'), JSON.stringify(seen));
  assert.ok(!hidden.findings.some((f) => f.text === 'Placeholder'), JSON.stringify(hidden.findings));
});
