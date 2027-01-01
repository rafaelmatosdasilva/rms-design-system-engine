// What the accessibility check says of components drawn from their own code alone, with no Figma file and no contract to
// name them: each finding names its component, and what is right (words in a slot, a dark theme's page, a variant for a
// dark surface, a calendar's days, an accordion) is not reported, beside the same thing done wrong, which still is.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { makeFixture, budget } from './helpers.mjs';
import { findChrome, launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED } from '../lib/cdp.mjs';
import { settledInModal, steadyDesc, a11yFindingRecord, SET_ALONE, axeFindings } from '../lib/a11y-check.mjs';
import { inkBeside, inverseBeside } from '../lib/theme-page.mjs';
import { codeGrammarOf } from '../lib/code-grammar.mjs';
import { preferenceStyles, listSamples } from '../lib/vue-harness.mjs';
import { nameColour, madeForDark, onPageSurface } from '../lib/contrast-swaps.mjs';
import { elementOf } from '../lib/class-components.mjs';
import { nextStep } from '../lib/next-step.mjs';
import { unknownFlagLines } from '../lib/known-flags.mjs';
import { inCode } from '../lib/markup-blocks.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const CHROME = findChrome({ playwright: true });
const SKIP_ALONE = !CHROME || typeof WebSocket === 'undefined' ? 'no Chrome available' : false;
const skip = CHROME && typeof WebSocket !== 'undefined' ? false : 'no Chrome available';
const page = (body, css = '') => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Parts</title><style>body{background:#fff;color:#111;font:16px sans-serif}button{min-width:48px;min-height:48px}${css}</style></head><body>${body}</body></html>`;
const run = (dir, file) => new Promise((done, fail) => {
  execFile(process.execPath, [join(ENGINE, 'lib', 'a11y-check.mjs'), '--url', pathToFileURL(join(dir, file)).href, '--json', '--no-axe'], { cwd: dir, encoding: 'utf8', timeout: budget(240000), maxBuffer: 1 << 26, env: { ...process.env, CHROME_PATH: CHROME ?? '' } },
    (e, out, err) => {
      const at = out.indexOf('{');
      if (at < 0) return fail(new Error(`no report: ${out}${err}`));
      const { issues, notRead } = JSON.parse(out.slice(at));
      // A page the check says it could not read is neither right nor wrong: with no issue on it, it would pass as right.
      if (notRead?.length) return fail(new Error(`${file} was not read whole: ${notRead.join(' | ')}\n${err}`));
      done(issues);
    });
});
const all = (issues) => JSON.stringify(issues.map((i) => [i.issue, i.selector, i.text, i.contrast, i.theme]));
const of = (issues, kind) => issues.filter((i) => i.issue === kind).map((i) => i.selector);
// A component as the engine's own page of examples draws it: a section each, a case an example.
const example = (name, ...cases) => `<section data-dse-component="${name}">${cases.map(([label, html]) => `<div class="dse-case" data-dse-case="${label}">${html}</div>`).join('')}</section>`;

test('words in a slot are read in the colour the component gives them, on what it paints', { skip, timeout: budget(300000) }, async () => {
  const define = (ink) => `<script>customElements.define('acme-key', class extends HTMLElement { connectedCallback() { this.attachShadow({ mode: 'open' }).innerHTML = '<style>:host{display:contents}button{background:#123;color:${ink};border:0}</style><button><slot></slot></button>'; } });</script>`;
  const dir = makeFixture({ 'good.html': page(`<acme-key>Send it</acme-key>${define('#fff')}`), 'bad.html': page(`<acme-key>Send it</acme-key>${define('#345')}`) });
  const [good, bad] = await Promise.all([run(dir, 'good.html'), run(dir, 'bad.html')]);
  assert.deepEqual(of(good, 'contrast'), [], all(good));
  assert.ok(bad.some((i) => i.issue === 'contrast' && /Send it/.test(i.text)), all(bad));
});

test('a picture laid over the window by one example is behind no other example\'s words', { skip, timeout: budget(300000) }, async () => {
  const photo = '<canvas style="position:fixed;inset:0;width:100%;height:100%;pointer-events:none"></canvas>';
  const dir = makeFixture({ 'p.html': page(`<main id="dse-harness">${example('acme-note', ['default', '<p style="color:#ccc">Faint words</p>'])}${example('acme-snow', ['default', photo])}</main>`) });
  const f = (await run(dir, 'p.html')).filter((i) => i.issue === 'contrast');
  assert.deepEqual(f.map((i) => [i.text, i.from ?? null]), [['Faint words', null]], 'read against its own page, not from the pixels');
});

test('a dark theme and a variant for a dark surface each stand on the system\'s own surface', { skip, timeout: budget(300000) }, async () => {
  const css = `:root{--acme-color-background-default:#fff;--acme-color-content-default:#111;--acme-color-background-knockout:#111;--acme-color-content-knockout:#fff}
    .night{--acme-color-background-default:#101010;--acme-color-content-default:#eee;--acme-color-background-knockout:#eee;--acme-color-content-knockout:#101010}
    .word{color:var(--acme-color-content-default)}.word--inverted{color:var(--acme-color-background-default)}`;
  const html = (extra = '') => page(`<main id="dse-harness">${example('acme-word', ['default', '<p class="word">Plain</p>'], ['inverted=true', '<p class="word word--inverted">Turned</p><p>As the page around it says</p>'])}${extra}</main>`, css);
  const config = JSON.stringify({ figma: { modes: [{ name: 'Day', snapshotKey: 'day', cssSelector: 'root' }, { name: 'Night', snapshotKey: 'night', cssSelector: 'class:night' }] } });
  const dir = makeFixture({ 'good.html': html(), 'bad.html': html(example('acme-low', ['inverted=true', '<p style="color:#333">Lost</p>'])), 'ds-config.json': config });
  const [good, bad] = await Promise.all([run(dir, 'good.html'), run(dir, 'bad.html')]);
  assert.deepEqual(of(good, 'contrast'), [], all(good));
  assert.ok(bad.some((i) => i.issue === 'contrast' && i.text === 'Lost' && i.theme === 'Day'), all(bad));
});

test('small controls of two examples at one place are no neighbours; two of one example are; a picture that did not load has no size', { skip, timeout: budget(300000) }, async () => {
  const key = (left) => `<button aria-label="Close" style="position:fixed;top:0;left:${left}px;width:14px;height:14px;min-width:0;min-height:0;padding:0;border:0"></button>`;
  const dir = makeFixture({ 'p.html': page(`<main id="dse-harness" style="padding-top:60px">${example('acme-sheet', ['side=left', key(300)], ['side=right', key(300)])}${example('acme-pair', ['default', key(500) + key(516)])}${example('acme-shot', ['default', '<a href="#a" style="display:block"><img alt="Shot" src="gone.png"></a><a href="#b" style="display:block"><img alt="Shot" src="gone.png"></a>'])}</main>`) });
  const f = (await run(dir, 'p.html')).filter((i) => i.issue === 'target');
  assert.deepEqual(f.map((i) => i.size), ['14×14', '14×14'], all(await run(dir, 'p.html')));
});

test('a ring outside a control at the top of its shadow root is read on what surrounds the component', { skip, timeout: budget(300000) }, async () => {
  const define = (ring) => `<script>customElements.define('acme-knob', class extends HTMLElement { connectedCallback() { this.attachShadow({ mode: 'open' }).innerHTML = '<style>button{background:#db7900;color:#000;border:0;width:90px;height:48px}button:focus{outline:3px solid ${ring};outline-offset:4px}</style><button>Send</button>'; } });</script>`;
  const at = (ring) => page(`<main style="background:#110000;padding:40px"><acme-knob></acme-knob></main>${define(ring)}`);
  const dir = makeFixture({ 'good.html': at('#f6f5de'), 'bad.html': at('#221100') });
  const [good, bad] = await Promise.all([run(dir, 'good.html'), run(dir, 'bad.html')]);
  assert.deepEqual(of(good, 'focuscontrast'), [], all(good));
  assert.equal(of(bad, 'focuscontrast').length, 1, all(bad));
});

const DAYS = (stop) => `<table role="grid" aria-label="May"><tr>${[1, 2, 3].map((d) => `<td><button tabindex="${d === stop ? 0 : -1}">${d} May</button></td>`).join('')}</tr></table>`;
test('a calendar\'s days share one Tab stop, and a dialog a script moves the focus to is no control', { skip, timeout: budget(300000) }, async () => {
  const dir = makeFixture({ 'good.html': page(`${DAYS(2)}<main tabindex="-1"><p>Words</p></main>`), 'bad.html': page(DAYS(0)) });
  const [good, bad] = await Promise.all([run(dir, 'good.html'), run(dir, 'bad.html')]);
  assert.deepEqual(of(good, 'keyboard'), [], all(good));
  assert.ok(of(bad, 'keyboard').length, 'no day takes the focus: none can be reached');
});

test('a part that opens in its place owes nothing to Escape; one laid over the page does', { skip, timeout: budget(300000) }, async () => {
  const part = (over) => `<button id="b" aria-expanded="false" aria-controls="p">More</button><div id="p" hidden style="${over ? 'position:absolute;top:80px;background:#fff' : ''}"><button>Inside</button></div>
    <script>b.onclick = () => { p.hidden = !p.hidden; b.setAttribute('aria-expanded', String(!p.hidden)); };</script>`;
  const dir = makeFixture({ 'place.html': page(part(false)), 'over.html': page(part(true)) });
  const [place, over] = await Promise.all([run(dir, 'place.html'), run(dir, 'over.html')]);
  assert.deepEqual(of(place, 'escape'), [], all(place));
  assert.equal(of(over, 'escape').length, 1, all(over));
});

test('a name one example leaves out and another gives is the example\'s, not the component\'s', { skip, timeout: budget(300000) }, async () => {
  const field = (label) => `<label for="f${label}">${label}</label><input id="f${label}">`;
  const page1 = (...cases) => page(`<main id="dse-harness">${example('acme-field', ...cases)}</main>`);
  const dir = makeFixture({ 'some.html': page1(['default', field('')], ['label=Town', field('Town')]), 'emptied.html': page1(['default', field('Town')], ['label=""', '<label for="g"></label><input id="g">'].map((x) => x.replaceAll('label=""', 'label=&quot;&quot;'))), 'lost.html': page1(['default', field('Town')], ['wide=true', '<label for="g"></label><input id="g">']), 'none.html': page1(['default', field('')], ['wide=true', '<label for="g"></label><input id="g">']) });
  const [some, none, emptied, lost] = await Promise.all(['some.html', 'none.html', 'emptied.html', 'lost.html'].map((f) => run(dir, f)));
  assert.deepEqual(of(some, 'name'), [], all(some));
  assert.ok(of(none, 'name').length, all(none));
  assert.deepEqual(of(emptied, 'name'), [], all(emptied));
  assert.ok(of(lost, 'name').length, 'a variant that loses the name its component has is still said');
});

test('a colour is named by the token at rest and for every part, before one of a state or of another part', () => {
  const tokens = { '--acme-button-ghost-content-active': '#111111', '--acme-content-default-hover': '#111111', '--acme-content-default': '#111111' };
  assert.equal(nameColour('rgb(17, 17, 17)', tokens).token, '--acme-content-default');
  assert.equal(nameColour('rgb(17, 17, 17)', { '--acme-chart-label': '#111', '--acme-theme-color-content-default': '#111' }).token, '--acme-theme-color-content-default', 'a colour by its name, before a part that holds the same one');
});

test('a focus ring that fails by another pair in another mode is a finding a pair, each with its own score and modes', async () => {
  const { byPair } = await import('../lib/a11y-check.mjs');
  const p = (mode, ratio, fg, bg) => ({ mode, ratio, threshold: 3, fg, bg });
  const one = { kind: 'focuscontrast', desc: 'button in acme-field', modes: ['Day', 'Dusk', 'Night'], ratio: 1.4, fg: 'black', bg: 'ink', pairs: [p('Day', 1.4, 'black', 'ink'), p('Dusk', 1.02, 'black2', 'ink2'), p('Night', 1.11, 'grey', 'page')] };
  const plain = { kind: 'focus', desc: 'input', modes: ['Day'] };
  const named = { Day: [['edge', 'ring'], ['dark']], Dusk: [['ring'], ['dark', 'ink']], Night: [['ring'], ['page']] };
  const more = byPair([one, plain], (f, x) => named[x.mode]);
  assert.deepEqual([one.fgToken, one.bgToken, more[0].bgToken], ['ring', 'dark', 'page'], 'named by the token both modes share');
  assert.deepEqual([one.modes, one.ratio, one.fg, one.pairs], [['Dusk', 'Day'], 1.02, 'black2', undefined]);
  assert.deepEqual(more.map((f) => [f.modes, f.ratio, f.fg, f.desc]), [[['Night'], 1.11, 'grey', 'button in acme-field']]);
  assert.deepEqual(plain, { kind: 'focus', desc: 'input', modes: ['Day'] });
});

test('words made for a dark surface are judged where a component holds them, never one that has a background of its own', () => {
  const tokens = { '--acme-color-background-default': '#ffffff', '--acme-color-content-default': '#111111', '--acme-color-background-knockout': '#111111', '--acme-color-content-knockout': '#ffffff' };
  const lost = { fg: 'rgb(255, 255, 255)', bg: 'rgb(255, 255, 255)' };
  const item = '.item{background:none;color:var(--acme-header-ink, var(--acme-color-content-knockout))}';
  assert.equal(madeForDark(lost, item, tokens), true);
  assert.equal(madeForDark(lost, '.pill{background:var(--acme-gone);color:var(--acme-color-content-knockout)}', tokens), false, 'its own background is what went missing');
  assert.equal(madeForDark(lost, '.pill{color:var(--acme-color-content-knockout)}', tokens), false);
  assert.equal(madeForDark({ ...lost, bg: 'rgb(200, 200, 200)' }, item, tokens), false, 'on a surface of its own it is judged');
  assert.equal(madeForDark(lost, item, {}), false);
  assert.equal(onPageSurface('rgb(255, 255, 255)', tokens), true, 'its ring on the page is not judged either');
  assert.equal(onPageSurface('rgb(17, 17, 17)', tokens), false);
});

test('what is behind an element is named by a background, never by the text colour its styles also use', () => {
  const tokens = { '--acme-color-content-default': '#111111', '--acme-color-background-knockout': '#111111' };
  assert.equal(nameColour('rgb(17, 17, 17)', tokens, 'ground', new Set(['--acme-color-content-default'])).token, '--acme-color-background-knockout');
  assert.equal(nameColour('rgb(17, 17, 17)', tokens, 'text', new Set(['--acme-color-background-knockout'])).token, '--acme-color-content-default');
});

test('a made-up id is taken out of a finding, a written one is kept', () => {
  assert.equal(steadyDesc('input#g-LpvObrorJzgWQkGHJF4 in acme-field'), 'input in acme-field');
  assert.equal(steadyDesc('textarea#qCavSA-lkFlLoZWnZawWB'), 'textarea');
  assert.equal(steadyDesc('textarea#liFBLUldgjkmdFesF-DBP'), 'textarea');
  for (const kept of ['nav#primaryNavigationToggle', 'div#mainHTMLContentAreaForPDF', 'div#mainNavToggleBtn', 'p#section-heading-12']) assert.equal(steadyDesc(kept), kept);
});

test('with no Figma file, no task is sent to it', () => {
  const words = (figma) => a11yFindingRecord('contrast', { desc: 'p' }, { figma }).tasks.map((t) => t.todo).join(' ');
  assert.match(words(true), /in Figma/);
  assert.doesNotMatch(words(false), /Figma/);
  assert.deepEqual(a11yFindingRecord('contrast', { desc: 'p' }, { figma: false }).tasks.map((t) => [t.who, t.steps]), [['code', 1]], 'both steps are one task in the code');
});

test('the text colour and the dark surface beside a page\'s are named as the system names them', () => {
  assert.ok(inkBeside('--acme-color-background-default').includes('--acme-color-content-default'));
  assert.ok(inkBeside('--surface-page').includes('--text-default'));
  assert.ok(inverseBeside('--acme-color-background-default').includes('--acme-color-background-knockout'));
});

test('a variable nothing defines is named on its component; one with a fallback, or set by a script, is not', () => {
  const lit = (name, css, more = '') => ({ name, file: `src/${name}.js`, text: `${more}\nexport class X {}`, styles: [{ file: `src/${name}.css`, text: css }] });
  const components = [
    lit('chip', '.chip { color: var(--acme-ink); border-color: var(--acme-lost); }'),
    lit('tag', '.tag { color: var(--acme-gone, red); background: var(--acme-paper); } /* var(--acme-comment) */'),
    lit('bar', '.bar { width: var(--bar-at); }', "el.style.setProperty('--bar-at', '3px');"),
  ];
  const rule = (themeVars, answers = {}) => codeGrammarOf({ components, themeVars }, { answers }).code.rules.find((r) => r.id === 'code-token-exists');
  const r = rule(['--acme-ink', '--acme-paper']);
  assert.deepEqual(r.toFix.map((x) => [x.component, x.value]), [['chip', 'var(--acme-lost)']]);
  assert.equal(r.status, 'fix');
  assert.equal(rule([]), undefined, 'no token read: nothing to hold a name against');
  assert.equal(rule(['--acme-ink'], { 'code-token-exists': false }), undefined, 'the team said no');
});

test('the element a class is registered as, in its own file', () => {
  assert.equal(elementOf('a.js', "class A extends HTMLElement {}\ncustomElements.define('acme-tile', A);"), 'acme-tile');
});

test('a list inside a list\'s item is filled as a list', () => {
  const fill = listSamples('html`${this.groups.map((group) => html`<b>${group.label}</b>${group.options.map((o) => html`<i>${o.name}</i>`)}`)}`', ['groups']);
  assert.ok(Array.isArray(fill.groups?.[0]?.options), JSON.stringify(fill));
});

test('a base stylesheet that answers the person\'s preferences is loaded beside the theme', () => {
  const dir = makeFixture({ 'packages/tokens/package.json': '{"name":"acme-tokens"}', 'packages/tokens/css/tokens.css': ':root{--acme-duration:200ms}', 'packages/tokens/css/base.css': '@media (prefers-reduced-motion: reduce){:root{--acme-duration:0s}}', 'packages/tokens/css/other.css': '.x{color:red}' });
  const got = preferenceStyles(dir, ['packages/tokens/css/tokens.css']).map((f) => String(f).replace(/\\/g, '/'));
  assert.ok(got.some((f) => f.endsWith('css/base.css')), got.join());
  assert.ok(!got.some((f) => f.endsWith('other.css')), got.join());
});

test('an item drawn without its set, and a set given only words, are not blamed for it; a real one still is', { skip: SKIP_ALONE, timeout: budget(60000) }, async () => {
  const browser = await launchChrome(CHROME, { tmpPrefix: 'set-alone-' });
  try {
    const { send } = await connectCDP(browser.wsUrl);
    const { sessionId } = await openPage(send, 'about:blank');
    const r = await send('Runtime.evaluate', { returnByValue: true, expression: `(() => {
      const alone = ${SET_ALONE};
      document.body.innerHTML = '<div class="dse-case"><acme-row role="listitem">Row</acme-row></div><div class="dse-case"><acme-rows>Rows</acme-rows></div><div class="dse-case"><acme-wrong><p>One</p></acme-wrong></div><acme-page role="listitem">Loose</acme-page>';
      const root = (s, html) => { const e = document.querySelector(s); e.attachShadow({ mode: 'open' }).innerHTML = html; return e.shadowRoot; };
      const list = root('acme-rows', '<div role="list"><slot></slot></div><i role="listitem"></i><ul role="list" class="own"><b>x</b></ul>');
      const wrong = root('acme-wrong', '<div role="list"><slot></slot></div>');
      return [
        alone('aria-required-parent', document.querySelector('acme-row')), alone('aria-required-children', list.querySelector('[role=list]')),
        alone('aria-required-parent', list.querySelector('i')), alone('aria-required-children', list.querySelector('.own')),
        alone('aria-required-children', wrong.querySelector('[role=list]')), alone('aria-required-parent', document.querySelector('acme-page')),
        alone('color-contrast', document.querySelector('acme-row')),
        alone('landmark-unique', document.querySelector('acme-row')), alone('landmark-unique', document.querySelector('acme-page')),
      ];
    })()` }, sessionId);
    assert.ok(!r.exceptionDetails, r.exceptionDetails?.exception?.description);
    assert.deepEqual(r.result.value, [true, true, false, false, false, false, false, true, false]);
  } finally { browser.kill(); }
});

test('an item handed on to a method is filled with what that method reads, its lists and its kinds too', () => {
  const src = [
    'renderRow(g, r) { switch (r.kind) { case "slide": return html`${r.low}`; case "pick": return this.renderPick(g, r); } }',
    'renderPick(g, r) { const o = r.choices.map((e) => ({ label: e.label })); return html`${r.hint}`; }',
    'renderGroup(g) { return html`<h3>${g.title}</h3>${g.rows.map((e) => this.renderRow(g.id, e))}`; }',
    'render() { return html`${this.groups.map((e) => this.renderGroup(e))}`; }',
  ].join('\n');
  const { groups } = listSamples(src, ['groups']);
  assert.equal(groups.length, 3);
  assert.deepEqual(Object.keys(groups[0]).sort(), ['id', 'rows', 'title']);
  assert.deepEqual(groups[0].rows.map((r) => r.kind), ['slide', 'pick', 'slide']);
  assert.deepEqual(Object.keys(groups[0].rows[1]).sort(), ['choices', 'hint', 'kind', 'low']);
  assert.ok(groups[0].rows[1].choices.every((c) => typeof c.label === 'string'));
});

test('a list the code goes through before it draws it is filled too', () => {
  const src = 'render() { const e = (this.entries ?? []).filter((l) => l && typeof l.label == "string"); return html`${e.map((l) => html`<li>${l.label}</li>`)}`; }';
  assert.deepEqual(listSamples(src, ['entries']).entries.map((x) => typeof x.label), ['string', 'string', 'string']);
});

test('with no Figma file, blockers in the code are the next step, never nothing to do', () => {
  assert.match(nextStep({ noFigma: true, a11y: 9, a11yBlockers: 2 }), /^NEXT: tell the user the 2 accessibility blockers found in the code/);
  assert.match(nextStep({ noFigma: true, a11y: 9, a11yBlockers: 0 }), /^NEXT: nothing to do in the code/);
});

test('an option the engine does not have is said, with the one it may stand for; its own never are', () => {
  assert.deepEqual(unknownFlagLines(['--control-center', '--component', 'card', '--json', '--help']), []);
  const [line] = unknownFlagLines(['--control-centre']);
  assert.match(line, /--control-centre is not an option of the engine.*Did you mean --control-center\?/);
  assert.match(unknownFlagLines(['--paint-it-green=now'])[0], /--paint-it-green is not an option/);
});

test('--help prints the commands and checks nothing, in a folder with a system or with none', async () => {
  const dir = makeFixture({ 'ds-config.json': '{}', 'src/chip.css': '.chip{color:red}' }), empty = makeFixture({});
  for (const [cwd, flag] of [[dir, '--help'], [empty, '--help'], [dir, '-h']]) {
    const [code, out] = await new Promise((done) => execFile(process.execPath, [join(ENGINE, 'audit.mjs'), flag], { cwd, encoding: 'utf8', timeout: budget(60000) }, (e, o, err) => done([e?.code ?? 0, o + err])));
    assert.equal(code, 0, out);
    assert.match(out, /--component ButtonPrimary\n +one component/);
    assert.doesNotMatch(out, /PARITY AUDIT|first-time setup\n─|not an option/);
  }
  assert.deepEqual(readdirSync(empty), []);
});

test('an id made up when the component is drawn is left out of axe-core\'s rows, and matches the engine\'s own finding', () => {
  const v = [{ id: 'aria-required-attr', nodes: [{ target: 'acme-box input#oUJDJU9Cotci2fswQ9EdF', desc: 'input#oUJDJU9Cotci2fswQ9EdF.acme-box__input in acme-box' }] }];
  assert.deepEqual(axeFindings(v, [])[0].elements, ['input.acme-box__input in acme-box']);
  assert.deepEqual(axeFindings(v, [{ kind: 'aria', desc: 'input#qQxJU9Cotci2fswQ9Edz.acme-box__input in acme-box' }]), []);
});

// axe-core names a part by its path: the host, then the part inside it, or the part alone when it is in no shadow root.
// Two components draw a part of the same class, so looked up the wrong way the fault goes to the first. axe-core itself is
// a stand-in here that names one of each, so the test needs no download and no rule of axe-core's to fail.
test('a part axe-core names is looked up in the component it is in, not in the first that has one like it', { skip, timeout: budget(300000) }, async () => {
  const draws = (tag, shadow) => `class ${tag.replace(/(^|-)(\w)/g, (_, d, c) => c.toUpperCase())} extends HTMLElement {\n  connectedCallback() { ${shadow ? "this.attachShadow({ mode: 'open' })" : 'this'}.innerHTML = \`<p class="note">Words</p>\`; }\n}\ncustomElements.define('${tag}', ${tag.replace(/(^|-)(\w)/g, (_, d, c) => c.toUpperCase())});\n`;
  const files = { 'src/acme-first.js': draws('acme-first', true), 'src/acme-second.js': draws('acme-second', true), 'src/acme-third.js': draws('acme-third', false) };
  const found = [{ id: 'acme-inside', target: [['acme-second', '.note']] }, { id: 'acme-beside', target: ['.note'] }];
  const axe = `window.axe = { run: () => Promise.resolve({ violations: ${inCode(found.map((f) => ({ id: f.id, help: f.id, description: f.id, impact: 'serious', helpUrl: '', tags: ['wcag111'], nodes: [{ target: f.target, failureSummary: 'Fix it' }] })))} }) };\n// axe.run\n//${'-'.repeat(100001)}\n`;
  const dir = makeFixture({ ...files, 'axe.js': axe, 'package.json': { name: 'acme-tiles' }, 'ds-config.json': { a11y: { axePath: 'axe.js' } },
    'p.html': page(`<main><h1>Tiles</h1><div id="here"></div></main><script>${Object.values(files).join('')}document.getElementById('here').attachShadow({ mode: 'open' }).innerHTML = '<acme-first></acme-first><acme-second></acme-second>'; document.querySelector('main').append(document.createElement('acme-third'));</script>`) });
  const d = await new Promise((done) => execFile(process.execPath, [join(ENGINE, 'lib', 'a11y-check.mjs'), '--url', pathToFileURL(join(dir, 'p.html')).href, '--component', 'acme-first,acme-second,acme-third', '--json'], { cwd: dir, encoding: 'utf8', timeout: budget(240000), maxBuffer: 1 << 26, env: { ...process.env, CHROME_PATH: CHROME ?? '' } },
    (e, out, err) => { const at = out.indexOf('{'); assert.ok(at > -1, out + err); done(JSON.parse(out.slice(at))); }));
  const row = (id) => d.issues.find((i) => i.issue === `axe:${id}`);
  assert.deepEqual(row('acme-inside')?.elements, ['p.note in acme-second'], all(d.issues));
  assert.deepEqual(row('acme-beside')?.elements, ['p.note in acme-third'], all(d.issues));
});

// The browser draws its own buttons inside some fields (the picker of a date, of an hour). They are named by a title
// alone, and the component can neither name them nor change them, so only a button of its own is said.
test('the browser\'s own buttons inside a field are never said of the component', { skip, timeout: budget(300000) }, async () => {
  const day = (own) => page(`<main><h1>Days</h1><div class="acme-day"><label for="d">Day</label><input id="d" type="date"><label for="h">Hour</label><input id="h" type="time">${own}</div></main>`);
  const dir = makeFixture({ 'p.html': day(''), 'own.html': day('<button class="open"></button><button class="tip" title="Show the days"></button>') });
  const [theirs, own] = await Promise.all([run(dir, 'p.html'), run(dir, 'own.html')]);
  assert.deepEqual(['name', 'tooltipname', 'tabtrap'].flatMap((k) => of(theirs, k)), [], all(theirs));   // nor is Tab held: it moves from the day to the month
  assert.deepEqual([of(own, 'name').length, of(own, 'tooltipname').length], [1, 1], all(own));
});

test('a dialog that opens without taking the focus is said, and one that takes it is not', { skip, timeout: budget(300000) }, async () => {
  const { OPENS_WITHOUT_FOCUS } = await import('../lib/a11y-check.mjs');
  const define = (tag, takes) => `customElements.define('${tag}', class extends HTMLElement { get isOpen() { return this._o; } set isOpen(v) { this._o = v; this.innerHTML = v ? '<div style="position:fixed;inset:0;background:rgba(0,0,0,.5)"><div class="sheet" role="dialog" aria-label="Sheet"><button>Close</button></div></div>' : ''; ${takes ? "if (v) this.querySelector('button').focus();" : ''} } });`;
  const box = (tag) => `<section data-dse-component="${tag}"><div class="dse-case" data-dse-case="isOpen=true"><${tag}></${tag}></div></section>`;
  const dir = makeFixture({ 'p.html': page(`${box('acme-sheet')}${box('acme-good-sheet')}<script>${define('acme-sheet', false)}${define('acme-good-sheet', true)}document.querySelectorAll('.dse-case > *').forEach((e) => { e.isOpen = true; });</script>`) });
  const browser = await launchChrome(CHROME, { tmpPrefix: 'dse-open-' });
  try {
    const { send } = await connectCDP(browser.wsUrl), { sessionId } = await openPage(send, pathToFileURL(join(dir, 'p.html')).href);
    await waitForTrue(send, sessionId, FILE_PAGE_LOADED);   // read half loaded, it lacks whatever its file ends with
    const r = await send('Runtime.evaluate', { expression: OPENS_WITHOUT_FOCUS, awaitPromise: true, returnByValue: true }, sessionId);
    assert.deepEqual(r.result.value, { out: ['div.sheet in acme-sheet: opens (isOpen) and the focus stays on the page behind it'], tried: 2 }, JSON.stringify(r));
  } finally { browser.kill(); }
});

test('a dialog behind a veil over the whole window is a modal though it never says so; a panel beside the page is not', { skip, timeout: budget(300000) }, async () => {
  const at = (veil) => page(`<button>Behind</button><div style="position:fixed;${veil}"><div role="dialog" aria-label="Sheet" style="background:#fff"><button>Close</button></div></div>`);
  const dir = makeFixture({ 'veil.html': at('inset:0;background:rgba(0,0,0,.5)'), 'clear.html': at('inset:0'), 'through.html': at('inset:0;pointer-events:none'), 'panel.html': at('top:0;right:0;width:200px;height:100%;background:#eee') });
  const [veil, clear, through, panel] = await Promise.all(['veil', 'clear', 'through', 'panel'].map((n) => run(dir, `${n}.html`)));
  assert.equal(of(veil, 'modalescape').length, 1, all(veil));
  assert.equal(of(clear, 'modalescape').length, 1, all(clear));   // the layer takes every click, seen or not
  assert.deepEqual(of(through, 'modalescape'), [], all(through));
  assert.deepEqual(of(panel, 'modalescape'), [], all(panel));
});

test('with less motion asked for, what moves is said, and a colour or an opacity that eases in is not', { skip, timeout: budget(300000) }, async () => {
  const { deepSweepExpression } = await import('../lib/a11y-check.mjs');
  const css = `button{transition:all .3s;background:#eee}.fade:hover{background:#ccc;opacity:.8}.grow:hover{transform:scale(1.1)}.sheet.acme-is-open{left:0}.sheet{left:-10px;position:relative}
    .tint{transition:color .3s,background-color .3s,border-color .3s}.slide{transition:color .3s,transform .3s}
    @keyframes pulse{50%{opacity:.4}}@keyframes spin{to{transform:rotate(360deg)}}.pulse{animation:pulse 1s infinite}.spin{animation:spin 1s infinite}`;
  const names = ['fade', 'grow', 'sheet', 'tint', 'slide', 'pulse', 'spin'];
  const dir = makeFixture({ 'p.html': page(names.map((n) => `<button class="${n}">${n}</button>`).join(''), css) });
  const browser = await launchChrome(CHROME, { tmpPrefix: 'dse-still-' });
  try {
    const { send } = await connectCDP(browser.wsUrl), { sessionId } = await openPage(send, pathToFileURL(join(dir, 'p.html')).href);
    await waitForTrue(send, sessionId, FILE_PAGE_LOADED);   // read half loaded, it lacks whatever its file ends with
    const r = await send('Runtime.evaluate', { expression: deepSweepExpression(null, 'moving'), awaitPromise: true, returnByValue: true }, sessionId);
    assert.deepEqual(r.result.value?.map((d) => d.replace(/^button\./, '')), ['grow (transition)', 'sheet (transition)', 'slide (transition)', 'spin (animation)'], JSON.stringify(r).slice(0, 600));
  } finally { browser.kill(); }
});

test('words and icons in a component are read against what lies under them, and hidden or disabled ones are not judged', { skip, timeout: budget(300000) }, async () => {
  const { sweepExpression, contrastFindings, iconContrastFindings } = await import('../lib/a11y-check.mjs');
  const { DEEP_QUERIES } = await import('../lib/lit-harness.mjs');
  const part = (tag, css, html, light = 'Words here') => `<div data-dse-case="x"><${tag}>${light}</${tag}></div><script>document.querySelector('${tag}').attachShadow({mode:'open'}).innerHTML=${JSON.stringify(`<style>${css}</style>${html}`)}</script>`;
  const svg = '<svg width="20" height="20" aria-label="Date" role="img"><path fill="#ffffff" d="M0 0h20v20H0z"></path></svg>';
  const dir = makeFixture({ 'p.html': page([
    part('acme-scrim', '.b{position:relative;background:#eee;color:#fff;padding:20px}.b::after{content:"";position:absolute;inset:0;background:color-mix(in srgb,#000 80%,transparent)}.c{position:relative;z-index:1}', '<div class="b"><div class="c"><slot></slot></div></div>'),
    part('acme-noscrim', '.b{background:#eee;color:#fff;padding:20px}', '<div class="b"><slot></slot></div>'),
    part('acme-off', 'button{background:#ccc;color:#fff}', '<button disabled><slot></slot></button>'),
    part('acme-tip', '.t{opacity:0}', '<div class="t"><slot></slot></div>'),
    part('acme-date', '.f{position:relative;width:200px;height:48px}input{width:200px;height:48px;box-sizing:border-box;background:#111;border:0}span{position:absolute;right:4px;top:12px}', `<div class="f"><input aria-label="Date"><span>${svg}</span></div>`, ''),
    part('acme-lost', 'span{display:block}', `<span>${svg}</span>`, ''),
    part('acme-shut', '.d{display:block;width:0;height:0;overflow:hidden;color:#fff}p{width:200px;margin:0}', '<div class="d"><p><slot></slot></p></div>'),
    // Clear of the example above, whose icon it would cover where a line is less tall (another system's fonts).
    '<div style="height:120px"></div>',
    `<div data-dse-case="knockout=true" style="background:#111"><acme-up style="display:block;margin-top:-40px;height:30px;color:#fff">Words past it</acme-up></div>`,
    `<div data-dse-case="y"><acme-mark></acme-mark></div><script>customElements.define('acme-pin',class extends HTMLElement{connectedCallback(){this.attachShadow({mode:'open'}).innerHTML='<style>.m{position:absolute;z-index:2;inset:0;background:#111}.b{position:relative;z-index:1}.c{position:relative}</style><div class="c"><i class="m"></i><div class="b"><slot></slot></div></div>'}});customElements.define('acme-mark',class extends HTMLElement{connectedCallback(){this.attachShadow({mode:'open'}).innerHTML='<acme-pin><b style="color:#111">Under a mark</b></acme-pin>'}})</script>`,
  ].join('')) });
  const browser = await launchChrome(CHROME, { tmpPrefix: 'dse-under-' });
  try {
    const { send } = await connectCDP(browser.wsUrl), { sessionId } = await openPage(send, pathToFileURL(join(dir, 'p.html')).href);
    await waitForTrue(send, sessionId, FILE_PAGE_LOADED);   // read half loaded, it lacks whatever its file ends with
    await send('Runtime.evaluate', { expression: DEEP_QUERIES }, sessionId);
    const tags = ['acme-scrim', 'acme-noscrim', 'acme-off', 'acme-tip', 'acme-date', 'acme-lost', 'acme-shut', 'acme-up', 'acme-mark'];
    const r = await send('Runtime.evaluate', { expression: sweepExpression(tags, false, {}), awaitPromise: true, returnByValue: true }, sessionId);
    const v = r.result.value; assert.ok(v, JSON.stringify(r).slice(0, 600));
    const where = (list) => list.map((f) => / in (.+)$/.exec(f.desc)[1]);
    assert.deepEqual(where(contrastFindings(v.textEls, 'light')), ['acme-noscrim'], JSON.stringify(v.textEls));
    assert.deepEqual(where(iconContrastFindings(v.iconEls, 'light')), ['acme-lost'], JSON.stringify(v.iconEls));
  } finally { browser.kill(); }
});

test('a page of many examples read some at a time says what one go says, and is put back as it was', { skip, timeout: budget(60000) }, async () => {
  const { sweepPage, sweepGroups } = await import('../lib/a11y-check.mjs'), { DEEP_QUERIES } = await import('../lib/lit-harness.mjs');
  assert.deepEqual(sweepGroups([1, 1, 1, 9, 2, 2], 2, 5), [[0, 2], [2, 3], [3, 4], [4, 6]]); assert.deepEqual(sweepGroups([]), []);
  const photo = 'url(data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==)';
  const kinds = ['<acme-chip></acme-chip>', '<acme-chip style="--on:#ddd"></acme-chip>', `<div style='background-image:${photo}'><acme-chip></acme-chip></div>`, '<acme-go></acme-go>', '<div data-dse-case="inner"><acme-chip></acme-chip></div>'];
  const cases = Array.from({ length: 23 }, (_, i) => `<div data-dse-case="${i}"${i % 4 ? '' : ' style="padding:4px;content-visibility:visible"'}>${kinds[i % kinds.length]}</div>`).join('');
  const js = `<script>const make = (tag, html) => customElements.define(tag, class extends HTMLElement { connectedCallback() { this.attachShadow({ mode: 'open' }).innerHTML = html; } });
    make('acme-chip', '<style>button{color:var(--on,#111);background:none;border:0;outline:none}button:focus{outline:1px solid #eee}</style><button>Send</button>');
    make('acme-go', '<style>span{cursor:pointer}</style><span>Open it</span>');</script>`;
  const browser = await launchChrome(CHROME, { tmpPrefix: 'dse-many-' });
  try {
    const { send } = await connectCDP(browser.wsUrl), { sessionId } = await openPage(send, 'about:blank');
    const ev = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessionId)).result?.value;
    await ev(`document.write(${JSON.stringify(`<body>${js}<main>${cases}</main><acme-chip></acme-chip></body>`)}); document.close()`); await ev(DEEP_QUERIES);
    const before = await ev('document.querySelector("main").outerHTML'), tags = ['acme-chip', 'acme-go'];
    const read = async (how) => (await sweepPage(send, sessionId, tags, true, {}, how)).result.value;
    const one = await read({ many: 1000 }), some = await read({ many: 3, atOnce: 4 });
    const said = (v) => Object.fromEntries(Object.entries(v).map(([k, x]) => [k, Array.isArray(x) ? x.map((e) => (typeof e === 'object' ? JSON.stringify({ ...e, px: e.px == null, ring: e.ring == null }) : e)).sort() : x]));
    assert.ok(one.textEls.length > 20 && one.faintFocus.length && one.pointer, JSON.stringify(said(one)).slice(0, 600));
    assert.deepEqual(said(some), said(one));
    // Each number left on the page is one element's, the one that was said to hold it.
    for (const [attr, list] of [['px', some.textEls], ['ring', some.faintFocus]]) { const ns = list.map((e) => e[attr]).filter((n) => n != null); assert.ok(ns.length > 1, attr); assert.equal(await ev(`${JSON.stringify(ns)}.filter((n) => document.querySelectorAll('[data-dse-${attr}="' + n + '"]').length !== 1).length`), 0, attr); }
    assert.equal(await ev(`new Set([...document.querySelectorAll('[data-dse-click]')].map((e) => e.getAttribute('data-dse-click'))).size`), some.pointer);
    assert.equal((await ev('document.querySelector("main").outerHTML')).replace(/ data-dse-(px|ring|click)="\d+"/g, ''), before);
  } finally { browser.kill(); }
});

test('a shape drawn behind words is their background, a part put in a tried option is the pair the check made, and a menu row is one control', { skip, timeout: budget(60000) }, async () => {
  const { contrastFindings, sweepExpression } = await import('../lib/a11y-check.mjs'), { DEEP_QUERIES } = await import('../lib/lit-harness.mjs');
  const badge = (fill, words, svg = '') => `<div style="position:relative;width:200px;height:60px"><svg style="position:absolute;inset:0;width:100%;height:100%;${svg}"><rect width="200" height="60" fill="${fill}"></rect></svg><span style="position:relative;color:#fff;line-height:60px">${words}</span></div>`;
  const cases = {
    dark: badge('#003', 'on dark'), pale: badge('#eee', 'on pale'), clear: badge('none', 'on none'),
    through: badge('#003', 'passed through', 'pointer-events:none'),
    'tone=night': '<acme-panel tone="night"><acme-link>own colour</acme-link></acme-panel>',
    'tone=dusk': '<acme-panel tone="night" inner></acme-panel>',
    plain: '<acme-panel tone="night"><acme-link>always so</acme-link></acme-panel>',
    edge: '<p style="position:relative;left:450px;width:200px;color:#111">past the edge</p>',
    row: '<acme-row off><a href="#" style="color:#ccc">a row that is off</a></acme-row><acme-row><a href="#" style="color:#ccc">a row that is on</a></acme-row>',
    menu: '<div role="menu"><div role="menuitem" tabindex="-1" id="row"><a href="#" role="presentation" tabindex="-1" id="inrow">One</a></div></div>',
    lone: '<div role="listitem"><a href="#" role="presentation" tabindex="-1" id="inlone">Two</a></div>',
    lost: '<p><a href="#" role="presentation" tabindex="-1" id="nowhere">Three</a></p><button tabindex="-1" id="offtab">Four</button>',
  };
  const js = `<script>const make = (tag, html) => customElements.define(tag, class extends HTMLElement { connectedCallback() { this.attachShadow({ mode: 'open' }).innerHTML = html(this); } });
    make('acme-link', () => '<b style="color:#111"><slot></slot></b>');
    make('acme-row', (el) => { el.disabled = el.hasAttribute('off'); return '<div><slot></slot></div>'; });
    make('acme-hold', () => '<div><slot></slot></div>');
    make('acme-panel', (el) => '<div style="background:#002;color:#fff;padding:8px">' + (el.hasAttribute('inner') ? '<acme-hold><acme-link>its own part</acme-link></acme-hold>' : '<slot></slot>') + '</div>');</script>`;
  const chrome = await launchChrome(findChrome(), { tmpPrefix: 'a11y-made-' });
  try {
    const { send } = await connectCDP(chrome.wsUrl), { sessionId } = await openPage(send, 'about:blank');
    const ev = async (expression) => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessionId); assert.ok(!r.exceptionDetails, JSON.stringify(r.exceptionDetails)?.slice(0, 400)); return r.result.value; };
    await ev(`document.write(${JSON.stringify(`<body style="background:#eee;width:400px">${js}${Object.entries(cases).map(([k, h]) => `<div data-dse-case="${k}">${h}</div>`).join('')}</body>`)}); document.close()`); await ev(DEEP_QUERIES);
    const read = await ev(sweepExpression(['[data-dse-case]'], true, {}));
    const by = Object.fromEntries(contrastFindings(read.textEls, 'Light').map((f) => [f.text, f.cannotCompute ? 'pixels' : f.severity ?? 'fails']));
    assert.equal(read.textEls.find((e) => e.text === 'past the edge').bgLayers.at(-1), 'rgb(238, 238, 238)', 'the page goes on past its body');
    assert.deepEqual(by, { 'on pale': 'fails', 'on none': 'fails', 'passed through': 'pixels', 'own colour': 'advisory', 'its own part': 'fails', 'a row that is on': 'fails', 'always so': 'fails' });
    assert.deepEqual(read.notKeyboard.map((d) => /#(\w+)/.exec(d)?.[1]).sort(), ['nowhere', 'offtab']);
  } finally { chrome.kill(); }
});
test('each open dialog is asked for Escape by itself, and Tab is followed in the one on top', { skip, timeout: budget(300000) }, async () => {
  const dialog = (tag, closes) => `<script>customElements.define('${tag}', class extends HTMLElement { connectedCallback() { const r = this.attachShadow({ mode: 'open' }); r.innerHTML = '<dialog class="d" aria-label="Sale"><button>Close</button></dialog>'; const d = r.firstChild; d.showModal(); d.addEventListener('cancel', (e) => { e.preventDefault(); ${closes ? 'setTimeout(() => d.close(), 150);' : ''} }); d.addEventListener('keydown', (e) => { if (e.key === 'Escape') e.preventDefault(); ${closes ? "if (e.key === 'Escape') setTimeout(() => d.close(), 150);" : ''} }); } });</script>`;
  const shell = (body, js) => page(`<main id="dse-harness">${body}</main>${js}`);
  const open = example('acme-sheet', ['open=true', '<acme-sheet></acme-sheet>'], ['size=lg', '<acme-sheet></acme-sheet>']);
  const stuck = example('acme-stuck', ['open=true', '<acme-stuck></acme-stuck>']);
  const dir = makeFixture({
    'good.html': shell(open, dialog('acme-sheet', true)),
    'bad.html': shell(stuck, dialog('acme-stuck', false)),
  });
  const { DEEP_QUERIES } = await import('../lib/lit-harness.mjs');
  for (const f of ['good.html', 'bad.html']) { const { readFileSync, writeFileSync } = await import('node:fs'); const at = join(dir, f); writeFileSync(at, readFileSync(at, 'utf8').replace('<main id="dse-harness">', () => `<script>${DEEP_QUERIES}</script><main id="dse-harness">`)); }
  const [good, bad] = await Promise.all([run(dir, 'good.html'), run(dir, 'bad.html')]);
  for (const kind of ['escape', 'modalescape']) assert.deepEqual(of(good, kind), [], all(good));
  assert.equal(of(bad, 'escape').length, 1, all(bad));
});

test('a heading whose words the page gives is not empty because an example gives none; one no example can name is', { skip, timeout: budget(60000) }, async () => {
  const { readFileSync } = await import('node:fs'), { DEEP_QUERIES } = await import('../lib/lit-harness.mjs');
  const browser = await launchChrome(CHROME, { tmpPrefix: 'dse-heads-' });
  try {
    const { send } = await connectCDP(browser.wsUrl), { sessionId } = await openPage(send, 'about:blank');
    const body = example('acme-card', ['default', '<acme-card></acme-card>']) + example('acme-lane', ['default', '<h2 class="t"></h2>'], ['heading="heading"', '<h2 class="t">Heading</h2>'], ['level=h3', '<h3 class="t"></h3>']) + example('acme-blank', ['default', '<h4 class="v"></h4>']);
    const r = await send('Runtime.evaluate', { returnByValue: true, expression: `${DEEP_QUERIES}; ${readFileSync(join(ENGINE, 'lib', 'wcag-page.js'), 'utf8')};
      (() => { document.body.innerHTML = ${JSON.stringify(body)};
        document.querySelector('acme-card').attachShadow({ mode: 'open' }).innerHTML = '<h4 class="v"><slot></slot></h4>';
        return [...document.querySelectorAll('h2,h3,h4')].filter((h) => !h.textContent.trim()).map((h) => window.__wcag21.wordsElsewhere(h)); })()` }, sessionId);
    assert.ok(!r.exceptionDetails, r.exceptionDetails?.exception?.description);
    assert.deepEqual(r.result.value, [true, true, true, false]);
  } finally { browser.kill(); }
});

test('an example that opens a modal leaves the others within reach, and is a modal again for its own checks', { skip, timeout: budget(60000) }, async () => {
  const { MODALS } = await import('../lib/a11y-check.mjs'), { DEEP_QUERIES } = await import('../lib/lit-harness.mjs');
  const browser = await launchChrome(CHROME, { tmpPrefix: 'dse-aside-' });
  try {
    const { send } = await connectCDP(browser.wsUrl), { sessionId } = await openPage(send, 'about:blank');
    const ev = async (expression) => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessionId); assert.ok(!r.exceptionDetails, r.exceptionDetails?.exception?.description); return r.result.value; };
    await ev(DEEP_QUERIES);
    await ev(`(() => { document.body.innerHTML = atob('${Buffer.from(example('acme-key', ['default', '<button id="k">Key</button>']) + example('acme-sheet', ['open=true', '<acme-sheet></acme-sheet>'])).toString('base64')}');
      const r = document.querySelector('acme-sheet').attachShadow({ mode: 'open' }); r.innerHTML = '<dialog><button>In</button></dialog>';
      window.shutTimes = 0; const d = r.firstChild; d.addEventListener('close', () => { window.shutTimes++; }); d.showModal(); return 1; })()`);
    const reach = `(() => { const k = document.querySelector('#k'); k.focus(); const d = document.querySelector('dialog'); return [document.activeElement === k, d.open, d.matches(':modal'), window.shutTimes]; })()`;
    assert.deepEqual(await ev(reach), [false, true, true, 0]);
    assert.equal(await ev(MODALS('aside')), 1);
    assert.deepEqual(await ev(reach), [true, true, false, 0]);
    assert.equal(await ev(MODALS('back')), 1);
    assert.deepEqual(await ev(reach), [false, true, true, 0]);
  } finally { browser.kill(); }
});

test('an option that dresses the elements a page writes has no example of its own', async () => {
  const { dressesPageMarkup } = await import('../lib/component-harness.mjs');
  assert.equal(dressesPageMarkup({ type: 'boolean', description: 'Draw no shadow root and style the author\'s existing light-DOM children in place.' }), true);
  assert.equal(dressesPageMarkup({ type: 'boolean', description: 'Show the light DOM label.' }), false);
  assert.equal(dressesPageMarkup({ type: 'boolean', description: 'Hide the page elements behind it.' }), false);
});

test('a number the code starts on is given as a number, a text of figures as a text', async () => {
  const { variantsFromCode } = await import('../lib/component-harness.mjs');
  const { textComponentApi } = await import('../lib/component-source.mjs');
  const text = "export default function Steps({ first = 0, code = '0' }) { return <main>{first === 0 ? code : null}</main>; }";
  const { props } = variantsFromCode(textComponentApi('Steps.jsx', text), text)[0];
  assert.strictEqual(props.first, 0);
  assert.strictEqual(props.code, '0');
});

test('an option that means something only with another is drawn with it', async () => {
  const { variantsFromCode } = await import('../lib/component-harness.mjs');
  const api = { props: { variant: { options: ['plain', 'step'], type: 'string' }, onDark: { type: 'boolean', description: '`variant="step"`: its buttons for a dark surface.' }, wide: { type: 'boolean', description: 'Fills the line.' } } };
  const cases = Object.fromEntries(variantsFromCode(api, '').map((c) => [c.label, c.props]));
  assert.equal(cases['onDark=true'].variant, 'step');
  assert.equal(cases['wide=true'].variant, undefined);
});

test('an option that takes one value is drawn with it', async () => {
  const { textComponentApi } = await import('../lib/component-source.mjs');
  const { variantsFromCode } = await import('../lib/component-harness.mjs');
  const text = "import { LitElement, html } from 'lit';\nexport class AcmeRow extends LitElement {\n  /** Its look. */\n  @property() variant?: 'compact';\n  /** `variant=\"compact\"`: for a dark surface. */\n  @property({ type: Boolean }) onDark?: boolean;\n  render() { return html`<slot></slot>`; }\n}\ncustomElements.define('acme-row', AcmeRow);\n";
  const api = textComponentApi('acme-row.ts', text);
  assert.deepEqual(api.props.variant.options, ['compact']);
  const cases = Object.fromEntries(variantsFromCode(api, text).map((c) => [c.label, c.props]));
  assert.equal(cases['variant=compact'].variant, 'compact');
  assert.equal(cases['onDark=true'].variant, 'compact');
});

test('a line set closer than its font is tall is not said to spill over, and text that does is', async () => {
  const { deepSweepExpression } = await import('../lib/a11y-check.mjs');
  const { launchChrome, connectCDP, openPage } = await import('../lib/cdp.mjs');
  const b = await launchChrome(CHROME, { tmpPrefix: 'dse-test-' });
  try {
    const { send } = await connectCDP(b.wsUrl), { sessionId } = await openPage(send, 'about:blank');
    const ev = async (e) => (await send('Runtime.evaluate', { expression: e, returnByValue: true }, sessionId)).result.value;
    await ev(`document.body.innerHTML = '<div class="tight" style="font:40px/0.8 serif">Quiet words</div><div class="over" style="font:20px/1 serif;height:20px;width:60px">Loud words on several lines</div>'`);
    const said = await ev(deepSweepExpression(null, 'clipped'));
    assert.ok(said.some((d) => d.startsWith('div.over')), JSON.stringify(said));
    assert.ok(!said.some((d) => d.startsWith('div.tight')), JSON.stringify(said));
  } finally { b.kill(); }
});

test('a placeholder that fades to a new theme is read once it is there', async () => {
  const { SETTLE_TRANSITIONS } = await import('../lib/a11y-check.mjs');
  const { launchChrome, connectCDP, openPage } = await import('../lib/cdp.mjs');
  const b = await launchChrome(CHROME, { tmpPrefix: 'dse-test-' });
  try {
    const { send } = await connectCDP(b.wsUrl), { sessionId } = await openPage(send, 'about:blank');
    const ev = async (e) => (await send('Runtime.evaluate', { expression: e, returnByValue: true }, sessionId)).result.value;
    await ev(`(() => { document.body.innerHTML = '<div id="h"></div>'; const r = document.getElementById('h').attachShadow({ mode: 'open' }); r.innerHTML = '<style>input::placeholder{color:var(--hint);opacity:1;transition:color 60s}</style><input placeholder="Hint">'; document.documentElement.style.setProperty('--hint', 'rgb(0, 0, 0)'); return getComputedStyle(r.querySelector('input'), '::placeholder').color; })()`);
    const read = `getComputedStyle(document.getElementById('h').shadowRoot.querySelector('input'), '::placeholder').color`;
    await ev(`document.documentElement.style.setProperty('--hint', 'rgb(200, 0, 0)')`);
    assert.notEqual(await ev(read), 'rgb(200, 0, 0)', 'still on its way');
    await ev(SETTLE_TRANSITIONS);
    assert.equal(await ev(read), 'rgb(200, 0, 0)');
    assert.equal(await ev(`document.getElementById('h').shadowRoot.querySelectorAll('style').length`), 1, 'nothing left behind');
  } finally { b.kill(); }
});

test('a control under a comfortable size is one finding, whatever its sizes, and a made-up id inside a name is left out', async () => {
  const { smallestOf, steadyDesc } = await import('../lib/a11y-check.mjs');
  assert.deepEqual(smallestOf([{ desc: 'button.go', size: '60×28', places: 2 }, { desc: 'button.go', size: '40×24', places: 1 }, { desc: 'a.on', size: '30×30', places: 1 }]),
    [{ desc: 'button.go', size: '40×24', places: 3 }, { desc: 'a.on', size: '30×30', places: 1 }]);
  assert.equal(steadyDesc('input#acme-LOOjrqvkIVZtjNEsoQcwa-custom.pick'), 'input.pick');
  assert.equal(steadyDesc('input#acme-fdhlgDEnyuBZEXFufUOYx'), 'input');
  assert.equal(steadyDesc('input#acme-mainNavigationSearchs'), 'input#acme-mainNavigationSearchs');
  assert.equal(steadyDesc('input#mainNavigationSearch-field.pick'), 'input#mainNavigationSearch-field.pick');
});

test('a script published twice is said once', async () => {
  const { staticA11y } = await import('../lib/a11y-static.mjs');
  const { mkdirSync, writeFileSync } = await import('node:fs');
  const { join } = await import('node:path');
  const { tempDir } = await import('./helpers.mjs');
  const dir = tempDir('cdn-scripts-'); mkdirSync(join(dir, 'src')); mkdirSync(join(dir, 'src', 'cdn'));
  const text = `// ${'a map a person can zoom '.repeat(12)}\nel.addEventListener('touchmove', (e) => { if (e.touches.length > 1) zoom(e); });\n`;
  writeFileSync(join(dir, 'src', 'map.js'), text); writeFileSync(join(dir, 'src', 'cdn', 'map.js'), text);
  assert.equal(staticA11y(dir).findings.filter((f) => f.kind === 'gesture').length, 1);
});

// One component on the page takes the focus as another is tried. No person is there to have moved it, so the check goes
// on and keeps what it found. It once took that for a person at work and threw away all it had read of the component.
test('a part of the page that takes the focus never costs another component its findings', { skip, timeout: budget(300000) }, async () => {
  const dir = makeFixture({ 'p.html': page(`<main><div class="lookup"><button type="button">Look up</button><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" width="60" height="60"></div><div class="thief"><input aria-label="Code"></div></main>
    <script>document.querySelector('.lookup button').addEventListener('focus', () => document.querySelector('.thief input').focus())</script>`) });
  const result = await new Promise((done) => execFile(process.execPath, [join(ENGINE, 'lib', 'a11y-check.mjs'), '--url', pathToFileURL(join(dir, 'p.html')).href, '--component', 'lookup,thief', '--json', '--no-axe'],
    { cwd: dir, encoding: 'utf8', timeout: budget(240000), maxBuffer: 1 << 26, env: { ...process.env, CHROME_PATH: CHROME ?? '' } }, (e, out, err) => { const at = out.indexOf('{'); assert.ok(at > -1, out + err); done(JSON.parse(out.slice(at))); }));
  assert.deepEqual(result.measured.instances, { '.lookup': { total: 1, checked: 1 }, '.thief': { total: 1, checked: 1 } });
  assert.ok(result.issues.some((i) => /img/.test(JSON.stringify(i)) && /\.lookup/.test(JSON.stringify(i))), all(result.issues));
});

test('what a theme picker writes on the page as it is tried is taken back before another theme is read', { skip, timeout: budget(300000) }, async () => {
  const css = ':root{--acme-color-background-default:#fff}.night{--acme-color-background-default:#eee}input{border:1px solid #333;background:#222;min-width:60px;min-height:48px}';
  const picker = '<div class="picker"><label>Page colour <input type="text" class="pick"></label></div>';
  const config = JSON.stringify({ figma: { modes: [{ name: 'Day', snapshotKey: 'day', cssSelector: 'root' }, { name: 'Night', snapshotKey: 'night', cssSelector: 'class:night' }] } });
  const script = "<script>document.querySelector('.pick').addEventListener('input', () => document.documentElement.style.setProperty('--acme-color-background-default', '#000'))</script>";
  const dir = makeFixture({ 'p.html': page(`<main id="dse-harness">${example('acme-picker', ['default', picker])}${example('acme-line', ['default', '<div class="line"><label>Name <input type="text"></label></div>'])}</main>${script}`, css), 'ds-config.json': config });
  const issues = await run(dir, 'p.html');
  assert.deepEqual(of(issues, 'boundary'), [], all(issues));
});

test('where the focus stayed outside a dialog is waited for once in a walk, and one put back from a timer still counts as kept', async () => {
  let asked = 0; const says = (list) => async () => { asked++; return list.length > 1 ? list.shift() : list[0]; };
  const left = new Set();
  assert.equal(await settledInModal(says(['page']), 60, left), 'page'); assert.ok(asked > 1, 'waited for');
  asked = 0; assert.equal(await settledInModal(says(['page']), 60, left), 'page'); assert.equal(asked, 1, 'and not again');
  asked = 0; assert.equal(await settledInModal(says(['button "Next"', null]), 60, left), null, 'another place is waited for on its own');
  assert.deepEqual([...left], ['page'], 'a place the focus came back from is not one it stayed at');
});
