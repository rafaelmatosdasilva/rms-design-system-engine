// What a running product uses of the system (running-product.mjs): its addresses, the system's values by kind, the
// page read in a real Chrome at both widths, and the page and the code side by side.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { addressKind, runningAddresses, systemValues, kindOfToken, readRunning, codeFigures, compareRunning, runningLines, runningMarkdown, landedElsewhere } from '../lib/running-product.mjs';
import { adoptionPlan, planLines, planMarkdown } from '../lib/adoption-plan.mjs';
import { findChrome } from '../lib/cdp.mjs';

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
  const dir = mkdtempSync(join(tmpdir(), 'dse-running-test-'));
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
    assert.equal(w.values.system, 10, 'two buttons: a colour and four paddings each, a paragraph\'s own margin left to the browser');
    assert.equal(w.values.onElement, 1, 'the style attribute\'s background');
  }
  const cmp = compareRunning(res.pages, { components: { button: 3, dialog: 1 }, fromSystem: 6, byHand: 2 });
  assert.deepEqual(cmp.onlyCode, ['dialog']);
  assert.deepEqual(cmp.onlyPage, []);
  assert.equal(cmp.share.code, 75);
  assert.ok(cmp.share.page > 50 && cmp.share.page < 100, String(cmp.share.page));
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
});

const REPORT = {
  product: 'shop',
  pages: [{ url: 'https://shop.example.com/', kind: 'live', widths: [
    { name: 'desktop', landed: 'https://login.example.com/', components: { button: 4 }, values: { system: 30, byHand: 10, onElement: 2 }, top: [{ kind: 'colour', prop: 'color', value: 'rgb(18, 52, 86)', count: 5, where: 'div.promo' }] },
    { name: 'phone', error: 'did not open (net::ERR_NAME_NOT_RESOLVED)' }] }],
  code: { components: { button: 3, tabs: 1 }, fromSystem: 20, byHand: 20 },
  unseen: [],
};
REPORT.compare = compareRunning(REPORT.pages, REPORT.code);

test('the report says both figures, what only one side shows, a live address and a sign-in', () => {
  const text = runningLines(REPORT).join('\n');
  assert.match(text, /the live product\) - a test environment is better/);
  assert.match(text, /desktop: 1 of the system's components \(button ×4\), values: 30 the system's, 10 typed by hand \(2 on the element itself\)/);
  assert.match(text, /sent the browser to https:\/\/login\.example\.com\//);
  assert.match(text, /phone: did not open/);
  assert.match(text, /From the system: 75% of what the page shows, 50% of what the code writes/);
  assert.match(text, /Only in the code: tabs/);
  assert.match(text, /Typed by hand most often: color rgb\(18, 52, 86\) ×5 \(div\.promo\)/);
  const md = runningMarkdown(REPORT, { at: '2026-12-13' });
  assert.match(md, /## Measured on its running pages \(2026-12-13\)/);
  assert.match(md, /\| button \| 4 \| 3 \|/);
  assert.match(md, /\| tabs \| 0 \| 1 \|/);
});

test('the adoption plan carries the running pages\' figures when they were read', () => {
  const plan = adoptionPlan({ product: 'shop', running: { ...REPORT, at: '2026-12-13' } });
  assert.match(planLines(plan).join('\n'), /Measured on its running pages \(--running\): 75% of what the page shows comes from the system, 50% of what the code writes/);
  assert.match(planMarkdown(plan), /## Measured on its running pages \(2026-12-13\)/);
  const without = adoptionPlan({ product: 'shop' });
  assert.doesNotMatch(planLines(without).join('\n'), /running pages/);
  assert.doesNotMatch(planMarkdown(without), /running pages/);
});
