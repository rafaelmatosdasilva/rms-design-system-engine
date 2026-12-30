// The code a Playground shows is read as its framework reads it, drawn again by that framework, and held to the preview
// (playground-drawn.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { READERS, codeCase, codeCases, literal, drawnLines, drawnLine } from '../lib/playground-drawn.mjs';
import { findChrome, launchChrome, connectCDP, openPage } from '../lib/cdp.mjs';
import { budget } from './helpers.mjs';

const CHROME = findChrome({ playwright: true });

test('a literal is read as code writes it, and anything else is refused', () => {
  assert.deepEqual(literal("[{ label: 'It\\'s', selected: true, n: -1.5 }, null]"), [{ label: "It's", selected: true, n: -1.5 }, null]);
  assert.throws(() => literal('…'));
  assert.throws(() => literal('alert(1)'));
});

test('each framework reads its own tag: a bare name, a bound value, and what goes in a slot', () => {
  assert.deepEqual(codeCase('<Chip size="l" selected count={2} icon={<svg className="i"><use href="#a" /></svg>} />', 'jsx'),
    { tag: 'Chip', props: { size: 'l', selected: true, count: 2 }, attrs: {}, slots: { icon: '<svg class="i"><use href="#a"></use></svg>' } });
  assert.deepEqual(codeCase('<Chip size="l" selected :count="2">\n  <template #icon>\n    <b>x</b>\n  </template>\n</Chip>', 'vue'),
    { tag: 'Chip', props: { count: 2 }, attrs: { size: 'l', selected: '' }, slots: { icon: '<b>x</b>' } });
  assert.deepEqual(codeCase('<acme-chip size="l" [selected]="true">Words</acme-chip>', 'angular'),
    { tag: 'acme-chip', props: { selected: true }, attrs: { size: 'l' }, slots: { default: 'Words' } });
  assert.deepEqual(codeCase("<acme-chip .tabs=${[{ label: 'A > B' }]}><span slot=\"icon\">x</span></acme-chip>", 'lit'),
    { tag: 'acme-chip', props: { tabs: [{ label: 'A > B' }] }, attrs: {}, slots: { icon: '<span>x</span>' } });
  assert.deepEqual(codeCase('<acme-chip>\n  <span mark><b>x</b></span>\n  Words\n</acme-chip>', 'angular').slots, { mark: '<span><b>x</b></span>', default: 'Words' });
  assert.equal(codeCase('<Chip title="Say &quot;hi&quot;" />', 'jsx').props.title, 'Say "hi"');
});

test('a bare name in an Angular tag is the empty string Angular gives it, never true', () => {
  assert.deepEqual(codeCase('<acme-chip selected></acme-chip>', 'angular').attrs, { selected: '' });
});

test('a tag that leaves a value for the product to give is said as not drawn, never as a fault', () => {
  const r = codeCases([{ label: 'as it opens', code: '<Chip icon={…} />' }, { label: 'size l', code: '<Chip size="l" />' }], 'jsx');
  assert.deepEqual([r.cases.length, r.unread[0].why], [1, 'it leaves a value for the product to give']);
  assert.equal(codeCase('<Chip', 'jsx').why != null, true);
  // One it was drawn without is passed over, one it was drawn with that no code can say is the example's to give.
  assert.deepEqual(codeCase('<Chip style={…} size="l">{…}</Chip>', 'jsx', ['icon']).props, { size: 'l' });
  assert.deepEqual(codeCase('<Chip style={…} size="l">{…}</Chip>', 'jsx', ['icon']).passed, ['style']);
  assert.deepEqual(codeCase('<Chip icon={…} size="l" />', 'jsx', ['icon']).holes, ['icon']);
});

test('what each check read is said, and what it could not', () => {
  const p = { name: 'chip', by: 'markup', options: 2, asked: 1, pairs: 0, asHtml: 3, codes: [], findings: [] };
  const lines = drawnLines([p, { ...p, name: 'gone', by: 'none', options: 0, asked: 0, asHtml: 0 }, { ...p, name: 'tab', asHtml: 0, syntax: 'jsx' }], { unread: 2, drawn: { components: 0, codes: 0, unread: [], why: null } }).join('\n');
  assert.match(lines, /1 component with no markup in the code, so not read \(gone\)\. 2 components not read in the time this step has\./);
  assert.match(lines, /1 component as HTML on the page\./);
  assert.match(lines, /the code of 1 component not drawn again: its own build did not draw it\./);
  assert.match(drawnLine({ kind: 'pair-not-as-drawn', control: 'a + b', was: '<b>', now: '<i>' }), /it drew <b>, and the preview has <i>/);
});

test('two drawings alike but for a size a script measured, a made-up address or a place, read the same, and one of another look does not', { skip: CHROME && typeof WebSocket !== 'undefined' ? false : 'no Chrome', timeout: budget(120000) }, async () => {
  const browser = await launchChrome(CHROME, { tmpPrefix: 'dse-drawn-' });
  try {
    const { send } = await connectCDP(browser.wsUrl);
    const { sessionId } = await openPage(send, 'about:blank');
    const pairs = [
      ['<div class="shelf" style="--shelf-top: 12px; --shelf-tone: red"><b>One</b></div>', '<div class="shelf" style="--shelf-top: -40.5px; --shelf-tone: red"><b>One</b></div>'],
      ['<p><u class="menu" style="left: 0px; top: 0px; transform: translate(7px, 900px)">Menu</u></p>', '<p><u class="menu" style="left: 0px; top: 0px; transform: translate(7px, 40px)">Menu</u></p>'],
      ['<nav><a href="#main">Skip</a></nav>', '<nav><a href="#main-sg12">Skip</a></nav>'],
      ['<nav><a href="#main">Skip</a></nav>', '<nav><a href="#main-sg12-sg40">Skip</a></nav>'],
      ['<p><i style="position: fixed; left: 4px">Tip</i></p>', '<p><i style="position: fixed; left: 90px">Tip</i></p>'],
      ['<div shelfkind="">One</div>', '<div>One</div>'],
      ['<div role="">One</div>', '<div>One</div>'],
      ['<p><span class="tip tip--auto-align tip--top-start">One</span></p>', '<p><span class="tip tip--auto-align tip--bottom">One</span></p>'],
      ['<p><i class="tip-caret tip--auto-align" style="left: 0px; top: -4px">Tip</i></p>', '<p><i class="tip-caret tip--auto-align" style="left: 0px; bottom: -4px">Tip</i></p>'],
      ['<p><b style="min-height: calc(var(--pg-stage-h, 360px) - 2px)">One</b></p>', '<p><b>One</b></p>'],
      ['<div style="flex-grow: 0">One</div>', '<div>One</div>'],
      ['<p><i class="tip-caret" style="top: -4px">Tip</i></p>', '<p><i class="tip-caret" style="bottom: -4px">Tip</i></p>'],
      ['<p><span role="alert" class="tp-hidden">2 left</span></p>', '<p><span role="alert" class="tp-hidden"></span></p>'],
      ['<p><span role="alert" class="tp-note">2 left</span></p>', '<p><span role="alert" class="tp-note"></span></p>'],
      ['<p><span class="tip tip--top">One</span></p>', '<p><span class="tip tip--bottom">One</span></p>'],
      ['<div style="--shelf-tone: red">One</div>', '<div style="--shelf-tone: blue">One</div>'],
      ['<div data-dse-handed="--shelf-room" style="--shelf-room: 4rem">One</div>', '<div>One</div>'],
      ['<div data-dse-handed="--shelf-room" style="--shelf-room: 4rem; --shelf-tone: red">One</div>', '<div>One</div>'],
      ['<div style="height: auto">One</div>', '<div>One</div>'],
      ['<div style="height: 40px">One</div>', '<div>One</div>'],
    ];
    const expression = `(() => {${READERS}
      return JSON.stringify(${JSON.stringify(pairs)}.map((two) => new Set(two.map((h) => words(parsed(h)).join(''))).size === 1)); })()`;
    const r = await send('Runtime.evaluate', { expression, returnByValue: true }, sessionId);
    assert.deepEqual(JSON.parse(r.result?.value ?? 'null'), [true, true, true, true, true, true, true, true, true, true, true, false, true, false, false, false, true, false, true, false], r.exceptionDetails?.exception?.description ?? r.result?.value);
  } finally { browser.kill(); }
});

test('what a tag leaves for the product is told apart: what the example gave, and what nobody did', () => {
  const r = codeCase('<Card size="l" icon={…} rows={…}>{…}</Card>', 'jsx', ['icon', 'children']);
  assert.deepEqual([r.props, r.holes, r.passed], [{ size: 'l' }, ['icon', 'children'], ['rows']]);
  const l = codeCase('<my-card size="l"><i slot="mark">a</i>…</my-card>', 'lit', ['children']);
  assert.deepEqual([l.holes, l.slots], [['children'], { mark: '<i>a</i>' }]);
  assert.equal(codeCase('<Card>{…}</Card>', 'jsx', []).holes, undefined, 'one drawn with nothing inside is drawn so');
});
