// What a running product uses of the system (running-product.mjs): its addresses, the system's values by kind, the
// page read in a real Chrome at both widths, and the page and the code side by side.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { addressKind, runningAddresses, systemValues, kindOfToken, readRunning, codeFigures, compareRunning, runningLines, runningMarkdown, landedElsewhere, selectorsOf } from '../lib/running-product.mjs';
import { adoptionPlan, planLines, planMarkdown } from '../lib/adoption-plan.mjs';
import { findChrome } from '../lib/cdp.mjs';
import { createServer } from 'node:http';
import { spawnSync } from 'node:child_process';
import { budget, makeFixture, tempDir } from './helpers.mjs';

const chrome = findChrome({ playwright: true });
const skip = !chrome || typeof WebSocket === 'undefined' ? 'no Chrome (set CHROME_PATH)' : false;

test('an address says what it is: this computer, a test environment, or the live product', () => {
  assert.equal(addressKind('http://localhost:5173/'), 'local');
  assert.equal(addressKind('http://shop.test/cart'), 'local');
  assert.equal(addressKind('file:///tmp/x.html'), 'local');
  assert.equal(addressKind('https://staging.shop.example.com/'), 'test');
  assert.equal(addressKind('https://shop-qa.example.com/'), 'test');
  assert.equal(addressKind('https://shop.example.com/'), 'live');
  assert.equal(addressKind('https://devices.example.com/'), 'live', 'a word that only starts like dev is not a label');
  assert.equal(addressKind('ftp://example.com/'), null);
  assert.equal(addressKind('not an address'), null);
  assert.deepEqual(runningAddresses({ products: { shop: { url: 'https://staging.shop.example.com/' }, admin: { url: ['http://localhost:3000/', 'mailto:x@y'] }, docs: { dir: '../docs' } } }),
    { shop: ['https://staging.shop.example.com/'], admin: ['http://localhost:3000/'] });
});

test('the system\'s values by kind, every mode\'s, a var() followed to what it holds', () => {
  const v = systemValues(`:root { --color-primary: #1a73e8; --link: var(--color-primary); --space-4: 16px; --radius-md: 8px; --font-size-sm: 14px; --weight: bold; --missing: var(--nowhere, #ff0000); }
    [data-theme="dark"] { --color-primary: #8ab4f8; --space-gutter: 1.5rem; }`);
  assert.deepEqual(v.colour.sort(), ['#1a73e8', '#8ab4f8', '#ff0000', 'bold'].sort(), 'a word is kept: the page drops what is no colour');
  assert.deepEqual(v.spacing.sort(), ['16px', '1.5rem'].sort());
  assert.deepEqual(v.radius, ['8px']);
  assert.deepEqual(v['font size'], ['14px']);
  assert.equal(kindOfToken('--ds-gap-lg'), 'spacing');
  assert.equal(kindOfToken('--corner-radius'), 'radius');
  assert.equal(kindOfToken('--surface'), null);
});

test('a sign-in or another site is said as elsewhere', () => {
  assert.ok(landedElsewhere('https://staging.shop.example.com/', 'https://login.example.com/'));
  assert.ok(landedElsewhere('https://staging.shop.example.com/cart', 'https://staging.shop.example.com/login?next=/cart'));
  assert.ok(!landedElsewhere('https://staging.shop.example.com/', 'https://staging.shop.example.com/home'));
  assert.ok(!landedElsewhere('https://staging.shop.example.com/login', 'https://staging.shop.example.com/login'));
  assert.ok(!landedElsewhere('https://example.com/', 'https://www.example.com/'), 'its www is the same site');
});

const PAGE = `<!doctype html><html><head><meta charset="utf-8"><style>
  :root { --color-primary: #1a73e8; --space-4: 16px; }
  body { margin: 0; font-family: sans-serif; }
  .ds-button { color: var(--color-primary); padding: var(--space-4); }
  .promo { color: #123456; padding: 13px; }
  .hidden { display: none; }
</style></head><body>
  <button class="ds-button">Buy</button><button class="ds-button">Save</button><button class="ds-button hidden">Gone</button>
  <promo-card></promo-card>
  <div class="promo">Sale</div>
  <p style="background-color: #abcdef">Note</p>
</body></html>`;

test('a running page, read in Chrome at both widths: the system\'s components and its values, the ones typed by hand apart', { skip, timeout: 120000 }, async () => {
  const dir = tempDir('dse-running-test-');
  const file = join(dir, 'index.html');
  writeFileSync(file, PAGE);
  const url = pathToFileURL(file).href;
  const res = await readRunning([url], { sels: [['button', '.ds-button'], ['dialog', '.ds-dialog'], ['promo-card', 'promo-card']], values: systemValues(':root { --color-primary: #1a73e8; --space-4: 16px; }'), chromePath: chrome, settleMs: 100 });
  assert.equal(res.error, undefined);
  const [page] = res.pages;
  assert.equal(page.kind, 'local');
  assert.deepEqual(page.widths.map((w) => w.name), ['desktop', 'phone']);
  for (const w of page.widths) {
    assert.equal(w.error, undefined, w.error);
    assert.deepEqual(w.components, { button: 2 }, 'the hidden one is not counted, and an empty custom element draws nothing');
    const hand = w.top.map((t) => `${t.prop} ${t.value}`);
    assert.ok(hand.includes('color rgb(18, 52, 86)'), hand.join(' | '));
    assert.ok(hand.includes('padding 13px'), hand.join(' | '));
    assert.ok(hand.includes('background-color rgb(171, 205, 239)'), hand.join(' | '));
    assert.ok(!hand.some((h) => /26, 115, 232|16px/.test(h)), 'the system\'s own values are not typed by hand');
    assert.deepEqual(w.values.inside, { system: 10, byHand: 0 }, 'two buttons: a colour and four paddings each, drawn by the system and counted apart');
    assert.equal(w.values.system, 0, 'the product sets none of the system\'s values itself, a paragraph\'s own margin left to the browser');
    assert.equal(w.values.onElement, 1, 'the style attribute\'s background');
  }
  const cmp = compareRunning(res.pages, { components: { button: 3, dialog: 1 }, fromSystem: 6, byHand: 2 });
  assert.deepEqual(cmp.onlyCode, ['dialog']);
  assert.deepEqual(cmp.onlyPage, []);
  assert.equal(cmp.share.code, 75);
  assert.equal(cmp.share.page, 0, 'the product\'s own values are all typed by hand, however many of the system\'s buttons it draws');
  assert.deepEqual(cmp.inside, { system: 20, byHand: 0 });
});

// One small page, read at one width.
const THEME = ':root { --color-primary: #1a73e8; --space-4: 16px; }';
async function readPage(html, { sels, ...opts } = {}) {
  const file = join(tempDir('dse-running-page-'), 'index.html');
  writeFileSync(file, `<!doctype html><html><head><meta charset="utf-8"><style>${THEME} body { margin: 0; }</style></head><body>${html}</body></html>`);
  const res = await readRunning([pathToFileURL(file).href], { sels, values: systemValues(THEME), chromePath: chrome, settleMs: 50, widths: [{ name: 'desktop', w: 1000, h: 800 }], ...opts });
  assert.equal(res.error, undefined);
  assert.equal(res.pages[0].widths[0].error, undefined);
  return { ...res, w: res.pages[0].widths[0], cmp: compareRunning(res.pages) };
}
const handOf = (w) => w.top.map((t) => `${t.prop} ${t.value} ×${t.count}`).sort();
// The product's own part of each page: a colour of the system's and one typed by hand, whatever is drawn beside it.
const OWN = '<p style="margin: 0; color: #1a73e8">One</p><p style="margin: 0; color: #123456">Two</p>';

// The same system twice: written in plain classes, and as web components.
const PLAIN = '<style>.ds-button { color: var(--color-primary); padding: 7px 11px; font-size: 15px; } .ds-button__icon { color: #654321; margin-right: 3px; } .ds-button b { padding: 2px; } .ds-card { padding: 21px; }</style>';
const ELEMENTS = `<script>
  const make = (tag, html) => customElements.define(tag, class extends HTMLElement { connectedCallback() { this.attachShadow({ mode: 'open' }).innerHTML = html; } });
  make('ds-button', '<style>:host { display: inline-block; margin: 3px; } button { color: var(--color-primary); padding: 7px 11px; } i { color: #654321; }</style><button><i>i</i><slot></slot></button>');
  make('ds-card', '<style>:host { display: block; padding: 21px; } ::slotted(h2) { padding: 9px; }</style><slot></slot>');
</script>`;
const SYSTEMS = [
  { name: 'plain classes', head: PLAIN, button: (set = '') => `<button class="ds-button"${set}><span class="ds-button__icon">i</span><b>Buy</b></button>`, card: (x) => `<div class="ds-card">${x}</div>`, sels: selectorsOf(['button', 'card'], { classes: { button: '.ds-button', card: '.ds-card' } }) },
  { name: 'web components', head: ELEMENTS, button: (set = '') => `<ds-button${set}>Buy</ds-button>`, card: (x) => `<ds-card>${x}</ds-card>`, sels: selectorsOf(['Button', 'card'], { classes: { Button: '.button' }, tags: { Button: 'ds-button', card: 'ds-card' } }) },
];

for (const s of SYSTEMS) {
  test(`a system in ${s.name}: what its components draw is counted apart, so using more of them never moves the share`, { skip, timeout: 120000 }, async () => {
    const button = s.sels[0][0];
    for (const times of [1, 10]) {
      const none = await readPage(s.head + s.button().repeat(times), s);
      assert.equal(none.w.components[button], times);
      assert.deepEqual([none.w.values.system, none.w.values.byHand, none.w.top], [0, 0, []], `${times}: the product set nothing`);
      assert.ok(none.w.values.inside.system >= times && none.w.values.inside.byHand >= times, JSON.stringify(none.w.values.inside));
      assert.equal(none.cmp.share.page, null, 'no value of its own, so no share');
      assert.match(runningLines({ product: 'shop', pages: none.pages, code: null, compare: none.cmp }).join('\n'), /no share of its pages \(the product sets no value of its own on these pages, and all they show is drawn by the system's components\)/);
      const some = await readPage(s.head + OWN + s.button().repeat(times), s);
      assert.equal(some.cmp.share.page, 50, `${times}: the product's own two values`);
    }
  });

  test(`a system in ${s.name}: what the product puts inside a component, or sets on it, is still the product's`, { skip, timeout: 120000 }, async () => {
    const { w } = await readPage(`${s.head}<style>.promo { color: #123456; } .shelf > * { margin-top: 13px; }</style>${s.card('<p class="promo" style="margin: 0">Sale</p>')}<div class="shelf">${s.button()}</div>${s.button(' style="margin-left: 17px"')}`, s);
    assert.deepEqual(handOf(w), ['color rgb(18, 52, 86) ×1', 'margin 13px ×1', 'margin 17px ×1']);
    assert.equal(w.values.onElement, 1);
  });
}

test('a class the product adds to a component is the product\'s, but not where components are written in utility classes', { skip, timeout: 120000 }, async () => {
  const page = (css) => `${PLAIN}<style>${css}</style><button class="ds-button wide">Buy</button>`;
  const added = await readPage(page('.ds-button.wide, .wide { margin: 13px; }'), SYSTEMS[0]);
  assert.deepEqual(added.w.top, [], 'a rule of the system\'s for its own variant sets the same value');
  const only = await readPage(page('.wide { margin: 13px; }'), SYSTEMS[0]);
  assert.deepEqual(handOf(only.w), ['margin 13px ×4']);
  const utility = await readPage(page('.ring { --tw-ring: 0; } .wide { margin: 13px; }'), SYSTEMS[0]);
  assert.deepEqual(utility.w.top, []);
});

test('open shadow roots are read, one inside another: the product\'s own values in them, and the system\'s components', { skip, timeout: 120000 }, async () => {
  const { w, cmp } = await readPage(`${ELEMENTS}<script>
    make('shop-row', '<style>p { color: #123456; margin: 0; }</style><p>Row</p><ds-button>Buy</ds-button>');
    make('shop-app', '<style>h1 { color: #1a73e8; margin: 0; font-size: 2em; }</style><h1>Shop</h1><shop-row></shop-row><shop-row></shop-row>');
  </script><shop-app></shop-app>`, { sels: SYSTEMS[1].sels });
  assert.equal(w.components.Button, 2);
  assert.ok(handOf(w).includes('color rgb(18, 52, 86) ×2'), handOf(w).join(' | '));
  assert.equal(w.values.byKind.colour.system, 1);
  assert.equal(cmp.share.page, 33);
});

test('a custom element and the class it draws itself with are one use, and what it is given in its slot keeps its own rules', { skip, timeout: 120000 }, async () => {
  const { w } = await readPage(`${ELEMENTS}<script>make('acme-tag', '<style>.acmeTag { padding: 5px; }</style><span class="acmeTag"><slot></slot></span>');</script><acme-tag>New</acme-tag><ds-card><h2 style="margin: 0">Title</h2></ds-card>`, { sels: selectorsOf(['acme-tag', 'card'], { classes: { 'acme-tag': '.acmeTag' }, tags: { card: 'ds-card' } }) });
  assert.deepEqual(w.components, { 'acme-tag': 1, card: 1 });
  assert.deepEqual(w.top, [], 'the padding a card gives its title is the card\'s');
});

test('a part no name gives away: the mark a framework leaves on it, and a theme\'s class on the page', { skip, timeout: 120000 }, async () => {
  const { w } = await readPage(`<style>.title[_ngcontent-abc-c1] { padding: 5px; } .ds-chip[data-v-1a2b] { padding: 4px; } .label[data-v-1a2b] { padding: 6px; } .promo { padding: 8px; } .dark .ds-chip { color: #654321; }</style><script>document.documentElement.className = 'dark';</script>
    <ds-panel _nghost-abc-c1><b class="title" _ngcontent-abc-c1>Mine</b><b class="promo">Theirs</b></ds-panel><span class="ds-chip" data-v-1a2b><b class="label" data-v-1a2b>Mine</b></span>
    <span class="ds-chip" data-v-1a2b data-v-9f9f><b class="promo" data-v-9f9f>Theirs</b></span><span class="ds-tile" data-v-9f9f><b class="promo" data-v-9f9f>Theirs</b></span>`, { sels: selectorsOf(['ds-panel', 'chip', 'tile'], { classes: { chip: '.ds-chip', tile: '.ds-tile' } }) });
  assert.deepEqual(handOf(w), ['padding 8px ×12']);
});

test('the reading says when it stopped at its limit of elements', { skip, timeout: 120000 }, async () => {
  const say = (r) => runningLines({ product: 'shop', pages: r.pages, code: null, compare: r.cmp }).join('\n');
  const many = await readPage('<i>x</i> '.repeat(5001));
  assert.deepEqual([many.w.elements, many.w.stopped], [5000, 5000]);
  assert.match(say(many), /The reading stopped at 5,000 elements, so what comes after them is in no figure: file:.*\(desktop\)/);
  const whole = await readPage('<i>x</i> '.repeat(5000));
  assert.equal(whole.w.stopped, undefined, 'exactly as many as the limit is a whole reading');
  assert.doesNotMatch(say(whole), /stopped/);
});

test('a page that sends the browser to another site is in no figure, and the rest are', { skip, timeout: 120000 }, async () => {
  const serve = async (answer) => { const s = createServer(answer); await new Promise((r) => s.listen(0, '127.0.0.1', r)); return { at: `http://127.0.0.1:${s.address().port}`, stop: () => new Promise((r) => { s.closeAllConnections?.(); s.close(r); }) }; };
  const html = (res, body) => { res.setHeader('content-type', 'text/html'); res.end(`<!doctype html><meta charset="utf-8"><style>${THEME}</style><body>${body}`); };
  const signIn = await serve((req, res) => html(res, '<p style="margin: 0; color: #ff00ff">Sign in</p>'.repeat(9)));
  const shop = await serve((req, res) => { if (req.url === '/cart') { res.statusCode = 302; res.setHeader('location', `${signIn.at}/start?state=secret`); res.end(); return; } html(res, '<p style="margin: 0; color: #1a73e8">Shop</p>'); });
  try {
    const read = (urls) => readRunning(urls, { values: systemValues(THEME), chromePath: chrome, settleMs: 50, widths: [{ name: 'desktop', w: 1000, h: 800 }] });
    const both = await read([`${shop.at}/`, `${shop.at}/cart`]);
    const compare = compareRunning(both.pages), said = runningLines({ product: 'shop', pages: both.pages, code: null, compare }).join('\n');
    assert.equal(compare.share.page, 100);
    assert.match(said, /Left out of every figure: 1 of 2 pages, which sent the browser elsewhere: http:\S+\/cart \(desktop\)/);
    assert.doesNotMatch(said, /255, 0, 255|secret/, 'nothing of the other page, nor what its address carried');
    const only = await read([`${shop.at}/cart`]);
    assert.equal(compareRunning(only.pages).share.page, null);
  } finally { await shop.stop(); await signIn.stop(); }
});

test('one real page beside one sent elsewhere: the share is the real page\'s, and none when none is left', () => {
  const real = { url: 'https://shop.example.com/', kind: 'live', widths: [{ name: 'desktop', landed: 'https://shop.example.com/', components: { button: 1 }, values: { system: 2, byHand: 0, onElement: 0, inside: { system: 0, byHand: 0 } }, top: [] }] };
  const away = { url: 'https://shop.example.com/cart', kind: 'live', widths: [{ name: 'desktop', landed: 'https://login.example.com/', components: { tabs: 3 }, values: { system: 0, byHand: 18, onElement: 0, inside: { system: 0, byHand: 0 } }, top: [{ kind: 'colour', prop: 'color', value: 'rgb(255, 0, 255)', count: 18, where: 'p' }] }] };
  const code = { components: { tabs: 1 }, fromSystem: 1, byHand: 1 };
  const c = compareRunning([real, away], code);
  assert.deepEqual(c.share, { page: 100, code: 50 });
  assert.deepEqual([c.left, c.of], [[{ url: away.url, widths: ['desktop'] }], 2]);
  assert.deepEqual(c.components.map((x) => [x.name, x.page]), [['button', 1], ['tabs', 0]]);
  const none = compareRunning([away], code), report = { product: 'shop', pages: [away], code, compare: none, unseen: [] };
  assert.equal(none.share.page, null);
  assert.deepEqual([none.onlyPage, none.onlyCode], [[], []], 'no page read, so nothing is said to be missing from it');
  for (const text of [runningLines(report).join('\n'), runningMarkdown(report), planLines(adoptionPlan({ product: 'shop', running: report })).join('\n')]) {
    assert.match(text, /no share of its pages \(no page of the product was read, since each one sent the browser elsewhere or did not open\), 50% of what the code writes/);
    assert.match(text, /1 of 1 page\b/);
    assert.doesNotMatch(text, /255, 0, 255/);
  }
});

test('an address that does not open says so, and nothing else is read', { skip, timeout: 120000 }, async () => {
  const res = await readRunning(['http://127.0.0.1:9/'], { chromePath: chrome, settleMs: 0, widths: [{ name: 'desktop', w: 800, h: 600 }] });
  assert.match(res.pages[0].widths[0].error, /did not open|did not finish/);
});

test('the code\'s figures: components by use, variables of the system, values typed by hand', () => {
  const usesIn = (n, cls, file, text) => (text.match(new RegExp(cls ? cls.slice(1) : `<${n}`, 'g')) ?? []).length;
  const code = codeFigures({
    files: [{ file: 'a.html', text: '<button class="ds-button"></button><div style="color: var(--color-primary)"></div>' }],
    sheets: ['.x { padding: var(--space-4); margin: var(--other); }'],
    names: ['button', 'dialog'], classes: { button: '.ds-button', dialog: '.ds-dialog' },
    tokens: ['--color-primary', '--space-4'],
    census: { files: [{ findings: [{ kind: 'colour' }, { kind: 'spacing' }, { kind: 'z-index' }] }] }, usesIn,
  });
  assert.deepEqual(code, { components: { button: 1 }, fromSystem: 2, byHand: 2 });
  const tagged = codeFigures({ files: [{ file: 'a.html', text: '<acme-button></acme-button><acme-button-group></acme-button-group>' }], names: ['Button', 'Chip'], tags: { Button: 'acme-button', Chip: 'span[acmeChip]' }, usesIn });
  assert.deepEqual(tagged.components, { Button: 1 }, 'one known by another name than its tag, by its tag');
});

const REPORT = {
  product: 'shop',
  pages: [{ url: 'https://shop.example.com/cart', kind: 'live', widths: [
    { name: 'desktop', landed: 'https://login.example.com/', components: { button: 9 }, values: { system: 0, byHand: 90, onElement: 0, inside: { system: 0, byHand: 0 } }, top: [{ kind: 'colour', prop: 'color', value: 'rgb(255, 0, 255)', count: 90, where: 'p' }] }] },
  { url: 'https://shop.example.com/', kind: 'live', widths: [
    { name: 'desktop', landed: 'https://shop.example.com/', components: { button: 4 }, values: { system: 30, byHand: 10, onElement: 2, inside: { system: 40, byHand: 4 } }, top: [{ kind: 'colour', prop: 'color', value: 'rgb(18, 52, 86)', count: 5, where: 'div.promo' }] },
    { name: 'phone', error: 'did not open (net::ERR_NAME_NOT_RESOLVED)' }] }],
  code: { components: { button: 3, tabs: 1 }, fromSystem: 20, byHand: 20 },
  unseen: [],
};
REPORT.compare = compareRunning(REPORT.pages, REPORT.code);

test('the report says both figures, what only one side shows, a live address and a sign-in', () => {
  const text = runningLines(REPORT).join('\n');
  assert.match(text, /the live product\) - a test environment is better/);
  assert.match(text, /desktop: 1 of the system's components \(button ×4\), values: 30 the system's, 10 typed by hand \(2 on the element itself\), and 44 drawn by the system's components, counted apart/);
  assert.match(text, /desktop: left out, since it sent the browser to https:\/\/login\.example\.com\//);
  assert.match(text, /Left out of every figure: 1 of 2 pages/);
  assert.match(text, /phone: did not open/);
  assert.match(text, /From the system: 75% of the values the product sets on its pages, 50% of what the code writes/);
  assert.match(text, /Only in the code: tabs/);
  assert.match(text, /Typed by hand most often: color rgb\(18, 52, 86\) ×5 \(div\.promo\)$/m);
  const md = runningMarkdown(REPORT, { at: '2026-12-13' });
  assert.match(md, /## Measured on its running pages \(2026-12-13\)/);
  assert.match(md, /\| button \| 4 \| 3 \|/);
  assert.match(md, /\| tabs \| 0 \| 1 \|/);
  assert.match(md, /\| desktop \| left out: it sent the browser to https:\/\/login\.example\.com\/ \|/);
  assert.match(md, /Left out of every figure: 1 of 2 pages/);
});

test('--running finds a component by the tag its own file gives it, and the plan repeats the figure', { skip, timeout: budget(120000) }, () => {
  const dir = makeFixture({
    'ds-config.json': '{}', 'src/theme.css': THEME,
    'figma-structure.snapshot.json': JSON.stringify({ components: { Button: {} } }),
    'src/components/Button.js': "export class Button extends HTMLElement { connectedCallback() { this.innerHTML = '<button></button>'; } }\ncustomElements.define('ds-button', Button);\n",
    'shop/index.html': `<!doctype html><meta charset="utf-8"><style>${THEME}</style><body>${ELEMENTS}${OWN}<ds-button>Buy</ds-button></body>`,
  });
  writeFileSync(join(dir, 'ds-config.json'), JSON.stringify({ name: 'Acme', componentFiles: { Button: 'src/components/Button.js' }, pluginDirs: { shop: 'shop' }, products: { shop: { url: pathToFileURL(join(dir, 'shop', 'index.html')).href } } }));
  const run = (flag) => spawnSync(process.execPath, [join(dirname(fileURLToPath(import.meta.url)), '..', 'audit.mjs'), flag, 'shop'], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1', ...(chrome ? { CHROME_PATH: chrome } : {}) }, timeout: budget(100000) });
  const said = run('--running');
  assert.match(said.stdout, /desktop: 1 of the system's components \(Button ×1\)/, said.stdout + said.stderr);
  assert.match(said.stdout, /From the system: 50% of the values the product sets on its pages/);
  assert.doesNotMatch(said.stdout, /Only on the page/, 'the code names it by its tag too');
  assert.match(run('--adoption-plan').stdout, /from the system: 50% of the values the product sets on its pages/);
});

test('the adoption plan carries the running pages\' figures when they were read', () => {
  const plan = adoptionPlan({ product: 'shop', running: { ...REPORT, at: '2026-12-13' } });
  assert.match(planLines(plan).join('\n'), /Measured on its running pages \(--running\), from the system: 75% of the values the product sets on its pages, 50% of what the code writes \(1 of 2 pages left out, sent elsewhere\)/);
  assert.match(planMarkdown(plan), /## Measured on its running pages \(2026-12-13\)/);
  // The figure is worked out from the reading, so one written wrongly before is not repeated.
  assert.equal(adoptionPlan({ product: 'shop', running: { ...REPORT, compare: { ...REPORT.compare, share: { page: 10, code: 50 } } } }).running.compare.share.page, 75);
  // A reading from before the components were counted apart cannot give it: it is asked for again.
  const { inside, ...values } = REPORT.pages[1].widths[0].values;
  const old = adoptionPlan({ product: 'shop', running: { ...REPORT, pages: [{ ...REPORT.pages[1], widths: [{ ...REPORT.pages[1].widths[0], values }] }] } });
  assert.ok(inside && !old.running);
  assert.match(planLines(old).join('\n'), /Not seen: its running pages, last read before .*--running shop again/);
  const without = adoptionPlan({ product: 'shop' });
  assert.doesNotMatch(planLines(without).join('\n'), /running pages/);
  assert.doesNotMatch(planMarkdown(without), /running pages/);
});
