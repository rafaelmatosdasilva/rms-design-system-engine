import { readFileSync } from 'node:fs';
// The Usage page: which products use each of the system's components, how many times in their code and in how
// many prototypes, and which components nobody uses; by product, what each one takes from the system.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { saysAt } from '../lib/usage-history.mjs';
import { templateText } from '../lib/control-center-template.mjs';
import { tempDir } from './helpers.mjs';

const tpl = templateText();
const usageTables = new Function(tpl.slice(tpl.indexOf('  function usageTables('), tpl.indexOf('  function usageUsed(')) + 'return usageTables;')();

test('Usage counts each component\'s products, places and prototypes, the most used first', () => {
  const SH = { key: 'SH', name: 'Shop', href: 'https://example.com/shop' }, BK = { key: 'BK', name: 'Bank' };
  const t = usageTables([
    { name: 'toast' },
    { name: 'card', usage: [{ ...BK, places: 4 }] },
    { name: 'button', usage: [{ ...SH, places: 6 }, { ...BK, places: 2 }] },
    { name: 'tab', usage: [{ ...SH, figmaOnly: true }, { ...BK, ownInstead: 'its own tabs' }] },
    { name: 'badge', usage: ['SH'] },
  ], [{ key: 's1', uses: ['card', 'toast'] }]);
  assert.deepEqual(t.comps.map((x) => [x.c.name, x.uses.length, x.places, x.screens]), [
    ['button', 2, 8, 0], ['card', 1, 4, 1], ['badge', 1, 0, 0], ['tab', 1, 0, 0], ['toast', 0, 0, 1],
  ], 'most products first, then most places, then most prototypes; a Figma-only use counts with no number');
  assert.deepEqual(t.comps.find((x) => x.c.name === 'tab').own.map((u) => u.key), ['BK'], 'a product drawing its own is not a use');
  // By product: the components each uses, its places, and what it draws its own of.
  assert.deepEqual(t.products.map((p) => [p.name, p.comps, p.places, p.own]), [
    ['Shop', ['button', 'badge', 'tab'], 6, []],
    ['Bank', ['button', 'card'], 6, ['tab']],
  ]);
  assert.equal(t.products[0].href, 'https://example.com/shop', 'a product keeps its link');
  assert.equal(t.read, true);
});

test('Usage with nothing read says so, and a prototype counts as a use', () => {
  const none = usageTables([{ name: 'button' }], []);
  assert.equal(none.read, false, 'nothing found anywhere: not read');
  assert.equal(usageTables([{ name: 'button' }], [{ key: 's', uses: ['button'] }]).read, true);
  const used = new Function(tpl.slice(tpl.indexOf('  function usageUsed('), tpl.indexOf('  // Usage, after Requests')) + 'return usageUsed;')();
  assert.equal(used({ uses: [], screens: 1 }), true, 'in a prototype only: in use');
  assert.equal(used({ uses: [], screens: 0 }), false, 'nowhere: used by nobody');
});

const OVER = {
  days: ['2026-11-04', '2026-11-11', '2026-11-18'],
  products: [
    { key: 'SH', name: 'Shop', places: [3, 4, 4], hardcoded: [5, 2, 1], usedComponents: [[0, [0, 1]], [1, [0, 1, 2]]] },
    { key: 'BK', name: 'Bank', places: [null, 1, 1], hardcoded: [null, 3, 3], usedComponents: [[1, [0]]] },
  ],
};
const ALL = { from: '2026-11-04', to: '2026-11-18' };

test('a component two products use is counted once a day, and a day written once holds until it changes', () => {
  const usedSeries = new Function(tpl.slice(tpl.indexOf('  function usageSeries('), tpl.indexOf('  function usageDay(')) + tpl.slice(tpl.indexOf('  function usedSeries('), tpl.indexOf('  // Where a count is heading')) + 'return usedSeries;')();
  assert.deepEqual(usedSeries(OVER, null, 'usedComponents', ALL).map((x) => x.v), [2, 3, 3]);
  assert.deepEqual(usedSeries(OVER, ['BK'], 'usedComponents', ALL).map((x) => x.v), [null, 1, 1], 'before its first page it had no count, not zero');
  const tokens = { days: OVER.days, products: [{ key: 'S', usedComponents: [[0, [0]], [2, [0, 1]]], usedTokens: [[0, [5]]] }] };
  assert.deepEqual(usedSeries(tokens, null, 'usedTokens', ALL, { always: [9], of: { 0: [5, 6], 1: [7] } }).map((x) => x.v), [3, 3, 4], 'a component used brings its tokens, one typed as well counted once');
});

test('the products\' daily names are read from git, written only when they change', async () => {
  const { usedOverTime } = await import('../lib/usage-history.mjs');
  const { writeFileSync, rmSync } = await import('node:fs'), { join } = await import('node:path'), { spawnSync } = await import('node:child_process');
  const dir = tempDir('usage-'), file = join(dir, 'shop.html');
  const git = (args, at) => { const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...args], { cwd: dir, env: { ...process.env, GIT_AUTHOR_DATE: at, GIT_COMMITTER_DATE: at } }); assert.equal(r.status, 0, String(r.stderr)); };
  try {
    git(['init', '-q'], '');
    for (const [text, at] of [['card', '2026-11-05T10:00:00Z'], ['card button', '2026-11-20T10:00:00Z']]) { writeFileSync(file, text); git(['add', '.'], at); git(['commit', '-qm', 'x'], at); }
    const runs = usedOverTime({ product: { file, text: 'card button' }, names: ['button', 'card'], used: (t) => t.split(' '), today: new Date('2026-11-25T12:00:00Z'), days: 21 });
    assert.deepEqual(runs, [[0, [1]], [15, [0, 1]]], 'card from the day of its first commit, both from the day of the second');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

const strips = () => new Function(tpl.slice(tpl.indexOf('  function usageTrend('), tpl.indexOf('  // Usage, after Requests')) + 'return { usageStrip, usageTrend };')();

test('a strip draws every part on one scale, a change where it happened, and the days not chosen go on beside it', () => {
  const { usageStrip } = strips();
  const paths = (h, cls) => [...h.matchAll(/<path class="([^"]*)" d="([^"]*)"/g)].filter((m) => m[1].includes(cls)).map((m) => m[2]);
  const all = [1, 1, 1, 4, 4, 4], o = { lo: 2, hi: 6, step: 20, H: 100, before: 1, after: 0 };
  const got = usageStrip([{ key: 'a', all }, { key: 'b', all: [0, 0, 0, 0, 0, 0] }], o);
  assert.deepEqual(got.at, [[72, 18, 18, 18], [90, 90, 90, 90]], 'one scale for both, the highest number at the top');
  const dots = got.main.slice(got.main.indexOf('cc-usage-dots'));
  assert.deepEqual(paths(dots, 'is-a'), ['M17 15h7v7h-7z'], 'one square, on the day it changed');
  assert.deepEqual(paths(dots, 'is-b'), []);
  assert.match(got.around, /^<path class="cc-usage-ink is-b" d="M-20 89h20v2h-20z"\/><path class="cc-usage-ink is-a" d="M-20 71h20v3h-20z"\/>$/, 'the day before the chosen ones, each in its colour');
  assert.match(usageStrip([{ key: 'a', all }], { ...o, lo: 0, hi: 6, before: 2 }).around, /d="M-40 71h40v3h-40z"/, 'before counting began, level with where it started');
  const later = usageStrip([{ key: 'a', all: [null, 2, 2] }], { ...o, lo: 0, hi: 3, before: 2 });
  assert.deepEqual([later.around, later.at[0].slice(1)], ['', [18, 18]], 'a part counted only later has nothing before it, and is still drawn');
  assert.doesNotMatch(later.main, /NaN/);
  assert.equal(usageStrip([{ key: 'a', all }], { ...o, before: 0 }).around, '', 'nothing beside the chosen days, nothing drawn');
});

test('a day not counted breaks the line, never drawn as zero, and one counted day alone still shows', () => {
  const { usageStrip } = strips(), o = { lo: 0, hi: 5, step: 20, H: 100, before: 0, after: 0 };
  assert.deepEqual([...usageStrip([{ key: 'a', all: [2, null, null, 2, 2] }], o).at[0]].map((y) => y ?? null), [18, null, null, 18, 18]);
  const one = usageStrip([{ key: 'a', all: [null, null, null, null, 4] }], o);
  assert.match(one.main.slice(one.main.indexOf('cc-usage-dots')), /d="M87 15h7v7h-7z"/);
  assert.doesNotThrow(() => usageStrip([{ key: 'a', all: [null, null, null, null, null] }], { ...o, after: 3 }), 'nothing counted yet');
});

test('past today a strip goes where the last days were heading, never under nothing', () => {
  const { usageTrend } = strips();
  assert.equal(usageTrend([null, null]), null);
  assert.deepEqual([1, 2].map(usageTrend([null, 1, 2, 3])), [4, 5]);
  assert.equal(usageTrend([4, 2, 0])(5), 0);
  assert.equal(usageTrend([7])(9), 7);
});

test('the Usage page: its filters on top, a card a kind, a strip for each card and one table for everything', () => {
  const page = tpl.slice(tpl.indexOf('  // Usage, after Requests'), tpl.indexOf('  // Activity: every change in one table'));
  assert.doesNotMatch(page, /soonPage\('usage'/, 'no longer Coming soon');
  assert.match(page, /pageNone\('usage', 'No usage yet'/, 'empty until the products\' code is read');
  for (const c of ['Components', 'Tokens']) assert.ok(page.includes(`'${c}', `), `${c} has its card`);
  assert.ok(page.includes("T ? 'Token uses' : 'Component uses'"), 'how often they are used has its card');
  assert.ok(page.includes("tile('Outside', "), 'what the products make without the system has its card');
  assert.ok(page.includes("bar100([same, changed, not])"), 'what products change stands apart in the same drawing, for components and tokens alike');
  // A component's version in a product is the last one the product's release of the system holds.
  const cut = (from, to) => page.slice(page.indexOf(from), page.indexOf(to));
  const start = readFileSync(new URL('../templates/control-center/js/00-start.js', import.meta.url), 'utf8');
  const after = start.slice(start.indexOf('function versionAfter')).split('\n')[0];
  const [compVersion, behindOn] = new Function('COMPONENTS', `${after}\n${cut('var compVersion = ', 'var versionChip = ')}\n${cut('var behindOn = ', 'var usedBy = ')}\nreturn [compVersion, behindOn];`)([{ name: 'button', changelog: [{ sha: 'a' }, { release: 'v2.0.10' }, { release: 'v2.0.5' }, { release: 'v1.0.0' }] }]);
  const shop = { uses: '2.0.9', places: { button: 2 } }, bank = { uses: '2.0.12', places: { button: 1 } }, docs = { uses: '1.0.0', places: {} };
  assert.equal(compVersion('button'), 'v2.0.10');
  assert.deepEqual([shop, bank, docs, { places: { button: 1 } }].map((p) => compVersion('button', p)), ['v2.0.5', 'v2.0.10', 'v1.0.0', ''], 'each product has its own, none when its release is not known');
  assert.deepEqual(behindOn('button', [shop, bank, docs]), [shop], 'behind: only a product that uses it, on an older one');
  assert.ok(page.includes("chipHTML('product', 'Product'"), 'Product is a filter on top');
  assert.ok(page.includes('<span class="cc-chip-label">Date</span>'), 'Date is a filter on top');
  assert.ok(page.includes("chipHTML('status', kindsSaid(), WORDS[S.s]"), 'a filter on top named for the kind it is about, its status the value');
  assert.match(page, /cc-usage-kinds">' \+ segHTML\(/, 'components or tokens: the system\'s switch, at the top of its menu');
  // The switch says which kind, the list which of them, and the cards, the chart and the table ask the same.
  const filters = (address = {}, TOK = true, has = () => true) => {
    const S = { k: 'all', s: 'all' };
    return { S, ...new Function('S', 'setHashQuery', 'q', 'TOK', 'has', page.slice(page.indexOf('    var WORDS = { all:'), page.indexOf('    var pickProduct = ')) + 'return { pick, picked, statesOf, kindsSaid };')(S, () => {}, new URLSearchParams(address), TOK, has) };
  };
  const { S: state, pick, picked, statesOf } = filters();
  const on = () => ['components', 'components-not', 'components-same', 'components-changed', 'components-own', 'components-deprecated', 'tokens', 'tokens-not', 'tokens-changed', 'hardcoded'].filter(picked);
  assert.deepEqual(on(), ['components', 'components-not', 'tokens', 'tokens-not', 'hardcoded'], 'everything at first');
  assert.deepEqual(statesOf('all'), ['all', 'used', 'same', 'changed', 'not', 'own', 'deprecated', 'rare', 'outside', 'detached', 'hard'], 'everything offers every status');
  assert.deepEqual(statesOf('components'), statesOf('all').filter((w) => w !== 'hard'));
  assert.deepEqual(statesOf('tokens'), ['all', 'used', 'same', 'changed', 'not', 'rare', 'hard'], 'tokens offer only what a token can be');
  pick('s', 'not'); assert.deepEqual(on(), ['components-not', 'tokens-not'], 'a status asks both kinds');
  pick('k', 'tokens'); assert.deepEqual(on(), ['tokens-not'], 'the status kept, the components left out');
  pick('k', 'components'); assert.deepEqual(on(), ['components-not']);
  for (const w of ['own', 'deprecated']) { pick('s', w); assert.deepEqual(on(), [`components-${w}`]); }
  pick('s', 'changed'); assert.deepEqual(on(), ['components-changed']); pick('k', 'all'); assert.deepEqual(on(), ['components-changed', 'tokens-changed'], 'both can be changed'); pick('s', 'deprecated');
  assert.deepEqual(on(), ['components-deprecated'], 'a status only a component has leaves the tokens out');
  pick('k', 'tokens'); assert.equal(state.s, 'all', 'a status the kind does not have goes back to All'); assert.deepEqual(on(), ['tokens', 'tokens-not', 'hardcoded']);
  assert.deepEqual([{}, { status: 'not' }, { show: 'tokens' }, { show: 'components', status: 'own' }, { status: 'own' }].map((a) => filters(a).kindsSaid()), ['Components and tokens', 'Components and tokens', 'Tokens', 'Components', 'Components']);
  assert.deepEqual(['tokens', 'components', 'nothing'].map((show) => { const { S } = filters({ show, status: 'own' }); return [S.k, S.s]; }), [['tokens', 'all'], ['components', 'own'], ['all', 'own']], 'the address read back, only what exists');
  // Products read from their own files: nobody read their tokens, so no filter offers them.
  const files = filters({ show: 'tokens' }, false, (f) => f === 'places');
  assert.deepEqual([files.S.k, files.kindsSaid()], ['all', 'Components']);
  assert.ok(!files.statesOf('all').includes('hard'), 'a status nobody read is not offered');
  const rare = new Function('chosen', 'carriers', 'through', page.slice(page.indexOf('    var isRareToken = '), page.indexOf('    var rareTokens = ')) + 'return isRareToken;')(() => [{ tokens: { '--a': 1, '--b': 2, '--c': 1, '--d': 1 } }, { tokens: { '--a': 1, '--b': 1 } }], (t) => (t === '--d' ? true : []), (t) => (t === '--c' ? ['button'] : []));
  assert.deepEqual(['--a', '--b', '--c', '--d', '--e'].filter(rare), ['--a'], 'typed once or twice in all, and no component in use brings it');
  assert.doesNotMatch(page, /Click to see which/, 'a day is opened by buttons, never by words that say to click');
  assert.ok(page.includes('data-day-go') && page.includes("ArrowDown: "), 'a day is opened by the bubble\'s button, and by the keys');
  assert.doesNotMatch(page, /is-rest|S\.off/, 'no part of a bar left unsaid, no line to hide');
  assert.match(page, /columnFind\(th, 'Find a ' \+ what/, 'the name column has a search');
  assert.match(page, /openComponentPanel\(c\.getAttribute\('data-use-comp'\)/, 'a component\'s name opens its page in the side panel');
  for (const k of ['components', 'components-not', 'tokens', 'tokens-not']) assert.ok(page.includes(`['${k}', `), `${k}: the same square in its card, the legend and the chart`);
  assert.match(page, /'-' \+ S\.r\.from \+ '-to-' \+ S\.r\.to/, 'an exported file is named for the time range it holds');
  for (const k of ['day', 'product', 'component', 'token', 'outside']) assert.match(page, new RegExp(`\\b${k}: function \\(\\) \\{`), `${k}: a file Export offers`);
  assert.match(page, /q\.get\('range'\) \|\| ALL/, 'the page opens on everything counted');
  assert.doesNotMatch(page, /scrollIntoView/, 'a filter never moves the page');
  assert.equal((page.match(/cc-usage-head"/g) || []).length, 1, 'one heading, the table of everything; the chart needs none');
  assert.match(tpl, /\{ id: 'usage', label: 'usage', area: 'adoption', when: 'always: empty until the products\\' code is read' \}/);
});

test('a product giving its own token its value is no hardcoded value: only a token of the system is one to use', async () => {
  const gen = readFileSync(new URL('../lib/control-center-gen.mjs', import.meta.url), 'utf8');
  const { censusText, censusTokens } = await import('../lib/raw-census.mjs');
  const tokens = censusTokens(':root { --brand: #123456; --canvas: #abcdef; }');
  const src = gen.match(/const system = new Set\(tokenNames\), (hardIn = .*;)/)[1];
  const hardIn = new Function('rc', 'styleOnly', 'tokens', 'system', 'let ' + src + ' return hardIn;')({ censusText }, (t) => t, tokens, new Set(['--brand']));
  assert.deepEqual(hardIn(':root { --canvas: #abcdef; } .a { color: #123456; }').map((x) => x.token), ['--brand']);
});

test('a card draws the bar every card has, each part its share, and nothing it counts is left unsaid', () => {
  const page = tpl.slice(tpl.indexOf('  // Usage, after Requests'), tpl.indexOf('  // Activity: every change in one table'));
  const bold = tpl.slice(tpl.indexOf('  function boldBar('), tpl.indexOf('  function boldWords('));
  const card = new Function('esc', 'mark', bold + page.slice(page.indexOf('    var bar100 = '), page.indexOf('    // The products that use the most')) + 'return bar100;')(String, () => '');
  const shares = (h) => [...h.matchAll(/<span class="is-([\w-]+)" style="flex:([\d.]+)"/g)].map((m) => [m[1], Math.round(m[2] * 100)]);
  const said = (h) => [...h.matchAll(/<span>([^<]+)<\/span>/g)].map((m) => m[1]);
  assert.deepEqual(shares(card([['a', 20, 'A'], ['b', 11, 'B'], ['c', 5, 'C'], ['d', 0, 'D']])), [['a', 56], ['b', 31], ['c', 14]]);
  assert.deepEqual(said(card([['a', 191, 'Used'], ['b', 43, 'Unused'], ['c', 0, 'None']])), ['191 used', '43 unused'], 'every part there is, said under the total');
  assert.deepEqual(said(card([['share-0', 72, 'Shop'], ['share-1', 49, 'Bank']])), ['72 Shop', '49 Bank'], 'a product keeps its name');
  assert.equal(card([['a', 5, 'A']]), '', 'a number with nothing to split stands alone');
  assert.deepEqual(shares(card([['a', 191, 'Unchanged'], ['b', 0, 'Changed']])), [['a', 100]], 'the bar is the number over it, whole');
  assert.deepEqual([shares(card([['share-0', 49, 'Bank']], true)), said(card([['share-0', 49, 'Bank']], true))], [[['share-0', 100]], ['49 Bank']], 'one product chosen is named');
});

const FRAMES = {
  Vue: (cls, inner) => `<template><div class="${cls}">${inner}</div></template>`,
  Angular: (cls, inner) => `@Component({ template: \`<div class="${cls}">${inner}</div>\` })`,
  React: (cls, inner) => `export const A = () => <div className="${cls}">${inner.replaceAll('class=', 'className=')}</div>;`,
  'Web Components': (cls, inner) => `render() { return html\`<div class="${cls}">${inner}</div>\`; }`,
};

test('a piece a product drew itself is found in every framework, layout and the system\'s own never', async () => {
  const { outsideIn } = await import('../lib/usage-details.mjs');
  const css = '.promo { background: red; border-radius: 4px; } .row { display: flex; gap: 8px; } .dress { background: red; border: 0; } .unused { background: red; border: 0; } .promo-hover:hover { background: red; border: 0; }';
  for (const [name, draw] of Object.entries(FRAMES)) {
    const styles = name === 'Angular' ? `@Component({ styles: [\`${css}\`] }) export class Promo {}` : name === 'Web Components' ? `static styles = css\`${css}\`;` : `<style>${css}</style>`;
    const text = `${draw('promo', 'Sale')}\n${draw('row', '')}\n${draw('button dress', '')}\n${draw('promo-hover', '')}\n${styles}`;
    assert.deepEqual(outsideIn(text, { system: new Set(['button']) }).map((o) => [o.name, o.places.length]), [['promo', 1]], name);
    assert.deepEqual(outsideIn(text, { system: new Set(['button']), known: new Set(['promo']) }), [], `${name}: an own version of a component is counted apart`);
  }
});

test('a component\'s options are counted in every framework, and what the page decides as it runs is never guessed', async () => {
  const { optionUses } = await import('../lib/usage-details.mjs');
  const card = { name: 'card', cls: 'card', controls: [
    { label: 'Type', type: 'VARIANT', default: 'Plain', options: [{ label: 'Plain' }, { label: 'Loud', add: ['card--loud'] }] },
    { label: 'Show Icon', type: 'BOOLEAN', part: '.card-icon' },
    { label: 'State', type: 'VARIANT', options: [{ label: 'Selected', add: ['selected'] }] },
    { label: 'Show Line', type: 'BOOLEAN', off: { add: ['no-line'] } },
  ] };
  for (const [name, draw] of Object.entries(FRAMES)) {
    const got = optionUses(`${draw('card card--loud', '<i class="card-icon"></i>')}\n${draw('card no-line', '<p>Hi</p>')}`, [card]);
    assert.deepEqual(got.card, [{ option: 'Type: Loud', on: 1, off: 1, unread: 0 }, { option: 'Show Icon', on: 1, off: 1, unread: 0 }, { option: 'Show Line', on: 1, off: 1, unread: 0 }], name);
  }
  assert.deepEqual(optionUses('el.innerHTML = `<div class="card ${tone}">${body}</div>`; b.className = "card";', [card]).card.map((o) => [o.on, o.off, o.unread]), [[0, 0, 2], [0, 0, 2], [0, 0, 2]]);
  assert.deepEqual(optionUses('x = `<div class="card">${esc(title)}</div>`', [card]).card[1], { option: 'Show Icon', on: 0, off: 1, unread: 0 }, 'escaped words hold no part');
  assert.deepEqual(optionUses('<p>card</p>', [card]), {}, 'a word is no use');
});

test('detached layers count once each, and screens never read for them give no number', async () => {
  const { screenDetaches } = await import('../lib/usage-details.mjs');
  const productOf = (s) => ({ a: 'SH', b: 'BK' })[s.id] ?? null, d = { id: '1:2', name: 'button', at: 'Card / Body' };
  assert.equal(screenDetaches([{ id: 'a', name: 'Home' }], { productOf }), null, 'not read is never 0');
  assert.deepEqual(screenDetaches([{ id: 'a', name: 'Home', detaches: [] }], { productOf }), []);
  assert.deepEqual(screenDetaches([{ id: 'a', name: 'Home', detaches: [d] }, { id: 'b', name: 'Pay', detaches: [d, { id: '3:4', name: 'tag', library: true }] }, { id: 'c', name: 'Other', detaches: [{ id: '5:6', name: 'tab' }] }], { productOf }).map((x) => [x.name, x.product, x.library]), [['button', 'SH', false], ['tag', 'BK', true]]);
  const { screenCaptureScript } = await import('../lib/screen-layout.mjs');
  assert.doesNotThrow(() => new Function('figma', `return (async () => {${screenCaptureScript(['1:2'])}})`), 'the capture is valid code');
});

test('a token is changed when a product gives it another value, in every framework', async () => {
  const { tokenValues, tokensChangedIn } = await import('../lib/usage-details.mjs');
  const system = tokenValues(':root { --gap-m: 8px; --ink: #111; } .dark { --ink: #EEE; } /* --gap-m: 9px */');
  assert.deepEqual(system.get('--ink'), ['#111', '#EEE']);
  const to = (text) => Object.entries(tokensChangedIn(text, system)).map(([n, l]) => [n, ...l.map((w) => w.to)]);
  assert.deepEqual(tokensChangedIn('<style>\n.a { --gap-m: 10px !important; }</style>', system), { '--gap-m': [{ line: 2, from: '8px', to: '10px' }] });
  assert.deepEqual(to("<div style={{ '--gap-m': '10px', color: 'red' }}>"), [['--gap-m', '10px']], 'React');
  assert.deepEqual(to(`<div :style="{ '--gap-m': size }">`), [['--gap-m', '']], 'Vue, a value worked out as it runs');
  assert.deepEqual(to('<div [style.--gap-m]="size">'), [['--gap-m', '']], 'Angular');
  assert.deepEqual(to("static styles = css`:host { --ink: #222; }`; el.style.setProperty('--gap-m', '12px')"), [['--ink', '#222'], ['--gap-m', '12px']], 'Web Components');
  assert.deepEqual(to('.a { gap: var(--gap-m, 4px); --ink: #eee; --own: 3px } /* --gap-m: 1px */'), [], 'used, given its own value, a token of the product, or in a comment: no change');
});

// A folder with a git history made for a test: write(name, text, at) commits it on that day.
async function history(run) {
  const { writeFileSync, rmSync } = await import('node:fs'), { join } = await import('node:path'), { spawnSync } = await import('node:child_process');
  const dir = tempDir('usage-days-');
  const git = (args, at) => { const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...args], { cwd: dir, env: { ...process.env, GIT_AUTHOR_DATE: at, GIT_COMMITTER_DATE: at } }); assert.equal(r.status, 0, String(r.stderr)); };
  try { git(['init', '-q'], ''); await run({ file: (n) => join(dir, n), write: (n, text, at) => { writeFileSync(join(dir, n), text); git(['add', '.'], at); git(['commit', '-qm', 'x'], at); } }); } finally { rmSync(dir, { recursive: true, force: true }); }
}
const TODAY = new Date('2026-11-10T12:00:00Z');

test('detached layers day by day: every reading the snapshot kept, none before the first that looked, each product its own', async () => {
  const { detachesOverTime } = await import('../lib/usage-history.mjs'), { screenDetaches } = await import('../lib/usage-details.mjs');
  const productOf = (s) => ({ a: 'SH', b: 'BK' })[s.id] ?? null, at = (id, name) => ({ id, name }), snap = (...screens) => JSON.stringify({ screens });
  await history(({ file, write }) => {
    write('screens.json', snap({ id: 'a' }, { id: 'b' }), '2026-11-02T10:00:00Z');   // read before anyone looked for them
    write('screens.json', snap({ id: 'a', detaches: [at('1', 'card'), at('2', 'button')] }, { id: 'b' }), '2026-11-04T10:00:00Z');
    write('screens.json', '{ cut short', '2026-11-06T10:00:00Z');
    write('screens.json', snap({ id: 'a', detaches: [at('1', 'card')] }, { id: 'b', detaches: [] }), '2026-11-08T10:00:00Z');
    const text = snap({ id: 'a', detaches: [] }, { id: 'b', detaches: [at('3', 'tag')] });
    const got = detachesOverTime({ file: file('screens.json'), text, keys: ['SH', 'BK'], productOf, detachesIn: (l) => screenDetaches(l, { productOf }), today: TODAY, days: 10 });
    assert.deepEqual(got.SH.detached, [null, null, null, 2, 2, null, null, 1, 1, 0]);
    assert.deepEqual(got.BK.detached, [null, null, null, null, null, null, null, 0, 0, 1], 'its screens not looked at: no number, never 0');
    assert.deepEqual(got.SH.detachedNames, [[3, ['button', 'card']], [7, ['card']], [9, []]]);
    // A snapshot git does not hold has today alone.
    assert.deepEqual(detachesOverTime({ file: '/nowhere/screens.json', text, keys: ['BK'], productOf, detachesIn: (l) => screenDetaches(l, { productOf }), today: TODAY, days: 3 }).BK.detached, [null, null, 1]);
  });
});

test('how many times each is used, day by day: only what changed is written, and a day adds up again', async () => {
  const { timesOverTime } = await import('../lib/usage-history.mjs');
  const count = (t) => t.split(' ').filter(Boolean).reduce((o, w) => ({ ...o, [w]: (o[w] ?? 0) + 1 }), {});
  await history(({ file, write }) => {
    write('shop.html', 'card card button', '2026-11-05T10:00:00Z');
    write('shop.html', 'card button own', '2026-11-07T10:00:00Z');
    assert.deepEqual(timesOverTime({ product: { file: file('shop.html'), text: 'card' }, names: ['button', 'card'], count, today: TODAY, days: 10 }), [[4, { 0: 1, 1: 2 }], [6, { 1: 1 }], [9, { 0: 0 }]]);
  });
});

test('a component changed on a day is read the same way in every framework, and the system\'s own value is no change', async () => {
  const { changesIn } = await import('../lib/proposals.mjs');
  const reading = { classes: { card: '.card' }, tags: { card: [{ tag: 'acme-card', attrs: [] }] }, systemCss: '.card { padding: 8px; }' };
  const of = (file, text) => changesIn([{ file, text, productName: 'Shop' }], reading).map((o) => [o.component, o.property, o.value]);
  const changed = [['card', 'padding', '4px']];
  assert.deepEqual(of('shop.html', '<style>.card { padding: 4px; }</style>'), changed);
  assert.deepEqual(of('Shop.vue', '<template><Card :style="{ padding: \'4px\' }" /></template>'), changed, 'Vue');
  assert.deepEqual(of('Shop.tsx', '<Card style={{ padding: \'4px\' }} />'), changed, 'React');
  assert.deepEqual(of('shop.component.html', '<acme-card [style.padding]="\'4px\'"></acme-card>'), changed, 'Angular');
  assert.deepEqual(of('shop.ts', 'static styles = css`acme-card { padding: 4px; }`;'), changed, 'Web Components');
  assert.deepEqual(of('shop.html', '<style>.card { padding: 8px; } .own { padding: 4px; }</style>'), []);
});

test('every part the cards count has its number on every day, and none before it was read', () => {
  const page = tpl.slice(tpl.indexOf('  // Usage, after Requests'), tpl.indexOf('  // Activity: every change in one table'));
  const over = { days: ['2026-11-01', '2026-11-02', '2026-11-03'], names: { components: ['button', 'card', 'tab'] }, products: [
    { key: 'SH', name: 'Shop', places: [2, 2, 3], tokens: [1, 1, 1], hardcoded: [2, 1, 1], own: [0, 0, 0], usedComponents: [[0, [0, 1]]], changedComponents: [[0, []], [1, ['card']]], changedTokens: [[0, []], [2, ['--ink']]], outsideNames: [[0, ['zoom']]], detached: [null, null, 2] },
    { key: 'BK', name: 'Bank', places: [null, 1, 1], tokens: [null, 0, 0], hardcoded: [null, 0, 0], own: [null, 0, 0], usedComponents: [[1, [1]]], changedComponents: [[1, ['card']]], changedTokens: [[1, []]], outsideNames: [[1, ['hint', 'bar']]], detached: [null, null, null] }] };
  const S = { p: '', r: { from: '2026-11-01', to: '2026-11-03' } };
  const body = tpl.slice(tpl.indexOf('  function usageSeries('), tpl.indexOf('  function usageDay(')) + tpl.slice(tpl.indexOf('  function usedSeries('), tpl.indexOf('  // Where a count is heading')) + page.slice(page.indexOf('    var runOn = '), page.indexOf('    // A day of the chart, opened'));
  const { linesNow, PARTS } = new Function('OVER', 'S', 'COMPONENTS', 'NOW', 'tokenDays', 'const inView = (p) => !S.p || p.key === S.p, brandIn = () => true, keysNow = () => (S.p ? [S.p] : null); ' + body + 'return { linesNow, PARTS };')(over, S, [1, 2, 3], { tokens: ['--ink', '--gap'] }, () => over.days.map((d) => ({ d, v: 2 })));
  const now = () => { const all = linesNow(); return Object.fromEntries(PARTS.map(([k]) => [k, all[k].map((x) => x.v)])); };
  const got = now();
  assert.deepEqual([got.components, got['components-same'], got['components-changed'], got['components-not']], [[2, 2, 2], [2, 1, 1], [0, 1, 1], [1, 1, 1]], 'one two products change counts once; unchanged, changed and unused make the whole');
  assert.deepEqual([got['tokens-same'], got['tokens-changed']], [[2, 2, 1], [0, 0, 1]]);
  assert.deepEqual([got.outside, got.detached], [[1, 3, 3], [null, null, 2]]);
  S.p = 'BK'; assert.deepEqual([now().detached, now().outside, now()['components-changed']], [[null, null, null], [null, 2, 2], [null, 1, 1]], 'one product: its own alone');
});

test('the chart has a strip for each card, only what the filters pick, in one set of words', () => {
  const page = tpl.slice(tpl.indexOf('  // Usage, after Requests'), tpl.indexOf('  // Activity: every change in one table'));
  const days = ['2026-11-01', '2026-11-02'], keys = ['components', 'components-same', 'components-changed', 'components-not', 'components-own', 'tokens', 'tokens-same', 'tokens-changed', 'tokens-not', 'hardcoded', 'outside', 'detached'];
  const PRODS = ['A', 'B', 'C', 'D', 'E', 'F'].map((k, i) => ({ key: k, name: `Shop ${k}`, places: { button: 6 - i }, tokens: { '--ink': 1 } })), OVER = { products: PRODS.map((p, i) => ({ key: p.key, n: 6 - i })) };
  const of = (k, s, p = '') => {
    const S = { k, s, p, r: { from: days[0], to: days[1] } };
    const STATES = { components: ['all', 'used', 'same', 'changed', 'not', 'own', 'outside', 'detached', 'rare'], tokens: ['all', 'used', 'same', 'changed', 'not', 'rare', 'hard'] };
    const stateOf = (x) => ((S.k === 'all' || S.k === x) && STATES[x].includes(S.s) ? S.s : ''), picked = (x) => ['all', 'used'].includes(stateOf(x));
    const linesNow = () => Object.fromEntries(keys.map((x) => [x, days.map((d) => ({ d, v: x === 'tokens-changed' ? 0 : 3 }))]));
    const usageSeries = (over, ks) => days.map((d) => ({ d, v: over.products.filter((x) => ks.includes(x.key)).reduce((a, x) => a + x.n, 0) }));
    const src = page.slice(page.indexOf('    var sharesOf = '), page.indexOf('    // Only what the filters pick: a card')) + page.slice(page.indexOf('    var PARTS = '), page.indexOf('    var chartOff = ')) + page.slice(page.indexOf('    var stripsNow = '), page.indexOf('    // The chart: a strip under another'));
    const sum = (o) => Object.values(o || {}).reduce((a, b) => a + b, 0);
    return new Function('S', 'PRODS', 'OVER', 'FIRST', 'LAST', 'KINDS', 'stateOf', 'picked', 'linesNow', 'usageSeries', 'usageSum', 'const inView = (p) => !S.p || p.key === S.p, brandIn = () => true, keysNow = () => (S.p ? [S.p] : null); ' + src + 'return stripsNow();')(S, PRODS, OVER, ...days, { components: 'Components', tokens: 'Tokens' }, stateOf, picked, linesNow, usageSeries, sum).list.map((x) => [x.name, x.parts.map((q) => q.word).join(' ')]);
  };
  const products = 'Shop A Shop B Shop C Shop D Other products';
  assert.deepEqual(of('all', 'all'), [['Components', 'unchanged changed unused'], ['Tokens', 'unchanged unused'], ['Products', products], ['Outside', 'hardcoded custom detached rebuilt']], 'a part with nothing on any day is left out');
  assert.deepEqual(of('tokens', 'used'), [['Tokens', 'unchanged'], ['Products', products]]);
  assert.deepEqual(of('components', 'not'), [['Components', 'unused']]);
  assert.deepEqual(of('tokens', 'changed'), [['Tokens', 'changed']], 'the only part asked for stays, even with nothing in it');
  assert.deepEqual(of('all', 'hard'), [['Outside', 'hardcoded']]);
  assert.deepEqual(of('components', 'own'), [['Outside', 'rebuilt']]);
  assert.deepEqual(of('all', 'rare'), [], 'not counted day by day, so no chart');
  assert.deepEqual(of('components', 'used', 'B'), [['Components', 'unchanged changed'], ['Uses', 'Shop B']]);
});

test('a style is named past any comments before it, and a long run of them never holds the build', () => {
  const css = '.card { /* one */ /* two */ color: var(--ink); }', long = `.card { /*${'*//*'.repeat(4000)} --ink`, from = Date.now();
  assert.equal(saysAt(css, css.indexOf('--ink')), 'Card, color');
  saysAt(long, long.length - 5);
  assert.ok(Date.now() - from < 2000);
});
